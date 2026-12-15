// Browser test of the realistic 3D: commercial storefront pieces (sign from the client name, canopy, fins,
// accent panels, parapet) with their Studio lines and toggles, site dressing and "Make the site editable",
// the dark editing stage vs. the Present look, Studio x-ray / Finished, detailed fixtures, pools and borders,
// stamped patterns, and the customer view (no dollars, also in hover labels).
// Run from the repo root with python3 -m http.server 8765 going:
//   NODE_PATH=$(npm root -g) node planbuilder/tests/realism.smoke.cjs [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 940 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  // pbfix: PlanBuilder asks in the page now (js/ask.js), never with a blocking alert / confirm / prompt: a question is
  // answered "OK" as the dialog was before, and a browser dialog fails the test
  const dialogs = []; p.on('dialog', d => { dialogs.push(d.type() + ': ' + d.message()); d.accept(); });
  await p.addInitScript(() => { new MutationObserver(() => { const b = document.getElementById('pb-ask-ok'); if (b && !b.dataset.auto) { b.dataset.auto = '1'; b.click(); } }).observe(document, { childList: true, subtree: true }); });
  await p.goto(process.env.PB_URL || 'http://localhost:8765/planbuilder/?nostart=1');
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project);
  // pbfix: the starting catalog's prices are placeholders and never counted on their own; the pricing here is checked on
  // prices a person entered (every product's price marked as the person's own)
  await p.evaluate(() => { PlanBuilder.catalog.forEach(x => { x.own = { price: true, labor: true }; }); PlanBuilder.saveCat(); });
  const ev = (f, a) => p.evaluate(f, a);
  const envLines = () => ev(() => PlanBuilder.studioAnalysis().systems.find(s => s.id === 'env').lines.map(l => l.name));

  // ---- commercial: Office in front of warehouse ----
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Office in front") button');
  await ev(() => { PlanBuilder.project.client = 'Lumen Aesthetics'; PlanBuilder.commit('Client'); PlanBuilder.select(null); });
  await p.waitForSelector('input[data-dress="sign"]');
  for (const k of ['site', 'sign', 'canopy', 'fins', 'accent']) assert.ok(await ev(k => document.querySelector(`input[data-dress="${k}"]`).checked, k), k + ' on by default');
  // sign text: the client name, or what is typed
  let plan = await ev(async () => { const d = await import('./js/dress.js'); return d.storefrontPlan(PlanBuilder.project, PlanBuilder.catalog).pieces.map(x => [x.part, x.text || '']); });
  assert.deepEqual(plan.find(x => x[0] === 'sign'), ['sign', 'LUMEN AESTHETICS']);
  assert.ok(['canopy', 'fins', 'accent'].every(k => plan.some(x => x[0] === k)), 'pieces ' + JSON.stringify(plan));
  await p.fill('#dress-sign', 'GrayCo Med Spa'); await p.dispatchEvent('#dress-sign', 'change');
  plan = await ev(async () => { const d = await import('./js/dress.js'); return d.storefrontPlan(PlanBuilder.project, PlanBuilder.catalog).pieces.find(x => x.part === 'sign').text; });
  assert.equal(plan, 'GRAYCO MED SPA');
  // priced in Studio as Envelope lines at the unit rates
  let L = await envLines();
  for (const re of [/Entry canopy/, /Building sign/, /fin \/ slat screen/, /Fiber-cement accent/, /Parapet/]) assert.ok(L.some(n => re.test(n)), re + ' in ' + L);
  await p.uncheck('input[data-dress="canopy"]'); await p.waitForTimeout(200);
  L = await envLines(); assert.ok(!L.some(n => /Entry canopy/.test(n)), 'canopy off: no line');
  await p.uncheck('input[data-dress="fins"]'); L = await envLines(); assert.ok(!L.some(n => /fin \/ slat/.test(n)), 'fins off: no line');
  await p.check('input[data-dress="canopy"]'); await p.check('input[data-dress="fins"]');
  L = await envLines(); assert.ok(L.some(n => /Entry canopy/.test(n)) && L.some(n => /fin \/ slat/.test(n)), 'back on');
  // storefront glazing across the front (priced as storefront windows)
  const before = await ev(() => PlanBuilder.project.levels[0].openings.length);
  await p.click('#dress-glaze'); await p.waitForTimeout(200);
  assert.ok(await ev(() => PlanBuilder.project.levels[0].openings.length) > before, 'storefront added');
  assert.ok(await ev(() => PlanBuilder.takeoff.lines.some(l => l.productId === 'wn-storefront')), 'storefront priced');

  // ---- 3D: dark stage while editing, Present look with the site ----
  await ev(() => { try { localStorage.setItem('pb.present', '0'); } catch (e) {} });
  await p.click('[data-view="3d"]'); await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.visible);
  await p.waitForTimeout(600);
  if (await ev(() => PlanBuilder.view3d.opts.present)) await p.click('#v-present');
  const look = () => ev(() => { const v = PlanBuilder.view3d; let site = false, dress = new Set(); v.root.traverse(o => { if (o.userData.site) site = true; if (o.userData.dress) dress.add(o.userData.dress); }); return { sky: v.sky.visible, dark: v.darkGround.visible, site, dress: [...dress].sort() }; });
  let lk = await look();
  assert.ok(!lk.sky && lk.dark && !lk.site, 'editing: dark stage, no site ' + JSON.stringify(lk));
  assert.deepEqual(lk.dress, ['accent', 'canopy', 'fins', 'parapet', 'sign'], 'storefront pieces ' + lk.dress);
  await p.click('#v-present'); await p.waitForTimeout(500);
  lk = await look();
  assert.ok(lk.sky && !lk.dark && lk.site, 'present: sky + site ' + JSON.stringify(lk));
  assert.equal(await ev(() => localStorage.getItem('pb.present')), '1', 'present remembered');
  if (out) await p.screenshot({ path: out + '/r-office-present.png' });
  // site dressing off
  await p.click('[data-view="plan"]'); await ev(() => PlanBuilder.select(null));
  await p.uncheck('input[data-dress="site"]');
  await p.click('[data-view="3d"]'); await p.waitForTimeout(400);
  assert.equal((await look()).site, false, 'site off');
  await p.click('[data-view="plan"]'); await ev(() => PlanBuilder.select(null)); await p.check('input[data-dress="site"]');

  // ---- Studio: x-ray and Finished, hover, customer view ----
  await p.click('[data-view="studio"]');
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.studio && PlanBuilder.view3d.studio.groups.length === 17);
  await p.waitForTimeout(500);
  const xr = await ev(() => { const st = PlanBuilder.view3d.studio, o = {}; st.groups.forEach(g => g.traverse(m => { if (!m.isMesh || !m.userData.member) return; const mm = m.userData.member; if (mm.type === 'dress') o.dress = (o.dress || 0) + 1; if (m.userData.sys === 'frame' && mm.steelPart) o.steel = m.material.color.getHexString(); if (mm.type === 'duct') o.duct = m.material.color.getHexString(); if (mm.sys === 'env' && m.userData.skin) o.shell = m.material.opacity; })); return o; });
  assert.ok(xr.dress > 3, 'storefront pieces in Studio');
  assert.equal(xr.steel, 'ff4a3d', 'steel red'); assert.equal(xr.duct, 'aab4be', 'ducts gray');
  assert.ok(xr.shell < 0.3, 'shell see-through in x-ray: ' + xr.shell);
  const legend = await ev(() => getComputedStyle(document.querySelector('#st-sys li[data-sys="hvac"] i')).backgroundColor);
  assert.equal(legend, 'rgb(170, 180, 190)', 'legend follows the duct color');
  if (out) await p.screenshot({ path: out + '/r-studio-xray.png' });
  await p.click('#st-modes [data-m="finished"]'); await p.waitForTimeout(500);
  assert.ok(await ev(() => PlanBuilder.view3d.studio.site && PlanBuilder.view3d.studio.site.visible), 'site in Finished');
  if (out) await p.screenshot({ path: out + '/r-studio-finished.png' });
  // hover over the fin screen / panels: "name · system · $"
  const tip = await ev(() => {
    const v = PlanBuilder.view3d, st = v.studio; let target = null;
    st.groups.forEach(g => g.traverse(m => { if (!target && m.isMesh && m.userData.member && m.userData.member.part === 'accent') target = m; }));
    const c = new target.position.constructor(); target.getWorldPosition(c); c.project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    const e = { clientX: r.left + (c.x + 1) / 2 * r.width, clientY: r.top + (1 - c.y) / 2 * r.height };
    PlanBuilder.studioHover(e); const t = document.querySelector('#st-tip'); return { hidden: t.hidden, text: t.textContent };
  });
  assert.ok(!tip.hidden && /Envelope/.test(tip.text) && /\$\d/.test(tip.text), 'hover ' + JSON.stringify(tip));
  await p.click('#btn-customer'); await p.waitForTimeout(300);
  const dollars = await ev(() => [...document.querySelectorAll('body *')].filter(e => e.offsetParent && e.children.length === 0 && /\$\d/.test(e.textContent)).map(e => e.textContent).slice(0, 5));
  assert.deepEqual(dollars, [], 'no prices visible: ' + dollars);
  await p.click('#btn-customer');
  await p.click('#st-modes [data-m="finished"]');
  await p.click('#st-rates'); await p.waitForTimeout(200);
  assert.ok(await ev(() => ['canopy', 'signage', 'fins', 'fcPanel', 'parapet'].every(k => document.querySelector(`.modal input[data-k="${k}"]`))), 'unit rates list the storefront pieces');
  await ev(() => PlanBuilder.closeModal());

  // ---- house: site, editable site, fixtures ----
  await p.click('[data-view="plan"]');
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Ranch") button');
  await p.click('[data-view="3d"]'); await p.waitForTimeout(600);
  const fx = await ev(() => { const v = PlanBuilder.view3d, L0 = PlanBuilder.project.levels[0], n = {}; v.root.traverse(o => { if (o.isGroup && o.userData.pick && o.userData.pick.kind === 'item') { const it = L0.items.find(i => i.id === o.userData.pick.id); n[it.productId] = Math.max(n[it.productId] || 0, o.children.length); } }); return n; });
  for (const [id, min] of [['ap-fridge', 8], ['ap-range', 10], ['pl-toilet', 6], ['pl-tub', 8], ['cab-vanity', 10], ['cab-base', 10]]) assert.ok(fx[id] >= min, `${id} detailed: ${fx[id]}`);
  lk = await look(); assert.ok(lk.site && lk.sky, 'house site in Present');
  const site = await ev(async () => { const d = await import('./js/dress.js'); const s = d.sitePlan(PlanBuilder.project, PlanBuilder.catalog); return { kinds: [...new Set(s.polys.map(x => x.kind))].sort(), trees: s.pts.filter(x => x.kind === 'tree').length, shrubs: s.pts.filter(x => x.kind === 'shrub').length }; });
  for (const k of ['bed', 'drive', 'lawn', 'walk']) assert.ok(site.kinds.includes(k), 'site has ' + k + ': ' + site.kinds);
  assert.ok(site.trees >= 2 && site.shrubs >= 4, 'trees and shrubs ' + JSON.stringify(site));
  if (out) await p.screenshot({ path: out + '/r-ranch-present.png' });
  const t0 = await ev(() => PlanBuilder.takeoff.totals.grand);
  await p.click('[data-view="plan"]'); await ev(() => PlanBuilder.select(null));
  await p.click('#dress-editable'); await p.waitForTimeout(200);
  const ed = await ev(() => ({ out: PlanBuilder.project.levels[0].rooms.filter(r => r.outdoor).length, site: PlanBuilder.project.settings.dress.site, hs: PlanBuilder.takeoff.lines.filter(l => ['hardscape', 'landscape'].includes(l.category)).length, total: PlanBuilder.takeoff.totals.grand }));
  assert.ok(ed.out >= 3 && ed.site === false && ed.hs >= 2 && ed.total > t0, 'site made editable and priced ' + JSON.stringify(ed));

  // ---- landscaping: pool, stamped driveway with a border ----
  const land = await ev(async () => {
    const m = await import('./js/model.js'), s = await import('./js/surfaces.js'), cat = await import('./js/catalog.js');
    const A = PlanBuilder, L0 = A.project.levels[0];
    const pool = m.addRoom(L0, m.rectPts(10, 50, 16, 32), { name: 'Pool', floorId: 'od-pool-plaster-tahoe' }); pool.outdoor = true; pool.spa = true;
    const drive = m.addRoom(L0, m.rectPts(-30, 0, 18, 30), { name: 'Drive', floorId: 'hs-stamp-ashlar-gray' }); drive.outdoor = true; drive.borderId = 'hs-border-soldier-charcoal'; drive.borderWidth = 1;
    A.commit('Pool and drive');
    const lines = A.takeoff.lines;
    const get = id => lines.find(l => l.productId === id);
    return {
      shell: get('od-pool-plaster-tahoe') && get('od-pool-plaster-tahoe').qty, coping: get('od-pool-coping-travertine') && get('od-pool-coping-travertine').qty,
      tile: get('od-pool-tile') && get('od-pool-tile').qty, equip: !!get('od-pool-equip'), spa: !!get('od-spa'),
      border: get('hs-border-soldier-charcoal') && get('hs-border-soldier-charcoal').raw, field: get('hs-stamp-ashlar-gray') && get('hs-stamp-ashlar-gray').raw,
      kind: s.surfaceKind(cat.findProduct(A.catalog, 'hs-stamp-ashlar-gray')), water: s.surfaceKind(cat.findProduct(A.catalog, 'od-pool-plaster-tahoe')),
    };
  });
  assert.equal(land.shell, 512); assert.equal(land.coping, 96); assert.equal(land.tile, 96); assert.ok(land.equip && land.spa, 'pool equipment + spa');
  assert.ok(Math.abs(land.border - 92) < 0.01, 'border SF ' + land.border); assert.ok(Math.abs(land.field - (540 - 92)) < 0.01, 'field less border ' + land.field);
  assert.equal(land.kind, 'stamp-ashlar'); assert.equal(land.water, 'water');
  await p.click('[data-view="3d"]'); await p.waitForTimeout(500);
  const drawn = await ev(() => { let mapped = 0; PlanBuilder.view3d.root.traverse(o => { if (o.isMesh && o.userData.pick && o.userData.pick.kind === 'room' && o.material && o.material.map) mapped++; }); return mapped; });
  assert.ok(drawn > 4, 'patterned surfaces drawn');
  if (out) await p.screenshot({ path: out + '/r-yard.png' });
  // pictures use the Present look even while editing
  await p.click('#v-present'); await p.waitForTimeout(300);
  assert.equal(await ev(() => PlanBuilder.view3d.opts.present), false);
  const shot = await ev(() => { const v = PlanBuilder.view3d; let siteIn = false; const orig = v.render.bind(v); v.render = function (c) { if (v.sky.visible && v.ground.visible) siteIn = true; return orig(c); }; const url = v.screenshot(); v.render = orig; return { siteIn, png: url.startsWith('data:image/png'), skyAfter: v.sky.visible }; });
  assert.ok(shot.siteIn && shot.png && !shot.skyAfter, 'screenshot uses the Present look (sky, lawn) and goes back ' + JSON.stringify(shot));

  assert.deepEqual(errs, [], 'page errors: ' + errs.join('\n'));
  assert.deepEqual(dialogs, [], 'no blocking pop-ups');
  console.log('PlanBuilder realism test passed');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
