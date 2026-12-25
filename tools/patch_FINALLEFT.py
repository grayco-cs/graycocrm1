#!/usr/bin/env python3
"""patch FINALLEFT: the draws and the final invoice the CRM makes by itself bill exactly what is left: the contract with its approved change orders, minus what is
billed (one rule: moneystrip.js core.toBill; the server's pay-on-completion card uses the same, _lib/gcdocs.js). Before, they knew only the contract. Changes
index.html and the word-for-word copies in tools/. A second run prints "already patched"."""
import os, glob
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
E = [
 # the final invoice
 ("""  var already = window._gcClientInvoiced(proj.id);
  var remaining = Math.round((contract - already) * 100) / 100;""", """  var tb = window._gcMoneyStrip.toBill(proj), already = tb.billed, remaining = tb.left;   /* patch FINALLEFT: with the approved change orders, never below zero */"""),
 ("""(already > 0 ? ' (balance due)' : ' (full contract)'),""", """(already > 0 ? ' (balance due)' : tb.cos ? ' (contract with approved change orders)' : ' (full contract)'),"""),
 # one draw
 ("""  var amt = Math.round(contract * m.pctOfContract * 100) / 100;
  var today = new Date().toISOString().slice(0,10);""", """  /* patch FINALLEFT: its share of the contract with the approved change orders, never more than what is left; the last one, when the others are billed, is what is left */
  var tb = window._gcMoneyStrip.toBill(proj), all = window._gcDrawMilestones(proj), last = all.length && all[all.length-1].n === m.n && all.every(function(x){ return x.n === m.n || window._gcDrawInvoiced(proj.id, x.n); });
  var amt = last ? tb.left : Math.min(tb.left, Math.round(tb.base * m.pctOfContract * 100) / 100);
  if(!(amt > 0)) return null;
  var today = new Date().toISOString().slice(0,10);"""),
 ("""  var inv = window._gcCreateDrawInvoice(proj, m);
  if(!inv) return;
""", """  var inv = window._gcCreateDrawInvoice(proj, m);
  if(!inv){ (window._gcPT2Note||console.log)('Nothing is left to bill on this job: the contract and its approved change orders are already billed.'); return; }
"""),
 # the old slider's combined draw
 ("""  var _alreadyBilledAny = window._gcClientInvoiced(pid) > 0;""", """  var _tb = window._gcMoneyStrip.toBill(proj), _alreadyBilledAny = _tb.billed > 0;   /* patch FINALLEFT */"""),
 ("""  var contract = parseFloat(proj.contract) || 0;
  var milestones = window._gcDrawMilestones(proj);""", """  var contract = _tb.base;   /* patch FINALLEFT */
  var milestones = window._gcDrawMilestones(proj);"""),
 ("""  var alreadyBilled = window._gcClientInvoiced(pid) || 0;   // deposits""", """  var alreadyBilled = _tb.billed;   // deposits"""),
 # a milestone reached on any other way
 ("""  var top = sur[sur.length - 1], target = Math.round(contract * top.at) / 100, billed = W._gcClientInvoiced(p.id) || 0;
  var amt =""", """  var tb = W._gcMoneyStrip.toBill(p), top = sur[sur.length - 1], target = Math.round(tb.base * top.at) / 100, billed = tb.billed;   /* patch FINALLEFT */
  var amt ="""),
 # the signed walkthrough
 ("""billed = typeof W._gcClientInvoiced === 'function' ? num(W._gcClientInvoiced(p.id)) : 0;
      var amt = r2(contract - billed), dpIv""", """tb = W._gcMoneyStrip.toBill(p), billed = tb.billed;   /* patch FINALLEFT */
      var amt = tb.left, dpIv"""),
 # how many draws wait
 ("""      if (Math.round(c * sur[sur.length - 1].at) / 100 - (W._gcClientInvoiced(p.id) || 0) > 0.01) n++;""", """      var tb = W._gcMoneyStrip.toBill(p); if (Math.round(tb.base * sur[sur.length - 1].at) / 100 - tb.billed > 0.01) n++;   /* patch FINALLEFT */"""),
 # the amount offered for the next invoice
 ("""  if (!p) return null; var contract = typeof W._gcContractWithCOs === 'function' ? W._gcContractWithCOs(p.id) : num(p.contract); if (!contract) return null;
  var billed =""", """  if (!p) return null; var tb = W._gcMoneyStrip && W._gcMoneyStrip.toBill ? W._gcMoneyStrip.toBill(p) : null, contract = tb ? tb.base : typeof W._gcContractWithCOs === 'function' ? W._gcContractWithCOs(p.id) : num(p.contract); if (!contract) return null;   /* patch FINALLEFT */
  var billed = tb ? tb.billed :"""),
 ("""  return pick ? Object.assign(pick, { billed: billed, contract: contract }) : null;""", """  return pick ? Object.assign(pick, tb ? { billed: Math.round((tb.billed + tb.own) * 100) / 100, contract: Math.round((tb.base + tb.own) * 100) / 100 } : { billed: billed, contract: contract }) : null;"""),
 ("""(contract > 0 ? 'the contract is already fully invoiced' : 'the job has no contract amount')""", """(contract > 0 ? tb.over > 0.01 ? money(tb.over) + ' more is billed than the contract with its approved change orders, so the customer gets it back' : 'the contract is already fully invoiced' : 'the job has no contract amount')"""),
 # the progress drag
 ("""function plan(p, from, to, invs, today){""", """function plan(p, from, to, invs, today, cos){"""),
 ("""  var contract = contractOf(p), billed = billedOf(p.id, invs);
""", """  var contract = contractOf(p), TB = W._gcMoneyStrip && W._gcMoneyStrip.core.toBill, tb = TB && contract > 0 ? TB(p, invs, cos) : { base: contract, billed: billedOf(p.id, invs) }, base = tb.base, billed = tb.billed;   /* patch FINALLEFT: + the approved change orders */
"""),
 ("""    var rem = r2(contract - billed); if (rem <= 0.01) return out;""", """    var rem = r2(base - billed); if (rem <= 0.01) return out;"""),
 ("""  if (to >= 100 && billed <= 0.01) return Object.assign(out, { what: 'final', amt: contract, label:""", """  if (!(base > 0.01)) return out;
  if (to >= 100 && billed <= 0.01) return Object.assign(out, { what: 'final', amt: base, label:"""),
 ("""(full contract)' });
  var top = sur[sur.length - 1], target = r2(contract * top.at / 100)""", """(' + (base !== contract ? 'contract with approved change orders' : 'full contract') + ')' });
  var top = sur[sur.length - 1], target = r2(base * top.at / 100)"""),
 ("""  var donePct = contract > 0 ? billed / contract * 100 : 0;""", """  var donePct = billed / base * 100;"""),
 ("""  var pl = plan(p, from, to, C().invoices, today), inv""", """  var pl = plan(p, from, to, C().invoices, today, C().changeOrders), inv"""),
 # a draw plan: its last draw
 ("""  var n = Math.max(0, Math.round(num(p.payTermsDays != null ? p.payTermsDays : 15)));
  var inv = {""", """  var extra = lastLines(p, due, amt), n = Math.max(0, Math.round(num(p.payTermsDays != null ? p.payTermsDays : 15)));
  if (extra) { amt = r2(extra.reduce(function(a, x){ return a + x.amt; }, amt)); extra.forEach(function(x){ parts.push((x.amt < 0 ? 'minus ' : 'plus ') + money(Math.abs(x.amt)) + ' ' + x.desc.charAt(0).toLowerCase() + x.desc.slice(1)); }); if (!(amt > 0.01)) return null; }
  var inv = {"""),
 ("""drawLines: due.map(function(d){ return { id: d.id, desc: drawLine(d), amt: d.amount }; }),""", """drawLines: due.map(function(d){ return { id: d.id, desc: drawLine(d), amt: d.amount }; }).concat(extra || []),"""),
 ("""drawIds: ids0.concat(addL.map(function(l){ return l.id; })),""", """drawIds: ids0.concat(addL.map(function(l){ return l.id; }).filter(function(id){ return !/^left:/.test(id); })),"""),
 ("""function makeDrawInvoice(p, pct, why){
""", """/* patch FINALLEFT: no draw is more than what is left; the plan's last one also closes the job: + its approved change orders (a deduct comes off). An amount a PM typed for a draw stays */
function lastLines(p, due, amt){
  var dp = p.drawPlan, ds = drawsOf(dp.key, baseOf(p), p), last = ds[ds.length - 1], TB = W._gcMoneyStrip && W._gcMoneyStrip.toBill;
  if (!TB || !last || !(num(p.contract) > 0) || /^(mit|ins)$/.test(dp.key)) return null;
  var tb = TB(p), co = due.some(function(d){ return d.id === last.id; }) ? r2(tb.base - num(p.contract)) : 0, out = [], to = r2(amt + co), typed = dp.override && Object.keys(dp.override).some(function(k){ return s(dp.override[k]) !== ''; });
  if (Math.abs(co) > 0.01) out.push({ id: 'left:co', desc: co > 0 ? 'Approved change orders' : 'Approved change orders (less work)', amt: co });
  if (!typed && to > tb.left + 0.01) out.push({ id: 'left:billed', desc: 'Not more than what is left on the contract', amt: r2(tb.left - to) });
  return out.length ? out : null;
}
function makeDrawInvoice(p, pct, why){
"""),
]
def run(path, need):
    t = open(path, encoding='utf-8', newline='').read()
    if 'patch FINALLEFT' in t: print(os.path.basename(path) + ': already patched'); return
    n = 0
    for a, b in E:
        c = t.count(a); assert c == 1 or (c == 0 and not need), (path, c, a[:100])
        if c: t = t.replace(a, b); n += 1
    if n: open(path, 'w', encoding='utf-8', newline='').write(t); print(os.path.basename(path) + ': patched (%d)' % n)
run(os.path.join(R, 'index.html'), True)
for f in sorted(glob.glob(os.path.join(R, 'tools', '*.js'))):
    if any(a in open(f, encoding='utf-8').read() for a, b in E) or os.path.basename(f) in ('propterms.js', 'payterms2_tail.js'): run(f, False)
