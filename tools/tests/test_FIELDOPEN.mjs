// test_FIELDOPEN.mjs <build-dir> — patch FIELDOPEN, the 🔔 "Get your approvals on this phone" card on the GrayCo Field home
// (owner 12/1: "keeps coming back and going away"; Turn on in a Safari tab showed a white box with only ⚠️).
// Offline harness, made-up people / jobs; a fake push stack (Notification / serviceWorker / pushManager) set per page load:
//   1. the home-screen app: the card shows once the server answered and stays put over 10 s of Field home redraws (no flicker)
//   2. Later: gone, stays gone over redraws and after the app is opened again
//   3. Turn on failures each say why (never an empty ⚠): blocked → "blocked"; the phone's push service fails with an empty
//      message → "push service"; the helper (service worker) does not start → "helper"; no internet saving it → "No internet";
//      server keys missing → (admin) "VAPID"; after a failure the card does not come back on this page
//   4. server keys missing: a PM (not admin) gets no card
//   5. iPhone Safari tab (not the Home Screen app): a one-line "Add to Home Screen" hint, no Turn on; How opens the steps; Later
//      hides it (remembered)
//   6. no page errors
// Usage: node tools/tests/test_FIELDOPEN.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const WES = byId('u-wesley'), PM = byId('u-pm');
const iso = ms => new Date(ms).toISOString(), now = Date.now();
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: WES, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', address: '100 Sample St', status: 'active', autoPO: 'T101', pm: 'Demo PM', createdAt: iso(now - 4 * 864e5), updatedAt: iso(now - 4 * 864e5) }]);
const VKEY = Buffer.alloc(65, 7); VKEY[0] = 4; const KEY = VKEY.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let READY = true;
onFn('appr-away', ({ body, A }) => {
  if (body.op === 'state') return { ok: true, me: { email: A.name, admin: A.name === WES }, away: [], admins: [], push: { ready: READY, key: READY ? KEY : '', devices: A.__sub ? 1 : 0, on: !!A.__sub && !!body.endpoint, list: [] }, covered: {} };
  if (body.op === 'subscribe') { A.__sub = body.sub; return { ok: true, on: true }; }
  return { ok: true };
});
/* the fake push stack, set from localStorage __qa_push before the page's own scripts: { standalone, perm, swFail, subErr, netFail } */
const INIT = () => {
  let o = {}; try { o = JSON.parse(localStorage.getItem('__qa_push') || '{}'); } catch (e) {}
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }); } catch (e) {}
  try { Object.defineProperty(navigator, 'standalone', { get: () => o.standalone !== false }); } catch (e) {}
  window.__push = { asked: 0, subscribed: null, registered: '' };
  window.__toasts = [];
  const tw = () => { try { new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList && n.classList.contains('gc-away-toast')) window.__toasts.push(n.textContent); }))).observe(document.documentElement || document, { childList: true, subtree: true }); } catch (e) {} };
  if (document.documentElement) tw(); else document.addEventListener('readystatechange', tw, { once: true });
  const sub = { endpoint: 'https://web.push.apple.com/QAphone', toJSON(){ return { endpoint: this.endpoint, keys: { p256dh: 'BPk', auth: 'au' } }; }, unsubscribe: () => Promise.resolve(true) };
  let have = null;
  const reg = { pushManager: { getSubscription: () => Promise.resolve(have), subscribe: x => { if (o.subErr) { const e = new Error(o.subErr.message || ''); e.name = o.subErr.name; return Promise.reject(e); } window.__push.subscribed = { key: x.applicationServerKey && x.applicationServerKey.length }; have = sub; return Promise.resolve(sub); } } };
  const sw = { register: u => { if (o.swFail) return Promise.reject(new Error('')); window.__push.registered = u; return Promise.resolve(reg); }, getRegistration: () => Promise.resolve(window.__push.registered ? reg : undefined), getRegistrations: () => Promise.resolve([]), ready: Promise.resolve(reg), addEventListener(){} };
  if (o.standalone !== false) { try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => sw, configurable: true }); } catch (e) {} try { Object.defineProperty(navigator, 'serviceWorker', { get: () => sw, configurable: true }); } catch (e) {} window.PushManager = window.PushManager || function(){}; }
  else { try { delete window.PushManager; } catch (e) {} window.PushManager = undefined; }
  window.Notification = function(){}; window.Notification.permission = 'default';
  window.Notification.requestPermission = () => { window.__push.asked++; window.Notification.permission = o.perm || 'granted'; return Promise.resolve(window.Notification.permission); };
  if (o.netFail) { const f0 = window.fetch; window.fetch = function(u, init){ try { if (/appr-away/.test(String(u)) && /"op":"subscribe"/.test(String(init && init.body))) return Promise.reject(new TypeError('Failed to fetch')); } catch (e) {} return f0.apply(this, arguments); }; }
};
const card = A => A.ev(() => { const c = document.getElementById('gc-away-pushcard'); return c ? { text: c.textContent, mode: c.getAttribute('data-mode'), on: !!c.querySelector('[data-gcaway-card="on"]') } : null; });
async function open(A, cfg, clearLater){
  await A.ev(([c, cl]) => { localStorage.setItem('__qa_push', JSON.stringify(c)); if (cl) { localStorage.removeItem('gc_away_push_later'); localStorage.removeItem('gc_away_home_later'); localStorage.removeItem('gc_away_push_no'); } }, [cfg, clearLater !== false]);
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh') && !!(window._gcAway && window._gcAway.state()), null, 60000);
}
async function turnOnFails(A, cfg, re, label){
  await open(A, cfg);
  const c0 = await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000);
  if (!c0) { ok(false, label + ': the card is there first'); return; }
  await A.ev(() => { window.__toasts = []; document.querySelector('#gc-away-pushcard [data-gcaway-card="on"]').click(); });
  const t = await waitFor(A, () => window.__toasts.length ? window.__toasts.slice() : null, null, 10000);
  const txt = (t || []).join(' | ');
  ok(!!t && re.test(txt) && t.every(x => x.replace(/[⚠️\s]/g, '').length > 10), label + ': says why — ' + txt.slice(0, 140), t);
  await sleep(4000);
  ok(!(await card(A)), label + ': the card does not come back on this page');
}

try {
  console.log('1 · the owner\'s iPhone (home-screen app): no flicker');
  const A = await computer(WES, { build, mobile: true, init: INIT });
  await signIn(A, WES, 20000);
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000);
  await open(A, { standalone: true });
  ok(!!(await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000)), 'the 🔔 card shows on the Field home');
  const c1 = await card(A); ok(c1 && c1.on && /approvals on this phone|on for admins/i.test(c1.text), 'it has Turn on', c1);
  const seen = await A.ev(async () => { const out = { gone: 0, samples: 0, nodes: new Set() }; let k = 0; const t0 = performance.now();
    let last = 0;
    while (performance.now() - t0 < 10000) { if (performance.now() - last > 300) { last = performance.now(); try { window._gcField.open(); } catch (e) {} k++; } const c = document.getElementById('gc-away-pushcard'); out.samples++; if (!c || !c.isConnected) out.gone++; else out.nodes.add(c); await new Promise(r => setTimeout(r, 50)); }
    return { gone: out.gone, samples: out.samples, nodes: out.nodes.size, redraws: k }; });
  ok(seen.gone === 0 && seen.nodes === 1 && seen.redraws > 20, 'over 10 s of Field home redraws the card never goes away or is made anew', seen);

  console.log('2 · Later (an admin\'s card says No — patch PUSHADMIN 12/16)');
  await A.ev(() => document.querySelector('#gc-away-pushcard [data-gcaway-card="no"], #gc-away-pushcard [data-gcaway-card="later"]').click());
  await sleep(300);
  const later = await A.ev(async () => { let back = 0; for (let i = 0; i < 25; i++) { try { window._gcField.open(); } catch (e) {} await new Promise(r => setTimeout(r, 200)); if (document.getElementById('gc-away-pushcard')) back++; } return back; });
  ok(later === 0, 'Later: gone and stays gone over 5 s of redraws', later);
  await open(A, { standalone: true }, false); await sleep(5000);
  ok(!(await card(A)), 'Later: still gone when the app is opened again');

  console.log('3 · Turn on failures say why');
  await turnOnFails(A, { standalone: true, perm: 'denied' }, /blocked/i, 'blocked');
  await turnOnFails(A, { standalone: true, subErr: { name: 'AbortError', message: '' } }, /push service/i, 'the push service fails with an empty message');
  await turnOnFails(A, { standalone: true, swFail: true }, /helper/i, 'the service worker does not start');
  await turnOnFails(A, { standalone: true, netFail: true }, /No internet/i, 'no internet when saving');
  READY = false;
  await turnOnFails(A, { standalone: true }, /VAPID/, 'server keys missing (admin)');
  READY = true;
  await open(A, { standalone: true });
  await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000);
  await A.ev(() => document.querySelector('#gc-away-pushcard [data-gcaway-card="on"]').click());
  ok(!!(await waitFor(A, () => !!(window.__push.subscribed), null, 10000)), 'it all works: this phone is subscribed with the server key');
  ok(!!(await waitFor(A, () => !document.getElementById('gc-away-pushcard'), null, 10000)), '…and the card goes');

  console.log('5 · iPhone Safari tab (not the Home Screen app)');
  await open(A, { standalone: false });
  ok(!!(await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000)), 'a card shows');
  const c5 = await card(A);
  ok(c5 && c5.mode === 'home' && !c5.on && /Add to Home Screen/.test(c5.text), 'a one-line "Add to Home Screen" hint, no Turn on', c5);
  await A.ev(() => document.querySelector('#gc-away-pushcard [data-gcaway-card="how"]').click());
  ok(!!(await waitFor(A, () => [...document.querySelectorAll('.gc-away-modal')].some(m => /Add to Home Screen/.test(m.textContent)), null, 5000)), 'How opens the steps');
  await A.ev(() => document.querySelectorAll('.gc-away-modal').forEach(m => m.remove()));
  await A.ev(() => document.querySelector('#gc-away-pushcard [data-gcaway-card="later"]').click());
  await sleep(3000);
  ok(!(await card(A)) && !!(await A.ev(() => localStorage.getItem('gc_away_home_later'))), 'Later hides the hint (remembered)');
  ok(!A.errs.length, 'no page errors (admin phone)', A.errs);
  await A.close();

  console.log('4 · server keys missing: a PM gets no card');
  READY = false;
  const P = await computer(PM, { build, mobile: true, init: INIT });
  await signIn(P, PM, 20000);
  await waitFor(P, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000);
  await open(P, { standalone: true });
  await waitFor(P, () => !!(window._gcAway && window._gcAway.state()), null, 20000); await sleep(6000);
  ok(!(await card(P)), 'no card for a PM while the server cannot send push');
  READY = true;
  await open(P, { standalone: true });
  ok(!!(await waitFor(P, () => !!document.getElementById('gc-away-pushcard'), null, 20000)), '…and the card is there for the PM once it can');
  ok(!P.errs.length, 'no page errors (PM phone)', P.errs);
  await P.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('FIELDOPEN ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
