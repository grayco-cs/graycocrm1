/* netlify/functions/_lib/suppliers.js — patch SUPPLIERS (owner 12/9: "How can we make sure our Home Depot, Lowe's, Farrell [Farrell-Calhoun],
   [Ferguson], Sherwin — all our supplier accounts — info is current, our balances office and admin can see, and everything double checks with
   invoices, our data, receipts, POs, and shows inconsistencies, fixes them, and makes these accounts all work together … I get emails and some
   I miss … make them start emailing to the invoices email"; + "make sure the scanner understands charge account or paid with cash or credit card";
   + "be able to match charge receipts to jobs and actual spent receipts").

   ONE file, two homes (like matchok.js): the functions require() it (money-mail.js / fa-orders.js tag supplier mail on arrival); tools/patch_SUPPLIERS.py
   inlines the same text in index.html as <script id="gc-patch-suppliers"> → window._gcSuppliers (the 🏪 Supplier accounts page). Pure: no I/O.

   1. ACCOUNTS — one per supplier (defaults below + what the office typed: gc_kv "gc_supplier_accounts" { items: { id: account } }, merged by id,
      newest wins; archived, never deleted). Only the LAST 4 of an account number is ever kept.
   2. tag(mail) — a supplier's e-mail (its domain, or a domain staff added): kind invoice | statement | order | receipt | other; invoice #, amount,
      date, PO, job name, ship-to, terms, picked up by, how it was paid (tender) — read from labelled fields only; what cannot be read is left
      blank and listed in look[] ("needs a look"). GrayCo's OWN office address on a ticket is never a job address.
   3. tender(text) — how a ticket was paid: charge (house charge / on account / Pro account …) · card (type + last 4 only) · cash · check ·
      unknown (never guessed). A charge is OWED (it must come back on the supplier's invoice / statement); card / cash / check are PAID.
   4. check(input) — the three-way double check (ticket / receipt ↔ invoice ↔ statement line, + orders and the company card lines) → the
      account summaries (balance, open total, statement age), the links the CRM is sure of, and the "⚠ Needs a look" list, each with its fix.
      Sure = the same invoice / ticket #, or PO + amount + date exact, or the same supplier + date + exact total. Anything else is a proposal.
      Every ticket counts on its job once, as soon as it is on a job; paid / owed is a separate field and never moves it; an invoice that
      arrives for a ticket LINKS to it (billed) — never a second cost. Nothing here pays, e-mails, or writes QuickBooks. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[−–]/g, '-'), neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /CR$/i.test(t); var n = parseFloat(t.replace(/[^0-9.]/g, '')); return isFinite(n) ? (neg ? -n : n) : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(t){
  var m; t = s(t);
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
  if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) { if (+m[1] > 12 || +m[2] > 31) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + p2(m[1]) + '-' + p2(m[2]); }
  return '';
}
function days(a, b){ var x = Date.parse(s(a).slice(0, 10)), y = Date.parse(s(b).slice(0, 10)); return isFinite(x) && isFinite(y) ? Math.round((y - x) / 864e5) : NaN; }
function money(n){ var v = r2(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function hash(t){ var h = 5381; t = s(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }
/* an invoice / ticket number however it is printed: "INV# 0012345-00" = "12345" */
function invKey(v){ var k = s(v).toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-0{1,3}$/, '').replace(/-/g, ''); k = k.replace(/^([A-Z]*)0+(\d)/, '$1$2'); return k.length >= 3 && /\d/.test(k) ? k : ''; }
function poKey(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

/* ── GrayCo's own office (old and new) — a ticket billed / shipped to the office names NO job ── */
var OWN_RE = /\b(?:40(?:07|14)\s+Broadway|579[26]\s+Ferguson)(?:\s+R(?:oa)?d\b\.?)?(?:[,\s]+Bartlett)?(?:[,\s]+TN)?(?:\s+3813[45](?:-\d{4})?)?/gi;
function ownRe(extra){
  var a = arr([]).concat(Array.isArray(extra) ? extra : []).map(s).filter(Boolean).map(function(x){ return x.split(',')[0].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); }).filter(function(x){ return x.length >= 6; });
  return a.length ? new RegExp(OWN_RE.source + '|' + a.join('|'), 'gi') : OWN_RE;
}
function isOwn(text, extra){ var re = ownRe(extra); re.lastIndex = 0; var r = re.test(s(text)); re.lastIndex = 0; return r; }
function stripOwn(text, extra){ var re = ownRe(extra); re.lastIndex = 0; var r = s(text).replace(re, ' [GrayCo office] '); re.lastIndex = 0; return r; }

/* ── 1. the accounts ── */
var DEFAULTS = [
  { key: 'homedepot', name: 'Home Depot Pro', program: 'Pro Xtra / Pro account', re: /home\s*depot|homedepot|\bthd\b/i, domains: ['homedepot.com'] },
  { key: 'lowes', name: "Lowe's Pro", program: "Lowe's Pro / Business Account", re: /\blowe'?s\b|\blowes\b/i, domains: ['lowes.com'] },
  { key: 'farrell', name: 'Farrell-Calhoun Paint', program: 'House charge account', re: /farrell[\s-]*calhoun/i, domains: ['farrell-calhoun.com', 'farrellcalhoun.com'] },
  { key: 'ferguson', name: 'Ferguson', program: 'Ferguson online account', re: /\bferguson\b(?!\s+r(?:oa)?d\b)/i, domains: ['ferguson.com'] },
  { key: 'sherwin', name: 'Sherwin-Williams', program: 'PRO+ / commercial account', re: /sherwin/i, domains: ['sherwin.com', 'sherwin-williams.com'] },
  { key: 'abc', name: 'ABC Supply', program: 'ABC Supply account', re: /abc\s*supply|abcsupply/i, domains: ['abcsupply.com'] },
  { key: 'srs', name: 'SRS Distribution', program: 'SRS account', re: /srs\s*distribution|srsdistribution|suncoast\s+roofers|heritage\s+building/i, domains: ['srsdistribution.com'] },
  { key: 'beacon', name: 'Beacon', program: 'Beacon PRO+', re: /\bbeacon\b|\bbecn\b/i, domains: ['becn.com', 'beaconroofing.com'] },
  { key: '84lumber', name: '84 Lumber', program: '84 Lumber account', re: /84\s*lumber/i, domains: ['84lumber.com'] },
  { key: 'gulfeagle', name: 'Gulfeagle Supply', program: 'Gulfeagle account', re: /gulf\s*eagle/i, domains: ['gulfeagle.com'] }
];
function cleanDomain(d){ d = low(d).replace(/^.*@/, '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, ''); return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : ''; }
function last4(v){ var d = s(v).replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; }
/* what the office typed → a safe account (never a full account number) */
function cleanAccount(a, base){
  a = obj(a); base = base || {};
  var doms = [].concat(base.domains || [], Array.isArray(a.domains) ? a.domains : s(a.domains).split(/[\s,;]+/)).map(cleanDomain).filter(function(d, i, l){ return d && l.indexOf(d) === i; }).slice(0, 12);
  var yn = function(v){ return v === true || v === false ? v : null; };
  var setup = obj(a.setup), st = {}; ['email', 'po', 'statement', 'orders'].forEach(function(k){ if (setup[k] === true) st[k] = true; });
  var out = { id: s(a.id || base.key).slice(0, 40), key: s(a.key || base.key).slice(0, 40), name: s(a.name || base.name).slice(0, 80), program: s(a.program || base.program).slice(0, 80),
    acctLast4: last4(a.acctLast4 || a.account || a.accountNo), terms: s(a.terms).slice(0, 40), creditLimit: a.creditLimit != null && s(a.creditLimit) !== '' ? r2(a.creditLimit) : null,
    rep: s(a.rep).slice(0, 80), repPhone: s(a.repPhone).slice(0, 30), sendsFrom: cleanDomain(a.sendsFrom) ? low(a.sendsFrom).slice(0, 120) : '', domains: doms,
    invoicesToUs: yn(a.invoicesToUs), setup: st, charge: a.charge === false ? false : true,
    balance: a.balance != null && s(a.balance) !== '' ? r2(a.balance) : null, balanceAt: ymd(a.balanceAt), balanceBy: s(a.balanceBy).slice(0, 80),
    archived: a.archived === true, custom: !base.key, upd: s(a.upd || a.at), by: s(a.by).slice(0, 80) };
  return out;
}
function accounts(stored){
  var items = obj(obj(stored).items || stored), out = [], seen = {};
  DEFAULTS.forEach(function(d){ var x = cleanAccount(Object.assign({}, items[d.key] || {}, { id: d.key, key: d.key }), d); x.re = d.re; out.push(x); seen[d.key] = 1; });
  Object.keys(items).forEach(function(k){ if (seen[k]) return; var a = cleanAccount(Object.assign({ id: k }, items[k])); if (!a.name) return; var w = a.name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(function(x){ return x.length >= 3 && !/^(inc|llc|the|supply|pro|company|co)$/i.test(x); }); a.re = w.length ? new RegExp('\\b' + w.slice(0, 2).join('[\\s-]*') + '\\b', 'i') : null; out.push(a); });
  return out;
}
function domainOf(email){ var m = /@([a-z0-9.-]+)/i.exec(s(email)); return m ? low(m[1]) : ''; }
function domainHit(dom, list){ return list.some(function(d){ return dom === d || dom.slice(-(d.length + 1)) === '.' + d; }); }
/* { email, name, text } → the account (its e-mail domain first; else its name printed on it — never GrayCo's own "Ferguson Rd") */
function accountFor(o, list){
  o = o || {}; list = list || accounts({});
  var dom = domainOf(o.email);
  if (dom) { for (var i = 0; i < list.length; i++) if (domainHit(dom, list[i].domains)) return list[i]; }
  var t = stripOwn([o.name, o.vendor, o.text].map(s).join(' \n '));
  for (var j = 0; j < list.length; j++) if (list[j].re && list[j].re.test(t)) return list[j];
  return null;
}

/* ── 3. how it was paid ── */
var CARDS = [[/\bVISA\b/, 'Visa'], [/\bMASTER\s*CARD\b|\bMASTERCARD\b|\bM\/?C\b(?=[\s#*X]*\d{0,4})/, 'Mastercard'], [/\bAMEX\b|\bAMERICAN\s+EXPRESS\b/, 'Amex'], [/\bDISCOVER\b|\bDISC\b/, 'Discover'], [/\bDEBIT\b/, 'Debit card']];
var CHARGE_RE = /\bHOUSE\s+CHARGE\b|\bCHARGE\s+(?:TO\s+)?ACCOUNT\b|\bON\s+ACCOUNT\b|\bACCOUNT\s+CHARGE\b|\bACCT\s+CHARGE\b|\bSTORE\s+ACCOUNT\b|\bPRO\s+ACCOUNT\b|\bCOMMERCIAL\s+(?:ACCOUNT|CREDIT)\b|\bPRO\s*X?TRA\s+CREDIT\b|\bBUSINESS\s+ACCOUNT\b|\bLAR\b|\bACCOUNTS?\s+RECEIVABLE\b|\bCHARGE\s+SALE\b|\bCHARGED\s+TO\s+(?:YOUR\s+)?ACCOUNT\b|\bACCT\s*#?\s*\d*\s+CHARGE\b|(?:^|\n)\s*CHARGE\s+\$?\s*[\d,]+\.\d{2}/;
var NOT_CHARGE = /\b(?:SERVICE|FINANCE|DELIVERY|FUEL|LATE|RESTOCK(?:ING)?|CORE|BAG|ENVIRONMENTAL|ENV)\s+CHARGES?\b/g;
/* text → { paidWith: charge | card | cash | check | unknown, card, last4, label, why, look } */
function tender(text){
  var t = s(text).toUpperCase().replace(NOT_CHARGE, ' ').replace(/\bREMIT\b[\s\S]{0,40}?\bCHECK\s+TO\b/g, ' ').replace(/\bMAKE\s+CHECKS?\s+PAYABLE\b/g, ' ');
  var found = [], out = { paidWith: 'unknown', card: '', last4: '', label: 'Unknown', why: '', look: true };
  if (CHARGE_RE.test(t)) found.push('charge');
  var card = '';
  CARDS.forEach(function(c){ if (!card && c[0].test(t)) card = c[1]; });
  var tendered = /\b(?:CARD|CREDIT|DEBIT|VISA|AMEX|MASTERCARD|DISCOVER)\b[^\n]{0,40}(?:\*|X{2,}|#|ENDING)/.test(t) || /\bCREDIT\s+CARD\b|\bCARD\s+(?:TYPE|#|NO)\b|\bCHIP\s+READ\b|\bCONTACTLESS\b|\bAPPROVAL\s*(?:CODE|#)|\bAUTH(?:ORIZATION)?\s*(?:CODE|#)/.test(t);
  if (card && (tendered || /\b(?:VISA|AMEX|MASTERCARD|DISCOVER|DEBIT)\b\s*[\s:$]*[\d,]+\.\d{2}/.test(t) || /\b(?:VISA|AMEX|MASTERCARD|DISCOVER|DEBIT)\b[^\n]{0,30}\d{4}\b/.test(t))) found.push('card');
  else if (!card && /\bCREDIT\s+CARD\b/.test(t)) { found.push('card'); card = 'Card'; }
  if (/(?:^|\n|\s)CASH\b(?!\s*BACK\b)(?:\s*(?:TEND(?:ERED)?|PAID|SALE))?\s*[:$]?\s*[\d,]*\.?\d*/.test(t) && /\bCASH\b(?!IER)/.test(t) && !/\bCASH\s+BACK\b/.test(t.replace(/\bCASH\s+BACK\s*\$?\s*0?\.00\b/g, ''))) {
    if (/\bCASH\b\s*(?:TEND(?:ERED)?|PAID|SALE)?\s*[:$]?\s*[\d,]+\.\d{2}|\bCHANGE\s+(?:DUE)?\s*[:$]?\s*[\d,]*\.\d{2}|\bPAID\s+(?:IN\s+|WITH\s+|BY\s+)?CASH\b/.test(t)) found.push('cash');
  }
  if (/\b(?:CHECK|CHK|CHEQUE)\s*(?:#|NO\.?|NUMBER|TEND(?:ERED)?)\s*:?\s*\d|\bPAID\s+BY\s+CHECK\b|\bCHECK\s+TENDERED\b/.test(t)) found.push('check');
  /* "PO#" / "Terms NET 30" and no other tender → on the account (owner's rule: a PO on a ticket with no card / cash = a charge) */
  if (!found.length && (/\bTERMS\b[\s:]*NET\s*\d+|\bNET\s+\d{1,2}\s+DAYS\b/.test(t) || /\b(?:CUST(?:OMER)?\s*)?P\.?O\.?\s*#\s*:?\s*[A-Z0-9-]{3,}/.test(t))) { found.push('charge'); out.why = 'terms / a PO and no card, cash or check on it'; }
  if (found.length > 1) { out.why = 'it shows ' + found.join(' and ') + ' — look at the ticket'; return out; }
  if (!found.length) { out.why = 'no tender line could be read'; return out; }
  var k = found[0]; out.paidWith = k; out.look = false;
  if (k === 'card') {
    out.card = card || 'Card';
    var m = /(?:X{2,}|\*{2,}|#|ENDING(?:\s+IN)?|ACCT|ACCOUNT|CARD)[\s:*X#-]*(\d{4})\b/.exec(t.slice(t.search(/VISA|AMEX|MASTER|DISCOVER|DEBIT|CREDIT|CARD/)));
    out.last4 = m ? m[1] : '';
    out.label = out.card + (out.last4 ? ' …' + out.last4 : '');
  } else out.label = { charge: 'Charge account', cash: 'Cash', check: 'Check' }[k];
  if (!out.why) out.why = { charge: 'it says charge / on account', card: 'a card tender line', cash: 'a cash tender line', check: 'a check tender line' }[k];
  return out;
}
/* an expense's stored tender, else its pay method words (never guessed from the vendor) */
function paidOf(e){
  e = e || {};
  if (e.paidWith && typeof e.paidWith === 'object' && s(e.paidWith.paidWith)) return e.paidWith;
  if (typeof e.paidWith === 'string' && /^(charge|card|cash|check|unknown)$/.test(e.paidWith)) { var l4 = last4(e.cardLast4); return { paidWith: e.paidWith, card: s(e.cardType), last4: l4, label: e.paidWith === 'card' ? (s(e.cardType) || 'Card') + (l4 ? ' …' + l4 : '') : { charge: 'Charge account', cash: 'Cash', check: 'Check', unknown: 'Unknown' }[e.paidWith] }; }
  var pm = low(e.payMethod || e.method || e.paidBy) + ' ' + low(e.source);
  if (/card statement|creditcard|credit card|\bcard\b|amex|visa|debit/.test(pm)) return { paidWith: 'card', card: 'Card', last4: last4(e.cardLast4 || e.last4), label: 'Card' + (last4(e.cardLast4 || e.last4) ? ' …' + last4(e.cardLast4 || e.last4) : '') };
  if (/\bcash\b/.test(pm)) return { paidWith: 'cash', label: 'Cash' };
  if (/\bcheck\b|\bchk\b/.test(pm)) return { paidWith: 'check', label: 'Check' };
  if (/bill \(to pay\)|on account|charge|\bterms\b|\bnet ?\d/.test(pm)) return { paidWith: 'charge', label: 'Charge account' };
  return { paidWith: 'unknown', label: 'Unknown' };
}
function isCardLine(e){ return /card statement|creditcard|card import|cc import|statement import/i.test(s(e.source) + ' ' + s(e.importedFrom)) || !!(e.ccTransId || e.cardTxnId); }
function paidFlag(e){ return e.paid === true || /^paid$/i.test(s(e.status)) || !!s(e.paidAt) || !!s(e.paidOnStatement) || !!(e.supPay && e.supPay.paid); }
/* 🧾 Charge – owed · 📄 Billed · ✅ Paid (card …1234 / cash / check) */
function payStatus(e, billed){
  var p = paidOf(e);
  if (p.paidWith === 'card' || p.paidWith === 'cash' || p.paidWith === 'check') return { k: 'paid', chip: '✅ Paid (' + (p.label || p.paidWith) + ')', paidWith: p.paidWith };
  if (paidFlag(e)) return { k: 'paid', chip: '✅ Paid', paidWith: p.paidWith };
  if (p.paidWith === 'charge') return billed ? { k: 'billed', chip: '📄 Billed', paidWith: 'charge' } : { k: 'owed', chip: '🧾 Charge – owed', paidWith: 'charge' };
  return { k: 'unknown', chip: '❔ How was it paid?', paidWith: 'unknown' };
}

/* ── 2. reading a supplier's mail / ticket ── */
var STMT_RE = /\bstatement\s+(?:date|of\s+account|period|no\.?|#)|\bbalance\s+forward\b|\bprevious\s+balance\b|\baccount\s+statement\b|\bmonthly\s+statement\b/i;
var ORDER_RE = /\border\s+(?:confirmation|confirmed|#|number|received)|\bhas\s+shipped\b|\bready\s+for\s+pick\s?up\b|\bdelivery\s+(?:date|confirmation|scheduled)\b|\bsales\s+order\b|\bwill\s+call\b|\bpacking\s+slip\b/i;
var RECEIPT_RE = /\be-?receipt\b|\breceipt\b|\bthank\s+you\s+for\s+(?:your\s+)?(?:purchase|shopping)\b|\bpaid\s+in\s+full\b/i;
var INVOICE_RE = /\binvoice\b|\binv\s*#|\bbill(?:ing)?\b|\bamount\s+due\b|\bbalance\s+due\b|\bhouse\s+charge\b|\bcharge\s+ticket\b/i;
/* { subject, text, fileNames, hint } → { kind, why } — hint: the inbox's own kind (statement / receipt / order / sub_invoice) */
function classify(o){
  o = o || {}; var head = s(o.subject) + ' ' + s(o.fileNames), body = s(o.text).slice(0, 8000), hint = low(o.hint);
  if (hint === 'statement' || STMT_RE.test(head) || (/\bstatement\b/i.test(head) && !/\binvoice\s*#/i.test(head)) || (STMT_RE.test(body) && !INVOICE_RE.test(head))) return { kind: 'statement', why: 'it says statement' };
  if (ORDER_RE.test(head) && !/\binvoice\b/i.test(head)) return { kind: 'order', why: 'an order / delivery confirmation' };
  if (INVOICE_RE.test(head)) return { kind: 'invoice', why: 'the subject / file says invoice' };
  if (hint === 'receipt' || RECEIPT_RE.test(head)) return { kind: 'receipt', why: hint === 'receipt' ? 'sent to receipts@' : 'the subject says receipt' };
  if (hint === 'order' || ORDER_RE.test(body.slice(0, 1500))) return { kind: 'order', why: 'an order / delivery confirmation' };
  if (INVOICE_RE.test(body.slice(0, 3000)) || hint === 'sub_invoice') return { kind: 'invoice', why: 'the e-mail says invoice / amount due' };
  if (RECEIPT_RE.test(body.slice(0, 3000))) return { kind: 'receipt', why: 'the e-mail says receipt' };
  return { kind: 'other', why: 'not an invoice, statement, order or receipt' };
}
var DATE_SRC = '(\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{4}-\\d{1,2}-\\d{1,2})';
var LABELS = /^(cust(?:omer)?\b|job\b|terms\b|ship\b|date\b|po\b|p\.o\.|sold\b|bill\b|store\b|qty\b|item\b|description\b|salesperson\b|ph\b|phone\b|via\b|order\b|invoice\b|page\b|[.\-_:#]*$)/i;
function field(t, re){
  var m = re.exec(t); if (!m) return '';
  var v = s(m[1]).split(/\s{2,}|\t/)[0].replace(/^[:#\s]+/, '').trim();
  if (!v || LABELS.test(v) || /^[.\-_]+$/.test(v)) return '';
  return v.slice(0, 60);
}
function amountAt(t, labels){
  for (var i = 0; i < labels.length; i++) {
    var re = new RegExp('(?:^|\\n|\\s)' + labels[i] + '\\s*[:$]?\\s*\\$?\\s*(\\(?-?[\\d,]+\\.\\d{2}\\)?)', 'i'), m = re.exec(t);
    if (m) return r2(num(m[1]));
  }
  return null;
}
/* a statement line: a date, a document #, an amount (stmt-read.js lineOf, the same rule) */
var AMT_G = /\(?-?\$?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?CR)?/g;
function stmtLine(raw){
  var t = s(raw); if (!t) return null;
  var d = new RegExp(DATE_SRC).exec(t); if (!d) return null;
  var amts = t.match(AMT_G); if (!amts || !amts.length) return null;
  if (/balance\s+forward|previous\s+balance|statement\s+date|total|amount\s+due|aging|current\b.*\b30\b/i.test(t)) return null;
  var rest = t.replace(d[0], ' ').replace(AMT_G, ' ');
  var n = /\b(?:inv(?:oice)?\.?\s*#?\s*)?([A-Z]{0,3}-?\d{3,}(?:-\d{1,3})?)\b/i.exec(rest); if (!n) return null;
  var pay = /\b(payment|pymt|paid|check\s*#?\s*\d)/i.test(rest), cr = /\bcredit|\bCR\b|return/i.test(t) || num(amts[0]) < 0;
  return { date: ymd(d[0]), invNo: n[1], amount: r2(cr && num(amts[0]) > 0 ? -num(amts[0]) : num(amts[0])), credit: cr, payment: pay };
}
function stmtLines(text){ return s(text).split(/\r?\n/).map(stmtLine).filter(Boolean).slice(0, 300); }
/* labelled fields only; blank when not printed (never a guess) */
function readFields(text, subject, opt){
  opt = opt || {};
  var raw = s(subject) + '\n' + s(text), t = raw.replace(/\r/g, '');
  var f = {};
  f.invoiceNo = field(t, /\b(?:invoice|inv|ticket|transaction|trans|receipt|document|doc)\.?\s*(?:#|no\.?|number|num)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{2,24})/i);
  if (f.invoiceNo && !/\d/.test(f.invoiceNo)) f.invoiceNo = '';
  f.orderNo = field(t, /\b(?:order|sales\s+order|so)\s*(?:#|no\.?|number)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,24})/i);
  if (f.orderNo && !/\d/.test(f.orderNo)) f.orderNo = '';
  f.amount = amountAt(t, ['grand\\s+total', 'invoice\\s+total', 'total\\s+due', 'amount\\s+due', 'balance\\s+due', 'house\\s+charge', 'total\\s+amount', 'total']);
  f.subtotal = amountAt(t, ['sub\\s*-?\\s*total']); f.tax = amountAt(t, ['sales\\s+tax', 'tax']);
  var dm = new RegExp('\\b(?:invoice|ticket|order|transaction|sale|statement)?\\s*date\\s*[:#]?\\s*' + DATE_SRC, 'i').exec(t) || new RegExp(DATE_SRC).exec(t);
  f.date = dm ? ymd(dm[1]) : '';
  f.po = field(t, /\b(?:cust(?:omer)?\s*)?(?:p\.?o\.?|purchase\s+order)\s*(?:#|no\.?|number)?\s*(?:\/\s*job\s*name)?\s*[:#]\s*([^\n]*)/i) || field(t, /\bpurchase\s+order\s+([A-Z0-9-]{3,})/i);
  f.jobName = field(t, /\b(?:cust(?:omer)?\s+job|job\s*(?:name|#)|job)\s*[:#]\s*([^\n]*)/i) || field(t, /\bcust(?:omer)?\s+job\s+([^\n]*)/i);
  if (f.po && f.jobName && f.po === f.jobName) f.jobName = '';
  var sh = /\b(?:ship\s*to|deliver\s*to|job\s*site|site\s+address)\s*:?\s*([^\n]+(?:\n[^\n]+)?)/i.exec(t);
  f.shipTo = sh ? s(sh[1]).replace(/\s+/g, ' ').slice(0, 120) : '';
  f.ownAddress = isOwn(t, opt.own);
  if (f.shipTo && isOwn(f.shipTo, opt.own)) f.shipTo = '';   /* GrayCo's own office is never a job address */
  var tm = /\bterms\s*:?\s*(net\s*\d+[^\n]{0,12}|due\s+on\s+receipt|cod)\b/i.exec(t) || /\b(net\s+\d{1,2}\s+days)\b/i.exec(t);
  f.terms = tm ? s(tm[1]).replace(/\s+/g, ' ').toUpperCase() : '';
  var rb = /\b(?:rec(?:eive)?v?'?d\s+by|received\s+by|picked\s+up\s+by|pickup\s+by)\s*:?\s*([A-Za-z][A-Za-z.' -]{2,40})/i.exec(t);
  f.receivedBy = rb ? s(rb[1]).replace(/\s{2,}.*$/, '').trim() : '';
  f.paint = /\bSW\s?\d{4}\b|\b(?:int|ext)\s+(?:flat|satin|semi|eggshell|gloss)\b|\bpaint\b|\bprimer\b/i.test(t);
  f.category = f.paint ? 'Materials' : '';
  f.subCategory = f.paint ? 'Paint' : '';
  var st = STMT_RE.test(t);
  if (st) {
    var sd = new RegExp('statement\\s*date\\s*[:#]?\\s*' + DATE_SRC, 'i').exec(t) || new RegExp('(?:as\\s+of|closing\\s+date|through)\\s*[:#]?\\s*' + DATE_SRC, 'i').exec(t);
    f.stmtDate = sd ? ymd(sd[1]) : '';
    f.balance = amountAt(t, ['new\\s+balance', 'total\\s+due', 'amount\\s+due', 'balance\\s+due', 'ending\\s+balance', 'total\\s+balance']);
    f.lines = stmtLines(t);
  }
  return f;
}
/* the existing reader's answer (subinv / the 💳 receipt reader: { invoiceNumber, total, invoiceDate, po, customer, jobAddress }) wins
   over a text read; the text fills only what it left blank */
function merge(read, f){
  read = obj(read); var o = Object.assign({}, f);
  if (s(read.invoiceNumber)) o.invoiceNo = s(read.invoiceNumber);
  if (num(read.total)) o.amount = r2(read.total);
  if (ymd(read.invoiceDate || read.date)) o.date = ymd(read.invoiceDate || read.date);
  if (s(read.po)) o.po = s(read.po);
  if (s(read.jobName || read.customer) && !o.jobName) o.jobName = s(read.jobName || read.customer);
  if (s(read.jobAddress) && !o.shipTo) o.shipTo = s(read.jobAddress);
  return o;
}
/* a supplier's e-mail / ticket → rec.sup (null when it is no supplier's) */
function tag(mail, opt){
  mail = mail || {}; opt = opt || {};
  var list = opt.accounts && opt.accounts.length && opt.accounts[0].key ? opt.accounts : accounts(opt.accounts);
  var from = s(mail.from && typeof mail.from === 'object' ? mail.from.email : mail.from), fromName = s(mail.from && typeof mail.from === 'object' ? mail.from.name : mail.fromName);
  var text = s(opt.fileText) + '\n' + s(mail.text);
  var a = accountFor({ email: from, name: fromName, text: s(mail.subject) + '\n' + text.slice(0, 4000) }, list);
  if (!a) return null;
  var c = classify({ subject: mail.subject, text: text, fileNames: arr(mail.files).map(function(x){ return s(x.name); }).join(' '), hint: opt.kind });
  if (opt.kind === 'statement') c = { kind: 'statement', why: 'read as a statement' };
  var f = merge(opt.read, readFields(text, mail.subject, { own: opt.own }));
  if (f.shipTo && isOwn(f.shipTo, opt.own)) f.shipTo = '';
  var tn = c.kind === 'statement' || c.kind === 'order' ? null : tender(text + '\n' + s(opt.read && opt.read.tenderLines));
  var look = [];
  if (c.kind === 'invoice' || c.kind === 'receipt') {
    if (!(f.amount > 0)) look.push('amount'); if (!f.invoiceNo) look.push('invoice / ticket #'); if (!f.date) look.push('date');
    if (!f.po && !f.jobName && !f.shipTo) look.push('job (no PO, job name or ship-to on it)');
    if (tn && tn.paidWith === 'unknown') look.push('how it was paid');
  }
  if (c.kind === 'statement' && f.balance == null) look.push('statement balance');
  var out = { acct: a.id, acctName: a.name, kind: c.kind, why: c.why, invoiceNo: f.invoiceNo, orderNo: f.orderNo, amount: f.amount, subtotal: f.subtotal, tax: f.tax, date: f.date,
    po: f.po, jobName: f.jobName, shipTo: f.shipTo, ownAddress: !!f.ownAddress, terms: f.terms, receivedBy: f.receivedBy, category: f.category, subCategory: f.subCategory, look: look, at: s(opt.at) || new Date().toISOString() };
  if (tn) { out.paidWith = tn.paidWith; out.tender = { paidWith: tn.paidWith, card: tn.card, last4: tn.last4, label: tn.label, why: tn.why }; }
  if (c.kind === 'statement') { out.stmtDate = f.stmtDate || f.date; out.balance = f.balance; out.lines = (f.lines || []).slice(0, 300); }
  return out;
}
/* a stored gc_mail_money record (kept before this patch: no rec.sup) → its tag, from what was kept */
function tagRec(rec, list, own){
  if (!rec) return null; if (rec.sup && rec.sup.acct) return rec.sup;
  var si = obj(rec.si), st = obj(rec.stmt);
  var kind = rec.kind === 'statement' ? 'statement' : rec.kind === 'receipt' ? 'receipt' : rec.kind === 'sub_invoice' ? 'sub_invoice' : '';
  if (!kind) return null;
  var t = tag({ from: { email: rec.from, name: rec.fromName }, subject: rec.subject, text: s(st.text) + '\n' + s(rec.text), files: rec.files }, { accounts: list, kind: kind, read: si.read, own: own, at: rec.at });
  if (t && rec.kind === 'statement') { if (t.balance == null && st.total != null) t.balance = r2(st.total); if (!t.stmtDate && st.stmtDate) t.stmtDate = st.stmtDate; }
  return t;
}

/* ── who may see / change it: owners / admins and the office (by role, never a name) ── */
function canSee(u){ u = u || {}; var r = low(u.role) + ' ' + low(u.profile) + ' ' + low(u.payType); return /\b(admin|owner|office|bookkeep|accounting|accountant)/.test(r) && !/\b(field|crew|laborer)\b/.test(low(u.role)); }

/* ── the setup steps per supplier (the page's panel; docs/SUPPLIER_EMAIL_SETUP.md says the same in full) ── */
var ASK = 'Call your rep / the store Pro desk and ask for: ';
var SETUP = {
  homedepot: ['Sign in at homedepot.com with the Pro Xtra / Pro account admin login → Account → Profile / Account settings → change the account e-mail for receipts to invoices@grayco-cs.com (or add it as a user).', 'Pro Xtra → Purchase Tracking: turn on "Job name / PO required at checkout".', ASK + 'invoices and monthly statements for the commercial / Pro charge account e-mailed to invoices@grayco-cs.com; order confirmations to orders@grayco-cs.com.'],
  lowes: ['Sign in at lowes.com (MyLowe\'s Pro) → Account → e-mail preferences: receipts to invoices@grayco-cs.com.', ASK + 'the Lowe\'s Business Account / LAR set to "PO / job name required"; statements and invoices e-mailed to invoices@grayco-cs.com.'],
  farrell: [ASK + 'house-charge tickets and the monthly statement e-mailed to invoices@grayco-cs.com, and "Cust PO#" REQUIRED on every house charge (no PO = no charge).'],
  ferguson: ['Sign in at ferguson.com → My Account → Account settings: invoice and statement e-mail = invoices@grayco-cs.com; order confirmations = orders@grayco-cs.com.', ASK + 'a required PO / job name on every order on the account.'],
  sherwin: ['Sign in at sherwin-williams.com (PRO+ / commercial account) → Account → e-mail for receipts / invoices = invoices@grayco-cs.com.', ASK + '"PO / job name required" on the commercial account, and the monthly statement e-mailed to invoices@grayco-cs.com.'],
  abc: ['ABC Supply myABCsupply → Account → invoices & statements by e-mail to invoices@grayco-cs.com; order confirmations to orders@grayco-cs.com.', ASK + 'a PO required on every order.'],
  srs: [ASK + 'invoices and statements e-mailed to invoices@grayco-cs.com, order / delivery confirmations to orders@grayco-cs.com, and a PO required on every order.'],
  beacon: ['Beacon PRO+ → Account → notification e-mails: invoices / statements to invoices@grayco-cs.com, orders to orders@grayco-cs.com.', ASK + 'a PO / job name required on every order.'],
  '84lumber': [ASK + 'invoices and statements e-mailed to invoices@grayco-cs.com, orders to orders@grayco-cs.com, and a PO required.'],
  gulfeagle: [ASK + 'invoices and statements e-mailed to invoices@grayco-cs.com, orders to orders@grayco-cs.com, and a PO required.']
};
function setupFor(a){ return SETUP[s(a && a.key)] || [ASK + 'invoices and statements e-mailed to invoices@grayco-cs.com, order confirmations to orders@grayco-cs.com, and a PO / job name required on every purchase on the account.']; }

/* ════ 4. THE DOUBLE CHECK ════
   input: { accounts (stored), mail: gc_mail_money list, done: gc_mail_money_done, orders: gc_orders, expenses, projects, statements: gc_sup_statements,
            decisions: gc_supplier_checks items, staff: users, decide: matchok.decide (optional), today, own: [office addresses], invRef: { expId: expense } }
   → { accounts: [summary], issues: [ … ], links: [{ a, b, why, sure }], byJob: { pid: { lines, owed } }, tickets: [ … ] } */
var CLOSED = /complete|closed|lost|cancel|archiv|dead|declin/i;
function check(input){
  input = input || {};
  var today = ymd(input.today) || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), own = input.own;
  var list = accounts(input.accounts), byId = {}; list.forEach(function(a){ byId[a.id] = a; });
  var done = obj(input.done), dec = obj(obj(input.decisions).items || input.decisions);
  var projects = arr(input.projects).filter(function(p){ return p.id != null && !p.deleted; }), P = {}; projects.forEach(function(p){ P[s(p.id)] = p; });
  var links = [], linked = {}, issues = [];
  function link(a, b, why, sure){ links.push({ a: a, b: b, why: why, sure: !!sure }); (linked[a] = linked[a] || []).push(b); (linked[b] = linked[b] || []).push(a); }
  function isLinked(a, b){ return (linked[a] || []).indexOf(b) >= 0; }
  /* manual links the office approved */
  Object.keys(dec).forEach(function(k){ var d = dec[k]; if (d && d.status === 'applied' && Array.isArray(d.link) && d.link.length === 2) link(s(d.link[0]), s(d.link[1]), 'linked by ' + (s(d.by) || 'the office'), true); });

  /* ── the documents ── */
  var INV = [], STM = [], LOOK = [];
  arr(input.mail).forEach(function(rec){
    if (!rec.id || (done[rec.id] && done[rec.id].skip)) return;
    var t = tagRec(rec, list, own); if (!t || !byId[t.acct]) return;
    var si = obj(rec.si), doc = { id: s(rec.id), acct: t.acct, kind: t.kind, invNo: s(t.invoiceNo), k: invKey(t.invoiceNo), amount: t.amount, date: t.date || s(rec.at).slice(0, 10), po: s(t.po), jobName: s(t.jobName),
      shipTo: s(t.shipTo), receivedBy: s(t.receivedBy), look: arr([]).concat(t.look || []), rec: rec, sup: t, at: s(rec.at), file: arr(rec.files)[0] || null, booked: done[rec.id] && done[rec.id].expId ? s(done[rec.id].expId) : '',
      jobPid: si.job && si.job.pid && (si.route === 'book' || si.certain) ? s(si.job.pid) : '', route: s(si.route), dupExp: si.dup && si.dup.expId ? s(si.dup.expId) : '', paidWith: s(t.paidWith), tender: t.tender || null };
    if (t.kind === 'statement') { doc.stmtDate = t.stmtDate || doc.date; doc.balance = t.balance; doc.lines = arr(t.lines); STM.push(doc); }
    else if (t.kind === 'invoice' || (t.kind === 'receipt' && rec.kind !== 'receipt')) INV.push(doc);
    if (t.kind !== 'order' && t.kind !== 'other' && doc.look.length) LOOK.push(doc);
  });
  var ORD = arr(input.orders).map(function(o){ var a = accountFor({ email: o.from, name: o.supplier }, list); return a ? { id: s(o.id), acct: a.id, orderNo: s(o.orderNo), k: invKey(o.orderNo), po: s(o.poRef), pid: s(o.pid), date: s(o.deliveryDate || o.at).slice(0, 10) } : null; }).filter(Boolean);
  /* every supplier cost row (tickets, receipts, card lines, bills booked from e-mail) */
  var EXP = [], CARDL = [];
  arr(input.expenses).forEach(function(e){
    if (!e.id || e.deleted || e._deleted || e.archived || e._dupOf || /^(void|voided|deleted|denied|rejected|archived|duplicate)$/i.test(s(e.status))) return;
    if (/^(payment|mpo|cardpayment|income)$/i.test(s(e.type))) return;
    var amt = r2(e.amt != null ? e.amt : e.amount); if (!amt) return;
    var card = isCardLine(e), a = accountFor({ name: s(e.vendor || e.payee || e.sub || e.aiVendor), text: s(e.desc || e.description) + ' ' + s(e.memo) }, list);
    var row = { id: s(e.id), acct: a ? a.id : '', amount: amt, date: s(e.date).slice(0, 10), invNo: s(e.invNum || e.ticketNo || e.ref), k: invKey(e.invNum || e.ticketNo || e.ref), po: s(e.po), pid: s(e.pid || e.jobId), overhead: e.overhead === true,
      mailId: s(e.mailId), pay: paidOf(e), card: card, e: e, by: s(e.enteredBy || e.by || e.addedBy || e.createdBy), receivedBy: s(e.receivedBy) };
    if (card) CARDL.push(row);
    if (a) EXP.push(row);
  });
  arr(input.cardLines).forEach(function(c){ CARDL.push({ id: s(c.id), acct: (accountFor({ name: s(c.desc || c.vendor || c.merchant) }, list) || {}).id || '', amount: r2(c.amount), date: s(c.date).slice(0, 10), card: true }); });
  var EX = {}; EXP.forEach(function(x){ EX[x.id] = x; });

  /* ── sure links: invoice ↔ ticket / cost row ── */
  INV.forEach(function(d){
    EXP.forEach(function(x){
      if (x.acct !== d.acct || x.card) return;
      if (x.mailId && x.mailId === d.id) return link(d.id, x.id, 'the cost was booked from this e-mail', true);
      if (d.booked && d.booked === x.id) return link(d.id, x.id, 'booked from this e-mail', true);
      if (d.k && x.k && d.k === x.k) return link(d.id, x.id, 'the same invoice / ticket # ' + d.invNo, true);
      if (d.amount > 0 && cents(d.amount) === cents(x.amount) && d.date && d.date === x.date && ((d.po && x.po && poKey(d.po) === poKey(x.po)) || !d.k || !x.k)) return link(d.id, x.id, (d.po && x.po ? 'PO ' + d.po + ' + ' : 'the same supplier + ') + 'date + exact total', true);
    });
  });
  INV.forEach(function(d){ ORD.forEach(function(o){ if (o.acct === d.acct && o.k && (o.k === invKey(d.sup.orderNo) || o.k === d.k)) link(d.id, 'ORD:' + o.id, 'the same order #', true); }); });
  /* statement lines ↔ invoices / tickets (the invoice # only is sure) */
  var SL = [];
  STM.forEach(function(st){ st.lines.forEach(function(l, i){ var id = 'SL:' + st.id + ':' + i; l = Object.assign({ id: id, stmt: st, acct: st.acct, k: invKey(l.invNo) }, l); SL.push(l);
    INV.forEach(function(d){ if (d.acct === l.acct && d.k && d.k === l.k) link(id, d.id, 'invoice # ' + l.invNo + ' on the statement', true); });
    EXP.forEach(function(x){ if (x.acct === l.acct && !x.card && x.k && x.k === l.k) link(id, x.id, 'ticket # ' + l.invNo + ' on the statement', true); }); }); });

  function cost(id){ return (linked[id] || []).filter(function(o){ return EX[o] && !EX[o].card; }); }
  function billed(x){ return (linked[x.id] || []).some(function(o){ return /^SL:|^MM-/.test(o) || INV.some(function(d){ return d.id === o; }); }); }
  function add(it){
    it.id = it.type + ':' + it.ref; it.sig = s(it.sig || hash(JSON.stringify([it.type, it.ref, it.amount, it.detail])));
    var d = dec[it.id];
    if (d && (d.status === 'dismissed' || (d.status === 'applied' && !/^(asked)$/.test(s(d.how)))) && (s(d.sig) === it.sig || d.status === 'applied')) return;
    if (d && d.status === 'asked') { it.asked = { at: s(d.at), by: s(d.by) }; }
    var a = byId[it.acct]; it.acctName = a ? a.name : ''; issues.push(it);
  }
  function jobName(pid){ var p = P[s(pid)]; return p ? s(p.name) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') : ''; }
  /* staff hint: who picked it up → their open jobs (a hint, never filed) */
  function staffJobs(name){
    var n = low(name).replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 3; }); if (!n.length) return { who: '', jobs: [] };
    var u = arr(input.staff).filter(function(x){ var w = low(x.name).split(/\s+/); return n.every(function(p){ return w.indexOf(p) >= 0; }) || (n.length >= 2 && w.indexOf(n[n.length - 1]) >= 0 && w.indexOf(n[0]) >= 0); })[0];
    if (!u) return { who: '', jobs: [] };
    var un = low(u.name), first = un.split(' ')[0];
    var jobs = projects.filter(function(p){ if (CLOSED.test(s(p.status))) return false; var t = low([p.pm, p.projectManager, p.super, p.superintendent, p.lead, p.foreman, JSON.stringify(p.crew || ''), JSON.stringify(p.team || ''), JSON.stringify(p.assigned || '')].join(' ')); return t.indexOf(un) >= 0 || (first.length >= 3 && new RegExp('\\b' + first + '\\b').test(t) && t.indexOf(un.split(' ').slice(-1)[0]) >= 0); });
    return { who: s(u.name), jobs: jobs.slice(0, 3).map(function(p){ return { pid: s(p.id), name: jobName(p.id), why: s(u.name) + ' picked it up and works on this job (a hint — ask)' }; }) };
  }
  function cands(item){
    var out = [], seen = {};
    var it = { vendor: item.vendor, po: item.po, text: stripOwn([item.po ? 'PO ' + item.po : '', item.jobName, item.shipTo, item.memo].join(' \n '), own) };
    var r = typeof input.decide === 'function' ? input.decide(it, { jobs: projects }) : null;
    if (r && r.auto && P[r.pid]) { out.push({ pid: r.pid, name: jobName(r.pid), why: r.why, sure: true }); seen[r.pid] = 1; }
    if (r) arr(r.cands).forEach(function(c){ if (!seen[c.pid] && P[c.pid]) { seen[c.pid] = 1; out.push({ pid: c.pid, name: jobName(c.pid), why: s(c.why) }); } });
    var sj = staffJobs(item.receivedBy || '');
    sj.jobs.forEach(function(c){ if (!seen[c.pid]) { seen[c.pid] = 1; out.push(c); } });
    return { cands: out.slice(0, 3), who: sj.who };
  }

  /* ── the issues ── */
  /* (a) a ticket / cost row with no job (rule: every ticket — charge or paid — goes on a job; ask, never guess) */
  EXP.forEach(function(x){
    if (x.pid || x.overhead || x.card && !x.acct) return;
    var e = x.e, c = cands({ vendor: e.vendor, po: x.po || e.po, jobName: e.jobName || e.customer, shipTo: e.shipTo || e.jobAddress, memo: s(e.desc) + ' ' + s(e.memo), receivedBy: x.receivedBy });
    var top = c.cands[0], ask = c.who || x.by;
    add({ type: 'nojob', ref: x.id, acct: x.acct, amount: x.amount, date: x.date, title: 'Which job is this ' + money(x.amount) + ' ' + (byId[x.acct] || {}).name + ' ' + (x.pay.paidWith === 'charge' ? 'charge ticket' : 'purchase') + ' for?',
      detail: [x.invNo ? 'ticket / invoice #' + x.invNo : '', x.date, 'paid: ' + (x.pay.label || 'unknown'), x.po ? 'PO ' + x.po : 'no PO / job on it', x.receivedBy ? 'picked up by ' + x.receivedBy : ''].filter(Boolean).join(' · '),
      cands: c.cands, fix: top ? { action: 'setJob', exp: x.id, pid: top.pid, label: 'Put it on ' + top.name + ' — ' + top.why, sure: !!top.sure } : { action: 'asked', label: ask ? 'Ask ' + ask + ' which job (mark asked)' : 'Ask who bought it which job (mark asked)' }, alt: 'pick' });
  });
  /* (b) an e-mailed invoice with no ticket / cost in the CRM → it becomes the job cost itself (job by PO; else ask) */
  INV.forEach(function(d){
    if (cost(d.id).length) return;
    if (d.dupExp && EX[d.dupExp]) {   /* the CRM's own duplicate check found its ticket: link (sure only on the same # or date + exact total) */
      var x = EX[d.dupExp], sure = (d.k && d.k === x.k) || (cents(d.amount) === cents(x.amount) && d.date === x.date);
      if (sure) { link(d.id, x.id, 'the same ticket (the CRM\'s duplicate check)', true); return; }
      add({ type: 'link', ref: d.id + '|' + x.id, acct: d.acct, amount: d.amount, title: 'Is this e-mailed ' + money(d.amount) + ' invoice the ticket already in the CRM (' + money(x.amount) + ', ' + x.date + ')?', detail: 'Linking it marks the ticket "billed" — the cost is not added again.', fix: { action: 'link', a: d.id, b: x.id, label: 'Yes — the same purchase (link, no second cost)' } });
      return;
    }
    var dd = days(d.date || d.at, today);
    if (d.jobPid && P[d.jobPid]) { if (dd >= 1) add({ type: 'noexp', ref: d.id, acct: d.acct, amount: d.amount, title: money(d.amount) + ' invoice #' + (d.invNo || '?') + ' has no cost on its job yet', detail: 'No ticket for it is in the CRM, so the invoice is the job cost. Job: ' + jobName(d.jobPid) + ' (' + (d.rec.si && d.rec.si.job && d.rec.si.job.why || 'its PO') + ').', fix: { action: 'book', mail: d.id, pid: d.jobPid, label: 'Add it as the cost on ' + jobName(d.jobPid) } }); return; }
    if (!(d.amount > 0)) return;   /* (the "needs a look" item covers it) */
    var c = cands({ vendor: (byId[d.acct] || {}).name, po: d.po, jobName: d.jobName, shipTo: d.shipTo, memo: s(d.rec.subject), receivedBy: d.receivedBy }), top = c.cands[0];
    add({ type: 'nojob', ref: d.id, acct: d.acct, amount: d.amount, date: d.date, title: 'Which job is ' + (byId[d.acct] || {}).name + ' invoice #' + (d.invNo || '?') + ' (' + money(d.amount) + ') for?',
      detail: [d.date, d.po ? 'PO "' + d.po + '" is no CRM job' : 'no PO on it', d.sup.ownAddress ? 'ship-to is GrayCo\'s own office (not a job)' : '', d.receivedBy ? 'picked up by ' + d.receivedBy : ''].filter(Boolean).join(' · '),
      cands: c.cands, fix: top ? { action: 'book', mail: d.id, pid: top.pid, label: 'Add it to ' + top.name + ' — ' + top.why, sure: !!top.sure } : { action: 'asked', label: c.who ? 'Ask ' + c.who + ' which job (mark asked)' : 'Ask the PM which job (mark asked)' }, alt: 'pickbook' });
  });
  /* (c) duplicates: the same invoice twice; a purchase entered twice */
  var seenK = {};
  INV.forEach(function(d){ if (!d.k) return; var k = d.acct + '|' + d.k; if (seenK[k]) add({ type: 'dup', ref: d.id, acct: d.acct, amount: d.amount, title: 'Invoice #' + d.invNo + ' came in twice', detail: 'Kept: the first one (' + s(seenK[k].at).slice(0, 10) + ').', fix: { action: 'skipMail', mail: d.id, label: 'Set the second copy aside (kept, not deleted)' } }); else seenK[k] = d; });
  var byAmt = {};
  EXP.forEach(function(x){ if (x.card) return; var k = x.acct + '|' + cents(x.amount); (byAmt[k] = byAmt[k] || []).push(x); });
  Object.keys(byAmt).forEach(function(k){ var L = byAmt[k].sort(function(a, b){ return s(a.date) < s(b.date) ? -1 : s(a.date) > s(b.date) ? 1 : s(a.id) < s(b.id) ? -1 : 1; });
    for (var i = 1; i < L.length; i++) { var a = L[i - 1], b = L[i], dd = Math.abs(days(a.date, b.date));
      if (!(dd <= 2) || (a.k && b.k && a.k !== b.k)) continue;
      var shared = (linked[a.id] || []).filter(function(o){ return (linked[b.id] || []).indexOf(o) >= 0; });
      var why = a.k && a.k === b.k ? 'the same ticket # ' + a.invNo : shared.length ? 'both are the same invoice' : 'the same supplier, amount and date';
      add({ type: 'dup', ref: b.id, acct: b.acct, amount: b.amount, title: money(b.amount) + ' ' + (byId[b.acct] || {}).name + ' counted twice? (' + why + ')', detail: a.date + ' on ' + (jobName(a.pid) || 'no job') + ' · ' + b.date + ' on ' + (jobName(b.pid) || 'no job'),
        fix: { action: 'archive', exp: b.id, keep: a.id, label: 'Merge: keep the first, archive the second (kept, not deleted)', sure: why !== 'the same supplier, amount and date' } }); } });
  /* (d) the amount differs between the invoice and the ticket it is linked to */
  links.forEach(function(l){ var d = INV.filter(function(x){ return x.id === l.a; })[0], x = EX[l.b]; if (!d || !x || !(d.amount > 0) || cents(d.amount) === cents(x.amount)) return;
    add({ type: 'amt', ref: d.id + '|' + x.id, acct: d.acct, amount: d.amount, title: 'Invoice #' + (d.invNo || '?') + ' says ' + money(d.amount) + ', the CRM has ' + money(x.amount), detail: 'Linked because: ' + l.why + '. Job: ' + (jobName(x.pid) || 'none'), fix: { action: 'setAmount', exp: x.id, amount: d.amount, label: 'Use the invoice amount ' + money(d.amount) + ' on the cost' } }); });
  /* (e) the statement: missing invoices, credits, the balance */
  /* patch SAMEBUY: a statement line for a ticket already PAID (card / cash / check at the counter, or marked paid) → ⚠ don't pay it again;
     a line whose amount differs from its ticket → ⚠ amount differs */
  function paidLine(l, x, sure){
    var ps = payStatus(x.e, true), when = s(x.e.paidAt).slice(0, 10) || x.date;
    add({ type: 'paid', ref: l.id + '|' + x.id, acct: l.acct, amount: l.amount, title: '⚠ Already paid — #' + (l.invNo || x.invNo || '?') + ' (' + money(l.amount) + ') on the ' + (byId[l.acct] || {}).name + ' statement was paid ' + when + ' (' + (x.pay.label || ps.paidWith || 'paid') + ')',
      detail: 'Do not pay it again on this statement' + (sure ? '' : ' (matched by the same amount and date — check it)') + '. Job: ' + (jobName(x.pid) || 'none') + '.', fix: { action: 'ack', label: 'Checked — left out of the payment' } });
  }
  SL.forEach(function(l){
    if (l.payment) return;
    var lk = (linked[l.id] || []).map(function(o){ return EX[o]; }).filter(function(x){ return x && !x.card; });
    if (!l.credit && lk.length) {
      var px = lk.filter(function(x){ return payStatus(x.e, true).k === 'paid'; })[0];
      if (px) { paidLine(l, px, true); return; }
      lk.forEach(function(x){ if (cents(x.amount) !== cents(l.amount)) add({ type: 'amt', ref: l.id + '|' + x.id, acct: l.acct, amount: l.amount, title: 'Statement line #' + l.invNo + ' says ' + money(l.amount) + ', the CRM has ' + money(x.amount), detail: 'The same ticket # on the ' + l.stmt.stmtDate + ' statement. Job: ' + (jobName(x.pid) || 'none') + '. Check which is right before paying.', fix: { action: 'ack', label: 'Checked' } }); });
    }
    if ((linked[l.id] || []).length) return;
    var near = EXP.filter(function(x){ return x.acct === l.acct && !x.card && cents(x.amount) === cents(l.amount) && Math.abs(days(x.date, l.date)) <= 3 && !billed(x); });
    if (near.length && !l.credit && payStatus(near[0].e, true).k === 'paid') return paidLine(l, near[0], false);   /* patch SAMEBUY */
    if (near.length && !l.credit) return add({ type: 'link', ref: l.id + '|' + near[0].id, acct: l.acct, amount: l.amount, title: 'Is statement line #' + l.invNo + ' (' + money(l.amount) + ', ' + l.date + ') the ticket in the CRM from ' + near[0].date + '?', detail: 'Job: ' + (jobName(near[0].pid) || 'none') + '. Linking marks the ticket billed (no second cost).', fix: { action: 'link', a: l.id, b: near[0].id, label: 'Yes — link them' } });
    if (l.credit) {
      var applied = EXP.some(function(x){ return x.acct === l.acct && x.amount < 0 && cents(-x.amount) === cents(-l.amount); });
      var rx = EXP.filter(function(x){ return x.acct === l.acct && x.amount < 0 && cents(-x.amount) === cents(-l.amount) && !(linked[x.id] || []).some(function(o){ return /^SL:/.test(o); }); })[0];
      if (rx) link(l.id, rx.id, 'the return in the CRM (same credit amount)', true);   /* patch SAMEBUY: the credit ↔ the CRM's return */
      if (!applied) add({ type: 'credit', ref: l.id, acct: l.acct, amount: l.amount, title: 'Credit / return ' + money(l.amount) + ' (#' + l.invNo + ') is not applied in the CRM', detail: 'On the ' + l.stmt.stmtDate + ' statement. Apply it on the job of the return in 🧾 Supplier statement.', fix: { action: 'ack', label: 'Mark it applied' } });
      return;
    }
    add({ type: 'stmtmiss', ref: l.id, acct: l.acct, amount: l.amount, title: '📨 Missing invoice — #' + l.invNo + ' (' + money(l.amount) + ', ' + l.date + ') is on the ' + (byId[l.acct] || {}).name + ' statement but not in the CRM',
      detail: 'The e-mail never reached invoices@ (or was missed). Ask ' + (byId[l.acct] || {}).name + ' to resend it, or forward it to invoices@grayco-cs.com.', fix: { action: 'asked', label: 'Mark: asked ' + (byId[l.acct] || {}).name + ' to resend it' } });
  });
  /* patch SAMEBUY: the same # twice on one statement (a double charge); a return in the CRM not credited on a later statement */
  STM.forEach(function(st){ var seen = {}; SL.forEach(function(l){ if (l.stmt !== st || l.payment || !l.k) return; var k = l.k + (l.credit ? '|c' : '|d');
    if (seen[k]) add({ type: 'stmtdup', ref: l.id, acct: l.acct, amount: l.amount, title: '⚠ Charged twice? #' + l.invNo + ' (' + money(l.amount) + ') is on the ' + st.stmtDate + ' statement twice', detail: 'Pay it once; ask ' + (byId[l.acct] || {}).name + ' to take the second line off.', fix: { action: 'asked', label: 'Mark: asked ' + (byId[l.acct] || {}).name + ' about it' } });
    else seen[k] = l; }); });
  EXP.forEach(function(x){
    if (x.card || !(x.amount < 0)) return;
    if ((linked[x.id] || []).some(function(o){ return /^SL:/.test(o); })) return;
    var later = STM.filter(function(st){ return st.acct === x.acct && days(x.date, st.stmtDate) >= 3; })[0]; if (!later) return;
    add({ type: 'nocredit', ref: x.id, acct: x.acct, amount: x.amount, title: '⚠ Credit not applied — the ' + money(x.amount) + ' return (' + x.date + (x.invNo ? ', #' + x.invNo : '') + ') is not credited on the ' + later.stmtDate + ' ' + (byId[x.acct] || {}).name + ' statement',
      detail: 'Take it off what we pay, and ask ' + (byId[x.acct] || {}).name + ' to apply the credit. Job: ' + (jobName(x.pid) || 'none') + '.', fix: { action: 'asked', label: 'Mark: asked ' + (byId[x.acct] || {}).name + ' to apply it' } });
  });
  /* (f) a charge ticket not billed: its statement came and it is not on it (or 45+ days, no invoice) */
  EXP.forEach(function(x){
    if (x.card || x.pay.paidWith !== 'charge' || paidFlag(x.e) || billed(x)) return;
    var later = STM.filter(function(st){ return st.acct === x.acct && days(x.date, st.stmtDate) >= 3; }).sort(function(a, b){ return s(b.stmtDate) < s(a.stmtDate) ? -1 : 1; })[0];
    var age = days(x.date, today);
    if (!later && !(age >= 45)) return;
    add({ type: 'noinv', ref: x.id, acct: x.acct, amount: x.amount, title: 'Charge ticket ' + money(x.amount) + ' (' + x.date + (x.invNo ? ', #' + x.invNo : '') + ') is not on ' + (later ? 'the ' + later.stmtDate + ' statement' : 'any invoice yet'),
      detail: 'A charge must come back on ' + (byId[x.acct] || {}).name + '\'s invoice / statement. Job: ' + (jobName(x.pid) || 'none') + '.', fix: { action: 'asked', label: 'Mark: asked ' + (byId[x.acct] || {}).name + ' about it' } });
  });
  /* (g) card receipts with no company-card statement line; one purchase counted as a charge AND a card payment */
  var cardMax = CARDL.reduce(function(m, c){ return c.date > m ? c.date : m; }, '');
  EXP.forEach(function(x){
    if (x.card || x.pay.paidWith !== 'card') return;
    var hit = CARDL.filter(function(c){ return cents(c.amount) === cents(x.amount) && Math.abs(days(c.date, x.date)) <= 6; });
    if (hit.length) { link(x.id, 'CARD:' + hit[0].id, 'the card statement line (same amount, ' + hit[0].date + ')', hit.length === 1); return; }
    if (cardMax && days(x.date, cardMax) >= 7) add({ type: 'cardnostmt', ref: x.id, acct: x.acct, amount: x.amount, title: 'Card receipt ' + money(x.amount) + ' (' + x.pay.label + ', ' + x.date + ') has no line on the company card statement', detail: 'The card statement is in up to ' + cardMax + '. Wrong card, a refund, or a personal card?', fix: { action: 'ack', label: 'Checked — it is right' } });
  });
  EXP.forEach(function(x){
    if (x.card || x.pay.paidWith !== 'charge') return;
    var c = CARDL.filter(function(y){ return (y.acct === x.acct || !y.acct) && cents(y.amount) === cents(x.amount) && Math.abs(days(y.date, x.date)) <= 3 && y.id !== x.id; })[0];
    if (!c) return;
    add({ type: 'both', ref: x.id + '|' + c.id, acct: x.acct, amount: x.amount, title: money(x.amount) + ' ' + (byId[x.acct] || {}).name + ' is counted as BOTH a charge and a card payment', detail: 'Charge ticket ' + x.date + ' · card line ' + c.date + '. Paid twice, or the ticket was really paid by card?',
      fix: EX[c.id] ? { action: 'archive', exp: c.id, keep: x.id, label: 'Archive the card line (the ticket is the cost; kept, not deleted)' } : { action: 'ack', label: 'Checked' } });
  });
  /* (h) cash: reimburse the person? (office decides) · unknown tender */
  EXP.forEach(function(x){
    if (x.card) return;
    if (x.pay.paidWith === 'cash' && x.by && !/office|admin|crm|automatic|e-?mail/i.test(x.by)) add({ type: 'reimburse', ref: x.id, acct: x.acct, amount: x.amount, title: 'Reimburse ' + x.by + '? ' + money(x.amount) + ' cash at ' + (byId[x.acct] || {}).name + ' (' + x.date + ')', detail: 'Paid in cash — if ' + x.by + ' paid out of pocket, they are owed it. The office decides.', fix: { action: 'ack', label: 'Noted (office decides)' } });
    if (x.pay.paidWith === 'unknown' && (x.e.aiRead || /receipt|field|email|bulk/i.test(s(x.e.source)))) add({ type: 'tender', ref: x.id, acct: x.acct, amount: x.amount, title: 'How was this ' + money(x.amount) + ' ' + (byId[x.acct] || {}).name + ' ticket paid?', detail: 'The receipt does not say (charge account, card, cash or check) — never guessed.', fix: { action: 'setPaid', exp: x.id, label: 'Set how it was paid' } });
  });
  /* (i) a charge on a closed job */
  EXP.forEach(function(x){
    var p = P[x.pid]; if (!p || !CLOSED.test(s(p.status))) return;
    var closedOn = ymd(p.closedAt || p.completedAt || p.completedDate || p.closeDate);
    if (closedOn ? !(days(closedOn, x.date) > 0) : !(days(x.date, today) <= 30)) return;
    add({ type: 'closed', ref: x.id, acct: x.acct, amount: x.amount, title: money(x.amount) + ' ' + (byId[x.acct] || {}).name + ' on a closed job: ' + jobName(x.pid), detail: 'Bought ' + x.date + (closedOn ? ', the job closed ' + closedOn : ', the job is ' + s(p.status)) + '. Warranty / punch work, or the wrong job?', fix: { action: 'ack', label: 'It is right (warranty / punch)' }, alt: 'pick' });
  });
  /* (j) read what could not be read */
  LOOK.forEach(function(d){ add({ type: 'look', ref: d.id, acct: d.acct, amount: d.amount, title: 'Needs a look: ' + (byId[d.acct] || {}).name + ' ' + d.kind + ' "' + s(d.rec.subject).slice(0, 60) + '"', detail: 'Could not read: ' + d.look.join(', ') + '. Nothing was guessed.', fix: { action: 'ack', label: 'I looked at it' }, file: d.file }); });

  /* ── the account summaries ── */
  var sums = list.map(function(a){
    var st = STM.filter(function(x){ return x.acct === a.id; }).sort(function(x, y){ return s(y.stmtDate) < s(x.stmtDate) ? -1 : 1; })[0];
    var ent = arr(input.statements).filter(function(r){ var g = accountFor({ name: r.supplier }, list); return g && g.id === a.id && r.total != null; }).sort(function(x, y){ return s(y.stmtDate) < s(x.stmtDate) ? -1 : 1; })[0];
    var src = null;
    if (st && st.balance != null) src = { balance: st.balance, date: st.stmtDate, from: 'statement e-mailed in' };
    if (ent && (!src || s(ent.stmtDate) > src.date)) src = { balance: r2(ent.total), date: s(ent.stmtDate), from: 'statement entered (🧾 Supplier statement)' };
    if (a.balance != null && a.balanceAt && (!src || a.balanceAt > src.date)) src = { balance: a.balance, date: a.balanceAt, from: 'typed by ' + (a.balanceBy || 'the office') };
    var open = 0, n = 0, owed = 0;
    EXP.forEach(function(x){ if (x.acct !== a.id || x.card) return; var ps = payStatus(x.e, billed(x)); if (ps.k === 'owed' || ps.k === 'billed') { open += x.amount; n++; if (ps.k === 'owed') owed += x.amount; } });
    INV.forEach(function(d){ if (d.acct === a.id && !cost(d.id).length && d.amount > 0 && !d.dupExp) { open += d.amount; n++; } });
    var age = src ? days(src.date, today) : null;
    var out = { id: a.id, key: a.key, name: a.name, program: a.program, acctLast4: a.acctLast4, terms: a.terms, creditLimit: a.creditLimit, rep: a.rep, repPhone: a.repPhone, sendsFrom: a.sendsFrom, domains: a.domains,
      invoicesToUs: a.invoicesToUs, setup: a.setup, archived: a.archived, custom: a.custom, balance: src ? src.balance : null, balanceFrom: src ? src.from : '', stmtDate: src ? src.date : '',
      openTotal: r2(open), openCount: n, owedNotBilled: r2(owed), daysOld: age, stale: age == null || age > 35, issues: 0, steps: setupFor(a) };
    if (st && st.balance != null && !st.lines.length && false) out.x = 1;
    return out;
  });
  /* the statement balance vs what the CRM says is open */
  sums.forEach(function(sm){ if (sm.balance == null || sm.archived) return; if (Math.abs(cents(sm.balance) - cents(sm.openTotal)) <= 100) return;
    add({ type: 'stmtbal', ref: sm.id + '|' + sm.stmtDate, acct: sm.id, amount: sm.balance, sig: hash(sm.balance + '|' + sm.openTotal), title: sm.name + ': the statement says ' + money(sm.balance) + ', the CRM has ' + money(sm.openTotal) + ' open', detail: 'Difference ' + money(sm.balance - sm.openTotal) + ' (' + sm.balanceFrom + ', ' + sm.stmtDate + '). The items above usually explain it: missing invoices, unlinked tickets, credits, payments not marked.', fix: { action: 'ack', label: 'Reviewed — explained' } }); });
  sums.forEach(function(sm){ sm.issues = issues.filter(function(i){ return i.acct === sm.id && !i.asked; }).length; });
  issues.sort(function(a, b){ return (a.asked ? 1 : 0) - (b.asked ? 1 : 0) || (ORDER[a.type] || 9) - (ORDER[b.type] || 9) || Math.abs(num(b.amount)) - Math.abs(num(a.amount)); });

  /* ── by job: each supplier line with its chip, and what is still owed ── */
  var byJob = {};
  EXP.forEach(function(x){ if (x.card || !x.pid) return; var j = byJob[x.pid] || (byJob[x.pid] = { pid: x.pid, name: jobName(x.pid), lines: [], owed: 0, total: 0 }); var ps = payStatus(x.e, billed(x));
    j.lines.push({ id: x.id, acct: x.acct, acctName: (byId[x.acct] || {}).name, date: x.date, amount: x.amount, invNo: x.invNo, status: ps.k, chip: ps.chip }); j.total = r2(j.total + x.amount); if (ps.k === 'owed' || ps.k === 'billed') j.owed = r2(j.owed + x.amount); });
  return { accounts: sums, issues: issues, links: links, byJob: byJob, today: today, counts: { invoices: INV.length, statements: STM.length, tickets: EXP.filter(function(x){ return !x.card; }).length, orders: ORD.length } };
}
var ORDER = { paid: 1, stmtdup: 3, nocredit: 8, stmtmiss: 1, nojob: 2, both: 3, dup: 4, amt: 5, noexp: 6, link: 7, noinv: 8, credit: 9, stmtbal: 10, cardnostmt: 11, closed: 12, reimburse: 13, tender: 14, look: 15 };

var API = { DEFAULTS: DEFAULTS, SETUP: SETUP, accounts: accounts, cleanAccount: cleanAccount, accountFor: accountFor, domainOf: domainOf, tender: tender, paidOf: paidOf, payStatus: payStatus, isCardLine: isCardLine,
  classify: classify, readFields: readFields, stmtLines: stmtLines, tag: tag, tagRec: tagRec, check: check, canSee: canSee, setupFor: setupFor, invKey: invKey, isOwn: isOwn, stripOwn: stripOwn, last4: last4, money: money };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcSuppliers = API;
})(typeof window !== 'undefined' ? window : this);
