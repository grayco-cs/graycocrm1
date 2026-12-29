/* ============================================================================
   GrayCo — THE office@ MAILBOX → RECEIPTS, SUB INVOICES AND ORDERS (patch SUBINV).   netlify/functions/_lib/money-box.js

   Owner (10/27): the CRM reads the office@ MAILBOX itself (not only what reaches invoices@), once "🌐 All GrayCo e-mail"
   is set up (docs/EMAIL-ALL.md: a Google service account with domain-wide delegation, scope gmail.readonly — read only).
   Every 15 minutes mail-all-sync looks at each mailbox's new mail (metadata). For the money mailboxes (MONEY_MAILBOXES,
   default office@grayco-cs.com) an incoming e-mail that looks like an invoice, a receipt or a supplier's order is queued
   (gc_kv "gc_mail_money_q"); the slow half (bid-inbox-background, 15 minutes allowed — the AI reads PDFs there) fetches
   the full message with its attachments and hands it to the SAME code as invoices@ / receipts@ / orders@:
     invoice → money-mail.js (sub_invoice → patch SUBINV: job, pending P&L cost, payable, ✅ Approvals);
     receipt → money-mail.js (receipt → 📧 Receipts e-mailed in → expense);
     order   → fa-orders.js (the job's deliveries).
   No duplicates when the same e-mail ALSO reached invoices@in (a Gmail filter, a routing rule, a forward): the record id
   comes from the Message-ID, and the same attachment (SHA-256) is never kept twice.
   Nothing here sends, changes or deletes mail.
   ========================================================================== */
'use strict';
const QKEY = 'gc_mail_money_q', QKEEP = 1500;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function core(){ return require('../portal.js')._core; }
function moneyBoxes(){ return (env('MONEY_MAILBOXES') || 'office@grayco-cs.com').split(',').map(low).filter(Boolean); }
/* patch MONEY (owner 10/30: "…when they send them to my emails"): every OTHER GrayCo mailbox the CRM reads (the owners, the PMs,
   the estimators — whoever 🌐 All GrayCo e-mail syncs) is looked at for INVOICES only (a sub's or a supplier's bill with a
   file attached, or QuickBooks' copy of our own invoice) — never receipts or orders, so personal mail stays out.
   MONEY_INVOICE_ALL=0 turns this off (office@ / MONEY_MAILBOXES only). */
function invoiceAll(){ return env('MONEY_INVOICE_ALL') !== '0'; }
const INV_ONLY = /\b(invoice|inv\s*#|bill|statement|pay\s*app(lication)?|amount\s+due|balance\s+due|payment\s+request|draw\s+request)\b/i;
function invoiceCandidate(r){
  if (!candidate(r)) return false;
  if (!INV_ONLY.test(s(r.subject)) && !(r.att && INV_ONLY.test(s(r.snippet)))) return false;
  return !!r.att || /docs\.google\.com|drive\.google\.com/.test(s(r.snippet));
}
const WORDS = /\b(invoice|inv\s*#|bill|billing|statement|pay\s*app(lication)?|amount\s+due|balance\s+due|receipt|order|confirmation|delivery|shipment|packing\s+slip)\b/i;
function staff(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
/* a mailbox row (metadata) worth fetching */
function candidate(r){
  if (!r || r.dir !== 'in' || !r.id) return false;
  if (arr(r.labels).some(function(l){ return l === 'SPAM' || l === 'TRASH' || l === 'DRAFT'; })) return false;
  const fwd = /^\s*(fwd?|fw)\s*:/i.test(s(r.subject));
  if (staff(r.from) && !fwd) return false;
  if (/^(mailer-daemon|postmaster|noreply-.*|.*-noreply)@/i.test(s(r.from)) && !WORDS.test(s(r.subject))) return false;
  return WORDS.test(s(r.subject)) || (r.att && WORDS.test(s(r.snippet)));
}
/* mail-all's sync hands over the rows of each mailbox it read → the queue (once per message) */
/* patch INVMAIL: the owners' and office@'s mailboxes (INVMAIL_BOXES) are WATCHED: a wider look (any invoice / bill / statement /
   receipt word, a file from a sub or supplier on the CRM's lists, a sender someone marked "sends invoices"), and the whole message is
   judged by the invoice detector (_lib/invmail.js) → the invoices@ intake, the receipts flow or 📥 Possible invoices from e-mail. */
function IM(){ return require('./invmail.js'); }
/* patch ALLRECEIPTS (owner 12/15: "I need all receipts we get emailed to go directly into the CRM from all Grayco emails"): EVERY mailbox the
   CRM syncs also feeds RECEIPTS (a store / supplier / vendor receipt straight in; an unknown sender's receipt in but flagged ❓ Maybe personal;
   newsletters, password / shipping notices, bank statements, payroll, GrayCo's own receipts / a customer's payment to GrayCo skipped —
   _lib/allreceipts.js). MONEY_RECEIPT_ALL=0 → the old behaviour (receipts from office@ / the watched mailboxes only). */
function AR(){ return require('./allreceipts.js'); }
let RCTX = { at: 0, v: null };
async function rcptCtx(C){
  if (RCTX.v && Date.now() - RCTX.at < 300000) return RCTX.v;
  let d = {}; try { d = (await C.kvRead(['subs', 'vendors', 'ccw_suppliers', 'gc_supplier_accounts'])) || {}; } catch (e) { d = {}; }
  let known = function(){ return false; }; try { known = IM().knownIndex(d); } catch (e) {}
  let accounts = null; try { accounts = require('./suppliers.js').accounts((d && d.gc_supplier_accounts) || {}); } catch (e) { accounts = null; }
  RCTX = { at: Date.now(), v: { knownEmail: known, accounts: accounts || undefined } };
  return RCTX.v;
}
let KNOWN = { at: 0, fn: null };
async function invCtx(C){
  const ctx = { senders: {}, knownEmail: null };
  try { ctx.senders = await IM().senders(); } catch (e) {}
  if (!KNOWN.fn || Date.now() - KNOWN.at > 300000) { try { KNOWN = { at: Date.now(), fn: IM().knownIndex(await C.kvRead(['subs', 'vendors', 'ccw_suppliers'])) }; } catch (e) { KNOWN = { at: Date.now(), fn: function(){ return false; } }; } }
  ctx.knownEmail = KNOWN.fn; return ctx;
}
async function queue(box, rows, deps){
  box = low(box);
  const full = moneyBoxes().indexOf(box) >= 0, watched = IM().boxes().indexOf(box) >= 0;
  const rAll = AR().on();   /* patch ALLRECEIPTS */
  if (!full && !watched && !invoiceAll() && !rAll) return 0;
  const C = (deps && deps.core) || core();
  let rctx = null; if (rAll) { try { rctx = await rcptCtx(C); } catch (e) { rctx = {}; } }
  let ctx = null;
  if (watched) { try { await IM().markSeen([box], 'gmail', deps && deps.kv ? { kv: deps.kv } : undefined); } catch (e) {} try { ctx = await invCtx(C); } catch (e) { ctx = {}; } }
  const since = Date.now() - Math.max(1, parseInt(env('MONEY_MAILBOX_DAYS') || '3', 10)) * 864e5;   /* the first look reads 30 days of mail: only the newest days become invoices */
  const add = arr(rows).filter(function(r){ return (watched && IM().rowCandidate(r, ctx) || (full ? candidate(r) : ((watched || invoiceAll()) && invoiceCandidate(r))) || (rAll && AR().rowCandidate(r, rctx))) && !(Date.parse(r.at) < since); }).map(function(r){ const q = { key: box + ':' + r.id, box: box, id: s(r.id), mid: s(r.mid), subject: s(r.subject).slice(0, 160), at: new Date().toISOString() }; if (watched) q.inv = true; else if (!full) q.invOnly = true; return q; });
  if (!add.length) return 0;
  let n = 0;
  const w = await C.kvListUpdate(QKEY, function(l){
    const have = {}; l.forEach(function(x){ if (x && x.key) have[x.key] = 1; });
    const fresh = add.filter(function(x){ return !have[x.key]; }); n = fresh.length;
    return fresh.length ? { list: l.concat(fresh).slice(-QKEEP), check: function(l2){ return fresh.every(function(f){ return l2.some(function(y){ return y && y.key === f.key; }); }); } } : null;
  });
  return w.ok ? n : 0;
}

/* one Gmail message (format=full) → the e-mail object the inbox code reads, with its attachments */
function fromB64u(v){ return Buffer.from(s(v).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
async function mailOf(G, box, id){
  const m = await G.api(box, '/messages/' + encodeURIComponent(id), { format: 'full' });
  const p = m.payload || {}, H = {};
  arr(p.headers).forEach(function(h){ if (h && h.name) H[low(h.name)] = s(h.value); });
  const body = G.bodyOf(m);
  const fromRaw = H.from || '', mm = /<([^>]+)>/.exec(fromRaw);
  const from = { email: low(mm ? mm[1] : fromRaw), name: s(mm ? fromRaw.slice(0, fromRaw.indexOf('<')) : '').replace(/^"|"$/g, '') };
  const files = [], skipped = [];
  const parts = [];
  (function walk(q){ if (!q) return; if (s(q.filename) && q.body && (q.body.attachmentId || q.body.data)) parts.push(q); arr(q.parts).forEach(walk); })(p);
  for (const q of parts.slice(0, 15)) {
    if ((q.body.size || 0) > 25 * 1024 * 1024) { skipped.push({ name: q.filename, why: 'over 25 MB' }); continue; }
    let buf = null;
    try { buf = q.body.data ? fromB64u(q.body.data) : fromB64u((await G.api(box, '/messages/' + encodeURIComponent(id) + '/attachments/' + encodeURIComponent(q.body.attachmentId))).data); } catch (e) { buf = null; }
    if (!buf || !buf.length) { skipped.push({ name: q.filename, why: 'could not be fetched' }); continue; }
    files.push({ name: s(q.filename), type: low(q.mimeType), size: buf.length, buf: buf });
  }
  const text = s(body.text) || s(body.html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
  const em = function(v){ return (s(v).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map(function(e){ return { email: low(e), name: '' }; }); };   /* patch INVMAIL: who it was sent to */
  return { id: 'gm_' + id, from: from, to: em(H.to), cc: em(H.cc), subject: H.subject || '', text: text.slice(0, 40000), html: s(body.html).slice(0, 400000),
    date: m.internalDate ? new Date(parseInt(m.internalDate, 10)).toISOString() : (H.date || ''), files: files, skipped: skipped, headers: H, messageId: H['message-id'] || '' };
}

/* the Drive reader for a Google link in an invoice e-mail: as the mailbox owner (office@), then as the forwarder */
function driveExporter(asWho){
  return async function(link){
    const GD = require('./gdocs.js');
    for (const email of asWho.filter(Boolean)) {
      let t; try { t = await GD.tokenFor({ email: email, name: '' }); } catch (e) { t = null; }
      if (!t || !t.ok) continue;
      const base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(link.id);
      const url = link.kind === 'document' || link.kind === 'presentation' ? base + '/export?mimeType=text/plain' : link.kind === 'spreadsheets' ? base + '/export?mimeType=text/csv' : base + '?alt=media&supportsAllDrives=true';
      try {
        const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t.t } });
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer()), ct = low(r.headers.get('content-type')).split(';')[0];
        const SI = require('./subinv.js');
        const kind = link.kind === 'spreadsheets' ? 'csv' : (link.kind === 'document' || link.kind === 'presentation') ? 'txt' : (SI.kindOf('', ct) || 'pdf');
        return { ok: true, via: 'Google Drive (' + email + ')', kind: kind, buf: buf, type: kind === 'txt' ? 'text/plain' : kind === 'csv' ? 'text/csv' : ct };
      } catch (e) {}
    }
    return { ok: false };
  };
}
/* the deps money-mail.js needs (shared with bid-inbox.js's invoices@ path) */
function moneyDeps(storeFile, extra){
  const C = core();
  return Object.assign({
    storeFile: storeFile,
    kvListUpdate: function(k, f){ return C.kvListUpdate(k, f); },
    kvListRead: function(k){ return C.kvListRead(k); },
    crmData: function(){ return C.kvRead(['projects', 'subs', 'vendors', 'invs', 'invoices', 'gc_deleted_projects', 'ccw_suppliers', 'expenses', 'gc_match_rules', 'gc_orders', 'gc_companies', 'payrollSettings', 'gc_checkrun_settings' /* the sub pay rule's calendar */]); },   /* patch PAYOVER: + material orders (a GrayCo PO → its job), GrayCo's company names (never the vendor) */   /* patch MATCHOK: + the office's remembered rules */
    stmtSenders: function(){ return C.kvRead(['gc_stmt_senders']).then(function(o){ const v = o && o.gc_stmt_senders; return Array.isArray(v) ? v.map(function(x){ return typeof x === 'string' ? x : (x && x.email) || ''; }) : []; }); },   /* patch ACCTSIMPLE */
    supAccounts: function(){ return C.kvRead(['gc_supplier_accounts']).then(function(o){ return (o && o.gc_supplier_accounts) || {}; }); },   /* patch SUPPLIERS */
    doneRead: function(){ return C.kvRead(['gc_mail_money_done']).then(function(o){ const v = o && o.gc_mail_money_done; return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }); },   /* patch MAILFIX */
    ai: require('./ai.js'),
    loadRef: function(ref){ return require('./invmail.js').loadRef(ref); },   /* patch SHIPTO: a dropped file's text again */
    driveExport: driveExporter(moneyBoxes())
  }, extra || {});
}

/* patch MYEMAIL: a file somebody handed over from "My email" (read with his own Google sign-in): from the CRM's private file store */
async function mailOfKept(q){
  const b = await IM().loadRef(q.got), n = b && b.length ? JSON.parse(b.toString('utf8')) : null, f = n && n.file, buf = f ? await IM().loadRef(f.ref) : null;
  if (!buf || !buf.length) throw new Error('the kept file could not be read');
  return { id: 'mf_' + q.key, from: n.from || {}, to: arr(n.to), cc: arr(n.cc), subject: s(n.subject), text: s(n.text), html: '', date: s(n.date), files: [{ name: f.name, type: f.type, size: buf.length, buf: buf }], skipped: [], headers: {}, messageId: s(n.messageId) };
}
/* a person pressed Save on it and the reader could not place it: never lost, it waits under 📥 Possible invoices with its file (no file to show: an office to-do) */
async function toOffice(q, mail, why, storeFile, C){
  if (mail) { const r = await IM().addMaybe(mail, { score: 0, reasons: [], why: 'sent from My email by ' + s(q.askedBy) + ' (' + why + ')' }, { via: q.box + ' mailbox', boxes: [q.box], storeFile: storeFile }, moneyDeps(storeFile, {})); if (r && (r.already || r.files)) return true; }
  const T = C.officeTodo || core().officeTodo;
  return !!(await T('mailmoney_' + require('crypto').createHash('sha256').update(q.key).digest('hex').slice(0, 16), 'Money paper from an e-mail: ' + (s(q.file) || s(q.subject)).slice(0, 100), s(q.askedBy) + ' sent it from My email, but the CRM could not read it. Ask for the file and add it under Accounting.'));
}

/* the slow half: fetch and file what the queue holds (bid-inbox-background, or inline when that is not available) */
async function drain(opts){
  opts = opts || {};
  const G = opts.gmail || require('./gmail.js');
  const C = opts.core || core(), all = G.configured();
  const deadline = Date.now() + (opts.budgetMs || 600000);
  const MM = require('./money-mail.js'), FA = require('./fa-orders.js');
  const storeFile = opts.storeFile || require('../bid-inbox.js')._lib.storeFile;
  const cur = await C.kvListRead(QKEY);
  const todo = (cur ? cur.list : []).filter(function(x){ return x && !x.done && (all || x.got); }).slice(0, opts.max || 40);
  if (!all && !todo.length) return { ok: true, skipped: 'Gmail reading is not set up' };
  const out = { ok: true, read: 0, filed: [] };
  for (const q of todo) {
    if (Date.now() > deadline) break;
    let res, mail = null;
    try {
      mail = q.got ? await mailOfKept(q) : await mailOf(G, q.box, q.id);
      out.read++;
      const fwd = /^\s*(fwd?|fw)\s*:/i.test(mail.subject);
      let inv = null;
      /* patch ALLRECEIPTS: a receipt (any mailbox) → the receipts flow; not a GrayCo purchase → skipped; anything else → the old road */
      let ar = null;
      if (AR().on()) { try { ar = AR().judge(mail, Object.assign({ moneyBox: moneyBoxes().indexOf(q.box) >= 0 }, await rcptCtx(C))); } catch (e) { ar = null; } }
      if (ar && ar.verdict === 'receipt') {
        let cameTo = [q.box]; try { if (q.inv) cameTo = cameTo.concat(IM().watchedIn(mail, [])); } catch (e) {}
        inv = Object.assign({ allReceipts: ar.why }, await MM.fromEmail(mail, 'receipt', moneyDeps(storeFile, { via: q.box + ' mailbox', cameTo: cameTo, maybePersonal: !!ar.maybePersonal, bodyReceipt: true, receiptWhy: ar.why })));
        if (!inv.kind) inv.kind = 'receipt';
      } else if (ar && ar.verdict === 'bank') inv = await MM.fromEmail(mail, 'statement', moneyDeps(storeFile, { via: q.box + ' mailbox', cameTo: [q.box], bank: true }));   /* patch SAMEBUY */
      else if (ar && ar.verdict === 'skip' && !q.asked) inv = { ignored: 'not a GrayCo purchase (' + ar.why + ')' };
      if (!inv && q.asked) inv = Object.assign({ kind: q.asked }, await MM.fromEmail(mail, q.asked, moneyDeps(storeFile, { via: q.box + ' mailbox', cameTo: [q.box] })));   /* patch MYEMAIL: a person pressed "Save to the job" on an invoice or a receipt (mailfile.js toMoney) */
      if (!inv && q.inv) {   /* patch INVMAIL: a watched mailbox (Owner 1 / Owner 2 / office@) — the invoice detector decides */
        inv = await IM().take(mail, { boxes: [q.box].concat(IM().watchedIn(mail, [])), road: 'gmail', via: q.box + ' mailbox', storeFile: storeFile, gmail: { box: q.box, id: q.id },
          moneyDeps: function(extra){ return moneyDeps(storeFile, extra); } });
        if (inv && inv.invmail === 'ignore' && moneyBoxes().indexOf(q.box) >= 0 && !/GrayCo|CRM|newsletter|automatic|bounce|bid/i.test(s(inv.ignored)) && FA.looksLikeOrder(mail)) inv = Object.assign({ kind: 'order' }, await FA.fromEmail(mail));   /* office@ still takes supplier orders */
      }
      if (inv) res = inv;
      else if (staff(mail.from.email) && !fwd) res = { ignored: 'sent by GrayCo' };
      else if (/^(out of office|automatic reply|auto(matic)?[- ]?reply|undeliverable)/i.test(mail.subject)) res = { ignored: 'automatic reply' };
      else {
        const kind = MM.kindFromWords(mail);
        if (q.invOnly && kind !== 'sub_invoice') res = { ignored: 'not an invoice (' + q.box + ': invoices only)' };
        else if (kind) res = await MM.fromEmail(mail, kind, moneyDeps(storeFile, { via: q.box + ' mailbox' }));
        else if (!q.invOnly && FA.looksLikeOrder(mail)) res = Object.assign({ kind: 'order' }, await FA.fromEmail(mail));
        else res = { ignored: 'not an invoice, receipt or order' };
      }
    } catch (e) { res = { error: s(e && e.message).slice(0, 160) }; }
    let fail = !!res.error && !/404|not found/i.test(res.error);
    if (q.asked !== undefined && (res.ignored || res.error) && (!fail || (q.tries || 0) >= 2)) {   /* patch MYEMAIL */
      let told = false; try { told = await toOffice(q, mail, res.ignored || res.error, storeFile, C); } catch (e) {}
      if (told) res = Object.assign({}, res, { route: 'office' }); else if ((q.tries || 0) < 20) { out.filed.push({ key: q.key, error: 'the office could not be told yet' }); await C.kvListUpdate(QKEY, function(l){ const x = l.find(function(y){ return y && y.key === q.key; }); if (!x) return null; x.tries = (x.tries || 0) + 1; return { list: l }; }); continue; }
    }
    out.filed.push({ key: q.key, kind: res.kind || '', route: res.route || '', ignored: res.ignored || '', error: res.error || '' });
    await C.kvListUpdate(QKEY, function(l){
      const x = l.find(function(y){ return y && y.key === q.key; }); if (!x) return null;
      x.tries = (x.tries || 0) + 1;
      if (!fail || x.tries >= 3) { x.done = true; x.result = { kind: res.kind || '', route: res.route || '', ignored: res.ignored || '', error: res.error || '', id: res.id || res.order || '' }; x.doneAt = new Date().toISOString(); }
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && y.key === q.key; }); return !!z && (z.tries || 0) >= x.tries; } };
    });
  }
  return out;
}
/* patch SAMEBUY2: the server's same-purchase pass over the kept e-mailed / dropped money (called from the scheduled mail sync — no new timer) */
async function sameSweep(opts){
  opts = opts || {};
  return require('./money-mail.js').sameSweep(opts.deps || moneyDeps(null, {}));
}
module.exports = { sameSweep, queue, drain, candidate, invoiceCandidate, invoiceAll, mailOf, moneyBoxes, moneyDeps, driveExporter, QKEY };
