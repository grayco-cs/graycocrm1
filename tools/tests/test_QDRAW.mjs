// test_QDRAW.mjs <build-dir> — patch QDRAW (owner 12/31: every customer is in the quarterly drawing by themselves). First the rule (who is in, one
// entry per person), then an Admin and the Marketing Manager on the page with the real functions. WHO=pc | phone. GC_SHOTS = a folder for pictures.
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
const Q = require(path.join(build, 'netlify/functions/_lib/qdraw.js')), cur = Q.quarter(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })), prev = Q.before(cur);
{ const e = Q.entries({ customers: [{ name: 'Demo Oak', email: 'Oak@Mail.Demo.co', phone: '(901) 555-0101' }, { name: 'Demo Elm', phone: '901-555-0102' }, { name: 'Demo Gone', email: 'gone@demo.co', archived: true }, { name: 'Demo Builder', email: 'b@demo.co', customerType: 'General Contractor' }, { name: 'Demo Blank' }],
    projects: [{ client: 'D. Oak', clientPhone: '+1 901 555 0101' }, { client: 'Demo Fir', clientEmail: 'fir@demo.co' }, { client: 'Demo Shop', clientEmail: 'shop@demo.co', type: 'Commercial' }, { client: 'Demo Elm', clientEmail: 'elm@demo.co', clientPhone: '9015550102' }],
    users: [{ name: 'Demo PM', email: 'pm@demo.co', phone: '9015550900' }], subs: [{ name: 'Demo Sub', email: 'sub@demo.co' }], members: [{ name: 'Demo Oak', email: 'oak@mail.demo.co' }, { name: 'Demo New', email: 'new@demo.co' }, { name: 'PM at home', email: 'x@demo.co', phone: '901 555 0900' }, { name: 'Sub', email: 'sub@demo.co' }] });
  ok(e.list.map(x => x.name).join() === 'Demo Oak,Demo Elm,Demo Fir,Demo New' && e.customers === 3 && e.signups === 1 && e.noContact === 1, 'one entry per person; staff, subs, companies and archived are left out', e);
  const y = Q.entries({ customers: [{ name: 'A', email: 'a@demo.co' }, { name: 'B', phone: '9015550111' }], projects: [{ client: 'A', clientEmail: 'a@demo.co', clientPhone: '9015550111' }] }); ok(y.list.length === 1, 'an e-mail and a phone of the same person become one entry', y);
  ok(Q.quarter('2027-03-31').endDate === '2027-03-31' && Q.quarter('2027-04-01').id === 'gwq_2027Q2' && Q.before(Q.quarter('2027-01-01')).id === 'gwq_2026Q4', 'the quarters', 0); }
cset('customers', [{ id: 'C1', name: 'Demo Oak', email: 'oak@demo.co', phone: '9015550101' }, { id: 'C2', name: 'Demo Elm', email: 'elm@demo.co' }]); cset('subs', []); cset('vendors', []);
cset('projects', cget('projects').map(j => ({ ...j, type: 'Remodel' })));
inbox.set('gc_ref_members', { key: 'gc_ref_members', value: [{ id: 'RM_1', name: 'Demo New', email: 'new@demo.co' }], updated_at: new Date().toISOString() });
inbox.set('gc_qdraw', { key: 'gc_qdraw', value: { [prev.id]: { id: prev.id, prize: 'Demo prize', at: day(1) } }, updated_at: new Date().toISOString() });
const rec = id => { let v = (inbox.get('gc_qdraw') || {}).value || {}; if (typeof v === 'string') v = JSON.parse(v); return v[id] || {}; };
const a = await launch(ADMIN), p = a.page(), errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
const shot = async (pg, n) => { if (SHOTS) await pg.screenshot({ path: SHOTS + '/' + WHO + '_' + n + '.png' }); }, txt = (pg, id) => pg.evaluate(i => (document.querySelector('[data-qd="' + i + '"]') || {}).innerText || '', id);
const tap = async sel => { await p.waitForSelector(sel, { timeout: 15000 }); await p.click(sel); };
ok(await until(() => p.evaluate(() => !!window._gcQDraw), 40000), 'the page is ready'); await p.evaluate(() => window._gcQDraw.open()); ok(await until(async () => /3 people are in/.test(await txt(p, cur.id))), 'the card shows who is in', await txt(p, cur.id));
ok(await p.$eval('[data-qd="' + cur.id + '"] input', i => i.value === ''), 'the prize is empty: nothing made up'); ok(!await p.$('[data-qd="' + cur.id + '"] [data-a="qd-draw"]') || prev.id === cur.id, 'no draw button before a prize and the last day');
await p.evaluate(() => document.querySelector('[data-qd]:last-of-type') && document.querySelectorAll('[data-qd]')[1].scrollIntoView()); await shot(p, 'admin');
await p.fill('[data-qd="' + cur.id + '"] input', 'Demo gift'); await tap('[data-qd="' + cur.id + '"] [data-a="qd-save"]'); ok(await until(() => rec(cur.id).prize === 'Demo gift'), 'the prize is saved', rec(cur.id));
ok(await until(async () => /You can draw the winner on/.test(await txt(p, cur.id))), 'it says when', await txt(p, cur.id));
const dr = '[data-qd="' + prev.id + '"] [data-a="qd-draw"]'; await tap(dr); await sleep(500); ok(!rec(prev.id).winner, 'the first tap only asks'); await tap(dr); ok(await until(() => rec(prev.id).winner), 'second tap: the winner is drawn', rec(prev.id));
ok(await until(async () => /Winner:/.test(await txt(p, prev.id))), 'and shown', await txt(p, prev.id)); ok(mails.length === 0, 'nothing was sent to anyone', mails.length);
await shot(p, 'drawn'); await tap('[data-qd="' + prev.id + '"] [data-a="qd-notify"]');
const q = () => { let v = cget('gc_approval_queue'); if (typeof v === 'string') v = JSON.parse(v); return (Array.isArray(v) ? v : (v && v.items) || []).filter(x => x.kind === 'mkt_giveaway'); };
ok(await until(() => q().length === 1), 'the winner e-mail waits in Approvals', q().length); ok(mails.length === 0, 'still nothing sent'); ok(await until(async () => /waits in Approvals/.test(await txt(p, prev.id)), 15000), 'the card says it waits', await txt(p, prev.id));
const again = await LIVE.mkt2.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer utok-u-mm-1' }, queryStringParameters: {}, body: JSON.stringify({ op: 'qdraw_set', id: cur.id, prize: 'x' }) }); ok(again.statusCode === 403 && rec(cur.id).prize === 'Demo gift', 'the Marketing Manager can\'t set the prize', again.statusCode);
if (WHO === 'pc') { await p.evaluate(() => window._gcFeatSearch && 0); const src = await p.evaluate(() => [...document.scripts].some(x => /act: 'qdraw'/.test(x.textContent) && /act: 'mktmeet'/.test(x.textContent))); ok(src, 'the search lists the drawing and the marketing meetings'); }
const m = await launch(MM1), mp = m.page(); await until(() => mp.evaluate(() => !!window._gcQDraw), 40000); await mp.evaluate(() => window._gcQDraw.open()); ok(await until(async () => /people are in/.test(await txt(mp, cur.id))), 'the Marketing Manager sees it', await txt(mp, cur.id));
ok(!await mp.$('[data-qd] input') && /Demo gift/.test(await txt(mp, cur.id)), 'and reads the prize, without boxes'); ok(!seen.some(x => /qdraw/.test(x.where) && /@demo\.co|901555/.test(x.body)), 'no customer e-mail or phone goes to him'); await shot(mp, 'marketing');
ok(!errs.length, 'no page errors', errs); console.log((fail ? '✗' : '✓') + ' QDRAW ' + WHO + ' ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
