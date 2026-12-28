/* patch ONECOST (owner 12/27: a bill is a job cost once it is approved, not only once it is paid): THE job cost count. Every screen uses it.
   A job's cost = its approved cost lines + its approved sub and supplier bills, each once:
     · a bill and the cost line written for it (subInvId), or a bank line that names it (srcInvId SUB_…), are one cost;
     · a bank line with the bill's job and exact amount (or a part payment's, or all of that sub's open bills together) is that bill's payment, not a second cost;
     · a cost line typed or photographed for a bill (same job, shop and amount, same number or day) is that bill, not a second cost;
     · the same purchase twice (same job, day and amount, same shop or no shop name) is one cost; two shops, or two bills, are two;
     · waiting for approval = not a cost (told apart as "waiting"); denied, void and money from a customer = never.
   paid = left the account; open = approved, not paid yet; total = paid + open, to the cent. */
var COST_BILL = /^(sub|supplier)$/, COST_DEN = /^(denied|rejected|void|voided|cancell?ed|deleted|excluded|pm_denied|duplicate)$/, COST_WAIT = /^(received|new|uploaded|pending|pending_pm|pending_approval|submitted|waiting|in_review|review|needs_review|needs_office_match|escalated|awaiting_approval|draft)$/;
function costAmt(x){ return num(x.amt != null && x.amt !== '' ? x.amt : (x.amount != null && x.amount !== '' ? x.amount : x.total)); }
function costGate(x){ var st = low(x.status); if (x.rejected === true || x._pmDenied === true || x.archived === true || s(x._dupOf) || COST_DEN.test(st)) return 'denied'; return COST_WAIT.test(st) && x.paid !== true ? 'pending' : 'ok'; }
/* the plain rule for money we spent (the page passes its own, the same with the approvals list): not a customer's money, not a purchase order */
function costSpend(x){ if (/^(payment|income|deposit|draw|client|invoice|mpo|cardpayment)$/.test(low(x.type)) || x.isIncome === true || x.moneyIn === true || /customer payment|client payment|client invoice|payment received|^income$|^draw\b|^deposit\b/.test(low(x.category || x.cat))) return false; return low(x.direction) !== 'in' || (costAmt(x) < 0 && /refund|credit|return/.test(low(x.type) + ' ' + low(x.desc) + ' ' + low(x.category))); }
function costPid(x){ var p = pidOf(x); return p === '__overhead__' ? '' : p; }
function costOn(x){ return ymd(COST_BILL.test(low(x.type)) ? x.recvDate || x.date || x.billDate || x.invDate || x.dueDate : x.date || x.recvDate); }
function costWho(x){ return low(x.vendor || x.payee || x.sub || x.supplier || x.from).replace(/[^a-z0-9]+/g, ' ').trim(); }
function costWords(a){ var W = a.split(' ').filter(function(w){ return w.length > 1 && !/^\d+$/.test(w); }), k = W.filter(function(w){ return !/^(the|and|of|inc|llc|co|corp|company|store|supply|service|services|construction|memphis|tn|ms)$/.test(w); }); return k.length ? k : W; }
function costWhoSame(a, b){ if (!a || !b || a === b) return true; var A = costWords(a), B = costWords(b), x = A.length <= B.length ? A : B, y = (x === A ? b : a).replace(/ /g, ''); return x.length > 0 && x.every(function(w){ return y.indexOf(w) >= 0; }); }   /* every word of the shorter name is in the longer one */
function costBare(v){ return s(v).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/, ''); }
/* o: { expenses, register (the page's bank lines, __reg:true), invoices, gate(row), spend(row) = the page's "is this money we spent", gone(row, isBill) }
   → { rows: [{ e, pid, amt, on, bill, line }], waiting: [same] } — one entry per cost, on any job or none */
function costRows(o){
  var gate = o.gate || costGate, spend = o.spend || costSpend, gone = o.gone || function(){ return false; }, rows = [], waiting = [], bills = {}, list = [], ids = {}, has = {}, by = {}, regOf = {};
  var reg = arr(o.register).map(function(e){ return e.__reg ? e : Object.assign({}, e, { __reg: true, vendor: e.payee || e.vendor || '' }); });   /* the server's own copy of the bank lines */
  reg.forEach(function(e){ var k = costBare(e.srcInvId); if (k && !regOf[k] && !gone(e)) regOf[k] = e; });
  arr(o.invoices).forEach(function(b){ var id = s(b.id); if (!id || bills[id] || !COST_BILL.test(low(b.type)) || b.deleted === true || b.archived === true || gone(b, true)) return; bills[id] = b; list.push(b); });
  var lined = {}, byAmt = {};   /* a bill with a cost line that names it; the others by job and amount */
  arr(o.expenses).forEach(function(e){ var k = s(e.subInvId) || costBare(e.srcInvId); if (k) lined[k] = 1; });
  list.forEach(function(b){ if (lined[s(b.id)] || gate(b) === 'denied') return; var k = costPid(b) + '|' + money(costAmt(b)).toFixed(2); (byAmt[k] = byAmt[k] || []).push(b); });
  function billDays(b){ return [b.recvDate, b.date, b.billDate, b.invDate, b.paidDate].map(ymd).filter(Boolean); }
  function billNo(x){ return low(x.invNum || x.invoiceNum || x.invoiceNumber || (COST_BILL.test(low(x.type)) ? x.num : '')).replace(/[^a-z0-9]/g, ''); }
  function sameBill(e, pid, amt){ var l = pid && byAmt[pid + '|' + money(amt).toFixed(2)], who = costWho(e); if (!l || !who) return ''; var i = l.findIndex(function(b){ var w = costWho(b), n = billNo(e), m = billNo(b); return w && costWhoSame(w, who) && (n && m ? n === m : billDays(b).indexOf(costOn(e)) >= 0); }); return i < 0 ? '' : s(l.splice(i, 1)[0].id); }
  function add(e, pid, amt, b, line){ var r = { e: e, pid: pid, amt: money(amt), on: costOn(e), bill: b || null, line: !!line }; rows.push(r); var k = pid + '|' + r.amt.toFixed(2) + '|' + r.on; (by[k] = by[k] || []).push(r); return r; }
  function copyOf(e, pid, amt, bid){ return (by[pid + '|' + money(amt).toFixed(2) + '|' + costOn(e)] || []).some(function(r){ if (r.bill && bid) return false; if (!pid) return low(r.e.vendor || r.e.payee || r.e.desc) === low(e.vendor || e.payee || e.desc); if (e.__reg) return true; if (r.bill || bid) return false; return costWhoSame(costWho(r.e), costWho(e)); }); }
  arr(o.expenses).forEach(function(e){
    var id = s(e.id || e._id); if (id) { if (ids[id]) return; ids[id] = 1; } if (e.srcInvId) ids[costBare(e.srcInvId)] = 1; if (s(e.subInvId)) ids[s(e.subInvId)] = 1;
    if (e.deleted === true || e._deleted === true || gone(e)) return;
    var amt = costAmt(e), bid = s(e.subInvId) || (bills[costBare(e.srcInvId)] ? costBare(e.srcInvId) : ''), b = bills[bid], g = gate(e); if (!amt) return; if (!b && spend(e) && (bid = sameBill(e, costPid(e), amt))) b = bills[bid];
    if (g === 'pending' && !/^(payment|mpo|cardpayment|income)$/.test(low(e.type))) { if (b) has[bid] = (has[bid] || 0) + amt; waiting.push({ e: e, pid: costPid(e), amt: money(amt), on: costOn(e), bill: b || null, line: true }); return; }
    if (g !== 'ok' || !spend(e)) return;
    if (b) { var full = costAmt(b), got = has[bid] || 0; if (full > 0 && got > 0 && got + amt > full + 0.005) { amt = money(full - got); if (!(amt > 0)) return; } has[bid] = got + amt; }   /* two lines for one bill never make more than the bill */
    else if (copyOf(e, costPid(e), amt, bid)) return;
    add(e, costPid(e), amt, b, true);
  });
  var open = {};   /* what a bank line may be the payment of: { r, full, parts } by job */
  list.forEach(function(b){
    var id = s(b.id), amt = costAmt(b); if (has[id] || !amt) return; var g = low(b.status) === 'draft' ? 'pending' : gate(b), pid = costPid(b);
    if (g === 'pending') { waiting.push({ e: b, pid: pid, amt: money(amt), on: costOn(b), bill: b, line: false }); return; }
    if (g !== 'ok') return; has[id] = amt; add(b, pid, amt, b, false).reg = regOf[id] || null; });
  rows.forEach(function(r){ if (r.bill && r.pid) (open[r.pid] = open[r.pid] || []).push({ r: r, who: costWho(r.bill), full: r.amt, paid: invPaid(r.bill), day: ymd(r.bill.paidDate), parts: payRows(r.bill).map(function(p){ return money(payAmt(p)); }).filter(function(a){ return a > 0 && a < r.amt - 0.004; }) }); });
  function paysBill(e, pid, amt){   /* the sub's bill was paid with this bank line: all of it, one part payment of it, or every open bill of theirs together */
    var l = open[pid]; if (!l) return false; var who = costWho(e), on = costOn(e), a = money(amt), i, x, n, mine = [];
    function day(x){ var from = x.r.on; if (x.paid && on) { var d = new Date((x.day || on) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 10); d = d.toISOString().slice(0, 10); if (!from || d < from) from = d; } return !from || !on || on >= from; }   /* a bill typed in after it was paid */
    for (i = 0; i < l.length; i++) { x = l[i]; if (!costWhoSame(x.who, who)) continue; if (x.full === a && day(x)) { l.splice(i, 1); return true; } if (who && x.full > 0) mine.push(x); }
    for (i = 0; i < l.length; i++) { x = l[i]; if (!who || !costWhoSame(x.who, who)) continue; n = x.parts.indexOf(a); if (n >= 0) { x.parts.splice(n, 1); x.full = 0; return true; } }
    if (mine.length > 1 && mine.every(day) && money(mine.reduce(function(t, x){ return t + x.full; }, 0)) === a) { open[pid] = l.filter(function(x){ return mine.indexOf(x) < 0; }); return true; }
    return false;
  }
  reg.forEach(function(e){
    var id = s(e.id || e._id); if (id) { if (ids[id]) return; ids[id] = 1; }
    var src = costBare(e.srcInvId); if ((src && (ids[src] || has[src] || bills[src])) || gone(e)) return;
    var amt = costAmt(e); if (!amt || gate(e) !== 'ok' || !spend(e)) return;
    if (amt < 0 && !/refund|credit|return|rebate/i.test(s(e.category) + ' ' + s(e.desc))) amt = -amt;
    var pid = costPid(e); if (copyOf(e, pid, amt, '')) return;
    if (pid && paysBill(e, pid, amt)) return;
    add(e, pid, amt, null, true); });
  return { rows: rows, waiting: waiting };
}
/* what of one cost is paid already: a bill by its own payments, everything else when it was bought */
function costPaid(r){ if (!r.bill) return r.amt; if (invPaid(r.bill)) return r.amt; var full = costAmt(r.bill), got = invGot(r.bill); return full > 0 ? money(Math.max(0, Math.min(r.amt, r.amt * got / full))) : 0; }
/* → { jobId: { total, paid, open, waiting, n } } */
function costJobs(c){
  var m = Object.create(null); function j(pid){ return m[pid] || (m[pid] = { total: 0, paid: 0, open: 0, waiting: 0, n: 0 }); }
  c.rows.forEach(function(r){ if (!r.pid) return; var x = j(r.pid); x.total += r.amt; x.paid += costPaid(r); x.n++; });
  c.waiting.forEach(function(r){ if (r.pid) j(r.pid).waiting += r.amt; });
  Object.keys(m).forEach(function(k){ var x = m[k]; x.total = money(x.total); x.paid = money(x.paid); x.open = money(x.total - x.paid); x.waiting = money(x.waiting); });
  return m;
}
var cost = { rows: costRows, jobs: costJobs, paid: costPaid, amount: costAmt, on: costOn, gate: costGate };
