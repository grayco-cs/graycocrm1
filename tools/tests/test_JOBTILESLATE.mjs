// test_JOBTILESLATE.mjs <build-dir> — a superintendent opens a job on the phone while the CRM is still loading: the last part of the job page (patch JOBINFO)
// arrives after the job is open. Its tiles must still come out from under "➕ More for this job" (📝 Updates & notes, one tap), with nothing done twice.
// Offline harness, made-up people. SHOTS=<folder>.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href); let bad = 0, n = 0;
const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); }, at = new Date(Date.now() - 864e5).toISOString(), ME = 'demo.super@example.com';
H.resetCloud(); H.ACCOUNTS[ME] = { id: 'u-super', name: 'Demo Super', role: 'staff' }; H.cset('users', [{ id: 'n-super', name: 'Demo Super', email: ME, role: 'Superintendent', payType: 'salary', active: true }]);
H.cset('projects', [{ id: 'J1', name: 'Sample Kitchen', client: 'Pat Sample', phone: '9015550100', address: '10 Sample St, Memphis, TN', status: 'active', type: 'Residential', pm: 'Demo Pm', superintendent: 'Demo Super', superEmail: ME, super: 'Demo Super', companyId: 'construction', createdAt: at, updatedAt: at }]);
/* the last part "has not arrived yet": its own once-only mark is set, then taken away and the part is run */
const c = await H.computer('JTL', { build, mobile: true, init: [() => { window.__GC_PATCH_JOBINFO__ = true; try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] });
try {
  await H.signIn(c, ME, 9000); for (let i = 0; i < 2; i++) { await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).some(p => p.id === 'J1') && window._gcJobDashboard && window._gcJobUpdates && window._gcFieldMore), null, 120000); await H.sleep(5000); }   /* twice: the CRM loads itself again after the first sign-in */
  const tile = () => c.ev(() => { const t = document.querySelector('#_gcJobDash ._jdAct[data-fn="update"]'); if (!t) return null; t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { h: r.height, hit: !!e && t.contains(e), more: !!document.querySelector('#_gcJobDash [data-fm-more]'), info: document.querySelectorAll('#_gcJobDash .gcji-cc').length }; });
  await c.ev(() => window._gcJobDashboard('J1')); await H.sleep(1500); const a = await tile(); ok('(the situation) the job is open, the last part has not arrived: the tile is folded away', !!a && !a.h && a.more, a);
  await c.ev(() => { window.__GC_PATCH_JOBINFO__ = false; const x = document.createElement('script'); x.textContent = document.getElementById('gc-patch-jobinfo').textContent; document.head.appendChild(x); }); await H.sleep(2500);
  const b = await tile(); ok('the last part arrives: 📝 Updates & notes is on the open job page, big enough to tap', !!b && b.h >= 44 && b.hit && !b.more, b); ok('one customer row, not two', !!b && b.info === 1, b);
  if (process.env.SHOTS) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'jobtileslate.png') });
  await c.page().locator('#_gcJobDash ._jdAct[data-fn="update"]').first().tap({ timeout: 5000 }).catch(() => 0); await H.sleep(1200);
  ok('a tap opens its page', await c.ev(() => !!document.getElementById('_gcJobUpd')));
} catch (e) { ok('ran to the end', false, String(e && e.stack || e)); }
console.log((bad ? 'FAILED ' + bad : 'ALL PASS') + ' of ' + n); process.exit(bad ? 1 : 0);
