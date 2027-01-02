#!/usr/bin/env python3
"""patch SIGNFIRST (owner 12/28): a job is Active only when it is signed (small jobs: the customer's PO with its paper), a job is turned in only when it
is signed, a bid marked Won moves its job to Approved, and a change order is in the totals when the customer signed it (or it is billed already).

The rule: signfirst-core.js. The page: signfirst.js. The server: netlify/functions/_lib/signfirst-srv.js.
Changes index.html (the two script tags and the places that add change orders or make a job Active) and the word-for-word copies in tools/. Idempotent.
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(r): return open(os.path.join(ROOT, r), encoding='utf-8', newline='').read()
def wr(r, t): open(os.path.join(ROOT, r), 'w', encoding='utf-8', newline='').write(t)
E = []   # (files, old, new)
def e(files, a, b): E.append((files.split(), a, b))

# ── the rule file, before the first total is drawn ──
e('index.html', '<script src="onesource-core.js"></script>   <!-- patch COSTREADY', '<script src="signfirst-core.js"></script>   <!-- patch SIGNFIRST: signed first; which change orders count -->\n<script src="onesource-core.js"></script>   <!-- patch COSTREADY')

# ── change orders in the totals ──
e('index.html', '/* patch CONTRACTREAD2 */String(c.status||"").toLowerCase()==="approved")t+=parseFloat(c.amt)||0;', '/* patch CONTRACTREAD2 */(window._gcCoCounts?window._gcCoCounts(c)/* patch SIGNFIRST */:String(c.status||"").toLowerCase()==="approved"))t+=parseFloat(c.amt)||0;')
e('index.html', '&&!c._filed&&String(c.status||"").toLowerCase()==="approved"&&(c.pid in _cm))', '&&!c._filed&&(window._gcCoCounts?window._gcCoCounts(c)/* patch SIGNFIRST */:String(c.status||"").toLowerCase()==="approved")&&(c.pid in _cm))')
e('index.html', '||window.__gcContractMapCos!==hr){', '||window.__gcContractMapCos!==hr||window.__gcCosMapInv!==(window._gcCoCounts&&window._crm&&window._crm.invoices||null)/* patch SIGNFIRST: a bill for one makes it count */){')
e('index.html', 'window.__gcContractMapCos=hr;}', 'window.__gcContractMapCos=hr;window.__gcCosMapInv=window._gcCoCounts&&window._crm&&window._crm.invoices||null;}')
e('index.html', 'var _cos=hr.filter(function(x){return!/^(declined|denied|rejected|void)$/i.test(String(x.status||""))})', 'var _cos=hr.filter(function(x){return window._gcCoCounts?window._gcCoCounts(x)/* patch SIGNFIRST */:!/^(declined|denied|rejected|void)$/i.test(String(x.status||""))})')
e('index.html', 'ue(at.filter(G=>G.status!=="declined"&&G.status!=="denied").reduce((G,St)=>G+(parseFloat(St.amt)||0),0))," total"]', '(window._gcCoLine?window._gcCoLine(at,ue)/* patch SIGNFIRST */:ue(at.filter(G=>G.status!=="declined"&&G.status!=="denied").reduce((G,St)=>G+(parseFloat(St.amt)||0),0))+" total")]')
e('index.html', "  var cos = DATA.cos.filter(function(x){return !/^(declined|denied|rejected|void)$/i.test(String(x.status||''));}).reduce(", "  var cos = DATA.cos.filter(function(x){return window._gcCoCounts ? window._gcCoCounts(x) /* patch SIGNFIRST */ : !/^(declined|denied|rejected|void)$/i.test(String(x.status||''));}).reduce(")
e('index.html', "  var totalApproved = DATA.cos.filter(function(c){return c.status==='approved';}).reduce(function(s,c){return s+(parseFloat(c.amt)||0);},0);", "  var totalApproved = DATA.cos.filter(function(c){return window._gcCoCounts ? window._gcCoCounts(c) : c.status==='approved';}).reduce(function(s,c){return s+(parseFloat(c.amt)||0);},0);\n  var totalUnsigned = window._gcCoUnsigned ? DATA.cos.filter(window._gcCoUnsigned).reduce(function(s,c){return s+(parseFloat(c.amt)||0);},0) : 0;   /* patch SIGNFIRST: approved, not signed yet: apart */")
e('index.html', "'+_gcDAFmt$(totalApproved)+'</div></div>',", "'+_gcDAFmt$(totalApproved)+'</div>'+(totalUnsigned?'<div data-co-unsigned=\"1\" style=\"font-size:11px;color:#e67e22;margin-top:3px;\">+ '+_gcDAFmt$(totalUnsigned)+' waiting for the customer’s signature</div>':'')+'</div>',")
e('index.html', "  var coTotal = cos.reduce(function(s,c){return s+(parseFloat(c.amt)||0);},0);\n\n  // Load hub-specific data", "  var coTotal = cos.filter(function(c){ return !window._gcCoCounts || window._gcCoCounts(c); /* patch SIGNFIRST */ }).reduce(function(s,c){return s+(parseFloat(c.amt)||0);},0);\n\n  // Load hub-specific data")
e('index.html', "String(c.pid || c.projectId) === String(pid) && !c.deleted && /approved|signed|accepted|executed/i.test(s(c.status)); });\n}\n/* the schedule of values", "String(c.pid || c.projectId) === String(pid) && !c.deleted && (W._gcCoCounts ? W._gcCoCounts(c) /* patch SIGNFIRST */ : /approved|signed|accepted|executed/i.test(s(c.status))); });\n}\n/* the schedule of values")
e('index.html', "return /^approved$/i.test(s(x.status)) && !x._filed; });", "return (W._gcCoCounts ? W._gcCoCounts(x) /* patch SIGNFIRST */ : /^approved$/i.test(s(x.status))) && !x._filed; });")
e('index.html tools/fieldportal.js', "esc(x.desc || x.title || 'Change order') + ' · ' + esc(x.status || 'pending') + '</span><b>'", "esc(x.desc || x.title || 'Change order') + ' · ' + esc(W._gcCoUnsigned && W._gcCoUnsigned(x) ? 'waiting for the customer’s signature, not in the total' : x.status || 'pending') + '</span><b>'")
e('index.html', "ids[String(c.pid)] && c.deleted !== true && !c._filed && low(c.status) === 'approved'; });", "ids[String(c.pid)] && c.deleted !== true && !c._filed && (typeof window !== 'undefined' && window._gcCoCounts ? window._gcCoCounts(c) /* patch SIGNFIRST */ : low(c.status) === 'approved'); });")
e('index.html tools/dashviews.js', "return !/^(approved|denied|rejected|void|cancell?ed)$/.test(low(c.status)); }).map(function(c){ return coRow(c, low(c.status) || 'not signed'); })", "return W._gcCoUnsigned && W._gcCoUnsigned(c) || !/^(approved|signed|executed|denied|rejected|void|cancell?ed)$/.test(low(c.status)); }).map(function(c){ return coRow(c, W._gcCoUnsigned && W._gcCoUnsigned(c) ? 'approved, waiting for the customer’s signature' : low(c.status) || 'not signed'); /* patch SIGNFIRST */ })")
e('index.html tools/contractamt_tail.js', "String(c.pid) === String(pid) && c.deleted !== true && !c._filed && low(c.status) === 'approved'; });\n}", "String(c.pid) === String(pid) && c.deleted !== true && !c._filed && (W._gcCoCounts ? W._gcCoCounts(c) /* patch SIGNFIRST */ : low(c.status) === 'approved'); });\n}")
e('index.html tools/payterms_tail.js', "  var billed = invsOf(p.id).filter(function(iv){ return s(iv.drawType) === 'change_order'; })", "  var no = {}; if (W._gcCoCounts) arr(C().changeOrders).forEach(function(c){ if (c && s(c.id) && !W._gcCoCounts(c)) no[s(c.id)] = 1; });   /* patch SIGNFIRST: the draft invoice of a change order nobody signed yet counts on neither side */\n  var billed = invsOf(p.id).filter(function(iv){ return s(iv.drawType) === 'change_order' && !no[s(iv.coId)]; })")
e('index.html tools/costcodes_core.js', "s(c.pid || c.projectId) === pid && c.deleted !== true && CO_OK.test(s(c.status)); });", "s(c.pid || c.projectId) === pid && c.deleted !== true && CO_OK.test(s(c.status)) && !(data.coWaits && data.coWaits(c)); });   /* patch SIGNFIRST: not before the customer signed it */")
e('index.html tools/costcodes_tail.js', "changeOrders: changeOrders(), expenses: expenses(),", "changeOrders: changeOrders(), coWaits: W._gcCoUnsigned, expenses: expenses(),")

e('index.html tools/dashviews.js', "cl.filter(function(c){ return low(c.status) === 'approved' && !c.billedAt && !c.invoiceId && !c.invId && !billedCo[s(c.id)]; })", "cl.filter(function(c){ return low(c.status) === 'approved' && !c.billedAt && !c.invoiceId && !c.invId && !billedCo[s(c.id)] && !(W._gcCoUnsigned && W._gcCoUnsigned(c)) && !(W._gcCoHasBill && W._gcCoHasBill(c)); /* patch SIGNFIRST: not signed yet = on the list above only; inside a draw or the final invoice = billed */ })")

# ── "Looks signed?" on the job page: the reader saw no signature, so the office looks at the paper ──
e('index.html tools/signboth_tail.js', "  if (yes) return mark(pidOf(d), d.signAsk.key, {", "  if (yes && d.signAsk.key === 'contract' && /saw no signature/.test(s(d.signAsk.why)) && W._gcSignFirst && W._gcSignFirst.mayMark && !W._gcSignFirst.mayMark())   /* patch SIGNFIRST */\n    return W._gcSignFirst.look(pidOf(d), d, d.signAsk.why).then(function(){ return setDoc(docId, function(q){ q.signAsk = Object.assign({}, q.signAsk || {}, { done: { look: true, at: nowIso(), by: me() } }); }); }).then(function(){ paint(true); return { ok: true, look: true }; });\n  if (yes) return mark(pidOf(d), d.signAsk.key, {")

# ── a job is made or moved ──
e('index.html', 'type:T.type||""/* patch DUPJOB */,status:"active",', 'type:T.type||""/* patch DUPJOB */,status:window._gcSignFirst?window._gcSignFirst.startStatus({type:T.type||"",leadId:T.leadId},T)/* patch SIGNFIRST */:"active",')
e('index.html tools/autostage_block.js', "    if (to === 'active' && hazBlocked(p)) { to = null; why = ''; }", "    if (to === 'active' && W._gcSignFirst && W._gcSignFirst.need(p, 'active')) { to = null; why = ''; }   /* patch SIGNFIRST: not signed yet: it stays Approved */\n    if (to === 'active' && hazBlocked(p)) { to = null; why = ''; }")
e('index.html tools/jobinfo_block.html', "    setStatus(pid, 'active', 'progress ' + pct + '%'", "    if (W._gcSignFirst && W._gcSignFirst.need(p, 'active')) { toast('Not signed yet, so it is not marked Active. The progress is saved.', 'What is missing', function(){ W._gcSignFirst.sheet(pid, 'active'); }); return; }   /* patch SIGNFIRST */\n    setStatus(pid, 'active', 'progress ' + pct + '%'")
e('index.html', "  if (/^(active|approved|in.?progress|scheduled|contract|signed|on_hold)$/.test(st)) r = Math.max(r, rank('signed'));", "  if (/^(active|approved|in.?progress|scheduled|contract|signed|on_hold)$/.test(st) && !(st === 'approved' && (p.wonMove || p.signHold) && W._gcSignFirst && !W._gcSignFirst.papers(p).ok)) r = Math.max(r, rank('signed'));   /* patch SIGNFIRST: a bid marked Won is not signed yet: no deposit, no welcome by that */")

TAG = '<script src="signfirst.js"></script>   <!-- patch SIGNFIRST: Not signed yet, on the page -->'
def main():
    T, n = {}, 0
    for files, a, b in E:
        for r in files:
            t = T.setdefault(r, rd(r))
            if b in t: continue
            assert t.count(a) == 1, (r, t.count(a), a[:110]); T[r] = t.replace(a, b); n += 1
    t = T['index.html']
    if TAG not in t:
        k = t.rindex('</script>') + len('</script>'); T['index.html'] = t[:k] + '\n' + TAG + t[k:]; n += 1
    if n:
        for r, t in T.items():
            if t != rd(r): wr(r, t)
    print('SIGNFIRST:', 'patched, %d changes' % n if n else 'already patched')
main()
