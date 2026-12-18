// Browser test of 🏠 Guess the inside, the way the owner uses it: a satellite photo goes on the 2D plan, the outside
// walls are traced over it, then Match photo → Guess the rooms (garage on the left, bedrooms by size). Checks the rooms
// a house that size gets (kitchen, living, bedrooms, baths, garage), doors into every room, a front door and a garage
// door, everything marked as a guess with a plan question (unverified), the 3D built with them, refusing a floor that
// already has hand-drawn rooms, taking the guess out, and an L-shaped house with the street on the left.
// Run from the repo root with python3 -m http.server 8765:   node planbuilder/tests/guess.smoke.cjs [screenshot-dir]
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
  await ev(() => document.getElementById('pbe-start')?.remove());   // the start page

  // an empty floor with a satellite photo under it, and the outside walls traced over it (70' × 42' ranch)
  await ev(async () => {
    const M = await import('./js/model.js');
    const L = PlanBuilder.project.levels[0]; L.walls = []; L.rooms = []; L.openings = []; L.items = [];
    PlanBuilder.project.levels = [L]; PlanBuilder.level = L; PlanBuilder.project.roofs = [];
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#4b6b3b'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#555'; g.fillRect(60, 70, 280, 168);
    L.underlay = { src: c.toDataURL('image/jpeg'), x: -15, y: -17.5, scale: 0.25, opacity: 0.5, rot: 0 };
    const pts = [{ x: 0, y: 0 }, { x: 70, y: 0 }, { x: 70, y: 42 }, { x: 0, y: 42 }];
    pts.forEach((a, i) => M.addWall(L, a, pts[(i + 1) % 4], { exterior: true, thickness: 0.5 }));
    PlanBuilder.commit('Traced the outside walls');
  });
  await p.click('[data-view="3d"]'); await p.waitForTimeout(800);
  await p.click('#v-photos');
  assert.equal(await p.isVisible('#pm-panel .pm-guess'), true, 'Guess the inside is in the Match photo panel');
  await p.selectOption('#pm-garage', 'left');
  await p.click('#pm-guess'); await p.waitForTimeout(600);

  const r = await ev(() => {
    const L = PlanBuilder.level, P = PlanBuilder.project;
    const names = L.rooms.map(x => x.name), q = (P.planQuestions || []).find(x => x.kind === 'guess');
    const doorsInto = L.rooms.filter(x => !x.garage && !/Living|Kitchen|Dining/.test(x.name)).map(x => {
      // a door or opening on a wall that runs along this room's edge
      const on = L.openings.filter(o => o.type !== 'window').some(o => { const w = L.walls.find(w2 => w2.id === o.wallId); if (!w) return false; const m = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; return x.points.some((a, i) => { const c = x.points[(i + 1) % x.points.length], dx = c.x - a.x, dy = c.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.y - a.y) * dy) / l2)); return Math.hypot(a.x + dx * t - m.x, a.y + dy * t - m.y) < 0.4; }); });
      return [x.name, on];
    });
    return {
      names, beds: names.filter(n => /bedroom/i.test(n)).length,
      allGuess: L.rooms.every(x => x.guess) && L.walls.filter(w => !w.exterior).every(w => w.guess) && L.openings.every(o => o.guess),
      unverified: L.rooms.every(x => (x.unverified || []).includes(q && q.id)),
      q: q && q.text, qOpen: q && q.answer == null,
      doorsInto, garageDoor: L.openings.some(o => o.productId === 'dr-garage-16'), frontDoor: L.openings.some(o => o.productId === 'dr-ext-steel'),
      windows: L.openings.filter(o => o.type === 'window').length, items: L.items.length, roof: P.roofs.filter(x => x.guess).length,
      inside: L.rooms.every(x => x.points.every(pt => pt.x >= -0.01 && pt.x <= 70.01 && pt.y >= -0.01 && pt.y <= 42.01)),
      msg: document.querySelector('#pm-guess-msg') && document.querySelector('#pm-guess-msg').textContent,
      rooms3d: (() => { let n = 0; PlanBuilder.view3d.root.traverse(o => { if (o.userData.pick && o.userData.pick.kind === 'room') n++; }); return n; })(),
    };
  });
  for (const want of ['Garage', 'Kitchen', 'Living room', 'Dining', 'Primary bedroom', 'Primary bath', 'Hall bath', 'Laundry', 'Hall']) assert.ok(r.names.includes(want), want + ' is in the guess: ' + r.names.join(', '));
  assert.ok(r.beds >= 3, '3 or more bedrooms in a ~2,300 SF ranch: ' + r.beds);
  assert.ok(r.allGuess, 'everything it added is marked as a guess');
  assert.ok(r.unverified && r.qOpen && /GUESSED/.test(r.q), 'plan question open, rooms unverified');
  r.doorsInto.forEach(([n, on]) => assert.ok(on, n + ' has a door'));
  assert.ok(r.garageDoor && r.frontDoor && r.windows >= 5, 'garage door, front door and windows');
  assert.ok(r.items > 5, 'furnished');
  assert.equal(r.roof, 1, 'a plain roof over a house that had none');
  assert.ok(r.inside, 'rooms stay inside the traced walls');
  assert.ok(/Guessed \d+ rooms with \d+ bedrooms/.test(r.msg || ''), 'the panel says what it did: ' + r.msg);
  assert.ok(r.rooms3d >= r.names.length, 'rooms drawn in 3D');
  if (shots) {
    await ev(() => PlanBuilder.photoMatch.toggle(false)); await ev(() => PlanBuilder.view3d.fit()); await p.waitForTimeout(1500);
    await p.screenshot({ path: shots + '/guess-3d.png' });
    await p.click('[data-view="plan"]'); await p.waitForTimeout(600); await ev(() => PlanBuilder.plan.fit()); await p.waitForTimeout(400);
    await p.screenshot({ path: shots + '/guess-2d.png' });
    await p.click('[data-view="3d"]'); await p.waitForTimeout(500); await p.click('#v-photos');
  }

  // the estimate shows them as unverified while the question is open; answering clears the marks
  // (the question is answered in ❓ Questions; here straight through the same function)
  await ev(async () => { const Q = await import('./js/planquestions.js'); const q = PlanBuilder.project.planQuestions.find(x => x.kind === 'guess'); Q.answerQuestion(PlanBuilder, q, 'checked'); });
  assert.equal(await ev(() => PlanBuilder.level.rooms.some(x => x.unverified)), false, 'answered: marks cleared');

  // guessing again replaces the last guess (no doubles)
  const n1 = await ev(() => PlanBuilder.level.rooms.length);
  await p.click('#pm-guess'); await p.waitForTimeout(400);
  assert.equal(await ev(() => PlanBuilder.level.rooms.length), n1, 'a second guess replaces the first');
  assert.equal(await ev(() => PlanBuilder.project.planQuestions.filter(x => x.kind === 'guess').length), 1);

  // take it out: back to the traced walls only
  await p.click('#pm-unguess'); await p.waitForTimeout(300);
  assert.deepEqual(await ev(() => { const L = PlanBuilder.level; return [L.rooms.length, L.walls.length, L.openings.length, L.items.length, PlanBuilder.project.planQuestions.filter(x => x.kind === 'guess').length, PlanBuilder.project.roofs.length]; }), [0, 4, 0, 0, 0, 0]);

  // a floor with a room drawn by hand is left alone
  await ev(async () => { const M = await import('./js/model.js'); M.addRoom(PlanBuilder.level, M.rectPts(0, 0, 12, 12), { name: 'Den' }); PlanBuilder.commit('Den'); });
  await p.click('#pm-guess'); await p.waitForTimeout(300);
  assert.deepEqual(await ev(() => PlanBuilder.level.rooms.map(x => x.name)), ['Den'], 'hand-drawn rooms untouched');
  assert.ok(/already has rooms/.test(await p.textContent('#pm-guess-msg')));

  // no walls yet: it says to trace them first
  await ev(() => { const L = PlanBuilder.level; L.rooms = []; L.walls = []; PlanBuilder.commit('cleared'); });
  await p.click('#pm-guess'); await p.waitForTimeout(300);
  assert.ok(/Trace the outside walls first/.test(await p.textContent('#pm-guess-msg')));

  // an L-shaped house with the street on the left of the plan, no garage, 3 bedrooms asked for
  await ev(async () => {
    const M = await import('./js/model.js'); const L = PlanBuilder.level;
    const pts = [{ x: 0, y: 0 }, { x: 48, y: 0 }, { x: 48, y: 30 }, { x: 28, y: 30 }, { x: 28, y: 56 }, { x: 0, y: 56 }];
    pts.forEach((a, i) => M.addWall(L, a, pts[(i + 1) % pts.length], { exterior: true }));
    PlanBuilder.commit('L-shape');
  });
  await p.selectOption('#pm-street', 'left'); await p.selectOption('#pm-garage', 'none'); await p.selectOption('#pm-beds', '3');
  await p.click('#pm-guess'); await p.waitForTimeout(500);
  const l = await ev(() => { const L = PlanBuilder.level; return { names: L.rooms.map(x => x.name), area: L.rooms.reduce((s, x) => { let a = 0; x.points.forEach((p0, i) => { const q = x.points[(i + 1) % x.points.length]; a += p0.x * q.y - q.x * p0.y; }); return s + Math.abs(a) / 2; }, 0) }; });
  assert.equal(l.names.filter(n => /bedroom/i.test(n)).length, 3, '3 bedrooms: ' + l.names.join(', '));
  assert.ok(!l.names.includes('Garage'));
  assert.ok(Math.abs(l.area - (48 * 30 + 28 * 26)) < 20, 'rooms fill the L exactly: ' + l.area);

  assert.deepEqual(errs, [], 'no errors: ' + errs.join(' | '));
  await b.close();
  console.log('PlanBuilder guess-the-inside test passed');
})().catch(e => { console.error(e); process.exit(1); });
