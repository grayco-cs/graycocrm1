/* netlify/functions/_lib/samebuy.js — patch SAMEBUY (owner 12/15: "we should always watch out for if we paid the receipt if it's on our account
   too we can't double pay or double count expenses because of any conflicting tools" + "Also marks any returns").

   ONE purchase can reach the CRM many ways: a store receipt e-mail (any GrayCo mailbox, receipts@), a photo snapped in the app (💳 receipt reader /
   GrayCo Field 🧾 Log Expense), a 📥 dropped file, the QuickBooks sync, a supplier invoice, a supplier's monthly statement line, a company card /
   bank statement line. THE one duplicate check every road uses (same(), find(), sweep()):
     sure  = the same e-mail (mailId) · the same receipt file (SHA-256 / stored ref) with the same amount · the same receipt / order / invoice #
             from the same vendor (amount equal or missing) → "same purchase": linked, never booked or counted twice;
     maybe = the same vendor + the same amount (± tax rounding: a cent or two, or the pre-tax subtotal) + a date within 3 days → flagged for
             the office ("⚠ Same purchase?"), never dropped silently.
   A return / refund (a negative amount) is never "the same" as a purchase (it is linked to it as its return instead).
   Bank / card statements: bankLines(text) reads each line (date, description, amount; refunds / credits negative; payments apart) and
   matchBank(lines, expenses) marks each one ✓ the expense it is / ↩ the return it is / ❓ no receipt — a statement line NEVER makes an expense.

   ONE file, two homes (like suppliers.js): money-mail.js / subinv.js require() it; tools/patch_SAMEBUY.py inlines the same text in index.html as
   <script id="gc-patch-samebuy"> → window._gcSameBuy (the 📧 Receipts screen's ⚠ Same purchase? list and the CRM's same-purchase sweep). Pure: no I/O. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[−–]/g, '-'), neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /CR$/i.test(t); var n = parseFloat(t.replace(/[^0-9.]/g, '')); return isFinite(n) ? (neg ? -n : n) : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function ymd(t){ var m; t = s(t); if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); return ''; }
function days(a, b){ var x = Date.parse(s(a).slice(0, 10)), y = Date.parse(s(b).slice(0, 10)); return isFinite(x) && isFinite(y) ? Math.abs(Math.round((y - x) / 864e5)) : NaN; }
/* an invoice / ticket / order number however it is printed ("INV# 0012345-00" = "12345"; "H0101-202020" = "H0101202020") */
function invKey(v){ var k = s(v).toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-0{1,3}$/, '').replace(/-/g, ''); k = k.replace(/^([A-Z]*)0+(\d)/, '$1$2'); return k.length >= 3 && /\d/.test(k) ? k : ''; }
var STORES = [[/home\s*depot|homedepot|\bthd\b/i, 'homedepot'], [/\blowe'?s\b/i, 'lowes'], [/farrell[\s-]*calhoun/i, 'farrell'], [/\bferguson\b(?!\s+r(?:oa)?d\b)/i, 'ferguson'], [/sherwin/i, 'sherwin'],
  [/abc\s*supply|abcsupply/i, 'abc'], [/srs\s*distribution/i, 'srs'], [/\bbeacon\b/i, 'beacon'], [/84\s*lumber/i, '84lumber'], [/gulf\s*eagle/i, 'gulfeagle'], [/menards/i, 'menards'], [/walmart|wal-mart/i, 'walmart'], [/amazon|amzn/i, 'amazon']];
var STOP = /^(the|inc|llc|co|company|corp|supply|supplies|store|stores|pro|of|and|usa|us|online|com|www|pos|purchase|debit|credit|card|sq|tst|paypal)$/;
/* a vendor however it is written → one key ("THE HOME DEPOT #0999" = "Home Depot Pro" = "homedepot") */
function vendorKey(v){
  var t = s(v); if (!t) return '';
  for (var i = 0; i < STORES.length; i++) if (STORES[i][0].test(t)) return STORES[i][1];
  var w = low(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(x){ return x.length >= 3 && !STOP.test(x) && !/^\d+$/.test(x); });
  return w.slice(0, 2).join(' ');
}
function vendorSame(a, b){ if (!a || !b) return false; if (a === b) return true; var x = a.split(' ')[0], y = b.split(' ')[0]; return x.length >= 4 && x === y; }
function fileKey(v){ var t = s(v); var m = /([0-9a-f]{64})/i.exec(t); return m ? low(m[1]) : (/^sb:|^https?:/.test(t) ? t : ''); }
/* any record (an expense, an e-mailed receipt's read, a statement line) → what the check compares */
function norm(e){
  e = e || {};
  var r = e.si && e.si.read ? e.si.read : e.read && typeof e.read === 'object' ? e.read : {};
  var amt = e.amt != null && s(e.amt) !== '' ? num(e.amt) : e.amount != null && s(e.amount) !== '' ? num(e.amount) : num(r.total);
  if (e.isReturn === true || e.ret) amt = -Math.abs(amt);
  var nos = [e.invNum, e.ticketNo, e.ref, e.orderNo, e.receiptNo, e.invoiceNumber, e.invNo, r.invoiceNumber, e.sup && e.sup.invoiceNo, e.sup && e.sup.orderNo].map(invKey).filter(function(k, i, l){ return k && l.indexOf(k) === i; });
  var files = [e.receipt, e.sha, e.srcSha, e.fileData].concat(arr(e.files).map(function(f){ return f.sha || f.ref; })).map(fileKey).filter(function(k, i, l){ return k && l.indexOf(k) === i; });
  return { id: s(e.id), vendor: vendorKey(e.vendor || e.payee || e.sub || e.aiVendor || r.vendor || e.fromName || e.desc), amt: Math.round(amt * 100) / 100, date: ymd(e.date || r.invoiceDate || e.at), nos: nos, files: files,
    mailId: s(e.mailId || (/^MM-/.test(s(e.id)) ? e.id : '')), ret: amt < 0 };
}
/* amounts that are the same purchase: equal within 2¢, or one is the pre-tax subtotal of the other (5–10% sales tax) */
function amtClose(a, b){
  var x = Math.abs(num(a)), y = Math.abs(num(b)); if (!(x > 0) || !(y > 0)) return false;
  if (Math.abs(x - y) <= 0.02) return true;
  var hi = Math.max(x, y), lo = Math.min(x, y), r = hi / lo; return r >= 1.05 && r <= 1.10 && hi - lo <= 500;
}
/* two records → { level: 'sure' | 'maybe' | '', why } */
function same(a0, b0){
  var a = a0 && a0.nos ? a0 : norm(a0), b = b0 && b0.nos ? b0 : norm(b0), no = { level: '', why: '' };
  if (!a.id && !b.id) return no; if (a.id && a.id === b.id) return no;
  if ((a.amt < 0) !== (b.amt < 0) && a.amt && b.amt) return no;   /* a return is never the purchase itself */
  if (a.mailId && a.mailId === b.mailId) return { level: 'sure', why: 'booked from the same e-mail' };
  var eqAmt = !a.amt || !b.amt || Math.abs(Math.abs(a.amt) - Math.abs(b.amt)) <= 0.02;
  var f = a.files.filter(function(k){ return b.files.indexOf(k) >= 0; })[0];
  if (f && eqAmt) return { level: 'sure', why: 'the same receipt file' };
  var n = a.nos.filter(function(k){ return b.nos.indexOf(k) >= 0; })[0];
  var vs = vendorSame(a.vendor, b.vendor);
  if (n && (vs || !a.vendor || !b.vendor) && (eqAmt || amtClose(a.amt, b.amt))) return { level: 'sure', why: 'the same receipt / invoice # ' + n };
  if (vs && amtClose(a.amt, b.amt) && days(a.date, b.date) <= 3) return { level: 'maybe', why: 'the same vendor, amount' + (Math.abs(Math.abs(a.amt) - Math.abs(b.amt)) > 0.02 ? ' (± tax)' : '') + ' and date' };
  return no;
}
var DEADST = /^(void|voided|deleted|denied|rejected|archived|duplicate)$/i;
function live(e){ return e && s(e.id) && e.deleted !== true && e._deleted !== true && e.archived !== true && !e._dupOf && !DEADST.test(s(e.status)) && !/^(payment|mpo|cardpayment|income)$/i.test(s(e.type)); }
/* item vs a list of expenses → { sure: { id, why } | null, maybe: [{ id, why }] } */
function find(item, list){
  var a = norm(item), out = { sure: null, maybe: [] };
  arr(list).forEach(function(e){ if (!live(e)) return; var r = same(a, norm(e)); if (r.level === 'sure' && !out.sure) out.sure = { id: s(e.id), why: r.why }; else if (r.level === 'maybe') out.maybe.push({ id: s(e.id), why: r.why }); });
  return out;
}
/* ── patch PMEXP (owner 12/23: "he can type it directly in or he can add the pdf in that expense, we want system to auto match but he can manual
   enter it too"): an expense a PERSON put on the job and the copy that comes in BY ITSELF (e-mailed / texted receipt, card or bank charge,
   import) are one purchase: the same store, within 5 days, the same amount (a typed whole-dollar amount matches its cents). The person's own
   entry stays on its job and takes the automatic one's exact amount, receipt and numbers; the automatic one is archived, linked, never counted.
   One of each kind (mail, card) per entry. Not matched: two different jobs, two different receipt numbers, a return, "pay me back" on a company
   charge — those stay for the office. ── */
function byHand(e){ return !!e && !s(e.mailId) && (e.typed === true || low(e.source) === 'field'); }
function kindOf(e){
  if (!e || byHand(e)) return '';
  var src = low(e.source), by = low(e.by);
  if (s(e.mailId) || /^(email|bulkdrop|text|sms|mms)/.test(src)) return 'mail';
  if (s(e.ccRef) || s(e.cardId) || /^(cc|card|bank|statement|qb|quickbooks|import|csv)/.test(src) || /cc import|card import|statement|quickbooks/.test(by)) return 'card';
  return '';
}
/* the entry a person made (h) and an automatic copy (a) → { kind, why, diff } or null */
function handMatch(h, a){
  var k = kindOf(a); if (!k || !byHand(h) || s(h.id) === s(a.id)) return null;
  if (arr(h.sameAs).some(function(x){ return x.hand && x.kind === k; })) return null;
  if (strs(h.notSameAs).indexOf(s(a.id)) >= 0 || strs(a.notSameAs).indexOf(s(h.id)) >= 0) return null;
  if (s(h.pid) && s(a.pid) && s(h.pid) !== s(a.pid)) return null;
  if (h.paidOwn === true && k === 'card') return null;
  var x = norm(h), y = norm(a);
  if (!(x.amt > 0) || !(y.amt > 0) || !vendorSame(x.vendor, y.vendor) || !(days(x.date, y.date) <= 5)) return null;
  if (x.nos.length && y.nos.length && !x.nos.some(function(n){ return y.nos.indexOf(n) >= 0; })) return null;
  var d = Math.abs(x.amt - y.amt), round = h.typed === true && h.aiRead !== true && Math.abs(x.amt - Math.round(x.amt)) < 0.001 && d < 1;
  if (d > 0.02 && !round) return null;
  return { kind: k, diff: d, gap: days(x.date, y.date), why: 'the same store, amount and date as the one ' + (s(h.by) || 'a person') + ' put on the job' };
}
function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null && typeof x !== 'object'; }).map(s) : []; }
var FILL = ['po', 'pid', 'projName', 'files', 'invNum', 'ticketNo', 'orderNo', 'dueDate', 'paidWith', 'cardType', 'cardLast4', 'payMethod', 'supAcct', 'tax', 'ccRef', 'cardId', 'receivedBy', 'subCategory', 'woId', 'postedBy'];
function blank(v){ return v == null || v === '' || v === 'unknown' || (Array.isArray(v) && !v.length); }
/* the person's entry with the automatic copy's details (nothing the person entered is lost: amtTyped) */
function join(h, a, m, at){
  var o = Object.assign({}, h), ya = num(a.amt != null ? a.amt : a.amount);
  FILL.forEach(function(k){ if (blank(o[k]) && !blank(a[k])) o[k] = a[k]; });
  if (!s(h.receiptRef) && !blank(a.receipt)) { o.receipt = a.receipt; if (typeof a.receipt === 'string') o.receiptRef = a.receipt; o.receiptName = s(a.receiptName) || s(h.receiptName); }
  if (ya > 0 && Math.abs(ya - num(h.amt)) > 0.004) { o.amtTyped = num(h.amt); o.amt = Math.round(ya * 100) / 100; }
  if (/^paid$/i.test(s(a.status)) && /^(approved|pending|)$/i.test(s(h.status))) o.status = a.status;
  o.sameAs = arr(h.sameAs).concat([{ id: s(a.id), why: m.why, at: at, hand: true, kind: m.kind }]).slice(-20); o.updatedAt = at;
  return o;
}
/* "not the same" after all: the person's entry gets its own amount back */
function unjoin(h, id, at){
  var o = Object.assign({}, h, { sameAs: arr(h.sameAs).filter(function(x){ return s(x.id) !== s(id); }), updatedAt: at });
  if (h.amtTyped != null && !o.sameAs.some(function(x){ return x.hand; })) { o.amt = h.amtTyped; delete o.amtTyped; }
  return o;
}
/* the pairs in a list, the closest first → [{ id: the automatic one, keep: the person's, why, hand, kind }] */
function handPairs(list){
  var L = arr(list).filter(live), H = L.filter(byHand), A = L.filter(function(e){ return !!kindOf(e); }), all = [], used = {}, out = [];
  if (!H.length || !A.length) return out;
  H.forEach(function(h){ A.forEach(function(a){ var m = handMatch(h, a); if (m) all.push({ id: s(a.id), keep: s(h.id), why: m.why, hand: true, kind: m.kind, sc: m.diff * 100 + m.gap }); }); });
  all.sort(function(x, y){ return x.sc - y.sc; }).forEach(function(p){ if (used[p.id] || used[p.keep + '|' + p.kind]) return; used[p.id] = used[p.keep + '|' + p.kind] = 1; out.push(p); });
  return out;
}
/* every live expense against the others: the LATER copy of a sure pair is archived (kept, linked to the first: _dupOf), a maybe pair flagged.
   A pair a person marked "not the same" (e.notSameAs) is left alone. → { archive: [{ id, keep, why }], flag: [{ id, other, why }] } */
function order(e){ return s(e.enteredAt || e.createdAt || e.addedAt || e.at || e.date) + '|' + s(e.id); }
function sweep(list){
  var L = arr(list).filter(live).sort(function(a, b){ return order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0; });
  var N = L.map(norm), gone = {}, out = { archive: [], flag: [] }, flagged = {};
  handPairs(L).forEach(function(p){ gone[p.id] = 1; out.archive.push(p); });   /* patch PMEXP */
  var IX = Object.create(null), DAY = N.map(function(n){ var t = Date.parse(n.date); return isFinite(t) ? Math.round(t / 864e5) : null; });   /* patch OPENFAST: only the ones that can be the same */
  function keys(n, d){ var k = n.nos.map(function(x){ return 'n' + x; }).concat(n.files.map(function(x){ return 'f' + x; })); if (n.mailId) k.push('m' + n.mailId); var v = n.vendor.split(' ')[0]; if (v && d !== null) k.push('v' + v + '|' + d); return k; }
  N.forEach(function(n, i){ keys(n, DAY[i]).forEach(function(k){ (IX[k] = IX[k] || []).push(i); }); });
  function near(i){ var n = N[i], d = DAY[i], v = n.vendor.split(' ')[0], ks = keys(n, null), got = {}, o = []; if (v && d !== null) for (var x = d - 3; x <= d + 3; x++) ks.push('v' + v + '|' + x);
    ks.forEach(function(k){ (IX[k] || []).forEach(function(j){ if (j > i && !got[j]) { got[j] = 1; o.push(j); } }); }); return o.sort(function(a, b){ return a - b; }); }
  for (var i = 0; i < L.length; i++) {
    if (gone[N[i].id]) continue;
    for (var C = near(i), q = 0; q < C.length; q++) {
      var j = C[q]; if (gone[N[j].id]) continue;
      var not = [].concat(L[i].notSameAs || [], L[j].notSameAs || []).map(s);
      if (not.indexOf(N[i].id) >= 0 || not.indexOf(N[j].id) >= 0) continue;
      var r = same(N[i], N[j]);
      if (r.level === 'sure') { gone[N[j].id] = 1; out.archive.push({ id: N[j].id, keep: N[i].id, why: r.why }); }
      else if (r.level === 'maybe' && !flagged[N[j].id]) { flagged[N[j].id] = 1; if (s(L[j].maybeDupOf) !== N[i].id) out.flag.push({ id: N[j].id, other: N[i].id, why: r.why }); }   /* patch SAMEBUY3: the first look-alike, and it stays (three of a kind were re-saved for ever) */
    }
  }
  return out;
}

/* ── bank / company card statements ── */
var PAYLINE = /\b(payment\s*(-|–)?\s*thank\s*you|autopay|payment\s+received|online\s+payment|balance\s+forward|previous\s+balance|new\s+balance|interest\s+charge|minimum\s+payment|beginning\s+balance|ending\s+balance|total\s+(purchases|credits|payments))\b/i;
var REFUND = /\b(refund|return|credit|reversal|merchandise\s+credit)\b/i;
/* text → [{ date, desc, amount (refunds / credits negative), refund, payment }] */
function bankLines(text){
  var out = [];
  s(text).split(/\r?\n/).forEach(function(raw){
    var t = s(raw); if (!t) return;
    var dm = /^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})\s+(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s+)?(.+?)\s+(-?\(?\$?\s?-?[\d,]+\.\d{2}\)?(?:\s?CR)?)\s*$/i.exec(t);
    if (!dm) return;
    var desc = s(dm[2]), amt = num(dm[3]), refund = amt < 0 || /CR\s*$/i.test(dm[3]) || REFUND.test(desc), payment = PAYLINE.test(desc);
    if (refund) amt = -Math.abs(amt);
    var d = dm[1]; if (/^\d{1,2}\/\d{1,2}$/.test(d)) d = d + '/' + new Date().getFullYear();
    out.push({ date: ymd(d), desc: desc.slice(0, 120), amount: Math.round(amt * 100) / 100, refund: refund && !payment, payment: payment });
  });
  return out.slice(0, 400);
}
/* each line → { status: 'match' | 'refund' | 'none' | 'refund-none' | 'payment', expId, why } — never an expense of its own */
function matchBank(lines, expenses){
  var used = {}, L = arr(expenses).filter(live);
  return arr(lines).map(function(l){
    var o = Object.assign({}, l);
    if (l.payment) { o.status = 'payment'; o.why = 'a payment to the card / bank (not a purchase)'; return o; }
    var lv = vendorKey(l.desc), best = null, bestScore = 0;
    L.forEach(function(e){
      if (used[e.id]) return; var n = norm(e);
      if ((n.amt < 0) !== (l.amount < 0)) return;
      if (Math.abs(Math.abs(n.amt) - Math.abs(l.amount)) > 0.02) return;
      var dd = days(n.date, l.date); if (!(dd <= 5)) return;
      var sc = 50 + (vendorSame(lv, n.vendor) ? 40 : 0) + (5 - dd);
      if (sc > bestScore) { best = e; bestScore = sc; }
    });
    if (best && bestScore >= 50) {
      used[best.id] = 1; o.expId = s(best.id);
      o.status = l.amount < 0 ? 'refund' : 'match';
      o.why = (l.amount < 0 ? '↩ the return already in the CRM' : '✓ matches the receipt / expense already in the CRM') + (bestScore >= 90 ? '' : ' (same amount and date — check the vendor)');
      o.sure = bestScore >= 90;
    } else { o.status = l.amount < 0 ? 'refund-none' : 'none'; o.why = l.amount < 0 ? '❓ a refund / credit with no return in the CRM' : '❓ no receipt in the CRM for this charge'; }
    return o;
  });
}

var API = { norm: norm, same: same, find: find, sweep: sweep, handMatch: handMatch, handPairs: handPairs, join: join, unjoin: unjoin, byHand: byHand, live: live, amtClose: amtClose, vendorKey: vendorKey, invKey: invKey, bankLines: bankLines, matchBank: matchBank };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcSameBuy = API;
})(typeof window !== 'undefined' ? window : this);
