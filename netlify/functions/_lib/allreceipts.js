/* ============================================================================
   GrayCo — EVERY RECEIPT E-MAILED TO ANY GRAYCO MAILBOX (patch ALLRECEIPTS).   netlify/functions/_lib/allreceipts.js

   Owner (12/15): "Are all these being auto transferred to receipts in CRM. I need all receipts we get emailed to go directly into the
   CRM from all Grayco emails" (a Home Depot e-receipt to an owner's mailbox) + "All receipts goes into CRM as the correct address po
   Job if no for sure match go to office notifications in CRM so they can move to correct job".

   Before: 🌐 All GrayCo e-mail (money-box.js) took receipts only from office@ (MONEY_MAILBOXES) and the owners' / office@ watched
   mailboxes (INVMAIL_BOXES, a PDF or photo needed); every OTHER mailbox (PMs, estimators, APMs …) gave invoices only (patch MONEY 10/30).
   Now (MONEY_RECEIPT_ALL, default on; '0' = the old behaviour) every mailbox the CRM syncs also feeds RECEIPTS into the same receipts
   flow (money-mail.fromEmail kind 'receipt' → placed by PO / address / job name → a pending expense, or 📥 Needs a job + the office's
   🧾 notice). Pure: no I/O here — money-box.js calls it.

   rowCandidate(row, ctx)  the cheap look at a mailbox row (from, subject, snippet, has a file): worth fetching as a receipt?
   judge(mail, ctx)        the whole message → { verdict: 'receipt' | 'skip' | 'none', why, known, maybePersonal, body }
       receipt  — a store / supplier / vendor receipt (straight in), or an unknown sender's receipt (in, flagged ❓ Maybe personal);
       skip     — not a GrayCo purchase: newsletters / marketing, password / sign-in / shipping-only notices, bank statements, payroll,
                  GrayCo's OWN receipts / invoices to customers (QuickBooks, GrayCo's name) and receipts for a customer's payment TO GrayCo;
       none     — not a receipt (an invoice, an order with no receipt, anything else): the mailbox's old road decides.
   readStore(text)         the labelled fields of a store e-receipt (order #, store, date, total, PO/JOB NAME) — blank when not printed.
   Nothing here sends, changes or deletes mail.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function on(){ return env('MONEY_RECEIPT_ALL') !== '0'; }
function SI(){ return require('./subinv.js'); }
function SUP(){ return require('./suppliers.js'); }

const RCPT = /\b(receipts?|e-?receipts?|order\s+receipt|payment\s+confirmation|purchase\s+confirmation|thank\s+you\s+for\s+(your\s+)?(purchase|shopping|order))\b/i;
const ORDER = /\b(order|purchase|transaction|ticket|pick\s*up|pickup|in-?store)\b/i;
const INVOICE = /\b(invoices?|inv\s*#|statements?\s+of\s+account|amount\s+due|balance\s+due|past\s+due|pay\s*app(lication)?|remit(tance)?)\b/i;
const FILE_INV = /(invoice|\binv[\s_#.-]*\d|statement|remit|pay[\s_-]*app)/i;
const PASSWORD = /\b(password|passcode|verify\s+your|verification\s+code|security\s+(code|alert)|sign[\s-]?in|log[\s-]?in\s+(attempt|alert)|one[\s-]time\s+code|two[\s-](step|factor)|confirm\s+your\s+(e-?mail|account))\b/i;
const SHIP = /\b(has\s+shipped|have\s+shipped|shipped|shipping\s+(update|confirmation|notification)|out\s+for\s+delivery|was\s+delivered|has\s+been\s+delivered|delivered:|on\s+its\s+way|on\s+the\s+way|tracking\s+(number|info)|track\s+your|ready\s+for\s+pick\s*up|delivery\s+(update|scheduled|window))\b/i;
const PAYROLL = /\b(payroll|pay\s*stubs?|paystubs?|direct\s+deposit|earnings\s+statement|w-?2|w-?4|1099|gusto|paychex|adp\b|timesheet\s+approved)\b/i;
const BANK_FROM = /(chase|wellsfargo|wells\s+fargo|bankofamerica|bank\s+of\s+america|regions|truist|firsthorizon|first\s+horizon|capitalone|capital\s+one|americanexpress|american\s+express|\bamex\b|citi(bank|cards)?\b|discover|usbank|u\.s\.\s+bank|pnc|synchrony|credit\s+union|\bbank\b|\bfcu\b)/i;
const BANK_SUBJ = /\b(statement|e-?statement|account\s+(alert|summary|update|activity)|balance|available|transaction\s+alert|payment\s+(is\s+)?(due|scheduled|posted)|autopay|minimum\s+payment)\b/i;
/* money TO GrayCo: a customer's payment (QuickBooks Payments, Stripe, Square, PayPal, Venmo, Zelle …) — never a GrayCo purchase */
const PAY_TO_US = /\b(payment\s+(received|from)|you('ve|\s+have)?\s+(been\s+paid|received\s+(a\s+)?(payment|money))|you\s+got\s+paid|deposit(ed)?\s+(to|into)\s+your|payout|invoice\s+(was\s+)?paid|paid\s+your\s+invoice|money\s+(is\s+)?on\s+(its|the)\s+way\s+to\s+you|sent\s+you)\b/i;
const PAY_SVC = /(intuit|quickbooks|stripe|square(up)?|paypal|venmo|zelle|melio|bill\.com|plooto|payments?@)/i;
const OURS = /\bgray\s*co\b/i;
const ESP = /(mailchimp|mcsv\.net|mcdlv\.net|rsgsv\.net|constantcontact|ctctcdn|hubspot|hs-?email|sendgrid\.net|klaviyo|mailgun|list-manage|exacttarget|marketo|mailjet|sendinblue|brevo|campaign)/i;
const BULK_FROM = /^(news|newsletter|marketing|promo(tions)?|deals|offers|specials|updates|announcements?|events?|webinars?)@/i;
const MONEY = /\$\s?\d[\d,]*\.\d{2}\b/;
const ORDER_NO = /\b(?:order|receipt|transaction|trans|ticket|invoice|confirmation)\s*(?:#|no\.?|number|num)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,24})/i;
const FREE = /@(gmail|yahoo|hotmail|outlook|live|aol|icloud|me|msn|comcast|att|bellsouth|sbcglobal|protonmail)\./i;
function staff(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function fwdSubj(t){ return /^\s*(fwd?|fw)\s*:/i.test(s(t)); }

/* the store / supplier / vendor this sender is (suppliers.js accounts by domain, the CRM's subs / vendors / suppliers lists) */
function knownOf(email, name, ctx){
  ctx = ctx || {};
  const e = low(email);
  if (!e && !s(name)) return null;
  let a = null; try { a = SUP().accountFor({ email: e, name: '' }, ctx.accounts || SUP().accounts({})); } catch (x) { a = null; }
  if (a && e && !FREE.test(e)) return { by: 'supplier', name: a.name, acct: a.id };
  if (e && typeof ctx.knownEmail === 'function' && ctx.knownEmail(e)) return { by: 'list', name: s(name) || e };
  return null;
}

/* the cheap look (metadata only) */
function rowCandidate(r, ctx){
  if (!r || r.dir !== 'in' || !r.id) return false;
  if (arr(r.labels).some(function(l){ return l === 'SPAM' || l === 'TRASH' || l === 'DRAFT'; })) return false;
  const subj = s(r.subject), snip = s(r.snippet), fwd = fwdSubj(subj);
  if (staff(r.from) && !fwd) return false;
  if (PASSWORD.test(subj) || PAYROLL.test(subj)) return false;
  if (SHIP.test(subj) && !RCPT.test(subj)) return false;
  if (RCPT.test(subj)) return true;
  if (r.att && RCPT.test(snip)) return true;
  if (r.att && BANK_FROM.test(s(r.from) + ' ' + s(r.fromName)) && /statement|activity|transactions/i.test(subj)) return true;   /* patch SAMEBUY: a bank / card statement file */
  const k = knownOf(r.from, '', ctx);
  if (k && (ORDER.test(subj) || RCPT.test(snip))) return true;
  return false;
}

/* the labelled fields of a store e-receipt (Home Depot, Lowe's …): never guessed */
function readStore(text){
  const t = s(text).replace(/\r/g, '');
  const out = { orderNo: '', store: '', date: '', total: 0, poJob: '' };
  let m = /\b(?:order|receipt|transaction|trans|ticket)\s*(?:#|no\.?|number|num)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,24})/i.exec(t);
  if (m && /\d/.test(m[1])) out.orderNo = m[1].toUpperCase();
  m = /\bstore\s*(?:#|no\.?|number)?\s*[:#]?\s*(\d{3,5})\b/i.exec(t); if (m) out.store = m[1];
  m = /\b(?:order|purchase|transaction|sale|receipt)?\s*date\s*[:#]?\s*(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4})/i.exec(t);
  if (m) out.date = SI().dateIn ? SI().dateIn(m[1]) : '';
  if (!out.date) { m = /\b(\d{1,2}\/\d{1,2}\/\d{2,4})\b/.exec(t); if (m && SI().dateIn) out.date = SI().dateIn(m[1]); }
  m = /(?:^|\n)\s*(?:order\s+)?(?:grand\s+)?total(?:\s+paid|\s+charged)?\s*[:$]?\s*\$?\s*([\d,]+\.\d{2})/i.exec(t);
  if (m) out.total = Math.round(parseFloat(m[1].replace(/,/g, '')) * 100) / 100;
  m = /\bP\.?\s?O\.?\s*(?:#|NO\.?)?\s*\/\s*JOB\s*(?:NAME|#)?\s*[:#]?\s*([^\n]{1,60})/i.exec(t) || /\bJOB\s*NAME\s*[:#]\s*([^\n]{1,60})/i.exec(t);
  if (m) out.poJob = s(m[1]).replace(/\s{2,}.*$/, '').trim();
  return out;
}

/* a receipt's money: an amount + an order / receipt # or a TOTAL line */
function bodyReceipt(text){ const t = s(text); return MONEY.test(t) && (ORDER_NO.test(t) || /(?:^|\n)\s*(?:order\s+)?(?:grand\s+)?total\b/i.test(t)); }

/* the whole message → verdict; ctx = { accounts, knownEmail, moneyBox } */
function judge(mail, ctx){
  ctx = ctx || {};
  const H = mail.headers || {}, from = low(mail.from && mail.from.email), fromName = s(mail.from && mail.from.name);
  const R = function(verdict, why, extra){ return Object.assign({ verdict: verdict, why: why }, extra || {}); };
  if (H['x-grayco-crm'] || H['x-grayco-item']) return R('skip', 'sent by the CRM');
  const fw = SI().forwarded(mail);
  if (staff(from) && !(fw && fw.email)) return R('none', 'GrayCo\'s own e-mail');
  if (/^(mailer-daemon|postmaster)@/.test(from)) return R('none', 'bounce');
  if (/^(out of office|automatic reply|auto(matic)?[- ]?reply|undeliverable)/i.test(s(mail.subject))) return R('none', 'automatic reply');
  const who = fw && fw.email ? { email: fw.email, name: fw.name } : { email: from, name: fromName };
  const subject = fw ? s(fw.subject) : s(mail.subject);
  const body = s(mail.text).slice(0, 20000);
  const files = arr(mail.files), names = files.map(function(f){ return s(f.name); }).join(' | ');
  const papers = files.filter(function(f){ const k = SI().kindOf(f.name, f.type); if (k === 'image' && (f.size || (f.buf && f.buf.length) || 0) < 20 * 1024 && /^(image|logo|outlook|signature|icon)/i.test(s(f.name))) return false; return k === 'pdf' || k === 'image'; });
  const rcptWord = RCPT.test(subject) || /receipt/i.test(names) || RCPT.test(body.slice(0, 1500));
  if (BANK_FROM.test(who.email + ' ' + who.name) && BANK_SUBJ.test(subject) && !rcptWord) {
    /* patch SAMEBUY (owner 12/15: "Bank statements can go in as a statement"): a statement FILE → kept as a statement (never booked);
       an alert / "your statement is ready" with nothing to read → skipped */
    if (files.some(function(f){ return /^(pdf|csv|xlsx|xls|txt)$/.test(SI().kindOf(f.name, f.type)); }) && /statement|activity|transactions/i.test(subject + ' ' + names)) return R('bank', 'a bank / card statement (kept as a statement, never booked)');
    return R('skip', 'a bank / card statement or alert');
  }
  /* invoices stay with the invoice road (invmail / money-mail sub_invoice) */
  if (INVOICE.test(subject) && !/\breceipt\b/i.test(subject)) return R('none', 'an invoice / statement (the invoice road)');
  if (files.some(function(f){ return FILE_INV.test(s(f.name)); }) && !/receipt/i.test(names)) return R('none', 'an invoice file (the invoice road)');
  /* never a GrayCo purchase */
  const hayWho = who.email + ' ' + who.name;
  if (OURS.test(who.name) || (PAY_SVC.test(hayWho) && OURS.test(subject.replace(/^.*?\bfrom\b/i, '') + ' ' + who.name))) return R('skip', 'GrayCo\'s own receipt / invoice to a customer (filed elsewhere)');
  if (PAY_SVC.test(hayWho) && PAY_TO_US.test(subject + ' ' + body.slice(0, 1500))) return R('skip', 'a customer\'s payment to GrayCo (not a purchase)');
  if (/\b(payment|receipt)\b[^\n]{0,40}\b(to|for)\s+gray\s*co\b/i.test(subject) || /\bpaid\s+gray\s*co\b/i.test(subject)) return R('skip', 'a payment to GrayCo (not a purchase)');
  if (PASSWORD.test(subject)) return R('skip', 'a password / sign-in notice');
  if (PAYROLL.test(subject + ' ' + hayWho)) return R('skip', 'payroll');
  if (SHIP.test(subject) && !RCPT.test(subject)) return R('skip', 'a shipping / delivery notice only');
  const hasMoney = MONEY.test(body), hasNo = ORDER_NO.test(subject + '\n' + body);
  const bulk = !!(H['list-unsubscribe'] || /^(bulk|list|junk)$/i.test(s(H.precedence)) || ESP.test(who.email + ' ' + s(H['list-id']) + ' ' + s(H['x-mailer']) + ' ' + s(H['return-path'])) || BULK_FROM.test(who.email));
  if (bulk && !papers.length && !(hasMoney && hasNo)) return R('skip', 'a newsletter / marketing e-mail');
  const known = knownOf(who.email, who.name, ctx);
  const isReceipt = rcptWord || (known && ORDER.test(subject) && (papers.length || (hasMoney && hasNo)));
  if (!isReceipt) return R('none', 'not a receipt');
  const inBody = bodyReceipt(body);
  if (!papers.length && !inBody) return R('none', 'a receipt e-mail with no receipt in it (no PDF, photo, amount or order #)');
  return R('receipt', known ? 'a receipt from ' + known.name : 'a receipt (the sender is not on the CRM\'s store / supplier / vendor lists)', {
    known: known, maybePersonal: !known && !ctx.moneyBox, body: !papers.length && inBody, sender: who.email });
}

module.exports = { on, rowCandidate, judge, readStore, bodyReceipt, knownOf, RCPT, BANK_FROM };
