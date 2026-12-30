#!/usr/bin/env python3
"""patch TRUETICK (test round 12/30): two things that said more than was true.

  python3 tools/patch_TRUETICK.py        (a second run says "already patched")

1. "PM's own" on a lead without a PM: the choice was refused, but the screen said "PM's own lead ✓" and the server was asked anyway.
   Now the reason is shown, nothing is saved or sent, and decide() answers false.
2. A warranty made right after the CRM was opened: the estimates were still loading, so "Work covered" had no lines.
   Every way to make a warranty waits in prefetch(); prefetch() now also waits for the estimates (20 s at most), and reads them from
   this device when the screen does not hold the job's estimate.

Changes tools/leadorigin_ui.js, tools/warranty.js and their word-for-word copies in index.html.
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = 'patch TRUETICK'
LO = [("""  callServer({ action: 'origin-decide', leadId: id, choice: choice });
  return save(id, replaceWith(function(x){ return GO.decideOwn(x, a, choice); })).then(function(){ toast(""",
"""  var no = '';   /* patch TRUETICK: a choice that was refused (no PM on the lead) never says ✓ */
  return save(id, replaceWith(function(x){ var r = GO.decideOwn(x, a, choice); no = r && r.ok ? '' : s(r && r.error) || 'That did not work.'; return r; })).then(function(){
    if (no) { toast(/^No PM/.test(no) ? 'This lead has no PM yet. Pick the PM first.' : no); drawAll(); return false; }
    callServer({ action: 'origin-decide', leadId: id, choice: choice });
    toast(""")]
WY = [("""  var es = arr((W._crm || {}).estimates); if (!es.length) es = arr(W._gcEstimatesState);
  var id = s(p.estId || p.estimateId);
  return (id""",
"""  var es = arr((W._crm || {}).estimates); if (!es.length) es = arr(W._gcEstimatesState);
  return estIn(es, p) || estIn(ESTS, p);   /* patch TRUETICK */
}
function estIn(es, p){
  var id = s(p.estId || p.estimateId);
  return (id"""),
("""function prefetch(pid){
  pid = s(pid); var F""",
"""/* patch TRUETICK: the estimates load after the page; a warranty waits for them (20 s at most), else "Work covered" has no lines */
var ESTS = [];
function estReady(pid){
  var H = W._gcHeavy, first = null;
  try { if (H && !H.loaded()) first = Promise.race([H.load('warranty'), new Promise(function(r){ setTimeout(r, 20000); })]); } catch (e) {}
  return Promise.resolve(first).then(function(){
    var p = arr((W._crm || {}).projects).filter(function(x){ return x && s(x.id) === pid; })[0] || { id: pid };
    if (estOf(p) || typeof W.idbGet !== 'function') return;
    return Promise.resolve(W.idbGet('estimates')).then(function(v){ if (typeof v === 'string') v = JSON.parse(v); ESTS = arr(v); });
  }).then(null, function(){});
}
function prefetch(pid){ pid = s(pid); return pid ? Promise.all([papersOf(pid), estReady(pid)]).then(function(r){ return r[0]; }) : Promise.resolve([]); }
function papersOf(pid){
  pid = s(pid); var F""")]
def go(rel, edits, inside=None):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8', newline='').read(); n = 0
    for old, new in edits:
        if new in t: continue
        assert t.count(old) == 1, (rel, t.count(old), old[:70])
        t = t.replace(old, new); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    print(rel, 'patched' if n else 'already patched')
go('tools/leadorigin_ui.js', LO); go('tools/warranty.js', WY); go('index.html', LO + WY)
