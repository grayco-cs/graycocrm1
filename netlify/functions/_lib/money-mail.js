/* ============================================================================
   GrayCo — RECEIPTS AND SUB INVOICES BY E-MAIL (patch OWNERTODO, part B).   netlify/functions/_lib/money-mail.js

   Owner (10/24): "invoices, receipts into crm — i have to finish that setup?"
   receipts@grayco-cs.com and invoices@grayco-cs.com are Google Groups (or aliases) whose member / routing copy is
   receipts@in.grayco-cs.com and invoices@in.grayco-cs.com — the same Resend receiving domain and webhook as bids@,
   leads@ and orders@, handled by bid-inbox.js, which hands such mail here.
   One e-mail → one record in gc_kv "gc_mail_money" { id, kind receipt | sub_invoice, at, from, fromName, subject,
   text, files[{ name, type, size, ref }], skipped[] }. Nothing is sent and nothing is booked here:
     · receipt     → the office To-Do "📧 Receipts e-mailed in": the CRM reads it with the 💳 receipt reader, the office
                     picks the job and taps ✅ Confirm → a pending expense (the usual approval);
     · sub_invoice → read and placed (patch SUBINV, _lib/subinv.js → rec.si): the CRM books a received sub invoice on the
                     job its address matches (+ the pending job cost), to approve — or asks "Match this invoice".
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_mail_money', KEEP = 800;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function env(k){ return s(process.env[k]); }
function addrs(k, def){ return (env(k) || def).split(',').map(low).filter(Boolean); }
function receiptAddrs(){ return addrs('RECEIPT_INBOX_TO', 'receipts@in.grayco-cs.com,receipts@grayco-cs.com'); }
function invoiceAddrs(){ return addrs('INVOICE_INBOX_TO', 'invoices@in.grayco-cs.com,invoices@grayco-cs.com'); }
function hit(recipients, list, headers){
  if ((recipients || []).some(function(x){ return list.indexOf(low(x)) >= 0; })) return true;
  const lid = low((headers || {})['list-id']);   /* a Google Group keeps its own address in List-Id */
  return !!lid && list.some(function(w){ const p = w.split('@'); return p.length === 2 && lid.indexOf(p[0] + '.' + p[1]) >= 0; });
}
/* which money inbox an e-mail is for ('' = neither) */
function kindOf(recipients, headers){
  if (hit(recipients, receiptAddrs(), headers)) return 'receipt';
  if (hit(recipients, invoiceAddrs(), headers)) return 'sub_invoice';
  return '';
}
/* patch INVMAIL: one Message-ID however it is written (Resend / Gmail / a header copy: with or without < >, spaces) — "<x@y>" stays
   exactly what it was before, so the ids of records already kept do not change */
function midKey(v){ const m = s(v).replace(/^<+|>+$/g, '').trim(); return m ? '<' + m + '>' : ''; }
function mailId(mail){ return 'MM-' + crypto.createHash('sha256').update(midKey(mail.messageId) || s(mail.id) || (s(mail.subject) + '|' + s(mail.date) + '|' + s(mail.from && mail.from.email))).digest('hex').slice(0, 16); }

/* patch SUBINV: a sub's invoice comes as Word (.docx / .doc), PDF, a photo, Excel / CSV, a Google Doc / Sheet (attached or a
   link) or typed in the e-mail; a receipt is still a PDF or a photo (the CRM's 💳 receipt reader). */
function invoiceFile(f){ const k = SI().kindOf(f.name, f.type); return !!k && (k !== 'txt' || /inv|bill|statement/i.test(s(f.name))); }
function receiptFile(f){ return /^(application\/pdf|image\/)/i.test(s(f.type)) || /^(pdf|image)$/.test(SI().kindOf(f.name, f.type)); }
function SI(){ return require('./subinv.js'); }
const SAME = require('./mailsame.js');
/* the same E-MAIL already came in (an invoices@ copy and the office@ mailbox, a re-send): _lib/mailsame.js — never one file in common: a logo is in every
   e-mail of a company, and a new invoice was "already in the CRM" and gone (12/24) */
/* patch MAILFIX: a copy the office SET ASIDE (gc_mail_money_done skip) never blocks the same mail coming in again */
function live(list, id, done){ done = done || {}; return list.filter(function(x){ return x && s(x.id) !== id && !(done[x.id] && done[x.id].skip); }); }
function seenMail(list, kind, me, id, done){ return live(list, id, done).find(function(x){ return x.kind === kind && SAME.same(me, x); }) || null; }

/* bid-inbox.js (and the office@ mailbox reader) hands over the e-mail;
   deps = { storeFile(buf, type, name), kvListUpdate(key, fn), kvListRead?(key), crmData?(), ai?, fetch?, driveExport?, via? } */
/* ── patch INVMAIL: ONE record per invoice, whichever mailboxes it came to (invoices@, Owner 1, Owner 2, office@ …) ──
   rec.cameTo = the GrayCo addresses it was sent to / reached (To, Cc, the mailbox copies), rec.vias = each way it reached the CRM.
   The same Message-ID, the same attachment (SHA-256), or — when it reached the CRM a DIFFERENT way (another mailbox) — the same
   invoice (vendor + invoice # + amount) is noted on the record already kept instead of making a second one. */
const OURS_RE = /@grayco-cs\.com$/i;
function cameToOf(mail, deps){
  const out = [];
  function add(e){ e = low(e).replace(/^.*<|>.*$/g, ''); if (e && OURS_RE.test(e) && out.indexOf(e) < 0) out.push(e); }
  [].concat(mail.to || [], mail.cc || []).forEach(function(x){ add(x && typeof x === 'object' ? x.email : x); });
  (deps && Array.isArray(deps.cameTo) ? deps.cameTo : []).forEach(add);
  const v = low(deps && deps.via); const m = /^([a-z0-9._+-]+@grayco-cs\.com)/.exec(v); if (m) add(m[1]); else if (/^(invoices|receipts)@$/.test(v)) add(v + 'grayco-cs.com');
  return out.slice(0, 12);
}
function routeOf(via){ return low(via).replace(/\s*\(.*$/, '').replace(/\s+mailbox$/, '').replace(/@in\.grayco-cs\.com$|@grayco-cs\.com$/, '@'); }
function noteOn(x, cameTo, via, mid){
  let ch = false;
  x.cameTo = Array.isArray(x.cameTo) ? x.cameTo : [];
  cameTo.forEach(function(e){ if (x.cameTo.indexOf(e) < 0) { x.cameTo.push(e); ch = true; } });
  x.vias = Array.isArray(x.vias) ? x.vias : (x.via ? [s(x.via)] : []);
  if (via && x.vias.indexOf(via) < 0) { x.vias.push(via); ch = true; }
  if (mid) { x.mids = Array.isArray(x.mids) ? x.mids : []; if (x.mids.indexOf(mid) < 0 && x.mids.length < 12) { x.mids.push(mid); ch = true; } }
  return ch;
}
async function noteCame(deps, recId, cameTo, via, mid){
  if (!deps || !deps.kvListUpdate || !recId) return;
  try { await deps.kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === recId; }); if (!x || !noteOn(x, cameTo, via, mid)) return null; return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === recId; }); return !!z && cameTo.every(function(e){ return (z.cameTo || []).indexOf(e) >= 0; }); } }; }); } catch (e) {}
}
function cents(v){ return Math.round(num(v) * 100); }
/* the same invoice already kept (vendor + invoice # + amount) that reached the CRM ANOTHER way — not a duplicate to set aside, the same one */
function sameInvoice(list, rec, done){
  const r = (rec.si && rec.si.read) || {}, k = SI().invKey(r.invoiceNumber), amt = cents(r.total), route = routeOf(rec.via);
  if (!k || !(amt > 0)) return null;
  const vend = (rec.si.sub && rec.si.sub.conf >= 80 && rec.si.sub.id) || '';
  return list.find(function(x){
    if (!x || !x.si || s(x.id) === rec.id || x.kind !== rec.kind || (done[x.id] && done[x.id].skip)) return false;
    const xr = x.si.read || {};
    if (SI().invKey(xr.invoiceNumber) !== k || cents(xr.total) !== amt) return false;
    const routes = (Array.isArray(x.vias) && x.vias.length ? x.vias : [x.via]).map(routeOf);
    if (routes.indexOf(route) >= 0) return false;   /* the same way twice = a re-send: the office's ⚠️ Possible duplicate decides */
    const xs = x.si.sub || {};
    return (vend && s(xs.id) === vend && xs.conf >= 80) || (low(x.si.fromEmail) && low(x.si.fromEmail) === low(rec.si.fromEmail)) || SI().sameSub(xs.name || xr.vendor, (rec.si.sub && rec.si.sub.name) || r.vendor);
  }) || null;
}

/* One e-mail can bring several invoices (or receipts): each one is its own record. Only what the papers say themselves decides: another invoice number
   with its own total is another invoice. A waiver, a W-9, a second copy or the backup of the same invoice stays with the first one. What cannot be read
   here (a scan, a photo) but looks like another bill is never passed over in silence: the record waits for a person and says so (more).
   A sub's e-mail often carries a supplier's bill as backup: a paper that names another seller, or is sold to somebody else than GrayCo, is never a second bill
   to the sub. Clear → it stays with the first invoice; not clear (another seller, but billed to GrayCo) → a person decides (more).
   → { parts: [[files of record 1], [files of record 2] …], more: [names], main: the first invoice when there are several papers } */
const NOT_BILL = /\b(w-?9|waiver|lien|coi|certificate|insurance|licen[cs]e|contract|agreement|proposal|quote|estimate|scope|plans?|drawing|photos?|warranty|ach|statement)\b/i;
const BILL_TO = /\b(?:bill(?:ed)?|sold|invoiced?|charge)\s*-?\s*to\b|^\s*customer\b(?!\s*(?:#|no\b|p\.?o|service|id\b|copy))/i, SHIP_TO = /\b(?:ship(?:ped)?|deliver(?:ed)?|remit)\s*-?\s*to\b/i;
const FIRM = /\b(llc|inc|corp|co|company|ltd|supply|supplies|lumber|materials?|depot|lowe'?s|warehouse|distribut\w*|hardware|rentals?|wholesale|stone|steel|glass|electric|plumbing|roofing|construction|contractors?|services?)\b/i;
/* who a paper is from and who it is billed to, by its own words */
function whoOf(text){
  const l = s(text).split('\n').map(s).filter(Boolean), us = /\bgray\s?co\b/i, skip = {}; let to = '';
  l.forEach(function(x, i){
    const b = BILL_TO.exec(x), m = b || SHIP_TO.exec(x); if (!m) return;
    const same = s(x.slice(m.index + m[0].length).replace(/\b(?:ship(?:ped)?|deliver(?:ed)?|remit)\s*-?\s*to\b|\b(?:invoice|date|due|terms|no|number|p\.?o|job|site|project|address|information|details)\b/ig, ' ').replace(/^[\s:#.\/-]+/, '')), named = /[a-z]{3}/i.test(same);
    skip[i] = 1; if (!named) { skip[i + 1] = 1; skip[i + 2] = 1; }   /* the labels can stand in one line ("Bill To  Ship To"), the names under them */
    if (b && !to) to = named ? same : [l[i + 1], l[i + 2]].map(s).join(' ');
  });
  const rest = l.filter(function(x, i){ return !skip[i]; });
  const head = rest.slice(0, 8).find(function(x){ return /[a-z]{3}/i.test(x) && !/\d|:|@|\b(invoice|bill|page|date|total|due|terms|statement|phone|fax)\b/i.test(x); }) || '';
  return { to: !to ? '' : us.test(to) ? 'us' : 'other', toName: SI().normName(to), head: us.test(head) ? '' : head, words: ' ' + SI().normName(rest.join(' ')) + ' ' };
}
/* the sub's own second invoice / clear backup / not sure */
function splitSellers(mail, own){
  const fw = SI().forwarded ? SI().forwarded(mail) : null, names = [fw ? fw.name : s(mail.from && mail.from.name)].map(SI().normName).filter(function(n){ return n.length > 4; });
  const has = function(r, n){ return !!n && r.who.words.indexOf(' ' + n + ' ') >= 0; };
  own.forEach(function(r){ r.who = whoOf(r.words); });
  const score = function(r){ return (r.who.to === 'us' ? 4 : r.who.to ? 0 : 2) + (names.some(function(n){ return has(r, n); }) ? 3 : 0); };
  const main = own.slice().sort(function(a, b){ return score(b) - score(a) || a.i - b.i; })[0], mh = SI().normName(main.who.head); if (mh.length > 4) names.push(mh);
  const out = { main: main, own: [], backup: [], ask: [] };
  own.forEach(function(r){
    if (r === main || r.no === main.no) { out.own.push(r); return; }
    const same = names.some(function(n){ return has(r, n); }), h = SI().normName(r.who.head);
    if (same) { (r.who.to === 'other' ? out.ask : out.own).push(r); return; }
    const firm = FIRM.test(r.who.head) && names.indexOf(h) < 0, toSub = r.who.to === 'other' && names.some(function(n){ return (' ' + r.who.toName + ' ').indexOf(' ' + n + ' ') >= 0; });
    (toSub || firm && r.who.to !== 'us' ? out.backup : out.ask).push(r);
  });
  return out;
}
function papersOf(mail, kind){
  const files = (mail.files || []).filter(function(f){ return kind === 'receipt' ? receiptFile(f) : invoiceFile(f); }), out = { parts: [], more: [] };
  if (files.length < 2 || !(kind === 'sub_invoice' || kind === 'receipt')) return out;
  const looks = /inv|bill|statement|pay\s*app|receipt|rcpt/i;
  const rows = files.map(function(f, i){
    const k = SI().kindOf(f.name, f.type), pic = !SAME.isPaper(f); let t = '', x = {}; if (!pic && k !== 'image') { try { t = s(SI().textOf(f.buf, k)); x = SI().parseText(t, { subject: '', vendor: '' }) || {}; } catch (e) { t = ''; x = {}; } }
    return { f: f, i: i, k: k, pic: pic, words: t, text: t.trim().length > 40, no: SI().invKey(x.invoiceNumber), total: num(x.total), bill: x.isInvoice === true || kind === 'receipt', named: looks.test(s(f.name)), not: NOT_BILL.test(s(f.name).replace(/[_.]+/g, ' ')) };
  });
  let own = rows.filter(function(r){ return r.no && r.total > 0 && r.bill && !r.not; }), ask = []; const nos = [];
  if (kind === 'sub_invoice' && own.some(function(r){ return r.no !== own[0].no; })) { const S = splitSellers(mail, own); out.main = S.main.f; ask = S.ask.concat(S.backup); out.more = S.ask.map(function(r){ return s(r.f.name).slice(0, 80); }); own = [S.main].concat(S.own.filter(function(r){ return r !== S.main; })); }
  own.forEach(function(r){ if (nos.indexOf(r.no) < 0) nos.push(r.no); });
  const rest = rows.filter(function(r){ return own.indexOf(r) < 0; });   /* also the backup and what a person must look at: both stay with the first invoice */
  if (nos.length > 1) out.parts = nos.map(function(n, i){ return own.filter(function(r){ return r.no === n; }).concat(i ? [] : rest).map(function(r){ return r.f; }); });
  /* the one that is read on the first record: the best paper (like _lib/subinv.js analyze) */
  const main = own[0] || rest.filter(function(r){ return !r.pic && !r.not; }).sort(function(a, b){ return (b.named ? 1 : 0) - (a.named ? 1 : 0) || (b.k !== 'image' ? 1 : 0) - (a.k !== 'image' ? 1 : 0); })[0];
  out.more = out.more.concat(rest.filter(function(r){ return r !== main && ask.indexOf(r) < 0 && !r.pic && !r.not && (kind === 'receipt' ? !r.no : r.named && (!r.text || r.total > 0) || !r.text && r.k !== 'image'); }).map(function(r){ return s(r.f.name).slice(0, 80); }));
  return out;
}
async function fromEmail(mail, kind, deps){
  let P = { parts: [], more: [] }; if (!(kind === 'sub_invoice' && SI().ownInvoice(mail))) { try { P = papersOf(mail, kind); } catch (e) { P = { parts: [], more: [] }; } }
  if (P.parts.length < 2) return oneMail(mail, kind, Object.assign({}, deps, { more: P.more, main: P.main }));
  const got = [];
  for (let i = 0; i < P.parts.length; i++) {   /* every part has its own number, made from the e-mail's: the same e-mail again is the same records */
    const part = i ? '#' + (i + 1) + '-' + SI().invKey((SI().parseText(SI().textOf(P.parts[i][0].buf, SI().kindOf(P.parts[i][0].name, P.parts[i][0].type)), {}) || {}).invoiceNumber) : '';
    got.push(await oneMail(Object.assign({}, mail, { files: P.parts[i] }), kind, Object.assign({}, deps, { part: part, parts: P.parts.length, more: i ? [] : P.more, main: i ? null : P.main })));
  }
  return Object.assign({}, got[0], { already: got.every(function(r){ return r.already; }), records: got.map(function(r){ return s(r.id); }), files: (mail.files || []).length });
}
async function oneMail(mail, kind, deps){
  const id = s(deps && deps.part) ? 'MM-' + crypto.createHash('sha256').update(mailId(mail) + s(deps.part)).digest('hex').slice(0, mailId(mail).length - 3) : mailId(mail);
  const midP = midKey(mail.messageId) ? midKey(mail.messageId) + s(deps && deps.part) : '';
  const cameTo = cameToOf(mail, deps), via0 = s(deps && deps.via) || (kind === 'receipt' ? 'receipts@' : 'invoices@'), mid0 = midP;
  /* patch MONEY: GrayCo's own invoice e-mailed by QuickBooks (a copy sent to office@ / invoices@) is a CLIENT invoice — never a bill */
  if (kind === 'sub_invoice' && SI().ownInvoice(mail)) kind = 'client_invoice';
  const files = [], keep = [];
  for (const f of (mail.files || [])) {
    if (!(kind === 'receipt' ? receiptFile(f) : invoiceFile(f))) continue;   /* client_invoice: the invoice PDF QuickBooks attached */
    const type = SI().typeFor(f.name, f.type);
    const st = await deps.storeFile(f.buf, type, f.name);
    if (!st.stored) throw new Error('could not keep ' + f.name + ' (' + (st.why || 'storage') + ')');
    const sha = st.hash || SI().fileHash(f.buf);
    files.push({ name: s(f.name).slice(0, 160), type: type, size: f.size, ref: st.ref, sha: sha });
    keep.push({ name: f.name, type: type, buf: f.buf, ref: st.ref, hash: sha });
  }
  const body = s(mail.text);
  /* patch ALLRECEIPTS: an e-receipt typed in the e-mail itself (Home Depot / Lowe's HTML receipts, no PDF) is kept as a text copy and read */
  if (kind === 'receipt' && !files.length && deps.bodyReceipt && require('./allreceipts.js').bodyReceipt(body)) {
    const bt = ['From: ' + s(mail.from && mail.from.name) + ' <' + low(mail.from && mail.from.email) + '>', 'Subject: ' + s(mail.subject), 'Date: ' + s(mail.date), '', body].join('\n').slice(0, 60000);
    const bbuf = Buffer.from(bt, 'utf8'), bname = 'e-receipt (e-mail text).txt';
    const st = await deps.storeFile(bbuf, 'text/plain', bname);
    if (!st.stored) throw new Error('could not keep the e-receipt (' + (st.why || 'storage') + ')');
    const sha = st.hash || SI().fileHash(bbuf);
    files.push({ name: bname, type: 'text/plain', size: bbuf.length, ref: st.ref, sha: sha, body: true });
    keep.push({ name: bname, type: 'text/plain', buf: bbuf, ref: st.ref, hash: sha });
  }
  const bodyInvoice = kind !== 'receipt' && !files.length && (SI().googleLinks(body + ' ' + s(mail.html)).length > 0 || (/\b(invoice|amount\s+due|balance\s+due)\b/i.test(body + ' ' + s(mail.subject)) && /\$?\s*\d[\d,]*\.\d{2}/.test(body)));
  if (!files.length && !bodyInvoice) return { ok: true, ignored: kind === 'receipt' ? 'no PDF or photo attached' : 'no invoice attached or typed in the e-mail', kind: kind };
  let cur = null; try { cur = deps.kvListRead ? await deps.kvListRead(KEY) : null; } catch (e) { cur = null; }
  const list = cur && Array.isArray(cur.list) ? cur.list : [];
  if (list.some(function(x){ return x && s(x.id) === id; })) { await noteCame(deps, id, cameTo, via0, mid0); return { ok: true, kind: kind, id: id, already: true, cameTo: cameTo }; }
  let done = {}; try { done = deps.doneRead ? (await deps.doneRead()) || {} : {}; } catch (e) { done = {}; }
  const sg = SAME.sig(mail), me = { messageId: midP, sg: sg, from: mail.from, subject: mail.subject, text: mail.text, files: mail.files };
  const same = deps.rerun ? null : seenMail(list, kind, me, id, done);   /* a by-hand re-run: analyze's own duplicate check still flags a booked one */
  if (same) { await noteCame(deps, s(same.id), cameTo, via0, mid0); return { ok: true, kind: kind, id: id, already: true, sameMailAs: same.id }; }
  const rec = { id: id, kind: kind, at: new Date().toISOString(), from: low(mail.from && mail.from.email).slice(0, 120), fromName: s(mail.from && mail.from.name).slice(0, 120),
    subject: s(mail.subject).slice(0, 200), text: body.slice(0, 1500), files: files, skipped: (mail.skipped || []).slice(0, 8), via: via0,
    cameTo: cameTo, vias: [via0], mids: mid0 ? [mid0] : [], sg: sg };   /* patch INVMAIL */
  /* patch MONEY: receipts and QuickBooks client invoices are read and placed too (receipt → an Expense on the job its PO / address
     names; client invoice → ▥ Invoices) — the same reader, job match and duplicate check as a sub invoice */
  /* patch ACCTSIMPLE: a supplier's monthly STATEMENT (ABC Supply and the like) is kept as kind 'statement' — never read as a new
     bill (a statement only groups bills the CRM already has: no cost counted twice). The CRM makes a DRAFT supplier statement
     from it (Accounting → 🧾 Supplier statements, "📧 from e-mail") and matches each line to its bill / job (_lib/stmt-read.js). */
  /* patch SAMEBUY: a bank / company card statement — kept as kind 'statement' (rec.bank), NEVER booked; each line is matched to the expense /
     receipt / return already in the CRM (✓) or marked ❓ no receipt (→ the office's notice) */
  if (kind === 'statement' && deps.bank) { try { await bankFill(rec, keep, list, deps); } catch (e) { rec.bank = true; rec.stmt = { bank: true, lines: [], err: s(e && e.message).slice(0, 80) }; } }
  if (kind === 'sub_invoice' && !deps.noStatement) {
    try {
      let stx = '';
      for (const f of keep) { const k = SI().kindOf(f.name, f.type); if (/^(pdf|csv|xlsx|xls|txt)$/.test(k)) { try { stx += '\n' + s(SI().textOf(f.buf, k)); } catch (e) {} } if (stx.length > 80000) break; }
      let senders = []; try { senders = deps.stmtSenders ? (await deps.stmtSenders()) || [] : []; } catch (e) { senders = []; }
      const SR = require('./stmt-read.js'), src = stx.trim() ? stx : body;
      const det = SR.detect(src, { subject: mail.subject, fileName: files.map(function(f){ return f.name; }).join(' '), from: rec.from, senders: senders });
      if (det.yes) {
        const sm = SR.summary(src);
        kind = 'statement'; rec.kind = 'statement';
        rec.stmt = { text: src.slice(0, 40000), stmtDate: sm.stmtDate, total: sm.total, lines: sm.lines.length, why: det.why.slice(0, 6), vendor: rec.fromName || rec.from, at: rec.at };
      }
    } catch (e) {}
  }
  let data = {};
  if (kind === 'sub_invoice' || kind === 'receipt' || kind === 'client_invoice') {
    try { data = deps.crmData ? (await deps.crmData()) || {} : {}; } catch (e) { data = {}; }
    try { rec.si = await SI().analyze(mail, keep, { data: data, mailList: list.filter(function(x){ return !(x && done[x.id] && done[x.id].skip); }), selfId: id, ai: deps.ai, fetch: deps.fetch, driveExport: deps.driveExport, now: deps.now, kind: kind, paperOnly: !!(deps.parts > 1), main: deps.main && deps.main.buf }); }
    catch (e) { rec.si = { v: 1, route: 'match', why: 'it could not be read (' + s(e && e.message).slice(0, 80) + ')', read: {}, top: [], at: rec.at }; }
    if (rec.si && rec.si.kind === 'client_invoice' && kind === 'sub_invoice') { kind = 'client_invoice'; rec.kind = kind; }   /* patch PMINV: a PM's own GrayCo invoice */
    if (rec.si && rec.si.forwardedBy) { rec.forwardedBy = rec.si.forwardedBy; rec.from = rec.si.fromEmail || rec.from; rec.fromName = rec.si.fromName || rec.fromName; }
  }
  /* patch ALLRECEIPTS: a store e-receipt's own labelled fields fill what the reader left blank (order #, date, total, PO/JOB NAME); a
     RETURN / refund is marked (rec.ret) and linked to its original purchase; the store receipt's job name → the ACCTMATCH name match */
  if (kind === 'receipt' && rec.si && rec.si.read) {
    try { receiptFill(rec, keep, body, list, data, id); } catch (e) {}
  }
  /* patch POGUARD: a receipt's PO — in the subject, the e-mail or on the receipt, in ANY job PO format ("PO-2026-0012", "K729",
     "PO# 4471") → that job (the PO wins, as for invoices); no PO / a PO that is no job's → the 🧾 No-PO alert (after it is kept) */
  let pgFlag = false;
  if (kind === 'receipt' && rec.ret) { if (rec.si && rec.si.route !== 'book') pgFlag = true; }   /* patch ALLRECEIPTS: a return is placed by its original purchase only */
  else if (kind === 'receipt') {
    try {
      const PG = require('./poguard.js'), rd = (rec.si && rec.si.read) || {};
      const pf = PG.poFromText([rec.subject, rd.po ? 'PO ' + rd.po : '', body.slice(0, 4000)].join(' \n '), PG.jobs(data));
      if (pf.po) rec.po = pf.po;
      const sure = rec.si && rec.si.job && (rec.si.route === 'book' || rec.si.route === 'dup');
      if (pf.pid && rec.si && !sure && rec.si.route !== 'dup') {
        const pj = pf.job;
        rec.si.job = { pid: s(pj.id), name: s(pj.name), address: s(pj.address), po: PG.poOf(pj), pm: s(pj.pm || pj.projectManager), conf: 97, why: 'PO ' + pf.po + ' in the e-mail' };
        rec.si.top = [rec.si.job].concat((rec.si.top || []).filter(function(x){ return x && x.pid !== s(pj.id); })).slice(0, 3);
        rec.si.route = 'book'; rec.si.why = 'PO ' + pf.po + ' in the e-mail'; rec.si.poGuard = pf.how;
      } else if (!pf.pid && !sure && !(rec.si && rec.si.route === 'dup')) pgFlag = true;
    } catch (e) {}
  }
  /* patch ALLRECEIPTS: an unknown sender's receipt from a person's mailbox — kept, never booked by itself: ❓ Maybe personal */
  if (kind === 'receipt' && deps.maybePersonal && rec.si) {
    rec.maybePersonal = true;
    if (rec.si.route === 'book') { rec.si.route = 'match'; rec.si.suggested = rec.si.job || null; }
    rec.si.why = '❓ Maybe personal (the sender is not on the CRM\'s store / supplier / vendor lists) — place it on its job, or 🚫 Not a GrayCo purchase' + (rec.si.job && rec.si.job.name ? ' (suggested: ' + s(rec.si.job.name) + ')' : '');
    if (rec.si.route !== 'dup') pgFlag = true;
  }
  if (kind === 'receipt' && deps.receiptWhy) rec.receiptWhy = s(deps.receiptWhy).slice(0, 160);
  if (kind === 'receipt' && rec.si && rec.si.route === 'book' && rec.si.job) rec.si.placedBy = placedBy(rec.si);
  /* patch SUPPLIERS: a supplier's mail (Home Depot, Lowe's, Farrell-Calhoun, Ferguson, Sherwin-Williams, ABC … or a domain the office added on
     🏪 Supplier accounts) is tagged: invoice / statement / order / receipt, invoice #, amount, date, PO, job name, ship-to (never GrayCo's own
     office), how it was paid (charge / card …1234 / cash / check / unknown) and what could not be read (rec.sup.look). Never stops the intake. */
  try {
    const SUP = require('./suppliers.js');
    let accts = {}; try { accts = deps.supAccounts ? (await deps.supAccounts()) || {} : {}; } catch (e) { accts = {}; }
    let ftx = ''; for (const f of keep) { const k = SI().kindOf(f.name, f.type); if (/^(pdf|csv|txt)$/.test(k)) { try { ftx += '\n' + s(SI().textOf(f.buf, k)); } catch (e) {} } if (ftx.length > 60000) break; }
    const t = SUP.tag(mail, { accounts: SUP.accounts(accts), kind: kind === 'statement' ? 'statement' : kind === 'receipt' ? 'receipt' : '', read: rec.si && rec.si.read, fileText: ftx.slice(0, 60000), at: rec.at });
    if (t && !rec.bank) { if (kind === 'statement' && t.balance == null && rec.stmt && rec.stmt.total != null) t.balance = rec.stmt.total; rec.sup = t; }
  } catch (e) {}
  /* patch INVMAIL: the same invoice already came in another way (invoices@ and the owners' / office@'s mailbox) → noted on that one */
  if (rec.si && !deps.rerun) { const twin = sameInvoice(list, rec, done); if (twin) { await noteCame(deps, s(twin.id), cameTo, via0, mid0); return { ok: true, kind: kind, id: s(twin.id), already: true, sameInvoiceAs: s(twin.id), cameTo: cameTo }; } }
  /* a paper that came in before, in another e-mail: kept, and a person decides (never booked by itself) */
  if (!deps.rerun && rec.si && rec.si.route !== 'dup') {
    /* a paper that only came along with another invoice and was never read there (one e-mail, two invoices, before each one got its own record) is not a double */
    const unread = function(x){ const r = (x.si && x.si.file && s(x.si.file.ref)) || ''; return r && (x.files || []).length > 1 ? Object.assign({}, x, { files: x.files.filter(function(f){ return s(f && f.ref) === r || !f; }) }) : x; };
    const pb = SAME.paperIn(mail, live(list, id, done).map(unread));
    if (pb) { rec.dbl = { of: s(pb.row.id), why: SAME.doubleOf(pb.row) + ' (it has the paper ' + pb.name.slice(0, 60) + ' too)' }; rec.si.dup = { mailId: s(pb.row.id), why: rec.dbl.why }; rec.si.route = 'dup'; rec.si.why = rec.dbl.why; }
  }
  /* another paper in this e-mail looks like a bill and is not read: a person looks before anything is booked */
  if (deps.more && deps.more.length && rec.si && kind !== 'client_invoice') {
    const n = deps.more.length, say = n + ' more ' + (kind === 'receipt' ? 'receipt' : 'invoice') + (n === 1 ? '' : 's') + ' may be in this e-mail: ' + deps.more.slice(0, 4).join(', ');
    rec.si.more = deps.more.slice(0, 12); if (rec.si.route === 'book') { rec.si.route = 'match'; rec.si.why = say; } else rec.si.why = [s(rec.si.why), say].filter(Boolean).join(' · ');
    if (kind === 'receipt' && rec.si.placedBy) delete rec.si.placedBy;
  }
  const has = function(l){ return l.some(function(x){ return x && s(x.id) === id; }); };
  let twin2 = null;
  const w = await deps.kvListUpdate(KEY, function(l){
    twin2 = null;
    const ex = l.find(function(x){ return x && s(x.id) === id; }) || (!deps.rerun && seenMail(l, kind, me, id, done)) || (rec.si && !deps.rerun ? sameInvoice(l, rec, done) : null);
    if (ex) { twin2 = s(ex.id); return noteOn(ex, cameTo, via0, mid0) ? { list: l, check: function(){ return true; } } : null; }   /* written meanwhile by another copy */
    return { list: l.concat([rec]).slice(-KEEP), check: has };
  });
  if (!w.ok) throw new Error('could not save it (' + (w.error || 'busy') + ')');
  if (twin2) return { ok: true, kind: kind, id: twin2, already: true, sameAs: twin2, cameTo: cameTo };
  if (!w.unchanged && kind === 'statement') { try { await stmtNotice(rec, list, deps); } catch (e) {} }   /* patch SAMEBUY: 🔔 the office: what the statement check found */
  if (pgFlag && !w.unchanged) { try { await (deps.poGuard || require('./poguard.js').flagMail)(rec, deps.quiet ? { deps: { quiet: true } } : {}); } catch (e) {} }   /* patch POGUARD: never stops the intake */
  return { ok: true, kind: kind, id: id, files: files.length, statement: kind === 'statement' || undefined, noPo: pgFlag || undefined, already: !!w.unchanged, cameTo: cameTo, route: rec.si ? rec.si.route : undefined, why: rec.si ? rec.si.why : undefined,
    jobId: rec.si && rec.si.job ? s(rec.si.job.pid) : undefined, job: rec.si && rec.si.job ? s(rec.si.job.name || rec.si.job.address).slice(0, 80) : undefined };
}
/* ── patch SAMEBUY: bank / card statements and the supplier statement check ── */
async function officeTodo(deps, task){
  if (!deps || !deps.kvListUpdate) return false;
  const at = new Date().toISOString();
  task = Object.assign({ urgency: 'today', addedBy: 'Statement check', addedAt: at, createdAt: at, updatedAt: at, done: false }, task);
  try { const r = await deps.kvListUpdate('gc_office_tasks', function(l){
    const i = l.findIndex(function(x){ return x && s(x.id) === task.id; });
    if (i > -1) { if (l[i].label === task.label && l[i].note === task.note) return null; const c = l.slice(); c[i] = Object.assign({}, l[i], { label: task.label, note: task.note, done: false, updatedAt: at }); return { list: c, check: function(l2){ return l2.some(function(x){ return x && s(x.id) === task.id && x.label === task.label; }); } }; }
    return { list: l.concat([task]), check: function(l2){ return l2.some(function(x){ return x && s(x.id) === task.id; }); } }; });
    return !!(r && r.ok); } catch (e) { return false; }
}
function moneyTxt(n){ const v = Math.round(num(n) * 100) / 100; return (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2); }
async function bankFill(rec, keep, list, deps){
  const SB = require('./samebuy.js');
  let txt = ''; for (const f of keep) { const k = SI().kindOf(f.name, f.type); if (/^(pdf|csv|txt|xlsx|xls)$/.test(k)) { try { txt += '\n' + s(SI().textOf(f.buf, k)); } catch (e) {} } if (txt.length > 200000) break; }
  let data = {}; try { data = deps.crmData ? (await deps.crmData()) || {} : {}; } catch (e) { data = {}; }
  const waiting = list.filter(function(x){ return x && x.kind === 'receipt' && x.si && x.si.read && x.si.read.total > 0; }).map(function(x){ return { id: s(x.id), vendor: s(x.si.read.vendor) || x.fromName, amt: x.ret ? -x.si.read.total : x.si.read.total, date: s(x.si.read.invoiceDate) || s(x.at).slice(0, 10), mailId: s(x.id), status: 'e-mailed' }; });
  const exps = (Array.isArray(data.expenses) ? data.expenses : []);
  const booked = {}; exps.forEach(function(e){ if (e && e.mailId) booked[s(e.mailId)] = 1; });
  const lines = SB.matchBank(SB.bankLines(txt), exps.concat(waiting.filter(function(w){ return !booked[w.id]; })));
  const dates = lines.map(function(l){ return l.date; }).filter(Boolean).sort();
  rec.kind = 'statement'; rec.bank = true;
  rec.stmt = { bank: true, text: txt.slice(0, 40000), lines: lines.slice(0, 300), stmtDate: dates[dates.length - 1] || s(rec.at).slice(0, 10), vendor: rec.fromName || rec.from, at: rec.at,
    total: Math.round(lines.filter(function(l){ return !l.payment; }).reduce(function(t, l){ return t + l.amount; }, 0) * 100) / 100,
    counts: { match: lines.filter(function(l){ return l.status === 'match' || l.status === 'refund'; }).length, none: lines.filter(function(l){ return l.status === 'none'; }).length, refundNone: lines.filter(function(l){ return l.status === 'refund-none'; }).length } };
}
async function stmtNotice(rec, list, deps){
  if (rec.bank) {
    const st = rec.stmt || {}, miss = (st.lines || []).filter(function(l){ return l.status === 'none' || l.status === 'refund-none'; });
    if (!miss.length) return;
    await officeTodo(deps, { id: 'bankstmt_' + s(rec.id), kind: 'bank_statement', mailId: s(rec.id),
      label: '🏦 ' + (s(st.vendor) || 'Card / bank') + ' statement — ' + miss.length + ' line' + (miss.length === 1 ? '' : 's') + ' with no receipt in the CRM',
      note: miss.slice(0, 12).map(function(l){ return '• ' + l.date + ' ' + l.desc + ' ' + moneyTxt(l.amount) + (l.status === 'refund-none' ? ' (refund / credit — no return in the CRM)' : ' (receipt missing)'); }).join('\n') + '\nNothing was booked from the statement. Add the receipt (📧 Receipts e-mailed in / 💳 receipt reader) — the line matches it by itself.' });
    return;
  }
  const t = rec.sup; if (!t || !t.acct) return;
  const SUP = require('./suppliers.js');
  let accts = {}, data = {}, done = {};
  try { accts = deps.supAccounts ? (await deps.supAccounts()) || {} : {}; } catch (e) {}
  try { data = deps.crmData ? (await deps.crmData()) || {} : {}; } catch (e) {}
  try { done = deps.doneRead ? (await deps.doneRead()) || {} : {}; } catch (e) {}
  const res = SUP.check({ accounts: accts, mail: list.filter(function(x){ return x && s(x.id) !== s(rec.id); }).concat([rec]), done: done, expenses: data.expenses, projects: data.projects, orders: data.gc_orders });
  const iss = (res.issues || []).filter(function(i){ return i.acct === t.acct && !i.asked && /^(stmtmiss|amt|paid|stmtdup|credit|nocredit|noinv|dup|both|stmtbal|link)$/.test(i.type); });
  const name = s(t.acctName) || s(rec.fromName) || 'Supplier';
  rec.stmtCheck = { acct: t.acct, issues: iss.length };
  await officeTodo(deps, { id: 'supstmt_' + s(rec.id), kind: 'supplier_statement', mailId: s(rec.id),
    label: '🧾 ' + name + ' statement — ' + (iss.length ? iss.length + ' issue' + (iss.length === 1 ? '' : 's') : 'everything matches ✓'),
    note: (iss.length ? iss.slice(0, 10).map(function(i){ return '• ' + s(i.title); }).join('\n') + '\n' : '') + 'Accounting → 🧾 Supplier statements (📧 from e-mail): tick what we are paying this month (already-paid lines are left out), then mark it paid. Nothing is paid or sent by the CRM.' });
}
/* ── patch ALLRECEIPTS: the store receipt's fields, returns, the job-name match, why it was placed ── */
const RET_SUBJ = /\b(returns?|returned|refunds?|refunded|store\s+credit|credit\s+memo|merchandise\s+credit)\b/i;
const RET_TEXT = /(?:^|\n)\s*(?:total\s+)?(?:return|refund)(?:ed)?\s*(?:total|amount)?\s*[:$]?\s*-?\$?\s*\(?[\d,]+\.\d{2}|\bcredit\s+memo\b|\bstore\s+credit\s+issued\b/i;
function receiptFill(rec, keep, body, list, data, selfId){
  const AR = require('./allreceipts.js'), si = rec.si, read = si.read;
  let ftx = ''; for (const f of keep) { const k = SI().kindOf(f.name, f.type); if (/^(pdf|txt)$/.test(k)) { try { ftx += '\n' + s(SI().textOf(f.buf, k)); } catch (e) {} } if (ftx.length > 40000) break; }
  const txt = ftx + '\n' + s(body);
  const st = AR.readStore(txt);
  if (!s(read.invoiceNumber) && st.orderNo) read.invoiceNumber = st.orderNo;
  if (!s(read.invoiceDate) && st.date) read.invoiceDate = st.date;
  if (!(read.total > 0) && st.total > 0) {
    read.total = st.total;
    if (si.route === 'match' && /amount could not be read/.test(s(si.why))) { if (si.certain && si.job) { si.route = 'book'; si.why = ''; } else si.why = si.job ? 'the job is not certain (best ' + s(si.job.conf) + '%: ' + s(si.job.why) + ')' : 'no job matched'; }
  }
  if (st.store) read.store = st.store;
  if (st.poJob && !s(read.po) && !s(read.customer)) { const pn = poAndName({ po: st.poJob }); read.po = pn.po; read.customer = pn.name; read.poJob = st.poJob; }
  /* a return / refund: negative, linked to the original purchase (its order / receipt #) — never a new expense */
  if (RET_SUBJ.test(s(rec.subject)) || RET_TEXT.test(txt)) {
    const om = /\boriginal\s+(?:order|receipt|transaction|invoice|ticket)\s*(?:#|no\.?|number)?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,24})/i.exec(txt);
    const origNo = om ? om[1].toUpperCase() : '';
    const keys = [origNo].filter(Boolean).map(SI().invKey).filter(Boolean);
    const orig = keys.length ? list.find(function(x){ return x && s(x.id) !== selfId && x.kind === 'receipt' && !x.ret && x.si && x.si.read && keys.indexOf(SI().invKey(x.si.read.invoiceNumber)) >= 0; }) : null;
    const exps = Array.isArray(data.expenses) ? data.expenses : [];
    const oexp = orig ? exps.find(function(e){ return e && (s(e.mailId) === s(orig.id) || s(e.id) === 'EXPM-' + s(orig.id).replace(/^MM-/, '')); }) : (keys.length ? exps.find(function(e){ return e && !e.deleted && keys.indexOf(SI().invKey(e.invNum)) >= 0 && !(Number(e.amt) < 0); }) : null);
    const pid = s(oexp && oexp.pid) || s(orig && orig.si && orig.si.route === 'book' && orig.si.job && orig.si.job.pid);
    const p = pid ? (Array.isArray(data.projects) ? data.projects : []).find(function(x){ return x && s(x.id) === pid; }) : null;
    rec.ret = { origNo: origNo, origId: orig ? s(orig.id) : '', origExp: oexp ? s(oexp.id) : '', pid: p ? pid : '' };
    if (p) { si.job = { pid: pid, name: s(p.name), address: s(p.address), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: 97, why: 'return of ' + (origNo ? '#' + origNo : 'the original purchase') + ' (on this job)' }; si.top = [si.job]; si.route = 'book'; si.certain = true; si.jobBy = 'return'; si.why = ''; si.dup = null; }
    else { if (si.route === 'dup' || si.route === 'book') si.suggested = si.job || null; si.route = 'match'; si.certain = false; si.why = '↩ A return / refund' + (origNo ? ' of #' + origNo : '') + ' — the original purchase was not found: place it on its job (it lowers that job\'s cost)'; }
    return;
  }
  /* patch SAMEBUY: the one same-purchase check again with the store receipt's own order # (a photo of it snapped in the app, a drop, QuickBooks …) */
  try { const hit = require('./samebuy.js').find({ id: 'new', vendor: read.vendor || rec.fromName, amt: read.total, date: read.invoiceDate, invNum: read.invoiceNumber, files: rec.files, mailId: rec.id }, data.expenses);
    if (hit.sure && si.route !== 'dup') { si.dup = { expId: hit.sure.id, why: 'the same purchase is already in Expenses (' + hit.sure.why + ')', same: true }; si.route = 'dup'; si.why = si.dup.why; return; }
    if (hit.sure && si.dup && si.dup.expId === hit.sure.id) { si.dup.same = true; si.dup.why = 'the same purchase is already in Expenses (' + hit.sure.why + ')'; si.why = si.dup.why; return; } } catch (e) {}
  if (si.route === 'match' && read.total > 0) { const r2 = Object.assign({}, read, poAndName(read)); nameMatch(si, r2, data); }
}
function placedBy(si){
  const r = si.read || {}, j = si.job || {}, by = s(si.jobBy || si.poGuard);
  if (by === 'return') return 'Placed as a return of ' + (si.job && si.job.why ? s(si.job.why).replace(/^return of /, '') : 'the original purchase');
  if (/po|order/.test(by) || /^PO /.test(s(j.why))) return 'Placed by PO ' + (s(r.po) || s(j.po));
  if (by === 'address') return 'Placed by address ' + (s(j.address) || s(r.jobAddress));
  if (by === 'customer') return 'Placed by job name ' + (s(r.customer) || s(j.name));
  return 'Placed: ' + s(j.why).slice(0, 120);
}
/* the office@ mailbox (patch SUBINV): which money inbox a mailbox e-mail belongs to ('' = none) */
function kindFromWords(mail){
  const sub = s(mail.subject), names = (mail.files || []).map(function(f){ return s(f.name); }).join(' '), t = sub + ' ' + names;
  if (/\b(receipt|paid|payment\s+confirmation|order\s+receipt)\b/i.test(t) && !/\binvoice\b/i.test(t)) return 'receipt';
  if (/\b(invoice|inv\s*#|bill|statement|pay\s*app(lication)?|amount\s+due|balance\s+due)\b/i.test(t)) return 'sub_invoice';
  if (/\b(invoice|amount\s+due|balance\s+due)\b/i.test(s(mail.text).slice(0, 3000)) && ((mail.files || []).length || /docs\.google\.com|drive\.google\.com/.test(s(mail.text)))) return 'sub_invoice';
  return '';
}
/* ════ patch BULKDROP: 📥 Drop invoices & receipts — files the office dropped into the CRM (owner 11/01: "yes add the drop many
   invoices button"). The CRM has already KEPT each file (crm-files, its SHA-256 name) and READ it (the 💳 receipt reader's AI,
   through claude-proxy); here each one is placed exactly like an e-mailed one — the same analyze() (the PO, the job-site
   address, the sub's only open job, the sub pay rule, retainage, duplicates) — and kept in gc_kv "gc_mail_money" (via
   "bulk drop"), so the CRM books it the same way: a sub's invoice → ▥ Invoices → ✅ Approvals (patch SUBINV), a supplier's bill
   or a receipt → a PENDING expense on the job (patch MONEY), anything not certain → 📥 Needs a job. Nothing is sent to anyone.
   items: [{ id, name, type, size, ref, sha, srcSha, kind: sub_invoice | supplier_invoice | receipt | other, read: { vendor,
   invoiceNumber, date, dueDate, total, subtotal, tax, jobAddress, po, jobName, paid, lines } }] → { results: [{ id, mmId, rec,
   already }] }. deps = { kvListUpdate, kvListRead, crmData, doneRead, now, by } ════ */
const DROP_KINDS = { sub_invoice: 1, supplier_invoice: 1, receipt: 1, other: 1, statement: 1, bank_statement: 1, supplier_statement: 1 };   /* patch SAMEBUY2: a dropped statement */
function dropId(it){ return 'MM-' + crypto.createHash('sha256').update('bulkdrop|' + (s(it.srcSha) || s(it.sha) || s(it.ref))).digest('hex').slice(0, 16); }
function num(v){ const n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
/* patch ACCTMATCH: a store receipt's "PO/JOB NAME:" holds a PO (T601) or a name (RIDGEWAY) — whichever field the reader put it in */
const PO_LIKE = /^[A-Z]{0,3}-?\d{3,8}[A-Z]?$/;
function poAndName(r){
  let po = s(r.po).toUpperCase().replace(/^(P\.?\s?O\.?|JOB)\s*(#|NO\.?|NAME)?\s*[:#/-]?\s*/i, '').trim(), name = s(r.jobName || r.customer);
  const nameUp = name.toUpperCase().replace(/^(P\.?\s?O\.?|JOB)\s*(#|NO\.?|NAME)?\s*[:#/-]?\s*/i, '').trim();
  if (!po && PO_LIKE.test(nameUp.replace(/\s+/g, ''))) { po = nameUp.replace(/\s+/g, ''); name = ''; }
  else if (po && !PO_LIKE.test(po.replace(/\s+/g, '')) && /[A-Z]{3,}/.test(po)) { if (!name) name = s(r.po).replace(/^(p\.?\s?o\.?|job)\s*(#|no\.?|name)?\s*[:#/-]?\s*/i, '').trim(); po = ''; }
  return { po: po.replace(/\s+/g, '').slice(0, 40), name: name.slice(0, 120) };
}
function dropRead(it){
  const r = it.read && typeof it.read === 'object' ? it.read : {}, k = DROP_KINDS[s(it.kind)] ? s(it.kind) : 'other';
  const total = Math.round(Math.abs(num(r.total)) * 100) / 100, pn = poAndName(r);
  return { vendor: s(r.vendor).slice(0, 120), vendorEmail: low(r.vendorEmail).slice(0, 120), invoiceNumber: s(r.invoiceNumber).slice(0, 60), invoiceDate: ymd(r.date || r.invoiceDate), dueDate: ymd(r.dueDate),
    terms: s(r.terms).slice(0, 60), jobAddress: s(r.jobAddress).slice(0, 200), po: pn.po, customer: pn.name,
    lines: (Array.isArray(r.lines) ? r.lines : []).slice(0, 10).map(function(l){ return { desc: s(l && l.desc).slice(0, 120), amount: Math.round(num(l && l.amount) * 100) / 100 }; }),
    subtotal: Math.round(num(r.subtotal) * 100) / 100, tax: Math.round(num(r.tax) * 100) / 100, retainage: 0, total: total,
    isInvoice: k !== 'other', weOwe: k === 'receipt' ? true : r.paid !== true };
}
/* patch ACCTMATCH: a dropped file whose bytes are already in the money mailbox (e-mailed to receipts@ / invoices@, or dropped before) */
function sameFile(list, done, it){
  const want = [s(it.srcSha), s(it.sha), s(it.ref).replace(/^.*\/|\..*$/g, '')].filter(function(h){ return /^[0-9a-f]{64}$/.test(h); });
  if (!want.length) return null;
  return list.find(function(x){ return x && !(done[x.id] && done[x.id].skip) && (Array.isArray(x.files) ? x.files : []).some(function(f){ return f && (want.indexOf(s(f.sha)) >= 0 || want.indexOf(s(f.srcSha)) >= 0 || want.indexOf(s(f.ref).replace(/^.*\/|\..*$/g, '')) >= 0); }); }) || null;
}
/* patch ACCTMATCH: the name a store receipt carries (PO/JOB NAME: "Carla Ridgeway", "Ridgeway", "Ann Lake Deck") against the open jobs.
   The job's WHOLE customer name, one open job, no other street on the receipt → that job (patch BILLMATCH: a customer name is enough).
   A last name or the job's name, one open job → the first suggestion (a person taps it in Needs a match). */
const NAME_SKIP = /^(job|name|po|the|and|home|depot|lowes|roof|roofing|house|new|old|demo|reno|remodel|repair|kitchen|bath|deck|job\d*)$/;
function words(t){ return SI().normName(t).split(' ').filter(function(w){ return w.length >= 3 && !/^\d+$/.test(w); }); }
function nameMatch(si, read, data){
  const said = words(read.customer + ' ' + (PO_LIKE.test(s(read.po)) ? '' : s(read.po))); if (!said.length) return;
  const has = {}; said.forEach(function(w){ has[w] = 1; });
  const dead = {}; (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const open = (Array.isArray(data.projects) ? data.projects : []).filter(function(p){ return p && p.id != null && !dead[s(p.id)] && p.deleted !== true && SI().openJob(p); });
  const custW = function(p){ return words(p.client || p.customer || p.clientName); };
  const full = open.filter(function(p){ const w = custW(p); return w.length >= 2 && w.every(function(x){ return has[x]; }); });
  const jobFull = open.filter(function(p){ const w = words(p.name).filter(function(x){ return !NAME_SKIP.test(x); }); return w.length >= 1 && w.every(function(x){ return has[x]; }) && words(p.name).length >= 2; });
  const last = open.filter(function(p){ const w = custW(p), l = w[w.length - 1]; return !!l && l.length >= 4 && !NAME_SKIP.test(l) && has[l]; });
  const job = function(p, conf, why, basis){ return { pid: s(p.id), name: s(p.name), address: s(p.address || p.jobAddress), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: conf, why: why, basis: basis || [] }; };
  const otherStreet = function(p){ return SI().addrVs(read.jobAddress, p) === 'other'; };
  let pick = null, certain = false;
  if (full.length === 1 && !otherStreet(full[0])) { pick = job(full[0], 90, 'customer ' + s(full[0].client || full[0].customer) + ' on the receipt', ['customer']); certain = true; }
  else if (jobFull.length === 1) pick = job(jobFull[0], 75, 'the job\'s name on the receipt ("' + s(read.customer || read.po) + '")');
  else if (last.length === 1) pick = job(last[0], 70, '"' + s(read.customer || read.po) + '" on the receipt is this job\'s customer (' + s(last[0].client || last[0].customer) + ')');
  if (!pick) {
    const many = full.concat(jobFull, last).filter(function(p, i, a){ return a.indexOf(p) === i; }).slice(0, 3);
    if (many.length) { si.top = many.map(function(p){ return job(p, 55, 'one of the jobs named "' + s(read.customer || read.po) + '"'); }).concat((si.top || []).filter(function(x){ return !many.some(function(p){ return s(p.id) === s(x.pid); }); })).slice(0, 3); }
    return;
  }
  si.top = [pick].concat((si.top || []).filter(function(x){ return s(x.pid) !== pick.pid; })).slice(0, 3);
  if (certain) { si.job = pick; si.certain = true; si.jobBy = 'customer'; si.route = 'book'; si.why = ''; }
  else { if (!si.job || !(si.job.conf >= pick.conf)) si.job = pick; si.why = (s(si.why) || 'the job is not certain') + ' — suggested: ' + pick.name + ' (' + pick.why + ')'; }
}
async function fromDrop(items, deps){
  deps = deps || {};
  items = (Array.isArray(items) ? items : []).filter(function(it){ return it && /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(it.ref)); }).slice(0, 8);
  if (!items.length) return { ok: false, error: 'no stored file' };
  let cur = null; try { cur = deps.kvListRead ? await deps.kvListRead(KEY) : null; } catch (e) { cur = null; }
  const list = cur && Array.isArray(cur.list) ? cur.list : [];
  let done = {}; try { done = deps.doneRead ? (await deps.doneRead()) || {} : {}; } catch (e) { done = {}; }
  let data = {}; try { data = deps.crmData ? (await deps.crmData()) || {} : {}; } catch (e) { data = {}; }
  const mailList = list.filter(function(x){ return !(x && done[x.id] && done[x.id].skip); });
  const now = deps.now || Date.now(), at = new Date(now).toISOString(), out = [], add = [];
  for (const it of items) {
    const id = dropId(it), have = list.find(function(x){ return x && s(x.id) === id; }) || sameFile(list, done, it);   /* patch ACCTMATCH: the same file by e-mail too */
    if (have) { out.push({ id: s(it.id), mmId: id, rec: have, already: true }); continue; }
    const k = DROP_KINDS[s(it.kind)] ? s(it.kind) : 'other', read = dropRead(it), name = s(it.name).slice(0, 160) || 'file';
    /* patch SAMEBUY2: a dropped bank / card or supplier statement — kept as a statement (never booked), the same check and notice as an e-mailed one */
    if (/statement$/.test(k)) { const sr = await dropStatement(it, k, read, name, id, list, deps, at); add.push(sr); out.push({ id: s(it.id), mmId: id, rec: sr }); continue; }
    const kind = k === 'receipt' || k === 'other' ? 'receipt' : 'sub_invoice';   /* "other" waits in 📥 Needs a job like a receipt (Save on a job / Not ours) */
    const type = SI().typeFor(name, it.type);
    const file = { name: name, type: type, size: Math.max(0, parseInt(it.size, 10) || 0), ref: s(it.ref), sha: s(it.sha) || s(it.ref).replace(/^.*\/|\..*$/g, '') };
    if (s(it.srcSha) && s(it.srcSha) !== file.sha) file.srcSha = s(it.srcSha);
    const mail = { from: { email: '', name: read.vendor }, subject: name, text: '', date: at };
    /* patch SHIPTO: the dropped file's own text (its ship-to / job / deliver-to lines), read again from crm-files — no AI needed */
    let shipText = '';
    if (deps.loadRef && /^(pdf|docx|doc|xlsx|xls|csv|txt)$/.test(SI().kindOf(name, type))) { try { const b = await deps.loadRef(file.ref); if (b && b.length && b.length < 15e6) shipText = s(SI().textOf(b, SI().kindOf(name, type))).slice(0, 40000); } catch (e) {} }
    if (k !== 'receipt' && shipText && stmtLike(shipText, name, deps.stmtSenders ? await deps.stmtSenders().catch(function(){ return []; }) : [])) { const sr = await dropStatement(it, 'statement', read, name, id, list, deps, at, shipText); add.push(sr); out.push({ id: s(it.id), mmId: id, rec: sr }); continue; }   /* patch SAMEBUY2: a statement dropped as a bill is never booked as one */
    let si;
    try { si = await SI().analyze(mail, [{ name: name, type: type, ref: file.ref, hash: file.sha }], { data: data, mailList: mailList.concat(add), selfId: id, kind: kind, payee: k === 'supplier_invoice' ? 'supplier' : '', read: read, now: now, shipText: shipText }); }
    catch (e) { si = { v: 1, route: 'match', why: 'it could not be placed (' + s(e && e.message).slice(0, 80) + ')', read: read, top: [], at: at }; }
    if (k !== 'other' && si.route === 'match' && read.total > 0 && si.payee !== 'sub') { try { nameMatch(si, read, data); } catch (e) {} }   /* patch ACCTMATCH */
    if (k === 'other') { si.route = 'review'; si.why = 'the CRM could not tell it is an invoice or a receipt'; }
    else if (!(read.total > 0) && si.route !== 'dup') { si.route = 'match'; si.why = 'the amount could not be read'; }
    if (si.read) si.read.lines = (si.read.lines || []).slice(0, 10);
    si.src = 'bulk drop'; si.dropKind = k;
    const rec = { id: id, kind: kind, at: at, from: '', fromName: read.vendor || name, subject: name, text: '', files: [file], skipped: [], via: 'bulk drop', by: s(deps.by).slice(0, 120), dropId: s(it.id).slice(0, 60), si: si };
    add.push(rec); out.push({ id: s(it.id), mmId: id, rec: rec });
  }
  if (add.length) {
    const ids = add.map(function(r){ return r.id; });
    const has = function(l){ return ids.every(function(i){ return l.some(function(x){ return x && s(x.id) === i; }); }); };
    const w = await deps.kvListUpdate(KEY, function(l){ const fresh = add.filter(function(r){ return !l.some(function(x){ return x && s(x.id) === r.id; }); }); return fresh.length ? { list: l.concat(fresh).slice(-KEEP), check: has } : null; });
    if (!w.ok) throw new Error('could not save them (' + (w.error || 'busy') + ')');
    for (const r of add) { if (r.kind === 'statement' && !w.unchanged) { try { await stmtNotice(r, list.concat(add.filter(function(y){ return y !== r; })), deps); } catch (e) {} } }   /* patch SAMEBUY2 */
  }
  return { ok: true, results: out };
}
/* ── patch SAMEBUY2: dropped statements ── */
function stmtLike(text, name, senders){
  try { return !!require('./stmt-read.js').detect(text, { subject: name, fileName: name, from: '', senders: senders || [] }).yes; } catch (e) { return false; }
}
async function dropStatement(it, k, read, name, id, list, deps, at, text0){
  const type = SI().typeFor(name, it.type), fk = SI().kindOf(name, type);
  const file = { name: name, type: type, size: Math.max(0, parseInt(it.size, 10) || 0), ref: s(it.ref), sha: s(it.sha) || s(it.ref).replace(/^.*\/|\..*$/g, '') };
  let buf = null, text = s(text0);
  if (deps.loadRef && /^(pdf|csv|txt|xlsx|xls)$/.test(fk)) { try { buf = await deps.loadRef(file.ref); } catch (e) { buf = null; } }
  if (!text && buf && buf.length < 15e6) { try { text = s(SI().textOf(buf, fk)); } catch (e) {} }
  const rec = { id: id, kind: 'statement', at: at, from: '', fromName: read.vendor || name, subject: name, text: '', files: [file], skipped: [], via: 'bulk drop', by: s(deps.by).slice(0, 120), dropId: s(it.id).slice(0, 60), dropKind: k };
  let t = null;
  try { const SUP = require('./suppliers.js'); let accts = {}; try { accts = deps.supAccounts ? (await deps.supAccounts()) || {} : {}; } catch (e) { accts = {}; }
    t = SUP.tag({ from: { email: s(read.vendorEmail), name: s(read.vendor) }, subject: name, text: '', date: at }, { accounts: SUP.accounts(accts), kind: 'statement', read: read, fileText: text.slice(0, 60000), at: at }); } catch (e) { t = null; }
  const BF = require('./allreceipts.js').BANK_FROM, head = text.slice(0, 1500);
  const bankV = BF.test(s(read.vendor)), bankT = BF.test(head), cardHead = /\b(credit\s+card|business\s+card|card\s*statement|card\s*member|visa|mastercard|american\s+express|checking|savings)\b/i.test(head);
  /* the bank's / card's own statement lists store names (Home Depot …) — the issuer decides, not the merchants on it */
  const bank = k === 'bank_statement' || (k !== 'supplier_statement' && (bankV || (bankT && cardHead) || (!(t && t.acct) && (bankT || !stmtLike(text, name, [])))));
  if (bank) { try { await bankFill(rec, buf ? [{ name: name, type: type, buf: buf }] : [], list, deps); } catch (e) { rec.bank = true; rec.stmt = { bank: true, lines: [], err: s(e && e.message).slice(0, 80) }; } }
  else {
    let sm = { stmtDate: '', total: null, lines: [] }; try { sm = require('./stmt-read.js').summary(text); } catch (e) {}
    rec.stmt = { text: text.slice(0, 40000), stmtDate: sm.stmtDate, total: sm.total, lines: (sm.lines || []).length, why: ['dropped as a statement'], vendor: rec.fromName, at: at };
    if (t) { if (t.balance == null && sm.total != null) t.balance = sm.total; rec.sup = t; }
  }
  return rec;
}
/* ── patch SAMEBUY2: the server's same-purchase pass (the scheduled mail sync run — no new timer): an e-mailed / dropped receipt or supplier
   bill that is not booked yet and is SURELY a purchase already in Expenses (or already kept from another road) → route 'dup' (never booked
   twice; the office sees it under ⚠️ Possible duplicate). Never writes Expenses; never removes a record. */
async function sameSweep(deps){
  const SB = require('./samebuy.js');
  let cur = null; try { cur = deps.kvListRead ? await deps.kvListRead(KEY) : null; } catch (e) { cur = null; }
  const list = cur && Array.isArray(cur.list) ? cur.list.filter(Boolean) : [];
  if (!list.length) return { checked: 0, marked: [] };
  let done = {}; try { done = deps.doneRead ? (await deps.doneRead()) || {} : {}; } catch (e) { done = {}; }
  let data = {}; try { data = deps.crmData ? (await deps.crmData()) || {} : {}; } catch (e) { data = {}; }
  const exps = Array.isArray(data.expenses) ? data.expenses : [];
  const money0 = function(x){ return x && x.si && x.si.read && x.si.read.total > 0 && (x.kind === 'receipt' || (x.kind === 'sub_invoice' && x.si.payee === 'supplier')); };
  const asExp = function(x){ const r = x.si.read || {}; return { id: 'rec:' + s(x.id), vendor: s(r.vendor) || s(x.fromName), amt: x.ret ? -r.total : r.total, date: s(r.invoiceDate) || s(x.at).slice(0, 10), invNum: s(r.invoiceNumber), files: x.files, mailId: s(x.id), enteredAt: s(x.at), isReturn: !!x.ret }; };
  const booked = function(x){ return exps.some(function(e){ return e && (s(e.mailId) === s(x.id) || s(e.id) === 'EXPM-' + s(x.id).replace(/^MM-/, '')); }); };
  const marks = {}, seen = [];
  list.slice().sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : s(a.at) > s(b.at) ? 1 : 0; }).forEach(function(x){
    if (!money0(x)) return;
    const d = done[x.id] || {};
    if (d.skip) return;
    const open = x.si.route !== 'dup' && !d.done && !booked(x);
    if (open) {
      const hit = SB.find(asExp(x), exps.filter(function(e){ return e && s(e.mailId) !== s(x.id); }).concat(seen));
      if (hit.sure) { const rid = /^rec:/.test(hit.sure.id) ? hit.sure.id.slice(4) : ''; marks[x.id] = rid ? { mailId: rid, why: 'the same purchase came in already (' + hit.sure.why + ')', same: true } : { expId: hit.sure.id, why: 'the same purchase is already in Expenses (' + hit.sure.why + ')', same: true }; return; }
    }
    if (x.si.route !== 'dup') seen.push(asExp(x));
  });
  const ids = Object.keys(marks);
  if (!ids.length || !deps.kvListUpdate) return { checked: list.length, marked: [] };
  const at = new Date(deps.now || Date.now()).toISOString();
  await deps.kvListUpdate(KEY, function(l){
    let ch = false;
    l.forEach(function(x){ const m = x && marks[x.id]; if (!m || !x.si || x.si.route === 'dup') return; x.si.routeWas = x.si.route; x.si.route = 'dup'; x.si.dup = m; x.si.why = m.why; x.si.sameAt = at; ch = true; });
    return ch ? { list: l, check: function(l2){ return ids.every(function(id){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !z || (z.si && z.si.route === 'dup'); }); } } : null;
  });
  return { checked: list.length, marked: ids };
}
/* ════ patch GCINVFIX (owner 12/4: Accounting → Needs a match listed "Sub invoice: GrayCo Construction Services · e-mailed — it does
   not say GrayCo owes it"): GrayCo's OWN customer invoices that a PM made and e-mailed to invoices@ from his @grayco-cs.com address,
   kept BEFORE patch PMINV was live — their stored read (si) is still a sub invoice (payee sub, route review, no pmSent key).
   Nothing is fetched from Resend / Gmail again (that would make duplicates): the stored record is looked at again with the
   PMINV rule — a GrayCo person sent it (not forwarding someone else's bill) and GrayCo is the vendor on the paper → kind
   client_invoice, payee client, pmSent, and the same job match (subinv.pmJob: the customer / job name on the paper, close spellings,
   the sender's own jobs first; then the subject / file name). A certain job → route book (the CRM files it as a client invoice on
   that job, exactly as a new PM invoice); not certain → route match (Needs a match, as "GrayCo invoice to a customer"); an invoice #
   the CRM already has → route dup. Only records not done (not filed, not set aside) and only once (pmSent is then set).
   The office's / an admin's GET ?moneymail=1 (what Needs a match already reads) runs it; no timer. ════ */
function pmStaff(e){ return OURS_RE.test(low(e)); }
function pmOld(rec, done){
  const si = rec && rec.si;
  return !!(si && typeof si === 'object' && !Object.prototype.hasOwnProperty.call(si, 'pmSent') && rec.kind === 'sub_invoice' && !(done && done[rec.id] && done[rec.id].done));
}
/* the stored record is a GrayCo person's own GrayCo invoice (the PMINV rule on what was kept) */
function pmOwn(rec){
  const si = (rec && rec.si) || {}, read = si.read || {}, sub = si.sub || {};
  const fwBy = low(rec.forwardedBy || si.forwardedBy), sender = low(si.fromEmail || rec.from);
  if (!pmStaff(sender) || (fwBy && !pmStaff(fwBy))) return false;
  return /gray\s*co\b/i.test(s(read.vendor)) && !(num(sub.conf) >= 80 && s(sub.name) && !/gray\s*co/i.test(s(sub.name)));
}
function pmFix(rec, data){
  const si = rec.si, read = si.read || {}, A = function(v){ return Array.isArray(v) ? v : []; };
  const who = { email: low(si.fromEmail || rec.from), name: s(si.fromName || rec.fromName) };
  const projects = A(data.projects), dead = {};
  A(data.gc_deleted_projects).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const live = function(pid){ const p = projects.find(function(x){ return x && s(x.id) === s(pid); }); return !!p && !dead[s(pid)] && p.deleted !== true ? p : null; };
  /* a job the first read was certain of by its PO / address / name (never "the sub's only open job": GrayCo is no sub) */
  let job = si.certain && si.job && s(si.jobBy) && si.jobBy !== 'sub' && live(si.job.pid) ? si.job : null, by = job ? s(si.jobBy) : '';
  if (!job) {
    job = SI().pmJob(data, read, who, '');
    if (!job) {   /* the paper named no customer the CRM knows: the subject and the file's name ("Gryaco building 29-12.docx") */
      const names = [s(si.subject || rec.subject)].concat(A(rec.files).map(function(f){ return s(f && f.name).replace(/\.[a-z0-9]{1,5}$/i, ''); })).join(' ');
      job = SI().pmJob(data, { customer: names, jobAddress: '' }, who, '');
    }
    if (job && !live(job.pid)) job = null;
    by = job ? 'pm' : '';
  }
  if (job && live(job.pid) && require('./acctjob.js').isAcct(live(job.pid))) {   /* patch ACCTJOB: an account job — the work order the paper names, else the account */
    const AJ = require('./acctjob.js'), lt = A(read.lines).map(function(l){ return s(l && (l.desc || l.description)); }).join(' ');
    job = Object.assign({}, job, { acct: true, wo: AJ.woFor(live(job.pid), [s(read.customer), s(read.jobAddress), s(read.memo), lt, s(si.subject || rec.subject)].concat(A(rec.files).map(function(f){ return s(f && f.name); })).join(' ')) || null });
  }
  const top = job ? [job].concat(A(si.top).filter(function(x){ return x && s(x.pid) !== s(job.pid); })).slice(0, 3) : A(si.top);
  const dup = read.total > 0 ? SI().clientDup(read, A(data.invs).concat(A(data.invoices))) : null;
  let route = 'book', why = '';
  if (dup) { route = 'dup'; why = dup.why; }
  else if (!(num(read.total) > 0)) { route = 'match'; why = 'GrayCo\'s own invoice to a customer — the amount could not be read'; }
  else if (!job) { route = 'match'; why = 'GrayCo\'s own invoice to a customer (sent by a GrayCo person) — pick its job' + (si.job && si.job.name ? ' (best guess: ' + s(si.job.name) + ')' : ''); }
  rec.kind = 'client_invoice';
  rec.si = Object.assign({}, si, { kind: 'client_invoice', payee: 'client', pmSent: who.email, route: route, why: why, job: job || si.job || null, top: top, certain: !!job, jobBy: by, dup: dup,
    pmFix: { at: new Date().toISOString(), was: { kind: 'sub_invoice', payee: s(si.payee), route: s(si.route) } } });
  return rec;
}
/* list + done as stored; deps = { crmData(), kvListUpdate(key, fn) } → { list (as it now is), fixed: [ids] }. Never adds or removes a record. */
async function pmRecheck(list, done, deps){
  list = Array.isArray(list) ? list : []; done = done && typeof done === 'object' ? done : {};
  const want = list.filter(function(x){ return pmOld(x, done) && pmOwn(x); }).map(function(x){ return s(x.id); });
  if (!want.length || !deps || !deps.crmData) return { list: list, fixed: [] };
  let data = {}; try { data = (await deps.crmData()) || {}; } catch (e) { return { list: list, fixed: [] }; }
  /* already filed in the CRM by hand (an invoice that names this e-mail) → left as it is */
  const filed = {}; (Array.isArray(data.invs) ? data.invs : []).concat(Array.isArray(data.invoices) ? data.invoices : []).forEach(function(i){ if (i && i.mailId) filed[s(i.mailId)] = 1; });
  const ids = want.filter(function(id){ return !filed[id]; });
  if (!ids.length) return { list: list, fixed: [] };
  const fix = function(l){ const out = []; l.forEach(function(x){ if (x && ids.indexOf(s(x.id)) >= 0 && pmOld(x, done) && pmOwn(x)) { pmFix(x, data); out.push(s(x.id)); } }); return out; };
  let fixed = [], view = null;
  if (deps.kvListUpdate) {
    try {
      const w = await deps.kvListUpdate(KEY, function(l){ fixed = fix(l); view = l; return fixed.length ? { list: l, check: function(l2){ return fixed.every(function(id){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !!z && z.si && z.si.pmSent; }); } } : null; });
      if (w && w.ok && view) return { list: w.unchanged ? (w.list || list) : view, fixed: w.unchanged ? [] : fixed };
    } catch (e) {}
  }
  /* not saved (busy): the answer still shows them right; the next read saves them */
  const copy = JSON.parse(JSON.stringify(list)); fixed = fix(copy);
  return { list: copy, fixed: fixed, unsaved: true };
}
/* patch PAYOVER: "Change type: Sub invoice ↔ Supplier invoice" (an Admin / the office on the 🧾 card or 📥 Needs a job) — the stored record's
   payee changes (sub → patch SUBINV's sub invoice; supplier → patch MONEY's materials bill); what it was and who changed it are kept */
function setType(list, id, payee, who){
  if (!/^(sub|supplier)$/.test(String(payee || ''))) return { ok: false, error: 'Type is sub or supplier.' };
  const l = Array.isArray(list) ? list : [];
  const x = l.find(function(r){ return r && r.id === id; });
  if (!x || !x.si || typeof x.si !== 'object') return { ok: false, error: 'No such e-mailed invoice.' };
  if (x.si.payee === payee) return { ok: true, same: true, list: l };
  const at = new Date().toISOString();
  x.si.typeLog = (Array.isArray(x.si.typeLog) ? x.si.typeLog : []).concat([{ from: x.si.payee || 'sub', to: payee, by: String(who || ''), at: at }]).slice(-20);
  x.si.payee = payee; x.si.typeBy = String(who || ''); x.si.typeAt = at;
  return { ok: true, list: l, rec: x };
}
module.exports = { setType, fromEmail, papersOf, seenMail, kindOf, mailId, midKey, cameToOf, sameInvoice, noteCame, receiptAddrs, invoiceAddrs, kindFromWords, fromDrop, dropId, dropRead, nameMatch, sameFile, KEY, DONE_KEY: 'gc_mail_money_done',
  pmOld, pmOwn, pmFix, pmRecheck, receiptFill, placedBy, bankFill, stmtNotice, dropStatement, sameSweep };   /* patch GCINVFIX */
