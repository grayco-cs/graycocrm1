/* patch PORTALWATCH — in Chromium: the REAL bid site page (subportal/index.html + its built app) with /portalwatch.js, and the CRM's
   🌐 Portal health view (portalhealth-ui.js). The REAL netlify/functions/portalwatch.js answers the page's reports on an in-memory
   gc_kv; every other call is stubbed. Made-up people / tokens only; nothing leaves the machine.
     1. a normal visit (the sign-in screen, the app draws) sends nothing — also after the 15 s "did it draw" look
     2. a failing subportal call (500 on 'me', with a sign-in token) sends ONE report — no token, password or typed value in it;
        the same failure again sends nothing more; the person is known only from the Authorization header (the server's company lookup)
     3. a page error sends ONE report (the e-mail in its text removed)
     4. a sign-in with a wrong password → a 'signin-denied' report without the password; a plan file (signed storage link) 403 → 'plan-file'
     5. the CRM's 🌐 Portal health lists the stored groups (summary, counts, browser) and ✓ Fixed archives one (kept, shown under "Fixed")
   Usage: node tools/tests/test_PORTALWATCH.mjs [shots dir]   (NODE_PATH must reach playwright) */
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : '  — ' + String(typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 700))); };

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
delete process.env.PORTALWATCH_UNTIL; delete process.env.PORTALWATCH_OFF;
/* the in-memory store the real function writes to */
const KV = new Map(); let SEQ = 0;
const TOKENS = { 'tok-sub-secret-111': 'owner@acme-roofing.test' };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
async function sb(url, init){
  init = init || {}; const u = new URL(url), h = init.headers || {}, m = init.method || 'GET';
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return TOKENS[t] ? res(200, { id: 'u', email: TOKENS[t] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/sp_rows') { const em = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return res(200, em === 'owner@acme-roofing.test' ? [{ data: { company: 'Acme Roofing LLC' } }] : []); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const k = u.searchParams.get('key') || '';
      if (/^like\./.test(k)) { const pre = k.slice(5).replace(/\*$/, ''); return res(200, [...KV.entries()].filter(([kk]) => kk.startsWith(pre)).map(([kk, v]) => ({ key: kk, value: JSON.parse(JSON.stringify(v.value)), updated_at: v.updated_at }))); }
      const r = KV.get(k.replace(/^eq\./, '')); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
    if (m === 'POST') { const r = JSON.parse(init.body); KV.set(r.key, { value: r.value, updated_at: r.updated_at + '#' + (++SEQ) }); return res(201, [r]); }
    if (m === 'PATCH') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); const cur = KV.get(k);
      if (!cur || cur.updated_at !== at) return res(200, []); const b = JSON.parse(init.body); KV.set(k, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  }
  return res(404, {});
}
const PW = require(path.join(ROOT, 'netlify/functions/portalwatch.js'));
Object.assign(PW._test.D, { fetch: sb, recipients: async () => [{ e: 'owner1@grayco-cs.com', id: 'u1', n: 'Owner One' }], post: async () => true, push: async () => ({ sent: 0, none: [] }),
  quiet: () => ({ settings: async () => ({ on: false }), owners: async () => ({}), tierOf: () => 'emp', quiet: () => false, hold: async () => ({}) }),
  staffAuth: async ev => String((ev.headers || {}).authorization || '') === 'Bearer staff-admin-tok' ? { ok: true, email: 'owner1@grayco-cs.com', role: 'admin', admin: true } : { ok: false, code: 401, error: 'Sign in' } });

const REPORTS = [];   /* every request the page made to portalwatch: { body, auth } */
const STUB = { me: null };
const SP_DIR = path.join(ROOT, 'subportal');
const TYPES = { '.js': 'application/javascript', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css' };
function file(p){ try { const st = fs.statSync(p); if (st.isFile()) return fs.readFileSync(p); } catch (e) {} return null; }
async function routeAll(route){
  const req = route.request(), u = new URL(req.url());
  if (/fonts\.(googleapis|gstatic)\.com/.test(u.host)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  if (/supabase\.co$/.test(u.host)) {
    if (/\/auth\/v1\/token/.test(u.pathname)) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' }) });
    if (/\/storage\/v1\/object\//.test(u.pathname)) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ statusCode: '403', error: 'Unauthorized', message: 'signature verification failed' }) });
    return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
  }
  if (u.pathname === '/.netlify/functions/portalwatch') {
    const auth = req.headers().authorization || '', body = req.postData() || '';
    REPORTS.push({ body, auth, url: u.href });
    const r = await PW.handler({ httpMethod: req.method(), headers: { origin: u.origin, authorization: auth, 'user-agent': req.headers()['user-agent'] || '' }, body, queryStringParameters: Object.fromEntries(u.searchParams), isBase64Encoded: false });
    return route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body });
  }
  if (u.pathname === '/.netlify/functions/subportal') {
    let a = ''; try { a = JSON.parse(req.postData() || '{}').action || ''; } catch (e) {}
    if (a === 'me' && STUB.me) return route.fulfill({ status: STUB.me, contentType: 'application/json', body: JSON.stringify({ error: 'Something went wrong on our side (test).' }) });
    if (a === 'file-url') return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'No such file.' }) });
    return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Please sign in.' }) });
  }
  if (u.pathname.startsWith('/.netlify/functions/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  if (u.host === 'bids.grayco-cs.com') {
    const p = u.pathname === '/' ? path.join(SP_DIR, 'index.html') : (file(path.join(SP_DIR, u.pathname)) ? path.join(SP_DIR, u.pathname) : path.join(ROOT, u.pathname));
    const b = file(p); if (b) return route.fulfill({ status: 200, contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: b });
    return route.fulfill({ status: 404, body: '' });
  }
  if (u.host === 'portal.grayco-cs.com') {
    const p = u.pathname === '/' ? path.join(ROOT, 'portal.html') : path.join(ROOT, u.pathname);
    const b = file(p); if (b) return route.fulfill({ status: 200, contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: b });
    return route.fulfill({ status: 404, body: '' });
  }
  if (u.host === 'crm.grayco-cs.com') {
    if (u.pathname === '/portalhealth-ui.js') return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'portalhealth-ui.js')) });
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: CRM_PAGE });
  }
  return route.fulfill({ status: 404, body: '' });
}
/* the CRM side: a stand-in ⚙ Admin settings that gives sections a box (the real one: index.html patch ADM) */
const CRM_PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Inter,system-ui;background:#f3f4f6}</style>'
  + '<script>window.__SECS=[];window._gcAdmAddSection=function(c){window.__SECS.push(c);return true;};</script><script src="/portalhealth-ui.js" defer></script></head>'
  + '<body><div style="max-width:980px;margin:0 auto;padding:16px"><div class="gc-adm-sec" style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px"><b style="font-size:15px" id="sec-title"></b><div id="box" style="margin-top:8px"></div></div></div></body></html>';

const SECRET_RE = /tok-sub-secret-111|hunter2-pass|access_token|refresh_token|owner@acme-roofing\.test|Bearer/;
const { chromium } = require('playwright');
const browser = await chromium.launch();
async function newCtx(opts){
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1280, height: opts.h || 900 }, deviceScaleFactor: 1, userAgent: opts.ua });
  if (opts.token) await ctx.addInitScript(t => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: t, refresh_token: 'r-secret', email: 'owner@acme-roofing.test', expires_at: Math.floor(Date.now() / 1000) + 3600 })); } catch (e) {} }, opts.token);
  await ctx.route('**/*', routeAll);
  return ctx;
}
const reportsOf = () => REPORTS.map(r => { let b = null; try { b = JSON.parse(r.body); } catch (e) {} return Object.assign({ auth: r.auth }, b || {}); });

console.log('1 · a normal visit sends nothing');
{ const ctx = await newCtx(); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e && e.message)));
  await page.goto('https://bids.grayco-cs.com/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('root') && document.getElementById('root').children.length > 0, null, { timeout: 15000 }).catch(() => {});
  ok('the bid site draws (the sign-in screen)', await page.evaluate(() => document.getElementById('root').children.length > 0));
  ok('portalwatch.js is loaded before the app and active', await page.evaluate(() => !!(window._gcPortalWatch && window._gcPortalWatch.state().app === 'bids')));
  await page.waitForTimeout(16500);   /* past the 15 s "did it draw" look */
  ok('nothing was sent (no failure) — also after the 15 s look', REPORTS.length === 0, reportsOf());
  ok('no page errors', errs.length === 0, errs);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '1_bidsite_normal.png') });
  /* the sign-in form itself: a wrong password typed by the person */
  const em = await page.$('input[type=email], input[autocomplete=email], input[name=email]'), pw = await page.$('input[type=password]');
  if (em && pw) {
    await em.fill('someone@example.test'); await pw.fill('hunter2-pass');
    await pw.press('Enter').catch(() => {});
    await page.waitForTimeout(2000);
    const sd = reportsOf().filter(r => r.kind === 'signin-denied');
    ok('the sign-in form with a wrong password → one "signin-denied" report', sd.length === 1 && /^auth:token/.test(sd[0].where), reportsOf());
    ok('…without the password or the e-mail typed', REPORTS.every(r => !/hunter2-pass|someone@example/.test(r.body)), REPORTS.map(r => r.body));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '1b_bidsite_wrong_password.png') });
  } else ok('the sign-in form was found', false);
  await ctx.close(); }

console.log('1c · the portal page (portal.grayco-cs.com, portal.html) loads the watch too');
{ REPORTS.length = 0; const ctx = await newCtx(); const page = await ctx.newPage();
  await page.goto('https://portal.grayco-cs.com/', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  ok('portal.html: the watch is active as "portal"', await page.evaluate(() => !!(window._gcPortalWatch && window._gcPortalWatch.state().app === 'portal')));
  ok('portal.html: a normal visit sends nothing', REPORTS.length === 0, reportsOf());
  await ctx.close(); }

console.log('2 · a failing subportal call → one report, no secrets');
{ STUB.me = 500; REPORTS.length = 0;
  const ctx = await newCtx({ token: 'tok-sub-secret-111', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', w: 390, h: 844 });
  const page = await ctx.newPage();
  await page.goto('https://bids.grayco-cs.com/', { waitUntil: 'load' });
  await page.waitForFunction(() => window._gcPortalWatch && window._gcPortalWatch.state().log.some(x => /subportal:me/.test(x.where)), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  /* the same failing call again from the page: nothing more */
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'me', password: 'hunter2-pass' }) }).catch(() => {}));
  await page.waitForTimeout(800);
  const reps = reportsOf().filter(r => r.kind === 'call' && r.where === 'subportal:me');
  ok('one report for the failed call (kind call, where subportal:me, status 500)', reps.length === 1 && reps[0].status === 500, reportsOf());
  ok('the body has no token, password, e-mail or typed value', REPORTS.every(r => !SECRET_RE.test(r.body)), REPORTS.map(r => r.body));
  ok('who: only the Authorization header (the person\'s own sign-in token)', reps[0] && reps[0].auth === 'Bearer tok-sub-secret-111');
  const g = [...KV.values()].map(v => v.value).find(v => v.sig && v.where === 'subportal:me');
  ok('stored server-side with the company (from the checked token), the phone type, nothing secret', g && g.subs[0].c === 'Acme Roofing LLC' && g.ua['iPhone Safari'] >= 1 && !SECRET_RE.test(JSON.stringify(g)), g);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '2_bidsite_call_failed_phone.png') });
  STUB.me = null;

  console.log('3 · a page error → one report');
  REPORTS.length = 0;
  await page.evaluate(() => { setTimeout(() => { throw new Error('boom test for someone@example.test'); }, 0); setTimeout(() => { throw new Error('boom test for someone@example.test'); }, 10); });
  await page.waitForTimeout(1200);
  const js = reportsOf().filter(r => r.kind === 'js');
  ok('one report for the page error (sent once)', js.length === 1, reportsOf());
  ok('its text has the e-mail removed', js[0] && /boom test for @/.test(js[0].msg) && !/someone@/.test(REPORTS[0].body), js[0]);

  console.log('4 · sign-in with a wrong password; a plan file that does not open');
  REPORTS.length = 0;
  await page.evaluate(() => fetch('https://ieeonhpfahmwwecizdut.supabase.co/auth/v1/token?grant_type=password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'someone@example.test', password: 'hunter2-pass' }) }).catch(() => {}));
  await page.evaluate(() => fetch('https://ieeonhpfahmwwecizdut.supabase.co/storage/v1/object/sign/subportal-files/JOB123/plans.pdf?token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sig-part').catch(() => {}));
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'file-url', jobId: 'JOB123', fileRef: 'plans/a.pdf' }) }).catch(() => {}));
  await page.waitForTimeout(1500);
  const rs = reportsOf();
  ok('wrong password → one "signin-denied" report (auth:token-password, 400)', rs.filter(r => r.kind === 'signin-denied' && r.where === 'auth:token-password' && r.status === 400).length === 1, rs);
  ok('the signed storage link 403 → a "plan-file" report (bucket only, the job id, no link token)', rs.some(r => r.kind === 'plan-file' && r.where === 'storage:subportal-files' && r.job === 'JOB123' && r.status === 403), rs);
  ok('the file-url call 403 → a "plan-file" report (subportal:file-url, job JOB123)', rs.some(r => r.kind === 'plan-file' && r.where === 'subportal:file-url' && r.job === 'JOB123'), rs);
  ok('no password, token or link signature in any report', REPORTS.every(r => !SECRET_RE.test(r.body) && !/eyJ|sig-part|token=/.test(r.body)), REPORTS.map(r => r.body));
  await ctx.close(); }

console.log('5 · the CRM: 🌐 Portal health lists the groups; ✓ Fixed archives one');
{ const ctx = await newCtx({ w: 1280, h: 900 });
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'staff-admin-tok' })); } catch (e) {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e && e.message)));
  await page.goto('https://crm.grayco-cs.com/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__SECS.length > 0, null, { timeout: 8000 }).catch(() => {});
  const sec = await page.evaluate(() => { const c = window.__SECS[0]; if (!c) return null; document.getElementById('sec-title').textContent = c.ic + ' ' + c.t; c.render(document.getElementById('box')); return { id: c.id, after: c.after, t: c.t }; });
  ok('the section is added next to 🩺 CRM health', sec && sec.id === 'portalhealth' && sec.after === 'crmhealth' && sec.t === 'Portal health', sec);
  await page.waitForSelector('[data-pwrow]', { timeout: 8000 }).catch(() => {});
  const rows = await page.$$eval('[data-pwrow]', els => els.map(e => e.textContent));
  ok('the groups are listed with a plain summary, counts and the phone type', rows.length >= 4 && rows.some(t => /couldn’t open plans on job/.test(t) || /couldn’t open plans/.test(t)) && rows.some(t => /iPhone Safari/.test(t)) && rows.some(t => /1×/.test(t)), rows);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '3_crm_portal_health.png'), fullPage: true });
  const sig = await page.$eval('[data-pwfix]', b => b.getAttribute('data-pwfix'));
  const n0 = rows.length;
  await page.click('[data-pwfix="' + sig + '"]');
  await page.waitForFunction(n => document.querySelectorAll('[data-pwfix]').length === n - 1, n0, { timeout: 8000 }).catch(() => {});
  ok('✓ Fixed: the group leaves the open list', (await page.$$('[data-pwfix]')).length === n0 - 1);
  const row = KV.get('gc_pw_g_' + sig);
  ok('…kept in storage, marked resolved (archive, never purge)', row && row.value.resolved && row.value.resolved.by === 'owner1@grayco-cs.com', row && row.value);
  await page.click('[data-pwshow]');
  ok('"Show fixed" lists it as ✓ Fixed', await page.$eval('[data-pwrow="' + sig + '"]', e => /✓ Fixed/.test(e.textContent)).catch(() => false));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '4_crm_portal_health_fixed.png'), fullPage: true });
  ok('no page errors in the CRM view', errs.length === 0, errs);
  /* phone width */
  await page.setViewportSize({ width: 390, height: 844 });
  ok('phone width: no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '5_crm_portal_health_phone.png'), fullPage: true });
  await ctx.close(); }

await browser.close();
const pass = R.filter(Boolean).length;
console.log('\n' + (pass === R.length ? 'PASS' : 'FAIL') + ' ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
