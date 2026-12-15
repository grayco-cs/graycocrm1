// Browser test of water / fire damage jobs: marking the damage (source pin, wet floor by rectangle and by corners, flood
// cuts from the plan and from the room panel, a wet ceiling), moisture points and readings, equipment, the estimate lines
// (no labor, no made-up price, "price needed", into the Estimate Builder lines), the drying log, the timeline in 2D and
// 3D, the walk-through room card, repairs per room and the After view, the customer "Drying & repairs" view (no prices),
// and the imports on the SYNTHETIC fixtures (MICA-style CSV / Excel / PDF report, Xactimate ESX / encrypted ESX / PDF).
// Run from the repo root with python3 -m http.server 8765 going:
//   NODE_PATH=$(npm root -g) node planbuilder/tests/water.smoke.cjs [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const FX = path.join(__dirname, 'fixtures');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 920 }, deviceScaleFactor: out ? 2 : 1 });
  // water / fire damage (mitigation) is hidden behind FEATURES.mitigation (js/features.js): this test turns it on
  await p.addInitScript(() => { try { localStorage.setItem('pb.feature.mitigation', '1'); } catch (e) { /* storage blocked */ } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  const shot = async (name, el) => { if (!out) return; await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); await p.waitForTimeout(250); await (el ? p.locator(el).screenshot({ path: path.join(out, name) }) : p.screenshot({ path: path.join(out, name) })); };
  const ev = (f, a) => p.evaluate(f, a);
  const at = async (x, y) => p.evaluate(([x, y]) => { const r = document.querySelector('#plan').getBoundingClientRect(); const s = PlanBuilder.plan.toScreen({ x, y }); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const click = async (x, y) => { const [sx, sy] = await at(x, y); await p.mouse.click(sx, sy); };
  const drag = async (x0, y0, x1, y1) => { let [sx, sy] = await at(x0, y0); await p.mouse.move(sx, sy); await p.mouse.down(); [sx, sy] = await at(x1, y1); await p.mouse.move(sx, sy, { steps: 6 }); await p.mouse.up(); };
  // the 3D view is slow in software rendering: buttons that rebuild it are pressed from the page
  const jsClick = sel => ev(s => document.querySelector(s).click(), sel);
  const today = () => ev(() => [...document.querySelectorAll('#wd-bar button')].find(b => b.textContent === 'Today').click());
  const files = async (fn, names) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), fn()]); await fc.setFiles(names.map(n => path.join(FX, n))); };
  await p.goto(process.env.PB_URL || 'http://localhost:8765/planbuilder/?nostart=1');
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project);

  // ===== 1) marking a job by hand: the water damage ranch (no files at all) =====
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Water damage – ranch") button');
  assert.equal(await ev(() => PlanBuilder.project.type), 'water');
  assert.equal(await p.isVisible('#btn-dry'), true, 'the drying & repairs button shows on a water job');
  await ev(() => { PlanBuilder.plan.view = { scale: 14, ox: 60, oy: 90 }; PlanBuilder.plan.draw(); });
  // source of loss pin
  await p.click('[data-wd-tool="src"]'); await click(24, 1.5);
  assert.equal(await ev(() => PlanBuilder.project.water.sources.length), 1);
  await p.fill('[data-wd="src-text"]', 'Supply line under the kitchen sink'); await p.press('[data-wd="src-text"]', 'Tab');
  await p.selectOption('[data-wd="src-cat"]', '2');
  const src = await ev(() => PlanBuilder.project.water.sources[0]);
  assert.equal(src.text, 'Supply line under the kitchen sink'); assert.equal(src.cat, 2); assert.equal(src.cls, 2);
  // wet floor: a rectangle dragged in the kitchen (18..32 × 0..16)
  await ev(() => PlanBuilder.select(null));
  await p.click('[data-wd-tool="floor"]'); await drag(19, 1, 27, 7);
  let K = await ev(() => { const r = PlanBuilder.level.rooms.find(x => x.name === 'Kitchen'); return r.wd; });
  assert.equal(K.floor.length, 1);
  assert.ok(Math.abs(Math.abs((K.floor[0][2].x - K.floor[0][0].x) * (K.floor[0][2].y - K.floor[0][0].y)) - 48) < 1, JSON.stringify(K.floor));
  // and one by its corners in the hall bath (44..50 × 0..13), closed by clicking the first corner
  await click(44.5, 1); await click(49.5, 1); await click(49.5, 6); await click(44.5, 1);
  const bath = await ev(() => { const r = PlanBuilder.level.rooms.find(x => x.name === 'Hall bath'); return r.wd && r.wd.floor.length; });
  assert.equal(bath, 1);
  // wet ceiling
  await p.click('[data-wd-tool="ceil"]'); await drag(20, 2, 24, 6);
  assert.equal(await ev(() => PlanBuilder.level.rooms.find(x => x.name === 'Kitchen').wd.ceil.length), 1);
  // flood cut 4 ft by clicking near the kitchen's north wall
  await p.click('[data-wd-tool="cut"]'); await p.selectOption('[data-wd="cut-h"]', '4'); await click(29, 0.8);
  K = await ev(() => PlanBuilder.level.rooms.find(x => x.name === 'Kitchen').wd);
  assert.equal(K.cuts[0], 4, JSON.stringify(K.cuts));
  // moisture points: one on the wall (near it), one on the floor
  await p.click('[data-wd-tool="pt"]'); await click(22, 0.9); await click(25, 9);
  let pts = await ev(() => PlanBuilder.project.water.points.map(x => [x.name, x.surface, x.material, x.goal]));
  assert.deepEqual(pts.map(x => x[1]), ['wall', 'floor']); assert.equal(pts[0][2], 'drywall'); assert.equal(pts[0][3], 12);
  // readings on the selected point (the floor one)
  await p.fill('[data-wd="rd-t"]', '2026-11-27T09:00'); await p.fill('[data-wd="rd-v"]', '33'); await p.fill('[data-wd="rd-by"]', 'Dana'); await p.click('[data-wd="rd-add"]');
  await p.fill('[data-wd="rd-t"]', '2026-11-28T09:00'); await p.fill('[data-wd="rd-v"]', '14'); await p.click('[data-wd="rd-add"]');
  assert.equal(await ev(() => PlanBuilder.project.water.points[1].readings.length), 2);
  assert.ok(await p.isVisible('.wd-chart-wrap svg'), 'a chart of the readings');
  // equipment: an air mover and an LGR dehumidifier in the kitchen
  await p.keyboard.press('Escape');
  await p.click('[data-wd-tool="eq"]'); await click(21, 12);
  await p.selectOption('[data-wd="eq-kind"]', 'lgr'); await click(29, 12);
  await p.keyboard.press('Escape');
  const eq = await ev(() => PlanBuilder.project.water.equip.map(e => e.kind + ':' + PlanBuilder.level.rooms.find(r => r.id === e.roomId).name));
  assert.deepEqual(eq, ['am:Kitchen', 'lgr:Kitchen']);
  // flood cut from the room panel: kitchen east wall 2 ft
  await ev(() => { const r = PlanBuilder.level.rooms.find(x => x.name === 'Kitchen'); PlanBuilder.select({ kind: 'room', id: r.id }); });
  await p.selectOption('[data-wd-edge="1"]', '2');
  K = await ev(() => PlanBuilder.level.rooms.find(x => x.name === 'Kitchen').wd);
  assert.equal(K.cuts[1], 2);
  // estimate lines: wet floor, flood cuts (LF + SF), ceiling, equipment-days — no labor, no price → "price needed"
  const est = await ev(() => { const P = PlanBuilder.project, t = PlanBuilder.takeoffNow(); return P.extraLines.filter(x => x.wd).map(x => { const l = t.lines.find(y => y.extraId === x.id); return { wd: x.wd.split('|')[0] + (x.wd.split('|')[2] ? '|' + x.wd.split('|')[2] : ''), unit: x.unit, qty: x.qty, need: !!l.needPrice, labor: l.laborTotal, total: l.total, price: x.price, lab: x.labor }; }); });
  const kinds = est.map(x => x.wd).sort();
  ['floor', 'cut|4', 'cutsf|4', 'cut|2', 'cutsf|2', 'ceil', 'eq|am', 'eq|lgr'].forEach(k => assert.ok(kinds.includes(k), k + ' in ' + kinds.join(',')));
  est.forEach(x => { assert.equal(x.need, true, x.wd); assert.equal(x.labor, 0); assert.equal(x.total, 0); assert.equal(x.price, ''); assert.equal(x.lab, ''); });
  const ebl = await ev(async () => { const m = await import('./js/ebsync.js'); const t = PlanBuilder.takeoffNow(); return m.ebLines(t, PlanBuilder.project.settings).lines.filter(l => /^x\|xl-/.test(l.pbKey) && /floor|cut|eq/.test(l.pbKey)); });
  assert.ok(ebl.length >= 8 && ebl.every(l => l.needPrice && l.type === 'material' && l.cost === 0), 'they go to the Estimate Builder as price-needed lines: ' + JSON.stringify(ebl.slice(0, 2)));
  // a price typed on a line (unit price) is kept and remembered; labor stays the owner's
  await ev(() => PlanBuilder.select(null));
  await p.fill('[data-wd-line^="floor|"] input[placeholder="code"], [data-wd-line^="floor|"] td:nth-child(3) input', 'WTR FLRX'); await p.press('[data-wd-line^="floor|"] td:nth-child(3) input', 'Tab');
  await p.fill('[data-wd-line^="floor|"] td:nth-child(4) input', '1.25'); await p.press('[data-wd-line^="floor|"] td:nth-child(4) input', 'Tab');
  const fl = await ev(() => PlanBuilder.project.extraLines.find(x => x.wd && x.wd.startsWith('floor|')));
  assert.equal(fl.code, 'WTR FLRX'); assert.equal(fl.price, 1.25); assert.equal(fl.labor, '');
  assert.equal(await ev(() => (PlanBuilder.learnedPrice('WTR FLRX') || {}).replace), 1.25);
  // the drying log: readings for every point + atmospheric, then equipment-days
  await p.click('#wd-log');
  await p.fill('#wd-log-t', '2026-11-29T09:30'); await p.fill('#wd-log-by', 'Marcus');
  await p.fill('[data-wd-pt="P1"]', '41'); await p.fill('[data-wd-pt="P2"]', '12');
  await p.fill('[data-wd-atm="outside-t"]', '70'); await p.fill('[data-wd-atm="outside-rh"]', '50');
  assert.ok((await p.textContent('.wd-log')).includes('54.'), 'GPP shown as you type');
  await p.click('#wd-log-save');
  const log = await ev(() => ({ r: PlanBuilder.project.water.points.map(x => x.readings.length), a: PlanBuilder.project.water.atmos.map(a => a.where + ':' + a.gpp) }));
  assert.deepEqual(log.r, [1, 3]); assert.equal(log.a.length, 1); assert.ok(/^outside:54\./.test(log.a[0]), log.a[0]);
  await p.click('#modal-x');
  // walls of a wet room are not hatched whole once the wet part is drawn; the plan shows the marking
  assert.equal(await ev(() => PlanBuilder.wdMarked(PlanBuilder.level.rooms.find(x => x.name === 'Kitchen'))), true);

  // ===== 2) the drying sample: timeline, 2D / 3D by day, walk card, repairs, After, customer view =====
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Drying job sample") button');
  await p.waitForTimeout(300);
  await ev(() => { PlanBuilder.select(null); PlanBuilder.plan.view = { scale: 20.5, ox: -260, oy: 150 }; PlanBuilder.plan.draw(); });
  assert.equal(await p.isVisible('#wd-bar'), true);
  const bar = await p.textContent('#wd-bar'); assert.ok(/Day 5\/5/.test(bar), bar);
  const dsSample = await ev(() => { const m = PlanBuilder.wdCurDay(); return m; });
  await shot('water-2d-marking.png', '#plan-pane');
  await shot('water-moisture-today.png', '#plan-pane');
  // day 1: every point wet (red)
  await p.$eval('#wd-bar input[type=range]', el => { el.value = 0; el.dispatchEvent(new Event('input')); });
  assert.ok(/Day 1\/5/.test(await p.textContent('#wd-bar')));
  const day1 = await ev(async () => { const W = await import('./js/water.js'); const d = PlanBuilder.wdCurDay(); return PlanBuilder.project.water.points.map(x => W.pointState(x, d).status); });
  assert.ok(day1.every(s => s === 'wet'), day1.join());
  const eqDay1 = await ev(async () => { const W = await import('./js/water.js'); const d = PlanBuilder.wdCurDay(); return PlanBuilder.project.water.equip.filter(e => W.equipOn(e, d)).length; });
  assert.equal(eqDay1, 6, 'the Injectidry was set on day 2');
  await shot('water-moisture-day1.png', '#plan-pane');
  await today();
  assert.ok(/Day 5\/5/.test(await p.textContent('#wd-bar')));
  assert.equal(await ev(() => PlanBuilder.wdCurDay()), dsSample);
  // 3D: wet floors, flood-cut bands, points, equipment, source pin
  await jsClick('#wd-3d'); await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.root.children.some(c => c.userData.wd), null, { timeout: 20000 });
  const g3 = await ev(() => { const g = PlanBuilder.view3d.root.children.find(c => c.userData.wd); if (!g) return null; let n = 0, picks = {}; g.traverse(o => { n++; const k = o.userData.pick && o.userData.pick.kind; if (k) picks[k] = (picks[k] || 0) + 1; }); return { n, picks, roof: PlanBuilder.view3d.opts.showRoof }; });
  assert.ok(g3 && g3.n > 40, JSON.stringify(g3)); assert.equal(g3.picks['wd-pt'], 7); assert.ok(g3.picks['wd-eq'] >= 6); assert.ok(g3.picks['wd-src'] >= 1); assert.equal(g3.roof, false);
  await ev(() => { const v = PlanBuilder.view3d; v.controls.target.set(36, 0, 8); v.camera.position.set(36, 44, 52); v.controls.update(); v.render(); });
  await p.waitForTimeout(400);
  await shot('water-3d-wet-areas-flood-cuts.png', '#view-pane');
  await ev(() => { const v = PlanBuilder.view3d; v.controls.target.set(25, 1, 7); v.camera.position.set(24, 17, 25); v.controls.update(); v.render(); });
  await p.waitForTimeout(400);
  await shot('water-3d-equipment.png', '#view-pane');
  // day 1 in 3D: equipment of day 2 is gone
  await p.$eval('#wd-bar input[type=range]', el => { el.value = 0; el.dispatchEvent(new Event('input')); });
  await p.waitForTimeout(400);
  const eq3 = await ev(() => { let n = 0; PlanBuilder.view3d.root.children.filter(c => c.userData.wd).forEach(g => g.traverse(o => { if (o.userData.pick && o.userData.pick.kind === 'wd-eq') n++; })); return n; });
  assert.equal(eq3, 6);
  await today();
  // clicking a point in 3D selects it
  await ev(() => PlanBuilder.pickFrom3D({ kind: 'wd-pt', id: 'wpt-s3', levelId: PlanBuilder.level.id }));
  assert.ok((await p.textContent('#props')).includes('Moisture point P3'));
  // walk: the kitchen card has the status, readings trend, equipment and repairs
  await ev(() => PlanBuilder.select(null));
  await ev(() => document.querySelector('#v-walk').click()); await p.waitForTimeout(300);
  await ev(() => { const v = PlanBuilder.view3d; v.camera.position.set(25, v.walk.eye, 10); v.walk.roomId = null; });
  await p.waitForTimeout(500);
  const hud = await p.textContent('#walk-hud');
  ['Kitchen', 'Drying', 'P3', 'Air mover', 'Repairs'].forEach(w => assert.ok(hud.includes(w), w + ' in ' + hud));
  await ev(() => document.querySelector('#v-walk').click()); await p.waitForTimeout(200);
  // repairs: mark the hall bath's lines done after drying → its status follows
  await ev(() => { const r = PlanBuilder.level.rooms.find(x => x.name === 'Hall bath'); PlanBuilder.select({ kind: 'room', id: r.id }); });
  const repSel = await p.$$('[data-wd-rep]');
  assert.ok(repSel.length >= 3, 'repair lines with a status: ' + repSel.length);
  await p.selectOption('[data-wd-rep] >> nth=0', 'progress');
  assert.equal(await ev(async () => { const W = await import('./js/water.js'); return W.repairState(PlanBuilder.project, PlanBuilder.level.rooms.find(x => x.name === 'Hall bath')); }), 'progress');
  // After (rebuild) in 3D
  await jsClick('#wd-after'); await p.waitForTimeout(600);
  assert.deepEqual(await ev(() => [PlanBuilder.view3d.opts.phaseView, PlanBuilder.view3d.opts.water, !!PlanBuilder.view3d.root.children.find(c => c.userData.wd)]), ['after', false, false]);
  // customer "Drying & repairs": no prices, statuses, timeline playback
  await jsClick('#btn-dry'); await p.waitForSelector('.pbdry');
  assert.equal(await ev(() => document.body.classList.contains('customer')), true, 'built on customer view');
  const txt = await p.textContent('.pbdry');
  assert.ok(!/\$\s?\d/.test(txt), 'no prices in the drying view');
  ['Dishwasher supply line', 'Room by room', 'Kitchen', 'Hall bath', 'spots dry'].forEach(w => assert.ok(txt.includes(w), w));
  const st = await p.$$eval('.dv-room', els => els.map(e => e.dataset.room + ':' + e.dataset.status));
  assert.ok(st.includes('Kitchen:drying') && st.includes('Hall:done'), st.join());
  await shot('water-customer-drying-view.png');
  await p.$eval('.pbdry input[type=range]', el => { el.value = 0; el.dispatchEvent(new Event('input')); });
  const st1 = await p.$$eval('.dv-room', els => els.map(e => e.dataset.room + ':' + e.dataset.status));
  assert.ok(st1.includes('Kitchen:wet'), st1.join());
  await jsClick('.pbdry .dv-play'); await p.waitForTimeout(2300); await jsClick('.pbdry .dv-play');
  assert.ok(await p.$eval('.pbdry input[type=range]', el => +el.value) >= 2, 'playback moves the days');
  // the view renders from the project data alone (what a portal would embed)
  const alone = await ev(async () => { const m = await import('./js/dryview.js'); const el = m.renderDryingView(JSON.parse(JSON.stringify(PlanBuilder.project)), {}); document.body.append(el); const n = el.querySelectorAll('.dv-room').length; el.destroy(); el.remove(); return n; });
  assert.equal(alone, 3);
  await jsClick('.pbdry .dv-x');
  assert.equal(await p.$('#dry-overlay'), null);
  await ev(() => PlanBuilder.setCustomer(false, true));

  // ===== 3) imports on the synthetic fixtures =====
  await ev(() => PlanBuilder.setView('plan'));
  // MICA-style CSV + Excel + PDF report into the drying log
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Water damage – ranch") button');
  await ev(() => { const L = PlanBuilder.level; L.rooms.find(r => r.name === 'Hall bath').name = 'Hall Bath'; PlanBuilder.commit('rename'); PlanBuilder.select(null); });
  await files(() => p.click('#wd-imp-mica'), ['mica-readings.csv', 'mica-log.xlsx', 'mica-report.pdf', 'mica-odd.csv']);
  await p.waitForSelector('#wd-imp-sum');
  const read = await p.textContent('.wd-read');
  ['mica-readings.csv', 'mica-log.xlsx: Excel, 3 tables', 'mica-report.pdf: PDF'].forEach(w => assert.ok(read.includes(w), w + ' in ' + read));
  assert.equal(await p.$$eval('.wd-table.bad', els => els.length), 1, 'the odd CSV is not recognised');
  assert.equal(await p.$$eval('.wd-table.ok', els => els.length), 7);
  // match the odd file's columns by hand
  const oddIx = await p.$eval('.wd-table.bad', el => el.dataset.wdTable);
  await p.selectOption(`[data-wd-col="${oddIx}-0"]`, 'point'); await p.selectOption(`[data-wd-col="${oddIx}-2"]`, 'date'); await p.selectOption(`[data-wd-col="${oddIx}-3"]`, 'reading');
  assert.equal(await p.$$eval('.wd-table.bad', els => els.length), 0);
  // its points have no room in the file: put them in the kitchen
  const kid = await ev(() => PlanBuilder.level.rooms.find(r => r.name === 'Kitchen').id);
  await p.selectOption('[data-wd-room=""]', kid);
  assert.equal(await p.inputValue('[data-wd-room="Kitchen"]') !== '', true, 'Kitchen matched by name');
  assert.equal(await p.inputValue('[data-wd-room="Office"]'), '', 'a room not on the plan is left out');
  await p.click('#wd-imp-go');
  const imp = await ev(() => { const W = PlanBuilder.project.water; return { pts: W.points.map(x => x.name + ':' + x.readings.length).sort(), atm: W.atmos.length, eq: W.equip.map(e => e.kind).sort() }; });
  assert.ok(imp.pts.includes('K1:5') && imp.pts.includes('K2:4') && imp.pts.includes('B1:4'), imp.pts.join());   // 11/26–11/29 not added twice (+ the hand-matched 11/27 reading of 30)
  assert.equal(imp.atm, 4, 'the same atmospheric reading in two files is kept once'); assert.ok(imp.eq.includes('lgr') && imp.eq.includes('inject') && imp.eq.filter(k => k === 'am').length === 4, imp.eq.join());
  // Xactimate ESX → rooms + lines; Laundry drawn as a new room
  await files(() => p.click('#wd-imp-xact'), ['xact-sample.esx']);
  await p.waitForSelector('#wd-xact-read');
  assert.ok((await p.textContent('#wd-xact-read')).includes('6 line items, 3 rooms'));
  assert.equal(await p.inputValue('[data-wd-xroom="Laundry"]'), 'new');
  assert.notEqual(await p.inputValue('[data-wd-xroom="Kitchen"]'), '');
  await p.click('#wd-xact-go');
  const xl = await ev(() => { const P = PlanBuilder.project; const L = PlanBuilder.level; return { lines: P.extraLines.filter(x => x.note === 'Xactimate ESX').map(x => x.code + '@' + (L.rooms.find(r => r.id === x.roomId) || {}).name), laundry: !!L.rooms.find(r => r.name === 'Laundry'), dry: P.extraLines.find(x => x.code === 'DRY 1/2') }; });
  assert.equal(xl.lines.length, 6); assert.ok(xl.lines.includes('DRY 1/2@Kitchen') && xl.lines.includes('PLM TLT@Hall Bath'), xl.lines.join()); assert.equal(xl.laundry, true);
  assert.equal(xl.dry.price, 2.95); assert.equal(xl.dry.name, 'R&R Drywall - 1/2" hung, taped, floated, ready for paint');
  // encrypted ESX → said plainly, offers paste / PDF
  await ev(() => PlanBuilder.select(null));
  await files(() => p.click('#wd-imp-xact'), ['xact-encrypted.esx']);
  await p.waitForSelector('#wd-xact-read');
  const enc = await p.textContent('.modal');
  assert.ok(/encrypted/i.test(enc) && enc.includes('Paste the lines instead'), enc.slice(0, 400));
  await p.click('#modal-x');
  // the estimate PDF
  await files(() => p.click('#wd-imp-xact'), ['xact-estimate.pdf']);
  await p.waitForSelector('#wd-xact-read');
  assert.ok((await p.textContent('#wd-xact-read')).includes('5 line items, 2 rooms'), await p.textContent('#wd-xact-read'));
  await p.click('#wd-xact-go');
  assert.equal(await ev(() => PlanBuilder.project.extraLines.filter(x => x.note === 'Xactimate PDF').length), 5);
  // customer view hides the price inputs of the water panel
  await ev(() => PlanBuilder.setCustomer(true, true));
  assert.equal(await p.isVisible('.wd-lines .price-only input'), false);
  await ev(() => PlanBuilder.setCustomer(false, true));
  // a fire job gets the same tools
  await ev(() => { PlanBuilder.project.type = 'fire'; PlanBuilder.commit('fire'); PlanBuilder.select(null); });
  assert.ok((await p.textContent('#wd-panel')).includes('🔥'));
  // a job that is not restoration has none of it
  await ev(() => { PlanBuilder.project.type = 'newhome'; PlanBuilder.commit('home'); });
  assert.equal(await p.$('#wd-panel'), null); assert.equal(await p.isVisible('#btn-dry'), false); assert.equal(await p.isVisible('#wd-bar'), false);

  assert.deepEqual(errs, []);
  console.log('water smoke: all good');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
