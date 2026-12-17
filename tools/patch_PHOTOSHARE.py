#!/usr/bin/env python3
"""Idempotent patch PHOTOSHARE (owner 12/17): a job's 📷 Photos page (GrayCo Photos) →
  · 📱 Share link — one view-only link (no sub picked) with the chosen photos + the notes staff tick (no prices, no customer name /
    e-mail), 📋 Copy / 💬 Text link (the person's own texting app), listed on the page with "Turn off link";
  · 🏗 Award to a sub — the job in that sub's portal with those photos + notes, through the bid award's own record
    (window._gcAwardSub.putOnJob, now with o.extra: awardVia 'photos' + photoShare);
  · ↩ Take back from <sub> — the award archived (revokedAt / revokedBy), out of their portal.
Runtime: tools/photoshare.js (inserted word for word after GrayCo Photos). Server: netlify/functions/photo-share.js,
netlify/functions/_lib/photoshare.js, subportal.js (my-work: job.shared). The tools/*.js copies (photodl_js.js, awardsub_tail.js)
get the same one-line edits. A second run prints "already patched"."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_PHOTOSHARE__'
JS = open(os.path.join(ROOT, 'tools', 'photoshare.js'), encoding='utf-8').read().rstrip('\n') + '\n'
if MARK in t:   # the runtime block follows tools/photoshare.js word for word
    i = t.index('<script id="gc-patch-photoshare">'); j = t.index('</script>\n', i) + len('</script>\n')
    if t[i:j] == JS: print('PHOTOSHARE: already patched'); sys.exit(0)
    open(p, 'w', encoding='utf-8').write(t[:i] + JS + t[j:]); print('PHOTOSHARE: runtime block refreshed from tools/photoshare.js'); sys.exit(0)
for need in ('__GC_PATCH_U__', '__GC_PATCH_AWARDSUB__', '__GC_PATCH_SUBJOBS__'):
    assert need in t, 'PHOTOSHARE needs ' + need

EDITS = [
    # 1. the Photos bar: 📱 Share link · 🏗 Award to a sub, then the job's links / awarded subs
    ("🔒 Hide all</button></div>';   /* patch CCPHOTOS2 */",
     "🔒 Hide all</button>' + (window._gcPhotoShare ? window._gcPhotoShare.barHtml(0) : '') + '</div>' + (window._gcPhotoShare ? window._gcPhotoShare.stripHtml(S.jobId) : '');   /* patch CCPHOTOS2 */ /* patch PHOTOSHARE */"),
    # 2. ☑ Select mode: the same two buttons for the selection
    ("'<button class=\"dl-b dl-x\" data-a=\"dlexit\" aria-label=\"Cancel selection\">✕</button></div>';",
     "(n && window._gcPhotoShare ? window._gcPhotoShare.barHtml(n) : '') +   /* patch PHOTOSHARE */\n    '<button class=\"dl-b dl-x\" data-a=\"dlexit\" aria-label=\"Cancel selection\">✕</button></div>';"),
    # 3. GrayCo Photos hands its job photo list (GrayCo + CompanyCam, as shown) to the share sheet
    ("  addFromPortal: addFromPortal, askCustomer: askCustomer,",
     "  addFromPortal: addFromPortal, askCustomer: askCustomer, psJobPhotos: function(id){ return jobPhotos(id); },   /* patch PHOTOSHARE */"),
    # 4. the award record: one more way in (o.extra → the row: awardVia 'photos', photoShare)
    ("r.award = { key: s(o.key), jobId: s(o.jobId), from: o.from || 'bid', auto: !!o.auto, at: nowIso(), by: me() };",
     "r.award = { key: s(o.key), jobId: s(o.jobId), from: o.from || 'bid', auto: !!o.auto, at: nowIso(), by: me() };\n    if (o.extra && typeof o.extra === 'object') Object.assign(r, o.extra);   /* patch PHOTOSHARE: awarded from 📷 Photos (awardVia, photoShare) */"),
]
def once(src, old, new, what):
    n = src.count(old); assert n == 1, ('PHOTOSHARE anchor', what, n, old[:90]); return src.replace(old, new)
for i, (old, new) in enumerate(EDITS):
    t = once(t, old, new, i + 1)

# 5. the runtime, word for word from tools/photoshare.js, right after GrayCo Photos
ANCH = "try { console.log('[GC] GrayCo Photos ready (patch U2): _gcPhotos.open() · _gcPhotoStats(jobId)'); } catch (e) {}\n})();\n\n</script>\n"
assert MARK in JS and JS.startswith('<script id="gc-patch-photoshare">') and JS.rstrip().endswith('</script>') and JS.count('</script>') == 1
t = once(t, ANCH, ANCH + JS, 'runtime')
open(p, 'w', encoding='utf-8').write(t)

# the tools/*.js copies of those blocks
for fn, idx in (('photodl_js.js', [0, 1]), ('awardsub_tail.js', [3])):
    f = os.path.join(ROOT, 'tools', fn)
    if not os.path.exists(f): continue
    c = open(f, encoding='utf-8').read(); ch = False
    for i in idx:
        old, new = EDITS[i]
        if new in c: continue
        if c.count(old) == 1: c = c.replace(old, new); ch = True
    if ch: open(f, 'w', encoding='utf-8').write(c); print('PHOTOSHARE: tools/' + fn + ' kept in step')
print('PHOTOSHARE: patched ' + p)
