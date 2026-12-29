#!/usr/bin/env python3
"""patch SIGNPLAN (night test 12/28): the customer signs a proposal that says "$100 at signing, the balance on completion"; the job's money page then
offers two 50% draws, the deposit card asks a person to "enter value", and her portal shows no payment schedule. Reason: the proposal's schedule was
only put on a job that the estimate itself made — but a lead's job is there before its estimate. Now the signature puts the signed estimate's own
schedule (and terms) on the job, unless a person set a schedule on the job, or something of it is invoiced already. No total changes.
Also: a deposit card is not made into a second invoice for the same payment.
index.html and its word-for-word copy tools/propterms.js.
The server's half (the deposit card's amount) is in netlify/functions/_lib/estkickoff.js.
   python3 tools/patch_SIGNPLAN.py [index.html]     a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
HOOK = [("W._gcPropTerms = { sig: function(){", "W._gcPropTerms = { planFree: planFree, sig: function(){"),   # patch SIGNPLAN
  ("function jobHook(p, est, isNew){\n  try {\n    if (!p || !est) return p;\n    var now = nowIso();\n",
   "/* patch SIGNPLAN: may the signed estimate's payment schedule go on this job? not over a person's own schedule, a billing setup or an invoiced draw */\n"
   "function planFree(p, est){ var dp = p.drawPlan, sch = s(p.drawSchedule); return (!dp || (s(dp.from) !== s(est.id) && !dp._jobFe)) && (!sch || sch === '50/50' || sch === s(W._gcDefaultDraws)) && !(p.billing && p.billing.setAt) && !arr(p.drawPayments).length && !contractWinsPT(p) && !invsOf(p.id).some(function(iv){ return s(iv.id) !== 'INV_DEP_' + s(p.id); }); }\n"
   "function contractWinsPT(p){ try { return !!(W._gcPayTerms && W._gcPayTerms.contractWins && W._gcPayTerms.contractWins(p)); } catch (x) { return false; } }\n"
   "function jobHook(p, est, isNew, signed){\n  try {\n    if (!p || !est) return p;\n    var now = nowIso(), fresh = isNew || (!!signed && planFree(p, est));\n"),
  ("    if (isNew) { var stJ = state(Object.assign({}, est, { pid: p.id })), pl = stJ.plan;\n",
   "    if (fresh) { var stJ = state(Object.assign({}, est, { pid: p.id }, signed && est.drawPlan ? { drawPlan: Object.assign({}, est.drawPlan, { auto: false }) } : {})), pl = stJ.plan;   /* patch SIGNPLAN: signed = the rows exactly as on the paper */\n"),
  ("    if (isNew && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins')", "    if (fresh && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins')"),
  ("  } catch (x) { warn(x); }\n  return p;\n}\n/* an insurance job has no fixed percentages",
   "    if (signed && fresh && p.drawPlan && !(typeof W._gcAutoOn === 'function' && !W._gcAutoOn('sign_kickoff_cards'))) { p.drawPlan.depAt = now; p.drawPlan.depBy = 'the deposit card made by the signature'; }   /* patch SIGNPLAN: one deposit draft, not two */\n"
   "  } catch (x) { warn(x); }\n  return p;\n}\n/* an insurance job has no fixed percentages")]
PAGE = [("function applyCO(r){\n  var co = coList()",
   "/* patch SIGNPLAN: the schedule on the signed estimate goes on the job (the estimates can still be loading when the signature is applied: wait for them, else the next pass does it) */\n"
   "function signPlan(r, k){\n"
   "  var P = W._gcPropTerms, p = A.proj(r.pid), id = s(r.refId); if (!P || !P.jobHook || !P.planFree || !p || !id || !(p.esign || {})[r.id] || Date.now() - (Date.parse(s(r.signed.at)) || 0) > 14 * 864e5) return Promise.resolve(false);\n"
   "  if (!P.planFree(p, { id: id })) return Promise.resolve(false);\n"
   "  var L = Array.isArray(W._gcEstimatesState) && W._gcEstimatesState.length ? W._gcEstimatesState : (W._crm && W._crm.estimates) || [], e = (Array.isArray(L) ? L : []).filter(function(x){ return x && s(x.id) === id; })[0];\n"
   "  if (!e) return (k || 0) < 15 ? new Promise(function(z){ ST(z, 2000); }).then(function(){ return signPlan(r, (k || 0) + 1); }) : Promise.reject(new Error('estimate not loaded yet'));\n"
   "  return A.saveProject(r.pid, function(q){ if (!P.planFree(q, e)) return false; P.jobHook(q, e, false, true); });\n"
   "}\n"
   "function applyCO(r){\n  var co = coList()"),
  ("(r.kind === 'estimate' || r.kind === 'contract') ? applyContract(r) : null; });\n      return Promise.resolve(steps)", "(r.kind === 'estimate' || r.kind === 'contract') ? applyContract(r).then(function(){ return signPlan(r); }) : null; });   /* patch SIGNPLAN */\n      return Promise.resolve(steps)"),
  ("    if (srvRec(c.invoices, inv.id)) return { ok: true, note: 'already there' };\n",
   "    if (srvRec(c.invoices, inv.id)) return { ok: true, note: 'already there' };\n"
   "    if (Array.isArray(inv.drawIds) && inv.drawIds.length && (Array.isArray(c.invoices) ? c.invoices : []).some(function(x){ return x && !x.deleted && !/void|cancel/i.test(String(x.status || '')) && String(x.pid || '') === String(inv.pid || '') && Array.isArray(x.drawIds) && x.drawIds.some(function(i){ return inv.drawIds.indexOf(i) >= 0; }); })) return { ok: true, note: 'that payment has its invoice already' };   /* patch SIGNPLAN */\n")]
def run(path, R):
    s = open(path, encoding='utf-8').read()
    if 'patch SIGNPLAN' in s: print('already patched ' + os.path.basename(path)); return
    for a, b in R:
        if s.count(a) != 1: sys.exit('SIGNPLAN: found ' + str(s.count(a)) + ' times in ' + path + ': ' + a[:90])
        s = s.replace(a, b)
    open(path, 'w', encoding='utf-8').write(s); print('patched ' + os.path.basename(path))
run(F, HOOK + PAGE); run(os.path.join(H, 'propterms.js'), HOOK)
