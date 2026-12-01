// Plan-set reader, in Node (no browser): synthetic architect PDFs made at run time (tests/plangen.mjs) are read with the
// vendored pdf.js exactly as the page reads them (planreader.readPdfSet → buildSet), and measured against the truth:
// walls within 2" of the true centerlines, room areas within 3 %, doors / windows where they are, the right levels and
// heights, schedule rows, scale from the notes / bars / dimensions, the sheet list of a mixed 100-sheet set split by
// discipline, the layers lined up by the grid, and the "don't guess" questions (no scale, scale vs. dimensions, an
// unnamed room, a gap with no swing) instead of silent values.
//   node planbuilder/tests/planset.math.test.js            (prints the accuracy table)
//   PB_BIG=150 node planbuilder/tests/planset.math.test.js (also a 150-sheet set)
import assert from 'assert';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath, pathToFileURL } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const url = f => pathToFileURL(path.join(__dirname, f)).href;

(async () => {
  const G = await import(url('plangen.mjs'));
  const lib = await import(url('../vendor/pdfjs/pdf.min.mjs'));
  lib.GlobalWorkerOptions.workerSrc = path.join(__dirname, '../vendor/pdfjs/pdf.worker.min.mjs');
  const R = await import(url('../js/planreader.js'));
  const S = await import(url('../js/planscale.js'));
  const SH = await import(url('../js/plansheets.js'));
  const { titleCase } = await import(url('../js/vectorplan.js'));
  const warn = console.warn; console.warn = (...a) => { if (!/standardFontDataUrl|legacy/.test(String(a[0]))) warn(...a); };
  const log = console.log; console.log = (...a) => { if (!/Warning:/.test(String(a[0]))) log(...a); };
  const read = async (bytes, answers = {}, opts = {}) => {
    const pdf = await lib.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
    const t0 = Date.now(); const { sheets } = await R.readPdfSet(pdf, lib.OPS, {});
    const set = R.buildSet(sheets, answers, opts); set.ms = Date.now() - t0; await pdf.destroy(); return { sheets, set };
  };
  const hyp = Math.hypot, r1 = v => Math.round(v * 10) / 10;

  // ---------- accuracy against the truth
  function mergeTruth(walls) {   // collinear truth walls that touch become one (the reader draws one wall through)
    const out = walls.map(w => ({ a: { x: w.a[0], y: w.a[1] }, b: { x: w.b[0], y: w.b[1] }, t: w.t }));
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < out.length && !changed; i++) for (let j = i + 1; j < out.length && !changed; j++) {
        const A = out[i], B = out[j], hz = w => Math.abs(w.a.y - w.b.y) < 1e-6;
        if (hz(A) !== hz(B)) continue;
        if (hz(A) && Math.abs(A.a.y - B.a.y) < 1e-6) { const a0 = Math.min(A.a.x, A.b.x), a1 = Math.max(A.a.x, A.b.x), b0 = Math.min(B.a.x, B.b.x), b1 = Math.max(B.a.x, B.b.x); if (b0 <= a1 + 1e-6 && a0 <= b1 + 1e-6) { out[i] = { a: { x: Math.min(a0, b0), y: A.a.y }, b: { x: Math.max(a1, b1), y: A.a.y }, t: A.t }; out.splice(j, 1); changed = true; } }
        if (!hz(A) && Math.abs(A.a.x - B.a.x) < 1e-6) { const a0 = Math.min(A.a.y, A.b.y), a1 = Math.max(A.a.y, A.b.y), b0 = Math.min(B.a.y, B.b.y), b1 = Math.max(B.a.y, B.b.y); if (b0 <= a1 + 1e-6 && a0 <= b1 + 1e-6) { out[i] = { a: { x: A.a.x, y: Math.min(a0, b0) }, b: { x: A.a.x, y: Math.max(a1, b1) }, t: A.t }; out.splice(j, 1); changed = true; } }
      }
    }
    return out;
  }
  function wallErrors(truth, found) {
    // per true wall: the found walls on its line (within 2"), their union's ends vs the true ends, the offset, the thickness
    return mergeTruth(truth).map(T => {
      const hz = Math.abs(T.a.y - T.b.y) < 1e-6, t0 = hz ? Math.min(T.a.x, T.b.x) : Math.min(T.a.y, T.b.y), t1 = hz ? Math.max(T.a.x, T.b.x) : Math.max(T.a.y, T.b.y), off = hz ? T.a.y : T.a.x;
      const on = found.filter(w => { const fh = Math.abs(w.a.y - w.b.y) < 0.05; if (fh !== hz) return false; const o = hz ? (w.a.y + w.b.y) / 2 : (w.a.x + w.b.x) / 2; return Math.abs(o - off) < 0.5; });
      if (!on.length) return { missing: true, err: Infinity };
      const f0 = Math.min(...on.map(w => hz ? Math.min(w.a.x, w.b.x) : Math.min(w.a.y, w.b.y))), f1 = Math.max(...on.map(w => hz ? Math.max(w.a.x, w.b.x) : Math.max(w.a.y, w.b.y)));
      const offErr = Math.max(...on.map(w => Math.abs((hz ? (w.a.y + w.b.y) / 2 : (w.a.x + w.b.x) / 2) - off)));
      const tErr = Math.max(...on.map(w => Math.abs(w.t - T.t)));
      return { err: Math.max(Math.abs(f0 - t0), Math.abs(f1 - t1), offErr), tErr };
    });
  }
  const area = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
  function roomErrors(truth, found) {
    return truth.rooms.map(r => { const name = titleCase(r.name), f = found.find(x => x.name === name); const A = area(r.pts); return { name, found: !!f, err: f ? Math.abs(f.area - A) / A : Infinity }; });
  }
  function openingErrors(truth, plan) {
    const tw = truth.walls, out = [];
    truth.openings.forEach(o => {
      const w = tw[o.wall], L = hyp(w.b[0] - w.a[0], w.b[1] - w.a[1]), u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], c = { x: w.a[0] + u[0] * o.c, y: w.a[1] + u[1] * o.c };
      const f = plan.openings.map(x => ({ x, d: hyp(x.at.x - c.x, x.at.y - c.y) })).sort((a, b) => a.d - b.d)[0];
      const type = o.type === 'cased' ? 'cased' : o.type, ftype = f ? (f.x.cased ? 'cased' : f.x.type) : '';
      out.push({ type, ok: !!f && f.d < 0.25 && Math.abs(f.x.width - o.w) < 1 / 12 && ftype === type, d: f ? f.d : Infinity });
    });
    return out;
  }
  const report = [];
  const check = (label, truth, L) => {
    const we = wallErrors(truth.walls, L.plan.walls), re = roomErrors(truth, L.plan.rooms), oe = openingErrors(truth, L.plan);
    const worst = Math.max(...we.map(e => e.err)) * 12, worstR = Math.max(...re.map(e => e.err)) * 100, okO = oe.filter(e => e.ok).length;
    report.push(`${label.padEnd(28)} walls ${we.length - we.filter(e => e.missing).length}/${we.length} (worst ${r1(worst)}")  rooms ${re.filter(e => e.found).length}/${re.length} (worst area ${r1(worstR)} %)  doors+windows ${okO}/${oe.length}`);
    assert.ok(we.every(e => !e.missing), label + ': a wall is missing ' + JSON.stringify(we));
    assert.ok(worst <= 2, `${label}: walls within 2" (worst ${worst.toFixed(2)}")`);
    assert.ok(we.every(e => e.tErr * 12 <= 0.75), label + ': wall thickness');
    assert.ok(re.every(e => e.found), label + ': every room found by name ' + JSON.stringify(re.filter(e => !e.found)));
    assert.ok(worstR <= 3, `${label}: room areas within 3 % (worst ${worstR.toFixed(2)} %)`);
    assert.equal(okO, oe.length, label + ': every door / window / opening found with its width and kind ' + JSON.stringify(oe.filter(e => !e.ok)));
  };

  // ---------- pure pieces
  assert.equal(S.parseDim(`12'-6"`), 12.5); assert.equal(S.parseDim(`0'-9 3/4"`), 9.75 / 12); assert.equal(S.parseDim(`10'`), 10); assert.ok(isNaN(S.parseDim('A101')));
  assert.ok(Math.abs(S.parseScaleText(`SCALE: 1/4" = 1'-0"`)[0].ftPerPt - 4 / 72) < 1e-12);
  assert.ok(Math.abs(S.parseScaleText(`1/8"=1'`)[0].ftPerPt - 8 / 72) < 1e-12);
  assert.ok(Math.abs(S.parseScaleText(`1" = 20'-0"`)[0].ftPerPt - 20 / 72) < 1e-12);
  assert.ok(Math.abs(S.parseScaleText(`SCALE 1:50`)[0].ftPerPt - 50 / 864) < 1e-12);
  assert.equal(S.parseScaleText('NTS').length, 0);
  assert.equal(S.scaleLabel(4 / 72), `1/4" = 1'-0"`); assert.equal(S.scaleLabel(20 / 72), `1" = 20'`);
  assert.deepEqual(['A101', 'S-201', 'M2.01', 'C-1', 'FP101', 'E601', 'L101', 'G001'].map(n => SH.disciplineOf(n)), ['A', 'S', 'M', 'C', 'FP', 'E', 'L', 'G']);
  assert.equal(SH.kindOf('FIRST FLOOR REFLECTED CEILING PLAN', 'A'), 'rcp'); assert.equal(SH.kindOf('SECOND FLOOR PLAN', 'A'), 'plan'); assert.equal(SH.kindOf('SECOND FLOOR HVAC PLAN', 'M'), 'mep'); assert.equal(SH.kindOf('DOOR AND WINDOW SCHEDULES', 'A'), 'schedule');
  assert.deepEqual(['FIRST FLOOR PLAN', '2ND FLOOR PLAN', 'LEVEL 3 PLAN', 'BASEMENT PLAN', 'FLOOR PLAN'].map(SH.levelFromText), [1, 2, 3, 0, null]);
  const marks = SH.levelMarks([{ text: 'LEVEL 1', x: 0, y: 100, h: 8 }, { text: `EL. 0'-0"`, x: 0, y: 112, h: 7 }, { text: 'LEVEL 2', x: 0, y: 0, h: 8 }, { text: `EL. 14'-0"`, x: 0, y: 12, h: 7 }, { text: 'ROOF', x: 0, y: -100, h: 8 }, { text: `EL. 28'-0"`, x: 0, y: -88, h: 7 }]);
  const hs = SH.levelHeights(marks); assert.equal(hs.get(1).f2f, 14); assert.equal(hs.get(2).f2f, 14);

  // ---------- 1. one-story house, 1/4" = 1'-0", in a Form XObject, schedules on the cover
  const h1 = G.houseOne();
  let { set } = await read(h1.bytes);
  assert.equal(set.levels.length, 1); assert.equal(set.levels[0].name, 'First floor');
  assert.equal(set.levels[0].scale.source, 'note'); assert.ok(Math.abs(set.levels[0].scale.ftPerPt - 4 / 72) < 1e-9);
  assert.ok(set.levels[0].scale.dims.agree >= 8, 'dimension strings agree with the note');
  assert.equal(set.levels[0].height, 9, 'height from the general note'); assert.ok(/general note/.test(set.levels[0].heightSrc));
  check('1-story house (1/4")', h1.truth, set.levels[0]);
  assert.equal(set.spec.doors.length, 3); assert.equal(set.spec.windows.length, 4); assert.equal(set.spec.rooms.length, 4);
  assert.deepEqual(set.spec.doors.map(d => d.mark), ['1', '2', '3']);
  assert.ok(set.questions.some(q => q.kind === 'opening' && /6'-0"/.test(q.text)), 'the cased opening is asked, not assumed');
  assert.ok(!set.questions.some(q => q.kind === 'scale' || q.kind === 'height' || q.kind === 'roomName'), 'nothing else to ask');

  // same house exported with every line the same weight (no line-weight hint): pairing, glass lines and thickness still tell
  const h1u = G.houseOne({ uniform: true });
  ({ set } = await read(h1u.bytes));
  check('1-story, one line weight', h1u.truth, set.levels[0]);
  assert.equal(set.levels[0].plan.walls.length, 11, 'no counter / tub / bed taken for a wall');

  // ---------- 2. two-story house: two floor sheets (the second drawn elsewhere on its sheet, with poché), elevations
  const h2 = G.houseTwo();
  ({ set } = await read(h2.bytes));
  assert.deepEqual(set.levels.map(l => l.name), ['First floor', 'Second floor']);
  assert.equal(set.levels[1].alignBy, 'outline', 'second floor lined up by its outline');
  assert.ok(Math.abs(set.levels[0].height - (10 + 1 / 12 - 1)) < 1e-6, 'first floor: floor-to-floor 10\'-1" less 1\' framing');
  assert.ok(Math.abs(set.levels[1].height - 9) < 1e-6, 'second floor: to the top plate');
  check('2-story house, 1st floor', h2.truth.floors[0], set.levels[0]);
  check('2-story house, 2nd floor', h2.truth.floors[1], set.levels[1]);

  // ---------- 3. commercial set, all disciplines in one file
  const cs = G.commercialSet();
  ({ set } = await read(cs.bytes));
  const sheets3 = set.sheets;
  assert.equal(sheets3.length, cs.sheets.length);
  cs.sheets.forEach(([num, title, d]) => { const s = sheets3.find(x => x.number === num); assert.ok(s, 'sheet ' + num); assert.equal(s.disc, d, num + ' discipline'); });
  assert.deepEqual(set.levels.map(l => [l.name, l.sheet, l.height, l.alignBy]), [['First floor', 'A101', 13, 'base'], ['Second floor', 'A102', 13, 'grid'], ['Third floor', 'A103', 14, 'grid']]);
  cs.truth.floors.forEach((F, i) => check(`commercial L${i + 1} (1/8")`, F, set.levels[i]));
  assert.deepEqual(set.grid.xs.map(g => g.label).join(''), 'ABCDEF'); assert.deepEqual(set.grid.ys.map(g => g.label).join(''), '1234');
  assert.ok(set.grid.xs.every((g, i) => Math.abs(g.x - i * 30) < 2 / 12), 'grid lines where they are');
  const cnt = (d, t) => (set.layers[d] ? set.layers[d].items.filter(i => i.type === t).length : 0);
  assert.equal(cnt('S', 'column'), 24); assert.equal(cnt('S', 'footing'), 24); assert.equal(cnt('S', 'beam'), 114);
  assert.equal(cnt('M', 'diffuser'), 36); assert.equal(cnt('P', 'fixture'), 24); assert.equal(cnt('E', 'light'), 162); assert.equal(cnt('E', 'panel'), 3); assert.equal(cnt('FP', 'head'), 60);
  assert.ok(cnt('C', 'paving') === 1 && set.layers.C.counts.parking === 46);
  assert.ok(set.layers.S.sheets.every(s => s.aligned && s.by === 'grid'), 'structural lined up by grid');
  // columns of the structural sheets land on the grid of the floor plans
  assert.ok(set.layers.S.items.filter(i => i.type === 'column').every(c => set.grid.xs.some(g => Math.abs(g.x - c.x) < 0.25) && set.grid.ys.some(g => Math.abs(g.y - c.y) < 0.25)));
  assert.equal(set.spec.doors.length, 10); assert.equal(set.spec.windows.length, 3); assert.equal(set.spec.rooms.length, 22);
  assert.equal(set.spec.doors.find(d => d.mark === '104').material, 'SOLID CORE WOOD');
  const l1 = set.levels[0].plan;
  assert.equal(l1.walls.filter(w => w.demising).length, 2, 'two demising walls');
  assert.deepEqual(l1.rooms.filter(r => r.ceiling).map(r => [r.name, r.ceiling.height]).sort(), [['Corridor', 9], ['Lobby', 11], ['Men', 9], ['Suite A', 10], ['Suite B', 10], ['Women', 9]], 'ceilings from the RCP');
  assert.ok(l1.rooms.find(r => r.name === 'Lobby').no === '102', 'room numbers');
  assert.ok(l1.openings.filter(o => o.type === 'window' && o.width >= 9).length === 4, 'storefront windows');

  // ---------- 4. "don't guess": no scale, unnamed room, an extra plain gap → questions, not values
  const amb = G.houseOne({ note: null, bar: false, dims: false, unnamed: ['LAUNDRY'] });
  let r4 = await read(amb.bytes);
  assert.equal(r4.set.levels.length, 0, 'no scale → nothing built from a guess');
  const qs = r4.set.questions.find(q => q.kind === 'scale');
  assert.ok(qs && !qs.suggestion, 'asked for the scale'); assert.ok(r4.set.cantRead.some(c => /no scale/.test(c)));
  // the answer (the scale) is re-used: the plan is read with it, and the unnamed room is asked
  r4.sheets.forEach(s => { if (s.number === qs.sheet) s.scaleOverride = 4 / 72; });
  const pdf4 = await lib.getDocument({ data: amb.bytes.slice(), verbosity: 0 }).promise;
  const s4 = r4.sheets.find(s => s.number === qs.sheet), pg = await pdf4.getPage(s4.i), ol = await pg.getOperatorList();
  R.sheetGeometry(s4, ol.fnArray, ol.argsArray, lib.OPS, pg.getViewport({ scale: 1 }).transform);
  r4.set = R.buildSet(r4.sheets, { [qs.id]: `1/4" = 1'-0"` });
  assert.equal(r4.set.levels.length, 1);
  const qn = r4.set.questions.find(q => q.kind === 'roomName');
  assert.ok(qn && /no room name/.test(qn.text) && qn.suggestion, 'unnamed room asked, with a labelled suggestion');
  assert.ok(r4.set.levels[0].plan.rooms.some(r => !r.named && r._q && r._q.includes(qn.id)), 'the room is unverified');
  const r4b = R.buildSet(r4.sheets, { [qs.id]: `1/4" = 1'-0"`, [qn.id]: 'Laundry' });
  assert.ok(r4b.levels[0].plan.rooms.some(r => r.name === 'Laundry' && r.named), 'the answer names the room');
  await pdf4.destroy();
  // a note that disagrees with the dimensions (drawn at 3/16", noted 1/4")
  const mm = G.houseOne({ k: 13.5, bar: false });
  const r5 = await read(mm.bytes);
  const qm = r5.set.questions.find(q => q.kind === 'scale');
  assert.ok(qm && /dimensions measure/.test(qm.text) && /3\/16/.test(qm.suggestion.label), 'scale note vs dimensions: asked, with the dimensions\' scale as the suggestion');
  assert.ok(r5.set.levels[0].plan.walls.every(w => (w._q || []).includes(qm.id)), 'every wall of that sheet is unverified');

  // ---------- 5. revisions: what changed
  const rev = G.commercialSet({ only: ['S'], rev: 'REV 2 - 12/01/2026' }), base = G.commercialSet({ only: ['S'] });
  const [ra, rb] = [await read(base.bytes), await read(rev.bytes)];
  const df = R.diffSheets(ra.sheets, rb.sheets);
  assert.deepEqual(df.added, []); assert.deepEqual(df.removed, []); assert.equal(df.changed.length, ra.sheets.length, 'every sheet has the new revision text');

  // ---------- 6. split uploads: S and M alone line up with the A frame by the grid
  const onlyA = await read(G.commercialSet({ only: ['A', 'G'] }).bytes);
  const frame = { grid: onlyA.set.grid, baseBox: onlyA.set.baseBox };
  const onlyM = await read(G.commercialSet({ only: ['M'] }).bytes, {}, { frame });
  assert.equal(onlyM.set.levels.length, 0); assert.ok(onlyM.set.layers.M.sheets.filter(s => s.number !== 'M501').every(s => s.aligned && s.by === 'grid'));
  assert.equal(onlyM.set.layers.M.items.filter(i => i.type === 'diffuser').length, 36);

  // ---------- 7. a big mixed set: 100+ sheets in one file, every sheet classified, the floors found
  const N = +(process.env.PB_BIG || 104);
  const big = G.commercialSet({ pages: N, imageMB: +(process.env.PB_BIG_MB || 8), deflate: b => zlib.deflateSync(b, { level: 1 }) });
  const rb2 = await read(big.bytes);
  assert.equal(rb2.sheets.length, N);
  const wrong = big.sheets.filter(([num, , d]) => { const s = rb2.sheets.find(x => x.number === num); return !s || s.disc !== d; });
  assert.deepEqual(wrong, [], 'every sheet in its discipline');
  assert.deepEqual(rb2.set.levels.map(l => l.sheet), ['A101', 'A102', 'A103']);
  report.push(`big set: ${N} sheets, ${(big.bytes.length / 1e6).toFixed(1)} MB read in ${(rb2.set.ms / 1000).toFixed(1)} s (Node, no thumbnails)`);

  report.forEach(l => console.log('  ' + l));
  console.log('PlanBuilder plan-set reader math test passed');
})().catch(e => { console.error(e); process.exit(1); });
