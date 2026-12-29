/* acctboard.js — patch ACCTBOARD: 🏢 Running accounts, one spot for apartment complexes and other repeat customers with many small jobs.
   Owner 12/23: "for the apartment complex and running accounts we need to be able to enter basic jobs … they are all separate invoices,
   projects etc with separate progress and sometimes they get paid multiple small jobs with a couple invoices … have a spot where i can enter
   the project small scope price etc and we keep up with our invoices".
   The data and the rules are patch ACCTJOB's (window._gcAcctJob: job.workOrders, invoice.woId / woIds); one check for several invoices is
   patch LUMPSUM's (window._gcLumpSum.save). This is the page: a line to type a small job (it stays open for the next one), each one's
   progress and price, tick several → one invoice or one each, and 💰 They paid. Nothing here is sent to a customer.
   Who: admins, the office and PMs (a PM: only their own accounts). Recording a payment: admins and the office. No cloud timers. */
(function(){
'use strict';
var W = window, D = document; if (W._gcAcctBoard) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1].slice(2) : ''; }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function A(){ return W._gcAcctJob; }
function AJ(){ return A().AJ; }
function L(){ return W._gcLumpSum; }
function canSee(){ try { return !!A() && !!(W._gcMaintCanSee && W._gcMaintCanSee()) && (A().me().priv || isPM()); } catch (e) { return false; } }
/* prices are on this page: a PM yes, an assistant PM or a super no (by role) */
function isPM(){ try { return /^(project manager|insurance)$/i.test(s(W._gcRP && W._gcRP.role && W._gcRP.role())); /* patch CLAIMWAY */ } catch (e) { return false; } }
function canPay(){ try { return !!(L() && L().canUse()); } catch (e) { return false; } }
var S = { el: null, pid: '', q: '', show: 'open', tick: {}, pay: null, adding: false, msg: null, sig: '' };

/* ── the facts ── */
function accounts(){ return arr(A().projects()).map(function(p){ return A().proj(p.id) || p; }).filter(function(p){ return AJ().isAcct(p) && !AJ().gone(p) && A().can(p); }); }
function invs(p){ return arr(A().invList()).filter(function(i){ return AJ().isClientInv(i) && s(i.pid || i.projectId || i.jobId) === s(p.id); }).sort(function(a, b){ return s(b.date || b.created) < s(a.date || a.created) ? -1 : 1; }); }
function isDraft(i){ return low(i.status) === 'draft' && !AJ().invPaid(i); }
function facts(p){
  var I = invs(p), J = AJ().list(p).map(function(w){ return { w: w, st: AJ().statusOf(p, w, I), iv: AJ().invsOf(p, w, I) }; }), f = { I: I, J: J, open: 0, ready: 0, readyAmt: 0, owed: 0, owedN: 0, drafts: 0, paid: 0 };
  J.forEach(function(x){ if (/^(new|scheduled|in_progress)$/.test(x.st)) f.open++; if (x.st === 'done') { f.ready++; f.readyAmt += num(x.w.price); } });
  I.forEach(function(i){ var o = AJ().owedOf(i); if (isDraft(i)) f.drafts++; else if (o > 0) { f.owed += o; f.owedN++; } f.paid += AJ().invPaid(i) ? AJ().invAmt(i) : AJ().gotOf(i); });
  return f;
}
function invName(i){ return s(i.invNum || i.num || i.number) ? '#' + s(i.invNum || i.num || i.number) : 'no number yet'; }

/* ── drawing ── */
function css(){
  if (D.getElementById('gc-ab-css')) return; var c = D.createElement('style'); c.id = 'gc-ab-css';
  c.textContent = '.gcab{padding:16px;max-width:1180px;margin:0 auto;font:15px Inter,Arial,sans-serif;color:#0f172a;box-sizing:border-box}.gcab *{box-sizing:border-box}.gcab h1{font-size:22px;margin:0}.gcab h2{font-size:17px;margin:22px 0 8px}' +
    '.gcab .top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}.gcab .sp{flex:1}.gcab .mut{color:#64748b;font-size:13px}' +
    '.gcab button{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font:700 14px Inter,Arial,sans-serif;cursor:pointer}.gcab button.go{background:#0f766e;border-color:#0f766e;color:#fff}.gcab button.on{background:#ccfbf1;border-color:#0f766e;color:#134e4a}.gcab button.ln{border:0;background:none;padding:0 6px;text-decoration:underline;font-weight:600}' +
    '.gcab input,.gcab select{min-height:44px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font:16px Inter,Arial,sans-serif;background:#fff;color:#0f172a;width:100%;min-width:0}.gcab input[type=checkbox]{width:22px;height:22px;min-height:0;accent-color:#0f766e;flex:none}' +
    '.gcab .tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}.gcab .tile{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;background:#fff}.gcab .tile b{display:block;font-size:20px}' +
    '.gcab .card{border:1px solid #e2e8f0;border-radius:14px;background:#fff;padding:12px 14px;margin:0 0 10px}.gcab .acct{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;width:100%;text-align:left;height:auto;padding:12px 14px}.gcab .acct b{font-size:16px}' +
    '.gcab .add{display:grid;grid-template-columns:110px minmax(0,1fr) 110px 120px 130px 160px auto;gap:8px;align-items:end}.gcab label{font-size:12.5px;font-weight:700;color:#475569;display:block}.gcab label input,.gcab label select{margin-top:3px}' +
    '.gcab .jr{display:grid;grid-template-columns:26px minmax(0,1fr) 120px 150px minmax(110px,auto);gap:10px;align-items:center;padding:10px 0;border-top:1px solid #eef2f7}.gcab .jr:first-of-type{border-top:0}.gcab .jr .t{font-weight:700}.gcab .chip{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;background:#e2e8f0}' +
    '.gcab .chip.paid{background:#bbf7d0;color:#14532d}.gcab .chip.invoiced{background:#ffedd5;color:#9a3412}.gcab .chip.draft{background:#fef3c7;color:#92400e}.gcab .bar{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f0fdfa;border:1px solid #0f766e;border-radius:12px;padding:10px 12px;margin-top:10px;z-index:2}' +
    '.gcab .ok{color:#166534;font-weight:700}.gcab .bad{color:#b91c1c;font-weight:700}.gcab .ir{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:10px 0;border-top:1px solid #eef2f7}.gcab .ir:first-of-type{border-top:0}.gcab .grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}' +
    '@media(min-width:761px){.gcab .add .gc-yb-h{height:0;margin:0!important}.gcab .card[data-ab-add]:has(.gc-yb-h){padding-bottom:28px}}' +
    '@media(max-width:760px){.gcab{padding:12px 12px 110px}.gcab .tiles,.gcab .grid4{grid-template-columns:1fr 1fr}.gcab .add{grid-template-columns:1fr 1fr}.gcab .add .w{grid-column:1/-1}.gcab .add button{grid-column:1/-1}.gcab .jr{grid-template-columns:26px 1fr 1fr}.gcab .jr .d{grid-column:2/-1}.gcab .jr .p{grid-column:2}.gcab .jr .i{grid-column:2/-1}}';
  (D.head || D.documentElement).appendChild(c);
}
function msg(){ return '<div role="status" data-ab-msg class="' + (S.msg ? (S.msg[0] ? 'ok' : 'bad') : '') + '"' + (S.msg ? ' style="margin:8px 0"' : '') + '>' + esc(S.msg ? S.msg[1] : '') + '</div>'; }
function tile(n, l){ return '<div class="tile"><b>' + n + '</b><span class="mut">' + l + '</span></div>'; }
function listHtml(){
  var q = low(S.q), all = accounts().map(function(p){ return { p: p, f: facts(p) }; }).filter(function(x){ return !q || low([x.p.name, x.p.client, x.p.address, x.p.autoPO].join(' ')).indexOf(q) >= 0; })
    .sort(function(a, b){ return (b.f.owed - a.f.owed) || (b.f.open + b.f.ready - a.f.open - a.f.ready) || (low(a.p.name) < low(b.p.name) ? -1 : 1); });
  return '<div class="top"><h1>🏢 Running accounts</h1><span class="sp"></span><button type="button" class="go" data-ab="newacct">＋ New account</button></div><div class="mut" style="margin:-6px 0 10px">Apartment complexes and repeat customers with many small jobs.</div>' + msg() + (S.adding ? newHtml() : '') +
    '<input data-ab-q aria-label="Search accounts" placeholder="Search accounts" value="' + esc(S.q) + '" style="max-width:420px;margin-bottom:12px">' +
    (all.length ? all.map(function(x){ return '<button type="button" class="card acct" data-ab="acct" data-id="' + esc(x.p.id) + '"><b>' + esc(x.p.name || x.p.client) + '</b><span class="sp"></span><span>' + x.f.open + ' open</span><span>' + x.f.ready + ' done, not invoiced</span><span' + (x.f.owed > 0 ? ' class="bad"' : '') + '>owes ' + usd(x.f.owed) + '</span></button>'; }).join('') : '<div class="card mut">' + (q ? 'No account matches.' : 'No accounts yet. Press ＋ New account.') + '</div>');
}
function jobsFor(){ return arr(A().projects()).filter(function(p){ return !AJ().isAcct(p) && !AJ().gone(p) && A().can(p); }); }
function newHtml(){
  var J = jobsFor().map(function(p){ return '<option value="' + esc(s(p.name || p.client) + (s(p.autoPO) ? ' · ' + s(p.autoPO) : '')) + '">'; }).join('');
  return '<div class="card" data-ab-new><b>New account</b><div class="grid4"><label>Name<input data-n="name" list="gc-ab-jobs" autocomplete="off" placeholder="the complex or customer"><datalist id="gc-ab-jobs">' + J + '</datalist></label><label>Address<input data-n="address"></label><label>Contact<input data-n="contact"></label><label>Phone<input data-n="phone" type="tel"></label></div>' +
    '<div class="mut" style="margin-bottom:8px">Already a job here? Pick it from the list in Name. It keeps everything it has.</div><button type="button" class="go" data-ab="savenew">Save account</button> <button type="button" data-ab="newacct">Cancel</button></div>';
}
var SHOW = [['open', 'Not finished'], ['done', 'Done, not invoiced'], ['invoiced', 'Invoiced'], ['paid', 'Paid'], ['all', 'All']];
function inShow(st, k){ return k === 'all' || (k === 'open' ? /^(new|scheduled|in_progress)$/.test(st) : st === k); }
function jobRow(p, x){
  var w = x.w, inv = x.iv.length, free = !inv;
  return '<div class="jr" data-ab-wo="' + esc(w.id) + '">' + (free ? '<input type="checkbox" data-ab-tick="' + esc(w.id) + '" aria-label="Tick ' + esc(w.title) + '"' + (S.tick[w.id] ? ' checked' : '') + '>' : '<span></span>') +
    '<div class="d"><div class="t">' + (s(w.unit) ? esc(w.unit) + ': ' : '') + esc(w.title) + '</div><div class="mut">' + esc([s(w.id), s(w.custPo) ? 'their PO ' + s(w.custPo) : '', w.requestedAt ? 'asked ' + day(w.requestedAt) : '', w.doneAt ? 'done ' + day(w.doneAt) : ''].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div class="p">' + (free ? '<input data-ab-price="' + esc(w.id) + '" inputmode="decimal" aria-label="Price" placeholder="Price $" value="' + esc(w.price) + '">' : '<b>' + usd(x.iv.reduce(function(a, i){ return a + AJ().partOf(i, w); }, 0)) + '</b>') + '</div>' +
    '<div class="s">' + (free ? '<select data-ab-st="' + esc(w.id) + '" aria-label="Progress">' + AJ().STEPS.map(function(k){ return '<option value="' + k + '"' + (x.st === k ? ' selected' : '') + '>' + AJ().LABEL[k] + '</option>'; }).join('') + '</select>' : '<span class="chip ' + x.st + '">' + AJ().LABEL[x.st] + '</span>') + '</div>' +
    '<div class="i mut">' + x.iv.map(function(i){ return 'Invoice ' + esc(invName(i)) + (isDraft(i) ? ', not sent' : ''); }).join('<br>') + '</div></div>';
}
function invRow(p, i){
  var o = AJ().owedOf(i), pd = AJ().invPaid(i), ids = i.woIds ? i.woIds : s(i.woId) ? [s(i.woId)] : [], got = AJ().gotOf(i), st = pd ? ['paid', 'Paid' + (day(i.paidDate) ? ' ' + day(i.paidDate) : '')] : isDraft(i) ? ['draft', 'Not sent yet'] : got > 0 ? ['invoiced', 'Part paid, owes ' + usd(o)] : ['invoiced', 'Owes ' + usd(o)];
  var chk = arr(i.payments).map(function(x){ return s(x.checkNo) ? 'check ' + s(x.checkNo) : ''; }).concat([s(i.checkNo) ? 'check ' + s(i.checkNo) : '']).filter(function(v, k, a){ return v && a.indexOf(v) === k; }).join(', ');
  return '<div class="ir" data-ab-inv="' + esc(i.id) + '">' + (S.pay && !pd ? '<input type="checkbox" data-ab-ptick="' + esc(i.id) + '" aria-label="This payment covers invoice ' + esc(invName(i)) + '"' + (S.pay.t[i.id] ? ' checked' : '') + '>' : '') +
    '<b>' + esc(invName(i)) + '</b><span>' + day(i.date || i.created) + '</span><span class="mut">' + esc(ids.length ? ids.map(function(id){ var w = AJ().get(p, id); return w ? (s(w.unit) ? s(w.unit) + ' ' : '') + s(w.title) : id; }).join(', ') : s(i.desc || i.drawType)) + '</span><span class="sp"></span><b>' + usd(AJ().invAmt(i)) + '</b><span class="chip ' + st[0] + '">' + st[1] + '</span>' + (chk ? '<span class="mut">' + esc(chk) + '</span>' : '') +
    '<button type="button" class="ln" data-ab="view" data-id="' + esc(i.id) + '">Open</button></div>';
}
function payHtml(){
  var P = S.pay; if (!P) return '';
  return '<div class="card" data-ab-pay style="border-color:#0f766e"><b>💰 They paid</b><div class="mut">Tick every invoice this payment covers, below. One check can cover several.</div><div class="grid4"><label>Amount $<input data-p="amount" inputmode="decimal" value="' + esc(P.amount) + '"></label><label>Check or reference #<input data-p="checkNo" value="' + esc(P.checkNo) + '"></label><label>Date<input data-p="date" type="date" value="' + esc(P.date) + '"></label>' +
    '<label>How<select data-p="method">' + [['check', 'Check'], ['ach', 'Bank transfer'], ['card', 'Card'], ['cash', 'Cash']].map(function(m){ return '<option value="' + m[0] + '"' + (P.method === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></label></div><button type="button" class="go" data-ab="paysave">Save payment</button> <button type="button" data-ab="pay">Cancel</button></div>';
}
function acctHtml(p){
  var f = facts(p), T = Object.keys(S.tick).filter(function(k){ return S.tick[k] && f.J.some(function(x){ return s(x.w.id) === k && !x.iv.length; }); }), sum = T.reduce(function(a, k){ return a + num((AJ().get(p, k) || {}).price); }, 0);
  var rows = f.J.filter(function(x){ return inShow(x.st, S.show); }).sort(function(a, b){ return num(s(b.w.id).slice(3)) - num(s(a.w.id).slice(3)); });
  return '<div class="top"><button type="button" data-ab="back">‹ All accounts</button><h1>' + esc(p.name || p.client) + '</h1><span class="sp"></span><button type="button" data-ab="job">Job page: photos, files, portal</button></div>' +
    '<div class="tiles">' + tile(f.open, 'small jobs open') + tile(f.ready + (f.readyAmt ? ' · ' + usd(f.readyAmt) : ''), 'done, not invoiced') + tile(usd(f.owed), 'they owe us, ' + f.owedN + ' invoice' + (f.owedN === 1 ? '' : 's')) + tile(usd(f.paid), 'paid so far') + '</div>' +
    '<div class="card" data-ab-add><div class="add"><label>Unit<input data-a="unit" autocomplete="off" placeholder="4B"></label><label class="w">What is the job<input data-a="title" autocomplete="off" placeholder="Replace kitchen faucet"></label><label>Price $<input data-a="price" inputmode="decimal" autocomplete="off"></label><label>Their PO #<input data-a="custPo" autocomplete="off"></label><label>Status<select data-a="status">' + AJ().STEPS.map(function(k){ return '<option value="' + k + '"' + (S.st === k ? ' selected' : '') + '>' + AJ().LABEL[k] + '</option>'; }).join('') + '</select></label><label>Day<input data-a="day" type="date" value="' + today() + '" max="' + today() + '"></label><button type="button" class="go" data-ab="add">＋ Add</button></div></div>' + msg() +
    '<h2>Small jobs</h2><div class="top" style="gap:6px">' + SHOW.map(function(k){ var n = f.J.filter(function(x){ return inShow(x.st, k[0]); }).length; return '<button type="button" class="' + (S.show === k[0] ? 'on' : '') + '" data-ab="show" data-k="' + k[0] + '" aria-pressed="' + (S.show === k[0]) + '">' + k[1] + ' ' + n + '</button>'; }).join('') + '</div>' +
    '<div class="card">' + (rows.length ? rows.map(function(x){ return jobRow(p, x); }).join('') : '<span class="mut">Nothing here.</span>') + '</div>' +
    (T.length ? '<div class="bar" data-ab-bar><b>' + T.length + ' ticked · ' + usd(sum) + '</b><span class="sp"></span><label>Invoice date<input data-ab-day type="date" value="' + esc(S.day || AJ().invDay(T.map(function(k){ return AJ().get(p, k); }), today())) + '" max="' + today() + '"></label><button type="button" class="go" data-ab="one">' + (T.length > 1 ? 'One invoice for all ' + T.length : 'Make the invoice') + '</button>' + (T.length > 1 ? '<button type="button" data-ab="each">An invoice for each</button>' : '') + '</div>' : '') +
    '<div class="top" style="margin:22px 0 8px"><h2 style="margin:0">Invoices and payments</h2><span class="sp"></span>' + (canPay() && !S.pay && f.I.some(function(i){ return !AJ().invPaid(i); }) ? '<button type="button" class="go" data-ab="pay">💰 They paid</button>' : '') + '</div>' + payHtml() +
    '<div class="card">' + (f.I.length ? f.I.map(function(i){ return invRow(p, i); }).join('') : '<span class="mut">No invoices yet. Tick small jobs above to make one.</span>') + '</div>';
}
function sig(){ try { return JSON.stringify(accounts().map(function(p){ return [p.id, p.name, p.workOrders, invs(p).map(function(i){ return [i.id, i.status, i.amt, i.invNum, i.paidDate, i.openBalance, i.woId, i.woIds]; })]; })); } catch (e) { return ''; } }
function paint(){
  var el = S.el; if (!el) return; css();
  if (!canSee()) { el.innerHTML = '<div class="gcab"><div class="card">This page is for the office, admins and PMs.</div></div>'; return; }
  var p = S.pid ? A().proj(S.pid) : null; if (S.pid && (!p || !A().can(p))) { S.pid = ''; p = null; }
  /* what a person is typing stays */
  var keep = {}; [].forEach.call(el.querySelectorAll('[data-a],[data-n]'), function(x){ if (x.value) keep[(x.hasAttribute('data-a') ? 'a' : 'n') + (x.getAttribute('data-a') || x.getAttribute('data-n'))] = x.value; });
  S.sig = sig(); el.innerHTML = '<div class="gcab">' + (p ? acctHtml(p) : listHtml()) + '</div>';
  if (!S.clear) [].forEach.call(el.querySelectorAll('[data-a],[data-n]'), function(x){ var v = keep[(x.hasAttribute('data-a') ? 'a' : 'n') + (x.getAttribute('data-a') || x.getAttribute('data-n'))]; if (v != null) x.value = v; });
  S.clear = false; try { if (W._gcYB) W._gcYB.scan(); } catch (e) {}   /* patch YEARACCT: the last day used, "Counts in 2026" */
}
function say(ok, t){ S.msg = [ok, t]; paint(); }

/* ── what the buttons do ── */
function addJobRow(){
  var g = function(k){ var x = S.el.querySelector('[data-a="' + k + '"]'); return x ? x.value.trim() : ''; };
  if (!g('title')) { say(false, 'Type what the job is.'); return focus('title'); }
  if (g('price') && !(num(g('price')) > 0)) { say(false, 'The price should be a number.'); return focus('price'); }
  S.st = g('status'); var dy = g('day') || today();
  var u = g('unit'), r = A().add(S.pid, { title: g('title'), unit: /^[a-z]?\d+[a-z]?$/i.test(u) ? 'Unit ' + u : u, price: g('price'), custPo: g('custPo'), status: S.st, requestedAt: dy, doneAt: S.st === 'done' ? dy : '' }); if (!r.ok) return say(false, r.error);
  S.clear = true; S.show = S.show === 'all' ? 'all' : S.st === 'done' ? 'done' : 'open'; say(true, '✓ ' + r.id + ' added. Type the next one.'); focus('unit');
}
function focus(k){ var x = S.el.querySelector('[data-a="' + k + '"]'); if (x) x.focus(); }
function ticked(){ var p = A().proj(S.pid), I = invs(p); return Object.keys(S.tick).filter(function(k){ var w = AJ().get(p, k); return S.tick[k] && w && !AJ().invsOf(p, w, I).length; }).sort(function(a, b){ return num(a.slice(3)) - num(b.slice(3)); }); }
function makeInv(each){
  var T = ticked(), p = A().proj(S.pid), no = T.map(function(k){ return AJ().get(p, k); }).filter(function(w){ return !(num(w.price) > 0); })[0];
  if (no) return say(false, 'Type a price for ' + (s(no.unit) ? s(no.unit) + ': ' : '') + s(no.title) + ' first.');
  var n = 0, tot = 0, bad = '';
  (each ? T.map(function(k){ return [k]; }) : [T]).forEach(function(ids){ var r = A().invoiceMany(S.pid, ids, S.day); if (r.ok) { n++; tot += AJ().invAmt(r.invoice); } else bad = r.error; });
  if (n) { S.tick = {}; S.day = ''; S.show = 'invoiced'; }
  say(!bad, bad || '✓ ' + (n === 1 ? 'Invoice' : n + ' invoices') + ' made, ' + usd(tot) + '. Nothing was sent. Check it, then send it from Invoices.');
}
function openAmt(){ var a = 0, p = A().proj(S.pid); invs(p).forEach(function(i){ if (S.pay.t[i.id]) a += AJ().owedOf(i); }); return Math.round(a * 100) / 100; }
function savePay(){
  var P = S.pay, p = A().proj(S.pid), pick = invs(p).filter(function(i){ return P.t[i.id] && AJ().owedOf(i) > 0; }), amt = num(P.amount);
  if (!pick.length) return say(false, 'Tick the invoices this payment covers.');
  if (!(amt > 0)) return say(false, 'Type the amount they paid.');
  if (amt > openAmt() + 0.004) return say(false, usd(amt) + ' is more than the ticked invoices (' + usd(openAmt()) + '). Tick the others it covers, or fix the amount.');
  var dr = pick.filter(isDraft).map(function(i){ return i.id; }); if (dr.length) A().markSent(dr);
  var left = Math.round(amt * 100), lines = pick.slice().reverse().map(function(i){ var o = Math.round(AJ().owedOf(i) * 100), a = Math.min(o, left); left -= a; return { invId: i.id, amount: a / 100 }; }).filter(function(l){ return l.amount > 0; });
  var r = L().save({ side: 'receive', party: s(p.client || p.name), amount: amt, date: P.date || today(), method: P.method, checkNo: P.method === 'check' ? P.checkNo : '', ref: P.method === 'check' ? '' : P.checkNo, lines: lines });
  if (!r.ok) return say(false, r.error);
  S.pay = null; say(true, '✓ ' + usd(amt) + ' saved on ' + lines.length + ' invoice' + (lines.length === 1 ? '' : 's') + '.'); setTimeout(paint, 700);
}
function saveNew(){
  var g = function(k){ var x = S.el.querySelector('[data-n="' + k + '"]'); return x ? x.value.trim() : ''; }, n = g('name'); if (!n) return say(false, 'Type the name.');
  var hit = accounts().filter(function(p){ return low(p.name) === low(n); })[0]; if (hit) { S.adding = false; S.pid = s(hit.id); return say(true, 'It is already an account. Here it is.'); }
  var J = jobsFor().filter(function(p){ return low(s(p.name || p.client) + (s(p.autoPO) ? ' · ' + s(p.autoPO) : '')) === low(n) || low(p.name) === low(n); });
  if (J.length) { var r = A().setAcct(J[0].id, true); if (!r.ok) return say(false, r.error); S.pid = s(J[0].id); }
  else {
    var at = new Date().toISOString(), m = A().me(), j = { id: 'PRJ' + Date.now().toString(36).toUpperCase() + 'AC', name: n.slice(0, 120), client: n.slice(0, 120), contactName: g('contact'), clientPhone: g('phone'), address: g('address'), type: 'Commercial', status: 'active', stage: 'Active', contract: 0, pct: 0, pm: m.priv ? '' : m.name,
      acctJob: true, acctSince: at, acctBy: m.name, workOrders: [], created: at.slice(0, 10), createdAt: at, updatedAt: at, createdBy: m.name, createdFrom: 'Running accounts', source: 'running account' };
    if (!A().addJob(j)) return say(false, 'The jobs list is not ready yet. Try again in a moment.'); S.pid = j.id;
  }
  S.adding = false; S.clear = true; say(true, '✓ Account saved. Type its first small job.');
}
function onClick(e){
  var b = e.target.closest && e.target.closest('[data-ab]'); if (!b || !S.el.contains(b)) return; var a = b.getAttribute('data-ab'); S.msg = null;
  if (a === 'acct') { S.pid = b.getAttribute('data-id'); S.tick = {}; S.day = ''; S.pay = null; S.show = 'open'; S.clear = true; paint(); try { S.el.scrollIntoView(); } catch (x) {} }
  else if (a === 'back') { S.pid = ''; S.pay = null; S.clear = true; paint(); }
  else if (a === 'newacct') { S.adding = !S.adding; S.clear = true; paint(); }
  else if (a === 'savenew') saveNew(); else if (a === 'add') addJobRow(); else if (a === 'one') makeInv(false); else if (a === 'each') makeInv(true);
  else if (a === 'show') { S.show = b.getAttribute('data-k'); paint(); }
  else if (a === 'job') A().openJob(S.pid);
  else if (a === 'view') { if (W._gcViewInvoicePDF) W._gcViewInvoicePDF(b.getAttribute('data-id'), S.pid); }
  else if (a === 'pay') { S.pay = S.pay ? null : { t: {}, amount: '', typed: false, checkNo: '', date: today(), method: 'check' }; paint(); }
  else if (a === 'paysave') savePay();
}
function onChange(e){
  var t = e.target, k; if (!t.getAttribute) return;
  if (t.hasAttribute('data-ab-day')) { S.day = t.value; return; }
  if ((k = t.getAttribute('data-ab-tick'))) { S.tick[k] = t.checked; paint(); }
  else if ((k = t.getAttribute('data-ab-ptick'))) { S.pay.t[k] = t.checked; if (!S.pay.typed) S.pay.amount = openAmt() || ''; paint(); }
  else if ((k = t.getAttribute('data-ab-st'))) { var r = A().setStatus(S.pid, k, t.value); say(r.ok, r.ok ? '✓ ' + k + ' is ' + AJ().LABEL[t.value].toLowerCase() + '.' : r.error); }
  else if ((k = t.getAttribute('data-ab-price'))) { if (t.value.trim() && !(num(t.value) > 0)) return say(false, 'The price should be a number.'); var r2 = A().edit(S.pid, k, { price: t.value }), nx = e.relatedTarget; S.msg = [r2.ok, r2.ok ? '✓ Price saved.' : r2.error]; setTimeout(function(){ var f = D.activeElement; if (f && S.el.contains(f) && /^(INPUT|SELECT)$/.test(f.tagName)) { var m = S.el.querySelector('[data-ab-msg]'); if (m) { m.className = r2.ok ? 'ok' : 'bad'; m.textContent = S.msg[1]; } } else paint(); }, 0); }
}
function onInput(e){
  var t = e.target, k; if (t.hasAttribute('data-ab-q')) { S.q = t.value; var at = t.selectionStart; paint(); var n = S.el.querySelector('[data-ab-q]'); n.focus(); try { n.setSelectionRange(at, at); } catch (x) {} }
  else if ((k = t.getAttribute('data-p')) && S.pay) { S.pay[k] = t.value; if (k === 'amount') S.pay.typed = !!t.value; }
}
function onKey(e){ if (e.key !== 'Enter') return; if (e.target.closest('[data-ab-add]') && e.target.tagName === 'INPUT') { e.preventDefault(); addJobRow(); } else if (e.target.hasAttribute('data-ab-price')) e.target.blur(); }
/* someone else's change arrived (the page's own lists): redraw, never under typing */
function fresh(){ if (!S.el || !S.el.isConnected || D.hidden) return; var f = D.activeElement; if (f && S.el.contains(f) && /^(INPUT|SELECT)$/.test(f.tagName)) return; if (sig() !== S.sig) paint(); }
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, fresh, 3000);

W._gcAcctCanSee = canSee;
W._gcAcctBoard = {
  mount: function(el){ if (!el || (S.el === el && el.firstChild)) return; S.el = el; el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput); el.addEventListener('keydown', onKey); paint(); },
  open: function(pid){ S.pid = s(pid); S.show = 'open'; S.tick = {}; S.pay = null; if (W._setView) W._setView('accts'); paint(); }, state: function(){ return S; }, facts: facts, paint: paint
};
})();
