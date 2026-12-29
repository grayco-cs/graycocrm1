/* patch PHOTOSAFE: one more photo on the job photo list (gc_kv "gc_photos"): portal.js (a customer's photo, a photo a PM texts in) and sub-photos.js (a sub's).
   Saved by the one writer of the shared lists (_lib/kvlist.js: only over the version it was read from, else read again and join), then looked at once more
   a moment later: a CRM page that was opened before this update still saves the list its own way, and our photo goes back in if it is gone.
     add(kv, rec, { same(list) → a record that is the same picture, or null ; ms: how long until that look })
       → { ok: true [, same: that record] } only when the photo is on the list ; { ok: false, error } when it is not
   A list that cannot be read is an error, never written over. No answer from the database: the network's own error, as in kvlist.
   Such a page on a slow line can save later than that look. So each photo added here is also kept on a short list of its own for half an hour (gc_kv
   "gc_photos_new": { id, at, rec }, the record as it was last seen), and every five minutes (db-watch-scheduled.js, a run that is there anyway) look(kv)
   puts back what is missing. Nothing kept = one tiny read; the photo list not saved since the last look = it is not read again. Contacts nobody. */
'use strict';
const KEY = 'gc_photos', NEW = 'gc_photos_new', KEEP_MS = 30 * 60000, TRY_MS = 10000;   /* the list is long: more time than a small one gets; the photo itself is stored already */
const wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
const inList = function(l, id){ return l.some(function(x){ return x && x.id === id; }); };
const ids = function(l){ return l.map(function(x){ return x.id; }).join(); };
let seen = '';   /* the photo list as this server last found it whole */
async function add(kv, rec, o){
  o = o || {};
  const has = function(l){ return inList(l, rec.id); };
  let same = null;
  for (let i = 0; i < 3; i++) {
    const r = await kv.update(KEY, function(l){ same = null; if (has(l)) return null; same = (o.same && o.same(l)) || null; return same ? null : { list: l.concat([rec]), check: has }; }, { ms: TRY_MS });
    if (!r || !r.ok) { if (r && r.error === 'unreadable') throw new Error(KEY + ' unreadable'); return { ok: false, error: (r && r.error) || 'busy' }; }
    if (same) return { ok: true, same: same };
    await Promise.all([wait(o.ms == null ? 1000 : o.ms), i ? null : note(kv, rec)]);
    const c = await kv.look(KEY).catch(function(){ return null; });
    if (!c || !c.list || has(c.list)) return { ok: true };   /* no second look possible: the database said it is written */
  }
  return { ok: false, error: 'busy' };
}
/* kept for the five-minute look; the photo is on the job's list already, so this never makes a save fail */
async function note(kv, rec){
  try { const r = await kv.update(NEW, function(l){ return inList(l, rec.id) ? null : { list: l.concat([{ id: rec.id, at: new Date().toISOString(), rec: rec }]), check: function(a){ return inList(a, rec.id); } }; }, { ms: 2000 }); return !!(r && r.ok); }
  catch (e) { return false; }
}
async function look(kv){
  const n = await kv.look(NEW); if (!n.list) return { ok: false, error: 'unreadable' };
  if (!n.list.length) return { ok: true, kept: 0 };
  const old = function(x){ return !(Date.now() - Date.parse(x.at) < KEEP_MS); }, at = await kv.stamp(KEY), mark = at + '|' + ids(n.list);
  if (at && mark === seen && !n.list.some(old)) return { ok: true, kept: n.list.length, same: true };
  const dup = function(l, rec){ try { return require('./dupes.js').photoDup(l, rec); } catch (e) { return null; } };
  let back = [], twin = {};
  const r = await kv.update(KEY, function(l){ back = []; twin = {}; let out = l;
    n.list.forEach(function(x){ if (!x.rec || inList(out, x.id)) return; if (x.rec.deleted !== true && dup(out, x.rec)) { twin[x.id] = 1; return; } back.push(x.id); out = out.concat([x.rec]); });   /* sent again meanwhile: not twice */
    return back.length ? { list: out, check: function(a){ return back.every(function(id){ return inList(a, id); }); } } : null; }, { ms: TRY_MS });
  if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'busy', kept: n.list.length };
  const now = {}, was = {}; r.list.forEach(function(x){ now[x.id] = x; }); n.list.forEach(function(x){ was[x.id] = 1; });
  /* what was put back is looked after for another half hour; the others leave after theirs; a change made since (a tag, removed) is kept with it */
  const u = await kv.update(NEW, function(l){ let ch = 0; const out = [];
    l.forEach(function(x){ if (!was[x.id]) { out.push(x); return; } if (twin[x.id] || (old(x) && back.indexOf(x.id) < 0)) { ch++; return; }
      const c = now[x.id] || x.rec, b = back.indexOf(x.id) >= 0; if (!b && JSON.stringify(c) === JSON.stringify(x.rec)) { out.push(x); return; }
      ch++; out.push({ id: x.id, at: b ? new Date().toISOString() : x.at, rec: c }); });
    return ch ? { list: out } : null; });
  seen = back.length || !u || !u.ok ? '' : at + '|' + ids(u.list);
  return { ok: true, kept: u && u.list ? u.list.length : n.list.length, back: back.length };
}
module.exports = { add: add, note: note, look: look, KEY: KEY, NEW: NEW };
