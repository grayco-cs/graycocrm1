// test_CALQUIET.mjs <build folder>: a person of the office who may prepare payroll but not change the check-run settings signs in and clicks around: no message about a change
//   nobody made; an admin still sends the payday calendar; a real change by that office person still gets the message. Needs GC_HARNESS.
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS).href), B = process.argv[2] || '.'; let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i))); };
const SET = { paidThrough: '2026-12-26', payrollStart: '2026-12-27' };
H.resetCloud(); H.cset('payrollSettings', SET); H.cset('gc_checkrun_settings', { cutoffDay: 3, payDay: 5 });
const go = async (who, acc) => { const A = await H.computer(who, { build: B }); await H.signIn(A, who + '@example.com', 60000); await H.sleep(4000);
  await A.ev(acc => { window.__t = []; const f = window._gcSec2Told; window._gcSec2Told = function(k, c){ window.__t.push(k); return f.apply(this, arguments); }; if (acc) { const S = window.__GC_SEC2, a = Object.assign({}, S.access(), acc); S.access = () => a; const can = S.can; S.can = (op, k) => op === 'write' && /checkrun/.test(k) ? false : can.call(S, op, k); const up = window._supaUpsert; window._supaUpsert = function(k){ if (/checkrun/.test(k)) { window._gcSec2Told(k, 'adminwrite'); return Promise.resolve(false); } return up.apply(this, arguments); }; } }, acc);
  return A; };
const A = await go('office', { known: true, admin: false, payroll: true, office: false, officeDb: false });
await H.sleep(3000); await A.page().mouse.click(400, 4); await A.ev(async () => { await window.idbSet('payrollSettings', { paidThrough: '2026-12-26', payrollStart: '2026-12-27', x: 1 }); if (window._gcSubPay && window._gcSubPay.load) await window._gcSubPay.load(); }); await H.sleep(4000);
const t1 = await A.ev(() => ({ told: window.__t, toast: [...document.querySelectorAll('.gc-sec2-toast')].map(e => e.textContent), cal: !!(window._gcSubPay && window._gcSubPay.dateFor('2027-01-05').ready) })); ok('the office: nothing is sent and no message shows', !t1.told.some(k => /checkrun/.test(k)) && !t1.toast.length, t1); ok('… and this computer still has the payday calendar', t1.cal, t1);
await A.page().mouse.click(400, 4); await A.ev(() => window._supaUpsert('gc_checkrun_settings', { cutoffDay: 2 })); await H.sleep(500); ok('a change a person makes still gets the message', (await A.ev(() => document.querySelectorAll('.gc-sec2-toast').length)) === 1);
console.log('CALQUIET ' + (n - bad) + ' of ' + n); process.exit(bad ? 1 : 0);
