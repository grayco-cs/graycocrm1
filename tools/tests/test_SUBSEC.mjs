// test_SUBSEC.mjs <build-dir> — patch SUBSEC (owner 12/10: "Make sure if I take someone out of the portal they are out for good …
// We need security on this bid site and sub portal too.").
// Offline: the REAL server functions (subportal.js = bids.grayco-cs.com, portal-access.js = GrayCo Portal, sub-accounts.js = 🔐 Sub portal
// accounts) on an in-memory Supabase + Resend. Made-up subs on .test domains only; nothing leaves the machine.
//   A. removed (🔐 Sub portal accounts → Delete): refused on BOTH sites with the session they already had; every portal link / session /
//      code / invite ended; the record archived (never purged); the CRM Subs record kept; the plain "Removed — …" line
//   B. removed: login fails (portal password even if the Supabase sign-in survived — the same answer as a wrong password; no portal code)
//   C. removed: the old plan link is dead (no new signed link; links live 1 hour, not 8)
//   D. re-signup with the same e-mail / phone / company: a NEW request flagged "previously removed — <date>", never auto-approved (invite,
//      supplier, confirm); a non-admin approval refused (bid site + ✅ Approvals); an admin approves
//   E. unconfirmed / unapproved: can't message, can't see private jobs / plans / papers
//   F. IDOR: another sub's papers / bid / job refused
//   G. ↩ Restore: admin only (by role); a waiting new sign-up blocks it; restored → signs in again; bid-site deny cuts both sites too
//   H. the pages / config: node_modules not served, uploads type-checked, index.html patch idempotent with no alert / confirm / navy
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'));
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're_test', CUST_QUIET_OFF: '1', PORTAL_BASE_URL: 'https://portal.test', SUB_BID_HOLD_OFF: '1' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'STAFF_EMAILS', 'LEAD_ADMINS', 'SUBPORTAL_NOTIFY', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const sp = (collection, id, data, extra) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now() }, extra || {});

/* ── made-up people ── */
const OWN = 'owner@grayco.test', OFF = 'office@grayco.test', PM = 'pm@grayco.test';
const DUSTY = 'dusty@demointeriors.test', RITA = 'rita@ritapaint.test', OKAY = 'okay@goodsub.test', PEND = 'pend@pendingtile.test', UNC = 'unc@unconfirmed.test';
const FIN = { description: 'We hang and finish drywall on commercial and multifamily jobs, crew of six.', serviceArea: 'Shelby County', trades: ['Drywall'] };
const U = {
  dusty: Object.assign({ id: 'u_dusty', role: 'sub', approved: true, email: DUSTY, name: 'Dusty Demo', company: 'Demo Interiors LLC', phone: '901-555-0188', authUserId: 'auth-dusty', createdAt: '2026-10-01T00:00:00Z' }, FIN),
  rita: Object.assign({ id: 'u_rita', role: 'sub', approved: true, email: RITA, name: 'Rita Demo', company: 'Rita Paint Co', phone: '901-555-0122', authUserId: 'auth-rita', createdAt: '2026-10-02T00:00:00Z' }, FIN, { trades: ['Painting'] }),
  okay: Object.assign({ id: 'u_okay', role: 'sub', approved: true, email: OKAY, name: 'Okay Demo', company: 'Good Sub Co', phone: '901-555-0100', authUserId: 'auth-okay', createdAt: '2026-10-03T00:00:00Z' }, FIN),
  pend: Object.assign({ id: 'u_pend', role: 'sub', approved: false, email: PEND, name: 'Pen Demo', company: 'Pending Tile Co', phone: '901-555-0133', authUserId: 'auth-pend', createdAt: '2026-12-01T00:00:00Z' }, FIN),
  unc: Object.assign({ id: 'u_unc', role: 'sub', approved: false, emailUnverified: true, emailVerify: { hash: 'f'.repeat(64), exp: '2026-12-30T00:00:00Z' }, email: UNC, name: 'Una Demo', company: 'Unconfirmed Co', phone: '901-555-0144', authUserId: 'auth-unc', createdAt: '2026-12-09T00:00:00Z' }, FIN)
};
const AUTH = {}; Object.values(U).forEach(u => { AUTH[u.email] = { id: u.authUserId, pw: 'Good-Pass-1111' }; });
const TOK = { 'tok-owner': OWN, 'tok-office': OFF, 'tok-pm': PM };
const VDUSTY = { id: 'V-DUSTY', isSub: true, name: 'Demo Interiors LLC', company: 'Demo Interiors LLC', email: DUSTY, phone: '901-555-0188', trade: 'Drywall' };
const VOK = { id: 'V-OK', isSub: true, name: 'Good Sub Co', company: 'Good Sub Co', email: OKAY, phone: '901-555-0100', trade: 'Drywall' };
const VRITA = { id: 'V-RITA', isSub: true, name: 'Rita Paint Co', company: 'Rita Paint Co', email: RITA, phone: '901-555-0122', trade: 'Painting' };
const KV = { vendors: [VDUSTY, VOK, VRITA], users: [{ id: 'u2', name: 'Ofelia Office', email: OFF, role: 'Office Manager', active: true }], gc_sub_portal_settings: { deviceCode: 'off' },
  projects: [{ id: 'P-DUSTY', name: 'Sample Kitchen', address: '1 Sample St', status: 'Active', subs: [{ subId: 'V-DUSTY', name: 'Demo Interiors LLC', status: 'Awarded' }] },
    { id: 'P-OTHER', name: 'Other Sample Job', address: '2 Sample St', status: 'Active', subs: [{ subId: 'V-RITA', name: 'Rita Paint Co', status: 'Awarded' }] }] };
const KVAT = {};
const T = { gc_portal_session: [], gc_portal_code: [], gc_portal_lock: [], gc_portal_login: [], gc_sub_device: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_sub_link: [], gc_portal: [],
  gc_staff: [{ email: OWN, name: 'Owen Owner', role: 'admin', active: true }, { email: OFF, name: 'Ofelia Office', role: 'office', active: true }, { email: PM, name: 'Sample PM', role: 'staff', profile: 'pm', active: true }],
  sp_rows: Object.values(U).map(u => sp('users', u.id, u, { user_id: u.id, email: u.email })).concat([
    sp('jobs', 'BJ1', { id: 'BJ1', title: 'Public Sample Bid', status: 'open', visibility: 'public', tradesSought: ['Drywall'], plans: [{ name: 'A1.pdf', subsVisible: true }] }, { job_id: 'BJ1' }),
    sp('plans', 'BJ1', { items: [{ name: 'A1.pdf', type: 'application/pdf', fileRef: 'jobs/BJ1/A1.pdf', subsVisible: true }] }, { job_id: 'BJ1' }),
    sp('jobs', 'BJ2', { id: 'BJ2', title: 'Private Secret Tower', status: 'open', visibility: 'private', tradesSought: ['Drywall'] }, { job_id: 'BJ2' }),
    sp('invites', 'I1', { id: 'I1', jobId: 'BJ2', email: DUSTY, token: 'a'.repeat(32), createdAt: '2026-12-01T00:00:00Z' }, { job_id: 'BJ2', email: DUSTY }),
    sp('invites', 'I2', { id: 'I2', jobId: 'BJ2', email: PEND, token: 'b'.repeat(32), createdAt: '2026-12-01T00:00:00Z' }, { job_id: 'BJ2', email: PEND }),
    sp('subdocs', 'u_rita', [{ id: 'd1', type: 'w9', name: 'RITA-W9-SECRET.pdf', fileRef: 'u/u_rita/w9.pdf' }], { user_id: 'u_rita' }),
    sp('bids', 'B_RITA', { id: 'B_RITA', jobId: 'BJ1', userId: 'u_rita', userEmail: RITA, amount: 4242 }, { job_id: 'BJ1', user_id: 'u_rita' })]) };
let MAIL = []; const SIGNS = [], BANS = [];
const res = (status, body, hd) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => (hd || {})[String(k).toLowerCase()] || null }, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const hget = (hd, k) => String((hd && (hd[k] || hd[k.toLowerCase()])) || '');
let KVN = 0;
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = hget(hd, 'Authorization').replace(/^Bearer\s+/i, ''); const e = TOK[a]; if (!e) return res(401, {}); return res(200, { id: (AUTH[e] || {}).id || 'auth-staff-' + e, email: e }); }
  if (u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body), e = String(b.email).toLowerCase(); if (AUTH[e]) return res(422, { msg: 'already been registered' }); AUTH[e] = { id: 'auth-' + crypto.randomBytes(3).toString('hex'), pw: b.password }; return res(200, { id: AUTH[e].id, email: e }); }
  if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: Object.keys(AUTH).map(e => ({ id: AUTH[e].id, email: e, user_metadata: { portal: 'sub' } })) });
  if (u.pathname.startsWith('/auth/v1/admin/users/')) {
    const id = decodeURIComponent(u.pathname.split('/').pop()); const e = Object.keys(AUTH).find(k => AUTH[k].id === id);
    if (m === 'DELETE') { if (e) delete AUTH[e]; return res(200, {}); }
    if (m === 'PUT') { BANS.push({ id, body: JSON.parse(init.body || '{}') }); return res(200, { id }); }
    return e ? res(200, { id, email: e }) : res(404, {});
  }
  if (u.pathname === '/auth/v1/admin/generate_link') return res(200, { action_link: 'https://sb.test/verify?type=recovery' });
  if (u.pathname === '/auth/v1/token') { const b = JSON.parse(init.body), a = AUTH[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return res(400, { error: 'invalid_grant' }); const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = String(b.email).toLowerCase(); return res(200, { access_token: tok, user: { id: a.id, email: String(b.email).toLowerCase() } }); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = q.get('key') || '', pref = hget(hd, 'Prefer');
    if (m === 'POST') { const b = JSON.parse(init.body), out = []; (Array.isArray(b) ? b : [b]).forEach(x => { if (/ignore-duplicates/.test(pref) && KV[x.key] !== undefined) return; KV[x.key] = x.value; KVAT[x.key] = (x.updated_at || now()) + '#' + (++KVN); out.push({ key: x.key, value: x.value, updated_at: KVAT[x.key] }); }); return res(201, /representation/.test(pref) ? out : null); }
    if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), at = dv(q.get('updated_at') || '').replace(/^eq\./, ''); if (KV[key] === undefined || (q.get('updated_at') && KVAT[key] !== at)) return res(200, []); const b = JSON.parse(init.body); KV[key] = b.value; KVAT[key] = (b.updated_at || now()) + '#' + (++KVN); return res(200, [{ key, value: b.value, updated_at: KVAT[key] }]); }
    const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: JSON.parse(JSON.stringify(KV[x])), updated_at: KVAT[x] || 'T0' })));
  }
  let mm;
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) { const b = JSON.parse(init.body); SIGNS.push(b.expiresIn); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/' + mm[1] + '/' + p + '?token=t' }))); }
  if (/^\/storage\/v1\/object\/upload\/sign\//.test(u.pathname)) return res(200, { url: '/object/upload/sign/x?token=up' });
  /* patch PLANDL: file-url first reads the file's first 16 bytes (a missing / empty file → 410) — the store has the plan PDF */
  if (m === 'GET' && /^\/storage\/v1\/object\/(?!sign\/|upload\/)/.test(u.pathname)) { const pdf = Buffer.from('%PDF-1.4\n%demo plan'); return Object.assign(res(206, '', { 'content-type': 'application/pdf', 'content-range': 'bytes 0-15/2048' }), { arrayBuffer: async () => pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + 16) }); }
  if (u.pathname.startsWith('/storage/v1/')) return res(200, []);
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body), oc = q.get('on_conflict'); (Array.isArray(b) ? b : [b]).forEach(r => { const i = oc ? tb.findIndex(x => x[oc] === r[oc]) : (r.key ? tb.findIndex(x => x.key === r.key) : -1); if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, JSON.parse(JSON.stringify(rows)));
  }
  return res(404, {});
};
const PA = require(FN + '/portal-access.js');
const SPF = require(FN + '/subportal.js');
const SA = require(FN + '/sub-accounts.js');
const GONE = require(FN + '/_lib/subgone.js');
let IPN = 0; const ipNext = () => '10.9.' + (IPN++ % 250) + '.' + (1 + (IPN >> 8) % 200);
const call = async (fn, body, headers) => { try { PA._core._reset(); } catch (e) {} GONE.reset(); const r = await fn.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': ipNext() }, headers || {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, b: j }; };
const tokFor = e => { const t = 'tok-' + sha(e).slice(0, 10); TOK[t] = e; return t; };
const bid = (tok, action, body) => call(SPF, Object.assign({ action }, body || {}), { authorization: 'Bearer ' + tok, origin: 'https://bids.test' });
const staff = (tok, action, body) => call(SA, Object.assign({ action }, body || {}), { authorization: 'Bearer ' + tok });
const portal = (sess, action, body) => call(PA, Object.assign({ action }, body || {}), { 'x-portal-session': sess });
const pw = (email, password) => call(PA, { action: 'signin-password', email, password: password || 'Good-Pass-1111' });
const prof = e => (T.sp_rows.find(r => r.collection === 'users' && r.email === e) || {}).data;
const row = key => (T.sp_rows.find(r => r.key === key) || {}).data;
const portalSession = (subId, n) => { const tokn = String(n).repeat(43).slice(0, 43), link = 'L' + String(n).repeat(42).slice(0, 42);
  T.gc_sub_link.push({ token: link, sub_id: subId, revoked: false, created_at: now() });
  T.gc_portal_session.push({ id: sha(tokn), kind: 'partner', sub_id: subId, links: [link], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
  return tokn; };
const reg = (email, profile, extra) => call(SPF, Object.assign({ action: 'register', email, password: 'Good-Pass-2222', profile: Object.assign({ description: FIN.description, serviceArea: FIN.serviceArea, trades: ['Drywall'], name: 'Re Signup', company: 'Fresh Co ' + email.split('@')[1], phone: '901-555-07' + String(10 + (IPN % 80)) }, profile || {}) }, extra || {}), { origin: 'https://bids.test' });
const confirmTok = e => { const mm = MAIL.filter(x => (x.to || []).includes(e) && /signup-confirm=/.test(x.html)).slice(-1)[0]; return mm ? decodeURIComponent((/signup-confirm=([A-Za-z0-9_%-]+)/.exec(mm.html) || [])[1] || '') : ''; };

const tD = tokFor(DUSTY), tO = tokFor(OKAY), tP = tokFor(PEND), tU = tokFor(UNC);
const sD = portalSession('V-DUSTY', 1), sO = portalSession('V-OK', 2);

/* ── before: everything works ── */
{
  const a = await bid(tD, 'me'), b = await portal(sD, 'p-home'), c = await bid(tD, 'file-url', { jobId: 'BJ1', fileRef: 'jobs/BJ1/A1.pdf' });
  ok('0 before: the sub is in on the bid site and the GrayCo Portal; a plan link opens', a.st === 200 && b.st === 200 && c.st === 200 && /^https:\/\//.test((c.b.file || {}).url || ''), { a: a.st, b: [b.st, b.b.error], c: [c.st, c.b.error] });
  ok('C1 file links live 1 hour at most (were 8 hours): every link signed so far ≤ 3600 s', SIGNS.length > 0 && SIGNS.every(x => x > 0 && x <= 3600), SIGNS);
}

/* ── A. 🔐 Sub portal accounts → Delete = removed for good ── */
const d0 = await staff('tok-office', 'delete', { id: 'u_dusty', confirm: 'Demo Interiors LLC' });
ok('A0 the office cannot delete (owners only, by role)', d0.st === 403 && !!prof(DUSTY), d0);
const del = await staff('tok-owner', 'delete', { id: 'u_dusty', confirm: 'Demo Interiors LLC' });
ok('A1 the owner deletes → the plain line "Removed — signed out of the bid site and GrayCo Portal; can\'t log back in."', del.st === 200 && del.b.removed === true && del.b.line === "Removed — signed out of the bid site and GrayCo Portal; can't log back in.", del);
{
  const a = await bid(tD, 'me'), l = await bid(tD, 'load', { keys: ['jobs', 'messages', 'bids'] }), sv = await bid(tD, 'save', { key: 'messages', upsert: [{ id: 'M-x', jobId: 'BJ1', text: 'hello', fromUserId: 'u_dusty' }] });
  ok('A2 bid site: the session they already had is refused on every request (me / load / save a message) — 401 with the neutral message', [a, l, sv].every(x => x.st === 401 && /not active/.test(x.b.error || '')), [a, l, sv]);
  const pz = await bid(tD, 'plans-zip', { jobId: 'BJ1' }), up = await bid(tD, 'upload', { name: 'x.pdf', size: 10, type: 'application/pdf' }), mr = await bid(tD, 'matreq', {}), rp = await bid(tD, 'request-plans', { jobId: 'BJ1' });
  ok('A3 bid site: plans download, uploads, material requests, plan requests — all 401', [pz, up, mr, rp].every(x => x.st === 401), [pz.st, up.st, mr.st, rp.st]);
  const h = await portal(sD, 'p-home'), j = await portal(sD, 'p-job', { projectId: 'P-DUSTY' }), ms = await portal(sD, 'p-send', { projectId: 'P-DUSTY', text: 'hi' });
  ok('A4 GrayCo Portal: the session they already had is refused (home / job / message: "not active", no data)', [h, j, ms].every(x => (x.st === 401 || x.st === 403 || x.st === 404) && !x.b.ok && !x.b.jobs && !x.b.job), [h, j, ms]);
  ok('A5 every portal session and link of the CRM sub is revoked, the unused codes expired', T.gc_portal_session.filter(x => x.sub_id === 'V-DUSTY').every(x => x.revoked === true) && T.gc_sub_link.filter(x => x.sub_id === 'V-DUSTY').every(x => x.revoked === true));
  ok('A6 the open invite to their e-mail is archived ("account removed"), not deleted', row('invites/I1') && /account removed/.test(row('invites/I1').archivedWhy || ''));
  const arch = T.sp_rows.filter(r => r.collection === 'acctarch' && r.data && r.data.profileId === 'u_dusty');
  ok('A7 archived, never purged: the profile copy (acctarch) is kept; the CRM Subs record and the bid job stay', arch.length === 1 && KV.vendors.some(v => v.id === 'V-DUSTY') && !!row('jobs/BJ1'), arch.length);
  const e = (KV.gc_sub_removed || { removed: {} }).removed['rm_u_dusty'] || {};
  ok('A8 the removed list keeps who / when / where / why; the portal sign-in-off list has their ids', e.active === true && e.by === OWN && !!e.at && /deleted/.test(e.why) && ((KV.gc_sub_signin_off || {}).ids || {})['V-DUSTY'] && KV.gc_sub_signin_off.ids['V-DUSTY'].removed === true, e);
  const okk = await bid(tO, 'me'), oh = await portal(sO, 'p-home');
  ok('A9 another sub is untouched on both sites', okk.st === 200 && oh.st === 200, [okk.st, oh.st]);
}

/* ── B. login fails ── */
{
  AUTH[DUSTY] = { id: 'auth-dusty', pw: 'Good-Pass-1111' };   /* worst case: their Supabase sign-in survived the delete */
  const p = await pw(DUSTY), wrong = await pw(OKAY, 'Wrong-Pass-9999');
  ok('B1 GrayCo Portal password sign-in fails with the same answer as a wrong password (nothing told)', p.st === wrong.st && p.st >= 400 && p.b.error === wrong.b.error && !p.b.session, { p, wrong });
  const t2 = tokFor(DUSTY); const b2 = await bid(t2, 'me');
  ok('B2 bid site: a fresh Supabase sign-in by that account is refused on its first request (401)', b2.st === 401, b2);
  delete AUTH[DUSTY];
  const n0 = T.gc_portal_code.length, m0 = MAIL.length;
  const c = await call(PA, { action: 'signin-start', who: DUSTY });
  ok('B3 GrayCo Portal code sign-in: no code is made or e-mailed for them (the answer looks the same)', T.gc_portal_code.filter(x => x.sub_id === 'V-DUSTY').length === T.gc_portal_code.slice(0, n0).filter(x => x.sub_id === 'V-DUSTY').length && !MAIL.slice(m0).some(x => (x.to || []).includes(DUSTY)), { c, codes: T.gc_portal_code.length - n0 });
  const rs = await call(SPF, { action: 'reset-password', email: DUSTY }, { origin: 'https://bids.test' });
  ok('B4 a password-reset request for them answers the same and sends nothing', rs.st === 200 && !MAIL.slice(m0).some(x => (x.to || []).includes(DUSTY)), rs);
}

/* ── C. the old plan link ── */
{
  const n = SIGNS.length; const c = await bid(tD, 'file-url', { jobId: 'BJ1', fileRef: 'jobs/BJ1/A1.pdf' });
  ok('C2 the plan link they had cannot be renewed: file-url refused, no new link signed', c.st === 401 && SIGNS.length === n, c);
  const src = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
  ok('C3 the bid site signs links for 1 hour (SIGN_SECS = 3600), so a copied link dies within the hour', /const SIGN_SECS = 3600\b/.test(src));
}

/* ── D. re-signup ── */
let fresh;
{
  const r = await reg(DUSTY, { company: 'Demo Interiors LLC', phone: '(901) 555-0188' });
  fresh = prof(DUSTY);
  ok('D1 a sign-up with the same e-mail / phone / company is a NEW request flagged "previously removed — <date>", not approved', r.st === 200 && fresh && fresh.id !== 'u_dusty' && fresh.approved === false && fresh.prevRemoved && /^2026-/.test(fresh.prevRemoved.at) && fresh.prevRemoved.match.includes('e-mail'), { r, fresh });
  ok('D2 … the office e-mail about it says "Previously removed"', MAIL.some(x => /Previously removed/.test(x.html || '')) || !MAIL.some(x => /Approve new sub|New supplier|Check new sub/.test(x.subject)));
  const me1 = await bid(tokFor(DUSTY), 'load', { keys: ['jobs'] });
  ok('D3 the new account sees no private job while it waits', JSON.stringify(me1.b).indexOf('Private Secret Tower') < 0, me1.st);
  T.sp_rows.push(sp('invites', 'I9', { id: 'I9', jobId: 'BJ2', email: 'dusty2@demointeriors.test', token: 'c'.repeat(32), createdAt: now() }, { job_id: 'BJ2', email: 'dusty2@demointeriors.test' }));
  const r2 = await reg('dusty2@demointeriors.test', { company: 'Demo Interiors LLC', phone: '901-555-0188' }, { invite: 'c'.repeat(32), job: 'BJ2', force: true });
  const p2 = prof('dusty2@demointeriors.test');
  ok('D4 the invite-link path does not auto-approve someone removed before (same company + phone)', r2.st === 200 && p2 && p2.approved === false && !p2.approvedAuto && p2.prevRemoved && p2.prevRemoved.match.length >= 1, { r2: r2.b, p2 });
  const r3 = await reg('dusty3@demointeriors.test', { company: 'Demo Interiors LLC', phone: '901-555-0188', acctType: 'supplier', trades: ['Drywall materials'] });
  const p3 = prof('dusty3@demointeriors.test');
  ok('D5 the supplier path does not auto-approve either', r3.st === 200 && p3 && p3.approved === false && !!p3.prevRemoved, { r3: r3.b, p3 });
  const ct = confirmTok(DUSTY); const cf = await call(SPF, { action: 'signup-confirm', token: ct }, { origin: 'https://bids.test' });
  ok('D6 confirming the e-mail does not approve it', !!ct && cf.st === 200 && prof(DUSTY).approved === false, { cf, ct: !!ct });
  const pmA = await bid('tok-pm', 'save', { key: 'users', upsert: [Object.assign({}, prof(DUSTY), { approved: true })], del: [] });
  ok('D7 bid site: a staff member who is not an admin cannot approve it (403, says why)', pmA.st === 403 && /removed before/.test(pmA.b.error || '') && prof(DUSTY).approved === false, pmA);
  const ofA = await call(PA, { action: 's-bids-approve', id: fresh.id }, { authorization: 'Bearer tok-office' });
  ok('D8 ✅ Approvals: the office cannot approve it (403)', ofA.st === 403 && prof(DUSTY).approved === false, ofA);
}

/* ── E. unconfirmed / unapproved ── */
{
  const u1 = await bid(tU, 'me'), u2 = await bid(tU, 'save', { key: 'messages', upsert: [{ id: 'M-u', jobId: 'BJ1', text: 'hi' }] });
  ok('E1 unconfirmed e-mail: nothing (403) — no messages, no jobs', u1.st === 403 && u2.st === 403, [u1, u2]);
  const p1 = await bid(tP, 'save', { key: 'messages', upsert: [{ id: 'M-p', jobId: 'BJ2', text: 'hello GrayCo', fromUserId: 'u_pend' }], del: [] });
  ok('E2 confirmed but not approved: cannot send a message to staff (403), nothing stored', p1.st === 403 && !T.sp_rows.some(r => r.collection === 'messages'), p1);
  const l = await bid(tP, 'load', { keys: ['jobs', 'messages', 'bids'] }), l2 = await bid(tP, 'load', { keys: ['subdocs:u_rita'] });
  /* patch PORTALOPEN (owner 12/14): a confirmed sub not approved yet sees the jobs it was invited to and bids like an approved sub;
     approval gates only the award. Messages to GrayCo and other people's papers stay closed. */
  ok('E3 … sees the private job it was invited to (PORTALOPEN), no messages, nobody else\'s papers', l.st === 200 && JSON.stringify(l.b).indexOf('Private Secret Tower') >= 0 && !(l.b.data.messages || []).length && l2.st >= 400 && JSON.stringify(l2.b).indexOf('RITA-W9-SECRET') < 0, { l: l.b, l2 });
  const acts = await Promise.all([['file-url', { jobId: 'BJ2', fileRef: 'x' }], ['plans-zip', { jobId: 'BJ2' }], ['request-plans', { jobId: 'BJ2' }], ['matreq', {}], ['takeoffs', {}], ['bid-parts', { jobId: 'BJ2' }]].map(x => bid(tP, x[0], x[1])));
  ok('E4 … plans, plan requests, material requests, takeoffs: not held for approval (PORTALOPEN); bid parts stay staff-only', acts.every(x => !/waiting for GrayCo to approve/.test((x.b && x.b.error) || '')) && acts[2].st === 200 && acts[5].st === 403, acts.map(x => [x.st, x.b && x.b.error]));
  const sb = await bid(tP, 'save', { key: 'bids', upsert: [{ id: 'B-p', jobId: 'BJ2', amount: 5 }], del: [] });
  ok('E5 … may send a bid (PORTALOPEN): not refused for approval — only the bid form\'s own checks', sb.st !== 403 && !/waiting for GrayCo to approve/.test((sb.b && sb.b.error) || ''), sb);
}

/* ── F. IDOR ── */
{
  const a = await bid(tO, 'load', { keys: ['subdocs:u_rita'] });
  ok('F1 another sub\'s papers (subdocs:<their id>) are never returned', JSON.stringify(a.b).indexOf('RITA-W9-SECRET') < 0, a.b);
  const before = JSON.stringify(row('subdocs/u_rita'));
  const b = await bid(tO, 'save', { key: 'subdocs:u_rita', value: [{ id: 'evil', name: 'mine.pdf' }] });
  ok('F2 writing another sub\'s papers is refused, theirs unchanged', b.st >= 400 && JSON.stringify(row('subdocs/u_rita')) === before, b);
  const c = await bid(tO, 'save', { key: 'bids', upsert: [{ id: 'B_RITA', jobId: 'BJ1', userId: 'u_okay', amount: 1 }], del: ['B_RITA'] });
  ok('F3 another sub\'s bid cannot be overwritten or deleted by id', row('bids/B_RITA') && row('bids/B_RITA').amount === 4242 && row('bids/B_RITA').userId === 'u_rita', { c, b: row('bids/B_RITA') });
  const d = await portal(sO, 'p-job', { projectId: 'P-OTHER' });
  ok('F4 GrayCo Portal: another sub\'s job by id → refused', d.st === 404 || d.st === 403, d);
  const e = await bid(tO, 'file-url', { jobId: 'BJ2', fileRef: 'jobs/BJ2/x.pdf' });
  ok('F5 a private job\'s file by id (not invited) → 404', e.st === 404, e);
  const f = await bid(tO, 'save', { key: 'users', upsert: [Object.assign({}, U.rita, { phone: '000' })], del: [] });
  ok('F6 a sub cannot change another sub\'s profile', prof(RITA).phone === '901-555-0122', { f, p: prof(RITA).phone });
  const g = await bid(tO, 'subprice-hist', { id: 'u_rita' });
  ok('F7 a sub asking for another sub\'s price history gets only their own', g.st !== 200 || JSON.stringify(g.b).indexOf('u_rita') < 0, g);
}

/* ── G. ↩ Restore (admin only) ── */
{
  const rm = await staff('tok-office', 'removed-list', {});
  ok('G1 the office sees the 🚫 Removed list (look only: canRestore false)', rm.st === 200 && rm.b.canRestore === false && rm.b.removed.some(x => x.id === 'rm_u_dusty'), rm);
  const o1 = await staff('tok-office', 'restore', { removedId: 'rm_u_dusty' }), p1 = await staff('tok-pm', 'restore', { removedId: 'rm_u_dusty' });
  ok('G2 the office / a PM cannot restore (403)', o1.st === 403 && p1.st === 403, [o1, p1]);
  const w = await staff('tok-owner', 'restore', { removedId: 'rm_u_dusty' });
  ok('G3 a waiting new sign-up with that e-mail blocks the restore (409: decide that one first)', w.st === 409 && /waiting/.test(w.b.error || ''), w);
  /* Rita: removed on the bid site (an admin's 🗑 delete on Approved subs = saveCollection users del) → then restored by the owner */
  const tR = tokFor(RITA), sR = portalSession('V-RITA', 3);
  const dl = await bid('tok-owner', 'save', { key: 'users', upsert: [], del: ['u_rita'] });
  ok('G4 the bid site\'s own delete cuts both sites too (gone line; bid site + portal refused)', dl.st === 200 && /Removed —/.test(dl.b.goneLine || '') && (await bid(tR, 'me')).st === 401 && (await portal(sR, 'p-home')).st >= 401, dl.b);
  const rs = await staff('tok-owner', 'restore', { removedId: 'rm_u_rita' });
  ok('G5 the owner restores: same profile id back, a new sign-in, a "choose a new password" e-mail', rs.st === 200 && rs.b.restored === true && prof(RITA) && prof(RITA).id === 'u_rita' && !!AUTH[RITA], rs);
  const back = await bid(tokFor(RITA), 'me');
  const ent = (KV.gc_sub_removed.removed['rm_u_rita']);
  ok('G6 restored: signs in again; the removal is kept (inactive) with its history', back.st === 200 && ent.active === false && (ent.history || []).length >= 2, { back: back.st, ent });
  const aw = await bid('tok-owner', 'save', { key: 'users', upsert: [Object.assign({}, prof(DUSTY), { approved: true })], del: [] });
  ok('G7 an admin approves the flagged new sign-up (bid site) → approved; the old removal released', aw.st === 200 && prof(DUSTY).approved === true && KV.gc_sub_removed.removed['rm_u_dusty'].active === false, { aw, p: prof(DUSTY), e: KV.gc_sub_removed.removed['rm_u_dusty'] });
}

/* ── H. the pages / config ── */
{
  const toml = fs.readFileSync(path.join(BUILD, 'netlify.toml'), 'utf8');
  ok('H1 netlify.toml: /node_modules/* (and the lock file / .git / .github) answer 404', ['/node_modules/*', '/package-lock.json', '/.git/*', '/.github/*'].every(f => new RegExp('from = "' + f.replace(/[.*/]/g, '\\$&') + '"\\s*\\n\\s*to = "/404-not-public"\\s*\\n\\s*status = 404').test(toml)));
  const u1 = await bid(tO, 'upload', { name: 'page.html', size: 100, type: 'text/html' }), u2 = await bid(tO, 'upload', { name: 'x.svg', size: 100, type: 'image/svg+xml' }), u3 = await bid(tO, 'upload', { name: 'big.pdf', size: 60 * 1048576, type: 'application/pdf' }), u4 = await bid(tO, 'upload', { name: 'A1.pdf', size: 1000, type: 'application/pdf' });
  ok('H2 uploads: web pages / SVG refused (415), over 50 MB refused (413), a PDF accepted', u1.st === 415 && u2.st === 415 && u3.st === 413 && u4.st === 200, [u1.st, u2.st, u3.st, u4.st]);
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const a = html.indexOf('__GC_PATCH_SUBACCT__'), blk = html.slice(a, html.indexOf('</script>', a));
  const mine = blk.slice(blk.indexOf('__GC_PATCH_SUBSEC__') - 200);
  ok('H3 index.html: 🚫 Removed tab, ↩ Restore, the plain removed line; no alert / confirm, no navy in the new parts', blk.includes("['removed', '🚫 Removed']") && blk.includes("data-sa=\"rsyes\"") && blk.includes("can\\'t log back in") && !/\b(alert|confirm)\s*\(/.test(blk.split('removedHtml')[1] || 'x') && !/#0f2440|navy|#140665/i.test((blk.match(/SSEC_CSS[\s\S]*?;\n/) || [''])[0]), mine.length);
  const tmp = path.join(os.tmpdir(), 'subsec_idx_' + process.pid + '.html');
  fs.writeFileSync(tmp, execFileSync('git', ['-C', BUILD, 'show', 'HEAD:index.html'], { maxBuffer: 1 << 27 }));
  const p1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUBSEC.py'), tmp]).toString(), p2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUBSEC.py'), tmp]).toString();
  const same = fs.readFileSync(tmp, 'utf8') === html; try { fs.unlinkSync(tmp); } catch (e) {}
  ok('H4 tools/patch_SUBSEC.py: applies once, a rerun says "already patched"' + (same ? ', same as the committed page' : ''), /already patched/.test(p2) && (/patched SUBSEC/.test(p1) || /already patched/.test(p1)), [p1, p2]);
  const idxh = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), main = (/assets\/(index-[^"]+\.js)/.exec(idxh) || [])[1];
  const bundle = main ? fs.readFileSync(path.join(BUILD, 'subportal/assets', main), 'utf8') : '';
  ok('H5 the bid site bundle is rebuilt: "⚠ Previously removed" on Pending Approvals, the removed line on Deny; the previous bundle kept', bundle.includes('data-prev-removed') && bundle.includes('signed out of the bid site and GrayCo Portal') && fs.existsSync(path.join(BUILD, 'subportal/assets/index-BF1b0OAY.js')), main);
}

console.log('SUBSEC ' + R.filter(Boolean).length + '/' + R.length);
process.exit(R.every(Boolean) ? 0 : 1);
