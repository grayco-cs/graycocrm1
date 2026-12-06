#!/usr/bin/env python3
"""Idempotent patch WKR-CLAIMHELP: ⚙ Admin → 🛡 Insurance claim help never spins on "Loading…" for ever.

Was: renderAdmin showed "Loading…" and, when the read of the content failed (portal server not reachable, an error answer),
pull() resolved with no data and renderAdmin ran again: "Loading…" and another request, in a tight loop, for ever — no error, no way
out. Now a failed read says what went wrong, tries again by itself a few times (2 s, 5 s, 10 s), and has a "Try again" button.
2. Its styles never loaded: patch CH (🎨 Customer choices, loaded earlier) adds a <style id="gcch-css"> and uses the same
class names .gcch-ov / .gcch-x / .gcch-sm. CLAIMHELP's css() saw the id and added nothing, so the admin editor was unstyled and its
windows (job claim step, preview) took CH's .gcch-ov (no scrolling): a long window's buttons (Save note) could not be reached.
Now CLAIMHELP's styles have their own id (gcclh-css) and its window / small-button / close classes are its own (gcclh-ov,
gcclh-sm, gcclh-x; the close button keeps gcch-x too) — CH's sheets are not touched.
Patches index.html (inside <script id="gc-patch-claimhelp"> only) and the block's source tools/claimhelp_tail.js the same way.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
MARK = '/* WKR-CLAIMHELP load-error */'
EDITS = [
 ("var ST = { data: null, at: 0, busy: null };\n",
  "var ST = { data: null, at: 0, busy: null, err: '' };\n"),
 ("  ST.busy = api({ op: 'get' }).then(function(j){ ST.busy = null; if (j && j.ok) { ST.data = j; ST.at = Date.now(); } return ST.data; }, function(){ ST.busy = null; return ST.data; });\n",
  "  ST.busy = api({ op: 'get' }).then(function(j){ ST.busy = null; if (j && j.ok) { ST.data = j; ST.at = Date.now(); ST.err = ''; } else ST.err = s(j && j.error) || ('the server answered ' + ((j && j.__status) || 'nothing')); return ST.data; },\n"
  "    function(e){ ST.busy = null; ST.err = s(e && e.message) || 'the request failed'; return ST.data; });\n"),
 ("  if (!ST.data) { box.innerHTML = '<div class=\"gcch-mut\" style=\"padding:10px\">Loading…</div>'; pull(true).then(function(){ if (box.isConnected) renderAdmin(box); }); return; }\n",
  "  " + MARK + "\n"
  "  /* a failed read: say so, try again by itself a few times, and a Try again button (it looped on \"Loading…\" for ever) */\n"
  "  if (!ST.data) {\n"
  "    var tries = box.__gcchTries || 0;\n"
  "    box.innerHTML = '<div class=\"gcch-mut\" style=\"padding:10px\" data-gcch-loading=\"1\">Loading…</div>';\n"
  "    pull(true).then(function(){\n"
  "      if (!box.isConnected) return;\n"
  "      if (ST.data) { box.__gcchTries = 0; renderAdmin(box); return; }\n"
  "      var wait = [2000, 5000, 10000][tries];\n"
  "      box.innerHTML = '<div class=\"gcch-ro\" data-gcch-loaderr=\"1\" style=\"border-color:#fecaca;background:#fef2f2;color:#991b1b\">Could not load the claim help: ' + esc(ST.err || 'no answer') + '. ' +\n"
  "        (wait ? 'Trying again in ' + Math.round(wait / 1000) + ' s…' : 'Check the connection, then try again.') + '</div><div class=\"gcch-row\"><button type=\"button\" class=\"gcch-btn\" data-gcch-retry=\"1\">↻ Try again</button></div>';\n"
  "      var b = box.querySelector('[data-gcch-retry]'); if (b) b.onclick = function(){ box.__gcchTries = 0; renderAdmin(box); };\n"
  "      if (wait) { box.__gcchTries = tries + 1; setTimeout(function(){ if (box.isConnected && !ST.data && box.querySelector('[data-gcch-loaderr]')) renderAdmin(box); }, wait); }\n"
  "    });\n"
  "    return;\n"
  "  }\n"),
]
MARK2 = '/* WKR-CLAIMHELP own-css */'
SUBS2 = [  # (old, new, count expected)
 ("  if (D.getElementById('gcch-css')) return;\n  var st = D.createElement('style'); st.id = 'gcch-css';",
  "  " + MARK2 + "   /* patch CH has the same style id and window class names: this block uses its own (gcclh-) */\n"
  "  if (D.getElementById('gcclh-css')) return;\n  var st = D.createElement('style'); st.id = 'gcclh-css';", 1),
 ("st.textContent = '.gcch-ov{", "st.textContent = '.gcclh-ov{", 1),
 ("'.gcch-win h2{margin:0 0 4px;font-size:19px}.gcch-x{", "'.gcch-win h2{margin:0 0 4px;font-size:19px}.gcclh-x{", 1),
 ("    '.gcch-sm{min-height:34px;padding:0 10px;font-size:13px}' +", "    '.gcclh-sm{min-height:34px;padding:0 10px;font-size:13px}' +", 1),
 ("@media (max-width:640px){.gcch-ov{padding:0}", "@media (max-width:640px){.gcclh-ov{padding:0}", 1),
 ("ov.className = 'gcch-ov';", "ov.className = 'gcclh-ov';", 1),
 ('<button type="button" class="gcch-x">Close</button>', '<button type="button" class="gcch-x gcclh-x">Close</button>', 1),
 ('class="gcch-btn gcch-sm', 'class="gcch-btn gcclh-sm', 6),
]
def region(src, path):
    if path.endswith('.js'): return 0, len(src)
    a = src.index('<script id="gc-patch-claimhelp">'); assert src.count('<script id="gc-patch-claimhelp">') == 1
    return a, src.index('</script>', a)
def apply2(path):
    src = open(path, encoding='utf-8').read()
    if MARK2 in src:
        print('already patched (css)', os.path.basename(path)); return
    a, b = region(src, path); blk = src[a:b]
    for old, new, n in SUBS2:
        assert blk.count(old) == n, ('anchor count', path, old[:70], blk.count(old), n)
        blk = blk.replace(old, new)
    assert 'gcch-ov' not in blk and 'gcch-sm' not in blk and "'gcch-css'" not in blk, path
    src = src[:a] + blk + src[b:]
    open(path, 'w', encoding='utf-8').write(src)
    print('patched (css)', os.path.basename(path))
def apply(path):
    src = open(path, encoding='utf-8').read()
    if MARK in src:
        print('already patched', os.path.basename(path)); return
    for old, new in EDITS:
        assert src.count(old) == 1, ('anchor count != 1', path, old[:80], src.count(old))
        src = src.replace(old, new)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', os.path.basename(path))
apply(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
apply(os.path.join(here, 'claimhelp_tail.js'))
apply2(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
apply2(os.path.join(here, 'claimhelp_tail.js'))
