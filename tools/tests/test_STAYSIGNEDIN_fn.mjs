// test_STAYSIGNEDIN_fn.mjs [build-dir] — patch STAYSIGNEDIN, the server side (node only; made-up people and a mocked Supabase in this
// process; nothing leaves this computer).
//   P. portal.grayco-cs.com (netlify/functions/portal-access.js)
//      P1 an OLD customer session (made as 30 days from sign-in) is moved to a year from its next use
//      P2 a customer signed in with a password gets a year; a clock 45 / 200 / 364 days on, each use slides it again
//      P3 a starter-password ('pwfirst') session is still short (30 days) — it opens nothing but the password step
//      P4 the device backup: keep-set → a sealed HttpOnly cookie + the page's flag (never the token in plain); keep-restore → the
//         session back; a tampered cookie / another site → nothing
//      P5 Sign out → the session revoked, whoami "not active", the backup cookies cleared, restore gives nothing
//      P6 the office turns the job's link off → whoami "not active", restore gives nothing (security unchanged)
//      P7 a sub's session still slides a year (SUBSESS) and a sub's link turned off still ends it
//   K. crm.grayco-cs.com / bids.grayco-cs.com (netlify/functions/staykeep.js) — owner: "non hourly … stay signed in. Hourly this is how they sign in"
//      K1 a salaried staff member: keep → long, sealed HttpOnly cookie; restore → a FRESH sign-in renewed by the server (the old refresh token spent)
//      K2 an hourly staff member: keep → not long, cookies cleared; no pay type → not long; the pay record (payrollProfiles) wins over the people list
//      K3 salaried → hourly: the backup made while salaried gives nothing (and that new sign-in is ended at once); hourly → salaried: long on the next keep
//      K4 deactivated staff (gc_staff active=false) / taken off the people list → no backup, restore gives nothing
//      K5 signed out everywhere / banned (Supabase refuses the refresh token) → restore gives nothing, cookie cleared
//      K6 forget (Sign out) clears; a tampered cookie / another site / a cookie for the other app → nothing
//      K7 the bid site: a sub (not GrayCo staff) keeps a backup; GrayCo staff on the bid site follow the pay rule
import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1', PORTAL_BASE_URL: 'https://portal.test' });
['RESEND_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SITE_ORIGIN'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const section = t => console.log('== ' + t);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const tok43 = () => crypto.randomBytes(32).toString('base64url');
const DAY = 864e5;

/* ── a clock the test can move (Date.now and new Date()) ── */
const RealDate = Date; let SHIFT = 0;
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + SHIFT); } static now(){ return RealDate.now() + SHIFT; } }
global.Date = FakeDate;
const iso = () => new Date().toISOString();

/* ── the mocked Supabase ── */
let KV, T, TOK, RT, LOGOUTS;
function fresh(){
  KV = {
    projects: [{ id: 'P1', name: 'Sample Kitchen', client: 'Pat Sample', clientEmail: 'pat@sample.test', address: '1 Sample St', status: 'Active', pm: 'Sample PM' }],
    customers: [], vendors: [{ id: 'SUB1', name: 'Sample Drywall LLC', company: 'Sample Drywall LLC', email: 'sam@sampledrywall.test', isSub: true, lang: 'en' }],
    users: [
      { id: 'u_sal', name: 'Sally Salary', email: 'sally@grayco.test', role: 'Project Manager', payType: 'salary', active: true },
      { id: 'u_own', name: 'Owen Owner', email: 'owen@grayco.test', role: 'Admin', payType: 'owner', active: true },
      { id: 'u_hr', name: 'Hank Hourly', email: 'hank@grayco.test', role: 'Field', payType: 'hourly', hourlyRate: 22, active: true },
      { id: 'u_none', name: 'Nora Nopay', email: 'nora@grayco.test', role: 'Office', active: true },
      { id: 'u_pp', name: 'Pete Payrec', email: 'pete@grayco.test', role: 'Estimator', payType: 'salary', active: true },
      { id: 'u_gone', name: 'Gina Gone', email: 'gina@grayco.test', role: 'Estimator', payType: 'salary', active: true }
    ],
    payrollProfiles: [{ userId: 'u_pp', email: 'pete@grayco.test', payType: 'hourly', updatedAt: '2026-12-01' }]
  };
  T = { gc_staff: ['sally', 'owen', 'hank', 'nora', 'pete'].map(n => ({ email: n + '@grayco.test', active: true, role: n === 'owen' ? 'admin' : 'staff', profile: '' }))
      .concat([{ email: 'gina@grayco.test', active: false, role: 'staff', profile: '' }]),
    gc_portal_session: [], gc_portal: [], gc_portal_login: [], gc_sub_link: [], gc_portal_code: [], gc_portal_lock: [], gc_sub_event: [], gc_portal_msg: [], gc_sub_device: [], gc_sub_portal: [], sp_rows: [] };
  TOK = {}; RT = {}; LOGOUTS = 0;
}
fresh();
const UID = e => 'auth-' + e.split('@')[0];
function mint(email){ const a = 'acc-' + tok43(), r = 'ref-' + tok43(); TOK[a] = email; RT[r] = { email, used: false, revoked: false }; return { access_token: a, refresh_token: r, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: UID(email), email } }; }
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  const bearer = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') return TOK[bearer] ? res(200, { id: UID(TOK[bearer]), email: TOK[bearer] }) : res(401, { code: 401, msg: 'invalid JWT' });
  if (u.pathname === '/auth/v1/token') {
    const b = JSON.parse(init.body || '{}');
    if (q.get('grant_type') === 'refresh_token') {
      const r = RT[b.refresh_token];
      if (!r) return res(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
      if (r.revoked) return res(400, { error_code: 'session_not_found', msg: 'Session not found' });
      if (r.used) return res(400, { error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' });
      r.used = true; return res(200, mint(r.email));
    }
    return res(400, { error: 'invalid_grant' });   /* the bid-site password check from portal-access: nobody here */
  }
  if (u.pathname === '/auth/v1/logout') { LOGOUTS++; if (TOK[bearer]) { const e = TOK[bearer]; delete TOK[bearer]; Object.values(RT).forEach(x => { if (x.email === e && !x.used) x.revoked = true; }); } return res(204, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m !== 'GET') return res(201, null);
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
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

/* ── cookies, as a browser would keep them ── */
function jarApply(jar, out){
  const list = (out.multiValueHeaders && out.multiValueHeaders['Set-Cookie']) || (out.headers && out.headers['Set-Cookie'] ? [out.headers['Set-Cookie']] : []);
  list.forEach(c => { const m = /^([^=]+)=([^;]*)/.exec(c); if (!m) return; if (/Max-Age=0/.test(c) || m[2] === '') delete jar[m[1]]; else jar[m[1]] = { v: m[2], raw: c }; });
  return list;
}
const jarHeader = jar => Object.keys(jar).map(k => k + '=' + jar[k].v).join('; ');

/* ═════════════ P. the portal ═════════════ */
const PA = require(FN + '/portal-access.js');
let NET = 1;
async function pa(action, opts = {}){
  const headers = Object.assign({ origin: opts.origin || 'https://portal.test', 'x-nf-client-connection-ip': '10.9.' + (NET++ % 250) + '.1' }, opts.headers || {});
  if (opts.session) headers['x-portal-session'] = opts.session;
  if (opts.jar && Object.keys(opts.jar).length) headers.cookie = jarHeader(opts.jar);
  const out = await PA.handler({ httpMethod: 'POST', headers, body: JSON.stringify(Object.assign({ action }, opts.body || {})) });
  if (opts.jar) jarApply(opts.jar, out);
  let j = {}; try { j = JSON.parse(out.body); } catch (e) {}
  return { status: out.statusCode, j, out };
}
const rowOf = t => T.gc_portal_session.find(r => r.id === sha(t));
const LINK = tok43();
function seedPortal(){
  T.gc_portal.push({ token: LINK, project_id: 'P1', revoked: false });
}
function pwHash(pw){ const salt = crypto.randomBytes(16).toString('hex'); return 'scrypt$' + salt + '$' + crypto.scryptSync(String(pw), salt, 32).toString('hex'); }

try {
  section('P1 an old 30-day customer session moves to a year from its next use');
  seedPortal();
  const OLD = tok43();
  T.gc_portal_session.push({ id: sha(OLD), kind: 'customer', ident: 'x', sub_id: null, links: [LINK], created_at: new Date(Date.now() - 25 * DAY).toISOString(), expires_at: new Date(Date.now() + 5 * DAY).toISOString(), revoked: false });
  let r = await pa('whoami', { session: OLD }); await sleep(30);
  ok(r.status === 200 && r.j.kind === 'customer', 'the old session still opens (5 days left)', r);
  ok(Date.parse(rowOf(OLD).expires_at) > Date.now() + 360 * DAY, '… and now runs a year from today (was 5 days)', rowOf(OLD).expires_at);

  section('P2 a password sign-in gets a year; 45 / 200 / 364 days later each use slides it');
  T.gc_portal_login.push({ login: 'e:pat@sample.test', pw_hash: pwHash('Sample-Pass-9'), changed: true });
  r = await pa('signin-password', { body: { email: 'pat@sample.test', password: 'Sample-Pass-9' } });
  const CS = r.j.session;
  ok(r.status === 200 && r.j.kind === 'customer' && /^[A-Za-z0-9_-]{43}$/.test(CS || ''), 'signed in with a password (browser tab, not the app)', r.j);
  const made = rowOf(CS);
  ok(made && Date.parse(made.expires_at) > Date.now() + 360 * DAY, 'the new session lasts a year (was 30 days)', made && made.expires_at);
  for (const d of [45, 200, 364]) {
    SHIFT = d * DAY; rowOf(CS).last_seen_at = new Date(Date.now() - 20 * 60e3).toISOString();
    r = await pa('whoami', { session: CS }); await sleep(30);
    ok(r.status === 200 && r.j.kind === 'customer' && Date.parse(rowOf(CS).expires_at) > Date.now() + 360 * DAY, d + ' days later: still signed in, and it slides to a year from then', [r.status, rowOf(CS).expires_at]);
  }
  SHIFT = 0;
  const r400 = rowOf(CS); const saveExp = r400.expires_at; r400.expires_at = new Date(Date.now() - 1000).toISOString();
  r = await pa('whoami', { session: CS });
  ok(r.status === 404, 'a session really unused for a whole year (ran out) is not let in', r.status);
  r400.expires_at = saveExp;

  section('P3 a starter-password session is still short');
  KV.projects.push({ id: 'P2', name: 'Sample Bath', client: 'Quinn Sample', clientEmail: 'quinn@sample.test', address: '2 Sample St', status: 'Active', pm: 'Sample PM' });
  const LINK2 = tok43(); T.gc_portal.push({ token: LINK2, project_id: 'P2', revoked: false });
  r = await pa('signin-password', { body: { email: 'quinn@sample.test', password: 'Quinn' } });
  /* patch FIRSTCODE: the starting password only sends a 6-digit code; the code gives the "set your own password" session (the code is found from its fingerprint: mail is off here) */
  const CR = T.gc_portal_code[T.gc_portal_code.length - 1], hm = v => crypto.createHmac('sha256', 'svc-test').update(v).digest('hex'); let CD = ''; for (let i = 0; i < 1e6 && !CD; i++) { const c = String(i).padStart(6, '0'); if (hm(CR.id + ':' + c) === CR.code_hash) CD = c; }
  ok(r.status === 200 && r.j.step === 'code' && !r.j.session, 'the starting password alone gives no session', r.j);
  r = await pa('signin-verify', { body: { who: 'quinn@sample.test', code: CD, first: true } });
  const ST = rowOf(r.j.session || '');
  ok(r.status === 200 && r.j.mustChange === true && ST && ST.kind === 'pwfirst' && Date.parse(ST.expires_at) < Date.now() + 31 * DAY, 'the "set your own password" session stays 30 days and opens nothing else', [r.j, ST && ST.expires_at]);

  section('P4 the device backup cookie');
  const jar = {};
  r = await pa('keep-set', { session: CS, jar });
  const sc = r.out.multiValueHeaders && r.out.multiValueHeaders['Set-Cookie'] || [];
  ok(r.j.ok === true && jar.gc_pkeep && /HttpOnly/.test(jar.gc_pkeep.raw) && /Secure/.test(jar.gc_pkeep.raw) && /SameSite=Strict/.test(jar.gc_pkeep.raw) && /Path=\/\.netlify\/functions\/portal-access/.test(jar.gc_pkeep.raw), 'keep-set: an HttpOnly, Secure, SameSite=Strict cookie only for portal-access', sc);
  ok(jar.gc_pkeep_on && jar.gc_pkeep_on.v === '1' && !/HttpOnly/.test(jar.gc_pkeep_on.raw), '… and the page\'s plain flag (gc_pkeep_on=1)', sc);
  ok(sc.join(' ').indexOf(CS) < 0, 'the session token is never in a cookie in plain text (sealed)');
  r = await pa('keep-restore', { jar });
  ok(r.j.ok === true && r.j.session === CS && r.j.kind === 'customer', 'keep-restore with an empty browser → the same session back', r.j);
  r = await pa('keep-restore', { jar: { gc_pkeep: { v: jar.gc_pkeep.v.slice(0, -4) + 'AAAA' } } });
  ok(r.j.ok === false && !r.j.session, 'a tampered cookie → nothing', r.j);
  r = await pa('keep-restore', { jar: Object.assign({}, jar), origin: 'https://evil.test' });
  ok(r.j.ok === false && !r.j.session, 'asked from another site → nothing', r.j);
  r = await pa('keep-set', { session: tok43(), jar: {} });
  ok(r.j.ok === false, 'keep-set with a session that does not exist → nothing kept', r.j);

  section('P5 Sign out');
  const j5 = Object.assign({}, jar);
  r = await pa('signout', { session: CS, jar: j5 });
  ok(r.j.ok === true && rowOf(CS).revoked === true, 'Sign out revokes the session on the server', rowOf(CS));
  ok(!j5.gc_pkeep && !j5.gc_pkeep_on, '… and the answer clears both backup cookies', Object.keys(j5));
  r = await pa('whoami', { session: CS });
  ok(r.status === 404, 'that session is "not active" from then on', r.status);
  r = await pa('keep-restore', { jar: Object.assign({}, jar) });
  ok(r.j.ok === false && !r.j.session, 'an old backup of a signed-out session gives nothing (and is cleared)', r.j);

  section('P6 the office turns the link off');
  r = await pa('signin-password', { body: { email: 'pat@sample.test', password: 'Sample-Pass-9' } });
  const CS2 = r.j.session; const jar6 = {};
  await pa('keep-set', { session: CS2, jar: jar6 });
  T.gc_portal.find(x => x.token === LINK).revoked = true;
  r = await pa('whoami', { session: CS2 });
  ok(r.status === 404, 'link turned off → whoami "not active"', r.status);
  r = await pa('keep-restore', { jar: jar6 });
  ok(r.j.ok === false && !jar6.gc_pkeep, 'link turned off → the backup gives nothing and is cleared', r.j);
  T.gc_portal.find(x => x.token === LINK).revoked = false;

  section('P7 a sub\'s session (unchanged: a year, sliding; link off ends it)');
  const SL = tok43(), SS = tok43();
  T.gc_sub_link.push({ token: SL, sub_id: 'SUB1', revoked: false });
  T.gc_portal_session.push({ id: sha(SS), kind: 'partner', ident: 'x', sub_id: 'SUB1', links: [SL], created_at: new Date(Date.now() - 300 * DAY).toISOString(), expires_at: new Date(Date.now() + 65 * DAY).toISOString(), revoked: false });
  r = await pa('whoami', { session: SS }); await sleep(30);
  ok(r.status === 200 && r.j.kind === 'partner' && Date.parse(rowOf(SS).expires_at) > Date.now() + 360 * DAY, 'a sub opening after 300 days: in, and a year from now', [r.status, rowOf(SS).expires_at]);
  T.gc_sub_link[0].revoked = true;
  r = await pa('whoami', { session: SS });
  ok(r.status === 404, 'the sub\'s link turned off → signed out', r.status);
} catch (e) { fail++; console.log('  ✗ FAIL crashed (portal): ' + (e && e.stack || e)); }

/* ═════════════ K. the CRM / bid-site backup (staykeep.js) ═════════════ */
const SKF = require(FN + '/staykeep.js');
async function sk(app, action, opts = {}){
  const headers = { origin: opts.origin || (app === 'bids' ? 'https://bids.grayco-cs.com' : 'https://crm.grayco-cs.com') };
  if (opts.access) headers.authorization = 'Bearer ' + opts.access;
  if (opts.jar && Object.keys(opts.jar).length) headers.cookie = jarHeader(opts.jar);
  const out = await SKF.handler({ httpMethod: 'POST', headers, body: JSON.stringify(Object.assign({ action, app }, opts.body || {})) });
  if (opts.jar) jarApply(opts.jar, out);
  let j = {}; try { j = JSON.parse(out.body); } catch (e) {}
  return { status: out.statusCode, j, out };
}
async function signedIn(app, email){ const s = mint(email), jar = {}; const r = await sk(app, 'keep', { access: s.access_token, body: { refresh_token: s.refresh_token }, jar }); return { s, jar, r }; }

try {
  section('K1 salaried staff: a backup, and restore gives a fresh sign-in');
  let a = await signedIn('crm', 'sally@grayco.test');
  ok(a.r.status === 200 && a.r.j.long === true, 'salaried (payType salary): keep → long', a.r.j);
  ok(a.jar.gc_skeep_crm && /HttpOnly/.test(a.jar.gc_skeep_crm.raw) && /Secure/.test(a.jar.gc_skeep_crm.raw) && /SameSite=Strict/.test(a.jar.gc_skeep_crm.raw) && /Path=\/\.netlify\/functions\/staykeep/.test(a.jar.gc_skeep_crm.raw) && /Max-Age=34560000/.test(a.jar.gc_skeep_crm.raw), 'the backup: HttpOnly, Secure, SameSite=Strict, only for staykeep, 400 days', a.jar.gc_skeep_crm && a.jar.gc_skeep_crm.raw);
  ok(a.jar.gc_skeep_crm_on && a.jar.gc_skeep_crm.raw.indexOf(a.s.refresh_token) < 0, 'the page\'s flag is set; the refresh token is sealed (never in plain)');
  let r = await sk('crm', 'restore', { jar: a.jar });
  const ns = r.j.session;
  ok(r.j.ok === true && ns && ns.access_token && ns.refresh_token !== a.s.refresh_token && ns.user.email === 'sally@grayco.test' && RT[a.s.refresh_token].used === true, 'restore (the browser lost its storage): a NEW sign-in renewed by the server; the old refresh token is spent', r.j);
  ok(a.jar.gc_skeep_crm && TOK[ns.access_token] === 'sally@grayco.test', 'the backup now holds the new sign-in', Object.keys(a.jar));
  a = await signedIn('crm', 'owen@grayco.test');
  ok(a.r.j.long === true, 'an owner (payType owner): long', a.r.j);

  section('K2 hourly / no pay type: exactly as before (no backup)');
  a = await signedIn('crm', 'hank@grayco.test');
  ok(a.r.status === 200 && a.r.j.ok === true && a.r.j.long === false && !a.jar.gc_skeep_crm && !a.jar.gc_skeep_crm_on, 'hourly: keep → not long, no cookie', [a.r.j, Object.keys(a.jar)]);
  a = await signedIn('crm', 'nora@grayco.test');
  ok(a.r.j.long === false && !a.jar.gc_skeep_crm, 'no pay type on file: not long (as before)', a.r.j);
  a = await signedIn('crm', 'pete@grayco.test');
  ok(a.r.j.long === false, 'the pay record (payrollProfiles: hourly) wins over the people list (salary)', a.r.j);

  section('K3 a change of pay type');
  a = await signedIn('crm', 'sally@grayco.test');
  KV.users.find(u => u.id === 'u_sal').payType = 'hourly';
  const lo = LOGOUTS;
  r = await sk('crm', 'restore', { jar: a.jar });
  ok(r.j.ok === false && !r.j.session && !a.jar.gc_skeep_crm && LOGOUTS === lo + 1, 'salaried → hourly: the old backup gives nothing, is cleared, and the sign-in it made is ended at once', [r.j, LOGOUTS - lo]);
  const s2 = mint('sally@grayco.test'); const jar2 = {};
  r = await sk('crm', 'keep', { access: s2.access_token, body: { refresh_token: s2.refresh_token }, jar: Object.assign(jar2, { gc_skeep_crm: { v: 'old' } }) });
  ok(r.j.long === false && !jar2.gc_skeep_crm, 'now hourly: the next renewal\'s keep → not long, old cookie removed', r.j);
  KV.users.find(u => u.id === 'u_sal').payType = 'salary';
  r = await sk('crm', 'keep', { access: s2.access_token, body: { refresh_token: s2.refresh_token }, jar: jar2 });
  ok(r.j.long === true && jar2.gc_skeep_crm, 'hourly → salaried: long on the next keep', r.j);

  section('K4 deactivated / off the list');
  a = await signedIn('crm', 'gina@grayco.test');
  ok(a.r.j.long === false && !a.jar.gc_skeep_crm, 'deactivated (gc_staff active=false): no backup', a.r.j);
  a = await signedIn('crm', 'owen@grayco.test');
  T.gc_staff.find(x => x.email === 'owen@grayco.test').active = false;
  r = await sk('crm', 'restore', { jar: a.jar });
  ok(r.j.ok === false && !r.j.session && !a.jar.gc_skeep_crm, 'deactivated after the backup was made: restore gives nothing', r.j);
  T.gc_staff.find(x => x.email === 'owen@grayco.test').active = true;
  a = await signedIn('crm', 'owen@grayco.test');
  KV.users.find(u => u.id === 'u_own').active = false;
  r = await sk('crm', 'restore', { jar: a.jar });
  ok(r.j.ok === false && !r.j.session, 'taken off the people list (inactive): restore gives nothing', r.j);
  KV.users.find(u => u.id === 'u_own').active = true;

  section('K5 signed out everywhere / banned');
  a = await signedIn('crm', 'sally@grayco.test');
  RT[a.s.refresh_token].revoked = true;
  r = await sk('crm', 'restore', { jar: a.jar });
  ok(r.j.ok === false && !r.j.session && !a.jar.gc_skeep_crm, 'Supabase refuses the refresh token (TERMINATE / Lock / Sign out everywhere) → nothing, cookie cleared', r.j);
  a = await signedIn('crm', 'sally@grayco.test');
  await sk('crm', 'restore', { jar: Object.assign({}, a.jar) });
  r = await sk('crm', 'restore', { jar: Object.assign({}, a.jar) });
  ok(r.j.ok === false && !r.j.session, 'an old copy of a backup already used (its refresh token spent) → nothing', r.j);

  section('K6 forget, tampering, other sites');
  a = await signedIn('crm', 'sally@grayco.test');
  r = await sk('crm', 'forget', { jar: a.jar });
  ok(r.j.ok === true && !a.jar.gc_skeep_crm && !a.jar.gc_skeep_crm_on, 'forget (Sign out) clears both cookies');
  a = await signedIn('crm', 'sally@grayco.test');
  r = await sk('crm', 'restore', { jar: { gc_skeep_crm: { v: a.jar.gc_skeep_crm.v.replace(/^./, c => c === 'A' ? 'B' : 'A') } } });
  ok(r.j.ok === false && !r.j.session, 'a tampered cookie → nothing', r.j);
  r = await sk('crm', 'restore', { jar: a.jar, origin: 'https://evil.test' });
  ok(r.status === 403 && !r.j.session, 'asked from another site → 403', r.status);
  r = await sk('bids', 'restore', { jar: { gc_skeep_bids: a.jar.gc_skeep_crm } });
  ok(r.j.ok === false && !r.j.session, 'the CRM\'s backup handed to the bid site\'s door → nothing', r.j);
  r = await sk('crm', 'keep', { access: 'acc-not-a-token-at-all-xxxxxxxx', body: { refresh_token: 'ref-x123456' }, jar: {} });
  ok(r.status === 401, 'keep with a token Supabase does not know → 401, nothing kept', r.status);

  section('K7 the bid site');
  a = await signedIn('bids', 'sam@sampledrywall.test');
  ok(a.r.j.long === true && a.jar.gc_skeep_bids, 'a sub (not GrayCo staff): backup kept', a.r.j);
  r = await sk('bids', 'restore', { jar: a.jar });
  ok(r.j.ok === true && r.j.session && r.j.session.user.email === 'sam@sampledrywall.test', 'the sub\'s browser lost its storage → signed in again', r.j);
  a = await signedIn('bids', 'hank@grayco.test');
  ok(a.r.j.long === false && !a.jar.gc_skeep_bids, 'hourly GrayCo staff on the bid site: no backup', a.r.j);
  a = await signedIn('bids', 'sally@grayco.test');
  ok(a.r.j.long === true, 'salaried GrayCo staff on the bid site: backup', a.r.j);
} catch (e) { fail++; console.log('  ✗ FAIL crashed (staykeep): ' + (e && e.stack || e)); }

global.Date = RealDate;
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
