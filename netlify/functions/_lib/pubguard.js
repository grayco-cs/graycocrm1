/* netlify/functions/_lib/pubguard.js — patch MAILGUARD: the guard in front of every PUBLIC function (no sign-in needed): the
   website's forms (website-intake, mkt-public: roofcheck / giveaway / coupon / partner pages, the marketing site), portal sign-up and
   sign-in (portal-access), password reset, the bid / sub portal, uploads, lobby / hire profile / agency / photo report / referral pages.

   Each public function ends with ONE line:
     exports.handler = require('./_lib/pubguard.js').wrap('<name>', exports.handler, { preset: 'form' | 'login' | 'upload' | 'portal' | 'open' });

   For every request (fail OPEN on a store hiccup — the site keeps working; never on a honeypot):
     • a BLOCKED IP / device fingerprint (ip + browser) → 429 "Too many requests" — blocked until an Admin unblocks it in 🛡 Security;
     • too big (pub.bodyKB; uploads pub.uploadMB) → 413 before anything is read; JSON that does not parse → 400;
     • the honeypot (gc-hp.js adds a hidden field "gc_hp" to every form and the header x-gc-hp; people never fill it) → that device is
       blocked and the bot gets a quiet 200 { ok: true } (nothing is stored, nothing is sent);
     • a sign-up (preset login / portal) with a disposable / temporary e-mail domain → 400 "use a permanent e-mail address";
     • per-IP limits: more than perIpMin writes a minute or perIpHour an hour (× the preset's factor) → the IP is blocked;
     • logins (preset login): a failed sign-in (401 / 403 / { ok: false } on a sign-in action) counts per account and per IP —
       > pub.loginFails for one account in an hour → that ACCOUNT is locked (staff can unlock it themselves with a code to their own
       GrayCo e-mail; everyone else waits for an Admin); > pub.ipLoginFails from one IP → that IP is blocked;
     • server errors (5xx) > pub.errSpike in 10 minutes → an incident for the 7 AM digest.
   The handler runs inside mailguard.within('public'), so an AI reader it calls counts against the reader budget and an e-mail / text it
   triggers counts against the per-address caps (a form flood can never become a flood of auto-replies). */
'use strict';
const MG = require('./mailguard.js');
const PRESETS = {
  form:   { min: 1, hour: 1, login: false, signup: false },
  login:  { min: 2, hour: 2, login: true, signup: true },
  portal: { min: 6, hour: 6, login: true, signup: true, noLock: true },    /* the bid / customer / sub portals: many calls per visit · patch BIDPATH (owner 12/16 "No limit for trying to sign in"): never an account lock — wrong passwords are slowed, the reset is a text to the phone on file */
  upload: { min: 2, hour: 2, login: false, signup: false, upload: true },
  open:   { min: 10, hour: 10, login: false, signup: false }   /* read-mostly endpoints */
};
const LOGIN_ACTIONS = /^(signin|signin-password|c-password|login|verify|code-verify|signin-code|su-verify|reset|reset-verify|password|pw-reset|check)$/i;
const DISPOSABLE = new Set(('mailinator.com guerrillamail.com guerrillamail.net guerrillamailblock.com sharklasers.com grr.la 10minutemail.com 10minutemail.net tempmail.com temp-mail.org temp-mail.io tempmail.net tempmailo.com '
  + 'throwawaymail.com yopmail.com yopmail.net yopmail.fr getnada.com nada.email trashmail.com trashmail.de trashmail.net dispostable.com maildrop.cc mailnesia.com mintemail.com mohmal.com fakeinbox.com '
  + 'emailondeck.com spamgourmet.com spambox.us mytemp.email tempinbox.com moakt.com burnermail.io inboxkitten.com tempr.email discard.email mailcatch.com getairmail.com fakemail.net emailfake.com '
  + 'tmpmail.org tmpmail.net tmail.ws 33mail.com anonaddy.me mailpoof.com linshiyouxiang.net 1secmail.com 1secmail.org 1secmail.net mail.tm mail.gw harakirimail.com spam4.me byom.de').split(/\s+/));
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function hdr(event, k){ const H = (event && event.headers) || {}; const f = Object.keys(H).find(x => x.toLowerCase() === k); return f ? s(H[f]) : ''; }
function ipOf(event){ return (hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || hdr(event, 'client-ip') || '').trim().slice(0, 64); }
function fpOf(event, ip){ return ip + '|' + hdr(event, 'user-agent').slice(0, 160) + '|' + hdr(event, 'accept-language').slice(0, 40); }
function disposable(e){ const d = low(e).split('@')[1] || ''; if (!d) return false; if (DISPOSABLE.has(d)) return true; const p = d.split('.'); return p.length > 2 && DISPOSABLE.has(p.slice(-2).join('.')); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function parseBody(event){
  const raw = event.isBase64Encoded ? Buffer.from(s(event.body), 'base64').toString('utf8') : (event.body == null ? '' : String(event.body));
  const ct = low(hdr(event, 'content-type'));
  if (!raw) return { raw, body: {} };
  if (/json/.test(ct) || /^\s*[{[]/.test(raw)) { try { return { raw, body: JSON.parse(raw) || {} }; } catch (e) { return { raw, bad: /json/.test(ct) }; } }
  if (/x-www-form-urlencoded/.test(ct)) { const o = {}; try { new URLSearchParams(raw).forEach((v, k) => { o[k] = v; }); } catch (e) {} return { raw, body: o }; }
  return { raw, body: {} };
}
function emailsIn(body){ const out = []; if (!body || typeof body !== 'object') return out; ['email', 'e', 'mail', 'contactEmail', 'username', 'login'].forEach(k => { if (/@/.test(s(body[k]))) out.push(low(body[k])); }); if (body.contact && /@/.test(s(body.contact.email))) out.push(low(body.contact.email)); return out; }
function honey(event, body){
  if (hdr(event, 'x-gc-hp')) return true;
  if (body && typeof body === 'object') for (const k of ['gc_hp', '_hp', 'hp_website', '_gotcha']) if (s(body[k])) return true;
  return false;
}
function failed(res, action){
  if (!res) return false;
  if (res.statusCode === 401 || res.statusCode === 403) return true;
  if (res.statusCode === 200 && LOGIN_ACTIONS.test(action)) { try { const b = JSON.parse(res.body || '{}'); return b && (b.ok === false || b.step === 'code' /* patch FIRSTCODE: a starting password that signs nobody in counts as a try */) && !b.locked && !/wait|too many/i.test(s(b.error)); } catch (e) { return false; } }
  return false;
}

/* patch DOORGUARD: what people outside GrayCo type is stored so that no screen can ever run it (_lib/doorguard.js); a signed-in caller: the short fields
   only (names, addresses, titles). A payment service's signed message is left exactly as it came. */
function plainWords(name, event, opts){
  try {
    if (opts.clean === false || event.body == null || (name === 'portal-pay' && hdr(event, 'stripe-signature'))) return event;
    const raw = event.isBase64Encoded ? Buffer.from(String(event.body), 'base64').toString('utf8') : String(event.body);
    if (raw.length > 8e6 || !/^\s*[{[]/.test(raw) || !/<|\\u00|\bon[a-z]{3,20}\s*=|script\s*:|'\s*\)|data:/i.test(raw)) return event;
    const body = JSON.parse(raw); if (!require('./doorguard.js').cleanBody(body, hdr(event, 'authorization') ? 'names' : '')) return event;
    return Object.assign({}, event, { body: JSON.stringify(body), isBase64Encoded: false });
  } catch (e) { return event; }
}

function wrap(name, handler, opts){
  opts = opts || {};
  const P = PRESETS[opts.preset] || PRESETS.form;
  const g = async function(event, context){
    event = event || {};
    const m = s(event.httpMethod).toUpperCase();
    if (m === 'OPTIONS') return handler(event, context);
    if (m !== 'GET' && m !== 'HEAD') event = plainWords(name, event, opts);
    let st = null; try { st = await MG.settings(); } catch (e) { st = null; }
    if (!st || !st.on) return MG.within('public', () => handler(event, context), event);
    const ip = ipOf(event), fp = fpOf(event, ip), write = m !== 'GET' && m !== 'HEAD';
    if (!ip) return MG.within('public', () => handler(event, context), event);   /* a call from another GrayCo function (no visitor IP) */
    try {
      if (ip && (await MG.isBlocked('ip', ip) || await MG.isBlocked('fp', fp))) return J(429, { ok: false, blocked: true, error: 'Too many requests from this connection. If you are a GrayCo customer or partner, please call the office.' }, { 'Retry-After': '3600' });
    } catch (e) {}
    let body = {}, action = '';
    if (write) {
      const len = (event.body == null ? 0 : String(event.body).length) * (event.isBase64Encoded ? 0.75 : 1);
      const cap = P.upload ? st.pub.uploadMB * 1048576 * 1.4 : st.pub.bodyKB * 1024 * (P === PRESETS.portal ? 16 : 1);
      if (len > cap) { try { await MG.incident('pub-oversize', name, 'Oversized request refused (' + name + ')', 'info'); } catch (e) {} return J(413, { ok: false, error: 'That is too big to send.' }); }
      const pb = parseBody(event);
      if (pb.bad) return J(400, { ok: false, error: 'Bad request.' });
      body = pb.body || {}; action = s(body.action || body.op || (event.queryStringParameters || {}).action);
      if (honey(event, body)) {
        try { await MG.block('fp', fp, 'Bot filled the hidden form field (' + name + ')', 'device on ' + name); await MG.incident('bot', name, 'Bot caught by the hidden form field (' + name + ')', 'medium'); } catch (e) {}
        return J(200, { ok: true });
      }
      if (P.signup && /sign|su-|register|join|apply|start/i.test(action) && emailsIn(body).some(disposable)) return J(400, { ok: false, error: 'Please use a permanent e-mail address (temporary inboxes are not accepted).' });
      try {
        const lim = st.pub, af = hdr(event, 'authorization') ? 5 : 1;   /* a signed-in person (staff at the office share one IP): 5× room, still a limit */
        const nMin = await MG.D.hit('pm:' + name + ':' + MG.h(fp), 60), nHour = await MG.D.hit('ph:' + name + ':' + MG.h(ip), 3600);
        /* patch NIGHTAPPR (owner: "Normal busy use is slowed first, and blocked only on clear abuse."): over the minute OR the hour
           limit → slowed (429 + Retry-After); blocked until an Admin reviews only at clear abuse — 3× the minute limit or 5× the hour
           limit (uploads, e.g. a sub sending hundreds of photos from one phone: 4× more room again before any block). */
        const U = P.upload ? 4 : 1, minCap = lim.perIpMin * P.min * af, hourCap = lim.perIpHour * P.hour * af;
        if (nMin > minCap * 3 * U || nHour > hourCap * 5 * U) {
          await MG.block('ip', ip, 'Too many requests to ' + name + ' (' + (nMin > minCap * 3 * U ? nMin + ' a minute' : nHour + ' an hour') + ')', 'IP on ' + name);
          await MG.incident('pub-flood', name, 'Request flood on ' + name + ' — the IP is blocked', 'high');
          return J(429, { ok: false, blocked: true, error: 'Too many requests from this connection. Please call the office.' }, { 'Retry-After': '3600' });
        }
        if (nMin > minCap) return J(429, { ok: false, error: 'Please wait a minute and try again.' }, { 'Retry-After': '60' });
        if (nHour > hourCap) { try { await MG.incident('pub-slow', name, 'Busy connection slowed on ' + name + ' (over ' + hourCap + ' an hour — not blocked)', 'info'); } catch (e) {} return J(429, { ok: false, slowed: true, error: 'Lots of activity from this connection — please wait a few minutes and try again.' }, { 'Retry-After': '600' }); }   /* patch NIGHTAPPR: the hour limit slows first */
        if (P.login && LOGIN_ACTIONS.test(action)) {
          const who = emailsIn(body)[0] || low(body.phone || '').replace(/\D/g, '').slice(-10);
          if (who && !P.noLock && await MG.isBlocked('acct', who)) {
            const staff = /@([a-z0-9-]+\.)*grayco-cs\.com$/.test(who);
            return J(423, { ok: false, locked: true, staff: staff, error: staff ? 'Your account is locked after too many wrong tries. Unlock it with a code sent to your GrayCo e-mail at crm.grayco-cs.com/unlock.html, or ask an Admin.' : 'This account is locked after too many wrong tries. Please call the GrayCo office.' });
          }
          event.__gcWho = who;
        }
      } catch (e) {}
    }
    let res;
    try { res = await MG.within('public', () => handler(event, context), event); }
    catch (e) { res = J(500, { ok: false, error: 'Something went wrong — try again.' }); }
    try {
      if (res && res.statusCode >= 500) { const n = await MG.D.hit('pe:' + name, 600); if (n === st.pub.errSpike) await MG.incident('pub-errors', name, 'Server errors spiking on ' + name + ' (' + n + ' in 10 min)', 'medium'); }
      if (write && P.login && LOGIN_ACTIONS.test(action) && failed(res, action)) {
        const who = event.__gcWho;
        if (who) { const n = await MG.D.hit('lf:' + MG.h(who), 3600);
          if (P.noLock) { if (n >= 3) await new Promise(r => setTimeout(r, Math.min(2000, 1000 + (n - 3) * 100))); }   /* patch BIDPATH: slowed by a second or two, never locked */
          else if (n > st.pub.loginFails) await MG.block('acct', who, n + ' wrong sign-in tries in an hour (' + name + ')', who); }
        const ni = await MG.D.hit('lfi:' + MG.h(ip), 3600);
        if (ni > st.pub.ipLoginFails * (P.noLock ? 5 : 1)) {   /* patch BIDPATH: a portal IP is blocked only at clear abuse (5× — an office of subs sharing one connection is never blocked) */ await MG.block('ip', ip, ni + ' wrong sign-ins from one IP in an hour (' + name + ')', 'IP on ' + name); await MG.incident('login-attack', name, 'Password guessing on ' + name + ' — the IP is blocked', 'high'); }
      }
    } catch (e) {}
    return res;
  };
  g.__gcGuard = name;
  return g;
}
module.exports = { wrap, PRESETS, DISPOSABLE, disposable, ipOf, fpOf, honey, failed, parseBody };
