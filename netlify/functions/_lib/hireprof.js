/* ============================================================================
   GrayCo — 👋 NEW-HIRE WELCOME LINK: first sign-in → profile → app on the phone (patch WELCOMEPROFILE).
   netlify/functions/_lib/hireprof.js

   Owner 12/10: "When you send your first Welcome to GrayCo text to a new hire, have them fill out info about their profile."
   "Can I send the text and the new hire gets the new text?"  "That text also links them to the CRM and logs them in, makes them
   make a password, and shows them how to make it an app on their phone."

   THE TEXT. The staff welcome text (smsalert.welcome — "📱 Send welcome text" on the person's Employees row / profile, admins and
   the office by role) carries ONE extra line while the switch 👋 New-hire welcome link (automations key welcome_profile, OFF by
   default, opt-in) is on: "Finish your profile (2 min): <link>". Same text, same send path, same quiet hours — never an extra text.

   THE LINK (/hire-profile.html#t=<token>). Signed (HMAC), for ONE person (their people-list id), runs out in 7 days, used ONCE
   (the password step), and only the newest works: ↻ Resend makes a new one and the old one stops (nonce in the state below).
   A used / run-out / replaced / bad link says only "Ask the office for a new link" — no name, no account details.
   Tries are rate limited (per link and per internet address).

   STEP 1 — PASSWORD (claim). The link never lets anyone in without a password:
     • no sign-in yet, or one an admin made with a temporary password nobody chose yet (must_change_password)
         → they choose their own (the CRM's rule: 10–72 characters), it is set on THEIR Supabase sign-in, and they are signed in;
     • they already chose a password → the SAFER option: the page asks for that password (the link alone never signs anyone in).
     Role: the one an admin gave them in 🔐 Team access (gc_staff). The link never changes a role. Never an admin: a gc_staff row
     with role admin is refused (Owners sign in the usual way). A person with no gc_staff row gets one ONLY when an ADMIN sent the
     link (role staff, profile from Admin → Employees) — a link the office sent needs an admin to add them in 🔐 Team access first.
     A removed (inactive) person, a Marketing-profile row and a banned sign-in are refused.
   STEP 2 — PROFILE (saved as them: their signed-in token, staffAuth). Only the fields below; never SSN, bank, tax or W-4 (payroll
     onboarding, from the office). Written on their people-list record field by field with a typed stamp per field (_pfAt — the
     PEOPLEKEEP rule); home address, emergency contact and the license expiry are private fields: the database's users guard files
     them into users_private (docs/security-data.sql). Cert card pictures → service-only "gc_hireprof_cards". Languages with
     Spanish → speaksEs 'yes' (the EN / ES buttons show only for them).
   STEP 3 — the page shows how to put GrayCo on the phone (iPhone / Android); Done → the CRM home.
   Not done 3 days after the text → ONE Office To-Do (in the CRM only — never a text). Done → that To-Do is ticked.
   Stores: service-only gc_lead_inbox_kv "gc_hireprof" { <user id>: { n, exp, sentAt, by, byAdmin, usedAt, pend, doneAt, reminded } },
   "gc_hireprof_tries" (hashed keys only).
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_hireprof', CARDS_KEY = 'gc_hireprof_cards', TRIES_KEY = 'gc_hireprof_tries', AUTO_KEY = 'welcome_profile';
const DAY = 86400e3, HOUR = 3600e3, LINK_DAYS = 7, REMIND_DAYS = 3, PEND_MS = 30 * 60e3, TRIES_LINK = 8, TRIES_IP = 20;
const PW_MIN = 10, PW_MAX = 72;   /* the CRM's own rule (💎 → Change my password, Team access starting password) */
const SHIRTS = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
/* field → [kind, max] ; PRIV = filed into users_private by the database */
const PUB = { aka: ['text', 40], phone: ['phone'], personalEmail: ['email'], shirtSize: ['shirt'], bootSize: ['text', 6], vehicle: ['text', 60],
  vehiclePlate: ['text', 12], certs: ['text', 300], hasDL: ['yesno'], languages: ['text', 120], ppeNeeds: ['text', 240], photo: ['photo'] };
const PRIV = { address: ['text', 120], city: ['text', 60], state: ['text', 20], zip: ['zip'], emergName: ['text', 80], emergPhone: ['phone'],
  emergRelation: ['text', 40], licExp: ['date'] };
const ASK = 'Ask the office for a new link.';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function env(k){ return s(process.env[k]); }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function b64u(b){ return Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(t){ try { return Buffer.from(s(t).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch (e) { return ''; } }
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svcKey(){ return env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'); }
function svcH(x){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, x || {}); }
/* the PUBLIC anon key (it is already in index.html — not a secret) */
function anonKey(){ return env('SUPABASE_ANON_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls'; }

/* ── dependencies (tests swap these) ── */
function L(){ return require('../bid-inbox.js')._lib; }
function core(){ return require('../portal.js')._core; }
async function jfetch(url, o){ const r = await fetch(url, o); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { ok: r.ok, status: r.status, j }; }
const _D = {
  now: () => Date.now(),
  kvGet: k => L().kvGet(k),
  kvCas: (k, f) => L().kvCas(k, f),
  users: async () => { try { return arr((await core().kvRead(['users'])).users); } catch (e) { return []; } },
  priv: async () => { try { return obj((await core().kvRead(['users_private'])).users_private); } catch (e) { return {}; } },
  updateRecs: (k, f) => require('./terminate.js')._t.updateRecs(k, f),
  todoAdd: async item => { const has = l => l.some(t => t && s(t.id) === item.id); const r = await core().kvListUpdate('gc_office_tasks', l => has(l) ? null : { list: l.concat([item]), check: has }); return !!(r && r.ok && !r.unchanged); },
  todoTick: async (id, why) => { const at = new Date(_D.now()).toISOString(); try { await core().kvListUpdate('gc_office_tasks', l => { const t = l.find(x => x && s(x.id) === id && !x.done); if (!t) return null; Object.assign(t, { done: true, doneAt: at, autoDone: true, doneNote: why, updatedAt: at }); return { list: l, check: l2 => !l2.some(x => x && s(x.id) === id && !x.done) }; }); } catch (e) {} },
  isOn: async () => { try { return await require('./automations.js').isOn(AUTO_KEY); } catch (e) { return false; } },
  /* sign-ins (Supabase Auth admin, service key) and the staff list (gc_staff) — the same calls staff-admin.js makes */
  staffRow: async email => { const r = await jfetch(sbUrl() + '/rest/v1/gc_staff?select=*&email=eq.' + encodeURIComponent(email), { headers: svcH() }); return r.ok && Array.isArray(r.j) ? (r.j[0] || null) : undefined; },
  staffAdd: async row => { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?on_conflict=email', { method: 'POST', headers: svcH({ Prefer: 'resolution=ignore-duplicates,return=minimal' }), body: JSON.stringify(row) }); return r.ok; },
  authFind: async email => { for (let p = 1; p <= 20; p++) { const r = await jfetch(sbUrl() + '/auth/v1/admin/users?page=' + p + '&per_page=200', { headers: svcH() }); if (!r.ok) return undefined; const l = Array.isArray(r.j) ? r.j : ((r.j && r.j.users) || []); const hit = l.find(u => low(u.email) === email); if (hit) return hit; if (l.length < 200) return null; } return null; },
  authCreate: async (email, pw, name) => { const r = await jfetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: svcH(), body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { name }, app_metadata: { must_change_password: false, must_change_password_at: null } }) }); return r.ok; },
  authSet: async (id, patch) => { const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'PUT', headers: svcH(), body: JSON.stringify(patch) }); return r.ok; },
  grant: async (email, pw) => { const r = await jfetch(sbUrl() + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: anonKey(), 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }) }); return r.ok && r.j && r.j.access_token ? r.j : null; }
};

function secret(){ return env('HIREPROF_SECRET') || crypto.createHash('sha256').update('gc-hireprof|' + (svcKey() || 'dev')).digest('hex'); }
function sig(p){ return b64u(crypto.createHmac('sha256', secret()).update(p).digest()).slice(0, 22); }
function hk(kind, v){ return kind + ':' + crypto.createHmac('sha256', 'gc-hireprof-tries|' + secret()).update(s(v)).digest('hex').slice(0, 24); }
/* token = base64url("<id>|<exp base36>|<nonce>") + "." + signature */
function sign(id, exp, n){ const p = b64u(s(id) + '|' + Math.floor(exp).toString(36) + '|' + s(n)); return p + '.' + sig(p); }
function parse(t){
  const m = /^([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{22})$/.exec(s(t)); if (!m) return null;
  const want = sig(m[1]); if (!crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) return null;
  const f = unb64u(m[1]).split('|'); if (f.length !== 3 || !f[0] || !f[2]) return null;
  return { id: f[0], exp: parseInt(f[1], 36), n: f[2] };
}
function site(){ return (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function linkOf(token){ return site() + '/hire-profile.html#t=' + token; }
function line(link){ return 'Finish your profile (2 min): ' + link; }
function userBy(users, key){ key = s(key); const k = low(key); return users.find(u => u && u.deleted !== true && (s(u.id) === key || (k && low(u.email) === k))) || null; }
function firstOf(u){ return s(u && (u.aka || u.name)).split(/\s+/)[0] || ''; }
function es(u){ return low(u && u.speaksEs) === 'yes'; }

/* ① preview / send: a pending link (the preview shows the exact text; "Send now" makes it the person's only live link) */
async function prepare(key){
  const users = await _D.users(), u = userBy(users, key); if (!u || !s(u.id)) return null;
  const id = s(u.id), t = _D.now(); let out = null;
  await _D.kvCas(KEY, v => {
    const st = obj(v), r = Object.assign({}, obj(st[id]));
    let p = obj(r.pend); if (!p.n || p.used || t - Date.parse(p.at || 0) > PEND_MS) p = { n: crypto.randomBytes(6).toString('hex'), at: new Date(t).toISOString(), exp: t + LINK_DAYS * DAY };
    r.pend = p; st[id] = r; out = { id, n: p.n, exp: p.exp, token: sign(id, p.exp, p.n), sentAt: s(r.sentAt), doneAt: s(r.doneAt) || s(u.wpDoneAt) };
    return st;
  });
  if (out) out.link = linkOf(out.token);
  return out;
}
/* ② the text went (or is held for 7 AM): that link is now the ONLY live one (Resend kills the old); ⏳ Waiting on profile */
async function activate(id, n, by, byAdmin){
  id = s(id); const t = _D.now(), at = new Date(t).toISOString(); let ok = false;
  await _D.kvCas(KEY, v => { const st = obj(v), r = Object.assign({}, obj(st[id])), p = obj(r.pend); if (p.n !== n) return undefined;
    Object.assign(r, { n: p.n, exp: p.exp, sentAt: at, by: low(by), byAdmin: !!byAdmin, usedAt: '', reminded: '' }); r.pend = Object.assign({}, p, { used: true }); st[id] = r; ok = true; return st; });
  if (ok) { try { await _D.updateRecs('users', rec => { if (s(rec.id) !== id) return null; return { rec: Object.assign({}, rec, { wpSentAt: at, updatedAt: at, _pfAt: Object.assign({}, obj(rec._pfAt), { wpSentAt: at }) }) }; }); } catch (e) {} }
  return ok;
}
/* the link → { ok, id, r } or { ok:false, code } (bad / expired / replaced / used) — the page says only ASK for every code */
async function check(token){
  const p = parse(token); if (!p) return { ok: false, code: 'bad' };
  if (!(p.exp > _D.now())) return { ok: false, code: 'expired' };
  const r = obj(obj(await _D.kvGet(KEY))[p.id]);
  if (r.n !== p.n) return { ok: false, code: 'replaced' };
  if (r.usedAt) return { ok: false, code: 'used' };
  return { ok: true, id: p.id, exp: p.exp, r };
}
function no(code){ return { ok: false, code, error: ASK }; }

/* rate limit: per link (id) and per internet address — keyed hashes only */
async function tryCount(id, ip){   /* id = '<person id>|<link nonce>' (one link), or '' for a link that is not even ours */
  const t = _D.now(), ks = [id ? hk('id', id) : '', hk('ip', ip || 'unknown')]; let over = false;
  await _D.kvCas(TRIES_KEY, v => { const o = obj(v); Object.keys(o).forEach(k => { o[k] = (Array.isArray(o[k]) ? o[k] : []).filter(x => t - x < HOUR); if (!o[k].length) delete o[k]; });
    over = (!!ks[0] && (o[ks[0]] || []).length >= TRIES_LINK) || (o[ks[1]] || []).length >= TRIES_IP;
    if (!over) ks.filter(Boolean).forEach(k => { o[k] = (o[k] || []).concat([t]); }); return o; }).catch(() => {});
  return !over;
}

/* ③ the page opens the link: first name, whether they choose a password or type theirs, Spanish */
async function open(token){
  const c = await check(token); if (!c.ok) return no(c.code);
  const u = userBy(await _D.users(), c.id); if (!u || !s(u.email)) return no('bad');
  let mode = 'set'; try { const a = await _D.authFind(low(u.email)); if (a && !(a.app_metadata && a.app_metadata.must_change_password) && a.last_sign_in_at) mode = 'signin'; } catch (e) {}
  return { ok: true, first: firstOf(u), mode, es: es(u), exp: new Date(c.exp).toISOString(), pwMin: PW_MIN };
}
/* ④ STEP 1: the password → their own sign-in, signed in now. o = { password, ip } */
async function claim(token, o){
  o = o || {}; const p0 = parse(token);
  if (!(await tryCount(p0 ? p0.id + '|' + p0.n : '', o.ip))) return { ok: false, code: 'slow', error: 'Too many tries — wait an hour, or ask the office.' };
  const c = await check(token); if (!c.ok) return no(c.code);
  const u = userBy(await _D.users(), c.id), email = low(u && u.email); if (!u || !email) return no('bad');
  if (u.active === false || u.departed) return no('off');
  const pw = typeof o.password === 'string' ? o.password : '';
  const row = await _D.staffRow(email); if (row === undefined) return { ok: false, code: 'busy', error: 'Could not reach GrayCo just now — try again.' };
  if (row && low(row.role) === 'admin') return no('owner');              /* never an admin through a link */
  if (row && (row.active === false || low(row.profile) === 'marketing')) return no('off');
  if (!row && !c.r.byAdmin) return no('noaccess');                       /* the office's link: an admin adds them in 🔐 Team access first */
  const a = await _D.authFind(email); if (a === undefined) return { ok: false, code: 'busy', error: 'Could not reach GrayCo just now — try again.' };
  if (a && a.banned_until && Date.parse(a.banned_until) > _D.now()) return no('off');
  const chose = !!(a && !(a.app_metadata && a.app_metadata.must_change_password) && a.last_sign_in_at);
  if (!chose && (pw.length < PW_MIN || pw.length > PW_MAX)) return { ok: false, code: 'short', error: 'Use ' + PW_MIN + ' to ' + PW_MAX + ' characters.' };
  if (!row && !(await _D.staffAdd({ email, name: s(u.name).slice(0, 80), role: 'staff', active: true, added_by: 'welcome link · ' + s(c.r.by) }))) return { ok: false, code: 'busy', error: 'Could not reach GrayCo just now — try again.' };
  if (!chose) {
    const done = a ? await _D.authSet(a.id, { password: pw, ban_duration: 'none', app_metadata: { must_change_password: false, must_change_password_at: null } }) : await _D.authCreate(email, pw, s(u.name));
    if (!done) return { ok: false, code: 'busy', error: 'Could not set the password just now — try again.' };
  }
  const ses = await _D.grant(email, pw);
  if (!ses) return chose ? { ok: false, code: 'wrongpw', error: 'That is not your GrayCo password.' } : { ok: false, code: 'busy', error: 'Could not sign you in just now — try again.' };
  const at = new Date(_D.now()).toISOString();
  await _D.kvCas(KEY, v => { const st = obj(v), r = Object.assign({}, obj(st[c.id])); if (r.n !== c.r.n) return undefined; r.usedAt = at; st[c.id] = r; return st; });
  return { ok: true, mode: chose ? 'signin' : 'set', first: firstOf(u), es: es(u),
    session: { access_token: ses.access_token, refresh_token: ses.refresh_token, expires_in: ses.expires_in, expires_at: ses.expires_at, user: { id: s(ses.user && ses.user.id), email } } };
}

/* ⑤ STEP 2: the profile, as the signed-in person (who = staffAuth) */
function recOf(users, who){ return userBy(users, low(who && who.email)); }
async function me(who){
  const u = recOf(await _D.users(), who); if (!u) return { ok: false, code: 'norec', error: 'Your people record was not found — ask the office.' };
  const pv = obj((await _D.priv())[s(u.id)]), f = {};
  Object.keys(PUB).forEach(k => { if (u[k] != null && s(u[k]) !== '') f[k] = k === 'phone' ? tidy(u[k]) : u[k]; });
  if (!f.phone) { try { const ph = require('./staffphone.js').of(u); if (ph) f.phone = tidy(ph); } catch (e) {} }
  Object.keys(PRIV).forEach(k => { const v = pv[k] != null ? pv[k] : u[k]; if (v != null && s(v) !== '') f[k] = v; });
  let cards = 0; try { cards = arr(obj(await _D.kvGet(CARDS_KEY))[s(u.id)]).length; } catch (e) {}
  return { ok: true, first: firstOf(u), es: es(u), fields: f, cards, doneAt: s(u.wpDoneAt), shirts: SHIRTS };
}
function clean(kind, max, v){
  if (v == null) return { v: '' };
  if (kind === 'text') return { v: s(v).replace(/\s+/g, ' ').slice(0, max) };
  if (kind === 'phone') { const d = d10(v); if (!d) return { v: '' }; return d.length === 10 ? { v: tidy(d) } : { bad: 'phone' }; }
  if (kind === 'email') { const e = low(v); if (!e) return { v: '' }; return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) && e.length <= 120 ? { v: e } : { bad: 'email' }; }
  if (kind === 'shirt') { const x = s(v).toUpperCase(); return !x || SHIRTS.indexOf(x) > -1 ? { v: x } : { bad: 'shirt' }; }
  if (kind === 'yesno') { const x = low(v); return !x || x === 'yes' || x === 'no' ? { v: x } : { bad: 'yesno' }; }
  if (kind === 'zip') return { v: s(v).replace(/[^\d-]/g, '').slice(0, 10) };
  if (kind === 'date') { const x = s(v); return !x || /^\d{4}-\d{2}-\d{2}$/.test(x) ? { v: x } : { bad: 'date' }; }
  if (kind === 'photo') { const x = s(v); if (!x) return { v: '' }; return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x) && x.length <= 90000 ? { v: x } : { bad: 'photo' }; }
  return { bad: kind };
}
async function save(who, body){
  const users = await _D.users(), u = recOf(users, who); if (!u) return { ok: false, code: 'norec', error: 'Your people record was not found — ask the office.' };
  const id = s(u.id), inF = obj(body && body.fields), pub = {}, priv = {}, refused = [], bad = [];
  Object.keys(inF).forEach(k => {
    const spec = PUB[k] || PRIV[k];
    if (!spec) { refused.push(k); return; }   /* payroll fields (SSN, bank, tax, W-4) and anything unknown never get in */
    const r = clean(spec[0], spec[1], inF[k]); if (r.bad) { bad.push(k); return; }
    (PUB[k] ? pub : priv)[k] = r.v;
  });
  if (bad.length) return { ok: false, code: 'bad_fields', fields: bad, error: 'Please check: ' + bad.join(', ') };
  if (pub.hasDL === 'no') priv.licExp = '';
  if ('languages' in pub && s(pub.languages)) pub.speaksEs = /\b(spanish|español|espanol)\b/i.test(pub.languages) ? 'yes' : 'no';   /* the EN / ES buttons follow this */
  const cardsIn = Array.isArray(body && body.cards) ? body.cards.slice(0, 3) : null;
  if (cardsIn && cardsIn.some(x => !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s(x && x.data)) || s(x.data).length > 400000)) return { ok: false, code: 'bad_fields', fields: ['cards'], error: 'A card picture could not be used — try a smaller photo.' };
  const pv0 = obj((await _D.priv())[id]), at = new Date(_D.now()).toISOString(); let changed = [];
  const w = await _D.updateRecs('users', rec => {
    if (s(rec.id) !== id) return null;
    const pf = Object.assign({}, obj(rec._pfAt)), next = Object.assign({}, rec); changed = [];
    const same = (k, a, b) => ((PUB[k] || PRIV[k] || [])[0] === 'phone' ? d10(a) === d10(b) : s(a) === s(b));
    Object.keys(pub).forEach(k => { if (!same(k, rec[k], pub[k])) { next[k] = pub[k]; pf[k] = at; changed.push(k); } });
    Object.keys(priv).forEach(k => { const was = pv0[k] != null ? pv0[k] : rec[k]; if (!same(k, was, priv[k])) { next[k] = priv[k]; pf[k] = at; changed.push(k); } });
    if (changed.indexOf('phone') > -1) next.phoneAt = at;   /* PHONESAVE's own stamp too */
    if (cardsIn) { next.certCards = cardsIn.length; pf.certCards = at; }
    next.wpDoneAt = at; pf.wpDoneAt = at; next._pfAt = pf; next.updatedAt = at;
    return { rec: next };
  });
  if (!w || !w.ok) return { ok: false, code: 'busy', error: 'Could not save just now — try again.' };
  if (cardsIn) await _D.kvCas(CARDS_KEY, v => { const o = obj(v); o[id] = cardsIn.map(x => ({ name: s(x.name).slice(0, 60) || 'card', data: s(x.data), at })); return o; });
  await _D.kvCas(KEY, v => { const st = obj(v), r = Object.assign({}, obj(st[id])); r.doneAt = at; st[id] = r; return st; });
  try { await _D.todoTick('HIREPROF_' + id, 'Profile finished'); } catch (e) {}
  return { ok: true, saved: changed, refused, doneAt: at, es: pub.speaksEs ? pub.speaksEs === 'yes' : es(u) };
}
/* ⑥ the 5-minute run: not done 3 days after the text → ONE Office To-Do (CRM only) */
async function remindSweep(){
  if (!(await _D.isOn())) return { off: true };
  const t = _D.now(), st = obj(await _D.kvGet(KEY)), users = await _D.users(), due = [];
  Object.keys(st).forEach(id => { const r = obj(st[id]); if (!r.sentAt || r.doneAt || r.reminded) return; if (t - Date.parse(r.sentAt) < REMIND_DAYS * DAY) return;
    const u = userBy(users, id); if (!u || u.active === false || s(u.wpDoneAt) > s(r.sentAt)) return; due.push({ id, u }); });
  let n = 0;
  for (const x of due) {
    const nm = s(x.u.name) || 'A new hire', at = new Date(t).toISOString();
    const ok = await _D.todoAdd({ id: 'HIREPROF_' + x.id, label: '⏳ ' + nm + ' has not finished their GrayCo profile (texted ' + REMIND_DAYS + '+ days ago)', note: 'Remind them in person, or Admin → Employees → their row → ↻ Resend. Payroll papers stay with the office.', addedBy: 'CRM (new-hire profile)', addedAt: at, updatedAt: at, done: false, prio: 'normal', kind: 'hire_profile' });
    await _D.kvCas(KEY, v => { const s2 = obj(v), r = Object.assign({}, obj(s2[x.id])); if (r.reminded) return undefined; r.reminded = at; s2[x.id] = r; return s2; });
    if (ok) n++;
  }
  return { reminded: n };
}
async function cards(id){ return arr(obj(await _D.kvGet(CARDS_KEY))[s(id)]); }

module.exports = { KEY, CARDS_KEY, TRIES_KEY, AUTO_KEY, PUB, PRIV, SHIRTS, LINK_DAYS, REMIND_DAYS, PW_MIN, ASK, sign, parse, check, line, linkOf, prepare, activate, open, claim, me, save, remindSweep, cards, _D };
