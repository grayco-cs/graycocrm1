// test_PUSHADMIN.mjs <build-dir> — patch PUSHADMIN (owner 12/16: "phone notifications are default on for owner … Nick didn't click yes on it,
// doesn't matter, he's admin, he gets them; he has to click No on it to stop").
// Offline harness, made-up people. Nick's case: an admin opens the CRM on his phone and does not answer the 🔔 card.
//   1. admin: the card has Turn on and No (no "Later"), says notifications are on for admins
//   2. admin leaves it: it is there again next time (an old "Later" from before does not hide it)
//   3. admin taps No: gone, and stays gone after the app is opened again (remembered on that phone)
//   4. a PM still gets Later (unchanged)
//   5. no page errors
// Usage: node tools/tests/test_PUSHADMIN.mjs <dir with index.html>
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
  await A.ev(([c, cl]) => { localStorage.setItem('__qa_push', JSON.stringify(c)); if (cl) { localStorage.removeItem('gc_away_push_later'); localStorage.removeItem('gc_away_home_later'); } }, [cfg, clearLater !== false]);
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


const btns = A => A.ev(() => [...document.querySelectorAll('#gc-away-pushcard [data-gcaway-card]')].map(b => b.getAttribute('data-gcaway-card')));
try {
  console.log('1 · an admin (Nick\'s case) opens the CRM on his phone');
  const A = await computer(WES, { build, mobile: true, init: INIT });
  await signIn(A, WES, 20000);
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000);
  await open(A, { standalone: true });
  ok(!!(await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000)), 'the 🔔 card shows');
  let b = await btns(A), c = await card(A);
  ok(b.includes('on') && b.includes('no') && !b.includes('later'), 'admin: Turn on and No — no Later', b);
  ok(c && /on for admins/i.test(c.text), 'admin: says phone notifications are on for admins', c && c.text);
  console.log('2 · he leaves it; an old Later from before does not hide it');
  await A.ev(() => localStorage.setItem('gc_away_push_later', String(Date.now())));
  await open(A, { standalone: true }, false);
  ok(!!(await waitFor(A, () => !!document.getElementById('gc-away-pushcard'), null, 20000)), 'admin: the card is back next time');
  console.log('3 · he taps No');
  await A.ev(() => document.querySelector('#gc-away-pushcard [data-gcaway-card="no"]').click());
  ok(!!(await waitFor(A, () => !document.getElementById('gc-away-pushcard'), null, 5000)), 'No: the card goes');
  await open(A, { standalone: true }, false); await sleep(6000);
  ok(!(await card(A)), 'No: stays gone after opening the app again (remembered on this phone)');
  ok(!A.errs.length, 'no page errors (admin phone)', A.errs);
  await A.close();
  console.log('4 · a PM: unchanged');
  const P = await computer(PM, { build, mobile: true, init: INIT });
  await signIn(P, PM, 20000);
  await waitFor(P, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000);
  await open(P, { standalone: true });
  await waitFor(P, () => !!document.getElementById('gc-away-pushcard'), null, 20000);
  b = await btns(P);
  ok(b.includes('on') && b.includes('later') && !b.includes('no'), 'PM: Turn on and Later as before', b);
  ok(!P.errs.length, 'no page errors (PM phone)', P.errs);
  await P.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('PUSHADMIN ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
