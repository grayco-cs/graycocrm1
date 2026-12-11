#!/usr/bin/env python3
"""patch PREBIDSCHED — pre-bid meetings (and Priority 10 bid due dates, FYI) on BOTH owners' schedules (owner 12/11:
"shouldnt me and nick have auto pre bid meetings here").

  python3 tools/patch_PREBIDSCHED.py [index.html]

The page code is tools/prebidsched_tail.js, added as <script id="gc-patch-prebidsched"> right after the PREBID script. The Schedule
page (the minified Su component) gets small hooks:
  · the tab list (xt): + the derived rows (window._gcPrebidSched.mix) — never saved to the schedule list;
  · the tab counts: + what mix adds;
  · the year tabs: only real years (a mistyped date made a "226" tab), + the years of the derived rows;
  · the row: the title cell (👥 Both owners / ⚠ MANDATORY / FYI, click opens the lead or bid job), the row colour, no ✏️ / 🗑 on a
    derived row (it follows its lead).
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
tail = open(os.path.join(HERE, 'prebidsched_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert 'patch PREBIDSCHED' in tail
M = '/*PREBIDSCHED*/'
G = 'window._gcPrebidSched'

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the tab list (xt): cache key + the derived rows
rep('var _ck=la.length+"|"+Wt.length+"|"+U+"|"+De;',
    'var _pbv=' + M + '(' + G + '?' + G + '.ver(la):0);var _ck=la.length+"|"+Wt.length+"|"+U+"|"+De;', M + '(' + G + '?' + G + '.ver(la)')
rep('window._gcSchedCache.U===U&&window._gcSchedCache.De===De)return window._gcSchedCache.val;',
    'window._gcSchedCache.U===U&&window._gcSchedCache.De===De&&window._gcSchedCache.pv===_pbv)return window._gcSchedCache.val;', 'window._gcSchedCache.pv===_pbv')
rep('  window._gcSchedCache={ref:la,wt:Wt,U:U,De:De,val:_r};',
    '  try{if(' + G + ')_r=' + G + '.mix(_r,U,De,la);}catch(_pb){}' + M + '\n  window._gcSchedCache={ref:la,wt:Wt,U:U,De:De,val:_r,pv:_pbv};', '.mix(_r,U,De,la)')
# 2. the tab counts
rep('.length;return e.jsxs("button",{onClick:()=>Z(F.id)',
    '.length+' + M + '(' + G + '?' + G + '.extra(F.id,xe,la,_pidF):0);return e.jsxs("button",{onClick:()=>Z(F.id)', '.extra(F.id,xe,la,_pidF)')
# 3. the year tabs
OLDVE = 'Ve=[...new Set(la.map(F=>{const xe=F.date||"";return xe?parseInt(xe.slice(0,4)):new Date().getFullYear()}))];'
rep(OLDVE, 'Ve=' + M + '(' + G + '?' + G + '.years(la.concat(' + G + '.rows(la))):[...new Set(la.map(F=>{const xe=F.date||"";return xe?parseInt(xe.slice(0,4)):new Date().getFullYear()}))]);', '.years(la.concat(')
# 4. a derived row: read-only (no ✏️ / 🗑 — it follows its lead)
rep('Ee=F=>ke||F.by===n.name||F.assignee===n.name||F.scope==="personal"&&F.by===n.name;',
    'Ee=F=>!(F&&F._gcDerived)&&(ke||F.by===n.name||F.assignee===n.name||F.scope==="personal"&&F.by===n.name)' + M + ';', 'Ee=F=>!(F&&F._gcDerived)')
# 5. the row: colour + click; the title cell
OLDTR = 'const _cp=!!F.completed;return e.jsxs("tr",{style:{borderBottom:`1px solid ${u.bdr}`,borderLeft:`4px solid ${_cp?"#22c55e":(X?"#7c3aed":xe)}`,background:_cp?"#f0fdf4":(X?"#faf5ff":"transparent"),'
NEWTR = ('const _cp=!!F.completed;return e.jsxs("tr",{' + M + '"data-gc-pbs-row":F._gcDerived?F.id:void 0,onClick:F._gcDerived&&' + G + '?' + G + '.rowClick(F):void 0,'
         'style:{borderBottom:`1px solid ${u.bdr}`,borderLeft:F._gcDerived?"4px "+(F._gcFyi?"dashed ":"solid ")+F._gcColor:`4px solid ${_cp?"#22c55e":(X?"#7c3aed":xe)}`,'
         'background:F._gcDerived?F._gcBg:(_cp?"#f0fdf4":(X?"#faf5ff":"transparent")),cursor:F._gcDerived?"pointer":void 0,')
rep(OLDTR, NEWTR, '"data-gc-pbs-row"')
rep('e.jsx("b",{children:F.title})', '(F._gcDerived&&' + G + '?' + G + '.cell(e,F):e.jsx("b",{children:F.title}))', G + '.cell(e,F)')

# 6. the page code, after the PREBID script
TAG = '<script id="gc-patch-prebidsched">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG); b = src.index('\n</script>', a)
    if src[a:b] != tail:
        src = src[:a] + tail + src[b:]
else:
    pre = '<script id="gc-patch-prebid">\n'
    assert src.count(pre) == 1, ('PREBID script', src.count(pre))
    a = src.index(pre); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + TAG + tail + '\n</script>' + src[b:]

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('PREBIDSCHED ok')
