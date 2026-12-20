/* ============================================================================
   GrayCo — 📱 TEXTED EXPENSE (patch TEXTRECEIPT).   netlify/functions/_lib/textexpense.js

   Owner 12/20: "We can also text the Grayco number a picture of the receipts or text expensive on address or po and it will go
   directly to that job." A lost receipt is posted as the expense so it can still be matched to the card / bank charge.
   Pure words → fields (no I/O); _lib/textin.js does the rest (the job by exact evidence, the record, the one answer).

   isExpenseText(body): "expense …", "lost receipt …", "no receipt …" — or "spent / bought / purchased" WITH an amount.
   parse(body, nowMs) → { amounts: [cents…] (distinct), amount (dollars, only when exactly one), vendor, what, date (YYYY-MM-DD,
     Central; "yesterday", "12/18", "12/18/26"; default today), paidWith ('card' | 'company card' | 'cash' | 'personal' | ''),
     cardLast4 }. The amount is ONLY one written in the text ("$312", "312$", "$45.20", "45.20", "45 dollars") — never guessed; a bare
     whole number ("312") is not an amount (it could be a house number or a PO).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }

const STRONG = /\b(expens(?:e|es|ed)|lost\s+(?:the\s+|my\s+|a\s+)?receipts?|no\s+receipts?)\b/i;
const WEAK = /\b(spent|bought|purchased)\b/i;
const STORES = [
  ['Home Depot', /home\s*depot|homedepot|\bthd\b/i], ["Lowe's", /\blowe'?s\b/i], ['Menards', /\bmenards?\b/i], ['Walmart', /\bwal-?mart\b/i],
  ['Ferguson', /\bferguson\b(?!\s+r(?:oa)?d\b)/i], ['Sherwin-Williams', /sherwin/i], ['ABC Supply', /abc\s*supply/i], ['84 Lumber', /\b84\s*lumber\b/i],
  ['Harbor Freight', /harbor\s*freight/i], ['Tractor Supply', /tractor\s*supply/i], ['Ace Hardware', /\bace\s+hardware\b/i], ['Fastenal', /\bfastenal\b/i],
  ['Grainger', /\bgrainger\b/i], ['Farrell-Calhoun', /farrell[\s-]*calhoun/i], ['Sams Club', /\bsam'?s\s+club\b/i], ['Costco', /\bcostco\b/i],
  ['Target', /\btarget\b(?=\s|$)/i], ['Amazon', /\bamazon\b/i], ['O\'Reilly', /o'?reilly/i], ['AutoZone', /auto\s*zone/i], ['Shell', /\bshell\b/i], ['Exxon', /\bexxon\b/i]
];
const AMT_RE = [
  /\$\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\d,])/g,
  /(?<![\d.\/$,-])(\d+\.\d{2})(?![\d.\/])/g,
  /(?<![\d.\/$,-])(\d+(?:\.\d{1,2})?)\s*(?:dollars|bucks)\b/gi,
  /(?<![\d.\/$,-])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s?\$/g   /* owner 12/20: "312$" (the dollar sign after) */
];
const DATE_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/;
const CARD_RE = /\b(?:company\s+)?(?:card|cc|visa|mc|mastercard|amex|debit)\s*(?:ending\s*(?:in\s*)?|x|#|\*+|…|\.{2,3})?\s*(\d{4})\b|(?:\bx|\*{2,}|…|\.{3})(\d{4})\b/i;

function isExpenseText(body){ const t = s(body); if (!t) return false; return STRONG.test(t) || (WEAK.test(t) && amountsOf(t).length > 0); }
function amountsOf(text){
  let t = s(text).replace(CARD_RE, ' ');
  const seen = {};
  AMT_RE.forEach(re => { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const c = Math.round(parseFloat(m[1].replace(/,/g, '')) * 100); if (c > 0 && c < 100000000) seen[c] = 1; } });
  return Object.keys(seen).map(Number);
}
function ymdC(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
function dateOf(text, nowMs){
  const today = ymdC(nowMs);
  if (/\byesterday\b/i.test(text)) return ymdC(Date.parse(today + 'T12:00:00Z') - 864e5);
  const m = DATE_RE.exec(text);
  if (m) {
    const mo = +m[1], d = +m[2]; let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      let iso = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      if (!m[3] && iso > today) iso = (y - 1) + iso.slice(4);
      if (!isNaN(Date.parse(iso + 'T12:00:00Z'))) return iso;
    }
  }
  return today;
}
function paidOf(text){
  const c = CARD_RE.exec(text), last4 = c ? (c[1] || c[2]) : '';
  let how = '';
  if (/\bcompany\s+(?:card|cc|credit\s+card|debit)\b/i.test(text)) how = 'company card';
  else if (/\b(personal|my\s+(?:own\s+)?(?:card|money)|out\s+of\s+pocket)\b/i.test(text)) how = 'personal';
  else if (/\bcash\b/i.test(text)) how = 'cash';
  else if (last4) how = 'card';
  return { paidWith: how, cardLast4: last4 };
}
/* the words left once the amount, date, PO, street, payment and filler are out ("lumber", "trim nails") */
function rest(text, o){
  let t = ' ' + s(text) + ' ';
  t = t.replace(STRONG, ' ').replace(WEAK, ' ').replace(CARD_RE, ' ');
  AMT_RE.forEach(re => { t = t.replace(new RegExp(re.source, re.flags), ' '); });
  t = t.replace(new RegExp(DATE_RE.source, 'g'), ' ').replace(/\b(yesterday|today)\b/gi, ' ');
  t = t.replace(/\b(company\s+(?:card|cc|credit\s+card|debit)|personal|my\s+(?:own\s+)?(?:card|money)|out\s+of\s+pocket|cash|card)\b/gi, ' ');
  t = t.replace(/\b(?:p\.?\s?o\.?|job)\s*(?:#|no\.?|number)?\s*[:#]?\s*[a-z]{0,3}-?\d{3,7}\b/gi, ' ');
  (o.remove || []).filter(Boolean).forEach(w => { t = t.replace(new RegExp('\\b' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '\\b', 'gi'), ' '); });
  t = t.replace(/\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Za-z0-9]+(?:\s+(?:st|street|rd|road|dr|drive|ave|avenue|ln|lane|ct|court|blvd|boulevard|way|pl|place|pkwy|parkway|hwy|highway|cir|circle|trl|trail|cv|cove|ter|terrace|loop|pike)\b\.?)?/gi, ' ');
  if (o.vendorRe) t = t.replace(o.vendorRe, ' ');
  t = t.replace(/\b[A-Z]{0,3}\d{3,7}\b/g, ' ');
  t = t.replace(/\b(for|on|at|from|the|a|an|to|of|job|po|paid|with|w|my|i|receipt|receipts|it|was|got|some|and)\b/gi, ' ');
  return t.replace(/[^A-Za-z0-9&'\- ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}
function parse(body, nowMs, o){
  o = o || {};
  const t = s(body), amounts = amountsOf(t);
  let vendor = '', vendorRe = null;
  for (const st of STORES) { if (st[1].test(t)) { vendor = st[0]; vendorRe = new RegExp(st[1].source, 'gi'); break; } }
  if (!vendor) { const m = /\b(?:at|from|@)\s+([A-Z][\w'&.-]*(?:\s+[A-Z][\w'&.-]*){0,3})/.exec(t); if (m && !/^\d/.test(m[1])) { vendor = m[1].replace(/[.,]+$/, ''); vendorRe = new RegExp('\\b(?:at|from|@)\\s+' + vendor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); } }
  const pay = paidOf(t);
  return { amounts, amount: amounts.length === 1 ? amounts[0] / 100 : null, vendor, what: rest(t, { remove: o.remove, vendorRe }), date: dateOf(t, nowMs), paidWith: pay.paidWith, cardLast4: pay.cardLast4 };
}
function money(n){ return '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

module.exports = { isExpenseText, amountsOf, parse, dateOf, paidOf, money, STRONG, WEAK };
