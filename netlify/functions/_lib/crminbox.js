/* ============================================================================
   GrayCo — crm@grayco-cs.com: SEND ANYTHING INTO THE CRM (patch CRMINBOX).   netlify/functions/_lib/crminbox.js

   Owner: "Make a crm@grayco-cs.com for us to send anything we want into the CRM to catch it wherever it may be needed, whether
   it's invoices, messages, opportunities, resumes etc. If we forward to that email it should go into CRM for review by admin
   and office."

   crm@grayco-cs.com is a Google Group whose member crm@in.grayco-cs.com is on the same Resend receiving domain and webhook as
   leads@ / bids@ / invoices@ … (bid-inbox.js). Mail delivered to crm@in comes here (take) and NOTHING is filed by itself:
     1. the forward is unwrapped the way SUBINV does (subbids.unforward / subinv.forwarded): who forwarded it, the original
        sender, the original subject; the attachments are kept in crm-files (SHA-256 names);
     2. it is sorted with the CRM's own detectors — never a new parser where one exists:
          invoice / bill   invmail.detect (the invoice detector of invoices@ / the owners' mail)
          receipt          invmail.detect (its receipt verdict)
          lead / bid       subbids.isBidInvite (the bid inbox), a website-form e-mail (website-intake fieldsOf)
          claim            claim-lead.looksNew, claim-inbox.matchClaim, x12.ruleClaimFacts
          supplier order   fa-orders.looksLikeOrder
          estimate         a takeoff / estimate file from a GrayCo person (estimates@ takes those)
          résumé           resumemail.judge
          message          a known customer / sub / job by e-mail, phone, PO or the job-site address (comms.match, subinv.matchSub /
                           matchJob, the customer list)
          other            none of these
     3. it waits in ONE review queue, gc_kv "gc_crm_inbox" (the lead inbox's private table): ✅ Approvals → "📥 Sent to CRM (crm@)",
        admins and the office only (by role). One tap files it through the SAME intake as the specific address (act):
          invoice → money-mail.fromEmail sub_invoice (invoices@)   receipt → money-mail.fromEmail receipt (receipts@)
          lead    → website-intake.fromEmail / the bid path (leads@)   claim → claim-inbox.fromMail (claims@)
          order   → fa-orders.fromEmail (orders@)   estimate → the estimates@ store   résumé → resumemail.fromMail (Hiring)
        or "Attach to job…" (the job's e-mail history; the page adds its files to the job's documents) or "Archive (not needed)".
        Archived / filed cards are kept — never purged.
   Never twice: the same Message-ID or the same attachment (SHA-256) makes one card; an e-mail also sent to one of the CRM's own
   addresses (invoices@, leads@ …), or already kept by invoices@ / receipts@, is noted and not asked about again.
   Nothing here sends a text or an e-mail; the count shows on the ✅ Approvals badge in the CRM.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_crm_inbox', TEXT_MAX = 20000, PREVIEW = 400, OLD_TEXT = 1500, SOFT_MAX = 1500;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function nowIso(){ return new Date().toISOString(); }
function sha(v){ return crypto.createHash('sha256').update(String(v)).digest('hex'); }
function L(){ return require('../bid-inbox.js')._lib; }
function T(){ return require('../bid-inbox.js')._test; }
function core(){ return require('../portal.js')._core; }
function SI(){ return require('./subinv.js'); }
function SB(){ return require('./subbids.js'); }
function IM(){ return require('./invmail.js'); }
function MM(){ return require('./money-mail.js'); }
function RM(){ return require('./resumemail.js'); }
function CM(){ return require('./comms.js'); }
const STAFF = /@([a-z0-9-]+\.)*grayco-cs\.com$/i;
function staff(e){ return STAFF.test(s(e)); }
function digits10(p){ const d = s(p).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }

/* ── the address ── */
function addrs(){ return (env('CRM_INBOX_TO') || 'crm@in.grayco-cs.com,crm@grayco-cs.com').split(',').map(low).filter(Boolean); }
function emailOf(x){ x = low(x && typeof x === 'object' ? (x.email || x.address) : x); const m = /<([^>]+)>/.exec(x); return m ? m[1] : x; }
/* THIS delivery is crm@'s: Resend's envelope recipient (the webhook's to / cc) is the crm@ address — or, with no envelope that names
   one of our inboxes, the crm@ group's own List-Id */
function forCrm(data, headers){
  const d = data || {}, want = addrs();
  const env0 = [].concat(d.to || [], d.cc || []).map(emailOf).filter(Boolean);
  if (env0.some(e => want.indexOf(e) >= 0)) return true;
  if (env0.some(e => /@in\.grayco-cs\.com$/.test(e))) return false;
  const lid = low((headers || {})['list-id']);
  return !!lid && want.some(w => { const p = w.split('@'); return p.length === 2 && lid.indexOf(p[0] + '.' + p[1]) >= 0; });
}
/* the CRM's own intake addresses: an e-mail also sent to one of them is filed there (that delivery) — the crm@ card is a copy */
const INTAKES = /^(invoices|receipts|leads|bids|claims|orders|estimates|bills)@(in\.)?grayco-cs\.com$/i;
function alsoTo(recipients){ return Array.from(new Set(arr(recipients).map(emailOf).filter(e => INTAKES.test(e)).map(e => e.replace('@in.', '@')))); }

/* ── the categories ── */
const CATS = {
  invoice: { l: 'Invoice / bill', i: '🧾', to: 'invoices@ intake (▥ Invoices, ✅ Approvals)' },
  receipt: { l: 'Receipt', i: '🧾', to: 'receipts@ intake (📧 Receipts e-mailed in)' },
  lead: { l: 'Lead / opportunity', i: '🌐', to: 'leads@ intake (Leads → 📥 Lead Inbox)' },
  claim: { l: 'Insurance / claim', i: '🛡', to: 'claims@ intake (the claim, or an insurance lead)' },
  order: { l: 'Supplier order', i: '📦', to: 'orders@ intake (the job\'s deliveries)' },
  estimate: { l: 'Estimate / takeoff', i: '📐', to: 'estimates@ intake (stored for the office to build the estimate)' },
  resume: { l: 'Résumé / applicant', i: '📄', to: 'Admin → Hiring (stage Applied)' },
  message: { l: 'Customer / sub message', i: '💬', to: 'the job\'s e-mail history' },
  other: { l: 'Other', i: '📎', to: '' }
};
const ORDER = ['invoice', 'receipt', 'lead', 'claim', 'order', 'estimate', 'resume', 'message', 'other'];

/* the e-mail the person looked at: the forward unwrapped (who forwarded it, the original sender and subject) */
function unwrap(mail){
  const u = SB().unforward(mail) || mail;
  const fw = SI().forwarded(mail);
  const by = u.fwdBy ? { email: low(u.fwdBy.email), name: s(u.fwdBy.name) } : fw ? { email: low(fw.by), name: s(fw.byName) } : null;
  const from = u.fwdBy ? { email: low(u.from && u.from.email), name: s(u.from && u.from.name) } : fw && fw.email ? { email: low(fw.email), name: s(fw.name) } : { email: low(mail.from && mail.from.email), name: s(mail.from && mail.from.name) };
  const subject = u.fwdBy ? s(u.subject) : fw ? s(fw.subject) : s(mail.subject);
  const text = u.fwdBy ? s(u.text) : s(mail.text);
  return { by, from, subject, text, mail: Object.assign({}, mail, { from: Object.assign({ domain: from.email.split('@')[1] || '' }, from), subject, text }) };
}
/* a signature logo / tracking pixel is not an attachment anyone sent */
function realFile(f){ if (!f || !f.buf) return false; if (/^image\//i.test(s(f.type)) && (f.size || f.buf.length) < 20 * 1024 && /^(image|logo|outlook|signature|icon|~wrd)/i.test(s(f.name))) return false; return true; }

/* ── who / which job: by e-mail, phone, PO or the job-site address ── */
function matchOf(u, data){
  const out = { job: null, customer: null, sub: null };
  const projects = arr(data.projects), from = low(u.from.email), hay = s(u.subject) + '\n' + s(u.text).slice(0, 8000);
  const phones = Array.from(new Set((hay.match(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g) || []).map(digits10).filter(Boolean)));
  try {
    const I = CM().buildIndex(data), hit = CM().match(I, { subject: u.subject, from: u.from, to: [], cc: [] });
    if (hit && I.byId[hit.pid]) { const p = I.byId[hit.pid]; out.job = { pid: s(p.id), name: s(p.name), how: hit.how === 'PO' ? 'its PO' : 'the sender\'s e-mail' }; }
  } catch (e) {}
  if (!out.job) {
    try {
      const a = SI().findAddress(u.text, u.subject), po = CM().poOf(u.subject);
      if (a || po) { const m = SI().matchJob(projects, { jobAddress: a, po: po, customer: '', hay: hay.slice(0, 3000), zip: '' }, data.gc_deleted_projects); if (m.best && m.best.conf >= 70) out.job = { pid: m.best.pid, name: m.best.name, how: a ? 'the address ' + a : 'its PO' }; }
    } catch (e) {}
  }
  const emOf = c => [c.email, c.email2, c.billingEmail, c.contactEmail].map(low).filter(Boolean);
  const phOf = c => [c.phone, c.phone2, c.mobile, c.cell].map(digits10).filter(Boolean);
  const cs = arr(data.customers).filter(c => c && !c.deleted);
  let c = from && !staff(from) ? cs.find(x => emOf(x).indexOf(from) >= 0) : null, how = c ? 'their e-mail' : '';
  if (!c && phones.length) { c = cs.find(x => phOf(x).some(p => phones.indexOf(p) >= 0)); if (c) how = 'their phone'; }
  if (!c && from && !staff(from)) { const p = projects.find(x => x && !x.deleted && [x.clientEmail, x.email, x.customerEmail].map(low).indexOf(from) >= 0); if (p) { out.customer = { id: '', name: s(p.client || p.customer || p.clientName), how: 'their e-mail on the job' }; if (!out.job) out.job = { pid: s(p.id), name: s(p.name), how: 'the customer\'s e-mail' }; } }
  if (c) out.customer = { id: s(c.id), name: s(c.name || c.company), how };
  if (out.customer && !out.job && out.customer.id) {
    const p = projects.filter(x => x && !x.deleted && (s(x.customerId) === out.customer.id || s(x.clientId) === out.customer.id || (out.customer.name && low(x.client || x.customer) === low(out.customer.name)))).sort((a, b) => s(b.updatedAt || b.createdAt).localeCompare(s(a.updatedAt || a.createdAt)))[0];
    if (p) out.job = { pid: s(p.id), name: s(p.name), how: 'the customer\'s job' };
  }
  try {
    const payees = arr(data.subs).concat(arr(data.vendors), SI().supplierRows(data.ccw_suppliers));
    let m = from && !staff(from) ? SI().matchSub(payees, { email: from, name: u.from.name, vendor: '', hay: '' }) : null;
    if (!(m && m.conf >= 92) && phones.length) { const x = payees.find(y => y && !y.deleted && phOf(y).some(p => phones.indexOf(p) >= 0)); if (x) m = { id: s(x.id), name: s(x.company || x.name), conf: 90, why: 'their phone' }; }
    if (m && m.conf >= 90) out.sub = { id: m.id, name: m.name, how: m.why };
  } catch (e) {}
  return out;
}

/* ── the suggestion: the existing detectors, strongest first ── */
const LEADWORDS = /\b(estimate|quote|inspection|inspect|repair|leak(ing|s)?|replace(ment)?|new roof|remodel|renovat\w*|storm damage|hail|water damage|need (a|someone|help)|interested in|looking for (a )?contractor|price for|how much)\b/i;
const INSWORDS = /\b(insur\w*|adjust(er|ing)|carrier|claim\s*(#|no\.?|number)|policy(holder)?\s*(#|no\.?|number)?|tpa|fnol|xactimate|date of loss)\b/i;
const ESTWORDS = /\b(take-?offs?|estimates?|quantities|bid sheet|pricing sheet)\b/i;
function classify(mail, u, data, extra){
  extra = extra || {};
  const why = {}, hit = {};
  const docs = arr(mail.files).filter(realFile);
  let im = { verdict: 'ignore' }; try { im = IM().detect(mail, { data: data, senders: extra.senders || {}, threads: {} }); } catch (e) {}
  let rj = { verdict: 'no' }; try { rj = RM().judge(mail, { positions: RM().POSITIONS_BASE }); } catch (e) {}
  let bid = { bid: false }; try { bid = SB().isBidInvite(u.mail, L().boardOf); } catch (e) {}
  let order = false; try { order = require('./fa-orders.js').looksLikeOrder(u.mail); } catch (e) {}
  let claimNew = { yes: false }, claimHit = null, facts = {};
  try { claimNew = require('./claim-lead.js').looksNew(u.mail, {}); } catch (e) {}
  try { const m = require('../claim-inbox.js')._test.matchClaim(u.mail, data.gc_claims, data.projects); if (m && m.claimId && m.conf >= 0.6) claimHit = m; } catch (e) {}
  try { facts = require('./x12.js').ruleClaimFacts(u.subject, u.text) || {}; } catch (e) {}
  let form = 0; try { form = require('../website-intake.js')._test.fieldsOf(u.text).n || 0; } catch (e) {}
  const match = extra.match || matchOf(u, data);
  const words = s(u.subject) + '\n' + s(u.text).slice(0, 4000);
  if (rj.verdict === 'sure') { hit.resume = 3; why.resume = rj.why; } else if (rj.verdict === 'maybe') { hit.resume = 1; why.resume = rj.why; }
  if (im.verdict === 'receipt') { hit.receipt = 3; why.receipt = im.why; }
  if (im.verdict === 'invoice') { hit.invoice = 3; why.invoice = im.why; } else if (im.verdict === 'maybe') { hit.invoice = 1; why.invoice = im.why; }
  /* claims@ and orders@ only ever get insurance / supplier mail; crm@ gets anything — so their detectors count fully only with that context */
  const insurance = INSWORDS.test(words);
  let supplier = false; try { supplier = require('./fa-core.js').SUPPLIERS.some(x => x[0].test(u.from.email)); } catch (e) {}
  if (order) { hit.order = supplier || (match.sub && !match.customer) ? 3 : 1; why.order = 'reads like a supplier\'s order confirmation' + (supplier || match.sub ? '' : ' (sender not on the supplier list)'); }
  if (claimHit || (insurance && (claimNew.yes || facts.claim_number))) { hit.claim = 3; why.claim = claimHit ? 'matches a claim (' + s(claimHit.why || claimHit.claimId).slice(0, 80) + ')' : claimNew.yes ? claimNew.why : 'an insurance e-mail with claim # ' + facts.claim_number; }
  if (bid.bid) { hit.lead = 3; why.lead = 'a bid invitation — ' + s(bid.why); }
  const docFile = docs.some(f => /\.(pdf|xlsx?|csv|docx?)$/i.test(s(f.name)));
  if (docFile && (staff(u.from.email) || docs.some(f => /take-?off/i.test(s(f.name)))) && (ESTWORDS.test(u.subject) || docs.some(f => ESTWORDS.test(s(f.name))))) { hit.estimate = 2; why.estimate = 'a takeoff / estimate file from ' + (staff(u.from.email) ? 'a GrayCo person' : 'the sender'); }
  if (!hit.lead && form >= 2) { hit.lead = 2; why.lead = 'a website / lead form'; }
  if (match.job || match.customer || match.sub) { hit.message = 2; why.message = 'from ' + (match.customer ? 'customer ' + match.customer.name : match.sub ? 'sub / supplier ' + match.sub.name : 'someone on job ' + match.job.name); }
  if (!hit.lead && !staff(u.from.email) && !match.job && !match.customer && !match.sub && LEADWORDS.test(words)) { hit.lead = 1; why.lead = 'asks about work (estimate / repair / quote)'; }
  /* the pick: a sure detector first (order of the list), then the weaker ones */
  const pri = ['resume', 'receipt', 'invoice', 'order', 'claim', 'lead', 'estimate', 'message'];
  let cat = '';
  for (const lv of [3, 2, 1]) { cat = pri.find(k => (hit[k] || 0) === lv) || ''; if (cat) break; }
  if (!cat) { cat = 'other'; why.other = 'none of the CRM\'s detectors recognised it'; }
  const alt = pri.filter(k => k !== cat && hit[k]);
  return { cat, why: s(why[cat]).slice(0, 200), alt, bid: !!bid.bid, match };
}

/* ── the store (the lead inbox's private table, through bid-inbox — service key only) ── */
function store(o){ if (o && o.kv) return o.kv; return { get: k => L().kvGet(k), cas: (k, f) => L().kvCas(k, f) }; }
async function list(o){ return arr(await store(o).get(KEY)); }
/* never purged: past SOFT_MAX the oldest DONE cards keep their facts but lose the long body */
function compact(l){ if (l.length <= SOFT_MAX) return l; let n = l.length - SOFT_MAX; l.forEach(x => { if (n > 0 && x && x.status !== 'open' && s(x.raw && x.raw.text).length > OLD_TEXT) { x.raw.text = s(x.raw.text).slice(0, OLD_TEXT); n--; } }); return l; }
function idOf(mail){ const mid = MM().midKey(mail.messageId); return 'CRM-' + sha(mid || s(mail.id) || (low(mail.from && mail.from.email) + '|' + s(mail.subject) + '|' + s(mail.date))).slice(0, 16); }

/* one e-mail delivered to crm@ → a card (o = { storeFile, recipients, eid, kv?, crmData?, moneyRead? }) */
async function take(mail, o){
  o = o || {};
  const id = idOf(mail), mid = MM().midKey(mail.messageId), at = nowIso();
  const u = unwrap(mail);
  const files = [];
  for (const f of arr(mail.files).filter(realFile).slice(0, 12)) {
    const type = SI().typeFor(f.name, f.type);
    const st = await o.storeFile(f.buf, type, f.name);
    if (!st || !st.stored) throw new Error('could not keep ' + s(f.name) + ' (' + (s(st && st.why) || 'storage') + ')');
    files.push({ name: s(f.name).slice(0, 160), type: type, size: f.size || f.buf.length, ref: st.ref, sha: st.hash || SI().fileHash(f.buf) });
  }
  const SM = require('./mailsame.js');
  /* the same e-mail (Message-ID) or the same attachment already has a card → noted there, no second card */
  const cur = await list(o);
  const same = cur.find(x => x && (x.id === id || (mid && x.mid === mid))) || cur.find(x => x && SM.same(mail, Object.assign({}, x, { sender: x.raw && x.raw.from, subject: x.raw ? x.raw.subject : x.subject, text: x.raw && x.raw.text })));   /* never one file in common: a signature logo is in every e-mail (_lib/mailsame.js) */
  if (same) {
    /* this very e-mail again (the server stopped half-way): its Approvals card may still be missing */
    if (same.id === id && same.status === 'open') { let d = {}; try { d = (o.crmData ? await o.crmData() : await core().kvRead(['projects', 'customers', 'subs', 'vendors', 'ccw_suppliers', 'gc_claims', 'gc_deleted_projects'])) || {}; } catch (e) { d = {}; }
      const r = await (o.ensureCards ? o.ensureCards([same], d) : require('./crmappr.js').ensure([same], d)).catch(() => null); if (!r || r.ok === false) throw new Error('its Approvals card could not be checked'); }
    await store(o).cas(KEY, v => { const l = arr(v), x = l.find(y => y && y.id === same.id); if (!x) return undefined; x.again = (x.again || 0) + 1; x.againAt = at; return l; });
    return { ok: true, already: true, id: same.id, sameFile: same.id !== id && !(mid && same.mid === mid) };
  }
  /* also sent to one of the CRM's own addresses, or already kept by invoices@ / receipts@ → that intake has it */
  const also = alsoTo(o.recipients);
  let kept = null, dbl = null;
  try {
    const mm = o.moneyRead ? await o.moneyRead() : await core().kvListRead(MM().KEY);
    const ml = arr(mm && mm.list), mmId = MM().mailId(mail);
    kept = ml.find(x => x && (s(x.id) === mmId || SM.same(mail, x))) || null; dbl = kept ? null : SM.paperIn(mail, ml);
  } catch (e) { kept = null; }
  let data = {}; try { data = (o.crmData ? await o.crmData() : await core().kvRead(['projects', 'customers', 'subs', 'vendors', 'ccw_suppliers', 'gc_claims', 'gc_deleted_projects'])) || {}; } catch (e) { data = {}; }
  const c = classify(mail, u, data, {});
  const H = mail.headers || {};
  const rec = { id, at, eid: s(o.eid || mail.id), mid, status: 'open',
    by: u.by, from: u.from, subject: u.subject.slice(0, 240), sent: s(mail.date).slice(0, 40), preview: s(u.text).replace(/\s+/g, ' ').slice(0, PREVIEW),
    files, skipped: arr(mail.skipped).slice(0, 10).map(x => ({ name: s(x.name).slice(0, 120), why: s(x.why).slice(0, 80) })),
    sug: { cat: c.cat, why: c.why, alt: c.alt, bid: c.bid }, match: c.match,
    raw: { from: { email: low(mail.from && mail.from.email), name: s(mail.from && mail.from.name) }, to: arr(mail.to).map(x => ({ email: low(x.email), name: s(x.name) })).slice(0, 12),
      cc: arr(mail.cc).map(x => ({ email: low(x.email), name: s(x.name) })).slice(0, 12), subject: s(mail.subject).slice(0, 300), text: s(mail.text).slice(0, TEXT_MAX),
      headers: { 'reply-to': s(H['reply-to']).slice(0, 300), 'in-reply-to': s(H['in-reply-to']).slice(0, 300), references: s(H.references).slice(0, 1000) } } };
  rec.sg = SM.sig(mail); { const pb = dbl || SM.paperIn(mail, cur); if (pb) { rec.dbl = { of: s(pb.row.id), why: SM.doubleOf(pb.row) + ' (it has the paper ' + pb.name.slice(0, 60) + ' too)' }; rec.sug.why = rec.dbl.why + (rec.sug.why ? ' · ' + rec.sug.why : ''); } }
  if (also.length) { rec.status = 'dup'; rec.dupOf = { where: also.join(', '), why: 'also sent to ' + also.join(', ') + ' — filed there' }; }
  else if (kept) { rec.status = 'dup'; rec.dupOf = { where: kept.kind === 'receipt' ? 'receipts@' : 'invoices@', id: s(kept.id), why: 'already in the CRM (' + (kept.kind === 'receipt' ? 'receipts' : 'invoices') + ')' }; }
  let added = false;
  await store(o).cas(KEY, v => { const l = arr(v); if (l.some(y => y && y.id === id)) return undefined; added = true; return compact(l.concat([rec])); });
  /* patch CRMATAPPR: the e-mail is an ✅ Approvals card now (the normal card path) — no separate crm@ panel */
  let carded = false;
  if (added && rec.status === 'open') { try { const r = await (o.addCard ? o.addCard(rec, data) : require('./crmappr.js').card(rec, data)); carded = !!(r && r.ok); } catch (e) { carded = false; } }
  return { ok: true, id, cat: c.cat, status: rec.status, added, carded, files: files.length, dupOf: rec.dupOf || null };
}

/* ── what the page shows (no raw body) ── */
function view(x){
  return { id: x.id, at: x.at, sent: x.sent, status: x.status, by: x.by || null, from: x.from || {}, subject: x.subject, preview: x.preview,
    files: arr(x.files).map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref })), skipped: arr(x.skipped),
    sug: x.sug || { cat: 'other' }, match: x.match || {}, again: x.again || 0, filed: x.filed || null, archived: x.archived || null, dupOf: x.dupOf || null,
    guess: x.status === 'open' ? guessOf(x) : undefined };   /* patch CRMATAPPR: "Looks like: … → …" */
}
let GUESS_DATA = null;
function guessOf(x){ try { return require('./crmappr.js').guess(x, GUESS_DATA || {}); } catch (e) { return null; } }
function openOf(l){ return arr(l).filter(x => x && x.status === 'open'); }
async function summary(o){
  o = o || {};
  const l = await list(o), open = openOf(l);
  /* patch CRMATAPPR: the subs list for the guess, and old waiting e-mails get their ✅ Approvals card (a card only) */
  GUESS_DATA = null;
  if (open.length) {
    try { GUESS_DATA = (o.crmData ? await o.crmData() : await core().kvRead(['subs'])) || {}; } catch (e) { GUESS_DATA = {}; }
    if (o.ensure !== false) { try { await (o.ensureCards ? o.ensureCards(open, GUESS_DATA) : require('./crmappr.js').ensure(open, GUESS_DATA)); } catch (e) {} }
  }
  const done = arr(l).filter(x => x && (x.status === 'filed' || x.status === 'archived')).sort((a, b) => s((b.filed || b.archived || {}).at).localeCompare(s((a.filed || a.archived || {}).at))).slice(0, 10);
  return { open: open.length, items: open.slice().sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 80).map(view), done: done.map(view), cats: Object.keys(CATS).map(k => ({ k, l: CATS[k].l, i: CATS[k].i, to: CATS[k].to })), at: nowIso() };
}

/* the stored card back as the e-mail the intakes read (the files from crm-files) */
async function mailOf(rec, o){
  const files = [];
  for (const f of arr(rec.files)) { const buf = o && o.loadRef ? await o.loadRef(f.ref) : await IM().loadRef(f.ref); if (buf && buf.length) files.push({ name: f.name, type: f.type, size: buf.length, buf }); }
  if (arr(rec.files).length && files.length < arr(rec.files).length) throw new Error('an attached file could not be read from storage — try again');
  const r = rec.raw || {};
  return { id: s(rec.eid) || rec.id, messageId: s(rec.mid), from: r.from || rec.from, to: arr(r.to), cc: arr(r.cc), subject: s(r.subject), text: s(r.text), html: '', date: s(rec.sent) || rec.at,
    files, skipped: [], headers: Object.assign({}, r.headers || {}) };
}

/* one tap: file / attach / archive.   b = { op: 'file' | 'attach' | 'archive' | 'reopen', id, cat?, pid? } ; who = { email, name } */
async function act(b, who, o){
  o = o || {};
  const id = s(b && b.id), op = s(b && b.op);
  const rec = (await list(o)).find(x => x && x.id === id);
  if (!rec) return { ok: false, code: 404, error: 'That e-mail is not on the list any more.' };
  const by = s(who && (who.name || who.email)).slice(0, 120), t = nowIso();
  if (op === 'reopen') { if (rec.status !== 'archived') return { ok: false, code: 409, error: 'Only an archived card can be brought back.' }; await mark(rec.id, x => { x.status = 'open'; x.reopened = { at: t, by }; }, o); return { ok: true, status: 'open' }; }
  if (op === 'docsdone') { await mark(rec.id, x => { if (x.filed && x.filed.docs) { x.filed.docs.pending = false; x.filed.docs.at = t; x.filed.docs.by = by; } }, o); return { ok: true, status: rec.status }; }   /* patch CRMATAPPR: the page put the files on the job / sub */
  if (rec.status !== 'open') return { ok: true, already: true, status: rec.status, filed: rec.filed || null };
  if (op === 'archive') { await mark(rec.id, x => { x.status = 'archived'; x.archived = { at: t, by, why: s(b.why).slice(0, 200) || 'not needed' }; }, o); await cardDone(rec.id, 'rejected', 'archived: ' + (s(b.why).slice(0, 120) || 'not needed'), by, o); return { ok: true, status: 'archived' }; }
  if (op === 'move') return move(rec, b, who, o);   /* patch CRMATAPPR: Approve — file it there / Move to… */
  if (op === 'attach') {
    const pid = s(b.pid); if (!pid) return { ok: false, code: 400, error: 'Pick the job first.' };
    let data = {}; try { data = (o.crmData ? await o.crmData() : await core().kvRead(['projects'])) || {}; } catch (e) {}
    const p = arr(data.projects).find(x => x && s(x.id) === pid); if (!p) return { ok: false, code: 404, error: 'That job is not in the CRM.' };
    const r = await attachTo(rec, pid, who, o);
    await mark(rec.id, x => { x.status = 'filed'; x.filed = { cat: 'attach', at: t, by, pid, job: s(p.name), result: { added: !!r.added } }; }, o);
    await cardDone(rec.id, 'done', 'attached to ' + s(p.name), by, o);
    return { ok: true, status: 'filed', pid, job: s(p.name), files: arr(rec.files).map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref, sha: f.sha })) };
  }
  if (op !== 'file') return { ok: false, code: 400, error: 'Unknown action.' };
  const cat = s(b.cat) || s(rec.sug && rec.sug.cat);
  if (!CATS[cat] || cat === 'other') return { ok: false, code: 400, error: 'Pick what it is (or Attach to job… / Archive).' };
  if (cat === 'message') {
    const pid = s(b.pid) || s(rec.match && rec.match.job && rec.match.job.pid);
    if (!pid) return { ok: false, code: 400, error: 'No job matched — use Attach to job… and pick it.' };
    return act({ op: 'attach', id: rec.id, pid }, who, o);
  }
  const mail = await mailOf(rec, o);
  const res = await fileAs(cat, mail, rec, who, o);
  if (!res.ok) return res;
  await mark(rec.id, x => { x.status = 'filed'; x.filed = { cat, at: t, by, result: res.result }; }, o);
  await cardDone(rec.id, 'done', 'filed as ' + CATS[cat].l, by, o);
  return { ok: true, status: 'filed', cat, result: res.result };
}
/* ── patch CRMATAPPR: Approve — file it there / Move to… (b.to = { kind: 'cat', cat } | { kind: 'jobdoc', pid, folder } | { kind: 'subdoc', subId, subKind }) ── */
const FOLDER_OK = /^(Contracts|Change Orders|Sub Docs|Invoices|Receipts|Insurance Certs|Lien Waivers|Plans\/Drawings|Permits|Warranty Docs|Specs|Photos|Other)$/;
async function cardDone(id, status, why, by, o){ try { if (o && o.cardDone) return await o.cardDone(id, status, why, by); return await require('./crmappr.js').done(id, status, why, by); } catch (e) { return null; } }
async function move(rec, b, who, o){
  const to = (b && b.to) || {}, by = s(who && (who.name || who.email)).slice(0, 120), t = nowIso();
  const filesOut = () => arr(rec.files).map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref, sha: f.sha }));
  if (to.kind === 'cat') return act({ op: 'file', id: rec.id, cat: s(to.cat) }, who, o);
  let data = {}; try { data = (o.crmData ? await o.crmData() : await core().kvRead(['projects', 'subs'])) || {}; } catch (e) { data = {}; }
  if (to.kind === 'jobdoc') {
    const pid = s(to.pid); if (!pid) return { ok: false, code: 400, error: 'Pick the job first.' };
    const folder = FOLDER_OK.test(s(to.folder)) ? s(to.folder) : 'Other';
    const p = arr(data.projects).find(x => x && s(x.id) === pid); if (!p) return { ok: false, code: 404, error: 'That job is not in the CRM.' };
    const r = await attachTo(rec, pid, who, o);
    const docs = arr(rec.files).length ? { pending: true, pid, folder } : null;
    await mark(rec.id, x => { x.status = 'filed'; x.filed = { cat: 'jobdoc', at: t, by, pid, job: s(p.name), folder, docs, result: { added: !!(r && r.added) } }; }, o);
    await cardDone(rec.id, 'done', 'filed on ' + s(p.name) + ' → ' + folder, by, o);
    return { ok: true, status: 'filed', pid, job: s(p.name), folder, files: filesOut() };
  }
  if (to.kind === 'subdoc') {
    const sid = s(to.subId); if (!sid) return { ok: false, code: 400, error: 'Pick the sub first.' };
    const sb = arr(data.subs).find(x => x && s(x.id) === sid && !x.deleted); if (!sb) return { ok: false, code: 404, error: 'That sub is not in the CRM.' };
    const kind = /^(coi|wc|w9|license|agreement|insurance|other)$/.test(s(to.subKind)) ? s(to.subKind) : 'other', name = s(sb.company || sb.companyName || sb.name);
    await mark(rec.id, x => { x.status = 'filed'; x.filed = { cat: 'subdoc', at: t, by, subId: sid, sub: name, subKind: kind, docs: arr(rec.files).length ? { pending: true, subId: sid, subKind: kind } : null }; }, o);
    await cardDone(rec.id, 'done', 'filed on ' + name + '\'s documents', by, o);
    return { ok: true, status: 'filed', subId: sid, sub: name, subKind: kind, files: filesOut() };
  }
  return { ok: false, code: 400, error: 'Pick where it goes (a record type, a job folder or a sub).' };
}
async function mark(id, fn, o){ await store(o).cas(KEY, v => { const l = arr(v), x = l.find(y => y && y.id === id); if (!x) return undefined; fn(x); return l; }); }
/* the result in a few words (ids only — never the body) */
function brief(r){ r = r || {}; const o = {}; ['id', 'lead', 'action', 'kind', 'route', 'already', 'status', 'claimId', 'matched', 'jobId', 'app', 'name', 'position', 'inbox'].forEach(k => { if (r[k] != null && typeof r[k] !== 'object') o[k] = r[k]; }); if (Array.isArray(r.leads)) o.leads = r.leads.length; return o; }

/* the SAME intake as the specific address */
async function fileAs(cat, mail, rec, who, o){
  const storeFile = o.storeFile || L().storeFile;
  const moneyDeps = o.moneyDeps || (extra => require('./money-box.js').moneyDeps(storeFile, extra || {}));
  const u = unwrap(mail).mail;
  try {
    if (cat === 'invoice' || cat === 'receipt') {
      const r = await MM().fromEmail(mail, cat === 'receipt' ? 'receipt' : 'sub_invoice', moneyDeps({ via: 'crm@', cameTo: ['crm@grayco-cs.com'], quiet: true }));
      if (r && r.ignored) return { ok: false, code: 422, error: 'The ' + (cat === 'receipt' ? 'receipts@' : 'invoices@') + ' intake could not keep it: ' + r.ignored };
      return { ok: true, result: Object.assign({ to: cat === 'receipt' ? 'receipts@' : 'invoices@' }, brief(r)) };
    }
    if (cat === 'lead') {
      if (rec.sug && rec.sug.bid) { const r = await (o.bidPath || T().bidPath)(mail, { inline: true, quiet: true }); if (!r || r.status >= 300) return { ok: false, code: 502, error: 'The bid inbox could not take it: ' + s(r && r.body && r.body.error) }; return { ok: true, result: Object.assign({ to: 'leads@ (bid)' }, brief(r.body)) }; }
      const r = await (o.leadIntake || require('../website-intake.js').fromEmail)(mail, { quiet: true });
      if (r && r.ignored) return { ok: false, code: 422, error: 'The leads@ intake did not make a lead: ' + r.ignored };
      return { ok: true, result: Object.assign({ to: 'leads@' }, brief(r)) };
    }
    if (cat === 'claim') {
      const r = await (o.claimIntake || require('../claim-inbox.js').fromMail)(u, { quiet: true });
      if (!r || r.status >= 300) return { ok: false, code: 502, error: 'The claims@ intake could not keep it: ' + s(r && r.body && r.body.error) };
      return { ok: true, result: Object.assign({ to: 'claims@' }, brief(r.body)) };
    }
    if (cat === 'order') { const r = await (o.orderIntake || require('./fa-orders.js').fromEmail)(u); return { ok: true, result: Object.assign({ to: 'orders@' }, brief(r)) }; }
    if (cat === 'estimate') { const r = await (o.estimateIntake || T().estimateMail)(mail); return { ok: true, result: Object.assign({ to: 'estimates@' }, brief(r)) }; }
    if (cat === 'resume') { const r = await RM().fromMail(mail, { box: 'crm@grayco-cs.com', storeFile, by: who && who.email, apps: o.apps, candidates: o.candidates }); return { ok: true, result: Object.assign({ to: 'Hiring' }, brief(r)) }; }
  } catch (e) { return { ok: false, code: 503, error: 'Could not file it yet (' + s(e && e.message).slice(0, 140) + ') — try again.' }; }
  return { ok: false, code: 400, error: 'Unknown kind.' };
}
/* Attach to job…: the job's e-mail history (comms), with its files — the page puts the files on the job's documents */
async function attachTo(rec, pid, who, o){
  const C = o.comms || CM();
  const entry = { id: 'crm_' + rec.id, kind: 'email', dir: 'in', at: s(rec.sent) && !isNaN(Date.parse(rec.sent)) ? new Date(rec.sent).toISOString() : rec.at,
    from: { name: s(rec.from && rec.from.name).slice(0, 80), email: low(rec.from && rec.from.email) }, to: ['crm@grayco-cs.com'], cc: [],
    subject: s(rec.subject).slice(0, 250), text: C.stripQuoted ? C.stripQuoted(rec.raw && rec.raw.text || rec.preview) : s(rec.preview), files: arr(rec.files).map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref })),
    how: 'crm@ (attached by ' + s(who && (who.name || who.email)).slice(0, 60) + ')', seenBy: who && who.email ? [low(who.email)] : [], mid: s(rec.mid).slice(0, 200) };
  return C.add(pid, entry);
}

module.exports = { move, KEY, CATS, ORDER, addrs, forCrm, alsoTo, unwrap, realFile, matchOf, classify, take, list, summary, view, act, mailOf, fileAs, attachTo, idOf };
