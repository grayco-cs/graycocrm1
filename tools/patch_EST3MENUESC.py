#!/usr/bin/env python3
"""EST3MENUESC: the estimate ⋯ menu also closes on Escape and when the screen changes (tab switch). Idempotent."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
OLD = "if (!m.contains(ev.target) && ev.target !== anchor) { m.remove(); D.removeEventListener('pointerdown', off, true); } }, true); }, 0);\n}"
NEW = ("if (!m.contains(ev.target) && ev.target !== anchor) { m.remove(); D.removeEventListener('pointerdown', off, true); } }, true); }, 0);\n"
       "  /* EST3MENUESC */ var esc3 = function(ev){ if (!m.isConnected) { D.removeEventListener('keydown', esc3, true); return; } if (ev.key === 'Escape') { m.remove(); D.removeEventListener('keydown', esc3, true); } }; D.addEventListener('keydown', esc3, true);\n"
       "  var gone3 = function(){ if (!anchor.isConnected || !anchor.getClientRects().length) { m.remove(); return; } if (m.isConnected) W.requestAnimationFrame(function(){ later(gone3, 400); }); }; later(gone3, 400);\n}")
if '/* EST3MENUESC */' in s:
    print('EST3MENUESC already patched'); sys.exit(0)
if s.count(OLD) != 1:
    print('EST3MENUESC: anchor not found once (%d)' % s.count(OLD)); sys.exit(1)
open(p, 'w', encoding='utf-8').write(s.replace(OLD, NEW))
print('EST3MENUESC patched')
