#!/usr/bin/env python3
"""Idempotent patch ONEEST (owner: one estimate with a section per trade; whole-path test 12/24: a job had two unfinished estimates from one plan).
"Send to Estimate Builder" goes into the estimate the plan already has (est_pb_<plan id>, or the all-trades draft) as long as nobody changed it; changed by a
person: nothing is overwritten, PlanBuilder asks once "Update your estimate or keep it?". Saving the plan makes no second estimate next to an all-trades one.
Estimates that were double before are left as they are. Changes index.html and the word-for-word copies tools/patch_PBEST.block.js and tools/pbtrades_block.js.
Usage: python3 tools/patch_ONEEST.py [index.html]
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
BEST = [
("PB.upsertEstimate = function(plan){\n  var go = EQ.then(function(){", """/* patch ONEEST: one estimate per plan. What a person did to the plan's own estimate since PlanBuilder last wrote it: a changed, removed or typed line */
PB.touched = function(est, planId){
  if (!est) return false; var w = est.pbWritten || {}, L = arr(est.lines), mine = L.filter(function(l){ return l.pb && l.pb.planId === planId; }), keys = {}; mine.forEach(function(l){ keys[l.pb.key] = l; });
  if (est.pbSent) return PB.sentTouched(est);
  return arr(est.pbDeleted).length > 0 || L.some(function(l){ return !(l.pb && l.pb.planId === planId); }) || mine.some(function(l){ return l.pbEdited && Object.keys(l.pbEdited).length; })
    || Object.keys(w).some(function(k){ return !keys[k] || FIELDS.some(function(f){ return w[k][f] !== undefined && String(keys[k][f]) !== String(w[k][f]); }); });
};
function sentSig(l){ return FIELDS.map(function(f){ return String(l[f] == null ? '' : l[f]); }).join('|'); }
PB.sentOf = function(lines, planId){ var o = {}; arr(lines).forEach(function(l){ if (l.id && l.calc && /^pbtrades:/.test(s(l.calc.key)) && s(l.calc.planId) === s(planId)) o[l.id] = hash(sentSig(l)); }); return o; };
PB.sentTouched = function(est){ var by = {}; arr(est && est.lines).forEach(function(l){ by[l.id] = l; }); return Object.keys((est && est.pbSent) || {}).some(function(id){ return !by[id] || hash(sentSig(by[id])) !== est.pbSent[id]; }); };
function allTradesOf(planId){ return Promise.all([ebList(), idbGet('estimates')]).then(function(r){ return arr(r[0]).concat(arr(r[1])).filter(function(e){ return e.pbTradesAll === true && e.pbTradePlan === planId && !e.archived && !tomb(e.id); })[0] || null; }); }
PB.upsertEstimate = function(plan){
  var go = EQ.then(function(){"""),
("    return Promise.all([newestEst(id), ebSettings(), allDeleted(id)]).then(function(r){\n      var est = r[0], st = r[1],", "    return Promise.all([newestEst(id), ebSettings(), allDeleted(id), allTradesOf(plan.id)]).then(function(r){\n      /* patch ONEEST: the plan was sent with a section per trade: that is its estimate; Send brings it up to date, a save of the plan does not */\n      var one = r[0] ? (r[0].pbTradesAll === true ? r[0] : null) : r[3]; if (one) return summary(one, r[1], plan, { kept: [], deleted: [], archived: [], sections: true });\n      var est = r[0], st = r[1],"),
("    else if (res.locked) why =", "    else if (res.sections) why = 'a section per trade: Send to Estimate Builder brings it up to date';\n    else if (res.locked) why ="),
]
TRADES = [
("    var archived = 0, fresh = false, sent = {},", "    var archived = 0, fresh = false, stop = null, sent = {},"),
("    return findDraft(s(o.planId), '*', s(o.estId)).then(function(id){\n      if (id) return P._newestEst(id).then(function(est){\n        if (!est) return '';\n", """    /* patch ONEEST: no all-trades draft yet → the estimate the plan already has; a person's changes are never overwritten without asking (mode 'update' / 'keep') */
    var mineEst = function(){ return Promise.resolve(m.estIdFor ? m.estIdFor({ id: s(o.planId) }) : '').catch(function(){ return ''; }).then(function(own){ own = own || 'est_pb_' + s(o.planId); try { if (W._gcIsTombstoned && W._gcIsTombstoned('estimates', own)) return ''; } catch (e) {} return Promise.resolve(P._newestEst(own)).then(function(e){ return e && !e.archived && !LOCKED.test(s(e.status)) ? own : ''; }, function(){ return ''; }); }); };
    return findDraft(s(o.planId), '*', s(o.estId)).then(function(id){ return id || mineEst(); }).then(function(id){
      if (id) return P._newestEst(id).then(function(est){
        if (!est) return '';
        if (P.touched && o.mode !== 'update' && (est.pbTradesAll !== true || est.pbSent) && P.touched(est, s(o.planId))) { stop = { ok: false, id: id, name: s(est.name), ask: true, kept: o.mode === 'keep', why: 'Somebody changed this estimate since the last send.' }; throw stop; }
"""),
("if (l.calc && sent[s(l.calc.key)] && s(l.calc.planId) === s(o.planId)) old.push(l); else keep.push(l); });", "if ((l.calc && sent[s(l.calc.key)] && s(l.calc.planId) === s(o.planId)) || (l.pb && l.pb.planId === s(o.planId))) old.push(l); else keep.push(l); });\n        if (est.pbTradesAll !== true) { est.pbWritten = {}; est.pbDeleted = []; }"),
("          est.lines = sectionOrder(est.lines, secs); mark(est);\n          return P._writeEst(stamp(est))", "          est.lines = sectionOrder(est.lines, secs); mark(est); if (P.sentOf) est.pbSent = P.sentOf(est.lines, s(o.planId));\n          return P._writeEst(stamp(est))"),
("sections: done }; });\n    }).catch(function(e){ return { ok: false, why:", "sections: done }; });\n    }).catch(function(e){ if (stop && e === stop) return stop; return { ok: false, why:"),
]
def run(p, groups):
    s = open(p, encoding='utf-8').read()
    if 'patch ONEEST' in s:
        print('ONEEST:', os.path.basename(p), 'already patched'); return
    for a, b in [x for g in groups for x in g]:
        assert s.count(a) == 1, (os.path.basename(p), s.count(a), a[:90])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s); print('ONEEST:', os.path.basename(p), 'patched')
run(PAGE, [BEST, TRADES])
if PAGE == os.path.join(ROOT, 'index.html'):
    run(os.path.join(ROOT, 'tools', 'patch_PBEST.block.js'), [BEST]); run(os.path.join(ROOT, 'tools', 'pbtrades_block.js'), [TRADES])
