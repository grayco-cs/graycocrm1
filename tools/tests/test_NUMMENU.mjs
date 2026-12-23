// test_NUMMENU.mjs <build-dir> — on a phone, tap the customer's number on a job page: the little menu (Call · Text from GrayCo number · Copy) opens OVER the job;
// the job page stays there behind it (12/23: the see-through backdrop was made a full page, so the job looked closed: blank screen with "‹ Back"). Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud(); ['leads', 'expenses', 'invs'].forEach(k => H.cset(k, []));
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]); H.cset('customers', [{ id: 'c1', name: 'Demo Homeowner', phone: '901-555-1234' }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Demo Homeowner', clientPhone: '901-555-1234', address: '1 Demo St', autoPO: 'T2001', status: 'active', type: 'Residential', contract: 9000, contractSigned: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' }]);
const c = await H.computer('Ph', { build: BUILD, viewport: { width: 390, height: 844 }, mobile: true, isMobile: true, hasTouch: true });
/* what a person sees: is there a solid layer between the job page and the eye? */
const see = () => c.ev(() => { const L = document.elementsFromPoint(195, 200), d = document.getElementById('_gcJobDash'); const over = L.slice(0, L.findIndex(e => d && d.contains(e))); return { job: L.some(e => d && d.contains(e)), solid: over.filter(e => { const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(e).backgroundColor), a = m && m[1].split(',')[3]; return m && (a === undefined || +a > .6); }).map(e => e.className || e.id), bar: !!document.querySelector('.gcpt-back .gc-pu-bar'), menu: !!document.querySelector('.gcpt-menu'), box: !!document.querySelector('.gcpt-box') }; });
const number = async () => { const l = c.page().locator('#_gcJobDash a[href^="tel:"]').first(); await l.scrollIntoViewIfNeeded(); await l.tap(); await H.sleep(1500); };
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .fh-job'), null, 60000); await H.sleep(3000);
  await c.page().locator('#_gcJobPick .fh-job').first().tap({ position: { x: 60, y: 20 } }); await H.waitFor(c, () => !!document.querySelector('#_gcJobDash a[href^="tel:"]'), null, 20000); await H.sleep(1500);
  await number(); let q = await see(); ok(q.menu, 'tapping the number opens the menu', q); ok(q.job && !q.solid.length && !q.bar, 'the job page is still there behind the menu', q); if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/nummenu.png' });
  await H.sleep(4000); q = await see(); ok(q.menu && !q.solid.length && !q.bar, '… and it stays that way', q);
  await c.page().touchscreen.tap(195, 200); await H.sleep(800); q = await see(); ok(!q.menu && q.job && !q.solid.length, 'a tap outside closes only the menu: back on the job', q);
  await number(); await c.page().locator('.gcpt-menu button', { hasText: 'Text from GrayCo number' }).tap(); await H.sleep(2500); q = await see(); ok(q.box && !q.solid.length && !q.bar, 'the text box opens over the job too', q); if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/nummenu_text.png' });
  await c.page().locator('.gcpt-box [data-px="close"]').last().tap(); await H.sleep(800); q = await see(); ok(!q.box && q.job && !q.solid.length, 'Cancel: back on the job', q); ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.message || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`NUMMENU ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
