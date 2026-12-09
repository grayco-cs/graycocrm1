// test_NOTIFYROUTE.mjs [build-dir] — patch NOTIFYROUTE (owner 12/9): ⚙ Admin → Admin settings → 🔔 Who gets alerts, on the offline harness
// (GC_HARNESS; nothing leaves the machine; made-up data). texts.js ?notifyroute=1 is answered by the REAL netlify/functions/_lib/route.js
// (in memory), gated by role like texts.js (an admin only).
//   A. an Owner (admin) opens it: every alert kind, who gets it now (by role), the $5,000 big-money amount shown as editable; changes a
//      target + the amount → saved; no pop-ups, no navy, no page errors. Screenshot (deviceScaleFactor 2) → $GC_SHOT
//   B. the office: the section is not in its ⚙ Admin list; forced open → "Only an Owner or an admin"; the server says 403
//   C. a PM / estimator: the same
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.env.GC_SHOT || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/notifyroute.png';
try { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = await import(pathToFileURL(HARNESS).href);
const R = require(path.join(build, 'netlify/functions/_lib/route.js'));
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const OWNER = byId('u-wesley'), OWNER2 = byId('u-nick'), OFFICE = byId('u-office'), PM = byId('u-pm');
let SET = null; const CALLS = [];
const ROLE = { Owner: 'admin', Office: 'office', PM: 'staff' };
H.onFn('texts', async ({ query, method, body, A }) => {
  if (!query.notifyroute) return { ok: true };
  const role = ROLE[A.name] || 'staff'; CALLS.push({ who: A.name, method });
  if (role !== 'admin') return { status: 403, body: { ok: false, error: 'Only an Owner or an admin can change who gets alerts.' } };
  const own = [{ slot: 1, email: OWNER }, { slot: 2, email: OWNER2 }];
  if (method === 'POST') { SET = R.clean(Object.assign({}, body || {}, { by: OWNER, at: new Date().toISOString() })); return Object.assign({ ok: true, saved: true }, R.view(SET, own)); }
  return Object.assign({ ok: true }, R.view(SET, own));
});
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Demo Owner One', email: OWNER, role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u2', name: 'Demo Owner Two', email: OWNER2, role: 'Admin', payType: 'owner', title: 'Owner 2', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }
]);
H.cset('projects', [{ id: 'p1', name: 'Demo roof', status: 'In Progress', pm: 'Demo PM', address: '1 Demo St' }]);
async function until(fn, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 20000)) { const v = await fn(); if (v) return v; await sleep(300); } return null; }
let A = null, B = null, C = null;
try {
  console.log('A. an Owner: ⚙ Admin → Admin settings → 🔔 Who gets alerts');
  A = await H.computer('Owner', { build, viewport: { width: 1366, height: 900 } });
  ok(await H.signIn(A, OWNER, 30000), 'the Owner signs in');
  await H.waitFor(A, () => !!window._gcNotifyRoute && !!window._gcAdm, null, 45000); await sleep(2000);
  ok(await A.ev(() => (window._gcAdm.sections() || []).some(x => x.id === 'notifyroute')), 'the Admin hub lists 🔔 Who gets alerts');
  await A.ev(() => window._gcNotifyRoute.open());
  const shown = await until(() => A.ev(() => { const b = document.querySelector('[data-nr-box]'); return b && b.querySelectorAll('[data-nr-kind]').length; }), 30000);
  ok(shown === R.KINDS.length, 'every alert kind is listed (' + R.KINDS.length + ')', shown);
  const rows = await A.ev(() => Array.from(document.querySelectorAll('[data-nr-kind]')).map(tr => ({ id: tr.getAttribute('data-nr-kind'), now: tr.querySelector('.now').textContent, sel: !!tr.querySelector('select') })));
  const now = id => (rows.find(r => r.id === id) || {}).now;
  ok(now('sub_signup') === 'Office' && now('supplier_signup') === 'Office', 'new sub / supplier sign-up → "Office"', rows.slice(0, 2));
  ok(now('sub_bid') === "Job's PM / estimator (else Office)" && now('warranty') === "Job's PM / estimator (else Office)", 'a job\'s alerts → "Job\'s PM / estimator (else Office)"');
  ok(now('report_health') === 'Owner 1' && now('report_owner_weekly') === 'Owner 1', 'reports → "Owner 1" (by role slot)');
  ok(now('approval_owner') === 'Owners — one 7 AM digest' && now('big_money') === 'Owner 1 + Owner 2' && !(rows.find(r => r.id === 'emergency') || {}).sel, 'Owners: 7 AM digest, big money, emergency (not changeable here)');
  const big = await A.ev(() => { const i = document.querySelector('[data-nr-big]'); const b = i && i.closest('.big'); return { v: i && i.value, t: b && b.textContent }; });
  ok(big.v === '5000' && /Default \$5,000 — change it any time/.test(big.t), 'the big-money amount: $5,000, shown as editable', big);
  ok(await A.ev(() => !/@/.test(document.querySelector('[data-nr-box]').textContent)), 'no e-mail address on the page (roles only)');
  /* the screenshot: deviceScaleFactor 2 */
  const p = A.page(); const cdp = await p.context().newCDPSession(p);
  await p.setViewportSize({ width: 1366, height: 2400 }); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 2400, deviceScaleFactor: 2, mobile: false }); await sleep(800);
  /* the picture: the section as one page (the app's own scroller clips a tall element) — a copy on a plain sheet, then removed */
  await A.ev(() => { const box = document.querySelector('[data-nr-box]'); const sh = document.createElement('div'); sh.id = 'nr-shot';
    sh.style.cssText = 'position:absolute;left:0;top:0;width:1100px;background:#fff;padding:18px 22px;z-index:2147483646;box-sizing:border-box';
    sh.innerHTML = '<div style="font:800 18px Inter,Arial,sans-serif;color:#0f172a;margin-bottom:6px">⚙ Admin settings → 🔔 Who gets alerts</div>' + box.outerHTML.replace('data-nr-box="1"', '');
    document.body.appendChild(sh); document.documentElement.style.overflow = 'visible'; document.body.style.overflow = 'visible'; window.scrollTo(0, 0); });
  await sleep(500);
  const el = await p.$('#nr-shot');
  if (el) { const bb = await A.ev(() => { const r = document.getElementById('nr-shot').getBoundingClientRect(); return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height }; });
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: Object.assign({ scale: 1 }, bb) });   /* × the device scale 2 */
    fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64')); ok(fs.existsSync(SHOT), 'screenshot (scale 2) → ' + SHOT); }
  await A.ev(() => { const x = document.getElementById('nr-shot'); if (x) x.remove(); document.documentElement.style.overflow = ''; document.body.style.overflow = ''; });
  await cdp.send('Emulation.clearDeviceMetricsOverride'); await p.setViewportSize({ width: 1366, height: 900 });
  /* change + save */
  await p.selectOption('[data-nr-sel="sub_signup"]', 'owner1');
  await p.fill('[data-nr-big]', '7500');
  await p.click('[data-nr-act="save"]');
  const saved = await until(() => SET && SET.targets && SET.targets.sub_signup === 'owner1' && SET.bigMoney === 7500, 15000);
  ok(!!saved, 'Save → the server has sub sign-up = Owner 1 and the amount $7,500', SET);
  const msg = await until(() => A.ev(() => { const m = document.querySelector('[data-nr-msg]'); return m && /Saved/.test(m.textContent) ? m.textContent : ''; }), 8000);
  ok(!!msg, 'a "✓ Saved" line, no pop-up', msg);
  ok(await A.ev(() => (document.querySelector('[data-nr-kind="sub_signup"] .now') || {}).textContent === 'Owner 1'), '"Goes to now" shows the new choice');
  await p.click('[data-nr-act="defaults"]');
  ok(!!(await until(() => SET && !Object.keys(SET.targets).length && SET.bigMoney === 5000, 8000)), 'Back to the defaults → saved');
  ok(!A.dialogs.length, 'no alert() / confirm() / prompt()', A.dialogs);
  const navy = await A.ev(() => { const b = document.querySelector('[data-nr-box]'); const bad = /rgb\(15, 36, 64\)|rgb\(15, 29, 47\)|rgb\(20, 6, 101\)|rgb\(27, 22, 64\)/; return Array.from(b.querySelectorAll('*')).concat([b]).filter(e => { const s = getComputedStyle(e); return bad.test(s.backgroundColor) || bad.test(s.color); }).length; });
  ok(navy === 0, 'no navy in the section', navy);
  const errs = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/.test(e));
  ok(!errs.length, 'no page errors', errs.slice(0, 3));

  console.log('B. the office: no access');
  B = await H.computer('Office', { build, viewport: { width: 1366, height: 900 } });
  ok(await H.signIn(B, OFFICE, 30000), 'the office signs in');
  await H.waitFor(B, () => !!window._gcNotifyRoute, null, 45000); await sleep(1500);
  ok(await B.ev(() => !window._gcAdm || !(window._gcAdm.sections() || []).some(x => x.id === 'notifyroute')), 'the office\'s ⚙ Admin list has no 🔔 Who gets alerts');
  const forced = async X => { await X.ev(() => { const L = window._gcAdmCustom || [], c = L.find(x => x && x.id === 'notifyroute'); const d = document.createElement('div'); d.id = 'nr-force'; document.body.appendChild(d); c.render(d); }); return until(() => X.ev(() => (document.getElementById('nr-force') || {}).textContent || '').then(t => /Only an Owner or an admin/.test(t) ? t : ''), 10000); };
  ok(!!(await forced(B)), 'forced open → "Only an Owner or an admin can open this." (the server answered 403)');
  ok(await B.ev(() => !document.querySelector('#nr-force select')), 'no pickers for the office');
  console.log('C. a PM: no access');
  C = await H.computer('PM', { build, viewport: { width: 1366, height: 900 } });
  ok(await H.signIn(C, PM, 30000), 'the PM signs in');
  await H.waitFor(C, () => !!window._gcNotifyRoute, null, 45000); await sleep(1500);
  ok(!!(await forced(C)), 'a PM forced open → "Only an Owner or an admin"');
  ok(CALLS.filter(c => c.who !== 'Owner' && c.method === 'POST').length === 0, 'the office / PM never saved anything', CALLS);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const X of [A, B, C]) { try { if (X) await X.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
