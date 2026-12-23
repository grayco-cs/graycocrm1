// test_PBBUILD.mjs <build-dir> — patch PBBUILD (owner 12/3: "the build button doesnt work , make sure this planbuilder works
// well"). Offline harness, made-up plan sets drawn at run time (planbuilder/tests/plangen.mjs → the temp folder, never
// committed), nothing leaves this computer.
//   The cause: the plan-set window's Build button was DISABLED until a floor plan was read to scale — but it looked the same
//   as an enabled button and nothing said why, so on a set whose floor plan could not be read (no plan, no scale) or while
//   the set was still reading, pressing Build did nothing. The CRM's data-entry toast also sat over the bottom of the 📐 tab
//   and took the taps meant for PlanBuilder's buttons.
//   A. desktop 1440 px, a 5-sheet set (cover, A1.1 FLOOR PLAN, MEP1.1 MEP LOFT PLAN whose note says 1/8" but whose dimensions
//      say 1/4" ("0 of 7 dimensions agree"), A5.1 details, A6.1 schedules):
//      1. Build is never disabled; pressed while reading it is queued (a message says so) and builds when reading ends;
//      2. the build: one level from A1.1 (11 walls, rooms), the MEP sheet a layer, never walls; the toast says
//         "Walls from A1.1" and "Not used for walls: … MEP1.1 (MEP plan) … A5.1 (Details) … A6.1 (Schedules)"; the 3D is built;
//      3. after the build every view button (2D / Split / 3D / Studio / Estimate), ❓ Questions and ▤ Plan layers answer,
//         the Estimate has lines; no blocking pop-up anywhere.
//   B. the same set + 40 more MEP sheets: Build, then "Build now" mid-read → it stops and builds A1.1 (floor plans are read
//      first); Stop reading is hidden once reading has ended.
//   C. no floor plan at all (cover, MEP1.1, details, schedules): Build → an inline message: nothing to build, no floor plan
//      among the 4 sheets, "Not used for walls: … MEP1.1 (MEP plan) …", a next step; "Open MEP1.1" opens it; the job is not
//      touched; setting "What it is" → Floor plan reads it again and the message follows.
//   D. a floor plan with no scale: Build → "A1.1 FLOOR PLAN: no scale could be read" + Open A1.1; 📏 Set the scale → two
//      clicks → asked inline (no prompt) → typed 20' → "Ready to build" → Build → 11 walls.
//   E. "In this job (replaces its levels)": no confirm pop-up; the toast has ↶ Undo and Undo puts the old levels back.
//   F. "Read a sheet as a picture" opens the picture reader on the sheet that was open (page 2).
//   G. toasts never take a tap: PlanBuilder's toast is pointer-events none (its own buttons still tap) and sits at the top
//      while the plan-set window is open; Build under a toast is still what a tap hits.
//   H. iPhone 13 (390 px): the plan-set window fits (no sideways scroll), the Build button is on screen (sticky footer)
//      and a tap on it builds.
//   I. the CRM (index.html), 📐 tab, data-entry mode on: the "recorded, nothing was sent" toast is pointer-events none and
//      at the top over the PlanBuilder frame.
//   J. no page errors, no dialogs.
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 260) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/dev/shm', 'pbbuild-'));

/* ── the plan sets, drawn here ── */
const G = await import(pathToFileURL(path.join(build, 'planbuilder/tests/plangen.mjs')).href);
const SETS = (() => {
  const [W, Hh] = [2592, 1728], k = 18, ox = 400, oy = 1300, B = G.houseOneTruth(), proj = 'DEMO LOFT OFFICE TI';
  const plan = (pg, light, dims = true) => {
    G.drawBuilding(pg, B, k, ox, oy, light ? { light: true } : { tags: true, fixtures: B.fixtures });
    if (!dims) return;
    G.dimension(pg, k, ox, oy, -0.25, 56.25, -6, true); [[-0.25, 22], [22, 40], [40, 56.25]].forEach(([a, b]) => G.dimension(pg, k, ox, oy, a, b, -3.5, true));
    G.dimension(pg, k, ox, oy, -0.25, 32.25, -6, false); G.dimension(pg, k, ox, oy, -0.25, 18, -3.5, false); G.dimension(pg, k, ox, oy, 18, 32.25, -3.5, false);
  };
  const notes = (pg, t) => { pg.text(200, 1500, t, 14, { bold: true }); for (let j = 0; j < 20; j++) pg.text(200, 1460 - j * 14, `${j + 1}. THE CONTRACTOR SHALL VERIFY ALL CONDITIONS IN THE FIELD BEFORE WORK ITEM ${j + 1}.`, 7); for (let j = 0; j < 3; j++) { const x = 1100 + j * 380; pg.rect(x, 1000, 320, 320, 0.6); G.drawingTitle(pg, x, 970, 'DETAIL ' + (j + 1), '1 1/2" = 1\'-0"'); } };
  const make = (rows, extraMep = 0, opts = {}) => {
    const doc = new G.Pdf(), all = rows.concat(Array.from({ length: extraMep }, (_, i) => ['MEP2.' + (i + 1), 'MEP PLAN AREA ' + (i + 1)]));
    let pg = doc.page(W, Hh); G.titleBlock(pg, { project: proj, number: 'G0.1', title: 'COVER SHEET' }); pg.text(200, 1500, proj, 36, { bold: true });
    G.table(pg, 200, 1300, 'SHEET INDEX', [['SHEET', 80], ['TITLE', 300]], [['G0.1', 'COVER SHEET'], ...all.slice(0, 40)]);
    for (const [num, title] of all) {
      pg = doc.page(W, Hh); G.titleBlock(pg, { project: proj, number: num, title });
      if (num === 'A1.1') { plan(pg, false, !opts.noScale); if (opts.noScale) pg.text(ox, oy - 42 * k, 'FLOOR PLAN', 12, { bold: true }); else { G.drawingTitle(pg, ox, oy - 42 * k, 'FLOOR PLAN', '1/4" = 1\'-0"'); G.scaleBar(pg, ox + 420, oy - 42 * k - 6, k); } }
      else if (/^MEP/.test(num)) { plan(pg, true); for (let x = 4; x < 56; x += 8) pg.rect(ox + x * k, oy - 10 * k, 2 * k, 2 * k, 0.4); G.drawingTitle(pg, ox, oy - 42 * k, title, '1/8" = 1\'-0"'); }
      else if (/SCHEDULE/.test(title)) G.table(pg, 200, 1500, 'DOOR SCHEDULE', [['MARK', 60], ['SIZE', 120], ['TYPE', 140]], [['1', '3\'-0" x 6\'-8"', 'ENTRY'], ['2', '2\'-8" x 6\'-8"', 'PANEL']]);
      else notes(pg, title);
    }
    return doc.save();
  };
  const full = [['A1.1', 'FLOOR PLAN'], ['MEP1.1', 'MEP LOFT PLAN'], ['A5.1', 'DETAILS'], ['A6.1', 'DOOR AND WINDOW SCHEDULES']];
  const out = {
    full: make(full), big: make(full, 40),
    nofloor: make([['MEP1.1', 'MEP LOFT PLAN'], ['A5.1', 'DETAILS'], ['A6.1', 'DOOR AND WINDOW SCHEDULES']]),
    noscale: make([['A1.1', 'FLOOR PLAN'], ['A0.2', 'GENERAL NOTES'], ['A5.1', 'DETAILS']], 0, { noScale: true }),
  };
  const files = {}; for (const [n, b] of Object.entries(out)) { files[n] = path.join(TMP, 'demo-loft-' + n + '.pdf'); fs.writeFileSync(files[n], b); }
  return files;
})();

/* ── PlanBuilder on its own ── */
async function pb(opt) {
  const A = await H.computer('pb', Object.assign({ build }, opt || {}));
  const p = A.page(); p.setDefaultTimeout(120000);
  await p.addInitScript(() => { try { localStorage.setItem('pb.noStart', '1'); } catch (e) {} });   /* PBEASY: the start page is not what this test is about */
  await p.goto('http://app.local/planbuilder/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.plan, null, { timeout: 90000 });
  await A.ev(() => { window._gcNotify = () => Promise.resolve({ ok: true }); });
  return A;
}
async function openSet(A, file, target) {
  const p = A.page();
  await A.ev(() => { window.__pbPlanSet = null; if (!document.querySelector('#modal').hidden) PlanBuilder.closeModal(); });
  await A.ev(() => document.querySelector('[data-view="plan"]').click());
  await A.ev(() => document.querySelector('#btn-import').click());
  await p.setInputFiles('#imp-file', file);
  await p.waitForSelector('#ps-build', { timeout: 60000 });
  if (target) await p.selectOption('#ps-target', target);
}
const doneRead = A => A.page().waitForFunction(() => window.__pbPlanSet && window.__pbPlanSet.done, null, { timeout: 180000 });
const msg = A => A.ev(() => { const m = document.querySelector('#ps-msg'); return m && !m.hidden ? m.innerText : ''; });
const levels = A => A.ev(() => PlanBuilder.project.levels.map(L => ({ name: L.name, walls: L.walls.length, rooms: L.rooms.length })));
const built = A => A.page().waitForFunction(() => !document.querySelector('#ps-build'), null, { timeout: 120000 }).then(() => true, () => false);
const tapAt = async (A, sel) => { const r = await A.ev(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y); return { x, y, hit: !!hit && (hit === e || e.contains(hit)), what: hit ? (hit.id || hit.className || hit.tagName) : null }; }, sel); if (r && r.hit) await A.page().mouse.click(r.x, r.y); return r; };

try {
  /* ══ A. desktop: Build pressed while reading is queued, then builds; what was built; every button after ══ */
  console.log('A. desktop: the 5-sheet set (floor plan + MEP loft plan + details + schedules)');
  let A = await pb();
  const before = await levels(A);
  await openSet(A, SETS.full, 'new');
  const early = await A.ev(() => ({ dis: document.querySelector('#ps-build').disabled, done: !!(window.__pbPlanSet && window.__pbPlanSet.done) }));
  ok(!early.dis, 'A1. Build is not disabled while reading', early);
  const t1 = await tapAt(A, '#ps-build');
  ok(t1 && t1.hit, 'A1. a tap on Build reaches it', t1);
  const qm = await msg(A);
  ok(early.done || /Build is queued/.test(qm) || !(await A.ev(() => !!document.querySelector('#ps-build'))), 'A1. pressed while reading: "Build is queued" (or the read had already ended and it built)', qm);
  ok(await built(A), 'A1. it builds by itself when reading ends (the window closes)');
  await A.page().waitForFunction(() => PlanBuilder.view3d && !PlanBuilder.view3d.building && PlanBuilder.view === '3d', null, { timeout: 90000 }).catch(() => {});
  const L1 = await levels(A);
  ok(L1.length === 1 && L1[0].walls === 11 && L1[0].rooms >= 8, 'A2. one level from A1.1: 11 walls, the rooms', L1);
  const PL = await A.ev(() => { const P = PlanBuilder.project; return { layers: Object.keys(P.planLayers || {}).filter(k => /^[A-Z]{1,2}$/.test(k)), src: P.levels.map(L => L.planSrc && L.planSrc.sheet), toast: document.querySelector('#toast').innerText, view: PlanBuilder.view }; });
  ok(PL.src.join() === 'A1.1', 'A2. the walls come from A1.1 only (never from MEP1.1)', PL.src);
  ok(PL.layers.includes('M'), 'A2. MEP1.1 is a layer (M), not walls', PL.layers);
  ok(/Walls from A1\.1/.test(PL.toast) && /Not used for walls:.*MEP1\.1 \(MEP plan\)/.test(PL.toast) && /A5\.1 \(Details\)/.test(PL.toast) && /A6\.1 \(Schedules\)/.test(PL.toast), 'A2. the toast says which sheet the walls came from and which were not used for walls', PL.toast);
  ok(PL.view === '3d', 'A2. the 3D is built ("Build the 3D when done")', PL.view);
  ok(JSON.stringify(before) !== JSON.stringify(L1), 'A2. a new job was made from the set');
  // A3. every button in the flow answers
  const views = {};
  for (const v of ['plan', 'split', '3d', 'studio', 'estimate']) { await A.ev(x => document.querySelector(`[data-view="${x}"]`).click(), v); await sleep(v === '3d' || v === 'studio' ? 2500 : 600); views[v] = await A.ev(() => PlanBuilder.view); }
  ok(Object.entries(views).every(([k, v]) => k === v), 'A3. 2D / Split / 3D / Studio / Estimate each open', views);
  const est = await A.ev(() => { const t = (document.querySelector('#estimate-pane') || document.querySelector('.estimate') || document.body).innerText; return { lines: (t.match(/\$[\d,]+\.\d\d/g) || []).length, unv: /unverified|question/i.test(t) }; });
  ok(est.lines > 3, 'A3. the Estimate has priced lines from the plan', est);
  await A.ev(() => document.querySelector('[data-view="plan"]').click());
  const qb = await A.ev(() => { const b = document.querySelector('#pb-q-btn'); if (!b) return null; b.click(); return { open: !document.querySelector('#modal').hidden, h: (document.querySelector('#modal h2') || {}).textContent || '' }; });
  ok(qb && qb.open && /Questions on the plans/.test(qb.h), 'A3. ❓ Questions opens the questions', qb);
  await A.ev(() => PlanBuilder.closeModal());
  const lay = await A.ev(() => { const b = document.querySelector('#pb-lay-btn'); if (!b) return null; b.click(); const on = !!document.querySelector('#pb-layers'); const c = document.querySelector('#pb-layers input[data-d]'); let off = null, d = c && c.dataset.d; if (c) { c.click(); off = PlanBuilder.project.planLayers.on[d]; c.click(); } const back = d ? PlanBuilder.project.planLayers.on[d] : null; b.click(); return { on, d, off, back, closed: !document.querySelector('#pb-layers') }; });
  ok(lay && lay.on && lay.off === false && lay.back === true && lay.closed, 'A3. ▤ Plan layers opens, a layer toggles off and on, it closes', lay);
  await A.close();

  /* ══ B. Build now mid-read; Stop reading ══ */
  console.log('B. a 45-sheet set: "Build now" mid-read builds from what is read (floor plans first)');
  A = await pb();
  await openSet(A, SETS.big, 'new');
  await A.ev(() => document.querySelector('#ps-build').click());
  ok(/Build is queued/.test(await msg(A)), 'B1. Build while reading → queued, and the button now says Build now', await A.ev(() => document.querySelector('#ps-build').textContent));
  await A.page().waitForFunction(() => /Reading the drawings/.test((document.querySelector('#ps-status') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => {});
  const mid = await A.ev(() => ({ st: document.querySelector('#ps-status').textContent, done: !!(window.__pbPlanSet && window.__pbPlanSet.done) }));
  await A.ev(() => { const b = document.querySelector('#ps-build'); if (b) b.click(); });
  ok(await built(A), 'B1. Build now → it stops reading and builds', mid);
  const LB = await levels(A);
  ok(LB.length === 1 && LB[0].walls === 11, 'B1. the floor plan was read first, so the build has A1.1\'s 11 walls', { LB, mid });
  // Stop reading
  await openSet(A, SETS.big, 'new');
  await A.page().waitForFunction(() => /Reading the drawings/.test((document.querySelector('#ps-status') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => {});
  await A.ev(() => document.querySelector('#ps-cancel').click());
  await doneRead(A);
  const st = await A.ev(() => ({ st: document.querySelector('#ps-status').textContent, stopHidden: document.querySelector('#ps-cancel').hidden, read: window.__pbPlanSet.sheets.filter(s => s.geomRead).length, n: window.__pbPlanSet.sheets.length }));
  ok(/Stopped/.test(st.st) && st.stopHidden && st.read < st.n, 'B2. Stop reading stops (what was read is kept) and the button goes away', st);
  await A.ev(() => document.querySelector('#ps-build').click());
  ok(await built(A), 'B2. Build after a stop builds what was read');
  await A.close();

  /* ══ C. no floor plan ══ */
  console.log('C. no floor plan in the set: Build says why, which sheets, and what to do');
  A = await pb();
  const C0 = await levels(A);
  await openSet(A, SETS.nofloor, 'level');
  await doneRead(A);
  const tC = await tapAt(A, '#ps-build');
  await sleep(300);
  const mC = await msg(A);
  ok(tC && tC.hit, 'C1. the tap reaches Build', tC);
  ok(/Nothing to build yet/.test(mC) && /No architectural floor plan was found among the 4 sheets/.test(mC), 'C1. an inline message: nothing to build, no floor plan among the 4 sheets', mC);
  ok(/Not used for walls:.*MEP1\.1 \(MEP plan\).*A5\.1 \(Details\).*A6\.1 \(Schedules\)/.test(mC) && /Next step/.test(mC), 'C1. it names the sheets not used for walls and gives a next step', mC);
  ok(JSON.stringify(await levels(A)) === JSON.stringify(C0) && await A.ev(() => !!document.querySelector('#ps-build')), 'C1. the job is not touched; the window stays open');
  await A.ev(() => { const b = [...document.querySelectorAll('#ps-msg [data-open]')].find(b => /MEP1\.1/.test(b.textContent)); b.click(); });
  await sleep(800);
  ok(/^MEP1\.1/.test(await A.ev(() => document.querySelector('#ps-vinfo').textContent)), 'C2. "Open MEP1.1" opens that sheet in the review');
  // the person says it IS the floor plan: read again as one; the message follows (built or a reason — never a guess)
  await A.ev(() => { const s = document.querySelector('#ps-kind-set'); s.value = 'plan'; s.dispatchEvent(new Event('change')); });
  await A.page().waitForFunction(() => { const S = window.__pbPlanSet; const s = S.sheets.find(x => x.number === 'MEP1.1'); return s.kind === 'plan' && s.disc === 'A' && s.geomRead; }, null, { timeout: 30000 });
  await sleep(800);
  const mC3 = await msg(A);
  ok(/Ready to build|MEP1\.1.*(no walls|no scale)/.test(mC3), 'C3. "What it is → Floor plan" reads it again and the message follows', mC3);
  await A.close();

  /* ══ D. no scale: set it inline ══ */
  console.log('D. a floor plan with no scale: Build says so; 📏 Set the scale asks inline');
  A = await pb();
  await openSet(A, SETS.noscale, 'new');
  await doneRead(A);
  await A.ev(() => document.querySelector('#ps-build').click());
  const mD = await msg(A);
  ok(/A1\.1 FLOOR PLAN: no scale could be read/.test(mD) && /Set the scale/.test(mD), 'D1. Build → "A1.1 FLOOR PLAN: no scale could be read" with the fix', mD);
  await A.ev(() => [...document.querySelectorAll('#ps-msg [data-open]')].find(b => /A1\.1/.test(b.textContent)).click());
  await sleep(1000);
  await A.ev(() => document.querySelector('#ps-tools [data-t="scale"]').click());
  await sleep(600);
  // two clicks 20 ft apart along the bottom wall line (the plan is drawn at 18 pt per foot from x 400)
  const pts = await A.ev(() => { const S = window.__pbPlanSet, cv = document.querySelector('#ps-canvas'), r = cv.getBoundingClientRect(), V = S.view, Z = cv.width / (V.x1 - V.x0); const y = (V.y0 + V.y1) / 2; return [400, 400 + 20 * 18].map(x => ({ x: r.left + (x - V.x0) * Z * r.width / cv.width, y: r.top + (y - V.y0) * Z * r.height / cv.height })); });
  for (const q of pts) { await A.page().mouse.click(q.x, q.y); await sleep(400); }
  const ask = await A.ev(() => { const a = document.querySelector('#ps-ask'); return a && !a.hidden ? a.innerText : ''; });
  ok(/How long is the dimension/.test(ask) && !A.dialogs.length, 'D2. two clicks → asked right in the window (no prompt pop-up)', ask);
  await A.page().fill('#ps-len', '20\'');
  await A.ev(() => document.querySelector('#ps-len-ok').click());
  await A.page().waitForFunction(() => window.__pbPlanSet.set.levels.length === 1, null, { timeout: 30000 }).catch(() => {});
  await sleep(500);
  const mD3 = await msg(A);
  ok(/Ready to build/.test(mD3) && /A1\.1/.test(mD3), 'D3. the scale set by hand → "Ready to build: … from A1.1"', mD3);
  await A.ev(() => document.querySelector('#ps-build').click());
  ok(await built(A), 'D3. Build builds');
  const LD = await levels(A);
  ok(LD.length === 1 && LD[0].walls === 11, 'D3. 11 walls from the scale typed in', LD);

  /* ══ E. replace this job's levels: no confirm, ↶ Undo on the toast ══ */
  console.log('E. "In this job (replaces its levels)": no pop-up; ↶ Undo puts them back');
  await A.ev(() => { PlanBuilder.level.walls.splice(0, 3); PlanBuilder.commit('test: three walls off'); });
  const E0 = await levels(A);
  await openSet(A, SETS.full, 'level');
  await doneRead(A);
  await A.ev(() => document.querySelector('#ps-build').click());
  ok(await built(A), 'E1. Build replaces the levels with no confirm pop-up', A.dialogs);
  const E1 = await levels(A);
  const undoBtn = await A.ev(() => [...document.querySelectorAll('#toast button')].some(b => /Undo/.test(b.textContent)));
  ok(E1[0].walls === 11 && undoBtn, 'E1. the toast offers ↶ Undo', { E1, undoBtn });
  await A.ev(() => [...document.querySelectorAll('#toast button')].find(b => /Undo/.test(b.textContent)).click());
  await sleep(500);
  ok(JSON.stringify(await levels(A)) === JSON.stringify(E0), 'E2. ↶ Undo puts the old levels back', { now: await levels(A), E0 });

  /* ══ F. Read a sheet as a picture: on the sheet that was open ══ */
  console.log('F. "Read a sheet as a picture" opens the picture reader on that sheet');
  await openSet(A, SETS.full, 'new');
  await doneRead(A);
  await A.ev(() => { const r = [...document.querySelectorAll('.ps-row')].find(r => /A1\.1/.test(r.textContent)); r.click(); });
  await sleep(500);
  await A.ev(() => document.querySelector('#ps-picture').click());
  await A.page().waitForFunction(() => document.querySelector('#imp-work') && !document.querySelector('#imp-work').hidden, null, { timeout: 60000 }).catch(() => {});
  const F = await A.ev(() => ({ page: (document.querySelector('#imp-page') || {}).value, on: (document.querySelector('.imp-thumb.on') || {}).dataset ? document.querySelector('.imp-thumb.on').dataset.page : null }));
  ok(F.page === '2' && F.on === '2', 'F1. the picture reader opens on page 2 (A1.1, the sheet open in the review)', F);
  await A.ev(() => document.querySelector('#imp-go').click());
  await sleep(300);
  const fT = await A.ev(() => document.querySelector('#toast').innerText);
  ok(/overall width|walls/i.test(fT) || await A.ev(() => document.querySelector('#modal').hidden), 'F2. "Create the plan" answers (walls drawn, or what to type)', fT);
  await A.ev(() => { if (!document.querySelector('#modal').hidden) PlanBuilder.closeModal(); });

  /* ══ G. toasts never take a tap ══ */
  console.log('G. toasts never cover a tap');
  await openSet(A, SETS.nofloor, 'new');
  await doneRead(A);
  await A.ev(() => PlanBuilder.toast('A long message that sits on the screen while the plan-set window is open — the Build button must still take the tap.', 15000));
  const G1 = await A.ev(() => { const t = document.querySelector('#toast'), r = t.getBoundingClientRect(); return { pe: getComputedStyle(t).pointerEvents, top: Math.round(r.top) }; });
  ok(G1.pe === 'none' && G1.top < 120, 'G1. PlanBuilder\'s toast takes no taps and sits at the top over the plan-set window', G1);
  const tG = await tapAt(A, '#ps-build');
  ok(tG && tG.hit && /Nothing to build yet/.test(await msg(A)), 'G2. a tap on Build with a toast up still reaches Build', tG);
  await A.ev(() => PlanBuilder.toast('With a button', 15000, { label: 'Act', run: () => { window.__acted = 1; } }));
  const G3 = await A.ev(() => { const b = [...document.querySelectorAll('#toast button')].find(b => b.textContent === 'Act'); return getComputedStyle(b).pointerEvents; });
  ok(G3 === 'auto', 'G3. a toast\'s own button still takes its tap', G3);
  await A.ev(() => PlanBuilder.closeModal());
  ok(!A.dialogs.length, 'J. no dialogs on the desktop', A.dialogs);
  ok(!A.errs.length, 'J. no page errors on the desktop', A.errs);
  await A.close();

  /* ══ H. iPhone ══ */
  console.log('H. iPhone 13 (390 px)');
  A = await pb({ mobile: true });
  await openSet(A, SETS.full, 'new');
  await doneRead(A);
  await sleep(500);
  const H1 = await A.ev(() => { const c = document.querySelector('#modal .modal-card'), b = document.querySelector('#ps-build').getBoundingClientRect(); return { sw: c.scrollWidth, cw: c.clientWidth, docW: document.documentElement.scrollWidth, vw: innerWidth, bTop: Math.round(b.top), bBot: Math.round(b.bottom), vh: innerHeight }; });
  ok(H1.sw <= H1.cw + 1 && H1.docW <= H1.vw + 1, 'H1. the plan-set window fits a phone (no sideways scroll)', H1);
  ok(H1.bTop >= 0 && H1.bBot <= H1.vh, 'H1. Build is on screen without scrolling (sticky footer)', H1);
  const tH = await A.ev(() => { const e = document.querySelector('#ps-build'), b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { hit: hit === e || e.contains(hit), x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  ok(tH.hit, 'H2. nothing covers Build on a phone', tH);
  await A.page().touchscreen.tap(tH.x, tH.y);
  ok(await built(A), 'H2. a tap on Build builds on a phone');
  const LH = await levels(A);
  ok(LH.length === 1 && LH[0].walls === 11, 'H2. 11 walls', LH);
  ok(!A.errs.length && !A.dialogs.length, 'J. no page errors / dialogs on the phone', { errs: A.errs, dialogs: A.dialogs });
  await A.close();

  /* ══ I. the CRM's data-entry toast over the 📐 tab ══ */
  console.log('I. the CRM: the data-entry toast over the 📐 PlanBuilder tab');
  H.onFn('automation-pause', () => ({ ok: true, paused: true, flag: { on: true, by: 'Demo Admin', at: new Date().toISOString() } }));
  const ADMIN = Object.keys(H.ACCOUNTS)[0];
  A = await H.computer('crm', { build });
  await H.signIn(A, ADMIN);
  await A.ev(() => { sessionStorage.setItem('grayco_openpid', ''); window._setView('planbuilder'); });
  let fr = null; for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = A.page().frames().find(f => /\/planbuilder\//.test(f.url())); }
  ok(!!fr, 'I. the 📐 tab shows PlanBuilder');
  await A.ev(() => window._gcPause && window._gcPause.refresh());
  await sleep(500);
  await A.ev(() => fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}));
  const I1 = await H.waitFor(A, () => { const t = [...document.querySelectorAll('[data-gc-pausetoast]')].pop(); if (!t) return null; const r = t.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { text: t.textContent, pe: getComputedStyle(t).pointerEvents, top: Math.round(r.top), vh: innerHeight, hitsToast: hit === t }; }, null, 8000);
  ok(I1 && /nothing was sent/.test(I1.text), 'I1. the data-entry toast shows', I1);
  ok(I1 && I1.pe === 'none' && !I1.hitsToast, 'I1. it takes no taps (they go to what is under it)', I1);
  ok(I1 && I1.top < 80, 'I1. over the PlanBuilder frame it sits at the top, not over PlanBuilder\'s bottom buttons', I1);
  ok(!A.dialogs.length, 'J. no dialogs in the CRM', A.dialogs);
  await A.close();
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
