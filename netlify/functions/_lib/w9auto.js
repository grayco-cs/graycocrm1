/* ============================================================================
   GrayCo — GRAYCO'S W-9, DATED TODAY, AND THE W-9 REQUESTS FROM COMPANIES.   netlify/functions/_lib/w9auto.js   (patch W9AUTO)

   Owner 12/3: "we should have automatic w9s created with current date for requests from companies" and "once i click create
   w9 on document it should …" — a GC, customer, property manager or vendor asks GrayCo for GrayCo's W-9: the CRM has it
   ready, signed and dated TODAY (America/Chicago), and the reply waits on ✅ Approvals. Never sent by itself.

   THE DATED COPY — dated({ withBuf }):
     the base is GrayCo's signed W-9 in 📁 Company documents → 🧾 Tax (slot "w9"; an older upload of kind w9 with no slot;
     else the very old admin "Upload signed W-9" copy in gc_company_docs.w9.stored). _lib/w9pdf.js puts today's date on it
     (only the date spot changes). Made once per Central day and base (the service-only store "gc_w9_dated_state"), kept in
     the private file storage (crm-files, sha256 name — never public), opened through a short-lived signed link.
     File name: GrayCo-W-9-<YYYY-MM-DD>.pdf. No signed W-9 uploaded → { ok:false, missing:true } and the CRM says where to
     upload it. The date spot: "gc_w9_dated_cfg" { layout: auto|2024|2018, box } (admins, w9-dated.js op cfg).
   WHO: the dated copy carries the tax ID — only who may see the signed W-9 itself (admins and the office unless the
   owner set the document to "Everyone on the staff"; the gcp.js docVisible rule). Putting a reply on ✅ Approvals: any
   signed-in staff (it is only sent after an admin or the office approves; the approvals' own rules, AUTOAPPROVE included).
   THE REQUESTS — detect(text, { subject, files }) → { hit, why, quote }:
     "send / need / provide … your W-9", "W9 for vendor setup", "vendor packet / vendor setup / new vendor form",
     "please send yours" … — but NOT a sub sending THEIR W-9 ("attached is our W-9", a W-9 file attached with no ask for
     ours), NOT a reply to GrayCo's own request to a sub ("GrayCo needs your W-9"), never mail from GrayCo itself.
   onInbound(mail, result) — bid-inbox.js (bids@ / leads@ / the e-mail-history copies; never the personal mailbox copies
     or the lead Bcc copies) · onPortal(...) — a customer / GC portal request (portalreq.js). Each catch → queueReply():
     ONE ✅ Approvals item, kind w9_reply (an office kind), "📄 W-9 request — <company>: reply with GrayCo's W-9 dated
     <today>", to the sender, the dated W-9 as its attachment ({ kind:'w9dated' } — portal.js aqSend makes it fresh, dated
     the day it goes out). One open reply per address; the same e-mail twice is one item. Nothing is ever sent from here.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const PDF = require('./w9pdf.js');

const TZ = 'America/Chicago';
const STATE = 'gc_w9_dated_state', CFG = 'gc_w9_dated_cfg', KIND = 'w9_reply', ATT = 'w9dated';
const MISSING = 'GrayCo’s signed W-9 is not in 📁 Company documents → 🧾 Tax yet — upload it there, then try again.';
const OFFICE_PHONE = '901-585-0944';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function ours(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function sha(v){ return crypto.createHash('sha256').update(v).digest('hex'); }
function L(){ return require('../bid-inbox.js')._lib; }
function C(){ return require('../portal.js')._core; }
function G(){ return require('./gcp.js'); }

/* swappable for tests: the clock, the stores, the file storage */
const _D = {
  now: function(){ return Date.now(); },
  kvGet: function(k){ return L().kvGet(k); },
  kvPut: function(k, v){ return L().kvPut(k, v); },
  docs: async function(){ return arr(await G().companyDocs()); },
  legacy: async function(){ try { return obj((await C().kvRead(['gc_company_docs'])).gc_company_docs); } catch (e) { return {}; } },
  getRef: async function(ref){
    const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref)); if (!m) throw new Error('not a stored file');
    const r = await fetch(L().sbUrl() + '/storage/v1/object/crm-files/' + m[1], { headers: L().svcH() });
    if (!r.ok) throw new Error('the signed W-9 is not in the file storage (' + r.status + ')');
    return Buffer.from(await r.arrayBuffer());
  },
  store: async function(buf, name){ const m = await L().storeFile(buf, 'application/pdf', name); if (!m || !m.ref || m.stored === false) throw new Error('could not keep the dated copy'); return m.ref; },
  sign: async function(ref){ return (await C().signRefs([ref]))[ref] || ''; },
  crm: function(){ return C().crmData(false); },
  aqList: async function(){ const cur = await C().kvListRead(C().AQ_KEY); return cur ? cur.list : null; },
  queue: function(o){ return C().queueApproval(o); }
};

/* ── the day ── */
function today(ms){
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms == null ? _D.now() : ms)).forEach(function(x){ p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day;
}
function mdy(day){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(day)); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }
function nice(day){ try { return new Date(s(day) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return s(day); } }
function fileName(day){ return 'GrayCo-W-9-' + day + '.pdf'; }

/* ── the base: GrayCo's signed W-9 ── */
function live(d){ return d && !d.removed && d.current !== false; }
function isGrayCoW9(d){ return !!d && live(d) && (s(d.slot) === 'w9' || (!s(d.slot) && !s(d.gen) && s(d.kind) === 'w9')); }
async function base(){
  const docs = (await _D.docs()).filter(isGrayCoW9).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });
  const d = docs[0];
  if (d && /^sb:crm-files\//.test(s(d.ref))) return { key: s(d.ref), ref: s(d.ref), doc: d, access: G().docAccess(d) };
  const st = obj(obj((await _D.legacy()).w9).stored), data = s(st.data);
  if (/^sb:crm-files\//.test(data)) return { key: data, ref: data, doc: null, access: 'office', legacy: true };
  if (/^data:application\/pdf;base64,/.test(data)) { const buf = Buffer.from(data.split(',')[1] || '', 'base64'); if (buf.length > 100) return { key: 'legacy:' + sha(buf).slice(0, 32), buf: buf, doc: null, access: 'office', legacy: true }; }
  return null;
}
async function cfg(){ const c = obj(await _D.kvGet(CFG)); const box = obj(c.box); return { layout: /^(auto|2024|2018)$/.test(s(c.layout)) ? s(c.layout) : 'auto', box: isFinite(box.x) && isFinite(box.y) && box.w > 0 && box.h > 0 ? box : null, by: s(c.by), at: s(c.at) }; }
async function cfgSet(b, who){
  const c = { layout: /^(auto|2024|2018)$/.test(s(b && b.layout)) ? s(b.layout) : 'auto', by: s(who && who.email), at: new Date(_D.now()).toISOString() };
  const x = obj(b && b.box); if (['x', 'y', 'w', 'h'].every(function(k){ return isFinite(+x[k]) && +x[k] >= 0 && +x[k] <= 900; }) && +x.w > 0 && +x.h > 0) c.box = { x: +x.x, y: +x.y, w: +x.w, h: +x.h, size: isFinite(+x.size) && +x.size >= 6 && +x.size <= 16 ? +x.size : 10 };
  await _D.kvPut(CFG, c); await _D.kvPut(STATE, {});   /* made again with the new spot */
  return cfg();
}

/* ── today's dated copy ── */
let MEM = null;   /* { key, buf } — one function instance */
async function dated(o){
  o = o || {};
  const day = today(), b = await base();
  if (!b) return { ok: false, missing: true, error: MISSING, day: day };
  const c = await cfg(), ck = c.layout + (c.box ? ':' + JSON.stringify(c.box) : '');
  const key = day + '|' + b.key + '|' + ck, name = fileName(day);
  const st = obj(await _D.kvGet(STATE));
  if (st.key === key && /^sb:crm-files\//.test(s(st.ref))) {
    const out = { ok: true, day: day, name: name, ref: s(st.ref), access: b.access, base: b };
    if (o.withBuf) out.buf = MEM && MEM.key === key ? MEM.buf : await _D.getRef(st.ref);
    return out;
  }
  let src; try { src = b.buf || await _D.getRef(b.ref); } catch (e) { return { ok: false, error: 'Could not read GrayCo’s signed W-9 (' + clip(e && e.message, 80) + ').', day: day }; }
  let buf; try { buf = PDF.stamp(src, { text: mdy(day), layout: c.layout, box: c.box }); }
  catch (e) { return { ok: false, error: 'Could not put today’s date on GrayCo’s W-9 (' + clip(e && e.message, 60) + ') — upload it again as a plain PDF.', day: day }; }
  let ref; try { ref = await _D.store(buf, name); } catch (e) { return { ok: false, error: 'Could not keep today’s W-9 (' + clip(e && e.message, 60) + ').', day: day }; }
  MEM = { key: key, buf: buf };
  try { await _D.kvPut(STATE, { key: key, day: day, ref: ref, at: new Date(_D.now()).toISOString() }); } catch (e) {}
  return { ok: true, day: day, name: name, ref: ref, access: b.access, base: b, buf: o.withBuf ? buf : undefined, made: true };
}
/* portal.js aqSend: the e-mail attachment, dated the day it goes out */
async function attachment(){
  const d = await dated({ withBuf: true });
  if (!d.ok) throw new Error(d.missing ? 'GrayCo’s signed W-9 is not in Company documents → Tax yet' : d.error);
  return { filename: d.name, content: d.buf.toString('base64') };
}
/* a GC / customer portal download of GrayCo's W-9: today's copy (the signed one if it cannot be dated) */
async function portalRef(doc){
  if (!isGrayCoW9(doc)) return { ref: s(doc && doc.ref), name: s(doc && (doc.name || doc.title)) };
  try { const d = await dated(); if (d.ok) return { ref: d.ref, name: d.name, dated: true }; } catch (e) {}
  return { ref: s(doc.ref), name: s(doc.name || doc.title) };
}
function canSee(b, lvl){ return lvl === 'admin' || lvl === 'office' || (b && b.access === 'all'); }

/* ── the requests ── */
const W9 = '(?:form\\s+)?w[\\s-]?9s?';
const ASK_YOURS = new RegExp('\\b(send|e-?mail|forward|provide|need|needs|needed|require[sd]?|request(?:ing|ed)?|submit|attach|share|get|have|update|want)\\b[^.?!\\n]{0,60}?\\b(your|y’?all\'?s|grayco[’\']?s?|grayco construction(?: services)?[’\']?s?|you(?:r)? (?:company|firm)[’\']?s?)\\s+(?:(?:updated|current|signed|completed|company|new|latest|copy of(?: the)?|\\d{4})\\s+)*' + W9 + '\\b', 'i');
const ASK_A = new RegExp('\\b(send|e-?mail|forward|provide|need|needs|needed|require[sd]?|request(?:ing|ed)?|submit|share|get)\\b[^.?!\\n]{0,30}?\\b(?:us\\s+)?(?:a|an|the|updated|current|signed|completed)\\s+(?:(?:updated|current|signed|completed|copy of(?: the)?|\\d{4})\\s+)*' + W9 + '\\b(?![^.?!\\n]{0,40}\\b(?:attached|enclosed))', 'i');
const W9_FOR = new RegExp('\\b' + W9 + '\\b[^.?!\\n]{0,40}\\b(for (?:the )?(?:vendor|supplier|our records|our files|payment|set ?-?up|onboarding|ap|accounts payable|1099)|(?:is |are )?(?:needed|required)|please|asap|request)\\b', 'i');
const VENDOR = /\b(vendor|supplier|subcontractor|sub-contractor)\s+(set\s?-?up|setup|packet|package|onboarding|registration|application|enrollment|info(?:rmation)?\s+(?:form|sheet|packet)|forms?)\b|\bnew\s+vendor\s+(form|packet|set\s?-?up|setup|request)\b|\bset\s+(?:you|grayco|your company)\s+up\s+as\s+a\s+(vendor|supplier)\b/i;
const YOURS = /\b(send|e-?mail|forward|provide)\b[^.?!\n]{0,20}\b(us\s+)?yours\b/i;
const OWN = new RegExp('\\b(attached|enclosed|here\\s+is|here’?s|heres|here\'s|please\\s+find|find\\s+attached|attaching|i’?ve\\s+attached|we’?ve\\s+attached|uploaded|sending)\\b[^.?!\\n]{0,40}\\b(our|my|the|a|signed|completed|updated)\\b[^.?!\\n]{0,25}' + W9 + '\\b|\\b(our|my)\\s+(?:(?:signed|completed|updated|current)\\s+)*' + W9 + '\\b[^.?!\\n]{0,30}\\b(attached|enclosed|is attached)\\b', 'i');
const OUR_ASK_SUBJ = /grayco needs your|papers we need from you|w-?9 needed before first payment|documentos que necesitamos|w-?9 request(?: to subcontractor)?\s*—\s*grayco/i;
/* the words to read: the subject and the new part of the message (quoted history cut off) */
function newPart(text){
  const t = String(text || '').replace(/\r\n?/g, '\n');
  const cut = t.search(/\n(?:on .{4,160}wrote:|-{2,}\s*original message|from:\s.+\n(?:sent|date):|_{8,})/i);
  return (cut > 0 ? t.slice(0, cut) : t).split('\n').filter(function(l){ return !/^\s*>/.test(l); }).join('\n').slice(0, 6000);
}
function sentence(t, re){ const m = re.exec(t); if (!m) return ''; const a = Math.max(0, t.lastIndexOf('\n', m.index), t.lastIndexOf('. ', m.index)); const e = t.slice(m.index).search(/[.?!\n]/); return clip(t.slice(a, e < 0 ? t.length : m.index + e + 1).replace(/^[.\s]+/, '').replace(/\s+/g, ' '), 200); }
function detect(text, o){
  o = o || {};
  const subj = s(o.subject), body = newPart(text), t = subj + '\n' + body;
  if (OUR_ASK_SUBJ.test(subj)) return { hit: false, why: 'a reply to GrayCo’s own request to a sub' };
  const w9File = arr(o.files).some(function(f){ return /w[\s_-]?9/i.test(s(f.name)); });
  const yours = ASK_YOURS.test(t) || YOURS.test(t);
  const own = OWN.test(t);
  if (yours) return { hit: true, why: 'asks for GrayCo’s W-9', quote: sentence(t, ASK_YOURS) || sentence(t, YOURS) };
  if (own || w9File) return { hit: false, why: 'sends their own W-9' };
  if (ASK_A.test(t)) return { hit: true, why: 'asks for a W-9', quote: sentence(t, ASK_A) };
  if (W9_FOR.test(t)) return { hit: true, why: 'W-9 for vendor set-up', quote: sentence(t, W9_FOR) };
  if (VENDOR.test(t)) return { hit: true, why: 'vendor set-up / packet', quote: sentence(t, VENDOR) };
  return { hit: false, why: '' };
}

/* the company asking: a customer / job / lead with that address, else the sender's name or e-mail domain */
const FREE = /^(gmail|yahoo|hotmail|outlook|live|aol|icloud|me|msn|comcast|att|bellsouth|sbcglobal|protonmail|ymail)\./i;
async function whoIs(email, name){
  const e = low(email);
  try {
    const d = await _D.crm();
    const cu = arr(d.customers).find(function(c){ return low(c.email) === e || arr(c.emails).map(low).indexOf(e) >= 0; });
    if (cu) return { company: s(cu.company || cu.name), contact: s(cu.contact || cu.name) || s(name), customerId: s(cu.id) };
    const p = arr(d.projects).find(function(x){ return x.deleted !== true && [x.clientEmail, x.email, x.customerEmail, x.gcEmail].map(low).indexOf(e) >= 0; });
    if (p) return { company: s(p.gc || p.client || p.customer), contact: s(name), pid: s(p.id), jobName: s(p.name) };
    const l = arr(d.leads).find(function(x){ return low(x.email) === e || low(x.contactEmail) === e; });
    if (l) return { company: s(l.company || l.gc || l.name || l.title), contact: s(l.contact || name), leadId: s(l.id) };
    /* someone else at a company the CRM already knows (same mail domain, not a free-mail one) */
    const dm = e.split('@')[1] || '', sameDom = function(v){ return !!dm && !FREE.test(dm) && (low(v).split('@')[1] || '') === dm; };
    const cu2 = arr(d.customers).find(function(c){ return [c.email].concat(arr(c.emails)).some(sameDom); });
    if (cu2) return { company: s(cu2.company || cu2.name), contact: s(name), customerId: s(cu2.id) };
    const p2 = arr(d.projects).find(function(x){ return x.deleted !== true && [x.clientEmail, x.email, x.customerEmail, x.gcEmail].some(sameDom); });
    if (p2) return { company: s(p2.gc || p2.client || p2.customer), contact: s(name) };
  } catch (e2) {}
  const dom = e.split('@')[1] || '';
  if (dom && !FREE.test(dom)) return { company: dom.replace(/^mail\./, ''), contact: s(name) };
  return { company: s(name) || e, contact: s(name) };
}
function firstName(n){ const w = s(n).replace(/^(mr|mrs|ms|dr)\.?\s+/i, '').split(/[\s,&]+/)[0] || ''; return /^[A-Za-z][A-Za-z'-]{0,20}$/.test(w) ? w[0].toUpperCase() + w.slice(1) : ''; }
function replyHtml(o){
  return '<p>Hi ' + esc(firstName(o.contact) || 'there') + ',</p>'
    + '<p>Attached is GrayCo Construction Services’ current W-9, signed and dated today' + (o.company && !/@/.test(o.company) ? ' for ' + esc(o.company) + '’s vendor file' : '') + '.</p>'
    + '<p>If you need anything else to set us up — a certificate of insurance, an ACH form or your vendor packet — just reply to this e-mail or call our office at ' + OFFICE_PHONE + '.</p>'
    + '<p>Thank you,<br>GrayCo Construction Services</p>';
}
function safeId(v){ return s(v).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40); }
function open(x){ return !!x && (x.status === 'waiting' || x.status === 'sending'); }
/* o: { to, company, contact, subject, source: 'email'|'portal'|'manual', emailId, quote, auto, by, pid, jobName, leadId, customerId } */
async function queueReply(o){
  o = o || {};
  const to = low(o.to);
  if (!okEmail(to)) return { ok: false, noEmail: true, error: 'Type the e-mail address to send GrayCo’s W-9 to.' };
  if (ours(to)) return { ok: false, error: 'That is a GrayCo address — GrayCo’s W-9 goes to the company that asked for it.' };
  const list = await _D.aqList(); if (!list) return { ok: false, error: 'Could not read ✅ Approvals — try again.' };
  const id = 'appr_w9_' + (o.emailId ? sha('e:' + o.emailId).slice(0, 20) : o.reqId ? safeId(o.reqId) : safeId(to) + '_' + Date.now().toString(36));
  const same = list.find(function(x){ return x && s(x.id) === id; });
  if (same) return { ok: true, already: true, id: id, status: s(same.status) };
  const w = list.find(function(x){ return x && x.kind === KIND && open(x) && low(x.to) === to; });
  if (w) return { ok: true, already: true, id: s(w.id), error: 'A reply with GrayCo’s W-9 to ' + to + ' is already waiting on ✅ Approvals.' };
  const day = today(), b = await base().catch(function(){ return null; });
  const company = clip(s(o.company) || to, 80), name = fileName(day);
  const subj = s(o.subject) ? (/^re:/i.test(s(o.subject)) ? clip(o.subject, 180) : 'Re: ' + clip(o.subject, 180)) : 'GrayCo Construction Services — W-9';
  const ok = await _D.queue({ id: id, kind: KIND, pid: s(o.pid), jobName: s(o.jobName), pm: null, officeOk: true, to: to, channel: 'email',
    title: '📄 W-9 request — ' + company + ': reply with GrayCo’s W-9 dated ' + nice(day) + (b ? '' : ' — ⚠️ upload GrayCo’s signed W-9 first'),
    subject: subj, html: replyHtml({ contact: o.contact, company: s(o.company) }),
    attachments: [{ kind: ATT, name: name.replace(/\.pdf$/, '') + '.pdf (dated the day it goes out)' }],
    meta: { from: to, company: company, source: s(o.source) || 'manual', emailId: s(o.emailId), reqId: s(o.reqId), quote: clip(o.quote, 200), auto: !!o.auto, by: s(o.by) || 'office', day: day,
      leadId: s(o.leadId), customerId: s(o.customerId), noBase: !b } });
  return ok ? { ok: true, queued: true, id: id, day: day, noBase: !b } : { ok: false, error: 'Could not put it on ✅ Approvals.' };
}
/* bid-inbox.js: every e-mail it handled (never the personal mailbox copies or the lead Bcc copies, never GrayCo's own) */
async function onInbound(mail, r){
  if (!mail || !mail.from) return { hit: false };
  const b = (r && r.body) || {};
  if (b.inbox === 'mailbox-copy' || b.inbox === 'leadlog') return { hit: false, why: 'not watched' };
  const from = low(mail.from.email), H = mail.headers || {};
  if (!okEmail(from) || ours(from) || H['x-grayco-crm'] || H['x-grayco-item']) return { hit: false, why: 'ours' };
  const a = low(H['auto-submitted']); if (a && a !== 'no') return { hit: false, why: 'automatic' };
  if (/^(mailer-daemon|postmaster|no-?reply|donotreply|do-not-reply)@/.test(from)) return { hit: false, why: 'automatic' };
  const d = detect(mail.text, { subject: mail.subject, files: mail.files });
  if (!d.hit) return d;
  const w = await whoIs(from, mail.from.name);
  const q = await queueReply({ to: from, company: w.company, contact: w.contact || mail.from.name, subject: mail.subject, source: 'email', emailId: s(mail.messageId) || s(mail.id) || sha(from + '|' + s(mail.subject) + '|' + s(mail.date)),
    quote: d.quote, auto: true, by: 'CRM (W-9 request e-mail)', pid: w.pid, jobName: w.jobName, leadId: w.leadId, customerId: w.customerId });
  try { console.log('[w9auto] ' + JSON.stringify({ hit: true, queued: !!q.queued, already: !!q.already })); } catch (e) {}
  return Object.assign({ hit: true, why: d.why }, q);
}
/* portalreq.js: a customer's / GC's portal request that asks for GrayCo's W-9 */
async function onPortal(o){
  o = o || {};
  const d = detect(o.text, { subject: '' }); if (!d.hit) return d;
  if (!okEmail(o.to)) return { hit: true, ok: false, noEmail: true };
  return Object.assign({ hit: true }, await queueReply({ to: o.to, company: o.company, contact: o.contact, subject: 'Your W-9 request' + (o.jobName ? ' — ' + clip(o.jobName, 80) : ''), source: 'portal', reqId: o.reqId,
    quote: d.quote, auto: true, by: 'CRM (portal request)', pid: o.pid, jobName: o.jobName }));
}

module.exports = { detect, newPart, queueReply, onInbound, onPortal, dated, attachment, portalRef, base, cfg, cfgSet, canSee, isGrayCoW9, today, mdy, nice, fileName,
  KIND, ATT, STATE, CFG, MISSING, _D, _reset: function(){ MEM = null; } };
