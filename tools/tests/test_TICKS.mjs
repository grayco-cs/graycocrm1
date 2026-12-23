// test_TICKS.mjs <build-dir> — on a phone a checkbox and a round choice can be SEEN: take a photo on a job, "Customer can see this photo?" shows which one is picked,
// pick No → the photo is saved for GrayCo only (12/23: both dots were 0 px wide, on every plain checkbox of the phone app). Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud(); ['leads', 'expenses', 'invs', 'customers'].forEach(k => H.cset(k, []));
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Demo Homeowner', address: '1 Demo St', autoPO: 'T2001', status: 'active', type: 'Residential', contract: 9000, contractSigned: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' }]);
const c = await H.computer('Ph', { build: BUILD, viewport: { width: 390, height: 844 }, mobile: true, isMobile: true, hasTouch: true });
const box = sel => c.ev(sel => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(), q = getComputedStyle(e); return { w: Math.round(r.width), h: Math.round(r.height), look: q.appearance, on: e.checked }; }), sel);
const seen = l => l.length > 0 && l.every(b => b.w >= 18 && b.h >= 18 && b.h <= 40 && b.look !== 'none');
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .fh-job') && !!window._gcPhotos, null, 60000); await H.sleep(3000);
  await c.ev(() => { const d = document.createElement('div'); d.id = 'zz'; d.style.cssText = 'position:fixed;left:10px;top:300px;background:#fff;z-index:9;padding:10px'; d.innerHTML = '<label><input type="checkbox" checked> One</label><label><input type="radio" name="z" checked> Two</label><input type="text" id="zzt">'; document.body.appendChild(d); }); await H.sleep(600);
  let b = await box('#zz input[type=checkbox],#zz input[type=radio]'); ok(seen(b), 'a plain checkbox and a round choice are visible on a phone', b); ok((await box('#zzt'))[0].h >= 44, 'a text box is still finger-size', await box('#zzt')); await c.ev(() => document.getElementById('zz').remove());
  await c.ev(() => window._gcPhotos.open('P1', { camera: true })); await H.sleep(1500); if (!(await c.page().locator('#gcu-capf').count())) await c.page().locator('#gcuOv [data-a=camera]').first().click(); await H.sleep(800);
  const jpg = await c.ev(() => { const v = document.createElement('canvas'); v.width = 800; v.height = 600; const x = v.getContext('2d'); x.fillStyle = '#c63'; x.fillRect(0, 0, 800, 600); return v.toDataURL('image/jpeg', .8).split(',')[1]; });
  await c.page().locator('#gcu-capf').setInputFiles({ name: 'site.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
  await H.waitFor(c, () => !!document.querySelector('.gc-custq input'), null, 20000); await H.sleep(2500); b = await box('.gc-custq input'); ok(seen(b) && b.filter(x => x.on).length === 1, '"Customer can see this photo?": both choices show, one is picked', b);
  await c.page().locator('.gc-custq label', { hasText: 'No — GrayCo only' }).tap(); b = await box('.gc-custq input'); ok(!b[0].on && b[1].on, 'a tap on No picks it', b); if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/ticks.png' });
  await c.page().locator('[data-gc-custq-ok]').tap(); let ph; for (let i = 0; i < 80 && !ph; i++) { ph = (H.cget('gc_photos') || []).find(x => x && x.jobId === 'P1'); await H.sleep(500); }
  ok(!!ph, 'Upload: the photo reaches the cloud', H.cget('gc_photos')); ok(ph && !(ph.portalShare === true || ph.portal === true || ph.shared === true || ph.customer === true), '… for GrayCo only', ph); ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.message || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`TICKS ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
