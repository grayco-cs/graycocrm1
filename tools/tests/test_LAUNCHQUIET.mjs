// test_LAUNCHQUIET.mjs <build-dir> — patch LAUNCHQUIET (owner 12/21, iPhone, admin: "phone notifications I already turned on … keeps
// popping up in the app; there shouldn't be any notifications right when I open the app"; "put them in Approvals, approvals are my
// notifications"; "Frozen in this page" with a red "Not saved yet — will retry" pill and a "🔔 New lead" banner over the tiles).
// Offline harness, made-up people and data. The owner's case: admin on an iPhone (390x844, Home Screen app), notifications ALLOWED
// on this phone, the server has lost this phone's subscription, 165 approvals waiting, a To-Do given to him, saves failing.
//   1. no 🔔 "Turn on" card, no permission prompt; the phone is saved again silently (op subscribe)
//   2. nothing covers Home on open: every tile / the header takes the tap itself (no card, toast, banner over it)
//   3. the notices (the To-Do card, a new-lead toast) are ✅ Approvals cards of type "Notices", counted in the Approvals set
//   4. the "Not saved yet" pill never takes a tap; no page errors
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LAUNCHQUIET.mjs <dir with index.html> [shots dir]
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', TAG = process.env.LQ_TAG || 'shot';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const WES = byId('u-wesley'), iso = ms => new Date(ms).toISOString(), now = Date.now();
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: WES, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Office', email: 'office@grayco-cs.com', role: 'Office Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', address: '100 Sample St', status: 'active', pm: 'Wesley Johnson', createdAt: iso(now - 4 * 864e5) }]);
cset('gc_office_tasks', [{ id: 'gv1', kind: 'given', label: 'Call the sample supplier back', done: false, assignees: [WES], assignee: 'Wesley Johnson', addedBy: 'Demo Office', addedAt: iso(now - 36e5), updatedAt: iso(now - 36e5) }]);
cset('gc_approval_queue', JSON.stringify(Array.from({ length: 165 }, (_, i) => ({ id: 'apq' + i, kind: 'portal_link', title: 'Portal link — Sample Deck ' + i, jobId: 'P1', jobName: 'Sample Deck', pm: 'Wesley Johnson', pmEmail: WES, channel: 'email', to: 'homeowner@example.test', subject: 'x', html: '<p>Hi</p>', text: 'Hi', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: iso(now - i * 36e5), updatedAt: iso(now), meta: {} }))));
cset('leads', Array.from({ length: 30 }, (_, i) => ({ id: 'L' + i, name: 'Sample Lead ' + i, status: 'New', createdAt: iso(now - (i + 2) * 864e5) })));
const VKEY = Buffer.alloc(65, 7); VKEY[0] = 4; const KEY = VKEY.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const SUBS = [];
onFn('appr-away', ({ body, A }) => {
  if (body.op === 'state') return { ok: true, me: { email: A.name, admin: true }, away: [], admins: [], push: { ready: true, key: KEY, devices: SUBS.length, on: SUBS.some(x => x.endpoint === body.endpoint) && !!body.endpoint, list: [] }, covered: {} };
  if (body.op === 'subscribe') { SUBS.push(body.sub); return { ok: true, on: true }; }
  return { ok: true };
});
const INIT = () => {
  addEventListener('DOMContentLoaded', () => { new MutationObserver(() => { if (document.body) for (const n of [...document.body.children]) { if (n.tagName === 'DIV' && /^\u26D4 WRONG SITE/.test(n.textContent || '')) n.remove(); } }).observe(document.documentElement, { childList: true, subtree: true }); });
  try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {}
  window.__push = { asked: 0, subscribed: 0 }; window.__toastSeen = 0;
  const sub = { endpoint: 'https://web.push.apple.com/QAphone-renewed', toJSON(){ return { endpoint: this.endpoint, keys: { p256dh: 'BPk', auth: 'au' } }; }, unsubscribe: () => Promise.resolve(true) };
  let have = sub;   /* the phone still has its subscription; the server lost it */
  const reg = { pushManager: { getSubscription: () => Promise.resolve(have), subscribe: () => { window.__push.subscribed++; have = sub; return Promise.resolve(sub); } }, unregister: () => Promise.resolve(true) };
  const sw = { register: () => Promise.resolve(reg), getRegistration: () => Promise.resolve(reg), getRegistrations: () => Promise.resolve([]), ready: Promise.resolve(reg), addEventListener(){} };
  try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => sw, configurable: true }); } catch (e) {}
  window.PushManager = window.PushManager || function(){};
  window.Notification = function(){}; window.Notification.permission = 'granted';
  window.Notification.requestPermission = () => { window.__push.asked++; return Promise.resolve('granted'); };
};
/* what is drawn over Home: elements that take a tap at a point but are not Home / the bottom bar */
const covered = A => A.ev(() => {
  const home = document.querySelector('#_gcJobPick.gc-fh'); if (!home) return ['no home'];
  const out = [], pts = [];
  const tiles = [...home.querySelectorAll('button, a, [role=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 40 && r.height > 30 && r.top > 0 && r.bottom < innerHeight - 70; });
  tiles.forEach(b => { const r = b.getBoundingClientRect(); pts.push([r.left + r.width / 2, r.top + r.height / 2]); });
  for (let y = 20; y < innerHeight - 70; y += 60) pts.push([innerWidth / 2, y]);
  pts.forEach(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e) return; if (home.contains(e) || e.closest('#gc-fh-tabs')) return; const top = e.closest('body > *') || e; if (/^\s*\u26D4 WRONG SITE/.test(top.textContent || '')) return;   /* the harness runs on app.local: the real-site guard, not part of the case */ out.push((top.id || top.className || top.tagName) + ' @' + Math.round(y) + ': ' + (top.textContent || '').replace(/\s+/g, ' ').slice(0, 60)); });
  return [...new Set(out)];
});
try {
  console.log('1 · the owner opens the CRM on his iPhone (notifications allowed, server lost the subscription, 165 approvals)');
  const A = await computer(WES, { build, mobile: true, init: INIT, dsf: 2 });
  await signIn(A, WES, 20000);
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh') && !!(window._gcAway && window._gcAway.state()), null, 60000);
  await sleep(14000);
  if (SHOTS) { await A.ev(() => [...document.body.children].forEach(n => { if (/^\s*\u26D4 WRONG SITE/.test(n.textContent || '')) n.remove(); })); await A.page().screenshot({ path: SHOTS + '/' + TAG + '_home_on_open.png' }); }
  const pc = await A.ev(() => { const c = document.getElementById('gc-away-pushcard'); return c && c.getClientRects().length ? c.textContent.slice(0, 80) : ''; });
  ok(!pc, 'no 🔔 "Turn on" card on Home (notifications are already allowed)', pc);
  ok((await A.ev(() => window.__push.asked)) === 0, 'no permission prompt');
  ok(SUBS.some(x => /QAphone-renewed/.test(x.endpoint)), 'the phone was saved on the server again, silently', SUBS.length);
  const tst = await A.ev(() => [...document.querySelectorAll('.gc-away-toast')].map(t => t.textContent));
  ok(!tst.length, 'no toast about notifications', tst);
  console.log('2 · nothing covers Home on open');
  const cov = await covered(A);
  ok(!cov.length, 'every tile / the header takes the tap itself — nothing drawn over Home', cov);
  console.log('3 · notices are ✅ Approvals cards of type "Notices"');
  await A.ev(() => { if (window._setLeads) window._setLeads(p => (p || []).concat([{ id: 'Lnew', name: 'Brand New Lead', status: 'New', createdAt: new Date().toISOString() }])); });
  cset('leads', Array.from({ length: 30 }, (_, i) => ({ id: 'L' + i, name: 'Sample Lead ' + i, status: 'New', createdAt: iso(now - (i + 2) * 864e5) })).concat([{ id: 'Lnew2', name: 'Second Sample Lead', status: 'New', createdAt: iso(Date.now()) }]));
  await sleep(8000);
  const cov2 = await covered(A);
  ok(!cov2.length, 'a new lead / To-Do arriving later does not pop over Home either', cov2);
  const set = await waitFor(A, () => { try { const r = window._gcApprovalSet && window._gcApprovalSet(); const n = (r && r.groups && r.groups.other || []).filter(x => /^nt:/.test(String(x.id))); return n.length ? { n: n.length, total: r.total, t: n.map(x => x.title) } : null; } catch (e) { return null; } }, null, 15000);
  ok(!!set && set.total >= set.n, 'the notices count in the Approvals set (badge)', set);
  await A.ev(() => { const b = [...document.querySelectorAll('#gc-fh-tabs button')].find(x => /Approvals/.test(x.textContent || '')); if (b) b.click(); });
  /* the phone's Approvals screen (My Approvals) or the ✅ Approvals tab: a visible card with the notice (not the hidden pop-up itself) */
  const rows = await waitFor(A, () => { const re = /New To-Do from|Follow-up from|Message from|New lead|Assigned to you|Owner 1 \/ Owner 2/, out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const el = n.parentElement; if (!el || !re.test(n.nodeValue) || el.closest('#gcn-card,#gc-adm-inbox,#gc-nn-owners,.gc-la-toast,script,style') || !el.getClientRects().length || !el.closest('#gc-lq-notices,.apx-row')) continue;
      el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 40), r.top + r.height / 2); if (hit && (el.contains(hit) || hit.contains(el))) out.push(el); }   /* really on the screen, not under it */
    if (out.length) { window.__lqRow = out[0]; return out.map(e => (e.closest('.apx-row,.fh-ap,[data-ap]') || e).textContent.replace(/\s+/g, ' ').slice(0, 120)); } return null; }, null, 20000);
  ok(!!rows && rows.length > 0, 'the Approvals screen lists the notices (the To-Do given to him)', rows);
  if (SHOTS) { await A.ev(() => { if (window.__lqRow) window.__lqRow.scrollIntoView({ block: 'center' }); }); await sleep(600); await A.page().screenshot({ path: SHOTS + '/' + TAG + '_approvals_notices.png' }); }
  console.log('4 · a failing save: the pill never takes a tap');
  const pill = await A.ev(() => { let e = document.getElementById('gc-nsp-warn'); if (!e) { e = document.createElement('div'); e.id = 'gc-nsp-warn'; e.textContent = '⚠ Not saved yet — will retry'; e.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:2147482500;background:#b91c1c;color:#fff;padding:6px 12px'; document.body.appendChild(e); } e.hidden = false; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const pe = getComputedStyle(e).pointerEvents; e.hidden = true; return { pe, takes: hit === e, top: Math.round(r.top) }; });
  ok((!pill.takes && pill.top < 60), 'the "Not saved yet" pill is small at the top and does not take taps', pill);
  const errs = A.errs.filter(e => !/unregister is not a function/.test(e));
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await A.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('LAUNCHQUIET ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
