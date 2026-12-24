/* ============================================================================
   GrayCo — "📱 Text me a code to reset" for a sub's bid-site password (patch BIDPATH PWTEXT).   netlify/functions/_lib/pwtext.js

   Owner 12/16: "No limit for trying to sign in just let them reset password to their phones on file."
   start(email, ip)  → a 6-digit code by GrayCo text to the phone ALREADY ON FILE for that account (the bid-site profile, else the CRM
                       sub's phone) — the sub never types a number. Answer: { ok, sent: 'text', masked: '…1234' }.
                       No phone on file → the code goes by e-mail instead ({ sent: 'email' }) and staff get a 🔔 "Sub has no phone on file".
   verify(email, code, password) → the new password is set and the sub is signed in (a Supabase session the bid site keeps: stay signed in).
   Quiet protection that never blocks a real sub:
     · at most one text a minute per phone — a second tap inside the minute sends nothing new and the code already sent keeps working
       (the newest code always works: a new code replaces the old one);
     · a per-IP ceiling on code TEXTS (IP_TEXT_HOUR, 20 an hour) against SMS pumping — over it the code goes by e-mail instead (never
       blocked) and staff get a 🔔 once an hour;
     · a code lives 10 minutes; 5 wrong codes end THAT code (tap the button again for a new one — never a lockout).
   Codes and phone numbers are never written to a log; only the code's keyed hash is kept. Codes go at any hour (the sub asked).
   An address with no account gets the same "if this e-mail has an account…" answer (nothing revealed beyond the masked last 4).
   Tests: tools/tests/test_BIDPATH_fn.mjs part C (swap _D).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const CODE_MIN = 10, CODE_TRIES = 5, GAP_MS = 60e3, IP_TEXT_HOUR = 20;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function masked(p){ p = phone10(p); return p.length >= 4 ? '…' + p.slice(-4) : ''; }
function hashOf(id, code){ return crypto.createHmac('sha256', s(process.env.SUPABASE_SERVICE_KEY) || 'gc-pwtext').update('pwtext:' + s(id) + ':' + s(code)).digest('hex'); }
function ipKey(ip){ return crypto.createHash('sha256').update('ip:' + s(ip)).digest('hex').slice(0, 24); }
const NO_ACCT = 'If this e-mail has a GrayCo bid-site account, a code is on its way. No account? Tap "Request Access" to sign up.';
const BAD = 'That code is not right or has run out. Tap "📱 Text me a code" for a new one, or call GrayCo 901-585-0944.';

/* ── dependencies (subportal.js wires the real ones; tests swap them) ── */
const _D = {
  now: function(){ return Date.now(); },
  user: async function(email){ return null; },              /* → the bid-site profile (sp_rows users data) or null */
  save: async function(prof){ return true; },               /* write the profile back */
  crmPhone: async function(prof){ return ''; },             /* the CRM sub's phone for this account, '' if none */
  text: async function(phone, code, o){ return { ok: false, skipped: 'not-set-up' }; },   /* _lib/codetext.js sendCode */
  mailCode: async function(email, code, o){ return false; },
  setPassword: async function(authUserId, pw){ return { ok: false }; },
  signIn: async function(email, pw){ return null; },        /* → Supabase token answer { access_token, refresh_token, expires_in, user } */
  pair: function(list){},                                   /* this e-mail and this mobile are one person (_lib/personwall.js) */
  bell: async function(key, title, sub){ return false; },
  hit: async function(key, winSec){ return 1; }             /* a shared counter (mailguard D.hit) */
};

function usable(p){ return !!p && (p.role === 'sub' || p.role === 'supplier') && !p.blockedSub && p.signinDisabled !== true && !!s(p.authUserId); }

async function start(email, ip, o){
  o = o || {}; email = low(email);
  if (!okEmail(email)) return { ok: false, error: 'Type the e-mail you signed up with first.' };
  const prof = await _D.user(email);
  if (!usable(prof)) return { ok: true, sent: 'none', message: NO_ACCT };
  let phone = phone10(prof.phone); if (phone.length !== 10) { try { phone = phone10(await _D.crmPhone(prof)); } catch (e) { phone = ''; } }
  _D.pair([email, phone]);
  const t = _D.now(), cur = prof.pwText || {}, es = prof.lang === 'es';
  /* one text a minute per phone: the code already sent keeps working */
  if (phone.length === 10 && s(cur.via) === 'text' && s(cur.phoneTail) === phone.slice(-4) && t - (Date.parse(s(cur.sentAt)) || 0) < GAP_MS && Date.parse(s(cur.exp)) > t) {
    return { ok: true, sent: 'text', masked: masked(phone), again: Math.ceil((GAP_MS - (t - Date.parse(cur.sentAt))) / 1000), message: 'We just texted a code to ' + masked(phone) + ' — type it below.' };
  }
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  let via = 'email', why = '';
  if (phone.length === 10) {
    const n = await _D.hit('pwtxt-ip:' + ipKey(ip), 3600);
    if (n > IP_TEXT_HOUR) {
      why = 'ip';
      if (n === IP_TEXT_HOUR + 1) { try { await _D.bell('pwtxt-ip:' + ipKey(ip), '🔔 Many reset texts from one connection', IP_TEXT_HOUR + ' sign-in code texts from one internet connection in an hour — codes from it now go by e-mail (possible text-pumping). Nobody is locked out.'); } catch (e) {} }
    } else {
      let r = null; try { r = await _D.text(phone, code, { lang: prof.lang, what: 'reset', min: CODE_MIN }); } catch (e) { r = null; }
      if (r && r.ok) via = 'text'; else why = s(r && r.skipped) || 'send-failed';
    }
  } else {
    why = 'no-phone';
    try { await _D.bell('pwtxt-nophone:' + s(prof.id), '🔔 Sub has no phone on file', (s(prof.company) || s(prof.name) || 'A sub') + ' asked for a password-reset text but has no phone on file — the code went by e-mail. Add their cell in the CRM (🔨 Subs).'); } catch (e) {}
  }
  if (via !== 'text') {
    let ok = false; try { ok = !!(await _D.mailCode(email, code, { lang: prof.lang, min: CODE_MIN })); } catch (e) { ok = false; }
    if (!ok) return { ok: false, error: es ? 'No pudimos enviar el código. Llame a GrayCo 901-585-0944.' : 'We could not send a code just now. Call GrayCo 901-585-0944.' };
  }
  await _D.save(Object.assign({}, prof, { pwText: { hash: hashOf(prof.id, code), exp: new Date(t + CODE_MIN * 60e3).toISOString(), tries: 0, sentAt: new Date(t).toISOString(), via: via, phoneTail: via === 'text' ? phone.slice(-4) : '' } }));
  if (via === 'text') return { ok: true, sent: 'text', masked: masked(phone), message: 'We texted a 6-digit code to ' + masked(phone) + '. It works for ' + CODE_MIN + ' minutes.' };
  return { ok: true, sent: 'email', why: why === 'no-phone' ? 'no-phone' : why === 'ip' ? 'busy' : 'text-failed',
    message: (why === 'no-phone' ? 'There is no phone on file for this account, so we e-mailed the code to ' : 'We e-mailed the code to ') + email + '. It works for ' + CODE_MIN + ' minutes.' };
}

async function verify(email, code, password){
  email = low(email); code = s(code).replace(/\s+/g, '');
  if (!okEmail(email) || !/^\d{6}$/.test(code)) return { ok: false, error: BAD };
  if (s(password).length < 8) return { ok: false, error: 'Pick a new password of at least 8 characters.' };
  const prof = await _D.user(email), v = prof && prof.pwText;
  if (!usable(prof) || !v || s(v.hash).length !== 64 || !(Date.parse(s(v.exp)) > _D.now()) || (Number(v.tries) || 0) >= CODE_TRIES) return { ok: false, error: BAD };
  const h = hashOf(prof.id, code);
  if (!crypto.timingSafeEqual(Buffer.from(s(v.hash)), Buffer.from(h))) { await _D.save(Object.assign({}, prof, { pwText: Object.assign({}, v, { tries: (Number(v.tries) || 0) + 1 }) })); return { ok: false, error: BAD }; }
  const next = Object.assign({}, prof, { pwResetAt: new Date(_D.now()).toISOString(), pwResetVia: v.via === 'text' ? 'text-code' : 'email-code' }); delete next.pwText;
  await _D.save(next);   /* the code is used up first — it never works twice */
  const sp = await _D.setPassword(prof.authUserId, s(password));
  if (!sp || !sp.ok) return { ok: false, error: s(sp && sp.error) || 'The new password could not be saved. Call GrayCo 901-585-0944.' };
  const sess = await _D.signIn(email, s(password));
  if (!sess || !sess.access_token) return { ok: true, signedIn: false, message: 'Your new password is saved — sign in with it now.' };
  return { ok: true, signedIn: true, session: { access_token: sess.access_token, refresh_token: sess.refresh_token, expires_in: sess.expires_in, expires_at: sess.expires_at, user: { id: s(sess.user && sess.user.id), email: email } } };
}
module.exports = { start, verify, masked, CODE_MIN, CODE_TRIES, GAP_MS, IP_TEXT_HOUR, _D };
