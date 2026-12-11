#!/usr/bin/env python3
"""patch AUTOSTAGE (owner 12/10):
  1. Stages move by themselves, forward only, never back: an estimate on the job → Estimating; the customer signed the estimate
     or the contract → Approved (the signed amount becomes the contract when the job has none); work scheduled on the job (crew /
     sub / work days, a Start milestone — never a pre-bid meeting or an estimate appointment) → Active. Lost / dead / cancelled /
     archived jobs and imported / data-entry history (QB_ ids, p.dataEntry, p.importedHistory) are never touched; every move is in
     the job's activity and statusLog with its reason. Runs on load and on the change events (estimate saved, signed, schedule
     saved) on an admin's / the office's / a PM's / an estimator's computer (by role). STATUSAUTO's 60-second loop hands over to it.
  2. The job page finds the job's estimate the way the Projects list does (job rows, the estimate the job names, the lead's
     estimates, the job's estimate amount, an amount entered on the job that is not a signed contract): "Contract / Bid — from
     estimate" on a job at work with no contract amount, "⚠ No signed contract on file", Bid / Estimate on a bidding job, the
     Estimates tile = the job's Estimates tab.
  3. Money: a signed estimate's amount counts when the job has no contract amount (_gcAcctContract / _gcAcctTotal, the
     Dashboard's Contracted / Backlog value, the server's contract-rule.js); an amount only entered when a job was made after the
     12/4 release, never typed on it and never signed, is not a signed contract (not counted until signed / typed / approved).

  python3 tools/patch_AUTOSTAGE.py [index.html]

Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'patch AUTOSTAGE'
before = src


def rep(old, new):
    """each change once: already there → left as it is; else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# ═══ 1. the module, right after CONTRACTAMT / PROJCLEAN / CAMT2 ═══
BLOCK = open(os.path.join(HERE, 'autostage_block.js'), encoding='utf-8').read()
if '<script id="gc-patch-autostage">' not in src:
    ANCH = '<script id="gc-patch-fieldpaste">'
    assert src.count(ANCH) == 1, ('fieldpaste anchor', src.count(ANCH))
    src = src.replace(ANCH, BLOCK.rstrip('\n') + '\n' + ANCH)

# ═══ 1b. STATUSAUTO (11/9, a 60-second loop that also moved imported jobs and matched estimates by name) hands over ═══
rep("setTimeout(function(){ run(); setInterval(run, 60000); }, 20000);\nW._gcStatusAuto = { next: next, run: function(){ LAST = 0; return run(); } };",
    "setTimeout(function(){ if (W._gcAutoStage) return; run(); setInterval(run, 60000); }, 20000);   /* patch AUTOSTAGE: the one stage rule runs on the change events, no loop */\n"
    "W._gcStatusAuto = { next: next, run: function(){ if (W._gcAutoStage) return W._gcAutoStage.run('statusauto'); LAST = 0; return run(); } };")

# ═══ 1c. the other signature paths: signed → Approved (Active only when work is scheduled) — they all said Active ═══
SG = "(W._gcAutoStage ? W._gcAutoStage.signedStage(%s) : 'active')"
# CONTRACTAMT: the contract fill from a signed paper / estimate, a signed paper with no amount, ✅ Use
rep("var t = o.top, st = isPipe(p) ? 'active' : s(p.status), now = { contract: t.amount, status: st };",
    "var t = o.top, st = isPipe(p) ? " + SG % 'p' + " : s(p.status), now = { contract: t.amount, status: st };   /* patch AUTOSTAGE */")
rep("    var e2 = entry(p, 'signed-no-amount', o.unsure || o.signed[0], { contract: curContract(p), status: 'active' }, by);\n"
    "    return (await patchJob(pid, { status: 'active', statusChangedAt: e2.at, statusLog: stLog(p, 'active', 'signed paper on the job'),",
    "    var sg2 = " + SG % 'p' + ";   /* patch AUTOSTAGE */\n"
    "    var e2 = entry(p, 'signed-no-amount', o.unsure || o.signed[0], { contract: curContract(p), status: sg2 }, by);\n"
    "    return (await patchJob(pid, { status: sg2, statusChangedAt: e2.at, statusLog: stLog(p, sg2, 'signed paper on the job'),")
rep("  var e = entry(p, 'used', o.top, { contract: o.top.amount, status: isPipe(p) ? 'active' : s(p.status) });",
    "  var sgU = isPipe(p) ? " + SG % 'p' + " : s(p.status);   /* patch AUTOSTAGE */\n"
    "  var e = entry(p, 'used', o.top, { contract: o.top.amount, status: sgU });")
rep("  if (isPipe(p)) { patch.status = 'active'; patch.statusChangedAt = e.at; patch.statusLog = stLog(p, 'active', 'signed papers used'); }",
    "  if (isPipe(p)) { patch.status = sgU; patch.statusChangedAt = e.at; patch.statusLog = stLog(p, sgU, 'signed papers used'); }")
# AUTO5: signed in the customer portal
rep("if (PIPE.test(s(q.status)) && !/lost|dead|cancel/i.test(s(q.status)) && !q.contractOverride) { q.statusLog = (Array.isArray(q.statusLog) ? q.statusLog : []).concat([{ from: s(q.status), to: 'active', at: nowIso(), why: 'signed in the customer portal', by: 'auto' }]).slice(-30); /* patch CONTRACTAMT: STATUSAUTO, no pop-up */ q.status = 'active';",
    "if (PIPE.test(s(q.status)) && !/lost|dead|cancel/i.test(s(q.status)) && !q.contractOverride) { var __sgP = " + SG % 'q' + "; /* patch AUTOSTAGE */ q.statusLog = (Array.isArray(q.statusLog) ? q.statusLog : []).concat([{ from: s(q.status), to: __sgP, at: nowIso(), why: 'signed in the customer portal', by: 'auto' }]).slice(-30); /* patch CONTRACTAMT: STATUSAUTO, no pop-up */ q.status = __sgP;")
# SIGNBOTH: a signed paper posted on the job
rep("      patch.status = 'active'; patch.statusChangedAt = at; if (!s(p.soldAt)) patch.soldAt = at;\n"
    "      patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: 'active', at: at, why: 'signed paper posted: ' + file, by: 'auto' }]).slice(-30);",
    "      var __sgD = " + SG % 'p' + ";   /* patch AUTOSTAGE */\n"
    "      patch.status = __sgD; patch.statusChangedAt = at; if (!s(p.soldAt)) patch.soldAt = at;\n"
    "      patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: __sgD, at: at, why: 'signed paper posted: ' + file, by: 'auto' }]).slice(-30);")

# CLIENTFIX / ESTPIPE's own Bidding → Estimating: never imported / data-entry history either
rep("    if (!job || !/^bidding$/i.test(s(job.status)) || job.archived || job.deleted) return null;",
    "    if (!job || !/^bidding$/i.test(s(job.status)) || job.archived || job.deleted) return null;\n"
    "    if (W._gcAutoStage && W._gcAutoStage.history(job)) return null;   /* patch AUTOSTAGE: imported / data-entry history keeps its stage */")

# ═══ 2. the job page's Estimates tile = the job's Estimates tab (one list) ═══
rep('{l:"Estimates",v:Pt.length}',
    '{l:"Estimates",v:(typeof _pest!=="undefined"&&Array.isArray(_pest)?_pest.length:Pt.length)/* patch AUTOSTAGE */}')

# the job page's Financial Summary: the price from the estimate (not signed) instead of "Contract $0.00", no profit on it
rep('["Contract",kt.cos?ue(kt.base)+" + COs "+ue(kt.cos)+" = "+ue(kt.contract):ue(kt.contract)]',
    '["Contract",(window._gcAutoStage&&!(kt.contract>0)&&window._gcAutoStage.summary(j,ue))||(kt.cos?ue(kt.base)+" + COs "+ue(kt.cos)+" = "+ue(kt.contract):ue(kt.contract))/* patch AUTOSTAGE */]')
rep('?[["Profit",ue(kt.profit)],["Margin",kt.margin+"%"]]:[]),["Open COs"',
    '?[["Profit",(window._gcAutoStage&&!(kt.contract>0)&&window._gcAutoStage.summary(j,ue,"profit"))||ue(kt.profit)],["Margin",(window._gcAutoStage&&!(kt.contract>0)&&window._gcAutoStage.summary(j,ue,"profit"))||kt.margin+"%"]]:[]),["Open COs"')

# ═══ 3. money ═══
# CONTRACTAMT / PROJCLEAN hasSigned: a signed estimate counts; an amount only entered when a new job was made does not
rep("function hasSigned(p){\n  if (!p) return false;\n  if (p.contractSigned && num(p.contractSigned.amount) > 0) return true;\n",
    "function hasSigned(p){\n  if (!p) return false;\n  if (W._gcAutoStage && W._gcAutoStage.signedEst(p)) return true;   /* patch AUTOSTAGE: the customer signed the job's estimate */\n"
    "  if (p.contractSigned && num(p.contractSigned.amount) > 0) return true;\n")
rep("  return curContract(p) > 0;   /* recorded before the contract reader: what a person typed */",
    "  if (W._gcAutoStage && W._gcAutoStage.unsignedNew(p)) return false;   /* patch AUTOSTAGE: only entered when a new job was made — its price, not a signed contract */\n"
    "  return curContract(p) > 0;   /* recorded before the contract reader: what a person typed */")
# CONTOTAL (Dashboard Contracted / Backlog): the signed estimate's amount when the job has no contract amount
rep("function value(p){ return num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); }",
    "function value(p){ var v = num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); if (!(v > 0) && W._gcAutoStage) v = W._gcAutoStage.signedAmount(p); return v; }   /* patch AUTOSTAGE */")

assert src.count(MARK) >= 14, ('AUTOSTAGE marker', src.count(MARK))
assert src.count('<script id="gc-patch-autostage">') == 1
if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
