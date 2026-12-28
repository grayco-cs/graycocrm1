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

// netlify/functions/send-email.js
// GrayCo — sends email through Resend. Used by invoices (office@), the thank-you
// email (office@), and marketing (news@). Every send is triggered by an admin
// clicking "send" in the CRM after review — nothing auto-sends from here.
//
// Required env var: RESEND_API_KEY
//
// POST body:
//   {
//     to:        "client@example.com"  (required),
//     subject:   "..."                 (required),
//     html:      "<...>"               (required),
//     from:      "office" | "news"     (optional, default "office"),
//     replyTo:   "..."                 (optional),
//     cc:        [...]                 (optional)
//   }
//
// Patch AP2 — GrayCo News: anything sent from news@ is news. It goes to ONE customer per e-mail, an
// unsubscribed address is skipped (answer { ok:true, skipped:'unsubscribed' }), and it gets the footer
// ("You're receiving GrayCo news because you're a GrayCo customer. Unsubscribe from our newsletters",
// the street address and phone) and the List-Unsubscribe / List-Unsubscribe-Post (one-click) headers.
// See _lib/news.js. Invoices, portal links, signed papers and receipts (office@ / billing@) are not news.
//
// Patch AP2 — "send from your own e-mail with one click":
//   { mode:'personal', to, cc?, subject, html, attachments?, pid?, customer?, kind? }
//   From = "<your name> <your @grayco-cs.com address>" — ALWAYS the signed-in person's own address (the sign-in
//   token decides, never the request), Reply-To = the same, and a BCC to you so it is in your own mailbox.
//   Person-to-person mail needs no approval. Each one is logged (gc_kv "gc_email_log") for the job / customer.
//   attachments: [{ filename, content: <base64> } | { filename, ref: "sb:crm-files/<sha256>.<ext>" }] —
//   pdf / png / jpg only, at most 5, 10 MB in all; a ref is read from OUR crm-files bucket only.
// And on every path: a personal @grayco-cs.com sender must be the signed-in person (only the shared
// mailboxes office@ / billing@ / news@ / portal@ may be used by any staff member). Nobody can send as someone else.

const RESEND_URL = 'https://api.resend.com/emails';

/* patch AUT2 (audit #4): every e-mail sent here gets the ONE GrayCo shell (logo, the sender's signature — name,
   title, cell, e-mail, photo — the office line and the licenses), unless it already has it (data-gc-shell) or the
   caller asks for none ({shell:false}). The signature is the signed-in sender's own (body.sender may name the PM
   for a shared mailbox: office@ / billing@). */
async function shellOut(html, who, body){
  if (body && body.shell === false) return html;
  try {
    const B = require('./_lib/brand.js');
    const sd = body && body.sender && typeof body.sender === 'object' ? body.sender : null;
    return await B.shellFor(html, { email: (sd && sd.email) || who.email, name: (sd && sd.name) || who.name, portalUrl: body && /^https:\/\//.test(String(body.portalUrl || '')) ? body.portalUrl : '', legal: body && body.legal === false ? false : undefined });   /* patch LEGAL3 */
  } catch (e) { return html; }
}

// Named shortcuts. But ANY @grayco-cs.com address is allowed as a sender, because
// the whole grayco-cs.com domain is verified in Resend — one setup covers everyone.
const FROM = {
  office:  'GrayCo Construction Services <office@grayco-cs.com>',
  news:    'GrayCo Construction Services <news@grayco-cs.com>',
  billing: require('./_lib/brand.js').billingFrom()   /* patch BILL: Netlify BILLING_EMAIL overrides */
};
const ALLOWED_DOMAIN = 'grayco-cs.com';
// Resolve the sender: a named shortcut, a full "Name <addr>" string, or a bare
// @grayco-cs.com address (with optional display name).
function resolveFrom(input, displayName){
  if(!input) return FROM.office;
  if(FROM[input]) return FROM[input];              // named shortcut
  var raw = String(input).trim();
  // extract the address if it's in "Name <addr>" form
  var m = raw.match(/<([^>]+)>/);
  var addr = (m ? m[1] : raw).trim().toLowerCase();
  // ONLY allow sending from your own verified domain — never someone else's.
  if(addr.indexOf('@'+ALLOWED_DOMAIN) < 0) return null;   // rejected
  var name = displayName || 'GrayCo Construction Services';
  return name + ' <' + addr + '>';
}

/* ── patch AP2: who may send as whom ── */
const SHARED_BOXES = ['office@grayco-cs.com', 'billing@grayco-cs.com', 'news@grayco-cs.com', 'portal@grayco-cs.com'];
function addrOf(from){ const m = String(from || '').match(/<([^>]+)>/); return String(m ? m[1] : from || '').trim().toLowerCase(); }
function cleanName(n){ return String(n || '').replace(/[<>"\r\n\\,;:@]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;
function emails(v){ return (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\s]+/)).map(function(x){ return String(x || '').trim().toLowerCase(); }).filter(Boolean); }

/* ── attachments: our files only, small, pdf / png / jpg (same rules as patch SC) ── */
const ATT_MAX_BYTES = 10 * 1024 * 1024, ATT_MAX_FILES = 5;
const ATT_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
function attKind(buf){
  if (buf.length >= 5 && buf.slice(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf.length >= 8 && buf[0] === 0x89 && buf.slice(1, 4).toString('latin1') === 'PNG') return 'png';
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpg';
  return '';
}
async function readAttachments(list){
  if (list == null) return { ok: true, files: [] };
  if (!Array.isArray(list)) return { ok: false, error: 'attachments must be a list' };
  if (list.length > ATT_MAX_FILES) return { ok: false, error: 'At most ' + ATT_MAX_FILES + ' attachments.' };
  const out = []; let total = 0;
  for (const a of list) {
    if (!a || typeof a !== 'object') return { ok: false, error: 'Bad attachment.' };
    const name = String(a.filename || '').replace(/[\\/\r\n\0]/g, '').trim().slice(0, 150);
    const ext = (name.match(/\.([A-Za-z0-9]+)$/) || [])[1];
    if (!name || !ext || !ATT_TYPES[ext.toLowerCase()]) return { ok: false, error: 'Only PDF, PNG or JPG attachments (' + (name || 'no name') + ').' };
    let buf;
    if (a.ref != null) {
      const m = /^sb:crm-files\/([0-9a-f]{64}\.(pdf|png|jpe?g))$/i.exec(String(a.ref));
      if (!m) return { ok: false, error: 'An attachment reference must be one of our job files.' };
      const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      if (!svc) return { ok: false, error: 'SUPABASE_SERVICE_KEY is not set on Netlify (needed to attach a job file).' };
      const base = (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, '');
      const r = await fetch(base + '/storage/v1/object/crm-files/' + m[1], { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
      if (!r.ok) return { ok: false, error: 'The job file could not be read (HTTP ' + r.status + ').' };
      buf = Buffer.from(await r.arrayBuffer());
    } else if (typeof a.content === 'string') {
      const b64 = a.content.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return { ok: false, error: 'Attachment content must be base64.' };
      if (b64.length > Math.ceil(ATT_MAX_BYTES / 3) * 4 + 4) return { ok: false, error: 'Attachments are limited to 10 MB in all.' };
      buf = Buffer.from(b64, 'base64');
    } else return { ok: false, error: 'An attachment needs content (base64) or a job-file ref.' };
    total += buf.length;
    if (total > ATT_MAX_BYTES) return { ok: false, error: 'Attachments are limited to 10 MB in all.' };
    const kind = attKind(buf), want = ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase();
    if (!kind || kind !== want) return { ok: false, error: name + ' is not a real ' + want.toUpperCase() + ' file.' };
    out.push({ filename: name, content: buf.toString('base64'), content_type: ATT_TYPES[want] });
  }
  return { ok: true, files: out };
}

/* ── the sent-mail log (gc_kv "gc_email_log", JSON text, newest 3000) — read again just before writing ── */
async function logSent(entry){
  const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!svc) return false;
  const base = (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, '');
  const H = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(svc) ? { apikey: svc, Authorization: 'Bearer ' + svc } : { apikey: svc };
  const read = async function(){
    const r = await fetch(base + '/rest/v1/gc_kv?select=value,updated_at&key=eq.gc_email_log', { headers: H });
    if (!r.ok) return null;
    const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : [];
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
    return { list: Array.isArray(v) ? v : [], at: rows && rows[0] ? String(rows[0].updated_at || '') : '' };
  };
  for (let i = 0; i < 4; i++) {
    const cur = await read(); if (!cur) return false;
    const again = await read(); if (!again || again.at !== cur.at) continue;
    const list = cur.list.filter(function(x){ return x && x.id !== entry.id; }).concat([entry]).slice(-3000);
    const w = await fetch(base + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, H),
      body: JSON.stringify({ key: 'gc_email_log', value: JSON.stringify(list), updated_at: new Date().toISOString() }) });
    if (!w.ok) return false;
    const after = await read();
    if (after && after.list.some(function(x){ return x && x.id === entry.id; })) return true;
  }
  return false;
}

/* one click, from your own address (patch AP2) */
async function sendPersonal(body, who, key, headers){
  const me = String(who.email || '').toLowerCase();
  if (!/@grayco-cs\.com$/.test(me)) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Your sign-in (' + me + ') is not a @grayco-cs.com address, so it cannot send as you.' }) };
  if (body.from != null && body.from !== '' && addrOf(body.from) !== me) return { statusCode: 403, headers, body: JSON.stringify({ error: 'You can only send from your own address (' + me + ').' }) };
  const to = emails(body.to), cc = emails(body.cc);
  if (!to.length || to.length > 10 || to.some(function(e){ return !EMAIL_RE.test(e); })) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Check the "To" address.' }) };
  if (cc.length > 10 || cc.some(function(e){ return !EMAIL_RE.test(e); })) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Check the CC addresses.' }) };
  const subject = String(body.subject || '').trim().slice(0, 250), html = String(body.html || '');
  if (!subject || !html.trim()) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Add a subject and a message.' }) };
  const att = await readAttachments(body.attachments);
  if (!att.ok) return { statusCode: 400, headers, body: JSON.stringify({ error: att.error }) };
  const name = cleanName(who.name) || cleanName(body.fromName) || me.split('@')[0];
  const payload = { from: name + ' <' + me + '>', reply_to: me, to: to, subject: subject, html: await shellOut(html, who, body), bcc: [me], headers: { 'X-GrayCo-CRM': 'personal' } };   /* patch X9: the job's e-mail history shows it from the CRM's log, not twice */
  if (cc.length) payload.cc = cc;
  if (att.files.length) payload.attachments = att.files;
  /* patch MSGONE: one tap = one e-mail. The page's own id (cid) goes to the e-mail service, which sends one key once */
  const cid = /^[A-Za-z0-9]{10,40}$/.test(String(body.cid || '')) ? String(body.cid) : '';
  let data = {}, resp;
  try {
    resp = await fetch(RESEND_URL, { method: 'POST', headers: Object.assign({ 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, cid ? { 'Idempotency-Key': 'crm-' + cid } : {}), body: JSON.stringify(payload) });
    data = await resp.json().catch(function(){ return {}; });
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ error: 'The e-mail service did not answer.' }) }; }
  if (cid && resp.status === 409) return /concurrent/i.test(String(data && data.name || '')) ? { statusCode: 409, headers, body: JSON.stringify({ busy: true, error: 'Still sending.' }) } : { statusCode: 200, headers, body: JSON.stringify({ ok: true, dup: true }) };
  if (!resp.ok) return { statusCode: resp.status, headers, body: JSON.stringify({ error: (data && data.message) || 'Send failed' }) };
  const entry = { id: 'em_' + (cid || Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), at: new Date().toISOString(), kind: 'personal',
    by: name, from: me, to: to, cc: cc, subject: subject, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
    pid: String(body.pid || '').slice(0, 80), customer: String(body.customer || '').slice(0, 120), about: String(body.about || '').slice(0, 40),
    attachments: att.files.map(function(f){ return f.filename; }), resendId: data && data.id || '' };
  if (data && data.paused) entry.held = true;   /* patch MSGONE: data-entry mode held it: the thread says "Not sent" */
  let logged = false; try { logged = await logSent(entry); } catch (e) {}
  if (logged && entry.pid && !entry.held) await require('./_lib/portaltext.js').recheck(entry.pid);   /* patch PORTALREPLY */
  await noteEstAttachments(body, { to: to.join(', '), by: name, byEmail: me, via: 'compose', emailId: entry.id, pid: body.pid });   /* patch ESTPDF */
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, id: data && data.id, from: payload.from, logged: logged, entry: entry, paused: !!(data && data.paused) }) };   /* patch SCOPESEND: say when ⏸ data-entry mode held it */
}

/* patch BIDSEND — "📤 Send bid" (owner 10/22: "I never want to say submitted to multiple contractors … always
   personalize"; "outgoing bids are sent through Glenn but FROM bids@"):
   { mode:'bid', to: <ONE GC contact>, subject, html, attachments?, gc, avoid: [the other GCs' names], pid?, about? }
   owner: "our outbound bids have the project / name of the job as the subject, not GrayCo bids" — the subject is the
   CRM's (the project as the GC knows it + the GC's bid #), the From name is the sender's own:
   From "<the signed-in estimator's name> <bids@grayco-cs.com>", Reply-To bids@ (a Google Group: the estimator,
   the admins, the office and the CRM — replies are filed on the lead, _lib/bid-replies.js), a BCC to the sender, the
   sender's own signature (name, direct phone, e-mail). Never a CC: each GC gets its own e-mail. Refused when the
   e-mail names another GC on the list, or says "multiple contractors" / "other bidders". Logged (gc_email_log). */
function bidFromAddr(){ return String(process.env.BID_SEND_FROM || 'bids@grayco-cs.com').trim().toLowerCase(); }
const BID_MULTI = /\bmultiple\s+(?:general\s+)?(?:contractors|gcs|bidders)\b|\bother\s+(?:bidders|general\s+contractors|contractors|gcs)\b|\ball\s+(?:bidders|gcs)\b|\bseveral\s+(?:contractors|gcs|bidders)\b/i;
/* patch GCNOTEXT (owner 12/10: "we dont text gcs our portal we can email the company email on file with our bid and thats it"):
   the ONE way a GC / commercial customer gets their portal link — one line in our bid e-mail, and only when the bid goes to the
   COMPANY e-mail on file (the job's customer record's own e-mail; never a contact / personal address found elsewhere). The job
   is body.pid itself, or the job made from that lead. No job, no customer record, another address → no link (the bid still goes).
   A link the browser sent (body.portalUrl) is never used on a bid. → { html: the line, pid } or null */
async function bidPortalLine(body, to){
  try {
    const ref = String(body && body.pid || '').trim(); if (!ref || !Array.isArray(to) || to.length !== 1) return null;
    const C = portalCore(), data = await C.crmData(true) || {};
    const list = function(k){ return Array.isArray(data[k]) ? data[k].filter(function(x){ return x && typeof x === 'object'; }) : []; };
    const low = function(v){ return String(v == null ? '' : v).trim().toLowerCase(); };
    let p = C.findProject(data, ref);
    if (!p) {
      const lead = list('leads').find(function(l){ return String(l.id) === ref; }) || null;
      const cand = list('projects').find(function(x){ return String(x.leadId || '') === ref || String(x.fromLeadId || '') === ref || (lead && (String(x.id) === String(lead.projectId || '') || String(x.id) === String(lead.convertedTo || ''))); });
      p = cand ? C.findProject(data, cand.id) : null;
    }
    if (!p || p.deleted || p.importedHistory === true || p.historyOnly === true || p.noSend === true) return null;
    const custs = list('customers').filter(function(c){ return !c.deleted; });
    const same = custs.filter(function(c){ const n = low(c.company || c.name); return !!n && n === low(p.client) && (!low(body.gc) || n === low(body.gc)); });   /* by name only when it is one customer: two can have the same name */
    const cust = (String(p.customerId || '') ? custs.find(function(c){ return String(c.id) === String(p.customerId); }) : same.length === 1 ? same[0] : null) || null;
    const onFile = cust ? low(cust.email) : '';
    if (!onFile || !EMAIL_RE.test(onFile) || onFile !== low(to[0])) return null;
    const token = await C.createFor(String(p.id), 'bid e-mail (company e-mail on file)');
    if (!/^[A-Za-z0-9_-]{8,}$/.test(String(token || ''))) return null;
    const link = 'https://portal.grayco-cs.com/#t=' + token;   /* the portal's own address, never a crm. one (as _lib/welcome.js) */
    return { pid: String(p.id), html: '<p>Your GrayCo project portal: <a href="' + link + '">' + link + '</a></p>' };
  } catch (e) { return null; }
}
async function sendBid(body, who, key, headers){
  const me = String(who.email || '').toLowerCase(), bidsAt = bidFromAddr();
  if (!/@grayco-cs\.com$/.test(me)) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Your sign-in (' + me + ') is not a @grayco-cs.com address.' }) };
  const to = emails(body.to);
  if (to.length !== 1 || !EMAIL_RE.test(to[0])) return { statusCode: 400, headers, body: JSON.stringify({ error: 'A bid goes to ONE GC contact per e-mail — check the "To" address.' }) };
  if (emails(body.cc).length || emails(body.bcc).length) return { statusCode: 400, headers, body: JSON.stringify({ error: 'A bid is never copied to anyone else — each GC gets its own e-mail.' }) };
  const subject = String(body.subject || '').trim().slice(0, 250), html = String(body.html || '');
  if (!subject || !html.trim()) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Add a subject and a message.' }) };
  const plain = (subject + ' ' + html.replace(/<[^>]+>/g, ' ')).replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  if (BID_MULTI.test(plain)) return { statusCode: 400, headers, body: JSON.stringify({ error: 'This e-mail mentions other contractors / bidders — each GC gets a bid written only for them.' }) };
  const gc = String(body.gc || '').trim().toLowerCase();
  const other = (Array.isArray(body.avoid) ? body.avoid : []).map(function(x){ return String(x || '').trim(); }).filter(function(x){ return x.length >= 3 && gc.indexOf(x.toLowerCase()) < 0; })
    .find(function(x){ return plain.toLowerCase().indexOf(x.toLowerCase()) >= 0; });
  if (other) return { statusCode: 400, headers, body: JSON.stringify({ error: 'This e-mail names another GC (' + other + ') — each GC gets only its own bid.' }) };
  const att = await readAttachments(body.attachments);
  if (!att.ok) return { statusCode: 400, headers, body: JSON.stringify({ error: att.error }) };
  const name = (cleanName(who.name) || cleanName(body.fromName) || me.split('@')[0]).replace(/\|/g, ' ').trim();
  /* our own Message-ID (lead + GC in it): the GC's reply names it in In-Reply-To, so bid-inbox.js files it on that GC's row */
  const tok = function(v){ return String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'x'; };
  const messageId = '<bid.' + tok(body.pid) + '.' + tok(body.gcId).slice(0, 20) + '.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '@grayco-cs.com>';
  const pl = await bidPortalLine(body, to);   /* patch GCNOTEXT: the portal link, only to the company e-mail on file */
  const payload = { from: name.replace(/[,;]/g, ' ').trim() + ' <' + bidsAt + '>', reply_to: bidsAt, to: to, subject: subject, html: await shellOut(html + (pl ? pl.html : ''), who, Object.assign({}, body, { portalUrl: '' })), headers: { 'X-GrayCo-CRM': 'bid-send', 'Message-ID': messageId } };
  if (me !== bidsAt) payload.bcc = [me];
  if (att.files.length) payload.attachments = att.files;
  let data = {}, resp, ownId = true;
  try {
    resp = await fetch(RESEND_URL, { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    data = await resp.json().catch(function(){ return {}; });
    /* the service would not take our Message-ID: send without it (the reply is still matched by contact and project) */
    if (!resp.ok && (resp.status === 400 || resp.status === 422) && /header|message-?id/i.test(String(data && data.message))) {
      delete payload.headers['Message-ID']; ownId = false;
      resp = await fetch(RESEND_URL, { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      data = await resp.json().catch(function(){ return {}; });
    }
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ error: 'The e-mail service did not answer.' }) }; }
  if (!resp.ok) return { statusCode: resp.status, headers, body: JSON.stringify({ error: (data && data.message) || 'Send failed' }) };
  const entry = { id: 'em_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: new Date().toISOString(), kind: 'bid',
    by: name, from: bidsAt, sender: me, to: to, cc: [], subject: subject, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
    pid: String(body.pid || '').slice(0, 80), customer: String(body.gc || '').slice(0, 120), about: 'bid', messageId: ownId ? messageId : '', portalLink: pl ? true : undefined,
    attachments: att.files.map(function(f){ return f.filename; }), resendId: data && data.id || '' };
  let logged = false; try { logged = await logSent(entry); } catch (e) {}
  await noteEstAttachments(body, { to: to.join(', '), by: name, byEmail: me, via: 'bid', emailId: entry.id, pid: body.pid });   /* patch ESTPDF */
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, id: data && data.id, from: payload.from, replyTo: bidsAt, messageId: ownId ? messageId : '', logged: logged, entry: entry }) };
}

/* ── patch ESTPDF — "📤 Send estimate" (owner 11/01: "estimates need to come FROM the CRM … The PDF has to be in the CRM
   to be sent out"):
   { mode:'estimate', estId, pid?, leadId?, to, cc?, subject, html, pdf: { ref: 'sb:crm-files/<sha256>.pdf', sha256, name } }
   The PDF must already be in the CRM's file storage: it is read back from there, it must be a real PDF whose bytes are
   its fingerprint (= pdf.sha256 the CRM computed), and THOSE bytes are attached — the customer gets exactly the file the
   CRM keeps. Anything else → 409 "Couldn't save the PDF to the CRM — not sent. Try again." and nothing is sent.
   From (owner 11/01: "estimates from CRM come from that PM's email") — decided HERE from the job in the cloud, never by
   the page: the job's PM's own @grayco-cs.com address ("<PM> <pm@grayco-cs.com>", Reply-To the PM); no PM on the job →
   the signed-in sender's own address; a PM with no @grayco-cs.com address → "<PM> · GrayCo <office@grayco-cs.com>" with
   Reply-To the PM's own e-mail. BCC the PM and the sender. (The whole grayco-cs.com domain is verified in Resend, so
   any @grayco-cs.com From works with no extra setup.) A customer e-mail: 7 PM–7 AM Central it is held for 7:00 AM (patch
   CUSTQUIET) and its sentAt is the release time. Recorded in gc_kv "gc_est_sent" (the version) and gc_email_log
   (the job / lead history). ── */
function EP(){ return require('./_lib/estpdf.js'); }
function portalCore(){ return require('./portal.js')._core; }
async function doorOf(who){ let d = null; try { d = await portalCore().crmData(false); } catch (e) { d = null; }
  if (!d && !require('./_lib/staff-role.js').isOfficeOrAdmin(who)) return { fail: true };
  return require('./_lib/doorguard.js').mayOf(who, d || {}); }
async function noteEstAttachments(body, o){
  try {
    const refs = (Array.isArray(body.attachments) ? body.attachments : []).map(function(a){ return a && a.ref; }).filter(function(r){ return EP().isPdfRef(r); });
    if (refs.length) await EP().noteAttached(portalCore(), refs, o);
  } catch (e) {}
}
/* who an estimate e-mail is FROM: the job's PM (their own @grayco-cs.com address), else the sender; see above */
async function estimateFrom(pid, who, name){
  const me = String(who.email || '').toLowerCase();
  const mine = { from: name + ' <' + me + '>', replyTo: me, bcc: [me], sig: who, how: 'sender' };
  let pm = null;
  try { const C = portalCore(), data = await C.crmData(true), p = C.findProject(data, String(pid || '')); pm = p ? C.pmOf(data, p) : null; } catch (e) { pm = null; }
  if (!pm || !pm.name) return mine;
  const pmName = cleanName(pm.name) || 'GrayCo', pmEmail = String(pm.email || '').toLowerCase();
  if (/^[^@\s<>"]+@grayco-cs\.com$/.test(pmEmail) && !/^(office|billing|news|portal)@/.test(pmEmail)) {
    return { from: pmName + ' <' + pmEmail + '>', replyTo: pmEmail, bcc: [pmEmail].concat(pmEmail === me ? [] : [me]), sig: { email: pmEmail, name: pm.name }, how: pmEmail === me ? 'sender (the PM)' : 'the job\'s PM' };
  }
  const reply = EMAIL_RE.test(pmEmail) ? pmEmail : me;
  return { from: pmName + ' · GrayCo <office@grayco-cs.com>', replyTo: reply, bcc: [me], sig: { email: me, name: name }, how: 'company address for the PM (no @grayco-cs.com e-mail)' };
}
async function sendEstimate(body, who, key, headers){
  const me = String(who.email || '').toLowerCase();
  const J = function(code, o){ return { statusCode: code, headers, body: JSON.stringify(o) }; };
  if (!/@grayco-cs\.com$/.test(me)) return J(403, { error: 'Your sign-in (' + me + ') is not a @grayco-cs.com address, so it cannot send as you.' });
  const estId = String(body.estId || '').trim();
  if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(estId)) return J(400, { error: 'Pick the estimate first.' });
  const to = emails(body.to), cc = emails(body.cc);
  if (!to.length || to.length > 5 || to.some(function(e){ return !EMAIL_RE.test(e); })) return J(400, { error: 'Check the "To" address.' });
  if (cc.length > 5 || cc.some(function(e){ return !EMAIL_RE.test(e); })) return J(400, { error: 'Check the CC addresses.' });
  const subject = String(body.subject || '').trim().slice(0, 250), html = String(body.html || '');
  if (!subject || !html.trim()) return J(400, { error: 'Add a subject and a message.' });
  const pdf = body.pdf && typeof body.pdf === 'object' ? body.pdf : {};
  const ref = String(pdf.ref || ''), want = String(pdf.sha256 || '').toLowerCase();
  const got = EP().isPdfRef(ref) ? await EP().readPdf(ref) : { ok: false, why: 'no PDF reference' };
  if (!got.ok || (want && got.sha256 !== want)) return J(409, { ok: false, blocked: true, error: EP().BLOCK, why: got.ok ? 'the PDF is not the one the CRM made' : got.why });
  const fname = (String(pdf.name || 'Estimate.pdf').replace(/[\\/\r\n\0"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Estimate.pdf').replace(/(\.pdf)?$/i, '.pdf');
  const name = cleanName(who.name) || cleanName(body.fromName) || me.split('@')[0];
  let snd = await estimateFrom(body.pid, who, name);
  /*ESTSEND2: the sender picked who it is from — the job's PM, the estimator, an admin or themself. Only an active
    @grayco-cs.com staff member whose role is admin / owner / estimator / PM (or the sender) is accepted. */
  const pick = String(body.fromEmail || '').trim().toLowerCase();
  if (pick && pick !== me && !(snd.sig && String(snd.sig.email || '').toLowerCase() === pick && /PM/.test(snd.how))) {
    let u = null;
    try { const C = portalCore(), data = await C.crmData(true); u = (Array.isArray(data.users) ? data.users : []).find(function(x){ return x && String(x.email || '').toLowerCase() === pick; }) || null; } catch (e) { u = null; }
    const okRole = u && u.active !== false && /^[^@\s<>"]+@grayco-cs\.com$/.test(pick) && !/^(office|billing|news|portal)@/.test(pick) && /admin|owner|estimat|project manager|\bpm\b/i.test(require('./_lib/apmrole.js').gateText(require('./_lib/roles.js').gateText(u.role)) + ' ' + String(u.payType || ''));   /* + patch ROLEADMIN */
    if (!okRole) return J(403, { error: 'You cannot send as ' + pick + ' — pick the PM, the estimator, an admin or yourself.' });
    const nm = cleanName(u.name) || pick.split('@')[0];
    await require('./_lib/doorguard.js').note('mail', who, 'sent an estimate in the name of ' + pick);   /* patch DOORGUARD */
    snd = { from: nm + ' <' + pick + '>', replyTo: pick, bcc: [pick].concat(pick === me ? [] : [me]), sig: { email: pick, name: u.name }, how: 'picked by the sender' };
  } else if (pick && pick === me && snd.sig && String(snd.sig.email || '').toLowerCase() !== me) {
    snd = { from: name + ' <' + me + '>', replyTo: me, bcc: [me], sig: who, how: 'sender' };
  }
  /* patch ESTSEND (owner 12/18): the e-mail carries the PDF AND the link to it in the customer's portal (the job's one portal link —
     made if the job has none; the link only, nothing else is sent). body.portalLink === false leaves it out. */
  let portalLine = '';
  if (body.portalLink !== false && /^[A-Za-z0-9_.:-]{1,80}$/.test(String(body.pid || ''))) {
    let pl = ''; try { pl = await require('./_lib/custreach.js').linkFor(String(body.pid), 'estimate e-mail'); } catch (e) { pl = ''; }
    if (/^https:\/\//.test(pl)) portalLine = '<p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14202E">Review and sign it in your GrayCo portal: <a href="' + escH(pl + (/#t=/.test(pl) ? '&go=papers' : '')) + '">Open my GrayCo portal</a></p>';
  }
  const payload = { from: snd.from, reply_to: snd.replyTo, to: to, subject: subject, html: await shellOut(html + portalLine, snd.sig, body), bcc: snd.bcc.filter(function(b){ return to.indexOf(b) < 0; }),
    headers: { 'X-GrayCo-CRM': 'estimate' }, attachments: [{ filename: fname, content: got.buf.toString('base64'), content_type: 'application/pdf' }] };
  if (cc.length) payload.cc = cc;
  const sentId = EP().newId();
  let CQ = null; try { CQ = require('./_lib/custquiet.js'); } catch (e) { CQ = null; }
  let data = {}, resp;
  try {
    const go = function(){ return fetch(RESEND_URL, { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); };
    resp = CQ ? await CQ.run('customer', go, { estSentId: sentId, estId: estId, person: true, pid: String(body.pid || '') }) : await go();   /* a person's Send: goes 7 AM–7 PM at once; held at night → from 9 AM (patch CUST95) */
    data = await resp.json().catch(function(){ return {}; });
  } catch (e) { return J(502, { error: 'The e-mail service did not answer — not sent.' }); }
  if (!resp.ok) return J(resp.status, { error: (data && (data.message || data.error)) || 'Send failed — not sent.' });
  const held = (CQ && CQ.heldOf(resp)) || (data && data.held && data.held.id ? data.held : null);
  const paused = !!(data && data.paused);
  const back = held ? '' : EP().kept(data); if (back) return J(409, { ok: false, kept: true, error: back });   /* patch ESTSENTSHARE: no mail left → not recorded as sent, not on the portal, and he is told */
  const nowIso = new Date(Date.now()).toISOString();
  let rec = null;
  try {
    rec = await EP().record(portalCore(), { id: sentId, estId: estId, pid: String(body.pid || '').slice(0, 80), leadId: String(body.leadId || '').slice(0, 80), name: fname, ref: ref, sha256: got.sha256, size: got.size,
      status: held ? 'held' : (paused ? 'paused' : 'sent'), sentAt: held || paused ? '' : nowIso, heldAt: held ? nowIso : '', releaseAt: held ? String(held.releaseAt || '') : '',
      sentTo: to.join(', '), cc: cc.join(', '), sentBy: name, sentByEmail: me, via: 'crm-email', resendId: data && data.id || '', paper: EP().paperOf(body), cust: await EP().toCust(portalCore(), { estId: estId, pid: body.pid, sentTo: to.join(', ') }) });
    if (!held && !paused && data && data.id) await EP().toPortal(portalCore(), rec, { name: name, email: me });   /* patch ESTSENTSHARE */
  } catch (e) { rec = null; }
  const entry = { id: 'em_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: nowIso, kind: 'estimate',
    by: name, from: me, to: to, cc: cc, subject: subject, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
    pid: String(body.pid || '').slice(0, 80), leadId: String(body.leadId || '').slice(0, 80), estId: estId, customer: String(body.customer || '').slice(0, 120), about: 'estimate',
    attachments: [fname], pdfRef: ref, held: held ? String(held.releaseAt || '') : '', resendId: data && data.id || '' };
  let logged = false; try { logged = await logSent(entry); } catch (e) {}
  return J(200, { ok: true, id: data && data.id, from: payload.from, replyTo: snd.replyTo, fromHow: snd.how, held: !!held, releaseAt: held ? String(held.releaseAt || '') : '', paused: paused,
    sha256: got.sha256, sent: rec, logged: logged, entry: entry, portalLink: !!portalLine });   /* patch ESTSEND */
}

/* patch ESTPDF — "📎 Upload the estimate I sent" (owner 11/01: "they can send estimates in text or from Google Docs, they just
   need to upload it so it all goes in the portal"): { mode:'estimate-record', estId, pid?, leadId?, method: 'text' | 'gdocs' |
   'email' | 'other', sentAt?, sentTo?, gdocUrl?, pdf: { ref, sha256, name } } — the PDF must be in the CRM's storage (same check
   as a send); it is recorded as that estimate's next version (gc_kv gc_est_sent, via 'upload'). Nothing is e-mailed. */
async function recordEstimate(body, who, headers){
  const me = String(who.email || '').toLowerCase();
  const J = function(code, o){ return { statusCode: code, headers, body: JSON.stringify(o) }; };
  const estId = String(body.estId || '').trim();
  if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(estId)) return J(400, { error: 'Pick the estimate first.' });
  const pdf = body.pdf && typeof body.pdf === 'object' ? body.pdf : {};
  const got = EP().isPdfRef(pdf.ref) ? await EP().readPdf(pdf.ref) : { ok: false, why: 'no PDF reference' };
  if (!got.ok || (pdf.sha256 && got.sha256 !== String(pdf.sha256).toLowerCase())) return J(409, { ok: false, blocked: true, error: EP().BLOCK, why: got.ok ? 'fingerprint' : got.why });
  const method = /^(text|gdocs|email|other)$/.test(String(body.method || '')) ? String(body.method) : 'other';
  const at = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(String(body.sentAt || '')) ? (String(body.sentAt).length === 10 ? String(body.sentAt) + 'T12:00:00.000Z' : String(body.sentAt)) : new Date().toISOString();
  const gdoc = /^https:\/\/docs\.google\.com\/[^\s"'<>]{4,400}$/.test(String(body.gdocUrl || '')) ? String(body.gdocUrl) : '';
  const rec = await EP().record(portalCore(), { estId: estId, pid: String(body.pid || '').slice(0, 80), leadId: String(body.leadId || '').slice(0, 80), name: String(pdf.name || 'Estimate.pdf').slice(0, 140),
    ref: String(pdf.ref), sha256: got.sha256, size: got.size, status: 'sent', sentAt: at, sentTo: String(body.sentTo || '').slice(0, 200), sentBy: cleanName(who.name) || me.split('@')[0], sentByEmail: me,
    via: 'upload', method: method, gdocUrl: gdoc });
  if (!rec) return J(503, { ok: false, error: 'Could not record it just now — try again.' });
  return J(200, { ok: true, sent: rec, sha256: got.sha256 });
}

/* patch FIELDSIMPLE — 📄 Documents / 📸 Photos on a job → ✉️ E-mail, from the sender's own address (sendPersonal: the same
   from-address, BCC to the sender, the sent-mail log with the job). A person tapped Send; the files must be this job's own, and
   _lib/jobshare.js decides who may get each one: no sub-cost paper / kept-back photo to a customer, no customer price to a sub
   unless the paper is sub-facing. PDF / PNG / JPG go attached; anything else goes as a link that runs out (a sub) — never to a
   customer as a loose link. Logged on the job (gc_kv gc_job_shares). */
function escH(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
async function sendJobShare(body, who, key, headers, deps){
  const JS = require('./_lib/jobshare.js'), core = (deps && deps.core) || require('./portal.js')._core;
  const out = function(code, o){ return { statusCode: code, headers, body: JSON.stringify(o) }; };
  const pid = String(body.pid || '').trim(); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return out(400, { ok: false, error: 'Which job?' });
  const to = emails(body.to);
  if (to.length !== 1 || !EMAIL_RE.test(to[0])) return out(400, { ok: false, error: 'Check the "To" address (one person at a time).' });
  let data; try { data = await core.kvRead(JS.KEYS); } catch (e) { return out(503, { ok: false, error: 'The CRM could not be read — try again in a moment.' }); }
  const p = (Array.isArray(data.projects) ? data.projects : []).find(function(x){ return x && String(x.id) === pid; });
  if (!p) return out(404, { ok: false, error: 'That job is not in the CRM.' });
  const aud = JS.audienceOf(data, p, to[0], String(body.audience || ''));
  const gcW = body.closeout === true && JS.gcSide(data, p, to[0]);   /* patch CLOSEOUT: a 📦 closeout package to the job's GC side may carry the sub lien waivers a person ticked (nothing else opens) */
  const chk = JS.check(data, pid, body.items, aud, { gcWaivers: gcW });
  if (!chk.ok) return out(403, { ok: false, audience: aud, blocked: chk.blocked, error: chk.blocked.length ? 'Not sent — ' + chk.blocked.map(function(b){ return b.name + ': ' + b.why; }).join('; ') + '.' : 'Pick the files first.' });
  const att = [], links = [], noFile = [];
  chk.docs.forEach(function(f){
    const n = JS.fileName(f), ext = (/\.([a-z0-9]+)$/i.exec(n) || [])[1] || '';
    if (/^sb:crm-files\/[0-9a-f]{64}\.(pdf|png|jpe?g)$/i.test(f.ref)) att.push({ filename: n, ref: f.ref, _f: f });
    else if (f.data && /^(pdf|png|jpe?g)$/i.test(ext)) att.push({ filename: n, content: f.data, _f: f });
    else if (f.ref) links.push(f); else noFile.push(n);
  });
  if (noFile.length) return out(409, { ok: false, error: 'No stored file to send for: ' + noFile.join(', ') + '.' });
  if (links.length && aud !== 'sub') return out(409, { ok: false, error: 'These are not PDF / photo files, so they cannot be attached: ' + links.map(JS.fileName).join(', ') + '. Put them in the customer\'s portal (👁 Show to customer) or download and send them yourself.' });
  if (att.length > 5) return out(400, { ok: false, error: 'At most 5 files in one e-mail — send the rest in a second one.' });
  let lk = {}; if (links.length) lk = await JS.signLinks(links.map(function(f){ return f.ref; }), 72 * 3600);
  const msg = String(body.message || '').slice(0, 4000);
  const subject = String(body.subject || '').trim().slice(0, 250) || ('Documents — ' + String(p.name || 'your job'));
  const list = chk.docs.map(function(f){ const n = JS.fileName(f), u = lk[f.ref]; return '<li>' + escH(n) + (u ? ' — <a href="' + escH(u) + '">open (link works for 3 days)</a>' : '') + '</li>'; }).join('');
  const html = '<div>' + escH(msg).replace(/\n/g, '<br>') + '</div>' + (list ? '<p><b>' + (att.length ? 'Attached' : 'Files') + ':</b></p><ul>' + list + '</ul>' : '');
  const send = (deps && deps.sendPersonal) || sendPersonal;
  const res = await send({ to: to, subject: subject, html: html, attachments: att.map(function(a){ return a.ref ? { filename: a.filename, ref: a.ref } : { filename: a.filename, content: a.content }; }), pid: pid, customer: String(p.client || '').slice(0, 120), about: 'documents' }, who, key, headers);
  let j = {}; try { j = JSON.parse(res.body || '{}'); } catch (e) {}
  if (res.statusCode === 200 && j.ok) {
    const entry = { id: 'sh_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: new Date().toISOString(), via: 'email', pid: pid, by: String(who.name || who.email || ''), byEmail: String(who.email || '').toLowerCase(),
      to: to[0], audience: aud, closeout: body.closeout === true || undefined, gcSide: gcW || undefined, docs: chk.docs.map(function(f){ return { k: f.k, id: f.id, name: JS.fileName(f) }; }), subject: subject, emailId: j.entry && j.entry.id || '' };
    await JS.log(core, entry);
    j.share = entry; j.audience = aud;
    return out(200, j);
  }
  return res;
}

exports.handler = async function (event) {
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };

  // Only signed-in GrayCo staff may send mail as @grayco-cs.com.
  const who = await gcStaffAuth(event);
  if (!who.ok) return { statusCode: who.statusCode, headers, body: JSON.stringify({ error: who.error }) };

  const key = process.env.RESEND_API_KEY;
  if (!key) return { statusCode: 500, headers, body: JSON.stringify({ error: 'RESEND_API_KEY not set on Netlify.' }) };

  let body;
  try { body = JSON.parse(event.body); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) }; }

  if (/^(bid|estimate|estimate-record)$/.test(String(body.mode || ''))) { const m = await doorOf(who);   /* patch DOORGUARD: bids and estimates have prices: the office, estimators and PMs */
    if (m.fail) return { statusCode: 503, headers, body: JSON.stringify({ error: 'The team list could not be read just now. Try again.' }) };
    if (!m.price) return { statusCode: 403, headers, body: JSON.stringify({ error: require('./_lib/doorguard.js').REFUSE }) }; }
  if (body.mode === 'personal') return sendPersonal(body, who, key, headers);   /* patch AP2 */
  if (body.mode === 'bid') return sendBid(body, who, key, headers);             /* patch BIDSEND */
  if (body.mode === 'estimate') return sendEstimate(body, who, key, headers);   /* patch ESTPDF */
  if (body.mode === 'estimate-record') return recordEstimate(body, who, headers);   /* patch ESTPDF */
  if (body.mode === 'jobshare') return sendJobShare(body, who, key, headers);   /* patch FIELDSIMPLE: 📄 Documents → ✉️ E-mail (the job's rules, _lib/jobshare.js) */

  const to = body.to;
  const subject = body.subject;
  const html = body.html;
  if (!to || !subject || !html) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'to, subject, and html are all required' }) };
  }

  const from = resolveFrom(body.from, body.fromName);
  /* patch DOORGUARD: by ROLE. billing@ and news@: the office, estimators and PMs. office@ and portal@ to somebody outside GrayCo: those + superintendents and
     Assistant PMs. Anybody may write to the team from office@, and to anybody from their own address */
  { const box = addrOf(from || ''), out = emails([].concat(to || [], body.cc || [])).some(function(e){ return !/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(e); });
    if (SHARED_BOXES.indexOf(box) > -1 && (out || !/^office@/.test(box))) { const m = await doorOf(who); if (m.fail) return { statusCode: 503, headers, body: JSON.stringify({ error: 'The team list could not be read just now. Try again.' }) };
      if (!(/^(office|portal)@/.test(box) ? m.sub : m.price)) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Send this one from your own address, or ask your PM to send it from ' + box + '.' }) }; } }
  if(!from){
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Sender must be an @grayco-cs.com address (the verified domain).' }) };
  }

  /* patch AP2: nobody sends as another person — a personal address must be the signed-in one's own */
  if (SHARED_BOXES.indexOf(addrOf(from)) < 0 && addrOf(from) !== String(who.email || '').toLowerCase())
    return { statusCode: 403, headers, body: JSON.stringify({ error: 'You can only send from your own address (' + who.email + ') or office@ / billing@.' }) };
  if (body.replyTo && SHARED_BOXES.indexOf(addrOf(body.replyTo)) < 0 && addrOf(body.replyTo) !== String(who.email || '').toLowerCase() && /@grayco-cs\.com$/i.test(addrOf(body.replyTo)))
    return { statusCode: 403, headers, body: JSON.stringify({ error: 'Reply-To must be your own address or a shared mailbox.' }) };

  /* patch AP2: news@ mail goes through the one news path (unsubscribed skipped, footer + one-click headers) */
  if (/<news@grayco-cs\.com>$/i.test(from)) {
    const list = Array.isArray(to) ? to : [to];
    if (list.length !== 1 || body.cc) return { statusCode: 400, headers, body: JSON.stringify({ error: 'GrayCo News goes to one customer per e-mail (each gets their own unsubscribe link).' }) };
    { const xg = await require('./_lib/exec.js').massGate(who, 'email', 1); if (xg) return { statusCode: xg.status, headers, body: JSON.stringify({ ok: false, held: !!xg.held, error: xg.error }) }; }   /* patch EXEC: an Executive's mass customer e-mail waits for an Owner */
    const res = await require('./_lib/news.js').sendNews({ to: list[0], subject: subject, html: await shellOut(html, who, Object.assign({}, body, { legal: false })), text: body.text });   /* patch LEGAL3: GrayCo News has its own footer */
    if (res.skipped) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: res.skipped }) };
    if (!res.ok) return { statusCode: res.status || 502, headers, body: JSON.stringify({ error: res.error || 'Send failed' }) };
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  const payload = {
    from: from,
    to: Array.isArray(to) ? to : [to],
    subject: require('./_lib/mailtag.js').tag(subject, Array.isArray(to) ? to : [to], body.kind || body.template || ''),   /* owner 10/21: internal CRM mail says what it is about */
    html: await shellOut(html, who, body)
  };
  if (body.replyTo) payload.reply_to = body.replyTo;
  else if (/<billing@|^billing@/i.test(String(from || ''))) payload.reply_to = require('./_lib/brand.js').billingEmail();   /* patch BILL: billing mail is answered at billing@ */
  if (body.cc) payload.cc = Array.isArray(body.cc) ? body.cc : [body.cc];
  const att = await readAttachments(body.attachments);
  if (!att.ok) return { statusCode: 400, headers, body: JSON.stringify({ error: att.error }) };
  if (att.files.length) payload.attachments = att.files;

  try {
    const resp = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (!resp.ok) {
      // Resend returns helpful errors — pass them through so the CRM can show why
      return { statusCode: resp.status, headers, body: JSON.stringify({ error: (data && data.message) || 'Send failed', detail: data }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, id: data.id }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
};
/* patch OWNERDEC C: a person whose e-mail is switched off on the customer → 409 "send anyway?" (the page asks inline, never a
   popup); "Yes" sends again with contactOffOk: true and goes through (logged). Bids go to GCs, estimates and personal mail
   the same way: every address in to / cc / bcc is checked. */
{ const _handler = exports.handler, CP = require('./_lib/contactpref.js');
  exports.handler = function(event){
    return CP.gate(event, _handler, { auth: gcStaffAuth, headers: function(ev){ return gcCors(ev, 'POST, OPTIONS'); },
      collect: function(b){ return { emails: [].concat(b.to || [], b.cc || [], b.bcc || []) }; } });
  }; }
exports._jobshare = { sendJobShare: sendJobShare };
exports._bid = { sendBid: sendBid, bidPortalLine: bidPortalLine };   /* patch GCNOTEXT (tests) */   /* patch FIELDSIMPLE (tests) */
/* patch NOMASS: what a signed-in staff member sends from here is their own click (12 people an hour with the same message; the rest wait on one card) */
exports.handler = require('./_lib/custquiet.js').personWrap(exports.handler);
