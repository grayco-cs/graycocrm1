// test_STAYSIGNEDIN.mjs <build-dir> [shot-dir] — patch STAYSIGNEDIN in the browser (Chromium, offline: every request is answered here;
// the REAL portal-access.js / staykeep.js handlers run in this process on a mocked Supabase; made-up people only).
// The browser's clock and the server's clock are moved together (Playwright clock + a shifted Date here).
//   A. portal.grayco-cs.com (portal.html): a customer signed in once
//      A1 signed in; 45 days later reload → still signed in; 200 days later → still signed in
//      A2 a new version (the build number in the page changed) → still signed in
//      A3 the job list answered 429 (busy) once → "Reconnecting…", NOT signed out, then in (base: signed out)
//      A4 the browser erased its storage (what iPhone Safari does after 7 days away) → reload → signed in again from the backup
//      A5 Sign out → the sign-in; storage erased again + reload → still signed out (the backup went with the sign-out)
//   B. crm.grayco-cs.com (index.html) — salaried staff stay signed in; hourly staff exactly as before
//      B1 salaried PM signs in → the page sent its sign-in to staykeep → long
//      B2 45 days / 200 days later, reload → still signed in (renewed silently)
//      B3 a new version (build number bumped) → still signed in
//      B4 a database read answered 401 → renewed silently and sent again → 200, no sign-in screen
//      B5 the browser erased its storage → reload → signed in again from the backup, no sign-in screen
//      B6 Sign out → the sign-in; storage erased + reload → still the sign-in (the backup is gone)
//      B7 hourly crew member: not long; a 401 comes back as 401 (no resend — today's behavior); storage erased → the sign-in screen
//   C. bids.grayco-cs.com (staykeep-bids.js before the app's bundle): C1 a new sign-in is backed up; C2 storage erased → restored;
//      C3 Log Out → backup gone, stays signed out
//   B8 no alert / confirm / prompt; no page errors
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1', PORTAL_BASE_URL: 'https://portal.test', SITE_ORIGIN: 'http://app.local' });
['RESEND_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].forEach(k => delete process.env[k]);
const H = await import(pathToFileURL(HARNESS).href);
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const DAY = 864e5;

/* ── one clock for the server side (the browser's is set with Playwright's clock) ── */
const RealDate = Date; let SHIFT = 0;
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + SHIFT); } static now(){ return RealDate.now() + SHIFT; } }
global.Date = FakeDate;
const iso = () => new Date().toISOString();

/* ── the server side's Supabase (portal tables + the CRM people; sign-in tokens in the harness's shape) ── */
const T = { gc_portal_session: [], gc_portal: [], gc_portal_login: [], gc_sub_link: [], gc_portal_code: [], gc_portal_lock: [], gc_sub_event: [], gc_portal_msg: [], gc_sub_device: [], gc_sub_portal: [], sp_rows: [] };
const KV = { projects: [{ id: 'P1', name: 'Sample Kitchen', client: 'Pat Sample', clientEmail: 'pat@sample.test', address: '1 Sample St', status: 'Active', pm: 'Demo PM' }], customers: [], vendors: [] };
const REVOKED = new Set(), ENDED = new Set(), USED_AT = new Map(); let TN = 100000; const ISSUED = [];
const emailOf = t => { const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(String(t || '').replace(/^r-/, '')); return m ? (Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === m[1]) || '') : ''; };
function mint(email){
  const a = H.ACCOUNTS[email], t = 'utok-' + a.id + '-' + (++TN); ISSUED.push(t);
  return { access_token: t, refresh_token: 'r-' + t, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'auth-' + a.id, email } };
}
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  const bearer = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') { const e = !REVOKED.has(bearer) && emailOf(bearer); return e ? res(200, { id: 'auth-' + H.ACCOUNTS[e].id, email: e }) : res(401, { msg: 'invalid JWT' }); }
  if (u.pathname === '/auth/v1/token') {
    const b = JSON.parse(init.body || '{}');
    if (q.get('grant_type') !== 'refresh_token') return res(400, { error: 'invalid_grant' });
    const e = emailOf(b.refresh_token);
    if (!e || ENDED.has(b.refresh_token)) return res(400, { error_code: 'session_not_found', msg: 'Session not found' });
    if (REVOKED.has(b.refresh_token)) return res(400, { error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' });
    REVOKED.add(b.refresh_token); return res(200, mint(e));
  }
  if (u.pathname === '/auth/v1/logout') { ENDED.add(bearer); ENDED.add('r-' + bearer); return res(204, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const em = dv(q.get('email') || '').replace(/^eq\./, ''); const a = H.ACCOUNTS[em]; return res(200, a ? [{ email: em, active: true, role: a.role, profile: '' }] : []); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m !== 'GET') return res(201, null);
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.map(x => ({ key: x, value: KV[x] !== undefined ? KV[x] : H.cget(x) })).filter(x => x.value !== undefined).map(x => Object.assign(x, { updated_at: 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.id ? tb.findIndex(x => x.id === r.id) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: iso() }, r)); }); return res(201, Array.isArray(b) ? b : [b]); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  return res(404, {});
};

/* ── the real handlers behind the page, with a cookie jar like a browser's (the HttpOnly backup stays here; the page's
      plain "_on" flag is put in the browser so document.cookie sees it) ── */
const PA = require(build + '/netlify/functions/portal-access.js');
const SKF = require(build + '/netlify/functions/staykeep.js');
let NET = 1;
function wireFns(A, jar, stats){
  return A.ctx.route(/\/\.netlify\/functions\/(portal-access|staykeep)(\?|$)/, async r => {
    const rq = r.request(), name = /functions\/([a-z-]+)/.exec(rq.url())[1];
    const hd = Object.assign({}, rq.headers(), { origin: 'http://app.local', 'x-nf-client-connection-ip': '10.7.' + (NET++ % 250) + '.1' });
    const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) hd.cookie = ck; else delete hd.cookie;
    let body = {}; try { body = JSON.parse(rq.postData() || '{}'); } catch (e) {}
    stats.push(name + ':' + (body.action || ''));
    if (stats.fault && stats.fault(name, body)) return r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Too many tries. Wait a few minutes.' }) });
    const out = await (name === 'staykeep' ? SKF : PA).handler({ httpMethod: rq.method(), headers: hd, body: rq.postData() || '' });
    if (process.env.DEBUG_SSI && name === 'staykeep') console.log('DEBUG staykeep', body.action, out.statusCode, out.body, JSON.stringify(hd).slice(0, 300));
    const sc = (out.multiValueHeaders && out.multiValueHeaders['Set-Cookie']) || [];
    for (const c of sc) {
      const mm = /^([^=]+)=([^;]*)/.exec(c); if (!mm) continue;
      const gone = /Max-Age=0/.test(c) || mm[2] === '';
      if (/HttpOnly/.test(c)) { if (gone) delete jar[mm[1]]; else jar[mm[1]] = mm[2]; }
      else if (gone) await A.ctx.clearCookies({ name: mm[1] });
      else await A.ctx.addCookies([{ name: mm[1], value: mm[2], url: 'http://app.local/' }]);
    }
    return r.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body });
  });
}
async function wipeStorage(A){   /* what iPhone Safari does to a site not opened for 7 days: its storage is gone (HttpOnly server cookies stay) */
  await A.page().goto('about:blank');   /* the site is not open while the browser erases it (an open page would put its copy back) */
  const s = await A.ctx.newCDPSession(A.page());
  await s.send('Storage.clearDataForOrigin', { origin: 'http://app.local', storageTypes: 'local_storage' });
  await s.detach().catch(() => {});
}
const shot = async (A, n) => { if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {}); };
async function setClock(A, days){ SHIFT = days * DAY; await A.page().clock.setSystemTime(new RealDate(RealDate.now() + SHIFT)); }
const CUR_BUILD = (fs.readFileSync(build + '/version.txt', 'utf8').trim());

/* ═════════════ A. the portal ═════════════ */
const LINK = crypto.randomBytes(32).toString('base64url');
T.gc_portal.push({ token: LINK, project_id: 'P1', revoked: false });
const PS = crypto.randomBytes(32).toString('base64url');   /* made as a fresh password sign-in would make it (a year) */
T.gc_portal_session.push({ id: sha(PS), kind: 'customer', ident: 'x', sub_id: null, links: [LINK], created_at: iso(), expires_at: new Date(Date.now() + 365 * DAY).toISOString(), revoked: false });
H.resetCloud();
const A = process.env.ONLY_B ? null : await H.computer('portal', { build, mobile: true });
const jarA = {}, statA = [];
if (A) try {
  await A.page().clock.install({ time: new RealDate() });
  await wireFns(A, jarA, statA);
  /* the job itself, as the server answers it: the harness's plain "ok" has no job in it, which the real one always has (it made a page error of its own) */
  await A.ctx.route(/\/\.netlify\/functions\/portal(\?|$)/, r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {} return b.action === 'view' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, customer: { firstName: 'Pat' }, job: { id: 'P1', name: 'Sample Kitchen', address: '1 Sample St', stage: 1, stages: ['Estimate sent', 'Contract signed + scheduled', 'In progress'] } }) }) : r.fallback(); });
  let bumpPortal = false;
  await A.ctx.route(/app\.local\/portal\.html/, async r => { const f = fs.readFileSync(build + '/portal.html', 'utf8'); return r.fulfill({ contentType: 'text/html', body: bumpPortal ? f.replace(/portal-app\.js\?v=[^"']*/g, 'portal-app.js?v=bumped-next').replace('</head>', '<meta name="gc-build" content="next"></head>') : f }); });
  const goP = async () => { await A.page().goto('http://app.local/portal.html', { waitUntil: 'domcontentloaded' }); await sleep(2500); };
  const pst = () => A.ev(() => ({ s: localStorage.getItem('gc_portal_s') || '', signin: !!document.getElementById('signinBox'), rc: !!document.getElementById('reconnectBox'), out: !document.getElementById('signOut').hidden, main: (document.getElementById('main') || {}).textContent || '' }));
  await A.page().goto('http://app.local/portal.html'); await A.ev(s => localStorage.setItem('gc_portal_s', s), PS);
  await goP();
  let s = await pst();
  ok(s.s === PS && !s.signin, 'A1 the customer is signed in (session on this device)', s);
  ok(statA.includes('portal-access:keep-set'), 'A1 the portal sent its session for the device backup (keep-set, once a week at most)', statA);
  for (const d of [45, 200]) {
    await setClock(A, d); T.gc_portal_session.find(r => r.id === sha(PS)).last_seen_at = new Date(Date.now() - 3600e3).toISOString();
    await goP(); s = await pst();
    ok(s.s === PS && !s.signin && !s.rc, 'A1 ' + d + ' days later, reload → still signed in', s);
  }
  const row = T.gc_portal_session.find(r => r.id === sha(PS));
  ok(Date.parse(row.expires_at) > Date.now() + 360 * DAY, 'A1 … and the server slid it to a year from the last use', row.expires_at);
  bumpPortal = true; await goP(); s = await pst(); bumpPortal = false;
  ok(s.s === PS && !s.signin, 'A2 a new version → still signed in', s);
  let n429 = 1; statA.fault = (name, b) => name === 'portal-access' && b.action === 'c-jobs' && n429-- > 0;
  await goP(); s = await pst();
  ok(s.s === PS && !s.signin && (s.rc || !/not active/i.test(s.main)), 'A3 the job list said 429 (busy) → still signed in ("Reconnecting…"), session kept', s);
  statA.fault = null;
  await shot(A, 'A3_reconnect');
  await wipeStorage(A); await goP(); s = await pst();
  ok(s.s === PS && !s.signin, 'A4 the browser erased its storage → opened again signed in (the device backup)', [s, statA.slice(-6)]);
  await A.ev(() => document.getElementById('signOut').click()); await sleep(2500);
  s = await pst();
  ok(!s.s && s.signin && T.gc_portal_session.find(r => r.id === sha(PS)).revoked === true, 'A5 Sign out → the sign-in, session revoked on the server', s);
  await wipeStorage(A); await goP(); s = await pst();
  ok(!s.s && s.signin && !jarA.gc_pkeep, 'A5 … storage erased again + reload → still signed out (the backup went with the sign-out)', [s, Object.keys(jarA)]);
  await shot(A, 'A5_signedout');
} catch (e) { fail++; console.log('  ✗ FAIL crashed (portal): ' + (e && e.stack || e)); }
const errsA = A ? A.errs.slice() : [], dlgA = A ? A.dialogs.slice() : [];
if (A) await A.close();

/* ═════════════ B. the CRM ═════════════ */
const PM = 'pm@grayco-cs.com', CREW = 'crew@grayco-cs.com';
H.resetCloud(); SHIFT = 0;
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS['wjohnson@grayco-cs.com'].name, email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: H.ACCOUNTS[PM].name, email: PM, role: 'Project Manager', payType: 'salary', active: true },
  { id: 'u3', name: H.ACCOUNTS[CREW].name, email: CREW, role: 'Field', payType: 'hourly', hourlyRate: 21, active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1', name: 'Demo Job', client: 'Sample Client', address: '1 Demo St', pm: H.ACCOUNTS[PM].name, status: 'Active' }]);

async function crm(email, tag){
  const B = await H.computer(tag, { build });
  const jar = {}, stat = [];
  B.jar = jar; B.stat = stat; B.bump = false; B.tok401 = null; B.n401 = 0; B.renew = 0;
  await B.page().clock.install({ time: new RealDate(RealDate.now() + SHIFT) });
  await wireFns(B, jar, stat);
  /* the sign-in service, on the browser's clock (a token minted "now" must not look stale to a page 200 days ahead) */
  await B.ctx.route(/ieeonhpfahmwwecizdut\.supabase\.co\/auth\/v1\/(token|logout)/, async r => {
    const u = new URL(r.request().url()); let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    const ACAO = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (/logout$/.test(u.pathname)) { const t = String(r.request().headers().authorization || '').replace(/^Bearer\s+/i, ''); ENDED.add(t); ENDED.add('r-' + t); return r.fulfill({ status: 204, headers: ACAO, body: '' }); }
    let e = '';
    if (u.searchParams.get('grant_type') === 'password') e = H.ACCOUNTS[String(b.email || '').toLowerCase()] && b.password === 'pw' ? String(b.email).toLowerCase() : '';
    else {
      if (REVOKED.has(b.refresh_token) && !ENDED.has(b.refresh_token) && RealDate.now() - (USED_AT.get(b.refresh_token) || 0) > 10000) {   /* Supabase: a reuse within its 10-second reuse interval is answered; later → "already used" */ B.reused = (B.reused || 0) + 1; if (process.env.DEBUG_SSI) console.log('DEBUG token reused', b.refresh_token, r.request().frame().url()); return r.fulfill({ status: 400, contentType: 'application/json', headers: ACAO, body: JSON.stringify({ error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' }) }); }
      e = ENDED.has(b.refresh_token) ? '' : emailOf(b.refresh_token); if (e) { if (!REVOKED.has(b.refresh_token)) USED_AT.set(b.refresh_token, RealDate.now()); REVOKED.add(b.refresh_token); B.renew++; }
    }
    if (process.env.DEBUG_SSI) console.log('DEBUG token', r.request().method(), r.request().frame().url(), u.search, b.refresh_token || b.email, '→', e || 'REFUSED', REVOKED.has(b.refresh_token), ENDED.has(b.refresh_token));
    if (!e) return r.fulfill({ status: 400, contentType: 'application/json', headers: ACAO, body: JSON.stringify({ error_code: 'session_not_found', msg: 'Session not found' }) });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: ACAO, body: JSON.stringify(mint(e)) });
  });
  /* B4 / B7: one database read refused with 401 while the token it carried is the one armed */
  await B.ctx.route(/ieeonhpfahmwwecizdut\.supabase\.co\/rest\/v1\/gc_kv\?.*gc_test401/, r => {
    const t = String(r.request().headers().authorization || '').replace(/^Bearer\s+/i, '');
    if (B.tok401 && t === B.tok401) { B.n401++; return r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":"PGRST301","message":"JWT expired"}' }); }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
  });
  await B.ctx.route(/app\.local\/(index\.html)?(\?.*)?$/, async r => {
    if (!B.bump) return r.fallback();
    const f = fs.readFileSync(build + '/index.html', 'utf8').split(CUR_BUILD).join('99.999-2027-01-01-r999');
    return r.fulfill({ contentType: 'text/html', body: f });
  });
  if (process.env.DEBUG_SSI) B.page().on('console', m => { const t = m.text(); if (/sign-in|GC\]|auth/i.test(t)) console.log('DEBUG console', t.slice(0, 200)); });
  B.st = () => B.ev(() => { let j = null; try { j = JSON.parse(localStorage.getItem('gc_auth_v1')); } catch (e) {}
    return { gate: !!document.getElementById('gc-auth-email'), mode: window.__GC_AUTH__ ? window.__GC_AUTH__.mode() : '', email: window.__GC_AUTH__ ? window.__GC_AUTH__.email() : '', long: j ? j.long : null, tk: j ? j.access_token : '', msg: (document.getElementById('gc-auth-msg') || {}).textContent || '' }; });
  B.reload = async () => { await B.goto(); await sleep(7000); return B.st(); };
  await B.goto();
  return B;
}
async function waitSt(B, f, ms){ const t0 = RealDate.now(); let s; while (RealDate.now() - t0 < (ms || 15000)) { s = await B.st().catch(() => null); if (s && f(s)) return s; await sleep(400); } return s; }

let B = null, C = null;
try {
  B = await crm(PM, 'pm');
  ok(await H.signIn(B, PM), 'B1 the salaried PM signs in');
  let s = await waitSt(B, x => x.long === true);
  if (process.env.DEBUG_SSI) console.log('DEBUG users', JSON.stringify(H.cget('users')), JSON.stringify(H.cget('payrollProfiles')), B.stat);
  ok(s && s.long === true && B.stat.includes('staykeep:keep') && B.jar.gc_skeep_crm, 'B1 the sign-in went to staykeep → long (not hourly), backup kept', [s, B.stat]);
  for (const d of [45, 200]) {
    await setClock(B, d);
    s = await B.reload(); s = await waitSt(B, x => !x.gate && x.mode === 'online');
    ok(s && !s.gate && s.email === PM && s.mode === 'online', 'B2 ' + d + ' days later, reload → still signed in (renewed silently)', s);
  }
  B.bump = true; s = await B.reload(); B.bump = false;
  const bid = await B.ev(() => window.__GC_BUILD_ID__ || '');
  ok(!s.gate && s.email === PM && /99\.999/.test(bid), 'B3 a new version (build ' + bid + ') → still signed in', [s, bid]);
  B.tok401 = (await B.st()).tk; const r0 = B.renew;
  const got = await B.ev(u => fetch(u).then(r => r.status, () => 0), 'https://ieeonhpfahmwwecizdut.supabase.co/rest/v1/gc_kv?select=key&key=eq.gc_test401');
  s = await B.st();
  ok(got === 200 && B.n401 === 1 && B.renew === r0 + 1 && !s.gate && s.tk !== B.tok401, 'B4 a read answered 401 → renewed once silently and sent again → 200, still signed in', { got, n401: B.n401, renew: B.renew - r0, s });
  B.tok401 = null;
  await wipeStorage(B); s = await B.reload(); s = await waitSt(B, x => !x.gate && x.mode === 'online');
  ok(s && !s.gate && s.email === PM && s.long === true && B.stat.includes('staykeep:restore'), 'B5 the browser erased its storage → reload → signed in again from the backup (no sign-in screen)', [s, B.stat.slice(-5)]);
  await shot(B, 'B5_restored');
  await B.ev(() => window.__GC_AUTH__.signOut()); await sleep(1500);
  s = await B.st();
  ok(s.gate && !B.jar.gc_skeep_crm, 'B6 Sign out → the sign-in screen, the backup removed', [s, Object.keys(B.jar)]);
  await wipeStorage(B); s = await B.reload();
  ok(s.gate && !s.email, 'B6 … storage erased + reload → still the sign-in screen', s);
} catch (e) { fail++; console.log('  ✗ FAIL crashed (crm salaried): ' + (e && e.stack || e)); }
const errsB = B ? B.errs.slice() : [], dlgB = B ? B.dialogs.slice() : [];
if (B) await B.close();

try {
  SHIFT = 0;
  C = await crm(CREW, 'crew');
  ok(await H.signIn(C, CREW), 'B7 the hourly crew member signs in');
  let s = await waitSt(C, x => x.long === false, 12000);
  ok(s && s.long === false && !C.jar.gc_skeep_crm, 'B7 hourly: not long, no backup (as before)', [s, C.stat]);
  C.tok401 = s.tk; const r0 = C.renew;
  const got = await C.ev(u => fetch(u).then(r => r.status, () => 0), 'https://ieeonhpfahmwwecizdut.supabase.co/rest/v1/gc_kv?select=key&key=eq.gc_test401');
  ok(got === 401 && C.n401 === 1 && C.renew === r0, 'B7 hourly: a 401 comes back as 401, nothing resent (today\'s behavior)', { got, n401: C.n401, renew: C.renew - r0 });
  C.tok401 = null;
  await setClock(C, 45); s = await C.reload(); s = await waitSt(C, x => !x.gate && x.mode === 'online');
  ok(s && !s.gate && s.email === CREW, 'B7 hourly: 45 days later reload → signed in exactly as today (STAYIN: no idle sign-out)', s);
  await wipeStorage(C); s = await C.reload();
  ok(s.gate && !C.stat.includes('staykeep:restore'), 'B7 hourly: storage erased → the sign-in screen (no backup asked for)', [s, C.stat]);
} catch (e) { fail++; console.log('  ✗ FAIL crashed (crm hourly): ' + (e && e.stack || e)); }
const errsC = C ? C.errs.slice() : [], dlgC = C ? C.dialogs.slice() : [];
if (C) await C.close();

/* ═════════════ C. bids.grayco-cs.com: staykeep-bids.js (loaded before the bid site's own bundle) ═════════════ */
let D = null;
try {
  SHIFT = 0;
  D = await H.computer('bids', { build });
  const jarD = {}, statD = [];
  await wireFns(D, jarD, statD);
  await D.ctx.route(/app\.local\/skb\.html/, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>bids</title><script>window.__GC_SKEEP_ANYHOST__ = true; window.__loads = (+sessionStorage.getItem("n") || 0) + 1; sessionStorage.setItem("n", String(window.__loads));</script><script src="/staykeep-bids.js"></script><body>bid site</body>' }));
  const goD = async () => { await D.page().goto('http://app.local/skb.html', { waitUntil: 'load' }); await sleep(2500); };
  const dst = () => D.ev(() => ({ s: localStorage.getItem('gc_auth_v1') || '', out: localStorage.getItem('gc_auth_out') || '', loads: window.__loads, on: /gc_skeep_bids_on=1/.test(document.cookie) }));
  await goD();
  const ses = mint(PM);
  await D.ev(v => localStorage.setItem('gc_auth_v1', v), JSON.stringify({ access_token: ses.access_token, refresh_token: ses.refresh_token, expires_at: ses.expires_at, email: PM, uid: ses.user.id, role: '', roleKnown: false, validatedAt: 1 }));
  await sleep(3000);
  let s = await dst();
  ok(statD.includes('staykeep:keep') && jarD.gc_skeep_bids && s.on, 'C1 the bid site saved a sign-in → sent to staykeep once, backup kept', [statD, Object.keys(jarD), s]);
  await wipeStorage(D); await goD(); await sleep(2500);
  s = await dst();
  let sj = null; try { sj = JSON.parse(s.s); } catch (e) {}
  ok(sj && sj.email === PM && sj.refresh_token && sj.refresh_token !== ses.refresh_token && statD.includes('staykeep:restore'), 'C2 the browser erased its storage → the backup restored a fresh sign-in and the page opened again', [s, statD]);
  await D.ev(() => localStorage.removeItem('gc_auth_v1')); await sleep(1500);
  s = await dst();
  ok(s.out === '1' && !jarD.gc_skeep_bids && statD.includes('staykeep:forget'), 'C3 Log Out (the app removes its sign-in) → the backup removed, this device marked signed out', [s, statD]);
  const nR = statD.filter(x => x === 'staykeep:restore').length;
  await wipeStorage(D); await goD();
  s = await dst();
  ok(!s.s && statD.filter(x => x === 'staykeep:restore').length === nR, 'C3 … storage erased + reload → still signed out, nothing asked for (no backup on this device)', [s, statD]);
} catch (e) { fail++; console.log('  ✗ FAIL crashed (bids): ' + (e && e.stack || e)); }
const errsD = D ? D.errs.slice() : [], dlgD = D ? D.dialogs.slice() : [];
if (D) { await D.close(); await D.b.close().catch(() => {}); }

const dl = dlgA.concat(dlgB, dlgC, dlgD);
ok(!dl.length, 'B8 no alert / confirm / prompt', dl.slice(0, 5));
const er = errsA.concat(errsB, errsC, errsD);
ok(!er.length, 'B8 no page errors', er.slice(0, 6));
global.Date = RealDate;
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
