// netlify/functions/doc-post.js — patch PORTALDOCS2: 📄 Post a document / ➕ Make a document (the CRM's 💎 menu, a job's 👷 Subs & portal,
// the Field 🔧 Sub portal sheet). Signed in to the CRM (staff), and only staff who may post to portals (never the Marketing Manager,
// never crew / field-only roles — gc_staff role, not names).
//   POST { action:'read', items:[{ ref, name, mime }], pid?, subId? } → each paper read (the PDF's own words: _lib/pdftext.js; a scan /
//        photo: the existing AI reader _lib/ai.js when it is set up) and matched (_lib/docpost.js): job, sub, kind, where it goes, ✍️,
//        CERTAIN or the one question. Nothing is written.
//        patch DOCFILL: read.fill = what a contract / customer PO / signed proposal / customer change order states (_lib/docpost.js extract) —
//        the CRM fills the job's empty fields with it and asks (Use / Keep) about one that already holds a different value.
//   POST { action:'sign-post', pid, subId, kind, title, docRef, docName, amount, invId, through, holdMs } → the sub's ✍️ paper to sign
//        (_lib/subsign.js: the version rule, the portal card, the e-mail with the portal link through the existing gate)
//   POST { action:'text', items:[{ ref, name, mime }] } → (patch CAREADER) each paper's words { ref, ok, text, via: 'pdf' | 'ai' | '' } — nothing written
//   POST { action:'undo', id } · { action:'release', id } · { action:'signed' } (the signed copies the CRM files on the job)
'use strict';
require('./_lib/pause').install();
const A = require('./_lib/auto-common.js');
const DP = require('./_lib/docpost.js');
const SS = require('./_lib/subsign.js');
const { s, low, clip, arr } = A;
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
function canPost(who){
  const R = require('./_lib/staff-role.js');
  if (!who || who.ok === false || who.marketing === true || low(who.role) === 'marketing' || low(who.profile) === 'marketing') return false;
  if (R.isOfficeOrAdmin(who)) return true;
  return !/crew|field|labor|helper|tech|driver|viewer|read.?only/.test(low(who.role));
}
async function fileBuf(ref){
  const m = /^sb:crm-files\/([0-9a-f]{64})\.([a-z0-9]{1,5})$/.exec(s(ref)); if (!m) return null;
  const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  try { const r = await fetch(url + '/storage/v1/object/crm-files/' + m[1] + '.' + m[2], { headers: h }); if (!r.ok) return null; return { buf: Buffer.from(await r.arrayBuffer()), ext: m[2] }; } catch (e) { return null; }
}
const TEXT_TOOL = { name: 'paper_text', description: 'The words printed on this construction paper.', input_schema: { type: 'object', properties: { text: { type: 'string', description: 'the printed words, in reading order, as plain text' },
  signature: { type: 'string', enum: ['yes', 'no', 'unclear'], description: 'is a HANDWRITTEN / drawn signature (ink) written on a signature line of this paper? yes = clearly a signature; no = the signature lines are blank (or there are none); unclear = you cannot tell. A printed or typed name is not a signature.' },
  customer_signature: { type: 'string', enum: ['yes', 'no', 'unclear'], description: 'the same, only for the line of the OTHER side (the customer / owner / client, or the subcontractor on its own agreement), not the contractor GrayCo: yes = that side signed; no = that line is blank or only GrayCo signed; unclear = you cannot tell. Leave it out when the paper has no such line.' } }, required: ['text'] } };   /* + patch SIGNBOTH: signature · patch DOCTRUTH: customer_signature */
const SIGN_TOOL = { name: 'paper_signed', description: 'Whether this construction paper is signed.', input_schema: { type: 'object', properties: { signature: TEXT_TOOL.input_schema.properties.signature, customer_signature: TEXT_TOOL.input_schema.properties.customer_signature }, required: ['signature'] } };
const YN = /^(yes|no|unclear)$/;
async function textOf(buf, ext, mime){
  const isPdf = ext === 'pdf' || /pdf/.test(s(mime));
  let t = isPdf ? require('./_lib/pdftext.js').text(buf, { maxChars: 20000 }) : '';
  let via = t ? 'pdf' : '';
  let hand = '', cust = '', err = '';   /* patch SIGNBOTH · patch DOCTRUTH: cust, err (why a scan has no words) */
  const img = /^(jpe?g|png|webp|gif)$/.test(ext) || /^image\/(jpeg|png|webp|gif)$/.test(s(mime));
  if (!t && (isPdf || img)) {   /* a scan or a photo (an Office file is filed by its name and where it was posted from): the existing AI reader (the same key sub-doc-read.js uses) — off → nothing is guessed */
    try {
      const AI = require('./_lib/ai.js');
      if (!AI.ready()) err = 'off'; else if (buf.length >= 15 * 1048576) err = 'big';
      else {
        const media = isPdf ? 'application/pdf' : (/png/.test(ext) ? 'image/png' : 'image/jpeg');
        const r = await AI.ask({ tool: TEXT_TOOL, maxTokens: 3000, effort: 'low', timeoutMs: 25000, content: [{ type: isPdf ? 'document' : 'image', source: { type: 'base64', media_type: media, data: buf.toString('base64') } }, { type: 'text', text: 'Give the printed words of this paper exactly as printed (no guessing) with the paper_text tool, and say whether a handwritten signature is written on a signature line (signature: yes / no / unclear).' }] });
        if (r.ok && r.out && s(r.out.text)) { t = s(r.out.text).slice(0, 20000); via = 'ai'; }
        if (r.ok && r.out && /^(yes|no|unclear)$/.test(s(r.out.signature))) hand = s(r.out.signature);   /* patch SIGNBOTH: the ink signature the words cannot show */
        if (r.ok && r.out && YN.test(s(r.out.customer_signature))) cust = s(r.out.customer_signature);
        if (!r.ok) err = 'busy'; else if (!t) err = 'empty';
      }
    } catch (e) { err = 'busy'; }
  }
  return { text: t, via: via, hand: hand, cust: cust, err: err };
}
/* patch DOCTRUTH: a typed PDF signed with a pen or a picture of a signature has no word for it: one look, no words asked back */
async function signOf(buf){
  try {
    const AI = require('./_lib/ai.js'); if (!AI.ready() || buf.length >= 15 * 1048576) return null;
    const r = await AI.ask({ tool: SIGN_TOOL, maxTokens: 300, effort: 'low', timeoutMs: 25000, content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }, { type: 'text', text: 'Is this paper signed? Answer with the paper_signed tool (yes / no / unclear; a printed or typed name is not a signature).' }] });
    return r.ok && r.out && YN.test(s(r.out.signature)) ? { hand: s(r.out.signature), cust: YN.test(s(r.out.customer_signature)) ? s(r.out.customer_signature) : '' } : null;
  } catch (e) { return null; }
}
/* patch COFILES (owner 12/11: a résumé was filed to a job as a Permit): in 🔎 Auto (no job / sub / kind picked) GrayCo's own papers —
   résumés / applications (always), company-wide contracts, GrayCo's insurance / W-9 / licenses, handbooks — become a company answer:
   sure → certain, no job (the sheet files it in 📁 Company documents with ↩ Undo); not sure → the one question. A person's answer
   "🏢 Company files · <category>" comes back as kind co_<cat>. A non-résumé guess that is not sure never overrides a job matched by PO / address. */
function coRoute(M, it, text, b){
  const CF = require('./_lib/cofiles.js');
  const k = s(b.kind);
  if (/^co_[a-z]+$/.test(k) && CF.cat(k.slice(3))) { const c = CF.cat(k.slice(3)); return CF.route(M, { cat: c.key, sure: true, why: 'you picked ' + c.label }); }
  if (k || s(b.pid) || s(b.subId)) return M;
  const co = CF.guess(it.name, text);
  if (!co) return M;
  if (!co.sure && co.cat !== 'resume' && M.job && M.job.certain) return M;
  return CF.route(M, co);
}
/* one paper: its words → what it is, whose job, which sub — and (patch DOCFILL) what a contract / PO / signed proposal / change order states */
async function readOne(it, b, data, getBuf){
  const f = await getBuf(it.ref);
  if (!f) return { ref: s(it.ref), name: clip(it.name, 140), ok: false, error: 'The file could not be read.' };
  const tx = await textOf(f.buf, f.ext, it.mime);
  const P = DP.parse(tx.text, it.name);
  if (s(b.kind) && (DP.LABEL[s(b.kind)] || s(b.kind) === 'other')) { P.kind = s(b.kind); P.kinds = [P.kind]; P.label = DP.LABEL[P.kind] || 'Document'; }   /* the person answered "What is this paper?" / ➕ Make a document */
  /* patch DOCTRUTH: signed = the other side's words or hand; only our own signature is not signed */
  const signK = /^(contract|proposal|change_order|purchase_order|sub_agreement|scope)$/.test(P.kind), nm = s(it.name).replace(/_+/g, ' '), nameSig = /\b(?:signed|executed|counter\s?-?signed)\b/i.test(nm) && !/\b(?:un-?\s?signed|not signed|to (?:be )?signe?d?|for signature|unexecuted)\b/i.test(nm), WS = signK ? DP.signers(tx.text) : {};
  if (b.sig === true && signK && !/^(proposal|scope)$/.test(P.kind) && tx.via === 'pdf' && !WS.them) { const g = await signOf(f.buf); if (g) { tx.hand = g.hand; tx.cust = g.cust; } }
  const hand = signK && tx.cust ? tx.cust : s(tx.hand), one = signK && !WS.them && hand !== 'yes' && (WS.us || tx.hand === 'yes');
  const sig = !signK ? '' : WS.them || hand === 'yes' ? 'yes' : one ? 'no' : hand === 'unclear' || (nameSig && hand === 'no') ? 'unclear' : P.signed || nameSig ? 'yes' : 'no';
  if (signK) P.signed = sig === 'yes';
  let M = DP.match(P, data, { pid: b.pid, subId: b.subId, text: tx.text + '\n' + s(it.name), audience: b.audience, kind: s(b.kind) });   /* patch DOCCLASS: + kind (a person's answer is never asked again) */
  try { M = coRoute(M, it, tx.text, b); } catch (e) {}   /* patch COFILES: a company paper (résumé, company contract, …) → 🏢 Company files, never a job */
  let fill = null;
  try { if (M.audience !== 'sub' && !M.company) fill = DP.extract(tx.text, it.name, P); } catch (e) { fill = null; }   /* a sub's change order / work order is never the customer's contract */
  if (one && fill) { fill.signed = false; if (fill.co) fill.co.signed = false; }   /* patch DOCTRUTH: only GrayCo signed it */
  return { ref: s(it.ref), name: clip(it.name, 140), ok: true, via: tx.via, read: { po: P.po, address: P.address, claim: P.claim, sub: P.names.sub, kind: P.kind, amount: P.amount, date: P.date, signed: P.signed, handSig: hand, sig: sig, oneSide: one, unread: tx.text ? '' : (tx.err || (tx.via ? '' : 'empty')), nameSig: nameSig, paperDate: DP.paperDate(tx.text), named: s(b.pid) ? DP.named(P, tx.text + '\n' + s(it.name), data.projects, b.pid) : null, subFill: M.audience === 'sub' && sig ? DP.subFill(tx.text, it.name, P.kind) : null, lien: P.lien, fill: fill, schedule: P.kind === 'schedule' ? DP.extractSchedule(tx.text, it.name) : undefined }, match: M };   /* patch SCHEDSYNC: read.schedule — the CRM's window._gcSchedFromDoc puts it on the job's schedule */
}
exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: JH, body: '' };
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  const who = await A.core().gcStaffAuth(event);
  if (!who.ok) return J(who.statusCode || 401, { ok: false, error: who.error });
  if (!canPost(who)) return J(403, { ok: false, error: 'Posting documents to the portals is for the office, the PMs and the admins.' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  const act = s(b.action), by = s(who.name) || who.email;
  try {
    if (act === 'read') {
      const C = A.core(), data = await C.crmData(true);
      try { const ex = await C.kvRead(['subs', 'vendors']); data.subs = ex.subs; data.vendors = ex.vendors; } catch (e) {}
      const out = [];
      for (const it of arr(b.items).slice(0, 12)) out.push(await readOne(it, b, data, fileBuf));
      return J(200, { ok: true, items: out });
    }
    if (act === 'text') {   /* patch CAREADER: the words of one paper on a job (the PDF's own words — fonts decoded — or, for a scan / photo, the
                               existing reader above when it is set up), for the Projects list's contract reader (it decides; nothing is written) */
      const out = [];
      for (const it of arr(b.items).slice(0, 3)) {
        const f = await fileBuf(it && it.ref);
        if (!f) { out.push({ ref: s(it && it.ref), ok: false, error: 'The file could not be read.' }); continue; }
        const tx = await textOf(f.buf, f.ext, it.mime);
        out.push({ ref: s(it.ref), ok: true, text: s(tx.text).slice(0, 20000), via: tx.via });
      }
      return J(200, { ok: true, items: out });
    }
    if (act === 'sign-post') {
      const r = await SS.create({ pid: b.pid, subId: b.subId, sub: b.sub, kind: b.kind, title: b.title, docRef: b.docRef, docName: b.docName, amount: b.amount, invId: b.invId, through: b.through, docSlot: b.docSlot, urgent: b.urgent === true, holdMs: +b.holdMs || 0, portalOnly: b.portalOnly === true, by: by });   /* + patch SUBPAPERS: portalOnly (the field sub agreement) — in the portal, never e-mailed */
      return J(r.ok ? 200 : (r.status || 502), r);
    }
    if (act === 'undo') { const r = await SS.undo(s(b.id), by); return J(r.ok ? 200 : 409, r); }
    if (act === 'release') return J(200, await SS.release(s(b.id)));
    if (act === 'signed') return J(200, { ok: true, items: await SS.signedForCrm() });
    return J(400, { ok: false, error: 'Bad request' });
  } catch (e) { return J(500, { ok: false, error: 'Something went wrong: ' + clip(e && e.message || e, 120) }); }
};
exports._t = { canPost: canPost, textOf: textOf, readOne: readOne, coRoute: coRoute };
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
