// test_MKTADDPHOTO.mjs <build-dir> — patch MKTADDPHOTO (owner 12/28: "Marketing can upload their photos into our Grayco photos too").
// The Marketing Manager does what he would do on his GrayCo Photos page: Add photos, three pictures from the phone (one taken upright, with its
// day in it), picks a finished job, Save; a picture without a job; from a job, where the signal goes away in the middle, he closes the page, opens
// it again and tries again; the answer that got lost; changes and removes his own; drops files (computer). Then an admin opens GrayCo Photos and
// sees them on those jobs, with who added them, the album, and brings the removed one back. WHO=pc | phone | two | roles. GC_SHOTS = a folder for pictures.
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
const NOW = Date.now(), day = d => new Date(NOW - d * 864e5).toISOString(), sb = n => 'sb:crm-files/' + n, HX = c => c.repeat(64);
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Admin', email: ADMIN, role: 'Admin' }, { id: 'u3', name: 'Demo Marketing', email: MM1, role: 'Marketing Manager' }, { id: 'u5', name: 'Demo Marketing Two', email: MM2, role: 'Marketing Manager' }, { id: 'u4', name: 'Demo PM', email: 'pm@demo.example', role: 'Project Manager' }]);
  cset('projects', [
    { id: 'JA', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN 38135', status: 'Active', type: 'Remodel', pm: 'Demo PM', contract: 54321, createdAt: day(80) },
    { id: 'JC', name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN 38104', status: 'Completed', type: 'Roofing', pm: 'Demo PM', contract: 65432, completedAt: day(200), createdAt: day(300), marketingOk: true }]
    .concat(['Fir', 'Pine', 'Ash', 'Bay', 'Cedar', 'Birch', 'Maple', 'Holly', 'Poplar'].map((n, i) => ({ id: 'JM' + i, name: 'Demo ' + n + ' Job', client: 'Demo ' + n, address: (300 + i) + ' Demo ' + n + ' Ln, Memphis, TN 38111', status: i % 2 ? 'Completed' : 'Active', type: 'Bath', createdAt: day(100 + i) }))));
  cset('leads', []); cset('gc_photos', [{ id: 'g1', jobId: 'JA', ref: sb(HX('a') + '.jpg'), thumbRef: sb(HX('a') + '.jpg'), tag: 'During', note: 'Demo note', at: day(2), by: 'Demo PM', shared: true }]);
  cset('invs', [{ id: 'I1', pid: 'JA', number: '1001', status: 'sent', amount: 100 }]); cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: day(1) } } });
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
  if (u.pathname.startsWith('/storage/v1/object/crm-files/') && m === 'POST') { FILES.set(u.pathname.split('/').pop(), Buffer.from(init.body)); return J(200, { Key: 'ok' }); }
  if (u.pathname.startsWith('/storage/v1/')) return J(200, { Key: 'ok' });
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); const rows = (ks || [...cloud.keys()]).map(k => cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })); return J(200, rows); }
    if (m === 'PATCH' && u.searchParams.get('updated_at')) { const k = decodeURIComponent((u.searchParams.get('key') || '').slice(3)), cur = cloud.get(k); if (!cur || cur.updated_at !== u.searchParams.get('updated_at').replace(/^eq\./, '')) return J(200, []); let v = body.value; if (typeof v === 'string' && /^[\[{]/.test(v)) v = JSON.parse(v); cloud.set(k, { key: k, value: v, updated_at: body.updated_at }); return J(200, [cloud.get(k)]); }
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
const FILES = new Map(); let DOWN = false, AFTER = -1, LOSE = false; const seen = [], calls = [];
async function fnRoute(c, who){
  await c.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname.startsWith('/.netlify/functions/'); }, async r => {
    const req = r.request(), u = new URL(req.url()), name = u.pathname.split('/').pop(), h = req.headers();
    if (DOWN && who === 'mm' && name === 'soc') return r.abort();
    if (who === 'mm' && AFTER >= 0 && /mm_addphoto/.test(req.postData() || '') && AFTER-- === 0) { DOWN = true; return r.abort(); }
    const mod = LIVE[name]; let op = ''; try { const b = JSON.parse(req.postData() || '{}'); op = b.op || b.action || ''; if (b.action && b.op) op = b.action + '.' + b.op; } catch (e) {}
    if (!mod) { calls.push({ who, name, op, status: 'nofn', t: Date.now() }); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    const ev = { httpMethod: req.method(), path: u.pathname, headers: Object.assign({ origin: 'https://app.local' }, h), queryStringParameters: Object.fromEntries(u.searchParams), body: req.postData() || '' };
    let res; try { res = await mod.handler(ev); } catch (e) { res = { statusCode: 500, body: JSON.stringify({ error: 'THROW ' + String(e && e.message) }) }; }
    res = res || { statusCode: 500, body: '{"error":"no response"}' };
    const bodyTxt = res.isBase64Encoded ? '' : String(res.body || '');
    calls.push({ who, name, op, status: res.statusCode, t: Date.now() });
    if (LOSE && op === 'mm_addphoto') { LOSE = false; return r.abort(); }   /* saved, but the answer never comes */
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
/* the stored pictures as they were sent; the rest is drawn */
async function pics(c){ await c.ctx.route(u => /\/storage\/v1\/object\/(sign|authenticated)\//.test(new URL(u).pathname), r => { const w = r.request().url(), n = decodeURIComponent(w.split('?')[0].split('/').pop()), f = FILES.get(n), h = { 'access-control-allow-origin': '*' };
  if (r.request().method() === 'POST') return r.fallback(); if (f) return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: h, body: f });
  return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: h, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#cfe3d0"/><path d="M120 480V280L400 120l280 160v200z" fill="#b98b62"/><path d="M340 480V350h120v130z" fill="#5b4636"/></svg>' }); }); }
/* a camera's picture: 12 MP, lying on its side with "turn me" and the day in it (EXIF) */
function exif(jpg, orient, when){ const t = Buffer.alloc(8 + 2 + 24 + 4 + 2 + 12 + 4 + 20); t.write('II', 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4); t.writeUInt16LE(2, 8);
  t.writeUInt16LE(0x0112, 10); t.writeUInt16LE(3, 12); t.writeUInt32LE(1, 14); t.writeUInt16LE(orient, 18); t.writeUInt16LE(0x8769, 22); t.writeUInt16LE(4, 24); t.writeUInt32LE(1, 26); t.writeUInt32LE(38, 30);
  t.writeUInt16LE(1, 38); t.writeUInt16LE(0x9003, 40); t.writeUInt16LE(2, 42); t.writeUInt32LE(20, 44); t.writeUInt32LE(56, 48); t.write(when + '\0', 56, 'latin1');
  const p = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]), h = Buffer.alloc(4); h.writeUInt16BE(0xffe1, 0); h.writeUInt16BE(p.length + 2, 2); return Buffer.concat([jpg.subarray(0, 2), h, p, jpg.subarray(2)]); }
const draw = (p, n, w, h, type) => p.evaluate(async ([n, w, h, type]) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const x = k.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'hsl(' + (190 + n * 7 % 30) + ',45%,82%)'); g.addColorStop(1, 'hsl(95,30%,' + (60 + n % 20) + '%)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'hsl(' + (20 + n * 23 % 40) + ',38%,' + (45 + n * 5 % 25) + '%)'; x.beginPath(); x.moveTo(w * .15, h * .85); x.lineTo(w * .15, h * .45); x.lineTo(w * .5, h * .18); x.lineTo(w * .85, h * .45); x.lineTo(w * .85, h * .85); x.fill(); x.fillStyle = '#5b4636'; x.fillRect(w * .43, h * .6, w * .14, h * .25); x.fillStyle = '#eef6fb'; x.fillRect(w * .23, h * .55, w * .13, h * .13); x.fillRect(w * .64, h * .55, w * .13, h * .13); const b = await new Promise(r => k.toBlob(r, type || 'image/jpeg', .9)), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }, [n, w, h, type]).then(b => Buffer.from(b, 'base64'));

/* WHO=roles (test_MKTADDROLES.mjs, the check of 12/28): the two Marketing Managers add at the same moment (25 pictures and 5, one of them the same)
   while an admin's page that has been open the whole time saves over a slow line; an archived job, a picture without a job; then who sees them:
   the admin, the job's project manager, the office, a superintendent. */
if (WHO === 'roles') {
  const PM = 'demo_548@example.com', OFF = 'office@example.com', SUP = 'demo_853@example.com';
  [[PM, 'Demo PM', 'staff', null], [OFF, 'Office Demo', 'staff', 'office'], [SUP, 'Demo Super', 'staff', 'superintendent']].forEach(x => { STAFF[x[0]] = { email: x[0], name: x[1], role: x[2], active: true, profile: x[3], mkt_active: false }; ACCOUNTS[x[0]].name = x[1]; });
  cset('users', cget('users').filter(u => u.id !== 'u4').concat([{ id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager' }, { id: 'u6', name: 'Office Demo', email: OFF, role: 'Office Admin' }, { id: 'u7', name: 'Demo Super', email: SUP, role: 'Superintendent' }]));
  cset('projects', cget('projects').map(j => j.id === 'JA' ? Object.assign(j, { superintendent: 'Demo Super' }) : j.id === 'JC' ? Object.assign(j, { pm: 'Demo Other' }) : j).concat([{ id: 'JZ', name: 'Demo Archive Bath', client: 'Demo Old', address: '500 Demo Old Rd, Memphis, TN 38111', status: 'Closed', archived: true, pm: 'Demo Other', type: 'Bath', completedAt: day(700), createdAt: day(900) }]));
  const until2 = until, list = () => cget('gc_photos'), mk = () => list().filter(x => x.source === 'marketing'), F2 = (n, b) => ({ name: n, mimeType: 'image/jpeg', buffer: b });
  const errs = [], see = who => c => c.page().on('pageerror', e => errs.push(who + ': ' + String(e.message).slice(0, 160)));
  const shotOf = async (p, n) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/roles_' + n + '.png' }).catch(() => {}); };
  const view = async p => { await p.evaluate(() => window._setView('allphotos')).catch(() => {}); await until2(() => p.evaluate(() => !!(window._gcPhotos && window._gcPhotos.records().length)), 40000); };
  const [a, m1, m2] = await Promise.all([launch(ADMIN), launch(MM1), launch(MM2)]); see('admin')(a); see('mm1')(m1); see('mm2')(m2); await Promise.all([pics(a), pics(m1), pics(m2)]);
  const q = a.page(); await view(q);
  let held = 0; await a.ctx.route(u => /supabase\.co$/.test(new URL(u).host) && /gc_kv/.test(u), async r => { const x = r.request(); if (/POST|PATCH/.test(x.method()) && /gc_photos/.test(x.url() + (x.postData() || '').slice(0, 200))) { held++; await sleep(1500); } return r.fallback(); });
  const openP = async p => { await p.evaluate(() => window._setView('mmt_photos')); return until2(() => p.locator('[data-a="mkn-pick"]').first().click({ trial: true, timeout: 1500 }).then(() => true), 30000); };
  const put = async (p, files, job) => { const w = p.waitForEvent('filechooser', { timeout: 9000 }); await p.locator('[data-a="mkn-pick"]').first().click(); await (await w).setFiles(files); await until2(() => p.evaluate(n => document.querySelectorAll('[data-mkn-pic] img').length === n, files.length), 60000); if (await p.locator('[data-a="mkn-chg"]').count()) await p.locator('[data-a="mkn-chg"]').click();
    await p.fill('[data-mkn-q]', job === 'gc_general' ? 'general' : (cget('projects').find(j => j.id === job).name)); await p.locator('[data-a="mkn-job"][data-id="' + job + '"]').click({ timeout: 9000 }); };
  const save = p => p.locator('[data-a="mkn-save"]').click(), txt = p => p.evaluate(() => (document.querySelector('#gc-mp .bd') || document.getElementById('gc-mk-mount') || document.body).innerText), says = (p, re, ms) => until2(async () => re.test(await txt(p)), ms || 30000);
  const p1 = m1.page(), p2 = m2.page(); ok(await openP(p1) && await openP(p2), 'both Marketing Managers have Add photos');
  const B = []; for (let i = 0; i < 29; i++) B.push(await draw(p1, 60 + i, 1000 + i * 8, 760)); const twin = B[3];
  console.log('1. at the same moment'); await put(p1, B.slice(0, 25).map((b, i) => F2('one_' + i + '.jpg', b)), 'JA'); await put(p2, B.slice(25).concat([twin]).map((b, i) => F2('two_' + i + '.jpg', b)), 'JA'); await shotOf(p1, '25');
  let stop = false, edits = 0; const admin = (async () => { while (!stop) { edits++; await q.evaluate(() => window._gcPhotos.restore('g1')); await sleep(1800); } })();   /* the admin works on the photo list all the while */
  await Promise.all([save(p1), save(p2)]); const s1 = await says(p1, /25 photos saved on Demo Oak Kitchen/, 150000), s2 = await says(p2, /5 photos saved on Demo Oak Kitchen/, 150000); stop = true; await admin;
  ok(s1 && s2, 'both are told: saved', [(await txt(p1)).slice(0, 300), (await txt(p2)).slice(0, 300)]); await sleep(7000);
  const JAm = () => mk().filter(x => x.jobId === 'JA'); ok(JAm().length === 29 && new Set(JAm().map(x => x.hash)).size === 29, '25 + 5 with one the same: 29 pictures on the job, none lost, none twice (the admin saved ' + edits + ' times meanwhile)', { n: JAm().length, held });
  ok(await until2(() => (x => x && x.updatedAt)(list().find(x => x.id === 'g1')), 30000), 'and what the admin saved is there too', list().find(x => x.id === 'g1'));
  console.log('2. an archived job, no job'); await p1.locator('[data-a="mkn-ok"]').first().click().catch(() => {}); await put(p1, [F2('old.jpg', await draw(p1, 95, 900, 700))], 'JZ'); await save(p1); ok(await says(p1, /1 photo saved on Demo Archive Bath/) && mk().filter(x => x.jobId === 'JZ').length === 1, 'an archived job takes a picture');
  await put(p1, [F2('truck.jpg', await draw(p1, 96, 900, 700))], 'gc_general'); await save(p1); ok(await says(p1, /saved in GrayCo in general/) || mk().some(x => x.jobId === 'gc_general'), 'a picture without a job');
  await p2.reload({ waitUntil: 'load' }).catch(() => {}); await sleep(5000); await openP(p2); const g = mk().find(x => x.jobId === 'gc_general') || {}; ok(await until2(() => p2.evaluate(id => !!document.querySelector('[data-a="mka-big"][data-id="' + id + '"]'), g.id), 20000), 'the other Marketing Manager sees it'); await p2.locator('[data-a="mka-big"][data-id="' + g.id + '"]').first().click().catch(() => {}); await sleep(800); ok(!(await p2.locator('[data-mkn-own]').count()), '… and cannot change or remove it');
  ok(![...seen].some(x => /soc:mm_/.test(x.where) && /54,?321|65,?432/.test(x.body)), 'no amount in any answer to them'); await Promise.all([m1.close(), m2.close()]);
  console.log('3. who sees them');
  const look = async (c, who, want) => { const p = c.page(); await p.evaluate(() => window._gcPhotos.sync()).catch(() => {}); await view(p); await until2(() => p.evaluate(() => window._gcPhotos.records().filter(r => r.source === 'marketing').length >= 31), 20000); await sleep(1200);
    const alb = await p.evaluate(() => { const g = document.querySelector('[data-gc-general]'); return !!g && g.getClientRects().length > 0; }), jobs = await p.evaluate(() => window._gcPhotos.items().map(x => x.id)); const cnt = {};
    for (const id of ['JA', 'JC', 'JZ', 'gc_general']) { await p.evaluate(i => { window._gcPhotos.close && window._gcPhotos.close(); window._gcPhotos.open(i); }, id).catch(() => {}); await sleep(1300); cnt[id] = await p.evaluate(() => [...document.querySelectorAll('[data-a="photo"]')].filter(b => b.offsetWidth && /Demo Marketing/.test(b.getAttribute('aria-label') || '')).length); if (id === 'JA') await shotOf(p, who); }
    ok(want(cnt, alb, jobs), who + ': ' + JSON.stringify({ sees: cnt, album: alb, jobs: jobs.length })); ok(await p.evaluate(() => !window._gcPhotos.records().some(r => r.source === 'marketing' && window._gcPhotos.sharedOf(r))), who + ': every one is hidden from the customer'); };
  await look(a, 'admin', (n, alb) => n.JA === 29 && n.gc_general === 1 && alb); await a.close();
  for (const [em, who, want] of [[PM, 'project manager', (n, alb, j) => n.JA === 29 && n.JZ === 0 && n.gc_general === 0 && !alb && j.includes('JA')], [OFF, 'office', (n, alb) => n.JA === 29 && n.gc_general === 1 && alb], [SUP, 'superintendent', (n, alb) => n.gc_general === 0 && n.JZ === 0 && !alb && n.JA === 29]]) { const c = await launch(em); see(who)(c); await pics(c); await look(c, who, want); await c.close(); }
  ok(!mails.length, 'no message went out', mails.length); ok(!errs.length, 'no page error', errs.slice(0, 4)); ok(mk().length === 31, 'all 31 are still there at the end', mk().length);
  console.log('MKTADDPHOTO roles: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
}

const c = await launch(MM_EMAIL), p = c.page(); await pics(c);
const errs = [], talk = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { talk.push(d.message()); d.dismiss().catch(() => {}); });
const shot = async n => { if (SHOTS) await p.screenshot({ path: SHOTS + '/add_' + WHO + '_' + n + '.png' }).catch(() => {}); };
const tap = async sel => { try { await p.locator(sel).first().click({ timeout: 8000 }); return true; } catch (e) { return false; } }, text = () => p.evaluate(() => (document.querySelector('#gc-mp .bd') || document.getElementById('gc-mk-mount') || document.body).innerText);
const open = async () => { if (PHONE) { await sleep(4000); try { await p.locator('#gc-mp .ft [data-k="home"]').tap({ timeout: 20000 }); await sleep(900); await p.locator('#gc-mp [data-tile][data-k="photos"]').tap({ timeout: 8000 }); /* patch MKTPHONE: his phone app, All photos */ } catch (e) { return false; } } else await p.evaluate(() => window._setView('mmt_photos')); return !!(await until(() => p.locator('[data-a="mka-pf"]').first().click({ trial: true, timeout: 1500 }).then(() => true), 20000)); };
const choose = async (sel, files) => { if (PHONE) await sleep(500); /* a person needs half a second; the app skips taps in the first 0.3 s of a page (double taps) */ const w = p.waitForEvent('filechooser', { timeout: 9000 }).catch(() => null); if (!(await tap(sel))) return false; const f = await w; if (!f) return false; await f.setFiles(files); return f; };
const mine = () => cget('gc_photos').filter(x => x.source === 'marketing'), live = () => mine().filter(x => !x.deleted), F1 = (n, b, t) => ({ name: n, mimeType: t || 'image/jpeg', buffer: b });
const ready = n => until(() => p.evaluate(n => document.querySelectorAll('[data-mkn-pic] img').length === n, n), 25000), has = (re, ms) => until(async () => re.test(await text()), ms || 20000);
const dims = ref => { const b = FILES.get(String(ref).slice(13)); if (!b) return null; for (let i = 2; i < b.length - 9;) { if (b[i] !== 255) return null; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5), b.length]; i += 2 + b.readUInt16BE(i + 2); } return null; };
const side = exif(await draw(p, 1, 4000, 3000), 6, '2026:11:14 09:30:00'), P2 = await draw(p, 2, 1600, 1200), P3 = await draw(p, 3, 900, 700, 'image/png');

console.log('1. three pictures on a finished job');
ok(await open(), 'his GrayCo Photos page opens'); ok(await p.evaluate(() => { const b = document.querySelector('[data-a="mkn-pick"]'), r = b && b.getBoundingClientRect(); return !!r && r.top > 0 && r.bottom < innerHeight * .6 && r.height >= 44 && /Add photos/.test(b.innerText); }), 'one clear button "Add photos" at the top, big enough for a thumb'); await shot('1_page');
let fc = await choose('[data-a="mkn-pick"]', [F1('IMG_1.jpg', side), F1('IMG_2.jpg', P2), F1('IMG_3.png', P3, 'image/png')]); ok(!!fc && fc.isMultiple(), 'it opens his camera / library / files, many at once'); if (!fc) { console.log('MKTADDPHOTO ' + WHO + ': ' + pass + ' passed, ' + (fail + 1) + ' failed (no way to add photos)'); process.exit(1); }
const acc = await p.evaluate(() => { const i = document.querySelector('[data-mkn-file]'); return i ? [i.accept, i.hasAttribute('capture')] : null; }); ok(acc && acc[0] === 'image/*' && !acc[1], 'the phone asks by itself: camera or library', acc);
ok(await ready(3), 'small previews of the three'); ok(!(await p.locator('[data-a="mkn-save"]').count()) && /Which job/.test(await text()), 'first it asks which job'); const rows = await p.evaluate(() => [...document.querySelectorAll('[data-a="mkn-job"]')].map(b => b.innerText.replace(/\s+/g, ' '))); ok(/^No job/.test(rows[0] || '') && rows.findIndex(x => /Completed/.test(x)) > rows.map(x => /Active/.test(x)).lastIndexOf(true), 'no job first, then the active jobs, then the finished ones', rows); await shot('2_job');
await tap('[data-mkn-q]'); await p.keyboard.type('elm ave', { delay: 50 }); ok(await until(() => p.evaluate(() => { const b = [...document.querySelectorAll('[data-a="mkn-job"]')]; return b.length === 1 && /Demo Elm Roof/.test(b[0].innerText) && document.activeElement.hasAttribute('data-mkn-q'); }), 6000), 'he types a street: that finished job');
await tap('[data-a="mkn-job"][data-id="JC"]'); await tap('[data-a="mkn-tag"][data-v="After"]'); await tap('[data-mkn-note]'); await p.keyboard.type('New roof, front', { delay: 20 }); await shot('3_save'); ok(await p.evaluate(() => /Save 3 photos/.test((document.querySelector('[data-a="mkn-save"]') || {}).innerText || '')), 'Save 3 photos');
const said = p.evaluate(() => new Promise(r => { const t0 = Date.now(), L = []; (function f(){ const x = (document.querySelector('[data-mkn-strip]') || {}).innerText || ''; if (x && L[L.length - 1] !== x) L.push(x); if (/ saved/.test(x) && !/Saving/.test(x) || Date.now() - t0 > 40000) return r(L); setTimeout(f, 30); })(); })); await tap('[data-a="mkn-save"]');
ok(await has(/3 photos saved on Demo Elm Roof/, 40000), 'it says "3 photos saved on Demo Elm Roof"', (await text()).slice(0, 400)); const S0 = await said; ok(S0.some(x => /Saving photo/.test(x)) && S0.findIndex(x => /photos? saved/.test(x)) === S0.length - 1, '… after the last one, not before', S0); await shot('4_saved');
{ const L = live().filter(x => x.jobId === 'JC'), one = L.find(x => String(x.fileName) === 'IMG_1.jpg') || {}; ok(L.length === 3 && L.every(x => x.tag === 'After' && x.note === 'New roof, front' && /^Demo Marketing/.test(x.by) && x.byKey === MM_EMAIL && x.shared === false && x.hideSubs === true && FILES.has(x.ref.slice(13)) && FILES.has(x.thumbRef.slice(13))), 'in the company’s list on that job: choice, note, who; not for customers or subs', L);
  const d = dims(one.ref), t = dims(one.thumbRef); ok(d && d[0] === 1800 && d[1] === 2400 && d[2] < 3.2e6 && t && t[0] < t[1] && t[2] < 120000, 'the upright picture stays upright, big enough and light', [d, t]); ok(one.at === new Date(2026, 10, 14, 9, 30).toISOString() || one.at === '2026-11-14T15:30:00.000Z', 'with the day it was taken', one.at); }
ok(await tap('[data-a="mkn-see"]') && await until(() => p.evaluate(() => { const I = [...document.querySelectorAll('[data-mka-grid] img')]; return I.length === 3 && I.every(i => i.naturalWidth > 0); }), 15000), 'See them: his three on that job');
await choose('[data-a="mkn-pick"]', [F1('IMG_2.jpg', P2)]); await ready(1); ok(await p.evaluate(() => /Demo Elm Roof/.test((document.querySelector('[data-mkn-chosen]') || {}).innerText || '')), 'from a job: that job is chosen already'); await tap('[data-a="mkn-save"]'); ok(await has(/already there/) && live().length === 3, 'the same picture again: it says it was there, one photo'); await tap('[data-a="mkn-ok"]');

console.log('2. without a job');
await choose('[data-a="mkn-pick"]', [F1('truck.jpg', await draw(p, 9, 1200, 900))]); await ready(1); await tap('[data-a="mkn-chg"]'); await tap('[data-a="mkn-job"][data-id="gc_general"]'); ok(!(await p.locator('[data-a="mkn-tag"]').count()), 'no before / after for a truck'); await tap('[data-a="mkn-save"]'); ok(await has(/1 photo saved in GrayCo in general/) && live().filter(x => x.jobId === 'gc_general').length === 1, 'saved in GrayCo in general', (await text()).slice(0, 300)); await tap('[data-a="mkn-ok"]');
await tap('[data-a="mka-ph"][data-id=""]'); ok(await has(/5 photos, 1 in GrayCo in general/), 'his page counts it', ((await text()).match(/\d+ photos.*/) || [])[0]); await tap('[data-a="mka-pf"][data-k="active"]'); ok(await has(/\b1 photo\b/), 'Active counts jobs only'); await tap('[data-a="mka-pf"][data-k="all"]');

console.log('3. the signal goes away in the middle');
const L4 = []; for (let i = 0; i < 4; i++) L4.push(F1('J' + i + '.jpg', await draw(p, 20 + i, 1500, 1100)));
ok(await p.evaluate(() => typeof window._gcMktAddPhotos === 'function'), 'another button can open it (window._gcMktAddPhotos)'); { const w = p.waitForEvent('filechooser', { timeout: 9000 }).catch(() => null); await p.evaluate(() => { const b = document.createElement('button'); b.id = 'other-btn'; b.textContent = 'x'; b.style.cssText = 'position:fixed;right:0;top:200px;z-index:2147483647'; b.onclick = () => { window.__opened = window._gcMktAddPhotos({ jobId: 'JA' }); }; document.body.appendChild(b); }); await tap('#other-btn'); const f = await w; ok(!!f && await p.evaluate(() => window.__opened === true), '… from a job’s own button'); await p.evaluate(() => document.getElementById('other-btn').remove()); if (f) await f.setFiles(L4); }
await ready(4); ok(await p.evaluate(() => /Demo Oak Kitchen/.test((document.querySelector('[data-mkn-chosen]') || {}).innerText || '')), '… with the job chosen'); AFTER = 1; await tap('[data-a="mkn-save"]'); ok(await has(/3 photos not saved yet/, 40000) && /1 photo saved on Demo Oak Kitchen/.test(await text()) && live().filter(x => x.jobId === 'JA').length === 1, 'one is saved, "3 photos not saved yet" stay on the screen', (await text()).slice(0, 500)); ok(await p.evaluate(() => document.querySelectorAll('[data-mkn-strip] img').length) === 3, '… with their pictures'); await shot('5_signal');
await tap('[data-a="mkn-again"]'); await sleep(2500); ok(await has(/3 photos not saved yet/) && live().filter(x => x.jobId === 'JA').length === 1, 'Try again without a signal: they stay, nothing is said to be saved');
await p.reload({ waitUntil: 'load' }).catch(() => {}); await sleep(6000); ok(await open() && await has(/3 photos not saved yet/, 30000), 'he closed the page: they are still there'); DOWN = false; LOSE = true; await tap('[data-a="mkn-again"]'); await has(/not saved yet/, 30000); await sleep(1500); for (let i = 0; i < 4 && await p.locator('[data-a="mkn-again"]').count(); i++) { await tap('[data-a="mkn-again"]'); await sleep(4000); }   /* he taps Try again while it is there */
ok(await until(async () => live().filter(x => x.jobId === 'JA').length === 4 && !/not saved yet|Saving/.test(await text()), 40000), 'the signal is back (and one answer got lost): all four are on the job, each once', live().filter(x => x.jobId === 'JA').map(x => x.fileName)); ok(new Set(live().map(x => x.jobId + x.hash)).size === live().length, 'no doubles'); await shot('6_all');
ok(await p.evaluate(() => new Promise(r => { const o = indexedDB.open('grayco_mktadd', 1); o.onsuccess = () => { const q = o.result.transaction('q').objectStore('q').getAll(); q.onsuccess = () => r(q.result.length); }; o.onerror = () => r(-1); })) === 0, 'and nothing is left waiting on the device'); await tap('[data-a="mkn-ok"]');

console.log('4. his own ones');
const J0 = live().find(x => x.fileName === 'J0.jpg'), J1 = live().find(x => x.fileName === 'J1.jpg'); await p.locator('[data-mka-pq]').fill('demo oak'); await until(() => p.locator('[data-id="g1"]').count(), 9000);
await tap('[data-a="mka-big"][data-id="g1"]'); await until(() => p.locator('[data-mka-big]').count(), 9000); ok(await p.locator('[data-mka-big]').count() === 1 && !(await p.locator('[data-mkn-own]').count()), 'a photo of the PM: no change, no remove'); await tap('[data-mka-big] [data-id=""]');
await tap('[data-a="mka-big"][data-id="' + J0.id + '"]'); ok(await until(() => p.locator('[data-a="mkn-edit"]').count(), 9000), 'his own: Change job or note, Remove'); await shot('7_own'); await tap('[data-a="mkn-edit"]'); await tap('[data-a="mkn-chg"]'); await tap('[data-mkn-q]'); await p.keyboard.type('fir', { delay: 40 }); await tap('[data-a="mkn-job"][data-id="JM0"]'); await tap('[data-mkn-note]'); await p.keyboard.type('Wrong job before', { delay: 15 }); await tap('[data-a="mkn-esave"]');
ok(await has(/Changed\./) && (x => x.jobId === 'JM0' && x.note === 'Wrong job before')(live().find(x => x.id === J0.id)), 'moved to the right job, with a note', live().find(x => x.id === J0.id)); await tap('[data-a="mkn-ok"]'); await tap('[data-a="mka-big"][data-id="' + J1.id + '"]'); await tap('[data-a="mkn-del"]'); ok(await has(/Remove this photo\?/) && !mine().find(x => x.id === J1.id).deleted, 'Remove asks first, on the page'); await tap('[data-a="mkn-del2"]'); ok(await has(/Removed\./) && mine().find(x => x.id === J1.id).deleted === true, 'removed: marked, not erased'); await p.locator('[data-mka-pq]').fill(''); await tap('[data-a="mkn-ok"]');

console.log('5. other files, the quick way');
if (!PHONE) { await p.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), x => x.charCodeAt(0)), d = new DataTransfer(); d.items.add(new File([u], 'drop.jpg', { type: 'image/jpeg' })); d.items.add(new File(['x'], 'clip.mp4', { type: 'video/mp4' })); d.items.add(new File(['not a picture'], 'broken.jpg', { type: 'image/jpeg' })); d.items.add(new File(['%PDF'], 'paper.pdf', { type: 'application/pdf' })); const t = document.querySelector('[data-mka-pq]'); ['dragover', 'drop'].forEach(k => t.dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, dataTransfer: d }))); }, (await draw(p, 40, 1000, 800)).toString('base64'));
  ok(await ready(1) && await has(/video was left out/) && /can’t be opened here/.test(await text()) && /not a picture/.test(await text()), 'dropped on the page: the picture is taken; the video, the broken one and the paper are named', (await text()).slice(0, 500)); await shot('8_drop'); await tap('[data-a="mkn-job"][data-id="JA"]'); ok(/Save 1 photo/.test(await text()), 'Save 1 photo'); await tap('[data-a="mkn-save"]'); ok(await has(/1 photo saved on Demo Oak Kitchen/), '… saved'); }
await p.evaluate(() => window._setView('mmt_active')); await until(() => p.locator('[data-mka-add="JA"]').count(), 20000); const nq = live().length; await p.setInputFiles('[data-mka-add="JA"]', [F1('quick.jpg', await draw(p, 41, 1000, 800))]); ok(await until(() => live().length === nq + 1, 20000), 'Active jobs, Add photos on a job’s card: as before');
ok(!/54,?321|65,?432/.test(seen.filter(x => /soc:mm_/.test(x.where)).map(x => x.body).join('\n')), 'no money in any answer'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'nothing hangs off the side'); ok(!errs.length && !talk.length, 'no page error, no pop-up question', [errs, talk]); ok(!mails.length, 'no e-mail went out', mails.length); await c.close();

console.log('6. the admin');
const a = await launch(ADMIN), q = a.page(); await pics(a); const ae = []; q.on('pageerror', e => ae.push(String(e.message).slice(0, 200))); await until(() => q.evaluate(() => !!(window._gcPhotos && window._gcPhotos.items().filter(x => x.kind === 'job').length === 11)), 40000); await q.evaluate(() => window._setView('allphotos')); await until(() => q.evaluate(() => window._gcPhotos.records().length >= 8), 40000); await sleep(1500);
ok(await q.evaluate(() => window._gcPhotos.items().length === 11 && !window._gcPhotos.items().some(x => x.id === 'gc_general')), 'the number of jobs is the same'); ok(await until(() => q.evaluate(() => { const g = document.querySelector('[data-gc-general]'); return !!g && /GrayCo in general/.test(g.innerText) && /1 photo/.test(g.innerText); }), 9000), 'an album GrayCo in general on his Photos page'); if (SHOTS) { await sleep(2500); await q.evaluate(() => document.querySelector('[data-gc-general]').scrollIntoView({ block: 'center' })); await sleep(800); await q.screenshot({ path: SHOTS + '/add_' + WHO + '_admin.png' }); }
await q.evaluate(() => window._gcPhotos.open('JC')); ok(await until(() => q.evaluate(() => { const T = [...document.querySelectorAll('[data-a="photo"][data-job="JC"], [data-a="photo"]')].filter(b => /Demo Marketing/.test(b.getAttribute('aria-label') || '')); const w = T.find(b => { const i = b.querySelector('img'); return !i || !i.naturalWidth; }); if (w) w.scrollIntoView({ block: 'center' }); return T.length === 3 && T.every(b => { const i = b.querySelector('img'); return i && i.naturalWidth > 0; }); }), 20000), 'he opens the finished job: the three pictures are there and open'); if (SHOTS) await q.screenshot({ path: SHOTS + '/add_' + WHO + '_adminjob.png' });
await q.evaluate(() => { [...document.querySelectorAll('[data-a="photo"]')].filter(b => /Demo Marketing/.test(b.getAttribute('aria-label') || ''))[0].click(); }); ok(await until(() => q.evaluate(() => { const e = document.querySelector('[data-gc-mktphoto]'); return !!e && /Added by Demo Marketing.*\(marketing\).*hidden from the customer/.test(e.innerText); }), 9000), 'with who added it, when, and "hidden from the customer"', await q.evaluate(() => (document.querySelector('[data-gc-mktphoto]') || {}).innerText)); if (SHOTS) await q.screenshot({ path: SHOTS + '/add_' + WHO + '_adminphoto.png' });
await q.evaluate(() => window._gcPhotos.open('gc_general')); ok(await until(() => q.evaluate(() => /GrayCo in general/.test(document.body.innerText) && [...document.querySelectorAll('[data-a="photo"]')].filter(b => b.offsetWidth).length === 1 && ![...document.querySelectorAll('[data-a="camera"],[data-a="jtab"]')].some(b => b.offsetWidth && /Chat|Camera/.test(b.innerText) && b.closest('.gcu-act,.gcu-jt'))), 9000), 'the album opens: its picture, no job buttons'); ok(await q.evaluate(() => ![...document.querySelectorAll('.gcu-fab,[data-a="visjob"],[data-ps]')].some(b => b.offsetWidth)), '… nothing of a customer or a sub there, no job camera'); if (SHOTS) { await sleep(1500); await q.screenshot({ path: SHOTS + '/add_' + WHO + '_adminalbum.png' }); } await q.evaluate(() => window._gcPhotos.close && window._gcPhotos.close());
await q.evaluate(() => window._gcOpenKeptDeletes()); ok(await until(() => q.evaluate(() => /Photo of Demo Oak Kitchen/.test((document.querySelector('#gc-kd .kd-b') || {}).innerText || '') && /Demo Marketing/.test(document.querySelector('#gc-kd .kd-b').innerText)), 12000), 'Recently deleted: the one he removed, by whom', await q.evaluate(() => (document.querySelector('#gc-kd') || {}).innerText)); if (SHOTS) await q.screenshot({ path: SHOTS + '/add_' + WHO + '_deleted.png' });
await q.evaluate(id => { const b = document.querySelector('[data-kd="gc_photos:' + id + '"]'); if (b) b.click(); }, J1.id); ok(await until(() => mine().find(x => x.id === J1.id).deleted !== true, 20000), 'Restore: it is back in the list for everybody'); ok(live().length === new Set(live().map(x => x.id)).size && live().filter(x => x.jobId === 'JC').length === 3, 'the admin’s page kept every one of his'); ok(!ae.length, 'no page errors for the admin', ae);
console.log('MKTADDPHOTO ' + WHO + ': ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
