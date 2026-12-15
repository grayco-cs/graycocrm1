// Browser test of the plan-set reader (planset.js): synthetic architect PDFs made at run time (tests/plangen.mjs,
// written to the temp folder, never committed):
//  1. a 1-story house: the sheet list, the review overlay, Build → walls / doors / windows / rooms / roof / 3D;
//     its questions (a gap with no swing, a room with no name): ❓ Questions, "unverified" in 2D and the estimate,
//     the estimator / PM notice and the office To-Do; answering renames the room and clears the marks;
//  2. a scan of that house (a picture in a PDF) goes to the picture reader (overall width);
//  3. a 2-story house: two levels, heights from the elevations;
//  4. a 100-sheet commercial set in ONE file, every discipline mixed, ~50 MB: page by page with the page staying
//     responsive, every sheet in its discipline, three levels, the layers lined up by the grid, toggled in 2D / 3D /
//     Studio, their quantities in Studio;
//  5. the same job in split uploads (A, then S and M added) lined up by the grid; a revised S set replaces its sheets,
//     keeps the old revision and says what changed.
// Run from the repo root with python3 -m http.server 8765 going:
//   NODE_PATH=$(npm root -g) node planbuilder/tests/planset.smoke.cjs [screenshot-dir]
//   (PB_BIG_PAGES / PB_BIG_MB change the big set: default 100 sheets, 50 MB)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
(async () => {
  const out = process.argv[2];
  const G = await import(require('url').pathToFileURL(path.join(__dirname, 'plangen.mjs')).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbset-'));
  const put = (n, bytes) => { const f = path.join(dir, n); fs.writeFileSync(f, bytes); return f; };
  const BIGN = +(process.env.PB_BIG_PAGES || 100), BIGMB = +(process.env.PB_BIG_MB || 50);
  const f = {
    house: put('smith-residence.pdf', G.houseOne({ unnamed: ['LAUNDRY'] }).bytes),
    house2: put('jones-residence.pdf', G.houseTwo().bytes),
    big: put('maple-street-office.pdf', G.commercialSet({ pages: BIGN, imageMB: BIGMB, deflate: b => zlib.deflateSync(b, { level: 1 }) }).bytes),
    A: put('maple-A.pdf', G.commercialSet({ only: ['A', 'G'] }).bytes), S: put('maple-S.pdf', G.commercialSet({ only: ['S'] }).bytes),
    M: put('maple-M.pdf', G.commercialSet({ only: ['M'] }).bytes), S2: put('maple-S-rev2.pdf', G.commercialSet({ only: ['S'], rev: 'REV 2 - 12/01/2026' }).bytes),
  };
  const bigMB = fs.statSync(f.big).size / 1e6;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 920 }, deviceScaleFactor: out ? 2 : 1 });
  p.setDefaultTimeout(180000);   // 3D with a software GPU can hold the page for a while
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept(d.type() === 'prompt' ? '' : undefined));
  await p.goto(process.env.PB_URL || 'http://localhost:8765/planbuilder/?nostart=1');
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project);
  const ev = (fn, a) => p.evaluate(fn, a);
  const readSet = async (file, target) => {
    await p.click('[data-view="plan"]'); await ev(() => { window.__pbPlanSet = null; }); await p.click('#btn-import');
    await p.setInputFiles('#imp-file', file);
    await p.waitForSelector('#ps-target', { timeout: 60000 });
    if (target) { await p.selectOption('#ps-target', target); }
    await p.waitForFunction(() => window.__pbPlanSet && window.__pbPlanSet.set && window.__pbPlanSet.stats, null, { timeout: 300000 });
    await p.waitForFunction(() => (document.querySelector('#ps-vinfo') || {}).textContent, null, { timeout: 30000 });
  };
  const build = async () => { await ev(() => document.querySelector('#ps-build').click()); await p.waitForFunction(() => !document.querySelector('#ps-build'), null, { timeout: 120000 }); };
  const levels = () => ev(() => PlanBuilder.project.levels.map(L => ({ name: L.name, h: Math.round(L.height * 1000) / 1000, walls: L.walls.length, doors: L.openings.filter(o => o.type === 'door').length, windows: L.openings.filter(o => o.type === 'window').length, rooms: L.rooms.map(r => r.name).sort() })));

  // ---- 1. the house
  await ev(() => { window.__notices = []; window._gcNotify = (to, o) => { window.__notices.push({ to, o }); return Promise.resolve({ ok: true }); }; localStorage.removeItem('gc_office_tasks'); PlanBuilder.project.crmJob = { pid: 'J-TEST', name: 'Test job', estimator: 'estimator@test', pm: 'pm@test' }; });
  await readSet(f.house, 'level');
  let S = await ev(() => { const S = window.__pbPlanSet; return { sheets: S.sheets.map(s => [s.number, s.disc, s.kind]), levels: S.set.levels.map(l => [l.name, l.plan.walls.length, l.plan.rooms.length]), q: S.set.questions.map(q => q.kind), rows: document.querySelectorAll('.ps-row').length }; });
  console.log('house:', JSON.stringify(S));
  assert.deepEqual(S.sheets, [['A0.0', 'A', 'cover'], ['A1.0', 'A', 'plan']]);
  assert.deepEqual(S.levels, [['First floor', 11, 9]]);
  assert.ok(S.q.includes('roomName') && S.q.includes('opening'), 'unnamed room + plain gap are questions');
  assert.ok(await ev(() => /1\/4" = 1'-0"/.test(document.querySelector('#ps-vinfo').textContent) && /dimensions agree/.test(document.querySelector('#ps-vinfo').textContent)));
  assert.ok(await ev(() => document.querySelectorAll('#ps-q .pq-card img.pq-crop').length >= 2), 'each question shows where on the sheet');
  if (out) { await p.screenshot({ path: out + '/review-house.png' }); }
  await build();
  await p.waitForFunction(() => PlanBuilder.view3d && !PlanBuilder.view3d.building && PlanBuilder.view === '3d', null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(1500);
  let L = await levels();
  console.log('house built:', JSON.stringify(L));
  assert.equal(L.length, 1); assert.equal(L[0].walls, 11); assert.equal(L[0].windows, 8); assert.equal(L[0].doors, 8, '8 doors (+ the cased opening)');
  assert.equal(await ev(() => PlanBuilder.level.openings.length), 17);
  assert.deepEqual(L[0].rooms, ['Bath', 'Bedroom 2', 'Bedroom 3', 'Kitchen', 'Living Room', 'Master Bath', 'Master Bedroom', 'Room', 'Walk-in Closet']);
  assert.equal(L[0].h, 9);
  assert.equal(await ev(() => PlanBuilder.project.roofs.length), 1);
  if (out) await p.screenshot({ path: out + '/house-3d.png' });
  // questions: the chip, unverified marks, the estimate, the CRM notice + To-Do
  const nq = await ev(() => PlanBuilder.project.planQuestions.filter(q => q.answer == null).length);
  assert.ok(nq >= 2 && await ev(() => /Questions \(\d+\)/.test(document.querySelector('#pb-q-btn').textContent)));
  assert.ok(await ev(() => PlanBuilder.level.rooms.find(r => r.name === 'Room').unverified.length > 0), 'the unnamed room is unverified');
  await p.waitForFunction(() => window.__notices.length > 0, null, { timeout: 5000 });
  const notice = await ev(() => ({ n: window.__notices[0], tasks: JSON.parse(localStorage.getItem('gc_office_tasks') || '[]') }));
  assert.deepEqual(notice.n.to.sort(), ['estimator@test', 'pm@test'], 'the job\'s estimator and PM');
  assert.ok(/question/.test(notice.n.o.title));
  assert.ok(notice.tasks.some(t => t.id.startsWith('PBQ_') && t.kind === 'pb_questions' && !t.done), 'an office To-Do');
  await p.click('[data-view="estimate"]'); await p.waitForTimeout(500);
  assert.ok(await ev(() => !!document.querySelector('.unv-banner') && document.querySelectorAll('#est-pane .unv-tag').length > 1), 'unverified lines flagged in the estimate');
  // answer: the room is named, the gap is a cased opening, the specs use the catalog
  await ev(() => PlanBuilder.showPlanQuestions());
  const answerAll = async () => {
    for (let i = 0; i < 12; i++) {
      const done = await ev(() => {
        const card = [...document.querySelectorAll('#pq-list .pq-card:not(.done)')][0]; if (!card) return true;
        const inp = card.querySelector('.pq-in input');
        if (inp && /room name/.test(card.textContent)) { inp.value = 'Laundry'; card.querySelector('[data-in]').click(); return false; }
        const sug = card.querySelector('[data-sug]'); if (sug) { sug.click(); return false; }
        card.querySelector('[data-v]').click(); return false;
      });
      if (done) break;
    }
  };
  await answerAll();
  assert.equal(await ev(() => PlanBuilder.project.planQuestions.filter(q => q.answer == null).length), 0);
  assert.ok(await ev(() => PlanBuilder.project.levels[0].rooms.some(r => r.name === 'Laundry')), 'the answer renamed the room');
  assert.ok(await ev(() => PlanBuilder.project.planQuestions.every(q => q.by && q.at)), 'who and when');
  assert.ok(await ev(() => PlanBuilder.project.levels[0].rooms.every(r => !r.unverified) && PlanBuilder.project.levels[0].openings.every(o => !o.unverified)));
  await p.click('#modal-x'); await p.click('[data-view="estimate"]'); await p.waitForTimeout(400);
  assert.ok(await ev(() => !document.querySelector('.unv-banner') && !document.querySelector('#est-pane .unv-tag')), 'no unverified left');
  assert.ok(await ev(() => JSON.parse(localStorage.getItem('gc_office_tasks')).find(t => t.id.startsWith('PBQ_')).done), 'the To-Do closes when all are answered');
  // the same set read again: the answers are re-used
  await readSet(f.house, 'new');
  assert.equal(await ev(() => window.__pbPlanSet.set.questions.filter(q => q.answer == null).length), 0, 'answers re-used');
  await p.click('#modal-x');

  // ---- 2. a scan of the house → the picture reader
  const scan = await ev(async () => {
    const lib = await import('./vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
    const G = await import('./tests/plangen.mjs');
    const pdf = await lib.getDocument({ data: G.houseOne({ poche: 0.05 }).bytes }).promise, pg = await pdf.getPage(2), vp = pg.getViewport({ scale: 1.2 });   // a print with filled walls, scanned
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise;
    x.filter = 'blur(0.6px)'; x.drawImage(c, 0, 0); x.filter = 'none';
    const jpg = await new Promise(r => c.toBlob(b => b.arrayBuffer().then(r), 'image/jpeg', 0.7));
    return Array.from(G.scanPdf(new Uint8Array(jpg), c.width, c.height));
  });
  await p.click('[data-view="plan"]'); await p.click('#btn-import');
  await p.setInputFiles('#imp-file', { name: 'smith-scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(scan) });
  await p.waitForSelector('#imp-raster:not([hidden])', { timeout: 30000 });
  assert.ok(await ev(() => !document.querySelector('#ps-target')), 'a scan is read as a picture');
  await p.fill('#imp-width', `56'-6"`); await p.waitForTimeout(600);
  const scanFound = await ev(() => document.querySelector('#imp-found').textContent);
  console.log('scan:', scanFound);
  assert.ok(+scanFound.match(/(\d+) walls/)[1] >= 8, 'walls found on the scan');
  await p.click('#modal-x');

  // ---- 3. the 2-story house
  await readSet(f.house2, 'new');
  await p.uncheck('#ps-3d'); await build(); await p.waitForTimeout(1200);
  L = await levels();
  assert.deepEqual(L.map(l => [l.name, l.h, l.walls, l.rooms.length]), [['First floor', 9.083, 8, 5], ['Second floor', 9, 8, 5]]);

  // ---- 4. a 100-sheet set, every discipline in one file
  await p.click('[data-view="plan"]'); await ev(() => { window.__pbPlanSet = null; }); await p.click('#btn-import');
  await p.setInputFiles('#imp-file', f.big);
  await p.waitForSelector('#ps-target', { timeout: 60000 });
  // the page answers while the set is read
  const pings = [];
  while (!(await ev(() => !!(window.__pbPlanSet && window.__pbPlanSet.stats)))) { const t = Date.now(); await ev(() => document.querySelectorAll('.ps-row').length); pings.push(Date.now() - t); await p.waitForTimeout(250); }
  const st = await ev(() => ({ ...window.__pbPlanSet.stats, levels: window.__pbPlanSet.set.levels.map(l => l.sheet), layers: Object.keys(window.__pbPlanSet.set.layers).sort(), disc: window.__pbPlanSet.sheets.reduce((m, s) => (m[s.disc] = (m[s.disc] || 0) + 1, m), {}), thumbs: window.__pbPlanSet.sheets.filter(s => s.thumb && s.thumb.length < 20000).length }));
  console.log(`big set: ${BIGN} sheets, ${bigMB.toFixed(1)} MB:`, JSON.stringify(st), 'slowest answer while reading', Math.max(...pings), 'ms');
  assert.equal(st.pages, BIGN); assert.equal(st.thumbs, BIGN, 'every sheet has a small thumbnail');
  assert.deepEqual(st.levels, ['A101', 'A102', 'A103']);
  assert.deepEqual(st.layers, ['C', 'E', 'FP', 'M', 'P', 'S']);
  assert.ok(st.disc.A >= 20 && st.disc.S >= 6 && st.disc.M >= 4 && st.disc.E >= 4 && st.disc.P >= 3 && st.disc.C === 2 && st.disc.L === 1 && st.disc.FP === 1 && st.disc.G === 2, JSON.stringify(st.disc));
  assert.ok(st.maxGap < 2500 && Math.max(...pings) < 3000, 'the page stays responsive (longest stall ' + st.maxGap + ' ms)');
  if (out) { await ev(() => { document.querySelector('.ps-row[data-i="7"]').click(); }); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/sheet-list-big-set.png' }); }
  await build();
  await p.waitForFunction(() => PlanBuilder.view3d && !PlanBuilder.view3d.building && PlanBuilder.view === '3d', null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(2000);
  L = await levels();
  assert.deepEqual(L.map(l => [l.name, l.h, l.walls, l.rooms.length]), [['First floor', 13, 9, 6], ['Second floor', 13, 9, 8], ['Third floor', 14, 9, 8]]);
  assert.equal(await ev(() => PlanBuilder.project.type), 'commercial-new');
  assert.equal(await ev(() => PlanBuilder.project.levels[0].walls.filter(w => w.demising).length), 2);
  assert.ok(await ev(() => PlanBuilder.project.levels[0].rooms.find(r => r.name === 'Lobby').height === 11), 'ceiling height from the RCP');
  if (out) await p.screenshot({ path: out + '/commercial-3d.png' });
  // Studio: the layers are the systems' quantities; "estimated, not from plans" where no layer says
  await p.click('[data-view="studio"]'); await p.waitForTimeout(3000);
  const A = await ev(() => { const A = PlanBuilder.studioAnalysis(); const ls = A.structureLines; return { cols: A.members.filter(m => m.layer === 'S' && m.steelPart === 'col').length, lights: A.members.filter(m => m.layer === 'E' && m.light).length, heads: A.members.filter(m => m.layer === 'FP').length, diff: ls.find(l => l.key === 'diffuser').qty, fix: ls.find(l => l.key === 'plumbFixture').qty, foot: ls.find(l => l.key === 'colFooting').qty, est: ls.filter(l => /estimated, not from plans/.test(l.detail)).map(l => l.sys) }; });
  console.log('studio:', JSON.stringify(A));
  assert.deepEqual([A.cols, A.lights, A.heads, A.diff, A.fix, A.foot], [24, 162, 60, 36, 24, 24]);
  assert.ok(A.est.includes('deck') && !A.est.includes('hvac'), 'systems no layer gives are marked estimated');
  if (out) await p.screenshot({ path: out + '/commercial-studio-layers.png' });
  // toggling a layer: off in Studio, 2D and 3D
  const inStudio = () => ev(() => { let n = 0; PlanBuilder.view3d.root.traverse(o => { if (o.userData && o.userData.member && o.userData.member.layer === 'M') n++; }); return n; });
  const before = await inStudio();
  await p.click('#pb-lay-btn'); await p.uncheck('#pb-layers input[data-d="M"]'); await p.waitForTimeout(2500);
  assert.ok(before > 0 && (await inStudio()) === 0, 'Mechanical off in Studio');
  await p.check('#pb-layers input[data-d="M"]'); await p.waitForTimeout(1500);
  await p.click('[data-view="plan"]'); await p.waitForTimeout(600); await ev(() => { PlanBuilder.plan.resize(); PlanBuilder.plan.fit(); });
  if (out) { await p.waitForTimeout(500); await p.screenshot({ path: out + '/combined-layers-2d.png' }); }
  await p.uncheck('#pb-layers input[data-d="A"]'); await p.waitForTimeout(400);
  await p.click('[data-view="3d"]'); await p.waitForTimeout(2000);
  const only = await ev(() => { let lv = 0, lay = 0; PlanBuilder.view3d.root.traverse(o => { if (o.userData && o.userData.levelId) lv++; if (o.userData && o.userData.layer) lay++; }); return { lv, lay }; });
  assert.ok(only.lv === 0 && only.lay > 100, 'architectural off: only the other layers in 3D ' + JSON.stringify(only));
  if (out) await p.screenshot({ path: out + '/combined-layers-3d.png' });
  await p.click('[data-view="plan"]'); await p.check('#pb-layers input[data-d="A"]'); await p.click('#pb-lay-btn');

  // ---- 5. split uploads: A, then S and M added; then a revised S
  await readSet(f.A, 'new'); await p.uncheck('#ps-3d'); await build(); await p.waitForTimeout(1200);
  assert.equal((await levels()).length, 3);
  await readSet(f.S, 'add');
  assert.ok(await ev(() => window.__pbPlanSet.set.layers.S.sheets.every(s => s.aligned && s.by === 'grid')), 'S lined up by the grid');
  await build(); await p.waitForTimeout(1000);
  await readSet(f.M, 'add'); await build(); await p.waitForTimeout(1000);
  let PL = await ev(() => { const PL = PlanBuilder.project.planLayers; return { S: PL.S.items.length, M: PL.M.items.length, uploads: PL.uploads.length, sheets: PL.sheets.length, levels: PlanBuilder.project.levels.length }; });
  assert.deepEqual([PL.S > 100, PL.M > 40, PL.uploads, PL.levels], [true, true, 3, 3], JSON.stringify(PL));
  await readSet(f.S2, 'add'); await build(); await p.waitForTimeout(1000);
  PL = await ev(() => { const PL = PlanBuilder.project.planLayers; return { archive: PL.archive.map(a => [a.disc, a.sheets.length, a.changes.changed.length]), sheetsS: PL.sheets.filter(s => s.disc === 'S').length, ch: PlanBuilder.lastPlanSetChanges }; });
  console.log('revision:', JSON.stringify(PL.archive));
  assert.deepEqual(PL.archive, [['S', 6, 6]], 'the old S sheets kept, every one changed');
  assert.equal(PL.sheetsS, 6, 'the new S sheets replace them');

  assert.deepEqual(errs.filter(e => !/favicon|GL Driver|standardFontDataUrl/.test(e)), [], 'page errors: ' + errs.join('\n'));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('PlanBuilder plan-set test passed');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
