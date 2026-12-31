// netlify/functions/portal-access.js
// GrayCo — THE PORTAL DOOR (portal.grayco-cs.com) and the sub portal's server.   build 33.151
//
// portal.grayco-cs.com is ONE address for customers and subs ("GrayCo Portal"). The page (portal.html)
// sends a link code (x-portal-token) or a signed-in session (x-portal-session) here, and this function
// says which portal it opens. Customers keep using netlify/functions/portal.js for their job page.
//
// PUBLIC (rate limited per address; a wrong / unknown code always gets the same answer):
//   open            {}                     link code → { kind:'customer' } | { kind:'partner', session } | { need:'device' }
//   device-start / device-verify {code}    first open of a sub link on a new phone: a 6-digit code
//   signin-start    {who}                  e-mail or mobile → a 6-digit code (only to an address on file;
//                                          the same answer whether or not it is on file)
//   signin-verify   {who, code}            → { kind, session } (a year on that device, sliding from each use — STAYSIGNEDIN)
//   keep-set / keep-restore / keep-forget  patch STAYSIGNEDIN: the device's sealed HttpOnly backup of its session (_lib/staykeep.js)
//   signout         {}                     ends this device's session
// CUSTOMER (link code or customer session):  c-jobs, c-msgs {projectId}, c-send {projectId, text}
// SUB (sub session):                          p-home, p-job, p-scope, p-upload, p-invoice, p-photos-add,
//                                             p-progress, p-punch, p-paper, p-msgs, p-send, p-lang,
//                                             p-photos, p-bids, p-checkin {op:'here'|'done'} (optional), p-photo-state
//                                             p-bidjobs, p-bid-save {jobId, amount, notes} (patch SUBBIDS: 📋 Jobs to bid —
//                                             the bid site's open jobs + their own bid, through subportal.js's rules)
//                                             (patch SUBPHOTOS: p-invoice needs enough photos from the sub on the job — _lib/subwork.js)
//                                             p-invoice-make {projectId, lines, total, invNum, invDate, note, op:'check'|'send', okOver},
//                                             p-invoice-pdf {id} (patch SUBINVMAKE: ✍️ Make an invoice — _lib/subinvmake.js)
// STAFF (signed in to the CRM + on gc_staff): s-sync, s-thread, s-send, s-scopes, s-scope-save,
//                                             s-scope-approve, s-scope-void, s-link, s-link-send, s-ack,
//                                             s-bids-approve, s-settings
//
// What a sub sends never writes the CRM's lists from here: it is stored in gc_sub_event and the CRM
// (index.html patch SUB) files it into its own lists with its own save (merge by id, updatedAt), so a
// CRM edit made at the same moment is never lost. The CRM's records are only READ here (gc_kv).
//
// Data: docs/subportal-setup.sql (gc_sub_link, gc_sub_device, gc_portal_code, gc_portal_session,
// gc_sub_scope, gc_portal_msg, gc_sub_event; sp_rows for the bid site account) + docs/portal-setup.sql
// (gc_portal). Files: the CRM's private bucket crm-files (content-addressed, the CRM opens them as is).
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY (already set). Optional: PORTAL_BASE_URL
// (https://portal.grayco-cs.com), BIDS_URL (https://bids.grayco-cs.com), OWNER_EMAILS (who approves
// bid-site requests), PORTAL_TEXT_PROVIDER (texting — not connected yet), PORTAL_MAIL_OFF=1.

/* ── GrayCo staff check (same as portal.js; kept inline: each function is bundled alone) ── */
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const PORTAL_DEFAULT = 'https://portal.grayco-cs.com';
const BIDS_DEFAULT = 'https://bids.grayco-cs.com';
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
function origins(){
  return (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').concat([portalBase(), bidsBase()])
    .map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
}
function gcCors(event){
  const allowed = origins();
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return {
    'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0],
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-portal-token, x-portal-session, x-portal-device',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer'
  };
}
async function gcStaffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const anon = process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON;
  let user = null;
  try {
    const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + m[1] } });
    if (r.ok) user = await r.json();
  } catch (e) { return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' }; }
  const email = low(user && user.email);
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  let role = null, listed = false, name = '';
  if (svcKey()) {
    try {
      const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email), { headers: H() });
      if (r.ok) { listed = true; const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
        if (row && row.active !== false) { role = low(row.role || 'staff'); name = s(row.name); } }
    } catch (e) {}
  }
  if (!listed && svcKey()) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD */
  if (!listed) { const env = s(process.env.STAFF_EMAILS).split(',').map(low).filter(Boolean); if (env.indexOf(email) > -1) role = 'staff'; }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name };
}

const crypto = require('crypto');
const OFFICE_PHONE = '901-585-0944';
const OFFICE_EMAIL = 'office@grayco-cs.com';
const NOT_ACTIVE = 'This link is not active — call GrayCo ' + OFFICE_PHONE;
/* patch SUBSESS (owner 11/12: "keep subs signed in on portal"): a sub's signed-in device (kind 'partner') lasts SUB_DAYS and slides
   from each use (touchSession), so a sub who opens the portal now and then is never signed out by a date — only by Sign out, by
   the office turning their link off (subLinkRevoke: every device ends) or by not opening it for a whole SUB_DAYS. */
const SUB_DAYS = 365;
/* patch STAYSIGNEDIN (owner 12/15: "Make sure everyone that signs in once stays signed in"): a customer's device session lasts
   CUST_DAYS and slides from each use like a sub's (it was 30 days from the sign-in in a browser tab — the installed app already
   had a year). Sessions made before this were 30-day rows: the next use moves them to a year from then (touchSession). */
const CUST_DAYS = 365;
const SESSION_DAYS = 30, CODE_MIN = 10, CODE_TRIES = 5, MIN_FAIL_MS = 250, SIGN_SECS = 3600;
const MAX_UPLOAD = 4.5 * 1024 * 1024;
const KV_KEYS = ['gc_senior_pm', 'projects', 'subs', 'vendors', 'users', 'invs', 'invoices', 'punch', 'schedule', 'projectDocs', 'customers',
                 'gc_tombstones', 'gc_deleted_projects', 'gc_deleted_subs', 'gc_deleted_vendors', 'gc_deleted_invs', 'gc_sub_portal_settings',
                 'gc_sub_signin_off', 'payrollSettings', 'gc_checkrun_settings'];   /* + the payroll calendar (the sub pay rule); never in an answer */   /* patch SUBACCT: accounts an owner turned off (sub-accounts.js) */

/* ── small helpers ─────────────────────────────────────────────────────────── */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n) : t; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function ymd(v){
  if (!v) return '';
  if (typeof v === 'number') { const d = new Date(v > 1e12 ? v : v * 1000); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  const t = s(v); if (/T\d\d:\d\d.*(?:Z|[+-]\d\d:?\d\d)$/i.test(t) && !/T00:00:00(?:\.0+)?(?:Z|\+00:?00)$/i.test(t)) return require('./_lib/memday.js').day(0, t);   /* a moment, not a date: its day in Memphis (after 6 PM the server's own day is already tomorrow) */
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const d = new Date(t); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}
function norm(v){ return low(v).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim(); }
function digits(v){ return s(v).replace(/\D/g, ''); }
function phone10(v){ if (/(?:ext(?:ension)?\.?|x|#)\s*\d{1,8}\s*$/i.test(s(v))) return ''; const d = digits(v); return d.length >= 10 ? d.slice(-10) : ''; }   /* patch LSAEXT: "(888) 555-0166 ext. 013" (Google's own number) cannot be texted or signed in with; its last 10 digits are somebody else's phone */
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s(e)) && s(e).length <= 200; }
function okId(v){ return /^[A-Za-z0-9_.:-]{1,80}$/.test(s(v)); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function sha(v){ return crypto.createHash('sha256').update(String(v)).digest('hex'); }
function hmac(v){ return crypto.createHmac('sha256', svcKey() || 'gc').update(String(v)).digest('hex'); }
function newToken(){ return crypto.randomBytes(32).toString('base64url'); }
function newId(p){ return p + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function isJwt(k){ return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(k || '')); }
function keyHeaders(k){ return isJwt(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }; }
function H(extra){ return Object.assign(keyHeaders(svcKey()), { 'Content-Type': 'application/json' }, extra || {}); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function portalBase(){ const v = s(process.env.PORTAL_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : PORTAL_DEFAULT; }
function bidsBase(){ const v = s(process.env.BIDS_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : BIDS_DEFAULT; }
function linkFor(token){ return portalBase() + '/#t=' + token; }
function mailOff(){ return process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true'; }
function Fail(status, message, extra){ const e = new Error(message); e.status = status; e.extra = extra; return e; }
function lang(v){ return low(v) === 'es' ? 'es' : 'en'; }

/* ── the database (service key) ────────────────────────────────────────────── */
async function dbGet(table, qs){
  let r;
  try { r = await fetch(sbUrl() + '/rest/v1/' + table + '?' + qs, { headers: H() }); } catch (e) { throw Fail(503, 'The portal cannot reach the database just now. Try again in a minute.'); }
  if (r.status === 404 || r.status === 400) throw Fail(503, 'The portal is not set up yet (run docs/subportal-setup.sql).', { setup: true });
  if (!r.ok) throw Fail(502, 'The database answered ' + r.status + '.');
  const j = await r.json().catch(function(){ return []; });
  return Array.isArray(j) ? j : [];
}
async function dbPost(table, rows, prefer){
  const r = await fetch(sbUrl() + '/rest/v1/' + table, { method: 'POST', headers: H({ Prefer: prefer || 'return=minimal' }), body: JSON.stringify(rows) });
  if (!r.ok) { const e = Fail(r.status === 409 ? 409 : 502, 'The database refused the save (' + r.status + ').'); e.code = r.status; throw e; }
  return /representation/.test(prefer || '') ? r.json().catch(function(){ return []; }) : null;
}
async function dbPatch(table, qs, body, rep){
  const r = await fetch(sbUrl() + '/rest/v1/' + table + '?' + qs, { method: 'PATCH', headers: H({ Prefer: rep ? 'return=representation' : 'return=minimal' }), body: JSON.stringify(body) });
  if (!r.ok) throw Fail(502, 'The database refused the change (' + r.status + ').');
  return rep ? r.json().catch(function(){ return []; }) : null;
}
function eq(v){ return 'eq.' + encodeURIComponent(s(v)); }
function inq(vals){ return 'in.(' + vals.map(function(v){ return '"' + String(v).replace(/["\\]/g, '') + '"'; }).join(',') + ')'; }

/* ── the CRM's records (gc_kv), read only. Pieces (__manifest/__chunkN) as the CRM reads them. ── */
let kvCache = null;
async function kvRead(keys){
  const want = []; keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')', { headers: H() });
  if (!r.ok) throw Fail(502, 'The CRM records could not be read (' + r.status + ').');
  const rows = await r.json(); const byKey = {};
  (Array.isArray(rows) ? rows : []).forEach(function(x){ if (x && x.key) byKey[x.key] = x; });
  const out = {}; let partial = false;
  for (const k of keys) {
    let val = byKey[k] ? byKey[k].value : null;
    const man = byKey[k + '__manifest'];
    let mv = man && man.value; if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!byKey[k] || s(man.updated_at) >= s(byKey[k].updated_at))) {
      try {
        const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
        const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
        if (rr.ok) { const parts = await rr.json(); const by = {}; (Array.isArray(parts) ? parts : []).forEach(function(x){ by[x.key] = x.value; });
          let all = []; for (let i = 0; i < mv.count; i++) { if (by[k + '__chunk' + i] === undefined) partial = true; all = all.concat(arr(by[k + '__chunk' + i])); } if (all.length) val = all; }
        else partial = true;
      } catch (e) { partial = true; }
    }
    out[k] = (typeof val === 'string') ? (function(){ try { return JSON.parse(val); } catch (e) { return val; } })() : val;
    if (k === 'schedule') out[k] = require('./_lib/schedvis.js').visible(out[k]);   /* patch SCHEDPICK: template suggestions are not the schedule (no sub sees them) */
  }
  if (partial) Object.defineProperty(out, '_partial', { value: true });   /* patch SUBSESS: a piece could not be read (subSure) */
  return out;
}
async function crmData(force){
  if (!force && kvCache && Date.now() - kvCache.at < 15e3) return kvCache.data;
  const data = await kvRead(KV_KEYS);
  kvCache = { at: Date.now(), data: data };
  return data;
}
function deletedTest(data){
  const tomb = (data.gc_tombstones && typeof data.gc_tombstones === 'object' && !Array.isArray(data.gc_tombstones)) ? data.gc_tombstones : {};
  const lists = {};
  ['subs', 'vendors', 'projects', 'invs'].forEach(function(k){ lists[k] = new Set((Array.isArray(data['gc_deleted_' + k]) ? data['gc_deleted_' + k] : []).map(String)); });
  return function(list, id){ id = s(id); return !!id && (!!tomb[list + ':' + id] || (lists[list] && lists[list].has(id))); };
}
/* the CRM keeps subs and vendors in one list: a sub is isSub:true, or a row in "subs" with no isSub. The same record
   can be in both keys; the "vendors" copy is the current one. */
function crmSubs(data){
  const gone = deletedTest(data), seen = {}, out = [];
  function add(r, fromSubs){
    if (!r || typeof r !== 'object') return;
    if (!(r.isSub === true || (fromSubs && r.isSub === undefined))) return;
    const id = s(r.id); if (!id || gone('subs', id) || gone('vendors', id) || seen[id]) return;
    seen[id] = 1; out.push(r);
  }
  /* "vendors" is the CRM's live combined list (its changes land there); "subs" is only ever added to */
  arr(data.vendors).forEach(function(r){ add(r, false); });
  arr(data.subs).forEach(function(r){ add(r, true); });
  return out;
}
function subById(data, id){ const L = crmSubs(data); const r = L.find(function(r){ return s(r.id) === s(id); })
  || (s(id) ? L.find(function(r){ return arr(r.subMerges).some(function(m){ return m && s(m.id) === s(id); }); }) : null) || null; if (r) subAliasIds(data, r); return r; }   /* patch SUBJOBS: + its alias ids · patch SUBMERGE: an id merged into another record → that record */
/* BIDONLY (owner 11/11: "only can see in it after we approve … whoever signs in can see plans tomorrow"): a sub approved on the bid site
   who is not in the CRM's Subs list yet gets the portal at once, as a "bid-only" sub whose id is the one the CRM gives them when it adds
   them (index.html patch BIDSUBS: 'SBP' + the e-mail's letters) — so the day the CRM adds them, the same session / link just continues. */
function bidSubId(email){ return 'SBP' + low(email).replace(/[^a-z0-9]+/g, '').slice(0, 24); }
function bidOnlySub(prof){
  if (!prof || prof.role !== 'sub' || prof.approved !== true || prof.bidsRevoked === true || !okEmail(low(prof.email))) return null;
  return { id: bidSubId(prof.email), name: s(prof.company) || s(prof.name) || low(prof.email), company: s(prof.company), contact: s(prof.name), email: low(prof.email),
    phone: s(prof.phone), trade: arr(prof.trades).join(', '), lang: s(prof.lang), isSub: true, bidOnly: true };
}
/* patch SUBSYNC (owner 11/12: "subs … we already have in the CRM — make sure we don't duplicate … make it merge"): the CRM sub a bid-site /
   sub-portal account belongs to. The CRM merges a bid-site account into an existing sub by the shared matcher (/sub-match.js: e-mail,
   phone, company name) so the Subs list never doubles — but the PORTAL (their jobs, invoices, pay) opens only on a link GrayCo made or
   confirmed: crmSubId (Approved Subs → CRM record), the same e-mail as the CRM record (as before), or a merge an owner confirmed
   ("🔗 Same sub?" → Merge: the record's bidPortalLinkVerified) — sign-up details are typed by the sub and not verified, so a matching
   phone or company name alone never opens anyone's pay (the same rule as the bid site's myWork). */
function crmSubOf(data, prof){
  if (!prof || prof.role !== 'sub') return null;
  const list = crmSubs(data), e = low(prof.email), alias = okEmail(e) ? bidSubId(e) : '';
  return (s(prof.crmSubId) && subById(data, prof.crmSubId))
    || list.find(function(r){ return r.bidPortalLinkVerified === true && ((s(prof.id) && s(r.bidPortalUserId) === s(prof.id)) || (alias && arr(r.portalAliases).indexOf(alias) > -1)); })
    || (okEmail(e) ? list.find(function(r){ return low(r.email) === e && r.portalHold !== true; }) : null)   /* patch PORTALSUBS: a record made from a sign-up GrayCo has not approved yet opens nothing */
    /* patch SUBMERGE: the record a duplicate was merged into opens for whoever the duplicate opened for (its e-mail, or its confirmed sign-in) */
    || list.find(function(r){ return r.portalHold !== true && arr(r.subMerges).some(function(m){ return m && m.hold !== true && ((okEmail(e) && low(m.email) === e) || (m.verified === true && s(prof.id) && s(m.portalUserId) === s(prof.id))); }); }) || null;
}
/* subById, or (for an 'SBP…' id) the CRM sub that account was merged into, else the approved bid-site profile behind it */
async function subResolve(data, id){
  const sub = subById(data, id); if (sub || !/^SBP/.test(s(id))) return sub;
  try { const rows = await dbGet('sp_rows', 'select=data&collection=eq.users&limit=5000'); const prof = rows.map(function(r){ return r.data || {}; }).find(function(u){ return u.role === 'sub' && bidSubId(u.email) === s(id); }); return crmSubOf(data, prof) || bidOnlySub(prof); }
  catch (e) { throw (e && e.status) ? e : Fail(503, 'The portal cannot reach the database just now. Try again in a minute.'); }   /* patch SUBSESS: a hiccup is not "no such sub" (that signed subs out) */
}
/* patch SUBSESS: the sub behind a session / link, sure: not found in a cached or half-read copy of the CRM records → read them
   again; still not found while a piece of them could not be read → 503 (try again), never "not active" (that signs the sub out). */
/* patch SUBBLOCK: a ⛔ blocked sub (_lib/subblock.js — its e-mail, a contact's, or its company domain) opens nothing here: no link, code, password or device session */
async function subBlockCheck(sub){
  if (!sub) return;
  const em = [sub.email, sub.contactEmail, sub.repEmail].concat(Array.isArray(sub.contacts) ? sub.contacts.map(function(c){ return c && c.email; }) : []);
  let h = null; try { h = await require('./_lib/subblock.js').anyHit(em); } catch (e) { h = null; }
  if (h) throw Fail(403, require('./_lib/subblock.js').MSG);
}
/* patch SUBSEC (owner 12/10: "if I take someone out of the portal they are out for good"): a sub whose bid-site account staff removed
   (_lib/subgone.js — by the ids its portal ran under, or its e-mail), or a CRM sub record that is deleted / archived / marked removed,
   opens nothing here — no link, code, password or device session — checked on EVERY request, not only at sign-in */
function GONE(){ return require('./_lib/subgone.js'); }
function crmGone(sub){ return !!sub && (sub.deleted === true || (sub.archived === true && !s(sub.mergedInto)) || /^(removed|archived)$/i.test(s(sub.status)) || !!s(sub.removedAt)); }
async function goneHit(sub, extraIds){
  if (!sub) return null;
  if (crmGone(sub)) return { id: 'crm:' + s(sub.id) };
  const em = [sub.email, sub.contactEmail].concat(Array.isArray(sub.altEmails) ? sub.altEmails : []);
  try { return await GONE().hit({ ids: subIdsOf(sub).concat(extraIds || []), emails: em.map(low).filter(okEmail) }); } catch (e) { return null; }
}
async function subGoneCheck(sub, id){ if (await goneHit(sub, [id])) throw Fail(403, GONE().MSG); }
async function subSure(data, id){
  let sub = await subResolve(data, id);
  if (sub) { subAliasIds(data, sub); subOffCheck(data, id, sub); await subBlockCheck(sub); await subGoneCheck(sub, id); return { data: data, sub: sub }; }   /* patch SUBJOBS: + alias ids */
  const again = await crmData(true);
  sub = await subResolve(again, id);
  if (!sub && again._partial) throw Fail(503, 'The portal cannot read GrayCo\'s records just now. Try again in a minute.');
  if (sub) { subAliasIds(again, sub); subOffCheck(again, id, sub); await subBlockCheck(sub); await subGoneCheck(sub, id); }   /* patch SUBACCT; patch SUBJOBS: + alias ids · patch SUBSEC */
  return { data: again, sub: sub };
}
/* patch SUBACCT (owner 11/13): an account an owner turned off in Admin → 🔐 Sub portal accounts (sub-accounts.js: gc_kv gc_sub_signin_off,
   keyed by the ids its portal runs under) opens nothing — not a link, a code sign-in, a password or a device session */
const SUB_OFF_MSG = 'This account is turned off. Please call GrayCo ' + OFFICE_PHONE + '.';
function subOff(data, ids){ const v = data && data.gc_sub_signin_off, m = v && typeof v === 'object' && v.ids && typeof v.ids === 'object' ? v.ids : null; return !!m && ids.some(function(x){ return !!s(x) && !!m[s(x)]; }); }
function subOffCheck(data, id, sub){ if (subOff(data, [id, sub && sub.id])) throw Fail(403, SUB_OFF_MSG); }
/* patch SUBJOBS: one person can have two sub records (a CRM record and the 'SBP…' record of their bid-site sign-up, tied by
   portalAliases). A job row tied to either id is the same sub — subId first, then any alias id, and only a row with no id by exact name. */
const SUB_IDS = new WeakMap();
function aliasList(v){ return Array.isArray(v) ? v.map(s).filter(Boolean) : []; }
function subAliasIds(data, sub){
  if (!sub) return [];
  const list = crmSubs(data), set = new Set([s(sub.id)].concat(aliasList(sub.portalAliases)).filter(Boolean));
  for (let k = 0; k < 2; k++) list.forEach(function(r){ const a = [s(r.id)].concat(aliasList(r.portalAliases)).filter(Boolean); if (a.some(function(x){ return set.has(x); })) a.forEach(function(x){ set.add(x); }); });
  const out = Array.from(set); try { SUB_IDS.set(sub, out); } catch (e) {} return out;
}
function subIdsOf(sub){ return SUB_IDS.get(sub) || [s(sub.id)].concat(aliasList(sub.portalAliases)).filter(Boolean); }
function rowIsSub(row, sub){
  if (!row || !sub) return false;
  const rid = s(row.subId || row.vendorId);
  if (rid) return subIdsOf(sub).indexOf(rid) > -1;
  const n = norm(row.name || row.sub || row.vendor || row.company);
  if (!!n && (n === norm(sub.name) || n === norm(sub.company) || (Array.isArray(sub.aliasNames) ? sub.aliasNames : []).some(function(a){ return norm(a) === n; }))) return true;   /* patch SUBMERGE: + a merged duplicate's name */
  const re = low(row.email);   /* patch SUBJOB: a row with no id, typed with the sub's own e-mail (the CRM record's), is theirs */
  return okEmail(re) && (re === low(sub.email) || re === low(sub.contactEmail));
}
function liveProjects(data){
  const gone = deletedTest(data);
  const del = new Set((Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).map(String));
  return arr(data.projects).filter(function(p){ return s(p.id) && !gone('projects', p.id) && !del.has(s(p.id)) && !/lost|dead|cancel/.test(low(p.status)) && !(p.portalOff && s(p.portalOff.at)) /* patch DELCASCADE: 📦 archived → off the sub portal */; });
}
function pmOf(data, p){
  let n = s(p.pm || p.projectManager);
  let u = arr(data.users).find(function(x){ return n && low(x.name) === low(n); }) || {};
  /* patch PMG: a PM who has left is not shown — the Senior PM instead (Admin → Employees), else the office */
  if (u.name && !require('./_lib/people.js').isActive(u)) { const h = require('./_lib/people.js').seniorPm(data.users, data.gc_senior_pm); u = h || {}; n = h ? s(h.name) : ''; }
  return { name: n || 'GrayCo office', phone: s(u.phone || u.cell || u.mobile) || OFFICE_PHONE, email: low(u.email) || OFFICE_EMAIL };
}
/* patch SUBPLANS (owner 12/10: "I just had a sub call me about plans. I don't want that to happen as the admin even if I'm PM. He should call
   the estimator, or he can request plans if there are no plans."): a sub's view never names a person whose ROLE is Owner / Admin / Executive
   as their PM / contact — even when that person IS the job's PM — the office's main line instead; plans / scope questions → the estimator
   (subportal.js subPlanContact: the job's, else the bid's / lead's; else the office). The rule cannot be checked → the office line. */
const SUB_OFFICE = { name: 'GrayCo office', phone: OFFICE_PHONE, email: OFFICE_EMAIL, office: true };
async function subPmGate(){
  let isB = null; try { isB = await HUB().subBoss({}); } catch (e) { isB = null; }
  return function(pm){
    if (!pm || typeof pm !== 'object' || (!s(pm.name) && !s(pm.email))) return pm;
    if (low(pm.email) === low(OFFICE_EMAIL) && (!s(pm.name) || pm.name === 'GrayCo office')) return pm;
    return !isB || isB({ email: low(pm.email), name: s(pm.name) }) ? Object.assign({}, SUB_OFFICE) : pm;
  };
}
async function subPlanFor(p){
  let c = null; try { c = await HUB().subPlanContact({ id: 'crm:' + s(p.id), crmProjectId: s(p.id), crmLeadId: s(p.leadId || p.fromLeadId), contacts: {} }, {}); } catch (e) { c = null; }
  return c ? { role: c.role === 'office' ? 'office' : 'estimator', name: clip(c.name, 120), phone: clip(c.phone, 40), email: okEmail(low(c.email)) ? low(c.email) : '' } : { role: 'office', name: SUB_OFFICE.name, phone: OFFICE_PHONE, email: OFFICE_EMAIL };
}
function settingsOf(data){ const v = data.gc_sub_portal_settings; return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }

/* ── files: the CRM's private bucket (content-addressed: sb:crm-files/<sha256>.<ext>) ── */
const FILE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' };
function sniff(buf){
  if (buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.length > 5 && buf.slice(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf.length > 12 && buf.slice(4, 8).toString('latin1') === 'ftyp' && /heic|heix|mif1/.test(buf.slice(8, 12).toString('latin1'))) return 'image/heic';
  return '';
}
async function storeFile(b64, name){
  const raw = String(b64 || '').replace(/^data:[^,]*,/, '');
  if (!raw || raw.length > Math.ceil(MAX_UPLOAD * 4 / 3) + 8) throw Fail(413, 'That file is too big (4 MB at most). Take a smaller photo or send the PDF by e-mail.');
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length || buf.length > MAX_UPLOAD) throw Fail(413, 'That file is too big (4 MB at most).');
  const type = sniff(buf);
  if (!type) throw Fail(415, 'Send a photo (JPG / PNG) or a PDF.');
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const path = hash + '.' + FILE_TYPES[type];
  const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(keyHeaders(svcKey()), { 'Content-Type': type, 'x-upsert': 'false' }), body: buf });
  if (!r.ok) {
    const t = await r.text().catch(function(){ return ''; });
    if (!(r.status === 409 || /exists|duplicate/i.test(t))) throw Fail(502, 'The file could not be stored (' + r.status + '). Try again.');
  }
  return { ref: 'sb:crm-files/' + path, name: clip(name || ('file.' + FILE_TYPES[type]), 120), type: type, size: buf.length, hash: hash };
}
function refPath(ref){ const m = /^sb:crm-files\/((?:tickets\/)?[0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref));   /* tickets/: the photos of a customer's reported issue (portal-extra.js) */ return m ? m[1] : ''; }
async function signRefs(refs){
  const paths = Array.from(new Set(refs.map(refPath).filter(Boolean))).slice(0, 200);
  const out = {};
  if (!paths.length) return out;
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: paths }) });
    if (!r.ok) return out;
    (await r.json() || []).forEach(function(x){
      const u = s(x && (x.signedURL || x.signedUrl));
      if (x && x.path && u && !x.error) out['sb:crm-files/' + x.path] = /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u;
    });
  } catch (e) {}
  return out;
}
function fileOut(f, signed){ const ref = s(f && f.ref); const url = signed[ref] || ''; return url ? { name: clip(f.name || 'File', 120), type: s(f.type), url: url } : null; }

/* ── patch SIGNUPPAPERS: the papers a sub uploaded on the bid site / at sign-up (sp_rows subdocs, bucket subportal-files) ── */
const SP_BUCKET = 'subportal-files';
async function spSign(paths){
  const out = {}; paths = Array.from(new Set(paths.filter(function(p){ return /^(u|staff)\/[^\s]{3,300}$/.test(s(p)); }))).slice(0, 200);
  if (!paths.length) return out;
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + SP_BUCKET, { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: paths }) });
    if (!r.ok) return out;
    (await r.json() || []).forEach(function(x){ const u = s(x && (x.signedURL || x.signedUrl)); if (x && x.path && u && !x.error) out[x.path] = /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; });
  } catch (e) {}
  return out;
}
function spPapersOf(items, signed, claimed){
  claimed = claimed || {};
  const today = require('./_lib/memday.js').day(), newest = function(type){ return arr(items).filter(function(d){ return d && d.type === type && !d.rejected; })   /* patch SUBDOCDENY: a denied paper is not on file */.sort(function(a, b){ return s(b.uploadedAt).localeCompare(s(a.uploadedAt)); }); };
  const cur = function(d){ return !!d && (d.wcExempt === true || !s(d.expirationDate) || s(d.expirationDate).slice(0, 10) >= today); };
  const one = function(d){ return d ? { ok: cur(d), exp: s(d.expirationDate).slice(0, 10), exempt: d.wcExempt === true, name: clip(d.fileName || d.label, 160), url: s(signed[s(d.fileRef)]) } : null; };
  const w9 = newest('w9')[0], gl = newest('insurance_general')[0], wc = newest('insurance_workers_comp')[0];
  const lic = newest('license').map(function(d){ return Object.assign(one(d), { state: s(d.licState), type: clip(d.licType, 80), number: clip(d.licNumber, 60), label: clip(d.label, 120) }); });
  /* on file (a real paper), or only "says they have it" (ticked at sign-up — not on file, never counts for ⚡ / bids) */
  const says = function(x, k, ex){ return x || (claimed[k] || (ex && claimed.wcExempt) ? { says: true, exempt: !!(ex && claimed.wcExempt) } : null); };
  return { w9: says(one(w9), 'w9'), gl: says(one(gl), 'gl'), wc: says(one(wc), 'wc', true), licenses: lic, ready: !!(w9 && cur(gl) && cur(wc)) };
}
async function withPapers(list){
  if (!list.length) return list;
  const rows = await dbGet('sp_rows', 'select=id,data&collection=eq.subdocs&id=in.(' + list.map(function(x){ return '"' + s(x.id).replace(/"/g, '') + '"'; }).join(',') + ')');
  const by = {}; rows.forEach(function(r){ by[s(r.id)] = arr(r.data && r.data.items); });
  const paths = []; Object.keys(by).forEach(function(k){ by[k].forEach(function(d){ if (d && d.fileRef) paths.push(s(d.fileRef)); }); });
  const signed = await spSign(paths);
  return list.map(function(x){ return Object.assign({}, x, { papers: spPapersOf(by[x.id] || [], signed, x.claimed),
    docs: require('./_lib/signupdeny.js').docsOf(by[x.id] || [], signed, require('./_lib/coiread.js')) }); });   /* patch DENYREASON: every paper they uploaded + what the COI reader found (staff only — s-sync) */
}
/* on approval: each paper is copied into the CRM's own files (crm-files) — the CRM's Subs record gets them (patch BIDSUBS files them) */
async function papersToCrm(userId, onlyIds){
  const rows = await dbGet('sp_rows', 'select=id,data&collection=eq.subdocs&id=eq.' + encodeURIComponent(userId));
  const items = arr(rows[0] && rows[0].data && rows[0].data.items), out = [];
  const KIND = { w9: 'w9', insurance_general: 'coi', insurance_workers_comp: 'wc', license: 'license' };
  for (const d of items.slice(0, 20)) {
    if (!d || !KIND[d.type] || !/^(u|staff)\//.test(s(d.fileRef))) continue;
    if (onlyIds && onlyIds.indexOf(s(d.id)) < 0) continue;   /* patch PAPERS1: only the papers just added on the bid site */
    try {
      const g = await fetch(sbUrl() + '/storage/v1/object/' + SP_BUCKET + '/' + s(d.fileRef).split('/').map(encodeURIComponent).join('/'), { headers: keyHeaders(svcKey()) });
      if (!g.ok) continue;
      const buf = Buffer.from(await g.arrayBuffer()); if (!buf.length || buf.length > 50 * 1024 * 1024) continue;
      const hash = crypto.createHash('sha256').update(buf).digest('hex'), ext = (/\.([a-z0-9]{2,5})$/i.exec(s(d.fileName || d.fileRef)) || [0, 'pdf'])[1].toLowerCase(), path = hash + '.' + ext;
      const p = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(keyHeaders(svcKey()), { 'Content-Type': s(d.fileType) || 'application/octet-stream', 'x-upsert': 'false' }), body: buf });
      if (!p.ok && p.status !== 409) continue;
      out.push({ id: 'SBPAP_' + s(d.id), kind: KIND[d.type], ref: 'sb:crm-files/' + path, name: clip(d.fileName || d.label, 160), type: s(d.fileType), exp: s(d.expirationDate).slice(0, 10), exempt: d.wcExempt === true,
        licState: s(d.licState), licType: clip(d.licType, 80), licNumber: clip(d.licNumber, 60), at: new Date().toISOString(),
        read: require('./_lib/coiread.js').forCrm(d) || undefined, expUnknown: d.expUnknown === true || undefined });   /* patch COIREAD: what was read on the paper ("read automatically" / "typed by sub") */
    } catch (e) {}
  }
  return out;
}
/* patch PAPERS1 (owner 11/20: "papers from portal for insurance etc go directly into crm too"): a paper a sub adds in the bid site's My Documents
   lands on their CRM sub record the same way as one sent from portal.grayco-cs.com → Papers: copied into the CRM's files and sent as a 'paper'
   event (W-9 / COI / workers' comp / license with its expiry) — the CRM files it on the sub and it waits in ✅ Approvals → COI / W-9 to confirm. */
async function bidPapersToCrm(profile, ids){
  ids = (Array.isArray(ids) ? ids : []).map(s).filter(Boolean);
  if (!profile || profile.role !== 'sub' || !ids.length) return { sent: 0 };
  const data = await crmData(true), sub = crmSubOf(data, profile);
  if (!sub) return { sent: 0, why: 'no CRM sub' };
  const files = await papersToCrm(s(profile.id), ids);
  let n = 0;
  for (const f of files) {
    await addEvent('paper', sub, null, { paper: f.kind, exp: f.exp, exempt: f.exempt || undefined, files: [{ ref: f.ref, name: f.name, type: f.type }], from: 'bids', read: f.read || undefined,   /* patch COIREAD */
      lic: f.kind === 'license' ? { state: f.licState, type: f.licType, number: f.licNumber } : undefined });
    n++;
  }
  return { sent: n, subId: s(sub.id) };
}
exports._papers = { bidPapersToCrm: function(){ return bidPapersToCrm.apply(null, arguments); }, papersOf: spPapersOf, withPapers, papersToCrm, spSign, subPapersOf: function(){ return papersOf.apply(null, arguments); }, rejectedPaper: function(){ return rejectedPaper.apply(null, arguments); }, paperNeeds: function(){ return paperNeeds.apply(null, arguments); } };   /* patch AUTOIDEAS B */   /* patch SUBDOCDENY: + the sub portal's Papers (tests) */

/* ── rate limits (per warm instance) ───────────────────────────────────────── */
const hits = new Map();
const LIMITS = { addr: { req: 20, bad: 5 }, addrcode: { req: 6, bad: 10 }, pub: { req: 120, bad: 10 }, signin: { req: 12, bad: 10 }, verify: { req: 25, bad: 10 }, app: { req: 600, bad: 20 }, bid: { req: 40, bad: 20 }, sched: { req: 60, bad: 20 }, selfjob: { req: 20, bad: 10 }, pw: { req: 300, bad: 300 }, invmk: { req: 20, bad: 20 }, signup: { req: 6, bad: 10 }, suconf: { req: 20, bad: 10 } };   /* signup / suconf: the public sign-up and its confirm (patch PORTALSIGNUP) */   /* invmk: p-invoice-make send (patch SUBINVMAKE) */   /* pw: password sign-in, no lock-out for people (patch PWNOLOCK) */   /* sched: p-sched save / cancel (patch SUBSCHED) */   /* bid: p-bid-save (patch SUBBIDS) */
function ipOf(event){ return s(gcHeader(event, 'x-nf-client-connection-ip') || gcHeader(event, 'x-forwarded-for').split(',')[0] || gcHeader(event, 'client-ip') || 'unknown'); }
function limited(ip, kind){
  const L = LIMITS[kind] || LIMITS.pub, key = kind + '|' + ip, now = Date.now();
  let h = hits.get(key);
  if (!h || now - h.start > 10 * 60e3) { h = { start: now, req: 0, bad: 0 }; hits.set(key, h); }
  h.req++;
  if (hits.size > 8000) hits.delete(hits.keys().next().value);
  return h.req > L.req || h.bad >= L.bad;
}
function noteBad(ip, kind){ const h = hits.get((kind || 'pub') + '|' + ip); if (h) h.bad++; }

/* ── e-mail (EN / ES) ───────────────────────────────────────────────────────── */
const MAIL = {
  en: {
    codeSubj: 'Your GrayCo Portal code', codeHead: 'Your sign-in code', codeBody: 'Enter this code on the GrayCo Portal. It works for 10 minutes. If you did not ask for it, ignore this e-mail.',
    appTip: "Tip: add it to your phone's home screen and it works like an app — iPhone: Share → Add to Home Screen; Android: ⋮ → Install app.",   /* patch A2HS */
    linkSubj: 'Your GrayCo Portal', linkHead: 'Your own GrayCo page', linkBody: 'This is your private GrayCo Portal: your jobs with GrayCo, scopes, messages with your Project Manager, photos, invoices and payments, and your paperwork. No password needed — keep this e-mail. Send all invoices and pay requests to invoices@grayco-cs.com (include the job name/PO).',
    linkBtn: 'Open my GrayCo Portal', scopeSubj: 'Sub agreement to sign — ', scopeBody: 'GrayCo sent you a sub agreement: the scope of work and what you will be paid on this job. Open your portal to review it and sign it, or ask a question. Send all invoices and pay requests to invoices@grayco-cs.com (include the job name/PO).', scopeBtn: 'Review and sign',
    coSignSubj: 'Change order to sign — ', coSignBody: 'GrayCo sent you a change order to your scope on this job. Open your portal to review it and sign it, or ask a question.',
    approvedSubj: 'You are approved — sign in to your GrayCo Portal', approvedBody: 'GrayCo approved your company. Sign in at portal.grayco-cs.com with the e-mail and password you chose to see the jobs to bid, the plans and your papers. The same e-mail and password also sign you in to GrayCo\'s bid site at bids.grayco-cs.com — one sign-in for both.', approvedBtn: 'Open my GrayCo Portal',
    foot: 'Questions? Call GrayCo at ' + OFFICE_PHONE + '.'
  },
  es: {
    codeSubj: 'Su código del Portal GrayCo', codeHead: 'Su código para entrar', codeBody: 'Escriba este código en el Portal GrayCo. Sirve por 10 minutos. Si usted no lo pidió, ignore este correo.',
    appTip: 'Consejo: agréguelo a la pantalla de inicio de su teléfono y funciona como una app — iPhone: Compartir → Agregar a inicio; Android: ⋮ → Instalar app.',   /* patch A2HS */
    linkSubj: 'Su Portal GrayCo', linkHead: 'Su propia página de GrayCo', linkBody: 'Este es su Portal GrayCo privado: sus trabajos con GrayCo, alcances, mensajes con su Gerente de Proyecto, fotos, facturas y pagos, y sus papeles. No necesita contraseña — guarde este correo. Envíe todas las facturas a invoices@grayco-cs.com (con el nombre del trabajo y el PO).',
    linkBtn: 'Abrir mi Portal GrayCo', scopeSubj: 'Acuerdo de subcontrato para firmar — ', scopeBody: 'GrayCo le envió un acuerdo de subcontrato: el alcance del trabajo y lo que se le pagará en este trabajo. Abra su portal para revisarlo y firmarlo, o hacer una pregunta. Envíe todas las facturas a invoices@grayco-cs.com (con el nombre del trabajo y el PO).', scopeBtn: 'Revisar y firmar',
    coSignSubj: 'Orden de cambio para firmar — ', coSignBody: 'GrayCo le envió una orden de cambio a su alcance en este trabajo. Abra su portal para revisarla y firmarla, o hacer una pregunta.',
    approvedSubj: 'Aprobado — entre a su Portal GrayCo', approvedBody: 'GrayCo aprobó a su compañía. Entre en portal.grayco-cs.com con el correo y la contraseña que escogió para ver los trabajos para licitar, los planos y sus papeles. El mismo correo y contraseña también le dan entrada al sitio de licitaciones de GrayCo en bids.grayco-cs.com — la misma cuenta para los dos.', approvedBtn: 'Abrir mi Portal GrayCo',
    foot: '¿Preguntas? Llame a GrayCo al ' + OFFICE_PHONE + '.'
  }
};
function mailHtml(head, body, big, button, tip){   /* patch A2HS: tip = one small line under the button (the home-screen tip) */
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    /* patch MAILHEAD (owner 11/23: "more white and navy and look better, not faded"): white header + the full-color logo + a navy bar with the title */
    '<div style="background:#ffffff;padding:16px 20px 12px;border-radius:12px 12px 0 0;text-align:center;border:1px solid #E2DCCD;border-bottom:0">' +
    '<img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/grayco-logo-wide.jpg') + '" alt="GrayCo Construction Services" width="200" style="display:block;margin:0 auto;border:0;max-width:200px;height:auto"></div>' +
    '<div style="background:#0F1D2F;color:#ffffff;padding:12px 20px;text-align:center;font-size:18px;font-weight:bold">' + esc(head) + '</div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px;line-height:1.5">' + esc(body) + '</p>' +
    (big ? '<p style="font-size:32px;font-weight:bold;letter-spacing:6px;text-align:center;margin:18px 0">' + esc(big) + '</p>' : '') +
    (button ? '<p style="text-align:center;margin:22px 0"><a href="' + esc(button.href) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">' + esc(button.label) + '</a></p>' : '') +
    (tip ? '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">📲 ' + esc(tip) + '</p>' : '') +
    '<p style="font-size:12px;color:#55626F">GrayCo Construction Services · TN #85034 BCB · AR #0486990627 · MS #27769</p></div></div>';
}
async function sendMail(to, subject, html, mo){
  const key = s(process.env.RESEND_API_KEY);
  to = (Array.isArray(to) ? to : [to]).map(low).filter(okEmail);
  if (!key || mailOff() || !to.length) return { ok: false, skipped: !key ? 'no-key' : (mailOff() ? 'mail-off' : 'no-address') };
  /* patch SUBREPLY: SUB mail (a caller that names it, or a send inside the sub-notice gate) → From by kind + a Reply-To the CRM reads
     (sub+<job.sub>@in / subs@in — _lib/subreply.js); everything else here (customers, staff) keeps the old sender and Reply-To */
  const SR = require('./_lib/subreply.js'), subMail = !!((mo && mo.kind) || SR.current().kind), so = subMail ? SR.opts(Object.assign({ kind: 'portal' }, SR.current(), mo || {}), subject) : null;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: so ? SR.fromFor(so.kind) : 'GrayCo Portal <portal@grayco-cs.com>', reply_to: so ? await SR.replyTo(so, to) : (String(process.env.REPLY_TO_ADMIN || '').trim() || 'replies@grayco-cs.com'), to: to, subject: subject, html: html }) });
    return { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false }; }
}
/* texting: Twilio, once TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM are set on Netlify (A2P 10DLC
   registration first). Until then nothing is texted from here: the CRM offers "Text from my phone" instead. */
function textReady(){ return !!(s(process.env.TWILIO_ACCOUNT_SID) && s(process.env.TWILIO_AUTH_TOKEN) && s(process.env.TWILIO_FROM)) && !mailOff(); }
/* patch SUBQUIET: a notice to a CRM sub through the sub-notice gate (_lib/subnotify.js) — it is already in their portal (thread / job);
   the e-mail only when urgent. SNmail → true when it went now; SNmailR → { ok } like sendMail */
async function SNmail(kind, sub, pid, subj, html, ref){ const r = await SNmailR(kind, sub, pid, ref, sub && sub.email, subj, html); return !!(r && r.ok); }
async function SNmailR(kind, sub, pid, ref, to, subj, html){
  try {
    const r = await require('./_lib/subnotify.js').send({ kind: kind, to: low(to), subject: subj, html: html, portalDone: true, subId: s(sub && sub.id), jobId: s(pid), ref: s(ref), lang: lang(sub && sub.lang),
      send: function(t2, sj, h){ return require('./_lib/custquiet.js').run('trade', () => sendMail(t2, sj, h)).then(function(x){ return !!(x && x.ok); }); } });
    return { ok: r.mail === 'sent', gate: r.mail, why: r.why };
  } catch (e) { return { ok: false, error: s(e && e.message) }; }
}
async function sendText(to, body, from){   /* patch LOCALNUMS: from = the customer's local number (welcome text), else TWILIO_FROM */
  const p = phone10(to);
  if (!textReady()) return { ok: false, skipped: 'text-not-set-up' };
  if (!p) return { ok: false, skipped: 'no-number' };
  const sid = s(process.env.TWILIO_ACCOUNT_SID);
  try {
    const r = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + s(process.env.TWILIO_AUTH_TOKEN)).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: '+1' + p, From: s(from) || s(process.env.TWILIO_FROM), Body: clip(body, 600) }).toString() });
    let held = null; try { held = require('./_lib/custquiet.js').heldOf(r); } catch (e) {}   /* patch CUSTQUIET */
    return held ? { ok: r.ok, status: r.status, held } : { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false }; }
}
async function ownerEmails(){ return (await require('./_lib/owners.js').emails()).map(low).filter(okEmail); }   /* NONAMES: OWNER_EMAILS, else Owner 1 / Owner 2 by role, else office@ */
function maskEmail(e){ e = low(e); const m = /^(.)(.*)(@.*)$/.exec(e); return m ? m[1] + '•••' + m[3] : ''; }

/* ── links ──────────────────────────────────────────────────────────────────── */
async function custLinkRow(token){
  const rows = await dbGet('gc_portal', 'select=token,project_id,revoked&token=' + eq(token));
  const row = rows[0]; if (!row || row.revoked === true) return null;
  const a = Buffer.from(String(row.token)), b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? row : null;
}
async function subLinkRow(token){
  const rows = await dbGet('gc_sub_link', 'select=token,sub_id,revoked,last_viewed_at&token=' + eq(token));
  const row = rows[0]; if (!row || row.revoked === true) return null;
  const a = Buffer.from(String(row.token)), b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? row : null;
}
async function subLinkActive(subId){
  const rows = await dbGet('gc_sub_link', 'select=token,sub_id,created_at,last_viewed_at,sent_at,sent_via&revoked=eq.false&sub_id=' + eq(subId) + '&order=created_at.desc&limit=1');
  return rows[0] || null;
}
async function subLinkCreate(subId, subName, by){
  const have = await subLinkActive(subId); if (have) return have;
  const token = newToken();
  try { await dbPost('gc_sub_link', { token: token, sub_id: s(subId), sub_name: clip(subName, 120), created_by: clip(by, 120), revoked: false }); }
  catch (e) { const again = await subLinkActive(subId); if (again) return again; throw e; }
  return { token: token, sub_id: s(subId) };
}
async function subLinkRevoke(subId){
  const now = new Date().toISOString();
  await dbPatch('gc_sub_link', 'revoked=eq.false&sub_id=' + eq(subId), { revoked: true, revoked_at: now });
  /* every signed-in device of that sub ends now, and no phone stays "remembered" */
  await dbPatch('gc_portal_session', 'kind=eq.partner&sub_id=' + eq(subId), { revoked: true });
  await dbPatch('gc_sub_device', 'sub_id=' + eq(subId), { verified_at: null });
  /* and the GrayCo Photos codes this portal made for them (patch U2's gc_sub_portal) */
  try { await fetch(sbUrl() + '/rest/v1/gc_sub_portal?revoked=eq.false&sub_id=' + eq(subId), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ revoked: true }) }); } catch (e) {}
}
/* GrayCo Photos (patch U2, netlify/functions/sub-photos.js) checks its own short codes (table gc_sub_portal). This
   portal hands a signed-in sub one of those codes, good for a day and turned off with their link; the page then asks
   sub-photos for that job's photos and sends the sub's photos there (tagged with the sub). No photos code is kept here. */
async function photosCode(sub, jobIds){
  jobIds = (Array.isArray(jobIds) ? jobIds : []).map(s).filter(okId).slice(0, 200);   /* patch SUBPORTAL3: the jobs the portal gives this sub (a scope-only job too) */
  try {
    const now = Date.now();
    const r = await fetch(sbUrl() + '/rest/v1/gc_sub_portal?select=token,expires_at,job_ids&revoked=eq.false&sub_id=' + eq(sub.id) + '&expires_at=gt.' + encodeURIComponent(new Date(now + 3600e3).toISOString()) + '&order=expires_at.desc&limit=1', { headers: H() });
    if (!r.ok) return null;                                        /* GrayCo Photos is not set up: the portal shows its own list */
    const have = ((await r.json()) || [])[0];
    if (have && TOKEN_RE.test(have.token)) {
      if (JSON.stringify((Array.isArray(have.job_ids) ? have.job_ids : []).map(String).sort()) !== JSON.stringify(jobIds.slice().sort()))
        await fetch(sbUrl() + '/rest/v1/gc_sub_portal?token=' + eq(have.token), { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ job_ids: jobIds }) }).catch(function(){});
      return have.token;
    }
    const token = newToken();
    const w = await fetch(sbUrl() + '/rest/v1/gc_sub_portal', { method: 'POST', headers: H({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ token: token, sub_id: s(sub.id), sub_name: clip(sub.name, 120), sub_email: low(sub.email) || null, job_ids: jobIds, revoked: false, expires_at: new Date(now + 86400e3).toISOString() }) });
    return w.ok ? token : null;
  } catch (e) { return null; }
}

/* ── sessions ───────────────────────────────────────────────────────────────── */
async function sessionCreate(kind, ident, subId, links, days){
  const token = newToken(), now = Date.now();
  await dbPost('gc_portal_session', { id: sha(token), kind: kind, ident: ident || null, sub_id: subId || null, links: links || [],
    created_at: new Date(now).toISOString(), expires_at: new Date(now + (days || (kind === 'partner' ? SUB_DAYS : kind === 'customer' ? CUST_DAYS : SESSION_DAYS)) * 86400e3).toISOString(), revoked: false });   /* patch SUBSESS */   /* patch STAYSIGNEDIN: a customer a year */
  return token;
}
/* patch PORTALAPP (owner 10/30: "When they open directly from there the portal keeps password and sign in so they don't
   ever have to again"). A customer's INSTALLED APP gets its own device session: APP_DAYS long, renewed on every open
   (sliding), stored only as a SHA-256 fingerprint in gc_portal_session, ended by "Sign out of this device", by the CRM's
   "Sign out all devices" (portal.js action devices) or by turning the job's link off — exactly like any customer session.
   iPhone home-screen apps do not share Safari's storage, so the install carries a HANDOFF: a one-time code (kind
   'handoff', HANDOFF_DAYS) in the app's start address; the app's first open trades it for its own device session.
   A handoff never opens the portal by itself. No password is ever kept on the phone. */
const APP_DAYS = 365, HANDOFF_DAYS = 30;
function appSession(row){ return row && Date.parse(row.expires_at) - Date.parse(row.created_at) > 60 * 86400e3; }
async function custSource(event){
  const token = s(gcHeader(event, 'x-portal-token'));
  if (TOKEN_RE.test(token)) { const c = await custLinkRow(token); return c ? { ident: null, links: [token] } : null; }
  const st = s(gcHeader(event, 'x-portal-session'));
  if (!TOKEN_RE.test(st)) return null;
  const sess = await sessionOf(st); if (!sess || sess.kind !== 'customer') return null;
  const row = (await dbGet('gc_portal_session', 'select=ident,links&id=' + eq(sha(st))))[0];
  return row ? { id: sha(st), ident: row.ident || null, links: (Array.isArray(row.links) ? row.links : []).map(String).filter(function(x){ return TOKEN_RE.test(x); }) } : null;
}
async function appStart(event){
  const src = await custSource(event); if (!src || !src.links.length) return null;
  const a = await sessionCreate('customer', src.ident, null, src.links, APP_DAYS), h = await sessionCreate('handoff', src.ident, null, src.links, HANDOFF_DAYS);
  if (src.id) await addrMark([a, h], await addrHow(src.id));   /* patch PORTALLIMIT */
  return { ok: true, session: a, handoff: h, days: APP_DAYS };
}
async function appClaim(body){
  const h = s(body.h); if (!TOKEN_RE.test(h)) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&kind=eq.handoff&id=' + eq(sha(h))))[0];
  if (!row || row.revoked === true || Date.parse(row.expires_at) < Date.now()) return null;
  const links = (Array.isArray(row.links) ? row.links : []).map(String).filter(function(t){ return TOKEN_RE.test(t); });
  const live = links.length ? await dbGet('gc_portal', 'select=token&revoked=eq.false&token=' + inq(links)) : [];
  if (!live.length) return null;
  const used = await fetch(sbUrl() + '/rest/v1/gc_portal_session?revoked=eq.false&id=' + eq(row.id), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ revoked: true, last_seen_at: new Date().toISOString() }) });
  const got = used.ok ? await used.json().catch(function(){ return []; }) : [];
  if (!Array.isArray(got) || !got.length) return null;   /* one use only: a second open of the same code gets the sign-in */
  const tok = await sessionCreate('customer', row.ident, null, links, APP_DAYS); await addrMark([tok], await addrHow(row.id));   /* patch PORTALLIMIT */
  return { ok: true, kind: 'customer', session: tok, days: APP_DAYS };
}
/* → { kind, sub_id, pids (customer) } or null. A session ends when it runs out, is signed out, or its link is turned off. */
async function sessionOf(token){
  if (!TOKEN_RE.test(s(token))) return null;
  const rows = await dbGet('gc_portal_session', 'select=*&id=' + eq(sha(token)));
  const row = rows[0];
  if (!row || row.revoked === true || Date.parse(row.expires_at) < Date.now()) return null;
  if (row.kind !== 'partner' && row.kind !== 'customer') return null;   /* patch PORTALAPP: a handoff code is not a session */
  const links = (Array.isArray(row.links) ? row.links : []).map(String).filter(function(t){ return TOKEN_RE.test(t); });
  if (!links.length) return null;
  if (row.kind === 'partner') {
    const live = await dbGet('gc_sub_link', 'select=token,sub_id&revoked=eq.false&token=' + inq(links));
    if (!live.some(function(x){ return s(x.sub_id) === s(row.sub_id); })) return null;
    touchSession(row);
    return { kind: 'partner', sub_id: s(row.sub_id), id: row.id, ident: row.ident || null };   /* patch PORTALTEAM: ident = who signed in (team) */
  }
  const live = await dbGet('gc_portal', 'select=token,project_id&revoked=eq.false&token=' + inq(links));
  if (!live.length) return null;
  touchSession(row);
  return { kind: 'customer', pids: live.map(function(x){ return s(x.project_id); }), id: row.id, ident: row.ident || null };   /* patch PORTALTEAM */
}
/* patch STAYSIGNEDIN: the device's backup copy of its session (see _lib/staykeep.js). The copy is only ever handed back to a page
   of this site, and only while the session is still good by the SAME check every call makes (sessionOf / the pending door):
   signed out, turned off, archived, run out → nothing comes back and the copy is removed. */
const KEEP_COOKIE = 'gc_pkeep', KEEP_PATH = '/.netlify/functions/portal-access';
function SK(){ return require('./_lib/staykeep.js'); }
async function keepCheck(tok){
  if (!TOKEN_RE.test(s(tok))) return null;
  const sess = await sessionOf(tok);
  if (sess) return sess.kind;
  const pend = await pendRow({ headers: { 'x-portal-session': tok } }).catch(function(){ return null; });
  return pend ? 'pending' : null;
}
async function keepAction(event, action){
  const sk = SK(), clear = sk.clearCookies(KEEP_COOKIE, KEEP_PATH);
  if (action === 'keep-forget') return { cookie: clear, body: { ok: true } };
  if (!sk.sameSite(event, origins())) return { body: { ok: false } };
  if (action === 'keep-set') {
    const tok = s(gcHeader(event, 'x-portal-session'));
    const kind = await keepCheck(tok);
    if (!kind) return { cookie: clear, body: { ok: false } };
    const v = sk.seal({ t: tok, at: Date.now() });
    return v ? { cookie: sk.setCookies(KEEP_COOKIE, KEEP_PATH, v), body: { ok: true, kind: kind } } : { body: { ok: false } };
  }
  const got = sk.unseal(sk.cookieOf(event, KEEP_COOKIE));
  if (!got || !TOKEN_RE.test(s(got.t))) return { cookie: sk.cookieOf(event, KEEP_COOKIE) ? clear : null, body: { ok: false } };
  const kind = await keepCheck(got.t);
  if (!kind) return { cookie: clear, body: { ok: false } };
  return { cookie: sk.setCookies(KEEP_COOKIE, KEEP_PATH, sk.seal({ t: got.t, at: Date.now() })), body: { ok: true, session: got.t, kind: kind } };
}
function touchSession(row){
  if (row.last_seen_at && Date.now() - Date.parse(row.last_seen_at) < 15 * 60e3) return;
  const now = Date.now(), patch = { last_seen_at: new Date(now).toISOString() };
  if (row.kind === 'customer') { patch.expires_at = new Date(now + (appSession(row) ? APP_DAYS : CUST_DAYS) * 86400e3).toISOString(); }   /* patch PORTALAPP: the app's session slides a year from each open */   /* patch STAYSIGNEDIN: every customer session slides (an old 30-day row too) */
  if (row.kind === 'partner') { patch.expires_at = new Date(now + SUB_DAYS * 86400e3).toISOString(); }   /* patch SUBSESS: a sub's device slides too */
  dbPatch('gc_portal_session', 'id=' + eq(row.id), patch).catch(function(){});
}

/* ── who is on file (sign-in) ───────────────────────────────────────────────── */
function identOf(who){
  const w = low(who);
  if (okEmail(w)) return { kind: 'email', value: w, key: 'e:' + w };
  const p = phone10(w);
  if (p) return { kind: 'phone', value: p, key: 'p:' + p };
  return null;
}
function CREC(){ return require('./_lib/custrec.js'); }   /* which customer record a job has: by its number, never the first one with that name */
/* customers: a job whose customer e-mail / phone matches AND that has an active link */
async function customerMatch(data, id, noTeam){
  const custs = arr(data.customers);
  const pids = [];
  liveProjects(data).forEach(function(p){
    const c = CREC().sure(custs, p) || {};
    const emails = [p.clientEmail, p.email, c.email].map(low).filter(Boolean);
    const phones = [p.clientPhone, p.phone, c.phone].map(phone10).filter(Boolean);
    if ((id.kind === 'email' && emails.indexOf(id.value) > -1) || (id.kind === 'phone' && phones.indexOf(id.value) > -1)) pids.push(s(p.id));
  });
  /* patch PORTALJOBS2 (owner 11/26: "show all their jobs once they're linked"): their e-mail / phone is on a job → the other jobs the
     CRM files under the SAME customer record (customerId) open too. Only that link — a name or a domain alone never lets anyone in. */
  if (pids.length) { const cids = {}; liveProjects(data).forEach(function(p){ if (pids.indexOf(s(p.id)) > -1 && s(p.customerId)) cids[s(p.customerId)] = 1; });
    liveProjects(data).forEach(function(p){ if (s(p.customerId) && cids[s(p.customerId)] && pids.indexOf(s(p.id)) < 0) pids.push(s(p.id)); }); }
  let suOnly = null;   /* patch PORTALSIGNUP: + the one job a portal sign-up was let into (staff link + name, or ✅ Approvals) */
  if (!noTeam) { try { const g = await SUL().grantPids(suDeps(), id), had = pids.length; g.pids.forEach(function(x){ if (pids.indexOf(x) < 0 && liveProjects(data).some(function(p){ return s(p.id) === x; })) pids.push(x); }); if (!had && pids.length) suOnly = g; } catch (e) {} }
  if (!pids.length) return noTeam ? null : teamCustMatch(data, id);   /* patch PORTALTEAM: a household / company member */
  const live = await dbGet('gc_portal', 'select=token,project_id&revoked=eq.false&project_id=' + inq(pids));
  if (!live.length) return null;
  if (!noTeam && await teamPrimaryOff(id, function(m){ return /^cu:/.test(s(m.company)); })) return teamCustMatch(data, id);   /* patch PORTALTEAM: the account holder was taken off the team */
  const p0 = arr(data.projects).find(function(p){ return s(p.id) === s(live[0].project_id); }) || {};
  const c0 = CREC().sure(custs, p0) || {};
  if (suOnly) return { kind: 'customer', links: live.map(function(x){ return x.token; }), pids: live.map(function(x){ return s(x.project_id); }), name: s(p0.client), email: id.kind === 'email' ? id.value : suOnly.email, lang: 'en', member: { signup: true } };   /* patch PORTALSIGNUP: codes go to THEIR e-mail; their own password */
  return { kind: 'customer', links: live.map(function(x){ return x.token; }), pids: live.map(function(x){ return s(x.project_id); }), name: s(p0.client), email: low(p0.clientEmail || p0.email || c0.email), lang: 'en' };
}
async function partnerMatch(data, id){
  const subs = crmSubs(data).filter(function(r){ return id.kind === 'email' ? [r.email].concat(arr(r.altEmails)).map(low).indexOf(id.value) > -1 : [r.phone].concat(arr(r.altPhones)).map(phone10).indexOf(id.value) > -1; })   /* patch SUBSYNC: + the e-mail / phone their bid-site account brought (merged in as altEmails / altPhones) */
    .sort(function(a, b){ return (okEmail(low(b.email)) ? 1 : 0) - (okEmail(low(a.email)) ? 1 : 0); });   /* patch CODEFIX2: one phone on several records (a duplicate "Mason" with no e-mail beside "Rapid Air") — the record with an e-mail answers, so the code can reach them */
  for (const sub of subs) {
    if (subOff(data, [sub.id])) continue;   /* patch SUBACCT: turned off — no code is sent */
    subAliasIds(data, sub); if (await goneHit(sub)) continue;   /* patch SUBSEC: removed / a CRM record deleted or archived — no code (the same answer) */
    if (await teamPrimaryOff(id, function(m){ return s(m.crmSubId) === s(sub.id) || s(m.company) === 'crm:' + s(sub.id); })) continue;   /* patch PORTALTEAM: taken off the team */
    let link = await subLinkActive(sub.id);
    /* patch CODEFIX (owner 11/23: "Alec CH Plumbing cannot get into portal, he can't get his code, resend it"): a CRM sub whose portal
       link was never made got no code and nobody heard. Now: a sub on file asking with the e-mail / phone the CRM has for them gets its
       link made at once (the code still goes only to that address). A link staff TURNED OFF stays off — the office hears instead. */
    if (!link) {
      let ever = []; try { ever = await dbGet('gc_sub_link', 'select=token&sub_id=' + eq(sub.id) + '&limit=1'); } catch (e) { ever = null; }
      if (Array.isArray(ever) && !ever.length) { try { link = await subLinkCreate(sub.id, sub.name, 'sign-in code (made by itself)'); } catch (e) { link = null; } }
      else if (Array.isArray(ever)) codeBlocked(id, (sub.name || 'A sub') + ' asked for a portal code, but their portal link is turned off', 'Subs → ' + (sub.name || 'the sub') + ' → 🔗 Portal link → Make the link (then E-mail it to them) if they should get in.');
    }
    if (link) return { kind: 'partner', sub: sub, links: [link.token], email: low(sub.email), lang: lang(sub.lang) };
  }
  if (subs.length && subs.every(function(sub){ return subOff(data, [sub.id]); })) codeBlocked(id, (subs[0].name || 'A sub') + ' asked for a portal code, but their account is turned off', '🔐 Sub portal accounts → turn it back on if they should get in.');
  return teamPartnerMatch(data, id);   /* patch PORTALTEAM: a coworker on the company's team */
}
/* patch CODEFIX: a code request that sends nothing goes on the office To-Do (internal only — the person asking is never told whether
   the address is on file); once per address per day */
function codeBlocked(id, what, how, uniq){
  try {
    const day = new Date().toISOString().slice(0, 10), key = 'codeblk_' + hmac(id.key + '|' + day + '|' + (uniq || '')).slice(0, 16);
    const who = id.kind === 'email' ? id.value : ('(' + id.value.slice(0, 3) + ') ' + id.value.slice(3, 6) + '-' + id.value.slice(6));
    return require('./portal.js')._core.officeTodo(key, '🔑 Portal sign-in: ' + what + ' (' + who + ')', how).catch(function(){});
  } catch (e) { return null; }
}
const SAME = { ok: true, sent: true };
/* patch CODEDAY (12/24): ASKS_HOUR codes an hour and ASKS_DAY a day for one way of asking. What is counted is what was TYPED (the e-mail / mobile, the
   e-mail + first word, the address + digits), whether it exists and fits or not. So the page can say the truth (sent if it fits / wait an hour /
   no more today) in the same words to a customer and to a stranger. The last code sent still works, so the page keeps its box.
   An ask the hourly count refused does not use up the day. The office gets a To-Do when a real customer has used up the day. */
const PW = require('./_lib/personwall.js'), ASKS_HOUR = PW.CODE_HOUR, ASKS_DAY = PW.CODE_DAY;
const CALL_US = 'Open the link we sent you, or call the office: ' + OFFICE_PHONE + '.';
const NOT_SENT = { hour: { ok: true, step: 'code', sent: false, noMore: 'hour', help: '', error: 'No new code was sent: that is enough for one hour. Please wait an hour and ask again. Or: ' + CALL_US },
  day: { ok: true, step: 'code', sent: false, noMore: 'day', help: '', error: 'No more codes can be sent today. ' + CALL_US } };
/* what was typed, only to choose the words: '' = a code goes out if it fits · 'hour' / 'day' = nothing goes out. The count per person cannot be read → nothing goes out for anybody, "call the office" */
async function askState(typed){ try { return !(await slotTake('ah', typed, ASKS_HOUR, 60)) ? 'hour' : !(await slotTake('ay', typed, ASKS_DAY, 1440)) ? 'day' : ''; } catch (e) { return 'day'; } }
/* patch PERSONWALL (owner 12/24): one PERSON, customer or sub, over all ways of asking together: 3 codes an hour, 5 a day, counted by the real mobile
   and the real e-mail on the record, never by a name (_lib/personwall.js). Asked before a code is made, so a refused ask leaves the newest code
   alone. The page cannot know this count without telling a stranger that he guessed right, so its words are always "if what you typed matches".
   The office hears when the day is used up. m = who was found: { name, email, phone, sub, member } */
async function personOk(id, m){   /* PERSONWALL: who belongs together is read by _lib/personwall.js itself (customers, jobs, leads, subs): a caller's shorter list missed a lead */
  const r = await PW.codeTake([id.value, m.email, m.phone].concat(m.member ? [m.member.email, m.member.phone] : m.sub ? [m.sub.email, m.sub.phone] : []));
  if (!r.ok && r.why !== 'hour') officeNoMore(id, m.name || (m.sub && m.sub.name)); return r.ok;
}
const evenPace = require('./_lib/evenpace.js').pace;   /* patch EVENTIME: every way that sends a code answers after the same time */
/* a code goes out here. Did the last wall (mailguard.wall) stop it after all → the office gets the To-Do. The page is NOT told: only a real
   customer can reach that wall, so another answer would tell a stranger that what he typed fits. */
async function codeOut(id, name, fn){ const out = {}, r = await require('./_lib/mailguard.js').codeSend(() => require('./_lib/custquiet.js').run('reply', fn), out); if (out.stopped) officeNoMore(id, name); return r; }
function officeNoMore(id, name){ return codeBlocked(id, (name || 'A customer') + ' has used up the portal codes of today', 'Call them, or send them their portal link from the job. New codes can be sent again tomorrow.', 'nomore'); }
async function signinStart(body, ip){
  const id = identOf(body.who);
  if (!id) throw Fail(400, 'Enter your e-mail or mobile number.');
  const t0 = Date.now();
  const st = await askState('f|' + id.key), say = st ? NOT_SENT[st] : SAME;   /* patch CODEDAY */
  if (st === 'hour') { await evenPace(t0); return say; }
  const data = await crmData(true);
  const m = (await partnerMatch(data, id)) || (await customerMatch(data, id));
  if (st) { if (m) officeNoMore(id, m.name || (m.sub && m.sub.name)); await evenPace(t0); return say; }
  const home = m ? null : await homeLink(id);   /* patch SIGNUPHOME */
  if (!m && !home && !(await bidSiteAccount(id))) codeBlocked(id, 'someone asked for a portal code with an e-mail / phone that is not on any sub or customer', 'If it is one of our subs, add this e-mail / phone to their record in Subs (then they ask for the code again).');   /* patch CODEFIX */
  if (m) await codeSend(id, m, ip, m.lang);
  if (id.kind === 'email' && !(m && m.kind === 'customer')) {   /* patch SELFRESET: every sub / supplier account (linked or not) also gets the reset link */
    /* patch SUBRESET (owner 11/20: a sub signed up, was approved, then "password doesn't match" — and "Forgot password?" sent nothing):
       a sub portal sign-up not yet linked to a CRM sub gets no code (no portal link yet), so its bid-site password is reset instead:
       the same one-time "choose a new password" e-mail as bids.grayco-cs.com's Forgot password (goes in data-entry mode too). */
    try { await subResetMail(id.value); } catch (e) { try { console.warn('[portal-access] sub reset', e.message); } catch (x) {} }
  }
  await evenPace(t0);
  return say;
}
/* patch SIGNUPHOME (owner 12/31): signed up on the website and no job yet: asked for a code with that mobile / e-mail → the link of their own page */
async function homeLink(id){
  try {
    const H = require('./_lib/memberhome.js'), x = await H.byContact(id.kind, id.value); if (!x) return null;
    if (!(await personOk(id, { name: x.name, email: x.email, phone: x.phone }))) return x;
    const url = H.linkOf(await H.rowOf(x));
    if (id.kind === 'phone') { if (textReady()) await codeOut(id, x.name, () => sendText(id.value, 'Your GrayCo portal: ' + url)); }
    else await codeOut(id, x.name, () => sendMail(id.value, 'Your GrayCo portal', mailHtml('Your GrayCo portal', 'Tap the button to open it: request a project, see your GrayCo credit and refer a friend.', '', { href: url, label: 'Open my portal' })));
    return x;
  } catch (e) { return null; }
}
/* the 6-digit code to the person on file (who = m, found by the e-mail / mobile on their record) — "Forgot password" and, patch FIRSTCODE, the
   first sign-in with the starting password */
async function codeSend(id, m, ip, lng){
  if (!(await personOk(id, m))) return;   /* patches CODEDAY + PERSONWALL */
  {
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    const rid = newId('C');
    await dbPost('gc_portal_code', { id: rid, purpose: 'signin', ident: hmac(id.key), code_hash: hmac(rid + ':' + code), link_token: m.kind === 'partner' ? m.links[0] : null,
      sub_id: m.kind === 'partner' ? s(m.sub.id) : null, expires_at: new Date(Date.now() + CODE_MIN * 60e3).toISOString(), tries: 0, ip: clip(ip, 60) });
    const L = MAIL[lang(lng)];
    /* patch LATECODE (owner 11/24: "i liked earlier the code was sent from grayco text"): a sub / supplier also gets the code by GrayCo text —
       to the number they typed, or (asked with their e-mail) the cell on THEIR record (a team member's own, never the company's); STOP /
       opt-out, the per-number limit and "Twilio not set up" are checked in _lib/codetext.js. The e-mail goes as before; a typed number that
       cannot be texted (opted out, too soon) falls back to the e-mail on file. Customers: unchanged. */
    let texted = false;
    if (m.kind === 'partner') {
      const cellTo = id.kind === 'phone' ? id.value : (m.member ? s(m.member.phone) : s(m.sub && m.sub.phone));
      if (cellTo) { try { texted = (await require('./_lib/codetext.js').sendCode(cellTo, code, { lang: m.lang, min: CODE_MIN })).ok; } catch (e) { texted = false; } }
    }
    if (texted && id.kind === 'phone') { /* typed their number: the text is the answer (as before) */ }
    else if (id.kind === 'phone' && m.kind !== 'partner' && textReady() && (await codeOut(id, m.name, () => sendText(id.value, 'GrayCo Portal code: ' + code + ' (10 min)'))).ok) { /* texted */ }   /* patch CUSTQUIET: a sign-in code they just asked for goes at once */   /* patch FIRSTCODE: the text was refused → the e-mail on file below */
    else if (id.kind === 'email' || okEmail(m.email)) await codeOut(id, m.name, () => sendMail(id.kind === 'email' ? id.value : m.email, L.codeSubj, mailHtml(L.codeHead, L.codeBody, code), m.kind === 'partner' ? { kind: 'portal', subId: s(m.sub && m.sub.id) } : undefined));   /* + BIDPATH SUB3: a code is never counted / held */   /* patch SUBREPLY: a sub's code → portal mail (customers unchanged) */   /* patch RESETMAIL: goes in data-entry mode too */
    else {
      /* no texting yet and no e-mail on file: the code waits in the CRM for the PM to text it from their phone */
      await dbPatch('gc_portal_code', 'id=' + eq(rid), { relay: { phone: id.value, code: code, pids: m.pids || [], who: m.name || '' } });
      /* patch CODEFIX2: nobody saw these waiting — the office gets a To-Do with a one-tap text (the code itself only in the sms: link) */
      codeBlocked(id, (m.kind === 'partner' ? (m.sub && m.sub.name) : m.name || 'Someone') + ' is waiting for a portal code — no e-mail on file and texting is not set up', 'Text it from your phone within 10 minutes: sms:' + id.value + '?body=' + encodeURIComponent('GrayCo Portal code: ' + code + ' (10 min)') + ' — or add their e-mail to the record so codes go by e-mail.', rid);
    }
  }
}
/* patch CODEFIX: a bid-site sub account with this e-mail (it gets the reset e-mail below, so it is not "nobody") */
async function bidSiteAccount(id){
  if (id.kind !== 'email') return false;
  try { const rows = await fetch(sbUrl() + '/rest/v1/sp_rows?select=id&collection=eq.users&email=eq.' + encodeURIComponent(id.value) + '&limit=1', { headers: H() }).then(function(x){ return x.ok ? x.json() : []; }); return rows.length > 0; } catch (e) { return true; }
}
async function subResetMail(email){
  const rows = await fetch(sbUrl() + '/rest/v1/sp_rows?select=data&collection=eq.users&email=eq.' + encodeURIComponent(email) + '&limit=1', { headers: H() }).then(function(x){ return x.ok ? x.json() : []; });
  const prof = rows[0] && rows[0].data;
  if (!prof || (prof.role !== 'sub' && prof.role !== 'supplier')) return false;
  const r = await fetch(sbUrl() + '/auth/v1/admin/generate_link', { method: 'POST', headers: H(), body: JSON.stringify({ type: 'recovery', email: email, redirect_to: 'https://bids.grayco-cs.com/' }) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  const link = s(j.action_link || (j.properties && j.properties.action_link));
  if (!r.ok || !link) return false;
  const es = prof.lang === 'es';
  return require('./_lib/custquiet.js').run('reply', function(){ return require('./_lib/subreply.js').within({ kind: 'portal' }, function(){ return sendMail(email, es ? 'Cambie su contraseña de GrayCo' : 'Reset your GrayCo password',
    mailHtml(es ? 'Cambiar la contraseña' : 'Reset your password',
      es ? 'Toque el botón para elegir una contraseña nueva (sirve una vez). Luego entre en portal.grayco-cs.com con su correo y la contraseña nueva.'
         : 'Tap the button to choose a new password (the link works once). Then sign in at portal.grayco-cs.com with your e-mail and the new password.',
      '', { href: link, label: es ? 'Elegir una contraseña nueva' : 'Choose a new password' })); }); });   /* patch SUBREPLY: a bid-site account (sub) — portal mail */
}
/* ── patch ESTFLOW: sign in with the JOB ADDRESS + one proof (owner 12/4: "customers can sign in with their address and their job will
   already be in there, no approval needed"). _lib/addrsign.js has the rules: the address (number + street, loosely) AND the last 4 of
   the phone on file, or a code sent to the contact on file; the link / QR is the third proof (action 'open'). Same answer whether or not
   the address is on file; per internet address (LIMITS.addr / addrcode) and per typed address (5 wrong in 30 min → wait) limits; every
   try logged (service-only gc_lead_inbox_kv "gc_portal_addr_log"). On success: the job's portal link is made if it never had one
   (link only — nothing is sent; never when staff turned it off) and the person sees only their own jobs. ── */
function AS(){ return require('./_lib/addrsign.js'); }
async function addrLog(row){
  row = Object.assign({ at: new Date().toISOString() }, row);
  try { console.log('[portal-access] address sign-in', JSON.stringify(row)); } catch (e) {}
  try {
    const K = 'gc_portal_addr_log';
    const cur = await dbGet('gc_lead_inbox_kv', 'select=value&key=' + eq(K));
    let l = cur[0] ? cur[0].value : []; if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
    l = (Array.isArray(l) ? l : []).concat([row]).slice(-500);
    await dbPost('gc_lead_inbox_kv?on_conflict=key', { key: K, value: l, updated_at: row.at }, 'resolution=merge-duplicates,return=minimal');
  } catch (e) {}
}
/* the job(s) at the address get their portal link if they never had one (a link staff turned off stays off) */
async function addrLinks(data, jobs){
  const C = require('./portal.js')._core, out = [];
  for (const p of jobs) {
    try { if (C.jaAllows && !C.jaAllows(data, p, 'portalLink')) continue; } catch (e) {}
    const rows = await dbGet('gc_portal', 'select=token,revoked&project_id=' + eq(p.id));
    if (rows.some(function(r){ return r.revoked === false; })) { out.push(s(p.id)); continue; }
    if (rows.length) continue;
    try { if (await C.createFor(s(p.id), 'portal sign-in by address (ESTFLOW)')) out.push(s(p.id)); } catch (e) {}
  }
  return out;
}
async function addrSession(data, jobs, ident, app){
  const ok = await addrLinks(data, jobs); if (!ok.length) return null;
  const m = await customerMatch(data, ident, true); if (!m || !m.links.length) return null;
  return { ok: true, kind: 'customer', session: await sessionCreate('customer', hmac(ident.key), null, m.links, app === true ? APP_DAYS : 0) };
}
/* patches PORTALLIMIT + FIRSTCODE 2: the sessions that were opened with only the job address + last 4 digits, before a code was asked (a row
   'av:<session id>' in gc_portal_lock; older ones: a "last4 · ok" line in the address log at the very moment they were made). They stay signed in,
   but a password or team change from them needs a sign-in with a code first. The installed app's session keeps the mark. */
async function addrMark(toks, how){ if (how) await dbPost('gc_portal_lock?on_conflict=id', toks.map(function(x){ return { id: 'av:' + sha(x), fails: how, locked_until: null, updated_at: new Date().toISOString() }; }), 'resolution=merge-duplicates,return=minimal'); }
const ADM = require('./_lib/addrmark.js'), addrHow = ADM.how;   /* patch ADDRSIGN: one place for the mark; the pages that take a signature ask it too */
async function addrNeedsCode(sid){ let n; try { n = await ADM.needsCode(sid); } catch (e) { throw Fail(503, 'The portal cannot reach the database just now. Try again in a minute.'); } if (n) throw Fail(403, ADM.SAY, { needCode: true }); }
const ADDR_TRIES = 5, ADDR_MIN = 30;
/* patch FIRSTCODE 2: the address + the last 4 digits open nothing by themselves (both can be known to a stranger): they send the same 6-digit
   code to the mobile / e-mail on the job. Right or wrong, the answer is the same — also no half-hidden address: seeing one would tell that both
   were right. At most 5 tries per address in 30 minutes. The code (addr-code-verify with the same two fields) signs this device in, as before. */
const ADDR_SAY = { ok: true, step: 'code', help: 'No code after a few minutes? Open the link we sent you, or call the office: ' + OFFICE_PHONE + '.',
  error: 'If that matches a job, we just sent a 6-digit code to the e-mail or mobile on that job. Open this page again to type a code, or open the link we sent you.' };   /* error: a page left open from before this change shows it */
/* → { phone, jobs } when the address + digits are one customer's and their portal is on (or never made yet), else null */
async function addrHit(data, k, last4){
  const A = AS(), at = A.jobsAt(liveProjects(data), k), phone = at.length ? A.phoneByLast4(at, data.customers, last4) : ''; if (!phone) return null;
  const jobs = at.filter(function(p){ return custKeys(data, [s(p.id)]).indexOf('p:' + phone) > -1; }); if (!jobs.length) return null;
  const rows = await dbGet('gc_portal', 'select=project_id,revoked&project_id=' + inq(jobs.map(function(p){ return s(p.id); })));
  const on = jobs.filter(function(p){ const r = rows.filter(function(x){ return s(x.project_id) === s(p.id); }); return !r.length || r.some(function(x){ return x.revoked === false; }); });
  return on.length ? { phone: phone, jobs: on } : null;
}
async function addrSignin(body, ip){
  const t0 = Date.now(), A = AS(), k = A.key(body.address);
  if (!k || digits(body.last4).length !== 4) throw Fail(400, 'Type the street number and street name, e.g. 12 Sample St, and 4 digits.');
  const go = await slotTake('ad', k.id, ADDR_TRIES, ADDR_MIN), st = go ? await askState('a|' + k.id + '|' + digits(body.last4)) : 'hour', data = await crmData(true), hit = go ? await addrHit(data, k, body.last4) : null;   /* st: patch CODEDAY */
  if (hit && st === 'day') officeNoMore({ kind: 'phone', value: hit.phone, key: 'p:' + hit.phone }, s(hit.jobs[0].client));
  else if (hit && !st) await codeSend({ kind: 'phone', value: hit.phone, key: 'p:' + hit.phone },
    { kind: 'customer', name: s(hit.jobs[0].client), email: A.emailsOf(hit.jobs[0], data.customers)[0] || '', pids: hit.jobs.map(function(p){ return s(p.id); }) }, ip, body.lang);
  await addrLog({ ok: !!(hit && !st), how: 'last4, code asked', addr: A.masked(k), ip: hmac(ip).slice(0, 12), why: !go ? 'too many tries for this address' : hit ? (st ? 'no more codes this ' + st : 'code sent') : 'no match, or the portal link is off' });
  await evenPace(t0);
  return Object.assign({}, st ? NOT_SENT[st] : ADDR_SAY);
}
async function addrCodeStart(body, ip){
  const t0 = Date.now(), A = AS(), k = A.key(body.address);
  if (!k) throw Fail(400, 'Type the street number and street name, e.g. 12 Sample St.');
  const ident = hmac('a:' + k.id), st = await askState('c|' + k.id), say = st ? NOT_SENT[st] : SAME;   /* patch CODEDAY */
  if (st === 'hour') { await addrLog({ ok: false, how: 'code-start', addr: A.masked(k), ip: hmac(ip).slice(0, 12), why: 'five codes this hour' }); await evenPace(t0); return say; }
  const data = await crmData(true), jobs = A.jobsAt(liveProjects(data), k), c = A.contactOf(jobs, data.customers);
  const cid = c.phone ? { kind: 'phone', value: c.phone, key: 'p:' + c.phone } : { kind: 'email', value: c.email, key: 'e:' + c.email }; let sent = '';
  if (st) { if (jobs.length && (c.phone || c.email)) officeNoMore(cid, s(jobs[0].client)); }
  else if (jobs.length && (c.phone || c.email) && await personOk(cid, { name: s(jobs[0].client), email: c.email, phone: c.phone })) {
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0'), rid = newId('C');
    await dbPost('gc_portal_code', { id: rid, purpose: 'signin', ident: ident, code_hash: hmac(rid + ':' + code), link_token: null, sub_id: null, expires_at: new Date(Date.now() + CODE_MIN * 60e3).toISOString(), tries: 0, ip: clip(ip, 60) });
    const L = MAIL.en;   /* a code the customer asked for this moment (custquiet 'reply' — like every sign-in code) */
    if (c.phone && textReady()) { await codeOut(cid, s(jobs[0].client), () => sendText(c.phone, 'GrayCo Portal code: ' + code + ' (10 min)')); sent = 'text'; }
    else if (c.email) { await codeOut(cid, s(jobs[0].client), () => sendMail(c.email, L.codeSubj, mailHtml(L.codeHead, L.codeBody, code))); sent = 'e-mail'; }
  }
  await addrLog({ ok: !!sent, how: 'code-start', addr: A.masked(k), ip: hmac(ip).slice(0, 12), why: sent ? 'code sent by ' + sent : !jobs.length ? 'no job at that address' : 'no contact on file' });
  await evenPace(t0);
  return say;
}
async function addrCodeVerify(body, ip){
  const t0 = Date.now(), A = AS(), k = A.key(body.address), bad = Fail(401, 'That code is not right or has run out. Ask for a new one.');
  if (!k) { await padTo(t0); throw bad; }
  if (body.last4 !== undefined) {   /* patch FIRSTCODE 2: the code sent after the address + last 4 digits */
    /* patch ADDRSIGN: 10 tries per address in 30 minutes here too, and the same pause as addr-signin: the time must not tell whether the 4 digits are right */
    const go = await slotTake('vt', k.id, 10, ADDR_MIN), d2 = await crmData(true), hit = go ? await addrHit(d2, k, body.last4) : null, good = hit ? await codeCheck('p:' + hit.phone, body.code, 'signin') : null;
    const r2 = good ? await addrSession(d2, hit.jobs, { kind: 'phone', value: hit.phone, key: 'p:' + hit.phone }, body.app) : null;
    await addrLog({ ok: !!r2, how: 'last4 + code', addr: A.masked(k), ip: hmac(ip).slice(0, 12), why: r2 ? 'signed in' : !go ? 'too many tries for this address' : 'wrong or old code' });
    if (!r2) { await evenPace(t0); throw bad; }
    await slotFree([go]); return r2;
  }
  const row = await codeCheck('a:' + k.id, body.code, 'signin');
  const data = row ? await crmData(true) : null, jobs = row ? A.jobsAt(liveProjects(data), k) : [], c = row ? A.contactOf(jobs, data.customers) : {};
  const ident = c.phone ? { kind: 'phone', value: c.phone, key: 'p:' + c.phone } : c.email ? { kind: 'email', value: c.email, key: 'e:' + c.email } : null;
  const r = ident ? await addrSession(data, jobs, ident, body.app) : null;
  await addrLog({ ok: !!r, how: 'code', addr: A.masked(k), ip: hmac(ip).slice(0, 12), why: r ? 'signed in' : row ? 'no portal link (turned off)' : 'wrong or old code' });
  if (!r) { await padTo(t0); throw bad; }
  return r;
}
async function padTo(t0, extra){ const w = 700 + (extra || 0) + Math.floor(Math.random() * 120) - (Date.now() - t0); if (w > 0) await sleep(w); }   /* extra: patch PWNOLOCK's short pause after many wrong passwords */
async function codeCheck(identKey, code, purpose, extraQs){
  /* patch PORTALLIMIT: a try is taken from the code (tries n → n + 1, only if it is still n) BEFORE it is compared, so a hundred guesses at the
     same moment still get CODE_TRIES looks in all */
  for (let k = 0; k <= CODE_TRIES + 1; k++) {
    const rows = await dbGet('gc_portal_code', 'select=*&purpose=eq.' + purpose + '&ident=' + eq(hmac(identKey)) + '&used_at=is.null' + (extraQs || '') + '&order=created_at.desc&limit=1');
    const row = rows[0], n = row ? Number(row.tries) || 0 : 0;
    if (!row || Date.parse(row.expires_at) < Date.now() || n >= CODE_TRIES) return null;
    const mine = await dbPatch('gc_portal_code', 'id=' + eq(row.id) + '&used_at=is.null&tries=eq.' + n, { tries: n + 1 }, true);
    if (!Array.isArray(mine) || mine.length !== 1) continue;
    const good = /^\d{6}$/.test(s(code)) && crypto.timingSafeEqual(Buffer.from(hmac(row.id + ':' + s(code))), Buffer.from(row.code_hash));
    if (!good) return null;
    const used = await dbPatch('gc_portal_code', 'id=' + eq(row.id) + '&used_at=is.null', { used_at: new Date().toISOString() }, true);
    return Array.isArray(used) && used.length === 1 ? row : null;
  }
  return null;
}
/* patch PORTALLIMIT: n tries per key in any `mins` minutes, counted by the database itself BEFORE anything is looked at: n rows per key, each good
   for one try per window (a new row = its id is unique; an old one = taken only if still old) — tries at the same moment on many servers, from
   many places, cannot slip through. → the row's id, or null (none left). A good sign-in gives its try back (slotFree). */
async function slotTake(kind, key, n, mins){
  const now = Date.now(), cut = new Date(now - mins * 60e3).toISOString(), at = new Date(now).toISOString(), ids = [];
  for (let i = 0; i < n; i++) ids.push(kind + ':' + hmac(key) + ':' + i);
  const rows = await dbGet('gc_portal_lock', 'select=id,updated_at&id=' + inq(ids));
  for (const id of ids) {
    const r = rows.find(function(x){ return x.id === id; });
    if (!r) { try { await dbPost('gc_portal_lock', { id: id, fails: 1, locked_until: null, updated_at: at }); return id; } catch (e) { if (e.code !== 409) throw e; continue; } }
    if (!(Date.parse(r.updated_at) < now - mins * 60e3)) continue;
    const got = await dbPatch('gc_portal_lock', 'id=' + eq(id) + '&updated_at=lt.' + encodeURIComponent(cut), { updated_at: at }, true);
    if (Array.isArray(got) && got.length === 1) return id;
  }
  return null;
}
async function slotFree(ids){ ids = ids.filter(Boolean); if (ids.length) { try { await dbPatch('gc_portal_lock', 'id=' + inq(ids), { updated_at: '2000-01-01T00:00:00.000Z' }); } catch (e) {} } }
async function signinVerify(body){
  const id = identOf(body.who);
  const bad = Fail(401, 'That code is not right or has run out. Ask for a new one.');
  if (!id) throw bad;
  const row = await codeCheck(id.key, body.code, 'signin');
  if (!row) throw bad;
  const data = await crmData(true);
  if (row.sub_id) {
    const m = await partnerMatch(data, id);
    if (!m || s(m.sub.id) !== s(row.sub_id)) throw bad;
    return { ok: true, kind: 'partner', session: await sessionCreate('partner', hmac(id.key), s(m.sub.id), m.links) };
  }
  const m = await customerMatch(data, id);
  if (!m) throw bad;
  if (body.first === true && !m.member) {   /* patch FIRSTCODE: after the starting password — the code was right, now their own password (nothing else opens before) */
    const own = (await dbGet('gc_portal_login', 'select=pw_hash&login=' + eq(id.key)))[0];
    if (!(own && own.pw_hash)) return { ok: true, kind: 'customer', starter: true, mustChange: true, session: await sessionCreate(PWCHANGE, hmac(id.key), null, m.links, body.app === true ? APP_DAYS : 0) };
  }
  return { ok: true, kind: 'customer', session: await sessionCreate('customer', hmac(id.key), null, m.links, body.app === true ? APP_DAYS : 0) };   /* patch PORTALAPP: signed in inside the installed app → remembered */
}

/* ── e-mail + password ──────────────────────────────────────────────────────────
   Customers (owner, 20 Oct 2026): user name = the e-mail on the job, starter password = their FIRST NAME
   (case and spaces don't matter). patch COSTARTER (owner 12/9): for a company customer / GC the starter is the first word of the
   COMPANY name (greetname.js starter(); "Moser Construction, LLC" → moser); the first name still opens an account that never chose
   its own password (nobody is reset); an account with its own password keeps it. Only a scrypt fingerprint is ever stored, and only once they choose their
   own password; until then the starter is checked against the job's customer name. Wrong tries never lock anyone out (patch PWNOLOCK, owner 11/13 — it
   was 5 wrong → 15 minutes locked); after many, the answer only slows a little. The login works only while the
   job's portal link is on. Subs: their bid-site account (Supabase sign-in), and only while their link is on. */
const LOCK_TRIES = 5, LOCK_MIN = 15;
function pwHash(pw, salt){ salt = salt || crypto.randomBytes(16).toString('hex'); return 'scrypt$' + salt + '$' + crypto.scryptSync(String(pw), salt, 32).toString('hex'); }
function pwOk(pw, stored){
  const m = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(s(stored)); if (!m) return false;
  const a = Buffer.from(crypto.scryptSync(String(pw), m[1], 32).toString('hex')), b = Buffer.from(m[2]);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function starterOf(name){ return low(s(name).split(/\s+/)[0]).replace(/[^a-z0-9'-]/g, ''); }
async function lockState(keys){
  const rows = await dbGet('gc_portal_lock', 'select=*&id=' + inq(keys));
  const now = Date.now();
  return rows.some(function(r){ return r.locked_until && Date.parse(r.locked_until) > now; });
}
async function lockFail(keys){
  const now = Date.now();
  const rows = await dbGet('gc_portal_lock', 'select=*&id=' + inq(keys));
  for (const k of keys) {
    const r = rows.find(function(x){ return x.id === k; });
    const fresh = !r || (r.updated_at && now - Date.parse(r.updated_at) > LOCK_MIN * 60e3 && !(r.locked_until && Date.parse(r.locked_until) > now));
    const fails = (fresh ? 0 : Number(r.fails) || 0) + 1;
    const row = { id: k, fails: fails >= LOCK_TRIES ? 0 : fails, locked_until: fails >= LOCK_TRIES ? new Date(now + LOCK_MIN * 60e3).toISOString() : (r && r.locked_until) || null, updated_at: new Date(now).toISOString() };
    await dbPost('gc_portal_lock?on_conflict=id', row, 'resolution=merge-duplicates,return=minimal');
  }
}
/* patch PWNOLOCK: count wrong passwords (never locks) — the count only adds a short pause; it resets after 15 quiet minutes or a good sign-in */
async function failCount(keys){
  try {
    const now = Date.now();
    const rows = await dbGet('gc_portal_lock', 'select=*&id=' + inq(keys));
    let worst = 0;
    for (const k of keys) {
      const r = rows.find(function(x){ return x.id === k; });
      const fresh = !r || (r.updated_at && now - Date.parse(r.updated_at) > LOCK_MIN * 60e3);
      const fails = (fresh ? 0 : Number(r.fails) || 0) + 1;
      if (k.indexOf('e:') === 0) worst = fails;
      await dbPost('gc_portal_lock?on_conflict=id', { id: k, fails: fails, locked_until: null, updated_at: new Date(now).toISOString() }, 'resolution=merge-duplicates,return=minimal');
    }
    return worst;
  } catch (e) { return 0; }
}
async function lockClear(keys){ await dbPatch('gc_portal_lock', 'id=' + inq(keys), { fails: 0, locked_until: null, updated_at: new Date().toISOString() }); }
const BADLOGIN = "That e-mail and password don't match. Try again, or tap \"Forgot password?\" to get a code.";
/* the jobs this e-mail may open with a password (active link), and the first names it may use as the starter */
async function customerLogin(data, id){
  const m = await customerMatch(data, id);
  if (!m) return null;
  if (m.member) { const rows = await dbGet('gc_portal_login', 'select=login,pw_hash,changed&login=' + eq(id.key)); return { links: m.links, starters: [], row: rows[0] || null, member: true }; }   /* patch PORTALTEAM: a member signs in with a code, then picks their own password */
  const live = new Set((await dbGet('gc_portal', 'select=token,project_id&revoked=eq.false&token=' + inq(m.links))).map(function(x){ return s(x.project_id); }));
  const names = [];
  const custs = arr(data.customers);
  liveProjects(data).forEach(function(p){
    if (!live.has(s(p.id))) return;
    const c = CREC().sure(custs, p) || {};
    const sw = require('./_lib/greetname.js').G.starter(p, custs);   /* patch COSTARTER: the company word (new) + the first name (as before) */
    [starterOf(sw.word), starterOf(sw.legacy || c.firstName || p.clientFirstName || p.client || c.name)].forEach(function(st){ if (st && names.indexOf(st) < 0) names.push(st); });
  });
  /* a customer with an e-mail AND a phone has one login: their own password is kept under each of them */
  const rows = await dbGet('gc_portal_login', 'select=login,pw_hash,changed&login=' + eq(id.key));
  return { links: m.links, starters: names, row: rows[0] || null, m: m };
}
async function subPasswordLogin(data, email, password){
  /* the bid-site account (Supabase); the portal opens only for a sub linked to the CRM with an active link */
  let ok = false;
  try {
    const r = await fetch(sbUrl() + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: password }) });
    ok = r.ok;
  } catch (e) { ok = false; }
  if (!ok) return null;
  return subPortalAfterPassword(data, email);   /* patch SUBPEND: the rest (CRM sub, link) is shared with the pending session's upgrade — below */
}
async function passwordSignin(body, ip){
  const id = identOf(body.email || body.who), password = String(body.password || '').trim();
  if (!id || !password) throw Fail(400, 'Enter your e-mail (or mobile number) and password.');
  const email = id.kind === 'email' ? id.value : '';
  const keys = ['e:' + hmac(id.key), 'ip:' + hmac(ip)];
  const t0 = Date.now();
  /* patch PWNOLOCK (owner 11/13: "don't have a 'if they miss password wait 15 minutes' — give them as many times as they want"): no lock-out.
     Wrong passwords only slow the next answer a little (up to 3 s, per e-mail / number), so a person can keep trying as often as they like
     while a password-guessing robot is slowed down. A robot hammering from one address still meets the 'pw' cap (300 tries / 10 min). */
  const data = await crmData(true);
  const cl = await customerLogin(data, id);
  if (cl) {
    if (cl.row && cl.row.pw_hash && pwOk(password, cl.row.pw_hash)) {
      await lockClear(keys);
      return { ok: true, kind: 'customer', starter: !cl.row.changed, mustChange: false, session: await sessionCreate('customer', hmac(id.key), null, cl.links, body.app === true ? APP_DAYS : 0) };
    }
  }
  if (email) {   /* patch SUBPEND: the sub's own (bid-site) password is checked too when the e-mail is also a customer's with a saved password (was skipped → "don't match") */
    const sp = await subPasswordLogin(data, email, String(body.password || ''));   /* patch PORTALTEAM: a team member → their company's portal; a removed one → 403 */
    if (sp && sp.noPortal && sp.prof && sp.prof.role === 'supplier') {   /* patch SUPPORTAL (owner 11/24, ABC's Tom: "it says I'm not turned on yet"): the partner portal is for subs; a
         supplier's jobs to quote, POs and bills are on the bid site — the password was right, so say where to go (was "not turned on yet") */
      await padTo(t0);
      throw Fail(403, lang(sp.prof.lang) === 'es'
        ? 'Su cuenta es de proveedor — entre en bids.grayco-cs.com con este mismo correo y contraseña. Ahí están los trabajos para cotizar, sus órdenes de compra y sus facturas.'
        : 'Your account is a supplier account — sign in at bids.grayco-cs.com with this same e-mail and password. Jobs to quote, your POs and your bills are there.', { supplier: true, bids: BIDS_DEFAULT });
    }
    if (sp && sp.noPortal) {
      const pend = await pendStart(sp.prof, id, keys);   /* patch SUBPEND: signed up, not approved / not linked yet → the limited "waiting for approval" session (was 403) */
      if (pend) return pend;
      await padTo(t0); throw Fail(403, 'Your GrayCo Portal is not turned on yet. Call GrayCo ' + OFFICE_PHONE + '.');
    }
    if (sp) { await lockClear(keys); return { ok: true, kind: 'partner', lang: lang(sp.sub.lang), session: await sessionCreate('partner', hmac(id.key), s(sp.sub.id), sp.links) }; }
  }
  /* patch FIRSTCODE (12/24: a stranger who knew a customer's e-mail and first name could sign in before them, pick the password, see the job
     and sign). The starting password (first name / the company's first word) opens NOTHING: it only sends the "Forgot password" code to the
     e-mail / mobile on the job, at most 5 codes an hour (until they have their own password). As many tries as they want (owner 11/13). Whatever was typed —
     right, wrong, unknown, or an account with its own password — a word that looks like a starting password gets the same answer. */
  const word = starterOf(password), looks = !!word && low(password).replace(/\s+/g, '') === word && (word.length < 8 || !/\d/.test(word));
  const st = looks ? await askState('s|' + id.key + '|' + word) : '';   /* patch CODEDAY: counted for this word; another word starts its own count */
  if (looks && cl && !cl.member && !(cl.row && cl.row.pw_hash) && cl.starters.indexOf(word) > -1) {
    if (st === 'day') officeNoMore(id, cl.m && cl.m.name); else if (!st) await codeSend(id, cl.m, ip, body.lang);
  }
  const fails = await failCount(keys);
  if (looks) { await evenPace(t0); await sleep(Math.min(1700, Math.max(0, fails - 5) * 250)); } else await padTo(t0, Math.min(3000, Math.max(0, fails - 5) * 250));
  if (looks) return Object.assign({}, st ? NOT_SENT[st] : FIRST_SAY);
  throw Fail(401, BADLOGIN);
}
const FIRST_SAY = { ok: true, step: 'code', help: 'No code after a few minutes? Open the link we sent you, or call the office: ' + OFFICE_PHONE + '.',
  error: 'First time here? If that is right, we just sent a 6-digit code to the e-mail or mobile on your job — tap "Forgot password?" if you do not see where to type it. If not, that e-mail and password don\'t match: try again.' };   /* error: a page left open from before this change shows it */
/* patch PORTALREVIEW: the "set your own password first" session (a starter sign-in) — c-password only. patch FIRSTCODE: a new kind, given only
   after the 6-digit code; a 'pwchange' one from before (first name, no code) opens nothing any more → sign in again */
const PWCHANGE = 'pwfirst', CUST_KINDS = 'customer,handoff,pwfirst,pwchange';
/* the e-mails and mobiles on these jobs: 'e:…' / 'p:…' */
function custKeys(data, pids){
  const keys = [], custs = arr(data.customers);
  liveProjects(data).filter(function(p){ return pids.indexOf(s(p.id)) > -1; }).forEach(function(p){
    const c = CREC().sure(custs, p) || {};
    [p.clientEmail, p.email, c.email].map(low).filter(okEmail).forEach(function(e){ if (keys.indexOf('e:' + e) < 0) keys.push('e:' + e); });
    [p.clientPhone, p.phone, c.phone].map(phone10).filter(Boolean).forEach(function(x){ if (keys.indexOf('p:' + x) < 0) keys.push('p:' + x); });
  });
  return keys;
}
/* patch FIRSTCODE: a password was set or reset → every other open sign-in of those logins ends (browsers, installed apps, app hand-overs).
   A phone that opened the personal link has no login on it and stays. */
async function endSessions(keys, keepId){
  if (keys.length) await dbPatch('gc_portal_session', 'revoked=eq.false&kind=in.(' + CUST_KINDS + ')&ident=' + inq(keys.map(hmac)) + (keepId ? '&id=neq.' + encodeURIComponent(keepId) : ''), { revoked: true });
}
async function pwChangeSession(token){
  if (!TOKEN_RE.test(s(token))) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&id=' + eq(sha(token))))[0];
  if (!row || row.kind !== PWCHANGE || row.revoked === true || Date.parse(row.expires_at) < Date.now()) return null;
  const links = (Array.isArray(row.links) ? row.links : []).map(String).filter(function(t){ return TOKEN_RE.test(t); });
  if (!links.length) return null;
  const live = await dbGet('gc_portal', 'select=token,project_id&revoked=eq.false&token=' + inq(links));
  if (!live.length) return null;
  return { kind: 'customer', pwchange: true, pids: live.map(function(x){ return s(x.project_id); }), id: row.id, ident: row.ident || null };
}
/* the starting words GrayCo gave for these jobs (first name, the company's first word) — never accepted as the new password */
function startersFor(data, pids){
  const out = [], custs = arr(data && data.customers);
  liveProjects(data).filter(function(p){ return pids.indexOf(s(p.id)) > -1; }).forEach(function(p){
    const c = CREC().sure(custs, p) || {};
    let sw = {}; try { sw = require('./_lib/greetname.js').G.starter(p, custs) || {}; } catch (e) { sw = {}; }
    [sw.word, sw.legacy, c.firstName, p.clientFirstName, p.client, c.name].forEach(function(v){ const st = starterOf(v); if (st && out.indexOf(st) < 0) out.push(st); });
  });
  return out;
}
function isStarterPw(pw, starters){ const t = low(pw).replace(/[^a-z0-9]/g, ''); return !!t && starters.some(function(st){ return st.replace(/[^a-z0-9]/g, '') === t; }); }
async function customerPassword(event, body){
  const st0 = gcHeader(event, 'x-portal-session');
  const sess = (await sessionOf(st0)) || (await pwChangeSession(st0));   /* patch PORTALREVIEW */
  if (!sess || sess.kind !== 'customer') return null;
  if (!sess.pwchange) await addrNeedsCode(sess.id);   /* patch FIRSTCODE 2 */
  const pw = String(body.password || '');
  if (pw.length < 8) throw Fail(400, 'Use at least 8 characters.');
  const rows = await dbGet('gc_portal_session', 'select=ident&id=' + eq(sess.id));
  const data = await crmData(true);
  if (isStarterPw(pw, startersFor(data, sess.pids))) throw Fail(400, 'Pick a password that is not your first name (or your company\'s name).');   /* patch PORTALREVIEW */
  /* this customer's logins: the e-mail and the mobile number on their jobs (one password for both) */
  const keys = custKeys(data, sess.pids);
  if (!keys.some(function(k){ return hmac(k) === (rows[0] || {}).ident; })) {   /* patch PORTALTEAM: a team member's own e-mail / mobile */
    const tm = await teamMemberBySession(sess, 'customer');
    keys.length = 0; if (tm) TEAM().identOfMember(tm).forEach(function(k){ keys.push(k); });
    else { try { (await SUL().grantKeysForIdent(suDeps(), (rows[0] || {}).ident)).forEach(function(k){ keys.push(k); }); } catch (e) {} }   /* patch PORTALSIGNUP: a sign-up's own e-mail / mobile */
  }
  if (!keys.some(function(k){ return hmac(k) === (rows[0] || {}).ident; })) throw Fail(400, 'Sign in with your e-mail (or mobile number) and password first.');
  /* patch FIRSTCODE: one e-mail on the jobs = one person: their password is kept under the e-mail and the mobiles, as before. Two or more
     e-mails (a couple, an office with two people): each has their own; one that shares this login's present password changes with it. */
  const mine = keys.find(function(k){ return hmac(k) === rows[0].ident; }), had = await dbGet('gc_portal_login', 'select=login,pw_hash&login=' + inq(keys));
  const hashOf = function(k){ const r = had.find(function(x){ return x.login === k; }); return s(r && r.pw_hash); }, was = hashOf(mine);
  if (sess.pwchange && was) throw Fail(400, 'This login already has its own password. Sign in with it, or tap "Forgot password?".');
  const set = keys.filter(function(k){ return k === mine || keys.filter(function(x){ return /^e:/.test(x); }).length < 2 || (was && hashOf(k) === was); });
  const now = new Date().toISOString(), hash = pwHash(pw);
  await dbPost('gc_portal_login?on_conflict=login', set.map(function(k){ return { login: k, pw_hash: hash, changed: true, updated_at: now }; }), 'resolution=merge-duplicates,return=minimal');
  if (sess.pwchange) await dbPatch('gc_portal_session', 'id=' + eq(sess.id) + '&kind=eq.' + PWCHANGE, { kind: 'customer' });   /* patch PORTALREVIEW: now a normal sign-in */
  await endSessions(set, sess.id);
  if (!was) await firstSetUp(data, sess, mine, set, now);
  return { ok: true };
}

/* patch FIRSTCODE: a customer login was set up for the first time → a 🔔 in the CRM for the job's PM and the office (never a text, an e-mail or a
   phone push), and a line in the admins' list */
const FIRST_LOG = 'gc_portal_first_log';
async function firstSetUp(data, sess, login, logins, at){
  try {
    const C = require('./portal.js')._core, jobs = liveProjects(data).filter(function(p){ return sess.pids.indexOf(s(p.id)) > -1; }), p = jobs[0] || {}, to = C.officeEmails(data);
    jobs.forEach(function(j){ const pm = C.pmOf(data, j); if (pm && okEmail(low(pm.email))) to.push(low(pm.email)); });
    const ST = require('./_lib/stafftext.js');
    await ST.bell(to.filter(function(e, i, l){ return l.indexOf(e) === i; }), { kind: 'a_other', key: 'plogin:' + hmac(login).slice(0, 24) + ':' + at.slice(0, 10), title: '🔑 ' + (s(p.client) || 'A customer') + ' set up their portal sign-in',
      body: 'With ' + login.slice(2) + (jobs.length > 1 ? ' · ' + jobs.length + ' jobs' : p.name ? ' · ' + s(p.name) : '') + '. Not them? Tell an owner: the job\'s portal card resets it.', link: '/#job=' + encodeURIComponent(s(p.id)) });
    await ST._D.kvCas(FIRST_LOG, function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return arr(v).concat([{ at: at, logins: logins, how: sess.pwchange ? 'code' : 'signed-in' }]).slice(-3000); });
  } catch (e) { try { console.warn('[portal-access] first set-up notice', e.message); } catch (x) {} }
}
/* the admins' list (read only): customer logins that have a password, when it was first set, and whether a 6-digit code was used for it.
   'starter' = no code was used in the day before: the first name / company word (or the job address) was enough — worth a look. */
async function firstLogins(data){
  const L = (await dbGet('gc_portal_login', 'select=login,pw_hash,created_at,updated_at&changed=eq.true&pw_hash=not.is.null&order=created_at.desc&limit=1000')), by = {}, codes = {};
  L.forEach(function(r){ const g = by[r.pw_hash] = by[r.pw_hash] || { logins: [], at: r.created_at, changedAt: r.updated_at }; g.logins.push(s(r.login)); if (Date.parse(r.created_at) < Date.parse(g.at)) g.at = r.created_at; });
  for (let i = 0; i < L.length; i += 60) (await dbGet('gc_portal_code', 'select=ident,used_at&purpose=eq.signin&used_at=not.is.null&ident=' + inq(L.slice(i, i + 60).map(function(r){ return hmac(r.login); })))).forEach(function(c){ (codes[c.ident] = codes[c.ident] || []).push(Date.parse(c.used_at)); });
  let log = []; try { log = arr(await require('./_lib/stafftext.js')._D.kvGet(FIRST_LOG)); } catch (e) {}
  const jobs = liveProjects(data), kOf = jobs.map(function(p){ return custKeys(data, [s(p.id)]); });
  const rows = Object.keys(by).map(function(h){
    const g = by[h], mine = jobs.filter(function(p, i){ return kOf[i].some(function(k){ return g.logins.indexOf(k) > -1; }); }), t = Date.parse(g.at);
    const coded = log.some(function(x){ return x && x.how === 'code' && arr(x.logins).some(function(k){ return g.logins.indexOf(k) > -1; }); }) || g.logins.some(function(k){ return (codes[hmac(k)] || []).some(function(u){ return u <= t + 60e3 && u > t - 86400e3; }); });
    return { at: g.at, changedAt: g.changedAt, logins: g.logins.map(function(k){ return k.slice(2); }), customer: s((mine[0] || {}).client), jobs: mine.slice(0, 6).map(function(p){ return s(p.name || p.address); }), how: coded ? 'code' : 'starter' };
  }).filter(function(r){ return r.customer; });   /* not on a job = a sign-up or a team member: they never had a starting password */
  return { ok: true, rows: rows.sort(function(a, b){ return (a.how === 'starter' ? 0 : 1) - (b.how === 'starter' ? 0 : 1) || s(b.at).localeCompare(s(a.at)); }) };
}

/* ═══ patch SUBPEND (owner 11/13: "John signed up and then it wouldn't let him enter with the password he just made — make sure that
   doesn't happen") ══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   A sub who signed up (sub portal or bid site) and is not approved yet — or approved but whose portal link is not made yet — signs in
   with that password to a LIMITED session: kind 'pending', tied to their bid-site profile (sp_rows users id, in sub_id; no links).
   It can only: whoami · pend-me (their own sign-up status, contact details and papers checklist, plus a 2-hour papers token for
   subportal.js signup-upload / signup-papers — u/<their id>/ and their own subdocs only) · pend-contact (their own contact details)
   · signout. Never a CRM job, invoice, pay or another sub: sessionOf() does not know this kind, so every c- / p- / s- door stays shut
   (p- answers 403 "waiting for approval"). On every whoami / pend-me the approval is checked: approved (✅ Approvals or Subs → Bid site
   requests) → the same row becomes their partner session (link made by itself, as at sign-in) — no second sign-in. Denied (s-bids-approve
   approve:false, or the bid site's Deny removed the profile) → "Your sign-up was not approved — call GrayCo". */
const PEND_DENIED = { en: 'Your sign-up was not approved — call GrayCo ' + OFFICE_PHONE + '.', es: 'Su registro no fue aprobado — llame a GrayCo ' + OFFICE_PHONE + '.' };
const PEND_WAIT = { en: 'GrayCo is still reviewing your sign-up. You get an e-mail when you are approved. Questions? Call ' + OFFICE_PHONE + '.', es: 'GrayCo todavía está revisando su registro. Recibirá un correo cuando esté aprobado. ¿Preguntas? Llame al ' + OFFICE_PHONE + '.' };
/* 'pending' | 'denied' | 'off' (approved once, then GrayCo turned the bid site off — the old answer stands) */
function pendStateOf(prof){
  if (!prof || prof.role !== 'sub') return 'denied';
  if (prof.bidsRevoked === true && prof.approved !== true) return prof.bidsApprovedAt ? 'off' : 'denied';
  return 'pending';
}
async function pendStart(prof, id, keys){
  if (!prof || prof.role !== 'sub' || !okId(prof.id) || !okEmail(low(prof.email)) || 'e:' + low(prof.email) !== id.key) return null;
  const st = pendStateOf(prof);
  if (st === 'off') return null;
  if (st === 'denied') throw Fail(403, PEND_DENIED[lang(prof.lang)], { denied: true });
  await lockClear(keys);
  return { ok: true, kind: 'pending', lang: lang(prof.lang), session: await sessionCreate('pending', hmac(id.key), s(prof.id), [], SUB_DAYS) };
}
async function pendRow(event){
  const tok = s(gcHeader(event, 'x-portal-session'));
  if (!TOKEN_RE.test(tok)) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&kind=eq.pending&id=' + eq(sha(tok))))[0];
  if (!row || row.kind !== 'pending' || row.revoked === true || Date.parse(row.expires_at) < Date.now() || !okId(row.sub_id)) return null;
  return row;
}
/* their profile (sp_rows users) — only while it is still the same e-mail the session was opened with */
async function pendProfile(row){
  const r = (await dbGet('sp_rows', 'select=key,id,data&collection=eq.users&id=' + eq(row.sub_id)))[0];
  const prof = r && r.data;
  if (!prof || !okEmail(low(prof.email)) || hmac('e:' + low(prof.email)) !== s(row.ident)) return null;
  return { key: r.key, id: s(r.id), prof: prof };
}
/* approved now? → this same session becomes their partner session (subPasswordLogin's own rule, after the password it already had) */
async function pendUpgrade(row, prof){
  if (pendStateOf(prof) !== 'pending') return null;
  const sub = await subPortalAfterPassword(await crmData(prof.approved === true), low(prof.email));   /* just approved: a fresh read */
  if (!sub || sub.noPortal) return null;
  const done = await dbPatch('gc_portal_session', 'kind=eq.pending&id=' + eq(row.id), { kind: 'partner', sub_id: s(sub.sub.id), links: sub.links,
    expires_at: new Date(Date.now() + SUB_DAYS * 86400e3).toISOString(), last_seen_at: new Date().toISOString() }, true);
  return Array.isArray(done) && done.length ? { ok: true, kind: 'partner', lang: lang(sub.sub.lang || prof.lang), upgraded: true } : null;
}
/* the password was right: the CRM sub + link (subPasswordLogin's part after the password check) */
async function subPortalAfterPassword(data, email){
  let crmId = '', prof = null;
  try { const rows = await dbGet('sp_rows', 'select=data&collection=eq.users&email=' + eq(email)); prof = rows[0] && rows[0].data; if (prof && prof.role === 'sub') crmId = s(prof.crmSubId); } catch (e) {}
  if (prof && SVF().svUnconfirmed(prof)) throw Fail(403, SVF().SV_MSG, { unconfirmed: true });   /* SIGNUPVERIFY: nothing (no portal, no pending page) until the e-mail is confirmed */
  { let gh = null; try { gh = await GONE().hit({ profileId: prof && prof.id, authUserId: prof && prof.authUserId, email: email, createdAt: prof ? s(prof.createdAt) || '0' : '' }); } catch (e) { gh = null; }
    if (gh) throw Fail(401, BADLOGIN); }   /* patch SUBSEC: a removed account — the same answer as a wrong password */
  { const tm = await teamPartnerMatch(data, { kind: 'email', value: low(email), key: 'e:' + low(email) }); if (tm) return { sub: tm.sub, links: tm.links }; }   /* patch PORTALTEAM: a team member → their company */
  if (prof && prof.role === 'sub' && await teamPrimaryOff({ kind: 'email', value: low(email) }, function(m){ return s(m.company) === 'sp:' + s(prof.id); })) throw Fail(403, TEAM_OFF);   /* patch PORTALTEAM */
  let sub = (crmId ? subById(data, crmId) : null) || crmSubOf(data, prof) || crmSubs(data).find(function(r){ return low(r.email) === email; }) || null;   /* patch SUBSYNC: + the merged / matched CRM sub */
  const approved = !!bidOnlySub(prof);
  if (!sub && approved) sub = bidOnlySub(prof);   /* BIDONLY: approved on the bid site, not in the CRM yet */
  if (!sub && !prof) { try { const tr = await TEAM().find({ kind: 'email', value: low(email) });   /* patch PORTALTEAM */
    if (tr.some(function(m){ return m.kind === 'sub' && m.primary !== true && m.status === 'verify'; })) throw Fail(403, TEAM_VERIFY);   /* SECURITY: not confirmed = no access */
    if (tr.some(function(m){ return m.kind === 'sub' && m.status === 'removed'; })) throw Fail(403, TEAM_OFF); } catch (e) { if (e && e.status === 403) throw e; } }
  if (!sub) return { noPortal: true, prof: prof };   /* not approved yet → the caller opens the pending session */
  let link = await subLinkActive(sub.id);
  if (!link && approved) { try { link = await subLinkCreate(sub.id, sub.name, 'bid site approval (automatic)'); } catch (e) { link = null; } }   /* BIDONLY: approval turns their portal on */
  if (!link) return { noPortal: true, prof: prof };
  return { sub: sub, links: [link.token] };
}
function pendMe(prof){
  return { name: clip(prof.name, 80), company: clip(prof.company, 120), email: low(prof.email), phone: clip(prof.phone, 40), contactTitle: clip(prof.contactTitle, 80),
    businessCity: clip(prof.businessCity, 80), businessState: clip(prof.businessState, 2), trades: (Array.isArray(prof.trades) ? prof.trades : []).map(function(x){ return clip(x, 60); }).filter(Boolean).slice(0, 30),
    createdAt: s(prof.createdAt).slice(0, 10), lang: lang(prof.lang) };
}
/* → a reply object, or null (not a pending session: the caller answers "not active") */
async function pendAction(event, action, body){
  const row = await pendRow(event); if (!row) return null;
  const P = await pendProfile(row);
  if (!P) return { ok: true, kind: 'pending', state: 'denied', message: PEND_DENIED.en };   /* the bid site's Deny removed the profile */
  { let gh = null; try { gh = await GONE().hit({ profileId: P.id, email: low(P.prof.email), createdAt: s(P.prof.createdAt) || '0' }); } catch (e) { gh = null; }
    if (gh) { dbPatch('gc_portal_session', 'id=' + eq(row.id), { revoked: true }).catch(function(){}); return { ok: true, kind: 'pending', state: 'denied', message: PEND_DENIED.en }; } }   /* patch SUBSEC */
  const st = pendStateOf(P.prof), L = lang(P.prof.lang);
  if (st !== 'pending') return { ok: true, kind: 'pending', state: 'denied', lang: L, message: PEND_DENIED[L] };
  const up = await pendUpgrade(row, P.prof);
  if (up) return up;
  touchSession(Object.assign({}, row, { kind: 'partner' }));   /* slides like a sub's device session (SUB_DAYS) */
  if (action === 'whoami') return { ok: true, kind: 'pending', state: 'pending', lang: L };
  if (action === 'pend-contact') {
    const c = (body.contact && typeof body.contact === 'object') ? body.contact : {};
    const put = {};
    [['name', 80], ['company', 120], ['phone', 40], ['contactTitle', 80], ['businessCity', 80]].forEach(function(f){ if (c[f[0]] != null) put[f[0]] = clip(c[f[0]], f[1]); });
    if (c.businessState != null) { const v = s(c.businessState).toUpperCase(); if (v && !/^[A-Z]{2}$/.test(v)) throw Fail(400, L === 'es' ? 'Use el estado de 2 letras (TN, MS, AR …).' : 'Use the 2-letter state (TN, MS, AR …).'); put.businessState = v; }
    if (c.lang != null) put.lang = s(c.lang) === 'es' ? 'es' : 'en';
    if ((put.name !== undefined && !put.name) || (put.company !== undefined && !put.company)) throw Fail(400, L === 'es' ? 'Escriba su nombre y el de su compañía.' : 'Your name and company name are needed.');
    const prof = Object.assign({}, P.prof, put, { contactUpdatedAt: new Date().toISOString() });
    await dbPost('sp_rows?on_conflict=key', [{ key: P.key, collection: 'users', id: P.id, user_id: P.id, email: low(prof.email), data: prof, updated_at: new Date().toISOString(), updated_by: low(prof.email) }], 'resolution=merge-duplicates,return=minimal');
    return { ok: true, kind: 'pending', state: 'pending', me: pendMe(prof) };
  }
  if (action === 'pend-bids') {   /* patch PORTALOPEN: the jobs they may bid on now (invited / open public) → the bid site, signed in (one-time link, nothing e-mailed) */
    const who = bidWho(P.prof); if (!who.mayBid) throw Fail(403, PEND_WAIT[L]);
    let n = 0; try { n = Object.keys((await HUB().subScope(who)).jobs || {}).length; } catch (e) { n = 0; }
    if (body.open !== true) return { ok: true, kind: 'pending', state: 'pending', jobs: n };
    return { ok: true, kind: 'pending', state: 'pending', jobs: n, url: await bidsMagicUrl(P.prof, L === 'es') };
  }
  if (action === 'pend-me') {
    const pap = (await withPapers([{ id: P.id, claimed: P.prof.papersClaimed }]))[0].papers;
    return { ok: true, kind: 'pending', state: 'pending', lang: L, me: pendMe(P.prof), papers: pap, message: PEND_WAIT[L],
      paperToken: require('./subportal.js')._papers.paperToken(P.id) };   /* their own papers only (u/<id>/, subdocs <id>), 2 hours */
  }
  throw Fail(400, 'Bad request');
}
/* ═══ end patch SUBPEND (server) ═══ */

/* ── opening a link: which portal, and the new-phone check for subs ─────────── */
async function deviceOk(link, devToken){
  if (!TOKEN_RE.test(s(devToken))) return false;
  const rows = await dbGet('gc_sub_device', 'select=id,verified_at,link_token&id=' + eq(sha(devToken)));
  const d = rows[0];
  return !!(d && d.verified_at && d.link_token === link.token);
}
function deviceCheckNeeded(data, sub){
  const mode = low(settingsOf(data).deviceCode || 'auto');
  if (mode === 'off') return false;
  /* the code needs a way to reach the sub: text (not connected yet) or e-mail on file + e-mail set up */
  return textReady() || (okEmail(sub.email) && !!s(process.env.RESEND_API_KEY) && !mailOff());
}
async function openLink(event){
  const token = s(gcHeader(event, 'x-portal-token'));
  if (!TOKEN_RE.test(token)) return null;
  const c = await custLinkRow(token);
  if (c) return { ok: true, kind: 'customer' };
  const l = await subLinkRow(token);
  if (!l) return null;
  const sure = await subSure(await crmData(false), l.sub_id);   /* patch SUBSESS */
  const data = sure.data, sub = sure.sub;
  if (!sub) return null;
  if (deviceCheckNeeded(data, sub) && !(await deviceOk(l, gcHeader(event, 'x-portal-device')))) {
    return { ok: true, kind: 'partner', need: 'device', to: maskEmail(sub.email), lang: lang(sub.lang) };
  }
  if (!l.last_viewed_at || Date.now() - Date.parse(l.last_viewed_at) > 10 * 60e3) dbPatch('gc_sub_link', 'token=' + eq(token), { last_viewed_at: new Date().toISOString() }).catch(function(){});
  return { ok: true, kind: 'partner', lang: lang(sub.lang), session: await sessionCreate('partner', null, s(sub.id), [token]) };
}
async function deviceStart(event){
  const token = s(gcHeader(event, 'x-portal-token'));
  const l = TOKEN_RE.test(token) ? await subLinkRow(token) : null;
  if (!l) return null;
  const data = await crmData(false);
  const sub = await subResolve(data, l.sub_id); if (!sub) return null;
  const key = 'd:' + token;
  if (!(await PW.codeTake([sub.email, sub.phone])).ok) return { ok: true, sent: false, noMore: 'day', to: maskEmail(sub.email) };   /* patch PERSONWALL: 3 an hour, 5 a day; the newest code keeps working */
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0'), rid = newId('C');
  await dbPost('gc_portal_code', { id: rid, purpose: 'device', ident: hmac(key), code_hash: hmac(rid + ':' + code), link_token: token, sub_id: s(sub.id),
    expires_at: new Date(Date.now() + CODE_MIN * 60e3).toISOString(), tries: 0 });
  const L = MAIL[lang(sub.lang)];
  /* patch LATECODE: the cell on their record by GrayCo text (STOP / limits in _lib/codetext.js) AND the e-mail, as the screen says */
  let texted = false; try { texted = (await require('./_lib/codetext.js').sendCode(sub.phone, code, { lang: lang(sub.lang), min: CODE_MIN })).ok; } catch (e) { texted = false; }
  if (okEmail(low(sub.email)) || !texted) await require('./_lib/mailguard.js').codeSend(() => require('./_lib/custquiet.js').run('reply', () => sendMail(sub.email, L.codeSubj, mailHtml(L.codeHead, L.codeBody, code), { kind: 'portal', subId: s(sub.id) })));   /* patch SUBREPLY */   /* patch RESETMAIL */
  return { ok: true, sent: true, to: maskEmail(sub.email) };
}
async function deviceVerify(event, body){
  const token = s(gcHeader(event, 'x-portal-token'));
  const l = TOKEN_RE.test(token) ? await subLinkRow(token) : null;
  if (!l) return null;
  const row = await codeCheck('d:' + token, body.code, 'device');
  if (!row) throw Fail(401, 'That code is not right or has run out. Ask for a new one.');
  const dev = newToken();
  await dbPost('gc_sub_device', { id: sha(dev), link_token: token, sub_id: l.sub_id, verified_at: new Date().toISOString(), label: clip(gcHeader(event, 'user-agent'), 120) });
  return { ok: true, device: dev, kind: 'partner', session: await sessionCreate('partner', null, s(l.sub_id), [token]) };
}

/* ═══ THE SUB PORTAL ════════════════════════════════════════════════════════
   Whitelist only. A sub never gets GrayCo's prices, margins, the job's contract, other subs, or the
   customer's phone / e-mail (unless the PM turned on "sub may see the customer" for that job). */
async function partnerCtx(sess){
  const sure = await subSure(await crmData(false), sess.sub_id);   /* patch SUBSESS */
  const data = sure.data, sub = sure.sub;
  if (!sub) throw Fail(404, NOT_ACTIVE);
  const scopes = await dbGet('gc_sub_scope', 'select=*&sub_id=' + eq(sub.id) + '&status=in.(published,accepted,question)');
  const scopePids = new Set(scopes.map(function(x){ return s(x.project_id); }));
  try { (await SSG().pendingPids(sub.id)).forEach(function(pid){ scopePids.add(pid); }); } catch (e) {}   /* patch SUBPAPERS: a job with a paper waiting for their signature is in their portal (like a scope; a Removed row still takes it off) */
  const schedPids = schedSubPids(data, sub);   /* patch SCHEDSUB (owner 12/4): a sub scheduled on a job sees it in their portal */
  const selfPids = await selfPidsOf(sub);   /* patch SUBSCHED2: jobs the sub put themselves on (➕ job not listed) — the address-only view */
  const jobs = liveProjects(data).filter(function(p){
    return subOnJob(p, sub, scopePids) || staffJob(p, sub) || schedOnJob(p, sub, schedPids) || (selfPids.has(s(p.id)) && SJ().activeJob(p));   /* patch SUP1099 · patch SUBJOBS: subOnJob (a Removed row takes the job off) */
  }).map(function(p){ const o = selfPids.has(s(p.id)) && !subOnJob(p, sub, scopePids) && !staffJob(p, sub) ? SJ().subView(SS().job(p), sub) : SS().job(p); o.name = NC().title(p, o, rowFor(p, sub), sub); return o; });   /* patch SUBNOCUST: "<address> · <scope / trade>" — never the customer's name */
  const custList = NC().list(liveProjects(data).filter(function(p){ return jobs.some(function(j){ return s(j.id) === s(p.id); }); }), [sub.name, sub.company, sub.contact].concat((Array.isArray(data.users) ? data.users : []).map(function(u){ return u && u.name; })));   /* patch SUBPORTAL3: the job's name / address as a sub sees them — never the carrier or a claim number */   /* patch SUBSCHED2: self-added → no customer, no other subs */
  return { data: data, sub: sub, jobs: jobs, scopes: scopes, custList: custList };
}
/* patch SUBSCHED2: "➕ I'm working at a job not listed" (_lib/subselfjob.js) — the jobs a sub added themselves to (cached 15 s per instance) */
function SJ(){ return require('./_lib/subselfjob.js'); }
let sjCache = null;
async function sjStore(force){ if (!force && sjCache && Date.now() - sjCache.at < 15e3) return sjCache.v; let v = null; try { v = await x10Lib().kvGet(SJ().KEY); } catch (e) { v = sjCache ? sjCache.v : null; } sjCache = { at: Date.now(), v: v }; return v; }
async function selfPidsOf(sub){ try { return SJ().attachedPids(await sjStore(false), subIdsOf(sub)); } catch (e) { return new Set(); } }
function sjBell(emails, o){ return require('./_lib/stafftext.js').bell(emails, o); }
function sjDeps(ctx){
  return { today: todayCentral, Fail: Fail, data: ctx.data, projects: function(){ return liveProjects(ctx.data); }, bell: sjBell, addEvent: addEvent,
    kv: { kvGet: function(k){ return x10Lib().kvGet(k); }, kvCas: function(k, f){ sjCache = null; return x10Lib().kvCas(k, f); } },
    card: function(c){ return require('./_lib/apprinbox.js').addCard(c); },
    ctxAddJob: function(c, p){ if (!c.jobs.some(function(j){ return s(j.id) === s(p.id); })) c.jobs.push(SJ().subView(SS().job(p), c.sub)); },
    schedSave: function(c, pid, f){ return SSCH().partner(c, Object.assign({ projectId: pid, op: 'save', lang: 'en' }, f), schedDeps(c.data)).then(function(r){ return r && r.entry; }); } };
}
function sjStaffDeps(data){
  return { today: todayCentral, Fail: Fail, data: data, projects: function(){ return liveProjects(data); }, bell: sjBell, addEvent: addEvent, subOf: function(id){ return subById(data, id); },
    kv: { kvGet: function(k){ return x10Lib().kvGet(k); }, kvCas: function(k, f){ sjCache = null; return x10Lib().kvCas(k, f); } },
    resolveCard: function(k, st, why, by){ return require('./_lib/apprinbox.js').resolveCard(k, st, why, by); },
    placeSave: function(sub, p, f){ const c = { data: data, sub: sub, jobs: [SJ().subView(SS().job(p), sub)], scopes: [] }; return SSCH().partner(c, Object.assign({ projectId: s(p.id), op: 'save', lang: 'en' }, f), schedDeps(data)).then(function(r){ return r && r.entry; }); },
    cancelEntry: async function(id, me){ let key = ''; const now = new Date().toISOString();
      await x10Lib().kvCas(SSCH().KEY, function(v){ const e = v && v.list && v.list[id]; if (!e || e.status !== 'active') return undefined; e.status = 'cancelled'; e.cancelledAt = now; e.removedBy = me; e.prop = null; key = s(e.cardKey); e.cardKey = ''; e.v = (Number(e.v) || 1) + 1; return v; });
      if (key) { try { await require('./_lib/apprinbox.js').resolveCard(key, 'done', 'sub removed from the job', me); } catch (e) {} } } };
}
exports._selfjobStaff = async function(body, who, me){ return SJ().staff(body, who, me, sjStaffDeps(await crmData(true))); };
function rowFor(p, sub){ return arr(p.subs).find(function(r){ return rowIsSub(r, sub) && rowLive(r); }) || arr(p.subs).find(function(r){ return rowIsSub(r, sub); }) || {}; }   /* patch SUBJOBS: the live row first */
/* patch SUBJOBS (owner 12/3: add / remove a sub from a job on the sub's profile): a job's sub row that was taken off ("Remove from
   job") is archived, never deleted: status 'Removed' + removedAt / removedBy. Such a row (or a rejected / declined bid) does not put
   the job in the sub's portal; a scope sent on the job does, unless the sub's only rows on the job are Removed (the signed papers
   stay in records; GrayCo still sees them). */
function rowLive(r){ return !!r && !/reject|declin|^removed/i.test(s(r.status)) && !s(r.removedAt) && r.deleted !== true; }
function rowGone(r){ return !!r && (/^removed/i.test(s(r.status)) || !!s(r.removedAt)); }
/* patch SCHEDSUB (owner 12/4: "when a sub is scheduled on a job that goes to his sub portal"): a live, posted schedule row that names
   this sub (by id or the same sub-matching as the job's sub list) puts that job in their portal — unless they were Removed from the job. */
function schedSubPids(data, sub){
  const out = new Set();
  arr(data && data.schedule).forEach(function(x){
    if (!x || x.deleted === true || x.private === true || x.scope === 'personal' || x.tentative === true || x.scope === 'tentative' || !s(x.pid)) return;
    if (s(x.subId) === s(sub.id) || rowIsSub({ name: x.vendor || x.sub || x.assignee }, sub)) out.add(s(x.pid));
  });
  return out;
}
function schedOnJob(p, sub, schedPids){
  if (!schedPids || !schedPids.has(s(p && p.id))) return false;
  const mine = arr(p && p.subs).filter(function(r){ return rowIsSub(r, sub); });
  return !(mine.length && mine.every(rowGone));
}
function subOnJob(p, sub, scopePids){
  const mine = arr(p && p.subs).filter(function(r){ return rowIsSub(r, sub); });
  if (mine.some(rowLive)) return true;
  if (mine.length && mine.every(rowGone)) return false;
  return !!(scopePids && scopePids.has(s(p && p.id)));
}
/* the read-only previews a staff member opens from the CRM: only these actions run (nothing is signed, sent, uploaded, paid,
   marked read or logged as the sub / customer) */
const PREVIEW_READ = ['p-home', 'p-job', 'p-msgs', 'p-photos', 'p-photo-state', 'p-bidjobs', 'p-score', 'p-avail', 'p-sched', 'p-paper-file', 'p-invoice-pdf', 'p-db'];
const CPREVIEW_READ = ['c-jobs', 'c-msgs'];
const PREVIEW_MIN = 15;
function previewAllowed(action, body){
  if (PREVIEW_READ.indexOf(action) < 0) return false;
  if (action === 'p-sched' && s(body && body.op) && s(body && body.op) !== 'list') return false;
  if (action === 'p-db' && !/^(list|get|file)?$/.test(s(body && body.op))) return false;   /* patch DAVIS */
  return true;
}
function cPreviewAllowed(action){ return CPREVIEW_READ.indexOf(action) > -1; }
/* patch PORTALFIX2: each job on the customer's job switcher carries toSign (papers waiting for their signature — portal-sign.js) */
async function withToSign(r){
  try { if (r && Array.isArray(r.jobs) && r.jobs.length) { const ts = await require('./portal-sign.js')._ps.toSignCounts(r.jobs.map(function(j){ return s(j.id); })); r.jobs.forEach(function(j){ j.toSign = ts[s(j.id)] || 0; }); } } catch (e) {}
  return r;
}
async function previewOf(token, kind){
  if (!TOKEN_RE.test(s(token))) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&kind=eq.' + (kind || 'preview') + '&id=' + eq(sha(token))))[0];
  if (!row || row.revoked === true || Date.parse(row.expires_at) < Date.now()) return null;
  if ((kind || 'preview') === 'preview') return s(row.sub_id) ? { kind: 'preview', sub_id: s(row.sub_id), id: row.id, preview: true } : null;
  const pids = (Array.isArray(row.links) ? row.links : []).map(String).filter(okId);
  return pids.length ? { kind: 'cpreview', pids: pids, id: row.id, preview: true } : null;
}
/* who may open them: admins, the office, PMs / APMs (and, for a customer, the job's estimator): by role, never by a name in code */
function staffUser(data, who){ return arr(data && data.users).find(function(x){ return x && low(x.email) === low(who && who.email); }) || null; }
function previewRole(data, who){
  if (!who || who.ok === false) return false;
  if (SR().isOfficeOrAdmin(who) || officeUser(data, who)) return true;
  const PE = require('./_lib/people.js');
  if (PE.isPm({ role: who.role, profile: who.profile }) || PE.isApm({ role: who.role, profile: who.profile })) return true;
  const u = staffUser(data, who);
  return !!(u && PE.isActive(u) && (PE.isPm(u) || PE.isApm(u)));
}
function custPreviewRole(data, who, p){
  if (previewRole(data, who)) return true;
  const u = staffUser(data, who); if (!u || !p) return false;
  const PE = require('./_lib/people.js'); if (!PE.isActive(u)) return false;
  const est = /estimat/i.test([u.role, u.profile, u.title].map(s).join(' ')) || /estimat/i.test(s(who.role) + ' ' + s(who.profile));
  const mine = [p.estimator, p.estimatorName, p.salesRep, p.createdBy].map(low).filter(Boolean);
  return est && mine.some(function(n){ return n === low(u.name) || n === low(u.email); });
}
function weekendCT(now){ const d = new Date(now || Date.now()).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }); return d === 'Sat' || d === 'Sun'; }

/* patch SUP1099 (owner 11/18: a 1099 superintendent — a GrayCo Field sign-in AND a sub portal account for his W-9, COI, agreement and
   invoices): the CRM links his staff record to a Subs record (staff1099: true, staffName). His sub portal then also lists the jobs where he
   is the job's superintendent, so he can invoice them; nothing else of the CRM is read for him here (the same sub view of a job). */
function staffJob(p, sub){
  if (!sub || sub.staff1099 !== true) return false;
  const who = [sub.staffName, sub.contact, sub.name].map(norm).filter(Boolean);
  return [p.superintendent, p.superName, p.super].some(function(n){ return typeof n === 'string' && who.indexOf(norm(n)) > -1; });
}
function invState(iv){
  const st = low(iv.status) || 'received';
  if (st === 'paid' || iv.paid === true) return 'paid';
  if (/reject|denied|declin/.test(st)) return 'declined';
  if (/^void|cancel/.test(st) || iv.deleted === true) return 'void';
  if (st === 'approved' || st === 'ready' || iv.approved === true) return 'approved';
  return 'submitted';
}
/* the sub pay rule is one rule: _lib/subpay.js, with the saved payroll calendar (a bill just in and not approved yet: the payday it can still make) */
function payCal(data){ return require('./_lib/subinv.js').calOf(data); }
function payDateFor(recv, data){ const d = ymd(recv) || require('./_lib/memday.js').day(); return require('./_lib/subinv.js').payRule(d, payCal(data)).payDate; }
/* patch PAYFULL: the payments that are on the bill (a voided one is not) */
function livePays(iv){ return arr(iv.payments).filter(function(p){ return p && !p.voided && !/^void/i.test(s(p.status)) && money(p.amount) > 0; }); }
function lastPay(iv){ const l = livePays(iv), p = l[l.length - 1] || {}; return { method: s(p.method).toLowerCase(), date: ymd(p.date) }; }
function partPay(iv){ const l = livePays(iv), p = lastPay(iv); return l.length ? { amount: money(l.reduce(function(t, x){ return t + money(x.amount); }, 0)), date: p.date, byCheck: p.method === 'check' } : null; }
async function partnerInvoices(ctx){
  const gone = deletedTest(ctx.data), seen = {};
  const list = arr(ctx.data.invs).concat(arr(ctx.data.invoices)).filter(function(iv){
    if (s(iv.type) !== 'sub' || gone('invs', iv.id) || seen[s(iv.id)]) return false;
    seen[s(iv.id)] = 1;
    const sid = s(iv.subId); return sid ? sid === s(ctx.sub.id) : rowIsSub({ name: iv.sub || iv.vendor }, ctx.sub);
  });
  const jobName = {}, cal = payCal(ctx.data), today = require('./_lib/memday.js').day(); ctx.jobs.forEach(function(p){ jobName[s(p.id)] = s(p.name); });
  const out = list.map(function(iv){
    const st = invState(iv);
    return { id: s(iv.id), pid: s(iv.pid), job: jobName[s(iv.pid)] || '', number: s(iv.invNum), po: s(iv.po), amount: money(iv.amt),
      made: iv.madeIn === 'sub-portal', file: /^SPI_E/.test(s(iv.id)) && arr(iv.files).length > 0,   /* patch SUBINVMAKE */
      placed: s(iv.schedId) && !iv.ownBill ? true : undefined,   /* patch SUBONCE: made by the office from the schedule, their own bill is not in yet */
      state: st, submitted: ymd(iv.recvDate || iv.date), approved: ymd(iv.approvedDate || iv.approvedAt),
      payDate: st === 'approved' || st === 'submitted' ? require('./_lib/subinv.js').expectDate(iv, cal, today, st === 'approved') : '', paidDate: st === 'paid' ? ymd(iv.paidDate || iv.date) : '', byCheck: st === 'paid' && lastPay(iv).method === 'check', part: st === 'paid' ? null : partPay(iv) };   /* patch PAYFULL: paid by check · a part that is paid already */
  }).filter(function(x){ return x.state !== 'void'; }).filter(function(x, i, l){   /* patch SUBONCE: their one bill on two of ours shows once, the full amount, as far along as the slower one */
    const of = function(y){ const v = list.find(function(iv){ return s(iv.id) === y.id; }); return s(v && v.schedId) && s(v.ownBill && v.ownBill.id); }, k = of(x), f = k && l.slice(0, i).find(function(y){ return of(y) === k; }); if (!f) return true;
    f.amount = money(f.amount + x.amount);
    const at = function(y){ return y.state === 'paid' ? 2 : y.state === 'approved' ? 1 : 0; }; if (at(x) < at(f)) ['state', 'approved', 'payDate', 'paidDate'].forEach(function(z){ f[z] = x[z]; }); return false; });
  /* sent from the portal, not filed by the CRM yet. Every invoice the CRM ever had counts as filed (void, archived, moved to another sub, deleted):
     one GrayCo took off shows as "Cancelled by GrayCo", never as waiting money; one that also came by e-mail and is booked on the same job shows once.
     A declined one sent again, or the same number on another job, is a new invoice: it waits and counts */
  const all = {}; arr(ctx.data.invs).concat(arr(ctx.data.invoices)).forEach(function(iv){ if (!all[s(iv.id)]) all[s(iv.id)] = iv; });
  const have = new Set(out.map(function(x){ return x.id; }).concat(list.map(function(iv){ return s(iv.ownBill && iv.ownBill.id); }).filter(Boolean)))/* patch SUBONCE: their bill is on the one the office had made */, nk = require('./_lib/subinv.js').invKey, day = function(v){ return Date.parse(s(v).slice(0, 10)) || 0; }, booked = out.slice();
  const twin = function(d, e){ const k = nk(d.invNum); return booked.some(function(x){ const same = Math.round(x.amount * 100) === Math.round(num(d.amount) * 100); return (x.pid === s(e.project_id) || (!x.pid && k && same)) && x.state !== 'declined' && (k ? nk(x.number) === k : Math.round(x.amount * 100) === Math.round(num(d.amount) * 100) && Math.abs(day(x.submitted) - day(e.created_at)) <= 30 * 864e5); }); };
  (await dbGet('gc_sub_event', 'select=id,project_id,data,created_at&kind=eq.invoice&sub_id=' + eq(ctx.sub.id) + '&order=created_at.desc&limit=200')).forEach(function(e){
    const d = e.data || {}; if (have.has(s(d.invId)) || twin(d, e)) return;
    const was = all[s(d.invId)], off = !!was || gone('invs', s(d.invId)); if (was && s(was.subId) && s(was.subId) !== s(ctx.sub.id)) return;
    out.push({ id: s(d.invId), pid: s(e.project_id), job: jobName[s(e.project_id)] || '', number: s(d.invNum), po: s(d.po), amount: money(d.amount), state: off ? 'void' : 'submitted', made: d.made === true, file: arr(d.files).length > 0,   /* patch SUBINVMAKE */
      submitted: ymd(e.created_at), approved: '', payDate: off ? '' : require('./_lib/subinv.js').expectDate({ recvDate: s(d.recvDate) || e.created_at, createdAt: e.created_at }, cal, today, false), paidDate: '' });
  });
  out.sort(function(a, b){ return (b.paidDate || b.submitted).localeCompare(a.paidDate || a.submitted); });
  return out;
}
function scopeOut(x, signed){
  const d = x.data || {};
  const files = arr(d.files).map(function(f){ return fileOut(f, signed); }).filter(Boolean);
  const photos = arr(d.photos).map(function(f){ return fileOut(f, signed); }).filter(Boolean);
  return { id: s(x.id), kind: x.kind === 'co' ? 'co' : 'scope', version: Number(x.version) || 1, date: ymd(x.approved_at || x.updated_at), title: clip(SS().clean(x.title || d.title), 160),   /* patch SUBPORTAL3: SS().clean */
    lines: arr(d.lines).slice(0, 400).map(function(l){ return { area: clip(l.room || l.area, 80), desc: clip(SS().clean(l.desc || l.description), 400), qty: l.qty === '' || l.qty == null ? '' : num(l.qty), unit: clip(l.unit, 20), meas: clip(l.meas || l.measurement, 120) }; }),
    included: clip(d.included, 4000), excluded: clip(d.excluded, 4000), matGc: clip(d.matGc, 2000), matSub: clip(d.matSub, 2000), notes: clip(d.notes, 4000),
    start: ymd(d.start), end: ymd(d.end), total: money(x.total), files: files, photos: photos,
    status: x.status === 'accepted' && Number(x.accepted_version) === Number(x.version) ? 'accepted' : (x.status === 'question' ? 'question' : 'new'),
    acceptedAt: x.status === 'accepted' ? ymd(x.accepted_at) : '', question: x.status === 'question' ? clip(x.question, 2000) : '',
    signedName: x.status === 'accepted' && d.signature && Number(d.signature.version) === Number(x.version) ? clip(d.signature.name, 80) : '',
    changes: scopeChanges(x) };   /* patch SCOPEVER */
}
/* patch SCOPEVER: what changed since the version the sub saw before (words only — a scope line has no price) */
function scopeChanges(x){
  try { const H = (Array.isArray(x.history) ? x.history : []).filter(function(h){ return h && Number(h.version) < Number(x.version) && h.data; }); const prev = H[H.length - 1]; if (!prev) return null;
    const c = require('./_lib/scopediff.js').diff(prev.data, x.data || {}); if (!c.any) return null;
    const cl = function(v){ return clip(SS().clean(v), 200); };
    return { from: Number(prev.version), to: Number(x.version), added: c.added.map(cl), removed: c.removed.map(cl), changed: c.changed.map(cl), other: c.other.map(cl) };
  } catch (e) { return null; }
}
/* patch SUBDOCDENY: the newest COI / W-9 GrayCo denied (the CRM marks the file { rejected: { reason, at } }) — until a newer one is sent */
function rejectedPaper(sub, k, events){
  const tx = function(f){ return s(f.kind) + ' ' + s(f.cat) + ' ' + s(f.sub) + ' ' + s(f.label); };
  const isK = function(f){ return k === 'w9' ? /w-?9/i.test(tx(f)) : /\bcoi\b|insurance|\bwc\b/i.test(tx(f)) && !/w-?9/i.test(tx(f)); };
  const L = arr(sub.files).filter(function(f){ return f && typeof f === 'object' && isK(f); });
  const r = L.filter(function(f){ return f.rejected && s(f.rejected.at); }).sort(function(a, b){ return s(b.rejected.at).localeCompare(s(a.rejected.at)); })[0];
  if (!r) return null;
  const at = s(r.rejected.at), later = function(v){ v = s(v); return !!v && v > (v.length <= 10 ? at.slice(0, 10) : at); };
  if (L.some(function(f){ return !f.rejected && f !== r && later(f.at || f.uploadedAt || f.date); })) return null;
  if (arr(events).some(function(e){ return e.kind === 'paper' && (e.data || {}).paper === k && later(e.created_at); })) return null;
  return { reason: clip(r.rejected.reason, 200), at: at.slice(0, 10) };
}
/* patch AUTOIDEAS fix: days to a paper's expiry are Central calendar days (was noon-UTC based → one day high before 6 AM CT) */
function ctDaysTo(x){ const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); return Math.round((Date.parse(x + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 864e5); }
function dated(on, e, sent, exempt){ const x = ymd(e); return { onFile: !!on || !!x, exp: x, days: x ? ctDaysTo(x) : null, sent: sent, exempt: !!exempt }; }
/* patch AUTOIDEAS B: the portal notices for papers running out (≤ 30 days; gone once a new one is uploaded or a newer date is on file) */
function paperNeeds(papers){
  const out = [];
  ['coi', 'wc', 'license', 'w9'].forEach(function(k){ const x = papers && papers[k]; if (!x || x.exempt || x.days == null || x.days > 30 || x.sent) return;
    out.push({ kind: x.days < 0 ? 'paper-expired' : 'paper-expiring', paper: k, days: x.days, exp: x.exp, stage: x.days < 0 ? 'expired' : x.days >= 16 ? 'p30' : x.days >= 8 ? 'p15' : 'd7' }); });
  return out;
}
function papersOf(sub, events){
  const exp = ymd(sub.insExp || sub.insuranceExp || sub.coiExpiration);
  const days = exp ? ctDaysTo(exp) : null;
  const pend = function(k){ return events.some(function(e){ return e.kind === 'paper' && !e.applied_at && (e.data || {}).paper === k; }); };
  const rj = function(k){ return rejectedPaper(sub, k, events); };   /* patch SUBDOCDENY */
  const w9x = dated(sub.w9 === true, sub.w9Exp || sub.w9Expires || sub.w9ExpDate || sub.w9Expiration, pend('w9'));   /* patch AUTOIDEAS B: a W-9 with an expiry date */
  return { w9: { onFile: sub.w9 === true, sent: pend('w9'), rejected: rj('w9'), exp: w9x.exp, days: w9x.days }, coi: { onFile: sub.coi === true || !!exp, exp: exp, days: days, sent: pend('coi'), rejected: rj('coi') },
    agreement: { onFile: !!sub.subAgreement, sent: pend('agreement') }, lien: { required: sub.lien === true, sent: pend('lien') },
    wc: dated(sub.wc === true || sub.wcExempt === true, sub.wcExp, pend('wc'), sub.wcExempt === true), license: dated(!!s(sub.license), sub.licenseExp, pend('license')) };   /* patch PAPERS1 */
}
/* BIDLIST: the bid jobs this approved sub can bid on (invited or public, open) + the ones they bid on, newest due first */
async function bidJobsFor(p, sub){
  try {
    const H = require('./subportal.js')._hub, mail = low(p.email || sub.email);
    const all = await Promise.all([H.listRows([H.eq('collection', 'jobs')]), mail ? H.listRows([H.eq('collection', 'invites'), H.eq('email', mail)]) : [], s(p.id) ? H.listRows([H.eq('collection', 'bids'), H.eq('user_id', s(p.id))]) : []]);
    const inv = new Set(arr(all[1]).map(function(r){ return r.job_id; })), mine = {};
    arr(all[2]).forEach(function(r){ mine[r.job_id] = r.data || {}; });
    const out = [];
    arr(all[0]).forEach(function(r){ const j = r.data || {}; const st = low(j.status);
      if (j.draft === true || st === 'draft' || H.isGone(j)) return;
      if (!inv.has(r.id) && !mine[r.id] && require('./_lib/bid-portal.js').autoOpened(j)) return;   /* patch ALLPUBLIC: a job no person posted is not public (the bid site's own rule) */
      const open = ['closed', 'won', 'lost'].indexOf(st) < 0, canSee = (j.visibility || 'public') === 'public' || inv.has(r.id), b = mine[r.id];   /* patch ALLPUBLIC (was TRADEVIS): every public job, whatever trades are on their profile */
      if (!(canSee && open) && !b) return;
      const bs = low(b && (b.status || b.result)) /*AWARDFLOW*/ + (b && b.accepted ? ' accepted' : b && b.rejected ? ' rejected' : ''), res = !b ? (inv.has(r.id) ? 'invited' : 'open') : /award|won|accept|select/.test(bs) && !/not|reject/.test(bs) ? 'awarded' : (/lost|declin|reject|not/.test(bs) || (!open && st !== 'closed')) ? 'not-selected' : 'sent';
      const parts = s(j.address).split(',').map(function(x){ return x.trim(); }).filter(Boolean);
      out.push({ id: s(r.id), title: s(j.title) || 'Bid job', area: parts.slice(-2).join(', '), due: s(j.bidDueDate).slice(0, 10), trades: (Array.isArray(j.tradesSought) ? j.tradesSought : []).map(function(x){ return s(x && x.trade || x); }).filter(Boolean).slice(0, 6), state: res });
    });
    out.sort(function(a, b){ return (a.state === 'invited' ? 0 : 1) - (b.state === 'invited' ? 0 : 1) || s(a.due || '9').localeCompare(s(b.due || '9')); });
    return out.slice(0, 40);
  } catch (e) { return []; }
}
async function bidsState(sub){
  try {
    const rows = await dbGet('sp_rows', 'select=id,data&collection=eq.users&order=key.asc');
    const p = rows.map(function(r){ return r.data || {}; }).find(function(u){ return u.role === 'sub' && (s(u.crmSubId) === s(sub.id) || (okEmail(sub.email) && low(u.email) === low(sub.email))); });
    if (!p) return { state: 'invite', url: bidsBase(), email: maskEmail(sub.email), canAccept: okEmail(sub.email) };
    if (p.approved === true) return { state: 'approved', url: bidsBase() };   /* BIDLIST → patch SUBBIDS: the jobs come from p-bidjobs (📋 Jobs to bid) */
    if (p.bidsRevoked === true) return { state: 'off', url: bidsBase() };
    return { state: 'waiting', url: bidsBase() };
  } catch (e) { return { state: 'unavailable', url: bidsBase() }; }
}
async function unreadFor(pids, party){
  if (!pids.length) return {};
  const rows = await dbGet('gc_portal_msg', 'select=project_id&side=eq.gc&read_at=is.null&party=eq.' + encodeURIComponent(party) + '&project_id=' + inq(pids));
  const out = {}; rows.forEach(function(r){ out[r.project_id] = (out[r.project_id] || 0) + 1; }); return out;
}
/* patch PORTALPOL: GrayCo's unread QUESTIONS to the customer (a message that starts with ❓ — the portal editor's "Ask … a question") */
async function questionsFor(pids){
  if (!pids.length) return {};
  const rows = await dbGet('gc_portal_msg', 'select=project_id,text&side=eq.gc&read_at=is.null&party=eq.c&project_id=' + inq(pids));
  const out = {}; rows.forEach(function(r){ if (/^\s*❓/.test(s(r.text))) out[r.project_id] = (out[r.project_id] || 0) + 1; }); return out;
}
/* patch PORTALPOL: the customer wrote in the portal → the job's PM hears it (staff only; the job-message notifier's rules: push + staff text,
   🏖 Away cover, quiet hours, one per 5 minutes per thread). The link opens the job's portal editor in the CRM. */
const CMN = { run: function(who, b){ return require('./_lib/jobmsgnotify.js').run(who, b); } };
async function custMsgNotify(p, msgId, text, o){   /* patch PORTALREPLY: o = { customer, thread, noReply } (_lib/portalsaid.js) */
  o = o || {};
  const first = s(o.customer) || require('./_lib/greetname.js').who(p) || 'The customer';   /* patch GREETCO: "Head Start", never "Head" */
  return CMN.run({ email: 'customer@portal.invalid', name: first }, { pid: s(p.id), msgId: s(msgId), text: '💬 Portal: ' + clip(text, 1900), head: first + ' (customer portal) on ' + (s(p.name) || 'a job'), link: (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/?portaled=' + encodeURIComponent(s(p.id)),
    portal: { customer: first, text: clip(text, 1200), thread: s(o.thread), noReply: !!o.noReply, calm: !!o.calm } });   /* patch PORTALTEXT: the PM's text carries a reply code (_lib/portaltext.js) */
}
async function pHome(ctx){
  const sub = ctx.sub, data = ctx.data, pids = ctx.jobs.map(function(p){ return s(p.id); });
  const pmGate = await subPmGate();   /* patch SUBPLANS */
  const events = await dbGet('gc_sub_event', 'select=id,kind,project_id,data,applied_at,created_at&sub_id=' + eq(sub.id) + '&kind=in.(paper,punch)&order=created_at.desc&limit=200');
  const unread = await unreadFor(pids, 's:' + sub.id);
  const today = require('./_lib/memday.js').day(), week = require('./_lib/memday.js').day(7);
  const punchDone = new Set(events.filter(function(e){ return e.kind === 'punch'; }).map(function(e){ return s((e.data || {}).punchId); }));
  const punch = arr(data.punch).filter(function(x){ return pids.indexOf(s(x.pid)) > -1 && punchIsSub(x, sub) && !/complete|done|closed/.test(low(x.status)) && !punchDone.has(s(x.id)); });
  const sched = schedFor(data, ctx.jobs, sub).filter(function(x){ return x.date >= today && x.date <= week; });
  const scopes = ctx.scopes.map(function(x){ return scopeOut(x, {}); });
  const inv = await partnerInvoices(ctx), mon = today.slice(0, 7);
  const papers = papersOf(sub, events);
  const denied = await require('./_lib/denynote.js').forPortal(sub, events, papers, dbGet, ctx.preview === true).catch(function(){ return { notices: [], waiting: [] }; });   /* patch DENYNOTE: ⚠ GrayCo couldn't accept your COI / W-9 (banner) */
  const needs = [];
  scopes.filter(function(x){ return x.status === 'new'; }).forEach(function(x){ const p = ctx.jobs.find(function(j){ return s(j.id) === s(ctx.scopes.find(function(y){ return s(y.id) === x.id; }).project_id); }) || {}; needs.push({ kind: x.kind === 'co' ? 'co' : 'scope', pid: s(p.id), job: s(p.name), title: x.title }); });
  punch.forEach(function(x){ const p = ctx.jobs.find(function(j){ return s(j.id) === s(x.pid); }) || {}; needs.push({ kind: 'punch', pid: s(p.id), job: s(p.name), title: clip(SS().clean(x.item), 160) }); });   /* patch SUBPORTAL3: SS().clean */
  Object.keys(unread).forEach(function(pid){ const p = ctx.jobs.find(function(j){ return s(j.id) === pid; }) || {}; needs.push({ kind: 'message', pid: pid, job: s(p.name), count: unread[pid] }); });
  /* patch AUTOIDEAS B (owner 12/4): 30 and 15 days before a dated paper runs out the sub sees it HERE ("Your COI expires on <date> — upload the
     new one"); no e-mail. The 7-day text is care11.js coiRun. A new paper uploaded (sent) or a newer date on file → the notice is gone. */
  paperNeeds(papers).forEach(function(n){ needs.push(n); });
  ['coi', 'w9'].forEach(function(k){ const x = papers[k]; if (x.rejected && !x.sent) needs.push({ kind: 'paper-rejected', paper: k, reason: x.rejected.reason }); });   /* patch SUBDOCDENY */
  if (!papers.w9.onFile && !papers.w9.sent && !sub.bidOnly) needs.push({ kind: 'w9' });   /* BIDONLY: their papers are on the bid site (📋 Jobs to bid shows them) */
  /* patch SUBPAPERS (owner 12/10): no COI / workers' comp on file at all while they are on an active job → "GrayCo needs your …" (portal only) */
  if (!sub.bidOnly && ctx.jobs.some(function(p){ return !/complete|closed|done|warrant|archiv|void/i.test(s(p.status)); })) ['coi', 'wc'].forEach(function(k){ const x = papers[k] || {}; if (!x.onFile && !x.sent) needs.push({ kind: 'paper-missing', paper: k }); });
  return {
    ok: true, kind: 'partner', lang: lang(sub.lang),
    me: { name: s(sub.contact) || s(sub.name), company: s(sub.company || sub.name), trade: s(sub.trade || sub.cat), phone: s(sub.phone || sub.cell), email: low(sub.email), area: clip([].concat(sub.serviceArea || sub.serviceAreas || sub.area || sub.areas || []).join(', '), 200) },   /* patch SUBSIMPLE3: 👤 Profile — their own details only */
    office: { phone: OFFICE_PHONE, email: OFFICE_EMAIL },
    jobs: ctx.jobs.map(function(p){ const r = rowFor(p, sub); const pm = pmGate(pmOf(data, p));   /* patch SUBPLANS */
      return { id: s(p.id), name: s(p.name), address: s(JL().siteOf(p)), maps: SW().mapsOf(JL().siteOf(p)) /* patch JOBLOC */, po: SW().poOf(p), status: s(r.status) || 'Awarded', start: ymd(r.startDate || p.startDate), end: ymd(r.endDate || p.endDate),
        pct: num(r.pct), unread: unread[s(p.id)] || 0,
        scopes: ctx.scopes.filter(function(x){ return s(x.project_id) === s(p.id); }).map(function(x){ const o = scopeOut(x, {}); return { id: o.id, kind: o.kind, title: o.title, total: o.total, status: o.status }; }),   /* patch SUBSIMPLE: their scope / COs on the job card */
        newScope: scopes.some(function(x){ return x.status === 'new' && s((ctx.scopes.find(function(y){ return s(y.id) === x.id; }) || {}).project_id) === s(p.id); }), pm: pm }; }),
    needs: needs, week: sched,
    /* patch SUBSIMPLE: ✍ To sign — every sub agreement / change order GrayCo sent that they have not signed yet */
    toSign: ctx.scopes.filter(function(x){ const o = scopeOut(x, {}); return o.status !== 'accepted'; }).map(function(x){ const p = ctx.jobs.find(function(j){ return s(j.id) === s(x.project_id); }) || {};
      return { id: s(x.id), kind: x.kind === 'co' ? 'co' : 'scope', pid: s(p.id), job: s(p.name), title: clip(SS().clean(x.title || (x.data || {}).title), 160), total: money(x.total), question: x.status === 'question' }; }).filter(function(x){ return x.pid; }),
    today: SW().today(ctx.jobs, data.schedule, sub, todayCentral()),   /* patch SUBPHOTOS: today's jobs — address, Maps, customer, PO */
    /* patch SCHEDREVIEW (decision 5): the evening reminder is a portal notice now — "📅 Tomorrow": their OWN rows on the company schedule for
       tomorrow (a pick still waiting for the PM is not on it), the job's address — never another sub's work or a price */
    tomorrow: tomorrowFor(ctx, data, sub),
    textOpt: await textOptOf(sub),
    money: { submitted: money(inv.filter(function(x){ return x.state === 'submitted'; }).reduce(function(t, x){ return t + x.amount; }, 0)),
             approved: money(inv.filter(function(x){ return x.state === 'approved'; }).reduce(function(t, x){ return t + x.amount; }, 0)),
             paidMonth: money(inv.filter(function(x){ return x.state === 'paid' && x.paidDate.slice(0, 7) === mon; }).reduce(function(t, x){ return t + x.amount; }, 0)) },
    invoices: inv.slice(0, 60), papers: papers, deniedPapers: denied.notices, typedPapers: denied.waiting, bids: await bidsState(sub),
    poGuard: await srHome(ctx),   /* patch POGUARD: 🧾 their receipts + ✏️ Add PO */
    signPapers: await SSG().forSub(sub, pids).catch(function(){ return []; }),   /* patch PORTALDOCS2: ✍️ Waiting for your signature (+ ✅ signed, ⬇ copy) — their own papers only */
    davis: await DB().forHome(ctx, inv.filter(function(x){ return x.state === 'submitted' || x.state === 'approved'; }).map(function(x){ return { pid: x.pid, date: x.submitted }; })).catch(function(){ return null; }),   /* patch DAVIS: 🏛 payroll papers to fill out (+ what waits on GrayCo / is done) */
    holds: await SH().forPartner(ctx).catch(function(){ return { coi: null, lien: [] }; }),   /* patch SUBREVIEW: ⛔ expired COI (no new dates, pay held) · 📝 lien waiver needed to get paid — their own jobs only */
    payRule: 'paydays'
  };
}
/* patch X10: the sub's own schedule (60 days) and their busy days (the CRM's scheduler warns when a sub is booked on one) */
function DB(){ return require('./_lib/davisbacon.js'); }   /* patch DAVIS */
function x10Lib(){ return require('./bid-inbox.js')._lib; }
function todayCentral(){ return require('./_lib/x10.js').wall(Date.now()).day; }
async function pAvail(ctx, body, action){
  const L = x10Lib(), K = 'gc_x10_subavail', id = s(ctx.sub.id), today = todayCentral();
  if (action === 'p-avail-set') {
    const days = (Array.isArray(body.days) ? body.days : []).map(s).filter(function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today; }).slice(0, 60);
    const busy = body.busy !== false, note = clip(body.note, 120);
    await L.kvCas(K, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; const r = v[id] = v[id] || { name: s(ctx.sub.company || ctx.sub.name), days: {} };
      days.forEach(function(d){ if (busy) r.days[d] = { at: new Date().toISOString(), note: note }; else delete r.days[d]; });
      Object.keys(r.days).forEach(function(d){ if (d < today) delete r.days[d]; }); r.name = s(ctx.sub.company || ctx.sub.name); r.updatedAt = new Date().toISOString(); return v; });
  }
  const all = (await L.kvGet(K)) || {}, mine = (all[id] && all[id].days) || {};
  const end = require('./_lib/memday.js').day(60);
  const sched = schedFor(ctx.data, ctx.jobs, ctx.sub).filter(function(x){ return x.date >= today && x.date <= end; });
  return { ok: true, today: today, busy: Object.keys(mine).filter(function(d){ return d >= today; }).sort().map(function(d){ return { date: d, note: s(mine[d].note) }; }), sched: sched };
}
async function pCodes(ctx, pid){
  const p = jobOf(ctx, pid), today = todayCentral(), X = require('./_lib/x10.js');
  if (X.jobClosed(p)) return { ok: true, codes: [], why: 'closed' };
  const r = rowFor(p, ctx.sub), start = ymd(r.startDate), end = ymd(r.endDate) || start;
  const onSched = schedFor(ctx.data, ctx.jobs, ctx.sub).some(function(x){ return s(x.pid) === s(p.id) && x.date === today; }) || (start && start <= today && today <= end);
  if (!onSched) return { ok: true, codes: [], why: 'not-today' };
  const L = x10Lib(); let out = [];
  await L.kvCas('gc_x10_codes', function(v){ const l = Array.isArray(v) ? v : []; const rec = l.find(function(x){ return s(x.pid) === s(p.id); }); if (!rec || !arr(rec.codes).length) return undefined;
    out = arr(rec.codes).map(function(c){ return { label: s(c.label), code: s(c.code) }; });
    rec.log = arr(rec.log).concat([{ at: new Date().toISOString(), by: 'sub: ' + s(ctx.sub.company || ctx.sub.name), what: 'viewed in the sub portal' }]).slice(-200); return l; });
  return { ok: true, codes: out, why: out.length ? '' : 'none' };
}
/* patch AUTO7: the sub scorecard — only this sub's own numbers, never anyone else's */
async function pScore(ctx){
  const more = await kvRead(['schedule', 'punch', 'gc_warranty_tickets', 'gc_sub_ratings']);
  const FA = require('./_lib/fa-core.js');
  const sc = FA.subScore(ctx.sub, { schedule: arr(ctx.data.schedule).length ? ctx.data.schedule : more.schedule, punch: arr(ctx.data.punch).length ? ctx.data.punch : more.punch, tickets: more.gc_warranty_tickets, ratings: more.gc_sub_ratings });
  return { ok: true, score: sc };
}
function punchIsSub(x, sub){ return s(x.subId) ? s(x.subId) === s(sub.id) : rowIsSub({ name: x.assignee || x.sub }, sub); }
function schedFor(data, jobs, sub){
  const pids = new Set(jobs.map(function(p){ return s(p.id); })), nm = jobs.reduce(function(m, p){ m[s(p.id)] = s(p.name); return m; }, {});
  return arr(data.schedule).filter(function(x){ return x.deleted !== true && x.private !== true && x.scope !== 'personal' && x.tentative !== true && x.scope !== 'tentative' && pids.has(s(x.pid))   /* patch CONTRACTREAD2: a tentative schedule (📋 Tentative tab, not posted yet) is not the schedule */ && (s(x.subId) === s(sub.id) || rowIsSub({ name: x.vendor || x.sub || x.assignee }, sub)); })   /* patch VOICESCHED: never a deleted or 🔒 personal row */
    .map(function(x){ return { id: clip(x.id, 90), date: ymd(x.date), time: clip(x.time, 10), endTime: clip(x.endTime, 10), title: clip(SS().clean(x.title), 160), pid: s(x.pid), job: nm[s(x.pid)] || '', fromSub: !!s(x.subEntryId) }; })   /* patch SUBSCHED: fromSub = a day the sub entered themselves */   /* patch SUBPORTAL3: SS().clean */   /* patch SUBTXT: + id */
    .filter(function(x){ return x.date; }).sort(function(a, b){ return (a.date + a.time).localeCompare(b.date + b.time); });
}
async function pJob(ctx, pid){
  const p = ctx.jobs.find(function(j){ return s(j.id) === s(pid); });
  if (!p) throw Fail(404, 'That job is not one of yours.');
  const sub = ctx.sub, data = ctx.data, r = rowFor(p, sub);
  const scopes = ctx.scopes.filter(function(x){ return s(x.project_id) === s(p.id); });
  const events = await dbGet('gc_sub_event', 'select=id,kind,data,created_at,applied_at&sub_id=' + eq(sub.id) + '&project_id=' + eq(p.id) + '&kind=in.(punch,progress,photos,upload)&order=created_at.desc&limit=300');
  const refs = [];
  scopes.forEach(function(x){ arr((x.data || {}).files).concat(arr((x.data || {}).photos)).forEach(function(f){ refs.push(f.ref); }); });
  events.forEach(function(e){ arr((e.data || {}).files).forEach(function(f){ refs.push(f.ref); }); });
  const signed = await signRefs(refs);
  const doneBy = {}; events.filter(function(e){ return e.kind === 'punch'; }).forEach(function(e){ doneBy[s((e.data || {}).punchId)] = e; });
  const site = (p.siteNotes && typeof p.siteNotes === 'object') ? p.siteNotes : {};
  const showCust = p.subCustomerContact === true || r.customerContact === true;
  const inv = (await partnerInvoices(ctx)).filter(function(x){ return x.pid === s(p.id); });
  const out = {
    ok: true,
    job: { id: s(p.id), name: s(p.name), address: s(JL().siteOf(p)), maps: s(JL().siteOf(p)) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s(JL().siteOf(p))) : '',   /* patch JOBLOC */
      po: SW().poOf(p), status: s(r.status) || 'Awarded', start: ymd(r.startDate || p.startDate), end: ymd(r.endDate || p.endDate), pct: num(r.pct),
      site: { gate: clip(site.gate, 200), parking: clip(site.parking, 300), hours: clip(site.hours, 200), dumpster: clip(site.dumpster, 300), power: clip(site.power, 300), water: clip(site.water, 300), notes: clip(site.notes, 2000) },
      /* patch SUBPHOTOS (owner 10/30): the customer's name and phone on every job the sub is on (ctx.jobs = assigned only); e-mail still needs the PM's switch */
      customer: { name: '', phone: s(p.clientPhone || p.phone),   /* patch SUBNOCUST (owner 12/17): never the customer's name */ email: showCust ? low(p.clientEmail || p.email) : '' } },
    photoRule: await photoState(ctx, p).then(function(g){ return { need: g.need, have: g.have, days: g.days, invoiceOk: g.ok, message: g.message || '', afterNeed: g.afterNeed, afterHave: g.afterHave }; }, function(){ return null; }),
    insurance: p.isInsurance === true || /insurance|claim|mitigation|water|fire|storm/i.test(s(p.type || p.jobType || p.projectType)),   /* SUBAFTER: only a yes/no (never the carrier or the claim) — for the "video before you start" tip */
    care: p.companyId === 'mitigation' || /fire|smoke|water|flood|mitigat|board|tarp|storm|sewage|emergency/i.test(s(p.type || p.jobType || p.projectType) + ' ' + s(p.name)),   /* CARE (owner 11/11): an emergency loss — the "how we treat this customer" card (a yes/no only) */
    pm: (await subPmGate())(pmOf(data, p)), office: { phone: OFFICE_PHONE, email: OFFICE_EMAIL },   /* patch SUBPLANS: never an Owner / Admin as the PM */
    plan: await subPlanFor(p),   /* patch SUBPLANS: who to ask about plans / scope */
    schedule: schedFor(data, [p], sub).filter(function(x){ return !x.fromSub; }),   /* patch SUBSCHED: the sub's own entries show in mySched */
    mySched: await SSCH().partner(ctx, { projectId: p.id, op: 'list' }, schedDeps(data)).catch(function(){ return null; }),
    scopes: scopes.filter(function(x){ return x.kind !== 'co'; }).map(function(x){ return scopeOut(x, signed); }),
    cos: scopes.filter(function(x){ return x.kind === 'co'; }).map(function(x){ return scopeOut(x, signed); }),
    punch: arr(data.punch).filter(function(x){ return s(x.pid) === s(p.id) && punchIsSub(x, sub); }).map(function(x){
      const ev = doneBy[s(x.id)];
      const done = /complete|done|closed/.test(low(x.status)) || !!ev;
      return { id: s(x.id), item: clip(SS().clean(x.item || x.title), 200), details: clip(SS().clean(x.details), 1000), due: ymd(x.dueDate), priority: clip(x.priority, 20), done: done,
        doneAt: ev ? ymd(ev.created_at) : ymd(x.completedAt || x.doneAt), photo: ev ? (arr(ev.data.files).map(function(f){ return fileOut(f, signed); }).filter(Boolean)[0] || null) : null };
    }),
    progress: events.filter(function(e){ return e.kind === 'progress'; }).slice(0, 40).map(function(e){ return { at: e.created_at, pct: num((e.data || {}).pct), note: clip((e.data || {}).note, 1000),
      photos: arr((e.data || {}).files).map(function(f){ return fileOut(f, signed); }).filter(Boolean) }; }),
    files: events.filter(function(e){ return e.kind === 'photos'; }).slice(0, 60).map(function(e){ return { at: e.created_at, note: clip((e.data || {}).note, 500),
      files: arr((e.data || {}).files).map(function(f){ return fileOut(f, signed); }).filter(Boolean) }; }),
    invoices: inv, unread: (await unreadFor([s(p.id)], 's:' + sub.id))[s(p.id)] || 0,
    assigned: SSC().view(arr(p.subs).filter(function(x){ return rowIsSub(x, sub); }), p),   /* patch SUBSCOPE: the sub's OWN scope lines (no GrayCo prices) or null */
    lien: { required: sub.lien === true || p.lienRequired === true },
    docs: await subDocs(data, p, sub),   /* patch SUBPORTAL3: plans / drawings / specs on the job, and files a person shared with subs */
    signPapers: await SSG().forSub(sub, [s(p.id)]).catch(function(){ return []; })   /* patch PORTALDOCS2 */
  };
  if (p.selfAdded) { out.job.customer = null; out.selfAdded = true; }   /* patch SUBSCHED2: a self-added sub never sees the customer */
  try { out.ssched = SY().subView(data, p, sub, Object.values(((await x10Lib().kvGet(SY().KEY)) || {}).list || {}), todayCentral(), rowIsSub); } catch (e) { out.ssched = null; }   /* patch SCHEDSYNC: 📅 Your schedule on <job> */
  try { out.planReq = await HUB().jobPlanReqState(s(sub.id), s(p.id), arr(out.docs).length > 0); } catch (e) { out.planReq = null; }   /* patch SUBPLANS: their 📄 Request plans */
  try { const ix = await inspOf(ctx, p); out.inspections = ix.list; out.inspReqs = ix.reqs; out.inspTypes = IN2().TYPES.map(function(t){ return { k: t[0], l: t[1] }; }); } catch (e) { out.inspections = []; out.inspReqs = []; }   /* patch INSPECT2 */
  return out;
}
/* ── patch INSPECT2: the job's inspections that touch this sub's trade (all of them when no trade is set) + "Request an inspection" ── */
function IN2(){ return require('./_lib/inspect2.js'); }
async function inspOf(ctx, p){
  const kv = await kvRead([IN2().KEY, 'gc_office_tasks']), r = rowFor(p, ctx.sub);
  const trade = s(r.trade) || s(ctx.sub.trade || ctx.sub.cat);
  return { list: IN2().subView(kv[IN2().KEY], p, trade, todayCentral()), reqs: IN2().reqsFor(kv.gc_office_tasks, p.id, ctx.sub.id), trade: trade };
}
async function pInspReq(ctx, body){
  const p = jobOf(ctx, body.projectId), sub = ctx.sub;
  const f = IN2().cleanReq(body || {}, todayCentral()); if (f.error) throw Fail(400, f.error);
  const at = new Date().toISOString(), r = rowFor(p, sub);
  const req = Object.assign({ id: newId('IR'), subId: s(sub.id), subName: s(sub.company || sub.name), trade: s(r.trade) || s(sub.trade || sub.cat) }, f);
  const owner = IN2().ownerOf(p, ctx.data.users), t = IN2().reqTodo(req, p, owner, at);
  const C = require('./portal.js')._core;
  const w = await C.kvListUpdate('gc_office_tasks', function(l){ if (l.some(function(x){ return x && s(x.id) === t.id; })) return null; return { list: l.concat([t]), check: function(a){ return a.some(function(x){ return x && s(x.id) === t.id; }); } }; });
  if (!w.ok) throw Fail(503, 'GrayCo\'s list was busy — try again.');
  if (owner.email && /@/.test(owner.email)) { try { await C.pushTo([owner.email], { title: t.label.slice(0, 120), body: 'For ' + f.date + (f.note ? ' — ' + f.note.slice(0, 120) : ''), tag: t.id }); } catch (e) {} }
  const ix = await inspOf(ctx, p);
  return { ok: true, request: { id: req.id, type: IN2().NAME[f.type] + ' inspection', date: f.date, state: 'requested' }, to: owner.role, inspections: ix.list, inspReqs: ix.reqs };
}
async function uploadsOf(sub, ids, pid){
  ids = (Array.isArray(ids) ? ids : []).map(s).filter(okId).slice(0, 12);
  if (!ids.length) return [];
  const rows = await dbGet('gc_sub_event', 'select=id,project_id,data&kind=eq.upload&sub_id=' + eq(sub.id) + '&id=' + inq(ids));
  return rows.filter(function(r){ return !pid || !r.project_id || s(r.project_id) === s(pid); }).map(function(r){ const d = r.data || {}; return { ref: d.ref, name: d.name, type: d.type, size: d.size, hash: d.hash }; });
}
/* patch AUTO6: a drawn signature — at most 40 strokes of 600 points, numbers on the 600 × 200 pad */
function cleanStrokes(v){
  return (Array.isArray(v) ? v : []).slice(0, 40).map(function(st){
    return (Array.isArray(st) ? st : []).slice(0, 600).map(function(p){
      const x = Number(Array.isArray(p) ? p[0] : NaN), y = Number(Array.isArray(p) ? p[1] : NaN);
      return isFinite(x) && isFinite(y) ? [Math.round(Math.max(0, Math.min(600, x)) * 10) / 10, Math.round(Math.max(0, Math.min(200, y)) * 10) / 10] : null;
    }).filter(Boolean);
  }).filter(function(st){ return st.length; });
}
async function addEvent(kind, sub, pid, data){
  const id = newId('E');
  await dbPost('gc_sub_event', { id: id, kind: kind, project_id: pid || null, sub_id: s(sub.id), data: Object.assign({ subName: s(sub.name || sub.company) }, data) });
  return id;
}
/* patch AUTO6: "PO · job · address" for a sub's e-mail subject (never the insurance carrier) */
function jobTagOf(data, pid){
  const p = arr(data && data.projects).find(function(j){ return j && s(j.id) === s(pid); });
  if (!p) return '';
  const own = ['insCarrier', 'carrier', 'insurer', 'insuranceCompany', 'insuranceCarrier', 'insCompany'].map(function(k){ return s(p[k]); }).filter(function(w){ return w.length >= 3; });
  const strip = function(v){ own.forEach(function(w){ v = s(v).split(w).join(''); }); return s(v).replace(/\b(state\s*farm|allstate|usaa|liberty\s*mutual|nationwide|travelers|progressive|farmers|geico|chubb|safeco|erie|auto[\s-]*owners|homesite|metlife|amica|kemper|foremost|assurant|stillwater)\b[^·—-]*/gi, '').replace(/\s*[—-]\s*(claim)?\s*$/i, '').trim(); };
  return [SW().poOf(p) ? 'PO ' + SW().poOf(p) : '', strip(p.name), strip(p.address || p.jobAddress)].filter(Boolean).join(' \u00b7 ').slice(0, 160);
}
/* patch SUBPHOTOS: the sub's photos on a job, the invoice photo rule, today's jobs (rules: _lib/subwork.js) */
function SW(){ return require('./_lib/subwork.js'); }
function JL(){ return require('./_lib/jobloc.js'); }   /* patch JOBLOC: the job's own site address (never the customer's / another job's) */
async function photoState(ctx, p){
  if (ctx.sub && ctx.sub.staff1099 === true) return { ok: true, need: 0, have: 0, days: 0 };   /* patch SUP1099: his job photos are in the CRM (GrayCo Field) */
  const kv = await kvRead(['gc_photos']);
  const events = await dbGet('gc_sub_event', 'select=kind,project_id,sub_id,data&sub_id=' + eq(ctx.sub.id) + '&project_id=' + eq(p.id) + '&kind=in.(photos,progress,punch)&order=created_at.desc&limit=500');
  return SW().invoiceGate({ job: p, sub: ctx.sub, schedule: ctx.data.schedule, settings: settingsOf(ctx.data), gcPhotos: kv.gc_photos, events: events, today: todayCentral() });
}
/* patch SUBINVMAKE: ✍️ Make an invoice (rules, totals, number, PDF: _lib/subinvmake.js) — wired to this file's own pieces */
function SIM(){ return require('./_lib/subinvmake.js'); }
function simDeps(ctx){
  return { Fail: Fail, today: todayCentral, photoState: photoState, invoices: partnerInvoices, rowFor: rowFor, poOf: function(p){ return SW().poOf(p); },
    madeCount: async function(sub){ const ev = await dbGet('gc_sub_event', 'select=id,data&kind=eq.invoice&sub_id=' + eq(sub.id) + '&order=created_at.desc&limit=1000');
      return { count: ev.filter(function(e){ return (e.data || {}).made === true && (e.data || {}).numbered === 'auto'; }).length, nums: ev.map(function(e){ return s((e.data || {}).invNum); }).concat(arr(ctx.data.invs).concat(arr(ctx.data.invoices)).filter(function(iv){ return s(iv.subId) === s(sub.id); }).map(function(iv){ return s(iv.invNum); })).filter(Boolean) }; },
    companies: function(){ return kvRead(['gc_companies']).then(function(x){ return x.gc_companies; }, function(){ return null; }); },
    storeFile: storeFile, postEvent: function(row){ return dbPost('gc_sub_event', row); }, newId: newId, payDateFor: function(d){ return payDateFor(d, ctx.data); } };
}
async function simPdf(ctx, body){
  const m = /^SPI_(E[A-Za-z0-9]{6,60})$/.exec(s(body.id));
  if (!m) throw Fail(404, 'That invoice is not yours.');
  const rows = await dbGet('gc_sub_event', 'select=id,project_id,data&kind=eq.invoice&id=' + eq(m[1]) + '&sub_id=' + eq(ctx.sub.id));
  const f = rows[0] && arr((rows[0].data || {}).files)[0];
  if (!f) throw Fail(404, 'That invoice has no file.');
  const signed = await signRefs([f.ref]), out = fileOut(f, signed);
  if (!out) throw Fail(502, 'The file could not be opened just now. Try again.');
  return { ok: true, url: out.url, name: out.name, type: out.type };
}
/* patch SUBSCHED: the sub's own schedule entries (rules + handlers: _lib/subsched.js) */
/* ═══ patch POGUARD (owner 11/13: "make sure sub and PM can [put] POs on every receipt and expense" · "when the guys don't put
   a PO … notification to admin and office 'no PO' …") — the sub's receipts / expenses ═══
   p-receipt     { po | projectId, amount, vendor, date, note, uploadId } → kept in the server-only store "gc_sub_receipts"
                 (bid-inbox _lib kvCas) + a gc_sub_event 'receipt' (the CRM files it as a PENDING expense "SPR_<id>" on the job,
                 the receipt in the job's documents). No PO / a PO that is not one of their jobs → the No-PO alert (_lib/poguard.js):
                 the office + admins, the suggested job's PM, and the sub (their portal thread + ✏️ Add PO on their home).
   p-receipt-po  { id, po | projectId } → their own receipt only, until GrayCo approved it (the CRM expense approved / posted). */
function PGL(){ return require('./_lib/poguard.js'); }
function srOut(r, locked){ return { id: s(r.id), pid: s(r.pid), job: s(r.job), po: s(r.po), amount: money(r.amount), vendor: s(r.vendor), date: ymd(r.date), note: s(r.note), at: s(r.at), needsPo: !s(r.pid), locked: !!locked, file: arr(r.files).length > 0 }; }
async function srExpenses(){ try { return arr((await kvRead(['expenses'])).expenses); } catch (e) { return []; } }
function srLocked(exps, id){ const e = exps.find(function(x){ return x && s(x.id) === 'SPR_' + s(id); }); return !!(e && (e.approved === true || e._posted === true || /^(approved|posted|paid)$/i.test(s(e.status)))); }
function srJob(ctx, body){
  if (s(body.projectId)) { const p = jobOf(ctx, body.projectId); return { p: p, po: s(body.po) || SW().poOf(p) }; }
  const po = clip(body.po, 40);
  if (!po) return { p: null, po: '' };
  const p = PGL().jobByPo(po, ctx.jobs);
  return { p: p, po: p ? (SW().poOf(p) || po) : po };
}
async function srDeps(ctx){
  const L = x10Lib(), pg = PGL();
  const data = await pg.liveData(require('./portal.js')._core);
  Object.assign(data, await pg.subFacts(L, dbGet, ctx.sub.id));
  return Object.assign(pg.liveDeps(data), { msgInsert: msgInsert }, exports._pgDeps || {});
}
async function pReceipt(ctx, body){
  const sub = ctx.sub, amount = money(body.amount);
  if (!(amount > 0) || amount > 1e6) throw Fail(400, (s(body.lang) === 'es' || lang(ctx.sub.lang) === 'es') ? 'Escriba el monto del recibo.' : 'Enter the receipt amount.');
  const vendor = clip(body.vendor, 80); if (vendor.length < 2) throw Fail(400, (s(body.lang) === 'es' || lang(ctx.sub.lang) === 'es') ? 'Escriba la tienda / el proveedor.' : 'Enter the store / vendor.');
  const today = todayCentral(); let date = ymd(body.date) || today;
  if (date > today || date < new Date(Date.now() - 366 * 864e5).toISOString().slice(0, 10)) throw Fail(400, 'Check the date on the receipt.');
  const j = srJob(ctx, body), pid = j.p ? s(j.p.id) : '';
  const files = await uploadsOf(sub, [body.uploadId], pid || null);
  const id = 'SR' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const rec = { id: id, subId: s(sub.id), subName: s(sub.company || sub.name), pid: pid, job: j.p ? s(j.p.name) : '', po: j.po, amount: amount, vendor: vendor, date: date, note: clip(body.note, 500), files: files, at: new Date().toISOString(), edits: [] };
  await x10Lib().kvCas(PGL().SUBR_KEY, function(v){ const st = v && v.list && typeof v.list === 'object' ? v : { v: 1, list: {} }; st.list[id] = rec;
    const mine = Object.keys(st.list).filter(function(k){ return st.list[k] && st.list[k].subId === rec.subId; }).sort(function(a, b){ return s(st.list[a].at).localeCompare(s(st.list[b].at)); });
    while (mine.length > 300) delete st.list[mine.shift()]; return st; });
  await addEvent('receipt', sub, pid || null, { receiptId: id, amount: amount, vendor: vendor, date: date, po: j.po, pid: pid, note: rec.note, files: files });
  let alert = null;
  if (!pid) {
    try { const D = await srDeps(ctx); const r = await PGL().flag([{ key: 'sub:' + id, src: 'sub', srid: id, amt: amount, vendor: vendor, date: date, po: j.po, pid: '', subJobs: ctx.jobs.map(function(p){ return s(p.id); }),
      by: { kind: 'sub', name: s(sub.company || sub.name), subId: s(sub.id), email: low(sub.email) } }], D); alert = (r.made || [])[0] || null; } catch (e) { alert = null; }
  }
  return { ok: true, receipt: srOut(rec, false), needsPo: !pid, badPo: !pid && !!j.po, suggestion: alert && alert.sug && alert.sug[0] ? { pid: alert.sug[0].pid, job: alert.sug[0].name, po: alert.sug[0].po, why: alert.sug[0].why } : null };
}
async function pReceiptPo(ctx, body){
  const sub = ctx.sub, id = s(body.id);
  if (!/^SR[a-z0-9]{6,30}$/.test(id)) throw Fail(400, 'Bad request');
  const v = await x10Lib().kvGet(PGL().SUBR_KEY), rec = v && v.list && v.list[id];
  if (!rec || s(rec.subId) !== s(sub.id)) throw Fail(404, 'That receipt is not yours.');
  if (srLocked(await srExpenses(), id)) throw Fail(409, (s(body.lang) === 'es' || lang(ctx.sub.lang) === 'es') ? 'GrayCo ya aprobó este recibo — llame a la oficina para cambiarlo.' : 'GrayCo already approved this receipt — call the office to change it.');
  const j = srJob(ctx, body);
  if (!j.p) throw Fail(400, (s(body.lang) === 'es' || lang(ctx.sub.lang) === 'es') ? 'Ese PO no es de uno de sus trabajos. Escoja el trabajo.' : 'That PO is not one of your jobs. Pick the job.');
  const at = new Date().toISOString();
  let out = null;
  await x10Lib().kvCas(PGL().SUBR_KEY, function(v2){ const st = v2 && v2.list ? v2 : { v: 1, list: {} }; const r = st.list[id]; if (!r) return undefined;
    r.edits = arr(r.edits).concat([{ at: at, from: { pid: r.pid, po: r.po }, to: { pid: s(j.p.id), po: j.po } }]).slice(-10); r.pid = s(j.p.id); r.job = s(j.p.name); r.po = j.po; out = r; return st; });
  if (!out) throw Fail(404, 'That receipt is not yours.');
  await addEvent('receipt', sub, s(j.p.id), { receiptId: id, op: 'po', amount: out.amount, vendor: out.vendor, date: out.date, po: j.po, pid: s(j.p.id), note: out.note, files: arr(out.files) });
  try { await PGL().resolve([{ key: 'sub:' + id, pid: s(j.p.id), po: j.po, by: s(sub.company || sub.name) + ' (sub)', how: 'sub' }], await srDeps(ctx)); } catch (e) {}
  return { ok: true, receipt: srOut(out, false) };
}
/* the sub's home: their receipts (newest 40) + the ones waiting for a PO (with GrayCo's question, if asked) */
async function srHome(ctx){
  try {
    const v = await x10Lib().kvGet(PGL().SUBR_KEY), l = v && v.list ? v.list : {};
    const mine = Object.keys(l).map(function(k){ return l[k]; }).filter(function(r){ return r && s(r.subId) === s(ctx.sub.id); }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 40);
    const exps = mine.length ? await srExpenses() : [];
    const g = await x10Lib().kvGet(PGL().KEY), open = PGL().forSub(g, ctx.sub.id);
    const asked = {}; open.forEach(function(a){ asked[a.srid || a.mailId || a.id] = a; });
    const receipts = mine.map(function(r){ const o = srOut(r, srLocked(exps, r.id)); const a = asked[r.id]; if (a) { o.ask = (arr(a.asks).slice(-1)[0] || {}).text || ''; o.sug = a.sug && a.sug[0] ? { pid: a.sug[0].pid, job: a.sug[0].name, po: a.sug[0].po, why: a.sug[0].why } : null; } return o; });
    const poNeeded = open.map(function(a){ return { id: a.srid || '', alert: a.id, src: a.src, amount: a.amt, vendor: a.vendor, date: a.date, po: a.po, ask: (arr(a.asks).slice(-1)[0] || {}).text || '', sug: a.sug && a.sug[0] ? { pid: a.sug[0].pid, job: a.sug[0].name, po: a.sug[0].po, why: a.sug[0].why } : null }; })
      .filter(function(x){ return x.id || x.src === 'mail'; });
    return { receipts: receipts, poNeeded: poNeeded };
  } catch (e) { return { receipts: [], poNeeded: [] }; }
}
function SSCH(){ return require('./_lib/subsched.js'); }
/* patch SCHEDSYNC: one schedule — the sub's 📅 Propose / 🚫 Can't be there / ✓ Confirm, the PM's ✅ Approve / 📅 Pick / ✖ Decline (_lib/schedsync.js) */
function SY(){ return require('./_lib/schedsync.js'); }
function syDeps(data){
  return { holdCheck: async function(subId){ const sb = subById(data, subId); if (sb) await SH().schedGuard(sb, arr(data.projects), 'en', function(c, m, x){ return Fail(c, 'This sub’s insurance certificate (COI) has expired — no new dates until a current one is on file. An admin can override it on the job page (logged).', x); }); },   /* patch SUBREVIEW */
    jobOf: jobOf, pmOf: function(p){ return pmOf(data, p); }, addEvent: addEvent, msgInsert: function(){ return msgInsert.apply(null, arguments); }, rowIsSub: rowIsSub, data: data,
    kv: x10Lib(), core: function(){ return require('./portal.js')._core; }, today: todayCentral, Fail: Fail, crmData: function(){ return crmData(true); }, dbGet: dbGet, wall: function(t){ return require('./_lib/x10.js').wall(t); } };
}
function schedDeps(data){
  return { jobOf: jobOf, rowFor: rowFor, poOf: function(p){ return SW().poOf(p); }, pmOf: function(p){ return pmOf(data, p); }, addEvent: addEvent, msgInsert: function(){ return msgInsert.apply(null, arguments); },
    kv: x10Lib(), core: function(){ return require('./portal.js')._core; }, today: todayCentral, Fail: Fail,
    bell: sjBell, crew: function(p){ return SJ().crewEmails(data, p, ['pm', 'apm', 'super']); }, schedule: function(){ return arr(data.schedule); } };   /* patch SUBSCHED2: 🔔 the PM / APM / super, ⚠ same-day trades */
}
function jobOf(ctx, pid){ const p = ctx.jobs.find(function(j){ return s(j.id) === s(pid); }); if (!p) throw Fail(404, 'That job is not one of yours.'); return p; }
/* patch SCHEDREVIEW (owner 12/13, decision 6): the sub's own 📱 "Text me schedule reminders" switch in the sub portal (default OFF). It is the
   same setting as the bid portal's (gc_sub_texts subs[<CRM sub id>].self). Texts go only when this is on AND texting (Twilio) is set up;
   never in the sub quiet hours (6 PM – 7 AM) or ⏸ data-entry mode; STOP always wins (_lib/subtxt.js, sub-texts.js). Nothing is sent here. */
function textReadySubs(){ return !!(s(process.env.TWILIO_ACCOUNT_SID) && s(process.env.TWILIO_AUTH_TOKEN) && (s(process.env.TWILIO_FROM) || s(process.env.TWILIO_FROM_SUBS))); }
async function textOptOf(sub){
  try { const U = require('./_lib/subtxt.js'), set = U.settings(await x10Lib().kvGet(U.SETTINGS_KEY)), c = set.subs[s(sub.id)] || {}; return { on: c.self === true, at: s(c.selfAt), ready: textReadySubs(), blocked: c.staffOff === true }; }
  catch (e) { return { on: false, at: '', ready: textReadySubs(), blocked: false }; }
}
async function pTextOpt(ctx, body){
  const id = s(ctx.sub.id); if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(id)) throw Fail(400, 'Bad request');
  if (body && body.on != null) {
    const U = require('./_lib/subtxt.js'), on = body.on === true, at = new Date().toISOString();
    await x10Lib().kvCas(U.SETTINGS_KEY, function(v){ const set = U.settings(v), cur = set.subs[id] || { on: false, phone: '' }; const nx = Object.assign({}, cur, { selfAt: at }); if (on) nx.self = true; else delete nx.self; set.subs[id] = nx; return set; });
  }
  return { ok: true, textOpt: await textOptOf(ctx.sub) };
}
const DLE_N = {};   /* patch DLFIX: p-dl-error — at most 20 a sub an hour (per warm function) */
/* patch SUBNOCUST (owner 12/17): a sub never sees the customer's name — the home, job, schedule and document views go through one scrub
   (_lib/subnocust.js: the name, or a job title / paper title with it baked in, becomes the job's address) */
function NC(){ return require('./_lib/subnocust.js'); }
const NOCUST_ACTIONS = new Set(['p-home', 'p-job', 'p-sched', 'p-selfjob', 'p-sign-list', 'p-papers-sign', 'p-sched-req', 'p-avail']);
async function partnerAction(action, body, ctx){
  const out = await partnerAction0(action, body, ctx);
  return NOCUST_ACTIONS.has(action) && ctx && ctx.custList ? NC().scrub(out, ctx.custList) : out;
}
async function partnerAction0(action, body, ctx){
  const sub = ctx.sub;
  if (action === 'p-home') return pHome(ctx);
  if (/^p-team/.test(action)) return pTeam(ctx, action, body);   /* patch PORTALTEAM: 👥 My team */
  if (action === 'p-score') return pScore(ctx);
  if (action === 'p-avail' || action === 'p-avail-set') return pAvail(ctx, body, action);   /* patch X10: my schedule + the days I can't work */
  if (action === 'p-codes') return pCodes(ctx, body.projectId);   /* patch X10: the job's access codes — only on my scheduled days, every look logged */   /* patch AUTO7: the sub's own scorecard (Papers, at the bottom) */
  if (action === 'p-job') return pJob(ctx, body.projectId);
  if (action === 'p-dl-error') {   /* patch DLFIX: a plan / file download that failed after its quiet retry → the bid-site error log + digest, kind 'download' (no who, no file name kept; scrubbed) */
    if (ctx.preview) return { ok: true, skipped: true };
    const k = s(sub.id) || 'x', now = Date.now(), c = DLE_N[k] && now - DLE_N[k].at < 3600e3 ? DLE_N[k] : (DLE_N[k] = { at: now, n: 0 });
    if (++c.n > 20) return { ok: true, limited: true };
    return HUB().clientError({ kind: 'download', message: 'portal download failed: ' + clip(body.reason, 160), where: 'portal-download', call: clip(s(body.call).replace(/[^\w:-]/g, ''), 40) || 'p-bid-file', status: body.status, build: 'portal' }, { headers: { 'user-agent': ctx.ua || '' } }, k);
  }
  if (action === 'p-db') {   /* patch DAVIS (owner 12/23): 🏛 the sub's certified payroll — this sub's own weeks only (_lib/davisbacon.js) */
    return DB().partner(ctx, body, { cleanStrokes: cleanStrokes, signRefs: signRefs, storeFile: storeFile, event: function(kind, d){ return addEvent(kind, sub, null, d); } });
  }
  if (action === 'p-sign-paper') {   /* patch PORTALDOCS2: ✍️ sign a paper GrayCo posted (only here — the e-mail's link opens this) */
    const r = await SSG().sign({ sub: sub, ip: ctx.ip, ua: ctx.ua, cleanStrokes: cleanStrokes }, body);
    if (!r.ok) throw Fail(r.status || 409, r.error, r.replaced ? { replaced: true, to: r.to } : undefined);
    return r;
  }
  if (action === 'p-paper-file') {   /* patch PORTALDOCS2: ⬇ the paper / the signed copy — their own only */
    const ref = await SSG().fileRef(sub, s(body.id), s(body.which) === 'doc' ? 'doc' : 'signed');
    const u = ref ? (await signRefs([ref]))[ref] : '';
    if (!u) throw Fail(404, 'That file is not available.');
    return { ok: true, url: u };
  }
  if (action === 'p-measure') return pMeasure(ctx, body);   /* patch MEASURE */
  if (action === 'p-insp-req') return pInspReq(ctx, body);   /* patch INSPECT2: 📋 Request an inspection → the job's PM (superintendent on commercial) To-Do */
  if (action === 'p-upload') {
    if (body.projectId) jobOf(ctx, body.projectId);
    const f = await storeFile(body.data, body.name);
    const id = await addEvent('upload', sub, body.projectId ? s(body.projectId) : null, Object.assign({ purpose: clip(body.purpose, 20) }, f));
    await dbPatch('gc_sub_event', 'id=' + eq(id), { applied_at: new Date().toISOString(), applied_by: 'upload' });   /* a raw upload is not something for the CRM to file */
    return { ok: true, id: id, name: f.name, type: f.type };
  }
  if (action === 'p-upload-url') return bigUploadUrl(ctx, body);     /* patch SUBPORTAL3: an invoice PDF up to 15 MB, straight to file storage */
  if (action === 'p-upload-done') return bigUploadDone(ctx, body);
  if (action === 'p-scope') {
    const rows = await dbGet('gc_sub_scope', 'select=*&id=' + eq(body.id) + '&sub_id=' + eq(sub.id));
    const x = rows[0];
    if (!x || ['published', 'accepted', 'question'].indexOf(x.status) < 0) throw Fail(404, 'That scope is not available.');
    const now = new Date().toISOString();
    if (body.op === 'accept' || body.op === 'sign') {
      /* patch AUTO6 (owner 10/21): the sub agreement / change order is SIGNED — typed full name + the drawn signature
         (points on a 600 × 200 pad, like the customer portal), with the time, the IP and the version signed */
      if (Number(body.version) && Number(body.version) !== Number(x.version)) throw Fail(409, 'GrayCo changed this a moment ago. Look it over again, then sign.');
      const signName = clip(String(body.signName == null ? '' : body.signName).replace(/\s+/g, ' '), 80);
      if (signName.length < 3 || !/[A-Za-z\u00C0-\u024F]{2}/.test(signName)) throw Fail(400, 'Type your full name to sign.');
      if (body.agree !== true) throw Fail(400, 'Tick the box to agree, then sign.');
      /* LEGAL2-patch: E-SIGN / UETA consent before the signature */
      if (!body.esignConsent || body.esignConsent.agree !== true) throw Fail(400, 'Tick the box to agree to do business electronically, then sign.');
      const strokes = cleanStrokes(body.strokes);
      const sig = { esign: { agree: true, at: now, version: clip(body.esignConsent.version, 20) }, name: signName, strokes: strokes, at: now, ip: clip(ctx.ip || 'unknown', 60), ua: clip(ctx.ua || '', 200), version: Number(x.version), total: money(x.total), title: clip(x.title, 160), by: s(sub.id) };
      const d = Object.assign({}, x.data || {}, { signature: sig });
      const done = await dbPatch('gc_sub_scope', 'id=' + eq(x.id) + '&version=eq.' + Number(x.version), { status: 'accepted', accepted_at: now, accepted_version: x.version, data: d, updated_at: now }, true);
      if (Array.isArray(done) && !done.length) throw Fail(409, 'GrayCo changed this a moment ago. Look it over again, then sign.');
      await addEvent('scope', sub, x.project_id, { scopeId: x.id, kind: x.kind, op: 'accepted', signed: true, signedName: signName, signedAt: now, version: x.version, title: x.title, total: money(x.total) });
      return { ok: true, status: 'accepted', signed: true, signedName: signName, signedAt: now };
    }
    if (body.op === 'question') {
      const q = clip(body.text, 2000); if (!q) throw Fail(400, 'Type your question.');
      await dbPatch('gc_sub_scope', 'id=' + eq(x.id), { status: 'question', question: q, question_at: now, updated_at: now });
      await msgInsert(x.project_id, 's:' + sub.id, 'them', s(sub.contact || sub.name), (x.kind === 'co' ? 'Question on change order "' : 'Question on scope "') + clip(x.title, 80) + '": ' + q, []);
      await addEvent('scope', sub, x.project_id, { scopeId: x.id, kind: x.kind, op: 'question', version: x.version, title: x.title, question: q });
      return { ok: true, status: 'question' };
    }
    throw Fail(400, 'Bad request');
  }
  if (action === 'p-invoice' && body.otherJob === true) {
    /* patch SUBINVJOB (owner 12/15: "make sure subs can upload an invoice directly without being in the project … approve puts them on the
       job in the portal — that's when I forget to add them on the job"): a job the sub is NOT listed on. They type the street address
       (and the job / customer name if they know it) and attach the invoice. Nothing about GrayCo's other jobs is shown or answered here —
       no matching on this side: the CRM's own job matcher suggests the job, a person picks it in ✅ Approvals, and approving adds the sub. */
    const amount = money(body.amount);
    if (!(amount > 0) || amount > 1e7) throw Fail(400, 'Enter the invoice amount.');
    const addr = clip(body.jobAddr, 160);
    if (addr.replace(/[^A-Za-z0-9]/g, '').length < 6) throw Fail(400, 'Type the job’s street address.');
    const files = await uploadsOf(sub, [body.uploadId], null);
    if (!files.length) throw Fail(400, 'Attach your invoice (a PDF or a photo).');
    const today = require('./_lib/memday.js').day();
    const eid = newId('E');
    await dbPost('gc_sub_event', { id: eid, kind: 'invoice', project_id: null, sub_id: s(sub.id), data: { subName: s(sub.name || sub.company), invId: 'SPI_' + eid,
      amount: amount, po: clip(body.po, 40), invNum: clip(body.invNum, 40), note: clip(body.note, 500), notOnJob: true, jobAddr: addr, jobName: clip(body.jobName, 120),
      recvDate: today, payDate: payDateFor(today, ctx.data), files: files } });
    return { ok: true, id: 'SPI_' + eid, payDate: payDateFor(today, ctx.data), notOnJob: true };
  }
  if (action === 'p-invoice') {
    const p = jobOf(ctx, body.projectId);
    const amount = money(body.amount);
    if (!(amount > 0) || amount > 1e7) throw Fail(400, 'Enter the invoice amount.');
    { const g = await photoState(ctx, p); if (!g.ok) throw Fail(409, g.message, { photos: { need: g.need, have: g.have } }); }   /* patch SUBPHOTOS: enough photos from this sub on this job first */
    const files = await uploadsOf(sub, [body.uploadId], p.id);
    let scopeTitle = '';
    if (body.scopeId) { const sc = ctx.scopes.find(function(x){ return s(x.id) === s(body.scopeId) && s(x.project_id) === s(p.id); }); if (sc) scopeTitle = clip(sc.title, 120); }
    const today = require('./_lib/memday.js').day();
    const eid = newId('E');
    await dbPost('gc_sub_event', { id: eid, kind: 'invoice', project_id: s(p.id), sub_id: s(sub.id), data: { subName: s(sub.name || sub.company), invId: 'SPI_' + eid,
      amount: amount, po: clip(SW().poOf(p) || body.po, 40), invNum: clip(body.invNum, 40), note: clip(body.note, 500), scopeId: clip(body.scopeId, 80), scopeTitle: scopeTitle,
      recvDate: today, payDate: payDateFor(today, ctx.data), files: files } });
    return { ok: true, id: 'SPI_' + eid, payDate: payDateFor(today, ctx.data) };
  }
  if (action === 'p-invoice-make') return SIM().handle(ctx, body, simDeps(ctx));   /* patch SUBINVMAKE: ✍️ Make an invoice — the same 'invoice' event as p-invoice */
  if (action === 'p-invoice-pdf') return simPdf(ctx, body);                         /* patch SUBINVMAKE: the invoice's file (the made PDF, or the one they attached) */
  if (action === 'p-photos-add') {
    const p = jobOf(ctx, body.projectId);
    const files = await uploadsOf(sub, body.uploadIds, p.id);
    const inPhotos = Math.max(0, Math.min(50, Math.round(num(body.gphotos))));     /* sent straight into GrayCo Photos (sub-photos) */
    if (!files.length && !inPhotos) throw Fail(400, 'Add a photo first.');
    await addEvent('photos', sub, p.id, { note: clip(body.note, 500), files: files, gphotos: inPhotos, tag: /^after$/i.test(s(body.tag)) ? 'After' : 'During' });   /* SUBAFTER */
    return { ok: true, count: files.length + inPhotos };
  }
  if (action === 'p-progress') {
    const p = jobOf(ctx, body.projectId);
    const pct = Math.max(0, Math.min(100, Math.round(num(body.pct))));
    await addEvent('progress', sub, p.id, { pct: pct, note: clip(body.note, 1000), files: await uploadsOf(sub, body.uploadIds, p.id) });
    return { ok: true, pct: pct };
  }
  if (action === 'p-punch') {
    const p = jobOf(ctx, body.projectId);
    const item = arr(ctx.data.punch).find(function(x){ return s(x.id) === s(body.punchId) && s(x.pid) === s(p.id) && punchIsSub(x, sub); });
    if (!item) throw Fail(404, 'That punch item is not yours.');
    await addEvent('punch', sub, p.id, { punchId: s(item.id), item: clip(item.item, 200), note: clip(body.note, 500), files: await uploadsOf(sub, [body.uploadId], p.id) });
    return { ok: true };
  }
  if (action === 'p-paper-typed') return require('./_lib/denynote.js').typed(body, { sub: sub, company: s(sub.company || sub.name), by: s(sub.contact || sub.name) + ' (sub portal)', via: 'sub portal' }).catch(function(e){ throw Fail(e.status || 500, e.status ? e.message : 'Could not save it just now — try again in a minute.'); });   /* patch DENYNOTE: ✍ Enter it by hand (their own session's sub only) */
  if (action === 'p-paper') {
    const k = low(body.paper);
    if (['w9', 'coi', 'agreement', 'lien', 'wc', 'license'].indexOf(k) < 0) throw Fail(400, 'Bad request');   /* patch PAPERS1: + workers' comp, license */
    const files = await uploadsOf(sub, [body.uploadId], null);
    if (!files.length) throw Fail(400, 'Add the file first.');
    const exp = ymd(body.exp);
    if ((k === 'coi' || k === 'wc') && !exp) throw Fail(400, 'Enter the date the insurance runs out.');
    let pid = null; if (body.projectId) pid = s(jobOf(ctx, body.projectId).id);
    await addEvent('paper', sub, pid, { paper: k, exp: exp, files: files });
    return { ok: true };
  }
  if (action === 'p-msgs') {
    const p = jobOf(ctx, body.projectId);
    return threadOut(p.id, 's:' + sub.id, 'them', ctx.preview === true);   /* patch SUBJOBS: a preview marks nothing read */
  }
  if (action === 'p-send') {
    const p = jobOf(ctx, body.projectId);
    const files = await uploadsOf(sub, body.uploadIds, p.id);
    const text = clip(body.text, 4000);
    if (!text && !files.length) throw Fail(400, 'Type a message.');
    const tmA = await teamMemberBySession(ctx.sess, 'sub');   /* patch PORTALTEAM: a coworker writes under their own name */
    const m = await msgInsert(p.id, 's:' + sub.id, 'them', tmA ? s(tmA.name) : s(sub.contact || sub.name), text, files);
    /* patch SUBFLOW: the job's PM hears it at once (a phone push + staff text, the job-message rules: 🌙 quiet hours, 🏖 Away, one per 5
       minutes per thread; no PM → the owners) — it was only a 🔔 For you line in the CRM; ↩ Reply in the job's 💬 Messages answers here */
    let pmTold = false; try { const nr = await CMN.run({ email: 'sub@portal.invalid', name: s(sub.name) }, { pid: s(p.id), msgId: 'SPM_' + m, text: '💬 ' + s(sub.name) + ' (sub portal): ' + (text || '📎 ' + files.length + ' file(s)').slice(0, 1800), head: s(sub.name) + ' (sub portal) on ' + (s(p.name) || 'a job') }); pmTold = !!(nr && nr.ok && arr(nr.to).length); } catch (e) {}
    return { ok: true, id: m, pmTold: pmTold };
  }
  if (action === 'p-late') {   /* patch SUBTXT: "Can't make it / running late" → the job's PM at once (push, 🔴 To-Do, e-mail) + this thread */
    const p = jobOf(ctx, body.projectId);
    const r = await require('./sub-texts.js')._lib.portalLate(sub, p, body || {});
    if (!r.ok) throw Fail(400, r.error || 'Type what is going on.');
    await msgInsert(p.id, 's:' + sub.id, 'them', s(sub.contact || sub.name), '⚠️ ' + r.words, []);
    return { ok: true };
  }
  if (action === 'p-checkin') {   /* patch SUBPHOTOS: "📍 I'm here" / "✅ Done for today" — optional, nothing depends on them */
    const p = jobOf(ctx, body.projectId);
    const op = body.op === 'done' ? 'done' : 'here';
    const id = await addEvent('checkin', sub, p.id, { op: op, day: todayCentral(), note: clip(body.note, 500) });
    return { ok: true, id: id, op: op, day: todayCentral() };
  }
  if (action === 'p-photo-state') { const p = jobOf(ctx, body.projectId); const g = await photoState(ctx, p); return { ok: true, need: g.need, have: g.have, days: g.days, invoiceOk: g.ok, message: g.message || '' }; }
  if (action === 'p-lang') {
    await addEvent('lang', sub, null, { lang: lang(body.lang) });
    return { ok: true };
  }
  if (action === 'p-photos') {
    const p = jobOf(ctx, body.projectId);
    return { ok: true, photos: await allPhotos(ctx, p) };   /* patch SUBPORTAL3: ALL the job's GrayCo Photos (sub-photos rules) + the sub's own */
  }
  if (action === 'p-photos-code') return { ok: true, code: await photosCode(sub, ctx.jobs.map(function(j){ return s(j.id); })) };
  if (action === 'p-bids') return bidsAccept(sub, body);
  if (action === 'p-bidjobs') return pBidJobs(sub);               /* patch SUBBIDS: 📋 Jobs to bid — the bid site's open jobs this sub may bid on + their own bid */
  if (action === 'p-bid-save') return pBidSave(sub, body);
  if (action === 'p-bid-note-reply' || action === 'p-bid-note-seen') return pBidNote(sub, action, body);   /* patch BIDNOTE: answer GrayCo's note on their bid */
  if (action === 'p-bid-intent' || action === 'p-bid-view' || action === 'p-bid-note-read') return pBidIntent(sub, action, body);   /* patch BIDREMIND2: ✋ I'm bidding / 🚫 Not bidding, opened, 🔔 read */
  if (action === 'p-bid-ask') return pBidAsk(sub, body);
  if (action === 'p-receipt') return pReceipt(ctx, body);         /* patch POGUARD: 🧾 Send a receipt / expense — with its PO (or "I don't know" → the No-PO alert) */
  if (action === 'p-receipt-po') return pReceiptPo(ctx, body);   /* patch POGUARD: ✏️ Add / fix the PO on their own receipt until it is approved */
  /* patch SUBREVIEW (owner 12/14): an expired COI while on an active job → no NEW dates (cancel / confirm an existing day still work) */
  if ((action === 'p-sched' && s(body.op) === 'save') || (action === 'p-sched-req' && (s(body.kind) === 'propose' || (s(body.kind) === 'cant' && s(body.date))))) await SH().schedGuard(sub, arr(ctx.data.projects), lang(sub.lang), Fail);
  if (action === 'p-bids-open') return pBidsOpen(ctx);   /* patch SUBREVIEW: the same sign-in on the bid site */
  if (action === 'p-sched-req') return SY().partner(ctx, body, syDeps(ctx.data));   /* patch SCHEDSYNC */
  if (action === 'p-selfjob') return SJ().partner(ctx, body, sjDeps(ctx));   /* patch SUBSCHED2: ➕ I'm working at a job not listed */
  if (action === 'p-sched') return SSCH().partner(ctx, body, schedDeps(ctx.data));   /* patch SUBSCHED: 📅 My schedule for this job (list / save / cancel) */
  if (action === 'p-textopt') return pTextOpt(ctx, body);   /* patch SCHEDREVIEW: 📱 "Text me schedule reminders" — the sub's own opt-in */
  if (action === 'p-link-state') {   /* patch DLFIX-DRIVE: may this sub open a bid job's Drive link yet (else the PDF copy / the "not shared yet" box) */
    const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
    const c = await bidCtx(sub);
    if (!c.linked || !c.approved || !c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
    return HUB().linkState(c.who, { jobId: jobId, url: s(body.url) }, { scope: c.sc });
  }
  if (action === 'p-bid-file') return pBidFile(sub, body);   /* patch PLANDLHOT: one plan / scope / addendum file — a fresh link on every tap */
  if (action === 'p-bid-zip') return pBidZip(sub, body);   /* patch SUBFLOW: ⬇ All plans (ZIP) */
  if (action === 'p-plan-request') return pPlanRequest(ctx, body);   /* patch SUBPLANS: 📄 Request plans on an awarded job with none shared */
  if (action === 'p-bid-request') return pBidRequest(sub, body);   /* patch PLANREQ: 📩 Request plans / more info */           /* patch BIDPOST: ❓ Ask a question about a job */         /* patch SUBBIDS: send / update their bid (papers first) */
  throw Fail(400, 'Bad request');
}
/* photos a sub may see (until the GrayCo Photos API takes over): their own photos on the job, and the job's
   photos GrayCo shared with subs (a job document that is a picture, not marked "hide from subs") */
async function jobPhotos(data, p, sub){
  const ev = await dbGet('gc_sub_event', 'select=data,created_at&kind=in.(photos,progress,punch)&project_id=' + eq(p.id) + '&sub_id=' + eq(sub.id) + '&order=created_at.desc&limit=200');
  const items = [];
  ev.forEach(function(e){ arr((e.data || {}).files).forEach(function(f){ if (/^image\//.test(s(f.type))) items.push({ ref: f.ref, at: ymd(e.created_at), by: 'you' }); }); });
  arr(data.projectDocs).filter(function(d){ return s(d.pid) === s(p.id) && refPath(d.ref) && /image|photo|jpe?g|png/i.test(s(d.type) + ' ' + s(d.cat)) && d.hideFromSubs !== true && d.deleted !== true; })
    .forEach(function(d){ items.push({ ref: d.ref, at: ymd(d.uploadedAt || d.uploaded || d.savedAt), by: 'GrayCo' }); });
  const signed = await signRefs(items.map(function(x){ return x.ref; }));
  return items.map(function(x){ const u = signed[x.ref]; return u ? { t: u, f: u, at: x.at, by: x.by } : null; }).filter(Boolean).slice(0, 400);
}
/* patch SUBPORTAL3 (owner 11/02: "all photos should be in the sub portal from GrayCo Photos; the sub portal should have everything they
   need on it to do work at the customer's house") ─────────────────────────────────────────────────────────────────────────────────
   • photos: EVERY photo of the job in GrayCo Photos (GrayCo's uploads whether or not the customer sees them, the job's CompanyCam
     photos, other uploads), never one a person marked "Hidden from subs" — the rule is sub-photos.js / _lib/cc-vis.js (subsOf / subsSee);
     then the sub's own portal photos that are not in GrayCo Photos. Small copies (t) for the grid, the picture (f) to enlarge. No notes,
     no names, no customer flags.
   • documents: the job's plans / drawings / specs (Files & Docs, by category or name) and any file a person shared with subs
     (shareSubs: true); never one marked hideFromSubs, never a proposal, estimate, contract, invoice, insurance / claim paper or price. */
function SS(){ return require('./_lib/subsafe.js'); }
function SSC(){ return require('./_lib/subscope.js'); }   /* patch SUBSCOPE */
function SPH(){ return require('./sub-photos.js')._core; }
async function allPhotos(ctx, p){
  const kv = await kvRead(['gc_photos']);
  let list = [];
  try { list = await SPH().jobPhotos(Object.assign({}, ctx.data, { gc_photos: kv.gc_photos }), p, 'sub', ctx.sub); } catch (e) { list = []; }
  const inG = new Set();
  arr(kv.gc_photos).forEach(function(r){ if (s(r.jobId) === s(p.id) && r.deleted !== true) [r.ref, r.annotatedRef, r.thumbRef].forEach(function(x){ if (s(x)) inG.add(s(x)); }); });
  const out = list.map(function(x){ const o = { t: x.t, f: x.f, at: s(x.at), tag: s(x.tag), src: s(x.src) || 'grayco' }; if (x.mine) o.mine = true; return o; });
  const ev = await dbGet('gc_sub_event', 'select=data,created_at&kind=in.(photos,progress,punch)&project_id=' + eq(p.id) + '&sub_id=' + eq(ctx.sub.id) + '&order=created_at.desc&limit=200');
  const own = [];
  ev.forEach(function(e){ arr((e.data || {}).files).forEach(function(f){ if (/^image\//.test(s(f.type)) && refPath(f.ref) && !inG.has(s(f.ref))) { inG.add(s(f.ref)); own.push({ ref: f.ref, at: ymd(e.created_at) }); } }); });
  const signed = await signRefs(own.map(function(x){ return x.ref; }));
  own.forEach(function(x){ const u = signed[x.ref]; if (u) out.push({ t: u, f: u, at: x.at, tag: '', src: 'sub', mine: true }); });
  out.sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  return out.slice(0, 500);
}
const SUBDOC_OK = /plan|drawing|blue.?print|\bspec|survey|elevation|layout|architect|engineer|structural|submittal|cut.?sheet|install(ation)? (guide|instructions)/i;
const SUBDOC_NO = /proposal|estimate|contract|invoice|insurance|\bclaim|carrier|adjust|\bcost|budget|pric|\bbid|quote|agreement|w-?9|\bcoi\b|payment|check|receipt|lien|statement|change.?order|xactimate|scope of loss|\btax|payroll|commission|profit|margin|\$/i;
/* patch PORTALDOCS (owner 12/2): among the papers a sub may see (the rule above is unchanged), a newer posted version replaces an unsigned
   one (it is archived in the CRM, off this portal) and is added beside a signed one ("— v2 (new)") — /docver-core.js, the CRM's same rule */
function DVR(){ return require('../../docver-core.js'); }
function SSG(){ return require('./_lib/subsign.js'); }   /* patch PORTALDOCS2 */
/* patch PAYROLLWALL: a certified payroll shows only to the sub it is for; GrayCo's own to no sub, also when its folder says "Show in Sub Portal" */
function payWall(d, p, sub, data){ const C = require('../../subsign-core.js'), y = C.payroll(d, p, data); if (!y) return false; return y.own || (y.signed && !y.sub) || (!!y.sub && s(y.sub.id) !== s(sub && sub.id)); }
function subDocPick(data, p, sub){
  const pick = arr(data.projectDocs).filter(function(d){
    if (s(d.pid || d.projectId) !== s(p.id) || d.deleted === true || d.hideFromSubs === true || d.hideSubs === true || !refPath(d.ref)) return false;
    if (s(d.subOnly) && (!sub || s(sub.id) !== s(d.subOnly))) return false;   /* patch PORTALDOCS2: posted to ONE sub's portal (📄 Post a document) */
    if (payWall(d, p, sub, data)) return false;   /* patch PAYROLLWALL */
    if (d.shareSubs === true) return true;
    const t = s(d.cat) + ' | ' + s(d.name) + ' | ' + s(d.kind);
    return SUBDOC_OK.test(t) && !SUBDOC_NO.test(t);
  });
  let res = null; try { res = DVR().resolve(pick); } catch (e) { res = null; }
  return pick.filter(function(d){ return !(res && DVR().hidden(res, d.id)); }).map(function(d){
    const inf = res && res.of(d.id);
    return inf && inf.versioned ? Object.assign({}, d, { name: DVR().portalTitle(d.name, inf) }) : d;
  }).slice(0, 60);
}
/* patch MEASURE: 📐 Measure on a plan in the job's Plans & documents → the bid site's measure tool for that one file (a signed 12-hour
   ticket: this sub, this job, this file; their takeoff is saved to them on the server) */
async function pMeasure(ctx, body){
  if (body.jobId) return pBidMeasure(ctx.sub, body);
  const p = jobOf(ctx, body.projectId);
  const d = subDocPick(ctx.data, p, ctx.sub).find(function(x){ return clip(SS().clean(x.name) || 'File', 120) === s(body.name); });
  if (!d) throw Fail(404, 'That plan is not shared with you.');
  const type = s(d.type) || (/\.pdf$/i.test(s(d.ref)) ? 'application/pdf' : '');
  if (!/pdf|image/.test(type + ' ' + s(d.ref))) throw Fail(415, 'Only a PDF or a picture can be measured.');
  const tk = require('./_lib/takeoffs.js').mint({ sub: ctx.sub.id, pid: p.id, ref: refPath(d.ref), name: clip(SS().clean(d.name) || 'File', 120), type: type, job: clip(SS().clean(p.name), 120) });
  return { ok: true, url: bidsBase() + '/#measure=' + tk };
}
async function subDocs(data, p, sub){
  const pick = subDocPick(data, p, sub);
  const signed = await signRefs(pick.map(function(d){ return d.ref; }));
  return pick.map(function(d){ const u = signed[s(d.ref)]; return u ? { name: clip(SS().clean(d.name) || 'File', 120), cat: clip(d.cat, 40), type: s(d.type) || (/\.pdf$/i.test(s(d.ref)) ? 'application/pdf' : ''), url: u, at: ymd(d.uploadedAt || d.uploaded || d.savedAt) } : null; }).filter(Boolean);
}
/* patch SUBPORTAL3 (owner 11/02: "be able to upload a PDF for an invoice in the sub portal, and that invoice PDF goes into the CRM also")
   A file too big for the function's body (a scanned invoice PDF, up to 15 MB) goes from the phone straight into the CRM's private
   bucket crm-files with a one-time signed upload link (never overwriting a file that is there), named by its SHA-256 like every CRM
   file. Then p-upload-done checks the stored file really is a PDF / picture and records it as the sub's upload — from there it is the
   same as p-upload (p-invoice attaches it; the CRM files it into Sub Invoices, the invoice's files, 📋 Approvals). */
const BIG_MAX = 15 * 1024 * 1024;
const BIG_TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };
async function bigUploadUrl(ctx, body){
  const hash = low(body.hash), type = s(body.type).toLowerCase(), size = Math.round(num(body.size));
  if (!/^[0-9a-f]{64}$/.test(hash)) throw Fail(400, 'Bad request');
  const ext = BIG_TYPES[type]; if (!ext) throw Fail(415, 'Send a PDF or a photo.');
  if (!(size > 0) || size > BIG_MAX) throw Fail(413, 'That file is too big (15 MB at most).');
  if (body.projectId) jobOf(ctx, body.projectId);
  const path = hash + '.' + ext;
  let r; try { r = await fetch(sbUrl() + '/storage/v1/object/upload/sign/crm-files/' + path, { method: 'POST', headers: H(), body: '{}' }); } catch (e) { throw Fail(503, 'File storage cannot be reached just now. Try again in a minute.'); }
  const j = await r.json().catch(function(){ return {}; });
  if (!r.ok) { if (r.status === 409 || /exist|duplicate/i.test(JSON.stringify(j))) return { ok: true, exists: true, path: path }; throw Fail(502, 'The file could not be stored (' + r.status + '). Try again.'); }
  const u = s(j.url || j.signedURL || j.signedUrl);
  if (!/token=/.test(u)) throw Fail(502, 'The file could not be stored. Try again.');
  /* apikey: the PUBLIC anon key the storage gateway asks for (as the bid site's uploads send it); the one-time token is the permission */
  return { ok: true, path: path, url: /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u, apikey: process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON, max: BIG_MAX };
}
async function bigUploadDone(ctx, body){
  const path = s(body.path); if (!/^[0-9a-f]{64}\.(pdf|jpg|png|webp|heic)$/.test(path)) throw Fail(400, 'Bad request');
  let pid = null; if (body.projectId) pid = s(jobOf(ctx, body.projectId).id);
  let r; try { r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { headers: Object.assign(keyHeaders(svcKey()), { Range: 'bytes=0-63' }) }); } catch (e) { r = null; }
  if (!r || !(r.ok || r.status === 206)) throw Fail(409, 'The file did not arrive. Try again.');
  let head = Buffer.alloc(0); try { head = Buffer.from(await r.arrayBuffer()); } catch (e) {}
  const type = sniff(head.length >= 12 ? head : Buffer.concat([head, Buffer.alloc(12)]));
  if (!type || FILE_TYPES[type] !== path.split('.').pop().replace('jpeg', 'jpg')) throw Fail(415, 'Send a PDF or a photo.');
  const f = { ref: 'sb:crm-files/' + path, name: clip(body.name || ('invoice.' + path.split('.').pop()), 120), type: type, size: Math.round(num(body.size)) || 0, hash: path.split('.')[0] };
  const id = await addEvent('upload', ctx.sub, pid, Object.assign({ purpose: clip(body.purpose, 20), big: true, uploadedBy: 'Uploaded by ' + s(ctx.sub.company || ctx.sub.name) + ' (sub)' }, f));
  await dbPatch('gc_sub_event', 'id=' + eq(id), { applied_at: new Date().toISOString(), applied_by: 'upload' });   /* a raw upload is not something for the CRM to file */
  return { ok: true, id: id, name: f.name, type: f.type };
}
/* "You're invited to bid": the bid-site account (sp_rows users, as the bid site keeps it) waits for an owner's approval */
async function bidsAccept(sub, body){
  if (!okEmail(sub.email)) throw Fail(400, 'GrayCo needs your e-mail on file first — call ' + OFFICE_PHONE + '.');
  const email = low(sub.email);
  const rows = await dbGet('sp_rows', 'select=key,id,data&collection=eq.users&email=' + eq(email));
  const now = new Date().toISOString();
  let profile = rows[0] && rows[0].data;
  if (profile && profile.role !== 'sub') throw Fail(409, 'That e-mail belongs to a GrayCo account. Call ' + OFFICE_PHONE + '.');
  if (!profile) {
    const pw = String(body.password || '');
    if (pw.length < 8) throw Fail(400, 'Choose a password with at least 8 characters.');
    const cr = await fetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: H(),
      body: JSON.stringify({ email: email, password: pw, email_confirm: true, user_metadata: { name: clip(sub.contact || sub.name, 80), portal: 'sub' } }) });
    let uid = '';
    if (cr.ok) { const j = await cr.json().catch(function(){ return {}; }); uid = s(j.id || (j.user && j.user.id)); }
    else { const t = await cr.text().catch(function(){ return ''; }); if (!/already|registered|exists/i.test(t)) throw Fail(502, 'The bid site sign-in could not be made (' + cr.status + ').'); }
    profile = { id: 'u_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), authUserId: uid, username: email, email: email, role: 'sub', approved: false,
      name: clip(sub.contact || sub.name, 80), phone: clip(sub.phone, 40), company: clip(sub.company || sub.name, 120), trades: s(sub.trade) ? [clip(sub.trade, 60)] : [],
      crmSubId: s(sub.id), bidsRequested: true, bidsRequestedAt: now, lang: lang(sub.lang), createdAt: now };
  } else {
    if (profile.approved === true) return { ok: true, state: 'approved' };
    profile = Object.assign({}, profile, { crmSubId: profile.crmSubId || s(sub.id), bidsRequested: true, bidsRequestedAt: now, bidsRevoked: false });
  }
  await dbPost('sp_rows?on_conflict=key', [{ key: 'users/' + profile.id, collection: 'users', id: profile.id, user_id: profile.id, email: email, data: profile, updated_at: now, updated_by: 'portal' }],
    'resolution=merge-duplicates,return=minimal');
  /* patch NOTIFYROUTE (owner 12/9, decision 1): a sub asking for the bid site is a sub sign-up → the OFFICE only (the request card stays in
     the CRM: Subs tab → Bid site requests); one request = one notice (ledger gc_notify_told) */
  const NR = require('./_lib/route.js');
  if (await NR.once('signup:' + (s(profile.id) || email))) { const rt = await NR.routeNow('sub_signup', {}); if (rt.to.length) await sendMail(rt.to, 'Bid site request — ' + s(sub.company || sub.name),
    mailHtml('Approve a company for the bid site', s(sub.company || sub.name) + ' (' + s(sub.trade) + ') asked to bid on GrayCo jobs at bids.grayco-cs.com. Approve or deny it in the CRM: Subs tab → Bid site requests, or the 🔨 Sub Portal tab → Pending Subs.', '', { href: 'https://crm.grayco-cs.com/?approvals=1', label: 'Open ✅ Approvals' })); }
  return { ok: true, state: 'waiting' };
}

/* patch SUBBIDS (owner 11/11: "a sub should see and bid on our open bid jobs from their own portal, not a separate site") ──────────
   📋 Jobs to bid on the sub's Home. The bid site's own rules and records, never a copy of them:
   • the sub's bid-site profile = the sp_rows users row (role 'sub') with the sub's e-mail (or the one GrayCo linked: crmSubId) —
     the link bidsAccept makes; none yet → linked:false and the page offers "Join GrayCo bids" (bidsAccept)
   • which jobs: subportal.js subScope() — an approved profile; never a draft or a deleted job; public, or private and invited;
     open (not closed / won / lost). A job they already bid on stays listed (their bid's status), without the form once it is closed.
   • the bid: written by subportal.js saveCollection('bids') as that sub — the same record (id, jobId, userId, userName, userCompany,
     userEmail, userPhone, amount, scope, notes, docs, submittedAt, updatedAt), the same "already decided can't change" and "job open
     for bids" rules, the same 'new-bid' e-mail to the job's PM / estimator (PORTAL_MAIL_OFF respected there)
   • papers first: W-9, general liability and workers' comp on file in the bid site's My Documents (subdocs:<profileId>), not expired
   • only their own bid, ever: never another sub's name, bid or amount, never bid results / ranks. */
const BID_PAPERS = [['w9', 'W-9'], ['insurance_general', 'General liability insurance (GL)'], ['insurance_workers_comp', "Workers' comp insurance (WC)"]];
function HUB(){ return require('./subportal.js')._hub; }
function bidJobId(v){ const t = s(v); return /^[^\/\s"]{1,120}$/.test(t) ? t : ''; }
async function bidProfileOf(sub){
  if (okEmail(sub.email)) {
    const r = (await dbGet('sp_rows', 'select=id,email,data&collection=eq.users&email=' + eq(low(sub.email)))).map(function(x){ return x.data || {}; }).find(function(u){ return u.role === 'sub'; });
    if (r) return r;
  }
  const all = await dbGet('sp_rows', 'select=id,data&collection=eq.users&order=key.asc');
  return all.map(function(x){ return x.data || {}; }).find(function(u){ return u.role === 'sub' && s(u.crmSubId) && s(u.crmSubId) === s(sub.id); }) || null;
}
function bidWho(p){ const ap = p.approved === true && p.bidsRevoked !== true; let pb = false; try { pb = !ap && HUB().pendingBidder(p); } catch (e) { pb = false; }
  return { email: low(p.email), uid: s(p.authUserId), staff: null, profile: p, isAdmin: false, isSub: true, approved: ap, mayBid: ap || pb }; }   /* patch PORTALOPEN: a not-yet-approved sub may bid (award waits) */
async function bidPapers(profileId, profile){
  const rows = await dbGet('sp_rows', 'select=id,data&key=' + eq('subdocs/' + profileId));
  let items = arr(rows[0] && rows[0].data && rows[0].data.items);
  if (profile) try { items = HUB().mergeCrm(items, await HUB().crmPapersOf(profile)); } catch (e) {}   /* patch PAPERS1: the CRM sub record counts */
  const today = require('./_lib/memday.js').day();
  const out = { ok: true, missing: [], expired: [], have: [] };
  BID_PAPERS.forEach(function(k){
    const docs = items.filter(function(d){ return s(d.type) === k[0]; });
    if (!docs.length) { out.missing.push(k[0]); return; }
    const cur = docs.filter(function(d){ const e = ymd(d.expirationDate); return !e || e >= today; });
    if (!cur.length) { out.expired.push(k[0]); return; }
    const exp = cur.map(function(d){ return ymd(d.expirationDate); }).filter(Boolean).sort().pop() || '';
    out.have.push({ type: k[0], exp: exp });
  });
  out.ok = !out.missing.length && !out.expired.length;
  return out;
}
function bidStatus(b){ return b.accepted ? 'accepted' : b.rejected ? 'rejected' : 'pending'; }
function myBidOut(b){ if (b && (b.amountStaff || b.subOriginal)) { b = Object.assign({}, b); if (b.subOriginal) b.amount = b.subOriginal.amount; else b.amount = null; }   /* patch BIDPATH BIDPRICE: GrayCo's price edits are staff-only — the sub sees their own */
  return b ? { trade: clip(b.trade, 80), inclusions: clip(b.inclusions, 4000), exclusions: clip(b.exclusions, 4000), notesOwn: clip(b.notesOwn != null ? b.notesOwn : b.notes, 4000), files: arr(b.docs).filter(function(f){ return f && f.name; }).map(function(f){ return { name: clip(f.name, 160) }; }).slice(0, 10), lines: arr(b.lines).map(function(l){ return { id: s(l.id), amount: l.amount, note: clip(l.note, 300) }; }), id: s(b.id), amount: money(b.amount), notes: clip(b.notes, 4000), submittedAt: s(b.submittedAt), updatedAt: s(b.updatedAt), status: bidStatus(b), award: awardOut(b), hasPdf: bidHasPdf(b.docs),
  /* patch BIDMANUAL (owner 12/1): part of the bid accepted — which parts, the accepted amount (no GrayCo names) */
  partial: b.partial === true, acceptedAmount: b.partial === true ? money(b.acceptedAmount) : undefined,
  parts: b.accept && b.accept.state && b.accept.state !== 'open' ? arr(b.accept.parts).map(function(p){ return { label: clip(p.label, 200), amount: p.amount == null ? null : money(p.amount), state: s(p.state), reason: clip(p.reason, 500) }; }).slice(0, 40) : undefined } : null; }
/* patch BIDSCOPE: an awarded bid — when, the GrayCo PM to call, what GrayCo asks them to confirm (the CRM's award confirm sheet) */
function awardOut(b){
  if (!b || !b.accepted) return null;
  const pm = b.awardPm && typeof b.awardPm === 'object' ? b.awardPm : {};
  return { po: clip(b.awardPo, 30), at: s(b.acceptedAt).slice(0, 25), pm: { name: clip(pm.name, 120), phone: clip(pm.phone, 40), email: okEmail(low(pm.email)) ? low(pm.email) : '' },
    confirm: (Array.isArray(b.awardExclusions) ? b.awardExclusions : []).map(function(x){ return clip(x, 200); }).filter(Boolean).slice(0, 25), byEmail: !!b.fromEmailBid };
}
function linkList(v){ return arr(v).map(function(l){ const u = s(l.url); return /^https:\/\/[^\s"<>]{4,1500}$/i.test(u) ? { url: u, label: clip(l.label, 120) || u.replace(/^https:\/\//, '').split('/')[0] } : null; }).filter(Boolean).slice(0, 20); }
function tradesOf(v){ return Array.isArray(v) ? v.map(function(x){ return s(x && typeof x === 'object' ? x.trade : x); }).filter(Boolean).join(', ') : s(v); }
async function bidCtx(sub){
  const p = await bidProfileOf(sub);
  if (!p) return { linked: false, approved: false };
  const who = bidWho(p);
  if (!who.mayBid) return { linked: true, approved: false, profile: p, who: who };   /* patch PORTALOPEN: approved, or signed up and not blocked / denied */
  const sc = await HUB().subScope(who);
  return { linked: true, approved: true, profile: p, who: who, sc: sc };
}
async function pBidJobs(sub){
  const c = await bidCtx(sub);
  if (!c.linked) return { ok: true, linked: false, approved: false, canJoin: okEmail(sub.email), url: bidsBase(), docs: { ok: false, missing: BID_PAPERS.map(function(k){ return k[0]; }), expired: [] }, jobs: [] };
  const docs = await bidPapers(c.profile.id, c.profile);
  if (!c.approved) return { ok: true, linked: true, approved: false, url: bidsBase(), docs: docs, jobs: [] };
  const sc = c.sc, mine = {}, invited = new Set(sc.invites.map(function(r){ return s(r.job_id); }));
  sc.myBids.forEach(function(r){ if (s(r.user_id) === s(c.profile.id)) mine[s(r.job_id)] = r.data || {}; });
  let bnT = {}; try { bnT = await require('./_lib/bidnote.js').portalMine(c.who, sc, mine); } catch (e) { bnT = {}; }   /* patch BIDNOTE: GrayCo's notes on their bid; their e-mailed bid shows as theirs */
  const ids = Object.keys(sc.jobs);
  try { await require('./_lib/driveopen.js').sweep(ids.map(function(id){ return sc.jobs[id].data; }), 4000); } catch (e) {}   /* patch DRIVEOPEN3: subs on portal.grayco-cs.com (📋 Jobs to bid) — their jobs' Drive links open for anyone with the link, like the bid site */
  const plans = {}, planRaw = {};   /* patch BIDFORM */
  if (ids.length) {
    const H2 = HUB(), rows = await H2.listRows([H2.eq('collection', 'plans'), H2.inList('id', ids)]);
    const items = {}; rows.forEach(function(r){ planRaw[s(r.id)] = (r.data && r.data.items) || []; items[s(r.id)] = H2.subPlans(r.data && r.data.items, sc.jobs[s(r.id)] && sc.jobs[s(r.id)].data).slice(0, 60).map(function(f){ return { name: clip(f.name, 160) || 'Plan', category: clip(f.category, 60), type: clip(f.type, 60), fileRef: s(f.fileRef) }; }).filter(function(f){ return f.fileRef; }); });
    try { await H2.signAll(items); } catch (e) {}
    Object.keys(items).forEach(function(id){ plans[id] = items[id].map(function(f){ return /^https:\/\//.test(s(f.dataUrl)) ? { name: f.name, category: f.category, type: f.type, url: f.dataUrl } : null; }).filter(Boolean); });
  }
  const trades = Array.isArray(c.profile.trades) ? c.profile.trades : [];
  /* patch BIDPOST: the Q&A — their own questions, and every answer GrayCo shared with all bidders (no names) */
  const qs = {};
  if (ids.length) { try { (await HUB().listRows([HUB().eq('collection', 'questions'), HUB().inList('job_id', ids)])).forEach(function(r){ const q = r.data || {};
    if (s(q.userId) !== s(c.profile.id) && !(q.visibility === 'public' && s(q.answer))) return;
    (qs[s(q.jobId)] = qs[s(q.jobId)] || []).push({ id: s(q.id), body: clip(q.body, 4000), at: s(q.at), answer: clip(q.answer, 8000), answeredAt: s(q.answeredAt), mine: s(q.userId) === s(c.profile.id), shared: q.visibility === 'public' }); }); } catch (e) {} }
  /* patch SUBFLOW: the messages between GrayCo and this sub on each bid job — the bid site's, and the CRM job's sub thread when the bid job is
     linked to one (a ↩ Reply from the CRM / GrayCo Field lands in one of the two) — so an answer shows here as on the bid site */
  const msgs = {};
  if (ids.length) {
    try { (await HUB().listRows([HUB().eq('collection', 'messages'), HUB().eq('user_id', s(c.profile.id))])).forEach(function(r){ const m = r.data || {}; if (ids.indexOf(s(m.jobId)) < 0) return;
      (msgs[s(m.jobId)] = msgs[s(m.jobId)] || []).push({ mine: s(m.senderRole) === 'sub', by: s(m.senderRole) === 'sub' ? '' : clip(m.senderName, 80) || 'GrayCo', text: clip(m.body, 4000), at: s(m.at) }); }); } catch (e) {}
    const byPid = {}; ids.forEach(function(id){ const cp = s((sc.jobs[id].data || {}).crmProjectId); if (cp) (byPid[cp] = byPid[cp] || []).push(id); });   /* one CRM job can have several bid jobs: the thread shows on each */
    if (Object.keys(byPid).length) { try { (await dbGet('gc_portal_msg', 'select=project_id,side,author,text,created_at&party=eq.' + encodeURIComponent('s:' + s(sub.id)) + '&project_id=' + inq(Object.keys(byPid)) + '&order=created_at.asc&limit=500')).forEach(function(m){
      (byPid[s(m.project_id)] || []).forEach(function(id){ (msgs[id] = msgs[id] || []).push({ mine: m.side !== 'gc', by: m.side === 'gc' ? clip(m.author, 80) || 'GrayCo' : '', text: clip(m.text, 4000), at: s(m.created_at) }); }); }); } catch (e) {} }
  }
  const signQ = [];   /* patch PLANREQ-C: trade scope files to sign */
  const reqs = {};   /* patch PLANREQ: their own 📩 requests only */
  if (ids.length) { try { (await HUB().listRows([HUB().eq('collection', 'planreqs'), HUB().eq('user_id', s(c.profile.id))])).forEach(function(r){ reqs[s(r.job_id)] = HUB().subReqView(r.data); }); } catch (e) {} }
  const views = {}; ids.forEach(function(id){ views[id] = HUB().subJobView(sc.jobs[id].data || {}, trades, planRaw[id]);   /* patch BIDFORM: + the plan list's 🔒 marks */ if (arr(views[id].tradeScopes).some(function(x){ return arr(x.files).length; })) signQ.push(views[id].tradeScopes); if (arr(views[id].addenda).length) signQ.push(views[id].addenda); });   /* patch SUBFLOW: + the published addenda's files */
  try { const gv = await HUB().phoneGateJobs(ids.map(function(id){ return views[id]; }), { viewer: { crmId: s(sub && sub.id), emails: [sub && sub.email, sub && sub.contactEmail, c && c.profile && c.profile.email].map(function(x){ return s(x).toLowerCase(); }).filter(Boolean), rec: sub && typeof sub === 'object' ? sub : null } });   /* patch FAVPHONE: staff phones only to a ⭐ Preferred sub */ ids.forEach(function(id, i){ views[id] = gv[i]; }); } catch (e) {   /* patch CONTACTPHONE2: never an admin / owner / executive's phone to a sub */
    ids.forEach(function(id){ const c = views[id] && views[id].contacts; if (c && typeof c === 'object') { views[id] = Object.assign({}, views[id], { contacts: {}, contactOffice: true, planContact: { role: 'office', name: SUB_OFFICE.name, phone: OFFICE_PHONE, email: OFFICE_EMAIL } }); } }); }   /* patch SUBPLANS: nobody named at all */   /* the rule cannot be checked → no saved phone at all */
  if (signQ.length) { try { await HUB().signAll(signQ); } catch (e) {} }   /* patch PLANREQ-C: their trades' scope files, as 8-hour links */
  let bst = { notes: [], intents: {} }; try { bst = await require('./_lib/bidintent.js').stateOf(c.profile.id, ids, low(c.profile.email)); } catch (e) {}   /* patch BIDREMIND2 */
  const jobs = ids.map(function(id){
    const j = views[id], b = mine[id] || null, open = !!sc.biddable[id];
    return { id: s(id), title: clip(j.title, 200) || 'Bid job', address: clip(j.address, 240), bidDueDate: ymd(j.bidDueDate), bidDueTime: /^\d{2}:\d{2}$/.test(s(j.bidDueTime)) ? s(j.bidDueTime) : '', tradesSought: clip(tradesOf(j.tradesSought), 300),
      tradeScopes: arr(j.tradeScopes).slice(0, 10).map(function(x){ return { trade: clip(x.trade, 80), scope: clip(x.scope, 6000), files: arr(x.files).slice(0, 20).map(function(f){ return /^https:\/\//.test(s(f.dataUrl)) ? { name: clip(f.name, 160) || 'Scope', type: clip(f.type, 80), url: f.dataUrl } : null; }).filter(Boolean) }; }).filter(function(x){ return x.scope || x.files.length; }),   /* patch PLANREQ-C: + the trade's scope files (signed) */
      specMaterials: arr(j.specMaterials).slice(0, 12).map(function(g){ return { trade: clip(g.trade, 80), noScope: !!g.noScope, lines: arr(g.lines).slice(0, 40).map(function(l){ return { item: clip(l.item, 280), spec: clip(l.spec, 280), ref: clip(l.ref, 80), subs: l.subs === 'or equal' || l.subs === 'no substitutions' ? l.subs : '', upd: clip(l.upd, 20) }; }) }; }),   /* patch SPECMATS (subportal subJobView → _lib/specmats.js forSub) */
      scope: clip(j.scope, 8000), specifications: clip(j.specifications, 8000), notes: clip(j.notes, 4000),
      plansLinks: linkList(j.plansLinks), plans: plans[id] || [], invited: invited.has(id), canBid: open, myBid: myBidOut(b),
      details: detailsOut(j), biddingClosed: !!j.biddingClosed,   /* patch PLANREQ-E: what GrayCo filled in on 📂 Manage → 📝 Details (never internal notes / the RSVP list) */
      questions: (qs[id] || []).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }).slice(-40), request: reqs[id] || null,
      addenda: arr(j.addenda).filter(function(a){ return a && a.publishedAt; }).sort(function(a, b){ return (Number(b.num) || 0) - (Number(a.num) || 0); }).slice(0, 30).map(function(a){ return { num: Number(a.num) || 0, title: clip(a.title, 200), date: ymd(a.date), text: clip(a.text, 8000), dueTo: clip(a.dueTo, 30), updatedAt: clip(a.updatedAt, 40),   /* patch ADDEDIT: "Updated <date>" */
        files: arr(a.files).slice(0, 20).map(function(f){ return /^https:\/\//.test(s(f.dataUrl)) ? { name: clip(f.name, 160) || 'Addendum', url: f.dataUrl } : null; }).filter(Boolean) }; }),   /* patch SUBFLOW: 📎 Addenda (as on the bid site) */
      intent: s(bst.intents[s(id)]), reminder: bst.notes.filter(function(n){ return n.jobId === s(id) && !n.readAt; })[0] || null,   /* patch BIDREMIND2: ✋ / 🚫 and the 🔔 bid-due reminder */
      plan: j.planContact ? { role: j.planContact.role === 'office' ? 'office' : 'estimator', name: clip(j.planContact.name, 120), phone: clip(j.planContact.phone, 40), email: okEmail(low(j.planContact.email)) ? low(j.planContact.email) : '' } : { role: 'office', name: SUB_OFFICE.name, phone: OFFICE_PHONE, email: OFFICE_EMAIL },   /* patch SUBPLANS */
      messages: (msgs[id] || []).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }).slice(-40), pastDue: !!HUB().dueOver(sc.jobs[id].data || {}), lateBid: open && !!(sc.late && sc.late[id]) };   /* patch SUBFLOW · LATEBID: past due and still on their list → a ⏰ late bid */
  });
  try { const g = await subPmGate(); jobs.forEach(function(j){ if (j.myBid && j.myBid.award && j.myBid.award.pm) { const pm = g(j.myBid.award.pm); j.myBid.award.pm = pm && pm.office ? { name: pm.name, phone: pm.phone, email: pm.email } : pm; } }); } catch (e) {}   /* patch SUBPLANS: an award saved with an Owner / Admin as the PM */
  jobs.forEach(function(j){ if (bnT[j.id]) j.bidNotes = bnT[j.id]; if (j.myBid && mine[j.id] && mine[j.id].emailed) j.myBid.emailed = true; });   /* patch BIDNOTE */
  jobs.sort(function(a, b){ return (b.canBid ? 1 : 0) - (a.canBid ? 1 : 0) || (b.invited ? 1 : 0) - (a.invited ? 1 : 0) || (a.bidDueDate || '9').localeCompare(b.bidDueDate || '9'); });
  return { ok: true, linked: true, approved: true, url: bidsBase(), docs: docs, jobs: jobs.slice(0, 60), reminders: bst.notes.filter(function(n){ return !n.readAt && (!n.jobId || ids.indexOf(n.jobId) > -1); }).slice(0, 10),   /* patch SUBQUIET: + job-less notices */ me: { company: clip(c.profile.company, 160), name: clip(c.profile.name, 120), phone: clip(c.profile.phone, 40), email: low(c.profile.email), trades: (Array.isArray(c.profile.trades) ? c.profile.trades : []).map(function(x){ return clip(x, 60); }).slice(0, 20) } };   /* patch PLANREQ: the request form shows who it is from; PLANREQ-T: their trades ("Your trade") */
}
function detailsOut(j){
  const r = j.requirements || {}, w = j.siteWalk || {}, c = j.contacts || {};
  return { projectType: clip(j.projectType, 30), ownerGc: j.showOwnerGc ? clip(j.ownerGc, 200) : '', siteWalk: w.date ? { date: ymd(w.date), time: clip(w.time, 5), location: clip(w.location, 240), mandatory: w.mandatory === true } : null,
    questionsDue: ymd(j.questionsDue), startDate: ymd(j.startDate), duration: clip(j.duration, 80), instructions: clip(j.bidInstructions, 8000),
    requirements: { bond: !!r.bond, prevailingWage: !!r.prevailingWage, certifiedPayroll: !!r.certifiedPayroll, coi: !!r.coi, coiGl: clip(r.coiGl, 120), coiWc: clip(r.coiWc, 120), coiAuto: clip(r.coiAuto, 120), licenses: !!r.licenses, licensesText: clip(r.licensesText, 120), mbeWbe: !!r.mbeWbe, mbeWbeText: clip(r.mbeWbeText, 120) },
    alternates: (Array.isArray(j.alternates) ? j.alternates : []).map(function(x){ return clip(x, 300); }).filter(Boolean).slice(0, 30), unitPrices: (Array.isArray(j.unitPrices) ? j.unitPrices : []).map(function(x){ return clip(x, 200); }).filter(Boolean).slice(0, 40),
    bidForm: arr(j.bidForm).slice(0, 80).map(function(x){ return { id: s(x.id), trade: clip(x.trade, 60), item: clip(x.item, 200), unit: clip(x.unit, 30) }; }),
    contacts: { pmName: clip(c.pmName, 120), pmPhone: clip(c.pmPhone, 40), pmEmail: okEmail(low(c.pmEmail)) ? low(c.pmEmail) : '', estName: clip(c.estName, 120), estPhone: clip(c.estPhone, 40), estEmail: okEmail(low(c.estEmail)) ? low(c.estEmail) : '' } };
}
function papersFail(docs){
  const name = function(k){ return (BID_PAPERS.find(function(x){ return x[0] === k; }) || [k, k])[1]; };
  const parts = [];
  if (docs.missing.length) parts.push('missing: ' + docs.missing.map(name).join(', '));
  if (docs.expired.length) parts.push('expired: ' + docs.expired.map(name).join(', '));
  return Fail(409, 'Before you can bid, GrayCo needs your papers on file — ' + parts.join('; ') + '. Upload ' + (docs.missing.length + docs.expired.length === 1 ? 'it' : 'them') +
    ' in My Documents on the bid site (' + bidsBase().replace(/^https:\/\//, '') + '), or send ' + (docs.missing.length + docs.expired.length === 1 ? 'it' : 'them') + ' to GrayCo from Papers here, then try again.', { papers: docs });
}
async function pBidAsk(sub, body){   /* patch BIDPOST: a sub's question → the bid site's Q&A (the poster / PM / estimator hear; the answer comes back here) */
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  const text = clip(body.text, 4000); if (!text) throw Fail(400, 'Type your question.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (!c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
  const id = 'q_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  await HUB().saveCollection(c.who, 'questions', [{ id: id, jobId: jobId, body: text, attachments: [], via: 'portal' }], [], { scope: c.sc });   /* patch SUBFLOW: + via */
  const after = await HUB().getRow('questions', id);
  if (!after) throw Fail(502, 'The question could not be sent. Try again.');
  return { ok: true, id: id };
}
/* patch PLANDLHOT: the portal's plan / scope / addendum buttons ask for a fresh link on each tap (subportal.js fileUrl: may this sub open it, is it in
   the store, its real name + type) — the page's own links ran out after 8 hours and a stored file with a wrong type ("pdf") opened as junk */
async function pBidFile(sub, body){
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  const ref = s(body.fileRef); if (!ref || ref.length > 400) throw Fail(404, 'No such file.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (!c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
  const r = await HUB().fileUrl(c.who, { jobId: jobId, fileRef: ref }, { scope: c.sc });
  const f = (r && r.file) || {};
  return { ok: true, name: s(f.name), url: body.download === true ? s(f.downloadUrl) : s(f.url), size: Number(f.size) || 0 };
}
/* patch PLANMARK (owner 12/23: "people on bid portal should be able to edit, measure download from portal and bid site"): 📐 Measure & mark up on a
   plan of a bid job they may see → the same viewer and the same saved takeoff as on the bid site (a 12-hour ticket: this sub, this job, this file) */
async function pBidMeasure(sub, body){
  const jobId = bidJobId(body.jobId), ref = s(body.fileRef); if (!jobId || !ref) throw Fail(400, 'Pick a plan.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (!c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
  const H2 = HUB(), job = c.sc.jobs[jobId].data, r = (await H2.listRows([H2.eq('collection', 'plans'), H2.inList('id', [jobId])]))[0];
  const f = H2.subPlans(r && r.data && r.data.items, job).find(function(x){ return s(x.fileRef) === ref; });
  if (!f) throw Fail(404, 'That plan is not open to you.');
  if (!/pdf|image\//i.test(s(f.type)) && !/\.(pdf|png|jpe?g|webp|gif)$/i.test(s(f.name))) throw Fail(415, 'Only a PDF or a picture can be measured.');
  return { ok: true, url: bidsBase() + '/#measure=' + require('./_lib/takeoffs.js').mint({ sub: sub.id, bidJob: jobId, bidUser: c.profile.id, ref: ref, name: s(f.name), type: s(f.type) || (/\.pdf$/i.test(s(f.name)) ? 'application/pdf' : ''), job: clip(job.title, 120) }) };
}
/* a CRM job's plan files by the name a sub sees (staff looking at a sub's marks) */
exports._planRefs = async function(pid, subId){
  const data = await crmData(), docs = subDocPick(data, { id: pid }, subById(data, subId)), signed = await signRefs(docs.map(function(d){ return d.ref; }));
  return docs.map(function(d){ return { name: clip(SS().clean(d.name) || 'File', 120), url: signed[s(d.ref)] || '' }; });
};
async function pBidZip(sub, body){   /* patch SUBFLOW: every plan file of a bid job this sub may open, in one ZIP (subportal.js plansZip) */
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (!c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
  const r = await HUB().plansZip(c.who, { jobId: jobId }, { scope: c.sc });
  return { ok: true, url: r.url, name: r.name, files: r.files, list: r.list };   /* patch PLANDLHOT: a big set → the page builds the ZIP */
}
/* patch SUBPLANS: 📄 Request plans on a job of theirs that has no plans / documents shared with subs → the estimator's (else the office's)
   🔔 notice + To-Do + a 💬 Job Messages post (subportal.js requestJobPlans) — one open request per sub per job; no text, no e-mail */
async function pPlanRequest(ctx, body){
  const sub = ctx.sub, p = ctx.jobs.find(function(j){ return s(j.id) === s(body.projectId); });
  if (!p) throw Fail(404, 'That job is not one of yours.');
  if ((await subDocs(ctx.data, p, sub)).length) throw Fail(409, 'This job already has plans — open them under Plans & documents.');
  const r = await HUB().requestJobPlans({ subId: s(sub.id), company: s(sub.company || sub.name), name: s(sub.contact) || s(sub.name), phone: s(sub.phone), email: low(sub.email),
    pid: s(p.id), job: s(p.name), crmLeadId: s(p.leadId || p.fromLeadId), lang: lang(sub.lang) });
  return { ok: true, already: !!r.already, request: r.request };
}
async function pBidRequest(sub, body){   /* patch PLANREQ: the bid site's request (one open per sub per job; the PM + estimator hear) */
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (!c.sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.');
  const needs = Array.isArray(body.needs) ? body.needs.slice(0, 6).map(function(x){ return clip(x, 20); }) : [];
  const r = await HUB().requestPlans(c.who, { jobId: jobId, needs: needs, note: clip(body.note, 1000), via: 'portal' }, { scope: c.sc });
  return { ok: true, already: !!r.already, request: r.request };
}
/* patch SUBSIMPLE (owner 11/20: "make sure they can upload their bids to that job by pdf, those have to be real bids"): a bid
   needs at least one real PDF (the upload is checked by its first bytes on the server: storeFile / bigUploadDone) that is not empty */
function bidHasPdf(docs){ return arr(docs).some(function(d){ return d && /pdf/i.test(s(d.type)) && (d.size == null || Number(d.size) > 0) && (s(d.ref) || s(d.fileRef) || s(d.url)); }); }
function BR(){ return require('./_lib/bidread.js'); }
async function crmFileBuf(ref){
  const path = refPath(ref); if (!path) return null;
  const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { headers: keyHeaders(svcKey()) }).catch(function(){ return null; });
  if (!r || !r.ok) return null;
  return Buffer.from(await r.arrayBuffer());
}
async function bidReadAfterSave(row, uploadIds, sub){
  const d = Object.assign({}, row.data || {});
  const fresh = (await uploadsOf(sub, uploadIds, null)).filter(function(f){ return /pdf/i.test(s(f.type)); });
  let read = null;
  if (fresh.length) {
    const f = fresh[fresh.length - 1], buf = await crmFileBuf(f.ref);
    read = buf ? await BR().read(buf, d.amount, { name: f.name }) : { status: 'failed', at: new Date().toISOString(), why: 'The PDF could not be opened.' };
    read.file = clip(f.name, 160); read.ref = s(f.ref);
  } else if (d.read && d.read.status === 'read') read = Object.assign({}, d.read, BR().compare(d.read.total, d.amount));   /* a new price, the same PDF */
  if (!read) return null;
  d.read = read;
  await HUB().upsertRows([HUB().rowFor('bids', d)], 'portal-read');
  return Object.assign({}, row, { data: d });
}
/* patch BIDREMIND2: the sub portal's ✋ I'm bidding / 🚫 Not bidding, "opened this job" (for the bid-due reminders) and 🔔 dismiss —
   the bid site's own rows (_lib/bidintent.js), as the linked bid-site account */
async function pBidNote(sub, action, body){   /* patch BIDNOTE: the same thread as the bid site (one login) — their own bid only */
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  try { return await require('./_lib/bidnote.js').act(c.who, { op: action === 'p-bid-note-seen' ? 'seen' : 'reply', id: s(body.bidId), text: s(body.text) }, 'portal'); } catch (e) { throw Fail(e.status || 500, e.message); }
}
async function pBidIntent(sub, action, body){
  const BI = require('./_lib/bidintent.js');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  if (action === 'p-bid-note-read') return BI.markRead(c.profile.id, body.ids, low(c.profile.email));
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  if (action === 'p-bid-view') return BI.logView(c.who, c.sc, jobId, 'portal');
  try { return await BI.setIntent(c.who, c.sc, jobId, body.intent, 'portal'); } catch (e) { throw Fail(e.status || 500, e.message); }
}
async function pBidSave(sub, body){
  const jobId = bidJobId(body.jobId); if (!jobId) throw Fail(400, 'Pick a job.');
  const amount = money(body.amount);
  if (!(amount > 0) || amount > 1e9) throw Fail(400, 'Enter your bid amount.');
  const c = await bidCtx(sub);
  if (!c.linked) throw Fail(403, 'Join GrayCo bids first (📋 Jobs to bid on Home).');
  if (!c.approved) throw Fail(403, 'Your company is waiting for GrayCo to approve it for bids.');
  const sc = c.sc, me = s(c.profile.id);
  const prevRow = sc.myBids.find(function(r){ return s(r.job_id) === jobId && s(r.user_id) === me; }) || null, prev = prevRow ? prevRow.data || {} : null;
  if (prev && (prev.accepted || prev.rejected)) throw Fail(409, 'This bid has already been decided by GrayCo and can no longer be changed.');
  if (!sc.biddable[jobId]) throw Fail(403, 'This job is not open for bids.');
  const docs = await bidPapers(me, c.profile);
  /* patch PLANDLHOT (owner 12/14: "they can still bid"): missing papers no longer stop the bid — GrayCo cannot approve it until they are on file */
  const rec = prev ? { id: s(prev.id), jobId: jobId, amount: amount, notes: clip(body.notes, 4000), scope: s(prev.scope), docs: arr(prev.docs), submittedAt: prev.submittedAt }
                   : { id: 'b_' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex'), jobId: jobId, amount: amount, notes: clip(body.notes, 4000), scope: '', docs: [], via: 'portal' };   /* patch SUBFLOW: + via */
  /* patch BIDMULTI: the trade they bid (one of the job's trades, else theirs), what is included / not included, their files */
  { const job = sc.jobs[jobId] && sc.jobs[jobId].data || {}, sought = (Array.isArray(job.tradesSought) ? job.tradesSought : s(job.tradesSought).split(/\s*,\s*/)).map(function(x){ return s(x && typeof x === 'object' ? x.trade : x); }).filter(Boolean), mineT = Array.isArray(c.profile.trades) ? c.profile.trades.map(s) : [];
    const want = clip(body.trade, 80), pick = sought.concat(mineT).find(function(x){ return low(x) === low(want); });
    if (want && !pick) throw Fail(400, 'Pick one of the trades GrayCo asked for on this job.');
    rec.trade = pick || s(prev && prev.trade) || (sought.find(function(x){ return mineT.some(function(m){ return low(m) === low(x); }); }) || '');
    rec.inclusions = clip(body.inclusions, 4000); rec.exclusions = clip(body.exclusions, 4000); rec.notesOwn = clip(body.notes, 4000);
    if (rec.inclusions) rec.scope = rec.inclusions;
    rec.notes = clip([rec.notesOwn, rec.exclusions ? 'Not included: ' + rec.exclusions : ''].filter(Boolean).join('\n'), 4000);
    const up = await uploadsOf(sub, body.uploadIds, null);
    if (up.length) rec.docs = arr(rec.docs).concat(up.map(function(f){ return { name: clip(f.name, 160), ref: s(f.ref), type: s(f.type), size: f.size }; })).slice(-10);
    if (!bidHasPdf(rec.docs)) throw Fail(400, 'Upload your bid as a PDF — GrayCo needs a real bid on paper (your PDF), not just a number.'); }   /* patch SUBSIMPLE */
  if (Array.isArray(body.lines)) rec.lines = body.lines.slice(0, 80).map(function(l){ return { id: clip(l && l.id, 60), amount: l && l.amount, note: clip(l && l.note, 300) }; });   /* patch PLANREQ-E: the bid form */
  await HUB().saveCollection(c.who, 'bids', [rec], [], { scope: sc });
  let after = await HUB().getRow('bids', rec.id);
  if (!after || s(after.user_id) !== me) throw Fail(502, 'The bid could not be saved. Try again.');
  /* patch SUBSIMPLE (owner 11/20): GrayCo reads the whole bid PDF (total, included / not included, scope items, alternates,
     clarifications, how long it is good for, schedule) and flags a price that is not the one typed. Kept on the bid for the CRM's
     📨 Sub bids / 🔍 Scope compare — never shown to another sub. A failed read keeps the bid ("Not read yet — 📄 Read" for staff). */
  try { after = await bidReadAfterSave(after, body.uploadIds, sub) || after; } catch (e) {}
  return { ok: true, created: !prev, bid: myBidOut(after.data) };
}

/* ── messages (customer per job; sub per job + sub) ─────────────────────────── */
async function msgInsert(pid, party, side, author, text, files, opt){
  const id = opt && opt.id ? opt.id : newId(opt && opt.via === 'text' ? 'MTX' : opt && opt.auto ? 'MAU' : 'M');   /* patch PORTALREPLY: MAU = the system's own post, not an answer */   /* patch MSGONE: opt.id = the page's own id for this message */   /* patch PORTALTEXT: a PM's answer by text (the CRM shows "via text") */
  /* opt.again: this id is made from the e-mail; is it there already (the server stopped half-way), only what comes after it is done */
  if (!(opt && opt.again && ((await dbGet('gc_portal_msg', 'select=id&id=' + eq(id) + '&limit=1')) || []).some(function(x){ return x && s(x.id) === id; })))
  await dbPost('gc_portal_msg', { id: id, project_id: s(pid), party: party, side: side, author: clip(author, 80), text: clip(text, 4000),
    files: (files || []).map(function(f){ return { ref: s(f.ref), name: clip(f.name, 120), type: s(f.type) }; }).filter(function(f){ return refPath(f.ref); }) });
  /* patch PORTALTEXT2: a GrayCo answer in a customer's thread (the CRM or a text code) stops that thread's escalation (office / Owners) */
  if (s(party) === 'c' && side === 'gc' && !(opt && opt.auto)) { try { await require('./_lib/portaltext.js').answered(s(pid), 'answered in the portal by ' + clip(author, 60)); } catch (e) {} }
  /* patch SUBTHREAD: a sub's thread → the job's 💬 Messages (tagged with the sub) + a notice to the sub when GrayCo wrote */
  if (/^s:/.test(s(party))) { try { await require('./_lib/subthread.js').after(subThreadDeps(), { id: id, pid: s(pid), subId: s(party).slice(2), side: side, author: author, text: text, files: (files || []).map(function(f){ return { name: clip(f && f.name, 120) }; }), notify: !(opt && opt.notify === false), tell: opt && Array.isArray(opt.tell) ? opt.tell.slice(0, 10) : undefined, kind: opt && opt.kind, ctx: opt && opt.ctx }); } catch (e) {} }   /* patch SUBQUIET: + the notice kind / facts for the sub-notice gate */   /* patch SUBFLOW: + tell (who the 💬 post names) */
  return id;
}
function subThreadDeps(){ return { teamCc: teamCcSub, portalBase: portalBase, core: function(){ return require('./portal.js')._core; }, crmData: crmData, subById: subById, jobTagOf: jobTagOf, subLinkCreate: subLinkCreate, linkFor: linkFor, sendMail: sendMail, sendText: sendText, textReady: textReady, mailHtml: mailHtml, dbGet: dbGet, okEmail: okEmail, phone10: phone10 }; }
/* reader = 'them' (customer / sub reading GrayCo's messages) or 'gc' (GrayCo reading theirs) */
async function threadOut(pid, party, reader, noMark){
  const rows = await dbGet('gc_portal_msg', 'select=*&project_id=' + eq(pid) + '&party=eq.' + encodeURIComponent(party) + '&order=created_at.asc&limit=500');
  const other = reader === 'them' ? 'gc' : 'them';
  if (!noMark && rows.some(function(m){ return m.side === other && !m.read_at; })) {
    await dbPatch('gc_portal_msg', 'project_id=' + eq(pid) + '&party=eq.' + encodeURIComponent(party) + '&side=eq.' + other + '&read_at=is.null', { read_at: new Date().toISOString() });
  }
  const refs = []; rows.forEach(function(m){ arr(m.files).forEach(function(f){ refs.push(f.ref); }); });
  const signed = await signRefs(refs);
  return { ok: true, messages: rows.map(function(m){ const tx = /^MTX/.test(s(m.id));   /* patch PORTALTEXT: staff see "(via text)"; the customer sees the PM's name */
    return { id: m.id, mine: m.side === reader, by: m.side === 'gc' ? (s(m.author) || 'GrayCo') + (tx && reader === 'gc' ? ' (via text)' : '') : s(m.author), via: tx && reader === 'gc' ? 'text' : undefined, text: s(m.text), at: m.created_at,
    read: !!m.read_at, readAt: m.read_at || null, files: arr(m.files).map(function(f){ return fileOut(f, signed); }).filter(Boolean) }; }) };
}

/* ── customer actions (link or session) ─────────────────────────────────────── */
async function customerPids(event){
  const token = s(gcHeader(event, 'x-portal-token'));
  if (TOKEN_RE.test(token)) { const c = await custLinkRow(token); return c ? [s(c.project_id)] : null; }
  const sess = await sessionOf(gcHeader(event, 'x-portal-session'));
  if (!sess || sess.kind !== 'customer') return null;
  const off = await sameNameOff(sess); if (!off.length) return sess.pids;
  const left = sess.pids.filter(function(x){ return off.indexOf(x) < 0; }); return left.length ? left : null;
}
/* A sign-in from before the customer number decided could hold the job of ANOTHER customer with the same name: that job is taken off the saved
   sign-in (every portal page reads that row). Only when this sign-in is a same-named customer's e-mail / mobile that is not on the job; a job
   opened by a team invitation or a portal sign-up stays. */
async function sameNameOff(sess){
  if (!sess.ident) return [];
  let data = null; try { data = await crmData(false); } catch (e) { return []; }
  const custs = arr(data.customers), jobs = liveProjects(data).filter(function(p){ return sess.pids.indexOf(s(p.id)) > -1; }), cids = {}, me = function(k){ return hmac(k) === sess.ident; };
  const mine = jobs.filter(function(p){ return custKeys(data, [s(p.id)]).some(me); }); mine.forEach(function(p){ if (s(p.customerId)) cids[s(p.customerId)] = 1; });
  const other = function(p){ const l = CREC().sameName(custs, p), c = l.find(function(x){ return [okEmail(low(x.email)) ? 'e:' + low(x.email) : '', phone10(x.phone) ? 'p:' + phone10(x.phone) : ''].filter(Boolean).some(me); }), own = CREC().named(custs, p); return !!c && own !== c && (!!own || l.length > 1); };
  let off = jobs.filter(function(p){ return mine.indexOf(p) < 0 && !cids[s(p.customerId)] && other(p); }).map(function(p){ return s(p.id); });
  if (!off.length) return [];
  if (await teamMemberBySession(sess, 'customer')) return [];
  const gk = (await SUL().grantKeysForIdent(suDeps(), sess.ident)).find(me); if (gk) { const g = await SUL().grantPids(suDeps(), { key: gk }); off = off.filter(function(x){ return g.pids.indexOf(x) < 0; }); }
  if (!off.length) return [];
  const row = (await dbGet('gc_portal_session', 'select=links&id=' + eq(sess.id)))[0], bad = (await dbGet('gc_portal', 'select=token,project_id&project_id=' + inq(off))).map(function(x){ return s(x.token); });
  const links = (row && Array.isArray(row.links) ? row.links : []).map(String).filter(function(t){ return bad.indexOf(t) < 0; });
  await dbPatch('gc_portal_session', 'id=' + eq(sess.id), links.length ? { links: links } : { links: [], revoked: true });
  return off;
}
/* A customer who is still signed in gets a new job that was made since: a job of the SAME customer number as the job their own e-mail / mobile is on,
   whose link is on (just what a new sign-in would open). Never by a name; not for a team member, a portal sign-up, somebody taken off the account or
   a sign-in by address only; and a job whose link this sign-in had and GrayCo turned off does not come back. */
async function newJobsOn(sess, pids){
  if (!sess || !sess.ident) return pids;
  try {
    const data = await crmData(false), all = liveProjects(data), me = function(k){ return hmac(k) === sess.ident; }, cids = {}; let key = '';
    all.forEach(function(p){ if (pids.indexOf(s(p.id)) < 0 || !s(p.customerId)) return; const k = custKeys(data, [s(p.id)]).find(me); if (k) { key = k; cids[s(p.customerId)] = 1; } });
    if (!key) return pids;
    let add = all.filter(function(p){ return cids[s(p.customerId)] && pids.indexOf(s(p.id)) < 0; }).map(function(p){ return s(p.id); }); if (!add.length) return pids;
    if (await teamMemberBySession(sess, 'customer') || await ADM.needsCode(sess.id) || await teamPrimaryOff({ kind: key[0] === 'e' ? 'email' : 'phone', value: key.slice(2), key: key }, function(m){ return /^cu:/.test(s(m.company)); })) return pids;
    const row = (await dbGet('gc_portal_session', 'select=links&id=' + eq(sess.id)))[0], links = (row && Array.isArray(row.links) ? row.links : []).map(String); if (!links.length) return pids;
    const had = (await dbGet('gc_portal', 'select=token,project_id&token=' + inq(links))).map(function(x){ return s(x.project_id); }); add = add.filter(function(x){ return had.indexOf(x) < 0; }).slice(0, 50); if (!add.length) return pids;
    const live = await dbGet('gc_portal', 'select=token,project_id&revoked=eq.false&project_id=' + inq(add)); if (!live.length) return pids;
    await dbPatch('gc_portal_session', 'id=' + eq(sess.id), { links: links.concat(live.map(function(x){ return s(x.token); })) });
    return pids.concat(live.map(function(x){ return s(x.project_id); }).filter(function(x, i, l){ return l.indexOf(x) === i; }));
  } catch (e) { return pids; }
}
/* patch SCHEDSYNC (owner 12/03): several jobs → one "📅 Your schedule — next 2 weeks", color per job, one estimated completion per job */
function cSched2w(data, projects){
  try {
    const PS = require('./portal.js')._sched, PE = require('./_lib/portaled.js'), today = todayCentral(), items = [], est = [];
    projects.forEach(function(p){
      const tl = PS.custTimeline(p, arr(data.schedule), data.users, today), v = { job: { steps: tl.steps, estDone: tl.estDone } };
      try { PE.attach(v, p); } catch (e) {}
      const c = SY().jobColor(p.id);
      arr(v.job.steps).forEach(function(x){ items.push({ pid: s(p.id), job: s(p.name), color: c, name: x.name, date: x.date, end: x.end || '', tent: !!x.tent }); });
      if (v.job.estDone) est.push({ pid: s(p.id), job: s(p.name), color: c, date: v.job.estDone });
    });
    items.sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return { from: today, items: items.slice(0, 80), est: est, jobs: projects.filter(function(p){ return items.some(function(x){ return x.pid === s(p.id); }) || est.some(function(x){ return x.pid === s(p.id); }); }).map(function(p){ return { pid: s(p.id), job: s(p.name), color: SY().jobColor(p.id) }; }) };
  } catch (e) { return null; }
}
/* patch PORTALDEF: what the person asking may see on this job (Admin, Portal defaults); event null = a staff preview */
async function pdAllows(data, p, event, body){
  const C = require('./portal.js')._core;
  if (!event) return C.pdOf(data, p, { preview: true }, body);
  let ident = null;
  if (!TOKEN_RE.test(s(gcHeader(event, 'x-portal-token')))) { try { const ss = await sessionOf(gcHeader(event, 'x-portal-session')); ident = ss && ss.ident || null; } catch (e) { ident = null; } }
  return C.pdOf(data, p, { ident: ident }, body);
}
async function customerAction(action, body, pids, event){
  const data = await crmData(false);
  const projects = liveProjects(data).filter(function(p){ return pids.indexOf(s(p.id)) > -1; });
  if (action === 'c-jobs') {
    let schedP = projects; try { const ok = []; for (const p of projects) { if ((await pdAllows(data, p, event, body)).a.schedule) ok.push(p); } schedP = ok; } catch (e) { schedP = projects; }   /* patch PORTALDEF: a job whose schedule this person may not see is left out of the 2-week list */
    const unread = await unreadFor(projects.map(function(p){ return s(p.id); }), 'c');
    let qs = {}; try { qs = await questionsFor(projects.map(function(p){ return s(p.id); })); } catch (e) { qs = {}; }   /* patch PORTALPOL: "💬 1 new question from GrayCo" */
    return { ok: true, kind: 'customer', jobs: projects.map(function(p){ return { id: s(p.id), name: s(p.name), address: s(JL().siteOf(p)), place: JL().placeOf(p) /* patch JOBLOC */, unread: unread[s(p.id)] || 0, questions: qs[s(p.id)] || 0, color: SY().jobColor(p.id) }; }), sched2w: cSched2w(data, schedP), pm: await (async function(){ try { return await require('./_lib/propmgr.js').isPmJobs(data, projects); } catch (e) { return false; } })() /* patch PROPMGR: 🏢 a property manager's Home */ };   /* patch SCHEDSYNC: + the combined 2-week schedule, each job's color */
  }
  const pid = s(body.projectId) || (projects.length === 1 ? s(projects[0].id) : '');
  const p = projects.find(function(x){ return s(x.id) === pid; });
  if (!p) throw Fail(404, NOT_ACTIVE);
  if (action === 'c-lang') return cLang(data, p, body, event);   /* patch PORTALLANG: 🌐 the portal language kept in the customer's profile */
  if (action === 'c-msgs' || action === 'c-send' || action === 'c-sched-req') {   /* patch PORTALDEF: messages / schedule this person may not see */
    let pa = null; try { pa = (await pdAllows(data, p, event, body)).a; } catch (e) { pa = null; }
    if (pa && action === 'c-msgs' && !pa.messages) return { ok: true, off: true, messages: [], pm: null };
    if (pa && action === 'c-send' && !pa.messages) throw Fail(403, 'Messages are not on your portal. Please call GrayCo ' + OFFICE_PHONE + '.');
    if (pa && action === 'c-sched-req' && !pa.schedule) throw Fail(403, 'The schedule is not on your portal. Please call GrayCo ' + OFFICE_PHONE + '.');
  }
  if (action === 'c-sched-req') { if (body.preview === true) throw Fail(400, 'This is a preview.'); return SY().customer(p, body, syDeps(data)); }   /* patch SCHEDSYNC: a date change is a request to the PM, never an edit */
  if (action === 'c-msgs') { const th = await threadOut(p.id, 'c', 'them', body.preview === true);   /* a staff preview (patch INSP) does not mark anything read */
  th.pm = pmOf(data, p); try { if (!(await pdAllows(data, p, event, body)).a.pmContact) th.pm = null; } catch (e) {} return th; }   /* patch PORTALDEF: no PM contact for this person */
  if (action === 'c-send') {
    if (body.preview === true) throw Fail(400, 'This is a preview — messages are sent from the customer\'s own portal.');
    const text = clip(body.text, 4000); if (!text) throw Fail(400, 'Type a message.');
    let tmA = null; try { const ss = event && !TOKEN_RE.test(s(gcHeader(event, 'x-portal-token'))) ? await sessionOf(gcHeader(event, 'x-portal-session')) : null; tmA = await teamMemberBySession(ss, 'customer'); } catch (e) { tmA = null; }   /* patch PORTALTEAM */
    const cid = await msgInsert(p.id, 'c', 'them', tmA ? s(tmA.name) : (require('./_lib/greetname.js').who(p) || 'Customer'), text, []);
    /* patch PORTALPOL (owner 11/19: "questions are answered in the portal"): the customer's answer / message tells the job's PM (a STAFF
       notification: phone push + staff text alert, _lib/jobmsgnotify.js; no PM → the owners). Nothing goes to the customer. */
    let notified = null; try { notified = await custMsgNotify(p, cid, text); } catch (e) { notified = { ok: false }; }
    return { ok: true, id: cid, pmTold: !!(notified && notified.ok && arr(notified.to).length) };
  }
  throw Fail(400, 'Bad request');
}

/* patch PORTALLANG (owner 12/17): the language a customer picked with 🌐 (English, Español, العربية, 中文, 日本語, Tiếng Việt, 한국어), kept per
   person — the team member who signed in (their ident), else the job's customer (e-mail / mobile key), else the job — in gc_kv
   gc_portal_lang:<hash> (only the code and when; nothing else about the person). A staff preview never saves. Texts and e-mails stay English. */
const PORTAL_LANGS = ['en', 'es', 'ar', 'zh', 'ja', 'vi', 'ko'];
async function cLang(data, p, body, event){
  let ident = null;
  if (event && !TOKEN_RE.test(s(gcHeader(event, 'x-portal-token')))) { try { const ss = await sessionOf(gcHeader(event, 'x-portal-session')); ident = ss && ss.ident || null; } catch (e) { ident = null; } }
  let ck = ''; try { const TM = TEAM(); ck = s(TM.custKeys(p, TM.custOf(p, arr(data.customers)))[0]); } catch (e) { ck = ''; }
  const key = 'gc_portal_lang:' + sha(ident ? 'i:' + s(ident) : ck ? 'c:' + ck : 'p:' + s(p.id)).slice(0, 32);
  if (s(body.op) === 'set') {
    if (body.preview === true) return { ok: true, preview: true };
    const lang = low(body.lang);
    if (PORTAL_LANGS.indexOf(lang) < 0) throw Fail(400, 'Pick one of the portal languages.');
    const at = new Date().toISOString();
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key: key, value: { lang: lang, at: at }, updated_at: at }) });
    if (!r.ok) throw Fail(502, 'Could not save the language.');
    return { ok: true, lang: lang };
  }
  let v = null; try { v = (await kvRead([key]))[key]; } catch (e) { v = null; }
  return { ok: true, lang: v && PORTAL_LANGS.indexOf(s(v.lang)) > -1 ? s(v.lang) : null };
}
/* ═══ STAFF (the CRM) ═══════════════════════════════════════════════════════ */
function staffName(data, who){ const u = arr(data.users).find(function(x){ return low(x.email) === who.email; }); return s(u && u.name) || who.name || who.email; }
function SVF(){ return require('./subportal.js')._sv; }   /* SIGNUPVERIFY */
function isAdmin(who){ return require('./_lib/staff-role.js').isAdmin(who); }   /* patch AUTHFIX: the one admin rule (an owner counts) */
/* SUBSIGNUP: (owner 11/16) every new sub sign-up is a card in ✅ Approvals for the admins and the office — the self sign-ups (not approved
   yet) and the ones who joined from a job invite (approved at once for that job, never checked by GrayCo: vetPending, or — for sign-ups
   made before this change — an invited profile since VET_SINCE with no bidsApprovedAt). ✅ Approve checks them (no e-mail when they were
   already in); ✕ Deny takes the access away. */
const VET_SINCE = '2026-11-09';
function SR(){ return require('./_lib/staff-role.js'); }
function vetDue(u){ return !!u && u.approved === true && u.bidsRevoked !== true && !u.bidsApprovedAt && !u.vettedAt && (u.vetPending === true || (!!s(u.invitedJobId) && s(u.createdAt) >= VET_SINCE)); }
/* patch APPRDONE: the sign-up cards — the rule above (owner 11/11: "when accounts are created I want to approve them from admin approvals":
   every sub who signed up on the bid site and is not approved or denied yet; SIGNUPVERIFY: not before the e-mail is confirmed; SUBSIGNUP:
   + joined from an invite, not checked yet) minus the ones already done (_lib/apprdone.js). done(list) gets the done ones. */
function signupCards(data, profiles, done){
  const AS = require('./_lib/apprdone.js');
  const r = AS.signups(profiles, { base: function(u){ return u.role === 'sub' && u.bidsRevoked !== true && (u.approved !== true || vetDue(u)) && !SVF().svUnconfirmed(u); }, vetDue: vetDue,
    knownSub: function(u){ try { const c = crmSubOf(data, u); return c && !/^(bid )?portal$/i.test(s(c.source)) && c.portalHold !== true && !/^SBP/.test(s(c.id)) ? c : null; } catch (e) { return null; } } });
  if (typeof done === 'function') done(r.done);
  return r.open;
}
function officeUser(data, who){ const u = arr(data && data.users).find(function(x){ return x && low(x.email) === low(who && who.email); }); return !!(u && u.active !== false && /office/i.test(s(u.role)) && !/marketing/i.test(s(u.role))); }
function canApproveFor(data, who, pid){
  if (isAdmin(who)) return true;
  const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); });
  return !!(p && low(p.pm || p.projectManager) && low(p.pm || p.projectManager) === low(staffName(data, who)));
}
function cleanScope(sc){
  const d = sc && typeof sc === 'object' ? sc : {};
  const lines = arr(d.lines).slice(0, 400).map(function(l){ return { room: clip(l.room || l.area, 80), desc: clip(l.desc || l.description, 400), qty: l.qty === '' || l.qty == null ? '' : num(l.qty), unit: clip(l.unit, 20), meas: clip(l.meas || l.measurement, 120), srcId: clip(l.srcId || l.id, 80) }; })
    .filter(function(l){ return l.desc || l.meas || l.room; });
  const files = function(v){ return arr(v).slice(0, 30).map(function(f){ return { ref: s(f.ref), name: clip(f.name, 120), type: clip(f.type, 60) }; }).filter(function(f){ return refPath(f.ref); }); };
  /* NO line prices, cost or margin are ever stored here — the scope keeps the sub's ONE total only */
  return { title: clip(d.title, 160), lines: lines, included: clip(d.included, 4000), excluded: clip(d.excluded, 4000), matGc: clip(d.matGc, 2000), matSub: clip(d.matSub, 2000),
    notes: clip(d.notes, 4000), start: ymd(d.start), end: ymd(d.end), files: files(d.files), photos: files(d.photos), source: clip(d.source, 40), scId: clip(d.scId, 80) };
}
async function staffAction(action, body, who){
  if (/^s-su-/.test(action)) return SUL().staff(action, body, who, suDeps());   /* patch PORTALSIGNUP: 🔗 Portal sign-up link · the ✅ Approvals card */
  const data = await crmData(true);
  const me = staffName(data, who);
  /* patch DOORGUARD: by ROLE. price = admins, the office, estimators, PMs; sub = those + superintendents and Assistant PMs (the subs of their jobs). The field,
     marketing and a role nobody knows: how many messages wait, nothing else (no sign-in code, no link, no sub's paper) */
  const DG = require('./_lib/doorguard.js'), dm = await DG.mayOf(Object.assign({}, who, { office: who.office === true || officeUser(data, who) }), data), codeFor = function(pids){ return dm.office || (Array.isArray(pids) && pids.some(function(p){ return canApproveFor(data, who, p); })); };
  if (!dm.sub && /^s-(scopes|scope-save|scope-approve|scope-void|link|link-send|ack)$/.test(action) && !(action === 's-link' && s(body.op) === 'account')) throw Fail(403, DG.REFUSE);
  if (action === 's-sync') {
    const events = !dm.sub ? [] : await dbGet('gc_sub_event', 'select=*&applied_at=is.null&kind=neq.upload&order=created_at.asc&limit=300');
    /* sign-in codes for customers with only a phone (no texting yet): the PM texts them from their phone */
    const relays = !dm.price ? [] : (await dbGet('gc_portal_code', 'select=id,relay,expires_at&used_at=is.null&purpose=eq.signin&expires_at=gt.' + encodeURIComponent(new Date().toISOString()) + '&limit=50'))
      .filter(function(c){ return c.relay && c.relay.phone && codeFor(c.relay.pids); }).map(function(c){ return { id: c.id, phone: c.relay.phone, who: s(c.relay.who), pids: c.relay.pids || [],
        sms: 'sms:' + c.relay.phone + '?body=' + encodeURIComponent('GrayCo Portal code: ' + c.relay.code + ' (10 min)'), text: 'GrayCo Portal code: ' + c.relay.code }; });
    const unreadRows = await dbGet('gc_portal_msg', 'select=project_id,party,created_at&side=eq.them&read_at=is.null&limit=2000');
    const unread = {};
    unreadRows.forEach(function(m){ const k = s(m.project_id); unread[k] = unread[k] || { c: 0, subs: {}, total: 0, last: '' }; if (m.party === 'c') unread[k].c++; else { const sid = m.party.slice(2); unread[k].subs[sid] = (unread[k].subs[sid] || 0) + 1; } unread[k].total++; if (m.created_at > unread[k].last) unread[k].last = m.created_at; });
    const links = {}; (!dm.sub ? [] : await dbGet('gc_sub_link', 'select=sub_id,created_at,last_viewed_at,sent_at,sent_via&revoked=eq.false&limit=2000')).forEach(function(l){ links[s(l.sub_id)] = { active: true, created: l.created_at, viewed: l.last_viewed_at, sent: l.sent_at, via: l.sent_via }; });
    const waiting = (!dm.sub ? [] : await dbGet('gc_sub_scope', 'select=id,project_id,sub_id,kind,title,total,version,created_by,updated_at&status=eq.waiting&limit=500')).map(function(x){
      return Object.assign({}, x, { canApprove: canApproveFor(data, who, x.project_id) }); });
    let bidsReq = [];
    if (dm.sub) try { bidsReq = signupCards(data, (await dbGet('sp_rows', 'select=id,data&collection=eq.users&order=key.asc')).map(function(r){ return r.data || {}; }))   /* patch APPRDONE: never a card for a sign-up already done (s-signups answers the done ones) */
      .map(function(u){ return { id: s(u.id), company: s(u.company), name: s(u.name), email: low(u.email), crmSubId: s(u.crmSubId), at: s(u.bidsRequestedAt || u.createdAt), phone: s(u.phone), trades: (Array.isArray(u.trades) ? u.trades : []).map(s).filter(Boolean).slice(0, 6) /* SUBSIGNUP: arr() keeps objects only — the trades (text) were always dropped */, selfSignup: u.bidsRequested !== true, claimed: u.papersClaimed || null, city: s(u.businessCity), state: s(u.businessState), area: s(u.serviceArea), crew: u.numEmployees || null, vet: u.approved === true, invited: !!s(u.invitedJobId),
        finishMissing: (function(){ const m = []; if (!s(u.description)) m.push('description'); if (!require('./_lib/trades.js').hasArea(u)) m.push('serviceArea'); return m; })() /* patch SUBTRADES: the approval card's "Will be asked to finish" line */,
        ...require('./_lib/signupdeny.js').cardInfo(u) /* patch DENYREASON: "Resubmitted after: …" */ }; }); } catch (e) {}
    try { bidsReq = await withPapers(bidsReq); } catch (e) {}   /* patch SIGNUPPAPERS: 📎 Papers + ⚡ Ready for quick approval */
    return { ok: true, events: events, unread: unread, links: links, waiting: waiting, bids: bidsReq, codes: relays, text: textReady(), admin: isAdmin(who), me: me, at: new Date().toISOString() };
  }
  if (action === 's-signups') {   /* patch APPRDONE: the sign-up cards only (read only — files nothing): a computer whose minute check is stuck re-checks its cards */
    if (!SR().isOfficeOrAdmin(who) && !officeUser(data, who)) throw Fail(403, 'Only an admin or the office sees new subs.');
    const done = []; const open = signupCards(data, (await dbGet('sp_rows', 'select=id,data&collection=eq.users&order=key.asc')).map(function(r){ return r.data || {}; }), function(d){ arr(d).forEach(function(x){ done.push(x); }); });
    return { ok: true, ids: open.map(function(u){ return s(u.id); }), done: done, at: new Date().toISOString() };
  }
  if (action === 's-thread') {
    if (!okId(body.projectId) || !/^(c|s:[A-Za-z0-9_.:-]{1,80})$/.test(s(body.party))) throw Fail(400, 'Bad request');
    if (s(body.party) === 'c') {   /* patch PORTALREPLY: waiting = { since, n } while nobody has answered the customer */
      const th = await threadOut(s(body.projectId), 'c', 'gc'); try { const w = await require('./_lib/portaltext.js').waiting(s(body.projectId)); if (w) th.waiting = w; } catch (e) {}
      return !dm.price ? require('./_lib/nomoney.js').thread(th, arr(data.projects).find(function(x){ return x && s(x.id) === s(body.projectId); })) : th; }   /* patch PMPOSTALL: an APM / super reads the customer's questions from 💬 Messages — no amounts, no priced papers */
    if (!dm.sub) return require('./_lib/nomoney.js').thread(await threadOut(s(body.projectId), s(body.party), 'gc'), arr(data.projects).find(function(x){ return x && s(x.id) === s(body.projectId); }));   /* patch DOORGUARD: no amounts, no priced papers */
    return threadOut(s(body.projectId), s(body.party), 'gc');
  }
  if (action === 's-answered') {   /* patch PORTALREPLY: "✓ No reply needed" on the thread: the reminders stop; nothing goes to the customer */
    if (!okId(body.projectId)) throw Fail(400, 'Open a job first.');
    const a = await require('./_lib/portaltext.js').answered(s(body.projectId), 'marked answered by ' + me); return { ok: true, stopped: !!a.stopped };
  }
  if (action === 's-send') {
    if (!okId(body.projectId) || !/^(c|s:[A-Za-z0-9_.:-]{1,80})$/.test(s(body.party))) throw Fail(400, 'Bad request');
    let text = clip(body.text, 4000); const files = arr(body.files).slice(0, 10);
    if (!text && !files.length) throw Fail(400, 'Type a message.');
    if (body.question === true && s(body.party) === 'c' && text && !/^\s*❓/.test(text)) text = clip('❓ ' + text, 4000);   /* patch PORTALPOL: a question to the customer (portal editor) — their Home shows "💬 1 new question from GrayCo" */
    /* patch MSGONE: one tap = one message. The page's own id (cid) is the row's id: the same one again is refused by the table → already sent */
    const own = /^[A-Za-z0-9]{10,40}$/.test(s(body.cid)) ? 'Mc' + s(body.cid) : '';
    try { return { ok: true, id: await msgInsert(s(body.projectId), s(body.party), 'gc', me, text, files, own ? { id: own } : undefined) }; }
    catch (e) { if (own && e && e.code === 409) return { ok: true, id: own, dup: true }; throw e; }
  }
  if (action === 's-scopes') {
    if (!okId(body.projectId)) throw Fail(400, 'Open a job first.');
    const rows = await dbGet('gc_sub_scope', 'select=*&project_id=' + eq(body.projectId) + '&order=created_at.asc');
    return { ok: true, scopes: rows.map(function(x){ return Object.assign({}, x, { canApprove: canApproveFor(data, who, x.project_id) }); }) };
  }
  if (action === 's-scope-save') {
    const sc = body.scope || {};
    const pid = s(sc.projectId), sid = s(sc.subId);
    if (!okId(pid) || !okId(sid)) throw Fail(400, 'Pick the job and the sub.');
    if (!subById(data, sid)) throw Fail(404, 'That sub is not in the CRM.');
    if (s(body.auto) === 'sub-added') return subAddedDraft(data, who, me, pid, sid, sc);   /* patch SUBPAPERS: the automatic agreement draft (once per job + sub) */
    const now = new Date().toISOString(), clean = cleanScope(sc), total = money(sc.total);
    const status = body.submit ? 'waiting' : 'draft';
    if (sc.id) {
      const rows = await dbGet('gc_sub_scope', 'select=*&id=' + eq(sc.id));
      const old = rows[0]; if (!old) throw Fail(404, 'That scope is gone.');
      if (Number(sc.baseVersion) && Number(sc.baseVersion) !== Number(old.version) && old.status !== 'draft') throw Fail(409, 'Someone changed this scope a moment ago. Open it again.');
      const wasOut = ['published', 'accepted', 'question'].indexOf(old.status) > -1;
      if (wasOut && !dm.price) throw Fail(403, 'This agreement is with the sub already. The job\'s PM or the office changes it.');   /* patch DOORGUARD */
      const version = wasOut ? Number(old.version) + 1 : Number(old.version);
      const hist = (Array.isArray(old.history) ? old.history : []).concat(wasOut ? [{ version: old.version, title: old.title, total: old.total, data: old.data, status: old.status, at: old.updated_at }] : []).slice(-20);
      await dbPatch('gc_sub_scope', 'id=' + eq(old.id), { title: clean.title, data: clean, total: total, status: status, version: version, history: hist, updated_at: now, approved_by: null, approved_at: null });
      return { ok: true, id: old.id, version: version, status: status };
    }
    const id = newId(s(sc.kind) === 'co' ? 'SCO' : 'SSC');
    await dbPost('gc_sub_scope', { id: id, project_id: pid, sub_id: sid, kind: s(sc.kind) === 'co' ? 'co' : 'scope', version: 1, status: status, title: clean.title, data: clean, total: total, created_by: me, created_at: now, updated_at: now });
    return { ok: true, id: id, version: 1, status: status };
  }
  if (action === 's-scope-approve') {
    const rows = await dbGet('gc_sub_scope', 'select=*&id=' + eq(body.id));
    const x = rows[0]; if (!x) throw Fail(404, 'That scope is gone.');
    if (x.status !== 'waiting') throw Fail(409, 'That scope is not waiting for approval.');
    if (!canApproveFor(data, who, x.project_id)) throw Fail(403, "Only the job's PM (or an admin) approves a scope going to a sub.");
    const now = new Date().toISOString();
    const done = await dbPatch('gc_sub_scope', 'id=' + eq(x.id) + '&status=eq.waiting', { status: 'published', approved_by: me, approved_at: now, updated_at: now }, true);
    if (!Array.isArray(done) || done.length !== 1) throw Fail(409, 'Someone else just approved it.');
    const sub = subById(data, x.sub_id) || {};
    await dbPost('gc_sub_event', { id: newId('E'), kind: 'scope', project_id: x.project_id, sub_id: x.sub_id, data: { subName: s(sub.name), scopeId: x.id, kind: x.kind, op: 'published', version: x.version, title: x.title, total: money(x.total), by: me } });
    try { let chg = ''; try { const H = (Array.isArray(x.history) ? x.history : []).filter(function(h){ return h && Number(h.version) < Number(x.version) && h.data; }); const pv = H[H.length - 1]; if (pv) { const SDF = require('./_lib/scopediff.js'); chg = SDF.text(SDF.diff(pv.data, x.data || {}), pv.version, x.version); } } catch (e2) {}
      await msgInsert(x.project_id, 's:' + x.sub_id, 'gc', me, (x.kind === 'co' ? '📋 GrayCo sent you a change order to review and sign: ' : '📋 GrayCo sent you a scope to review and sign: ') + clip(x.title, 160) + ' (v' + x.version + '). Open it under Scope.' + (chg ? '\n\n' + chg : ''), [], { notify: false }); } catch (e) {}   /* patch SUBTHREAD: in the thread too (the e-mail below is the notice) */
    /* the e-mail to the sub is part of this approval (the PM's click); a sub link is made if there is none */
    let mailed = false;
    if (autoDraft(x)) return { ok: true, status: 'published', mailed: false, texted: false, portalOnly: true };   /* patch SUBPAPERS: the automatic draft — the PM's tap puts it in the portal; no e-mail, no text */
    if (okEmail(sub.email)) {
      const link = await subLinkCreate(sub.id, sub.name, me);
      const L = MAIL[lang(sub.lang)];
      const co = x.kind === 'co', tag = jobTagOf(data, x.project_id);   /* patch AUTO6: sign it in the portal; the job in the subject */
      const subj = (co ? L.coSignSubj : L.scopeSubj) + clip(x.title, 80) + (tag ? ' — ' + tag : '');
      /* patch SUBSIMPLE: a paper to sign is a SUB send, not a customer send — tagged 'trade' so ⏸ data-entry mode lets it go */
      /* patch SUBQUIET: through the sub-notice gate — it is already in their portal thread (above); the e-mail only when urgent */
      mailed = await SNmail('scope_sent', sub, x.project_id, subj, mailHtml(subj, co ? L.coSignBody : L.scopeBody, '', { href: linkFor(link.token), label: L.scopeBtn }), 'scope|' + s(x.id) + '|' + x.version);
    }
    /* patch SUBSIMPLE (owner 11/20: "all documents that we send them to sign make sure they are notified of them"): a text too */
    let texted = false;
    let scopeUrgent = false; try { const SN = require('./_lib/subnotify.js'); scopeUrgent = SN.urgent('scope_sent', {}, await SN.settings()) && !SN.quiet(Date.now(), await SN.settings()); } catch (e) {}   /* patch SUBQUIET: a text only when urgent */
    if (scopeUrgent && textReady() && phone10(sub.phone)) {
      try { const link2 = await subLinkCreate(sub.id, sub.name, me), es = lang(sub.lang) === 'es', tag2 = jobTagOf(data, x.project_id);
        const msg = 'GrayCo: ' + (es ? (x.kind === 'co' ? 'orden de cambio para firmar' : 'acuerdo para firmar') : (x.kind === 'co' ? 'change order to sign' : 'sub agreement to sign')) + ' — ' + clip(x.title, 60) + (tag2 ? ' (' + clip(tag2, 40) + ')' : '') + '. ' + (es ? 'Ábralo aquí: ' : 'Open it here: ') + linkFor(link2.token);
        texted = !!(await require('./_lib/custquiet.js').run('trade', () => sendText(phone10(sub.phone), msg))).ok; } catch (e) {}
    }
    return { ok: true, status: 'published', mailed: mailed, texted: texted };
  }
  if (action === 's-scope-void') {
    /* patch DOORGUARD: the office, an admin or the job's PM; one the sub already signed: an admin, with the reason; who and why stay on the record */
    const x = (await dbGet('gc_sub_scope', 'select=*&id=' + eq(body.id)))[0]; if (!x) throw Fail(404, 'That scope is gone.');
    if (!dm.office && !canApproveFor(data, who, x.project_id)) throw Fail(403, 'Only the job\'s PM, the office or an admin cancels a sub agreement.');
    const why = clip(body.reason, 300), at = new Date().toISOString(); if (x.status === 'void') return { ok: true, already: true };
    if (x.status === 'accepted' && !isAdmin(who)) throw Fail(403, 'The sub signed this agreement. Only an admin can cancel it.');
    if (x.status === 'accepted' && why.length < 5) throw Fail(400, 'Write why this signed agreement is cancelled.');
    await dbPatch('gc_sub_scope', 'id=' + eq(x.id), { status: 'void', updated_at: at, history: (Array.isArray(x.history) ? x.history : []).concat([{ version: x.version, title: x.title, total: x.total, data: x.data, status: x.status, at: x.updated_at, voidedAt: at, voidedBy: me, why: why }]).slice(-20) });
    await DG.note('scope', who, 'cancelled a ' + (x.status === 'accepted' ? 'signed ' : '') + 'sub agreement' + (why ? ': ' + why.slice(0, 70) : ''), x.status === 'accepted' ? 'medium' : 'info');
    return { ok: true };
  }
  if (action === 's-link') {
    const sid = s(body.subId); if (!okId(sid)) throw Fail(400, 'Pick a sub.');
    const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const op = s(body.op || 'status');
    if (op !== 'account' && !dm.price && !previewRole(data, who)) throw Fail(403, 'The office or the PM looks after a sub\'s private link. Use "Send" to send it to the sub.');   /* patch DOORGUARD */
    if (op === 'revoke' || op === 'regenerate') { await subLinkRevoke(sid); await DG.note('sublink', who, (op === 'revoke' ? 'turned off' : 'made a new') + ' portal link for ' + clip(sub.name, 60)); }
    if (op === 'revoke') return { ok: true, active: false };
    if (op === 'account') return { ok: true, account: await subHasPortal(data, sub) };   /* patch SUBJOB: the job row's "Not on the portal yet — 📨 Invite" */
    if (op === 'status') { const l = await subLinkActive(sid); return { ok: true, active: !!l, url: l ? linkFor(l.token) : '', viewed: l ? l.last_viewed_at : null, sent: l ? l.sent_at : null }; }
    const l = await subLinkCreate(sid, sub.name, me);
    return { ok: true, active: true, url: linkFor(l.token) };
  }
  if (action === 's-sub-preview') {   /* patch SUBJOBS: 👁 View their portal (read-only, 15 minutes, staff roles only) */
    if (!previewRole(data, who)) throw Fail(403, 'Only an admin, the office or a PM can view a sub\'s portal.');
    const sid = s(body.subId); if (!okId(sid)) throw Fail(400, 'Pick a sub.');
    const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const token = newToken(), now = Date.now();
    await dbPost('gc_portal_session', { id: sha(token), kind: 'preview', ident: 'staff preview', sub_id: s(sub.id), links: [], created_at: new Date(now).toISOString(), expires_at: new Date(now + PREVIEW_MIN * 60e3).toISOString(), revoked: false });
    return { ok: true, url: portalBase() + '/#sp=' + token, minutes: PREVIEW_MIN, sub: s(sub.name) };
  }
  if (action === 's-cust-preview') {   /* patch SUBJOBS: 🏠 Customer portal → 👁 View their portal (read-only, 15 minutes) */
    if (s(body.customerId)) {   /* patch PMPREVIEW (owner 12/22: "see the customers portals"): all of one customer's jobs, as they see it. Admins and the office: any customer; a PM: their own jobs only */
      const cid = s(body.customerId), all = SR().isOfficeOrAdmin(who) || officeUser(data, who), PE = require('./_lib/people.js'), su = staffUser(data, who) || {};
      const isPm = (PE.isPm({ role: su.role || who.role, profile: su.profile || who.profile })) && !PE.isApm({ role: su.role || who.role, profile: su.profile || who.profile });
      if (!all && !isPm) throw Fail(403, 'Only an admin, the office or the job\'s PM can view a customer\'s portal.');
      const mine = liveProjects(data).filter(function(x){ return require('./_lib/portalreq.js').customerIdOf(data, x) === cid && (all || low((pmOf(data, x) || {}).email) === low(who.email)); });
      if (!mine.length) throw Fail(404, all ? 'This customer has no job yet, so there is no portal to show.' : 'None of your jobs are for this customer.');
      let on = []; try { on = (await dbGet('gc_portal', 'select=project_id&revoked=eq.false&project_id=in.(' + mine.map(function(x){ return '"' + encodeURIComponent(s(x.id)) + '"'; }).join(',') + ')')).map(function(r){ return s(r.project_id); }); } catch (e) { on = []; }
      const ids = mine.map(function(x){ return s(x.id); }).filter(function(id){ return okId(id) && (!on.length || on.indexOf(id) > -1); }).slice(0, 200);
      const tk = newToken(), t0 = Date.now();
      await dbPost('gc_portal_session', { id: sha(tk), kind: 'cpreview', ident: 'staff preview', sub_id: null, links: ids, created_at: new Date(t0).toISOString(), expires_at: new Date(t0 + PREVIEW_MIN * 60e3).toISOString(), revoked: false });
      return { ok: true, url: portalBase() + '/#cp=' + tk, minutes: PREVIEW_MIN };
    }
    const pid = s(body.projectId); if (!okId(pid)) throw Fail(400, 'Open a job first.');
    const p = liveProjects(data).find(function(x){ return s(x.id) === pid; }); if (!p) throw Fail(404, 'That job is not in the CRM.');
    if (!custPreviewRole(data, who, p)) throw Fail(403, 'Only an admin, the office, a PM or the job\'s estimator can view the customer\'s portal.');
    const token = newToken(), now = Date.now();
    await dbPost('gc_portal_session', { id: sha(token), kind: 'cpreview', ident: 'staff preview', sub_id: null, links: [pid], created_at: new Date(now).toISOString(), expires_at: new Date(now + PREVIEW_MIN * 60e3).toISOString(), revoked: false });
    return { ok: true, url: portalBase() + '/#cp=' + token + '&job=' + encodeURIComponent(pid), minutes: PREVIEW_MIN };
  }
  if (action === 's-job-added') {   /* patch SUBJOBS: one short "You've been added to <job>": subs only, never a customer */
    const sid = s(body.subId), pid = s(body.projectId); if (!okId(sid) || !okId(pid)) throw Fail(400, 'Pick the job and the sub.');
    const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const p = liveProjects(data).find(function(x){ return s(x.id) === pid; });
    if (!p || !arr(p.subs).some(function(r){ return rowIsSub(r, sub) && rowLive(r); })) return { ok: true, sent: false, skipped: 'not on the job' };
    const to = low(sub.email);
    if (!okEmail(to)) return { ok: true, sent: false, skipped: 'no e-mail' };
    if (weekendCT()) return { ok: true, sent: false, skipped: 'weekend' };
    const l = await subLinkActive(sid);
    const sess = (await dbGet('gc_portal_session', 'select=id&kind=eq.partner&revoked=eq.false&sub_id=' + eq(sid) + '&limit=1'))[0];
    if (!(l && l.last_viewed_at) && !sess) return { ok: true, sent: false, skipped: 'no portal login yet' };
    const TAG = '👷 You were added to this job';
    const had = await dbGet('gc_portal_msg', 'select=id,text&project_id=' + eq(pid) + '&party=eq.' + encodeURIComponent('s:' + sid) + '&side=eq.gc&limit=200');
    if (had.some(function(m){ return s(m.text).indexOf(TAG) === 0; })) return { ok: true, sent: false, skipped: 'already told' };
    const tag = jobTagOf(data, pid) || s(SS().job(p).name);
    await msgInsert(pid, 's:' + sid, 'gc', me, TAG + (tag ? ' — ' + clip(tag, 120) : '') + '.', [], { notify: false });
    const link = await subLinkCreate(sid, sub.name, me);
    const es = lang(sub.lang) === 'es';
    const subj = (es ? 'Lo agregaron a ' : 'You\'ve been added to ') + clip(tag || 'a GrayCo job', 90);
    const res = await SNmailR('scope_sent', sub, pid, 'added|' + sid + '|' + pid, to, subj, mailHtml(subj, es ? 'GrayCo lo agregó a este trabajo. Ábralo en su portal para ver el alcance, las fechas y los mensajes.' : 'GrayCo added you to this job. Open it in your portal for the scope, dates and messages.', '', { href: linkFor(link.token) + '&job=' + encodeURIComponent(pid), label: es ? 'Abrir el trabajo' : 'Open the job' }));
    return { ok: true, sent: !!(res && res.ok) };
  }
  if (action === 's-link-send') {
    /* the person's click IS the approval (owner rule: nothing goes to a sub by itself) */
    const sid = s(body.subId); const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const to = low(body.to || sub.email);
    if (!okEmail(to)) throw Fail(400, 'This sub has no e-mail on file. Use Text or Copy link.');
    if (to !== low(sub.email) && !dm.price && !previewRole(data, who)) throw Fail(403, 'The link goes to the e-mail on the sub\'s record. Ask the office to change it.');   /* patch DOORGUARD */
    const l = await subLinkCreate(sid, sub.name, me);
    const L = MAIL[lang(body.lang || sub.lang)];
    /* GIVESUB: 🤝 Give to a sub — the e-mail names the job they were given (only when they are on it) */
    let subj = L.linkSubj, head = L.linkHead;
    const gpid = s(body.projectId); if (okId(gpid)) { const gp = liveProjects(data).find(function(x){ return s(x.id) === gpid; });
      if (gp && arr(gp.subs).some(function(r){ return rowIsSub(r, sub) && rowLive(r); })) { const tag = jobTagOf(data, gpid) || s(SS().job(gp).name); const es = lang(body.lang || sub.lang) === 'es';
        subj = (es ? 'GrayCo le dio un trabajo: ' : 'GrayCo gave you a job: ') + clip(tag || 'a GrayCo job', 90); head = es ? 'Tiene un nuevo trabajo con GrayCo' : 'You have a new job with GrayCo'; } }
    const res = await sendMail(to, subj, mailHtml(head, L.linkBody, '', { href: linkFor(l.token), label: L.linkBtn }, L.appTip), { kind: 'portal', subId: sid });   /* patch SUBREPLY */
    if (!res.ok) throw Fail(502, res.skipped === 'no-key' ? 'E-mail is not set up on Netlify (RESEND_API_KEY). Use Text or Copy link.' : 'The e-mail did not go out. Try again, or use Text / Copy link.');
    await dbPatch('gc_sub_link', 'token=' + eq(l.token), { sent_at: new Date().toISOString(), sent_via: 'email' });
    return { ok: true, sent: true, url: linkFor(l.token) };
  }
  if (action === 's-sub-hold') return subHoldStaff(data, body, who, me);   /* patch SUBREVIEW: ⛔ expired-COI holds — list (staff) · override (admin, logged) */
  if (action === 's-sched-req') return SY().staff(body, who, me, syDeps(data));   /* patch SCHEDSYNC: the PM's decisions */
  if (action === 's-selfjob') return SJ().staff(body, who, me, sjStaffDeps(data));   /* patch SUBSCHED2: 🧰 self-added subs — list · place · ✖ remove · decline */
  if (action === 's-sched') return SSCH().staff(body, who, me, schedDeps(data));   /* patch SUBSCHED: the subs' own schedule entries (list) · ✅ confirm · 📨 ask to move */
  if (action === 's-ack') {
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(s).filter(okId).slice(0, 300);
    if (ids.length) await dbPatch('gc_sub_event', 'applied_at=is.null&id=' + inq(ids), { applied_at: new Date().toISOString(), applied_by: clip(me, 80) });
    return { ok: true, acked: ids.length };
  }
  if (action === 's-bids-approve') {
    if (!SR().isOfficeOrAdmin(who) && !officeUser(data, who)) throw Fail(403, 'Only an admin or the office approves new subs.');   /* SUBSIGNUP: the office too */
    const rows = await dbGet('sp_rows', 'select=key,id,data&collection=eq.users&id=' + eq(body.id));
    const r = rows[0]; if (!r || (r.data || {}).role !== 'sub') throw Fail(404, 'That request is gone.');
    if (body.approve !== false && SVF().svUnconfirmed(r.data)) throw Fail(409, 'This sign-up has not confirmed its e-mail yet — it can be approved once they tap the link (🔐 Sub portal accounts → Resend).');   /* SIGNUPVERIFY */
    if (body.approve !== false && (r.data || {}).prevRemoved && (r.data || {}).approved !== true) {   /* patch SUBSEC: removed before → only an admin (by role) lets them back */
      if (!isAdmin(who)) throw Fail(403, 'This sign-up was removed before (' + GONE().flagLine(r.data.prevRemoved) + '). Only an admin can approve it.');
      if (/^rm_/.test(s(r.data.prevRemoved.id))) { try { await GONE().release(r.data.prevRemoved.id, { email: who.email, name: me }, 'new sign-up approved', s(r.data.company)); } catch (e) {} }
    }
    const ok = body.approve !== false, now = new Date().toISOString();
    if (!ok && body.deny && typeof body.deny === 'object') {   /* patch DENYREASON: ✕ Deny with a reason (Just deny · wrong / missing info · not a fit), the e-mail in their language, logged on the sign-up */
      const SD = require('./_lib/signupdeny.js'), dn = SD.clean(body.deny), pf0 = r.data || {}, lg = lang(pf0.lang);
      const w = SD.words(pf0, dn, { lang: lg, bidsBase: bidsBase(), phone: OFFICE_PHONE }), html = SD.html(mailHtml, w);
      if (body.preview === true) return { ok: true, preview: { to: okEmail(low(pf0.email)) ? low(pf0.email) : '', subject: w.subject, html: html, lang: lg, email: dn.email } };   /* nothing is written or sent */
      let mail = { ok: false, skipped: 'staff chose not to e-mail' };
      if (dn.email && !okEmail(low(pf0.email))) mail = { ok: false, skipped: 'no e-mail on the sign-up' };
      else if (dn.email) { const res = await require('./_lib/custquiet.js').run('reply', () => sendMail(pf0.email, w.subject, html, { kind: 'portal' })); mail = Object.assign({}, res || { ok: false }); }   /* the same sender as the approval e-mail; it answers their own sign-up */
      mail.lang = lg;
      const prof = SD.record(pf0, dn, me, who.email, mail, now);
      await dbPost('sp_rows?on_conflict=key', [{ key: r.key, collection: 'users', id: r.id, user_id: r.id, email: low(prof.email), data: prof, updated_at: now, updated_by: who.email }], 'resolution=merge-duplicates,return=minimal');
      return { ok: true, approved: false, denied: dn.mode, emailed: !!mail.ok, emailWhy: mail.ok ? '' : s(mail.skipped || mail.why || '') };
    }
    const already = (r.data || {}).approved === true && (r.data || {}).bidsRevoked !== true;   /* SUBSIGNUP: joined from an invite — already in; this is GrayCo's check */
    const where = require('./_lib/apprdone.js').whereOf(body.where) || '✅ Approvals';   /* patch APPRDONE: who / where / when — every computer closes the card */
    const prof0 = Object.assign({}, r.data, ok ? { approved: true, bidsRevoked: false, bidsApprovedAt: now, bidsApprovedBy: me, vetPending: false, vettedAt: now, vettedBy: me, mustFinish: (r.data || {}).mustFinish === true || !already, mustFinishAt: (r.data || {}).mustFinishAt || now } : { approved: false, bidsRevoked: true, bidsRevokedAt: now, bidsRevokedBy: me, vetPending: false });
    const d0 = r.data || {};
    if (ok ? (already && !vetDue(d0)) : (d0.bidsRevoked === true && d0.approved !== true)) return { ok: true, approved: ok, already: true, decidedOn: s(d0.bidsDecidedOn), decidedBy: s(d0.bidsDecidedBy || (ok ? d0.bidsApprovedBy : d0.bidsRevokedBy)) };   /* patch APPRDONE: decided already (another computer / page) — nothing is done twice, no second e-mail */
    const prof = require('./_lib/apprdone.js').stamp(prof0, ok, where, me, now);
    await dbPost('sp_rows?on_conflict=key', [{ key: r.key, collection: 'users', id: r.id, user_id: r.id, email: low(prof.email), data: prof, updated_at: now, updated_by: who.email }], 'resolution=merge-duplicates,return=minimal');
    try { await require('./_lib/apprping.js').audit({ key: 'bp:su:' + s(r.id), src: 'bp', kind: 'Sub sign-up', title: (ok ? 'Sign-up approved: ' : 'Sign-up denied: ') + (s(prof.company) || s(prof.name) || 'a sub'), decision: ok ? 'approved' : 'denied', by: me, email: low(who.email), role: isAdmin(who) ? 'admin' : 'office', note: 'on ' + where }); } catch (e) {}   /* patch APPRDONE: every path is in 📜 approvals history (the Approvals tab's own log of the same decision is a duplicate there and is dropped) */
    if (ok) {   /* patch BPFAST: the papers copy and the approval e-mail run side by side (the Approve click waited for both, one after the other) */
      const L = MAIL[lang(prof.lang)];
      await Promise.all([ (async function(){ try { prof.papersCrm = await papersToCrm(r.id); if (prof.papersCrm.length) await dbPost('sp_rows?on_conflict=key', [{ key: r.key, collection: 'users', id: r.id, user_id: r.id, email: low(prof.email), data: prof, updated_at: new Date().toISOString(), updated_by: who.email }], 'resolution=merge-duplicates,return=minimal'); } catch (e) {} })(),   /* patch SIGNUPPAPERS: the papers go with them into the CRM's Subs */
        already ? Promise.resolve(null) : require('./_lib/custquiet.js').run('reply', () => sendMail(prof.email, L.approvedSubj, mailHtml(L.approvedSubj, L.approvedBody, '', { href: portalBase(), label: L.approvedBtn }, L.appTip), { kind: 'portal' })) ]);   /* patch SIGNUPNOTE: the approval e-mail answers their sign-up — goes in data-entry mode too */   /* SUBSIGNUP: already in — no e-mail */
    }
    return { ok: true, approved: ok, checked: ok && already };
  }
  if (action === 's-first-logins') { if (!isAdmin(who)) throw Fail(403, 'Only an owner sees this list.'); return firstLogins(data); }   /* patch FIRSTCODE (read only) */
  if (action === 's-login') {
    /* the customer's portal login, for the job's portal card: e-mail, starter = first name, changed yes/no */
    if (!okId(body.projectId)) throw Fail(400, 'Open a job first.');
    const p = arr(data.projects).find(function(x){ return s(x.id) === s(body.projectId); });
    if (!p) throw Fail(404, 'That job is not in the cloud yet.');
    const custs = arr(data.customers);
    const c = CREC().sure(custs, p) || {};
    const email = okEmail(low(p.clientEmail || p.email || c.email)) ? low(p.clientEmail || p.email || c.email) : '';
    const phone = phone10(p.clientPhone || p.phone || c.phone);
    const sw = require('./_lib/greetname.js').G.starter(p, custs);   /* patch COSTARTER */
    const first = starterOf(sw.word);
    const keys = [email ? 'e:' + email : '', phone ? 'p:' + phone : ''].filter(Boolean);
    const linkRow = (await dbGet('gc_portal', 'select=token,sent_at,sent_via,last_viewed_at&revoked=eq.false&project_id=' + eq(p.id) + '&limit=1'))[0];   /* patch SUBJOBS: + sent / opened */
    if (body.op === 'reset') {
      if (!isAdmin(who)) throw Fail(403, 'Only an owner resets a customer password.');
      custKeys(data, [s(p.id)]).forEach(function(k){ if (keys.indexOf(k) < 0) keys.push(k); });   /* patch FIRSTCODE: every login of this job, and their open sign-ins end */
      if (keys.length) { await dbPatch('gc_portal_login', 'login=' + inq(keys), { pw_hash: null, changed: false, updated_at: new Date().toISOString() }); await lockClear(keys.map(function(k){ return 'e:' + hmac(k); })); await endSessions(keys); }
    }
    /* patch FIRSTCODE 2: the other people who can open this job with their own sign-in (household / team, or a sign-up that was let in), for
       admins: a reset does not end them. op 'end' takes one off (archived, with who / when) and ends their open sign-ins. */
    const tKeys = TEAM().custKeys(p, TEAM().custOf(p, custs));
    if (body.op === 'end') {
      if (!isAdmin(who)) throw Fail(403, 'Only an owner ends a sign-in.');
      if (body.kind === 'signup') await SUL().staff('s-su-remove', { id: body.id }, who, suDeps());
      else { const r = await TEAM().setStatus(tKeys, s(body.id), 'remove', { email: low(who.email), name: s(who.name) || me, role: 'staff' }, { staff: true }); await teamRevoke(r.member); }
    }
    const others = isAdmin(who) ? await loginOthers(p, tKeys, keys) : [];
    const rows = keys.length ? await dbGet('gc_portal_login', 'select=login,changed,updated_at&login=' + inq(keys)) : [];
    const ch = rows.find(function(x){ return x.changed; });
    const out = { ok: true, others: others, email: email, phone: phone, hasFirstName: !!first, starterCo: !!(first && sw.co), starterSays: first ? (sw.co ? 'first word of company name' : 'first name') : '', linkOn: !!linkRow, changed: !!ch, changedAt: ch ? ch.updated_at : null,
      loginWorks: !!(keys.length && first && linkRow), text: textReady(), sentAt: linkRow ? linkRow.sent_at || null : null, sentVia: linkRow ? s(linkRow.sent_via) : '', viewedAt: linkRow ? linkRow.last_viewed_at || null : null,   /* patch SUBJOBS: sent / opened */
      why: !keys.length ? 'Add an e-mail or mobile number to give this customer a portal login.' : (!first ? 'No customer first name or company name on the job — only the link works.' : (!linkRow ? 'The portal link is off, so the login is off too.' : '')) };
    if (body.op === 'welcome' && linkRow) {
      /* the welcome note (the PM's click is the approval): by text when Twilio is set up, else from the PM's own phone */
      const link = portalBase() + '/#t=' + linkRow.token;
      const msg = 'Hi ' + require('./_lib/greetname.js').greet(data, p) + ', this is GrayCo. Your project page: ' + link + ' — or sign in at ' + portalBase().replace(/^https:\/\//, '') + ' · ' + (phone && !email ? 'Phone: ' + phone : 'E-mail: ' + email) + (ch ? ' · Password: the one you chose' : sw.co ? ' · Your password is the first word of your company name: ' + sw.word + ' (the first time, we send you a 6-digit code and you pick your own password).' : ' · Your password is your first name: ' + (sw.word || first || 'your first name') + ' (the first time, we send you a 6-digit code and you pick your own password).');   /* patch CUSTPORTAL (owner 11/02); patch COSTARTER: a company → its first word */
      out.message = msg;
      let smsNo = false; try { const SC = require('./_lib/smsconsent.js'); smsNo = SC.statusFor({ projects: [p] }, phone, await SC.registry()) === 'no' || (await SC.live(phone)) === 'no'; } catch (e) {}   /* patch SMSCONSENT: declined → the PM sends it from their own phone */
      if (phone && textReady() && !smsNo && body.via !== 'pm-phone') { let pk = null; try { pk = await require('./_lib/smsalert.js').custFrom(phone); } catch (e) {}   /* patch LOCALNUMS: the PM's welcome goes out on the customer's local number */
        const tx = await sendText(phone, msg, pk && pk.from); out.sent = tx.ok ? 'text' : ''; if (tx.ok && pk && pk.store) { try { await pk.store.afterSend(phone, pk); } catch (e) {} } if (tx.held) { out.held = true; out.scheduled = true; out.releaseAt = tx.held.releaseAt; out.say = require('./_lib/custquiet.js').SAY; } }   /* patch CUSTQUIET: 7 PM–7 AM it waits for 7 AM */
      if (!out.sent && phone) out.sms = 'sms:' + phone + '?body=' + encodeURIComponent(msg);
    }
    return out;
  }
  if (action === 's-settings') {
    if (body.set && typeof body.set === 'object') {
      if (!isAdmin(who)) throw Fail(403, 'Only an owner changes portal settings.');
      const cur = settingsOf(data);
      const next = Object.assign({}, cur, { deviceCode: body.set.deviceCode === undefined ? (cur.deviceCode || 'auto') : (low(body.set.deviceCode) === 'off' ? 'off' : 'auto'), by: me, updatedAt: new Date().toISOString() });
      if (body.set.invPhotoMin !== undefined) next.invPhotoMin = SW().minOf({ invPhotoMin: body.set.invPhotoMin });   /* patch SUBPHOTOS: photos before a sub's invoice */
      const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ key: 'gc_sub_portal_settings', value: next, updated_at: next.updatedAt }) });
      if (!r.ok) throw Fail(502, 'Could not save the setting.');
      kvCache = null;
      return { ok: true, settings: next };
    }
    return { ok: true, settings: Object.assign({ deviceCode: 'auto', invPhotoMin: SW().DEFAULT_MIN }, settingsOf(data)), text: textReady(), mail: !!s(process.env.RESEND_API_KEY) && !mailOff() };
  }
  throw Fail(400, 'Bad request');
}


/* ═══ patch PORTALTEAM (owner 11/23: "The portal should be for the company … let their sign up be for everyone in their companies") ═══
   The team of a sub company (portal.grayco-cs.com, the partner portal) and of a customer (household / GC-commercial company):
   _lib/portalteam.js holds the rules and the rows. Here: who is signing in, the 👥 My team actions, and the sign-in doors.
     sub:      p-team · p-team-add {name, email, phone} · p-team-invite {id} · p-team-remove {id} · p-team-restore {id} · p-team-notify {on}
     customer: c-team · c-team-add · c-team-invite · c-team-remove · c-team-restore · c-team-notify  (residential: the account holder
               manages the household; GC / commercial: any member). The customer's words never mention the sub portal, and back.
   A member's sign-in (code or password) opens exactly the company's portal: the same CRM sub (partner) or the holder's job links
   (customer). Removing someone ends their signed-in devices at once and refuses their next sign-in; the record stays. */
const TEAM_OFF = 'You were taken off your company\'s GrayCo portal team. Ask a coworker to add you back, or call GrayCo ' + OFFICE_PHONE + '.';
const TEAM_VERIFY = 'Check your e-mail: tap the confirm link we sent to finish joining your company on the GrayCo portal (it works for 24 hours). Signing up again sends a new one.';
function TEAM(){ return require('./_lib/portalteam.js'); }
async function teamPrimaryOff(id, match){ try { return (await TEAM().find(id)).some(function(m){ return m.primary === true && m.status === 'removed' && match(m); }); } catch (e) { return false; } }
async function bidProfById(pid){ try { const r = (await dbGet('sp_rows', 'select=data&collection=eq.users&id=' + eq(pid)))[0]; return r && r.data || null; } catch (e) { return null; } }
/* patch SUBJOB: can this sub get into their portal now? a link they opened, a live partner (password / device) session, or an approved
   bid-site sign-in tied to this record (the sign-in turns their portal on — subPortalAfterPassword). Reads only. */
async function subHasPortal(data, sub){
  if (!sub) return false;
  const ids = subAliasIds(data, sub).filter(okId).slice(0, 20);
  const l = await subLinkActive(s(sub.id)); if (l && l.last_viewed_at) return true;
  if (ids.length) { const ss = await dbGet('gc_portal_session', 'select=id&kind=eq.partner&revoked=eq.false&sub_id=' + inq(ids) + '&limit=1'); if (ss.length) return true; }
  const prof = await bidProfOfSub(data, sub);
  return !!(prof && prof.approved === true && prof.bidsRevoked !== true && prof.signinDisabled !== true);
}
/* the bid-site profile behind a CRM sub (the same links crmSubOf honors), or null */
async function bidProfOfSub(data, sub){
  if (sub && sub.bidOnly) { const rows = await dbGet('sp_rows', 'select=data&collection=eq.users&email=' + eq(low(sub.email))); return (rows[0] && rows[0].data) || null; }
  let rows = []; try { rows = await dbGet('sp_rows', 'select=data&collection=eq.users&limit=5000'); } catch (e) { return null; }
  const list = rows.map(function(r){ return r.data || {}; }).filter(function(u){ return u.role === 'sub' && s(u.id); });
  return list.find(function(u){ const c = crmSubOf(data, u); return c && s(c.id) === s(sub.id); }) || null;
}
/* a team row's company → the CRM sub (or bid-only sub) whose portal it opens */
async function teamSubOf(data, m){
  const k = s(m.company);
  if (/^crm:/.test(k)) return subById(data, k.slice(4));
  if (/^sp:/.test(k)) { const prof = await bidProfById(k.slice(3)); if (!prof || prof.role !== 'sub' || prof.signinDisabled === true) return null; return crmSubOf(data, prof) || bidOnlySub(prof); }
  return null;
}
async function teamPartnerMatch(data, id){
  const m = await TEAM().activeFor(id, 'sub'); if (!m) return null;
  const sub = await teamSubOf(data, m); if (!sub || subOff(data, [sub.id])) return null;
  let link = await subLinkActive(sub.id);
  if (!link && sub.bidOnly) { try { link = await subLinkCreate(sub.id, sub.name, 'team member sign-in (company approved)'); } catch (e) { link = null; } }
  if (!link) return null;
  return { kind: 'partner', sub: sub, links: [link.token], email: low(m.email), lang: lang(sub.lang), member: m };
}
async function teamCustMatch(data, id){
  const m = await TEAM().activeFor(id, 'customer'); if (!m) return null;
  const hid = TEAM().custIdent(m.company); if (!hid) return null;
  const r = await customerMatch(data, hid, true); if (!r) return null;
  return Object.assign({}, r, { email: low(m.email), member: m });
}
async function teamMemberBySession(sess, kind){
  if (!sess || !sess.ident) return null;
  try { return (await TEAM().all()).find(function(m){ return m.primary !== true && m.kind === kind && TEAM().active(m) && TEAM().identOfMember(m).some(function(k){ return hmac(k) === sess.ident; }); }) || null; } catch (e) { return null; }
}
async function loginOthers(p, tKeys, keys){
  const TM = TEAM(), out = TM.members(await TM.ofCompany(tKeys)).filter(TM.active).map(function(m){ return { kind: 'team', id: s(m.id), name: s(m.name), email: low(m.email), phone: s(m.phone), at: s(m.restoredAt || m.addedAt), by: s(m.addedBy && (m.addedBy.name || m.addedBy.email)) }; });
  (await SUL().grantedOn(suDeps(), s(p.id))).forEach(function(x){ if (!((x.keys || []).length && x.keys.every(function(k){ return keys.indexOf(k) > -1; }))) out.push({ kind: 'signup', id: x.id, name: x.name, email: x.email, phone: x.phone, at: x.at, by: x.by }); });
  return out.sort(function(a, b){ return b.at.localeCompare(a.at); });
}
async function teamRevoke(m){
  const ids = TEAM().identOfMember(m).map(hmac); if (!ids.length) return;
  try { await dbPatch('gc_portal_session', 'revoked=eq.false&ident=' + inq(ids), { revoked: true }); } catch (e) {}
}
async function teamCcSub(subId){
  try { const data = await crmData(false), sub = subById(data, subId) || null; const prof = sub ? await bidProfOfSub(data, sub) : null;
    return await TEAM().notifyList([TEAM().keyCrm(subId)].concat(prof ? [TEAM().keySub(prof.id)] : [])); } catch (e) { return []; }
}
/* who is this session, for the team: { meId: 'primary' | <member id>, actor, member } */
function teamActor(rows, primary, ident, primaryKeys){
  const TM = TEAM();
  if (ident) {
    const m = TM.members(rows).find(function(x){ return TM.active(x) && TM.identOfMember(x).some(function(k){ return hmac(k) === ident; }); });
    if (m) return { meId: m.id, member: m, actor: { email: low(m.email), name: s(m.name), role: 'member' } };
    if (primaryKeys && primaryKeys.length && !primaryKeys.some(function(k){ return hmac(k) === ident; })) return { meId: '', actor: null };
  }
  return { meId: 'primary', actor: { email: low(primary.email), name: s(primary.name) || 'Main contact', role: 'primary' } };
}
/* a Supabase sign-in for a sub coworker (so the bid site's password works) + a one-time "choose your password" link — a person's click only */
async function teamSetPw(email, name){
  try { await fetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: H(), body: JSON.stringify({ email: email, password: crypto.randomBytes(24).toString('base64url') + 'a1', email_confirm: true, user_metadata: { name: clip(name, 80), portal: 'team' } }) }); } catch (e) {}
  try { const r = await fetch(sbUrl() + '/auth/v1/admin/generate_link', { method: 'POST', headers: H(), body: JSON.stringify({ type: 'recovery', email: email, redirect_to: portalBase() + '/' }) });
    const j = await r.json().catch(function(){ return {}; }); return s(j.action_link || (j.properties && j.properties.action_link)); } catch (e) { return ''; }
}
async function teamTaken(email){
  if (!email) return '';
  try { const st = await dbGet('gc_staff', 'select=email&email=' + eq(email)); if (st.length) return 'That is a GrayCo staff e-mail.'; } catch (e) {}
  try { const u = await dbGet('sp_rows', 'select=id&collection=eq.users&email=' + eq(email)); if (u.length) return 'That e-mail already has its own GrayCo portal account. Call GrayCo ' + OFFICE_PHONE + ' to move it to your team.'; } catch (e) {}
  return '';
}
async function teamAct(T, action, body){
  /* T = { keys, primary, me, canManage, kind, companyName, es, crmSubId, setPw } */
  const TM = TEAM(), op = action.replace(/^[pc]-team-?/, '') || 'list';
  const out = function(rows){ return { ok: true, kind: T.kind, company: T.companyName, me: T.me.meId, canManage: T.canManage, notify: T.me.member ? T.me.member.notify === true : true,
    team: TM.teamOut(T.primary, rows, T.me.meId), household: T.household === true }; };
  if (!T.me.actor) throw Fail(403, 'Sign in with your own e-mail or mobile number to see your team.');
  if (op === 'list') return out(await TM.ofCompany(T.keys));
  if (op === 'notify') {
    if (!T.me.member) return Object.assign(out(await TM.ofCompany(T.keys)), { note: 'The main contact always gets GrayCo\'s notices.' });
    await TM.setNotify(T.keys, T.me.member.id, body.on === true, T.me.actor);
    return out(await TM.ofCompany(T.keys));
  }
  if (!T.canManage) throw Fail(403, T.kind === 'customer' ? 'Only the account holder adds or removes people.' : 'You cannot change this team.');
  if (op === 'add') {
    const m = await TM.add(T.keys, { name: body.name, email: body.email, phone: body.phone }, T.me.actor, { kind: T.kind, companyName: T.companyName, primary: T.primary, taken: teamTaken });
    const r = out(await TM.ofCompany(T.keys)); r.added = TM.view(m); return r;
  }
  if (op === 'invite') {
    const m = await TM.getOne(T.keys, s(body.id));
    const inv = await TM.invite(m, T.me.actor, { url: portalBase() + '/', company: T.companyName, byName: T.me.actor.name, es: T.es, setPw: T.setPw && okEmail(m.email) ? function(e){ return T.setPw(e, m.name); } : null });
    return Object.assign(out(await TM.ofCompany(T.keys)), { invite: inv });
  }
  if (op === 'remove' || op === 'restore') {
    const r = await TM.setStatus(T.keys, s(body.id), op, T.me.actor, { primary: T.primary, kind: T.kind, companyName: T.companyName, crmSubId: T.crmSubId });
    if (op === 'remove' && !r.unchanged) await teamRevoke(r.member);
    return Object.assign(out(await TM.ofCompany(T.keys)), { self: op === 'remove' && r.member && (r.member.id === T.me.meId || (r.member.primary && T.me.meId === 'primary')) });
  }
  throw Fail(400, 'Bad request');
}
async function pTeam(ctx, action, body){
  const TM = TEAM(), sub = ctx.sub;
  const prof = await bidProfOfSub(ctx.data, sub);
  const keys = prof ? [TM.keySub(prof.id), TM.keyCrm(sub.id)] : [TM.keyCrm(sub.id)];
  const primary = prof ? { name: s(prof.name), email: low(prof.email), phone: s(prof.phone) } : { name: s(sub.contact || sub.name), email: low(sub.email), phone: s(sub.phone) };
  const rows = await TM.ofCompany(keys);
  const me = teamActor(rows, primary, ctx.sess && ctx.sess.ident, null);   /* a link / code sign-in of the sub's own e-mail or phone = the main contact */
  return teamAct({ keys: keys, primary: primary, me: me, canManage: true, kind: 'sub', companyName: s(sub.company || sub.name), es: lang(sub.lang) === 'es', crmSubId: s(sub.id),
    setPw: prof ? teamSetPw : null }, action, body);
}
async function cTeam(event, action, body, pids){
  const TM = TEAM(), data = await crmData(false), custs = arr(data.customers);
  const projects = liveProjects(data).filter(function(p){ return pids.indexOf(s(p.id)) > -1; }).sort(function(a, b){ return s(a.id).localeCompare(s(b.id)); });
  if (!projects.length) throw Fail(404, NOT_ACTIVE);
  const p0 = projects[0], c0 = TM.custOf(p0, custs);
  let keys = []; projects.forEach(function(p){ TM.custKeys(p, TM.custOf(p, custs)).forEach(function(k){ if (keys.indexOf(k) < 0) keys.push(k); }); });
  const first = TM.custKeys(p0, c0); keys = first.concat(keys.filter(function(k){ return first.indexOf(k) < 0; }));
  if (!keys.length) throw Fail(400, 'GrayCo needs your e-mail or mobile number on file first. Call ' + OFFICE_PHONE + '.');
  const primary = { name: s(p0.client) || s(c0.name), email: low(p0.clientEmail || p0.email || c0.email), phone: s(p0.clientPhone || p0.phone || c0.phone) };
  const rows = await TM.ofCompany(keys);
  const tok = s(gcHeader(event, 'x-portal-token'));
  let ident = null, sess = null;
  if (!TOKEN_RE.test(tok)) { sess = await sessionOf(gcHeader(event, 'x-portal-session')); ident = sess && sess.ident || null; }
  const me = teamActor(rows, primary, ident, keys.map(function(k){ return k.slice(3); }));
  const com = projects.some(function(p){ return TM.commercial(p, TM.custOf(p, custs)); });
  if (body.preview === true && action !== 'c-team') throw Fail(400, 'This is a preview — only the customer changes their team.');
  if (sess && action !== 'c-team') await addrNeedsCode(sess.id);   /* patch FIRSTCODE 2 */
  return teamAct({ keys: keys, primary: primary, me: me, canManage: com ? !!me.actor : me.meId === 'primary', kind: 'customer', household: !com, companyName: s(c0.company || c0.name || p0.client), es: low(body.lang) === 'es', crmSubId: '' }, action, body);
}
/* ═══ end patch PORTALTEAM (server) ═══ */
/* ═══ patch PORTALSIGNUP — the public sign-up's helpers (the rules: _lib/portalsignup.js) ═══ */
function SUL(){ return require('./_lib/portalsignup.js'); }
function suDeps(){
  return { core: function(){ return require('./portal.js')._core; }, crmData: crmData, liveProjects: liveProjects, customerMatch: customerMatch, sessionCreate: sessionCreate,
    hmac: hmac, sendMail: sendMail, mailHtml: mailHtml, portalBase: portalBase, isAdmin: isAdmin,
    revokeIdents: async function(ids){ ids = ids.filter(Boolean); if (ids.length) await dbPatch('gc_portal_session', 'revoked=eq.false&kind=in.(' + CUST_KINDS + ')&ident=' + inq(ids), { revoked: true }); } };
}
/* ═══ end patch PORTALSIGNUP ═══ */
/* ── the door ──────────────────────────────────────────────────────────────── */
async function notActive(headers, t0){
  const wait = MIN_FAIL_MS + Math.floor(Math.random() * 60) - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  return { statusCode: 404, headers: headers, body: JSON.stringify({ ok: false, error: NOT_ACTIVE }) };
}
exports.handler = async function (event) {
  event = event || {};
  const t0 = Date.now();
  const headers = gcCors(event);
  const reply = function(code, obj){ return { statusCode: code, headers: headers, body: JSON.stringify(obj) }; };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 7e6) return reply(413, { ok: false, error: 'That is too big to send.' });
  let body = {};
  try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, { ok: false, error: 'Bad request' }); }
  const action = s(body.action);
  const ip = ipOf(event);
  try {
    if (!svcKey()) return reply(500, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY.' });
    if (/^s-/.test(action)) {
      const who = await gcStaffAuth(event);
      if (!who.ok) return reply(who.statusCode, { ok: false, error: who.error });
      return reply(200, await require('./_lib/custquiet.js').byPerson(function(){ return staffAction(action, body, who); }));   /* patch NOMASS */
    }
    if (action === 'signin-password') {
      if (limited(ip, 'pw')) { await sleep(3000); return reply(429, { ok: false, error: 'Please wait a moment and try again, or tap "Forgot password?" to get a code.' }); }   /* patch PWNOLOCK: robots only (300 tries / 10 min from one address) */
      return reply(200, await passwordSignin(body, ip));
    }
    if (action === 'c-password') {
      if (limited(ip, 'pub')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      const r = await customerPassword(event, body); if (!r) return notActive(headers, t0);
      return reply(200, r);
    }
    if (action === 'su-start') {   /* patch PORTALSIGNUP: the public sign-up (Customer / Other) — always the same answer */
      if (limited(ip, 'signup')) { await sleep(MIN_FAIL_MS); return reply(429, { ok: false, error: 'Too many sign-ups from here. Wait a few minutes and try again.' }); }
      const r = await SUL().start(body, ip, suDeps()); await padTo(t0); return reply(200, r);
    }
    if (action === 'su-confirm') {   /* patch PORTALSIGNUP: the confirm link's button */
      if (limited(ip, 'suconf')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      try { return reply(200, await SUL().confirm(body, ip, suDeps())); } catch (e) { noteBad(ip, 'suconf'); throw e; }
    }
    if (action === 'addr-signin') {   /* patch ESTFLOW: job address + the last 4 of the phone on file */
      if (limited(ip, 'addr')) { await sleep(MIN_FAIL_MS); return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes, or ask for a code.' }); }
      noteBad(ip, 'addr'); return reply(200, await addrSignin(body, ip));   /* patch FIRSTCODE 2: every try counts, right or wrong */
    }
    if (action === 'addr-code-start') {   /* patch ESTFLOW: a code to the phone / e-mail on file for the job at that address (always the same answer) */
      if (limited(ip, 'addrcode')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      return reply(200, await addrCodeStart(body, ip));
    }
    if (action === 'addr-code-verify') {
      if (limited(ip, 'verify')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      try { return reply(200, await addrCodeVerify(body, ip)); } catch (e) { noteBad(ip, 'verify'); throw e; }
    }
    if (action === 'signin-start') {
      if (limited(ip, 'signin')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      return reply(200, await signinStart(body, ip));
    }
    if (action === 'signin-verify' || action === 'device-verify') {
      if (limited(ip, 'verify')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      try { return reply(200, action === 'signin-verify' ? await signinVerify(body) : ((await deviceVerify(event, body)) || (await notActive(headers, t0)))); }
      catch (e) { noteBad(ip, 'verify'); throw e; }
    }
    if (limited(ip, /^p-/.test(action) ? 'app' : 'pub')) { await sleep(MIN_FAIL_MS); return reply(429, { ok: false, error: 'Too many tries. Please call GrayCo ' + OFFICE_PHONE + '.' }); }
    if (action === 'open') { const r = await openLink(event); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); } return reply(200, r); }
    if (action === 'device-start') { const r = await deviceStart(event); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); } return reply(200, r); }
    if (action === 'signout') {
      const tok = s(gcHeader(event, 'x-portal-session'));
      if (TOKEN_RE.test(tok)) await dbPatch('gc_portal_session', 'id=' + eq(sha(tok)), { revoked: true });
      return { statusCode: 200, headers: headers, multiValueHeaders: { 'Set-Cookie': SK().clearCookies(KEEP_COOKIE, KEEP_PATH) }, body: JSON.stringify({ ok: true }) };   /* patch STAYSIGNEDIN: and the device's backup */
    }
    if (action === 'keep-set' || action === 'keep-restore' || action === 'keep-forget') {   /* patch STAYSIGNEDIN: the device's backup copy */
      const r = await keepAction(event, action);
      return Object.assign({ statusCode: 200, headers: headers, body: JSON.stringify(r.body) }, r.cookie ? { multiValueHeaders: { 'Set-Cookie': r.cookie } } : {});
    }
    if (action === 'c-app') {   /* patch PORTALAPP: "Add to Home Screen" — this device's long session + the install's one-time handoff */
      const r = await appStart(event); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      return reply(200, r);
    }
    if (action === 'bids-handoff') {   /* patch SUBREVIEW: signed in on the bid site → a one-time code that opens the GrayCo Portal signed in */
      if (limited(ip, 'pub')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      return reply(200, await bidsHandoff(event));
    }
    if (action === 'sub-claim') {   /* patch SUBREVIEW: the portal trades that one-time code for the sub's own session */
      if (limited(ip, 'pub')) return reply(429, { ok: false, error: 'Too many tries. Wait a few minutes.' });
      const r = await subClaim(body); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      return reply(200, r);
    }
    if (action === 'app-claim') {   /* patch PORTALAPP: the installed app's first open trades the handoff for its own session */
      const r = await appClaim(body); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      return reply(200, r);
    }
    if (action === 'whoami') {
      const sess = await sessionOf(gcHeader(event, 'x-portal-session'));
      if (!sess && await pwChangeSession(gcHeader(event, 'x-portal-session'))) return reply(200, { ok: true, kind: 'customer', mustChangePassword: true });   /* patch HEALTH2 (owner rule: the "set your own password" step comes back after a reload until it is saved): a starter sign-in's 'pwchange' session is still good — say so, and nothing else (no jobs, no names); every other door still refuses it (sessionOf) and c-password is its only way in */
      if (!sess) { const pend = await pendAction(event, 'whoami', body); if (pend) return reply(200, pend); }   /* patch SUBPEND: waiting for approval (or just approved → partner) */
      if (!sess) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      return reply(200, { ok: true, kind: sess.kind });
    }
    if (action === 'pend-me' || action === 'pend-contact' || action === 'pend-bids') {   /* patch SUBPEND: the pending session's only doors (+ PORTALOPEN pend-bids) */
      const r = await pendAction(event, action, body); if (!r) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      return reply(200, r);
    }
    if (/^c-/.test(action)) {
      { const cpv = TOKEN_RE.test(s(gcHeader(event, 'x-portal-token'))) ? null : await previewOf(gcHeader(event, 'x-portal-session'), 'cpreview');   /* patch SUBJOBS: the customer preview: read only */
        if (cpv) {
          if (!cPreviewAllowed(action)) return reply(403, { ok: false, preview: true, error: 'This is a preview — only the customer can do this from their own portal.' });
          return reply(200, await customerAction(action, Object.assign({}, body, { preview: true }), cpv.pids, null));
        } }
      const pids = await customerPids(event);
      if (!pids) { noteBad(ip, 'pub'); return notActive(headers, t0); }
      if (/^c-team/.test(action)) return reply(200, await cTeam(event, action, body, pids));   /* patch PORTALTEAM: 👥 Household / My team */
      if (action === 'c-jobs' && !TOKEN_RE.test(s(gcHeader(event, 'x-portal-token')))) { const more = await newJobsOn(await sessionOf(gcHeader(event, 'x-portal-session')), pids); more.forEach(function(x){ if (pids.indexOf(x) < 0) pids.push(x); }); }
      if (action === 'c-jobs') return reply(200, await withToSign(await customerAction(action, body, pids, event)));   /* patch PORTALFIX2: "✍️ N to sign" on the job switcher */
      return reply(200, await customerAction(action, body, pids, event));   /* patch PORTALTEAM: + event (who is writing) */
    }
    if (action === 'p-plan-request' && limited(ip, 'bid')) return reply(429, { ok: false, error: 'Too many requests sent from here. Wait a few minutes.' });   /* patch SUBPLANS */
    if (action === 'p-bid-request' && limited(ip, 'bid')) return reply(429, { ok: false, error: 'Too many requests sent from here. Wait a few minutes.' });   /* patch PLANREQ */
    if (action === 'p-bid-ask' && limited(ip, 'bid')) return reply(429, { ok: false, error: 'Too many questions sent from here. Wait a few minutes.' });   /* patch BIDPOST */
    if (action === 'p-insp-req' && limited(ip, 'sched')) return reply(429, { ok: false, error: 'Too many requests sent from here. Wait a few minutes.' });   /* patch INSPECT2 */
    if (action === 'p-sched-req' && s(body.kind) && limited(ip, 'sched')) return reply(429, { ok: false, error: 'Too many schedule changes sent from here. Wait a few minutes.' });   /* patch SCHEDSYNC */
    if (action === 'p-selfjob' && s(body.op) === 'add' && limited(ip, 'selfjob')) return reply(429, { ok: false, error: 'Too many addresses sent from here. Wait a while.' });   /* patch SUBSCHED2 */
    if (action === 'p-sched' && s(body.op) && s(body.op) !== 'list' && limited(ip, 'sched')) return reply(429, { ok: false, error: 'Too many schedule changes sent from here. Wait a few minutes.' });   /* patch SUBSCHED */
    if (action === 'p-bid-save' && limited(ip, 'bid')) return reply(429, { ok: false, error: 'Too many bids sent from here. Wait a few minutes.' });   /* patch SUBBIDS */
    if (action === 'p-invoice-make' && s(body.op) === 'send' && limited(ip, 'invmk')) return reply(429, { ok: false, error: 'Too many invoices sent from here. Wait a few minutes.' });   /* patch SUBINVMAKE */
    if (/^p-/.test(action)) {
      const sess = await sessionOf(gcHeader(event, 'x-portal-session'));
      if (!sess && await pendRow(event)) return reply(403, { ok: false, pending: true, error: 'Your account is waiting for GrayCo to approve it. Call GrayCo ' + OFFICE_PHONE + '.' });   /* patch SUBPEND: a pending session never opens the partner portal */
      if (!sess) {   /* patch SUBJOBS: a staff preview (👁 View their portal): read only */
        const pv = await previewOf(gcHeader(event, 'x-portal-session'), 'preview');
        if (pv) {
          if (!previewAllowed(action, body)) return reply(403, { ok: false, preview: true, error: 'This is a preview — only the sub can do this from their own portal.' });
          const ctx = await partnerCtx(pv); ctx.sess = pv; ctx.preview = true; ctx.ip = ipOf(event); ctx.ua = clip(gcHeader(event, 'user-agent'), 200);
          return reply(200, await partnerAction(action, body, ctx));
        }
      }
      if (!sess || sess.kind !== 'partner') { noteBad(ip, 'app'); return notActive(headers, t0); }
      { const ctx = await partnerCtx(sess); ctx.sess = sess; ctx.ip = ipOf(event); ctx.ua = clip(gcHeader(event, 'user-agent'), 200); return reply(200, await partnerAction(action, body, ctx)); }
    }
    return reply(400, { ok: false, error: 'Bad request' });
  } catch (e) {
    if (e && e.status) return reply(e.status, Object.assign({ ok: false, error: e.message }, e.extra || {}));
    console.error('[portal-access]', action, e);
    return reply(500, { ok: false, error: 'Something went wrong. Try again, or call GrayCo ' + OFFICE_PHONE + '.' });
  }
};
/* ═══ patch SUBREVIEW (owner 12/14) ═════════════════════════════════════════════════════════════════════════════════════════════
   6. ONE sub sign-in for the portal and the bid site (both addresses stay). The credentials were already shared (the bid-site account
      signs in here — subPasswordLogin); now the SESSION crosses too, both ways, with one-time codes and the existing checks:
        · bids → portal: bidsHandoff — the bid site's own sign-in (subportal.js whoAmI: blocked / removed / turned-off accounts refused)
          → subPortalAfterPassword (the same CRM-sub + active-link rules as a password sign-in) → a one-time 'handoff' row (5 minutes,
          sub_id set; sessionOf never treats it as a session; appClaim only takes customer ones) → the portal's #sh=<code> →
          subClaim: used once, the sub's link still on → their own partner session.
        · portal → bids: pBidsOpen — the signed-in partner's OWN bid-site account (linked to this CRM sub; approved; not turned off /
          removed) → a one-time Supabase sign-in (admin generate_link 'magiclink' — nothing is e-mailed; the service key stays on the
          server) → the bid site's #gch=<token> → it trades it for its normal sign-in (subportal-app auth.js takeHandoffFromUrl).
      No secret is in a file; a sub only ever reaches their own company. ── */
function SH(){ return require('./_lib/subhold.js'); }
const HANDOFF_MIN = 5;
async function bidsHandoff(event){
  let who; try { who = await require('./subportal.js')._hub.whoAmI(event); } catch (e) { throw Fail(e.status || 401, e.message || 'Please sign in.'); }
  if (!who || who.isAdmin || !who.isSub || who.isSupplier || !who.profile || who.approved !== true) throw Fail(403, 'Your GrayCo Portal is not turned on yet. Call GrayCo ' + OFFICE_PHONE + '.');
  const mail = low(who.email); if (!okEmail(mail)) throw Fail(403, 'Please sign in again.');
  const data = await crmData(true);
  const sp = await subPortalAfterPassword(data, mail);
  if (!sp || sp.noPortal || !sp.sub) throw Fail(403, 'Your GrayCo Portal is not turned on yet. Call GrayCo ' + OFFICE_PHONE + '.');
  const code = await sessionCreate('handoff', hmac('e:' + mail), s(sp.sub.id), sp.links, HANDOFF_MIN / 1440);
  return { ok: true, url: portalBase() + '/#sh=' + code };
}
async function subClaim(body){
  const h = s(body.h); if (!TOKEN_RE.test(h)) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&kind=eq.handoff&id=' + eq(sha(h))))[0];
  if (!row || row.revoked === true || !s(row.sub_id) || Date.parse(row.expires_at) < Date.now()) return null;
  const links = (Array.isArray(row.links) ? row.links : []).map(String).filter(function(t){ return TOKEN_RE.test(t); });
  const live = links.length ? await dbGet('gc_sub_link', 'select=token,sub_id&revoked=eq.false&token=' + inq(links)) : [];
  if (!live.some(function(x){ return s(x.sub_id) === s(row.sub_id); })) return null;
  const used = await fetch(sbUrl() + '/rest/v1/gc_portal_session?revoked=eq.false&id=' + eq(row.id), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ revoked: true, last_seen_at: new Date().toISOString() }) });
  const got = used.ok ? await used.json().catch(function(){ return []; }) : [];
  if (!Array.isArray(got) || !got.length) return null;   /* one use only */
  let L0 = 'en'; try { L0 = lang((subById(await crmData(false), s(row.sub_id)) || {}).lang); } catch (e) {}
  return { ok: true, kind: 'partner', lang: L0, session: await sessionCreate('partner', row.ident, s(row.sub_id), links) };
}
/* the signed-in partner's own bid-site account (sp_rows users, role sub, linked to THIS CRM sub) → a one-time bid-site sign-in */
async function pBidsOpen(ctx){
  if (ctx.preview) throw Fail(403, 'This is a preview — only the sub can do this from their own portal.');
  const sub = ctx.sub, rows = await dbGet('sp_rows', 'select=data&collection=eq.users');
  const mine = rows.map(function(r){ return r && r.data; }).filter(function(p){
    if (!p || p.role !== 'sub' || p.approved !== true || p.signinDisabled === true || p.bidsRevoked === true || !okEmail(low(p.email))) return false;
    if (s(p.crmSubId) === s(sub.id)) return true;
    try { const c = crmSubOf(ctx.data, p); return !!(c && s(c.id) === s(sub.id)); } catch (e) { return false; }
  });
  const es = lang(sub.lang) === 'es';
  if (!mine.length) return { ok: false, noAccount: true, url: bidsBase() + '/', error: es ? 'Su empresa todavía no tiene cuenta en el sitio de licitaciones — entre allí con este mismo correo y contraseña, o pida acceso.' : 'Your company has no bid-site account yet — sign in there with this same e-mail and password, or request access.' };
  const ident = ctx.sess && ctx.sess.ident;
  const pick = mine.find(function(p){ return ident && hmac('e:' + low(p.email)) === ident; }) || mine.find(function(p){ return s(p.crmSubId) === s(sub.id); }) || mine[0];
  { let gh = null; try { gh = await GONE().hit({ profileId: pick.id, authUserId: pick.authUserId, email: low(pick.email), createdAt: s(pick.createdAt) || '0' }); } catch (e) { gh = null; }
    if (gh) throw Fail(403, 'This bid-site account is turned off. Call GrayCo ' + OFFICE_PHONE + '.'); }
  return { ok: true, url: await bidsMagicUrl(pick, es) };
}
async function bidsMagicUrl(pick, es){   /* a one-time Supabase sign-in for THEIR bid-site account (admin generate_link 'magiclink' — nothing is e-mailed) */
  const r = await fetch(sbUrl() + '/auth/v1/admin/generate_link', { method: 'POST', headers: H(), body: JSON.stringify({ type: 'magiclink', email: low(pick.email) }) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  const th = s(j.hashed_token || (j.properties && j.properties.hashed_token));
  if (!r.ok || !/^[A-Za-z0-9_-]{20,200}$/.test(th)) throw Fail(502, es ? 'No se pudo abrir el sitio de licitaciones ahora. Intente otra vez.' : 'The bid site could not be opened just now. Try again, or sign in there with your e-mail and password.');
  return bidsBase() + '/#gch=' + encodeURIComponent(th);
}
/* staff: ⛔ expired-COI holds on active jobs — list (any staff), override / end (admin by role, logged) */
async function subHoldStaff(data, body, who, me){
  const ov = await SH().overrides(), op = s(body.op) || 'list';
  if (op === 'list') {
    const out = [];
    crmSubs(data).forEach(function(sb){ const st = SH().state(sb, arr(data.projects), ov); if (st) out.push({ subId: s(sb.id), sub: s(sb.company || sb.name), exp: st.exp, jobs: st.jobs, held: st.blocked, overridden: st.overridden }); });
    return { ok: true, holds: out, canOverride: isAdmin(who) };
  }
  if (op === 'override' || op === 'end') {
    if (!isAdmin(who)) throw Fail(403, 'Only an admin can override an expired-COI hold.');
    const sb = subById(data, s(body.subId)); if (!sb) throw Fail(404, 'That sub is not in the CRM.');
    const why = clip(body.why, 300); if (op === 'override' && why.length < 3) throw Fail(400, 'Type a short reason (it is logged).');
    const exp = SH().coiExp(sb); if (op === 'override' && !exp) throw Fail(400, 'This sub has no COI date on file.');
    await SH().setOverride(sb, exp, op === 'override', { email: who.email, name: me }, why);
    try { await require('./_lib/apprping.js').audit({ key: 'coihold:' + s(sb.id) + ':' + Date.now(), src: 'subhold', kind: 'COI hold', title: (op === 'override' ? 'Expired-COI hold overridden: ' : 'Expired-COI override ended: ') + s(sb.company || sb.name), decision: op === 'override' ? 'approved' : 'denied', by: me, email: low(who.email), role: 'admin', note: why }); } catch (e) {}
    return { ok: true, op: op };
  }
  throw Fail(400, 'Bad request');
}
exports._core = { msgInsert: function(){ return msgInsert.apply(null, arguments); },   /* patch SUBTXT */
  /* patch PORTALTEXT2: has GrayCo written in this customer thread after `iso`? (the escalation's check before each step) */
  gcSince: async function(pid, iso){ const r = await dbGet('gc_portal_msg', 'select=id&project_id=' + eq(pid) + '&party=eq.c&side=eq.gc&created_at=gt.' + encodeURIComponent(s(iso)) + '&limit=50'); return Array.isArray(r) && r.some(function(x){ return !/^MAU/.test(s(x.id)); }); },
  /* patch CLAIMMSGS: what GrayCo wrote in these customer threads after `iso` (read only; the claim's list asks if the customer was answered) */
  portalOut: async function(pids, iso){ const l = (Array.isArray(pids) ? pids : []).map(s).filter(okId); if (!l.length) return []; return dbGet('gc_portal_msg', 'select=id,project_id,side,created_at&project_id=in.(' + l.map(function(x){ return encodeURIComponent('"' + x + '"'); }).join(',') + ')&party=eq.c&side=eq.gc&created_at=gt.' + encodeURIComponent(s(iso)) + '&order=created_at.desc&limit=2000'); },
  subLinkActive: function(){ return subLinkActive.apply(null, arguments); }, portalBase: portalBase, partnerCtx: function(){ return partnerCtx.apply(null, arguments); }, partnerAction: function(){ return partnerAction.apply(null, arguments); }, pJob: function(){ return pJob.apply(null, arguments); }, pHome: function(){ return pHome.apply(null, arguments); },   /* patch SUBPHOTOS */
  _reset: function(){ kvCache = null; hits.clear(); }, payDateFor: payDateFor, sha: sha, hmac: hmac, linkFor: linkFor, cleanScope: cleanScope, crmSubs: crmSubs, pwHash: pwHash, pwOk: pwOk, starterOf: starterOf };

/* LEGAL2-patch */
exports._a2hs = { mailHtml: mailHtml, MAIL: MAIL };   /* patch A2HS: tests (the home-screen tip in the sub link / approval e-mails) */
exports._portalpol = { CMN: CMN, questionsFor: questionsFor, custMsgNotify: custMsgNotify };   /* patch PORTALPOL: tests */
exports._docver = { subDocPick: subDocPick };
/* patch SUBREPLY: a sub's e-mail reply to subs@in.grayco-cs.com goes on its job when the sub has exactly one (the jobs its portal shows) */
exports._subreply = { sendMail: function(){ return sendMail.apply(null, arguments); }, subJobs: function(data, sub){ const sp = schedSubPids(data, sub); return liveProjects(data).filter(function(p){ return subOnJob(p, sub, null) || schedOnJob(p, sub, sp); }); } };
exports._addr = { reset: function(){ hits.clear(); kvCache = null; }, signin: function(b, ip){ return addrSignin(b, ip || 'test'); } };   /* patch ESTFLOW: tests */
exports._subjobs = { rowLive: rowLive, subOnJob: subOnJob, schedSubPids: schedSubPids, schedOnJob: schedOnJob, rowIsSub: rowIsSub, subAliasIds: subAliasIds, previewAllowed: previewAllowed, cPreviewAllowed: cPreviewAllowed, previewRole: previewRole, custPreviewRole: custPreviewRole, previewOf: function(t, k){ return previewOf(t, k); }, weekendCT: weekendCT, PREVIEW_READ: PREVIEW_READ, CPREVIEW_READ: CPREVIEW_READ };   /* patch SUBJOBS: tests */   /* patch PORTALDOCS: tests */
exports._sched = { schedFor: schedFor, bidJobsFor: bidJobsFor, tomorrowFor: function(){ return tomorrowFor.apply(null, arguments); } };
/* patch SCHEDREVIEW: the sub portal's 📅 Tomorrow notice (their own rows only) */
function tomorrowFor(ctx, data, sub){
  const tm = new Date(Date.parse(todayCentral() + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  return { day: tm, items: schedFor(data, ctx.jobs, sub).filter(function(x){ return x.date === tm; }).map(function(x){ const p = ctx.jobs.find(function(j){ return s(j.id) === s(x.pid); }) || {};
    return { id: x.id, date: x.date, time: x.time, title: x.title, pid: x.pid, job: x.job, address: s(p.address), maps: SW().mapsOf(p.address) }; }) };
}
/* patch SCHEDREVIEW: the decision handlers of _lib/schedreview.js (an Approvals-inbox approve) use the same deps as the CRM's own buttons */
exports._schedReview = { deps: async function(){ const data = await crmData(true); return { data: data, sched: schedDeps(data), sy: syDeps(data), pmOf: function(p){ return pmOf(data, p); } }; }, textOptOf: function(){ return textOptOf.apply(null, arguments); }, tomorrowFor: function(){ return tomorrowFor.apply(null, arguments); } };
exports._subreview = { partnerInvoices: partnerInvoices, payDateFor: payDateFor, bidsHandoff: function(e){ return bidsHandoff(e); }, subClaim: function(b){ return subClaim(b); }, pBidsOpen: function(c){ return pBidsOpen(c); }, subHoldStaff: function(){ return subHoldStaff.apply(null, arguments); }, partnerAction: function(){ return partnerAction.apply(null, arguments); } };   /* patch SUBREVIEW: tests */
/* ═══ patch SUBPAPERS (owner 12/10: a sub added to a job → a sub agreement draft that waits on the PM's ✅ Approvals) ═══
   The CRM's gc:sub-added listener (Sub/Vendor table, ➕ Add to a job, award-on-win) calls s-scope-save with auto 'sub-added'. Staff roles
   only (admin / office / PM / APM — never a name). ONE per job + sub: none is made when any scope already exists for them on that job;
   the id is fixed by job + sub, so a retry (or a second open CRM) never makes a second one. It is saved 'waiting' — never in the portal
   until the PM taps Approve (s-scope-approve), and that tap sends no e-mail and no text for it. */
function autoDraft(x){ return !!(x && x.data && typeof x.data === 'object' && x.data.source === 'sub-added'); }
async function subAddedDraft(data, who, me, pid, sid, sc){
  if (!previewRole(data, who)) throw Fail(403, 'Only an admin, the office or a PM makes a sub agreement draft.');
  const p = liveProjects(data).find(function(x){ return s(x.id) === pid; }); if (!p) throw Fail(404, 'That job is not in the CRM.');
  const id = 'SSCA' + sha(pid + '|' + sid).slice(0, 24);
  const had = await dbGet('gc_sub_scope', 'select=id,status,kind&project_id=' + eq(pid) + '&sub_id=' + eq(sid) + '&kind=eq.scope&limit=5');
  if (had.length) return { ok: true, already: true, id: s(had[0].id), status: s(had[0].status) };
  const now = new Date().toISOString(), clean = cleanScope(sc);
  clean.source = 'sub-added'; if (!clean.title) clean.title = clip('Sub agreement — ' + s(p.name), 160);
  try { await dbPost('gc_sub_scope', { id: id, project_id: pid, sub_id: sid, kind: 'scope', version: 1, status: 'waiting', title: clean.title, data: clean, total: money(sc.total), created_by: me, created_at: now, updated_at: now }); }
  catch (e) { if (e && (e.code === 409 || e.status === 409)) return { ok: true, already: true, id: id }; throw e; }
  return { ok: true, id: id, version: 1, status: 'waiting', draft: true };
}
exports._subpapers = { autoDraft: autoDraft, subAddedDraft: subAddedDraft, dbPost: function(){ return dbPost.apply(null, arguments); }, dbGet: function(){ return dbGet.apply(null, arguments); } };
exports._schedMissed = async function(){ const data = await crmData(true); return SY().missedRun(syDeps(data)); };   /* patch SCHEDSYNC: the 15-minute clock's "no check-in by noon on a confirmed day" */   /* patch VOICESCHED: tests · BIDLIST */
exports._bids = { myBidOut: myBidOut, awardOut: awardOut, bidHasPdf: bidHasPdf, readAfterSave: function(){ return bidReadAfterSave.apply(null, arguments); } };   /* patch BIDSCOPE: tests */
exports._signup = { onApproved: function(item, now){ return SUL().onApproved(item, now, suDeps()); }, onRejected: function(item, me){ return SUL().onRejected(item, me, suDeps()); } };   /* patch PORTALSIGNUP: portal.js (✅ Approvals) */
exports._match = { crmSubOf: crmSubOf, subResolve: subResolve, partnerMatch: partnerMatch, customerMatch: customerMatch };   /* patch SUBSYNC: tests */
/* patch SUBACCT: Admin → 🔐 Sub portal accounts (netlify/functions/sub-accounts.js) uses the same links, matcher and records */
exports._crmGone = crmGone;   /* patch SUBSEC: the bid site asks too */
exports._acct = { crmData: function(f){ return crmData(f); }, crmSubs: crmSubs, subById: subById, crmSubOf: crmSubOf, bidSubId: bidSubId, linkFor: linkFor,
  subLinkActive: function(){ return subLinkActive.apply(null, arguments); }, subLinkCreate: function(){ return subLinkCreate.apply(null, arguments); }, subLinkRevoke: function(){ return subLinkRevoke.apply(null, arguments); }, subOff: subOff };
exports._subplans = { subPmGate: subPmGate, subPlanFor: subPlanFor, pPlanRequest: function(){ return pPlanRequest.apply(null, arguments); }, pJob: function(){ return pJob.apply(null, arguments); }, pHome: function(){ return pHome.apply(null, arguments); } };   /* patch SUBPLANS: tests */
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('portal-access', exports.handler, { preset: 'portal' });
