// Browser test of 📷 Match photo: add photos, overlay / side by side, save and restore the view, send a photo to the
// 2D plan, Google Earth links, and photos kept with the job. Run from the repo root with python3 -m http.server 8765:
//   node planbuilder/tests/photomatch.smoke.cjs [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
const URL = process.env.PB_URL || 'http://localhost:8765/planbuilder/';
const shots = process.argv[2];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project, null, { polling: 100 });
  const ev = (f, a) => p.evaluate(f, a);
  const closeStart = () => ev(() => { const o = document.getElementById('pbe-start'); if (o) o.remove(); });   // the start page
  await closeStart();
  await ev(() => { PlanBuilder.project.address = '20 September Sage Trail, Collierville TN'; });
  await p.click('[data-view="3d"]'); await p.waitForTimeout(800);

  // open the panel: Google Earth links from the job address
  await p.click('#v-photos');
  assert.equal(await p.isVisible('#pm-panel'), true);
  const hrefs = await p.$$eval('#pm-panel .pm-links a', as => as.map(a => a.href));
  assert.equal(hrefs.length, 2);
  assert.ok(hrefs[0].startsWith('https://earth.google.com/web/search/20%20September%20Sage'), hrefs[0]);
  assert.ok(hrefs[1].includes('basemap=satellite'), hrefs[1]);

  // add two photos (made here as pictures, as if dropped in)
  const n = await ev(async () => {
    const mk = (name, color) => new Promise(res => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 800, 600); g.fillStyle = '#fff'; g.fillRect(250, 200, 300, 200); c.toBlob(bl => res(new File([bl], name, { type: 'image/png' }))); });
    return PlanBuilder.photoMatch.add([await mk('aerial-front.png', '#3a5a3a'), await mk('top-down.png', '#5a4a3a'), new File(['x'], 'notes.txt', { type: 'text/plain' })]);
  });
  assert.equal(n, 2, 'two pictures added, the text file skipped');
  assert.equal(await p.locator('#pm-panel .pm-thumb').count(), 2);
  assert.equal(await ev(() => PlanBuilder.project.refPhotos.length), 2);
  assert.ok(await ev(() => PlanBuilder.project.refPhotos[0].src.startsWith('data:image/jpeg')), 'shrunk to a JPEG');

  // the last one added is showing as an overlay; the opacity slider changes it
  assert.equal(await p.isVisible('#pm-overlay'), true);
  await p.locator('#pm-panel .pm-thumb').first().click();
  await p.$eval('#pm-op', el => { el.value = 0.8; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await p.$eval('#pm-overlay img', i => i.style.opacity), '0.8');
  // the overlay does not catch clicks: the model can still be turned
  assert.equal(await p.$eval('#pm-overlay', el => getComputedStyle(el).pointerEvents), 'none');
  if (shots) await p.screenshot({ path: shots + '/pm-overlay.png' });

  // side by side: the 3D view takes the right half
  await p.click('#pm-panel .pm-seg button[data-m="split"]'); await p.waitForTimeout(300);
  const sp = await ev(() => { const v = PlanBuilder.view3d, c = v.renderer.domElement.getBoundingClientRect(), pane = document.querySelector('#view-pane').getBoundingClientRect(); return { split: v.splitLeft, w: c.width / pane.width, left: (c.left - pane.left) / pane.width }; });
  assert.equal(sp.split, 0.5); assert.ok(Math.abs(sp.w - 0.5) < 0.02 && Math.abs(sp.left - 0.5) < 0.02, JSON.stringify(sp));
  if (shots) await p.screenshot({ path: shots + '/pm-split.png' });
  await p.click('#pm-panel .pm-seg button[data-m="overlay"]'); await p.waitForTimeout(300);
  assert.equal(await ev(() => PlanBuilder.view3d.splitLeft), 0);

  // save this view, move away, line up again
  await ev(() => { const v = PlanBuilder.view3d; v.camera.position.set(-40, 35, -55); v.controls.target.set(2, 6, 3); v.controls.update(); });
  await p.click('#pm-save');
  const cam = await ev(() => PlanBuilder.project.refPhotos[0].cam);
  assert.ok(cam && Math.abs(cam.pos[0] + 40) < 0.5, JSON.stringify(cam));
  await ev(() => { const v = PlanBuilder.view3d; v.camera.position.set(60, 20, 60); v.controls.update(); });
  await p.click('#pm-go'); await p.waitForTimeout(1600);
  const back = await ev(() => PlanBuilder.view3d.camera.position.toArray());
  assert.ok(Math.hypot(back[0] + 40, back[1] - 35, back[2] + 55) < 1, 'lined up again: ' + back);
  assert.equal(await p.locator('#pm-panel .pm-thumb i').count(), 1, 'saved-view tick');

  // a straight-down photo to the 2D plan, then turn it
  await p.locator('#pm-panel .pm-thumb').nth(1).click();
  await p.click('#pm-plan'); await p.waitForTimeout(400);
  const u = await ev(() => PlanBuilder.level.underlay);
  assert.ok(u && u.src.startsWith('data:image/jpeg') && u.rot === 0);
  assert.equal(await p.isVisible('#pm-panel'), false, 'panel closed');
  await ev(() => PlanBuilder.select(null));
  const turn = p.locator('.field:has-text("Turn picture") input, label:has-text("Turn picture") input').first();
  if (await turn.count()) { await turn.evaluate(el => { el.value = 12; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); assert.equal(await ev(() => PlanBuilder.level.underlay.rot), 12); }
  else console.log('(Turn picture slider not found in this panel layout: rotation not checked through the UI)');

  // kept with the job
  await ev(() => PlanBuilder.save && PlanBuilder.save());
  await p.reload(); await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project, null, { polling: 100 }); await closeStart();
  const kept = await ev(() => ({ n: (PlanBuilder.project.refPhotos || []).length, cam: !!(PlanBuilder.project.refPhotos || [])[0]?.cam }));
  assert.deepEqual(kept, { n: 2, cam: true });

  assert.deepEqual(errs, []);
  await b.close();
  console.log('PlanBuilder Match photo test passed');
})().catch(e => { console.error(e); process.exit(1); });
