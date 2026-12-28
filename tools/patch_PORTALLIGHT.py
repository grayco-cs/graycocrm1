#!/usr/bin/env python3
"""patch PORTALLIGHT (owner 12/27, pick 2): the dark top of the customer / sub portal becomes light: white, dark words, gold accent, the GrayCo logo in
its own dark indigo (it was white, made for the dark bar), the tab you are on in gold. The bar over an opened sheet the same. Nothing moves.
A phone that already has the portal on its home screen keeps a dark strip behind the clock (Apple's clock is white there); a new one gets the
normal clock. Edits portal.html and portal.webmanifest. Test: tools/tests/test_LIGHTBARS.mjs (part C). Idempotent."""
import base64, os, re, struct, sys, zlib
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = os.path.join(root, 'portal.html'); n = 0
t = open(p, encoding='utf-8', newline='').read()
TOP = 'linear-gradient(#0F1D2F env(safe-area-inset-top,0px),#fff 0)'
R = [
 ('header{background:var(--navy);color:#fff;', 'header{background:%s;color:var(--ink);border-bottom:1px solid var(--edge);' % TOP),
 ('border-radius:22px;background:var(--navy2);display:flex;align-items:center;justify-content:center;color:#fff;text-decoration:none}', 'border-radius:22px;background:var(--goldBg);border:1px solid var(--gold);display:flex;align-items:center;justify-content:center;color:var(--ink);text-decoration:none}'),
 ('border:1px solid var(--line);background:transparent;color:#fff;font:600 13px inherit', 'border:1px solid var(--edge);background:#fff;color:var(--ink);font:600 13px inherit'),
 ('.lang b{color:var(--gold)}', '.lang b{color:var(--goldDk)}'),
 ('border:1px solid var(--line);background:transparent;color:var(--soft);font-family:inherit;font-size:13px', 'border:1px solid var(--edge);background:#fff;color:var(--mute);font-family:inherit;font-size:13px'),
 ('gap:2px;border-top:1px solid var(--line);padding-top:10px', 'gap:2px;border-top:1px solid var(--rule);padding-top:10px'),
 ('.hello .sm{font-size:13px;color:var(--soft)}', '.hello .sm{font-size:13px;color:var(--mute)}'),
 ('nav.tabs button[aria-selected="true"]{background:var(--navy);color:#fff;box-shadow:none;border-color:var(--navy)}', 'nav.tabs button[aria-selected="true"]{background:var(--goldBg);color:var(--ink);box-shadow:none;border-color:var(--gold)}'),
 ('12px 10px;background:var(--navy);color:#fff}', '12px 10px;background:%s;color:var(--ink);border-bottom:1px solid var(--edge)}' % TOP),
 ('.sheet-top .back{background:transparent;color:#fff;border-color:var(--line)}', '.sheet-top .back{background:#fff;color:var(--ink);border-color:var(--edge)}'),
 ('border-radius:22px;border:0;background:var(--navy2);color:#fff;font-size:16px;cursor:pointer}', 'border-radius:22px;border:1px solid var(--edge);background:var(--bg);color:var(--ink);font-size:16px;cursor:pointer}'),
 ('<meta name="theme-color" content="#0F1D2F">', '<meta name="theme-color" content="#FFFFFF">'),
 ('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">', '<meta name="apple-mobile-web-app-status-bar-style" content="default">'),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('PORTALLIGHT: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
# the header logo: the same picture, its white made the brand's indigo (only the PNG's color table changes)
m = re.search(r'<img class="logo" alt="GrayCo Construction Services" src="data:image/png;base64,([^"]+)"', t)
if not m: sys.exit('PORTALLIGHT: the header logo')
raw = base64.b64decode(m.group(1)); i = raw.index(b'PLTE'); ln = struct.unpack('>I', raw[i - 4:i])[0]; pal = bytearray(raw[i + 4:i + 4 + ln]); ch = 0
for k in range(0, ln, 3):
    if min(pal[k:k + 3]) > 127: pal[k:k + 3] = bytes((20, 6, 101)); ch += 1
if ch:
    new = raw[:i] + b'PLTE' + bytes(pal) + struct.pack('>I', zlib.crc32(b'PLTE' + bytes(pal)) & 0xffffffff) + raw[i + 8 + ln:]
    t = t.replace(m.group(1), base64.b64encode(new).decode()); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
w = os.path.join(root, 'portal.webmanifest'); j = open(w, encoding='utf-8', newline='').read(); j2 = j.replace('_color": "#0F1D2F"', '_color": "#FFFFFF"')
if j2 != j: open(w, 'w', encoding='utf-8', newline='').write(j2); n += 1
print('PORTALLIGHT: %d edits' % n if n else 'PORTALLIGHT: already patched')
