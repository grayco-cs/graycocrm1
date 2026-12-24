/* A server's save of one of the CRM's big shared lists (jobs, schedule …), kept as one row or in pieces: only while nobody else saved it since it was read.
   Before, the photo-project sync, a texted job and the site walk read the list, changed it and wrote it back without a condition (some looked once more just
   before): what a person saved in that moment was gone from the cloud.
     · every row is written with "only while its time stamp is still the one I read", in one step in the database; else the whole list is read again and the
       change is made again on it, up to 8 times; then { ok: false } — nothing is ever written without the condition;
     · a list the cloud does not have yet is only made if it is still not there;
     · in pieces: the list is whole for everybody after every single step, so a server that is stopped (time limit, crash) never leaves half a list, which no
       page could read or save any more: 1. a note "claim" in the manifest, nothing else changed in it, only while it is as it was read: of two servers one
       goes on, the other one waits (a claim older than 30 s counts no more); 2. is the claim still there, and are the time stamps of all pieces still as read? 3. the changed pieces
       and the new manifest in ONE request, which the database takes whole or not at all. A person's save can only slip in between 2 and 3.
       A list whose pieces do not fit the manifest is a save on its way: wait and read again.
   change(list) → null (nothing to do) or { map: record → record (the same one = not changed), add: [records] }; asked again for every try, on the list as it is then.
   → { ok, list, tries, unchanged } · { ok: false, error }. opts: { epoch, tries, wait } */
'use strict';
const s = v => v == null ? '' : String(v), KP = require('./kvpieces.js'), { newStamp, sameStamp } = require('./kvlist.js');
const D = { fetch: (u, o) => fetch(u, o), wait: ms => new Promise(r => setTimeout(r, ms)), now: () => Date.now() };
const CLAIM = 30000, base = () => s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '') + '/rest/v1/gc_kv';
const H = x => { const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, x || {}); };
const val = v => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return undefined; } } return v; };
async function rows(keys){
  const r = await D.fetch(base() + '?select=key,value,updated_at&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')', { headers: H() }); if (!r.ok) throw new Error('read ' + r.status);
  const l = await r.json(), o = {}; if (!Array.isArray(l)) throw new Error('read: no rows'); l.forEach(x => { if (x && x.key) o[x.key] = { v: val(x.value), str: typeof x.value === 'string', at: x.updated_at == null ? null : s(x.updated_at) }; }); return o;
}
/* the list as it is now; null = being saved this moment, or not whole: read again */
async function look(key, me){
  const r = await rows([key, key + '__manifest']), one = r[key], man = r[key + '__manifest'], m = man && man.v;
  if (!(m && m.chunked && +m.count > 0 && (!one || s(man.at) >= s(one.at)))) { const v = one ? one.v : null; if (v != null && v !== '' && !Array.isArray(v)) throw new Error('not a list'); return { one: one || null, parts: [{ key, v: v || [], at: one ? one.at : null, str: !!one && one.str, is: !!one }] }; }
  if (m.claim && m.claim.id !== me && Math.abs(D.now() - Date.parse(m.claim.at)) < CLAIM) return null;
  const keys = Array.from({ length: Math.min(+m.count, 200) }, (_, i) => key + '__chunk' + i), c = await rows(keys); if (keys.some(k => !c[k] || !Array.isArray(c[k].v))) return null;
  const parts = keys.map(k => ({ key: k, v: c[k].v, at: c[k].at, str: c[k].str, is: true })), n = parts.reduce((a, p) => a + p.v.length, 0);
  if (typeof m.total === 'number' && m.total !== n) return null;
  if (Array.isArray(m.sig) && parts.some((p, i) => m.sig[i] !== KP.sig(p.v)) && [man.at].concat(parts.map(p => p.at)).some(a => { const t = Date.parse(a); return isFinite(t) && Math.abs(D.now() - t) < 180000; })) return null;
  if (!Array.isArray(m.sig) && parts.some(p => { const x = Date.parse(p.at); return s(p.at) > s(man.at) && isFinite(x) && Math.abs(D.now() - x) < 180000; })) return null;   /* no fingerprints: a piece newer than its manifest is a save on its way */
  return { man, parts };
}
/* one row, only while it is as it was read → its new stamp, or '' = somebody else was first. No answer: looked up whether it went in, else once more */
async function put(p, v, epoch, wait){
  const at = newStamp(p.at);
  for (let n = 0; ; n++) {
    try { return (await putOnce(p, v, epoch, at)) ? at : ''; }
    catch (e) { if (n >= 2 || /write 40[013]/.test(s(e && e.message))) throw e; await wait(300 * (n + 1)); const r = (await rows([p.key]))[p.key]; if (r && sameStamp(r.at, at)) return at; if ((r ? s(r.at) : '') !== (p.is ? s(p.at) : '')) return ''; }
  }
}
async function putOnce(p, v, epoch, at){
  const b = Object.assign({ value: p.str ? JSON.stringify(v) : v, updated_at: at }, epoch ? { epoch } : {});
  const r = p.is ? await D.fetch(base() + '?key=eq.' + encodeURIComponent(p.key) + '&updated_at=' + (p.at == null ? 'is.null' : 'eq.' + encodeURIComponent(p.at)) + '&select=key', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify(b) })
    : await D.fetch(base() + '?on_conflict=key&select=key', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify(Object.assign({ key: p.key }, b)) });
  if (!r.ok) throw new Error('write ' + r.status); const l = await r.json(); return Array.isArray(l) && l.length > 0;
}
async function stamps(keys){
  const r = await D.fetch(base() + '?select=key,updated_at&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')', { headers: H() }); if (!r.ok) throw new Error('read ' + r.status); const o = {}; (await r.json()).forEach(x => { o[x.key] = s(x.updated_at); }); return o;
}
/* several rows in one request: all of them or none. No answer: did it go in? (the last row, the manifest, tells by its own "at") */
async function together(l, epoch, wait){
  const at = newStamp(l[l.length - 1][0].at), key = l[l.length - 1][0].key, b = l.map(([p, v]) => Object.assign({ key: p.key, value: p.str ? JSON.stringify(v) : v, updated_at: at }, epoch ? { epoch } : {}));
  try { const r = await D.fetch(base() + '?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(b), signal: AbortSignal.timeout(CLAIM / 3) }); if (r.ok) return true; if (r.status < 500) throw new Error('write ' + r.status); } catch (e) { if (/^write 4/.test(s(e && e.message))) throw e; }
  for (let n = 0; n < 3; n++) { await wait(400 * (n + 1)); try { const x = (await rows([key]))[key]; if (x && x.v && x.v.at === l[l.length - 1][1].at) return true; } catch (e) {} }
  return false;
}
async function save(key, change, opts){
  opts = opts || {}; const most = opts.tries || 8, wait = opts.wait || D.wait; let why = 'busy', had = null; const me = Math.random().toString(36).slice(2, 10);
  for (let t = 0; t < most; t++) {
    if (t) await wait(150 * t + Math.floor(Math.random() * 300 * t));
    try {
      const cur = await look(key, me); if (!cur) { why = 'being saved'; continue; }
      const list = [].concat.apply([], cur.parts.map(p => p.v)), c = await change(list); if (!c) return { ok: true, list, tries: t + 1, unchanged: true };
      const map = c.map || (r => r), next = cur.parts.map(p => { let ch = false; const l = p.v.map(r => { const o = map(r); if (o !== r) ch = true; return o; }); return ch ? l : p.v; }), last = next.length - 1;
      if (c.add && c.add.length) next[last] = next[last].concat(c.add);
      const todo = cur.parts.map((p, i) => i).filter(i => next[i] !== cur.parts[i].v), out = [].concat.apply([], next); if (!todo.length) return { ok: true, list, tries: t + 1, unchanged: true };
      why = 'busy';
      if (!cur.man) { if (await put(cur.parts[0], next[0], opts.epoch, wait)) return { ok: true, list: out, tries: t + 1 }; continue; }
      const M = Object.assign({ key: key + '__manifest', is: true }, cur.man), t0 = D.now(), claim = await put(M, Object.assign({}, M.v, { claim: { id: me, at: new Date(t0).toISOString() } }), opts.epoch, wait); if (!claim) continue; had = Object.assign({}, M.v); delete had.claim;
      const mine = (await rows([M.key]))[M.key], now = await stamps(cur.parts.map(p => p.key)); if (s(mine && mine.v && mine.v.claim && mine.v.claim.id) !== me || cur.parts.some(p => !sameStamp(now[p.key], p.at))) continue;   /* somebody saves in pieces this moment */
      if (D.now() - t0 > CLAIM / 3) { why = 'too slow'; continue; }
      const man = Object.assign({}, Array.isArray(M.v.sig) ? KP.refit(M.v, cur.parts.map(p => p.v), next) : Object.assign({}, M.v, { sig: next.map(KP.sig) }) /* it had none, and it was whole */, { total: out.length, at: new Date().toISOString() }); delete man.claim;
      if (await together(todo.map(i => [cur.parts[i], next[i]]).concat([[Object.assign(M, { at: mine.at }), man]]), opts.epoch, wait)) return { ok: true, list: out, tries: t + 1 };
    } catch (e) { why = s(e && e.message || e); if (/^(not a list|write 40[013])/.test(why)) break; }
  }
  if (had) try { const x = (await rows([key + '__manifest']))[key + '__manifest']; if (x && x.v && x.v.claim && x.v.claim.id === me) await put({ key: key + '__manifest', at: x.at, str: x.str, is: true }, had, opts.epoch, wait); } catch (e) {}   /* given up: the claim is taken back, nobody waits for it */
  try { console.error('[listsave] ' + s(key).slice(0, 40) + ': NOT saved (' + why + ')'); } catch (e) {}
  return { ok: false, error: why };
}
/* for a writer that gives back the whole changed list: fn(copy of the list) → null, or { list }. Only what it changed or added is written, on the list as it is then; nothing is ever taken out here */
async function edit(key, fn, opts){
  return save(key, async list => {
    const m = await fn(JSON.parse(JSON.stringify(list))); if (!m || !Array.isArray(m.list)) return null;
    const idOf = r => r && typeof r === 'object' ? s(r.id != null ? r.id : r._id) : '', now = new Map(), was = new Set(list.map(idOf)); m.list.forEach(r => { const i = idOf(r); if (i) now.set(i, r); });
    return { map: r => { const o = now.get(idOf(r)); return o && JSON.stringify(o) !== JSON.stringify(r) ? o : r; }, add: m.list.filter(r => { const i = idOf(r); return i && !was.has(i); }) };
  }, opts);
}
module.exports = { save, edit, look, D };
