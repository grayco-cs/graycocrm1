// test_AUTOUPD.mjs <build-dir> [only] — patch AUTOUPD (12/07): an old copy updates itself when the app is opened or comes back to
// the front (harness_N: made-up people and data, nothing leaves the machine).
//   1 iPhone home-screen app, signed in, an OLD build open; a new build goes out while the person is using it (taps): no reload
//     while in use (as before); the app goes to the background and comes back → it reloads to the new build at once: exactly
//     one reload, no dialog of any kind (no confirm / alert / "Leave site?")
//   2 the same through Safari's back / forward cache: pageshow (persisted) → one reload
//   3 a save on its way (an upload that has not landed yet) when the app comes back: the reload waits for it (the sync is asked
//     to send now), then reloads once it landed — the save is not cut off
//   4 text typed in a box when the app comes back: no reload (nothing typed is lost)
//   5 crm-push-sw.js (FASTOPEN, "fast" mode): the saved copy only when /version.txt says it IS the live build; a newer live build
//     → the network (and the copy marked stale); no answer within 1.5 s (no signal) → the copy, as before
// Run: node tools/tests/test_AUTOUPD.mjs <abs build dir> [1,2,…]
import path from 'path'; import fs from 'fs'; import vm from 'vm';
import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null; const want = n => !ONLY || ONLY.includes(String(n));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const T00 = Date.now();

/* ── 5 first: the service worker, in node (no browser needed) ── */
if (want(5)) {
  console.log('5 · crm-push-sw.js: the saved copy only when it is the live build');
  const src = fs.readFileSync(path.join(build, 'crm-push-sw.js'), 'utf8');
  async function sw(liveAnswer, meta){
    const store = new Map(); const L = {}; const calls = [];
    const R = (body, hd) => ({ body, headers: hd || {}, json: async () => JSON.parse(body), text: async () => String(body), ok: true, clone(){ return this; } });
    const cache = { match: async k => store.get(k) || undefined, put: async (k, r) => { store.set(k, r); } };
    store.set('/__gc_shell_meta', R(JSON.stringify(meta))); store.set('/index.html', R('<html>OLD COPY ' + meta.build + '</html>'));
    const ctx = {
      self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://crm.example' }, skipWaiting(){}, clients: { claim: async () => {} }, registration: {} },
      caches: { open: async () => cache, delete: async () => true },
      Response: function(body, init){ return R(body, init && init.headers); },
      URL, setTimeout, clearTimeout, Promise, JSON, String, Date, Object, Error, console,
      fetch: async (u) => {
        const s = typeof u === 'string' ? u : u.url; calls.push(s);
        if (/\/version\.txt/.test(s)) { if (liveAnswer === 'hang') return new Promise(() => {}); if (liveAnswer === 'offline') throw new TypeError('offline'); return { ok: true, text: async () => liveAnswer + '\n' }; }
        return R('<html>NETWORK</html>');
      }
    };
    vm.createContext(ctx); vm.runInContext(src, ctx);
    let answer = null; const t0 = Date.now();
    L.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://crm.example/' }, resultingClientId: 'c1', respondWith: p => { answer = p; } });
    const r = await answer; const body = await r.text(); await new Promise(res => setTimeout(res, 50));
    const m = JSON.parse(await (store.get('/__gc_shell_meta')).text());
    return { body, ms: Date.now() - t0, meta: m, calls };
  }
  const M = { build: '33.441-2026-12-04-r116', mode: 'fast', stale: false, at: 1 };
  const a = await sw('33.461-2026-12-06-r136', M);
  ok(/NETWORK/.test(a.body) && a.meta.stale === true && a.meta.staleFor === '33.461-2026-12-06-r136', 'a newer live build: the page comes from the network, the copy is marked stale (the owner\'s case)', a);
  const b = await sw('33.441-2026-12-04-r116', M);
  ok(/OLD COPY/.test(b.body) && !b.meta.stale && b.calls.filter(u => !/version\.txt/.test(u)).length === 0, 'the copy IS the live build: it opens from the copy (no page download)', b);
  const c = await sw('hang', M);
  ok(/OLD COPY/.test(c.body) && c.ms >= 1400 && c.ms < 4000, 'no answer from /version.txt (weak signal): the copy after at most ~1.5 s', { ms: c.ms });
  const d = await sw('offline', M);
  ok(/OLD COPY/.test(d.body), 'no signal at all: the copy, as before', d);
  const e = await sw('33.461-2026-12-06-r136', Object.assign({}, M, { mode: 'safe' }));
  ok(/NETWORK/.test(e.body), 'a desk ("safe"): network first, as before');
}

const browserParts = [1, 2, 3, 4].some(want);
if (browserParts) {
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const PM = byId('u-sbiffle'), ADMIN = byId('u-wesley');
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Estimator', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', address: '100 Sample St', status: 'active', pm: 'Demo Estimator', createdAt: new Date().toISOString() }]);

const NEW = '33.999-2026-12-31-r99z';
const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'maxTouchPoints', 5);
  d(Navigator.prototype, 'standalone', true); })()`;
/* every page load counted by the page itself (an update can run before the first DOMContentLoaded) */
const LOADS = `(() => { if (window.top !== window) return; try { sessionStorage.setItem('__loads', String(+(sessionStorage.getItem('__loads') || 0) + 1)); } catch (e) {} })()`;
const loads = async A => { for (let i = 0; i < 40; i++) { const n = await A.ev(() => document.readyState !== 'loading' ? +sessionStorage.getItem('__loads') || 0 : -1).catch(() => -1); if (n >= 0) return n; await new Promise(r => setTimeout(r, 250)); } return -1; };   /* (waits out a reload in progress) */
const hide = A => A.ev(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
const show = A => A.ev(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
const why = A => A.ev(() => window._gcBootWatch && window._gcBootWatch.upd()).catch(e => 'ev: ' + e);

/* an old build open on the phone, signed in, settled (the sign-in's own reload is behind it); then the person uses it */
async function phone(name){
  let VER = '';
  const A = await computer(name, { build, mobile: true, init: [IPHONE, LOADS] }); const p = A.page();
  await A.ctx.route(/\/version\.txt(\?|$)/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER + '\n' }) : r.fallback());
  await signIn(A, PM, 40000);
  for (let i = 0; i < 20; i++) { await A.ev(() => { window.__qaMark = 1; }).catch(() => {}); await sleep(2500); if (await A.ev(() => window.__qaMark === 1 && !!window._gcBootWatch && !!window._crm).catch(() => false)) break; }
  /* the front window (the first 30 s after an open) is over before the new build goes out: "in use, not at the front" */
  const t = Date.now(); while (Date.now() - t < 40000 && await A.ev(() => Date.now() - performance.timeOrigin < 33000).catch(() => true)) await sleep(500);
  const n0 = await loads(A);
  return { A, p, n0, setVer: v => { VER = v; } };
}
/* the person taps (a real key press: U.act) — the old rule: "in use", no reload */
const use = async X => { await X.p.keyboard.press('Shift').catch(() => {}); };
async function newBuildWhileInUse(X){
  await use(X); X.setVer(NEW);
  await X.A.ev(() => window._gcBootWatch.check());
  for (let i = 0; i < 6; i++) { await sleep(1000); await use(X); }
  return why(X.A);
}

if (want(1)) {
  console.log('1 · iPhone home-screen app, an old build: a new build goes out while it is used; hidden, then shown → one reload');
  const X = await phone('au1');
  const w0 = await newBuildWhileInUse(X);
  ok((await loads(X.A)) === X.n0 && /in use|typing/.test(w0), 'while the person is using it (outside the front window): no reload (' + w0 + ')', { w0 });
  await hide(X.A); await sleep(1500);
  ok((await loads(X.A)) === X.n0, 'in the background: no reload');
  const tShow = Date.now(); await show(X.A);
  let n = X.n0; while (Date.now() - tShow < 20000 && n === X.n0) { await sleep(250); n = await loads(X.A); }
  const took = Date.now() - tShow;
  ok(n === X.n0 + 1, 'back at the front: it reloaded by itself (' + took + ' ms)', { n, n0: X.n0, why: await why(X.A) });
  await sleep(6000);
  ok((await loads(X.A)) === X.n0 + 1, 'exactly one reload (no loop: the update is not repeated within 10 min)');
  ok(X.A.dialogs.length === 0, 'no dialog of any kind (confirm / alert / "Leave site?")', X.A.dialogs);
  const st = await X.A.ev(() => ({ heal: +localStorage.getItem('gc_bw_heal_at') || 0, old: window._gcBootWatch.state().boot.old })).catch(() => ({}));
  ok(st.heal > 0, 'the update ran (gc_bw_heal_at), the new page reports the build it was asked to be', st);
  await X.A.close();
}

if (want(2)) {
  console.log('2 · Safari\'s back / forward cache: pageshow (persisted) → one reload');
  const X = await phone('au2');
  const w0 = await newBuildWhileInUse(X);
  ok((await loads(X.A)) === X.n0, 'in use: no reload (' + w0 + ')');
  const t0 = Date.now(); await X.A.ev(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  let n = X.n0; while (Date.now() - t0 < 20000 && n === X.n0) { await sleep(250); n = await loads(X.A); }
  ok(n === X.n0 + 1, 'restored from the back / forward cache: it reloaded by itself (' + (Date.now() - t0) + ' ms)', { n, n0: X.n0, why: await why(X.A) });
  ok(X.A.dialogs.length === 0, 'no dialog', X.A.dialogs);
  await X.A.close();
}

if (want(3)) {
  console.log('3 · a save on its way when the app comes back: the reload waits for it to land');
  const X = await phone('au3');
  let release = null; const held = new Promise(r => { release = r; }); let got = 0, answered = 0;
  await X.A.ctx.route(/\/qa-save(\?|$)/, async r => { got = Date.now(); await held; answered = Date.now(); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  const w0 = await newBuildWhileInUse(X);
  /* the person saves something (a write: POST) and puts the phone away while it is still on its way (weak signal) */
  await X.A.ev(() => { fetch('/qa-save', { method: 'POST', body: '{"note":"qa"}' }).then(r => r.json()).then(() => { const a = JSON.parse(sessionStorage.getItem('__saved') || '[]'); a.push(Date.now()); sessionStorage.setItem('__saved', JSON.stringify(a)); }, () => {}); });
  await sleep(800); await hide(X.A); await sleep(1000);
  const tShow = Date.now(); await show(X.A);
  await sleep(4000);
  const w1 = await why(X.A), fl = await X.A.ev(() => window._gcBootWatch.state().boot.flush).catch(() => null);
  ok((await loads(X.A)) === X.n0 && /^saving/.test(w1), 'back at the front with the save still on its way: no reload yet (' + w1 + ')', { w0, w1 });
  ok(fl != null, 'the CRM\'s sync was asked to send now (flush)', { fl });
  release(); const tRel = Date.now();
  let n = X.n0; while (Date.now() - tRel < 20000 && n === X.n0) { await sleep(250); n = await loads(X.A); }
  const saved = await X.A.ev(() => JSON.parse(sessionStorage.getItem('__saved') || '[]')).catch(() => []);
  ok(n === X.n0 + 1 && answered > 0 && saved.length === 1, 'the save landed (its answer reached the page), then it reloaded by itself (' + (Date.now() - tRel) + ' ms after)', { n, n0: X.n0, answered: !!answered, saved, got: !!got });
  ok(X.A.dialogs.length === 0, 'no dialog', X.A.dialogs);
  await X.A.close();
}

if (want(4)) {
  console.log('4 · text typed in a box when the app comes back: no reload');
  const X = await phone('au4');
  await X.A.ev(() => { const t = document.createElement('textarea'); t.id = 'qa-box'; t.setAttribute('data-gc-keep', '1'); t.style.cssText = 'position:fixed;top:140px;left:10px;z-index:2147483647;width:200px;height:60px'; document.body.appendChild(t); });
  await X.p.fill('#qa-box', 'half a daily log');
  await X.A.ev(() => document.getElementById('qa-box').blur());
  X.setVer(NEW); await X.A.ev(() => window._gcBootWatch.check());
  await hide(X.A); await sleep(1000); await show(X.A); await sleep(8000);
  const w = await why(X.A);
  ok((await loads(X.A)) === X.n0 && /text in|editing/.test(w) && (await X.A.ev(() => document.getElementById('qa-box').value)) === 'half a daily log', 'no reload over the typed text (' + w + ')', { w });
  ok(X.A.dialogs.length === 0, 'no dialog', X.A.dialogs);
  await X.A.close();
}
}
console.log(`RESULT ${pass}/${pass + fail}  (${Math.round((Date.now() - T00) / 1000)} s)`);
process.exit(fail ? 1 : 0);
