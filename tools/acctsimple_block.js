/*__GC_PATCH_ACCTSIMPLE__ (owner 12/4: "so many shiny buttons on accounting can it be easier to use does everything work are we having issues,
  its important for office she will be entering pdfs and csvs from quickbooks and what she enters need to automatically match" · "all of
  accounting should be automatically matching in every way possible and approvals from office is double checking and fixing mistakes" ·
  "doesnt make sense why its here this is a sub" (the monthly-statement overlay) · "how do i get these in crm automatically" (statements)).
  1. ONE SIMPLE TOP on Accounting (admins, the office, accounting roles — by role): ⬆ Upload from QuickBooks · Needs a match (N) ·
     Money in / Payments · Invoices · Bills · More tools ▾. Every other button (the section tabs, the card / bank imports, supplier
     statements, lump-sum payments, vendor accounts, Classic screens, CSV / Print, Drop invoices & receipts …) is under More tools,
     closed by default and remembered per person on this computer. Nothing is removed; the duplicate "🧾 Supplier statement" button is
     shown once. Light header (no navy).
  2. ⬆ UPLOAD FROM QUICKBOOKS — a PDF or a CSV / Excel; the kind is found by itself:
       Invoice List · Transaction List (by date / by customer / by vendor) · Customer payments · Bill List · Unpaid Bills · P&L Detail
       → the QuickBooks importer's own reader + matcher (patch QBCSV: window._gcQbMatch) and its save (window._gcQbCsvImport.apply);
       A/R Aging Summary → each customer's balance vs the CRM's open QuickBooks invoices (INVLINK: on past jobs only QuickBooks invoices
       are owed) — differences wait in Needs a match; Profit and Loss → read only (nothing to match); a supplier STATEMENT (PDF / CSV)
       → a draft in 🧾 Supplier statements (never a new cost); a QuickBooks INVOICE PDF → the same matcher as an Invoice List row;
       any other PDF (a bill, a receipt) → 📥 Drop invoices & receipts.
     Each record: HIGH confidence (a record by its QuickBooks # / key, a payment that fits its invoice, a job by PO / address / job name /
     the customer's only job, a rule learned from the office) → applied by itself and listed in ✓ Auto-matched (review) with the reason
     and ✓ Looks right · ✎ Fix · ↩ Undo. Anything else → Needs a match with the best suggestion: ✓ Confirm · Pick another. Never
     applied by itself: a payment larger than what its invoice still owes, a payment with no invoice, a record on a past / closed job,
     a cost the CRM already has (the importer's own duplicate check), a value a person typed (the importer keeps it, ⚠). The same file
     again changes nothing (QuickBooks keys). Nothing is deleted: Undo archives what it made and puts changed values back.
  3. NEEDS A MATCH — ONE list: the uploads' rows, A/R aging differences, statement lines with no job, bills that look like a monthly
     statement (inline — no overlay; only suppliers / card accounts that send statements, never a sub, an exact sum of 2+ open bills
     of that vendor dated in the statement's month; "It is a real separate bill" is kept per bill for good), plus the counts waiting in
     the other review lists (To match, ⚠ Needs a look, 📥 Needs a job) one tap away.
  4. LEARNED: ✎ Fix and Pick another remember "<name> → <job>" (gc_kv gc_acct_rules, + the importer's memo → job list): next time
     the same customer / vendor goes to that job by itself.
  5. SUPPLIER STATEMENTS BY E-MAIL: invoices@ keeps a statement as kind 'statement' (netlify/functions/_lib/stmt-read.js); here it
     becomes a draft statement ("📧 from e-mail <date>"; an upload says "⬆ upload"). Admins list the vendor e-mails that send
     statements (gc_kv gc_stmt_senders).
  Records: gc_kv gc_acct_needs · gc_acct_auto · gc_acct_rules · gc_acct_notstmt · gc_stmt_senders. No timers that reach the cloud: the
  shared lists are read when Accounting opens (at most once a minute) and when a list is opened. No pop-ups (no alert / confirm).
  API: window._gcAcctSimple = { open(view), upload(file), needs(), auto(), confirm(id, pick), undo(id), ok(id), fix(id, pid), core }
       window._gcAcctSimpleCore (pure: detect, aging, invoicePdf, stmtVendor, tier …) */
(function(W, D){
'use strict';
if (W.__GC_PATCH_ACCTSIMPLE__) return; W.__GC_PATCH_ACCTSIMPLE__ = true;

/* ═════════════════════════════ THE RULES (pure) ═════════════════════════════ */
var CORE = (function(){
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[−–]/g, '-'), neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /^\$-/.test(t) || /CR$/i.test(t); var n = parseFloat(t.replace(/CR$/i, '').replace(/[^0-9.]/g, '')); return isFinite(n) ? (neg ? -n : n) : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function c(v){ return Math.round(num(v) * 100); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function nk(v){ return low(v).replace(/&amp;/g, '&').replace(/['‘’`]/g, '').replace(/&/g, ' and ').replace(/\b(llc|l l c|inc|incorporated|co|company|corp|corporation|ltd|the|pllc|lp|construction|contracting|services)\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(t){ var m; t = s(t);
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
  if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; if (+m[1] > 12 || +m[2] > 31) return ''; return y + '-' + p2(m[1]) + '-' + p2(m[2]); }
  var M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  if ((m = /\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(t)) && M[low(m[1])]) return m[3] + '-' + p2(M[low(m[1])]) + '-' + p2(m[2]);
  return ''; }
function addDays(d, n){ var t = Date.parse(d + 'T12:00:00'); if (!isFinite(t)) return ''; var x = new Date(t + n * 864e5); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
/* the first lines of a file (its title) → what it is */
function headOf(text){ return s(text).replace(/^﻿/, '').split(/\r?\n/).slice(0, 8).join(' \n ').replace(/"/g, ''); }
var STMT_WORDS = /\bstatement\s+(date|of\s+account|period|no\.?|number|#)|\bbalance\s+forward|\bprevious\s+balance/i;
function invLines(text){ var n = 0, seen = {}; s(text).split(/\r?\n/).forEach(function(l){ var d = /\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d\d-\d\d)\b/.exec(l); if (!d) return; if (!/\d{1,3}(,\d{3})*\.\d{2}/.test(l)) return; var m = /\b([A-Z]{0,3}-?\d{4,}(?:-\d{1,3})?)\b/i.exec(l.replace(d[0], ' ').replace(/\(?-?\$?\d{1,3}(,\d{3})*\.\d{2}\)?/g, ' ')); if (m && !seen[m[1]]) { seen[m[1]] = 1; n++; } }); return n; }
/* kind: 'aging' | 'pl' | 'statement' | 'unpaid' | 'qb' (a QuickBooks transaction report) | 'invoicepdf' | 'other' */
function detect(text, o){
  o = o || {}; var h = low(headOf(text)), t = s(text);
  if (o.pdf) {
    if ((STMT_WORDS.test(t) || /^\s*statement\b/im.test(t.slice(0, 800))) && invLines(t) >= 2) return 'statement';
    if (/\binvoice\b/i.test(t) && /\b(bill\s+to|invoice\s*(#|no\.?|number))/i.test(t) && /\b(balance\s+due|total|amount\s+due)\b/i.test(t)) return 'invoicepdf';
    return 'other';
  }
  if (/a\/r aging summary|accounts receivable aging summary|customer balance summary/.test(h)) return 'aging';
  if (/profit (and|&) loss/.test(h) && !/detail/.test(h)) return 'pl';
  if (/\bstatement\b/.test(h) && !/transaction|invoice list|bill list|profit/.test(h)) return 'statement';
  if (/unpaid bills|vendor balance detail|a\/p aging detail/.test(h)) return 'unpaid';
  return 'qb';
}
/* A/R Aging Summary / Customer Balance Summary: [{ name, total }] */
function aging(text, parseCsv){
  var rows = parseCsv(text), hi = -1;
  for (var i = 0; i < Math.min(rows.length, 15); i++) { var r = rows[i].map(low); if (r.indexOf('total') >= 0 && (r.some(function(x){ return /current|1 ?- ?30|balance/.test(x); }) || r.filter(Boolean).length >= 2)) { hi = i; break; } }
  if (hi < 0) return { error: 'No "Total" column found on the aging report.', rows: [] };
  var head = rows[hi].map(low), ti = head.lastIndexOf('total'), out = [];
  for (var j = hi + 1; j < rows.length; j++) {
    var r2_ = rows[j], name = s(r2_[0]); if (!name || /^total\b/i.test(name) || /^(\w+day,|\d{1,2}:\d\d)/i.test(name)) continue;
    var v = s(r2_[ti]); if (v === '') continue;
    out.push({ name: name.replace(/\s*\(deleted\)$/i, ''), total: r2(num(v)) });
  }
  return { rows: out };
}
/* a QuickBooks invoice PDF (GrayCo's own invoice as QuickBooks prints it) → one Invoice List row */
function invoicePdf(text){
  var t = s(text).replace(/\r/g, ''), L = t.split('\n').map(s).filter(Boolean), m;
  var num_ = (m = /invoice\s*(?:#|no\.?|number)\s*:?\s*([A-Z0-9-]{2,})/i.exec(t)) ? m[1] : '';
  if (!num_) { for (var i = 0; i < L.length; i++) if (/^invoice\s*(#|no\.?|number)?\s*:?$/i.test(L[i]) && /^[A-Z0-9-]{2,}$/i.test(L[i + 1] || '')) { num_ = L[i + 1]; break; } }
  var date = (m = /(?:^|\n|\s)date\s*:?\s*([0-9\/.-]{8,10}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})/i.exec(t)) ? ymd(m[1]) : '';
  var due = (m = /due\s+date\s*:?\s*([0-9\/.-]{8,10}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})/i.exec(t)) ? ymd(m[1]) : '';
  if (!date) { var dd = /\b(\d{1,2}\/\d{1,2}\/\d{4})\b/.exec(t); if (dd) date = ymd(dd[1]); }
  var bi = -1; for (var k = 0; k < L.length; k++) if (/^bill\s+to\b/i.test(L[k])) { bi = k; break; }
  var name = '', addr = '';
  if (bi >= 0) { var after = s(L[bi].replace(/^bill\s+to\s*:?/i, '')); var pick = after ? [after].concat(L.slice(bi + 1, bi + 4)) : L.slice(bi + 1, bi + 5); pick = pick.filter(function(x){ return !/^(ship\s+to|invoice|date|due|terms|p\.?o\.?)\b/i.test(x); }); name = s(pick[0]); addr = pick.slice(1, 3).filter(function(x){ return /\d/.test(x); }).join(', '); }
  var amt = function(re){ var mm = re.exec(t); return mm ? r2(num(mm[1])) : null; };
  var total = amt(/\btotal\s*:?\s*\$?\s*([\d,]+\.\d{2})/i), bal = amt(/balance\s+due\s*:?\s*\$?\s*([\d,]+\.\d{2})/i);
  var ship = (m = /ship\s+to\s*:?\s*\n?([^\n]+\n?[^\n]*)/i.exec(t)) ? s(m[1]).replace(/\n/g, ', ') : '';
  var po = (m = /\b(?:p\.?o\.?|job)\s*(?:#|no\.?|number)?\s*:?\s*([A-Z]{1,3}-?\d{3,})/i.exec(t)) ? m[1] : '';
  var memo = [po ? 'PO ' + po : '', ship || addr].filter(Boolean).join(' - ');
  if (!num_ || !(total || bal)) return null;
  return { kind: 'invoice', qbType: 'Invoice', date: date, num: num_, name: name, cust: '', memo: memo, desc: '', account: '', klass: '', amount: r2(total != null ? total : bal), open: bal != null ? bal : null, due: due, status: '', address: addr, qbId: '', voided: false, lines: [], side: 'income' };
}
/* ── the monthly-statement check: only suppliers / card accounts that send statements, never a sub (owner 12/4) ── */
var CARD_RE = /\b(visa|mastercard|amex|american express|discover|credit card|card services|capital one|chase card|citi ?card)\b/i;
var SUPPLIER_RE = /\b(supply|supplies|supplier|lumber|building materials?|materials?|hardware|home depot|lowe'?s|menards|abc supply|beacon|srs|84 lumber|ferguson|sherwin|rental|wholesale|distribut)/i;
function isSubName(name, d){
  var k = nk(name); if (!k) return false;
  var SM = d && d.subMatch;
  /* the CRM's subs list also carries the suppliers / vendors (isSub false, "Supplier") — those are not subs */
  var SUBS = arr(d && d.subs).filter(function(x){ return !(x.isSub === false || x.supplier === true || /supplier|vendor|store|card/i.test(s(x.cat) + ' ' + s(x.type) + ' ' + s(x.kind) + ' ' + s(x.payeeType))); });
  return SUBS.some(function(x){
    if (x.archived && x.mergedInto) return false;
    var names = [x.name, x.company, x.dba].concat(Array.isArray(x.aliasNames) ? x.aliasNames : []).concat(arr(x.subMerges).map(function(m){ return m.name; }));
    if (names.some(function(n){ return n && nk(n) === k; })) return true;
    if (SM && SM.normCo) { var a = SM.normCo(name); return !!a && names.some(function(n){ return n && SM.normCo(n) === a; }); }
    return false;
  }) || (SM && SM.match ? (function(){ try { var r = SM.match({ company: name }, SUBS); return r && r.kind === 'strong'; } catch (e) { return false; } })() : false);
}
function vendorRec(name, d){ var k = nk(name); return arr(d && d.vendors).filter(function(v){ return nk(v.name || v.company) === k; })[0] || null; }
/* d = { subs, vendors, subMatch, isSupplierInv(r) } */
function stmtVendor(r, d){
  if (!r || !/^(sub|supplier)$/i.test(s(r.type))) return false;
  var name = s(r.sub || r.vendor || r.payee).replace(/&amp;/g, '&'); if (!name) return false;
  if (isSubName(name, d)) return false;                                         /* a sub bills per job: equal sums are a coincidence */
  var v = vendorRec(name, d);
  if (v && (v.isSub === true || /\bsub/i.test(s(v.type)))) return false;
  if (v && v.sendsStatements === true) return true;
  if (CARD_RE.test(name)) return true;
  var supplierBill = /supplier/i.test(s(r.payeeType)) || r.isSupplier === true;
  try { if (!supplierBill && d && typeof d.isSupplierInv === 'function') supplierBill = !!d.isSupplierInv(r); } catch (e) {}
  if (!supplierBill && !v) return SUPPLIER_RE.test(name);                       /* a name nobody knows: only if it reads like a supplier ("… Lumber Supply"), never a plain company name */
  return supplierBill || SUPPLIER_RE.test(name + ' ' + s(v && (v.cat || v.type || v.trade)));
}
/* an exact sum (to the cent) of 2+ open bills of the same vendor, dated in the statement's month (35 days up to its date) */
function exactSubset(target, items){
  if (items.length < 2 || items.length > 14) return null;
  var T = c(target), n = items.length;
  for (var m = 1; m < (1 << n); m++) { if ((m & (m - 1)) === 0) continue; var sum = 0, pick = []; for (var i = 0; i < n; i++) if (m & (1 << i)) { sum += c(items[i].open); pick.push(items[i]); } if (sum === T) return pick; }
  return null;
}
/* ── the confidence tier of one planned importer row ── */
var HIGH = 70;
/* patch MATCHOK (owner 12/8: "no guessing to match"): a row is applied by itself only when its job is CERTAIN — its job number / PO,
   an exact QuickBooks invoice #, the invoice it pays, a rule the office approved, or a person's pick. A job name, the customer's only
   job, a learned name → job or a remembered memo waits as a question with that job suggested. A payment: only when it names its invoice. */
var SURE_HOW = /^(po|qbnum|jobnum|invnum|invoice|approved|picked|manual|address|claim|linejob)$/;   /* QBJOB: + an address of exactly one job, a claim number, the job picked on the line */
function sure(row){ return !!row.picked || SURE_HOW.test(s(row.match && row.match.how)); }
function poKey(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function payNum(row){ var rec = row.rec || {}, t = row.payRow ? row.payRow.rec : row.target; if (!t) return false; var tn = [t.num, t.invNum, t.qbNum].map(poKey).filter(Boolean), ref = poKey(rec.invRef), n = poKey(rec.num); return (!!ref && tn.indexOf(ref) >= 0) || (!!n && tn.indexOf(n) >= 0); }
function tier(row, o){
  o = o || {}; var a = row.action, rec = row.rec || {}, conf = num(row.match && row.match.conf);
  if (a === 'same' || a === 'dup') return { t: 'have' };
  if (a === 'skip') return row.over ? { t: 'need', why: s(row.becomes).replace(/^⚠\s*(left out — )?/, '').replace(/ — check it in Needs a match$/, '') } : { t: 'left', why: s(row.becomes) };
  var past = function(pid){ return !!pid && typeof o.pastJob === 'function' && o.pastJob(pid); };
  if (a === 'pay' || a === 'billpay') {
    if (a === 'pay' && row.reflected) return { t: 'auto' };   /* already counted from the Invoice List: only remembers it */
    if (a === 'pay' && !row.picked && !payNum(row)) return { t: 'need', why: 'the payment names no invoice number — which invoice is it for?' };   /* patch MATCHOK */
    if (a === 'pay' && row.payRow && !row.target) {   /* pays an invoice made from this same file */
      var pr = row.payRow.rec || {}, prOpen = pr.open != null ? num(pr.open) : num(pr.amount);
      if (c(rec.amount) > c(prOpen)) return { t: 'need', why: 'the payment is more than invoice #' + s(pr.num) + ' owes' };
      if (past(row.payRow.pid)) return { t: 'need', why: 'a past job: only QuickBooks invoices count there' };
      return { t: 'auto', after: row.payRow };
    }
    var t = row.target || {}, amtIn = row.extra != null ? num(row.extra) : num(rec.amount);
    if (a === 'pay' && c(amtIn) > c(o.openOf ? o.openOf(t) : amtIn)) return { t: 'need', why: 'the payment is more than the invoice still owes' };
    if (past(t.pid) && !(o.isQB && o.isQB(t))) return { t: 'need', why: 'a past job: only QuickBooks invoices count there' };
    return { t: 'auto' };
  }
  if (a === 'update') {
    if (row.set && row.set.pid && !sure(row)) return { t: 'auto', dropPid: true, why: 'the job is not certain' };   /* patch MATCHOK (was: conf < HIGH) */
    return { t: 'auto' };
  }
  if (a === 'new') {
    if (row.make === 'income') return { t: 'need', why: 'a payment with no open invoice to put it on' };
    if (!row.pid) return { t: 'need', why: s(row.match && row.match.why) || 'no job found' };
    if (!sure(row)) return { t: 'need', why: 'not sure of the job (' + s(row.match && row.match.why) + ')' };   /* patch MATCHOK (was: conf < HIGH) */
    if (past(row.pid)) return { t: 'need', why: 'the job is closed / past — check it first' };
    return { t: 'auto' };
  }
  return { t: 'need', why: s(row.becomes) || 'not sure' };
}
/* an invoice # written in a payment's memo ("Invoice #1043", "inv 1042") */
function invRef(t){ var m = /(?:\binv(?:oice)?\b\.?\s*(?:no\.?|number|#)?\s*:?\s*#?\s*|#\s*)([A-Za-z]{0,3}-?\d{3,})/i.exec(s(t)); return m ? m[1] : ''; }
return { s: s, low: low, num: num, r2: r2, c: c, nk: nk, ymd: ymd, addDays: addDays, detect: detect, aging: aging, invoicePdf: invoicePdf, invLines: invLines, isSubName: isSubName, stmtVendor: stmtVendor, exactSubset: exactSubset, tier: tier, invRef: invRef, HIGH: HIGH };
})();
W._gcAcctSimpleCore = CORE;
if (!D || typeof D.createElement !== 'function') return;   /* node (tests): the rules only */

/* ═════════════════════════════ THE CRM SIDE ═════════════════════════════ */
var C = CORE, s = C.s, low = C.low, num = C.num, r2 = C.r2;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(ch){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
function money(n){ var v = r2(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function crm(){ return W._crm || {}; }
function invoices(){ var a = arr(crm().invs); return a.length ? a : arr(crm().invoices); }
function projects(){ return arr(crm().projects).filter(function(p){ return !p.deleted; }); }
function proj(pid){ return projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function jobName(pid){ var p = proj(pid); return p ? (s(p.name) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '')) : ''; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} try { return JSON.parse(lsGet('grayco_user') || '{}') || {}; } catch (e) { return {}; } }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function userKey(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return e || low(me().email) || low(myName()) || 'me'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* who: the same doors as the money screens (by role) */
function canUse(){
  if (viewingAs()) return false;
  try { if (W._gcLumpSum && W._gcLumpSum.canUse && W._gcLumpSum.canUse()) return true; } catch (e) {}
  try { if (typeof W.__gcAuthIsAdmin === 'function' && W.__gcAuthIsAdmin()) return true; } catch (e) {}
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  var u = me(); return /^(admin|office|bookkeep|account)/i.test(s(u.role)) || low(u.payType) === 'owner';
}
function isAdmin(){ if (viewingAs()) return false; try { if (typeof W.__gcAuthIsAdmin === 'function') return !!W.__gcAuthIsAdmin(); } catch (e) {} return /^admin/i.test(s(me().role)); }
function QM(){ return W._gcQbMatch || null; }
function QI(){ return W._gcQbCsvImport || null; }
function IL(){ return W._gcInvLink || null; }
function pastJob(pid){ var p = proj(pid); if (!p) return false; if (/^(completed|complete|closed|archived|lost|cancel+ed|done|finished|paid)$/i.test(s(p.status)) || p.archived) return true; try { return !!(IL() && IL().isPastJob && IL().isPastJob(p)); } catch (e) { return false; } }
function isQB(r){ try { if (IL() && IL().isQB) return !!IL().isQB(r); } catch (e) {} return /quickbooks/i.test(s(r && r.source)) || !!s(r && r.qbKey) || !!s(r && r.qbNum); }
function openOf(r){ if (!r) return 0; if (/^paid$/i.test(s(r.status)) || r.paid === true) return 0; if (r.openBalance != null && r.openBalance !== '' && isFinite(parseFloat(r.openBalance))) return r2(r.openBalance); return r2(num(r.amt != null && r.amt !== '' ? r.amt : r.amount) - num(r.amountPaid)); }
function sd(){ return { subs: arr(crm().subs), vendors: arr(crm().vendors), subMatch: W._gcSubMatch || null, isSupplierInv: W._gcIsSupplierInv || null }; }

/* ── gc_kv (the tests swap in window._gcOT_kv, like patch QBCSV) ── */
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function authHdr(k){ var h = { apikey: k }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function kvGet(key){
  if (W._gcOT_kv) return Promise.resolve(W._gcOT_kv.get(key));
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: authHdr(k), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  if (W._gcOT_kv) { W._gcOT_kv.put(key, value); return Promise.resolve(true); }
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(authHdr(k), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
/* one shared store per key: { items: { id: item } } merged by id, newest item wins (a person's answer is newer than the row) */
var S = { needs: {}, auto: {}, rules: {}, notstmt: {}, senders: [], at: 0, loading: null };
function loadLocal(){ try { var v = JSON.parse(lsGet('gc_acctsimple_cache') || 'null'); if (v) { S.needs = obj(v.needs); S.auto = obj(v.auto); S.rules = obj(v.rules); S.notstmt = obj(v.notstmt); } } catch (e) {} }
function saveLocal(){ try { lsSet('gc_acctsimple_cache', JSON.stringify({ needs: trim(S.needs, 400), auto: trim(S.auto, 400), rules: S.rules, notstmt: S.notstmt })); } catch (e) {} }
function trim(m, n){ var ks = Object.keys(m); if (ks.length <= n) return m; ks.sort(function(a, b){ return s(m[b].at) < s(m[a].at) ? -1 : 1; }); var o = {}; ks.slice(0, n).forEach(function(k){ o[k] = m[k]; }); return o; }
function newer(a, b){ return s(a && (a.upd || a.at)) >= s(b && (b.upd || b.at)) ? a : b; }
function mergeMap(mine, theirs){ var o = Object.assign({}, obj(theirs)); Object.keys(obj(mine)).forEach(function(k){ o[k] = o[k] ? newer(mine[k], o[k]) : mine[k]; }); return o; }
var KEYS = { needs: 'gc_acct_needs', auto: 'gc_acct_auto', rules: 'gc_acct_rules', notstmt: 'gc_acct_notstmt' };
function pull(force){
  if (S.loading) return S.loading;
  if (!force && S.at && Date.now() - S.at < 60000) return Promise.resolve(S);
  if (!force && S.tried && Date.now() - S.tried < 60000) return Promise.resolve(S);   /* a failed read is not retried by the screen more than once a minute */
  S.tried = Date.now();
  S.loading = Promise.all([kvGet(KEYS.needs), kvGet(KEYS.auto), kvGet(KEYS.rules), kvGet(KEYS.notstmt), kvGet('gc_stmt_senders')]).then(function(r){
    S.needs = mergeMap(S.needs, obj(r[0]).items); S.auto = mergeMap(S.auto, obj(r[1]).items); S.rules = mergeMap(S.rules, obj(r[2]).items); S.notstmt = mergeMap(S.notstmt, obj(r[3]).items);
    S.senders = arr(r[4]).length ? arr(r[4]) : (Array.isArray(r[4]) ? r[4].filter(function(x){ return typeof x === 'string'; }).map(function(e){ return { email: e }; }) : []);
    S.at = Date.now(); S.loading = null; saveLocal(); return S;
  }, function(){ S.loading = null; return S; });
  return S.loading;
}
function push(which, changed){
  S[which] = Object.assign({}, S[which], changed); saveLocal();
  return kvGet(KEYS[which]).then(function(cur){ var m = mergeMap(S[which], obj(cur).items); S[which] = m; return kvPut(KEYS[which], { items: trim(m, which === 'rules' || which === 'notstmt' ? 3000 : 600), at: nowIso() }); });
}
loadLocal();
W._gcAcctNotStmt = function(id){ var x = S.notstmt[s(id)]; return !!(x && !x.undone); };   /* patch LUMPSUM reads it */

/* ── saving the CRM lists (the way patch QBCSV / J save them: this computer, the screen, the cloud) ── */
var SETTER = { invs: '_setInvoices', expenses: '_setExpenses' };
function getList(k){
  var mem = k === 'invs' ? invoices() : arr(crm()[k]);
  return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ v = arr(v); return (v.length >= mem.length ? v : mem).slice(); }, function(){ return mem.slice(); });
}
function saveList(k, list, why){
  try { if (W._gcManualNow) W._gcManualNow(why || 'Accounting'); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (typeof W._gcHerOwnNow === 'function') W._gcHerOwnNow(); } catch (e) {}
  try { var f = W[SETTER[k]]; if (typeof f === 'function') f(list.slice()); } catch (e) {}
  try { if (W._crm) { if (k === 'invs') { if (Array.isArray(W._crm.invs)) W._crm.invs = list; if (Array.isArray(W._crm.invoices) || !Array.isArray(W._crm.invs)) W._crm.invoices = list; } else W._crm[k] = list; } } catch (e) {}   /* never a second, stale list */
  try { var up = W._supaUpsertNow || W._supaUpsert; if (up) up(k, list); } catch (e) {}
  ST(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  try { if (W._gcPushAll) ST(function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return Promise.resolve(W.idbSet ? W.idbSet(k, list) : null).then(null, function(){});
}

/* ═════════════ UPLOAD FROM QUICKBOOKS ═════════════ */
var LAST = null;   /* the last upload's result (shown on the panel) */
function fileText(f){ return QI() && QI().read ? QI().read(f) : (typeof f.text === 'function' ? f.text() : Promise.resolve('')); }
function fileBytes(f){ return typeof f.arrayBuffer === 'function' ? f.arrayBuffer().then(function(b){ return new Uint8Array(b); }) : Promise.resolve(new Uint8Array(0)); }
function isPdf(f){ return /pdf/i.test(s(f.type)) || /\.pdf$/i.test(s(f.name)); }
function ruleFor(name){ var k = C.nk(name); var r = k && S.rules['n:' + k]; return r && !r.undone && proj(r.pid) ? r : null; }
function ctxNow(){
  var M = QM(); var memo = (QI() && QI().memo && QI().memo.map) || {};
  return Promise.all([getList('invs'), getList('expenses')]).then(function(L){ return { projects: projects(), jobs: M.jobIndex(projects()), invs: L[0], expenses: L[1], memoMap: memo, today: today() }; });
}
function upload(file){
  if (!canUse()) return Promise.resolve({ error: 'Uploading QuickBooks files is for admins, the office and accounting.' });
  if (!file) return Promise.resolve({ error: 'Choose a file.' });
  var name = s(file.name) || 'file';
  var done = function(r){ LAST = Object.assign({ file: name, at: nowIso() }, r); draw(); return LAST; };
  progress('Reading ' + name + '…');
  if (isPdf(file)) {
    return fileBytes(file).then(function(b){ return W._gcPdfText ? W._gcPdfText(b) : ''; }).then(function(text){
      var k = C.detect(text, { pdf: true });
      if (k === 'statement') return statementUpload(file, null, text).then(function(r){ return r && r.error && s(text) ? statementUpload(file, text) : r; }).then(done);   /* the PDF reader failed → the text this page read */
      if (k === 'invoicepdf') { var rec = C.invoicePdf(text); if (rec) { rec.key = 'QB:invoice:' + rec.num + ':' + C.nk(rec.name).split(' ')[0]; rec.baseKey = rec.key; return runRecs({ recs: [rec], kind: 'invoicepdf', label: 'QuickBooks invoice (PDF)' }, name).then(done); } }
      if (W._gcBulkDrop && W._gcBulkDrop.add) { try { W._gcBulkDrop.open(); W._gcBulkDrop.add([file]); } catch (e) {} return done({ kind: 'other', note: 'This PDF is not a QuickBooks report or invoice — it went to 📥 Drop invoices & receipts, which reads bills and receipts and puts them on their jobs.' }); }
      return done({ kind: 'other', error: 'This PDF could not be read as a QuickBooks report, invoice or statement.' });
    }, function(e){ return done({ error: 'The PDF could not be read (' + s(e && e.message) + ').' }); });
  }
  return fileText(file).then(function(text){
    var k = C.detect(text, {}), M = QM();
    if (!M) return done({ error: 'The QuickBooks reader is not loaded on this screen.' });
    if (k === 'aging') return agingUpload(text, name).then(done);
    if (k === 'pl') return done({ kind: 'pl', note: 'A Profit and Loss summary is read only — there is nothing in it to match to jobs. Upload "Profit and Loss Detail" or a Transaction List to bring the transactions in.' });
    if (k === 'statement') return statementUpload(file, null, text).then(function(r){ return r && r.error ? statementUpload(file, text.replace(/"([^"]*)"/g, function(m, x){ return x.replace(/,/g, ''); }).replace(/,/g, '  ')) : r; }).then(done);   /* its own CSV reader first */
    var parsed = M.parseReport(text);
    if (parsed.error) return done({ error: parsed.error });
    return runRecs(parsed, name).then(function(r){ if (k === 'unpaid') r.vendors = unpaidVendors(parsed); return done(r); });
  }, function(e){ return done({ error: 'The file could not be read (' + s(e && e.message) + ').' }); });
}
/* every row: high → applied (one batch) + logged in Auto-matched; the rest → Needs a match */
function runRecs(parsed, file){
  var M = QM(), I = QI();
  return ctxNow().then(function(ctx){
    (parsed.recs || []).forEach(function(rec){ if (/^(payment|deposit)$/.test(rec.kind)) { var ref = C.invRef(rec.memo + ' ' + rec.desc); if (ref) rec.invRef = ref; } });
    var plan = M.plan(parsed, ctx), rows = plan.rows;
    /* a rule the office taught (name → job) for a row with no job */
    rows.forEach(function(r){ if (r.pid || r.action !== 'new') return; var rl = ruleFor(r.rec.name) || ruleFor(r.rec.cust); if (!rl) return;
      r.match = { pid: rl.pid, conf: 90, how: 'rule', why: 'you put ' + s(r.rec.name || r.rec.cust) + ' on this job before', cands: [] }; r.pid = rl.pid; M.decide(r, rl.pid, ctx); r.pid = rl.pid; });
    var out = { kind: parsed.kind, label: parsed.label || parsed.kind, rows: rows.length, auto: 0, need: 0, have: 0, left: [], needIds: [], autoIds: [] };
    var autoRows = [], needs = {};
    var later = [];
    rows.forEach(function(r){
      var t = C.tier(r, { pastJob: pastJob, isQB: isQB, openOf: openOf });
      if (t.t === 'have') { out.have++; return; }
      if (t.t === 'left') { out.left.push({ what: rowTitle(r), why: t.why }); return; }
      if (t.t === 'auto' && t.after) { later.push(r); return; }
      if (t.t === 'auto') { if (t.dropPid) { delete r.set.pid; needs[needId(r)] = needItem(r, file, t.why); } autoRows.push(r); return; }
      needs[needId(r)] = needItem(r, file, t.why);
    });
    /* a payment for an invoice made from this same file goes in only with that invoice; if the invoice waits, so does the payment
       (never booked as loose income) */
    later.forEach(function(r){ if (autoRows.indexOf(r.payRow) >= 0) autoRows.push(r); else needs[needId(r)] = needItem(r, file, 'it pays invoice #' + s(r.payRow.rec.num) + ' in this file, which waits in Needs a match'); });
    var importId = 'QBA' + Date.now().toString(36);
    var go = autoRows.length && I && I.apply ? I.apply(autoRows, { importId: importId, file: file, what: 'Upload from QuickBooks (automatic match)' }) : Promise.resolve(null);
    return go.then(function(res){
      var autos = {};
      if (res && res.batch) autoRows.forEach(function(r){ var e = autoEntry(r, res.batch, file); autos[e.id] = e; });
      Object.keys(needs).forEach(function(k){ var cur = S.needs[k]; if (cur && cur.state !== 'open') delete needs[k]; else if (cur) needs[k] = Object.assign({}, cur, { seen: nowIso() }); });   /* already answered → never asked again */
      out.auto = Object.keys(autos).length; out.need = Object.keys(needs).length; out.needIds = Object.keys(needs); out.autoIds = Object.keys(autos); out.importId = importId;
      return Promise.all([out.auto ? push('auto', autos) : null, out.need ? push('needs', needs) : null]).then(function(){ return out; });
    });
  });
}
function rowTitle(r){ var x = r.rec || {}; var K = { invoice: 'Invoice', payment: 'Payment', deposit: 'Deposit', bill: 'Bill', expense: 'Expense', check: 'Check', salesreceipt: 'Sales receipt', vendorcredit: 'Vendor credit', billpayment: 'Bill payment' };
  return (K[x.kind] || s(x.qbType) || 'Row') + (x.num ? ' #' + x.num : '') + ' — ' + (s(x.name) || s(x.cust) || '(no name)') + ' — ' + money(x.amount) + (x.date ? ' (' + x.date + ')' : ''); }
function needId(r){ return 'qb:' + s(r.rec.key); }
function slimRec(x){ var o = {}; ['kind', 'qbType', 'date', 'num', 'name', 'cust', 'memo', 'desc', 'account', 'klass', 'amount', 'open', 'due', 'status', 'address', 'qbId', 'voided', 'side', 'key', 'baseKey', 'splitPart', 'invRef', 'line'].forEach(function(k){ if (x[k] !== undefined) o[k] = x[k]; }); o.lines = arr(x.lines).slice(0, 12); return o; }
/* the best suggestion for a row that waits */
function suggestFor(r){
  var x = r.rec || {};
  if (/^(payment|deposit)$/.test(x.kind)) {
    var nm = C.nk(x.name), ref = s(x.invRef);
    var open = invoices().filter(function(v){ return low(v.type) === 'client' && !v.deleted && openOf(v) > 0.004 && (C.nk(v.client).indexOf(nm) === 0 || nm.indexOf(C.nk(v.client)) === 0 || (ref && s(v.invNum) === ref)); });
    open.sort(function(a, b){ return (s(b.invNum) === ref) - (s(a.invNum) === ref) || Math.abs(openOf(a) - x.amount) - Math.abs(openOf(b) - x.amount); });
    var v = open[0]; if (!v) return null;
    var over = x.amount > openOf(v) + 0.004;
    return { inv: s(v.id), pid: s(v.pid), label: 'invoice #' + (s(v.invNum) || v.id) + ' — ' + s(v.client) + ' (still owes ' + money(openOf(v)) + ')', over: over, why: over ? 'the payment is ' + money(x.amount - openOf(v)) + ' more than it owes' : (s(v.invNum) === ref ? 'the memo names invoice #' + ref : 'the customer\'s open invoice') };
  }
  var m = r.match || {}, pid = s(r.pid || m.pid) || s((arr(m.cands)[0] || {}).pid);
  return pid && proj(pid) ? { pid: pid, label: jobName(pid), why: s(m.why || (arr(m.cands)[0] || {}).why) } : null;
}
function needItem(r, file, why){
  var sg = suggestFor(r);
  return { id: needId(r), src: 'qb', at: nowIso(), file: file, title: rowTitle(r), why: why, amount: r2(r.rec.amount), date: s(r.rec.date), rec: slimRec(r.rec), sug: sg, state: 'open', kind: /^(payment|deposit)$/.test(r.rec.kind) ? 'pay' : 'job' };
}
function autoEntry(r, batch, file){
  var I = QI(), M = QM(), imp = batch.id, ref = null, created = [], updated = [];
  var mid = M.madeId(r, imp);
  var ids = function(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : []; };   /* ids are strings (arr() keeps objects only) */
  ids(batch.created && batch.created.invs).forEach(function(id){ if (id === mid) created.push({ list: 'invs', id: id }); });
  ids(batch.created && batch.created.expenses).forEach(function(id){ if (id === 'EXPQ-' + mid || id === 'QBX-' + mid.replace(/^INVQ/, '')) created.push({ list: 'expenses', id: id }); });
  var tid = r.target ? s(r.target.id) : '', tids = arr(r.targets).map(function(t){ return s(t.id); }).concat(tid ? [tid] : []);
  arr(batch.updated).forEach(function(u){ if (tids.indexOf(s(u.id)) >= 0 || (created.length && 0)) updated.push(u); });
  ref = created[0] || (tid ? { list: r.list || 'invs', id: tid } : null);
  var pid = s(r.pid || (r.target && r.target.pid));
  var tg = r.target || {}, tno = s(tg.invNum) || s(r.payRow && r.payRow.rec && r.payRow.rec.num) || s(tg.id);
  var why = r.action === 'pay' ? (r.reflected ? 'payment ' + money(r.rec.amount) + ' on invoice #' + tno + ' — already counted from the QuickBooks Invoice List (not added again)'
      : 'payment ' + money(r.rec.amount) + ' → invoice #' + tno + (r.extra != null && C.c(r.extra) < C.c(r.rec.amount) ? ' (only ' + money(r.extra) + ' was new — the rest was already counted from the Invoice List)' : '') + (r.target && C.c(r.rec.amount) < C.c(openOf(r.target)) ? ' (part payment)' : '') + (r.rec.invRef ? ' — the memo names it' : ' — ' + s(r.match && r.match.why)))
    : r.action === 'update' ? 'QuickBooks ' + s(r.rec.kind) + (r.rec.num ? ' #' + r.rec.num : '') + ' is already in the CRM — updated: ' + (ids(r.diff).join(' · ') || 'its QuickBooks details') + (ids(r.conflicts).length ? ' · kept: ' + r.conflicts.join(' · ') : '')
    : 'matched by ' + (s(r.match && r.match.why) || 'its QuickBooks #') + (r.rec.num ? ' + # ' + r.rec.num : '') + ' + ' + money(r.rec.amount);
  return { id: 'a:' + imp + ':' + s(r.rec.key), at: nowIso(), src: 'qb', file: file, title: rowTitle(r), why: why, pid: pid, ref: ref, created: created, updated: updated, batch: imp, rec: slimRec(r.rec), state: 'new', by: myName() };
}
/* A/R Aging Summary: QuickBooks' balance per customer vs the CRM (QuickBooks invoices only on past jobs — INVLINK) */
function agingUpload(text, file){
  var M = QM(), A = C.aging(text, M.parseCsv);
  if (A.error) return Promise.resolve({ error: A.error });
  var by = {};
  invoices().forEach(function(v){ if (low(v.type) !== 'client' || v.deleted || /^(void|voided|deleted|archived)$/i.test(s(v.status)) || v.needsReview === true) return; if (pastJob(v.pid) && !isQB(v)) return; var k = C.nk(v.client || (proj(v.pid) || {}).client); if (!k) return; by[k] = r2((by[k] || 0) + openOf(v)); });
  var needs = {}, same = 0;
  A.rows.forEach(function(x){
    var k = C.nk(x.name), crmAmt = r2(by[k] || 0);
    if (C.c(crmAmt) === C.c(x.total)) { same++; return; }
    var id = 'aging:' + k + ':' + C.c(x.total) + ':' + C.c(crmAmt);
    needs[id] = { id: id, src: 'aging', at: nowIso(), file: file, kind: 'check', title: x.name + ' — QuickBooks says they owe ' + money(x.total) + ', the CRM says ' + money(crmAmt), why: 'A/R Aging Summary: the balances differ by ' + money(x.total - crmAmt) + ' — upload the Invoice List or the customer payments to bring the CRM up to date, or ✓ mark it checked.', amount: x.total, date: today(), state: 'open', sug: null, cust: x.name };
  });
  Object.keys(needs).forEach(function(k){ if (S.needs[k] && S.needs[k].state !== 'open') delete needs[k]; });
  var n = Object.keys(needs).length;
  return (n ? push('needs', needs) : Promise.resolve()).then(function(){ return { kind: 'aging', label: 'A/R Aging Summary', rows: A.rows.length, have: same, need: n, auto: 0, left: [], needIds: Object.keys(needs), note: same + ' customer balance' + (same === 1 ? '' : 's') + ' match QuickBooks.' }; });
}
/* Unpaid Bills / Vendor Balance Detail → "make a statement for <vendor>" */
function unpaidVendors(parsed){ var by = {}; (parsed.recs || []).forEach(function(r){ if (r.kind !== 'bill' || !s(r.name)) return; var k = C.nk(r.name); var g = by[k] || (by[k] = { name: r.name, n: 0, total: 0, lines: [] }); g.n++; g.total = r2(g.total + (r.open != null ? r.open : r.amount)); g.lines.push({ date: r.date, invNo: r.num, amount: r.open != null ? r.open : r.amount, memo: r.memo }); }); return Object.keys(by).map(function(k){ return by[k]; }).filter(function(g){ return g.n >= 1; }); }
function makeStatement(v){
  var SS = W._gcSupStmt; if (!SS || !SS.read) return Promise.resolve({ error: 'Supplier statements are not loaded.' });
  var text = v.lines.map(function(l){ return l.date + ' ' + l.invNo + ' ' + s(l.memo).replace(/,/g, ' ') + ' ' + r2(l.amount).toFixed(2); }).join('\n');
  return SS.read({ supplier: v.name, stmtDate: today(), text: text, origin: { how: 'upload', at: nowIso(), by: myName(), file: 'QuickBooks Unpaid Bills' } });
}
/* a statement (PDF / CSV) → a DRAFT in 🧾 Supplier statements (its own reader + matcher; never a new cost) */
function statementUpload(file, text, hintText){
  var SS = W._gcSupStmt; if (!SS || !SS.read) return Promise.resolve({ error: 'Supplier statements are not loaded on this screen.' });
  var inp = { origin: { how: 'upload', at: nowIso(), by: myName(), file: s(file && file.name) } };
  if (text != null) inp.text = text; else inp.file = file;
  var v = guessVendor(text != null ? text : hintText); if (v) inp.supplier = v;
  return SS.read(inp).then(function(r){
    if (!r || r.error) return { kind: 'statement', error: (r && r.error) || 'The statement could not be read.' };
    return { kind: 'statement', label: 'Supplier statement', stmtId: s(r.rec && r.rec.id), dup: !!r.dup, note: (r.dup ? 'This statement is already in the CRM — nothing new was made. ' : 'A draft statement was made: ') + s(r.rec && r.rec.supplier) + ' · ' + arr(r.rec && r.rec.lines).length + ' lines. Lines it could not place wait in Needs a match.' };
  });
}
function guessVendor(text){ var first = s(text).split(/\r?\n/).map(function(l){ return s(l.split(',')[0]).replace(/"/g, ''); }).filter(Boolean)[0] || ''; var k = C.nk(first); var v = arr(crm().vendors).concat(arr(crm().subs)).filter(function(x){ var n = C.nk(x.name); return n && (n === k || k.indexOf(n) === 0); })[0]; return v ? s(v.name) : ''; }

/* ═════════════ e-mailed statements (invoices@ → gc_mail_money kind 'statement') → drafts ═════════════ */
var MAILED = { at: 0, busy: false };
function mailedStatements(force){
  if (MAILED.busy || (!force && MAILED.at && Date.now() - MAILED.at < 120000)) return Promise.resolve(0);
  var SS = W._gcSupStmt; if (!SS || !SS.read || !canUse()) return Promise.resolve(0);
  MAILED.busy = true; MAILED.at = Date.now();
  var fetchL = W._gcMoneyMailFetch ? W._gcMoneyMailFetch(kvGet) : Promise.all([kvGet('gc_mail_money'), kvGet('gc_mail_money_done')]);
  return Promise.resolve(fetchL).then(function(r){
    var have = {}; arr(SS.list()).forEach(function(x){ if (x.origin && x.origin.mailId) have[x.origin.mailId] = 1; });
    var todo = arr(r && r[0]).filter(function(x){ return x.kind === 'statement' && x.stmt && !have[x.id] && !(obj(r[1])[x.id] && obj(r[1])[x.id].skip); }).slice(0, 10), made = 0;
    return todo.reduce(function(p, x){ return p.then(function(){
      var v = guessVendor(x.stmt.text) || vendorByEmail(x.from) || s(x.fromName);
      return SS.read({ supplier: v, stmtDate: s(x.stmt.stmtDate), text: s(x.stmt.text), origin: { how: 'email', at: s(x.at), mailId: s(x.id), from: s(x.from), file: s((arr(x.files)[0] || {}).name), fileRef: s((arr(x.files)[0] || {}).ref) } }).then(function(res){
        if (res && res.rec && !res.dup) made++;
        if (res && res.error) { var it = { id: 'mail:' + x.id, src: 'mail', at: nowIso(), kind: 'check', title: 'E-mailed statement from ' + (s(x.fromName) || s(x.from)) + ' (' + s(x.at).slice(0, 10) + ')', why: res.error + ' — open 🧾 Supplier statements and pick the supplier.', state: 'open', amount: num(x.stmt.total), date: s(x.stmt.stmtDate) }; if (!S.needs[it.id]) { var o = {}; o[it.id] = it; return push('needs', o); } }
      }, function(){});
    }); }, Promise.resolve()).then(function(){ MAILED.busy = false; if (made) draw(); return made; });
  }, function(){ MAILED.busy = false; return 0; });
}
function vendorByEmail(e){ e = low(e); if (!e) return ''; var x = S.senders.filter(function(z){ return low(z.email) === e && s(z.vendor); })[0]; if (x) return s(x.vendor); var v = arr(crm().vendors).filter(function(z){ return low(z.email) === e || low(z.apEmail) === e || low(z.billingEmail) === e; })[0]; return v ? s(v.name) : ''; }

/* ═════════════ NEEDS A MATCH — one list ═════════════ */
function stmtFlags(){
  var L = W._gcLumpSum && W._gcLumpSum.core; if (!L || !L.dupStatements) return [];
  try { return L.dupStatements(invoices()).map(function(f){ return { id: 'stmt:' + f.id, src: 'stmtflag', kind: 'stmtflag', invId: f.id, title: f.party + ' — ' + (s(f.inv.invNum) || f.id) + ' — ' + money(f.amount) + ' (' + s(f.inv.date || f.inv.recvDate).slice(0, 10) + (f.inv.pid ? ', on ' + jobName(f.inv.pid) : ', no job') + ')', why: 'Looks like a monthly statement: ' + f.why + '. Counting both would put the cost on the books twice.', amount: f.amount, date: s(f.inv.date), state: 'open' }; }); } catch (e) { return []; }
}
function stmtLines(){
  var SS = W._gcSupStmt, out = []; if (!SS || !SS.list) return out;
  arr(SS.list()).forEach(function(rec){
    if (rec.arch && rec.arch.v) return; var v = null; try { v = SS.view(rec.id); } catch (e) { v = null; } if (!v || v.archived) return;
    arr(v.V).forEach(function(l){
      if (!(l.st === 'nojob' || l.st === 'wrong') || !l.include) return;
      var raw = arr(rec.lines).filter(function(x){ return x.id === l.id; })[0] || {}, a = raw.a || {}, cand = s(a.pid) || s((arr(a.cands)[0] || {}).pid);
      out.push({ id: 'ssl:' + rec.id + ':' + l.id, src: 'stmtline', kind: 'job', stmtId: rec.id, lineId: l.id, title: s(rec.supplier) + ' statement ' + (s(rec.stmtNo) || s(rec.stmtDate)) + ' — line ' + (s(l.invNo) || l.id) + ' — ' + money(l.amount),
        why: (l.st === 'wrong' ? 'the statement points to another job than the bill' : 'no job found') + (s(l.po) ? ' (PO ' + s(l.po) + ')' : '') + (s(l.shipTo) ? ' · ship to ' + s(l.shipTo) : ''), amount: l.amount, date: s(l.date), state: 'open', sug: cand && proj(cand) ? { pid: cand, label: jobName(cand), why: s(a.why || (arr(a.cands)[0] || {}).why) } : null });
    });
  });
  return out;
}
function elsewhere(){
  var o = [];
  try { var b = D.getElementById('gck-navbadge'); var n = b ? parseInt(b.getAttribute('data-n'), 10) || 0 : 0; if (n) o.push({ k: 'match', n: n, t: 'To match (QuickBooks to confirm, card charges, duplicates, expenses)' }); } catch (e) {}
  try { var st = W._gcAcctFix && W._gcAcctFix.state && W._gcAcctFix.state(), lk = st && st.look; if (lk) { var n2 = arr(lk.list).filter(function(x){ var d = (lk.done || {})[x.id]; return !(d && !d.undone); }).length; if (n2) o.push({ k: 'look', n: n2, t: '⚠ Needs a look (automatic accounting checks)' }); } } catch (e) {}
  try { var n3 = W._gcMoney && W._gcMoney.needs ? arr(W._gcMoney.needs()).length : 0; if (n3) o.push({ k: 'job', n: n3, t: '📥 Needs a job (e-mailed bills, receipts, card charges)' }); } catch (e) {}
  return o;
}
function needs(){
  var mine = Object.keys(S.needs).map(function(k){ return S.needs[k]; }).filter(function(x){ return x.state === 'open'; });
  return mine.concat(stmtFlags(), stmtLines()).sort(function(a, b){ return s(b.at || b.date) < s(a.at || a.date) ? -1 : 1; });
}
function needCount(){ return needs().length + elsewhere().reduce(function(a, x){ return a + x.n; }, 0); }
function autos(){ return Object.keys(S.auto).map(function(k){ return S.auto[k]; }).filter(function(x){ return x.state === 'new'; }).sort(function(a, b){ return s(b.at) < s(a.at) ? -1 : 1; }); }

/* ✓ Confirm (pick: { pid } | { inv }) — the row is saved by the importer's own save (one batch, ↩ Undo) */
function confirm(id, pick){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'This is for admins, the office and accounting.' });
  var it = S.needs[id] || needs().filter(function(x){ return x.id === id; })[0]; if (!it) return Promise.resolve({ ok: false, error: 'That item is not on the list any more.' });
  pick = pick || (it.sug ? { pid: it.sug.pid, inv: it.sug.inv } : {});
  var by = myName(), at = nowIso();
  if (it.src === 'stmtflag') return Promise.resolve(W._gcLumpSum.openStatement(it.invId)).then(function(){ return { ok: true, opened: true }; });
  if (it.src === 'stmtline') { if (!pick.pid) return Promise.resolve({ ok: false, error: 'Pick the job.' }); var r0 = W._gcSupStmt.pick(it.stmtId, it.lineId, 'pid', pick.pid); learn(s(W._gcSupStmt.get(it.stmtId) && W._gcSupStmt.get(it.stmtId).supplier) + ' ' + s(it.why), pick.pid, false); return Promise.resolve(r0); }
  if (it.src === 'aging' || it.src === 'mail' || it.kind === 'check') return settle(it, { state: 'done', result: 'checked' });
  var M = QM(), I = QI(); if (!M || !I) return Promise.resolve({ ok: false, error: 'The QuickBooks reader is not loaded.' });
  return ctxNow().then(function(ctx){
    var rec = Object.assign({}, it.rec), row;
    if (it.kind === 'pay') {
      var inv = ctx.invs.filter(function(v){ return s(v.id) === s(pick.inv); })[0]; if (!inv) return { ok: false, error: 'Pick the invoice this payment is for.' };
      if (C.c(rec.amount) > C.c(openOf(inv))) return { ok: false, error: 'This payment (' + money(rec.amount) + ') is more than invoice #' + (s(inv.invNum) || inv.id) + ' still owes (' + money(openOf(inv)) + '). Pick another invoice, or record the extra by hand.' };
      row = { i: 0, rec: rec, match: { pid: s(inv.pid), conf: 100, how: 'picked', why: 'picked by ' + by }, pid: s(inv.pid), picked: true, action: 'pay', target: inv, list: 'invs', include: true };
    } else {
      if (!pick.pid || !proj(pick.pid)) return { ok: false, error: 'Pick the job.' };
      row = { i: 0, rec: rec, match: { pid: pick.pid, conf: 100, how: 'picked', why: 'picked by ' + by }, pid: pick.pid, picked: true };
      M.decide(row, pick.pid, ctx); row.pid = pick.pid;
      if (row.action === 'skip' || row.action === 'dup' || row.action === 'same') return settle(it, { state: 'done', result: s(row.becomes) || 'already in the CRM' }).then(function(){ return { ok: true, note: row.becomes }; });
      if (row.action === 'new' && row.make === 'income') return { ok: false, error: 'This payment has no open invoice — pick the invoice it pays.' };
      row.include = true;
    }
    var imp = 'QBN' + Date.now().toString(36);
    return I.apply([row], { importId: imp, file: s(it.file), what: 'Needs a match — confirmed by ' + by }).then(function(res){
      learn(rec.name || rec.cust, row.pid, true, rec.memo);
      var e = autoEntry(row, res.batch, s(it.file)); e.state = 'ok'; e.by = by; e.why = 'confirmed by ' + by + ' — ' + e.why; var o = {}; o[e.id] = e;
      return Promise.all([push('auto', o), settle(it, { state: 'done', result: 'confirmed', autoId: e.id, pid: row.pid, inv: s(pick.inv) })]).then(function(){ return { ok: true, autoId: e.id }; });
    });
  });
}
function settle(it, ch){ var o = {}; o[it.id] = Object.assign({}, it, ch, { upd: nowIso(), doneBy: myName(), doneAt: nowIso() }); return push('needs', o).then(function(){ draw(); return { ok: true }; }); }
function dismiss(id){ var it = S.needs[id]; if (!it) return Promise.resolve({ ok: false }); return settle(it, { state: 'archived', result: 'set aside' }); }
/* a learned rule: this customer / vendor → this job (and the importer's memo → job list) */
function learn(name, pid, isName, memo){
  if (!pid) return; var o = {}, k = C.nk(name);
  if (isName && k) o['n:' + k] = { id: 'n:' + k, name: s(name), pid: s(pid), at: nowIso(), by: myName() };
  if (Object.keys(o).length) push('rules', o);
  try { var M = QM(), I = QI(); if (memo && M && I && I.memo) { var mk = M.memoKey(memo); if (mk) { I.memo.map[mk] = { pid: s(pid), at: nowIso(), by: myName() }; lsSet('gc_qb_memo_jobs', JSON.stringify(I.memo.map)); kvGet('gc_qb_memo_jobs').then(function(cur){ var m = Object.assign({}, obj(cur)); m[mk] = I.memo.map[mk]; return kvPut('gc_qb_memo_jobs', m); }); } } } catch (e) {}
}
/* ✓ Looks right */
function ok(id){ var e = S.auto[id]; if (!e) return Promise.resolve({ ok: false }); var o = {}; o[id] = Object.assign({}, e, { state: 'ok', upd: nowIso(), okBy: myName() }); return push('auto', o).then(function(){ draw(); return { ok: true }; }); }
/* ↩ Undo: what it made is archived (never deleted), what it changed gets its old values back */
function undo(id){
  var e = S.auto[id]; if (!e || e.state === 'undone') return Promise.resolve({ ok: false, error: 'Nothing to undo.' });
  if (!canUse()) return Promise.resolve({ ok: false });
  return Promise.all([getList('invs'), getList('expenses')]).then(function(L){
    var lists = { invs: L[0], expenses: L[1] }, ch = {}, at = nowIso(), by = myName();
    arr(e.created).forEach(function(c0){ var l = lists[c0.list]; if (!l) return; var i = l.findIndex(function(x){ return x && s(x.id) === s(c0.id); }); if (i < 0) return;
      l[i] = Object.assign({}, l[i], { deleted: true, archived: true, archivedAt: at, archivedBy: by, archivedWhy: 'Undo of an automatic QuickBooks match', status: 'void', voidReason: 'Undo of an automatic QuickBooks match', updatedAt: at }); ch[c0.list] = true; });
    arr(e.updated).slice().reverse().forEach(function(u){ var l = lists[u.list]; if (!l) return; var i = l.findIndex(function(x){ return x && s(x.id) === s(u.id); }); if (i < 0) return;
      var x = Object.assign({}, l[i]); Object.keys(u.before || {}).forEach(function(f){ if (u.before[f] === '__absent__') delete x[f]; else x[f] = u.before[f]; }); x.updatedAt = at; l[i] = x; ch[u.list] = true; });
    var saves = Object.keys(ch).map(function(k){ return saveList(k, lists[k], 'Undo automatic match'); });
    var o = {}; o[id] = Object.assign({}, e, { state: 'undone', upd: at, undoneBy: by });
    /* it goes back to Needs a match, so it is not lost */
    var nd = {}; if (e.rec && e.rec.key) { var nid = 'qb:' + e.rec.key, cur = S.needs[nid]; nd[nid] = Object.assign({ id: nid, src: 'qb', file: e.file, title: e.title, amount: e.rec.amount, date: e.rec.date, rec: e.rec, kind: /^(payment|deposit)$/.test(e.rec.kind) ? 'pay' : 'job', sug: e.pid ? { pid: e.pid, label: jobName(e.pid), why: 'the automatic match (undone)' } : null }, cur || {}, { state: 'open', at: at, upd: at, why: 'the automatic match was undone by ' + by }); }
    return Promise.all(saves.concat([push('auto', o), Object.keys(nd).length ? push('needs', nd) : null])).then(function(){ draw(); return { ok: true }; });
  });
}
/* ✎ Fix: undo, then confirm on the job the office picks (remembered for next time) */
function fix(id, pid){
  var e = S.auto[id]; if (!e) return Promise.resolve({ ok: false, error: 'not found' });
  if (!pid || !proj(pid)) return Promise.resolve({ ok: false, error: 'Pick the job.' });
  return undo(id).then(function(r){ if (!r.ok) return r; var nid = 'qb:' + s(e.rec && e.rec.key); if (!S.needs[nid]) return { ok: false, error: 'It could not be put back.' }; return confirm(nid, { pid: pid }).then(function(r2_){ learn(e.rec.name || e.rec.cust, pid, true, e.rec.memo); return r2_; }); });
}
/* "It is a real separate bill" — kept per bill, for good */
function notStatement(invId){
  if (!canUse()) return Promise.resolve({ ok: false });
  var o = {}; o[s(invId)] = { id: s(invId), at: nowIso(), by: myName() };
  try { var I = invoices(), i = I.findIndex(function(r){ return r && s(r.id) === s(invId); }); if (i >= 0) { var L = I.slice(); L[i] = Object.assign({}, L[i], { notStatement: true, notStatementBy: myName(), updatedAt: nowIso() }); saveList('invs', L, 'Not a statement'); } } catch (e) {}
  return push('notstmt', o).then(function(){ draw(); return { ok: true }; });
}
function setSenders(list){ if (!isAdmin()) return Promise.resolve({ ok: false, error: 'Only an admin can change this list.' }); S.senders = arr(list); return kvPut('gc_stmt_senders', S.senders).then(function(){ draw(); return { ok: true }; }); }

/* ═════════════ THE SCREEN ═════════════ */
var CSS = [
'#gck-root.gas-on .gck-top{background:#fff;color:#0f172a;border-bottom:1px solid #e2e8f0}',
'#gck-root.gas-on .gck-title h1{color:#0f172a}',
'#gck-root.gas-on .gck-tab{color:#475569}#gck-root.gas-on .gck-tab.on{color:#0f172a;border-bottom-color:#64748b}',
'#gck-root.gas-on .gck-seg button.on{background:#334155}',
'#gck-root.gas-on:not(.gas-open) .gck-tabs,#gck-root.gas-on:not(.gas-open) .gck-more,#gck-root.gas-on:not(.gas-open) .gc-lumpbar,#gck-root.gas-on:not(.gas-open) #_gcOhCard,',
'#gck-root.gas-on:not(.gas-open) .gck-tools>:not(#gck-q):not(#gck-range):not(#gck-custom),#gck-root.gas-on:not(.gas-open) #gas-more{display:none!important}',
'#gck-root.gas-on:not(.gas-open).gas-home #gck-body{display:none!important}',
'#gck-root.gas-on .gc-lumpbar [data-ss-open],#gck-root.gas-on .gc-lumpbar [data-lump="flags"]{display:none!important}',
'.gas-bar{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 10px;align-items:stretch}',
'.gas-b{flex:1 1 150px;min-height:46px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:10px;padding:10px 14px;font:700 14px/1.2 inherit;cursor:pointer;text-align:left;display:flex;align-items:center;gap:8px}',
'.gas-b:hover{border-color:#64748b}.gas-b.main{background:#15803d;border-color:#15803d;color:#fff}.gas-b.on{border-color:#0f172a;box-shadow:inset 0 0 0 1px #0f172a}',
'.gas-n{display:inline-block;min-width:22px;padding:1px 7px;border-radius:999px;background:#e2e8f0;color:#0f172a;font-size:12px;text-align:center}.gas-n.hot{background:#b45309;color:#fff}',
'.gas-more-t{flex:0 0 auto;background:#f8fafc;color:#334155;font-weight:600}',
'#gas-more{display:flex;gap:6px;flex-wrap:wrap;padding:8px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;align-items:center}',
'#gas-more .l{font-size:11px;color:#5b6b82;font-weight:700;margin-right:4px}#gas-more button{border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:6px 10px;font:600 12px inherit;cursor:pointer;color:#0f172a}',
'#gas-panel{padding:14px 16px 0}#gas-panel:empty{display:none}',
'.gas-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:14px;overflow:hidden}',
'.gas-h{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}.gas-h h2{margin:0;font-size:15px;flex:1}',
'.gas-it{padding:10px 12px;border-bottom:1px solid #f1f5f9;display:flex;gap:10px;flex-wrap:wrap;align-items:center}.gas-it:last-child{border-bottom:none}',
'.gas-it .t{flex:1 1 320px;min-width:0}.gas-it .t b{font-size:13.5px}.gas-sub{font-size:12px;color:#5b6b82;margin-top:3px;line-height:1.45}',
'.gas-a{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px inherit;cursor:pointer;color:#0f172a;min-height:36px}.gas-a.go{background:#15803d;border-color:#15803d;color:#fff}',
'.gas-pick{min-width:220px;max-width:100%;padding:7px 8px;border:1px solid #94a3b8;border-radius:8px;font-size:13px}',
'.gas-msg{padding:10px 12px;font-size:13px;line-height:1.5}.gas-msg.bad{color:#b91c1c}.gas-msg.good{color:#166534}',
'.gas-tabs{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}.gas-tabs button{border:1px solid #cbd5e1;background:#f8fafc;border-radius:999px;padding:5px 12px;font:700 12.5px inherit;cursor:pointer}.gas-tabs button.on{background:#334155;color:#fff;border-color:#334155}',
'.gas-tag{display:inline-block;font-size:11px;font-weight:700;color:#475569;background:#f1f5f9;border-radius:6px;padding:1px 6px;margin-left:6px}',
'@media (max-width:700px){.gas-b{flex:1 1 44%}.gas-it .t{flex-basis:100%}}'
].join('\n');
function css(){ if (D.getElementById('gas-css')) return; var st = D.createElement('style'); st.id = 'gas-css'; st.textContent = CSS; D.head.appendChild(st); }
var UI = { view: '', tab: 'needs', msg: '', msgBad: false };
function moreKey(){ return 'gc_acct_more_' + userKey(); }
function moreOpen(){ var v = lsGet(moreKey()); return v !== '0'; }   /*ACCTHOME: the full page shows unless this person closed it */
function setMore(on){ lsSet(moreKey(), on ? '1' : '0'); paint(); }
function root(){ return D.getElementById('gck-root'); }
function progress(t){ UI.view = 'upload'; UI.msg = t; UI.msgBad = false; draw(); }
function bar(){
  var b = D.createElement('div'); b.id = 'gas-bar'; b.className = 'gas-bar'; b.setAttribute('data-gc-keep', '1');
  b.innerHTML = '<button type="button" class="gas-b main" data-gas="upload">⬆ Upload from QuickBooks</button>' +
    '<button type="button" class="gas-b" data-gas="needs">Needs a match <span class="gas-n" data-gas-n>0</span></button>' +
    '<button type="button" class="gas-b" data-gas="money">Money in / Payments</button>' +
    '<button type="button" class="gas-b" data-gas="invoices">Invoices</button>' +
    '<button type="button" class="gas-b" data-gas="bills">Bills</button>' +
    '<button type="button" class="gas-b gas-more-t" data-gas="more" aria-expanded="false">More tools ▾</button>' +
    '<input type="file" id="gas-file" accept=".pdf,.csv,.tsv,.xlsx,.xls,application/pdf,text/csv" style="display:none">';
  return b;
}
function moreRow(){
  var m = D.createElement('div'); m.id = 'gas-more'; m.setAttribute('data-gc-keep', '1');
  m.innerHTML = '<span class="l">Also:</span><button type="button" data-gas="auto">✓ Auto-matched (review) <span class="gas-n" data-gas-a>0</span></button><button type="button" data-gas="qbcheck">🔗 QuickBooks ↔ CRM</button>' +
    '<button type="button" data-gas="qbpreview">📊 QuickBooks import with preview</button><button type="button" data-gas="stmts">🧾 Supplier statements</button><button type="button" data-gas="senders">📧 Statement e-mails</button>';
  return m;
}
function paint(){
  try {
    var r = root(); if (!r) return;
    if (!canUse()) { r.classList.remove('gas-on'); var ob = D.getElementById('gas-bar'); if (ob) ob.remove(); return; }
    css(); r.classList.add('gas-on'); r.classList.toggle('gas-open', moreOpen());
    /* closed: the Accounting home's summary cards give way to the review lists (they are under More tools); another tab (Money in, Bills) shows as usual */
    var onT = r.querySelector('.gck-tab.on'); r.classList.toggle('gas-home', !onT || onT.getAttribute('data-tab') === 'k_home');
    var top = r.querySelector('.gck-top'), title = r.querySelector('.gck-title');
    if (top && title && !D.getElementById('gas-bar')) { title.parentNode.insertBefore(bar(), title.nextSibling); if (!S.at) { pull().then(function(){ count(); }); mailedStatements(); } }
    var more = r.querySelector('.gck-more');
    if (more && !D.getElementById('gas-more')) more.parentNode.insertBefore(moreRow(), more);
    var body = r.querySelector('#gck-body'), pn = D.getElementById('gas-panel');
    if (body && !pn) { pn = D.createElement('div'); pn.id = 'gas-panel'; pn.setAttribute('data-gc-keep', '1'); body.parentNode.insertBefore(pn, body); /*ACCTHOME: Accounting opens on its home page; Needs a match opens from its button */ draw(); }
    var t = r.querySelector('[data-gas="more"]'); if (t) { var o = moreOpen(); t.textContent = o ? 'More tools ▴' : 'More tools ▾'; t.setAttribute('aria-expanded', o ? 'true' : 'false'); }
    count();
  } catch (e) {}
}
var CNT = { sig: '', n: 0 };
function count(){
  var el = D.querySelector('[data-gas-n]'); if (!el) return;
  var sig = invoices().length + '|' + Object.keys(S.needs).length + '|' + S.at + '|' + Object.keys(S.notstmt).length + '|' + (W._gcSupStmt ? arr(W._gcSupStmt.list()).length : 0) + '|' + ((D.getElementById('gck-navbadge') || { getAttribute: function(){ return ''; } }).getAttribute('data-n'));
  if (sig !== CNT.sig) { CNT.sig = sig; CNT.n = needCount(); }
  if (el.textContent !== String(CNT.n)) el.textContent = String(CNT.n);
  el.classList.toggle('hot', CNT.n > 0);
  var a = D.querySelector('[data-gas-a]'); if (a) { var n = autos().length; if (a.textContent !== String(n)) a.textContent = String(n); }
  [].forEach.call(D.querySelectorAll('.gas-b[data-gas]'), function(b){ b.classList.toggle('on', b.getAttribute('data-gas') === UI.view); });
}
function kTab(t){ var b = root() && root().querySelector('.gck-tab[data-tab="' + t + '"]'); if (b) b.click(); }
function open(view){
  if (view === 'upload') { var f = D.getElementById('gas-file'); if (f) f.click(); return; }
  if (view === 'money') { UI.view = ''; draw(); kTab('k_in'); paint(); ST(paint, 150); return; }
  if (view === 'bills') { UI.view = ''; draw(); kTab('k_out'); paint(); ST(paint, 150); return; }
  if (view === 'invoices') { UI.view = ''; draw(); try { if (W._setView) W._setView('invoices'); } catch (e) {} return; }
  if (view === 'qbcheck') { try { W._gcQbCheck.open(); } catch (e) {} return; }
  if (view === 'qbpreview') { try { W._gcOpenQbCsvImport ? W._gcOpenQbCsvImport() : null; } catch (e) {} return; }
  if (view === 'stmts') { try { W._gcSupStmt.open({}); } catch (e) {} return; }
  if (view === 'auto') { UI.view = 'needs'; UI.tab = 'auto'; }
  else if (view === 'senders') { UI.view = 'needs'; UI.tab = 'senders'; }
  else if (view === 'needs') { UI.view = 'needs'; UI.tab = 'needs'; UI.msg = ''; kTab('k_home'); paint(); ST(paint, 150); }
  else UI.view = view || '';
  pull(true).then(function(){ draw(); }); mailedStatements();
  draw();
  var pn = D.getElementById('gas-panel'); if (pn && UI.view && pn.scrollIntoView) try { pn.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
}
function jobOptions(sel){ return '<option value="">Pick a job…</option>' + projects().filter(function(p){ return !p.archived; }).sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }).map(function(p){ return '<option value="' + esc(p.id) + '"' + (s(sel) === s(p.id) ? ' selected' : '') + '>' + esc(s(p.name) + (s(p.autoPO || p.po) ? ' · ' + s(p.autoPO || p.po) : '') + (s(p.address) ? ' · ' + s(p.address).split(',')[0] : '')) + '</option>'; }).join(''); }
function invOptions(it){ var nm = C.nk(it.rec && it.rec.name); return '<option value="">Pick the invoice…</option>' + invoices().filter(function(v){ return low(v.type) === 'client' && !v.deleted && openOf(v) > 0.004; }).sort(function(a, b){ return (C.nk(b.client) === nm) - (C.nk(a.client) === nm); }).map(function(v){ return '<option value="' + esc(v.id) + '">' + esc('#' + (s(v.invNum) || v.id) + ' · ' + s(v.client) + ' · owes ' + money(openOf(v)) + (v.pid ? ' · ' + jobName(v.pid) : '')) + '</option>'; }).join(''); }
function needHtml(it){
  var h = '<div class="gas-it" data-need="' + esc(it.id) + '"><div class="t"><b>' + esc(it.title) + '</b><div class="gas-sub">' + esc(it.why) + (it.file ? ' <span class="gas-tag">' + esc(it.file) + '</span>' : '') + '</div>' +
    (it.sug ? '<div class="gas-sub">Suggested: <b>' + esc(it.sug.label) + '</b>' + (it.sug.why ? ' — ' + esc(it.sug.why) : '') + (it.sug.over ? ' <b style="color:#b91c1c">(more than it owes)</b>' : '') + '</div>' : '') + '</div>';
  if (it.src === 'stmtflag') return h + '<button type="button" class="gas-a go" data-gas-do="confirm">This is a statement for several jobs</button><button type="button" class="gas-a" data-gas-do="notstmt">It is a real separate bill</button></div>';
  if (it.kind === 'check') return h + '<button type="button" class="gas-a go" data-gas-do="confirm">✓ Checked</button></div>';
  var pick = it.kind === 'pay' ? '<select class="gas-pick" data-gas-pick="inv">' + invOptions(it) + '</select>' : '<select class="gas-pick" data-gas-pick="pid">' + jobOptions('') + '</select>';
  return h + (it.sug && !it.sug.over ? '<button type="button" class="gas-a go" data-gas-do="confirm">✓ Confirm</button>' : '') + '<label class="gas-sub" style="margin:0">Pick another: ' + pick + '</label>' + (it.src === 'qb' || it.src === 'aging' ? '<button type="button" class="gas-a" data-gas-do="dismiss" title="Set it aside (kept, not deleted)">Not needed</button>' : '') + '</div>';
}
function autoHtml(e){
  return '<div class="gas-it" data-auto="' + esc(e.id) + '"><div class="t"><b>' + esc(e.title) + '</b><div class="gas-sub">' + esc(e.why) + (e.pid ? ' · job: <b>' + esc(jobName(e.pid)) + '</b>' : '') + ' <span class="gas-tag">' + esc(s(e.at).slice(0, 10)) + '</span></div></div>' +
    '<button type="button" class="gas-a go" data-gas-do="ok">✓ Looks right</button><label class="gas-sub" style="margin:0">✎ Fix: <select class="gas-pick" data-gas-pick="fix">' + jobOptions('') + '</select></label><button type="button" class="gas-a" data-gas-do="undo">↩ Undo</button></div>';
}
function lastHtml(){
  if (!LAST) return '';
  var L = LAST, h = '<div class="gas-card" data-gas-last><div class="gas-h"><h2>⬆ ' + esc(L.file) + (L.label ? ' — ' + esc(L.label) : '') + '</h2></div>';
  if (L.error) return h + '<div class="gas-msg bad">' + esc(L.error) + '</div></div>';
  var parts = [];
  if (L.auto != null && L.kind !== 'statement') parts.push('<b>' + (L.auto || 0) + '</b> matched by itself (listed under ✓ Auto-matched)');
  if (L.need) parts.push('<b>' + L.need + '</b> need' + (L.need === 1 ? 's' : '') + ' a match (below)');
  if (L.have) parts.push(L.have + ' already in the CRM — nothing doubled');
  h += '<div class="gas-msg good" data-gas-sum>' + (parts.join(' · ') || '') + (L.note ? (parts.length ? '<br>' : '') + esc(L.note) : '') + '</div>';
  if (arr(L.left).length) h += '<div class="gas-msg"><details><summary>' + L.left.length + ' row' + (L.left.length === 1 ? '' : 's') + ' are not money for a job (bill payments, transfers …) — listed, not imported</summary>' + L.left.map(function(x){ return '<div class="gas-sub">' + esc(x.what) + ' — ' + esc(x.why) + '</div>'; }).join('') + '</details></div>';
  if (arr(L.vendors).length) h += '<div class="gas-msg">' + L.vendors.map(function(v){ return '<button type="button" class="gas-a" data-gas-stmt="' + esc(v.name) + '">🧾 Make a statement for ' + esc(v.name) + ' (' + v.n + ' bills, ' + money(v.total) + ')</button>'; }).join(' ') + '</div>';
  if (L.stmtId) h += '<div class="gas-msg"><button type="button" class="gas-a" data-gas="stmts">Open 🧾 Supplier statements</button></div>';
  return h + '</div>';
}
function draw(){
  var pn = D.getElementById('gas-panel'); if (!pn) return;
  var r = root(); if (r) r.classList.toggle('gas-open', moreOpen());
  if (!UI.view) { pn.innerHTML = ''; count(); return; }
  var h = '';
  if (UI.view === 'upload') h += UI.msg && !LAST ? '<div class="gas-card"><div class="gas-msg">' + esc(UI.msg) + '</div></div>' : lastHtml();
  if (UI.view === 'upload' && LAST && !LAST.error) UI.tab = 'needs';
  if (UI.view === 'needs' || (UI.view === 'upload' && LAST)) {
    var N = needs(), A = autos(), E = elsewhere();
    h += '<div class="gas-card" id="gas-needs"><div class="gas-tabs"><button type="button" data-gas-tab="needs" class="' + (UI.tab === 'needs' ? 'on' : '') + '">Needs a match (' + (N.length + E.reduce(function(a, x){ return a + x.n; }, 0)) + ')</button><button type="button" data-gas-tab="auto" class="' + (UI.tab === 'auto' ? 'on' : '') + '">✓ Auto-matched (review) (' + A.length + ')</button>' + (isAdmin() ? '<button type="button" data-gas-tab="senders" class="' + (UI.tab === 'senders' ? 'on' : '') + '">📧 Statement e-mails</button>' : '') + '</div>';
    if (UI.tab === 'auto') h += A.length ? A.slice(0, 200).map(autoHtml).join('') : '<div class="gas-msg">Nothing to review — every automatic match has been checked.</div>';
    else if (UI.tab === 'senders') h += sendersHtml();
    else {
      h += N.length ? N.slice(0, 300).map(needHtml).join('') : '<div class="gas-msg good">Nothing here needs a match.</div>';
      if (E.length) h += '<div class="gas-msg"><b>Also waiting in the other review lists:</b>' + E.map(function(x){ return '<div style="margin-top:6px"><button type="button" class="gas-a" data-gas-else="' + x.k + '">' + esc(x.t) + ' — ' + x.n + '</button></div>'; }).join('') + '</div>';
    }
    if (UI.msg && UI.view === 'needs') h += '<div class="gas-msg' + (UI.msgBad ? ' bad' : ' good') + '" data-gas-msg>' + esc(UI.msg) + '</div>';
    h += '</div>';
  }
  pn.innerHTML = h; count();
}
function sendersHtml(){
  var L = S.senders;
  return '<div class="gas-msg">Suppliers e-mail their monthly statement (PDF or CSV) to <b>invoices@grayco-cs.com</b> — give them that address. A statement that comes in becomes a draft in 🧾 Supplier statements by itself ("📧 from e-mail"), its lines matched to the bills already in the CRM — never a new cost. E-mails listed here are always read as statements:</div>' +
    '<div class="gas-msg"><textarea id="gas-senders" rows="5" style="width:100%;max-width:560px;font:13px ui-monospace,Menlo,monospace" placeholder="statements@abcsupply.com, ABC Supply Co">' + esc(L.map(function(x){ return s(x.email) + (s(x.vendor) ? ', ' + s(x.vendor) : ''); }).join('\n')) + '</textarea><br><button type="button" class="gas-a go" data-gas-do="senders">Save the list</button> <span class="gas-sub">one per line: e-mail, supplier name</span></div>';
}
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.id === 'gas-file') { var f = t.files && t.files[0]; t.value = ''; if (f) upload(f); return; }
  var pk = t.getAttribute && t.getAttribute('data-gas-pick'); if (!pk || !t.value) return;
  var row = t.closest('[data-need],[data-auto]'); if (!row) return;
  var v = t.value;
  if (pk === 'fix') { var aid = row.getAttribute('data-auto'); fix(aid, v).then(say); return; }
  var id = row.getAttribute('data-need'), it = needs().filter(function(x){ return x.id === id; })[0]; if (!it) return;
  if (it.src !== 'stmtline' && it.src !== 'stmtflag') learnPick(it, pk === 'pid' ? v : '');
  confirm(id, pk === 'inv' ? { inv: v } : { pid: v }).then(say);
}, true);
function learnPick(it, pid){ if (pid && it.rec) learn(it.rec.name || it.rec.cust, pid, true, it.rec.memo); }
function say(r){ UI.msg = r && r.ok ? (r.note || 'Done.') : ((r && r.error) || 'That did not work.'); UI.msgBad = !(r && r.ok); if (UI.view !== 'needs') UI.view = 'needs'; draw(); }
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-gas],[data-gas-do],[data-gas-tab],[data-gas-else],[data-gas-stmt]') : null; if (!t) return;
  var g = t.getAttribute('data-gas');
  if (g) { e.preventDefault(); if (g === 'more') setMore(!moreOpen()); else open(g); return; }
  var tb = t.getAttribute('data-gas-tab'); if (tb) { UI.tab = tb; UI.msg = ''; draw(); return; }
  var el = t.getAttribute('data-gas-else');
  if (el) { if (el === 'match') kTab('k_match'); else if (el === 'look') { try { W._gcAcctFix.open('look'); } catch (x) {} } else if (el === 'job') { try { W._gcMoney.openNeeds(); } catch (x) {} } return; }
  var vs = t.getAttribute('data-gas-stmt'); if (vs) { var v = arr(LAST && LAST.vendors).filter(function(x){ return x.name === vs; })[0]; if (v) makeStatement(v).then(function(r){ UI.msg = r && r.rec ? (r.dup ? 'That statement is already in the CRM.' : 'Statement made for ' + vs + ' — open 🧾 Supplier statements to pay it.') : ((r && r.error) || 'It could not be made.'); UI.msgBad = !(r && r.rec); UI.view = 'needs'; draw(); }); return; }
  var d = t.getAttribute('data-gas-do'), row = t.closest('[data-need],[data-auto]');
  if (d === 'senders') { var lines = s((D.getElementById('gas-senders') || {}).value).split(/\n/).map(function(l){ var p = l.split(','); return { email: low(p[0]), vendor: s(p.slice(1).join(',')) }; }).filter(function(x){ return /@/.test(x.email); }); setSenders(lines).then(function(r){ UI.msg = r.ok ? 'Saved — ' + lines.length + ' e-mail' + (lines.length === 1 ? '' : 's') + '.' : r.error; UI.msgBad = !r.ok; draw(); }); return; }
  if (!row) return;
  var nid = row.getAttribute('data-need'), aid = row.getAttribute('data-auto');
  if (d === 'confirm' && nid) confirm(nid).then(say);
  else if (d === 'dismiss' && nid) dismiss(nid).then(say);
  else if (d === 'notstmt' && nid) { var it = needs().filter(function(x){ return x.id === nid; })[0]; if (it) notStatement(it.invId).then(function(){ say({ ok: true, note: 'Kept as a real separate bill — it will not be asked again.' }); }); }
  else if (d === 'ok' && aid) ok(aid).then(say);
  else if (d === 'undo' && aid) undo(aid).then(function(r){ say(r.ok ? { ok: true, note: 'Undone — it is back in Needs a match.' } : r); });
}, true);
SI(function(){ if (!D.hidden && root()) paint(); }, 1500);   /* the page only — nothing here reaches the cloud */
W._gcAcctSimple = { open: open, upload: upload, needs: needs, auto: autos, confirm: confirm, dismiss: dismiss, undo: undo, ok: ok, fix: fix, notStatement: notStatement, pull: pull, paint: paint, draw: draw,
  mailed: mailedStatements, setSenders: setSenders, last: function(){ return LAST; }, state: function(){ return S; }, canUse: canUse, core: CORE, count: function(){ CNT.sig = ''; count(); return CNT.n; } };
try { console.log('[GC] Accounting, simple: ⬆ Upload from QuickBooks · Needs a match · Auto-matched (review) — _gcAcctSimple (patch ACCTSIMPLE)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
