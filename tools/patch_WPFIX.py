#!/usr/bin/env python3
"""patch WPFIX: the Employees row's "Send welcome text" preview opened inside the row and was cut off by the section
below it (owner 12/11 screenshot), so Send now could not be reached. The row's preview now floats above the page
(position:fixed, placed under or over the button, scrolls inside itself) and closes on a tap outside. The 👁 Profile card's
inline preview is unchanged. Applies to index.html and tools/welcomeprofile_block.js; a re-run prints "already patched".
  python3 tools/patch_WPFIX.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
P_HTML = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
P_BLOCK = os.path.join(HERE, 'welcomeprofile_block.js')
MARK = '/*WPFIX*/'
REPL = [
  ("'.gcwp-p.inl{position:static;",
   "'.gcwp-p.fx{position:fixed;z-index:10050;overflow:auto;-webkit-overflow-scrolling:touch}.gcwp-p.inl{position:static;"),
  ("function preview(box, p, btn){\n  css(); var old = box.querySelector('.gcwp-p'); if (old) { old.remove(); return; }",
   MARK + "function wpPlace(pan, a){\n"
   "  try { var r = a.getBoundingClientRect(), vh = W.innerHeight || 700, vw = W.innerWidth || 400, w = Math.min(330, vw - 24);\n"
   "    pan.style.width = w + 'px'; pan.style.left = Math.max(12, Math.min(r.left, vw - w - 12)) + 'px';\n"
   "    if (vh - r.bottom - 18 >= 320 || vh - r.bottom >= r.top) { pan.style.top = (r.bottom + 6) + 'px'; pan.style.bottom = 'auto'; pan.style.maxHeight = Math.max(200, vh - r.bottom - 18) + 'px'; }\n"
   "    else { pan.style.bottom = (vh - r.top + 6) + 'px'; pan.style.top = 'auto'; pan.style.maxHeight = Math.max(200, r.top - 18) + 'px'; }\n"
   "  } catch (e) {}\n}\n"
   "function preview(box, p, btn){\n  css(); var old = box.querySelector('.gcwp-p') || (box.__gcwpPan && box.__gcwpPan.isConnected ? box.__gcwpPan : null); if (old) { old.remove(); box.__gcwpPan = null; return; }"),
  ("  box.appendChild(pan); ST.previews++;",
   "  if (p.inline) box.appendChild(pan);\n"
   "  else { pan.className += ' fx'; D.body.appendChild(pan); box.__gcwpPan = pan; wpPlace(pan, btn || box);\n"
   "    var off = function(ev){ if (!pan.isConnected) { D.removeEventListener('pointerdown', off, true); return; }\n"
   "      if (pan.contains(ev.target) || (btn && btn.contains(ev.target))) return; pan.remove(); D.removeEventListener('pointerdown', off, true); };\n"
   "    D.addEventListener('pointerdown', off, true); }\n"
   "  ST.previews++;"),
]
def fix(path):
    t = open(path, encoding='utf-8').read()
    if MARK in t: print('WPFIX: already patched', os.path.basename(path)); return
    for a, b in REPL:
        assert t.count(a) == 1, (path, a[:60], t.count(a))
        t = t.replace(a, b)
    open(path, 'w', encoding='utf-8').write(t); print('WPFIX: patched', os.path.basename(path))
fix(P_HTML); fix(P_BLOCK)
