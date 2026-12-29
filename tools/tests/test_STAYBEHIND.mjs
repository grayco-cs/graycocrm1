// test_STAYBEHIND.mjs <build> [pictures] — owner 12/29 (picture of the Projects page with the Google Drive box and "Also waiting" on top): "shouldnt be on every page".
// Opens Approvals and To-Do from the left menu, then the other pages. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))); };
const ME = Object.keys(ACCOUNTS).find(k => ACCOUNTS[k].role === 'admin');
resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ME, role: 'Admin', active: true }]);
cset('projects', [1, 2, 3].map(n => ({ id: 'P' + n, name: 'Sample Job ' + n, client: 'Sample Client ' + n, address: n + ' Sample St', status: 'Active', stage: 'Active', createdAt: new Date().toISOString() })));
onFn('bid-hub', ({ body }) => body.op === 'drivepub' ? { ok: true, steps: 'In Drive: Share.', waiting: [{ key: 'k1', where: 'Sample Track', file: 'Sample documents', url: 'https://drive.google.com/file/d/x/view' }] } : { ok: true });
const A = await computer('owner', { build, viewport: { width: 1440, height: 900 } }), P = A.page(); ok(await signIn(A, ME, 60000), 'signed in'); await sleep(6000);
const go = async t => { const b = P.locator('nav button:visible, aside button:visible, nav a:visible, [class*="sidebar"] button:visible, [class*="gc-side"] button:visible').filter({ hasText: t }).first(); await b.click({ timeout: 8000 }); await sleep(900); };
const see = () => A.ev(() => ['[data-drivepub-card]', '#gc-tt2'].map(q => { const e = document.querySelector(q); return !!(e && e.getClientRects().length); }));
try {
  await go(/Approvals/); ok(await waitFor(A, () => { const e = document.querySelector('[data-drivepub-card]'); return !!(e && e.getClientRects().length); }, null, 15000), 'Approvals shows the Drive box');
  for (const t of [/Projects/, /Leads/, /Dashboard/]) { await go(t); let s = await see(); ok(!s[0], t + ' right after Approvals: no Drive box', s); if (SHOTS) await P.screenshot({ path: SHOTS + '/' + t.source + '.png' }); await go(/Approvals/); await sleep(1500); s = await see(); ok(s[0], 'back on Approvals: there again', s); }
  await go(/To-?Do/i); await A.ev(() => { const m = document.getElementById('_todoMount'); const d = document.createElement('div'); d.id = 'gc-qa'; d.innerHTML = '<button data-mn="needs">Needs a job (20)</button>'; m && m.parentElement.appendChild(d); });
  ok(await waitFor(A, () => { const e = document.getElementById('gc-tt2'); return !!(e && e.getClientRects().length); }, null, 9000), 'To-Do shows "Also waiting"');
  await go(/Projects/); const s = await see(); ok(!s[0] && !s[1], 'Projects right after To-Do: neither', s);
} catch (e) { ok(false, 'stopped: ' + String(e.message).split('\n')[0]); }
ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3)); await A.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
