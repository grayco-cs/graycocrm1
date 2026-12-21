// test_LSBIG.mjs <build-dir> [shot-dir] — owner 12/21, a screenshot: "📴 376 changes saved on this device — will send when the connection is
// fixed", "why isn't this working". A CRM page left open while newer versions went live, 376 changes on it, then a refresh. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const N = 376, OWNER = 'owner.lsbig@grayco-cs.com'; ACCOUNTS[OWNER] = { id: 'u-lsbig', name: 'Demo Owner LB', role: 'admin' };
const old = new Date(Date.now() - 3 * 864e5).toISOString();
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner LB', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', Array.from({ length: 400 }, (_, i) => ({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo Customer ' + i, address: i + ' Demo St', type: 'Residential Reno', pm: 'Demo Owner LB', status: 'Active', updatedAt: old })));
['leads', 'schedule', 'invoices', 'projectDocs'].forEach(k => cset(k, [])); cset('gc_tombstones', {});
H.onFn('localsafe', () => ({ ok: true }));
const landed = () => (cget('projects') || []).filter(p => p.endDate === '2027-01-20').length;
const chip = A => A.ev(() => { const c = document.getElementById('gc-ls-chip'); return c ? c.textContent : ''; });
let A = null;
try {
  A = await computer('OwnerDesk', { build, init: () => { try { localStorage.setItem('gc_bootwatch_off', '1'); } catch (e) {} } });
  let VER = null; const p = A.page();
  await p.route(/\/version\.txt/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER }) : r.fallback());
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  const up = () => waitFor(A, () => (window._crm && window._crm.projects || []).length >= 400 && !!window._gcLocalSafe, null, 60000);
  await up();
  VER = String(await A.ev(() => window.__GC_BUILD_ID__)).replace(/^(\d+)\.(\d+)/, (_, a, b) => a + '.' + (+b + 1));   /* a newer version went live */
  await p.reload({ waitUntil: 'domcontentloaded' }); await up();
  await waitFor(A, () => window._gcStaleGate && window._gcStaleGate.state() === 'stale', null, 40000); await sleep(4000);
  await p.keyboard.press('Shift');
  await A.ev(n => { const o = {}; for (let i = 0; i < n; i++) o['P' + i] = q => { q.endDate = '2027-01-20'; }; return window._gcSubHub.saveProjects(o, { person: true }).then(() => 1); }, N);
  ok(await waitFor(A, n => window._gcLocalSafe.pending().filter(e => e.k === 'projects').length >= n, N, 40000), N + ' changes are kept on the device');
  const c = await waitFor(A, () => { const e = document.getElementById('gc-ls-chip'); return e ? e.textContent : ''; }, null, 20000);
  ok(/refresh this page to send them/.test(c || ''), 'the message says what to do (refresh), not "connection"', c);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'chip.png') });
  ok(landed() === 0, 'none are in the cloud yet');
  VER = null; const t = Date.now(); await p.reload({ waitUntil: 'domcontentloaded' });
  let done = 0; while (Date.now() - t < 170000 && !done) { if (landed() === N && await A.ev(() => !!window._gcLocalSafe && window._gcLocalSafe.pending().length === 0).catch(() => false)) done = Math.round((Date.now() - t) / 1000); await sleep(1000); }
  ok(done, 'after one refresh all ' + N + ' are in the cloud and the queue is empty (' + done + ' s)', { landed: landed(), left: await A.ev(() => window._gcLocalSafe.pending().length), chip: await chip(A) });
  ok((cget('projects') || []).length === 400, 'no job is lost', (cget('projects') || []).length);
  await sleep(2000); ok(!(await chip(A)), 'the message is gone', await chip(A));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
try { await A.close(); } catch (e) {}
console.log(`LSBIG ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
