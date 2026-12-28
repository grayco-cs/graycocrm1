#!/usr/bin/env python3
"""patch NAVYBACK (owner 12/28, two photos of the office computers): "this whole CRM is so bland now ... it's all white. I liked the navy left tab but I do
like the blank tabs once we click them" and "This is my look on my computer". The left menu and the top bar (search box, buttons) are navy again, the way
they were before patch LIGHTBARS; the pages, windows and lists stay light, also the lists that drop down from the two search boxes. The page you are on keeps
its gold mark. Second part (same day): the top bar was gone on Estimates and in an open estimate ("Came back only when hit dashboard"): an old rule hid it
while the estimate screen was open, from the days it covered the whole window; it is a normal page now, so the bar stays.
Colors are changed where they are written (nothing flashes while the page loads). patch_LIGHTBARS.py leaves these places alone once this is in.
Test: tools/tests/test_NAVYBACK.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read()
MARK = '/* patch NAVYBACK */'
if MARK in t: print('NAVYBACK: already patched'); sys.exit(0)
def die(m): sys.exit('NAVYBACK: ' + m)
n = 0
def region(a, b, reps, what):
    """in order: each piece is looked for after the one before it"""
    global t, n
    if t.count(a) != 1: die('%s: %d of the start mark' % (what, t.count(a)))
    i = t.index(a); j = t.index(b, i + len(a)); s = t[i:j]; k = 0
    for x, y in reps:
        q = s.find(x, k)
        if q < 0: die('%s: not found in order: %s' % (what, x[:90]))
        s = s[:q] + y + s[q + len(x):]; k = q + len(y); n += 1
    t = t[:i] + s + t[j:]
def one(x, y):
    global t, n
    if t.count(x) != 1: die('%d of: %s' % (t.count(x), x[:90]))
    t = t.replace(x, y); n += 1
WORD, SOFT = '#a9bdd4', '#8fa8c4'   # the menu's words, a little brighter than they were, so they read
region('e.jsxs("aside",{style:{', 'e.jsx("main",{style:{', [
 ('background:"linear-gradient(180deg,#fff,#FAF8F3)",borderRight:"1px solid #E2DCCD",boxSizing:"border-box"', 'background:`linear-gradient(180deg,${u.side},#162d4a)`'),
 ('borderBottom:"1px solid #EFE9DC"', 'borderBottom:"1px solid #1e3a5f40"'),
 ('color:"#44403c",fontSize:13', 'color:"%s",fontSize:13' % WORD),
 ('fontWeight:800,color:"#1c1917"', 'fontWeight:800,color:"#fff"'),
 ('fontSize:7,color:"#57534e"', 'fontSize:7,color:"%s"' % SOFT),
 ('background:H?"#FCF0CF":"transparent",boxShadow:H?"inset 3px 0 0 #D4A017":"none",color:H?"#1c1917":"#44403c"', 'background:H?"#ffffff1f":"transparent",boxShadow:H?"inset 3px 0 0 #D4A017":"none",color:H?"#fff":"%s"' % WORD),
 ('fontSize:8,color:"#57534e",textAlign:"center",borderTop:"1px solid #EFE9DC"', 'fontSize:8,color:"%s",textAlign:"center",borderTop:"1px solid #1e3a5f40"' % SOFT),
 ('borderTop:"1px solid #EFE9DC"', 'borderTop:"1px solid #1e3a5f40"'),
 ('background:"#F3EEFF"', 'background:"rgba(124,58,237,0.2)"'),
 ('color:"#5b21b6"', 'color:"#c4b5fd"'), ('color:"#3b0764"', 'color:"#e9d5ff"'), ('color:"#5b21b6"', 'color:"#c4b5fd"'),
 ('background:"#fff",border:"1px solid #c4b5fd",color:"#4c1d95"', 'background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.2)",color:"#e9d5ff"'),
 ('border:"2px solid #E2DCCD"', 'border:"2px solid rgba(255,255,255,0.2)"'),
 ('background:"#D4A017",display:"flex"', 'background:"#2563eb",display:"flex"'), ('fontSize:12,color:"#1c1917"', 'fontSize:12,color:"#fff"'),
 ('fontWeight:600,color:"#1c1917"', 'fontWeight:600,color:"#dbe6f2"'), ('fontSize:8,color:"#57534e"', 'fontSize:8,color:"%s"' % SOFT),
 ('background:"#fff",border:"1px solid #E2DCCD",borderRadius:3,color:"#44403c"', 'background:"rgba(255,255,255,0.08)",border:"1px solid rgba(255,255,255,0.15)",borderRadius:3,color:"#9cb3cc"'),
 ('fontSize:8,color:"#57534e"', 'fontSize:8,color:"%s"' % SOFT), ('color:"#44403c",fontSize:9', 'color:"%s",fontSize:9' % WORD)], 'left menu')
one("b.sub.style.color = c ? c.color : '';   /* patch LIGHTBARS */", "b.sub.style.color = c ? c.color === '#1d4ed8' ? '#93c5fd' : c.color === '#0e7490' ? '#67e8f9' : '#86efac' : '';   " + MARK)
one('<meta name="theme-color" content="#FFFFFF">', '<meta name="theme-color" content="#0f1d2f">')
region("'#gc-navsearch-wrap{padding", 'function buildNavSearch(){', [('background:#fff;border:1px solid #D6CFBF;color:#1c1917', 'background:#0a1626;border:1px solid #2b4466;color:#fff'), ('font-size:12px;color:#57534e;pointer', 'font-size:12px;color:%s;pointer' % SOFT)], 'tab search box')
region('bar.id="_masterSearch";', 'setInterval(function(){var aside=document.querySelector("aside")', [
 ('background:#fff;border-bottom:1px solid #E2DCCD', 'background:#0c1a2a;border-bottom:1px solid #1e3a5f'), ('background:#FAF8F3;border:1px solid #D6CFBF;border-radius:6px;color:#1c1917', 'background:#1a2e45;border:1px solid #2b4466;border-radius:6px;color:#e8eef5')], 'search bar')
region("+'#gc-topbar{display:none;", "st.id='gc-topbar-css'", [
 ('background:#fff;border:1px solid #E2DCCD;border-radius:14px;box-shadow:0 4px 16px rgba(28,25,23,.14)', 'background:#0c1a2a;border:1px solid #1e3a5f;border-radius:14px;box-shadow:0 4px 16px rgba(0,0,0,.28)'),
 ('border:1px solid #D6CFBF;background:#fff;color:#1c1917', 'border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.09);color:#e2e8f0'), ('.tb-b:hover{background:#FCF0CF', '.tb-b:hover{background:rgba(255,255,255,.2)'), ('border:2px solid #fff', 'border:2px solid #0c1a2a')], 'toolbar')
one('var estOpen = ov && ov.classList && ov.classList.contains("gcv");', 'var estOpen = ov && ov.classList && ov.classList.contains("gcv") && !ov.classList.contains("gc-rp-tab");   ' + MARK + '   /* a normal page of the CRM: the bar stays */')
open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); print('NAVYBACK: %d edits' % n)
