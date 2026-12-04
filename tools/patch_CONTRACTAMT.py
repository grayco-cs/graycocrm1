#!/usr/bin/env python3
"""patch CONTRACTAMT (owner 12/4): the job's CONTRACT comes only from a SIGNED paper (portal signature, a signed paper put on the job,
an estimate marked signed) and turns the job green by itself; an unsigned estimate / proposal / bid is only the job's ESTIMATE (grey
"Est. $X", "preliminary"); accounting counts a contract only on a real-work job (window._gcJobCounts); every fill logged, admin undo.

  python3 tools/patch_CONTRACTAMT.py [index.html]

  · tools/contractamt_tail.js → <script id="gc-patch-contractamt"> right after the ZIPIMPORT / CONTRACTREAD script.
  · The Projects list: the Contract cell (window._gcCAmt.cell), Profit only when there is a contract, the per-job totals map
    (contract, change orders, profit, sort) counts a contract only on a real-work job.
  · The older readers no longer set a contract from an unsigned paper: CONTRACTREAD2's idle reader (contract part), the ZIP import's
    CONTRACTREAD, 📄 Post job files (DOCFILL) — CONTRACTAMT decides. The customer portal's signature keeps the signed amount
    (contractSigned, with the stage and value before it, for undo) and sets the contract unless a person typed one.
  · Leaks where a bidding / estimating job's number fed money totals (each one gated by window._gcAcctContract).
Every anchor must occur exactly once; a change already in the file is left as it is. The script is only added when it is not in
the page yet (it is never copied over again: LAGFIX and CAREADER change it in place). A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-contractamt">'
tail = open(os.path.join(HERE, 'contractamt_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
before = src

def rep(old, new):
    """each change once: already there → left as it is (a re-run, or an index that has an older CONTRACTAMT); else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:120])
    src = src.replace(old, new)

# ── the script, after the ZIPIMPORT script (an older copy of it is replaced by this one) ──
assert src.count(MARK) <= 1, 'CONTRACTAMT script twice'
if MARK in src:
    pass   # the script is there: left as it is — later patches change it in place (LAGFIX, CAREADER); copying the tail over would undo them
else:
    open_tag = '<script id="gc-patch-zipimp">\n'
    assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
    a = src.index(open_tag); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

G = 'window._gcAcctContract'
# ── the Projects list ──
rep('for(var _j=0;_j<Wt.length;_j++){if(Wt[_j]&&Wt[_j].id!=null)_cm[Wt[_j].id]=parseFloat(Wt[_j].contract)||0;}',
    'for(var _j=0;_j<Wt.length;_j++){if(Wt[_j]&&Wt[_j].id!=null)_cm[Wt[_j].id]=' + G + '?' + G + '(Wt[_j]):(parseFloat(Wt[_j].contract)||0);}/* patch CONTRACTAMT: a contract counts only on a real-work job */')
rep('var _cv=(window.__gcCosMap&&window.__gcCosMap[g])||0',
    'var _cv=(window.__gcCosMap&&window.__gcCosMap[g]&&(!window._gcAcctCounts||window._gcAcctCounts(g)))?window.__gcCosMap[g]:0/* patch CONTRACTAMT */')
rep('children:at.cos?e.jsxs("span",{children:[ue(at.contract),e.jsx("div",{style:{fontSize:9,color:u.tx2},title:"Original contract "+ue(at.base)+" + approved change orders "+ue(at.cos),children:"incl. "+ue(at.cos)+" in change orders"})]}):ue(jt.contract)}/* patch CONTRACTREAD2 */',
    'children:window._gcCAmt?window._gcCAmt.cell(jt,at,e,u,ue):(at.cos?e.jsxs("span",{children:[ue(at.contract),e.jsx("div",{style:{fontSize:9,color:u.tx2},title:"Original contract "+ue(at.base)+" + approved change orders "+ue(at.cos),children:"incl. "+ue(at.cos)+" in change orders"})]}):ue(jt.contract))}/* patch CONTRACTREAD2 + CONTRACTAMT */')
rep('e.jsx("span",{style:{fontWeight:700,color:at.profit>=0?u.grn:u.red},children:ue(at.profit)})',
    '(at.contract>0?e.jsx("span",{"data-gc-ca-profit":"1",style:{fontWeight:700,color:at.profit>=0?u.grn:u.red},children:ue(at.profit)}):e.jsx("span",{"data-gc-ca-profit":"0",style:{color:u.tx2},children:"\\u2014"}))/* patch CONTRACTAMT: Profit only when there is a contract */')
# the job page: the contract tile's line "Contract $X (📄 file) + CO#1 $Y = $T"
rep("h: kt.cos ? 'incl. ' + ue(kt.cos) + ' in change orders' : undefined });   /* patch CONTRACTREAD2: h */",
    "h: (window._gcCAmt && j && kt.contract > 0 && (j.contractFrom || kt.cos)) ? (window._gcCAmt.kick(), window._gcCAmt.breakdown(j)) : (kt.cos ? 'incl. ' + ue(kt.cos) + ' in change orders' : undefined) });   /* patch CONTRACTREAD2: h + CONTRACTAMT */")

# ── the older readers: never a contract from an unsigned paper ──
rep("var t = ctTier(d); if (t && !zipHandled(d, 'contract')",
    "var t = W._gcCAmt ? 0 : ctTier(d); /* patch CONTRACTAMT decides the contract */ if (t && !zipHandled(d, 'contract')")
rep("async function applyContract(pid, rd, file, batch, by){",
    "async function applyContract(pid, rd, file, batch, by){\n  if (W._gcCAmt) return null;   /* patch CONTRACTAMT: the contract comes from signed papers only (it reads the job's papers itself) */")
rep("var v = fill[F.k]; if (v == null || s(v) === '') return;",
    "var v = fill[F.k]; if (v == null || s(v) === '') return;\n"
    "    if (F.f === 'contract' && W._gcCAmt) {   /* patch CONTRACTAMT: signed → the contract (and the job green), unsigned → the estimate */\n"
    "      var _amt = '$' + Number(num(v)).toLocaleString('en-US', { maximumFractionDigits: 2 });\n"
    "      lines.push('<div class=\"gcdf-l' + (fill.signed ? '' : ' p') + '\" data-gcdf-camt=\"' + (fill.signed ? 'signed' : 'unsigned') + '\">' + (fill.signed ? '✍️ Contract value ' + esc(_amt) + ' added from ' + esc(file) + ' (signed — the job turns green)' : '📝 ' + esc(file) + ' is not signed — ' + esc(_amt) + ' is kept as the estimate, not the contract') + '</div>');\n"
    "      if (rec.id && !p0.contractOverride) { var _px = { docId: rec.id, amount: num(v), signed: !!fill.signed, label: '📄 Post job files' }; setTimeout(function(){ W._gcCAmt.posted(pid, _px); }, 2500); }   /* after this paper's own fills are saved (one write at a time) */\n"
    "      return; }")
# ↻ Read job documents (preview): the contract line says whether the paper is signed
rep("var emp = cur == null || s(cur) === '' || (F.money && !(num(cur) > 0)); if (emp) out.push('Fill ' + F.label + ' ' + show);",
    "var emp = cur == null || s(cur) === '' || (F.money && !(num(cur) > 0)); if (F.f === 'contract' && W._gcCAmt) { out.push(f.signed ? (emp ? 'Fill ' : 'Ask: ') + F.label + ' ' + show + ' (signed)' : F.label + ' ' + show + ' — not signed: the estimate, not the contract'); return; }   /* patch CONTRACTAMT */ if (emp) out.push('Fill ' + F.label + ' ' + show);")
# ── the customer portal's signature ──
rep("if (!(num(q.contract) > 0) && num(r.amount) > 0) { q.contract = Math.round(num(r.amount) * 100) / 100;",
    "var _typed = !!(q.contractOverride || (num(q.contract) > 0 && (!W._gcCAmt || W._gcCAmt.typed(q))));   /* patch CONTRACTAMT: a typed contract or an admin's override wins */\n"
    "    if (num(r.amount) > 0) q.contractSigned = { amount: Math.round(num(r.amount) * 100) / 100, at: s(r.signed.at), by: s(r.signed.name) + ' (customer portal)', rid: s(r.id), title: s(r.title), file: s(r.signed.docName) || s(r.title), was: { contract: num(q.contract), status: s(q.status), contractFrom: q.contractFrom || null, contractSignedAt: q.contractSignedAt === s(r.signed.at) ? '' : s(q.contractSignedAt), contractStatus: q.contractSignedAt === s(r.signed.at) ? '' : 'signed', soldAt: s(q.soldAt) } };\n"
    "    if (!_typed && num(r.amount) > 0) { q.contract = Math.round(num(r.amount) * 100) / 100;")

rep("if (PIPE.test(s(q.status)) && !/lost|dead|cancel/i.test(s(q.status))) { q.status = 'active'; q.statusChangedAt = nowIso();",
    "if (PIPE.test(s(q.status)) && !/lost|dead|cancel/i.test(s(q.status)) && !q.contractOverride) { q.statusLog = (Array.isArray(q.statusLog) ? q.statusLog : []).concat([{ from: s(q.status), to: 'active', at: nowIso(), why: 'signed in the customer portal', by: 'auto' }]).slice(-30); /* patch CONTRACTAMT: STATUSAUTO, no pop-up */ q.status = 'active'; q.statusChangedAt = nowIso();")

# ── the payroll check (💵 Payroll → check): "fully collected" and "completed, no commission" compare the money in with the
#    signed contract + signed change orders (it skipped every $0 job before) ──
_pc = "  listOf('projects').forEach(function(p){\n    if(!p) return;\n    var contract=n2(p.contract||p.contractAmount||p.amount);\n    if(contract<=0) return;\n    var got=collectedFor(p.id);"
rep(_pc, _pc.replace("var contract=n2(p.contract||p.contractAmount||p.amount);", "var contract=window._gcAcctTotal?n2(window._gcAcctTotal(p)):n2(p.contract||p.contractAmount||p.amount);   /* patch CONTRACTAMT: signed contract + signed COs */"))
_pc2 = "    if(st!=='completed' && st!=='complete') return;\n    var contract=n2(p.contract||p.contractAmount||p.amount);"
rep(_pc2, _pc2.replace("var contract=n2(p.contract||p.contractAmount||p.amount);", "var contract=window._gcAcctTotal?n2(window._gcAcctTotal(p)):n2(p.contract||p.contractAmount||p.amount);   /* patch CONTRACTAMT */"))

# ── the "marked as ACTIVE … Open project?" confirm: never for a move the CRM made by itself (the stage can arrive by sync before its log line) ──
rep("p.statusLog[p.statusLog.length-1].to === curr;   /* STATUSAUTO: no pop-up for a move the CRM made by itself */",
    "p.statusLog[p.statusLog.length-1].to === curr;   /* STATUSAUTO: no pop-up for a move the CRM made by itself */\n    if(!_auto && window._gcCAmt && window._gcCAmt.autoMoved(p, curr)) _auto = true;   /* patch CONTRACTAMT */")
# ── the job sync: the contract's own fields travel with the contract (a PM's phone sends the contract + stage it set; the paper,
#    the log and the override must go with them, or another computer sees a contract with no source and no undo) ──
rep("          'estPick'];",
    "          'estPick',\n          /* patch CONTRACTAMT: where the contract came from, its log, the admin's override, the estimate */\n"
    "          'contractFrom', 'contractLog', 'contractSigned', 'contractOverride', 'contractSkip', 'contractKeep', 'contractDocReads', 'contractSignedAt', 'contractTypedAt', 'soldAt', 'estValue', 'estimateFrom'];")
# ── leaks: a bidding / estimating / lost job's number in money totals ──
def gate(expr, p):
    return '(' + G + '?' + G + '(' + p + '):(' + expr + '))'
rep('rev += paid>0 ? paid : (parseFloat(p.contract)||0);',
    'rev += paid>0 ? paid : ' + gate('parseFloat(p.contract)||0', 'p') + ';   /* patch CONTRACTAMT leak 1 (data health revenue) */')
rep("var contract = ps.reduce(function(a, p){ var v = parseFloat(String(p.contract || p.contractAmount || 0).replace(/[^0-9.\\-]/g, '')); return a + (isFinite(v) ? v : 0); }, 0);",
    "var contract = ps.reduce(function(a, p){ if (W._gcAcctContract) return a + W._gcAcctContract(p); var v = parseFloat(String(p.contract || p.contractAmount || 0).replace(/[^0-9.\\-]/g, '')); return a + (isFinite(v) ? v : 0); }, 0);   /* patch CONTRACTAMT leak 2 (a person's contract total) */")
rep('won.push(p); rev += num(p.contract);',
    'won.push(p); rev += ' + gate('num(p.contract)', 'p') + ';   /* patch CONTRACTAMT leak 3 (campaign revenue) */')
rep('out.plats[pl].revenue += +(pr.contract || pr.contractAmount || pr.value || 0) || 0;',
    'out.plats[pl].revenue += ' + gate('+(pr.contract || pr.contractAmount || pr.value || 0) || 0', 'pr') + ';   /* patch CONTRACTAMT leak 4 (lead platform revenue) */')
rep('const _totContract = _projs.reduce((a, p) => a + (p.contract || 0), 0);',
    'const _totContract = _projs.reduce((a, p) => a + ' + gate('p.contract || 0', 'p') + ', 0);   /* patch CONTRACTAMT leak 5 (payments page contract total) */')
rep('patch.contract = patch.contract || parsed.estimateTotal;',
    '/* patch CONTRACTAMT leak 6: an estimate total is the estimate (estValue), never the contract */')
rep('var revenue = col.billed || n(job.contract||job.contractAmount);',
    'var revenue = col.billed || (window._gcAcctTotal ? window._gcAcctTotal(job) : n(job.contract||job.contractAmount));   /* patch CONTRACTAMT leak 7 (job P&L: a contract only on a real-work job, with its signed change orders) */')
rep("w.jobs++; w.contract += Number(String(p.contract || p.contractAmount || 0).replace(/[$,]/g, '')) || 0;",
    "w.jobs++; w.contract += " + gate("Number(String(p.contract || p.contractAmount || 0).replace(/[$,]/g, '')) || 0", 'p') + ";   /* patch CONTRACTAMT leak 8 (PM workload) */")
rep('c.jobs++; c.rev += num(p.contract || p.contractAmt);',
    'c.jobs++; c.rev += ' + gate('num(p.contract || p.contractAmt)', 'p') + ';   /* patch CONTRACTAMT leak 9 (PM scorecard revenue) */')

# ── the "📷 No finish photos yet" note: a small corner card (top banner on a phone), never over the middle of a list ──
rep('#gcji-toast{display:none;position:fixed;left:16px;right:16px;bottom:calc(164px + env(safe-area-inset-bottom,0px));max-width:560px;margin:0 auto;z-index:2147483100;background:#111827;color:#fff;border-radius:14px;padding:10px 12px;font:700 14.5px Inter,sans-serif;align-items:center;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.3)}',
    '#gcji-toast{display:none;position:fixed;left:auto;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:340px;margin:0;z-index:2147483100;background:#111827;color:#fff;border-radius:10px;padding:6px 8px;font:600 12px Inter,sans-serif;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(0,0,0,.25)}'
    '#gcji-toast button{min-height:28px!important;padding:0 8px!important;font:700 12px Inter,sans-serif!important}'
    '@media (max-width:640px){#gcji-toast{left:8px;right:8px;bottom:auto;top:calc(6px + env(safe-area-inset-top,0px));max-width:none}}/* patch CONTRACTAMT: never over the middle of the Projects list */')

if src == before:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('CONTRACTAMT ok')
