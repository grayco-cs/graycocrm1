// test_STAYIN.mjs <build-dir> — patch STAYIN in the browser (offline harness, Chromium; made-up people only; nothing leaves this computer).
// The auto clock-out's server rules are tested in test_STAYIN_fn.mjs.
//   A. stay signed in: the CRM opened after 3 days unused (and an old gc_idle_hours on the device) → still signed in, no sign-in screen
//   B. a renewal refused with "already used" (the phone's wake-up / another tab) → not signed out; tried again → signed in, a fresh token
//   C. a renewal refused because the person was banned / signed out everywhere (TERMINATE, 🔒 Lock) → signed out, as before
//   D. 🕐 Timesheets: an auto clock-out shows "⏱ auto clock-out (left after 5 PM)" (amber, not navy) by its OUT time; "· edited" after the office
//      changed it; 💵 Payroll → Settings has "Auto clock-out: minutes idle after 5 PM" (30) and saves it; ⚡ Automations lists it
//   E. no page errors
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_STAYIN.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const OWN = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com';
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[OWN].name, email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: H.ACCOUNTS[PM].name, email: PM, role: 'Field', payType: 'hourly', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1', name: 'Demo Job', client: 'Sample Client', address: '1 Demo St', pm: H.ACCOUNTS[OWN].name, status: 'Active' }]);
H.cset('timesheets', [
  { id: 'TS_A', user: H.ACCOUNTS[PM].name, date: '2026-12-08', clockIn: '08:00', actualIn: '07:58', clockOut: '17:42', manual: false, autoOut: true, autoOutWhy: 'auto clock-out (left after 5 PM)', autoOutLast: '17:42', autoOutIdleMin: 30, updatedAt: '2026-12-09T00:15:00.000Z' },
  { id: 'TS_B', user: H.ACCOUNTS[PM].name, date: '2026-12-07', clockIn: '08:00', clockOut: '16:30', manual: true, autoOut: true, autoOutLast: '15:02', updatedAt: '2026-12-08T00:15:00.000Z' },
  { id: 'TS_C', user: H.ACCOUNTS[PM].name, date: '2026-12-04', clockIn: '08:00', clockOut: '16:00', manual: false, updatedAt: '2026-12-05T00:15:00.000Z' }]);
const st = A => A.ev(() => { let m = null, tk = ''; try { m = window.__GC_AUTH__.mode(); } catch (e) {} try { tk = JSON.parse(localStorage.getItem('gc_auth_v1')).access_token; } catch (e) {}
  return { mode: m, tk, email: window.__GC_AUTH__ ? window.__GC_AUTH__.email() : '', gate: !!document.getElementById('gc-auth-email'), msg: (document.getElementById('gc-auth-msg') || {}).textContent || '' }; });

const A = await H.computer('phone', { build, mobile: true });
let REFUSE = null, renewals = 0;
await A.ctx.route(u => new URL(u).pathname === '/auth/v1/token', async r => {
  if (!/refresh_token/.test(new URL(r.request().url()).search)) return r.fallback();
  renewals++;
  if (REFUSE && REFUSE.n > 0) { REFUSE.n--; return r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(REFUSE.body) }); }
  return r.fallback();
});
try {
  ok(await H.signIn(A, PM), 'signed in on the phone');
  await H.sleep(3000);
  /* A. three days unused, an old idle-hours setting on the device */
  await A.ev(() => { localStorage.setItem('gc_auth_last_active', String(Date.now() - 3 * 864e5)); localStorage.setItem('gc_idle_hours', '0.001'); });
  await A.goto(); await H.sleep(6000);
  let s = await st(A);
  ok(!s.gate && s.email === PM && (s.mode === 'online' || s.mode === 'offline'), 'opened after 3 days unused: still signed in (no "Signed out after … hours without use")', s);
  await H.sleep(62000);   /* the old 60-second idle check would have fired here */
  s = await st(A);
  ok(!s.gate && s.email === PM, 'a minute later (the old idle check): still signed in', s);

  /* B. refused with "already used" once → tried again → signed in */
  REFUSE = { n: 1, body: { code: 400, error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' } };
  const tk0 = s.tk, r0 = renewals;
  await A.ev(() => window.__GC_AUTH__.renew());
  s = await st(A);
  ok(!s.gate && s.email === PM, 'refused "already used": NOT signed out (working from this phone\'s copy)', s);
  let t0 = Date.now(); while (Date.now() - t0 < 12000) { s = await st(A); if (s.mode === 'online' && s.tk !== tk0) break; await H.sleep(300); }
  ok(s.mode === 'online' && s.tk && s.tk !== tk0 && !s.gate && renewals - r0 === 2, 'tried again a few seconds later → signed in with a fresh token', [s, renewals - r0]);

  /* the phone wakes with the token run out → renewed on coming back to the front */
  await A.ev(() => { const j = JSON.parse(localStorage.getItem('gc_auth_v1')); j.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem('gc_auth_v1', JSON.stringify(j)); });
  await A.goto(); await H.sleep(5000);
  s = await st(A);
  ok(!s.gate && s.email === PM && s.mode === 'online', 'opened with the token run out (asleep overnight) → renewed, signed in', s);

  /* C. banned / signed out everywhere → signed out as before */
  REFUSE = { n: 5, body: { code: 400, error_code: 'user_banned', msg: 'User is banned' } };
  await A.ev(() => window.__GC_AUTH__.renew());
  t0 = Date.now(); while (Date.now() - t0 < 6000) { s = await st(A); if (s.gate) break; await H.sleep(200); }
  ok(s.gate && /sign-in has ended/i.test(s.msg), 'refused "banned" (TERMINATE / Lock / Sign out everywhere) → the sign-in screen at once', s);
  REFUSE = null;
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
const errsA = A.errs.slice();
await A.close();

/* D. the office's view */
const B = await H.computer('desk', { build });
try {
  ok(await H.signIn(B, OWN), 'an Owner signed in on a computer');
  await H.sleep(5000);
  await B.ev(() => window._gcOpenTimesheets());
  await H.sleep(1500);
  const t = await B.ev(() => { const rows = [...document.querySelectorAll('#_tsTable tr[data-id]')].map(tr => { const c = tr.querySelector('[data-ts-auto]'); return { id: tr.getAttribute('data-id'), out: tr.children[3] && tr.children[3].textContent, chip: c ? c.textContent : '', title: c ? c.title : '', bg: c ? getComputedStyle(c).backgroundColor : '' }; });
    return { rows, sw: document.documentElement.scrollWidth - innerWidth }; });
  const a = t.rows.find(r => r.id === 'TS_A'), b = t.rows.find(r => r.id === 'TS_B'), c = t.rows.find(r => r.id === 'TS_C');
  ok(a && /17:42/.test(a.out) && a.chip === '⏱ auto clock-out (left after 5 PM)' && /30 minutes after 5 PM/.test(a.title) && /17:42/.test(a.title), '🕐 Timesheets: the auto clock-out is labeled by its OUT time (why in the tooltip)', a || t);
  ok(a && a.bg === 'rgb(254, 243, 199)', 'the label is amber (not navy)', a && a.bg);
  ok(b && /· edited/.test(b.chip) && c && !c.chip, 'the office\'s edit shows "· edited"; an ordinary entry has no label', [b, c]);
  await B.ev(() => { const x = document.getElementById('_tsClose'); if (x) x.click(); });
  await B.ev(() => window._gcOpenPayrollTab('settings'));
  let inp = null; const t1 = Date.now(); while (Date.now() - t1 < 10000) { inp = await B.ev(() => { const i = document.querySelector('[data-set="autoOutIdleMin"]'); return i ? { v: i.value, label: i.closest('tr').textContent } : null; }); if (inp) break; await H.sleep(300); }
  ok(inp && inp.v === '30' && /Auto clock-out: minutes idle after 5 PM/.test(inp.label), '💵 Payroll → Settings: "Auto clock-out: minutes idle after 5 PM" = 30', inp);
  await B.ev(() => { const i = document.querySelector('[data-set="autoOutIdleMin"]'); i.value = '45'; document.getElementById('_setSave').click(); });
  let saved = null; const t2 = Date.now(); while (Date.now() - t2 < 10000) { saved = H.cget('payrollSettings'); if (saved && saved.autoOutIdleMin === 45) break; await H.sleep(300); }
  ok(saved && saved.autoOutIdleMin === 45, '… changed to 45 and saved (payrollSettings.autoOutIdleMin, what the server reads)', saved);
  const reg = await B.ev(() => { const r = window._gcAutoReg; const a = r && r.BY && r.BY.auto_clockout; return a ? { name: a.name, on: r.defaults().auto_clockout } : null; });
  ok(reg && reg.name === 'Auto clock-out after 5 PM' && reg.on === true, '⚡ Automations: "Auto clock-out after 5 PM" (ON by default)', reg);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
ok(!errsA.length && !B.errs.length, 'no page errors', errsA.concat(B.errs).slice(0, 5));
await B.close(); await B.b.close();
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
