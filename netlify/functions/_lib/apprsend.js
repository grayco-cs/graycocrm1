/* netlify/functions/_lib/apprsend.js — patch APPRSEND (owner 12/9: "directly from the approval when I hit send it will send the email
   from PMs or employees email"; then: "not every auto email … just make it easy to create an auto email").

   SEND AS THE PERSON — an ✉️ Auto e-mail draft (_lib/autoemail.js, kind "autoemail") approved on ✅ Approvals goes out FROM the
   person responsible:   the sender picked on the card (sendAs)  →  for estimates / bids the estimator  →  the job's PM  →
   the employee who made it  →  office@.   (By role / job assignment — never a name in the code.)
   Through the Gmail API as that mailbox (Google Workspace domain-wide delegation, scope gmail.send, "sub" = their @grayco-cs.com
   address), so it sits in their Sent folder and replies come to them; attachments go as MIME parts. When the service account is
   not allowed gmail.send, or the sender is not a domain mailbox, it FALLS BACK to the usual sender (Resend, office@) with
   Reply-To = the person and a BCC to them. The card and the job's e-mail history show which way it went.
   Hooked in at the one place every send passes (_lib/pause.js guardedFetch), AFTER every guard (⏸ data-entry mode, go-live,
   🔕, quiet hours): deliver() only changes HOW an already-allowed e-mail goes, never WHETHER it goes.
   Existing automatic e-mails and the other approval kinds are not touched (they send exactly as before).
   Env (Netlify, Functions): GOOGLE_SA_EMAIL, GOOGLE_SA_KEY, GMAIL_DOMAIN (the service account 🌐 All GrayCo e-mail already uses).
   APPRSEND_OFF=1 → the drafts go from office@ with Reply-To = the person (the fallback), nothing through Gmail.
   Quiet hours: a send WITHOUT a click (the Feb 1 24-hour auto-send) waits while the sender is in their quiet hours
   (_lib/staffquiet.js: employees from 6 PM, Owners from 9 PM, until 7 AM; weekends). A person's Send click goes at once.
   docs/AUTO-EMAILS.md. Tests: tools/tests/test_APPRSEND.mjs. */
'use strict';
const crypto = require('crypto');
const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const SHARED = /^(office|billing|news|portal|bids|leads|replies|noreply|no-reply|info|support|hello|accounts|ap|ar|jobs|careers|marketing)@/i;
const OFFICE = 'office@grayco-cs.com';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function cleanName(n){ return s(n).replace(/[<>"\r\n\\,;:@]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
function domain(){ return low(process.env.GMAIL_DOMAIN || 'grayco-cs.com'); }
function on(){ return s(process.env.APPRSEND_OFF) !== '1'; }
function inDomain(e){ e = low(e); return /^[^@\s<>"]+@[^@\s<>"]+$/.test(e) && e.endsWith('@' + domain()); }
/* a person's own mailbox (not a shared box such as office@ / billing@ / news@) */
function personal(e){ return inDomain(e) && !SHARED.test(low(e)); }
function officeBox(){ return 'office@' + domain(); }
function core(){ return require('../portal.js')._core; }

/* tests swap these */
const D = {
  now: function(){ return Date.now(); },
  people: async function(){ return require('./smsalert.js')._D.people(); },   /* { users (CRM people list), staff (gc_staff) } */
  estimator: async function(){
    const E = require('./estimator.js');
    const sb = function(path){ const u = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
      return globalThis.fetch(u + '/rest/v1/' + path, { headers: { apikey: k, Authorization: 'Bearer ' + k } }); };
    let settings = null; try { settings = await require('./smsalert.js')._D.kvGet('gc_lead_inbox_settings'); } catch (e) { settings = null; }
    return E.resolve({ sb: sb, settings: settings && typeof settings === 'object' ? settings : null, cache: true });
  },
  quietFor: async function(email, ms){ return require('./staffquiet.js').isQuietFor(email, ms); }
};

/* ── contexts ── */
let ALS = null; try { ALS = require('async_hooks').AsyncLocalStorage; } catch (e) { ALS = null; }
const sendAls = ALS ? new ALS() : null;
/* run an approved send as `sender` ({ name, email }); ctx.result is filled by deliver() */
function withSender(ctx, fn){ if (!sendAls) return fn(); return sendAls.run(ctx, fn); }
function senderOf(){ return sendAls ? sendAls.getStore() || null : null; }

/* ── who it is from ── */
function isEstKind(item){ const k = low(item && item.kind); return /estimat|(^|_)est(_|$)|bid|proposal|quote/.test(k) && !/sub_?bid|bid_?(invite|notice)|bp_notice/.test(k); }
function moneyKind(item){ return /invoice|final|reminder|pay_?app|statement|past_?due|receipt|balance/.test(low(item && item.kind)); }
function person(name, email, why){ return { name: cleanName(name) || s(email).split('@')[0], email: low(email), why: why, person: personal(email) }; }
/* the default sender (by role / job assignment): estimator for estimates / bids, the job's PM, the employee who made it, office@ */
async function defaultSender(item){
  item = item || {}; const m = item.meta || {};
  if (isEstKind(item)) {
    if (personal(m.estimatorEmail)) return person(m.estimatorName, m.estimatorEmail, 'the estimator');
    let est = null; try { est = await D.estimator(); } catch (e) { est = null; }
    if (est && est.found && personal(est.email)) return person(est.name, est.email, 'the estimator');
  }
  if (personal(item.pmEmail)) return person(item.pm, item.pmEmail, 'the job\'s PM');
  const by = low(m.by || m.createdBy || item.createdBy);
  if (personal(by)) { let nm = ''; try { const P = await D.people(); const u = arr(P.users).concat(arr(P.staff)).find(function(x){ return x && low(x.email) === by; }); nm = s(u && u.name); } catch (e) {} return person(nm, by, 'the employee who made it'); }
  return { name: 'GrayCo Construction Services', email: officeBox(), why: 'the office', person: false };
}
/* the sender for this item now: the one picked on the card, else the default */
async function senderFor(item){
  const p = item && item.sendAs;
  if (p && (personal(p.email) || low(p.email) === officeBox())) return { name: cleanName(p.name) || (low(p.email) === officeBox() ? 'GrayCo Construction Services' : s(p.email).split('@')[0]), email: low(p.email), why: 'picked by ' + (s(p.by) || 'staff'), person: personal(p.email), picked: true };
  return defaultSender(item);
}
/* who may be picked: active staff with their own @domain mailbox, and office@ (never a name — the staff list is data) */
async function choices(){
  let P = { users: [], staff: [] }; try { P = await D.people(); } catch (e) {}
  const by = {};
  arr(P.users).concat(arr(P.staff)).forEach(function(u){
    if (!u || typeof u !== 'object') return; const e = low(u.email); if (!personal(e)) return;
    const off = u.active === false || /^(inactive|deactivated|disabled|terminated)$/i.test(s(u.status));
    const cur = by[e] || { email: e, name: '', role: '', off: false };
    if (off) cur.off = true; if (!cur.name && s(u.name)) cur.name = cleanName(u.name); if (!cur.role && s(u.role)) cur.role = s(u.role);
    by[e] = cur;
  });
  const list = Object.keys(by).map(function(k){ return by[k]; }).filter(function(x){ return !x.off; })
    .map(function(x){ return { name: x.name || x.email.split('@')[0], email: x.email, role: x.role }; })
    .sort(function(a, b){ return a.name.localeCompare(b.name); });
  return [{ name: 'GrayCo office', email: officeBox(), role: 'office' }].concat(list);
}
async function validPick(email){ email = low(email); const c = await choices(); return c.find(function(x){ return x.email === email; }) || null; }

/* ── Gmail (domain-wide delegation, gmail.send) ── */
function G(){ return require('./gmail.js'); }
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
function jwt(acc, sub, nowSec){
  const iat = nowSec || Math.floor(D.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: acc.email, scope: SEND_SCOPE, aud: TOKEN_URL, sub: low(sub), iat: iat, exp: iat + 3600 }));
  return head + '.' + body + '.' + b64u(crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(acc.key));
}
const TOKENS = {};
/* → { ok, token } | { ok:false, code: 'not_configured' | 'bad_mailbox' | 'denied' | 'unreachable', error } — never throws, never logs the key */
async function token(mailbox, f){
  f = f || globalThis.fetch;
  const mine = G().ownToken ? G().ownToken(mailbox) : ''; if (mine) return { ok: true, token: mine };   /* patch MKTCONNECT: his own Google connection (My email) */
  const acc = G().account(); if (!acc.ok) return { ok: false, code: 'not_configured', error: 'The Google service account is not set up (GOOGLE_SA_EMAIL / GOOGLE_SA_KEY).' };
  const box = low(mailbox); if (!box.endsWith('@' + acc.domain)) return { ok: false, code: 'bad_mailbox', error: box + ' is not a ' + acc.domain + ' mailbox.' };
  const c = TOKENS[box]; if (c && c.exp - 120000 > D.now()) return { ok: true, token: c.t };
  let r, j = {};
  try { r = await f(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(jwt(acc, box)) }); j = await r.json().catch(function(){ return {}; }); }
  catch (e) { return { ok: false, code: 'unreachable', error: 'Google did not answer.' }; }
  if (!r.ok || !j.access_token) return { ok: false, code: 'denied', error: 'Google refused gmail.send for ' + box + ' (' + clip(j.error_description || j.error || r.status, 120) + ').' };
  TOKENS[box] = { t: j.access_token, exp: D.now() + (parseInt(j.expires_in, 10) || 3600) * 1000 };
  return { ok: true, token: j.access_token };
}
/* the Admin status line: a dry check (a token for gmail.send only — nothing is sent) */
async function status(mailbox){
  const acc = G().account();
  if (!acc.ok) return { ok: false, configured: false, code: 'not_configured', say: 'Not set up — approvals send from the company addresses with Reply-To = the person.', setup: SETUP };
  if (!on()) return { ok: false, configured: true, code: 'off', say: 'Switched off (APPRSEND_OFF=1).' };
  const box = inDomain(mailbox) ? low(mailbox) : officeBox();
  const raw = globalThis.fetch && globalThis.fetch.__gcRaw ? globalThis.fetch.__gcRaw : globalThis.fetch;
  delete TOKENS[box];
  const t = await token(box, raw);
  return t.ok ? { ok: true, configured: true, mailbox: box, say: '✓ Working — approvals send from the person\'s own Gmail (checked ' + box + ', nothing was sent).' }
    : { ok: false, configured: true, mailbox: box, code: t.code, say: '✗ Not working: ' + t.error + ' Approvals fall back to the company address with Reply-To = the person.', setup: SETUP };
}
const SETUP = [
  'Google Admin (admin.google.com) → Security → Access and data control → API controls → Manage Domain Wide Delegation.',
  'Find the GrayCo CRM service account\'s client ID (the one already there for gmail.readonly) → Edit.',
  'Add the scope https://www.googleapis.com/auth/gmail.send next to the one already there (comma between them) → Authorize.',
  'Nothing to add on Netlify: GOOGLE_SA_EMAIL, GOOGLE_SA_KEY and GMAIL_DOMAIN are the ones 🌐 All GrayCo e-mail already uses.',
  'Come back here and press "Check now" (it asks Google for a send pass only — nothing is sent).'
];

/* ── MIME ── */
function hdrSafe(v){ return s(v).replace(/[\r\n\0]+/g, ' '); }
function enc(v){ v = hdrSafe(v); return /^[\x20-\x7e]*$/.test(v) ? v : '=?UTF-8?B?' + Buffer.from(v, 'utf8').toString('base64') + '?='; }
function addrs(v){
  const out = [];
  (Array.isArray(v) ? v : [v]).forEach(function(x){ s(x).split(',').forEach(function(p){ const m = /<([^>]+)>/.exec(p); const a = low(m ? m[1] : p); if (/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(a) && out.indexOf(a) < 0) out.push(a); }); });
  return out;
}
function wrap76(b64){ return b64.replace(/(.{76})/g, '$1\r\n'); }
function textOf(html){ return s(String(html || '').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n')); }
const TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ics: 'text/calendar' };
function attType(a){ if (s(a.content_type || a.contentType)) return hdrSafe(a.content_type || a.contentType); const ext = low((s(a.filename).match(/\.([a-z0-9]+)$/i) || [])[1]); return TYPES[ext] || 'application/octet-stream'; }
function attB64(a){ const c = a.content; if (Buffer.isBuffer(c)) return c.toString('base64'); if (Array.isArray(c)) return Buffer.from(c).toString('base64'); return s(c).replace(/^data:[^,]*,/, '').replace(/\s+/g, ''); }
/* a Resend payload → an RFC 5322 message from `sender` (exported for the tests) */
function mime(p, sender, opt){
  opt = opt || {};
  const bnd = 'gcmix_' + crypto.randomBytes(8).toString('hex'), alt = 'gcalt_' + crypto.randomBytes(8).toString('hex');
  const to = addrs(p.to), cc = addrs(p.cc), bcc = addrs(p.bcc);
  const H = ['From: ' + enc(sender.name) + ' <' + hdrSafe(sender.email) + '>', 'To: ' + to.join(', ')];
  if (cc.length) H.push('Cc: ' + cc.join(', '));
  if (bcc.length) H.push('Bcc: ' + bcc.join(', '));
  H.push('Reply-To: ' + hdrSafe(sender.email), 'Subject: ' + enc(p.subject), 'MIME-Version: 1.0', 'Date: ' + new Date(D.now()).toUTCString().replace('GMT', '+0000'));
  const extra = p.headers && typeof p.headers === 'object' ? p.headers : {};
  Object.keys(extra).forEach(function(k){ if (/^[A-Za-z0-9-]{1,60}$/.test(k) && !/^(from|to|cc|bcc|reply-to|subject|mime-version|content-type|date|sender)$/i.test(k)) H.push(k + ': ' + hdrSafe(extra[k])); });
  H.push('X-GrayCo-Send-As: gmail' + (opt.apprId ? '; approval=' + hdrSafe(opt.apprId).slice(0, 80) : ''));
  const html = s(p.html), text = s(p.text) || textOf(html);
  const atts = arr(p.attachments).filter(function(a){ return a && s(a.filename) && a.content != null; });
  const body = ['--' + alt, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap76(Buffer.from(text, 'utf8').toString('base64'))];
  if (html) body.push('--' + alt, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap76(Buffer.from(html, 'utf8').toString('base64')));
  body.push('--' + alt + '--');
  let out;
  if (!atts.length) out = H.concat(['Content-Type: multipart/alternative; boundary="' + alt + '"', '']).concat(body);
  else {
    out = H.concat(['Content-Type: multipart/mixed; boundary="' + bnd + '"', '', '--' + bnd, 'Content-Type: multipart/alternative; boundary="' + alt + '"', '']).concat(body);
    atts.forEach(function(a){ const fn = hdrSafe(a.filename).replace(/"/g, "'").slice(0, 150);
      out.push('--' + bnd, 'Content-Type: ' + attType(a) + '; name="' + fn + '"', 'Content-Disposition: attachment; filename="' + fn + '"', 'Content-Transfer-Encoding: base64', '', wrap76(attB64(a))); });
    out.push('--' + bnd + '--');
  }
  return out.join('\r\n') + '\r\n';
}

/* ── the send (pause.js calls this for a Resend e-mail that passed every guard, inside withSender) ── */
function answer(status, obj){
  const h = { 'Content-Type': 'application/json', 'x-gc-send-as': s(obj && obj.via) };
  if (typeof Response === 'function') return new Response(JSON.stringify(obj), { status: status, headers: h });
  return { ok: status < 300, status: status, headers: { get: function(k){ return h[k] || h[low(k)] || null; } }, json: async function(){ return obj; }, text: async function(){ return JSON.stringify(obj); }, clone: function(){ return this; } };
}
function bodyOf(opts){ try { return JSON.parse(typeof (opts && opts.body) === 'string' ? opts.body : s(opts && opts.body)); } catch (e) { return null; } }
async function deliver(raw, url, opts){
  const ctx = senderOf(), p = bodyOf(opts);
  const go = function(o2){ return raw.call(globalThis, url, o2 || opts); };
  if (!ctx || !p || !ctx.sender) return go();
  const all = addrs(p.to).concat(addrs(p.cc), addrs(p.bcc));
  const own = ctx.own === true;   /* patch MYEMAIL: a person's own Send from "My email": only from their own Gmail (colleagues too), never the company address instead */
  if (!all.length || (!own && all.every(inDomain))) return go();   /* our own staff notice inside an approved send: as it was */
  const snd = ctx.sender, at = new Date(D.now()).toISOString();
  const fallback = async function(why){
    if (own) { ctx.result = { via: 'none', ok: false, from: snd.email, why: why, at: at }; return answer(409, { error: 'Not sent: ' + why }); }
    const q = Object.assign({}, p, { reply_to: snd.email });
    const bcc = addrs(p.bcc); if (inDomain(snd.email) && bcc.indexOf(snd.email) < 0 && addrs(p.to).indexOf(snd.email) < 0) q.bcc = bcc.concat([snd.email]);
    q.headers = Object.assign({}, p.headers || {}, { 'X-GrayCo-Send-As': 'fallback' });
    const r = await go(Object.assign({}, opts, { body: JSON.stringify(q) }));
    ctx.result = { via: 'fallback', from: s(p.from), replyTo: snd.email, to: addrs(q.to), cc: addrs(q.cc), why: why, ok: !!(r && r.ok), at: at };
    return r;
  };
  if (!on()) return fallback('send-as-staff is switched off (APPRSEND_OFF=1)');
  if (!inDomain(snd.email)) return fallback(snd.email + ' is not a ' + domain() + ' mailbox');
  if (!G().account().ok && !(own && G().ownToken(snd.email))) return fallback('send-as-staff is not set up (Google service account)');
  const t = await token(snd.email, raw);
  if (!t.ok) return fallback(t.error);
  let r, j = {};
  try {
    r = await raw.call(globalThis, SEND_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + t.token, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ raw: b64u(Buffer.from(mime(p, snd, { apprId: ctx.apprId }), 'utf8')) }, own && s(ctx.threadId) ? { threadId: s(ctx.threadId) } : {})) });
    j = await r.json().catch(function(){ return {}; });
  } catch (e) { r = null; }
  if (r && (r.status === 401 || r.status === 403)) { delete TOKENS[low(snd.email)]; return fallback('Gmail refused the send (' + r.status + ')'); }
  if (!r || !r.ok) { ctx.result = { via: 'gmail', ok: false, status: r ? r.status : 0, from: snd.email, why: 'Gmail did not send it (' + (r ? r.status : 'no answer') + ')', at: at }; return answer(r ? r.status : 502, { error: 'Gmail did not send it (' + (r ? r.status : 'no answer') + ') — not sent.' }); }
  ctx.result = { via: 'gmail', ok: true, from: snd.email, fromName: snd.name, replyTo: snd.email, to: addrs(p.to), cc: addrs(p.cc), id: s(j.id), thread: s(j.threadId), at: at };
  return answer(200, { id: s(j.id) || 'gmail', via: 'gmail', thread: s(j.threadId) });
}

/* ── the log on the job (gc_kv "gc_email_log", the job's e-mail history) — read again just before writing ── */
async function logJob(entry){
  const svc = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); if (!svc) return false;
  const base = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const H = { apikey: svc, Authorization: 'Bearer ' + svc };
  const read = async function(){
    const r = await globalThis.fetch(base + '/rest/v1/gc_kv?select=value,updated_at&key=eq.gc_email_log', { headers: H }); if (!r.ok) return null;
    const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : [];
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
    return { list: Array.isArray(v) ? v : [], at: rows && rows[0] ? s(rows[0].updated_at) : '' };
  };
  for (let i = 0; i < 4; i++) {
    const cur = await read(); if (!cur) return false;
    const again = await read(); if (!again || again.at !== cur.at) continue;
    const list = cur.list.filter(function(x){ return x && x.id !== entry.id; }).concat([entry]).slice(-3000);
    const w = await globalThis.fetch(base + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, H),
      body: JSON.stringify({ key: 'gc_email_log', value: JSON.stringify(list), updated_at: new Date(D.now()).toISOString() }) });
    if (!w.ok) return false;
    const after = await read(); if (after && after.list.some(function(x){ return x && x.id === entry.id; })) return true;
  }
  return false;
}
/* one line for the card and the job: who approved, from, to, when, which way */
function sentLine(r){
  if (!r) return '';
  return r.via === 'gmail' ? '✉️ Sent from ' + r.from + ' (their Gmail — in their Sent folder)' : r.via === 'fallback' ? '✉️ Sent from ' + (addrs(r.from)[0] || 'the company address') + ' with Reply-To ' + r.replyTo + ' — ' + clip(r.why, 140) : '';
}
function entryFor(item, r, approver){
  return { id: 'em_' + D.now().toString(36) + crypto.randomBytes(3).toString('hex'), at: r.at || new Date(D.now()).toISOString(), kind: 'approval',
    by: s(approver && approver.by) || 'GrayCo', approvedBy: s(approver && approver.by), approvedRole: s(approver && approver.role), from: r.via === 'gmail' ? r.from : (addrs(r.from)[0] || ''), replyTo: s(r.replyTo),
    via: r.via, why: s(r.why), to: arr(r.to), cc: arr(r.cc), subject: s(item.subject), text: textOf(item.html || item.text).replace(/\s+/g, ' ').slice(0, 300),
    pid: s(item.jobId).slice(0, 80), about: s(item.kind), apprId: s(item.id), gmailId: s(r.id) };
}

/* the quiet rule for a send WITHOUT a click: the sender's own quiet hours (an office@ / shared sender: the employees' window) */
async function quietNow(sender, ms){
  try { return await D.quietFor(sender && sender.person ? sender.email : '', ms == null ? D.now() : ms); } catch (e) { return false; }
}

module.exports = { SEND_SCOPE, TOKEN_URL, SEND_URL, SETUP, on, personal, inDomain, officeBox, withSender, senderOf, isEstKind, moneyKind,
  defaultSender, senderFor, choices, validPick, token, status, mime, deliver, logJob, sentLine, entryFor, quietNow, addrs, textOf, _D: D,
  _t: { reset: function(){ Object.keys(TOKENS).forEach(function(k){ delete TOKENS[k]; }); }, jwt: jwt, addrs: addrs } };
