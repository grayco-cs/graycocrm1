// netlify/functions/portal-sign.js
// GrayCo — EVERY SIGNATURE IN THE CUSTOMER'S PORTAL, ESTIMATE FOLLOW-UPS, REFERRALS (patch AUTO5).
//
// Owner 10/21: "the job is probably already a job if we send an estimate out anyway … but I do want all signatures
// to be in their portal." "All change orders need a signature." Estimate follow-ups: TEXTS on day 3 and 7 (_lib/estfollow.js),
// ALWAYS an ✅ Approvals card (owner decision 12/13, patch ESTREVIEW). "Contact your PM about our referral program."
//
// The papers waiting for a customer's signature live in ONE shared list, gc_kv "gc_sign_requests" (JSON text,
// changed only through portal.js kvListUpdate, so no save is ever lost). The CRM reads it (patch AUTO5) and does the
// rest on the job: estimate / contract signed → the job is signed, and (patch ESTREVIEW) three ✅ Approvals cards for the
// PM: deposit invoice draft, welcome note, draft schedule from the job type's template (_lib/estkickoff.js — nothing is
// sent or scheduled until approved); change order signed → the CO is approved; the signed copy goes into the job's documents.
//
// STAFF (signed in to the CRM + on gc_staff — the same inline check as every function):
//   POST {action:'request', projectId, kind, refId, title, amount, lines, docRef|url, note, auto}
//        → the paper waits in the customer's portal ("✍️ Papers to sign"); the e-mail asking them to sign waits on
//          ✅ Approvals (estimate / contract: the PM, then an admin; change order / other: the PM). A request the
//          CRM made by itself (auto, e.g. a new change order) shows in the portal only once that e-mail is approved.
//   POST {action:'list', projectId}   → the job's requests (with the e-mail's approval state)
//   POST {action:'void', id}          → take a request back (it leaves the portal)
// PUBLIC (the customer's link code in x-portal-token, or a portal session — exactly like portal.js / selections.js):
//   POST {action:'view'}                                → this ONE job's papers to sign / signed / declined + the PM
//   POST {action:'sign', id, name, agree:true, strokes?} → typed name (+ drawn signature): a signed copy (PDF) goes to
//                                                          the private file storage, the customer gets it at once,
//                                                          the PM an e-mail, the office a to-do
//   POST {action:'decline', id, reason}                 → the PM and the office are told
//   POST {action:'refer', name, phone, email, address, note} → "Refer a friend": a GrayCo lead on the Lead Inbox,
//                                                          assigned to this customer's PM, tagged "Referred by …"
// SCHEDULED: runFollowups() — called by portal-reminders.js every hour.
//
// Env: the portal's (SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY, PORTAL_MAIL_OFF, PORTAL_BASE_URL,
// PORTAL_AUTO_EMAIL), optional EST_FOLLOWUPS_OFF=1.

/* ── GrayCo staff check (the same inline copy every function carries) ───────── */
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const GC_PORTAL_ORIGIN = 'https://portal.grayco-cs.com';
function portalOrigin(){ const v = String(process.env.PORTAL_BASE_URL || '').trim().replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : GC_PORTAL_ORIGIN; }
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
function gcCors(event, methods, extraHeaders){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').concat([portalOrigin()]).map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization' + (extraHeaders ? ', ' + extraHeaders : ''), 'Access-Control-Allow-Methods': methods || 'POST, OPTIONS' };
}
async function gcStaffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const url = sbUrl(), anon = process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON;
  let user = null;
  try { const r = await fetch(url + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + m[1] } }); if (r.ok) user = await r.json(); }
  catch (e) { return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' }; }
  const email = low(user && user.email);
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  let role = null, listed = false, name = '';
  if (svcKey()) {
    try {
      const r = await fetch(url + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email), { headers: keyHeaders(svcKey()) });
      if (r.ok) { listed = true; const rows = await r.json(); const row = Array.isArray(rows) && rows[0]; if (row && row.active !== false) { role = low(row.role || 'staff'); name = s(row.name); } }
    } catch (e) {}
  }
  if (!listed && svcKey()) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD */
  if (!listed) { const env = (process.env.STAFF_EMAILS || '').split(',').map(low).filter(Boolean); if (env.indexOf(email) > -1) role = 'staff'; }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name };
}

const crypto = require('crypto');
try { require('./_lib/brand.js').installResend(); } catch (e) {}   /* every customer e-mail gets the GrayCo shell */
const OFFICE_PHONE = '901-585-0944';
const NOT_ACTIVE = 'This link is not active — call GrayCo ' + OFFICE_PHONE;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const KEY = 'gc_sign_requests', FU_KEY = 'gc_est_followups';
const KINDS = { estimate: 'Estimate', contract: 'Contract', change_order: 'Change order', doc: 'Document' };
/* patch DOCNAMES (owner 12/11): the signed copy is named by the standard (docname-core.js) — "H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf";
   a paper sent with a standard name keeps its type / number / party and gets SIGNED */
function signedName(p, r, at){
  try {
    const DN = require('../../docname-core.js'), sd = DN.parse(r.docName), day = String(at || '').slice(0, 10);
    if (sd && !sd.company) return DN.name({ job: p, type: sd.key, n: sd.n, variant: sd.variant, party: sd.party, ref: sd.ref, form: sd.form, version: sd.version, signed: true, date: day });
    const type = { estimate: 'Estimate', contract: 'Contract', change_order: 'Change Order' }[r.kind] || 'Other';
    const m = r.kind === 'change_order' ? /(?:#|\bno\.?\s*|\border\s+)(\d{1,4})\b/i.exec(String(r.title || '')) : null;
    return DN.name({ job: p, type: type, n: m ? m[1] : '', party: type === 'Other' ? String(r.title || '').slice(0, 50) : '', signed: true, date: day });
  } catch (e) { return ''; }
}
const SIGN_SECS = 3600, MIN_FAIL_MS = 250, DAY = 86400e3;
const FU_DAYS = [2, 5, 10];   /* the OLD e-mail nudges (disabled — runFollowupsMail, kept for the record); the live follow-ups are texts on day 3 and 7 (_lib/estfollow.js) */
const COMMON_CARRIERS = /\b(state\s*farm|allstate|usaa|liberty\s*mutual|nationwide|travelers|progressive|american\s*family|erie\s*insurance|chubb|the\s*hartford|auto[\s-]*owners|safeco|geico|homesite|metlife|amica|tennessee\s*farmers|farmers\s*insurance|farm\s*bureau|shelter\s*insurance|cincinnati\s*insurance|universal\s*property|citizens\s*property|kemper|hippo\s*insurance|foremost|assurant|american\s*strategic|asi\s*insurance|stillwater)\b/gi;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function num(v){ if (v == null || v === '') return NaN; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; }
function money(n){ return Math.round(n * 100) / 100; }
function usd(n){ return (n < 0 ? '−' : '') + '$' + Math.abs(money(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function isJwt(k){ return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(k || '')); }
function keyHeaders(k){ return isJwt(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }; }
function H(extra){ return Object.assign(keyHeaders(svcKey()), { 'Content-Type': 'application/json' }, extra || {}); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function firstName(v){ return s(v).split(/[\s,&]+/)[0] || ''; }
function GN(){ return require('./_lib/greetname.js'); }   /* patch GREETCO: who a message is addressed to (never a split company name) */
function mailOff(){ return process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true'; }
function okEmail(v){ return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(v)); }
function needsApproval(){ return process.env.PORTAL_AUTO_EMAIL !== '1'; }
function core(){ return require('./portal.js')._core; }        /* the approvals list, the office to-dos, the shared-list writer */
function sel(){ return require('./selections.js')._sel; }      /* the signed-copy PDF writer and the input checks (patch SEL) */
function central(iso){ try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (Central)'; } catch (e) { return iso; } }
function wallHour(t){ try { return +new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }) % 24; } catch (e) { return 12; } }

/* ── never the carrier (owner rule: the insurance company's name is never shown to the customer) ── */
function carrierWords(p){
  const out = [];
  ['insCarrier', 'carrier', 'insurer', 'insuranceCompany', 'insuranceCarrier', 'insCompany', 'insuranceCo', 'carrierName'].forEach(function(k){ const v = s(p && p[k]); if (v.length >= 3) out.push(v); });
  return out;
}
function scrubber(p){
  /* patch BIDSITE3 G (owner 11/20): the customer's OWN carrier may show on their papers, their e-mail and the signed PDF — another
     carrier's name (the common list) still reads "your insurance company" (was owner 11/01 CLAIMWORDS: never any carrier) */
  const res = [require('./_lib/owncarrier.js').exceptOwn(COMMON_CARRIERS, carrierWords(p))];
  return function(t){ t = s(t); res.forEach(function(re){ re.lastIndex = 0; t = t.replace(re, 'your insurance company'); }); return t; };
}

/* ── private file storage (crm-files) ── */
function refPath(ref){ const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref)); return m ? m[1] : ''; }
async function signRefs(refs){
  const paths = Array.from(new Set(refs.map(refPath).filter(Boolean))).slice(0, 120), out = {};
  if (!paths.length || !svcKey()) return out;
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: paths }) });
    if (!r.ok) return out;
    (await r.json() || []).forEach(function(x){ const u = s(x && (x.signedURL || x.signedUrl)); if (x && x.path && u && !x.error) out['sb:crm-files/' + x.path] = /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; });
  } catch (e) {}
  return out;
}
async function uploadPdf(buf){
  const hash = crypto.createHash('sha256').update(buf).digest('hex'), path = hash + '.pdf';
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(keyHeaders(svcKey()), { 'Content-Type': 'application/pdf', 'x-upsert': 'true' }), body: buf });
    if (r.ok || r.status === 409) return 'sb:crm-files/' + path;
  } catch (e) {}
  return '';
}

/* ── the link table (gc_portal) and the customer sessions — as portal.js / selections.js ── */
async function tokenRow(token){
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal?select=token,project_id,revoked&token=eq.' + encodeURIComponent(token), { headers: H() });
  if (!r.ok) return null;
  const rows = await r.json(), row = Array.isArray(rows) && rows[0];
  if (!row || typeof row.token !== 'string') return null;
  const a = Buffer.from(row.token), b = Buffer.from(token);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return row;
}
async function sessionLinkRow(sessTok, pid){
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(sessTok)) return null;
  const id = crypto.createHash('sha256').update(sessTok).digest('hex');
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_session?select=kind,links,expires_at,revoked&id=eq.' + id, { headers: H() });
  if (!r.ok) return null;
  const ses = ((await r.json()) || [])[0];
  if (!ses || ses.kind !== 'customer' || ses.revoked === true || Date.parse(ses.expires_at) < Date.now()) return null;
  const links = (Array.isArray(ses.links) ? ses.links : []).map(String).filter(function(x){ return TOKEN_RE.test(x); });
  if (!links.length) return null;
  const q = await fetch(sbUrl() + '/rest/v1/gc_portal?select=token,project_id,revoked&revoked=eq.false&token=in.(' + links.map(function(x){ return '"' + x + '"'; }).join(',') + ')', { headers: H() });
  if (!q.ok) return null;
  const live = (await q.json()) || [];
  return live.find(function(x){ return String(x.project_id) === String(pid); }) || (!pid && live.length === 1 ? live[0] : null);
}
const hits = new Map(), writes = new Map();
const LIMIT = { req: 60, bad: 8, windowMs: 10 * 60e3, writes: 20 };
function ipOf(event){ return s(gcHeader(event, 'x-nf-client-connection-ip') || gcHeader(event, 'x-forwarded-for').split(',')[0] || gcHeader(event, 'client-ip') || 'unknown'); }
function limited(ip){
  const now = Date.now(); let h = hits.get(ip);
  if (!h || now - h.start > LIMIT.windowMs) { h = { start: now, req: 0, bad: 0 }; hits.set(ip, h); }
  h.req++; if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return h.req > LIMIT.req || h.bad >= LIMIT.bad;
}
function noteBad(ip){ const h = hits.get(ip); if (h) h.bad++; }
function tooManyWrites(token){
  const now = Date.now(); let w = writes.get(token);
  if (!w || now - w.start > LIMIT.windowMs) { w = { start: now, n: 0 }; writes.set(token, w); }
  w.n++; if (writes.size > 5000) writes.delete(writes.keys().next().value);
  return w.n > LIMIT.writes;
}

/* ── the job, its PM, its customer ── */
async function jobData(force){ return core().crmData(!!force); }
function pmFull(data, p){
  const name = s(p.pm || p.projectManager || p.pmName);
  if (!name) return null;
  const u = arr(data.users).find(function(x){ return low(x.name) === low(name); }) || {};
  return { name: name, email: low(u.email || p.pmEmail || ''), phone: s(u.phone || u.cell || u.mobile || '') };
}
function custEmail(p){ return s(p.clientEmail || p.customerEmail || p.email); }
function jobTag(p, T){
  const po = s(p.autoPO || p.po);
  return [po ? 'PO ' + po : '', T(p.name), s(p.address || p.jobAddress)].filter(Boolean).join(' · ');
}

/* ── the shared list ── */
async function readReqs(){ const cur = await core().kvListRead(KEY); return cur ? cur.list : null; }
function apprId(r){ return 'appr_sign_' + r.id; }
const SEND_GATE_FROM = '2026-12-14T00:00:00.000Z';   /* patch ESTREVIEW: proposals posted from here on show only after Send is approved */
async function approvals(){
  let l = []; try { const cur = await core().kvListRead(core().AQ_KEY); l = cur ? cur.list : []; } catch (e) { l = []; }
  try { l.__gate = await core().gateGet(null); } catch (e) {}   /* patch ESTPDF: a paper already e-mailed from the CRM shows once its portal approval is given */
  return l;
}
function apprOf(list, r){ return list.find(function(x){ return x && s(x.id) === apprId(r); }) || null; }
/* what the customer sees: a request a person made at once; one the CRM made by itself once its e-mail went out.
   patch ESTSIGN: an ESTIMATE follows the customer's page (portal.js estPaper, the same rule the page uses): shown there = it can be signed; taken away
   = it can not, unless a person asked for the signature after the ✕; not shown (yet) = only when the "please sign" e-mail was approved and sent, a
   person asked for it, or it was posted before SEND_GATE_FROM. Nothing here writes or sends anything. data, p: the CRM's data and the job. */
const UPDATING = 'We\'re updating this estimate. We\'ll send you the new one.', NEWER = 'There is a newer version. Please look at it first.', CLOSED = 'This estimate is closed. Please call GrayCo ' + OFFICE_PHONE + '.';
function stopOf(r, data, p){ if (!r || r.status !== 'pending' || s(r.kind) !== 'estimate' || !s(r.refId)) return ''; try { return core().estStop(data, p, r); } catch (x) { return 'closed'; } }
function visible(r, aq, data, p){ return shown(r, aq, data, p) && !stopOf(r, data, p); }
/* v: the fingerprint of the paper she sees (words, amount, lines, PDF). view() gives it, the page sends it back with the signature; another one now
   = refused. A page from before this has no v: refused when the paper was changed after it was made. */
function paperV(r){ return crypto.createHash('sha256').update(JSON.stringify([s(r.title), r.amount == null ? null : money(num(r.amount)), arr(r.lines), s(r.docRef), s(r.url), arr(r.choices), s(r.note)])).digest('hex').slice(0, 16); }
function sameSeen(r, v){ return s(v) ? s(v) === paperV(r) : s(r.updatedAt || r.createdAt) === s(r.createdAt); }
function shown(r, aq, data, p){
  if (!r || r.status === 'void') return false;
  if (r.status !== 'pending') return true;
  const posted = r.portalOnly === true || r.portalNow === true, a = apprOf(aq || [], r), sent = !!(a && a.status === 'sent');
  const byHand = !posted && r.mailed !== true && !r.auto;
  if (s(r.kind) === 'estimate' && s(r.refId)) {
    let e = { st: 'wait' }; try { e = core().estPaper(data, p, r.refId, aq && aq.__gate); } catch (x) {}
    if (e.st === 'on') return true;
    if (e.st === 'off') return !!e.x && (sent ? s(a.sentAt || a.updatedAt) : byHand ? s(r.createdAt) : '') > e.x;
  }
  if (posted) return s(r.kind) !== 'estimate' || s(r.createdAt) < SEND_GATE_FROM || sent;   /* patch ESTFLOW: posted to the portal at once · patch ESTREVIEW (owner decision 4): a proposal only after its Send is approved */
  if (r.mailed === true) return false;   /* patch ESTPDF: e-mailed by the estimator from the CRM: in the portal with the estimate itself */
  return byHand || !needsApproval() || sent;
}

/* patch PORTALDOCS (owner 12/2): a signature request whose paper was replaced by a newer unsigned-over version (docver-core.js) —
   by a newer request for the same paper (same job + kind/slot), or because the CRM posted a newer version of its document — can no
   longer be signed; the customer sees "This document was replaced — open the new one". A signed one stays (the new one is v2). */
function DV(){ return require('../../docver-core.js'); }
async function replacedMap(data, p, mine){
  try { const dres = core().verDocs ? await core().verDocs(data, p) : null; return DV().resolveReqs(mine, dres); } catch (e) { return {}; }
}

/* ── STAFF: ask for a signature ── */
const ID_RE = /^[A-Za-z0-9_.:-]{1,90}$/;
function cleanLines(v){
  if (!Array.isArray(v)) return [];
  return v.slice(0, 40).map(function(x){
    if (x && typeof x === 'object') return { l: clip(x.l != null ? x.l : x.label, 140), r: clip(x.r != null ? x.r : x.value, 60) };
    return { l: clip(x, 140), r: '' };
  }).filter(function(x){ return x.l; });
}
/* patch SDS: a paper the customer answers line by line — "Chemical & product use consent": Approve / Do not use on each product.
   choices = [{ id, n: name, u: what it is for, c: cautions }] (only on kind 'doc'); the customer's answers come back on signed.picks */
const CHOICE_ID = /^[A-Za-z0-9_-]{1,60}$/;
function cleanChoices(v){
  if (!Array.isArray(v)) return [];
  const seen = {};
  return v.slice(0, 30).map(function(x){ return x && typeof x === 'object' ? { id: s(x.id), n: clip(x.n != null ? x.n : x.name, 100), u: clip(x.u != null ? x.u : x.use, 200), c: clip(x.c != null ? x.c : x.caution, 300) } : null; })
    .filter(function(x){ if (!x || !CHOICE_ID.test(x.id) || !x.n || seen[x.id]) return false; seen[x.id] = 1; return true; });
}
async function request(body, who){
  const pid = s(body.projectId), kind = s(body.kind);
  if (!ID_RE.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  if (!KINDS[kind]) return { status: 400, out: { ok: false, error: 'Unknown paper.' } };
  const title = clip(body.title, 120); if (!title) return { status: 400, out: { ok: false, error: 'The paper needs a title.' } };
  const refId = s(body.refId); if (refId && !ID_RE.test(refId)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const amount = num(body.amount);
  const docRef = refPath(body.docRef) ? s(body.docRef) : '';
  const url = /^https:\/\/[^\s"'<>]{4,500}$/.test(s(body.url)) ? s(body.url) : '';
  const choices = kind === 'doc' ? cleanChoices(body.choices) : [];   /* patch SDS */
  if (kind === 'doc' && Array.isArray(body.choices) && body.choices.length && !choices.length) return { status: 400, out: { ok: false, error: 'The products on the paper could not be read.' } };
  const data = await jobData(true), p = core().findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet — try again in a minute.' } };
  const T = scrubber(p);
  const now = new Date().toISOString();
  const base = 'sr_' + pid + '_' + kind + '_' + (refId || crypto.createHash('sha256').update(title).digest('hex').slice(0, 10));
  let made = null, existing = null;
  const res = await core().kvListUpdate(KEY, function(l){
    const mine = l.filter(function(x){ return s(x.id) === base || s(x.id).indexOf(base + '_v') === 0; });
    const open = mine.find(function(x){ return x.status === 'pending'; });
    if (open) {   /* asked already: the same paper again is the same request (its amount / lines brought up to date) */
      existing = open;
      if (open.portalOnly === true && body.portalOnly !== true) {   /* patch ESTFLOW: the paper the CRM posted to the portal now goes through the usual Send — it stays in the portal, its e-mail waits on ✅ Approvals */
        const up0 = Object.assign({}, open, { title: title, amount: isNaN(amount) ? open.amount : money(amount), lines: cleanLines(body.lines).length ? cleanLines(body.lines) : open.lines, docRef: docRef || open.docRef || '', docName: clip(body.docName, 120) || open.docName, url: url || open.url || '',
          portalOnly: undefined, portalNow: true, auto: body.auto === true, updatedAt: now }, docRef && s(open.docRef) && docRef !== s(open.docRef) ? { supersededRefs: [].concat(open.supersededRefs || [], [open.docRef]).slice(-10) } : {});
        made = up0; existing = null;
        return { list: l.map(function(x){ return s(x.id) === s(open.id) ? up0 : x; }), check: function(l2){ return l2.some(function(x){ return s(x.id) === up0.id && x.updatedAt === now && !x.portalOnly; }); } };
      }
      const same = (isNaN(amount) ? open.amount == null : open.amount === money(amount)) && s(open.title) === title && (!docRef || s(open.docRef) === docRef) && JSON.stringify(open.choices || []) === JSON.stringify(choices);   /* patch ESTPDF: a re-sent PDF replaces the paper's copy · patch SDS: a changed product list too */
      if (same && !(body.portalOnly === true && !open.portalOnly && !open.portalNow)) return null;
      const up = Object.assign({}, open, body.portalOnly === true && !open.portalOnly ? { portalNow: true } : {}, { title: title, amount: isNaN(amount) ? null : money(amount), lines: cleanLines(body.lines), docRef: docRef || open.docRef || '', url: url || open.url || '', updatedAt: now }, choices.length || (open.choices || []).length ? { choices: choices } : {},
        docRef && s(open.docRef) && docRef !== s(open.docRef) ? { docName: clip(body.docName, 120) || open.docName, supersededRefs: [].concat(open.supersededRefs || [], [open.docRef]).slice(-10) } : {});   /* patch ESTPDF */
      existing = up;
      return { list: l.map(function(x){ return s(x.id) === s(open.id) ? up : x; }), check: function(l2){ return l2.some(function(x){ return s(x.id) === up.id && x.updatedAt === now; }); } };
    }
    if (mine.some(function(x){ return x.status === 'signed' && (isNaN(amount) || x.amount === money(amount)); }) && body.again !== true) { existing = mine.find(function(x){ return x.status === 'signed'; }); return null; }
    const id = mine.length ? base + '_v' + (mine.length + 1) : base;
    made = { id: id, pid: pid, kind: kind, refId: refId, title: title, amount: isNaN(amount) ? null : money(amount), lines: cleanLines(body.lines), docRef: docRef, url: url, docName: clip(body.docName, 120),
      choices: choices.length ? choices : undefined,   /* patch SDS */
      note: clip(body.note, 500), auto: body.portalOnly === true ? false : (body.auto === true || body.mailed === true), portalOnly: body.portalOnly === true ? true : undefined, postedBy: body.portalOnly === true ? 'estflow' : undefined,   /* patch ESTFLOW */ mailed: body.mailed === true ? true : undefined, sentAt: body.mailed === true ? (/^\d{4}-\d{2}-\d{2}T/.test(s(body.sentAt)) ? s(body.sentAt) : now) : undefined, sentVia: body.mailed === true ? clip(body.sentVia, 30) : undefined, gateKey: body.mailed === true && kind === 'estimate' && refId ? 'e:' + refId : undefined, status: 'pending', createdBy: s(who.name) || who.email, createdByEmail: who.email, createdAt: now, updatedAt: now };
    return { list: l.concat([made]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id; }); } };
  });
  if (!res.ok) return { status: 503, out: { ok: false, error: 'Could not save it just now — try again.' } };
  const r = made || existing;
  if (!r) return { status: 200, out: { ok: true, nothing: true } };
  if (!made) return { status: 200, out: { ok: true, id: r.id, already: true, status: r.status } };
  if (made.mailed) return { status: 200, out: { ok: true, id: r.id, queued: false, mailed: true } };
  if (made.portalOnly === true) return { status: 200, out: { ok: true, id: r.id, queued: false, portalOnly: true, made: true } };   /* patch ESTFLOW: in the portal; nothing e-mailed or texted (Send / ✅ Approvals does that) */
  if (body.direct === true && kind === 'doc') return { status: 200, out: { ok: true, id: r.id, direct: true, made: true } };   /*DOCAUTO*/   /* patch ESTPDF: the e-mail already went from the estimator; no second "please sign" e-mail */
  /* the e-mail asking the customer to sign → ✅ Approvals (owner rule) */
  let pm = pmFull(data, p); const to = custEmail(p), label = KINDS[kind];
  /* patch ESTIN: a GrayCo-template proposal goes to the job's (or its lead's) PM; no PM → the estimator who owns it; else the admins */
  if (body.estin === true && !pm) { const ld = arr(data.leads).find(function(x){ return s(x.id) && s(x.id) === s(p.leadId || p.fromLeadId); }) || {}; pm = pmFull(data, { pm: ld.pm }) || pmFull(data, { pm: p.estimator || ld.estimator || body.owner }); }
  if (!okEmail(to)) {
    await core().officeTodo('portal_sign_' + r.id, '✍️ Ask ' + (s(p.client) || 'the customer') + ' to sign: ' + label.toLowerCase() + ' — ' + T(p.name),
      'No customer e-mail on file. “' + title + '” waits for their signature in their GrayCo Portal (Home → ✍️ Papers to sign). Call or text them the portal link.');
    return { status: 200, out: { ok: true, id: r.id, queued: false, noEmail: true } };
  }
  const amt = r.amount != null ? '<p style="font-size:15px"><b>' + (kind === 'change_order' ? 'Change to your contract: ' : 'Amount: ') + esc(usd(r.amount)) + '</b></p>' : '';
  const html = '<p>Hi ' + esc(GN().hi(p)) + ',</p><p>' + esc(pm ? pm.name : 'Your Project Manager') + ' sent you ' + (kind === 'change_order' ? 'a change order' : kind === 'doc' ? 'a paper' : 'your ' + label.toLowerCase()) + ' for <b>' + esc(T(p.name)) + '</b>: <b>' + esc(T(title)) + '</b>.</p>' + amt +
    '<p>Please look it over and sign it in your GrayCo Portal — it takes a minute, on your phone or computer.</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + core().LINK_PH + papersHash(r.id) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">Review and sign</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call ' + esc(pm ? pm.name : 'us') + (pm && pm.phone ? ' at ' + esc(pm.phone) : '') + ' or the office at ' + OFFICE_PHONE + '. You get a copy of what you sign.</p>';
  /* patch COASKCARD: the CRM page asks for every new change order's signature by itself, once a minute, from whichever staff browser is open (index.html
     askCOs: auto, no paper attached). Nobody clicked, so it is never "their own click": its e-mail waits on ✅ Approvals (nothing goes to a customer
     without an approval or a staff click) and the portal shows it once that is approved (visible()). A person's own send is unchanged. */
  const byRule = body.auto === true && (body.quiet === true || (kind === 'change_order' && !docRef));   /* quiet: the CRM filed the paper by itself (patch QUIETSIGN) */
  const q = await core().queueApproval({ clickBy: body.estin !== true && !byRule && who && !who.server && (who.email || who.name) ? { name: s(who.name), email: s(who.email) } : undefined,   /* patch APPRTRUST: a person's own send — no approval (CO limits still apply) */
    id: apprId(r), kind: body.estin === true ? 'proposal_send' : (kind === 'estimate' || kind === 'contract' ? 'sign_contract' : 'sign_' + kind), priority: s(body.priority), pid: pid, jobName: T(p.name), pm: pm ? { name: pm.name, email: pm.email } : null, to: to,
    title: body.estin === true && s(body.apprTitle) ? T(clip(body.apprTitle, 120)) : '✍️ ' + label + ' to sign — ' + T(title),
    subject: 'Please review and sign: ' + T(title), html: html, attachments: [{ name: label + ' (in the customer portal)', kind: 'portal' }],
    meta: { signRequestId: r.id, kind: kind, amount: r.amount, refId: refId, fromPm: true, by: who.email } });
  let oc = {}; if (q && core().aqOutcome) { try { oc = await core().aqOutcome(apprId(r)); } catch (e) { oc = {}; } }   /* owner 12/17: the page says what really happened */
  return { status: q ? 200 : 502, out: Object.assign({ ok: !!q, id: r.id, queued: !!q, to: T(p.client) }, oc) };
}
/* patch PORTALFIX2: the customer portal's "✍️ Papers to sign (N)" — how many papers wait for this customer's signature on each job
   (pending, visible to the customer, the current version only: a replaced one never counts). Customer sign requests only — a sub's
   papers live in _lib/subsign.js and never reach this list. */
async function toSignCounts(pids){
  const want = (Array.isArray(pids) ? pids : []).map(s).filter(Boolean).slice(0, 50), out = {}; if (!want.length) return out;
  const data = await jobData(false), l = (await readReqs()) || [], aq = await approvals();
  for (const pid of want) {
    const p = core().findProject(data, pid); if (!p) { out[pid] = 0; continue; }
    const mine = l.filter(function(x){ return s(x.pid) === pid && visible(x, aq, data, p); });
    let rv = {}; try { rv = await replacedMap(data, p, mine); } catch (e) { rv = {}; }
    out[pid] = mine.filter(function(x){ return x.status === 'pending' && !(rv[s(x.id)] && rv[s(x.id)].state === 'replaced'); }).length;
  }
  return out;
}
/* patch PORTALFIX2: a new paper to sign → one push to the customer's installed portal app (_lib/capp.js — only with their consent),
   through the existing path. Never on a weekend (Central), never 7 PM–7 AM (no overnight hold that would land on a Saturday), never in
   ⏸ data-entry mode, only while the "Customer app pushes" automation is on. No e-mail, no text. */
function centralWeekday(ms){ try { return !/^(Sat|Sun)/.test(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short' }).format(new Date(ms))); } catch (e) { return false; } }
async function pushSignNew(pid, ids, opts){
  try {
    const now = opts && opts.now ? +new Date(opts.now) : Date.now();
    if (!centralWeekday(now)) return { skipped: 'weekend' };
    const C = require('./_lib/capp.js'); if (C.isQuiet(now)) return { skipped: 'quiet hours' };
    if (await require('./_lib/pause.js').isPaused()) return { skipped: 'paused' };
    try { if (!(await require('./_lib/automations.js').isOn('customer_app_push'))) return { skipped: 'automation off' }; } catch (e) { return { skipped: 'automation off' }; }
    return await C.onPublished(require('./portal.js')._core, { kind: 'sign_request', id: 'sign:' + (Array.isArray(ids) ? ids : [ids]).map(s).join(','), pid: s(pid) }, { now: now });
  } catch (e) { return { skipped: 'error' }; }
}
/* patch PORTALFIX: the sign e-mail's button opens ✍️ Papers to sign (portal.html: #t=…&go=papers[&paper=<request id>]) — written after
   the {{PORTAL_LINK}} placeholder, so the link the approval / send step puts there keeps it */
function papersHash(id){ const k = s(id).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80); return '&amp;go=papers' + (k ? '&amp;paper=' + k : ''); }
/*DOCAUTO*/ async function requestMany(body, who){
  const pid = s(body.projectId); if (!ID_RE.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  const items = arr(body.items).slice(0, 30), made = [], had = [];
  for (const it of items) {
    if (!it || !refPath(it.docRef)) continue;
    const r = await request({ projectId: pid, kind: 'doc', refId: s(it.refId), title: it.title, docRef: it.docRef, docName: it.docName, note: clip(it.note, 300) || 'Please read it and sign that you got it.', direct: true }, who);
    if (r.out && r.out.made) made.push({ id: r.out.id, title: clip(it.title, 120), docRef: s(it.docRef), docName: clip(it.docName, 120) }); else if (r.out && r.out.ok) had.push(s(r.out.id)); else return { status: r.status, out: r.out };
  }
  if (!made.length) return { status: 200, out: { ok: true, made: 0, already: had.length } };
  const data = await jobData(true), p = core().findProject(data, pid), T = scrubber(p), pm = pmFull(data, p), to = custEmail(p);
  if (body.quiet === true) return { status: 200, out: { ok: true, made: made.length, mailed: false } };
  let pushed = null; try { pushed = await pushSignNew(pid, made.map(function(x){ return x.id; })); } catch (e) {}   /* patch PORTALFIX2 */
  if (!okEmail(to)) {
    await core().officeTodo('portal_sign_many_' + pid + '_' + made[0].id, '✍️ ' + made.length + ' paper' + (made.length === 1 ? '' : 's') + ' to sign in ' + (s(p.client) || 'the customer') + '\'s portal — ' + T(p.name), 'No customer e-mail on file. They wait in their GrayCo Portal (Home → ✍️ Papers to sign): ' + made.map(function(x){ return T(x.title); }).join(', ') + '. Call or text them the portal link.');
    return { status: 200, out: { ok: true, made: made.length, mailed: false, noEmail: true } };
  }
  const html = '<p>Hi ' + esc(GN().hi(p)) + ',</p><p>Your papers for <b>' + esc(T(p.name)) + '</b> are ready in your GrayCo Portal:</p><ul>' + made.map(function(x){ return '<li>' + esc(T(x.title)) + '</li>'; }).join('') + '</ul>' +
    '<p>Please read them and sign — it takes a minute, on your phone or computer. You get a copy of everything you sign.</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + core().LINK_PH + papersHash(made.length === 1 ? made[0].id : '') + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">Review and sign</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call ' + esc(pm ? pm.name : 'us') + (pm && pm.phone ? ' at ' + esc(pm.phone) : '') + ' or the office at ' + OFFICE_PHONE + '.</p>';
  /*DOCAUTO2*/ let atts = [];
  if (body.attach === true) { let tot = 0;
    for (const m of made) { try { const path = refPath(m.docRef); if (!path) continue;
      const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { headers: keyHeaders(svcKey()) }); if (!r.ok) continue;
      const b = Buffer.from(await r.arrayBuffer()); if (tot + b.length > 30 * 1048576) continue; tot += b.length;
      atts.push({ filename: (clip(m.docName || m.title, 110) || 'paper').replace(/[^\w .()#-]+/g, '-') + (/\.pdf$/i.test(m.docName) ? '' : '.pdf'), content: b.toString('base64') }); } catch (e) {} } }
  const sent = await sendFromPm({ to: to, subject: (made.length === 1 ? 'Please review and sign: ' + T(made[0].title) : made.length + ' papers to review and sign'), html: html + (atts.length ? '<p style="font-size:13px;color:#55626F">' + (atts.length === 1 ? 'A copy is attached' : 'Copies are attached') + ' to this e-mail too.</p>' : ''), attachments: atts }, p, pm);
  if (sent.held) return { status: 200, out: { ok: true, made: made.length, mailed: false, held: true, say: HELD_SAY, push: pushed } };   /* patch PORTALFIX */
  return { status: 200, out: { ok: true, made: made.length, mailed: !!sent.ok, mailError: sent.ok ? '' : sent.error } };
}
async function listFor(pid){
  const l = await readReqs(); if (!l) return { status: 503, out: { ok: false, error: 'Could not read the list just now.' } };
  const aq = await approvals(); let data = null; try { data = await jobData(false); } catch (e) {} const p = data ? core().findProject(data, pid) : null;   /* patch ESTSIGN */
  return { status: 200, out: { ok: true, items: l.filter(function(x){ return s(x.pid) === pid; }).map(function(x){ const a = apprOf(aq, x); return Object.assign({}, x, { email: a ? { status: a.status, step: a.step, sentAt: a.sentAt || '' } : null, inPortal: visible(x, aq, data, p) }); }) } };
}
async function voidReq(id, who){
  if (!ID_RE.test(id)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const now = new Date().toISOString(); let hit = null;
  const res = await core().kvListUpdate(KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === id; }); if (!x) return { list: null, result: 'missing' };
    if (x.status !== 'pending') return { list: null, result: x.status };
    hit = x;
    return { list: l.map(function(y){ return s(y.id) === id ? Object.assign({}, y, { status: 'void', voidBy: s(who.name) || who.email, voidAt: now, updatedAt: now }) : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === id && y.status === 'void'; }); }, result: 'ok' };
  });
  if (!res.ok) return { status: 503, out: { ok: false, error: 'Could not save it just now.' } };
  if (res.result !== 'ok') return { status: res.result === 'missing' ? 404 : 409, out: { ok: false, error: res.result === 'missing' ? 'Not found.' : 'It is already ' + res.result + '.' } };
  /* its e-mail, if still waiting, is taken off the approvals list too */
  try { await core().kvListUpdate(core().AQ_KEY, function(l){ const a = l.find(function(x){ return s(x.id) === 'appr_sign_' + id && (x.status === 'waiting' || x.status === 'sending'); }); if (!a) return null; return { list: l.map(function(x){ return x === a ? Object.assign({}, x, { status: 'rejected', rejectedBy: s(who.name) || who.email, rejectedAt: now, reason: 'Signature request taken back', updatedAt: now }) : x; }), check: function(l2){ return l2.some(function(x){ return s(x.id) === a.id && x.status === 'rejected'; }); } }; }); } catch (e) {}
  return { status: 200, out: { ok: true, id: hit.id } };
}

/* patch SIGNBOTH: the PM posted the customer's HAND-SIGNED copy in the job's documents and the CRM read it as signed (or the PM said
   "✓ Yes, it is signed") — the open portal request for that paper is marked signed by that copy (signed.via 'paper'), so the portal
   never asks the customer to sign it again and shows the signed copy. Staff only. Nothing is sent to anyone (no e-mail, no text). */
async function paperSignedAct(body, who){
  const PSG = require('./_lib/papersigned.js');
  const pid = s(body.projectId), key = PSG.keyOf(body.key), ref = s(body.docRef);
  if (!ID_RE.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  if (ref && !refPath(ref)) return { status: 400, out: { ok: false, error: 'Bad file.' } };
  const amt = num(body.amount), at = new Date().toISOString(), marked = [];
  const res = await core().kvListUpdate(KEY, function(l){
    let open = l.filter(function(x){ return s(x.pid) === pid && x.status === 'pending' && PSG.reqKey(x) === key; });
    if (open.length > 1 && isFinite(amt) && amt > 0) { const same = open.filter(function(x){ return Math.abs(num(x.amount) - amt) < 1; }); if (same.length) open = same; }
    if (!open.length) return { list: null, result: 'none' };
    const ids = {}; open.forEach(function(x){ ids[s(x.id)] = 1; marked.push(s(x.id)); });
    const signed = { via: 'paper', name: 'Signed paper copy', at: at, docRef: ref, docName: clip(body.docName, 140), docId: clip(body.docId, 80), sigId: 'paper_' + clip(body.docId || at, 60), postedBy: clip(s(who.name) || who.email, 80) };
    return { list: l.map(function(y){ return ids[s(y.id)] ? Object.assign({}, y, { status: 'signed', signed: signed, updatedAt: at }) : y; }), check: function(l2){ return l2.some(function(y){ return ids[s(y.id)] && y.status === 'signed'; }); }, result: 'ok' };
  });
  if (!res.ok) return { status: 503, out: { ok: false, error: 'Could not save it just now.' } };
  return { status: 200, out: { ok: true, marked: res.result === 'ok' ? marked : [] } };
}

/* ── PUBLIC: the customer's view ── */
/* LEGAL2-patch: the job's state (TN default, MS / AR from the address) so the portal shows the right Notice of Cancellation */
function legalState(p){ const a = s(p && (p.state || p.address)); let m; if ((m = /\b(MS|AR|TN)\b\.?,?\s*\d{5}/.exec(a)) || (m = /,\s*(MS|AR|TN)\b/.exec(a))) return m[1]; if (/mississippi/i.test(a)) return 'MS'; if (/arkansas/i.test(a)) return 'AR'; return 'TN'; }
async function view(pid){
  const data = await jobData(false), p = core().findProject(data, pid);
  if (!p) return null;
  const T = scrubber(p), l = (await readReqs()) || [], aq = await approvals();
  const mine = l.filter(function(x){ return s(x.pid) === pid && shown(x, aq, data, p); });
  const rv = await replacedMap(data, p, mine);   /* patch PORTALDOCS */
  const refs = []; mine.forEach(function(x){ if (refPath(x.docRef)) refs.push(x.docRef); if (x.signed && refPath(x.signed.docRef)) refs.push(x.signed.docRef); });
  const signed = await signRefs(refs);
  const pm = pmFull(data, p) || { name: '', phone: '', email: '' };
  const items = mine.sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }).map(function(x){
    const rp = rv[s(x.id)] || null, gone = !!(rp && rp.state === 'replaced'), stop = gone ? '' : stopOf(x, data, p);   /* patch ESTSIGN: read, not signed */   /* patch PORTALDOCS: a replaced paper — no document, no signing, a pointer to the new one */
    return { id: s(x.id), v: paperV(x), why: stop || undefined, kind: x.kind, label: KINDS[x.kind] || 'Document', title: T(DV().portalTitle(x.title, rp && !gone ? { state: rp.state, version: rp.version, isNew: rp.isNew, versioned: true, signed: { at: rp.signedAt } } : null)), amount: x.amount != null ? money(x.amount) : null,
      lines: arr(x.lines).map(function(y){ return { l: T(y.l), r: T(y.r) }; }), doc: gone ? '' : (signed[x.docRef] || (x.url && !refPath(x.docRef) ? x.url : '')),
      replaced: gone ? { at: s(rp.at), to: rp.to ? { id: s(rp.to.id), title: T(rp.to.title), version: rp.to.version || 0, doc: rp.to.doc === true } : null } : undefined,
      status: gone ? 'replaced' : stop ? 'stopped' : x.status, at: s(x.createdAt), signed: x.status === 'signed' && x.signed ? { name: clip(x.signed.name, 80), at: s(x.signed.at), url: signed[x.signed.docRef] || '' } : null,
      declined: x.status === 'declined' && x.declined ? { at: s(x.declined.at) } : null,
      choices: arr(x.choices).length ? arr(x.choices).map(function(c){ return { id: s(c.id), n: T(c.n), u: T(c.u), c: T(c.c), pick: x.status === 'signed' && x.signed && x.signed.picks ? (x.signed.picks[s(c.id)] || '') : '' }; }) : undefined,   /* patch SDS */
      note: arr(x.choices).length ? T(x.note) : undefined,
      sms: (x.kind === 'contract' || x.kind === 'estimate') && x.status === 'pending' ? { phone: require('./_lib/sms.js').tidy(p.clientPhone || p.phone || p.customerPhone || '') } : null };   /* patch SMSCONSENT */
  });
  return { ok: true, job: { name: T(p.name), state: legalState(p), group: /commercial|tenant|government|bid/i.test(s(p.type || p.jobType)) ? 'commercial' : 'residential', address: s(p.address) }, items: items,   /* LEGAL2-patch */ pm: { name: clip(pm.name, 60), phone: clip(pm.phone, 40) }, office: OFFICE_PHONE };
}

/* ── the signed copy ── */
function signedCopyPdf(o){
  const b = [{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'p', text: o.label + ' — signed', bold: true, size: 12 }, { t: 'gap', h: 4 },
    { t: 'p', text: 'Job: ' + o.job }, o.address ? { t: 'p', text: 'Address: ' + o.address } : null, o.po ? { t: 'p', text: 'PO: ' + o.po } : null, { t: 'p', text: 'Customer: ' + o.customer }, { t: 'gap', h: 6 },
    { t: 'h', text: o.title }];
  if (o.choices && o.choices.length) {   /* patch SDS: each product and the customer's own answer */
    o.choices.forEach(function(c){ const v = (o.picks || {})[c.id]; b.push({ t: 'row', left: c.n, right: v === 'yes' ? '[X] Approve   [  ] Do not use' : v === 'no' ? '[  ] Approve   [X] Do not use' : '(no answer)' }); if (c.u) b.push({ t: 'p', text: 'For: ' + c.u, size: 9, muted: true }); });
    b.push({ t: 'p', text: 'Sensitivities / notes: ' + (o.sens || '(none given)'), size: 10 });
    b.push({ t: 'p', text: 'Typical information — the product\'s own label and Safety Data Sheet govern its use. Products marked "Do not use" will not be used.', size: 9, muted: true });
  } else o.lines.forEach(function(x){ b.push({ t: 'row', left: x.l, right: x.r }); });
  if (o.amount != null) b.push({ t: 'row', left: o.kind === 'change_order' ? 'Change to the contract price' : 'Amount', right: usd(o.amount) });
  if (o.docName) b.push({ t: 'p', text: 'Document: ' + o.docName + ' (in the GrayCo Portal with this record)', size: 9, muted: true });
  b.push({ t: 'gap', h: 10 });
  b.push({ t: 'p', text: o.kind === 'change_order'
    ? 'I approve this change order. The work and the change to the contract price shown above are added to my contract with GrayCo Construction Services.'
    : o.kind === 'doc' && o.choices && o.choices.length ? 'I reviewed the products listed above. GrayCo may use the products I marked Approve; it will not use the products I marked Do not use.'
    : o.kind === 'doc' ? 'I reviewed this document and I sign it.'
    : 'I accept this ' + o.label.toLowerCase() + ' for the work and the price shown above, and I authorize GrayCo Construction Services to schedule and do the work. I understand a change to the scope or the price needs a signed change order.' });
  b.push({ t: 'p', text: 'Warranty: 5 years on roofing and insurance work, 1 year on all other work, from substantial completion, as stated on the warranty certificate.', size: 9, muted: true });
  if (o.esign) b.push({ t: 'p', text: 'Electronic records: the signer agreed to do business electronically (E-SIGN / UETA disclosure, version ' + (o.esign.version || '') + ') before signing.', size: 9, muted: true });   /* LEGAL2-patch */
  if (o.acks && o.acks.op) b.push({ t: 'p', text: '[X]  The signer acknowledged the Cancellation / Overhead & Profit (Liquidated Damages) paragraph.', size: 9 });   /* patch RISKTESTS */
  if (o.acks && o.acks.emergencyPay) b.push({ t: 'p', text: '[X]  The signer acknowledged the Emergency and mitigation services payment paragraph: they are responsible for payment for emergency and mitigation services GrayCo performs, regardless of insurance coverage or the outcome of the claim.', size: 9 });
  if (o.cancel) b.push({ t: 'p', text: 'Notice of Cancellation: the signer confirmed receiving the Notice of Cancellation (' + o.cancel.state + ') and the explanation of the right to cancel. Form rev. 10/26/2026.', size: 9, muted: true });
  if (o.sms || o.smsM) {   /* patch SMSCONSENT + SMSC2: two separate boxes, each shown ticked or not */
    const SCx = require('./_lib/smsconsent.js'), so = o.sms || o.smsM;
    b.push({ t: 'gap', h: 6 }, { t: 'h', text: 'Text messages' }, { t: 'p', text: 'Mobile number for texts: ' + (so.phone ? require('./_lib/sms.js').tidy(so.phone) : '(none given)') });
    if (o.sms) b.push({ t: 'p', text: (o.sms.status === 'yes' ? '[X]  ' : '[  ]  ') + 'Job texts: ' + SCx.CONSENT_TEXT, size: 9 },
      { t: 'p', text: o.sms.status === 'yes' ? 'The customer ticked this box themselves.' : 'The customer did not tick this box — GrayCo will not send them job text messages.', size: 9, muted: true });
    if (o.smsM) b.push({ t: 'p', text: (o.smsM.status === 'yes' ? '[X]  ' : '[  ]  ') + 'Offers (optional, separate): ' + SCx.MARKETING_TEXT, size: 9 },
      { t: 'p', text: o.smsM.status === 'yes' ? 'The customer ticked this box themselves.' : 'The customer did not tick this box — GrayCo will not send them promotional text messages.', size: 9, muted: true });
  }
  b.push({ t: 'gap', h: 6 }, { t: 'h', text: 'Signature' }, { t: 'sig', strokes: o.strokes, name: o.name });
  b.push({ t: 'p', text: 'Signed by: ' + o.name + (o.strokes && o.strokes.length ? ' (typed name and drawn signature)' : ' (typed name — accepted electronically)') });
  b.push({ t: 'p', text: 'Date and time: ' + central(o.at) }, { t: 'p', text: 'Signed in the GrayCo customer portal from address ' + o.ip + ' · reference ' + o.ref, size: 9, muted: true });
  b.push({ t: 'gap', h: 10 }, { t: 'p', text: 'GrayCo customer portal · portal.grayco-cs.com', size: 9, muted: true } /* patch LOGO2: the company block is in the header */);
  return sel().buildPdf(b.filter(Boolean));
}
async function resend(o){
  const key = s(process.env.RESEND_API_KEY);
  if (!key || mailOff() || !okEmail(o.to)) return { ok: false, skipped: true };
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ from: o.from || 'GrayCo Construction Services Portal <portal@grayco-cs.com>', reply_to: o.replyTo || (s(process.env.REPLY_TO_ADMIN) || 'replies@grayco-cs.com'), to: [o.to],
        subject: require('./_lib/mailtag.js').tag(o.subject, [o.to], o.area || 'portal signed'), html: o.html }, o.attachments ? { attachments: o.attachments } : {})) });
    if (await pausedAnswer(r)) return { ok: false, held: true, status: r.status };   /* patch PORTALFIX */
    return { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false }; }
}
function shell(title, body){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E"><div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center;font-size:18px;font-weight:bold">' + esc(title) + '</div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px;font-size:15px;line-height:1.5">' + body + '</div></div>';
}

/* ── PUBLIC: sign / decline ── */
async function sign(event, pid, body){
  const id = s(body.id); if (!ID_RE.test(id)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const name = sel().cleanName(body.name);
  if (!name) return { status: 400, out: { ok: false, error: 'Please type your full name (letters only) to sign.' } };
  if (body.agree !== true) return { status: 400, out: { ok: false, error: 'Please tick the box to agree.' } };
  /* LEGAL2-patch: E-SIGN / UETA — nothing is signed until the customer agreed to do business electronically */
  if (!body.esignConsent || body.esignConsent.agree !== true) return { status: 400, out: { ok: false, error: 'Please tick the box to agree to do business electronically, then sign.' } };
  const esignC = { agree: true, at: new Date().toISOString(), version: clip(body.esignConsent.version, 20), consentAt: clip(body.esignConsent.at, 40) };
  const cancelC = body.cancelNotice && body.cancelNotice.ack === true ? { ack: true, state: clip(body.cancelNotice.state, 2) } : null;
  const cs = sel().cleanStrokes(body.strokes); if (!cs.ok) return { status: 400, out: { ok: false, error: 'The drawn signature could not be read — clear it and sign again.' } };
  const data = await jobData(true), p = core().findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, error: NOT_ACTIVE } };
  const l = await readReqs(); if (!l) return { status: 503, out: { ok: false, error: 'We could not save it just now. Please try again in a minute.' } };
  const aq = await approvals();
  const r = l.find(function(x){ return s(x.id) === id && s(x.pid) === pid && shown(x, aq, data, p); });
  if (!r) return { status: 404, out: { ok: false, error: 'That paper is not on your job.' } };
  const stop = stopOf(r, data, p); if (stop) return { status: 409, out: { ok: false, newer: true, error: stop === 'changed' ? UPDATING : CLOSED } };
  if (r.status !== 'pending') return { status: 409, out: { ok: false, error: r.status === 'signed' ? 'You already signed this one.' : 'This paper does not need your signature any more.' } };
  if (!sameSeen(r, body.v)) return { status: 409, out: { ok: false, newer: true, error: NEWER } };
  {   /* patch PORTALDOCS: never sign a replaced version */
    const rv = await replacedMap(data, p, l.filter(function(x){ return s(x.pid) === pid && visible(x, aq, data, p); }));
    const rp = rv[s(r.id)];
    if (rp && rp.state === 'replaced') return { status: 409, out: { ok: false, replaced: true, to: rp.to ? { id: s(rp.to.id), doc: rp.to.doc === true } : null, error: 'This document was replaced — open the new one.' } };
  }
  /* patch RISKTESTS: the Work Authorization and the Direction to Pay carry their own acknowledgements (portal.html OWNER4 / OPCLAUSE) —
     checked here too, and kept with the signature and on the signed copy (a page that did not send them cannot sign) */
  const isDtp = /direction to pay/i.test(s(r.title)) || /^dtp_/.test(s(r.refId)), isWa = /work authori[sz]ation/i.test(s(r.title)) || /^workauth_/.test(s(r.refId));
  if ((isDtp || isWa) && body.emergencyPayAck !== true) return { status: 400, out: { ok: false, error: 'Please tick the box to acknowledge the Emergency and mitigation services payment paragraph (refresh the page if you do not see it).' } };
  if (isDtp && body.opAck !== true) return { status: 400, out: { ok: false, error: 'Please tick the box to acknowledge the Cancellation / Overhead & Profit paragraph (refresh the page if you do not see it).' } };
  const acks = isDtp || isWa ? Object.assign({ emergencyPay: true }, isDtp ? { op: true } : {}) : null;
  /* patch SDS: a paper with products — an answer (Approve = yes / Do not use = no) for EVERY product, and the sensitivities note */
  const chs = arr(r.choices); let picks = null, sens = '';
  if (chs.length) {
    const got = body.picks && typeof body.picks === 'object' && !Array.isArray(body.picks) ? body.picks : {};
    picks = {};
    for (const c of chs) { const v = s(got[s(c.id)]); if (v !== 'yes' && v !== 'no') return { status: 400, out: { ok: false, error: 'Please choose Approve or Do not use for every product.' } }; picks[s(c.id)] = v; }
    sens = cleanText(body.sens, 500);
  }
  /* patch SMSCONSENT: the text-message box on a contract / estimate — its own tick, never part of the agreement */
  const SC = require('./_lib/smsconsent.js'); let smsC = null;
  if ((r.kind === 'contract' || r.kind === 'estimate') && body.smsConsent && typeof body.smsConsent === 'object') {
    const ph = SC.phone10(body.smsConsent.phone), yes = body.smsConsent.agree === true;
    if (yes && ph.length !== 10) return { status: 400, out: { ok: false, error: 'Please enter the 10-digit mobile number for texts, or leave the text-message box unticked.' } };
    smsC = { status: yes ? 'yes' : 'no', at: new Date().toISOString(), via: 'contract', phone: ph.length === 10 ? ph : '' };
  }
  /* patch SMSC2: the separate, optional OFFERS box (promotional texts) — its own tick, its own record (smsMarketing) */
  let smsM = null;
  if ((r.kind === 'contract' || r.kind === 'estimate') && body.smsMarketing && typeof body.smsMarketing === 'object') {
    const ph = SC.phone10(body.smsMarketing.phone), yes = body.smsMarketing.agree === true;
    if (yes && ph.length !== 10) return { status: 400, out: { ok: false, error: 'Please enter the 10-digit mobile number for texts, or leave the offers box unticked.' } };
    smsM = { status: yes ? 'yes' : 'no', at: new Date().toISOString(), via: 'contract', phone: ph.length === 10 ? ph : '' };
  }
  const T = scrubber(p), ip = ipOf(event), at = new Date().toISOString(), sigId = 'ps_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const label = KINDS[r.kind] || 'Document', customer = s(p.client || p.clientName || p.customer) || name;
  const pdf = signedCopyPdf({ kind: r.kind, label: label, job: T(p.name), address: s(p.address), po: s(p.autoPO || p.po), customer: customer, title: T(r.title), lines: arr(r.lines).map(function(y){ return { l: T(y.l), r: T(y.r) }; }),
    amount: r.amount, docName: T(r.docName), name: name, strokes: cs.strokes, at: at, ip: ip, ref: sigId, sms: smsC, smsM: smsM, esign: esignC, cancel: cancelC, acks: acks,
    choices: chs.map(function(c){ return { id: s(c.id), n: T(c.n), u: T(c.u) }; }), picks: picks, sens: sens });   /* patch SDS */
  const docRef = await uploadPdf(pdf);
  const docName = signedName(p, r, at) || ('Signed ' + label.toLowerCase() + ' — ' + clip(T(r.title), 60).replace(/[\\/:*?"<>|]+/g, '-') + ' — ' + at.slice(0, 10) + '.pdf');   /* patch DOCNAMES */
  const signedRec = { name: name, at: at, ip: clip(ip, 60), ua: clip(gcHeader(event, 'user-agent'), 160), drawn: cs.strokes.length > 0, docRef: docRef, docName: docName, sigId: sigId };
  signedRec.esign = esignC; if (cancelC) signedRec.cancelNotice = cancelC;   /* LEGAL2-patch */
  if (acks) signedRec.acks = acks;   /* patch RISKTESTS */
  if (smsC) signedRec.smsConsent = smsC;   /* patch SMSCONSENT */
  if (smsM) signedRec.smsMarketing = smsM;   /* patch SMSC2 */
  if (picks) { signedRec.picks = picks; signedRec.sens = sens; }   /* patch SDS */
  const res = await core().kvListUpdate(KEY, function(cur){
    const x = cur.find(function(y){ return s(y.id) === id; });
    if (!x || x.status !== 'pending') return { list: null, result: 'conflict' };
    if (paperV(x) !== paperV(r)) return { list: null, result: 'newer' };
    return { list: cur.map(function(y){ return s(y.id) === id ? Object.assign({}, y, { status: 'signed', signed: signedRec, updatedAt: at }) : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === id && y.status === 'signed' && y.signed && y.signed.sigId === sigId; }); }, result: 'ok' };
  });
  if (!res.ok) return { status: 503, out: { ok: false, error: 'We could not save it just now. Please try again in a minute, or call GrayCo ' + OFFICE_PHONE + '.' } };
  if (res.result === 'conflict') return { status: 409, out: { ok: false, error: 'This was already done — reload the page.' } };
  if (res.result === 'newer') return { status: 409, out: { ok: false, newer: true, error: NEWER } };
  /* patch SMSCONSENT: the answer is enforced at once (the SMS state); the CRM also writes it onto the job and the customer when it applies this signature */
  if (smsC) { try { await SC.record(smsC, [p.clientPhone, p.phone, p.customerPhone]); } catch (e) {} }
  if (smsM) { try { await SC.record(smsM, [p.clientPhone, p.phone, p.customerPhone], 'marketing'); } catch (e) {} }   /* patch SMSC2 */
  /* patch ESTREVIEW (owner decision 3): an estimate / contract signed → deposit invoice draft + welcome note + draft schedule, three
     ✅ Approvals cards for the PM (nothing sent or scheduled until approved; made in data-entry mode too) — _lib/estkickoff.js */
  if (r.kind === 'estimate' || r.kind === 'contract') { try { await require('./_lib/estkickoff.js').onSigned({ data: data, p: p, r: r, at: at }); } catch (e) { try { console.log('[portal-sign] kickoff cards: ' + (e && e.message)); } catch (x) {} } }
  /* patch GCDOCS: a signed proposal → COI request to OUR insurer, W-9 in this customer's portal, schedule of values draft (once per job) */
  if (r.kind === 'estimate' || r.kind === 'contract') { try { await require('./_lib/gcdocs.js').trigger({ data: data, p: p, why: 'proposal_signed' }); } catch (e) { try { console.log('[portal-sign] gc paperwork: ' + (e && e.message)); } catch (x) {} } }
  /* tell the people: the office (a to-do), the PM (an e-mail), the customer (their copy, at once — owner rule) */
  const pm = pmFull(data, p), jobName = T(p.name) || 'the job';
  const refused = picks ? chs.filter(function(c){ return picks[s(c.id)] === 'no'; }).map(function(c){ return T(c.n); }) : [];   /* patch SDS */
  const pickLine = picks ? ' Products: ' + (refused.length ? 'DO NOT USE — ' + refused.join(', ') + '.' : 'all approved.') + (sens ? ' Sensitivities: “' + sens + '”.' : '') : '';
  try { await core().officeTodo('portal_signed_' + sigId, '✍️ ' + name + ' signed the ' + label.toLowerCase() + ' — ' + jobName,
    '“' + T(r.title) + '”' + (r.amount != null ? ' (' + usd(r.amount) + ')' : '') + ' — signed in the customer portal ' + central(at) + (pm ? '. PM: ' + pm.name : '') + '. The signed copy is in the job\'s documents.' + (r.kind === 'estimate' || r.kind === 'contract' ? ' The job moves to Signed: the schedule and the deposit invoice are drafted for approval.' : '') + pickLine); } catch (e) {}
  let pmMail = { ok: false }, custMail = { ok: false };
  const NMR = require('./_lib/nomoney.js'), pmNM = !!pm && !NMR.seesPrices({ ok: true, email: pm.email }, data), forPm = x => pmNM ? NMR.scrub(T(x)) : T(x);   /* patch UPDNOMONEY: an Assistant PM who runs the job, or a title the CRM does not know, reads who signed what, no amount, not in the paper's name either (by role) */
  if (pm && okEmail(pm.email)) pmMail = await resend({ to: pm.email, from: 'GrayCo CRM <office@grayco-cs.com>', subject: 'Signed: ' + label + ' — ' + jobTag(p, T), area: 'area:Portal',
    html: shell(jobName, '<p>' + esc(name) + ' signed the ' + esc(label.toLowerCase()) + ' <b>' + esc(forPm(r.title)) + '</b>' + (r.amount != null && !pmNM ? ' (' + esc(usd(r.amount)) + ')' : '') + ' in the customer portal (' + esc(central(at)) + ').</p>' + (pickLine ? '<p><b>' + esc(forPm(pickLine.trim())) + '</b></p>' : '') + '<p>The signed copy is in the job\'s documents in the CRM.</p>') });
  /* patch BULKSIGN: the PM's GrayCo text — weekdays; a weekend / Monday before 8 AM waits to Monday 8 AM Central (_lib/signtext.js) */
  let pmText = null;
  if (pm && okEmail(pm.email)) { try { const base = r.kind === 'contract' || r.kind === 'estimate'; const c0 = num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount);
    pmText = await require('./_lib/signtext.js').pmSigned({ id: sigId, pid: pid, job: T(p.name), customer: name, kind: r.kind, label: label, title: forPm(r.title), amount: pmNM ? null : r.amount,
      contract: pmNM ? 0 : base && r.amount != null && r.amount > 0 ? r.amount : (c0 > 0 ? c0 : 0), pm: { name: pm.name, email: pm.email } }); } catch (e) { pmText = { error: true }; } }
  const to = custEmail(p);
  if (okEmail(to)) custMail = await require('./_lib/golive.js').auto('signed_copy', () => resend({ to: to, replyTo: pm && /@grayco-cs\.com$/i.test(pm.email) ? pm.email : '', subject: 'Your signed ' + label.toLowerCase() + ' — ' + jobTag(p, T),
    html: shell(jobName, '<p>Hi ' + esc(GN().hi(p)) + ',</p><p>Thank you! You signed <b>' + esc(T(r.title)) + '</b> in your GrayCo Portal. Your copy is attached and is always in your portal.</p><p>Questions? Call ' + esc(pm ? pm.name : 'us') + (pm && pm.phone ? ' at ' + esc(pm.phone) : '') + ' or the office at ' + OFFICE_PHONE + '.</p>'),
    attachments: [{ filename: docName.replace(/[^\w .()-]+/g, '-'), content: pdf.toString('base64') }] }), { pid: p.id, jobName: jobName });   /* patch GOLIVE2 JANUARY: in January the signed copy is a ✅ Approvals card */
  return { status: 200, out: { ok: true, ref: sigId, copy: !!docRef, emailed: !!custMail.ok && !custMail.january, pmTold: !!pmMail.ok, pmText: pmText ? (pmText.sent ? 'sent' : pmText.held ? 'held' : pmText.already ? 'already' : 'no') : 'no' } };
}
async function decline(event, pid, body){
  const id = s(body.id); if (!ID_RE.test(id)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const reason = clip(String(body.reason || '').replace(/[\u0000-\u001f\u007f<>]/g, ' '), 500);
  const data = await jobData(true), p = core().findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, error: NOT_ACTIVE } };
  const aq = await approvals(), l = await readReqs();
  if (!l) return { status: 503, out: { ok: false, error: 'We could not save it just now. Please try again in a minute.' } };
  const r = l.find(function(x){ return s(x.id) === id && s(x.pid) === pid && shown(x, aq, data, p); });
  if (!r) return { status: 404, out: { ok: false, error: 'That paper is not on your job.' } };
  if (r.kind === 'change_order' && reason.replace(/[^A-Za-z0-9]/g, '').length < 3) return { status: 400, out: { ok: false, needReason: true, error: 'Please tell your Project Manager why in a few words, then send.' } };   /* patch PORTALPAY: declining a change order asks for a short reason */
  const at = new Date().toISOString();
  const res = await core().kvListUpdate(KEY, function(cur){
    const x = cur.find(function(y){ return s(y.id) === id; });
    if (!x || x.status !== 'pending') return { list: null, result: 'conflict' };
    return { list: cur.map(function(y){ return s(y.id) === id ? Object.assign({}, y, { status: 'declined', declined: { at: at, reason: reason, ip: clip(ipOf(event), 60) }, updatedAt: at }) : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === id && y.status === 'declined'; }); }, result: 'ok' };
  });
  if (!res.ok) return { status: 503, out: { ok: false, error: 'We could not save it just now. Please try again in a minute.' } };
  if (res.result === 'conflict') return { status: 409, out: { ok: false, error: 'This was already done — reload the page.' } };
  const T = scrubber(p), pm = pmFull(data, p), label = KINDS[r.kind] || 'Document';
  try { await core().officeTodo('portal_declined_' + id, '↩️ ' + (s(p.client) || 'The customer') + ' did not sign the ' + label.toLowerCase() + ' — ' + T(p.name), '“' + T(r.title) + '”' + (reason ? ' — their note: “' + reason + '”' : '') + '. Call them' + (pm ? ' (PM: ' + pm.name + ')' : '') + '.'); } catch (e) {}
  if (reason) { try { await require('./_lib/portalsaid.js').said(p, '↩️ I did not sign “' + T(r.title) + '”: ' + reason, {}); } catch (e) {} }   /* patch PORTALREPLY */
  if (pm && okEmail(pm.email)) await resend({ to: pm.email, from: 'GrayCo CRM <office@grayco-cs.com>', subject: 'Not signed: ' + label + ' — ' + jobTag(p, T), area: 'area:Portal',
    html: shell(T(p.name), '<p>' + esc(s(p.client) || 'The customer') + ' chose not to sign <b>' + esc(T(r.title)) + '</b> in the portal.</p>' + (reason ? '<p>Their note: “' + esc(reason) + '”</p>' : '') + '<p>Give them a call.</p>') });
  return { status: 200, out: { ok: true } };
}

/* ── PUBLIC: refer a friend (owner: "contact your PM about our referral program") ── */
function cleanText(v, n){ return clip(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' '), n); }
/* patch REALTORREF / REFTEXT: may this viewer refer, and as whom → { off } | { kind, me: a realtor | null, name: the customer on the job } */
async function refGate(event, pid, body){
  try {
    const C = core(), PSW = require('./_lib/portalshow.js'), d1 = await C.crmData(false), p1 = C.findProject(d1, pid); if (!p1) return { kind: '', me: null, name: '' };
    const w1 = await require('./_lib/portaldef.js').forEvent(C, event, d1, p1, body), kind = PSW.referralFor(w1);
    if ((await C.portalShowFor(d1, p1)).referral === false || !kind) return { off: true };
    return { kind: kind, me: kind === 'own' ? w1.realtor : null, name: s(p1.client || p1.clientName || p1.customer) };
  } catch (e) { return { off: true }; }
}
async function refer(event, pid, body, me){   /* patch REALTORREF: me = a realtor on this job → the referral is theirs, not the customer's */
  const name = sel().cleanName(body.name);
  if (!name) return { status: 400, out: { ok: false, error: 'Please add your friend\'s name.', field: 'name' } };
  const email = low(body.email), phone = s(body.phone).replace(/[^\d+()\-. ]/g, '').slice(0, 30), digits = phone.replace(/\D/g, '');
  if (email && !okEmail(email)) return { status: 400, out: { ok: false, error: 'That e-mail address does not look right.', field: 'email' } };
  if (!okEmail(email) && digits.length < 10) return { status: 400, out: { ok: false, error: 'Please add a phone number or an e-mail so your Project Manager can reach them.', field: 'phone' } };
  const data = await jobData(true), p = core().findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, error: NOT_ACTIVE } };
  const pm = pmFull(data, p), referrer = me ? s(me.name) || 'a realtor' : s(p.client || p.clientName || p.customer) || 'a GrayCo customer';
  if (me) { try { await require('./_lib/referral.js').realtorMember(me, p); } catch (e) { return { status: e && e.plain ? 409 : 503, out: { ok: false, error: (e && e.plain) || 'We could not send it just now. Please try again in a minute.' } }; } }
  /* patch REFTEXT: asked before the lead exists (their own new lead would say "a lead") */
  const RX = require('./_lib/reftext.js'); let pre = {}; try { pre = await RX.check({ phone: phone, email: email, ok: body.okToText === true }); } catch (e) { pre = {}; }
  let r;
  try {
    r = await require('./website-intake.js').fromReferral({ name: name, email: email, phone: phone, address: cleanText(body.address, 200), note: cleanText(body.note, 1000),
      referrer: referrer, referrerPid: me ? '' : pid, referrerJob: me ? '' : s(p.name), referrerEmail: me ? me.email : custEmail(p), realtor: !!me, pm: pm });
  } catch (e) { return { status: 503, out: { ok: false, error: 'We could not send it just now. Please call ' + (pm && pm.phone ? pm.name + ' at ' + pm.phone : 'GrayCo at ' + OFFICE_PHONE) + '.' } }; }
  let rr = null, tx = {};
  try { rr = await require('./_lib/referral.js').fromPortalReferral(p, { name: name, email: email, phone: phone, address: cleanText(body.address, 200), note: cleanText(body.note, 1000) }, r && r.id, me); } catch (e) {}   /* patch REF: the referrer earns credit when the friend pays */
  if (rr && r && r.action === 'added') { try { tx = await RX.send({ pre: pre, member: { id: rr.memberId, name: referrer }, friend: { name: name }, leadId: r.id, referralId: rr.id, shown: cleanText(body.okShown, 300), lang: body.lang, by: me ? s(me.name) + ' (realtor)' : 'the portal of ' + referrer }); } catch (e) { tx = {}; } }
  /* the PM: a new lead for them, and a thank-you to the customer who referred them */
  const leadLine = name + (phone ? ' · ' + phone : '') + (email ? ' · ' + email : '') + (s(body.address) ? ' · ' + cleanText(body.address, 200) : '');
  const to = pm && okEmail(pm.email) ? pm.email : '';
  if (to) await resend({ to: to, from: 'GrayCo CRM <office@grayco-cs.com>', subject: '🎁 Referral from ' + referrer + ': ' + name, area: 'area:Leads',
    html: shell('New referral', '<p><b>' + esc(referrer) + '</b> (' + (me ? 'realtor on ' : '') + esc(s(p.name)) + ') referred ' + (me ? 'someone' : 'a friend') + ' in their GrayCo Portal:</p><p><b>' + esc(leadLine) + '</b></p>' + (s(body.note) ? '<p>Their note: “' + esc(cleanText(body.note, 1000)) + '”</p>' : '') +
      (tx.sent ? '<p>GrayCo ' + (tx.when === 'now' ? 'texted them' : 'texts them in the text hours (9 AM to 5 PM)') + ' once, that ' + esc(firstName(referrer)) + ' referred them. Their answer goes on the lead.</p>' : '') +
      '<p>It is on Leads → 📥 Lead Inbox, assigned to you. Please reach out to them, and thank ' + esc(firstName(referrer)) + ' for the referral (our referral program).</p>') });
  try { await core().officeTodo('portal_referral_' + (r && r.id || Date.now()), '🎁 Thank ' + referrer + ' for referring ' + name + (pm ? ' — PM ' + pm.name : ''),
    referrer + ' referred ' + leadLine + ' from their GrayCo Portal. ' + (pm ? pm.name + ' follows up with the new lead and with ' + firstName(referrer) + ' (referral program).' : 'Assign the lead to a PM.')); } catch (e) {}
  return { status: 200, out: { ok: true, pmTold: !!to, text: tx.sent && /^(now|today|tomorrow)$/.test(tx.when) ? tx.when : '', first: RX.firstOf(name) } };   /* why no text goes is never said here */
}

/* ── SCHEDULED: estimate follow-ups — now TEXTS on day 3 and 7, always an ✅ Approvals card (_lib/estfollow.js). The old day 2 / 5 / 10 e-mail code below is disabled, kept for the record. ── */
const PIPE = /^(bidding|quoted|submitted|proposal|estimate sent|estimating|estimate|lead|pending|negotiat\w*|sent)$/i;
const SIGNED_ST = /^(active|approved|in.?progress|scheduled|contract|signed|sold|won|complete|completed|closed|done|on_hold)$/i;
const DEAD = /lost|dead|cancel|declin|no.?bid|not.?bidding/i;
function fuHtml(p, T, pm, n, r){
  const what = r ? (r.kind === 'contract' ? 'contract' : 'estimate') : 'estimate';
  return '<p>Hi ' + esc(GN().hi(p)) + ',</p><p>' + (n === 1 ? 'Just checking in on the ' + what + ' we sent for <b>' + esc(T(p.name)) + '</b>. Do you have any questions, or anything you would like us to change?'
    : 'Following up on your ' + what + ' for <b>' + esc(T(p.name)) + '</b>. We would love to get you on the schedule.') + '</p>' +
    '<p>You can look it over' + (r ? ' and sign it' : '') + ' in your GrayCo Portal:</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + core().LINK_PH + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">Open my ' + what + '</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call ' + esc(pm ? pm.name : 'us') + (pm && pm.phone ? ' at ' + esc(pm.phone) : '') + ' or the office at ' + OFFICE_PHONE + '.</p>';
}
function signedJob(p){ return SIGNED_ST.test(s(p.status)) || low(p.contractStatus) === 'signed' || !!s(p.contractSignedAt); }
async function sendFromPm(item, p, pm){
  const key = s(process.env.RESEND_API_KEY); if (!key || mailOff()) return { ok: false, error: 'mail off' };
  let html = s(item.html);
  if (html.indexOf(core().LINK_PH) >= 0) {
    try { html = core().withPwLine(html, await core().firstForPid(s(p.id))); } catch (e) {}   /* patch CUSTPORTAL: the starter password, plainly */
    let token; try { token = await core().createFor(s(p.id), 'auto: estimate follow-up'); } catch (e) { return { ok: false, error: 'no link' }; }
    html = html.split(core().LINK_PH).join(esc(core().linkFor(null, token)));
  }
  try { html = await require('./_lib/brand.js').shellFor(html, { email: pm && pm.email, name: pm && pm.name }); } catch (e) {}
  const fromPm = pm && /@grayco-cs\.com$/i.test(pm.email) && !/^office@/i.test(pm.email);
  const payload = { from: fromPm ? pm.name.replace(/[<>"]/g, '') + ' — GrayCo Construction Services <' + pm.email + '>' : 'GrayCo Construction Services Portal <portal@grayco-cs.com>',
    reply_to: fromPm ? pm.email : (s(process.env.REPLY_TO_ADMIN) || 'replies@grayco-cs.com'), to: [item.to], subject: core().withJob(item.subject, p), html: html };
  if (Array.isArray(item.cc) && item.cc.length) payload.cc = item.cc.slice(0, 5);
  if (Array.isArray(item.attachments) && item.attachments.length) payload.attachments = item.attachments.slice(0, 10);   /* DOCAUTO2 */
  try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (await pausedAnswer(r)) return { ok: false, held: true, error: 'data-entry mode' };   /* patch PORTALFIX: pause.js answers a skipped send like a success — it was NOT sent */
    return { ok: r.ok, error: r.ok ? '' : (require('./_lib/personwall.js').capped(r) || {}).error || String(r.status) }; }
  catch (e) { return { ok: false, error: 'no answer' }; }
}
/* patch PORTALFIX: pause.js (⏸ data-entry mode) skips the send and answers like Resend would (x-gc-paused: 1, body paused: true).
   Nothing is queued for later (pause.js: "nothing retries it later") — callers say "held / not sent", never "e-mailed". */
async function pausedAnswer(r){
  try { if (r && r.headers && typeof r.headers.get === 'function' && s(r.headers.get('x-gc-paused')) === '1') return true; } catch (e) {}
  try { const c = r && typeof r.clone === 'function' ? r.clone() : r; const j = c && typeof c.json === 'function' ? await c.json() : null; return !!(j && j.paused === true); } catch (e) { return false; }
}
const HELD_SAY = 'Held — ⏸ Data-entry mode is on, so the e-mail did not go out. Nothing is queued: the papers are in the customer\'s portal; send the e-mail again after data-entry mode is turned off.';
/* patch GOLIVE2 (owner 12/4): the estimate follow-ups are TEXTS on day 3 and day 7 (_lib/estfollow.js — automatic, no approval, only
   estimates sent on / after the go-live cutoff). The old day 2 / 5 / 10 e-mails below are disabled (kept for the record: runFollowupsMail). */
async function runFollowups(opts){
  opts = opts || {};
  if (process.env.EST_FOLLOWUPS_OFF === '1') return { ok: true, off: true };
  return require('./_lib/estfollow.js').run({ now: opts.now ? new Date(opts.now).getTime() : undefined });
}
async function runFollowupsMail(opts){   /* disabled (GOLIVE2) — not called */
  opts = opts || {};
  if (process.env.EST_FOLLOWUPS_OFF === '1') return { ok: true, off: true };
  const now = opts.now ? new Date(opts.now) : new Date(), nowIso = now.toISOString();
  const data = await jobData(true), reqs = (await readReqs()) || [], aq = await approvals();
  const st = await core().kvListRead(FU_KEY); if (!st) return { ok: false, error: 'unreadable' };
  const rep = { queued: 0, sent: 0, stopped: 0, waiting: 0, details: [] };
  /* what was sent and not signed: a signature request whose e-mail went out, or a job with proposalSentAt */
  const cands = [];
  reqs.forEach(function(r){
    if (!/^(estimate|contract)$/.test(s(r.kind))) return;
    const a = apprOf(aq, r);
    const sentAt = r.mailed === true ? s(r.sentAt || r.createdAt) : (a && a.status === 'sent' ? s(a.sentAt || a.updatedAt) : (!needsApproval() ? s(r.createdAt) : ''));   /* patch ESTPDF: sent from the CRM / uploaded as sent: that is nudge 0 */
    cands.push({ key: 'r_' + r.id, pid: s(r.pid), r: r, sentAt: sentAt });
  });
  arr(data.projects).forEach(function(p){
    const sent = s(p.proposalSentAt); if (!sent || !PIPE.test(s(p.status))) return;
    if (cands.some(function(c){ return c.pid === s(p.id); })) return;
    cands.push({ key: 'p_' + s(p.id) + '_' + sent.slice(0, 10), pid: s(p.id), r: null, sentAt: sent });
  });
  for (const c of cands) {
    const p = core().findProject(data, c.pid);
    const prev = st.list.find(function(x){ return s(x.id) === c.key; }) || null;
    if (prev && prev.stopped) continue;
    const why = !p ? 'deleted' : DEAD.test(s(p.status)) ? 'lost' : signedJob(p) ? 'signed'
      : c.r && c.r.status !== 'pending' ? c.r.status : '';
    if (why) { if (prev || c.sentAt) { await core().kvListUpdate(FU_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (x && x.stopped) return null; const rec = Object.assign({}, x || { id: c.key, pid: c.pid, sent: [] }, { stopped: why, stoppedAt: nowIso }); return { list: x ? l.map(function(y){ return y === x ? rec : y; }) : l.concat([rec]), check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && y.stopped; }); } }; }); rep.stopped++; } continue; }
    if (!c.sentAt) continue;
    if (p.portalRemindersPaused === true || p.estFollowupsPaused === true) continue;
    const days = (now - new Date(c.sentAt)) / DAY;
    const done = prev ? arr(prev.sent).length : 0;
    if (done >= FU_DAYS.length) continue;
    const firstId = 'appr_estfu_' + c.key + '_1';
    const first = aq.find(function(x){ return s(x.id) === firstId; });
    if (done === 0) {
      if (first) {
        if (first.status === 'sent') {   /* approved and sent by the approvals list: that was nudge 1 */
          await core().kvListUpdate(FU_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (x && arr(x.sent).length) return null; const rec = Object.assign({}, x || { id: c.key, pid: c.pid }, { sent: [{ n: 1, at: s(first.sentAt) || nowIso, how: 'approved' }], firstId: firstId }); return { list: x ? l.map(function(y){ return y === x ? rec : y; }) : l.concat([rec]), check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && arr(y.sent).length; }); } }; });
          rep.details.push({ key: c.key, n: 1, how: 'approved' });
        } else if (first.status === 'rejected') {
          await core().kvListUpdate(FU_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (x && x.stopped) return null; const rec = Object.assign({}, x || { id: c.key, pid: c.pid, sent: [] }, { stopped: 'first nudge rejected', stoppedAt: nowIso }); return { list: x ? l.map(function(y){ return y === x ? rec : y; }) : l.concat([rec]), check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && y.stopped; }); } }; });
          rep.stopped++;
        } else rep.waiting++;
        continue;
      }
      if (days < FU_DAYS[0]) continue;
      const to = custEmail(p); if (!okEmail(to)) continue;
      const T = scrubber(p), pm = pmFull(data, p);
      const ok = await core().queueApproval({ id: firstId, kind: 'estimate_followup', pid: c.pid, jobName: T(p.name), pm: pm ? { name: pm.name, email: pm.email } : null, to: to,
        title: '📨 Estimate follow-up (day ' + FU_DAYS[0] + ') — ' + T(p.name),
        subject: 'Following up on your ' + (c.r && c.r.kind === 'contract' ? 'contract' : 'estimate') + ' from GrayCo', html: fuHtml(p, T, pm, 1, c.r),
        attachments: [{ name: 'Your estimate (in the customer portal)', kind: 'portal' }],
        meta: { followupKey: c.key, n: 1, signRequestId: c.r ? c.r.id : '', fromPm: true, note: 'Only this first nudge needs approval. Day ' + FU_DAYS[1] + ' and day ' + FU_DAYS[2] + ' go out by themselves with the text you approve here, unless the customer signs or declines.' } });
      if (ok) { rep.queued++; rep.details.push({ key: c.key, n: 1, how: 'approval' }); }
      continue;
    }
    /* nudge 2 and 3: the approved text, by themselves (business hours, Central) */
    if (days < FU_DAYS[done]) continue;
    const h = wallHour(now); if (h < 8 || h >= 18) continue;
    if (!first || first.status !== 'sent') continue;
    const n = done + 1;
    let claimed = false;
    const cw = await core().kvListUpdate(FU_KEY, function(l){ claimed = false; const x = l.find(function(y){ return s(y.id) === c.key; }); if (!x || arr(x.sent).length !== done || x.stopped) return null; claimed = true; const rec = Object.assign({}, x, { sent: arr(x.sent).concat([{ n: n, at: nowIso, how: 'sending' }]) }); return { list: l.map(function(y){ return y === x ? rec : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && arr(y.sent).length === n; }); } }; });
    if (!claimed || !cw.ok) continue;   /* not surely ours: nothing is sent */
    const pm = pmFull(data, p);
    const sent = await sendFromPm(first, p, pm);
    await core().kvListUpdate(FU_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (!x) return null;
      const list = arr(x.sent).filter(function(y){ return !(y.n === n && y.how === 'sending'); }); if (sent.ok) list.push({ n: n, at: nowIso, how: 'auto (approved text)' });
      const rec = Object.assign({}, x, { sent: list, lastError: sent.ok ? '' : sent.held ? 'held: data-entry mode (not sent)' : s(sent.error) });   /* patch PORTALFIX */ return { list: l.map(function(y){ return y === x ? rec : y; }), check: function(){ return true; } }; });
    if (sent.ok) { rep.sent++; rep.details.push({ key: c.key, n: n, how: 'auto' }); }
    else if (sent.held) { rep.held = (rep.held || 0) + 1; rep.details.push({ key: c.key, n: n, how: 'held (data-entry mode)' }); }   /* patch PORTALFIX */
  }
  return Object.assign({ ok: true }, rep);
}

function reply(statusCode, headers, obj){ return { statusCode: statusCode, headers: headers, body: JSON.stringify(obj) }; }
async function notActive(headers, t0){ const wait = MIN_FAIL_MS + Math.floor(Math.random() * 60) - (Date.now() - t0); if (wait > 0) await sleep(wait); return reply(404, headers, { ok: false, error: NOT_ACTIVE }); }

exports.handler = async function(event){
  event = event || {};
  const t0 = Date.now();
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS', 'x-portal-token, x-portal-session'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 200000) return reply(413, headers, { ok: false, error: 'Too big' });
  let body = {};
  try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  if (typeof body !== 'object' || Array.isArray(body)) return reply(400, headers, { ok: false, error: 'Bad request' });
  const action = s(body.action || 'view');

  if (action === 'request' || action === 'request-many' || action === 'list' || action === 'void' || action === 'followups' || action === 'paper-signed') {   /* + patch SIGNBOTH */
    const who = await gcStaffAuth(event);
    if (!who.ok) return reply(who.statusCode, headers, { ok: false, error: who.error });
    if (!svcKey()) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY.' });
    { let d0 = null; try { d0 = await core().crmData(false); } catch (e) {}   /* patch DOORGUARD: papers to sign are the office's, the estimators' and the job team's (PM, Assistant PM, superintendent), by role */
      const DG = require('./_lib/doorguard.js'); if (!d0 && !require('./_lib/staff-role.js').isAdmin(who)) return reply(503, headers, { ok: false, error: 'The team list could not be read just now. Try again.' });
      if (d0 && !(await DG.mayOf(who, d0)).sub && !(await core().isOffice(who).catch(function(){ return false; }))) return reply(403, headers, { ok: false, error: DG.REFUSE });
      if (action === 'void') await DG.note('sign', who, 'cancelled a paper that waited for a signature'); }
    try {
      if (action === 'request') { const r = await request(body, who); return reply(r.status, headers, r.out); }
      if (action === 'request-many') { const r = await requestMany(body, who); return reply(r.status, headers, r.out); }   /*DOCAUTO*/
      if (action === 'list') { const pid = s(body.projectId); if (!ID_RE.test(pid)) return reply(400, headers, { ok: false, error: 'Open a job first.' }); const r = await listFor(pid); return reply(r.status, headers, r.out); }
      if (action === 'void') { const r = await voidReq(s(body.id), who); return reply(r.status, headers, r.out); }
      if (action === 'paper-signed') { const r = await paperSignedAct(body, who); return reply(r.status, headers, r.out); }   /* patch SIGNBOTH */
      if (!require('./_lib/staff-role.js').isAdmin(who)) return reply(403, headers, { ok: false, error: 'Admins only.' });
      return reply(200, headers, await runFollowups({}));
    } catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong: ' + clip(e && e.message || e, 120) }); }
  }

  if (['view', 'sign', 'decline', 'refer'].indexOf(action) < 0) return reply(400, headers, { ok: false, error: 'Bad request' });
  const ip = ipOf(event);
  if (limited(ip)) { await sleep(MIN_FAIL_MS); return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + OFFICE_PHONE + '.' }); }
  const token = s(gcHeader(event, 'x-portal-token')), sess = s(gcHeader(event, 'x-portal-session'));
  if ((!TOKEN_RE.test(token) && !sess) || !svcKey()) { noteBad(ip); return notActive(headers, t0); }
  let row = null;
  try { row = TOKEN_RE.test(token) ? await tokenRow(token) : await sessionLinkRow(sess, s(body.projectId)); } catch (e) {}
  if (!row && !TOKEN_RE.test(token)) { try { row = await core().cpreviewRow(sess, s(body.projectId)); } catch (e) { row = null; } }   /* patch PORTALFIX2: 👁 staff preview — read only */
  if (!row || row.revoked === true) { noteBad(ip); return notActive(headers, t0); }
  if (row.preview) { body.preview = true; if (action !== 'view') return reply(403, headers, { ok: false, preview: true, error: 'Preview — only the customer can sign or send a referral.' }); }
  const pid = s(row.project_id);
  let pdA = null;   /* patch PORTALDEF: Admin, Portal defaults: the sign buttons / PM contact for THIS person (a link = the customer) */
  try { const C = core(), d0 = await C.crmData(false), p0 = C.findProject(d0, pid); if (p0) pdA = (await require('./_lib/portaldef.js').forEvent(C, event, d0, p0, body)).a; } catch (e) { pdA = null; }
  try {
    let paperEst = ''; try { const C = core(), ps0 = require('./_lib/portaldef.js').PD.paperSel(C.findProject(await C.crmData(false), pid)); if (ps0.off.proposal) paperEst = ps0.estId; } catch (e) { paperEst = ''; }   /* patch PORTALDEF add-on: the proposal switched off on the job's 📄 Paperwork */
    if (paperEst && (action === 'sign' || action === 'decline')) { try { const l0 = await core().kvListRead(KEY), it0 = arr(l0 && l0.list).find(function(x){ return s(x.id) === s(body.id); }); if (it0 && it0.kind === 'estimate' && s(it0.refId) === paperEst) return reply(404, headers, { ok: false, error: 'That paper is not in your portal.' }); } catch (e) {} }
    if (action === 'view') { const v = await view(pid); if (v && paperEst) v.items = arr(v.items).filter(function(x){ return !(x.kind === 'estimate' && s(x.refId) === paperEst); }); if (v && pdA && !pdA.sign) { v.items = []; v.off = true; } if (v && pdA && !pdA.pmContact) v.pm = { name: '', phone: '' };
      if (v) { v.refer = null; try { const g = await refGate(event, pid, body); if (!g.off) v.refer = Object.assign({ credit: g.kind !== 'card' }, await require('./_lib/reftext.js').state(g.me ? g.me.name : g.name)); } catch (e) {} }   /* patch REFTEXT: what the card may promise, and the exact text */
      return v ? reply(200, headers, v) : notActive(headers, t0); }
    if (pdA && !pdA.sign && (action === 'sign' || action === 'decline')) return reply(403, headers, { ok: false, error: 'Signing is not on your portal. Please call GrayCo ' + OFFICE_PHONE + '.' });
    if (body.preview === true) return reply(403, headers, { ok: false, error: 'Preview — only the customer can sign or send a referral.' });
    if (tooManyWrites(row.token)) return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + OFFICE_PHONE + '.' });
    if (action === 'sign' || action === 'decline') { const st = await require('./_lib/addrmark.js').signStop(event); if (st) return reply(st.status, headers, st.out); }   /* patch ADDRSIGN: an address + last 4 sign-in from before the code cannot sign */
    let refMe = null; if (action === 'refer') { const g = await refGate(event, pid, body); if (g.off) return reply(403, headers, { ok: false, off: true, error: 'That is not on your portal.' }); refMe = g.me; }   /* patch CUSTHOME: the referral cards hidden (company or job) → no referral is filed */
    const r = action === 'sign' ? await sign(event, pid, body) : action === 'decline' ? await decline(event, pid, body) : await refer(event, pid, body, refMe);
    return reply(r.status, headers, r.out);
  } catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong — please call GrayCo ' + OFFICE_PHONE + '.' }); }
};
exports._ps = { visible: visible, requestMany: requestMany, request: request, sendFromPm: sendFromPm, pausedAnswer: pausedAnswer, papersHash: papersHash, HELD_SAY: HELD_SAY,   /* patch PORTALFIX */
  toSignCounts: toSignCounts, pushSignNew: pushSignNew, centralWeekday: centralWeekday,   /* patch PORTALFIX2 */
  runFollowups: runFollowups, runFollowupsMail: runFollowupsMail, visible: visible, signedCopyPdf: signedCopyPdf, KEY: KEY, FU_KEY: FU_KEY, FU_DAYS: FU_DAYS, KINDS: KINDS, _reset: function(){ hits.clear(); writes.clear(); } };

/* LEGAL2-patch */
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('portal-sign', exports.handler, { preset: 'portal' });
