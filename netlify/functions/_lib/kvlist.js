/* One writer for the shared lists in gc_kv (Approvals, office to-dos, job messages, money mail, text notes …): used by
   portal.js (kvListUpdate) and subportal.js (kvListUpd). Before, both read the list, read it again and then wrote it with no
   condition: two saves at the same moment both passed the second look, and the later one wrote over the earlier one although
   its sender was told "saved".
     · a list that is there is written only if its updated_at is still the one we read (…&updated_at=eq.<that value>, exactly as the
       database gave it, to the microsecond); written by somebody else meanwhile: read again, change again, write again;
     · a first save is a plain insert (the key is unique): two at once, the second one is refused and starts over;
     · every save carries its own stamp, never the same as the one before it, so an answer that got lost on the way is recognised
       (the row carries our stamp) and nothing is added twice;
     · the CRM page saves whole lists without a condition: the list is read back a moment after the save (and once more when somebody
       else was just writing it), and our change is put in again if it was written over;
     · { ok: true } only when the change is in the list; otherwise { ok: false, error } (or the network's own error is thrown, as before).
   mutate(list) returns null (nothing to write) or { list, check(list) → is it there?, result }. The list is kept as JSON text, the
   CRM's format. opts: { ms: how long to keep trying (6 s, and 2.5 s more for the last step; a background job can ask for more) }. */
'use strict';
const s = function(v){ return v == null ? '' : String(v); };
const wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
const clock = function(){ return Number(process.hrtime.bigint() / 1000000n); };   /* not the wall clock: a corrected clock never makes this endless */
const BUDGET = 6000, MAX_TRIES = 400, HOT = 10000;
const LAST = 2500;   /* after the budget: the time a last step may still take. 8.5 s in all; a server function may take 60 s, a scheduled one 30 s */
const OURS = new Map();   /* key → the stamp of this server's own last save of it */

/* null / '' = an empty list; anything that is not a list: null (never written over) */
function listOf(v){
  if (v == null || v === '') return [];
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
  return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : null;
}
/* a time stamp to the microsecond, however it is written (Z / +00:00 / +00 / -06, a space for the T, trailing zeros cut) */
function micros(t){
  const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d+))?\s*(Z|[+-]\d\d(?::?\d\d)?)?$/i.exec(s(t).trim()); if (!m) return NaN;
  let z = m[4] || 'Z'; if (/^[+-]\d\d$/.test(z)) z += ':00'; else if (/^[+-]\d{4}$/.test(z)) z = z.slice(0, 3) + ':' + z.slice(3);
  const ms = Date.parse(m[1] + 'T' + m[2] + z.toUpperCase());
  return isNaN(ms) ? NaN : ms * 1000 + Number(((m[3] || '') + '000000').slice(0, 6));
}
function sameStamp(a, b){ if (s(a) === s(b)) return true; const x = micros(a), y = micros(b); return !isNaN(x) && x === y; }
/* now, with random microseconds; later than the row's own stamp when that one is a little ahead (another server's clock) */
function newStamp(prev){
  let ms = Date.now(); const p = micros(prev);
  if (!isNaN(p)) { const pm = Math.floor(p / 1000); if (pm >= ms && pm - ms < 600000) ms = pm + 1; }
  return new Date(ms).toISOString().replace(/Z$/, '') + String(100 + Math.floor(Math.random() * 899)) + 'Z';
}

/* only after a lost answer: did our change get in? The rows of our new list that were not in the old one: are they all in the list as it is now — word for word, or
   (somebody may have altered a new row since) by its id? So a change that brings no check of its own is not put in twice either. */
function putIn(old, next, list){
  const word = function(x){ return JSON.stringify(x); }, idOf = function(x){ return s(x && (x.id || x.key || x.k)); }, had = new Set(old.map(word)), ids = new Set(old.map(idOf));
  const rows = next.filter(function(x){ return x && typeof x === 'object' && !had.has(word(x)); }); if (!rows.length) return false;
  const now = new Set(list.map(word)), nowIds = new Set(list.map(idOf));
  return rows.every(function(x){ const id = idOf(x); return now.has(word(x)) || (!!id && !ids.has(id) && nowIds.has(id)); });
}

/* d: { url: function → the database's address, headers: function(extra) → headers } */
function make(d){
  let toldAt = -60000, noCond = 0;                    /* until when: this database is known not to do a conditional save (never seen on the real one) */
  const base = function(){ return d.url() + '/rest/v1/gc_kv'; }, H = function(x){ return d.headers(x); };
  /* { list, at, has } — or { bad: true } (not a list: never written over) or { down: status } */
  async function look(key, signal){
    const r = await fetch(base() + '?select=value,updated_at&key=eq.' + encodeURIComponent(key), signal ? { headers: H(), signal: signal } : { headers: H() });
    if (!r.ok) return { down: r.status || 1 };
    const rows = await r.json().catch(function(){ return null; });
    if (!Array.isArray(rows)) return { down: 1 };
    const list = listOf(rows[0] && rows[0].value);
    return list ? { list: list, at: rows[0] ? s(rows[0].updated_at) : '', has: !!rows[0] } : { bad: true };
  }
  /* only its time stamp (a few bytes): has the list been saved since? null = no answer */
  async function stamp(key){ const r = await fetch(base() + '?select=updated_at&key=eq.' + encodeURIComponent(key), { headers: H() }); const rows = r.ok ? await r.json().catch(function(){ return null; }) : null; return Array.isArray(rows) ? s(rows[0] && rows[0].updated_at) : null; }
  async function read(key){ const c = await look(key); return c.list ? { list: c.list, at: c.at } : null; }

  async function update(key, mutate, opts){
    const from = clock(), end = from + Math.max(0, (opts && +opts.ms) || BUDGET), hard = end + LAST, eq = '?key=eq.' + encodeURIComponent(key);
    /* the clock: how long the database takes for one answer now; no step is begun that would end after the last moment, and a step that is
       still out then is given up — so a slow save ends with "not saved" from here, never with the whole function being cut off */
    let trip = 0;
    const timed = async function(get){ const t = clock(), left = hard - t, ac = new AbortController(), tm = setTimeout(function(){ ac.abort(); }, Math.max(1, left)); if (tm.unref) tm.unref();
      try { const r = await get(ac.signal); trip = Math.max(trip * 0.5, clock() - t); return r; } catch (e) { if (ac.signal.aborted) throw Object.assign(new Error('slow'), { slow: true }); throw e; } finally { clearTimeout(tm); } };
    const time = function(steps){ return clock() + trip * steps <= hard; };
    const mine = [];                 /* the stamps of our own writes whose answer we did not get */
    let last = 'busy', thrown = null, down = 0, over = 0, tries = 0, misses = clock() < noCond ? 3 : 0, missAt = null, plain = false, sent = null;
    const pause = async function(){
      const left = end - clock(); if (++tries >= MAX_TRIES || left <= 0) return false;
      await wait(Math.min(left, 15 + Math.random() * Math.min(900, 60 * Math.pow(1.5, Math.min(tries, 7))))); return true;
    };
    const refused = function(st){ return st === 401 || st === 403; };
    /* not every caller looks at the answer: a save that did not go through is at least always in the server log */
    const fail = function(){ try { console.error('[kvlist] ' + s(key).slice(0, 60) + ': NOT saved (' + (thrown ? 'network' : last) + ', ' + tries + ' tries)'); } catch (e) {} if (thrown) throw thrown; return { ok: false, error: last }; };
    for (;;) {
      let cur;
      if (!time(sent ? 1 : 2)) { thrown = null; last = 'slow'; return fail(); }
      try { cur = await timed(function(sg){ return look(key, sg); }); }
      catch (e) { if (e && e.slow) { thrown = null; last = 'slow'; return fail(); } thrown = e; if (++down > 4 || !(await pause())) return fail(); continue; }
      if (cur.bad) return { ok: false, error: 'unreadable' };
      if (cur.down) { thrown = null; last = 'unreadable'; if (++down > 4 || (cur.down >= 400 && cur.down < 500 && cur.down !== 408 && cur.down !== 429) || !(await pause())) return fail(); continue; }
      /* our own write arrived although its answer did not */
      if (sent && ((cur.has && mine.some(function(x){ return sameStamp(x, cur.at); })) || (sent.news && sent.check(cur.list)) || putIn(sent.was, sent.now, cur.list))) return { ok: true, result: sent.result, list: cur.list };
      const m = mutate(JSON.parse(JSON.stringify(cur.list)));
      if (!m || !m.list) return { ok: true, result: m && m.result, list: cur.list, unchanged: true };
      const kept = { check: m.check, result: m.result, news: !!m.check && !m.check(cur.list), was: cur.list, now: m.list };   /* news: the check really tells our change from the list as it was */
      const at = newStamp(cur.at), text = JSON.stringify(m.list);
      /* the row has not moved, and still our condition did not match it, three times in a row: the condition does not work on this database (it
         should; the saves must go on all the same) → the old way, with a look before and after */
      if (!plain && misses >= 3) { plain = true; if (clock() - toldAt > 60000) { toldAt = clock(); try { console.warn('[kvlist] ' + key + ': the conditional save does not work here — saved the old way'); } catch (e) {} } }
      if (plain) { const again = await timed(function(sg){ return look(key, sg); }).catch(function(){ return null; }); if (!again || !again.list || again.at !== cur.at || JSON.stringify(again.list) !== JSON.stringify(cur.list)) { if (!(await pause())) return fail(); continue; } }
      if (!time(1)) { last = 'slow'; return fail(); }
      let w; const t0 = clock();
      try {
        w = await timed(function(sg){ return plain ? fetch(base() + '?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), signal: sg, body: JSON.stringify({ key: key, value: text, updated_at: at }) })
          : cur.has ? fetch(base() + eq + '&updated_at=' + (cur.at ? 'eq.' + encodeURIComponent(cur.at) : 'is.null') + '&select=key,updated_at', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), signal: sg, body: JSON.stringify({ value: text, updated_at: at }) })
          : fetch(base(), { method: 'POST', headers: H({ Prefer: 'return=minimal' }), signal: sg, body: JSON.stringify({ key: key, value: text, updated_at: at }) }); });
      } catch (e) { if (e && e.slow) { thrown = null; last = 'slow'; return fail(); } thrown = e; mine.push(at); sent = kept; if (++down > 4 || !(await pause())) return fail(); continue; }
      thrown = null;
      if (!w.ok) {
        last = 'write ' + w.status;
        if (refused(w.status)) return fail();
        if (w.status === 409 && !plain) { if (cur.has) misses++; last = 'busy'; if (!(await pause())) return fail(); continue; }   /* somebody made the row first */
        if (w.status >= 500 || w.status === 408 || w.status === 429) { mine.push(at); sent = kept; if (++down > 4 || !(await pause())) return fail(); continue; }
        if (plain || !cur.has || [400, 404, 405, 406].indexOf(w.status) < 0) return fail();
        misses = 3; continue;                    /* the condition itself was not understood */
      }
      down = 0;
      if (cur.has && !plain) {
        const rows = await w.json().catch(function(){ return null; });
        if (Array.isArray(rows) && rows.length && cur.at && rows[0] && sameStamp(rows[0].updated_at, cur.at)) { noCond = clock() + 600000; misses = 3; continue; }   /* "written", yet the row is as it was: this database does not do such a save */
        if (Array.isArray(rows) && !rows.length) {      /* written by somebody else since we read it */
          if (missAt === cur.at) misses++; else { misses = 1; missAt = cur.at; }
          last = 'busy'; if (!(await pause())) return fail(); continue;
        }
        if (!Array.isArray(rows)) { mine.push(at); sent = kept; if (!(await pause())) return fail(); continue; }   /* no word whether it was written: look */
      }
      if (!m.check && !plain) return { ok: true, result: m.result, list: listOf(text) };
      /* a page that read the list before our save may still be on its way with its own copy: look one trip later, and again when the
         list is being written by others right now */
      const age = Date.now() - micros(cur.at) / 1000, busyRow = tries > 0 || (Math.abs(age) < HOT && !sameStamp(OURS.get(key), cur.at));
      OURS.set(key, at); if (OURS.size > 200) OURS.delete(OURS.keys().next().value);
      let after = null, there = true;
      for (let k = 0; there && k < (busyRow ? 2 : 1); k++) {
        if (!time(1.2)) break;      /* the database said it is written; no time left for a second look */
        await wait(k ? 250 + Math.random() * 150 : Math.min(120, clock() - t0));
        after = await timed(function(sg){ return look(key, sg); }).catch(function(){ return null; }); if (after && !after.list) after = null;
        there = !after || !m.check || m.check(after.list);
      }
      if (there) return { ok: true, result: m.result, list: after ? after.list : listOf(text) };
      sent = null; mine.length = 0; last = 'busy';          /* the CRM page saved its own copy over it: once more */
      if (++over >= 6 || !(await pause())) return fail();
    }
  }
  return { read: read, update: update, look: look, stamp: stamp };
}
module.exports = { make: make, listOf: listOf, micros: micros, sameStamp: sameStamp, newStamp: newStamp };
