// PlanBuilder button sweep (patch PBSWEEP): node tools/tests/test_PBSWEEP.mjs [shot-dir]
// Offline only: the generated house fixture (planbuilder/tests/plangen.mjs), a local static server, every cloud call mocked.
// Checks the fixes the sweep made:
//   1. the right panel (a system's line items) starts below the top bar — at 1440 the bar wraps to two rows and covered the panel's ✕;
//      on a phone it stays a bottom sheet
//   2. 📄 Plans opens on the model's first floor plan (it opened an empty pane whose picker already read the first sheet, so picking
//      that sheet did nothing)
//   3. submittal pins in 3D: planbuilder/js/subpins.js places a pin by element id, room name or sheet spot, never guesses the rest;
//      the shell draws them (marker + label, tap → fly + toast); /planbuilder/?plan=bp:…&job=…&submittal=… (the CRM's "Open in
//      PlanBuilder") opens the job's 3D model with the pins and flies to that submittal; a job with no 3D model goes back to the plan set
//   4. ?view=edit (the CRM's ✎ Open in PlanBuilder) opens with ✏️ markups on for staff who mark up, off for everyone else; no $ for
//      staff without the price role
// Round 2: the engine misses found on a second real set (a small architectural-only set: no schedules, no S / MEP sheets) —
//   7. sheet titles stacked on two runs in the title block ("EXTERIOR" / "ELEVATIONS"); a level marker printed on every view is not
//      the title; "ARCHITECTURAL FOUNDATION PLAN" stays an architectural sheet; slopes printed 8" / 1'-0" are 8:12
//   8. door / window size tags with no schedule (3068, PAIR 2868, 10080 OHD, 12080 SLIDER, 4040 + 7'-0" H.H.) are the marks; room
//      labels with their printed area and bracketed finish "(LVT)"; scattered dimension checks are not a scale mismatch; a plan whose
//      walls are drawn 0.7 / 0.5 over lots of paired thin hatch still finds its walls
//   9. the trades: tags counted per plan view, floor finishes from the labels, roofing from the printed pitch, the slab from the
//      printed floor area, labelled devices counted for review — never a made-up quantity
//  10. the build-sequence player has a speed control on a phone (one button cycling 0.5× / 1× / 2× / 4×)
// Round 3 (engine): the slab measured (printed area a cross-check); side-by-side plan views stacked by their centerline marks; the
//   roof plan's outline read (area, eaves, rakes, ridge); stone measured on the exterior elevations; siding & envelope (gross walls
//   floor to floor + gables, openings, stone, house wrap, sheathing, headers); ceilings from an RCP with no types; toilets / bowls from
//   their drawn shapes; countertop SF; stairs interior / exterior; named items (posts as squares, beams, fireplace, shelter door)
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const PB = ROOT + '/planbuilder/js/';

// ---------------------------------------------------------------- the fixture run (in Node)
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js');
const { projectFromSet } = await import(PB + 'automodel.js');
const SP = await import(PB + 'subpins.js');
const house = G.houseOne(), PDF = Buffer.from(house.bytes);
const run = await runAutoTakeoff({ lib, data: house.bytes.slice(0), meta: { jobId: 'JOB1', planFiles: ['SETA'] } });
const project = projectFromSet(run.set, run.record, { jobId: 'JOB1', name: 'House fixture' }).project;
const record = Object.assign({}, run.record, { planFiles: ['SETA'] });
const L0 = project.levels[0], page = L0.planSrc && L0.planSrc.page;
ok(L0.planSrc && Array.isArray(L0.planSrc.m) && page >= 1, 'the fixture model has a floor plan page (planSrc) to pin on', L0.planSrc);
const doc = await lib.getDocument({ data: house.bytes.slice(0), verbosity: 0 }).promise;
const vp = (await doc.getPage(page)).getViewport({ scale: 1 }), size = { w: vp.width, h: vp.height };

// ---------------------------------------------------------------- 3. subpins.js (pure)
ok(JSON.stringify(SP.sheetOf('bp:SETA:p3')) === '{"src":"bp","file":"SETA","page":3}' && SP.sheetOf('x') === null, 'sheet id → plan set + page (the same rule as submittal-core.js)');
const room = (L0.rooms || []).find(r => r.name && L0.rooms.filter(q => q.name === r.name).length === 1 && r.points && r.points.length > 2);
const op = L0.openings[0];
const PINS = [
  { id: 'S1', label: '09 29 00-01', title: 'Gypsum board', status: 'submitted', color: '#d9a036', pin: { sheetId: 'bp:SETA:p' + page, x: 0.5, y: 0.5 } },
  { id: 'S2', label: '08 11 00-01', title: 'Doors', status: 'approved', color: '#2fbf8a', pin: { sheetId: 'bp:SETA:p1', x: 0.1, y: 0.1, elementId: op.id } },
  { id: 'S3', label: '09 65 00-01', title: 'Base', status: 'open', color: '#9aa0a6', pin: { sheetId: 'bp:SETA:p' + page, x: 0.2, y: 0.2, room: room ? room.name : 'none' } },
  { id: 'S4', label: '09 91 00-01', title: 'Paint', status: 'open', color: 'red;x', pin: { sheetId: 'doc:D9:p1', x: 0.5, y: 0.5 } },
  { id: 'S5', label: '07 21 00-01', title: 'Insulation', status: 'open', color: '#d9a036', pin: { sheetId: 'bp:SETA:p' + (page + 50), x: 0.5, y: 0.5 } }];
const out = await SP.placePins(project, PINS, { planFile: 'SETA', pageSize: async pg => (pg === page ? size : null) });
const by = Object.fromEntries(out.placed.map(p => [p.id, p]));
const [a, b, c, d, e, f] = L0.planSrc.m, want = { x: a * size.w * 0.5 + c * size.h * 0.5 + e, z: b * size.w * 0.5 + d * size.h * 0.5 + f };
ok(by.S1 && by.S1.how === 'sheet' && Math.abs(by.S1.pos.x - want.x) < 1e-6 && Math.abs(by.S1.pos.z - want.z) < 1e-6, 'a sheet pin on the model’s floor plan → that spot in feet (sheet point = x × page width, y × page height)', by.S1);
const w = L0.walls.find(x => x.id === op.wallId), t = op.t == null ? 0.5 : op.t;
ok(by.S2 && by.S2.how === 'element' && Math.abs(by.S2.pos.x - (w.a.x + (w.b.x - w.a.x) * t)) < 1e-6, 'an element id (a door) wins over its sheet spot → the door on its wall', by.S2);
ok(!room || (by.S3 && by.S3.how === 'room'), 'a room name used by exactly one room → that room’s middle', by.S3);
ok(out.missed.some(m => m.id === 'S4' && /another plan set or document/.test(m.why)) && out.missed.some(m => m.id === 'S5' && /not one of the model/.test(m.why)), 'a pin on another document / a sheet that is not a floor plan is listed, never guessed', out.missed);
ok(out.placed.every(p => /^#[0-9a-f]{3,8}$/i.test(p.color)) && !/unitPrice|amount|\$/.test(JSON.stringify(out)), 'colours are cleaned; no price in the pins');
ok((await SP.placePins(project, PINS.slice(0, 1), { planFile: 'SETA' })).missed[0].why.includes('not available'), 'no plan set to measure the page → missed, not guessed');

// ---------------------------------------------------------------- round 2: engine checks (synthetic sheets, in Node)
{
  const PS = await import(PB + 'plansheets.js'), PR = await import(PB + 'planreader.js'), AT = await import(PB + 'autotakeoff.js'), SC = await import(PB + 'planscale.js'), VP = await import(PB + 'vectorplan.js');
  const T = (text, x, y, h = 8, extra) => Object.assign({ text, x, y, h, w: text.length * h * 0.6 }, extra || {});
  const W = 2592, H = 1728, num = T('A2.1', 2447, 1577, 44);
  const elev = PS.sheetIdentity([num, T('EXTERIOR', 2461, 1487, 12.6), T('ELEVATIONS', 2453, 1502, 12.6), T('REVISED', 2416, 1464, 9.9), ...[[167, 554], [2287, 554], [227, 1218], [2309, 1218]].map(([x, y]) => T('ROOF BEARING', x, y, 9.5)), T('GROUND FLOOR', 2305, 1488, 9.5)], W, H);
  ok(elev.title === 'EXTERIOR ELEVATIONS' && elev.kind === 'elevation' && elev.disc === 'A', '7. a title on two runs reads whole; a level marker on every view is not the title', elev);
  const fnd = PS.sheetIdentity([T('A1.1', 2447, 1577, 44), T('ARCHITECTURAL', 2440, 1487, 12.6), T('FOUNDATION PLAN', 2433, 1502, 12.6), T('FOUNDATION PLAN', 1980, 1544, 25)], W, H);
  ok(fnd.disc === 'A' && fnd.kind === 'foundation' && /ARCHITECTURAL FOUNDATION PLAN/.test(fnd.title), '7. "ARCHITECTURAL FOUNDATION PLAN" is an architectural foundation sheet (was read as structural)', fnd);
  ok(PS.disciplineOf('S1.1', 'FOUNDATION PLAN') === 'S' && PS.disciplineOf('A1.3', 'ARCHITECTURAL POWER PLAN') === 'E', '7. a structural foundation plan / a power plan keep their disciplines');
  const rp = PR.roofPitchFrom([{ number: 'A1.5', title: 'ROOF PLAN', texts: [T('8" / 1\'-0"', 0, 0), T('8" / 1\'-0"', 50, 0), T('9" / 1\'-0"', 90, 0), T('3/16" = 1\'-0"', 0, 40), T('1 1/2" = 1\'-0"', 0, 80)] }]);
  ok(rp && rp.rise === 8 && rp.others.join() === '9', '7. slopes printed 8" / 1\'-0" read as 8:12 (a drawing scale "3/16" = 1\'-0"" is not a slope)', rp);
  const tags = AT.planSizeTags([T('3068', 100, 100), T('PAIR 2868', 200, 100), T('10080 OHD', 300, 100), T('12080', 400, 100), T('SLIDER', 398, 109), T('4040', 500, 100), T('7\'-0" H.H.', 509, 108), T('4060', 600, 100), T('2817', 700, 100), T('105', 800, 100)]);
  const tg = Object.fromEntries(tags.map(g => [g.mark, g]));
  ok(tg['3068'] && tg['3068'].kind === 'door' && tg['3068'].size === '3\'-0" x 6\'-8"' && tg['PAIR 2868'].leaves === 2 && tg['10080 OHD'].type === 'overhead door' && tg['12080 SLIDER'] && tg['12080 SLIDER'].type === 'sliding door', '8. door size tags: 3068 single, PAIR 2868 (2 leaves), 10080 OHD overhead, 12080 + SLIDER under it a slider', tags);
  ok(tg['4040'].kind === 'window' && tg['4060'].kind === 'window' && tg['4060'].h === 6 && !tg['2817'] && !tg['105'], '8. window tags (head height beside it, or under a door height); 2817 (1\'-7" high) and room numbers are not tags');
  const labs = AT.roomLabels([T('WORKSHOP', 607, 607, 12.5), T('105', 634, 620, 12.5), T('(SEALED CONC.)', 614, 632), T('MECH', 900, 721, 12.5), T('102', 908, 735, 12.5), T('(SEALED', 943, 727), T('CONC.)', 948, 736), T('BED 1', 1550, 908, 12.5), T('186 SF', 1547, 922, 12.5), T('(CARPET)', 1549, 931), T('FULL HEIGHT FRP', 523, 578), T('GROUND FLOOR: 2800 SF', 1001, 1444, 12.5)]);
  const lb = Object.fromEntries(labs.map(r => [r.name, r]));
  ok(lb.WORKSHOP && lb.WORKSHOP.no === '105' && lb.WORKSHOP.finish === 'SEALED CONC.' && lb['BED 1'] && lb['BED 1'].sf === 186 && lb['BED 1'].finish === 'CARPET' && !lb['GROUND FLOOR: 2800 SF'] && !lb['FULL HEIGHT FRP'], '8. room labels: name, number / printed area, bracketed finish', labs);
  ok(lb.MECH && lb.MECH.finish === 'SEALED CONC.', '8. a bracketed finish split over two runs "(SEALED" + "CONC.)" reads whole', lb.MECH);
  // scale: dimension strings over their lines — scattered around another scale is not a mismatch; one tight other scale is
  const dimSet = ks => { const texts = [], segs = []; ks.forEach((r, i) => { const y = 100 + i * 40, len = 120; texts.push({ text: Math.round(len * r / 13.5 * 12) / 12 >= 1 ? `${Math.floor(len * r / 13.5)}'-${Math.round((len * r / 13.5 % 1) * 12) % 12}"` : '1\'-0"', x: 200, y, h: 6, cx: 260, cy: y - 3, rot: 0 }); segs.push({ x1: 200, y1: y + 2, x2: 200 + len, y2: y + 2, w: 0.25 }); }); texts.push({ text: '3/16" = 1\'-0"', x: 200, y: 900, h: 7 }); return SC.sheetScale(texts, segs); };
  const scat = dimSet([0.90, 0.95, 0.97, 1.02, 0.86, 0.93, 0.99, 1.0, 0.91, 0.96, 0.88, 0.94]), tight = dimSet(Array(10).fill(0.9));
  ok(!scat.mismatch && tight.mismatch, '8. dims scattered around another scale (RCP fixture spacings) are no scale question; one tight other scale still is', { scat: scat.mismatch, tight: tight.mismatch, n: tight.dims });
  // walls drawn 0.72 (faces) + 0.48 (sheathing) with lots of paired thin hatch: the walls are the heavy class
  { const k = 1 / 13.5, segs = [], fills = [], ln = (x1, y1, x2, y2, w) => segs.push({ x1, y1, x2, y2, w, g: 0 });
    const box = (x0, y0, x1, y1, t, w) => { ln(x0, y0, x1, y0, w); ln(x1, y0, x1, y1, w); ln(x1, y1, x0, y1, w); ln(x0, y1, x0, y0, w); ln(x0 + t, y0 + t, x1 - t, y0 + t, w); ln(x1 - t, y0 + t, x1 - t, y1 - t, w); ln(x1 - t, y1 - t, x0 + t, y1 - t, w); ln(x0 + t, y1 - t, x0 + t, y0 + t, w); };
    box(300, 300, 300 + 40 / k, 300 + 60 / k, 8.4, 0.72);
    [[1.1, 0.48], [7.8, 0.48]].forEach(([o]) => box(300 + o, 300 + o, 300 + 40 / k - o, 300 + 60 / k - o, 0.001, 0.48));
    ln(300 + 20 / k, 308.4, 300 + 20 / k, 300 + 60 / k - 8.4, 0.72); ln(300 + 20 / k + 6, 308.4, 300 + 20 / k + 6, 300 + 60 / k - 8.4, 0.72);
    for (let i = 0; i < 300; i++) { const x = 1300 + (i % 15) * 70, y = 300 + Math.floor(i / 15) * 26; ln(x, y, x + 60, y, 0.25); ln(x, y + 6, x + 60, y + 6, 0.25); }
    const P = VP.readFloorPlan({ segs, fills, arcs: [], circles: [], boxes: [] }, [], k, W, H, { area: { x0: 100, x1: 2400, y0: 100, y1: 1600 } });
    const len = P.walls.reduce((a, w2) => a + Math.hypot(w2.b.x - w2.a.x, w2.b.y - w2.a.y), 0);
    ok(len > 180 && len < 300, '8. walls drawn 0.7 / 0.5 beside lots of paired thin hatch are still the walls (' + Math.round(len) + ' LF; the hatch was taken for walls before)', { len, n: P.walls.length }); }
  // the trades on a small synthetic set: two plan views on one sheet, no schedules
  { const wl = (ax, ay, bx, by, ext) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.5, ext });
    const rect = (w, d) => [wl(0, 0, w, 0, 1), wl(w, 0, w, d, 1), wl(w, d, 0, d, 1), wl(0, d, 0, 0, 1), wl(w / 2, 0, w / 2, d, 0)];
    const v1 = [T('3068', 10, 10), T('3068', 20, 40), T('PAIR 2868', 30, 70), T('4040', 400, 10), T('7\'-0" H.H.', 405, 18), T('10080 OHD', 50, 100), T('WORKSHOP', 60, 60, 12.5), T('105', 62, 74, 12.5), T('(SEALED CONC.)', 60, 86), T('GROUND FLOOR: 2800 SF', 100, 300, 12.5), T('ELEC WATER', 120, 120), T('HEATER', 120, 129)];
    const v2 = [T('2468', 10, 10), T('4860', 200, 10), T('4860', 300, 10), T('8\'-0" H.H.', 304, 18), T('BED 1', 60, 60, 12.5), T('186 SF', 60, 74, 12.5), T('(CARPET)', 60, 86), T('BED 2', 160, 60, 12.5), T('186 SF', 160, 74, 12.5), T('(CARPET)', 160, 86)];
    const set = { spec: { rooms: [], doors: [], windows: [] }, roofPitch: { rise: 8, sheet: 'A1.5', text: '8" / 1\'-0"', others: [] },
      sheets: [{ i: 2, number: 'A1.2', title: 'GROUND FLOOR PLAN', kind: 'plan', disc: 'A', view: { n: 1 }, texts: v1 }, { i: 2, number: 'A1.2', title: '2ND FLOOR PLAN', kind: 'plan', disc: 'A', view: { n: 2 }, texts: v2 },
        { i: 1, number: 'A1.1', title: 'ARCHITECTURAL FOUNDATION PLAN', kind: 'foundation', disc: 'A', texts: [] }, { i: 5, number: 'A1.5', title: 'ROOF PLAN', kind: 'roof', disc: 'A', texts: [T('STANDING SEAM METAL ROOF', 0, 0), T('CONTINUOUS RIDGE VENT', 0, 20)] },
        { i: 3, number: 'A1.3', title: 'GROUND FLOOR PLAN - POWER PLAN', kind: 'mep', disc: 'E', view: { n: 1 }, texts: [T('GFI', 0, 0), T('GFI', 10, 0), T('CTOP.', 20, 0), T('220', 30, 0)] }],
      levels: [{ n: 1, name: 'First floor', sheet: 'A1.2', page: 2, view: 1, height: 9.5, heightSrc: 'ceiling height printed on A3.1', m: [1, 0, 0, 1, 0, 0], plan: { walls: rect(40, 68), openings: [], rooms: [] } },
        { n: 2, name: 'Second floor', sheet: 'A1.2', page: 2, view: 2, height: 9, heightSrc: 'floor to top (sections / elevations)', m: [1, 0, 0, 1, 0, 0], plan: { walls: rect(40, 72), openings: [], rooms: [] } }], layers: {} };
    const R = AT.tradesFromSet(set), it = (tr, re) => R.trades[tr].items.find(i => re.test(i.item));
    const d3068 = it('doors', /^Door 3068/), pair = it('doors', /^Door PAIR 2868/), d2468 = it('doors', /^Door 2468/), w4860 = it('windows', /^Window 4860/), dt = it('doors', /total/), wt = it('windows', /total/);
    ok(d3068 && d3068.qty === 2 && pair && pair.qty === 1 && pair.leaves === 2 && d2468 && d2468.qty === 1 && w4860 && w4860.qty === 2 && dt.qty === 5 && wt.qty === 3, '9. no schedule: doors / windows counted by their size tags, each plan view read on its own (the 2nd floor view was read as the 1st before)', R.trades.doors.items.map(i => i.item + '=' + i.qty));
    ok(/size tags on the plan/.test(it('framing', /framed openings/).method) && it('framing', /framed openings/).qty === 8, '9. framed openings count the tags when the drawing found fewer');
    const carpet = it('flooring', /CARPET/), conc = it('flooring', /SEALED CONC/);
    ok(carpet && carpet.qty === 372 && conc && conc.qty == null && /enter value/.test(conc.method), '9. floor finishes from the room labels: printed areas summed (2 × 186 SF carpet); no area → blank "enter value"', [carpet, conc].map(x => x && x.item + '=' + x.qty));
    const rf = R.trades.roofing.items, surf = rf.find(i => /surface/.test(i.item)), sq = rf.find(i => /^Roof covering/.test(i.item)), rv = rf.find(i => /Ridge vent/.test(i.item));
    ok(rf.find(i => /pitch 8:12/.test(i.item) && i.confidence === 'blue') && surf && Math.abs(surf.qty - Math.round(40 * 72 * Math.sqrt(1 + (8 / 12) ** 2) * 10) / 10) < 0.2 && sq && /STANDING SEAM/.test(sq.item) && rv && rv.qty == null, '9. a roofing trade: printed pitch, top floor area × slope factor, the named covering, ridge vent left to enter', rf.map(i => i.item + '=' + i.qty));
    const slab = it('concrete', /^Slab on grade/), ftg = it('concrete', /Perimeter footing/);
    ok(slab && slab.qty === 2720 && slab.confidence === 'yellow' && slab.alt.some(a => a.qty === 2800) && !slab.thicknessIn && R.trades.concrete.flags.filter(f => f.kind === 'slabCheck').length === 1 && ftg && Math.round(ftg.qty) === 216, '9 (round 3). slab = the measured outline (40 × 68 = 2720 SF), the printed 2800 SF a cross-check with one review flag (>2% apart); perimeter footing along the ground floor\'s exterior walls', [slab, ftg].map(x => x && x.item + '=' + x.qty));
    const gfi = it('electrical', /^GFI/), wh = it('plumbing', /Water heater/);
    ok(gfi && gfi.qty === 2 && gfi.review && it('electrical', /CTOP/).qty === 1 && wh && wh.qty === 1 && R.trades.electrical.flags.some(f => /plain duplex outlets/.test(f.text)), '9. no symbol legend: labelled devices (GFI, CTOP, 220) and the water heater counted for review, the rest flagged', R.trades.electrical.items.map(i => i.item + '=' + i.qty));
    ok(!JSON.stringify(R).match(/"(unitPrice|laborHours)":\s*[1-9]/), '9. no price or labour made up');
  }
}

// ---------------------------------------------------------------- round 3: engine checks (synthetic geometry / sets, in Node)
{
  const RUN = await import(PB + 'autotakeoff-run.js'), RF = await import(PB + 'roofplan.js'), EV = await import(PB + 'elevwalls.js'), FX = await import(PB + 'fixtures.js'), AT = await import(PB + 'autotakeoff.js');
  const T = (text, x, y, h = 8) => ({ text, x, y, h, w: text.length * h * 0.6 });
  // centerline marks: ℄ glyphs or a "C" over an "L"; the shift that most marks agree on
  const a = [[100, 50], [276, 50], [452, 50], [628, 50]].map(([x, y]) => T('℄', x, y)), b = [[1135.6, 50], [1311.6, 50], [1487.6, 50], [1663.6, 50]].flatMap(([x, y]) => [T('C', x, y), T('L', x, y)]);
  const sh = RUN.markShift(RUN.clMarks(a), RUN.clMarks(b));
  ok(sh && Math.abs(sh.dx - 1035.6) < 0.01 && Math.abs(sh.dy) < 0.01 && sh.n === 4, '10 (round 3). two plan views side by side line up by their centerline marks (℄ or C over L)', sh);
  // the roof plan: a 40 × 70 ft outline (heavier) with standing seams square to the long eaves, a ridge down the middle; 1/8" scale
  { const k = 1 / 9, segs = [], ln = (x1, y1, x2, y2, w) => segs.push({ x1, y1, x2, y2, w, g: 0 }), X0 = 300, Y0 = 300, Wd = 70 / k, Dp = 40 / k;
    ln(X0, Y0, X0 + Wd, Y0, 0.7); ln(X0 + Wd, Y0, X0 + Wd, Y0 + Dp, 0.7); ln(X0 + Wd, Y0 + Dp, X0, Y0 + Dp, 0.7); ln(X0, Y0 + Dp, X0, Y0, 0.7); ln(X0, Y0 + Dp / 2, X0 + Wd, Y0 + Dp / 2, 0.7);
    for (let x = X0 + 9; x < X0 + Wd - 4; x += 13.5) { ln(x, Y0 + 1, x, Y0 + Dp / 2 - 1, 0.25); ln(x, Y0 + Dp / 2 + 1, x, Y0 + Dp - 1, 0.25); }
    const r = RF.readRoofPlan({ segs }, [T('ROOF PLAN', 700, 900, 20), T('1/8" = 1\'-0"', 700, 925)], 2592, 1728);
    ok(r && Math.abs(r.area - 2800) / 2800 < 0.04 && Math.abs(r.eaveLF - 140) < 6 && Math.abs(r.rakeLF - 80) < 6 && Math.abs(r.ridgeLF - 70) < 4 && r.rakeRuns.length === 2 && r.rakeRuns.every(v => Math.abs(v - 40) < 2), '4 (round 3). roof plan outline read: area, eaves (square to the seams), rakes (two 40-ft gable ends), ridge', r && { area: r.area, eave: r.eaveLF, rake: r.rakeLF, ridge: r.ridgeLF, runs: r.rakeRuns }); }
  // stone on an elevation: a 10 × 8 ft field of short diagonals (3/16" scale) beside a board-and-batten wall (long verticals)
  { const k = 1 / 13.5, segs = [], X0 = 400, Y0 = 400;
    for (let i = 0; i < 10 * 4; i++) for (let j = 0; j < 8 * 4; j++) { const x = X0 + i * 3.375, y = Y0 + j * 3.375; segs.push({ x1: x, y1: y, x2: x + 2.4, y2: y + 1.6, w: 0.24 }); }
    for (let x = X0 + 300; x < X0 + 600; x += 13.5) segs.push({ x1: x, y1: Y0, x2: x, y2: Y0 + 200, w: 0.24 });
    const v = EV.readElevationVeneer({ segs }, [T('SIDE ELEVATION', 500, 700, 20), T('3/16" = 1\'-0"', 500, 725)], 2592, 1728);
    ok(v && v.stoneSF >= 70 && v.stoneSF <= 100 && v.views[0].title === 'SIDE ELEVATION', '14 (round 3). stone measured on an exterior elevation (a 10 × 8 ft field ≈ 80 SF); siding battens are not stone', v); }
  // fixtures: a toilet bowl (an ellipse traced as tiny pieces) with a tank past its end; a round bowl with no tank is a lavatory
  { const k = 1 / 13.5, segs = [], ell = (cx, cy, a, b) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 48; i++) { const t0 = i / 48 * 2 * Math.PI, t1 = (i + 1) / 48 * 2 * Math.PI; segs.push({ x1: cx + a * Math.cos(t0), y1: cy + b * Math.sin(t0), x2: cx + a * Math.cos(t1), y2: cy + b * Math.sin(t1), w: 0.24 }); } };
    ell(500, 500, 0.62 / k, 0.83 / k); segs.push({ x1: 500 - 0.55 / k, y1: 500 + 1.0 / k, x2: 500 + 0.55 / k, y2: 500 + 1.0 / k, w: 0.24 }, { x1: 500 - 0.8 / k, y1: 500 + 1.8 / k, x2: 500 + 0.8 / k, y2: 500 + 1.8 / k, w: 0.24 });
    ell(900, 500, 0.6 / k, 0.5 / k);
    const f = FX.fixtureShapes({ segs }, k, 2592, 1728).counts;
    // posts: 8x8 squares
    const sq = []; [[1200, 300], [1375, 300], [1550, 300]].forEach(([x, y]) => { const s2 = 9; sq.push({ x1: x, y1: y, x2: x + s2, y2: y, w: 0.5 }, { x1: x + s2, y1: y, x2: x + s2, y2: y + s2, w: 0.5 }, { x1: x + s2, y1: y + s2, x2: x, y2: y + s2, w: 0.5 }, { x1: x, y1: y + s2, x2: x, y2: y, w: 0.5 }); });
    const posts = FX.squaresOfSize({ segs: sq }, k, 8 / 12, 2592);
    ok(f.toilet === 1 && f.lav === 1 && posts.length === 3, '20 / 21 (round 3). a drawn toilet (bowl + tank) and a lavatory bowl told apart; 8x8 posts counted as 8" squares', { f, posts: posts.length }); }
  // the trades on a synthetic set: siding & envelope, ceilings from an RCP, countertops, stairs, named items
  { const wl = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.5, ext: 1 });
    const rect = (w, d) => [wl(0, 0, w, 0), wl(w, 0, w, d), wl(w, d, 0, d), wl(0, d, 0, 0)];
    const v1 = [T('4060', 10, 10), T('4060', 20, 10), T('3070', 38, 40), T('8X8 STAINED', 50, 50), T('CEDAR POST', 50, 60)];
    const set = { spec: { rooms: [], doors: [], windows: [] }, roofPitch: { rise: 8, sheet: 'A1.5', text: '8" / 1\'-0"', others: [4] },
      casework: [{ sheet: 'A5.1', num: 1, title: 'KITCHEN - SINK', scale: '1/2"', counterLF: 12 }, { sheet: 'A5.1', num: 9, title: 'BATHROOM - VANITY', scale: '1/2"', counterLF: 4 }],
      autoSite: { decks: [], stairs: [{ sheet: 'A1.2', levelName: 'Second floor', risers: 18, treads: 17, widthFt: 4, treadIn: 10, lines: 18, alsoOn: [], inside: true }, { sheet: 'A1.2', levelName: 'Second floor', risers: 12, treads: 11, widthFt: 3, treadIn: 10, lines: 12, alsoOn: [], inside: false }] },
      sheets: [{ i: 2, number: 'A1.2', title: 'GROUND FLOOR PLAN', kind: 'plan', disc: 'A', view: { n: 1 }, texts: v1, posts: { size: '8x8', n: 6 }, fixtures: { toilet: 1, lav: 2, tub: 0 } },
        { i: 2, number: 'A1.2', title: '2ND FLOOR PLAN', kind: 'plan', disc: 'A', view: { n: 2 }, texts: [T('4060', 10, 10)], fixtures: { toilet: 2, lav: 3, tub: 1 } },
        { i: 4, number: 'A1.4', title: 'REFLECTED CEILING PLAN - GROUND FLOOR', kind: 'rcp', disc: 'A', texts: [] }, { i: 4, number: 'A1.4', title: 'REFLECTED CEILING PLAN - 2ND FLOOR', kind: 'rcp', disc: 'A', texts: [] },
        { i: 5, number: 'A1.5', title: 'ROOF PLAN', kind: 'roof', disc: 'A', texts: [T('8x12 R.C. BEAM, STAINED', 0, 0)], roofPlan: { area: 3200, eaveLF: 160, rakeLF: 84, ridgeLF: 80, hipValleyLF: 0, stepLF: 0, rakeRuns: [40, 40], scaleLabel: '1/8"' } },
        { i: 6, number: 'A2.1', title: 'EXTERIOR ELEVATIONS', kind: 'elevation', disc: 'A', texts: [T('METAL BOARD AND BATTEN SIDING', 0, 0), T('CULTURED STONE', 0, 40)], veneer: { stoneSF: 100, views: [{ title: 'ENTRY ELEVATION', ftPerPt: 1 / 13.5, stoneSF: 100 }] } },
        { i: 7, number: 'A3.1', title: 'BUILDING SECTIONS', kind: 'section', disc: 'A', texts: [T('8" / 1\'-0"', 900, 800), T('4" / 1\'-0"', 920, 930), T('1/2" GYP.BD.', 0, 0), T('HOUSE WRAP', 0, 30), T('1/2" EXT. SHEATHING', 0, 60), T('3-2X8 HEADER', 0, 90)] },
        { i: 8, number: 'A5.1', title: 'INTERIOR ELEVATIONS', kind: 'elevation', disc: 'A', texts: [T('QUARTZ COUNTERTOP', 0, 0), T('WOOD FIREPLACE', 100, 0), T('INSERT', 100, 10)] }],
      levels: [{ n: 1, name: 'First floor', sheet: 'A1.2', page: 2, view: 1, height: 9.5, heightSrc: 'ceiling height printed on A3.1', elev: 100, m: [1, 0, 0, 1, 0, 0], plan: { walls: rect(40, 60), openings: [], rooms: [] } },
        { n: 2, name: 'Second floor', sheet: 'A1.2', page: 2, view: 2, height: 9, heightSrc: 'floor to top (sections / elevations)', elev: 111, m: [1, 0, 0, 1, 0, 0], plan: { walls: rect(40, 60), openings: [], rooms: [] } }], layers: {} };
    const R = AT.tradesFromSet(set), it = (tr, re) => R.trades[tr].items.find(i => re.test(i.item));
    const gross = it('siding', /gross/), ops = it('siding', /openings/), sid = it('siding', /^Siding/), wrap = it('siding', /House wrap/), shth = it('siding', /Wall sheathing/), hdr = it('siding', /^Headers 3-2x8/);
    const g0 = 200 * 11 + 200 * 9 + 2 * 40 * 40 * (8 / 12) / 4, o0 = 3 * 24 + 21;   // walls floor to floor + two gable ends; 3 × 4060 + 1 × 3070
    ok(gross && Math.abs(gross.qty - Math.round(g0)) <= 1 && ops && ops.qty === o0 && sid && sid.qty === Math.round(g0 - o0 - 100) && /METAL BOARD AND BATTEN/.test(sid.item) && wrap && wrap.qty === gross.qty && shth && shth.qty === Math.round(g0 - o0 / 2) && hdr && Math.abs(hdr.qty - (3 * 4.5 + 3.5) * 3) < 0.2, '14 / 13 (round 3). siding & envelope: gross walls floor to floor + gables, openings from the size tags, stone off; house wrap, sheathing, headers per opening by width', [gross, ops, sid, wrap, shth, hdr].map(x => x && x.item + '=' + x.qty));
    const c1 = it('drywall', /Ceiling board — First floor/), c2 = it('drywall', /Ceiling board — Second floor/);
    ok(c1 && c1.qty === 2400 && c2 && c2.qty === Math.round(2400 * Math.sqrt(1 + (4 / 12) ** 2)) && !it('drywall', /no finish/), '17 (round 3). ceilings from an RCP with no types: board over each floor (gypsum on the sections), the top floor at the 4:12 ceiling slope printed under the roof\'s', [c1, c2].map(x => x && x.item + '=' + x.qty));
    const top = it('casework', /^Countertop area/), toil = it('plumbing', /^Toilet/), lav = it('plumbing', /^Lavatory/);
    ok(top && /Quartz/.test(top.item) && Math.abs(top.qty - (12 * 25.5 + 4 * 22) / 12) < 0.1 && toil && toil.qty === 3 && toil.review && lav && lav.qty == null, '18 / 20 (round 3). countertop SF = runs × standard depths; toilets from their shapes as a check count; round bowls alone give no count (12/25: they were wrong on real sets)', [top, toil, lav].map(x => x && x.item + '=' + x.qty));
    const si = it('stairs', /^Interior stair risers/), se = it('stairs', /^Exterior \/ deck stair risers/);
    ok(si && si.qty === 18 && se && se.qty === 12, '19 (round 3). stairs split interior / exterior (deck)', [si, se].map(x => x && x.item + '=' + x.qty));
    const po = it('specialties', /^Posts 8x8/), bm = it('specialties', /^Beam/), fp = it('specialties', /^Fireplace insert/);
    ok(po && po.qty === 6 && po.review && bm && /8x12 R\.C\. BEAM/.test(bm.item) && fp && fp.qty === 1, '21 (round 3). named items: posts (squares of the labelled size), beams, fireplace insert', [po, bm, fp].map(x => x && x.item + '=' + x.qty));
    ok(!JSON.stringify(R).match(/"(unitPrice|laborHours)":\s*[1-9]/), '21 (round 3). no price or labour made up');
  }
}

// ---------------------------------------------------------------- the browser part
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const FIX = { '/__t/house.json': JSON.stringify({ project, record }) };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (FIX[u]) { res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/json' }); return res.end(FIX[u]); }
  if (u === '/__t/house.pdf') { res.writeHead(200, { 'Content-Type': 'application/pdf' }); return res.end(PDF); }
  let fp = path.join(ROOT, u); if (u.endsWith('/')) fp = path.join(fp, 'index.html');
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const { chromium } = require('playwright');
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const AUTH_STUB = 'export async function requireSignIn(){ return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';
async function open(url, view, mock) {
  const ctx = await br.newContext({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: view.width < 500, hasTouch: view.width < 500 });
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'tok', refresh_token: 'r', email: 'est@example.test' })); } catch (e) { /* ignore */ } });
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH_STUB, contentType: 'text/javascript' }));
  const calls = [];
  await ctx.route(/\/\.netlify\/functions\//, async r => { const fn = new URL(r.request().url()).pathname.split('/').pop(); let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* ignore */ }
    calls.push(fn + ':' + (body.action || body.op)); r.fulfill({ contentType: 'application/json', body: JSON.stringify((mock && mock(fn, body)) || { ok: false, error: 'not here' }) }); });
  await ctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', x => errs.push(x.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + url);
  return { ctx, p, errs, calls };
}
const ready = p => p.waitForFunction(() => window.__ready, null, { timeout: 120000 }).then(() => true, () => false);
const topOf = (p, sel) => p.evaluate(s => { const x = document.querySelector(s); if (!x) return null; const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: !!t && (t === x || x.contains(t)), r: r.toJSON() }; }, sel);
const dollars = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => !e.children.length && !e.closest('[hidden]') && e.getBoundingClientRect().width && /\$\s?\d|\$\s?\/\s?SF/.test(e.textContent)).map(e => e.textContent.trim().slice(0, 30)));
try {
  // 1 + 2 + 3 (shell API) on the fixture page, desktop 1440
  { const { ctx, p, errs } = await open('/planbuilder/tests/pbshell.html?json=/__t/house.json&pdf=/__t/house.pdf&prices=1', { width: 1440, height: 900 });
    ok(await ready(p), 'the shell opens (1440)');
    const sys = await p.$$eval('[data-sys]', l => l.map(x => x.dataset.sys));
    await p.click(`[data-sys="${sys[0]}"] .nm`); await p.waitForTimeout(300);
    const x = await topOf(p, '.pbs-right [data-close]'), tb = await p.$eval('.pbs-top', e => e.getBoundingClientRect().bottom), rt = await p.$eval('.pbs-right', e => e.getBoundingClientRect().top);
    ok(x && x.hit && rt >= tb, '1. the line-items panel starts under the top bar — its ✕ is on top (bar bottom ' + Math.round(tb) + ', panel top ' + Math.round(rt) + ')', x);
    await p.click('.pbs-right [data-close]'); ok(!(await p.evaluate(() => window.__sh.shell.state.sel)), '1. ✕ closes the panel');
    await p.evaluate(() => window.__sh.shell.setMeet(true)); await p.click(`[data-sys="${sys[0]}"] .nm`); await p.waitForTimeout(300);
    ok((await topOf(p, '.pbs-right [data-close]')).hit, '1. …and in meeting mode'); await p.evaluate(() => { window.__sh.shell.select(null); window.__sh.shell.setMeet(false); });
    await p.click('[data-tool="split"]');
    const drawn = await p.waitForFunction(() => document.querySelector('.pbs-sh-msg').hidden, null, { timeout: 60000 }).then(() => true, () => false);
    const cur = await p.$eval('.pbs-split select', s => s.value);
    ok(drawn && cur === String(page), '2. 📄 Plans opens on the model’s floor plan (page ' + page + '), drawn — not an empty pane', { drawn, cur });
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-plans-open-desk.png' });
    await p.click('[data-tool="split"]');
    const pl = await p.evaluate(P => window.__sh.shell.setPins(P, 'S1'), out.placed);
    await p.waitForTimeout(900);
    const lbl = await p.$$eval('.pbs-lbl.pin', l => l.map(e => ({ t: e.textContent, f: e.classList.contains('focus'), on: !e.hidden })));
    ok(pl === out.placed.length && lbl.length === pl && lbl.find(l => l.f && /Gypsum/.test(l.t)), '3. the shell draws each placed pin (marker + label), the asked one in focus', lbl);
    ok((await p.evaluate(() => window.__sh.shell.v.scene.getObjectByName('pbs-subpins').children.length)) === pl, '3. a 3D marker per pin');
    await p.click('.pbs-lbl.pin.focus'); await p.waitForTimeout(300);
    ok(/Gypsum board · submitted/.test(await p.$eval('.pbs-toast', e => e.textContent)), '3. tapping a pin label says which submittal it is');
    await p.click('[data-tool="labels"]'); ok(true, 'labels menu still opens with pins on');
    ok(!errs.length, 'no page errors (fixture, 1440)', errs);
    await ctx.close(); }
  // phone: the panel is still a bottom sheet
  { const { ctx, p, errs } = await open('/planbuilder/tests/pbshell.html?json=/__t/house.json&pdf=/__t/house.pdf&prices=1', { width: 390, height: 844 });
    await ready(p); await p.evaluate(() => window.__sh.shell.select(window.__sh.shell.rows()[0].id)); await p.waitForTimeout(300);
    const r = await p.$eval('.pbs-right', e => e.getBoundingClientRect().toJSON());
    ok(Math.round(r.bottom) === 844 && r.left === 0 && (await topOf(p, '.pbs-right [data-close]')).hit, '1. phone 390: the line items stay a bottom sheet with a working ✕', r);
    ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone 390: no sideways scroll');
    await p.evaluate(() => window.__sh.shell.select(null)); await p.waitForTimeout(300);   // the line-items sheet closed: the player shows
    { const sp = await p.$eval('.pbs-spd1', e => ({ on: getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0, t: e.textContent }));
      await p.click('.pbs-spd1'); const s2 = await p.evaluate(() => ({ v: window.__sh.shell.state.speed, t: document.querySelector('.pbs-spd1').textContent, seg: document.querySelector('[data-speed="2"]').classList.contains('on') }));
      await p.click('.pbs-spd1'); await p.click('.pbs-spd1'); const s3 = await p.evaluate(() => window.__sh.shell.state.speed);
      ok(sp.on && sp.t === '1×' && s2.v === 2 && s2.t === '2×' && s2.seg && s3 === 0.5, '10. phone: the player\'s speed button shows 1× and cycles 2× → 4× → 0.5×', { sp, s2, s3 });
      if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-speed-phone.png' }); }
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-lineitems-phone.png' });
    ok(!errs.length, 'no page errors (fixture, 390)', errs); await ctx.close(); }
  // 3 + 4 through the real pages with mocks
  const mock = (can, withModel) => (fn, body) => {
    if (fn === 'autotakeoff') return body.action === 'model-get' ? (withModel ? { ok: true, plan: { data: project, name: 'House', updatedAt: '2026-12-13' } } : { ok: false, error: 'No 3D model for this job yet.' })
      : body.action === 'get' ? { ok: true, record: can.prices ? record : { trades: {}, planFiles: ['SETA'] }, can, me: 'est', schedule: [] } : body.action === 'marks-list' ? { ok: true, marks: [] } : { ok: true };
    if (fn === 'bigplans') return { ok: true, url: BASE + '/__t/house.pdf' };
    if (fn === 'submittals' && body.op === 'pins') return { ok: true, pins: PINS };
  };
  for (const view of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tag = view.width > 500 ? '1440' : '390';
    const { ctx, p, errs, calls } = await open('/planbuilder/?plan=bp:SETA&job=JOB1&page=' + page + '&submittal=S2&element=' + encodeURIComponent(op.id), view, mock({ prices: true, run: true }, true));
    ok(await ready(p) && /\/planbuilder\/autotakeoff\.html\?/.test(p.url()), '3. ' + tag + ': the submittal’s "Open in PlanBuilder" link opens the job’s 3D model', p.url());
    const at = await p.waitForFunction(() => window.__at && window.__at.pins, null, { timeout: 60000 }).then(h => h.jsonValue(), () => null);
    ok(at && at.placed.length === 3 && calls.includes('submittals:pins'), '3. ' + tag + ': the job’s pins are read (submittals op pins) and placed', at);
    await p.waitForTimeout(800);
    ok(/08 11 00-01/.test(await p.$eval('.pbs-lbl.pin.focus', e => e.textContent).catch(() => '')) && /Doors/.test(await p.$eval('.pbs-toast', e => e.textContent)), '3. ' + tag + ': flies to that submittal and names it');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-submittal-pins-' + tag + '.png' });
    ok(!errs.length, 'no page errors (' + tag + ')', errs); await ctx.close();
  }
  { const { ctx, p } = await open('/planbuilder/?plan=bp:SETA&job=JOB2&page=1&submittal=S1', { width: 1440, height: 900 }, mock({ prices: true, run: true }, false));
    await p.waitForURL(/pins3d=0/, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
    ok(/\/planbuilder\/\?plan=bp:SETA.*pins3d=0/.test(p.url()), '3. a job with no 3D model → back to the plan set in PlanBuilder (no loop)', p.url());
    await ctx.close(); }
  for (const [can, want] of [[{ prices: true, run: true }, true], [{ prices: false, run: false }, false]]) {
    const { ctx, p, errs } = await open('/planbuilder/?autotakeoff=JOB1&view=edit', { width: 1440, height: 900 }, mock(can, true));
    await ready(p); await p.waitForTimeout(500);
    ok((await p.$eval('.pbs', e => e.classList.contains('pbs-marks-on'))) === want, '4. ?view=edit → ✏️ markups ' + (want ? 'on for staff who mark up' : 'off for staff who may not'));
    ok((await p.evaluate(() => window.__at.shell.state.view)) === 'iso', '4. an unknown ?view is not set as a camera view');
    if (!can.prices) { const dl = await dollars(p); ok(!dl.length, '4. no $ for staff without the price role', dl); }
    ok(!errs.length, 'no page errors (view=edit)', errs); await ctx.close();
  }
  { // 5. the sub's view-only page (bids site), phone: the "Model for reference" notice no longer sits on the systems sheet's handle
    const C = require(ROOT + '/autotakeoff-core.js'), sv = C.subModelView(project, null, []);
    const { ctx, p, errs } = await open('/subportal/model3d.html?job=B9', { width: 390, height: 844 }, fn => (fn === 'subportal' ? { ok: true, note: sv.note, project: sv.project, details: sv.details, marks: [] } : null));
    ok(await ready(p), '5. the sub page opens (390)');
    const h = await topOf(p, '[data-sheet-toggle]');
    ok(h && h.hit, '5. phone: a tap on the systems sheet handle reaches the handle (not the reference notice)', h);
    ok((await p.$eval('#ref', e => getComputedStyle(e).pointerEvents)) === 'none' && !(await dollars(p)).length, '5. the notice never takes a tap; no $ on the sub page');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-sub-phone.png' });
    ok(!errs.length, 'no page errors (sub page)', errs); await ctx.close();
  }
  ok(/replace\(\/\\s\+\/g, ' '\)\.trim\(\) \|\| 'model'\) \+ '\.glb'/.test(fs.readFileSync(PB + 'pbshell.js', 'utf8')), 'the .glb file name has no doubled spaces ("Rough model — x" → "Rough model x.glb")');
  { // 6. the CRM's 🧊 View 3D: its own full-screen page on a phone (the CRM's page header covered its ✕), and inside the frame the
    //    PlanBuilder link moves clear of the CRM's ✕ Close
    const ui = fs.readFileSync(ROOT + '/autotakeoff-ui.js', 'utf8');
    ok(/o\.id = 'gc-at-3d';[^\n]*setAttribute\('data-gc-pu-own', '1'\)/.test(ui) && /#gc-at-3d \.x\{position:absolute;top:calc\(6px \+ env\(safe-area-inset-top/.test(ui), '6. the 🧊 overlay is its own phone page (data-gc-pu-own) with its ✕ below the notch');
    FIX['/__t/frame.html'] = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id="o" style="position:fixed;inset:0"><button id="x" style="position:absolute;top:6px;right:12px;z-index:2;padding:6px 12px;font:600 13px Arial">✕ Close</button><iframe src="/planbuilder/autotakeoff.html?job=JOB1" style="border:0;width:100%;height:100%"></iframe></div></body>';
    const { ctx, p } = await open('/__t/frame.html', { width: 1440, height: 900 }, mock({ prices: true, run: true }, true));
    const fr = await (await p.waitForSelector('iframe')).contentFrame(); await fr.waitForFunction(() => window.__ready, null, { timeout: 120000 });
    const lr = await fr.$eval('#pb', e => e.getBoundingClientRect().toJSON()), xr = await p.$eval('#x', e => e.getBoundingClientRect().toJSON());
    ok(lr.right <= xr.left, '6. in the CRM frame the PlanBuilder link sits left of the ✕ Close (link right ' + Math.round(lr.right) + ', ✕ left ' + Math.round(xr.left) + ')');
    await ctx.close();
  }
  const src = fs.readFileSync(PB + 'pbshell.js', 'utf8') + fs.readFileSync(PB + 'subpins.js', 'utf8') + fs.readFileSync(ROOT + '/planbuilder/autotakeoff.html', 'utf8');
  ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval\(/.test(src), 'no alert / confirm / prompt, no polling timers');
} finally { await br.close(); srv.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
