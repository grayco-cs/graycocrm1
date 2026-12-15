// Browser test of the new imports and job types: IFC (plan + 3D reference model with storeys), 3D models as
// references (.gltf, .obj + .mtl, .dae, .fbx), DWG and SketchUp messages, a DXF with door-swing arcs, an angled wall
// and no units (the dimensions tell), a 3-page PDF (pick the plan page; its finish schedule beats the
// standards, unknown text becomes a flagged unpriced item), the job types, and the build standards.
// Run from the repo root with python3 -m http.server 8765 going:
//   NODE_PATH=$(npm root -g) node planbuilder/tests/import2.smoke.cjs [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 920 }, deviceScaleFactor: out ? 2 : 1 });
  // water / fire damage (mitigation) is hidden behind FEATURES.mitigation (js/features.js): this test turns it on
  await p.addInitScript(() => { try { localStorage.setItem('pb.feature.mitigation', '1'); } catch (e) { /* storage blocked */ } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(process.env.PB_URL || 'http://localhost:8765/planbuilder/?nostart=1');
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project);
  const ev = (f, a) => p.evaluate(f, a);
  const fx = n => path.join(__dirname, 'fixtures', n);
  const level = i => ev(i => { const L = PlanBuilder.project.levels[i]; return { name: L.name, height: L.height, walls: L.walls.length, ext: L.walls.filter(w => w.exterior).length, doors: L.openings.filter(o => o.type === 'door').length, windows: L.openings.filter(o => o.type === 'window').length, rooms: L.rooms.map(r => r.name).sort(), items: L.items.map(x => x.label || x.productId) }; }, i);
  const refsReady = () => p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.refsLoaded && PlanBuilder.view3d.refsLoaded() && PlanBuilder.view3d.refInfo().length === (PlanBuilder.project.refModels || []).length, null, { timeout: 60000 });
  const openImport = async () => { await p.click('[data-view="plan"]'); await p.click('#btn-import'); };

  // 1) job types: the picker, old saved values, steel for both commercial kinds
  await p.click('#btn-projects');
  const types = await ev(() => [...document.querySelectorAll('#new-type option')].map(o => o.textContent));
  assert.ok(types.includes('Water damage (restoration)') && types.includes('Commercial new build') && types.includes('Kitchen / bath remodel'), types.join(' | '));
  await p.selectOption('#new-type', 'fire');
  await p.click('.modal .card:has-text("Blank plan") button');
  assert.equal(await ev(() => PlanBuilder.project.type), 'fire');
  assert.ok(await ev(() => !!document.querySelector('#props .resto')), 'fire damage shows the damage + Xactimate tools');
  assert.ok(await ev(() => [...document.querySelectorAll('#props label span')].some(s => s.textContent === 'Claim #')));
  if (out) { await ev(() => { const s = document.querySelector('#props select'); s.size = 8; s.style.height = 'auto'; }); await p.locator('.right').screenshot({ path: out + '/types-picker.png' }); await ev(() => PlanBuilder.renderProps()); }
  const old = await ev(async () => { const { normalize } = await import('./js/model.js'); const { structureType } = await import('./js/systems.js'); return { ins: normalize({ type: 'insurance', levels: [] }).type, cus: normalize({ type: 'custom', levels: [] }).type, cnew: structureType({ type: 'commercial-new', settings: {} }), cr: structureType({ type: 'commercial', settings: {} }), add: structureType({ type: 'addition', settings: {} }) }; });
  assert.deepEqual(old, { ins: 'water', cus: 'newhome', cnew: 'steel', cr: 'steel', add: 'wood' });
  // a blank residential job got the house standards; a room drawn now gets them too
  assert.equal(await ev(() => PlanBuilder.project.settings.casingId), 'trm-casing-214');
  await ev(async () => { const m = await import('./js/model.js'); const L = PlanBuilder.level, P = m.rectPts(0, 0, 12, 12); P.forEach((a, i) => m.addWall(L, a, P[(i + 1) % 4], { exterior: true, thickness: 0.5 })); m.addRoom(L, P, { name: 'Bedroom 2' }); m.addOpening(L, L.walls[0], 0.5, PlanBuilder.catalog.find(x => x.id === 'dr-int-6p')); PlanBuilder.commit('test room'); });
  let r = await ev(() => { const r = PlanBuilder.level.rooms[0], o = PlanBuilder.level.openings[0]; return { floor: r.floorId, wall: r.wallFinishId, door: o.productId, tag: r.std && r.std.floor }; });
  assert.deepEqual(r, { floor: 'flr-carpet', wall: 'pnt-sheen-eggshell', door: 'dr-ext-steel', tag: 'flr-carpet' });
  await ev(() => PlanBuilder.select({ kind: 'room', id: PlanBuilder.level.rooms[0].id }));
  assert.ok(await ev(() => /Floor: standard/.test(document.querySelector('#props .src-tags').textContent)));
  await ev(() => PlanBuilder.select(null));
  // the standards screen: two tabs, every default a catalog product
  await ev(() => PlanBuilder.showStandards('commercial'));
  assert.equal(await ev(() => document.querySelector('.stds select[data-slot="baseboard"]').value), 'cm-base-rubber4');
  assert.equal(await ev(() => document.querySelectorAll('.stds .tabs button').length), 2);
  if (out) await p.locator('.modal-card').screenshot({ path: out + '/build-standards.png' });
  await p.click('#modal-x');

  // 2) DWG and SketchUp: a friendly message, nothing breaks
  await openImport();
  await p.setInputFiles('#imp-file', { name: 'plan.dwg', mimeType: 'application/acad', buffer: Buffer.from('AC1032 not really') });
  await p.waitForSelector('#imp-msg:not([hidden])');
  assert.ok(await ev(() => /SAVEAS/.test(document.querySelector('#imp-msg').textContent) && /ODA File Converter/.test(document.querySelector('#imp-msg').textContent)));
  await p.click('#imp-back');
  await p.setInputFiles('#imp-file', { name: 'house.skp', mimeType: 'application/octet-stream', buffer: Buffer.from('skp') });
  await p.waitForSelector('#imp-msg:not([hidden])');
  assert.ok(await ev(() => /File → Export → 3D model/.test(document.querySelector('#imp-msg').textContent)));
  await p.click('#modal-x');

  // 3) IFC: two storeys → two levels, walls / doors / windows / rooms / stairs, plus the model in 3D
  await openImport();
  await p.setInputFiles('#imp-file', fx('house-2storey.ifc'));
  await p.waitForSelector('#imp-ifc:not([hidden])', { timeout: 60000 });
  const ifcFound = await ev(() => document.querySelector('#imp-found').textContent);
  console.log('ifc:', ifcFound);
  assert.ok(/10\s*walls/.test(ifcFound) && /3\s*doors/.test(ifcFound) && /3\s*windows/.test(ifcFound) && /4\s*spaces/.test(ifcFound), ifcFound);
  await p.uncheck('#imp-3d');
  await p.click('#imp-go'); await p.waitForTimeout(600);
  assert.equal(await ev(() => PlanBuilder.project.levels.length), 2);
  const l1 = await level(0), l2 = await level(1);
  console.log(JSON.stringify(l1), JSON.stringify(l2));
  assert.equal(l1.name, 'Level 1'); assert.equal(l1.walls, 6); assert.equal(l1.ext, 4); assert.equal(l1.doors, 3); assert.equal(l1.windows, 2);
  assert.deepEqual(l1.rooms, ['Bedroom', 'Kitchen', 'Living Room']); assert.ok(l1.items.includes('Stairs'));
  assert.equal(l2.walls, 4); assert.equal(l2.windows, 1); assert.deepEqual(l2.rooms, ['Bonus Room']);
  assert.equal(l1.height, 9); assert.equal(await ev(() => PlanBuilder.project.levels[1].elevation), 10);
  const ifcMat = await ev(() => { const L = PlanBuilder.project.levels[0], rm = n => L.rooms.find(r => r.name === n); return { kitchen: rm('Kitchen').floorId, kSrc: rm('Kitchen').plan && rm('Kitchen').plan.floor, bed: rm('Bedroom').floorId, living: rm('Living Room').floorId, doors: L.openings.filter(o => o.type === 'door').map(o => o.productId).sort(), w: L.openings.map(o => Math.round(o.width * 12)).sort((a, b) => a - b), sum: PlanBuilder.lastImportSummary }; });
  console.log(JSON.stringify(ifcMat));
  assert.equal(ifcMat.kitchen, 'flr-tile-porc', 'IFC FloorCovering = Porcelain tile'); assert.equal(ifcMat.kSrc, 'flr-tile-porc');
  assert.equal(ifcMat.bed, 'flr-carpet'); assert.equal(ifcMat.living, 'flr-lvp-oak', 'no covering in the IFC: the standard');
  assert.ok(ifcMat.doors.includes('cm-door-scw-hm'), 'IFC material "Solid core wood" → the solid-core door');
  assert.ok(ifcMat.doors.includes('dr-ext-steel'), 'the front door is the standard entry door');
  assert.deepEqual(ifcMat.w, [32, 32, 36, 36, 48], 'door and window widths from the IFC');
  assert.ok(ifcMat.sum.fromPlans >= 3 && ifcMat.sum.defaults > 3);
  const area = await ev(() => Math.round(PlanBuilder.takeoff.summary.floorArea));
  assert.ok(Math.abs(area - 1703) < 5, 'floor area (the IFC spaces, inside faces) ' + area);
  // the reference model in 3D, storey by storey
  await p.click('[data-view="3d"]');
  await refsReady();
  const info = await ev(() => PlanBuilder.view3d.refInfo());
  assert.equal(info.length, 1); assert.ok(info[0].loaded && info[0].meshes >= 5, JSON.stringify(info));
  const ref = await ev(() => PlanBuilder.project.refModels[0]);
  assert.equal(ref.format, 'ifc'); assert.equal(ref.storeys.length, 2);
  assert.ok(await ev(() => !!document.querySelector('#props .ref-panel') && /reference, not priced/.test(document.querySelector('#props .ref-panel').textContent)));
  await ev(() => PlanBuilder.view3d.fitAll()); await p.waitForTimeout(500);
  if (out) await p.screenshot({ path: out + '/ifc-3d.png' });
  // hide the upper storey
  await p.uncheck('#props .ref-card label:has-text("Level 2") input');
  assert.equal(await ev(() => PlanBuilder.project.refModels[0].hidden.length), 1); await p.waitForTimeout(500);
  await p.waitForFunction(() => { let hid = 0; PlanBuilder.view3d._refs.traverse(o => { if (o.userData.storey != null && !o.visible) hid++; }); return hid === 1; }, null, { timeout: 15000 });
  const grandIfc = await ev(() => PlanBuilder.takeoff.totals.grand);
  // the reference stays in the presenting look (when this build has it) and is hidden in Studio
  if (await ev(() => !!PlanBuilder.view3d.setPresent)) {
    await ev(() => PlanBuilder.view3d.setPresent(true)); await p.waitForTimeout(400);
    assert.ok(await ev(() => PlanBuilder.view3d._refs.visible && PlanBuilder.view3d.refInfo().every(x => x.loaded)), 'reference shows in Present');
    await ev(() => PlanBuilder.view3d.setPresent(false));
  }
  await p.click('[data-view="studio"]'); await p.waitForTimeout(800);
  assert.equal(await ev(() => PlanBuilder.view3d._refs.visible), false, 'Studio shows the systems, not the reference');
  await p.click('[data-view="3d"]'); await p.waitForTimeout(500);
  assert.equal(await ev(() => PlanBuilder.view3d._refs.visible), true);

  // 4) 3D models as references: .gltf, .obj + .mtl, .dae, .fbx; never priced
  for (const [files, fmt] of [[['box.gltf'], 'glb'], [['shed.obj', 'shed.mtl'], 'obj'], [['shed.dae'], 'dae'], [['shed.fbx'], 'fbx']]) {
    await openImport();
    await p.setInputFiles('#imp-file', files.map(fx));
    await p.waitForSelector('#imp-model:not([hidden])', { timeout: 20000 });
    console.log(fmt + ':', await ev(() => document.querySelector('#imp-found').textContent), await ev(() => document.querySelector('#imp-munits').value));
    if (fmt === 'obj') { assert.equal(await ev(() => document.querySelector('#imp-munits').value), 'm'); await p.selectOption('#imp-munits', 'ft'); }   // this shed was drawn in feet
    await p.selectOption('#imp-target', 'level');
    const n0 = await ev(() => PlanBuilder.project.refModels.length);
    await p.click('#imp-go');
    await p.waitForFunction(n => PlanBuilder.project.refModels.length === n + 1, n0);
    await refsReady();
  }
  const refs = await ev(() => ({ list: PlanBuilder.project.refModels.map(r => [r.format, r.units]), info: PlanBuilder.view3d.refInfo() }));
  console.log(JSON.stringify(refs));
  assert.deepEqual(refs.list, [['ifc', 'm'], ['glb', 'm'], ['obj', 'ft'], ['dae', 'm'], ['fbx', 'cm']]);
  assert.ok(refs.info.every(x => x.loaded && x.meshes >= 1), JSON.stringify(refs.info));
  assert.equal(await ev(() => PlanBuilder.takeoff.totals.grand), grandIfc, 'reference models are not priced');
  // the obj kept its two materials from the .mtl
  assert.ok(await ev(() => { const id = PlanBuilder.project.refModels[2].id; let names = new Set(); PlanBuilder.view3d._refs.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => names.add(m.name)); }); return names.has('Siding') && names.has('Roofing'); }));
  // move / turn / scale the shed from the panel
  await ev(() => { const r = PlanBuilder.project.refModels[2]; r.x = 70; r.rot = 45; r.scale = 2; PlanBuilder.commit('move shed'); }); await p.waitForTimeout(500);
  // the 3D rebuilds a moment after a change (and the presenting look takes longer): wait for it
  await p.waitForFunction(() => PlanBuilder.view3d._refs.children.some(w => Math.abs(w.position.x - 70) < 1e-6 && Math.abs(w.rotation.y + Math.PI / 4) < 1e-6), null, { timeout: 15000 });
  await ev(() => PlanBuilder.view3d.fitAll()); await p.waitForTimeout(500);
  if (out) await p.screenshot({ path: out + '/reference-models.png' });

  // 5) DXF: no units in the file (the dimensions say inches), an angled wall, two door swings
  await openImport();
  await p.setInputFiles('#imp-file', fx('plan-angled.dxf'));
  await p.waitForSelector('#imp-cad:not([hidden])');
  assert.equal(await ev(() => document.querySelector('#imp-units').value), '1');
  const cad = await ev(() => document.querySelector('#imp-cadinfo').textContent);
  console.log('dxf:', cad);
  assert.ok(/2 door swings/.test(cad) && /agree with inches/.test(cad) && /1 column/.test(cad), cad);
  await p.uncheck('#imp-3d'); await p.selectOption('#imp-target', 'new');
  await p.click('#imp-go'); await p.waitForTimeout(400);
  const d = await level(0);
  assert.equal(d.doors, 2); assert.deepEqual(d.rooms, ['Bedroom', 'Living']);
  assert.equal(await ev(() => PlanBuilder.level.walls.filter(w => Math.abs(w.a.x - w.b.x) > 1 && Math.abs(w.a.y - w.b.y) > 1).length), 1);
  assert.ok(await ev(() => PlanBuilder.level.openings.some(o => Math.abs(o.width - 3) < 0.01) && PlanBuilder.level.openings.some(o => Math.abs(o.width - 32 / 12) < 0.01)));

  // 6) PDF plan set: thumbnails, the floor plan page picked, the finish schedule over the standards
  await openImport();
  await p.setInputFiles('#imp-file', fx('plan-3pages.pdf'));
  await p.waitForSelector('#imp-raster:not([hidden])', { timeout: 20000 });
  assert.equal(await ev(() => document.querySelectorAll('.imp-thumb').length), 3);
  assert.equal(await ev(() => document.querySelector('#imp-page').value), '2', 'the plan page is picked');
  assert.ok(await ev(() => /2 room finishes/.test(document.querySelector('#imp-spec').textContent)));
  await p.click('.imp-thumb >> nth=0'); assert.equal(await ev(() => document.querySelector('#imp-page').value), '1');
  await p.click('.imp-thumb >> nth=1');
  await p.fill('#imp-width', "40'"); await p.waitForTimeout(500);
  await p.uncheck('#imp-3d');
  await p.click('#imp-go'); await p.waitForTimeout(600);
  const pdf = await ev(() => { const L = PlanBuilder.level, rm = n => L.rooms.find(r => r.name === n); const k = rm('Kitchen'), b2 = rm('Bedroom'); const kp = PlanBuilder.catalog.find(x => x.id === k.floorId); return { kitchen: kp && kp.name, flagged: kp && kp.fromPlans && kp.price === 0 && kp.labor === 0, bed: b2.floorId, bedBase: b2.baseboardId, drywall: PlanBuilder.project.settings.drywallId, sum: PlanBuilder.lastImportSummary }; });
  console.log(JSON.stringify(pdf));
  assert.equal(pdf.kitchen, 'Sheet Vinyl'); assert.ok(pdf.flagged, 'SHEET VINYL became an unpriced, flagged catalog item');
  assert.equal(pdf.bed, 'flr-carpet'); assert.equal(pdf.bedBase, 'trm-base');
  assert.equal(pdf.drywall, 'dw-5-8x', 'the general note');
  assert.ok(pdf.sum.fromPlans >= 4 && pdf.sum.made.includes('Sheet Vinyl'));
  await ev(() => PlanBuilder.select({ kind: 'room', id: PlanBuilder.level.rooms.find(r => r.name === 'Kitchen').id }));
  assert.ok(await ev(() => /Floor: from plans/.test(document.querySelector('#props .src-tags').textContent)));
  await p.click('[data-view="estimate"]');
  const np = await ev(() => document.querySelector('.needs-price') && document.querySelector('.needs-price').textContent);
  assert.ok(np && /Labor price needed/.test(np) && /Sheet Vinyl/.test(np), np);

  // 7) the water damage template: wet kitchen + hall bath
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Water damage") button');
  assert.equal(await ev(() => PlanBuilder.project.type), 'water');
  assert.deepEqual(await ev(() => PlanBuilder.level.rooms.filter(r => r.damaged).map(r => r.name).sort()), ['Hall bath', 'Kitchen']);

  assert.deepEqual(errs.filter(e => !/favicon/.test(e)), [], 'page errors: ' + errs.join('\n'));
  console.log('PlanBuilder import 2 (IFC, 3D models, DWG / SKP, DXF swings, PDF pages, types, standards) test passed');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
