#!/usr/bin/env python3
"""patch ESTCALL (owner 12/28): the PM is reminded to call on working day 3 and day 7 after an estimate went out. The rule and the To-Do line
are in netlify/functions/_lib/autoideas.js + tools/autoideas_block.js, put here between the AUTOIDEAS markers. It also adds the phone Home row (Needs you, only when there is somebody to call) and the list behind it. Inside the CRM only.

  python3 tools/patch_ESTCALL.py [index.html]      (a second run says "already patched")"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(path, encoding='utf-8').read()
orig = t
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read().rstrip('\n')
S, E = '<!-- __GC_AUTOIDEAS_START__ -->', '<!-- __GC_AUTOIDEAS_END__ -->'
assert t.count(S) == 1 and t.count(E) == 1
t = t[:t.index(S)] + S + '\n<script id="gc-autoideas-core">\n/* __GC_AUTOIDEAS_CORE__ — netlify/functions/_lib/autoideas.js, copied by tools/patch_AUTOIDEAS.py */\n' + read('netlify/functions/_lib/autoideas.js') + '\n</script>\n' + read('tools/autoideas_block.js') + '\n' + t[t.index(E):]
def done():
    if t != orig: open(path, 'w', encoding='utf-8').write(t); print('patched ESTCALL')
    else: print('already patched')
    sys.exit(0)
if '/* patch ESTCALL: the phone' in t: done()
def put(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:100]); t = t.replace(a, b)
put("""function fuSheet(){ var L = followUps();""", """/* patch ESTCALL: the phone Home row and the list (the rule: _gcAutoIdeas.estCalls; 📞 Call notes the call by itself) */
function estCalls(){ try { return arr(W._gcAutoIdeasUI && W._gcAutoIdeasUI.calls ? W._gcAutoIdeasUI.calls() : []); } catch (e) { return []; } }
function estCallSheet(){ var L = estCalls(), T = '📞 Call about the estimate (' + L.length + ')', R = L.map(function(x){ var ph = s(x.phone).replace(/[^0-9+]/g, '');
  return '<div class="gc-ra-item"><div class="t"><b>' + esc(x.name) + '</b><small>' + esc('Sent ' + x.days + ' working days ago' + (x.job && x.job !== x.name ? ' · ' + x.job : '')) + '</small></div><div class="b">' + (ph ? '<a class="gc-ra-sm pri" href="tel:' + esc(ph) + '" data-gcai-dial="' + esc(x.key) + '" style="display:inline-flex;align-items:center;justify-content:center">📞 Call</a>' : '') +
    (x.leadId ? '<button type="button" class="gc-ra-sm" data-pmf-a="lead1" data-id="' + esc(x.leadId) + '">Open</button>' : '<button type="button" class="gc-ra-sm" data-ra-a="openjob" data-pid="' + esc(x.pid) + '">Open</button>') + '</div></div>'; });
  return K() || !W._gcRA || !W._gcRA.sheet || !R.length ? listSheet(T, R, 'Nobody to call about an estimate. 👍') : W._gcRA.sheet(T, R.join(''), 'gc-pmf-sheet'); }   /* on a computer the phone Home was never painted: the same sheet, from the role apps */
function fuSheet(){ var L = followUps();""")
put("""    if (a === 'fu') return fuSheet();
    if (a === 'papers')""", """    if (a === 'fu') return fuSheet(); if (a === 'estcall') return estCallSheet();   /* patch ESTCALL */
    if (a === 'papers')""")
put("""    '<button type="button" class="gc-pmf-nd' + (FU.length ? ' hot' : '') + '" data-pmf-a="fu">""", """    (function(){ var L = estCalls(); return L.length ? '<button type="button" class="gc-pmf-nd hot" data-pmf-a="estcall"><span class="e">📞</span><span class="tx"><b>' + (L.length === 1 ? esc(L[0].label) : L.length + ' customers to call about their estimate') + '</b><small>Tap to call</small></span><span class="go">›</span></button>' : ''; })() +   /* patch ESTCALL */
    '<button type="button" class="gc-pmf-nd' + (FU.length ? ' hot' : '') + '" data-pmf-a="fu">""")
put("""  app: app, mode: function(){ return mode(); }, actions: function(a, where){ return actions(a || app(), where); },""", """  app: app, sheet: sheet /* patch ESTCALL */, mode: function(){ return mode(); }, actions: function(a, where){ return actions(a || app(), where); },""")
put("""  testkit: function(pid, bid){ var p = proj(pid); return p ? tkSheet(p, bid) : null; },""", """  estCalls: estCallSheet, testkit: function(pid, bid){ var p = proj(pid); return p ? tkSheet(p, bid) : null; },""")
done()
