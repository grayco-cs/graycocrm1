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
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
/* CORS: only the CRM's own site may call from a browser (SITE_ORIGIN, comma list). */
function gcCors(event, methods, extraHeaders){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',')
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
  let role = null, listed = false, name = '';
  if (svc) {
    try {
      const r = await fetch(url + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email),
        { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
      if (r.ok) {
        listed = true;
        const rows = await r.json();
        const row = Array.isArray(rows) && rows[0];
        if (row && row.active !== false) { role = String(row.role || 'staff').toLowerCase(); name = row.name || ''; }
      }
    } catch (e) {}
  }
  if (!listed) {
    if (svc) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD: not readable = try again, never a yes */
    const env = (process.env.STAFF_EMAILS || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    if (env.indexOf(email) > -1) role = 'staff';
  }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name, userId: user.id || '' };
}
/* ── end GrayCo staff check ────────────────────────────────────────────────── */

// netlify/functions/integrations.js
// GrayCo — THE INTEGRATIONS OUTBOX SENDER (patch BB, Insurance restoration).
// "This is the master CRM and I'll always have to use APIs to put information on other programs."
//
// The CRM queues every claim note / status change / document / estimate per connected program
// (gc_kv "gc_integration_outbox") and calls this function to send each one. Signed-in GrayCo
// staff only (the staff check above). Credentials live ONLY here, as Netlify env vars:
//
//   Email to program  RESEND_API_KEY (already set)  [+ CLAIMS_FROM, default office@grayco-cs.com]
//   Generic webhook   GC_WEBHOOK_URL  [+ GC_WEBHOOK_SECRET → X-GrayCo-Signature: sha256=<hmac>]
//   DASH              DASH_API_BASE + DASH_API_KEY      — needs Cotality API access (Digital Hub
//                     Alliance self-service API). Adapter below; the endpoint path is a placeholder
//                     until Cotality's documentation is in hand (DASH_NOTES_PATH overrides it).
//   XactAnalysis      XA_API_BASE + XA_API_KEY + XA_COMPANY_ID — needs a Verisk / Xactware partner
//                     integration (PRS partner program). Same: placeholder path (XA_NOTES_PATH).
//
// POST {action:'status'}           → { programs: { dash|xa|email|webhook: { ready, needs } } }
// POST {action:'send', item:{…}}   → { ok, remoteId } | { ok:false, error, needsAccess?, permanent? }
// The same item id is never sent twice (gc_kv "gc_integration_sent", service key) — two devices
// or a retry after a lost answer cannot double-post a note into DASH.

const crypto = require('crypto');
const RESEND_URL = 'https://api.resend.com/emails';
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function SH(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function escH(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ n = Number(n) || 0; return '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

function status(){
  const P = {};
  P.email = env('RESEND_API_KEY') ? { ready: true } : { ready: false, needs: 'RESEND_API_KEY' };
  P.webhook = env('GC_WEBHOOK_URL') ? { ready: true } : { ready: false, needs: 'GC_WEBHOOK_URL (+ GC_WEBHOOK_SECRET)' };
  P.dash = env('DASH_API_BASE') && env('DASH_API_KEY') ? { ready: true } : { ready: false, needs: 'DASH API access (Cotality Digital Hub Alliance) → DASH_API_BASE + DASH_API_KEY' };
  P.xa = env('XA_API_BASE') && env('XA_API_KEY') && env('XA_COMPANY_ID') ? { ready: true } : { ready: false, needs: 'XactAnalysis partner integration (Verisk) → XA_API_BASE + XA_API_KEY + XA_COMPANY_ID' };
  return P;
}

/* ── never the same item twice ── */
async function sentMap(){
  if (!svcKey()) return null;
  try {
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.gc_integration_sent', { headers: SH() });
    if (!r.ok) return null;
    const rows = await r.json(); const v = rows && rows[0] && rows[0].value;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) { return null; }
}
/* patch SENDONCE: who sends this number? It is written down BEFORE the e-mail goes out, and only one can write it (compare and swap on the one row), so two
   requests at the same moment, or a second one because the first answer was lost, never send twice.
   → { mine } go · { done: record } it is out · { busy } another request is sending it now · { unsure } one began long ago and never said how it ended · { down } */
const TAKE_MS = 2 * 60e3, SURE_MS = 23 * 36e5;   /* inside a day the mail service itself sends one number once, so a broken-off try may be finished */
const now = () => require('./_lib/mailguard.js').D.now();
function change(fn){ return require('./_lib/claimmail.js').change('gc_kv', 'gc_integration_sent', v => fn(v && typeof v === 'object' && !Array.isArray(v) ? v : {})); }
function trim(m){ const keys = Object.keys(m); if (keys.length > 5000) keys.sort(function(a, b){ return s(m[a].at) < s(m[b].at) ? -1 : 1; }).slice(0, keys.length - 5000).forEach(function(k){ delete m[k]; }); return m; }
const never = x => !!x && !x.taking && /^(paused|golive|jan)-/.test(s(x.remoteId));   /* patch HELDMAIL: written down as sent, but data-entry mode kept it back: it never went out, a person may send it again */
async function take(id){
  if (!svcKey()) return { down: true };
  const me = crypto.randomBytes(9).toString('hex'); let out = {};
  const r = await change(m => { const x = never(m[id]) ? null : m[id], age = x ? now() - Date.parse(x.first || x.at) : 0; out = { mine: me };
    if (x && !x.taking) { out = { done: x }; return undefined; }
    if (x && now() - Date.parse(x.at) < TAKE_MS) { out = { busy: true }; return undefined; }
    if (x && age > SURE_MS) { out = { unsure: true }; return undefined; }
    m[id] = { at: new Date(now()).toISOString(), first: x ? x.first || x.at : new Date(now()).toISOString(), taking: me }; if (x) m[id].again = true; return trim(m); });
  return r.ok ? out : { down: true };
}
async function markSent(id, rec){ return change(m => { if (m[id] && !m[id].taking) return undefined; m[id] = rec; return trim(m); }); }
/* not sent: the number is free again. lost = no answer at all, or an earlier try of this number never said how it ended: free too, but the day it began stays, so it is never sent on a guess later */
async function giveBack(id, me, lost){ return change(m => { if (!m[id] || m[id].taking !== me) return undefined; if (lost || m[id].again) m[id].at = new Date(now() - TAKE_MS).toISOString(); else delete m[id]; return m; }); }
/* a document from the private bucket: bytes (to attach) or a 7-day signed link (for webhooks) */
function refPath(ref){ const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(ref)); return m ? m[1] : ''; }
async function fileBytes(ref){
  const path = refPath(ref); if (!path || !svcKey()) return null;
  try { const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { headers: SH() }); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer());
    return crypto.createHash('sha256').update(b).digest('hex') === path.slice(0, 64) ? b : null; }   /* the address is the file's fingerprint: other bytes there are not the file somebody OK'd */ catch (e) { return null; }
}
/* patch HELDMAIL: a file that cannot be read or is too big for an e-mail: nothing goes out, and it says so. Never the e-mail without its file. → { bytes } or the answer */
async function mustHave(f){
  const b = await fileBytes(f.ref), nm = '"' + (s(f.name) || 'The file') + '"'; if (!b || !b.length) return { no: { ok: false, error: nm + ' could not be read, so nothing was sent. It is tried again by itself.' } };
  return b.length > 9 * 1024 * 1024 ? { no: { ok: false, permanent: true, error: nm + ' is over 9 MB, too big for an e-mail, so nothing was sent. Make it smaller and send it again.' } } : { bytes: b };
}
async function signedLink(ref){
  const path = refPath(ref); if (!path || !svcKey()) return '';
  try { const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files/' + path, { method: 'POST', headers: SH(), body: JSON.stringify({ expiresIn: 7 * 86400 }) }); if (!r.ok) return ''; const j = await r.json(); const u = s(j.signedURL || j.signedUrl); return !u ? '' : /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; } catch (e) { return ''; }
}

/* ── what one event says, as plain text (the same words go to every program) ── */
function describe(item){
  const c = item.claim || {}, ev = item.event || {};
  const ref = [c.claimNumber ? 'Claim #' + c.claimNumber : '', c.dashJobId ? 'DASH job ' + c.dashJobId : '', c.xaAssignmentId ? 'XA ' + c.xaAssignmentId : ''].filter(Boolean).join(' · ');
  const what = s(ev.what) || { note: 'Note', phase: 'Status', doc: 'Document', estimate: 'Estimate', photos: 'Photos' }[ev.kind] || 'Update';
  let text = s(ev.text);
  if (ev.kind === 'estimate' && ev.estimate && ev.estimate.totals) { const T = ev.estimate.totals; text = s(ev.estimate.label) + ' (v' + ev.estimate.version + '): RCV ' + money(T.rcv) + ', depreciation ' + money(T.dep) + ', ACV ' + money(T.acv) + ', O&P ' + money(T.op) + ', tax ' + money(T.tax); }
  /* "Claim #… — insured — what": the claim # keeps replies threaded and lets the claim inbox match them */
  const subject = (c.claimNumber ? 'Claim #' + c.claimNumber : 'GrayCo claim') + ' — ' + (s(c.insured) || s(c.projectName) || s(c.address)) + ' — ' + what;
  return { subject: subject.slice(0, 200), ref: ref, what: what, text: text, by: s(ev.by), at: s(ev.at) };
}

/* ── the adapters ── */
async function sendEmail(item){
  const key = env('RESEND_API_KEY'); if (!key) return { ok: false, needsAccess: true, error: 'RESEND_API_KEY is not set on Netlify.' };
  const c = item.claim || {};
  const to = s(c.emailTo).split(/[,;\s]+/).map(s).filter(function(x){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  if (!to.length) return { ok: false, permanent: true, error: 'No e-mail address for this claim — add one in the claim’s Sync tab (DASH job e-mail, desk adjuster, TPA inbox).' };
  const d = describe(item), ev = item.event || {};
  if (ev.kind === 'reply') return sendReply(item, to, key);   /* patch CLAIMBOX */
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#171A2B">' +
    '<p style="margin:0 0 6px;color:#5B5F75">' + escH(d.ref || 'GrayCo Construction Services') + '</p>' +
    '<p style="margin:0 0 6px"><b>' + escH(d.what) + '</b>' + (d.by ? ' by ' + escH(d.by) : '') + (d.at ? ' · ' + escH(d.at.replace('T', ' ').slice(0, 16)) + ' UTC' : '') + '</p>' +
    '<div style="white-space:pre-wrap;border-left:3px solid #F2A51A;padding:6px 10px;margin:8px 0">' + escH(d.text) + '</div>' +
    '<p style="margin:12px 0 0;color:#5B5F75;font-size:12px">' + escH([c.insured, c.address, c.dateOfLoss ? 'Loss ' + c.dateOfLoss : ''].filter(Boolean).join(' · ')) + '<br>GrayCo Construction Services · 901-585-0944</p></div>';
  const payload = { from: env('CLAIMS_FROM') || 'GrayCo Construction Services Claims <claims@grayco-cs.com>', reply_to: env('CLAIMS_REPLY_TO') || 'claims@grayco-cs.com', to: to, subject: d.subject, html: html, text: d.ref + '\n' + d.what + (d.by ? ' by ' + d.by : '') + '\n\n' + d.text, headers: { 'X-GrayCo-Item': s(item.id), 'X-GrayCo-CRM': 'claims' } };
  const att = ev.doc || ev.estimate;
  if (att && att.ref) { const f = await mustHave(att); if (f.no) return f.no; payload.attachments = [{ filename: s(att.name) || 'document', content: f.bytes.toString('base64') }]; }
  const r = await fetch(RESEND_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': s(item.id).slice(0, 256) }, body: JSON.stringify(payload) });
  if (require('./_lib/personwall.js').capped(r)) return { ok: false, wait: 60 * 60e3, error: 'Not sent yet: daily limit reached. It is tried again by itself.' };   /* patch PERSONWALL */
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) return { ok: false, permanent: r.status === 422 || r.status === 400, error: 'E-mail: ' + (s(j.message) || ('HTTP ' + r.status)) };
  return { ok: true, remoteId: s(j.id), skipped: s(j.skipped) };
}
/* patch CLAIMBOX: an answer written on the claim: only the person's words and signature, "Re:" with the claim number, in the adjuster's own thread, the picked files */
async function sendReply(item, to, key){
  const c = item.claim || {}, ev = item.event || {}, R = ev.reply || {}, no = s(c.claimNumber), alnum = v => s(v).toLowerCase().replace(/[^a-z0-9]/g, '');
  let subject = s(R.subject).replace(/[\r\n]+/g, ' ').replace(/^((re|fw|fwd)\s*:\s*)+/i, '') || 'Your message'; if (no && alnum(subject).indexOf(alnum(no)) < 0) subject = 'Claim #' + no + ' — ' + subject; subject = ('Re: ' + subject).slice(0, 200);
  const h = { 'X-GrayCo-Item': s(item.id), 'X-GrayCo-CRM': 'claims' }, mid = s(R.mid).replace(/[\r\n<>\s]+/g, ''); if (/^[^@]+@[^@]+$/.test(mid)) { h['In-Reply-To'] = '<' + mid + '>'; h.References = '<' + mid + '>'; }
  const attachments = []; let size = 0;
  for (const f of (Array.isArray(R.files) ? R.files : [])) { const b = await fileBytes(f && f.ref); if (!b) return { ok: false, error: '"' + s(f && f.name) + '" could not be attached. Take it out or try again.' }; size += b.length; if (size > 20 * 1024 * 1024) return { ok: false, permanent: true, error: 'The files are over 20 MB together. Send them in two e-mails.' }; attachments.push({ filename: s(f.name) || 'document', content: b.toString('base64') }); }
  const payload = { from: env('CLAIMS_FROM') || 'GrayCo Construction Services Claims <claims@grayco-cs.com>', reply_to: env('CLAIMS_REPLY_TO') || 'claims@grayco-cs.com', to: to, subject: subject, text: s(ev.text), html: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f1d1a;white-space:pre-wrap">' + escH(ev.text) + '</div>', headers: h }; if (attachments.length) payload.attachments = attachments;
  const r = await fetch(RESEND_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': s(item.id).slice(0, 256) }, body: JSON.stringify(payload) }); let j = {}; try { j = await r.json(); } catch (e) {}
  return r.ok ? { ok: true, remoteId: s(j.id) } : { ok: false, permanent: r.status === 422 || r.status === 400, error: 'E-mail: ' + (s(j.message) || ('HTTP ' + r.status)) };
}
async function sendWebhook(item){
  const url = env('GC_WEBHOOK_URL'); if (!url) return { ok: false, needsAccess: true, error: 'GC_WEBHOOK_URL is not set on Netlify.' };
  if (!/^https:\/\//i.test(url)) return { ok: false, permanent: true, error: 'GC_WEBHOOK_URL must start with https://' };
  const ev = Object.assign({}, item.event || {});
  for (const f of [ev.doc, ev.estimate]) if (f && f.ref && !(await fileBytes(f.ref))) return { ok: false, error: '"' + (s(f.name) || 'The file') + '" could not be read, so nothing was sent. It is tried again.' };
  if (ev.doc && ev.doc.ref) ev.doc = Object.assign({}, ev.doc, { url: await signedLink(ev.doc.ref) });
  if (ev.estimate && ev.estimate.ref) ev.estimate = Object.assign({}, ev.estimate, { url: await signedLink(ev.estimate.ref) });
  for (const f of [ev.doc, ev.estimate]) if (f && f.ref && !f.url) return { ok: false, error: '"' + (s(f.name) || 'The file') + '" could not be read, so nothing was sent. It is tried again by itself.' };   /* patch HELDMAIL */
  const body = JSON.stringify({ id: s(item.id), source: 'grayco-crm', type: 'claim.' + s(ev.kind || 'update'), sentAt: new Date().toISOString(), claim: item.claim || {}, event: ev, summary: describe(item) });
  const h = { 'Content-Type': 'application/json', 'Idempotency-Key': s(item.id), 'User-Agent': 'GrayCo-CRM/1' };
  const sec = env('GC_WEBHOOK_SECRET'); if (sec) h['X-GrayCo-Signature'] = 'sha256=' + crypto.createHmac('sha256', sec).update(body).digest('hex');
  const r = await fetch(url, { method: 'POST', headers: h, body: body });
  if (!r.ok) return { ok: false, permanent: r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429, error: 'Webhook: HTTP ' + r.status };
  let id = ''; try { const j = await r.json(); id = s(j && (j.id || j.request_id)); } catch (e) {}
  return { ok: true, remoteId: id };
}
/* DASH: needs Cotality API access. Shape kept to "add a note to a job"; the real path comes from
   Cotality's Digital Hub Alliance documentation (DASH_NOTES_PATH, {job} is replaced). */
async function sendDash(item){
  const base = env('DASH_API_BASE'), key = env('DASH_API_KEY');
  const c = item.claim || {};
  if (!base || !key) {
    /* no API yet: if the DASH job has an e-mail address (check with Cotality that your DASH files
       e-mail into the job), the note goes there by e-mail; otherwise it waits for API access */
    if (s(c.dashEmail) && env('RESEND_API_KEY')) { const r0 = await sendEmail(Object.assign({}, item, { claim: Object.assign({}, c, { emailTo: c.dashEmail }) })); if (r0.ok) r0.via = 'email'; return r0; }
    return { ok: false, needsAccess: true, error: 'Needs DASH API access (Cotality) — DASH_API_BASE + DASH_API_KEY on Netlify (or a DASH job e-mail address on the claim).' };
  } if (!s(c.dashJobId)) return { ok: false, permanent: true, error: 'No DASH job # on this claim (Sync tab).' };
  const path = (env('DASH_NOTES_PATH') || '/jobs/{job}/notes').replace('{job}', encodeURIComponent(c.dashJobId));
  const d = describe(item);
  const r = await fetch(base.replace(/\/$/, '') + path, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': s(item.id) },
    body: JSON.stringify({ externalId: s(item.id), category: d.what, text: d.text, author: d.by, createdAt: d.at, claimNumber: s(c.claimNumber) }) });
  if (r.status === 401 || r.status === 403) return { ok: false, needsAccess: true, error: 'DASH refused the key (HTTP ' + r.status + ').' };
  if (!r.ok) return { ok: false, permanent: r.status >= 400 && r.status < 500 && r.status !== 429, error: 'DASH: HTTP ' + r.status };
  let id = ''; try { const j = await r.json(); id = s(j && (j.id || j.noteId)); } catch (e) {}
  return { ok: true, remoteId: id };
}
/* XactAnalysis: needs a Verisk partner integration (assignment notes). Same pattern. */
async function sendXa(item){
  const base = env('XA_API_BASE'), key = env('XA_API_KEY'), co = env('XA_COMPANY_ID');
  if (!base || !key || !co) return { ok: false, needsAccess: true, error: 'Needs an XactAnalysis partner integration (Verisk) — XA_API_BASE + XA_API_KEY + XA_COMPANY_ID on Netlify.' };
  const c = item.claim || {}; if (!s(c.xaAssignmentId)) return { ok: false, permanent: true, error: 'No XactAnalysis assignment # on this claim (Sync tab).' };
  const path = (env('XA_NOTES_PATH') || '/assignments/{assignment}/notes').replace('{assignment}', encodeURIComponent(c.xaAssignmentId));
  const d = describe(item);
  const r = await fetch(base.replace(/\/$/, '') + path, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'X-Company-Id': co, 'Content-Type': 'application/json', 'Idempotency-Key': s(item.id) },
    body: JSON.stringify({ externalId: s(item.id), subject: d.subject, text: d.text, author: d.by, public: true }) });
  if (r.status === 401 || r.status === 403) return { ok: false, needsAccess: true, error: 'XactAnalysis refused the key (HTTP ' + r.status + ').' };
  if (!r.ok) return { ok: false, permanent: r.status >= 400 && r.status < 500 && r.status !== 429, error: 'XactAnalysis: HTTP ' + r.status };
  let id = ''; try { const j = await r.json(); id = s(j && (j.id || j.noteId)); } catch (e) {}
  return { ok: true, remoteId: id };
}
const ADAPTERS = { email: sendEmail, webhook: sendWebhook, dash: sendDash, xa: sendXa };

/* patch CLAIMSEND: the address an item really goes to ('' = no e-mail) */
function mailTo(item){ const c = item.claim || {}; return item.program === 'email' ? s(c.emailTo) : item.program === 'dash' && !(env('DASH_API_BASE') && env('DASH_API_KEY')) ? s(c.dashEmail) : ''; }
async function send(item, who){
  if (!item || !s(item.id) || !ADAPTERS[item.program]) return { ok: false, permanent: true, error: 'Bad outbox item.' };
  const sent = await sentMap();
  if (sent && sent[item.id] && !sent[item.id].taking && !never(sent[item.id])) return { ok: true, duplicate: true, remoteId: s(sent[item.id].remoteId) };
  const G = require('./_lib/claimsend.js'), may = await G.check(who, item, mailTo(item)); if (!may.ok) return may; item = Object.assign({}, item, { claim: Object.assign({}, item.claim, may.facts) });   /* number and names come from the claim itself */   /* patch CLAIMSEND: who, to whom, how many: decided here, not on the page */
  let T = await take(item.id);
  for (let i = 0; T.busy && i < 4; i++) { await new Promise(r => setTimeout(r, 1200)); T = await take(item.id); }   /* the other request is almost done: say what it says */
  if (T.done) return { ok: true, duplicate: true, remoteId: s(T.done.remoteId) };
  if (T.busy) return { ok: false, wait: 60e3, error: 'It is being sent right now.' };
  if (T.unsure) return { ok: false, permanent: true, error: 'It may have gone out already. Look at the claim\'s messages before you send it again.' };
  if (!T.mine) return { ok: false, error: 'The CRM database did not answer. Nothing was sent; it is tried again.' };
  let res, lost = false;
  try { res = await require('./_lib/custquiet.js').run('', () => ADAPTERS[item.program](item), { claimSend: { to: may.firmTo, left: may.firmTo.length ? 1 : 0 } }); }   /* pause.js claimSendPass: to an adjuster, pressed by a person → also in data-entry mode */
  catch (e) { lost = true; res = { ok: false, error: s(item.program) + ': ' + s(e && e.message || e) }; }
  if (res.ok && /^(paused|golive|jan)-/.test(s(res.remoteId))) { await giveBack(item.id, T.mine); if (may.unsure) return { ok: false, wait: 60e3, error: 'The customer list did not answer. Nothing was sent; it is tried again.' }; return { ok: false, permanent: true, error: /^paused-/.test(s(res.remoteId)) ? 'Data-entry mode is on, so it was not sent. No e-mail goes out to customers until it is off.' : 'It was not sent: e-mails to customers are held right now.' }; }   /* skipped is never "sent", and the same answer can go later */
  const kept = res.ok && /^guard-/.test(s(res.remoteId)), held = res.ok && /^held-/.test(s(res.remoteId)), late = kept && !/exact message/.test(s(res.skipped));
  if (!res.ok || late) await giveBack(item.id, T.mine, lost);
  if (late) return { ok: false, wait: 60 * 60e3, error: 'Not sent yet: too many e-mails went to this address today. It is tried again by itself.' };   /* the mail guard kept it: never say "sent" */
  if (res.ok && !kept) await G.log(may, item, describe(item).what, mailTo(item), item.program, held);
  if (res.ok) await markSent(item.id, { at: new Date().toISOString(), program: item.program, remoteId: s(res.remoteId) });
  return res;
}

exports.handler = async function(event){
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  const who = await gcStaffAuth(event);
  if (!who.ok) return { statusCode: who.statusCode, headers, body: JSON.stringify({ error: who.error }) };
  let body; try { body = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) }; }
  if (body.action === 'status') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, programs: status() }) };
  if (body.action === 'send') { const r = await send(body.item, who); return { statusCode: r.status || 200, headers, body: JSON.stringify(r) }; }
  if (body.action === 'approve') { const r = await require('./_lib/claimsend.js').approve(who, body); return { statusCode: r.status || 200, headers, body: JSON.stringify(r) }; }   /* patch CLAIMBOX: an admin's OK of exactly these files */
  return { statusCode: 400, headers, body: JSON.stringify({ error: 'Unknown action' }) };
};
exports._core = { status: status, send: send, describe: describe, adapters: ADAPTERS };
/* patch LOGOALL (owner 10/23: "should have our logo on it"): every customer / sub / GC e-mail this file sends
   straight to Resend gets the GrayCo shell (centered logo, office line, licenses). Internal @grayco-cs.com mail is untouched. */
try { require('./_lib/brand.js').installResend(); } catch (e) {}
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
