// test_MKTPHOTOS.mjs <build-dir> — patch MKTPHOTOS (owner 12/28: "Marketing should be able to see all our photos for all jobs active and completed").
// An admin and the Marketing Manager open GrayCo Photos on the same made-up company: he must have every job photo the admin has — also the
// first visit's (filed under the lead) and CompanyCam's. Then as he uses it: All / Active / Completed, search, scrolling, a picture that cannot
// be opened, full size, from a job, 🏗 Jobs & photos; no money; no refused call; the post picker unchanged. Both kinds of sign-in.
// WHO=phone = on a phone; WHO=two = the employee whose position is Marketing Manager. GC_SHOTS = a folder for pictures.
import path from 'path'; import { createRequire } from 'module';
const SHOTS = process.env.GC_SHOTS || '', WHO = process.env.WHO || 'pc', PHONE = WHO === 'phone', TWO = WHO === 'two', VP = PHONE ? { mobile: true } : {};
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + String(JSON.stringify(info)).slice(0, 600) : '')); } };
const MM1 = 'mm@demo.example', MM2 = 'mmtwo@demo.example', ADMIN = 'demo_29@example.com', MM_EMAIL = TWO ? MM2 : MM1;
ACCOUNTS[MM1] = { pw: 'Mm-Correct-1', id: 'u-mm', role: 'staff' }; ACCOUNTS[MM2] = { pw: 'Mm-Correct-1', id: 'u-mmtwo', role: 'staff' };
const STAFF = { [ADMIN]: { email: ADMIN, name: 'Demo Admin', role: 'admin', active: true, profile: null, mkt_active: false },
  [MM1]: { email: MM1, name: 'Demo Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true }, [MM2]: { email: MM2, name: 'Demo Marketing Two', role: 'staff', active: true, profile: null, mkt_active: false } };
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };
/* ── made-up company ── */
const NOW = Date.now(), day = d => new Date(NOW - d * 864e5).toISOString(), sb = n => 'sb:crm-files/' + n, HX = c => c.repeat(64), AWAY = new Set(['ash.jpg']);
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Admin', email: ADMIN, role: 'Admin' }, { id: 'u3', name: 'Demo Marketing', email: MM1, role: 'Marketing Manager' }, { id: 'u5', name: 'Demo Marketing Two', email: MM2, role: 'Marketing Manager' }, { id: 'u4', name: 'Demo PM', email: 'pm@demo.example', role: 'Project Manager' }]);
  cset('projects', [
    { id: 'JA', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN 38135', status: 'Active', type: 'Remodel', autoPO: 'GC-1', pm: 'Demo PM', contract: 54321, leadId: 'L1', ccProjectId: '501', ccMoreIds: ['502'], createdAt: day(80), notes: 'Balance $54,321' },
    { id: 'JC', name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN 38104', status: 'Completed', type: 'Roofing', pm: 'Demo PM', contract: 65432, completedAt: day(200), createdAt: day(300), marketingOk: true },
    { id: 'JZ', name: 'Demo Ash Bath', client: 'Demo Ash', address: '300 Demo Ash Ln, Memphis, TN 38111', status: 'Closed', type: 'Bath', createdAt: day(700) },
    { id: 'PRJcc_503', name: 'Demo Fir Deck', client: 'Demo Fir', address: '400 Demo Fir Rd, Cordova, TN 38016', status: 'In Progress', type: 'Deck', createdAt: day(40) },
    { id: 'JR', name: 'Demo Pine Porch', client: 'Demo Pine', address: '500 Demo Pine St, Memphis, TN 38104', status: 'Active', type: 'Porch', completedAt: day(300), createdAt: day(500) },   /* reopened */
    { id: 'JV', name: 'Demo Bay Shed', client: 'Demo Bay', address: '600 Demo Bay St, Memphis, TN 38104', status: 'Completed', archived: true, type: 'Shed', ccUrl: 'https://app.companycam.com/projects/505', createdAt: day(500) }]);
  cset('leads', [{ id: 'L1', name: 'Demo Oak', stage: 'Won' }, { id: 'L2', name: 'Demo Elm', stage: 'Won', projectId: 'JC', companyCamUrl: 'https://app.companycam.com/projects/504' }]);
  const G = [{ id: 'g-act', jobId: 'JA', ref: sb('act.jpg'), thumbRef: sb('act_t.jpg'), tag: 'During', note: 'Cabinets in, balance $54,321 due', at: day(2), by: 'Demo PM', shared: false },
    { id: 'g-mark', jobId: 'JA', ref: sb('mark.jpg'), annotatedRef: sb('mark_a.jpg'), thumbRef: sb('mark_t.jpg'), tag: 'Damage', at: day(3) }, { id: 'g-lead', jobId: 'L1', ref: sb('lead.jpg'), tag: 'Before', at: day(60), note: 'First visit' },
    { id: 'g-arch', jobId: 'JZ', ref: sb('ash.jpg'), thumbRef: sb('ash_t.jpg'), tag: 'After', at: day(600), qArchive: { zip: 'z' } }, { id: 'g-lead2', jobId: 'L2', ref: sb('lead2.jpg'), tag: 'Before', at: day(320) }, { id: 'g-re', jobId: 'JR', ref: sb('re.jpg'), tag: 'Punch', at: day(400) }, { id: 'g-av', jobId: 'JV', ref: sb('av.jpg'), hash: HX('d'), source: 'sub', by: 'Demo Sub (sub)', at: day(401) }, { id: 'g-av2', jobId: 'JV', ref: sb('av.jpg'), hash: HX('d'), at: day(402), addedAt: day(1) }, { id: 'g-avm', jobId: 'JV', ref: sb('avm.jpg'), source: 'marketing', shared: false, at: day(403) }, { id: 'ccf_9106', jobId: 'JV', ccId: '9106', source: 'ccflag', shared: false, at: day(2) },
    { id: 'x-del', jobId: 'JA', ref: sb('xdel.jpg'), deleted: true, at: day(1) }];
  for (let i = 0; i < 90; i++) G.push({ id: 'e' + i, jobId: 'JC', ref: sb('elm' + i + '.jpg'), thumbRef: sb('elm_t' + i + '.jpg'), tag: i % 2 ? 'After' : 'Before', shared: i !== 5, at: day(205 + i), by: 'Demo PM' });
  cset('gc_photos', G);
  const sec = n => Math.floor(NOW / 1000 - n * 86400), im = id => 'https://img.cc.test/old/' + id + '.jpg', th = id => 'https://img.cc.test/old/t' + id + '.jpg', P = {};
  const cc = (pid, ph, g) => { cset('ccidx:' + pid, { v: 1, pid, done: true, n: ph.length, u: ['Demo Crew'], ph, g: g || {} }); P[pid] = [ph.length, ph[0][1], ph[0][3]]; };
  cc('501', [[9101, sec(6), im(9101), th(9101), 0, 'During', ''], [9102, sec(7), im(9102), th(9102), 0, '', '']], { 9101: [HX('1') + '.jpg', HX('2') + '.jpg', 1000] }); cc('502', [[9103, sec(8), im(9103), th(9103), 0, 'After', '']]); cc('503', [[9104, sec(9), im(9104), th(9104), 0, '', '']]); cc('504', [[9105, sec(330), im(9105), th(9105), 0, 'Before', '']]);
  cc('505', [[9106, sec(410), im(9106), th(9106), 0, 'After', '']].concat(Array.from({ length: 15 }, (_, i) => [9201 + i, sec(420 + i), im(9201 + i), th(9201 + i), 0, '', ''])), { 9106: [HX('3') + '.jpg', HX('4') + '.jpg', 1000, sec(20)] });   /* one CompanyCam deleted, we kept our copy; 15 whose links ran out */
  cset('ccidx', { v: 1, at: new Date().toISOString(), n: 6, p: P, feed: [] }); cset('invs', [{ id: 'I1', pid: 'JA', number: '1001', status: 'sent', amount: 100 }]); cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: day(1) } } });
}
seed();
/* ── the functions, in this process, against the same database ── */
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN, COMPANYCAM_TOKEN: 'T'.repeat(40), CC_BACKOFF_MS: '0' });
['ANTHROPIC_API_KEY', 'STAFF_EMAILS', 'GOOGLE_SA_EMAIL', 'GOOGLE_SA_KEY'].forEach(k => delete process.env[k]);
const inbox = new Map([['probe', { key: 'probe', value: 1, updated_at: new Date().toISOString() }]]);
const mails = [];
function J(st, body){ return { ok: st >= 200 && st < 300, status: st, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(4), headers: { get: () => 'application/json' } }; }
function keysOf(q){ if (q.startsWith('eq.')) return [decodeURIComponent(q.slice(3))]; if (q.startsWith('in.(')) return q.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return null; }
let tick = 0; const stampI = () => new Date(Date.now() + (++tick)).toISOString();
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  let body = null; try { body = typeof init.body === 'string' && /^[\[{]/.test(init.body) ? JSON.parse(init.body) : init.body; } catch (e) { body = init.body; }
  if (u.host === 'api.resend.com') { mails.push(body); return J(200, { id: 'm' + mails.length }); }
  if (u.host === 'api.companycam.com') { const id = u.pathname.split('/').pop(); return id === '9104' ? J(404, {}) : J(200, { id: +id, uris: [{ type: 'web', uri: 'https://img.cc.test/fresh/' + id + '.jpg' }, { type: 'thumbnail', uri: 'https://img.cc.test/fresh/t' + id + '.jpg' }] }); }
  if (u.host !== 'fn.sb.test') return J(404, { error: 'offline' });
  if (u.pathname === '/auth/v1/user') { const e = emailOfTok(String(hd.Authorization || hd.authorization || '').replace('Bearer ', '')); return e ? J(200, { id: ACCOUNTS[e].id, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3), role = (u.searchParams.get('role') || '').slice(3); let rows = e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF); if (role) rows = rows.filter(r => r.role === role); return J(200, rows.map(r => Object.assign({}, r))); }
  if (u.pathname === '/storage/v1/object/sign/crm-files') return J(200, (body.paths || []).map(x => AWAY.has(x) ? { path: x, error: 'not found', signedURL: null } : { path: x, error: null, signedURL: '/object/sign/crm-files/' + x + '?token=t' }));
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return J(200, { signedURL: '/object/sign/' + u.pathname.split('/sign/')[1] + '?token=t' });
  if (u.pathname.startsWith('/storage/v1/')) return J(200, { Key: 'ok' });
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); const rows = (ks || [...cloud.keys()]).map(k => cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })); return J(200, rows); }
    if (m === 'POST' || m === 'PATCH') { const rows = Array.isArray(body) ? body : [body]; rows.forEach(b => { let v = b.value; if (typeof v === 'string' && /^[\[{]/.test(v) && !['gc_office_tasks', 'gc_approval_queue'].includes(b.key)) { try { v = JSON.parse(v); } catch (e) {} } cset(b.key || (u.searchParams.get('key') || '').slice(3), v); }); return J(m === 'POST' ? 201 : 200, []); }
    if (m === 'DELETE') return J(204, []);
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv' || u.pathname === '/rest/v1/gc_social_tokens') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); return J(200, (ks || [...inbox.keys()]).map(k => inbox.get(k)).filter(Boolean)); }
    const k0 = (keysOf(u.searchParams.get('key') || '') || [])[0];
    if (m === 'PATCH') { const at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''), cur = inbox.get(k0); if (!cur || (at && cur.updated_at !== at)) return J(200, []); inbox.set(k0, { key: k0, value: body.value, updated_at: stampI() }); return J(200, [inbox.get(k0)]); }
    const b = Array.isArray(body) ? body[0] : body; if (b && b.key) inbox.set(b.key, { key: b.key, value: b.value, updated_at: stampI() }); return J(201, b ? [inbox.get(b.key)] : []);
  }
  if (u.pathname === '/rest/v1/gc_news_suppress') return J(200, []);
  return J(m === 'GET' ? 200 : 201, []);
};
const F = path.join(build, 'netlify/functions'), LIVE = {};
['soc', 'mkt', 'mkt2', 'referral', 'portal', 'staff-admin', 'x10', 'comms', 'bid-inbox', 'website-intake', 'plan-nightly', 'cust-care', 'portal-extra', 'social-post', 'send-email', 'mkt-report', 'review-queue', 'mkt-public', 'ai-assist', 'integrations', 'lead-source', 'mail-center', 'texts', 'photo-tag', 'automation-pause', 'storage-usage', 'crm-health', 'mkt-feat'].forEach(n => { try { LIVE[n] = require(F + '/' + n + '.js'); } catch (e) { if (!/Cannot find module/.test(String(e))) console.log('  (not loadable: ' + n + ': ' + String(e).slice(0, 80) + ')'); } });
let DOWN = false; const seen = [], calls = [];
async function fnRoute(c, who){
  await c.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname.startsWith('/.netlify/functions/'); }, async r => {
    const req = r.request(), u = new URL(req.url()), name = u.pathname.split('/').pop(), h = req.headers();
    if (DOWN && who === 'mm' && name === 'soc') return r.abort();
    const mod = LIVE[name]; let op = ''; try { const b = JSON.parse(req.postData() || '{}'); op = b.op || b.action || ''; if (b.action && b.op) op = b.action + '.' + b.op; } catch (e) {}
    if (!mod) { calls.push({ who, name, op, status: 'nofn', t: Date.now() }); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    const ev = { httpMethod: req.method(), path: u.pathname, headers: Object.assign({ origin: 'https://app.local' }, h), queryStringParameters: Object.fromEntries(u.searchParams), body: req.postData() || '' };
    let res; try { res = await mod.handler(ev); } catch (e) { res = { statusCode: 500, body: JSON.stringify({ error: 'THROW ' + String(e && e.message) }) }; }
    res = res || { statusCode: 500, body: '{"error":"no response"}' };
    const bodyTxt = res.isBase64Encoded ? '' : String(res.body || '');
    calls.push({ who, name, op, status: res.statusCode, t: Date.now() });
    if (/utok-u-mm(two)?-/.test(h.authorization || '')) seen.push({ where: 'fn:' + name + ':' + op, status: res.statusCode, body: bodyTxt });
    return r.fulfill({ status: res.statusCode || 200, headers: Object.assign({ 'content-type': 'application/json' }, res.headers || {}), body: bodyTxt });
  });
}
const MM_KEYS = ['users', 'gc_company_address', 'gc_epoch', 'gc_mkt_admin', 'gc_automation_pause', 'customers'];   /* MMCUST (owner 11/10): customers too */   /* docs/marketing-role.sql (users: until MKTFIX6 drops it) */
async function dbRoutes(c, isMM){
  await c.ctx.route(u => /supabase\.co$/.test(new URL(u).host), async r => {
    const req = r.request(), u = new URL(req.url()), a = req.headers()['authorization'] || '', e = emailOfTok(a.replace(/^Bearer /, ''));
    const Jr = (st, b) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname.startsWith('/auth/')) return r.fallback();
    if (u.pathname === '/rest/v1/gc_staff') return Jr(200, e && STAFF[e] ? [STAFF[e]] : e ? [{ email: e, role: ACCOUNTS[e].role, active: true, name: '' }] : []);
    if (!isMM || !/utok-u-mm-/.test(a)) return r.fallback();
    /* the database answers him like docs/marketing-role.sql: four keys to read, nothing to write */
    let out;
    if (u.pathname === '/rest/v1/gc_kv' && req.method() === 'GET') { const ks = keysOf(u.searchParams.get('key') || '') || [...cloud.keys()]; out = ks.filter(k => MM_KEYS.includes(k)).map(k => cloud.get(k)).filter(Boolean).map(x => ({ key: x.key, value: x.value, updated_at: x.updated_at })); }
    else if (req.method() === 'GET' || req.method() === 'HEAD') out = [];
    else return Jr(403, { code: '42501', message: 'new row violates row-level security policy' });
    seen.push({ where: 'db:' + u.pathname, status: 200, body: JSON.stringify(out) });
    return Jr(200, out);
  });
}
async function launch(email){
  let c, tries = 0;
  for (;;) { try { c = await computer(email.split('@')[0], Object.assign({ build }, VP)); break; } catch (e) { if (++tries > 4) throw e; await sleep(5000); } }
  await fnRoute(c, email === MM_EMAIL ? 'mm' : 'admin'); await dbRoutes(c, email === MM1);
  await signIn(c, email, 14000);
  return c;
}
async function until(fn, ms = 30000){ const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; }
/* pictures: drawn, one colour each; CompanyCam's old links 9102 and 9104 have run out */
async function pics(c){ await c.ctx.route(u => /\/storage\/v1\/object\/sign\//.test(new URL(u).pathname) || new URL(u).host === 'img.cc.test', r => { const w = r.request().url(); if (/old\/t?(910[24]|92\d\d)/.test(w)) return r.fulfill({ status: 403, body: '' }); const n = [...w.split('?')[0]].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 360, 7); r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(' + (90 + n % 90) + ',28%,78%)"/><path d="M120 480V280L400 120l280 160v200z" fill="hsl(' + (20 + n % 60) + ',35%,52%)"/><path d="M340 480V350h120v130z" fill="#5b4636"/></svg>' }); }); }
/* 1. what an admin has in GrayCo Photos, job by job (the app's own lists) */
let WANT = [], SEC = {}; { const a = await launch(ADMIN), p = a.page(); await until(() => p.evaluate(() => !!(window._gcPhotos && window._gcPhotos.items().filter(x => x.kind === 'job').length === 6)), 40000); await p.evaluate(() => window._setView('allphotos')); await until(() => p.evaluate(() => window._gcPhotos.records().length >= 95), 40000); await sleep(1500);
  WANT = await p.evaluate(async () => { const G = window._gcPhotos, out = {}; for (const it of G.items().filter(x => x.kind === 'job')) { (G.psJobPhotos(it.id) || []).forEach(r => { out[r.id] = it.section; }); (await G.ccPick(it.id)).forEach(r => { out[r.id] = it.section; }); } return out; }); SEC = WANT; WANT = Object.keys(SEC).sort(); await a.close(); }
ok(WANT.length === 119 && WANT.includes('cc_9105') && WANT.includes('g-lead'), 'an admin has 119 job photos in GrayCo Photos', WANT.length);
/* 2. the Marketing Manager */
calls.length = 0; const c = await launch(MM_EMAIL), p = c.page(); await pics(c); const T0 = Date.now();
const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
const shot = async n => { if (SHOTS) await p.screenshot({ path: SHOTS + '/mkp_' + WHO + '_' + n + '.png' }).catch(() => {}); };
const open = async () => { if (PHONE) { await sleep(4000); try { await p.locator('[data-t="photos"]:visible').first().tap({ timeout: 8000 }); } catch (e) { return false; } return !!(await until(() => p.locator('[data-a="mka-pf"]').first().click({ trial: true, timeout: 1500 }).then(() => true), 15000)); }   /* on the screen, not under his Home */ const b = p.locator('nav button, aside button, [role="navigation"] button, .gc-mmnav button').filter({ hasText: 'GrayCo Photos' }).first(); if (!(await b.isVisible().catch(() => false))) { const m = p.locator('button[aria-label*="menu" i], button:has-text("☰"), button:has-text("Menu")').first(); if (await m.isVisible().catch(() => false)) { await m.click(); await sleep(700); } } for (let i = 0; i < 4; i++) { try { await b.click({ timeout: 8000 }); return true; } catch (e) { if (i === 3) console.log('   (' + String(e.message).replace(/\s+/g, ' ').slice(0, 400) + ')'); await sleep(1500); } } return false; };
const tap = async sel => { try { await p.locator(sel).first().click({ timeout: 8000 }); return true; } catch (e) { return false; } };
const ids = () => p.evaluate(() => [...document.querySelectorAll('[data-a="mka-big"][data-id]')].map(b => b.getAttribute('data-id')).filter(Boolean)), text = () => p.evaluate(() => (document.getElementById('gc-mk-mount') || document.body).innerText);
ok(await open(), '📸 GrayCo Photos is in his menu'); ok(await until(async () => (await ids()).length >= 60, 40000), 'the newest pictures show', (await ids()).length); await sleep(1500); await shot('all');
ok(/119 photos/.test(await text()), 'it says 119 photos, as many as the admin has', ((await text()).match(/\d+ photos/) || [])[0]);
ok(await until(() => p.evaluate(() => { const I = [...document.querySelectorAll('[data-mka-grid] img')].slice(0, 6); return I.length === 6 && I.every(i => i.naturalWidth > 0); }), 8000), 'the first pictures open, also a CompanyCam link that had run out');
ok(await p.evaluate(() => { const b = document.querySelector('[data-id="cc_9104"]'); return !!b && /can.t be opened/.test(b.innerText) && !b.querySelector('img'); }), 'a picture that is gone says so in plain words');
if (PHONE) { await sleep(6000); ok(await p.evaluate(() => { const b = document.querySelector('#gc-fh-tabs [data-t="photos"]'); return document.documentElement.classList.contains('_fieldmode') && !document.getElementById('_gcJobPick') && !!b && b.offsetWidth > 0; }), 'the page he tapped stays: no Home over it, the app bar is still there'); }
/* he scrolls: the rest comes by itself */
for (let i = 0; i < 12 && (await ids()).length < 119; i++) { await p.evaluate(() => { const b = document.querySelector('[data-a="mka-more"]'); if (b) b.scrollIntoView({ block: 'center' }); }); await sleep(700); }
const HAVE = (await ids()).sort(); ok(JSON.stringify(HAVE) === JSON.stringify(WANT), 'he has every photo the admin has, and no other', { missing: WANT.filter(x => !HAVE.includes(x)), extra: HAVE.filter(x => !WANT.includes(x)) });
for (let i = 0; i < 16; i++) { await p.evaluate(k => { const b = document.querySelector('[data-id="cc_' + k + '"]'); if (b) b.scrollIntoView({ block: 'center' }); }, 9201 + Math.min(i, 14)); await sleep(150); }
ok(await until(() => p.evaluate(() => Array.from({ length: 15 }, (_, i) => document.querySelector('[data-id="cc_' + (9201 + i) + '"] img')).every(i => i && i.naturalWidth > 0)), 15000), '15 CompanyCam links that had run out at once: all of them come back', await p.evaluate(() => Array.from({ length: 15 }, (_, i) => (document.querySelector('[data-id="cc_' + (9201 + i) + '"]') || {}).innerText)));
const secSame = async k => JSON.stringify((await ids()).sort()) === JSON.stringify(WANT.filter(x => SEC[x] === k)), rest = async () => { for (let i = 0; i < 8 && await p.locator('[data-a="mka-more"]').count(); i++) { await p.evaluate(() => { const b = document.querySelector('[data-a="mka-more"]'); if (b) b.scrollIntoView({ block: 'center' }); }); await sleep(700); } };
/* All / Active / Completed */
ok(await tap('[data-a="mka-pf"][data-k="active"]') && await until(async () => /\b8 photos/.test(await text()), 9000), 'Active: the photos of the jobs going on'); const act = (await ids()).sort(); ok(act.join() === ['cc_9101', 'cc_9102', 'cc_9103', 'cc_9104', 'g-act', 'g-lead', 'g-mark', 'g-re'].join() && await secSame('Active'), '… the ones the admin has under Active: a reopened job, GrayCo, first visit and CompanyCam', act); await shot('active');
ok(await tap('[data-a="mka-pf"][data-k="done"]') && await until(async () => /\b111 photos/.test(await text()), 9000), 'Completed: the photos of the finished jobs'); await shot('done'); await rest(); ok(await secSame('Completed'), '… the ones the admin has under Completed, an archived job too', (await ids()).length);
ok(await p.evaluate(() => [...document.querySelectorAll('[data-a="mka-pf"]')].map(b => b.innerText.replace(/\s+/g, ' ').trim()).join('|')) === 'All 119|Active 8|Completed 111', 'the three choices say how many');
await tap('[data-a="mka-pf"][data-k="all"]'); await sleep(900);
/* no signal for a moment */
DOWN = true; await tap('[data-mka-pq]'); await p.keyboard.type('demo fir', { delay: 40 }); ok(await until(async () => /Not loaded/.test(await text()), 9000), 'no signal: it says so'); DOWN = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); ok(await until(async () => /\b1 photo\b/.test(await text()), 9000), '… and when it is back the photos come by themselves'); await p.locator('[data-mka-pq]').fill('', { timeout: 8000 }).catch(() => {}); await until(async () => /\b119 photos/.test(await text()), 9000);
/* search keeps the box and what he types */
await tap('[data-mka-pq]'); await p.keyboard.type('demo ash', { delay: 60 }); ok(await until(async () => /\b1 photo\b/.test(await text()), 9000) && await p.evaluate(() => document.activeElement.hasAttribute('data-mka-pq') && document.activeElement.value === 'demo ash'), 'search finds an old finished job, the box keeps what he types');
await tap('[data-a="mka-big"][data-id="g-arch"]'); ok(await until(async () => /put away/.test(await text()) && await p.evaluate(() => { const i = document.querySelector('[data-mka-full]'); return !!i && i.naturalWidth > 0; }), 9000), 'its full size was put away: the small one stays, and it says so'); await tap('[data-mka-big] [data-id=""]'); await sleep(500);
await p.locator('[data-mka-pq]').fill('', { timeout: 8000 }).catch(() => {}); await until(async () => /\b119 photos/.test(await text()), 9000);
/* full size: marked-up, CompanyCam, Older, Save */
await tap('[data-a="mka-big"][data-id="g-mark"]'); ok(await until(() => p.evaluate(() => { const i = document.querySelector('[data-mka-full]'); return !!i && /mark_a/.test(i.src) && i.naturalWidth > 0; }), 9000), 'full size: the marked-up picture'); await shot('big');
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), tap('[data-a="mka-save"]')]); ok(!!dl, 'Save photo saves it');
await p.locator('[data-mka-big] button').filter({ hasText: 'Older' }).click().catch(() => {}); ok(await until(() => p.evaluate(h => { const i = document.querySelector('[data-mka-full]'); return !!i && i.src.includes(h) && i.naturalWidth > 0; }, HX('1')), 9000), 'Older: the CompanyCam photo, from our own copy');
await p.locator('[data-mka-big] button').filter({ hasText: 'Older' }).click().catch(() => {}); ok(await until(() => p.evaluate(() => { const i = document.querySelector('[data-mka-full]'); return !!i && /fresh\/9102/.test(i.src) && i.naturalWidth > 0; }), 9000), 'and one whose CompanyCam link had run out opens with a fresh one'); await tap('[data-mka-big] [data-id=""]');
/* from a job, and 🏗 Jobs & photos */
await p.evaluate(() => window._setView('mmt_active')); ok(await until(() => p.evaluate(() => { const j = document.querySelector('[data-mka-job="JA"]'); return !!j && /6 photos/.test(j.innerText); }), 15000), 'Active jobs counts them all');
await tap('[data-mka-job="JA"] [data-a="mka-ph"]'); ok(await until(async () => /\b6 photos/.test(await text()) && (await ids()).length === 6, 9000), 'Photos on a job: its 6 photos', await ids());
await p.evaluate(() => window._setView('mmt_jobs')); await tap('[data-a="mmj-filter"][data-k="done"]'); ok(await tap('[data-a="mmj-open"][data-id="JC"]') && await until(async () => /Photos \(92\)/.test(await text()) && await p.evaluate(() => document.querySelectorAll('[data-a="mka-big"] img').length >= 50), 9000), 'Jobs & photos: a finished job with its 92 photos', (await text()).slice(-300)); await shot('job');
ok(await p.evaluate(() => { const i = document.querySelector('[data-a="mka-big"] img'); return !!i && i.naturalWidth > 0; }), '… and they open');
/* safety */
const all = seen.filter(x => /soc:mm_(jobsfull|files|photos)/.test(x.where)).map(x => x.body).join('\n'); ok(all && !/54,?321|65,?432|"contract"/.test(all) && !/54,?321|65,?432/.test(await text()), 'no money in any answer or on the screen');
if (!TWO) ok(await p.evaluate(async () => { await window._gcMMData.load(true); const L = window._gcMMData.photos(); return L.length >= 89 && new Set(L.map(x => x.jobId)).size > 1; }), 'the pictures he can pick for a post: every job, no customer OK needed (owner 12/28, patch MKTEITHER)');
await p.evaluate(() => { try { window._crm.invoices = [{ id: 'I1', pid: 'JA' }]; } catch (e) {} }); await sleep(Math.max(0, 27000 - (Date.now() - T0))); await p.evaluate(() => window._gcRef && window._gcRef.applyPending && window._gcRef.applyPending()); await sleep(1500);
const no = calls.filter(x => x.status === 403 && /^(soc|referral)$/.test(x.name) && (!TWO || /mm_/.test(x.op) || x.name === 'referral')); ok(!no.length, 'no call of his is refused (the referral question in the background too)', no.map(x => [x.name, x.op]).slice(0, 6));
const nf = calls.filter(x => x.op === 'mm_files').length; ok(nf < 20 && !calls.some(x => x.op === 'mm_file'), 'few calls', { files: nf, photos: calls.filter(x => x.op === 'mm_photos').length });
ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'nothing hangs off the side of the screen'); ok(!errs.length, 'no page errors', errs);
console.log('MKTPHOTOS ' + WHO + ': ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
