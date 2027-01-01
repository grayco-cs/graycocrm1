// test_POSTCARDS.mjs <build-dir> — patch POSTCARDS (owner 12/29, a picture of Approvals > "Soc week: Marketing, the week of 2026-12-28: 3 posts (Mon / Wed /
// Thu), mentions insurance, a new template" with only a list of facts: "these marketing posts im approving i want to see the post and the photo going with
// it to approve it and be able to edit words"). His card exactly as the old code made it (tools/tests/lib/soc_week_old.mjs), waiting since the day before,
// handed to the office. The real page and the real server code against one made-up company; every outside call is a fake; nothing is posted.
// ROLE=admin | mm | office (who works the card; a second person is signed in on another computer), WHO=phone, MM=position, GC_SHOTS + GC_PICS = pictures,
// LOOK=1 = only open the card and take the picture (also for the old page).
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { week as oldWeek } from './lib/soc_week_old.mjs';
const SHOTS = process.env.GC_SHOTS || '', TAG = process.env.SHOT_TAG || '', PHONE = process.env.WHO === 'phone', ROLE = process.env.ROLE || 'admin', TWO = process.env.MM === 'position', WHO = (PHONE ? 'phone ' : 'pc ') + ROLE, VP = PHONE ? { mobile: true, viewport: { width: 390, height: 844 }, dsf: 2 } : { dsf: 2 };
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
const require = createRequire(import.meta.url), PICS = process.env.GC_PICS || '', build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (info !== undefined ? '  ' + String(JSON.stringify(info)).slice(0, 700) : '')); } };
const MM1 = 'mm@demo.example', MM2 = 'mmtwo@demo.example', ADMIN = 'demo_29@example.com', OFF = 'desk@demo.example', MM_EMAIL = TWO ? MM2 : MM1;
ACCOUNTS[MM1] = { pw: 'Mm-Correct-1', id: 'u-mm', role: 'staff' }; ACCOUNTS[OFF] = { pw: 'Mm-Correct-1', id: 'u-desk', role: 'office' }; ACCOUNTS[MM2] = { pw: 'Mm-Correct-1', id: 'u-mmtwo', role: 'staff' };
const STAFF = { [OFF]: { email: OFF, name: 'Demo Office', role: 'office', active: true, profile: null, mkt_active: false }, [ADMIN]: { email: ADMIN, name: 'Demo Admin', role: 'admin', active: true, profile: null, mkt_active: false },
  [MM1]: { email: MM1, name: 'Demo Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true }, [MM2]: { email: MM2, name: 'Demo Marketing Two', role: 'staff', active: true, profile: null, mkt_active: false } };
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };
/* ── made-up company: a house, a commercial job and one whose customer asked us not to post; all finished; nobody was asked for an OK ── */
const NOW = Date.now(), day = d => new Date(NOW - d * 864e5).toISOString(), sb = n => 'sb:crm-files/' + n, POSTED = [], texts = []; let NET = 'ok';
const MONDAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(NOW - 864e5), WK = oldWeek(MONDAY);   /* its first day was yesterday, whatever day this runs */
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Admin', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo Marketing', email: MM1, role: 'Marketing Manager', active: true }, { id: 'u5', name: 'Demo Marketing Two', email: MM2, role: 'Marketing Manager', active: true }, { id: 'u6', name: 'Demo Office', email: OFF, role: 'Office Manager', active: true }, { id: 'u4', name: 'Demo PM', email: 'pm@demo.example', role: 'Project Manager', active: true }]);
  const J = (id, name, type, more) => Object.assign({ id, name, client: name.split(' ').slice(0, 2).join(' '), address: '100 ' + name + ' St, Memphis, TN 38104', status: 'Completed', type, pm: 'Demo PM', contract: 54321, completedAt: day(20), createdAt: day(80) }, more || {});
  cset('projects', [J('H1', 'Demo Elm Roof', 'Roofing'), J('G1', 'Demo Ash Bath', 'Bath'), J('K1', 'Demo Oak Kitchen', 'Remodel'), J('W1', 'Demo Fir Den', 'Water damage')]);
  cset('gc_photos', ['H1:a_H1', 'H1:b_H1', 'G1:a_G1', 'K1:a_K1', 'W1:a_W1'].map((x, i) => { const [j, n] = x.split(':'); return { id: 'g-' + n, jobId: j, ref: sb(n + '.jpg'), thumbRef: sb(n + '_t.jpg'), tag: 'After', at: day(20 + i), by: 'Demo PM' }; }));
  const posts = {}; WK.posts.forEach(p => { posts[p.id] = p; });
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_expense_approvals', 'gc_sub_approvals', 'invoices', 'gc_approval_queue', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: day(1) } }, posts, socweeks: { [MONDAY]: WK.week } }); cset('gc_approval_queue', [WK.card]);
}
seed();
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN, OFFICE_EMAILS: OFF, AYRSHARE_API_KEY: 'ay-test', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
['ANTHROPIC_API_KEY', 'STAFF_EMAILS', 'GOOGLE_SA_EMAIL', 'GOOGLE_SA_KEY', 'META_PAGE_ID', 'META_PAGE_TOKEN'].forEach(k => delete process.env[k]);
const inbox = new Map([['probe', { key: 'probe', value: 1, updated_at: new Date().toISOString() }]]);
const mails = [];
function J(st, body){ return { ok: st >= 200 && st < 300, status: st, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(4), headers: { get: () => 'application/json' } }; }
function keysOf(q){ if (q.startsWith('eq.')) return [decodeURIComponent(q.slice(3))]; if (q.startsWith('in.(')) return q.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return null; }
let tick = 0; const stampI = () => new Date(Date.now() + (++tick)).toISOString();
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  let body = null; try { body = typeof init.body === 'string' && /^[\[{]/.test(init.body) ? JSON.parse(init.body) : init.body; } catch (e) { body = init.body; }
  if (u.host === 'api.resend.com') { mails.push(body); return J(200, { id: 'm' + mails.length }); }
  if (/ayrshare/.test(u.host)) { if (m === 'POST' && /\/post$/.test(u.pathname)) { POSTED.push(body); await sleep(700); if (NET === 'down') return J(400, { status: 'error', message: 'Facebook says the sign-in has run out' }); return J(200, { status: 'success', id: 'ay' + POSTED.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1' }, { platform: 'instagram', status: 'success', id: 'i1' }] }); } return J(200, {}); }
  if (/twilio/.test(u.host)) { texts.push(1); return J(200, {}); }
  if (u.host !== 'fn.sb.test') return J(404, { error: 'offline' });
  if (u.pathname === '/auth/v1/user') { const e = emailOfTok(String(hd.Authorization || hd.authorization || '').replace('Bearer ', '')); return e ? J(200, { id: ACCOUNTS[e].id, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3), role = (u.searchParams.get('role') || '').slice(3); let rows = e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF); if (role) rows = rows.filter(r => r.role === role); return J(200, rows.map(r => Object.assign({}, r))); }
  if (u.pathname === '/storage/v1/object/sign/crm-files') return J(200, (body.paths || []).map(x => ({ path: x, error: null, signedURL: '/object/sign/crm-files/' + x + '?token=t' })));
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return J(200, { signedURL: '/object/sign/' + u.pathname.split('/sign/')[1] + '?token=t' });
  if (u.pathname.startsWith('/storage/v1/')) return J(200, { Key: 'ok' });
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); const rows = (ks || [...cloud.keys()]).map(k => cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })); return J(200, rows); }
    /* a save that names the time it read is done only when nobody saved in between, and answers with the row (as the real database does) */
    if (m === 'PATCH' && u.searchParams.get('updated_at')) { const k = (keysOf(u.searchParams.get('key') || '') || [])[0], at = u.searchParams.get('updated_at').replace(/^eq\./, ''), cur = cloud.get(k); if (!cur || (at !== 'is.null' && cur.updated_at !== at)) return J(200, []); cset(k, body.value); if (cloud.get(k).updated_at === at) cloud.get(k).updated_at = stampI(); return J(200, [{ key: k, updated_at: cloud.get(k).updated_at }]); }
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
const CUSTQ = require(F + '/_lib/custquiet.js'); let EVENING = false; CUSTQ.postQuiet = () => EVENING;   /* the server's 7 PM to 7 AM rule: by day, whatever the clock says when this runs */
['soc', 'mkt', 'mkt2', 'referral', 'portal', 'staff-admin', 'x10', 'comms', 'bid-inbox', 'website-intake', 'plan-nightly', 'cust-care', 'portal-extra', 'social-post', 'send-email', 'mkt-report', 'review-queue', 'mkt-public', 'ai-assist', 'integrations', 'lead-source', 'mail-center', 'texts', 'photo-tag', 'automation-pause', 'storage-usage', 'crm-health', 'mkt-feat'].forEach(n => { try { LIVE[n] = require(F + '/' + n + '.js'); } catch (e) { if (!/Cannot find module/.test(String(e))) console.log('  (not loadable: ' + n + ': ' + String(e).slice(0, 80) + ')'); } });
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
  await fnRoute(c, email); await dbRoutes(c, email === MM1);
  await signIn(c, email, 14000);
  return c;
}
async function until(fn, ms = 30000){ const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; }
/* pictures: drawn, a made-up "finished room" in one colour each */
async function pics(c){ await c.ctx.route(u => /\/storage\/v1\/object\/sign\//.test(new URL(u).pathname), r => { const n = [...r.request().url().split('?')[0].split('/').pop().replace('_t.', '.')].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 360, 7);
  const fl = PICS && path.join(PICS, path.basename(r.request().url().split('?')[0]).replace('_t.', '.')); if (fl && fs.existsSync(fl)) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(fl) });
  r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(' + n + ',35%,82%)"/><rect y="430" width="800" height="170" fill="hsl(' + ((n + 30) % 360) + ',25%,60%)"/><rect x="90" y="190" width="620" height="260" rx="10" fill="hsl(' + n + ',45%,45%)"/><rect x="120" y="60" width="180" height="100" fill="#fff"/><rect x="500" y="60" width="180" height="100" fill="#fff"/><rect x="80" y="178" width="640" height="20" fill="#f8fafc"/></svg>' }); }); }

const listOf = v => { v = v && v.value !== undefined ? v.value : v; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v || []; }, Q = () => listOf(cget('gc_approval_queue')), card = () => Q().find(x => x.id === WK.id) || {}, post = k => ((listOf(cget('gc_mkt_v1'))).posts || {})[k] || {};
const ME = { admin: ADMIN, mm: MM_EMAIL, office: OFF }[ROLE], OTHER = ROLE === 'admin' ? MM_EMAIL : ADMIN, LOOK = !!process.env.LOOK, errs = [];
const a = await launch(ME), o = LOOK ? null : await launch(OTHER), P = { me: a.page() }; await pics(a); if (o) { P.other = o.page(); await pics(o); }
Object.keys(P).forEach(k => P[k].on('pageerror', e => errs.push(k + ' ' + String(e.message).slice(0, 200))));
const shot = async (n, w = 'me', full) => { if (!SHOTS) return; await P[w].evaluate(() => { document.querySelectorAll('body *').forEach(e => { if (e.children.length < 3 && /^\W*WRONG SITE/.test(e.textContent || '')) e.remove(); }); }); await sleep(500); await P[w].screenshot({ path: SHOTS + '/' + TAG + (PHONE ? 'phone' : 'computer') + '_' + n + '.png', fullPage: !!full }).catch(() => {}); };
const routine = p => p.evaluate(() => { const V = e => e && e.getClientRects().length, r = document.querySelector('#gc-apx-mount .slim-rt'), ph = document.querySelector('.aps-rh'); if (V(ph)) { const g = [...document.querySelectorAll('[data-aps-g^="routine:"] .aps-gh')].filter(V); if (!g.length) { ph.click(); return 0; } const c = g.find(e => !e.dataset.t1); if (c) { c.dataset.t1 = '1'; c.click(); return 0; } return 1; } if (!V(r)) return 0; if (!r.open) { r.querySelector('summary').click(); return 0; } const g = [...r.querySelectorAll('.slim-g:not([open])>summary')][0]; if (g) { g.click(); return 0; } return r.querySelector('.slim-g') ? 1 : 0; });   /* posts are under the closed Routine section (owner 12/29) */
async function open(w){
  const mm = (w === 'me' ? ME : OTHER) === MM_EMAIL;
  if (PHONE) { await until(() => P[w].locator('#gc-fh-tabs [data-t="appr"]:visible').count(), 20000); try { await P[w].locator('#gc-fh-tabs [data-t="appr"]:visible').first().tap({ timeout: 8000 }); return; } catch (e) { console.log('    no Approvals on the phone bar'); } }
  await P[w].evaluate(m => { if (window._setView) window._setView(m ? 'mmt_appr' : 'approvals'); }, mm);
  if (!mm) await until(() => routine(P[w]), 15000);
}
await until(() => P.me.evaluate(() => ((window._gcCustApprovals && window._gcCustApprovals().all) || []).length || (window._gcMMData && window._gcMMData.approvals().length)), 40000);
await open('me'); if (LOOK) { await sleep(9000); for (const go of [1, 0]) { await P.me.evaluate(go => { const it = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().width > 0 && /week of/i.test(e.innerText || '')).pop(); let e = it; while (e && e.parentElement && !/Details/.test(e.innerText || '')) e = e.parentElement; if (!e) return; if (go) { const b = [...e.querySelectorAll('button')].find(x => /Details/.test(x.innerText)); if (b) b.click(); } else { e.style.scrollMarginTop = '80px'; e.scrollIntoView({ block: 'start' }); window.__card = e; } }, go); await sleep(1500); } await shot('card'); console.log((await P.me.evaluate(() => { const e = window.__card; return e ? e.innerText : document.body.innerText; })).slice(0, 2500)); process.exit(0); }
/* what a person sees of the card: only what is really on the screen */
const see = w => P[w].evaluate(() => {
  const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 4 && r.height > 4 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const all = [...document.querySelectorAll('.gcpc')].filter(vis), c = all[0]; if (!c) return null;
  return { n: all.length, text: c.innerText.replace(/\s+/g, ' '), btn: [...c.querySelectorAll('button')].filter(vis).map(x => x.innerText.trim()).filter(Boolean), page: document.body.innerText,
    posts: [...c.querySelectorAll('.gcpc-p')].map(p => ({ h: (p.querySelector('h4') || {}).innerText || '', t: p.innerText.replace(/\s+/g, ' '), done: p.classList.contains('gcpc-done'), tabs: [...p.querySelectorAll('[role=tab]')].map(x => x.innerText), on: ((p.querySelector('[role=tab][aria-selected=true]') || {}).innerText) || '', w: [...p.querySelectorAll('.gcpc-w')].map(x => x.innerText), pic: [...p.querySelectorAll('img.gcpc-i')].map(i => [i.src.split('?')[0].split('/').pop(), i.naturalWidth > 0, Math.round(i.getBoundingClientRect().width)]), btn: [...p.querySelectorAll('button')].filter(vis).map(x => x.innerText.trim()).filter(Boolean) })) };
});
const sec = (w, i) => P[w].locator('.gcpc:visible .gcpc-p').nth(i), press = async (i, re, w = 'me') => { try { await sec(w, i).locator('button:visible').filter({ hasText: re }).first().click({ timeout: 8000 }); return true; } catch (e) { console.log('    could not press ' + re + ' on post ' + (i + 1) + ': ' + String(e.message).split('\n')[0].slice(0, 160)); return false; } };
const till = (fn, ms, w = 'me') => until(async () => { const v = await see(w); return v && fn(v) ? v : false; }, ms || 20000), note = () => P.me.evaluate(() => { const n = document.getElementById('gcpc-say'); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; });
const top = () => P.me.evaluate(() => { const e = [...document.querySelectorAll('.gcpc')].find(x => x.getBoundingClientRect().width); if (e) { e.style.scrollMarginTop = '80px'; e.scrollIntoView({ block: 'start' }); } });
console.log(WHO + ': he opens his card'); await open('other');
await till(v => v.posts.length === 3, 45000); for (const i of [0, 1, 2]) { await sec('me', i).scrollIntoViewIfNeeded().catch(() => {}); await sleep(500); }
let v = await till(x => x.posts.length === 3 && x.posts[1].pic[0] && x.posts[1].pic[0][1] && x.posts[2].pic[0] && x.posts[2].pic[0][1], 15000) || await see('me') || { posts: [], btn: [], text: '', page: '' };
ok(v.n === 1 && v.posts.length === 3 && v.posts.every(p => /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ at \d+/.test(p.h)), 'one card, three posts in day order, each with its day and time', [v.n, v.posts.map(p => p.h)]);
if (v.posts.length !== 3) { console.log(v.text.slice(0, 500) || (await P.me.evaluate(() => document.body.innerText)).slice(0, 1500)); await shot('0_no_card'); console.log('POSTCARDS ' + WHO + ': ' + pass + ' pass, ' + fail + ' fail'); process.exit(1); }
const pi = p => p.pic[0] || [];
ok(pi(v.posts[1])[0] === 'a_H1.jpg' && pi(v.posts[2])[0] === 'a_G1.jpg' && v.posts.slice(1).every(p => pi(p)[1] && pi(p)[2] >= 240) && /2 pictures go with it/.test(v.posts[1].t), 'the pictures that go with them, big enough to see', v.posts.map(p => p.pic));
ok(/No picture yet/.test(v.posts[0].t) && v.posts[0].btn.includes('Pick a picture'), 'the one without says so, with a button right there', v.posts[0]);
ok(v.posts.every(p => p.w.length === 1 && p.tabs.join() === 'Facebook,Instagram,Google') && /Shut the water off at the main/.test(v.posts[0].w[0]), 'the words as people read them, one network at a time', v.posts.map(p => [p.tabs, p.w]));
ok(/This time has passed\. When you approve, it posts [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ at/.test(v.posts[0].t) && !/has passed/.test(v.posts[1].t), 'the day that has passed says when it posts instead', v.posts[0].t.slice(0, 300));
ok(/Mentions insurance: please read/.test(v.posts[0].t) && !/insurance/i.test(v.posts[1].t) && !/Attach receipt|Step now|Soc week|soc_week|new template|autopilot|Files \(|No file attached|⚑|Subject/i.test(v.text), 'the plain warning is there; no "Attach receipt", "Step now", "Soc week", "a new template"', v.text.slice(0, 400));
{ const z = /.{0,80}soc[ _]week.{0,60}/i.exec(v.page.replace(/\s+/g, ' ')); ok(!z, 'nor "Soc week" anywhere else on the screen', z && z[0]); } ok(v.btn[0] === 'Approve all 3' && v.posts.every(p => p.btn.includes('Approve this one') && p.btn.includes('Leave out') && p.btn.includes('Edit words')), 'Approve all 3 at the top; each post has its own buttons', [v.btn, v.posts.map(p => p.btn)]);
await top(); await shot('1_card'); await sec('me', 1).evaluate(e => e.scrollIntoView({ block: 'center' })); await shot('2_card_second');
if (ROLE === 'mm' && !TWO) ok(/3 posts wait for a yes/.test(v.page), 'the heading counts the posts, not the card', (/\d+ posts? waits?[^\n]*/.exec(v.page) || [])[0]);
console.log('look closer'); await press(1, /^Google$/); v = await till(x => x.posts[1].on === 'Google', 5000); ok(v && /GrayCo checks roofs for free/.test(v.posts[1].w[0]) && v.posts[1].w.length === 1, 'a tap on Google shows the words there', v && v.posts[1]);
await sec('me', 1).locator('.gcpc-z').first().click({ timeout: 6000 }).catch(() => {}); ok(await until(() => P.me.evaluate(() => { const b = document.getElementById('gcpc-big'); return b && b.querySelectorAll('img').length === 2 && b.querySelector('img').naturalWidth > 0; }), 6000), 'a tap on the picture shows both in full size'); await shot('3_full_size'); await P.me.locator('#gcpc-big button').click({ timeout: 5000 }).catch(() => {}); ok(!(await P.me.locator('#gcpc-big').count()), 'and Close closes it');
console.log('edit words'); await press(1, /^Instagram$/); await sleep(300); ok(await press(1, /^Edit words$/), 'Edit words, right in the card'); const T = P.me.locator('.gcpc:visible textarea'), type = async t => { try { await T.fill(t, { timeout: 6000 }); return true; } catch (e) { console.log('    ' + String(e.message).split('\n')[0]); return false; } };
await type('New roof in Bartlett, two days, clean yard.\n\n#MemphisTN #GrayCo');
await P.me.evaluate(() => { if (window._gcApprovalsRefresh) window._gcApprovalsRefresh(); if (window._gcAp2Refresh) window._gcAp2Refresh(); if (window._gcAPX && window._gcAPX.draw) window._gcAPX.draw(); }); await sleep(2500); ok(/^New roof in Bartlett, two days/.test(await T.inputValue({ timeout: 4000 }).catch(() => '')) && await P.me.evaluate(() => !!document.activeElement && document.activeElement.tagName === 'TEXTAREA'), 'the list draws again: the typed words and the cursor stay'); ok(((await T.boundingBox().catch(() => null)) || {}).height >= 180, 'the box is tall enough to read the words'); await shot('4_edit');
await press(1, /^Save$/); ok(await until(() => /two days, clean yard/.test(((post('w2').versions || {}).instagram || {}).caption || ''), 9000) && /done in two days/.test(post('w2').versions.facebook.caption) && card().status === 'waiting', 'saved for Instagram; Facebook keeps its words; it still waits', post('w2').versions);
v = await till(x => /two days, clean yard/.test(x.posts[1].w[0] || ''), 9000); ok(!!v, 'the card shows the new words'); ok(await press(2, /^Edit words$/), 'another one'); await type('Tile day in Germantown. Call 901-585-0944.'); await P.me.locator('.gcpc:visible [data-gcpc-all]').check({ timeout: 5000 }).catch(() => {}); await press(2, /^Save$/); v = await till(x => /Tile day in Germantown\. Call/.test(x.posts[2].w[0] || '') && !x.posts[2].tabs.length, 12000); ok(!!v && /^Tile day in Germantown\. Call .*585-0944.*582-8255/.test(post('w3').caption), 'the same words everywhere: one text, no tabs; the phone sentence has both numbers', post('w3'));
ok(await press(2, /^Edit words$/) && await type('Not this') && await press(2, /^Cancel$/) && !!(await till(x => /Tile day in Germantown/.test(x.posts[2].w[0] || ''), 5000)), 'Cancel keeps the old words');
console.log('another computer, and after a reload'); await P.other.reload(); await sleep(9000); await open('other');
v = await till(x => x.posts.length === 3 && /Tile day in Germantown\. Call/.test(x.posts[2].w[0] || ''), 45000, 'other'); ok(!!v, 'the other person sees the edited words on another computer', (await see('other') || {}).text);
await P.me.reload(); await sleep(9000); await open('me'); v = await till(x => x.posts.length === 3 && /Tile day in Germantown\. Call/.test(x.posts[2].w[0] || ''), 45000); ok(!!v, 'and they are there after a reload');
console.log('a picture for the one without'); ok(await press(0, /^Pick a picture$/) && await until(() => P.me.locator('#gcpc-sheet [data-gcpc-pic]').count(), 12000), 'Pick a picture shows our job pictures'); await sleep(800); await shot('5_pick'); await P.me.locator('#gcpc-sheet [data-gcpc-pic*="a_W1"]').first().click({ timeout: 6000 }).catch(() => {}); v = await till(x => pi(x.posts[0])[0] === 'a_W1.jpg', 15000); ok(!!v && /a_W1/.test(post('w1').photoRef), 'one tap and it is on the post');
console.log('each one alone'); ok(await press(2, /^Leave out$/) && !!(v = await till(x => x.posts[2].done && /Left out/.test(x.posts[2].t), 12000)) && post('w3').status === 'rejected', 'one is left out', v && v.posts[2]);
ok(await press(1, /^Approve this one$/) && !!(v = await till(x => x.posts[1].done && /Approved\. It posts [A-Z][a-z]{2} \d+ at/.test(x.posts[1].t), 12000)) && post('w2').status === 'approved' && card().status === 'waiting', 'one is approved: it says when it posts; the card stays for the rest', [v && v.posts[1], await note()]); await sleep(400); await top(); await shot('6_one_by_one');
ok(await press(2, /^Take back$/) && !!(v = await till(x => !x.posts[2].done && x.btn[0] === 'Approve the other 2', 12000)), 'Take back: it waits again, and the top button counts what is left', v && v.btn);
await P.me.evaluate(() => { window.__clk = 0; window._gcPostCard.more.push(() => '<button type="button" class="gcpc-x" onclick="window.__clk++">Extra</button>'); const c = [...document.querySelectorAll('.gcpc')].find(x => x.getBoundingClientRect().width); window._gcPostCard.repaint(c.getAttribute('data-gcpc')); }); ok(await P.me.locator('.gcpc:visible [data-gcpc-row] button', { hasText: 'Extra' }).first().click({ timeout: 5000 }).then(() => true, () => false) && await P.me.evaluate(() => window.__clk === 1), 'a button another part adds to the row works (Open / Clear / Delete come here)');
ok(await P.me.locator('.gcpc:visible button', { hasText: 'Approve the other 2' }).first().click({ timeout: 6000 }).then(() => true, () => false) && await until(() => card().status === 'sent', 12000) && post('w1').status === 'approved' && post('w3').status === 'approved' && Date.parse(post('w1').scheduleAt) > Date.now(), 'Approve the other 2: all approved, the passed one has a new day', [card().status, card().lastError, ['w1', 'w2', 'w3'].map(k => [post(k).status, post(k).scheduleAt]), await note()]); await sleep(900); const nt = await note(); await shot('7_done');
ok(/They post .*had passed, so that post moved to/.test(nt), 'it says when they post, and which day moved', nt); ok(await until(async () => !(await see('me')), 20000), 'the card leaves the list'); await P.other.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); if (window._gcApprovalsRefresh) window._gcApprovalsRefresh(); }); ok(await until(async () => !(await see('other')), 26000), 'also on the other computer');
ok(!POSTED.length && !mails.length && !texts.length, 'nothing was posted at the press, no text, no e-mail', [POSTED.length, mails.length, texts.length]); ok(!errs.length, 'no page errors', errs); ok(!(a.dialogs || []).length, 'no browser pop-ups', a.dialogs);
ok(await P.me.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'nothing hangs off the side');
{ const no = calls.filter(x => (x.status === 403 || x.status >= 500) && /^(soc|portal)$/.test(x.name) && /approve|approval|post_/.test(x.op) && !/auto_cfg/.test(x.op)); ok(!no.length, 'no press was refused', no.map(x => [x.who, x.name, x.op, x.status])); ok(calls.filter(x => x.op === 'post_cards').length <= 6, 'the page asks for the new card once, not again and again', calls.filter(x => x.op === 'post_cards').length); }
console.log('POSTCARDS ' + WHO + ': ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
