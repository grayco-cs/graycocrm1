// test_LEADCHIPS.mjs <build-dir>: Leads on a phone and on a computer: every filter in 🔎 Filter really filters and stays on the
// Leads page. (An old left-menu shortcut took the small "Bids" button for the old Bid Board page: hidden or near the left edge.)
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(process.argv[2] || '.', 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); };
const build = path.resolve(process.argv[2] || '.'), D = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Client', status: 'Active', createdAt: D(-5), updatedAt: D(-1) }]);
H.cset('leads', [['B1', 'Demo School Roof', 'Commercial'], ['B2', 'Demo City Hall', 'Commercial'], ['R1', 'Demo Kitchen', 'Residential']].map(([id, name, t], i) => ({ id, name, type: t, leadType: t, stage: 'New Lead', source: t === 'Commercial' ? 'BuildingConnected' : 'Website', bidDue: t === 'Commercial' ? D(5 + i) : '', createdAt: D(-1), updatedAt: D(-1) })));
for (const [who, opt] of [['phone', { mobile: true }], ['computer', {}]].filter(x => !process.env.WHO || x[0] === process.env.WHO)) {
  const c = await H.computer('lc-' + who, Object.assign({ build }, opt)); await H.signIn(c, ADM, 9000);
  await H.waitFor(c, () => !!window._gcLeadsHub && (window._crm && window._crm.projects || []).length > 0, null, 60000); await H.sleep(2500);
  await c.ev(() => window._setView('leads')); await H.waitFor(c, () => !!document.querySelector('#gc-leads-hub [data-gclu-chip]'), null, 30000); await H.sleep(1200);
  const st = () => c.ev(() => ({ view: localStorage.getItem('grayco_view'), hub: !!document.querySelector('#gc-leads-hub'), on: [...document.querySelectorAll('#gc-leads-hub [data-gclu-chip].on')].map(b => b.dataset.gcluChip) }));
  for (const k of ['bids', 'res', 'un', 'wk']) {
    const chip = c.page().locator('#gc-leads-hub [data-gclu-chip="' + k + '"]').first();
    if (!await chip.isVisible().catch(() => false)) { await c.page().locator('#gc-leads-hub [data-gclu-fil]').first().click({ timeout: 5000 }).catch(() => {}); await H.sleep(400); }
    await chip.click({ timeout: 6000 }).catch(e => ok(false, who + ': the ' + k + ' filter can be tapped', String(e).slice(0, 200))); await H.sleep(1600);
    const a = await st(); ok(a.view === 'leads' && a.hub && a.on.includes(k), who + ': ' + k + ' filters and stays on Leads', a);
    if (!a.hub) { await c.ev(() => window._setView('dashboard')); await H.sleep(600); await c.ev(() => window._setView('leads')); await H.sleep(2500); }
    await c.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gclu-clear]'); if (b) b.click(); }); await H.sleep(500);
  }
}
console.log('LEADCHIPS ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
