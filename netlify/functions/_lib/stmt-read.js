/* ============================================================================
   GrayCo — SUPPLIER STATEMENTS BY E-MAIL (patch ACCTSIMPLE, owner 12/4: "how do i get these in crm automatically").
   netlify/functions/_lib/stmt-read.js — pure, no network.

   A supplier (ABC Supply and the like) e-mails its monthly STATEMENT (PDF / CSV / Excel) to invoices@ (the existing money
   mailbox: bid-inbox.js → _lib/money-mail.js). money-mail asks here first: is this a statement? If so the e-mail is kept in
   gc_kv "gc_mail_money" as kind 'statement' (never 'sub_invoice'), so it is NEVER booked as a new bill / cost — a statement
   only groups bills the CRM already has. The CRM (Accounting → 🧾 Supplier statements) turns it into a DRAFT statement with
   its own reader / matcher (window._gcSupStmt.read({ text })), and unmatched lines wait in Accounting → Needs a match.

   detect(text, { subject, fileName, from, senders }) → { yes, score, why[] }
     a statement says so ("Statement", "Statement Date", "Balance Forward", "Amount Due" …) AND lists two or more invoice lines
     (a date, an invoice / document number and an amount on one line). A sender an admin listed as "sends statements"
     (gc_kv gc_stmt_senders) counts as the word "Statement".
   summary(text) → { stmtDate, total, lines: [{ date, invNo, amount }] } (a light read for the e-mail list; the CRM re-reads it)
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ const t = s(v).replace(/[−–]/g, '-'); const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /CR$/i.test(t); const n = parseFloat(t.replace(/[^0-9.]/g, '')); return isFinite(n) ? (neg ? -n : n) : 0; }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(t){
  let m;
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
  if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; if (+m[1] > 12 || +m[2] > 31) return ''; return y + '-' + p2(m[1]) + '-' + p2(m[2]); }
  return '';
}
const DATE_RE = /\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})\b/;
const AMT_RE = /\(?-?\$?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?CR)?/g;
/* one invoice line: a date, an invoice / document # (3+ digits, may carry -00), an amount */
function lineOf(raw){
  const t = s(raw); if (!t) return null;
  const d = DATE_RE.exec(t); if (!d) return null;
  const amts = t.match(AMT_RE); if (!amts || !amts.length) return null;
  const rest = t.replace(d[0], ' ').replace(AMT_RE, ' ');
  if (/balance\s+forward|previous\s+balance|statement\s+date|total|amount\s+due|aging|current\b.*\b30\b/i.test(t)) return null;
  const n = /\b(?:inv(?:oice)?\.?\s*#?\s*)?([A-Z]{0,3}-?\d{3,}(?:-\d{1,3})?)\b/i.exec(rest);
  if (!n) return null;
  return { date: ymd(d[0]), invNo: n[1], amount: Math.round(num(amts[0]) * 100) / 100, credit: /\bcredit|\bCR\b|return/i.test(t) };
}
function linesOf(text){ return s(text).split(/\r?\n/).map(lineOf).filter(Boolean); }
const WORDS = [
  [/\bstatement\s+(date|of\s+account|period|no\.?|number|#)/i, 3, 'it says "Statement date / of account"'],
  [/\bbalance\s+forward|previous\s+balance|beginning\s+balance/i, 2, 'it has a "Balance forward"'],
  [/\bstatement\b/i, 2, 'it says "Statement"'],
  [/\b(amount|total|balance)\s+due\b/i, 1, 'it has an "Amount due"'],
  [/\b(current|1\s*-\s*30|31\s*-\s*60|over\s+90|past\s+due)\b/i, 1, 'it has an aging line'],
  [/\b(please\s+remit|remit\s+to|remittance)\b/i, 1, 'it asks to remit']
];
function detect(text, o){
  o = o || {}; const t = s(text), head = [s(o.subject), s(o.fileName)].join(' '), why = []; let score = 0;
  WORDS.forEach(function(w){ if (w[0].test(t) || (w[1] >= 2 && w[0].test(head))) { score += w[1]; why.push(w[2]); } });
  /* a single invoice says "Invoice #" near the top and has no list — that is not a statement */
  if (/\binvoice\s*(#|no\.?|number)\s*:?\s*[A-Z0-9-]{3,}/i.test(t.slice(0, 600)) && !/\bstatement\b/i.test(t + ' ' + head)) { score -= 3; why.push('it reads like one invoice'); }
  const from = low(o.from), senders = (Array.isArray(o.senders) ? o.senders : []).map(low).filter(Boolean);
  const listed = !!from && senders.some(function(x){ return x === from || (x[0] === '@' && from.slice(-x.length) === x); });
  if (listed) { score += 2; why.push('the sender is listed as sending statements'); }
  const L = linesOf(t), invs = {}; L.forEach(function(l){ invs[l.invNo] = 1; });
  const nInv = Object.keys(invs).length;
  if (nInv >= 2) why.push(nInv + ' invoice lines');
  return { yes: nInv >= 2 && (score >= 3 || listed), score: score, lines: nInv, listed: listed, why: why };
}
function summary(text){
  const t = s(text), L = linesOf(t);
  let stmtDate = '', total = null, m;
  if ((m = /statement\s+date\s*:?\s*([^\n]{0,30})/i.exec(t))) stmtDate = ymd(m[1]);
  if (!stmtDate && (m = /\b(as\s+of|date)\s*:?\s*([^\n]{0,30})/i.exec(t))) stmtDate = ymd(m[2]);
  if ((m = /(amount|total|balance)\s+due\s*:?\s*([(\-$\d,.\s)]+(?:CR)?)/i.exec(t))) { const v = num(m[2]); if (v) total = Math.round(v * 100) / 100; }
  return { stmtDate: stmtDate, total: total, lines: L.slice(0, 200) };
}
module.exports = { detect, summary, linesOf, lineOf };
