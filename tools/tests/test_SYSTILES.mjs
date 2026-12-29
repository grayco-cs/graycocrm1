// test_SYSTILES.mjs <build> — owner 12/29: "none of these click" (GrayCo Systems). Every tile is pressed: each one opens something. Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))); };
const ME = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-wesley'); resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ME, role: 'Admin', active: true }]);
const A = await computer('sys', { build: path.resolve(process.argv[2] || '.'), viewport: { width: 1518, height: 916 } }), P = A.page(); ok(await signIn(A, ME, 40000), 'signed in');
await waitFor(A, () => !!(window._setView && window._gcSys && window._crm && !document.getElementById('gc-boot-cover')), null, 60000); await sleep(2500);
await P.locator('aside').getByText('GrayCo Systems').first().click(); await waitFor(A, () => !!document.querySelector('#gc-sys-sys .tile'), null, 15000);
await P.evaluate(() => { window.__o = []; window.open = u => { window.__o.push(String(u)); return null; }; window.prompt = () => { window.__o.push('ask'); return null; }; });
const ks = await P.evaluate(() => Array.from(document.querySelectorAll('#gc-sys-sys .tile')).map(x => x.getAttribute('data-k'))); ok(ks.length > 20, ks.length + ' tiles');
const dead = [];
for (const k of ks) {
  if (await A.ev(() => localStorage.getItem('grayco_view')) !== 'systems' || !(await P.locator('#gc-sys-sys [data-k="' + k + '"]').count())) { await A.ev(() => window._setView('systems')); await waitFor(A, k0 => !!document.querySelector('#gc-sys-sys [data-k="' + k0 + '"]'), k, 8000); }
  await A.ev(() => { window.__o = []; window.__kids = Array.from(document.body.children); });
  await P.evaluate(k0 => document.querySelector('#gc-sys-sys [data-k="' + k0 + '"]').click(), k); await sleep(500);
  const r = await A.ev(() => { const add = Array.from(document.body.children).filter(x => window.__kids.indexOf(x) < 0), v = localStorage.getItem('grayco_view'), on = !!document.querySelector('#gc-sys-sys'); const m = document.getElementById('gcsys-modal'); const hit = window.__o.length || v !== 'systems' || !on || add.length || (m && getComputedStyle(m).display !== 'none'); add.forEach(x => x.remove()); return !!hit; });
  if (!r) dead.push(k); await A.ev(() => { try { window._gcSys.closeModal(); } catch (e) {} });
}
ok(!dead.length, 'every tile opens something', dead); await A.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
