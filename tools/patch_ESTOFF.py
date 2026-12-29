#!/usr/bin/env python3
"""patch ESTOFF (owner 12/28: "it said he is estimator here but I can't see where or how to take him off; he shouldn't be, it's not commercial"):
the name came from who typed the lead's newest estimate. Now the lead page says "Estimator: <name> ✕ Take off / Change" (office, admins, the
lead's PM), a person taken off does not come back by itself, and somebody whose role is Estimator only is never put on (or shown for) a
residential or insurance lead by the CRM itself. The rules are in leadflow.js (window._gcLeadFlow). Idempotent."""
import sys, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def patch(fn, mark, R):
    p = os.path.join(root, fn); t = open(p, encoding='utf-8', newline='').read()
    if mark in t: print('ESTOFF already patched: ' + fn); return
    miss = ['%d of: %s' % (t.count(a), a[:110]) for a, b in R if t.count(a) != 1]
    if miss: sys.exit('ESTOFF ' + fn + ':\n' + '\n'.join(miss))
    for a, b in R: t = t.replace(a, b)
    if fn == 'index.html': i = t.rindex('</script>') + 9; t = t[:i] + '\n<script src="leadflow.js"></script>   <!-- patch ESTOFF: leadflow.js, the rules for leads (estimator, projects, good / bad) -->' + t[i:]
    open(p, 'w', encoding='utf-8', newline='').write(t); print('ESTOFF patched: %s (%d)' % (fn, len(R)))
patch('leadassign.js', '/* patch ESTOFF */', [
 ("function stored(l){ return s(l && (l.pm || l.estimator || l.apm)); }",
  "function flow(){ return W._gcLeadFlow || null; }   /* patch ESTOFF */\nfunction estV(l){ var F = flow(); return l ? (F ? F.est(l) : s(l.estimator)) : ''; }   /* the estimator, unless a person took them off / a role rule keeps them off */\nfunction gone(l, n){ var F = flow(); return !!(F && F.core.isOff(l, n)); }\nfunction stored(l){ return s(l && (l.pm || estV(l) || l.apm)); }"),
 ("arr(l.activity).length;\n  if (MEMO[k])", "arr(l.activity).length + '|' + (flow() ? flow().sig(l) : '');\n  if (MEMO[k])"),
 ("low(l.assignedTo) !== low(st)) r = { who: s(l.assignedTo), src: 'manual' };", "low(l.assignedTo) !== low(st) && !gone(l, l.assignedTo)) r = { who: s(l.assignedTo), src: 'manual' };"),
 ("if (la && la.name && low(la.name) !== low(st) &&", "if (la && la.name && !gone(l, la.name) && low(la.name) !== low(st) &&"),
 ("r.est = r.src === 'stored' && s(l.estimator) && low(l.estimator) !== low(r.who) ? s(l.estimator) : '';", "r.est = r.src === 'stored' && estV(l) && low(estV(l)) !== low(r.who) ? estV(l) : '';"),
])
patch('index.html', '/* patch ESTOFF */', [
 ("W._gcEstimatorFor = estOfCtx;", "W._gcEstimatorFor = function(c){ return W._gcLeadFlow ? W._gcLeadFlow.estFor(c, estOfCtx) : estOfCtx(c); };   /* patch ESTOFF */"),
 ("function assigneeOf(l){ return s(l && (l.pm || l.estimator)); }", "function assigneeOf(l){ return s(l && (l.pm || (W._gcLeadFlow ? W._gcLeadFlow.est(l) : l.estimator))); }   /* ESTOFF */"),
 # the CRM's own ways to put somebody on
 ("if (est && s(p.by) && !assignee(l)) {", "if (est && s(p.by) && !assignee(l) && !(W._gcLeadFlow && !W._gcLeadFlow.mayAuto(l, p.by)) /* ESTOFF */) {"),
 ("var from = stageOf(x), go = ES_FROM[from] && seOpenLead(x), take = !assignee(x) && seOpenLead(x);", "var from = stageOf(x), go = ES_FROM[from] && seOpenLead(x), take = !assignee(x) && seOpenLead(x) && !(W._gcLeadFlow && !W._gcLeadFlow.mayAuto(x, u.name)) /* ESTOFF */;"),
 ("(un ? ' — you become its estimator' : '')", "(un && !(W._gcLeadFlow && !W._gcLeadFlow.mayAuto(l, myName())) ? ' — you become its estimator' : '')"),
 ("return patchLead(id, function(x){ if (!sePickable(x)) return false; x.pickedUpAt = at;", "return patchLead(id, function(x){ if (!sePickable(x) || (W._gcLeadFlow && !W._gcLeadFlow.mayAuto(x, u.name)) /* ESTOFF */) return false; x.pickedUpAt = at;"),
 ("if (oa && now >= oa && seCanPick()) b.push(", "if (oa && now >= oa && seCanPick() && !(W._gcLeadFlow && !W._gcLeadFlow.mayAuto(l, myName())) /* ESTOFF */) b.push("),
 ("function seSet(x, u, at, by, why){\n", "function seSet(x, u, at, by, why){\n  if (W._gcLeadFlow && /^(given by|the office|accepted)/i.test(s(why))) W._gcLeadFlow.core.putOn(x, u, s(by), at, '');   /* ESTOFF: a person's own choice */\n"),
 ("if (it.estimator && !(window._gcLeadAsg && window._gcLeadAsg.keepOnImport(prev, it))) {", "if (it.estimator && !(window._gcLeadAsg && window._gcLeadAsg.keepOnImport(prev, it)) && !(window._gcLeadFlow && !window._gcLeadFlow.mayImport(l, it)) /* ESTOFF */) {"),
 ("else { l.pm = s(it.pm) || s(it.estimator); l.pmEmail = s(it.estimatorEmail);", "else { l.pm = s(it.pm) || (window._gcLeadFlow && !window._gcLeadFlow.mayImport(l, it) ? '' : s(it.estimator)) /* ESTOFF */; l.pmEmail = l.pm ? s(it.estimatorEmail) : '';"),
 ("createdBy: meName(), estimator: meName(), updatedAt: at,", "createdBy: meName(), estimator: W._gcLeadFlow && W._gcLeadFlow.onlyEst(meName()) ? '' : meName() /* ESTOFF */, updatedAt: at,"),
 ("var est = [l && l.estimator, e.estimator, e.by].map(clean).filter(canEstimate)[0] || '', byDefault = false;", "var est = [l && l.estimator, e.estimator, e.by].map(clean).filter(function(n){ return canEstimate(n) && !(l && W._gcLeadFlow && !W._gcLeadFlow.mayAuto(l, n)); /* ESTOFF */ })[0] || '', byDefault = false;"),
 ("var people = [e.estimator, e.by, e.author, l && l.estimator, l && l.pm].concat(Array.isArray(o.people) ? o.people : []).map(clean).filter(Boolean);", "var people = [e.estimator, e.by, e.author, l && l.estimator, l && l.pm].concat(Array.isArray(o.people) ? o.people : []).map(clean).filter(function(n){ return n && !(l && W._gcLeadFlow && !W._gcLeadFlow.mayAuto(l, n)); });   /* ESTOFF: who typed the estimate does not make a residential lead commercial */"),
 ("if (!s(p.estimator) && g.author) { patch.estimator = g.author; ch = true; }", "var _au = W._gcLeadFlow ? W._gcLeadFlow.jobAuthor(s(p.leadId) || g.leadId, g.author) : g.author; if (!s(p.estimator) && _au) { patch.estimator = _au; ch = true; }   /* ESTOFF */"),
 ("    estimator: g.author || '', leadId: g.leadId || '', source: g.plan ?", "    estimator: (W._gcLeadFlow ? W._gcLeadFlow.jobAuthor(g.leadId, g.author) : g.author) || '' /* ESTOFF */, leadId: g.leadId || '', source: g.plan ?"),
 ("status: 'bidding', pm: lead.pm || '', estimator: lead.estimator || '', contract: 0,", "status: 'bidding', pm: lead.pm || '', estimator: (window._gcLeadFlow ? window._gcLeadFlow.est(lead) : lead.estimator) || '' /* ESTOFF */, contract: 0,"),
 ("  if (!est) est = s(l && l.estimator);   /* patch NOAUTO2", "  if (!est) est = W._gcLeadFlow ? W._gcLeadFlow.est(l) : s(l && l.estimator);   /* ESTOFF */   /* patch NOAUTO2"),
 # the list row knows when it changed
 ("W._gcLeadAsg ? W._gcLeadAsg.ver() : 0,", "W._gcLeadAsg ? W._gcLeadAsg.ver() : 0, W._gcLeadFlow ? W._gcLeadFlow.sig(l) : '', /* ESTOFF */"),
 # the lead page's own line
 ("  ln(bidder ? 'Estimator' : 'Assigned to', e(l.estimator || l.assignedTo || l.assignee || l.pm)); ln('PM', bidder && s(l.pm) !== s(l.estimator || l.pm) && e(l.pm));",
  "  if (W._gcLeadFlow) { var _en = W._gcLeadFlow.shownEst(l), _wh = s(W._gcLeadAsg ? W._gcLeadAsg.who(l) : l.pm); ln('Estimator', W._gcLeadFlow.estLine(l)); if (_wh.toLowerCase() !== _en.toLowerCase()) ln(bidder && _wh === s(l.pm) ? 'PM' : 'Assigned to', e(_wh)); }   /* patch ESTOFF: with ✕ Take off / Change */\n  else { ln(bidder ? 'Estimator' : 'Assigned to', e(l.estimator || l.assignedTo || l.assignee || l.pm)); ln('PM', bidder && s(l.pm) !== s(l.estimator || l.pm) && e(l.pm)); }"),
 # an older computer's copy never puts them back
 ("  if (Array.isArray(l.alsoCos) && s(l.alsoCosAt)) F.also =", "  if (l.estOff && W._gcLeadFlow && Object.keys(l.estOff).length) F.eoff = { v: l.estOff, at: W._gcLeadFlow.core.offAt(l.estOff) };   /* ESTOFF */\n  if (Array.isArray(l.alsoCos) && s(l.alsoCosAt)) F.also ="),
 ("  if ((x = f.also) && tms(x.at) > tms(l.alsoCosAt)", "  if (W._gcLeadFlow && ((x = f.eoff) || l.estOff)) { var eo = W._gcLeadFlow.core.mergeOff(l.estOff, x && x.v); if (JSON.stringify(eo) !== JSON.stringify(l.estOff || {})) { l.estOff = eo; ch = true; } if (W._gcLeadFlow.clean(l)) ch = true; }   /* ESTOFF */\n  if ((x = f.also) && tms(x.at) > tms(l.alsoCosAt)"),
])
