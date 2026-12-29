/* PAINTPICK: an estimator in Estimate Builder → Calculators → Paint: picks a paint from the list, then adds a new one with +.
   Each time the $/gal must fill in, and no error may appear.   node tools/tests/test_PAINTPICK.mjs <build-dir> [shots] */
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const SHOT = process.argv[3]; let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 300) : '')); };
H.resetCloud(); const WHO = 'demo_293@example.com';
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'demo_29@example.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Estimator', email: WHO, role: 'Estimator', active: true }]);
const c = await H.computer('paint', { build: process.argv[2] || '.' }); const errs = []; c.page().on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
try {
  await H.signIn(c, WHO, 12000); await H.sleep(5000);
  await c.ev(() => window._setView('estbuilder')); await H.sleep(4000);
  await c.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /calc/i.test(x.textContent)); t && t.click(); }); await H.sleep(1200);
  await c.ev(() => { matLog.push({ id: 'mPaintA', desc: 'Demo Eggshell 5 gal', cost: 41.25, cat: 'Paint' }); addPtZone(); }); await H.sleep(2500);
  const Z = () => c.ev(() => { const z = ptZones[0]; return z && { rate: z.matRate, desc: z.matDesc || '', box: !!document.getElementById('pt-ml-' + z.id) }; });
  ok('the paint area is on the screen', (await Z()).box); const first = errs.length;
  await c.ev(() => { const z = ptZones[0], i = document.querySelector('input[list="pt-ml-' + z.id + '"]'); i.value = 'Demo Eggshell 5 gal'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await H.sleep(700);
  let z = await Z(); ok('picking a paint fills in its $/gal', z.rate === 41.25 && z.desc === 'Demo Eggshell 5 gal', z);
  await c.ev(() => { document.body.click(); }); await H.sleep(1500);
  const opened = await c.ev(() => { const z = ptZones[0], i = document.querySelector('input[list="pt-ml-' + z.id + '"]'); i.value = ''; const b = i.nextElementSibling; if (!b || b.tagName !== 'BUTTON') return false; b.click(); return !!document.getElementById('_nmSave'); });
  ok('+ opens the new material window', opened);
  if (opened) { await c.page().fill('#_nmName', "Demo Painter's Satin"); await c.page().fill('#_nmPrice', '36.5'); await c.ev(() => { const s = document.getElementById('_nmCat'); s.value = 'Paint/Primer/Caulk'; });
    if (SHOT) await c.page().screenshot({ path: SHOT + '/paint-new.png' });
    await c.page().click('#_nmSave'); await H.sleep(1500); z = await Z(); ok('adding a new paint puts it on the area with its $/gal', z.rate === 36.5 && /Painter's Satin/.test(z.desc), z); }
  ok('no error on the way', errs.length === first, errs.slice(first));
  if (SHOT) await c.page().screenshot({ path: SHOT + '/paint-after.png' });
} catch (e) { ok('the test ran to its end', false, String(e && e.message)); }
console.log(bad ? 'FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
