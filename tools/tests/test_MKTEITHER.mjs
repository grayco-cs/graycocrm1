// test_MKTEITHER.mjs <build-dir> — patch MKTEITHER, the screens (owner 12/28: "admin reviews and so does marketing manager anyone that approves sends it
// in" · "The customers do not have to ok us posting pics. We will post pics"). The real page and the real server code against one made-up company; every
// outside call is a fake. The Marketing Manager and an Admin are signed in at the same time: each sees every waiting post, the first yes sends it, the
// other one's card goes away by itself. Then: it does not go out + Try again, words and picture changed on the card, sent back with a reason, the
// "Post by itself" switch. WHO=phone = both on a phone. MM=position = the employee whose position is Marketing Manager (else the marketing profile).
// GC_SHOTS = a folder for pictures.
import path from 'path'; import { createRequire } from 'module';
const SHOTS = process.env.GC_SHOTS || '', TAG = process.env.SHOT_TAG || '', PHONE = process.env.WHO === 'phone', TWO = process.env.MM === 'position', WHO = (PHONE ? 'phone' : 'pc') + (TWO ? ' position' : ' profile'), VP = PHONE ? { mobile: true, viewport: { width: 390, height: 844 }, dsf: 2 } : { dsf: 2 };
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (info !== undefined ? '  ' + String(JSON.stringify(info)).slice(0, 700) : '')); } };
const MM1 = 'mm@demo.example', MM2 = 'mmtwo@demo.example', ADMIN = 'demo_29@example.com', MM_EMAIL = TWO ? MM2 : MM1;
ACCOUNTS[MM1] = { pw: 'Mm-Correct-1', id: 'u-mm', role: 'staff' }; ACCOUNTS[MM2] = { pw: 'Mm-Correct-1', id: 'u-mmtwo', role: 'staff' };
const STAFF = { [ADMIN]: { email: ADMIN, name: 'Demo Admin', role: 'admin', active: true, profile: null, mkt_active: false },
  [MM1]: { email: MM1, name: 'Demo Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true }, [MM2]: { email: MM2, name: 'Demo Marketing Two', role: 'staff', active: true, profile: null, mkt_active: false } };
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };
/* ── made-up company: a house, a commercial job and one whose customer asked us not to post; all finished; nobody was asked for an OK ── */
const NOW = Date.now(), day = d => new Date(NOW - d * 864e5).toISOString(), sb = n => 'sb:crm-files/' + n, POSTED = [], texts = []; let NET = 'ok';
const LATER = new Date(NOW + 7 * 864e5); LATER.setUTCHours(15, 0, 0, 0);
const POSTS = { oak: ['Finished kitchen in Bartlett', 'New oak kitchen finished in Bartlett. Free estimates: 901-585-0944', 'JA', 'oak', ''], elm: ['New roof in Memphis', 'New roof finished in Memphis. Free estimates: 901-585-0944', 'JC', 'elm', LATER.toISOString()],
  fir: ['Storefront in Cordova', 'New storefront finished in Cordova. Free estimates: 901-585-0944', 'JF', 'fir', ''], ash: ['Bath remodel in Memphis', 'New bath finished in Memphis. Free estimates: 901-585-0944', 'JZ', 'ash', ''], pine: ['Porch in Memphis', 'New porch finished in Memphis. Free estimates: 901-585-0944', 'JP', 'pine', ''] };
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Admin', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo Marketing', email: MM1, role: 'Marketing Manager', active: true }, { id: 'u5', name: 'Demo Marketing Two', email: MM2, role: 'Marketing Manager', active: true }, { id: 'u4', name: 'Demo PM', email: 'pm@demo.example', role: 'Project Manager', active: true }]);
  const J = (id, name, type, more) => Object.assign({ id, name, client: name.split(' ').slice(0, 2).join(' '), address: '100 ' + name + ' St, Memphis, TN 38104', status: 'Completed', type, pm: 'Demo PM', contract: 54321, completedAt: day(20), createdAt: day(80) }, more || {});
  cset('projects', [J('JA', 'Demo Oak Kitchen', 'Remodel'), J('JC', 'Demo Elm Roof', 'Roofing'), J('JF', 'Demo Fir Store', 'Commercial', { customerType: 'commercial' }), J('JZ', 'Demo Ash Bath', 'Bath', { marketingOk: false }), J('JP', 'Demo Pine Porch', 'Porch')]);
  cset('gc_photos', ['JA:oak', 'JC:elm', 'JF:fir', 'JZ:ash', 'JP:pine', 'JP:pine2'].map((x, i) => { const [j, n] = x.split(':'); return { id: 'g-' + n, jobId: j, ref: sb(n + '.jpg'), thumbRef: sb(n + '_t.jpg'), tag: 'After', at: day(20 + i), by: 'Demo PM' }; }));
  const posts = {}; Object.keys(POSTS).forEach(k => { const p = POSTS[k]; posts[k] = { id: k, title: p[0], caption: p[1], networks: ['facebook', 'instagram'], jobId: p[2], photoRef: sb(p[3] + '.jpg'), status: 'draft', scheduleAt: p[4], createdAt: day(0) }; });
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_expense_approvals', 'gc_sub_approvals', 'invoices', 'gc_approval_queue', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: day(1), apprStage: { stage: +(process.env.STAGE || 3) /* 1 = for the "before" pictures */, known: ['post:custom:'] } } }, posts });   /* stage 3 is saved: still nothing goes by itself */
}
seed();
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN, AYRSHARE_API_KEY: 'ay-test', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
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
/* pictures: drawn, a made-up "finished room" in one colour each */
async function pics(c){ await c.ctx.route(u => /\/storage\/v1\/object\/sign\//.test(new URL(u).pathname), r => { const n = [...r.request().url().split('?')[0].split('/').pop().replace('_t.', '.')].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 360, 7);
  r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(' + n + ',35%,82%)"/><rect y="430" width="800" height="170" fill="hsl(' + ((n + 30) % 360) + ',25%,60%)"/><rect x="90" y="190" width="620" height="260" rx="10" fill="hsl(' + n + ',45%,45%)"/><rect x="120" y="60" width="180" height="100" fill="#fff"/><rect x="500" y="60" width="180" height="100" fill="#fff"/><rect x="80" y="178" width="640" height="20" fill="#f8fafc"/></svg>' }); }); }
const M = require(path.join(F, '_lib/mkt.js')), CORE = LIVE.portal._core, ID = {}, AW = { ok: true, email: ADMIN, name: 'Demo Admin', role: 'admin' };
for (const k of Object.keys(POSTS)) { const r = await M.queueForApproval({ kind: 'social_post', recId: k }, AW, { queueApproval: CORE.queueApproval, officeTodo: CORE.officeTodo }); ID[k] = r.out && r.out.id; if (!ID[k]) console.log('  not queued', k, JSON.stringify(r).slice(0, 300)); }
const listOf = v => { v = v && v.value !== undefined ? v.value : v; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v || []; }, Q = () => listOf(cget('gc_approval_queue')), item = k => Q().find(x => x.id === ID[k]) || {}, post = k => ((cget('gc_mkt_v1') || {}).posts || {})[k] || {};
ok(Q().filter(x => x.status === 'waiting').length === 5 && !POSTED.length, 'five posts wait for a person (stage 3 is saved, still nothing goes by itself)', Q().map(x => [x.id, x.status]));
const mm = await launch(MM_EMAIL), ad = await launch(ADMIN), P = { mm: mm.page(), ad: ad.page() }, errs = []; await pics(mm); await pics(ad); Object.keys(P).forEach(k => P[k].on('pageerror', e => errs.push(k + ' ' + String(e.message).slice(0, 200))));
const shot = async (w, n) => { if (SHOTS) await P[w].screenshot({ path: SHOTS + '/' + TAG + (PHONE ? 'phone' : 'pc') + (TWO ? '2' : '') + '_' + w + '_' + n + '.png' }).catch(() => {}); };
/* what a person sees of one post: its words, its picture, its buttons */
const see = (w, k) => P[w].evaluate(([words, file]) => {
  const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 4 && r.height > 4 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const el = [...document.querySelectorAll('div,p,span')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.includes(words))).pop(); if (!el) return null;
  let c = el; for (let i = 0; i < 8 && c.parentElement; i++) { if ([...c.querySelectorAll('button')].filter(vis).length >= 2) break; c = c.parentElement; }
  const b = [...c.querySelectorAll('button')].filter(vis).map(x => x.innerText.replace(/\s+/g, ' ').trim());
  return { text: c.innerText.replace(/\s+/g, ' ').slice(0, 900), btn: b, pic: [...c.querySelectorAll('img')].some(i => vis(i) && i.src.includes(file) && i.naturalWidth > 0 && i.getBoundingClientRect().width > 90), card: c.getAttribute('data-gcpc') || c.getAttribute('data-id') || '' };
}, [POSTS[k][1].slice(0, 26), '/' + POSTS[k][3]]);
const press = async (w, k, re, ms = 8000) => { try { await P[w].locator('[data-gcpc="' + ID[k] + '"] button:visible').filter({ hasText: re }).first().click({ timeout: ms }); return true; } catch (e) { console.log('    could not press ' + re + ' on ' + k + ': ' + String(e.message).split('\n')[0].slice(0, 160)); return false; } };
const note = w => P[w].evaluate(() => { const n = document.getElementById('gcpc-say'); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; });
const says = (w, re, ms = 20000) => until(async () => re.test(await note(w)), ms), away = (w, k, ms = 26000) => until(async () => { const v = await see(w, k); return !v || !v.btn.some(b => /approve/i.test(b)); }, ms);
const CLICKS = { mm: 0, ad: 0 };
const routine = p => p.evaluate(() => { const V = e => e && e.getClientRects().length, r = document.querySelector('#gc-apx-mount .slim-rt'), ph = document.querySelector('.aps-rh'); if (V(ph)) { const g = [...document.querySelectorAll('[data-aps-g^="routine:"] .aps-gh')].filter(V); if (!g.length) { ph.click(); return 0; } const c = g.find(e => !e.dataset.t1); if (c) { c.dataset.t1 = '1'; c.click(); return 0; } return 1; } if (!V(r)) return 0; if (!r.open) { r.querySelector('summary').click(); return 0; } const g = [...r.querySelectorAll('.slim-g:not([open])>summary')][0]; if (g) { g.click(); return 0; } return r.querySelector('.slim-g') ? 1 : 0; });   /* posts are under the closed Routine section (owner 12/29) */
async function open(w){
  if (PHONE) { await until(() => P[w].locator('#gc-fh-tabs [data-t="appr"]:visible').count(), 20000); try { await P[w].locator('#gc-fh-tabs [data-t="appr"]:visible').first().tap({ timeout: 8000 }); CLICKS[w]++; } catch (e) { console.log('    no Approvals on the phone bar: ' + String(e.message).split('\n')[0]); } return; }
  const v = await P[w].evaluate(() => { const b = [...document.querySelectorAll('nav button, aside button, [role="navigation"] button, [role="navigation"] a, nav a, aside a')].filter(x => x.getBoundingClientRect().width > 0).find(x => /approvals/i.test(x.innerText)); if (b) { b.click(); return b.innerText.trim().slice(0, 40); } return ''; }); CLICKS[w]++;
  if (!v) { console.log('    ' + w + ': no Approvals in the menu, opened by its page'); await P[w].evaluate(() => { if (window._setView) window._setView('approvals'); }); }
  if (w === 'ad') await until(() => routine(P[w]), 15000);
}
console.log(WHO + ': both see every post');
await until(() => P.ad.evaluate(n => ((window._gcCustApprovals && window._gcCustApprovals().all) || []).length >= n, 5), 40000);
await open('mm'); await open('ad'); await until(() => see('mm', 'oak'), 15000); await until(() => see('ad', 'oak'), 15000); await sleep(2500);
for (const w of ['mm', 'ad']) await until(async () => { const x = await see(w, 'ash'); return x && x.btn.includes('Approve and post'); }, 40000);   /* opened while the page still loads: the list first drawn is replaced by itself */
for (const w of ['mm', 'ad']) { const n = w === 'mm' ? 'the Marketing Manager' : 'an Admin', bad = [];
  for (const k of Object.keys(POSTS)) { await P[w].evaluate(t => { const e = [...document.querySelectorAll('div,p,span')].filter(x => [...x.childNodes].some(y => y.nodeType === 3 && y.textContent.includes(t))).pop(); if (e) e.scrollIntoView({ block: 'center' }); }, POSTS[k][1].slice(0, 26)); const v = await until(async () => { const x = await see(w, k); return x && x.pic && x; }, 6000) || await see(w, k); if (!v || !v.pic || !v.btn.some(b => /^approve/i.test(b.replace(/^[^a-z]+/i, '')))) bad.push([k, v]); }
  ok(!bad.length, n + ' sees all five from the first minute, with the picture, the words and an Approve button' + (PHONE ? ' (one tap from Home)' : ''), bad); }
if (PHONE) ok(CLICKS.mm === 1 && CLICKS.ad === 1, 'one tap opened them', CLICKS);
{ const v = await see('mm', 'oak') || { text: '', btn: [] }, l = await see('mm', 'elm') || { text: '', btn: [] }, z = await see('ad', 'ash') || { text: '' };
  ok(v.btn.includes('Approve and post') && /Facebook and Instagram/.test(v.text), 'the button says what it does, and the card says where it goes', v);
  ok(l.btn.some(b => /^Approve, posts [A-Z][a-z]{2} \d+ at \d+(:\d\d)? [AP]M$/.test(b)), 'one with a time says when', l.btn);
  ok(/This customer asked us not to post their job/.test(z.text) && !/asked us not/.test(v.text) && !/customer.{0,12}(said yes|OK'?d)|no customer OK/i.test(v.text + l.text + z.text), 'the one whose customer asked us not to says so in one line; no other asks for an OK', z); }
await P.mm.evaluate(() => { const e = document.querySelector('[data-gcpc]'); if (e) e.scrollIntoView({ block: 'start' }); }); await P.ad.evaluate(() => { const e = document.querySelector('[data-gcpc], ._ap2Card'); if (e) e.scrollIntoView({ block: 'start' }); }); await sleep(600); await shot('mm', 'list'); await shot('ad', 'list');
if (process.env.LOOK) { console.log('look only'); process.exit(0); }
console.log('the first yes sends it');
ok(await press('mm', 'oak', /^Approve and post$/) && await says('mm', /Posted on Facebook and Instagram/), 'the Marketing Manager presses Approve and post: "Posted on Facebook and Instagram"', await note('mm')); await shot('mm', 'posted');
ok(POSTED.length === 1 && post('oak').status === 'posted' && item('oak').status === 'sent', 'it went out once', { n: POSTED.length, st: post('oak').status });
ok(await away('ad', 'oak'), 'and it leaves the Admin\'s list by itself', await see('ad', 'oak'));
ok(await press('ad', 'elm', /^Approve, posts/) && await says('ad', /It posts [A-Z][a-z]{2} \d+ at/), 'an Admin approves the one with a time: it says when it posts', await note('ad')); await shot('ad', 'later');
ok(POSTED.length === 1 && post('elm').status === 'approved', 'it did not go out early', { n: POSTED.length, st: post('elm').status });
if (!TWO) await P.mm.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); ok(await away('mm', 'elm'), 'and it leaves the Marketing Manager\'s list', await see('mm', 'elm'));
console.log('it does not go out');
NET = 'down'; ok(await press('mm', 'fir', /^Approve and post$/) && await says('mm', /^(?!.*Posted on).*Not posted.*sign-in has run out/), 'Facebook refuses: it says so, and never that it was posted', await note('mm')); await shot('mm', 'refused');
NET = 'ok'; ok(await P.mm.locator('#gcpc-say button').filter({ hasText: 'Try again' }).first().click({ timeout: 8000 }).then(() => true, () => false) && await says('mm', /Posted on Facebook and Instagram/) && post('fir').status === 'posted', 'Try again when it is back: posted', { n: await note('mm'), st: post('fir').status });
console.log('change it, send it back');
if (PHONE) { await press('ad', 'pine', /^Change picture$/); await sleep(1200); await P.ad.evaluate(() => { const b = [...document.querySelectorAll('#gcpc-sheet button, #gcpc-sheet a, .gc-pu-back')].find(x => /Back/.test(x.innerText || '') && !/Send back/.test(x.innerText) && x.getBoundingClientRect().width > 0); if (b) b.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); await sleep(2500);
  ok(!(await P.ad.locator('#gcpc-sheet').isVisible().catch(() => false)), 'the phone\'s own Back closes it, and it stays closed'); }
{ const S = P.ad.locator('#gcpc-sheet'), E = P.ad.locator('.gcpc:visible').filter({ has: P.ad.locator('[data-gcpc-t]') }).first(), n0 = POSTED.length;   /* patch POSTCARDS: the words are edited right in the card */
  ok(await press('ad', 'pine', /^Edit words$/) && await E.locator('textarea').fill('Rebuilt porch in Memphis, ready for spring. Free estimates: 901-585-0944', { timeout: 6000 }).then(() => true, () => false), 'an Admin opens the words'); await sleep(2500); ok(/Rebuilt porch/.test(await E.locator('textarea').inputValue({ timeout: 4000 }).catch(() => '')), 'what is typed stays'); await shot('ad', 'words');
  await E.locator('button').filter({ hasText: /^Save$/ }).first().click({ timeout: 6000 }).catch(() => {}); ok(await until(() => /Rebuilt porch/.test(post('pine').caption), 9000) && item('pine').status === 'waiting', 'saved, still waiting', post('pine').caption);
  POSTS.pine[1] = 'Rebuilt porch in Memphis, ready for spring.'; ok(await until(async () => { const v = await see('ad', 'pine'); return v && /Rebuilt porch/.test(v.text); }, 25000), 'the card shows the new words');
  ok(await press('ad', 'pine', /^Change picture$/) && await until(() => S.locator('[data-gcpc-pic]').count(), 9000), 'and the pictures of our jobs'); await sleep(900); await shot('ad', 'pictures'); ok(await S.locator('[data-gcpc-pic]').count() >= 5 && !/OK|permission/.test(await S.innerText().catch(() => 'OK')), 'every job\'s pictures are there, nothing asks for an OK', await S.locator('[data-gcpc-pic]').count());
  await S.locator('[data-gcpc-pic*="pine2"]').first().click({ timeout: 6000 }).catch(() => {}); ok(await until(() => /pine2/.test(post('pine').photoRef), 9000), 'one tap takes another picture', post('pine').photoRef);
  if (!TWO) await P.mm.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); ok(await until(async () => { const v = await see('mm', 'pine'); return v && /Rebuilt porch/.test(v.text); }, 26000), 'the Marketing Manager sees the new words', await see('mm', 'pine'));
  ok(POSTED.length === n0, 'nothing went out by changing it'); }
{ const n0 = POSTED.length, d = cget('gc_mkt_v1'), v = d && d.value !== undefined ? d.value : d; v.posts.ash.caption = 'Bath in Memphis, words from another screen. Free estimates: 901-585-0944'; cset('gc_mkt_v1', v);
  ok(await press('mm', 'ash', /^Approve and post$/) && await says('mm', /changed\. Look at it again/) && POSTED.length === n0 && item('ash').status === 'waiting', 'the words changed on another screen: his yes does not send words he did not see', { n: await note('mm'), sent: POSTED.length - n0 });
  POSTS.ash[1] = 'Bath in Memphis, words from another screen.'; ok(await until(async () => { const x = await see('mm', 'ash'); return x && /words from another screen/.test(x.text) && x.btn.includes('Approve and post'); }, 20000), 'the new words are on the card, with its button', await see('mm', 'ash')); await shot('mm', 'changed'); }
{ const S = P.mm.locator('#gcpc-sheet'); await press('mm', 'ash', /^Send back$/); await S.locator('textarea').fill('Use a brighter picture', { timeout: 6000 }).catch(() => {}); await shot('mm', 'back'); await S.locator('button').filter({ hasText: /^Send back$/ }).first().click({ timeout: 6000 }).catch(() => {});
  ok(await until(() => item('ash').status === 'rejected' && /brighter/.test(item('ash').reason), 9000), 'sent back with the reason', { st: item('ash').status, why: item('ash').reason }); ok(await away('ad', 'ash'), 'it leaves the Admin\'s list too'); }
console.log('a yes in the evening');
{ EVENING = true; const n = POSTED.length, id2 = 'pine'; ok(await press('ad', id2, /^Approve/) && await says('ad', /It posts [A-Z][a-z]{2} \d+ after 7 AM/, 12000), 'after 7 PM it says it posts after 7 AM', await note('ad')); await shot('ad', 'evening'); ok(POSTED.length === n && item(id2).status === 'scheduled', 'nothing is posted at night', { n: POSTED.length, st: item(id2).status }); EVENING = false; }
console.log('the switch');
const sw = w => P[w].evaluate(() => { const l = [...document.querySelectorAll('label')].find(x => /Post by itself without a review/.test(x.innerText)); if (!l) return null; const i = l.querySelector('input'); return { t: l.innerText.replace(/\s+/g, ' ').trim(), on: !!(i && i.checked), can: !!(i && !i.disabled) }; });
await P.ad.evaluate(() => { try { document.querySelectorAll('[data-gc-ap2="green"]').forEach(e => e.remove()); } catch (e) {} if (window._gcMkt) window._gcMkt.open('mktsettings'); }); const v1 = await until(() => sw('ad'), 15000); ok(v1 && !v1.on && v1.can && /Off/.test(v1.t), 'an Admin has the switch "Post by itself without a review: Off"', v1); await sleep(700); await P.ad.evaluate(() => { const l = [...document.querySelectorAll('label')].find(x => /Post by itself/.test(x.innerText)); if (l) l.scrollIntoView({ block: 'center' }); }); await shot('ad', 'switch');
ok(!(await P.mm.evaluate(() => { if (window._gcMkt) window._gcMkt.open('mktsettings'); return new Promise(r => setTimeout(() => r(/Post by itself without a review/.test(document.body.innerText)), 3000)); })), 'the Marketing Manager does not have it');
ok(!mails.length && !texts.length, 'no text and no e-mail went to anybody', { m: mails.length, t: texts.length }); ok(!errs.length, 'no page errors', errs);
for (const w of ['mm', 'ad']) ok(await P[w].evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'nothing hangs off the side (' + w + ')');
{ const no = calls.filter(x => x.status === 403 && /^(soc|portal)$/.test(x.name) && /approve|approval|post_pics|mm_approvals/.test(x.op) && !/auto_cfg/.test(x.op)) /* auto_cfg: an older page asks for the auto-approve settings by itself, not a press */; ok(!no.length, 'no press was refused', no.map(x => [x.who, x.name, x.op])); }
console.log('MKTEITHER ' + WHO + ': ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
