#!/usr/bin/env python3
"""patch PHONEFILE (owner 12/19, iPhone, a commercial job: "I'm trying to add file and a receipt in here and it's not reading taking
it and froze here"; then a black screen on coming back to the app, and frozen again on reopening it).

tools/phonefile.js (put on the page between PHONEFILE markers, refreshed when the file changed): 📷 Add Photo/File on the phone job
screen asks Receipt / Job photo / File; a receipt is made small and upright, saved to the job's Documents, read with a clear
"Reading…" state and a time limit, and becomes a job expense (or "Save without reading" opens the same form empty). Coming back to
the app closes anything left covering the screen and stops / restarts the camera.

Small marker-tagged edits in the existing code:
  • FIELDFILE's addPhotoFile hands the pick to window._gcPhoneFile.pick; window._gcFP gets addJobDoc / docsUpload.
  • GrayCo Photos (patch U2): a big picture is made small before it is queued (and a big one already waiting, before it is sent);
    each try has a 60 s limit; a picture that failed twice is "stuck" (no more retries; 📎 Couldn't save — retry or discard);
    the first try after a start waits 6 s; window._gcPhotos.stuck / retryStuck / discardStuck; the camera never reuses a stream
    that was stopped while the app was in the background.

Idempotent: a second run prints "already patched".
  python3 tools/patch_PHONEFILE.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OPEN = '<script id="gc-patch-phonefile">'
CLOSE = '</script><!-- /PHONEFILE -->'
M = '/*PHONEFILE*/'

src = open(path, encoding='utf-8').read()
orig = src

EDITS = [
  ("function addPhotoFile(p){",
   "function addPhotoFile(p){ if (p && W._gcPhoneFile && typeof W._gcPhoneFile.pick === 'function') return W._gcPhoneFile.pick(p); " + M),
  ("addPhotoFile: function(pid){ return addPhotoFile(proj(pid)); },",
   "addPhotoFile: function(pid){ return addPhotoFile(proj(pid)); }, addJobDoc: addJobDoc, docsUpload: docsUpload, " + M),
  ("    var buf = await f.arrayBuffer();\n    var h = await fp(buf), key = jobId + '|' + h;",
   "    try { if (window._gcPhoneFile && f.size > 1500000) f = await window._gcPhoneFile.shrink(f); } catch (e) {}   /* PHONEFILE: a big picture is made small before it is kept */\n"
   "    var buf = await f.arrayBuffer();\n    var h = await fp(buf), key = jobId + '|' + h;"),
  ("      if (it.nextAt && it.nextAt > Date.now()) { next = Math.min(next, it.nextAt); continue; }",
   "      if (it.state === 'stuck') continue;   /* PHONEFILE: failed twice: waits for 📎 retry / discard */\n"
   "      if (it.nextAt && it.nextAt > Date.now()) { next = Math.min(next, it.nextAt); continue; }"),
  ("      try { await step(it); }",
   "      try { await Promise.race([step(it), new Promise(function(_, no){ later(function(){ no(new Error('the upload took too long')); }, 60000); })]); }   " + M),
  ("qerr = it.err; it.nextAt = Date.now() + backoff(it.tries); await iput('queue', it).catch(function(){}); }",
   "qerr = it.err; it.nextAt = Date.now() + backoff(it.tries); if (it.state === 'new' && it.tries >= 2 && !/not ready yet/.test(it.err)) { it.state = 'stuck'; it.stuckAt = Date.now(); try { window.dispatchEvent(new Event('gc-photos-stuck')); } catch (x) {} } " + M + " await iput('queue', it).catch(function(){}); }"),
  ("  if (it.state === 'new') {\n    if (typeof window._gcStoreFile !== 'function') throw new Error('file storage is not ready yet');\n    var meta = await window._gcStoreFile(it.blob, { kind: 'photo', pid: rec.jobId, name: it.name });",
   "  if (it.state === 'new') {\n    if (typeof window._gcStoreFile !== 'function') throw new Error('file storage is not ready yet');\n"
   "    if (it.blob && it.blob.size > 1500000 && window._gcPhoneFile && !it.shrunk) { it.shrunk = 1; try { var sm = await window._gcPhoneFile.shrink(new File([it.blob], it.name || 'photo.jpg', { type: it.blob.type || 'image/jpeg' })); if (sm && sm.size < it.blob.size) { it.blob = sm; it.name = sm.name || it.name; } } catch (e) {} await iput('queue', it).catch(function(){}); }   /* PHONEFILE: a big one from before: small first */\n"
   "    var meta = await window._gcStoreFile(it.blob, { kind: 'photo', pid: rec.jobId, name: it.name });"),
  ("if (a.length) kick(2500);", "if (a.length) kick(6000); " + M),
  ("  work: function(){ kick(0); },",
   "  work: function(){ kick(0); },\n"
   "  stuck: function(){ return iall('queue').then(function(a){ return a.filter(function(x){ return x && x.state === 'stuck'; }).map(function(x){ var r = PH.map[x.recId] || {}; return { qid: x.qid, recId: x.recId, jobId: s(r.jobId), name: x.name, size: x.blob ? x.blob.size : 0, tries: x.tries || 0, err: x.err || '' }; }); }); },   " + M + "\n"
   "  retryStuck: function(qid){ return iget('queue', qid).then(function(x){ if (!x) return false; x.state = 'new'; x.tries = 0; x.nextAt = 0; x.err = ''; return iput('queue', x).then(function(){ kick(100); return true; }); }); },\n"
   "  discardStuck: function(qid){ return iget('queue', qid).then(function(x){ if (!x) return false; return idel('queue', qid).then(function(){ var r = PH.map[x.recId]; if (r) return PH.save(Object.assign({}, r, { deleted: true, archived: true, archivedAt: nowIso(), archivedWhy: 'could not be saved from this phone' })); }).then(function(){ queueCount(); emit(KEY_PH); return true; }); }); },"),
  ("  if (stream) { v.srcObject = stream; if (note) note.textContent = ''; return; }",
   "  if (stream && !(stream.getVideoTracks && stream.getVideoTracks().some(function(t){ return t.readyState === 'live'; }))) stream = null;   /* PHONEFILE: stopped while the app was in the background */\n"
   "  if (stream) { v.srcObject = stream; if (note) note.textContent = ''; return; }"),
]
for old, new in EDITS:
    if new in src: continue
    n = src.count(old)
    if n != 1: raise SystemExit('PHONEFILE: anchor found %d times: %r' % (n, old[:80]))
    src = src.replace(old, new)

js = open(os.path.join(HERE, 'phonefile.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in js.lower(): raise SystemExit('PHONEFILE: phonefile.js holds </script>')
block = OPEN + '\n' + js + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('PHONEFILE: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]
if src.count(OPEN) != 1: raise SystemExit('PHONEFILE: block found %d times' % src.count(OPEN))

if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('PHONEFILE: patched')
else:
    print('PHONEFILE: already patched')
