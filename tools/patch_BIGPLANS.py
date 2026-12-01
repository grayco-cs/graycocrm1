#!/usr/bin/env python3
"""patch BIGPLANS (owner 12/1): big plan sets (400 pages, 300 MB – 2 GB) on the job, the closed-job archive to Google Drive, lost
jobs' plan sets deleted after 30 days, and "model built → move the plan set to Google Drive" (owner addition).

index.html
  · <script src="bigplans-core.js"> (the shared rules / ZIP / MD5 / resumable upload — the server requires the same file) and
    tools/bigplans_block.js as <script id="gc-patch-bigplans">, right after patch BIGFILES.
  · the owner's set-up list: "Big plan sets: raise the Supabase upload size limit + run docs/bigplans.sql" and the Google Drive
    item now names the archive folders (GrayCo Closed Jobs / GrayCo Plans).
Every anchor is asserted to occur exactly once. Usage: python3 tools/patch_BIGPLANS.py [repo root]
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'): ROOT = os.path.dirname(ROOT) or '.'
def load(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()
def save(rel, s): open(os.path.join(ROOT, rel), 'w', encoding='utf-8').write(s)
def rep(s, old, new):
    n = s.count(old)
    assert n == 1, 'anchor found %d times: %r' % (n, old[:90])
    return s.replace(old, new)

html = load('index.html')
assert 'gc-patch-bigplans' not in html, 'already applied'
block = load('tools/bigplans_block.js')
assert '</script' not in block.lower()

A1 = "W._gcDrive = { status: status, fn: fn, _reset: function(){ ST = { at: 0, v: null }; } };\n})(window);\n</script>\n"
html = rep(html, A1, A1 + '<script src="bigplans-core.js"></script>   <!-- patch BIGPLANS: shared with netlify/functions/_lib/bigplans.js -->\n'
           + '<script id="gc-patch-bigplans">\n' + block + '</script>\n')

A2 = "  { id: 'gdrive', g: 'soon', t: 'Google Drive for big plan sets (files over 50 MB)', how: '1) Google Cloud console"
html = rep(html, A2, "  { id: 'bigplans', g: 'now', t: 'Big plan sets (400 pages, up to 2 GB): raise the upload size limit', how: '1) Supabase dashboard → Storage → Settings → Upload file size limit → 5 GB → Save (Pro plan; the Free plan stops at 50 MB). 2) Supabase → SQL Editor → paste docs/bigplans.sql → Run (every line says OK). Then a job → 📐 Plan sets → ⬆ Upload a big plan set. Closed-job archives and moved plan sets go to Google Drive (the item below): folders GrayCo Closed Jobs and GrayCo Plans are made in the Shared drive by themselves (optional: GDRIVE_ARCHIVE_ID / GDRIVE_PLANS_ID in Netlify to name other folders).' },   /* patch BIGPLANS */\n" + A2)

save('index.html', html)
print('patched index.html (+%d bytes)' % len(block))
