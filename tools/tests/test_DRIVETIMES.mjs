// test_DRIVETIMES.mjs [build-dir] [shot-dir] — patch DRIVETIMES (owner 12/14: drive times only on My Schedule, only my route stops, from
// home, real road times, "≈ estimate" otherwise). Offline: the REAL _lib/drivetimes.js + drive-time.js with mocked Google / Census /
// store, and a harness page with the REAL SCHEDPLUS script (from index.html) + drivetimes.js in Chromium. Made-up data only.
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '/tmp/claude-0/s/056645135592/scratchpad/shots'; fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 12000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(200); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
['GOOGLE_ROUTES_KEY', 'GOOGLE_MAPS_KEY', 'GOOGLE_MAPS_TILES_KEY', 'GOOGLE_SOLAR_API_KEY'].forEach(k => delete process.env[k]);
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const HOME = '9 Demo Home Ln, Bartlett, TN 38135', SITE = '123 Demo St, Memphis, TN 38117', FAR = '500 Sample Ave, Collierville, TN 38017';
/* made-up road durations (seconds) per destination */
const ROAD = { [SITE]: 1080, [FAR]: 1800 };
function mockFetch(log, mode){
  return async (u, o) => {
    log.push(String(u).split('?')[0]);
    if (/routes\.googleapis\.com/.test(u)) {
      if (mode.routes403) return res(403, { error: { status: 'PERMISSION_DENIED' } });
      const b = JSON.parse(o.body), dest = b.destination.address || '';
      return res(200, { routes: [{ duration: (ROAD[dest] || 600) + 's', distanceMeters: 16093 }] });
    }
    if (/geocoding\.geo\.census\.gov/.test(u)) { const a = decodeURIComponent(String(u).split('address=')[1] || ''); const y = a.indexOf('Collierville') >= 0 ? 35.04 : a.indexOf('Bartlett') >= 0 ? 35.20 : 35.11; return res(200, { result: { addressMatches: [{ coordinates: { x: -89.85, y } }] } }); }
    return res(404, {});
  };
}
const store = {};
const kvGet = async k => store[k] ? JSON.parse(JSON.stringify(store[k])) : null;
const kvCas = async (k, f) => { const n = f(store[k] ? JSON.parse(JSON.stringify(store[k])) : null); if (n !== undefined) store[k] = n; return { ok: true }; };
const DTL = require(path.join(BUILD, 'netlify/functions/_lib/drivetimes.js'));
const legs = [{ id: 'a', o: { addr: HOME }, d: { addr: SITE } }, { id: 'b', o: { addr: SITE }, d: { addr: FAR } }];

/* ─── A. the server ─── */
{
  const log = [], mode = {};
  let L = DTL.make({ fetch: mockFetch(log, mode), kvGet, kvCas });
  let r = await L.legs(legs);
  ok('A1 no Google key → the ≈ estimate (free Census geocoder + straight line), marked src "estimate", road false', r.results.every(x => x.src === 'estimate' && x.min > 0) && r.road === false && r.roadWhy === 'no-key' && !log.some(u => /routes/.test(u)), r);
  process.env.GOOGLE_MAPS_TILES_KEY = 'test-key-not-real';
  for (const k in store) delete store[k];
  L = DTL.make({ fetch: mockFetch(log, mode), kvGet, kvCas }); log.length = 0;
  r = await L.legs(legs);
  ok('A2 with the existing Google key → road drive times (Routes API): 18 min home→site, 30 min site→far', r.results[0].src === 'road' && r.results[0].min === 18 && r.results[1].min === 30 && r.road === true && log.filter(u => /routes/.test(u)).length === 2, { r, log });
  const n0 = log.length; r = await L.legs(legs);
  ok('A3 the same pairs again → answered from the cache (no new Google call)', log.length === n0 && r.results[0].min === 18, log.slice(n0));
  const L2 = DTL.make({ fetch: mockFetch(log, mode), kvGet, kvCas }); const n1 = log.length; r = await L2.legs(legs);
  ok('A4 a fresh server instance → answered from the server store (no new Google call)', log.length === n1 && r.results[1].min === 30);
  const raw = JSON.stringify(store);
  ok('A5 the store keeps hashed pair keys only — no address (the home address included) is stored', raw.indexOf('Demo Home') < 0 && raw.indexOf('Demo St') < 0 && /"src":"road"/.test(raw), raw.slice(0, 300));
  mode.routes403 = true; const L3 = DTL.make({ fetch: mockFetch(log, mode) }); r = await L3.legs([{ id: 'c', o: { addr: HOME }, d: { addr: FAR } }]);
  ok('A6 the Routes API not enabled on the key (403) → the ≈ estimate, road false', r.results[0].src === 'estimate' && r.road === false && r.roadWhy === 'api-off', r);
  mode.routes403 = false;
  const PA = require(path.join(BUILD, 'netlify/functions/_lib/pause.js'));
  ok('A7 data-entry mode lets the Routes read through (routes.googleapis.com on the read allow-list)', /routes\\\.googleapis\\\.com/.test(fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/pause.js'), 'utf8')) && !!PA);
  const FN = require(path.join(BUILD, 'netlify/functions/drive-time.js'));
  const h = await FN.handler({ httpMethod: 'POST', headers: {}, body: '{}' });
  ok('A8 drive-time needs a staff sign-in (no token → 401)', h.statusCode === 401, h);
  const IX = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok('A9 the page never says "straight-line × 1.4 at 35 mph"; drivetimes.js is loaded', !/straight-line distance × 1\.4|straight-line × 1\.4/.test(IX) && /<script src="drivetimes\.js" defer>/.test(IX));
}

/* ─── B. the Schedule page (harness: the real SCHEDPLUS + drivetimes.js) ─── */
const IX = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const SP = IX.slice(IX.indexOf('<script id="gc-patch-schedplus">'), IX.indexOf('</script>', IX.indexOf('<script id="gc-patch-schedplus">')) + 9);
const DAY = '2026-12-15';
const ME = 'Pat Manager', EMAIL = 'pm1@grayco-cs.com';
const JOBS = [{ id: 'P1', name: 'Demo Kitchen', address: SITE, pm: ME, status: 'active' }, { id: 'P2', name: 'Sample Bath', address: FAR, pm: ME, status: 'active' }];
const SCHED = [
  { id: 'S1', pid: 'P1', title: 'Start — Demo Kitchen', date: DAY, time: '08:00', endTime: '17:00', assignee: ME, type: 'work', _autoBookend: 'start' },
  { id: 'S2', pid: 'P1', title: 'Demo Kitchen — Project Start', date: DAY, time: '08:00', endTime: '17:00', assignee: ME, type: 'meeting' },
  { id: 'S3', pid: 'P1', title: 'Site visit', date: DAY, time: '09:00', endTime: '10:00', assignee: ME, type: 'meeting', address: SITE },
  { id: 'S4', pid: 'P2', title: 'Rough-in inspection', date: DAY, time: '10:15', endTime: '11:00', assignee: ME, type: 'inspection', address: FAR },
  { id: 'S5', pid: 'P2', title: 'Owner meeting', date: DAY, time: '13:00', endTime: '14:00', assignee: 'Someone Else', type: 'meeting', address: FAR },
  { id: 'S6', pid: 'P2', title: 'Bids due — Sample Bath', date: DAY, time: '14:00', assignee: ME, type: 'meeting' },
  { id: 'S7', pid: 'P1', title: 'Finish — Demo Kitchen', date: DAY, time: '16:00', endTime: '17:00', assignee: ME, type: 'work' },
  { id: 'S8', pid: 'P1', title: 'Drywall crew', date: DAY, time: '07:00', endTime: '12:00', assignee: ME, type: 'work' }];
const TABS = [['mine', '👤 My Schedule', "All jobs I'm PM on + assigned items"], ['personal', '🔒 Personal Only', 'Only my private items'], ['company', '🏢 Active Company', 'Confirmed active jobs only'], ['tentative', '📋 Tentative', 'Jobs we are bidding — not yet won'], ['all', '👁 Everything', "All items including everyone's personal"]];
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:13px Inter,Arial,sans-serif;margin:0;background:#fff;color:#111827}main{padding:16px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e5e7eb;padding:6px;text-align:left;vertical-align:top}#tabs{display:flex;flex-wrap:wrap;border-bottom:2px solid #e5e7eb;margin-bottom:8px}#tabs button{border:none;background:none;padding:6px 12px;font-size:12px;cursor:pointer}</style></head>
<body><div id="root"><main><div><h1>Schedule</h1></div><div id="tabs">${TABS.map(t => `<button data-t="${t[0]}" title="${t[2]}" style="font-weight:${t[0] === 'mine' ? 700 : 400}">${t[1]} (8)</button>`).join('')}</div>
<table><thead><tr><th>DATE</th><th>TIME</th><th>TITLE</th><th>PROJECT</th><th>ASSIGNEE</th></tr></thead><tbody>${SCHED.map(r => `<tr data-id="${r.id}"><td>${DAY}</td><td>${r.time || ''}</td><td>${r.title}</td><td>${(JOBS.find(j => j.id === r.pid) || {}).name}</td><td>${r.assignee}</td></tr>`).join('')}</tbody></table></main></div>
<script>window.__GC_AUTH__={email:function(){return '${EMAIL}'},isAdmin:function(){return false}};window._crm={projects:${JSON.stringify(JOBS)},schedule:${JSON.stringify(SCHED)},users:[{id:'u3',name:'${ME}',email:'${EMAIL}',role:'Project Manager',address:'9 Demo Home Ln',city:'Bartlett',state:'TN',zip:'38135'}]};
document.getElementById('tabs').addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;[].forEach.call(document.querySelectorAll('#tabs button'),function(x){x.style.fontWeight=x===b?'700':'400';});});</script>
${SP}<script src="/drivetimes.js"></script></body></html>`;
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let calls = 0;
const srvLog = [];
FNset: {
  const FN = require(path.join(BUILD, 'netlify/functions/drive-time.js'));
  for (const k in store) delete store[k];
  FN._set(DTL.make({ fetch: mockFetch(srvLog, {}), kvGet, kvCas }));
}
const FNL = require(path.join(BUILD, 'netlify/functions/drive-time.js'))._lib();
async function page(mobile){
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.host !== 'crm.test') return r.abort('blockedbyclient');
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: HTML });
    if (u.pathname === '/drivetimes.js') return r.fulfill({ path: path.join(BUILD, 'drivetimes.js') });
    if (u.pathname === '/.netlify/functions/drive-time') { calls++; const out = await FNL.legs(JSON.parse(r.request().postData() || '{}').legs); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await P.goto('https://crm.test/');
  return P;
}
const chips = P => P.evaluate(() => [].slice.call(document.querySelectorAll('[data-sp-leave]')).map(x => ({ id: x.getAttribute('data-sp-leave'), t: x.textContent, src: x.getAttribute('data-dt-src') })));
{
  const P = await page(false);
  const c = await waitFor(async () => { const c = await chips(P); return c.length === 2 && c.every(x => x.src === 'road') ? c : null; });
  ok('B1 👤 My Schedule: chips ONLY on my route stops (site visit, inspection) — none on Start / Finish / Project Start, crew work, bid due, someone else\'s meeting', !!c && c.map(x => x.id).join() === 'S3,S4', c || await chips(P));
  ok('B2 first stop: from home with the road time → "Leave by 8:42 AM · 18 min drive"', !!c && c[0].t === '🚗 Leave by 8:42 AM · 18 min drive', c);
  ok('B3 "too tight" only when the previous stop\'s end + drive is after the start (10:00 + 30 min > 10:15)', !!c && c[1].t === '🚗 Leave by 9:45 AM · 30 min drive · ⚠ too tight', c);
  await sleep(3500);
  ok('B4 one server call for both legs; the 1.5 s page paint does not ask again', calls === 1, calls);
  await P.evaluate(() => window._gcSchedPlus.openDrive('2026-12-15'));
  const card = await waitFor(() => P.evaluate(() => { const c = document.getElementById('gc-sp-drive'); return c && /Leave by/.test(c.innerText) ? c.innerText : null; }));
  ok('B5 🚗 Drive times card: my route only, "from home", no home address shown, no straight-line wording', !!card && /from home/.test(card) && !/Someone Else|Demo Home|straight/i.test(card) && /Road drive times/.test(card), card);
  await P.evaluate(() => { var b = document.querySelector('[data-sp-drvopen]'); if (b && document.getElementById('gc-sp-drive')) {} });
  await P.screenshot({ path: path.join(SHOTS, 'drivetimes.png'), fullPage: true });
  await P.click('#tabs button[data-t=company]');
  const gone = await waitFor(async () => (await chips(P)).length === 0 && await P.evaluate(() => !document.getElementById('gc-sp-drive') && (document.querySelector('[data-sp-drvopen]') || {}).style.display === 'none'));
  ok('B6 🏢 Active Company: no leave-by / drive chips, no drive card, the 🚗 button hidden', !!gone, await chips(P));
  await P.screenshot({ path: path.join(SHOTS, 'drivetimes_company.png') });
  await P.click('#tabs button[data-t=all]'); await sleep(1800);
  ok('B7 👁 Everything: no drive chips', (await chips(P)).length === 0);
  ok('B8 page text never says straight line', !/straight/i.test(await P.evaluate(() => document.body.innerText)));
}
{
  const P = await page(true);
  await P.evaluate(() => { window._crm.users[0].address = ''; window._crm.users[0].city = ''; window._crm.users[0].zip = ''; });
  const c = await waitFor(async () => { const c = await chips(P); return c.length === 2 && c[0].src === 'nohome' && c[1].src === 'road' ? c : null; });
  ok('B9 no home address saved → "🏠 Add home address in My Profile" on the first stop (no guess); stop-to-stop still shown', !!c && c[0].t === '🏠 Add home address in My Profile' && /30 min drive/.test(c[1].t), c || await chips(P));
  await P.screenshot({ path: path.join(SHOTS, 'drivetimes_phone.png'), fullPage: true });
}
{
  delete process.env.GOOGLE_MAPS_TILES_KEY; FNL._reset(); for (const k in store) delete store[k];
  const P = await page(false);
  await P.evaluate(() => { try { localStorage.clear(); } catch (e) {} window._gcDriveTimes._reset(); });
  const c = await waitFor(async () => { const c = await chips(P); return c.length === 2 && c.every(x => x.src === 'estimate') ? c : null; });
  ok('B10 no road service → chips say "≈ estimate"', !!c && c.every(x => /≈ \d+ min \(≈ estimate\)/.test(x.t)), c || await chips(P));
}
ok('B11 no page errors', errs.length === 0, errs);
await browser.close();
const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
