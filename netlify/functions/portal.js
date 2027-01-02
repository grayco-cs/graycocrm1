// netlify/functions/portal.js
// GrayCo — THE CUSTOMER PORTAL (patch Q).
//
// A customer opens  https://<site>/portal.html#t=<link code>.  The page sends the code
// here (in the x-portal-token header — never in the address, so it is never in a log).
//
// PUBLIC (no sign-in, only the link code):
//   POST {action:'view'}    → a small, CLEANED view of that ONE job (a strict whitelist:
//                             see buildView). Nothing else ever leaves this function.
//   POST {action:'photos'}  → that ONE job's photos the customer may see (patch U2): GrayCo Photos marked
//                             "Customer sees it" (gc_kv gc_photos) + its CompanyCam photos (server key) unless
//                             a person hid one — signed links that expire. Never a CompanyCam link.
//   POST {action:'crew', op:'state'|'request'} → patch SUBCONTACT: the "Your crew" card — ONLY the subs the PM
//                             approved for this job, only company / trade / the shared fields (_lib/subcontact.js);
//                             "Request your trade contacts" → ✅ Approvals (the PM; the office after 24 h)
//   A link code that is unknown or turned off gets the SAME answer every time:
//   "This link is not active — call GrayCo 901-585-0944". Per-address rate limit.
//
// STAFF (signed in to the CRM + on gc_staff — the "GrayCo staff check" below):
//   POST {action:'create',     projectId} → the job's link (the active one if it has one)
//   POST {action:'revoke',     projectId} → turn the link off
//   POST {action:'regenerate', projectId} → turn it off and make a new one
//   POST {action:'status',     projectId} → is there a link, when was it last opened
//   POST {action:'final-now',  projectId} → email the final invoice now (once; see portal-reminders.js)
//
// Data: the CRM's own synced records (gc_kv rows: projects, invs, cos, estimates, projectDocs,
// users, customers …) read with the SERVICE key, and the link table gc_portal
// (docs/portal-setup.sql: RLS on, no policies — only this server can read it).
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set), COMPANYCAM_TOKEN (already set),
//      RESEND_API_KEY (already set; e-mail), optional PORTAL_BASE_URL, PORTAL_MAIL_OFF=1.

/* ── GrayCo staff check (security build) ──────────────────────────────────────
   A call from the CRM must carry the signed-in person's Supabase token:
       Authorization: Bearer <access token>
   The token is checked with Supabase (/auth/v1/user) and the email must be on
   the staff list: table gc_staff (read with the service key) once it exists —
   it is then the ONLY list, so removing someone there blocks them here at
   once — and the STAFF_EMAILS variable only before that table exists.
   No token / bad token → 401.  Signed in but not staff → 403.
   (Kept inline in every function on purpose: each function is bundled alone.) */
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const SCHEDVIS = require('./_lib/schedvis.js');   /* patch SCHEDPICK */
const JOBLOC = require('./_lib/jobloc.js');   /* patch JOBLOC: the job's own site address — never the customer's / another job's */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const GC_PORTAL_ORIGIN = 'https://portal.grayco-cs.com';
function portalOrigin(){ const v = String(process.env.PORTAL_BASE_URL || '').trim().replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : GC_PORTAL_ORIGIN; }
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
/* CORS: only the CRM's own site may call from a browser (SITE_ORIGIN, comma list). */
function gcCors(event, methods, extraHeaders){
  /* 33.151: the portal's own address (PORTAL_BASE_URL, default portal.grayco-cs.com) may call too */
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').concat([portalOrigin()])
    .map(function(s){ return s.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return {
    'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0],
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization' + (extraHeaders ? ', ' + extraHeaders : ''),
    'Access-Control-Allow-Methods': methods || 'POST, OPTIONS'
  };
}
async function gcStaffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const token = m[1];
  const url = (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON;
  let user = null;
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + token } });
    if (r.ok) user = await r.json();
  } catch (e) {
    return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' };
  }
  const email = String((user && user.email) || '').trim().toLowerCase();
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  let role = null, listed = false, name = '', down = false;
  if (svc) {
    try {
      const r = await fetch(url + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email),
        { headers: keyHeaders(svc) });
      if (r.ok) {
        listed = true;
        const rows = await r.json();
        const row = Array.isArray(rows) && rows[0];
        if (row && row.active !== false) { role = String(row.role || 'staff').toLowerCase(); name = row.name || ''; }
      } else if (r.status >= 500 || r.status === 429) down = true;
    } catch (e) { down = true; }
  }
  if (!listed) {
    if (svc) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD: not readable = try again, never a yes */
    const env = (process.env.STAFF_EMAILS || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    if (env.indexOf(email) > -1) role = 'staff';
  }
  /* patch AUTHFIX: a database hiccup is "try again" (503), never "not on the staff list" (403) */
  if (!role && down) return { ok: false, statusCode: 503, error: 'Could not check the GrayCo staff list just now. Try again.' };
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  /* patch AUTHFIX: who.admin — the one rule (_lib/staff-role.js): an owner counts as an admin */
  return { ok: true, email: email, role: role, name: name, userId: user.id || '', admin: require('./_lib/staff-role.js').isAdmin({ role: role, email: email }) };
}
/* ── end GrayCo staff check ────────────────────────────────────────────────── */

const crypto = require('crypto');
const JA = require('./_lib/job-auto.js');   /* patch JA: the job's automations (project.auto) */
function AM(){ return require('./_lib/apmail.js'); }   /* patch APEMAILS: money mail TO accounts payable, the client in CC */
function HC(){ return require('./_lib/heldcheck.js'); }   /* HELDCHECK: a message that waited is looked at again right before it goes */
function CQ(){ return require('./_lib/custquiet.js'); }   /* patch CUSTQUIET: customer hours 9 AM–5 PM Central (portal posts / subs 7 AM–7 PM) */
function GL(){ return require('./_lib/golive.js'); }
function CS(){ return require('../../cardsrc-core.js'); }   /* patch CARDSRC: Made by + hold words (shared with the CRM page) */
function CR(){ return require('./_lib/custreach.js'); }   /* patch CUSTREACH: how the customer hears from us — portal (active), text or e-mail */   /* patch GOLIVE2: the go-live cutoff — nothing dated before it is e-mailed / texted */
function VP(){ return require('./_lib/visitportal.js'); }   /* patch VISITPORTAL: the first visit (the job's lead, every CompanyCam project, 🔒 staff only) */
/* patch CUSTQUIET: an approved item that goes to a customer / sub / GC waits for 7 AM in the window; a staff-only one does not */
const CQ_STAFF_KINDS = { announcement: 1, preq_change: 1, preq_project: 1, bid_review: 1 /* patch BIDPDF2: an in-CRM decision, nothing is sent */, pchoice_submit: 1 /* patch PORTALCHOICES: locks choices, nothing is sent */, design_style: 1 /* patch ROOMDESIGN: what customers see of our styles, nothing is sent */ };   /* patch PORTALREQ: a portal request's own card is staff-only (its reply / decline note is held) */
/* patch CUST95 (owner 12/23: customers 9 AM–5 PM, never a burst): what goes to a CUSTOMER by text / e-mail follows the customer hours;
   a portal post by itself, a sub's / supplier's paper keeps 7 AM–7 PM */
function cqCust(item){ return glCustomerKind(item) && !AUTAI_POST[s(item && item.kind)]; }
function cqClosed(item, ms){ return cqCust(item) ? CQ().quiet(ms) : CQ().postQuiet(ms); }
function cqNext(item, ms){ return new Date(cqCust(item) ? CQ().nextRelease(ms) : CQ().nextPost(ms)).toISOString(); }
function cqSay(item){ return cqCust(item) ? CQ().SAY : CQ().POST_SAY; }
function cqWho(item){ const o = [], a = s(item.to), d = phone10(a); if (/@/.test(a)) a.split(/[,;]/).forEach(function(x){ const e = low(x).replace(/^.*<|>.*$/g, '').trim(); if (e) o.push('e:' + e); }); else if (d.length === 10) o.push('t:' + d); if (s(item.jobId)) o.push('p:' + s(item.jobId)); return o; }
function cqHoldsKind(kind){ return !CQ_STAFF_KINDS[s(kind)] && s(kind) !== 'autoemail'; }   /* patch APPRSEND: a person's Send click on an ✉️ Auto e-mail goes at once */
try { require('./_lib/brand.js').installResend(); } catch (e) {}   /* patch AUT2: every customer e-mail gets the GrayCo shell */

const OFFICE_PHONE = '901-585-0944';
const NOT_ACTIVE = 'This link is not active — call GrayCo ' + OFFICE_PHONE;
const STAGES = ['Lead', 'Contacted', 'Appointment booked', 'Estimate sent', 'Contract signed + scheduled',
                'In progress', 'Punch list', 'Final invoice', 'Closed'];
const REVIEW_URL = 'https://share.google/quDuhdlL0ckxPLLY3';
const FACEBOOK_URL = 'https://www.facebook.com/p/GrayCo-Construction-Services-LLC-100092932745320/';
const KV_KEYS = ['projects', 'invs', 'invoices', 'cos', 'changeOrders', 'estimates', 'projectDocs', 'users',
                 'customers', 'leads', 'punch', 'projectPayments', 'gc_deleted_projects', 'gc_tombstones' /* patch DELCASCADE */, 'gc_tombstones_cleared' /* patch INVRULE: brought back */, 'gc_claims', 'jobAutoDefaults', 'gc_companies',   /* patch COTRAIN: the marketing switch of each company */
                 'gc_app_news',   /* patch APPNEWS: news and offers on every customer's portal */
                 'gc_inv_sent',   /* patch INVRULE: an invoice a person just sent, until that computer's own save is in the list (_lib/invsend.js late) */
                 'gc_est_late',   /* patch ESTSENTSHARE: an estimate that just went out, until a CRM page has saved it as sent (_lib/estpdf.js late) */
                 'gc_portal_auto_posts',   /* patch AUTAI: approved weekly updates / voice posts */
                 'gc_doc_categories',   /* patch PORTALFIX3: the company's own document categories (customer-visible ones are portal sections) */
                 'gc_senior_pm', 'gc_team_settings',   /* patch PMG: the Senior PM, "APMs may approve" (Admin → Employees) */
                 'gc_roles',   /* patch ROLEADMIN: created roles → their base role (_lib/roles.js) for the role gates */
                 'gc_claim_help',   /* patch CLAIMHELP: "🛡 Your insurance claim" — the published steps + Q&A (_lib/claimhelp.js) */
                 'schedule'];   /* patch SCHEDPICK: the plan steps the customer sees must be on the real schedule (no suggestions) */
const KV_TTL = 30e3, PHOTO_TTL = 5 * 60e3, SIGN_SECS = 3600, MIN_FAIL_MS = 250;

/* ── small helpers ─────────────────────────────────────────────────────────── */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = parseFloat(String(v).replace(/[$,\s]/g, ''));
  return isFinite(n) ? n : 0;
}
function money(n){ return Math.round(num(n) * 100) / 100; }
function ymd(v){
  if (!v) return '';
  if (typeof v === 'number') { const d = new Date(v > 1e12 ? v : v * 1000); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  const t = s(v); if (/T\d\d:\d\d.*(?:Z|[+-]\d\d:?\d\d)$/i.test(t) && !/T00:00:00(?:\.0+)?(?:Z|\+00:?00)$/i.test(t)) return require('./_lib/memday.js').day(0, t);   /* a moment, not a date: its day in Memphis (after 6 PM the server's own day is already tomorrow) */
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const d = new Date(t); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function firstName(v){ return s(v).split(/\s+/)[0] || ''; }
function GN(){ return require('./_lib/greetname.js'); }   /* patch GREETCO: who a message is addressed to (never a split company name) */
function OS1(){ return require('../../onesource-core.js'); }   /* patch ONESOURCE: portal and CRM read the same invoice records with the same rule */
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
function arr(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } }
  return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : [];
}
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
/* Supabase keys: the classic service_role key is a JWT (sent as apikey AND Bearer). The newer
   "sb_secret_…" keys are NOT JWTs: Supabase refuses them in the Authorization header, so they go
   in apikey only (the gateway does the rest). Sending one as Bearer is what fails as "not accepted". */
function isJwt(k){ return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(k || '')); }
function keyHeaders(k){ return isJwt(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }; }
function keyKind(k){
  k = String(k || '').trim();
  if (!k) return 'missing';
  if (/^sb_secret_/.test(k)) return 'secret key (sb_secret_…) — ok';
  if (/^sb_publishable_/.test(k)) return 'WRONG: this is the publishable key — use the secret / service_role key';
  if (isJwt(k)) { try { const role = JSON.parse(Buffer.from(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).role; return role === 'service_role' ? 'service_role key — ok' : 'WRONG: this key is the "' + role + '" key — use the service_role key'; } catch (e) { return 'a JWT that could not be read'; } }
  return 'not a Supabase key format';
}
function H(extra){ return Object.assign(keyHeaders(svcKey()), { 'Content-Type': 'application/json' }, extra || {}); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

/* ── the CRM's records (gc_kv), read with the service key ─────────────────────
   A big list may be stored in pieces (<key>__manifest + <key>__chunkN); the newer of the
   single row and the pieces wins, exactly as the CRM itself reads it. Cached 30 s. */
let kvCache = null;
function ATC(){ return require('../../autotakeoff-core.js'); }
async function kvRead(keys, sure){   /* LEADVET: sure = a list that is only half there is an error, never a shorter list */
  keys = keys.filter(function(k){ return !ATC().isInternalKey(k); });   /* patch AUTOTAKEOFF: auto takeoffs / internal material lists are never read here */
  const want = [];
  keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const q = sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')';
  const r = await fetch(q, { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json();
  const byKey = {};
  (Array.isArray(rows) ? rows : []).forEach(function(x){ if (x && x.key) byKey[x.key] = x; });
  const out = {};
  for (const k of keys) {
    let val = byKey[k] ? byKey[k].value : null;
    const man = byKey[k + '__manifest'];
    let mv = man && man.value; if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!byKey[k] || s(man.updated_at) >= s(byKey[k].updated_at))) {
      try {
        const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
        const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
        if (sure && !rr.ok) throw new Error('gc_kv read ' + rr.status);
        if (rr.ok) {
          const parts = await rr.json(); const by = {};
          (Array.isArray(parts) ? parts : []).forEach(function(x){ by[x.key] = x.value; });
          if (sure) for (let i = 0; i < Math.min(mv.count, 60); i++) if (!(k + '__chunk' + i in by)) throw new Error('gc_kv read: a part of ' + k + ' is missing');
          let all = [];
          for (let i = 0; i < mv.count; i++) all = all.concat(arr(by[k + '__chunk' + i]));
          if (all.length) val = all;
        }
      } catch (e) { if (sure) throw e; }
    }
    out[k] = (typeof val === 'string') ? (function(){ try { return JSON.parse(val); } catch (e) { return val; } })() : val;
    out[k] = ATC().stripInternal(out[k]);   /* patch AUTOTAKEOFF: internal-only fields never leave the CRM */
    if (k === 'schedule') out[k] = SCHEDVIS.visible(out[k]);   /* last (SCHEDHOLD): the list says which rows are held */
    if (k === 'gc_roles') { try { require('./_lib/roles.js').remember(out[k]); } catch (e) {} }   /* patch ROLEADMIN */   /* patch SCHEDPICK: suggestions (template drafts) and hidden duplicate bookends are not the schedule */
  }
  return out;
}
async function crmData(force){
  if (!force && kvCache && Date.now() - kvCache.at < KV_TTL) return kvCache.data;
  const data = await kvRead(KV_KEYS);
  try { const sv = await kvRead(['subs', 'vendors']); SUBN = DSC().subNameList(sv); } catch (e) {}   /* patch SCOPERULE: only the names are kept */
  { const IS0 = require('./_lib/invsend.js'); IS0.dropDeleted(data); IS0.late(data); require('./_lib/estpdf.js').late(data); }   /* patch INVRULE: a deleted invoice is not the customer's; one just sent shows as it was sent */
  kvCache = { at: Date.now(), data: data };
  return data;
}
function listOf(data, keys){
  const seen = {}, out = [];
  keys.forEach(function(k){ arr(data[k]).forEach(function(r){ const id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1; out.push(r); }); });
  return out;
}
/* patch JA: what this job's automations say (its own choices, else the company defaults for its type) */
function jaAdmin(data){ return JA.parseAdmin(data && data.jobAutoDefaults, data && data.gc_companies); }   /* patch COTRAIN: + the companies' marketing switches */
function jaAllows(data, p, key){ return JA.allows(p, key, jaAdmin(data)); }
function findProject(data, pid){
  const delList = Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : [];
  if (delList.map(String).indexOf(String(pid)) >= 0) return null;
  /* patch DELCASCADE (owner 12/16): a job deleted in the CRM (its delete mark — a stale copy can still be in the cloud's projects list) or
     📦 archived (portalOff) is off the customer portal; the link is kept (not revoked), so a restored job opens with the same link */
  const tomb = data.gc_tombstones && typeof data.gc_tombstones === 'object' && !Array.isArray(data.gc_tombstones) ? data.gc_tombstones : {};
  if (tomb['projects:' + String(pid)]) return null;
  const p = arr(data.projects).find(function(p){ return s(p.id) === String(pid); }) || null;
  return p && p.portalOff && s(p.portalOff.at) ? null : p;
}

/* ── CompanyCam ─────────────────────────────────────────────────────────────── */
function ccIdFromAny(v){
  if (v == null || v === '') return '';
  const t = String(v); const m = t.match(/companycam\.com\/projects\/(\d+)/) || t.match(/^PRJcc_(\d+)$/);
  if (m) return m[1];
  if (/^\d{3,}$/.test(t.trim())) return t.trim();
  return '';
}
function ccIdOf(p){
  const f = ['ccProjectId', 'companyCamId', 'companycamId', 'ccamId', 'ccId', 'companyCamUrl', 'ccamUrl', 'ccUrl', 'ccProjectUrl', 'id'];
  for (const k of f) { const id = ccIdFromAny(p[k]); if (id) return id; }
  return '';
}
function httpsUrl(u){ const t = s(u); return /^https:\/\/[^\s"'<>]+$/i.test(t) ? t : ''; }
function ccLinkOf(p){
  const f = ['ccamUrl', 'companyCamUrl', 'ccUrl', 'ccProjectUrl', 'ccShareUrl'];
  for (const k of f) { const u = httpsUrl(p[k]); if (u && /(^|\.)companycam\.com\//i.test(u.replace(/^https:\/\//, ''))) return u; }
  const id = ccIdOf(p); return id ? 'https://app.companycam.com/projects/' + id : '';
}
const photoCache = new Map();
async function ccPhotos(ccId){
  const hit = photoCache.get(ccId);
  if (hit && Date.now() - hit.at < PHOTO_TTL) return hit.list;
  const token = s(process.env.COMPANYCAM_TOKEN);
  if (!token || !/^\d{3,}$/.test(ccId)) return [];
  const out = [];
  for (let page = 1; page <= 50; page++) {
    let r;
    try {
      r = await fetch('https://api.companycam.com/v2/projects/' + ccId + '/photos?per_page=100&page=' + page,
        { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    } catch (e) { break; }
    if (!r.ok) break;
    const chunk = await r.json().catch(function(){ return null; });
    if (!Array.isArray(chunk) || !chunk.length) break;
    chunk.forEach(function(ph){
      if (!ph || !Array.isArray(ph.uris)) return;
      const by = {};
      ph.uris.forEach(function(u){ if (u && u.type) by[u.type] = httpsUrl(u.uri || u.url); });
      const full = by.web || by.original || by.large || '';
      const thumb = by.thumbnail || by.web || full;
      if (!full || !thumb) return;
      out.push({ id: 'cc_' + s(ph.id), t: thumb, f: full, at: ymd(ph.captured_at || ph.created_at), src: 'companycam', ccId: s(ph.id), up: CCV().upOf(ph), cap: CCV().secOf(ph.captured_at || ph.created_at),   /* patch CCPHOTOS2: when it went in */
        note: clip([s(ph.description)].concat(arr(ph.tags).map(function(t){ return s(t && (t.display_value || t.value || t.name) || t); })).join(' '), 300) });   /* patch CUSTPORTAL: for cc-vis insOnly (never sent to the page) */
    });
    if (chunk.length < 100) break;
  }
  out.sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  photoCache.set(ccId, { at: Date.now(), list: out });
  if (photoCache.size > 200) photoCache.delete(photoCache.keys().next().value);
  return out;
}

/* ── files in the private bucket: short-lived signed links, only for what is shown ── */
function refPath(ref){ const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref)); return m ? m[1] : ''; }
async function signRefs(refs){
  const paths = Array.from(new Set(refs.map(refPath).filter(Boolean))).slice(0, 120);
  const out = {};
  if (!paths.length || !svcKey()) return out;
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: paths }) });
    if (!r.ok) return out;
    const j = await r.json();
    (Array.isArray(j) ? j : []).forEach(function(x){
      const u = s(x && (x.signedURL || x.signedUrl));
      if (x && x.path && u && !x.error) out['sb:crm-files/' + x.path] = /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u;
      if (x && x.path && /\.(docx?|rtf)$/i.test(x.path) && out['sb:crm-files/' + x.path]) out['sb:crm-files/' + x.path] += (out['sb:crm-files/' + x.path].indexOf('?') >= 0 ? '&' : '?') + 'download=';
    });
  } catch (e) {}
  return out;
}

/* ── GrayCo Photos (patch U2): the photos of the job the customer may see ─────────────────────
   Records live in gc_kv "gc_photos" (never in the projects row). Shown: not deleted, this job, not a flag record,
   "Customer sees it" (shared true, or not set and not a Damage photo). A CompanyCam photo is hidden when its flag
   record ccf_<id> says shared:false. One per picture (the same fingerprint twice is one photo). The marked-up copy
   is shown when there is one. Notes and who took it are NOT sent — only the picture, its tag and its date. */
function gcSharedOf(r, f){ if (f && f.deleted !== true && f.shared != null) return f.shared === true; return r.shared === true || (r.shared == null && s(r.tag) !== 'Damage'); }
async function grayCoRecords(){ try { return arr((await kvRead(['gc_photos'])).gc_photos); } catch (e) { return null; } }
async function grayCoPhotos(pid, recs, also){
  const list = recs || await grayCoRecords() || [];
  const seen = {}, pick = [], ids = {}; ids[String(pid)] = 1; (Array.isArray(also) ? also : []).forEach(function(x){ if (s(x)) ids[s(x)] = 1; });   /* patch VISITPORTAL: + the job's lead (the first visit's photos) */
  list.forEach(function(r){
    if (r.deleted === true || r.source === 'ccflag' || !ids[s(r.jobId)]) return;
    if (!gcSharedOf(r)) return;
    if (QAR().portalHidden(r, qarToday())) return;   /* patch QARCHIVE: in the photo archive ZIP (removed from storage) */
    if (VP().staffOnly(r)) return;   /* patch VISITPORTAL: 🔒 internal / staff only / private — never, whatever else says */
    if (r.source === 'sub' && !(r.shared === true && s(r.custOkBy))) return;   /* patch SUBPHOTOS: a sub's photo only after an admin / the office turned it on */
    if (r.source !== 'customer' && [r.at, r.visAt, r.custOkAt, r.sharedAt].some(function(t){ return CQ().heldNow(t); })) return;   /* patch CUSTQUIET: added / shown 7 PM–7 AM → on the portal from 7 AM (patch CUSTPORTAL: not the customer's own photo — it shows at once) */
    const full = refPath(r.annotatedRef) ? r.annotatedRef : r.ref;
    if (!refPath(full)) return;
    const k = s(r.hash) || full; if (seen[k]) return; seen[k] = 1;
    pick.push({ id: s(r.id), full: full, thumb: refPath(r.thumbRef) ? r.thumbRef : full, at: s(r.at), tag: s(r.tag), cust: r.source === 'customer' });
  });
  pick.sort(function(a, b){ return a.at < b.at ? 1 : -1; });
  const top = pick.slice(0, 300), signed = {};
  for (let i = 0; i < top.length; i += 50) {
    const refs = []; top.slice(i, i + 50).forEach(function(x){ refs.push(x.full, x.thumb); });
    Object.assign(signed, await signRefs(refs));
  }
  return top.map(function(x){ const f = signed[x.full], t = signed[x.thumb] || f; return f ? { id: clip(x.id, 60), t: t, f: f, at: ymd(x.at), src: x.cust ? 'customer' : 'grayco', tag: clip(x.tag, 20) } : null; }).filter(Boolean);   /* patch CUSTPORTAL: src 'customer' = a photo the customer added */
}
/* ── patch CUSTPORTAL (owner 11/02): "the GrayCo photos will be in their portal, but they can also add photos if they want in the
   portal, and it goes into GrayCo Photos and shows who added the photo too." One photo per call — the page makes it smaller first
   (at most 1920 px, JPEG) and sends its thumbnail too. Pictures only (JPEG / PNG / WebP / HEIC, by their bytes), 4.5 MB at most,
   CUST_PHOTO_DAY a (Central) day per job. Stored like every GrayCo photo: the private bucket crm-files + a record in gc_kv
   "gc_photos" — source 'customer', by "<name> (customer)", label "From customer", shown to the customer at once, hidden from
   subs until staff turn it on. One Office To-Do per job per day ("📷 <customer> added photos"); nothing is e-mailed or texted. ── */
const CUST_PHOTO_MAX = 4.5 * 1024 * 1024, CUST_THUMB_MAX = 600 * 1024, CUST_PHOTO_DAY = 40;
function imgKind(buf){
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return { ext: 'png', type: 'image/png' };
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  if (buf.slice(4, 8).toString('latin1') === 'ftyp' && /hei[cfsx]|mif1|msf1/.test(buf.slice(8, 12).toString('latin1'))) return { ext: 'heic', type: 'image/heic' };
  return null;
}
function b64buf(v){ if (typeof v !== 'string' || !v) return null; try { const b = Buffer.from(v.replace(/^data:[^,]*,/, ''), 'base64'); return b.length ? b : null; } catch (e) { return null; } }
async function storeImage(buf, kind){
  const hash = crypto.createHash('sha256').update(buf).digest('hex'), name = hash + '.' + kind.ext;
  const up = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + name, { method: 'POST', headers: Object.assign(keyHeaders(svcKey()), { 'Content-Type': kind.type, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }), body: buf });
  if (!up.ok && up.status !== 409) throw new Error('storage ' + up.status);
  return { ref: 'sb:crm-files/' + name, hash: hash };
}
/* gc_photos is the GrayCo Photos list (the app, the sub site and this portal write it) */
async function photoRecAdd(rec){   /* patch PHOTOSAFE: _lib/photolist.js; true only when the photo is on the list */
  const r = await require('./_lib/photolist.js').add(KVL, rec, { same: function(l){ try { return require('./_lib/dupes.js').photoDup(l, rec); } catch (e) { return null; } } });   /* patch NODUPES: the same photo (contents) on the same job is already there — not added twice */
  if (r.same) rec.dupOf = s(r.same.id);
  return r.ok;
}
function centralDay(t){ try { return new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return s(t).slice(0, 10); } }
async function custPhotoAdd(p, body){
  const pid = s(p.id);
  const buf = b64buf(body.data);
  if (!buf) return { status: 400, out: { ok: false, error: 'No photo was sent.' } };
  if (buf.length > CUST_PHOTO_MAX) return { status: 413, out: { ok: false, error: 'That photo is too big (4 MB at most).' } };
  const kind = imgKind(buf); if (!kind) return { status: 415, out: { ok: false, error: 'Only photos (JPEG, PNG, WebP or HEIC) can be added.' } };
  let tb = b64buf(body.thumb), tk = tb && tb.length <= CUST_THUMB_MAX ? imgKind(tb) : null; if (!tk) tb = null;
  const recs = await grayCoRecords(); if (!recs) return { status: 503, out: { ok: false, error: 'We could not add that photo just now. Please try again in a minute.' } };
  const now = new Date().toISOString(), today = centralDay(now);
  const mine = recs.filter(function(r){ return r && r.deleted !== true && r.source === 'customer' && s(r.jobId) === pid; });
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const dup = mine.find(function(r){ return s(r.hash) === hash || s(r.srcHash) === hash; });
  if (dup) return { status: 200, out: { ok: true, id: s(dup.id), duplicate: true } };
  if (mine.filter(function(r){ return centralDay(r.at) === today; }).length >= CUST_PHOTO_DAY) return { status: 429, out: { ok: false, error: 'That is a lot of photos for one day — please send the rest tomorrow, or text them to your Project Manager.' } };
  const full = await storeImage(buf, kind), th = tb ? await storeImage(tb, tk) : full;
  const name = clip(p.client || p.clientName || p.customer, 80) || 'Customer';
  const rec = { id: 'ph_cust_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'), jobId: pid, ref: full.ref, thumbRef: th.ref, tag: 'During', note: clip(body.note, 300),
    by: name + ' (customer)', byKey: 'customer:' + pid, source: 'customer', fromCustomer: true, custName: name, label: 'From customer', labels: ['From customer', name, today],
    at: now, addedAt: now, updatedAt: now, lat: null, lng: null, shared: true, shareSet: true, hideSubs: true, annotatedRef: '', pairId: '', hash: hash, srcHash: hash, size: buf.length, fileName: clip(body.name, 120) };
  if (!(await photoRecAdd(rec))) return { status: 503, out: { ok: false, error: 'The photo was saved but could not be added to your job yet. Please try again in a minute.' } };
  try { await officeTodo('cust_photos_' + pid + '_' + today, '📷 ' + name + ' added photos in the customer portal — ' + clip(p.name, 80), 'Open the job → 📷 GrayCo Photos: the photos marked "From customer" (' + today + '). The customer already sees them; subs do not until you turn them on.'); } catch (e) {}
  if (rec.note && !rec.dupOf) { try { await require('./_lib/portalsaid.js').said(p, '📷 ' + rec.note, { files: [{ ref: rec.ref, name: rec.fileName || 'Photo', type: kind.type }] }); } catch (e) {} }   /* patch PORTALREPLY: a note on a photo is a message to the PM */
  const sg = await signRefs([rec.ref, rec.thumbRef]);
  return { status: 200, out: { ok: true, id: rec.id, photo: sg[rec.ref] ? { id: rec.id, t: sg[rec.thumbRef] || sg[rec.ref], f: sg[rec.ref], at: ymd(now), src: 'customer' } : null } };
}
/* patch CCPHOTOS2: a job's CompanyCam photos for the customer (or the GC link): the server's index with GrayCo's own copies
   first (they outlive CompanyCam), CompanyCam itself for a project not indexed yet; a photo put in after this release only
   once someone clicked "Customer can see" (on it, or "Show all" on its job) — _lib/cc-vis.js */
function CCV(){ return require('./_lib/cc-vis.js'); }
async function ccCustomerPhotos(p, recs, audience, onlyCc){
  const ccId = s(onlyCc) || ccIdOf(p);   /* patch VISITPORTAL: one of the job's other CompanyCam projects (ccMoreIds, its lead's) */ if (!ccId) return [];
  return CCV().photosFor(p, recs || [], audience || 'customer', { kvRead: kvRead, signRefs: signRefs, live: ccPhotos }, { ccId: ccId });
}
function ccHidden(recs){ const out = {}; arr(recs).forEach(function(r){ if (r.source === 'ccflag' && s(r.ccId) && !gcSharedOf({ shared: true }, r)) out[s(r.ccId)] = 1; }); return out; }

/* ── Google Docs: a docs.google.com / drive.google.com link and its preview ── */
function gdocInfo(u){
  const t = httpsUrl(u); if (!t) return null;
  let m = /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]{15,})/.exec(t);
  if (m) return { url: t, preview: 'https://docs.google.com/' + m[1] + '/d/' + m[2] + '/preview' };
  m = /^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{15,})/.exec(t);
  if (m) return { url: t, preview: 'https://drive.google.com/file/d/' + m[1] + '/preview' };
  return null;
}

/* ── where the job is (the customer's progress tracker) ───────────────────── */
function isCustomerInvoice(r){ return OS1().inv.isCustomer(r); }   /* patch ONESOURCE: the one rule (/onesource-core.js), the CRM job folders use the same */
/* patch AP2 — every client invoice made in the CRM is in the customer's portal, with its PDF.
   The number the CRM prints (invoice number, else INV-<PO>, else INV-<last 6 of the id>); what the customer
   sees as its state: Approved / Sent / Due / Overdue / Paid (a draft or one in PM review is not shown). */
function invNumber(r){ return OS1().inv.number(r); }   /* patch ONESOURCE */
function invAmount(r){ return OS1().inv.amount(r); }   /* patch ONESOURCE */
function invCustStatus(r, bal, today){
  const st = low(r.status);
  if (bal <= 0 && (invPaid(r) || invAmount(r) > 0)) return 'Paid';
  if (require('../../sentproof-core.js').unsent(r)) return 'Not due yet';   /* patch SENTPROOF: waiting for approval and nobody sent it: not late, not owed */
  const due = ymd(r.dueDate || r.due);
  if (/overdue|late|past/.test(st) || (due && due < (today || require('./_lib/memday.js').day()))) return 'Overdue';
  if (bal > 0 && bal < invAmount(r) - 0.004) return 'Partly paid';   /* patch PORTALQA: the CRM's "partial" — was shown as Sent with the full amount */
  if (/sent|emailed|mailed/.test(st) || r.emailedAt || r.firstSentDate) return 'Sent';
  if (/approv/.test(st) || r.approved === true || r._approvedAt) return 'Approved';
  return 'Due';
}
function invOfProject(r, p){ return OS1().inv.ofJob(r, p); }   /* patch ONESOURCE: the CRM job folder and the Data check read the same match */
function invPaid(r){ return OS1().inv.paid(r); }   /* patch ONESOURCE */
function invBalance(r){ return OS1().inv.balance(r); }   /* patch ONESOURCE */
/* patch PAYTERMS (owner 12/9): the job's payment schedule from its signed proposal (the same math as the CRM — _lib/payterms.js): each payment,
   its state from the invoices the customer can see (never a draft), what is due next; approved change orders move the remaining payments.
   A contract billed by pay applications (G702) or retainage: not shown (the contract wins). */
function paySchedView(p, invoices, cos){
  try {
    const PT = require('./_lib/payterms.js'), dp = p && p.drawPlan;
    if (!dp || !PT.familyOf(dp.key)) return null;
    const by = low(p.billBy);   /* patch PAYAPPINV: a person said which one bills the job */
    if (by === 'payapps' || (by !== 'schedule' && (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length || num(p.retainagePct) > 0 || num(p.retainage) > 0))) return null;
    const rows = Array.isArray(dp.rows) && dp.rows.length ? dp.rows : (dp.key === 'c1040' ? PT.defaults('com') : null); if (!rows) return null;
    const base = num(p.contract) || num(p.contractAmt) || num(p.contractAmount) || num(dp.total); if (!(base > 0)) return null;
    const coSum = arr(cos).filter(coIn(p, invoices, cos)).reduce(function(t, c){ return t + num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total)); }, 0);
    const coBilled = arr(invoices).filter(function(r){ return s(r.drawType) === 'change_order'; }).reduce(function(t, r){ return t + invAmount(r); }, 0);
    const ids = function(r){ return Array.isArray(r.drawIds) ? r.drawIds.map(s).filter(Boolean) : []; };   /* this file's arr() keeps objects only */
    const vis = arr(invoices).filter(function(r){ return ids(r).length; }).map(function(r){ return { drawIds: ids(r), drawLines: arr(r.drawLines).map(function(l){ return { id: s(l && l.id), amt: num(l && l.amt) }; }), amt: invAmount(r), balance: invBalance(r), due: ymd(r.dueDate || r.due), number: invNumber(r) }; });
    const v = PT.custView(rows, base, vis, money(base + coSum - coBilled)); if (!v) return null;
    return { total: v.total, text: clip(v.text, 900), next: v.next ? { id: clip(v.next.id, 20), label: clip(v.next.label, 200), short: clip(v.next.short, 160), amount: money(v.next.amount), state: v.next.state, due: v.next.due, number: v.next.number } : null,
      rows: v.rows.slice(0, 20).map(function(r){ return { id: clip(r.id, 20), label: clip(r.label, 200), short: clip(r.short, 160), amount: money(r.amount), state: r.state, due: r.due, number: r.number }; }) };
  } catch (e) { return null; }
}
function invFinal(r){ return r.isFinal === true || r.final === true || /^final/i.test(s(r.drawType)) || /^final/i.test(s(r.draw)); }
/* patch AUT3: the job's real stage (the CRM moves it: status, the progress slider, schedule milestones) and the
   schedule-template steps the customer may see (p.schedPlan.steps with portal: true) */
/* patch STAGESYNC: the CRM stage → portal place table moved to /stagesync-core.js (AUT_STAGE) */
/* patch SCHEDPICK: a step is shown only when it is on the real schedule — a template SUGGESTION (draft) never reaches
   the customer. With the job's schedule rows (sched, already without suggestions) a step needs its row (tplTask); a
   step marked draft is never shown. */
function portalSteps(p, sched){
  const pl = p && p.schedPlan; if (!pl || !Array.isArray(pl.steps)) return [];
  const t = require('./_lib/memday.js').day();
  let live = null;
  if (Array.isArray(sched)) { live = {}; SCHEDVIS.visible(sched).forEach(function(r){ if (r && s(r.pid || r.projectId) === s(p.id) && s(r.tplTask) && r.customerVisible !== false) live[s(r.tplTask)] = 1; }); }
  const l = pl.steps.filter(function(x){ return x && x.portal === true && s(x.name) && x.draft !== true && (!live || live[s(x.id)]); }).slice(0, 40).map(function(x){ const e = ymd(x.end) || ymd(x.date); return { name: clip(x.name, 90), date: ymd(x.date), end: ymd(x.end), done: !!x.done || (!!e && e < t) }; });
  const i = l.findIndex(function(x){ return !x.done; }); if (i >= 0) l[i].now = true;
  return l;
}
/* ── patch PORTALSCHED (owner 11/27: "this should be reading my schedule and putting it in here … post in schedule portals"): the
   customer's 📅 Your schedule = the job's plan steps (portalSteps, above) + the job's POSTED schedule rows, sorted by date.
   A row is shown only when it is the real schedule for the customer: not tentative (📋 Tentative tab, not posted), not deleted /
   archived, not a template suggestion or a hidden duplicate bookend (SCHEDVIS), not personal / private / internal / staff-only /
   customerVisible:false, not an inspection when the job's portalInspections switch is off. Only a title and dates go out — the
   sub / vendor / crew / assignee, times, notes, costs and phone numbers never do (names are taken out of the title too).
   A row a plan step already shows (its tplTask), and a hand "Start — …" / "Finish — …" entry on a plan step's day, is not shown
   twice; the same title on the same day once. ── */
const ROW_HIDE_TYPE = /^(personal|internal|pto|time ?off|vacation|reminder|todo|to-?do|sales|estimate|lead|appointment|call)$/i;
const ROW_NAME_KEYS = ['vendor', 'sub', 'subName', 'subCompany', 'assignee', 'assignedTo', 'crew', 'crewName', 'crewLead', 'foreman', 'who', 'createdBy', 'by', 'tech', 'employee', 'super', 'superintendent'];
function rxEsc(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function rowNames(r, users){
  const out = [];
  ROW_NAME_KEYS.forEach(function(k){ const v = r && r[k]; (Array.isArray(v) ? v : [v]).forEach(function(x){ const t = s(x && typeof x === 'object' ? (x.name || x.company) : x); if (t.length >= 3 && !/^(auto|automations?|system|template|crm|grayco)$/i.test(t)) out.push(t); }); });
  arr(users).forEach(function(u){ const t = s(u && u.name); if (t.length >= 3) out.push(t); });
  return out.sort(function(a, b){ return b.length - a.length; });
}
function rowTitle(r, users){
  let t = s(r && (r.title || r.name || r.task));
  rowNames(r, users).forEach(function(n){ t = t.replace(new RegExp('\\b' + rxEsc(n) + "(?:'s)?\\b", 'gi'), ' '); });
  arr(users).forEach(function(u){ const f = s(u && u.name).split(/\s+/)[0]; if (f.length >= 3) t = t.replace(new RegExp('\\b' + rxEsc(f) + "'s\\b", 'gi'), ' '); });   /* "Marco's crew" → "crew" */
  t = t.replace(/\$\s?\d[\d,]*(?:\.\d{2})?/g, ' ').replace(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g, ' ').replace(/\b(?:with|by|for|w\/)\s*(?=[—–\-:|,]|$)/gi, ' ')
    .replace(/\(\s*\)/g, ' ').replace(/\s*([—–\-:|,]\s*)+$/g, '').replace(/^\s*[—–\-:|,]+\s*/, '').replace(/\s*[—–\-:|]\s*[—–\-:|]\s*/g, ' — ').replace(/\s+/g, ' ').trim();
  return t;
}
function SYN(){ return require('./_lib/schedsync.js'); }   /* patch SCHEDSYNC: one schedule — who sees what */
function rowShown(r, p){
  if (!r || typeof r !== 'object' || s(r.pid || r.projectId) !== s(p.id)) return false;
  const tentDoc = SYN().isTent(r) && s(r.source) === 'sched-doc' && r.tentShow === true;   /* patch SCHEDSYNC: a GrayCo "Tentative" schedule PDF's rows show, tagged */
  if (r.deleted === true || r.archived === true || (!tentDoc && (r.tentative === true || /^tentative$/i.test(s(r.scope)))) || /^(personal|private)$/i.test(s(r.scope))) return false;
  if (r.private === true || r.internal === true || r.staffOnly === true || r.customerVisible === false || r.portal === false || r.hideCustomer === true) return false;
  if (!SYN().custVisible(r)) return false;   /* patch SCHEDSYNC: a sub's work dates only after the PM's 👁 Show; a sub's own entries never by default */
  if (ROW_HIDE_TYPE.test(s(r.type))) return false;
  if (p.portalInspections === false && (r.insId || /^inspection$/i.test(s(r.type)))) return false;
  return !!ymd(r.date || r.start);
}
/* patch SCHEDSYNC (owner 12/03: "Show 2 weeks out for customer portals scheduling"): 📅 Your job schedule = today … +14 days (+ in
   progress), "Tentative" only on a Relaxed job, one "Estimated completion" past the window; the job's name is taken off a row's title */
function custTimeline(p, sched, users, today){
  const all = custStepsAll(p, sched, users, true), Y = SYN();
  return Y.custWindow(all, today || require('./_lib/memday.js').day(), { relaxed: Y.modeOf(p) === 'relaxed' });
}
function custSteps(p, sched, users){ return custTimeline(p, sched, users).steps; }
function custStepsAll(p, sched, users, rich){
  const plan = portalSteps(p, sched).map(function(x){ return { name: x.name, date: x.date, end: x.end, done: x.done }; });
  if (!Array.isArray(sched) || !p) { const k0 = plan.findIndex(function(x){ return !x.done; }); if (k0 >= 0) plan[k0].now = true; return plan; }
  const t = require('./_lib/memday.js').day(), planIds = {}, planDays = {}, seen = {};
  const pl = p.schedPlan && Array.isArray(p.schedPlan.steps) ? p.schedPlan.steps : [];
  pl.forEach(function(x){ if (x && x.id) planIds[s(x.id)] = 1; });
  plan.forEach(function(x){ if (x.date) planDays[x.date] = 1; seen[low(x.name) + '|' + x.date] = 1; });
  const rows = [];
  SCHEDVIS.visible(sched).forEach(function(r){
    if (!rowShown(r, p)) return;
    if (s(r.tplTask) && planIds[s(r.tplTask)] && plan.length) return;   /* the plan step shows it */
    const d = ymd(r.date || r.start), e = ymd(r.endDateSch || r.endDate || r.end);
    if ((SCHEDVIS.kindOf(r) || /^\s*(start|finish|end|completion)\b\s*[—–:-]/i.test(s(r.title))) && planDays[d]) return;   /* a hand Start / Finish entry on a plan step's day */
    let name = clip(rowTitle(r, users), 90); if (!name || !/[a-z]/i.test(name)) return;
    if (rich && s(p.name) && name.toLowerCase().indexOf(low(p.name) + ' — ') === 0) name = name.slice(s(p.name).length + 3).trim();   /* patch SCHEDSYNC: "<job> — Cabinets installed" → "Cabinets installed" */
    const k = low(name) + '|' + d; if (seen[k]) return; seen[k] = 1;
    const end = e && e > d ? e : '';
    const o = { name: name, date: d, end: end, done: (end || d) < t };
    if (rich) { if (SYN().isTent(r)) o.tent = true; if (SYN().isCompletion(r)) o.completion = true; }
    rows.push(o);
  });
  if (rich) { plan.forEach(function(x){ if (SYN().isCompletion({ title: x.name })) x.completion = true; }); return plan.concat(rows); }   /* patch SCHEDSYNC: the window is cut after (custTimeline) */
  const l = plan.concat(rows).sort(function(a, b){ return (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0; }).slice(0, 60);
  const i = l.findIndex(function(x){ return !x.done; }); if (i >= 0) l[i].now = true;
  return l;
}
/* ── patch GCPORTAL (owner 11/03: "this is A&B and this is commercial … this is also a sub, so we won't offer maintenance for
   jobs we're working for big GCs. Make this portal template different for when we're subbing for a big GC.")
   portalStyle(data, p) → { gc, why }: the job's own choice first (job.portalStyle 'gc' | 'home', set on its Customer portal card),
   else a GC job: the GC-portal rule (_lib/gcp.js isGcJob: job.gcJob / hiredBy gc / the customer account's type is 'gc'), a bid
   we made as the SUB (_lib/bid-role.js, PRIMESUB — the job's lead, or the job itself: BuildingConnected, PlanHub, A&B, …), or a
   commercial job whose client is a contractor / builder. ── */
const GC_STAGES = ['Bid submitted', 'Awarded / subcontract signed', 'Scheduled / mobilizing', 'In progress', 'Punch list', 'Pay application / final invoice', 'Closed'];
const COMMERCIAL_TYPE = /commercial|new construction|tenant|\bti\b|government|municipal|school|church|industrial|warehouse|retail|office build|multi.?family/i;
const GC_NAME = /\b(construction|constructors?|contractors?|contracting|builders?|building group|general contract)/i;
const COMPANY_NAME = /\b(inc|llc|l\.l\.c|co|corp|corporation|company|construction|constructors?|contractors?|contracting|builders?|group|ltd|lp|llp|pllc|services|enterprises|properties|property management|management|holdings|partners|associates|church|school|district|city of|county|authority|university|hospital|apartments|investments|realty|industries)\b\.?/i;
function jobLead(data, p){ const pid = s(p.id); return arr(data.leads).find(function(l){ return l && (s(l.projectId) === pid || s(l.pid) === pid || s(l.fromProjectId) === pid || (s(p.leadId) && s(l.id) === s(p.leadId)) || (s(p.fromLeadId) && s(l.id) === s(p.fromLeadId))); }) || null; }
function custRecOf(data, p){ return require('./_lib/custrec.js').any(data.customers, p); }
function portalStyle(data, p){
  const o = low(p && p.portalStyle);
  if (o === 'gc') return { gc: true, why: 'set on the job (GC — we are the sub)' };
  if (o === 'home' || o === 'homeowner') return { gc: false, why: 'set on the job (homeowner)' };
  try { if (require('./_lib/gcp.js').isGcJob(data, p)) return { gc: true, why: p.gcJob === true || low(p.hiredBy) === 'gc' ? 'a GC job' : 'the client is a GC account' }; } catch (e) {}
  try {
    const BR = require('./_lib/bid-role.js'), l = jobLead(data, p);
    if (l && BR.role(l) === 'sub') return { gc: true, why: 'we bid it as the sub (' + (s(l.source) || 'bid') + ')' };
    if (BR.role({ source: s(p.source || p.leadSource), type: s(p.type || p.jobType), gc: p.gc, owner: p.owner }) === 'sub') return { gc: true, why: 'we bid it as the sub (' + s(p.source || p.leadSource) + ')' };
  } catch (e) {}
  const c = custRecOf(data, p), nm = s(p.client || (c && (c.name || c.company)));
  if (COMMERCIAL_TYPE.test(s(p.type || p.jobType)) && GC_NAME.test(nm)) return { gc: true, why: 'a commercial job for a contractor' };
  return { gc: false, why: '' };
}
/* patch PORTALDEF: who is looking and what they may see (netlify/functions/_lib/portaldef.js + /portaldef-core.js). A staff preview
   (👁 Customer view) sees what the customer sees, or — with body.viewAs — what one kind of person sees. */
function PDL(){ return require('./_lib/portaldef.js'); }
async function pdOf(data, p, row, body){
  if (row && row.preview) { const L = PDL(), b = L.baseOf(exports._core, data, p), va = s(body && body.viewAs); const kind = L.PD.KIND_KEYS.indexOf(va) > -1 ? va : b.kind; return { kind: kind, a: L.PD.allows(await L.load(false), p, kind) }; }
  return PDL().forRow(exports._core, data, p, row || {});
}
/* ── patch PORTALSEE: what the customer's portal shows (netlify/functions/_lib/portalshow.js) — the company switch
   (gc_portal_settings.plans, default OFF), residential vs commercial, a GC job, and the job's own switches (job.portalShow) ── */
function PS(){ return require('./_lib/portalshow.js'); }
async function portalShowFor(data, p){
  const st = await settingsGet();
  p = await require('./_lib/portalcfg.js').jobView(data, p);   /* patch PORTALJOB: the job's own pick > the customer's pick > Automatic */
  let plansAdded = false; try { const m = await exports._core.kvRead(['gc_maint']); plansAdded = arr(typeof m.gc_maint === 'string' ? JSON.parse(m.gc_maint) : m.gc_maint).some(function(c){ return c && s(c.pid) === s(p && p.id) && /^(quoted|signed)$/.test(s(c.status)); }); } catch (e) {}   /* PLANADD: a plan we quoted on this job shows on its portal */
  return PS().resolve(p, { plansAdded: plansAdded, gc: portalStyle(data, p).gc, commercial: PS().commercial(p, custRecOf(data, p)), plansOn: st.plans === true, homeOff: CHOME().hiddenMap(st) });   /* patch CUSTHOME: a card the company hides is never shown */
}
/* takes a hidden section out of the customer's view (never sent), and tells the page what to show */
/* patch PORTALSEE (owner 11/27: "dont have lead in these"): the customer's "Where your job is" never lists GrayCo's own sales steps
   (Lead, Contacted, Appointment booked). A residential job starts at "Estimate sent"; a commercial job at "Contract signed +
   scheduled" (or "Estimate sent" while that is where it is). Before the first step shown: stage -1 (nothing "now"),
   "Getting your estimate ready". The stage index is moved with the list, so it still points at the right step. */
const SALES_STEPS = 3, PRE_STAGE = 'Getting your estimate ready';
function custStages(view, commercial){
  const j = view && view.job; if (!j || !Array.isArray(j.stages) || j.stages[0] !== STAGES[0] || j.stages.length !== STAGES.length) return view;
  const st = Number(j.stage) || 0, from = commercial && st !== SALES_STEPS ? SALES_STEPS + 1 : SALES_STEPS;
  j.stages = STAGES.slice(from); j.stage = st - from;
  if (j.stage < 0) { j.stage = -1; j.stageName = PRE_STAGE; }
  return view;
}
function custStageName(name){ return STAGES.indexOf(s(name)) >= 0 && STAGES.indexOf(s(name)) < SALES_STEPS ? PRE_STAGE : name; }
function showApply(view, sh){
  if (!view || !sh) return view;
  view.show = PS().forPage(sh);
  require('./_lib/portalcfg.js').strip(view, sh);   /* patch PORTALJOB: a hidden checklist / updates is not sent */
  if (view.variant !== 'gc') custStages(view, sh.commercial);
  if (sh.review === false) { view.showReview = false; view.review = null; }
  if (sh.pay === false) { view.money = { contract: 0, changeOrders: [], invoices: [], payments: [], paid: 0, due: 0, finalInvoice: null }; view.payCard = null; }
  if (sh.pay === false && Array.isArray(view.workOrders)) view.workOrders = view.workOrders.map(function(w){ return Object.assign({}, w, { invoices: [] }); });   /* patch ACCTJOB: no invoice on a work order either */
  if (sh.docs === false) view.docs = [];
  return view;
}
/* the client is a company (greet it by its name — never "Hi A" from "A & B Construction Co., Inc.") */
function clientIsCompany(data, p){
  const c = custRecOf(data, p), nm = s(p.client || p.customer || p.clientName || (c && (c.name || c.company)));
  if (c && /^(gc|commercial|company|business|government|property_manager|pm)$/i.test(s(c.type))) return true;
  if (c && s(c.company) && low(c.company) === low(nm) && !s(c.firstName)) return true;
  return COMPANY_NAME.test(nm);
}
function gcStageOf(h, p, steps){ return SSC().gcIndex(h, p, steps); }   /* patch STAGESYNC: the shared mapping (stagesync-core.js gcIndex) */
/* patch STAGESYNC: the stage is ONE shared rule (/stagesync-core.js — the CRM page loads the same file): the job's status / CRM stage,
   its progress % (> 0 → In progress, 100 → Punch list / Final invoice, never Closed, never backward), a person's pick (wins until the
   progress changes). Worked out on every read, so an old job shows the right place without any fix-up write. */
function SSC(){ return require('../../stagesync-core.js'); }
function stageOf(p, ctx){
  const finals = ctx.invoices.filter(invFinal);
  return SSC().stageOf(p, { finals: finals.length, finalOpen: finals.some(function(r){ return invBalance(r) > 0; }), openPunch: ctx.openPunch, proposals: ctx.proposals, leadStage: ctx.leadStage }).i;
}

/* ── THE WHITELIST: the only things a customer ever gets ───────────────────── */
function methodOf(x){
  const t = low([x.method, x.payMethod, x.type, x.note, x.memo, x.ref].filter(function(v){ return typeof v === 'string'; }).join(' '));
  if (/cash/.test(t)) return 'Cash';
  if (/check|chk|check|#\s*\d/.test(t)) return 'Check';
  return 'Payment';
}
function carrierWords(p){
  const out = [];
  ['insCarrier', 'carrier', 'insurer', 'insuranceCompany', 'insuranceCarrier', 'insCompany', 'insuranceCo', 'carrierName'].forEach(function(k){
    const v = s(p[k]); if (v.length >= 3) out.push(v);
  });
  return out;
}
/* patch BB2: every claim on the job (gc_kv gc_claims, also a deleted one) — its carrier, program / TPA and the
   adjusting companies are scrubbed from everything the customer gets, like the job's own carrier field */
function claimWords(data, pid, keepCarrier){
  const out = [];
  arr(data && data.gc_claims).forEach(function(c){
    if (!c || s(c.projectId) !== s(pid)) return;
    [keepCarrier ? '' : c.carrier, c.adjuster && c.adjuster.company, c.deskAdjuster && c.deskAdjuster.company, /^none/i.test(s(c.program)) ? '' : c.program]
      .concat(c.progNotice ? [c.progNotice.from].concat(arr(c.progNotice.notices).map(function(n){ return n && n.from; })) : [])   /* the program or system the job came through */
      .forEach(function(v){ v = s(v); if (v.length >= 3 && out.indexOf(v) < 0) out.push(v); });
  });
  return out;
}
function scrub(obj, words){
  if (!words.length) return obj;
  const res = words.map(function(w){ return w instanceof RegExp ? w : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); });
  (function walk(o){
    Object.keys(o).forEach(function(k){
      const v = o[k];
      if (typeof v === 'string' && !/^https?:/.test(v)) { let t = v; res.forEach(function(re){ t = t.replace(re, 'your insurance company'); }); o[k] = t; }
      else if (v && typeof v === 'object') walk(v);
    });
  })(obj);
  return obj;
}
function streetKey(a){ const m = /^\s*(\d+)\s+([A-Za-z]+)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }
/* patch ESTIN (owner, 10/24): no estimate or proposal reaches the customer portal by itself. From this build on, an
   estimate shows only once the customer signed / accepted it or a person shared it; a proposal / estimate paper the CRM
   filed by itself (Google Docs, the GrayCo template, an upload) only once approved (the paper-to-sign comes in through
   portal-sign.js when its e-mail is approved). Older estimates and papers keep the rules they had. */
const ESTIN_BOOT = '2026-10-24';
function estinNew(x){ const t = s(x && (x.createdAt || x.created || x.uploadedAt || x.savedAt || x.uploaded || x.date)).slice(0, 10); return !!t && t >= ESTIN_BOOT; }
function estinEstHidden(e){ return estinNew(e) && e.portalShare !== true && !/signed|accept|won|contract/.test(low(e.status)); }
function estinDocHidden(d){
  if (!estinNew(d) || d.portalShare === true || d.signedAt || s(d.source) === 'portal-signature') return false;
  return /^(estin|estin-source|gdoc|proposal|estimate)$/.test(s(d.source)) || !!s(d.estimateId) || d.estinWaiting === true;
}
function proposalShown(e, pid, p){
  if (!e || e.portalHide === true || s(e.signedReplacedBy)) return false;   /* patch ESTSIGNED: an unsigned version whose signed one took its place */
  let linked = pidOf(e) === pid || (s(e.id) && (s(e.id) === s(p.estimateId) || s(e.id) === s(p._lastEstId)));
  if (!linked && !pidOf(e) && gdocInfo(e.gdocUrl)) {      /* gdocs-sync brings a Doc in without a job: match it */
    const cl = low(p.client), st = streetKey(p.address);
    if ((cl && cl.length >= 4 && (low(e.client) === cl || low(e.name).indexOf(cl) >= 0)) || (st && low(e.name + ' ' + e.address).indexOf(st) >= 0)) linked = true;
  }
  if (!linked) return false;
  if (estinEstHidden(e)) return false;   /* patch ESTIN */
  if (e.portalShare === true) return true;
  if (yesStatus(e.status, /sent|sign|approv|accept|final|won|contract/)) return true;
  return !!gdocInfo(e.gdocUrl);   /* a Google Doc proposal linked to the job (gdocs-sync) */
}
/* patch ESTSIGN: the one rule for "this estimate is on this customer's page" — buildView (the page) and portal-sign.js (can it be signed?) ask it here.
   estOnJob: the job's, not hidden, not switched off on 📄 Paperwork. estSettled: the card says Accepted / Declined, so it has no "Accept & sign".
   estPaper → { st: 'on' the page, to be signed · 'off' taken away (deleted, hidden, replaced, switched off, a person's ✕: x = when) · 'wait' not shown (yet) }.
   A settled one, and one on a job that is over or already signed (estfollow.js), is asked for only when a person approved it for the portal. Unknown (no job, no record, gate unreadable) = 'wait'. */
function estOnJob(e, p, sel){ return proposalShown(e, s(p.id), p) && !(sel.off.proposal && s(e.id) === sel.estId); }
function estSettled(st){ st = low(st); return /won|signed|accept|contract/.test(st) ? 'Accepted' : /lost|declin|reject/.test(st) ? 'Declined' : ''; }
/* estStop: why a paper that was sent may be read but not signed (r = its signature request): 'closed' · 'changed' · '' (sign it).
   closed: the job is lost, cancelled, archived, deleted or finished, the estimate is lost, or the job was signed after this was asked for.
   changed: the estimate is no longer what was sent. A newer PDF went out; or the fingerprint the CRM keeps with that PDF (index.html contentSig: name,
   total, lines, scope; numbers read as the CRM reads them, "12 SF" is 12) is another one now; or, nothing kept, its total is not the paper's amount (an uploaded PDF has none: it carries its own). */
function estSig(e, sees){
  const L = (Array.isArray(e.lines) ? e.lines : Array.isArray(e.mats) ? e.mats : []).map(function(x){ x = x || {}; return [s(x.desc || x.name || x.description), num(x.qty), num(x.charge || x.price || x.total || x.sell), s(x.unit)].join('~'); });
  const t = JSON.stringify([s(e.name), num(e.totalCharge), L, s(e.scopeText || (e.scope && e.scope.text)), s(e.sourceRef), sees]); let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return 'c' + (h >>> 0).toString(36) + '.' + t.length;
}
function estChanged(e, r){
  const L = arr(e.sentPdfs), ref = s(r.docRef), row = ref ? L.filter(function(x){ return s(x.ref) === ref; }).pop() : null, cur = s(e.sentPdf && e.sentPdf.ref) || s((L[L.length - 1] || {}).ref);
  if (row && cur && cur !== ref) return true;
  if (row && s(row.contentSig)) return [s(e.customerSees), '', 'pdf', 'template'].every(function(c){ return estSig(e, c) !== s(row.contentSig); });   /* the CRM noted which PDF goes out just after it took the fingerprint: that alone is no change (another PDF is seen above) */
  if (r.amount == null || r.amount === '') return false;
  const own = num(e.totalCharge), T = own ? [own] : [e.quoteTotal, e.contract, e.total, e.priceVal].map(num).filter(Boolean);
  return T.length > 0 && !T.some(function(v){ return Math.abs(v - num(r.amount)) < 0.011; });
}
function jobOver(p){ return !p || require('./_lib/acctjob.js').gone(p) || /lost|dead|cancel|declin|no.?bid|not.?bidding|^(complete|completed|closed|done)$/i.test(s(p.status)); }
function jobSigned(p){ return low(p.contractStatus) === 'signed' || !!s(p.contractSignedAt) || !!p.contractSigned; }
function estStop(data, p, r){
  if (jobOver(p)) return 'closed';
  const e = arr(data && data.estimates).find(function(x){ return x && s(x.id) === s(r.refId); }); if (!e) return data && data.estimates == null ? '' : 'closed';   /* deleted in the CRM: its row is gone */
  if (e.deleted === true || e.archived === true || estSettled(e.status) === 'Declined') return 'closed';
  if (jobSigned(p)) { const on = s(p.contractSignedAt || (p.contractSigned && p.contractSigned.at)), asked = s(r.updatedAt || r.createdAt); if (!on || asked.slice(0, on.length) <= on) return 'closed'; }
  return estChanged(e, r) ? 'changed' : '';
}
function estPaper(data, p, estId, G){
  const e = p && s(estId) ? arr(data && data.estimates).find(function(x){ return x && s(x.id) === s(estId); }) : null;
  if (!e) return { st: 'wait' };
  const key = gateKeyOf('e', e), en = G && G.ok ? G.map[key] : null, sel = PDL().PD.paperSel(p);
  if (en && /rejected|recorded/.test(s(en.st))) return { st: 'off', x: s(en.decidedAt || en.at) || '9' };
  if (e.deleted === true || e.archived === true || e.portalHide === true || s(e.signedReplacedBy) || (sel.off.proposal && s(e.id) === sel.estId)) return { st: 'off' };
  if (!G || !G.ok || !estOnJob(e, p, sel) || !gateAllows(G, p, key, e, null, null)) return { st: 'wait' };
  const open = !estSettled(e.status) && !jobOver(p) && !jobSigned(p) && !require('./_lib/estfollow.js').stopWhy(p, {});
  return { st: open || (en && en.st === 'approved') || (G.gf[s(p.id)] && G.gf[s(p.id)][key]) ? 'on' : 'wait' };
}
/* patch PORTALFIX: the CRM's "over 1 MB" flag (oversize → needsReview) was meant for files kept INSIDE the job file. A file kept in
   storage (ref sb:crm-files/…, no inline data) is not in the job file at all — a survey report or signed contract over 1 MB that
   someone ticked for the portal is shown. needsReview set for any other reason (a quick-add / phone upload or import still
   waiting, confirmed:false, an import preview, reviewWhy other than size) still hides it. */
function sizeOnlyReview(d){
  if (!d || d.needsReview !== true || d.oversize !== true || d.portalShare !== true) return false;
  if (!refPath(d.ref) || (typeof d.data === 'string' && d.data.length > 0)) return false;
  if (s(d.reviewWhy) && s(d.reviewWhy) !== 'size') return false;
  if (d.confirmed === false || d.importPreview === true || d.needsFiling === true || /^(quickadd|mobile|voice)$/i.test(s(d.source))) return false;
  return true;
}
function reviewHides(d){ return !!d && d.needsReview === true && !sizeOnlyReview(d); }
function MPP(){ return require('./_lib/moneypaper.js'); }   /* patch DOCEDIT2: an edited copy of an estimate / invoice / change order / pay app PDF is never shown */
/* patch DOCSUPER (owner 12/11): "certified payroll stuff can be shown to customers, other payroll shouldn't, and other money-paying-to-subs
   documents, no sub scopes with prices etc allowed in portals" — sub money paperwork and payroll / tax papers never reach a customer's
   portal, even when someone ticked the box (certified payroll may: docsuper-core.js moneyClass) */
function DSC(){ return require('../../docsuper-core.js'); }
/* patch SCOPERULE (owner 12/11): "a sub scope with subs' names is for subs, and a scope without sub names is for the portals for customers"
   — a scope that names one of our subs / suppliers (Subs + Vendors, names read with the CRM data) never reaches a customer's portal */
let SUBN = [];
function custNeverDoc(d){ try { return !!DSC().custNever(d, { subs: SUBN }); } catch (e) { return false; } }
function D3(){ return require('../../design3d-core.js'); }   /* patch PORTAL3D */
function docShown(d, pid, shownEst){
  if (!d || pidOf(d) !== pid) return false;
  if (custNeverDoc(d)) return false;   /* patch DOCSUPER */
  if (D3().isDesign(d)) return false;   /* patch PORTAL3D: a 3D design has its own button (action 'design'), it is not a paper */
  if (MPP().blockedEdit(d)) return false;   /* patch DOCEDIT2 */
  if (reviewHides(d) || d.deleted === true) return false;   /* patch PORTALFIX: was any needsReview */
  if (secHides(d)) return false;   /* patch PORTALFIX3: never an index / README, never a paper left in 📂 Unsorted */
  if (estinDocHidden(d)) return false;   /* patch ESTIN */
  if (d.portalShare === true) return true;
  if (d.portalShare === false) return false;
  if (/companycam/i.test(s(d.cat) + s(d.source))) return false;
  if (d.estimateId && shownEst[s(d.estimateId)]) return true;
  if (VP().visitReport(d)) return true;   /* patch VISITPORTAL: the visit's inspection / moisture / damage / photo report */
  return customerFacing(d);
}
/* the papers a customer gets (owner list + the PM Operations Manual forms); never the internal ones */
const CUSTOMER_DOC = /proposal|contract|change.?order|\binvoice|warrant|welcome|faq|completion|certificate of (substantial )?completion|final inspection|sign.?off|lien|waiver|work auth|customer portal|closeout|receipt/i;
const INTERNAL_DOC = /\bsub(contract(or)?)?\b|subcontract|sub.?agreement|job sheet|w-?9|\bcoi\b|certificate of insurance|onboarding|\bbid|vendor|supplier|\bcost|budget|payroll|commission|internal|operations manual|takeoff|purchase order|timesheet|tax return/i;
function customerFacing(d){
  const t = s(d.cat) + ' | ' + s(d.name) + ' | ' + s(d.kind);
  if (INTERNAL_DOC.test(t)) return false;
  return CUSTOMER_DOC.test(t);
}

/* ── patch PORTALGATE (owner, 10/24): "it should be approved for customer portal … even in crm you still have to
   approve in your approvals to put it in the portal for them … it has to go through channels."
   Nothing NEW reaches a customer's portal page without an approval: a proposal / estimate (the estimate builder's,
   a Google Doc's, a Word / PDF upload's — the job's PM approves it; the APM only when "APMs may approve" is on;
   admins always), a document marked for the customer (Docs / Files, Google Docs papers, the default job papers,
   the closeout papers, the warranty), a Google Doc or link on the job. INVOICES ARE NOT GATED (owner, 10/24):
   they go into the portal as before. Each gated thing has a key (e:<estimate> d:<doc> l:<link> g:<job>:<doc url>); gc_kv "gc_portal_gate" (a JSON list) holds
     · one "_meta" row: when the gate started, and the keys every job already showed then (gf) — those stay;
     · one row per key a person decided: approved / rejected / recorded (record-only: never shown) / pending.
   A key the page would show that is neither in gf nor approved is hidden and goes on ✅ Approvals as a
   "portal_publish" item for the job's PM (an admin can approve anything). Approving it shows it in the portal.
   An approved "please sign" e-mail for an estimate / paper approves that key too.
   Not gated (they already need a person): the PM's own 📣 posts and the 🟢 Crew arrived / 🏁 Done for today
   posts, the change orders and papers the customer signs (their e-mails wait on Approvals), payments.
   History / record-only jobs and records (importedHistory / noSend / historyOnly) never go up and never make
   an approval. Data-entry mode: an approval cannot put anything in a portal (use "Approve as record-only").
   Unreadable gate → fail closed: nothing new is shown. ── */
const GATE_KEY = 'gc_portal_gate';
const GATE_TTL = 15e3;
let GATE_LAST = null, GATE_AT = 0;
function gHash(v){ return crypto.createHash('sha256').update(s(v)).digest('hex').slice(0, 12); }
function gateKeyOf(type, x, p){
  if (type === 'g') return 'g:' + s(p && p.id) + ':' + gHash(p && p.gdocUrl);
  if (type === 'l') return 'l:' + (s(x && x.id) || gHash(x && x.url));
  return type + ':' + s(x && x.id);
}
function historyJob(p){ return !!(p && (p.importedHistory === true || p.noSend === true || p.historyOnly === true)); }
function historyRec(r){ return !!(r && (r.importedHistory === true || r.noSend === true || r.historyOnly === true || r.recordOnly === true)); }
function gateParse(list){
  const meta = list.find(function(x){ return x && x.id === '_meta'; }) || null;
  const map = {};
  list.forEach(function(x){ if (x && x.id && x.id !== '_meta') map[s(x.id)] = x; });
  const gf = {};
  if (meta && meta.gf && typeof meta.gf === 'object') Object.keys(meta.gf).forEach(function(pid){ const o = {}; (Array.isArray(meta.gf[pid]) ? meta.gf[pid] : []).forEach(function(k){ o[s(k)] = 1; }); gf[pid] = o; });
  return { ok: !!meta, since: meta ? s(meta.since) : '', map: map, gf: gf };
}
/* what a job's portal page would show WITHOUT the gate (the keys) — the snapshot the gate starts from */
function gateRawKeys(data, p){
  const pid = s(p.id), out = [];
  const ests = arr(data.estimates).filter(function(e){ return proposalShown(e, pid, p); });
  const shownEst = {}; ests.forEach(function(e){ shownEst[s(e.id)] = 1; out.push(gateKeyOf('e', e)); });
  const ins = insJobOf(data, p);
  arr(data.projectDocs).filter(function(d){ return ins ? insDocShown(d, pid, shownEst) : docShown(d, pid, shownEst); }).forEach(function(d){ out.push(gateKeyOf('d', d)); });
  if (gdocInfo(p.gdocUrl)) out.push(gateKeyOf('g', null, p));
  arr(p.portalLinks).forEach(function(l){ if (l && l.hidden !== true && httpsUrl(l.url)) out.push(gateKeyOf('l', l)); });
  return out;
}
async function gateGet(data, force){
  if (!force && GATE_LAST && Date.now() - GATE_AT < GATE_TTL) return GATE_LAST;
  let cur = null; try { cur = await kvListRead(GATE_KEY); } catch (e) { cur = null; }
  if (!cur) { return GATE_LAST && Date.now() - GATE_AT < 10 * 60e3 ? GATE_LAST : { ok: false, map: {}, gf: {}, since: '' }; }   /* unreadable: the last good copy (10 min), else closed */
  let G = gateParse(cur.list);
  if (!G.ok) {   /* the first look: everything every job shows today stays; from now on new things wait for an approval */
    try {
      const d = data || await crmData(true);
      const gf = {};
      arr(d.projects).forEach(function(p){ if (p && p.id != null && findProject(d, p.id)) { const k = gateRawKeys(d, p); if (k.length) gf[s(p.id)] = k; } });
      const meta = { id: '_meta', since: new Date().toISOString(), gf: gf, v: 1 };
      const w = await kvListUpdate(GATE_KEY, function(l){ return l.some(function(x){ return x && x.id === '_meta'; }) ? null : { list: [meta].concat(l), check: function(l2){ return l2.some(function(x){ return x && x.id === '_meta'; }); } }; });
      const again = await kvListRead(GATE_KEY);
      G = again ? gateParse(again.list) : (w.ok ? gateParse([meta]) : G);
    } catch (e) { try { console.log('[portal-gate] start failed: ' + (e && e.message || e)); } catch (x) {} }
  }
  if (G.ok) { GATE_LAST = G; GATE_AT = Date.now(); }
  return G;
}
/* owner exception (10/24): on an insurance-claim job the Work Authorization goes in the portal by itself when the job is
   made (patch PM3 posts it) — never gated. Tagged kind / docType / tmpl / template 'work_auth', or named "Work Authorization". */
function gateExempt(p, key, rec){
  if (!rec || key.slice(0, 2) !== 'd:') return false;
  /* patch VISITPORTAL (owner 12/04: "everything in there as soon as they open it up"): the first visit's report (inspection / moisture /
     damage / photo report — never an internal, sub, supplier, cost or insurance-company paper) goes in without waiting on ✅ Approvals;
     "Hidden" on the paper (portalShare false) keeps it out. It is never announced by e-mail (noticeItems). */
  try { if (VP().visitReport(rec)) { const g0 = GATE_LAST, e0 = g0 && g0.ok ? g0.map[key] : null; if (!(e0 && /rejected|recorded/.test(s(e0.st)))) return true; } } catch (e) {}   /* a person's ✕ on ✅ Approvals still wins */
  /* patch CUSTPORTAL: the copy of a paper the customer signed in the portal (portal-sign.js; the CRM files it on the job as
     source 'portal-signature') is theirs already — never gated (the gate's rule: "Not gated: … the papers the customer signs").
     Before, it waited on ✅ Approvals as "Put in the customer portal" and was missing from the customer's Documents. */
  if (s(rec.source) === 'portal-signature' && s(rec.signRequestId) && rec.deleted !== true && rec.portalShare !== false) return true;
  /* patch SIGNBOTH: the customer's HAND-SIGNED copy a PM posted in the job's documents (read as signed, or the PM said ✓ Yes) is theirs
     the same way — in their Documents at once; "Hidden" (portalShare false), internal / sub papers and a ✕ on ✅ Approvals keep it out */
  if (rec.portalShare === true && rec.internal !== true && rec.portalNever !== true && rec.hideFromCustomer !== true && !s(rec.subOnly) && require('./_lib/papersigned.js').isPaperCopy(rec)) { const g1 = GATE_LAST, e1 = g1 && g1.ok ? g1.map[key] : null; if (!(e1 && /rejected|recorded/.test(s(e1.st)))) return true; }
  const tag = low([rec.kind, rec.docType, rec.tmpl, rec.template, rec.genKind, rec.portalAuto].filter(function(v){ return typeof v === 'string'; }).join(' '));
  const isWa = /\bwork_auth\b/.test(tag) || /work[\s_-]*auth/i.test(s(rec.name) + ' ' + s(rec.cat));
  if (!isWa) return false;
  return !!(p && (isInsJob(p) || (p.isInsurance !== false && (s(p.claimId) || s(p.claimNumber) || s(p.claimNo)))));   /* patch PORTALKIND: not on a job ruled out / only word-guessed */
}
/* may this thing be on the job's portal page? (sync: the gate read last; buildView / notices read it first) */
/* patch PORTALPOL (owner 11/19: "Plans/documents can skip approval in portal"): a paper STAFF put in the portal themselves — uploaded
   from the portal editor (PORTALED, pped_…) or the job's 🏠 Portal card (pdoc_…), or switched on there by hand (portalLive) — goes
   live at once: no "⏳ Waiting for approval". Never an estimate's paper (ESTIN / ESTPDF keep their own rules), never an internal
   one, never one the customer may not have (portalShare must be true). One a person rejected on ✅ Approvals AFTER it was
   shared stays out. The e-mail telling the customer about it is unchanged (✅ Approvals). */
/* patch DOCBATCH (owner 12/16): "If I put them on the correct job already, there is nothing to approve. We only approve when we are unsure."
   A file a PERSON put on the job (📄 Post job files, a field upload, 📦 Import files, closeout, GrayCo Photos — never the automatic intake,
   a customer / sub upload, crm@, an internal / sub paper, an estimate's paper, one waiting for review) is the person's own action: no
   ✅ Approvals card; whether the customer sees it follows the per-type rules and the person's own choice at upload (portalShare). Files
   from before this rule keep their waiting cards (merged per job + hour by gateMerge — never approved for anyone). A person's ✕ wins. */
const DOCBATCH_FROM = '2026-12-17';
function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string' && x; }) : []; }
function personUp(key, rec){
  if (!rec || key.slice(0, 2) !== 'd:' || rec.deleted === true || reviewHides(rec)) return false;
  if (rec.internal === true || rec.portalNever === true || rec.hideFromCustomer === true || s(rec.subOnly) || s(rec.estimateId) || estinDocHidden(rec) || rec.estinWaiting === true || rec.confirmed === false || rec.needsReview === true) return false;
  if (s(rec.uploadedAt || rec.savedAt || rec.uploaded).slice(0, 10) < DOCBATCH_FROM) return false;
  const by = s(rec.by || rec.uploadedBy);
  if (!by || /\((customer portal|sub)\)|^(grayco|quick upload|google docs)$/i.test(by)) return false;
  const src = s(rec.source);
  if (src === 'post-job-files') return !(rec.docRead && rec.docRead.via === 'intake');
  return /^(field|zip-import|upload|closeout-[a-z-]+|grayco-photos)$/.test(src);
}
function staffLiveDoc(key, rec){
  if (rec && key.slice(0, 2) === 'l:' && s(rec.docKind) === 'selection' && rec.portalLive === true && rec.hidden !== true) return true;   /* patch PORTALFIX3: 🎨 material choices a person added — live at once, like a staff-posted paper */
  if (!rec || key.slice(0, 2) !== 'd:' || rec.portalShare !== true || rec.deleted === true || reviewHides(rec)) return false;   /* patch PORTALFIX: a ref-stored file flagged only for size still goes live */
  if (rec.internal === true || rec.portalNever === true || s(rec.estimateId) || estinDocHidden(rec) || rec.estinWaiting === true) return false;
  if (/^(estin|estin-source|gdoc|proposal|estimate|estimate-sent|estimate-upload|generated)$/.test(s(rec.source))) return false;
  return rec.portalLive === true || s(rec.source) === 'portal-editor' || s(rec.source) === 'portal-card' || /^(pped_|pdoc_)/.test(s(rec.id));
}
function gateAllows(G, p, key, rec, pending, info){
  /* patch SUBSIGN (owner 12/16): a sub's paper (Davis-Bacon / certified payroll / sub scope / W-9 / COI … or one routed to a sub) never
     skips ✅ Approvals — approving it puts it in THAT SUB's portal (gateOnApproved), never the customer's */
  if (key.slice(0, 2) === 'd:' && subStrong(rec)) {
    G = G || GATE_LAST; if (!G || !G.ok) return false;
    const es = G.map[key];
    if (SGC().routed(rec) && !(es && es.cust === true)) return false;
    if (es && es.st === 'approved') return true;
    if (G.gf[s(p.id)] && G.gf[s(p.id)][key]) return true;
    if (SGC().isPayroll(rec)) {   /* patch PAYROLLWALL: certified payroll makes no customer card; it shows only when a person ticks it for the customer on the paper itself (the box an upload starts with is not that) */
      const up = s(rec.uploadedAt || rec.savedAt || rec.uploaded), lv = s(rec.portalLiveAt);
      if (staffLiveDoc(key, rec) && (/^(portal-editor|portal-card)$/.test(s(rec.source)) || (lv && up && lv !== up)) && !(es && lv < s(es.decidedAt || es.at))) return true;
      if (SGC().signedPaper(rec)) return false;
    }
    if (es || historyJob(p) || historyRec(rec)) return false;
    if (pending && info) pending.push(Object.assign({ key: key }, info));
    return false;
  }
  if (gateExempt(p, key, rec)) return true;   /* the insurance Work Authorization (owner, 10/24) */
  if (/^(carrier|final)$/.test(s(rec && rec.claimSide)) && rec.portalShare !== false) { const gw = G || GATE_LAST, ew = gw && gw.ok ? gw.map[key] : null; if (!(ew && /rejected|recorded/.test(s(ew.st)))) return true; }   /* patch CLAIMWAY */
  if (rec && rec.claimSide === 'ours' && insEstOpen(p, rec)) { const go = G || GATE_LAST, eo = go && go.ok ? go.map[key] : null; return !!(eo && eo.st === 'approved') || !eo && !!(go && go.ok && go.gf[s(p.id)] && go.gf[s(p.id)][key]); }   /* no card: "This is our final estimate" opens it */
  try { if (!historyJob(p) && require('./_lib/portalpapers.js').crmMade(key, rec)) { const gc = G || GATE_LAST, ec = gc && gc.ok ? gc.map[key] : null; if (!(ec && /rejected|recorded/.test(s(ec.st)))) return true; } } catch (e) {}   /* patch PORTALREVIEW (owner 12/13): a paper the CRM made shows by itself; a person's ✕ still wins */
  if (staffLiveDoc(key, rec)) {   /* patch PORTALPOL */
    const g0 = G || GATE_LAST, e0 = g0 && g0.ok ? g0.map[key] : null;
    if (!e0 || !/rejected|recorded/.test(s(e0.st)) || s(e0.decidedAt || e0.at) < s(rec.portalLiveAt || '')) return true;
    return false;
  }
  if (personUp(key, rec) && !offerOpen(p, rec)) { const g2 = G || GATE_LAST, e2 = g2 && g2.ok ? g2.map[key] : null; if (!(e2 && /rejected|recorded/.test(s(e2.st)))) return true; }   /* patch DOCBATCH */
  G = G || GATE_LAST;
  if (!G || !G.ok) return false;
  const e = G.map[key];
  if (e && e.st === 'approved') return true;
  if (e && e.st === 'rejected' && e.via === 'office-list') return false;   /* patch CLAIMWAY: the office pressed Hide */
  if (G.gf[s(p.id)] && G.gf[s(p.id)][key]) return true;
  if (e) return false;                                           /* pending / rejected / recorded */
  if (historyJob(p) || historyRec(rec)) return false;           /* history never goes up and never asks */
  if (key.slice(0, 2) === 'd:' && invEntry(rec)) return false;   /* patch INVPAGESEND: nothing to put there and nobody is asked */
  if (pending && info) pending.push(Object.assign({ key: key }, info));
  return false;
}
/* the line the job page writes in Docs when a customer invoice is saved (gcProjInvoices.create, the draw invoice): a name and an amount, no file.
   The customer has the invoice itself. A line somebody marked for the portal still asks, and one approved before stays as it is. */
function invEntry(d){ return !!d && ((low(d.type) === 'invoice' && s(d.by) === 'Invoices') || (low(d.type) === 'co' && !!s(d.coId) && d.autoFiled === true)) /* patch SENTTRUTH: + a change order's own line (the customer signs the change order itself) */ && d.portalShare !== true
  && !['ref', 'fileRef', 'docRef', 'file', 'fileId', 'fileUrl', 'pdf', 'url', 'link', 'dataUrl', 'data', 'html', 'content', 'driveId', 'driveUrl', 'webViewLink', 'path', 'storagePath', 'src'].some(function(k){ return !!d[k]; }); }
function gateLabel(t){ return { e: 'Proposal / estimate', d: 'Document', l: 'Link', g: 'Google Doc' }[t] || 'Document'; }
/* patch OFFERDRAFT: one press on a card with several papers must not show a draft: offers and bills start "left out" there; when the card has
   nothing else, only the ones called a draft do */
function offerSkip(p, rows, data){
  const by = {}; arr(data && data.projectDocs).forEach(function(d){ by[s(d.id)] = d; });
  const of = rows.map(function(r){ return by[s(r.refId)] || { name: r.title }; }), off = rows.filter(function(r, i){ return offerOpen(p, of[i]); });
  return off.length < rows.length ? off.map(function(r){ return r.key; }) : rows.filter(function(r, i){ return DRAFT_WORD.test(paperWords(of[i])); }).map(function(r){ return r.key; });
}
/* patch PAYROLLWALL (owner 12/28): a paper nobody has to decide about — GrayCo's own certified payroll, one that is signed already — makes no
   card; nor does a sub's paper that came in a ZIP without one certain sub to sign it. It stays on the job, in the CRM only. */
async function withSubs(data){ if (arr(data && data.subs).length) return data; try { const ex = await kvRead(['subs', 'vendors']); return Object.assign({}, data, { subs: ex.subs, vendors: ex.vendors }); } catch (e) { return data; } }
function noCard(data, p, id){
  const d = arr(data.projectDocs).find(function(x){ return x && s(x.id) === s(id); }); if (!d) return '';
  let c = null; try { c = SGC().classify(d, p, data); } catch (e) { return ''; }
  if (c.keep) return c.why === 'own' ? 'GrayCo’s own certified payroll never goes in a sub’s portal' : 'Signed already: nobody has to sign it';
  if (c.sub && s(d.source) === 'zip-import' && (!c.match || SGC().signedPaper(d))) return 'From a ZIP: it stays on the job';
  return '';
}
/* the cards of such papers that wait already: closed (archived with the reason), nothing published; a card with other papers on it keeps those */
async function gateClose(data){
  const cur = await kvListRead(AQ_KEY); if (!cur || !cur.list.some(function(x){ return x && x.kind === 'portal_publish' && x.status === 'waiting' && !x.archived; })) return { closed: 0 };
  data = await withSubs(data); const at = new Date().toISOString(), why = {};
  const whyOf = function(k, x){ if (k.slice(0, 2) !== 'd:') return ''; if (why[k] === undefined) { const id = k.slice(2), d = arr(data.projectDocs).find(function(y){ return y && s(y.id) === id; }), p = findProject(data, (d && pidOf(d)) || s(x.jobId || x.pid)) || {}; why[k] = d ? (p.id != null ? noCard(data, p, id) : '') : noCard({ projectDocs: [{ id: id, name: s(x.title) }], subs: data.subs, vendors: data.vendors }, p, id); } return why[k]; };
  const r = await kvListUpdate(AQ_KEY, function(l){
    const keys = []; let cards = 0;
    l.forEach(function(x){ const m = x && x.meta || {}; if (!x || x.kind !== 'portal_publish' || x.status !== 'waiting' || x.archived || !m.gateKey) return;
      const ks = Array.isArray(m.gateKeys) && m.gateKeys.length ? m.gateKeys.map(s) : [s(m.gateKey)], off = ks.filter(function(k){ return whyOf(k, x); }); if (!off.length) return;
      off.forEach(function(k){ keys.push(k); }); x.updatedAt = at;
      if (off.length === ks.length) { cards++; x.status = 'recorded'; x.archived = true; x.archivedAt = at; x.closedBy = 'GrayCo'; x.closedWhy = whyOf(off[0], x); x.note = x.closedWhy + '. It stays on the job; nothing was put in a portal.'; return; }
      const left = ks.filter(function(k){ return off.indexOf(k) < 0; }); x.meta = Object.assign({}, m, { gateKey: left[0], gateKeys: left, rows: arr(m.rows).filter(function(q){ return left.indexOf(s(q.key)) > -1; }), refId: left[0].slice(2), gateSkip: strs(m.gateSkip).filter(function(k){ return left.indexOf(k) > -1; }) });
      x.title = '📄 Put in the customer portal — ' + left.length + (left.length === 1 ? ' document' : ' documents') + ' on ' + clip(s(x.jobName) || 'the job', 60); x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: off.length + ' taken off this card: ' + whyOf(off[0], x) }]).slice(-30); });
    return keys.length ? { list: l, check: function(){ return true; }, result: { keys: keys, cards: cards } } : null;
  });
  const out = r && r.ok && r.result && r.result.keys ? r.result : null; if (!out) return { closed: 0 };
  await kvListUpdate(GATE_KEY, function(l){ let n = 0; l.forEach(function(y){ if (y && y.st === 'pending' && out.keys.indexOf(s(y.id)) > -1) { y.st = 'recorded'; y.by = 'GrayCo'; y.decidedAt = at; y.why = clip(why[s(y.id)], 120); n++; } }); return n ? { list: l, check: function(){ return true; } } : null; });
  GATE_AT = 0; return { closed: out.cards, papers: out.keys.length };
}
/* a new thing → "pending" on the gate + one approval for the job's PM (idempotent by key) */
async function gateQueue(data, p, pending){
  if (!pending || !pending.length) return 0;
  const now = new Date().toISOString(), pid = s(p.id);
  if (pending.some(function(x){ return x.type === 'd'; })) { data = await withSubs(data); pending = pending.filter(function(x){ return !(x.type === 'd' && noCard(data, p, x.refId)); }); if (!pending.length) return 0; }   /* patch PAYROLLWALL */
  const add = pending.filter(function(x, i, a){ return a.findIndex(function(y){ return y.key === x.key; }) === i; }).slice(0, 25);
  const r = await kvListUpdate(GATE_KEY, function(l){
    const have = {}; l.forEach(function(x){ if (x && x.id) have[s(x.id)] = 1; });
    const nw = add.filter(function(x){ return !have[x.key]; }).map(function(x){ return { id: x.key, pid: pid, type: x.type, title: clip(x.title, 120), refId: s(x.refId), st: 'pending', at: now, aq: 'aq_gate_' + gHash(x.key) }; });
    if (!nw.length) return null;
    return { list: l.concat(nw), check: function(l2){ return nw.every(function(n){ return l2.some(function(y){ return y && y.id === n.id; }); }); }, result: nw };
  });
  const made = (r && r.ok && Array.isArray(r.result)) ? r.result : [];
  if (made.length) GATE_AT = 0;
  const pm = pmOf(data, p), cust = s(p.client || p.customer || p.clientName) || 'the customer';
  let n = 0;
  /* patch DOCBATCH: the files of ONE batch (same job, same hour) → ONE card listing them (each with its own pick); a sub's paper keeps its own */
  const docOf = function(g){ return arr(data.projectDocs).find(function(d){ return d && s(d.id) === s(g.refId); }) || null; };
  const isSubP = function(g){ try { const d0 = docOf(g); return !!(d0 && SGC().classify(d0, p, data).sub); } catch (e) { return false; } };
  const hourOf = function(g){ const d0 = docOf(g); return s(d0 && (d0.uploadedAt || d0.savedAt || d0.uploaded)).slice(0, 13) || s(g.at).slice(0, 13); };
  const byHour = {};
  made.forEach(function(g){ if (g.type === 'd' && !isSubP(g)) (byHour[hourOf(g)] = byHour[hourOf(g)] || []).push(g); });
  const grouped = {};
  for (const h of Object.keys(byHour)) {
    const gs = byHour[h]; if (gs.length < 2) continue;
    const gid = 'aq_gateb_' + gHash(pid + '|' + gs.map(function(g){ return g.id; }).sort().join('|'));
    gs.forEach(function(g){ grouped[g.id] = 1; });
    await kvListUpdate(GATE_KEY, function(l){ let c = 0; l.forEach(function(y){ if (y && gs.some(function(g){ return g.id === y.id; }) && y.aq !== gid) { y.aq = gid; c++; } }); return c ? { list: l, check: function(){ return true; } } : null; });
    const rows = gs.map(function(g){ return { key: g.id, title: clip(g.title || 'Document', 120), refId: s(g.refId) }; });
    const skip = offerSkip(p, rows, data);
    const okB = await queueApproval({ id: gid, kind: 'portal_publish', pid: pid, jobName: s(p.name), pm: pm, to: '', channel: 'portal',
      title: '📄 Put in the customer portal — ' + gs.length + ' documents on ' + clip(s(p.name), 60),
      subject: 'Show in ' + cust + '’s portal: ' + gs.length + ' documents',
      html: '<p><b>' + gs.length + ' documents</b> on ' + esc(jobTag(p) || s(p.name)) + ':</p><ul>' + rows.map(function(r){ return '<li>' + esc(r.title) + '</li>'; }).join('') + '</ul><p>Approve to show them on ' + esc(cust) + '’s GrayCo Portal page (✕ leave out any one first). ' + (skip.length ? '<b>' + skip.length + (skip.length === 1 ? ' paper that looks like an offer or a bill is' : ' papers that look like an offer or a bill are') + ' left out</b> until you press Put back. ' : '') + 'Nothing is e-mailed by this approval. Until then they stay in the CRM only.</p>', attachments: [],
      meta: { gateKey: rows[0].key, gateKeys: rows.map(function(r){ return r.key; }), rows: rows, type: 'd', refId: rows[0].refId, urgency: 'soon', batch: true, gateSkip: skip }, madeBy: { kind: 'automation', name: 'Customer portal check', auto: 'portal_publish' } });
    if (okB) n++;
  }
  for (const g of made) {
    if (grouped[g.id]) continue;
    const label = gateLabel(g.type);
    /* patch SUBSIGN: a sub's paper says so on its card ("Put in <sub>’s portal") — approving puts it there, never in the customer's */
    let sc = null; if (g.type === 'd') { try { if (!arr(data.subs).length) { try { const ex = await kvRead(['subs', 'vendors']); data = Object.assign({}, data, { subs: ex.subs, vendors: ex.vendors }); } catch (e) {} } const d0 = arr(data.projectDocs).find(function(d){ return d && s(d.id) === s(g.refId); }); const c0 = d0 ? SGC().classify(d0, p, data) : null; if (c0 && c0.sub) sc = c0; } catch (e) { sc = null; } }
    if (sc) {
      const sn = sc.match ? sc.match.name : '';
      const okS = await queueApproval({ id: g.aq, kind: 'portal_publish', pid: pid, jobName: s(p.name), pm: pm, to: '', channel: 'portal',
        title: '📄 Put in ' + (sn ? sn + '’s' : 'a sub’s') + ' portal — ' + label + ': ' + clip(g.title || label, 90),
        subject: 'Show in ' + (sn ? sn + '’s' : 'the sub’s') + ' portal to sign: ' + clip(g.title || label, 120),
        html: '<p><b>' + esc(label) + ':</b> ' + esc(g.title || label) + '</p><p>Job: ' + esc(jobTag(p) || s(p.name)) + '</p><p>A paper for a sub to sign' + (sc.kindLabel ? ' (' + esc(sc.kindLabel) + ')' : '') + '. Approve to put it in ' + esc(sn || 'the sub') + '’s portal to view, download and sign' + (sn ? '' : ' (you pick the sub)') + '. Never in the customer’s portal. Nothing is e-mailed or texted by this approval.</p>', attachments: [],
        meta: { gateKey: g.id, type: g.type, refId: g.refId, urgency: 'soon', subPaper: true, subId: sc.match ? sc.match.id : '', subName: sn }, madeBy: { kind: 'automation', name: 'Sub papers check', auto: 'portal_publish' } });
      if (okS) n++;
      continue;
    }
    const html = '<p><b>' + esc(label) + ':</b> ' + esc(g.title || label) + '</p><p>Job: ' + esc(jobTag(p) || s(p.name)) + '</p>' +
      '<p>Approve to show it on ' + esc(cust) + '’s GrayCo Portal page. Nothing is e-mailed by this approval. Until then it stays in the CRM only (⏳ Waiting for approval — not in portal).</p>';
    const ok = await queueApproval({ id: g.aq, kind: 'portal_publish', pid: pid, jobName: s(p.name), pm: pm, to: '', channel: 'portal',
      title: '📄 Put in the customer portal — ' + label + ': ' + clip(g.title || label, 90),
      subject: 'Show in ' + cust + '’s portal: ' + clip(g.title || label, 120), html: html, attachments: [],
      meta: { gateKey: g.id, type: g.type, refId: g.refId, urgency: 'soon' }, madeBy: { kind: 'automation', name: 'Customer portal check', auto: 'portal_publish' } });   /* patch CARDSRC */
    if (ok) n++;
  }
  return n;
}
/* set a key's decision (approved / rejected / recorded); approved also closes its own waiting approval item */
async function gateSet(key, st, me, why, extra){
  key = s(key); if (!key) return false;
  const now = new Date().toISOString();
  const r = await kvListUpdate(GATE_KEY, function(l){
    const x = l.find(function(y){ return y && y.id === key; });
    if (x && x.st === st) return null;
    const row = Object.assign({}, x || { id: key, at: now }, { st: st, by: s(me && me.by), byEmail: s(me && me.email), decidedAt: now, why: clip(why, 120) }, extra && typeof extra === 'object' ? extra : {});   /* + patch SUBSIGN: extra (cust / subSignId) */
    const nl = x ? l.map(function(y){ return y && y.id === key ? row : y; }) : l.concat([row]);
    return { list: nl, check: function(l2){ return l2.some(function(y){ return y && y.id === key && y.st === st; }); }, result: row };
  });
  GATE_AT = 0;
  if (st === 'approved') {   /* its own "Put in the portal" item, if one waits, is done */
    try { await kvListUpdate(AQ_KEY, function(l){ const it = l.find(function(y){ return y && y.kind === 'portal_publish' && (y.meta || {}).gateKey === key && (y.status === 'waiting' || y.status === 'sending'); }); if (!it) return null;
      it.status = 'sent'; it.sentAt = now; it.sentBy = s(me && me.by) || 'GrayCo'; it.updatedAt = now; it.note = 'Approved with ' + clip(why || 'another approval', 80);
      return { list: l, check: function(l2){ return l2.some(function(y){ return y && y.id === it.id && y.status === 'sent'; }); } }; }); } catch (e) {}
  }
  return !!(r && r.ok);
}
async function gateOnApproved(item, now){
  const m = item.meta || {}, key = s(m.gateKey);
  if (!key) return { ok: false, error: 'This approval has no portal item.' };
  const pay = await payKeep(item); if (pay.length) { for (const k of pay) await gateSet(k, 'recorded', { by: 'GrayCo' }, 'certified payroll stays on the job');   /* patch PAYROLLWALL: an old card, approved: nothing is put in any portal */
    const rest = (Array.isArray(m.gateKeys) ? m.gateKeys : []).map(s).filter(function(k){ return pay.indexOf(k) < 0; }); if (!rest.length) return { ok: true, posted: false, kept: true, pauseNote: 'It stays on the job in the CRM. It is not in any portal.' };
    return gateOnApproved(Object.assign({}, item, { meta: Object.assign({}, m, { gateKey: rest[0], gateKeys: rest }) }), now); }
  if (Array.isArray(m.gateKeys) && m.gateKeys.length) {   /* patch DOCBATCH: the batch card — every file but the ones a person left out */
    const apB = (item.approvals || []).slice(-1)[0] || {}, skip = strs(m.gateSkip);
    let good = 0, inN = 0;
    for (const k of m.gateKeys.map(s)) {
      if (skip.indexOf(k) >= 0) { if (await gateSet(k, 'rejected', { by: apB.by, email: apB.email }, 'left out when the batch was approved')) good++; continue; }
      inN++; if (await gateSet(k, 'approved', { by: apB.by, email: apB.email }, 'its approval (one card for the batch)')) good++;
    }
    return good === m.gateKeys.length ? { ok: true, posted: true, files: inN, left: skip.length } : { ok: false, error: 'Could not save all of them just now — try again.' };
  }
  /* patch PORTALPAUSE (owner 12/16: "keep clicking put in portal and it says it can't"): a person's approval puts the paper in the portal
     even in data-entry mode — it is not a message (no e-mail, no text; those stay paused) */
  const ap = (item.approvals || []).slice(-1)[0] || {};
  /* patch SUBSIGN (owner 12/16): a paper a SUB signs goes in that sub's portal (_lib/subsign.js gc_sub_sign — the sub's ✍️ Waiting for your
     signature, portal only, nothing e-mailed or texted), never the customer's: its gate key is recorded (never shown to the customer) */
  let pl = null; try { pl = await subPaperPlan(item); } catch (e) { pl = null; }
  if (pl && pl.sub) {
    const pick = s(m.subPick) || (pl.c.match && pl.c.match.id) || '';
    if (pick === 'customer' && pl.c.why === 'kind' && !pl.c.named) {
      const okc = await gateSet(key, 'approved', { by: ap.by, email: ap.email }, 'its approval (a person said: the customer’s paper)', { cust: true });
      return okc ? { ok: true, posted: true } : { ok: false, error: 'Could not save it just now — try again.' };
    }
    if (!pick || pick === 'customer') return { ok: false, needSub: true, error: 'Pick the sub — this paper goes in a sub’s portal, never the customer’s.' };
    const sb = pl.c.cands.find(function(c){ return c.id === pick; }) || (pl.c.match && pl.c.match.id === pick ? pl.c.match : { id: pick, name: '' });
    const r = await SSG().create({ pid: s(pl.p.id), subId: pick, sub: sb.name, kind: SGC().signKind(pl.doc), title: clip(s(pl.doc.name).replace(/\.[a-z0-9]{1,5}$/i, ''), 140), docRef: s(pl.doc.ref), docName: s(pl.doc.name),
      by: clip(ap.by || 'GrayCo', 80), portalOnly: true }, pl.data);
    if (!r || !r.ok) return { ok: false, error: s(r && r.error) || 'Could not put it in the sub’s portal — try again.' };
    const who = s(sb.name) || 'the sub';
    await gateSet(key, 'recorded', { by: ap.by, email: ap.email }, 'a sub paper — in ' + who + '’s portal', { subSignId: s(r.id), subId: pick });
    return { ok: true, posted: true, subPortal: who, subSignId: s(r.id), pauseNote: '✍️ In ' + who + '’s portal to sign — not the customer’s' };
  }
  const ok = await gateSet(key, 'approved', { by: ap.by, email: ap.email }, 'its approval');
  return ok ? { ok: true, posted: true } : { ok: false, error: 'Could not save it just now — try again.' };
}
/* patch SUBSIGN: the shared rule (subsign-core.js) and the paper a portal_publish card is about */
function SGC(){ return require('../../subsign-core.js'); }
function SSG(){ return require('./_lib/subsign.js'); }
function subStrong(rec){ try { return SGC().strong(rec); } catch (e) { return false; } }
async function payKeep(item){   /* the certified payroll papers on a card that go nowhere */
  const m = (item && item.meta) || {}, ks = (Array.isArray(m.gateKeys) && m.gateKeys.length ? m.gateKeys : [m.gateKey]).map(s).filter(function(k){ return k.slice(0, 2) === 'd:'; }); if (!ks.length) return [];
  const data = await withSubs(await crmData(true));
  return ks.filter(function(k){ const d = arr(data.projectDocs).find(function(x){ return x && s(x.id) === k.slice(2); }), rec = d || { name: s(item.title) }, p = d && findProject(data, pidOf(d) || s(item.jobId || item.pid));
    try { return !!SGC().classify(rec, p || {}, data).keep; } catch (e) { return false; } });
}
async function subPaperPlan(item, data){
  const m = (item && item.meta) || {};
  if (s(m.type) !== 'd' || !s(m.refId)) return { sub: false };
  data = data || await crmData(true);
  const doc = arr(data.projectDocs).find(function(d){ return d && s(d.id) === s(m.refId); });
  if (!doc) return { sub: false };
  const p = findProject(data, pidOf(doc) || s(item.jobId || item.pid));
  if (!p) return { sub: false };
  if (!arr(data.subs).length) { try { const ex = await kvRead(['subs', 'vendors']); data = Object.assign({}, data, { subs: ex.subs, vendors: ex.vendors }); } catch (e) {} }
  const c = SGC().classify(doc, p, data);
  c.cands = c.cands.filter(function(x){ return !!x.id; });
  return c.sub ? { sub: true, c: c, doc: doc, p: p, data: data } : { sub: false };
}
/* another approved e-mail that carries the same thing (an invoice e-mail, a "please sign" e-mail) approves it too */
async function gateFromMail(item, me){
  try {
    const m = item.meta || {}, k = s(item.kind);
    if (/^sign_/.test(k) && m.refId) await gateSet((/contract|estimate/.test(k + ' ' + s(m.kind)) ? 'e:' : 'd:') + s(m.refId), 'approved', me, 'the signature e-mail');
  } catch (e) {}
}
/* the 15-minute run (approval-escalate.js) and the CRM ("gate-scan" for one job): every job's new things → Approvals */
async function gateScan(opts){
  opts = opts || {};
  const data = await crmData(true);
  const G = await gateGet(data, true);
  if (!G.ok) return { ok: false, error: 'The portal gate could not be read.' };
  let queued = 0, jobs = 0;
  for (const p of arr(data.projects)) {
    if (!p || p.id == null || !findProject(data, p.id)) continue;
    if (opts.pid && s(p.id) !== s(opts.pid)) continue;
    if (historyJob(p)) continue;
    const pending = [];
    gateCandidates(data, p).forEach(function(c){ gateAllows(G, p, c.key, c.rec, pending, c.info); });
    if (pending.length) { jobs++; queued += await gateQueue(data, p, pending); }
  }
  let closed = null; try { closed = await gateClose(data); } catch (e) { closed = { closed: 0, error: String(e && e.message || e).slice(0, 120) }; }   /* patch PAYROLLWALL: before the merge, so they are never listed again */
  let merged = null; try { merged = await gateMerge(G); } catch (e) { merged = { ok: false, error: String(e && e.message || e).slice(0, 120) }; }   /* patch DOCBATCH */
  return { ok: true, queued: queued, jobs: jobs, closed: closed && closed.closed || 0, merged: merged && merged.merged || 0 };
}
/* patch DOCBATCH: tidy — the per-file "Put in the customer portal" cards still open from the same job and the same hour → ONE card listing
   the files (the earliest card carries them); the others are archived (kept, never deleted) with mergedInto. Nothing is approved, nothing
   goes in the portal, nothing is sent: every file still waits for a person on the one card. A sub's paper keeps its own card. */
async function gateMerge(G){
  const at = new Date().toISOString();
  const r = await kvListUpdate(AQ_KEY, function(l){
    const byG = {};
    l.forEach(function(x){ const m = x && x.meta || {};
      if (!x || x.kind !== 'portal_publish' || x.status !== 'waiting' || x.archived || !m.gateKey || m.subPaper || s(m.gateKey).slice(0, 2) !== 'd:') return;
      const g = s(x.jobId || x.pid) + '|' + s(x.createdAt).slice(0, 13); (byG[g] = byG[g] || []).push(x); });
    let n = 0;
    Object.keys(byG).forEach(function(g){
      const xs = byG[g].sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? -1 : 1; }); if (xs.length < 2) return;
      const head = xs[0], rowsOf = function(x){ const m = x.meta || {}; return Array.isArray(m.rows) && m.rows.length ? m.rows : [{ key: s(m.gateKey), title: clip(((G && G.map[s(m.gateKey)]) || {}).title || s(x.title).replace(/^📄 Put in the customer portal — Document: /, ''), 120), refId: s(m.refId) }]; };
      let rows = []; xs.forEach(function(x){ rows = rows.concat(rowsOf(x)); });
      rows = rows.filter(function(r, i, a){ return r.key && a.findIndex(function(z){ return z.key === r.key; }) === i; });
      head.meta = Object.assign({}, head.meta, { gateKey: rows[0].key, gateKeys: rows.map(function(r){ return r.key; }), rows: rows, batch: true, gateSkip: strs(head.meta && head.meta.gateSkip).concat(offerSkip({}, rows, null)).filter(function(k, i, a){ return a.indexOf(k) === i; }) });
      head.title = '📄 Put in the customer portal — ' + rows.length + ' documents on ' + clip(s(head.jobName) || 'the job', 60);
      head.subject = 'Show in the customer’s portal: ' + rows.length + ' documents';
      head.log = arr(head.log).concat([{ at: at, by: 'GrayCo', what: 'One card for ' + rows.length + ' files posted together (was ' + xs.length + ' cards) — nothing approved' }]).slice(-30); head.updatedAt = at;
      xs.slice(1).forEach(function(x){ x.status = 'recorded'; x.archived = true; x.archivedAt = at; x.mergedInto = s(head.id); x.note = 'Merged into one card with the other files of this upload (nothing approved, nothing sent)'; x.updatedAt = at; });
      n += xs.length - 1;
    });
    return n ? { list: l, check: function(){ return true; }, result: n } : null;
  });
  const n = r && r.ok && typeof r.result === 'number' ? r.result : 0;
  if (n) {   /* the gate rows point at the one card (the CRM's ⏳ link) */
    const cur = await kvListRead(AQ_KEY), to = {};
    arr(cur && cur.list).forEach(function(x){ if (x && x.kind === 'portal_publish' && x.status === 'waiting' && Array.isArray((x.meta || {}).gateKeys)) x.meta.gateKeys.forEach(function(k){ to[s(k)] = s(x.id); }); });
    await kvListUpdate(GATE_KEY, function(l){ let c = 0; l.forEach(function(y){ if (y && to[s(y.id)] && y.aq !== to[s(y.id)]) { y.aq = to[s(y.id)]; c++; } }); return c ? { list: l, check: function(){ return true; } } : null; });
    GATE_AT = 0;
  }
  return { ok: true, merged: n };
}
function gateCandidates(data, p){
  const pid = s(p.id), out = [];
  const ests = arr(data.estimates).filter(function(e){ return proposalShown(e, pid, p); });
  const shownEst = {}; ests.forEach(function(e){ shownEst[s(e.id)] = 1; out.push({ key: gateKeyOf('e', e), rec: e, info: { type: 'e', title: s(e.name) || 'Proposal', refId: s(e.id) } }); });
  const ins = insJobOf(data, p);
  arr(data.projectDocs).filter(function(d){ return ins ? insDocShown(d, pid, shownEst) : docShown(d, pid, shownEst); }).forEach(function(d){ if (d.estimateId && shownEst[s(d.estimateId)]) return;   /* an estimate's own PDF follows the estimate's approval */
    out.push({ key: gateKeyOf('d', d), rec: d, info: { type: 'd', title: s(d.name) || 'Document', refId: s(d.id) } }); });
  if (gdocInfo(p.gdocUrl)) out.push({ key: gateKeyOf('g', null, p), rec: p, info: { type: 'g', title: 'Proposal (Google Doc)', refId: '' } });
  arr(p.portalLinks).forEach(function(l){ if (l && l.hidden !== true && httpsUrl(l.url)) out.push({ key: gateKeyOf('l', l), rec: l, info: { type: 'l', title: s(l.title) || 'Link', refId: s(l.id) } }); });
  return out;
}
/* patch CLAIMWAY: "Estimates customers can already see": papers of ours that nobody sent, approved or signed and that stay in a portal because the customer may have
   used them (the October list, papers filed before the rule). The office says Keep or Hide per paper; nothing is hidden by itself, no card, no message. */
function seenOpen(p, d){ if (insEstOpen(p, d)) return true; const t = paperWords(d); return OFFER_PAPER.test(t) && !paperDone(d, t) && !/\blien|waiver/i.test(t) && (!OFFER_NOT.test(t) || /estimate|proposal|quot(e|ation)|\binvoice|change.?order|contract letter/i.test(t)); }
async function gateSeen(){
  let data = await crmData(true); const G = await gateGet(data, true); if (!G.ok) return { ok: false, error: 'The list could not be read. Try again.' }; const jobs = [];
  arr(data.projects).forEach(function(p){
    if (!p || p.id == null || !findProject(data, p.id)) return; const d2 = claimPapersIn(data, p);
    const rows = gateCandidates(d2, p).filter(function(c){ return c.key.slice(0, 2) === 'd:'; }).filter(function(c){ const e = G.map[c.key]; return !(e && e.st === 'approved') && seenOpen(p, c.rec) && gateAllows(G, p, c.key, c.rec, null, null); })
      .map(function(c){ return { key: c.key, title: clip(c.info.title, 120), at: s(c.rec.uploadedAt || c.rec.savedAt || c.rec.uploaded).slice(0, 10), ref: s(c.rec.ref) }; });
    if (rows.length) jobs.push({ pid: s(p.id), job: clip(p.name, 90), rows: rows });
  });
  return { ok: true, jobs: jobs, n: jobs.reduce(function(n, j){ return n + j.rows.length; }, 0) };
}
/* Keep = a person's yes, Hide = a person's no; both are the gate's own words, so every other rule reads them already */
async function gateSeenSet(pid, keys, hide, who){
  const now = new Date().toISOString(), data = await crmData(true), p = findProject(data, pid); if (!p) return { ok: false, error: 'That job is not in the CRM.' };
  const by = {}; gateCandidates(claimPapersIn(data, p), p).forEach(function(c){ by[c.key] = c; }); keys = keys.filter(function(k){ return by[k] && seenOpen(p, by[k].rec); }); if (!keys.length) return { ok: false, error: 'That paper is not on the list any more.' };
  const r = await kvListUpdate(GATE_KEY, function(l){
    keys.forEach(function(k){ let e = l.find(function(x){ return x && x.id === k; }); if (!e) { e = { id: k, pid: s(p.id), type: 'd', title: clip(by[k].info.title, 120), refId: by[k].info.refId, at: now }; l.push(e); } e.st = hide ? 'rejected' : 'approved'; e.by = who; e.decidedAt = now; e.via = 'office-list'; });
    return { list: l, check: function(l2){ return keys.every(function(k){ return l2.some(function(x){ return x && x.id === k && x.decidedAt === now; }); }); } };
  });
  GATE_AT = 0; return r && r.ok ? { ok: true, n: keys.length } : { ok: false, error: 'That did not save. Try again.' };
}
/* what is waiting on the gate (the CRM shows "⏳ Waiting for approval — not in portal") */
async function gateState(pid){
  const G = await gateGet(null, true);
  if (!G.ok) return { ok: false, error: 'The portal gate could not be read.' };
  const items = Object.keys(G.map).map(function(k){ return G.map[k]; }).filter(function(x){ return !pid || s(x.pid) === s(pid); })
    .map(function(x){ return { key: x.id, pid: x.pid, type: x.type, title: x.title, refId: x.refId, st: x.st, at: x.at, by: x.by || '', decidedAt: x.decidedAt || '', aq: x.aq || '' }; });   /* patch PORTALED: aq — its ✅ Approvals item, so the portal editor can approve it in place */
  return { ok: true, since: G.since, items: items };
}

/* patch PORTALDOCS (owner 12/2): "if the documents are already signed then leave them in portal and this will be a new one, if they arent
   signed then replace them with the new ones" — the rule and the matching key live in /docver-core.js (the CRM page uses the same file).
   docVerOf: one job's papers the portal shows (after the gate) → the resolution (replaced / kept-signed / v2 (new)); the signed state
   includes the job's signed portal signatures (gc_sign_requests). verDocs: the same for portal-sign.js (a sign request on a replaced
   paper can no longer be signed). */
function DV(){ return require('../../docver-core.js'); }
/* patch PORTALFIX3: the document list's sections, clean titles, the job line, signed / needs-signature, 1-2-3 (portalsec-core.js) */
function PSEC(){ return require('../../portalsec-core.js'); }
function QAR(){ return require('../../qarchive-core.js'); }   /* patch QARCHIVE: a file moved to the quarterly archive ZIP (removed from storage) is not offered */
function qarToday(){ try { return require('./_lib/qarchive.js').centralDay(Date.now()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function secHides(d){ try { return PSEC().unsorted(d) || PSEC().isIndex(d.name) || PSEC().isIndex(d.zipPath) || PSEC().isSchedule(d); } catch (e) { return false; } }   /* + a schedule PDF: the customer sees 📅 Your job schedule instead */
async function signReqsList(data){
  let l = data && data.gc_sign_requests;
  if (l === undefined) { try { l = (await kvRead(['gc_sign_requests'])).gc_sign_requests; } catch (e) { l = []; } }
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
  return arr(l);
}
async function docVerOf(data, docs){
  /* patch DOCEDIT2: an estimate / invoice / change order / pay app is never taken off by a hand-edited copy of its PDF */
  try { const bad = {}; const all = arr(data && data.projectDocs); all.forEach(function(d){ if (MPP().blockedEdit(d, all)) bad[s(d.id)] = 1; });
    if (Object.keys(bad).length) docs = arr(docs).filter(function(d){ return !bad[s(d && d.id)]; }).map(function(d){ return d && bad[s(d.replacedBy)] ? Object.assign({}, d, { replacedBy: '', replacedAt: '' }) : d; }); } catch (e) {}
  try { return DV().resolve(docs, { reqs: await signReqsList(data) }); } catch (e) { return { byId: {}, chains: {}, of: function(){ return null; } }; }
}
async function verDocs(data, p){
  const pid = s(p.id), G = await gateGet(data);
  const rawEsts = arr(data.estimates).filter(function(e){ return proposalShown(e, pid, p); });
  const rawEst = {}; rawEsts.forEach(function(e){ rawEst[s(e.id)] = 1; });
  const ins = insJobOf(data, p);
  const docs = arr(data.projectDocs).filter(function(d){ return ins ? insDocShown(d, pid, rawEst) : docShown(d, pid, rawEst); })
    .filter(function(d){ return !s(d.estimateId) && gateAllows(G, p, gateKeyOf('d', d), d, null, null); });
  return docVerOf(data, docs);
}
async function buildView(data, p, opts){
  opts = opts || {};
  try { data = await require('./_lib/invhold.js').forCustomer(data, { keep: opts.keepInv }); } catch (e) { console.error('[invhold]', e && e.message); data = require('./_lib/invhold.js').safe(data); }   /* patch ACCTANS (owner 12/24): an invoice waiting for its approval is not the customer's yet */
  const pid = s(p.id);
  try { data = claimPapersIn(data, p); } catch (e) { console.error('[claim papers]', e && e.message); }   /* patch CLAIMWAY */
  let schedNow = data.schedule;   /* patch SCHEDPICK: the plan steps are checked against the real schedule */
  if (!Array.isArray(schedNow)) { try { schedNow = arr((await kvRead(['schedule'])).schedule); } catch (e) { schedNow = []; } }
  const G = await gateGet(data), gatePend = [];   /* patch PORTALGATE */
  const users = arr(data.users), customers = arr(data.customers);
  const invoices = listOf(data, ['invs', 'invoices']).filter(function(r){ return invOfProject(r, p) && isCustomerInvoice(r); });   /* invoices: not gated (owner, 10/24) */
  const cos = listOf(data, ['cos', 'changeOrders']).filter(function(r){ return pidOf(r) === pid && coShown(r); });
  const paperSel = PDL().PD.paperSel(p);   /* patch PORTALDEF add-on: the job's 📄 Paperwork "In portal" switches — a paper switched off is never sent (no link is made for it) */
  const rawEsts = arr(data.estimates).filter(function(e){ return estOnJob(e, p, paperSel); });
  const rawEst = {}; rawEsts.forEach(function(e){ rawEst[s(e.id)] = 1; });
  const ests = rawEsts.filter(function(e){ return gateAllows(G, p, gateKeyOf('e', e), e, gatePend, { type: 'e', title: s(e.name) || 'Proposal', refId: s(e.id) }); });   /* patch PORTALGATE */
  const shownEst = {}; ests.forEach(function(e){ shownEst[s(e.id)] = 1; });
  const ins = insJobOf(data, p);   /* patch INSP; patch BB2: a job with a claim (gc_claims) is an insurance job */
  const estPick = {}; rawEsts.forEach(function(e){ const c = chooseEstPdf(e, estPdfsOf(data, e, pid)); if (c) estPick[s(e.id)] = s(c.id); });   /* patch CUSTPORTAL */
  let vLeadIds = []; try { vLeadIds = VP().leadIdsOf(data, p); } catch (e) { vLeadIds = []; }   /* patch VISITPORTAL */
  const pdocs0 = arr(data.projectDocs).filter(function(d){ return !(s(d.paperId) && paperSel.off[s(d.paperId)]); }).filter(function(d){ return ins ? insDocShown(d, pid, rawEst) : docShown(d, pid, rawEst) || (vLeadIds.length && VP().leadReport(d, vLeadIds)); })   /* patch VISITPORTAL: + the first visit's reports filed on the lead */
    .filter(function(d){ const ek = s(d.estimateId); return !(ek && rawEst[ek] && estPick[ek] && d.source !== 'portal-signature' && d.sentPdf !== true && /\.pdf$/i.test(s(d.ref)) && s(d.id) !== estPick[ek]); })   /* never both: only the chosen estimate PDF */
    .filter(function(d){ const ek = s(d.estimateId); if (ek && rawEst[ek]) return shownEst[ek] ? s(d.source) === 'portal-signature' || notDraftPdf(rawEst[ek], d) : gateAllows(G, p, gateKeyOf('d', d), d, null, null);   /* an estimate's own PDF follows the estimate's approval */
      return gateAllows(G, p, gateKeyOf('d', d), d, gatePend, { type: 'd', title: s(d.name) || 'Document', refId: s(d.id) }); });
  const dver = await docVerOf(data, pdocs0);   /* patch PORTALDOCS: a newer posted version replaces an unsigned one; a signed one stays beside it */
  let sreqs = []; try { sreqs = arr(await signReqsList(data)).filter(function(q){ return s(q.pid) === pid; }); } catch (e) { sreqs = []; }   /* patch PORTALFIX3 */
  let exHide = {}; try { exHide = PSEC().execHidden(pdocs0, { reqs: sreqs, slot: function(d){ const sl = DV().slotOf(d); return sl ? sl.key : ''; } }); } catch (e) { exHide = {}; }   /* the signed-together version only */
  const qToday = qarToday();   /* patch QARCHIVE */
  const pdocs = pdocs0.filter(function(d){ return !DV().hidden(dver, d.id) && !exHide[s(d.id)] && !QAR().portalHidden(d, qToday); });
  const openPunch = require('../../stagesync-core.js').punchOpen(data.punch, pid);   /* patch STAGESYNC: the shared rule (a ticked item is done) */
  const lead = arr(data.leads).find(function(l){ return s(l.fromProjectId) === pid || pidOf(l) === pid; }) || null;

  const clientName = s(p.client || p.customer || p.clientName);
  const cust = require('./_lib/custrec.js').sure(customers, Object.assign({}, p, { client: clientName })) || {};
  const pmName = s(p.pm || p.projectManager);
  const pmUser = users.find(function(u){ return pmName && low(u.name) === low(pmName); }) || {};

  /* files: every crm-files reference shown gets ONE short-lived signed link */
  const postSeen = {};   /* patch AUTAI: approved posts kept by the server (gc_portal_auto_posts) join the job's own */
  const posts = arr(p.portalPosts).concat(arr(data.gc_portal_auto_posts).filter(function(x){ return s(x.pid) === pid; }), require('./_lib/appnews.js').posts(data.gc_app_news))   /* patch APPNEWS */
    .filter(function(x){ const k = s(x.id); if (k && postSeen[k]) return false; if (k) postSeen[k] = 1; return true; })
    .filter(function(x){ return x.hidden !== true && (s(x.text) || arr(x.files).length); })
    .filter(function(x){ return x.cqNow === true || !CQ().heldNow(x.at || x.createdAt); })   /* patch CUSTQUIET: a post made 7 PM–7 AM shows from 7 AM */
    .sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }).slice(0, 40);
  const refs = [];
  posts.forEach(function(x){ arr(x.files).forEach(function(f){ refs.push(f.ref); }); });
  pdocs.forEach(function(d){ refs.push(d.ref); });
  ests.forEach(function(e){ const c = chooseEstPdf(e, estPdfsOf(data, e, pid)); if (c) refs.push(c.ref); });   /* patch CUSTPORTAL: the chosen estimate PDF (an uploaded one is an internal job file) */
  invoices.concat(cos).forEach(function(r){ arr(r.files).concat(arr(r._files)).forEach(function(f){ refs.push(f.ref); }); });
  const signed = await signRefs(refs);

  const docs = [];
  const seenUrl = {};
  function addDoc(d, rec){ const key = d.url || d.title; if (seenUrl[key]) return; seenUrl[key] = 1; try { secTag(d, rec); } catch (e) {} docs.push(d); }
  /* patch PORTALFIX3: section · clean title (the file's own name kept for the download) · the job line · ONE sign badge */
  const catList = arr(data.gc_doc_categories), jobLine = (function(){ try { return PSEC().subtitle(p); } catch (e) { return ''; } })();
  function secTag(d, rec){
    const P = PSEC(); rec = rec || {};
    d.section = P.sectionOf(Object.assign({ title: d.title }, rec, d.kind === 'proposal' || d.kind === 'gdoc' ? { docKind: rec.docKind || 'proposal' } : {}, d.secKind ? { docKind: d.secKind } : {}), catList);
    if (rec.name) { d.file = clip(rec.name, 140); }
    d.sub = jobLine;
    const pend = rec.ref ? sreqs.find(function(q){ return q.status === 'pending' && s(q.docRef) === s(rec.ref); }) : null;
    const rk = P.signRank(rec.name ? rec : { name: d.title });
    if (pend) d.sign = { state: 'needs' };
    else if (rk > 0 || d.status === 'Signed' || (rec.signed === true && rec.bsSigned === 'signed')) {   /* patch DOCSUPER: + a paper the ZIP import read as signed */
      const by = P.signedWho(rec.name ? rec : { name: d.title });
      d.sign = { state: 'signed', at: ymd(rec.signedAt || rec.countersignedAt || rec.uploadedAt || rec.uploaded || d.date), by: by };
    } else if (rec.bsSign === true && rec.bsSigned !== 'signed') d.sign = { state: 'needs', later: true };   /* patch DOCSUPER: a paper the customer signs (ZIP import) — no signing request yet: their PM sends it */
    delete d.secKind;
    if (opts.recOf && rec.id) opts.recOf.set(d, { id: s(rec.id), ps: s(rec.portalSection), link: !rec.ref && !rec.name });   /* the CRM's list only */
  }
  ests.forEach(function(e){
    const g = gdocInfo(e.gdocUrl);
    /* patch ESTPDF: the copy the customer was SENT (the newest version) — not the first file that happens to carry the estimate's id */
    const epds = arr(data.projectDocs).filter(function(d){ return s(d.estimateId) === s(e.id) && pidOf(d) === pid && d.deleted !== true && !notPaper(d) && (refPath(d.ref) || httpsUrl(d.url)); });
    const pdf = chooseEstPdf(e, epds.filter(function(d){ return d.source !== 'portal-signature'; })) || epds.filter(function(d){ return s(d.source) === 'portal-signature' || notDraftPdf(e, d); })[0];   /* patch CUSTPORTAL: the one chosen PDF */
    const total = num(e.totalCharge || e.quoteTotal || e.total || e.contract);
    addDoc({ kind: 'proposal', estId: clip(e.id, 90), title: clip(e.name || 'Your proposal', 90), date: ymd(e.sentDate || e.date || e.updatedAt),   /* patch ESTPDF2: estId — the portal shows this estimate once (its card) */
      total: total > 0 ? money(total) : null,
      status: /sign|approv|accept|won|contract/.test(low(e.status)) ? 'Signed' : 'Sent',
      url: (pdf && (signed[pdf.ref] || httpsUrl(pdf.url))) || (g ? g.url : ''), preview: (pdf && (signed[pdf.ref] || httpsUrl(pdf.url))) ? '' : (g ? g.preview : '') });   /* patch GDOCS: the PDF first — a private Google Doc does not open for the customer */
  });
  const pg = gdocInfo(p.gdocUrl);
  const pgOk = !!pg && gateAllows(G, p, gateKeyOf('g', null, p), p, gatePend, { type: 'g', title: 'Proposal (Google Doc)', refId: '' });   /* patch PORTALGATE */
  if (pgOk) addDoc({ kind: 'gdoc', title: 'Your proposal (Google Doc)', date: '', url: pg.url, preview: pg.preview });
  arr(p.portalLinks).forEach(function(l){
    if (l.hidden === true) return;
    const g = gdocInfo(l.url), u = httpsUrl(l.url);
    if (!u) return;
    if (!gateAllows(G, p, gateKeyOf('l', l), l, gatePend, { type: 'l', title: s(l.title) || 'Link', refId: s(l.id) })) return;   /* patch PORTALGATE */
    addDoc({ kind: g ? 'gdoc' : 'link', title: clip(l.title || (g ? 'Google Doc' : 'Document'), 90), date: ymd(l.at), url: u, preview: g ? g.preview : '', note: clip(l.note, 200) || undefined },   /* patch PORTALFIX3: a note ("pick a shingle color by Dec 15") */
      { title: s(l.title), portalSection: s(l.portalSection), docKind: s(l.docKind) || (g ? '' : '') });
  });
  function fileType(ty){ ty = low(ty); return /pdf/.test(ty) ? 'pdf' : (/word|\.docx?\b|msword|rtf/.test(ty) ? 'word' : (/image|jpe?g|png|heic|webp/.test(ty) ? 'image' : 'file')); }
  pdocs.forEach(function(d){
    const u = signed[d.ref] || (d.ref ? '' : httpsUrl(d.url));
    if (!u) return;
    if (d.internal === true || d.portalNever === true) return;   /* patch ESTPDF: never an internal paper */
    addDoc({ kind: 'file', note: clip(d.portalNote, 200) || undefined, title: clip(DV().portalTitle(PSEC().cleanTitle(d.portalTitleText || d.name || 'Document') + (d.supersededBy ? ' (superseded)' : ''), dver.of(d.id)), 90),   /* patch PORTALFIX3: the clean title (display only) */   /* patch PORTALDOCS: "— v2 (new)" / "— Signed <date>" */ date: ymd(d.uploadedAt || d.uploaded || d.savedAt), superseded: d.supersededBy ? true : undefined,   /* patch ESTPDF: an older sent version stays, marked */
      type: fileType(d.type + ' ' + d.name), url: u, paper: s(d.paperId) ? clip(d.paperId, 20) : undefined }, d);   /* patch PORTALDEF add-on: a 📄 Paperwork paper */
  });
  /* the papers behind approved change orders and customer invoices (when a PDF is attached) */
  cos.forEach(function(c){ arr(c.files).forEach(function(f, i){ const u = signed[f.ref]; if (u) addDoc({ kind: 'file', secKind: 'change_order', title: clip('Change order — ' + (c.desc || c.title || '') , 90), date: ymd(c.date || c.savedAt), type: fileType(f.type + ' ' + f.name), url: u }, { name: s(f.name), ref: s(f.ref), docKind: 'change_order' }); }); });
  invoices.forEach(function(r){ arr(r.files).concat(arr(r._files)).forEach(function(f){ const u = signed[f.ref]; if (u && r.needsReview !== true) addDoc({ kind: 'file', secKind: 'invoice', title: clip((invFinal(r) ? 'Final invoice ' : 'Invoice ') + s(r.invNum || r.num || ''), 90), date: ymd(r.date || r.sentDate || r.savedAt), type: fileType(f.type + ' ' + f.name), url: u }, { name: s(f.name), ref: s(f.ref), docKind: 'invoice' }); }); });

  if (gatePend.length && opts.noGateQueue !== true) { try { await gateQueue(data, p, gatePend); } catch (e) {} }   /* patch PORTALGATE: new things → ✅ Approvals */
  /* money */
  const contract = money(num(p.contractAmount) || num(p.contract) || num(p.contractAmt));
  const invOut = invoices.map(function(r){
    const amount = invAmount(r);
    const bal = invBalance(r);
    return { id: clip(r.id, 80), number: invNumber(r), date: ymd(r.date || r.sentDate || r.created || r.savedAt),
      due: ymd(r.dueDate || r.due), amount: amount, balance: bal, status: invCustStatus(r, bal),
      isFinal: invFinal(r), title: clip(r.drawType || r.desc || '', 90),
      woId: s(r.woId) ? clip(r.woId, 20) : Array.isArray(r.woIds) && r.woIds.length ? clip(r.woIds.map(s).join(', '), 80) : undefined /* patch ACCTBOARD */, woTitle: s(r.woId) || (Array.isArray(r.woIds) && r.woIds.length) ? clip((s(r.woUnit) ? s(r.woUnit) + ' — ' : '') + s(r.woTitle), 120) : undefined };   /* the PDF: action 'invoice' with this id */   /* patch ACCTJOB: the work order it is for */
  }).sort(function(a, b){ return a.date < b.date ? -1 : 1; });
  let payments = [];
  const jobPays = jobPaysOf(data, p);
  /* patch MONEYFLOW: every payment once — the ones on the invoices and the ones kept on the job (/onesource-core.js jobReceipts, the same
     rule as the CRM); two equal payments on one day are two payments */
  const receipts = OS1().inv.jobReceipts(invoices.filter(function(r){ return !(invAmount(r) < 0); }), jobPays);
  payments = receipts.map(function(x){ return { date: x.date, amount: x.amount, method: methodOf(x.row || x.inv || {}) }; });
  const paid = money(payments.reduce(function(t, x){ return t + x.amount; }, 0));
  const due = Math.max(0, money(invOut.reduce(function(t, x){ return t + (x.status === 'Not due yet' ? 0 : x.balance); }, 0)));   /* patch MONEYFLOW: a credit (below 0) comes off what is due */
  const paySched = paySchedView(p, invoices, cos);   /* patch PAYTERMS */

  const stage = stageOf(p, { invoices: invoices, openPunch: openPunch, proposals: ests.length + (pgOk ? 1 : 0), leadStage: lead && (lead.stage || lead.status) });
  const ccId = ccIdOf(p);
  const view = {
    ok: true,
    office: { phone: OFFICE_PHONE },
    customer: { name: clip(clientName || cust.name, 80), firstName: GN().greet(data, p, { fallback: '' }),
      address: clip(p.address || p.jobAddress || cust.address, 160),
      phone: clip(p.clientPhone || p.customerPhone || p.phone || cust.phone, 40),
      email: clip(p.clientEmail || p.customerEmail || p.email || cust.email, 120) },
    job: { name: clip(p.name, 90), address: clip(JOBLOC.siteOf(p), 160), place: clip(JOBLOC.placeOf(p), 120) /* patch JOBLOC: the header's location line */, po: clip(p.autoPO || p.po, 20), stage: stage, stageName: STAGES[stage], stages: STAGES, steps: custSteps(p, schedNow, users), estDone: custTimeline(p, schedNow, users).estDone, color: SYN().jobColor(p.id) },   /* patch SCHEDSYNC: + estimated completion, the job's color */   /* patch PORTALSCHED: + the posted schedule rows */
    pm: { name: clip(pmName, 60), phone: clip(pmUser.phone || pmUser.cell || pmUser.mobile || '', 40), email: clip(pmUser.email || '', 120) },
    money: { contract: contract, changeOrders: cos.map(function(c){ return { counted: coIn(p, invoices, cos)(c), title: clip(c.desc || c.description || c.title || c.name || 'Change order', 120), amount: money(num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total))), date: ymd(c.date || c.approvedDate || c.savedAt) }; }),
      invoices: invOut, payments: payments, paid: paid, due: due,
      finalInvoice: invOut.filter(function(x){ return x.isFinal; }).slice(-1)[0] || null, schedule: paySched || undefined,   /* patch PAYTERMS: the payment schedule — what is due next */
      billing: (function(){ try { if (!p.billing && !arr(p.payApps).length) return undefined; const BC = require('../../billmethods-core.js'); return BC.portalView(BC.summary(p, invoices.filter(function(r){ return r.needsReview !== true; }), { cos: cos.filter(coIn(p, invoices, cos)) })) || undefined; } catch (e) { return undefined; } })() },   /* patch BILLMETHODS: how this job is billed — the customer's own bills, paid, balance, retainage held (the CRM's Financial Summary numbers; never costs, rates or fees) */
    posts: posts.map(function(x){ return { id: clip(x.id, 40), at: s(x.at).slice(0, 25), by: firstName(x.by), text: clip(x.text, 2000),
      photos: arr(x.files).map(function(f){ return signed[f.ref] || ''; }).filter(Boolean).slice(0, 12),
      weekly: x.src === 'weekly_update' || /^pp_aq_appr_weekly_/.test(s(x.id)) ? true : undefined }; }),   /* patch PORTALDEF: 📰 the weekly update is its own row in 🌐 Portal defaults */
    docs: docs.slice(0, 60),
    estimates: await estPortalCards(data, p, ests, signed),   /* patch ESTPDF: the Estimate card — the same estimate the PDF was made from */
    companyCam: { url: '', linked: !!ccId },          /* patch U2: the portal never links to CompanyCam */
    company: require('./_lib/cobrand.js').info(p, data.gc_companies),   /* patch COTRAIN: a Mitigation / Environmental job's portal carries that company (null = Construction) */
    warranty: warrantyOf(insClaim(data, pid) ? Object.assign({}, p, { isInsurance: true }) : p, stage),   /* patch BB2: claim jobs = insurance / restoration, 5 years */
    showReview: stage >= 7,
    review: stage >= 7 && jaAllows(data, p, 'reviewRequest') ? (JA.otherCo(p) ? (JA.reviewLinkFor(p, jaAdmin(data), REVIEW_URL) ? { google: JA.reviewLinkFor(p, jaAdmin(data), REVIEW_URL), facebook: '' } : null) : { google: REVIEW_URL, facebook: FACEBOOK_URL }) : null   /* patch COTRAIN: never Construction's review pages on a Mitigation / Environmental job */
  };
  try {   /* patch INSPECT2: the job's inspections — date, type, a plain result (never a note, the inspector, a phone or who meets); the job's switch hides them */
    const IN2 = require('./_lib/inspect2.js'); let ist = data[IN2.KEY];
    if (ist === undefined) { try { ist = (await kvRead([IN2.KEY]))[IN2.KEY]; } catch (e) { ist = null; } }
    view.inspections = IN2.custView(ist, p, new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }));
  } catch (e) { view.inspections = null; }
  try {   /* patch PERMIT (owner 12/4): the job's permits saved with a number or a cost — type, number, office, status, cost, who pays, the card; never a note */
    const JP = require('./_lib/jobpermits.js'), IN2k = require('./_lib/inspect2.js').KEY; let pst = data[IN2k];
    if (pst === undefined) { try { pst = (await kvRead([IN2k]))[IN2k]; } catch (e) { pst = null; } }
    const prefs = JP.refsOf(p), psg = prefs.length ? await signRefs(prefs) : {};
    view.permits = JP.custView(p, pst, psg, new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }));
  } catch (e) { view.permits = null; }
  try { const vv = VP().visitView(data, p, schedNow, users); if (vv) view.visit = vv; } catch (e) {}
  try {   /* patch ACCTJOB: an account (a running list of small jobs) — its work orders, each with its own status and invoice; customer-safe fields only */
    const AJ = require('./_lib/acctjob.js');
    if (AJ.isAcct(p)) { const byId = {}; invOut.forEach(function(x){ byId[s(x.id)] = x; }); view.workOrders = AJ.custView(p, listOf(data, ['invs', 'invoices']).filter(function(i){ return !!byId[s(i && i.id)]; }), byId);   /* patch PORTALQA: a work order's state from the invoices the customer sees (a draft never makes it "Invoiced") */ view.job.account = true; }
  } catch (e) {}   /* patch VISITPORTAL: 🏠 Your first visit — the date, who came (first name + role), what we found */
  try { require('./_lib/portaled.js').attach(view, p); } catch (e) {}   /* patch PORTALED: the portal editor's summary, checklist, scopes, milestones (PORTALPOL: no carrier rewrite — the customer's own insurance company is shown) */
  const insMarked = CH().insuranceType(p, data);   /* patch PORTALKIND: only a job MARKED insurance gets insurance content (_lib/claimhelp.js insuranceType) */
  view.insJob = insMarked;   /* the page's "Insurance claims" contact line */
  view.job.insurance = insMarked ? portalInsDetails(data, p) : null;   /* patch PORTALPOL: "Your insurance" in the project details (carrier, claim number, adjuster — when stored); PORTALKIND: never on a cash / non-insurance job */
  if (ins) {   /* patch INSP: the insurance-claim view */
    insTagDocs(view.docs, pdocs, signed);
    view.insurance = insuranceView(data, p, { stage: stage, cos: cos, invoices: invoices, docs: view.docs, receipts: receipts });   /* the same payments as the money page: also the ones booked on an invoice */
    return chAttach(scrub(view, portalInsWords(data, p)), data, p, view.insurance.now);   /* patch CLAIMHELP; PORTALPOL: the customer's own carrier is shown */
  }
  /* patch GCPORTAL: the company client is greeted by its name; a GC job gets the GC variant — commercial sub stages, no homeowner
     offers (GrayCo Care, My home, referral, review ask, the residential warranty), GrayCo's own COI / W-9 (shared with GCs) */
  if (clientIsCompany(data, p)) { view.customer.company = true; }   /* patch GREETCO: firstName stays the greeting word ("Head Start team" / the contact) */
  const style = portalStyle(data, p);
  view.variant = style.gc ? 'gc' : 'home';
  if (style.gc) {
    const g = gcStageOf(stage, p, view.job.steps);
    view.job.stages = GC_STAGES; view.job.stage = g; view.job.stageName = GC_STAGES[g];
    view.showReview = false; view.review = null; view.warranty = null;
    await companyDocsInto(view);   /* patch PORTALKIND2: the block moved into companyDocsInto (also for a commercial customer on the homeowner style) */
  }
  if (!style.gc) { try { if (commercialKind(data, p)) await companyDocsInto(view); } catch (e) {} }   /* patch PORTALKIND2: the welcome promises a GC / commercial customer our COI and W-9 */
  try { await require('./_lib/gcdocs.js').portalInto(view, p); } catch (e) {}   /* patch GCDOCS: this job's own W-9 / COI / approved schedule of values (only this job's portal) */
  /* patch PORTALPOL (owner 11/19: "we can show the name of their insurance company; we also get claim number etc."): the customer's own
     carrier is no longer replaced; a TPA / program / adjusting company still reads "your insurance company" */
  if (style.gc) { delete view.job.insurance; return scrub(view, carrierWords(p).concat(claimWords(data, pid, false), portalInsWords(data, p))); }   /* patch PORTALKIND: no "🛡 Your insurance claim" for a GC (the GC is not the insured) */   /* PORTALPOL: a GC (we are the sub) is not the insured — its page stays as it was, no carrier */
  try {   /* patch PORTALFIX3: 1, 2, 3 … in display order (section, date posted, title) — an estimate shown as its own card first keeps no
     number in the list; the sections shown (never an empty one); the same list as the CRM's "Portal documents" (staff action portal-docs) */
    const P = PSEC(), estIds = {}, estT = {}; arr(view.estimates).forEach(function(x){ if (x.id) estIds[s(x.id)] = 1; if (x.title) estT[s(x.title)] = 1; });
    const inList = view.docs.filter(function(d){ return d.section && !(d.kind === 'proposal' && arr(view.estimates).length && ((d.estId && estIds[s(d.estId)]) || estT[s(d.title)])); });
    const rest = view.docs.filter(function(d){ return inList.indexOf(d) < 0; });
    view.docs = rest.concat(P.number(inList, catList));
    view.docSections = P.groups(inList, catList).map(function(g){ return { k: g.k, label: g.label, icon: g.icon, n: g.items.length }; });
  } catch (e) {}
  return chAttach(scrub(view, portalInsWords(data, p)), data, p, null);   /* patch CLAIMHELP */
}

/* ── patch CLAIMHELP: "🛡 Your insurance claim" (netlify/functions/_lib/claimhelp.js) ─────────────────────────
   Only on an insurance / restoration / mitigation job whose feature "Insurance claim help steps" is on (job.features;
   ON by default for those jobs). The portal reads ONLY the published version (gc_kv gc_claim_help). Owner rule (INSREVIEW 12/13, replaces
   the old "never"): the homeowner ALWAYS sees their own insurance company's name here; a TPA / program / adjusting company never. */
function CH(){ return require('./_lib/claimhelp.js'); }
function chWords(data, p){
  const c = insClaim(data, p.id) || {};
  /* patch PORTALPOL: the customer's own carrier is shown (the claim box names it); only a TPA / program / adjusting company is replaced */
  return portalInsWords(data, p);
}
function chView(content, data, p, inspNow){ return CH().view(content, p, data, { inspNow: typeof inspNow === 'number' ? inspNow : undefined, words: chWords(data, p) }); }
function chAttach(view, data, p, inspNow){
  try {
    if (!CH().eligible(p, data)) return view;
    view.claimHelp = chView(CH().publishedOf(data[CH().KEY]), data, p, inspNow);
  } catch (e) { try { console.log('[portal] claim help skipped: ' + clip(e && e.message || e, 120)); } catch (x) {} }
  return view;
}
async function chStoreRead(){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + CH().KEY, { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json(); let v = rows && rows[0] && rows[0].value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return v && typeof v === 'object' ? v : {};
}
async function chStoreWrite(v){
  const at = new Date().toISOString();
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: CH().KEY, value: v, updated_at: at }) });
  if (!r.ok) throw new Error('gc_kv write ' + r.status);
  kvCache = null;   /* the next portal view reads the new published version */
}
/* the CRM: ⚙ Admin → 🛡 Insurance claim help (admins edit; the office and everyone else on staff can view), and the job's
   "Claim step ▾" preview / "Tell the customer" (a portal post on ✅ Approvals — never sent by itself, never a text) */
async function claimHelpAction(body, who){
  const L = CH(), op = s(body.op) || 'get', admin = require('./_lib/staff-role.js').isAdmin(who);
  const by = s(who.name) || low(who.email), now = new Date().toISOString();
  if (op === 'get') { const st = await chStoreRead(); return { status: 200, out: Object.assign({ ok: true, canEdit: admin, defaults: L.defaults() }, L.forEditor(st)) }; }
  if (op === 'preview') {
    const st = await chStoreRead();
    const content = body.content && typeof body.content === 'object' ? body.content : (s(body.which) === 'draft' ? L.forEditor(st).draft : L.publishedOf(st));
    let data = {}; try { data = await crmData(true); } catch (e) {}
    const pid = s(body.projectId), cloud = pid ? findProject(data, pid) : null;
    const j = body.job && typeof body.job === 'object' ? body.job : {};
    const pick = {}; ['type', 'jobType', 'isInsurance', 'insuranceTaggedBy', 'claimNo', 'insuranceCompany', 'companyId', 'claimNumber', 'dateOfLoss', 'adjusterName', 'adjusterPhone', 'portalShowAdjuster', 'features', 'claimHelp', 'insCarrier', 'carrier', 'name'].forEach(function(k){ if (j[k] !== undefined) pick[k] = j[k]; });
    const p = Object.assign({ id: pid || 'preview', type: 'Insurance Claim' }, cloud || {}, pick);
    let inspNow = null;
    try { if (!s((p.claimHelp || {}).step) && (isInsJob(p) || (p.isInsurance !== false && !!insClaim(data, p.id)))) { const v0 = await buildView(data, Object.assign({}, p, { claimHelp: {} })); inspNow = v0 && v0.insurance ? v0.insurance.now : null; } } catch (e) {}
    return { status: 200, out: { ok: true, eligible: L.eligible(p, data), view: chView(content, data, p, inspNow) } };
  }
  if (op === 'notify') {   /* "Tell the customer" — a portal post that waits on ✅ Approvals (CUSTQUIET holds it 7 PM – 7 AM) */
    const pid = s(body.projectId);
    if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
    const st = await chStoreRead(), data = await crmData(true), p = findProject(data, pid);
    if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet — try again in a minute.' } };
    if (!L.eligible(p, data)) return { status: 400, out: { ok: false, error: 'This job is not marked insurance (or its claim help is off) — the customer does not see the claim steps.' } };   /* patch PORTALKIND */
    const text = L.noticeText(L.publishedOf(st), p, s(body.step) || s((p.claimHelp || {}).step), body.note != null ? body.note : (p.claimHelp || {}).note);
    if (!text) return { status: 400, out: { ok: false, error: 'Pick the claim step first.' } };
    const clean = L.scrubWords({ t: text }, chWords(data, p)).t;
    return autaiQueue({ kind: 'portal_post', projectId: pid, text: clean, by: by, source: 'claimhelp' }, who);
  }
  if (!admin) return { status: 403, out: { ok: false, viewOnly: true, error: 'Only an admin (Owner 1 or Owner 2) can change the insurance claim help. The office can view it.' } };
  const cur = await chStoreRead();
  if (body.base != null && s(body.base) !== s(cur.savedAt)) return { status: 409, out: Object.assign({ ok: false, conflict: true, error: 'Someone else changed it a moment ago — it was reloaded. Make your change again.' }, L.forEditor(cur)) };
  const next = Object.assign({}, cur);
  if (op === 'save' || op === 'publish') {
    if (body.draft && typeof body.draft === 'object') { next.draft = L.clean(body.draft); next.savedAt = now; next.savedBy = by; }
    if (!next.draft || !arr(next.draft.steps).length) next.draft = L.forEditor(cur).draft;
    if (!arr(next.draft.steps).length) return { status: 400, out: { ok: false, error: 'Keep at least one step.' } };
    if (op === 'publish') { next.published = L.clean(next.draft); next.publishedAt = now; next.publishedBy = by; if (!next.savedAt) { next.savedAt = now; next.savedBy = by; } }
  } else if (op === 'reset') {
    next.draft = L.defaults(); next.savedAt = now; next.savedBy = by; next.resetAt = now;
  } else return { status: 400, out: { ok: false, error: 'Bad request' } };
  await chStoreWrite(next);
  return { status: 200, out: Object.assign({ ok: true, canEdit: true, defaults: L.defaults() }, L.forEditor(next)) };
}

/* ── patch ESTPDF: the customer's Estimate card (owner 11/01: "How does the estimate show in the portal?") ──
   One card per estimate the portal shows (the gate decides that, as for the proposal row): its name, date, total and a
   short scope (the trade sections with their SELL amounts — what the PDF shows), "📄 View PDF" (the exact PDF that was
   sent: the estimate's sentPdf, else its newest sent version), "✅ Accept & sign" (the portal's own e-sign paper for it,
   portal-sign.js), "💬 Ask a question" (portal messages) and its status: Sent → Viewed → Accepted / Declined.
   Never costs, margins, notes, sub / vendor names or carrier names. */
/* patch CUSTPORTAL (owner 11/02: "I always want the PDF in the CRM, but I want to choose template or PDF"): the ONE estimate PDF the
   customer sees — the PDF that was sent, else the estimate's choice (e.customerSees: 'pdf' = its own PDF, uploaded or made, as it
   is — the default; 'template' = the GrayCo template proposal, ESTIN's DPROP_ file). Never both. */
/* patch ESTKEEP: a staff file that carries an estimate's id (the material list, a sub's paper) is never that estimate's proposal */
function notPaper(d){ return d.internal === true || d.materialList === true || !!s(d.scopeDoc) || !!s(d.subId) || d.subOnly === true; }
function estPdfsOf(data, e, pid){ return arr(data.projectDocs).filter(function(d){ return s(d.estimateId) === s(e.id) && pidOf(d) === pid && d.deleted !== true && !notPaper(d) && d.source !== 'portal-signature' && refPath(d.ref) && /\.pdf$/i.test(s(d.ref)); }); }
function notDraftPdf(e, d){ return d.sentPdf === true || d.portalShare === true || !!(e.sentPdf && s(e.sentPdf.ref) && s(e.sentPdf.ref) === s(d.ref)) || !DRAFT_WORD.test(paperWords(d)); }
function chooseEstPdf(e, epds){
  epds = epds.filter(function(d){ return notDraftPdf(e, d); });   /* patch OFFERDRAFT: never a file called a draft */
  const cur = e.sentPdf && s(e.sentPdf.ref) ? s(e.sentPdf.ref) : '';
  const hit = cur && epds.find(function(d){ return s(d.ref) === cur; }); if (hit) return hit;
  const sent = epds.filter(function(d){ return d.sentPdf === true && !d.supersededBy; }).sort(function(a, b){ return (+b.version || 0) - (+a.version || 0); })[0]; if (sent) return sent;
  const own = epds.find(function(d){ return s(e.sourceRef) && s(d.ref) === s(e.sourceRef) && d.source !== 'estin'; }) || epds.find(function(d){ return /^(estin-source|estimate-upload)$/.test(s(d.source)); });
  const tpl = epds.find(function(d){ return s(d.source) === 'estin'; });
  /* no choice made (an estimate from before): a template proposal the customer already got stays what they see */
  const cs = s(e.customerSees) || (tpl && tpl.portalShare === true && tpl.estinWaiting !== true ? 'template' : 'pdf');
  if (cs === 'template') return tpl || own || epds[0] || null;
  return own || (tpl && s(tpl.ref) === s(e.sourceRef) ? tpl : null) || tpl || epds[0] || null;
}
async function estPortalCards(data, p, ests, signed){
  const pid = s(p.id);
  let reqs = [], views = [];
  try { const r = await kvListRead('gc_sign_requests'); reqs = r ? r.list : []; } catch (e) {}
  try { const v = await kvListRead('gc_est_views'); views = v ? v.list : []; } catch (e) {}
  const out = [], need = [];
  arr(ests).forEach(function(e){
    let pdf = chooseEstPdf(e, estPdfsOf(data, e, pid));   /* patch CUSTPORTAL: the one chosen PDF */
    /* patch ESTSIGNED: once it is signed the card opens the SIGNED copy, never the unsigned one */
    const sg = arr(reqs).filter(function(r){ return r && s(r.kind) === 'estimate' && s(r.refId) === s(e.id) && s(r.pid) === pid && r.status === 'signed' && r.signed && refPath(r.signed.docRef); }).pop();
    const sref = sg ? s(sg.signed.docRef) : s((arr(data.projectDocs).filter(function(d){ return pidOf(d) === pid && d.deleted !== true && d.docArchived !== true && s(d.signedEstId) === s(e.id) && refPath(d.ref); }).pop() || {}).ref);
    if (sref) pdf = Object.assign({}, pdf || {}, { ref: sref, ownRef: s(pdf && pdf.ref) });
    if (pdf && !signed[pdf.ref]) need.push(pdf.ref);
    out.push({ e: e, pdf: pdf });
  });
  if (need.length) { try { Object.assign(signed, await signRefs(need)); } catch (e) {} }
  const strip = function(v){ return s(v); };   /* patch PORTALPOL: a carrier's name is no longer taken out of the estimate card */
  return out.map(function(x){
    const e = x.e, groups = {}, order = [];
    arr(e.lines).forEach(function(l){
      if (!l || l.hidden === true) return;
      const c = clip(strip(l.cat || l.category || 'Work'), 60) || 'Work';
      if (!groups[c]) { groups[c] = 0; order.push(c); }
      const q = num(l.qty) || 1;
      groups[c] += l.charge != null ? num(l.charge) : (l.sell != null ? num(l.sell) : 0);
    });
    let scope = order.slice(0, 14).map(function(c){ return { label: c, amount: groups[c] > 0 ? money(groups[c]) : null }; });
    if (!scope.length) { const st = strip(e.scopeNotes || e.description || (e.scope && e.scope.text)); if (st) scope = [{ label: clip(st, 300), amount: null }]; }
    const req = arr(reqs).filter(function(r){ return r && s(r.kind) === 'estimate' && s(r.refId) === s(e.id) && s(r.pid) === pid && r.status !== 'void'; }).sort(function(a, b){ return s(b.updatedAt || b.createdAt).localeCompare(s(a.updatedAt || a.createdAt)); })[0] || null;
    const seen = arr(views).filter(function(v){ return v && s(v.estId) === s(e.id); }).map(function(v){ return s(v.at); }).sort()[0] || '';
    const set = estSettled(e.status);   /* patch ESTSIGN */
    const status = (req && req.status === 'signed') || set === 'Accepted' ? 'Accepted' : (req && req.status === 'declined') || set === 'Declined' ? 'Declined' : seen ? 'Viewed' : 'Sent';
    /* patch CUSTPORTAL: when what the customer gets is the estimate's OWN uploaded PDF, the card shows no numbers read off it (no
       re-made total / sections — the PDF says them, tax included, exactly as it was made) */
    const ownPdf = !!x.pdf && (/^(estin-source|estimate-upload)$/.test(s(x.pdf.source)) || (s(e.sourceRef) && s(x.pdf.ownRef || x.pdf.ref) === s(e.sourceRef)));
    if (ownPdf) scope = [];
    const hold = !!(req && req.status === 'pending' && estStop(data, p, req) === 'changed');   /* patch ESTSIGN: "We're updating this estimate" in place of Accept & sign; the price she was sent, never the one not sent yet */
    if (hold) scope = arr(req.lines).slice(0, 14).map(function(l){ return { label: clip(strip(l.l), 60), amount: num(l.r) > 0 ? money(num(l.r)) : null }; });
    const total = ownPdf ? 0 : hold ? num(req.amount) : num(e.totalCharge || e.quoteTotal || e.total);
    return { id: clip(e.id, 90), hold: hold || undefined, title: clip(strip(e.name) || 'Your estimate', 90), num: clip(e.num, 20), date: ymd(e.sentDate || (e.sentPdf && e.sentPdf.sentAt) || e.date || e.updatedAt),
      total: total > 0 ? money(total) : null, scope: scope, pdf: x.pdf ? (signed[x.pdf.ref] || '') : '', version: x.pdf ? (+x.pdf.version || (e.sentPdf && +e.sentPdf.version) || 1) : null,
      status: status, viewedAt: seen ? ymd(seen) : '', signId: req && req.status === 'pending' ? clip(req.id, 120) : '', signedAt: req && req.status === 'signed' && req.signed ? ymd(req.signed.at) : '' };
  });
}
async function estViewed(p, estId){
  estId = s(estId); if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(estId)) return false;
  const now = new Date(Date.now()).toISOString();
  const r = await kvListUpdate('gc_est_views', function(l){
    if (l.some(function(v){ return v && s(v.estId) === estId && s(v.at).slice(0, 10) === now.slice(0, 10); })) return null;
    const v = { id: 'ev_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), estId: estId, pid: s(p.id), at: now };
    return { list: l.concat([v]).slice(-2000), check: function(l2){ return l2.some(function(y){ return y && y.id === v.id; }); } };
  });
  return !!(r && r.ok);
}

/* ── INSURANCE JOBS (patch INSP) ────────────────────────────────────────────────
   "insurance jobs are also going to be in the portal … claim numbers, PDF estimates, etc. When a job is
    marked as insurance, some different things will show for them than for a regular or commercial job."
   A job MARKED insurance (isInsurance true, or type "Insurance Claim") gets view.insurance: the claim box,
   the claim timeline (instead of the 9 job steps), its papers grouped by kind, and the money the insurance
   way. Regular and commercial jobs get exactly what they got before (no view.insurance at all).
   Owner rules kept here:
   • the carrier's name: owner decision 12/13 (INSREVIEW) — the homeowner ALWAYS sees their own insurance company's name (no switch;
     the old "hidden unless the PM turns it on" / "never" rules are gone). A TPA / program / adjusting company still reads
     "your insurance company";
   • the adjuster's name and phone — owner 11/01: shown by default when entered; project.portalShowAdjuster false hides them;
   • internal papers (GrayCo-vs-carrier compare, margins / O&P / costs, sub scopes, anything marked internal)
     are NEVER shown, even if someone ticked them;
   • never GrayCo's costs, margins, O&P or the compare — only the customer's own numbers.
   Data: the job's own fields (claimNumber, deductible, rcv, acv, recoverableDep … as the CRM writes them),
   plus the claim record of patch BB (gc_kv "gc_claims") when that ships — read, never required. */
const INS_STEPS = ['Inspection', 'Claim filed', 'Adjuster meeting', 'Estimate approved by insurance', 'Supplements',
                   'Work scheduled', 'In progress', 'Complete', 'Depreciation released', 'Closed'];
const BB_PHASE_STEP = { 'new loss': 0, 'inspection': 0, 'estimate written': 1, 'submitted to carrier': 2, 'approved': 3, 'supplement': 4,
                        'work': 6, 'final invoice': 7, 'depreciation released': 8, 'closed': 9 };
const INS_GROUPS = [   /* [key, title the customer sees, what it matches (name / category / kind)] — first match wins */
  ['carrier', 'Your insurance company’s estimate', /\b(insurance|carrier|adjuster'?s?|xactimate|claim|insurer)\b.{0,30}\b(estimate|scope|report|summary|approval|letter)|statement of loss|loss (report|summary)|carrier (letter|approval)|\bcarrier\b/i],
  ['supplement', 'Supplements', /supplement/i],
  ['auth', 'Signed work authorization / assignment', /work.?auth|authori[sz]ation|assignment|\baob\b|direction to pay|contract/i],
  ['coc', 'Certificate of completion', /certificate of (substantial )?completion|completion (certificate|cert)|\bcoc\b|satisfaction|completion/i],
  ['invoice', 'Final invoice', /final invoice|\bfinal\b.{0,20}\binvoice/i],
  ['mortgage', 'Mortgage company endorsement', /mortgage|endorse/i],
  ['mitigation', 'Mitigation reports & moisture readings', /mitigation|moisture|drying|dry.?log|readings|psychrometric|dry.?out/i],
  ['photos', 'Damage photos', /damage photo|photo report|photos?\b/i],
  ['grayco', 'GrayCo’s estimate / scope', /estimate|scope|proposal|quote/i]
];
const INS_GROUP_ORDER = ['carrier', 'grayco', 'supplement', 'auth', 'coc', 'invoice', 'mortgage', 'mitigation', 'photos'];   /* how the customer sees them */
const INS_GROUP_TITLE = {}; INS_GROUPS.forEach(function(g){ INS_GROUP_TITLE[g[0]] = g[1]; });
const BB_KIND_GROUP = { workauth: 'auth', aob: 'auth', dtp: 'auth', photos: 'photos', moisture: 'mitigation', dryreport: 'mitigation',
                        coc: 'coc', invoice: 'invoice', letter: 'carrier', check: 'mortgage', estimate: 'grayco', supplement: 'supplement' };
/* never to a customer: the compare, money internals, subs' papers, anything marked internal */
const INS_INTERNAL = /compar|\bvs\.?\b|versus|\bdiff\b|margin|profit|\bo\s*&\s*p\b|o-and-p|overhead|\bcosts?\b|budget|\bsub(contract(or)?)?\b|subcontract|sub.?scope|sub.?bid|commission|payroll|vendor|supplier|takeoff|purchase order|job sheet|internal|\bw-?9\b|\bcoi\b|certificate of insurance/i;
const COMMON_CARRIERS = /\b(state\s*farm|allstate|usaa|liberty\s*mutual|nationwide|travelers|progressive|american\s*family|erie\s*insurance|chubb|the\s*hartford|auto[\s-]*owners|safeco|geico|homesite|metlife|amica|tennessee\s*farmers|farmers\s*insurance|farm\s*bureau|shelter\s*insurance|cincinnati\s*insurance|universal\s*property|citizens\s*property|kemper|hippo\s*insurance|foremost|assurant|american\s*strategic|asi\s*insurance|stillwater)\b/gi;

function isInsJob(p){
  if (!p) return false;
  if (p.isInsurance === false) return false;   /* ruled out by hand — final, as in the CRM */
  if (p.isInsurance === true) return s(p.insuranceTaggedBy) !== 'auto' || CH().insuranceType(p, null);   /* patch PORTALKIND: the CRM's automatic word-guess tag alone is not "marked insurance" */
  return /insurance\s*claim/i.test(s(p.type) + ' ' + s(p.jobType));
}
function insClaim(data, pid){ return arr(data && data.gc_claims).find(function(c){ return c && c.deleted !== true && s(c.projectId) === s(pid); }) || null; }
function insWords(data, p){
  /* patch BIDSITE3 G (owner 11/20: the customer's own carrier name is allowed everywhere the customer sees their own claim): e-mails,
     statements and papers keep the customer's OWN carrier; another carrier's name (the common list), a TPA / program and the adjusting
     companies still read "your insurance company" */
  return portalInsWords(data, p).concat([require('./_lib/owncarrier.js').exceptOwn(COMMON_CARRIERS, ownCarriers(data, p))]);
}
/* the rule before 11/20 (every carrier name replaced) — kept for reference, NOT USED (INSREVIEW 12/13: own carrier always shown) */
function insWordsHideAll(data, p){
  const c = insClaim(data, p.id) || {}, out = [];
  const showCarrier = false;   /* owner 11/01 (CLAIMWORDS): never — whatever the job's / ⚡ Automations' switch says */
  if (!showCarrier) { carrierWords(p).forEach(function(w){ out.push(w); }); if (s(c.carrier).length >= 3) out.push(s(c.carrier)); out.push(COMMON_CARRIERS); }
  claimWords(data, p.id).forEach(function(w){ if (w !== s(c.carrier) || !showCarrier) out.push(w); });   /* patch BB2: TPA / adjusting company always; the carrier unless shown */
  [p.adjusterCompany, p.adjustingCompany, p.tpa, c.adjuster && c.adjuster.company, c.deskAdjuster && c.deskAdjuster.company, /^none/i.test(s(c.program)) ? '' : c.program]
    .forEach(function(v){ v = s(v); if (v.length >= 3) out.push(v); });
  return out;
}
/* ── patch PORTALPOL (owner 11/19) — the customer's OWN insurance company and claim are shown in the portal.
   ownCarriers: the job's carrier fields + its claims' carriers. portalInsWords: what the portal still replaces with "your insurance
   company" — the TPA / program and the adjusting companies only, never a word that is the customer's own carrier.
   insWords (above) is unchanged: e-mails and papers outside the portal keep it until the owner decides. */
function ownCarriers(data, p){
  const out = carrierWords(p);
  arr(data && data.gc_claims).forEach(function(c){ if (c && c.deleted !== true && s(c.projectId) === s(p && p.id) && s(c.carrier).length >= 3) out.push(s(c.carrier)); });
  return out;
}
function portalInsWords(data, p){
  const own = ownCarriers(data, p).map(low), c = insClaim(data, p.id) || {}, out = [];
  claimWords(data, p.id, true).concat([p.adjusterCompany, p.adjustingCompany, p.tpa, c.adjuster && c.adjuster.company, c.deskAdjuster && c.deskAdjuster.company, /^none/i.test(s(c.program)) ? '' : c.program])
    .forEach(function(v){ v = s(v); if (v.length >= 3 && own.indexOf(low(v)) < 0 && out.indexOf(v) < 0) out.push(v); });
  return out;
}
/* patch CLAIMJOB: the last guard: what the customer sees as the adjuster is a name and a phone number, or nothing (a remark, a sentence or an e-mail in the box stays with us) */
function custAdj(v){ return clip(require('./_lib/insrule.js').personName(v), 60); }
function custPhone(v){ return clip(require('./_lib/insrule.js').phoneOnly(v), 40); }
/* the project details' "Your insurance": carrier, claim number, adjuster (name / phone; the job's switch hides the adjuster) — null when none stored */
function portalInsDetails(data, p){
  const c = insClaim(data, p.id) || {};
  const adj = (c.adjuster && typeof c.adjuster === 'object') ? c.adjuster : {}, pa = (p.adjuster && typeof p.adjuster === 'object') ? p.adjuster : {};
  const carrier = clip(s(c.carrier) || ownCarriers(data, p)[0] || '', 60), claimNumber = clip(c.claimNumber || p.claimNumber || p.claimNo, 40);
  const an = custAdj(adj.name || p.adjusterName || (typeof p.adjuster === 'string' ? p.adjuster : pa.name)), ap = custPhone(adj.phone || p.adjusterPhone || pa.phone);
  const adjuster = p.portalShowAdjuster !== false && (an || ap) ? { name: an, phone: ap } : null;
  if (!carrier && !claimNumber && !adjuster) return null;
  return { carrier: carrier, claimNumber: claimNumber, adjuster: adjuster };
}
function insInternal(d){
  if (!d) return true;
  if (d.internal === true || d.portalNever === true) return true;
  return INS_INTERNAL.test([d.cat, d.name, d.kind, d.insKind, d.title].filter(function(v){ return typeof v === 'string'; }).join(' | '));
}
function insGroupOf(d){
  const k = low(d.portalGroup || d.insKind);
  if (INS_GROUP_TITLE[k]) return k;
  if (BB_KIND_GROUP[low(d.kind)]) return BB_KIND_GROUP[low(d.kind)];
  const t = [d.cat, d.name, d.kind, d.title].filter(function(v){ return typeof v === 'string'; }).join(' | ');
  if (/grayco.{0,40}(estimate|scope)|(estimate|scope).{0,40}grayco/i.test(t) && !/supplement/i.test(t)) return 'grayco';   /* GrayCo writes Xactimate estimates too */
  for (const g of INS_GROUPS) if (g[2].test(t)) return g[0];
  return '';
}
/* insurance job: the claim papers show by themselves (each can be turned off); internal ones never */
function insDocShown(d, pid, shownEst){
  if (!d || pidOf(d) !== pid || reviewHides(d) || d.deleted === true) return false;   /* patch PORTALFIX */
  if (custNeverDoc(d)) return false;   /* patch DOCSUPER */
  if (D3().isDesign(d)) return false;   /* patch PORTAL3D */
  if (MPP().blockedEdit(d)) return false;   /* patch DOCEDIT2 */
  if (secHides(d)) return false;   /* patch PORTALFIX3 */
  if (insInternal(d)) return false;
  if (estinDocHidden(d)) return false;   /* patch ESTIN */
  if (d.portalShare === true) return true;
  if (d.portalShare === false) return false;
  if (/companycam/i.test(s(d.cat) + s(d.source))) return false;
  if (insGroupOf(d) || VP().visitReport(d)) return true;   /* patch VISITPORTAL */
  return docShown(d, pid, shownEst);
}
/* patch INSDRAFT (owner 12/24: "all estimates from adjuster and final ones from us show in the insurance customer portal"): on an insurance job
   an estimate, scope, proposal or supplement somebody only put in the job's files is not the customer's yet, whatever its name says. It waits
   for the PM on ✅ Approvals like any other paper (gateAllows) until it is approved there or switched on. Never held: a signed one, the PDF
   exactly as it was sent, one that belongs to an estimate the customer already has, and one the system itself stored as the adjuster's. */
/* patch CLAIMJOB: the job carries a "no" that nobody said (it was made by itself) and its lead is a claim */
function leadIns(data, p){ const R = require('./_lib/insrule.js'); return !!p && p.isInsurance === false && !s(p.insuranceTaggedBy) && R.ofJob(p, R.leadOf(p, arr(data && data.leads))); }
const INS_KNOWN = new WeakSet();   /* jobs that are insurance only by their claim (gc_claims) */
function insJobOf(data, p){ const y = isInsJob(p) || leadIns(data, p) /* patch CLAIMJOB */ || (p.isInsurance !== false && !!insClaim(data, s(p.id))); if (y) INS_KNOWN.add(p); return y; }
const INS_EST_PAPER = /estimate|scope|proposal|quote|supplement|xactimate/i;
/* patch OFFERDRAFT (owner 12/24: "no drafts should show to customers anywhere"): the same on every job for what a customer takes for an offer or a bill */
const OFFER_PAPER = /estimate|proposal|quot(e|ation)|contract|change.?order|\binvoice|receipt/i, OFFER_NOT = /work.?auth|authorization|completion|warrant|\blien|waiver|inspection|sign.?off|closeout|letter|endorsement/i;
const OFFER_FROM = '2026-12-24';   /* the day of the rule */
/* called a draft. "rough", "preliminary" and "projected" are building words too ("Rough-in plumbing invoice"): they count only right next to the paper's own word */
const DRAFT_SURE = /\b(draft|working copy|not final|(not|un)[ -]?(signed|approved|sent))\b/i, DW = '(?:rough|preliminary|projected)', DP = '(?:estimate|proposal|quote|quotation|invoice|contract|change ?order|scope|supplement|budget|pricing|prices?|numbers?)', DEND = '(?=\\s*(?:$|[|,;()]|\\.\\w{2,5}\\b|-(?!\\s*ins?\\b)|' + DP + '\\b|' + DW + '\\b))';
const DRAFT_NEXT = new RegExp('\\b' + DW + '[ -]+(?:' + DW + '|' + DP + ')\\b|\\b(?:' + DP + '|v?\\d+)[ -]+' + DW + '\\b' + DEND, 'i');
const DRAFT_WORD = { test: function(t){ return DRAFT_SURE.test(t) || DRAFT_NEXT.test(t); } };
function paperWords(d){ return [d.cat, d.name, d.kind, d.insKind, d.title].filter(function(v){ return typeof v === 'string'; }).join(' | ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '); }
function paperDone(d, t){   /* sent, signed or switched on by a person (approved is the gate's own answer) */
  if (d.portalShare === true || d.sentPdf === true || s(d.source) === 'estimate-sent' || VP().visitReport(d)) return true;
  if (low(d.portalGroup || d.insKind) === 'carrier' || low(d.side) === 'carrier' || BB_KIND_GROUP[low(d.kind)] === 'carrier') return true;   /* stored as the adjuster's when it came in: not ours */
  if (d.customerSigned === true || s(d.signedAt) || s(d.signedBy) || d.signedCopy === true || s(d.bsSigned) === 'signed') return true;   /* the customer signed it, or the CRM read it as signed */
  if (/\b(not|un|to be|needs? to be|waiting to be|for)[ -]?(signed|executed|signature)\b/i.test(t)) return false;
  if (/\bdraft\b/i.test(t)) return false;   /* "Contract signed DRAFT": only the real signature above counts */
  let r = 0; try { r = PSEC().signRank(d); } catch (e) {} return r > 0 || /\b(signed|executed)\b/i.test(t);
}
function offerOpen(p, d){
  if (!d) return false; if (insEstOpen(p, d)) return true;
  const t = paperWords(d); if (!OFFER_PAPER.test(t) || paperDone(d, t)) return false;
  if (s(d.uploadedAt || d.savedAt || d.uploaded).slice(0, 10) < OFFER_FROM && !DRAFT_WORD.test(t)) return false;   /* the customer may have used it already: only one that is called a draft goes; the rest is on the office's Keep / Hide list */
  if (/\blien|waiver/i.test(t)) return false;
  return !OFFER_NOT.test(t) || /estimate|proposal|quot(e|ation)|\binvoice|change.?order|contract letter/i.test(t);   /* "Invoice final inspection" is still an invoice; "Welcome letter with contract terms" is a letter */
}
/* a status that says yes: "sent", "approved", "signed" … — never "not signed", "unsigned", "needs-sign", "waiting for approval" */
function yesStatus(st, re){ st = low(st); if (re.test(st) && require('./_lib/portalpapers.js').saidYes(st)) return true;   /* "Signed, deposit pending" */ return re.test(st) && !/\b(not|un|needs?|to be|waiting|awaiting|pending|for)[ _-]?(yet |to )?(be )?(sent|sign|approv|accept|final|execut)|\bapproval\b|pending|declin|disapprov|reject|draft|void/.test(st); }
/* patch SIGNFIRST (owner 12/28): in the totals only when the customer signed it, or it is billed already (/signfirst-core.js); the list shows them all as before */
function coIn(p, invs, cos){ const R = require('../../signfirst-core.js'), o = { invs: arr(invs), job: p, cos: arr(cos) }; return function(c){ return R.coCounts(c, o); }; }
function coShown(r, extra){ return r.deleted !== true && yesStatus(r.status, extra || /approv|sign|accept/); }
/* patch CLAIMWAY (owner 12/24: "all estimates from adjuster and final ones from us show in the insurance customer portal"): the claim record says whose each estimate is.
   The adjuster's versions show with their date, the newest first, also one that was only put on the claim; of ours only the one marked final. Only their PDF files.
   Any other of ours on the claim waits, whatever its file is called. Nobody gets a message about it. A person's switch (portalShare false) or "no" in Approvals wins. */
function claimPapersIn(data, p){
  if (!insJobOf(data, p)) return data; const c = insClaim(data, s(p.id)); if (!c) return data;
  /* patch INSEND: a supplement only when a person switched it on, and only one that went out or was approved */
  const saidOn = function(x){ return x && x.deleted !== true && x.portalShare === true && /sent|submitted|approv|partial|paid|den(y|ied)/i.test(s(x.status) + (s(x.sentAt) ? ' sent' : '')) && !/pending|waiting|draft|review/i.test(s(x.status)); };
  const E = arr(c.estimates).filter(function(e){ return e && e.deleted !== true && /^sb:/.test(s(e.fileRef)); }).concat(arr(c.supplements).filter(function(x){ return saidOn(x) && /^sb:.*\.pdf$/i.test(s(x.ref)); }).map(function(x){ return { id: s(x.id), side: 'supp', fileRef: s(x.ref), importedAt: s(x.sentAt) || s(x.at) }; })), by = {}, have = {}; if (!E.length) return data;
  const when = function(e){ return s(e.importedAt || e.createdAt || e.at); };
  const theirs = E.filter(function(e){ return low(e.side) === 'carrier' && !/gr[ae]yco/i.test([e.fileName, (e.header || {}).company, (e.header || {}).estimateName].map(s).join(' ')); }).sort(function(a, b){ return when(a) < when(b) ? -1 : 1; });
  E.forEach(function(e){ const n = theirs.indexOf(e), sup = e.side === 'supp' || (n < 0 && low(e.side) === 'grayco' && /supplement/i.test(s(e.label)) && saidOn(e)), fin = !sup && n < 0 && low(e.side) === 'grayco' && !/supplement/i.test(s(e.label)) && s(c.finalEstId) === s(e.id) && !!s(c.finalEstAt);
    by[s(e.fileRef)] = { kind: n >= 0 ? 'carrier' : fin || sup ? 'final' : low(e.side) === 'grayco' ? 'ours' : '', e: e, name: n >= 0 ? 'Insurance company estimate' + (theirs.length > 1 ? ', version ' + (n + 1) : '') : sup ? 'Supplement to our estimate' : fin ? 'Our final estimate' : '' }; });
  const docs0 = arr(data.projectDocs).map(function(d){ const x = d && pidOf(d) === s(p.id) && by[s(d.ref)]; if (!x || !x.kind) return d; if (x.e.side === 'supp') return null;   /* its internal copy on the job stays internal */ have[s(d.ref)] = 1; return x.kind === 'ours' ? Object.assign({}, d, { claimSide: 'ours' }) : Object.assign({}, d, { claimSide: x.kind, portalGroup: x.kind === 'final' ? 'grayco' : 'carrier', name: x.name, title: x.name, uploadedAt: when(x.e) || d.uploadedAt }, x.e.portalShare === false ? { portalShare: false } : {}); });
  const docs = docs0.filter(Boolean), add = Object.keys(by).filter(function(r){ const x = by[r]; return (x.kind === 'carrier' || x.kind === 'final') && !have[r] && /\.pdf$/i.test(r); }).map(function(r){ const x = by[r], e = x.e; return { id: 'clmest_' + s(e.id), pid: s(p.id), projectId: s(p.id), name: x.name, title: x.name, cat: 'Insurance', type: 'application/pdf', ref: r, source: 'claim-estimate', portalGroup: x.kind === 'final' ? 'grayco' : 'carrier', claimSide: x.kind, portalShare: e.portalShare, uploadedAt: when(e), savedAt: when(e) }; });
  const mine = docs.concat(add).filter(function(d){ return d && /^(carrier|final)$/.test(s(d.claimSide)); }).sort(function(a, b){ return s(a.uploadedAt) < s(b.uploadedAt) ? 1 : -1; });
  return Object.assign({}, data, { projectDocs: mine.concat(docs.filter(function(d){ return mine.indexOf(d) < 0; })) });
}
function insEstOpen(p, d){
  if (!p || !d || !(isInsJob(p) || INS_KNOWN.has(p))) return false;
  if (d.claimSide === 'carrier' || d.claimSide === 'final') return false;
  if (d.claimSide === 'ours') return !(d.portalShare === true || d.sentPdf === true || s(d.source) === 'estimate-sent' || d.customerSigned === true || s(d.signedAt));   /* the claim says it is ours and not the final one */
  const g = insGroupOf(d), t = paperWords(d);
  if (!INS_EST_PAPER.test(t) && g !== 'grayco' && g !== 'supplement') return false;
  if (g === 'auth' || g === 'coc') return false;   /* the work authorization, the contract, the certificate */
  return !paperDone(d, t);
}
/* each paper in view.docs gets its group (the customer page shows them under these headings) */
function insTagDocs(docs, pdocs, signed){
  const byUrl = {};
  pdocs.forEach(function(d){ const u = signed[d.ref] || (d.ref ? '' : httpsUrl(d.url)); if (u) byUrl[u] = d; });
  docs.forEach(function(x){
    if (x.kind === 'proposal') { x.group = 'grayco'; return; }
    x.group = insGroupOf(byUrl[x.url] || { name: x.title }) || (x.kind === 'gdoc' ? 'grayco' : 'other');
  });
}
function insLossType(p, c){
  const t = s(c.causeOfLoss || p.lossType || p.typeOfLoss || p.causeOfLoss);   /* patch BB2: the claim first */
  if (t) return clip(t, 40);
  const h = low([p.type, p.jobType, p.name, p.scope].filter(function(v){ return typeof v === 'string'; }).join(' '));
  if (/water|flood|leak|pipe/.test(h)) return 'Water';
  if (/fire|smoke/.test(h)) return 'Fire / smoke';
  if (/hail|wind|storm|tornado/.test(h)) return 'Wind / hail';
  if (/tree/.test(h)) return 'Tree';
  if (/mold/.test(h)) return 'Mold';
  return '';
}
function insIsPay(x){
  if (x.fromInsurance === true || x.insurance === true) return true;
  const t = low([x.from, x.payer, x.source, x.kind, x.type, x.note, x.memo, x.method, x.desc].filter(function(v){ return typeof v === 'string'; }).join(' '));
  return /insur|carrier|mortgage|claim check|\bacv\b|deprec|supplement/.test(t);
}
function insCheckKind(x){
  const t = low([x.kind, x.type, x.note, x.memo, x.desc, x.label].filter(function(v){ return typeof v === 'string'; }).join(' '));
  if (/deprec|recover/.test(t)) return 'Depreciation';
  if (/supplement/.test(t)) return 'Supplement';
  if (/\bacv\b|first|initial/.test(t)) return 'First check (ACV)';
  return 'Insurance check';
}
function insToEndorse(x){
  if (x.endorsedAt || /deposit|cleared|received|endorsed|cashed/.test(low(x.status)) && !/to endorse|not endorsed/.test(low(x.status))) return false;
  return x.endorse === true || /endorse|held|pending|to sign|needs signature|mortgage|waiting/.test(low(x.status));
}
/* patch BB2: the claim's carrier estimate (patch BB versions): the latest approved one, else the latest carrier one */
function claimTotals(c){
  const l = arr(c && c.estimates).filter(function(e){ return e && e.deleted !== true && e.totals && !/grayco/i.test(s(e.side)); });
  const ok = l.filter(function(e){ return /approved/i.test(s(e.status)); });
  const e = (ok.length ? ok : l).slice(-1)[0];
  return e ? { rcv: num(e.totals.rcv), acv: num(e.totals.acv), recDep: num(e.totals.recDep) } : { rcv: 0, acv: 0, recDep: 0 };
}
function claimRecDep(c){ return claimTotals(c).recDep; }
function jobPaysOf(data, p){ return arr(p.drawPayments).concat(arr(p.payments)).concat(arr(data.projectPayments).filter(function(x){ return pidOf(x) === s(p.id) && x.deleted !== true; })); }
function insMoney(p, c, ctx){
  const today = require('./_lib/memday.js').day();
  const deductible = money(num(c.deductible) || num(p.deductible));   /* patch BB2: the claim first */
  /* what the customer pays on top of the deductible: upgrades / items the insurance does not cover.
     An approved change order counts unless it is a supplement (the insurance pays those). */
  const upgrades = [];
  ctx.cos.filter(coIn(p, ctx.invoices, ctx.cos)).forEach(function(co){
    const t = [co.desc, co.description, co.title, co.name, co.type, co.payer].filter(function(v){ return typeof v === 'string'; }).join(' ');
    if (co.supplement === true || /supplement|insurance pays|carrier/i.test(t) || /insur|carrier/i.test(s(co.payer))) return;
    const a = money(num(co.amt != null ? co.amt : (co.amount != null ? co.amount : co.total)));
    if (a > 0) upgrades.push({ title: clip(co.desc || co.description || co.title || co.name || 'Upgrade', 120), amount: a });
  });
  arr(p.nonCovered).concat(arr(p.upgrades)).forEach(function(x){
    if (x.deleted === true) return;
    const a = money(num(x.amt != null ? x.amt : x.amount)); if (a > 0) upgrades.push({ title: clip(x.title || x.desc || x.name || 'Upgrade', 120), amount: a });
  });
  const extras = num(p.ownerExtras) || num(c.ownerExtras);
  if (!upgrades.length && extras > 0) upgrades.push({ title: 'Upgrades / items your insurance does not cover', amount: money(extras) });
  const upgradesTotal = money(upgrades.reduce(function(t, x){ return t + x.amount; }, 0)), youOwe = money(deductible + upgradesTotal);

  /* every payment, split into the customer's own and the insurance checks. Three lists may hold the same money (the job's checks, the claim's
     payments, the receipts on the job and its invoices): one row there is one row here — the same id, else the same amount on the same day
     (a receipt: within 2 weeks, like jobReceipts). Two equal payments in ONE list are two payments.
     A receipt that does not say who paid (an invoice marked "Check") is not the customer's own: it waits in `unsure` */
  const yours = [], checks = [], had = [], unsure = [];
  function addList(list, days){
    const before = had.slice(), ids = {};
    list.forEach(function(e){
      const x = e.x, a = money(num(x.amt != null ? x.amt : x.amount)), id = s(x.id); if (!(a > 0) || x.deleted === true || /void/i.test(s(x.status)) || (id && ids[id])) return; if (id) ids[id] = 1;
      const date = ymd(x.date || x.at || x.receivedAt), gap = function(h){ return h.date === date ? 0 : h.date && date ? Math.abs(Date.parse(h.date) - Date.parse(date)) / 864e5 : 999; };
      const free = before.filter(function(h){ return !h.used && !(e.own && h.ins); });
      const same = free.find(function(h){ return id && h.id === id; }) || free.filter(function(h){ return h.amount === a && gap(h) <= days; }).sort(function(m, n){ return gap(m) - gap(n); })[0];
      if (same) { same.used = 1; return; }
      if (e.unsure) { unsure.push({ id: id, date: date, amount: a, inv: e.inv }); return; }
      had.push({ id: id, date: date, amount: a, ins: e.ins });
      if (e.ins) checks.push({ date: date, amount: a, kind: insCheckKind(x), endorse: insToEndorse(x) });
      else yours.push({ date: date, amount: a, method: methodOf(x) });
    });
  }
  addList(arr(p.insChecks).map(function(x){ return { x: x, ins: true }; }), 0);
  had.forEach(function(h){ h.used = 0; });
  addList(arr(c.payments).filter(function(x){ return /carrier|mortgage|insur|owner|home|customer/i.test(s(x.from)); }).map(function(x){ return { x: x, ins: /carrier|mortgage|insur/i.test(s(x.from)) || insIsPay(x) }; }), 0);
  had.forEach(function(h){ h.used = 0; });
  const PPAY = require('./_lib/portalpay.js'), told = had.slice();   /* told: what the job's check list and the claim say */
  addList(arr(ctx.receipts).map(function(r){
    const row = r.row || {}, iv = r.inv || {}, paidBy = r.row ? '' : s(iv.method || iv.payMethod);
    const ins = insIsPay(row) || insIsPay({ note: iv.payer }) || PPAY.billedToInsurance(iv), says = [row.from, row.payer, iv.payer].map(s).join(' ');
    /* the invoice is for their part: its type says so, or its words do and it is not more than their part ("ACV less $2,500 deductible" is an insurance payment) */
    const named = function(v){ return /deduct|upgrade|not covered/i.test(s(v.drawType)) || (num(v.amt != null ? v.amt : v.amount) <= youOwe + 0.004 &&
      /deduct|upgrade|not covered/i.test([v.desc, v.title].map(s).join(' ').replace(/\b(less|minus|after|without|excluding|net of)\b[^;]{0,40}?(deductible|upgrades?)/ig, ''))); };
    /* surely the customer's own: paid online, or on the deductible's / an upgrade's invoice → never taken for an insurance check of the same amount */
    const own = !ins && (/online/i.test(s(row.method)) || /owner|customer|client/i.test(says) || named(iv));
    const small = !r.inv && r.amount <= youOwe + 0.004;   /* kept on the job itself, not on an invoice, and not more than their part */
    return { x: Object.assign({}, row, { id: r.id, date: r.date, amount: r.amount, amt: r.amount }, paidBy ? { method: paidBy } : {}), ins: ins, own: own, unsure: !ins && !own && !small, inv: r.inv || null };
  }), 14);
  /* insurance money that was split over invoices, booked as one deposit or booked late: the sums say so. Only sums above the customer's part (a smaller one could be theirs) */
  const pool = told.filter(function(h){ return h.ins && !h.used; });
  const sumOf = function(target, l){ l = l.slice(0, 10); for (let k = 1; k < (1 << l.length); k++) { const got = l.filter(function(x, i){ return k & (1 << i); }); if (money(got.reduce(function(t, x){ return t + x.amount; }, 0)) === target) return got; } return null; };
  const free = function(l){ return l.filter(function(x){ return !x.used; }); };
  pool.forEach(function(h){ if (!(h.amount > youOwe + 0.004)) return; const got = sumOf(h.amount, free(unsure)); if (got) { h.used = 1; got.forEach(function(x){ x.used = 1; }); } });
  unsure.forEach(function(u){ if (u.used || !(u.amount > youOwe + 0.004)) return; const got = sumOf(u.amount, free(pool)); if (got) { u.used = 1; got.forEach(function(x){ x.used = 1; }); } });
  yours.sort(function(a, b){ return a.date < b.date ? -1 : 1; }); checks.sort(function(a, b){ return a.date < b.date ? -1 : 1; });
  const paidByYou = money(yours.reduce(function(t, x){ return t + x.amount; }, 0));
  /* what is still open and nobody can say who paid: never "paid", and not asked for until the office knows (insWhoPaid tells the office) */
  const left = money(Math.max(0, youOwe - paidByYou)), open = free(unsure), checking = money(Math.min(left, open.reduce(function(t, x){ return t + x.amount; }, 0)));
  if (checking > 0) ctx.unsure = open;

  /* recoverable depreciation: held back by the insurance company until the work is done */
  const ct = claimTotals(c);   /* patch BB2: the carrier's approved estimate on the claim */
  const rcv = money(num(p.rcv) || num(p.totalRCV) || ct.rcv), acv = money(num(p.acv) || num(p.totalACV) || ct.acv);
  let recDep = money(num(c.recoverableDep) || claimRecDep(c) || num(p.recoverableDep) || num(p.recoverableDepreciation) || num(p.depreciation) || num(p.totalDepreciation) || (rcv > acv && acv > 0 ? rcv - acv : 0));
  const depChecks = checks.filter(function(x){ return x.kind === 'Depreciation' && !x.endorse; });
  const released = money(depChecks.reduce(function(t, x){ return t + x.amount; }, 0) || num(p.depReleasedAmount));
  const ds = low(c.depStatus || p.depStatus);
  let status = '';
  if (/released|paid|received/.test(ds) || p.depReleased === true || (recDep > 0 && released >= recDep - 0.5)) status = 'released';
  else if (/request|asked|sent/.test(ds) || p.depRequestedAt) status = 'requested';
  else if (/none|n\/a|no dep/.test(ds)) status = 'none';
  else if (recDep > 0 || released > 0 || /held/.test(ds)) status = ctx.complete ? 'requested' : 'held';
  const depText = {
    held: 'Your insurance company holds this back until the work is done. When we finish, we send them the completion papers and they release it.',
    requested: 'The work is done — we have asked your insurance company to release it. It usually takes 2–4 weeks.',
    released: 'Released by your insurance company.',
    none: 'No depreciation was held back on this claim.'
  }[status] || '';
  return {
    deductible: deductible, deductibleSet: deductible > 0,   /* false = nobody typed it in yet (the CRM keeps 0 for an empty box): the page asks for it, never "$0.00" */
    upgrades: upgrades, upgradesTotal: upgradesTotal, youOwe: youOwe, paidByYou: paidByYou,
    balance: left, checking: checking, askNow: money(left - checking),
    claimTotal: rcv > 0 ? rcv : null,
    checksReceived: checks.filter(function(x){ return !x.endorse; }).map(function(x){ return { date: x.date, amount: x.amount, kind: x.kind }; }),
    checksToEndorse: checks.filter(function(x){ return x.endorse; }).map(function(x){ return { date: x.date, amount: x.amount, kind: x.kind }; }),
    depreciation: status ? { amount: recDep > 0 ? recDep : null, released: released > 0 ? released : null, status: status, text: depText } : null,
    payments: yours.map(function(x){ return { date: x.date, amount: x.amount, from: 'You', method: x.method }; })
      .concat(checks.filter(function(x){ return !x.endorse; }).map(function(x){ return { date: x.date, amount: x.amount, from: 'Insurance check', method: x.kind }; }))
      .sort(function(a, b){ return a.date < b.date ? -1 : 1; }),
    today: today
  };
}
/* every hour: an insurance job where the customer's part is still open and a payment does not say who paid → one Office To-Do per job and payment (no amounts).
   The customer is not asked meanwhile. Answered on the claim ("Money received": Carrier or Homeowner), it goes on by itself. */
async function insWhoPaid(data){
  const out = { todos: 0 };
  for (const p of arr(data.projects)) {
    const pid = s(p.id); if (!pid || p.deleted === true || historyJob(p) || /lost|dead|cancel/.test(low(p.status)) || !insJobOf(data, p)) continue;
    try {
      const invoices = listOf(data, ['invs', 'invoices']).filter(function(r){ return invOfProject(r, p) && isCustomerInvoice(r) && !(invAmount(r) < 0); });
      const ctx = { cos: listOf(data, ['cos', 'changeOrders']).filter(function(r){ return pidOf(r) === pid && coShown(r); }), invoices: invoices, receipts: OS1().inv.jobReceipts(invoices, jobPaysOf(data, p)) };
      insMoney(p, insClaim(data, pid) || {}, ctx); if (!ctx.unsure) continue;
      const nos = ctx.unsure.map(function(u){ return u.inv ? 'invoice #' + invNumber(u.inv) : 'the job'; }).filter(function(x, i, a){ return a.indexOf(x) === i; }).join(', ');
      if (await officeTodo('ins_whopaid_' + pid + '_' + gHash(ctx.unsure.map(function(u){ return s(u.inv && u.inv.id) + '|' + u.id + '|' + u.date + '|' + u.amount; }).join(';')), '🛡 Who paid? A payment on ' + clip(p.name || 'an insurance job', 80) + ' does not say if it is the insurance or the homeowner',
        'The payment is on ' + clip(nos, 200) + '. The deductible or upgrades are not shown as paid, and the customer portal does not ask for them until you answer. Open the claim and add it under payments: From = Carrier, or From = Homeowner.', { pid: pid })) out.todos++;
    } catch (e) { out.errors = (out.errors || 0) + 1; }
  }
  return out;
}
function insTimeline(p, c, stage, f, m, groups, cos, invoices){
  /* the step the claim is IN = the furthest step reached; everything before it is done */
  const today = require('./_lib/memday.js').day();
  const st = low(p.status);
  const complete = stage >= 7 || !!ymd(p.completionDate || p.completedAt);
  const supps = arr(p.supplements).concat(arr(c.supplements)).filter(function(x){ return x.deleted !== true; });
  const suppPending = /pending|sent|submitted|waiting|requested/.test(low(p.supplementStatus)) ||
    supps.some(function(x){ return !/approv|paid|denied|declin|closed|done/.test(low(x.status)); });
  const suppAny = suppPending || supps.length > 0 || !!groups.supplement || cos.some(function(co){ return /supplement/i.test(s(co.desc) + s(co.title)) || co.supplement === true; });
  const depReleased = !!m.depreciation && m.depreciation.status === 'released';
  const depNone = !m.depreciation || m.depreciation.status === 'none';
  const reached = [
    true,
    !!f.claimNumber || !!p.claimFiledAt,
    !!f.adjusterMeeting || !!p.adjusterMetAt,
    p.insApproved === true || !!p.insApprovedAt || num(p.rcv) > 0 || num(p.totalRCV) > 0 || !!groups.carrier,
    suppPending,
    stage >= 5 || (stage === 4 && (!!ymd(p.startDate) || /schedul|contract/.test(st))),
    stage >= 5,
    complete,
    complete && depReleased,
    /closed/.test(st) || ((p.paidInFull === true || /\bpaid\b/.test(st) || (invoices.some(invFinal) && !invoices.some(function(r){ return invFinal(r) && invBalance(r) > 0; }))) && (depReleased || depNone))
  ];
  let now = 0;
  for (let i = reached.length - 1; i >= 0; i--) if (reached[i]) { now = i; break; }
  const ph = BB_PHASE_STEP[low(c.phase)]; if (ph != null && ph > now) now = ph;   /* the claim record (patch BB) */
  const o = p.portalInsStage;
  if (o != null && o !== '' && o !== 'auto') {
    const i = typeof o === 'number' ? o : INS_STEPS.map(low).indexOf(low(o));
    if (i >= 0 && i < INS_STEPS.length) now = i;
  }
  const steps = INS_STEPS.map(function(n, i){
    let state = i < now ? 'done' : (i === now ? 'now' : 'todo'), note = '';
    if (i === 4 && i !== now) { if (i < now && !suppAny) { state = 'skipped'; note = 'none needed'; } else if (i > now) note = 'only if needed'; }
    if (i === 8 && i < now && depNone && !depReleased) { state = 'skipped'; note = 'none held back'; }
    if (i === 2 && f.adjusterMeeting) note = (f.adjusterMeeting > today ? 'set for ' : '') + f.adjusterMeeting;
    if (i === 5 && ymd(p.startDate) && now <= 5) note = 'start ' + ymd(p.startDate);
    return { name: n, state: state, note: note };
  });
  return { steps: steps, now: now, nowName: INS_STEPS[now] };
}
function insuranceView(data, p, ctx){
  const c = insClaim(data, p.id) || {};
  const adj = (c.adjuster && typeof c.adjuster === 'object') ? c.adjuster : {};
  const pa = (p.adjuster && typeof p.adjuster === 'object') ? p.adjuster : {};
  const f = {
    /* patch BB2: one set of claim data — once the job has a claim (gc_claims) the claim holds these; the job's own
       fields (patch INSP, before the claim was opened) are the fallback */
    claimNumber: clip(c.claimNumber || p.claimNumber || p.claimNo, 40),
    dateOfLoss: ymd(c.dateOfLoss || p.dateOfLoss || p.lossDate),
    lossType: insLossType(p, c),
    deductible: money(num(c.deductible) || num(p.deductible)),
    carrier: s(c.carrier || carrierWords(p)[0]),
    adjusterName: custAdj(adj.name || p.adjusterName || (typeof p.adjuster === 'string' ? p.adjuster : pa.name)),
    adjusterPhone: custPhone(adj.phone || p.adjusterPhone || pa.phone),
    adjusterMeeting: ymd(c.adjusterMeetingAt || p.adjusterMeetingAt || p.adjusterMeeting || p.adjusterVisit),
    mortgageCo: clip(c.mortgageCo || p.mortgageCo || p.mortgageCompany, 80)
  };
  const groups = {}; ctx.docs.forEach(function(d){ if (d.group) groups[d.group] = (groups[d.group] || 0) + 1; });
  ctx.complete = ctx.stage >= 7 || !!ymd(p.completionDate || p.completedAt);
  const m = insMoney(p, c, ctx);
  const tl = insTimeline(p, c, ctx.stage, f, m, groups, ctx.cos, ctx.invoices);
  const showCarrier = !!s(f.carrier);   /* patch PORTALPOL (owner 11/19): the customer's own insurance company is shown when stored */
  const showAdj = p.portalShowAdjuster !== false && !!(f.adjusterName || f.adjusterPhone);   /* owner 11/01: shown by default when entered; the job's switch hides them */
  delete m.today;
  return {
    claim: {
      number: f.claimNumber, dateOfLoss: f.dateOfLoss, lossType: f.lossType, deductible: f.deductible > 0 ? f.deductible : null,
      company: showCarrier ? clip(f.carrier, 60) : '', companyShown: showCarrier,
      adjuster: showAdj ? { name: f.adjusterName, phone: f.adjusterPhone } : null,
      adjusterMeeting: f.adjusterMeeting, mortgage: f.mortgageCo
    },
    timeline: tl.steps, now: tl.now, nowName: tl.nowName,
    groups: INS_GROUP_ORDER.map(function(k){ return { key: k, title: INS_GROUP_TITLE[k] }; }),
    money: m
  };
}

/* ── warranty (owner rule, final 10/21 — patch WAR): 5 years on ALL roof jobs (insurance or not) and on insurance
   jobs (restoration, water, fire, rebuild-only, mitigation-only); 1 year on everything else. Manufacturer warranties
   on materials are separate. Starts at completion. ── */
function warrantyOf(p, stage){
  const t = low([p.type, p.name, p.scope, p.scopeOfWork, p.jobType].filter(function(x){ return typeof x === 'string'; }).join(' '));
  const roof = /roof|shingle|re-?roof/.test(t);
  const ins = p.isInsurance === true || /insurance|restoration|fire damage|water damage|storm|claim|mitigation|rebuild/.test(t);
  /* patch WARRANTY (owner 12/9): the job's own warranty term first (the contract's, read or typed — job.warrantyTerm); else 5 years
     on roofing / insurance restoration on GrayCo's own contract (not mitigation-only / environmental work, not a GC's subcontract);
     else 1 year. The same rule as the CRM's warranty paper (window._gcWarranty). */
  const wt = p.warrantyTerm && typeof p.warrantyTerm === 'object' && +p.warrantyTerm.months > 0 && +p.warrantyTerm.months <= 240 ? Math.round(+p.warrantyTerm.months) : 0;
  const co = low(p.companyId), mitOnly = co === 'mitigation' || co === 'environmental' || (/mitigation|environmental|asbestos|abatement|mold/.test(t) && !/restoration|rebuild|repair/.test(t));
  const gcSub = p.gcJob === true || (Array.isArray(p.gcContacts) && p.gcContacts.length > 0) || !!s(p.gcName);
  const months = wt || ((roof || ins) && !mitOnly && !gcSub ? 60 : 12), years = Math.round(months / 12 * 10) / 10;
  const kind = wt ? 'Workmanship' : roof && !gcSub ? 'Roof' : (ins && !mitOnly && !gcSub ? 'Insurance / restoration' : 'Workmanship');
  const start = ymd(p.completionDate || p.completedAt) || (stage >= 8 ? ymd(p.endDate) : '');
  let end = '';
  if (start) { const d = new Date(start + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + months); end = d.toISOString().slice(0, 10); }
  return { years: years, months: months, title: kind + ' warranty — ' + (months % 12 ? months + ' months' : (months / 12) + ' year' + (months > 12 ? 's' : '')), start: start, end: end };
}

/* ── the link table ────────────────────────────────────────────────────────── */
function newToken(){ return crypto.randomBytes(32).toString('base64url'); }   // 256 bits
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
async function tokenRow(token){
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal?select=token,project_id,revoked,last_viewed_at&token=eq.' + encodeURIComponent(token), { headers: H() });
  if (!r.ok) return null;
  const rows = await r.json();
  const row = Array.isArray(rows) && rows[0];
  if (!row || typeof row.token !== 'string') return null;
  const a = Buffer.from(row.token), b = Buffer.from(token);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return row;
}
/* 33.151: a customer signed in with a code (portal-access.js). The session row lists the link codes of the jobs
   it may open; a link turned off in the CRM closes that job (and with no link left, the session). */
async function sessionRow(sessTok, pid){
  const id = crypto.createHash('sha256').update(sessTok).digest('hex');
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_session?select=kind,links,expires_at,revoked,ident&id=eq.' + id, { headers: H() });
  if (!r.ok) return null;
  const ses = ((await r.json()) || [])[0];
  if (!ses || ses.kind !== 'customer' || ses.revoked === true || Date.parse(ses.expires_at) < Date.now()) return null;
  const links = (Array.isArray(ses.links) ? ses.links : []).map(String).filter(function(t){ return TOKEN_RE.test(t); });
  if (!links.length) return null;
  const q = await fetch(sbUrl() + '/rest/v1/gc_portal?select=token,project_id,revoked,last_viewed_at&revoked=eq.false&token=in.(' + links.map(function(t){ return '"' + t + '"'; }).join(',') + ')', { headers: H() });
  if (!q.ok) return null;
  const live = (await q.json()) || [];
  const hit = live.find(function(x){ return String(x.project_id) === String(pid); }) || (!pid && live.length === 1 ? live[0] : null);
  if (hit) hit.ident = ses.ident || null;
  if (hit) hit.jobs = live.length;   /* patch PORTALWELCOME: how many jobs this sign-in opens */   /* patch GREETCO: who signed in (portal-access.js: an HMAC of their e-mail / phone) */
  return hit;
}
/* patch PORTALFIX2: the staff preview of a customer's portal (#cp=, portal-access s-cust-preview: a 15-minute "cpreview" session tied
   to job ids) opens the job page READ ONLY — the view, photos, invoices, the crew; nothing it does is a visit, a signature or a write */
async function cpreviewRow(sessTok, pid){
  if (!TOKEN_RE.test(s(sessTok))) return null;
  const id = crypto.createHash('sha256').update(s(sessTok)).digest('hex');
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_session?select=kind,links,expires_at,revoked&kind=eq.cpreview&id=eq.' + id, { headers: H() });
  if (!r.ok) return null;
  const ses = ((await r.json()) || [])[0];
  if (!ses || ses.kind !== 'cpreview' || ses.revoked === true || !(Date.parse(ses.expires_at) > Date.now())) return null;
  const pids = (Array.isArray(ses.links) ? ses.links : []).map(String).filter(function(x){ return /^[A-Za-z0-9_.:-]{1,90}$/.test(x); });
  const want = s(pid) ? (pids.indexOf(s(pid)) > -1 ? s(pid) : '') : (pids.length === 1 ? pids[0] : '');
  return want ? { project_id: want, token: '', revoked: false, preview: true } : null;
}
const CPREVIEW_OK = ['view', 'photos', 'invoice', 'crew', 'app', 'est-viewed', 'payapp-file', 'design'];   /* patch PORTALKIND2: + a pay app's PDF */
/* what went wrong, in plain words (shown on the job card) */
function dbError(status, what){
  const e = new Error(what || 'db');
  if (status === 0) e.plain = 'The server cannot reach Supabase — check SUPABASE_URL on Netlify.';
  else if (status === 401 || status === 403) e.plain = 'Server setting wrong: Supabase does not accept SUPABASE_SERVICE_KEY (it must be the service_role key).';
  else if (status === 404 || status === 400) { e.setup = true; e.plain = 'Portal not set up: run docs/portal-setup.sql in Supabase.'; }
  else e.plain = 'The database answered ' + status + ' — try again in a minute.';
  return e;
}
async function sbFetch(url, init){
  try { return await fetch(url, init); } catch (e) { throw dbError(0); }
}
async function activeFor(pid){
  const r = await sbFetch(sbUrl() + '/rest/v1/gc_portal?select=token,created_at,last_viewed_at&revoked=eq.false&project_id=eq.' + encodeURIComponent(pid) + '&order=created_at.desc&limit=1', { headers: H() });
  if (!r.ok) throw dbError(r.status, 'gc_portal read');
  const rows = await r.json();
  return (Array.isArray(rows) && rows[0]) || null;
}
async function createFor(pid, by){
  const have = await activeFor(pid);
  if (have) return have.token;
  const token = newToken();
  const r = await sbFetch(sbUrl() + '/rest/v1/gc_portal', { method: 'POST', headers: H({ Prefer: 'return=minimal' }),
    body: JSON.stringify({ token: token, project_id: pid, created_by: clip(by, 120), revoked: false }) });
  if (!r.ok) {
    const again = await activeFor(pid);     /* someone else made it this instant (one active link per job) */
    if (again) return again.token;
    throw dbError(r.status, 'gc_portal write');
  }
  return token;
}
async function revokeFor(pid){
  const r = await sbFetch(sbUrl() + '/rest/v1/gc_portal?revoked=eq.false&project_id=eq.' + encodeURIComponent(pid), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ revoked: true }) });
  if (!r.ok) throw dbError(r.status, 'gc_portal update');
}
function baseUrl(event){
  const env = s(process.env.PORTAL_BASE_URL).replace(/\/$/, '');
  if (/^https:\/\//.test(env)) return env;
  /* patch ESTFLOW (12/4): the customer's link and QR always use the portal's own address (the proposal says "sign in at
     portal.grayco-cs.com"; netlify.toml serves the portal page there and the #t= code stays in the browser). The CRM's address only
     when the portal address is turned off (PORTAL_HOST_OFF=1). */
  if (s(process.env.PORTAL_HOST_OFF) !== '1') return GC_PORTAL_ORIGIN;
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event || {}, 'origin').replace(/\/$/, '');
  return allowed.indexOf(origin) > -1 ? origin : allowed[0];
}
/* 33.151: on the portal's own address (PORTAL_BASE_URL = https://portal.grayco-cs.com) a link is <address>/#t=…;
   on the CRM's address it stays /portal.html#t=… — and every link already sent (crm.grayco-cs.com/portal.html#t=…) keeps working */
function linkFor(event, token){ const b = baseUrl(event); return b + (/^https:\/\/portal\./.test(b) ? '/#t=' : '/portal.html#t=') + token; }

/* ── a simple per-address rate limit (per warm instance) ──────────────────── */
const hits = new Map();
const LIMIT = { req: 60, bad: 8, windowMs: 10 * 60e3 };
function ipOf(event){
  return s(gcHeader(event, 'x-nf-client-connection-ip') || gcHeader(event, 'x-forwarded-for').split(',')[0] || gcHeader(event, 'client-ip') || 'unknown');
}
function limited(ip){
  const now = Date.now(); let h = hits.get(ip);
  if (!h || now - h.start > LIMIT.windowMs) { h = { start: now, req: 0, bad: 0 }; hits.set(ip, h); }
  h.req++;
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return h.req > LIMIT.req || h.bad >= LIMIT.bad;
}
function noteBad(ip){ const h = hits.get(ip); if (h) h.bad++; }

/* ── final invoice e-mail + the 15-day reminder (shared with portal-reminders.js) ── */
const DAY = 86400e3, REMIND_EVERY = 15 * DAY;
function mailOff(){ return process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true'; }
/* Owner rule (19 Oct 2026): no automatic e-mail goes to a customer without a person approving it.
   Until the approval list ships, every automatic send (new-job link, new-paper notice, final invoice and
   its reminders) becomes an Office to-do instead. PORTAL_AUTO_EMAIL=1 on Netlify turns automatic sending back on. */
function needsApproval(){ if (glJanuary()) return true; return process.env.PORTAL_AUTO_EMAIL !== '1'; }   /* patch GOLIVE2 JANUARY: in January everything waits for a person */
function glJanuary(){ try { return require('./_lib/golive.js').inJanuary(); } catch (e) { return false; } }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return '$' + money(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function mailHtml(kind, v, link){
  const pmName = v.pm.name || 'your Project Manager';
  const inv = v.money.finalInvoice || {};
  const lead = kind === 'first'
    ? 'Your job is done, and your final invoice is ready. Thank you for choosing GrayCo!'
    : 'Just a friendly reminder — your final invoice is still open. If you already paid, thank you, and please ignore this note.';
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    '<div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center">' +
    '<img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/portal-logo.png') + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto 6px">' +
    '<div style="font-size:18px;font-weight:bold">' + esc(v.job.name) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px">Hi ' + esc(v.customer.firstName || 'there') + ',</p>' +
    '<p style="font-size:15px;line-height:1.5">' + lead + '</p>' +
    '<p style="font-size:15px;line-height:1.5"><b>Amount due: ' + usd(v.money.due) + '</b>' + (inv.number ? ' (invoice ' + esc(inv.number) + ')' : '') + '</p>' +
    '<p style="font-size:15px;line-height:1.5">How to pay: a <b>check</b> made out to GrayCo Construction Services, or <b>cash</b> — hand it to ' + esc(pmName) + '. Or <b>direct deposit</b> — call (901) 585-0944 or e-mail billing@grayco-cs.com for our bank details. Every way to pay (and card payments, once GrayCo takes them) is on the Payments tab of your portal. Every payment shows on your final invoice.</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">See your invoice in my GrayCo Portal</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions about this invoice? ' + esc(billingEmail()) + ' · ' + OFFICE_PHONE + (v.pm.phone ? ' (or ' + esc(pmName) + ' at ' + esc(v.pm.phone) + ')' : '') + '.</p>' +   /* patch BILL */
    '</div></div>';
}
async function sendMail(to, subject, html){
  const key = s(process.env.RESEND_API_KEY);
  if (!key || mailOff()) return { ok: false, skipped: 'no-key' };
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: billingFrom(), reply_to: billingEmail(), to: [to], subject: subject, html: html }) });   /* patch BILL */
  if (require('./_lib/pause.js').heldAnswer(r)) return { ok: false, held: true, status: 'held (data-entry mode, not sent)' };   /* patch PORTALFIX: not "sent" — tried again after */
  return { ok: r.ok, status: r.status };
}
async function mailRows(){
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_mail?select=*&limit=5000', { headers: H() });
  if (!r.ok) return null;
  const rows = await r.json(); const by = {};
  (Array.isArray(rows) ? rows : []).forEach(function(x){ by[x.invoice_id] = x; });
  return by;
}
/* claim the send: the row only changes if nobody else changed it first — no double send */
async function claim(invId, pid, prev, now){
  if (!prev) {
    const r = await fetch(sbUrl() + '/rest/v1/gc_portal_mail', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }),
      body: JSON.stringify({ invoice_id: invId, project_id: pid, last_reminder_at: now, reminders: 0 }) });
    if (!r.ok) return false;
    const rows = await r.json().catch(function(){ return []; });
    return Array.isArray(rows) && rows.length === 1;
  }
  const cond = prev.last_reminder_at ? 'last_reminder_at=eq.' + encodeURIComponent(prev.last_reminder_at) : 'last_reminder_at=is.null';
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_mail?invoice_id=eq.' + encodeURIComponent(invId) + '&' + cond,
    { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ last_reminder_at: now }) });
  if (!r.ok) return false;
  const rows = await r.json().catch(function(){ return []; });
  return Array.isArray(rows) && rows.length === 1;
}
async function patchMail(invId, fields){
  await fetch(sbUrl() + '/rest/v1/gc_portal_mail?invoice_id=eq.' + encodeURIComponent(invId), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify(fields) });
}
/* The office to-do list (gc_kv "gc_office_tasks") is the CRM's: it keeps it as JSON TEXT (a string), and its sync
   reads it that way. An array written here was dropped by the CRM and then written over, so the to-do never showed.
   Read either shape, add the to-do once (stable id), write it back as the CRM writes it (a string).
   Reading and changing a shared list is one piece of code for the whole server: _lib/kvlist.js (a save is written only over the
   version it was made from, so two saves at the same moment both stay). kvListRead(key) → { list, at } or null (unreadable: never
   write over it). kvListUpdate(key, mutate, opts): mutate(list) returns null (nothing to write) or { list, check, result };
   → { ok, result, list, unchanged } or { ok: false, error }. */
const KVL = require('./_lib/kvlist.js').make({ url: function(){ return sbUrl(); }, headers: function(x){ return H(x); } });
const taskListOf = require('./_lib/kvlist.js').listOf;
async function kvListRead(key){ return KVL.read(key); }
async function kvListUpdate(key, mutate, opts){ return KVL.update(key, mutate, opts); }
async function officeTodo(id, label, note, extra){
  try {
    id = s(id);
    const now = new Date().toISOString();
    const item = Object.assign({}, extra && typeof extra === 'object' ? extra : {}, { id: id, label: label, note: note, addedBy: 'Customer portal', addedAt: now, updatedAt: now, done: false });   /* patch PORTALJOBS: + kind / signupId (the To-Do's one action) */
    if (isMktTodo(item)) { item.forRole = 'marketing'; item.mmSince = now; }   /* owner 12/16: marketing To-Dos → the Marketing Manager role (admins too after 3 days) */
    const has = function(l){ return l.some(function(t){ return s(t.id) === id; }); };
    const r = await kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; });
    return r.ok;
  } catch (e) { return false; }
}

/* owner 12/16: a marketing To-Do is the Marketing Manager role's (by role, never by name); paying a partner (mkt_pay_) is money → not his */
function isMktTodo(t){ const id = s(t && t.id); return !!t && !/^mkt_pay_/.test(id) && (t.forRole === 'marketing' || /^(mkt_|soc_)/.test(id)); }
const MKT_TODO_MS = 3 * 864e5;
/* every 15 min (behind approval_escalation): an open marketing To-Do 3 days old → the admins see it too. Once per To-Do; no texts. */
async function mktTodoSweep(opts){
  const nowMs = opts && opts.now ? +new Date(opts.now) : Date.now(), at = new Date(nowMs).toISOString();
  let ids = [];
  const r = await kvListUpdate('gc_office_tasks', function(l){
    ids = [];
    l.forEach(function(t){
      if (!t || t.forRole !== 'marketing' || t.done || t.completed || t.deleted || t.archived || t.mmEsc) return;
      const since = Date.parse(s(t.mmSince || t.addedAt)); if (!isFinite(since) || nowMs < since + MKT_TODO_MS) return;
      t.mmEsc = { at: at };
      t.note = (s(t.note) ? s(t.note) + '\n' : '') + 'Open 3 days with the Marketing Manager. The admins can do it now too.';
      t.updatedAt = at; ids.push(s(t.id));
    });
    if (!ids.length) return null;
    const want = ids.slice();
    return { list: l, check: function(l2){ return want.every(function(id){ return l2.some(function(z){ return z && s(z.id) === id && z.mmEsc; }); }); } };
  });
  return { ok: !!(r && (r.ok || !ids.length)), moved: ids.length, ids: ids };
}

/* ── patch AP2: the invoice PDF (portal + e-mail attachment), the invoice e-mail approval, GrayCo News ── */
function invPdfLib(){ return require('./_lib/invoice-pdf.js'); }
function newsLib(){ return require('./_lib/news.js'); }
function mktLib(){ return require('./_lib/mkt.js'); }
function subcLib(){ return require('./_lib/subcontact.js'); }   /* patch SUBCONTACT: the customer's "Your crew" card */   /* patch MKT: marketing e-mails, social posts, door hangers */
function invoiceDoc(data, p, r){
  const users = arr(data.users), customers = arr(data.customers);
  const clientName = s(p.client || p.customer || p.clientName || r.client || r.customer);
  const cust = require('./_lib/custrec.js').sure(customers, Object.assign({}, p, { client: clientName })) || {};
  const pmName = s(p.pm || p.projectManager);
  const pmUser = users.find(function(u){ return pmName && low(u.name) === low(pmName); }) || {};
  const total = invAmount(r), bal = invBalance(r);
  let lines = arr(r.lines).map(function(l){ return { desc: s(l.desc || l.description || l.name || l.item), amt: l.amt != null ? num(l.amt) : (l.amount != null ? num(l.amount) : (l.total != null ? num(l.total) : null)) }; })
    .filter(function(l){ return l.desc || l.amt; });
  if (!lines.length) lines = [{ desc: s(r.desc || r.description || r.drawType || 'Invoice'), amt: total }];
  return { number: invNumber(r), date: ymd(r.date || r.sentDate || r.created || r.savedAt), due: ymd(r.dueDate || r.due), terms: s(r.terms),
    status: invCustStatus(r, bal), client: clip(clientName || cust.name, 80), greet: GN().greet(data, p), address: clip(p.address || p.jobAddress || cust.address, 160),
    email: clip(p.clientEmail || p.customerEmail || p.email || cust.email, 120), job: clip(p.name, 90), jobAddress: clip(p.address || p.jobAddress, 160),
    po: clip(p.autoPO || r.po || p.po, 20), theirPo: clip(p.customerPO || p.customerPo || p.clientPO || p.clientPo || p.custPO || p.gcPO, 60), theirJob: clip(p.customerJobNo, 60), lines: lines,   /* patch THEIRPO: the GC's / owner's PO (blank when unknown) */ total: total, paid: money(Math.max(0, total - bal)), balance: bal, isFinal: invFinal(r),
    pm: clip(pmName, 60), pmPhone: clip(pmUser.phone || pmUser.cell || pmUser.mobile || '', 40) };
}
/* patch CUSTPORTAL (owner 11/02: "I want 1 invoice"): the ONE invoice look — the CRM's own (_lib/invoice-view.js) — for the
   portal's View invoice / Download PDF, the invoice e-mail's attachment and the approval preview. The plain PDF below
   (invoice-pdf.js) is no longer given to a customer. */
function invoiceView(data, p, r){
  const flat = function(o){ const out = {}; Object.keys(o || {}).forEach(function(k){ const v = o[k]; if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v; }); return out; };
  const both = scrub({ inv: flat(r), proj: flat(p) }, portalInsWords(data, p));   /* patch BIDSITE3 G: the customer's own carrier stays on their invoice */
  const review = jaAllows(data, p, 'reviewRequest') && (invFinal(r) || invPaid(r)) ? JA.reviewLinkFor(p, jaAdmin(data), REVIEW_URL) : '';   /* patch COTRAIN */
  return { inv: both.inv, proj: both.proj, reviewUrl: review };
}
function invoicePdf(data, p, r){
  const doc = invoiceDoc(data, p, r);
  return { doc: doc, filename: 'GrayCo Invoice ' + doc.number.replace(/[^A-Za-z0-9 _.-]/g, '') + '.pdf', pdf: invPdfLib().build(doc) };
}
/* the invoice and its job, for a staff preview or the send (null: not one the customer may see) */
function invoiceAndJob(data, invId){
  const r = listOf(data, ['invs', 'invoices']).find(function(x){ return s(x.id) === s(invId); });
  if (!r) return null;
  let p = pidOf(r) ? findProject(data, pidOf(r)) : null;
  if (!p) { const nm = low(r.projectName || r.project || r.jobName); p = nm ? arr(data.projects).find(function(x){ return low(x.name) === nm; }) || null : null; }
  return p ? { r: r, p: p } : null;
}
function invoiceMailHtml(doc, pmPhone){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    '<div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center">' +
    '<img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/portal-logo.png') + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto 6px">' +
    '<div style="font-size:18px;font-weight:bold">' + esc(doc.job) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px">Hi ' + esc(doc.greet || 'there') + ',</p>' +
    '<p style="font-size:15px;line-height:1.5">Your ' + (doc.isFinal ? 'final ' : '') + 'invoice from GrayCo is attached \u2014 open it in any browser on your phone or computer; its \u2b07\ufe0f Download PDF button saves it as a PDF.</p>' +   /* patch CUSTPORTAL: the attachment is the CRM's own invoice */
    '<p style="font-size:15px;line-height:1.5"><b>Invoice #' + esc(doc.number) + ' \u2014 ' + usd(doc.total) + '</b>' + (doc.balance !== doc.total ? ' (balance due ' + usd(doc.balance) + ')' : '') + (doc.due ? '<br>Due ' + esc(doc.due) : '') + (doc.theirPo ? '<br>Our PO: ' + esc(doc.po) + ' \u00b7 Your PO: ' + esc(doc.theirPo) + (doc.theirJob ? ' \u00b7 Your job #: ' + esc(doc.theirJob) : '') : '') + '</p>' +   /* patch THEIRPO */
    '<p style="font-size:15px;line-height:1.5">How to pay: a <b>check</b> made out to GrayCo Construction Services, or <b>cash</b> \u2014 hand it to ' + esc(doc.pm || 'your Project Manager') + '. Or <b>direct deposit</b> — call (901) 585-0944 or e-mail billing@grayco-cs.com for our bank details. Every way to pay (and card payments, once GrayCo takes them) is on the Payments tab of your portal.</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + LINK_PH + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">View your invoice in my GrayCo Portal</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call us at ' + OFFICE_PHONE + (pmPhone ? ' or ' + esc(doc.pm) + ' at ' + esc(pmPhone) : '') + '.</p>' +
    '</div></div>';
}
/* a client invoice made in the CRM (not a draft, not paid, not a QuickBooks copy, made since AP2 went in) */
const INV_MAIL_SINCE = '2026-10-21';
/* patch LCLEAN (owner 10/23, back-entering 2025): history is a record, never mail — an invoice imported or entered as
   history (importedHistory / noSend / historyOnly), or one whose own date is before AP2 went in */
function isHistoryInvoice(r){
  if (!r) return false;
  if (r.importedHistory === true || r.noSend === true || r.historyOnly === true) return true;
  const d = s(r.date || r.invoiceDate || r.invDate).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d < INV_MAIL_SINCE;
}
/* patch GOLIVE2: a US 10-digit phone, else '' */
function phone10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
/* patch GOLIVE2: when the job became fully paid (ms) — the latest payment / paid date on its client invoices; NaN while anything is owed */
function jobPaidOffAt(data, p){
  const pid = s(p && p.id);
  const invs = listOf(data, ['invs', 'invoices']).filter(function(r){ return pidOf(r) === pid && isCustomerInvoice(r); });
  if (!invs.length || invs.some(function(r){ return !invPaid(r) && invBalance(r) > 0.009; })) return NaN;
  let last = NaN;
  const see = function(v){ const m = GL().whenMs(v); if (isFinite(m) && !(m <= last)) last = m; };
  invs.forEach(function(r){ arr(r.payments).forEach(function(x){ see(x && (x.date || x.at)); }); see(r.paidDate || r.payDate); });
  arr(p.drawPayments).concat(arr(p.payments)).forEach(function(x){ see(x && (x.date || x.at)); });
  if (!isFinite(last)) invs.forEach(function(r){ see(r.updatedAt || r.savedAt); });   /* no paid date anywhere: when the invoice last changed */
  return last;
}
/* patch GOLIVE2: the invoice's own date — the earliest of when it was made and the date on it (a back-dated invoice counts as old) */
function invSourceAt(r){ return GL().earliest(r && r.createdAt, r && r.created, r && r.savedAt, r && (r.date || r.invoiceDate || r.invDate)); }
function invMailWanted(r){
  if (!isCustomerInvoice(r) || invPaid(r) || invBalance(r) <= 0) return false;
  if (GL().isOld(invSourceAt(r))) return false;   /* patch GOLIVE2: made before the go-live cutoff — never e-mailed */
  if (isHistoryInvoice(r)) return false;   /* patch LCLEAN */
  if (/pending|ready_for_review/.test(low(r.status)) || r._autoDrafted === true && /draft/.test(low(r.status))) return false;
  if (/quickbooks|^qb/i.test(s(r.source)) || r.qbId || r.qbKey) return false;
  if (s(r.source) === 'pay-app' && s(r.payAppId)) return false;   /* patch MONEYREVIEW: the invoice the CRM made from an approved pay app — the pay app already went out with its PDF */
  const made = s(r.createdAt || r.created || r.savedAt || r.date).slice(0, 10);
  return !!made && made >= INV_MAIL_SINCE;
}
/* the words and numbers of an invoice's card, from the invoice as it is now */
function invCardParts(data, p, r, to){
  const doc = invoiceDoc(data, p, r), cs = invCardSrc(r);   /* patch CARDSRC: the invoice's own hold words + who made it, kept on the card */
  return { title: 'Invoice #' + doc.number + ' ' + usd(doc.total) + ' to ' + (doc.client || to || 'the customer'), subject: 'Invoice #' + doc.number + ' from GrayCo Construction Services \u2014 ' + usd(doc.balance || doc.total), html: invoiceMailHtml(doc, doc.pmPhone),
    meta: { invoiceId: s(r.id), invoiceNumber: doc.number, amount: doc.total, balance: doc.balance, isFinal: doc.isFinal, sourceAt: isFinite(invSourceAt(r)) ? new Date(invSourceAt(r)).toISOString() : '', holdSrc: cs.holdSrc, invMadeBy: cs.invMadeBy } };
}
async function queueInvoiceMail(invId, who, opts){
  opts = opts || {};
  const data = opts.data || await crmData(true);
  const ij = invoiceAndJob(data, invId);
  if (!ij) return { status: 404, out: { ok: false, retry: true, error: 'The invoice (or its job) is not in the cloud yet.' } };
  const r = ij.r, p = ij.p;
  if (require('./_lib/wassent.js').marked(r)) return { status: 200, out: { ok: true, queued: false, already: true, error: 'It was sent before.' } };   /* patch WASSENT: no second e-mail for it */
  if (!jaAllows(data, p, 'invoiceEmail')) return { status: 200, out: { ok: true, off: 'invoiceEmail', queued: false, error: 'Invoice e-mails are turned off for this job (⚙ Automations).' } };   /* patch JA */
  /* patch CARDSRC (owner 12/14): a change order's invoice is a draft until the CO work is done — no e-mail card; a card made before
     this rule gets the "CO work not done yet" snapshot (it leaves the send queue; nothing is deleted) */
  const cwN = coWaitOf(data, r);
  if (cwN) {
    const cur0 = await kvListRead(AQ_KEY);
    const ids = cur0 ? cur0.list.filter(function(x){ return x && x.status === 'waiting' && (s(x.id) === 'appr_inv_' + s(r.id) || s((x.meta || {}).invoiceId) === s(r.id)); }).map(function(x){ return s(x.id); }) : [];
    try { await coWaitStamp(ids, cwN); } catch (e) {}
    return { status: 200, out: { ok: true, queued: false, coWait: cwN, cards: ids, error: cwN.reason + ' — no invoice e-mail card until then.' } };
  }
  if (!isCustomerInvoice(r)) return { status: 400, out: { ok: false, notReady: true, error: 'A draft (or an invoice still in review) is not e-mailed.' } };
  try { await GL().loadCutoff(); } catch (e) {}
  if (!opts.press && !require('./_lib/invsend.js').rule().press(r) && GL().isOld(invSourceAt(r))) return { status: 200, out: { ok: true, queued: false, beforeGoLive: true, error: 'This invoice is dated before the go-live cutoff — it is never e-mailed automatically (it is in the customer portal).' } };   /* patch GOLIVE2 */
  /* patch INVRULE (owner 12/24): a person's own Send (stamped on the invoice) needs no card; one a person already sent another way gets none either */
  const IS = require('./_lib/invsend.js'), SR = IS.rule(), pressed = opts.press || await IS.pressOf(r, p, data, { pmOf: pmOf, kvListRead: kvListRead, AQ_KEY: AQ_KEY });
  if (!pressed && SR.byHand(r)) return { status: 200, out: { ok: true, queued: false, byHand: true, error: 'A person already sent this one.' } };
  const qid = 'appr_inv_' + s(r.id);
  const cur = await kvListRead(AQ_KEY);
  if (cur && cur.list.some(function(x){ return s(x.id) === qid || (x.status !== 'rejected' && s((x.meta || {}).invoiceId) === s(r.id)); })) {
    try { await coWaitStamp(cur.list.filter(function(x){ return x && x.status === 'waiting' && (s(x.id) === qid || s((x.meta || {}).invoiceId) === s(r.id)); }).map(function(x){ return s(x.id); }), null); } catch (e) {}   /* patch CARDSRC: the CO work is done → the card's "waiting" snapshot is cleared */
    return { status: 200, out: { ok: true, id: qid, already: true } };
  }
  const view = await buildView(data, p);
  const to = s(view.customer.email) || AM().firstTo(data, p, '');   /* patch APEMAILS: or the account's accounts payable */
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) {   /* patch CUSTREACH: no e-mail is fine when it goes to the portal (active) or by text */
    let rr = null; try { rr = await CR().routeFor(data, p, 'invoice'); } catch (e) { rr = null; }
    if (!rr || !/^(portal|text)$/.test(rr.route)) return { status: 200, out: { ok: false, noEmail: true, error: 'No customer e-mail on this job.' } };
  }
  const f = invCardParts(data, p, r, to), title = f.title;
  const q = await queueApproval({ clickBy: pressed ? { name: pressed.by, email: pressed.email } : undefined, id: qid, kind: 'invoice', pid: s(p.id), jobName: p.name, pm: pmOf(data, p), to: to, title: title,
    subject: f.subject, html: f.html, attachments: [{ name: 'Invoice ' + f.meta.invoiceNumber + ' (the CRM\u2019s invoice — opens in any browser, Download PDF inside)', kind: 'pdf', invoiceId: s(r.id) }],   /* patch CUSTPORTAL */
    meta: Object.assign({}, f.meta, { by: pressed ? pressed.email : who && who.email || 'server', goesAlone: !pressed && SR.goesAlone(r) || undefined }, pressed ? { sourceAt: pressed.at } : {}),
    madeBy: { kind: 'automation', name: 'Invoice e-mail queueing', auto: 'invoice_email_queue' } });
  return { status: q ? 200 : 502, out: { ok: !!q, id: qid, queued: !!q, title: title } };
}
/* patch CARDSRC: keep the cards' "CO work not done yet" snapshot (meta.coWait) in step — the inbox and the 24 h rule read it; nothing is sent */
async function coWaitStamp(ids, cw){
  if (!ids || !ids.length) return 0;
  const want = cw ? { waiting: true, coId: s(cw.coId), label: s(cw.label), reason: s(cw.reason), until: s(cw.until), how: s(cw.how) } : null;
  const r = await kvListUpdate(AQ_KEY, function(l){ let n = 0; l.forEach(function(x){ if (!x || ids.indexOf(s(x.id)) < 0 || x.status !== 'waiting') return; const had = (x.meta || {}).coWait || null; if (JSON.stringify(had) === JSON.stringify(want)) return; x.meta = Object.assign({}, x.meta || {}, { coWait: want }); n++; });
    return n ? { list: l, check: function(){ return true; }, result: n } : null; });
  return r && r.ok ? r.result || 0 : 0;
}
/* patch CARDSRC: an invoice's hold texts (its notes / description / attached file names) and its "made by" line, as kept on the card */
function invCardSrc(r){
  let holdSrc = [], invMadeBy = '';
  try { holdSrc = CS().sourcesFor(r, null).slice(0, 20); } catch (e) { holdSrc = []; }
  try { invMadeBy = CS().recLine(r, { where: 'Invoices & Payments' }); } catch (e) { invMadeBy = ''; }
  return { holdSrc: holdSrc, invMadeBy: invMadeBy };
}
/* patch CARDSRC: is this card on hold right now? (the card's own texts + its invoice as it is in the cloud now) — never sends */
async function holdForItem(item, data){
  if (!item) return null;
  let rec = null;
  const invId = s((item.meta || {}).invoiceId);
  let cos = null;
  if (invId) { try { const d = data || await crmData(false); rec = listOf(d, ['invs', 'invoices']).find(function(x){ return s(x && x.id) === invId; }) || null; cos = listOf(d, ['changeOrders', 'cos']); } catch (e) { rec = null; } }
  try { return CS().holdFor(rec, item, cos ? { cos: cos } : null); } catch (e) { return null; }   /* patch CARDSRC: + a change order's invoice waits for the CO work */
}
function holdSay(h){ if (h.type === 'cowait') return h.reason + '. Not sent — tap \u201cCO work done \u2192 invoice now\u201d when the work is done.'; return 'On hold: ' + h.reason + (h.type === 'after' ? '. It is not sent before then.' : '. Not sent — a person taps \u201cRelease hold\u201d first.'); }
/* patch CARDSRC: a change order's invoice still waiting for the CO work (→ the state, or null) */
function coWaitOf(data, r){ try { const cw = CS().coWorkState(r, listOf(data, ['changeOrders', 'cos'])); return cw && cw.waiting ? cw : null; } catch (e) { return null; } }
/* every new client invoice gets its e-mail approval (portal-reminders runs this every hour; the CRM asks at once) */
async function queueNewInvoices(opts){
  opts = opts || {};
  if (!approvalNeeded('invoice')) return { ok: true, off: true };
  try { await GL().loadCutoff(); } catch (e) {}   /* patch GOLIVE2 */
  const data = await crmData(true);
  const cur = await kvListRead(AQ_KEY);
  if (!cur) return { ok: false, error: 'approvals list unreadable' };
  const have = {}; cur.list.forEach(function(x){ have[s(x.id)] = 1; if ((x.meta || {}).invoiceId && x.status !== 'rejected') have['inv:' + s(x.meta.invoiceId)] = 1; });
  const out = { ok: true, queued: 0, skipped: 0 };
  for (const r of listOf(data, ['invs', 'invoices'])) {
    if (!invMailWanted(r) || have['appr_inv_' + s(r.id)] || have['inv:' + s(r.id)]) continue;
    if (coWaitOf(data, r)) { out.coWait = (out.coWait || 0) + 1; continue; }   /* patch CARDSRC: a change order's invoice waits for the CO work */
    const q = await queueInvoiceMail(s(r.id), null, { data: data });
    if (q.out && q.out.queued) out.queued++; else out.skipped++;
  }
  /* patch CARDSRC: a waiting invoice card keeps its invoice's hold words / made-by line up to date (the Approvals inbox reads them; nothing is sent) */
  try {
    const invs = {}; listOf(data, ['invs', 'invoices']).forEach(function(r){ if (r && r.id) invs[s(r.id)] = r; });
    const fix = {}; cur.list.forEach(function(x){ const id = s((x.meta || {}).invoiceId); if (!x || x.status !== 'waiting' || !id || !invs[id]) return; const c = invCardSrc(invs[id]);
      const cw = coWaitOf(data, invs[id]); c.coWait = cw ? { waiting: true, coId: s(cw.coId), label: s(cw.label), reason: s(cw.reason), until: s(cw.until), how: s(cw.how) } : null;
      if (JSON.stringify(c.holdSrc) !== JSON.stringify(arr(x.meta.holdSrc)) || c.invMadeBy !== s(x.meta.invMadeBy) || JSON.stringify(c.coWait) !== JSON.stringify(x.meta.coWait || null)) fix[s(x.id)] = c; });
    if (Object.keys(fix).length) {
      await kvListUpdate(AQ_KEY, function(l){ let n = 0; l.forEach(function(x){ const c = x && fix[s(x.id)]; if (!c || x.status !== 'waiting') return; x.meta = Object.assign({}, x.meta || {}, { holdSrc: c.holdSrc, invMadeBy: c.invMadeBy, coWait: c.coWait }); n++; });
        return n ? { list: l, check: function(){ return true; } } : null; });
      out.holdRefreshed = Object.keys(fix).length;
    }
  } catch (e) {}
  return out;
}
/* the thank-you's newsletter part (only for someone still on GrayCo News) */
function thankYouNewsBlock(){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:14px auto 0;padding:16px 18px;background:#F5F1E8;border-radius:12px;color:#14202E;font-size:14px;line-height:1.55">' +
    '<b>\uD83D\uDCF0 GrayCo News</b><br>A few times a year we send seasonal home-care tips, storm-season reminders and news from GrayCo to our customers. ' +
    'Nothing to do \u2014 it just shows up in your inbox.</div>';
}

/* ── customer e-mail / text approvals (owner rule, 20 Oct 2026) ─────────────────────────────────────────
   Every automatic e-mail or text to a customer waits in ONE shared list, gc_kv "gc_approval_queue" (JSON
   text, changed only through kvListUpdate here; the CRM reads it and merges by id). The job's PM approves;
   money / legal papers (final invoice and its reminders, lien waivers, contracts) then also need an admin
   (Owner 1 or Owner 2). An admin may approve anything at any step. No PM on the job: the admins approve.
   Still automatic (never queued): the customer's copy of a paper they just signed, and payment receipts.
   "Approve & send" sends it here (Resend), records "sent", and the CRM marks the invoice Sent.
   An item: { id, kind, jobId, jobName, pm, pmEmail, channel, to, subject, html, text, attachments, steps,
   step, approvals:[{step,by,email,role,at}], status: waiting|sending|sent|rejected, createdAt, updatedAt,
   sentAt, sentBy, rejectedBy, rejectedAt, reason, editedBy, lastError, meta } */
const AQ_KEY = 'gc_approval_queue';
const LINK_PH = '{{PORTAL_LINK}}';
const AQ_RANK = { waiting: 0, scheduled: 1, sending: 1, approved: 2, rejected: 3, sent: 4 };   /* patch CUSTQUIET: scheduled (approved, waits for 7 AM) */
const MONEY_KIND = /final|invoice|lien|waiver|contract|thank_you|pay_app/;   /* patch AP2: 'invoice' = the invoice PDF e-mail */   /* PM, then an admin (owner: the thank-you e-mail too) */
const AUTO_OK = { signed_copy: 1, receipt: 1 };   /* the exceptions: these still go out by themselves */
/* patch PORTALREVIEW (owner 12/13, Review 4 decision 2: "automatic"): from the go-live (January 8, when data-entry mode ends) the new-job
   portal link e-mail goes by itself — no approval card each time (also in January). Before the go-live it never goes (sendLink). Quiet
   hours still hold it for 7 AM (custquiet through pause.js), STOP / consent / the job's switches still apply. */
function inviteAutoLive(){ try { return require('./_lib/golive.js').live(); } catch (e) { return false; } }
function approvalNeeded(kind){ if (kind === 'portal_link' && inviteAutoLive()) return false; return needsApproval() && !AUTO_OK[kind]; }
function aqDone(st){ return st === 'sent' || st === 'rejected'; }
function aqPick(a, b){
  if (aqDone(a.status) !== aqDone(b.status)) return aqDone(a.status) ? a : b;
  const x = s(a.updatedAt || a.createdAt), y = s(b.updatedAt || b.createdAt);
  if (x !== y) return x > y ? a : b;
  return (AQ_RANK[b.status] || 0) > (AQ_RANK[a.status] || 0) ? b : a;
}
/* the same merge the CRM uses: by id, nothing dropped; a finished item beats an open one, then the newer one */
function aqMerge(a, b){
  const out = [], at = {};
  (a || []).concat(b || []).forEach(function(x){
    const id = s(x && x.id); if (!id) return;
    if (!(id in at)) { at[id] = out.length; out.push(x); return; }
    out[at[id]] = aqPick(out[at[id]], x);
  });
  return out;
}
function pmOf(data, p){
  const name = s(p.pm || p.projectManager || p.pmName);
  if (!name) return null;
  const u = arr(data.users).find(function(x){ return low(x.name) === low(name); });
  /* patch PMG: a PM who is no longer active → the Senior PM (Admin → Employees), else the no-PM path (the admins) */
  if (u && !PEOPLE().isActive(u)) { const h = PEOPLE().seniorPm(data.users, data.gc_senior_pm); return h ? { name: s(h.name), email: low(h.email), phone: s(h.phone || h.cell || h.mobile) } : null; }
  return { name: name, email: low((u && u.email) || p.pmEmail || ''), phone: s(u && (u.phone || u.cell || u.mobile)) };
}
function PEOPLE(){ return require('./_lib/people.js'); }
/* where a customer's reply to an automatic e-mail goes (owner, 10/21): a job's PM for job mail; billing, the
   newsletter and anything without a PM go to the shared replies box (REPLY_TO_ADMIN, default replies@grayco-cs.com).
   Never office@. */
function adminReplyTo(){ const v = low(process.env.REPLY_TO_ADMIN || ''); return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(v) ? v : 'replies@grayco-cs.com'; }
/* patch BILL: money e-mails go From and Reply-To billing@ (brand.js billingEmail, Netlify BILLING_EMAIL overrides) */
function billingEmail(){ try { return require('./_lib/brand.js').billingEmail(); } catch (e) { return 'billing@grayco-cs.com'; } }
function billingFrom(){ return 'GrayCo Construction Services Billing <' + billingEmail() + '>'; }
function isMoneyKind(kind){ try { return require('./_lib/brand.js').isMoneyKind(kind); } catch (e) { return /final|invoice|pay_app|receipt/.test(s(kind)); } }
function replyToFor(pmEmail, kind){
  if (isMoneyKind(kind)) return billingEmail();   /* patch BILL */
  if (/final|invoice|receipt|payment|billing|news|thank|pay_app|offer_letter/i.test(s(kind))) return adminReplyTo();
  const e = low(pmEmail || ''); return /@grayco-cs\.com$/.test(e) && !/^office@/.test(e) ? e : adminReplyTo();
}
/* owner 10/21: every e-mail about a job carries the job in its subject — PO · name · address — so a reply
   ("Re: …") says which job it is for. Added once; never twice. */
function jobTag(p){
  if (!p) return '';
  const po = s(p.autoPO || p.po), name = s(p.name), addr = s(p.address || p.jobAddress);
  return [po ? 'PO ' + po : '', name, addr && low(addr) !== low(name) ? addr : ''].filter(Boolean).join(' \u00b7 ');
}
function withJob(subject, p){
  subject = s(subject); if (!p) return clip(subject, 240);
  const po = s(p.autoPO || p.po);
  if (po && subject.indexOf('PO ' + po) >= 0) return clip(subject, 240);
  const words = [require('./_lib/owncarrier.js').exceptOwn(COMMON_CARRIERS, carrierWords(p))];   /* patch BIDSITE3 G: the customer's own carrier may stay (another carrier's name still goes) */
  const clean = function(x){ x = s(x); words.forEach(function(re){ re.lastIndex = 0; x = x.replace(re, ''); }); return x.replace(/\s*[\u2014\-\u2013]\s*(claim)?\s*$/i, '').replace(/\s{2,}/g, ' ').trim(); };
  const name = clean(p.name), addr = clean(p.address || p.jobAddress), has = function(x){ return x && low(subject).indexOf(low(x)) >= 0; };
  const t = [po ? 'PO ' + po : '', has(name) ? '' : name, addr && !has(addr) && low(addr) !== low(name) ? addr : ''].filter(Boolean).join(' \u00b7 ');
  return clip(t ? subject + ' \u2014 ' + t : subject, 240);
}
function stepsFor(kind, pm){
  /* patch OWNRULES (owner 12/9): a change order is approved by the job's PM — final, never on to an Owner (an Owner who is the PM keeps
     it: it is his job); a job with no PM → the office approves it (step 'office', never an Owner's step) */
  if (require('./_lib/ownrules.js').isCoKind(kind)) return require('./_lib/ownrules.js').coSteps(pm);
  return !pm ? ['admin'] : (MONEY_KIND.test(kind) ? ['pm', 'admin'] : ['pm']); }
/* patch APPRTRUST (owner 12/16): a person's own click needs no approval; automatic cards go to the job's people (Super → APM → PM, the
   estimator, the office) and an admin's Trust switch per action (Admin → ⚡ Automations → 🤝 Trust) — _lib/apprtrust.js */
function AT(){ return require('./_lib/apprtrust.js'); }
async function trustCfgRead(){ try { const v = await kvRead([AT().KEY]); return AT().cfgOf(v[AT().KEY]); } catch (e) { return AT().cfgOf(null); } }
async function trustJanEnd(){ try { await GL().loadCutoff(); } catch (e) {} try { return GL().januaryEndMs(); } catch (e) { return Date.parse('2027-02-01T06:00:00Z'); } }
async function trustPlan(o, item){
  const d = await crmData(false), pid = s(o.pid);
  const job = pid ? (findProject(d, pid) || null) : null, lead = !job && pid ? (listOf(d, ['leads']).find(function(x){ return x && s(x.id) === pid; }) || null) : null;
  const x = Object.assign({}, o, { pm: item.pm, pmEmail: item.pmEmail, meta: item.meta });
  if (!item.pm && job && job.pm) x.pm = s(job.pm);
  return AT().plan(x, { job: job, lead: lead, users: arr(d.users), cfg: await trustCfgRead(), nowMs: Date.now(), janEndMs: await trustJanEnd() });
}
function htmlText(html){
  return s(String(html || '').replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2: $1').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n'));
}
function textHtml(text){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E;font-size:15px;line-height:1.5;white-space:pre-wrap">' +
    esc(text).split(esc(LINK_PH)).join('<a href="' + LINK_PH + '" style="color:#0F1D2F;font-weight:bold">Open my project page</a>') + '</div>';
}
/* patch LEADSPAM (owner 12/11, a website "lead" that was an SEO pitch reached ✅ Approvals as "First e-mail to a new lead"): the first e-mail
   to a new lead is never queued for a blocked sender, a sales pitch, a bot or a job seeker (the rules only — no AI wait here); it is kept
   in Leads → 🧹 Sales & spam (🚫 Spam / solicitations) instead, with the lead id, so "Not spam" puts the lead back. Nothing is sent. */
function lsInboxId(o){ const m = (o && o.meta) || {}; const c = [s(m.leadId), s(o && (o.pid || o.jobId))].filter(Boolean); for (const i of c) { if (/^LI-/.test(i)) return i; if (/^LEADIN-/.test(i)) return 'LI-' + i.slice(7); } return c[0] || ''; }
/* patch LEADSPAM2 (owner 12/11, "First e-mail to a new lead — Website lead — …" from one vendor domain came back after "Don't approve"
   many times): the same sender's earlier first-e-mail card was denied, archived as spam or blocked → no new card for them (their new
   form only lands on their lead; patch REPEAT folds it in). The sender is matched by e-mail, phone or a business domain (never gmail …). */
function senderKey(m){ const e = low(m && m.email), ph = String((m && m.phone) || '').replace(/\D/g, '').slice(-10), d = e.split('@')[1] || '';
  const SG = require('./_lib/salesguard.js'); return { e: e, ph: ph.length === 10 ? ph : '', d: d && !(SG.FREE && SG.FREE.test(d)) && !/grayco/i.test(d) ? d : '' }; }
function sameSender(a, b){ return !!((a.e && a.e === b.e) || (a.ph && a.ph === b.ph) || (a.d && a.d === b.d)); }
async function senderDenied(o, list){
  if (!o || s(o.kind) !== 'lead_first_contact') return null;
  const k = senderKey(Object.assign({ email: o.to }, o.meta || {})); if (!k.e && !k.ph && !k.d) return null;
  let l = list; if (!l) { try { const rd = await kvListRead(AQ_KEY); l = rd && Array.isArray(rd.list) ? rd.list : []; } catch (e) { l = []; } }
  return (Array.isArray(l) ? l : []).find(function(x){ return x && s(x.id) !== s(o.id) && s(x.kind) === 'lead_first_contact' && (x.spam || x.noResubmit || x.status === 'rejected' || (Array.isArray(x.denials) && x.denials.length))
    && sameSender(k, senderKey(Object.assign({ email: x.to }, x.meta || {}))); }) || null;
}
async function leadSpamWhy(o){
  if (!o || s(o.kind) !== 'lead_first_contact') return '';
  const m = o.meta || {}; if (m.notSpam === true) return '';
  try { const dn = await senderDenied(o); if (dn) return 'this sender\'s first e-mail was already ' + (dn.spam ? 'archived as spam' : 'turned down') + ' on Approvals — no new card'; } catch (e) {}   /* patch LEADSPAM2 */
  try {
    const SG = require('./_lib/salesguard.js'), G = SG.def();
    const who = { email: low(m.email || o.to), phone: s(m.phone) }, text = s(m.message);
    const b = await G.blocked(who, { via: 'approval', text: text }); if (b) return b;
    if (!text) return '';
    const bot = SG.botWhy({ name: m.name, message: text, email: who.email });
    const c = bot ? { kind: 'bot', why: bot } : SG.classify(text, { email: who.email });
    if (!c.kind || c.kind === 'sub') return '';
    const held = await G.hold({ via: 'approval', phone: who.phone, email: who.email, name: m.name, text: text, leadId: lsInboxId(o), why: c.why, kind: c.kind === 'bot' ? 'bot' : c.kind, bot: false, ai: false });
    return held || '';
  } catch (e) { return ''; }
}
/* patch ESTSEND (owner 12/18): "they can mark they want texts and emails on portal when they first get in instead of only portal".
   op 'state' → { set, ch, canText, canEmail } (never the number or address); op 'save' { ch: [] | ['text'] | ['email'] | both } →
   the customer's own choice, saved on the SAME setting staff use (📣 How they want to hear from us, _lib/contactpref.js reach) —
   [] = "Portal only is fine" (saved as Portal, so the question is not asked again). Who / when go on the person's history. */
async function reachPortal(data, p, body){
  const CRL = CR(), CPL = require('./_lib/contactpref.js'), keys = CRL.keysFor(data, p), ct = CRL.contactOf(data, p);
  let reach = {}; try { reach = await CRL._D.prefs(); } catch (e) { reach = {}; }
  const k = keys.find(function(x){ return reach[x] && CRL.normPref(reach[x].ch).length; }) || '';
  const cur = k ? CRL.normPref(reach[k].ch) : [];
  if (s(body.op) !== 'save') return { code: 200, body: { ok: true, set: cur.length > 0, ch: cur, canText: !!ct.phone, canEmail: !!ct.email } };
  const want = (Array.isArray(body.ch) ? body.ch : []).map(low).filter(function(c, i, a){ return (c === 'text' || c === 'email') && a.indexOf(c) === i; });
  const key0 = keys[0] || ''; if (!key0) return { code: 400, body: { ok: false, error: 'We could not find your job just now.' } };
  const i0 = key0.indexOf(':'), kind = key0.slice(0, i0), id = key0.slice(i0 + 1);
  const r = await CPL.setReach({ kind: kind, id: id, name: s(p.client), emails: ct.email ? [ct.email] : [], phones: ct.phone ? [ct.phone] : [], what: 'reach', ch: want.length ? want : ['portal'] },
    { email: 'customer-portal', name: (s(p.client) || 'The customer') + ' (in their portal)' });
  return { code: r.ok ? 200 : 400, body: r.ok ? { ok: true, set: true, ch: want.length ? want : ['portal'] } : { ok: false, error: s(r.error) || 'Not saved.' } };
}
async function queueApproval(o){
  { const sw = await leadSpamWhy(o); if (sw) { try { console.log('[portal] not queued (lead_first_contact): sales pitch / spam'); } catch (e) {} return true; } }   /* patch LEADSPAM */
  if (o && o.pid && JA.KIND_KEY[s(o.kind)]) {   /* patch JA: the job's automations, checked once more here */
    let d = null; try { d = await crmData(false); } catch (e) {}
    const jp = d && findProject(d, o.pid);
    const off = jp ? JA.blockedKind(jp, o.kind, jaAdmin(d)) : '';
    if (off) { try { console.log('[portal] not queued, ' + off + ' is off for job ' + s(o.pid) + ': ' + s(o.kind)); } catch (e) {} return true; }
  }
  /* patch CUSTREACH: a customer card (invoice, final invoice / reminder, past-due, we-need, thank-you, portal invite) goes the way
     the customer is reached — active on the portal → a portal post + app push; else their setting (text / e-mail / both). The card
     says which (meta.reach.label). An invite to someone who already signs in to the portal is not queued at all. */
  let reachR = null, reachW = null; const crmMade = !!o && NCU().byCrm(o);
  if (crmMade && NCU().started() && s(o.kind) === 'lead_first_contact' && /@|\d{7}/.test(s(o.to)) && (await NCU().who([o.to])) === 'before') return true;   /* patch NEWONLY: nothing by itself to somebody we knew already */
  if (o && o.pid && CR().CARD_KIND[s(o.kind)] && !(o.meta && o.meta.reach)) {
    try {
      const d = await crmData(false), jp = findProject(d, o.pid), m0 = o.meta || {}, rk = s(o.kind) === 'payment_reminder' && m0.final === true ? 'past_due_final' : CR().CARD_KIND[s(o.kind)];   /* the last past-due step is important: it goes even to a portal customer */
      if (jp) {
        reachR = await CR().routeFor(d, jp, rk, { email: o.channel === 'sms' ? '' : o.to, phone: o.channel === 'sms' ? o.to : '', hand: !crmMade });
        reachW = CR().words(rk, { job: s(jp.name || o.jobName), number: s(m0.invoiceNumber), amount: m0.balance != null ? m0.balance : m0.amount, items: m0.items, review: m0.reviewUrl,
          text: o.channel === 'sms' ? htmlText(o.html) : '', pw: rk === 'portal_invite' ? pwSentence(starterFirst(d, jp)) : '' });
      }
    } catch (e) { reachR = null; }
    if (reachR && /^(portal|text)$/.test(reachR.route)) { try { if (await require('./_lib/davissend.js').byMail(o, await crmData(false))) reachR = reachW = null; } catch (e) {} }   /* patch DAVIS: certified payroll goes with this bill, so it goes by e-mail */
    if (reachR && reachR.route === 'none') { try { console.log('[portal] not queued (' + s(o.kind) + '): ' + reachR.why); } catch (e) {} return true; }
  }
  if (o && AM().isMoneyKind(o.kind) && o.channel !== 'sms' && !(reachR && /^(portal|text)$/.test(reachR.route)) && (o.pid || (o.meta && o.meta.customer))) {   /* patch APEMAILS */
    try { const d = await crmData(false), jp = o.pid ? findProject(d, o.pid) : null, cu = jp ? null : AM().custOf(d, null, o.meta && o.meta.customer); if (jp || cu) o = AM().addressItem(d, jp, o, cu); } catch (e) {}
  }
  if (o && s(o.kind) === 'draw_draft') { const dr = o.meta && o.meta.apply && o.meta.apply.data && o.meta.apply.data.invoice; if (dr && require('./_lib/invsend.js').rule().goesAlone(dr)) o = Object.assign({}, o, { meta: Object.assign({}, o.meta, { goesAlone: true }) }); }   /* patch INVRULE: from Feb 1 the invoice behind it is made and sent by itself */
  const now = new Date().toISOString();
  const steps = Array.isArray(o.steps) && o.steps.length && o.steps.every(function(x){ return x === 'admin'; }) ? ['admin'] : stepsFor(o.kind, o.pm);   /* patch WELCOMEAPPR: a card that is an admin's only */
  const item = { id: s(o.id), kind: o.kind, title: s(o.title), jobId: s(o.pid), jobName: s(o.jobName), pm: o.pm ? o.pm.name : '', pmEmail: o.pm ? o.pm.email : '', channel: o.channel || 'email',
    to: s(o.to), subject: s(o.subject), html: s(o.html), text: htmlText(o.html), attachments: o.attachments || [], steps: steps, step: steps[0], approvals: [],
    status: 'waiting', createdAt: now, updatedAt: now, meta: o.meta || {}, byCrm: crmMade };
  /* patch CARDSRC: who / what made this card — a person (o.madeBy / meta.by is a staff e-mail) or the automation by name */
  item.madeBy = o.madeBy && typeof o.madeBy === 'object' ? { kind: s(o.madeBy.kind) || 'automation', name: clip(o.madeBy.name, 80), auto: clip(o.madeBy.auto, 60), at: now }
    : (/@/.test(s((o.meta || {}).by)) ? { kind: 'person', name: s((o.meta || {}).byName) || s(o.meta.by), at: now } : { kind: 'automation', name: CS().AUTO_NAMES[s(o.kind)] || '', auto: s(o.kind), at: now });
  if (Array.isArray(o.toMore) && o.toMore.length) item.toMore = o.toMore.slice(0, 10);   /* patch APEMAILS: the other AP addresses */
  if (Array.isArray(o.cc) && o.cc.length) item.cc = o.cc.slice(0, 10);
  if (o.apAuto) item.apAuto = o.apAuto;
  if (o.officeOk === true) item.officeOk = true;   /* patch SOC: the marketing approval stage — the office may approve this one */
  if (o.mmOk === true) item.mmOk = true;
  if (o.pmEsc === true) item.pmEsc = true;   /* patch SUBCONTACT: at the PM step 24 h → the office (escalateDue) */   /* patch MM: the Marketing Manager may approve this one (stage 2+, not flagged, never paid ads) */
  if (Array.isArray(o.flags) && o.flags.length) item.flags = o.flags.slice(0, 8);
  /* patch ESTIN: every item carries its importance (✅ Approvals sorts urgent first, then the newest) */
  if (!item.priority) item.priority = /^(urgent|high|normal|low)$/.test(s(o.priority)) ? s(o.priority) : 'normal';
  if (!item.urgency) item.urgency = /^(urgent|high|normal|low)$/.test(s(o.urgency)) ? s(o.urgency) : item.priority;
  if (item.step === 'admin') item.adminSince = now;   /* patch AP4: when it reached the admin step */
  if (reachR) { try { CR().shapeItem(item, reachR, reachW, textHtml); } catch (e) {} }   /* patch CUSTREACH */
  if (item.byCrm && item.jobId && NCU().started()) { let d = null, jp = null; try { d = await crmData(false); jp = findProject(d, item.jobId); } catch (e) {} if (jp) await NCU().cardToPortal(item, d, jp); }   /* patch NEWONLY: a customer from before sees it on the portal page */
  /* patch APPRTRUST: who it is for (holder / chain), a click → no card, an Automatic kind → no card (logged; ↩ Undo while it waits) */
  let tp = null;
  if (!(Array.isArray(o.steps) && o.steps.length && o.steps.every(function(x){ return x === 'admin'; }))) { try { tp = await trustPlan(o, item); } catch (e) { try { console.log('[portal] trust plan: ' + clip(e && e.message || e, 160)); } catch (x) {} try { kvCache = null; tp = await trustPlan(o, item); } catch (e2) { tp = null; } } }
  if (tp) {
    AT().apply(item, tp, now);
    if (tp.direct === 'click') { const cb = tp.clickBy || o.clickBy || {}; item.byClick = { name: clip(s(cb.name), 80), email: low(cb.email), at: now }; if (tp.clickBy) item.byClick.entered = true; }   /* owner 12/17: + the person who entered it */
    else if (tp.direct === 'auto') item.trustAuto = { at: now };
  }
  let mine = false;
  const has = function(l){ return l.some(function(x){ return s(x.id) === item.id; }); };
  const r = await kvListUpdate(AQ_KEY, function(l){ mine = false; if (has(l) || removedTwin(l, item) /* patch BIDASK */) return null; mine = true; return { list: l.concat([item]), check: has }; });   /* the list may be read again: only the last look counts */
  if (r.ok && mine && !(tp && tp.direct) && item.status === 'waiting' && o.noTodo !== true /* patch MKTEITHER: posts have one bundled notice */) { try { await apprTodo(item); } catch (e) {} }   /* owner 12/17: one To-Do per waiting card */
  if (r.ok && mine && tp && tp.direct) {
    const by = tp.direct === 'click' ? (item.byClick.name || item.byClick.email) : 'Automatic (🤝 Trust)';
    const note = tp.direct === 'click' ? 'Sent by ' + by + ' (their own click — no approval needed)' : 'Automatic — trusted (Admin → ⚡ Automations → 🤝 Trust)';
    const me = tp.direct === 'click' ? { by: by, email: item.byClick.email, role: 'click', at: now, click: true } : null;
    try { await autoSendOne(item.id, null, Date.now(), { ok: function(x){ return x.status === 'waiting' && !!(x.byClick || x.trustAuto); }, note: note, rule: 'trust:' + tp.direct, me: me }); } catch (e) { try { console.log('[portal] trust run failed: ' + clip(e && e.message || e, 120)); } catch (x) {} }
  }
  return r.ok;
}
async function aqOpenFor(test){
  const cur = await kvListRead(AQ_KEY);
  return !!(cur && cur.list.some(function(x){ return (x.status === 'waiting' || x.status === 'sending' || x.status === 'removed' /* patch BIDASK: deleted by a person — not made again */) && test(x); }));
}
/* patch BIDASK: a card a person deleted is not made again by the CRM: the same kind, job, receiver, title and words (30 days). Anything new on it
   (another amount, other words) is a new card. A card made by a person's own click is never held back. */
function removedTwin(l, it){
  if (!it || !it.byCrm) return false; const cut = Date.now() - 30 * 864e5;
  return l.some(function(x){ return x && x.status === 'removed' && (Date.parse((x.removed || {}).at) || 0) > cut && s(x.kind) === s(it.kind) && s(x.jobId) === s(it.jobId) && low(x.to) === low(it.to) && s(x.title) === s(it.title) && s(x.text) === s(it.text)
    && JSON.stringify([(x.meta || {}).invoiceId, (x.meta || {}).amount, (x.meta || {}).balance, (x.meta || {}).leadId]) === JSON.stringify([(it.meta || {}).invoiceId, (it.meta || {}).amount, (it.meta || {}).balance, (it.meta || {}).leadId]); });
}
/* patch GOLIVE2 (owner 12/4: "nothing in past emails or texts … only from then on"): from the go-live cutoff, an approval card whose
   source record (meta.sourceAt — the invoice / estimate / job / request it is about) or the card itself (createdAt — a card queued
   during data-entry mode) is dated before the cutoff is never e-mailed or texted: it answers "Skipped: before go-live" and stays
   for a person to dismiss. A portal post still goes on the portal. Staff / sub / internal kinds are not customer messages. */
const GL_NOT_CUSTOMER = /^(announcement|portal_publish|portal_signup|preq_|sub_|bp_notice|refcredit|refgift|offer_letter|staff|payroll|f941|w9|coi|supplier|po_|vendor|lsa_|partner|applicant|prequal|bid|expense|datacheck|daily_plan|lien_deadline|admin)/;   /* staff, subs, suppliers, internal */
function glCustomerKind(item){ const k = s(item && item.kind); if (!k || GL_NOT_CUSTOMER.test(k) || s(item.channel) === 'crm') return false; try { if (mktLib().isMktKind(k)) return false; } catch (e) {} return true; }
function glSourceAt(item){ const m = (item && item.meta) || {}; return GL().earliest(item && item.createdAt, m.sourceAt); }
const GL_SKIP_SAY = 'Skipped: before go-live — it is about something dated before the go-live cutoff, so it is never e-mailed or texted (it stays in the portal and the CRM). Dismiss it.';
/* patch GOLIVE2 JANUARY: an approved January card → the message exactly as the automation made it (the person's edits to the
   text / subject / body applied), through the normal send path (pause.js: data-entry mode, 🔕, go-live guard, quiet hours) */
async function janReplay(item, now){
  const rp = item.meta.replay || {};
  if (rp.lk === 'sms') {
    const sid = s(process.env.TWILIO_ACCOUNT_SID), tok = s(process.env.TWILIO_AUTH_TOKEN);
    if (!sid || !tok) return { ok: false, error: 'Texting is not set up on Netlify.' };
    const q = new URLSearchParams(s(rp.body)), ph = phone10(q.get('To'));
    const SA = require('./_lib/smsalert.js');
    let opt = {}; try { opt = await SA._D.optouts(); } catch (e) {}
    if (ph && opt[ph]) return { ok: false, error: 'The customer texted STOP — not sent.' };
    let no = false; try { no = ph ? await SA._D.consentNo(ph) : false; } catch (e) {}
    if (no) return { ok: false, error: 'The customer declined texts — not sent.' };
    if (s(item.editedBy) && s(item.text)) q.set('Body', clip(s(item.text), 1500));
    const vet = s(item.kind) === 'jan_lead_qualify_text' && ph ? require('./_lib/leadvet.js') : null;   /* patch LEADVET: a lead's first text — still needed? then its 24 hours start when it arrived */
    if (vet) { const no1 = await vet.cardAsk(ph); if (no1) return { ok: false, expired: true, error: no1 }; }
    const r = await require('./_lib/custquiet.js').run('customer', function(){ return fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + tok).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: q.toString() }); }, vet ? { answer: true, vet: 1 } : janPass(item));
    if (pzHeld(r)) return { ok: false, paused: true, error: 'Data-entry mode is on — not sent.' };
    if (vet) { try { const h = require('./_lib/custquiet.js').heldOf(r), j = h ? {} : await r.clone().json(); await vet.cardSent(ph, { ok: !!r.ok, held: h, sid: r.ok && /^(SM|MM)/.test(s(j.sid)) && !limitSay(r) ? s(j.sid) : '', code: r.ok ? 0 : j.code }); } catch (e) {} }
    return r && r.ok ? { ok: true, via: 'text' } : { ok: false, error: limitSay(r) || 'The text did not go out (' + s(r && r.status) + ').' };
  }
  const key = s(process.env.RESEND_API_KEY); if (!key || mailOff()) return { ok: false, error: 'E-mail is not set up on Netlify (RESEND_API_KEY).' };
  let m = {}; try { m = JSON.parse(s(rp.body)); } catch (e) { return { ok: false, error: 'The saved message could not be read.' }; }
  if (s(item.editedBy)) { if (s(item.subject)) m.subject = s(item.subject); if (s(item.html)) m.html = s(item.html); }
  const r = await require('./_lib/custquiet.js').run('customer', function(){ return fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(m) }); }, janPass(item));
  if (pzHeld(r)) return { ok: false, paused: true, error: 'Data-entry mode is on — not sent.' };
  return r && r.ok ? { ok: true, via: 'email' } : { ok: false, error: limitSay(r) || 'The e-mail did not go out (' + s(r && r.status) + ').' };
}
/* APPRINBOX: an approved first-appointment welcome card (made while data-entry mode is on) passes data-entry mode for exactly that message, as the welcome itself did */
function janPass(item){ const id = s(item && item.meta && item.meta.apptWelcome); return id && s(item.meta.autoCard) === 'customer_welcome' ? { apptWelcome: id } : undefined; }
function limitSay(r){ const c = require('./_lib/personwall.js').capped(r); return c ? c.error : ''; }   /* patch PERSONWALL: "Not sent: daily limit reached" on the card */
function pzHeld(r){ try { return require('./_lib/pause.js').heldAnswer(r) || !!(r && r.headers && r.headers.get && s(r.headers.get('x-gc-golive')) === 'skipped'); } catch (e) { return false; } }
/* patch GOLIVE2: an approved customer text through the one Twilio path (smsalert.sendC, tag customer): STOP, declined texts and
   🔕 are checked here; quiet hours hold it to 7 AM (pause.js / custquiet). */
async function glCustText(item){
  const SA = require('./_lib/smsalert.js'), ph = phone10(item.to);
  if (!ph) return { ok: false, error: 'No good cell number to text.' };
  let opt = {}; try { opt = await SA._D.optouts(); } catch (e) {}
  if (opt[ph]) return { ok: false, error: 'The customer texted STOP — not sent.' };
  let no = false; try { no = await SA._D.consentNo(ph); } catch (e) {}
  if (no) return { ok: false, error: 'The customer declined texts — not sent.' };
  { const B = require('./_lib/subblock.js'); let hit = null; try { hit = B.phoneIn(await B.load(), ph); } catch (e) {} if (hit) return { ok: false, blocked: true, error: B.SAY_CUST }; }   /* patch SENTTRUTH */
  let co = null; try { co = await require('./_lib/contactpref.js').checkItem({ channel: 'sms', to: ph }); } catch (e) { co = null; }
  if (co) return { ok: false, contactOff: 'text', error: co.error };
  const body = clip(s(item.text).replace(/\s+/g, ' '), 900);
  let r; try { r = await SA.sendC(ph, body, 'customer', { kind: 'customer', pid: s(item.jobId) }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
  return r && r.ok ? { ok: true, via: 'text' } : { ok: false, error: 'The text did not go out (' + s((r && (r.why || r.status)) || 'no answer') + ').' };
}
/* patch CUSTREACH: send an approved card the way its customer is reached (meta.reach, set when it was queued) */
async function reachSend(item, now){
  const rc = item.meta.reach, k = CR().CARD_KIND[s(item.kind)] || s(item.kind);
  let res, token = '';
  if (rc.route === 'portal') res = await CR().postPortal(item.jobId, s(item.editedBy) && s(item.text) ? s(item.text) : (s(rc.post) || s(item.text)), k, item.id);
  else {
    let body = s(item.text);
    if (body.indexOf(LINK_PH) >= 0) { try { token = await createFor(item.jobId, 'approved: ' + item.kind); } catch (e) { return { ok: false, error: 'Could not make the portal link.' }; } body = body.split(LINK_PH).join(linkFor(null, token)); }
    res = await glCustText(Object.assign({}, item, { text: body }));
  }
  if (!res || !res.ok) return { ok: false, contactOff: res && res.contactOff, error: s(res && (res.error || res.why)) || 'Not sent.' };
  const m = item.meta || {}, via = rc.route === 'portal' ? 'portal' : 'text';
  try {   /* the same records the e-mail path keeps (the 15-day reminders follow a final invoice; the invite counts as sent) */
    if (item.kind === 'invoice' && m.isFinal && m.invoiceId) await fetch(sbUrl() + '/rest/v1/gc_portal_mail?on_conflict=invoice_id', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ invoice_id: s(m.invoiceId), project_id: s(item.jobId), first_sent_at: now, last_reminder_at: now, last_result: 'sent (' + via + ')' }) });
    if (item.kind === 'portal_link' && token) await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ sent_at: now, sent_via: via }) });
    if (item.kind === 'final_invoice' && m.invoiceId) await patchMail(m.invoiceId, { first_sent_at: now, last_reminder_at: now, last_result: 'sent (' + via + ')' });
    if (item.kind === 'final_reminder' && m.invoiceId) await patchMail(m.invoiceId, { reminders: num(m.reminders) || 1, last_reminder_at: now, last_result: 'reminded (' + via + ')' });
  } catch (e) {}
  return rc.route === 'portal' ? { ok: true, posted: true, via: 'portal', push: res.push || null } : { ok: true, via: 'text' };
}
async function aqSend(item, now){
  /* patch CARDSRC: hold words (HOLD / HOLD UNTIL … / DO NOT SEND / SEND AFTER <date>) in the invoice's notes or a file name — never sent while on hold */
  { const hd = await holdForItem(item); if (hd && hd.active) return { ok: false, held: true, hold: hd, error: holdSay(hd) }; }
  /* patch GOLIVE2 JANUARY: a time-sensitive card (an appointment notice, the 1-hour reminder) past its deadline is never sent late */
  const exp = Date.parse(s(item && item.meta && item.meta.expiresAt));
  if (isFinite(exp) && Date.parse(s(now) || new Date().toISOString()) >= exp) return { ok: false, expired: true, error: 'Expired — ' + (s(item.meta.expireWhy) || 'its time passed') + '. Not sent (never sent late).' };
  /* a send a person approved (or the Feb auto-approve) is never turned into a January card again */
  const go = function(){ return GL().approvedSend(function(){ return aqSend1(item, now); }); };
  /* patch WELCOMEAPPR (owner 12/15): an approved "Welcome to GrayCo" / portal-invite card made before January 8 → exactly its own send passes
     data-entry mode (pause.js welcomeApprPass checks the date and WELCOME_APPR_OFF); quiet hours, STOP and 🔕 still apply */
  if (item && item.meta && item.meta.welcomeAppr === true) return CQ().run(CQ().tag() || 'customer', go, { welcomeAppr: s(item.id) });
  return go();
}
/* patch WELCOMEAPPR item 4 (owner 12/15): while ⏸ data-entry mode is on, an approved card whose customer e-mail / text pause.js skipped is
   NOT "sent": it is kept as status 'scheduled' + pauseHeld ("Approved, but not sent") and, before January 8, closed on that day (_lib/newcust.js sweep); held later, it goes when
   the pause ends (releaseScheduled: the cust-release run, so 7 PM–7 AM still waits for 7 AM) — unless it is out of date by then
   (its deadline / appointment time passed → "expired, not sent"). A card that also posted in the portal is not held (the post is done;
   its e-mail / text part is not sent later). Only kinds are recorded, never an address or a phone number. */
const SD = require('./_lib/startday.js'), PAUSE_HELD_SAY = '✅ Approved, but not sent: messages to customers start ' + SD.LABEL + ' and nothing from before goes out. Send it again then if it is still needed';
const PAUSE_HELD_LATER = '✅ Approved — held (data-entry mode)';   /* data-entry mode switched on again after the start */
function pauseHeldSay(){ return NCU().started() ? PAUSE_HELD_LATER : PAUSE_HELD_SAY; }
async function aqSendHold(item, now){
  let P = null; try { P = require('./_lib/pause.js'); } catch (e) { P = null; }
  if (!P || typeof P.trackSkips !== 'function') return aqSend(item, now);
  /* patch NOMASS: a card an admin approved (not the automatic rule) is a person's click; one that joined the "same message to many" card says so */
  /* patch NEWONLY: made or approved before January 8 → never. By itself (self) and "the CRM made it, a person said OK" (made): new customers only */
  if (NCU().cardOld(item)) return { ok: false, expired: true, startOff: true, error: NCU().REASON };
  const bySelf = !!(item && (item.autoApproved || item.trustAuto)), nm = item && NCU().custCard(item) ? (bySelf ? { self: 1 } : NCU().byCrm(item, item) ? { made: 1 } : null) : null;
  const bx = await CQ().massBox(function(){ const go0 = function(){ return P.trackSkips(function(){ return aqSend(item, now); }); }, go = nm ? function(){ return CQ().run(CQ().tag() || null, go0, nm); } : go0; return item && (item.autoApproved || item.trustAuto) ? go() : CQ().byPerson(go); });
  const r = bx.result, sent = r.result || { ok: false, error: 'No answer.' };
  if (sent.ok) sent.went = r.went.indexOf('e-mail') > -1 ? 'e-mail' : r.went.length ? 'text' : sent.posted || sent.portalOnly ? 'portal' : '';   /* patch INVPAGESEND: how it really reached them; kept on the card */
  /* patch SENTFAIL: an invoice the "same message to many people" guard kept back is not sent: it waits for the ✋ card and says so (massSettle marks it when it went or was refused) */
  if (bx.held && sent.ok && !sent.went && item && MASS_INV.test(s(item.kind))) { const own = arr(bx.ids).filter(function(h){ return !h.dup; }).map(function(h){ return s(h.id); });
    return own.length ? { ok: false, capped: true, massHeld: own, retryAt: '', error: MASS_WAITS } : { ok: false, error: MASS_DUP }; }
  if (bx.held && sent.ok) sent.note = 'Not out yet: the same message was going to many people — it waits on the ✋ card in ✅ Approvals.';
  { const nb = r.skipped.map(s).filter(function(w){ return /^before: /.test(w); })[0], un = r.skipped.some(function(w){ return /customer list could not be read/.test(s(w)); });   /* patch NEWONLY */
    if (nb && (sent.posted || sent.portalOnly)) return Object.assign({}, sent, { pauseNote: 'On their portal page; no message went out (a customer from before ' + SD.LABEL + ').' });
    if (nb) return { ok: false, expired: true, startOff: true, error: 'Not sent: ' + nb.slice(8) + '. Still needed? Call, or send it yourself from the job.' };
    if (un && !sent.ok) return { ok: false, capped: true, retryAt: new Date(Date.now() + 600000).toISOString(), error: 'Not sent yet: the customer list could not be read. It is tried again.' }; }
  /* patch INVRULE: stopped by the daily limit of automatic messages per person (mailguard.js): not sent. It keeps its place and goes the next day; never "sent", no failed card */
  const cap = r.skipped.some(function(w){ return /daily limit/i.test(s(w)); });
  if (cap && (sent.posted || sent.portalOnly)) return Object.assign({}, sent, { pauseNote: 'Posted in the portal; no message went out (daily limit of automatic messages).' });
  if (cap) return { ok: false, capped: true, retryAt: capNext(Date.now()), error: CAP_SAY };
  if (!sent.ok || !r.skipped.length) return sent;
  if (sent.posted || sent.portalOnly) return Object.assign({}, sent, { pauseNote: 'Posted in the portal; its ' + r.skipped.join(' / ') + ' was not sent (data-entry mode).' });
  return { ok: false, pauseHeld: true, skipped: r.skipped, error: pauseHeldSay(), seen: await HC().snapNow(item) };
}
const CAP_SAY = 'Not sent yet: this customer already got the most automatic messages for one day. It goes tomorrow.';
/* the next day, 9 AM Memphis time */
function capNext(nowMs){ const d = new Date(new Date(nowMs + 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }) + 'T15:00:00Z'), h = +d.toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }); return new Date(d.getTime() + (9 - h) * 3600000).toISOString(); }
/* patch SENTFAIL */
const MASS_INV = /^(invoice|final_invoice)$/, MASS_WAITS = 'Waits in Approvals: many people get nearly the same e-mail. It goes when an admin or the office approves the ✋ card.', MASS_DUP = 'another e-mail to this customer already waits in Approvals (✋ card). Decide that one first';
/* what waited on a ✋ card: it went → its invoice card says sent; refused, dropped or failed → the reason. The customer's portal shows the invoice from then on; the CRM's own
   page marks the invoice (invsend.js). After every release run and right after a ✋ card is refused. */
async function massSettle(){
  const cur = await kvListRead(AQ_KEY), wait = cur ? cur.list.filter(function(x){ return x && x.status === 'scheduled' && Array.isArray(x.massHeld); }) : []; if (!wait.length) return 0;
  const items = await CQ().list(), D = {}; wait.forEach(function(x){
    const l = x.massHeld.map(function(id){ return items.find(function(y){ return s(y.id) === s(id); }); }), went = l.find(function(y){ return y && y.status === 'sent'; });
    if (went) D[s(x.id)] = { at: s(went.doneAt) || new Date().toISOString(), went: went.kind === 'sms' ? 'text' : 'e-mail' };
    else if (l.every(function(y){ return !y || /^(skipped|failed)$/.test(s(y.status)); })) { const y = l.find(Boolean); D[s(x.id)] = { no: !y ? 'it is no longer on the waiting list. Look in Sent by the CRM before you send it again' : s(y.error) === 'not approved' ? 'not approved in Approvals (✋ card)' : s(y.error) || 'it did not go' }; } });
  const ids = Object.keys(D); if (!ids.length) return 0; const now = new Date().toISOString();
  const r = await kvListUpdate(AQ_KEY, function(l){ let n = 0; l.forEach(function(x){ const d = x && D[s(x.id)]; if (!d || x.status !== 'scheduled' || !Array.isArray(x.massHeld)) return; n++;
      x.massWas = (x.massWas || []).concat(x.massHeld).slice(-40); ['massHeld', 'heldSay', 'cappedAt', 'releaseAt'].forEach(function(k){ delete x[k]; }); x.updatedAt = now;
      if (d.no) { x.status = 'rejected'; x.rejectedBy = 'Approvals'; x.rejectedAt = now; x.reason = d.no; } else { x.status = 'sent'; x.sentAt = d.at; x.sentBy = s((x.byClick || {}).name) || s(x.scheduledBy); x.went = d.went; }
      x.log = arr(x.log).concat([{ at: now, by: 'GrayCo', what: d.no ? 'Not sent: ' + d.no : 'Went out after the ✋ card was approved' }]).slice(-30); });
    return n ? { list: l, check: function(l2){ return ids.every(function(id){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !z || !Array.isArray(z.massHeld); }); } } : null; });
  if (!r || !r.ok) return 0;
  for (const x of wait) { const d = D[s(x.id)]; if (d && !d.no) { try { await require('./_lib/invsend.js').wentLate({ kvListUpdate: kvListUpdate, data: await crmData(true) }, s((x.meta || {}).invoiceId), x, d.at); } catch (e) {} } }
  return ids.length;
}
function capHoldOn(x, me, at, sent){
  if (sent.massHeld) { x.massHeld = sent.massHeld; x.heldSay = MASS_WAITS; } else delete x.massHeld;
  x.status = 'scheduled'; x.releaseAt = s(sent.retryAt); x.scheduledAt = s(x.scheduledAt) || at; x.scheduledBy = s(me && me.by) || s(x.scheduledBy) || 'GrayCo'; if (me && !x.scheduledMe) x.scheduledMe = me; x.lastError = ''; x.updatedAt = at;
  if (!x.cappedAt) x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: s(sent.error) || CAP_SAY }]).slice(-30); x.cappedAt = at;
}
/* patch NEWONLY: it never goes; the card stays in the list with the reason */
function startOffOn(x, say){ const at = new Date().toISOString(); x.status = 'expired'; x.startOff = true; x.expiredAt = at; x.updatedAt = at; x.note = say; x.lastError = ''; ['pauseHeld', 'pauseHeld0', 'heldSay', 'releaseAt', 'cappedAt'].forEach(function(k){ delete x[k]; }); x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: say }]).slice(-30); }
function pauseHoldOn(x, me, at, seen){
  if (seen && (me || !x.seen)) x.seen = seen;   /* HELDCHECK: what was approved */
  let ends = ''; try { ends = new Date(require('./_lib/pause.js').ENDS_AT).toISOString(); } catch (e) { ends = new Date(SD.START).toISOString(); }
  x.status = 'scheduled'; x.pauseHeld = true; x.releaseAt = ends; x.heldSay = pauseHeldSay();
  x.scheduledAt = x.scheduledAt && x.pauseHeld0 ? x.scheduledAt : at; x.pauseHeld0 = true;
  x.scheduledBy = s(me && me.by) || s(x.scheduledBy) || 'GrayCo'; if (me) x.scheduledMe = me;
  x.lastError = ''; x.updatedAt = at;
  x.log = arr(x.log).concat([{ at: at, by: s(me && me.by) || 'GrayCo', what: pauseHeldSay() + (NCU().started() ? ' — goes out when data-entry mode ends (customers: 9 AM–5 PM, a few minutes apart)' : '') }]).slice(-30);
}
/* out of date by the time the pause ends: its deadline (meta.expiresAt) or an appointment time it is about has passed */
function pauseStale(item, nowMs){
  const m = (item && item.meta) || {};
  const ts = [m.expiresAt, m.apptAt, m.apptStart, m.startAt].map(function(v){ return Date.parse(s(v)); }).concat([Number(m.apptStartMs), Number(m.startMs)]).filter(function(v){ return isFinite(v) && v > 0; });
  return ts.some(function(v){ return v <= nowMs; }) ? (s(m.expireWhy) || 'its time passed while it was held') : '';
}
async function aqSend1(item, now){
  if (!item || !glCustomerKind(item)) return aqSend0(item, now);
  const G = GL(); try { await G.loadCutoff(); } catch (e) {}
  const src = glSourceAt(item);
  /* patch WELCOMEAPPR item 4: a card a person approved that only data-entry mode held is released as approved — the go-live "from the past"
     rule does not turn it down (its deadline / appointment time is checked instead: pauseStale) */
  if ((item.pauseHeld === true && item._pauseRelease === true) || item.wasHeld === true) return aqSend0(item, now);   /* HELDCHECK: + one that came back from the hold and a person said yes to again */
  if (!NCU().byCrm(item, item)) return aqSend0(item, now);   /* patch NEWONLY: a person's own Send goes, whatever day its paper is from; what was approved before January 8 never does (aqSendHold) */
  if (G.isOld(src)) {
    try { console.log('[portal] skipped: before go-live — ' + s(item.kind) + ' ' + s(item.id)); } catch (e) {}
    if (AUTAI_POST[item.kind]) { const pr = await autaiPost(item, now); return pr.ok ? { ok: true, posted: true, skipped: 'before go-live (posted in the portal only)' } : pr; }
    return { ok: false, beforeGoLive: true, error: GL_SKIP_SAY };
  }
  return G.withSource(src, function(){ return aqSend0(item, now); }, s(item.kind));
}
async function aqSend0(item, now){
  if (item && s(item.kind) === 'mass_hold') { const n = await CQ().massApprove(s((item.meta || {}).mass)); return { ok: true, sent: false, recorded: true, note: n ? n + ' message' + (n === 1 ? ' goes' : 's go') + ' out one after another (customers 9 AM–5 PM).' : 'Nothing was waiting any more.' }; }   /* patch NOMASS */
  if (item && /^(pay_draft|pay_week|clockout_review)$/.test(s(item.kind))) return require('./_lib/payreview-srv.js').onApproved(item, now);   /* patch PAYREVIEW: the payroll draft / a clock-out check — nothing is sent */
  let poPaper = null;   /* patch POPAPER: an approved supplier PO goes with its PDF (blank qty / already sent → refused, nothing sent) */
  if (item && s(item.kind) === 'supplier_po') { poPaper = await require('./_lib/po-send.js').before(exports._core, item); if (!poPaper.ok) return poPaper; if (poPaper.skip) poPaper = null; else if (poPaper.html) { item.html = poPaper.html; item.subject = poPaper.subject; } }
  if (item && /^(draw_draft|record_fix|dup_review)$/.test(s(item.kind))) return require('./_lib/srvapply.js').onApproved(item, now);   /* patch NODUPES: 🔗 Merge on a possible-duplicate card — the CRM page merges it (op dup_merge) */
   /* patch SRVJOBS: an approved record change — the CRM page applies it, nothing is sent */
  if (item && s(item.kind) === 'design_style') return require('./_lib/designstyles.js').onApproved(exports._core, item);   /* patch ROOMDESIGN: ✅ = customers see this style now — nothing is sent */
  if (item && s(item.kind) === 'pchoice_submit') return require('./_lib/portalchoices.js').onApproved(item, now);   /* patch PORTALCHOICES: ✅ = lock the customer's submitted choices — nothing is sent */
  if (item && /^code_watch/.test(s(item.kind))) return { ok: true, sent: false, recorded: true, note: 'Reviewed — nothing is sent; confirm new values in 📘 ⚙ Code profiles (calculators change only then).' };   /* patch ELECCALC: the monthly code-page watch card */
  if (item && s(item.kind) === 'bid_review') return require('./_lib/bidreview.js').onApproved(item, now);   /* patch BIDPDF2: ✅ Include a bid with no PDF — nothing is sent to anyone */
  if (item && s(item.kind) === 'welcome_text') return require('./_lib/welcome.js').cardSend(item, s((arr(item.approvals).slice(-1)[0] || {}).by) || 'Approvals');   /* patch WELCOMEAUTO (owner 12/21): Send on a held "Welcome texts" card → that welcome, once */
  if (item && item.meta && (item.meta.january === true || item.meta.autoCard) && item.meta.replay) return janReplay(item, now);   /* patch GOLIVE2 JANUARY; APPRINBOX: the always-card customer messages */
  /* patch OWNERDEC C: the person's e-mail / texts are switched off on the customer (_lib/contactpref.js) → not sent, says why
     patch GOLIVE2: never for a portal-only item — 🔕 stops e-mail / text, never the portal (a portal post is posted; its e-mail
     part, if any, is refused below / by pause.js) */
  if (item && s(item.channel) !== 'portal' && !AUTAI_POST[s(item.kind)] && !/^(portal_publish|sub_contact|preq_)/.test(s(item.kind))) { let co = null; try { co = await require('./_lib/contactpref.js').checkItem(item); } catch (e) { co = null; } if (co) return { ok: false, contactOff: co.contactOff, error: co.error }; }
  if (item && item.jobId && JA.KIND_KEY[s(item.kind)]) {   /* patch JA: approved after the job turned it off: it does not go out */
    let d = null; try { d = await crmData(false); } catch (e) {}
    const jp = d && findProject(d, item.jobId), k = jp ? JA.blockedKind(jp, item.kind, jaAdmin(d)) : '';
    if (k) return { ok: false, off: k, error: 'Turned off for this job (⚙ Automations) — not sent. Turn it back on on the job to send it.' };
  }
  if (s(item.kind) === 'autoemail' && !(((item.meta || {}).reach || {}).only === true && s(item.channel) === 'portal')) return require('./_lib/autoemail.js').onApproved(item, now);   /* patch APPRSEND: ✉️ Auto e-mails — from the person (Gmail), every guard */
  if (s(item.kind) === 'portal_publish') return gateOnApproved(item, now);
  if (s(item.kind) === 'portal_signup') return require('./portal-access.js')._signup.onApproved(item, now);   /* patch PORTALSIGNUP: approved → the person may open that job; their "you are connected" e-mail */
  if (/^preq_/.test(s(item.kind))) return require('./_lib/portalreq.js').onApproved(item, now);   /* patch PORTALREQ: a reply / "not possible" note shows in the customer's My requests (no e-mail) */
  if (s(item.kind) === 'sub_contact') return subcLib().onApproved(exports._core, item, now);   /* patch SUBCONTACT: the "Your crew" card — no e-mail */   /* patch PORTALGATE: approved → it shows in the portal (no e-mail) */
  if (mktLib().isMktKind(item.kind)) return mktLib().onApproved(item);
  if (s(item.kind) === 'bp_notice') return require('./_lib/bp-notice.js').onApproved(item, now);
  if (s(item.kind) === 'sub_autoinvite') return require('./_lib/subgroups.js').onApproved(item, now);   /* patch SUBGROUPS2: "Auto-invite N subs to <job>" → the existing invite path */   /* patch SYS2: a bid-job addendum / update to the invited subs */
  if (/^gcp_/.test(s(item.kind))) return require('./_lib/gcp.js').onApproved(item, now);   /* patch GCP: GC pay apps / change orders / company COI / inspection offers */
  if (s(item.kind) === 'sub_lien_request') return require('./_lib/lien.js').onApproved(item, now);   /* patch AUTO-LIEN: the first lien-waiver request to a sub */
  if (s(item.kind) === 'sub_sign_request') return require('./_lib/subsign.js').onApproved(item, now);   /* patch PORTALDOCS2: the first paper-to-sign e-mail to a sub (its button opens the portal) */
  if (item.kind === 'refcredit' || item.kind === 'refgift') return require('./_lib/referral.js').onApproved(item, now);   /* patch REF: approved → credit on the member's balance / a one-time gift code (only its hash kept) */
  if (item.kind === 'warranty_check') return require('./_lib/care11.js').onApproved(item, now);   /* patch AUTO11: warranty check-up offers, one e-mail each from news@ */
  if (item.kind === 'cneeds_remind') { try { await require('./_lib/care11.js').needsApproved(item); } catch (e) {} }   /* patch AUTO11: the first "We need from you" reminder was approved — it goes out below; day 7 then goes by itself */
  if (item.kind === 'winback') return require('./_lib/winback.js').onApproved(item, now);   /* patch AUTO6: lost-lead check-ins, one e-mail each from news@ */   /* patch MKT: approved → posts / sends at its time (mkt-scheduled.js) */
  if (item.kind === 'maint_invoice') return require('./portal-plus.js').maintInvoiceSend(item, now);   /* patch X9: the yearly maintenance-plan invoice, with its PDF */
  /* patch DAVIS (owner 12/23): a Davis-Bacon job's bill takes its certified payroll along; a missing week waits for a person's choice */
  const dvP = await require('./_lib/davissend.js').attach(item, item && item.meta && item.meta.reach && CR().CARD_KIND[s(item.kind)] ? item.meta.reach.route : ''); if (dvP && !dvP.ok) return dvP;
  /* patch CUSTREACH: a card shaped for the portal (active customer) or for a text goes that way — never e-mailed */
  if (item && item.meta && item.meta.reach && /^(portal|text)$/.test(s(item.meta.reach.route)) && (CR().CARD_KIND[s(item.kind)] || item.meta.reach.only === true)) return reachSend(item, now);   /* .only: patch NEWONLY */
  /* patch AUTAI: a weekly update / a voice note's portal post goes on the customer's portal page when approved
     (then its e-mail, if it has one); a staff announcement goes to the company messages */
  if (AUTAI_POST[item.kind]) { const pr = await autaiPost(item, now); if (!pr.ok) return pr;
    if (item.kind === 'weekly_update') return { ok: true, posted: true, portalOnly: true };   /* patch GOLIVE2: the weekly update is portal only — never e-mailed or texted */
    if (item.channel === 'portal') { await autaiText(item); return { ok: true, posted: true }; }
    let co = null; try { co = await require('./_lib/contactpref.js').checkItem(item); } catch (e) { co = null; }
    if (co) return { ok: true, posted: true, contactOff: co.contactOff, note: 'Posted in the portal; ' + co.error }; }   /* patch GOLIVE2: 🔕 — the portal still updates */
  if (item.kind === 'announcement') return autaiAnnounce(item, now);
  if (item.kind === 'anniversary') {   /* patch AUTO7: the one-year note goes from news@ with the unsubscribe footer */
    let h = s(item.html); try { h = await require('./_lib/brand.js').shellFor(h, { email: item.pmEmail, name: item.pm }); } catch (e) {}
    const nr = await newsLib().sendNews({ to: item.to, subject: item.subject, html: h });
    return nr.ok ? (nr.skipped ? { ok: true, skipped: nr.skipped } : { ok: true }) : { ok: false, error: nr.error || 'The e-mail did not go out (' + (nr.status || 'no answer') + ').' };
  }
  if (item.channel === 'sms' && item.kind === 'portal_docs') return dsShareSendText(item);   /* patch DOCSHARE: the hand-picked "tell the customer" text */
  if (item.channel === 'sms' && item.kind === 'thank_you') return glCustText(item);   /* patch GOLIVE2: the thank-you text goes from the GrayCo number (Twilio) */
  if (item.channel === 'sms') { const t = await sendText(item.to, item.text); return t.ok ? { ok: true } : { ok: false, error: 'Texting is not set up yet (' + (t.skipped || 'no provider') + ').' }; }
  if (!s(process.env.RESEND_API_KEY)) return { ok: false, error: 'E-mail is not set up on Netlify (RESEND_API_KEY).' };
  if (mailOff()) return { ok: false, error: 'E-mail is switched off (PORTAL_MAIL_OFF).' };
  let html = s(item.html), token = '';
  if (html.indexOf(LINK_PH) >= 0) {
    html = withPwLine(html, await firstForPid(item.jobId));   /* patch CUSTPORTAL: the starter password, plainly */
    try { token = await createFor(item.jobId, 'approved: ' + item.kind); } catch (e) { return { ok: false, error: 'Could not make the portal link.' }; }
    html = html.split(LINK_PH).join(esc(linkFor(null, token)));
  }
  if (item.channel !== 'sms') { try { html = await require('./_lib/brand.js').shellFor(html, isMoneyKind(item.kind) ? { email: billingEmail(), name: 'GrayCo Billing' } : { email: item.pmEmail, name: item.pm }); } catch (e) {} }   /* patch BILL: money mail signs as Billing */   /* patch AUT2: the GrayCo shell + the PM's signature */
  let from = (isMoneyKind(item.kind) || /final|invoice|pay_app/.test(item.kind)) ? billingFrom()   /* patch BILL */
    : (/thank_you|lead|offer_letter/.test(item.kind) ? 'GrayCo Construction Services <office@grayco-cs.com>' : 'GrayCo Construction Services Portal <portal@grayco-cs.com>');
  /* patch AUTO5: a signature request / an estimate follow-up goes out from the job's PM (replies go to the PM) */
  if (!isMoneyKind(item.kind) && item.meta && item.meta.fromPm === true && /^[^@\s<>"]+@grayco-cs\.com$/i.test(s(item.pmEmail)) && !/^office@/i.test(s(item.pmEmail))) from = s(item.pm).replace(/[<>"]/g, '') + ' \u2014 GrayCo Construction Services <' + low(item.pmEmail) + '>';
  let subj = item.subject; if (item.jobId) { try { const dj = await crmData(false); subj = withJob(subj, findProject(dj, item.jobId)); } catch (e) {} }
  const payload = { from: from, reply_to: replyToFor(item.pmEmail, item.kind), to: [item.to], subject: subj, html: html };
  if (item.jobId) { try { const dj = await crmData(false), pj = findProject(dj, item.jobId), CB = require('./_lib/cobrand.js'); CB.apply(payload, CB.info(pj, dj.gc_companies)); } catch (e) {} }   /* patch COTRAIN: a Mitigation / Environmental job's e-mail is that company's (sender, subject, logo, "check made out to") */
  if (Array.isArray(item.cc) && item.cc.length) payload.cc = item.cc.slice(0, 5);   /* patch AP2: an approver's CC */
  if (Array.isArray(item.toMore) && item.toMore.length) payload.to = [item.to].concat(item.toMore).filter(Boolean);   /* patch APEMAILS */
  if (AM().isMoneyKind(item.kind) && (item.jobId || (item.meta && item.meta.customer))) {   /* patch APEMAILS: a removed address never goes */
    let am = null; try { const dj = await crmData(false), pj = item.jobId ? findProject(dj, item.jobId) : null, cu = pj ? null : AM().custOf(dj, null, item.meta.customer); if (pj || cu) am = AM().atSend(dj, pj, item, cu); } catch (e) {}
    if (am) { if (!am.to.length) return { ok: false, error: 'No address left to send to (removed from the customer) — type one in "To".' }; payload.to = am.to; if (am.cc.length) payload.cc = am.cc; else delete payload.cc; }
  }
  if (item.jobId) { try { const dj = await crmData(false), pj = findProject(dj, item.jobId), TM = require('./_lib/portalteam.js');   /* patch PORTALTEAM: the customer's coworkers / household who turned "Notify me" on */
    if (pj && TM.custKeys(pj, TM.custOf(pj, dj.customers)).some(function(k){ return k === 'cu:e:' + low(item.to); })) { const cc = (await TM.notifyList(TM.custKeys(pj, TM.custOf(pj, dj.customers)))).filter(function(e){ return e !== low(item.to); }); if (cc.length) payload.cc = (payload.cc || []).concat(cc).slice(0, 10); } } catch (e) {} }
  /* patch AP2: the invoice PDF, made fresh from the CRM's record, goes with the e-mail */
  const pdfs = (item.attachments || []).filter(function(a){ return a && a.kind === 'pdf' && a.invoiceId; });
  if (pdfs.length) {
    try {
      const data = await crmData(true);
      payload.attachments = pdfs.map(function(a){
        const ij = invoiceAndJob(data, a.invoiceId); if (!ij) throw new Error('invoice ' + a.invoiceId + ' not found');
        const att = require('./_lib/invoice-view.js').attachment(invoiceView(data, ij.p, ij.r));   /* patch CUSTPORTAL: the CRM's invoice, as the CRM attaches it */
        return { filename: att.filename, content: att.content };
      });
    } catch (e) { return { ok: false, error: 'Could not make the invoice PDF (' + clip(e && e.message || e, 80) + ').' }; }
  }
  if (poPaper && poPaper.att) payload.attachments = (payload.attachments || []).concat([poPaper.att]);   /* patch POPAPER: the PO PDF (supplier copy) */
  /* patch W9AUTO: GrayCo's signed W-9, dated the day it goes out (_lib/w9auto.js) */
  if ((item.attachments || []).some(function(a){ return a && a.kind === 'w9dated'; })) {
    try { payload.attachments = (payload.attachments || []).concat([await require('./_lib/w9auto.js').attachment()]); }
    catch (e) { return { ok: false, error: 'Could not attach GrayCo\u2019s W-9 (' + clip(e && e.message || e, 120) + ').' }; }
  }
  /* patch AUTO8: a stored PDF (a pay application, an offer letter) goes with the e-mail, read from the private file storage */
  const stored = (item.attachments || []).filter(function(a){ return a && a.kind === 'file' && refPath(a.ref); }).slice(0, 3);
  if (stored.length) {
    try {
      const more = [];
      for (const a of stored) {
        const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + refPath(a.ref), { headers: keyHeaders(svcKey()) });
        if (!r.ok) throw new Error('file ' + r.status);
        more.push({ filename: clip(a.name || 'document.pdf', 120).replace(/[^\w .()#-]+/g, '-'), content: Buffer.from(await r.arrayBuffer()).toString('base64') });
      }
      payload.attachments = (payload.attachments || []).concat(more);
    } catch (e) { return { ok: false, error: 'Could not attach the PDF (' + clip(e && e.message || e, 80) + ').' }; }
  }
  /* patch AP2: the thank-you comes from news@ with the newsletter part, the unsubscribe footer and the
     List-Unsubscribe headers — unless the customer unsubscribed (or the list cannot be read): then it is a
     plain thank-you from office@ with no newsletter part */
  if (item.kind === 'thank_you') {
    const N = newsLib();
    let off = true; try { off = await N.isUnsubscribed(item.to); } catch (e) { off = true; }
    if (!off) {
      payload.from = N.NEWS_FROM; payload.reply_to = N.REPLY_TO;
      payload.html = html + thankYouNewsBlock() + N.footerHtml(item.to);
      payload.headers = N.listHeaders(item.to);
    }
  }
  if (dvP && dvP.files.length) { payload.attachments = (payload.attachments || []).concat(dvP.files); if (dvP.cc && payload.to.concat(payload.cc || []).map(low).indexOf(dvP.cc) < 0) payload.cc = (payload.cc || []).concat([dvP.cc]); }   /* patch DAVIS */
  let res, blk = false;   /* patch SENTTRUTH: every address of it is on the blocked subs list (that guard answers like the mail company): nothing left, so it is not "sent" */
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload) });
    blk = require('./_lib/subblock.js').blockedAnswer(r);
    res = { ok: r.ok, status: r.status, left: await require('./_lib/davissend.js').left(r) };
  } catch (e) { res = { ok: false }; }
  if (!res.ok) return { ok: false, error: 'The e-mail did not go out (' + (res.status || 'no answer') + ').' };
  if (dvP && res.left) { try { await require('./_lib/davissend.js').done(item, dvP, payload.to.concat(payload.cc || [])); } catch (e) {} }   /* patch DAVIS: marked sent, never added again */
  if (item.meta && item.meta.reach && item.meta.reach.alsoText && s(item.meta.reach.alsoText.to)) {   /* patch CUSTREACH: Text + E-mail — the short text too */
    try { const at = item.meta.reach.alsoText; let body = s(at.text); if (body.indexOf(LINK_PH) >= 0) { let tk = token; if (!tk) { try { tk = await createFor(item.jobId, 'approved: ' + item.kind); } catch (e) {} } body = body.split(LINK_PH).join(tk ? linkFor(null, tk) : PORTAL_HOST); }
      const tr = await glCustText(Object.assign({}, item, { to: at.to, text: body })); item.meta.reach.textResult = tr.ok ? 'sent' : s(tr.error); if (tr.ok) blk = false; } catch (e) {}
  }
  if (blk) return { ok: false, blocked: true, error: require('./_lib/subblock.js').SAY_CUST };
  if (AUTAI_POST[item.kind]) await autaiText(item);   /* patch AUTAI: the job's text switch */
  const m = item.meta || {};
  try {   /* patch AP2: a FINAL invoice e-mailed this way is the first final-invoice e-mail: the 15-day reminders follow */
    if (item.kind === 'invoice' && m.isFinal && m.invoiceId) await fetch(sbUrl() + '/rest/v1/gc_portal_mail?on_conflict=invoice_id', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ invoice_id: s(m.invoiceId), project_id: s(item.jobId), first_sent_at: now, last_reminder_at: now, last_result: 'sent' }) });
  } catch (e) {}
  try {
    if (item.kind === 'portal_link' && token) await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ sent_at: now, sent_via: 'email' }) });
    if (item.kind === 'portal_docs' && m.batch) await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + encodeURIComponent(m.batch), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: 'emailed' }) });
    if (item.kind === 'final_invoice' && m.invoiceId) await patchMail(m.invoiceId, { first_sent_at: now, last_reminder_at: now, last_result: 'sent' });
    if (item.kind === 'final_reminder' && m.invoiceId) await patchMail(m.invoiceId, { reminders: num(m.reminders) || 1, last_reminder_at: now, last_result: 'reminded' });
  } catch (e) {}
  if (poPaper) { try { await require('./_lib/po-send.js').after(exports._core, item, now, poPaper); } catch (e) {} }   /* patch POPAPER: PO → sent, its PDF kept for the job's documents */
  return { ok: true };
}
/* patch AP2: an approver's edits (To, CC, subject, body / text message), recorded with who and when */
const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;
function ccList(v){ return (Array.isArray(v) ? v : s(v).split(/[,;\s]+/)).map(function(x){ return low(x); }).filter(Boolean); }
function editProblem(edit){
  if (!edit) return '';
  if (edit.to != null && s(edit.to) && AM().split(edit.to).length > 1) {   /* patch APEMAILS: several To (accounts payable) */
    const tl = AM().split(edit.to), bad = tl.filter(function(e){ return !EMAIL_RE.test(e); });
    if (bad.length) return 'To: ' + bad[0] + ' does not look right.'; if (tl.length > 10) return 'At most 10 "To" addresses.';
  } else if (edit.to != null && s(edit.to) && !EMAIL_RE.test(s(edit.to)) && !/^\+?[0-9 ()-]{7,20}$/.test(s(edit.to))) return 'The "To" address does not look right.';
  if (edit.cc != null) { const bad = ccList(edit.cc).filter(function(e){ return !EMAIL_RE.test(e); }); if (bad.length) return 'CC: ' + bad[0] + ' does not look right.'; if (ccList(edit.cc).length > 5) return 'At most 5 CC addresses.'; }
  return '';
}
function applyEdit(x, edit, me){
  const ch = [];
  if (edit.to != null && s(edit.to)) {   /* patch APEMAILS: the first To, the rest in toMore */
    const tl = x.channel === 'sms' ? [s(edit.to)] : AM().split(edit.to), cur = [s(x.to)].concat(x.toMore || []).filter(Boolean).map(low).join(',');
    if (tl.map(low).join(',') !== cur) { x.to = clip(tl[0] || edit.to, 200); if (tl.length > 1) x.toMore = tl.slice(1, 10).map(low); else delete x.toMore; ch.push('to'); }
  }
  if (edit.cc != null) { const cc = ccList(edit.cc); if (JSON.stringify(cc) !== JSON.stringify(x.cc || [])) { x.cc = cc; ch.push('cc'); } }
  if (s(edit.subject) && s(edit.subject) !== s(x.subject)) { x.subject = clip(edit.subject, 200); ch.push('subject'); }
  if (s(edit.text) && String(edit.text) !== String(x.text)) {
    let tx = String(edit.text).slice(0, 8000);
    if (x.channel !== 'sms' && String(x.html || '').indexOf(LINK_PH) >= 0 && tx.indexOf(LINK_PH) < 0) tx += '\n\n' + LINK_PH;
    x.text = tx; if (x.channel !== 'sms') x.html = textHtml(tx); ch.push(x.channel === 'sms' ? 'message' : 'body');
  }
  x.editedBy = me.by; x.editedEmail = me.email; x.editedAt = me.at;
  x.edits = (x.edits || []).concat([{ by: me.by, email: me.email, at: me.at, step: x.step, fields: ch }]).slice(-20);
  return ch;
}
/* patch ESTIN: a supplier's purchase order (drafted after the estimate / contract was signed) waits here for the PM.
   The address must be a supplier on the Vendors list (never the customer, never one the page made up). */
async function supplierPoQueue(body, who){
  const pid = s(body.projectId), poId = clip(body.poId, 90).replace(/[^A-Za-z0-9_.:-]/g, '');
  if (!pid || !poId) return { status: 400, out: { ok: false, error: 'A job and a PO are needed.' } };
  const data = await crmData(true); const p = findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
  const to = low(body.to);
  if (!/^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(to)) return { status: 200, out: { ok: false, noEmail: true, error: 'No e-mail for this supplier — add it in Vendors.' } };
  if (to === low(p.clientEmail || p.customerEmail || p.email)) return { status: 400, out: { ok: false, error: 'That is the customer, not a supplier.' } };
  let vend = []; try { const v = await kvRead(['vendors', 'subs']); vend = arr(v.vendors).concat(arr(v.subs)); } catch (e) {}
  if (!vend.some(function(x){ return [x.email, x.orderEmail, x.contactEmail].some(function(e){ return low(e) === to; }); })) return { status: 400, out: { ok: false, error: 'That address is not on the Vendors list.' } };
  const qid = 'appr_supplier_po_' + pid + '_' + poId;
  const ok = await queueApproval({ clickBy: (who && !who.server && (who.email || who.name)) ? { name: s(who.name), email: s(who.email) } : undefined, id: qid, kind: 'supplier_po', title: clip(body.title, 120) || ('\uD83D\uDE9A Purchase order \u2014 ' + clip(body.supplier, 60)), pid: pid, jobName: p.name, pm: pmOf(data, p), to: to,
    subject: clip(body.subject, 200) || 'Purchase order', html: String(body.html || '').slice(0, 60000), attachments: [], priority: body.priority,
    meta: { by: who.email, poId: poId, supplier: clip(body.supplier, 80), fromPm: true } });
  return { status: ok ? 200 : 502, out: { ok: !!ok, id: qid, queued: !!ok } };
}
/* APPRNOSEND: (owner 11/16: "would like to approve here AND NOT SEND TOO") — "✅ Approve — don't send" on every approval that
   would send something to a customer / sub / GC. The same door as ✅ Approve (op 'approve' + noSend: true), so the same people may
   use it (the checks above already ran). At the LAST step: the item is closed as approved — status 'recorded', noSend: true,
   sentNote "approved without sending — <who>, <when>", the approval (who / role / when / device) kept on it — and aqSend is NEVER
   called, now or later: a recorded item is final (nothing re-queues it, the 7 AM release and data-entry mode never touch it; when
   data-entry mode ends nothing is sent afterwards). A final invoice's mail row is stamped 'approved without sending' (first_sent_at
   = now): it counts as issued and the 15-day reminders never start (runReminders skips it). Before the last step (a money paper
   the PM approves first): it goes on to the next approver like ✅ Approve, with the PM's "don't send" noted (noSendAsk); the last
   approver decides. Not offered where approving IS the action, not a message (put in portal, "Your crew" card, portal replies,
   marketing posts, staff announcements, referral credits). */
const NOSEND_NO = /^(portal_publish|sub_contact|announcement|refcredit|refgift|bid_review|design_style)$|^preq_/;   /* patch BIDPDF2: + bid_review (Include / Don't include only) */
function noSendOk(it){ const k = s(it && it.kind); return !!k && !NOSEND_NO.test(k) && !mktLib().isMktKind(k); }
function nsWhen(iso){ try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso); } }
/* patch APPRCLEAR (owner 12/9, Owner 2's screen: "I already cleared these this is in nicks"): ONE decision closes an approval for
   everyone. An item that is no longer waiting is final here (every decision op re-checks status 'waiting' inside the list update,
   so a second tap, a stale card or a replayed decision never sends twice); its answer says who handled it and when (out.already),
   and the copies the 24-hour escalation made (the office To-Do "appr_esc_<id>", the gc_appr_notices lines) are closed with it. */
function apprDecidedInfo(x){
  if (!x || x.status === 'waiting') return null;
  const ap = (Array.isArray(x.approvals) ? x.approvals : []).slice(-1)[0] || {};
  const st = s(x.status);
  const by = st === 'sent' ? s(x.sentBy) || s(ap.by) : st === 'rejected' ? s(x.rejectedBy) : st === 'recorded' ? s(x.noSendBy) || s(x.recordedBy) || s(ap.by)
    : st === 'scheduled' ? s(x.scheduledBy) || s(ap.by) : st === 'removed' ? s((x.removed || {}).by) /* patch BIDASK */ : s(ap.by);
  const at = st === 'removed' ? s((x.removed || {}).at) : st === 'sent' ? s(x.sentAt) : st === 'rejected' ? s(x.rejectedAt) : st === 'recorded' ? s(x.noSendAt) || s(x.recordedAt) : st === 'scheduled' ? s(x.scheduledAt) : '';
  return { status: st, by: by, role: s(ap.role), at: at || s(ap.at) || s(x.updatedAt), waits: Array.isArray(x.massHeld), pauseHeld: x.pauseHeld === true && st === 'scheduled', cust: cqCust(x) };
}
function apprAlreadySay(d){
  if (!d) return '';
  const what = d.status === 'rejected' ? 'not approved' : d.status === 'recorded' ? 'approved without sending' : d.status === 'scheduled' ? (d.waits ? 'not sent yet, it waits on the ✋ card' : d.pauseHeld ? 'approved, not sent (messages to customers start ' + SD.LABEL + ')' : (d.cust ? 'approved (goes out from 9:00 AM)' : 'approved (goes out at 7:00 AM)')) : d.status === 'expired' ? 'expired, not sent' : d.status === 'removed' ? 'deleted from the list, nothing was sent' /* patch BIDASK */ : d.status === 'sending' ? 'being sent' : d.status === 'sent' ? 'approved and sent' : s(d.status);
  return 'Already handled' + (d.by ? ' by ' + d.by + (d.role && d.role !== 'auto' ? ' (' + d.role + ')' : '') : '') + (d.at ? ' at ' + nsWhen(d.at) : '') + ' — ' + what + '.';
}
/* the escalation's copies of decided items: the office To-Do done, the notices marked closed (one write each, only when something is open) */
/* owner 12/17: "approvals are mainly for automatic things … out into my To-Dos" — a waiting card is also ONE To-Do for whoever may
   approve it (the job's chain, the office, the admins, or the Marketing Manager role), linking to it (kind 'appr', apprId, #appr=);
   closed by itself when the card is decided (apprCloseCopies; apprSweep catches the rest). Never a text. */
async function apprTodo(item){
  if (!item || item.status !== 'waiting' || !item.id) return false;
  const id = s(item.id), title = s(item.title) || ((s(item.kind) || '').replace(/_/g, ' ') + (item.jobName ? ' — ' + s(item.jobName) : ''));
  const extra = { kind: 'appr', apprId: id, link: '#appr=' + encodeURIComponent(id), assignees: [] };
  if (item.holder && item.holder.role === 'marketing') extra.forRole = 'marketing';
  else if (item.step === 'pm') { extra.assignees = (Array.isArray(item.chain) ? item.chain : []).map(function(p){ return low(p && p.email); }).filter(Boolean); if (!extra.assignees.length && item.pmEmail) extra.assignees = [low(item.pmEmail)]; }
  else { let d = {}; try { d = await crmData(false); } catch (e) {} extra.assignees = item.step === 'office' ? officeEmails(d) : adminEmails(d); }
  if (!extra.forRole && !extra.assignees.length) delete extra.assignees;
  /* patch APPRSAFE: a To-Do somebody without money shares says no amount (the card itself does, for the PM) */
  let say = title; try { const SEE = require('./_lib/apprsee.js'); if (extra.forRole) say = SEE.say(title, null); else if (extra.assignees && item.step === 'pm') { const dU = await crmData(false); if (!extra.assignees.every(function(e){ return SEE.byEmail(e, dU).price; })) say = SEE.say(title, null); } } catch (e) { say = require('./_lib/nomoney.js').scrub(title); }
  try { const cur = await kvListRead('gc_office_tasks'); if (cur && cur.list.some(function(t){ return t && !t.done && !t.completed && (s(t.id) === 'appr_esc_' + id || s(t.apprId) === id); })) return false; } catch (e) {}
  return officeTodo('appr_todo_' + id, '✅ Approve: ' + clip(say, 120), 'Waiting for your approval — open it in ✅ Approvals. This To-Do closes by itself when the card is decided.', extra);
}
/* patch BIDASK: the card is put back — its own To-Do (closed with it) opens again */
async function apprTodoBack(item){
  const id = s(item && item.id), at = new Date().toISOString(); let hit = false;
  await kvListUpdate('gc_office_tasks', function(l){ const t = l.find(function(y){ return y && s(y.id) === 'appr_todo_' + id && (y.done || y.completed); }); hit = !!t; if (!t) return null;
    t.done = false; if (t.completed) t.completed = false; ['doneAt', 'doneBy', 'closedBy'].forEach(function(k){ delete t[k]; }); t.updatedAt = at; return { list: l, check: function(l2){ return l2.some(function(y){ return y && s(y.id) === 'appr_todo_' + id && !y.done; }); } }; });
  if (!hit) await apprTodo(item);
}
/* owner 12/17: what really happened to a card just queued (a person's Send → the page says "✅ Sent to …", not "waiting for approval"):
   { sent } | { scheduled, releaseAt } (quiet hours) | { held } (data-entry mode — nothing sent) | { failed, error } | { card } (waits on ✅ Approvals) */
async function aqOutcome(id){
  const cur = await kvListRead(AQ_KEY); const x = cur && cur.list.find(function(y){ return y && s(y.id) === s(id); });
  if (!x) return {};
  const portal = s(x.channel) === 'portal';
  if (x.status === 'sent' || x.status === 'recorded') return { sent: true, portal: portal, status: x.status };
  if (x.status === 'scheduled') return Array.isArray(x.massHeld) ? { waits: true, error: MASS_WAITS, status: x.status } : x.pauseHeld ? { held: true, portal: portal, status: x.status } : { scheduled: true, releaseAt: s(x.releaseAt), portal: portal, status: x.status };
  if (x.status === 'waiting' && x.byClick) return { failed: true, error: clip(x.lastError || 'the send did not go', 160), status: x.status };
  if (x.status === 'waiting') return { card: true, status: x.status };
  return { status: s(x.status) };
}
async function apprCloseCopies(items){
  const done = {}; (items || []).forEach(function(x){ const d = apprDecidedInfo(x); if (d) done[s(x.id)] = d; });
  const ids = Object.keys(done); if (!ids.length) return { tasks: 0, notices: 0 };
  const now = new Date().toISOString(); let nt = 0, nn = 0;
  try {
    const r = await kvListUpdate('gc_office_tasks', function(l){
      let ch = 0;
      l.forEach(function(t){ const m = /^appr_(?:esc|todo)_(.+)$/.exec(s(t && t.id)); if (!m || !done[m[1]] || t.done || t.completed) return;
        const d = done[m[1]]; t.done = true; t.doneAt = now; t.doneBy = d.by || 'Approvals'; t.updatedAt = now; t.closedBy = 'approval decided'; t.note = s(t.note) + (s(t.note) ? ' ' : '') + '(' + apprAlreadySay(d) + ')'; ch++; });
      nt = ch; return ch ? { list: l, check: function(l2){ return l2.every(function(t){ const m = /^appr_(?:esc|todo)_(.+)$/.exec(s(t && t.id)); return !m || !done[m[1]] || t.done || t.completed; }); } } : null;
    });
    if (!r.ok) nt = 0;
  } catch (e) { nt = 0; }
  try {
    const r2 = await kvListUpdate('gc_appr_notices', function(l){
      let ch = 0;
      l.forEach(function(n){ if (!n || n.closed || !done[s(n.itemId)]) return; n.closed = now; n.closedBy = done[s(n.itemId)].by || ''; ch++; });
      nn = ch; return ch ? { list: l, check: function(l2){ return l2.every(function(n){ return !n || n.closed || !done[s(n.itemId)]; }); } } : null;
    });
    if (!r2.ok) nn = 0;
  } catch (e) { nn = 0; }
  return { tasks: nt, notices: nn };
}
/* after every approval answer: a decided item closes its copies; a decision on an item someone already decided answers who / when */
const APPR_DECIDE_OPS = { approve: 1, reject: 1, record: 1, sendnow: 1, delete: 1 /* patch BIDASK */ };
async function apprAfter(body, a){
  try {
    const op = s(body && body.op), out = a && a.out;
    if (!out || !APPR_DECIDE_OPS[op]) return;
    const x = out.item && typeof out.item === 'object' ? out.item : null, d = apprDecidedInfo(x);
    if (!out.ok && d && (a.status === 409 || a.status === 200)) { out.already = d; out.error = apprAlreadySay(d); }
    if (d && d.status !== 'sending') await apprCloseCopies([x]);
  } catch (e) {}
}
async function approveNoSend(it0, body, me, o){
  if (!noSendOk(it0)) return { status: 400, out: { ok: false, error: 'Nothing is sent when this one is approved — use ✅ Approve.' } };
  const now = o.now, st0 = Array.isArray(it0.steps) ? it0.steps : [], last = o.admin || o.office || st0.indexOf(it0.step) >= st0.length - 1;
  const ap = Object.assign({ step: it0.step, noSend: true }, me, body.device ? { device: clip(body.device, 80) } : {});
  const note = 'approved without sending — ' + me.by + ', ' + nsWhen(now);
  const r = await o.upd(function(x){
    if (x.status !== 'waiting' && !(x.status === 'sending' && o.stale)) return false;
    x.approvals = (x.approvals || []).concat([Object.assign({}, ap, { step: x.step })]);
    if (last) { x.status = 'recorded'; x.noSend = true; x.recordOnly = true; x.recordedBy = me.by; x.recordedEmail = me.email; x.recordedAt = now; x.noSendBy = me.by; x.noSendAt = now; x.sentNote = note; x.claim = ''; x.lastError = ''; }
    else { x.noSendAsk = { by: me.by, email: me.email, role: me.role, at: now }; x.step = x.steps[x.steps.indexOf(x.step) + 1]; if (x.step === 'admin') x.adminSince = now; }
  }, function(z){ return last ? z.status === 'recorded' && z.noSendAt === now : z.step !== it0.step; });
  if (!r.ok || !r.result || (last && (r.result.noSendAt !== now || low(r.result.recordedEmail) !== low(me.email)))) return { status: 409, out: { ok: false, error: 'Someone else is on this one — look again.', item: r.result } };
  if (!last) return { status: 200, out: { ok: true, item: r.result, next: r.result.step, noSendAsked: true, sent: false } };
  const m = it0.meta || {}, inv = s(m.invoiceId);
  try {   /* the record follows: the invoice counts as issued, and nothing goes after it */
    if (it0.kind === 'final_invoice' && inv) await patchMail(inv, { first_sent_at: now, last_reminder_at: now, last_result: 'approved without sending' });
    if (it0.kind === 'invoice' && m.isFinal && inv) await fetch(sbUrl() + '/rest/v1/gc_portal_mail?on_conflict=invoice_id', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ invoice_id: inv, project_id: s(it0.jobId), first_sent_at: now, last_reminder_at: now, last_result: 'approved without sending' }) });
    if (it0.kind === 'final_reminder' && inv) await patchMail(inv, { last_reminder_at: now, last_result: 'approved without sending' });
    if (it0.kind === 'portal_docs' && m.batch) await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + encodeURIComponent(m.batch), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: 'approved without sending' }) });
  } catch (e) {}
  try { console.log('[portal] approved without sending: ' + s(it0.id) + ' (' + s(it0.kind) + ') by ' + me.email); } catch (e) {}
  return { status: 200, out: { ok: true, noSend: true, recorded: true, sent: false, item: r.result, invoiceId: inv || s(((it0.attachments || []).find(function(a){ return a && a.invoiceId; }) || {}).invoiceId), note: note } };
}
/* APPRPM2 (owner 12/3: "when i approve here the email i should also match with a pm so when i send it it says who will get the lead for us
   and who will be calling"): the first e-mail to a new lead names its PM. The office / an admin picks the PM (by ROLE pm, never by name)
   on the ✅ Approvals card → op 'setpm' stores meta.pm { id, name, email } and puts ONE line in the e-mail (html + text):
   "<PM>, your GrayCo project manager, will call you shortly at <the customer's phone> — you can reach them at <PM work phone> / <PM work
   e-mail>." Only what the staff record has (a work / business number, never their cell; their work e-mail) — a part that is missing is
   left out, never made up. Picking another PM replaces the line; "no PM" takes it out (the e-mail as it was, when nobody edited it since).
   Nothing is sent here. (The page then sends the lead to that PM through 📤 Send to PM when the e-mail is approved.) */
const PM2_MARK = 'data-gc-pmline="1"', PM2_SAYS = ', your GrayCo project manager, will call you shortly';
function pm2Tel(v){ let d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
function pm2Card(p, u){
  u = u && typeof u === 'object' ? u : {};
  const work = [u.workPhone, u.businessPhone, u.officePhone, u.phone].map(pm2Tel).filter(Boolean)[0] || '';   /* a work number from the staff record; never cell / mobile */
  const em = low(u.workEmail) || low(p.email);
  return { id: s(u.id) || low(p.email), name: s(u.name) || s(p.name), email: low(p.email), phone: work, workEmail: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em) ? em : '' };
}
function pm2Line(card, custPhone){
  const reach = [card.phone, card.workEmail].filter(Boolean), cp = pm2Tel(custPhone);
  return card.name + PM2_SAYS + (cp ? ' at ' + cp : '') + (reach.length ? ' — you can reach them at ' + reach.join(' / ') : '') + '.';
}
function pm2Strip(html, text){
  html = String(html || '').replace(/<p data-gc-pmline="1"[^>]*>[\s\S]*?<\/p>/g, '');
  text = String(text || '').split('\n').filter(function(l){ return l.indexOf(PM2_SAYS) < 0; }).join('\n').replace(/\n{3,}/g, '\n\n');
  return { html: html, text: text };
}
function pm2Txt(text, line){   /* before the sign-off ("GrayCo Construction Services"), else at the end */
  const m = /\n+GrayCo Construction Services/.exec(text);
  return m && m.index > 0 ? text.slice(0, m.index) + '\n\n' + line + text.slice(m.index) : text.replace(/\s*$/, '') + '\n\n' + line;
}
function pm2Put(html, text, line){
  const P = '<p ' + PM2_MARK + '>' + esc(line) + '</p>';
  /* lead-intake.js's own "<someone> handles our estimates …" line would name a second person — the picked PM replaces it */
  html = html.replace(/<p>(?:(?!<\/p>)[\s\S])*handles our estimates(?:(?!<\/p>)[\s\S])*<\/p>/g, '');
  text = text.split('\n').filter(function(l){ return l.indexOf(' handles our estimates') < 0; }).join('\n').replace(/\n{3,}/g, '\n\n');
  if (/white-space:pre-wrap/.test(html)) {   /* an edited e-mail is built from its text */
    const t = pm2Txt(text, line);
    return { html: textHtml(t), text: t };
  }
  const foot = html.search(/<p style="margin-top:22px/i), end = html.lastIndexOf('</div>');
  const h = foot > 0 ? html.slice(0, foot) + P + html.slice(foot) : end > 0 ? html.slice(0, end) + P + html.slice(end) : html + P;
  return { html: h, text: pm2Txt(text, line) };
}
async function pm2CustPhone(it){
  const m = it.meta || {}; if (pm2Tel(m.phone)) return m.phone;
  try { const ids = [s(m.leadId), s(it.pid), s(it.jobId)].filter(Boolean); const L = arr((await kvRead(['leads'])).leads);
    const l = L.find(function(z){ return z && (ids.indexOf(s(z.id)) >= 0 || (s(z.inboxId) && ids.indexOf('LEADIN-' + s(z.inboxId).replace(/^LI-/, '')) >= 0)); });
    return l ? s(l.phone || (l.contact && l.contact.phone)) : ''; } catch (e) { return ''; }
}
/* approve / reject / edit-then-approve, from the CRM. who = the signed-in person (gcStaffAuth). */
async function approvalAction(body, who, see){   /* see (patch APPRSAFE) = the viewer of _lib/apprsee.js: what a role without money may decide */
  const op = s(body.op), id = s(body.id);
  const admin = require('./_lib/staff-role.js').isAdmin(who);   /* patch AUTHFIX */
  if (see) { const no = require('./_lib/apprsee.js').guard(body, see, []); if (no) return no; }   /* patch APPRSAFE: what is never theirs */
  let myName = s(who.name);
  if (op === 'escalate') { const AUTO = require('./_lib/automations.js'); if (!(await AUTO.isOn('approval_escalation'))) return { status: 200, out: Object.assign({ ok: true, escalated: 0 }, await AUTO.held('approval_escalation', null, [])) }; const e = await escalateDue({}); return { status: e.ok ? 200 : 502, out: e }; }   /* patch AUTOPANEL */   /* patch AP4: the page asks when a list is shown */
  const cur = await kvListRead(AQ_KEY);
  if (!cur) return { status: 502, out: { ok: false, error: 'Could not read the approvals list.' } };
  if (see) { const no = require('./_lib/apprsee.js').guard(body, see, cur.list); if (no) return no; }   /* patch APPRSAFE */
  if (op === 'list') return { status: 200, out: { ok: true, items: cur.list, invSeen: await require('./_lib/invhold.js').seenIds(function(){ return crmData(); }) } };   /* patch ACCTANS: the invoices a customer already saw */
  /* patch AUTOAPPROVE: the auto-send settings (Admin settings → ✅ Approvals) — anyone on staff may read them, only an admin may change them */
  if (op === 'auto_cfg') return { status: 200, out: Object.assign({ ok: true, now: new Date().toISOString() }, await autoCfgState()) };
  if (op === 'auto_cfg_set') {
    if (!admin) return { status: 403, out: { ok: false, adminOnly: true, error: 'Only an admin can change the automatic approvals.' } };
    const AA = AAP(), was = await autoCfgRead(), cl = AA.cleanSet(body.cfg, was);
    if (cl.error) return { status: 400, out: { ok: false, error: cl.error } };
    cl.cfg.updatedBy = s(who.name) || low(who.email); cl.cfg.updatedAt = new Date().toISOString();
    const w = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key: AA.KEY, value: JSON.stringify(cl.cfg), updated_at: cl.cfg.updatedAt }) });
    if (!w.ok) return { status: 502, out: { ok: false, error: 'Could not save the settings (' + w.status + ').' } };
    return { status: 200, out: Object.assign({ ok: true, saved: true }, await autoCfgState()) };
  }
  /* patch SENTBACK: "🗄 Don't send — archive" on a sent-back (rejected) item, one or many (ids, up to 200): kept on the list (never deleted),
     archived = who + when; it never goes out (resubmit refuses it). "↩ Restore" (unarchive) puts it back in ↩ Sent back, the archive kept in
     archivedHistory. The job's PM, the person who sent it back, the office or an admin. Nothing is sent either way. */
  if (op === 'archive' || op === 'unarchive') {
    const idsA = (Array.isArray(body.ids) ? body.ids : [id]).map(s).filter(Boolean).filter(function(v, i, a){ return a.indexOf(v) === i; }).slice(0, 200);
    if (!idsA.length) return { status: 400, out: { ok: false, error: 'Nothing to archive.' } };
    if (!myName) { try { const dA = await crmData(false); const uA = arr(dA.users).find(function(x){ return low(x.email) === low(who.email); }); myName = s(uA && uA.name); } catch (e) {} }
    const offA = admin ? false : await isOffice(who), roleA = admin ? 'admin' : offA ? 'office' : 'staff';
    const mayA = function(x){ return admin || offA || (x.pmEmail && low(x.pmEmail) === low(who.email)) || (x.pm && myName && low(x.pm) === low(myName)) || (x.rejectedEmail && low(x.rejectedEmail) === low(who.email)); };
    const bad = [];
    idsA.forEach(function(i){ const x = cur.list.find(function(y){ return s(y.id) === i; });
      if (!x) bad.push({ id: i, error: 'not on the list' }); else if (x.status !== 'rejected') bad.push({ id: i, error: 'not sent back (' + s(x.status) + ')' }); else if (!mayA(x)) bad.push({ id: i, error: 'not yours', forbidden: true }); });
    if (bad.length === idsA.length) return { status: bad.every(function(b){ return b.forbidden; }) ? 403 : 409, out: { ok: false, error: bad.every(function(b){ return b.forbidden; }) ? 'Only the job\'s PM, the person who sent it back, the office or an admin can do that.' : 'Only a sent-back item can be archived or restored.', skipped: bad } };
    const atA = new Date().toISOString(), byA = s(myName) || low(who.email), go = idsA.filter(function(i){ return !bad.some(function(b){ return b.id === i; }); });
    const ra = await kvListUpdate(AQ_KEY, function(l){ let n = 0; const res = [];
      go.forEach(function(i){ const x = l.find(function(y){ return s(y.id) === i; }); if (!x || x.status !== 'rejected') return;
        if (op === 'archive') { if (x.archived) { res.push(x); return; } x.archived = { by: byA, email: low(who.email), role: roleA, at: atA }; x.log = arr(x.log).concat([{ at: atA, by: byA, what: '🗄 Archived from ↩ Sent back — not sent' }]).slice(-30); }
        else { if (!x.archived) { res.push(x); return; } x.archivedHistory = arr(x.archivedHistory).concat([Object.assign({}, x.archived, { restoredBy: byA, restoredAt: atA })]).slice(-10); delete x.archived; x.log = arr(x.log).concat([{ at: atA, by: byA, what: '↩ Restored to Sent back — still not sent' }]).slice(-30); }
        x.updatedAt = atA; n++; res.push(x); });
      if (!n) return { list: null, result: res };
      return { list: l, check: function(l2){ return go.every(function(i){ const z = l2.find(function(y){ return s(y.id) === i; }); return !z || z.status !== 'rejected' || (op === 'archive' ? !!z.archived : !z.archived); }); }, result: res }; });
    if (!ra || !ra.ok) return { status: 409, out: { ok: false, error: 'Could not save it — look again.' } };
    const itemsA = arr(ra.result);
    return { status: 200, out: { ok: true, sent: false, archived: op === 'archive', items: itemsA, item: itemsA.length === 1 ? itemsA[0] : undefined, skipped: bad } };
  }
  if (op === 'invsend') return require('./_lib/invsend.js').send(body, who, { admin: admin, office: admin ? false : await isOffice(who), crmData: crmData, listOf: listOf, invoiceAndJob: invoiceAndJob, pmOf: pmOf, coWaitOf: coWaitOf, holdForItem: holdForItem, holdSay: holdSay, jaAllows: jaAllows, buildView: buildView, kvListRead: kvListRead, kvListUpdate: kvListUpdate, AQ_KEY: AQ_KEY, queueInvoiceMail: queueInvoiceMail, autoSendOne: autoSendOne, aqOutcome: aqOutcome, amount: invAmount, balance: invBalance, paid: invPaid, isCustomerInvoice: isCustomerInvoice, isHistoryInvoice: isHistoryInvoice, invNumber: invNumber, freshCard: freshInvoiceCard });   /* patch INVRULE: a person's own Send on an invoice */
  if (op === 'queue') {
    /* the CRM's automatic thank-you e-mail (job complete + paid): it waits here for the PM, then an admin.
       The recipient is the job's own customer e-mail (never one the page sends). */
    if (mktLib().isMktKind(body.kind)) return mktLib().queueForApproval(body, who, { queueApproval: queueApproval, officeTodo: officeTodo });   /* patch MKT */
    if (require('./_lib/dupes.js').handles(body.kind)) return require('./_lib/dupes.js').queue(body, who, { queueApproval: queueApproval });   /* patch NODUPES: the page's possible duplicates → one card per pair ("Not a duplicate" pairs skipped) */
    if (require('./_lib/leadsrcq.js').handles(body.kind)) return require('./_lib/leadsrcq.js').queue(body, who, { queueApproval: queueApproval });   /* patch LEADSRC: the lead-source cards (Owner / Admin, never sent, never automatic) */
    if (s(body.kind) === 'invoice') return queueInvoiceMail(s(body.invoiceId), who);   /* patch AP2 */
    if (s(body.kind) === 'supplier_po') return supplierPoQueue(body, who);   /* patch ESTIN */
    if (s(body.kind) === 'portal_post' || s(body.kind) === 'announcement') return autaiQueue(body, who);   /* patch AUTAI */
    if (require('./_lib/auto-queue.js').handles(body.kind)) return require('./_lib/auto-queue.js').queue(body, who, { aqOutcome: aqOutcome, crmData: crmData, findProject: findProject, pmOf: pmOf, queueApproval: queueApproval, kvListRead: kvListRead, kvListUpdate: kvListUpdate, aqSend: aqSend, aqSendHold: aqSendHold, pauseHoldOn: pauseHoldOn, AQ_KEY: AQ_KEY });   /* patch AUT2 */   /* WELCOMEAPPR item 4: aqSendHold */
    if (s(body.kind) !== 'thank_you') return { status: 400, out: { ok: false, error: 'Only the thank-you and invoice e-mails are queued from the CRM.' } };
    /* patch CUSTTEXT3 (owner 12/17): the thank-you + Google review is now ONE automatic text when the job becomes Completed (which needs it
       paid in full) — _lib/custtext3.js, ⚡ thank_you_queue. No card any more (that would be a second thank-you). */
    return { status: 200, out: { ok: true, queued: false, auto: 'thank_you_text', error: 'The thank-you + review text goes by itself when the job is Completed (⚡ Automations → Text: thank-you + Google review).' } };
    const pid = s(body.projectId);
    const data = await crmData(true); const p = pid && findProject(data, pid);
    if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
    if (!jaAllows(data, p, 'thankYou')) return { status: 200, out: { ok: true, off: 'thankYou', queued: false, error: 'The thank-you e-mail is turned off for this job (⚙ Automations).' } };   /* patch JA */
    /* patch GOLIVE2 (owner 12/4): the thank-you + Google review request — a TEXT (an e-mail only when there is no cell), ALWAYS a
       person's approval (autoappr.js never sends it by itself), and only for a job paid off on / after the go-live cutoff */
    try { await GL().loadCutoff(); } catch (e) {}
    const paidAt = jobPaidOffAt(data, p);
    if (!isFinite(paidAt)) return { status: 200, out: { ok: true, queued: false, notPaid: true, error: 'The job is not fully paid yet.' } };
    if (GL().isOld(paidAt)) return { status: 200, out: { ok: true, queued: false, beforeGoLive: true, error: 'Paid off before the go-live cutoff — no thank-you is sent.' } };
    const tyView = await buildView(data, p, { noGateQueue: true });
    const cell = phone10(tyView.customer.phone), review = JA.reviewLinkFor(p, jaAdmin(data), REVIEW_URL) || '';
    const to = s(p.clientEmail || p.customerEmail || p.email);
    const okMail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to);
    if (!cell && !okMail) {   /* patch CUSTREACH: an active portal customer still gets the thank-you in the portal */
      let rr = null; try { rr = await CR().routeFor(data, p, 'thank_you'); } catch (e) { rr = null; }
      if (!rr || rr.route !== 'portal') return { status: 200, out: { ok: false, noEmail: true, error: 'No customer cell or e-mail on this job.' } };
    }
    const qid = 'appr_thanks_' + pid, pmT = pmOf(data, p);
    const meta = { by: who.email, sourceAt: new Date(paidAt).toISOString(), reviewUrl: review };
    let q;
    if (cell) {
      const first = s(tyView.customer.firstName) || 'there';
      const txt = clip('Hi ' + first + ', thank you for choosing GrayCo for ' + clip(s(p.name), 60) + '! It was a pleasure working with you.' + (review ? ' If you have a minute, a Google review helps us a lot: ' + review : '') + ' \u2014 ' + (pmT ? pmT.name + ', ' : '') + 'GrayCo Construction', 600);
      meta.cell = cell;
      q = await queueApproval({ id: qid, kind: 'thank_you', pid: pid, jobName: p.name, pm: pmT, to: cell, channel: 'sms', title: '🙏 Thank-you + Google review text — ' + s(p.name),
        subject: 'Thank-you text', html: textHtml(txt), attachments: [], meta: meta });
    } else {
      let html = String(body.html || '').slice(0, 100000);
      if (review && html.indexOf(review) < 0) html += '<p style="margin:18px 0"><a href="' + esc(review) + '" style="display:inline-block;background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:8px">Leave us a Google review</a></p>';
      q = await queueApproval({ id: qid, kind: 'thank_you', pid: pid, jobName: p.name, pm: pmT, to: to,
        subject: clip(body.subject || 'Thank you from GrayCo Construction!', 200), html: html, attachments: [], meta: meta });
    }
    return { status: q ? 200 : 502, out: { ok: !!q, id: qid, queued: !!q, channel: cell ? 'sms' : 'email' } };
  }
  /* patch APPRTRUST: 🤝 Trust — anyone on staff may read it; only the admin ROLE switches a kind, changes a route or a limit (logged) */
  /* patch DOCBATCH: one file of a batch card — ✕ leave it out / ↩ put it back (the people who may act on the card) */
  if (op === 'gate_skip') {
    const x0 = cur.list.find(function(x){ return s(x.id) === id; });
    if (!x0 || s(x0.kind) !== 'portal_publish' || !Array.isArray((x0.meta || {}).gateKeys)) return { status: 404, out: { ok: false, error: 'That card is not on the list any more.' } };
    if (x0.status !== 'waiting') return { status: 409, out: { ok: false, error: 'It was already decided.' } };
    const k = s(body.key); if (x0.meta.gateKeys.map(s).indexOf(k) < 0) return { status: 400, out: { ok: false, error: 'That file is not on this card.' } };
    const mayS = admin || (await isOffice(who)) || AT().inChain(x0, { email: who.email, name: myName }) || low(x0.pmEmail) === low(who.email);
    if (!mayS) return { status: 403, out: { ok: false, error: 'Only the job\'s people, the office or an admin can change it.' } };
    const on = body.skip !== false, atS = new Date().toISOString();
    const rs = await kvListUpdate(AQ_KEY, function(l){ const it = l.find(function(y){ return y && s(y.id) === id; }); if (!it || it.status !== 'waiting') return null;
      const sk = strs(it.meta.gateSkip).map(s).filter(function(z){ return z !== k; }); if (on) sk.push(k);
      if (sk.length >= it.meta.gateKeys.length) return { list: null, result: { all: true } };
      it.meta = Object.assign({}, it.meta, { gateSkip: sk }); it.updatedAt = atS; it.log = arr(it.log).concat([{ at: atS, by: myName || low(who.email), what: (on ? 'Left out: ' : 'Put back: ') + clip(((it.meta.rows || []).find(function(r){ return s(r.key) === k; }) || {}).title || k, 80) }]).slice(-30);
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !!z && (strs((z.meta || {}).gateSkip).indexOf(k) >= 0) === on; }, result: it }; });
    if (rs && rs.result && rs.result.all) return { status: 400, out: { ok: false, error: 'That would leave out every file — use ✕ Deny instead.' } };
    if (!rs || !rs.ok || !rs.result) return { status: 409, out: { ok: false, error: 'Could not save it — try again.' } };
    return { status: 200, out: { ok: true, item: rs.result } };
  }
  if (op === 'trust_cfg') {
    const tc = await trustCfgRead(), je = await trustJanEnd(), nw = Date.now();
    const myE = low(who.email);
    return { status: 200, out: { ok: true, cfg: admin ? tc : Object.assign({}, tc, { pm: tc.pm[myE] ? { [myE]: tc.pm[myE] } : {} }), rows: AT().rows(cur.list, tc, nw, je), mine: AT().rows(cur.list, tc, nw, je, myE), my: tc.pm[myE] || { mode: {}, office: false, admin: false }, me: myE, janEnd: new Date(je).toISOString(), testing: nw < je, levels: AT().LEVEL_L, admin: admin } };
  }
  if (op === 'trust_set') {
    const own = !!(body.set && body.set.pm && typeof body.set.pm === 'object');   /* a PM's own settings for his jobs */
    if (!admin && !own) return { status: 403, out: { ok: false, adminOnly: true, error: 'Only an admin can change the company’s 🤝 Trust (your own jobs: 🤝 My approvals).' } };
    if (!admin && own && low(body.set.pm.email || who.email) !== low(who.email)) return { status: 403, out: { ok: false, error: 'You can change only your own settings.' } };
    const was = await trustCfgRead(), cl = AT().cleanSet(body.set || {}, was, { name: myName, email: who.email }, Date.now(), await trustJanEnd(), { admin: admin });
    if (cl.errors.length && !cl.changes.length) return { status: 400, out: { ok: false, error: cl.errors[0] } };
    const at2 = new Date().toISOString();
    const w = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: AT().KEY, value: JSON.stringify(cl.cfg), updated_at: at2 }) });
    if (!w.ok) return { status: 502, out: { ok: false, error: 'Could not save it — try again.' } };
    return { status: 200, out: { ok: true, cfg: cl.cfg, changes: cl.changes, errors: cl.errors } };
  }
  if (op === 'trust_undo') {
    const x0 = cur.list.find(function(x){ return s(x.id) === id; });
    if (!x0) return { status: 404, out: { ok: false, error: 'That one is not on the list any more.' } };
    if (!(x0.trustAuto || x0.byClick)) return { status: 400, out: { ok: false, error: 'Only an automatic (trusted) action can be undone here.' } };
    const mayU = admin || (await isOffice(who)) || AT().inChain(x0, { email: who.email, name: myName }) || low(x0.pmEmail) === low(who.email) || (x0.byClick && low(x0.byClick.email) === low(who.email));
    if (!mayU) return { status: 403, out: { ok: false, error: 'Only the job\'s people, the office or an admin can undo it.' } };
    if (x0.status !== 'scheduled') return { status: 409, out: { ok: false, error: x0.status === 'sent' ? 'It already went out — it cannot be taken back.' : 'It is ' + s(x0.status) + ' — nothing to undo.' } };
    const atU = new Date().toISOString(), byU = myName || low(who.email);
    /* patch SENTFAIL: its e-mail waits on a ✋ card: that one comes off first, so an approved ✋ card never sends what was taken back */
    if (Array.isArray(x0.massHeld)) { let off = null; try { off = await CQ().takeBack(x0.massHeld.map(s), 'taken back by ' + byU); } catch (e) {} if (off !== true) return { status: 409, out: { ok: false, error: off === false ? 'It already went out — it cannot be taken back.' : 'Could not undo it — try again.' } }; }
    const ru = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'scheduled') return null;
      if (Array.isArray(x.massHeld)) { x.massWas = (x.massWas || []).concat(x.massHeld).slice(-40); delete x.massHeld; delete x.heldSay; delete x.cappedAt; }
      x.status = 'waiting'; x.undone = { at: atU, by: byU, was: x.trustAuto ? 'auto' : 'click' }; delete x.releaseAt; delete x.scheduledMe; delete x.claim; delete x.trustRun; delete x.trustAuto; delete x.byClick;
      x.approvals = arr(x.approvals).filter(function(a){ return !(a && (a.auto || a.click)); }); x.log = arr(x.log).concat([{ at: atU, by: byU, what: '↩ Undo — not sent; it waits on ✅ Approvals for a person' }]).slice(-30); x.updatedAt = atU;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.undone && z.undone.at === atU); }, result: x }; });
    if (!ru || !ru.ok || !ru.result) return { status: 409, out: { ok: false, error: 'Could not undo it — look again.' } };
    return { status: 200, out: { ok: true, item: ru.result } };
  }
  const it0 = cur.list.find(function(x){ return s(x.id) === id; });
  if (!it0) return { status: 404, out: { ok: false, error: 'That approval is not on the list any more.' } };
  if (!myName) { try { const d = await crmData(false); const u = arr(d.users).find(function(x){ return low(x.email) === low(who.email); }); myName = s(u && u.name); } catch (e) {} }
  /* patch MKTEITHER (owner 12/28: "admin reviews and so does marketing manager anyone that approves sends it in"): a marketing post is on the Admins
     and the Marketing Manager at once, both of his sign-ins; the first yes sends it. Only posts: ad money, payouts and e-mail campaigns keep their rules. */
  const MPO = require('./_lib/mktpost.js'), postCard = MPO.isPost(it0);
  if (postCard && !admin && !who.marketing) { try { who = await MPO.asMarketing(who, arr((await crmData(false)).users)); } catch (e) {} }
  let isPm = (it0.pmEmail && low(it0.pmEmail) === low(who.email)) || (it0.pm && myName && low(it0.pm) === low(myName));
  /* patch PMG: the job's APM may take the PM's step only when an admin turned "APMs may approve" on (Admin → Employees) */
  let isApmStep = false;
  if (!isPm && it0.step === 'pm' && !AT().noField(it0)) {   /* patch INVRULE: never an APM on an invoice card */
    try {
      const d = await crmData(false); let ts = d.gc_team_settings; if (typeof ts === 'string') { try { ts = JSON.parse(ts); } catch (e) { ts = {}; } }
      if (ts && ts.apmCanApprove === true) {
        const P = PEOPLE(), u = P.findUser(d.users, who.email), job = listOf(d, ['projects']).find(function(x){ return s(x.id) === s(it0.jobId); }) || {};
        if (u && P.isActive(u) && P.isApm(u) && P.apmsFor(d.users, job, P.findUser(d.users, it0.pmEmail || it0.pm)).some(function(a){ return a.email === low(who.email); })) { isPm = true; isApmStep = true; }
      }
    } catch (e) {}
  }
  /* patch APPRTRUST: anyone in the card's chain (Super → APM → PM, the estimator, who set it) may take the PM's step, within the PM's limits
     (an over-limit card is at the admins' step, never 'pm') — the PM always may */
  let chainRole = '';
  if (it0.step === 'pm' && Array.isArray(it0.chain) && AT().inChain(it0, { email: who.email, name: myName })) {
    const cm = it0.chain.find(function(p){ return (p.email && low(p.email) === low(who.email)) || (myName && low(p.name) === low(myName)); }) || {};
    chainRole = s(cm.role) || 'pm'; if (!isPm) { isPm = true; isApmStep = chainRole !== 'pm'; }
  }
  /* patch LEADSPAM: "🚫 Spam — archive" on an approval tied to a lead (Admin / Office, by role): the card is closed (nothing is sent, ever),
     the Lead Inbox item is archived as a sales pitch (dismissed by the Sales & spam filter — the CRM lead follows), and it is kept in
     🧹 Sales & spam → 🚫 Spam / solicitations, where "Not spam" restores the lead. Archived, never purged. */
  if (op === 'spam') {
    if (!admin && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'Only an admin or the office can mark a lead as spam.' } };
    const mS = it0.meta || {};
    if (!(s(it0.kind) === 'lead_first_contact' || s(mS.leadId) || /^(LEADIN-|LI-)/.test(s(it0.jobId)))) return { status: 400, out: { ok: false, error: 'This approval is not tied to a lead.' } };
    if (it0.status !== 'waiting' && it0.status !== 'rejected') return { status: 409, out: { ok: false, error: 'It is not waiting any more (' + s(it0.status) + ').', item: it0 } };
    const atS = new Date().toISOString(), byS = s(myName) || low(who.email), whyS = '🚫 Sales pitch / spam — archived by ' + byS + ' from ✅ Approvals (nothing sent)';
    const rs = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || (x.status !== 'waiting' && x.status !== 'rejected')) return { list: null, result: x };
      x.spam = { by: byS, email: low(who.email), role: admin ? 'admin' : 'office', at: atS, was: s(x.status) };
      x.status = 'rejected'; x.rejectedBy = byS; x.rejectedEmail = low(who.email); x.rejectedAt = atS; x.reason = whyS; x.noResubmit = true;
      x.log = arr(x.log).concat([{ at: atS, by: byS, what: '🚫 Spam — archived, nothing sent' }]).slice(-30); x.updatedAt = atS;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.spam && z.spam.at === atS); }, result: x }; });
    if (!rs || !rs.ok) return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: rs && rs.result } };
    const lid = lsInboxId(it0); let archived = '';
    try { const BL = require('./bid-inbox.js')._lib; await BL.kvCas(BL.KV, function(v){ const l = arr(v), x = l.find(function(y){ return y && s(y.id) === lid; }); if (!x || x.status === 'dismissed') return undefined;
      x.spamWas = s(x.status); x.status = 'dismissed'; x.dismissedBy = 'Sales & spam filter'; x.dismissReason = 'sales: ' + whyS; x.leadExtra = Object.assign({}, x.leadExtra || {}, { sgKind: 'sales' }); x.updatedAt = atS; archived = lid; return l; }); } catch (e) {}
    try { const G = require('./_lib/salesguard.js').def(); await G.hold({ via: 'approval', phone: s(mS.phone), email: low(mS.email || it0.to), name: s(mS.name), text: s(mS.message) || s(it0.subject), leadId: lid, why: whyS, kind: 'sales', bot: false, ai: false }); } catch (e) {}
    return { status: 200, out: { ok: true, spam: true, sent: false, item: rs.result, leadArchived: archived, leadId: lid } };
  }
  /* patch DENY: a sent-back (rejected) item, fixed by the PM, goes back to "waiting" at its first step; every deny is kept.
     patch APPRFAST (owner 12/11, a card "sent back by Nick … "", fixed and resubmitted" twice with nothing changed): it goes back ONLY
     after a real edit — the edit comes with the resubmit (body.edit, applied here) or was saved after the send-back; never by itself. */
  if (op === 'resubmit') {
    if (it0.status !== 'rejected') return { status: 200, out: { ok: true, unchanged: true, item: it0 } };
    if (postCard) return { status: 409, out: { ok: false, error: 'Fix the post in Marketing and send it for approval again.' } };   /* patch MKTEITHER */
    if (it0.noResubmit || it0.spam) return { status: 409, out: { ok: false, error: 'Archived as spam — it never goes out.' } };
    if (it0.archived) return { status: 409, out: { ok: false, archived: true, error: 'Archived — it never goes out. Restore it first.' } };   /* patch SENTBACK */
    if (s(it0.kind) === 'lead_first_contact') {   /* patch LEADSPAM2: a blocked / spam sender, or a lead that was deleted, never comes back */
      try { const G = require('./_lib/salesguard.js').def(), m0 = it0.meta || {}; if (await G.blocked({ email: low(m0.email || it0.to), phone: s(m0.phone) }, { via: 'approval', log: false })) return { status: 409, out: { ok: false, error: 'That sender is blocked — it never goes out.' } }; } catch (e) {}
      try { const d0 = await crmData(true), lid = s(it0.jobId || (it0.meta || {}).leadId); if (d0 && Array.isArray(d0.leads) && lid && /^LEADIN-/.test(lid) && !d0.leads.some(function(l){ return l && s(l.id) === lid; })) return { status: 409, out: { ok: false, gone: true, error: 'That lead was deleted — the e-mail stays off Approvals.' } }; } catch (e) {}
    }
    if (!admin && !isPm && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'Only the job\'s PM, the office or an admin can resend it.' } };
    const edR = body.edit && typeof body.edit === 'object' ? body.edit : null;
    if (edR) { const badR = editProblem(edR); if (badR) return { status: 400, out: { ok: false, error: badR } }; }
    const fp = function(x){ return [s(x.to), (x.toMore || []).join(','), (x.cc || []).join(','), s(x.subject), String(x.text || '')].join('\u0001'); };
    if (edR) { const probe = JSON.parse(JSON.stringify(it0)); applyEdit(probe, edR, { by: 'x', email: 'x', at: 'x' }); if (fp(probe) === fp(it0)) edR.__same = true; }
    const editedAfter = !!(it0.editedAt && it0.rejectedAt && s(it0.editedAt) > s(it0.rejectedAt));
    if ((!edR || edR.__same) && !editedAfter) return { status: 409, out: { ok: false, needsEdit: true, error: 'Change what was sent back first — nothing goes back on Approvals unedited.' } };
    if (edR) delete edR.__same;
    const nowR = new Date().toISOString(), meR = { by: s(myName) || low(who.email), email: low(who.email), at: nowR };
    const rr = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'rejected') return null;
      if (edR && Object.keys(edR).length) applyEdit(x, edR, meR);
      x.denials = (Array.isArray(x.denials) ? x.denials : []).concat([{ by: x.rejectedBy, email: x.rejectedEmail, at: x.rejectedAt, reason: x.reason }]).slice(-20);
      x.status = 'waiting'; x.step = (Array.isArray(x.steps) && x.steps[0]) || 'pm'; x.resubmittedAt = nowR; if (x.escalated) { x.escalatedBefore = x.escalated; delete x.escalated; } if (x.step === 'admin') x.adminSince = nowR;   /* patch APPRCLEAR: a fresh look starts a fresh 24 h — never "admins didn't answer" at once */ x.resubmittedBy = low(who.email); x.updatedAt = nowR;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.resubmittedAt === nowR); }, result: x }; });
    return { status: rr && rr.ok ? 200 : 409, out: { ok: !!(rr && rr.ok), item: rr && rr.result } };
  }
  /* patch AUTOAPPROVE: ⏸ Hold — this one never goes out by itself (it waits for a person); ▶ Release hold undoes it.
     Whoever may act on it: an admin, the office, the item's PM. Gated by role, never by name. */
  if (op === 'hold' || op === 'unhold') {
    if (!admin && !isPm && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'Only an admin, the office or the job\'s PM can hold it.' } };
    if (it0.status !== 'waiting') return { status: 409, out: { ok: false, error: 'It is not waiting any more (' + s(it0.status) + ').', item: it0 } };
    const atH = new Date().toISOString(), byH = s(myName) || low(who.email), roleH = admin ? 'admin' : isPm ? 'pm' : 'office';
    const rh = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'waiting') return { list: null, result: x };
      if (op === 'hold') { if (x.onHold) return { list: null, result: x }; x.onHold = { by: byH, email: low(who.email), role: roleH, at: atH }; }
      else { if (!x.onHold) return { list: null, result: x }; x.holdHistory = arr(x.holdHistory).concat([Object.assign({}, x.onHold, { releasedBy: byH, releasedAt: atH })]).slice(-10); delete x.onHold; }
      x.log = arr(x.log).concat([{ at: atH, by: byH, what: op === 'hold' ? '⏸ On hold — will not go out by itself' : '▶ Hold released' }]).slice(-30); x.updatedAt = atH;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && (op === 'hold' ? z.onHold && z.onHold.at === atH : !z.onHold)); }, result: x }; });
    if (!rh || !rh.ok) return { status: 409, out: { ok: false, error: 'Could not save it — look again.' } };
    return { status: 200, out: { ok: true, item: rh.result, held: !!(rh.result && rh.result.onHold) } };
  }
  /* APPRPM (owner 12/3: "i want to be able to send the lead to a pm too"): an approval tied to a lead (the first e-mail to a new
     lead, or any item that carries a lead id) now waits on the PM the office / an admin sent the lead to (📤 Send to PM,
     _lib/sendpm.js — the page sends the lead first). The PM is picked by ROLE (pm), never by name. The item's steps start over
     at that PM: the PM may approve / approve-don't-send / deny it; admins and the office still may too. Nothing is sent here. */
  if (op === 'topm') {
    if (!admin && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'Only the office or an admin sends a lead to a PM.' } };
    if (it0.status !== 'waiting') return { status: 409, out: { ok: false, error: 'It is not waiting any more (' + s(it0.status) + ').', item: it0 } };
    const mT = it0.meta || {};
    if (!(s(it0.kind) === 'lead_first_contact' || s(mT.leadId) || /^(LEADIN-|LI-)/.test(s(it0.jobId)))) return { status: 400, out: { ok: false, error: 'This approval is not tied to a lead.' } };
    const emT = low(body.to); if (!emT) return { status: 400, out: { ok: false, error: 'Pick the PM first.' } };
    let pmT = null; try { pmT = (await require('./_lib/sendpm.js').people()).find(function(p){ return p && p.role === 'pm' && low(p.email) === emT; }) || null; } catch (e) { pmT = null; }
    if (!pmT) return { status: 404, out: { ok: false, error: 'That person is not an active GrayCo PM.' } };
    const atT = new Date().toISOString(), byT = s(myName) || low(who.email);
    const rt = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'waiting') return { list: null, result: x };
      const was = { pm: s(x.pm), pmEmail: s(x.pmEmail), step: s(x.step), steps: Array.isArray(x.steps) ? x.steps.slice() : [] };
      x.pm = s(pmT.name); x.pmEmail = low(pmT.email); x.steps = stepsFor(x.kind, { name: x.pm, email: x.pmEmail }); x.step = x.steps[0]; if (x.step === 'admin') x.adminSince = atT; if (x.escalated) { x.escalatedBefore = x.escalated; delete x.escalated; }   /* patch APPRCLEAR: it starts over at the PM */
      x.sentToPm = { name: x.pm, email: x.pmEmail, by: byT, byEmail: low(who.email), role: admin ? 'admin' : 'office', at: atT, was: was };
      x.log = arr(x.log).concat([{ at: atT, by: byT, what: '👷 Sent to ' + x.pm + ' (PM) — waits on them now' }]).slice(-30); x.updatedAt = atT;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.sentToPm && z.sentToPm.at === atT); }, result: x }; });
    if (!rt || !rt.ok || !rt.result || !rt.result.sentToPm || rt.result.sentToPm.at !== atT) return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: rt && rt.result } };
    return { status: 200, out: { ok: true, item: rt.result, pm: s(pmT.name), sent: false } };
  }
  /* APPRPM2: the PM for the first e-mail to a new lead (see pm2Card above) — the office / an admin; PM role only; nothing is sent */
  if (op === 'pmdefault' || op === 'setpm') {
    if (!admin && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'Only the office or an admin picks the PM for a lead.' } };
    if (s(it0.kind) !== 'lead_first_contact') return { status: 400, out: { ok: false, error: 'Only the first e-mail to a new lead names its PM.' } };
    let ppl2 = []; try { ppl2 = (await require('./_lib/sendpm.js').people()).filter(function(p){ return p && p.role === 'pm'; }); } catch (e) { ppl2 = []; }
    if (op === 'pmdefault') {   /* the CRM's lead-routing default (⚙ Lead settings → Default PM), when it is a PM */
      let d2 = null; try { d2 = await require('./_lib/smsalert.js').lsaDefaultPm(); } catch (e) { d2 = null; }
      const p2 = d2 && ppl2.find(function(p){ return low(p.email) === low(d2.email); });
      return { status: 200, out: { ok: true, pm: p2 ? { name: s(p2.name), email: low(p2.email) } : null } };
    }
    if (it0.status !== 'waiting') return { status: 409, out: { ok: false, error: 'It is not waiting any more (' + s(it0.status) + ').', item: it0 } };
    const em2 = low(body.to);
    const p2 = em2 ? ppl2.find(function(p){ return low(p.email) === em2; }) : null;
    if (em2 && !p2) return { status: 404, out: { ok: false, error: 'That person is not an active GrayCo PM.' } };
    let u2 = null; if (p2) { try { u2 = arr((await kvRead(['users'])).users).find(function(u){ return u && low(u.email) === em2; }) || null; } catch (e) { u2 = null; } }
    const card = p2 ? pm2Card(p2, u2) : null, cp2 = card ? await pm2CustPhone(it0) : '', line2 = card ? pm2Line(card, cp2) : '';
    const at2 = new Date().toISOString(), by2 = s(myName) || low(who.email);
    const r2 = await kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'waiting') return { list: null, result: x };
      const m = Object.assign({}, x.meta || {}), was = m.pm && m.pm.at ? s(m.pm.at) : '';
      if (!m.pmOrig) m.pmOrig = { html: s(x.html), text: s(x.text), at: at2 };
      const untouched = !x.editedAt || s(x.editedAt) <= (was || s(m.pmOrig.at));
      const base = untouched ? { html: m.pmOrig.html, text: m.pmOrig.text } : pm2Strip(x.html, x.text);
      const nx = card ? pm2Put(base.html, base.text, line2) : base;
      x.html = nx.html; x.text = nx.text;
      if (card) m.pm = { id: card.id, name: card.name, email: card.email, phone: card.phone, workEmail: card.workEmail, line: line2, by: by2, at: at2 }; else delete m.pm;
      x.meta = m;
      x.log = arr(x.log).concat([{ at: at2, by: by2, what: card ? '👷 PM for this lead: ' + card.name + ' (the e-mail says they will call)' : '👷 PM taken off the e-mail' }]).slice(-30); x.updatedAt = at2;
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.updatedAt === at2); }, result: x }; });
    if (!r2 || !r2.ok || !r2.result || r2.result.updatedAt !== at2) return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: r2 && r2.result } };
    return { status: 200, out: { ok: true, item: r2.result, pm: card ? { name: card.name, email: card.email } : null, line: line2, sent: false } };
  }
  const stale = it0.status === 'sending' && Date.now() - Date.parse(it0.updatedAt || 0) > 10 * 60e3;
  /* patch CUSTQUIET: "Send now (emergency)" — an admin sends ONE scheduled item before 7 AM; nobody else can */
  if (op === 'sendnow') {
    if (!admin) return { status: 403, out: { ok: false, adminOnly: true, error: 'Only Owner 1 or Owner 2 (an admin) can send before its time.' } };
    if (it0.status !== 'scheduled') return { status: 409, out: { ok: false, error: it0.status === 'sent' ? 'Already sent.' : 'It is not scheduled (' + it0.status + ').', item: it0 } };
    if (Array.isArray(it0.massHeld)) return { status: 409, out: { ok: false, error: MASS_WAITS, item: it0 } };   /* patch SENTFAIL: its e-mail waits on the ✋ card; a second one never goes */
    const sn = await sendScheduled(id, 'override', { by: myName || who.email, email: low(who.email), role: 'admin', at: new Date().toISOString() });
    if (sn.skipped) return { status: 409, out: { ok: false, error: 'Someone else is on this one — look again.', item: sn.item } };
    if (sn.pauseHeld) return { status: 200, out: { ok: true, sent: false, held: true, pauseHeld: true, say: PAUSE_HELD_SAY, item: sn.item } };   /* WELCOMEAPPR item 4 */
    if (!sn.ok) return { status: 502, out: { ok: false, error: sn.error, item: sn.item } };
    return { status: 200, out: { ok: true, sent: true, override: true, item: sn.item, invoiceId: s(((sn.item || {}).meta || {}).invoiceId) } };
  }
  const back = op === 'putback' && it0.status === 'removed';   /* patch BIDASK */
  if (op === 'putback' && !back && !(postCard && s(body.postId))) return { status: 409, out: { ok: false, error: 'It is not in the deleted list.', item: it0 } };
  if (postCard && op === 'retrypost') {   /* patch MKTEITHER: "Try again" on a post that did not go out */
    if (!admin && who.marketing !== true && !(await isOffice(who))) return { status: 403, out: { ok: false, error: 'An Admin, the office or the Marketing Manager does that.' } };
    if (it0.status !== 'sent') return { status: 409, out: { ok: false, error: 'Look again: this one is ' + it0.status + '.', item: it0 } };
    const rt = await MPO.retry(it0, { by: myName || s(who.name) || who.email, email: low(who.email) });
    return { status: 200, out: { ok: true, say: s(rt && rt.say), retry: !!(rt && rt.retry), posted: !!(rt && rt.posted), post: rt, item: Object.assign({}, it0, { post: rt }) } };
  }
  if (it0.status !== 'waiting' && !stale && !back) return { status: 409, out: { ok: false, error: 'Already ' + it0.status + '.', item: it0 } };
  /* patch AP4: an item the admins left at their step for 24 hours is the office's too (whoever acts first wins) */
  /* owner 12/17: the person who entered a card never approves it (someone else in the chain, the office or an admin does) */
  if (op === 'approve' && it0.enteredBy && who && low(who.email) === low(it0.enteredBy) && s((it0.trust || {}).level) !== 'marketing' && !postCard) return { status: 403, out: { ok: false, selfEntry: true, error: 'You entered this one — someone else approves it.' } };
  const mmOk = !admin && !!who && who.marketing === true && (postCard || (it0.mmOk === true && it0.step === 'admin')) && (op === 'approve' || op === 'reject' || op === 'delete' || op === 'putback' /* patch BIDASK */ || (postCard && MPO.OPS[op])) && AT().keepReason(it0) !== 'ads';   /* patch MM; owner 12/16: ad money is never his */
  if (who && who.marketing === true && !mmOk) return { status: 403, out: { ok: false, error: 'This one needs an admin.' } };
  const office0 = mmOk || (!admin && it0.step === 'admin' && (it0.officeOk === true || escalatedOrDue(it0, Date.now())) && await isOffice(who));   /* patch SOC: officeOk (approval stage 2 / 3) */
  /* patch APOFFICE (owner 10/28): "anything a PM can approve, the office can approve too" — an item waiting at the PM step is
     the office's at once as well (approve / don't approve / edit). The office takes the PM's step only: a money / legal paper
     still goes on to Owner 1 or Owner 2 afterwards, exactly as after the PM. Whoever acts first wins (the claim below). */
  const OK4 = require('./_lib/office-kinds.js'), adminOnly = OK4.isAdminOnly(it0);
  /* patch APOFFICE4 (owner 10/30): "all auto text emails invoices whatever we need approved i want office to approve" — a
     customer / outside-facing kind is the office's at ANY step from the moment it is made, and her approval is final (no
     admin after her); an admin still may, whoever acts first wins (the claim below). Owner money / permission kinds
     (payroll, pay, offer letters, credits, ad spend, overrides, lead assignments …) are never the office's. */
  if (adminOnly && !admin && !isPm && !mmOk && await isOffice(who)) return { status: 403, out: { ok: false, adminOnly: true, error: 'This one is for Owner 1 or Owner 2 only (money / permission decision).' } };
  const pmOwns = it0.step === 'pm' && Array.isArray(it0.chain) && it0.chain.length > 0 && it0.officeMay !== true && !(it0.meta && it0.meta.officeOwn === true) && !require('./_lib/apprslim.js').officeBasic(it0);   /* patch APPRTRUST (owner 12/16): the job's people decide; the office only when that PM lets it */
  const officeAll = !admin && !mmOk && !adminOnly && !pmOwns && OK4.isOfficeKind(it0) && await isOffice(who);
  const officeStep = !admin && !mmOk && !adminOnly && it0.step === 'office' && await isOffice(who);   /* patch APPRTRUST: step 'office' (no one on the job / an office kind) */
  const office = officeAll || mmOk || officeStep || (!adminOnly && office0);
  const officePm = !admin && !office && !isPm && it0.step === 'pm' && !pmOwns && await isOffice(who);
  /* patch WELCOMEAPPR (owner 12/15: "as approvals to admin until January 1"; owner answer 12/15: the office may approve them too): the
     until-Jan-1 welcome / portal-invite card is decided by an admin or the office (by role) — never a PM, an APM or a superintendent */
  if (it0.meta && it0.meta.welcomeAppr === true && !admin && !office && /^(approve|reject|record|edit|delete|putback)$/.test(op)) return { status: 403, out: { ok: false, adminOnly: true, error: 'Until ' + SD.LABEL + ' an admin or the office approves the welcome / portal invite.' } };
  if (!admin && !office && !(it0.step === 'pm' && (isPm || officePm))) return { status: 403, out: { ok: false, error: it0.step === 'admin' ? 'This one needs Owner 1 or Owner 2 now (the office can take it after 24 hours).' : 'Only the job\'s PM (' + (it0.pm || 'none') + '), the office or an admin can approve this.' } };
  const now = new Date().toISOString(), me = { by: myName || who.email, email: low(who.email), role: admin ? 'admin' : mmOk ? 'marketing' : ((office || officePm) ? 'office' : (isApmStep ? (chainRole && chainRole !== 'pm' ? chainRole : 'apm') : 'pm')), at: now };
  if (/^(phone|tablet|computer)$/.test(low(body.device))) me.device = low(body.device);   /* AWAY: which device approved (the approval audit) */
  const auditIt = async function(decision, item){ if (op !== 'approve' && op !== 'reject' && op !== 'record' && op !== 'delete' && op !== 'putback' /* patch BIDASK */) return; try { await require('./_lib/apprping.js').audit({ key: 'ap2:' + id, src: 'queue', kind: s(it0.kind), title: s(it0.title) || s(it0.subject) || s(it0.kind), job: s(it0.jobName), decision: decision, by: me.by, email: me.email, role: me.role, device: me.device || '', since: s(it0.adminSince || it0.createdAt) }); } catch (e) {} };   /* AWAY */
  if (office && !officeAll && !officeStep && !it0.escalated && !it0.officeOk) { try { await escalateDue({ only: id }); } catch (e) {} }   /* patch APOFFICE4: not for her own kinds */
  const upd = async function(fn, check){ return kvListUpdate(AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x) return null; const ok = see && !require('./_lib/apprsee.js').still(x, see) ? false : fn(x);   /* APPRSAFE: still theirs to decide, in the same step */ if (ok === false) return { list: null, result: x }; x.updatedAt = new Date().toISOString(); return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && check(z)); }, result: x }; }); };
  if (postCard && op === 'editpost') return MPO.edit(it0, body, me);   /* patch MKTEITHER: change the words or the picture, still waiting */
  if (postCard && (op === 'edit' || op === 'record' || body.edit || body.noSend === true)) return { status: 409, out: { ok: false, error: 'This page is old. Reload it, then use the buttons on the post.', item: it0 } };   /* the old edit box holds the words of every network in one text */
  if (postCard && MPO.OPS[op] && !back) { const d1 = await MPO.decideOne(it0, op, body, me); if (d1.out.ok && op !== 'putback') { try { await require('./_lib/apprping.js').audit({ key: 'ap2:' + id + ':' + s(body.postId), src: 'queue', kind: s(it0.kind), title: s(it0.title), decision: op === 'leaveout' ? 'denied' : 'approved', by: me.by, email: me.email, role: me.role, device: me.device || '', since: s(it0.adminSince || it0.createdAt) }); } catch (e) {} } return d1; }   /* patch POSTCARDS: one post of the week alone */
  if (postCard && op === 'approve') { const st1 = await MPO.stopped(it0); if (st1) return { status: 409, out: { ok: false, error: st1, item: it0 } }; }   /* patch POSTCARDS */
  if (postCard && op === 'approve') { const nw = await MPO.changed(it0, body.seen); if (nw) return { status: 409, out: { ok: false, changed: true, error: 'The words, the picture or the time changed. Look at it again, then approve.', item: nw.item || it0 } }; }   /* nobody says yes to words he did not see */
  /* patch LEADSRC: a lead-source card is answered only with its own buttons (✅ GrayCo lead / 👤 own lead; an adjustment: add / none) by the
     Owner / Admin role — never approved, recorded, edited or sent like a customer e-mail */
  if (require('./_lib/leadsrcq.js').handles(it0.kind)) {
    if (op === 'lsdone') return require('./_lib/leadsrcq.js').done(it0, body, who, { admin: admin, upd: upd });
    return { status: 400, out: { ok: false, leadSource: true, error: 'Answer this one with its own buttons (✅ GrayCo lead / 👤 own lead).' } };
  }
  /* patch CARDSRC: "Release hold" — a person (who may approve this card) lifts a HOLD / DO NOT SEND; a SEND AFTER date waits for its day */
  /* patch BIDASK (owner 12/28: "need to be able to get things off this"; "clear, open and delete"): 🗑 Delete — the card leaves the list for the whole
     team and is kept (status 'removed', who + when, never purged). It is no decision: nothing is approved, sent, posted, paid or declined, the maker
     is not told and none of the kinds' onRejected / onApproved run. "Put it back" (putback) makes it wait again. Who may = who may decide it (above). */
  if (op === 'delete') {
    if (it0.status !== 'waiting') return { status: 409, out: { ok: false, error: 'It is being sent right now — look again in a minute.', item: it0 } };
    const rd = await upd(function(x){ if (x.status !== 'waiting') return false; x.status = 'removed'; x.removed = { by: me.by, email: me.email, role: me.role, at: now }; x.log = arr(x.log).concat([{ at: now, by: me.by, what: '🗑 Deleted from the list — not decided, nothing sent' }]).slice(-30); }, function(z){ return z.status === 'removed'; });
    if (!rd.ok || !rd.result || rd.result.status !== 'removed') return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: rd.result } };
    await auditIt('removed');
    return { status: 200, out: { ok: true, removed: true, sent: false, item: rd.result } };
  }
  if (op === 'putback') {
    const rb = await upd(function(x){ if (x.status !== 'removed') return false; x.status = 'waiting'; x.removedHistory = arr(x.removedHistory).concat([Object.assign({}, x.removed, { backBy: me.by, backAt: now })]).slice(-10); delete x.removed; x.putBackAt = now;
      if (x.step === 'admin') x.adminSince = now; x.log = arr(x.log).concat([{ at: now, by: me.by, what: '↩ Put back on the list' }]).slice(-30); }, function(z){ return z.status === 'waiting' && !z.removed; });
    if (!rb.ok || !rb.result || rb.result.status !== 'waiting') return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: rb.result } };
    try { await apprTodoBack(rb.result); } catch (e) {}
    await auditIt('putback');
    return { status: 200, out: { ok: true, back: true, sent: false, item: rb.result } };
  }
  if (op === 'holdrelease') {
    const hd = await holdForItem(it0);
    if (!hd) return { status: 200, out: { ok: true, item: it0, hold: null } };
    if (hd.active && hd.type === 'cowait') return { status: 409, out: { ok: false, hold: hd, error: hd.reason + ' — tap \u201cCO work done \u2192 invoice now\u201d when the work is done.' } };   /* patch CARDSRC */
    if (hd.active && !hd.needsPerson) return { status: 409, out: { ok: false, hold: hd, error: 'This one waits for its date (' + hd.reason + ') — it cannot be released early here.' } };
    const rr = await upd(function(x){ x.holdRelease = { sig: hd.sig, by: me.by, email: me.email, role: me.role, at: now, phrase: hd.phrase }; x.log = arr(x.log).concat([{ at: now, by: me.by, what: '\u25b6 Hold released (' + hd.phrase + ') — not sent; it still needs Approve & send' }]).slice(-30); }, function(z){ return !!(z.holdRelease && z.holdRelease.at === now); });
    if (!rr.ok || !rr.result) return { status: 409, out: { ok: false, error: 'Could not save it — look again.' } };
    return { status: 200, out: { ok: true, released: true, sent: false, item: rr.result, hold: await holdForItem(rr.result) } };
  }
  if (op === 'approve' && body.noSend !== true) { const hd = await holdForItem(it0); if (hd && hd.active) return { status: 409, out: { ok: false, held: true, hold: hd, error: holdSay(hd) } }; }   /* patch CARDSRC */
  if (op === 'approve' && body.noSend !== true && /^(invoice|final_invoice)$/.test(s(it0.kind)) && s((it0.meta || {}).invoiceId)) {   /* patch SENTFAIL: a draft never goes out from its card (a Send that failed put it back to draft): Send on the invoice does both */
    let ij = null; try { ij = invoiceAndJob(await crmData(true), s(it0.meta.invoiceId)); } catch (e) {}
    if (ij) { const tn = await require('./_lib/jobtrail-srv.js').finalStop(await crmData(true), ij.p, ij.r, kvRead); if (tn) return { status: 409, out: Object.assign({ ok: false, invoiceId: s(ij.r.id), projectId: s(ij.p.id) }, tn) }; }   /* patch JOBTRAIL */
    if (ij && low(ij.r.status) === 'draft') return { status: 409, out: { ok: false, draft: true, invoiceId: s(ij.r.id), error: 'This invoice is a draft. Press Send on the invoice (job → Invoices & Payments). This card then closes by itself.' } };
  }
  if (op === 'reject') {
    if (body.sendBack === true && s(body.reason).length < 3) return { status: 400, out: { ok: false, needsReason: true, error: 'A send-back needs a reason — say what needs fixing.' } };   /* patch APPRFAST */
    let massNo = '';
    const r = await upd(function(x){ if (x.status !== 'waiting' && !stale) return false; x.status = 'rejected'; x.rejectedBy = me.by; x.rejectedEmail = me.email; x.rejectedAt = now; x.reason = clip(body.reason, 500); if (s(x.kind) === 'mass_hold') massNo = s((x.meta || {}).mass); }, function(z){ return z.status === 'rejected'; });
    if (!r.ok || !r.result || r.result.status !== 'rejected') return { status: 409, out: { ok: false, error: 'Could not record it — try again.', item: r.result } };
    if (massNo) { try { await CQ().massReject(massNo); await massSettle(); } catch (e) {} }   /* patch NOMASS: nobody gets it */
    const m = it0.meta || {};
    if (mktLib().isMktKind(it0.kind)) { try { await mktLib().onRejected(r.result, me); } catch (e) {} }   /* patch MKT */
    if (s(it0.kind) === 'portal_publish' && (it0.meta || {}).gateKey) { try { const ks = Array.isArray(it0.meta.gateKeys) && it0.meta.gateKeys.length ? it0.meta.gateKeys : [it0.meta.gateKey]; for (const k of ks) await gateSet(k, 'rejected', me, clip(body.reason, 100)); } catch (e) {} }   /* + patch DOCBATCH: every file of a batch card */
    if (s(it0.kind) === 'sub_contact') { try { await subcLib().onRejected(exports._core, it0, me); } catch (e) {} }
    if (s(it0.kind) === 'design_style') { try { await require('./_lib/designstyles.js').onRejected(exports._core, Object.assign({}, it0, { reason: clip(body.reason, 500) }), me); } catch (e) {} }   /* patch ROOMDESIGN: customers keep what they see now; staff read why */
    if (s(it0.kind) === 'bid_review') { try { await require('./_lib/bidreview.js').onRejected(Object.assign({}, it0, { reason: clip(body.reason, 500) }), me); } catch (e) {} }   /* patch BIDPDF2: ✖ Don't include → archived as excluded (never deleted) */
    if (s(it0.kind) === 'portal_signup') { try { await require('./portal-access.js')._signup.onRejected(it0, me); } catch (e) {} }   /* patch PORTALSIGNUP: no access, nothing sent */
    if (s(it0.kind) === 'dup_review') { try { await require('./_lib/dupes.js').onRejected(it0, me); } catch (e) {} }   /* patch NODUPES: ✋ Not a duplicate — remembered for the pair, never asked again */
    if (/^preq_/.test(s(it0.kind))) { try { await require('./_lib/portalreq.js').onRejected(it0, me); } catch (e) {} }
    await auditIt('denied');   /* AWAY */   /* patch PORTALREQ: a reply not approved never shows */   /* patch SUBCONTACT: nothing is shared */   /* patch PORTALGATE: not approved → never in the portal */
    try {
      if (/final/.test(it0.kind) && m.invoiceId) await patchMail(m.invoiceId, { last_reminder_at: now, last_result: 'rejected' });
      if (it0.kind === 'portal_docs' && m.batch) await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + encodeURIComponent(m.batch), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: 'rejected' }) });
    } catch (e) {}
    return { status: 200, out: { ok: true, item: r.result } };
  }
  /* patch PAUSE: "✅ Approve as record-only" — admins back-entering old work. The item is closed as handled
     (status "recorded"), the approval is kept on it, and NOTHING is sent — on or off data-entry mode. A final
     invoice's mail row is stamped like a "don't approve" so the automatic run does not send it later either. */
  if (op === 'record') {
    if (!admin) return { status: 403, out: { ok: false, error: 'Only an admin can record an approval without sending it.' } };
    const r = await upd(function(x){
      if (x.status !== 'waiting' && !stale) return false;
      x.status = 'recorded'; x.recordOnly = true; x.recordedBy = me.by; x.recordedEmail = me.email; x.recordedAt = now;
      x.approvals = (x.approvals || []).concat([Object.assign({ step: x.step, recordOnly: true }, me)]);
    }, function(z){ return z.status === 'recorded' && z.recordedAt === now; });
    if (!r.ok || !r.result || r.result.status !== 'recorded') return { status: 409, out: { ok: false, error: 'Could not record it — try again.', item: r.result } };
    const m = it0.meta || {};
    try {
      if (/final/.test(it0.kind) && m.invoiceId) await patchMail(m.invoiceId, { last_reminder_at: now, last_result: 'recorded' });
      if (s(it0.kind) === 'portal_publish' && m.gateKey) { const ks = Array.isArray(m.gateKeys) && m.gateKeys.length ? m.gateKeys : [m.gateKey]; for (const k of ks) await gateSet(k, 'recorded', me, 'record-only'); }   /* patch PORTALGATE: recorded, never shown (+ DOCBATCH: every file of a batch card) */
      if (it0.kind === 'portal_docs' && m.batch) await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + encodeURIComponent(m.batch), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: 'recorded' }) });
    } catch (e) {}
    await auditIt('recorded');   /* AWAY */
    return { status: 200, out: { ok: true, recorded: true, sent: false, item: r.result } };
  }
  const edit = body.edit && typeof body.edit === 'object' ? body.edit : null;
  /* patch AP2: whoever must act now can open it, change To / CC / subject / body (a text: the message) and save it
     without approving; the next approver sees the edited e-mail and "edited by X" */
  const bad = editProblem(edit);
  if (bad) return { status: 400, out: { ok: false, error: bad } };
  if (op === 'edit') {
    if (!edit) return { status: 400, out: { ok: false, error: 'Nothing to save.' } };
    const re = await upd(function(x){ if (x.status !== 'waiting') return false; applyEdit(x, edit, me); }, function(z){ return z.editedAt === now; });
    if (!re.ok || !re.result || re.result.editedAt !== now) return { status: 409, out: { ok: false, error: 'Could not save it — look again.', item: re.result } };
    return { status: 200, out: { ok: true, saved: true, item: re.result } };
  }
  if (op !== 'approve') return { status: 400, out: { ok: false, error: 'Bad request' } };
  if (body.noSend === true) return approveNoSend(it0, body, me, { admin: admin, office: office, stale: stale, now: now, upd: upd });   /* APPRNOSEND: */
  const subcSel = s(it0.kind) === 'sub_contact' ? subcLib().sanitizeSel(body.share) : null;   /* patch SUBCONTACT: approving = the picker's selection */
  if (s(it0.kind) === 'sub_contact' && subcLib().selectionProblem(body.share)) return { status: 400, out: { ok: false, pick: true, error: subcLib().selectionProblem(body.share) } };
  /* patch SUBSIGN: a sub's paper — the sub it goes to (matched, or the person's pick); no match → the CRM's picker (nothing recorded yet) */
  let ssPick = '';
  if (s(it0.kind) === 'portal_publish') {
    const pk = await payKeep(it0), all = strs((it0.meta || {}).gateKeys).length || 1; if (pk.length && pk.length >= all) { try { await gateClose(await crmData(true)); } catch (e) {} return { status: 409, out: { ok: false, kept: true, error: 'This certified payroll stays on the job in the CRM. It goes in no portal, so this card is closed.' } }; }   /* patch PAYROLLWALL */
    let pl = null; try { pl = await subPaperPlan(it0); } catch (e) { pl = null; }
    if (pl && pl.sub) {
      const pick = s(body.subPick), byKind = pl.c.why === 'kind' && !pl.c.named;
      if (pick && !(pick === 'customer' ? byKind : pl.c.cands.some(function(c){ return c.id === pick; }) || (pl.c.match && pl.c.match.id === pick))) return { status: 400, out: { ok: false, error: pick === 'customer' ? 'This paper names a sub — it goes in the sub’s portal, never the customer’s.' : 'That sub is not on this job.' } };
      if (!pick && !(pl.c.match && pl.c.match.id)) return { status: 409, out: { ok: false, needSub: true, error: 'Pick the sub — this paper goes in a sub’s portal, never the customer’s.', title: s(pl.doc.name), named: pl.c.named, kind: pl.c.kindLabel, allowCustomer: byKind,
        subs: pl.c.cands.map(function(c){ return { id: c.id, name: c.name, contact: c.contact, trade: c.trade }; }) } };
      ssPick = pick || pl.c.match.id;
    }
  }
  const last = admin || office || it0.steps.indexOf(it0.step) >= it0.steps.length - 1;
  const claim = 'c' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  /* patch CUSTQUIET: the final approval inside 7 PM–7 AM Central is recorded now and the item is SCHEDULED for 7:00 AM
     (cust-release.js sends it then, once). Only an admin's "Send now (emergency)" (sendNow) sends it at once. */
  const dvW = (function(){ try { const c = CQ().ctx(), k = c && c.meta && c.meta.davisWeek; return !!k && k.bill === id; } catch (e) { return false; } })();   /* patch DAVISWEEK: the green "Send week" button on the job — a person's own send, it goes now */
  const cqNowMs = Date.now(), cqOverride = (body.sendNow === true && admin) || dvW;
  const cqHold = last && !CQ().off() && cqHoldsKind(it0.kind) && cqClosed(it0, cqNowMs) && !cqOverride;
  if (last) { const wo = HC().wordsOld(it0, edit); if (wo) return { status: 409, out: { ok: false, needsEdit: true, error: wo, item: it0 } }; }   /* HELDCHECK: never the old amount */
  const hcSeen = cqHold ? await HC().snapNow(it0) : undefined;
  let r = await upd(function(x){
    if (x.status !== 'waiting' && !(x.status === 'sending' && stale)) return false;
    if (last) { x.seen = hcSeen; delete x.changed; delete x.stillSend; delete x.autoFailed; }
    if (edit) applyEdit(x, edit, me);
    if (subcSel) x.meta = Object.assign({}, x.meta || {}, { share: subcSel });   /* patch SUBCONTACT */
    if (ssPick) x.meta = Object.assign({}, x.meta || {}, { subPick: ssPick });   /* patch SUBSIGN */
    x.approvals = (x.approvals || []).concat([Object.assign({ step: x.step }, me)]);
    if (last && cqHold) { x.status = 'scheduled'; x.claim = claim; x.releaseAt = cqNext(it0, cqNowMs); x.scheduledAt = now; x.scheduledBy = me.by; x.scheduledMe = me; x.lastError = ''; }
    else if (last) { x.status = 'sending'; x.claim = claim; }
    else { x.step = x.steps[x.steps.indexOf(x.step) + 1]; if (x.step === 'admin') x.adminSince = now; }   /* patch AP4: the 24 hours start */
  }, function(z){ return last ? z.claim === claim : z.step !== it0.step; });
  if (!r.ok || !r.result || (last && r.result.claim !== claim)) return { status: 409, out: { ok: false, error: 'Someone else is on this one — look again.', item: r.result } };
  await auditIt('approved');   /* AWAY: the approval is recorded on the item; the audit keeps who / when / which device */
  if (!last) return { status: 200, out: { ok: true, item: r.result, next: r.result.step } };
  if (cqHold) return { status: 200, out: { ok: true, item: r.result, sent: false, scheduled: true, releaseAt: r.result.releaseAt, say: postCard ? await MPO.heldSay(it0, Date.parse(r.result.releaseAt)) /* patch MKTEITHER */ : cqSay(it0), overrideRefused: body.sendNow === true && !admin } };   /* patch CUSTQUIET */
  const sent = await CQ().run(dvW ? 'manual' : cqOverride ? 'override' : null, function(){ return aqSendHold(r.result, now); });   /* patch CUSTQUIET: an admin's emergency send goes now */   /* WELCOMEAPPR item 4: aqSendHold */
  const stOk = sent.ok ? 'sent' : sent.pauseHeld || sent.capped ? 'scheduled' : sent.startOff ? 'expired' : 'waiting';
  r = await upd(function(x){
    if (x.claim !== claim) return false;
    if (sent.ok) { x.status = 'sent'; x.sentAt = new Date().toISOString(); x.sentBy = me.by; x.went = s(sent.went); x.lastError = ''; if (sent.pauseNote || sent.note) x.note = sent.pauseNote || sent.note; }
    else if (sent.capped) capHoldOn(x, me, new Date().toISOString(), sent);
    else if (sent.pauseHeld) pauseHoldOn(x, me, new Date().toISOString(), sent.seen);   /* patch WELCOMEAPPR item 4 */
    else if (sent.startOff) startOffOn(x, sent.error);   /* patch NEWONLY */
    else { x.status = 'waiting'; x.lastError = sent.error; }
  }, function(z){ return z.status === stOk; });
  const item = r.result || it0;
  if (sent.capped) return { status: 200, out: { ok: true, item: item, sent: false, scheduled: true, releaseAt: s(item.releaseAt), say: s(sent.error) || CAP_SAY } };
  if (sent.startOff) return { status: 200, out: { ok: true, item: item, sent: false, startOff: true, say: sent.error } };   /* patch NEWONLY */
  if (sent.pauseHeld) return { status: 200, out: { ok: true, item: item, sent: false, held: true, pauseHeld: true, say: pauseHeldSay() } };   /* patch WELCOMEAPPR item 4 */
  if (sent.ok && s(item.kind) !== 'portal_publish') { try { await gateFromMail(item, me); } catch (e) {} }   /* patch PORTALGATE */
  if (sent.ok) { try { await require('./_lib/capp.js').onPublished(exports._core, item); } catch (e) {} }   /* patch PORTALAPP: one push to the customer's installed app (consent + keys; held 7 PM–7 AM) */
  if (!sent.ok) return { status: 502, out: { ok: false, error: sent.error, item: item } };
  if (postCard) {   /* patch MKTEITHER: the yes is saved first, then what is due goes out now; the person is told what really happened */
    let ps = null; try { ps = await MPO.afterYes(item); } catch (e) { ps = null; }
    if (ps) { try { await upd(function(x){ x.post = ps; }, function(z){ return !!z.post; }); } catch (e) {} item.post = ps; }
    return { status: 200, out: { ok: true, item: item, sent: true, post: ps, say: s(ps && ps.say) || 'Approved. It posts within 15 minutes.', retry: !!(ps && ps.retry), posted: !!(ps && ps.posted) } };
  }
  return { status: 200, out: { ok: true, item: item, sent: true, invoiceId: s((item.meta || {}).invoiceId), subPortal: s(sent.subPortal) || undefined } };   /* + patch SUBSIGN: subPortal */
}
/* ── patch CUSTQUIET: scheduled approvals (approved 7 PM–7 AM Central) go out at 7:00 AM — cust-release.js calls
   releaseScheduled every 10 minutes; each item is claimed (status sending + a claim) before it is sent, so two runs, or
   a run and an admin's "Send now", never send the same one twice. Oldest approval first. ── */
async function sendScheduled(id, how, me){
  const claim = 'q' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), at0 = new Date().toISOString();
  let r = await kvListUpdate(AQ_KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x || x.status !== 'scheduled' || Array.isArray(x.massHeld)) return { list: null, result: x };
    x.status = 'sending'; x.claim = claim; x.updatedAt = at0;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.claim === claim); }, result: x };
  });
  if (!r || !r.ok || !r.result || r.result.claim !== claim) return { ok: false, skipped: true, item: r && r.result };
  const wasHeld = r.result.pauseHeld === true, stale = wasHeld || cqCust(r.result) ? pauseStale(r.result, Date.now()) : '';   /* CUST95: an approved message whose appointment passed is never sent late */   /* patch WELCOMEAPPR item 4 */
  /* HELDCHECK (12/24): voided, paid, changed … since it was approved → never the old message; not readable → the next run asks again */
  const hv = stale || NCU().cardOld(r.result) ? {} : await HC().check(r.result, Date.now());
  if (hv.later || hv.drop || hv.again) return heldOutcome(r.result, claim, hv);
  const sent = stale ? { ok: false, expired: true, error: 'Expired, not sent — ' + stale + '.' } : await CQ().run(how, function(){ return aqSendHold(wasHeld ? Object.assign({}, r.result, { _pauseRelease: true }) : r.result, at0); }, wasHeld && how === 'release' ? { backlog: 1 } : undefined);
  const who0 = me || r.result.scheduledMe || { by: r.result.scheduledBy || 'GrayCo' };
  const stOk = sent.ok ? 'sent' : sent.pauseHeld || sent.capped ? 'scheduled' : sent.expired ? 'expired' : 'waiting';
  r = await kvListUpdate(AQ_KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x || x.claim !== claim) return null;
    const t1 = new Date().toISOString();
    if (sent.ok) { x.status = 'sent'; x.sentAt = t1; x.sentBy = s(who0.by); x.went = s(sent.went); x.releasedAt = t1; x.releasedHow = how; x.lastError = ''; if (sent.pauseNote) x.note = sent.pauseNote; if (wasHeld) x.pauseReleased = t1; }
    else if (sent.capped) capHoldOn(x, null, t1, sent);
    else if (sent.pauseHeld) pauseHoldOn(x, null, t1, sent.seen);   /* still in data-entry mode (e.g. "Send now"): held again, never "sent" */
    else if (sent.startOff) startOffOn(x, sent.error);
    else if (stOk === 'expired') { x.status = 'expired'; x.expiredAt = t1; x.lastError = ''; x.note = sent.error; x.log = arr(x.log).concat([{ at: t1, by: 'GrayCo', what: sent.error }]).slice(-30); }   /* kept on the list, never deleted */
    else { x.status = 'waiting'; x.lastError = sent.error; }
    x.updatedAt = t1;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.status === stOk); }, result: x };
  });
  if (sent.capped) return { ok: false, held: true, capped: true, item: (r && r.result) || null, error: s(sent.error) || CAP_SAY };
  if (sent.pauseHeld) return { ok: false, held: true, pauseHeld: true, item: (r && r.result) || null, error: pauseHeldSay() };
  const item = (r && r.result) || null;
  if (sent.ok && item && s(item.kind) !== 'portal_publish') { try { await gateFromMail(item, who0); } catch (e) {} }   /* patch PORTALGATE */
  if (sent.ok && item) { try { await require('./_lib/capp.js').onPublished(exports._core, item); } catch (e) {} }   /* patch PORTALAPP (r17h): a 7 AM release / "Send now" pushes to the installed app too (held 7 PM–7 AM) */
  return { ok: !!sent.ok, item: item, error: sent.ok ? '' : sent.error };
}
/* HELDCHECK: what happens to a message that may not go as it was approved. Nothing is deleted: it stays on the list with the reason. */
async function heldOutcome(item, claim, v){
  const id = s(item.id), nowMs = Date.now(), at = new Date(nowMs).toISOString(), t0 = Date.parse(s(item.unreadSince)) || nowMs;
  const lost = v.later && nowMs - t0 > 864e5;   /* a whole day not readable: a person looks */
  const say = v.drop ? 'Not sent: ' + v.drop + '.' : v.later ? (lost ? 'Not sent: ' + v.later + ' for a day. Look again.' : '') : 'Not sent: changed since it was approved — ' + v.again.join(', ') + '. Look again.';
  let fr = null; if (v.again && /^(invoice|final_invoice|final_reminder)$/.test(s(item.kind)) && !item.editedBy) { try { fr = await freshInvoiceCard(item); } catch (e) { fr = null; } }
  const st = v.drop ? 'expired' : v.later && !lost ? 'scheduled' : 'waiting';
  const r = await kvListUpdate(AQ_KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === id; }); if (!x || x.claim !== claim) return null;
    x.status = st; x.updatedAt = at;
    if (v.drop) { x.expiredAt = at; x.note = say; x.lastError = ''; }
    else if (st === 'scheduled') x.unreadSince = s(x.unreadSince) || at;
    else { heldBack(x, say, at); if (v.to) { x.to = v.to; } if (fr) Object.keys(fr).forEach(function(k){ if (fr[k] === undefined) delete x[k]; else x[k] = fr[k]; }); if (v.again) x.changed = { at: at, words: v.words === true && !fr, say: v.again.join(', ') }; }
    if (st !== 'scheduled') x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: say }]).slice(-30);
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !!(z && z.status === st && z.updatedAt === at); }, result: x };
  });
  const x = (r && r.result) || item;
  if (r && r.ok && st !== 'scheduled' && !v.quiet) { try { await heldTodo(x, say); } catch (e) {} }
  return { ok: false, notSent: say, later: st === 'scheduled', heldCheck: v.drop ? 'drop' : st === 'scheduled' ? 'later' : 'again', item: x, error: say || 'Not readable just now — it is tried again.' };
}
/* back to Approvals: a person decides, it never goes by itself any more */
function heldBack(x, say, at){
  if (x.pauseHeld === true) x.wasHeld = true;
  x.status = 'waiting'; x.lastError = say; x.autoFailed = { at: at, error: clip(say, 160) }; if (x.step === 'admin') x.adminSince = at;
  if (x.meta && x.meta.goesAlone) { x.meta = Object.assign({}, x.meta); delete x.meta.goesAlone; }   /* a person decides now */
  ['pauseHeld', 'pauseHeld0', 'heldSay', 'releaseAt', 'scheduledAt', 'scheduledBy', 'scheduledMe', 'unreadSince', 'seen', 'autoApproved', 'trustRun'].forEach(function(k){ delete x[k]; });
}
/* one To-Do for the job's PM, else the office: why it did not go */
async function heldTodo(x, say){
  let d = {}; try { d = await crmData(false); } catch (e) {}
  const to = /@/.test(s(x.pmEmail)) ? [low(x.pmEmail)] : officeEmails(d), id = 'appr_todo_' + s(x.id), at = new Date().toISOString(), label = (x.status === 'waiting' ? '👀 Look again: ' : 'Not sent: ') + clip(s(x.title) || s(x.subject), 120), open = x.status === 'waiting';
  const f = { id: open ? id : 'held_not_' + s(x.id), label: label, note: say, kind: 'appr', apprId: s(x.id), link: '#appr=' + encodeURIComponent(s(x.id)), assignees: to, addedBy: 'Approvals', addedAt: at, updatedAt: at, done: false };
  return kvListUpdate('gc_office_tasks', function(l){ return { list: l.filter(function(t){ return s(t && t.id) !== f.id; }).concat([f]), check: function(l2){ return l2.some(function(t){ return t && s(t.id) === f.id && t.updatedAt === at; }); } }; });
}
/* the invoice's card made new from the invoice as it is now (nobody changed its words) */
async function freshInvoiceCard(item, d0, hand){
  const d = d0 || await crmData(true), ij = invoiceAndJob(d, s((item.meta || {}).invoiceId)); if (!ij) return null;
  const fk = /^final_(invoice|reminder)$/.test(s(item.kind)) ? s(item.kind) : ''; let f = invCardParts(d, ij.p, ij.r), due = null;
  if (fk) {   /* the final invoice's own letter (runReminders), with today's amount */
    const v = await buildView(d, ij.p, { keepInv: s(ij.r.id) }), jn = v.job.name || 'your job'; due = v.money && v.money.due;
    f = { title: s(item.title), subject: fk === 'final_invoice' ? 'Your final invoice from GrayCo — ' + jn : 'Friendly reminder: your GrayCo invoice — ' + jn, html: mailHtml(fk === 'final_invoice' ? 'first' : 'reminder', v, LINK_PH), meta: Object.assign({}, f.meta, { amount: money(due), balance: invBalance(ij.r) }) };
  }
  const had = arr(item.edits).length ? {} : { to: s(item.to) };
  let o = { id: s(item.id), kind: fk || 'invoice', channel: 'email', to: s((((item.meta || {}).reach || {}).was || {}).to) || had.to || s(item.to), title: f.title, subject: f.subject, html: f.html, meta: Object.assign({}, item.meta, f.meta) };
  const mail = low(ij.p.clientEmail || ij.p.customerEmail || ij.p.email); if (mail && (!arr(item.edits).some(function(e){ return (e.fields || []).indexOf('to') >= 0; }) || (item.seen && item.seen.job && low(o.to) === s(item.seen.job.email)))) o.to = mail;
  delete o.meta.reach; delete o.meta.coWait;
  let rr = null; try { rr = await CR().routeFor(d, ij.p, fk || 'invoice', { email: o.to, phone: '', hand: hand === true || !NCU().byCrm(item, item) }); } catch (e) { rr = null; }
  if (!rr || !/^(portal|text)$/.test(rr.route)) { try { o = AM().addressItem(d, ij.p, o, null); } catch (e) {} }
  o.text = htmlText(o.html);
  if (rr && rr.route !== 'none') { try { CR().shapeItem(o, rr, CR().words(fk || 'invoice', { job: s(ij.p.name), number: s(f.meta.invoiceNumber), amount: fk ? due : f.meta.balance }), textHtml); } catch (e) {} }
  return { title: o.title, subject: o.subject, html: o.html, text: o.text, to: o.to, channel: o.channel, meta: o.meta, toMore: o.toMore, cc: o.cc, apAuto: o.apAuto };
}
/* data-entry mode switched on again after January 8 (owner: never a mass send): what was approved more than 7 days ago does not go by itself — it comes back as one list, one To-Do */
async function heldTooOld(due, nowMs){
  const data = await crmData(true), old = due.filter(function(x){ return cqCust(x) && HC().tooOld(x, nowMs) && !pauseStale(x, nowMs); }), ask = [];
  for (const x of old) { const v = await HC().check(x, nowMs, data); if (!v.drop && !v.later && !v.again) ask.push(s(x.id)); }
  if (!ask.length) return [];
  const at = new Date(nowMs).toISOString(), hit = [];
  const r = await kvListUpdate(AQ_KEY, function(l){ hit.length = 0;
    l.forEach(function(x){ if (!x || ask.indexOf(s(x.id)) < 0 || x.status !== 'scheduled') return; const a = HC().tooOld(x, nowMs); if (!a) return;
      const say = 'Approved on ' + HC().dayL(a) + ' and held by data-entry mode. Still send this?'; heldBack(x, say, at); x.stillSend = { at: at, approvedAt: new Date(a).toISOString() }; x.escalated = { at: at, why: 'Approved more than 7 days ago' }; x.updatedAt = at; hit.push(x);
      x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: say }]).slice(-30); });
    return hit.length ? { list: l, check: function(l2){ return hit.every(function(h){ return l2.some(function(z){ return z && s(z.id) === s(h.id) && z.updatedAt === at; }); }); } } : null; });
  if (!r || !r.ok) return ask;
  if (hit.length) { let d = {}; try { d = await crmData(false); } catch (e) {} const who = officeEmails(d).concat(adminEmails(d)).filter(function(e, i, l){ return l.indexOf(e) === i; });
    await officeTodo('held_still_' + at.slice(0, 10), 'Still send these? ' + hit.length + ' message' + (hit.length === 1 ? '' : 's') + ' approved more than 7 days ago', 'They were held by data-entry mode and are more than 7 days old, so nothing went out. Open Approvals: send or don’t send each one. ' + hit.slice(0, 12).map(function(x){ return '• ' + clip(s(x.title) || s(x.subject), 90); }).join(' '), { kind: 'appr', link: '#approvals', assignees: who }); }
  return ask;
}
async function releaseScheduled(opts){
  opts = opts || {};
  const nowMs = opts.now || Date.now();
  if (CQ().postQuiet(nowMs) && !opts.force) return { ok: true, quiet: true, sent: 0 };
  if (NCU().started()) { try { await NCU().sweep(); } catch (e) {} }   /* patch NEWONLY: what is from before January 8 never goes (each card is asked again below) */
  const cur = await kvListRead(AQ_KEY);
  if (!cur) return { ok: false, error: 'Could not read the approvals list.' };
  /* patch WELCOMEAPPR item 4: a card held for data-entry mode goes once the pause is over */
  let paused = true;
  if (cur.list.some(function(x){ return x && x.status === 'scheduled' && x.pauseHeld === true; })) { try { paused = !!(await require('./_lib/pause.js').isPaused({ fresh: true })); } catch (e) { paused = true; } }
  const due = cur.list.filter(function(x){ return x && x.status === 'scheduled' && !Array.isArray(x.massHeld) && (x.pauseHeld === true ? !paused && !(x.cappedAt && Date.parse(x.releaseAt || 0) > nowMs) : Date.parse(x.releaseAt || 0) <= nowMs); })
    .sort(function(a, b){ return s(a.scheduledAt).localeCompare(s(b.scheduledAt)) || s(a.id).localeCompare(s(b.id)); });
  const out = { ok: true, sent: 0, failed: 0, items: [] };
  /* HELDCHECK: old held messages come back as a question; the records are read once for this run */
  let hcData = null, hcAsk = []; if (!opts.force && due.some(function(x){ return HC().tooOld(x, nowMs); })) { try { hcAsk = await heldTooOld(due, nowMs); } catch (e) { return { ok: false, error: 'Could not look at the held messages — the next run tries again.', sent: 0 }; } out.ask = hcAsk.length; }
  let turn = false;   /* patch CUST95: at most ONE customer card per run, only when custquiet has a slot (some minutes after the last one; a card nobody clicked also keeps to 1 a day / 3 a week per customer) */
  for (const x of due) {
    if (NCU().cardOld(x)) { await sendScheduled(x.id, 'release', null); out.before = (out.before || 0) + 1; continue; }
    if (hcAsk.indexOf(s(x.id)) >= 0) continue;
    if (cqCust(x) && !opts.force && !CQ().off()) {
      if (turn || CQ().quiet(nowMs)) { out.waiting = (out.waiting || 0) + 1; continue; }
      let hv = {}; if (!pauseStale(x, nowMs)) { try { hcData = hcData || await crmData(true); hv = await HC().check(x, nowMs, hcData); } catch (e) { hv = { later: 'x' }; } }
      if (!pauseStale(x, nowMs) && !hv.drop && !hv.again && !hv.later) {   /* HELDCHECK: what does not go takes no turn */
        let sl = null; try { sl = await CQ().slot({ who: cqWho(x), key: (janPass(x) || {}).apptWelcome || 'aq:' + s(x.id) /* the welcome asks for its turn once more under its own key: the same turn */, auto: !!x.autoApproved }); } catch (e) { sl = { ok: false }; }
        if (!sl.ok) { out.waiting = (out.waiting || 0) + 1; continue; }
        turn = true;
      }
    }
    const r = await sendScheduled(x.id, 'release', null);
    if (r.skipped) continue;
    if (r.pauseHeld || r.capped) { out.held = (out.held || 0) + 1; continue; }   /* WELCOMEAPPR item 4 */
    if (r.heldCheck) { out[r.heldCheck] = (out[r.heldCheck] || 0) + 1; continue; }   /* HELDCHECK */
    if (r.ok) out.sent++; else out.failed++;
    out.items.push({ id: s(x.id), kind: s(x.kind), ok: !!r.ok, error: r.error || '' });
  }
  return out;
}
/* ── patch AP4 (owner, 21 Oct 2026): "If Nick and Wesley do not approve by 24 hours, then it goes to the office to
   approve." An item at the ADMIN step (money / legal after the PM, or a job with no PM) that nobody approved or
   rejected within 24 hours of reaching that step is escalated: the office (gc_staff role office, or a CRM user whose
   role says Office) may then approve, edit or not approve it; the admins still can too — whoever acts first wins,
   and the approval records who, with which role, and when. PM-step items are not escalated: the office may take them at once (patch APOFFICE). Run every 15 minutes
   (approval-escalate.js) and whenever the CRM shows a list (op "escalate"). On escalation: once, an office to-do,
   a CRM notice for the office and for the admins (gc_kv "gc_appr_notices"), and a phone push to both. ── */
const ESC_MS = 24 * 3600e3;
/* PORTAL48 (owner 11/16): an approval from the customer-portal side (portal posts / messages / shares / documents / links, the
   replies to portal requests, the weekly update) that no admin approved within 48 hours → the office, "waited 48 h for an admin".
   Every other admin-step item keeps the 24 hours; the PM step's 24 hours (pmEsc) stays. */
const PORTAL_ESC_MS = 48 * 3600e3;
function portalSide(x){ const k = low(x && x.kind); return /^(portal_|preq_|gcp_)/.test(k) || /^(portal|weekly_update|announcement|cust_message|customer_message)$/.test(k) || !!(x && x.meta && x.meta.portal === true); }
function escMsOf(x){ return portalSide(x) ? PORTAL_ESC_MS : ESC_MS; }
function adminSinceMs(x){
  if (x.adminSince) return Date.parse(x.adminSince);
  const ap = (x.approvals || []).filter(function(a){ return a && a.step === 'pm'; }).slice(-1)[0];   /* older items: when the PM approved */
  return Date.parse((ap && ap.at) || x.createdAt || 0);
}
function escalatedOrDue(x, nowMs){ return !!(x && x.status === 'waiting' && x.step === 'admin' && !(x.holder && x.holder.role === 'marketing') && (x.escalated || nowMs - adminSinceMs(x) >= escMsOf(x))); }   /* PORTAL48: 48 h for portal-side items */
async function isOffice(who){
  if (/office/.test(low(who.role))) return true;
  try { const d = await crmData(false); const u = arr(d.users).find(function(x){ return low(x.email) === low(who.email); }); return !!(u && u.active !== false && /office/i.test(s(u.role))); } catch (e) { return false; }
}
function peopleOf(data, test){ return arr(data.users).filter(function(u){ return u && u.active !== false && /@/.test(s(u.email)) && test(u); }).map(function(u){ return low(u.email); }).filter(function(e, i, a){ return a.indexOf(e) === i; }); }
function officeEmails(data){ return peopleOf(data, function(u){ return /office/i.test(s(u.role)) && !/^admin$/i.test(s(u.role)); }); }
function adminEmails(data){ return peopleOf(data, function(u){ return /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner'; }); }
let webPushLib;
async function pushTo(emails, p){
  const pub = s(process.env.VAPID_PUBLIC_KEY), priv = s(process.env.VAPID_PRIVATE_KEY);
  const wp = exports._core && exports._core._webPush || (webPushLib !== undefined ? webPushLib : (webPushLib = (function(){ try { return require('web-push'); } catch (e) { return require('./_lib/staffpush.js').compat(); } })()));   /* AWAY: web-push is not installed — Node's own crypto (_lib/staffpush.js) */
  if (!wp || ((!pub || !priv) && !(exports._core && exports._core._webPush))) return { sent: 0, why: 'phone push is not set up' };
  try { emails = require('./_lib/away.js').redirect(emails, await require('./_lib/away.js').activeNow()); } catch (e) {}   /* AWAY: an admin on 🏖 Away gets no push */
  try { if (pub && priv) wp.setVapidDetails(s(process.env.VAPID_SUBJECT) || 'mailto:office@grayco-cs.com', pub, priv); } catch (e) { return { sent: 0, why: 'bad VAPID keys' }; }
  const payload = JSON.stringify({ title: p.title, body: p.body, link: (/^https:\/\//.test(s(p.url)) ? s(p.url) : '') || baseUrl({}) + '/#todo', tag: p.tag });   /* AWAY: the caller's deep link when it gives one */
  let sent = 0;
  for (const email of emails) {
    let subs = []; try { subs = arr((await kvRead(['gc_push_subs__' + email]))['gc_push_subs__' + email]).filter(function(x){ return x && x.endpoint && x.keys; }); } catch (e) {}
    for (const sub of subs) { try { await wp.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 86400 }); sent++; } catch (e) {} }
  }
  return { sent: sent };
}
async function escalateDue(opts){
  opts = opts || {};
  const nowMs = opts.now ? +new Date(opts.now) : Date.now(), at = new Date(nowMs).toISOString();
  let fresh = [];
  const r = await kvListUpdate(AQ_KEY, function(l){
    fresh = [];
    l.forEach(function(x){
      if (!x || x.escalated || require('./_lib/mktpost.js').isPost(x) /* patch MKTEITHER: a post nags nobody */ || (opts.only && s(x.id) !== s(opts.only))) return;
      if (require('./_lib/office-kinds.js').isAdminOnly(x)) return;   /* patch APOFFICE4: owner money / permission kinds stay with Owner 1 and Owner 2 */
      const pmDue = x.pmEsc === true && x.status === 'waiting' && x.step === 'pm' && nowMs - Date.parse(x.createdAt || 0) >= ESC_MS;   /* patch SUBCONTACT: the PM did not answer → the office */
      if (!pmDue && !escalatedOrDue(x, nowMs)) return;
      if (pmDue) { x.step = 'admin'; x.adminSince = at; }
      x.escalated = { at: at, why: pmDue ? 'The PM did not answer in 24 hours' : portalSide(x) ? 'Waited 48 h for an admin' : 'Owner 1 and Owner 2 did not answer in 24 hours' };   /* PORTAL48 */ x.updatedAt = at; fresh.push(x);
    });
    if (!fresh.length) return null;
    const ids = fresh.map(function(x){ return s(x.id); });
    return { list: l, check: function(l2){ return ids.every(function(id){ const z = l2.find(function(y){ return s(y.id) === id; }); return !!(z && z.escalated); }); }, result: ids };
  });
  if (!r.ok) return { ok: false, error: r.error };
  if (!fresh.length) return { ok: true, escalated: 0 };
  /* tell them, once (only this run marked these) */
  let data = {}; try { data = await crmData(true); } catch (e) {}
  const office = officeEmails(data), admins = adminEmails(data), notices = [];
  for (const x of fresh) {
    const title = s(x.title) || ((x.kind || '').replace(/_/g, ' ') + ' — ' + s(x.jobName));
    const why = s(x.escalated && x.escalated.why) || 'Owner 1 and Owner 2 did not answer in 24 hours';   /* patch SUBCONTACT */
    await officeTodo('appr_esc_' + s(x.id), '⏫ Approve: ' + clip(title, 120), why + '. You can approve, edit or not approve it now: ✅ Approvals in To-Do, or the green APPROVE button.');
    notices.push({ id: 'esc_office_' + s(x.id), to: 'office', itemId: s(x.id), at: at, text: '⏫ For you to approve: ' + clip(title, 120) + ' — ' + why + '.' });
    const hrs = /48 h/.test(why) ? '48h' : '24h';   /* PORTAL48 */
    notices.push({ id: 'esc_admins_' + s(x.id), to: 'admins', itemId: s(x.id), at: at, text: '⏫ Sent to the office after ' + hrs + ': ' + clip(title, 120) + '. You can still approve it.' });
    await pushTo(office, { title: '⏫ Approval for the office', body: clip(title, 120) + ' — ' + (hrs === '48h' ? 'waited 48 h for an admin' : 'admins didn\'t answer in 24h'), tag: 'appr-esc-' + s(x.id), url: baseUrl({}) + '/#appr=' + encodeURIComponent(s(x.id)) });
    await pushTo(admins, { title: 'Sent to the office after ' + hrs, body: clip(title, 120), tag: 'appr-esc-admin-' + s(x.id), url: baseUrl({}) + '/#appr=' + encodeURIComponent(s(x.id)) });
  }
  await kvListUpdate('gc_appr_notices', function(l){
    const have = {}; l.forEach(function(n){ have[s(n && n.id)] = 1; });
    const add = notices.filter(function(n){ return !have[n.id]; }); if (!add.length) return null;
    return { list: l.concat(add).slice(-300), check: function(l2){ return add.every(function(n){ return l2.some(function(m){ return m && m.id === n.id; }); }); } };
  });
  return { ok: true, escalated: fresh.length, ids: fresh.map(function(x){ return s(x.id); }), office: office, admins: admins };
}
/* patch APPRCLEAR: the 15-minute approvals run (approval-escalate.js) tidies what a decision left behind — no new timer, nothing sent:
   1. an escalation's office To-Do ("⏫ Approve: …", id appr_esc_<id>) and its notices close once the item is decided (or gone);
   2. a "✕ Don't approve" an admin gave in ✅ Approvals (its "↩ Fix and resend" To-Do is open, task._deny) whose reject never
      reached this list (the page closed / the phone lost signal before it went) is recorded now, as that admin, through the same
      reject as the button — so the card stops showing as waiting on every other screen. Only an active admin's deny, only within
      30 days, only when the item was not sent back for another look after it (resubmittedAt) — never a send. */
/* patch APPRTRUST: the chain's escalation (every 15 min with approval-escalate.js): super → end of day → APM / PM; APM → 1 business day → PM;
   PM → 1 business day → the office / admin 👀 watch list (a bell in the CRM — never a text); office → 24 h → the admins */
async function trustSweep(opts){
  const nowMs = opts && opts.now ? +new Date(opts.now) : Date.now();
  let moved = [];
  const r = await kvListUpdate(AQ_KEY, function(l){ moved = AT().sweep(l, nowMs); if (!moved.length) return null; const ids = moved.map(function(m){ return m.id; });
    return { list: l, check: function(l2){ return ids.every(function(id){ return l2.some(function(z){ return z && s(z.id) === id; }); }); } }; });
  return { ok: !!(r && (r.ok || !moved.length)), moved: moved };
}
async function apprSweep(opts){
  opts = opts || {};
  const nowMs = opts.now ? +new Date(opts.now) : Date.now(), out = { ok: true, closed: 0, denies: 0 };
  const cur = await kvListRead(AQ_KEY); if (!cur) return { ok: false, error: 'approvals list unreadable' };
  const ot = await kvListRead('gc_office_tasks'); if (!ot) return { ok: false, error: 'office to-do unreadable' };
  const byId = {}; cur.list.forEach(function(x){ if (x && x.id != null) byId[s(x.id)] = x; });
  const at = new Date(nowMs).toISOString(), close = [];
  ot.list.forEach(function(t){
    const m = /^appr_(?:esc|todo)_(.+)$/.exec(s(t && t.id)); if (!m || t.done || t.completed) return;
    const x = byId[m[1]];
    if (!x) close.push({ id: m[1], status: 'removed', approvals: [], updatedAt: at });
    else if (x.status !== 'waiting') close.push(x);
  });
  try {   /* notices of decided items that have no To-Do (an admins' notice) */
    const nv = await kvListRead('gc_appr_notices');
    if (nv) nv.list.forEach(function(n){ const x = n && !n.closed && byId[s(n.itemId)]; if (x && x.status !== 'waiting' && close.indexOf(x) < 0) close.push(x); });
  } catch (e) {}
  if (close.length) { const c = await apprCloseCopies(close); out.closed = c.tasks + c.notices; }
  /* 2. lost denies */
  const denies = ot.list.filter(function(t){ const d = t && t._deny; return d && !t.done && !t.completed && s(d.src) === 'queue' && s(d.id) && byId[s(d.id)] && byId[s(d.id)].status === 'waiting'
    && nowMs - Date.parse(d.at || 0) < 30 * 864e5 && Date.parse(d.at || 0) > Date.parse(byId[s(d.id)].resubmittedAt || byId[s(d.id)].createdAt || 0); });
  if (denies.length) {
    let users = []; try { users = arr((await crmData(false)).users); } catch (e) { users = []; }
    for (const t of denies) {
      const d = t._deny, by = low(d.by);
      const u = users.find(function(z){ return z && z.active !== false && (low(z.name) === by || low(z.email) === by) && (/^admin$/i.test(s(z.role)) || low(z.payType) === 'owner'); });
      if (!u || !/@/.test(s(u.email))) continue;
      const body = { op: 'reject', id: s(d.id), reason: clip((s(d.reason) ? s(d.reason) + ' ' : '') + '(not approved in ✅ Approvals by ' + s(u.name) + ', ' + nsWhen(d.at) + ')', 500) };
      try { const a = await approvalAction(body, { email: low(u.email), name: s(u.name), role: 'admin', admin: true }); await apprAfter(body, a); if (a.out && a.out.ok) out.denies++; } catch (e) {}
    }
  }
  return out;
}
/* ── patch AUTOAPPROVE (owner 12/2: "Feb 1 let's start doing automatically after 24 hours with no approval by admin or office").
   _lib/autoappr.js holds the rules (start date, hours, the weekday 8 AM–6 PM Central shift, what never goes by itself).
   approval-escalate.js (every 15 minutes, the existing approvals sweep — no new timer) calls autoApproveDue: each due item is
   claimed (status 'sending' + a claim, so two runs never send it twice), recorded on the item ("Auto-approved after 24 h (no
   answer)" with the time, in its approvals and its log, role 'auto') and sent through aqSend exactly like ✅ Approve & send.
   A failed send puts it back to waiting with autoFailed: a person must decide (it is never retried by itself).
   ⏸ Data-entry mode holds everything (no auto-send, no reminder). The reminder ~4 h before goes once per batch to the admins
   and the office (the approvals notice list gc_appr_notices + one phone push each — the AP4 escalation's path). ── */
function AAP(){ return require('./_lib/autoappr.js'); }
function NCU(){ return require('./_lib/newcust.js'); }   /* patch NEWONLY: automatic messages go to new customers only */
async function autoCfgRead(){ try { const v = await kvRead([AAP().KEY]); return v[AAP().KEY] || null; } catch (e) { return null; } }
async function autoCfgState(){ const AA = AAP(), c = AA.cfgOf(await autoCfgRead()); return { cfg: c, startMs: AA.startMs(c), active: AA.active(c, Date.now()), startL: AA.startL(c), defaults: AA.DEFAULTS, labels: AA.EXCL_LABEL }; }
async function autoPaused(){ try { return !!(await require('./_lib/pause.js').isPaused()); } catch (e) { return true; } }   /* unreadable → paused (fail closed) */
async function autoSendOne(id, cfg, nowMs, ro){   /* APPRINBOX: ro = { ok(x), note, rule } — an owner's opt-in auto-approve rule (_lib/apprinbox.js) instead of the 24 h rule */
  const AA = AAP(), claim = 'u' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), at = new Date(nowMs).toISOString(), note = (ro && ro.note) || AA.noteFor(cfg);
  const me = (ro && ro.me) || { by: note, email: '', role: 'auto', at: at, auto: true };
  const trustRun = !!(ro && /^trust:/.test(s(ro.rule)));
  let cqHold = false, hcSeen; { const c0 = await kvListRead(AQ_KEY), x0 = c0 && c0.list.find(function(y){ return y && s(y.id) === s(id); }); hcSeen = x0 ? await HC().snapNow(x0) : undefined; }   /* HELDCHECK */
  let r = await kvListUpdate(AQ_KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === s(id); });
    cqHold = !!x && !CQ().off() && (cqClosed(x, nowMs) || (cqCust(x) && (!trustRun || (x.meta && x.meta.goesAlone === true))));   /* patch INVRULE: an invoice that goes by itself takes its turn too */   /* patch CUST95: nobody clicked → it takes its turn (releaseScheduled), never a burst */
    if (!x || require('./_lib/mktpost.js').isPost(x) /* patch MKTEITHER: a post never goes without a person's yes */ || !(ro && ro.ok ? ro.ok(x) : AA.isDue(x, cfg, nowMs))) return { list: null, result: x };
    x.approvals = arr(x.approvals).concat([Object.assign({ step: x.step }, me)]);
    if (trustRun) x.trustRun = { at: at, note: note, rule: s(ro.rule) };   /* patch APPRTRUST: a click / a trusted kind — not an auto-approval */
    else x.autoApproved = ro ? { at: at, note: note, rule: s(ro.rule) } : { at: at, note: note, hours: AA.cfgOf(cfg).hours, dueAt: new Date(AA.dueAt(x, cfg)).toISOString() };
    x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: note + ' — ' + AA.whenL(nowMs) }]).slice(-30);
    x.seen = hcSeen; delete x.changed; delete x.stillSend; delete x.note;
    if (cqHold) { x.status = 'scheduled'; x.releaseAt = cqClosed(x, nowMs) ? cqNext(x, nowMs) : at; x.scheduledAt = at; x.scheduledBy = note; x.scheduledMe = me; }
    else x.status = 'sending';
    x.claim = claim; x.lastError = ''; x.updatedAt = at;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.claim === claim); }, result: x };
  });
  if (!r || !r.ok || !r.result || r.result.claim !== claim) return { ok: false, skipped: true };
  const it0 = r.result;
  try { await require('./_lib/apprping.js').audit({ key: 'ap2:' + s(id), src: 'queue', kind: s(it0.kind), title: s(it0.title) || s(it0.subject) || s(it0.kind), job: s(it0.jobName), decision: 'approved', by: note, email: '', role: 'auto', device: '', since: s(it0.createdAt), note: note }); } catch (e) {}
  if (cqHold) return { ok: true, scheduled: true, item: it0 };
  let sent; try { sent = await aqSendHold(it0, at); } catch (e) { sent = { ok: false, error: clip(e && e.message || e, 120) }; }
  r = await kvListUpdate(AQ_KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x || x.claim !== claim) return null;
    const t1 = new Date().toISOString();
    if (sent.pauseHeld || sent.capped) { if (sent.capped) capHoldOn(x, me, t1, sent); else pauseHoldOn(x, me, t1, sent.seen); return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.status === 'scheduled'); }, result: x }; }   /* WELCOMEAPPR item 4 */
    if (sent.ok) { x.status = 'sent'; x.sentAt = t1; x.sentBy = note; x.went = s(sent.went); x.lastError = ''; }
    else if (sent.startOff) startOffOn(x, sent.error);   /* patch NEWONLY */
    else { x.status = 'waiting'; x.lastError = s(sent.error); x.autoFailed = { at: t1, error: clip(sent.error, 160) }; x.log = arr(x.log).concat([{ at: t1, by: 'GrayCo', what: 'The automatic send failed — needs a person: ' + clip(sent.error, 120) }]).slice(-30); }
    x.updatedAt = t1;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.status === (sent.ok ? 'sent' : sent.startOff ? 'expired' : 'waiting')); }, result: x };
  });
  const item = (r && r.result) || it0;
  if (sent.pauseHeld || sent.capped) return { ok: true, held: true, pauseHeld: !!sent.pauseHeld, capped: !!sent.capped, item: item };   /* WELCOMEAPPR item 4 */
  if (sent.ok && s(item.kind) !== 'portal_publish') { try { await gateFromMail(item, me); } catch (e) {} }
  if (sent.ok) { try { await require('./_lib/capp.js').onPublished(exports._core, item); } catch (e) {} }
  return { ok: !!sent.ok, item: item, error: sent.ok ? '' : s(sent.error) };
}
async function autoRemind(cfg, nowMs){
  const AA = AAP(), at = new Date(nowMs).toISOString();
  let fresh = [];
  const r = await kvListUpdate(AQ_KEY, function(l){
    fresh = [];
    l.forEach(function(x){ if (x && AA.remindNow(x, cfg, nowMs)) { x.autoRemindedAt = at; fresh.push({ id: s(x.id), due: AA.dueAt(x, cfg), title: s(x.title) || s(x.subject) || s(x.kind) }); } });
    if (!fresh.length) return null;
    const ids = fresh.map(function(f){ return f.id; });
    return { list: l, check: function(l2){ return ids.every(function(id){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !!(z && z.autoRemindedAt === at); }); } };
  });
  if (!r || !r.ok || !fresh.length) return { reminded: 0, batches: 0 };
  const by = {}; fresh.forEach(function(f){ (by[f.due] = by[f.due] || []).push(f); });
  let data = {}; try { data = await crmData(true); } catch (e) {}
  const office = officeEmails(data), admins = adminEmails(data), notices = [], texts = [];
  for (const due of Object.keys(by)) {
    const g = by[due], text = AA.remindText(g.length, +due, nowMs), bid = 'autoap_' + due;
    texts.push(text);
    notices.push({ id: bid + '_admins', to: 'admins', itemIds: g.map(function(f){ return f.id; }), itemId: g[0].id, at: at, text: '⏰ ' + text + ' (⏸ Hold on ✅ Approvals).' });
    notices.push({ id: bid + '_office', to: 'office', itemIds: g.map(function(f){ return f.id; }), itemId: g[0].id, at: at, text: '⏰ ' + text + ' (⏸ Hold on ✅ Approvals).' });
    const all = admins.concat(office).filter(function(e, i, a){ return a.indexOf(e) === i; });
    try { await pushTo(all, { title: '⏰ Approvals go out by themselves', body: text, tag: bid, url: baseUrl({}) + '/#approvals' }); } catch (e) {}
  }
  await kvListUpdate('gc_appr_notices', function(l){
    const have = {}; l.forEach(function(n){ have[s(n && n.id)] = 1; });
    const add = notices.filter(function(n){ return !have[n.id]; }); if (!add.length) return null;
    return { list: l.concat(add).slice(-300), check: function(l2){ return add.every(function(n){ return l2.some(function(m){ return m && m.id === n.id; }); }); } };
  });
  return { reminded: fresh.length, batches: Object.keys(by).length, texts: texts };
}
async function autoApproveDue(opts){
  opts = opts || {};
  const AA = AAP(), nowMs = opts.now ? +new Date(opts.now) : Date.now();
  const cfg = opts.cfg ? AA.cfgOf(opts.cfg) : AA.cfgOf(await autoCfgRead());
  /* patch GOLIVE2 JANUARY: time-sensitive cards past their deadline expire (every 15 minutes, whatever the auto-send setting) */
  let expired = 0; try { expired = (await GL().expireCards(nowMs)).expired || 0; } catch (e) {}
  if (expired) { try { console.log('[portal] ' + expired + ' approval card(s) expired (deadline passed — never sent late)'); } catch (e) {} }
  if (!cfg.on) return { ok: true, off: true, sent: 0 };
  if (!AA.active(cfg, nowMs)) return { ok: true, notYet: true, startL: AA.startL(cfg), sent: 0 };
  if (await autoPaused()) return { ok: true, paused: true, sent: 0 };   /* ⏸ data-entry mode holds everything */
  const cur = await kvListRead(AQ_KEY);
  if (!cur) return { ok: false, error: 'Could not read the approvals list.' };
  const due = cur.list.filter(function(x){ return x && AA.isDue(x, cfg, nowMs); })
    .sort(function(a, b){ return s(a.createdAt).localeCompare(s(b.createdAt)) || s(a.id).localeCompare(s(b.id)); });
  const out = { ok: true, sent: 0, scheduled: 0, failed: 0, items: [] };
  for (const x of due.slice(0, 25)) {
    /* patch APPRSEND: an ✉️ Auto e-mail sent without a click waits while its sender is in their quiet hours (employees 6 PM, Owners 9 PM – 7 AM) */
    if (s(x.kind) === 'autoemail') { let q = false; try { const AS = require('./_lib/apprsend.js'); q = await AS.quietNow(await AS.senderFor(x), nowMs); } catch (e) { q = false; } if (q) { out.quiet = (out.quiet || 0) + 1; continue; } }
    const one = await autoSendOne(x.id, cfg, nowMs);
    if (one.skipped) continue;
    if (one.scheduled) out.scheduled++; else if (one.ok) out.sent++; else out.failed++;
    out.items.push({ id: s(x.id), kind: s(x.kind), ok: !!one.ok, error: one.error || '' });
  }
  try { out.remind = await autoRemind(cfg, nowMs); } catch (e) { out.remind = { error: clip(e && e.message || e, 120) }; }
  return out;
}
/* patch AP3: the approved first reminder of an invoice (the newest one sent), the template for the later ones */
async function approvedReminder(invId){
  const cur = await kvListRead(AQ_KEY); if (!cur) return null;
  const l = cur.list.filter(function(x){ return x && x.kind === 'final_reminder' && x.status === 'sent' && s((x.meta || {}).invoiceId) === s(invId) && (x.approvals || []).length; })
    .sort(function(a, b){ return s(b.sentAt) < s(a.sentAt) ? -1 : 1; });
  return l[0] || null;
}
async function sendApprovedReminder(tpl, pid){
  if (!s(process.env.RESEND_API_KEY) || mailOff()) return { ok: false, error: 'mail off' };
  let html = s(tpl.html);
  if (html.indexOf(LINK_PH) >= 0) {
    html = withPwLine(html, await firstForPid(pid));   /* patch CUSTPORTAL */
    let token; try { token = await createFor(pid, 'auto: approved reminder'); } catch (e) { return { ok: false, error: 'no link' }; }
    html = html.split(LINK_PH).join(esc(linkFor(null, token)));
  }
  const payload = { from: billingFrom(), reply_to: billingEmail(), to: [tpl.to], subject: await (async function(){ try { return withJob(tpl.subject, findProject(await crmData(false), pid)); } catch (e) { return tpl.subject; } })(), html: html };
  if (Array.isArray(tpl.cc) && tpl.cc.length) payload.cc = tpl.cc.slice(0, 5);
  if (Array.isArray(tpl.toMore) && tpl.toMore.length) payload.to = [tpl.to].concat(tpl.toMore).filter(Boolean);   /* patch APEMAILS */
  try { const dj = await crmData(false), pj = findProject(dj, pid); if (pj) { const am = AM().atSend(dj, pj, tpl); if (!am.to.length) return { ok: false, error: 'no address (removed from the customer)' }; payload.to = am.to; if (am.cc.length) payload.cc = am.cc; else delete payload.cc; } } catch (e) {}
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return { ok: r.ok, error: r.ok ? '' : String(r.status) };
  } catch (e) { return { ok: false, error: 'no answer' }; }
}
/* one pass over every job (or just one): first e-mail, then every 15 days while unpaid */
async function runReminders(opts){
  opts = opts || {};
  const now = opts.now ? new Date(opts.now) : new Date();
  const nowIso = now.toISOString();
  const data = await crmData(true);
  const rows = await mailRows();
  if (!rows) return { ok: false, error: 'Run docs/portal-setup.sql first (gc_portal_mail is missing).' };
  const report = { sent: 0, reminded: 0, todos: 0, skipped: 0, paused: 0, details: [] }; let wsCards = null;
  const projects = arr(data.projects).filter(function(p){ return !opts.projectId || s(p.id) === s(opts.projectId); });
  const invs = listOf(data, ['invs', 'invoices']);
  try { await GL().loadCutoff(); } catch (e) {}
  for (const p of projects) {
    const pid = s(p.id);
    if (/lost|dead|cancel/.test(low(p.status))) continue;
    const finals = invs.filter(function(r){ return pidOf(r) === pid && isCustomerInvoice(r) && invFinal(r) && invBalance(r) > 0 && !(r.importedHistory === true || r.noSend === true || r.historyOnly === true)
      && !GL().isOld(invSourceAt(r), now.getTime()); });   /* patch GOLIVE2: a final invoice made before the go-live cutoff — no e-mail, no reminders, ever */   /* patch LCLEAN: an invoice imported / entered as history is never e-mailed or reminded */
    if (!finals.length) continue;
    if (p.portalRemindersPaused === true || (p.importedHistory === true || p.noSend === true || p.historyOnly === true)) { report.paused++; continue; }   /* patch LCLEAN-H: a history job is never reminded */
    if (!jaAllows(data, p, 'finalReminders')) { report.off = (report.off || 0) + 1; continue; }   /* patch JA: off for this job */
    for (const inv of finals) {
      const invId = s(inv.id); if (!invId) continue;
      const prev = rows[invId] || null;
      if ((prev && /approved without sending/.test(s(prev.last_result))) || (inv.apprNoSend && typeof inv.apprNoSend === 'object')) { report.skipped++; continue; }   /* APPRNOSEND: approved without sending — no e-mail, no reminders, ever */
      const first = !prev || !prev.first_sent_at;
      if (require('./_lib/wassent.js').marked(inv)) { if (!wsCards) { const wl = await kvListRead(AQ_KEY); wsCards = wl ? wl.list : []; } if (first || require('./_lib/wassent.js').noRemind(inv, wsCards)) { report.skipped++; continue; } }   /* patch WASSENT: the customer had it before; no reminder by itself until a person sent one */
      if (!first && prev.last_reminder_at && now - new Date(prev.last_reminder_at) < REMIND_EVERY) { report.skipped++; continue; }
      if (first && prev && prev.last_reminder_at && now - new Date(prev.last_reminder_at) < DAY) { report.skipped++; continue; }   /* a try today already */
      if (require('./_lib/invhold.js').workWait(data, inv, now.getTime())) { report.skipped++; continue; }   /* patch COLOCK2: also the first e-mail */
      if (!first) { try { if (await require('./_lib/invhold.js').held(data, inv, now.getTime())) { report.skipped++; continue; } } catch (e) {} }   /* patch ACCTANS */
      if (!first && await require('./_lib/invhold.js').payWait(inv)) { report.skipped++; report.payWaiting = (report.payWaiting || 0) + 1; continue; }   /* patch PAYJOIN: a recorded payment waits on Data check */
      const view = await buildView(data, p, { keepInv: invId });
      const to = s(view.customer.email) || AM().firstTo(data, p, '');   /* patch APEMAILS */
      const okEmail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to);
      /* patch CUSTREACH: active on the portal → a portal post + push; else their setting (text / e-mail / both) */
      const rk = first ? 'final_invoice' : 'final_reminder';
      let rr = null; try { rr = await CR().routeFor(data, p, rk, { email: okEmail ? to : '' }); } catch (e) { rr = null; }
      const alt = !!(rr && /^(portal|text)$/.test(rr.route));
      const rw = CR().words(rk, { job: s(view.job.name || p.name), amount: view.money && view.money.due });
      const rDeliver = function(emailFn){ return CR().deliver(rr, { pid: pid, kind: rk, id: 'final_' + invId + '_' + nowIso.slice(0, 10), post: rw.post, text: rw.text, email: emailFn }); };
      if ((alt || (okEmail && s(process.env.RESEND_API_KEY) && !mailOff())) && approvalNeeded(first ? 'final_invoice' : 'final_reminder')) {
        /* owner rule: the PM approves, then an admin; it waits on the approvals list (gc_approval_queue) */
        if (prev && /rejected/.test(s(prev.last_result)) && prev.last_reminder_at && now - new Date(prev.last_reminder_at) < REMIND_EVERY) { report.skipped++; continue; }
        if (await aqOpenFor(function(x){ return s((x.meta || {}).invoiceId) === invId; })) { report.skipped++; continue; }   /* already waiting */
        /* patch AP3 (owner, 21 Oct 2026): only the FIRST 15-day reminder needs approval (PM, then admin). Every later
           reminder for the same invoice goes out by itself with the approved text (subject, body, To / CC as approved),
           unless the invoice is paid (it is no longer on this list) or reminders are paused on the job (above). */
        if (!first && num(prev.reminders) >= 1) {
          const tpl = await approvedReminder(invId);
          if (tpl) {
            if (!(await claim(invId, pid, prev, nowIso))) { report.skipped++; continue; }
            const sent = await GL().auto('final_reminder', function(){ return rr ? rDeliver(function(){ return sendApprovedReminder(tpl, pid); }) : sendApprovedReminder(tpl, pid); }, { pid: pid, jobName: s(tpl.jobName), sourceAt: tpl.sentAt, key: invId });   /* patch CUSTREACH */   /* patch GOLIVE2 JANUARY: a card in January */
            if (sent.ok) {
              await patchMail(invId, { reminders: num(prev.reminders) + 1, last_result: 'reminded (auto, approved text)' });
              report.reminded++; report.autoReminders = (report.autoReminders || 0) + 1;
              report.details.push({ project: pid, invoice: invId, kind: 'reminder', auto: true, template: tpl.id });
            } else await patchMail(invId, { last_reminder_at: prev.last_reminder_at || null, last_result: 'failed ' + (sent.error || '') });
            continue;
          }
        }
        if (!(await claim(invId, pid, prev, nowIso))) { report.skipped++; continue; }
        const n = first ? 0 : num(prev.reminders) + 1;
        const fi = view.money.finalInvoice || {};
        await queueApproval({ id: 'appr_final_' + invId + '_' + n + '_' + nowIso.slice(0, 10), kind: first ? 'final_invoice' : 'final_reminder', pid: pid, jobName: p.name, pm: pmOf(data, p), to: to,
          subject: first ? 'Your final invoice from GrayCo — ' + (view.job.name || 'your job') : 'Friendly reminder: your GrayCo invoice — ' + (view.job.name || 'your job'),
          html: mailHtml(first ? 'first' : 'reminder', view, LINK_PH), attachments: [{ name: 'Final invoice' + (fi.number ? ' ' + fi.number : '') + ' (in the customer portal)', kind: 'portal' }],
          meta: { invoiceId: invId, invoiceNumber: s(fi.number), amount: money(view.money.due), balance: invBalance(inv), reminders: n, sourceAt: isFinite(invSourceAt(inv)) ? new Date(invSourceAt(inv)).toISOString() : '' } });
        await patchMail(invId, { todo_at: nowIso, last_result: 'approval' });
        report.approvals = (report.approvals || 0) + 1;
        continue;
      }
      if (alt) {   /* patch CUSTREACH: no approval needed and it goes to the portal / by text — no e-mail */
        if (!(await claim(invId, pid, prev, nowIso))) { report.skipped++; continue; }
        const rs = await GL().withSource(invSourceAt(inv), function(){ return rDeliver(null); }, 'invoice');
        if (rs && rs.ok) { await patchMail(invId, first ? { first_sent_at: nowIso, last_result: 'sent (' + rr.route + ')' } : { reminders: num(prev.reminders) + 1, last_result: 'reminded (' + rr.route + ')' }); if (first) report.sent++; else report.reminded++; report.details.push({ project: pid, invoice: invId, kind: first ? 'first' : 'reminder', via: rr.route }); }
        else await patchMail(invId, { last_reminder_at: prev ? prev.last_reminder_at : null, last_result: 'failed (' + rr.route + ')' });
        continue;
      }
      if (!okEmail || !s(process.env.RESEND_API_KEY) || mailOff() || needsApproval()) {
        if (!prev || !prev.todo_at) {
          if (!(await claim(invId, pid, prev, nowIso))) { report.skipped++; continue; }
          const appr = false;   /* an approval goes to the approvals list above, never to the office */
          const why = !okEmail ? 'There is no good customer e-mail on file.' : (mailOff() ? 'E-mail is switched off (PORTAL_MAIL_OFF).' : 'E-mail is not set up on Netlify (RESEND_API_KEY).');
          await officeTodo('portal_final_' + invId, 'Send the final invoice by hand — ' + (p.name || 'job'),
            why + ' The invoice is in the customer portal. Send it yourself: job → Customer portal → Email it or Text it (or call the customer).');
          await patchMail(invId, { todo_at: nowIso, last_result: appr ? 'approval' : (!okEmail ? 'no-email' : 'no-mail-key') });
          report.todos++;
        } else report.skipped++;   /* already on the to-do list: no second to-do (an e-mail added later is used on the next run) */
        continue;
      }
      if (!(await claim(invId, pid, prev, nowIso))) { report.skipped++; continue; }
      let token;
      try { token = await createFor(pid, 'auto: final invoice'); } catch (e) { await patchMail(invId, { last_reminder_at: prev ? prev.last_reminder_at : null, last_result: 'no-link' }); continue; }
      const link = linkFor(null, token);
      const subject = first ? 'Your final invoice from GrayCo — ' + (view.job.name || 'your job') : 'Friendly reminder: your GrayCo invoice — ' + (view.job.name || 'your job');
      let res;
      try { res = await sendMail(to, withJob(subject, p), mailHtml(first ? 'first' : 'reminder', view, link)); } catch (e) { res = { ok: false }; }
      if (res.ok && rr && rr.route === 'both') { try { await CR().deliver(Object.assign({}, rr, { route: 'text' }), { pid: pid, kind: rk, text: rw.text }); } catch (e) {} }   /* patch CUSTREACH: Text + E-mail */
      if (res.ok) {
        await patchMail(invId, first ? { first_sent_at: nowIso, last_result: 'sent' } : { reminders: num(prev.reminders) + 1, last_result: 'reminded' });
        if (first) report.sent++; else report.reminded++;
        report.details.push({ project: pid, invoice: invId, kind: first ? 'first' : 'reminder' });
      } else {
        /* give the claim back so tomorrow tries again */
        await patchMail(invId, { last_reminder_at: prev ? prev.last_reminder_at : null, last_result: 'failed' + (res.status ? ' ' + res.status : '') });
      }
    }
  }
  return Object.assign({ ok: true }, report);
}

/* ── the portal link goes to the customer by itself when the job is made (owner rule) ──
   E-mail now (Resend). Text: a switch that stays OFF until A2P 10DLC registration is done — no
   texting provider is connected, so sendText() is only the hook. Never twice: gc_portal.sent_at
   (+ sent_via) is claimed before anything is sent. No e-mail on file: ONE Office to-do. */
const SETTINGS_KEY = 'gc_portal_settings';
/* patch PAYCARD: the credit-card pay link (https only) + how-to words; empty = GrayCo takes no cards yet */
function cardOf(c){ c = c && typeof c === 'object' ? c : {}; const url = s(c.url).trim(); return { url: /^https:\/\/[^\s<>"']{4,300}$/.test(url) ? url : '', note: clip(s(c.note).replace(/[<>]/g, ''), 240), by: clip(c.by, 120), at: s(c.at) }; }
function CHOME(){ return require('../../custhome-core.js'); }   /* patch CUSTHOME: ⚙ Admin → 🏠 Customer portal home */
async function settingsGet(){
  try {
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + SETTINGS_KEY, { headers: H() });
    if (r.ok) { const rows = await r.json(); let v = rows && rows[0] && rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      if (v && typeof v === 'object') return { autoSend: v.autoSend !== false, text: v.text === true, by: s(v.by), at: s(v.at), card: cardOf(v.card), plans: v.plans === true, home: CHOME().clean(v.home) }; }   /* patch CUSTHOME: + home */
  } catch (e) {}
  return { autoSend: true, text: false, by: '', at: '', card: cardOf(null), plans: false, home: {} };   /* patch PORTALSEE: GrayCo Care plans OFF until the owner turns them on */   /* the owner asked for ON */
}
async function settingsSet(patch, by){
  const cur = await settingsGet();
  const next = { autoSend: patch.autoSend == null ? cur.autoSend : !!patch.autoSend, text: patch.text == null ? cur.text : !!patch.text, card: patch.card == null ? cur.card : cardOf(patch.card), plans: patch.plans == null ? cur.plans === true : patch.plans === true, home: patch.home == null ? CHOME().clean(cur.home) : Object.keys(CHOME().clean(patch.home)).reduce(function(h, k){ return CHOME().setOne(h, k, CHOME().clean(patch.home)[k]); }, CHOME().clean(cur.home)), by: clip(by, 120), at: new Date().toISOString() };
  /* patch CUSTHOME: the maintenance-plans card keeps the older company switch in step (one truth: plans) */
  if (next.home.plans) { next.plans = next.home.plans === 'on'; delete next.home.plans; }
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: SETTINGS_KEY, value: next, updated_at: next.at }) });
  if (!r.ok) throw new Error('settings write ' + r.status);
  return next;
}
/* the hook for texting. A no-op until a provider is connected AND A2P 10DLC is registered
   (PORTAL_TEXT_PROVIDER on Netlify + the office switch "text"). Nothing is ever texted from here today. */
async function sendText(to, body){
  if (!s(process.env.PORTAL_TEXT_PROVIDER)) return { ok: false, skipped: 'text-not-set-up' };
  return { ok: false, skipped: 'text-provider-not-built' };
}
/* patch WELCOMEAPPR: a job keyed in from old records (data-entry / imported / history / QuickBooks) — never an invite card */
function waOldRecord(p){
  const x = p || {};
  return (!!x.dataEntry && x.dataEntry !== 'false') || !!s(x.dataEnteredAt) || low(x.createdVia) === 'invoice-entry' || x.importedHistory === true || x.historyOnly === true || x.noSend === true || /^QB_/i.test(s(x.id))
    || /complete|closed|paid|warranty|archiv|cancel|lost|dead|void/.test(low(x.status));
}
function isNewJob(p, now){
  const t = Date.parse(s(p.createdAt) || s(p.created)); if (!isFinite(t)) return false;
  return now - t <= (p._ccAuto === true || /^PRJcc_/.test(s(p.id)) ? 30 : 14) * DAY;
}
/* the portal's name and address as every GrayCo document prints it (owner 10/20: "all info for documents will be in
   your portal"). The link itself comes from PORTAL_BASE_URL (https://portal.grayco-cs.com once that address is live). */
const PORTAL_HOST = 'portal.grayco-cs.com';
/* ── patch CUSTPORTAL (owner 11/02): the starter password stays the customer's first name — and every invite / e-mail / text
   that carries the portal link says it plainly: "Your password is your first name: <First> (you can change it after you sign
   in)". <First> is the word portal-access.js starterOf() accepts (the customer record's first name, else the job's client). ── */
/* patch COSTARTER (owner 12/9): a company customer / GC → the first word of the company name (greetname.js starter()). starterFirst
   returns '' or { word, co } (prints as the word) — every sentence below says which it is. */
function starterFirst(data, p){
  const st = require('./_lib/greetname.js').G.starter(p, arr(data && data.customers));
  return st.word ? { word: st.word, co: st.co, toString: function(){ return st.word; } } : '';
}
const PW_SAID = /Your password is (your first name|the first word of your company name)/;
function pwSentence(first){ return first ? (first.co ? 'Your password is the first word of your company name: ' : 'Your password is your first name: ') + s(first) + ' (the first time, we send you a 6-digit code and you pick your own password).' : ''; }
function withPwLine(html, first){
  html = s(html);
  if (!first || PW_SAID.test(html)) return html;
  const i = html.indexOf(LINK_PH); if (i < 0) return html;
  const line = '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px;color:#14202E">Sign in any time at <b>' + PORTAL_HOST + '</b> with your e-mail or mobile number. ' + esc(pwSentence(first)) + '</p>';
  const j = html.indexOf('</p>', i), k = html.indexOf('</div>', i);
  const at = j >= 0 && (k < 0 || j < k) ? j + 4 : (k >= 0 ? k + 6 : -1);
  return at < 0 ? html + line : html.slice(0, at) + line + html.slice(at);
}
async function firstForPid(pid){ try { const d = await crmData(false); const p = findProject(d, pid); return p ? starterFirst(d, p) : ''; } catch (e) { return ''; } }
function linkMailHtml(v, link, first){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    '<div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center">' +
    '<img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/portal-logo.png') + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto 6px">' +
    '<div style="font-size:18px;font-weight:bold">' + esc(v.job.name) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px">Hi ' + esc(v.customer.firstName || 'there') + ',</p>' +
    '<p style="font-size:15px;line-height:1.5">Thank you for choosing GrayCo! This is your <b>GrayCo Portal</b>, your own private project page. See your project\u2019s progress and updates from ' + esc(v.pm.name || 'your Project Manager') + ', job photos, every document (proposal, contract, change orders, invoices, warranty) and your payments, all in one place, on your phone or computer. Nothing to download: the button opens it, and your phone remembers you after that (you can also add it to your home screen like an app).</p>'   /* patch CUSTPORTAL: it said "No app or password needed" next to the password line below */ +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">Open my GrayCo Portal</a></p>' +
    /* 33.151: the login too (owner rule): user name = this e-mail, starter password = the first name */
    '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">Or sign in at <b>' + esc(PORTAL_HOST) + '</b> · E-mail: <b>' + esc(v.customer.email) + '</b> · ' + (first ? (first.co ? 'Your password is the first word of your company name: <b>' : 'Your password is your first name: <b>') + esc(first) + '</b> (the first time, we send you a 6-digit code and you pick your own password).' : 'Password: <b>your first name</b> (the first time, we send you a 6-digit code and you pick your own password).') + '</p>' +   /* patch CUSTPORTAL */
    '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">📲 Tip: add it to your phone\'s home screen and it works like an app — iPhone: Share → Add to Home Screen; Android: ⋮ → Install app.</p>' +   /* patch A2HS: the home-screen tip */
    '<p style="font-size:13px;color:#55626F">Keep this e-mail — the button is your personal link and always opens your portal (' + PORTAL_HOST + '). Questions? Call us at ' + OFFICE_PHONE + '.</p></div></div>';
}
async function sendLink(pid, event, who){
  /* patch CUSTTEXT3 (owner 12/17: "I don't want to put them in our system and it automatically do a welcome text … only once we make an
     appointment or add photos"): entering / importing a job never sends anything, and there is no separate portal-link message — the ONE
     welcome (_lib/welcome.js: first appointment / first photos / signing) carries the portal link. PORTAL_INVITE_ON_ENTRY=1 restores the old path. */
  if (!/^(1|true|yes|on)$/i.test(s(process.env.PORTAL_INVITE_ON_ENTRY))) return { ok: true, skipped: 'no portal-link message on entry — the welcome (first appointment / photos / signing) carries the link' };
  const st = await settingsGet();
  if (!st.autoSend) return { ok: true, skipped: 'auto-send is turned off' };
  try { await require('./_lib/golive.js').loadCutoff(); } catch (e) {}
  /* patch WELCOMEAPPR (owner 12/15: "let the … customer portals send out … as approvals to admin until January 1"): before the go-live the
     new-job portal invite is never sent by itself — it becomes ONE ✅ Approvals card for an admin (whatever the ⚡ switch says: the admin's /
     office's tap is the approval — owner answer 12/15). From the go-live on: the switch and the automatic rule below, as before. WELCOME_APPR_OFF=1 → held as before. */
  const wa = (function(){ try { return require('./_lib/golive.js').welcomeApprOn(); } catch (e) { return false; } })();
  /* patch AUTOPANEL: the new-job portal link e-mail is an ⚡ Automations switch (default OFF) */
  if (!wa && !(await require('./_lib/automations.js').isOn('portal_invite_email'))) return Object.assign({ ok: true, skipped: 'new-job portal link e-mail is switched off in ⚡ Automations' }, await require('./_lib/automations.js').held('portal_invite_email', 1, [s(pid)]));
  if (!wa && !inviteAutoLive()) return Object.assign({ ok: true, skipped: 'new-job portal link e-mail waits for the go-live (' + SD.LABEL + ')' }, await require('./_lib/automations.js').held('portal_invite_email', 1, [s(pid)]));   /* patch PORTALREVIEW: OFF until data-entry mode ends, whatever the switch says */
  const now = Date.now();
  const data = await crmData(true);
  const p = findProject(data, pid);
  if (!p) return { ok: false, retry: true, error: 'The job is not in the cloud yet.' };
  if (/lost|dead|cancel/.test(low(p.status))) return { ok: true, skipped: 'lost job' };
  if (!jaAllows(data, p, 'portalLink')) return { ok: true, skipped: 'the portal link is turned off for this job', off: 'portalLink' };   /* patch JA */
  if (!jaAllows(data, p, 'portalInvite')) return { ok: true, skipped: 'the portal invite is turned off for this job', off: 'portalInvite' };
  if (!isNewJob(p, now)) return { ok: true, skipped: 'not a new job' };
  if (wa && waOldRecord(p)) return { ok: true, skipped: 'a keyed-in / imported job (data-entry) — no invite card' };   /* patch WELCOMEAPPR: old work being entered never makes a card */
  try { if (await require('./_lib/welcome.js').covers(pid)) return { ok: true, skipped: 'the customer welcome carries this job\'s portal link (patch WELCOME)' }; } catch (e) {}   /* patch WELCOME: never a second portal e-mail */
  const token = await createFor(pid, who || 'auto: new job');
  const rr = await fetch(sbUrl() + '/rest/v1/gc_portal?select=sent_at,sent_via,link_todo_at&token=eq.' + encodeURIComponent(token), { headers: H() });
  const row = rr.ok ? ((await rr.json()) || [])[0] || {} : {};
  if (row.sent_at) return { ok: true, already: true, sentAt: row.sent_at, via: row.sent_via || 'email' };
  const view = await buildView(data, p);
  const link = linkFor(event, token);
  const to = s(view.customer.email);
  const okEmail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to);
  /* patch CUSTREACH: the invite goes only while the customer has never signed in, the way they want (a text invite if they prefer text) */
  let ir = null; try { ir = await CR().routeFor(data, p, 'portal_invite', { email: okEmail ? to : '' }); } catch (e) { ir = null; }
  if (ir && ir.route === 'none') return { ok: true, skipped: 'already signs in to the portal — no invite' };
  if (ir && ir.only) return { ok: true, skipped: 'a customer from before ' + SD.LABEL + ': the job shows on their portal page, no invite' };   /* patch NEWONLY */
  if (ir && ir.route === 'text' && !wa && !approvalNeeded('portal_link')) {
    const nowT = new Date(now).toISOString();
    const c0 = await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token) + '&sent_at=is.null', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ sent_at: nowT, sent_via: 'text' }) });
    const g0 = c0.ok ? await c0.json().catch(function(){ return []; }) : [];
    if (!Array.isArray(g0) || g0.length !== 1) return { ok: true, already: true };
    const tx = await CR().sendText(ir.phone, CR().words('portal_invite', { job: s(view.job.name || p.name), pw: pwSentence(starterFirst(data, p)) }).text.split(LINK_PH).join(link), pid);
    if (!tx.ok) { await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ sent_at: null, sent_via: null }) }); return { ok: false, retry: true, error: 'The text did not go out (' + s(tx.why) + ').' }; }
    return { ok: true, sent: 'text', sentAt: nowT };
  }
  if ((!okEmail && !(ir && ir.route === 'text')) || !s(process.env.RESEND_API_KEY) || mailOff() || wa || approvalNeeded('portal_link')) {
    if (row.link_todo_at) return { ok: true, todo: true, approval: needsApproval(), already: true };
    const c = await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token) + '&link_todo_at=is.null', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ link_todo_at: new Date(now).toISOString() }) });
    const got = c.ok ? await c.json().catch(function(){ return []; }) : [];
    if (!Array.isArray(got) || got.length !== 1) return { ok: true, todo: true, already: true };
    const name = view.customer.name || p.client || 'the customer';
    const apprL = (okEmail || !!(ir && ir.route === 'text')) && s(process.env.RESEND_API_KEY) && !mailOff();   /* patch CUSTREACH: a text invite needs no e-mail */
    if (apprL) {
      const q = await queueApproval(Object.assign({ id: 'appr_link_' + pid, kind: 'portal_link', pid: pid, jobName: p.name, pm: pmOf(data, p), to: to,
        subject: 'Your GrayCo project page — ' + (view.job.name || 'your job'), html: linkMailHtml(view, LINK_PH, starterFirst(data, p)), attachments: [], meta: {} },
        wa ? { title: '🏠 Customer portal invite (until ' + SD.LABEL + ' an admin or the office approves) — ' + s(view.job.name || p.name), steps: ['admin'], officeOk: true,
          meta: { welcomeAppr: true, note: 'Until ' + SD.LABEL + ' the new-job portal invite waits for an admin or the office. Approve & send sends it even while data-entry mode is on (outside 9 AM–5 PM it waits for 9 AM). Don\'t send keeps it archived here.' } } : {}));   /* patch WELCOMEAPPR */
      return { ok: true, todo: true, approval: true, queued: !!q };
    }
    await officeTodo('portal_link_' + pid, (apprL ? 'Approve & send portal link to ' : 'Send portal link to ') + name,
      (apprL ? 'Waiting for approval — nothing was e-mailed' : (!okEmail ? 'No customer e-mail on file' : 'E-mail is not set up on Netlify (RESEND_API_KEY)')) + ' for ' + (p.name || 'the job') + '. Open the job → Customer portal → Email it, Text it or Copy link.');
    return { ok: true, todo: true, approval: apprL };
  }
  const nowIso = new Date(now).toISOString();
  const c = await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token) + '&sent_at=is.null', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ sent_at: nowIso, sent_via: 'email' }) });
  const got = c.ok ? await c.json().catch(function(){ return []; }) : [];
  if (!Array.isArray(got) || got.length !== 1) return { ok: true, already: true };
  let res;
  try {
    const r = await CQ().run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' },   /* patch CUSTQUIET / CUST95: outside 9 AM–5 PM it is queued */
      body: JSON.stringify({ from: 'GrayCo Construction Services Portal <portal@grayco-cs.com>', reply_to: replyToFor((function(){ try { const m = pmOf(data, p); return m && m.email; } catch (e) { return ''; } })(), 'portal_link'), to: [to], subject: withJob('Your GrayCo Portal — ' + (view.job.name || 'your job'), p), html: linkMailHtml(view, link, starterFirst(data, p)) }) }), { auto: true, msgKey: 'invite:' + pid, pid: pid });
    res = { ok: r.ok, status: r.status };
  } catch (e) { res = { ok: false }; }
  if (!res.ok) {
    await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ sent_at: null, sent_via: null }) });
    return { ok: false, retry: true, error: 'The e-mail did not go out (' + (res.status || 'no answer') + ').' };
  }
  let via = 'email';
  if (ir && ir.route === 'both') { const tb = await CR().sendText(ir.phone, CR().words('portal_invite', { job: s(view.job.name || p.name), pw: pwSentence(starterFirst(data, p)) }).text.split(LINK_PH).join(link), pid); if (tb.ok) via = 'email+text'; }   /* patch CUSTREACH */
  else if (st.text) { const tx = await sendText(view.customer.phone, 'GrayCo: your GrayCo Portal (progress, photos, documents, payments) ' + link + (starterFirst(data, p) ? ' — ' + pwSentence(starterFirst(data, p)) : ''));   /* patch CUSTPORTAL */ if (tx.ok) via = 'email+text'; }
  return { ok: true, sent: via, sentAt: nowIso };
}

/* ── "something new is in your portal" e-mail (owner rule, 33.144) ─────────────
   A proposal/estimate (CRM estimate marked sent, a Google Doc from gdocs-sync, a Google Doc link
   or a PDF/Word the PM uploaded), an approved change order, or a completion / warranty paper
   reaches the portal → the customer gets ONE short e-mail with a button to their page.
   • once per document: gc_portal_notice (one row per job+document) is claimed before sending,
     so two computers (or the hourly run) never send the same one twice;
   • several in a few minutes → one e-mail (sent after QUIET minutes with nothing new, or MAXWAIT);
   • the office switch (auto-send) and the job's pause switch are respected;
   • no e-mail on file → ONE Office to-do for the job;
   • the final invoice is NOT here (portal-reminders sends that one);
   • papers already older than 14 days the first time the job is looked at are only recorded. */
const QUIET = 3 * 60e3, MAXWAIT = 10 * 60e3, OLD = 14 * DAY;
const NOTIFY_DOC = /proposal|contract|change.?order|completion|warrant|customer portal|estimate|quote/i;
function noticeItems(data, p){
  const pid = s(p.id), out = [];
  const ests = arr(data.estimates).filter(function(e){ return proposalShown(e, pid, p) && gateAllows(null, p, gateKeyOf('e', e), e); });   /* patch PORTALGATE: only what the portal shows */
  const shownEst = {}; ests.forEach(function(e){ shownEst[s(e.id)] = 1; });
  ests.forEach(function(e){ if (e.noNotice === true) return;   /* patch GDOCS: brought in from Google Docs — no e-mail unless the admin turned it on */
    out.push({ key: 'est:' + s(e.id), title: s(e.name) || 'Your proposal', kind: 'proposal', at: ymd(e.sentDate || e.finalizedDate || e.date || e.updatedAt) }); });
  const insJ = insJobOf(data, p), was = leadIns(data, p);   /* patch INSP; patch CLAIMJOB: a job that is a claim only through its lead: its papers show, but none is announced that was not before */
  arr(data.projectDocs).filter(function(d){ return (insJ ? insDocShown(d, pid, shownEst) : docShown(d, pid, shownEst)) && (!was || docShown(d, pid, shownEst)) && gateAllows(null, p, gateKeyOf('d', d), d); }).forEach(function(d){   /* patch PORTALGATE */
    if (d.estimateId && shownEst[s(d.estimateId)]) return;               /* the estimate already counts */
    if (d.noNotice === true) return;                                       /* patch GDOCS */
    if (s(d.signedVia) === 'paper') return;                                /* patch SIGNBOTH: the customer's own hand-signed copy — never announced */
    if (VP().visitReport(d)) return;                                       /* patch VISITPORTAL: portal content only — no "new in your portal" e-mail */
    if (/final invoice|\binvoice/i.test(s(d.name) + ' ' + s(d.cat)) && !/proposal/i.test(s(d.cat))) return;
    if (!(d.portalShare === true && /customer portal/i.test(s(d.cat))) && !NOTIFY_DOC.test(s(d.cat) + ' ' + s(d.name)) && !(insJ && !was && insGroupOf(d))) return;
    out.push({ key: 'doc:' + s(d.id), title: (function(){ try { return PSEC().cleanTitle(d.portalTitleText || d.name); } catch (e) { return s(d.name); } })() || 'Document', kind: 'doc', at: ymd(d.uploadedAt || d.uploaded || d.savedAt) });   /* patch PORTALFIX3: the clean title */
  });
  arr(p.portalLinks).forEach(function(l){ if (l.hidden !== true && httpsUrl(l.url) && gateAllows(null, p, gateKeyOf('l', l), l)) out.push({ key: 'link:' + s(l.id), title: s(l.title) || 'Document', kind: 'doc', at: ymd(l.at) }); });
  if (gdocInfo(p.gdocUrl) && gateAllows(null, p, gateKeyOf('g', null, p), p)) out.push({ key: 'pgdoc:' + s(p.gdocUrl).slice(-40), title: 'Your proposal', kind: 'proposal', at: ymd(p.updatedAt) });
  listOf(data, ['cos', 'changeOrders']).filter(function(r){ return pidOf(r) === pid && coShown(r); })
    .forEach(function(c){ out.push({ key: 'co:' + s(c.id), title: 'Change order — ' + clip(c.desc || c.title || '', 60), kind: 'co', at: ymd(c.approvedDate || c.date || c.savedAt) }); });
  if (insJ) { const w = insWords(data, p); out.forEach(function(x){ x.title = scrub({ t: s(x.title) }, w).t; }); }   /* patch INSP */
  return out.filter(function(x){ return x.key.length > 4; });
}
async function notifyDocs(pid, event, opts){
  opts = opts || {};
  /* patch PORTALFIRST (owner 12/22: most things live in the portal): the company switch holds for the page's own ask too — no e-mail, no card, no to-do */
  if (!(await require('./_lib/automations.js').isOn('portal_docs_notice', { noRan: true }))) return { ok: true, skipped: 'new papers show in the portal; the e-mail about them is off', off: 'portal_docs_notice' };
  const now = opts.now || Date.now(), nowIso = new Date(now).toISOString();
  const data = opts.data || await crmData(true);
  const p = findProject(data, pid);
  if (!p) return { ok: false, retry: true, error: 'The job is not in the cloud yet.' };
  if (/lost|dead|cancel/.test(low(p.status))) return { ok: true, skipped: 'lost job' };
  if (!jaAllows(data, p, 'docsNotice')) return { ok: true, skipped: 'the new-papers notice is turned off for this job', off: 'docsNotice' };   /* patch JA */
  await gateGet(data);   /* patch PORTALGATE: the notice lists only what the portal shows */
  const items = noticeItems(data, p).filter(function(x){   /* patch JA: a paper the job does not send by itself is not announced */
    const t = low(x.title);
    if (x.kind === 'co' && !jaAllows(data, p, 'coSign')) return false;
    if (/warrant/.test(t) && !jaAllows(data, p, 'warrantyCert')) return false;
    if (/contract/.test(t) && x.kind !== 'co' && !jaAllows(data, p, 'contractSign')) return false;
    if (/faq|your grayco portal/.test(t) && !jaAllows(data, p, 'faqPacket')) return false;
    return true;
  });
  if (!items.length) return { ok: true, nothing: true };
  const r0 = await fetch(sbUrl() + '/rest/v1/gc_portal_notice?select=doc_key,first_seen_at,sent_at,result&project_id=eq.' + encodeURIComponent(pid), { headers: H() });
  if (!r0.ok) return { ok: false, error: 'Run docs/portal-setup.sql (gc_portal_notice).' };
  const have = {}; ((await r0.json()) || []).forEach(function(x){ have[x.doc_key] = x; });
  const firstLook = !Object.keys(have).length;
  const fresh = items.filter(function(x){ return !have[pid + '|' + x.key]; });
  if (fresh.length) {
    const rows = fresh.map(function(x){
      const old = (firstLook && (!x.at || now - Date.parse(x.at + 'T12:00:00Z') > OLD)) || GL().isOld(x.at, now);   /* patch GOLIVE2: a paper added before the go-live cutoff is never announced */
      return { doc_key: pid + '|' + x.key, project_id: pid, title: clip(x.title, 120), first_seen_at: nowIso, sent_at: old ? nowIso : null, result: old ? 'already there' : null };
    });
    await fetch(sbUrl() + '/rest/v1/gc_portal_notice', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=minimal' }), body: JSON.stringify(rows) });
    rows.forEach(function(r){ have[r.doc_key] = r; });
  }
  const pending = Object.keys(have).map(function(k){ return have[k]; }).filter(function(x){ return !x.sent_at && !GL().isOld(x.first_seen_at, now); });   /* patch GOLIVE2 */
  if (!pending.length) return { ok: true, nothing: true };
  const st = await settingsGet();
  if (!st.autoSend || p.portalRemindersPaused === true || p.portalNotifyPaused === true) return { ok: true, skipped: !st.autoSend ? 'auto-send is turned off' : 'paused for this job', pending: pending.length };
  const newest = Math.max.apply(null, pending.map(function(x){ return Date.parse(x.first_seen_at) || now; }));
  const oldest = Math.min.apply(null, pending.map(function(x){ return Date.parse(x.first_seen_at) || now; }));
  if (!opts.force && now - newest < QUIET && now - oldest < MAXWAIT) return { ok: true, waitMs: Math.min(QUIET - (now - newest), MAXWAIT - (now - oldest)) + 1000, pending: pending.length };
  /* patch CUSTQUIET: 7 PM–7 AM Central the notice waits (nothing is claimed); the first run after 7:00 AM sends it, once */
  if (!CQ().off() && CQ().quiet(now) && !CQ().allowed()) { try { await CQ().noteNotices(); } catch (e) {} return { ok: true, quiet: true, waitMs: CQ().nextRelease(now) - now, releaseAt: new Date(CQ().nextRelease(now)).toISOString(), pending: pending.length }; }
  /* claim exactly these rows; whatever another computer claimed first is not returned here */
  const batch = 'b' + now.toString(36) + crypto.randomBytes(3).toString('hex');
  const keys = pending.map(function(x){ return '"' + String(x.doc_key).replace(/"/g, '') + '"'; }).join(',');
  const c = await fetch(sbUrl() + '/rest/v1/gc_portal_notice?project_id=eq.' + encodeURIComponent(pid) + '&sent_at=is.null&doc_key=in.(' + encodeURIComponent(keys) + ')',
    { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ sent_at: nowIso, batch_id: batch }) });
  const mine = c.ok ? await c.json().catch(function(){ return []; }) : [];
  if (!Array.isArray(mine) || !mine.length) return { ok: true, already: true };
  const view = await buildView(data, p);
  const to = s(view.customer.email);
  const okEmail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to);
  const done = mine.map(function(x){ return String(x.doc_key).split('|').slice(1).join('|'); });
  async function mark(result){ await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + batch, { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: result }) }); }
  if (!okEmail || !s(process.env.RESEND_API_KEY) || mailOff() || approvalNeeded('portal_docs')) {
    const apprD = okEmail && s(process.env.RESEND_API_KEY) && !mailOff();
    if (apprD) {
      const titlesA = mine.map(function(x){ return s(x.title) || 'Document'; });
      await queueApproval({ id: 'appr_docs_' + pid + '_' + batch, kind: 'portal_docs', pid: pid, jobName: p.name, pm: pmOf(data, p), to: to,
        subject: titlesA.length === 1 ? 'New in your GrayCo portal: ' + titlesA[0] : titlesA.length + ' new papers in your GrayCo portal — ' + (view.job.name || 'your job'),
        html: docsMailHtml(view, titlesA, LINK_PH), attachments: titlesA.map(function(x){ return { name: x, kind: 'portal' }; }), meta: { batch: batch, keys: done } });
      await mark('approval');
      return { ok: true, todo: true, approval: true, queued: true, keys: done };
    }
    await officeTodo('portal_docs_' + pid, (apprD ? 'Approve & tell ' : 'Tell ') + (view.customer.name || p.client || 'the customer') + ' about new papers in their portal',
      (apprD ? 'Waiting for approval — nothing was e-mailed' : (!okEmail ? 'No customer e-mail on file' : 'E-mail is not set up on Netlify (RESEND_API_KEY)')) + ' for ' + (p.name || 'the job') + ': ' + mine.map(function(x){ return x.title; }).join(', ') + '. Open the job → Customer portal → Email it or Text it.');
    await mark(apprD ? 'approval' : 'todo');
    return { ok: true, todo: true, approval: apprD, keys: done };
  }
  if (await NCU().portalOnly(data, p)) { await mark('portal'); return { ok: true, skipped: 'a customer from before ' + SD.LABEL + ': the papers show on the portal page, no e-mail', keys: done }; }   /* patch NEWONLY */
  let token;
  try { token = await createFor(pid, 'auto: new document'); } catch (e) { await revert(); return { ok: false, retry: true, error: 'no link' }; }
  async function revert(){ await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + batch, { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ sent_at: null, batch_id: null }) }); }
  const link = linkFor(event, token);
  const titles = mine.map(function(x){ return s(x.title) || 'Document'; });
  const subject = withJob(titles.length === 1 ? 'New in your GrayCo portal: ' + titles[0] : titles.length + ' new papers in your GrayCo portal — ' + (view.job.name || 'your job'), p);
  const html = docsMailHtml(view, titles, link);
  let res;
  try {
    const r = await CQ().run('customer', function(){ return fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'GrayCo Construction Services Portal <portal@grayco-cs.com>', reply_to: replyToFor((function(){ try { const m = pmOf(data, p); return m && m.email; } catch (e) { return ''; } })(), 'portal_docs'), to: [to], subject: subject, html: html }) }); }, { auto: true, msgKey: 'docs:' + batch, pid: pid });   /* patch CUST95: an automatic customer message — the one limit */
    res = { ok: r.ok, status: r.status };
  } catch (e) { res = { ok: false }; }
  if (!res.ok) { await revert(); return { ok: false, retry: true, error: 'The e-mail did not go out (' + (res.status || 'no answer') + ').' }; }
  await mark('emailed');
  return { ok: true, sent: 'email', sentAt: nowIso, keys: done, count: done.length };
}
function docsMailHtml(view, titles, link){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    '<div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center">' +
    '<img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/portal-logo.png') + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto 6px">' +
    '<div style="font-size:18px;font-weight:bold">' + esc(view.job.name) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px">Hi ' + esc(view.customer.firstName || 'there') + ',</p>' +
    '<p style="font-size:15px;line-height:1.5">' + esc(view.pm.name || 'Your Project Manager') + ' just put ' + (titles.length === 1 ? 'something new' : 'a few new things') + ' in your GrayCo Portal:</p>' +
    '<ul style="font-size:15px;line-height:1.6">' + titles.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">View it in my portal</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call ' + esc(view.pm.name || 'us') + (view.pm.phone ? ' at ' + esc(view.pm.phone) : '') + ' or the office at ' + OFFICE_PHONE + '.</p></div></div>';
}
/* ── patch DOCSHARE (owner 12/11: "when i post documents in projects click if visible on portal, email, or just in crm" + "email means
   I email or text them, most will be on portal"): a person posting files picked "📣 Portal + let the customer know" (✉️ E-mail and / or
   📱 Text). ONE message per batch per job, listing the files, with the portal link — queued as the same ✅ Approvals card as the
   automatic "New in your GrayCo portal" e-mail (kind portal_docs): nothing goes out until it is approved there, with every rule that
   path has (data-entry mode, 🔕, STOP, quiet hours, go-live, the job's ⚙ Automations). Who: admins, the office and PMs (by role).
   The files are marked in gc_portal_notice (doc:<id>, batch) so the automatic notice never announces them again. Never a sub's money
   paper or payroll (docsuper-core.js custNever), whatever the page sent. ── */
function dsShareRoleOk(who, data, pid){
  if (!who || low(who.role) === 'marketing') return false;
  try { if (require('./_lib/staff-role.js').isOfficeOrAdmin(who)) return true; } catch (e) {}
  { const JP = require('./_lib/jobpm.js'); if (JP.insRole(who, data && data.users)) return JP.insOwnJob(who, data, findProject(data, pid)); }   /* patch INSDOORS: the Insurance PM, his own jobs only */
  const u = arr(data && data.users).find(function(x){ return x && low(x.email) === low(who.email) && x.active !== false; });   /* the CRM user's role (gc_staff only says staff) */
  const r = low(who.role) + ' ' + low(u && u.role);
  return /project\s*manager|\bpm\b|\bapm\b|assistant\s*(pm|project)|office|admin|owner/.test(r) && !/marketing|crew|field|labor|helper|viewer/.test(r);
}
function dsShareText(view, titles){
  const job = clip(s(view.job.name) || 'your job', 60);
  const list = titles.slice(0, 6).map(function(t){ return clip(t, 50); }).join(', ') + (titles.length > 6 ? ' and ' + (titles.length - 6) + ' more' : '');
  return clip('GrayCo: ' + (titles.length === 1 ? 'a new document is' : titles.length + ' new documents are') + ' in your GrayCo portal for ' + job + ': ' + list + '. ' + LINK_PH, 600);
}
async function shareNotice(pid, body, who){
  const wantE = body.email === true, wantT = body.text === true;
  if (!wantE && !wantT) return { status: 400, out: { ok: false, error: 'Pick ✉️ E-mail or 📱 Text.' } };
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 60).map(function(f){ return { id: clip(s(f && f.id), 80), name: clip(s(f && f.name), 160) }; }).filter(function(f){ return f.name; });
  if (!files.length) return { status: 400, out: { ok: false, error: 'No files to tell the customer about.' } };
  const data = await crmData(true);
  if (!dsShareRoleOk(who, data, pid)) return { status: 403, out: { ok: false, error: 'Telling a customer about new documents is for admins, the office and PMs.' } };
  const p = findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet — try again in a minute.' } };
  if (/lost|dead|cancel/.test(low(p.status))) return { status: 200, out: { ok: false, error: 'The job is lost / cancelled — nothing is sent.' } };
  if (!jaAllows(data, p, 'docsNotice')) return { status: 200, out: { ok: false, off: 'docsNotice', error: 'The new-papers notice is turned off for this job (⚙ Automations) — nothing was queued.' } };
  const docs = arr(data.projectDocs);
  const shown = files.filter(function(f){
    const d = f.id ? docs.find(function(x){ return x && s(x.id) === f.id; }) : null;
    if (d && (d.portalShare !== true || d.docArchived === true || d.deleted === true)) return false;   /* in the cloud and not on the portal: never announced */
    return !custNeverDoc(Object.assign({}, d || {}, { name: (d && d.name) || f.name }));
  });
  if (!shown.length) return { status: 200, out: { ok: false, error: 'None of these files may be shown to the customer — nothing was queued.' } };
  const c = CR().contactOf(data, p);
  const doE = wantE && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(c.email), doT = wantT && !!phone10(c.phone);
  if (!doE && !doT) return { status: 200, out: { ok: false, error: wantE && !wantT ? 'No e-mail on file for this customer.' : !wantE ? 'No cell on file for this customer.' : 'No e-mail or cell on file for this customer.' } };
  const view = await buildView(data, p);
  const titles = shown.map(function(f){ try { return PSEC().cleanTitle(f.name) || f.name; } catch (e) { return f.name; } });
  const key = s(body.batch).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || ('m' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'));
  const batch = 'share_' + key;
  const txt = dsShareText(view, titles);
  const subject = titles.length === 1 ? 'New in your GrayCo portal: ' + titles[0] : titles.length + ' new papers in your GrayCo portal — ' + (view.job.name || 'your job');
  const meta = { batch: batch, keys: shown.map(function(f){ return f.id ? 'doc:' + f.id : ''; }).filter(Boolean), manual: true, by: s(who.email), byName: s(who.name), files: titles, sourceAt: new Date().toISOString() };
  let q;
  if (doE) {
    if (doT) meta.reach = { route: 'both', label: '✉️ E-mail + 📱 text', alsoText: { to: phone10(c.phone), text: txt } };
    q = await queueApproval({ clickBy: (who && !who.server && (who.email || who.name)) ? { name: s(who.name), email: s(who.email) } : undefined, id: 'appr_docs_' + pid + '_' + batch, kind: 'portal_docs', pid: pid, jobName: p.name, pm: pmOf(data, p), to: c.email,
      title: '📣 ' + (titles.length === 1 ? '1 new document' : titles.length + ' new documents') + ' — tell the customer (' + (doT ? 'e-mail + text' : 'e-mail') + ')',
      subject: subject, html: docsMailHtml(view, titles, LINK_PH), attachments: titles.map(function(x){ return { name: x, kind: 'portal' }; }), meta: meta });
  } else {
    q = await queueApproval({ clickBy: (who && !who.server && (who.email || who.name)) ? { name: s(who.name), email: s(who.email) } : undefined, id: 'appr_docs_' + pid + '_' + batch, kind: 'portal_docs', pid: pid, jobName: p.name, pm: pmOf(data, p), to: phone10(c.phone), channel: 'sms',
      title: '📣 ' + (titles.length === 1 ? '1 new document' : titles.length + ' new documents') + ' — tell the customer (text)',
      subject: 'New documents text', html: textHtml(txt), attachments: [], meta: meta });
  }
  const nowIso = new Date().toISOString();
  const rows = meta.keys.map(function(k, i){ return { doc_key: pid + '|' + k, project_id: pid, title: clip(titles[i] || '', 120), first_seen_at: nowIso, sent_at: nowIso, batch_id: batch, result: 'approval' }; });
  if (rows.length) { try { await fetch(sbUrl() + '/rest/v1/gc_portal_notice?on_conflict=doc_key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(rows) }); } catch (e) {} }
  let state = 'waiting'; try { const l = await kvRead([AQ_KEY]), it = arr(l[AQ_KEY]).find(function(x){ return x && s(x.id) === 'appr_docs_' + pid + '_' + batch; }); if (it && s(it.status)) state = s(it.status); } catch (e) {}   /* patch DOCWORDS: the page says what really happened */
  return { status: 200, out: { ok: true, queued: !!q, approval: true, state: state, id: 'appr_docs_' + pid + '_' + batch, via: doE && doT ? 'email+text' : doE ? 'email' : 'text', count: titles.length,
    left: shown.length < files.length ? files.length - shown.length : 0, noEmail: wantE && !doE, noCell: wantT && !doT } };
}
/* an approved text-only card: the portal link made now, then the one customer text path (STOP / declined / 🔕 checked there) */
async function dsShareSendText(item){
  let token = ''; try { token = await createFor(item.jobId, 'approved: portal_docs'); } catch (e) { return { ok: false, error: 'Could not make the portal link.' }; }
  const r = await glCustText(Object.assign({}, item, { text: s(item.text).split(LINK_PH).join(linkFor(null, token)) }));
  if (r.ok && item.meta && item.meta.batch) { try { await fetch(sbUrl() + '/rest/v1/gc_portal_notice?batch_id=eq.' + encodeURIComponent(item.meta.batch), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ result: 'texted' }) }); } catch (e) {} }
  return r;
}
/* the hourly run: every job with something waiting */
async function notifyAll(opts){
  opts = opts || {};
  const data = await crmData(true);
  const out = { sent: 0, todos: 0, waiting: 0 };
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_notice?select=project_id&sent_at=is.null&limit=2000', { headers: H() });
  const pids = {};
  if (r.ok) ((await r.json()) || []).forEach(function(x){ pids[x.project_id] = 1; });
  for (const pid of Object.keys(pids)) {
    const res = await notifyDocs(pid, null, { data: data, now: opts.now });
    if (res.sent) out.sent++; else if (res.todo) out.todos++; else if (res.waitMs || res.skipped) out.waiting++;
  }
  return out;
}

/* ── health check: GET /.netlify/functions/portal?ping=1 — which settings are present (yes/no only,
   never a value) and whether each portal table answers ── */
async function ping(){
  const has = function(k){ return !!s(process.env[k]); };
  const out = { ok: true, portal: 'GrayCo customer portal', env: {
    SUPABASE_URL: has('SUPABASE_URL'), SUPABASE_SERVICE_KEY: has('SUPABASE_SERVICE_KEY') || has('SUPABASE_SERVICE_ROLE_KEY'),
    SUPABASE_ANON_KEY: has('SUPABASE_ANON_KEY'), STAFF_EMAILS: has('STAFF_EMAILS'), SITE_ORIGIN: has('SITE_ORIGIN'),
    SUPABASE_SERVICE_KEY_kind: keyKind(svcKey()),
    SUPABASE_URL_looks_right: /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL)),
    COMPANYCAM_TOKEN: has('COMPANYCAM_TOKEN'), RESEND_API_KEY: has('RESEND_API_KEY'), PORTAL_MAIL_OFF: has('PORTAL_MAIL_OFF') }, tables: {} };
  const lower = Object.keys(process.env).filter(function(k){ return /^supabase_|^staff_emails$|^resend_api_key$|^companycam_token$/.test(k); });
  if (lower.length) out.lowercaseNames = lower;   /* names only — a lowercase name is not read */
  if (!svcKey()) { out.ok = false; out.problem = 'Server setting missing: SUPABASE_SERVICE_KEY'; return out; }
  for (const t of ['gc_portal', 'gc_portal_mail', 'gc_portal_notice', 'gc_kv']) {
    let st;
    try { const r = await fetch(sbUrl() + '/rest/v1/' + t + '?select=*&limit=0', { headers: H() }); st = r.status; } catch (e) { st = 0; }
    out.tables[t] = st >= 200 && st < 300 ? 'ok' : (st === 0 ? 'cannot reach Supabase (SUPABASE_URL)' : (st === 401 || st === 403 ? 'key not accepted (SUPABASE_SERVICE_KEY)' : (st === 404 || st === 400 ? 'missing — run docs/portal-setup.sql' : 'answered ' + st)));
    if (out.tables[t] !== 'ok') { out.ok = false; if (!out.problem) out.problem = t + ': ' + out.tables[t]; }
  }
  /* patch AUTHFIX: Admin → Setup checklist — which setup SQL files have run (the table exists: yes / no; never a row).
     Asked here with the service key: the browser read the service-only tables itself and logged a 403 / 404 for each. */
  out.setup = {};
  await Promise.all(SETUP_TABLES.map(async function(t){
    let st = 0;
    try { const r = await fetch(sbUrl() + '/rest/v1/' + t + '?select=*&limit=0', { headers: H() }); st = r.status; } catch (e) { st = 0; }
    out.setup[t] = st >= 200 && st < 300 ? true : (st === 404 || st === 400 ? false : null);
  }));
  return out;
}
const SETUP_TABLES = ['gc_staff', 'gc_admin_kv', 'gc_portal', 'gc_lead_inbox_kv', 'gc_pending_money', 'gc_news_suppress', 'rs_settings', 'gc_photo_reports', 'gc_archive_fresh_start'];


/* ── patch AUTAI (automations 10 + 11 + payments) ───────────────────────────────────────────────────────────
   · weekly_update (weekly-update.js) and portal_post (a voice note's "customer update"): approved → the post goes on
     the customer's portal page (gc_kv "gc_portal_auto_posts", shown with the job's own posts; the CRM also copies
     it onto project.portalPosts with the same id), then the e-mail when the item has one (channel email), and a
     text when the job's text switch is on (meta.sms; only once a texting provider exists — sendText).
   · announcement: a staff member's company message from a voice note; an admin approves, then it is added to the
     company messages (gc_adm_msgs: Admin → Message employees, or gc_pm_broadcasts: the PM alerts).
   · payment-receipt: a payment someone CONFIRMED against an invoice → the customer's receipt e-mail at once (the
     owner rule's exception: receipts send by themselves), recorded on the approvals list as sent, never twice. */
const AUTAI_POST = { weekly_update: 1, portal_post: 1 };
const AUTAI_STORES = { gc_adm_msgs: 1, gc_pm_broadcasts: 1 };
function autaiRefs(v){ return arr(v).map(function(f){ return { ref: s(f.ref), name: clip(f.name, 120), type: clip(f.type || 'image/jpeg', 40) }; }).filter(function(f){ return refPath(f.ref); }).slice(0, 12); }
async function autaiPost(item, now){
  const m = item.meta || {};
  const ap = (item.approvals || []).slice(-1)[0] || {};
  const post = { id: 'pp_aq_' + s(item.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60), pid: s(item.jobId), at: now, by: s(m.by || ap.by || item.pm || 'GrayCo'),
    text: clip(m.postText || item.text, 2000), files: autaiRefs(m.photos), src: item.kind, approvedBy: s(ap.by) };
  if (CQ().tag() === 'override') post.cqNow = true;   /* patch CUSTQUIET: an admin's emergency send shows at once */
  if (!post.pid) return { ok: false, error: 'No job on this item.' };
  const has = function(l){ return l.some(function(x){ return s(x.id) === post.id; }); };
  const r = await kvListUpdate('gc_portal_auto_posts', function(l){ return has(l) ? null : { list: l.concat([post]).slice(-3000), check: has }; });
  return r.ok ? { ok: true } : { ok: false, error: 'Could not put it on the portal page (' + r.error + ').' };
}
async function autaiText(item){
  const sm = (item.meta || {}).sms;
  if (!sm || !s(sm.to)) return;
  let body = clip(sm.text || item.text, 600);
  if (body.indexOf(LINK_PH) >= 0) { const f1 = await firstForPid(item.jobId); if (f1 && !PW_SAID.test(body)) body = clip(body + ' ' + pwSentence(f1), 900);   /* patch CUSTPORTAL */ let tok = ''; try { tok = await createFor(item.jobId, 'approved: ' + item.kind); } catch (e) {} body = body.split(LINK_PH).join(tok ? linkFor(null, tok) : ''); }
  let t; try { t = await sendText(s(sm.to), body); } catch (e) { t = { ok: false, skipped: 'error' }; }
  item.meta.smsResult = t && t.ok ? 'sent' : 'not sent (' + (t && t.skipped || 'no provider') + ')';
}
async function autaiAnnounce(item, now){
  const m = item.meta || {};
  if (!AUTAI_STORES[m.store] || !m.record || typeof m.record !== 'object') return { ok: false, error: 'Nothing to post.' };
  const rec = JSON.parse(JSON.stringify(m.record)); rec.id = s(rec.id) || ('AN' + Date.now().toString(36)); rec.at = now; rec.approvedBy = s(((item.approvals || []).slice(-1)[0] || {}).by);
  const has = function(l){ return l.some(function(x){ return s(x.id) === rec.id; }); };
  const r = await kvListUpdate(m.store, function(l){ return has(l) ? null : { list: (m.store === 'gc_adm_msgs' ? [rec].concat(l) : l.concat([rec])).slice(0, 2000), check: has }; });
  return r.ok ? { ok: true } : { ok: false, error: 'Could not post it (' + r.error + ').' };
}
async function autaiQueue(body, who){
  const kind = s(body.kind), now = new Date().toISOString();
  const qid = 'appr_' + (kind === 'portal_post' ? 'post' : 'ann') + '_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const text = String(body.text || '').slice(0, 2000).trim();
  if (!text) return { status: 400, out: { ok: false, error: 'Nothing to post.' } };
  if (kind === 'announcement') {
    const store = AUTAI_STORES[s(body.store)] ? s(body.store) : 'gc_pm_broadcasts';
    const rec = body.record && typeof body.record === 'object' && JSON.stringify(body.record).length < 20000 ? body.record : { msg: text, pri: 'normal', target: 'ALL', expires: 0 };
    rec.by = rec.by || who.email; rec.source = 'voice'; rec.requestedBy = who.email;
    const q = await queueApproval({ id: qid, kind: 'announcement', pid: '', jobName: 'Company', pm: null, to: 'Everyone at GrayCo (CRM)', channel: 'crm',
      title: '📣 Company announcement from ' + (s(who.name) || who.email), subject: clip(body.subject || 'Company announcement', 200), html: textHtml(text), meta: { store: store, record: rec, by: who.email } });
    return { status: q ? 200 : 502, out: { ok: !!q, id: qid, queued: !!q } };
  }
  const pid = s(body.projectId);
  const data = await crmData(true); const p = pid && findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
  const q = await queueApproval({ clickBy: (who && !who.server && (who.email || who.name)) ? { name: s(who.name), email: s(who.email) } : undefined,   /* owner 12/17: his own (spoken) post IS the approval */
    id: qid, kind: 'portal_post', pid: pid, jobName: p.name, pm: pmOf(data, p), to: 'Customer portal — ' + (s(p.client) || 'customer'), channel: 'portal',
    title: '📣 Portal post — ' + s(p.name), subject: 'Update on ' + s(p.name), html: textHtml(text),
    meta: { postText: text, photos: autaiRefs(body.photos), by: s(body.by) || who.name || who.email, source: s(body.source) || 'voice' } });
  let oc = {}; if (q) { try { oc = await aqOutcome(qid); } catch (e) { oc = {}; } }   /* owner 12/17: say what really happened */
  return { status: q ? 200 : 502, out: Object.assign({ ok: !!q, id: qid, queued: !!q, to: s(p.client) }, oc) };
}
function autaiReceiptHtml(doc, amt, date, method){   /* the body: _lib/brand.js puts the GrayCo shell around it */
  return '<p style="margin:0 0 4px;font-size:12px;font-weight:bold;letter-spacing:.06em;color:#D4A017">PAYMENT RECEIVED — THANK YOU</p>' +
    '<p>Hi ' + esc(doc.greet || 'there') + ',</p>' +
    '<p>We received your payment of <b>' + usd(amt) + '</b>' + (date ? ' on ' + esc(date) : '') + (method ? ' (' + esc(method) + ')' : '') + ' for <b>' + esc(doc.job) + '</b>, invoice #' + esc(doc.number) + '.</p>' +
    '<p>Invoice total ' + usd(doc.total) + ' · balance now <b>' + usd(Math.max(0, doc.balance)) + '</b>.</p>' +
    '<p style="margin:20px 0"><a href="' + LINK_PH + '" style="display:inline-block;background:#0F1D2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">See it on my GrayCo project page</a></p>';
}
async function autaiReceipt(body, who){
  const invId = s(body.invoiceId), amt = money(num(body.amount));
  if (!invId || !(amt > 0)) return { status: 400, out: { ok: false, error: 'Which invoice and how much?' } };
  /* patch GOLIVE2: a receipt only for a payment dated on / after the go-live cutoff (the payment still shows in the portal) */
  try { await GL().loadCutoff(); } catch (e) {}
  const payAt = GL().whenMs(ymd(body.date) || body.date);
  if (GL().isOld(payAt)) return { status: 200, out: { ok: false, beforeGoLive: true, error: 'The payment is dated before the go-live cutoff — no receipt is sent (it shows in the portal).' } };
  return GL().withSource(isFinite(payAt) ? payAt : Date.now(), function(){ return autaiReceipt0(body, who, invId, amt); }, 'payment');
}
function rcptId(invId, body, amt){ return 'rcpt_' + s(invId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50) + '_' + s(body.paymentId || (ymd(body.date) + '_' + Math.round(amt * 100))).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }
async function autaiReceipt0(body, who, invId, amt){
  const rid = rcptId(invId, body, amt);
  const cur = await kvListRead(AQ_KEY);
  if (cur && cur.list.some(function(x){ return s(x.id) === rid && x.status === 'sent'; })) return { status: 200, out: { ok: true, already: true, id: rid } };
  if (cur && cur.list.some(function(x){ return s(x.id) === rid && x.meta && x.meta.january; })) return { status: 200, out: { ok: true, already: true, card: true, id: rid } };   /* patch GOLIVE2 JANUARY: its card is already there */
  const data = await crmData(true); const ij = invoiceAndJob(data, invId);
  if (!ij) return { status: 404, out: { ok: false, retry: true, error: 'That invoice (or its job) is not in the cloud yet.' } };
  const doc = invoiceDoc(data, ij.p, ij.r);
  if (body.balanceAfter != null && body.balanceAfter !== '' && isFinite(num(body.balanceAfter))) doc.balance = money(num(body.balanceAfter));   /* the CRM's copy may be newer than the cloud's */
  const to = s(doc.email);
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) return { status: 200, out: { ok: false, noEmail: true, error: 'No customer e-mail on this job.' } };
  if (!s(process.env.RESEND_API_KEY) || mailOff()) return { status: 200, out: { ok: false, error: 'E-mail is not set up on Netlify (RESEND_API_KEY).' } };
  if (await NCU().portalOnly(data, ij.p)) return { status: 200, out: { ok: false, portalOnly: true, error: 'A customer from before ' + SD.LABEL + ': the payment shows on their portal page, no receipt e-mail goes out.' } };   /* patch NEWONLY */
  let token = ''; try { token = await createFor(s(ij.p.id), 'receipt'); } catch (e) {}
  let html = autaiReceiptHtml(doc, amt, ymd(body.date), clip(body.method, 40)).split(LINK_PH).join(token ? esc(linkFor(null, token)) : esc(baseUrl({}) + '/portal.html'));
  try { html = await require('./_lib/brand.js').shellFor(html, { email: billingEmail(), name: 'GrayCo Billing' }); } catch (e) {}
  const subject = withJob('Payment received — ' + clip(doc.job, 80) + ' (invoice #' + doc.number + ')', ij.p);
  const payload = { from: billingFrom(), reply_to: billingEmail(), to: [to], subject: subject, html: html };   /* patch BILL */
  /* patch GOLIVE2 JANUARY: in January the receipt waits on ✅ Approvals (same id — one receipt per payment), sent as is when approved */
  if (glJanuary()) {
    const nowJ = new Date(GL()._D.now()).toISOString();
    const card = { id: rid, kind: 'receipt', title: '🗓 January — 🧾 Payment receipt — ' + clip(doc.job, 80), jobId: s(ij.p.id), jobName: s(ij.p.name), pm: '', pmEmail: '', channel: 'email', to: to, subject: subject,
      html: html, text: htmlText(html), attachments: [], steps: ['admin'], step: 'admin', approvals: [], officeOk: true, status: 'waiting', createdAt: nowJ, updatedAt: nowJ, adminSince: nowJ, priority: 'normal', urgency: 'normal',
      meta: { january: true, auto: 'receipt', replay: { lk: 'email', body: JSON.stringify(payload) }, invoiceId: invId, amount: amt, sourceAt: ymd(body.date) || undefined,
        note: 'January (owner 12/4): automatic messages wait for a person this month. Approve & send to send this receipt, or dismiss it.' } };
    const hasJ = function(l){ return l.some(function(x){ return s(x.id) === rid; }); };
    const wr = await kvListUpdate(AQ_KEY, function(l){ return hasJ(l) ? null : { list: l.concat([card]), check: hasJ }; });
    if (wr && wr.ok === false) return { status: 503, out: { ok: false, error: 'The receipt card could not be saved.' } };
    return { status: 200, out: { ok: true, card: true, january: true, id: rid, to: to } };
  }
  const r = await CQ().run('customer', function(){ return fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload) }); }, { auto: true, msgKey: rid, pid: s(ij.p.id) });   /* patch CUST95: 9 AM–5 PM, the one limit */
  if (!r.ok) return { status: 502, out: { ok: false, error: limitSay(r) || 'The receipt did not go out (' + r.status + ').' } };
  const now = new Date().toISOString();
  const item = { id: rid, kind: 'receipt', title: '🧾 Payment receipt — ' + clip(doc.job, 80), jobId: s(ij.p.id), jobName: s(ij.p.name), pm: '', pmEmail: '', channel: 'email', to: to, subject: subject,
    html: html, text: htmlText(html), attachments: [], steps: [], step: '', approvals: [], status: 'sent', createdAt: now, updatedAt: now, sentAt: now, sentBy: s(who.name) || who.email,
    meta: { invoiceId: invId, amount: amt, auto: true, confirmedBy: who.email } };
  const has = function(l){ return l.some(function(x){ return s(x.id) === rid; }); };
  await kvListUpdate(AQ_KEY, function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; });
  return { status: 200, out: { ok: true, sent: true, id: rid, to: to } };
}

/* patch GOLIVE2 (owner 12/4: "payment receipts" for EVERY recorded customer payment, not only bank-deposit matches): every hour
   (portal-reminders) each payment recorded on a client invoice — typed on the invoice, a deposit match, a draw — dated on / after
   the go-live cutoff and within the last RCPT_DAYS days gets ONE receipt through the same payment-receipt path (autaiReceipt: the
   receipt id is invoice + payment id, else invoice + date + amount, so a bank match and the sweep never send two). Weekdays
   9 AM–5 PM Central only (no weekend notifications); gift codes / referral credits are not payments. */
const RCPT_DAYS = 14;
function rcptPayments(r){
  const out = [];
  arr(r.payments).forEach(function(x){
    if (!x || x.deleted === true || x.void === true) return;
    if (/gift|referral|credit|refund|write.?off|adjust/i.test(s(x.method) + ' ' + s(x.kind))) return;
    const amt = money(num(x.amt != null ? x.amt : x.amount)); if (!(amt > 0)) return;
    const d = ymd(x.date || x.at); if (!d) return;
    out.push({ paymentId: s(x.id), amount: amt, date: d, method: clip(s(x.method) || 'payment', 40) });
  });
  if (!out.length && invPaid(r)) {   /* marked paid with no payment line: one receipt for the invoice amount on its paid date */
    const d = ymd(r.paidDate || r.payDate), amt = money(num(r.amt != null ? r.amt : r.amount));
    if (d && amt > 0) out.push({ paymentId: 'paid_' + d, amount: amt, date: d, method: clip(s(r.payMethod || r.method) || 'payment', 40) });
  }
  return out;
}
async function receiptSweep(opts){
  opts = opts || {};
  const G = GL(); try { await G.loadCutoff(); } catch (e) {}
  const t = opts.now != null ? +opts.now : G._D.now();
  if (!G.live(t)) return { ok: true, waiting: 'go-live' };
  const AA = require('./_lib/autoappr.js'), pt = AA.parts(t), wd = new Date(Date.UTC(pt.y, pt.mo - 1, pt.d)).getUTCDay();
  if (!opts.force && (wd === 0 || wd === 6 || CQ().quiet(t))) return { ok: true, later: 'weekdays 9 AM–5 PM' };   /* patch CUST95 */
  const data = await crmData(true), out = { ok: true, sent: 0, already: 0, skipped: 0, failed: 0 };
  const since = t - RCPT_DAYS * DAY, aq = await kvListRead(AQ_KEY), sentIds = {};
  ((aq && aq.list) || []).forEach(function(x){ if (x && x.kind === 'receipt' && (x.status === 'sent' || (x.meta && x.meta.january))) sentIds[s(x.id)] = 1; });   /* GOLIVE2 JANUARY: a January card (waiting or dismissed) counts */
  for (const r of listOf(data, ['invs', 'invoices'])) {
    if (!isCustomerInvoice(r) || isHistoryInvoice(r) || s(r.fromPayment)) continue;   /* patch ACCTANS: an invoice the CRM made from a payment is a record — nobody is messaged */
    const p = findProject(data, pidOf(r)); if (!p || p.importedHistory === true || p.noSend === true || p.historyOnly === true) continue;
    for (const x of rcptPayments(r)) {
      const at = G.whenMs(x.date);
      if (!isFinite(at) || G.isOld(at, t) || at < since || at > t + DAY) { out.skipped++; continue; }
      if (sentIds[rcptId(s(r.id), { paymentId: x.paymentId, date: x.date }, x.amount)]) { out.already++; continue; }
      let rc; try { rc = await autaiReceipt({ invoiceId: s(r.id), amount: x.amount, date: x.date, method: x.method, paymentId: x.paymentId || undefined }, { email: 'receipts (scheduled)', name: 'GrayCo CRM' }); }
      catch (e) { rc = { out: { ok: false } }; }
      const o = (rc && rc.out) || {};
      if (o.already) out.already++; else if (o.card) out.carded = (out.carded || 0) + 1; else if (o.ok) out.sent++; else if (o.noEmail || o.beforeGoLive || o.portalOnly) out.skipped++; else out.failed++;
    }
  }
  return out;
}

/* patch PORTALAPP: "Sign out all devices" — ends every customer session (browser or installed app) that was opened
   with one of this job's links, without turning the link itself off */
async function signOutDevices(pid){
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal?select=token&project_id=eq.' + encodeURIComponent(pid), { headers: H() });
  if (!r.ok) throw new Error('gc_portal read ' + r.status);
  const toks = (await r.json()).map(function(x){ return s(x.token); }).filter(function(x){ return TOKEN_RE.test(x); });
  let n = 0;
  for (const tk of toks) {
    const w = await fetch(sbUrl() + '/rest/v1/gc_portal_session?revoked=eq.false&kind=in.(customer,handoff,pwfirst,pwchange)&links=cs.' + encodeURIComponent(JSON.stringify([tk])), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ revoked: true }) });
    if (!w.ok) throw new Error('gc_portal_session write ' + w.status);
    try { n += (await w.json()).length || 0; } catch (e) {}
  }
  return { ok: true, signedOut: n };
}

/* ── the door ──────────────────────────────────────────────────────────────── */
function reply(statusCode, headers, obj){ return { statusCode: statusCode, headers: headers, body: JSON.stringify(obj) }; }
async function notActive(headers, t0){
  const wait = MIN_FAIL_MS + Math.floor(Math.random() * 60) - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  return reply(404, headers, { ok: false, error: NOT_ACTIVE });
}

exports.handler = async function (event) {
  event = event || {};
  const t0 = Date.now();
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS', 'x-portal-token, x-portal-session'), {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  const qsp = event.queryStringParameters || {};
  if (event.httpMethod === 'GET' && (qsp.ping === '1' || qsp.ping === 'true')) {
    const ip0 = ipOf(event);
    if (limited(ip0)) return reply(429, headers, { ok: false, error: 'Too many tries.' });
    return reply(200, headers, await ping());
  }
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  let body = {};
  try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const action = s(body.action || 'view');

  /* STAFF */
  if (['create', 'revoke', 'regenerate', 'status', 'final-now', 'send-link', 'settings', 'notify-docs', 'approval', 'invoice-pdf', 'news', 'links', 'payment-receipt', 'gate', 'subshare', 'devices', 'claimhelp', 'portalsee', 'portal-docs', 'share-notice', 'design-state', 'design-picks', 'wassent'].indexOf(action) >= 0) {   /* patch DOCSHARE: share-notice */
    const who = await gcStaffAuth(event);
    if (!who.ok && who.statusCode === 403 && !svcKey()) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY (without it the staff list cannot be read).' });
    if (!who.ok) return reply(who.statusCode, headers, { ok: false, error: who.error });
    if (!svcKey()) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY (Netlify → Environment variables).' });
    /* patch DOORGUARD: the customer's portal (its private link, the invoices, the papers) by ROLE: admins, the office, estimators and PMs; the field, marketing and a
       role nobody knows get a plain no. The people list not readable = try again, never a yes. The trade contacts (subshare): the superintendent too; ✅ Approvals has its own rules inside */
    { let nmD = null; try { nmD = await crmData(false); } catch (e) {}
      const DG = require('./_lib/doorguard.js'), dm = await DG.mayOf(who, nmD || {}), admA = require('./_lib/staff-role.js').isAdmin(who);
      if (!nmD && !admA && !(await isOffice(who).catch(function(){ return false; }))) return reply(503, headers, { ok: false, error: 'The team list could not be read just now. Try again.' });
      if (nmD && !(action === 'subshare' ? dm.sub : action === 'approval' ? !dm.off : dm.price) && !(await isOffice(who).catch(function(){ return false; }))) return reply(403, headers, { ok: false, error: require('./_lib/nomoney.js').REFUSE });
      if (['regenerate', 'revoke', 'devices'].indexOf(action) > -1) { const pn = findProject(nmD || {}, s(body.projectId)); await DG.note('portal', who, ({ regenerate: 'made a new portal link', revoke: 'turned the portal link off', devices: 'signed all devices out' })[action] + ' for ' + clip(pn && pn.name || s(body.projectId), 60)); }
    }   /* patch PMPOSTALL: no customer portal for an APM / super */
    if (action === 'settings') {
      try {
        if (body.set && typeof body.set === 'object') {
          if (body.set.card != null) {   /* patch PAYCARD: admins only; a link that is not https:// is refused, never stored */
            if (!require('./_lib/staff-role.js').isAdmin(who)) return reply(403, headers, { ok: false, error: 'Only an admin changes the credit card payments.' });
            const cu = s(body.set.card && body.set.card.url).trim();
            if (cu && !/^https:\/\/[^\s<>"']{4,300}$/.test(cu)) return reply(400, headers, { ok: false, error: 'The pay link must start with https://' });
            body.set.card = Object.assign({}, body.set.card, { by: who.email, at: new Date().toISOString() });
          }
          if (body.set.plans != null) {   /* patch PORTALSEE: "🛠 Show GrayCo Care maintenance plans on customer portals" — admins only */
            if (!require('./_lib/staff-role.js').isAdmin(who)) return reply(403, headers, { ok: false, error: 'Only an admin turns the maintenance plans on or off for customer portals.' });
            if (typeof body.set.plans !== 'boolean') return reply(400, headers, { ok: false, error: 'Bad request' });
          }
          if (body.set.home != null) {   /* patch CUSTHOME: ⚙ Admin → 🏠 Customer portal home — admins / owners only (by role) */
            if (!require('./_lib/staff-role.js').isAdmin(who)) return reply(403, headers, { ok: false, error: 'Only an owner or an admin changes what customers see on their portal Home.' });
            const hs = body.set.home; if (!hs || typeof hs !== 'object' || Array.isArray(hs) || !Object.keys(hs).length || Object.keys(hs).some(function(k){ return CHOME().KEYS.indexOf(k) < 0 || ['on', 'hidden'].indexOf(hs[k]) < 0; })) return reply(400, headers, { ok: false, error: 'Bad request' });
          }
          return reply(200, headers, Object.assign({ ok: true }, await settingsSet(body.set, who.email)));
        }
        return reply(200, headers, Object.assign({ ok: true }, await settingsGet()));
      } catch (e) { return reply(502, headers, { ok: false, error: 'Could not save the setting. Try again.' }); }
    }
    if (action === 'links') {        /* patch ADM: every portal link's state for Admin → System check (no link codes) */
      if (!require('./_lib/staff-role.js').isAdmin(who)) return reply(403, headers, { ok: false, error: 'Admins only.' });   /* patch AUTHFIX */
      try {
        const r = await sbFetch(sbUrl() + '/rest/v1/gc_portal?select=project_id,created_at,last_viewed_at,revoked,sent_at&order=created_at.desc&limit=2000', { headers: H() });
        if (!r.ok) return reply(r.status === 404 ? 503 : 502, headers, { ok: false, error: r.status === 404 ? 'Portal not set up: run docs/portal-setup.sql in Supabase.' : 'gc_portal read ' + r.status });
        const rows = await r.json();
        return reply(200, headers, { ok: true, links: (Array.isArray(rows) ? rows : []).map(function(x){ return { projectId: x.project_id, createdAt: x.created_at, lastViewedAt: x.last_viewed_at, revoked: !!x.revoked, sentAt: x.sent_at }; }) });
      } catch (e) { return reply(500, headers, { ok: false, error: 'The portal server hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'portalsee') {   /* patch PORTALSEE: the editor's "What the customer sees" — what Automatic means on this job (yes / no only) */
      try {
        const data = await crmData(true), p = findProject(data, s(body.projectId));
        if (!p) return reply(404, headers, { ok: false, error: 'That job is not in the CRM.' });
        const a = await portalShowFor(data, Object.assign({}, p, { portalShow: {}, portalOverrides: null, _pcfgAuto: true }));   /* patch PORTALJOB: Automatic alone */
        const auto = {}; PS().KEYS.forEach(function(k){ auto[k] = a[k] === true; });
        return reply(200, headers, { ok: true, commercial: a.commercial, gc: a.gc, plansOn: a.plansOn, auto: auto, hasSuper: !!s(p.superintendent) });
      } catch (e) { return reply(502, headers, { ok: false, error: 'Could not read the portal settings.' }); }
    }
    if (action === 'gate') {   /* patch PORTALGATE: what waits to go in a portal (op state), or look for new things now (op scan) */
      try {
        if (s(body.op) === 'scan') return reply(200, headers, await gateScan({ pid: s(body.projectId) }));
        if (/^seen/.test(s(body.op))) {   /* patch CLAIMWAY: the office's Keep / Hide list */
          if (!(require('./_lib/staff-role.js').isAdmin(who) || await isOffice(who))) return reply(403, headers, { ok: false, error: 'The office and the admins look after this list.' });
          return reply(200, headers, s(body.op) === 'seen' ? await gateSeen() : await gateSeenSet(s(body.projectId), strs(body.keys).slice(0, 100), s(body.op) === 'seen_hide', low(who.email)));
        }
        return reply(200, headers, await gateState(s(body.projectId)));
      } catch (e) { return reply(502, headers, { ok: false, error: 'The portal gate hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'devices') {   /* patch PORTALAPP: the job's "Sign out all devices" — every phone / app signed in to this customer's portal must sign in again */
      const dpid = s(body.projectId);
      if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(dpid)) return reply(400, headers, { ok: false, error: 'Open a job first.' });
      try { return reply(200, headers, await signOutDevices(dpid)); }
      catch (e) { return reply(502, headers, { ok: false, error: 'Could not sign the devices out. Try again.' }); }
    }
    if (action === 'claimhelp') {   /* patch CLAIMHELP: ⚙ Admin → 🛡 Insurance claim help, the job's claim-step preview and "Tell the customer" */
      try { const ch = await claimHelpAction(body, who); return reply(ch.status, headers, ch.out); }
      catch (e) { return reply(502, headers, { ok: false, error: 'The insurance claim help hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'subshare') {   /* patch SUBCONTACT: the job page's "Share contact with customer" (op get | set) */
      try { const a = await subcLib().staff(exports._core, body, who); return reply(a.status, headers, a.out); }
      catch (e) { return reply(500, headers, { ok: false, error: 'The trade contacts hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'wassent') {   /* patch WASSENT: Data check's "draft, but it looks like it was sent before" (reads only) */
      try { const a = await require('./_lib/wassent.js').staff(exports._core, body, who); return reply(a.status, headers, a.out); }
      catch (e) { return reply(500, headers, { ok: false, error: 'The check hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'approval') {
      /* patch APPRSAFE: each person's own cards, no amount for a role that sees no money; a superintendent / an Assistant PM: the field cards that wait on them (_lib/apprsee.js) */
      try { const SEE = require('./_lib/apprsee.js'), V = await SEE.viewer(who, await crmData(false).catch(function(){ return {}; }));
        const a = await approvalAction(body, who, V); await apprAfter(body, a); return reply(a.status, headers, SEE.answer(a.out, V)); }
      catch (e) { return reply(500, headers, { ok: false, error: 'The approval hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'portal-docs') {   /* patch PORTALFIX3: the job's portal documents exactly as the customer sees them (number, section, title,
      the job line, signed / needs signature) — the CRM's "Portal documents" list. Titles only: no links, nothing changes. */
      try {
        const data = await crmData(true), p = findProject(data, s(body.projectId)); if (!p) return reply(404, headers, { ok: false, error: 'That job is not in the cloud yet.' });
        const recOf = new Map(), v = await buildView(data, p, { noGateQueue: true, recOf: recOf });
        const docs = arr(v.docs).filter(function(d){ return d.n; }).map(function(d){ const r = recOf.get(d) || {}; return { n: d.n, id: r.id || '', link: !!r.link, override: r.ps || '', section: d.section, title: d.title, file: d.file || '', sub: d.sub || '', date: d.date || '', sign: d.sign || null }; });
        return reply(200, headers, { ok: true, docs: docs, sections: v.docSections || [] });
      } catch (e) { return reply(502, headers, { ok: false, error: 'Could not read the portal list just now.' }); }
    }
    if (action === 'invoice-pdf') {   /* patch AP2: the PDF the customer gets, for the approval preview */
      try {
        const data = await crmData(true); const ij = invoiceAndJob(data, s(body.invoiceId));
        if (!ij) return reply(404, headers, { ok: false, error: 'That invoice (or its job) is not in the cloud yet.' });
        const v = require('./_lib/invoice-view.js').build(invoiceView(data, ij.p, ij.r));   /* patch CUSTPORTAL: what the customer gets is the CRM's invoice */
        return reply(200, headers, { ok: true, filename: 'Invoice-' + v.number.replace(/[^A-Za-z0-9_.-]/g, '') + '.html', html: v.html, number: v.number });
      } catch (e) { return reply(500, headers, { ok: false, error: 'Could not make the PDF: ' + clip(e && e.message || e, 120) }); }
    }
    if (action === 'news') {          /* patch AP2: "News: subscribed / unsubscribed (date)" and an admin's re-subscribe */
      const N = newsLib(), op = s(body.op), admin = require('./_lib/staff-role.js').isAdmin(who);   /* patch AUTHFIX */
      try {
        if (op === 'status') return reply(200, headers, { ok: true, status: await N.status((Array.isArray(body.emails) ? body.emails : []).filter(function(e){ return typeof e === 'string'; }).slice(0, 500)) });
        if (!admin) return reply(403, headers, { ok: false, error: 'Only Owner 1 or Owner 2 can change who gets GrayCo News.' });
        if (op === 'resubscribe') {
          if (body.customerAsked !== true) return reply(400, headers, { ok: false, error: 'Re-subscribe only when the customer asked for it.' });
          const okR = await N.resubscribe(s(body.email), 'admin ' + who.email + ' (customer asked)');
          return reply(okR ? 200 : 502, headers, { ok: okR, status: okR ? await N.status([s(body.email)]) : null });
        }
        if (op === 'unsubscribe') { const okU = await N.unsubscribe(s(body.email), 'admin ' + who.email); return reply(okU ? 200 : 502, headers, { ok: okU }); }
        if (op === 'subscribers') { const list = await N.subscribers(await crmData(true)); return reply(200, headers, { ok: true, count: list.length, subscribers: list }); }
        return reply(400, headers, { ok: false, error: 'Bad request' });
      } catch (e) { return reply(503, headers, { ok: false, setup: true, error: 'GrayCo News list is not set up: run docs/news-unsubscribe.sql in Supabase.' }); }
    }
    if (action === 'payment-receipt') {   /* patch AUTAI: the customer's receipt once a payment is confirmed (never asks) */
      try { const rc = await autaiReceipt(body, who); return reply(rc.status || 200, headers, rc.out); }
      catch (e) { return reply(500, headers, { ok: false, error: 'The receipt hit a problem: ' + clip(e && e.message || e, 120) }); }
    }
    const pid = s(body.projectId);
    if (!pid) return reply(400, headers, { ok: false, error: 'Open a job first.' });
    if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return reply(400, headers, { ok: false, error: 'That job id is not one the portal can use (' + clip(pid, 30) + ').' });
    try {
      if (action === 'status') {
        const row = await activeFor(pid);
        return reply(200, headers, { ok: true, active: !!row, url: row ? linkFor(event, row.token) : '', lastViewedAt: row ? row.last_viewed_at : null });
      }
      if (action === 'design-state') {   /* patch PORTAL3D: the job card's 🧊 3D design sheet — which plan builder model the customer gets now (its id only), and whether plans are hidden from them */
        const data = await crmData(false), p = findProject(data, pid); if (!p) return reply(404, headers, { ok: false, error: 'That job is not on the portal.' });
        return reply(200, headers, Object.assign({ ok: true, hidden: !(await pdOf(data, p, { preview: true }, {})).a.doc_plans }, await require('./_lib/design3d.js').state(exports._core, data, p)));
      }
      if (action === 'design-picks') {   /* patch ROOMDESIGN: what the customer chose on their 3D design (list · 'used' = it is on the plan now · 'own' = an answer to their own pick) */
        const DP = require('./_lib/designpicks.js'), data = await crmData(false), p = findProject(data, pid); if (!p) return reply(404, headers, { ok: false, error: 'That job is not on the portal.' });
        try {
          if (!s(body.op) || body.op === 'list') return reply(200, headers, Object.assign({ ok: true }, await DP.staffList(exports._core, pid, body.planId)));
          const su = arr(data.users).find(function(u){ return low(u.email) === low(who.email); }) || {};
          return reply(200, headers, await DP.staffAct(exports._core, pid, body, { by: s(su.name) || low(who.email), mayCatalog: require('./_lib/staff-role.js').isAdmin(who) || (await isOffice(who)) || /estimat/i.test(s(su.role) + ' ' + s(su.profile) + ' ' + s(who.role)) }));
        } catch (e) { if (!(e instanceof DP.No)) throw e; return reply(e.code, headers, { ok: false, error: e.message }); }
      }
      if (action === 'revoke' || action === 'regenerate') await revokeFor(pid);
      if (action === 'revoke') return reply(200, headers, { ok: true, active: false });
      if (action === 'final-now') {
        const rep = await runReminders({ projectId: pid });
        return reply(200, headers, rep);
      }
      if (action === 'send-link') return reply(200, headers, await sendLink(pid, event, who.email));
      if (action === 'notify-docs') return reply(200, headers, await notifyDocs(pid, event, {}));
      if (action === 'share-notice') { const sn = await shareNotice(pid, body, who); return reply(sn.status, headers, sn.out); }   /* patch DOCSHARE */
      const token = await createFor(pid, who.email);
      return reply(200, headers, { ok: true, active: true, url: linkFor(event, token) });
    } catch (e) {
      if (e && e.setup) return reply(503, headers, { ok: false, setup: true, error: 'Portal not set up: run docs/portal-setup.sql in Supabase.' });
      if (e && e.plain) return reply(502, headers, { ok: false, error: e.plain });
      return reply(500, headers, { ok: false, error: 'The portal server hit a problem: ' + clip(e && e.message || e, 120) });
    }
  }

  /* PUBLIC */
  if (action !== 'view' && action !== 'photos' && action !== 'invoice' && action !== 'referral' && action !== 'crew' && action !== 'app' && action !== 'est-viewed' && action !== 'photo-add' && action !== 'payapp-file' && action !== 'payapp-approve' && action !== 'reach' && action !== 'design') return reply(400, headers, { ok: false, error: 'Bad request' });   /* patch ESTPDF: est-viewed; patch CUSTPORTAL: photo-add */
  const ip = ipOf(event);
  if (limited(ip)) { await sleep(MIN_FAIL_MS); return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + OFFICE_PHONE + '.' }); }
  const token = s(gcHeader(event, 'x-portal-token') || body.t);
  let row = null;
  const sessTok = s(gcHeader(event, 'x-portal-session'));
  if (!TOKEN_RE.test(token) && TOKEN_RE.test(sessTok) && svcKey()) {
    /* 33.151: signed in with a code (portal-access.js) — the session opens only jobs whose link is still on */
    try { row = await sessionRow(sessTok, s(body.projectId)); } catch (e) { row = null; }
    if (!row) { try { row = await cpreviewRow(sessTok, s(body.projectId)); } catch (e) { row = null; } }   /* patch PORTALFIX2: 👁 staff preview */
    if (!row) { noteBad(ip); return notActive(headers, t0); }
    if (row.preview) { body.preview = true; if (CPREVIEW_OK.indexOf(action) < 0) return reply(403, headers, { ok: false, preview: true, error: 'This is a preview — only the customer can do this from their own portal.' }); }
  } else {
  if (!TOKEN_RE.test(token) || !svcKey()) { noteBad(ip); return notActive(headers, t0); }
  try { row = await tokenRow(token); } catch (e) { row = null; }
  if (!row || row.revoked === true) { noteBad(ip); return notActive(headers, t0); }
  }
  let data, p;
  try { data = await crmData(false); p = findProject(data, row.project_id); } catch (e) { return reply(503, headers, { ok: false, error: 'We could not load your job just now. Please try again in a minute, or call GrayCo ' + OFFICE_PHONE + '.' }); }
  if (!p) return notActive(headers, t0);
  if (action === 'reach') {   /* patch ESTSEND (owner 12/18): the first sign-in "Send me texts / e-mails too" — portal only is the default */
    if (body.preview === true && s(body.op) === 'save') return reply(403, headers, { ok: false, preview: true, error: 'This is a preview — only the customer can choose this.' });
    try { const rr = await reachPortal(data, p, body); return reply(rr.code, headers, rr.body); }
    catch (e) { return reply(503, headers, { ok: false, error: 'We could not save that just now. Please try again, or call GrayCo ' + OFFICE_PHONE + '.' }); }
  }
  if (action === 'est-viewed') {   /* patch ESTPDF: the customer opened the estimate's PDF → "Viewed" (a staff preview never counts) */
    if (body.preview === true) return reply(200, headers, { ok: true, preview: true });
    const shown = arr(data.estimates).some(function(e){ return e && s(e.id) === s(body.estId) && proposalShown(e, s(p.id), p); });
    if (!shown) return reply(404, headers, { ok: false });
    return reply(200, headers, { ok: await estViewed(p, body.estId) });
  }
  if (action === 'photo-add') {   /* patch CUSTPORTAL: the customer adds a photo to the job's GrayCo Photos */
    if (body.preview === true) return reply(403, headers, { ok: false, error: 'Preview — only the customer can add photos.' });
    try { const r = await custPhotoAdd(p, body); return reply(r.status || 200, headers, r.out); }
    catch (e) { return reply(503, headers, { ok: false, error: 'We could not add that photo just now. Please try again, or call GrayCo ' + OFFICE_PHONE + '.' }); }
  }
  if (action === 'photos') {
    try { if ((await portalShowFor(data, p)).photos === false) return reply(200, headers, { ok: true, photos: [], expiresIn: SIGN_SECS }); } catch (e) {}   /* patch PORTALSEE: the Photos tab is hidden on this job */
    try { if (!(await pdOf(data, p, row, body)).a.photos) return reply(200, headers, { ok: true, photos: [], expiresIn: SIGN_SECS }); } catch (e) {}   /* patch PORTALDEF: this person may not see photos */
    const recs = await grayCoRecords();
    /* patch VISITPORTAL (owner 12/04): every CompanyCam project of the job — its link, ccMoreIds, and the projects of the lead it
       came from (the first visit) — and the lead's GrayCo Photos, as soon as the portal is opened; 🔒 staff only never */
    let ccList = []; try { ccList = VP().ccIdsFor(data, p); } catch (e) { ccList = ccIdOf(p) ? [{ ccId: ccIdOf(p) }] : []; }
    let cc = []; const ccSeen = {};
    for (const x of ccList) {
      let part = []; try { part = await ccCustomerPhotos(p, recs, 'customer', x.ccId); } catch (e) { part = []; }   /* patch CCPHOTOS2: a click decides, on the server */
      part.forEach(function(ph){ if (!ccSeen[ph.id]) { ccSeen[ph.id] = 1; cc.push(ph); } });
    }
    let leadIds = []; try { leadIds = VP().leadIdsOf(data, p); } catch (e) { leadIds = []; }
    const gc = await grayCoPhotos(p.id, recs || [], leadIds);
    const list = gc.concat(cc).sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    /* patch X12: the AI photo tag's STAGE label only ("Tear-off", "Finished") — never a damage word */
    try { const ai = (await kvRead(['gc_photo_ai'])).gc_photo_ai; const map = (ai && ai.map) || {}; const X12 = require('./_lib/x12.js');
      list.forEach(function(x){ const k = /^cc_/.test(s(x.id)) ? 'cc:' + s(x.id).slice(3) : s(x.id), lab = X12.portalLabel(map[k]); if (lab) x.stage = lab; }); } catch (e) {}
    return reply(200, headers, { ok: true, photos: list, expiresIn: SIGN_SECS });
  }
  let refMe = null;   /* patch REALTORREF: a realtor's own membership, never the job's */
  if (action === 'referral') {
    try {
      const rk = await pdOf(data, p, row, body);
      /* the household: only the "Refer a friend" card (portal-sign refer) — the credit, codes and membership are the customer's alone; not certain who it is → not now */
      if ((await portalShowFor(data, p)).referral === false || ['own', 'job'].indexOf(PS().referralFor(rk)) < 0) return reply(200, headers, { ok: false, off: true, error: 'Not on this portal.' });   /* patch PORTALSEE + REFWHO */
      if (PS().referralFor(rk) === 'own') refMe = rk.realtor;
    } catch (e) { return reply(200, headers, { ok: false, off: true, error: 'Not on this portal.' }); }
  }
  if (action === 'referral') {   /* patch REF: the referral program card — join, refer a friend, the member's gift cards, use a gift card on this job */
    if (body.preview === true && s(body.op) && s(body.op) !== 'state') return reply(200, headers, { ok: false, error: 'Preview — nothing is saved.' });
    const rr = await require('./_lib/referral.js').portal(data, p, body, { ip: ip, me: refMe });
    return reply(rr.code || 200, headers, rr.body);
  }
  if (action === 'app') {   /* patch PORTALAPP: the numbers on the portal / the app icon, and "Turn on notifications" (_lib/capp.js) */
    try { const ap = await require('./_lib/capp.js').portal(exports._core, data, p, body, { preview: body.preview === true }); return reply(ap.code || 200, headers, ap.body); }
    catch (e) { return reply(503, headers, { ok: false, error: 'We could not load that just now.' }); }
  }
  if (action === 'design') {   /* patch PORTAL3D (owner 12/23): the job's 3D design — an attached page / PDF / picture, or its plan builder model (_lib/design3d.js) */
    try { if (!(await pdOf(data, p, row, body)).a.doc_plans) return reply(200, headers, { ok: true, items: [] }); } catch (e) { return reply(200, headers, { ok: true, items: [] }); }
    try { const d3 = await require('./_lib/design3d.js').portal(exports._core, data, p, body, { by: clip(p.client || p.clientName || p.customer, 80) }); return reply(d3.code, headers, d3.body); }
    catch (e) { return reply(503, headers, { ok: false, error: 'We could not open the design just now. Please try again in a minute.' }); }
  }
  if (action === 'crew') {   /* patch SUBCONTACT: the "Your crew" card (op state) / "Request your trade contacts" (op request) */
    try { if (!(await pdOf(data, p, row, body)).a.subNames) return reply(200, headers, { ok: true, off: true, crew: [] }); } catch (e) {}   /* patch PORTALDEF: no sub / crew names for this person */
    try { const cr = await subcLib().portal(exports._core, data, p, body, {}); return reply(cr.code || 200, headers, cr.body); }
    catch (e) { return reply(503, headers, { ok: false, error: 'We could not load that just now. Please try again, or call GrayCo ' + OFFICE_PHONE + '.' }); }
  }
  if (action === 'payapp-file' || action === 'payapp-approve') {   /* patch PORTALKIND2: the GC / commercial customer's pay apps on the main portal (the #g= link's own rules, _lib/gcp.js) */
    if (!commercialKind(data, p)) return reply(404, headers, { ok: false, error: 'That pay app is not in your portal.' });
    try { if ((await portalShowFor(data, p)).pay === false || !(await pdOf(data, p, row, body)).a.doc_invoice) return reply(404, headers, { ok: false, error: 'That pay app is not in your portal.' }); } catch (e) {}
    const G = require('./_lib/gcp.js');
    if (action === 'payapp-file') {
      const st = await G.jobState(p.id), pa = st.payapps.find(function(x){ return x.id === s(body.id) && x.ref && !/void|draft|waiting/.test(x.status); });
      if (!pa) return reply(404, headers, { ok: false, error: 'That pay app has no PDF.' });
      return reply(200, headers, { ok: true, url: await G.docSigned(pa.ref), name: pa.fileName || ('Pay app ' + pa.number + '.pdf') });
    }
    if (body.preview === true) return reply(403, headers, { ok: false, preview: true, error: 'This is a preview — only the customer can approve.' });
    { const st = await require('./_lib/addrmark.js').signStop(event); if (st) return reply(st.status, headers, st.out); }   /* patch ADDRSIGN: an approval with a name on it is a signature */
    const r = await G.gcApprovePay(data, p, body, ip);
    return reply(r.code, headers, r.out);
  }
  if (action === 'invoice') {   /* patch AP2: one of this job's invoices as a PDF (never a draft, never another job's) */
    try { if ((await portalShowFor(data, p)).pay === false) return reply(404, headers, { ok: false, error: 'That invoice is not in your portal.' }); } catch (e) {}   /* patch PORTALSEE: Payments hidden */
    try { if (!(await pdOf(data, p, row, body)).a.doc_invoice) return reply(404, headers, { ok: false, error: 'That invoice is not in your portal.' }); } catch (e) {}   /* patch PORTALDEF */
    const r = listOf(data, ['invs', 'invoices']).find(function(x){ return s(x.id) === s(body.id) && invOfProject(x, p) && isCustomerInvoice(x); });
    if (!r || await require('./_lib/invhold.js').held(data, r)) return reply(404, headers, { ok: false, error: 'That invoice is not in your portal.' });   /* patch ACCTANS: + one still waiting for its approval */
    /* patch CUSTPORTAL (owner 11/02: "I want 1 invoice … the blue animated screen should be my invoice"): the CRM's own invoice
       (_lib/invoice-view.js) — View invoice and Download PDF (its print) both; the plain PDF is never sent to the page */
    const v = require('./_lib/invoice-view.js').build(invoiceView(data, p, r));
    return reply(200, headers, { ok: true, html: v.html, number: v.number });
  }
  const view = await buildView(data, p);
  try { const GNL = GN(), mem = row.ident ? await GNL.members(data, p) : []; view.customer.greet = GNL.portal(data, p, row.ident || null, mem, 'en').greet; view.customer.greetEs = GNL.portal(data, p, row.ident || null, mem, 'es').greet; } catch (e) {}   /* patch GREETCO: the greeting is WHO signed in (a person → their first name; the company's own login → "<Company> team") */
  try { const cd = (await settingsGet()).card; view.payCard = cd.url ? { url: cd.url, note: cd.note } : null; } catch (e) { view.payCard = null; }   /* patch PAYCARD */
  try { const sa = await subcLib().readAll(exports._core); view.crew = subcLib().crewFor(p, sa.subs, subcLib().recOf(sa.list, p.id)); } catch (e) { view.crew = []; }   /* patch SUBCONTACT: only the approved subs' shared fields */
  try { showApply(view, await portalShowFor(data, p)); } catch (e) { showApply(view, PS().resolve(p, { gc: view.variant === 'gc', commercial: true, plansOn: false })); }   /* patch PORTALSEE: what this customer sees (a hidden section is never sent) */
  try { view.super = view.show && view.show.super ? PS().superOf(p, data.users) : null; } catch (e) { view.super = null; }   /* patch PORTALSEE: 👷 Your Superintendent — name, work phone, work e-mail only */
  try { view.payNow = view.show && view.show.pay === false ? null : await require('./_lib/portalpay.js').viewInfo(data, p, view, { preview: body.preview === true }); } catch (e) { view.payNow = null; }   /* patch PORTALPAY: 💳 Pay now per open invoice (card / bank) — or "Pay by check or call us" when no processor is set up */
  try {   /* patch PORTALDEF: ⚙ Admin → 🌐 Portal defaults — what THIS person (homeowner, GC, property manager, adjuster, invited, team) may see; taken out here, never sent */
    const pd = await pdOf(data, p, row, body);
    if (pd.a.logs) { let lg = data.logs; if (!Array.isArray(lg)) { try { lg = arr((await kvRead(['logs'])).logs); } catch (e) { lg = []; } }
      const names = arr(p.subs).map(function(r){ return s(r && (r.name || r.sub || r.company)); }).concat(listOf(data, ['subs', 'vendors']).map(function(r){ return s(r && (r.name || r.company)); }));
      view.dailyLogs = PDL().PD.logsFor(lg, p.id, names, 14); }
    if (pd.kind === PDL().baseOf(exports._core, data, p).kind) pd.a._paperOn = PDL().PD.paperSel(p).on;   /* the customer: a paper switched ON on the job shows even where the default hides its kind */
    PDL().PD.applyView(view, pd.a); view.viewer = pd.kind;
    if (view.show && !(pd.realtor ? PS().referralFor(pd) === 'own' : PS().referralKind(pd.kind))) view.show.referral = false;   /* patch REFWHO */
  } catch (e) { try { PDL().PD.scrubNever(view); } catch (x) {} }
  try { view.welcome = view.viewer === 'ins' || view.viewer === 'guest' ? null : welcomeOf(data, p, row); } catch (e) { view.welcome = null; }   /* patch PORTALWELCOME: 👋 the Home welcome card — the kind is decided HERE */
  try {   /* patch PORTALKIND2 (owner 12/11): a GC / commercial customer — commercial wording on the page, and the pay apps (retainage, approve) */
    if (commercialKind(data, p)) {
      view.commercial = true;
      const pdA = (await pdOf(data, p, row, body)).a;
      if (!(view.show && view.show.pay === false) && pdA.doc_invoice) { view.payApps = await payAppsView(data, p); if (!pdA.doc_co) { view.payApps.cos = []; view.payApps.changeOrders = []; view.payApps.coTotal = 0; } }
    }
  } catch (e) { try { console.log('[portal] pay apps skipped: ' + clip(e && e.message || e, 120)); } catch (x) {} }
  try { if ((await pdOf(data, p, row, body)).a.doc_plans && require('./_lib/design3d.js').hint(exports._core, data, p)) view.design3d = true; } catch (e) {}   /* patch PORTAL3D: the page asks for the design only then */
  if (body.preview !== true) { try { await require('./_lib/invhold.js').sawAll(data, view.money && view.money.invoices); } catch (e) {} }   /* patch ACCTANS: what the customer saw is never taken away */
  /* when was it last opened (at most once every 10 minutes per link) */
  const last = row.last_viewed_at ? Date.parse(row.last_viewed_at) : 0;
  if (row.token && body.preview !== true && (!last || Date.now() - last > 10 * 60e3)) {   /* patch INSP: a staff preview is not a visit */
    try { await fetch(sbUrl() + '/rest/v1/gc_portal?token=eq.' + encodeURIComponent(row.token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ last_viewed_at: new Date().toISOString() }) }); } catch (e) {}
  }
  return reply(200, headers, view);
};

/* patch PORTALWELCOME (owner 12/9, preview): "👋 Welcome to your GrayCo portal" on the portal Home, worded for the customer's
   KIND — the same rules as the welcome e-mail (_lib/welcome.js custKind: 'homeowner' | 'insurance' | 'pm' | 'gc' | '' unknown).
   The page never decides the kind. Sent: the kind, how many of this customer's jobs we have (a property manager's "all your
   properties"), and a one-way key for "Got it" on that device — no name, no contact, nothing staff-only, no sub. */
function welcomeOf(data, p, row){
  const WL = require('./_lib/welcome.js');
  let c = null; try { c = WL._t.customerOf(data, 'job', p); } catch (e) { c = null; }
  let kind = WL.custKind(c, p, null) || '';
  /* patch PORTALKIND: the insurance welcome only on a job MARKED insurance (welcome.js custKind also reads loose words — water, fire,
     storm, hail, claim — and the CRM's automatic insurance tag); a marked insurance homeowner job always gets it */
  try {
    const marked = CH().insuranceType(p, data), gc = portalStyle(data, p).gc;
    if (kind === 'insurance' && !marked) kind = gc ? 'gc' : 'homeowner';
    else if ((kind === 'homeowner' || kind === '') && marked && !gc) kind = 'insurance';
  } catch (e) {}
  const del = {}; arr(data.gc_deleted_projects).forEach(function(x){ del[s(x)] = 1; });
  const cid = s(p.customerId || p.custId) || s(c && c.cust && c.cust.id), em = low(p.clientEmail || p.customerEmail);
  const jobs = arr(data.projects).filter(function(x){
    if (!x || del[s(x.id)] || x.deleted === true) return false;
    if (s(x.id) === s(p.id)) return true;
    return (!!cid && s(x.customerId || x.custId) === cid) || (!!em && low(x.clientEmail || x.customerEmail) === em);
  }).length;
  const key = crypto.createHash('sha256').update('pwelcome|' + (cid || em || s(p.id))).digest('hex').slice(0, 16);
  return { kind: kind, jobs: Math.max(1, jobs, Number(row && row.jobs) || 0), key: key };
}
/* GrayCo's company papers shared with GCs (COI, W-9 dated today, licenses, safety) → the view's documents (patch GCPORTAL, W9AUTO) */
async function companyDocsInto(view){
  try {
    const GCP = require('./_lib/gcp.js'), cd = GCP.docsForGc(await GCP.companyDocs()), full = arr(await GCP.companyDocs());
    const refs = cd.map(function(d){ const r = full.find(function(x){ return s(x.id) === d.id; }); return r && refPath(r.ref) ? r.ref : ''; }).filter(Boolean);
    const sg = refs.length ? await signRefs(refs) : {};
    try { const W9A = require('./_lib/w9auto.js'), w9 = full.find(function(x){ return W9A.isGrayCoW9(x) && cd.some(function(d){ return d.id === s(x.id); }); });   /* patch W9AUTO: GrayCo's W-9 dated today */
      if (w9) { const pr = await W9A.portalRef(w9); if (pr.dated) { const sg2 = await signRefs([pr.ref]); if (sg2[pr.ref]) sg[w9.ref] = sg2[pr.ref]; } } } catch (e) {}
    cd.forEach(function(d){ const r = full.find(function(x){ return s(x.id) === d.id; }); const u = r && sg[r.ref]; if (u) view.docs.push({ kind: 'company', title: clip('GrayCo — ' + d.title, 90), date: ymd(r.at), type: 'pdf', url: u, expires: d.expires }); });
  } catch (e) {}
}
/* patch PORTALKIND2 (owner 12/11: GC portal clean-up; "we use AIA type documents too on the commercials, have choice for those"):
   the SERVER's GC / commercial kind — the job's portal style is GC (we are the sub), or the welcome kind is 'gc' (a GC /
   commercial / business customer, not a property manager). Homeowners, insurance and property managers: never. */
function commercialKind(data, p){
  if (!p) return false;
  try { if (portalStyle(data, p).gc) return true; } catch (e) {}
  try { const WL = require('./_lib/welcome.js'); let c = null; try { c = WL._t.customerOf(data, 'job', p); } catch (e) { c = null; } return WL.custKind(c, p, null) === 'gc' && !CH().insuranceType(p, data); } catch (e) { return false; }
}
/* the pay application document chosen for the job: 'aia' (AIA-style G702 / G703, patch AUTO8) or 'standard'; unset → the customer's
   last choice (customer record payAppFormat, else their newest other job that has one) → 'aia' (what every pay app was until now) */
const PAYFMT = { aia: 'AIA-style (G702 / G703)', standard: 'Standard pay app' };
function payAppFormat(data, p){
  const v = low(p && p.payAppFormat); if (PAYFMT[v]) return v;
  const c = custRecOf(data, p) || {}, cv = low(c.payAppFormat); if (PAYFMT[cv]) return cv;
  const cid = s(p.customerId), nm = low(p.client || p.customer);
  const other = arr(data.projects).filter(function(x){ return x && x.id !== p.id && PAYFMT[low(x.payAppFormat)] && ((cid && s(x.customerId) === cid) || (nm && low(x.client || x.customer) === nm)); })
    .sort(function(a, b){ return s(b.payAppFormatAt || b.updatedAt).localeCompare(s(a.payAppFormatAt || a.updatedAt)); })[0];
  return other ? low(other.payAppFormat) : 'aia';
}
/* the main portal's pay apps: the same list and rules as the GC's #g= project page (gcp.js gcView), the retainage held / released */
async function payAppsView(data, p){
  const G = require('./_lib/gcp.js'), st = await G.jobState(p.id), fmt = payAppFormat(data, p);
  st.payapps = require('./_lib/gcp.js').payState(st.payapps, data, p);   /* patch PAYAPPINV: paid = its invoice is paid */
  const pays = arr(st.payapps).filter(function(x){ return x.status !== 'void' && x.status !== 'draft' && x.status !== 'waiting'; }).map(function(x){ const o = G.payOut(x); o.format = PAYFMT[low(x.format)] ? low(x.format) : (x.source === 'aia' ? 'aia' : fmt); o.formatLabel = PAYFMT[o.format]; return o; });
  const cos = arr(st.cos).filter(function(x){ return x.status !== 'void' && x.status !== 'pricing' && !(x.preqId && x.status === 'requested'); }).map(G.coOut);
  const a8 = arr(p.payApps).filter(function(a){ return a && a.id && !a.removed && a.status !== 'draft'; }).sort(function(a, b){ return (Number(a.n) || 0) - (Number(b.n) || 0); });
  const released = Math.max(0, Math.round((Number(p.retainageBilled) || 0) * 100) / 100);
  const lastRet = a8.length ? Number(a8[a8.length - 1].retainage) || 0 : pays.reduce(function(m, x){ return Math.max(m, Number(x.retainage) || 0); }, 0);
  /* ONE change order list (owner 12/11): the CRM job's approved change orders + the GC link's, each once — matched by the GC link
     CO's id (the CRM CO's gcpCoId, the link CO's importedAs) or by its number; the total counts every approved / signed one once */
  const pid = s(p.id), out = [], counts = coIn(p, listOf(data, ['invs', 'invoices']), listOf(data, ['cos', 'changeOrders']));
  listOf(data, ['cos', 'changeOrders']).filter(function(r){ return r && pidOf(r) === pid && coShown(r, /approv|sign|accept|execut/); }).forEach(function(c){
    out.push({ id: s(c.id), gcpId: s(c.gcpCoId), number: s(c.coNum || c.number).replace(/^#/, ''), title: clip(c.desc || c.description || c.title || c.name || 'Change order', 120),
      amount: money(num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total))), date: ymd(c.date || c.approvedDate || c.savedAt), status: 'approved', counted: counts(c) });
  });
  cos.forEach(function(g){
    const raw = arr(st.cos).find(function(x){ return x.id === g.id; }) || {};
    const hit = out.find(function(c){ return (c.gcpId && c.gcpId === g.id) || (s(raw.importedAs) && c.id === s(raw.importedAs)) || (c.number && s(g.number) && c.number === s(g.number)); });
    if (hit) { if (!hit.gcpId) hit.gcpId = g.id; if (g.status === 'signed') { hit.status = 'signed'; hit.counted = true; } if (!hit.number) hit.number = s(g.number); return; }
    out.push({ id: '', gcpId: g.id, number: s(g.number), title: g.title, amount: g.amount, date: ymd(g.signedAt || g.pricedAt || g.requestedAt), status: g.status, counted: g.status === 'signed' });
  });
  const coTotal = Math.round(out.reduce(function(t, c){ return t + (c.counted ? num(c.amount) : 0); }, 0) * 100) / 100;
  const changeOrders = out.map(function(c){ return { key: c.gcpId || c.id, number: c.number, title: c.title, amount: c.amount, date: c.date, status: c.status, counted: c.counted }; });
  return { format: fmt, formatLabel: PAYFMT[fmt], payapps: pays, cos: cos, changeOrders: changeOrders, coTotal: coTotal, retainage: { held: Math.max(0, Math.round((lastRet - released) * 100) / 100), released: released, pct: Number(p.retainagePct) || null } };
}
/* for portal-reminders.js and the tests */
exports._a2hs = { linkMailHtml: linkMailHtml };   /* patch A2HS: tests (the home-screen tip in the portal link e-mail) */
exports._core = { isOffice: isOffice, gateSeen: gateSeen, gateSeenSet: gateSeenSet, gateScan: gateScan, estPaper: estPaper, estStop: estStop, invOfProject: invOfProject, gateQueue: gateQueue, isCustomerInvoice: isCustomerInvoice,   /* patch ACCTBOARD */
  verDocs: verDocs, docVerOf: docVerOf,   /* patch PORTALDOCS */
  starterFirst: starterFirst, pwSentence: pwSentence, withPwLine: withPwLine, firstForPid: firstForPid, seniorPm: async function(){ let d = {}; try { d = await crmData(true); } catch (e) {} return PEOPLE().seniorPm(d.users, d.gc_senior_pm); }, people: PEOPLE, JA: JA, jaAllows: jaAllows, pmByName: async function(name){ const n = s(name); if (!n) return null; let d = {}; try { d = await crmData(true); } catch (e) {} return pmOf(d, { pm: n }); }, officeTodo: officeTodo, taskListOf: taskListOf, kvListUpdate: kvListUpdate, queueApproval: queueApproval, gateScan: gateScan, gateState: gateState, gateGet: gateGet, gateAllows: gateAllows, staffLiveDoc: staffLiveDoc, gateKeyOf: gateKeyOf, gateSet: gateSet, GATE_KEY: GATE_KEY, _gateReset: function(){ GATE_LAST = null; GATE_AT = 0; }, approvalAction: approvalAction, aqMerge: aqMerge, AQ_KEY: AQ_KEY, LINK_PH: LINK_PH, notifyDocs: notifyDocs, notifyAll: notifyAll, noticeItems: noticeItems, sendLink: sendLink, settingsGet: settingsGet, warrantyOf: warrantyOf, buildView: buildView, runReminders: runReminders, stageOf: stageOf, gdocInfo: gdocInfo, ccIdOf: ccIdOf,
  newToken: newToken, invoiceAndJob: invoiceAndJob, grayCoPhotos: grayCoPhotos, escalateDue: escalateDue, apprSweep: apprSweep, trustSweep: trustSweep, apprTodo: apprTodo, aqOutcome: aqOutcome, mktTodoSweep: mktTodoSweep, isMktTodo: isMktTodo, apprCloseCopies: apprCloseCopies, apprDecidedInfo: apprDecidedInfo, apprAlreadySay: apprAlreadySay, apprAfter: apprAfter, escalatedOrDue: escalatedOrDue, ESC_MS: ESC_MS, PORTAL_ESC_MS: PORTAL_ESC_MS, portalSide: portalSide, approvedReminder: approvedReminder, aqSend: aqSend, replyToFor: replyToFor, invoiceDoc: invoiceDoc, invoicePdf: invoicePdf, invNumber: invNumber, invCustStatus: invCustStatus,
  queueInvoiceMail: queueInvoiceMail, queueNewInvoices: queueNewInvoices, invMailWanted: invMailWanted, news: function(){ return newsLib(); }, STAGES: STAGES, NOT_ACTIVE: NOT_ACTIVE, _reset: function(){ kvCache = null; photoCache.clear(); hits.clear(); GATE_LAST = null; GATE_AT = 0; } };
Object.assign(exports._core, { custNeverDoc: custNeverDoc, docShown: docShown, staffLiveDoc: staffLiveDoc, insDocShown: insDocShown, sizeOnlyReview: sizeOnlyReview, reviewHides: reviewHides });   /* patch PORTALFIX */
/* patch AUTAI */
Object.assign(exports._core, { crmData: crmData, kvRead: kvRead, activeFor: activeFor, sendText: sendText, LINK_PH_: LINK_PH, pmOf: pmOf, findProject: findProject, textHtml: textHtml, kvListRead: kvListRead, autaiReceipt: autaiReceipt, autaiQueue: autaiQueue, AUTAI_POST: AUTAI_POST });
/* patch GCP: the GC portal and the customer-portal extras (gc-portal.js, _lib/gcp.js) */
Object.assign(exports._core, { cpreviewRow: cpreviewRow,   /* patch PORTALFIX2 */
  gcStaffAuth: gcStaffAuth, signRefs: signRefs, tokenRow: tokenRow, sessionRow: sessionRow, ccPhotos: ccPhotos, ccHidden: ccHidden, ccCustomerPhotos: ccCustomerPhotos, grayCoRecords: grayCoRecords, withJob: withJob, jobTag: jobTag, pushTo: pushTo, ipOf: ipOf, limited: limited, noteBad: noteBad, gcCors: gcCors, gcHeader: gcHeader, adminEmails: adminEmails, officeEmails: officeEmails, listOf: listOf, TOKEN_RE: TOKEN_RE, OFFICE_PHONE: OFFICE_PHONE, MIN_FAIL_MS: MIN_FAIL_MS, SIGN_SECS: SIGN_SECS });
/* patch INSP */
Object.assign(exports._core, { esc: esc, isOffice: isOffice, kvListUpdate: kvListUpdate, queueApproval: queueApproval, AQ_KEY: AQ_KEY, approvalAction: approvalAction });   /* patch SUBCONTACT */
exports._core.reviewLinkFor = function(data, p){ try { return JA.reviewLinkFor(p, jaAdmin(data), REVIEW_URL) || ''; } catch (e) { return ''; } };   /* patch CUSTTEXT3: the thank-you text's Google review link */
exports._core.photoRecAdd = photoRecAdd;   /* patch PMTEXT: a photo a PM texted in → GrayCo Photos (gc_photos), the same read-add-check as a portal photo */
Object.assign(exports._core, { sendMail: sendMail, reachSend: reachSend, sendLink: sendLink });   /* patch CUSTREACH (sendLink: tests) */
Object.assign(exports._core, { autoApproveDue: autoApproveDue, autoRemind: autoRemind, autoCfgState: autoCfgState });
Object.assign(exports._core, { ruleSendOne: function(id, ro){ return autoSendOne(id, AAP().cfgOf(null), Date.now(), ro); }, autoPaused: autoPaused, officeEmails: officeEmails });   /* patch APPRINBOX: the opt-in auto-approve rules send exactly like the 24 h rule */   /* patch AUTOAPPROVE */
Object.assign(exports._core, { COMMON_CARRIERS: COMMON_CARRIERS });
Object.assign(exports._core, { pdOf: pdOf, custRecOf: custRecOf });   /* patch PORTALDEF */
Object.assign(exports._core, { portalSteps: portalSteps, portalStyle: portalStyle, clientIsCompany: clientIsCompany, GC_STAGES: GC_STAGES, portalShowFor: portalShowFor, showApply: showApply, settingsGet: settingsGet, custStages: custStages, custStageName: custStageName });   /* patch PORTALSEE: portalShowFor / showApply */   /* patch GCPORTAL */   /* patch PORTALREQ: never a carrier in a portal request answer */
/* patch ESTPDF: every approval that carries an estimate (the proposal e-mail, the "please sign" e-mail, "Put in the customer
   portal") goes out only with its PDF in the CRM, and what went out is recorded (gc_kv gc_est_sent) — _lib/estpdf.js.
   aqSend is the one place approvals are sent (at approve time, or at 7 AM for a quiet-hours approval), so the sentAt is
   the real time. */
const aqSendRaw = aqSend;
aqSend = async function(item, now){ return require('./_lib/estpdf.js').aroundSend(exports._core, item, now, aqSendRaw); };   /* patch ESTPDF */
Object.assign(exports._core, { massSettle: massSettle, receiptSweep: receiptSweep, approvalNeeded: approvalNeeded, janReplay: janReplay, jobPaidOffAt: jobPaidOffAt, glCustomerKind: glCustomerKind, aqSend: function(item, now){ return aqSend(item, now); }, aqSendHold: function(item, now){ return aqSendHold(item, now); }, pauseHoldOn: pauseHoldOn, PAUSE_HELD_SAY: PAUSE_HELD_SAY, buildView: function(data, p, opts){ return buildView(data, p, opts); }, estViewed: estViewed });   /* patch ESTPDF (tests: the portal's copy) */
Object.assign(exports._core, { storeImage: storeImage, centralDay: centralDay, kvListUpdate: kvListUpdate, signRefs: signRefs });   /* patch ROOMDESIGN */
Object.assign(exports._core, { releaseScheduled: releaseScheduled, sendScheduled: sendScheduled, cqHoldsKind: cqHoldsKind, kvListRead: kvListRead });   /* patch CUSTQUIET */
Object.assign(exports._core, { claimHelpAction: claimHelpAction, chWords: chWords, chAttach: chAttach });   /* patch CLAIMHELP */
Object.assign(exports._core, { insJobOf: insJobOf /* patch HOMEPAPERS */, commercialKind: commercialKind, payAppFormat: payAppFormat, payAppsView: payAppsView, PAYFMT: PAYFMT });   /* patch PORTALKIND2 */
Object.assign(exports._core, { insWhoPaid: insWhoPaid, isInsJob: isInsJob, insDocShown: insDocShown, insInternal: insInternal, insGroupOf: insGroupOf, insuranceView: insuranceView, INS_STEPS: INS_STEPS });
/* patch AUTO5: portal-sign.js (signatures in the portal, estimate follow-ups) */
Object.assign(exports._core, { createFor: createFor, linkFor: linkFor, withJob: withJob, replyToFor: replyToFor });
/* patch WEB: the website intake (website-intake.js) and the Business Brain (brain.js) read the CRM's records the same way */
Object.assign(exports._core, { isHistoryInvoice: isHistoryInvoice });   /* patch LCLEAN */
Object.assign(exports._core, { invoiceMailHtml: invoiceMailHtml });   /* patch LEGAL3: the invoice e-mail body, so the legal-footer test can render a real one */
Object.assign(exports._core, { kvRead: kvRead, crmData: crmData, kvListRead: kvListRead, isCustomerInvoice: isCustomerInvoice, invBalance: invBalance, invPaid: invPaid, invAmount: invAmount, invNumber: invNumber, pmOf: pmOf });
/* patch AUTO7: portal-extra.js (the customer's "Report an issue", materials arriving) and field-auto.js read the same way */
Object.assign(exports._core, { tokenRow: tokenRow, sessionRow: sessionRow, withJob: withJob, replyToFor: replyToFor, adminReplyTo: adminReplyTo, scrub: scrub, insWords: insWords, portalInsWords: portalInsWords, ownCarriers: ownCarriers, portalInsDetails: portalInsDetails, insClaim: insClaim,
  ipOf: ipOf, limited: limited, noteBad: noteBad, sbUrl: sbUrl, svcKey: svcKey, keyHeaders: keyHeaders, H: H, TOKEN_RE: TOKEN_RE, OFFICE_PHONE: OFFICE_PHONE, NOT_ACTIVE: NOT_ACTIVE,
  pushTo: pushTo, adminEmails: adminEmails, officeEmails: officeEmails, REVIEW_URL: REVIEW_URL });
exports._estin = { estinEstHidden: estinEstHidden, estinDocHidden: estinDocHidden, proposalShown: proposalShown, docShown: docShown, insDocShown: insDocShown };   /* patch ESTIN: tests */
exports._sched = { portalSteps: portalSteps, custSteps: custSteps, custTimeline: custTimeline, custStepsAll: custStepsAll, rowTitle: rowTitle, rowShown: rowShown };   /* patch SCHEDSYNC: + custTimeline */   /* patch PORTALSCHED: + custSteps */   /* patch VOICESCHED: tests */
exports._warrantyTest = { warrantyOf: warrantyOf, invoiceMailHtml: invoiceMailHtml };   /* patch WARRANTY / THEIRPO (tests) */
exports._atGate = { kvRead: kvRead };   /* patch AUTOTAKEOFF: tests (the internal-only gate) */
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('portal', exports.handler, { preset: 'portal' });
