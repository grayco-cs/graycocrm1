// netlify/functions/hire-profile.js — patch WELCOMEPROFILE: the new hire's welcome link (owner 12/10) — _lib/hireprof.js.
//   GET  ?t=<link token>                         → { ok, first, mode: 'set' | 'signin', es }   (no sign-in; a bad / used / run-out
//                                                   link answers only "Ask the office for a new link.")
//   POST { action: 'claim', t, password }         → STEP 1: their own password → { ok, session } (signed in on that phone).
//                                                   Rate limited per link and per internet address.
//   GET  ?me=1            (signed in)            → STEP 2: their own profile fields
//   POST { action: 'save', fields, cards? } (signed in) → STEP 2: saved as them, field by field, stamped
//   GET  ?cards=<user id> (admins and the office, by role) → the cert card pictures
// Nothing is ever texted or e-mailed from here. Never SSN, bank, tax or W-4 — those stay in payroll onboarding.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const HP = require('./_lib/hireprof.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function J(code, body){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }, body: JSON.stringify(body) }; }
function hdr(event, n){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === n); return k ? s(h[k]) : ''; }
function ipOf(event){ return s(hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || 'unknown'); }
const auth = event => (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
exports.handler = async function(event){
  event = event || {};
  const m = s(event.httpMethod).toUpperCase(), q = event.queryStringParameters || {};
  if (m === 'OPTIONS') return J(200, {});
  try {
    if (m === 'GET' && (q.cards || q.me)) {
      const who = await auth(event);
      if (!who || !who.ok) return J(401, { ok: false, error: 'Sign in first.' });
      if (q.me) { const r = await HP.me(who); return J(r.ok ? 200 : 404, r); }
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office opens these.' });
      return J(200, { ok: true, cards: await HP.cards(q.cards) });
    }
    if (m === 'GET') { const r = await HP.open(s(q.t)); return J(r.ok ? 200 : 403, r); }
    if (m === 'POST') {
      if (s(event.body).length > 1500000) return J(413, { ok: false, error: 'Too big — use smaller photos.' });
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }); }
      if (b.action === 'claim') { const r = await HP.claim(s(b.t), { password: b.password, ip: ipOf(event) }); return J(r.ok ? 200 : r.code === 'slow' ? 429 : r.code === 'busy' ? 503 : r.code === 'short' || r.code === 'wrongpw' ? 400 : 403, r); }
      if (b.action === 'save') {
        const who = await auth(event);
        if (!who || !who.ok) return J(401, { ok: false, error: 'Sign in first.' });
        const r = await HP.save(who, b);
        return J(r.ok ? 200 : (r.code === 'bad_fields' ? 400 : r.code === 'busy' ? 503 : 404), r);
      }
      return J(400, { ok: false, error: 'Unknown action.' });
    }
    return J(405, { ok: false, error: 'Method not allowed.' });
  } catch (e) { return J(503, { ok: false, error: 'Could not reach GrayCo just now — try again.' }); }
};
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('hire-profile', exports.handler, { preset: 'form' });
