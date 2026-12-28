// test_FULLJOB.mjs [repo] — 12/28: a PM on the phone: Home → My Jobs → a job → "Open the full job page". The Projects list came up instead of the job.
// Made-up people and jobs only.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href), { sleep } = H;
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
let pass = 0, fail = 0; const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
H.resetCloud(); H.cset('users', [{ id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary' }]);
H.cset('projects', ['Sample Kitchen', 'Sample Roof'].map((name, i) => ({ id: 'P' + i, autoPO: 'R' + i, po: 'R' + i, name, client: 'Kim Sample', address: '2' + i + ' Sample Rd, Memphis, TN', pm: 'Demo PM', status: 'active', contract: 1000 })));
for (const k of ['customers', 'leads', 'estimates', 'schedule', 'dailyLogs', 'cos', 'invs', 'expenses', 'punch', 'projectDocs', 'timesheets']) H.cset(k, []);
const A = await H.computer('PM', { build, mobile: true }), p = A.page(); await H.signIn(A, PM, 30000); await H.waitFor(A, () => (window._crm && window._crm.projects || []).length === 2 && !!document.querySelector('#gc-fh-tabs [data-t="jobs"]'), null, 40000); await sleep(3000);
await p.evaluate(() => document.querySelector('#gc-fh-tabs [data-t="jobs"]').click()); await sleep(1500);
await p.evaluate(() => { const b = [...document.querySelectorAll('button,[role=button]')].filter(e => e.getClientRects().length && /^Sample Kitchen/.test(e.innerText.trim())).pop(); b && b.click(); });
await H.waitFor(A, () => !!document.querySelector('#_gcJobDash [data-pj-full]'), null, 15000); await sleep(800);
const slow = await p.context().newCDPSession(p); await slow.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.SLOW || 10) });   /* an older phone */
for (let i = 0; i < 20 && !(await p.evaluate(() => { const b = document.querySelector('#_gcJobDash [data-pj-full]'); if (b) b.click(); return !!b; })); i++) await sleep(300); const t0 = Date.now(); let at = 0;
const there = () => p.evaluate(() => { const m = document.querySelector('main'); return !!m && /All Projects/.test(m.innerText) && [...m.querySelectorAll('h1')].some(h => /Sample Kitchen/.test(h.textContent)) && !document.getElementById('_gcJobDash'); });
while (Date.now() - t0 < 12000) { if (await there()) { at = Date.now() - t0; break; } await sleep(150); }
ok(at > 0, 'the full page of that job opens', await p.evaluate(() => (document.querySelector('main') || document.body).innerText.slice(0, 200))); if (at) console.log('     after ' + at + ' ms');
await sleep(5000); ok(await there(), 'and it stays');
await p.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(e => /All Projects/.test(e.textContent)); b && b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b && b.click(); }); await sleep(2500);
ok(!(await there()), '"All Projects" goes to the list; the job does not come back by itself');
console.log(`FULLJOB: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
