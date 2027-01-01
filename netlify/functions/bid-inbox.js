/* ============================================================================
   GrayCo — THE BID INBOX.   netlify/functions/bid-inbox.js        (patch LD, re-anchored as LD2)

   "how can i make the lead tab get all my potential leads, plans, bids etc.
    We get emails but also BuildingConnected, PlanHub and other bid boards …
    I want the lead tab to be constantly getting leads in"

   patch EST4 (owner 10/22): bid NOTICES now go to leads@grayco-cs.com (a Google Group whose member
   leads@in.grayco-cs.com is a Resend receiving address on this webhook); an invitation that reaches leads@
   takes the bid path below, a customer the lead path (website-intake.js).
   patch BIDSEND (owner 10/22): OUR bids go out FROM bids@grayco-cs.com (send-email.js mode 'bid') and GCs reply to
   it, so mail for bids@ is one of THREE kinds (bidsKind, _lib/subbids.js): (a) a GC's REPLY to one of our bids → filed
   on that lead's GC row, urgent ones alert the estimator (_lib/bid-replies.js); (b) a SUBCONTRACTOR's bid (a sub
   bid) → matched to the bid-portal job, the estimator is told (subBidFromEmail); (c) an INVITATION to bid → the bid
   path, so nothing is lost; anything else → "Unsorted bids@ mail" (the estimator says what it is). A GC's reply
   that reaches the e-mail history (mail@in, X9) is filed on its lead as well (the same e-mail once).
   patch SUPQUOTE (owner 12/18): a 4th kind, looked at FIRST — a VENDOR's quote / order / invoice for materials (QUOTE #, Job / P.O.,
   unit cost / units, ship to job site, letterhead, terms) → read and matched to the CRM job (_lib/supquote.js, _lib/supquote-box.js;
   one certain job → filed with the reason · a close call → the top 3 · none → the supplier list with suggestions · not sure → also
   Unsorted bids@ mail with the suggested kind). A job still being bid on the bid site keeps the material-quote path. ?supquotes.

   For every e-mail this function:
     1. checks Resend's signature (Svix, RESEND_INBOUND_SECRET), or ?token=BID_INBOX_TOKEN;
     2. ignores mail that is not for bids@ (it shares the webhook with bills@ and
        claims@), mail the CRM sent itself, auto-replies and bounces;
     3. answers Resend at once and does the slow part in bid-inbox-background;
     4. keeps the attachments (plans, specs, addenda) in the private crm-files
        bucket (SHA-256 names, one copy per file), and the e-mail itself as a
        text file, so nothing depends on the mailbox later;
     5. asks Claude (server side, ANTHROPIC_API_KEY) what the e-mail is: the
        board, project, owner/GC, address, bid due, pre-bid, trades, type
        (commercial / insurance / residential / government), plan links, contact;
     6. merges it into gc_kv "gc_lead_inbox": the same project from several
        boards, a reminder or an addendum lands on ONE lead ("also on PlanHub",
        "Addendum #2 received"); a lead someone marked Not interested stays
        dismissed and is never brought back.
   The CRM (tail_LD2.js) collects the list when someone opens it and turns new
   items into leads on the Leads tab (through the CRM's own synced setters).

   LD2 (owner 10/20: "every time a new job is added it goes to our bid portal and our leads in the
   CRM, so we never miss anything … alert admins about new bid opportunities"):
     7. every NEW opportunity also becomes a DRAFT bid job in the bid portal (_lib/bid-portal.js:
        sp_rows / subportal-files, never shown to subs; queued while the portal is not set up), and
        an addendum updates that draft. Only an admin's "Publish to bid portal" makes it public.
     8. the admins are told (_lib/bid-alerts.js, patch LA): ONE e-mail (+ phone push when patch TD's
        push piece is there) the moment an e-mail brings new leads — several bids in one e-mail are one
        message listing them all — with "Bid due Tue Oct 28 2:00 PM" or "Bid due date: NOT FOUND — add it"
        in the subject; then one "⏰ Bid due in 1 hour" (bid-alerts.js, every 10 minutes). No hourly digest.
     9. the bid due date is read from the e-mail text too (_lib/bid-due.js: "Bids due", "Due Date",
        "Bid Date", "Proposals due", "Submission Deadline", BuildingConnected / PlanHub, times and time
        zones, stored as Central time) when the AI left it out or gave the day without the time.
   RoofScout is NOT read here any more: RoofScout leads reach the CRM as LEAD_RS_<id> (patch RSL);
   the inbox page only shows them.

   It never answers the sender. The only e-mail it sends is the admins' alert.

   leads@ (patch STL): leads@grayco-cs.com is a Google Group too; its member leads@in.grayco-cs.com is on the same
   Resend receiving domain and webhook. Mail for leads@ (and not for bids@) — the website's Squarespace form
   notifications, people writing to the company — is handed to website-intake.js fromEmail: an unassigned GrayCo
   lead (source "Website / leads@ e-mail"), the admins' 🌐 new-lead alert, then the speed-to-lead reminders
   (_lib/bid-alerts.js). Mail for bids@ is handled exactly as before.

   orders@ (patch AUTO7): supplier order confirmations. Google Workspace routing ALSO delivers supplier mail sent to
   office@ to orders@in.grayco-cs.com (docs/ORDERS-SETUP.md). Mail for orders@ — or mail to this receiving domain that
   is for none of bids@ / leads@ and is plainly a supplier's order confirmation — goes to _lib/fa-orders.js: a gc_orders
   record matched to the job (PO, address, name), the Site Book delivery, the job schedule, the portal's "Materials
   arriving". Mail for bids@ and leads@ is handled exactly as before.

   permitmail@ (patch PERMITMAIL): the permit office's notices (inspection results, permit issued, plan review comments,
   permit expiring) — an org-wide Google content-compliance rule ALSO delivers them to permitmail@in.grayco-cs.com. Wherever one lands here it goes to _lib/permitmail.js: onto its job's 🏛 Permits (by permit #,
   else the address), a failed inspection → the job PM's To-Do; no job → the office's "Permit notices to put on a job".

   DOORS
     POST /.netlify/functions/bid-inbox            Resend webhook (signed)
     GET  ?ping=1                                  alive check, says nothing secret
     GET  ?list=1                                  the inbox for the CRM (staff sign-in), with the bid
                                                   portal's state and the alert queue
     POST ?act=1   {id, op, …}                     the CRM records what a person did
                                                   (imported / assigned / job / dismissed / merged / restore /
                                                    publish — the admin's "Publish to bid portal" /
                                                    due {bidDue} — the bid due date typed on the lead, LA)
     POST ?settings=1 {keywords, exclude, sources} the public-bid watcher's settings (admins)
     POST ?watch=1                                 run the public-bid watcher now (admins)

   ENV (Netlify → Site configuration → Environment variables)
     BID_INBOUND_SECRET      the bids@ webhook's signing secret (whsec_…); or RESEND_INBOUND_SECRET when
                             one secret is shared with the bill / claim inbox webhooks
     RESEND_API_KEY          to fetch the e-mail body and attachments from Resend
     ANTHROPIC_API_KEY       Claude reads the e-mail
     SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_KEY)
     optional: BID_INBOX_TO (default bids@in.grayco-cs.com,bids@grayco-cs.com),
               LEAD_INBOX_TO (default leads@in.grayco-cs.com,leads@grayco-cs.com),
               ORDER_INBOX_TO (default orders@in.grayco-cs.com,orders@grayco-cs.com — patch AUTO7, supplier orders),
               BID_INBOX_TOKEN, BID_AI_MODEL (default claude-opus-5-5),
               BID_AI_TIMEOUT_MS, BID_INBOX_INLINE=1, LEAD_ADMINS (extra e-mails
               allowed to dismiss/merge; admins on the staff list always can),
               BID_PORTAL_DRAFTS=0 (no bid-portal drafts), OWNER_EMAILS / BID_ALERT_TO /
               BID_ALERTS_OFF=1 / BID_ALERT_FROM / CRM_URL (the admins' alerts)
   ========================================================================== */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */

const crypto = require('crypto');
const BD = require('./_lib/bid-due.js');
const BF = require('./_lib/bid-filter.js');   /* patch BIDFILTER: the always-on construction gate */
const EW = require('./_lib/envwords.js');   /* patch LEADBOTH: the ☢️ asbestos / lead / mold words (kept + tagged) */
const BR = require('./_lib/bid-role.js');   /* patch PRIMESUB: 🏛 prime (to the owner) or 🔧 sub (to a GC) */
const BM = require('./_lib/bid-merge.js');
const DSY = require('./_lib/bid-duesync.js');   /* patch DUEFIX: when an addendum may move a bid due date */   /* patch BIDMERGE: one lead per project, every GC and trade on it */
const BG = require('./_lib/bid-gcs.js');   /* patch BIDGCS: who is a GC (not a plan room / architect / owner), which link is whose, junk links out */

const KV = 'gc_lead_inbox', KV_SET = 'gc_lead_inbox_settings', KV_NOTE = 'gc_lead_inbox_notices';
const KEEP_ACTIVE = 600, KEEP_DISMISSED = 3000;
const MAX_BYTES = 25 * 1024 * 1024, MAX_FILES = 15, AI_MAX_BYTES = 20 * 1024 * 1024;
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const OK_TYPES = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/heic': 'heic', 'image/tiff': 'tif',
  'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'text/csv': 'csv', 'application/rtf': 'rtf', 'text/plain': 'txt'
};
const EXT_TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip', csv: 'text/csv', rtf: 'application/rtf',
  dwg: 'application/octet-stream', dxf: 'application/octet-stream' };
const AI_TYPES = { 'application/pdf': 'document', 'image/jpeg': 'image', 'image/png': 'image', 'image/gif': 'image', 'image/webp': 'image' };
const SOURCES = ['BuildingConnected', 'PlanHub', 'A&B Planroom', 'RKA Planroom', 'GC direct', 'Government', 'Other'];
const TYPES = ['commercial', 'insurance', 'residential', 'government'];

/* ── env, read at call time (tests change it) ───────────────────────────────── */
function env(k){ return String(process.env[k] == null ? '' : process.env[k]).trim(); }
function sbUrl(){ return (env('SUPABASE_URL') || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function sbKey(){ return env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'); }
function dbReady(){ return !!(sbUrl() && sbKey()); }

/* ── small helpers ─────────────────────────────────────────────────────────── */
function s(v){ return (v == null ? '' : String(v)).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
function sha256(buf){ return crypto.createHash('sha256').update(buf).digest('hex'); }
function same(a, b){ a = Buffer.from(s(a)); b = Buffer.from(s(b)); if (!a.length || a.length !== b.length) return false; try { return crypto.timingSafeEqual(a, b); } catch (e) { return false; } }
function hdrs(event){ const h = {}; Object.keys((event && event.headers) || {}).forEach(k => { h[low(k)] = event.headers[k]; }); return h; }
function rawBody(event){ return event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || ''); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || GC_DEFAULT_ORIGINS).split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = s(hdrs(event).origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function addr(v){
  let t = v; if (Array.isArray(t)) t = t[0]; if (t && typeof t === 'object') t = t.email || t.address || t.value || '';
  t = s(t); const m = t.match(/<([^>]+)>/); const email = low(m ? m[1] : t).replace(/^mailto:/, '');
  const name = s(m ? t.slice(0, t.indexOf('<')) : '').replace(/^"|"$/g, '');
  return { name, email, domain: email.indexOf('@') > 0 ? email.split('@').pop() : '' };
}
function list(v){ return (Array.isArray(v) ? v : (v ? String(v).split(',') : [])).map(addr).filter(x => x.email); }
function decodeEntities(t){ return String(t || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#039;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)); }
function htmlToText(h){ return s(decodeEntities(String(h || '').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n')); }
function headerMap(h){ const o = {}; if (Array.isArray(h)) h.forEach(x => { if (x && x.name) o[low(x.name)] = s(x.value); }); else if (h && typeof h === 'object') Object.keys(h).forEach(k => { o[low(k)] = Array.isArray(h[k]) ? h[k].map(s).join(', ') : s(h[k]); }); return o; }

/* ── dates: "Bid due Oct 30, 2026 2:00 PM CDT" → "2026-10-30" + "14:00" ─────── */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function pad(n){ return ('0' + n).slice(-2); }
function isoDay(v){
  const t = s(v); if (!t) return '';
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = t.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; if (+m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return y + '-' + pad(m[1]) + '-' + pad(m[2]); }
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i); if (m) return m[3] + '-' + pad(MONTHS[low(m[1]).slice(0, 4)] || MONTHS[low(m[1]).slice(0, 3)]) + '-' + pad(m[2]);
  m = t.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})\b/i); if (m) return m[3] + '-' + pad(MONTHS[low(m[2]).slice(0, 3)]) + '-' + pad(m[1]);
  return '';
}
function hhmm(v){
  const t = s(v); if (!t) return '';
  let m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b/i);
  if (m) { let h = +m[1] % 12; if (/p/i.test(m[3])) h += 12; return pad(h) + ':' + (m[2] || '00'); }
  if (/\bnoon\b/i.test(t)) return '12:00';
  m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/); if (m) return pad(m[1]) + ':' + m[2];
  return '';
}
function dueOf(day, time){ const d = isoDay(day); if (!d) return ''; const t = hhmm(time) || hhmm(day); return t ? d + 'T' + t : d; }

/* ── 1. is this really Resend? (Svix signature, or a secret path token) ────── */
function svixOk(raw, h, secret){
  secret = s(secret); if (!secret) return false;
  const id = s(h['svix-id'] || h['webhook-id']), ts = s(h['svix-timestamp'] || h['webhook-timestamp']), sigs = s(h['svix-signature'] || h['webhook-signature']);
  if (!id || !ts || !sigs) return false;
  const t = parseInt(ts, 10); if (!isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  let key; try { key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64'); } catch (e) { return false; }
  if (!key.length) return false;
  const want = crypto.createHmac('sha256', key).update(id + '.' + ts + '.' + raw, 'utf8').digest('base64');
  return sigs.split(/\s+/).some(p => { const i = p.indexOf(','); return i > 0 && p.slice(0, i) === 'v1' && same(p.slice(i + 1), want); });
}
function verified(event, raw){
  /* each Resend webhook has its own signing secret: BID_INBOUND_SECRET for the bids@ webhook, else the shared one */
  const h = hdrs(event), qs = event.queryStringParameters || {}, tok = env('BID_INBOX_TOKEN');
  const secrets = [env('BID_INBOUND_SECRET'), env('RESEND_INBOUND_SECRET')].filter(Boolean);
  if (!secrets.length && !tok) return { ok: false, code: 503, why: 'The bid inbox is not set up yet (BID_INBOUND_SECRET or RESEND_INBOUND_SECRET on Netlify).' };
  if (secrets.some(sec => svixOk(raw, h, sec))) return { ok: true, how: 'svix' };
  if (tok && same(qs.token, tok)) return { ok: true, how: 'token' };
  return { ok: false, code: 401, why: 'Not signed by Resend.' };
}

/* ── hand-off to the background function, signed with the same secret ────── */
function handoffKey(){ return env('BID_INBOUND_SECRET') || env('RESEND_INBOUND_SECRET') || env('BID_INBOX_TOKEN'); }
function handoffSig(ts, body){ return crypto.createHmac('sha256', 'bid-handoff:' + handoffKey()).update(ts + '.' + body, 'utf8').digest('hex'); }
function handoffOk(event, raw){
  const h = hdrs(event), ts = s(h['x-bid-ts']);
  if (!handoffKey() || !ts || Math.abs(Date.now() - parseInt(ts, 10)) > 120000) return false;
  return same(h['x-bid-handoff'], handoffSig(ts, raw));
}
async function handOff(raw){
  const base = (env('URL') || env('DEPLOY_PRIME_URL')).replace(/\/$/, '');
  if (!base || env('BID_INBOX_INLINE') === '1' || raw.length > 400000 || !handoffKey()) return false;
  const ts = String(Date.now());
  try {
    const r = await fetch(base + '/.netlify/functions/bid-inbox-background', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bid-ts': ts, 'x-bid-handoff': handoffSig(ts, raw) }, body: raw });
    return r.status === 202 || r.ok;
  } catch (e) { return false; }
}

/* ── the database and the file store (service key, server side only) ───────── */
function svcH(extra){ return Object.assign({ apikey: sbKey(), Authorization: 'Bearer ' + sbKey() }, extra || {}); }
function sb(path, opts){
  opts = opts || {};
  return fetch(sbUrl() + '/rest/v1/' + path, { method: opts.method || 'GET',
    headers: svcH(Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {})), body: opts.body });
}
function parseVal(v){ if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
/* the inbox's own table (docs/lead-inbox.sql: service key only, never synced to a browser);
   gc_kv until that SQL has run, so a deploy before the SQL still works */
let KVT = null, KVT_AT = 0;
async function kvTable(){
  if (KVT && Date.now() - KVT_AT < 300000) return KVT;
  const r = await sb('gc_lead_inbox_kv?select=key&limit=1');
  if (r.ok) KVT = 'gc_lead_inbox_kv';
  else {
    const t = await r.text().catch(() => '');
    if (r.status === 404 || /PGRST20[0-9]|does not exist|schema cache/i.test(t)) KVT = 'gc_kv';
    else throw new Error('database unavailable (' + r.status + ')');   /* never guess the store on a hiccup */
  }
  KVT_AT = Date.now(); return KVT;
}
async function kvRead(key){
  const T = await kvTable();
  const r = await sb(T + '?select=value,updated_at&key=eq.' + encodeURIComponent(key));
  if (!r.ok) throw new Error('database read failed (' + r.status + ')');
  const rows = await r.json();
  if (!Array.isArray(rows) || !rows.length) return { exists: false, v: null, at: '' };
  return { exists: true, v: parseVal(rows[0].value), at: s(rows[0].updated_at) };
}
async function kvGet(key){ try { return (await kvRead(key)).v; } catch (e) { return null; } }
/* patch MONEY: gc_kv itself (the CRM's table — where money-mail keeps gc_mail_money / gc_mail_money_done), compare-and-set on updated_at */
async function kvReadGcKv(key){
  try { const r = await sb('gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key)); if (!r.ok) return { ok: false }; const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    let v = row ? row.value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return { ok: true, v: v, at: row ? s(row.updated_at) : '' }; } catch (e) { return { ok: false }; }
}
async function kvCasGcKv(key, value, at){
  const now = nowIso();
  if (at) { const r = await sb('gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: value, updated_at: now }) }); if (!r.ok) return false; const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1; }
  const r = await sb('gc_kv', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: key, value: value, updated_at: now }) });
  return r.ok;
}
/* read → change → write only if nobody wrote in between (compare-and-set on updated_at); retried */
/* patch LEADSEE (server) */
/* a tiny public marker in gc_kv ("gc_lead_inbox_sig": the newest open item's time and two counts — nothing about anyone).
   A signed-in CRM looks at that one small row every 30 s and collects the inbox the moment it changed. */
const KV_SIG = 'gc_lead_inbox_sig'; let SIG_LAST = '';
function leadSigOf(list){
  const act = arr(list).filter(x => x && !x.stub && x.status !== 'dismissed' && x.status !== 'merged');
  let at = ''; act.forEach(x => { const t = s(x.updatedAt || x.receivedAt); if (t > at) at = t; });
  return { at, n: act.filter(x => x.status === 'new').length, a: act.length, v: 1 };
}
async function leadSig(key, list){
  if (key !== KV || env('LEAD_SIG_OFF') === '1') return;
  try {
    const v = leadSigOf(list), k = JSON.stringify(v); if (k === SIG_LAST) return;
    const r = await sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KV_SIG, value: v, updated_at: nowIso() }) });
    if (r.ok) SIG_LAST = k;
  } catch (e) {}
}
/* the small list for the CRM's import (?leads=1): open items only, the fields the import reads */
const LITE_DAYS = 60, LITE_MAX = 400;
function liteItem(x){
  const o = {};
  ['id', 'status', 'rev', 'title', 'source', 'sourceKind', 'type', 'origin', 'websiteLead', 'websiteForm', 'address', 'city', 'state', 'zip', 'bidDue', 'bidDueWas', 'preBid', 'preBidLocation', 'preBidMandatory',
   'bidNumber', 'gc', 'owner', 'scope', 'estValue', 'contact', 'pm', 'pmEmail', 'estimator', 'estimatorEmail', 'pid', 'leadId', 'hold', 'flag', 'addendumCount', 'needsReview', 'rawRef', 'portal',
   'bidRole', 'bidRoleWhy', 'dueToCompany', 'dueToContact', 'dueToEmail', 'dueToPhone', 'submitMethod', 'submitWhere', 'dueSnippet', 'receivedAt', 'updatedAt', 'importedAt', 'assignedBy', 'assignedAt',
   'autoAssignedAt', 'assignManual', 'leadExtra', 'alsoOn', 'questionsDue', 'planRoom', 'planPick', 'bidFull', 'geoLat', 'geoLng', 'notFit', 'bidDueAt', 'bidDueBy', 'bidDueManual', 'bidDueAddendum', 'preBidSource', 'preBidFoundAt', 'preBidAuto', 'preBidSays', 'preBidMandFix', 'bidDueCheck', 'bidDueConfirmed'].forEach(k =>   /* + patch BIDDATE */   /* + patch DUEFIX: who set the date, when */ { if (x[k] !== undefined && x[k] !== null && x[k] !== '') o[k] = x[k]; });
  o.trades = arr(x.trades).slice(0, 40); o.notes = arr(x.notes).slice(-8);   /* patch BIDMERGE: 40 trades (was 12) */
  if (arr(x.gcs).length) o.gcs = arr(x.gcs).slice(0, 40);   /* patch BIDMERGE: every GC on the project */
  if (arr(x.history).length) o.history = arr(x.history).slice(-20);   /* patch BIDMERGE: the quiet "+1 GC" lines */
  o.plansLinks = arr(x.plansLinks).slice(0, 25).map(l => ({ url: l.url, label: l.label, board: l.board }));
  o.files = arr(x.files).filter(f => f && f.ref).slice(0, 40).map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, hash: f.hash, kind: f.kind, addendum: f.addendum }));
  o.emails = arr(x.emails).slice(-10).map(e => ({ subject: e.subject, from: e.from, fromName: e.fromName, date: e.date, rawRef: e.rawRef, redRef: e.redRef }));   /* + patch BIDFULL: the copy without plan-site links */
  o.sources = arr(x.sources).slice(0, 12).map(z => ({ name: z && z.name }));
  return o;
}
function liteList(items){
  const since = new Date(Date.now() - LITE_DAYS * 864e5).toISOString();
  const open = arr(items).filter(x => x && x.id && !x.stub && (x.status === 'new' || x.status === 'imported'));
  const keep = open.filter(x => x.status === 'new' || s(x.updatedAt || x.receivedAt) >= since)
    .sort((a, b) => s(b.receivedAt) < s(a.receivedAt) ? -1 : s(b.receivedAt) > s(a.receivedAt) ? 1 : 0).slice(0, LITE_MAX);
  return { items: keep.map(liteItem), open: open.length };
}
/* patch SPAM2 (owner 12/8: "We shouldn't see these leads ever"): the items the Sales & spam filter took off the Lead Inbox (a pitch, a
   bot, a job seeker — never a sub / supplier: 🤝 Subs & suppliers has its own sweep), newest first: the CRM page moves its own copy of
   such a lead to 🧹 Sales & spam too (archived, never deleted). Only ids, when and why. */
function liteScreened(items){
  return arr(items).filter(x => x && x.id && !x.stub && x.status === 'dismissed' && x.dismissedBy === 'Sales & spam filter' && !/^subs?$/i.test(s((x.leadExtra || {}).sgKind)) && !/^sub \/ supplier/i.test(s(x.dismissReason)))
    .sort((a, b) => s(b.updatedAt) < s(a.updatedAt) ? -1 : s(b.updatedAt) > s(a.updatedAt) ? 1 : 0).slice(0, 400)
    .map(x => ({ id: s(x.id), at: s(x.updatedAt), why: s(x.dismissReason).slice(0, 200) }));
}
/* One save of one row: only if nobody wrote it since it was read, else read again and change again. It keeps trying for 8 seconds (in the
   background half 30), not a fixed number of times: twenty e-mails at one moment all get their turn. tries: at most so many (a caller
   that must be quick). Every save has its own stamp, to the microsecond (two saves in one millisecond are never taken for one). */
let CAS_MS = 8000;
async function kvCas(key, change, tries){
  const T = await kvTable(), NS = require('./_lib/kvlist.js').newStamp, end = process.hrtime.bigint() + BigInt(CAS_MS) * 1000000n, mine = [];
  let bad = '';
  for (let i = 0; ; i++) {
    if (i) { if (tries ? i >= tries : (i >= 400 || process.hrtime.bigint() > end)) break; await new Promise(res => setTimeout(res, 20 + Math.random() * Math.min(900, 80 * Math.pow(1.5, Math.min(i, 6))))); }
    let r, at = '', next, own = false;
    try {
      const cur = await kvRead(key);
      if (cur.exists && mine.indexOf(require('./_lib/kvlist.js').micros(cur.at)) >= 0) { await leadSig(key, cur.v); return { ok: true, value: cur.v }; }   /* our save was in, only its answer got lost */
      own = true; next = change(cur.v == null ? null : JSON.parse(JSON.stringify(cur.v))); own = false;
      if (next === undefined) return { ok: true, unchanged: true, value: cur.v };
      at = NS(cur.at);
      if (cur.exists) r = await sb(T + '?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH',
        headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: next, updated_at: at }) });
      else r = await sb(T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value: next, updated_at: at }) });
      if (r.ok) { const rows = cur.exists ? await r.json().catch(() => []) : [1]; if (Array.isArray(rows) && rows.length) { await leadSig(key, next); return { ok: true, value: next }; } }   /* patch LEADSEE: the marker */
    } catch (e) { if (own) throw e; bad = s(e && e.message) || 'network'; if (at) mine.push(require('./_lib/kvlist.js').micros(at)); if (i >= 4) throw e; continue; }
    if (r.status >= 500) { bad = 'database write failed (' + r.status + ')'; mine.push(require('./_lib/kvlist.js').micros(at)); if (i >= 4) throw new Error(bad); }
  }
  throw new Error(bad || 'the lead inbox was busy — try again');
}
async function kvPut(key, value){
  const r = await sb((await kvTable()) + '?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value, updated_at: nowIso() }) });
  return r.ok;
}
/* same name the CRM gives a stored file: sb:crm-files/<sha256>.<ext> */
async function storeFile(buf, type, name){
  const extName = low(s(name).split('.').pop());
  const ext = OK_TYPES[type] || (EXT_TYPES[extName] ? extName : 'bin'), hash = sha256(buf), path = hash + '.' + ext, ref = 'sb:crm-files/' + path;
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST',
      headers: svcH({ 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': '3600' }), body: buf });
    if (r.ok || r.status === 409) return { ref, hash, stored: true };
    const t = await r.text().catch(() => '');
    if (r.status === 400 && /exist|duplicate/i.test(t)) return { ref, hash, stored: true };
    return { ref: '', hash, stored: false, why: 'storage ' + r.status };
  } catch (e) { return { ref: '', hash, stored: false, why: 'storage unreachable' }; }
}

/* ── 2. the e-mail itself, from Resend (the webhook carries metadata only) ─── */
/* null = it says no (not there, no key). Busy (429) or down: asked again a few times, then thrown — an e-mail is never kept with an empty
   text or without its files because the mail service was busy for a moment (the whole e-mail is tried again later). */
const LOADING = 'the mail service did not give the whole e-mail yet';
async function askAgain(get){
  let last = null;
  for (let i = 0; i < 4; i++) {
    if (i) { const ra = last && last.headers && last.headers.get ? parseFloat(last.headers.get('retry-after')) : NaN; await new Promise(z => setTimeout(z, Math.min(5000, (ra > 0 ? ra * 1000 : 300 * Math.pow(2, i)) + Math.random() * 300))); }
    try { last = await get(); if (last && (last.ok || (last.status >= 400 && last.status < 500 && last.status !== 408 && last.status !== 429))) return last; } catch (e) { last = null; }
  }
  return null;
}
async function resendGet(path){
  const key = env('RESEND_API_KEY'); if (!key) return null;
  const r = await askAgain(() => fetch('https://api.resend.com' + path, { headers: { Authorization: 'Bearer ' + key } }));
  if (!r) throw new Error(LOADING);
  try { return r.ok ? await r.json() : null; } catch (e) { throw new Error(LOADING); }
}
function typeOf(a){
  let t = low(a.content_type || a.contentType || a.type || a.mime_type || a.mimeType).split(';')[0];
  const ext = low(s(a.filename || a.name).split('.').pop());
  if ((!t || /octet-stream/.test(t)) && EXT_TYPES[ext]) t = EXT_TYPES[ext];
  if (t === 'image/jpg') t = 'image/jpeg';
  if (/octet-stream/.test(t) && /^(dwg|dxf)$/.test(ext)) t = 'application/octet-stream';
  return t;
}
function keepType(type, name){ return !!OK_TYPES[type] || (type === 'application/octet-stream' && /\.(dwg|dxf)$/i.test(name)); }
/* patch VIAGROUP (owner 12/23: "we got the email from bids to Glenn's email for Mt Juliet but I don't see it on my CRM"): when a sender's own
   domain forbids forwarding (BuildingConnected, Yahoo, AOL …) Google hands a group's mail on as "'Name' via Bids" <bids@grayco-cs.com>. The CRM
   took that for its own mail: leads@ dropped it with no trace, bids@ put it with the unknown senders. The real sender is in X-Original-From /
   X-Original-Sender, else Reply-To. Only for our two group addresses with "via" in the name, and only to an address outside GrayCo. */
function groupSender(raw, H, replyTo){
  const f = addr(raw), name = s(f && f.name) || s(raw).split('<')[0];
  if (!f || inboxAddrs().concat(leadAddrs()).indexOf(low(f.email)) < 0 || !/\bvia\s+\S/i.test(name)) return null;
  const rt = Array.isArray(replyTo) ? replyTo[0] : replyTo;
  for (const x of [H['x-original-from'], H['x-original-sender'], rt, H['reply-to']]) {
    const o = x ? addr(typeof x === 'object' ? (x.email || x.address) : s(x)) : null, e = low(o && o.email);
    if (!e || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) || /@(in\.)?grayco-cs\.com$/.test(e) || /^(noreply|no-reply)@groups\.google\.com$/.test(e)) continue;
    return Object.assign({}, o, { name: s(o.name) || s(name).replace(/\s+via\s+\S.*$/i, '').replace(/^['"\s]+|['"\s]+$/g, '') });
  }
  return null;
}
async function readMail(data, asIs){   /* asIs: after a day of tries, take what there is (a file that cannot be loaded is named on the record) */
  const d = data || {};
  const get = async path => { try { return await resendGet(path); } catch (e) { if (asIs) return null; throw e; } };
  const id = s(d.email_id || d.emailId || d.id);
  let full = id ? await get('/emails/receiving/' + encodeURIComponent(id)) : null;
  if (full && full.data && !full.subject && !full.text) full = full.data;
  const m = Object.assign({}, d, full || {});
  let atts = arr(d.attachments).slice();
  if (id) {   /* always ask: the webhook does not always list the attachments */
    const al = await get('/emails/receiving/' + encodeURIComponent(id) + '/attachments').catch(e => { if (!atts.length) throw e; return null; });
    const a2 = al && (Array.isArray(al.data) ? al.data : (Array.isArray(al) ? al : null));
    if (a2 && a2.length) { const by = {}; atts.forEach(a => { if (a && a.id) by[a.id] = a; }); atts = a2.map(a => Object.assign({}, by[a.id] || {}, a)); }
    else {   /* patch MAILFIX: the list call failed — ask for each attachment the webhook named (its signed download_url) */
      const one = [];
      for (const a of atts.slice(0, MAX_FILES)) {
        if (!a || !a.id || a.content || a.download_url) { one.push(a); continue; }
        const g = await get('/emails/receiving/' + encodeURIComponent(id) + '/attachments/' + encodeURIComponent(a.id));
        one.push(Object.assign({}, a, (g && (g.data && !g.download_url ? g.data : g)) || {}));
      }
      atts = one.concat(atts.slice(MAX_FILES));
    }
  } else if (full && arr(full.attachments).length) atts = full.attachments;
  const files = [], skipped = [];
  for (const a of atts) {
    if (!a || typeof a !== 'object') continue;
    const name = s(a.filename || a.name) || 'attachment', type = typeOf(a);
    if (!keepType(type, name)) { skipped.push({ name, why: 'file type not kept' }); continue; }
    if (a.size != null && +a.size > MAX_BYTES) { skipped.push({ name, why: 'over 25 MB — use the plan link instead' }); continue; }
    if (files.length >= MAX_FILES) { skipped.push({ name, why: 'more than ' + MAX_FILES + ' files in one e-mail' }); continue; }
    let buf = null;
    if (a.content) { try { buf = Buffer.from(String(a.content), 'base64'); } catch (e) {} }
    else if (a.download_url || a.downloadUrl || a.url) { let busy = false; try { const r = await askAgain(() => fetch(a.download_url || a.downloadUrl || a.url)); if (!r) busy = true; else if (r.ok) buf = Buffer.from(await r.arrayBuffer()); } catch (e) { busy = true; } if (busy && !asIs) throw new Error(LOADING); }
    if (!buf || !buf.length) { skipped.push({ name, why: 'could not be downloaded' }); continue; }
    if (buf.length > MAX_BYTES) { skipped.push({ name, why: 'over 25 MB — use the plan link instead' }); continue; }
    if (type === 'application/pdf' && buf.slice(0, 5).toString('latin1') !== '%PDF-') { skipped.push({ name, why: 'not a real PDF' }); continue; }
    files.push(Object.assign({ name, type, size: buf.length, buf }, /inline/i.test(s(a.content_disposition || a.disposition)) ? { inline: true } : {}));
  }
  const own = require('./_lib/mailopen.js').plain, html = own(s(m.html));   /* patch MAILOPEN: a quoted staff e-mail is kept with the normal CRM address */
  const H0 = headerMap(m.headers || d.headers), via = groupSender(s(m.from || d.from), H0, m.reply_to || m.replyTo || d.reply_to);   /* patch VIAGROUP */
  return { id, from: via || addr(m.from || d.from), viaGroup: via ? addr(m.from || d.from).email : '', to: list(m.to || d.to), cc: list(m.cc || d.cc), subject: s(m.subject || d.subject),
    text: (own(s(m.text)) || htmlToText(html)).slice(0, 40000), html: html.slice(0, 400000), date: s(m.created_at || d.created_at),
    files, skipped, headers: headerMap(m.headers || d.headers), messageId: s(m.message_id || (headerMap(m.headers || d.headers)['message-id'])) };
}

/* ── 3. routing: only bids@ mail; never our own; never auto-replies ─────────── */
function inboxAddrs(){ return (env('BID_INBOX_TO') || 'bids@in.grayco-cs.com,bids@grayco-cs.com').split(',').map(low).filter(Boolean); }
function recipients(mail, data){
  const H = mail.headers || {};
  return list((data || {}).to).concat(list((data || {}).cc), mail.to, mail.cc).map(x => x.email)
    .concat([H['x-forwarded-to'], H['delivered-to'], H['x-original-to'], H['x-google-original-to'], H['envelope-to']].join(',').split(',').map(x => addr(x).email)).filter(Boolean);
}
function leadAddrs(){ return (env('LEAD_INBOX_TO') || 'leads@in.grayco-cs.com,leads@grayco-cs.com').split(',').map(low).filter(Boolean); }
function forLeads(mail, data){ return forBids(mail, data, leadAddrs()); }
/* patch AUTO7: orders@ — supplier order confirmations (Google routing copies them from office@) */
/* patch ESTIN: estimates@ — kept in gc_kv gc_estin_inbox (the files in crm-files); an admin / office computer makes the estimates */
function estimateAddrs(){ return (env('ESTIMATE_INBOX_TO') || 'estimates@in.grayco-cs.com,estimates@grayco-cs.com').split(',').map(low).filter(Boolean); }
function forEstimates(mail, data){ return forBids(mail, data, estimateAddrs()); }
async function estimateMail(mail){
  const id = 'eml_' + itemId('estimate|' + (mail.messageId || mail.id || (mail.from.email + mail.subject + mail.date)));
  const have = arr(await kvGet('gc_estin_inbox'));
  if (have.some(x => x && x.id === id)) return { ok: true, already: true, id };
  const files = [];
  for (const f of (mail.files || [])) { if (!/\.(pdf|docx|xlsx|csv|txt)$/i.test(s(f.name))) continue; const st = await storeFile(f.buf, f.type, f.name); files.push({ name: f.name, type: f.type, size: f.size, ref: st.ref }); }
  const rec = { id, at: nowIso(), from: mail.from.email, fromName: s(mail.from.name), subject: s(mail.subject).slice(0, 240), text: s(mail.text).slice(0, 6000), files };
  await kvCas('gc_estin_inbox', v => arr(v).filter(x => x && x.id !== id).concat([rec]).slice(-300));
  return { ok: true, id, files: files.length };
}
function orderAddrs(){ return (env('ORDER_INBOX_TO') || 'orders@in.grayco-cs.com,orders@grayco-cs.com').split(',').map(low).filter(Boolean); }
function forOrders(mail, data){ return forBids(mail, data, orderAddrs()); }
function forBids(mail, data, addrs){
  const want = addrs || inboxAddrs(), H = mail.headers || {};
  if (recipients(mail, data).some(x => want.indexOf(x) >= 0)) return true;
  /* a Google Group keeps its own address in List-Id: <bids.grayco-cs.com> */
  const lid = low(H['list-id']);
  return want.some(w => { const p = w.split('@'); return p.length === 2 && lid.indexOf(p[0] + '.' + p[1]) >= 0; });
}
/* the webhook names the bill / claim inbox and not ours: theirs (checked again on the full e-mail) */
function otherInbox(data){
  const d = data || {}, want = inboxAddrs();
  const others = (env('BID_OTHER_INBOXES') || 'bills@in.grayco-cs.com,claims@in.grayco-cs.com,billing@grayco-cs.com,claims@grayco-cs.com').split(',').map(low).filter(Boolean);
  const to = list(d.to).concat(list(d.cc)).map(x => x.email);
  return to.length > 0 && !to.some(x => want.indexOf(x) >= 0) && to.some(x => others.indexOf(x) >= 0);
}
function ownOrAuto(mail){
  const H = mail.headers || {};
  const mine = (env('BID_IGNORE_FROM') || 'bids@grayco-cs.com,leads@grayco-cs.com,noreply@grayco-cs.com,portal@grayco-cs.com,billing@grayco-cs.com,claims@grayco-cs.com').split(',').map(low);
  if (mine.indexOf(mail.from.email) >= 0) return 'sent by the CRM';
  if (H['x-grayco-crm'] || H['x-grayco-item']) return 'sent by the CRM (header)';
  const a = low(H['auto-submitted']); if (a && a !== 'no' && !/auto-generated/.test(a)) return 'automatic reply';
  if (/^(out of office|automatic reply|auto(matic)?[- ]?reply|undeliverable|delivery status notification|mail delivery)/i.test(mail.subject)) return 'automatic reply';
  if (/^(mailer-daemon|postmaster)@/.test(mail.from.email)) return 'bounce';
  if (/^(noreply|no-reply)@groups\.google\.com$/.test(mail.from.email) || /@googlegroups\.com$/.test(mail.from.email) && /^(noreply|no-reply)/.test(mail.from.email)) return 'Google Groups notice';   /* owner 10/26: the group's own 'added to group' / admin notices are not leads */
  return '';
}

/* ── 4. links and the board each one belongs to ───────────────────────────── */
const BOARDS = [
  [/(^|\.)buildingconnected\.com$/, 'BuildingConnected'], [/(^|\.)planhub\.com$/, 'PlanHub'],
  [/(^|\.)aandbplanroom\.com$/, 'A&B Planroom'], [/(^|\.)rkaplanroom\.com$/, 'RKA Planroom'],
  [/(^|\.)a2hplanroom\.com$/, 'A2H plan room'], [/(^|\.)wtplanroom\.com$/, 'WT plan room'],   /* PLANSCAN */
  [/(^|\.)(isqft|constructconnect|bidclerk|cmdgroup|dodge|construction)\.com$/, 'ConstructConnect/Dodge'],
  [/(^|\.)(procore|smartbidnet|pipelinesuite|bidmail|bidplanroom|e-builder|textura|plangrid|bluebeam|planswift)\.(com|net)$/, 'Bid platform'],
  [/(^|\.)(ionwave\.net|bidnetdirect\.com|centralbidding\.com|centralauctionhouse\.com|demandstar\.com|bonfirehub\.com|opengov\.com|periscopeholdings\.com|bidsync\.com|questcdn\.com|arbuy\.arkansas\.gov|ms\.gov|tn\.gov|arkansas\.gov)$/, 'Government'],
  /* ALERTMAIL: the sites on the sign-up list */
  [/(^|\.)(beaconbid\.com|vendorregistry\.com|opengov\.net|opengov\.dev|publicnoticeads\.com|mspublicnotices\.org|publicnoticearkansas\.com|arkansaspublicnotices\.com|column\.us|sam\.gov|govdelivery\.com|ariba\.com|jaggaer\.com|sciquest\.com|bidexpress\.com|bidexpress\.net|oneconnect[a-z]*\.com|b2gnow\.com|tva\.(gov|com)|ardoe\.gov|tnpublicnotice\.com)$/, 'Government'],
  [/(^|\.)(memphistn|shelbycountytn|shelbycountybids|scsk12|mlgw|flymemphis|desotocountyms|southaven|olivebranchms|cityofsouthaven|hernandoms)\.(gov|org|com)$/, 'Government']
];
function boardOf(host){ host = low(host); if (PLAN_HOSTS.test(host)) return 'Other'; for (const b of BOARDS) if (b[0].test(host)) return b[1]; if (/\.gov$|\.k12\.|\.us$/.test(host)) return 'Government'; return ''; }
const PLAN_HOSTS = /(^|\.)(phbidding\.com?|allenhoshall(planroom)?\.com|reproconnect\.com|midsouthplanroom\.com|tupelomsbids\.com)$/;   /* ALERTMAIL: plan rooms, not agencies */
const FILE_HOSTS = /(^|\.)(dropbox\.com|box\.com|drive\.google\.com|docs\.google\.com|sharefile\.com|egnyte\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|wetransfer\.com|we\.tl|hightail\.com)$/;
const JUNK_LINK = /unsubscribe|optout|opt-out|preferences|privacy|terms|facebook\.com|twitter\.com|x\.com\/|linkedin\.com|instagram\.com|youtube\.com|apple\.com\/app|play\.google\.com|mailto:|tel:|\.(png|jpg|gif)(\?|$)|tracking|\/o\/[A-Za-z0-9]{20,}|list-manage|sendgrid\.net\/wf\/open|google\.com\/maps/i;
/* patch ACCTMAIL / ACCTMAIL2's account-mail test lives in _lib/leadacct.js now (patch LEADACCT) */
/* patch ACCTMAIL2 (owner 11/23: "I NEED LEADS@ EMAIL FOR EVERYTHING THAT'S NOT A new lead to go into the office email, like this confirmation
   email to sign up for A2H … I don't want those bid invites to clog up the office email"): mail to leads@ / bids@ that is NOT a lead, a bid
   invitation, an addendum or a bid notice (an account confirmation, a code, a password reset, a welcome, a plan room / vendor-registration
   message, anything the CRM drops as "not a bid opportunity" / "not construction" / "not a lead") is forwarded — the ORIGINAL e-mail, its
   subject with "[leads@] " in front, its body and small files, Reply-To the sender — to the office (LEADS_FWD_TO). A staff e-mail: tagged
   'staff' (data-entry mode lets staff-only mail go; customer quiet hours never hold it; it is no push, so staff quiet hours do not apply).
   Never: our own mail or anything from @grayco-cs.com (no loop; the forward carries X-GrayCo-CRM and comes from leads@, which ownOrAuto
   ignores), a bounce / auto-reply (ownOrAuto, before this), a blocked sender, a sales pitch / spam (salesguard; an account e-mail is never
   a pitch). Once per e-mail (gc_leads_fwd keeps the ids). */
const KV_FWD = 'gc_leads_fwd';
function fwdTo(){ return (env('LEADS_FWD_TO') || 'office@grayco-cs.com').split(',').map(low).filter(x => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x)); }
async function leadsFwd(mail, box, why, opts){
  opts = opts || {};
  if (mail && mail._acctFwd) return { forwarded: false, why: 'already forwarded as an account e-mail (patch LEADACCT)' };
  const key = env('RESEND_API_KEY'); if (!key) return { forwarded: false, why: 'RESEND_API_KEY is not set' };
  const from = low(mail.from && mail.from.email), to = fwdTo();
  if (!to.length || !from) return { forwarded: false, why: 'no address' };
  if (/@(.+\.)?grayco-cs\.com$/.test(from) || to.indexOf(from) >= 0 || ownOrAuto(mail)) return { forwarded: false, why: 'our own mail (no loop)' };
  if (/^(leads|bids)@\[/.test(s(mail.subject)) || /^\s*\[(leads|bids)@\]/i.test(s(mail.subject))) return { forwarded: false, why: 'already a forward (no loop)' };
  try { const G = require('./_lib/salesguard.js');
    if (await G.def().blocked({ email: from }, { via: 'email', text: s(mail.subject), log: false })) return { forwarded: false, why: 'blocked sender' };
    if (!opts.account && G.isSales([mail.subject, s(mail.text).slice(0, 4000)].join('\n'), { email: from, name: s(mail.from.name) })) return { forwarded: false, why: 'sales pitch / spam' };
  } catch (e) {}
  const id = s(mail.messageId) || s(mail.id) || itemId(from + '|' + mail.subject + '|' + mail.date);
  let fresh = false;
  try { await kvCas(KV_FWD, v => { const l = arr(v); if (l.some(x => x && x.id === id)) { fresh = false; return undefined; } fresh = true; return l.concat([{ id, at: nowIso(), from, subject: s(mail.subject).slice(0, 160), box, why }]).slice(-400); }); }
  catch (e) { fresh = true; }
  if (!fresh) return { forwarded: false, why: 'already forwarded' };
  const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const head = 'Sent to ' + box + ' by ' + (s(mail.from.name) ? s(mail.from.name) + ' <' + from + '>' : from) + (mail.date ? ' on ' + mail.date : '') + ' — forwarded by the CRM (' + why + '). Reply goes to the sender.';
  const html = '<div style="font:12px Arial;color:#666;border-bottom:1px solid #ddd;padding:6px 0;margin-bottom:10px">' + esc(head) + '</div>'
    + (s(mail.html) ? s(mail.html) : '<pre style="font:14px Arial;white-space:pre-wrap">' + esc(mail.text) + '</pre>');
  let size = 0; const attachments = arr(mail.files).filter(f => f && f.buf && (size += f.buf.length) <= 15 * 1024 * 1024).slice(0, 10).map(f => ({ filename: s(f.name) || 'attachment', content: f.buf.toString('base64') }));
  const payload = { from: env('LEADS_FWD_FROM') || 'GrayCo leads@ <leads@grayco-cs.com>', to, reply_to: from, subject: ('[' + box + '] ' + s(mail.subject || '(no subject)')).slice(0, 300),
    html, text: head + '\n\n' + s(mail.text), headers: { 'X-GrayCo-CRM': 'leads-forward' } };
  if (attachments.length) payload.attachments = attachments;
  try {
    const send = () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    let r; try { r = await require('./_lib/custquiet.js').run('staff', send); } catch (e) { r = await send(); }
    if (!r || !r.ok) { try { await kvCas(KV_FWD, v => arr(v).filter(x => !x || x.id !== id)); } catch (e) {} return { forwarded: false, why: 'Resend answered ' + (r ? r.status : 0) }; }   /* a retry can try again */
    return { forwarded: true, to };
  } catch (e) { try { await kvCas(KV_FWD, v => arr(v).filter(x => !x || x.id !== id)); } catch (e2) {} return { forwarded: false, why: 'Resend unreachable' }; }
}
/* what the CRM dropped that the office should see ("not a lead" / "not a bid opportunity" / "not construction") — never spam, a pitch, a
   blocked sender, "too far" (that is a bid), our own mail or an auto-reply */
const FWD_DROPS = /^(not a bid opportunity|not construction work|not a lead|no name, e-mail or phone)/i;
async function fwdDropped(mail, box, r){
  const b = r && r.body;
  if (!r || r.status !== 200 || !b || !FWD_DROPS.test(s(b.ignored))) return r;
  if (box === 'leads@') return r;   /* patch LEADACCT (owner 12/11: "all others just go to CRM"): leads@ mail that is not a lead is kept in 📬 Mail received only — never e-mailed (only account mail is forwarded) */
  let f = null; try { f = await leadsFwd(mail, box, s(b.ignored)); } catch (e) { f = { forwarded: false, why: s(e && e.message).slice(0, 80) }; }
  return Object.assign({}, r, { body: Object.assign({}, b, { officeFwd: f }) });
}
function linksOf(mail){
  const out = [], seen = {};
  const add = (url, label) => {
    url = decodeEntities(s(url)).replace(/[)>\].,;'"]+$/, '');
    if (!/^https?:\/\//i.test(url) || JUNK_LINK.test(url) || url.length > 1200) return;
    let host = ''; try { host = new URL(url).hostname; } catch (e) { return; }
    const key = url.replace(/[#?].*$/, '').toLowerCase(); if (seen[key]) return; seen[key] = 1;
    const board = boardOf(host), files = FILE_HOSTS.test(host);
    if (!board && !files && !/plan|bid|spec|drawing|document|project|addend|invite|rfp|rfq|download|file/i.test(url + ' ' + label)) return;
    out.push({ url, label: s(label).replace(/\s+/g, ' ').slice(0, 80) || (board || host), board: board || (files ? 'File share' : ''), host });
  };
  String(mail.html || '').replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => { add(href, htmlToText(inner)); return m; });
  String(mail.text || '').replace(/https?:\/\/[^\s<>"')\]]+/g, (u) => { add(u, ''); return u; });
  return out.slice(0, 25);
}
/* the board that sent it: the sender's domain, a forwarded "From:" line, or the links */
function sourceHint(mail, links){
  const doms = [mail.from.domain];
  const fwd = String(mail.text || '').match(/(?:^|\n)\s*(?:from|de)\s*:\s*[^\n<]*<?([a-z0-9._%+-]+@[a-z0-9.-]+)>?/gi) || [];
  fwd.forEach(l => { const m = l.match(/@([a-z0-9.-]+)/i); if (m) doms.push(low(m[1])); });
  for (const d of doms) { const b = boardOf(d); if (b && b !== 'Bid platform' && b !== 'ConstructConnect/Dodge') return b; }
  const counts = {}; links.forEach(l => { if (l.board && SOURCES.indexOf(l.board) >= 0) counts[l.board] = (counts[l.board] || 0) + 1; });
  const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  return best || '';
}

/* ── 5. Claude reads the e-mail ────────────────────────────────────────────── */
const LEAD_TOOL = {
  name: 'record_bid_leads',
  description: 'Record what this e-mail is and every construction project / bid opportunity it announces for GrayCo Construction Services.',
  input_schema: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['invitation', 'addendum', 'planroom_notice', 'public_bid', 'gc_direct', 'reminder_or_update', 'not_a_lead'],
        description: 'invitation = invited to bid by a GC or a board; addendum = an addendum / revised documents / bid date change for a project; planroom_notice = a planroom or bid board telling of new projects; public_bid = a government solicitation notice; gc_direct = a GC or owner writing directly about a project; reminder_or_update = a reminder or update on a project already announced; not_a_lead = anything else (advertising, newsletters, invoices, spam, account notices)' },
      leads: { type: 'array', items: { type: 'object', properties: {
        source_board: { type: 'string', enum: SOURCES, description: 'where the opportunity came from' },
        project_name: { type: 'string' }, owner: { type: 'string', description: 'the building owner / public agency' },
        gc_name: { type: 'string', description: 'the general contractor inviting bids, if any (not GrayCo)' },
        address: { type: 'string' }, city: { type: 'string' }, state: { type: 'string', description: '2-letter' }, zip: { type: 'string' },
        bid_due_date: { type: 'string', description: 'YYYY-MM-DD or empty' }, bid_due_time: { type: 'string', description: 'HH:MM 24-hour local time or empty' },
        prebid_date: { type: 'string', description: 'YYYY-MM-DD or empty' }, prebid_time: { type: 'string' }, prebid_location: { type: 'string' }, prebid_mandatory: { type: 'boolean' },
        trades: { type: 'array', items: { type: 'string' }, description: 'trades / bid packages asked for, e.g. roofing, drywall, general' },
        scope_summary: { type: 'string', description: 'one or two sentences' },
        lead_type: { type: 'string', enum: TYPES, description: 'insurance = storm/fire/water claim work for an insured owner; government = a public agency is the owner; residential = a home; else commercial' },
        bid_number: { type: 'string', description: 'solicitation / bid / project number as printed' },
        addendum_number: { type: ['integer', 'null'] },
        plans_links: { type: 'array', items: { type: 'object', properties: { url: { type: 'string' }, label: { type: 'string' } } } },
        contact_name: { type: 'string' }, contact_email: { type: 'string' }, contact_phone: { type: 'string' },
        submit_to_company: { type: 'string', description: 'who the bid is due TO: the GC / company / agency that receives it' },
        submit_to_contact: { type: 'string', description: 'the person the bid goes to' }, submit_to_email: { type: 'string' }, submit_to_phone: { type: 'string' },
        submit_method: { type: 'string', enum: ['email', 'portal', 'sealed', 'in_person', 'other', ''], description: 'how the bid is submitted: e-mail, an online portal / bid board, a sealed bid delivered, in person' },
        submit_where: { type: 'string', description: 'the e-mail address, the portal name / link, or the delivery address' },
        bond_required: { type: 'boolean' }, prevailing_wage: { type: 'boolean' }, estimated_value: { type: ['number', 'null'] },
        attachment_indexes: { type: 'array', items: { type: 'integer' }, description: '0-based attachments that belong to this project' },
        notes: { type: 'string' }, confidence: { type: 'number' }
      }, required: ['project_name'] } }
    },
    required: ['kind', 'leads']
  }
};
function aiPrompt(mail, links, hint){
  return 'You sort incoming bid e-mail for GrayCo Construction Services, a roofing, insurance restoration, residential and commercial contractor in Bartlett, TN '
    + '(Memphis metro, North Mississippi, Arkansas). The e-mail below reached the GrayCo bid / leads inbox (leads@grayco-cs.com). It may be a BuildingConnected or PlanHub invitation, a planroom '
    + 'notice, a public bid notice, a GC writing directly, an addendum, a reminder, or not a lead at all.\n'
    + 'Call the record_bid_leads tool exactly once with what you find. One entry per project (a digest listing three projects gives three entries). '
    + 'Use only what is written in the e-mail and its attachments: leave a field empty rather than guess. GrayCo is never the GC or the owner. '
    + 'GrayCo also has an environmental company (asbestos, lead-based paint / LBP / RRP, mold remediation, hazmat / hazardous materials surveys, demolition with abatement): an invitation or notice for that work IS a bid opportunity for GrayCo, never not_a_lead. '
    + 'Dates as YYYY-MM-DD, times as 24-hour HH:MM local time. Always give the bid due date and who the bid is due to (submit_to_*) and how it is submitted when written. For an addendum, set addendum_number. For something that is not a bid opportunity, use kind "not_a_lead" and an empty leads list.\n\n'
    + 'From: ' + (mail.from.name ? mail.from.name + ' ' : '') + '<' + mail.from.email + '>' + (hint ? ' (looks like: ' + hint + ')' : '') + '\nSubject: ' + mail.subject + '\n'
    + 'Attachments: ' + (mail.files.length ? mail.files.map((f, i) => i + ': ' + f.name + ' (' + f.type + ')').join(', ') : 'none') + '\n'
    + 'Links found: ' + (links.length ? links.slice(0, 15).map(l => l.url + (l.label ? ' [' + l.label + ']' : '')).join('\n  ') : 'none') + '\n\n'
    + 'E-mail text:\n' + (mail.text || '(empty)').slice(0, 15000);
}
function parseLoose(text){
  const t = s(text).replace(/^```(?:json)?/i, '').replace(/```$/, '');
  try { return JSON.parse(t); } catch (e) {}
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if (i >= 0 && j > i) { try { return JSON.parse(t.slice(i, j + 1)); } catch (e) {} }
  return null;
}
async function callClaude(body, ms){
  const key = env('ANTHROPIC_API_KEY');
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const headers = { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    if (body.fallbacks) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ctl.signal, headers, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    return { status: r.status, ok: r.ok, j };
  } finally { clearTimeout(timer); }
}
async function extract(mail, links, hint, maxMs){
  if (!env('ANTHROPIC_API_KEY')) return { ok: false, why: 'ANTHROPIC_API_KEY is not set', kind: '', leads: [] };
  const content = []; let bytes = 0; const sent = [];
  mail.files.forEach((f, i) => {
    const kind = AI_TYPES[f.type]; if (!kind || bytes + f.size > AI_MAX_BYTES) return;
    bytes += f.size; sent.push(i);
    content.push({ type: kind, source: { type: 'base64', media_type: f.type, data: f.buf.toString('base64') } });
  });
  content.push({ type: 'text', text: aiPrompt(mail, links, hint) });
  /* tool_choice "auto" + an instruction: the current models refuse a forced tool choice */
  const body = { model: env('BID_AI_MODEL') || 'claude-opus-5-5', max_tokens: 8000, tools: [LEAD_TOOL], tool_choice: { type: 'auto' },
    output_config: { effort: env('BID_AI_EFFORT') || 'low' }, fallbacks: 'default', messages: [{ role: 'user', content }] };
  let ms = parseInt(env('BID_AI_TIMEOUT_MS') || '150000', 10); if (maxMs && maxMs < ms) ms = maxMs;
  try {
    let r = await callClaude(body, ms);
    if (r.status === 400 && /fallback/i.test(JSON.stringify(r.j || ''))) { delete body.fallbacks; r = await callClaude(body, ms); }
    if (!r.ok || !r.j) return { ok: false, why: 'AI answered ' + r.status, kind: '', leads: [], sent };
    if (r.j.stop_reason === 'refusal') return { ok: false, why: 'AI declined to read it', kind: '', leads: [], sent };
    const blocks = arr(r.j.content);
    const tool = blocks.find(b => b && b.type === 'tool_use' && b.name === LEAD_TOOL.name);
    let out = tool && tool.input;
    if (!out) out = parseLoose(blocks.filter(b => b && b.type === 'text').map(b => b.text).join('\n'));
    if (!out || typeof out !== 'object') return { ok: false, why: 'AI gave no answer', kind: '', leads: [], sent };
    return { ok: true, kind: s(out.kind), leads: arr(out.leads).filter(x => x && typeof x === 'object').slice(0, 12), sent, model: body.model };
  } catch (e) {
    return { ok: false, why: e && e.name === 'AbortError' ? 'AI timed out' : 'AI unreachable', kind: '', leads: [], sent };
  }
}

/* ── 6. one lead per project: normalise, match, merge ─────────────────────── */
const STOP = { the: 1, a: 1, an: 1, of: 1, for: 1, and: 1, at: 1, to: 1, in: 1, on: 1, project: 1, bid: 1, bids: 1, invite: 1, invitation: 1, request: 1, proposal: 1, proposals: 1, rfp: 1, rfq: 1, itb: 1, ifb: 1, new: 1, rebid: 1, re: 1, fw: 1, fwd: 1,
  /* a GC inviting per trade package: "X – Roofing" and "X – Drywall" are one project */
  roofing: 1, drywall: 1, framing: 1, package: 1, packages: 1, trade: 1, trades: 1, scope: 1, bp: 1 };
const ABBR = { bldg: 'building', blds: 'buildings', ctr: 'center', cntr: 'center', centre: 'center', hs: 'high school', ms: 'middle school', es: 'elementary school', elem: 'elementary', sch: 'school',
  hosp: 'hospital', med: 'medical', ofc: 'office', univ: 'university', dept: 'department', fac: 'facility', reno: 'renovation', renovations: 'renovation', repairs: 'repair', roofs: 'roof',
  reroofing: 'reroof', 're-roof': 'reroof', st: 'saint', mt: 'mount', ft: 'fort', no: 'number', ph: 'phase', bldgs: 'buildings' };
function normTitle(t){
  return low(t).replace(/\bre-roof/g, 'reroof').replace(/\b(roof(ing)? replacement|replace(ment of)? (the )?roof(ing)?|roof(ing)? replace)\b/g, 'reroof').replace(/^((re|fw|fwd)\s*:\s*)+/g, '').replace(/\b(bid invite|invitation to bid|request for (bid|budgeting|proposal|quote)s?)\s*(from [^:]+)?:/g, ' ')
    .replace(/\baddend(um|a)\s*(no\.?|number|#)?\s*\d+\b/g, ' ').replace(/\bre-?bid\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/).map(w => ABBR[w] || w).join(' ').split(/\s+/).filter(w => w && !STOP[w]).join(' ').trim();
}
function normCity(c){ return low(c).replace(/,.*$/, '').replace(/\b(tn|ms|ar|tennessee|mississippi|arkansas|city of)\b/g, '').replace(/[^a-z ]+/g, '').replace(/\s+/g, ' ').trim(); }
function normNum(n){ const v = low(n).replace(/[^a-z0-9]+/g, ''); return v.length >= 4 ? v : ''; }
function tokens(t){ return normTitle(t).split(' ').filter(Boolean); }
function jaccard(a, b){ const A = {}, B = {}; a.forEach(x => A[x] = 1); b.forEach(x => B[x] = 1); const all = Object.keys(Object.assign({}, A, B)); if (!all.length) return 0; return all.filter(x => A[x] && B[x]).length / all.length; }
function holds(a, b){ const x = a.length <= b.length ? a : b, y = {}; (x === a ? b : a).forEach(w => { y[w] = 1; }); return x.length >= 4 && x.every(w => y[w]); }
function dayOf(due){ return s(due).slice(0, 10); }
function dueGap(a, b){ if (!a || !b) return 0; return Math.abs(Date.parse(dayOf(a)) - Date.parse(dayOf(b))) / 86400000; }
function liveTarget(items, it){ let x = it, n = 0; while (x && x.status === 'merged' && x.mergedInto && n++ < 10) x = items.find(y => y.id === x.mergedInto) || null; return x || it; }
/* the existing item this record belongs to, or null */
function findMatch(items, rec){
  /* patch WEB: a website / Business Brain lead is one person's request — matched only by its own id, and never a bid's match */
  if (rec.origin === 'website' || rec.origin === 'brain' || rec.origin === 'portal' || rec.origin === 'claims' /* patch TPAJOBS: a claim is looked up by its number, phone and address before (claim-lead.js); never by a title that sounds alike */) return items.find(x => x && x.id === rec.id) || null;   /* patch PORTALREQ: a portal request is one customer's own — never merged into another lead */
  if (bmBid(rec) && bmPitch(rec)) return items.find(x => x && x.id === rec.id) || null;   /* patch BIDMERGE + SALESBLOCK: a pitch is never filed on a bid */
  { const bm = bmFind(items, rec); if (bm) return bm; }   /* patch BIDMERGE: the same project from another trade / GC / board */
  const num = normNum(rec.bidNumber), nt = normTitle(rec.title), tk = tokens(rec.title), city = normCity(rec.city);
  let best = null, bestScore = 0;
  for (const it of items) {
    if (!it || it.id === rec.id) continue;
    if (it.origin === 'website' || it.origin === 'brain' || it.origin === 'portal') continue;   /* patch WEB; patch PORTALREQ */
    if (it.dismissedBy === 'Sales & spam filter' && bmBid(rec)) continue;   /* patch BIDMERGE + SALESBLOCK: a real invitation is never filed on a held pitch */
    if (rec.watchKey && arr(it.watchKeys).indexOf(rec.watchKey) >= 0) return it;
    if (rec.emailId && arr(it.emailIds).indexOf(rec.emailId) >= 0 && normTitle(it.title) === nt) return it;
    const ic = normCity(it.city), cityOk = !city || !ic || ic === city;
    const farApart = !rec.addendum && dueGap(rec.bidDue, it.bidDue) > 30;
    if (!cityOk || farApart) continue;
    let sc = 0;
    if (num && normNum(it.bidNumber) === num) sc = 1;
    else if (nt && normTitle(it.title) === nt) sc = 0.95;
    else {
      const j = jaccard(tk, tokens(it.title));
      const sameDay = rec.bidDue && it.bidDue && dayOf(rec.bidDue) === dayOf(it.bidDue);
      if (j >= 0.67 && city && ic && (sameDay || !rec.bidDue || !it.bidDue || rec.addendum)) sc = j;
      else if (j >= 0.8 && sameDay) sc = j;
      else if (sameDay && !(num && normNum(it.bidNumber)) && holds(tk, tokens(it.title))) sc = 0.8;   /* BIDSITES: the plan room's short name of the architect's long one, bids due the same day */
    }
    if (sc > bestScore) { bestScore = sc; best = it; }
  }
  return best;
}
/* ── patch BIDMERGE (owner 11/02: "9 invitations for the same job but different trades … only alert us the one time … just have
   it list for 2 GCs"): a bid invitation (an e-mail, a public bid, the BuildingConnected API) joins the lead of the SAME PROJECT
   — the rules are _lib/bid-merge.js same(): the board's project id, the public bid #, the street address, or the name without
   its trade / package part, in the same city, the bid due within a few days; never only because the GC is the same. The lead
   keeps every GC (gcs: name, contact, due, trades / packages, link, source) and a quiet "+1 GC" history line; its bid due is
   the earliest. Only the FIRST invitation is a new lead (one alert); a later one alerts again only when it brings the
   project's earliest bid due SOONER (one "📅 due date moved sooner" note, _lib/bid-alerts.js notifySooner). A website / Brain /
   portal / partner / referral lead is never matched this way (they match by their own id); a sales pitch is never folded in
   (patch SALESBLOCK: it is added on its own and held by the Sales & spam filter). ── */
function bmBid(x){ return !!x && (!x.origin || x.origin === 'email' || x.origin === 'watch' || x.origin === 'api'); }
function bmPitch(rec){
  if (/buildingconnected|planhub|constructconnect|isqft|planroom|government/i.test(s(rec.source))) return false;
  try { const G = require('./_lib/salesguard.js'), e = arr(rec.emails)[0] || {}; return G.isSales([rec.title, rec.scope, e.subject, e.snippet].join('\n'), { email: e.from, name: e.fromName }); } catch (e) { return false; }
}
const BM_RANK = [/BuildingConnected|PlanHub|board/, /bid number/, /address/, /./];
function bmFind(items, rec){
  if (!bmBid(rec)) return null;
  let best = null, rank = 9;
  for (const it of arr(items)) {
    if (!it || it.id === rec.id || !bmBid(it) || it.status === 'merged' || it.dismissedBy === 'Sales & spam filter') continue;   /* never a project held as a sales pitch */
    const gap = BM.gapDays(rec.bidDue, it.bidDue); if (gap != null && gap > 60) continue;   /* (quick: no rule joins bids due 2 months apart) */
    const r = BM.same(rec, it); if (!r.ok) continue;
    let k = BM_RANK.findIndex(re => re.test(r.why)); if (it.status === 'dismissed') k += 0.5;   /* an open lead first; a dismissed project stays dismissed */
    if (k < rank) { rank = k; best = it; }
  }
  return best;
}
const BM_LISTS = ['sources', 'plansLinks', 'files', 'emails', 'emailIds', 'watchKeys', 'trades'];
function bmKeyOf(f, x){ return f === 'sources' ? low(x && x.name) : f === 'plansLinks' ? low(x && x.url).replace(/[#?].*$/, '') : f === 'files' ? s(x && (x.hash || x.ref)) : f === 'emails' ? s(x && (x.id || x.subject)) : low(x); }
function bmListKeys(it){ const o = {}; BM_LISTS.forEach(f => { o[f] = {}; arr(it[f]).forEach(x => { o[f][bmKeyOf(f, x)] = 1; }); }); return o; }
function bmAddedKeys(before, it){ const o = {}; BM_LISTS.forEach(f => { const k = arr(it[f]).map(x => bmKeyOf(f, x)).filter(x => x && !before[f][x]); if (k.length) o[f] = k; }); return o; }
/* fold one invitation's GC into the project; returns { from, to } when the project's earliest bid due moved SOONER */
function bmFold(hit, rec, seed, dueWas, t){
  const g = BM.addGc(seed, BM.gcOf(rec, t));
  hit.gcs = bgKind(g.gcs.slice(0, 40), rec);   /* patch BIDGCS */
  hit.trades = uniqBy(arr(hit.trades).concat(BM.tradesOf(hit)), x => low(x)).slice(0, 40);
  const line = g.added && hit.gcs.length > 1 ? '+1 GC: ' + BM.gcLine(g.gc) : g.newTrades.length ? '+ ' + BM.gcLine(Object.assign({}, g.gc, { packages: [] }), g.newTrades) : '';
  if (line) hit.history = arr(hit.history).concat([{ at: t, type: 'bidmerge', text: line.slice(0, 300) }]).slice(-40);
  if (hit.bidDueManual) return null;   /* LA: a date a person typed stays */
  const e = BM.earliest(hit.gcs.map(x => x.due).concat(hit.gcs.length > 1 ? [] : [hit.bidDue]));
  if (e && e !== s(hit.bidDue) && (hit.gcs.length > 1 || BM.sooner(e, hit.bidDue))) hit.bidDue = e;
  if (dueWas && BM.sooner(hit.bidDue, dueWas)) {
    hit.bidDueWas = dueWas; hit.flag = '📅 Bid due moved sooner (' + (s(rec.dueToCompany) || s(rec.gc) || s(rec.source) || 'new invitation') + ')';
    return { from: dueWas, to: s(hit.bidDue) };
  }
  return null;
}
/* patch BIDGCS: the invitation's GC row says what kind of party it is (read from its own e-mail when it came in; a person's answer on the
   CRM page — the gc_bid_gc_kinds memory — wins over it there) */
function bgKind(gcs, rec){
  const k = rec && rec.gcKind; if (!k || !k.kind) return gcs;
  const key = BM.gcOf(rec).key;
  return gcs.map(g => g && g.key === key && !g.kind ? Object.assign({}, g, { kind: k.kind, kindSure: !!k.sure, kindWhy: s(k.why).slice(0, 120) }) : g);
}
function uniqBy(list, key){ const seen = {}, out = []; list.forEach(x => { const k = key(x); if (!k || seen[k]) return; seen[k] = 1; out.push(x); }); return out; }
function fill(dst, src, fields){ fields.forEach(f => { if ((dst[f] == null || dst[f] === '' || (Array.isArray(dst[f]) && !dst[f].length)) && src[f] != null && src[f] !== '') dst[f] = src[f]; }); }
/* put one record into the list; returns { items, action, id } */
function upsert(items, rec){
  items = arr(items).filter(x => x && x.id);
  const t = nowIso();
  let hit = items.find(x => x.id === rec.id) || findMatch(items, rec);   /* the very same e-mail again, or the same project */
  if (hit) hit = liveTarget(items, hit);
  if (!hit) {
    const it = Object.assign({}, rec, { status: 'new', rev: 1, receivedAt: t, updatedAt: t, sources: rec.sources || [{ name: rec.source, at: t, ref: rec.sourceRef || '' }] });
    delete it.addendum; delete it.sourceRef;
    { const br = BR.roleOf(it); if (br.role) { it.bidRole = br.role; it.bidRoleWhy = br.why; } }   /* patch PRIMESUB: stored on the item, copied to its lead */
    if (bmBid(rec)) { it.gcs = bgKind([BM.gcOf(rec, t)], rec); const ct = BM.cleanTitle(it.title, it.city); if (ct && ct !== it.title) { it.titleRaw = it.title; it.title = ct.slice(0, 200); } }   /* patch BIDMERGE: the project, not one trade ('UrgentVet - Memphis') */
    if (rec.addendum) { it.addenda = [{ n: rec.addendum, at: t, subject: rec.sourceRef || '' }]; it.addendumCount = rec.addendum; it.flag = 'Addendum #' + rec.addendum + ' received'; }
    items.push(it);
    return { items: trim(items), action: 'added', id: it.id };
  }
  if (hit.status === 'dismissed') {
    hit.repeats = (hit.repeats || 0) + 1; hit.lastSeenAt = t;
    if (arr(rec.watchKeys).length) hit.watchKeys = uniqBy(arr(hit.watchKeys).concat(rec.watchKeys), x => x);   /* LEADSTEP: the bid watcher knows it is this one next time */
    return { items: trim(items), action: 'dismissed-repeat', id: hit.id };
  }
  if (!hit.bidRole) { const br = BR.roleOf(Object.assign({}, rec, hit)); if (br.role) { hit.bidRole = br.role; hit.bidRoleWhy = br.why; } }   /* patch PRIMESUB: an older item gets it when the project comes in again (quietly: no new revision, no re-draft for this alone) */
  const before = JSON.stringify(hit);
  const bmSeed = bmBid(rec) && bmBid(hit) ? BM.seedGcs(hit) : null, bmWas = s(hit.bidDue);   /* patch BIDMERGE: the GCs and the earliest due before this one */
  const prHad = arr(hit.plansLinks).some(l => isRoomLink(l && l.url));   /* patch LEADSRCPR */
  let srcs = arr(hit.sources);
  if (!s(hit.source) || hit.source === 'Other') { const pr = planRoomSource(Object.assign({}, rec, hit)); if (pr) { hit.source = pr; srcs = srcs.filter(x => x && x.name !== 'Other'); if (!srcs.some(x => low(x.name) === low(pr))) srcs.unshift({ name: pr, at: s(hit.receivedAt) || t, ref: '' }); } }   /* patch LEADSRCPR: an older "Other" item from a known plan room, when the project comes in again */
  if (!srcs.some(x => low(x.name) === low(rec.source))) srcs.push({ name: rec.source, at: t, ref: rec.sourceRef || '' });
  hit.sources = srcs;
  hit.alsoOn = uniqBy(srcs.map(x => x.name).filter(n => n && low(n) !== low(hit.source)), x => low(x));
  hit.plansLinks = uniqBy(arr(hit.plansLinks).concat(arr(rec.plansLinks)), l => ppLinkKey(l && l.url)).slice(0, 30);   /* patch PLANFIX2: two e-mail tracker links are two links */
  hit.files = uniqBy(arr(hit.files).concat(arr(rec.files)), f => f.hash || f.ref).slice(0, 80);
  hit.emails = uniqBy(arr(hit.emails).concat(arr(rec.emails)), e => e.id || e.subject + e.date).slice(-30);
  hit.emailIds = uniqBy(arr(hit.emailIds).concat(arr(rec.emailIds)), x => x).slice(-60);
  hit.watchKeys = uniqBy(arr(hit.watchKeys).concat(arr(rec.watchKeys)), x => x);
  hit.trades = uniqBy(arr(hit.trades).concat(arr(rec.trades)), x => low(x)).slice(0, 20);
  if (rec.envScope) { hit.envScope = true; hit.envWords = uniqBy(arr(hit.envWords).concat(arr(rec.envWords)), x => low(x)).slice(0, 8); hit.tags = uniqBy(arr(hit.tags).concat(arr(rec.tags)), x => x).slice(0, 12); }   /* patch LEADBOTH: ☢️ */
  let dueMove = null;   /* patch DUEFIX: an addendum that moved the bid due date (staff are told) */
  if (rec.addendum) {
    /* patch DUEFIX (owner 12/10: "it keeps going back to this … i keep changing it"): an addendum e-mail read again (an old one, a reminder
       quoting the original date) put the item's OLD bid date back over the date a person set — and kept the person's stamp, so the lead
       and the bid site job took it as a newer person's change. Now only a NEW addendum with a date that has not passed moves it; it is
       stamped as the addendum's own change (bidDueAt / bidDueBy / bidDueAddendum), logged on the item, and staff are told. */
    let may = rec.bidDue && rec.bidDue !== hit.bidDue ? DSY.addendumMay(hit, rec) : null;
    if (may && may.ok && hit.bidDueManual) may = { ok: false, why: 'a person set or confirmed the bid date — check this addendum on the lead', staff: true };   /* patch BIDDATE (owner 12/14): a staff correction always wins */
    hit.addenda = arr(hit.addenda); if (!hit.addenda.some(a => a.n === rec.addendum)) hit.addenda.push({ n: rec.addendum, at: t, subject: rec.sourceRef || '' });
    hit.addendumCount = Math.max(hit.addendumCount || 0, rec.addendum);
    hit.flag = 'Addendum #' + hit.addendumCount + ' received';
    if (may && may.ok) { dueMove = { from: s(hit.bidDue), to: s(rec.bidDue), why: 'Addendum #' + rec.addendum, manual: !!hit.bidDueManual };
      hit.bidDueWas = hit.bidDue; hit.bidDue = rec.bidDue; hit.bidDueAt = t; hit.bidDueBy = 'Addendum #' + rec.addendum; hit.bidDueAddendum = rec.addendum; if (rec.bidDueCheck) hit.bidDueCheck = rec.bidDueCheck; else delete hit.bidDueCheck;   /* patch BIDDATE: the addendum's own words */ hit.flag += ' — bid date changed';
      hit.history = arr(hit.history).concat([{ at: t, type: 'due', text: ('📅 Bid due ' + (dueMove.from || 'none') + ' → ' + dueMove.to + ' (Addendum #' + rec.addendum + ')' + (dueMove.manual ? ' — replaces the date a person set' : '')).slice(0, 300) }]).slice(-40); }
    else if (may) { if (may.staff) hit.flag += ' — says bid due ' + s(rec.bidDue).replace('T', ' ') + ': check it'; } if (may && !may.ok) hit.history = arr(hit.history).concat([{ at: t, type: 'due', text: ('📅 Kept bid due ' + (s(hit.bidDue) || 'none') + ' — Addendum #' + rec.addendum + ' says ' + s(rec.bidDue) + ' (' + may.why + ')').slice(0, 300) }]).slice(-40);
  } else if (rec.bidDue && (!hit.bidDue || (s(hit.bidDue).length === 10 && rec.bidDue.length > 10 && rec.bidDue.slice(0, 10) === hit.bidDue && !hit.bidDueManual))) hit.bidDue = rec.bidDue;   /* LA: a later notice gives the time */
  try { PBX().mergeItem(hit, rec, t); } catch (e) {}   /* patch PREBID: a blank meeting gets this one; a NEW addendum's meeting replaces one the reading set (never a person's) */
  fill(hit, rec, ['owner', 'gc', 'address', 'city', 'state', 'zip', 'preBid', 'preBidLocation', 'scope', 'bidNumber', 'contact', 'estValue', 'rawRef',
    'dueToCompany', 'dueToContact', 'dueToEmail', 'dueToPhone', 'submitMethod', 'submitWhere']);
  if (rec.contact && hit.contact && !s(hit.contact.email) && s(rec.contact.email)) hit.contact = rec.contact;
  hit.notes = uniqBy(arr(hit.notes).concat(arr(rec.notes)), x => x).slice(-20);
  const soon = bmSeed ? bmFold(hit, rec, bmSeed, bmWas, t) : null;   /* patch BIDMERGE */
  if (JSON.stringify(hit) === before) return { items: trim(items), action: 'same', id: hit.id };
  hit.rev = (hit.rev || 1) + 1; hit.updatedAt = t;
  const prNew = !prHad && arr(hit.plansLinks).some(l => isRoomLink(l && l.url));   /* patch LEADSRCPR: its plan-room page just arrived → the 📐 read + plan pickup */
  return Object.assign({ items: trim(items), action: rec.addendum ? 'addendum' : 'merged', id: hit.id }, soon ? { sooner: soon } : {}, prNew ? { prNew: true } : {}, dueMove ? { dueMove } : {});   /* + patch DUEFIX */
}
/* keep the list small: oldest finished items go first; dismissed ones shrink to a stub (enough to never re-import) */
function stub(it){ return { id: it.id, status: it.status, title: it.title, city: it.city, bidDue: it.bidDue, bidNumber: it.bidNumber, source: it.source, watchKeys: it.watchKeys, portal: it.portal, emailIds: arr(it.emailIds).slice(-5), reason: it.reason, by: it.by, mergedInto: it.mergedInto, updatedAt: it.updatedAt, stub: true }; }
function trim(items){
  const active = items.filter(x => x.status !== 'dismissed' && x.status !== 'merged');
  const done = items.filter(x => x.status === 'dismissed' || x.status === 'merged').map(x => x.stub ? x : (Date.now() - Date.parse(x.updatedAt || 0) > 30 * 86400000 ? stub(x) : x));
  active.sort((a, b) => s(a.receivedAt) < s(b.receivedAt) ? -1 : 1);
  return done.slice(-KEEP_DISMISSED).concat(active.slice(-KEEP_ACTIVE));
}
function itemId(seed){ return 'LI-' + sha256(seed).slice(0, 16); }

/* the AI's answer (or a plain-text guess) → records to upsert */
const TYPE_WORDS = { insurance: /\b(insurance|claim|adjuster|carrier|storm damage|hail|wind damage|fire damage|water damage|mitigation|xactimate)\b/i, government: /\b(county|city of|state of|school|authority|department|municipal|public works|federal|invitation for bid|ifb|itb)\b/i, residential: /\b(residence|residential|home ?owner|house|single[- ]family)\b/i };
function guessType(text, source){
  if (source === 'Government') return 'government';
  if (TYPE_WORDS.insurance.test(text)) return 'insurance';
  if (TYPE_WORDS.government.test(text)) return 'government';
  if (TYPE_WORDS.residential.test(text)) return 'residential';
  return 'commercial';
}
function cleanSource(v, hint){ const x = SOURCES.find(z => low(z) === low(v)); if (hint && hint !== 'Bid platform' && SOURCES.indexOf(hint) >= 0 && (!x || x === 'Other' || x === 'GC direct')) return hint; return x || hint || 'Other'; }
/* patch LEADSRCPR (12/8 "Town of Rossville … Trail Rehabilitation" came in as source "Other" though its bidRoleWhy named Memphis
   Reprographics): a plan room the prime / sub rule (_lib/bid-role.js MRPRIME / PLANSCAN) already recognizes names the lead's source
   when the e-mail reading left it "Other" — the plan room's own name, as the public bid watcher and bid-gcs already call it. */
const PLANROOM_SRC = [[/^Memphis Reprographics plan room\b/i, 'MR'], [/^A2H plan room\b/i, 'A2H']];   /* → PP_SRC: the names the plan-room list leads already carry */
function planRoomSource(x){
  let br; try { br = BR.roleOf(Object.assign({}, x, { bidRoleManual: false })); } catch (e) { return ''; }
  const why = s(br && br.why); for (const p of PLANROOM_SRC) if (p[0].test(why)) return PP_SRC[p[1]];
  return '';
}
function phone(v){ const d = s(v).replace(/[^\d]/g, ''); if (d.length === 11 && d[0] === '1') return '(' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7); if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); return s(v); }
function DL(){ return require('./_lib/digestlinks.js'); }   /* patch LEADSRCPR: each project's own plan-room link */
/* patch PLANFIX2: a link's key for "the same link": the address without its query — except a mail click tracker, whose query IS the link */
function ppLinkKey(u){ u = low(u).replace(/#.*$/, ''); return /\/(ls|wf)\/click\b|\/ss\/c\/|[?&]upn=/.test(u) ? u : u.replace(/\?.*$/, ''); }
function isRoomLink(u){ try { const c = PRL().classify(s(u)); return c.ok && c.kind === 'repro'; } catch (e) { return false; } }
function recordsFrom(mail, ai, links, hint, stored, rawRef, pj){
  const leads = ai.ok ? ai.leads : [];
  const subj = mail.subject.replace(/^((re|fw|fwd)\s*:\s*)+/i, '').trim();
  const base = leads.length ? leads : [{ project_name: subj || '(no subject)', _unread: true }];
  const emailRow = { id: mail.id, from: mail.from.email, fromName: mail.from.name, subject: mail.subject, date: mail.date || nowIso(), rawRef, snippet: s(mail.text).slice(0, 1200) };
  /* LA: the bid due date written in the e-mail (with its time and time zone), for what the AI left out */
  const allText = mail.subject + '\n' + mail.text, ref = mail.date || nowIso();
  const txDue = BD.findDue(allText, { ref });
  return base.map((L, i) => {
    const source = cleanSource(L.source_board, hint);
    const title = s(L.project_name) || subj || 'Untitled project';
    const idx = arr(L.attachment_indexes).filter(n => Number.isInteger(n) && n >= 0 && n < stored.length);
    const files = (base.length === 1 ? stored : idx.map(n => stored[n])).filter(f => f && f.ref);
    const aiLinks = arr(L.plans_links).map(l => ({ url: s(l && l.url), label: s(l && l.label) })).filter(l => /^https?:\/\//.test(l.url)).map(l => { let h = ''; try { h = new URL(l.url).hostname; } catch (e) {} return Object.assign(l, { board: boardOf(h) || (FILE_HOSTS.test(h) ? 'File share' : ''), host: h }); });
    const plansLinks = uniqBy(aiLinks.concat(base.length === 1 ? links : []), l => low(l.url).replace(/[#?].*$/, '')).slice(0, 25);
    const addN = (L.addendum_number != null && isFinite(L.addendum_number)) ? parseInt(L.addendum_number, 10) : (/(addend(um|a))\s*(no\.?|#|number)?\s*(\d+)/i.exec(mail.subject) || [])[4];
    const isAdd = ai.kind === 'addendum' || !!addN;
    const text = [title, L.scope_summary, L.owner, mail.subject, mail.text.slice(0, 3000)].join(' ');
    const type = TYPES.indexOf(low(L.lead_type)) >= 0 ? low(L.lead_type) : guessType(text, source);
    const notes = [];
    const aiDue = dueOf(L.bid_due_date, L.bid_due_time);
    const tx = base.length > 1 ? BD.findDueFor(allText, s(L.project_name) || title, { ref }) : txDue;
    /* patch DUESEEN: only a date (and time) the e-mail states, with its words */
    const seen = BD.checkAi(allText, aiDue, tx), bidDue = seen.due, dueSnippet = seen.snippet;
    /* LA: who the bid is due to, and how it is submitted */
    const sub = BD.findSubmit(allText), board = SOURCES.indexOf(source) >= 0 && /BuildingConnected|PlanHub|Planroom/.test(source) ? source : '';
    const dueTo = { company: s(L.submit_to_company) || s(L.gc_name) || s(L.owner), contact: s(L.submit_to_contact) || s(L.contact_name), email: low(L.submit_to_email) || sub.email || low(L.contact_email),
      phone: phone(s(L.submit_to_phone) || s(L.contact_phone)), method: /^(email|portal|sealed|in_person|other)$/.test(s(L.submit_method)) ? s(L.submit_method) : (sub.method || (board ? 'portal' : '')),
      where: s(L.submit_where) || sub.where || board };
    if (!dueTo.company) notes.push('Bid due TO: NOT FOUND in the e-mail — add the GC / company on the lead.');
    if (bidDue && bidDue !== aiDue) notes.push('Bid due read from the e-mail text: "' + s(tx.label) + ' ' + s(tx.written) + '".');
    if (!bidDue) notes.push('Bid due date: NOT FOUND in the e-mail — add it on the lead (Leads → Bid due).');
    if (!ai.ok) notes.push('Not read by the AI (' + ai.why + ') — open the e-mail and fill in the details.');
    if (L.bond_required) notes.push('Bid bond required.');
    if (L.prevailing_wage) notes.push('Prevailing wage.');
    if (s(L.notes)) notes.push(s(L.notes).slice(0, 400));
    if (mail.skipped.length) notes.push('Not kept: ' + mail.skipped.map(x => x.name + ' (' + x.why + ')').join(', '));
    const rec = {
      id: itemId((mail.id || mail.messageId || mail.subject + mail.date) + '|' + i + '|' + normTitle(title)),
      title: title.slice(0, 200), source, sourceKind: ai.kind || (ai.ok ? '' : 'unread'), sourceRef: mail.subject.slice(0, 200),
      type, owner: s(L.owner), gc: s(L.gc_name), address: s(L.address), city: s(L.city), state: s(L.state).toUpperCase().slice(0, 2), zip: s(L.zip),
      bidDue, dueSnippet, dueTimeStated: !!seen.timeStated, bidDueCheck: bidDue ? (() => { try { return require('../../biddate-core.js').readRecord({ flags: seen.flags, sentence: dueSnippet, doc: 'E-mail: ' + s(mail.subject).slice(0, 120), readAt: ref, label: seen.label, alts: seen.alts, at: nowIso() }); } catch (e) { return undefined; } })() : undefined,   /* patch BIDDATE: the words + the document, and what makes the date doubtful */ dueToCompany: dueTo.company, dueToContact: dueTo.contact, dueToEmail: dueTo.email, dueToPhone: dueTo.phone, submitMethod: dueTo.method, submitWhere: dueTo.where,
      preBid: dueOf(L.prebid_date, L.prebid_time), preBidLocation: s(L.prebid_location), preBidMandatory: !!L.prebid_mandatory,
      trades: arr(L.trades).map(s).filter(Boolean).slice(0, 12), scope: s(L.scope_summary).slice(0, 600), bidNumber: s(L.bid_number),
      contact: { name: s(L.contact_name), email: low(L.contact_email), phone: phone(L.contact_phone) },
      estValue: L.estimated_value != null && isFinite(L.estimated_value) ? +L.estimated_value : null,
      plansLinks, files: files.map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, hash: f.hash, kind: f.kind, addendum: isAdd ? (parseInt(addN, 10) || true) : undefined })),
      emails: [emailRow], emailIds: mail.id ? [mail.id] : [], rawRef, notes, addendum: isAdd ? (parseInt(addN, 10) || 1) : 0,
      needsReview: !ai.ok, aiConfidence: L.confidence != null ? +L.confidence : null, origin: 'email'
    };
    { /* patch BIDGCS (owner 12/1: "SAYS 4 GCS BUT 3 ARE website or architects"): what the e-mail's GC / due-to company is (a GC, a plan room,
         an architect, the owner — with the e-mail's own words as evidence), and its links: unsubscribe / click trackers / bare homepages out,
         each labelled (View this RFP / Send Bid / Bidding / an addendum …) and a GC's RFP action stamped with whose it is */
      const ev = { text: [mail.subject, s(mail.text).slice(0, 8000)].join('\n'), mails: [{ fromName: mail.from.name, from: mail.from.email, subject: mail.subject }], owner: rec.owner, rows: [] };
      const cands = [rec.dueToCompany, rec.gc].map(s).filter(Boolean), gi = cands.findIndex(n => { const v = BG.kindOf(n, ev); return v.kind === 'gc' && v.sure; });
      const fv = cands.length ? BG.kindOf(BM.gcOf(rec).name, ev) : null;
      if (fv && fv.kind) rec.gcKind = { kind: fv.kind, sure: fv.sure, why: fv.why };
      rec.plansLinks = BG.cleanLinks(rec.plansLinks, { gc: gi >= 0 ? cands[gi] : '' });
    }
    { /* patch PREBID: the pre-bid / site walk meeting in the e-mail's own words (plain rules, Central time) — fills what the AI left out; it is
         "mandatory" only when the words say mandatory / required (a digest of several projects: only the words around this project's name) */
      let pm = null; try { pm = PBX().fromMail(allText, title, base.length > 1, ref); } catch (e) { pm = null; }
      const P0 = PBX().PB;
      if (pm && (!rec.preBid || rec.preBid.slice(0, 10) === pm.at.slice(0, 10))) { if (s(rec.preBid).length <= pm.at.length) rec.preBid = pm.at; if (!rec.preBidLocation) rec.preBidLocation = s(pm.where).slice(0, 240); rec.preBidMandatory = pm.mandatory === true; rec.preBidSource = s(pm.source).slice(0, 300); rec.preBidMandState = s(pm.mandState); if (s(pm.says)) rec.preBidSays = [{ text: s(pm.says).slice(0, 300), from: (rec.addendum ? 'Addendum ' + rec.addendum + ' — ' : 'E-mail: ') + s(mail.subject).slice(0, 100), at: nowIso() }]; }   /* + MANDFIX: the sentence it came from */
      else if (rec.preBid) { const k = /\b(?:pre[\s-]?bid|pre[\s-]?proposal|site[\s-]+(?:walk|visit)|job[\s-]?walk|walk[\s-]?through)\b/i.exec(allText); const mw = k ? P0.mandWhy(allText.slice(Math.max(0, k.index - 120), k.index + 400)) : { state: '', says: '' }; rec.preBidMandatory = mw.state === 'mandatory'; rec.preBidMandState = mw.state || 'unknown'; if (mw.says) rec.preBidSays = [{ text: mw.says.slice(0, 300), from: (rec.addendum ? 'Addendum ' + rec.addendum + ' — ' : 'E-mail: ') + s(mail.subject).slice(0, 100), at: nowIso() }]; rec.preBidSource = ('E-mail: ' + mail.subject).slice(0, 300); }   /* MANDFIX: the words decide, never the AI's yes / no alone */
      if (rec.preBid) { rec.preBidFoundAt = nowIso(); rec.preBidAuto = rec.preBid; if (rec.preBidMandatory) rec.notes.push('Pre-bid meeting is MANDATORY.'); }
    }
    EW.tag(rec, [title, L.scope_summary, arr(L.trades).join(' '), L.notes, mail.subject, mail.text.slice(0, 3000)].join(' '));   /* patch LEADBOTH: ☢️ asbestos / lead / mold — the CRM lists it on Environmental (a GC bid also on Construction) */
    if (!rec.contact.email && mail.from.domain && !/grayco-cs\.com$/.test(mail.from.domain) && !boardOf(mail.from.domain)) rec.contact = { name: rec.contact.name || mail.from.name, email: mail.from.email, phone: rec.contact.phone };
    /* patch LEADSRCPR: a plan-room digest lists many projects — this project's own plan-room page (its slug / link text names it) */
    { const bl = arr(pj).filter(l => l && l.kind === 'board'); const pb = bl.length ? DL().pickFor(title, bl, { single: base.length === 1 }) : null;   /* patch PLANFIX2: this project's own PlanHub / BuildingConnected link */
      if (pb && !rec.plansLinks.some(l => s(l && l.url) === pb.url)) rec.plansLinks.unshift({ url: pb.url, label: pb.board + ' project page' + (pb.tracked ? ' (e-mail link)' : ''), board: pb.board, host: pb.host }); }
    if (arr(pj).filter(l => l && l.kind !== 'board').length && !rec.plansLinks.some(l => isRoomLink(l && l.url))) { const pl = DL().pickFor(title, arr(pj).filter(l => l && l.kind !== 'board'), { single: base.length === 1 }); if (pl) rec.plansLinks.unshift({ url: pl.url, label: 'Plan room project page', board: pl.board, host: pl.host }); }
    if (!rec.source || rec.source === 'Other') { const pr = planRoomSource(rec); if (pr) rec.source = pr; }   /* patch LEADSRCPR */
    return rec;
  });
}
function fileKind(name){ const n = low(name); if (/addend/.test(n)) return 'addendum'; if (/spec|manual|project ?book/.test(n)) return 'specs'; if (/plan|drawing|dwg|sheet|arch|a\d{1,3}\b|s\d{1,3}\b/.test(n)) return 'plans'; if (/itb|ifb|rfp|rfq|invitation|bid form|proposal form/.test(n)) return 'bid docs'; return 'other'; }
function rawText(mail, pj){
  const pl = arr(pj).length ? '\n\nPlan room project links (patch LEADSRCPR):\n' + arr(pj).map(l => l.url + (l.label ? '  [' + s(l.label).slice(0, 100) + ']' : '')).join('\n') : '';
  return 'From: ' + (mail.from.name ? mail.from.name + ' ' : '') + '<' + mail.from.email + '>\nTo: ' + mail.to.map(x => x.email).join(', ') + (mail.cc.length ? '\nCc: ' + mail.cc.map(x => x.email).join(', ') : '')
    + '\nDate: ' + (mail.date || '') + '\nSubject: ' + mail.subject + '\nAttachments: ' + (mail.files.map(f => f.name).concat(mail.skipped.map(x => x.name + ' (not kept: ' + x.why + ')')).join(', ') || 'none')
    + '\n\n' + mail.text + pl;
}
const BID_WORDS = /\b(bid|bids|bidding|rfp|rfq|itb|ifb|invitation|addend(um|a)|plans?|specs?|specifications|proposal|pre-?bid|solicitation|tender|scope of work)\b/i;

/* ── the whole job for one e-mail ──────────────────────────────────────────── */
/* ── patch EST4: a subcontractor's bid e-mailed to bids@ ───────────────────────
   Matched to the bid-portal job (PO, street address, the sub's invitation, the project title), its files kept
   (crm-files), the job's estimator told (else the Senior Estimator, else the admins). Unmatched ones wait in
   "Unmatched sub bids" (gc_sub_bids_email, service-only) for the estimator. Never a customer lead. */
const KV_SUBBIDS = 'gc_sub_bids_email';
async function portalJobs(){
  const H = svcH(), get = async q => { try { const r = await (exports._fetch || fetch)(sbUrl() + '/rest/v1/sp_rows?' + q, { headers: H }); return r.ok ? arr(await r.json()) : []; } catch (e) { return []; } };
  const [jobs, invites] = await Promise.all([get('collection=eq.jobs&select=job_id,data&limit=1000'), get('collection=eq.invites&select=job_id,email&limit=5000')]);
  const inv = {}; invites.forEach(r => { if (r && r.job_id) (inv[r.job_id] = inv[r.job_id] || []).push(low(r.email)); });
  return jobs.map(r => { const d = (r && r.data) || {}; return { id: s(r.job_id || d.id), title: s(d.title), po: s(d.poNumber || d.po), address: s(d.address), leadId: s(d.leadInbox && d.leadInbox.id), invited: inv[r.job_id] || [], status: s(d.status), raw: d }; })   /* BIDNOTIFY: raw = the job as the bid site keeps it (its PM / estimator) */
    .filter(j => j.id && !/^(deleted|archived)$/i.test(j.status));
}
async function subBidMailTo(rec, contacts){
  const key = env('RESEND_API_KEY'); if (!key) return { ok: false, why: 'RESEND_API_KEY is not set' };
  /* patch BIDNOTIFY (owner 12/9: 3 copies of one unmatched "Sub bid received" — his inbox, the office mailbox and the other Owner's, all
     in his Gmail): ONLY the bid job's PM + estimator(s), by assignment (_lib/bidnotify.js); a matched job nobody is on → the Owners; no job → no e-mail (the
     CRM's 📨 Sub bids and the To-Do show it). Was: the estimator, else every Owner + the alert list (office@) in one e-mail. */
  const site = (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '');
  const who = rec.sub.company ? rec.sub.company + ' (' + rec.sub.name + ')' : rec.sub.name;
  const subject = rec.jobId ? 'Sub bid received: ' + who + ' — ' + rec.jobTitle : 'Sub bid received (no matching bid job): ' + who + ' — ' + s(rec.subject).slice(0, 80);
  const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* patch MAILOPEN: a bid that is on a bid job opens on that job's bids in the CRM; one with no job yet: the 📨 Sub bids list. Reply goes to the sub here, so
     this e-mail has the CRM's own address for everybody, never a personal button. */
  const h = rec.jobId ? site + '/?bidjob=' + encodeURIComponent(s(rec.jobId)) + '&bidtab=bids' : '';
  const html = '<div style="font:14px Arial;color:#1b1640;max-width:640px"><div style="background:#241968;color:#fff;padding:14px 18px;font-weight:700;font-size:16px">GrayCo — sub bid received</div><div style="padding:6px 18px 18px">'
    + '<p><b>' + esc(who) + '</b> (' + esc(rec.sub.email) + ') sent a bid to bids@' + (rec.jobId ? ' for <b>' + esc(rec.jobTitle) + '</b>' : ' — <b>it did not match a bid job</b>; pick the job in the CRM (Leads → 📨 Sub bids)') + '.</p>'
    + '<p style="color:#555">Subject: ' + esc(rec.subject) + '<br>' + (rec.files.length ? rec.files.length + ' file(s): ' + rec.files.map(f => esc(f.name)).join(', ') : 'No files attached') + '</p>'
    + (rec.text ? '<blockquote style="border-left:3px solid #ddd;margin:8px 0;padding:4px 10px;color:#333">' + esc(rec.text.slice(0, 1200)).replace(/\n/g, '<br>') + '</blockquote>' : '')
    + '<p><a href="' + esc(h || site + '/#leads') + '" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">' + (h ? 'Open the bid' : 'Open Sub bids in the CRM') + '</a></p>'
    + '<p style="color:#777;font-size:12px">Hit Reply to answer the sub. Sent to the estimator (the Estimator role / Leads ⚙ Senior Estimator).</p></div></div>';
  const BN = require('./_lib/bidnotify.js'), SQ = require('./_lib/staffquiet.js'), MT = require('./_lib/mailtag.js');
  const from = env('SUB_BID_FROM') || 'GrayCo Bids <bids@grayco-cs.com>';
  /* never a shared mailbox: the office (role mailbox / the bid-site and leads@ forward settings), the address this comes from, and the Email Center's groups / aliases */
  const shared = [require('./_lib/owners.js').ROLE_MAILBOX, env('SUBPORTAL_NOTIFY'), env('LEADS_FWD_TO'), (/<([^>]+)>/.exec(from) || [0, from])[1]].join(',').split(',').map(low).filter(Boolean);
  const send = async to => {
    try {
      const r = await (exports._fetch || fetch)('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], reply_to: rec.sub.email || undefined, subject: MT.tag(subject, [to], 'area:Bids'), html, headers: { 'X-GrayCo-CRM': 'sub-bid' } }) });
      return { ok: r.ok, why: r.ok ? '' : 'Resend answered ' + r.status };
    } catch (e) { return { ok: false, why: 'Resend unreachable' }; }
  };
  const out = await BN.notify(rec, contacts, { kvCas, shared, now: () => (exports._now ? exports._now() : Date.now()),
    fallback: async () => (await require('./_lib/route.js').routeNow('sub_bid', { job: [], office: [require('./_lib/owners.js').ROLE_MAILBOX], noPrefs: true })).to,   /* NOTIFYROUTE: a matched job nobody is on → the office (route.js), never the Owners */
    center: async () => { const r = await kvReadGcKv(require('./_lib/mailcenter.js').SET_KEY); return require('./_lib/mailcenter.js').settings(r && r.ok ? r.v : null); },
    quiet: async e => !SQ.emergency({ subject }) && await SQ.isQuietFor(e, exports._now ? exports._now() : null),   /* 🌙 by the person's tier */
    hold: async e => { const h = await SQ.hold([e], { kind: 'mail', title: MT.tag(subject, [e], 'area:Bids'), subject: MT.tag(subject, [e], 'area:Bids'), html }); if (!h || !h.held) throw new Error('not held'); },
    send });
  return { ok: out.ok, to: arr(out.to).concat(arr(out.held)), held: arr(out.held), already: out.already || [], why: out.why || out.none || '' };
}
/* ── patch BIDSEND: what a bids@ e-mail is ──────────────────────────────────────
   (a) a GC's reply to one of our bids (a "Bidding to" contact / our subject) · (b) a sub bid (a sub we know, or "our
   price is attached") · (c) an invitation to bid · else unsorted (the estimator decides in the CRM). */
function repliesApi(){ return require('./_lib/bid-replies.js').make({ env, s, low, arr, nowIso, sb, storeFile, callClaude, estimatorOf: () => estimatorOf(), webPush: exports._webPush, now: exports._now, fetch: exports._fetch,
  recipients: x => alertsApi().recipients(x), kvAppendResult: x => alertsApi().kvAppendResult(x) }); }
async function knownSubs(){
  const set = {};
  try { (await portalJobs()).forEach(j => arr(j.invited).forEach(e => { if (e) set[low(e)] = 1; })); } catch (e) {}
  try { const r = await sb('gc_kv?select=value&key=eq.subs'); if (r.ok) { const rows = await r.json(); (JSON.stringify(rows && rows[0] ? rows[0].value : '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).forEach(e => { set[low(e)] = 1; }); } } catch (e) {}
  return e => !!set[low(e)];
}
/* patch MAILQUOTE: the stored sub bid this e-mail answers — In-Reply-To / References (the sub's own Message-ID), else the same subject
   from the same sub (unmatched ones, the last 60 days) */
function thSubj(t){ return low(t).replace(/^\s*(?:(?:re|fwd?|fw|aw|rv)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim(); }
/* ── patch BIDPDF: documents e-mailed to bids@ (plans / specs / a bid form / an addendum / a scope) → the bid job they name EXACTLY
   (_lib/biddocs.js), else "📎 Unfiled bid documents" (Leads → 📨 Sub bids) with "Attach to bid…". opt.exactOnly: only when certain (a GC's
   invitation goes on as a lead as before; an outside e-mail nobody sorted stays in Unsorted). Nothing is sent to the sender. */
const KV_BIDDOCS = 'gc_bid_docs_email';
async function bidDocsFromEmail(mail0, opt){
  opt = opt || {};
  const BD = require('./_lib/biddocs.js'), SB = require('./_lib/subbids.js');
  const docs = arr(mail0.files).filter(BD.isDoc), big = arr(mail0.skipped).filter(k => k && /25 MB/.test(s(k.why)));
  if (!docs.length && !big.length) return null;
  const id = 'sbd_' + itemId('biddocs|' + (mail0.messageId || mail0.id || (mail0.from.email + mail0.subject + mail0.date)));
  if (arr(await kvGet(KV_BIDDOCS)).some(x => x && x.id === id)) return { ok: true, already: true, id };
  const m2 = SB.unforward(mail0);
  let jobs = []; try { jobs = await portalJobs(); } catch (e) {}
  const m = BD.matchFor(mail0, m2, BD.pdfWords(docs), jobs);
  if (opt.exactOnly && !m) return null;
  const files = [];
  for (const f of docs) { const st = await storeFile(f.buf, f.type, f.name); files.push({ name: f.name, type: f.type, size: f.size, ref: st.ref, stored: st.stored, why: st.why || undefined }); }
  const se = low(mail0.from.email), sender = s(mail0.from.name) || se;
  const rec = { id, at: nowIso(), kind: 'docs', from: { email: se, name: s(mail0.from.name) }, orig: m2.fwdBy ? { email: low(m2.from.email), name: s(m2.from.name) } : undefined,
    subject: s(m2.subject || mail0.subject).slice(0, 240), text: s(m2.text).replace(/\n>.*$/s, '').slice(0, 1500), files, skipped: arr(mail0.skipped).slice(0, 20), tooBig: BD.tooBigNote(mail0.skipped),
    jobId: '', jobTitle: '', match: '', status: 'unfiled' };
  if (m && files.some(f => f.ref)) {
    try { const a = await require('./subportal.js')._hub.bdAttach(m.jobId, files, { id, sender, at: rec.at });
      Object.assign(rec, { jobId: m.jobId, jobTitle: m.jobTitle, match: m.match, status: 'attached', attachedBy: 'bids@ (exact match)', attached: { files: a.files, already: a.already, notCopied: a.notCopied } }); }
    catch (e) { rec.attachError = s(e && e.message).slice(0, 160); }
  } else if (m) Object.assign(rec, { jobId: m.jobId, jobTitle: m.jobTitle, match: m.match, status: 'attached' });   /* only a too-big note: on the job's list */
  await kvCas(KV_BIDDOCS, v => arr(v).filter(x => x && x.id !== id).concat([rec]).slice(-BD.KEEP));
  if (rec.status === 'unfiled') {   /* no job → the office's To-Do (NOTIFYROUTE: nobody on a job → the office); never the sender */
    try { await require('./portal.js')._core.officeTodo('biddocs_' + id, '📎 Bid documents e-mailed to bids@ — attach them to a bid · ' + s(sender).slice(0, 60) + ': ' + s(rec.subject).slice(0, 100),
      files.length + ' file(s) came to bids@ and no bid job is named exactly. CRM → Leads → 📨 Sub bids → 📎 Unfiled bid documents → Attach to bid…' + (rec.tooBig ? ' ' + rec.tooBig : '')); } catch (e) {}
  }
  return { ok: true, id, docs: files.length, jobId: rec.jobId, attached: rec.status === 'attached', unfiled: rec.status === 'unfiled', tooBig: rec.tooBig };
}
async function threadHit(mail, m2){
  const H = mail.headers || {}, refs = (s(H['in-reply-to']) + ' ' + s(H['references'])).match(/<[^>]+>/g) || [];
  const list = arr(await kvGet(KV_SUBBIDS)).filter(x => x && x.kind !== 'unsorted' && !/^sbu_/.test(s(x.id)));
  if (list.some(x => x.id === 'sbe_' + itemId('subbid|' + (mail.messageId || mail.id || (mail.from.email + mail.subject + mail.date))))) return null;   /* the same e-mail again */
  const sameText = x => { const MQ = require('./_lib/mailquote.js'), k = t => low(MQ.clean(s(t))).replace(/[^a-z0-9$]+/g, ' ').trim().slice(0, 160); return !!(m2 && m2.fwdBy) && k(m2.text) === k(x.text); };
  for (const r of refs.reverse()) { const id = 'sbe_' + itemId('subbid|' + r); const x = list.find(y => y.id === id || s(y.mid) === r); if (x) return x; }
  const subj = thSubj(m2 && m2.subject || mail.subject), who = low(m2 && m2.from && m2.from.email);
  if (!subj || subj.length < 4) return null;
  if (!(m2 && m2.fwdBy) && !/^\s*(?:re|fwd?|fw|aw|rv)\s*:/i.test(s(mail.subject))) return null;   /* a new GrayCo mailing is never a note on a bid */
  const since = Date.now() - 60 * 864e5;
  const c = list.filter(x => thSubj(x.subject) === subj && Date.parse(x.at || 0) > since && (!(m2 && m2.fwdBy) || sameText(x)) && (!who || SB_isStaff(who) || low(x.sub && x.sub.email) === who));
  return c.length === 1 ? c[0] : null;
}
function SB_isStaff(e){ return require('./_lib/subbids.js').isStaffEmail(e); }
/* GrayCo's words on a sub's bid already on file: kept as notes (staff only), and the job they name files it — unless a person already
   picked its job by hand, and never a job the note does not name */
async function staffThread(mail, m2, x0){
  const SB = require('./_lib/subbids.js'), by = { email: low(mail.from.email), name: s(mail.from.name) };
  let notes = arr(m2 && m2.staffNotes);
  if (!notes.length) { const own = SB.stripSig(require('./_lib/mailquote.js').clean(s(mail.text)), mail.from.name); if (own) notes = [{ by, text: own }]; }
  notes = notes.map(n => ({ at: nowIso(), by: n.by, text: s(n.text).slice(0, 1500), via: 'reply' })).filter(n => n.text);
  let m = null; try { m = SB.matchJobNoted({ from: { email: '' }, subject: '', text: '', staffNotes: notes }, await portalJobs()); if (m && m.why[0] !== 'staff note') m = null; } catch (e) { m = null; }
  let out = null;
  await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === x0.id); if (!x) return undefined;
    const have = {}; arr(x.staffNotes).forEach(n => { have[low(n.text)] = 1; });
    x.staffNotes = arr(x.staffNotes).concat(notes.filter(n => !have[low(n.text)])).slice(-30);
    const byHand = /^picked by /.test(s(x.match));
    if (m && !byHand && (!x.jobId || x.status === 'unmatched')) { x.jobId = m.job.id; x.jobTitle = s(m.job.title); x.leadId = s(m.job.leadId); x.status = 'matched'; x.match = 'staff reply by ' + (by.name || by.email); x.refiledAt = nowIso(); }
    out = { id: x.id, jobId: x.jobId, refiled: !!x.refiledAt && x.match === 'staff reply by ' + (by.name || by.email), notes: notes.length }; return l; });
  if (out && out.jobId && notes.length) { try { await require('./bid-hub.js')._test.noteToJob(out.jobId, notes, x0); } catch (e) {} }
  return Object.assign({ ok: true, thread: true }, out || {});
}
/* ── patch SUPQUOTE: the supplier-quote box's tools (its rows stay in this inbox's private table; To-Dos through the CRM's list write) ── */
function SQB(){ return require('./_lib/supquote-box.js'); }
function sqDeps(extra){
  const core = () => require('./portal.js')._core;
  return Object.assign({ kvGet, kvCas, storeFile, portalJobs, now: exports._now,
    crmData: () => core().crmData(true), kvListUpdate: (k, f) => core().kvListUpdate(k, f),
    supAccounts: async () => { try { return ((await core().kvRead(['gc_supplier_accounts'])) || {}).gc_supplier_accounts || {}; } catch (e) { return {}; } },
    markBidsRow: async (rowId, by, sqId) => { if (!rowId) return; await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === rowId); if (!x || x.status === 'handled') return undefined; x.status = 'handled'; x.kind = 'supplier_quote'; x.handledBy = by; x.handledAt = nowIso(); x.sq = sqId; return l; }); } }, extra || {});
}
/* the Unsorted bids@ row of a 'maybe': the suggested kind + the supplier-quote row it points to (no prices on this row) */
async function sqSuggest(rowId, r, lk){
  if (!rowId || !r) return;
  await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === rowId); if (!x) return undefined;
    x.suggest = { kind: 'supplier_quote', label: '🧾 Looks like a supplier quote / order (materials)', why: s(lk && lk.cls && lk.cls.why).slice(0, 300), sq: r.id, jobs: arr(r.top).slice(0, 3) }; return l; });
}
function ansReq(subj){ return /\b(?:bid|quote|pricing|price)\s+request\b/i.test(s(subj)) && /^\s*(?:(?:re|aw|rv|fwd?|fw)\s*:\s*)+/i.test(s(subj)) && /^\s*(?:(?:fwd?|fw)\s*:\s*)*(?:re|aw|rv)\s*:/i.test(s(subj)); }   /* patch MAILQUOTE: "RE: Bid Request – …" answers OUR request */
async function bidsKind(mail){
  const SB = require('./_lib/subbids.js'), R = repliesApi();
  /* patch MAILQUOTE (owner 12/3: GrayCo's own "Bid Request – … – Plumbing" to subs showed as the 1ST bid): mail SENT BY GrayCo (a bid
     request / invitation to subs, a group mailing with the bids+unsubscribe@ footer, a staff reply) is never a sub bid. Only a staff
     FORWARD of an outside sender's message counts — credited to that sender. A staff "Fwd:" whose original sender cannot be read
     waits in Unsorted for a person. */
  const m2 = SB.unforward(mail), fwd = !!(m2 && m2.fwdBy);
  /* patch MAILQUOTE (owner 12/3): GrayCo staff answering / forwarding a sub's bid already on file (same thread) → its note / job, no new bid */
  if (SB.isStaffEmail(mail.from.email)) { const th = await threadHit(mail, m2); if (th) return { kind: 'thread', x: th, m2 }; }
  if (SB.isStaffEmail(m2.from.email)) return /^\s*(?:fwd?|fw)\s*:/i.test(s(mail.subject)) || /forwarded message|original message|begin forwarded/i.test(s(mail.text)) ? { kind: 'unsorted', own: true } : { kind: 'own' };
  /* patch MAILQUOTE (owner 12/3: "the pdfs from pro source i just forwarded and i don't see them in the bids"): a staff forward of an
     outside sender (a sub's or a supplier's quote) is a sub bid unless it is from a bid board — before, the forwarded text (often our
     own quoted request: "please quote…", "bids due…") read as an invitation or a GC's reply and it never reached the bids */
  if (fwd && SB.isStaffEmail(mail.from.email) && !ansReq(m2.subject) && require('./_lib/biddocs.js').looksLikeDocs(mail, m2)) return { kind: 'docs' };   /* patch BIDPDF: a staff forward of a job's plans / specs (no price) → the bid job's documents, never a sub bid */
  if (fwd && (ansReq(m2.subject) || !SB.isInviteForBids({ from: m2.from, subject: m2.subject, text: '' }, boardOf))) return { kind: 'sub' };
  const isSub = await knownSubs(), ctx = await R.context();
  /* a sub answering OUR bid / quote request ("RE: Bid Request – …") is a sub bid, never a GC's reply */
  const ansOurRequest = ansReq(mail.subject);
  if (!ansOurRequest && R.match(mail, ctx, { isSub })) { const r = await R.handle(mail, { via: 'bids@', ctx, isSub }); if (r) return { kind: 'reply', r }; }
  if (ansOurRequest) return { kind: 'sub' };
  if (isSub(m2.from.email)) return { kind: 'sub' };
  if (SB.isInviteForBids(m2, boardOf)) return { kind: 'invite' };
  if (SB.isSubBid(m2) || fwd) return { kind: 'sub' };
  return { kind: 'unsorted' };
}
async function unsortedBidsMail(mail0){
  const SB = require('./_lib/subbids.js'), mail = SB.unforward(mail0);   /* patch BIDSITEOK */
  const id = 'sbu_' + itemId('unsorted|' + (mail.messageId || mail.id || (mail.from.email + mail.subject + mail.date)));
  const have = arr(await kvGet(KV_SUBBIDS)), SM = require('./_lib/mailsame.js'), twin = have.find(x => x && (x.id === id || SM.same(mail0, x))); if (twin) return { ok: true, already: true, id: twin.id };
  const pb = SM.paperIn(mail0, have), files = [];
  for (const f of mail.files) { const st = await storeFile(f.buf, f.type, f.name); files.push({ name: f.name, type: f.type, size: f.size, ref: st.ref, stored: st.stored }); }
  const rec = { id, at: nowIso(), kind: 'unsorted', status: 'unsorted', sub: SB.subName(mail), subject: s(mail.subject).slice(0, 240), text: s(mail.text).replace(/\n>.*$/s, '').slice(0, 3000),
    files, jobId: '', jobTitle: '', leadId: '', match: pb ? SM.doubleOf(pb.row) : '', estimator: '', sg: SM.sig(mail0) };
  /* patch MYSCOPE (owner 12/8): an unsorted sub bid is on no estimator's bid → no estimator (the owners / office sort it), not the Senior Estimator seat */
  await kvCas(KV_SUBBIDS, v => arr(v).filter(x => x && x.id !== id).concat([rec]).slice(-500));
  return { ok: true, id, unsorted: true };
}
async function subBidFromEmail(mail0){
  const SB = require('./_lib/subbids.js');
  const id = 'sbe_' + itemId('subbid|' + (mail0.messageId || mail0.id || (mail0.from.email + mail0.subject + mail0.date)));
  const have = arr(await kvGet(KV_SUBBIDS));
  const old = have.find(x => x && x.id === id);
  /* kept already, but the server stopped before the job's people were told (`told` is not there yet) → only that is left to do */
  if (old && (old.told || !(Date.now() - Date.parse(old.at) < 3 * 864e5))) return { ok: true, already: true, id };
  /* the very same e-mail under another Message-ID (a mailbox copy, sent twice): once. Anything else is a bid of its own, with "Possible double of …" when it has a paper that came before (_lib/mailsame.js) */
  const SM = require('./_lib/mailsame.js'), twin = have.find(x => x && x.id !== id && x.kind !== 'reply' && SM.same(mail0, x)); if (twin) return { ok: true, already: true, id: twin.id };
  const pb = SM.paperIn(mail0, have.filter(x => x && x.id !== id));
  const mail = SB.unforward(mail0);   /* patch BIDSITEOK: a staff forward → the original sender is the bidder */
  const jobs = await portalJobs();
  let m = SB.matchJobNoted(mail, jobs);   /* patch MAILQUOTE: the job GrayCo's own note names comes first */
  if (!m) { try { const BD = require('./_lib/biddocs.js'), x = BD.matchFor(mail0, mail, BD.pdfWords(mail.files), jobs), j = x && jobs.find(y => y.id === x.jobId); if (j) m = { job: j, why: [x.match] }; } catch (e) {} }   /* patch BIDPDF: the bid PDF's own words — exact only */
  const files = [];
  for (const f of mail.files) { const st = await storeFile(f.buf, f.type, f.name); files.push({ name: f.name, type: f.type, size: f.size, ref: st.ref, stored: st.stored }); }
  /* the job's own estimator (its Lead Inbox item); none → nobody's (MYSCOPE: the owners / office are told, not the Senior Estimator) */
  let est = null; const contacts = [];
  if (m && m.job.leadId) { const it = arr(await kvGet(KV)).find(x => x && x.id === m.job.leadId); if (it && low(it.estimatorEmail)) est = { name: s(it.estimator), email: low(it.estimatorEmail) };
    if (it && low(it.pmEmail)) contacts.push({ email: low(it.pmEmail), name: s(it.pm), roles: ['PM'] }); if (est) contacts.push({ email: est.email, name: est.name, roles: ['Estimator'] }); }
  /* patch BIDNOTIFY: + the bid job's own PM / estimator (the bid site's job, the CRM lead / project it is linked to) — by assignment only */
  if (m) { try { arr(await require('./subportal.js')._hub.planReqContacts(m.job.raw || {})).forEach(c => { if (c && arr(c.roles).some(r => r === 'PM' || r === 'Estimator')) contacts.push(c); }); } catch (e) {} }
  if (!est) { const ce = contacts.find(c => arr(c.roles).indexOf('Estimator') >= 0); if (ce) est = { name: s(ce.name), email: low(ce.email) }; }   /* his To-Do shows it */
  const rec = { id, at: nowIso(), sub: SB.subName(mail), subject: s(mail.subject).slice(0, 240), text: s(mail.text).replace(/\n>.*$/s, '').slice(0, 3000),
    files, jobId: m ? m.job.id : '', jobTitle: m ? m.job.title : '', leadId: m ? m.job.leadId : '', match: m ? m.why.join(', ') : '', estimator: est ? est.email : '', status: m ? 'matched' : 'unmatched' };
  if (mail.fwdBy) rec.fwdBy = mail.fwdBy;   /* patch BIDSITEOK: who on staff forwarded it (shown as "✉ forwarded by …") */
  rec.sg = SM.sig(mail0); if (pb) rec.dbl = { of: s(pb.row.id), why: SM.doubleOf(pb.row) + ' (it has the paper ' + pb.name.slice(0, 60) + ' too)' };
  if (s(mail0.messageId)) rec.mid = s(mail0.messageId).slice(0, 300);   /* patch MAILQUOTE: a later staff reply in this thread finds it */
  if (arr(mail.staffNotes).length) rec.staffNotes = mail.staffNotes.map(n => ({ at: nowIso(), by: n.by, text: s(n.text).slice(0, 1500), via: 'forward' })).filter(n => n.text);   /* patch MAILQUOTE: GrayCo's words — staff only */
  if (rec.dbl) rec.staffNotes = arr(rec.staffNotes).concat([{ at: nowIso(), by: { email: '', name: 'CRM' }, text: rec.dbl.why, via: 'double' }]);
  await kvCas(KV_SUBBIDS, v => arr(v).some(x => x && x.id === id) ? undefined : arr(v).concat([rec]).slice(-500));
  const told = await subBidMailTo(rec, contacts);
  try { await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === id); if (!x) return undefined; x.told = { ok: told.ok, to: told.to || [], held: told.held || [], already: told.already || [], why: told.why || '' }; return l; }); } catch (e) {}
  if (rec.jobId && arr(rec.staffNotes).length) { try { await require('./bid-hub.js')._test.noteToJob(rec.jobId, rec.staffNotes, rec); } catch (e) {} }   /* patch MAILQUOTE: the note on the job (staff only) */
  /* patch MAILQUOTE: no price in the body + a PDF / picture / document → the document reader reads it (background) */
  try { const EBR = require('./_lib/emailbidread.js'); if (EBR.needs(rec)) await EBR.queue([rec], { kvCas, KEY: KV_SUBBIDS, handOff: o => handOff(JSON.stringify(o)) }); } catch (e) {}
  return { ok: true, id, matched: !!m, jobId: rec.jobId, files: files.length, told: told.ok };
}

/* ── patch MAILFIX: what happened to each e-mail, in words — one Netlify log line per run, and "📬 Mail received" ──
   Owner 10/27: an invoice forwarded to invoices@ vanished (Resend 200, the slow half 1.4 s, no log line, nothing in the CRM).
   Every e-mail to invoices@ / receipts@ / leads@ / bids@ (@in.grayco-cs.com or the group address) is noted in the inbox's own
   private table, key "gc_mail_recv" (the newest 50: time, from, subject, the outcome — never the body); admins and the office
   read it through this function (?mailrecv=1, signed in) and can run a dropped one again. */
const KV_RECV = 'gc_mail_recv', RECV_MAX = 50;
function recvKind(evt){
  const d = (evt && (evt.data || evt)) || {};
  const to = list(d.to).concat(list(d.cc)).map(x => x.email);
  const hit = (name) => to.some(e => e === name + '@in.grayco-cs.com' || e === name + '@grayco-cs.com');
  return ['invoices', 'receipts', 'leads', 'bids', 'crm'].filter(hit)[0] || (hit('subs') || to.some(e => /^sub\+[^@]+@in\.grayco-cs\.com$/.test(e)) ? 'subs' : '');   /* patch CRMINBOX: + crm@ */
}
function outcomeOf(r){
  const b = (r && r.body) || {}, st = r ? r.status : 0;
  if (st >= 500 && b.again) return { stored: false, what: 'Not filed yet, the CRM tries again by itself (' + s(b.error || 'status ' + st).replace(/\s*[—-]\s*(please )?retry\.?$/i, '').slice(0, 150) + ')', retry: true };
  if (st >= 500 || b.ok === false) return { stored: false, what: 'error: ' + s(b.error || 'status ' + st).slice(0, 160), retry: true };
  if (b.quarantined) return { stored: true, what: 'waiting for an Admin: held by the mail guard (' + s(b.why).slice(0, 110) + ')' };
  if (b.ignored) return { stored: false, what: 'ignored: ' + s(b.ignored).slice(0, 140), retry: true };
  if (b.inbox === 'subreply') return b.stored ? { stored: true, what: b.thread ? 'saved: sub reply on the job\'s messages' : b.bid ? 'saved: bidder reply on the bid job' : 'saved: sub reply in 💬 Messages → 📥 Unsorted' } : { stored: false, what: b.already ? 'already filed' : 'ignored: ' + s(b.why || 'not kept').slice(0, 140) };   /* patch SUBREPLY */
  if (b.inbox === 'leadlog') return b.stored ? { stored: true, what: 'saved: e-mail on a lead (Notes & activity)' } : { stored: false, what: 'ignored: ' + s(b.why || 'not kept').slice(0, 140) };   /* patch LEADLOG */
  if (b.inbox === 'history' && !b.stored && b.leadlog && b.leadlog.stored) return { stored: true, what: 'saved: lead e-mail (Notes & activity)' };   /* patch LEADLOG */
  if (b.inbox === 'history') return b.stored ? { stored: true, what: 'saved: job e-mail history' + (b.pid ? ' (job ' + s(b.pid) + ')' : '') } : { stored: false, what: 'ignored: taken for an e-mail-history copy and thrown away (' + s(b.why || 'not a job e-mail') + ')', retry: true };
  if (b.inbox === 'sub-invoices' || b.inbox === 'receipts') {
    if (b.notice) return { stored: true, what: 'saved: Gmail forwarding code (office To-Do)' };
    if (b.already) return { stored: true, what: b.sameMailAs ? 'already in the CRM (the same e-mail came in before: ' + s(b.sameMailAs) + ')' : 'already in the CRM (' + s(b.id) + ')' };
    if (b.kind === 'receipt') return { stored: true, what: 'waiting for the office: receipt (📧 Receipts e-mailed in)' };
    if (b.route === 'book') return { stored: true, what: 'saved: sub invoice on job ' + (s(b.job) || s(b.jobId) || '?') + ' (to approve)' };
    return { stored: true, what: 'waiting to match: ' + (s(b.why) || s(b.route) || 'pick the job') + ' (✅ Approvals → 🧾 Match this invoice)' };
  }
  if (b.inbox === 'mailbox-copy') return b.kept ? { stored: true, what: b.invmail === 'maybe' ? 'waiting: possible invoice (📥 Possible invoices from e-mail)' : 'saved: ' + (b.invmail === 'receipt' ? 'receipt' : 'invoice') + ' from ' + (arr(b.boxes).join(', ') || 'a watched mailbox') + (b.already ? ' (already in the CRM)' : '') } : { stored: false, what: 'not an invoice' };   /* patch INVMAIL */
  if (b.inbox === 'crm') {   /* patch CRMINBOX */
    if (b.ignored) return { stored: false, what: 'ignored: ' + s(b.ignored).slice(0, 140) };
    if (b.notice) return { stored: true, what: 'saved: Google group notice' };
    if (b.already) return { stored: true, what: 'already an ✅ Approvals card (' + s(b.id) + ')' };   /* patch CRMATAPPR */
    if (b.status === 'dup') return { stored: true, what: 'kept once: ' + s(b.dupOf && b.dupOf.why).slice(0, 120) };
    return { stored: true, what: 'waiting for review: an ✅ Approvals card (crm@) — looks like ' + s(b.cat) };   /* patch CRMATAPPR */
  }
  if (b.inbox === 'supplier-quote') return { stored: true, what: b.already ? 'already in the CRM (supplier quote ' + s(b.id) + ')' : b.state === 'filed' ? 'saved: supplier quote on job ' + s(b.job) : 'waiting: supplier quote — pick its job (Leads → 📨 Sub bids → 🧾 Supplier quotes)' };   /* patch SUPQUOTE */
  if (b.inbox === 'leads') return { stored: true, what: 'saved: lead' };
  if (b.inbox) return { stored: true, what: 'saved: ' + s(b.inbox) };
  if (b.results) return { stored: true, what: 'saved: bid results answer' };
  if (b.notice) return { stored: true, what: 'saved: Google group notice' };
  if (Array.isArray(b.leads)) return { stored: true, what: 'saved: ' + b.leads.length + ' bid lead(s)' };
  return { stored: !!b.ok, what: b.ok ? 'received' : 'status ' + st };
}
function logLine(evt, r, ms){
  const d = (evt && (evt.data || evt)) || {}, o = outcomeOf(r), b = (r && r.body) || {};
  if (b.inbox === 'subreply') return '[bid-inbox] ' + JSON.stringify({ inbox: 'subreply', status: r ? r.status : 0, stored: o.stored, outcome: o.what, ms: ms });   /* patch SUBREPLY: no address or subject in the log */
  if (b.inbox === 'leadlog' || (b.inbox === 'history' && b.leadlog)) return '[bid-inbox] ' + JSON.stringify({ inbox: s(b.inbox), status: r ? r.status : 0, stored: o.stored, outcome: o.what, ms: ms });   /* patch LEADLOG: a lead's e-mail — no address or subject in the log */
  if (b.inbox === 'mailbox-copy' && !b.kept && r && r.status < 500) return '[bid-inbox] ' + JSON.stringify({ inbox: 'mailbox-copy', status: r.status, stored: false, outcome: 'not an invoice (owners / office@ mailbox copy — nothing kept)', ms: ms });   /* patch INVMAIL: personal mail leaves no trace */
  return '[bid-inbox] ' + JSON.stringify({ inbox: recvKind(evt) || s(b.inbox) || 'other', status: r ? r.status : 0, stored: o.stored, outcome: o.what, from: addr(d.from).email, subject: s(d.subject).slice(0, 120), email: s(d.email_id || d.id), ms: ms });
}
async function mailRecv(evt, r, opts){
  const k = recvKind(evt); if (!k || !dbReady()) return null;
  const d = (evt && (evt.data || evt)) || {}, o = outcomeOf(r), b = (r && r.body) || {};
  const eid = s(d.email_id || d.id), id = eid || itemId(addr(d.from).email + '|' + s(d.subject) + '|' + s(d.created_at));
  const row = { id, eid, at: s(d.created_at) && !isNaN(Date.parse(d.created_at)) ? new Date(d.created_at).toISOString() : nowIso(), inbox: k, from: addr(d.from).email, fromName: addr(d.from).name.slice(0, 80),
    to: list(d.to).map(x => x.email).slice(0, 6), subject: s(d.subject).slice(0, 200), what: o.what, stored: o.stored, retry: !!o.retry && !!eid, jobId: s(b.jobId), mm: s(b.id && /^MM-/.test(b.id) ? b.id : ''), ran: nowIso(), reruns: 0 };
  await kvCas(KV_RECV, v => {
    const l = arr(v), i = l.findIndex(x => x && x.id === id);
    if (i >= 0) { row.at = l[i].at; row.reruns = (l[i].reruns || 0) + (opts && opts.rerun ? 1 : 0); l.splice(i, 1); }
    return l.concat([row]).slice(-RECV_MAX);
  });
  return row;
}

/* ── no e-mail is lost (_lib/mailkeep.js): its own row before the work, tries for up to two minutes, then picked up every 10 minutes ── */
function keepApi(){ return require('./_lib/mailkeep.js').make({ sb: sb, table: kvTable }); }
const TRY_MS = 120000, DAY_TRIES = 30;
let TRY_WAIT = i => Math.min(30000, 3000 * Math.pow(1.7, i)) * (0.7 + Math.random() * 0.6);
/* o: { ms (how long to keep trying), rerun, inline, before (tries already made) }. Every try starts from the e-mail as it came; each inbox
   keeps an e-mail once (its Message-ID), so a second try never makes a second record. */
async function fileMail(evt, o){
  o = o || {}; const K = keepApi(), end = Date.now() + (o.ms || 0), raw = JSON.stringify(evt); let r = null, n = 0;
  for (;;) {
    const last = Date.now() >= end;
    r = await processEvent(JSON.parse(raw), { inline: !!o.inline, rerun: !!o.rerun, again: n > 0 || (o.before || 0) > 0, asIs: (o.before || 0) >= DAY_TRIES, last });
    n++;
    if (!r || r.status < 500 || last) break;
    await new Promise(z => setTimeout(z, Math.min(TRY_WAIT(n - 1), Math.max(0, end - Date.now()))));
  }
  const out = outcomeOf(r), b = (r && r.body) || {}, ok = !!r && r.status < 500;
  try { await K.finish(evt, { ok, what: out.what, stored: out.stored, inbox: b.inbox, ref: b.id }, n); } catch (e) {}
  return r;
}
/* bid-alerts.js, every 10 minutes: what was not filed (busy database, a server that stopped in the middle) → tried again */
async function pickUp(opts){
  opts = opts || {}; const K = keepApi(), now = Date.now(), out = { open: 0, taken: 0, filed: 0 };
  if (!dbReady()) return out;
  const rows = await K.open(200); out.open = rows.length;
  const ids = rows.filter(x => K.due(x.v, now)).map(x => x.v.id).slice(0, 40); out.due = ids.length;
  if (!ids.length) return out;
  if (!opts.here && await handOff(JSON.stringify({ type: 'mail.retry', ids }))) { out.handed = true; return out; }
  return Object.assign(out, await retryMail(ids, opts.ms || 15000));
}
async function retryMail(ids, ms){
  const K = keepApi(), end = Date.now() + ms, out = { taken: 0, filed: 0 };
  for (const id of ids) {
    if (Date.now() > end) break;
    let x = null; try { x = await K.get(id); } catch (e) { x = null; }
    if (!x || !K.due(x.v, Date.now()) || !x.v.evt) continue;
    let v = null; try { v = await K.claim(x); } catch (e) { v = null; } if (!v) continue;
    out.taken++;
    const r = await fileMail(v.evt, { ms: 0, rerun: !!v.evt.rerun, before: Math.max(1, v.tries || 0) });
    if (r && r.status < 500) out.filed++;
    (r && r.status < 500 ? console.log : console.error)(logLine(v.evt, r, 0));
  }
  return out;
}

/* patch MAILC: every e-mail this webhook gets is noted for the Email Center's "📥 All company mail" (who, to which
   address, the subject, what the CRM did — never the body). The note never holds up or changes the result. */
async function processEvent(evt, opts){
  let r;
  opts = opts || {}; opts._w9mail = null;   /* patch W9AUTO: the e-mail as read, for the W-9 request check below */
  const MGd = require('./_lib/mailguard.js');   /* patch MAILGUARD: 🛡 the mail guard — a held e-mail an Admin released comes back signed and skips it */
  opts.mgRelease = opts.mgRelease || MGd.releaseOk(evt);
  try { r = await MGd.within('inbound', () => processEventCore(evt, opts)); }   /* patch MAILGUARD: AI readers count against the reader budget */
  catch (e) { r = { status: 503, body: { ok: false, error: 'could not handle this e-mail yet (' + s(e && e.message).slice(0, 160) + ') — retry' } }; }   /* patch MAILFIX: a throw is an outcome too */
  if (r && r.status >= 500 && r.body && !opts.inline) r.body.again = true;
  if (!(r && r.status >= 500 && opts.last === false)) try { await mailRecv(evt, r, opts); } catch (e) {}   /* patch MAILFIX: 📬 Mail received */
  if (r && r.status >= 500 && opts.last === false) return r;   /* it is tried again in a moment: noted once, at the end */
  try { await require('./_lib/mailcenter.js').log(evt, r, { kvCas }); } catch (e) {}
  try { await require('./_lib/sentlog.js').onInboundEvent(evt); } catch (e) {}   /* patch SENTLOG: a reply answers a waiting request */
  const mc = opts._w9mail;   /* patch COIREQ: the same e-mail, for our insurance agent's COI reply */
  try { const m9 = opts._w9mail; opts._w9mail = null; if (m9 && r && r.status < 500) await require('./_lib/w9auto.js').onInbound(m9, r); } catch (e) {}
  try { if (mc && r && r.status < 500) { const cq = await require('./_lib/coireq.js').onInbound(mc); if (cq && cq.hit) console.log('[coireq] ' + JSON.stringify({ matched: !!cq.matched, by: cq.by || '', already: !!cq.already })); } } catch (e) { try { console.log('[coireq] not kept: ' + String(e && e.message).slice(0, 120)); } catch (x) {} }   /* patch COIREQ: the agent's COI → the request (never a guess) */   /* patch W9AUTO: a company asking for GrayCo's W-9 → a reply on ✅ Approvals (never sent by itself) */
  return r;
}
/* patch BIDCOPY: the copy of a bid board's invite to a person's own GrayCo inbox (the Google routing copies: invoicecopy@ / the e-mail history) */
const BOARD_MAIL = /(^|\.)(buildingconnected\.com|planhub\.com|planhubprojects\.com|isqft\.com|constructconnect\.com|smartbidnet\.com|pantera(tools|bid)\.com|bidclerk\.com|procoretech\.com|procore\.com)$/i;
function isBoardCopy(mail, data){
  try {
    const dom = low((mail.from && mail.from.domain) || s(mail.from && mail.from.email).split('@')[1]); if (!BOARD_MAIL.test(dom)) return false;
    if (forBids(mail, data) || forLeads(mail, data)) return false;   /* that inbox gets its own copy */
    const rc = recipients(mail, data); if (!require('./_lib/invmail.js').isCopy(data, []) && !require('./_lib/comms.js').isJournal(mail, data, rc)) return false;
    return /\b(bid invite|rfp invite|invited you to (?:bid|submit)|invitation to bid|invited to bid|request for proposals?|shared an invitation|addend(?:um|a)|add\s*0?\d+|asi\s*0?\d+|bids? (?:is|are|due)|bid date)\b/i.test(s(mail.subject) + '\n' + s(mail.text).slice(0, 4000));
  } catch (e) { return false; }
}
async function processEventCore(evt, opts){
  opts = opts || {};
  const type = s(evt && evt.type);
  if (type && type !== 'email.received') return { status: 200, body: { ok: true, ignored: 'event ' + type } };
  const data = (evt && (evt.data || evt)) || {};
  /* mail plainly for the bill or claim inbox (same webhook) is not even downloaded */
  if (otherInbox(data)) return { status: 200, body: { ok: true, ignored: 'not addressed to the bid inbox' } };
  if (!opts.mgRelease) { const g = await require('./_lib/mailguard.js').pre(data, 'bid', { again: !!opts.again }); if (g) return g; }   /* patch MAILGUARD: blocked sender / paused address / flood → quarantine (nothing downloaded) */
  const mail = await readMail(data, opts.asIs);
  if (!opts.mgRelease) { let rc = []; try { rc = recipients(mail, data); } catch (e) { rc = []; } const g = await require('./_lib/mailguard.js').post(data, mail, rc, 'bid'); if (g) return g; }   /* patch MAILGUARD: crm@ team + SPF/DKIM/DMARC, known senders, file caps + repeats */
  opts._w9mail = mail;   /* patch W9AUTO */
  /* patch INVMAIL: a Google routing-rule copy of mail to the owners (Owner 1 / Owner 2) / office@ (envelope: invoicecopy@in.grayco-cs.com) — only the
     invoice detector reads it (an invoice → the invoices@ intake, a receipt → the receipts flow, unsure → 📥 Possible invoices from
     e-mail); anything else is thrown away unseen, like the e-mail-history copies. Never a lead, a bid, an order or job history. */
  /* patch BIDCOPY (owner 12/23: "we got an email from BuildingConnected for a job … did I get that lead in the CRM?"): a bid board's invite
     that went only to an owner's / office@'s own inbox was read for invoices and thrown away, so it never became a lead. Such a copy (the
     sender's own domain is a bid board, an invite / addendum by _lib/subbids.js, not also sent to leads@ / bids@) takes the bid path. */
  const boardCopy = isBoardCopy(mail, data);
  { const IM = require('./_lib/invmail.js');
    if (!boardCopy && IM.isCopy(data, [])) {
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      try { await require('./_lib/owners.js').load(); } catch (e) {}   /* NONAMES: the owners' mailboxes come from the people list (by role) — read it before IM.watchedIn */
      const mk0 = require('./_lib/money-mail.js').kindOf(recipients(mail, data).filter(x => !IM.copyAddrs().includes(x)), {});   /* also sent to invoices@ / receipts@: exactly that inbox's way */
      try { return { status: 200, body: Object.assign({ inbox: 'mailbox-copy' }, await invmailTake(mail, IM.watchedIn(mail, recipients(mail, data)), 'copy', opts, mk0)) }; }
      catch (e) { return { status: 503, body: { ok: false, inbox: 'mailbox-copy', error: 'GrayCo could not read this mailbox copy for invoices yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
    } }
  /* patch CRMINBOX: crm@grayco-cs.com (a Google Group → crm@in.grayco-cs.com) — anything a GrayCo person sends or forwards into the CRM.
     NOTHING is filed by itself: the forward is unwrapped, the CRM's own detectors suggest what it is (invoice, receipt, lead / bid,
     claim, order, estimate, résumé, a customer / sub message, other) and it waits in ✅ Approvals → 📥 Sent to CRM (crm@) for an admin
     or the office (_lib/crminbox.js). The same e-mail / attachment is kept once. */
  { const CI = require('./_lib/crminbox.js');
    if (CI.forCrm(data, mail.headers)) {
      const own = ownOrAuto(mail); if (own) return { status: 200, body: { ok: true, inbox: 'crm', ignored: own } };
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      if (/^(forwarding-noreply|groups-noreply|noreply-.*groups)@google\.com$/.test(mail.from.email) || /@googlegroups\.com$/.test(mail.from.email)) {
        await kvCas(KV_NOTE, v => arr(v).filter(x => x && x.id !== mail.id).concat([{ id: mail.id || itemId(mail.subject + mail.date), at: nowIso(), from: mail.from.email, subject: mail.subject, text: mail.text.slice(0, 3000) }]).slice(-20));
        return { status: 200, body: { ok: true, inbox: 'crm', notice: true } };
      }
      const bh = await blockedSender(mail);   /* patch SUBBLOCK: a ⛔ blocked sub's mail stays in the quiet log, as everywhere */
      if (bh) { try { return { status: 200, body: Object.assign({ inbox: 'blocked-sub', blockedSub: true }, await blockedSubMail(mail, 'crm@', bh)) }; } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this e-mail yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; } }
      if (!mail.files.length && !s(mail.text)) return { status: 200, body: { ok: true, inbox: 'crm', ignored: 'empty e-mail' } };
      try { return { status: 200, body: Object.assign({ inbox: 'crm' }, await CI.take(mail, { storeFile, recipients: recipients(mail, data), eid: s(data.email_id || data.id) })) }; }
      catch (e) { return { status: 503, body: { ok: false, inbox: 'crm', error: 'GrayCo could not keep this crm@ e-mail yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
    } }
  /* patch AUTO8: a GC's answer to the estimator's "Bid results?" e-mail (its Reply-To has results+<lead id>@in.grayco-cs.com):
     kept for the CRM (gc_kv gc_bid_results — the lead shows it, the estimator's dashboard counts it); never a new lead */
  const resHit = recipients(mail, data).map(x => /^results\+([a-z0-9_-]{1,60})@in\.grayco-cs\.com$/i.exec(x)).filter(Boolean)[0];
  if (resHit) {
    if (ownOrAuto(mail)) return { status: 200, body: { ok: true, ignored: ownOrAuto(mail) } };
    if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
    const ok = await alertsApi().kvAppendResult({ id: 'ans_' + (mail.id || itemId(mail.from.email + mail.subject + mail.date)), kind: 'answer', lead: low(resHit[1]), at: nowIso(),
      from: mail.from.email, fromName: mail.from.name, subject: s(mail.subject).slice(0, 200), text: s(mail.text).replace(/\n>.*$/s, '').slice(0, 1500) }).catch(() => false);
    return ok ? { status: 200, body: { ok: true, results: true } } : { status: 503, body: { ok: false, error: 'GrayCo could not store the bid results yet — retry.' } };
  }
  /* patch LEADLOG: the lead window's ✉️ E-mail button puts lead+<lead>@in.grayco-cs.com in Bcc — the e-mail as sent is kept on that
     lead (_lib/leadlog.js; only mail from a GrayCo address; never a new lead, a bid or job history) */
  { const LLG = require('./_lib/leadlog.js'), lt = LLG.tokIn(recipients(mail, data).concat(list(data.bcc).map(x => x.email)));
    if (lt) {
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      try { return { status: 200, body: Object.assign({ inbox: 'leadlog' }, await LLG.fromBcc(mail, lt)) }; }
      catch (e) { return { status: 503, body: { ok: false, inbox: 'leadlog', error: 'The lead\'s e-mail log could not store this yet — retry.' } }; }
    } }
  /* patch SUBREPLY: a sub's / bidder's reply to a CRM e-mail — sub+<job.sub>@in.grayco-cs.com (that job's thread, checked) or subs@in.grayco-cs.com
     (matched to the sub) → the job's sub thread exactly as if they typed it in their portal (💬 Messages, the PM / estimator told by the job-message
     rules), else the CRM 📥 Unsorted messages — never dropped, never a lead or a bid. Auto-replies ignored; one per Message-ID (_lib/subreply.js) */
  { const SRP = require('./_lib/subreply.js'), sh = SRP.hitIn(recipients(mail, data).concat(list(data.bcc).map(x => x.email)));
    if (sh) {
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      const bh = await blockedSender(mail);   /* patch SUBBLOCK: a ⛔ blocked sub's mail stays in the quiet log, as everywhere */
      if (bh) { try { return { status: 200, body: Object.assign({ inbox: 'blocked-sub', blockedSub: true }, await blockedSubMail(mail, 'sub reply', bh)) }; } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this e-mail yet — retry.' } }; } }
      try { return { status: 200, body: Object.assign({ inbox: 'subreply' }, await SRP.fromMail(mail, sh, { ownOrAuto: ownOrAuto(mail) })) }; }
      catch (e) { return { status: 503, body: { ok: false, inbox: 'subreply', error: 'The sub\'s reply could not be filed yet — retry.' } }; }
    } }
  /* patch PERMITMAIL: a permit-office notice (inspection result, permit issued, plan review comments, permit expiring) — the
     org-wide Google rule's copy to permitmail@in.grayco-cs.com, a forward, or one that reached permits@ / leads@ / bids@ / orders@ →
     onto its job's 🏛 Permits (_lib/permitmail.js); never a lead, a bid or an order. An e-mail-history copy is filed there AND read
     here (below). Mail for permitmail@ that is not a notice (the rule copies a little more than it needs) is let go, unread. */
  { let jr0 = false; try { jr0 = require('./_lib/comms.js').isJournal(mail, data, recipients(mail, data)); } catch (e) {}
    const mk1 = require('./_lib/money-mail.js').kindOf(recipients(mail, data), mail.headers);   /* receipts@ / invoices@ mail stays theirs */
    if (!jr0 && !mk1 && require('./_lib/permitmail.js').isNotice(mail)) {
      const own1 = ownOrAuto(mail); if (own1) return { status: 200, body: { ok: true, ignored: own1 } };
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      try { return { status: 200, body: Object.assign({ inbox: 'permit-notices' }, await require('./_lib/permitmail.js').fromEmail(mail)) }; }
      catch (e) { return { status: 503, body: { ok: false, inbox: 'permit-notices', error: 'GrayCo could not keep this permit notice yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
    }
    if (!jr0 && require('./_lib/permitmail.js').forPermits(recipients(mail, data))) return { status: 200, body: { ok: true, inbox: 'permit-notices', ignored: 'not a permit-office notice' } };
  }
  /* patch PERMITS2: a reply to the MSCCE permit-list request (reply-to permits@in.grayco-cs.com) → an Office To-Do "import it" */
  if (require('./_lib/permit-records.js').isReplyMail(recipients(mail, data))) {
    if (ownOrAuto(mail)) return { status: 200, body: { ok: true, ignored: ownOrAuto(mail) } };
    if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
    return { status: 200, body: Object.assign({ inbox: 'permits' }, await require('./_lib/permit-records.js').onReply(mail)) };
  }
  /* patch ESTIN: an estimate e-mailed to estimates@ (Word / PDF / Excel / CSV, from a GrayCo address) → the CRM reads it */
  if (forEstimates(mail, data)) {
    if (ownOrAuto(mail)) return { status: 200, body: { ok: true, ignored: ownOrAuto(mail) } };
    if (!/@grayco-cs\.com$/i.test(mail.from.email)) return { status: 200, body: { ok: true, ignored: 'estimates@ takes estimates from GrayCo addresses only' } };
    if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
    return { status: 200, body: Object.assign({ inbox: 'estimates' }, await estimateMail(mail)) };
  }
  /* patch X9: a copy for the job's e-mail history (the Google routing rule → mail@in.grayco-cs.com): kept on its job,
     or thrown away — never a lead or a bid, even when it was addressed to bids@ / leads@ */
  /* patch MAILFIX: an e-mail for receipts@ / invoices@ is that inbox's FIRST — Google's routing rule stamps X-GrayCo-Journal
     on the whole message, so the copy the invoices@ group hands invoices@in.grayco-cs.com looked like a history copy and was
     thrown away ("newsletter" / "not a job e-mail") with a 200 and no trace. The same e-mail twice is kept once (Message-ID). */
  const mk = require('./_lib/money-mail.js').kindOf(recipients(mail, data), mail.headers);
  try { const CM = require('./_lib/comms.js'); if (!mk && !boardCopy && (CM.isJournal(mail, data, recipients(mail, data)) || CM.isBccCopy(recipients(mail, data), forBids(mail, data) || forLeads(mail, data)))) { if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
    /* patch SUBBLOCK: the history copy of a ⛔ blocked sub's e-mail → the quiet blocked-sub log only: never the job's e-mail
       history, a lead, a bid reply, the invoice detector or a permit — nobody told */
    { const bh0 = await blockedSender(mail);
      if (bh0) return { status: 200, body: Object.assign({ inbox: 'blocked-sub', via: 'history', blockedSub: true }, await blockedSubMail(mail, 'mail@ (e-mail history copy)', bh0)) }; }
    /* patch BIDSEND: a GC's answer to one of our bids that came by the routing rule is filed on its lead too */
    let br = null; if (!/@(in\.)?grayco-cs\.com$/i.test(mail.from.email) && !ownOrAuto(mail)) br = await repliesApi().handle(mail, { via: 'e-mail history', isSub: await knownSubs() });
    /* patch INVMAIL: the history copy of mail to the owners (Owner 1 / Owner 2) / office@ is read for invoices too (the job history keeps its copy) */
    let im = null; const wb = require('./_lib/invmail.js').watchedIn(mail, recipients(mail, data));
    if (wb.length && !/@(in\.)?grayco-cs\.com$/i.test(mail.from.email)) { try { im = await invmailTake(mail, wb, 'history', opts); } catch (e) { im = { error: s(e && e.message).slice(0, 120) }; } }
    const jr = await CM.fromJournal(mail);
    /* patch LEADLOG: the same copy, to / from a lead's e-mail address → on that lead's Notes & activity too (the lead's replies) */
    let ll = null; try { ll = await require('./_lib/leadlog.js').fromHistory(mail); } catch (e) { ll = null; }
    /* patch PERMITMAIL: the history copy of a permit-office notice (to the person who pulled the permit) goes on its job's 🏛 Permits too */
    let pn = null; if (!ownOrAuto(mail)) { try { const PMX = require('./_lib/permitmail.js'); if (PMX.isNotice(mail)) pn = await PMX.fromEmail(mail); } catch (e) { pn = { error: s(e && e.message).slice(0, 120) }; } }
    return { status: 200, body: Object.assign({ inbox: 'history' }, jr, br ? { bidReply: br } : {}, im ? { invmail: im } : {}, ll && ll.stored ? { leadlog: { stored: true, added: ll.added } } : {}, pn ? { permitNotice: pn } : {}) }; } }
  catch (e) { return { status: 503, body: { ok: false, error: 'The e-mail history could not store this yet (' + (e && e.message) + ') — retry.' } }; }
  /* patch SUBBLOCK: mail from a ⛔ blocked sub (its e-mail or company domain — the original sender of a staff forward too) to bids@ /
     invoices@ / receipts@ is KEPT (files stored, gc_kv gc_sub_blocked_mail) and marked "⛔ blocked sub" — never put on a job, never a
     bid / invoice / lead, nobody is told (one quiet log line). GrayCo's own mail and auto-replies are not looked at. */
  if ((mk || forBids(mail, data)) && !ownOrAuto(mail)) {
    let bh = null; try { const SBK = require('./_lib/subblock.js'), m2b = require('./_lib/subbids.js').unforward(mail); bh = await SBK.hit(mail.from.email) || await SBK.hit(m2b && m2b.from && m2b.from.email); } catch (e) { bh = null; }
    if (bh) {
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      try { return { status: 200, body: Object.assign({ inbox: 'blocked-sub', blockedSub: true }, await blockedSubMail(mail, mk ? (mk === 'receipt' ? 'receipts@' : 'invoices@') : 'bids@', bh)) }; }
      catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this e-mail yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
    }
  }
  /* patch OWNERTODO: receipts@ / invoices@ — a receipt or a sub's invoice for the CRM (never a lead, a bid or an order) */
  { const MM = require('./_lib/money-mail.js');
    if (mk) {
      const own0 = ownOrAuto(mail); if (own0) return { status: 200, body: { ok: true, ignored: own0 } };
      if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
      /* patch SUBINV: Gmail's "confirm forwarding" e-mail (the office@ filter → invoices@in): the code goes on the office To-Do */
      if (/^forwarding-noreply@google\.com$/.test(mail.from.email)) {
        try { await kvCas(KV_NOTE, v => arr(v).filter(x => x && x.id !== mail.id).concat([{ id: mail.id || itemId(mail.subject + mail.date), at: nowIso(), from: mail.from.email, subject: mail.subject, text: mail.text.slice(0, 3000) }]).slice(-20)); } catch (e) {}
        try { await require('./portal.js')._core.officeTodo('gmail_fwd_' + itemId(mail.subject), '📧 Gmail forwarding code for invoices@: ' + s(mail.subject).slice(0, 140), 'Gmail asked to confirm forwarding to invoices@in.grayco-cs.com. In that mailbox: Settings → Forwarding and POP/IMAP → Verify → type the number shown in this to-do (docs/SUBINV-SETUP.md).'); } catch (e) {}
        return { status: 200, body: { ok: true, notice: true, inbox: 'sub-invoices' } };
      }
      try { const r = await MM.fromEmail(mail, mk, require('./_lib/money-box.js').moneyDeps(storeFile, { via: mk === 'receipt' ? 'receipts@' : 'invoices@', rerun: !!opts.rerun })); return { status: 200, body: Object.assign({ inbox: mk === 'receipt' ? 'receipts' : 'sub-invoices' }, r) }; }
      catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this ' + (mk === 'receipt' ? 'receipt' : 'invoice') + ' yet (' + (e && e.message) + ') — retry.' } }; }
    } }
  /* patch EST4: leads@ carries bid invitations too (they take the bid path below); bids@ is only for subcontractors'
     bids (unless it is plainly an old-style invitation still sent to bids@) */
  const SB = require('./_lib/subbids.js');
  if (boardCopy) { const ob = ownOrAuto(mail); if (ob) return { status: 200, body: { ok: true, ignored: ob } }; if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
    const rb = await bidPath(mail, opts); if (rb && rb.body && typeof rb.body === 'object') rb.body.via = 'an own inbox'; return rb; }   /* patch BIDCOPY: never forwarded, never an account e-mail */
  const toBids = forBids(mail, data), toLeads = forLeads(mail, data);
  /* patch LEADROUTE: an e-mail addressed to BOTH leads@ and bids@ is a lead when it reached us through leads@ (the webhook's
     own recipient) — before, being on bids@ too sent a homeowner's request down the bid path, where it was dropped */
  const envTo = list(data.to).map(x => low(x.email)), envLeads = envTo.some(x => leadAddrs().indexOf(x) >= 0), envBids = envTo.some(x => inboxAddrs().indexOf(x) >= 0);
  const viaLeads = toLeads && (!toBids || envLeads || !envBids);
  const leadMail = viaLeads && !SB.isBidInvite(mail, boardOf).bid;
  let subBidMail = false;   /* patch BIDSEND: bids@ is sorted below (a GC's reply · a sub bid · an invitation · unsorted) */
  /* patch AUTO7: orders@ (or, sent to this receiving domain for none of bids@ / leads@, plainly a supplier's order confirmation) */
  const orderMail = !leadMail && !toBids && !toLeads && (forOrders(mail, data) || require('./_lib/fa-orders.js').looksLikeOrder(mail));
  if (!leadMail && !orderMail && !toBids && !toLeads) return { status: 200, body: { ok: true, ignored: 'not addressed to the bid inbox' } };
  const own = ownOrAuto(mail); if (own) return { status: 200, body: { ok: true, ignored: own } };
  if (!dbReady()) return { status: 503, body: { ok: false, error: 'database not configured' } };
  /* Google's forwarding / group set-up messages: kept for the owner, never a lead */
  if (/^(forwarding-noreply|groups-noreply|noreply-.*groups)@google\.com$/.test(mail.from.email) || /@googlegroups\.com$/.test(mail.from.email)) {
    await kvCas(KV_NOTE, v => arr(v).filter(x => x && x.id !== mail.id).concat([{ id: mail.id || itemId(mail.subject + mail.date), at: nowIso(), from: mail.from.email, subject: mail.subject, text: mail.text.slice(0, 3000) }]).slice(-20));
    let f0 = null; if (toLeads || toBids) { try { f0 = await leadsFwd(mail, toLeads ? 'leads@' : 'bids@', 'a Google group / forwarding notice', { account: true }); } catch (e) {} }   /* patch ACCTMAIL2: a forwarding code is an account e-mail too */
    return { status: 200, body: { ok: true, notice: true, officeFwd: f0 } };
  }
  /* patch LEADACCT (owner 12/11, replaces ACCTMAIL / ACCTMAIL2's account branch): a bid site's ACCOUNT e-mail to leads@ / bids@ (sign-up,
     verify, reset, code, login alert, registration / billing notice) is forwarded at once to office@ AND the owner (by role) and logged
     with no subject, body, link or code (🔑 Bid site accounts) — never a lead. Account words AND a bid / lead in it → both: forwarded,
     then read as a lead / bid below. _lib/leadacct.js. */
  if (toLeads || toBids) { const LA = require('./_lib/leadacct.js'), la = LA.classify(mail);
    if (la.kind !== 'none') {
      data.subject = LA.safeSubject(data.subject);   /* the mail logs (📬 Mail received, the Email Center) never keep a code */
      let fa; try { fa = await LA.handle(mail, toLeads ? 'leads@' : 'bids@', la, { kvCas, kvGet }); } catch (e) { fa = { forwarded: false, retry: true, why: s(e && e.message).slice(0, 80) }; }
      if (la.kind === 'account') return fa.retry ? { status: 503, body: { ok: false, error: 'the account e-mail could not be forwarded yet (' + s(fa.why) + ') — retry' } } : { status: 200, body: { ok: true, inbox: 'leads-account', account: true, kind: la.sub, site: la.site, officeFwd: fa } };
      mail._acctFwd = true;   /* both: forwarded once — leadsFwd never sends it again as "not a lead" */
    } }
  if (!mail.files.length && !mail.text) return { status: 200, body: { ok: true, ignored: 'empty e-mail' } };
  let bidDocsOut = null;   /* patch BIDPDF */
  if (toBids && !viaLeads) {   /* patch BIDSEND (+ LEADROUTE) */
    { let bn = null; try { bn = await require('./_lib/bidnote.js').fromMail(mail); } catch (e) { bn = null; } if (bn && bn.ok) return { status: 200, body: Object.assign({ inbox: 'bid-note' }, bn) }; }   /* patch BIDNOTE: a sub's e-mail reply to GrayCo's note ("[Bid #…]") → their answer on that bid */
    /* patch SUPQUOTE (owner 12/18: a window maker's quote "-Job / P.O. #- Bell Tower Cabins" → the Bell Tower Cabins job): a VENDOR's
       quote / order / invoice for materials is the 4th kind — read and matched to the CRM job (_lib/supquote-box.js); not sure → it also
       waits in Unsorted bids@ mail with the suggested kind. Nobody is texted or e-mailed; the vendor is never contacted. */
    { let lk = null; try { lk = await SQB().look(mail, sqDeps()); } catch (e) { lk = null; }
      if (lk && lk.kind === 'sure') {
        let r = null;
        try { r = await SQB().file(mail, lk, sqDeps()); } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this supplier quote yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
        if (!(r && r.skip)) return { status: 200, body: Object.assign({ inbox: 'supplier-quote' }, r) };   /* r.skip 'bidjob': a material quote for a job we are bidding → the sort below, as before */
      }
      if (lk && lk.kind === 'maybe') {
        try { const ur = await unsortedBidsMail(mail); let r = null;
          if (!ur.already) { r = await SQB().file(mail, lk, sqDeps({ bidsRowId: ur.id })); await sqSuggest(ur.id, r, lk); }
          return { status: 200, body: Object.assign({ inbox: 'unsorted', suggested: 'supplier_quote' }, ur, r ? { supq: { id: r.id, state: r.state, top: r.top } } : {}) }; }
        catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this bids@ e-mail yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
      } }
    let k;
    try { k = await bidsKind(mail); } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not sort this bids@ e-mail yet (' + (e && e.message) + ') — retry.' } }; }
    if (k.kind === 'reply') return { status: 200, body: Object.assign({ inbox: 'bid-replies' }, k.r) };
    if (k.kind === 'thread') { try { const r = await staffThread(mail, k.m2, k.x); return { status: 200, body: Object.assign({ inbox: 'sub-bids' }, r) }; } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not file this note yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; } }   /* patch MAILQUOTE */
    /* patch BIDPDF (owner 12/9 "nothing worked when I did it"): GrayCo's own e-mail WITH documents (plans / specs / a bid form) is not thrown
       away any more — the files go on the bid job it names exactly, else 📎 Unfiled bid documents. A bid request / group mailing to subs is still ignored. */
    if ((k.kind === 'own' || k.kind === 'docs' || (k.kind === 'unsorted' && k.own)) && !/\bbids\+unsubscribe@/i.test(s(mail.text))) {
      let bd = null; try { bd = await bidDocsFromEmail(mail); } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not file these bid documents yet (' + s(e && e.message).slice(0, 120) + ') — retry.' } }; }
      if (bd) return { status: 200, body: Object.assign({ inbox: 'bid-docs' }, bd) };
    }
    if (k.kind === 'own') return { status: 200, body: { ok: true, ignored: 'GrayCo\'s own e-mail to bids@ (a bid request / mailing / reply) — not a sub bid' } };   /* patch MAILQUOTE */
    if (k.kind === 'invite' || (k.kind === 'unsorted' && !k.own)) { try { bidDocsOut = await bidDocsFromEmail(mail, { exactOnly: true }); } catch (e) { bidDocsOut = { ok: false, error: s(e && e.message).slice(0, 120) }; } }   /* patch BIDPDF: a GC's documents for a bid job already on the portal → on it */
    if (k.kind === 'sub') subBidMail = true;
    else if (k.kind === 'unsorted') {
      try { const ur = await unsortedBidsMail(mail);
        /* patch BIDSFWD (owner 11/25: "yes for bids to office if CRM can't sort it"): a bids@ e-mail the CRM could not sort also goes to office@
           (the same forward as leads@'s "not a lead": never our own mail, a forward, spam / a pitch or a blocked sender; once per e-mail) */
        let fw = null; { try { fw = await leadsFwd(mail, 'bids@', 'the CRM could not sort it'); } catch (e) { fw = { forwarded: false, why: s(e && e.message).slice(0, 80) }; } }
        return { status: 200, body: Object.assign({ inbox: 'unsorted' }, ur, { officeFwd: fw }, bidDocsOut ? { bidDocs: bidDocsOut } : {}) }; }
      catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not keep this bids@ e-mail yet (' + (e && e.message) + ') — retry.' } }; }
    }
  }
  if (orderMail) {   /* patch AUTO7 */
    try { const r = await require('./_lib/fa-orders.js').fromEmail(mail); return { status: 200, body: Object.assign({ inbox: 'orders' }, r) }; }
    catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not store this order yet (' + (e && e.message) + ') — retry.' } }; }
  }
  if (subBidMail) {   /* patch EST4 */
    try { const r = await subBidFromEmail(mail); return { status: 200, body: Object.assign({ inbox: 'sub-bids' }, r) }; }
    catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not store this sub bid yet (' + (e && e.message) + ') — retry.' } }; }
  }
  if (leadMail) {
    let r0;
    try { const r = await require('./website-intake.js').fromEmail(mail); r0 = { status: 200, body: Object.assign({ inbox: 'leads' }, r) }; }
    catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not store this lead yet (' + (e && e.message) + ') — retry.' } }; }
    return fwdDropped(mail, 'leads@', r0);   /* patch ACCTMAIL2: not a lead → the office e-mail */
  }
  return fwdDropped(mail, toLeads ? 'leads@' : 'bids@', await bidPath(mail, opts));   /* patch ACCTMAIL2: not a bid opportunity / not construction → the office e-mail */
}
/* patch SUBBLOCK: the block entry when a ⛔ blocked sub sent this (its own address, or the original sender of a forward) — else null.
   GrayCo's own addresses are never a blocked sub (subblock.js). Fails open (null). */
async function blockedSender(mail){
  try { const SBK = require('./_lib/subblock.js'); let bh = await SBK.hit(mail && mail.from && mail.from.email); if (bh) return bh;
    const m2 = require('./_lib/subbids.js').unforward(mail); return m2 && m2.from ? await SBK.hit(m2.from.email) : null; } catch (e) { return null; }
}
/* patch SUBBLOCK: a ⛔ blocked sub's e-mail — kept with its files, marked, on no job, nobody told */
async function blockedSubMail(mail, inbox, bh){
  const id = 'sbk_' + itemId('blocked|' + (mail.messageId || mail.id || (mail.from.email + mail.subject + mail.date)));
  const files = [];
  for (const f of arr(mail.files)) { const st = await storeFile(f.buf, f.type, f.name); files.push({ name: f.name, type: f.type, size: f.size, ref: st.ref, stored: st.stored }); }
  const rec = { id, at: nowIso(), inbox, mark: '⛔ blocked sub', blockId: s(bh.id), from: { email: low(mail.from.email), name: s(mail.from.name) }, subject: s(mail.subject).slice(0, 240),
    text: s(mail.text).slice(0, 3000), files, skipped: arr(mail.skipped).slice(0, 20), messageId: s(mail.messageId).slice(0, 300) };
  return require('./_lib/subblock.js').keepMail(rec);
}
/* patch INVMAIL: one copy of a watched mailbox's message → the invoice detector → the invoices@ intake / receipts / 📥 Possible invoices */
async function invmailTake(mail, boxes, road, opts, kind){
  /* patch SUBBLOCK: the invoice detector never reads a ⛔ blocked sub's mail (no invoice, no receipt, no 📥 Possible invoices) —
     the mail is kept in the quiet blocked-sub log instead, nobody told */
  { const bh = await blockedSender(mail);
    if (bh) { const k = await blockedSubMail(mail, (boxes[0] || 'a GrayCo mailbox') + (road === 'history' ? ' (e-mail history copy)' : ' (mailbox copy)'), bh);
      return Object.assign({ ok: true, kept: false, invmail: 'blocked-sub', blockedSub: true, mark: '⛔ blocked sub' }, { logged: k && k.id }); } }
  const IM = require('./_lib/invmail.js');
  const via = (boxes[0] || 'a GrayCo mailbox') + (road === 'history' ? ' (e-mail history copy)' : ' (mailbox copy)');
  const r = await IM.take(mail, { boxes, road, via, storeFile, kind: kind || '', moneyDeps: extra => require('./_lib/money-box.js').moneyDeps(storeFile, Object.assign({ rerun: !!(opts && opts.rerun) }, extra || {})) });
  return Object.assign({ ok: true, kept: r.invmail !== 'ignore' && !r.ignored }, r);
}
/* RADIUS: leads farther than settings.maxMiles (default 300) from Memphis are not made */
const MEM = [35.1495, -90.0490], KV_GEO = 'gc_geo_places';
/* RADIUS2 (owner 11/9: "keep Atlanta too for hotel scanning"): areas kept even past the limit — [name, lat, lng, miles around it] */
const ALSO = [['Atlanta area', 33.7490, -84.3880, 50]];
function miles(a, b){ const R = 3958.8, r = x => x * Math.PI / 180, dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
async function placeOf(L, cache){
  const zip = s(L.zip).slice(0, 5), city = s(L.city).replace(/\b(county|parish)\b/i, '').trim(), st = s(L.state).toUpperCase().slice(0, 2);
  const key = /^\d{5}$/.test(zip) ? 'z:' + zip : (city && /^[A-Z]{2}$/.test(st) ? 'c:' + low(city) + ',' + st : (/^[A-Z]{2}$/.test(st) ? '' : ''));
  if (!key) return null;
  if (cache[key] !== undefined) return cache[key];
  const q = key[0] === 'z' ? 'postalcode=' + zip : 'city=' + encodeURIComponent(city) + '&state=' + encodeURIComponent(st);
  try { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 6000);
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&' + q, { headers: { 'User-Agent': 'PublicBidReader/1.0 (town distance lookup)' }, signal: ac.signal }); clearTimeout(tm);
    const j = r.ok ? await r.json() : []; const p = Array.isArray(j) && j[0] ? [Number(j[0].lat), Number(j[0].lon)] : null;
    cache[key] = p && isFinite(p[0]) && isFinite(p[1]) ? p : null; cache.__new = true; return cache[key];
  } catch (e) { return null; }
}
async function radiusGate(leads, settings){
  const max = settings && settings.maxMiles != null && settings.maxMiles !== '' ? Number(settings.maxMiles) : 300;
  if (!(max > 0)) return { leads: leads, dropped: [] };
  let cache = {}; try { cache = Object.assign({}, (dbReady() && await kvGet(KV_GEO)) || {}); } catch (e) {}
  const keep = [], dropped = [];
  for (const L of arr(leads).slice(0, 20)) {
    const p = await placeOf(L, cache);
    if (!p) { keep.push(L); continue; }   /* where it is cannot be told: kept */
    const d = Math.round(miles(MEM, p));
    const also = (settings && Array.isArray(settings.alsoAreas) ? settings.alsoAreas : ALSO).find(a => Array.isArray(a) && miles([Number(a[1]), Number(a[2])], p) <= Number(a[3]));
    if (also) { L.milesFromMemphis = d; L.area = s(also[0]); keep.push(L); continue; }
    if (d > max) dropped.push({ title: s(L.project_name || L.title).slice(0, 120), where: [s(L.city), s(L.state)].filter(Boolean).join(', '), miles: d }); else { L.milesFromMemphis = d; keep.push(L); }
  }
  if (cache.__new) { delete cache.__new; try { if (dbReady()) await kvPut(KV_GEO, cache); } catch (e) {} }
  return { leads: keep, dropped: dropped };
}
/* ── patch BIDFULL: everything the invitation gives (_lib/bidfull.js), the 🎯 fit score (_lib/bidfit.js) ── */
function BFL(){ return require('./_lib/bidfull.js'); }
function BFT(){ return require('./_lib/bidfit.js'); }
const KV_BFA = 'gc_bidfull_archive_';
function bfAdmin(who){ return !!(who && who.ok !== false && require('./_lib/staff-role.js').isAdminRole(who.role)); }   /* the Admin ROLE — never a name or an e-mail list */
function bfRole(items, who){ const a = bfAdmin(who); return a ? items : arr(items).map(x => BFL().forRole(x, false)); }
async function bfCensus(addr){
  if (exports._geocode) return exports._geocode(addr);
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
  try { const r = await fetch('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(addr), { headers: { Accept: 'application/json' }, signal: ac.signal });
    const j = r.ok ? await r.json() : null, m = j && j.result && arr(j.result.addressMatches)[0];
    return m && m.coordinates ? { lat: +m.coordinates.y, lng: +m.coordinates.x, matched: s(m.matchedAddress) } : null; } catch (e) { return null; } finally { clearTimeout(tm); }
}
let BF_OFFICE = null;
async function bfOffice(){ if (BF_OFFICE && BF_OFFICE.at > Date.now() - 864e5) return BF_OFFICE.p; let a = ''; try { a = require('./_lib/brand.js').companyAddress(); } catch (e) {} const p = a ? await bfCensus(a) : null; BF_OFFICE = { at: Date.now(), p }; return p; }
async function bfCtx(){
  if (exports._bfCtx) return exports._bfCtx();
  let d = {}; try { d = await require('./portal.js')._core.kvRead(['leads', 'invoices', 'companyCompliance', BFT().KEY]); } catch (e) { d = {}; }
  return BFT().ctxFrom({ leads: d.leads, invoices: d.invoices, compliance: d.companyCompliance, profile: d[BFT().KEY], now: exports._now ? exports._now() : Date.now() });
}
async function bfDeps(stored){
  let ctx = null; const fitCtx = async () => ctx || (ctx = await bfCtx());
  let E = null; try { E = await ppEnv(false); } catch (e) { E = null; }
  const planRoom = u => { try { const st = E ? PPL().siteFor(u, E) : null; return st ? { key: st.key, name: st.name, saved: !!PPL().srcOf(st, E), linkOnly: PPL().isLinkOnly(st) } : null; } catch (e) { return null; } };   /* the ⚙ 📐 Plan rooms entry + whether a login is saved (never the login) */
  return { fetch: exports._fetch || fetch, storeFile: exports._storeFile || storeFile, geocode: bfCensus, office: bfOffice, now: exports._now, stored, fitCtx, dlMs: exports._bfDlMs, planRoom };
}
/* after a plan-room login is saved / removed: each bid's sign-in links → their ⚙ 📐 Plan rooms entry again (written only when it changed) */
async function bfRooms(E){
  try { await kvCas(KV, v => { const list = arr(v); let n = 0;
    list.forEach(x => { if (!x || !x.bidFull || !arr(x.bidFull.login).length) return; x.bidFull.login.forEach(l => { const st = PPL().siteFor(s(l && l.url), E); const rm = st ? { key: st.key, name: st.name, saved: !!PPL().srcOf(st, E), linkOnly: PPL().isLinkOnly(st) } : undefined;
      if (JSON.stringify(rm || null) !== JSON.stringify(l.room || null)) { l.room = rm; n++; } }); });
    return n ? list : undefined; }); } catch (e) {}
}
/* preMatch (the same project by platform id / project # / name + agency) → upsert → the later e-mail's changes kept as history;
   a BuildingConnected invite under the fit profile's minimum → archived "Not a fit" (no alert) */
function bfUpsert(items, r){
  let pm = null; try { pm = r && r.bidFull ? BFL().preMatch(items, r) : null; } catch (e) { pm = null; }
  if (pm && pm.item) { r.bfMatchedBy = pm.how; r.id = pm.item.id; }
  const o = upsert(items, r);
  try { const a = BFL().afterUpsert(o.items, o, r, { now: exports._now }); if (a.changed) { const h = o.items.find(x => x && x.id === o.id); if (h && o.action === 'same') { h.rev = (h.rev || 1) + 1; h.updatedAt = nowIso(); o.action = 'merged'; } if (a.dueMove && !o.dueMove) o.dueMove = a.dueMove; } } catch (e) {}
  try { const rt = r.bidFull && r.bidFull.route; if (o.action === 'added' && rt && rt.show === false) { const h = o.items.find(x => x && x.id === o.id);
    if (h) { h.status = 'dismissed'; h.reason = rt.why; h.by = 'Bid fit rule'; h.dismissedBy = 'Bid fit rule'; h.dismissedAt = nowIso(); h.notFit = { why: rt.why, at: nowIso() }; o.action = 'notfit'; } } } catch (e) {}
  return o;
}
async function bfAfter(recs, results, items){
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i], res = results[i]; if (!r || !res || !res.id) continue;
    if (arr(r._bfDocs).length && res.action !== 'dismissed-repeat') { try { await ppSave(res.id, { state: 'ok', files: r._bfDocs, listed: [] }, 'Bid info (e-mail)', { title: s(r.title), via: 'e-mail' }); } catch (e) {} }
    if (res.action === 'notfit') { const it = arr(items).find(x => x && x.id === res.id); if (it) { try { await kvPut(KV_BFA + res.id, it); } catch (e) {} } }   /* archived, never purged: the whole item, for ↩ Restore */
  }
  /* the bid's documents behind a plan site with a login saved in ⚙ 📐 Plan rooms → the server's plan pickup signs in and fetches them
     (a new lead whose plan links already map there is picked up by planRoomAuto; this takes the rest and every addendum / update) */
  try {
    const E = await ppEnv(false), ids = [];
    for (let i = 0; i < recs.length; i++) {
      const res = results[i]; if (!res || !res.id || !/^(added|merged|addendum)$/.test(s(res.action))) continue;
      const it = arr(items).find(x => x && x.id === res.id); if (!it || it.status === 'dismissed' || !it.bidFull) continue;
      const so = PPL().siteOfLinks(arr(it.bidFull.login).map(l => s(l && l.url)), E); if (!so || PPL().isLinkOnly(so.site) || !PPL().srcOf(so.site, E)) continue;
      if (res.action === 'added') { const pl = ppSiteOf(Object.assign({}, it, { bidFull: null }), E); if (pl && pl.key === so.site.key && PPL().srcOf(pl, E)) continue; }
      ids.push(it.id);
    }
    if (ids.length) {
      const by = 'Bid info (saved plan-room login)';
      if (exports._bfPick) await exports._bfPick(ids, { by });
      else if (!(await handOff(JSON.stringify({ type: 'planpick.run', ids: ids.slice(0, 40), by })))) await planPickRun(ids.slice(0, 3), { by, budgetMs: 20000 });
    }
  } catch (e) {}
}
/* GET ?bidfull=1&id=… (Admins: the plan-site links + the full e-mail) · GET ?bidfull=1&notfit=1 (the archived "Not a fit" list)
   POST ?bidfull=1 { op: 'restore', id } (any staff) · { op: 'rescore' } (Admins, after the 🎯 profile is saved) */
async function bfApi(event, qs, who, C){
  if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
  if (event.httpMethod === 'GET' && qs.notfit) {
    const items = arr(await kvGet(KV)).filter(x => x && x.notFit && x.status === 'dismissed');
    return J(200, { ok: true, items: items.slice(-300).reverse().map(x => BFL().forRole({ id: x.id, title: x.title, source: x.source, city: x.city, state: x.state, bidDue: x.bidDue, gc: x.gc, owner: x.owner, estValue: x.estValue, why: x.notFit.why, at: x.notFit.at, stub: !!x.stub, fit: x.bidFull && x.bidFull.fit ? { score: x.bidFull.fit.score, label: x.bidFull.fit.label } : null }, bfAdmin(who))) }, C);
  }
  if (event.httpMethod === 'GET' && qs.id) {
    if (!bfAdmin(who)) return J(403, { error: 'Only an Admin opens plan-site links from the CRM — ask an admin.' }, C);
    const it = arr(await kvGet(KV)).find(x => x && x.id === s(qs.id)) || await kvGet(KV_BFA + s(qs.id));
    if (!it) return J(404, { error: 'No such bid lead.' }, C);
    const bf = it.bidFull || {};
    return J(200, { ok: true, id: it.id, login: arr(bf.login), submitLink: s(bf.f && bf.f.submitLink && bf.f.submitLink.v), rawRef: s(it.rawRef), plansLinks: arr(it.plansLinks) }, C);
  }
  if (event.httpMethod !== 'POST') return J(405, { error: 'GET or POST.' }, C);
  let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
  if (b.op === 'restore') {
    const id = s(b.id); let ok = false; const arch = await kvGet(KV_BFA + id).catch(() => null);
    await kvCas(KV, v => { const list = arr(v), i = list.findIndex(x => x && x.id === id); if (i < 0 || !list[i].notFit) return undefined;
      const it = list[i].stub && arch ? Object.assign({}, arch) : list[i];
      it.status = it.leadId ? 'imported' : 'new'; it.reason = ''; it.restoredBy = who.email; it.restoredAt = nowIso(); it.notFitWas = it.notFit; delete it.notFit; delete it.dismissedBy; delete it.stub;
      it.rev = (it.rev || 1) + 1; it.updatedAt = nowIso(); list[i] = it; ok = true; return list; });
    return J(ok ? 200 : 404, ok ? { ok: true, id } : { error: 'Not on the "Not a fit" list.' }, C);
  }
  if (b.op === 'rescore') {
    if (!bfAdmin(who)) return J(403, { error: 'Only an Admin changes the 🎯 Bid fit profile.' }, C);
    const ctx = await bfCtx(); let n = 0;
    await kvCas(KV, v => { const list = arr(v); n = 0; list.forEach(x => { if (x && x.bidFull && !x.stub && (x.status === 'new' || x.status === 'imported')) { try { x.bidFull.fit = BFT().score(BFL().fitInput(x, x.bidFull), ctx); n++; } catch (e) {} } }); return n ? list : undefined; });
    return J(200, { ok: true, rescored: n }, C);
  }
  return J(400, { error: 'Unknown action.' }, C);
}
/*LEADPASTE*/ async function bidPath(mail, opts){
  opts = opts || {};
  const links = linksOf(mail), hint = sourceHint(mail, links);
  const ai = await extract(mail, links, hint, opts.inline ? 18000 : 0);
  const pdfs = mail.files.filter(f => f.type === 'application/pdf').length;
  const envMail = EW.test(mail.subject + ' ' + mail.text.slice(0, 4000)) && (BID_WORDS.test(mail.subject + ' ' + mail.text.slice(0, 4000)) || !!hint);   /* patch LEADBOTH: an abatement / mold bid is never thrown away */
  if (ai.ok && (low(ai.kind) === 'not_a_lead' || !ai.leads.length) && !pdfs && !envMail) return { status: 200, body: { ok: true, ignored: 'not a bid opportunity' } };
  /* patch BIDFILTER: a bid NOTICE (a public solicitation / a bid board telling of new projects) is held to the same construction
     gate as the public bid watcher; a GC's own invitation to bid (invitation, gc_direct, addendum …) is always construction */
  if (ai.ok) { const g = noticeGate(ai, dbReady() ? await kvGet(KV_SET).catch(() => null) : null); if (g.dropped) { ai.leads = g.leads; if (!ai.leads.length && !envMail) return { status: 200, body: { ok: true, ignored: 'not construction work', skipped: g.dropped } }; } }
  /*RADIUS*/ if (ai.ok && ai.leads.length) { const rg = await radiusGate(ai.leads, dbReady() ? await kvGet(KV_SET).catch(() => null) : null); if (rg.dropped.length) { ai.leads = rg.leads; if (!ai.leads.length) return { status: 200, body: { ok: true, ignored: 'too far from Memphis', skipped: rg.dropped } }; } }
  if (!ai.ok && !pdfs && !hint && !envMail && !BID_WORDS.test(mail.subject + ' ' + mail.text.slice(0, 2000))) return { status: 200, body: { ok: true, ignored: 'not a bid opportunity (not read by the AI)' } };
  /* the files, then the e-mail itself as a text document */
  const stored = [];
  for (const f of mail.files) { const st = await storeFile(f.buf, f.type, f.name); stored.push({ ref: st.ref, hash: st.hash, name: f.name, type: f.type, size: f.size, stored: st.stored, kind: fileKind(f.name) }); }
  let pj = []; try { pj = await DL().projectLinks(mail, { fetch: exports._fetch || fetch, budgetMs: opts.inline ? 5000 : 15000 }); } catch (e) { pj = []; }   /* patch LEADSRCPR */
  const raw = await storeFile(Buffer.from(rawText(mail, pj), 'utf8'), 'text/plain', 'email.txt');
  const recs = recordsFrom(mail, ai, links, hint, stored, raw.ref, pj);
  try { await BFL().build(mail, recs, await bfDeps(stored)); } catch (e) {}   /* patch BIDFULL: everything the invitation gives → rec.bidFull */
  const results = []; let stored2 = [];
  try {
    await kvCas(KV, v => { let items = arr(v); results.length = 0; recs.forEach(r => { const o = bfUpsert(items, r); items = o.items; results.push({ action: o.action, id: o.id, title: r.title, sooner: o.sooner, prNew: o.prNew, dueMove: o.dueMove }); });   /* patch BIDMERGE: + sooner · DUEFIX: + dueMove */ stored2 = items; return items; });
  } catch (e) { return { status: 503, body: { ok: false, error: 'GrayCo could not store this yet (' + (e && e.message) + ') — retry.' } }; }
  try { await bfAfter(recs, results, stored2); } catch (e) {}   /* patch BIDFULL */
  const after = await afterStore(results, stored2, { group: true, quiet: !!(opts && opts.quiet), released: !!(opts && opts.mgRelease) });
  /* the same e-mail again: its own new leads are there, but the server may have stopped before anyone was told (each lead is told once, bid-alerts.js claims it) */
  if (!(opts && opts.quiet) && !(after.alerts && !after.alerts.error)) {
    const own = stored2.filter(x => x && results.some(r => r.id === x.id) && x.status === 'new' && arr(x.emailIds)[0] === s(mail.id) && s(mail.id) && Date.now() - Date.parse(x.receivedAt || 0) < 864e5);
    if (own.length) { try { after.alerts = await alertsApi().notifyNew(own, { group: true, again: true, released: !!(opts && opts.mgRelease) }); } catch (e) { return { status: 503, body: { ok: false, error: 'the lead is kept, but its people could not be told yet (' + s(e && e.message) + ') — retry.' } }; } }
  }
    /* patch CRMINBOX: quiet = filed from crm@ */   /* one e-mail → one alert, listing every new lead it brought */
  let plans = null; try { plans = await planPickMail(mail, results); } catch (e) { plans = { error: s(e && e.message).slice(0, 160) }; }   /* patch PLANPICK: a plan-room e-mail's plan links → the lead */
  return { status: 200, body: { ok: true, leads: results, read: ai.ok, files: stored.length, skipped: mail.skipped, portal: after.portal, alerts: after.alerts, sooner: after.sooner, plans: plans || undefined } };   /* patch BIDMERGE: + sooner */
}

/* ── after the inbox changed: the bid portal draft and the admins' alert (LD2, LA) ─
   results: [{action, id}] from upsert(); items: the list as stored; opt.group: the new ones came in one
   e-mail (one message lists them all; else one message per new lead). Never throws: the e-mail or the
   watcher run is already safe in the inbox; a draft that fails is queued, an alert that fails is retried. */
function portalApi(){ return require('./_lib/bid-portal.js').make({ env, s, low, arr, nowIso, sbUrl, svcH, kvCas, kvGet }); }
function alertsApi(){ return require('./_lib/bid-alerts.js').make({ env, s, low, arr, nowIso, sb, kvCas, kvGet, webPush: exports._webPush, now: exports._now, estimatorOf: () => estimatorOf() }); }
async function afterStore(results, items, opt){
  const out = { portal: [], alerts: null };
  const byId = {}; arr(items).forEach(x => { if (x && x.id) byId[x.id] = x; });
  const touched = []; const seen = {};
  arr(results).forEach(r => { if (r && /^(added|merged|addendum)$/.test(r.action) && byId[r.id] && !seen[r.id]) { seen[r.id] = 1; touched.push({ it: byId[r.id], action: r.action, prNew: !!r.prNew }); } });
  if (!touched.length) return out;
  /* patch LEADS: plans that are a plain public file link (a PDF / ZIP / drawing) are stored in the CRM too;
     a link that needs a login or is a web page stays a link (always kept on the lead) */
  try { await fetchPlans(touched.map(t => t.it)); } catch (e) {}
  /* patch DLFIX-DRIVE (owner 12/16: "the google drive links we get should be sent to admin to make public"): a Drive link in the e-mail that
     anyone-with-the-link can't open → ONE 🔗 ✅ Approvals / 🔔 card per link for the admin + office roles (no text, no e-mail); ≤ 4 s here */
  try { const DPUB = require('./_lib/drivepublic.js'), dl = touched.filter(t => arr(t.it.plansLinks).some(l => l && DPUB.isDrive(l.url)));
    if (dl.length) await Promise.race([Promise.all(dl.slice(0, 5).map(t => DPUB.queue(arr(t.it.plansLinks), { where: s(t.it.title), jobId: s(t.it.id), by: 'bid inbox' }))), new Promise(r => setTimeout(r, 4000))]); } catch (e) {}
  /* patch PLANROOM: a new lead from a PUBLIC plan room (MR plan room, RKA, Barge — ReproConnect) gets its project page read once
     (the pre-bid, questions deadline, scope, bonds / insurance …), rate-limited; anything else waits for a person's ↻ */
  try { out.planRoom = await planRoomAuto(touched.filter(t => t.action === 'added' || t.prNew).map(t => t.it));   /* patch LEADSRCPR: + a lead whose plan-room page just arrived */ } catch (e) { out.planRoom = { error: s(e && e.message) }; }
  /* patch BIDPOST (owner 11/12: "make it where I have to put jobs into the bid portal, nothing goes automatic"): a new lead no
     longer becomes a bid portal draft by itself. A person posts it (CRM: 📢 Put on bid portal). BID_PORTAL_AUTO=1 brings the old way back. */
  const BP = portalApi();
  const marks = {};
  if (env('BID_PORTAL_AUTO') === '1') for (const t of touched) {
    try {
      const r = await BP.draft(t.it);
      out.portal.push({ id: t.it.id, state: r.state, jobId: r.jobId });
      if (r.state && r.state !== 'skipped' && r.state !== 'off') marks[t.it.id] = { jobId: r.jobId, state: r.state === 'updated' || r.state === 'unchanged' ? ((t.it.portal && t.it.portal.state) || 'draft') : r.state, at: nowIso(), why: s(r.why).slice(0, 200) };
    } catch (e) { out.portal.push({ id: t.it.id, state: 'error', why: s(e && e.message) }); }
  }
  if (Object.keys(marks).length) {
    try { await kvCas(KV, v => { const list = arr(v); let ch = false; list.forEach(x => { if (x && marks[x.id]) { x.portal = Object.assign({}, x.portal || {}, marks[x.id]); ch = true; } }); return ch ? list : undefined; }); } catch (e) {}
  }
  /* LA: commercial / government / bid-board bids go to the Senior Estimator (EST4: the Estimator role / Leads ⚙), unless assigned */
  const added = touched.filter(t => t.action === 'added').map(t => t.it);
  try {
    const est = await estimatorOf();
    const mine = added.filter(it => !it.pm && !it.estimator && est.email && isCommercial(it) && !require('./_lib/lead-roles.js').insProgram(it));   /* LEADROUTE2: an insurance program bid → the Senior Insurance PM below */
    if (mine.length) {
      const ids = {}, hl = {}, at = nowIso();
      mine.forEach(it => { ids[it.id] = 1; const h = holdPick(it, { field: 'estimator', name: est.name, email: est.email, label: 'Senior Estimator', k: 'bid', why: 'commercial / government bid → the lead estimator (suggested — an Owner assigns it; nobody by 48 h → the Lead Estimator role)', autoEst: !!(est.found && !est.ambiguous && !est.none) }); if (h) { hl[it.id] = h; it.hold = h; it.leadRole = 'bid'; } });   /* LEADSADM (owner 12/9): only suggested — an Owner assigns it (text or CRM) */
      await kvCas(KV, v => { const list = arr(v); let ch = false; list.forEach(x => { if (x && ids[x.id] && !x.estimator) { if (hl[x.id] && !x.hold) { x.hold = hl[x.id]; x.leadRole = 'bid'; ch = true; } } }); return ch ? list : undefined; });   /* LEADSADM: never assigned here */
      out.estimator = { name: est.name, email: est.email, n: mine.length, held: Object.keys(hl).length };
    }
  } catch (e) { out.estimator = { error: s(e && e.message) }; }
  /* patch HOT2 (owner 10/22): the other lead roles, by type (Admin → 👥 Team roles; _lib/lead-roles.js) — insurance /
     restoration → the Senior Insurance PM, roofing → the Senior Roofing PM; a commercial ROOFING bid stays the Senior
     Estimator's and gets the Senior Roofing PM as a second person (coAssignees: the alerts and due reminders too).
     A role not set, or its person turned off → nobody (an admin assigns it). */
  try {
    const LR = require('./_lib/lead-roles.js');
    const team = await kvGet(LR.TEAM_KEY), users = arr(await kvGet('users')), at = nowIso(), set = {};
    const roofer = LR.holder('roofing', team, users);
    added.forEach(it => {
      if (!it) return;
      if (!it) return;
      const k = LR.classify(it, isCommercial);
      if (!it.pm && !it.estimator && !it.hold && (k === 'insurance' || k === 'roofing')) {
        const h = LR.holder(k, team, users);
        const hd = h ? holdPick(it, { field: 'pm', name: h.name, email: h.email, label: h.label, k, why: (k === 'insurance' ? 'insurance / restoration' : 'roofing') + ' lead → the ' + h.label }) : null;   /* patch LEADHOLD */
        if (hd) { Object.assign(it, { hold: hd, leadRole: k }); set[it.id] = it; }   /* LEADSADM (owner 12/9): only suggested — never assigned here */
      }
      /* the Senior Roofing PM as the second person: a commercial roofing bid, a storm / water lead about a roof */
      const prim = low(it.pmEmail || it.estimatorEmail);
      if (false && LR.coRole(it, k) === 'roofing' && roofer && roofer.email !== prim && !arr(it.coAssignees).some(c => c && low(c.email) === roofer.email)) {   /* patch NOAUTO2: nobody is added by himself — not a second person either */
        it.coAssignees = arr(it.coAssignees).concat([{ name: roofer.name, email: roofer.email, role: 'roofing', label: roofer.label, at }]); set[it.id] = it;
      }
    });
    if (Object.keys(set).length) {
      await kvCas(KV, v => { const list = arr(v); let ch = false; list.forEach(x => { const y = x && set[x.id]; if (!y) return;
        if (y.coAssignees && !arr(x.coAssignees).length) { x.coAssignees = y.coAssignees; ch = true; }
        if (y.hold && !x.hold && !x.pm && !x.estimator) { x.hold = y.hold; x.leadRole = y.leadRole; ch = true; }   /* patch LEADHOLD */
        });   /* LEADSADM: the lead roles never assign (only the suggestion above) */
        return ch ? list : undefined; });
      out.leadRoles = { n: Object.keys(set).length };
    }
  } catch (e) { out.leadRoles = { error: s(e && e.message) }; }
  /* patch BIDAUTO (owner 11/23: "all these jobs shouldn't be on bid portal only if we put them on there"): the old patch SYS step that
     opened every estimator lead's draft as a PRIVATE bid job by itself is gone for good (whatever BID_PORTAL_AUTO says). A draft (when
     BID_PORTAL_AUTO=1 makes one) stays a hidden draft — never shown to subs, never "On bid portal" — until a person puts it on. */
  /* patch GCINVITE: plans that just came for a lead that is already Priority 8–10 → read now (autotakeoff.js startNow; else the 10-minute run) */
  try { const pl = touched.filter(t => t.action !== 'added' && arr(t.it.files).length).slice(0, 5); if (pl.length) out.takeoff = await require('./_lib/autotakeoff.js').startNow(null, { ids: pl.map(t => t.it.id) }); } catch (e) { out.takeoff = { error: s(e && e.message) }; }
  try { out.alerts = opt && opt.quiet ? { skipped: 'filed from crm@' } : await alertsApi().notifyNew(added, { group: !!(opt && opt.group), released: !!(opt && opt.released), first: !!(opt && opt.first) }); } catch (e) { out.alerts = { error: s(e && e.message) }; }
  /* patch BIDMERGE: another trade / GC for a project we have is quiet; only an earlier bid due than the project had sends one short note */
  const soon = arr(results).filter(r => r && r.sooner && r.action !== 'added' && byId[r.id] && byId[r.id].status !== 'dismissed');
  if (soon.length) { try { out.sooner = await alertsApi().notifySooner(soon.map(r => Object.assign({}, byId[r.id], { dueWas: r.sooner.from }))); } catch (e) { out.sooner = { error: s(e && e.message) }; } }
  /* patch DUEFIX: a new addendum moved the bid due date (never silently): the same short note to the lead's people (once per item and date) */
  const moved = arr(results).filter(r => r && r.dueMove && !(r.sooner) && byId[r.id] && byId[r.id].status !== 'dismissed');
  if (moved.length) { try { out.dueMoved = await alertsApi().notifySooner(moved.map(r => Object.assign({}, byId[r.id], { dueWas: r.dueMove.from, dueWhy: r.dueMove.why + (r.dueMove.manual ? ' — it replaces the date a person set; check it' : '') }))); } catch (e) { out.dueMoved = { error: s(e && e.message) }; } }
  return out;
}
const PLAN_FILE_RE = /\.(pdf|zip|dwg|dxf|png|jpe?g|tiff?|docx?|xlsx?)(\?|#|$)/i, PLAN_MAX = 25 * 1024 * 1024;
async function fetchPlans(items){
  if (env('PLANS_FETCH') === '0') return { stored: 0 };
  let stored = 0; const changes = {};
  for (const it of arr(items)) {
    if (!it || !it.id) continue;
    const have = {}; arr(it.files).forEach(f => { if (f && f.fromUrl) have[f.fromUrl] = 1; });
    const links = arr(it.plansLinks).filter(l => l && /^https:\/\//.test(s(l.url)) && PLAN_FILE_RE.test(s(l.url).split('?')[0] + '?') && !have[s(l.url)] && !l.stored && !l.why).slice(0, 3);
    for (const l of links) {
      const res = { url: s(l.url) };
      try {
        const ctl = typeof AbortController === 'function' ? new AbortController() : null; const tm = ctl ? setTimeout(() => ctl.abort(), 20000) : null;
        const r = await fetch(res.url, { headers: { 'User-Agent': 'PublicBidReader/1.0 (reads public bid notices once a day; read-only)' }, redirect: 'follow', signal: ctl ? ctl.signal : undefined });
        if (tm) clearTimeout(tm);
        const type = low(r.headers.get('content-type') || '').split(';')[0], len = +(r.headers.get('content-length') || 0);
        if (!r.ok) res.why = 'the link answered ' + r.status;
        else if (/text\/html/.test(type)) res.why = 'the link is a web page (a sign-in may be needed) — open it from the CRM';
        else if (len > PLAN_MAX) res.why = 'over 25 MB — open it from the link';
        else {
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > PLAN_MAX) res.why = 'over 25 MB — open it from the link';
          else {
            const name = decodeURIComponent(s(res.url).split('?')[0].split('/').pop() || 'plans.pdf').slice(0, 120);
            const f = await storeFile(buf, type || EXT_TYPES[low(name.split('.').pop())] || 'application/octet-stream', name);
            if (f.stored) { res.file = { name, size: buf.length, type: type || 'application/pdf', ref: f.ref, hash: f.hash, kind: 'plans', fromUrl: res.url, at: nowIso() }; stored++; }
            else res.why = 'could not be stored (' + s(f.why) + ')';
          }
        }
      } catch (e) { res.why = 'the link could not be reached'; }
      (changes[it.id] = changes[it.id] || []).push(res);
      if (res.file) { it.files = arr(it.files).concat([res.file]); }
      l.stored = !!res.file; if (res.why) l.why = res.why;
    }
  }
  if (Object.keys(changes).length) {
    await kvCas(KV, v => { const list = arr(v); let ch = false; list.forEach(x => { const c = x && changes[x.id]; if (!c) return; c.forEach(res => {
      if (res.file && !arr(x.files).some(f => f && f.fromUrl === res.url)) { x.files = arr(x.files).concat([res.file]); ch = true; }
      arr(x.plansLinks).forEach(l => { if (l && s(l.url) === res.url) { l.stored = !!res.file; if (res.why) l.why = res.why; ch = true; } });
    }); }); return ch ? list : undefined; });
  }
  return { stored, changes };
}
/* LA: what counts as a commercial bid (Senior Estimator): commercial (large and small), government, and anything
   from a bid board / planroom (BuildingConnected, PlanHub, A&B, RKA, ConstructConnect, the public bid sites) */
function isCommercial(it){
  if (!it || /^(referral|partner)$/.test(s(it.origin))) return false;   /* patch HOT2: homeowner leads never */
  if (it.websiteLead || s(it.origin) === 'website') return /^(commercial|government)$/.test(low(it.type));   /* the website's "Commercial bid inquiry" form is a bid */
  if (/resid|home|insur|storm|claim|mitig/i.test(s(it.type))) return false;
  return /^(commercial|government)$/.test(low(it.type)) || /buildingconnected|building connected|planhub|plan hub|planroom|constructconnect|dodge|isqft|government|county|city of|state of|mscs|mscaa|mlgw|stream|osp|sam\.gov|\bsam\b|bid ?board|procurement/i.test(s(it.source))
    || /^(watch|api|email|partner-bid)$/.test(s(it.origin));   /* patch HOT2: every bid source — bid e-mail (bids@ / leads@ bid path), public boards, the BuildingConnected API, SAM.gov, partner bids */
}
/* patch HOT2 (lead roles): one stored Lead Inbox item, routed by its type — for the paths that file a lead without
   afterStore (website-intake fileLead: website forms, missed calls, referrals; the partner API's leads). Only a lead
   nobody is on; a role nobody holds routes nothing. → the fields set, or null */
/* patch LEADHOLD (owner 10/28): a lead the routing gave to someone waits for an admin for the rest of the work day
   (_lib/lead-hold.js) — the hold to store, or null (assign now: emergency / mitigation, a bid due soon, a PM's own,
   an admin's own, LEAD_HOLD=0) */
/* LEADSADM (owner 12/9: "All leads go through admin and they assign them from the lead text or CRM"): the pick is only a SUGGESTION
   (_lib/leadsadm.js: hold state 'held', adminOnly, no deadline) — emergencies, bids due soon and LEAD_HOLD=0 included; nothing here
   assigns. A lead that already has a person (a PM's own, an admin's) is never routed at all (the callers skip it). */
function holdPick(it, pick){
  if (!pick || !s(pick.name)) return null;
  if (it && it.hold && it.hold.state) return null;
  const now = typeof exports._now === 'function' ? exports._now() : Date.now(), LA = require('./_lib/leadsadm.js');
  if (pick.autoEst && pick.field === 'estimator') return LA.estHold(pick, now, pick.why, require('./_lib/lead-hold.js').autoDue(it, now));   /* the one exception: the lead estimator — patch AUTOASG: 24 h after it came in, then 5 PM that work day */
  return LA.suggestion(pick, now, pick.why);
}
/* the 10-minute run (bid-alerts.js): held Lead Inbox items whose deadline passed go to the suggested person (+ the
   normal "assigned to you" notice); an item a person handled in the CRM meanwhile is let go; a CRM-only held lead
   (no inbox item) gets its notice here and the CRM writes the assignment. crmLeads = gc_kv "leads" (read only). */
async function releaseHolds(crmLeads){
  const LH = require('./_lib/lead-hold.js'), now = typeof exports._now === 'function' ? exports._now() : Date.now();
  const out = { assigned: [], dropped: 0, notified: 0, crmOnly: 0 };
  try { out.vet = await require('./_lib/leadvet.js').sweep(crmLeads); } catch (e) { out.vet = { error: s(e && e.message) }; }   /* patch LEADVET: did the first texts arrive, who did not answer in 24 hours */
  const plan = LH.dueItems(arr(await kvGet(KV)), crmLeads, now);
  /* patch AUTOPANEL: "5 PM lead auto-assign" (default OFF) — a held lead stays "Suggested" until an admin acts; an admin's own
     approve / reassign in the CRM (plan.drop) is still carried over */
  { const LA = require('./_lib/leadsadm.js'), n0 = plan.assign.length + plan.crmOnly.length;   /* LEADSADM (owner 12/9): a suggestion is never released by the clock — an Owner assigns; */
    plan.assign = plan.assign.filter(it => LA.autoOk(it.hold)); plan.crmOnly = plan.crmOnly.filter(l => LA.autoOk(l.hold));   /* the one exception: a commercial lead the lead estimator gets at 5 PM */
    if (n0 > plan.assign.length + plan.crmOnly.length) out.adminOnly = n0 - plan.assign.length - plan.crmOnly.length; }
  if ((plan.assign.length || plan.crmOnly.length) && !(await require('./_lib/automations.js').isOn('lead_auto_assign'))) {
    out.held = await require('./_lib/automations.js').held('lead_auto_assign', plan.assign.length + plan.crmOnly.length, plan.assign.concat(plan.crmOnly).map(x => s(x.title || x.name || x.id)).slice(0, 3));
    plan.assign = []; plan.crmOnly = [];
  }
  if (plan.assign.length || plan.drop.length) {
    const want = {}, drop = {}; plan.assign.forEach(it => { want[it.id] = 1; }); plan.drop.forEach(d => { drop[d.id] = d; });
    await kvCas(KV, v => { const list = arr(v); let ch = false; out.assigned = [];
      list.forEach(x => {
        if (!x || !x.hold || x.hold.state !== 'held') return;
        if (drop[x.id]) { const c = drop[x.id].crm; x.hold = Object.assign({}, x.hold, { state: c && c.hold && /^(approved|auto)$/.test(s(c.hold.state)) && LH.assignee(c) && low(LH.assignee(c)) === low(x.hold.name) ? c.hold.state : 'manual', doneAt: nowIso(), why: drop[x.id].why });
          if (c && !x.pm && !x.estimator && LH.assignee(c)) { if (c.estimator) { x.estimator = s(c.estimator); x.estimatorEmail = low(c.estimatorEmail); } else { x.pm = s(c.pm || c.apm); x.pmEmail = low(c.pmEmail); } x.assignedBy = s(c.assignedBy) || 'CRM'; x.assignedAt = s(c.assignedAt) || nowIso(); }
          if (x.hold.state === 'auto') out.assigned.push(Object.assign({}, x));   /* the CRM released it itself: the notice still goes from here (once) */
          x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); ch = true; return; }
        if (want[x.id] && !LH.assignee(x) && LH.dueAt(x) <= now) {   /* patch AUTOASG: dueAt (24 h, then 5 PM) */ const LW0 = require('./_lib/lead-watch.js'), xl = Object.assign({}, x.leadExtra, x);
          if (LW0.lsaUnmarked(xl)) return;   /* patch LEADMAKE: a Google LSA lead waits for 👍 / 👎 */
          Object.assign(x, LH.releaseFields(x, 'auto', '', now)); if (x.status === 'new') x.status = 'imported';
          if (x.hold.field !== 'estimator' && LW0.isCustomer(xl)) x.lwSent = { at: new Date(now).toISOString(), to: s(x.pm), how: 'hold' };   /* patch LEADMAKE: sent to the PM — not a lead until a person makes it one */ x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); out.assigned.push(Object.assign({}, x)); ch = true; }
      });
      return ch ? list : undefined; });
    out.dropped = plan.drop.length;
  }
  const A = alertsApi();
  for (const x of out.assigned) { try { const r = await A.notifyAssigned(Object.assign({}, x, { id: s(x.leadId) || ('LEADIN-' + s(x.id).replace(/^LI-/, '')) }), { by: 'auto' }); if (r && r.sent) out.notified++; } catch (e) {} }
  for (const l of plan.crmOnly) { try { const r = await A.notifyAssigned(Object.assign({}, l, LH.releaseFields(l, 'auto', '', now)), { by: 'auto' }); out.crmOnly++; if (r && r.sent) out.notified++; } catch (e) {} }
  out.assigned = out.assigned.map(x => ({ id: x.id, to: s(x.pm || x.estimator) }));
  try { out.dflt = await defaultAssign(crmLeads); } catch (e) { out.dflt = { error: s(e && e.message) }; }   /* patch LEADWATCH */
  try { out.roleRules = await roleRules(crmLeads); } catch (e) { out.roleRules = { error: s(e && e.message) }; }   /* PMTEXTONLY (owner 12/18): the only automatic assignments — by role (before the queue: a filled Lead Estimator role takes the 48 h lead) */
  try { out.leadQueue = await require('./_lib/leadqueue.js').sweep(lqDeps(crmLeads)); } catch (e) { out.leadQueue = { error: s(e && e.message) }; }   /* patch LEADQUEUE: office at 2 business hours, then 🙋 Unclaimed leads (PMTEXTONLY: open to everyone at 48 h) */
  /* PMTEXTONLY: the old TEXTRULES 2 head-estimator rule (auto48: estimator → Owner 1 → an admin) no longer runs — roleRules' C replaces it */
  return out;
}
/* PMTEXTONLY (owner 12/18): the only automatic lead assignments — _lib/roleassign.js (A: a mitigation lead → the Mitigation Manager role
   at once · B: an insurance claim / TPA lead nobody has at 2 h → the Lead Insurance PM role · C: any lead nobody has at 48 h → the Lead
   Estimator role). A role nobody holds → nobody (the lead stays in 🙋 Unclaimed; at 48 h it opens to everyone there). The holder gets
   ONE text (smsalert.ruleText) and a 🔔. onlyId: one new lead (routeLead — rule A when it is filed). Netlify LEAD_ROLE_RULES=0 → off. */
async function roleRules(crmLeads, onlyId){
  if (env('LEAD_ROLE_RULES') === '0') return { off: true };
  const RA = require('./_lib/roleassign.js'), now = typeof exports._now === 'function' ? exports._now() : Date.now();
  let ladder = null; try { ladder = await emergLadder(crmLeads, onlyId ? { only: onlyId } : null); } catch (e) { ladder = { error: s(e && e.message) }; }   /* PMTEXTONLY: the emergency chain of command (VETTED emergencies only — emergladder.canStartEmergency) */
  let inChain = {}; try { inChain = (await kvGet(require('./_lib/emergladder.js').KEY)) || {}; } catch (e) { inChain = {}; }
  let due = RA.due(arr(await kvGet(KV)), arr(crmLeads), now).filter(d => !(inChain && typeof inChain === 'object' && inChain[s(d.it.id)]));   /* a lead the emergency chain has: not A / B / C */
  if (onlyId) due = due.filter(d => s(d.it.id) === s(onlyId) && d.rules[0] === 'mit');
  if (!due.length) return ladder ? { assigned: 0, ladder } : { assigned: 0 };
  const SA = require('./_lib/smsalert.js'), LR = require('./_lib/lead-roles.js'); let pp = {}; try { pp = await SA._D.people(); } catch (e) { pp = {}; }
  let team = null; try { team = await kvGet(LR.TEAM_KEY); } catch (e) { team = null; }
  let users = arr(pp.users); try { const u2 = arr(await kvGet('users')); u2.forEach(u => { if (u && /@/.test(s(u.email)) && !users.some(x => low(x.email) === low(u.email))) users = users.concat([u]); }); } catch (e) {}
  let est = {}; if (due.some(d => d.rules.indexOf('est') >= 0)) { try { est = await estimatorOf(); } catch (e) { est = {}; } }
  const cx = { users, team, est }, H = {}; ['mit', 'ins', 'est'].forEach(r => { H[r] = RA.holder(r, cx); });
  const pick = {}, empty = {}; due.forEach(d => { const r = d.rules.find(x => H[x]); if (r) pick[d.it.id] = r; else d.rules.forEach(x => { empty[x] = (empty[x] || 0) + 1; }); });
  const done = [];
  if (Object.keys(pick).length) await kvCas(KV, v => { const list = arr(v), idx = {}; done.length = 0; arr(crmLeads).forEach(l => { if (l && l.inboxId) idx[s(l.inboxId)] = l; });
    list.forEach(x => { const r = x && pick[x.id]; if (!r || RA.rulesFor(x, idx[s(x.id)], now).indexOf(r) < 0) return;   /* recomputed on every retry: a person who took it meanwhile wins */
      Object.assign(x, RA.fields(x, r, H[r], now)); x.rev = (x.rev || 1) + 1; x.updatedAt = new Date(now).toISOString(); done.push({ x: JSON.parse(JSON.stringify(x)), r }); });
    return done.length ? list : undefined; });
  const ST = require('./_lib/stafftext.js'), out = { assigned: done.length, texted: 0, held: 0, ids: [], empty };
  for (const d of done) {
    const id = s(d.x.leadId) || ('LEADIN-' + s(d.x.id).replace(/^LI-/, '')), h = H[d.r], R = RA.RULES[d.r];
    out.ids.push({ id: d.x.id, rule: d.r, to: R.label });
    try { await ST.bell([h.email], { kind: 'a_assigned', key: 'rule:' + d.r + ':' + id, title: '👤 ' + R.head + ': ' + (s(d.x.title) || 'new lead').slice(0, 90), body: R.by + ' (' + R.label + ').', link: '#leads&lead=' + encodeURIComponent(id) }); } catch (e) {}
    try { const t = await SA.ruleText(h, d.x.id, d.x, d.r); if (t && t.sent) out.texted++; if (t && t.skipped && arr(t.skipped.held).length) out.held++; } catch (e) {}
  }
  if (ladder) out.ladder = ladder;
  return out;
}
/* PMTEXTONLY (owner 12/18): the emergency chain of command's I/O (_lib/emergladder.js) — by role: the Mitigation Manager, the Lead
   Insurance PM, the Foreman, Admin (Owner 1 / Owner 2), the office (FYI, day), everyone ON CALL (gc_kv gc_emerg_oncall); the settings
   (gc_kv gc_emerg_cfg: the approved TPAs, LSA emergency screening); texts (smsalert.emergText), voice calls (smsalert.emergCall) */
function elDeps(crmLeads, items){
  const SA = require('./_lib/smsalert.js'); let ppC = null; const pp = async () => { if (!ppC) { try { ppC = await SA._D.people(); } catch (e) { ppC = {}; } } return ppC; };
  return { kvGet: k => kvGet(k), kvCas: (k, f) => kvCas(k, f), inboxCas: f => kvCas(KV, f), now: () => (typeof exports._now === 'function' ? exports._now() : Date.now()),
    items: arr(items), crmLeads: arr(crmLeads), item: async id => arr(await kvGet(KV)).find(x => x && s(x.id) === s(id)) || null,
    nameOfEmail: async e => { const u = arr((await pp()).users).find(x => low(x.email) === low(e)); return u ? s(u.name) : ''; },
    who: null,
    holders: async () => { const P = await pp(), LR = require('./_lib/lead-roles.js'), RA = require('./_lib/roleassign.js'); let team = null; try { team = await kvGet(LR.TEAM_KEY); } catch (e) {}
      let users = arr(P.users); try { arr(await kvGet('users')).forEach(u => { if (u && /@/.test(s(u.email)) && !users.some(x => low(x.email) === low(u.email))) users = users.concat([u]); }); } catch (e) {}
      const mit = RA.holder('mit', { users }), ins = RA.holder('ins', { users, team }), fore = RA.holder('foreman', { users, team }); let own = []; try { await SA.loadOwners(P); own = SA.ownerEmails(); } catch (e) { own = []; }
      let office = []; try { office = require('./_lib/leadqueue.js').officeOf(P); } catch (e) { office = []; }
      let oncall = []; try { oncall = require('./_lib/emergladder.js').onCallOf(await kvGet(require('./_lib/emergladder.js').ONCALL_KEY), users); } catch (e) { oncall = []; }
      return { mit: mit ? [mit.email] : [], ins: ins ? [ins.email] : [], foreman: fore ? [fore.email] : [], admin: own, office, oncall }; },
    cfg: async () => require('./_lib/emergladder.js').cfgOf(await kvGet(require('./_lib/emergladder.js').CFG_KEY)),
    classify: text => (typeof exports._classify === 'function' ? exports._classify(text) : require('./_lib/emergladder.js').classifyAI(text)),
    send: (email, text, it, step) => SA.emergText(email, text, it, step),
    call: (email, it, step, n) => SA.emergCall(email, it, step, n),
    sms: (ph, text, id) => SA.emergSms(ph, text, id),
    cell: e => SA.cellOf(e) };
}
async function emergLadder(crmLeads, o){
  const EL = require('./_lib/emergladder.js'), items = arr(await kvGet(KV)), d = elDeps(crmLeads, items);
  const P = await require('./_lib/smsalert.js')._D.people().catch(() => ({})); d.who = e => { const u = arr(P && P.users).find(x => low(x.email) === low(e)); return u ? s(u.name).split(/\s+/)[0] : ''; };
  d.whoFull = e => { const u = arr(P && P.users).find(x => low(x.email) === low(e)); return u ? s(u.name) : ''; };   /* the timeline: full names */
  return EL.tick(d, o || undefined);
}
/* the 2-minute sweep (x10-scheduled): only when a chain is running or a vetted lead may start one — cheap otherwise */
async function emergTick2(){
  const EL = require('./_lib/emergladder.js'); let led = {}; try { led = (await kvGet(EL.KEY)) || {}; } catch (e) { led = {}; }
  const running = Object.keys(led).some(k => led[k] && !led[k].doneAt);
  let cand = false; if (!running) { const cfg = EL.cfgOf(await kvGet(EL.CFG_KEY)); cand = arr(await kvGet(KV)).some(x => x && !led[x.id] && (EL.canStartEmergency(x, cfg) || (cfg.lsaOn && EL.isLsa(x) && !(x.emergScreen && x.emergScreen.at)))); }
  if (!running && !cand) return { idle: true };
  return emergLadder(await lqCrm());
}
/* patch LEADQUEUE (owner 12/16): the ladder's I/O — the Lead Inbox (compare-and-set), the CRM's leads (read only), people by role,
   the 🔔 (stafftext.bell), the office To-Do (portal core), the ⚡ switch, the times (gc_kv gc_lead_queue_cfg) */
function lqDeps(crmLeads){
  const SA = require('./_lib/smsalert.js');
  return { kvGet: k => kvGet(k), kvCas: (k, f) => kvCas(k, f), cfgGet: async k => { const r = await kvReadGcKv(k); return r && r.ok ? r.v : null; },
    now: () => (typeof exports._now === 'function' ? exports._now() : Date.now()), crmLeads: arr(crmLeads), people: () => SA._D.people(),
    bell: (to, o) => require('./_lib/stafftext.js').bell(to, o), officeTodo: (id, label, note, extra) => require('./portal.js')._core.officeTodo(id, label, note, extra),
    tasksDone: (ids, why) => SA._D.tasksDone(ids, why), isOn: k => require('./_lib/automations.js').isOn(k) };
}
async function lqCrm(){ try { const r = await kvReadGcKv('leads'); let v = r && r.ok ? r.v : null; if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return arr(v); } catch (e) { return []; } }
/* patch TEXTRULES 2 (owner 12/11): "a new lead not assigned to anyone after 48 hours is auto-assigned to the head estimator" — the same
   10-minute sweep (no browser timer). A Lead Inbox lead (customer lead or bid; not a sub / supplier looking for work) nobody has 48 h after
   it came in (and not more than 7 days — no backlog burst), whose CRM copy nobody has either, goes to the head estimator (_lib/textrules.js
   headEstimator: the Senior Estimator, else the highest Estimator by the saved role order, else Owner 1, else an Admin). Once per lead
   (item.auto48). Logged on the lead (assignedBy + a note: "Auto-assigned after 48 h — nobody had it"); the CRM copies it onto its lead
   (hold 'auto' — LEADHOLD fromItem). The assignee gets a 🔔 and the normal assign notice (their own text rules: an Owner is texted now that
   it is theirs). Internal only — never a customer send (allowed in data-entry mode). Netlify LEAD_AUTO48=0 turns it off. */
async function auto48(crmLeads){
  if (env('LEAD_AUTO48') === '0') return { off: true };
  if (!(await require('./_lib/automations.js').isOn('lead_auto48'))) {   /* PMJAN NOAUTOASSIGN (owner 12/17): OFF by default — the lead stays in the 🙋 queue */
    try { const TR0 = require('./_lib/textrules.js'), now0 = typeof exports._now === 'function' ? exports._now() : Date.now(), due0 = TR0.autoDue(arr(await kvGet(KV)), crmLeads, now0, require('./_lib/lead-watch.js'), require('./_lib/lead-hold.js'));
      return { assigned: 0, off: 'lead_auto48', held: due0.length ? await require('./_lib/automations.js').held('lead_auto48', due0.length, due0.map(x => s(x.title || x.id)).slice(0, 3)) : 0 }; } catch (e) { return { assigned: 0, off: 'lead_auto48' }; }
  }
  const TR = require('./_lib/textrules.js'), LW = require('./_lib/lead-watch.js'), now = typeof exports._now === 'function' ? exports._now() : Date.now();
  const due = TR.autoDue(arr(await kvGet(KV)), crmLeads, now, LW, require('./_lib/lead-hold.js'));
  if (!due.length) return { assigned: 0 };
  const SA = require('./_lib/smsalert.js'); let pp = {}; try { pp = await SA._D.people(); } catch (e) { pp = {}; }
  let est = {}; try { est = await estimatorOf(); } catch (e) { est = {}; }
  let rdoc = null; const R = require('./_lib/roles.js'); try { rdoc = await R.load(); } catch (e) { rdoc = null; }
  let own = []; try { own = await SA.loadOwners(pp); } catch (e) { own = []; }
  const o1 = own.find(x => x && x.slot === 1) || null, adm = own.length ? own : [];
  const h = TR.headEstimator(est, arr(pp.users), R, rdoc, o1, adm);
  if (!h) return { assigned: 0, due: due.length, why: 'no estimator, Owner 1 or Admin' };
  const want = {}; due.forEach(it => { want[it.id] = 1; });
  const done = [];
  await kvCas(KV, v => { const list = arr(v); done.length = 0;
    list.forEach(x => {
      if (!x || !want[x.id] || x.auto48 || x.pm || x.estimator || x.apm) return;   /* recomputed on every retry: a person who took it meanwhile wins */
      Object.assign(x, TR.auto48Fields(x, h, now)); x.rev = (x.rev || 1) + 1; x.updatedAt = new Date(now).toISOString(); done.push(Object.assign({}, x));
    });
    return done.length ? list : undefined; });
  const A = alertsApi(), ST = require('./_lib/stafftext.js'); let notified = 0;
  for (const x of done) {
    const id = s(x.leadId) || ('LEADIN-' + s(x.id).replace(/^LI-/, ''));
    try { await ST.bell([h.email], { kind: 'a_assigned', key: 'auto48:' + id, title: '🤖 ' + TR.LOG + ': ' + (s(x.title) || 'new lead').slice(0, 90), body: 'Now yours (' + h.how + ').', link: '#leads&lead=' + encodeURIComponent(id) }); } catch (e) {}
    try { const r = await A.notifyAssigned(Object.assign({}, x, { id }), { by: 'auto' }); if (r && (r.sent || (r.cell && r.cell.sent))) notified++; } catch (e) {}
  }
  return { assigned: done.length, notified, to: h.email ? h.how : '', ids: done.map(x => x.id) };
}
/* patch LEADWATCH (owner 11/19: "I need to make sure all my leads don't get ignored, get sent to PM"): the 5 PM auto-assign for EVERY
   customer lead in the Lead Inbox. A lead the lead roles had no suggestion for (most website / phone / referral leads) and a Google LSA lead
   (the hold rule waits for GOOD / BAD on those) used to stay unassigned for good. Now, at the 5 PM of the work day it came in (lead-hold.js
   holdUntil — after 5 PM or on a weekend: 5 PM the next work day) a customer lead still without anybody goes to: its suggested person (a held
   Google lead), else the "Default PM for Google LSA leads" setting (Lead settings; never set = Owner 2, by role). The PM gets the GrayCo lead
   text (smsalert pmAssignText / pmLeadText via notifyAssigned). Not: bid invites, emergencies (on call has them), a lead whose CRM copy a
   person assigned / contacted / closed. ⚡ "5 PM lead auto-assign" (lead_auto_assign) OFF → nothing is assigned (held: would have done N). */
async function defaultAssign(crmLeads){
  if (env('LEAD_DEFAULT_ASSIGN') === '0') return { off: true };
  const LW = require('./_lib/lead-watch.js'), LH = require('./_lib/lead-hold.js'), now = typeof exports._now === 'function' ? exports._now() : Date.now();
  const due0 = LW.defaultDue(arr(await kvGet(KV)), crmLeads, now, LH.holdUntil);
  /* patch LEADMAKE (owner 11/30: "yes good Google lsa until marked good or bad"): a Google LSA lead nobody marked 👍 / 👎 is never given to a
     PM here — ONE "not marked yet" reminder to the people who mark them (the owners + the office), on a work day (a weekend → Monday) */
  if (!due0.length) return { assigned: 0 };
  const AUTO = require('./_lib/automations.js');
  const unm = due0.filter(it => LW.lsaUnmarked(Object.assign({}, it.leadExtra, it))), due = due0.filter(it => unm.indexOf(it) < 0);
  /* PMTEXTONLY (owner 12/18: "They need to file these leads we give them"): the Google "not marked yet" reminder (LEADMAKE, the office's
     To-Do) is not an assignment — NOAUTO2 retired ⚡ "5 PM lead auto-assign" and that switch had silenced the reminder too. It now runs
     under ⚡ "Lead ladder" (lead_queue), the switch for leads nobody has handled. */
  let remind = null; if (unm.length && (await AUTO.isOn('lead_queue'))) { try { remind = await lsaRemind(unm, now); } catch (e) { remind = { error: s(e && e.message) }; } }
  if (!(await AUTO.isOn('lead_auto_assign'))) return Object.assign({ assigned: 0, held: due.length ? await AUTO.held('lead_auto_assign', due.length, due.map(x => s(x.title || x.id)).slice(0, 3)) : undefined }, remind ? { remind } : {});   /* ⚡ OFF (retired, NOAUTO2): the 5 PM rule gives nobody anything */
  if (!due.length) return remind ? { assigned: 0, remind } : { assigned: 0 };
  /* LEADSADM (owner 12/9): the 5 PM default PM is gone — nobody gets a lead by the clock; it stays unassigned for an Owner (the CRM's
     "waiting to be assigned" card and To-Do; the default PM is only a suggestion on the Owners' screen) */
  if (require('./_lib/leadsadm.js').ON) return Object.assign({ assigned: 0, adminOnly: due.length }, remind ? { remind } : {});
  let dflt = null; try { dflt = await require('./_lib/smsalert.js').lsaDefaultPm(); } catch (e) { dflt = null; }
  const want = {}; due.forEach(it => { want[it.id] = 1; });
  const done = [];
  await kvCas(KV, v => { const list = arr(v); done.length = 0;
    list.forEach(x => {
      if (!x || !want[x.id] || LH.assignee(x) || LW.lsaUnmarked(Object.assign({}, x.leadExtra, x))) return;   /* patch LEADMAKE: never an unmarked Google lead */
      const at = new Date(now).toISOString();
      if (x.hold && x.hold.state === 'held' && s(x.hold.name)) Object.assign(x, LH.releaseFields(x, 'auto', '', now));   /* a held Google lead → its suggested PM */
      else if (dflt && dflt.email) { x.pm = s(dflt.name); x.pmEmail = low(dflt.email); x.assignedBy = 'Auto · 5 PM default PM (nobody assigned it)'; x.assignedAt = at; x.autoAssignedAt = at;
        x.hold = { state: 'auto', name: s(dflt.name), email: low(dflt.email), field: 'pm', label: 'Default PM', k: 'default', until: at, at, doneAt: at, doneBy: 'auto' }; }   /* hold 'auto': the CRM copies the PM onto its lead (LEADHOLD fromItem) */
      else return;
      if (x.status === 'new') x.status = 'imported';
      x.lwSent = { at, to: s(x.pm), how: '5pm' };   /* patch LEADMAKE: sent to the PM — "waiting for them", not a lead until a person makes it one (lead-watch.js waitState) */
      x.rev = (x.rev || 1) + 1; x.updatedAt = at; done.push(Object.assign({}, x));
    });
    return done.length ? list : undefined; });
  const A = alertsApi(); let notified = 0;
  for (const x of done) { try { const r = await A.notifyAssigned(Object.assign({}, x, { id: s(x.leadId) || ('LEADIN-' + s(x.id).replace(/^LI-/, '')) }), { by: 'auto' }); if (r && (r.sent || (r.cell && r.cell.sent))) notified++; } catch (e) {} }
  return { assigned: done.length, notified, to: done.map(x => ({ id: x.id, pm: s(x.pm) })), noDefault: !dflt };
}
/* patch LEADMAKE: the 5 PM point of a Google LSA lead nobody marked → ONE reminder per lead ("Google LSA call <code> not marked yet — mark
   👍 Good or 👎 Bad: <link>") to the owners + the office (smsalert lsaUnmarkedText). Claimed on the item first (lwRemind) so a later run never
   sends it again; a weekend run sends nothing — Monday's first run (7 AM on) does. */
async function lsaRemind(items, now){
  const LW = require('./_lib/lead-watch.js'), LH = require('./_lib/lead-hold.js'), out = { due: items.length, sent: [], waiting: 0 };
  const todo = items.filter(it => !(it.lwRemind && it.lwRemind.at));
  if (!todo.length) return out;
  if (!LW.remindDay(now, LH.ct)) { out.waiting = todo.length; out.why = 'weekend — Monday morning'; return out; }
  const want = {}; todo.forEach(it => { want[it.id] = 1; }); const mine = [];
  await kvCas(KV, v => { const list = arr(v); mine.length = 0;
    list.forEach(x => { if (!x || !want[x.id] || (x.lwRemind && x.lwRemind.at) || !LW.lsaUnmarked(Object.assign({}, x.leadExtra, x))) return;
      x.lwRemind = { at: new Date(now).toISOString(), why: 'not marked at 5 PM' }; mine.push(Object.assign({}, x)); });
    return mine.length ? list : undefined; });
  for (const x of mine) { try { const r = await require('./_lib/smsalert.js').lsaUnmarkedText(x); out.sent.push({ id: x.id, r: r && (r.sent != null ? r.sent : r.skipped || r.held) }); } catch (e) { out.sent.push({ id: x.id, error: s(e && e.message) }); } }
  return out;
}
/* patch CLAIMSTRAIGHT: a claims@ claim that went straight to the insurance PM keeps him — an EMERGENCY still starts what it always started when it
   is filed: the chain of command (verified emergencies) or, for water / fire, the Mitigation Manager's emergency text. Once each (their own marks). */
async function positionAlarm(it){
  if (env('LEAD_ROLE_RULES') === '0') return;
  try { await emergLadder(await lqCrm(), { only: s(it.id) }); } catch (e) {}
  try {
    const RA = require('./_lib/roleassign.js'), SA = require('./_lib/smsalert.js'), EL = require('./_lib/emergladder.js'); if (!require('./_lib/emergency.js').isEmergency(it) || RA.kindOf(it) !== 'mit') return;
    const inC = (await kvGet(EL.KEY)) || {}; if (inC && typeof inC === 'object' && inC[s(it.id)]) return;
    const pp = await SA._D.people(); let users = arr(pp.users); try { arr(await kvGet('users')).forEach(u => { if (u && /@/.test(s(u.email)) && !users.some(x => low(x.email) === low(u.email))) users = users.concat([u]); }); } catch (e) {}
    const h = RA.holder('mit', { users }); if (h && low(h.email) !== low(it.pmEmail)) await SA.ruleText(h, s(it.id), it, 'mit', '🚨 Mitigation emergency — the insurance PM has the lead');
  } catch (e) {}
}
async function routeLead(id){
  const LR = require('./_lib/lead-roles.js');
  const all = arr(await kvGet(KV)), it = all.find(x => x && x.id === id); if (it && require('./_lib/pmlsa.js').byPosition(it)) { await positionAlarm(it); return null; }   /* patch CLAIMSTRAIGHT */
  if (!it || it.pm || it.estimator) return null;
  const k = LR.classify(it, isCommercial); let h = null, field = 'pm', team = null, users = null;
  const roles = async () => { if (!users) { team = await kvGet(LR.TEAM_KEY); users = arr(await kvGet('users')); } };
  /* POSTEAM (_lib/seats.js): the seat as before; several estimators and no seat → the least-busy estimator (never a PM);
     insurance / roofing with no seat → nobody as before, unless an Owner set "spread" (the least-busy holder of the position) */
  const SE = require('./_lib/seats.js');
  if (k === 'bid') { const est = await estimatorOf(); const c = await SE.ctx('bid').catch(() => ({ mode: 'seat' })); const p = SE.bidPick(est, all, c.mode, Date.now()); if (p) { h = { name: p.name, email: p.email, label: p.label, autoEst: p.how === 'seat' && !!est.found && !est.ambiguous }; field = 'estimator'; } }   /* LEADSADM: only the lead estimator (never "spread") goes at 5 PM */
  else if (k === 'insurance' || k === 'roofing') { await roles(); const c = await SE.ctx(k).catch(() => ({ mode: 'seat', holders: [] })); h = SE.rolePick(k, LR.holder(k, team, users), c.holders, all, c.mode, Date.now()); if (h) h = { name: h.name, email: h.email, label: h.label }; }
  const at = nowIso(), hd = h ? holdPick(it, { field, name: h.name, email: h.email, label: h.label, k, autoEst: !!h.autoEst && k === 'bid', why: h.autoEst ? 'commercial bid → the lead estimator (suggested — an Owner assigns it; nobody by 48 h → the Lead Estimator role)' : h.why || (k === 'bid' ? 'bid → ' : k + ' lead → ') + (/least/i.test(s(h.label)) ? 'the least-busy ' + (field === 'estimator' ? 'estimator' : 'holder of the position') : 'the ' + s(h.label)) }) : null;
  const patch = hd ? { hold: hd, leadRole: k } : {};   /* LEADSADM (owner 12/9): the seat / "spread" pick is only a suggestion — an Owner assigns */
  if (false && LR.coRole(it, k) === 'roofing') { await roles();   /* patch NOAUTO2: no automatic second person */ const r = LR.holder('roofing', team, users); if (r && r.email !== low(h ? h.email : '')) patch.coAssignees = [{ name: r.name, email: r.email, role: 'roofing', label: r.label, at }]; }   /* the Senior Roofing PM too: a commercial roofing bid, a storm / water lead about a roof */
  let done = false;
  if (Object.keys(patch).length) await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === id); if (!x || x.pm || x.estimator) return undefined; if (patch.hold && x.hold && x.hold.state) delete patch.hold; Object.assign(x, patch); done = true; return list; });
  try { const rr = await roleRules(await lqCrm(), id); if (rr && rr.assigned) { const y = arr(await kvGet(KV)).find(z => z && z.id === id); if (y) return Object.assign({}, patch, { pm: y.pm, pmEmail: y.pmEmail, assignedBy: y.assignedBy, assignedAt: y.assignedAt, roleRule: y.roleRule, hold: y.hold }); } } catch (e) {}   /* PMTEXTONLY: rule A at once */
  return done ? patch : null;
}
/* the Senior Estimator (patch EST4): worked out from the people's roles (_lib/estimator.js) — the one active
   Estimator; with several, the Leads ⚙ "Senior Estimator" setting (an e-mail kept as data); none → the admins */
async function estimatorOf(settings){
  const st = Object.assign({}, DEFAULT_SETTINGS, settings || (await kvGet(KV_SET)) || {});
  const r = await require('./_lib/estimator.js').resolve({ sb, settings: st, fresh: !!settings });
  return { name: r.name, email: r.email, found: r.found, source: r.source, ambiguous: r.ambiguous, none: r.none, warning: r.warning, candidates: r.candidates };
}
/* drafts that waited for the portal (it was not set up yet): created as soon as it is */
async function flushPortal(){
  if (env('BID_PORTAL_AUTO') !== '1') return { created: 0, off: true, why: 'automatic bid portal drafts are off (patch BIDPOST)' };
  try {
    const r = await portalApi().flush(async ids => { const items = arr(await kvGet(KV)); const o = {}; items.forEach(x => { if (x && ids.indexOf(x.id) >= 0) o[x.id] = x; }); return o; });
    if (r.results && r.results.length) {
      const m = {}; r.results.forEach(x => { m[x.id] = { jobId: x.jobId, state: x.state === 'updated' || x.state === 'unchanged' ? 'draft' : x.state, at: nowIso() }; });
      await kvCas(KV, v => { const list = arr(v); let ch = false; list.forEach(x => { if (x && m[x.id]) { x.portal = Object.assign({}, x.portal || {}, m[x.id]); ch = true; } }); return ch ? list : undefined; });
    }
    return r;
  } catch (e) { return { created: 0, error: s(e && e.message) }; }
}

/* ── patch PLANROOM: 📐 plan room details (_lib/planroom.js) ─────────────────────────────────────────────────────
   Reads a lead's PUBLIC plan-room page (+ its public bid notice / invitation PDF): scope, pre-bid / site walk, questions
   deadline, bid due, insurance / bonds / licensing / wage / MBE, addenda, contact, the document list. Stored on the Lead
   Inbox item (item.planRoom; the CRM copies it to the lead's leadExtra.planRoom) and on the lead's bid job (job.planRoom +
   the site walk, questions deadline, our bid due and the requirements, blanks only; the BIDPO site-walk → CRM schedule push
   when the bid job is linked to a CRM job). Nobody outside is told anything: no sub notice, no text, no e-mail.
   Rate limits (gc_planroom_reads.runs, the last hour): automatic reads PLANROOM_AUTO_HOURLY (default 12), by hand 60;
   one page at a time with a pause between requests (_lib/planroom.js). PLANROOM_AUTO=0 turns the automatic read off. */
const KV_PR = 'gc_planroom_reads';
function PRL(){ return require('./_lib/planroom.js'); }
function PBX(){ return require('./_lib/prebid.js'); }   /* patch PREBID */
function prDeps(extra){ return Object.assign({ fetch: exports._fetch || fetch, ai: exports._ai || require('./_lib/ai.js'), now: exports._now }, extra || {}); }
function prKey(b){ return s(b.id) ? 'item:' + s(b.id) : s(b.leadId) ? 'lead:' + s(b.leadId).slice(0, 80) : s(b.jobId) ? 'job:' + s(b.jobId).slice(0, 80) : ''; }
/* one more run, if the hour allows → true; kind 'auto' | 'hand' */
async function prBudget(kind){
  const lim = kind === 'auto' ? Math.max(0, parseInt(env('PLANROOM_AUTO_HOURLY') || '12', 10)) : 60;
  let ok = false; const now = Date.now();
  await kvCas(KV_PR, v => { v = v && typeof v === 'object' ? v : {}; const runs = arr(v.runs).filter(r => r && now - r.t < 3600000);
    if (runs.filter(r => r.k === kind).length >= lim) { ok = false; return undefined; }
    ok = true; runs.push({ t: now, k: kind }); v.runs = runs.slice(-200); return v; });
  return ok;
}
async function prRemember(keys, rec){
  keys = keys.filter(Boolean); if (!keys.length) return;
  try { await kvCas(KV_PR, v => { v = v && typeof v === 'object' ? v : {}; const r = v.reads && typeof v.reads === 'object' ? v.reads : {};
    keys.forEach(k => { r[k] = Object.assign({ at: nowIso() }, rec); });
    const ks = Object.keys(r).sort((a, b) => s(r[b].at).localeCompare(s(r[a].at))); ks.slice(150).forEach(k => { delete r[k]; });
    v.reads = r; return v; }); } catch (e) {}
}
/* the bid job: planRoom + blanks; the CRM schedule (BIDPO) when the site walk changed and the job is linked to a CRM job */
async function prJob(jobId, pr, by, opt){
  jobId = s(jobId); if (!jobId) return null;
  const SP = exports._sp || require('./subportal.js')._hub;
  const row = await SP.getRow('jobs', jobId); if (!row || !row.data) return { jobId, missing: true };
  const job = Object.assign({}, row.data);
  if (/^(deleted|archived)$/i.test(s(job.status))) return { jobId, gone: true };
  const r = PRL().applyToJob(job, pr, by, opt);
  job.updatedAt = nowIso();
  await SP.upsertRows([SP.rowFor('jobs', job)], s(by) || 'plan room');
  let sched = null;
  if (r.walk && s(job.crmProjectId)) { try { sched = await SP.crmSiteWalkPush(jobId, s(by) || 'Plan room'); } catch (e) { sched = { ok: false, why: s(e && e.message) }; } }
  return { jobId, changed: r.changed, walk: r.walk, schedule: sched };
}
function prJobIds(b, it){ const ids = []; [it && it.portal && it.portal.jobId].concat(arr(b.jobIds)).concat([b.jobId]).forEach(x => { x = s(x).slice(0, 80); if (/^[A-Za-z0-9_.:-]{3,80}$/.test(x) && ids.indexOf(x) < 0) ids.push(x); }); return ids.slice(0, 3); }
/* read (or a person's edit) → stored everywhere it belongs; → { ok, planRoom, applied } */
async function planRoomRun(b, by, opt){
  opt = opt || {}; b = b || {};
  const items = arr(await kvGet(KV)); let it = s(b.id) ? items.find(x => x && x.id === s(b.id)) : null; if (it) it = liveTarget(items, it);
  let pr;
  if (opt.edit) {
    const base = (it && it.planRoom) || b.planRoom || {};
    const f = PRL().cleanEdit(b.fields || {}), edited = Object.assign({}, base.edited || {}); Object.keys(f).forEach(k => { edited[k] = 1; });
    const fields = Object.assign({}, base.fields || {}, f);
    pr = Object.assign({ v: 1, fetchedAt: s(base.fetchedAt), url: s(base.url), host: s(base.host), board: s(base.board), kind: s(base.kind) || 'edited', reader: s(base.reader) || 'plain', docs: arr(base.docs), sourceLinks: arr(base.sourceLinks), sourceSnippets: base.sourceSnippets || {}, warnings: arr(base.warnings) }, { fields, edited, editedBy: by, editedAt: nowIso() });
    pr.checklist = Array.isArray(b.checklist) ? b.checklist.slice(0, 40).map(x => ({ id: s(x && x.id).slice(0, 120), kind: s(x && x.kind).slice(0, 20), label: s(x && x.label).slice(0, 240), done: !!(x && x.done), doneBy: s(x && x.doneBy).slice(0, 80), doneAt: s(x && x.doneAt).slice(0, 40), manual: !!(x && x.manual) })).filter(x => x.id && x.label) : PRL().checklist(fields, base.checklist);
  } else {
    const old = (it && it.planRoom) || null;
    const deps = prDeps({ oldChecklist: arr(old && old.checklist), budgetMs: opt.budgetMs || 25000, pauseMs: opt.pauseMs, aiTimeoutMs: opt.aiTimeoutMs || 40000 });
    if (s(b.text) || (b.file && b.file.data)) pr = await PRL().readPasted({ text: s(b.text).slice(0, 60000), file: b.file && { name: s(b.file.name), data: s(b.file.data) }, url: s(b.url) || (old && old.url) || '' }, deps);
    else {
      const url = s(b.url) || (old && old.url) || (it ? PRL().bestUrl(it) : '') || s(b.leadUrl);
      if (!url) return { ok: false, code: 400, error: 'No plan-room link on this lead yet — paste the project page link (or the invitation text / PDF).' };
      pr = await PRL().read(url, deps);
    }
  }
  const applied = { item: null, jobs: [] };
  if (it && !(pr.why && !Object.keys(pr.fields || {}).length && it.planRoom && Object.keys((it.planRoom || {}).fields || {}).length)) {
    let ch = [];
    try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === it.id); if (!x) return undefined; ch = PRL().applyToItem(x, pr, { byPerson: !!opt.edit }); x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); it = x; return list; }); } catch (e) { ch = ['error: ' + s(e && e.message)]; }
    applied.item = { id: it.id, changed: ch };
  }
  if (!pr.why || Object.keys(pr.fields || {}).length) {
    for (const jid of prJobIds(b, it)) { try { const r = await prJob(jid, it ? it.planRoom : pr, by, { byPerson: !!opt.edit }); if (r) applied.jobs.push(r); } catch (e) { applied.jobs.push({ jobId: jid, error: s(e && e.message) }); } }
  }
  const out = it ? it.planRoom : pr;
  await prRemember([prKey(b), it ? 'item:' + it.id : '', s(b.leadId) ? 'lead:' + s(b.leadId) : ''].concat(applied.jobs.map(j => 'job:' + j.jobId)), { state: 'done', planRoom: out, applied });
  return { ok: true, planRoom: out, applied, item: it ? { id: it.id, preBid: s(it.preBid), preBidLocation: s(it.preBidLocation), preBidMandatory: it.preBidMandatory, bidDue: s(it.bidDue), questionsDue: s(it.questionsDue) } : null };
}
/* new leads from a public plan room: read once, a few per run, inside the hourly budget */
async function planRoomAuto(added, opt){
  if (env('PLANROOM_AUTO') === '0') return { off: true };
  const want = arr(added).filter(it => it && it.id && !it.planRoom && it.status !== 'dismissed' && PRL().autoUrl(it)).slice(0, 2);
  /* patch PLANFIX2: the plan pickup is not only for the (at most two) leads the 📐 read takes: every new / just-linked lead on a plan room (up to 5) */
  const pick = arr(added).filter(it => it && it.id && it.status !== 'dismissed' && !it.stub).filter(it => { try { return !!PPL().siteOfLinks(arr(it.plansLinks).map(l => s(l && l.url)).concat(arr(it.gcs).map(g => s(g && g.link))), null); } catch (e) { return false; } }).slice(0, 5);
  const out = { read: 0, skipped: 0 };
  if (!want.length && !pick.length) return out;
  /* the watcher / the e-mail path keep their own time: the reading is handed to the background function when there is one */
  if (!(opt && opt.inline) && await handOff(JSON.stringify({ type: 'planroom.auto', ids: uniqBy(want.concat(pick).map(x => x.id), x => x).slice(0, 5) }))) return { handedOff: want.length || pick.length };
  for (const it of want) {
    if (!(await prBudget('auto'))) { out.skipped++; out.why = 'hourly limit'; continue; }
    try { const r = await planRoomRun({ id: it.id, url: PRL().autoUrl(it) }, 'Plan room (automatic)', { budgetMs: 20000 }); if (r && r.ok) out.read++; } catch (e) { out.error = s(e && e.message); }
  }
  /* patch PLANPICK: then the plans themselves, where GrayCo has a login for that plan room */
  try { const E = await ppEnv(false), all = uniqBy(want.concat(pick), x => x.id), ids = all.filter(x => { const so = ppSiteOf(x, E); return so && PPL().srcOf(so, E); }).map(x => x.id); if (ids.length) out.plans = await planPickRun(ids, { by: 'Plan pickup (new lead)', budgetMs: 300000 });
    for (const x of all) { const b = ppBlocked(ppSiteOf(x, E), E); if (b) { try { await ppMark(x.id, Object.assign({ by: 'Plan pickup (new lead)' }, b)); } catch (e) {} } }   /* patch PLANFIX2: "needs the login" / "open in PlanHub" on the lead */
    /* patch PPLOGIN: a new lead from a plan room the CRM has no login for → the Owners (one per plan room per day) */
    for (const x of want) { const so = ppSiteOf(x, E); if (so && !PPL().isLinkOnly(so) && !PPL().srcOf(so, E)) { try { await PPA().notify({ kind: 'site', item: x, siteKey: so.key, siteName: so.name, state: 'needs-login', msg: 'no login saved — a new lead (' + s(x.title).slice(0, 80) + ') is on this plan room. Add the login in 📐 Plan rooms so its plans come in by themselves.' }); } catch (e) {} } }
  } catch (e) { out.plansError = s(e && e.message); }
  return out;
}

/* ── patch PLANPICK: 📐 plans from the plan rooms (_lib/planpick.js) ──────────────────────────────────────────────────
   Owner (12/8): the plans (drawings, specs, addenda) of a bid lead from MR / A2H / other plan rooms, without adding them by hand:
   GrayCo's OWN plan-room login (Netlify env PLANROOM_<KEY>_USER / _PASS only) and forwarded plan-room e-mails. Bid forms come too,
   STAFF ONLY (vis 'staff', category 'bidform'). Stored: the files in crm-files (storeFile), their list in gc_planpick_f_<item id>,
   the per-lead status / owner notes / lead questions in gc_planpick, a small summary on the item (item.planPick) for the CRM.
   When: a new plan-room lead (after the 📐 plan room read), the nightly run (planpick-scheduled.js, ~5:15 AM Central) for open
   bids until the bid due date passes, a person's 🔄 Check for new plans, and a plan-room e-mail to bids@. PLANPICK_OFF=1 = off. */
const KV_PP = 'gc_planpick';
function PPL(){ return require('./_lib/planpick.js'); }
function ppKey(id){ return 'gc_planpick_f_' + s(id).replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 90); }
function ppDeps(extra){ return Object.assign({ fetch: exports._fetch || fetch, env: k => env(k), now: exports._now, storeFile: exports._storeFile || storeFile, sleep: exports._sleep, pauseMs: exports._ppPauseMs }, extra || {}); }
/* patch PPLOGIN: the logins saved in the CRM (_lib/pplogin.js — server-only, encrypted) ride on the env function as env.rooms;
   decrypt only for a sign-in. The table missing / unreadable → Netlify only (nothing is saved anywhere else). */
function PPLG(){ return require('./_lib/pplogin.js'); }
function PPA(){ return require('./_lib/ppalert.js'); }
/* patch PLANACCESS: the plan rooms' session cookies kept between runs (_lib/ppsess.js — server-only, encrypted); a kept session that expired
   signs in again once with the stored login (planpick.js relogin); a refused sign-in → ONE "⚠ Sign-in failed for <site> — check the password"
   per plan room per day (ppalert site|KEY|day) and the Admin card on 📐 Plan rooms (pplogin noteAuto). Rides on the existing runs only. */
function PPS(){ return require('./_lib/ppsess.js'); }
async function ppJars(){ try { return (await PPS().load()).jars || {}; } catch (e) { return {}; } }
async function ppKeepSessions(sessions, E, sender){
  const out = { kept: [], failed: [] };
  try { const r = await PPS().save(sessions); out.kept = arr(r && r.kept); } catch (e) {}
  for (const k of Object.keys(sessions || {})) {
    const S = sessions[k]; if (!S || !S.site) continue;
    const meta = (E && E.rooms && E.rooms.meta && E.rooms.meta[k]) || {};
    if (S.state === 'badlogin') {
      out.failed.push(k);
      try { await PPLG().noteAuto(k, 'badlogin', '⚠ Sign-in failed for ' + s(S.site.name) + ' — check the password'); } catch (e) {}
      try { await PPA().notify({ kind: 'site', siteKey: k, siteName: s(S.site.name), state: 'badlogin', msg: s(S.msg) }, sender); } catch (e) {}   /* deduped: one per plan room per day */
    } else if (S.loggedIn && meta.auto) { try { await PPLG().noteAuto(k, 'ok'); } catch (e) {} }
  }
  return out;
}
async function ppEnv(decrypt){ const E = k => env(k); try { const L = await PPLG().load(); if (L.ok) E.rooms = PPLG().rooms(L.rec, { decrypt: !!decrypt, check: !decrypt }); else E.roomsWhy = L.why; } catch (e) { E.roomsWhy = 'Could not read the plan-room logins.'; } return E; }
/* the plan-pickup alerts for one lead's result (never stops the pickup) */
async function ppAlerts(it, r, prev, sender){ const out = []; try { for (const ev of PPA().eventsOf(it, r, prev)) { try { out.push(await PPA().notify(ev, sender)); } catch (e) {} } } catch (e) {} return out; }
function ppSiteOf(it, E){ const so = PPL().siteOfLinks(arr(it && it.plansLinks).map(l => s(l && l.url)).concat(arr(it && it.gcs).map(g => s(g && g.link)), [s(it && it.planRoom && it.planRoom.url)], arr(it && it.bidFull && it.bidFull.login).map(l => s(l && l.url))), E);   /* patch BIDFULL: + the bid's sign-in document links */ return so ? so.site : null; }   /* patch PLANFIX2: + the 📐 plan room read's page; a sign-in plan room before a link-only one (PlanHub, BuildingConnected) */
/* patch PLANFIX2: a status for a lead the pickup did not open (no login yet / link only) — written only when it changes, no alert */
async function ppMark(itemId, st){
  itemId = s(itemId); if (!itemId || !st) return false; let ch = false;
  const rec = { state: s(st.state), msg: s(st.msg).slice(0, 300), site: s(st.site), siteKey: s(st.siteKey), at: nowIso(), by: s(st.by) || 'Plan pickup', added: 0, n: 0, forms: 0, addenda: 0, url: s(st.url) };
  await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; v.leads = v.leads && typeof v.leads === 'object' ? v.leads : {}; const o = v.leads[itemId];
    if (o && o.state === rec.state && s(o.msg) === rec.msg) return undefined;
    if (o && /^(ok|partial)$/.test(s(o.state)) && rec.state !== 'linkonly') return undefined;   /* plans already in: keep that status */
    v.leads[itemId] = Object.assign({}, rec, o ? { n: o.n || 0, forms: o.forms || 0, addenda: o.addenda || 0 } : {}); ch = true; return v; });
  if (ch && !/^crm:/.test(itemId)) { try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === itemId); if (!x) return undefined; x.planPick = { state: rec.state, msg: rec.msg, site: rec.site, n: (x.planPick && x.planPick.n) || 0, at: rec.at }; return list; }); } catch (e) {} }
  return ch;
}
/* patch PLANFIX2: the status a lead shows when the pickup cannot open its plan room by itself */
function ppBlocked(so, E){ const P = PPL(); if (!so) return null; if (P.isLinkOnly(so)) return { state: 'linkonly', site: so.name, siteKey: so.key, msg: P.linkOnlyMsg(so) }; if (!P.credsOf(so, E) && !P.srcOf(so, E)) return { state: 'needs-login', site: so.name, siteKey: so.key, msg: 'Needs the ' + so.name + ' login — add it in 📐 Plan rooms; the plans then come in by themselves.' }; return null; }
const PP_NEXT = 'about 5:15 AM Central';
async function ppStore(id){ const v = await kvGet(ppKey(id)); return v && typeof v === 'object' ? v : { files: [], listed: [] }; }
function ppCentralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
/* patch PPLOGIN: 📢 Ready to post (_lib/ppready.js) — one bid portal draft per lead once its plans are in; bid-hub's own postjob / addendum */
function PPR(){ return require('./_lib/ppready.js'); }
function ppReadyCtx(){
  return { get: () => kvGet(PPR().KEY), cas: f => kvCas(PPR().KEY, f), files: async id => arr((await ppStore(id)).files), jobs: ppPortalJobs,
    users: async () => { try { return arr(await (exports._test.ppUsers || (async () => arr((await require('./portal.js')._core.kvRead(['users'])).users)))()); } catch (e) { return []; } },
    notify: ev => PPA().notify(ev), postjob: (w, b) => (exports._test.ppOps || require('./bid-hub.js')._ops).postjob(w, b), addendum: (w, b) => (exports._test.ppOps || require('./bid-hub.js')._ops).addendum(w, b), invite: (w, b) => (exports._test.ppOps || require('./bid-hub.js')._ops).invite(w, b) /* patch RESBIDS */,
    copy: f => (exports._test.ppCopy || portalApi()._copyFile)(f), now: () => (exports._now ? exports._now() : Date.now()) };
}
/* ✏️ Review posted it through the 📢 Put on bid portal form → done; any pulled plan the form did not carry comes back as "📢 New for the bid portal" (addendum) */
async function ppReadyDone(id, jobId, RR, X){ const r = await PPR().done(id, jobId, RR, X); if (r && r.ok && !r.unchanged) { try { const it = arr(await kvGet(KV)).find(x => x && x.id === id); if (it) r.after = (await PPR().refresh(it, X)).state; } catch (e) {} } return r; }
async function ppReady(it, r){ if (!it || !arr(r && r.files).length || env('PLANPICK_READY_OFF') === '1') return null; try { return await PPR().refresh(it, ppReadyCtx()); } catch (e) { return { error: s(e && e.message).slice(0, 160) }; } }
/* one result → the file list, the status, the owner's note, the item's summary */
async function ppSave(itemId, r, by, extra){
  itemId = s(itemId); if (!itemId || !r) return null;
  let files = [];
  await kvCas(ppKey(itemId), v => { v = v && typeof v === 'object' ? v : {}; const have = arr(v.files);
    arr(r.files).forEach(f => { if (!have.some(h => (f.hash && h.hash === f.hash) || (f.remote && h.remote === f.remote && !f.linkOnly))) have.push(f); });
    v.files = have.slice(-800);
    if (arr(r.listed).length || r.state === 'ok') { const keep = {}; v.listed = arr(r.listed).concat(arr(v.listed)).filter(x => { const k = low(x && x.name) + '|' + low(x && x.section); if (!x || keep[k] || v.files.some(f => low(f.name) === low(x.name))) return false; keep[k] = 1; return true; }).slice(0, 300); }
    files = v.files; return v; });
  const st = { state: s(r.state), msg: s(r.msg).slice(0, 300), site: s(r.site), siteKey: s(r.siteKey), at: nowIso(), by: s(by), added: arr(r.files).length, n: files.filter(f => !f.linkOnly).length, forms: files.filter(f => PPL().isStaffOnly(f)).length, addenda: files.reduce((m, f) => Math.max(m, +f.addendum || 0), 0), url: s(r.url), via: s(extra && extra.via) };
  await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; v.leads = v.leads && typeof v.leads === 'object' ? v.leads : {}; v.leads[itemId] = st;
    const ks = Object.keys(v.leads).sort((a, b) => s(v.leads[b].at).localeCompare(s(v.leads[a].at))); ks.slice(1500).forEach(k => { delete v.leads[k]; });
    if (r.ownerNote) { v.notes = arr(v.notes); const k = r.ownerNote.siteKey + '|' + s(r.ownerNote.url); if (!v.notes.some(n => n.key === k && n.state === 'open')) v.notes.push(Object.assign({ id: 'ppn' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), key: k, itemId, title: s(extra && extra.title).slice(0, 160), at: nowIso(), state: 'open' }, r.ownerNote)); v.notes = v.notes.slice(-100); }
    return v; });
  if (!/^crm:/.test(itemId)) { try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === itemId); if (!x) return undefined; x.planPick = { state: st.state, msg: st.msg, site: st.site, n: st.n, forms: st.forms, addenda: st.addenda, at: st.at }; return list; }); } catch (e) {} }
  return st;
}
/* patch PREBID: a picked-up spec / addendum PDF that names a pre-bid meeting → the item (a blank, or one the reading set; never a person's;
   an addendum's meeting replaces an older reading) — the CRM lead takes it on its next pull, the 10-minute run alerts */
async function ppPreBid(itemId, r){
  const hits = arr(r && r.files).filter(f => f && f.preBid && s(f.preBid.at)); if (!hits.length || /^crm:/.test(s(itemId))) return false;
  hits.sort((a, b) => (+b.preBid.addendum || 0) - (+a.preBid.addendum || 0));
  let ch = false;
  try { await kvCas(KV, v => { const list = arr(v), x = list.find(y => y && y.id === itemId); if (!x) return undefined; const f = hits[0].preBid;
    ch = PBX().fillItem(x, f, { source: f.source, addendum: +f.addendum > 0 }); if (!ch) return undefined; x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); return list; }); } catch (e) { ch = false; }
  return ch;
}
/* the leads with a plan room the CRM can sign in to: pickup, one site session per run */
async function planPickRun(ids, opt){
  opt = opt || {}; if (env('PLANPICK_OFF') === '1') return { off: true };
  const dl = +opt.deadline || 0, left = dl ? Math.max(15000, dl - Date.now()) : 0;   /* patch PLANFIX2: one deadline for the whole run (the background function stops at 15 minutes) */
  const items = arr(await kvGet(KV)), out = { checked: 0, added: 0, states: {} }, deps = ppDeps({ budgetMs: left ? Math.min(opt.budgetMs || 600000, left) : (opt.budgetMs || 600000), by: s(opt.by) || 'Plan pickup', env: opt.env || await ppEnv(true) }); deps.sessions = {}; deps.jars = opt.jars || await ppJars();   /* patch PLANACCESS */
  const list = arr(ids).map(s).slice(0, 40);
  for (const id of list) {
    if (dl && Date.now() > dl - Math.min(20000, (opt.budgetMs || 600000) / 4)) { out.more = list.slice(list.indexOf(id)); break; }   /* patch PLANFIX2: the rest wait for the next run */
    let it = items.find(x => x && x.id === id) || (opt.pseudo && opt.pseudo[id]);
    if (!it) continue;
    const have = arr((await ppStore(id)).files);
    const r = await PPL().pickup(it, Object.assign(deps, { have, url: opt.url || undefined }));
    if (r.state === 'none') { out.states[id] = 'none'; continue; }
    if (r.state === 'linkonly') { await ppMark(id, Object.assign({ by: deps.by }, r)); out.states[id] = 'linkonly'; continue; }   /* patch PLANFIX2: PlanHub / BuildingConnected — link only, no alert */
    await ppSave(id, r, deps.by, { title: s(it.title) });
    await ppPreBid(id, r);   /* patch PREBID */
    if (opt.alerts !== false) await ppAlerts(it, r, have, opt.sender);   /* patch PPLOGIN: 📐 Plans in / Addendum N / the plan room needs an Owner */
    if (opt.ready !== false) { const rd = await ppReady(it, r); if (rd) { out.ready = out.ready || {}; out.ready[id] = rd.state || rd.error; } }   /* patch PPLOGIN: 📢 Ready to post */
    out.checked++; out.added += arr(r.files).length; out.states[id] = r.state;
  }
  out.sessions = await ppKeepSessions(deps.sessions, deps.env, opt.sender);   /* patch PLANACCESS */
  return out;
}
/* the nightly look for new addenda: open bids, bid date not passed, a plan room with a login.
   patch PLANFIX2 (owner 12/10: "can't find plans on leads" — the MR plan room lead "72535 - Hangar 1 & 2 Demolition" had its link and no plans):
   the leads that NEVER had a pickup go first (an older lead whose link came before the plan pickup existed, or before its login was saved,
   was only ever looked at here, after the already-picked ones, inside one cap); one deadline for the whole run (the plan-room list step and
   its new-lead pickups used to take their own time, and the background function stops at 15 minutes); a lead whose plan room has no login
   yet, or is link-only (PlanHub, BuildingConnected), gets that status on its 📐 Plans instead of nothing. The first run after this change is
   the one-time catch-up: up to 40 leads (planPickRun's own cap) instead of PLANPICK_NIGHTLY_MAX. */
function ppNever(st){ return !st || !/^(ok|partial|captcha|twofa|planholder|badlogin)$/.test(s(st.state)); }
async function planPickNightly(opt){
  opt = opt || {}; if (env('PLANPICK_OFF') === '1') return { off: true };
  const t0 = Date.now(), deadline = t0 + (opt.budgetMs || 780000);
  const now = exports._now ? exports._now() : Date.now(), today = ppCentralDay(now), E = await ppEnv(true);   /* patch PPLOGIN: the CRM's logins first */
  let list = null; try { list = await planRoomLeads({ env: E, budgetMs: Math.min(300000, (opt.budgetMs || 780000) / 2), deadline: t0 + (opt.budgetMs || 780000) / 2 }); } catch (e) { list = { error: s(e && e.message).slice(0, 160) }; }   /* patch PPLOGIN: new projects on the plan rooms first */
  const fresh = {}; arr(list && list.ids).forEach(id => { fresh[id] = 1; });
  const pp = (await kvGet(KV_PP)) || {}, seen = (pp.leads && typeof pp.leads === 'object') ? pp.leads : {};
  const open = ppOpenLeads(arr(await kvGet(KV)), today, now).filter(x => !fresh[x.id]);
  const out = { open: 0, blocked: 0, marked: 0 }, can = [];
  for (const x of open) {
    const so = ppSiteOf(x, E); if (!so) continue;
    const b = ppBlocked(so, E);
    if (b) { out.blocked++; try { if (await ppMark(x.id, Object.assign({ by: 'Plan pickup (nightly)' }, b))) out.marked++; } catch (e) {} continue; }
    can.push(x);
  }
  const catchup = !pp.catchupPlanfix2, cap = catchup ? 40 : (+env('PLANPICK_NIGHTLY_MAX') || 25);
  const never = can.filter(x => ppNever(seen[x.id])), again = can.filter(x => !ppNever(seen[x.id])).sort((a, b) => s((seen[a.id] || {}).at).localeCompare(s((seen[b.id] || {}).at)));
  const due = never.concat(again).slice(0, cap);
  out.open = due.length; out.never = never.length; out.catchup = catchup;
  const r = await planPickRun(due.map(x => x.id), { by: 'Plan pickup (nightly)', budgetMs: opt.budgetMs || 780000, env: E, deadline });
  if (catchup) { try { await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; v.catchupPlanfix2 = nowIso(); return v; }); } catch (e) {} }
  return Object.assign(out, r, list ? { list } : {});
}
/* open bid leads whose bid date has not passed (no bid date: 45 days from when it came in) */
function ppOpenLeads(items, today, now){
  return arr(items).filter(x => x && x.id && !x.stub && /^(new|imported)$/.test(s(x.status))).filter(x => { const d = s(x.bidDue).slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d >= today; return now - Date.parse(s(x.receivedAt) || 0) < 45 * 864e5; });
}
/* ── patch PPLOGIN (owner 12/8: "they go in the same way BuildingConnected does, we want the texts"): the projects on GrayCo's
   signed-in plan rooms (their open-for-bid list, _lib/planpick.js listOpen) become bid leads exactly as a BuildingConnected
   invitation does: one record each → upsert (bid-merge rules: the same project from BC / e-mail / the public watcher joins ONE
   lead) → afterStore (routing to the estimator, the new-lead alerts and texts with the quiet hours, the 📐 plan room read) → the
   plan pickup. Same distance rule as the public plan rooms (radiusGate, Lead Inbox ⚙ max miles). Never twice: a project seen
   before (gc_planpick_list), a lead that already has it (its plan-room link / key — dismissed or archived included: never back), a
   job already on the bid portal (bsfill dupOf: title + street address, or the same plan-room project link). Runs in the ~5:15 AM
   plan-room run and once each afternoon (bid-alerts, 1 PM Central hour). PLANPICK_LIST_OFF=1 = off. ── */
const KV_PPLIST = 'gc_planpick_list';
const PP_SRC = { MR: 'MR Plan Room', A2H: 'A2H Plan Room', RKA: 'RKA Plan Room', BARGE: 'Barge Plan Room' };
function ppSrcName(site){ return PP_SRC[site.key] || s(site.name).replace(/\s*\(.*\)\s*$/, '') || 'Plan room'; }
function ppProjKey(url){ try { const u = new URL(url), m = /\/projects\/(\d+)(\/|$)/.exec(u.pathname); return m ? low(u.hostname).replace(/^www\./, '') + '#' + m[1] : ''; } catch (e) { return ''; } }
function ppListRecord(site, p){
  let host = ''; try { host = new URL(p.url).hostname; } catch (e) {}
  const src = ppSrcName(site);
  return { id: itemId('pr|' + site.key + '|' + p.id), title: s(p.title).slice(0, 200) || src + ' project ' + p.id, source: src, sourceKind: 'invitation', sourceRef: site.name + ' — GrayCo’s project list',
    type: /insurance|claim/i.test(s(p.title) + ' ' + s(p.description)) ? 'insurance' : 'commercial', owner: s(p.company), gc: '', address: '', city: s(p.city), state: s(p.state), zip: '',
    bidDue: s(p.due), preBid: '', trades: [], scope: s(p.description).slice(0, 600), bidNumber: s(p.number), contact: { name: '', email: '', phone: '' }, estValue: null,
    plansLinks: [{ url: p.url, label: 'Open on ' + src, board: src, host }], files: [], emails: [], emailIds: [], watchKeys: ['pr:' + site.key + ':' + p.id],
    notes: ['From ' + site.name + ' (GrayCo’s signed-in project list).' + (p.location ? ' Location: ' + p.location + '.' : '')], origin: 'api', addendum: 0, ppProject: { site: site.key, id: s(p.id) } };
}
/* a lead that already has this plan-room project (any status: new, imported, dismissed, merged) */
function ppKnownLead(items, site, p){
  const wk = 'pr:' + site.key + ':' + p.id, pk = ppProjKey(p.url), id = itemId('pr|' + site.key + '|' + p.id);
  return arr(items).find(x => x && (x.id === id || arr(x.watchKeys).indexOf(wk) >= 0 || (pk && arr(x.plansLinks).some(l => ppProjKey(s(l && l.url)) === pk)) || (pk && arr(x.gcs).some(g => ppProjKey(s(g && g.link)) === pk)))) || null;
}
async function ppPortalJobs(){
  if (exports._test && exports._test.ppJobs) return arr(await exports._test.ppJobs());
  try { const r = await sb('sp_rows?collection=eq.jobs&select=job_id,data&limit=2000'); if (!r.ok) return null; return arr(await r.json()).map(x => Object.assign({ id: s(x && x.job_id) }, (x && x.data) || {})); } catch (e) { return null; }
}
function ppOnPortal(jobs, rec, p){
  const pk = ppProjKey(p.url);
  const byLink = arr(jobs).find(j => j && !/^(deleted|archived)$/i.test(s(j.status)) && pk && arr(j.plansLinks).some(l => ppProjKey(s(l && (l.url || l))) === pk));
  if (byLink) return { id: s(byLink.id), title: s(byLink.title), why: 'the same plan-room project' };
  try { const d = require('./_lib/bsfill.js').dupOf({ title: rec.title, address: [rec.address, rec.city, rec.state].filter(Boolean).join(', ') }, jobs); if (d && d.why !== 'title') return d; } catch (e) {}
  return null;
}
async function ppListRecords(opt){
  opt = opt || {};
  const out = { sites: {}, records: [], known: 0, onPortal: 0, tooFar: 0, closed: 0 };
  if (env('PLANPICK_OFF') === '1' || env('PLANPICK_LIST_OFF') === '1') return Object.assign(out, { off: true });
  const now = exports._now ? exports._now() : Date.now(), today = ppCentralDay(now), E = opt.env || await ppEnv(true);
  const sites = PPL().sites(E).filter(st => (st.kind === 'repro' || s(st.list)) && PPL().srcOf(st, E));
  if (!sites.length) return out;
  const deps = ppDeps({ env: E, budgetMs: opt.budgetMs || 300000 }); deps.sessions = opt.sessions || {}; deps.jars = await ppJars();   /* patch PLANACCESS */
  const items = arr(await kvGet(KV)), seen = Object.assign({}, (await kvGet(KV_PPLIST)) || {}), jobs = await ppPortalJobs(), cand = [];
  for (const site of sites) {
    let r; try { r = await PPL().listOpen(site, deps); } catch (e) { r = { state: 'error', msg: s(e && e.message).slice(0, 160), projects: [] }; }
    const st = out.sites[site.key] = { state: r.state, msg: s(r.msg).slice(0, 200), listed: arr(r.projects).length, fresh: 0 };
    if (/^(badlogin|captcha|twofa|planholder)$/.test(r.state)) { try { await PPA().notify({ kind: 'site', siteKey: site.key, siteName: site.name, state: r.state, msg: r.msg }, opt.sender); } catch (e) {} }
    if (r.state !== 'ok') continue;
    const mine = seen[site.key] = Object.assign({}, seen[site.key] || {});
    for (const p of arr(r.projects)) {
      if (mine[p.id]) continue;
      mine[p.id] = today;
      if (p.closed || (/^\d{4}-\d{2}-\d{2}/.test(s(p.due)) && s(p.due).slice(0, 10) < today)) { out.closed++; continue; }
      const rec = ppListRecord(site, p);
      if (ppKnownLead(items, site, p)) { out.known++; continue; }   /* already a lead (or dismissed / archived: never back) */
      const pj = jobs ? ppOnPortal(jobs, rec, p) : null; if (pj) { out.onPortal++; continue; }
      st.fresh++; cand.push(rec);
    }
    Object.keys(mine).forEach(k => { if (mine[k] < new Date(now - 400 * 864e5).toISOString().slice(0, 10)) delete mine[k]; });
  }
  out.sessions = await ppKeepSessions(deps.sessions, E, opt.sender);   /* patch PLANACCESS */
  /* the same distance rule as the public plan rooms */
  if (cand.length) {
    let settings = DEFAULT_SETTINGS; try { settings = Object.assign({}, DEFAULT_SETTINGS, (await kvGet(KV_SET)) || {}); } catch (e) {}
    for (let i = 0; i < cand.length; i += 20) {
      const g = await radiusGate(cand.slice(i, i + 20).map(r => ({ city: r.city, state: r.state, project_name: r.title, _r: r })), settings);
      g.leads.forEach(l => out.records.push(l._r)); out.tooFar += g.dropped.length;
    }
  }
  out.save = async () => { await kvCas(KV_PPLIST, v => { v = v && typeof v === 'object' ? v : {}; Object.keys(seen).forEach(k => { if (seen[k] && typeof seen[k] === 'object') v[k] = Object.assign({}, v[k] && typeof v[k] === 'object' ? v[k] : {}, seen[k]); }); return v; }); };
  return out;
}
/* the new leads it made → their plans (planRoomAuto in afterStore takes the first two; the rest here) */
async function ppListPickup(results, stored, opt){
  const byId = {}; arr(stored).forEach(x => { if (x && x.id) byId[x.id] = x; });
  const added = arr(results).filter(r => r && r.action === 'added' && byId[r.id]).map(r => byId[r.id]);
  const auto = added.filter(it => !it.planRoom && it.status !== 'dismissed' && PRL().autoUrl(it)).slice(0, 2).map(it => it.id);
  const rest = added.filter(it => auto.indexOf(it.id) < 0 && it.ppProject).map(it => it.id);
  if (!rest.length) return { n: 0 };
  return Object.assign({ n: rest.length }, await planPickRun(rest, { by: 'Plan pickup (new plan-room lead)', budgetMs: (opt && opt.budgetMs) || 300000, env: opt && opt.env, deadline: opt && opt.deadline }));   /* patch PLANFIX2: + deadline */
}
async function planRoomLeads(opt){
  opt = opt || {};
  const L = await ppListRecords(opt);
  const out = { sites: L.sites, found: L.records.length, known: L.known, onPortal: L.onPortal, tooFar: L.tooFar, closed: L.closed, added: 0 };
  if (L.off) return Object.assign(out, { off: true });
  if (L.records.length) {
    const results = []; let stored = [];
    await kvCas(KV, v => { let list = arr(v); results.length = 0; L.records.forEach(r => { const o = upsert(list, r); list = o.items; results.push(o); }); stored = list; return list; });
    try { out.after = await afterStore(results, stored); } catch (e) { out.afterError = s(e && e.message); }
    out.added = results.filter(x => x.action === 'added').length; out.merged = results.filter(x => x.action === 'merged' || x.action === 'same').length; out.ids = results.filter(x => x.action === 'added').map(x => x.id);
    try { out.plans = await ppListPickup(results, stored, opt); } catch (e) { out.plansError = s(e && e.message); }
  }
  if (L.save) await L.save();
  return out;
}
/* bid-alerts (every 10 minutes) → once each afternoon, the first run in the 1 PM Central hour */
async function planRoomLeadsDaily(){
  if (env('PLANPICK_OFF') === '1' || env('PLANPICK_LIST_OFF') === '1') return { off: true };
  const now = exports._now ? exports._now() : Date.now();
  let h = -1; try { h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(now)) % 24; } catch (e) {}
  if (h !== 13) return { skipped: 'not 1 PM Central' };
  const day = ppCentralDay(now); let mine = false;
  await kvCas(KV_PPLIST, v => { v = v && typeof v === 'object' ? v : {}; if (v._day === day) return undefined; v._day = day; mine = true; return v; });
  if (!mine) return { skipped: 'done today' };
  if (await handOff(JSON.stringify({ type: 'planpick.list', by: 'Plan-room project list (afternoon)' }))) return { handedOff: true };
  return await planRoomLeads({ budgetMs: 20000 });
}

/* a plan-room e-mail to bids@ → its plan links onto the matching lead, or a question */
async function planPickMail(mail, results){
  if (env('PLANPICK_OFF') === '1' || !PPL().isPlanMail(mail)) return null;
  const items = arr(await kvGet(KV)), ref = PPL().refOf(mail), own = arr(results).map(r => r && r.id).filter(Boolean);
  const m = PPL().matchLead(items, ref, { normTitle, ownItemId: own.length === 1 ? own[0] : '' });
  const links = PPL().mailLinks(mail);
  if (!m.item) {
    const q = { id: 'ppq' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), at: nowIso(), subject: s(mail.subject).slice(0, 200), from: low(mail.from && mail.from.email), links: links.slice(0, 15), ref: { projects: ref.projects, bidNumber: ref.bidNumber, title: ref.title }, candidates: arr(m.candidates), state: 'open' };
    await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; v.questions = arr(v.questions).concat([q]).slice(-100); return v; });
    try { await PPA().notify({ kind: 'question', qid: q.id, subject: q.subject }); } catch (e) {}   /* patch PPLOGIN: the office + the estimators hear it the normal way too */
    try { await require('./portal.js')._core.officeTodo('planpick_' + q.id, '📐 Which lead are these plans for? ' + q.subject.slice(0, 120), 'A plan-room e-mail with plan links reached bids@, and the CRM is not sure which lead it belongs to' + (q.candidates.length ? ' (maybe: ' + q.candidates.map(c => c.title).join(' · ') + ')' : '') + '. Pick the lead in ⚙ Admin settings → 📐 Plan rooms → Questions (office / estimator); the plans are fetched then.'); } catch (e) {}
    return { question: q.id, candidates: q.candidates.length };
  }
  const have = arr((await ppStore(m.item.id)).files);
  const r = await PPL().fromMail(mail, m.item, ppDeps({ have, by: 'Plan pickup (e-mail)', budgetMs: 600000, env: await ppEnv(true) }));
  const st = await ppSave(m.item.id, Object.assign({ site: '', siteKey: '' }, r), 'Plan pickup (e-mail)', { title: s(m.item.title), via: 'e-mail' });
  await ppAlerts(m.item, r, have);   /* patch PPLOGIN */
  await ppPreBid(m.item.id, r);   /* patch PREBID */
  return { itemId: m.item.id, how: m.how, added: arr(r.files).length, state: st && st.state };
}
/* patch PDFOPEN (owner 12/10: "me as the admin i want to open up pdfs from here, everyone else make them download"): how a PDF on the
   📐 Plans list opens for this person — by role, never a name: Owners (admin) and executives → 'inline' (opens in the CRM's viewer, with
   ⬇ Download beside it); every other staff role → 'download' (saved as a file, no viewer). Other file types are not affected. */
function pdfOpenOf(R){ return R && (R.owner || R.exec) ? 'inline' : 'download'; }
async function ppWho(who){ const w = Object.assign({}, who); if (!w.admin && !w.office) w.estimator = await isEstimator(w.email); return w; }
function ppMayCheck(w, it){ return !!(w.admin || w.office || (it && low(it.estimatorEmail) === low(w.email)) || (w.estimator && !(it && s(it.estimatorEmail)))); }
/* ── patch PLANFIX2: 🔄 Re-read the bid e-mail — the lead's stored e-mail copies (crm-files text: the text part + the project links the
   reading found) → the link extraction again (plan-room, PlanHub and BuildingConnected project links; nothing is fetched from those sites).
   A link the stored copy does not hold cannot be got back: the HTML part of an e-mail was never kept. ── */
function ppRawRefs(it){ return uniqBy([s(it && it.rawRef)].concat(arr(it && it.emails).map(e => s(e && e.rawRef))).filter(r => /^sb:crm-files\/[A-Za-z0-9._-]+$/.test(r)), x => x).slice(-10); }
function ppMayReread(who, R){ return !!(who && (who.admin || who.office || who.estimator || (R && (R.pm || R.estimator || R.office || R.owner || R.exec)))); }
async function ppLoadRef(ref){
  if (exports._test && exports._test.loadRef) return exports._test.loadRef(ref);
  const m = /^sb:crm-files\/(.+)$/.exec(s(ref)); if (!m) return null;
  try { const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + m[1], { headers: svcH() }); if (!r.ok) return null; return Buffer.from(await r.arrayBuffer()); } catch (e) { return null; }
}
async function ppReread(id, by){
  const items = arr(await kvGet(KV)), it = items.find(x => x && x.id === id);
  if (!it) return { code: 404, error: 'No Lead Inbox record for this lead — it did not come from a bid e-mail.' };
  const refs = ppRawRefs(it);
  if (!refs.length) return { ok: true, read: 0, found: 0, added: [], why: 'No stored copy of a bid e-mail on this lead.' };
  const seenMail = {}; let read = 0; const kinds = { repro: [], board: [] };
  for (const ref of refs) {
    const buf = await ppLoadRef(ref); if (!buf || !buf.length) continue; read++;
    const text = buf.toString('utf8').slice(0, 400000), fm = /^From:[^\n<]*<([^>\s]+)>/m.exec(text), from = low(fm ? fm[1] : '');
    const pj = await DL().projectLinks({ text, html: '', from: { email: from, domain: from.replace(/^.*@/, '') } }, {});   /* no fetch: nothing is followed */
    const mates = items.filter(x => x && (s(x.rawRef) === ref || arr(x.emails).some(e => s(e && e.rawRef) === ref))).length;
    seenMail[ref] = mates;
    pj.forEach(l => { const k = l.kind === 'board' ? 'board' : 'repro'; if (!kinds[k].some(y => y.url === l.url)) kinds[k].push(Object.assign({ mates }, l)); });
  }
  if (!read) return { ok: true, read: 0, found: 0, added: [], why: 'The stored e-mail copy could not be read.' };
  const pick = list => { if (!list.length) return null; const p = DL().pickFor(it.title, list); if (p) return p; return list.length === 1 && list[0].mates <= 1 ? list[0] : null; };
  const want = [pick(kinds.repro), pick(kinds.board)].filter(Boolean);
  const found = kinds.repro.length + kinds.board.length, have = {}; arr(it.plansLinks).forEach(l => { have[ppLinkKey(l && l.url)] = 1; });
  const add = want.filter(l => !have[ppLinkKey(l.url)]).map(l => ({ url: l.url, label: l.kind === 'board' ? l.board + ' project page' + (l.tracked ? ' (e-mail link)' : '') : 'Plan room project page', board: l.board, host: l.host, via: 'Re-read by ' + s(by).slice(0, 60) }));
  if (!add.length) return { ok: true, read, found, added: [], why: found ? (want.length ? 'The lead already has that link.' : 'The e-mail lists ' + found + ' project link' + (found === 1 ? '' : 's') + ', but none is surely this project — open the e-mail and add the link by hand.') : 'The stored copy of the e-mail holds no plan-room, PlanHub or BuildingConnected project link (only its text part was kept, and a link that was only in its HTML cannot be got back).' };
  let after = null;
  await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === id); if (!x) return undefined; x.plansLinks = add.concat(arr(x.plansLinks)).slice(0, 30); x.history = arr(x.history).concat([{ at: nowIso(), type: 'reread', text: ('🔄 Re-read the bid e-mail (' + s(by).slice(0, 60) + '): ' + add.map(l => l.label).join(', ')).slice(0, 300) }]).slice(-40); x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); after = x; return list; });
  let plans = null; if (after) { try { plans = await planRoomAuto([after]); } catch (e) { plans = { error: s(e && e.message).slice(0, 160) }; } }   /* a plan-room link → the 📐 read + the plan pickup; PlanHub / BuildingConnected → "open in …" */
  return { ok: true, read, found, added: add.map(l => ({ url: l.url, label: l.label, board: l.board })), plans: plans ? { handedOff: plans.handedOff || 0, read: plans.read || 0 } : null };
}
async function planPickApi(event, qs, C){
  const who0 = await (exports._test.staffAuth || staffAuth)(event); if (!who0.ok) return J(who0.code, { error: who0.error }, C);
  if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
  const who = await ppWho(who0), P = PPL(), E = await ppEnv(false);   /* patch PPLOGIN: + the CRM's plan rooms (never decrypted here) */
  const pp = (await kvGet(KV_PP)) || {};
  const R = await ppRole(who), can = ppCan(R); if (R.estimator && !who.admin && !who.office) who.estimator = true;   /* patch PPLOGIN (the people list's Estimator role too) */
  if (event.httpMethod === 'GET') {
    if (qs.ready) {   /* patch PPLOGIN: 📢 Ready to post. patch BPREADY (owner 12/28: the assistant PM will estimate): anyone else reads only the bid cards they are the assigned estimator of, or sent in */
      const role = !!(R.owner || R.exec || R.office || R.estimator || R.adm);
      try { const RV = Object.assign({}, R, { email: who.email, name: who.name }); let drafts = await PPR().list(RV, ppReadyCtx());
        if (!role) { drafts = arr(drafts).filter(d => d && d.group === 'bid'); if (!drafts.length) return J(200, { ok: true, drafts: [], bp: null }, C); }   /* patch READYEMPTY: nothing ready is an empty list, not a refusal */
        let bp = null; try { bp = await require('./_lib/bidready.js').page(RV); } catch (e) {}   /* patch BPREADY */
        return J(200, { ok: true, drafts, bp }, C); } catch (e) { return J(500, { error: 'Could not read the drafts.' }, C); } }
    if (qs.rooms) return ppRoomsApi(qs, who, R, E, C);   /* patch PLANACCESS: 📐 Plan rooms for the people who use them */
    if (qs.admin) {
      if (!R.adm) return J(403, { error: 'Only an Admin opens the 📐 plan rooms — ask an admin.', askAdmin: true }, C);   /* patch BIDFULL: the plan-room list (sign-in pages, logins' state) — the Admin role only */
      let log = []; if (can.change) { try { const L = await PPLG().load(); if (L.ok) log = PPLG().logOf(L.rec); } catch (e) {} }
      return J(200, { ok: true, sites: ppSitesView(P.status(E)), can, roomsWhy: s(E.roomsWhy), log, notes: who.admin ? arr(pp.notes).filter(n => n.state === 'open') : [], questions: arr(pp.questions).filter(q => q.state === 'open'), leads: Object.keys(pp.leads || {}).slice(0, 200).map(k => Object.assign({ id: k }, pp.leads[k])) }, C);
    }
    const id = s(qs.id).slice(0, 100); if (!id) return J(400, { error: 'Which lead?' }, C);
    const it = arr(await kvGet(KV)).find(x => x && x.id === id) || null, st = await ppStore(id);
    const so = it ? ppSiteOf(it, E) : (s(qs.url) ? P.siteFor(s(qs.url), E) : null);
    const src = so ? P.srcOf(so, E) : '';
    if (!R.adm) { const strip = x => { if (!x || typeof x !== 'object') return x; const y = Object.assign({}, x); delete y.page; delete y.url; delete y.login; return y; };   /* patch BIDFULL: no plan-site / plan-room address for anyone but an Admin (downloaded files stay) */
      st.files = arr(st.files).map(strip); st.listed = arr(st.listed).map(strip); if (pp.leads && pp.leads[id]) pp.leads = Object.assign({}, pp.leads, { [id]: strip(pp.leads[id]) }); }
    return J(200, { ok: true, id, files: P.visibleFiles(st.files, who, it), hidden: arr(st.files).length - P.visibleFiles(st.files, who, it).length, listed: arr(st.listed).slice(0, 200), status: (pp.leads || {})[id] || null,
      site: so ? { key: so.key, name: so.name, userVar: so.userVar, passVar: so.passVar, set: !!src, src, kind: so.kind, blocked: s(so.blocked) } : null, canCheck: ppMayCheck(who, it) && !(so && P.isLinkOnly(so)), notes: who.admin ? arr(pp.notes).filter(n => n.state === 'open' && n.itemId === id) : [],
      can, addRoom: R.adm && !src && !(so && P.isLinkOnly(so)) ? ppSuggest(it, s(qs.url), so) : null, askAdmin: !R.adm && !src && !!so, pdfOpen: pdfOpenOf(R),
      nextRun: PP_NEXT, open: !!(it && /^(new|imported)$/.test(s(it.status))), mails: it ? ppRawRefs(it).length : 0, canReread: !!it && ppMayReread(who, R) }, C);   /* patch PLANFIX2 */
  }
  let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
  const op = s(b.op), by = s(who.name) || who.email;
  if (/^(login\.|room\.)/.test(op)) return ppLoginApi(op, b, who, R, can, C);   /* patch PPLOGIN */
  if (/^ready\./.test(op)) {   /* patch PPLOGIN: 📢 Ready to post — 📢 Post / ✕ Not for portal / ✏️ Review posted */
    const RR = Object.assign({}, R, { email: who.email, name: who.name }), id = s(b.id).slice(0, 100), X = ppReadyCtx();
    if (op === 'ready.p10') {   /* patch RESBIDS (owner 12/16): a lead set to priority 10 → ONE pre-filled ✅ Approvals card for the person who set it (_lib/p10card.js) — never a post */
      if (!(R.owner || R.exec || R.office || R.estimator || R.pm)) return J(403, { error: 'Only staff who set priorities make the card.' }, C);
      /* patch BPREADY (owner 12/28): a commercial lead an Owner / Admin sets to 10 = the approval, it goes on by itself with the next run; anyone else → the admins' card */
      const BR = require('./_lib/bidready.js'), lid = s(b.leadId).slice(0, 120); let ln = null; try { ln = await require('./_lib/prio10.js').leadNow(lid); } catch (e) { return J(503, { error: 'The lead could not be read. Try again.' }, C); }
      const lk = ln && ln.lead ? require('./_lib/resbids.js').kindOf(ln.lead) : 'commercial'; let ra = false; if (lid && lk === 'commercial' && b.auto !== true) { try { ra = await BR.isAdmin(who); } catch (e) { ra = false; } }
      if (ra) { const jobs = await ppPortalJobs(); if (jobs === null) return J(503, { error: 'The bid portal could not be read. Try again.' }, C); return J(200, await BR.approve(ln && ln.lead ? s(ln.lead.id) : lid, who, ln, jobs), C); }
      const r = await require('./_lib/p10card.js').create(lid, { email: who.email, name: who.name, claim: b.claim === true }, X);
      return r && r.code ? J(r.code, { error: r.error }, C) : J(200, r, C);
    }
    const BR = require('./_lib/bidready.js');   /* patch BPREADY */
    const r = op === 'ready.undo10' ? await BR.undo(s(b.leadId).slice(0, 120), who) : op === 'ready.save' ? await BR.save(id, RR, b, X) : op === 'ready.postall' ? (RR.adm ? await BR.postAll(RR, X) : { code: 403, error: 'Only an Owner or Admin posts them.' }) : op === 'ready.inv' ? await require('./_lib/inviteok.js').open(who, s(b.jobId).slice(0, 120)) : op === 'ready.invsend' ? await require('./_lib/inviteok.js').send(who, { jobId: s(b.jobId).slice(0, 120), picks: b.picks }, X) : op === 'ready.invno' ? await require('./_lib/inviteok.js').notNow(who, s(b.jobId).slice(0, 120)) :   /* patch SUBSORT: a 10's matching subs, an Admin sends them */
      op === 'ready.post' ? await PPR().post(id, RR, X, { vis: s(b.vis) }) : op === 'ready.dismiss' ? await PPR().dismiss(id, RR, X) : op === 'ready.done' ? await ppReadyDone(id, s(b.jobId).slice(0, 120), RR, X) : { code: 400, error: 'Unknown action.' };
    return r && r.code ? J(r.code, Object.assign({ error: r.error }, r.noPlans ? { noPlans: r.noPlans } : {}, r.plansUnsure ? { plansUnsure: true } : {}), C) : J(200, r || { ok: true }, C);
  }
  if (op === 'check') {
    const id = s(b.id).slice(0, 100); let it = arr(await kvGet(KV)).find(x => x && x.id === id) || null, pseudo = null;
    if (!it && s(b.leadId) && /^https:\/\//.test(s(b.url))) { const pid = 'crm:' + s(b.leadId).slice(0, 80); it = { id: pid, title: s(b.title).slice(0, 200), plansLinks: [{ url: s(b.url) }] }; pseudo = { [pid]: it }; }
    if (!it) return J(404, { error: 'No Lead Inbox record for this lead (and no plan room link given).' }, C);
    if (!ppMayCheck(who, it)) return J(403, { error: 'Owners, the office and the bid’s estimator check for new plans.' }, C);
    if (!(await prBudget('hand'))) return J(429, { error: 'Plan rooms were opened 60 times in the last hour — try again in a while.' }, C);
    if (b.inline !== true && !pseudo && await handOff(JSON.stringify({ type: 'planpick.run', ids: [it.id], by }))) { await ppSave(it.id, { state: 'running', msg: '⏳ Checking the plan room…', site: s(((pp.leads || {})[it.id] || {}).site) }, by); return J(202, { ok: true, started: true, id: it.id }, C); }
    const r = await planPickRun([it.id], { by, budgetMs: 20000, pseudo, sender: who });
    return J(200, { ok: true, result: r, status: ((await kvGet(KV_PP)) || {}).leads ? ((await kvGet(KV_PP)).leads || {})[it.id] : null }, C);
  }
  if (op === 'reread') {   /* patch PLANFIX2: 🔄 Re-read the bid e-mail */
    if (!ppMayReread(who, R)) return J(403, { error: 'Owners, the office, PMs and estimators re-read a bid e-mail.' }, C);
    const r = await ppReread(s(b.id).slice(0, 100), by);
    return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C);
  }
  if (op === 'answer') {
    if (!(who.admin || who.office || who.estimator)) return J(403, { error: 'The office or an estimator picks the lead.' }, C);
    const q = arr(pp.questions).find(x => x && x.id === s(b.qid)); if (!q || q.state !== 'open') return J(404, { error: 'That question is answered already.' }, C);
    const it = s(b.itemId) ? arr(await kvGet(KV)).find(x => x && x.id === s(b.itemId)) : null;
    await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; const x = arr(v.questions).find(y => y && y.id === q.id); if (!x) return undefined; x.state = it ? 'answered' : 'dismissed'; x.itemId = it ? it.id : ''; x.by = by; x.answeredAt = nowIso(); return v; });
    if (!it) return J(200, { ok: true, dismissed: true }, C);
    const mail = { subject: q.subject, text: '', html: arr(q.links).map(l => '<a href="' + s(l.url).replace(/"/g, '&quot;') + '">' + s(l.text).replace(/[<>]/g, '') + '</a>').join(' ') };
    const have0 = arr((await ppStore(it.id)).files);
    const r = await PPL().fromMail(mail, it, ppDeps({ have: have0, by: by + ' (e-mail answer)', budgetMs: 20000, env: await ppEnv(true) }));
    const st = await ppSave(it.id, r, by, { title: s(it.title), via: 'e-mail' });
    await ppAlerts(it, r, have0, who);   /* patch PPLOGIN */
    await ppPreBid(it.id, r);   /* patch PREBID */
    return J(200, { ok: true, added: arr(r.files).length, status: st }, C);
  }
  if (op === 'note') {
    if (!who.admin) return J(403, { error: 'Owners only.' }, C);
    let hit = null; await kvCas(KV_PP, v => { v = v && typeof v === 'object' ? v : {}; const n = arr(v.notes).find(x => x && x.id === s(b.id)); if (!n) return undefined; n.state = b.done ? 'done' : 'dismissed'; n.by = by; n.doneAt = nowIso(); hit = n; return v; });
    return hit ? J(200, { ok: true, note: hit }, C) : J(404, { error: 'No such note.' }, C);
  }
  return J(400, { error: 'Unknown action.' }, C);
}

/* ── patch PPLOGIN: plan-room logins entered in the CRM (owner 12/8: "These should go in CRM same way everything else does, same alerts etc.")
   Who (by role, never a name): ADD a plan room / a login for a plan room that has none, and Test sign-in — Owners, executives, the office,
   PMs; CHANGE or REMOVE a saved login — Owners and executives; an estimator ASKS (a To-Do for the office / Owners). The password goes to
   _lib/pplogin.js (encrypted, server-only) and never comes back: answers carry set / not set, where from, a masked login, "saved <date> by
   <title>". A new plan room / login → a pickup right away for that lead and the open leads on the same plan room. */
/* patch BIDFULL (owner 12/11: "only admins can get into the plan sites from the CRM"): adding / changing a login, Test sign-in, the open-site
   links and the 📐 Plan rooms list are now the Admin ROLE only; Office / PMs / estimators ask an admin. Plan files already downloaded stay visible. */
async function ppRole(who){
  const r = { owner: !!who.admin && !who.exec, exec: !!who.admin && !!who.exec, office: !!who.office, pm: /^(pm|project ?manager|apm|senior ?pm)/i.test(s(who.role)), estimator: !!who.estimator, title: '' };
  let u = null; try { u = arr((await (exports._test.ppUsers || (async () => arr((await require('./portal.js')._core.kvRead(['users'])).users)))())).find(x => x && low(x.email) === low(who.email)) || null; } catch (e) { u = null; }
  if (u && !r.pm) { try { const PE = require('./_lib/people.js'); r.pm = PE.isPm(u) || PE.isApm(u); } catch (e) {} }
  if (u && !r.estimator) r.estimator = /estimat/i.test([u.role, u.profile, u.title].map(s).join(' '));
  r.title = s(u && (u.title || u.jobTitle)).replace(/\s+/g, ' ').slice(0, 60) || (r.owner ? 'Owner' : r.exec ? 'Executive' : r.office ? 'Office' : r.pm ? 'Project Manager' : r.estimator ? 'Estimator' : 'Staff');
  r.adm = bfAdmin(who);   /* patch BIDFULL: the Admin ROLE (never a name or an e-mail list) */
  return r;
}
function ppCan(R){ const add = !!R.adm; return { add, test: add, change: add, open: add, request: !add }; }   /* patch BIDFULL (owner 12/11: only Admins get into the plan sites from the CRM): add / change / Test sign-in / open — the Admin ROLE; everyone else asks an admin */
/* the page's view of the plan rooms: no variable values, no login, no password */
function ppSitesView(list){ return arr(list).map(x => ({ key: x.key, name: x.name, kind: x.kind, blocked: s(x.blocked), login: x.login, custom: !!x.custom, set: !!x.set, src: x.src, envSet: !!x.envSet, saved: !!x.saved, unreadable: !!x.unreadable, userMask: x.userMask, savedAt: x.savedAt, savedBy: x.savedBy, test: x.test ? { state: s(x.test.state), msg: s(x.test.msg), at: s(x.test.at) } : null, userVar: x.userVar, passVar: x.passVar, urlVar: x.urlVar, userSet: !!x.userSet, passSet: !!x.passSet })); }
function ppHostOk(h){ return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !/^(localhost|.*\.local|.*\.internal|.*\.localdomain)$/.test(h) && !/^\d+\.\d+\.\d+\.\d+$/.test(h) && !/(^|\.)grayco-cs\.com$|(^|\.)supabase\.co$|(^|\.)netlify\.app$/.test(h); }
function ppUrlOk(u){ try { const x = new URL(s(u)); return x.protocol === 'https:' && !x.username && !x.password && ppHostOk(low(x.hostname)) ? x : null; } catch (e) { return null; } }
/* "＋ Add this plan room": the name and sign-in page from the lead's link (the person can change both) */
function ppSuggest(it, url, so){
  if (so) return { known: true, key: so.key, name: so.name, login: so.login };
  const links = arr(it && it.plansLinks).map(l => s(l && l.url)).concat(arr(it && it.gcs).map(g => s(g && g.link))).concat([s(it && it.planRoom && it.planRoom.url), s(url)]);
  for (const u of links) { const x = ppUrlOk(u); if (!x) continue; const h = low(x.hostname).replace(/^www\./, ''); if (/buildingconnected|planhub|isqft|constructconnect|bidclerk|sam\.gov|dodge/.test(h)) continue;
    const repro = PRL().classify(u); return { known: false, key: '', name: h + ' plan room', login: x.origin + (repro && repro.ok && repro.kind === 'repro' ? '/auth/login' : '/'), host: h, from: x.origin + x.pathname.slice(0, 120) }; }
  return null;
}
/* the open leads on one plan room (to pick up right after its login is saved) */
async function ppLeadsOn(key, E, firstId){
  const today = ppCentralDay(exports._now ? exports._now() : Date.now());
  const ids = arr(await kvGet(KV)).filter(x => x && x.id && !x.stub && /^(new|imported)$/.test(s(x.status)) && !(/^\d{4}-\d{2}-\d{2}$/.test(s(x.bidDue).slice(0, 10)) && s(x.bidDue).slice(0, 10) < today))
    .filter(x => { const so = ppSiteOf(x, E); return so && so.key === key; }).map(x => x.id);
  if (firstId && ids.indexOf(firstId) > 0) { ids.splice(ids.indexOf(firstId), 1); ids.unshift(firstId); }
  return ids.slice(0, 25);
}
/* ── patch PLANACCESS (owner 12/14: "Make sure all PMs and estimators that need to get into our plan rooms for plans or for sending bids in
   can get in and stay signed in to those plan rooms"). WHO, by ROLE (never a name): Admins (and Owners / executives) add / change / remove as
   before; PMs, APMs and estimators (and Admins) USE a saved login — 📐 Plan rooms list (Leads, a lead, the bid job's plan links): Open sign-in
   page, Copy login, Copy password. The value comes from the server only on that click (op room.reveal), is logged BEFORE it leaves (name,
   title, when, plan room, login or password — never the value), at most 40 copies per person per hour, never in a list answer. Office,
   field, subs and customers: no (a sub / customer is not on the staff list at all — staffAuth refuses them). "Team access" (admin): which
   staff have their own account on a per-person plan room (BuildingConnected, PlanHub, ConstructConnect …). ── */
const PP_TEAM = { BC: 1, PLANHUB: 1, CCONNECT: 1, PROCORE: 1, DODGE: 1 };
function ppUse(R){ return !!(R && (R.adm || R.owner || R.exec || R.pm || R.estimator)); }
async function ppStaffList(){
  let users = []; try { users = arr(await (exports._test.ppUsers || (async () => arr((await require('./portal.js')._core.kvRead(['users'])).users)))()); } catch (e) { users = []; }
  return users.filter(u => u && s(u.email) && u.active !== false && !u.terminated && !u.disabled).map(u => ({ email: low(u.email), name: s(u.name).slice(0, 80) || low(u.email).split('@')[0], role: s(u.title || u.role).slice(0, 40), u }));
}
function ppTeamRole(u){ let pm = false; try { const PE = require('./_lib/people.js'); pm = PE.isPm(u) || PE.isApm(u); } catch (e) {} return pm || /estimat|project ?manager|\bapm\b|\bpm\b|admin|owner/i.test([u.role, u.profile, u.title].map(s).join(' ')); }
async function ppRoomsApi(qs, who, R, E, C){
  if (!ppUse(R)) return J(403, { error: 'Plan room logins are for PMs, APMs, estimators and Admins.' }, C);
  const P = PPL(), RM = E.rooms || {}, meta = RM.meta || {}, saved = RM.saved || {}, bad = RM.bad || {};
  const staff = await ppStaffList(), nameOf = e => { const x = staff.find(p => p.email === e); return x ? x.name : e.split('@')[0]; };
  const sites = P.status(E).map(x => { const m = meta[x.key] || {}, has = x.src === 'crm' || x.src === 'env' || (x.kind === 'linkonly' && !!saved[x.key] && !bad[x.key]);
    return { key: x.key, name: x.name, kind: x.kind, login: x.login, custom: !!x.custom, saved: has, userMask: has ? s(x.userMask) : '', teamSite: !!PP_TEAM[x.key],
      team: arr(m.team).map(e => ({ email: R.adm ? e : '', name: nameOf(e), me: e === low(who.email) })), fail: m.auto && m.auto.state === 'badlogin' ? { at: s(m.auto.at), msg: s(m.auto.msg) } : null }; });
  let match = ''; if (s(qs.url)) { const so = P.siteFor(s(qs.url), E); if (so) match = so.key; }
  const out = { ok: true, sites, match, can: { use: true, admin: !!R.adm }, roomsWhy: s(E.roomsWhy), tip: 'Tick “Keep me signed in” / “Remember me” on the site.' };
  if (R.adm) {
    try { const L = await PPLG().load(); out.uses = L.ok ? PPLG().useLogOf(L.rec) : []; } catch (e) { out.uses = []; }
    out.staff = staff.filter(p => ppTeamRole(p.u)).map(p => ({ email: p.email, name: p.name, role: p.role }));
  }
  return J(200, out, C);
}
async function ppLoginApi(op, b, who, R, can, C){
  const P = PPL(), L = PPLG(), me = { email: who.email, title: R.title, name: s(who.name) };
  if (op === 'room.reveal') {   /* patch PLANACCESS: Copy login / Copy password — one value, on a click, logged first */
    if (!ppUse(R)) return J(403, { error: 'Plan room logins are for PMs, APMs, estimators and Admins.' }, C);
    const key = s(b.key).toUpperCase(), field = b.field === 'pass' ? 'pass' : b.field === 'user' ? 'user' : '';
    if (!/^[A-Z0-9]{1,20}$/.test(key) || !field) return J(400, { error: 'Which plan room, login or password?' }, C);
    const E3 = await ppEnv(true), site = P.sites(E3).find(x => x.key === key); if (!site) return J(404, { error: 'No such plan room.' }, C);
    let c = E3.rooms && E3.rooms.logins && E3.rooms.logins[key]; if (!(c && s(c.user) && s(c.pass))) c = env(site.userVar) && env(site.passVar) ? { user: env(site.userVar), pass: env(site.passVar) } : null;
    if (!c) return J(404, { error: 'No login saved for ' + site.name + ' yet — ask an admin to add it in 📐 Plan rooms.' }, C);
    const L0 = await L.load(); if (!L0.ok) return J(503, { error: L0.why }, C);
    if (L.useCount(L0.rec, who.email) >= 40) return J(429, { error: 'That is a lot of copies this hour — try again later (an Admin can see the copy log).' }, C);
    const lg = await L.logUse(key, field, me); if (!lg.ok) return J(503, { error: 'Could not log the copy just now — try again.' }, C);   /* every copy is logged, or nothing leaves */
    return J(200, { ok: true, key, field, site: site.name, value: field === 'pass' ? c.pass : c.user }, Object.assign({ Pragma: 'no-cache' }, C));
  }
  if (op === 'room.team') {   /* patch PLANACCESS: Team access checklist — Admin only */
    if (!R.adm) return J(403, { error: 'Only an Admin changes Team access.' }, C);
    const key = s(b.key).toUpperCase(), E4 = await ppEnv(false); if (!P.sites(E4).some(x => x.key === key)) return J(404, { error: 'No such plan room.' }, C);
    const staff = (await ppStaffList()).map(p => p.email), list = arr(b.emails).map(low).filter(e => staff.indexOf(e) >= 0);
    const r = await L.setTeam(key, list, me); if (!r.ok) return J(/SQL/.test(s(r.why)) ? 503 : 400, { error: r.why }, C);
    return J(200, { ok: true, key, team: r.team }, C);
  }
  if (op === 'room.request') {
    if (!(can.request || can.add)) return J(403, { error: 'Staff only.' }, C);
    const id = s(b.id).slice(0, 100), it = id ? arr(await kvGet(KV)).find(x => x && x.id === id) : null;
    const item = it || { id: s(b.leadId) ? 'crm:' + s(b.leadId).slice(0, 80) : '', leadId: s(b.leadId).slice(0, 80), title: s(b.title).slice(0, 200) };
    const x = ppUrlOk(b.url), siteName = s(b.siteName).slice(0, 80) || (x ? low(x.hostname).replace(/^www\./, '') : '');
    if (!siteName) return J(400, { error: 'Which plan room?' }, C);
    const r = await PPA().notify({ kind: 'request', item, siteKey: s(b.key).toUpperCase() || (x ? low(x.hostname) : siteName), siteName, url: x ? x.href : '', byTitle: R.title }, who);
    return J(200, { ok: true, asked: !!r.sent || !!r.dup, dup: !!r.dup }, C);
  }
  if (/^login\./.test(op) && !can.add) return J(403, { error: 'Only an Admin adds, changes, removes or tests a plan-room login — 📐 ask an admin.' }, C);   /* patch BIDFULL: the Admin role only */
  const E = await ppEnv(false); if (E.roomsWhy && op !== 'login.test') return J(503, { error: E.roomsWhy }, C);
  const all = P.sites(E);
  if (op === 'login.save') {
    if (!can.add) return J(403, { error: 'Only an Admin adds a plan-room login — 📐 ask an admin.' }, C);
    const user = s(b.user), pass = typeof b.pass === 'string' ? b.pass : '';
    if (!user || !pass) return J(400, { error: 'Enter the login and the password.' }, C);
    let site = s(b.key) ? all.find(x => x.key === s(b.key).toUpperCase()) : null, custom = null;
    if (!site) {
      const x = ppUrlOk(b.url); if (!x) return J(400, { error: 'The sign-in page must be an https:// address of the plan room.' }, C);
      const lx = ppUrlOk(b.leadUrl), host = low(x.hostname).replace(/^www\./, ''), lhost = lx ? low(lx.hostname).replace(/^www\./, '') : '';
      site = P.siteFor(x.href, E) || (lx ? P.siteFor(lx.href, E) : null);
      if (!site) { const key = L.keyFor(host, all.map(y => y.key)); const repro = lx ? PRL().classify(lx.href) : null;
        custom = { custom: true, name: s(b.name).replace(/[<>]/g, '').slice(0, 80) || host + ' plan room', login: x.href, hosts: [host].concat(lhost && lhost !== host ? [lhost] : []), kind: repro && repro.ok && repro.kind === 'repro' ? 'repro' : 'generic' };
        site = { key, name: custom.name }; }
    }
    const linkOnly = P.isLinkOnly(site);   /* patch PLANACCESS: a link-only plan room (PlanHub, BuildingConnected) keeps GrayCo's shared login for PEOPLE to copy; the CRM still never signs in there (credsOf) */
    const src = site.userVar ? P.srcOf(site, E) : '';
    if (src && !can.change) return J(403, { error: 'A login is already saved for ' + site.name + '. Only an Admin changes or removes it.' }, C);
    const sv = await L.save(site.key, custom, user, pass, me);
    if (!sv.ok) return J(sv.code || (/SQL/.test(sv.why) ? 503 : 400), { error: sv.why }, C);
    /* the plans: this lead and every open lead on the same plan room, right away (alerts as usual) */
    const E2 = await ppEnv(false), id = s(b.id).slice(0, 100); await bfRooms(E2); const ids = linkOnly ? [] : await ppLeadsOn(site.key, E2, id);   /* patch BIDFULL: the bids' "🔐 Docs need site login" → "📐 saved login" */
    let started = 0, pseudo = null;
    if (!ids.length && !linkOnly && s(b.leadId) && ppUrlOk(b.leadUrl)) { const pid = 'crm:' + s(b.leadId).slice(0, 80); pseudo = { [pid]: { id: pid, leadId: s(b.leadId).slice(0, 80), title: s(b.title).slice(0, 200), plansLinks: [{ url: ppUrlOk(b.leadUrl).href }] } }; }
    if (ids.length && await handOff(JSON.stringify({ type: 'planpick.run', ids, by: s(who.name) || who.email }))) started = ids.length;
    else if (ids.length || pseudo) { try { const rr = await planPickRun(ids.length ? ids.slice(0, 3) : Object.keys(pseudo), { by: s(who.name) || who.email, budgetMs: 20000, pseudo, sender: null }); started = rr.checked || 0; } catch (e) {} }
    const row = ppSitesView(P.status(E2)).find(x => x.key === site.key) || null;
    return J(200, { ok: true, key: site.key, was: sv.was, site: row, pickup: { leads: ids.length || (pseudo ? 1 : 0), started } }, C);
  }
  if (op === 'login.remove') {
    if (!can.change) return J(403, { error: 'Only an Admin removes a saved login.' }, C);
    const key = s(b.key).toUpperCase(); if (!/^[A-Z0-9]{1,20}$/.test(key)) return J(400, { error: 'Which plan room?' }, C);
    const rm = await L.remove(key, me); if (!rm.ok) return J(rm.code || 400, { error: rm.why }, C);
    const E2 = await ppEnv(false), row = ppSitesView(P.status(E2)).find(x => x.key === key) || null; await bfRooms(E2);   /* patch BIDFULL */
    return J(200, { ok: true, key, site: row, envStill: !!(row && row.envSet) }, C);
  }
  if (op === 'login.test') {
    if (!can.test) return J(403, { error: 'Only an Admin tests a plan-room sign-in.' }, C);
    const key = s(b.key).toUpperCase(), E3 = await ppEnv(true), site = P.sites(E3).find(x => x.key === key);
    if (!site) return J(404, { error: 'No such plan room.' }, C);
    if (P.isLinkOnly(site)) return J(200, { ok: true, key, state: 'linkonly', msg: P.linkOnlyMsg(site) }, C);   /* patch PLANFIX2: never signed in to */
    if (!P.credsOf(site, E3)) return J(200, { ok: true, key, state: 'needs-login', msg: 'No login saved for ' + site.name + ' yet.' }, C);
    if (!(await prBudget('hand'))) return J(429, { error: 'Plan rooms were opened 60 times in the last hour — try again in a while.' }, C);
    let lg; try { const S = P._t.session(site, ppDeps({ env: E3 })); lg = await P.login(S); } catch (e) { lg = { state: 'error', msg: 'The sign-in could not be tried just now.' }; }
    const st = s(lg.state), msg = st === 'ok' ? '✓ Signed in to ' + site.name : st === 'badlogin' ? site.name + ' did not accept the sign-in — check the login and password.' : st === 'captcha' || st === 'twofa' ? site.name + ' needs a person (captcha/code) — the CRM cannot get past that.' : s(lg.msg) || 'The sign-in did not work.';
    try { await L.noteTest(key, st, msg, me); } catch (e) {}
    return J(200, { ok: true, key, state: st, msg }, C);
  }
  return J(400, { error: 'Unknown action.' }, C);
}

/* ── staff sign-in (same check as every CRM function) ──────────────────────── */
async function staffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(s(hdrs(event).authorization));
  if (!m) return { ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' };
  const anon = env('SUPABASE_ANON_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
  let user = null;
  try { const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + m[1] } }); if (r.ok) user = await r.json(); }
  catch (e) { return { ok: false, code: 503, error: 'Could not reach the sign-in service.' }; }
  const email = low(user && user.email);
  if (!email) return { ok: false, code: 401, error: 'Your sign-in has expired. Sign in again.' };
  return staffOf(email);
}
/* who this e-mail is on the staff list right now (role, office, Executive): the one rule for a sign-in and for the personal button in a staff e-mail (_lib/mailopen.js) */
async function staffOf(email){
  let role = null, name = '', listed = false, srow = null, down = false, off = false;
  if (sbKey()) {
    try { const r = await sb('gc_staff?select=*&email=eq.' + encodeURIComponent(email)); if (r.ok) { listed = true; const rows = await r.json(); const row = Array.isArray(rows) && rows[0]; if (row && row.active !== false) { role = low(row.role || 'staff'); name = s(row.name); srow = row; } else off = !!row && row.mkt_active !== true; } else if (r.status >= 500 || r.status === 429) down = true; } catch (e) { down = true; }   /* patch OFFICEFULL: * = the profile too */
  }
  if (!listed && !sbKey() && env('STAFF_EMAILS').split(',').map(low).indexOf(email) > -1) role = 'staff';
  /* patch AUTHFIX: the staff list could not be read (database hiccup) → "try again" (503), not "not on the staff list" (403) */
  if (!role && (down || (!listed && sbKey()))) return { ok: false, code: 503, error: 'Could not check the GrayCo staff list just now. Try again.' };
  if (!role) return { ok: false, code: 403, off: off || undefined, error: 'Not on the GrayCo staff list.' };   /* patch MAINTMONEY: off = the row is there, turned off */
  const admins = env('LEAD_ADMINS').split(',').map(low).filter(Boolean);
  const admin = require('./_lib/staff-role.js').isAdmin({ role, email }, admins);   /* patch AUTHFIX: one rule — an owner counts as an admin */
  /* patch OFFICEFULL: who.office — the office works every part of the CRM (_lib/office-access.js; data, never a name) */
  let office = false; if (!admin && srow) { try { office = await require('./_lib/office-access.js').isOffice(email, { row: srow }); } catch (e) { office = false; } }
  const exec = !!(srow && low(srow.admin_tier) === 'executive');   /* patch PPLOGIN: an Executive (admin tier) — not an Owner */
  return { ok: true, email, name, role, admin, office, exec };
}

/* patch LEADS: a lead typed into the CRM (no inbox item) → the item shape the bid portal adapter reads */
function leadItem(l){
  const links = arr(l.plansLinks).concat(s(l.plansLink) ? [{ url: s(l.plansLink), label: 'Plans' }] : []).filter(x => x && /^https?:\/\//.test(s(x.url)));
  return { id: 'crm:' + s(l.id).slice(0, 80), title: s(l.name || l.title).slice(0, 200) || 'Lead', address: s(l.address), city: s(l.city), state: s(l.state), zip: s(l.zip),
    bidDue: s(l.bidDue), source: s(l.source) || 'CRM lead', type: s(l.leadKind || l.type), gc: s(l.gc || l.dueToCompany), bidNumber: s(l.bidNumber), scope: '', notes: [], plansLinks: links, files: [], trades: arr(l.trades) };
}
async function isEstimator(email){
  try { const r = await sb('gc_staff?select=profile,role&email=eq.' + encodeURIComponent(low(email))); if (!r.ok) return false; const row = arr(await r.json())[0]; return !!row && /estimat/i.test(s(row.profile) + ' ' + s(row.role)); } catch (e) { return false; }
}

/* ── what a person did in the CRM ──────────────────────────────────────────── */
const OPS = { portal: 'staff', imported: 'staff', assigned: 'admin', job: 'staff', dismissed: 'admin', merged: 'admin', unmerge: 'admin', restore: 'admin', publish: 'admin', due: 'staff' };   /* patch BIDMERGE: + unmerge */
function applyAct(items, b, who){
  items = arr(items);
  const t = nowIso(), op = s(b.op), id = s(b.id);
  let it = items.find(x => x && x.id === id);
  if (!it) return { err: 'no such lead in the inbox' };
  if (op === 'imported') { if (it.status === 'new') it.status = 'imported'; it.leadId = s(b.leadId) || it.leadId; it.importedAt = it.importedAt || t; it.importedRev = it.rev; }
  else if (op === 'assigned') { if (it.status === 'new') it.status = 'imported'; if (s(b.as) === 'estimator') { it.estimator = s(b.pm).slice(0, 80); it.estimatorEmail = low(b.email).slice(0, 120); if (it.pm && low(it.pm) === low(it.estimator)) { it.pm = ''; it.pmEmail = ''; } } else it.pm = s(b.pm).slice(0, 80); it.assignedBy = who.email; it.assignedAt = t; it.assignManual = true; /* patch LEADASSIGN: a person's choice — automations never overwrite it */ if (it.hold && it.hold.state === 'held') it.hold = Object.assign({}, it.hold, { state: low(b.pm) === low(it.hold.name) ? 'approved' : 'released by assignment', to: s(b.pm).slice(0, 80), doneAt: t, doneBy: who.email }); }   /* ASGTEXT: a person picked someone else — the hold ends, released by that assignment */   /* patch LEADHOLD */   /* patch BIDROLE: on a bid the pick is the estimator */
  else if (op === 'job') { it.pid = s(b.pid); it.jobAt = t; if (it.status === 'new') it.status = 'imported'; }
  else if (op === 'dismissed') { it.status = 'dismissed'; it.reason = s(b.reason).slice(0, 300) || 'Not interested'; it.by = who.email; it.dismissedAt = t; }
  else if (op === 'merged') {
    const into = items.find(x => x && x.id === s(b.into)); if (!into || into.id === it.id) return { err: 'merge target not found' };
    const tgt = items.find(x => x.id === into.id);
    const bmKeys = bmListKeys(tgt), bmDue = s(tgt.bidDue), bmGcs = BM.seedGcs(tgt);   /* patch BIDMERGE: what the merge adds, so "unmerge" can take it off again */
    tgt.sources = uniqBy(arr(tgt.sources).concat(arr(it.sources)), x => low(x.name));
    tgt.alsoOn = uniqBy(tgt.sources.map(x => x.name).filter(n => low(n) !== low(tgt.source)), x => low(x));
    tgt.plansLinks = uniqBy(arr(tgt.plansLinks).concat(arr(it.plansLinks)), l => low(l.url).replace(/[#?].*$/, ''));
    tgt.files = uniqBy(arr(tgt.files).concat(arr(it.files)), f => f.hash || f.ref);
    tgt.emails = uniqBy(arr(tgt.emails).concat(arr(it.emails)), e => e.id || e.subject);
    tgt.emailIds = uniqBy(arr(tgt.emailIds).concat(arr(it.emailIds)), x => x);
    tgt.watchKeys = uniqBy(arr(tgt.watchKeys).concat(arr(it.watchKeys)), x => x);
    fill(tgt, it, ['owner', 'gc', 'address', 'city', 'state', 'bidDue', 'preBid', 'bidNumber', 'scope']);
    { let g = bmGcs; BM.seedGcs(it).forEach(x => { g = BM.addGc(g, x).gcs; }); tgt.gcs = g.slice(0, 40);   /* patch BIDMERGE: every GC and trade of both */
      tgt.trades = uniqBy(arr(tgt.trades).concat(arr(it.trades), BM.tradesOf(tgt)), x => low(x)).slice(0, 40);
      tgt.history = arr(tgt.history).concat([{ at: t, type: 'bidmerge', text: ('🔗 Merged "' + s(it.title) + '" — ' + BM.seedGcs(it).map(x => BM.gcLine(x)).join('; ')).slice(0, 300) }]).slice(-40);
      if (!tgt.bidDueManual && tgt.gcs.length > 1) { const e = BM.earliest(tgt.gcs.map(x => x.due)); if (e && e !== s(tgt.bidDue)) { tgt.bidDueWas = s(tgt.bidDue); tgt.bidDue = e; } }
      it.bmAdded = { into: tgt.id, at: t, keys: bmAddedKeys(bmKeys, tgt), gcs: tgt.gcs.filter(x => !bmGcs.some(y => y.key === x.key)).map(x => x.key), gcsBefore: bmGcs, bidDue: bmDue, bidDueNow: s(tgt.bidDue) }; }
    tgt.rev = (tgt.rev || 1) + 1; tgt.updatedAt = t;
    it.status = 'merged'; it.mergedInto = tgt.id; it.by = who.email;
  }
  else if (op === 'unmerge') {   /* patch BIDMERGE: undo of "🔗 Merge duplicate bid leads" — the item is its own again, the target loses what the merge gave it */
    if (it.status !== 'merged') return { err: 'not merged' };
    const tgt = items.find(x => x && x.id === s(it.mergedInto || (it.bmAdded && it.bmAdded.into)));
    const A = it.bmAdded || null;
    if (tgt && A && A.into === tgt.id) {
      Object.keys(A.keys || {}).forEach(f => { const gone = {}; arr(A.keys[f]).forEach(k => { gone[k] = 1; }); tgt[f] = arr(tgt[f]).filter(x => !gone[bmKeyOf(f, x)]); });
      tgt.gcs = arr(A.gcsBefore).concat(arr(tgt.gcs).filter(x => x && arr(A.gcs).indexOf(x.key) < 0 && !arr(A.gcsBefore).some(y => y.key === x.key)));
      tgt.alsoOn = uniqBy(arr(tgt.sources).map(x => x.name).filter(n => n && low(n) !== low(tgt.source)), x => low(x));
      if (s(tgt.bidDue) === s(A.bidDueNow) && !tgt.bidDueManual) tgt.bidDue = s(A.bidDue);
      tgt.history = arr(tgt.history).concat([{ at: t, type: 'bidmerge', text: ('↩ Un-merged "' + s(it.title) + '"').slice(0, 300) }]).slice(-40);
      tgt.rev = (tgt.rev || 1) + 1; tgt.updatedAt = t;
    }
    it.status = it.leadId ? 'imported' : 'new'; delete it.mergedInto; delete it.bmAdded; it.by = who.email;
  }
  else if (op === 'restore') { it.status = it.leadId ? 'imported' : 'new'; it.reason = ''; }
  else if (op === 'due') {   /* LA: the bid due date typed on the lead in the CRM ('' clears it) */
    const v = s(b.bidDue);
    if (v && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) return { err: 'bid due must be YYYY-MM-DD or YYYY-MM-DDTHH:MM' };
    ['dueToCompany', 'dueToContact', 'dueToEmail', 'dueToPhone', 'submitMethod', 'submitWhere'].forEach(k => { if (b[k] != null) it[k] = s(b[k]).slice(0, 200); });
    if (b.dueUnknown != null) it.dueUnknown = !!b.dueUnknown;
    if (v !== s(it.bidDue)) { it.bidDueWas = s(it.bidDue); it.bidDue = v; it.bidDueBy = who.email; it.bidDueAt = t; it.bidDueManual = true; }
    if (b.confirmed === true && v && v === s(it.bidDue)) { it.bidDueManual = true; it.bidDueConfirmed = { due: v, by: s(who.email), at: t }; }   /* patch BIDDATE: ✓ a person confirmed the date — it stays (nothing read later overwrites it) */
  }
  else return { err: 'unknown action' };
  it.updatedAt = t; it.rev = (it.rev || 1) + 1;
  return { items: trim(items), item: it };
}
const DEFAULT_SETTINGS = {
  keywords: BF.merge(['roof', 'roofing', 'reroof', 're-roof', 'roof replacement', 'roof repair', 'roof coating', 'shingle', 'tpo', 'epdm', 'metal roof', 'modified bitumen', 'built-up roof',
    'building', 'construction', 'new construction', 'general construction', 'general contractor', 'renovation', 'remodel', 'addition', 'alteration', 'build-out', 'buildout', 'finish-out',
    'tenant improvement', 'interior improvements', 'improvements', 'facility improvements', 'facility', 'building repairs', 'repair', 'maintenance', 'restoration',
    'bathroom', 'restroom', 'kitchen', 'flooring', 'floor', 'carpet', 'tile', 'painting', 'paint', 'drywall', 'framing', 'carpentry', 'ceiling', 'siding', 'gutter', 'gutters',
    'windows', 'window', 'doors', 'door', 'storefront', 'canopy', 'envelope', 'waterproofing', 'masonry', 'concrete', 'sidewalk', 'demolition', 'abatement',
    'water damage', 'fire damage', 'storm damage', 'mold', 'mitigation', 'remediation', 'ada', 'accessibility', 'hvac', 'mechanical', 'plumbing', 'electrical upgrades', 'insulation',
    'asbestos', 'lead paint', 'lead-based paint', 'lead abatement', 'lbp', 'rrp', 'mold remediation', 'microbial', 'hazmat', 'hazardous materials', 'environmental remediation'], BF.INCLUDE),   /* patch LEADBOTH */
  exclude: BF.merge(['vehicle', 'truck', 'automobile', 'software', 'laptop', 'computer', 'it services', 'telecommunication', 'janitorial', 'custodial', 'uniform', 'food', 'catering',
    'fuel', 'lobbying', 'audit', 'consultant', 'consulting services', 'legal services', 'staffing', 'insurance broker', 'printing services', 'printing', 'mowing', 'lawn care',
    'medical', 'pharmaceutical', 'pharmacy', 'office supplies', 'textbook', 'furniture', 'bus', 'tires', 'ammunition', 'firearms'], BF.EXCLUDE),
  maxMiles: 300,   /* RADIUS (owner 11/9): leads within 300 miles of Memphis; 0 = no limit */
  allBids: true,   /* patch BW + BIDFILTER: "All construction bids, any trade" — no keyword needed, but the construction gate (_lib/bid-filter.js) always applies */
  sources: {},
  /* LA / EST4: "Senior Estimator" (Leads ⚙) — empty: the one person with the Estimator role (_lib/estimator.js) */
  estimator: { name: '', email: '' },
  /* patch CLAIMLEAD: Leads ⚙ "Insurance claims go to:" — empty: the Senior Insurance PM of the lead roles (_lib/claim-lead.js) */
  claimsTo: { name: '', email: '' },
  /* patch ALERTTO: Leads ⚙ "Lead & bid alert e-mails go to:" — new-lead / bid-due / assign-reminder e-mails (_lib/bid-alerts.js) */
  alertTo: ['office@grayco-cs.com'],
  /* patch OWNER4: Leads ⚙ "Mitigation emergencies also go to:" — a water / fire emergency also goes to these (the office + the on-call PM too); the admin adds the mitigation manager */
  mitigationTo: [],   /* NONAMES: empty = Owner 1 + Owner 2 by role (_lib/bid-alerts.js), never addresses in code */
  /* patch OWNER4: Leads ⚙ "Emergencies also go to:" — every emergency also goes to these; empty = on-call + office + the CRM lead only */
  emergenciesTo: []
};
function cleanSettings(b, cur){
  const words = v => arr(v).map(x => low(x).slice(0, 40)).filter(Boolean).slice(0, 500);   /* patch BIDFILTER: room for the built-in lists */
  const out = Object.assign({}, DEFAULT_SETTINGS, cur || {});
  if (b.keywords) out.keywords = words(b.keywords);
  if (b.exclude) out.exclude = words(b.exclude);
  if (b.allBids != null) out.allBids = !!b.allBids;   /* patch BW */
  if (b.estimator && typeof b.estimator === 'object') {
    const em = low(b.estimator.email);
    if (em && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(em)) throw new Error('The estimator e-mail does not look right.');
    out.estimator = { name: s(b.estimator.name).slice(0, 80), email: em };
  }
  if (b.claimsTo && typeof b.claimsTo === 'object') {   /* patch CLAIMLEAD */
    const em = low(b.claimsTo.email);
    if (em && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(em)) throw new Error('The claims assignee e-mail does not look right.');
    out.claimsTo = { name: s(b.claimsTo.name).slice(0, 80), email: em, mode: s(b.claimsTo.mode) === 'admins' ? 'admins' : '' };   /* patch CLAIMGIVE */
  }
  if (b.alertTo != null) {   /* patch ALERTTO */
    const l = (Array.isArray(b.alertTo) ? b.alertTo : s(b.alertTo).split(/[,;\s]+/)).map(x => low(x && typeof x === 'object' ? x.email : x)).filter(Boolean);
    if (l.indexOf('none') >= 0) { out.alertTo = ['none']; } else {   /* PMBID: "No e-mails" */
    const bad = l.filter(x => !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x));
    if (bad.length) throw new Error('The alert e-mail "' + bad[0] + '" does not look right.');
    out.alertTo = Array.from(new Set(l)).slice(0, 12);
    if (!out.alertTo.length) out.alertTo = ['office@grayco-cs.com'];
    }
  }
  if (b.emergenciesTo != null) {   /* patch OWNER4 */
    const l = (Array.isArray(b.emergenciesTo) ? b.emergenciesTo : s(b.emergenciesTo).split(/[,;\s]+/)).map(x => low(x && typeof x === 'object' ? x.email : x)).filter(Boolean);
    const bad = l.filter(x => !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x));
    if (bad.length) throw new Error('The emergency e-mail "' + bad[0] + '" does not look right.');
    out.emergenciesTo = Array.from(new Set(l)).slice(0, 12);
  }
  if (b.mitigationTo != null) {   /* patch OWNER4 */
    const l = (Array.isArray(b.mitigationTo) ? b.mitigationTo : s(b.mitigationTo).split(/[,;\s]+/)).map(x => low(x && typeof x === 'object' ? x.email : x)).filter(Boolean);
    const bad = l.filter(x => !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x));
    if (bad.length) throw new Error('The mitigation e-mail "' + bad[0] + '" does not look right.');
    out.mitigationTo = Array.from(new Set(l)).slice(0, 12);
    if (!out.mitigationTo.length) out.mitigationTo = DEFAULT_SETTINGS.mitigationTo.slice();
  }
  if (b.sam && typeof b.sam === 'object') out.sam = { on: b.sam.on !== false, states: arr(b.sam.states).map(x => s(x).toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x)).slice(0, 6), naics: arr(b.sam.naics).map(x => s(x).replace(/\D/g, '')).filter(x => /^\d{2,6}$/.test(x)).slice(0, 20) };   /* patch BW */
  if (b.sources && typeof b.sources === 'object') { out.sources = Object.assign({}, out.sources || {}); Object.keys(b.sources).slice(0, 150).forEach(k => { const v = b.sources[k] || {}; out.sources[k.replace(/[^a-z0-9-]/g, '')] = { on: v.on !== false, url: /^https:\/\//.test(s(v.url)) ? s(v.url).slice(0, 400) : '' }; }); }
  out.updatedAt = nowIso();
  return out;
}

/* patch BW: an e-mail-alert board → ONE shared owners + office to-do "Sign up for bid alerts …" (gc_office_tasks, whoever
   does it first ticks it); each new board is a line on its checklist, and a done to-do is opened again for a new line */
const BW_TODO = 'bw_signups';
function signupLine(src){ return { id: BW_TODO + '_' + src.id, label: src.name + (src.url ? ' — ' + src.url : '') + (src.how ? ' (' + s(src.how).slice(0, 160) + ')' : ''), done: false }; }
function signupMerge(l, src, who){
  const owners = require('./_lib/owners.js').emailsNow().map(low).filter(x => /@/.test(x));   /* NONAMES: by role */
  const assignees = Array.from(new Set(owners.concat(['office@grayco-cs.com']))), at = nowIso(), line = signupLine(src);
  /* the existing "Sign up for government bid lists" seed to-do when it is there, else our own — never two */
  let t = l.find(x => x && String(x.id) === 'adm_seed_govbids_v1') || l.find(x => x && String(x.id) === BW_TODO);
  if (t && arr(t.items).some(i => i && i.id === line.id)) return null;   /* already on it */
  if (!t) { t = { id: BW_TODO, label: 'Sign up for bid alerts with leads@grayco-cs.com (boards added in 🔎 Bid boards)', note: 'Register as a vendor on each and use leads@grayco-cs.com for the bid notices (bids@ is only for subs sending their bids). Tick each one off; the boards are in Leads → 🔎 Bid boards.',
    addedBy: 'Bid boards (' + s(who && (who.name || who.email)) + ')', addedAt: at, done: false, assignees, assignee: 'the owners and the office', personal: false, shared: true, kind: 'admin_seed', items: [], source: 'bid-boards' }; l = l.concat([t]); }
  t.items = arr(t.items).concat([line]); t.done = false; t.doneAt = ''; t.updatedAt = at;
  return l;
}
async function signupTodo(src, who){
  const has = l => l.some(t => t && (String(t.id) === BW_TODO || String(t.id) === 'adm_seed_govbids_v1') && arr(t.items).some(i => i && i.id === BW_TODO + '_' + src.id));
  if (exports._todoAdd) { const r = await exports._todoAdd(src, who, signupMerge); return !!(r && r.ok !== false); }   /* tests */
  const r = await require('./portal.js')._core.kvListUpdate('gc_office_tasks', l => { const n = signupMerge(arr(l), src, who); return n ? { list: n, check: has } : null; });
  return !!(r && r.ok !== false);
}

/* patch BIDFILTER: the bids already in the inbox that the construction gate would have refused: from the public bid
   watcher (origin "watch"), still open, not yet a job. → { count, ids, items:[{id,title,source,city,why}] } */
const CLEANUP_REASON = 'Not construction (auto)';
function cleanupPick(items, settings, withItems){
  const o = BF.optsFrom(settings), ids = [], list = [];
  arr(items).forEach(it => {
    if (!it || it.stub || s(it.origin) !== 'watch' || /^(dismissed|merged)$/.test(s(it.status)) || it.pid) return;
    const g = BF.checkItem(it, o); if (g.ok) return;
    ids.push(it.id); if (withItems && list.length < 300) list.push({ id: it.id, title: s(it.title).slice(0, 160), source: s(it.source), city: s(it.city), leadId: s(it.leadId), why: g.why || '' });
  });
  return { count: ids.length, ids, items: list };
}

function noticeGate(ai, saved){
  if (!/^(public_bid|planroom_notice)$/.test(low(ai && ai.kind))) return { dropped: 0, leads: arr(ai && ai.leads) };
  const o = BF.optsFrom(Object.assign({}, DEFAULT_SETTINGS, saved || {})), keep = [];
  arr(ai.leads).forEach(l => { const g = BF.check(s(l.project_name), [l.scope_summary, arr(l.trades).join(' '), l.notes].filter(Boolean).join(' '), o); if (g.ok) keep.push(l); });
  return { dropped: arr(ai.leads).length - keep.length, leads: keep };
}

const DROP_DATA = { at: 0, v: null };   /* patch BULKDROP: the CRM's lists for a batch of dropped files (45 s) */
/* ── handlers ──────────────────────────────────────────────────────────────── */
exports.handler = async function(event){
  const qs = event.queryStringParameters || {};
  const C = cors(event);
  if (event.httpMethod === 'OPTIONS') return J(200, {}, C);
  /* PMTEXTONLY (owner 12/18): the emergency ladder's link — GET the page (no customer data in it), POST { op: seen | called | accept }
     with the person's own signed token (the one the ladder texted him) */
  /* PMTEXTONLY (owner 12/18): the emergency chain from the CRM — GET ?emerg=1&id= (the lead: ⚠ Possible emergency / vetted / the chain);
     GET ?emerg=1&oncall=1 (⚙ Team roles: On call + the settings); POST { op: verify (Office / Admin / Mitigation Manager ROLE + a one-line
     note) | stop (Admin) | notreal (Admin or a person on the chain) | oncall (Admin / Office) | cfg (Admin: lsaScreen, tpas) } */
  if (qs.emerg && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    const EL = require('./_lib/emergladder.js'), SA = require('./_lib/smsalert.js');
    let P = {}; try { P = await SA._D.people(); } catch (e) { P = {}; }
    const users = arr(P.users), me = low(who.email);
    let mitMgr = false; try { mitMgr = require('./_lib/emergency.js').mitigationMgrs(users).indexOf(me) >= 0; } catch (e) { mitMgr = false; }
    const role = who.admin ? 'admin' : who.office ? 'office' : mitMgr ? 'mitigation manager' : '';
    const iid = v => { v = s(v).slice(0, 120); return /^LEADIN-/.test(v) ? 'LI-' + v.slice(7) : v; };
    const d = elDeps(await lqCrm(), arr(await kvGet(KV))); d.who = e => { const u = users.find(x => low(x.email) === low(e)); return u ? s(u.name).split(/\s+/)[0] : ''; };
    d.whoFull = e => { const u = users.find(x => low(x.email) === low(e)); return u ? s(u.name) : ''; };   /* the timeline: full names (coordinator 12/19) */
    const cfg = EL.cfgOf(await kvGet(EL.CFG_KEY));
    try {
      if (event.httpMethod === 'GET' && qs.oncall) {
        const oc = (await kvGet(EL.ONCALL_KEY)) || {}, on = EL.onCallOf(oc, users), st = (await kvGet(EL.STATS_KEY)) || {};
        const list = users.filter(u => u && /@/.test(s(u.email)) && u.active !== false && !/disabled|inactive|offboard/i.test(s(u.status))).map(u => ({ email: low(u.email), name: s(u.name), role: s(u.title || u.role), on: on.indexOf(low(u.email)) >= 0 }));
        const L = (st && st.lsa) || {};
        return J(200, { ok: true, people: list, canEdit: !!(who.admin || who.office), admin: !!who.admin, cfg: who.admin ? { lsaScreen: cfg.lsaOn, tpas: cfg.tpas } : undefined,
          stats: who.admin ? { screened: +L.screened || 0, false: +L.false || 0, rate: (+L.screened || 0) ? Math.round(100 * (+L.false || 0) / (+L.screened || 0)) : null } : undefined }, C);
      }
      if (event.httpMethod === 'GET') {
        const id = iid(qs.id); const it = arr(await kvGet(KV)).find(x => x && s(x.id) === id); if (!it) return J(404, { error: 'No such lead.' }, C);
        const led = (await kvGet(EL.KEY)) || {}, r = led[id] || null, g = EL.gate(it, cfg);
        return J(200, { ok: true, possible: EL.possible(it, cfg), vetted: g, verified: EL.verifiedOf(it), screen: it.emergScreen || null, canVerify: !!role, canStop: !!who.admin,
          chain: r ? { running: !r.doneAt, endWhy: s(r.endWhy), how: s(r.vetted), onIt: !!(r.texted && r.texted[me]), timeline: EL.timeline(r, d.whoFull) } : null }, C);
      }
      let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
      const op = s(b.op), id = iid(b.id), at = new Date(d.now()).toISOString();
      if (op === 'verify') {
        if (!role) return J(403, { error: 'Only the Office, an Admin or the Mitigation Manager can verify an emergency.' }, C);
        const note = s(b.note).replace(/\s+/g, ' ').slice(0, 200); if (note.length < 3) return J(400, { error: 'Write one line on what you confirmed with the customer (e.g. "active water, spoke to homeowner").' }, C);
        const nm = s(who.name) || (users.find(u => low(u.email) === me) || {}).name || me; let hit = false;
        await kvCas(KV, v => { const l = arr(v), x = l.find(y => y && s(y.id) === id); if (!x) return undefined; if (x.emergVerified && x.emergVerified.at) { hit = 'already'; return undefined; } hit = true;
          x.emergVerified = { email: me, name: nm, role, note, at }; x.notes = arr(x.notes).concat(['✅ Verified emergency — ' + nm + ' (' + role + '): ' + note]).slice(-8); x.updatedAt = at; return l; });
        if (!hit) return J(404, { error: 'No such lead.' }, C);
        let t = null; try { t = await emergLadder(await lqCrm(), { only: id }); } catch (e) { t = { error: s(e && e.message) }; }
        return J(200, { ok: true, already: hit === 'already', started: !!(t && t.started), tick: t }, C);
      }
      if (op === 'stop') { if (!who.admin) return J(403, { error: 'Only an Admin can stop an emergency.' }, C); const r = await EL.stop(d, id, me); return J(r.ok ? 200 : (r.code || 400), r, C); }
      if (op === 'notreal') { const led = (await kvGet(EL.KEY)) || {}, r0 = led[id]; if (!who.admin && !(r0 && r0.texted && r0.texted[me])) return J(403, { error: 'Only an Admin or a person on this emergency can mark it.' }, C);
        const r = await EL.notReal(d, id, me, 'CRM ❌'); return J(r.ok ? 200 : (r.code || 400), r, C); }
      if (op === 'calladmin') { const led = (await kvGet(EL.KEY)) || {}, r0 = led[id]; if (!(r0 && r0.texted && r0.texted[me])) return J(403, { error: 'Only a person on this emergency can bring Admin in.' }, C);
        const e = await EL.escalate(d, id, me, 'CRM 📞 Call admin'); return J(200, { ok: true, tel: e && e.phone ? 'tel:+1' + e.phone : '', error: e && e.phone ? undefined : 'No owner cell on file — the owners were texted.' }, C); }
      if (op === 'oncall') { if (!(who.admin || who.office)) return J(403, { error: 'Only an Admin or the Office can set who is on call.' }, C);
        const e = low(b.email); if (!users.some(u => low(u.email) === e)) return J(400, { error: 'Pick a person on the team.' }, C);
        await kvCas(EL.ONCALL_KEY, v => { const o = v && typeof v === 'object' ? v : {}; o.people = o.people && typeof o.people === 'object' ? o.people : {}; o.people[e] = { on: b.on === true, by: me, at }; return o; });
        return J(200, { ok: true, email: e, on: b.on === true }, C); }
      if (op === 'cfg') { if (!who.admin) return J(403, { error: 'Admins only.' }, C);
        let out = null; await kvCas(EL.CFG_KEY, v => { const o = v && typeof v === 'object' ? Object.assign({}, v) : {}; if (typeof b.lsaScreen === 'boolean') o.lsaScreen = b.lsaScreen; if (Array.isArray(b.tpas)) o.tpas = EL.cleanTpas(b.tpas).slice(0, 60); o.by = me; o.at = at; out = o; return o; });
        return J(200, { ok: true, cfg: EL.cfgOf(out) }, C); }
      return J(400, { error: 'Unknown op.' }, C);
    } catch (e) { return J(503, { error: 'Could not reach the lead list just now — try again.' }, C); }
  }
  if (qs.emopen) {
    const EL = require('./_lib/emergladder.js');
    if (event.httpMethod === 'GET') return { statusCode: EL.checkToken(qs.emopen) ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }, body: EL.checkToken(qs.emopen) ? EL.page(qs.emopen) : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo</title><body style="font:17px Arial,sans-serif;padding:24px">This link is not valid (or was changed). Open the lead in the CRM instead.</body>' };
    if (event.httpMethod === 'POST') { let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { b = {}; }
      const d = elDeps([], []), P = await require('./_lib/smsalert.js')._D.people().catch(() => ({})); d.who = e => { const u = arr(P && P.users).find(x => low(x.email) === low(e)); return u ? s(u.name).split(/\s+/)[0] : ''; };
      d.whoFull = e => { const u = arr(P && P.users).find(x => low(x.email) === low(e)); return u ? s(u.name) : ''; };   /* the timeline: full names */
      let r = null; try { r = await EL.act(d, s(qs.emopen), s(b.op)); } catch (e) { r = { ok: false, code: 503, error: 'Could not save — try again.' }; }
      return { statusCode: r.ok ? 200 : (r.code || 400), headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(r) }; }
    return { statusCode: 405, headers: { 'Content-Type': 'text/plain' }, body: 'GET or POST' };
  }
  if (event.httpMethod === 'GET' && qs.ping)
    return J(200, { ok: true, service: 'GrayCo bid inbox', signed: !!(env('BID_INBOUND_SECRET') || env('RESEND_INBOUND_SECRET')), resendApi: !!env('RESEND_API_KEY'), ai: !!env('ANTHROPIC_API_KEY'), database: dbReady(), to: inboxAddrs(), leadsTo: leadAddrs(), ordersTo: orderAddrs(),
      buildingConnectedApi: !!(env('BC_CLIENT_ID') && env('BC_CLIENT_SECRET') && env('BC_REFRESH_TOKEN')), samApi: !!env('SAM_API_KEY') || !!(dbReady() && (await require('./bid-watch.js').samKey().catch(() => ({}))).key),
      bidPortal: !!(await portalApi().status().catch(() => ({}))).ready, adminAlerts: !!env('RESEND_API_KEY') && env('BID_ALERTS_OFF') !== '1',
      phonePush: !!(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY')),
      invoicesTo: require('./_lib/money-mail.js').invoiceAddrs(), receiptsTo: require('./_lib/money-mail.js').receiptAddrs(),   /* patch MONEY: where invoices / receipts are read */
      moneyMailboxes: require('./_lib/money-box.js').moneyBoxes(), invoicesFromEveryMailbox: require('./_lib/money-box.js').invoiceAll(),
      invoiceMailboxes: require('./_lib/invmail.js').boxes(), invoiceCopyTo: require('./_lib/invmail.js').copyAddrs(), gmailReading: require('./_lib/gmail.js').configured() }, C);   /* patch INVMAIL (yes / no only) */

  /* patch BIDSITE3 I: "✓ Done" from a bid requirement reminder text — a signed link (the item key + HMAC), stops that item's reminders */
  if (event.httpMethod === 'GET' && qs.bidremind_done) {
    const BR = require('./_lib/bidremind.js'), key = BR.checkToken(qs.bidremind_done);
    const page = (t, ok) => ({ statusCode: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo</title><body style="font:17px Arial,sans-serif;padding:24px;color:#0f172a"><h2>' + (ok ? '✓ Done' : 'Link not valid') + '</h2><p>' + t + '</p></body>' });
    if (!key) return page('This link is not valid (or was changed). Tick the box on the bid card in the CRM instead.', false);
    /* owner 12/3: one text can list several items for the bid — its ✓ Done link opens this list (tick one, or all) */
    const ks = BR.keysOf(key);
    if (ks.length > 1 && qs.all !== '1') {
      const NM = { bond: 'Bid bond ordered', prebid: 'Pre-bid / site walk', sealed: 'Sealed bid delivered', prequal: 'Pre-qualification paperwork', questions: 'Questions / RFIs sent', biddue: 'Bid submitted' };
      const btn = (href, t) => '<a href="' + href.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '" style="display:block;margin:10px 0;padding:14px;border:1px solid #cbd5e1;border-radius:10px;color:#0f172a;text-decoration:none;font-weight:600">✓ ' + t + '</a>';
      return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo</title><body style="font:17px Arial,sans-serif;padding:24px;color:#0f172a"><h2>Which is done?</h2>'
        + ks.map(k => btn(BR.doneLink(k), NM[k.split('|').pop()] || 'This item')).join('') + btn(BR.doneLink(key) + '&all=1', 'All of them') + '</body>' };
    }
    try { await BR.markDone(key, 'text link'); } catch (e) { return page('Could not save — try again in a minute.', false); }
    return page(ks.length > 1 ? 'No more reminders for these ' + ks.length + ' items.' : 'No more reminders for this item. (The bid\'s other reminders keep going.)', true);
  }

  /* patch MONEY: the e-mailed invoices / receipts list (gc_kv "gc_mail_money" is admin-only in Supabase — docs/email-all.sql —
     so the OFFICE's CRM reads it here): GET → { list, done } · POST { op: 'done', id, val } marks one booked / set aside.
     Admins and the office only (gc_staff admin, a role starting with "office", or the CRM's users list says Office). */
  if (qs.moneymail && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    const core = require('./portal.js')._core;
    let office = who.admin || /^office/i.test(s(who.role));
    if (!office) { try { const u = arr((await core.kvRead(['users'])).users); office = u.some(x => x && x.active !== false && low(x.email) === low(who.email) && /office/i.test(s(x.role) + ' ' + s(x.profile))); } catch (e) {} }
    if (!office) return J(403, { error: 'Only an admin or the office sees the e-mailed invoices.' }, C);
    const MMK = require('./_lib/money-mail.js');
    if (event.httpMethod === 'GET') {
      try { const a = await kvReadGcKv(MMK.KEY), d = await kvReadGcKv(MMK.DONE_KEY); if (!a.ok || !d.ok) throw new Error('read');
        const dn = d.v && typeof d.v === 'object' && !Array.isArray(d.v) ? d.v : {};
        /* patch GCINVFIX: a PM's own GrayCo invoice kept before patch PMINV → looked at again (the stored record, never the mail again) */
        let list = arr(a.v), pmFixed = 0;
        try { const r = await MMK.pmRecheck(list, dn, { crmData: function(){ return core.kvRead(['projects', 'invs', 'invoices', 'gc_deleted_projects']); }, kvListUpdate: function(k, f){ return core.kvListUpdate(k, f); } }); list = arr(r.list); pmFixed = r.fixed.length; } catch (e) {}
        let crm; if (who.admin || who.office || /^office/i.test(s(who.role))) { try { crm = await require('./_lib/crminbox.js').summary(); } catch (e) { crm = undefined; } }   /* patch CRMINBOX: the ✅ Approvals count rides on this read (no new poll) */
        let heldBills; if (who.admin) { try { heldBills = await require('./_lib/mailguard.js').heldBills(); } catch (e) { heldBills = undefined; } }   /* patch HELDBILL: bills from a new sender wait in ✅ Approvals (Admins) */
        return J(200, { ok: true, list: list, done: dn, at: nowIso(), pmFixed: pmFixed || undefined, crm: crm, heldBills: heldBills }, C); }
      catch (e) { return J(502, { error: 'Could not read the e-mailed invoices.' }, C); }
    }
    let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    /* patch BULKDROP: 📥 Drop invoices & receipts — files the CRM already kept and read, placed like e-mailed ones (admins + the office).
       Data-entry mode: placed the same way — nothing here sends anything to anyone; the answer says paused so the CRM can say so. */
    if (s(b.op) === 'drop') {
      if (!Array.isArray(b.items) || !b.items.length || b.items.length > 8) return J(400, { error: 'Send { op: "drop", items: [1-8] }.' }, C);
      let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) { paused = true; }
      try {
        const deps = require('./_lib/money-box.js').moneyDeps(storeFile, { via: 'bulk drop' });
        const read0 = deps.crmData;
        deps.crmData = async function(){ if (DROP_DATA.v && Date.now() - DROP_DATA.at < 45000) return DROP_DATA.v; const v = await read0(); DROP_DATA.v = v; DROP_DATA.at = Date.now(); return v; };   /* a batch reads the CRM once, not per file */
        deps.by = who.email; deps.now = exports._now ? exports._now() : Date.now();
        const r = await MMK.fromDrop(b.items, deps);
        if (!r.ok) return J(400, { error: r.error || 'nothing to place' }, C);
        return J(200, { ok: true, paused: !!paused, results: r.results, at: nowIso() }, C);
      } catch (e) { return J(502, { error: 'Could not place the files: ' + s(e && e.message).slice(0, 160) }, C); }
    }
    /* patch PAYOVER: Change type — { op: 'type', id, payee: 'sub' | 'supplier' } (admins + the office, as above) */
    if (s(b.op) === 'type') {
      if (!/^MM-[0-9a-f]{8,40}$/.test(s(b.id))) return J(400, { error: 'Send { op: "type", id, payee }.' }, C);
      for (let t = 0; t < 4; t++) {
        const cur = await kvReadGcKv(MMK.KEY); if (!cur.ok) return J(502, { error: 'Could not read the e-mailed invoices.' }, C);
        const r = MMK.setType(arr(cur.v), s(b.id), s(b.payee), s(b.by).slice(0, 80) || who.email);
        if (!r.ok) return J(400, { error: r.error }, C);
        if (r.same) return J(200, { ok: true, same: true }, C);
        if (await kvCasGcKv(MMK.KEY, r.list, cur.at)) return J(200, { ok: true, id: s(b.id), payee: s(b.payee) }, C);
      }
      return J(409, { error: 'Busy — try again.' }, C);
    }
    if (s(b.op) !== 'done' || !/^MM-[0-9a-f]{8,40}$/.test(s(b.id)) || !b.val || typeof b.val !== 'object') return J(400, { error: 'Send { op: "done", id, val }.' }, C);
    const val = { done: b.val.done !== false, skip: !!b.val.skip, why: s(b.val.why).slice(0, 120), invId: s(b.val.invId).slice(0, 80), expId: s(b.val.expId).slice(0, 80), at: s(b.val.at).slice(0, 40) || nowIso(), by: s(b.val.by).slice(0, 80) || who.email };
    for (let t = 0; t < 4; t++) {
      const cur = await kvReadGcKv(MMK.DONE_KEY);
      if (!cur.ok) return J(502, { error: 'Could not read the done list.' }, C);
      const m = cur.v && typeof cur.v === 'object' && !Array.isArray(cur.v) ? cur.v : {};
      if (m[b.id] && s(m[b.id].at) > val.at) return J(200, { ok: true, kept: 'newer' }, C);
      m[b.id] = val;
      if (await kvCasGcKv(MMK.DONE_KEY, m, cur.at)) return J(200, { ok: true, done: m }, C);
    }
    return J(409, { error: 'Busy — try again.' }, C);
  }

  /*LEADPASTE*/ if (qs.pastelead && event.httpMethod === 'POST') {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    let text = s(b.text).slice(0, 40000), url = s(b.url), html = '', title = '';
    if (!text && !url) return J(400, { error: 'Paste an e-mail or a web address.' }, C);
    if (url) {
      if (!/^https?:\/\/[^\s"'<>]{4,500}$/i.test(url)) return J(400, { error: 'That web address does not look right.' }, C);
      /* RKAROOM: a site whose robots.txt says Content-Signal ai-input=no is never fed to the AI reader (or one that disallows all) */
      try { const ro = new URL(url).origin + '/robots.txt', rr = await require('./_lib/doorguard.js').fetchOut(ro, { headers: { 'User-Agent': 'PublicBidReader/1.0 (reads public bid notices once a day; read-only)' } });   /* patch DOORGUARD: the open internet only */
        if (rr.ok) { const rt = await rr.text(); const star = (rt.split(/\n(?=\s*user-agent\s*:)/i).find(g => /user-agent\s*:\s*\*/i.test(g)) || '');
          if (/content-signal\s*:[^\n]*ai-input\s*=\s*no/i.test(star)) return J(200, { ok: false, error: 'That website asks not to be read by AI tools. GrayCo watches it with a plain reader instead (ask Claude to add it to the morning bid scan), or type the project into a new lead by hand.' }, C);
          if (/^\s*disallow\s*:\s*\/\s*$/im.test(star)) return J(200, { ok: false, error: 'That website does not allow automated reading. Type the project into a new lead by hand.' }, C); } } catch (e) {}
      try { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 12000);
        const r = await require('./_lib/doorguard.js').fetchOut(url, { headers: { 'User-Agent': 'PublicBidReader/1.0 (reads public bid notices once a day; read-only)', Accept: 'text/html,text/plain,*/*' }, signal: ac.signal }); clearTimeout(tm);
        if (!r.ok) return J(200, { ok: false, error: 'The page answered ' + r.status + ' — it may need a sign-in. Copy its text and paste it instead.' }, C);
        html = (await r.text()).slice(0, 600000); const tt = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html); title = tt ? s(decodeEntities(tt[1])).slice(0, 160) : '';
        text = (htmlToText(html) + (text ? '\n\n' + text : '')).slice(0, 40000);
      } catch (e) { return J(200, { ok: false, error: 'Could not open that page (' + s(e && e.message).slice(0, 80) + '). Copy its text and paste it instead.' }, C); }
    }
    const hf = /^\s*From:\s*(.+)$/mi.exec(text), hs = /^\s*Subject:\s*(.+)$/mi.exec(text);
    const from = hf ? addr(hf[1]) : { email: '', name: '' };
    const first = s(text.split(/\n/).find(l => s(l).length > 3) || '').slice(0, 140);
    const mail = { id: 'paste_' + sha256((url || '') + text).slice(0, 20), from: from.email ? from : { email: 'pasted@leads.grayco-cs.com', name: s(who.name) || 'Pasted by GrayCo' },
      to: [], cc: [], subject: s(hs ? hs[1] : (title || first || 'Pasted lead')).slice(0, 200), text: text + (url ? '\n\nSource: ' + url : ''), html: html.slice(0, 400000),
      date: nowIso(), files: [], skipped: [], headers: {}, messageId: '' };
    try {
      if (s(b.kind) === 'customer') { const r = await require('./website-intake.js').fromEmail(mail); return J(200, Object.assign({ ok: true, inbox: 'leads', pasted: true }, r), C); }
      const r = await bidPath(mail, { inline: true });
      return J(r.status === 200 ? 200 : r.status, Object.assign({ pasted: true }, r.body), C);
    } catch (e) { return J(502, { error: 'Could not read it just now (' + s(e && e.message).slice(0, 120) + ') — try again.' }, C); }
  }

  /* patch MAILFIX: 📬 Mail received — the last 50 e-mails to invoices@ / receipts@ / leads@ / bids@ (GET), run one again (POST
     { op: 'rerun', id }: Resend still holds it; a dropped invoice is read again, its file never blocked as "the same file") */
  /* OUTSEED (owner 11/19: "The company outreach is empty — it has hundreds"): the 🏢 Company outreach list (gc_kv gc_outreach_list) was
     never filled — the 607-company GrayCo Multifamily Outreach Tracker lived only in the unmerged /leads/ app (seed.json). Signed-in staff
     (not the Marketing Manager, as for RoofScout) get it here; the page merges it in once (it never overwrites what a person typed).
     HOAOUT (owner 11/23 "Can we add hoas too"): the seed now also carries the "HOAs & Community Managers" sheet (+ CAI / VIVE under
     Join & Register); the page adds the seed entries whose id is missing from a list that is not empty too — never touching one that is. */
  if (qs.outreachseed && event.httpMethod === 'GET') {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (/marketing/i.test(s(who.role))) return J(403, { error: 'Not for this role.' }, C);
    const seed = require('./_lib/outreach-seed.json');
    return J(200, { ok: true, built: s(seed.built), items: arr(seed.leads) }, C);
  }
  if (qs.mailrecv && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!(who.admin || who.office || /^office/.test(s(who.role)))) return J(403, { error: 'Only an admin or the office sees the mail received.' }, C);   /* patch OFFICEFULL: who.office */
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    if (event.httpMethod === 'GET') {
      try { const got = arr(await kvGet(KV_RECV)).slice(), have = new Set(got.map(x => s(x && x.id)));
        /* what is not filed yet has its own row: shown even when its note in the list could not be written */
        try { (await keepApi().open(200)).forEach(({ v }) => { if (!v.box || have.has(v.id) || (v.st === 'work' && v.until > Date.now())) return; got.push({ id: v.id, eid: v.eid, at: v.at, inbox: v.box, from: v.from, fromName: v.fromName, to: v.to, subject: v.subject, what: s(v.what) || 'Not filed yet, the CRM tries again by itself', stored: false, retry: !!v.eid, ran: v.in, reruns: 0 }); }); } catch (e) {}
        return J(200, { ok: true, rows: got.sort((a, b) => s(b.ran || b.at).localeCompare(s(a.ran || a.at))), at: nowIso() }, C); }
      catch (e) { return J(502, { error: 'Could not read the mail received.' }, C); }
    }
    let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    if (s(b.op) !== 'rerun') return J(400, { error: 'Unknown op.' }, C);
    let row = arr(await kvGet(KV_RECV)).find(x => x && x.id === s(b.id)); if (!row) { try { const k = await keepApi().get(s(b.id)); if (k && k.v.box) row = k.v; } catch (e) {} }
    if (!row || !row.eid) return J(404, { error: 'That e-mail is not in the list (or Resend did not name it).' }, C);
    const evt = { type: 'email.received', rerun: true, by: who.email, data: { email_id: row.eid, to: arr(row.to), from: row.fromName ? row.fromName + ' <' + row.from + '>' : row.from, subject: row.subject, created_at: row.at } };
    const raw = JSON.stringify(evt);
    if (await handOff(raw)) return J(200, { ok: true, queued: true }, C);
    const t0 = Date.now(), r = await fileMail(evt, { inline: true, rerun: true });
    console.log(logLine(evt, r, Date.now() - t0));
    return J(200, { ok: r.status < 500, status: r.status, outcome: outcomeOf(r).what }, C);
  }
  /* patch CRMINBOX: 📥 Sent to CRM (crm@) — GET → the cards waiting · POST { op: 'file' (cat) | 'attach' (pid) | 'archive' | 'reopen', id }.
     Admins and the office only (by role — never by name). */
  if (qs.crminbox && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!(who.admin || who.office || /^office/i.test(s(who.role)))) return J(403, { error: 'Only an admin or the office sees what was sent to crm@.' }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    const CI = require('./_lib/crminbox.js');
    if (event.httpMethod === 'GET') { try { return J(200, Object.assign({ ok: true }, await CI.summary()), C); } catch (e) { return J(502, { error: 'Could not read the crm@ list.' }, C); } }
    let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    if (!/^(file|attach|archive|reopen|move|docsdone)$/.test(s(b.op)) || !s(b.id))   /* patch CRMATAPPR: + move / docsdone */ return J(400, { error: 'Say what to do with one card.' }, C);
    try { const r = await CI.act(b, { email: who.email, name: who.name }, { storeFile }); let sm = null; try { sm = await CI.summary(); } catch (e) {} return J(r.ok ? 200 : (r.code || 400), Object.assign({}, r, sm ? { crm: sm } : {}), C); }
    catch (e) { return J(503, { error: 'Could not save that yet (' + s(e && e.message).slice(0, 120) + ') — try again.' }, C); }
  }
  /* patch INVMAIL: 📥 Possible invoices from e-mail (Owner 1 / Owner 2 / office@ mail the CRM was not sure about) + whether those mailboxes
     are connected (📭) + the invoices lately caught from them. GET → { items, seen, boxes, gmailReading, caught } ·
     POST { op: 'yes' | 'no', id } → ✓ It's an invoice (into the invoices@ intake) / ✕ Not an invoice — remembered for that sender.
     Admins and the office only. */
  if (qs.invmail && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    let office = who.admin || who.office || /^office/i.test(s(who.role));
    if (!office) { try { const u = arr((await require('./portal.js')._core.kvRead(['users'])).users); office = u.some(x => x && x.active !== false && low(x.email) === low(who.email) && /office/i.test(s(x.role) + ' ' + s(x.profile))); } catch (e) {} }
    if (!office) return J(403, { error: 'Only an admin or the office sees the possible invoices.' }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    const IM = require('./_lib/invmail.js'), MMK = require('./_lib/money-mail.js');
    const deps = extra => require('./_lib/money-box.js').moneyDeps(storeFile, extra || {});
    if (event.httpMethod === 'GET') {
      try {
        const [items, seen, money] = [await IM.maybeList(), await IM.seen(), await kvReadGcKv(MMK.KEY)];
        const mm = arr(money && money.v), ids = {}; mm.forEach(x => { if (x && x.id) ids[x.id] = x; });
        try { await require('./_lib/owners.js').load(); } catch (e) {}   /* NONAMES: the owners' mailboxes by role */
        const boxes = IM.boxes();
        const watched = x => arr(x.cameTo).some(e => boxes.includes(low(e))) || arr(x.vias).some(v => boxes.some(b => low(v).indexOf(b) === 0));
        const caught = mm.filter(x => x && x.kind !== 'client_invoice' && watched(x)).slice(-15).reverse().map(x => ({ id: x.id, at: x.at, kind: x.kind, from: x.from, fromName: x.fromName, subject: x.subject,
          vendor: s(x.si && x.si.read && x.si.read.vendor), invoiceNumber: s(x.si && x.si.read && x.si.read.invoiceNumber), total: x.si && x.si.read ? x.si.read.total : 0, route: s(x.si && x.si.route), cameTo: arr(x.cameTo), vias: arr(x.vias) }));
        const list = items.filter(x => x && (x.status === 'open' ? !ids[x.id] : Date.now() - Date.parse(x.decidedAt || x.at) < 14 * 864e5)).slice(-120).reverse()
          .map(x => ({ id: x.id, at: x.at, sent: x.sent, from: x.from, fromName: x.fromName, subject: x.subject, text: s(x.text).slice(0, 600), files: arr(x.files).map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref })),
            reasons: arr(x.reasons), why: x.why, score: x.score, cameTo: arr(x.cameTo), status: x.status, by: x.by, decidedAt: x.decidedAt, mmId: x.mmId || '' }));
        let heldBills; if (who.admin) { try { heldBills = await require('./_lib/mailguard.js').heldBills(); } catch (e) { heldBills = undefined; } }   /* patch HELDBILL */
        return J(200, { ok: true, items: list, seen, boxes: boxes.map(b => ({ box: b, label: IM.label(b) })), copyTo: IM.copyAddrs()[0], gmailReading: require('./_lib/gmail.js').configured(), caught, heldBills, at: nowIso() }, C);
      } catch (e) { return J(502, { error: 'Could not read the possible invoices.' }, C); }
    }
    let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    if (!/^(yes|no)$/.test(s(b.op)) || !s(b.id)) return J(400, { error: 'Say yes or no for one e-mail.' }, C);
    try { const r = await IM.decide(s(b.id), b.op === 'yes', who, { moneyDeps: deps }); return J(r.ok ? 200 : (r.code || 400), r, C); }
    catch (e) { return J(503, { error: 'Could not save that yet (' + s(e && e.message).slice(0, 120) + ') — try again.' }, C); }
  }
  /* patch LEADQUEUE: 🙋 Unclaimed leads — GET → the queue (PM / APM / estimator roles, admins, the office); POST { op: 'take', id } (PM / APM /
     estimator role: the first one gets it — one compare-and-set) · { op: 'work', id } (an admin: "🙋 I'm qualifying this") · { op: 'send', id,
     to: { name, email } } (an admin: 👤 Send to a PM) · { op: 'office', id } (an admin: "Office to assign" — the office 🔔 + To-Do now) */
  if (qs.leadqueue && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    if (event.httpMethod === 'POST') {   /* patch PMJAN ASGRACE: { op: 'assign', id, to, from } — the office / an admin assigns a CRM lead; the first press wins */
      let b0 = {}; try { b0 = JSON.parse(rawBody(event) || '{}'); } catch (e) { b0 = {}; }
      if (s(b0.op) === 'assign') {
        try { const r = await require('./_lib/leadqueue.js').assign({ kvCas: (k, f) => kvCas(k, f), now: () => (typeof exports._now === 'function' ? exports._now() : Date.now()) }, s(b0.id).slice(0, 120), { email: who.email, name: s(who.name), admin: !!who.admin, office: !!who.office }, s(b0.to), s(b0.from)); return J(r.ok ? 200 : (r.code || 400), r, C); }
        catch (e) { return J(503, { error: 'Could not reach the lead list just now — try again.' }, C); }
      }
    }
    const LQ = require('./_lib/leadqueue.js'), D0 = lqDeps(await lqCrm());
    try {
      if (event.httpMethod === 'GET') { const v = await LQ.view(D0, who.email); if (!(v.canTake || v.admin || who.admin || who.office)) return J(403, { error: 'The 🙋 Unclaimed leads are for PMs, APMs, estimators, the office and admins.' }, C); return J(200, v, C); }
      let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
      const op = s(b.op), id = s(b.id).slice(0, 120); if (!id) return J(400, { error: 'Which lead?' }, C);
      let r;
      if (op === 'take') r = await LQ.take(D0, id, who.email);
      else if (op === 'work') r = await LQ.give(D0, id, who.email, null, LQ.WORK_HOW);
      else if (op === 'send') r = await LQ.give(D0, id, who.email, b.to && typeof b.to === 'object' ? { name: s(b.to.name).slice(0, 80), email: low(b.to.email).slice(0, 120) } : null, '👤 Sent by an admin (' + (s(who.name) || who.email) + ')');
      else if (op === 'office') r = await LQ.toOffice(D0, id, who.email);
      else return J(400, { error: 'Unknown op.' }, C);
      return J(r.ok ? 200 : (r.code || 400), r, C);
    } catch (e) { return J(503, { error: 'Could not reach the lead list just now — try again.' }, C); }
  }
  if (qs.bidfull) { const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C); return bfApi(event, qs, who, C); }   /* patch BIDFULL */
  /* patch LEADACCT: 🔑 Bid site accounts — the log (site, kind, date, forwarded to); Admin and Office only */
  if (event.httpMethod === 'GET' && qs.leadacct) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    try { const r = await require('./_lib/leadacct.js').view(who, { kvGet }, { all: qs.all === '1' }); return J(r.code, r.body, C); }
    catch (e) { return J(502, { error: 'Could not read the bid site accounts log.' }, C); }
  }
  /* patch LEADSEE: the small list the CRM's import reads (open items only) — every signed-in staff member */
  if (event.httpMethod === 'GET' && qs.leads) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    try {
      const [items, settings] = [await kvRead(KV), await kvGet(KV_SET)];
      if (items.exists === false && !items.v) { /* nothing yet */ }
      const l = liteList(items.v); l.items = bfRole(l.items, who);   /* patch BIDFULL: plan-site links for Admins only */
      let held; if (bfAdmin(who)) { try { held = await require('./_lib/mailguard.js').heldBids(); } catch (e) {} }   /* patch HELDBIDS: Admins only (only they can let a new sender in) */
      return J(200, { ok: true, lite: true, held, items: l.items, open: l.open, screened: liteScreened(items.v) /* patch SPAM2 */, sig: leadSigOf(items.v), settings: Object.assign({}, DEFAULT_SETTINGS, settings || {}), me: { email: who.email, admin: who.admin }, at: nowIso() }, C);
    } catch (e) { return J(502, { error: 'Could not read the lead inbox: ' + s(e && e.message) }, C); }
  }
  /* the CRM: the inbox list (+ the watcher's last run, the bid portal's state, the alert queue) */
  if (event.httpMethod === 'GET' && qs.list) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    try {
      const [items, settings, notices, watch] = [await kvGet(KV), await kvGet(KV_SET), await kvGet(KV_NOTE), await kvGet('gc_bid_watch_status')];
      const out = { items: bfRole(arr(items), who), settings: Object.assign({}, DEFAULT_SETTINGS, settings || {}), notices: who.admin ? arr(notices).filter(n => n && /(^|[.@])(google\.com|googlegroups\.com)$/i.test(s(n.from))) : [] /* patch LEADACCT: Google's notices only — never an account e-mail's body */, watch: watch || null, me: { email: who.email, admin: who.admin }, at: nowIso() };
      try { const st = await portalApi().status(); out.portal = { ready: !!st.ready, why: st.why || '', queued: arr(await kvGet(require('./_lib/bid-portal.js').KQ)).length }; } catch (e) { out.portal = { ready: false, why: 'unknown' }; }
      if (who.admin) { try { out.alerts = await alertsApi().state(); } catch (e) {} }
      try { out.estimator = await estimatorOf(out.settings); } catch (e) {}
      return J(200, out, C);
    } catch (e) { return J(502, { error: 'Could not read the lead inbox.' }, C); }
  }
  /* patch BIDFILTER: "Hide non-construction bids" — GET = the preview (how many, which), POST {confirm:true} = hide them
     (status dismissed, reason "Not construction (auto)"; nothing is deleted, a dismissed bid is never re-imported or e-mailed) */
  if (qs.cleanup && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office can hide bids.' }, C);   /* patch OFFICEFULL */
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    try {
      const settings = Object.assign({}, DEFAULT_SETTINGS, (await kvGet(KV_SET)) || {});
      if (event.httpMethod === 'GET') return J(200, Object.assign({ ok: true }, cleanupPick(arr(await kvGet(KV)), settings, true)), C);
      let b = {}; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
      if (b.confirm !== true) return J(400, { error: 'Preview first, then confirm.' }, C);
      let hid = [];
      await kvCas(KV, v => { const list = arr(v), pick = cleanupPick(list, settings, false), want = {}; pick.ids.forEach(i => { want[i] = 1; }); hid = [];
        const t = nowIso(); list.forEach(x => { if (x && want[x.id]) { x.status = 'dismissed'; x.reason = CLEANUP_REASON; x.by = who.email; x.dismissedAt = t; x.autoHidden = true; x.rev = (x.rev || 1) + 1; x.updatedAt = t; hid.push({ id: x.id, leadId: s(x.leadId) }); } });
        return hid.length ? list : undefined; });
      return J(200, { ok: true, hidden: hid.length, ids: hid.map(x => x.id), reason: CLEANUP_REASON }, C);
    } catch (e) { return J(502, { error: 'Could not hide the bids: ' + s(e && e.message) }, C); }
  }
  /* patch BW: 🔎 Bid boards — the built-in boards, the admins' own, their last run and SAM.gov */
  if (event.httpMethod === 'GET' && qs.sources) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office sees the bid boards.' }, C);   /* patch OFFICEFULL */
    const BW = require('./bid-watch.js');
    const settings = Object.assign({}, DEFAULT_SETTINGS, (await kvGet(KV_SET)) || {});
    const pub = x => ({ id: x.id, name: x.name, label: x.label || '', auto: !!x.auto, kind: x.kind || (x.auto ? 'links' : 'email'), url: x.url || '', how: x.how || '', local: !!x.local, unverified: !!x.unverified });
    const sk = await BW.samKey().catch(() => ({ key: '' }));   /* the key itself never leaves the server: where it came from + its last 4 */
    return J(200, { ok: true, builtins: BW.SOURCES.map(pub), custom: arr(settings.custom), settings: { keywords: BF.mergedLists(settings).keywords, exclude: BF.mergedLists(settings).exclude, allBids: settings.allBids !== false, sources: settings.sources || {} },
      defaults: { keywords: DEFAULT_SETTINGS.keywords, exclude: DEFAULT_SETTINGS.exclude }, cleanup: true,
      sam: { ready: !!sk.key, from: sk.from || '', last4: sk.key ? sk.last4 : '', settings: BW.samSettings(settings) }, watch: (await kvGet('gc_bid_watch_status')) || null }, C);
  }
  /* patch EST4: sub bids that came by e-mail to bids@ — the estimator's list (GET), pick the job / mark handled (POST) */
  /* patch BIDPDF: 📎 bid documents e-mailed to bids@ — GET the list (the newest 100) · POST { op: 'attach', id, jobId } (copies the files onto that
     bid job, 🔒 GrayCo only until shared) · { op: 'done', id } (nothing to attach). Staff only. */
  if (qs.biddocs) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (event.httpMethod === 'GET') {
      const list = arr(await kvGet(KV_BIDDOCS)).slice(-100).reverse();
      let jobs = []; try { jobs = (await portalJobs()).map(j => ({ id: j.id, title: j.title, po: j.po })); } catch (e) {}
      return J(200, { ok: true, items: list, jobs, unfiled: list.filter(x => x && x.status === 'unfiled').length }, C);
    }
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const x = arr(await kvGet(KV_BIDDOCS)).find(y => y && y.id === s(b.id)); if (!x) return J(400, { error: 'No such e-mail.' }, C);
    if (s(b.op) === 'done') { await kvCas(KV_BIDDOCS, v => { const l = arr(v); const y = l.find(z => z && z.id === x.id); if (!y) return undefined; y.status = 'done'; y.doneBy = who.email; y.doneAt = nowIso(); return l; }); return J(200, { ok: true }, C); }
    if (s(b.op) !== 'attach') return J(400, { error: 'Unknown action.' }, C);
    const jobId = s(b.jobId).slice(0, 80); if (!jobId) return J(400, { error: 'Pick the bid job.' }, C);
    let a; try { a = await require('./subportal.js')._hub.bdAttach(jobId, arr(x.files), { id: x.id, sender: s(x.from && (x.from.name || x.from.email)), at: x.at }); } catch (e) { return J(e && e.status === 404 ? 404 : 503, { error: s(e && e.message) || 'Not attached.' }, C); }
    let out = null;
    await kvCas(KV_BIDDOCS, v => { const l = arr(v); const y = l.find(z => z && z.id === x.id); if (!y) return undefined; Object.assign(y, { jobId, jobTitle: s(a.jobTitle) || s(b.jobTitle).slice(0, 200), status: 'attached', match: 'attached by ' + who.email, attachedBy: who.email, attachedAt: nowIso(), attached: { files: a.files, already: a.already, notCopied: a.notCopied } }); out = y; return l; });
    return J(200, { ok: true, item: out, attached: a }, C);
  }
  /* patch SUPQUOTE: 🧾 supplier quotes / orders / invoices from bids@ — GET ?supquotes=1[&pid=] · POST { op: confirm | move | status | archive }.
     Staff by ROLE only (never marketing, crew, subs, customers): the rows carry vendor prices. */
  if (qs.supquotes && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await (exports._test.staffAuth || staffAuth)(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    let b = {}; if (event.httpMethod === 'POST') { try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); } }
    try { const r = await SQB().api(who, event.httpMethod, qs, b, sqDeps()); return J(r.code, r.body, C); }
    catch (e) { return J(503, { error: 'Could not reach the supplier quotes just now (' + s(e && e.message).slice(0, 120) + ') — try again.' }, C); }
  }
  if (qs.subbids) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (event.httpMethod === 'GET') {
      const raw = arr(await kvGet(KV_SUBBIDS));
      /* patch MAILQUOTE: each e-mail read at load time (the price typed in the body / the file's read, the bidder, GrayCo's own mail
         marked "not a bid") — nothing stored changes; files with no price in the body are queued for the document reader once */
      const MQ = require('./_lib/mailquote.js'), SBX = require('./_lib/subbids.js');
      try { await require('./_lib/emailbidread.js').queue(raw.filter(x => x && x.kind !== 'unsorted'), { kvCas, KEY: KV_SUBBIDS, handOff: o => handOff(JSON.stringify(o)) }); } catch (e) {}
      const list = raw.slice(-200).reverse().map(x => { if (!x || typeof x !== 'object') return x; try { const y = SBX.fixRec(x), v = MQ.view(x); return Object.assign({}, x, { sub: y.sub, fwdBy: y.fwdBy || x.fwdBy, own: v.own, quote: MQ.crmView(v) }); } catch (e) { return x; } });
      let pj = []; try { pj = await portalJobs(); } catch (e) {}
      const jobs = pj.map(j => ({ id: j.id, title: j.title, po: j.po }));
      try { const BS = require('./_lib/bidshow.js'); if (pj.length) list.forEach((x, i) => { if (x && typeof x === 'object' && !x.own) list[i] = BS.settle(x, pj); }); } catch (e) {}   /* patch MAILQUOTE2: a scored guess not backed by the e-mail → Needs a job */   /* patch BIDSHOW: exactly named → on that bid job (read only) */
      return J(200, { ok: true, items: list, jobs, unmatched: list.filter(x => x && x.status === 'unmatched').length, needsJob: list.filter(x => x && x.status === 'unmatched' && !x.own && x.kind !== 'unsorted').length, canMove: require('./_lib/bidmove.js').canMove(who), unsorted: list.filter(x => x && x.status === 'unsorted').length }, C);
    }
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const op = s(b.op); let out = null, err = '';
    /* patch BIDSEND: an unsorted bids@ e-mail is a GC's reply to our bid on this lead (and GC row) */
    if (op === 'reply') {
      const x = arr(await kvGet(KV_SUBBIDS)).find(y => y && y.id === s(b.id)); if (!x) return J(400, { error: 'No such e-mail.' }, C);
      const fake = { id: x.id, messageId: x.id, from: { email: low(x.sub && x.sub.email), name: s(x.sub && x.sub.name) }, subject: x.subject, text: x.text, date: x.at, files: arr(x.files).filter(f => f && f.ref) };
      let r; try { r = await repliesApi().handle(fake, { force: { leadId: s(b.leadId), bidderId: s(b.bidderId) }, via: 'bids@ (sorted by ' + who.email + ')' }); } catch (e) { return J(503, { error: s(e && e.message) }, C); }
      if (!r || r.ok === false) return J(400, { error: (r && r.why) || 'That lead was not found.' }, C);
      await kvCas(KV_SUBBIDS, v => { const l = arr(v); const y = l.find(z => z && z.id === x.id); if (!y) return undefined; y.status = 'handled'; y.kind = 'reply'; y.leadId = s(b.leadId); y.handledBy = who.email; y.handledAt = nowIso(); out = y; return l; });
      return J(200, { ok: true, item: out, reply: r }, C);
    }
    /* patch MAILQUOTE: 📄 Read the attached file (again) — the background reader; ✎ a staff correction of the amount / basis / trade (logged) */
    if (op === 'read') {
      const x = arr(await kvGet(KV_SUBBIDS)).find(y => y && y.id === s(b.id)); if (!x) return J(400, { error: 'No such sub bid.' }, C);
      if (!require('./_lib/emailbidread.js').fileOf(x)) return J(409, { error: 'This e-mail has no file the reader can open.' }, C);
      await kvCas(KV_SUBBIDS, v => { const l = arr(v); const y = l.find(z => z && z.id === x.id); if (!y) return undefined; y.readQueuedAt = nowIso(); return l; });
      const ok = await handOff(JSON.stringify({ type: 'subbid.read', ids: [x.id], force: true, by: who.email }));
      return J(200, { ok: true, queued: ok }, C);
    }
    if (op === 'quote') {
      let res = null;
      await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === s(b.id)); if (!x) { err = 'No such sub bid.'; return undefined; }
        res = require('./_lib/mailquote.js').edit(x, { amount: b.amount, basis: b.basis, trade: b.trade, part: b.part }, { email: who.email, name: who.name });
        if (!res.ok) { err = res.error; return undefined; } if (res.same) return undefined; out = x; return l; });
      if (err) return J(400, { error: err }, C);
      const x2 = arr(await kvGet(KV_SUBBIDS)).find(y => y && y.id === s(b.id));
      return J(200, { ok: true, changes: res && res.changes, item: x2 ? Object.assign({}, x2, { quote: require('./_lib/mailquote.js').crmView(require('./_lib/mailquote.js').view(x2)) }) : null }, C);
    }
    /* patch MAILQUOTE2: a move goes to a real bid job (its title from the job itself); "" = back to Needs a job */
    if (op === 'assign' && s(b.jobId)) { let pj2 = []; try { pj2 = await portalJobs(); } catch (e) {} const j2 = pj2.find(j => j.id === s(b.jobId)); if (pj2.length && !j2) return J(400, { error: 'That bid job was not found.' }, C); if (j2) b.jobTitle = j2.title; }
    await kvCas(KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === s(b.id)); if (!x) { err = 'No such sub bid.'; return undefined; }
      if (op === 'assign' && require('./_lib/subbids.js').isOwnRec(x)) { err = 'This is GrayCo\'s own e-mail, not a sub\'s bid — it cannot go on a bid job.'; return undefined; }   /* patch MAILQUOTE */
      if (op === 'assign') { const MV = require('./_lib/bidmove.js'); if (!MV.canMove(who)) { err = MV.NO_ROLE; return undefined; } const r = MV.apply(x, { jobId: b.jobId, jobTitle: b.jobTitle }, who, b.why); if (!r.ok) { err = r.error; return undefined; } }   /* patch MAILQUOTE2: role-gated; every move kept on the record (x.jobLog), never purged */
      else if (op === 'done') { x.status = 'handled'; x.handledBy = who.email; x.handledAt = nowIso(); }
      else if (op === 'sub') { x.kind = 'sub'; x.status = x.jobId ? 'matched' : 'unmatched'; x.match = 'sorted by ' + who.email; }   /* patch BIDSEND: "it is a sub bid" */
      else { err = 'Unknown action.'; return undefined; }
      out = x; return l; });
    return err ? J(400, { error: err }, C) : J(200, { ok: true, item: out }, C);
  }
  /* patch PLANROOM: 📐 plan room details — GET ?planroom=1&key=item:<id>|lead:<id>|job:<id> (the last read) ·
     POST ?planroom=1 { op: 'read', id | leadId | jobId(s), url?, text?, file?: { name, data (base64 PDF) } } · { op: 'save', …, fields, checklist } ·
     { op: 'check', url } (public or sign-in only, nothing fetched). Staff only. */
  if (qs.planpick && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) return planPickApi(event, qs, C);   /* patch PLANPICK: 📐 Plans */
  if (qs.planroom && (event.httpMethod === 'GET' || event.httpMethod === 'POST')) {
    const who = await (exports._test.staffAuth || staffAuth)(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    if (!dbReady()) return J(500, { error: 'Supabase is not configured on Netlify.' }, C);
    if (event.httpMethod === 'GET') { const k = s(qs.key).slice(0, 120); const v = await kvGet(KV_PR); const r = v && v.reads && typeof v.reads === 'object' ? v.reads[k] : null; return J(200, { ok: true, key: k, read: r || null }, C); }
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const op = s(b.op) || 'read', by = s(who.name) || who.email;
    if (op === 'check') { const c = PRL().classify(s(b.url)); return J(200, { ok: true, kind: c.kind, public: !!c.ok, board: s(c.board), why: s(c.why), todo: s(c.todo) }, C); }
    if (op === 'save') { try { const r = await planRoomRun(b, by, { edit: true }); return J(r.ok ? 200 : (r.code || 400), r.ok ? r : { error: r.error }, C); } catch (e) { return J(502, { error: 'Could not save: ' + s(e && e.message).slice(0, 160) }, C); } }
    if (op !== 'read') return J(400, { error: 'Unknown action.' }, C);
    if (b.file && s(b.file.data).length > 6 * 1024 * 1024) return J(413, { error: 'That PDF is too big to send here (over about 4 MB) — paste the invitation pages only, or forward the e-mail to bids@grayco-cs.com.' }, C);
    if (!(await prBudget('hand'))) return J(429, { error: 'Plan rooms were read 60 times in the last hour — try again in a while.' }, C);
    const pasted = !!(s(b.text) || (b.file && b.file.data));
    /* the slow part in the background function (15 minutes) when it can take the body; the CRM polls GET ?planroom=1&key=… */
    if (b.inline !== true) {
      const body = JSON.stringify({ type: 'planroom.read', b: { id: s(b.id), leadId: s(b.leadId), jobId: s(b.jobId), jobIds: arr(b.jobIds).slice(0, 3), url: s(b.url), text: s(b.text).slice(0, 60000), file: b.file && s(b.file.data) ? { name: s(b.file.name).slice(0, 120), data: s(b.file.data) } : undefined }, by });
      if (body.length < 380000 && await handOff(body)) { await prRemember([prKey(b)], { state: 'running', by }); return J(202, { ok: true, started: true, key: prKey(b) }, C); }
    }
    /* here and now (no background function, or a big PDF): a short time budget; an AI read that does not answer in time leaves the plain reader's answer */
    try { const r = await planRoomRun(b, by, { budgetMs: 7000, pauseMs: 300, aiTimeoutMs: 7000 }); return J(r.ok ? 200 : (r.code || 400), r.ok ? r : { error: r.error }, C); }
    catch (e) { return J(502, { error: 'Could not read it just now (' + s(e && e.message).slice(0, 120) + ') — try again.' }, C); }
  }
  if (event.httpMethod !== 'POST') return J(405, { error: 'Method not allowed' }, C);

  /* LA: a lead assigned to someone in the CRM (or entered by hand for them): tell that person now (once) */
  if (qs.notify) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const lead = b && b.lead; if (!lead || !s(lead.id)) return J(400, { error: 'No lead.' }, C);
    /* ASGTEXT: a person's own assignment (b.manual): the Lead Inbox item's hold ends ("released by assignment", who / when), and the assignee is texted */
    const manual = b.manual === true && !/^auto\b/i.test(s(lead.assignedBy));
    if (manual && s(lead.inboxId)) { try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === s(lead.inboxId)); if (!x) return undefined;
      const est = !!s(lead.estimator) && !s(lead.pm), nm = s(est ? lead.estimator : lead.pm).slice(0, 80), at = nowIso(); if (!nm) return undefined;
      /* patch LEADASSIGN (owner 12/14 "I assigned some of these to Wesley and it still says Glenn"): the item takes the PERSON's choice
         (was: only when it had nobody — an item that kept the old estimator copied him back onto the CRM lead at the next import) */
      let ch = false; const cur = s(est ? x.estimator : x.pm);
      if (low(cur) !== low(nm) || x.assignManual !== true) { if (est) { x.estimator = nm; x.estimatorEmail = low(lead.estimatorEmail).slice(0, 120); if (x.pm && low(x.pm) === low(cur)) { x.pm = ''; x.pmEmail = ''; } } else { x.pm = nm; x.pmEmail = low(lead.pmEmail).slice(0, 120); }
        x.assignedBy = s(lead.assignedBy) || who.email; x.assignedAt = s(lead.assignedAt) || at; x.assignManual = true; delete x.autoAssignedAt; ch = true; }
      if (x.hold && x.hold.state === 'held') { x.hold = Object.assign({}, x.hold, { state: 'released by assignment', to: nm, doneAt: at, doneBy: s(who.name) || who.email }); ch = true; }
      if (!ch) return undefined; if (x.status === 'new') x.status = 'imported';
      x.rev = (x.rev || 1) + 1; x.updatedAt = at; return list; }); } catch (e) {} }
    if (manual && s(lead.inboxId) && s(lead.pm || lead.estimator)) { try { await require('./_lib/lsaopen.js').closeFor(s(lead.inboxId), 'given to ' + s(lead.pm || lead.estimator), s(who.name) || who.email); } catch (e) {} }   /* LSASENDNOPH */
    try { const r = await alertsApi().notifyAssigned(lead, { by: who.email, byName: who.name, manual }); return J(200, Object.assign({ ok: true }, r), C); } catch (e) { return J(503, { error: s(e && e.message) }, C); }
  }
  /* patch PORTALSTAGE: 👤 an estimator invite (🔔 + a work-hours text) and 🙋 a lead picked up (🔔 to the admins) — _lib/jobassign.js */
  if (qs.estinvite || qs.estpickup) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const lead = b && b.lead; if (!lead || !s(lead.id)) return J(400, { error: 'No lead.' }, C);
    const JA = require('./_lib/jobassign.js'), actor = { email: who.email, name: who.name };
    try { const r = qs.estinvite ? await JA.leadInvite(lead, s(b.email), actor) : await JA.leadPickup(lead, actor); return J(200, Object.assign({ ok: true }, r), C); } catch (e) { return J(503, { error: s(e && e.message) }, C); }
  }
  if (qs.act || qs.settings || qs.watch || qs.boards || qs.testread) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    /* patch BW: "Test read" — one look at a page now, nothing kept */
    if (qs.testread) {
      if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office tests a bid board.' }, C);
      try { const r = await require('./bid-watch.js').testRead(b, { settings: await kvGet(KV_SET), fetchImpl: exports._fetch }); return J(200, r, C); }
      catch (e) { return J(502, { ok: false, why: 'Could not read it: ' + s(e && e.message) }, C); }
    }
    /* patch BW: add / change / remove an admin's own bid board (built-ins can only be switched off) */
    if (qs.boards) {
      if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office changes the bid boards.' }, C);
      const BW = require('./bid-watch.js'), op = s(b.op);
      /* the SAM.gov key, entered here: kept sealed server-side; only its last 4 come back */
      if (op === 'samkey') {
        const k = s(b.key).replace(/\s+/g, '');
        const r = await BW.samKeySet(k, who.email);
        if (r === false) return J(400, { error: 'That does not look like a SAM.gov API key (letters and numbers, 20–80 long).' }, C);
        if (!r) return J(503, { error: 'Could not save the key — try again.' }, C);
        const sk = await BW.samKey().catch(() => ({ key: '' }));
        return J(200, { ok: true, sam: { ready: !!sk.key, from: sk.from || '', last4: sk.key ? sk.last4 : '' } }, C);
      }
      if (op === 'samtest') { const r = await BW.samTest(s(b.key).replace(/\s+/g, ''), { fetchImpl: exports._fetch }); return J(200, r, C); }
      if (!/^(add|update|remove)$/.test(op)) return J(400, { error: 'Unknown action.' }, C);
      let err = '', done = null, wasEmail = false;
      try {
        await kvCas(KV_SET, v => {
          const cur = Object.assign({}, DEFAULT_SETTINGS, v || {}); const list = arr(cur.custom).slice();
          if (op === 'remove') { const i = list.findIndex(x => x && x.id === s(b.id)); if (i < 0) { err = 'No such bid board.'; return undefined; } done = list.splice(i, 1)[0]; }
          else {
            const old = op === 'update' ? list.find(x => x && x.id === s(b.id)) : null;
            if (op === 'update' && !old) { err = 'No such bid board.'; return undefined; }
            if (op === 'add' && list.length >= 60) { err = 'That is 60 boards already — remove one first.'; return undefined; }
            const c = BW.cleanCustom(Object.assign({}, b.source || {}, { addedBy: who.email }), old || {}); if (c.err) { err = c.err; return undefined; }
            if (list.some(x => x && x !== old && x.url && c.src.url && low(x.url) === low(c.src.url))) { err = 'That address is already a bid board.'; return undefined; }
            wasEmail = !!(old && old.kind === 'email');
            if (old) list[list.indexOf(old)] = c.src; else list.push(c.src); done = c.src;
          }
          cur.custom = list; cur.updatedAt = nowIso(); return cur;
        });
      } catch (e) { return J(503, { error: s(e.message) }, C); }
      if (err) return J(400, { error: err }, C);
      /* an e-mail-alert board: one shared sign-up to-do for the owners and the office (once per board) */
      let todo = false;
      if (op !== 'remove' && done && done.kind === 'email' && !wasEmail) { try { todo = await signupTodo(done, who); } catch (e) {} }
      return J(200, { ok: true, source: done, todo }, C);
    }
    if (qs.settings) {
      if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office changes the bid watcher.' }, C);
      try { const r = await kvCas(KV_SET, v => cleanSettings(b, v)); return J(200, { ok: true, settings: r.value, estimator: await estimatorOf(r.value) }, C); } catch (e) { return J(/look right/.test(s(e.message)) ? 400 : 503, { error: s(e.message) }, C); }
    }
    if (qs.watch) {
      if (!(who.admin || who.office)) return J(403, { error: 'Only an admin or the office runs the bid watcher by hand.' }, C);
      const body = JSON.stringify({ type: 'watch.run', by: who.email, source: s(b.source) });
      if (await handOff(body)) return J(202, { ok: true, started: true }, C);
      try { const out = await require('./bid-watch.js').runAll({ only: s(b.source), budgetMs: 20000 }); return J(200, out, C); } catch (e) { return J(502, { error: 'The watcher could not run: ' + s(e.message) }, C); }
    }
    const need = OPS[s(b.op)]; if (!need) return J(400, { error: 'Unknown action.' }, C);
    if (need === 'admin' && !(who.admin || who.office)) return J(403, { error: 'Only an admin or the office can do that.' }, C);   /* patch OFFICEFULL */
    if (s(b.op) === 'portal') {   /* patch LEADS: the lead's sub bid job — private (invited subs only) by default; public only on a person's say-so */
      const mode = /^(draft|private|public)$/.test(s(b.mode)) ? s(b.mode) : 'private';
      if (mode === 'public' && !who.admin && !(await isEstimator(who.email))) return J(403, { error: 'Only an admin or an estimator can make a bid job public to all subs.' }, C);
      let it = null;
      if (s(b.id)) { const items = arr(await kvGet(KV)); it = items.find(x => x && x.id === s(b.id)); if (it) it = liveTarget(items, it); if (!it || it.status === 'dismissed') return J(404, { error: 'No such lead in the inbox.' }, C); }
      else if (b.lead && s(b.lead.id)) it = leadItem(b.lead);
      else return J(400, { error: 'No lead.' }, C);
      if (mode === 'public') { const RBX = require('./_lib/resbids.js'); if (RBX.isResidential(it)) return J(409, { error: RBX.MSG_PUBLIC, resbids: { residential: true, why: 'public' } }, C); }   /* patch RESBIDS (owner 12/16) */
      const auto = false;   /* patch BIDAUTO: a person's call opens it as they chose; nothing opens a job by itself (was: BID_PORTAL_AUTO=1 opened a draft as private) */   /* patch BIDPOST: no automatic private job */   /* patch SYS: an estimator lead's bid job is PRIVATE at once (never downgrades a public one) */
      let pr; try { pr = await portalApi().setPortal(it, { mode: auto ? 'private' : mode, auto, scope: b.scope, scopeMode: b.scopeMode, sharedNotes: b.sharedNotes, plansLinks: b.plansLinks || it.plansLinks }, who); } catch (e) { return J(502, { error: 'The sub bid portal could not be reached: ' + s(e && e.message) }, C); }
      if (!pr.ok) return J(pr.code || 502, Object.assign({ error: pr.error }, pr.toAdmin ? { toAdmin: pr.toAdmin } : {}, pr.noPlans ? { noPlans: pr.noPlans } : {}, pr.plansUnsure ? { plansUnsure: true } : {}, pr.prio10 ? { prio10: pr.prio10 } : {}), C);   /* patch BPREADY */
      const mark = { jobId: pr.jobId, state: pr.state, visibility: pr.visibility, at: nowIso(), by: who.email };
      if (s(b.id)) { try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === it.id); if (!x) return undefined; x.portal = Object.assign({}, x.portal || {}, mark); x.updatedAt = nowIso(); return list; }); } catch (e) {} }
      return J(200, Object.assign({ ok: true }, mark), C);
    }
    if (s(b.op) === 'publish') {   /* "Publish to bid portal": the ONLY way a draft reaches the subs */
      const items = arr(await kvGet(KV)); let it = items.find(x => x && x.id === s(b.id)); if (it) it = liveTarget(items, it);
      if (!it || it.status === 'dismissed') return J(404, { error: 'No such lead in the inbox.' }, C);
      { const RBX = require('./_lib/resbids.js'); if (RBX.isResidential(it)) return J(409, { error: RBX.MSG_PUBLIC, resbids: { residential: true, why: 'publish' } }, C); }   /* patch RESBIDS (owner 12/16): a residential lead never goes up 🌐 public as a whole job from here */
      let pr; try { pr = await portalApi().publish(it, who); } catch (e) { return J(502, { error: 'The bid portal could not be reached: ' + s(e && e.message) }, C); }
      if (!pr.ok) return J(pr.code || 502, Object.assign({ error: pr.error }, pr.toAdmin ? { toAdmin: pr.toAdmin } : {}, pr.noPlans ? { noPlans: pr.noPlans } : {}, pr.plansUnsure ? { plansUnsure: true } : {}, pr.prio10 ? { prio10: pr.prio10 } : {}), C);   /* patch BPREADY */
      let item = null;
      try { await kvCas(KV, v => { const list = arr(v); const x = list.find(y => y && y.id === it.id); if (!x) return undefined; x.portal = Object.assign({}, x.portal || {}, { jobId: pr.jobId, state: 'published', publishedAt: nowIso(), publishedBy: who.email }); x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); item = x; return list; }); } catch (e) {}
      return J(200, { ok: true, state: 'published', jobId: pr.jobId, already: !!pr.already, item }, C);
    }
    let res = null;
    try { await kvCas(KV, v => { const r = applyAct(v, b, who); res = r; return r.err ? undefined : r.items; }); }
    catch (e) { return J(503, { error: s(e.message) }, C); }
    if (res && res.err) return J(404, { error: res.err }, C);
    return J(200, { ok: true, item: res && res.item }, C);
  }

  /* Resend → us */
  const raw = rawBody(event);
  const v = verified(event, raw);
  if (!v.ok) return J(v.code, { error: v.why });
  let evt; try { evt = JSON.parse(raw || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }); }
  if (s(evt.type) && s(evt.type) !== 'email.received') return J(200, { ok: true, ignored: 'event ' + evt.type });
  /* cheap routing before the hand-off: mail plainly for bills@ / claims@ is not touched */
  if (otherInbox(evt.data || evt)) { try { await require('./_lib/mailcenter.js').log(evt, { status: 200, body: { ok: true, ignored: 'for bills@ / claims@ (their own inbox handles it)' } }, { kvCas }); } catch (e) {} return J(200, { ok: true, ignored: 'not addressed to the bid inbox' }); }
  { const h = await require('./_lib/automations.js').gate('bids_inbox', 1, [s(evt.data && evt.data.subject).slice(0, 80)]); if (h) return J(503, { ok: false, held: h.held, error: 'bids@ / leads@ intake is switched off in ⚡ Automations — try again later.' }); }   /* patch AUTOPANEL */
  /* its own row first: if not even that can be written, the mail service is told so and sends it again */
  if (dbReady() && await keepApi().accept(evt) === 'down') return J(503, { ok: false, error: 'GrayCo could not keep this e-mail yet — retry.' });
  if (await handOff(raw)) return J(200, { ok: true, accepted: true, how: v.how });
  const t0 = Date.now(), r = await fileMail(evt, { inline: true });
  (r.status >= 500 ? console.error : console.log)(logLine(evt, r, Date.now() - t0));   /* patch MAILFIX */
  return J(r.status, r.body);
};

/* bid-inbox-background.js calls this: same work, after the hand-off signature is checked */
exports.backgroundHandler = async function(event){
  const raw = rawBody(event);
  if (!handoffOk(event, raw)) return J(401, { error: 'Not from the bid inbox.' });
  let evt; try { evt = JSON.parse(raw || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }); }
  if (evt && evt.type === 'planscope.build') { try { const r = await require('./_lib/planscope-io.js').build(s(evt.jobId), { by: s(evt.by), auto: evt.auto === true });   /* patch SPECMATS: + the automatic read */ console.log('[bid-inbox] ' + JSON.stringify({ planscope: { job: s(evt.jobId), status: r.status, run: r.run && { pages: r.run.pages, aiCalls: r.run.aiCalls, chars: r.run.chars, capped: r.run.capped } } })); return J(200, { ok: true }); } catch (e) { console.error('[bid-inbox] planscope', e && e.message); return J(200, { ok: false }); } }   /* patch PLANSCOPE: 📐 Build scopes from plans */
  if (evt && evt.type === 'tpa.pull') { try { const out = await require('./_lib/tpamail.js').drain({ budgetMs: 600000 }); console.log('[bid-inbox] ' + JSON.stringify({ programJobs: out })); } catch (e) { console.log('[bid-inbox] program jobs: ' + String(e && e.message || e).slice(0, 200)); } return { statusCode: 202 }; }   /* patch TPAJOBS */
  if (evt && evt.type === 'resume.pull') { try { const out = await require('./_lib/resumemail.js').drain({ budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ resumes: out })); return { statusCode: 202 }; } catch (e) { console.log('[bid-inbox] resumes: ' + String(e && e.message || e).slice(0, 200)); return { statusCode: 202 }; } }   /* patch RESUMES */
  if (evt && evt.type === 'sentpdf.pull') { try { const out = await require('./_lib/sent-pdf.js').drain({ budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ sentPdfs: out })); return { statusCode: 202 }; } catch (e) { console.error('[bid-inbox] sent pdfs: ' + s(e && e.message)); return { statusCode: 202 }; } }   /* patch SENTPDF */
  if (evt && evt.type === 'money.pull') { try { const out = await require('./_lib/money-box.js').drain({ budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ inbox: 'office@ mailbox', read: out.read || 0, filed: (out.filed || []).map(f => f.ignored ? 'ignored: ' + f.ignored : f.error ? 'error: ' + f.error : (f.kind || '?') + (f.route ? ' ' + f.route : '')).slice(0, 20), skipped: out.skipped || '' })); return J(200, out); } catch (e) { console.error('[bid-inbox] office@ mailbox read failed: ' + (e && e.message)); return J(500, { error: 'mailbox read failed' }); } }   /* patch SUBINV */
  if (evt && evt.type === 'subbid.read') { try { const out = await require('./_lib/emailbidread.js').drain(arr(evt.ids), { kvGet, kvCas, KEY: KV_SUBBIDS, force: evt.force === true, by: s(evt.by) }); console.log('[bid-inbox] ' + JSON.stringify({ subBidRead: out.map(o => o.status || 'skipped') })); return J(200, { ok: true }); } catch (e) { console.error('[bid-inbox] e-mailed bid file read failed: ' + s(e && e.message)); return J(500, { error: 'read failed' }); } }   /* patch MAILQUOTE */
  if (evt && evt.type === 'planroom.auto') { try { const ids = arr(evt.ids).map(s).slice(0, 5), items = arr(await kvGet(KV)).filter(x => x && ids.indexOf(x.id) >= 0); const r = await planRoomAuto(items, { inline: true }); console.log('[bid-inbox] ' + JSON.stringify({ planRoomAuto: r })); return J(200, r); } catch (e) { console.error('[bid-inbox] plan room auto read failed: ' + s(e && e.message)); return J(500, { error: 'plan room auto read failed' }); } }   /* patch PLANROOM */
  if (evt && evt.type === 'planroom.read') { try { const r = await planRoomRun(evt.b || {}, s(evt.by) || 'staff', { budgetMs: 120000 }); if (!r.ok) await prRemember([prKey(evt.b || {})], { state: 'error', why: s(r.error) }); console.log('[bid-inbox] ' + JSON.stringify({ planRoom: prKey(evt.b || {}), ok: !!r.ok })); return J(200, { ok: !!r.ok }); } catch (e) { await prRemember([prKey(evt.b || {})], { state: 'error', why: s(e && e.message).slice(0, 160) }); console.error('[bid-inbox] plan room read failed: ' + s(e && e.message)); return J(500, { error: 'plan room read failed' }); } }   /* patch PLANROOM */
  if (evt && evt.type === 'planpick.run') { try { const r = await planPickRun(arr(evt.ids).map(s).slice(0, 40), { by: s(evt.by) || 'Plan pickup', budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ planPick: r.states, added: r.added })); return J(200, r); } catch (e) { console.error('[bid-inbox] plan pickup failed: ' + s(e && e.message).slice(0, 160)); return J(500, { error: 'plan pickup failed' }); } }   /* patch PLANPICK */
  if (evt && evt.type === 'planpick.list') { try { const r = await planRoomLeads({ budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ planRoomLeads: { found: r.found, added: r.added, known: r.known } })); return J(200, { ok: true }); } catch (e) { console.error('[bid-inbox] planpick.list ' + s(e && e.message)); return J(200, { ok: false }); } }   /* patch PPLOGIN */
  if (evt && evt.type === 'planpick.nightly') { try { const r = await planPickNightly({ budgetMs: 780000 }); console.log('[bid-inbox] ' + JSON.stringify({ planPickNightly: { open: r.open, checked: r.checked, added: r.added } })); return J(200, r); } catch (e) { console.error('[bid-inbox] nightly plan pickup failed: ' + s(e && e.message).slice(0, 160)); return J(500, { error: 'nightly plan pickup failed' }); } }   /* patch PLANPICK */
  if (evt && evt.type === 'watch.run') { try { const out = await require('./bid-watch.js').runAll({ only: s(evt.source), by: s(evt.by) }); console.log('[bid-inbox] ' + JSON.stringify({ inbox: 'bid watcher', source: s(evt.source) || 'all', ok: !!(out && out.ok !== false) })); return J(200, out); } catch (e) { console.error('[bid-inbox] watcher failed: ' + (e && e.message)); return J(500, { error: 'watcher failed' }); } }
  CAS_MS = 30000;
  if (evt && evt.type === 'mail.retry') { try { const out = await retryMail(arr(evt.ids).map(s).slice(0, 40), 720000); console.log('[bid-inbox] ' + JSON.stringify({ mailRetry: out })); return J(200, out); } catch (e) { console.error('[bid-inbox] mail retry: ' + s(e && e.message).slice(0, 160)); return J(500, { error: 'mail retry failed' }); } }
  const t0 = Date.now(), r = await fileMail(evt, { rerun: !!(evt && evt.rerun), ms: TRY_MS });
  (r.status >= 500 ? console.error : console.log)(logLine(evt, r, Date.now() - t0));   /* patch MAILFIX: ONE line per e-mail, always — the outcome and why */
  return J(r.status, r.body);
};

/* shared with bid-watch.js, and the test harness */
exports._lib = { ppReadyCtx, handOff, lqDeps, auto48, roleRules, emergLadder, emergTick2, elDeps, planRoomSource, leadSigOf, liteList, KV_SIG, routeLead, releaseHolds, defaultAssign, holdPick, env, s, low, arr, nowIso, sha256, sb, sbUrl, svcH, kvRead, kvGet, kvCas, kvPut, upsert, afterStore, flushPortal, portalApi, alertsApi, findMatch, normTitle, normCity, normNum, itemId, isoDay, hhmm, dueOf, guessType, boardOf,
  decodeEntities, htmlToText, DEFAULT_SETTINGS, KV, KV_SET, dbReady, sbKey, estimatorOf, isCommercial };
exports._test = { bfUpsert, bfApi, bfRole, bfAdmin, rawText, bidDocsFromEmail, KV_BIDDOCS, radiusGate, miles, bidPath, noticeGate, cleanupPick, CLEANUP_REASON, BF, bidsKind, knownSubs, repliesApi, unsortedBidsMail, fetchPlans, leadItem, isCommercial, estimatorOf, subBidFromEmail, portalJobs, KV_SUBBIDS, svixOk, verified, forBids, forLeads, leadAddrs, forOrders, orderAddrs, otherInbox, ownOrAuto, linksOf, sourceHint, recordsFrom, extract, readMail, processEvent, applyAct, upsert, findMatch, trim, handoffSig, staffAuth, cleanSettings, LEAD_TOOL, afterStore, flushPortal, kvTable, resetKvTable: () => { KVT = null; } };
/* patch WEB: website-intake.js keeps an applicant's résumé in crm-files the same way */
exports._lib.storeFile = storeFile;
exports._lib.staffOf = staffOf;   /* patch MAILOPEN */
exports._lib.pickUp = pickUp;
Object.assign(exports._test, { fileMail, retryMail, keepApi, resendGet, setTry: (f, cas) => { TRY_WAIT = f || TRY_WAIT; CAS_MS = cas || CAS_MS; } });
exports._lib.handOffJson = function(obj){ return handOff(JSON.stringify(obj)); };   /* patch SUBINV: mail-all-sync → the office@ mailbox reader in the background */
exports._test.processEvent = processEvent;
exports._test.planRoomRun = planRoomRun; exports._test.planRoomAuto = planRoomAuto; exports._test.prBudget = prBudget; exports._test.KV_PR = KV_PR;   /* patch PLANROOM */
exports._test.outcomeOf = outcomeOf; exports._test.logLine = logLine; exports._test.KV_RECV = KV_RECV;   /* patch MAILFIX */
exports._test.estimateMail = estimateMail; exports._test.forEstimates = forEstimates;   /* patch ESTIN: tests */   /* patch MAILC: tests */
exports._test.pdfOpenOf = pdfOpenOf;   /* patch PDFOPEN */
exports._test.planPickRun = planPickRun; exports._test.planPickNightly = planPickNightly; exports._test.planPickMail = planPickMail; exports._test.KV_PP = KV_PP; exports._test.ppKey = ppKey;   /* patch PLANPICK */
exports._lib.planPickNightly = planPickNightly; exports._lib.planRoomLeads = planRoomLeads; exports._lib.planRoomLeadsDaily = planRoomLeadsDaily;   /* patch PPLOGIN */
exports._test.planRoomLeads = planRoomLeads; exports._test.planRoomLeadsDaily = planRoomLeadsDaily; exports._test.ppListRecord = ppListRecord; exports._test.KV_PPLIST = KV_PPLIST;
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
