// test_MKTMEET.mjs <build-dir> — patch MKTMEET (owner 12/28: the marketing meeting on the 1st and 15th "in our schedule", after a weekend or a
// holiday the next work day, January 1 left out, "easy to use and on app"). The people do what they would do: an Admin and the Marketing Manager
// (both kinds of sign-in) open the schedule in January, May and August 2027 and see it; a PM and a superintendent do not; an Admin opens one,
// writes notes, moves one, changes the time; the notes are there the next time. The clock is Thursday, January 14, 2027, 10 AM Central.
// WHO=pc (default) or WHO=phone. GC_SHOTS = a folder for pictures. Made-up people and data only.
import path from 'path'; import { createRequire } from 'module';
const RD = Date, AT = RD.parse('2027-01-14T16:00:00Z'), OFF = AT - RD.now();
class FD extends RD { constructor(...a){ if (a.length) super(...a); else super(RD.now() + OFF); } static now(){ return RD.now() + OFF; } } FD.parse = RD.parse; FD.UTC = RD.UTC; globalThis.Date = FD;
const CLOCK = '(function(){ var R = Date, off = ' + OFF + '; function F(){ if (!new.target) return new R(R.now() + off).toString(); return arguments.length ? new (Function.prototype.bind.apply(R, [null].concat([].slice.call(arguments))))() : new R(R.now() + off); } F.prototype = R.prototype; F.now = function(){ return R.now() + off; }; F.parse = R.parse; F.UTC = R.UTC; window.Date = F; })();';
const SHOTS = process.env.GC_SHOTS || '', WHO = process.env.WHO || 'pc', PHONE = WHO === 'phone', VP = PHONE ? { mobile: true } : {};
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + String(JSON.stringify(info)).slice(0, 700) : '')); } };
const ADMIN = 'demo_29@example.com', MM1 = 'mm@demo.example', MM2 = 'mmtwo@demo.example', PM = 'pm@demo.example', SUP = 'sup@demo.example', AWAY = new Set(), ADMIN2 = 'boss2@demo.example', EST = 'est@demo.example', CREW = 'crew@demo.example', DESK = 'desk@demo.example';
/* one run may take 7 minutes: ONLY = the letters to run (A = A to C, the default is ABCDE; F = the other people, an old open page, the bell, speed) */
const PART = process.env.ONLY || 'ABCDE';
const PEOPLE = [[ADMIN, 'u-bossone', 'Demo Admin', 'Admin', 'admin'], [MM1, 'u-mm', 'Demo Marketing', 'Marketing Manager', 'staff'], [MM2, 'u-mmtwo', 'Demo Marketing Two', 'Marketing Manager', 'staff'], [PM, 'u-pmx', 'Demo PM', 'Project Manager', 'staff'], [SUP, 'u-sup', 'Demo Super', 'Superintendent', 'staff'], ['desk@demo.example', 'u-desk', 'Demo Desk', 'Office Admin', 'staff'],
  [ADMIN2, 'u-second', 'Demo Admin Two', 'Admin', 'admin'], [EST, 'u-est', 'Demo Estimator', 'Estimator', 'staff'], [CREW, 'u-crew', 'Demo Crew', 'Field Crew', 'staff']];
const STAFF = {}; PEOPLE.forEach(p => { ACCOUNTS[p[0]] = Object.assign({}, ACCOUNTS[p[0]], { pw: 'Mm-Correct-1', id: p[1], name: p[2], role: p[4] }); STAFF[p[0]] = { email: p[0], name: p[2], role: p[4], active: true, profile: null, mkt_active: false }; });
Object.assign(STAFF[MM1], { active: false, profile: 'marketing', mkt_active: true });
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };
const day = d => new Date(Date.now() - d * 864e5).toISOString();
resetCloud();
cset('users', PEOPLE.map((p, i) => ({ id: 'u' + (i + 1), name: p[2], email: p[0], role: p[3], active: true })));
cset('projects', [{ id: 'JA', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN 38135', status: 'Active', type: 'Remodel', pm: 'Demo PM', superintendent: 'Demo Super', contract: 54321, createdAt: day(80) }]);
cset('leads', [['Google Ads', { attrib: { gclid: 'x' } }], ['Google Ads', { attrib: { gclid: 'y' } }], ['Website', { sourceKind: 'website' }]].map((x, i) => Object.assign({ id: 'L' + i, name: 'Demo Lead ' + i, stage: 'New Lead', leadKind: 'Residential', source: x[0], createdAt: day(3 + i) }, x[1])));
cset('schedule', [{ id: 'S1', title: 'Demo cabinets go in', date: '2027-01-15', time: '8:00 AM', type: 'work', scope: 'company', pid: 'JA', assignee: 'Demo PM', by: 'Demo PM' }, { id: 'S2', title: 'Demo owner call', date: '2027-01-15', time: '1:00 PM', type: 'meeting', scope: 'company', assignee: 'Demo Admin', by: 'Demo Admin' }, { id: 'S3', title: 'Demo crew day', date: '2027-05-03', time: '8:00 AM', type: 'work', scope: 'company', pid: 'JA', assignee: 'Demo Super', by: 'Demo PM' }]);
cset('gc_photos', Array.from({ length: 12 }, (_, i) => ({ id: 'g' + i, jobId: 'JA', ref: 'sb:crm-files/a' + i + '.jpg', tag: 'During', at: day(1 + i / 2) })));
cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: day(1) } }, reviews: { r1: { id: 'r1', source: 'google', author: 'Demo K', rating: 5, date: '2027-01-08', at: day(6) }, r2: { id: 'r2', source: 'google', author: 'Demo S', rating: 5, date: '2027-01-11', at: day(3) } },
  posts: { p1: { id: 'p1', title: 'Before and after: Bartlett kitchen', status: 'posted', postedAt: day(4), at: day(4) }, p2: { id: 'p2', title: 'Winter roof check', status: 'waiting', at: day(1), scheduleAt: '2027-01-20T17:00:00Z' } }, experiments: { x1: { id: 'x1', title: 'Yard signs in Bartlett', stage: 'running', createdAt: day(30), at: day(30) } } });
cset('gc_office_tasks', [{ id: 'T1', label: 'Order door hangers', forRole: 'marketing', done: false, addedBy: 'Demo Admin' }]); cset('gc_automation_pause', { on: false });
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN });
['ANTHROPIC_API_KEY', 'STAFF_EMAILS', 'GOOGLE_SA_EMAIL', 'GOOGLE_SA_KEY', 'COMPANYCAM_TOKEN'].forEach(k => delete process.env[k]);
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
    if (DOWN && name === 'soc') return r.abort();
    const mod = LIVE[name]; let op = ''; try { const b = JSON.parse(req.postData() || '{}'); op = b.op || b.action || ''; if (b.action && b.op) op = b.action + '.' + b.op; } catch (e) {}
    if (!mod) { calls.push({ who, m: req.method(), name, op, status: 'nofn', t: Date.now() }); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    const ev = { httpMethod: req.method(), path: u.pathname, headers: Object.assign({ origin: 'https://app.local' }, h), queryStringParameters: Object.fromEntries(u.searchParams), body: req.postData() || '' };
    let res; try { res = await mod.handler(ev); } catch (e) { res = { statusCode: 500, body: JSON.stringify({ error: 'THROW ' + String(e && e.message) }) }; }
    res = res || { statusCode: 500, body: '{"error":"no response"}' };
    const bodyTxt = res.isBase64Encoded ? '' : String(res.body || '');
    calls.push({ who, m: req.method(), name, op, act: (() => { try { return JSON.parse(req.postData()).act || ''; } catch (e) { return ''; } })(), status: res.statusCode });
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
  for (;;) { try { c = await computer(email.split('@')[0], Object.assign({ build, init: CLOCK }, VP)); break; } catch (e) { if (++tries > 4) throw e; await sleep(5000); } }
  await fnRoute(c, email); await dbRoutes(c, email === MM1);
  await signIn(c, email, 14000);
  await until(() => c.ev(() => !!(window._gcMktMeet && window._gcPrebidSched) && (window._gcIsMM() || !!(window._gcMeNow && (window._crm.users || []).length >= 6))), 60000); await sleep(2500);
  return c;
}
async function until(fn, ms = 30000){ const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; }

/* ── what a person sees and presses ── */
const shot = async (c, n) => { if (SHOTS) await c.ev(() => [...document.body.children].forEach(x => { if (/^\W*WRONG SITE/.test(x.textContent)) x.style.display = 'none'; }));   /* the bar only a test address shows */
  if (SHOTS) await c.page().screenshot({ path: SHOTS + '/' + WHO + '_' + n + '.png' }).catch(e => console.log('    (no picture ' + n + ': ' + String(e.message).slice(0, 80) + ')')); };
const press = (c, re) => c.ev(src => { const rx = new RegExp(src), b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim()) && x.offsetParent !== null); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
const D = { jan: ['2027', 'Jan'], feb: ['2027', 'Feb'], may: ['2027', 'May'], aug: ['2027', 'Aug'], n28: ['2028', 'Jan'] };
/* the Schedule page of the computer: the rows of one month */
async function month(c, tab, m){ await press(c, tab); await sleep(400); await press(c, new RegExp('^' + D[m][0] + '$')); await sleep(300); await press(c, new RegExp('^' + D[m][1] + '( \\(\\d+\\))?$')); await sleep(700);
  return c.ev(() => [...document.querySelectorAll('tbody tr')].filter(tr => tr.querySelectorAll('td').length >= 8 && /Marketing meeting/.test(tr.innerText)).map(tr => { const td = tr.querySelectorAll('td'); return td[1].innerText.trim() + ' ' + td[2].innerText.trim(); })); }
/* 📅 My Schedule of the phone app: the rows of the week that begins on a day */
async function week(c, d){ await c.ev(d => { window._gcPmField.open({ view: 'week', day: d }); }, d); await sleep(700); return c.ev(() => [...document.querySelectorAll('.gc-pmf-sheet[data-pmf-sheet="sched"] .gc-pmf-day')].map(x => [...x.querySelectorAll('.gc-pmf-it')].filter(y => /Marketing meeting/.test(y.innerText)).map(y => x.getAttribute('data-day') + ' ' + y.querySelector('.tm').innerText.trim())).flat()); }
const panel = c => c.ev(() => { const p = document.getElementById('gc-mkm'); return p ? { t: p.innerText, w: (p.querySelector('[data-mkm-when]') || {}).innerText || '', n: (p.querySelector('[data-mkm-notes]') || {}).value, wide: document.documentElement.scrollWidth > innerWidth + 1 || p.scrollWidth > innerWidth + 1, box: (() => { const r = p.querySelector('.p').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(), a: [...p.querySelectorAll('[data-mkm-a]')].map(x => x.getAttribute('data-mkm-a') + ':' + x.querySelector('i').innerText) } : null; });
const ready = c => until(async () => { const p = await panel(c); return p && !/Loading…/.test(p.t) && p; });
const shut = c => c.ev(() => { const p = document.getElementById('gc-mkm'), b = [...p.querySelectorAll('.gc-pu-back,[data-m="close"]')].find(x => x.offsetParent !== null); b.click(); });   /* ✕, on the phone the app’s ‹ Back */
const inP = (c, sel) => c.page().locator('#gc-mkm ' + sel).first().click({ timeout: 8000 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), clean = l => l.map(x => x.replace(/\s+/g, ' '));
const has = (l, ...d) => l.length === d.length && d.every((x, i) => new RegExp(x).test(l[i]));
const meets = email => calls.filter(x => x.who === email && x.op === 'mktmeet');
async function checks(c, who, wantNone){
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e)); ok(!errs.length && !c.dialogs.length, who + ': no page error, no pop-up question', [errs, c.dialogs]);
}
const seen3 = async (c, who) => {
  if (PHONE) {
    const a = await week(c, '2027-01-11'), m = await week(c, '2027-05-01'), m2 = await week(c, '2027-05-17'), g = await week(c, '2027-07-31');
    ok(same(a, ['2027-01-15 9:00 AM']) && same(m, ['2027-05-03 9:00 AM']) && same(m2, ['2027-05-17 9:00 AM']) && same(g, ['2027-08-02 9:00 AM']), who + ', phone app, 📅 My Schedule: Fri Jan 15, Mon May 3 (the 1st is a Saturday), Mon May 17, Mon Aug 2 — once each, 9:00 AM', [a, m, m2, g]);
  } else {
    await c.ev(() => window._setView('schedule')); await sleep(2500);
    const T = /^👤 My Schedule/, a = await month(c, T, 'jan'), f = await month(c, T, 'feb'), m = await month(c, T, 'may'), g = await month(c, T, 'aug'), n = await month(c, T, 'n28');
    ok(has(a, '15.* 9:00 AM'), who + ', January 2027: the 15th at 9:00 AM, once, and nothing on January 1', a);
    ok(has(f, '1\\b', '16'), who + ', February: Mon 1 and Tue 16 (Presidents’ Day is the 15th)', f);
    ok(has(m, '3\\b', '17') && has(g, '2\\b', '16'), who + ', May: Mon 3 and Mon 17; August: Mon 2 and Mon 16', [m, g]);
    ok(has(n, '3\\b', '18'), who + ', it goes on: January 2028', n);
  }
};
const none3 = async (c, who, email, asks) => {
  if (PHONE) { const L = [].concat(await week(c, '2027-01-11'), await week(c, '2027-05-01'), await week(c, '2027-07-31')), home = await c.ev(() => { try { window._gcField.render(); } catch (e) {} const h = document.getElementById('_gcJobPick'); return !!h && /Marketing meeting/.test(h.innerText); }); ok(!L.length && !home, who + ', phone app: no marketing meeting on the schedule or Home', [L, home]); }
  else { await c.ev(() => window._setView('schedule')); await sleep(2500); let L = []; for (const t of [/^👤 My Schedule/, /^👁 Everything/, /^🏢 /]) for (const m of ['jan', 'may', 'aug']) L = L.concat(await month(c, t, m)); ok(!L.length, who + ': no marketing meeting on any tab of the schedule', L); }
  const x = await c.ev(() => ({ o: window._gcMktMeet.open('MKTMEET_2027-01-15'), n: window._gcMktMeet.notice(), l: window._gcBidDates.list({ all: true, from: '2027-01-01', to: '2027-12-31', name: 'Demo Admin' }).filter(y => /MKTMEET/.test(y.id)).length, p: !!document.getElementById('gc-mkm') }));
  ok(!x.o && !x.n && !x.l && !x.p && (asks || !meets(email).length), who + ': it can not be opened, no notice' + (asks ? '' : ', and his CRM never asks the server for it'), [x, meets(email)]); await checks(c, who);
};

/* what the Marketing Manager has: the first screen of Marketing, his Team schedule and his Content calendar (he has no 📅 Schedule page) */
const look = async (c, who) => {
  await c.ev(p => { try { if (p) window._gcMktPhone.open(); else window._gcMktExt.go('home'); } catch (e) {} }, PHONE); const hc = await until(() => c.ev(() => { const x = document.querySelector('[data-gc-mkm-home]'); return x && x.offsetParent !== null && x.innerText.replace(/\s+/g, ' '); }), 20000);
  ok(hc && /Friday, January 15 at 10:30 AM/.test(hc), who + ': his first screen shows the next marketing meeting', hc); if (PHONE) ok(await c.ev(() => document.querySelector('[data-gc-mkm-home]').getBoundingClientRect().top < 420), who + ': on the phone it is at the top, no scrolling'); await shot(c, (who === 'Marketing Manager' ? 'mm_' : 'mm2_') + 'home');
  await c.ev(p => p ? void window._gcMktPhone.go('mmteam') : window._gcMktExt.go('mmteam'), PHONE); const tm = await until(() => c.ev(() => { const l = [...document.querySelectorAll('.gmt [data-gc-mkm], [data-gc-mkm]')].filter(x => x.offsetParent !== null && /Marketing meeting/.test(x.innerText)); return l.length ? l.map(x => x.innerText.replace(/\s+/g, ' ')) : null; }), 20000); ok(tm && tm.length === 1 && /10:30 AM/.test(tm[0]), who + ': his Team schedule has it this week, once', tm); await shot(c, (who === 'Marketing Manager' ? 'mm_' : 'mm2_') + 'team');
  await c.ev(p => p ? void window._gcMktPhone.go('calendar') : window._gcMktExt.go('calendar'), PHONE); await until(() => c.ev(() => !!document.querySelector('[data-pc-root] [data-pc-day]')), 20000); await sleep(1500); const cal = new Set(); for (let i = 0; i < (PHONE ? 16 : 8); i++) { const r = await c.ev(() => [document.querySelector('.pc-top h2').innerText, [...document.querySelectorAll('[data-pc-root] .mkm')].filter(x => /Marketing meeting/.test(x.innerText)).map(x => x.closest('[data-pc-day]').getAttribute('data-pc-day'))]); r[1].forEach(x => cal.add(x)); if (new Set(r[1]).size !== r[1].length) cal.add('twice'); if (i === (PHONE ? 0 : 4)) await shot(c, (who === 'Marketing Manager' ? 'mm_' : 'mm2_') + 'cal'); await c.ev(() => document.querySelector('[data-pc-nav="1"]').click()); await sleep(300); }
  { const L = [...cal].sort().filter(x => x < '2027-08-10'), W0 = ['01-15', '02-01', '02-16', '03-01', '03-15', '04-01', '04-15', '05-05', '05-17', '06-01', '06-15', '07-01', '07-15', '08-02'].map(x => '2027-' + x); ok(same(L, W0), who + ': his Content calendar, page by page to August: Jan 15, Feb 1 and 16, … May 5 and 17, … Aug 2, once each', L); }
};
const ALONE = !PART.includes('A'), TM = ALONE ? '9:00 AM' : '10:30 AM';
const NOTE = 'More before and after pictures. Budget $2,500 for yard signs.';
try {
  let c, p; if (PART.includes('A')) { console.log('A. an Admin'); c = await launch(ADMIN);
  if (PHONE) {
    const home = await until(() => c.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick .gc-pmf-it')].filter(x => /Marketing meeting/.test(x.innerText) && x.offsetParent !== null); return b.length ? b.map(x => x.innerText.replace(/\s+/g, ' ')) : null; }), 25000);
    ok(home && home.length === 1 && /9:00 AM/.test(home[0]), 'his phone Home shows it under Tomorrow, once', home); await c.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick .gc-pmf-it')].find(x => /Marketing meeting/.test(x.innerText)); if (b) b.scrollIntoView({ block: 'center' }); }); await shot(c, 'home');
  }
  await seen3(c, 'Admin');
  if (!PHONE) { await month(c, /^👤 My Schedule/, 'jan'); await shot(c, 'jan'); await month(c, /^👤 My Schedule/, 'may'); await shot(c, 'may'); const e = await month(c, /^👁 Everything/, 'may'); ok(has(e, '3\\b', '17'), '👁 Everything: also once each, not once per person', e);
    const co = await month(c, /^🏢 Active Company/, 'may'); ok(!co.length, 'not on the 🏢 Active Company tab (the jobs’ work)', co); await month(c, /^👤 My Schedule/, 'jan'); await c.page().locator('tbody tr', { hasText: 'Marketing meeting' }).first().click(); }
  else { await week(c, '2027-01-11'); await shot(c, 'week'); await c.page().locator('.gc-pmf-sheet[data-pmf-sheet="sched"] .gc-pmf-it', { hasText: 'Marketing meeting' }).first().click(); }
  p = await ready(c);
  ok(p && /Friday, January 15, 2027/.test(p.w) && /9:00 AM to 10:00 AM/.test(p.w), 'a tap opens the meeting: day and time', p && p.w);
  ok(p && ['leads:3', 'posts:1', 'waiting:1', 'reviews:2', 'photos:12', 'ideas:1', 'tasks:1'].every(x => p.a.includes(x)) && /since the last meeting, December 28/.test(p.t) && /Google Ads 2/.test(p.t), '“What to go over”: leads by source, posts, reviews, photos, ideas, tasks since December 28', p && [p.a, p.t.slice(0, 300)]);
  ok(p && !p.wide && (!PHONE || p.box[0] === 390 && p.box[1] >= 840), PHONE ? 'full screen on the phone, nothing sticks out at the side' : 'nothing sticks out', p && [p.wide, p.box]);
  await c.page().locator('#gc-mkm [data-mkm-notes]').fill(NOTE); await inP(c, '[data-m="note"]'); ok(await until(() => c.ev(() => /Saved ✓/.test((document.querySelector('[data-mkm-msg]') || {}).innerText)), 15000), 'notes: written and saved'); await c.ev(() => { document.getElementById('gc-mkm').scrollTop = 0; }); await shot(c, 'open');
  await shut(c); await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-01-15')); p = await ready(c); ok(p && p.n === NOTE, 'closed and opened again: the notes are there', p && p.n);
  /* no signal: nothing is lost */
  DOWN = true; await c.page().locator('#gc-mkm [data-mkm-notes]').fill(NOTE + ' Call the print shop.'); await inP(c, '[data-m="note"]'); const nx = await until(() => c.ev(() => { const t = (document.querySelector('[data-mkm-msg]') || {}).innerText || ''; return /kept on this device/.test(t) ? t : ''; }), 15000); await shut(c); await sleep(500); DOWN = false; await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-01-15')); p = await ready(c);
  ok(nx && p && / Call the print shop\.$/.test(p.n), 'no signal while saving: it says so and the words are still there', [nx, p && p.n]); await inP(c, '[data-m="note"]'); await until(() => c.ev(() => /Saved ✓/.test(document.querySelector('[data-mkm-msg]').innerText)), 15000); await shut(c);
  console.log('B. the Admin moves one, cancels one, changes the time');
  await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-05-01')); p = await ready(c); ok(p && /fills in by itself after the meeting on/.test(p.t) && /May 1 is a Saturday/.test(p.t), 'May 3: it says why it is on a Monday, and that the list fills in later', p && p.t.slice(0, 250));
  await inP(c, '[data-m="move"]'); await c.page().locator('#gc-mkm [data-mkm-d]').fill('2027-05-05'); await c.page().locator('#gc-mkm [data-mkm-t]').fill('14:30'); await shot(c, 'move'); await inP(c, '[data-m="move2"]'); p = await until(async () => { const x = await panel(c); return x && /May 5, 2027/.test(x.w) && x; }, 15000); ok(p && /2:30 PM/.test(p.w), 'moved to Wednesday May 5 at 2:30 PM', p);
  await inP(c, '[data-m="rule"]'); await sleep(300); await shot(c, 'rule'); await c.page().locator('#gc-mkm [data-mkm-rt]').fill('10:30'); await inP(c, '[data-m="rule2"]'); ok(await until(() => c.ev(() => /Saved ✓/.test((document.querySelector('[data-mkm-msg]') || {}).innerText)), 15000), 'general time changed to 10:30 AM');
  await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-08-15')); await ready(c); await inP(c, '[data-m="move"]'); await inP(c, '[data-m="cancel"]'); await inP(c, '[data-m="cancel2"]'); await until(() => c.ev(() => /Cancelled/.test(document.getElementById('gc-mkm').innerText)), 15000); await shut(c);
  if (PHONE) { const m = await week(c, '2027-05-01'), m2 = await week(c, '2027-05-17'), g = await week(c, '2027-08-14'), j = await week(c, '2027-01-11'); ok(same(m, ['2027-05-05 2:30 PM']) && same(m2, ['2027-05-17 10:30 AM']) && !g.length && same(j, ['2027-01-15 10:30 AM']), 'phone schedule: May 5 at 2:30 PM (moved by hand stays), May 17 and Jan 15 at 10:30 AM, Aug 16 gone', [m, m2, g, j]); }
  else { await c.ev(() => window._setView('schedule')); await sleep(1500); const T = /^👤 My Schedule/, m = await month(c, T, 'may'), g = await month(c, T, 'aug'), j = await month(c, T, 'jan'); ok(has(m, '5.* 2:30 PM', '17.* 10:30 AM') && has(g, '2\\b.* 10:30 AM') && has(j, '15.* 10:30 AM'), 'schedule: May 5 at 2:30 PM (moved by hand stays), May 17 and Jan 15 at 10:30 AM, Aug 16 gone', [m, g, j]);
    await c.ev(() => window._setView('dashboard')); const ds = await until(() => c.ev(() => { const b = [...document.querySelectorAll('#gc-dsched [data-gc-mkm]')]; return b.length ? b.map(x => { let d = x; while (d && !d.classList.contains('gc-ds-day')) d = d.previousElementSibling; return (d ? d.innerText : '') + ' ' + x.innerText.replace(/\s+/g, ' '); }) : null; }), 20000); ok(ds && ds.length >= 1 && /tomorrow|15/i.test(ds[0]) && /10:30/.test(ds[0]) && new Set(ds).size === ds.length, 'the Dashboard’s schedule card shows the next one', ds); if (ds) { await c.page().locator('#gc-dsched [data-gc-mkm]').first().click(); p = await ready(c); ok(p && /January 15/.test(p.w), 'a click there opens it', p && p.w); await shut(c); } }
  const nt = await c.ev(() => window._gcFieldAlerts().filter(x => /Marketing meeting/.test(x.label))); ok(nt.length === 1 && /Fri, Jan 15 at 10:30 AM/.test(nt[0].label), 'the day before: one line in the app’s bell, no more', nt);
  ok(!(cget('schedule') || []).some(x => /MKTMEET|Marketing meeting/.test(JSON.stringify(x))) && !(await c.ev(() => (window._crm.schedule || []).some(x => /MKTMEET/.test(x.id)))), 'nothing is saved in the schedule'); await checks(c, 'Admin'); ok(meets(ADMIN).filter(x => x.act === 'get').length <= 2, 'his CRM asked the server for the dates once', meets(ADMIN).map(x => x.act)); await c.close();

  console.log('C. the Marketing Manager (marketing sign-in)'); c = await launch(MM1);
  await c.ev(() => window._setView('marketing')); await sleep(1500); await look(c, 'Marketing Manager');
  await c.ev(() => window._gcMktExt.go('home')); await sleep(500); await c.page().locator('[data-gc-mkm-home] button').first().click(); p = await ready(c); ok(p && p.a.includes('leads:3') && !/Change the marketing meetings|Move or cancel/.test(p.t), 'he opens it: the same list, no Admin buttons', p && [p.a, p.t.slice(0, 200)]);
  ok(p && /More before and after pictures/.test(p.t) && !/2,500|\$\s?\d/.test(p.t), 'the Admin’s notes are there without the dollar amount', p && p.t.slice(-300)); await c.page().locator('#gc-mkm [data-mkm-notes]').fill('I film the kitchen on Friday'); await shut(c); await sleep(1500);
  await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-01-15')); p = await ready(c); ok(p && p.n === 'I film the kitchen on Friday', 'closed without pressing Save: his notes were kept', p && p.n); await shot(c, 'mm_open'); await shut(c); await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-02-01')); p = await ready(c); await sleep(300); ok(p && /Notes from the last meeting/.test(p.t) && /I film the kitchen/.test(p.t) && /More before and after/.test(p.t), 'February 1 shows the notes of January 15', p && p.t.slice(0, 500));
  ok(!(await c.ev(() => window._gcMktMeet.state().admin)) && !seen.some(x => /mktmeet/.test(x.where) && /54,?321|2,500|contract/.test(x.body)), 'no money in anything the server sent him for it'); await checks(c, 'Marketing Manager'); await c.close(); }

  if (PART.includes('D')) { console.log('D. the employee whose position is Marketing Manager'); c = await launch(MM2); await until(() => c.ev(() => window._gcMktMeet.state().at > 0), 20000); await sleep(800);
  if (PHONE) {
    /* r405: he starts in the marketing app; the meeting is on its Home and under More */
    const mh = await until(() => c.ev(() => { const x = document.querySelector('#gc-mp [data-gc-mkm-home]'); return x && x.offsetParent !== null && x.innerText.replace(/\s+/g, ' '); }), 30000); ok(mh && mh.includes('Friday, January 15 at ' + TM), 'the marketing app, Home: the meeting of tomorrow', mh); await sleep(600); await shot(c, 'mm2_home');
    await c.page().locator('#gc-mp [data-gc-mkm-home] button').click(); p = await ready(c); ok(p && /January 15/.test(p.w), 'a tap opens it over the app', p && p.w); await shut(c); await sleep(600);
    await c.page().locator('#gc-mp .ft [data-k="more"]').click(); await sleep(900); await c.page().locator('#gc-mp [data-k="mkmeet"]').first().click(); p = await ready(c); ok(p && /January 15/.test(p.w), 'More → Marketing meetings opens it too', p && p.w); await shut(c); await sleep(600);
    await c.ev(() => window._gcMktPhone.go('field')); await sleep(1500);
    const l = await until(() => c.ev(() => { const x = document.querySelector('#gc-to-strip [data-to-a="mine"]'); return x && /Marketing meeting/.test(x.innerText) && x.innerText.replace(/\s+/g, ' '); }), 40000); ok(/Tomorrow: Marketing meeting/.test(l), 'his phone Home, 📅 My schedule: Tomorrow: Marketing meeting', l); 
    await c.page().locator('#gc-to-strip [data-to-a="mine"]').click(); await sleep(700); await shot(c, 'mm2_sched'); await c.page().locator('.gc-to-ov [data-gc-mkm]').first().click(); p = await ready(c); ok(p && /January 15/.test(p.w), 'he taps it there and the meeting opens', p && p.w); await shut(c); await sleep(1200); await c.ev(() => [...document.querySelectorAll('.gc-to-ov .gc-pu-back,.gc-to-ov [data-to-x]')].find(x => x.offsetParent !== null).click()); await sleep(1200);
    /* who puts Home back over the page, if someone does */
    await c.ev(() => { const L = window.__homeLog = [], t0 = performance.now(), say = x => L.push(Math.round(performance.now() - t0) + ' ' + x), ap = Node.prototype.appendChild; Node.prototype.appendChild = function(n){ if (n && n.id === '_gcJobPick') say('Home made: ' + new Error().stack.split('\n').slice(2, 9).map(x => x.trim().replace(/https?:\/\/[^/]+\//, '')).join(' < ')); return ap.apply(this, arguments); };
      ['pointerdown', 'pointerup', 'click'].forEach(k => window.addEventListener(k, e => { const b = e.target.closest && e.target.closest('[data-tile]'); say(k + ' ' + (b ? b.getAttribute('data-tile') : (e.target.id || e.target.className || e.target.tagName))); }, true)); const sv = window._setView; window._setView = function(v){ say('page ' + v); return sv.apply(this, arguments); }; new MutationObserver(ms => ms.forEach(m => m.removedNodes.forEach(n => { if (n.id === '_gcJobPick') say('Home gone'); }))).observe(document.body, { childList: true }); say('view before ' + localStorage.getItem('grayco_view') + ', field ' + document.documentElement.className.slice(0, 120)); });
    await c.page().locator('#_gcJobPick button', { hasText: /Marketing\s*$/ }).first().click();
    const over = []; for (let i = 0; i < 20; i++) { await sleep(1000); over.push(await c.ev(() => document.getElementById('_gcJobPick') ? 1 : 0)); } ok(!over.some(Boolean), 'he taps the Marketing tile: Marketing is on top and stays there for 20 seconds, no Home over it', [over.join(''), await c.ev(() => window.__homeLog)]); }
  else await c.page().locator('nav button, aside button', { hasText: /Marketing\s*$/ }).first().click();
  const hm = await until(() => c.ev(() => { const x = document.querySelector('[data-gc-mkm-home]'); return x && x.offsetParent !== null && x.innerText.replace(/\s+/g, ' '); }), 20000); ok(hm && hm.includes('Friday, January 15 at ' + TM), 'Marketing, first screen: the next marketing meeting', hm); await shot(c, 'mm2_mkt'); await c.page().locator('[data-gc-mkm-home] button').first().click(); p = await ready(c); ok(p && !/Change the marketing meetings|Move or cancel/.test(p.t), 'he opens it, no Admin buttons');
  await inP(c, '[data-m="dates"]'); const al = await c.ev(() => [...document.querySelectorAll('#gc-mkm [data-mkm-all] .l')].map(x => x.innerText.replace(/\s+/g, ' ').replace(/ Open$/, ''))); await shot(c, 'mm2_all');
  ok(al.length === (ALONE ? 47 : 46) && al[0] === 'Friday, January 15, 2027 ' + TM && al.filter(x => /May \d+, 2027/.test(x)).join('|') === (ALONE ? 'Monday, May 3, 2027 ' + TM : 'Wednesday, May 5, 2027 2:30 PM') + '|Monday, May 17, 2027 ' + TM && al.filter(x => /August \d+, 2027/.test(x)).join('|') === 'Monday, August 2, 2027 ' + TM + (ALONE ? '|Monday, August 16, 2027 ' + TM : '') && al.includes('Monday, January 3, 2028 ' + TM) && new Set(al).size === al.length, '“All the coming meetings”: this year and next, January, May and August too, once each', [al.length, al.slice(0, 16)]); await c.page().locator('#gc-mkm [data-m="see"]').nth(1).click(); p = await ready(c); ok(p && /February 1/.test(p.w), 'one tap opens one of them', p && p.w); await shut(c);
  await checks(c, 'Marketing employee'); await c.close(); }

  if (PART.includes('E')) { console.log('E. a PM and a superintendent'); for (const [n, e] of [['PM', PM], ['Superintendent', SUP]]) { c = await launch(e); await none3(c, n, e); await c.close(); } }

  if (PART.includes('F')) {
    const srv = async (id, b) => { const r = await LIVE.soc.handler({ httpMethod: 'POST', path: '/.netlify/functions/soc', headers: { origin: 'https://app.local', authorization: 'Bearer utok-' + id + '-x' }, queryStringParameters: {}, body: JSON.stringify(Object.assign({ op: 'mktmeet' }, b)) }); return JSON.parse(r.body); };
    console.log('F. the second Admin, a page left open, the bell; the office, an estimator, field crew'); c = await launch(ADMIN2); const zone = await c.ev(() => Intl.DateTimeFormat().resolvedOptions().timeZone + ' ' + new Date().toString().slice(0, 24)); console.log('    (this device: ' + zone + ')'); if (process.env.ZONE) ok(zone.includes(process.env.ZONE), 'the device is set to ' + process.env.ZONE);
    await seen3(c, 'second Admin');
    { const v = await c.ev(() => ['Demo PM', 'Demo Super', 'Demo Estimator', 'Demo Crew', 'Demo Marketing Two', 'Demo Admin'].map(n => window._gcPrebidSched.mix([], 'mine', n, []).filter(x => x._gcKind === 'mktmeet').length > 0 ? 1 : 0).join('') + ' ' + ['Demo PM', 'Demo Marketing Two'].map(n => window._gcBidDates.list({ name: n, all: false, from: '2027-01-01', to: '2027-12-31' }).filter(x => x.mkm).length > 0 ? 1 : 0).join('')); ok(v === '000011 01', 'an Admin looks at another person\u2019s schedule: the meeting is there for marketing and Admins, not for a PM, superintendent, estimator or crew', v); }
    if (PHONE) { for (const v of ['day', 'week']) { const n = await c.ev(v => { window._gcPmField.open({ view: v, day: '2027-02-16' }); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.gc-pmf-sheet[data-pmf-sheet="sched"] .gc-pmf-it')].filter(x => /Marketing meeting/.test(x.innerText)).length), 700)); }, v); ok(n === 1, 'phone schedule, ' + v + ' of February 16: once', n); } }
    else { await c.ev(() => window._setView('dashboard')); await until(() => c.ev(() => { const x = document.querySelector('#gc-dsched'); return x && !/Loading your schedule/.test(x.innerText); }), 40000); await sleep(1000); const t = await c.ev(() => document.querySelector('#gc-dsched') ? [...document.querySelectorAll('#gc-dsched .gc-ds-row')].filter(x => /Marketing meeting/.test(x.innerText)).length : -1); ok(t === 1 || t === 2, 'Dashboard schedule: each meeting once', [t, await c.ev(() => (document.querySelector('#gc-dsched') || {}).innerText)]); await c.ev(() => window._setView('schedule')); await sleep(1500); }
    /* another Admin moves February 1 while this page is open: opening it shows the new time, the schedule too */
    const mv = await srv('u-bossone', { act: 'move', key: '2027-02-01', date: '2027-02-03', time: '15:15' }); await c.ev(() => window._gcMktMeet.open('MKTMEET_2027-02-01')); p = await until(async () => { const x = await panel(c); return x && /February 3/.test(x.w) && x; }, 15000); ok(mv.ok && p && /3:15 PM/.test(p.w), 'a page left open: the other Admin’s change is there when the meeting is opened', [mv.error, p && p.w]); await shut(c); await sleep(500);
    ok(same(await c.ev(() => window._gcMktMeet.between('2027-02-01', '2027-02-28').map(x => x.date + ' ' + x.time)), ['2027-02-03 15:15', '2027-02-16 09:00']), 'and on his schedule: moved, not twice');
    /* the settings are read fresh: what another Admin ticked a moment ago is not lost by Save */
    await srv('u-bossone', { act: 'rule', people: [DESK] }); await c.ev(() => window._gcMktMeet.settings()); await until(() => c.ev(() => !!document.querySelector('[data-mkm-who] input'))); await c.page().locator('#gc-mkm [data-mkm-rm]').selectOption('45'); await inP(c, '[data-m="rule2"]'); await until(() => c.ev(() => /Saved ✓/.test((document.querySelector('[data-mkm-msg]') || {}).innerText)), 15000);
    const g = await srv('u-bossone', { act: 'get' }); ok(g.cfg && same(g.cfg.people, [DESK]) && g.cfg.rules[g.cfg.rules.length - 1].mins === 45, 'two Admins change the settings one after the other: both changes are kept', g.cfg); await shut(c);
    DOWN = true; await c.ev(() => window._gcMktMeet.settings()); const dn = await until(() => c.ev(() => { const b = document.querySelector('#gc-mkm .b'); return b && /Try again/.test(b.innerText) && b.innerText; }), 15000); DOWN = false; ok(!!dn && !(await c.ev(() => !!document.querySelector('[data-m="rule2"]'))), 'no signal: the settings say so, there is nothing to save by mistake', dn); await shut(c);
    if (PHONE) { await c.ev(() => { const o = document.querySelector('.gc-pmf-sheet'), b = o && [...o.querySelectorAll('.gc-pu-back,[data-pmf-x],.x')].find(x => x.offsetParent !== null); if (b) b.click(); }); await sleep(900); ok(!(await c.ev(() => !!document.querySelector('.gc-pmf-sheet'))), 'the schedule closes with its own button'); }
    await c.ev(() => window._gcOpenAlerts()); await sleep(400); const al = c.page().locator('._gcAlertRow', { hasText: 'Marketing meeting' }); const an = await al.count(); if (an) await al.first().click(); p = an && await ready(c); ok(an === 1 && p && /January 15/.test(p.w), 'the bell: one line, a tap opens the meeting', [an, p && p.w]); if (p) await shut(c);
    const sp = await c.ev(() => { const l = Array.from({ length: 4000 }, (_, i) => ({ id: 'x' + i, title: 'Demo ' + i, date: '2027-0' + (1 + i % 9) + '-1' + i % 10, time: '8:00 AM', scope: 'company', assignee: 'Demo PM', by: 'Demo PM' })), P = window._gcPrebidSched; P.ver(l); P.mix(l, 'all', 'Demo Admin Two', l); let t = performance.now(); for (let i = 0; i < 20; i++) { P.ver(l); P.mix(l, 'all', 'Demo Admin Two', l); } const a = (performance.now() - t) / 20; t = performance.now(); for (let i = 0; i < 300; i++) window._gcMktMeet.between('2027-01-01', '2027-12-31'); return [Math.round(a * 10) / 10, Math.round((performance.now() - t) / 3) / 100]; }); ok(sp[1] < 5, 'speed: the meetings add less than 5 thousandths of a second to a redraw (4,000 rows: ' + sp[0] + ' ms in all, meetings ' + sp[1] + ' ms)', sp);
    ok(!(await c.ev(() => JSON.stringify([window._crm.schedule, window._crm.tasks, window._crm.timeEntries]).includes('MKTMEET'))), 'it is in no list that labor, crew capacity, availability or reports read'); await checks(c, 'second Admin'); await c.close();
    c = await launch(DESK); await until(() => c.ev(() => window._gcMktMeet.state().at > 0), 20000); await sleep(800); const od = await c.ev(() => ({ m: window._gcMktMeet.member(), a: window._gcMktMeet.state().admin, l: window._gcBidDates.list({ name: 'Demo Desk', from: '2027-01-01', to: '2027-02-28' }).filter(x => /MKTMEET/.test(x.id)).map(x => x.date + ' ' + x.time) })); ok(od.m && !od.a && same(od.l, ['2027-01-15 9:00 AM', '2027-02-03 3:15 PM', '2027-02-16 9:00 AM']), 'the office person an Admin ticked has it, without the Admin buttons', od); await c.close();
    await srv('u-bossone', { act: 'rule', people: [] }); for (const [n, e] of [['office person, not ticked', DESK], ['Estimator', EST], ['field crew', CREW]]) { c = await launch(e); await none3(c, n, e, e === DESK); await c.close(); }
  }
  ok(!mails.length && !calls.some(x => x.m !== 'GET' && /texts|send-email|send-sms|notify/.test(x.name)), 'no e-mail and no text went out', [mails.length, calls.filter(x => x.m !== 'GET' && /texts|send-email|send-sms/.test(x.name)).slice(0, 3)]);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
console.log('MKTMEET (' + WHO + '): ' + pass + ' passed, ' + fail + ' failed'); try { if (H.closeAll) await H.closeAll(); } catch (e) {} process.exit(fail ? 1 : 0);
