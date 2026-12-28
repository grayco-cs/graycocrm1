#!/usr/bin/env python3
"""patch LIGHTBARS (owner 12/27, pick 2): the dark left menu and the dark top bars become light like the rest: white / warm light grey, brand gold as
the accent, dark text, the page you are on clearly marked (gold bar on the left, gold tint, bold). Nothing moves, nothing is renamed: colors only.
Changed where the colors are written (no second style on top, so nothing flashes dark while the page loads): the app's left menu, the tab search,
Show / Hide Tabs, the search bar with its results, the toolbar and its menu, the phone's bottom bar and More panel in the full view, and the title
bars of the pages and windows that had the same dark bar. Left dark on purpose: photo and file viewers, TV pages, short notices.
The customer / sub portal has its own: tools/patch_PORTALLIGHT.py. Test: tools/tests/test_LIGHTBARS.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
INK, INK2, MUTE, LINE, GOLD, TINT, WARM = '#1c1917', '#44403c', '#57534e', '#E2DCCD', '#D4A017', '#FCF0CF', '#FAF8F3'
def die(m): sys.exit('LIGHTBARS: ' + m)
if 'patch NAVYBACK' in t: print('LIGHTBARS: already patched (the left menu and top bar are navy again: patch NAVYBACK, owner 12/28)'); sys.exit(0)
def region(a, b, reps, what):
    """color swaps between two marks only; a swap already made is skipped"""
    global t, n
    if t.count(a) != 1: die('%s: %d of the start mark' % (what, t.count(a)))
    i = t.index(a); j = t.index(b, i + len(a)); s = t[i:j]
    for x, y in reps:
        if x in s: s = s.replace(x, y); n += 1
        elif y not in s: die('%s: not found: %s' % (what, x[:80]))
    t = t[:i] + s + t[j:]
def one(x, y):
    global t, n
    if y in t: return
    if t.count(x) != 1: die('%d of: %s' % (t.count(x), x[:90]))
    t = t.replace(x, y); n += 1

# ── the app's left menu ──
region('e.jsxs("aside",{style:{', 'e.jsx("main",{style:{', [
 ('background:`linear-gradient(180deg,${u.side},#162d4a)`', 'background:"linear-gradient(180deg,#fff,%s)",borderRight:"1px solid %s",boxSizing:"border-box"' % (WARM, LINE)),
 ('1px solid #1e3a5f40', '1px solid #EFE9DC'),
 ('cursor:"pointer",color:"#6b8ab5",fontSize:13', 'cursor:"pointer",color:"%s",fontSize:13' % INK2),
 ('fontSize:12,fontWeight:800,color:"#fff"', 'fontSize:12,fontWeight:800,color:"%s"' % INK),
 ('fontSize:7,color:"#6b8ab5"', 'fontSize:7,color:"%s"' % MUTE),
 ('background:H?"#ffffff15":"transparent",color:H?"#fff":"#7a95b5",fontSize:11,fontWeight:H?600:400', 'background:H?"%s":"transparent",boxShadow:H?"inset 3px 0 0 %s":"none",color:H?"%s":"%s",fontSize:11,fontWeight:H?700:500' % (TINT, GOLD, INK, INK2)),
 ('color:"#4a6a8a"', 'color:"%s"' % MUTE),
 ('background:"rgba(124,58,237,0.2)"', 'background:"#F3EEFF"'), ('color:"#c4b5fd"', 'color:"#5b21b6"'), ('fontWeight:700,color:"#e9d5ff"', 'fontWeight:700,color:"#3b0764"'), ('color:"#a78bfa"', 'color:"#5b21b6"'),
 ('background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.2)",color:"#e9d5ff"', 'background:"#fff",border:"1px solid #c4b5fd",color:"#4c1d95"'),
 ('border:"2px solid rgba(255,255,255,0.2)"', 'border:"2px solid %s"' % LINE),
 ('background:"#2563eb",display:"flex"', 'background:"%s",display:"flex"' % GOLD), ('justifyContent:"center",fontSize:12,color:"#fff"', 'justifyContent:"center",fontSize:12,color:"%s"' % INK),
 ('color:"#bccce0"', 'color:"%s"' % INK), ('fontSize:8,color:"#6b8ab5"', 'fontSize:8,color:"%s"' % MUTE),
 ('background:"rgba(255,255,255,0.08)",border:"1px solid rgba(255,255,255,0.15)",borderRadius:3,color:"#9cb3cc"', 'background:"#fff",border:"1px solid %s",borderRadius:3,color:"%s"' % (LINE, INK2)),
 ('color:"#5a7a9a"', 'color:"%s"' % MUTE), ('color:"#6b8ab5",fontSize:9', 'color:"%s",fontSize:9' % INK2),
], 'left menu')
# the installed iPhone app: Apple's clock there is white, so the strip behind it stays dark and the menu starts under it
one('aside { padding-top: max(env(safe-area-inset-top), 44px) !important; }', 'aside { border-top: max(env(safe-area-inset-top), 44px) solid #0c1a2a !important; } /* patch LIGHTBARS */')
one('<meta name="theme-color" content="#0f1d2f">', '<meta name="theme-color" content="#FFFFFF">')

# the company under the logo: the pale tones were made for the dark menu; on white it is the company's own dark tone
one("b.sub.style.color = c ? c.color === '#1d4ed8' ? '#93c5fd' : c.color === '#0e7490' ? '#67e8f9' : '#86efac' : '';", "b.sub.style.color = c ? c.color : '';   /* patch LIGHTBARS */")

# ── search tabs, in the left menu ──
region("'#gc-navsearch-wrap{padding", 'function buildNavSearch(){', [
 ('background:#111;border:1px solid #2a2a2a;color:#fff', 'background:#fff;border:1px solid #D6CFBF;color:' + INK), ('font-size:12px;color:#555;pointer', 'font-size:12px;color:%s;pointer' % MUTE),
 ('background:#1a1a1a;border:1px solid #333', 'background:#fff;border:1px solid ' + LINE), ('0 8px 24px rgba(0,0,0,.6)', '0 8px 24px rgba(28,25,23,.18)'),
 ('font-weight:600;color:#ddd', 'font-weight:600;color:' + INK), ('border-bottom:1px solid #222', 'border-bottom:1px solid #EFE9DC'), ('background:#2a2a2a;color:#fff', 'background:%s;color:%s' % (TINT, INK)),
 ('font-size:10px;color:#555', 'font-size:10px;color:' + MUTE)], 'tab search')
# ── Show / Hide Tabs ──
region("'#gc-navset-box{", "gc-navset-toggle.on .gc-navset-knob", [
 ('background:#1a1a1a;border:1px solid #333', 'background:#fff;border:1px solid ' + LINE), ('.gc-navset-row:hover{background:#222;}', '.gc-navset-row:hover{background:%s;}' % WARM), ('.gc-navset-row.locked{opacity:.4;}', '.gc-navset-row.locked{opacity:.65;}'), ('.off{background:#444;}', '.off{background:#a8a29e;}')], 'tabs window')
i0 = t.index("Show / Hide Tabs</div>"); a0 = t.rindex('<div style="font-size:17px;font-weight:800;color:', 0, i0); b0 = t.index('Required</span>', i0); s = t[a0:b0]; s0 = s
for x, y in [('font-weight:800;color:#fff;">', 'font-weight:800;color:%s;">' % INK), ('color:#666;font-size:20px', 'color:%s;font-size:20px' % INK2), ('font-size:12px;color:#888', 'font-size:12px;color:' + MUTE), ('background:#2a2a2a;border:1px solid #444;color:#ccc', 'background:#fff;border:1px solid #D6CFBF;color:' + INK), ('font-size:13px;color:#ddd', 'font-size:13px;color:' + INK), ('font-size:10px;color:#555', 'font-size:10px;color:' + MUTE)]:
    if x in s: s = s.replace(x, y); n += 1
    elif y not in s: die('tabs window words: ' + x)
t = t[:a0] + s + t[b0:]

# ── the search bar at the top and its results ──
region('bar.id="_masterSearch";', 'setInterval(function(){var aside=document.querySelector("aside")', [
 ('background:#0c1a2a;border-bottom:1px solid #1e3a5f', 'background:#fff;border-bottom:1px solid ' + LINE), ('background:#1a2e45;border:1px solid #1e3a5f;border-radius:6px;color:#e8eef5', 'background:%s;border:1px solid #D6CFBF;border-radius:6px;color:%s' % (WARM, INK)),
 ('background:#1a2e45;border:1px solid #1e3a5f;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.6)', 'background:#fff;border:1px solid %s;border-radius:8px;box-shadow:0 8px 32px rgba(28,25,23,.2)' % LINE)], 'search bar')
region("function highlight(text,q){", '__GC_PATCH_FEATSEARCH__', [
 ("background:#c4a46944;color:#fff", "background:#F6DE97;color:" + INK), ('on?"#ffffff14":"transparent"', 'on?"%s":"transparent"' % TINT), ('background=\\"#ffffff08\\"', 'background=\\"%s\\"' % WARM),
 ('#1e3a5f44', '#EFE9DC'), ('#c4a469;border', '#8A5A00;border'), ('#e8eef5', INK), ('#6b8ab5', MUTE), ('#9fb6d3', INK2),
 ("hi ? '#fecaca' : md ? '#fde68a' : '#cbd5e1'", "hi ? '#991b1b' : md ? '#854d0e' : '#475569'"), ("Won: ['#bbf7d0'", "Won: ['#166534'"), ("['#cbd5e1', '#64748b33']", "['#475569', '#64748b33']"), ("['#e9d5ff', '#a855f72e']", "['#6b21a8', '#a855f72e']"), ("['#bfdbfe', '#3b82f62e']", "['#1e40af', '#3b82f62e']")], 'search results')

# ── the toolbar in that bar ──
region("+'#gc-topbar{display:none;", "st.id='gc-topbar-css'", [
 ('background:#0c1a2a;border:1px solid #1e3a5f;border-radius:14px;box-shadow:0 4px 16px rgba(0,0,0,.28)', 'background:#fff;border:1px solid %s;border-radius:14px;box-shadow:0 4px 16px rgba(28,25,23,.14)' % LINE),
 ('border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:#e2e8f0', 'border:1px solid #D6CFBF;background:#fff;color:' + INK), ('.tb-b:hover{background:rgba(255,255,255,.17)', '.tb-b:hover{background:' + TINT), ('border:2px solid #0c1a2a', 'border:2px solid #fff'),
 ('background:#0f1d2f;border:1px solid #1e3a5f;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.4)', 'background:#fff;border:1px solid %s;border-radius:12px;box-shadow:0 10px 30px rgba(28,25,23,.2)' % LINE), ('background:transparent;color:#e2e8f0', 'background:transparent;color:' + INK), ('button:hover{background:rgba(255,255,255,.1)}', 'button:hover{background:%s}' % TINT)], 'toolbar')

# ── the phone's full view: bottom bar + More panel; the old field bar ──
region("    '#gc-mobile-bottom-nav {',\n      'position: fixed;", "'#gc-mobile-menu-overlay {'", [
 ("'background: #0c1e2b;',", "'background: #fff;',"), ("'box-shadow: 0 -4px 20px rgba(0,0,0,0.4);',", "'box-shadow: 0 -4px 20px rgba(28,25,23,.12);',"), ("'color: #6b8ab5;',", "'color: %s;'," % MUTE), ("'color: #d4a017;',", "'color: %s; font-weight: 800; background: %s;'," % (INK, TINT)),
 ("'border-top: 1px solid #1e3a5f;',", "'border-top: 1px solid %s;'," % LINE), ("'color: #e8eef5;',", "'color: %s;'," % INK), ("'border-bottom: 1px solid #1e3a5f;',", "'border-bottom: 1px solid #EFE9DC;',"), ("active { background: #1e3a5f; }", "active { background: %s; }" % TINT)], 'phone bars')
region('"._fmBar{display:none;position:fixed', '"._fmToggleBtn{', [('background:#0a1524;border-top:1px solid #1e3a5f', 'background:#fff;border-top:1px solid ' + LINE), ('color:#8fa8c4', 'color:' + MUTE), ('._on{color:#fff;}', '._on{color:%s;}' % INK)], 'field bar')

# ── title bars of pages and windows ──
BAR = 'background:#fff;color:%s' % INK
one('flex:none;background:#0f2440;color:#fff;padding:8px 12px;font:700 15px/1.2', 'flex:none;%s;padding:8px 12px;font:700 15px/1.2' % BAR)
one('.gc-pb-bar button{background:#1a3a5f;color:#d4a017;border:none;', '.gc-pb-bar button{background:#fff;color:%s;border:1px solid #D6CFBF;' % INK)
one('border:1px solid #2a4a7f;border-radius:8px;background:#0a1628;color:#fff;padding:0 10px;font:500 16px/1', 'border:1px solid #D6CFBF;border-radius:8px;background:%s;color:%s;padding:0 10px;font:500 16px/1' % (WARM, INK))
one('#gc-pb-n{color:#cfe0f5;', '#gc-pb-n{color:%s;' % MUTE)
one('.gcdd-head{background:#0f1d2f;color:#fff;', '.gcdd-head{%s;border-bottom:3px solid %s;' % (BAR, GOLD))
one('#gc-hp .hd{background:#0f1d2f;color:#fff;', '#gc-hp .hd{%s;border-bottom:3px solid %s;' % (BAR, GOLD))
one('#gc-hp .hd .x{background:none;border:none;color:#fff;', '#gc-hp .hd .x{background:none;border:none;color:%s;' % INK2)
one('padding:12px 14px;background:#0f2440;color:#fff}.gcss-hd b{flex:1;font-size:16px}.gcss-hd button{background:#1e3a5f;color:#fff;border:0;', 'padding:12px 14px;%s;border-bottom:3px solid %s}.gcss-hd b{flex:1;font-size:16px}.gcss-hd button{background:#fff;color:%s;border:1px solid #D6CFBF;' % (BAR, GOLD, INK))
one('padding:12px 14px;background:#0f2440;color:#fff}.gc-eg-cmp .hd b', 'padding:12px 14px;%s;border-bottom:3px solid %s}.gc-eg-cmp .hd b' % (BAR, GOLD))
one('#gcpe .pe-top{flex:0 0 auto;background:#0F1D2F;color:#fff;', '#gcpe .pe-top{flex:0 0 auto;%s;' % BAR)
one('border-radius:10px;background:rgba(255,255,255,.12);color:#fff;font:700 15px inherit', 'border-radius:10px;background:%s;color:%s;font:700 15px inherit' % (TINT, INK))
one('#gcpe .pe-tt small{display:block;color:#C9D3DF;', '#gcpe .pe-tt small{display:block;color:%s;' % MUTE)
one('padding:8px 10px;background:#0F1D2F}', 'padding:8px 10px;background:#fff;border-bottom:1px solid %s}' % LINE)
one('border:1px solid #2B4466;background:transparent;color:#C9D3DF;font-weight:800;font-size:14px', 'border:1px solid #D6CFBF;background:#fff;color:%s;font-weight:800;font-size:14px' % INK2)
one('.gcd1-hd{background:#0f2440;color:#fff;', '.gcd1-hd{%s;' % BAR)
one('.gcd1-hd .sub{color:#a9bdd6;', '.gcd1-hd .sub{color:%s;' % MUTE)
one('.gcd1-x{margin-left:auto;background:#1e3a5f;color:#fff;border:0;', '.gcd1-x{margin-left:auto;background:#fff;color:%s;border:1px solid #D6CFBF;' % INK)
one('padding:8px 14px;background:#0b1c33;-webkit', 'padding:8px 14px;background:%s;border-bottom:3px solid %s;-webkit' % (WARM, GOLD))
one('.gcd1-nav a{color:#cfe0f5;', '.gcd1-nav a{color:%s;' % INK)
one('border-radius:999px;background:#16304f}', 'border-radius:999px;background:#fff;border:1px solid #D6CFBF}')
one('.gcq-bar{position:sticky;top:0;z-index:2;background:#0f2440;color:#fff;', '.gcq-bar{position:sticky;top:0;z-index:2;background:%s;color:%s;border:1px solid %s;' % (TINT, INK, LINE))
one("'#_gcJobPick .gc-jo-hd{background:#0f2440;color:#8fa8c4;border-color:#1e3a5f;", "'#_gcJobPick .gc-jo-hd{background:%s;color:%s;border-color:#D6CFBF;" % (WARM, INK2))
one(".gmt-head{background:' + B.navy2 + ';color:#fff;", ".gmt-head{%s;" % BAR)
one('.gmt-head .sub{font-size:11px;color:#9fb2cc}', '.gmt-head .sub{font-size:11px;color:%s}' % MUTE)
one('.gmt-back{background:transparent;border:1px solid rgba(255,255,255,.35);color:#fff;', '.gmt-back{background:#fff;border:1px solid #D6CFBF;color:%s;' % INK)
# ── the title bars of the older windows (Estimates by Project, Company Documents, Add to Job, Complete & Close Out …): one shape, one swap ──
import re
def bar(m):
    global n
    n += 1; return 'background:#fff;color:%s;border-bottom:3px solid %s;padding:14px 18px' % (INK, GOLD) + m.group(1).replace('#9bb3d1', MUTE).replace('#c4a469', '#7A5800')
t = re.sub(r'background:#0f1d2f;color:#fff;padding:14px 18px(;[^\n]{0,620}?(?:✕|\\u2715)</button>)', bar, t)
# the phone's Site Book: its page is light now, the title was still written for the old dark one (white on white)
one('html._fieldmode #gc-rp-sb .sb-hd h2{color:#f8fafc}', 'html._fieldmode #gc-rp-sb .sb-hd h2{color:#f8fafc}html.gc-pu-app.gc-pu-head #gc-rp-sb .sb-hd h2{color:%s}' % INK)
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('LIGHTBARS: %d edits' % n if n else 'LIGHTBARS: already patched')
