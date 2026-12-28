#!/usr/bin/env python3
"""patch TRACKPLAN (night test 12/28): the job page's "Draw Payment Tracker" showed two made-up halves ("Draw 1 (50%) $3,493.82") on a job whose customer had signed another
payment schedule ($100 at Deposit, the rest at the end) — next to the tile "Next payment $100" — and its Invoice button answered "No draw schedule set on this job". A job with a
schedule now shows that schedule there, with what is invoiced and paid, and one button to change it; a job billed by pay applications says so. A job with neither, or with payments
already recorded in the tracker, is as before.
index.html and tools/payterms_tail.js.   python3 tools/patch_TRACKPLAN.py [index.html]     a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
PT = [("function showable(p){ try {", """/* patch TRACKPLAN: what the job page shows where the 50/50 tracker was ('' = the tracker, as before) */
function appsWin(p){ var w = contractWins(p); try { if (!w && W._gcBillMethods && W._gcBillMethods.usesPayApps(p)) w = 'pay applications'; } catch (e) { warn(e); } return w; }   /* the billing set-up of the job says so, the first one is not made yet */
function trackHtml(p){
  try {
    if (!p || arr(p.drawPayments).length) return ''; var cw = appsWin(p), app = /pay app/.test(s(cw)), h1 = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px"><b style="font-size:13px">💵 Payment schedule</b><span style="font-size:11px;color:#57534e">Contract: ' + money(p.contract) + '</span>', b = 'style="min-height:32px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:700 12px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer"';
    if (app && !s(p.drawSchedule)) return h1 + (canEdit() && W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open ? '<button type="button" ' + b + ' onclick="window._gcA8.payApp.open(\\'' + esc(p.id) + '\\')">🏗 Pay apps</button>' : '') + '</div><div style="font-size:12.5px;color:#44403c">This job is billed by ' + esc(cw) + ', not by draws.</div>';
    if (cw || !showable(p)) return ''; var L = jobDraws(p).filter(function(d){ return d.amount > 0; }); if (!L.length) return '';
    return h1 + (canEdit() ? '<button type="button" ' + b + ' onclick="window._gcPayTerms.openCard(\\'' + esc(p.id) + '\\')">Open the schedule</button>' : '') + '</div>' + L.map(function(d){ var st = stateOf(p, d);
      return '<div style="display:flex;gap:10px;align-items:baseline;padding:7px 0;border-top:1px solid #f3f4f6;font-size:12.5px"><span style="flex:1;min-width:0">' + esc(short(d)) + '<br><span style="font-size:11.5px;color:' + (st[0] === 'paid' ? '#166534' : '#57534e') + '">' + esc(st[1]) + '</span></span><b>' + money(d.amount) + '</b></div>'; }).join('');
  } catch (e) { warn(e); return ''; }
}
function openCard(pid){ JOB.pid = s(pid); JOB.sig = ''; paintJob(); setTimeout(function(){ try { if (W._gcJtb && W._gcJtb.open) W._gcJtb.open('#gc-payterms-job'); } catch (e) { warn(e); } }, 60); }
function showable(p){ try {"""), ("  nextOf: nextOf, nextBill: nextBill,", "  nextOf: nextOf, trackHtml: trackHtml, appsWin: appsWin, openCard: openCard, nextBill: nextBill,")]
IX = [("""j.contract>0&&!(window._gcNoCustMoney&&window._gcNoCustMoney())&&e.jsxs("div",{style:{...Ke,marginTop:10},children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10},children:[e.jsx("b",{style:{fontSize:13},children:"💵 Draw Payment Tracker"})""",
       """j.contract>0&&!(window._gcNoCustMoney&&window._gcNoCustMoney())&&(window._gcPayTerms&&window._gcPayTerms.trackHtml&&window._gcPayTerms.trackHtml(j)/* patch TRACKPLAN */?e.jsx("div",{style:{...Ke,marginTop:10},"data-gc-track":"plan",dangerouslySetInnerHTML:{__html:window._gcPayTerms.trackHtml(j)}}):e.jsxs("div",{style:{...Ke,marginTop:10},children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10},children:[e.jsx("b",{style:{fontSize:13},children:"💵 Draw Payment Tracker"})"""),
      ("""children:(100-_overallPct)+"% left"})]:"✅ Paid in Full"]}),e.jsx("div",{})]})})()]})})()]}),H==="followups"&&""", """children:(100-_overallPct)+"% left"})]:"✅ Paid in Full"]}),e.jsx("div",{})]})})()]})})()]})),H==="followups"&&""")]
def do(f, P):
    s = open(f, encoding='utf-8').read()
    if 'patch TRACKPLAN' in s: return 0
    for a, b in P:
        if s.count(a) != 1: sys.exit('TRACKPLAN: found %d times in %s: %s' % (s.count(a), f, a[:60]))
        s = s.replace(a, b)
    open(f, 'w', encoding='utf-8').write(s); return 1
n = do(F, PT + IX) + do(os.path.join(H, 'payterms_tail.js'), PT)
print('patched' if n else 'already patched')
