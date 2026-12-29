#!/usr/bin/env python3
"""PHOTOSAFE (12/28): two people save the job photo list (or the job chat) in the same moment: both stay.
  · portal.js (a customer's photo, a texted-in photo) and sub-photos.js (a sub's photo) add through _lib/photolist.js → _lib/kvlist.js;
  · the page's own photo list and job chat go up only over the version just read (gc-patch-ifsame), else they are read again, joined and sent again;
  · on the same version of a record the cloud's copy stays, and the marks only the server sets are always the cloud's; a removed photo stays removed;
  · others were quicker many times in a row: the next try comes within seconds, not minutes;
  · a photo added by a customer, a sub or marketing is looked after for half an hour (db-watch-scheduled.js → _lib/photolist.js look);
  · a sub whose photo did not go through reads that, not "could not load".
Idempotent. python3 tools/patch_PHOTOSAFE.py [repo folder]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
n = 0
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def save(f, a, b):
    global n
    if a != b: open(os.path.join(R, f), 'w', encoding='utf-8', newline='').write(b); n += 1
def ed(t, old, new, what):
    if new in t: return t
    if t.count(old) != 1: sys.exit('PHOTOSAFE: %s found %d times' % (what, t.count(old)))
    return t.replace(old, new)
def fn(t, head, new, what):
    """a whole top-level function, from its head to the first closing brace at the start of a line"""
    if new in t: return t
    if t.count(head) != 1: sys.exit('PHOTOSAFE: %s found %d times' % (what, t.count(head)))
    i = t.index(head); return t[:i] + new + t[t.index('\n}\n', i) + 3:]

f = 'netlify/functions/portal.js'; t = t0 = rd(f)
t = fn(t, "async function photoRecAdd(rec){\n", """async function photoRecAdd(rec){   /* patch PHOTOSAFE: _lib/photolist.js; true only when the photo is on the list */
  const r = await require('./_lib/photolist.js').add(KVL, rec, { same: function(l){ try { return require('./_lib/dupes.js').photoDup(l, rec); } catch (e) { return null; } } });   /* patch NODUPES: the same photo (contents) on the same job is already there — not added twice */
  if (r.same) rec.dupOf = s(r.same.id);
  return r.ok;
}
""", 'photoRecAdd')
t = ed(t, "/* gc_photos is the GrayCo Photos list (a JSON list, as the app and sub-photos.js write it): read, add, write back, check */", "/* gc_photos is the GrayCo Photos list (the app, the sub site and this portal write it) */", 'the comment above it')
save(f, t0, t)

f = 'netlify/functions/sub-photos.js'; t = t0 = rd(f)
t = fn(t, "async function addRecord(rec){\n", """async function addRecord(rec){   /* patch PHOTOSAFE: _lib/photolist.js; true only when the photo is on the list */
  const kv = require('./_lib/kvlist.js').make({ url: sbUrl, headers: H });
  return (await require('./_lib/photolist.js').add(kv, rec, { ms: module.exports._core.CHECK_MS })).ok;
}
""", 'addRecord')
t = ed(t, "/* the record goes into gc_photos the way the app does it: read, add, write the whole list back; the app merges\n   (union by id) on its next push, and this checks a moment later that the record is still there */", "/* the record goes into gc_photos, the list the app keeps (it joins by id) */", 'the comment above it')
t = ed(t, "    return reply(503, headers, { ok: false, error: 'We could not load the photos just now. Please try again in a minute.' });", "    return reply(503, headers, { ok: false, error: action === 'upload' ? 'The photo did not go through. Please send it again in a minute.' : 'We could not load the photos just now. Please try again in a minute.' });", 'the word for an upload')
save(f, t0, t)

f = 'index.html'; t = t0 = rd(f)
t = ed(t, "      L.absorb(cl.list);\n      var merged", "      L.still = cl.at && cl.at === L.tried ? (L.still || 0) + 1 : 0; L.tried = cl.at;   /* patch PHOTOSAFE: has the cloud copy moved since the last try? */\n      L.absorb(cl.list);\n      var merged", 'the version last tried')
t = ed(t, "var o = L.map[r.id]; if (!o || (!o._local && stampOf(r) > stampOf(o))) { L.map[r.id] = r; put.push(r); } });", "var o = L.map[r.id], n = o ? joinRec(o, r) : r; if (n !== o) { L.map[r.id] = n; put.push(n); } });   /* patch PHOTOSAFE */", 'taking in the cloud copy')
t = ed(t, "function clean(r){ var o = {}; Object.keys(r).forEach(function(k){ if (k.charAt(0) !== '_') o[k] = r[k]; }); return o; }\nfunction SyncList(", """/* patch PHOTOSAFE: the same record here (o) and in the cloud (r): the newer one, but
     · removed stays removed when the other person changed it on a page that had not seen that yet (nothing here un-removes a photo or a chat line;
       a CompanyCam choice record can be set again, that is its own thing);
     · the marks only the server sets (kept for marketing, archived) are always the cloud's. Returns o itself when nothing changes here. */
var SRV_MARKS = ['mktKeep', 'mktKeepBy', 'mktKeepAt', 'qArchive', 'fileArchive'];
function joinRec(o, r){
  if (o._local) return o;
  var n = stampOf(r) > stampOf(o) ? r : o, x = n === o ? r : o;
  if (x.deleted === true && n.deleted == null && n.source !== 'ccflag') n = Object.assign({}, n, { deleted: true, deletedAt: x.deletedAt, deletedBy: x.deletedBy, updatedAt: new Date((Date.parse(stampOf(n)) || Date.now()) + 1).toISOString() });
  if (n === r) return n;
  var m = SRV_MARKS.filter(function(k){ return n[k] !== r[k] && JSON.stringify(n[k]) !== JSON.stringify(r[k]); }); if (!m.length) return n;
  n = Object.assign({}, n); m.forEach(function(k){ if (r[k] === undefined) delete n[k]; else n[k] = r[k]; });
  if (r.qArchive && r.thumbRef) n.thumbRef = r.thumbRef;   /* an archived photo's small picture */
  return n;
}
function clean(r){ var o = {}; Object.keys(r).forEach(function(k){ if (k.charAt(0) !== '_') o[k] = r[k]; }); return o; }
function SyncList(""", 'one record from two places')
t = ed(t, """        body: JSON.stringify({ key: key, value: merged, updated_at: at }) }).then(function(r){
        if (!r.ok) throw new Error('HTTP ' + r.status);
        L.fails = 0; L.lastPush = Date.now(); L.err = '';
""", """        body: JSON.stringify({ key: key, value: merged, updated_at: at }), __gcIfAt: cl.at || undefined }).then(function(r){   /* patch PHOTOSAFE: only over the version just read */
        if (r.status === 409 && r.headers && r.headers.get && r.headers.get('x-gc-raced')) throw Object.assign(new Error('somebody else was saving'), { raced: true });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        L.fails = 0; L.raced = 0; L.lastPush = Date.now(); L.err = '';
""", 'photo list save')
t = ed(t, """    }).catch(function(e){
      L.fails++; L.err = String(e && e.message || e);
      L.schedule(Math.min(300000, 4000 * Math.pow(2, Math.min(L.fails, 7))));
    }).then(function(){ L.pushing = false; emit('sync'); });""", """    }).catch(function(e){
      if (e && e.raced && (L.raced = (L.raced || 0) + 1) <= 6) { L.err = e.message; L.schedule(200 + Math.random() * 300 * L.raced); return; }   /* patch PHOTOSAFE: read again, join, send again right away; it stays marked as not sent until it is in */
      if (e && e.raced && !L.still) { L.err = e.message; L.schedule(3000 + Math.random() * 5000); return; }   /* others really were quicker each time: again in a few seconds. The cloud copy has not moved = the save itself fails: longer and longer waits, below */
      L.fails++; L.err = String(e && e.message || e);
      L.schedule(Math.min(300000, 4000 * Math.pow(2, Math.min(L.fails, 7))));
    }).then(function(){ L.pushing = false; emit('sync'); });""", 'photo list retry')
t = ed(t, "arr(mine).forEach(function(r){ if (!r || !r.id) return; var o = by[r.id]; if (!o || stampOf(r) >= stampOf(o)) by[r.id] = r; });\n  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return s(a.at) < s(b.at)", "arr(mine).forEach(function(r){ if (!r || !r.id) return; var o = by[r.id]; if (!o || stampOf(r) > stampOf(o)) by[r.id] = r; });   /* patch PHOTOSAFE: the same version = the cloud's copy, with the marks the server put on it (kept for marketing, archived); every change made here has a newer stamp */\n  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return s(a.at) < s(b.at)", 'same version')
save(f, t0, t)
print('PHOTOSAFE:', 'patched %d files' % n if n else 'already patched')
