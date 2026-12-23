// test_MKTACTIVE.mjs <build-dir> — patch MKTACTIVE (owner 12/23): the Marketing Manager opens 📍 Active jobs from his own menu (computer and phone),
// sees only jobs that are going on, with the address and Directions, the ones with no photos first; ticks two for one route; adds a photo to a job;
// opens 📸 GrayCo Photos: every photo, search, full size, Save. No money anywhere, nothing of a job that is lost or still bidding. Made-up data.
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
const SHOTS = process.env.GC_SHOTS || '';
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };

/* ── people ── */
const MM_EMAIL = 'mm@grayco-cs.com', ADMIN = 'wjohnson@grayco-cs.com';
ACCOUNTS[MM_EMAIL] = { pw: 'Mm-Correct-1', id: 'u-mm', role: 'staff' };
const STAFF = { [ADMIN]: { email: ADMIN, name: 'Wesley Johnson', role: 'admin', active: true, profile: null, mkt_active: false },
  'nthomas@grayco-cs.com': { email: 'nthomas@grayco-cs.com', name: 'Nick Thomas', role: 'admin', active: true },
  'office@grayco-cs.com': { email: 'office@grayco-cs.com', name: 'Office', role: 'staff', active: true, profile: 'office', mkt_active: false },
  [MM_EMAIL]: { email: MM_EMAIL, name: 'Malcolm Demo', role: 'staff', active: false, profile: 'marketing', mkt_active: true } };
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };

/* ── made-up data; these strings must never reach the Marketing Manager ── */
const PII = ['Demo Kline', 'kline@demo.example', '9015550100', '(901) 555-0100', '88 Maple Dr', 'Demo Stone', 'stone@demo.example', '12 Oak St', 'State Farm', 'COST-SECRET', 'MARGIN-SECRET', 'lost@demo.example', 'Demo Lostlead'];
const NOW = Date.now(), iso = d => new Date(NOW - d * 864e5).toISOString();
const RM = new Date(Date.UTC(new Date(NOW).getUTCFullYear(), new Date(NOW).getUTCMonth() - 1, 1)).toISOString().slice(0, 7), inRM = d => RM + '-' + String(d).padStart(2, '0') + 'T15:00:00.000Z';
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin' }, { id: 'u2', name: 'Office', email: 'office@grayco-cs.com', role: 'Office Admin' }, { id: 'u3', name: 'Malcolm Demo', email: MM_EMAIL, role: 'Marketing Manager' }, { id: 'u4', name: 'Pat PM', email: 'pm@grayco-cs.com', role: 'Project Manager' }]);
  cset('projects', [
    { id: 'PW', name: 'Demo Kline Water', client: 'Demo Kline', clientEmail: 'kline@demo.example', clientPhone: '9015550100', address: '88 Maple Dr, Germantown, TN 38138', status: 'Completed', type: 'Water mitigation', isInsurance: true, carrier: 'State Farm', completedAt: iso(5), marketingOk: true, pm: 'Pat PM', contract: 18400, costNote: 'COST-SECRET', margin: 'MARGIN-SECRET' },
    { id: 'PR', name: 'Demo Stone Roof', client: 'Demo Stone', clientEmail: 'stone@demo.example', address: '12 Oak St, Bartlett, TN 38135', status: 'Completed', type: 'Roofing', completedAt: iso(8), pm: 'Pat PM', contract: 21700 },
    { id: 'PG1', name: 'Demo G Roof', client: 'Demo G', leadId: 'G1', status: 'Active', type: 'Roofing', contract: 12000, createdAt: inRM(6), pm: 'Pat PM' }]);
  cset('gc_photos', [
    { id: 'w1', jobId: 'PW', ref: 'sb:crm-files/w-before.jpg', tag: 'Before', shared: true, at: iso(20) }, { id: 'w2', jobId: 'PW', ref: 'sb:crm-files/w-private.jpg', tag: 'After', shared: false, at: iso(4) },
    { id: 'w3', jobId: 'PW', ref: 'sb:crm-files/w-sub.jpg', tag: 'After', shared: true, source: 'sub', subId: 'S1', at: iso(3) }, { id: 'w4', jobId: 'PW', ref: 'sb:crm-files/w-after.jpg', tag: 'After', shared: true, at: iso(6) }]);
  cset('leads', [
    { id: 'G1', name: 'Demo G', source: 'Google Ads', attrib: { gclid: 'x', utm_campaign: 'g-roof' }, city: 'Bartlett', type: 'Roofing', stage: 'Won', createdAt: inRM(3) },
    { id: 'G2', name: 'Demo G2', source: 'Google Ads', attrib: { gclid: 'x', utm_campaign: 'g-roof' }, city: 'Memphis', type: 'Roofing', stage: 'Contacted', createdAt: inRM(9) },
    { id: 'F1', name: 'Demo F1', source: 'Facebook', attrib: { utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'fb-water' }, city: 'Cordova', type: 'Water damage', stage: 'Lost', createdAt: inRM(5) },
    { id: 'WB1', name: 'Demo Lostlead', email: 'lost@demo.example', city: 'Bartlett', type: 'Roofing', stage: 'Lost', lostAt: iso(45), createdAt: iso(80) }]);
  cset('customers', [{ id: 'C900', name: 'Demo Custview Person', email: 'custview@demo.example', phone: '9015550199' }]);
  cset('gc_approval_queue', JSON.stringify([{ id: 'TY1', kind: 'thank_you', jobId: 'PW', status: 'sent', sentAt: iso(4), createdAt: iso(5), to: 'kline@demo.example', title: 'Thank-you' }]));
  cset('gc_office_tasks', JSON.stringify([]));
  cset('gc_company_address', { current: '4014 Broadway Rd, Bartlett, TN 38135' });
  cset('gc_mkt_admin', { mm: { soldValues: true, approvesStage2: true } });
  cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: iso(1), apprStage: { stage: 2, since: iso(3) } } },
    reviews: { rv1: { id: 'rv1', source: 'google', author: 'Demo K.', rating: 5, text: 'Great water cleanup', date: iso(3).slice(0, 10), at: iso(3) }, rs1: { id: 'rs1', source: 'google', author: 'A B', rating: 5, date: inRM(4).slice(0, 10), at: iso(30) } },
    posts: { pp1: { id: 'pp1', title: 'Tip', status: 'posted', postedAt: inRM(2), at: iso(30) } },
    spend: { s1: { id: 's1', month: RM, date: RM + '-01', channel: 'Google Ads', amount: 300, at: iso(30) }, s2: { id: 's2', month: RM, date: RM + '-01', channel: 'Facebook/Instagram Ads', amount: 150, at: iso(30) } } });
}

/* ── the functions, in this process, against the same database ── */
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN + ',nthomas@grayco-cs.com' });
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
  if (u.host !== 'fn.sb.test') return J(404, { error: 'offline' });
  if (u.pathname === '/auth/v1/user') { const e = emailOfTok(String(hd.Authorization || hd.authorization || '').replace('Bearer ', '')); return e ? J(200, { id: ACCOUNTS[e].id, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3), role = (u.searchParams.get('role') || '').slice(3); let rows = e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF); if (role) rows = rows.filter(r => r.role === role); return J(200, rows.map(r => Object.assign({}, r))); }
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
const MF = require(F + '/_lib/mktfeat.js'), WB = require(F + '/_lib/winback.js');
const seen = [], calls = [];
async function fnRoute(c, who){
  await c.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname.startsWith('/.netlify/functions/'); }, async r => {
    const req = r.request(), u = new URL(req.url()), name = u.pathname.split('/').pop(), h = req.headers();
    const mod = LIVE[name]; let op = ''; try { const b = JSON.parse(req.postData() || '{}'); op = b.op || b.action || ''; if (b.action && b.op) op = b.action + '.' + b.op; } catch (e) {}
    if (!mod) { calls.push({ who, name, op, status: 'nofn', t: Date.now() }); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    const ev = { httpMethod: req.method(), path: u.pathname, headers: Object.assign({ origin: 'https://app.local' }, h), queryStringParameters: Object.fromEntries(u.searchParams), body: req.postData() || '' };
    let res; try { res = await mod.handler(ev); } catch (e) { res = { statusCode: 500, body: JSON.stringify({ error: 'THROW ' + String(e && e.message) }) }; }
    res = res || { statusCode: 500, body: '{"error":"no response"}' };
    const bodyTxt = res.isBase64Encoded ? '' : String(res.body || '');
    calls.push({ who, name, op, status: res.statusCode, t: Date.now() });
    if (/utok-u-mm-/.test(h.authorization || '')) seen.push({ where: 'fn:' + name + ':' + op, status: res.statusCode, body: bodyTxt });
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
  await fnRoute(c, email === MM_EMAIL ? 'mm' : 'admin'); await dbRoutes(c, email === MM_EMAIL);
  await signIn(c, email, 14000);
  return c;
}
async function until(fn, ms = 30000){ const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; }

/* the pictures: a real small picture for every link */
const PHONE = process.env.WHO === 'phone', VP = PHONE ? { mobile: true } : {};
seed();
{ const day = d => new Date(Date.now() - d * 864e5).toISOString(), P = cget('projects');
  P.push({ id: 'A1', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN 38135', status: 'active', type: 'Remodel', pm: 'Pat PM', contract: 54321, notes: 'Cabinets go in Friday, balance $54,321' },
    { id: 'A2', name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN 38104', status: 'In Progress', type: 'Roofing', pm: 'Pat PM', contract: 65432 },
    { id: 'A3', name: 'Demo Fir Deck', client: 'Demo Fir', address: '300 Demo Fir Rd, Cordova, TN 38016', status: 'approved', type: 'Deck', pm: 'Pat PM' },
    { id: 'B1', name: 'Demo Bidding Tower', address: '1 Bid Way', status: 'bidding' }, { id: 'B2', name: 'Demo Lost Tower', address: '2 Lost Way', status: 'lost' });
  cset('projects', P);
  const G = cget('gc_photos'); for (let i = 0; i < 70; i++) G.push({ id: 'e' + i, jobId: 'A2', ref: 'sb:crm-files/elm' + i + '.jpg', tag: i % 2 ? 'After' : 'Before', at: day(3 + i), by: 'Pat PM' }); cset('gc_photos', G); }
const c = await launch(MM_EMAIL), p = c.page();
await c.ctx.route(u => /\/storage\/v1\/object\/sign\//.test(new URL(u).pathname), r => { const n = [...r.request().url()].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 360, 7); r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(' + n + ',35%,72%)"/><path d="M120 480V280L400 120l280 160v200z" fill="hsl(' + n + ',30%,45%)"/></svg>' }); });
const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
const shot = async n => { if (SHOTS) await p.screenshot({ path: SHOTS + '/mka_' + (PHONE ? 'phone' : 'pc') + '_' + n + '.png' }).catch(() => {}); };
/* he taps the tab in his own menu, as a person does */
const menu = async label => { if (PHONE && label !== 'Active jobs') { const b = p.locator('[data-t="photos"]:visible').first(); try { await b.tap({ timeout: 8000 }); return true; } catch (e) { return false; } } if (PHONE && label === 'Active jobs') { try { await p.locator('button:visible').filter({ hasText: 'Active jobs' }).first().tap({ timeout: 8000 }); return true; } catch (e) { return false; } } const b = p.locator('nav button, aside button, [role="navigation"] button, .gc-mmnav button').filter({ hasText: label }).first();
  if (!(await b.isVisible().catch(() => false))) { const m = p.locator('button[aria-label*="menu" i], button:has-text("☰"), button:has-text("Menu")').first(); if (await m.isVisible().catch(() => false)) { await m.click(); await sleep(700); } }
  try { await b.click({ timeout: 8000 }); return true; } catch (e) { return false; } };
ok(await menu('Active jobs'), '📍 Active jobs is a tab in his own menu');
ok(await until(() => p.evaluate(() => document.querySelectorAll('[data-mka-job]').length)), 'the jobs show');
await sleep(2500);
const L = await p.evaluate(() => [...document.querySelectorAll('[data-mka-job]')].map(x => ({ id: x.getAttribute('data-mka-job'), t: x.innerText.replace(/\s+/g, ' '), dir: (x.querySelector('[data-mka-dir]') || {}).href || '' })));
ok(L.length === 3 && L.every(x => ['A1', 'A2', 'PG1'].includes(x.id)), 'only the jobs going on now (not bidding, lost, finished or only approved)', L.map(x => x.id));
ok(L.length && L[L.length - 1].id === 'A2' && /No photos yet/.test((L.find(x => x.id === 'A1') || {}).t || ''), 'a job with no photos comes first, and it says so', L.map(x => x.t));
ok(/100 Demo Oak St/.test((L.find(x => x.id === 'A1') || {}).t || '') && /maps\/dir.*100%20Demo%20Oak/.test((L.find(x => x.id === 'A1') || {}).dir || ''), 'the address and Directions to it');
ok(await p.evaluate(() => [...document.querySelectorAll('[data-mka-job] img')].every(i => i.naturalWidth > 0)), 'the newest picture of the job loads');
await shot('jobs');
await p.locator('[data-mka-tick="A1"]').click(); await sleep(300); await p.locator('[data-mka-tick="A2"]').click(); await sleep(400);
const rt = await p.evaluate(() => (document.querySelector('[data-mka-route]') || {}).href || '');
ok(/Demo%20Oak/.test(rt) && /Demo%20Elm/.test(rt) && /waypoints=/.test(rt), 'two jobs ticked → one route with both', rt);
await p.locator('[data-a="mka-f"][data-k="soon"]').click(); await sleep(600);
ok(await p.evaluate(() => [...document.querySelectorAll('[data-mka-job]')].map(x => x.getAttribute('data-mka-job')).join()) === 'A3', 'Starting soon shows the sold job');
await p.locator('[data-a="mka-f"][data-k="now"]').click(); await sleep(500);
await p.locator('[data-mka-q]').click(); await p.keyboard.type('oak st', { delay: 60 }); await sleep(900);
ok(await p.evaluate(() => document.querySelectorAll('[data-mka-job]').length === 1 && document.activeElement.hasAttribute('data-mka-q') && document.activeElement.value === 'oak st'), 'he types a street: that job, and the box keeps what he types');
/* he adds a picture on the job */
const png = Buffer.from(await p.evaluate(() => { const k = document.createElement('canvas'); k.width = 3000; k.height = 2000; const x = k.getContext('2d'); x.fillStyle = '#4a7'; x.fillRect(0, 0, 3000, 2000); return k.toDataURL('image/png').split(',')[1]; }), 'base64');
const n0 = cget('gc_photos').length;
await p.setInputFiles('[data-mka-add="A1"]', [{ name: 'job.png', mimeType: 'image/png', buffer: png }]);
ok(await until(() => cget('gc_photos').length === n0 + 1, 20000), 'Add photos: the picture is on the job');
const rec = cget('gc_photos').find(x => x.source === 'marketing') || {};
ok(rec.jobId === 'A1' && rec.shared === false && /^sb:crm-files\/[0-9a-f]{64}\.jpg$/.test(rec.ref || ''), 'saved on that job, not shown to the customer by itself', rec);
await until(() => p.evaluate(() => /1 photo, last today/.test(document.body.innerText)), 8000);
ok(await p.evaluate(() => /1 photo, last today/.test(document.body.innerText)), 'the job says "1 photo, last today"');
await p.setInputFiles('[data-mka-add="A1"]', [{ name: 'job.png', mimeType: 'image/png', buffer: png }]); await sleep(4000);
ok(cget('gc_photos').length === n0 + 1, 'the same picture again is not added twice');
/* all GrayCo Photos */
ok(await menu('GrayCo Photos'), '📸 GrayCo Photos is a tab in his own menu');
ok(await until(() => p.evaluate(() => document.querySelectorAll('[data-a="mka-big"] img').length === 60)), 'the newest 60 pictures show');
await sleep(2500); const tot = await p.evaluate(() => (document.body.innerText.match(/(\d+) photos/) || [])[1]);
ok(Number(tot) === cget('gc_photos').length, 'and it counts every GrayCo photo', [tot, cget('gc_photos').length]);
const nf = calls.filter(x => x.op === 'mm_file').length, nfs = calls.filter(x => x.op === 'mm_files').length;
ok(nfs >= 1 && nfs <= 6 && nf === 0, 'few calls: 60 picture links at a time, not one each', { nfs, nf });
await shot('photos');
await p.locator('[data-a="mka-more"]').click(); await sleep(1200);
ok(await p.evaluate(() => document.querySelectorAll('[data-a="mka-big"] img').length) > 60, 'Show 60 more');
await p.locator('[data-mka-pq]').click(); await p.keyboard.type('elm', { delay: 60 }); await sleep(1000);
ok(await p.evaluate(() => /\b70 photos/.test(document.body.innerText)), 'search by job: its 70 photos');
await p.locator('[data-a="mka-big"]').first().click(); await sleep(1500);
ok(await p.evaluate(() => { const i = document.querySelector('[data-mka-big] img'); return !!i && i.naturalWidth > 0; }), 'tap a picture: full size'); await shot('big');
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), p.locator('[data-a="mka-save"]').click()]);
ok(!!dl, 'Save photo saves it');
/* he closes the app on Active jobs and opens it again */
await p.evaluate(() => window._setView('mmt_active')); await sleep(1500); await p.reload({ waitUntil: 'load' }).catch(() => {});
ok(await until(() => p.evaluate(() => document.querySelectorAll('[data-mka-job]').length === 3), 40000), 'opened again: Active jobs is still there with the jobs');
/* safety */
const all = seen.filter(x => /soc:mm_(jobsfull|files|addphoto)/.test(x.where)).map(x => x.body).join('\n');
ok(all && !/54,?321|65,?432|12000|21700|COST-SECRET|MARGIN-SECRET|"contract"/.test(all) && !/54,321|65,432/.test(await p.evaluate(() => document.body.innerText)), 'no money in any answer or on the screen');
const post = b => p.evaluate(b => fetch('/.netlify/functions/soc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json()), b);
const bad = await post({ op: 'mm_files', refs: ['sb:crm-files/some-w9.pdf', 'sb:crm-files/elm1.jpg'] });
ok(bad.urls && !bad.urls['sb:crm-files/some-w9.pdf'] && !!bad.urls['sb:crm-files/elm1.jpg'], 'a file that is not a job photo is never handed out', bad);
ok((await post({ op: 'mm_addphoto', jobId: 'NOPE', dataUrl: 'data:image/png;base64,AAAA' })).ok === false, 'a photo for a job that is not there is refused');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'nothing hangs off the side of the screen');
ok(!errs.length, 'no page errors', errs);
console.log('MKTACTIVE ' + (PHONE ? 'phone' : 'pc') + ': ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
