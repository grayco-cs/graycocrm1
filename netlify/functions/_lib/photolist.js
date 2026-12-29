/* patch PHOTOSAFE: one more photo on the job photo list (gc_kv "gc_photos"): portal.js (a customer's photo, a photo a PM texts in) and sub-photos.js (a sub's).
   Saved by the one writer of the shared lists (_lib/kvlist.js: only over the version it was read from, else read again and join), then looked at once more
   a moment later: a CRM page that was opened before this update still saves the list its own way, and our photo goes back in if it is gone.
     add(kv, rec, { same(list) → a record that is the same picture, or null ; ms: how long until that look })
       → { ok: true [, same: that record] } only when the photo is on the list ; { ok: false, error } when it is not
   A list that cannot be read is an error, never written over. No answer from the database: the network's own error, as in kvlist. */
'use strict';
const KEY = 'gc_photos', TRY_MS = 10000;   /* the list is long: more time than a small one gets; the photo itself is stored already */
const wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
async function add(kv, rec, o){
  o = o || {};
  const has = function(l){ return l.some(function(x){ return x && x.id === rec.id; }); };
  let same = null;
  for (let i = 0; i < 3; i++) {
    const r = await kv.update(KEY, function(l){ same = null; if (has(l)) return null; same = (o.same && o.same(l)) || null; return same ? null : { list: l.concat([rec]), check: has }; }, { ms: TRY_MS });
    if (!r || !r.ok) { if (r && r.error === 'unreadable') throw new Error(KEY + ' unreadable'); return { ok: false, error: (r && r.error) || 'busy' }; }
    if (same) return { ok: true, same: same };
    await wait(o.ms == null ? 1000 : o.ms);
    const c = await kv.look(KEY).catch(function(){ return null; });
    if (!c || !c.list || has(c.list)) return { ok: true };   /* no second look possible: the database said it is written */
  }
  return { ok: false, error: 'busy' };
}
module.exports = { add: add, KEY: KEY };
