#!/usr/bin/env python3
"""patch_NEWJOBLIGHT.py [index.html] — __GC_PATCH_NEWJOBLIGHT__ — the "＋ New project" window (phone home, GrayCo Photos).
1. It was dark navy with dark-on-dark small print: white now, like the other windows (staff screens have no navy).
2. A superintendent or an Assistant PM opened it and was asked for "Contract $", "Retainage %" and which messages the customer gets: people who see no customer money
   do not get those (window._gcNoCustMoney, by role). The job is saved with the same defaults as before.
The more-details part has a word-for-word copy in tools/datafull.js. Test: tools/tests/test_NEWJOBLIGHT.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
copy = os.path.join(HERE, 'datafull.js')
def rep(src, old, new):
    assert src.count(old) == 1, (old[:80], src.count(old)); return src.replace(old, new)
def more(s):
    s = rep(s, "  var field = ctx === 'field', i = function(k, ph, type){", "  var noM = false; try { noM = !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) {}   /* patch NEWJOBLIGHT: no money for a superintendent / Assistant PM */\n  var field = ctx === 'field', i = function(k, ph, type){")
    s = rep(s, "+ i('contract', 'Contract $', 'number') +", "+ (noM ? '' : i('contract', 'Contract $', 'number')) +")
    s = rep(s, """+ i('retainagePct', 'Retainage %', 'number') + '<label class="gc-df-ck"><input type="checkbox" data-m="retainageNone"> No retainage</label></div></div>' +""",
               """+ (noM ? '' : i('retainagePct', 'Retainage %', 'number') + '<label class="gc-df-ck"><input type="checkbox" data-m="retainageNone"> No retainage</label>') + '</div></div>' +""")
    s = rep(s, "#gc-cc2-new .gc-df-moreb{color:#93c5fd;border-color:#2563eb}", "")
    s = rep(s, "    '#gc-cc2-new .gc-df-mi{background:#0f2440;color:#e2e8f0;border-color:#2563eb}#gc-cc2-new .gc-df-mg{color:#cbd5e1}#gc-cc2-new .gc-df-chip{background:#0f2440;color:#cbd5e1;border-color:#2563eb}#gc-cc2-new .gc-df-chip.on{background:#2563eb;color:#fff}',\n", "    '#gc-cc2-new .gc-df-mg{color:#111827}',   /* patch NEWJOBLIGHT */\n")
    return s
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_NEWJOBLIGHT__' in src:
    print('already patched'); sys.exit(0)
a = src.index("W._gcSelfNewJob = function(opts){"); b = src.index("  document.body.appendChild(ov);", a); f = src[a:b]
f = rep(f, "rgba(6,12,20,.72)", "rgba(15,23,42,.45)")
f = rep(f, "border:1px solid #2563eb;background:#0f2440;color:#e2e8f0;", "border:1px solid #94a3b8;background:#fff;color:#111827;")
f = rep(f, "display:block;color:#93c5fd;", "display:block;color:#374151;")
f = rep(f, "background:#0a1628;width:100%", "background:#fff;color:#111827;width:100%")
f = rep(f, '<div style="color:#fff;font-size:20px', '<div style="color:#111827;font-size:20px')
f = rep(f, 'color:#8fa8c4;font-size:13px', 'color:#4b5563;font-size:13px')
f = rep(f, 'color:#fca5a5;font-size:13px', 'color:#b91c1c;font-size:13px;font-weight:700')
f = rep(f, 'border:1px solid #334155;border-radius:12px;background:transparent;color:#cbd5e1;', 'border:1px solid #94a3b8;border-radius:12px;background:#fff;color:#374151;')
f = rep(f, """data-type-from="gc-cc2-type" style="margin-top:14px"></div>'""", """data-type-from="gc-cc2-type" style="margin-top:14px' + (W._gcNoCustMoney && W._gcNoCustMoney() ? ';display:none' : '') + '"></div>'   /* __GC_PATCH_NEWJOBLIGHT__ */""")
src = more(src[:a] + f + src[b:])
open(path, 'w', encoding='utf-8').write(src)
c = open(copy, encoding='utf-8').read()
if 'patch NEWJOBLIGHT' not in c and len(sys.argv) < 2: open(copy, 'w', encoding='utf-8').write(more(c))
print('patched')
