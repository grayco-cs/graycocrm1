#!/usr/bin/env python3
"""PLANHAND: what a person types in the Estimate Builder stays when the plan of the same estimate saves again.
Before: the screen's lines counted only when the tab held exactly the newest revision. A tab opened after a calculator / link had
raised the revision never did, so the plan put the record back over the typed line. And the builder's own Save dropped the link to
the plan and the revision, so the next save of the plan made a second estimate.
Now: a tab remembers the record it was opened from; when the record is newer, only what the person changed since then (added,
changed, taken out) is put on it. Save keeps the link. Page and tools copies (PBEST, PBMANUAL) in step. Idempotent."""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
if root.endswith('index.html'): root = os.path.dirname(root) or '.'
BEST = [
("""var EQ = Promise.resolve();
""", """/* patch PLANHAND: what a tab was opened from (each line's values), and what the person did since, put on a newer record */
var HF = FIELDS.concat(['unit', 'notes', 'supplier']);
function hv(l){ return HF.map(function(f){ return l[f] == null ? '' : String(l[f]); }); }
function baseOf(L){ var o = {}; arr(L).forEach(function(l){ if (l && l.id) o[l.id] = hv(l); }); return o; }
function handOnto(est, scr, base, planId){
  var have = {}, on = {}, mine = function(l){ return !!(l.pb && (!planId || l.pb.planId === planId)); }, byKey = {};
  est.lines = arr(est.lines).slice();
  est.lines.forEach(function(l){ if (l && l.id) have[l.id] = l; if (l && l.pb) byKey[l.pb.planId + '|' + l.pb.key] = l; });
  arr(scr).forEach(function(l){
    if (!l || !l.id) return; on[l.id] = 1;
    if (mine(l)) { var p = byKey[l.pb.planId + '|' + l.pb.key]; if (p && l.pbEdited) Object.keys(l.pbEdited).forEach(function(f){ if (!p.pbEdited || !p.pbEdited[f] || s(l.pbEdited[f].at) > s(p.pbEdited[f].at)) { p.pbEdited = p.pbEdited || {}; p.pbEdited[f] = l.pbEdited[f]; p[f] = l[f]; } }); return; }
    var b = base && base[l.id], now = hv(l), ch = b ? HF.filter(function(f, i){ return now[i] !== b[i]; }) : [];
    if (have[l.id]) ch.forEach(function(f){ have[l.id][f] = l[f]; });
    else if (!b || ch.length) { var c = JSON.parse(JSON.stringify(l)); est.lines.push(c); have[c.id] = c; }
  });
  if (base) est.lines = est.lines.filter(function(l){ return !l || !l.id || mine(l) || on[l.id] || !base[l.id]; });
}
/* the open tabs of this estimate onto the newest record of it */
function screenOnto(est, planId){
  if (!est || !ebReady()) return;
  try { openSlots.forEach(function(sl, ix){ if (!sl || sl._savedEstId !== est.id) return; var scr = ix === activeSlot ? lines : (sl.lines || []);
    var same = sl.pbRev == null ? !scr.some(function(l){ return l && l.pb && l.pb.rev != null && l.pb.rev < (+est.pbRev || 0); }) : +sl.pbRev === (+est.pbRev || 0);
    if (same) est.lines = JSON.parse(JSON.stringify(scr)); else handOnto(est, scr, sl.pbBase, planId); }); } catch (e) { warn(e); }
}
PB._screenOnto = screenOnto; PB._handOnto = handOnto; PB._baseOf = baseOf;
var EQ = Promise.resolve();
"""),
("""sl.lines = est.lines.slice(); sl.pbRev = est.pbRev; if (ix""", """sl.lines = est.lines.slice(); sl.pbRev = est.pbRev; sl.pbBase = baseOf(est.lines); if (ix"""),
("""      /* ...but only a screen that holds this revision (or the copy it was opened from): a tab the builder restored from an
         older copy is put back in step with the record instead of being saved over it */
      if (est && ebReady()) { try { openSlots.forEach(function(sl, ix){ if (!sl || sl._savedEstId !== id) return; var scr = ix === activeSlot ? lines : (sl.lines || []);
        var ok = sl.pbRev == null ? !scr.some(function(l){ return l && l.pb && l.pb.rev != null && l.pb.rev < (+est.pbRev || 0); }) : +sl.pbRev === (+est.pbRev || 0);
        if (ok) est.lines = JSON.parse(JSON.stringify(scr)); }); } catch (e) {} }
""", """      /* ...a screen that holds this revision as it is; an older tab gives only what the person did there since (patch PLANHAND) */
      if (est) screenOnto(est, plan.id);
"""),
("""  if (typeof ul === 'function' && !ul.__pbest) {
""", """  if (typeof loadEst === 'function' && !loadEst.__pbhand) {   /* patch PLANHAND */
    var _le0 = loadEst;
    loadEst = function(id){
      var r = _le0.apply(this, arguments);
      try { var e = estimates.find(function(x){ return x && x.id === id; }), sl = openSlots[activeSlot]; if (e && sl && sl._savedEstId === id) { sl.pbRev = +e.pbRev || 0; sl.pbBase = baseOf(sl.lines); } } catch (e) {}
      return r;
    };
    for (var _lk in _le0) loadEst[_lk] = _le0[_lk];
    loadEst.__pbhand = true;
  }
  if (typeof ul === 'function' && !ul.__pbest) {
"""),
]
MAN = [
("""      if (ready()) { try { openSlots.forEach(function(sl, ix){ if (sl && sl._savedEstId === id) est.lines = clone(ix === activeSlot ? lines : (sl.lines || [])); }); } catch (e) {} }
""", """      if (PB._screenOnto) PB._screenOnto(est, est.fromPlan);   /* patch PLANHAND */
"""),
]
SAVE = [("""'fromPlan','pbPlanName','pbWritten','pbDeleted','pbArchived','pbTotals','pbSyncedAt','leadId',/* patch PBEST */""",
 """'fromPlan','pbPlanName','pbWritten','pbDeleted','pbArchived','pbTotals','pbSyncedAt','leadId',/* patch PBEST */'pbRev','pbLinked','pbLinkedAt','pbLinkedBy','pbTradesAll','pbTradePlan','pbSent','pbWait','sentAnyway',/* patch PLANHAND */""")]
bad = 0
for f, reps in (('index.html', BEST + MAN + SAVE), ('tools/patch_PBEST.block.js', BEST), ('tools/patch_PBMANUAL.block.js', MAN)):
    p = os.path.join(root, f)
    if not os.path.exists(p): continue
    s = open(p, encoding='utf-8', newline='').read()
    if 'patch PLANHAND' in s: print(f, 'already patched'); continue
    miss = [a[:80] for a, b in reps if s.count(a) != 1]
    if miss: print(f, 'anchor not found', miss); bad = 1; continue
    for a, b in reps: s = s.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(s); print(f, 'patched')
sys.exit(bad)
