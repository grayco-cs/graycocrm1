// test_FIELDWATCH.mjs <repo> — patch FIELDWATCH (📡 Field watch) in Chromium, on all three apps. Made-up people, numbers and jobs only;
// nothing leaves the machine. The REAL netlify/functions/fieldwatch.js answers every beacon (in node, on an in-memory gc_kv).
//   1. the portal (portal.grayco-cs.com, portal.html): a page error and a 500 save → a beacon at once (the first problem), the save goes
//      out when the page is left; app portal-customer, role customer; no customer data in it
//   2. the bid site (bids.grayco-cs.com, subportal/index.html + the rebuilt bundle): the same; app bids; the bundle tells its screen
//   3. the CRM (the offline harness, the real index.html): an admin's Desk — a page error → a beacon at once; a 500 save (the CRM's own
//      _supaUpsert) and a tap that does nothing are queued and go out when the page is left; no names, e-mails, phones, amounts or job
//      numbers; the opaque device id, never the CRM's device id or e-mail
//   4. no timer ever calls the cloud: every beacon / call to fieldwatch is made outside a setTimeout / setInterval callback
//   5. ⚙ Admin → 📡 What broke for people (admin): today / 7 / 30 days, the problems of all three apps, people affected, a "new since
//      the last release" chip; desktop + phone screenshots; no sideways scroll on a phone. A PM (not an admin) has no such card, and
//      the list call answers 403 for him.
// Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_FIELDWATCH.mjs <repo>   (GC_SHOTS=<dir> for the screenshots)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const P3 = await import(pathToFileURL(path.join(HERE, 'lib/slice3/paths.mjs')).href);
const SHOTS = process.env.GC_SHOTS || P3.shots('fieldwatch');   /* outside the repo */
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── the real function, in node, on an in-memory gc_kv ── */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.fw', SUPABASE_SERVICE_KEY: 'svc-test', SITE_ORIGIN: 'http://app.local' });
const KV = new Map(); let SEQ = 0;
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body });
async function kvFetch(url, init){
  init = init || {}; const u = new URL(url), m = init.method || 'GET', k = (u.searchParams.get('key') || '').replace(/^eq\./, '');
  if (u.pathname !== '/rest/v1/gc_kv') return res(404, {});
  if (m === 'GET') { const r = KV.get(k); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
  if (m === 'POST') { const b = JSON.parse(init.body); KV.set(b.key, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(201, [b]); }
  if (m === 'PATCH') { const at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''), cur = KV.get(k); if (!cur || cur.updated_at !== at) return res(200, []); const b = JSON.parse(init.body); KV.set(k, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  return res(405, {});
}
const FW = require(path.join(build, 'netlify/functions/fieldwatch.js'));
Object.assign(FW._test.D, { fetch: kvFetch,
  staffAuth: async ev => { const a = String((ev.headers || {}).authorization || ''); return /^Bearer utok-u-(wesley|nick)-/.test(a) ? { ok: true, role: 'admin', admin: true } : /^Bearer utok-/.test(a) ? { ok: true, role: 'staff', admin: false } : { ok: false, code: 401, error: 'Sign in' }; } });
const BEACONS = [];   /* every POST to fieldwatch: { app, body (raw), json, inTimer } */
async function answer(route, origin){
  const rq = route.request(), u = new URL(rq.url()), raw = rq.postData() || '';
  const headers = Object.assign({}, rq.headers(), { origin: origin || u.origin, 'x-nf-client-connection-ip': '192.0.2.' + (1 + BEACONS.length % 200) });
  if (rq.method() === 'POST') { let j = null; try { j = JSON.parse(raw); } catch (e) {} BEACONS.push({ raw, json: j, at: Date.now() }); }
  const out = await FW.handler({ httpMethod: rq.method(), headers, body: raw, queryStringParameters: Object.fromEntries(u.searchParams), isBase64Encoded: false });
  return route.fulfill({ status: out.statusCode, headers: Object.assign({}, out.headers, { 'access-control-allow-origin': '*' }), body: out.body });
}
/* the timer check: every setTimeout / setInterval callback runs with a flag up; a beacon / call to fieldwatch made inside one is counted */
const TIMER_WATCH = () => {
  const W = window; W.__fwInTimer = 0; W.__fwTimerSends = 0; W.__fwSends = 0;
  const wrap = orig => function(fn, ms){ const a = [].slice.call(arguments, 2); if (typeof fn !== 'function') return orig.apply(this, arguments); return orig.call(this, function(){ W.__fwInTimer++; try { return fn.apply(this, a); } finally { W.__fwInTimer--; } }, ms); };
  W.setTimeout = wrap(W.setTimeout); W.setInterval = wrap(W.setInterval);
  const nb = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
  if (nb) navigator.sendBeacon = function(u, d){ if (/fieldwatch/.test(String(u))) { W.__fwSends++; if (W.__fwInTimer) W.__fwTimerSends++; } return nb(u, d); };
  const nf = W.fetch; W.fetch = function(u){ try { if (/fieldwatch/.test(String(u && u.url || u)) && !/[?&](op|digest)=/.test(String(u))) { W.__fwSends++; if (W.__fwInTimer) W.__fwTimerSends++; } } catch (e) {} return nf.apply(this, arguments); };
};
const PRIVATE = /Jane|Doe|Tamika|Washington|jane\.doe|@demo\.test|901|555|0144|1,250|12,450|48213|PO-1001|Demo Roof|Demo Client|wjohnson|grayco-cs\.com\/?["@]|Wesley|Nick Gray|gc_adm_device_id/;
const itemsOf = (filter) => BEACONS.filter(b => b.json && (!filter || filter(b.json))).flatMap(b => (b.json.items || []).map(i => Object.assign({ app: b.json.app, role: b.json.role }, i)));

/* ═════ 1 + 2: the portal and the bid site (their own small browser) ═════ */
const { chromium } = require('playwright');
const TYPES = { '.js': 'application/javascript', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css' };
const file = p => { try { if (fs.statSync(p).isFile()) return fs.readFileSync(p); } catch (e) {} return null; };
const SP_DIR = path.join(build, 'subportal');
async function routePub(route){
  const rq = route.request(), u = new URL(rq.url());
  if (/fonts\.(googleapis|gstatic)\.com/.test(u.host)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  if (u.pathname === '/.netlify/functions/fieldwatch') return answer(route);
  if (/supabase\.co$/.test(u.host)) return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
  if (u.pathname.startsWith('/.netlify/functions/')) {
    let a = ''; try { a = JSON.parse(rq.postData() || '{}').action || ''; } catch (e) {}
    if (/^(save-note|save-bid)$/.test(a)) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Server problem (test) for Jane Doe"}' });
    return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Please sign in."}' });
  }
  if (u.host === 'bids.grayco-cs.com') { const p = u.pathname === '/' ? path.join(SP_DIR, 'index.html') : (file(path.join(SP_DIR, u.pathname)) ? path.join(SP_DIR, u.pathname) : path.join(build, u.pathname)); const b = file(p); return b ? route.fulfill({ status: 200, contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: b }) : route.fulfill({ status: 404, body: '' }); }
  if (u.host === 'portal.grayco-cs.com') { const p = u.pathname === '/' ? path.join(build, 'portal.html') : path.join(build, u.pathname); const b = file(p); return b ? route.fulfill({ status: 200, contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: b }) : route.fulfill({ status: 404, body: '' }); }
  return route.fulfill({ status: 404, body: '' });
}
const pub = await chromium.launch();
async function pubPage(urlStr, mobile){
  const ctx = await pub.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' } : { viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(TIMER_WATCH); await ctx.route('**/*', routePub);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e && e.message))); page.on('dialog', d => { errs.push('DIALOG ' + d.type()); d.dismiss().catch(() => {}); });
  await page.goto(urlStr, { waitUntil: 'load' }); await sleep(2500);
  return { ctx, page, errs };
}
async function leave(page){ await page.evaluate(() => { try { window.dispatchEvent(new Event('pagehide')); } catch (e) {} }); await sleep(800); }

console.log('1 · the portal');
{ const n0 = BEACONS.length; const { ctx, page, errs } = await pubPage('https://portal.grayco-cs.com/', true);
  ok(await page.evaluate(() => !!(window._gcFieldWatch && window._gcFieldWatch.state().app === 'portal-customer')), 'fieldwatch.js is loaded first and active as portal-customer');
  ok(BEACONS.length === n0, 'a normal visit sends nothing', BEACONS.slice(n0).map(b => b.raw));
  await page.evaluate(() => { setTimeout(() => { throw new Error('Portal boom for Jane Doe jane.doe@demo.test (901) 555-0144 owes $1,250.00 job 48213'); }, 0); });
  await sleep(1200);
  const first = BEACONS.slice(n0);
  ok(first.length === 1 && first[0].json.items.some(i => i.k === 'error'), 'the first problem → one beacon at once', first.map(b => b.raw));
  await page.evaluate(() => fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-note', note: 'Tamika Washington 901-555-0144' }) }).catch(() => {}));
  await sleep(800);
  /* a tap that does nothing (a quiet page: the watch's own look) */
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'fw-dead'; b.textContent = 'Call Tamika Washington 9015550144'; b.style.cssText = 'position:fixed;left:40%;top:45%;z-index:2147483647;padding:10px'; document.body.appendChild(b); });
  await sleep(600); await page.tap('#fw-dead'); await sleep(3200);
  const pq = await page.evaluate(() => window._gcFieldWatch.queue().map(x => x.k + ': ' + x.m));
  ok(pq.some(x => /^deadtap: tap did nothing: Call \[name\] #/.test(x)) && !pq.some(x => /Tamika|9015/.test(x)), 'a tap that did nothing for 2.5 s is queued (its words scrubbed)', pq);
  ok(BEACONS.length === n0 + 1, '…a second problem within 60 s is queued, not sent (nor by the 2.5 s look)', BEACONS.length - n0);
  await leave(page);
  const its = itemsOf(j => j.app === 'portal-customer');
  ok(its.some(i => i.k === 'save' && /POST \/\.netlify\/functions\/portal save-note → 500/.test(i.m)), 'the page left → the 500 save goes out (call name + action + status only)', its);
  const mine = BEACONS.slice(n0);
  ok(mine.every(b => b.json.role === 'customer' && b.json.app === 'portal-customer' && b.json.dt === 'phone' && b.json.os === 'ios' && /^p[a-z0-9]+$/.test(b.json.p) && !b.json.d), 'role customer, phone / iOS, a page-load id only', mine.map(b => b.json));
  ok(mine.every(b => !PRIVATE.test(b.raw)), 'no customer data in any beacon', mine.map(b => b.raw));
  ok(mine.every(b => b.raw.length <= 8000), 'each beacon ≤ 8 KB');
  ok(await page.evaluate(() => window.__fwTimerSends === 0 && window.__fwSends >= 2), 'no timer called the cloud (every send came from an event)', await page.evaluate(() => [window.__fwSends, window.__fwTimerSends]));
  ok(errs.filter(e => !/Portal boom/.test(e)).length === 0, 'no other page errors / dialogs', errs);
  await ctx.close(); }

console.log('2 · the bid site');
{ const n0 = BEACONS.length; const { ctx, page, errs } = await pubPage('https://bids.grayco-cs.com/');
  await page.waitForFunction(() => document.getElementById('root') && document.getElementById('root').children.length > 0, null, { timeout: 15000 }).catch(() => {});
  const st = await page.evaluate(() => window._gcFieldWatch && window._gcFieldWatch.state());
  ok(st && st.app === 'bids' && st.role === 'signed-out' && /^index-/.test(st.build), 'active as bids; the rebuilt bundle tells its role (signed-out) and the build', st);
  ok(await page.evaluate(() => /index-BdGr56SD\.js/.test(document.querySelector('script[type=module]').src)), 'the page loads the new bundle index-BdGr56SD.js');
  await page.evaluate(() => { setTimeout(() => { throw new Error('Bid boom for Tamika Washington, bid $12,450.00 on job 48213'); }, 0); });
  await sleep(1200);
  ok(BEACONS.length === n0 + 1, 'the first problem → one beacon at once', BEACONS.slice(n0).map(b => b.raw));
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-bid', jobId: 'JOB48213', amount: 12450 }) }).catch(() => {}));
  await sleep(500); await leave(page);
  const its = itemsOf(j => j.app === 'bids');
  ok(its.some(i => i.k === 'error' && /Bid boom for \[name\]/.test(i.m)) && its.some(i => i.k === 'save' && /subportal save-bid → 500/.test(i.m)), 'the error (scrubbed) and the 500 save', its);
  ok(BEACONS.slice(n0).every(b => !PRIVATE.test(b.raw) && !/JOB48213|12450/.test(b.raw)), 'no sub / job data in any beacon', BEACONS.slice(n0).map(b => b.raw));
  ok(await page.evaluate(() => window.__fwTimerSends === 0), 'no timer called the cloud');
  ok(errs.filter(e => !/Bid boom/.test(e)).length === 0, 'no other page errors / dialogs', errs);
  await ctx.close(); }
await pub.close();

/* ═════ 3: the CRM (the offline harness, the real index.html) ═════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib/wN/harness_N.mjs')).href);
const { computer, signIn, cset, resetCloud, ACCOUNTS, waitFor, failNext, onFn } = H;
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const WES = byId('u-wesley'), PM = byId('u-pm');
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: WES, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', createdAt: new Date().toISOString() }]);
/* beacons sent before the context's own route is in: through the harness's function stand-in */
onFn('fieldwatch', async ({ body, method, query }) => { const raw = typeof body === 'string' ? body : JSON.stringify(body); if (method === 'POST') BEACONS.push({ raw, json: typeof body === 'object' ? body : null, at: Date.now() });
  const out = await FW.handler({ httpMethod: method, headers: { origin: 'http://app.local', 'x-nf-client-connection-ip': '192.0.2.250' }, body: raw, queryStringParameters: query || {} }); return { status: out.statusCode, body: out.body }; });
const CLEAN = [];
async function desk(who, email){
  const c = await computer(who, { build, init: [TIMER_WATCH] }); CLEAN.push(c);
  await c.ctx.route(u => /\/\.netlify\/functions\/fieldwatch/.test(String(u.href || u)), r => answer(r, 'http://app.local'));
  await signIn(c, email, 15000);
  ok(!!(await waitFor(c, () => !!window._crm && !!document.querySelector('#root aside') && !!window._gcFieldWatch, null, 60000)), who + ': the Desk is open, the field watch is on');
  await sleep(2500);
  return c;
}
try {
  console.log('3 · the CRM: an admin\'s Desk');
  const A = await desk('Admin-desk', WES);
  const st = await A.ev(() => window._gcFieldWatch.state());
  ok(st.app === 'crm' && st.role === 'admin' && /r\d+/.test(st.build) && /^desk/.test(st.view), 'app crm, role admin (never the name), the build, the screen', st);
  ok(await A.ev(() => document.querySelector('head > script').id === 'gc-patch-fieldwatch'), 'the watch is the first script in <head> (early failures are seen too)');
  const n0 = BEACONS.length;
  await A.ev(() => { setTimeout(() => { throw new Error('Desk boom saving Jane Doe (jane.doe@demo.test, 901-555-0144) $1,250.00 for PO-1001 job 48213'); }, 0); });
  ok(!!(await (async () => { for (let i = 0; i < 20; i++) { if (BEACONS.length > n0) return true; await sleep(250); } return false; })()), 'a page error → a beacon at once');
  const b1 = BEACONS[n0] && BEACONS[n0].json;
  ok(b1 && b1.app === 'crm' && b1.role === 'admin' && /^f[a-z0-9]{8,16}$/.test(b1.d) && !b1.p && b1.items.some(i => i.k === 'error' && /Desk boom saving \[name\]/.test(i.m) && i.f === 'index.html' && i.l > 0), 'the beacon: role, opaque device id, scrubbed message, index.html:line', b1);
  const devId = await A.ev(() => localStorage.getItem('gc_adm_device_id'));
  ok(!BEACONS.slice(n0).some(b => (devId && b.raw.indexOf(devId) > -1) || PRIVATE.test(b.raw)), 'no name, e-mail, phone, amount, job / PO number or the CRM\'s own device id', BEACONS.slice(n0).map(b => b.raw));
  /* a 500 save through the CRM's own save path; a tap that does nothing */
  failNext({ table: 'gc_kv', key: 'gc_fwtest_row', status: 500, times: 3 });
  await A.ev(() => { try { const c = { u: localStorage.getItem('grayco_sb_url'), k: localStorage.getItem('grayco_sb_key') }; fetch(c.u.replace(/\/$/, '') + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: 'gc_fwtest_row', value: { note: 'Jane Doe 901-555-0144' }, updated_at: new Date().toISOString() }) }).catch(() => {}); } catch (e) {} });   /* a save through the CRM's own fetch chain (its sign-in is added), answered 500 */
  /* dead taps in the CRM come from PERFREP3's own verdicts (it knows the CRM's busy screen; a real dead tap cannot be made reliably
     here — the harness's sync calls answer every tap): its report gets one more dead tap, then a tap → the watch takes it 11 s later */
  await A.ev(() => { const R = window._gcPerfRep, orig = R.report; let n = 0; R.report = function(){ const r = orig.apply(this, arguments); try { if (n++ > 0) { r.taps = Object.assign({}, r.taps); r.taps.deadBy = Object.assign({}, r.taps.deadBy, { 'Call Tamika Washington ### | dashboard | button#x': { t: 'Call Tamika Washington ###', v: 'dashboard', p: 'button#x', n: 1 } }); } } catch (e) {} return r; };
    const b = document.createElement('button'); b.id = 'fw-dead'; b.textContent = 'Call Tamika Washington 9015550144'; b.style.cssText = 'position:fixed;left:40%;top:45%;z-index:2147483647;padding:10px'; document.body.appendChild(b); });
  await sleep(1500);
  await A.page().click('#fw-dead');
  await sleep(12500);   /* PERFREP3 judges the tap (up to 10 s), the watch reads its verdict at 11 s */
  const nMid = BEACONS.length;
  const q = await A.ev(() => window._gcFieldWatch.queue().map(x => x.k + ': ' + x.m));
  ok(q.some(x => /^save: POST supabase \/rest\/v1\/gc_kv \(gc_fwtest\) → 500/.test(x)) && q.some(x => /^deadtap: tap did nothing: Call \[name\]/.test(x)), 'the 500 save and the dead tap are queued (within 60 s of the first send)', q);
  await A.ev(() => window.dispatchEvent(new Event('pagehide'))); await sleep(1000);
  const its = BEACONS.slice(nMid).flatMap(b => (b.json && b.json.items) || []);
  ok(its.some(i => i.k === 'save' && /\(gc_fwtest\) → 500/.test(i.m)) && its.some(i => i.k === 'deadtap'), 'the page left → the save failure and the dead tap go out', its);
  ok(BEACONS.slice(n0).every(b => !PRIVATE.test(b.raw) && !/Tamika|9015550144/.test(b.raw)), 'still no private data', BEACONS.slice(n0).map(b => b.raw));
  console.log('4 · no timer calls the cloud');
  ok(await A.ev(() => window.__fwSends >= 2 && window.__fwTimerSends === 0), 'every send to fieldwatch came from an event, none from a timer', await A.ev(() => [window.__fwSends, window.__fwTimerSends]));
  const src = fs.readFileSync(path.join(build, 'fieldwatch.js'), 'utf8') + fs.readFileSync(path.join(build, 'fieldwatch-ui.js'), 'utf8');
  ok(!/setInterval\s*\(/.test(src) && !/\b(alert|confirm|prompt)\s*\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'no setInterval, no alert / confirm / prompt in the field watch files');
  ok(A.dialogs.length === 0, 'no dialog on the CRM page', A.dialogs);

  console.log('5 · ⚙ Admin → 📡 What broke for people');
  await A.ev(() => { window._setView('admin'); });
  ok(!!(await waitFor(A, () => !!document.querySelector('#gc-adm-hub [data-adm-sec="fieldwatch"]'), null, 15000)), 'the admin hub has the 📡 What broke for people card');
  await A.page().locator('#gc-adm-hub [data-adm-sec="fieldwatch"]').click();
  ok(!!(await waitFor(A, () => document.querySelectorAll('#gc-adm-hub [data-fw-row]').length >= 3, null, 15000)), 'it lists the problems');
  const card = await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-fw-card]'); return { text: c.innerText, rows: [...c.querySelectorAll('[data-fw-row]')].map(r => r.innerText), wins: [...c.querySelectorAll('[data-fw-win]')].map(b => b.textContent), chips: [...c.querySelectorAll('[data-fw-chip]')].map(x => x.textContent) }; });
  ok(card.wins.join('|') === 'Today|7 days|30 days', 'Today / 7 days / 30 days', card.wins);
  ok(card.rows.some(t => /Customer portal/.test(t)) && card.rows.some(t => /Bid site/.test(t)) && card.rows.some(t => /CRM/.test(t) && /Failed save/.test(t)), 'problems from the portal, the bid site and the CRM (failed save)', card.rows);
  ok(card.rows.every(t => /\d+ (person|people)/.test(t)) && !PRIVATE.test(card.text), 'people affected on each; no private data on the card', card.text.slice(0, 600));
  ok(!/Mark handled|✅ Mark/.test(card.text) && !(await A.ev(() => !!document.querySelector('#gc-adm-hub [data-fw-card] [data-fw-handle]'))), 'view only: no "Mark handled" button');
  /* "new since the last release": a newer CRM build note, then a problem on it */
  const newer = '33.559-2026-12-17-r266';
  await FW.handler({ httpMethod: 'POST', headers: { origin: 'http://app.local', 'x-nf-client-connection-ip': '192.0.2.77' }, body: JSON.stringify({ v: 1, app: 'crm', role: 'project manager', dt: 'phone', br: 'safari', os: 'ios', b: newer, d: 'fdemo00099zz', items: [{ k: 'save', m: 'POST supabase /rest/v1/projects → 500', s: 'field job', n: 1 }] }) });
  await A.page().locator('#gc-adm-hub [data-fw-re]').click();
  ok(!!(await waitFor(A, () => [...document.querySelectorAll('#gc-adm-hub [data-fw-chip="new"]')].length >= 1, null, 10000)), 'a problem first seen on the newest build shows "🆕 New since the last release"');
  await A.page().locator('#gc-adm-hub [data-fw-win="d30"]').click(); await sleep(300);
  await A.ev(() => { const b = document.getElementById('fw-dead'); if (b) b.remove(); document.querySelectorAll('[data-adm-open="fieldwatch"]').forEach(e => { e.scrollIntoView({ block: 'start' }); let p = e.parentElement; while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement; if (p) p.scrollTop -= 70; else window.scrollBy(0, -70); }); });
  await sleep(400);
  await A.page().screenshot({ path: path.join(SHOTS, 'fieldwatch_admin_desktop.png'), fullPage: false });
  await A.page().setViewportSize({ width: 820, height: 1000 }); await sleep(800);
  ok(await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-fw-card]'); return c && c.scrollWidth <= c.clientWidth + 1; }), 'a narrow window (tablet): the card has no sideways scroll');
  ok(await A.ev(() => { const navy = /rgb\(20, 6, 101\)|rgb\(30, 58, 138\)|rgb\(23, 37, 84\)|rgb\(15, 23, 42\)/; return ![...document.querySelectorAll('#gc-adm-hub [data-fw-card] *')].some(e => navy.test(getComputedStyle(e).backgroundColor)); }), 'no navy backgrounds on the card');
  ok(A.errs.filter(e => !/Desk boom/.test(e)).length === 0, 'no other page errors on the admin\'s Desk', A.errs);
  await A.close();

  console.log('5b · the card on a phone (an admin\'s iPhone)');
  { const M = await computer('Admin-phone', { build, mobile: true, init: [TIMER_WATCH] }); CLEAN.push(M);
    await M.ctx.route(u => /\/\.netlify\/functions\/fieldwatch/.test(String(u.href || u)), r => answer(r, 'http://app.local'));
    await signIn(M, WES, 15000);
    await waitFor(M, () => !!window._crm && !!window._gcFieldWatchUI && window._gcFieldWatchUI.added(), null, 60000);
    await M.ev(() => { const ov = document.createElement('div'); ov.id = 'fw-phone-sheet'; ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#fff;overflow:auto;padding:14px 16px'; ov.innerHTML = '<b style="font:700 16px Inter,Arial,sans-serif">📡 What broke for people</b><div id="fw-box" style="margin-top:8px"></div>'; document.body.appendChild(ov); window._gcFieldWatchUI.render(document.getElementById('fw-box')); });
    ok(!!(await waitFor(M, () => document.querySelectorAll('#fw-box [data-fw-row]').length >= 3, null, 15000)), 'phone: the card draws (the same section, phone width)');
    await M.page().locator('#fw-box [data-fw-win="d30"]').click(); await sleep(400);
    await M.page().screenshot({ path: path.join(SHOTS, 'fieldwatch_admin_phone.png'), fullPage: false });
    ok(await M.ev(() => { const o = document.getElementById('fw-phone-sheet'); return o.scrollWidth <= o.clientWidth + 1 && document.querySelector('#fw-box [data-fw-card]').scrollWidth <= document.querySelector('#fw-box [data-fw-card]').clientWidth + 1; }), 'phone width (390 px): no sideways scroll');
    await M.close(); }

  console.log('6 · a PM does not see the card');
  const P = await desk('PM-desk', PM);
  await P.ev(() => { try { window._setView('admin'); } catch (e) {} }); await sleep(2500);
  ok(!(await P.ev(() => !!document.querySelector('[data-adm-sec="fieldwatch"], [data-fw-card]'))) && !(await P.ev(() => window._gcFieldWatchUI && window._gcFieldWatchUI.added())), 'no 📡 card for a PM');
  const tok = await P.ev(() => (JSON.parse(localStorage.getItem('gc_auth_v1') || '{}') || {}).access_token || '');
  const out = await FW.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + tok }, queryStringParameters: { op: 'list' } });
  ok(out.statusCode === 403, 'the list call answers 403 for him', out.statusCode);
  const st2 = await P.ev(() => window._gcFieldWatch.state());
  ok(/project manager|staff/.test(st2.role) && !/Demo PM/.test(st2.role), 'his reports carry his role, not his name', st2.role);
} catch (e) { ok(false, 'the test ran to the end', String(e && e.stack || e).slice(0, 500)); }
finally { for (const c of CLEAN) { try { await c.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed  (screenshots: ' + SHOTS + ')');
process.exit(fail ? 1 : 0);
