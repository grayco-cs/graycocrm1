/* ============================================================================
   GrayCo — GRAYCO'S W-9, FILLED IN AND DATED TODAY, AND THE W-9 REQUESTS FROM COMPANIES.   netlify/functions/_lib/w9auto.js
   (patch W9AUTO, changed by patch OWNERDEC)

   Owner 12/3: "we should have automatic w9s created with current date for requests from companies".
   Owner 12/4 (OWNERDEC): "w9 should be filled out when I request, I want it empty" — the stored template is the BLANK IRS
   Form W-9 (Rev. March 2024, w9/GrayCo-W-9-4ad8a7807c2d45df.pdf — the same file the CRM sends subs). Nobody uploads a
   signed W-9. When a company asks (or staff tap "Create W-9") the CRM fills the blank form itself (_lib/w9pdf.js fill):
     line 1  legal name          — the saved W-9 details, else brand.js BRAND.legalName
     line 2  business name       — the saved W-9 details, else BRAND.name (when it differs from line 1)
     line 3a tax classification  — the saved W-9 details (asked once; LLC → C / S / P on the LLC line)
     line 5  address, line 6 city, state, ZIP — brand.js companyAddress() (⚙ Admin → 🏢 Company address)
     Part I  the TIN             — the number every proposal prints (brand.js BRAND.tin, "TIN #" in the proposal header),
                                   else the payroll settings' EIN, else what admin / office typed once (the inline prompt)
     Date    today (America/Chicago)
     Signature — a saved GrayCo signature (strokes) when the CRM has one; it has none today, so the line stays BLANK and the
                 card / ✅ Approvals item says "unsigned — sign before sending". A signature is never made up.
   W-9 details typed by staff live in the SERVICE-ONLY table (gc_lead_inbox_kv "gc_w9_info" — never gc_kv, never synced to a
   browser). The TIN is never logged and never shown except masked to the last 4 (••-•••1234).
   THE FILLED COPY — dated({ withBuf }): made once per Central day and details, kept in the private file storage (crm-files,
   sha256 name — never public), opened through a short-lived signed link. File name: GrayCo-W-9-<YYYY-MM-DD>.pdf.
   Something missing (the TIN, the tax classification) → { ok:false, missing:[…] } and the CRM asks admin / office inline.
   WHO: the filled copy carries the tax ID — admins and the office open it (unless the owner set GrayCo's W-9 document to
   "Everyone on the staff"; the gcp.js docVisible rule). Putting a reply on ✅ Approvals: any signed-in staff (it is only
   sent after an admin or the office approves; the approvals' own rules, AUTOAPPROVE included).
   THE REQUESTS — detect(text, { subject, files }) → { hit, why, quote }:
     "send / need / provide … your W-9", "W9 for vendor setup", "vendor packet / vendor setup / new vendor form",
     "please send yours" … — but NOT a sub sending THEIR W-9 ("attached is our W-9", a W-9 file attached with no ask for
     ours), NOT a reply to GrayCo's own request to a sub ("GrayCo needs your W-9"), never mail from GrayCo itself.
   onInbound(mail, result) — bid-inbox.js (bids@ / leads@ / the e-mail-history copies; never the personal mailbox copies
     or the lead Bcc copies) · onPortal(...) — a customer / GC portal request (portalreq.js). Each catch → queueReply():
     ONE ✅ Approvals item, kind w9_reply (an office kind), "📄 W-9 request — <company>: reply with GrayCo's W-9 dated
     <today>", to the sender, the filled W-9 as its attachment ({ kind:'w9dated' } — portal.js aqSend makes it fresh, dated
     the day it goes out). One open reply per address; the same e-mail twice is one item. Nothing is ever sent from here.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDF = require('./w9pdf.js');

const TZ = 'America/Chicago';
const STATE = 'gc_w9_dated_state', CFG = 'gc_w9_dated_cfg', INFO = 'gc_w9_info', KIND = 'w9_reply', ATT = 'w9dated';
const SIG = 'gc_w9_signature';   /* patch GCDOCS: GrayCo's W-9 signature (strokes, 0–1 box units), service-only */
const BLANK = 'w9/GrayCo-W-9-4ad8a7807c2d45df.pdf';
const MISSING = 'GrayCo’s W-9 needs a detail the CRM does not have yet — an admin or the office enters it once on the W-9 card.';
const UNSIGNED = 'unsigned — sign before sending';
const OFFICE_PHONE = '901-585-0944';
const ENTITIES = { individual: 'Individual / sole proprietor', c: 'C corporation', s: 'S corporation', partnership: 'Partnership', trust: 'Trust / estate', llc_c: 'LLC taxed as a C corporation', llc_s: 'LLC taxed as an S corporation', llc_p: 'LLC taxed as a partnership' };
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
function blankPaths(){
  return [path.resolve(__dirname, '..', '..', '..', BLANK), path.resolve(process.env.LAMBDA_TASK_ROOT || process.cwd(), BLANK), path.resolve(process.cwd(), BLANK), path.resolve(__dirname, '..', BLANK)];
}
let BLANK_BUF = null;
const _D = {
  now: function(){ return Date.now(); },
  kvGet: function(k){ return L().kvGet(k); },
  kvPut: function(k, v){ return L().kvPut(k, v); },
  /* the service-only table ONLY (never the gc_kv fallback: the TIN must never reach a browser) */
  infoGet: async function(){
    const r = await fetch(L().sbUrl() + '/rest/v1/gc_lead_inbox_kv?select=value&key=eq.' + encodeURIComponent(INFO), { headers: L().svcH() });
    if (!r.ok) throw new Error('the private store is not ready (' + r.status + ')');
    const rows = await r.json(); return Array.isArray(rows) && rows[0] ? obj(rows[0].value) : {};
  },
  infoPut: async function(v){
    const r = await fetch(L().sbUrl() + '/rest/v1/gc_lead_inbox_kv?on_conflict=key', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, L().svcH()),
      body: JSON.stringify({ key: INFO, value: v, updated_at: new Date(_D.now()).toISOString() }) });
    if (!r.ok) throw new Error('the private store did not take it (' + r.status + ')');
    return true;
  },
  brand: function(){ const B = require('./brand.js'); return { legalName: s(B.BRAND.legalName), name: s(B.BRAND.name), tin: s(B.BRAND.tin), address: s(B.companyAddress()) }; },
  payroll: async function(){ try { const v = (await C().kvRead(['payrollSettings'])).payrollSettings; return obj(v); } catch (e) { return {}; } },
  /* a GrayCo signature saved in the CRM (strokes, 0–1 box units) — the CRM keeps none today (contracts and proposals leave
     GrayCo's line blank), so this is null and the W-9 stays unsigned. Never made up. */
  signature: async function(){   /* patch GCDOCS: an admin's drawn signature (gc-docs.js w9sign), kept ONLY in the service-only table (never gc_kv) */
    try { const r = await fetch(L().sbUrl() + '/rest/v1/gc_lead_inbox_kv?select=value&key=eq.' + encodeURIComponent(SIG), { headers: L().svcH() }); if (!r.ok) return null;
      const rows = await r.json(); const v = Array.isArray(rows) && rows[0] ? obj(rows[0].value) : {}; return Array.isArray(v.strokes) && v.strokes.length ? { strokes: v.strokes, by: s(v.by), at: s(v.at) } : null; } catch (e) { return null; }
  },
  sigPut: async function(v){
    const r = await fetch(L().sbUrl() + '/rest/v1/gc_lead_inbox_kv?on_conflict=key', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, L().svcH()),
      body: JSON.stringify({ key: SIG, value: v, updated_at: new Date(_D.now()).toISOString() }) });
    if (!r.ok) throw new Error('the private store did not take it (' + r.status + ')');
    return true;
  },
  blank: async function(){
    if (BLANK_BUF) return BLANK_BUF;
    for (const f of blankPaths()) { try { const b = fs.readFileSync(f); if (b.length > 1000) return (BLANK_BUF = b); } catch (e) {} }
    const site = s(process.env.URL || process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, '');
    const r = await fetch(site + '/' + BLANK); if (!r.ok) throw new Error('the blank IRS form could not be read (' + r.status + ')');
    return (BLANK_BUF = Buffer.from(await r.arrayBuffer()));
  },
  docs: async function(){ return arr(await G().companyDocs()); },
  getRef: async function(ref){
    const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref)); if (!m) throw new Error('not a stored file');
    const r = await fetch(L().sbUrl() + '/storage/v1/object/crm-files/' + m[1], { headers: L().svcH() });
    if (!r.ok) throw new Error('the W-9 is not in the file storage (' + r.status + ')');
    return Buffer.from(await r.arrayBuffer());
  },
  store: async function(buf, name){ const m = await L().storeFile(buf, 'application/pdf', name); if (!m || !m.ref || m.stored === false) throw new Error('could not keep the filled copy'); return m.ref; },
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
function fileName(day){ try { return require('../../../docname-core.js').name({ job: 'Company', type: 'W-9', company: 'GrayCo', date: day }); } catch (e) { return 'GrayCo-W-9-' + day + '.pdf'; } }   /* patch DOCNAMES: "Company - W-9 - GrayCo - <day>.pdf" */

/* ── GrayCo's W-9 details: company settings first, then what staff typed once ── */
function digits(v){ return s(v).replace(/\D/g, ''); }
function mask(tin){ const d = digits(tin); return d.length === 9 ? '••-•••' + d.slice(5) : ''; }
function splitAddr(a){ const parts = s(a).split(',').map(function(x){ return x.trim(); }).filter(Boolean); return { street: parts[0] || '', csz: parts.slice(1).join(', ') }; }
async function info(){
  let saved = {}, savedOk = true; try { saved = obj(await _D.infoGet()); } catch (e) { saved = {}; savedOk = false; }
  const B = _D.brand(), ad = splitAddr(B.address);
  const legal = s(saved.legalName) || B.legalName || B.name;
  let business = saved.businessName != null ? s(saved.businessName) : B.name;
  if (low(business) === low(legal)) business = '';
  /* the TIN: the number the proposals print, else payroll's EIN, else what staff typed */
  let tin = '', tinFrom = '';
  if (digits(saved.tin).length === 9) { tin = digits(saved.tin); tinFrom = 'entered'; }
  else if (digits(B.tin).length === 9) { tin = digits(B.tin); tinFrom = 'proposals'; }
  else { const pay = await _D.payroll(); if (digits(pay.ein).length === 9) { tin = digits(pay.ein); tinFrom = 'payroll'; } }
  const entity = ENTITIES[s(saved.entity)] ? s(saved.entity) : '';
  const out = { legalName: legal, businessName: business, entity: entity, entityLabel: entity ? ENTITIES[entity] : '', tinType: s(saved.tinType) === 'ssn' ? 'ssn' : 'ein',
    street: s(saved.street) || ad.street, csz: s(saved.csz) || ad.csz, tin: tin, tinFrom: tinFrom, savedOk: savedOk, by: s(saved.by), at: s(saved.at) };
  out.missing = [];
  if (!tin) out.missing.push('tin');
  if (!entity) out.missing.push('entity');
  if (!out.street || !out.csz) out.missing.push('address');
  return out;
}
/* for the page: everything but the TIN itself (masked) */
function pub(i){ return { legalName: i.legalName, businessName: i.businessName, entity: i.entity, entityLabel: i.entityLabel, street: i.street, csz: i.csz, tinMasked: mask(i.tin), tinFrom: i.tinFrom, tinType: i.tinType, missing: i.missing.slice(), by: i.by, at: i.at }; }
/* admin / office: the missing details, once (o: { tin, tinType, entity, legalName, businessName }) */
async function infoSet(o, who){
  o = obj(o);
  let cur = {}; try { cur = obj(await _D.infoGet()); } catch (e) { return { ok: false, error: 'The private store is not ready — nothing was saved.' }; }
  const next = Object.assign({}, cur);
  if (o.tin != null && s(o.tin) !== '') { if (digits(o.tin).length !== 9) return { ok: false, error: 'A tax ID has 9 digits (EIN 12-3456789).' }; next.tin = digits(o.tin); }
  if (o.tinType != null) next.tinType = s(o.tinType) === 'ssn' ? 'ssn' : 'ein';
  if (o.entity != null && s(o.entity) !== '') { if (!ENTITIES[s(o.entity)]) return { ok: false, error: 'Pick the federal tax classification.' }; next.entity = s(o.entity); }
  ['legalName', 'businessName', 'street', 'csz'].forEach(function(k){ if (o[k] != null) next[k] = clip(o[k], 90); });
  next.by = s(who && who.email); next.at = new Date(_D.now()).toISOString();
  const hist = arr(cur.history); hist.push({ by: next.by, at: next.at, fields: Object.keys(o).filter(function(k){ return o[k] != null && s(o[k]) !== ''; }).slice(0, 8) });   /* who changed what — never the value */
  next.history = hist.slice(-50);
  try { await _D.infoPut(next); } catch (e) { return { ok: false, error: 'Could not save it — try again.' }; }
  try { await _D.kvPut(STATE, {}); } catch (e) {}
  return { ok: true, info: pub(await info()) };
}
/* where the text goes on the Rev. March 2024 form (PDF points from the bottom-left; measured on the blank form) */
const SPOT = {
  line1: { x: 74, y: 664 }, line2: { x: 74, y: 639.5 }, street: { x: 74, y: 495 }, csz: { x: 74, y: 471 },
  box: { individual: [77.5, 604], c: [184.9, 604], s: [256.2, 604], partnership: [328.2, 604], trust: [393.5, 604], llc: [77.5, 591.3] },
  llcCode: { x: 428, y: 591 },
  ein: [425.5, 440, 468.75, 483.25, 497.75, 512.25, 526.75, 541.25, 555.75], einY: 355,
  ssn: [425.5, 440, 454.5, 483.25, 497.75, 526.75, 541.25, 555.75, 570], ssnY: 403,
  date: { x: 410, y: 197 }, sig: { x: 125, y: 194, w: 250, h: 19 }
};
function layout(i, day, sig){
  const t = [], X = function(at){ t.push({ x: at[0] - 3.3, y: at[1] - 0.3, text: 'X', size: 10 }); };
  t.push({ x: SPOT.line1.x, y: SPOT.line1.y, text: clip(i.legalName, 80), size: 10 });
  if (i.businessName) t.push({ x: SPOT.line2.x, y: SPOT.line2.y, text: clip(i.businessName, 80), size: 10 });
  const e = i.entity;
  if (/^llc_/.test(e)) { X(SPOT.box.llc); t.push({ x: SPOT.llcCode.x, y: SPOT.llcCode.y, text: e.slice(4).toUpperCase(), size: 10 }); }
  else if (SPOT.box[e]) X(SPOT.box[e]);
  t.push({ x: SPOT.street.x, y: SPOT.street.y, text: clip(i.street, 60), size: 10 });
  t.push({ x: SPOT.csz.x, y: SPOT.csz.y, text: clip(i.csz, 60), size: 10 });
  const d = digits(i.tin), cols = i.tinType === 'ssn' ? SPOT.ssn : SPOT.ein, y = i.tinType === 'ssn' ? SPOT.ssnY : SPOT.einY;
  for (let k = 0; k < 9; k++) t.push({ x: cols[k] - 3.1, y: y, text: d[k], size: 11 });
  t.push({ x: SPOT.date.x, y: SPOT.date.y, text: mdy(day), size: 10 });
  return { texts: t, strokes: sig && Array.isArray(sig.strokes) ? sig.strokes : null, box: SPOT.sig };
}
function render(blank, i, day, sig){
  const L = layout(i, day, sig);
  return PDF.overlay(blank, function(g){
    let out = 'q\n' + L.texts.map(function(x){ return 'BT\n0 0 0 rg\n/' + PDF.FONT + ' ' + (x.size * g.k).toFixed(2) + ' Tf\n1 0 0 1 ' + g.X(x.x) + ' ' + g.Y(x.y) + ' Tm\n(' + String(x.text).replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&') + ') Tj\nET\n'; }).join('') + 'Q\n';
    if (L.strokes) {   /* a saved signature: its strokes scaled into the signature line */
      const b = L.box; out += 'q\n0 0 0 RG\n1 w\n1 J\n1 j\n';
      L.strokes.slice(0, 60).forEach(function(st){ const pts = arr(st).filter(function(p){ return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).slice(0, 400); if (pts.length < 2) return;
        out += pts.map(function(p, k){ return g.X(b.x + Math.max(0, Math.min(1, +p[0])) * b.w) + ' ' + g.Y(b.y + (1 - Math.max(0, Math.min(1, +p[1]))) * b.h) + (k ? ' l' : ' m'); }).join('\n') + '\nS\n'; });
      out += 'Q\n';
    }
    return out;
  });
}
/* the base the dated copy is made from: the blank IRS form + GrayCo's details (null = something is missing) */
async function base(){
  const i = await info();
  let access = 'office';
  try { const d = (await _D.docs()).filter(isGrayCoW9)[0]; if (d) access = G().docAccess(d); } catch (e) {}
  return { info: i, access: access, ready: !i.missing.length, missing: i.missing };
}
async function cfg(){ const c = obj(await _D.kvGet(CFG)); const box = obj(c.box); return { layout: /^(auto|2024|2018)$/.test(s(c.layout)) ? s(c.layout) : 'auto', box: isFinite(box.x) && isFinite(box.y) && box.w > 0 && box.h > 0 ? box : null, by: s(c.by), at: s(c.at) }; }
async function cfgSet(b, who){
  const c = { layout: /^(auto|2024|2018)$/.test(s(b && b.layout)) ? s(b.layout) : 'auto', by: s(who && who.email), at: new Date(_D.now()).toISOString() };
  const x = obj(b && b.box); if (['x', 'y', 'w', 'h'].every(function(k){ return isFinite(+x[k]) && +x[k] >= 0 && +x[k] <= 900; }) && +x.w > 0 && +x.h > 0) c.box = { x: +x.x, y: +x.y, w: +x.w, h: +x.h, size: isFinite(+x.size) && +x.size >= 6 && +x.size <= 16 ? +x.size : 10 };
  await _D.kvPut(CFG, c); await _D.kvPut(STATE, {});
  return cfg();
}

/* ── today's filled copy ── */
let MEM = null;   /* { key, buf } — one function instance */
function missingText(m){ return 'GrayCo’s W-9 still needs ' + m.map(function(k){ return { tin: 'the tax ID (EIN)', entity: 'the federal tax classification', address: 'the company address' }[k] || k; }).join(' and ') + ' — an admin or the office enters it once on the W-9 card.'; }
async function dated(o){
  o = o || {};
  const day = today(), b = await base();
  if (!b.ready) return { ok: false, missing: b.missing, error: missingText(b.missing), day: day };
  let blank; try { blank = await _D.blank(); } catch (e) { return { ok: false, error: 'Could not read the blank IRS form (' + clip(e && e.message, 80) + ').', day: day }; }
  let sig = null; try { sig = await _D.signature(); } catch (e) { sig = null; }
  const signed = !!(sig && Array.isArray(sig.strokes) && sig.strokes.length);
  const i = b.info, key = sha([day, sha(blank).slice(0, 16), i.legalName, i.businessName, i.entity, i.street, i.csz, i.tin, i.tinType, signed ? sha(JSON.stringify(sig.strokes)).slice(0, 16) : 'unsigned'].join('|')).slice(0, 40), name = fileName(day);
  const st = obj(await _D.kvGet(STATE));
  if (st.key === key && /^sb:crm-files\//.test(s(st.ref))) {
    const out = { ok: true, day: day, name: name, ref: s(st.ref), access: b.access, signed: signed, base: b };
    if (o.withBuf) out.buf = MEM && MEM.key === key ? MEM.buf : await _D.getRef(st.ref);
    return out;
  }
  let buf; try { buf = render(blank, i, day, signed ? sig : null); }
  catch (e) { return { ok: false, error: 'Could not fill in the W-9 (' + clip(e && e.message, 60) + ').', day: day }; }
  let ref; try { ref = await _D.store(buf, name); } catch (e) { return { ok: false, error: 'Could not keep today’s W-9 (' + clip(e && e.message, 60) + ').', day: day }; }
  MEM = { key: key, buf: buf };
  try { await _D.kvPut(STATE, { key: key, day: day, ref: ref, signed: signed, at: new Date(_D.now()).toISOString() }); } catch (e) {}
  return { ok: true, day: day, name: name, ref: ref, access: b.access, signed: signed, base: b, buf: o.withBuf ? buf : undefined, made: true };
}
/* portal.js aqSend: the e-mail attachment, dated the day it goes out */
async function attachment(){
  const d = await dated({ withBuf: true });
  if (!d.ok) throw new Error(d.missing ? missingText(d.missing) : d.error);
  return { filename: d.name, content: d.buf.toString('base64') };
}
/* a GC / customer portal download of GrayCo's W-9: today's filled copy */
async function portalRef(doc){
  if (!isGrayCoW9(doc)) return { ref: s(doc && doc.ref), name: s(doc && (doc.name || doc.title)) };
  try { const d = await dated(); if (d.ok) return { ref: d.ref, name: d.name, dated: true }; } catch (e) {}
  return { ref: s(doc.ref), name: s(doc.name || doc.title) };
}
function live(d){ return d && !d.removed && d.current !== false; }
function isGrayCoW9(d){ return !!d && live(d) && (s(d.slot) === 'w9' || (!s(d.slot) && !s(d.gen) && s(d.kind) === 'w9')); }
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
    + '<p>Attached is GrayCo Construction Services’ current W-9, dated today' + (o.company && !/@/.test(o.company) ? ' for ' + esc(o.company) + '’s vendor file' : '') + '.</p>'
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
  const day = today(), b = await base().catch(function(){ return null; }), ready = !!(b && b.ready);
  let signed = false; try { const sg = await _D.signature(); signed = !!(sg && arr(sg.strokes).length); } catch (e) {}
  const company = clip(s(o.company) || to, 80), name = fileName(day);
  const subj = s(o.subject) ? (/^re:/i.test(s(o.subject)) ? clip(o.subject, 180) : 'Re: ' + clip(o.subject, 180)) : 'GrayCo Construction Services — W-9';
  const ok = await _D.queue({ id: id, kind: KIND, pid: s(o.pid), jobName: s(o.jobName), pm: null, officeOk: true, to: to, channel: 'email',
    title: '📄 W-9 request — ' + company + ': reply with GrayCo’s W-9 dated ' + nice(day) + (ready ? '' : ' — ⚠️ enter GrayCo’s W-9 details first') + (signed ? '' : ' — ✍️ ' + UNSIGNED),
    subject: subj, html: replyHtml({ contact: o.contact, company: s(o.company) }),
    attachments: [{ kind: ATT, name: name.replace(/\.pdf$/, '') + '.pdf (dated the day it goes out)' }],
    meta: { from: to, company: company, source: s(o.source) || 'manual', emailId: s(o.emailId), reqId: s(o.reqId), quote: clip(o.quote, 200), auto: !!o.auto, by: s(o.by) || 'office', day: day,
      leadId: s(o.leadId), customerId: s(o.customerId), noBase: !ready, missing: b ? b.missing : ['tin'], unsigned: !signed } });
  return ok ? { ok: true, queued: true, id: id, day: day, noBase: !ready, unsigned: !signed } : { ok: false, error: 'Could not put it on ✅ Approvals.' };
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

/* patch GCDOCS: an admin draws GrayCo's signature once (strokes in 0–1 box units); the next W-9 carries it */
async function sigSet(strokes, who){
  const clean = (Array.isArray(strokes) ? strokes : []).slice(0, 60).map(function(x){ return (Array.isArray(x) ? x : []).slice(0, 400).filter(function(p){ return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).map(function(p){ return [Math.round(Math.max(0, Math.min(1, +p[0])) * 1000) / 1000, Math.round(Math.max(0, Math.min(1, +p[1])) * 1000) / 1000]; }); }).filter(function(x){ return x.length > 1; });
  if (clean.length < 1) return { ok: false, error: 'Sign in the box first.' };
  try { await _D.sigPut({ strokes: clean, by: s(who && who.email), at: new Date(_D.now()).toISOString() }); } catch (e) { return { ok: false, error: 'Could not save the signature — try again.' }; }
  try { await _D.kvPut(STATE, {}); } catch (e) {}
  return { ok: true };
}
module.exports = { sigSet, SIG, detect, newPart, queueReply, onInbound, onPortal, dated, attachment, portalRef, base, cfg, cfgSet, canSee, isGrayCoW9, today, mdy, nice, fileName,
  info, infoSet, pub, mask, layout, SPOT, ENTITIES, UNSIGNED, BLANK, missingText,
  KIND, ATT, STATE, CFG, INFO, MISSING, _D, _reset: function(){ MEM = null; BLANK_BUF = null; } };
