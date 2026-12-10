/* ============================================================================
   GrayCo — 📱 PMs TEXT IT IN, AND EACH ITEM LANDS IN ITS SPOT (patch PMTEXT).   netlify/functions/_lib/pmtext.js

   Owner 12/10: "make sure pms can text the grayco text with po and a pdf or any info estimate contracts everything and it goes
   into our text and gets put in the correct spot in the crm too".

   Builds on patch TEXTIN (_lib/textin.js — the webhook hand-off, the Twilio download with Basic auth, crm-files storage, 📱 Texted
   in, the one answer, STOP). This file holds the PURE parts; textin.js does the reading, writing and texting:

   WHO (by role, never a name): an active GrayCo staff record whose role / profile / title is an admin / owner, the office, a PM,
     an APM, a superintendent or an estimator (canFile). Other staff (crew, field) keep TEXTIN as it was.
   WHICH JOB: the job's PO anywhere in the words — "Z3797", "z-3797", "PO 3797", "PO# 3797" (poJobs: _lib/jobmatch.js poTokens + a
     "PO <digits>" form that must fit exactly ONE job's PO digits); else (textin.js) the street / customer / job name TEXTIN reads;
     else the sender's ONLY open job (onlyJob: PM / APM / estimator / super on exactly one open job); else "Which PO?" once and the
     items wait in 📥 Unsorted until a text with the PO comes.
   WHAT EACH ITEM IS (classify): words in the text win ("estimate", "contract", "CO", "invoice", "receipt", "permit", "photos",
     "note" …); a PDF is read (_lib/pdftext.js words → _lib/docpost.js parse, the same reader 📄 Post a document uses); a picture with
     no paper word is a job photo. A paper the reader is not sure of → the job's Documents as "❓ Check type" + a quiet To-Do for the
     sender. Nothing here reads, writes or invents an amount — the job's 💲 contract reader (patch CONTRACTAMT) reads a contract put in
     the job's Contracts and never overwrites a contract a person typed.
   WHERE (SLOT): estimate → Documents "Estimates" · contract / customer PO → "Contracts" · change order → "Change Orders" · a sub's /
     supplier's invoice → the invoices@ intake (money-mail sub_invoice: booked to approve, never paid) · receipt → the receipts@
     intake · permit → "Permits" · COI → "Insurance Certs" · W-9 → "Sub Docs" · plans → "Plans/Drawings" · photos → GrayCo Photos
     (gc_photos, staff only) · words → the job's notes (gc_text_notes, as JOBNOTE) · anything else → "Other".
   Tests: tools/tests/test_PMTEXT_fn.mjs.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }

/* ── who may file by text: by role ── */
const ROLE_OK = /admin|owner|office|project\s*manager|assistant\s*p(?:m|roject)|(^|[^a-z])a?pm([^a-z]|$)|superintendent|field\s*supervisor|(^|[^a-z])super([^a-z]|$)|estimat/;
function canFile(u){
  if (!u) return false;
  const t = [u.role, u.profile, u.title, u.jobTitle, u.position].map(low).join(' | ');
  if (/marketing/.test(t)) return false;
  return ROLE_OK.test(t) || low(u.payType) === 'owner';
}

/* ── the job's PO in the words ── */
function poOf(p){ return s(p && (p.autoPO || p.po || p.poNumber)); }
function digits(v){ return s(v).replace(/\D/g, ''); }
/* → [{ p, why }] the jobs whose PO the words name (one entry per job) */
function poJobs(text, jobs){
  const raw = s(text); if (!raw) return [];
  const JM = require('./jobmatch.js'), T = JM.poTokens(raw), out = [], seen = {};
  const add = (p, why) => { const id = s(p.id); if (!id || seen[id]) return; seen[id] = 1; out.push({ p, why }); };
  arr(jobs).forEach(p => { const n = JM.jobNums(p).filter(k => T[k]); if (n.length) add(p, 'PO ' + n[0]); });
  /* "PO 3797" / "PO# 3797" / "P.O. 3797": the digits of exactly one job's PO */
  const re = /\bp\.?\s?o\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*([a-z]{0,2}-?\d{3,6})\b/gi; let m;
  while ((m = re.exec(raw))) {
    const d = digits(m[1]); if (d.length < 3) continue;
    const hit = arr(jobs).filter(p => [p.autoPO, p.po, p.poNumber].map(digits).indexOf(d) >= 0);
    if (hit.length === 1) add(hit[0], 'PO ' + poOf(hit[0]));
  }
  return out;
}
/* a text that is ONLY a PO ("Z3797", "PO 3797", "#Z3797.") */
function justPo(text){ return /^\s*(?:p\.?\s?o\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*)?#?\s*[a-z]{0,2}-?\d{3,6}\s*[.!]*\s*$/i.test(s(text)); }

/* ── the sender's only open job ── */
const CLOSED = /^(complete|completed|closed|archived|paid|warranty|lost|dead|cancell?ed|declined|deleted|void|merged)$/i;
function mine(p, who){
  const e = low(who && who.email), n = low(who && who.name);
  const names = [p.pm, p.apm, p.estimator, p.superintendent, p.super, p.pmName, p.projectManager, p.estimatorName, p.apmName].map(low).filter(Boolean);
  return names.some(x => x === n || x === e) || [p.pmEmail, p.apmEmail, p.estimatorEmail, p.superEmail].map(low).indexOf(e) >= 0
    || arr(p.team).some(t => low(t.email) === e) || (Array.isArray(p.apms) && p.apms.map(low).some(x => x === n || x === e));
}
function onlyJob(who, jobs){
  const l = arr(jobs).filter(p => !CLOSED.test(s(p.status)) && mine(p, who));
  return l.length === 1 ? l[0] : null;
}

/* ── words → what the items are ── */
const KW = [
  ['co', /\bchange\s*orders?\b|(?:^|[^A-Za-z])C\.?O\.?(?:s|\s*#?\s*\d+)?(?![A-Za-z])|\bc\/o\b/],
  ['po_doc', /\bpurchase\s*orders?\b|\b(?:customer|gc|client|owner)(?:'?s)?\s+p\.?o\.?\b/i],
  ['estimate', /\b(?:estimates?|proposals?|quotes?|bids?)\b/i],
  ['contract', /\b(?:contracts?|agreements?)\b/i],
  ['bill', /\b(?:invoices?|bills?)\b/i],
  ['receipt', /\b(?:receipts?|rcpts?)\b/i],
  ['permit', /\bpermits?\b/i],
  ['coi', /\bcoi\b|\bcertificates?\s+of\s+insurance\b|\binsurance\b/i],
  ['w9', /\bw-?9s?\b/i],
  ['plans', /\b(?:plans?|drawings?|blue\s*prints?|specs?)\b/i],
  ['photo', /\b(?:photos?|pics?|pictures?|images?)\b/i],
  ['note', /\bnotes?\b/i]
];
/* the kinds the words name (in KW order) */
function keywords(text){ const t = s(text); return KW.filter(k => k[1].test(t)).map(k => k[0]); }

const SLOT = {
  estimate: { label: 'Estimate', cat: 'Estimates', where: 'Documents → Estimates' },
  contract: { label: 'Contract', cat: 'Contracts', where: 'Documents → Contracts' },
  po_doc: { label: 'Customer PO', cat: 'Contracts', where: 'Documents → Contracts' },
  co: { label: 'Change order', cat: 'Change Orders', where: 'Documents → Change Orders' },
  invoice_ours: { label: 'Our invoice', cat: 'Invoices', where: 'Documents → Invoices' },
  bill: { label: 'Bill', money: 'sub_invoice', where: 'Bills to approve' },
  receipt: { label: 'Receipt', money: 'receipt', where: 'Receipts to review' },
  permit: { label: 'Permit', cat: 'Permits', where: 'Documents → Permits' },
  coi: { label: 'COI', cat: 'Insurance Certs', where: 'Documents → Insurance Certs' },
  w9: { label: 'W-9', cat: 'Sub Docs', where: 'Documents → Sub Docs' },
  plans: { label: 'Plans', cat: 'Plans/Drawings', where: 'Documents → Plans/Drawings' },
  lien: { label: 'Lien waiver', cat: 'Lien Waivers', where: 'Documents → Lien Waivers' },
  doc: { label: 'Document', cat: 'Other', where: 'Documents' },
  photo: { label: 'Photos', photo: true, where: 'GrayCo Photos' },
  file: { label: 'Files', cat: 'Other', where: 'Documents → Other' },
  check: { label: 'Check type', cat: 'Other', check: true, where: 'Documents (❓ Check type)' },
  note: { label: 'Notes', where: 'Job notes' }
};
/* docpost's kinds → ours (its own CAT names for the rest) */
const DP_CAT = { sub_agreement: 'Sub Docs', work_order: 'Sub Docs', scope: 'Sub Docs', warranty: 'Warranty Docs', addendum: 'Plans/Drawings', schedule: 'Other', inspection: 'Other', claim: 'Other' };
function fromParse(P){
  if (!P) return { kind: 'check', why: 'no words could be read' };
  const k = s(P.kind);
  /* docpost's own "kind is clear" rule (doc-post / 📄 Post a document): one kind named, or a kind whose title wins over other words */
  const multi = Array.isArray(P.kinds) && P.kinds.length > 1;
  const clear = k !== 'other' && (!multi || ['change_order', 'plans', 'addendum', 'invoice', 'pay_app', 'permit', 'purchase_order', 'lien', 'sub_agreement', 'work_order', 'scope', 'contract', 'proposal', 'warranty'].indexOf(k) >= 0);
  const map = { proposal: 'estimate', contract: 'contract', change_order: 'co', receipt: 'receipt', purchase_order: 'po_doc', permit: 'permit', coi: 'coi', w9: 'w9', plans: 'plans', lien: 'lien' };
  if (k === 'other' || !k) return { kind: 'check', why: 'the paper does not say what it is' };
  if (!clear) return { kind: 'check', why: 'the paper reads as more than one kind' };
  if (k === 'invoice' || k === 'pay_app') return P.fromUs ? { kind: 'invoice_ours', why: 'GrayCo\'s own invoice' } : { kind: 'bill', why: 'an invoice billed to GrayCo' };
  if (map[k]) return { kind: map[k], why: 'the paper reads as ' + (s(P.label) || k).toLowerCase() };
  return { kind: 'doc', cat: DP_CAT[k] || 'Other', label: s(P.label) || 'Document', why: 'the paper reads as ' + (s(P.label) || k).toLowerCase() };
}
/* one item → { kind, label, cat, why, by: 'words'|'read'|'type', signed } — read = { text } for a PDF / Office file (or null) */
function classify(file, text, read){
  const type = low(file && file.type), kws = keywords(text), paper = kws.filter(k => k !== 'photo' && k !== 'note'), photoKw = kws.indexOf('photo') >= 0;
  const img = /^image\//.test(type), pdf = type === 'application/pdf', office = /word|excel|spreadsheet|msword|rtf|csv/.test(type);
  const signed = /\b(signed|executed|countersigned)\b/i.test(s(text));
  const done = (kind, by, why, extra) => Object.assign({}, extra || {}, { kind, by, why, signed: (kind === 'contract' || kind === 'co' || kind === 'po_doc') && (signed || !!(extra && extra.signed)) });
  if (img) {
    if (paper.length === 1 && !photoKw) return done(paper[0], 'words', 'the text says ' + paper[0].replace('_doc', ' PO'));
    if (paper.length > 1 && !photoKw) return done('check', 'words', 'the text names more than one kind of paper');
    return done('photo', photoKw ? 'words' : 'type', photoKw ? 'the text says photos' : 'a picture');
  }
  if (pdf || office) {
    let P = null; try { P = read && s(read.text) ? require('./docpost.js').parse(read.text, s(file.name)) : null; } catch (e) { P = null; }
    const got = fromParse(P);
    if (paper.length === 1) return done(paper[0], 'words', 'the text says ' + paper[0].replace('_doc', ' PO'), { signed: !!(P && P.signed) });
    if (paper.length > 1) return got.kind !== 'check' && paper.indexOf(got.kind) >= 0 ? done(got.kind, 'read', got.why, { signed: !!(P && P.signed) }) : done('check', 'words', 'the text names more than one kind of paper and this one is not clear');
    return Object.assign(done(got.kind, 'read', got.why, { signed: !!(P && P.signed) }), got.cat ? { cat: got.cat, label: got.label } : {});
  }
  if (/^video\//.test(type)) return done('file', 'type', 'a video');
  if (paper.length === 1) return done(paper[0], 'words', 'the text says ' + paper[0]);
  return done('check', 'type', 'a ' + (type || 'file') + ' the CRM cannot read');
}
function slotOf(c){ const b = SLOT[c.kind] || SLOT.check; return { label: s(c.label) || b.label, cat: s(c.cat) || b.cat || '', where: c.cat && c.kind === 'doc' ? 'Documents → ' + c.cat : b.where, money: b.money || '', photo: !!b.photo, check: !!b.check }; }

/* the words that are a note: what is left once the PO, the paper words and filler are taken out (3+ words) */
const FILLER = /\b(here(?:'s| is| are)?|the|a|an|for|of|on|and|to|is|are|this|these|that|those|attached|see|pls|please|thanks|thank you|ty|job|po|p\.o\.|#|signed|executed|copy|copies|pdf|file|files|all|my|our|from|with|in|it|its|it's|just)\b/gi;
function noteText(text, po){
  let t = s(text); if (!t) return '';
  const said = /^\s*notes?\s*[:\-–—]?\s*/i.test(t) || /\bnotes?\s*[:\-–—]/i.test(t);
  t = t.replace(/\bp\.?\s?o\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*[a-z]{0,2}-?\d{3,6}\b/gi, ' ');
  if (po) t = t.replace(new RegExp('#?\\b' + s(po).replace(/[^A-Za-z0-9]/g, '').split('').join('-?') + '\\b', 'gi'), ' ');
  const rest = t.replace(/^\s*notes?\s*[:\-–—]?\s*/i, '');
  let bare = rest; KW.forEach(k => { bare = bare.replace(new RegExp(k[1].source, k[1].flags.indexOf('g') >= 0 ? k[1].flags : k[1].flags + 'g'), ' '); });
  bare = bare.replace(FILLER, ' ').replace(/[^A-Za-z0-9$%]+/g, ' ').trim();
  const words = bare ? bare.split(/\s+/).length : 0;
  if (!said && words < 3) return '';
  return rest.replace(/^[\s:,.;\-–—]+/, '').replace(/\s+/g, ' ').trim().slice(0, 1000);
}

/* ── the one answer ── */
function noun(items){
  const img = items.filter(x => /^image\//.test(low(x.type))).length, pdf = items.filter(x => low(x.type) === 'application/pdf').length, n = items.length;
  const pl = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
  if (img === n) return n === 1 ? 'photo' : pl(n, 'photo');
  if (pdf === n) return n === 1 ? 'PDF' : n + ' PDFs';
  return pl(n, 'file');
}
/* "Got it — Z3797: PDF → Contract; 3 photos → Photos; note → Notes" */
function reply(po, items, o){
  o = o || {};
  const groups = [];
  items.forEach(it => { const g = groups.find(x => x.label === it.label && x.ok === it.ok); if (g) g.items.push(it); else groups.push({ label: it.label, ok: it.ok, items: [it] }); });
  const parts = groups.map(g => noun(g.items) + ' → ' + (g.ok === false ? g.label + ' (not filed — in 📱 Texted in)' : g.label));
  if (o.note) parts.push('note → Notes');
  let t = 'GrayCo: Got it — ' + (s(po) || s(o.title) || 'job') + (parts.length ? ': ' + parts.join('; ') : '') + '.';
  if (items.some(x => x.check)) t += ' ❓ Check type: tell us what it is in the CRM.';
  return t;
}
const ASK_PO = 'GrayCo: Which PO? Text just the job\'s PO (like Z3797) and I\'ll file ';

module.exports = { canFile, poOf, poJobs, justPo, onlyJob, mine, keywords, classify, fromParse, slotOf, noteText, reply, noun, SLOT, KW, ASK_PO };
