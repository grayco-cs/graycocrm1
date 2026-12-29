// test_HOMESTAY.mjs <build-dir> — found 12/29: on a slow phone Home opened by itself over the page just opened.
// A PM on a phone picks a page; the phone view is drawn again a moment later (what a slow start does): the page stays. Home still opens Home.
import path from 'path';
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs')), { computer, signIn, sleep, ACCOUNTS, cset, resetCloud, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + '  ' + JSON.stringify(i)); } };
const PM = 'demo_29@example.com', NOW = new Date().toISOString(); resetCloud();
cset('users', [{ id: 'u1', name: 'Demo PM', email: PM, role: 'Project Manager' }]); if (H.SS && H.SS.staff) H.SS.staff[PM] = { profile: null };
cset('projects', [1, 2, 3, 4].map(i => ({ id: 'J' + i, name: 'Demo Job ' + i, client: 'Demo ' + i, address: i + ' Demo St, Memphis, TN 38104', status: 'Active', type: 'Bath', pm: 'Demo PM', createdAt: NOW, updatedAt: NOW })));
const A = await computer('phone', { build: path.resolve(process.argv[2] || '.'), mobile: true }); await signIn(A, PM, 90000);
await waitFor(A, () => document.querySelectorAll('#_gcAppTabs ._gcAppTab').length > 2, null, 60000); await sleep(4000);
const home = () => A.ev(() => { const h = document.querySelector('#_gcJobPick,#_gcFieldHomeOv'); return !!(h && h.getClientRects().length); });
const again = async () => { await A.ev(() => document.documentElement.classList.remove('_fieldmode')); await sleep(2600); await A.ev(() => document.documentElement.classList.add('_fieldmode')); await sleep(4500); };
ok(await home(), '1 Home comes first after signing in');
const leave = ago => A.ev(a => { const h = document.querySelector('#_gcJobPick'); if (h) h.remove(); window._setView('leads'); window.__gcPageTap = 0; window.__gcFhLeft = a ? Date.now() - a : 0; }, ago);
await leave(20000); await again(); ok(!await home(), '2 a page picked on Home 20 seconds ago: Home does not come back over it');
await leave(0); await again(); ok(await home(), '3 nobody touched anything: Home comes up as before');
await leave(0); await sleep(500); await A.page().touchscreen.tap(200, 420); await sleep(800); await again(); ok(!await home(), '4 the same for a page the person just tapped on');
await leave(0);
if (process.env.GC_SHOTS) await A.page().screenshot({ path: process.env.GC_SHOTS + '/homestay.png' });
await A.ev(() => window._gcJobPicker()); await sleep(1500); ok(await home(), '5 the Home button still opens Home');
console.log('HOMESTAY ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
