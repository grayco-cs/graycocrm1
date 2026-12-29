/* acctboard.js — patch ACCTBOARD: 🏢 Running accounts, one spot for apartment complexes and other repeat customers with many small jobs.
   Owner 12/23: "for the apartment complex and running accounts we need to be able to enter basic jobs … they are all separate invoices,
   projects etc with separate progress and sometimes they get paid multiple small jobs with a couple invoices … have a spot where i can enter
   the project small scope price etc and we keep up with our invoices".
   The data and the rules are patch ACCTJOB's (window._gcAcctJob: job.workOrders, invoice.woId / woIds); one check for several invoices is
   patch LUMPSUM's (window._gcLumpSum.save). This is the page: a line to type a small job (it stays open for the next one), each one's
   progress and price, tick several → one invoice or one each, and 💰 They paid. Nothing here is sent to a customer.
   Who: admins, the office and PMs (a PM: only their own accounts). Recording a payment: admins and the office. No cloud timers.
   patch ACCTSEC (owner 12/28: "It doesn't need its own section in projects", "it can be mixed in with projects and always most recent is up top"):
   an account is one ordinary row of the Projects list and one card of the phone's Jobs list; row() / mix() / phone() below. A press opens this page.
   Its open small jobs are rows only in a PM's own list, when that PM asks for it. Opened with no account named (an old link, the tab search, a
   saved page) this page goes on to Projects → Active.
   patch ACCTNOW (owner 12/28: "I need to enter some jobs … We have a lot of data entry to still put in"): a small job has its own address and dates, so one
   done and paid months ago is typed in as it was, one after the other; its line opens to fix it and to put costs on it; the customer's big projects
   that a person put on the account are listed under Projects. */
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
function canSee(){ try { return !!A() && !!(W._gcMaintCanSee && W._gcMaintCanSee()) && (A().me().priv || isPM()) && !noPrices(); } catch (e) { return false; } }
/* who sees no prices anywhere in the CRM sees nothing here either: an assistant PM works the PM's screens (patch RP calls him a PM), a super, field people */
function noPrices(){ var m = W._gcSeesMoney; if (!m) return false; return m.no() || (!A().me().priv && /assistant|^apm$|super|field|labor/i.test(s(m.role()))); }
/* prices are on this page: a PM yes, an assistant PM or a super no (by role) */
function isPM(){ try { return /^(project manager|insurance)$/i.test(s(W._gcRP && W._gcRP.role && W._gcRP.role())); /* patch CLAIMWAY */ } catch (e) { return false; } }
function canPay(){ try { return !!(L() && L().canUse()); } catch (e) { return false; } }
var S = { el: null, pid: '', show: 'open', tick: {}, pay: null, adding: false, msg: null, sig: '', costs: [], st: 'new', more: {}, openWo: '', invDate: '' };

/* ── the facts ── */
function accounts(){ return arr(A().projects()).map(function(p){ return A().proj(p.id) || p; }).filter(function(p){ return AJ().isAcct(p) && !AJ().gone(p) && A().can(p); }); }
function invs(p){ return arr(A().invList()).filter(function(i){ return AJ().isClientInv(i) && s(i.pid || i.projectId || i.jobId) === s(p.id); }).sort(function(a, b){ return s(b.date || b.created) < s(a.date || a.created) ? -1 : 1; }); }
function isDraft(i){ return low(i.status) === 'draft' && !AJ().invPaid(i); }
function facts(p, m){   /* m: every invoice by job, read once for a whole list */
  var I = m ? m[s(p.id)] || [] : invs(p), J = AJ().list(p).map(function(w){ return { w: w, st: AJ().statusOf(p, w, I), iv: AJ().invsOf(p, w, I) }; }), f = { I: I, J: J, open: 0, ready: 0, readyAmt: 0, owed: 0, owedN: 0, drafts: 0, paid: 0, billed: 0 };
  J.forEach(function(x){ if (/^(new|scheduled|in_progress)$/.test(x.st)) f.open++; if (x.st === 'done') { f.ready++; f.readyAmt += num(x.w.price); } });
  I.forEach(function(i){ var o = AJ().owedOf(i); if (isDraft(i)) f.drafts++; else { f.billed += AJ().invAmt(i); if (o > 0) { f.owed += o; f.owedN++; } } f.paid += AJ().invPaid(i) ? AJ().invAmt(i) : AJ().gotOf(i); });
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
    '.gcab .add{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:8px;align-items:end}.gcab .add>*{grid-column:span 3}.gcab .add .w2{grid-column:span 2}.gcab .add .w4{grid-column:span 4}.gcab .add .w6{grid-column:span 6}.gcab .add .w12{grid-column:1/-1}' +
    '.gcab .add [data-when]{display:none}.gcab .add[data-is=scheduled] [data-when~=scheduled],.gcab .add[data-is=done] [data-when~=done],.gcab .add[data-is=invoiced] [data-when~=invoiced],.gcab .add[data-is=paid] [data-when~=paid]{display:block}.gcab textarea{width:100%;min-height:64px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font:16px Inter,Arial,sans-serif;color:#0f172a;margin-top:3px;resize:vertical}' +
    '.gcab summary{cursor:pointer;color:#0f766e;font-weight:600;font-size:14px;min-height:32px;display:inline-flex;align-items:center;text-decoration:underline}.gcab .jt{all:unset;cursor:pointer;font-weight:700;overflow-wrap:anywhere}.gcab .jt:hover{text-decoration:underline}.gcab .jt:focus-visible{outline:2px solid #0f766e}.gcab .det{grid-column:1/-1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px}.gcab .ck{display:flex;gap:8px;align-items:center;font-weight:400;font-size:14px;color:#0f172a;min-height:40px}.gcab label{font-size:12.5px;font-weight:700;color:#475569;display:block}.gcab label input,.gcab label select{margin-top:3px}' +
    '.gcab .jr{display:grid;grid-template-columns:26px minmax(0,1fr) 120px 150px 150px;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #eef2f7}.gcab .jr:first-of-type{border-top:0}.gcab .jr.hi{background:#f0fdfa;box-shadow:-4px 0 0 #0f766e}.gcab .jr .t{font-weight:700}.gcab .chip{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;background:#e2e8f0}' +
    '.gcab .chip.paid{background:#bbf7d0;color:#14532d}.gcab .chip.invoiced{background:#ffedd5;color:#9a3412}.gcab .chip.draft{background:#fef3c7;color:#92400e}.gcab .bar{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f0fdfa;border:1px solid #0f766e;border-radius:12px;padding:10px 12px;margin-top:10px;z-index:2}' +
    '.gcab .ok{color:#166534;font-weight:700}.gcab .bad{color:#b91c1c;font-weight:700}.gcab .ir{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:10px 0;border-top:1px solid #eef2f7}.gcab .ir:first-of-type{border-top:0}.gcab .grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}' +
    '@media(min-width:761px){.gcab .add .gc-yb-h{height:0;margin:0!important}.gcab .card[data-ab-add]:has(.gc-yb-h){padding-bottom:28px}}' +
    '@media(max-width:760px){.gcab{padding:12px 12px 110px}.gcab .tiles,.gcab .grid4{grid-template-columns:1fr 1fr}.gcab .add{grid-template-columns:repeat(2,minmax(0,1fr))}.gcab .add>*,.gcab .add .w2{grid-column:auto}.gcab .add .w4,.gcab .add .w6,.gcab .add .w12,.gcab .add button.go{grid-column:1/-1}.gcab .add label,.gcab .add input{min-width:0}.gcab .add input[type=date]{padding-left:6px;padding-right:4px}.gcab .jr{grid-template-columns:26px 1fr 1fr}.gcab .jr .d{grid-column:2/-1}.gcab .jr .p{grid-column:2}.gcab .jr .i{grid-column:2/-1}}';
  (D.head || D.documentElement).appendChild(c);
}
function msg(){ return '<div role="status" data-ab-msg class="' + (S.msg ? (S.msg[0] ? 'ok' : 'bad') : '') + '"' + (S.msg ? ' style="margin:8px 0"' : '') + '>' + esc(S.msg ? S.msg[1] : '') + '</div>'; }
function tile(n, l){ return '<div class="tile"><b>' + n + '</b><span class="mut">' + l + '</span></div>'; }
function jobsFor(){ return arr(A().projects()).filter(function(p){ return !AJ().isAcct(p) && !AJ().gone(p) && A().can(p); }); }
/* a job of the list is taken only when it was picked there: a name typed by hand is a new account, never the big job of the same name */
function pickName(p){ return s(p.name || p.client) + ' · ' + (s(p.autoPO) || s(p.address) || 'job'); }
function newHtml(){
  var J = jobsFor().map(function(p){ return '<option value="' + esc(pickName(p)) + '">'; }).join('');
  return '<div class="top"><button type="button" data-ab="back">' + backWord() + '</button><h1>New account</h1></div>' + msg() + '<div class="card" data-ab-new><div class="mut">An apartment complex or a repeat customer with many small jobs.</div><div class="grid4"><label>Name<input data-n="name" list="gc-ab-jobs" autocomplete="off" placeholder="the complex or customer"><datalist id="gc-ab-jobs">' + J + '</datalist></label><label>Address<input data-n="address"></label><label>Contact<input data-n="contact"></label><label>Phone<input data-n="phone" type="tel"></label><label>E-mail<input data-n="email" type="email"></label></div>' +
    '<div class="mut" style="margin-bottom:8px">Already a job here? Pick it from the list in Name. It keeps everything it has.</div><button type="button" class="go" data-ab="savenew">Save account</button> <button type="button" data-ab="back">Cancel</button></div>';
}
/* one form: a new small job, and the same one opened again. The dates it asks for follow its status */
var WHENS = [['new', 'New'], ['scheduled', 'Scheduled'], ['in_progress', 'In progress'], ['done', 'Done'], ['invoiced', 'Done and invoiced'], ['paid', 'Done, invoiced and paid']];
function fields(k, w, st, had){   /* k: data-a (new) or data-e (change); had: it has an invoice, so its price and status follow that */
  var i = function(f, x){ return '<input data-' + k + '="' + f + '" autocomplete="off"' + (x || '') + ' value="' + esc(w[f]) + '">'; }, d = function(f, l, c, wh){ return '<label' + (c ? ' class="' + c + '"' : '') + (wh ? ' data-when="' + wh + '"' : '') + '>' + l + i(f, ' type="date"') + '</label>'; };
  return '<label class="w2">Unit' + i('unit', ' placeholder="4B"') + '</label><label class="w4">Address, if it is another place' + i('address', ' placeholder="blank = the account’s address"') + '</label><label class="w6">What is the job' + i('title', ' placeholder="Replace kitchen faucet"') + '</label>' +
    (had ? '' : '<label class="w2">Price $' + i('price', ' inputmode="decimal"') + '</label>') + '<label class="w2">Their PO #' + i('custPo') + '</label>' +
    (had ? '' : '<label class="w4">Status<select data-' + k + '="status">' + WHENS.filter(function(x){ return k === 'a' ? x[0] !== 'paid' || canPay() : AJ().STEPS.indexOf(x[0]) >= 0; }).map(function(x){ return '<option value="' + x[0] + '"' + (st === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>') +
    d('requestedAt', 'Asked on', 'w2') + d('schedDate', 'Scheduled for', 'w2', 'scheduled') + d('doneAt', 'Done on', 'w2', 'done invoiced paid') +
    (k === 'a' ? d('invDate', 'Invoice date', 'w2', 'invoiced paid') + '<label class="w2" data-when="invoiced paid">Invoice #' + i('invNum') + '</label>' + d('paidDate', 'Paid on', 'w2', 'paid') + '<label class="w2" data-when="paid">Check #' + i('checkNo') + '</label>' : '') +
    '<details class="w12" data-ab-more="' + k + '"' + (S.more[k] || k === 'e' ? ' open' : '') + '><summary>Details and office note</summary><div class="grid4" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin:6px 0 0"><label>What to fix. The customer sees this.<textarea data-' + k + '="what">' + esc(w.what) + '</textarea></label><label>Office note. It stays in the office.<textarea data-' + k + '="notes">' + esc(w.notes) + '</textarea></label></div></details>';
}
function val(k, f){ var x = S.el.querySelector('[data-' + k + '="' + f + '"]'); return x ? x.value.trim() : ''; }
/* what is wrong with what was typed: [what to say, the box] */
function wrong(k){
  var g = function(f){ return val(k, f); }, n = new Date().getFullYear(); if (!g('title')) return ['Type what the job is.', 'title'];
  if (g('price') && !(num(g('price')) > 0)) return ['The price should be a number.', 'price'];
  return ['requestedAt', 'schedDate', 'doneAt', 'invDate', 'paidDate'].filter(function(f){ var x = S.el.querySelector('[data-' + k + '="' + f + '"]'), y = +g(f).slice(0, 4); return x && x.offsetParent && (x.validity && x.validity.badInput || y && (y < 2000 || y > n + 5)); }).map(function(f){ return ['Check that date.', f]; })[0] || null;
}
function unitName(u){ return /^[a-z]?\d+[a-z]?$/i.test(u) ? 'Unit ' + u : u; }
/* the costs of the account as ticks: the ones of this small job and the free ones */
function costTicks(w){
  var L = A().costsOf(S.pid).filter(function(c){ return !c.woId || c.woId === s(w.id); }).sort(function(a, b){ return (b.woId ? 1 : 0) - (a.woId ? 1 : 0) || (b.date < a.date ? -1 : 1); });
  return '<b style="display:block;margin-top:12px">Costs of this job</b>' + (L.length ? L.map(function(c){ return '<label class="ck"><input type="checkbox" data-ab-cost="' + esc(c.ids.join('|')) + '"' + (c.woId ? ' checked' : '') + '><span>' + esc(c.who || 'Cost') + ' <b>' + usd(c.amt) + '</b> ' + day(c.date) + ' <span class="mut">' + esc(c.desc.slice(0, 80)) + (c.counts ? '' : ' · waits for approval') + '</span></span></label>'; }).join('') : '<div class="mut">No receipts or bills on this account yet.</div>');
}
var SHOW = [['open', 'Not finished'], ['done', 'Done, not invoiced'], ['invoiced', 'Invoiced'], ['paid', 'Paid'], ['all', 'All']];
function inShow(st, k){ return k === 'all' || (k === 'open' ? /^(new|scheduled|in_progress)$/.test(st) : st === k); }
function jobRow(p, x){
  var w = x.w, inv = x.iv.length, free = !inv, m = AJ().moneyOf(p, w, x.iv), cost = S.costs.reduce(function(a, c){ return a + (c.counts && c.woId === s(w.id) ? c.amt : 0); }, 0);
  return '<div class="jr' + (S.hi === s(w.id) ? ' hi' : '') + '" data-ab-wo="' + esc(w.id) + '">' + (free ? '<input type="checkbox" data-ab-tick="' + esc(w.id) + '" aria-label="Tick ' + esc(w.title) + '"' + (S.tick[w.id] ? ' checked' : '') + '>' : '<span></span>') +
    '<div class="d"><button type="button" class="jt" data-ab="open" data-id="' + esc(w.id) + '" aria-expanded="' + (S.openWo === s(w.id)) + '">' + (AJ().placeOf(w) ? esc(AJ().placeOf(w)) + ': ' : '') + esc(w.title) + '</button><div class="mut">' + esc([s(w.id), s(w.custPo) ? 'their PO ' + s(w.custPo) : '', w.requestedAt ? 'asked ' + day(w.requestedAt) : '', w.status === 'scheduled' && w.schedDate ? 'scheduled for ' + day(w.schedDate) : '', w.doneAt ? 'done ' + day(w.doneAt) : '', cost ? 'costs ' + usd(cost) : ''].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div class="p">' + (free ? '<input data-ab-price="' + esc(w.id) + '" inputmode="decimal" aria-label="Price" placeholder="Price $" value="' + esc(w.price) + '">' : '<b>' + usd(x.iv.reduce(function(a, i){ return a + AJ().partOf(i, w); }, 0)) + '</b>') + '</div>' +
    '<div class="s">' + (free ? '<select data-ab-st="' + esc(w.id) + '" aria-label="Progress">' + AJ().STEPS.map(function(k){ return '<option value="' + k + '"' + (x.st === k ? ' selected' : '') + '>' + AJ().LABEL[k] + '</option>'; }).join('') + '</select>' : '<span class="chip ' + x.st + '">' + AJ().LABEL[x.st] + '</span>') + '</div>' +
    '<div class="i mut">' + x.iv.map(function(i){ return 'Invoice ' + esc(invName(i)) + (isDraft(i) ? ', not sent' : ''); }).join('<br>') + (m.paid ? '<br>Paid ' + usd(m.paid) : '') + (m.owed ? '<br>They owe ' + usd(m.owed) : '') + '</div>' +
    (S.openWo === s(w.id) ? '<div class="det" data-ab-det="' + esc(w.id) + '"><div class="add" data-is="' + (free ? x.st : 'done') + '">' + fields('e', w, x.st, inv) + '<button type="button" class="go" data-ab="fix">Save changes</button></div>' + costTicks(w) + '</div>' : '') + '</div>';
}
function invRow(p, i){
  var o = AJ().owedOf(i), pd = AJ().invPaid(i), ids = i.woIds ? i.woIds : s(i.woId) ? [s(i.woId)] : [], got = AJ().gotOf(i), st = pd ? ['paid', 'Paid' + (day(i.paidDate) ? ' ' + day(i.paidDate) : '')] : isDraft(i) ? ['draft', 'Not sent yet'] : got > 0 ? ['invoiced', 'Part paid, owes ' + usd(o)] : ['invoiced', 'Owes ' + usd(o)];
  var chk = arr(i.payments).map(function(x){ return s(x.checkNo) ? 'check ' + s(x.checkNo) : ''; }).concat([s(i.checkNo) ? 'check ' + s(i.checkNo) : '']).filter(function(v, k, a){ return v && a.indexOf(v) === k; }).join(', ');
  return '<div class="ir" data-ab-inv="' + esc(i.id) + '">' + (S.pay && !pd ? '<input type="checkbox" data-ab-ptick="' + esc(i.id) + '" aria-label="This payment covers invoice ' + esc(invName(i)) + '"' + (S.pay.t[i.id] ? ' checked' : '') + '>' : '') +
    '<b>' + esc(invName(i)) + '</b><span>' + day(i.date || i.created) + '</span><span class="mut">' + esc(ids.length ? ids.map(function(id){ var w = AJ().get(p, id); return w ? (AJ().placeOf(w) ? AJ().placeOf(w) + ' ' : '') + s(w.title) : id; }).join(', ') : s(i.desc || i.drawType)) + '</span><span class="sp"></span><b>' + usd(AJ().invAmt(i)) + '</b><span class="chip ' + st[0] + '">' + st[1] + '</span>' + (chk ? '<span class="mut">' + esc(chk) + '</span>' : '') +
    '<button type="button" class="ln" data-ab="view" data-id="' + esc(i.id) + '">Open</button></div>';
}
function payHtml(){
  var P = S.pay; if (!P) return '';
  return '<div class="card" data-ab-pay style="border-color:#0f766e"><b>💰 They paid</b><div class="mut">Tick every invoice this payment covers, below. One check can cover several.</div><div class="grid4"><label>Amount $<input data-p="amount" inputmode="decimal" value="' + esc(P.amount) + '"></label><label>Check or reference #<input data-p="checkNo" value="' + esc(P.checkNo) + '"></label><label>Date<input data-p="date" type="date" value="' + esc(P.date) + '"></label>' +
    '<label>How<select data-p="method">' + [['check', 'Check'], ['ach', 'Bank transfer'], ['card', 'Card'], ['cash', 'Cash']].map(function(m){ return '<option value="' + m[0] + '"' + (P.method === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></label></div><button type="button" class="go" data-ab="paysave">Save payment</button> <button type="button" data-ab="pay">Cancel</button></div>';
}
function acctHtml(p){
  var f = facts(p), T = Object.keys(S.tick).filter(function(k){ return S.tick[k] && f.J.some(function(x){ return s(x.w.id) === k && !x.iv.length; }); }), sum = T.reduce(function(a, k){ return a + num((AJ().get(p, k) || {}).price); }, 0), costs = (S.costs = A().costsOf(p.id)).reduce(function(a, c){ return a + (c.counts ? c.amt : 0); }, 0);
  var rows = f.J.filter(function(x){ return inShow(x.st, S.show); }).sort(function(a, b){ return num(s(b.w.id).slice(3)) - num(s(a.w.id).slice(3)); });
  return '<div class="top"><button type="button" data-ab="back">' + backWord() + '</button><h1>' + esc(p.name || p.client) + '</h1><span class="sp"></span><button type="button" data-ab="job">Job page: photos, files, portal</button></div>' +
    '<div class="tiles">' + tile(f.open, 'small jobs open') + tile(f.ready + (f.readyAmt ? ' · ' + usd(f.readyAmt) : ''), 'done, not invoiced') + tile(usd(f.owed), 'they owe us, ' + f.owedN + ' invoice' + (f.owedN === 1 ? '' : 's')) + tile(usd(f.paid), 'paid so far') + '</div><div class="mut" data-ab-sum style="margin:-4px 0 12px">Invoiced ' + usd(f.billed) + ' in all · costs ' + usd(costs) + '</div>' +
    '<div class="card" data-ab-add><div class="add" data-is="' + S.st + '">' + fields('a', {}, S.st) + '<button type="button" class="go w4" data-ab="add">Save and add another</button></div></div>' + msg() +
    '<h2>Small jobs</h2><div class="top" style="gap:6px">' + SHOW.map(function(k){ var n = f.J.filter(function(x){ return inShow(x.st, k[0]); }).length; return '<button type="button" class="' + (S.show === k[0] ? 'on' : '') + '" data-ab="show" data-k="' + k[0] + '" aria-pressed="' + (S.show === k[0]) + '">' + k[1] + ' ' + n + '</button>'; }).join('') + '</div>' +
    '<div class="card">' + (rows.length ? rows.map(function(x){ return jobRow(p, x); }).join('') : '<span class="mut">Nothing here.</span>') + '</div>' +
    (T.length ? '<div class="bar" data-ab-bar><b>' + T.length + ' ticked · ' + usd(sum) + '</b><span class="sp"></span><label style="display:flex;gap:8px;align-items:center">Invoice date<input data-ab-invdate type="date" style="width:auto" value="' + esc(S.invDate || AJ().invDay(T.map(function(k){ return AJ().get(p, k); }), today())) + '"></label><button type="button" class="go" data-ab="one">' + (T.length > 1 ? 'One invoice for all ' + T.length : 'Make the invoice') + '</button>' + (T.length > 1 ? '<button type="button" data-ab="each">An invoice for each</button>' : '') + '</div>' : '') +
    '<div class="top" style="margin:22px 0 8px"><h2 style="margin:0">Invoices and payments</h2><span class="sp"></span>' + (canPay() && !S.pay && f.I.some(function(i){ return !AJ().invPaid(i); }) ? '<button type="button" class="go" data-ab="pay">💰 They paid</button>' : '') + '</div>' + payHtml() +
    '<div class="card">' + (f.I.length ? f.I.map(function(i){ return invRow(p, i); }).join('') : '<span class="mut">No invoices yet. Tick small jobs above to make one.</span>') + '</div>' + projHtml(p) +
    (A().me().admin ? '<div class="mut" data-ab-comm style="margin-top:18px">Commission on small jobs is not worked out by itself yet. None is paid and none is lost.</div>' : '');
}
/* the big projects of this customer: each stays an ordinary project with its own invoices and money; a person puts it here, and can take it off */
function projHtml(p){
  var all = arr(A().projects()).map(function(q){ return A().proj(q.id) || q; }).filter(function(q){ return A().can(q); }), L = AJ().linked(p, all), M = all.filter(function(q){ var o = L.indexOf(q) < 0 && !AJ().gone(q) ? A().offerFor(q) : null; return !!o && s(o.p.id) === s(p.id); }); if (!L.length && !M.length) return '';
  var line = function(q, on){ var I = invs(q), b = 0, o = 0; I.forEach(function(i){ if (isDraft(i)) return; b += AJ().invAmt(i); o += AJ().owedOf(i); });
    return '<div class="ir" data-ab-proj="' + esc(q.id) + '"><button type="button" class="jt" data-ab="proj" data-id="' + esc(q.id) + '">' + esc(q.name || q.client) + '</button><span class="mut">' + esc([s(q.autoPO), s(q.status).replace(/_/g, ' ').toLowerCase()].filter(Boolean).join(' · ')) + '</span><span class="sp"></span>' + (on ? '<span class="mut">' + (b ? 'invoiced ' + usd(b) + (o > 0 ? ', owes ' + usd(o) : ', paid') : 'no invoice yet') + '</span><button type="button" class="ln" data-ab="unlink" data-id="' + esc(q.id) + '">Take off</button>' : '<span class="mut">same ' + esc(A().offerFor(q).how) + '</span><button type="button" data-ab="link" data-id="' + esc(q.id) + '">Part of this account</button>') + '</div>'; };
  return '<h2>Projects</h2><div class="card" data-ab-projs><div class="mut">Bigger jobs of this customer. Each one stays its own project with its own money; it is not in the amounts above.</div>' + L.map(function(q){ return line(q, true); }).join('') + M.map(function(q){ return line(q, false); }).join('') + '</div>';
}
function sig(){ try { return JSON.stringify(accounts().map(function(p){ return [p.id, p.name, p.workOrders, invs(p).map(function(i){ return [i.id, i.status, i.amt, i.invNum, i.paidDate, i.openBalance, i.woId, i.woIds]; }), s(p.id) === S.pid ? [A().costsOf(p.id), arr(A().projects()).map(function(q){ return q.id + (q.acctPid || '') + (q.acctPid ? q.status : ''); }).join()] : 0]; })); } catch (e) { return ''; } }
function TYPED(el, fn){ ['a', 'n', 'e'].forEach(function(c){ [].forEach.call(el.querySelectorAll('[data-' + c + ']'), function(x){ fn(c + x.getAttribute('data-' + c), x); }); }); }
function paint(){
  var el = S.el; if (!el || !el.isConnected) return; css();   /* he has gone on to another page: never pulled back */
  if (!canSee()) { el.innerHTML = ''; goSec(); return; }
  var p = S.pid ? A().proj(S.pid) : null; if (S.pid && (!p || !A().can(p) || !AJ().isAcct(p))) { S.pid = ''; p = null; }
  if (!p && !S.adding) { S.last = ''; el.innerHTML = ''; goSec(); return; }
  /* what a person is typing stays */
  var keep = {}; TYPED(el, function(k, x){ if (x.value || k[0] === 'e') keep[k] = x.value; });
  [].forEach.call(el.querySelectorAll('details[data-ab-more=a]'), function(x){ S.more.a = x.open && !S.clear; });
  S.sig = sig(); el.innerHTML = '<div class="gcab">' + (p ? acctHtml(p) : newHtml()) + '</div>';
  TYPED(el, function(k, x){ if (k[0] === 'e' ? S.openWas === S.openWo && !S.fixed : !S.clear) if (keep[k] != null) x.value = keep[k]; });
  S.clear = S.fixed = false; S.openWas = S.openWo;
  if (S.top) { S.top = false; for (var x = el; x; x = x.parentElement) if (x.scrollTop) x.scrollTop = 0; }   /* he came from far down the list: the page begins at its top */
  if (S.hi && S.hiGo && p) { S.hiGo = false; var hr = [].filter.call(el.querySelectorAll('[data-ab-wo]'), function(x){ return x.getAttribute('data-ab-wo') === S.hi; })[0]; if (hr) hr.scrollIntoView({ block: 'center' }); }
  try { if (W._gcYB) W._gcYB.scan(); } catch (e) {}   /* patch YEARACCT: the last day used, "Counts in 2026" */
}
function say(ok, t){ S.msg = [ok, t]; paint(); }

/* ── what the buttons do ── */
function addJobRow(){
  var g = function(k){ return val('a', k); }, bad = wrong('a'), st = g('status'), billed = st === 'invoiced' || st === 'paid'; if (bad) { say(false, bad[0]); return focus(bad[1]); }
  if (billed && !(num(g('price')) > 0)) { say(false, 'Type the price that was invoiced.'); return focus('price'); }
  if (billed && !g('invDate')) { say(false, 'Type the date of the invoice.'); return focus('invDate'); }
  if (st === 'paid' && !g('paidDate')) { say(false, 'Type the date they paid.'); return focus('paidDate'); }
  var got = billed ? A().haveInvoice(S.pid, { num: g('invNum'), amt: num(g('price')), date: g('invDate') }) : {}; if (got.error) { say(false, got.error); return focus('invNum'); }   /* patch ACCTTYPE */
  S.st = st; var pid = S.pid, inv = { date: g('invDate'), num: g('invNum'), sent: true }, pay = { date: g('paidDate'), checkNo: g('checkNo') };
  var r = A().add(pid, { title: g('title'), unit: unitName(g('unit')), address: g('address'), price: g('price'), custPo: g('custPo'), status: billed ? 'done' : st, requestedAt: g('requestedAt'), schedDate: st === 'scheduled' ? g('schedDate') : '', doneAt: billed ? g('doneAt') || inv.date : st === 'done' ? g('doneAt') : '', what: g('what'), notes: g('notes') }); if (!r.ok) return say(false, r.error);
  S.clear = true; S.show = S.show === 'all' ? 'all' : st === 'done' || billed ? st : 'open'; var t = '✓ ' + r.id + ' added. Type the next one.';
  if (billed) { var v = got.inv ? A().putInvoice(pid, r.id, got.inv.id) : A().invoice(pid, r.id, inv); if (!v.ok) { say(false, r.id + ' is added, but not its invoice: ' + v.error); return focus('unit'); } if (got.inv) t = '✓ ' + r.id + ' added with the invoice that was already here. Type the next one.'; if (st === 'paid' && AJ().owedOf(v.invoice) > 0) paidNow(pid, r.id, v.invoice, pay, 0); }
  say(true, t); focus('unit');
}
/* the payment of an invoice that was typed in just now: saved as soon as the invoices list has it */
function paidNow(pid, id, inv, pay, n){
  var p = A().proj(pid) || {}, a = AJ().owedOf(inv), r = L().save({ side: 'receive', party: s(p.client || p.name), amount: a, date: pay.date, method: 'check', checkNo: pay.checkNo, ref: '', lines: [{ invId: inv.id, amount: a }] });
  if (r.ok) return ST.call(W, paint, 700); if (n < 40) return ST.call(W, function(){ paidNow(pid, id, inv, pay, n + 1); }, 150);
  if (S.pid === pid) say(false, id + ' and its invoice are added, but not the payment. Press They paid below to add it.');
}
/* the line of a small job, opened: what was typed is changed */
function fix(){
  var id = S.openWo, p = A().proj(S.pid), w = AJ().get(p, id), bad = wrong('e'); if (!w) return; if (bad) { S.msg = [false, bad[0]]; paint(); var x = S.el.querySelector('[data-e="' + bad[1] + '"]'); if (x) x.focus(); return; }
  var f = {}; ['title', 'address', 'price', 'custPo', 'status', 'requestedAt', 'schedDate', 'doneAt', 'what', 'notes'].forEach(function(k){ if (S.el.querySelector('[data-e="' + k + '"]')) f[k] = val('e', k); }); f.unit = unitName(val('e', 'unit'));
  var r = A().edit(S.pid, id, f); if (r.ok) { S.openWo = ''; S.fixed = true; } say(r.ok, r.ok ? '✓ ' + id + ' saved.' : r.error);
}
function focus(k){ var x = S.el.querySelector('[data-a="' + k + '"]'); if (x) x.focus(); }
function ticked(){ var p = A().proj(S.pid), I = invs(p); return Object.keys(S.tick).filter(function(k){ var w = AJ().get(p, k); return S.tick[k] && w && !AJ().invsOf(p, w, I).length; }).sort(function(a, b){ return num(a.slice(3)) - num(b.slice(3)); }); }
function makeInv(each){
  var T = ticked(), p = A().proj(S.pid), no = T.map(function(k){ return AJ().get(p, k); }).filter(function(w){ return !(num(w.price) > 0); })[0];
  if (no) return say(false, 'Type a price for ' + (s(no.unit) ? s(no.unit) + ': ' : '') + s(no.title) + ' first.');
  var n = 0, tot = 0, bad = '';
  (each ? T.map(function(k){ return [k]; }) : [T]).forEach(function(ids){ var r = A().invoiceMany(S.pid, ids, { date: S.invDate }); if (r.ok) { n++; tot += AJ().invAmt(r.invoice); } else bad = r.error; });
  if (n) { S.tick = {}; S.show = 'invoiced'; S.invDate = ''; }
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
  var J = jobsFor().filter(function(p){ return low(pickName(p)) === low(n); });
  if (J.length) { var r = A().setAcct(J[0].id, true); if (!r.ok) return say(false, r.error); S.pid = s(J[0].id); }
  else {
    var at = new Date().toISOString(), m = A().me(), j = { id: 'PRJ' + Date.now().toString(36).toUpperCase() + 'AC', name: n.slice(0, 120), client: n.slice(0, 120), contactName: g('contact'), clientPhone: g('phone'), clientEmail: g('email'), address: g('address'), type: 'Commercial', status: 'active', stage: 'Active', contract: 0, pct: 0, pm: m.priv ? '' : m.name,
      acctJob: true, acctSince: at, acctBy: m.name, workOrders: [], created: at.slice(0, 10), createdAt: at, updatedAt: at, createdBy: m.name, createdFrom: 'Running accounts', source: 'running account' };
    if (!A().addJob(j)) return say(false, 'The jobs list is not ready yet. Try again in a moment.'); S.pid = j.id;
  }
  S.adding = false; S.clear = true; say(true, '✓ Account saved. Type its first small job.');
}
function onClick(e){
  var b = e.target.closest && e.target.closest('[data-ab]'); if (!b || !S.el.contains(b)) return; var a = b.getAttribute('data-ab'); S.msg = null;
  S.hi = '';
  if (a === 'back') { var fr = S.from; S.last = S.pid; S.pid = ''; S.adding = false; S.pay = null; S.clear = true; S.from = ''; if (fr === 'jobs' && W._gcJobPicker) { if (W._setView) W._setView('projects'); W.__gcFhAll = true; W._gcJobPicker(); phoneBack(); } else if (fr === 'list') goList(); else goSec(); }
  else if (a === 'savenew') saveNew(); else if (a === 'add') addJobRow(); else if (a === 'fix') fix(); else if (a === 'open') { var o = b.getAttribute('data-id'); S.openWo = S.openWo === o ? '' : o; paint(); } else if (a === 'link' || a === 'unlink') { var lk = A().link(b.getAttribute('data-id'), a === 'link' ? S.pid : ''); say(lk.ok, lk.ok ? (a === 'link' ? '✓ It is under Projects on this account now.' : '✓ Taken off. The project itself is as it was.') : lk.error); }
  else if (a === 'one') makeInv(false); else if (a === 'each') makeInv(true);
  else if (a === 'show') { S.show = b.getAttribute('data-k'); paint(); }
  else if (a === 'job' || a === 'proj') { var j = S.job = { pid: S.pid, from: S.from, nav: nav() }; A().openJob(a === 'proj' ? b.getAttribute('data-id') : S.pid); setTimeout(function(){ j.nav = nav(); }, 800); }
  else if (a === 'view') { if (W._gcViewInvoicePDF) W._gcViewInvoicePDF(b.getAttribute('data-id'), S.pid); }
  else if (a === 'pay') { S.pay = S.pay ? null : { t: {}, amount: '', typed: false, checkNo: '', date: today(), method: 'check' }; paint(); }
  else if (a === 'paysave') savePay();
}
function onChange(e){
  var t = e.target, k; if (!t.getAttribute) return;
  if (t.getAttribute('data-a') === 'status' || t.getAttribute('data-e') === 'status') { t.closest('.add').setAttribute('data-is', t.value); if (t.hasAttribute('data-a')) S.st = t.value; }
  else if (t.hasAttribute('data-ab-invdate')) S.invDate = t.value;
  else if ((k = t.getAttribute('data-ab-cost'))) { var tc = A().tagCost(k.split('|'), S.pid, t.checked ? S.openWo : ''); S.msg = [tc.ok, tc.ok ? '✓ Cost ' + (t.checked ? 'put on ' : 'taken off ') + S.openWo + '.' : tc.error]; ST.call(W, paint, tc.ok ? 400 : 0); }
  else if ((k = t.getAttribute('data-ab-tick'))) { S.tick[k] = t.checked; paint(); }
  else if ((k = t.getAttribute('data-ab-ptick'))) { S.pay.t[k] = t.checked; if (!S.pay.typed) S.pay.amount = openAmt() || ''; paint(); }
  else if ((k = t.getAttribute('data-ab-st'))) { var r = A().setStatus(S.pid, k, t.value); say(r.ok, r.ok ? '✓ ' + k + ' is ' + AJ().LABEL[t.value].toLowerCase() + '.' : r.error); }
  else if ((k = t.getAttribute('data-ab-price'))) { if (t.value.trim() && !(num(t.value) > 0)) return say(false, 'The price should be a number.'); var r2 = A().edit(S.pid, k, { price: t.value }), nx = e.relatedTarget; S.msg = [r2.ok, r2.ok ? '✓ Price saved.' : r2.error]; setTimeout(function(){ var f = D.activeElement; if (f && S.el.contains(f) && /^(INPUT|SELECT)$/.test(f.tagName)) { var m = S.el.querySelector('[data-ab-msg]'); if (m) { m.className = r2.ok ? 'ok' : 'bad'; m.textContent = S.msg[1]; } } else paint(); }, 0); }
}
function onInput(e){
  var t = e.target, k; if ((k = t.getAttribute('data-p')) && S.pay) { S.pay[k] = t.value; if (k === 'amount') S.pay.typed = !!t.value; }
}
function onKey(e){ if (e.key !== 'Enter') return; if (e.target.closest('[data-ab-add]') && e.target.tagName === 'INPUT') { e.preventDefault(); addJobRow(); } else if (e.target.closest('[data-ab-det]') && e.target.hasAttribute('data-e') && e.target.tagName === 'INPUT') { e.preventDefault(); fix(); } else if (e.target.hasAttribute('data-ab-price')) e.target.blur(); }
/* someone else's change arrived (the page's own lists): redraw, never under typing */
function fresh(){ if (D.hidden) return; if (!S.el || !S.el.isConnected || !(S.pid || S.adding)) return; var f = D.activeElement; if (f && S.el.contains(f) && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) return; if (sig() !== S.sig) paint(); }
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, fresh, 3000);

/* ── patch ACCTSEC: an account is a row among the projects ── */
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function nav(){ return W.__GC_NAV_N__ || 0; }
function backWord(){ return S.from === 'jobs' ? '‹ Jobs' : '‹ Projects'; }
/* Projects → Active (in the phone app: its Jobs list) */
function goSec(n){
  if (n === undefined && S.going) return; S.going = true;
  setTimeout(function(){
    if (!W._setView) { if ((n || 0) < 40) return goSec((n || 0) + 1); S.going = false; return; }
    S.going = false; if (n === undefined && S.el && S.el.isConnected && canSee() && (S.pid || S.adding)) return;   /* an account was named meanwhile */
    try { W.localStorage.setItem('gc_proj_subtab', 'active'); } catch (e) {}
    try { if (W._gcOpenProject && W._gcSetOpenItem) W._gcSetOpenItem(null); } catch (e) {}   /* the list, not the job that was open last */
    offHome(); W._setView('projects'); if (D.documentElement.classList.contains('_fieldmode') && W._gcJobPicker) { W.__gcFhAll = true; W._gcJobPicker(); }   /* the phone app: its Jobs list has the same accounts */
  }, n ? 100 : 0);
}
/* the phone's Home / Jobs screen lies over the page: it goes when a page is opened */
function offHome(){ try { var h = D.querySelector('#_gcJobPick.gc-fh'); if (h) h.remove(); } catch (e) {} }

/* back to the same place in the list: its tab, year and order (o), and how far down it was */
var K = null;
function scrolled(el){ var l = []; for (var x = el; x; x = x.parentElement) if (x.scrollTop > 0) l.push([x, x.scrollTop]); return l; }
function putBack(l, there, n){ if (there()) l.forEach(function(x){ if (x[0].isConnected) x[0].scrollTop = x[1]; }); else if ((n || 0) < 40) return ST.call(W, function(){ putBack(l, there, (n || 0) + 1); }, 50); if (K) K.back = 0; }
function coming(){ if (!K || K.phone) return; var k = K; k.back = Date.now(); ST.call(W, function(){ putBack(k.at, function(){ return !!D.querySelector('#root tr[data-pid' + (k.pid ? '="' + k.pid + '"' : '') + ']'); }); }, 0); }
function goList(){
  try { if (W._gcOpenProject && W._gcSetOpenItem) W._gcSetOpenItem(null); } catch (e) {}
  coming(); offHome(); if (W._setView) W._setView('projects');
}
W.addEventListener('popstate', function(){ if (S.pid && S.el && S.el.isConnected) coming(); });   /* the browser's Back does the same */
function phoneBack(){
  var k = K; if (!k || !k.phone) return; var q = D.getElementById('_jpSearch'); if (q && k.q) { q.value = k.q; q.dispatchEvent(new Event('input')); }
  ST.call(W, function(){ var it = D.querySelector('#_gcJobPick ._jpItem'); if (it) it.parentElement.scrollTop = k.top; }, 0);
}

/* the CRM's own invoices, by job, read once per list */
var IV = { src: null, by: {} };
function invBy(l){ l = Array.isArray(l) ? l : IV.now || []; if (IV.src !== l) { var m = {}; arr(l).forEach(function(i){ if (!AJ().isClientInv(i)) return; var k = s(i.pid || i.projectId || i.jobId); (m[k] = m[k] || []).push(i); }); IV.src = l; IV.by = m; } return IV.by; }
function crmInv(){ var c = W._crm || {}; return (c.invs && c.invs.length ? c.invs : c.invoices) || []; }

/* most recent on top: what people did inside an account, for the one order all projects have (patch PMTABS: a person's changes, never an automatic save) */
var TC = typeof WeakMap === 'function' ? new WeakMap() : null;
function ms(v){ var x = Date.parse(s(v)); return isFinite(x) ? Math.min(x, Date.now()) : 0; }
function insideOf(o, list){   /* a small job and its invoices → [{ t, who }] */
  var out = [], add = function(t, who){ if (t) out.push({ t: t, who: low(who) }); }, ev = W._gcPmTabs && W._gcPmTabs.events;
  if (o) { if (ev) out = ev(o).slice(); add(ms(o.createdAt), o.createdBy); }
  (list || []).forEach(function(i){
    if (ev) out = out.concat(ev(i)); var id = /^INV(1\d{12})/.exec(s(i.id)); add(ms(i.createdAt) || (id ? +id[1] : 0) || ms(i.created) || ms(i.date), i.createdBy || i.by); add(ms(i.sentAt) || ms(i.sentDate), ''); add(ms(i.paidAt) || ms(i.paidDate), '');
    arr(i.payments).forEach(function(x){ add(ms(x.at) || ms(x.createdAt) || ms(x.date), x.by || (x.lump || {}).by); });
  });
  return out;
}
function touches(p){
  if (!p || !AJ() || !AJ().isAcct(p)) return []; var by = invBy(), I = by[s(p.id)] || [], c = TC && TC.get(p); if (c && c.by === by) return c.o;
  var last = {}; arr(p.workOrders).map(function(w){ return insideOf(w); }).concat([insideOf(null, I)]).forEach(function(l){ l.forEach(function(e){ if (!(last[e.who] >= e.t)) last[e.who] = e.t; }); });
  var o = Object.keys(last).map(function(k){ return { t: last[k], who: k }; }); if (TC) TC.set(p, { by: by, o: o }); return o;
}

/* a PM's own "Show small jobs", per account: kept under that PM's sign-in on this device, read for a PM only */
function pmList(){ try { return canSee() && isPM() && !A().me().priv; } catch (e) { return false; } }
function key(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return 'gc_acct_small_' + (e || low(A().me().name)); }
function shown(){ try { return JSON.parse(W.localStorage.getItem(key()) || '{}') || {}; } catch (e) { return {}; } }
function toggle(pid){ var m = shown(); if (m[pid]) delete m[pid]; else m[pid] = 1; try { W.localStorage.setItem(key(), JSON.stringify(m)); } catch (e) {} }

var FC = typeof WeakMap === 'function' ? new WeakMap() : null;
function newest(p){ var q = A().proj(p.id); return q && s(q.savedAt || q.updatedAt) > s(p.savedAt || p.updatedAt) ? q : p; }
function sees(p){ return canSee() && !AJ().gone(p) && A().can(p); }
/* "Running account · 2 small jobs open · 1 done, not invoiced": who sees no invoices reads the first half; what they owe only where amounts stand and for who sees them */
function lineOf(p, owe){
  var q = newest(p), by = invBy(), c = FC && FC.get(q), f = c && c.by === by ? c.f : facts(q, by), t = 'Running account · ' + (f.open || 'no') + ' small job' + (f.open === 1 ? '' : 's') + ' open';
  if (FC && f !== (c && c.f)) FC.set(q, { by: by, f: f });   /* the list is drawn often: worked out once per change */
  if (!sees(p)) return { t: t, o: '' }; return { t: t + (f.ready ? ' · ' + f.ready + ' done, not invoiced' : ''), o: owe && f.owed > 0 ? 'they owe ' + usd(f.owed) : '' };
}
/* the open small jobs a PM asked to see, as things to look at and open: never a record, never counted */
function smalls(L){
  if (!pmList()) return []; var on = shown(), out = [];
  arr(L).forEach(function(p){
    if (!on[p.id] || !AJ().isAcct(p) || !sees(p)) return; var q = newest(p), I = invBy()[s(p.id)] || [];
    AJ().list(q).forEach(function(w){ var st = AJ().statusOf(q, w, I); if (!/^(new|scheduled|in_progress)$/.test(st)) return; var nm = s(p.name || p.client);
      out.push({ __sj: { pid: s(p.id), id: s(w.id), acct: nm, st: AJ().LABEL[st] }, __ev: insideOf(w), id: p.id + '|' + w.id, name: (s(w.unit) ? s(w.unit) + ': ' : '') + s(w.title), client: s(p.client), address: s(w.address) || s(p.address), pm: s(w.pm) || s(p.pm), type: s(p.type), autoPO: s(w.id), status: 'active', startDate: s(w.date || w.schedDate), endDate: '', createdAt: w.createdAt || w.requestedAt }); });
  });
  return out;
}
/* puts them among the rows that are drawn (list = the first hundred of all), each where the order of the moment has it */
function mix(list, all, cmp, tab){
  try { if (tab !== 'active') return list; var S2 = smalls(all); if (!S2.length) return list; var out = list.slice();
    S2.sort(cmp).reverse().forEach(function(x){ var i = 0; while (i < list.length && cmp(x, list[i]) >= 0) i++; if (i < list.length || list[i - 1].id === all[all.length - 1].id) out.splice(i, 0, x); });
    return out; } catch (e) { return list; }
}
/* an account that began in an earlier year goes on: with Active it stands in this year's list too */
function carried(tab, L, J, yr){ try { return tab === 'active' && J.length && yr === String(new Date().getFullYear()) && AJ() ? L.filter(function(p){ return AJ().isAcct(p) && s(p.created || p.startDate).slice(0, 4) < yr && J.indexOf(p) < 0; }) : []; } catch (e) { return []; } }

var GREY = { fontSize: 11, lineHeight: 1.35, color: '#64748b', fontWeight: 400, whiteSpace: 'normal', marginTop: 2 };
function free(e){ var x = e.target; if (e.defaultPrevented || !x.closest || x.closest('a,button,select,input,label,textarea,[role="button"],.gc-rowicons,td:first-child>span')) return false; try { return !s(W.getSelection()); } catch (z) { return true; } }
function fromList(pid, wo, o, el){ K = { o: o.keep ? o.keep() : null, pid: s(pid), at: scrolled(el) }; S.from = 'list'; openAt(pid, false, wo); }
/* the row of an account: its grey line, and a press that opens it (React; null = any other project) */
function row(p, e, o){
  try {
    if (!p || !A()) return null; if (p.acctJob !== true) { var of = A().acctOf(A().proj(p.id) || p); return of ? { press: null, line: e.jsx('div', { 'data-abs-of': of.id, style: GREY, children: 'part of ' + s(of.name || of.client) }) } : null; }
    if (!AJ().isAcct(p)) return null;
    var l = lineOf(p, true), pm = pmList() && o.tab === 'active' && sees(p), on = pm && shown()[p.id];
    return { press: sees(p) ? function(ev){ if (free(ev)) fromList(p.id, '', o, ev.currentTarget); } : null,
      line: e.jsxs('div', { 'data-abs-line': '1', style: GREY, children: [l.t, l.o ? ' · ' : '', l.o ? e.jsx('span', { style: { whiteSpace: 'nowrap' }, children: l.o }) : null, pm ? ' ' : '', pm ? e.jsx('button', { type: 'button', 'data-abs-tog': p.id, 'aria-pressed': !!on, onClick: function(){ toggle(p.id); o.redraw(); }, style: { border: 0, background: 'none', color: '#0f766e', font: '600 11px Inter,Arial,sans-serif', textDecoration: 'underline', cursor: 'pointer', padding: '3px 4px', whiteSpace: 'nowrap' }, children: on ? 'Hide small jobs' : 'Show small jobs' }) : null] }) };
  } catch (x) { return null; }
}
function smallRow(x, e, o, n){
  var c = function(v, st){ return e.jsx('td', { style: Object.assign({ padding: '6px 10px', color: '#475569' }, st), children: v }); }, j = x.__sj, L = [c(j.id, { fontSize: 11, color: '#64748b' }), c([e.jsx('b', { style: { color: '#334155', fontWeight: 600 }, children: x.name }, 'n'), e.jsx('div', { style: GREY, children: 'part of ' + j.acct }, 'p')], { paddingLeft: 22 }), c(x.client || '—'), c(x.address || '—', { fontSize: 11 }), c(x.pm || '—'), c(x.type || '—'), c(j.st, { fontSize: 11, fontWeight: 600 }), c(day(x.startDate) || '—')];
  while (L.length < n) L.push(c(''));
  return e.jsx('tr', { 'data-gc-sj': x.id, 'data-gc-jo': 'active', style: { borderBottom: '1px solid #e2e8f0', background: '#fafafa', cursor: 'pointer' }, onClick: function(ev){ if (free(ev)) fromList(j.pid, j.id, o, ev.currentTarget); }, children: L.map(function(t, i){ return e.jsx(e.Fragment, { children: t }, i); }) }, x.id);
}

/* ── the phone's Jobs list: the same cards, the same order as on the computer ── */
function phone(jobs, q){
  try { if (!A()) return jobs; IV.now = crmInv(); q = low(q); var T = W._gcPmTabs, who = T && T.who ? T.who('', null) : null, R = W._gcJORank || function(){ return 0; };
    var L = jobs.concat(smalls(jobs.length && q ? arr(A().projects()) : jobs).filter(function(x){ return !q || low(x.name + ' ' + x.address + ' ' + x.__sj.acct).indexOf(q) >= 0; }));
    if (!T || !T.score) return L;
    return L.map(function(p, i){ return { p: p, i: i, r: R(p), s: T.score(p, who) }; }).sort(function(a, b){ return a.r - b.r || b.s.own - a.s.own || b.s.any - a.s.any || b.s.cr - a.s.cr || a.i - b.i; })
      .map(function(x){ var p = x.p; return p.__sj ? Object.assign({}, p, { name: esc(p.name), address: esc(p.address), client: esc('part of ' + p.__sj.acct), status: p.__sj.st }) : p; });
  } catch (e) { return jobs; }
}
function phoneDone(list, jobs, again){
  try { if (!A()) return; var by = {}; jobs.forEach(function(p){ by[p.id] = p; }); phoneCss();
    [].forEach.call(list.querySelectorAll('._jpItem'), function(b){
      var p = by[b.getAttribute('data-id')]; if (!p) return;
      if (p.__sj) { b.removeAttribute('data-id'); b.setAttribute('data-gc-sj', p.id); return; } var of = p.acctJob === true ? null : A().acctOf(A().proj(p.id)); if (of) { var pd = D.createElement('div'); pd.setAttribute('data-abs-line', '1'); pd.setAttribute('data-abs-of', of.id); pd.textContent = 'part of ' + s(of.name || of.client); b.insertBefore(pd, b.children[1] || null); } if (p.acctJob !== true || !AJ().isAcct(p)) return;
      var d = D.createElement('div'), on = pmList() && sees(p); d.setAttribute('data-abs-line', '1'); d.textContent = lineOf(p, false).t; b.insertBefore(d, b.children[1] || null);
      if (on) { var t = D.createElement('span'); t.setAttribute('role', 'button'); t.tabIndex = 0; t.setAttribute('data-abs-tog', p.id); t.textContent = shown()[p.id] ? 'Hide small jobs' : 'Show small jobs'; var go = function(e){ e.preventDefault(); e.stopPropagation(); var y = list.scrollTop; toggle(p.id); again(); list.scrollTop = y; }; t.addEventListener('click', go); t.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') go(e); }); b.appendChild(t); }
    });
    if (canSee()) { var n = D.createElement('div'); n.className = 'gc-abs-new'; n.innerHTML = '<button type="button" data-abs="new">＋ New account</button>'; n.firstChild.onclick = function(){ keepPhone(list, ''); openAt('', true); }; list.insertBefore(n, list.firstChild); }
  } catch (e) { try { console.warn('[GC ACCTSEC]', e && e.message || e); } catch (x) {} }
}
function keepPhone(list, pid){ var q = D.getElementById('_jpSearch'); K = { phone: true, top: list.scrollTop, q: q ? q.value : '', pid: pid }; S.from = 'jobs'; var ov = D.getElementById('_gcJobPick'); if (ov) ov.remove(); }
/* a tap on a card of the Jobs list: true = the account was opened here */
function tap(b){
  try { var sj = b.getAttribute('data-gc-sj'), pid = sj ? sj.slice(0, sj.lastIndexOf('|')) : b.getAttribute('data-id'), p = A() && A().proj(pid); if (!p || !AJ().isAcct(p) || !sees(p)) return false; keepPhone(b.parentElement, pid); openAt(pid, false, sj ? sj.slice(sj.lastIndexOf('|') + 1) : ''); return true; } catch (e) { return false; }
}
function phoneCss(){
  if (D.getElementById('gc-abs-css')) return; var c = D.createElement('style'); c.id = 'gc-abs-css'; c.setAttribute('data-gc-keep', '1'); var Q = '#_gcJobPick ';
  c.textContent = Q + '._jpItem>[data-abs-line]{color:#64748b!important;font-size:12.5px;margin-top:4px;line-height:1.35}' + Q + '[data-abs-tog]{display:inline-flex;align-items:center;min-height:44px;margin:4px 0 -10px;padding:0 10px 0 0;color:#0f766e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline}' + Q + '._jpItem[data-gc-sj]{margin-left:18px;width:calc(100% - 18px)!important}' +
    Q + '.gc-abs-new{display:flex;justify-content:flex-end;margin:0 0 10px}' + Q + '.gc-abs-new button{min-height:44px;padding:0 14px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#1f2937;font:600 14px Inter,Arial,sans-serif;cursor:pointer}';
  (D.head || D.documentElement).appendChild(c);
}
function openAt(pid, add, wo){ S.last = ''; S.pid = s(pid); S.adding = !!add; S.show = 'open'; S.tick = {}; S.pay = null; S.msg = null; S.clear = true; S.openWo = S.invDate = ''; S.st = 'new'; S.more = {}; S.hi = s(wo); S.hiGo = !!S.hi; S.go = S.top = true; offHome(); if (W._setView) W._setView('accts'); if (S.el && S.el.isConnected) { S.go = false; S.nav = nav(); paint(); } }

W._gcAcctCanSee = canSee;
W._gcAcctBoard = {
  /* the page is on the screen: the account that was named; the same one again when the page only drew itself anew, or on ‹ Back from its job page */
  mount: function(el){ if (!el || (S.el === el && el.firstChild)) return;
    if (S.el !== el) { var j = S.job; S.job = null; if (S.go || S.nav === nav()) S.go = false; else if (j && nav() - j.nav < 2) { S.pid = j.pid; S.from = j.from; S.adding = false; } else { S.pid = ''; S.adding = false; S.from = ''; } S.nav = nav(); } if (el.__ab) { S.el = el; paint(); return; } el.__ab = true; S.el = el; el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput); el.addEventListener('keydown', onKey); paint(); },
  open: function(pid){ S.from = ''; openAt(pid, false); },
  canSee: canSee, add: function(keep, el){ K = { o: keep ? keep() : null, pid: '', at: [] }; S.from = 'list'; openAt('', true); },
  /* the Projects list (React) */
  invs: function(l){ IV.now = l; }, row: row, mix: mix, smallRow: smallRow, carried: carried, touches: touches,
  kept: function(k){ if (!K || !K.o || !K.back || Date.now() - K.back > 6000) return null; var v = K.o[k]; return v && k === 's' && v.k !== 'recent' ? Object.assign({}, v, { n: nav() }) : v; },
  /* the phone's Jobs list */
  phone: phone, phoneDone: phoneDone, tap: tap,
  /* the browser's Back comes by this page: the account he just left; true = opened, false = nothing to show, go one further */
  again: function(){ var p = S.last || S.pid; S.last = ''; if (!p || !canSee() || !A().can(A().proj(p))) return false; S.from = ''; openAt(p, false); return true; },
  state: function(){ return S; }, facts: facts, paint: paint
};
})();
