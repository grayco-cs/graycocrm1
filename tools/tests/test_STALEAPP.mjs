// test_STALEAPP.mjs <build-dir> [parts] — patch STALEAPP (owner 12/8, iPhone home-screen app: "Lagging bad here and how do I turn off
// drive mode"; follow-ups: Drive mode off by default + on from My Schedule, 🗺 Route with day tabs, only my own stops).
// Made-up people, jobs and addresses only (harness_N: nothing leaves this computer).
//   A. node: the patch is in once ("already patched"), its tools/ copies are word for word; _headers (the page, version.txt and the
//      service worker never cached); crm-push-sw.js: the page is fetched with cache "no-cache"; after an update the worker reloads an
//      iPhone page left in the background that cannot say its build (an old one) — never one on the screen, never one that answers,
//      never on a desk; no new timers / pop-ups / navy / model names.
//   B. an OLD build open in an iPhone home-screen app (standalone) resumes → it sees /version.txt is newer → ONE reload to ?gcv=<live>
//      (a new address, so no cache answers), the mark is taken off the address; still old after it → the update bar, no second
//      reload (no loop); no dialog.
//   C. an admin's phone, big data (450 jobs, 400 leads, 300 schedule items, 20 approvals), the clock at Thursday 2 PM:
//      Drive mode is OFF by default (☑ To-dos / 🧲 Leads as small rows, ✅ Approvals in the bar, no 🚗 tiles); 📅 My Schedule has
//      "🚗 Drive mode Off" at the top of the day; On → the 🗺 Route opens, Home shows the tiles with ✕ Hide; the setting is in the
//      cloud and follows the person to another phone; ✕ Hide → off; ☰ More → ⚙ Settings → "🚗 Drive mode on Home" turns it on.
//      Next stop / Call: never another person's appointment, never one that passed ("No more stops today — Plan tomorrow ›").
//      Route: day tabs Thu · Fri · (Sat when something is on it) · Mon, + weekend → Sun; suggestions by role with reasons, due
//      today first; ticked stops in order; Move to ▸; saved per day (cloud), past days drop off; Next stop follows the plan;
//      Start route links (Apple Maps on an iPhone) on a planned day; nothing from the plan on My Schedule; 📅 Add to schedule adds
//      exactly one item, a second tap adds none. Home is not drawn again and again (render count stable). Screenshots.
//   D. the order and the map links (pure): appointments keep their times, the rest by distance, no map point → last as added;
//      Google origin / destination / waypoints, Apple daddr +to:, more than 9 points → legs.
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOTS = (process.env.SHOTS || P3.shots('shots')) + '/';
const build = path.resolve(process.argv[2] || '.');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null; const want = n => !ONLY || ONLY.includes(String(n));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const T00 = Date.now();
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');

/* ── A. node ── */
if (want('A')) {
  console.log('A. node');
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'staleapp-'));
  fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_STALEAPP.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 're-running the patch: "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
  const blk = id => { const m = T.match(new RegExp('<script id="' + id + '">\\n?([\\s\\S]*?)</script>')); return m ? m[1] : null; };
  ok(blk('gc-patch-staleapp') === fs.readFileSync(path.join(ROOT, 'tools/staleapp_block.js'), 'utf8'), 'tools/staleapp_block.js = the STALEAPP block, word for word');
  { const fsj = fs.readFileSync(path.join(ROOT, 'tools/fieldsimple.js'), 'utf8'), lines = fsj.split('\n').filter(l => /patch STALEAPP/.test(l)), fb = blk('gc-patch-fieldsimple') || '';
    ok(lines.length >= 8 && lines.every(l => fb.includes(l)), 'tools/fieldsimple.js carries the same STALEAPP changes as the FIELDSIMPLE block (' + lines.length + ' lines)', lines.length); }
  { const late = fs.readFileSync(path.join(ROOT, 'tools/bootwatch_late.js'), 'utf8'); ok(/patch STALEAPP/.test(late) && T.includes(late.split('\n').filter(l => /patch STALEAPP/.test(l))[0].trim()), 'tools/bootwatch_late.js carries the same update change as index.html'); }
  /* the cache headers */
  const hd = fs.readFileSync(path.join(build, '_headers'), 'utf8');
  const rule = p => { const m = hd.match(new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n((?:[ \\t]+.*\\n?)+)', 'm')); return m ? m[1] : ''; };
  ok(/Cache-Control: no-cache, must-revalidate/.test(rule('/*')), 'site-wide: Cache-Control no-cache, must-revalidate (as before)');
  ok(['/', '/index.html', '/crm-push-sw.js'].every(p => /Cache-Control: no-cache, no-store, must-revalidate/.test(rule(p))) && /Cache-Control: no-store/.test(rule('/version.txt')), 'the page (/ and /index.html), version.txt and the service worker: no-store / no-cache said outright');
  const toml = fs.readFileSync(path.join(build, 'netlify.toml'), 'utf8');
  ok(!/\[\[headers\]\][\s\S]*?(index\.html|version\.txt|for = "\/")[\s\S]*?max-age=[1-9]/.test(toml), 'netlify.toml does not give the page or version.txt a cache lifetime');
  /* the service worker */
  const swSrc = fs.readFileSync(path.join(build, 'crm-push-sw.js'), 'utf8');
  async function swRun(opts){
    const L = {}, calls = [], navs = [], store = new Map();
    const R = (body, hd) => ({ body, headers: hd || {}, json: async () => JSON.parse(body), text: async () => String(body), ok: true, clone(){ return this; } });
    const cache = { match: async k => store.get(k) || undefined, put: async (k, r) => { store.set(k, r); } };
    if (opts.meta) { store.set('/__gc_shell_meta', R(JSON.stringify(opts.meta))); store.set('/index.html', R('<html>OLD COPY</html>')); }
    const clients = (opts.clients || []).map(c => Object.assign({ url: 'https://crm.example/', navigate: async u => { navs.push(c.id); return null; }, postMessage: m => { if (m.gcBuildQ && c.answers) setTimeout(() => L.message({ data: { gcBuildA: 'new' }, source: { id: c.id } }), 50); } }, c));
    const ctx = {
      self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://crm.example' }, skipWaiting(){}, navigator: { userAgent: opts.ua || '' },
        clients: { claim: async () => {}, matchAll: async () => clients }, registration: {} },
      caches: { open: async () => cache, delete: async () => true }, Response: function(body, init){ return R(body, init && init.headers); },
      URL, setTimeout, clearTimeout, Promise, JSON, String, Date, Object, Error, console,
      fetch: async (u, init) => { const s = typeof u === 'string' ? u : u.url; calls.push({ u: s, cache: init && init.cache }); if (/version\.txt/.test(s)) return { ok: true, text: async () => (opts.live || 'x') + '\n' }; return R('<html>NETWORK</html>'); }
    };
    vm.createContext(ctx); vm.runInContext(swSrc, ctx);
    return { L, calls, navs, nav: async () => { let a = null; L.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://crm.example/' }, resultingClientId: 'c9', respondWith: p => { a = p; } }); const r = await a; return r.text(); },
      activate: async () => { let w = null; L.activate({ waitUntil: p => { w = p; } }); await w; } };
  }
  { const X = await swRun({}); const body = await X.nav(); const c = X.calls.find(x => !/version/.test(x.u));
    ok(/NETWORK/.test(body) && c && c.cache === 'no-cache', 'no saved copy: the page from the network, revalidated (cache "no-cache"), never the HTTP cache\'s old copy', X.calls); }
  { const X = await swRun({ meta: { build: '33.461-2026-12-06-r136', mode: 'fast' }, live: '33.478-2026-12-09-r153' }); const body = await X.nav(); const c = X.calls.find(x => !/version/.test(x.u));
    ok(/NETWORK/.test(body) && c.cache === 'no-cache', 'a saved copy of an old build (r136, r153 live): never served for the navigation — the network, no-cache', X.calls); }
  { const X = await swRun({ meta: { build: '33.461-2026-12-06-r136', mode: 'safe' } }); const body = await X.nav();
    ok(/NETWORK/.test(body), 'a desk ("safe"): network first, as before'); }
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  { const t0 = Date.now(); const X = await swRun({ ua: IOS, clients: [{ id: 'oldHidden', visibilityState: 'hidden' }, { id: 'newHidden', visibilityState: 'hidden', answers: true }, { id: 'oldOnScreen', visibilityState: 'visible' }, { id: 'other', visibilityState: 'hidden', url: 'https://crm.example/portal.html' }] });
    await X.activate();
    ok(X.navs.join() === 'oldHidden', 'after the worker updates (iPhone): only the background page that cannot say its build (an old one) is reloaded — not one that answers, not one on the screen, not another page (' + (Date.now() - t0) + ' ms)', X.navs); }
  { const X = await swRun({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', clients: [{ id: 'deskHidden', visibilityState: 'hidden' }] }); await X.activate();
    ok(X.navs.length === 0, 'on a desk: no page is reloaded by the worker', X.navs); }
  const src = fs.readFileSync(path.join(ROOT, 'tools/staleapp_block.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'tools/patch_STALEAPP.py'), 'utf8');
  const calls = t => (t.match(/(^|[^.\w$])(alert|confirm|prompt)\s*\(/g) || []).length;
  ok(calls(fs.readFileSync(path.join(ROOT, 'tools/staleapp_block.js'), 'utf8')) === 0 && !/setInterval\s*\(/.test(src) && !/setInterval\s*\(/.test(swSrc), 'no pop-ups, no repeating timers (events only)');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(src) && !/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1b1452/i.test(src), 'no model names, no navy');
}

/* ── D. the order and the map links (pure, in the page's own code) ── */
function pureCtx(){
  const blk = fs.readFileSync(path.join(ROOT, 'tools/staleapp_block.js'), 'utf8');
  const listeners = {}; const doc = { addEventListener(){}, visibilityState: 'visible', querySelectorAll: () => [], getElementById: () => null };
  const win = { document: doc, localStorage: { getItem: () => null, setItem(){} }, location: { search: '', pathname: '/', hash: '' }, history: null, navigator: { userAgent: 'x', maxTouchPoints: 0 }, addEventListener(){}, setTimeout, fetch: async () => ({ ok: false }), console };
  const ctx = { window: win, document: doc, console, Date, Math, JSON, Object, Array, String, Promise, encodeURIComponent, isFinite, parseInt };
  vm.createContext(ctx); vm.runInContext(blk, ctx); return win._gcDriveMode;
}
if (want('D')) {
  console.log('D. the order and the map links');
  const G = pureCtx()._t;
  const st = (k, kind, lng, m, extra) => Object.assign({ k, kind, label: k, on: true, m: m == null ? -1 : m, lat: lng == null ? null : 35, lng: lng == null ? null : -90 + lng / 69, addr: k + ' Demo St' }, extra || {});
  const list = [st('A', 'appt', 0, 9 * 60), st('n1', 'job', null), st('f2', 'job', 9), st('B', 'appt', 10, 15 * 60), st('f1', 'job', 1), st('f3', 'job', 5), st('off', 'job', 3, null, { on: false })];
  const seq = G.order(list, null).map(x => x.k);
  ok(seq.join() === 'A,f1,f3,f2,B,n1', 'appointments keep their time order; the ticked jobs slotted in between by distance; no map point → last, as added; unticked left out (' + seq.join(' → ') + ')', seq);
  const seq2 = G.order(list, { lat: 35, lng: -90 + 12 / 69 }).map(x => x.k);
  ok(seq2[0] === 'A' && seq2.indexOf('f2') < seq2.indexOf('B') && seq2[seq2.length - 1] === 'n1', 'from where the phone is: the appointments still in time order', seq2);
  const three = [st('S1', 'job', 1), st('S2', 'job', 2), st('S3', 'job', 3)];
  const g = G.mapLinks(three, null, false), a = G.mapLinks(three, { lat: 35.1, lng: -90.1 }, true);
  ok(g.length === 1 && /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=S1%20Demo%20St&destination=S3%20Demo%20St&waypoints=S2%20Demo%20St&travelmode=driving$/.test(g[0]), 'Google Maps: origin = the first stop (no location), destination = the last, the rest as waypoints', g);
  ok(a.length === 1 && a[0] === 'https://maps.apple.com/?saddr=35.1%2C-90.1&daddr=S1%20Demo%20St+to:S2%20Demo%20St+to:S3%20Demo%20St&dirflg=d', 'Apple Maps: from where I am, daddr with +to: between the stops', a);
  const many = []; for (let i = 0; i < 12; i++) many.push(st('M' + i, 'job', i));
  const legs = G.mapLinks(many, null, false);
  ok(legs.length === 2 && /destination=M8%20/.test(legs[0]) && /origin=M8%20/.test(legs[1]) && /destination=M11%20/.test(legs[1]), '12 stops → 2 legs (9 points each at most), the second starts where the first ended', legs);
  const nol = G.mapLinks([st('Z', 'job', null, null, { addr: '' }), st('Y', 'job', 2)], null, true);
  ok(nol.length === 1 && !/Z/.test(nol[0]), 'a stop with no address and no map point is left out of the link', nol);
}

/* ── B / C. the browser ── */
if (want('B') || want('C')) {
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADMIN = byId('u-nick'), ANAME = ACCOUNTS[ADMIN].name, PMX = byId('u-pm'), PMNAME = ACCOUNTS[PMX].name;
const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'maxTouchPoints', 5);
  d(Navigator.prototype, 'standalone', true); })()`;
const LOADS = `(() => { if (window.top !== window) return; try { sessionStorage.setItem('__loads', String(+(sessionStorage.getItem('__loads') || 0) + 1)); const h = JSON.parse(sessionStorage.getItem('__hrefs') || '[]'); h.push(location.href); sessionStorage.setItem('__hrefs', JSON.stringify(h)); } catch (e) {} })()`;
const loads = async A => { for (let i = 0; i < 40; i++) { const n = await A.ev(() => document.readyState !== 'loading' ? +sessionStorage.getItem('__loads') || 0 : -1).catch(() => -1); if (n >= 0) return n; await sleep(250); } return -1; };
const hide = A => A.ev(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
const show = A => A.ev(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });

if (want('B')) {
  console.log('B. an old build in an iPhone home-screen app resumes');
  resetCloud();
  cset('users', [{ id: 'u1', name: ANAME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: PMNAME, email: PMX, role: 'Project Manager', active: true }]);
  cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', address: '100 Sample St', status: 'active', pm: PMNAME }]);
  let VER = '';
  const A = await computer('stale-b', { build, mobile: true, init: [IPHONE, LOADS] }); const p = A.page();
  await A.ctx.route(/\/version\.txt(\?|$)/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER + '\n' }) : r.fallback());
  await signIn(A, PMX, 40000);
  for (let i = 0; i < 20; i++) { await A.ev(() => { window.__qaMark = 1; }).catch(() => {}); await sleep(2500); if (await A.ev(() => window.__qaMark === 1 && !!window._gcBootWatch && !!window._gcDriveMode).catch(() => false)) break; }
  const t = Date.now(); while (Date.now() - t < 40000 && await A.ev(() => Date.now() - performance.timeOrigin < 33000).catch(() => true)) await sleep(500);
  const n0 = await loads(A);
  await p.keyboard.press('Shift').catch(() => {});
  VER = '33.999-2026-12-31-r99z';
  await hide(A); await sleep(1200);
  ok((await loads(A)) === n0, 'in the background: nothing happens');
  const tShow = Date.now(); await show(A);
  let n = n0; while (Date.now() - tShow < 25000 && n === n0) { await sleep(250); n = await loads(A); }
  const hrefs = await A.ev(() => JSON.parse(sessionStorage.getItem('__hrefs') || '[]')).catch(() => []);
  ok(n === n0 + 1 && /[?&]gcv=33\.999-2026-12-31-r99z/.test(hrefs[hrefs.length - 1] || ''), 'back at the front: /version.txt is newer → it reloaded by itself, to ?gcv=<the live build> (' + (Date.now() - tShow) + ' ms)', { n, n0, last: hrefs.slice(-2) });
  await waitFor(A, () => !!window._gcDriveMode, null, 30000);
  ok(!/gcv=/.test(await A.ev(() => location.href)), 'the ?gcv= mark is taken off the address after the load', await A.ev(() => location.href));
  /* the same (old) page came back — the update ran once for this live build: the bar, no second reload */
  await A.ev(() => window._gcBootWatch.check()).catch(() => {});
  await hide(A); await sleep(800); await show(A); await sleep(9000);
  const st = await A.ev(() => ({ bar: !!document.getElementById('gc-bw-update'), once: (window._gcBootWatch.state().boot.old || {}).once, healFor: localStorage.getItem('gc_bw_heal_for') })).catch(e => ({ e: String(e) }));
  ok((await loads(A)) === n0 + 1, 'still old after that one update: no second reload (no loop)', st);
  ok(st.healFor === '33.999-2026-12-31-r99z' && (st.bar || st.once), 'instead: the "A newer version is ready — Tap to update" bar (one automatic update per live build)', st);
  ok(A.dialogs.length === 0 && !A.errs.length, 'no dialog, no page error', [A.dialogs, A.errs.slice(0, 3)]);
  await A.close();
}

if (want('C')) {
  console.log('C. the admin\'s phone: Drive mode, Next stop, the Route (big data)');
  /* the clock: the coming Thursday (or today, if it is Thursday) at 2 PM in Memphis; time still moves */
  const CLOCK = `(() => { const R = Date, now = R.now(); const d = new R(now); let add = (4 - d.getDay() + 7) % 7; const t = new R(d.getFullYear(), d.getMonth(), d.getDate() + add, 14, 0, 0).getTime(); const off = t - now;
    class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC; window.Date = F; })()`;
  const local = (add, h, m) => { const R = new Date(); const a = (4 - R.getDay() + 7) % 7; const d = new Date(R.getFullYear(), R.getMonth(), R.getDate() + a + add, h || 0, m || 0); return d; };
  const ymdD = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const THU = ymdD(local(0)), FRI = ymdD(local(1)), SAT = ymdD(local(2)), SUN = ymdD(local(3)), MON = ymdD(local(4)), WED = ymdD(local(-1));
  resetCloud();
  const P = [], L = [], S = [], SA = [];
  for (let i = 0; i < 450; i++) P.push({ id: 'P' + i, po: 'PO-' + (7000 + i), name: 'Demo Job ' + i, client: 'Sample Customer ' + i, clientPhone: '90155520' + String(i % 100).padStart(2, '0'), address: (100 + i) + ' Demo St', pm: i % 3 ? PMNAME : 'Other Demo PM', status: i % 4 ? 'Active' : 'Complete', geoLat: 35.1 + (i % 50) / 500, geoLng: -90 + (i % 50) / 500 });
  /* the admin's own active jobs: one with an inspection today, one with punch open, one with no map point */
  P.push({ id: 'MJ1', name: 'My Job Inspect', client: 'Made-up Owner A', address: '1 Alpha Rd', pm: ANAME, status: 'Active', inspectionDate: THU, geoLat: 35.20, geoLng: -89.90 });
  P.push({ id: 'MJ2', name: 'My Job Punch', client: 'Made-up Owner B', address: '2 Beta Rd', pm: ANAME, status: 'In progress', punch: [{ id: 'x', title: 'Touch up', done: false }], geoLat: 35.10, geoLng: -90.00 });
  P.push({ id: 'MJ3', name: 'My Job Nomap', client: 'Made-up Owner C', address: '3 Gamma Rd', pm: ANAME, status: 'Active' });
  P.push({ id: 'MJ4', name: 'My Job Done', client: 'Made-up Owner D', address: '4 Delta Rd', pm: ANAME, status: 'Complete', geoLat: 35.3, geoLng: -89.8 });
  P.push({ id: 'OJ1', name: 'Other Persons Job', client: 'Made-up Owner E', clientPhone: '9015559999', address: '9 Other Rd', pm: PMNAME, status: 'Active', geoLat: 35.15, geoLng: -89.95 });
  for (let i = 0; i < 400; i++) L.push({ id: 'L' + i, client: 'Lead Person ' + i, phone: '90155501' + String(i % 100).padStart(2, '0'), address: i + ' Lead Rd', stage: i % 5 ? 'New' : 'Contacted', pm: i % 2 ? PMNAME : '', createdAt: new Date(Date.now() - (i % 60) * 864e5).toISOString() });
  for (let i = 0; i < 300; i++) S.push({ id: 'BG' + i, date: ymdD(local((i % 30) - 15)), time: (8 + i % 9) + ':00 AM', title: 'Background visit ' + i, pid: 'P' + (i % 450), assignee: PMNAME, type: 'appointment' });
  /* today: another person's estimate at 4 PM (future) — never mine; my own at 9 AM (passed) */
  S.push({ id: 'OTHER4', date: THU, time: '4:00 PM', title: 'Estimate — Made-up Owner E', pid: 'OJ1', assignee: PMNAME, type: 'appointment', apptKind: 'Estimate' });
  S.push({ id: 'MINE9', date: THU, time: '9:00 AM', title: 'Site visit — Made-up Owner B', pid: 'MJ2', assignee: ANAME, type: 'appointment' });
  S.push({ id: 'MINESAT', date: SAT, time: '10:00 AM', title: 'Walkthrough — Made-up Owner A', pid: 'MJ1', assignee: ANAME, type: 'appointment' });
  for (let i = 0; i < 20; i++) SA.push({ invId: 'SI' + i, id: 'SI' + i, pid: 'P' + i, sub: 'Made-up Sub ' + i, amt: 100 + i, pmName: ANAME, status: 'pending_pm', createdAt: Date.now() - 864e5 });
  cset('projects', P); cset('leads', L); cset('schedule', S); cset('gc_sub_approvals', SA); cset('invs', []); cset('customers', []); cset('expenses', []);
  cset('users', [{ id: 'u1', name: ANAME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: PMNAME, email: PMX, role: 'Project Manager', active: true }, { id: 'u3', name: 'Other Demo PM', role: 'Project Manager', active: true }]);
  const A = await computer('stale-c', { build, mobile: true, init: [IPHONE, CLOCK] }); const p = A.page();
  await signIn(A, ADMIN, 40000);
  await waitFor(A, () => !!window._gcDriveMode && !!window._gcFieldSimple && !!document.querySelector('#_gcJobPick .fh-wrap') && !!document.querySelector('#gc-fh-tabs'), null, 120000);
  await waitFor(A, n => (window._crm.projects || []).length >= n && (window._crm.schedule || []).length >= 300, 450, 120000);
  await sleep(8000);
  const home = () => A.ev(() => { const d = document.querySelector('#_gcJobPick .gc-fs-drive'); return d ? { off: d.classList.contains('gc-drv-off'), k: [...d.querySelectorAll('[data-fs-dr]')].map(b => b.getAttribute('data-fs-dr')), hide: !!d.querySelector('[data-fs-dr="hide"]'), txt: d.innerText.replace(/\s+/g, ' ') } : null; });
  const h0 = await home();
  ok(h0 && h0.off && h0.k.join() === 'todo,leads' && !await A.ev(() => window._gcDriveMode.on()), 'Drive mode is OFF by default: no 🚗 tiles; ☑ To-dos and 🧲 Leads stay on Home as two small rows', h0);
  ok(await A.ev(() => !!document.querySelector('#gc-fh-tabs [data-t="appr"]')), '✅ Approvals is in the bottom bar (reachable with Drive mode off)');
  await A.ev(() => document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="leads"]').click()); await sleep(800);
  ok(await A.ev(() => document.querySelectorAll('#gc-fs-sh[data-fs-leads] [data-fs-ld]').length >= 1), 'Drive mode off: 🧲 Leads still opens the phone list');
  await A.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove())); await sleep(400);
  await A.ev(() => document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="todo"]').click()); await sleep(800);
  ok(await A.ev(() => !!document.querySelector('#gc-fs-sh[data-fs-todo]')), 'Drive mode off: ☑ To-dos still opens');
  await A.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove())); await sleep(400);
  await p.screenshot({ path: SHOTS + 'staleapp_home_drive_off.png' });

  /* 📅 My Schedule: the switch at the top of the day */
  const schedIds0 = await A.ev(d => window._gcPmField.mine(d[0], d[1], false).length, [THU, MON]);
  const schedLen0 = await A.ev(() => (window._crm.schedule || []).length);
  await A.ev(() => window._gcPmField.open({ reset: true })); await sleep(900);
  const sw = await A.ev(() => { const s = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"] [data-gc-drive-sw]'); if (!s) return null; const day = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"] .gc-pmf-day'); return { txt: s.innerText.replace(/\s+/g, ' '), before: !!(day && (s.compareDocumentPosition(day) & 4)) }; });
  ok(sw && /Drive mode/.test(sw.txt) && /Off/.test(sw.txt) && sw.before, '📅 My Schedule: "🚗 Drive mode Off" at the top of the day\'s schedule', sw);
  await A.ev(() => document.querySelector('[data-gc-drive-sw] [data-gc-drive="toggle"]').click()); await sleep(1200);
  const on1 = await A.ev(() => ({ on: window._gcDriveMode.on(), sw: (document.querySelector('[data-gc-drive-sw]') || {}).innerText || '', route: !!document.getElementById('gc-route') }));
  ok(on1.on && /On/.test(on1.sw) && on1.route, 'tap → On, and the 🗺 Route opens', on1);
  await sleep(1500);
  const key = await A.ev(() => window._gcDriveMode._t.key());
  const cloudDoc = () => { const v = cget(key); try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return null; } };
  ok(cloudDoc() && cloudDoc().drive === true && /^gc_drive_prefs_/.test(key) && !/[A-Z]/.test(key), 'saved for this person in the cloud (gc_kv ' + key.replace(/_[^_]+$/, '_…') + ')', cloudDoc());

  /* the Route: day tabs (Thursday → Thu · Fri · Sat (something on it) · Mon; + weekend → Sun) */
  const tabs = () => A.ev(() => [...document.querySelectorAll('#gc-route .tabs [data-r-day]')].map(b => b.getAttribute('data-r-day')));
  const tb = await tabs();
  ok(tb.join() === [THU, FRI, SAT, MON].join(), 'day tabs on a Thursday: Today · Fri · Sat (my walkthrough is on it) · next Mon — no Sun', tb);
  await A.ev(() => document.querySelector('#gc-route [data-r-wknd]').click()); await sleep(300);
  ok((await tabs()).join() === [THU, FRI, SAT, SUN, MON].join(), '+ weekend → Sun too', await tabs());
  const rows = () => A.ev(() => [...document.querySelectorAll('#gc-route .st')].map(r => ({ k: r.getAttribute('data-r-k'), on: r.querySelector('input').checked, t: r.innerText.replace(/\s+/g, ' ') })));
  const r0 = await rows();
  ok(!r0.some(r => /OTHER4|OJ1/.test(r.k)), 'never another person\'s appointment or job in my route', r0.map(r => r.k));
  ok(r0.some(r => r.k === 'a:MINE9' && r.on && /passed/.test(r.t)), 'my own appointment today: in the list, ticked, marked passed (9 AM, now 2 PM)', r0.find(r => r.k === 'a:MINE9'));
  const sug = r0.filter(r => !r.on).map(r => r.k);
  ok(sug[0] === 'j:MJ1' && /Inspection due/.test((r0.find(r => r.k === 'j:MJ1') || {}).t) && sug.includes('j:MJ3') && !sug.includes('j:MJ4') && !sug.includes('j:MJ2'), 'suggested today: my active jobs, unticked, with a reason — "Inspection due" first; not my finished job; not the job my own appointment is already at', r0.filter(r => !r.on).map(r => r.k + ' ' + r.t.slice(0, 60)));
  ok(/no map location/.test(r0.find(r => r.k === 'j:MJ3').t), 'a job with no map point: "📍 no map location"');
  await p.screenshot({ path: SHOTS + 'staleapp_route_week_tabs.png' });

  /* Next stop / Call (Home): never another person's 4 PM estimate, never my passed 9 AM */
  await A.ev(() => document.querySelector('#gc-route [data-r-x]').click()); await sleep(1200);
  const h1 = await home();
  ok(h1 && !h1.off && h1.hide && ['next', 'call', 'voice', 'appr', 'todo', 'leads', 'route'].every(k => h1.k.includes(k)), 'Drive mode on: Home shows the tiles (Next stop · Call · Voice note · Approvals · To-dos · Leads · 🗺 Today\'s route) with ✕ Hide', h1);
  ok(/No more stops today — Plan tomorrow/.test(h1.txt) && !/Made-up Owner E|Made-up Owner B|9:00 AM|4:00 PM/.test(h1.txt), 'Next stop: not the other person\'s 4 PM, not my passed 9 AM → "No more stops today — Plan tomorrow ›"; Call names nobody', h1.txt);
  const ns = await A.ev(() => window._gcFieldSimple.nextStop());
  ok(ns === null, 'nextStop() = nothing (the same for the 📞 Call tile)', ns);
  await A.ev(() => document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="next"]').click()); await sleep(800);
  ok(await A.ev(d => (document.getElementById('gc-route') || {}).getAttribute && document.getElementById('gc-route').getAttribute('data-r-cur') === d, FRI), '"Plan tomorrow ›" opens the Route on the next day (Fri)');
  { const rf = await rows(); ok(/Punch open/.test((rf.find(r => r.k === 'j:MJ2') || {}).t) && /Active — last visit|Active/.test((rf.find(r => r.k === 'j:MJ3') || {}).t), 'Friday\'s suggestions: "Punch open", "Active — last visit …"', rf.filter(r => !r.on).map(r => r.k + ' ' + r.t.slice(0, 70))); }
  /* plan Friday: tick two suggested jobs; move one to Monday */
  const tick = k => A.ev(k => { const i = document.querySelector('#gc-route [data-r-on="' + k + '"]'); i.click(); }, k);
  await tick('j:MJ1'); await sleep(300); await tick('j:MJ2'); await sleep(300);
  const fr = await rows();
  ok(fr.filter(r => r.on).map(r => r.k).join() === 'j:MJ2,j:MJ1' || fr.filter(r => r.on).map(r => r.k).join() === 'j:MJ1,j:MJ2', 'Friday: the ticked jobs make the route, numbered', fr.filter(r => r.on));
  const goFri = await A.ev(() => [...document.querySelectorAll('#gc-route [data-r-go]')].map(a => a.getAttribute('href')));
  ok(goFri.length === 1 && /^https:\/\/maps\.apple\.com\/\?saddr=[^&]+&daddr=[^&]+&dirflg=d$/.test(goFri[0]) && /1%20Alpha%20Rd/.test(goFri[0]) && /2%20Beta%20Rd/.test(goFri[0]), '🧭 Start route on the planned day: Apple Maps on the iPhone, from the first stop (no location asked) to the next', goFri);
  await A.ev(m => { const s = document.querySelector('#gc-route [data-r-move="j:MJ2"]'); s.value = m; s.dispatchEvent(new Event('change', { bubbles: true })); }, MON); await sleep(500);
  const fr2 = await rows();
  ok(!fr2.some(r => r.k === 'j:MJ2' && r.on), '"Move to ▸ Mon": off Friday', fr2.map(r => r.k + (r.on ? '✓' : '')));
  await A.ev(m => document.querySelector('#gc-route [data-r-day="' + m + '"]').click(), MON); await sleep(400);
  ok((await rows()).some(r => r.k === 'j:MJ2' && r.on), '… and on Monday, ticked');
  await sleep(1500);
  const cd = cloudDoc();
  ok(cd && cd.days && cd.days[FRI] && cd.days[MON] && cd.days[FRI].stops.some(x => x.k === 'j:MJ1' && x.on) && cd.days[MON].stops.some(x => x.k === 'j:MJ2' && x.on), 'each planned day saved for this person in the cloud (Fri, Mon)', cd && Object.keys(cd.days || {}));
  /* nothing from the plan on My Schedule */
  ok(await A.ev(d => window._gcPmField.mine(d[0], d[1], false).length, [THU, MON]) === schedIds0 && await A.ev(() => (window._crm.schedule || []).length) === schedLen0, 'planning made no appointment: My Schedule shows nothing from the plan');
  /* 📅 Add to schedule: exactly one item, once */
  await A.ev(f => document.querySelector('#gc-route [data-r-day="' + f + '"]').click(), FRI); await sleep(400);
  await A.ev(() => document.querySelector('#gc-route [data-r-sched="j:MJ1"]').click()); await sleep(2500);
  const add1 = await A.ev(f => ({ n: (window._crm.schedule || []).filter(x => x.pid === 'MJ1' && String(x.date).slice(0, 10) === f && !x.deleted).length, row: (document.querySelector('#gc-route [data-r-k="j:MJ1"]') || {}).innerText || '', btn: !!document.querySelector('#gc-route [data-r-sched="j:MJ1"]') }), FRI);
  ok(add1.n === 1 && /On schedule/.test(add1.row) && !add1.btn, '📅 Add to schedule: exactly one appointment (My Schedule\'s own add), the stop now says "📅 On schedule"', add1);
  await A.ev(() => { const b = document.querySelector('#gc-route [data-r-sched="j:MJ1"]'); if (b) b.click(); }); await sleep(1500);
  ok(await A.ev(f => (window._crm.schedule || []).filter(x => x.pid === 'MJ1' && String(x.date).slice(0, 10) === f && !x.deleted).length, FRI) === 1, 'no second one (no button left to tap; the stop remembers it)');
  /* today's plan: Next stop follows it */
  await A.ev(t => document.querySelector('#gc-route [data-r-day="' + t + '"]').click(), THU); await sleep(400);
  await tick('j:MJ3'); await sleep(400);
  await A.ev(() => document.querySelector('#gc-route [data-r-x]').click()); await sleep(1200);
  const h2 = await home();
  ok(/My Job Nomap/.test(h2.txt), 'Next stop follows today\'s plan (the ticked job)', h2.txt.slice(0, 200));
  /* the setting follows the person: another phone */
  const B2 = await computer('stale-c2', { build, mobile: true, init: [IPHONE, CLOCK] });
  await signIn(B2, ADMIN, 40000);
  await waitFor(B2, () => !!window._gcDriveMode && !!document.querySelector('#_gcJobPick .gc-fs-drive'), null, 120000); await sleep(4000);
  const b2 = await B2.ev(() => ({ on: window._gcDriveMode.on(), tiles: [...document.querySelectorAll('#_gcJobPick .gc-fs-drive [data-fs-dr]')].map(b => b.getAttribute('data-fs-dr')) }));
  ok(b2.on && b2.tiles.includes('next'), 'another phone, same person: Drive mode is on there too (from the cloud)', b2);
  await B2.close();
  /* past days drop off */
  const pr = await A.ev(w => { const k = 'gc_drive_prefs_v1:' + window.__GC_AUTH__.email().toLowerCase(); const d = JSON.parse(localStorage.getItem(k)); d.days[w] = { stops: [{ k: 'j:MJ1', on: true }] }; localStorage.setItem(k, JSON.stringify(d)); window._gcDriveMode._t.reset(); return Object.keys(window._gcDriveMode._t.prefs().days); }, WED);
  ok(!pr.includes(WED) && pr.includes(FRI) && pr.includes(MON), 'a past day (yesterday) drops off; today and later stay', pr);
  /* render count: Home is not drawn again and again */
  const rc = await A.ev(async () => { const d = document.querySelector('#_gcJobPick .gc-fs-drive'); let n = 0; const mo = new MutationObserver(() => n++); mo.observe(d, { childList: true, subtree: true, characterData: true }); const p0 = window._gcFieldSimple.state().paints; await new Promise(r => setTimeout(r, 15000)); mo.disconnect(); return { rewrites: n, paints: window._gcFieldSimple.state().paints - p0 }; });
  ok(rc.rewrites <= 1 && rc.paints <= 15, 'Home with big data, 15 s untouched: the Drive mode box is not drawn again (' + rc.rewrites + ' rewrites, ' + rc.paints + ' paints)', rc);
  /* ✕ Hide; ☰ More → ⚙ Settings */
  await A.ev(() => document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="hide"]').click()); await sleep(1500);
  const h3 = await home();
  ok(h3 && h3.off && !(await A.ev(() => window._gcDriveMode.on())) && cloudDoc().drive === false, '✕ Hide: Drive mode off (saved), Home back to the two small rows', h3);
  await A.ev(() => document.querySelector('#gc-fh-tabs [data-t="more"],#gc-fh-tabs [data-ra-tab="more"]').click()); await sleep(1200);
  const mr = await A.ev(() => { const b = document.querySelector('.gc-fh-sheet[data-ra-more] [data-gc-drive="more"]'); return b ? { t: b.innerText.replace(/\s+/g, ' '), grp: (b.closest('[data-fs-grp]') || {}).getAttribute ? b.closest('[data-fs-grp]').getAttribute('data-fs-grp') : '' } : null; });
  ok(mr && /Drive mode on Home/.test(mr.t) && /Off/.test(mr.t) && mr.grp === 'settings', '☰ More → ⚙ Settings: "🚗 Drive mode on Home: Off"', mr);
  await A.ev(() => document.querySelector('.gc-fh-sheet[data-ra-more] [data-gc-drive="more"]').click()); await sleep(800);
  ok(await A.ev(() => window._gcDriveMode.on() && /On/.test(document.querySelector('[data-gc-drive="more"]').innerText)), 'tap → On');
  ok(A.dialogs.length === 0, 'no pop-ups', A.dialogs);
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3));
  await A.ev(() => document.querySelector('#gc-fh-tabs [data-t="home"],#gc-fh-tabs [data-ra-tab="home"]').click()); await sleep(1500);
  await p.screenshot({ path: SHOTS + 'staleapp_home_drive_on.png' });
  await A.ev(() => window._gcDriveMode.open()); await sleep(600);
  await A.ev(f => document.querySelector('#gc-route [data-r-day="' + f + '"]').click(), FRI); await sleep(500);
  await p.screenshot({ path: SHOTS + 'staleapp_route_friday.png' });
  await A.close();
}
}
console.log(`RESULT ${pass}/${pass + fail}  (${Math.round((Date.now() - T00) / 1000)} s)`);
process.exit(fail ? 1 : 0);
