// Browser test of 📐 Sizes and the Plan view / Close-up cameras (owner 12/22: "I like this 3d rendering … I want this in my
// CRM in plan builder for this view and the other view … create rendering on the spot … by entering size of spaces"),
// and the added glass / door / office products.
// Run from the repo root with python3 -m http.server 8765 going:
//   NODE_PATH=$(npm root -g) node planbuilder/tests/sizes.smoke.cjs [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 940 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.accept(); });
  await p.addInitScript(() => { new MutationObserver(() => { const b = document.getElementById('pb-ask-ok'); if (b && !b.dataset.auto) { b.dataset.auto = '1'; b.click(); } }).observe(document, { childList: true, subtree: true }); });
  await p.goto(process.env.PB_URL || 'http://localhost:8765/planbuilder/?nostart=1');
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project);
  const ev = (f, a) => p.evaluate(f, a);

  // the size card text, by itself
  const fmt = await ev(async () => { const m = await import('./js/sizelabels3d.js'); return [m.fmtFt(12), m.fmtFt(12.5), m.fmtFt(0.75), m.roomCardLines({ name: 'Office 1', points: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 14 }, { x: 0, y: 14 }] })]; });
  assert.deepEqual(fmt, ["12'", "12'-6\"", '9"', ['Office 1', "12' × 14'"]]);

  // the office template, Plan view
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Office in front") button');
  await ev(() => PlanBuilder.setView('3d'));
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.root.children.length > 0);
  await p.selectOption('#v-preset', 'plan');
  await p.waitForFunction(() => PlanBuilder.view3d.opts.sizes === true && !PlanBuilder.view3d.opts.showRoof);
  await p.waitForTimeout(1200);
  const st = await ev(() => {
    const v = PlanBuilder.view3d; let grp = null; v.root.traverse(o => { if (o.userData && o.userData.sizeLabels) grp = o; });
    const rooms = PlanBuilder.project.levels[0].rooms.filter(r => !r.outdoor && v.showPhase(r)).length;
    const cards = grp ? grp.children.filter(c => c.isSprite).length : 0;
    return { rooms, cards, roofBox: document.getElementById('v-roof').checked, sizesBox: document.getElementById('v-sizes').checked, camY: v.camera.position.y };
  });
  assert.ok(st.rooms > 5, 'rooms ' + JSON.stringify(st));
  assert.equal(st.cards, st.rooms + 2, 'a card per room + 2 overall dimensions ' + JSON.stringify(st));
  assert.equal(st.roofBox, false); assert.equal(st.sizesBox, true);
  if (out) await p.screenshot({ path: out + '/pb_sizes_plan.png' });
  // Close-up on a selected room
  await ev(() => { const r = PlanBuilder.project.levels[0].rooms.find(x => /Office/.test(x.name)); PlanBuilder.select({ kind: 'room', id: r.id }); });
  await p.selectOption('#v-preset', 'close');
  await p.waitForTimeout(1200);
  if (out) await p.screenshot({ path: out + '/pb_sizes_close.png' });
  // Sizes off removes the cards
  await p.uncheck('#v-sizes');
  const left = await ev(() => { let n = 0; PlanBuilder.view3d.root.traverse(o => { if (o.userData && o.userData.sizeLabels) n++; }); return n; });
  assert.equal(left, 0);

  // the added products are in the catalog, unpriced until the Rate Book prices them
  const prods = await ev(() => ['wn-int-fixed-4032', 'wn-int-slider-6036', 'dr-sf-pair-6070', 'dr-glass-fullite-3070', 'dr-bypass-mirror-8080', 'dr-flush-scw-3070', 'dr-rollup-12x14', 'fn-reception-desk']
    .map(id => { const x = PlanBuilder.catalog.find(c => c.id === id); return x ? [id, x.price, !!x.priceNeeded || x.category === 'furniture'] : [id, 'missing']; }));
  prods.forEach(([id, price, ok]) => { assert.notEqual(price, 'missing', id); assert.equal(price, 0, id); assert.ok(ok, id); });

  assert.deepEqual(errs.filter(e => !/favicon|net::ERR|Failed to load resource/.test(e)), []);
  await b.close();
  console.log('sizes.smoke OK');
})().catch(e => { console.error(e); process.exit(1); });
