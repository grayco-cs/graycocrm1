/* patch SUBAPPRDOCS — ✅ Pending Approvals shows each sign-up's files (COI / W-9 / license …) and everything they typed.
   Usage: node tools/tests/test_SUBAPPRDOCS.mjs [shots dir]
   The built bid site (subportal/) in Chromium against the REAL netlify/functions/subportal.js on an in-memory Supabase.
   Made-up subs, files and sign-ins only; nothing leaves the machine. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = require('playwright');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : '  — ' + String(typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 500))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── in-memory Supabase (sp_rows, gc_staff, gc_kv, auth, the file bucket) ── */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1', SITE_ORIGIN: 'https://bids.test', SUB_BID_HOLD_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.TWILIO_ACCOUNT_SID; delete process.env.BID_PORTAL_AUTO;
const SBH = 'ieeonhpfahmwwecizdut.supabase.co';
const DB = { rows: [], staff: [], kv: new Map() }, STORE = new Map(), TOK = {}, ACC = {};
const nowIso = () => new Date().toISOString();
const putRow = (collection, id, data, extra) => { const r = Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: nowIso() }, extra || {}); const i = DB.rows.findIndex(x => x.key === r.key); if (i >= 0) DB.rows[i] = r; else DB.rows.push(r); };
const res = (status, body, type) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => (/content-type/i.test(k) ? type || 'application/json' : null) }, json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => (Buffer.isBuffer(body) ? body.toString() : typeof body === 'string' ? body : JSON.stringify(body)), arrayBuffer: async () => (Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))) });
const dec = v => decodeURIComponent(String(v || ''));
function query(rows, q){ for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
  if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dec(v.slice(3)));
  else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); } } return rows; }
async function sbFetch(url, init){
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  const auth = String((typeof hd.get === 'function' ? hd.get('Authorization') : (hd.Authorization || hd.authorization)) || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') { const e = TOK[auth]; return e ? res(200, { id: ACC[e].id, email: e }) : res(401, {}); }
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => { const i = DB.rows.findIndex(x => x.key === r.key); const row = JSON.parse(JSON.stringify(r)); if (i >= 0) DB.rows[i] = Object.assign({}, DB.rows[i], row); else DB.rows.push(row); }); return res(201, []); }
    const rows = query(DB.rows.slice(), q);
    if (m === 'DELETE') { rows.forEach(r => DB.rows.splice(DB.rows.indexOf(r), 1)); return res(204, ''); }
    return res(200, JSON.parse(JSON.stringify(rows.sort((a, b) => (a.key < b.key ? -1 : 1)))));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, query(DB.staff.slice(), q));
  if (u.pathname === '/rest/v1/gc_kv') { if (m !== 'GET') return res(201, []); return res(200, query([...DB.kv.entries()].map(([key, value]) => ({ key, value, updated_at: nowIso() })), q)); }
  if (u.pathname.startsWith('/rest/v1/')) return res(m === 'GET' ? 200 : 201, []);
  let mm;
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) { const b = JSON.parse(init.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/' + mm[1] + '/' + p + '?token=s' }))); }
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/.exec(u.pathname))) { const k = mm[1] + '/' + dec(mm[2]); const b = STORE.get(k); return b ? res(200, b, /\.pdf$/i.test(k) ? 'application/pdf' : /\.png$/i.test(k) ? 'image/png' : 'application/octet-stream') : res(404, {}); }
  return res(404, {});
}
globalThis.fetch = async (url, init) => (new URL(String(url)).host === 'sb.test' ? sbFetch(String(url), init) : res(404, {}));
const SP = require(path.join(ROOT, 'netlify/functions/subportal.js'));
const call = async (body, tok) => { const r = await SP.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'content-type': 'application/json' }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body), queryStringParameters: {} }); return { status: r.statusCode, j: (() => { try { return JSON.parse(r.body); } catch (e) { return {}; } })() }; };

/* ── made-up people, sign-ups and files ── */
const TODAY = new Date().toLocaleDateString('en-CA');
const addD = n => { const d = new Date(TODAY + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
DB.staff.push({ email: 'office@staff.example', name: 'Demo Office', role: 'office', active: true });
DB.kv.set('users', [{ id: 'c1', name: 'Demo Office', email: 'office@staff.example', role: 'Office' }]);
ACC['office@staff.example'] = { pw: 'Office-Pass-1', id: 'auth-office' };
const PDFB = n => Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%% sample ' + n + '\n%%EOF');
const PNG = fs.readFileSync(path.join(ROOT, 'crm-icon-192.png'));
STORE.set('subportal-files/u/u_river/w9-sample.pdf', PDFB('w9'));
STORE.set('subportal-files/u/u_river/coi-gl.pdf', PDFB('gl'));
STORE.set('subportal-files/u/u_river/coi-wc.pdf', PDFB('wc'));
STORE.set('subportal-files/u/u_river/license-photo.png', PNG);
const base = { approved: false, createdAt: nowIso(), emailVerifiedAt: nowIso(), lang: 'en' };
const LONG = 'We hang and finish drywall on commercial and multifamily jobs around the Mid-South. Crew of eight with our own lifts and scaffolding. We also do metal stud framing, acoustical ceilings and patch work on occupied buildings, nights and weekends when needed.';
putRow('users', 'u_river', Object.assign({}, base, { id: 'u_river', role: 'sub', email: 'bids@riverbend.example', name: 'Rita Sample', phone: '901-555-0142', company: 'Riverbend Drywall LLC', contactTitle: 'Owner',
  businessCity: 'Memphis', businessState: 'TN', businessZip: '38103', website: 'riverbend.example', yearsInBusiness: 12, numEmployees: 8, serviceArea: 'Shelby, Fayette and DeSoto counties', travelMiles: 60, travelFrom: 'Memphis',
  licenseNumbers: 'TN BC-A #00000 (sample)', einLast4: '6789', trades: ['Drywall', 'Framing'], workTypes: ['commercial'], description: LONG,
  papersClaimed: { w9: false, gl: false, wc: false }, signupNote: 'Please call after 3 PM. Our EIN is 12-3456789 if you need it for the 1099.' }), { user_id: 'u_river', email: 'bids@riverbend.example' });
putRow('subdocs', 'u_river', { items: [
  { id: 'd1', type: 'w9', label: 'W-9', fileName: 'w9-sample.pdf', fileType: 'application/pdf', fileRef: 'u/u_river/w9-sample.pdf', uploadedAt: addD(-2) + 'T15:00:00Z', atSignup: true },
  { id: 'd2', type: 'insurance_general', label: 'General liability COI', fileName: 'coi-gl.pdf', fileType: 'application/pdf', fileRef: 'u/u_river/coi-gl.pdf', uploadedAt: addD(-2) + 'T15:00:00Z', atSignup: true, expirationDate: addD(12), insurer: 'Sample Mutual Insurance', policyNumber: 'GL-0001' },
  { id: 'd3', type: 'insurance_workers_comp', label: "Workers' comp COI", fileName: 'coi-wc.pdf', fileType: 'application/pdf', fileRef: 'u/u_river/coi-wc.pdf', uploadedAt: addD(-1) + 'T15:00:00Z', expirationDate: null, docRead: { policies: [{ kind: 'wc', insurer: 'Demo Casualty Co', expires: addD(-5) }] } },
  { id: 'd4', type: 'license', label: 'License TN', fileName: 'license-photo.png', fileType: 'image/png', fileRef: 'u/u_river/license-photo.png', uploadedAt: addD(-1) + 'T16:00:00Z' },
] }, { user_id: 'u_river' });
putRow('users', 'u_delta', Object.assign({}, base, { id: 'u_delta', role: 'sub', email: 'hello@deltapaint.example', name: 'Dan Example', company: 'Delta Paint Pros', businessCity: 'Olive Branch', businessState: 'MS',
  serviceArea: 'North Mississippi', numEmployees: 3, trades: ['Paint'], description: 'Residential and light commercial painting, interior and exterior.', papersClaimed: { w9: true, gl: false, wc: false } }), { user_id: 'u_delta', email: 'hello@deltapaint.example' });
putRow('users', 'u_ok', Object.assign({}, base, { id: 'u_ok', role: 'sub', approved: true, email: 'crew@approved.example', name: 'Al Approved', company: 'Already Approved Roofing', trades: ['Roofing'], serviceArea: 'Memphis', description: 'Roofing crew, already approved.' }), { user_id: 'u_ok', email: 'crew@approved.example' });
ACC['bids@riverbend.example'] = { pw: 'Sub-Pass-1', id: 'auth-river' };

/* ── the server: subdocs:* is staff only; files come back as signed links ── */
TOK['t-office'] = 'office@staff.example'; TOK['t-river'] = 'bids@riverbend.example';
const sa = await call({ action: 'load', keys: ['subdocs:*'] }, 't-office');
const riv = (sa.j.data && sa.j.data['subdocs:*'] && sa.j.data['subdocs:*'].u_river) || [];
ok('server: staff get every pending sub\'s files, each with a short-lived signed link', sa.status === 200 && riv.length === 4 && riv.every(d => /^https:\/\/sb\.test\/storage\/v1\/object\/sign\/subportal-files\/u\/u_river\//.test(d.dataUrl || '')), sa);
const ss = await call({ action: 'load', keys: ['subdocs:*'] }, 't-river');
ok('server: a sub asking for everyone\'s files is refused (403)', ss.status === 403, ss);
const so = await call({ action: 'load', keys: ['subdocs:u_delta'] }, 't-river');
ok('server: a sub asking for another sub\'s files is refused (403)', so.status === 403, so);

/* ── the bid site in the browser ── */
const BUILD = path.join(ROOT, 'subportal');
const browser = await chromium.launch();
async function ctxFor(kind){
  const ctx = await browser.newContext(kind === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_lang', 'en'); } catch (e) {} });
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host === SBH && u.pathname === '/auth/v1/token') {
      const b = JSON.parse(rq.postData() || '{}'); let email = '';
      if (u.searchParams.get('grant_type') === 'password') { const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); email = String(b.email).toLowerCase(); }
      else { email = TOK[String(b.refresh_token).replace(/^r-/, '')]; if (!email) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); }
      const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = email;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: ACC[email].id, email } }) });
    }
    if (u.host === SBH) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    if (u.host === 'sb.test') { const x = await sbFetch(rq.url(), { method: rq.method(), headers: rq.headers(), body: rq.postData() }); return r.fulfill({ status: x.status, contentType: x.headers.get('content-type'), headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(await x.arrayBuffer()) }); }
    if (u.host !== 'bids.test') return r.abort('blockedbyclient');
    if (u.pathname === '/.netlify/functions/subportal') { const resp = await SP.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test' }, rq.headers()), body: rq.postData() || '', queryStringParameters: {} }); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); }
    if (u.pathname.startsWith('/.netlify/functions/')) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' });
    const f = path.join(BUILD, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    const g = path.join(ROOT, decodeURIComponent(u.pathname));
    if (fs.existsSync(g) && fs.statSync(g).isFile()) return r.fulfill({ path: g });
    return r.fulfill({ path: path.join(BUILD, 'index.html'), contentType: 'text/html' });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('https://bids.test/');
  return { ctx, p, errs };
}
async function login(p, email, pw){ await p.waitForSelector('input[type=email]', { timeout: 30000 }); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.press('input[type=password]', 'Enter'); }
async function openPending(p){
  const b = p.locator('button:has-text("Pending Approvals")').first();
  await b.waitFor({ timeout: 30000 }); await b.click();
  await p.waitForSelector('[data-sad-docs="u_river"]', { timeout: 15000 });
}
try {
  const D = await ctxFor('desktop');
  await login(D.p, 'office@staff.example', 'Office-Pass-1');
  await openPending(D.p);
  const card = D.p.locator('[data-sad-docs="u_river"]');
  const docTypes = await card.locator('[data-sad-doc]').evaluateAll(els => els.map(e => e.getAttribute('data-sad-doc')));
  ok('📎 Documents lists all 4 files (W-9, GL COI, WC COI, license)', ['w9', 'insurance_general', 'insurance_workers_comp', 'license'].every(t => docTypes.includes(t)) && docTypes.length === 4, docTypes);
  const txt = await card.innerText();
  ok('each file shows its name and upload date', /w9-sample\.pdf/.test(txt) && /coi-gl\.pdf/.test(txt) && /license-photo\.png/.test(txt) && /Uploaded/.test(txt), txt);
  ok('GL COI expiring in 12 days → amber "Expires … (in 12 days)" + carrier', /in 12 days/.test(await card.locator('[data-sad-doc="insurance_general"] [data-sad-exp="expiring"]').innerText()) && /Sample Mutual/.test(txt));
  ok('WC COI expiry read from the file (coiread) and past → red "Expired"', (await card.locator('[data-sad-doc="insurance_workers_comp"] [data-sad-exp="expired"]').count()) === 1);
  ok('Riverbend has every required paper → no "Not uploaded" chip', (await card.locator('[data-sad-missing]').count()) === 0);
  const dl = D.p.locator('[data-sad-docs="u_delta"]');
  const dm = await dl.locator('[data-sad-missing]').evaluateAll(els => els.map(e => e.getAttribute('data-sad-missing') + ':' + e.textContent));
  ok('Delta (no files): W-9 "says they have it — not uploaded", GL COI + WC "Not uploaded"', dm.length === 3 && /^w9:.*says they have it/.test(dm[0]) && /^insurance_general:.*Not uploaded/.test(dm[1]) && /^insurance_workers_comp:.*Not uploaded/.test(dm[2]), dm);
  ok('approved subs are not on Pending', !(await D.p.$('[data-sad-docs="u_ok"]')) && !/Already Approved Roofing/.test(await D.p.locator('main').innerText()));

  const said = D.p.locator('[data-sad-said="u_river"]'); const st = await said.innerText();
  ok('💬 What they told us: service area, crew size, years, license #, carrier, website', /Shelby, Fayette and DeSoto/.test(st) && /travels 60 mi from Memphis/.test(st) && /Crew size\s*8/.test(st) && /Years in business\s*12/.test(st) && /TN BC-A/.test(st) && /Sample Mutual Insurance/.test(st) && /riverbend\.example/.test(st), st);
  ok('a free-text note they typed shows; a tax ID in it is masked to the last 4', /Please call after 3 PM/.test(st) && /•••-••-6789/.test(st) && !/12-3456789|3456789/.test(st), st);
  ok('W-9 tax ID on the card: last 4 only', (await said.locator('[data-sad-ans="einLast4"]').innerText()).includes('•••-••-6789'));
  ok('long description folds behind "Show more"', !/nights and weekends/.test(st) && (await said.locator('[data-sad-more-btn]').count()) >= 1);
  await said.locator('[data-sad-ans="description"] [data-sad-more-btn]').click();
  ok('… "Show more" opens the whole text', /nights and weekends when needed/.test(await said.innerText()));
  ok('Approve / Deny are still on the card, and nothing was approved by opening it', (await D.p.locator('button:has-text("Approve")').count()) >= 2 && (await D.p.locator('[data-deny="u_river"]').count()) === 1 && DB.rows.find(r => r.key === 'users/u_river').data.approved === false);
  if (SHOTS) { await D.p.locator('[data-sad-docs="u_river"]').scrollIntoViewIfNeeded(); await D.p.evaluate(() => window.scrollBy(0, -260)); await sleep(300); await D.p.screenshot({ path: path.join(SHOTS, 'pending-desktop.png') }); }

  /* the in-page viewer */
  await card.locator('[data-sad-doc="w9"]').click();
  const fr = await D.p.waitForSelector('[data-sad-viewer="d1"] iframe[data-sad-frame]', { timeout: 5000 }).catch(() => null);
  const src = fr ? await fr.getAttribute('src') : '';
  const got = src ? await D.p.evaluate(async u => { const r = await fetch(u); return r.status + ' ' + r.headers.get('content-type'); }, src) : '';
  ok('W-9 opens in the in-page viewer (PDF frame on the signed link) — no new tab', !!fr && /\/object\/sign\/subportal-files\/u\/u_river\/w9-sample\.pdf/.test(src) && /^200 application\/pdf/.test(got) && D.ctx.pages().length === 1, src + ' ' + got);
  await D.p.click('[data-sad-close]');
  ok('✕ closes the viewer', !(await D.p.$('[data-sad-viewer]')));
  await card.locator('[data-sad-doc="license"]').click();
  await D.p.waitForSelector('[data-sad-viewer="d4"] img[data-sad-img]', { timeout: 5000 });
  await D.p.waitForFunction(() => { const i = document.querySelector('[data-sad-img]'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
  ok('a photo (license) opens as an image in the viewer', await D.p.evaluate(() => { const i = document.querySelector('[data-sad-img]'); return !!(i && i.naturalWidth > 0); }));
  if (SHOTS) await D.p.screenshot({ path: path.join(SHOTS, 'viewer-desktop.png') });
  await D.p.keyboard.press('Escape'); await D.p.click('[data-sad-close]').catch(() => {});
  ok('no page errors (desktop)', D.errs.length === 0, D.errs);
  await D.ctx.close();

  /* phone */
  const M = await ctxFor('phone');
  await login(M.p, 'office@staff.example', 'Office-Pass-1');
  const menu = await M.p.$('button[aria-label*="enu" i]'); if (menu) await menu.click().catch(() => {});
  await openPending(M.p);
  ok('phone: the card fits (no sideways scroll)', await M.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (SHOTS) { await M.p.locator('[data-sad-docs="u_river"]').scrollIntoViewIfNeeded(); await M.p.evaluate(() => window.scrollBy(0, -200)); await sleep(300); await M.p.screenshot({ path: path.join(SHOTS, 'pending-phone.png') });
    await M.p.locator('[data-sad-said="u_river"]').scrollIntoViewIfNeeded(); await sleep(200); await M.p.screenshot({ path: path.join(SHOTS, 'told-us-phone.png') });
    await M.p.locator('[data-sad-docs="u_river"] [data-sad-doc="insurance_general"]').click(); await M.p.waitForSelector('[data-sad-viewer]'); await sleep(400); await M.p.screenshot({ path: path.join(SHOTS, 'viewer-phone.png') }); }
  ok('no page errors (phone)', M.errs.length === 0, M.errs);
  await M.ctx.close();

  /* a sub never sees this */
  const S = await ctxFor('desktop');
  await login(S.p, 'bids@riverbend.example', 'Sub-Pass-1');
  await sleep(4000);
  const sb = await S.p.locator('body').innerText();
  ok('a signed-in sub sees no Pending Approvals, no other sub\'s files or answers', !/Pending Approvals/.test(sb) && !(await S.p.$('[data-sad-docs]')) && !/Delta Paint|deltapaint/.test(sb), sb.slice(0, 300));
  await S.ctx.close();
} finally { await browser.close(); }

/* the built bundle is the one with this change */
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'), bm = /src="\.\/assets\/(index-[A-Za-z0-9_-]+\.js)"/.exec(html);
ok('the bid site bundle has SUBAPPRDOCS', bm && /data-sad-docs/.test(fs.readFileSync(path.join(BUILD, 'assets', bm[1]), 'utf8')));
const n = R.filter(Boolean).length; console.log('SUBAPPRDOCS ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
