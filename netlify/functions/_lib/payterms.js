/* patch PAYTERMS (owner 12/9) — the payment schedule on every proposal, the same math everywhere (CRM page + the portal's server).
   "Proposal template all require 100 deposit / 50/50 as default pay. PMs can change the proposals for that and that should transfer to the
   CRM in other places and how we invoice etc." · "$100 deposit, 50% at an agreed-upon halfway mark and 50% at final is default for
   residential. 10/40/40/10 is default for commercial."
   • A schedule is a list of rows: { id, name (the milestone words), when (signing | mark | final | punch), type (pct | amt), v, credit, atPct }.
     – pct: v % of the contract; amt: v dollars.
     – credit (a $ row at signing — the deposit): its dollars are CREDITED against the next % row (owner default: "$100 deposit, then 50%
       less the $100 at the halfway mark, then 50% at final") — so the % rows still add to 100% of the contract.
     – mark: a milestone the PM names ("drywall hung"); staff mark it reached on the job (atPct: the job's % complete also reaches it).
     – final: the job at 100%; punch: the job at 100% and the punch list done (commercial's last 10%).
   • Amounts come only from the contract total (never invented); cents rounding goes to the last row.
   • A change order moves the REMAINING (not yet invoiced) rows proportionally; invoiced rows never change.
   Pure functions — no DOM, no network. Copied into index.html by tools/patch_PAYTERMS.py (window._gcPayTermsCore). */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s%]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round((+v || 0) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function money(n){ n = r2(n); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n === Math.round(n) ? 0 : 2, maximumFractionDigits: 2 }); }
function pctTxt(v){ return (+r2(v).toFixed(2)) + '%'; }
var WHEN = { signing: 'At signing', mark: 'Milestone / % of the job', final: 'Completion', punch: 'Completion + punch list', ins: 'When insurance pays' };   /* patch ESTPAYFIX: + as the insurance company pays */
/* the two defaults (owner 12/9) — ids d1… are the draw ids the CRM's invoices carry (the same as the old plans', so old jobs keep theirs) */
var DEF = {
  res: [{ id: 'd1', name: 'signing', when: 'signing', type: 'amt', v: 100, credit: true },
    { id: 'd2', name: 'the agreed halfway mark', when: 'mark', atPct: 50, type: 'pct', v: 50 },
    { id: 'd3', name: 'final completion', when: 'final', type: 'pct', v: 50 }],
  /* owner 12/9: "10% deposit at signing; 40% at 50% complete; 40% at substantial completion (before the punch list); final 10% due net 30
     after completion" — the last row is due 30 days after the completion date (net: 30), not on completion */
  com: [{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true },
    { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40 },
    { id: 'd3', name: 'substantial completion (before the punch list)', when: 'mark', atPct: 100, type: 'pct', v: 40 },
    { id: 'd4', name: 'completion', when: 'final', type: 'pct', v: 10, net: 30 }]
};
var FAMILY = { dep5050: 'res', c1040: 'com', custom: 'cus' };   /* custom: a person's own percents */
function familyOf(key){ return FAMILY[s(key)] || ''; }
function defaults(fam, deposit){
  var L = (DEF[fam] || DEF.res).map(function(r){ return Object.assign({}, r); });
  if (fam === 'res' && num(deposit) > 0) L[0].v = r2(num(deposit));
  return L;
}
function clean(rows){
  var seen = {}, n = 0;
  return arr(rows).filter(function(r){ return r && typeof r === 'object'; }).map(function(r){
    var id = s(r.id) || ''; while (!id || seen[id]) { n++; id = 'd' + n; } seen[id] = 1;
    var when = WHEN[s(r.when)] ? s(r.when) : 'mark', type = s(r.type) === 'amt' ? 'amt' : s(r.type) === 'rest' ? 'rest' : 'pct';   /* patch ESTPAYFIX: rest = the rest of the contract */
    var o = { id: id, name: s(r.name).slice(0, 120), when: when, type: type, v: r2(Math.max(0, num(r.v))) };
    if (type === 'amt' && r.credit === true) o.credit = true;
    if (num(r.atPct) > 0) o.atPct = Math.min(100, Math.round(num(r.atPct)));
    if (num(r.net) > 0) o.net = Math.min(365, Math.round(num(r.net)));   /* due N days after the milestone (commercial's final 10%: Net 30 after completion) */
    if (r.dep === true && type === 'pct' && when === 'signing') o.dep = true;   /* a % deposit ("10% deposit at signing") */
    if (type === 'rest') { o.v = 0; delete o.credit; }   /* patch ESTPAYFIX: its amount is the contract total less every other payment */
    if (r.site === true) o.site = true;   /* patch ESTPAYFIX: commercial's first payment — on the first day on site */
    if (num(r.inv) > 0) o.inv = Math.min(120, Math.round(num(r.inv)));   /* due N days from its milestone invoice (a home's payment #2: 15) */
    if (r.walk === 'mid' || r.walk === 'final') o.walk = r.walk;   /* asked for at the (mid-job / final) walkthrough */
    if (r.lab === true) o.lab = true;   /* the name is the payment's label ("Deposit", "Balance", "Deductible …") */
    if (r.ded === true && type === 'amt') o.ded = true; if (o.ded && r.need === true) o.need = true;   /* the deductible; need: none on file — never guessed */
    return o;
  });
}
/* the amounts of each row for a contract total — ok: the rows add to 100% of the contract */
function calc(rows, total){
  var R = clean(rows), T = r2(Math.max(0, num(total))), pctSum = 0, fixed = 0, why = '';
  R.forEach(function(r){ if (r.type === 'pct') pctSum = r2(pctSum + r.v); else if (r.type === 'amt' && !r.credit) fixed = r2(fixed + r.v); });
  var rests = R.filter(function(r){ return r.type === 'rest'; }).length;   /* patch ESTPAYFIX */
  var out = R.map(function(r){ return Object.assign({}, r, { base: r.type === 'pct' ? r2(T * r.v / 100) : r2(r.v), less: 0 }); });
  out.forEach(function(r, i){
    if (!r.credit) return;
    var j = -1; for (var k = i + 1; k < out.length; k++) if (out[k].type === 'pct') { j = k; break; }
    r.into = j >= 0 ? out[j].id : ''; if (j >= 0) out[j].less = r2(out[j].less + r.base);
    if (j < 0 && !why) why = 'The deposit (' + money(r.base) + ') is credited toward the next % payment — add a % payment after it.';
  });
  out.forEach(function(r){ r.amount = r2(r.base - r.less); });
  if (rests) { var paid = r2(out.reduce(function(a, r){ return a + (r.type === 'rest' ? 0 : r.amount); }, 0)); out.forEach(function(r){ if (r.type === 'rest') { r.amount = rests === 1 ? r2(T - paid) : 0; r.base = r.amount; } }); }   /* patch ESTPAYFIX: the rest of the contract */
  var sumAll = r2(out.reduce(function(a, r){ return a + (r.credit ? 0 : r.base); }, 0));
  var ok = !!out.length;
  if (!out.length) why = 'Add at least one payment.';
  var exact = T * pctSum / 100 + fixed;   /* the check is on the exact shares (the rounded cents go to the last row) */
  if (rests) { if (rests > 1) { ok = false; why = 'Only one payment can be "the rest" of the contract.'; } else if (T > 0 && exact > T + 0.01) { ok = false; why = 'Payments come to ' + money(r2(exact)) + ' before the balance — ' + money(r2(exact - T)) + ' over.'; } }   /* patch ESTPAYFIX: a fixed amount + the rest is complete */
  else if (T > 0) { if (Math.abs(exact - T) > 0.01) ok = false; }   /* patch ESTPAYFIX (owner 12/10): the check is in dollars — % rows + $ rows + the rest come to the contract total; no "100%" rule, nothing to check before there is a price */
  if (!ok && !why && T > 0) { sumAll = r2(exact); why = 'Payments come to ' + money(sumAll) + ' — ' + (sumAll < T ? money(r2(T - sumAll)) + ' short' : money(r2(sumAll - T)) + ' over') + '.'; }
  out.forEach(function(r){ if (T > 0 && r.amount < -0.004 && ok) { ok = false; why = 'The deposit is more than the payment it is credited against (' + (r.name || r.id) + ').'; } });
  out.forEach(function(r){ if (r.when === 'mark' && !r.name && ok) { ok = false; why = 'Name each milestone (e.g. "drywall hung").'; } });
  if (ok && T > 0 && !rests) {   /* the last non-credit row takes the cents (a "rest" row already does) */
    var last = null; out.forEach(function(r){ if (!r.credit) last = r; });
    var others = r2(out.reduce(function(a, r){ return a + (r === last ? 0 : r.amount); }, 0)); if (last) last.amount = r2(T - others);
  }
  return { ok: ok, why: ok ? '' : why, rows: out, total: T, pctSum: pctSum, fixed: fixed, sum: sumAll, rests: rests, diff: T > 0 ? r2(T - exact) : 0 };
}
function words(name, prep){ var n = s(name); if (!n) return ''; if (/^(at|when|on|upon|after|before|once|by)\b/i.test(n)) return n; return prep + ' ' + n; }
function prepOf(r){ return r.when === 'mark' && !/^the\b|complet|%|mark\b|stage\b|phase\b/i.test(s(r.name)) ? 'when' : 'at'; }
/* "Deposit at signing: $100" · "50% when drywall hung: $4,900 ($5,000 less the $100 deposit)" · "50% at final completion: $5,000" */
function rowText(r, withAmt){   /* patch ESTPAYFIX: + "due within 15 days — we ask for it at the walkthrough" */
  var t0 = rowText0(r, withAmt); return r.inv > 0 ? t0 + ' (due within ' + r.inv + ' days' + (r.walk ? ' — we ask for it at the ' + (r.walk === 'mid' ? 'mid-job' : 'final') + ' walkthrough' : '') + ')' : t0;
}
function rowText0(r, withAmt){
  if (r.walk === 'final' && r.when === 'final' && !(r.inv > 0)) { var hb = (r.type === 'pct' ? pctTxt(r.v) + ' ' : '') + (s(r.name) || 'Balance') + ' due at the final walkthrough'; return withAmt && r.amount != null ? hb + ': ' + money(r.amount) : hb + (r.type === 'amt' ? ': ' + money(r.v) : ''); }   /* owner 12/10: a home under $10,000 */
  if (r.site) { var hs = (r.type === 'amt' ? money(r.v) : pctTxt(r.v)) + ' on the first day on site (start / mobilization)'; return withAmt && r.amount != null ? hs + ': ' + money(r.amount) : hs; }
  if (r.lab || r.type === 'rest') {   /* patch ESTPAYFIX: "Deposit at signing: $100" · "Balance due at completion: $9,900" · "Insurance payment(s) due as the insurance company pays …" */
    var L = s(r.name) || (r.type === 'rest' ? 'Balance' : r.ded ? 'Deductible' : 'Payment'); if (r.need) L = 'Deductible (enter amount)';
    var w = r.when === 'signing' ? ' at signing' : r.when === 'ins' ? ' due as the insurance company pays (each check as it is received: the first / ACV check, then depreciation and supplements)' : r.net > 0 ? ' due Net ' + r.net + ' after completion' : r.when === 'punch' ? ' due at completion (and the punch list)' : r.when === 'final' ? ' due at completion' : ' due ' + words('the milestone', 'at');
    var hd = (r.type === 'pct' ? pctTxt(r.v) + ' ' : '') + L + w;
    if (r.need) return hd;
    if (!withAmt || !(r.amount != null)) return hd + (r.type === 'amt' ? ': ' + money(r.v) : '');
    return hd + ': ' + money(r.amount);
  }
  var nm = words(r.name || (r.when === 'signing' ? 'signing' : r.when === 'mark' ? 'the milestone' : 'final completion'), prepOf(r));
  var head = r.credit ? 'Deposit ' + nm : r.type === 'amt' ? money(r.v) + ' ' + nm : pctTxt(r.v) + (r.dep ? ' deposit ' : ' ') + nm;
  if (r.net > 0) head = (r.credit ? 'Deposit' : r.type === 'amt' ? money(r.v) : pctTxt(r.v)) + ' due Net ' + r.net + ' after ' + (s(r.name).replace(/^(at|when|on|upon|after)\s+/i, '') || 'completion');
  if (r.when === 'punch' && !/punch/i.test(head)) head += ' (and the punch list)';
  if (r.when === 'ins') head = (r.credit ? 'Deposit' : r.type === 'amt' ? money(r.v) : pctTxt(r.v)) + ' when the insurance company pays' + (s(r.name) ? ' (' + s(r.name) + ')' : '');   /* patch ESTPAYFIX */
  if (!withAmt || !(r.amount != null)) return head + (r.credit ? ': ' + money(r.v) : '');
  if (r.credit || r.type === 'amt') return head + ': ' + money(r.amount);
  return head + ': ' + money(r.amount) + (r.less > 0 ? ' (' + money(r.base) + ' less the ' + money(r.less) + ' deposit)' : '');
}
function text(c){ var withAmt = c.total > 0; return c.rows.map(function(r){ return rowText(r, withAmt); }).join(' · '); }
/* what has been invoiced on each row ({ id: dollars }) → the remaining rows moved proportionally to a new total (a change order) */
function adjust(c, invoiced, newTotal){
  invoiced = invoiced || {}; var NT = r2(num(newTotal));
  var done = c.rows.filter(function(r){ return invoiced[r.id] != null; }), left = c.rows.filter(function(r){ return invoiced[r.id] == null && !r.credit; });
  var keep = r2(c.rows.filter(function(r){ return invoiced[r.id] == null && r.credit; }).reduce(function(a, r){ return a + r.amount; }, 0));   /* a deposit not invoiced yet stays its dollars */
  var billed = r2(done.reduce(function(a, r){ return a + num(invoiced[r.id]); }, 0));
  var remOld = r2(left.reduce(function(a, r){ return a + r.amount; }, 0)), remNew = r2(NT - billed - keep);
  var rows = c.rows.map(function(r){ return Object.assign({}, r, invoiced[r.id] != null ? { invoiced: r2(invoiced[r.id]) } : {}); });
  if (!(remOld > 0) || Math.abs(remNew - remOld) < 0.005 || !(remNew >= 0)) return { rows: rows, moved: false, total: NT, billed: billed, remOld: remOld, remNew: remNew };
  var f = remNew / remOld, run = 0, L = rows.filter(function(r){ return left.some(function(x){ return x.id === r.id; }); });
  L.forEach(function(r, i){ var a = i === L.length - 1 ? r2(remNew - run) : r2(r.amount * f); run = r2(run + a); r.was = r.amount; r.amount = a; if (!r.credit) r.base = r2(a + (r.less || 0)); });
  return { rows: rows, moved: true, total: NT, billed: billed, remOld: remOld, remNew: remNew, factor: f };
}
function same(a, b){ return JSON.stringify(clean(a)) === JSON.stringify(clean(b)); }
/* the customer's view: each payment with its state, and what is due next (invoices the customer can see only — never a draft) */
function custView(rows, total, invs, newTotal){
  var c = calc(rows, total); if (!c.rows.length || !(c.total > 0)) return null;
  var by = {}, done = {}; arr(invs).forEach(function(iv){ var ids = arr(iv.drawIds); ids.forEach(function(id){ (by[id] = by[id] || []).push(iv); var l = arr(iv.drawLines).filter(function(x){ return x && x.id === id; })[0]; done[id] = r2((done[id] || 0) + (l ? num(l.amt) : ids.length === 1 ? num(iv.amt) : 0)); }); });
  var R = c.rows; if (num(newTotal) > 0 && Math.abs(num(newTotal) - c.total) > 0.004) { var a = adjust(c, done, newTotal); R = a.rows; c = Object.assign({}, c, { rows: R, total: a.total }); }
  var L = R.map(function(r){
    var iv = by[r.id] || (r.credit && r.into ? [] : []), amt = r.amount, st = 'later', due = '', no = '';
    if (iv.length) { var open = iv.filter(function(x){ return num(x.balance) > 0.004; }); st = open.length ? 'due' : 'paid'; due = s((open[0] || iv[0]).due); no = s((open[0] || iv[0]).number); }
    return { id: r.id, label: rowText(r, true), short: rowText(r, false), amount: amt, state: st, due: due, number: no };
  });
  var up = L.filter(function(x){ return x.state === 'later'; })[0]; if (up) up.state = 'next';   /* the next payment not invoiced yet */
  var nx = L.filter(function(x){ return x.state === 'due'; })[0] || up || null; if (nx) nx = Object.assign({}, nx);
  return { total: c.total, text: text(c), rows: L, next: nx };
}
var API = { DEF: DEF, WHEN: WHEN, FAMILY: FAMILY, familyOf: familyOf, defaults: defaults, clean: clean, calc: calc, text: text, rowText: rowText, adjust: adjust, same: same, custView: custView, money: money, r2: r2 };
if (typeof module === 'object' && module && module.exports) module.exports = API;
