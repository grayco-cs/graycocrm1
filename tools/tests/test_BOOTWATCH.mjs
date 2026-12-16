// test_BOOTWATCH.mjs <build-dir> [only] — patch BOOTWATCH in the CRM page (harness_N: made-up people and data, nothing leaves the
// machine). The bootwatch function is the REAL netlify/functions/bootwatch.js, run here, writing to the harness's in-memory
// gc_kv (the "cloud" mirror) — never to the live database.
//   1 phone, signed out: the sign-in screen is recorded (sent by a beacon when the page is left; no e-mail)
//   2 phone, a wrong password: the error text is recorded, the e-mail only as domain + hash, never the password; then the right
//     password: signed in → the signed-in e-mail is recorded (from the sign-in token)
//   3 old build (version.txt newer) served by a service worker: it updates by itself (AUTOUPD — no bar), once; UPDSAFE: 3b text left in a
//     box waits; 3c desk idle on the Dashboard updates; 3d the bid-portal sheet open waits (pill after 30 min, a person's Save goes, the
//     sheet's draft restored after the reload); 3e a file picker open waits; 3c desk
//     screen (while a person is using the phone it waits for the tap; 3b: nobody touching it, it updates by itself, once)
//     screen; the tap removes the old worker (never /crm-push-sw.js) and reloads EXACTLY once; no second banner / reload within
//     10 min; the CRM's own "Yes, update" bar (signed in, fresh page) goes through the same one update
//   4 desk, a normal signed-in open: the daily heartbeat (with the e-mail) and NOTHING else; the next open sends nothing
//   5 stuck: React never arrives → "no first screen in 20 s" sent, with the failed script and what was on screen
//   6 weak LTE phone (CPU ×4, ~6.8 MB at ~380 KB/s): signs in the moment the sign-in box shows → "Opening GrayCo Field…" with a
//     progress bar in between (never a blank page) → GrayCo Field opens; the load milestones (ttfb, dl, html, load, ready) are kept;
//     6b: so weak it is not ready 45 s after signing in → "Still loading — weak signal? Tap to retry" + a stuck report
//   7 cost: the early script on a phone with CPU ×4 (the page with / without it, and its own timing)
// Run: flock <browser.lock> node tools/tests/test_BOOTWATCH.mjs <abs build dir> [1,2,…]
import path from 'path'; import fs from 'fs'; import http from 'http'; import zlib from 'zlib'; import crypto from 'crypto';
import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, cloud } = H;
/* TIMING: the 26 MB page is still parsing after sign-in, so its first DOMContentLoaded landed after the reload counters were set up (3e saw nb=1);
   wait for the page to finish parsing after each sign-in */
const signIn = async (c, ...a) => { const r = await H.signIn(c, ...a); await H.waitFor(c, () => document.readyState !== 'loading', null, 120000); return r; };
const build = path.resolve(process.argv[2] || '.');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null; const want = n => !ONLY || ONLY.includes(String(n));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
/* the harness's made-up sign-in accounts (password "pw") */
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley'), PM = byId('u-sbiffle'), PM_LOCAL = PM.split('@')[0], PM_DOM = PM.split('@')[1];
const BAD_PW = 'Wr0ngPass!x7';

/* ── the real bootwatch function, its database = the harness's gc_kv mirror ── */
process.env.SUPABASE_URL = 'https://mirror.supabase.co'; process.env.SUPABASE_SERVICE_KEY = 'svc-mirror'; process.env.SUPABASE_ANON_KEY = 'anon-mirror';
process.env.SITE_ORIGIN = 'http://app.local';
const idOf = t => { const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(String(t || '').replace(/^Bearer\s+/i, '')); return m ? byId(m[1]) || '' : ''; };
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), h = init.headers || {}, m = init.method || 'GET';
  const res = (st, body, hd) => ({ ok: st >= 200 && st < 300, status: st, headers: { get: k => (hd || {})[k.toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (u.host !== 'mirror.supabase.co') throw new Error('test: no network (' + u.host + ')');
  if (u.pathname === '/auth/v1/user') { const e = idOf(h.Authorization); return e ? res(200, { email: e }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (h.apikey !== 'svc-mirror') return res(401, {});
    if (m === 'HEAD') return res(200, null, { 'content-range': '*/' + [...cloud.keys()].filter(k => k.startsWith('gc_bootrep_')).length });
    if (m === 'POST') { const r = JSON.parse(init.body); cset(r.key, r.value); return res(201, null); }
    const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); const v = cget(k);
    return res(200, v === undefined ? [] : [{ value: v, updated_at: new Date().toISOString() }]);
  }
  return res(404, {});
};
const FN = require(path.join(build, 'netlify/functions/bootwatch.js'));
const CAP = [];   /* every call the pages made to bootwatch */
async function runFn(method, headers, body){
  const r = await FN.handler({ httpMethod: method, headers, body, isBase64Encoded: false });
  let j = null; try { j = JSON.parse(r.body); } catch (e) {}
  CAP.push({ at: Date.now(), headers, body, status: r.statusCode, j, json: (() => { try { return JSON.parse(body); } catch (e) { return null; } })() });
  return r;
}
let VER = '', BLOCK_REACT = false;
/* every new page: bootwatch → the real function; version.txt → VER when set; React → blocked when BLOCK_REACT */
async function bwRoute(route){
  const rq = route.request(); const r = await runFn(rq.method(), rq.headers(), rq.postData() || '');
  return route.fulfill({ status: r.statusCode, headers: r.headers, body: r.body });
}
const W0 = await computer('warm', { build }); const CtxP = Object.getPrototypeOf(W0.ctx); await W0.close();
const newPage0 = CtxP.newPage;
CtxP.newPage = async function(){
  await this.route(/\/\.netlify\/functions\/bootwatch(\?|$)/, bwRoute);
  await this.route(/\/version\.txt(\?|$)/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER + '\n' }) : r.fallback());
  await this.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/react/, r => BLOCK_REACT ? r.abort('connectionfailed') : r.fallback());
  return newPage0.apply(this, arguments);
};
const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'maxTouchPoints', 5);
  d(Navigator.prototype, 'standalone', true); })()`;
/* an old service worker serving the page + the phone-notifications one */
const OLDSW = `(() => { const log = k => { try { const a = JSON.parse(sessionStorage.getItem('__unreg') || '[]'); a.push(k); sessionStorage.setItem('__unreg', JSON.stringify(a)); } catch (e) {} };
  const reg = u => ({ active: { scriptURL: location.origin + u }, unregister: () => { log(u); return Promise.resolve(true); } });
  const sw = { controller: { scriptURL: location.origin + '/sw-old.js' }, getRegistrations: () => Promise.resolve([reg('/sw-old.js'), reg('/crm-push-sw.js')]), getRegistration: () => Promise.resolve(undefined),
    register: () => Promise.resolve(reg('/crm-push-sw.js')), ready: new Promise(() => {}), addEventListener(){} };
  try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => sw, configurable: true }); } catch (e) {} })()`;
const fnv = t => { let h1 = 0x811c9dc5, h2 = 0x1b873593; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822507) >>> 0; } return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0').slice(-4); };
const dev = A => A.ev(() => localStorage.getItem('gc_adm_device_id'));
const rowOf = d => cget('gc_bootrep_' + d);
const capsFor = d => CAP.filter(c => c.json && c.json.dev === d);
async function until(fn, ms){ const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(250); } return fn(); }
/* the person leaves: the phone app goes to the background (visibilitychange → hidden), then the page is closed (pagehide).
   (A real navigation away is not used: requests a page makes while it unloads never reach the test's request handler.) */
const leave = A => A.ev(() => { try { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); } catch (e) {}
  document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })); }).catch(() => {});
const T00 = Date.now();
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Estimator', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', address: '100 Sample St', status: 'active', pm: 'Demo Estimator', createdAt: new Date().toISOString() }]);

if (want(1)) {
  console.log('1 · a phone, signed out: the sign-in screen is recorded');
  const A = await computer('phone1', { build, mobile: true, init: [IPHONE] });
  ok(!!(await waitFor(A, () => { const g = document.getElementById('gc-auth-email'); return g && g.getClientRects().length; }, null, 30000)), 'the sign-in screen shows');
  const d = await dev(A); await sleep(2500);
  ok(capsFor(d).length === 0, 'nothing is sent while the sign-in screen just sits there', capsFor(d).map(x => x.json.boot));
  await leave(A);
  const c = await until(() => capsFor(d)[0], 8000);
  ok(c && c.status === 200 && !c.headers.authorization, 'leaving the sign-in screen without getting in: one beacon, no sign-in token', c && { st: c.status, j: c.j });
  const v = rowOf(d), b = v && v.boots && v.boots[0];
  ok(b && b.m.gate > 0 && b.m.html > 0 && b.p && b.p.gate && b.kind === 'phone' && b.sa === true && !v.email, 'gc_bootrep_<device>: the sign-in screen (gate), page read, a phone, the home-screen app, no e-mail', b);
  ok(b && /33\.\d+-/.test(b.build) && b.on === undefined, 'the build and online are recorded', b && { build: b.build, on: b.on });
  await A.close();
}

if (want(2)) {
  console.log('2 · a phone, a wrong password, then the right one');
  const A = await computer('phone2', { build, mobile: true, init: [IPHONE] }); const p = A.page();
  await p.waitForSelector('#gc-auth-email', { timeout: 30000 }); const d = await dev(A);
  await p.fill('#gc-auth-email', PM); await p.fill('#gc-auth-password', BAD_PW); await p.click('#gc-auth-submit');
  const c = await until(() => capsFor(d).find(x => x.json.boot.m && x.json.boot.m.err), 12000);
  ok(!!c, 'the failed sign-in is sent at once (no need to leave the page)', capsFor(d).map(x => x.json.boot.m));
  const raw = CAP.map(x => x.body).join('\n');
  ok(!raw.includes(BAD_PW) && !raw.includes('Wr0ng') && !raw.includes(PM_LOCAL), 'the password and the e-mail address are in no request');
  const b = ((rowOf(d) || {}).boots || [])[0], si = b && b.si && b.si[0];
  ok(si && si.dom === PM_DOM && si.h === fnv(PM) && /do not match/.test(si.err || '') && /do not match/.test(b.m.errV || ''), 'stored: the e-mail domain + its hash, the error text the person saw', b);
  ok(b && b.p.signin && !JSON.stringify(rowOf(d)).includes(BAD_PW), 'marked as a failed sign-in; the password is not stored');
  await p.fill('#gc-auth-password', 'pw'); await p.click('#gc-auth-submit');
  const okd = await until(() => { const v = rowOf(d); return v && v.email === PM && v; }, 60000);
  ok(!!okd, 'signed in: the device\'s signed-in e-mail is recorded (from the sign-in token, checked)', rowOf(d) && { email: !!rowOf(d).email, boots: rowOf(d).boots.map(x => x.m) });
  if (!okd) console.log('    page now: ' + JSON.stringify(await A.ev(() => ({ url: location.href, bw: window._gcBootWatch && window._gcBootWatch.state(), ls: { last: localStorage.getItem('gc_bw_last'), hb: localStorage.getItem('gc_bw_hb'), pend: !!localStorage.getItem('gc_bw_pend') }, gate: !!document.getElementById('gc-auth-email'), field: document.documentElement.className })).catch(e => String(e))).slice(0, 1500));
  const withTok = capsFor(d).filter(x => x.headers.authorization);
  ok(withTok.length >= 1 && withTok.every(x => !x.body.includes(PM_LOCAL)), 'the signed-in send carries the token (the body never the e-mail)');
  const bs = (rowOf(d) || { boots: [] }).boots, first = bs.find(x => x.si && x.si.length);
  ok(first && first.si.some(x => x.err) && bs.some(x => x.m && x.m.signed >= 0 && x.m.paint > 0 && /field/.test(x.m.paintV || '')), 'the failed try, then an open that is signed in with GrayCo Field on screen', bs.map(x => ({ m: x.m, si: x.si })));
  ok(capsFor(d).every(x => x.status === 200), 'no send was refused by the rate limit (the page keeps to it)', capsFor(d).map(x => x.status));
  await A.close();
}

if (want(3)) {
  /* AUTOUPD (owner 11/19: "automatic update as soon as the CRM updates, and don't have the blue update button"): an old copy
     updates by itself — never a "Tap to update" / "Yes, update" bar; a 2-second "Updating…" note; once (never a loop) */
  console.log('3 · an old build served by a service worker: it updates by itself — no bar, exactly one reload');
  VER = '33.999-2026-12-31-r99z';
  const BARS = () => !!(document.getElementById('gc-bw-update') || document.getElementById('gc-update-bar'));
  /* (each page load is counted by the page itself: the update now runs from the stale gate's first look, often BEFORE the first
     page's DOMContentLoaded — a listener added after computer() returned missed that reload) */
  const LOADS = `(() => { if (window.top !== window) return; try { sessionStorage.setItem('__loads', String(+(sessionStorage.getItem('__loads') || 0) + 1)); } catch (e) {} })()`;
  const A = await computer('phone3', { build, mobile: true, init: [IPHONE, OLDSW, LOADS] }); const p = A.page();
  let navs = 0; const n0 = 0; const loads = async () => { const n = await A.ev(() => +sessionStorage.getItem('__loads') || 0).catch(() => 0); if (n) navs = n - 1; return navs; };
  let bars = false, toast = false; const t0 = Date.now();
  while (Date.now() - t0 < 15000) { await sleep(250); const v = await A.ev(() => ({ b: !!(document.getElementById('gc-bw-update') || document.getElementById('gc-update-bar')), t: !!document.getElementById('gc-bw-updating') })).catch(() => ({})); if (v.b) bars = true; if (v.t) toast = true; }
  await loads();
  ok(!bars, 'no "Tap to update" / "Yes, update" bar at any moment');
  ok(toast, 'an "Updating…" note shows just before the reload');
  const st = await A.ev(() => ({ unreg: JSON.parse(sessionStorage.getItem('__unreg') || '[]'), heal: +localStorage.getItem('gc_bw_heal_at') || 0 })).catch(() => ({}));
  ok(navs - n0 === 1 && st.heal > 0, 'it updated by itself: exactly one reload', { navs: navs - n0, st });
  ok(st.unreg && st.unreg.includes('/sw-old.js') && !st.unreg.includes('/crm-push-sw.js'), 'the old service worker is removed; the phone-notifications one is kept', st.unreg);
  await sleep(10000); await loads();
  ok(navs - n0 === 1 && !(await A.ev(BARS).catch(() => true)), 'still old after the update (the server is "newer" for good here): no second reload, no bar (never a loop)', { navs: navs - n0 });
  const d = await dev(A);
  const sent = await until(() => ((rowOf(d) || {}).boots || []).find(x => x.old && x.old.afterUpdate), 40000);
  ok(!!sent && rowOf(d).boots.some(x => x.heal >= 0), 'both opens reach the report (the update, and "still old after the update")', rowOf(d) && rowOf(d).boots.map(x => ({ old: x.old, heal: x.heal })));
  await A.close();

  /* UPDSAFE (owner 11/20: "it timed away from that screen so I have to redo it"): the update never reloads while anything can be
     lost. The waits are shortened here through _gcBootWatch.updCfg (2 min of no taps / keys → a few seconds). */
  const FAST = cfg => `(() => { const go = () => { if (window._gcBootWatch && window._gcBootWatch.updCfg) Object.assign(window._gcBootWatch.updCfg, ${JSON.stringify(cfg)}); else setTimeout(go, 50); }; go(); })()`;
  const RL3 = `(() => { try { const L = window.location, r = L.reload.bind(L); Object.defineProperty(L, 'reload', { configurable: true, value: function(){ try { const a = JSON.parse(sessionStorage.getItem('__rl3') || '[]'); a.push({ t: Date.now(), ae: (document.activeElement || {}).id || (document.activeElement || {}).tagName, why: window._gcBootWatch && window._gcBootWatch.upd() }); sessionStorage.setItem('__rl3', JSON.stringify(a)); } catch (e) {} return r(); } }); } catch (e) {} })()`;
  const why = A => A.ev(() => window._gcBootWatch && window._gcBootWatch.upd()).catch(e => 'ev: ' + e);

  /* 3b · someone typed in a box and left text in it: no reload — not while typing, not after the box is left; once the box is empty
     (saved / cleared) and the phone is idle, it updates */
  {
    const TYPE = `(() => { const SI = setInterval.bind(window), CI = clearInterval.bind(window); addEventListener('DOMContentLoaded', () => { if (sessionStorage.getItem('__typed')) return; const t = document.createElement('textarea'); t.id = 'qa-box'; t.setAttribute('data-gc-keep', '1'); t.style.cssText = 'position:fixed;top:120px;left:10px;z-index:2147483647;width:200px;height:60px'; document.body.appendChild(t); t.focus(); let n = 0; const iv = SI(() => { t.focus(); t.value += 'x'; t.dispatchEvent(new Event('input', { bubbles: true })); if (++n >= 16) { CI(iv); sessionStorage.setItem('__typed', '1'); t.blur(); } }, 500); }); })()`;   /* (the page's own timers can be held: the browser's own) */
    VER = '';   /* the new version comes out once the typing has begun */
    const C = await computer('phone3b', { build, mobile: true, init: [IPHONE, OLDSW, TYPE, RL3, FAST({ act: 3000, idle: 3000, tick: 500 })] }); const pc = C.page();
    let nc = 0; pc.on('domcontentloaded', () => { nc++; });
    const c0 = nc;
    await sleep(1200); VER = '33.999-2026-12-31-r99z'; await C.ev(() => window._gcBootWatch.check()).catch(() => {});
    await sleep(5000);
    ok(nc - c0 === 0, '3b: while the box is being typed in, no reload', { navs: nc - c0 });
    await sleep(14000);
    const w3b = await why(C);
    ok(nc - c0 === 0 && /text in|editing|a form is open/.test(w3b), '3b: the box was left WITH text in it: still no reload (it waits: ' + w3b + ')', { navs: nc - c0, w3b });
    await C.ev(() => { const t = document.getElementById('qa-box'); if (t) t.value = ''; });
    const tc = Date.now(); while (Date.now() - tc < 20000 && nc - c0 < 1) await sleep(300);
    ok(nc - c0 === 1, '3b: the box emptied, nothing else open, idle: it updated by itself (one reload)', { navs: nc - c0, why: await why(C) });
    console.log('    3b reload calls: ' + JSON.stringify(await C.ev(() => JSON.parse(sessionStorage.getItem('__rl3') || '[]')).catch(() => [])).slice(0, 800));
    await C.close();
  }

  /* 3c · signed in on a desk, a fresh page from the network while the server has a newer build: no "Yes, update" bar — it waits
     until nobody has touched it for a while (shortened here), then updates by itself, once */
  {
    VER = '';   /* the server's build moves on while the desk is signed in and working (the 60-second look / focus / back from the background) */
    const B = await computer('desk3', { build, init: [RL3, FAST({ act: 4000, idle: 4000, tick: 500 })] }); const pb = B.page();
    await signIn(B, ADMIN, 30000); await sleep(3000);
    let nb = 0, sawBar = false; pb.on('domcontentloaded', () => { nb++; });
    VER = '33.999-2026-12-31-r99z'; await B.ev(() => window._gcBootWatch && window._gcBootWatch.check && window._gcBootWatch.check()).catch(() => {});
    const w0 = await why(B);
    const tb = Date.now(); while (Date.now() - tb < 30000 && nb < 1) { await sleep(300); if (await B.ev(() => !!(document.getElementById('gc-update-bar') || document.getElementById('gc-bw-update'))).catch(() => false)) sawBar = true; }
    const wEnd = nb ? '' : await why(B);
    await sleep(6000);
    ok(!sawBar, '3c desk: no "Yes, update / Not now" bar');
    ok(nb === 1, '3c desk: idle on the Dashboard, it updated by itself, one reload', { nb, w0, wEnd });
    await B.close();
  }

  /* 3d · the owner's case: the 📢 Put on bid portal sheet is open, half filled, while a new version comes out. No reload while it is
     open (idle or not); after 30 min of waiting a small white "New version ready — tap to update" pill (not a popup); his own Save
     still goes through the stale gate; the sheet keeps a draft. Closed + idle → it updates; the reopened sheet is restored. */
  {
    VER = '';
    const B = await computer('desk3d', { build, init: [RL3, FAST({ act: 3000, idle: 3000, tick: 500 })] }); const pb = B.page();
    await signIn(B, ADMIN, 30000); await sleep(2500);
    /* (a loaded test machine: the CRM can still be starting, or the sign-in's own reload still coming — wait for a page that stays) */
    for (let i = 0; i < 20; i++) { await waitFor(B, () => window._gcBidPost && window._crm, null, 30000); await B.ev(() => { window.__qaMark = 1; }).catch(() => {}); await sleep(2500); if (await B.ev(() => window.__qaMark === 1 && !!window._gcBidPost).catch(() => false)) break; }
    let nb = 0; pb.on('domcontentloaded', () => { nb++; });
    await B.ev(() => window._gcBidPost.open({ pid: 'P1' }));
    ok(!!(await waitFor(B, () => document.querySelector('#gcbp-modal #gcbp-title'), null, 15000)), '3d: the bid-portal sheet is open');
    const title0 = await B.ev(() => document.getElementById('gcbp-title').value);
    await pb.fill('#gcbp-title', 'QA Bid Draft Title'); await pb.fill('#gcbp-scope', 'QA scope: repaint 2,500 SF');
    await pb.click('#gcbp-modal [data-bp="trade"][data-t="Paint"]');
    VER = '33.999-2026-12-31-r99z'; await B.ev(async () => { await window._gcBootWatch.check(); if (window._gcStaleGate && window._gcStaleGate.check) await window._gcStaleGate.check(); });   /* (the stale gate looks on focus / every 2 min; it reuses BOOTWATCH's fresh answer) */
    await sleep(14000);
    const w1 = await why(B);
    ok(nb === 0 && /^open: /.test(w1), '3d: sheet open + a new version: no reload, even idle (' + w1 + ')', { nb, w1 });
    ok(!(await B.ev(() => !!document.getElementById('gc-upd-pill'))), '3d: no pill before 30 min of waiting');
    const draft = await B.ev(() => JSON.parse(sessionStorage.getItem('gc_sheetdraft_bidpost_p:P1') || 'null'));
    ok(draft && draft.d.f['gcbp-title'] === 'QA Bid Draft Title' && draft.d.trades.includes('Paint'), '3d: the sheet keeps a draft in session storage as it is filled', draft);
    const gate = await B.ev(async () => { const G = window._gcStaleGate, f = () => 'sent'; const st = G.state(); G._person(); const a = await Promise.resolve(G._gate(f, null, ['schedule', []])).catch(e => 'held'); const j = await Promise.resolve(G._gate(f, null, ['projects', []])).catch(e => 'held'); G._person(0); const b = await Promise.resolve(G._gate(f, null, ['schedule', []])).catch(e => 'held'); return { st, a, b, j }; });   /* CTRFIX2: the job list itself is never sent from an old copy */
    ok(gate.st === 'stale' && gate.a === 'sent' && gate.b === 'held' && gate.j === 'held', '3d: while the update waits, a person\'s own Save goes (the job list never: CTRFIX2); a background write from this old copy is held (STALEGATE)', gate);
    await B.ev(() => Object.assign(window._gcBootWatch.updCfg, { pill: 1000 }));
    const pill = await waitFor(B, () => { const p = document.getElementById('gc-upd-pill'); return p && p.getClientRects().length ? { t: p.textContent, bg: getComputedStyle(p).backgroundColor, role: p.getAttribute('role') } : null; }, null, 8000);
    ok(pill && /New version ready — tap to update/.test(pill.t) && pill.bg === 'rgb(255, 255, 255)' && nb === 0 && !!(await B.ev(() => document.getElementById('gcbp-modal'))), '3d: after the wait a small white "New version ready — tap to update" pill; the sheet stays, no reload', { pill, nb });
    await pb.click('#gcbp-modal [data-bp="close"]');
    const tb = Date.now(); while (Date.now() - tb < 25000 && nb < 1) await sleep(300);
    ok(nb === 1, '3d: the sheet closed, idle on the screen behind it: it updated by itself, one reload', { nb, why: await why(B) });
    await waitFor(B, () => window._gcBidPost && window._crm, null, 30000); await sleep(1500);
    await B.ev(() => window._gcBidPost.open({ pid: 'P1' }));
    const rs = await waitFor(B, () => { const n = document.querySelector('#gcbp-modal [data-bp-restored]'), t = document.getElementById('gcbp-title'); return n && t ? { note: n.textContent, title: t.value, scope: document.getElementById('gcbp-scope').value, paint: !!document.querySelector('#gcbp-modal [data-bp="trade"][data-t="Paint"].on') } : null; }, null, 15000);
    ok(rs && /Restored your unsaved bid-portal draft/.test(rs.note) && rs.title === 'QA Bid Draft Title' && /repaint 2,500 SF/.test(rs.scope) && rs.paint, '3d: after the reload the sheet comes back as he left it, with "Restored your unsaved bid-portal draft"', rs);
    await pb.click('#gcbp-modal [data-bp="discard"]');
    const dc = await waitFor(B, () => { const t = document.getElementById('gcbp-title'); return t && !document.querySelector('#gcbp-modal [data-bp-restored]') ? { title: t.value, ss: sessionStorage.getItem('gc_sheetdraft_bidpost_p:P1') } : null; }, null, 15000);
    ok(dc && dc.title === title0 && !dc.ss, '3d: Discard puts the sheet back as drawn and drops the draft', { dc, title0, now: await B.ev(() => ({ m: !!document.getElementById('gcbp-modal'), t: (document.getElementById('gcbp-title') || {}).value, n: !!document.querySelector('[data-bp-restored]'), ss: sessionStorage.getItem('gc_sheetdraft_bidpost_p:P1'), box: (document.querySelector('#gcbp-modal .box') || {}).textContent })).catch(e => String(e)) });
    await B.close();
  }

  /* 3e · a file picker: a file box was clicked (the window then lost focus = the picker is up) → no reload while it may be open */
  {
    VER = '';
    const B = await computer('desk3e', { build, init: [RL3, FAST({ act: 2000, idle: 2000, file: 12000, tick: 500 })] }); const pb = B.page();
    await signIn(B, ADMIN, 30000); await sleep(2500);
    let nb = 0; pb.on('domcontentloaded', () => { nb++; });
    await B.ev(() => { const f = document.createElement('input'); f.type = 'file'; f.id = 'qa-file'; f.setAttribute('data-gc-keep', '1'); f.style.cssText = 'position:fixed;left:300px;top:300px;z-index:2147483647;width:160px;height:30px'; document.body.appendChild(f); });
    pb.on('filechooser', () => {});
    VER = '33.999-2026-12-31-r99z'; await B.ev(() => window._gcBootWatch.check());
    await pb.click('#qa-file').catch(() => {});   /* a real click on a file box (the picker opens) */
    await sleep(6000);
    const w0 = await why(B);
    ok(nb === 0 && w0 === 'file picker', '3e: a file box was clicked (taps long past): no reload (' + w0 + ')', { nb, w0 });
    /* a picker opened from code (a detached file box), and the window loses focus right after: the picker is up */
    await B.ev(() => { const f = document.createElement('input'); f.type = 'file'; f.click(); window.dispatchEvent(new Event('blur')); const q = document.getElementById('qa-file'); if (q) q.remove(); });
    await sleep(16000);
    const w1 = await why(B);
    if (w1 !== 'file picker') console.log('    3e: ' + JSON.stringify(await B.ev(() => window._gcBootWatch.state().u).catch(e => String(e))));
    ok(nb === 0 && w1 === 'file picker', '3e: the window lost focus right after a file box was clicked: no reload while the picker is up, even past the 10-min window (' + w1 + ')', { nb, w1 });
    await B.ev(() => window.dispatchEvent(new Event('focus')));   /* the CRM sends itself focus events: those do not close it */
    await sleep(1500);
    ok(nb === 0 && (await why(B)) === 'file picker', '3e: a focus event sent by the page itself does not count as the picker closing');
    /* the picker closes with a file chosen (a real change event), the box is then saved / gone */
    await B.ev(() => { const f = document.createElement('input'); f.type = 'file'; f.id = 'qa-file2'; document.body.appendChild(f); });
    await pb.setInputFiles('#qa-file2', { name: 'plans.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 qa') });
    await B.ev(() => document.getElementById('qa-file2').remove());
    const tb = Date.now(); while (Date.now() - tb < 25000 && nb < 1) await sleep(300);
    ok(nb === 1, '3e: the picker closed, then idle: it updated, one reload', { nb, why: await why(B) });
    await B.close();
  }
  VER = '';
}

if (want(4) || want(5)) {
  console.log('4 · a desk computer, a normal signed-in open: only the daily heartbeat');
  const A = await computer('desk4', { build });
  ok(await signIn(A, ADMIN, 30000), 'signed in');
  const d = await dev(A);
  const hb = await until(() => capsFor(d).find(x => x.json.boot.hb && x.json.boot.m.paint), 20000);
  ok(hb && hb.headers.authorization && hb.status === 200 && rowOf(d).email === ADMIN, 'the first open of the day: one heartbeat, signed in (the e-mail recorded)', hb && hb.json.boot.m);
  ok(hb && /^desk /.test(hb.json.boot.m.paintV || ''), 'the first screen: the Desk and its view', hb && hb.json.boot.m.paintV);
  const other = capsFor(d).filter(x => !x.json.boot.hb);
  ok(other.length === 0, 'nothing else was sent for that open', other.map(x => ({ p: x.json.boot.p, errs: x.json.boot.errs })));
  const n0 = capsFor(d).length;
  await A.goto(); await waitFor(A, () => window._gcBootWatch && window._gcBootWatch.state().boot.m.paint, null, 30000); await sleep(8000); await leave(A); await sleep(2000);
  ok(capsFor(d).length === n0, 'the next open (heartbeat already sent today): nothing at all, not even when the page is left', capsFor(d).slice(n0).map(x => x.json.boot));
  if (want(5)) {
    console.log('5 · stuck: React never arrives');
    /* the app never draws (as when its code fails): #root is kept empty */
    await A.page().addInitScript(() => { new MutationObserver(() => { const r = document.getElementById('root'); if (r && r.firstChild) r.textContent = ''; }).observe(document, { childList: true, subtree: true }); });
    BLOCK_REACT = true; await A.goto();
    const c = await until(() => capsFor(d).slice(n0).find(x => (x.json.boot.stuck || []).length), 60000);
    const b = c && c.json.boot;
    if (!b) console.log('    sent: ' + JSON.stringify(capsFor(d).slice(n0).map(x => ({ st: x.status, j: x.j, b: x.json.boot }))).slice(0, 1500) + '\n    page: ' + JSON.stringify(await A.ev(() => ({ bw: window._gcBootWatch && window._gcBootWatch.state(), cls: document.documentElement.className, last: localStorage.getItem('gc_bw_last') })).catch(e => String(e))).slice(0, 1500));
    ok(b && b.stuck[0].k === 'screen' && /no first screen/.test(b.stuck[0].why), 'no first screen in 20 s: sent as stuck', b && b.stuck);
    ok(b && /blank|spinner|progress/.test(b.stuck[0].why), 'with what was on screen', b && b.stuck[0].why);
    ok(b && (b.errs || []).some(e => /load script .*react/.test(e.m)), 'and the script that failed to load', b && b.errs);
    ok(b && b.m.signed >= 0 && b.m.paint === undefined, 'signed in (a saved sign-in), never painted', b && b.m);
    BLOCK_REACT = false;
  }
  await A.close();
}

/* ── a phone on a weak signal: the page arrives from a local server, gzip, throttled, with an ETag (like Netlify) ── */
function slowServer(rateKBs){
  const html = fs.readFileSync(path.join(build, 'index.html')); const gz = zlib.gzipSync(html, { level: 6 }); const etag = '"' + crypto.createHash('md5').update(html).digest('hex') + '"';
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/.netlify/functions/bootwatch')) { let b = ''; req.on('data', c => b += c); req.on('end', async () => { const r = await runFn(req.method, req.headers, b); res.writeHead(r.statusCode, r.headers); res.end(r.body); }); return; }
    if (u.pathname.startsWith('/.netlify/functions/')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, configured: false, items: [], rows: [], list: [], leads: [], data: null })); }
    if (u.pathname === '/' || u.pathname === '/index.html') {
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag, 'cache-control': 'no-cache' }); return res.end(); }
      const body = srv.variant ? zlib.gzipSync(srv.variant, { level: 1 }) : gz;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'content-length': body.length, etag: srv.variant ? '"v' + Date.now() + '"' : etag, 'cache-control': 'no-cache' });
      if (!rateKBs) return res.end(body);
      const CH = 16384, gap = CH / (rateKBs * 1024) * 1000, t0 = Date.now(); let i = 0; srv.sent = 0;
      while (i < body.length) { if (res.destroyed) return; res.write(body.subarray(i, i + CH)); i += CH; srv.sent = i; const w = t0 + (i / CH) * gap - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); }
      return res.end();
    }
    const f = path.join(build, decodeURIComponent(u.pathname));
    if (f.startsWith(build) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'cache-control': 'no-cache' }); return fs.createReadStream(f).pipe(res); }
    res.writeHead(404); res.end();
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => { srv.host = '127.0.0.1:' + srv.address().port; srv.gzBytes = gz.length;
    process.env.SITE_ORIGIN += ',http://' + srv.host;   /* the function accepts calls from this test site */ r(srv); }));
}
async function localPhone(name, srv){
  const A = await computer(name, { build, mobile: true, init: [IPHONE] });
  await A.ctx.route(u => u.host === srv.host, r => r.continue());   /* this context also lets the local server through */
  const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  A.cdp = cdp; return A;
}

if (want(6)) {
  console.log('6 · a phone on weak LTE (CPU ×4) signs in the moment the sign-in box shows');
  const srv = await slowServer(380); console.log('    page: ' + (srv.gzBytes / 1048576).toFixed(1) + ' MB gzip at 380 KB/s');
  const A = await localPhone('phone6', srv); const p = A.page();
  const t0 = Date.now(); p.goto('http://' + srv.host + '/', { waitUntil: 'commit', timeout: 180000 }).catch(() => {});
  await p.waitForSelector('#gc-auth-email', { state: 'visible', timeout: 60000 }).catch(() => {});
  const tGate = Date.now() - t0, sentAtGate = srv.sent;
  ok(tGate < 15000, 'the sign-in box shows early (' + (tGate / 1000).toFixed(1) + ' s, ' + Math.round(sentAtGate / srv.gzBytes * 100) + '% of the page arrived)');
  await p.fill('#gc-auth-email', PM); await p.fill('#gc-auth-password', 'pw'); await p.click('#gc-auth-submit');
  const tSign = Date.now() - t0;
  const S = []; let field = false, lastBlank = 0, blankRun = 0, maxBlank = 0;
  while (Date.now() - t0 < 170000) {
    const st = await p.evaluate(() => { try {
      const vis = id => { const e = document.getElementById(id); return !!(e && e.getClientRects().length); };
      const H = document.documentElement, root = document.getElementById('root'), bar = document.getElementById('gc-bw-op-bar');
      return { gate: vis('gc-auth-email'), cover: vis('gc-bw-opening'), bar: bar ? parseFloat(bar.style.width) : null, sub: (document.getElementById('gc-bw-op-s') || {}).textContent || '',
        title: (document.getElementById('gc-bw-op-t') || {}).textContent || '', splash: H.classList.contains('gc-boot-field') && vis('gc-fb-splash'), bootCover: vis('gc-boot-cover'),
        field: H.classList.contains('_fieldmode') && !!(document.querySelector('#_gcJobPick.gc-fh') || document.getElementById('_gcJobDash') || document.getElementById('_gcFieldHomeOv')),
        applogin: H.classList.contains('gc-applogin'), rootTxt: root ? (root.textContent || '').trim().length : -1, rs: document.readyState };
    } catch (e) { return null; } }).catch(() => null);
    const t = Date.now() - t0;
    if (st) {
      S.push(Object.assign({ t }, st));
      const blank = !st.gate && !st.cover && !st.splash && !st.bootCover && !st.field && st.rootTxt < 20;
      if (blank) { blankRun = lastBlank ? blankRun + (t - lastBlank) : 0; lastBlank = t; maxBlank = Math.max(maxBlank, blankRun); } else { lastBlank = 0; blankRun = 0; }
      if (st.field) { field = true; break; }
    }
    await sleep(250);
  }
  const tField = Date.now() - t0, covers = S.filter(x => x.cover);
  ok(field, 'GrayCo Field opens (' + (tField / 1000).toFixed(1) + ' s after the start; signed in at ' + (tSign / 1000).toFixed(1) + ' s)', S.slice(-3));
  ok(covers.length > 0 && /Opening GrayCo…/.test(covers[0].title), 'between: the full-screen "Opening GrayCo…" with a progress bar (' + (covers.length ? ((covers[covers.length - 1].t - covers[0].t) / 1000).toFixed(1) + ' s' : '-') + ')', covers.slice(0, 2));
  const bars = covers.map(x => x.bar).filter(x => x != null);
  ok(bars.length > 2 && bars[bars.length - 1] > bars[0] && bars.every((x, i) => i === 0 || x >= bars[i - 1] - 0.01), 'the bar moves forward (' + bars[0] + '% → ' + bars[bars.length - 1] + '%)', bars.slice(0, 40));
  ok(covers.some(x => /Downloading the app — \d+%/.test(x.sub)), 'it says what it is doing', [...new Set(covers.map(x => x.sub.replace(/\d+/g, '#')))]);
  ok(maxBlank <= 1200, 'never a blank screen for more than a moment (' + maxBlank + ' ms at most)', S.filter(x => !x.gate && !x.cover && !x.splash && !x.field && !x.bootCover).slice(0, 5));
  ok(!S.some(x => /Still loading/.test(x.title)), 'no "Still loading" (it opened within 45 s of signing in)');
  console.log('    screens: ' + S.filter((x, i) => i === 0 || ['gate', 'cover', 'splash', 'field', 'applogin', 'rs'].some(k => x[k] !== S[i - 1][k])).map(x => (x.t / 1000).toFixed(1) + 's ' + ['gate', 'cover', 'splash', 'bootCover', 'applogin', 'field'].filter(k => x[k]).join('+') + ' ' + x.rs).join(' | '));
  const d = await dev(A);
  /* the reopened open's daily heartbeat goes once its page is in (it carries the load times), 30 s after the last send at the soonest */
  await until(() => ((rowOf(d) || {}).boots || []).some(x => x.m && x.m.load > 0 && x.m.paint > 0), 60000);
  const all = ((rowOf(d) || {}).boots || []);
  const early = all.find(x => x.m && x.m.cover != null), timed = all.find(x => x.m && x.m.dl > x.m.ttfb && x.m.html > 0 && x.m.load >= x.m.html);
  ok(early && early.m.try > 0 && early.m.signed >= early.m.try && early.p && early.p.opening, 'the open signed in early is reported: the sign-in and when the progress screen showed', all.map(x => ({ m: x.m, p: x.p })));
  ok(!!timed, 'the report has the real load times (first byte, downloaded, read, load event)', all.map(x => x.m));
  ok(all.some(x => x.m && x.m.ready > 0) && all.some(x => x.m && x.m.paint > 0 && /field/.test(x.m.paintV || '')), 'app ready and the first screen (Field) are recorded', all.map(x => x.m));
  await A.close(); srv.close();
}
if (want('6b')) {
  console.log('6b · a signal so weak it is not ready 45 s after signing in');
  const srv2 = await slowServer(40);   /* slow enough that the page is not in (nor the reopen as the person) by 45 s */ const B = await localPhone('phone6b', srv2); const pb = B.page();
  const u0 = Date.now(); pb.goto('http://' + srv2.host + '/', { waitUntil: 'commit', timeout: 300000 }).catch(() => {});
  await pb.waitForSelector('#gc-auth-email', { state: 'visible', timeout: 90000 }).catch(() => {});
  await pb.fill('#gc-auth-email', PM); await pb.fill('#gc-auth-password', 'pw'); await pb.click('#gc-auth-submit');
  const T6 = []; let slow = null; const s0 = Date.now();
  while (Date.now() - s0 < 90000 && !slow) {
    const st = await pb.evaluate(() => { const t = document.getElementById('gc-bw-op-t'), c = document.getElementById('gc-bw-opening'), H = document.documentElement, bw = window._gcBootWatch && window._gcBootWatch.state();
      return { slow: t && c && /Still loading — weak signal\?/.test(t.textContent) && /Tap to retry/.test(c.textContent) ? c.textContent : null, cover: !!c, title: t ? t.textContent : '', gate: !!document.getElementById('gc-auth-email'),
        cls: H.className.slice(0, 80), rs: document.readyState, m: bw && bw.boot.m, auth: !!(window.__GC_AUTH__ && window.__GC_AUTH__.email()) }; }).catch(e => ({ err: String(e).slice(0, 80) }));
    slow = st.slow; T6.push(Object.assign({ t: Date.now() - u0 }, st)); await sleep(1000);
  }
  if (!slow) console.log('    6b screens: ' + T6.filter((x, i) => i === 0 || JSON.stringify([x.cover, x.gate, x.cls, x.rs, x.title, x.auth]) !== JSON.stringify([T6[i - 1].cover, T6[i - 1].gate, T6[i - 1].cls, T6[i - 1].rs, T6[i - 1].title, T6[i - 1].auth])).map(x => (x.t / 1000).toFixed(0) + 's ' + JSON.stringify(x)).join('\n      ').slice(0, 3000));
  ok(!!slow, '45 s after signing in: "Still loading — weak signal? Tap to retry" (' + ((Date.now() - u0) / 1000).toFixed(0) + ' s)', slow);
  const d2 = await dev(B);
  let nv = 0; pb.on('request', r => { if (r.isNavigationRequest() && r.frame() === pb.mainFrame()) nv++; });
  /* a finger on the screen (the page is busy reading what has arrived, so no waiting for animation frames) */
  await pb.mouse.click(195, 600).catch(e => console.log('    tap: ' + String(e).slice(0, 200))); await sleep(4000);
  if (!nv) {
    console.log('    after the tap: ' + JSON.stringify(await pb.evaluate(() => { const e = document.elementFromPoint(195, 600); return { at: e && (e.id || e.tagName), retry: window._gcBootWatch && window._gcBootWatch.state().boot.retry, rn: typeof window._gcReloadNow, want: window.__GC_USER_WANTS_RELOAD__ }; }).catch(e => String(e))));
    await pb.evaluate(() => document.getElementById('gc-bw-opening').click()).catch(e => console.log('    click(): ' + String(e).slice(0, 200))); await sleep(4000);
  }
  ok(nv === 1, 'Tap to retry reloads the page', { nv });
  const rep = await until(() => capsFor(d2).find(x => (x.json.boot.stuck || []).some(s => s.k === 'slow')), 40000);
  ok(!!rep, 'and a stuck report is sent', capsFor(d2).map(x => x.json.boot.stuck));
  /* on this signal the new page takes minutes to be read: count the page being asked for again */
  await B.close(); srv2.close();
}

if (want(7)) {
  console.log('7 · cost on a phone, CPU ×4');
  const srv = await slowServer(0);
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const a = html.indexOf('<script id="gc-patch-bootwatch">'), b = html.indexOf('</script>', a) + 9;
  const variant = keep => html.slice(0, a) + '<script>performance.mark("bw0")</script>' + (keep ? html.slice(a, b) : '') + '<script>performance.mark("bw1")</script>' + html.slice(b);
  const runs = { on: [], off: [], self: [] };
  for (let i = 0; i < 10; i++) {
    const keep = i % 2 === 0; srv.variant = variant(keep);
    const A = await localPhone('cost' + i, srv); const p = A.page();
    await p.goto('http://' + srv.host + '/', { waitUntil: 'load', timeout: 180000 }); await sleep(2500);
    const m = await p.evaluate(() => { const x = performance.getEntriesByName('bw0')[0], y = performance.getEntriesByName('bw1')[0]; return { d: y.startTime - x.startTime, c: window._gcBootWatch ? window._gcBootWatch.state().cost : null }; });
    runs[keep ? 'on' : 'off'].push(+m.d.toFixed(2)); if (m.c) runs.self.push(m.c);
    await A.close();
  }
  const med = l => { const s = l.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const add = med(runs.on) - med(runs.off), poll = med(runs.self.map(x => x.pollMs)), sync = med(runs.self.map(x => x.syncMs));
  console.log('    the script tag (parse + compile + run), median: with ' + med(runs.on).toFixed(2) + ' ms, without ' + med(runs.off).toFixed(2) + ' ms → adds ' + add.toFixed(2) + ' ms; its own run ' + sync.toFixed(2) + ' ms; its checks until the first screen ' + poll.toFixed(2) + ' ms in ' + med(runs.self.map(x => x.polls)) + ' looks');
  ok(add + poll < 5, 'the early script adds under 5 ms to a phone\'s open at CPU ×4 (' + (add + poll).toFixed(2) + ' ms incl. its checks)', runs);
  srv.close();
}
console.log('RESULT ' + pass + '/' + (pass + fail) + '  (' + Math.round((Date.now() - T00) / 1000) + ' s)');
process.exit(fail ? 1 : 0);
