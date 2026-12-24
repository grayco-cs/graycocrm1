// test_P3DSPECS.mjs <repo> [shots dir] — patches P3DLAYERS + P3DSPECS + P3DSPECREAD (owner 12/18: "The most important thing is being able
// to put plans on top of plans make layers and build commercial buildings with exact design specs color and material" · "I want the
// specs to be read from scopes and notes in plan sets so it adds color and material where it's supposed to go").
// Made-up people, jobs, plan text and PDFs only (the PDFs are written by this file); offline harness, nothing leaves this computer.
//   A. node — plan layers: feet / inches, the sheet ↔ model maths (align by 2 + 2 points, scale from 2 points + a typed length),
//      sheet labels from page words, the server's plan ops (role, size caps, safe names, this job's paths only, 10-minute links).
//   B. node — specs: finish library + effective spec, the colour (hex or neutral "not set"), quantities (wall area per finish less
//      openings, floor / ceiling area, base length, door / window counts) against hand-worked numbers, schedules + CSV, level
//      elevations, column grid, no prices in the handoff, an older scene → empty specs.
//   C. node — spec reading: legend tags, spec sections (Part 2), room finish / door schedule rows, general notes, the CRM's trade
//      scopes; rules first; the AI only with its key and only words found in the text; conflicts and unmatched flagged, hex only
//      when stated, no prices, staff only.
//   D. the browser: a PM opens a made-up job's 3D model, uploads a 2-page made-up PDF plan set + a picture, stacks sheets, puts one
//      on level 2, shows / hides, opacity, lock, rename, reorder, discipline filter, archive + restore, sets the scale (2 points +
//      24'-0", confirmed), lines the picture up with the plan; builds a 3-storey frame (14'-0" / 12'-0" / 12'-0"), a column grid;
//      defines PT-1 once and uses it on many surfaces, edits specs, sees the 3D colours, prints the schedules (CSV too), sends the
//      quantities; reads the specs from the plan set + the bid job's spec book + its trade scopes, reviews (🔵 / 🟡, sources,
//      conflicts, unmatched), applies one / all, skips, undoes; saves, reloads (pictures come back through signed links);
//      the CRM's "🎨 Finishes → estimate" puts the quantities into the job's estimate with no prices.
//   E. an older scene (no layers, no specs) opens fine with empty ones.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_P3DSPECS.mjs <repo> [shots]
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const repo = path.resolve(process.argv[2] || '.');
const shots = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = () => { console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); };
const exists = p => fs.existsSync(path.join(repo, p));
const FT = 0.3048, IN = 0.0254, SQFT = FT * FT;
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 1e-6 : t);

/* ---------------------------------------------------------------- made-up files */
/* a small text PDF (Helvetica, 17" × 11" sheets): pages = [{ text: [[x, y, size, 'words'], …], lines: [[x1, y1, x2, y2], …] }] */
function makePdf(pages){
  const objs = []; const add = s => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const kids = [];
  const pagesId = objs.length + 1 + pages.length * 2;
  pages.forEach(pg => {
    const esc = t => String(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    let c = '0 0 0 RG 1 w\n'; (pg.lines || []).forEach(l => { c += l[0] + ' ' + l[1] + ' m ' + l[2] + ' ' + l[3] + ' l S\n'; });
    (pg.text || []).forEach(t => { c += 'BT /F1 ' + t[2] + ' Tf ' + t[0] + ' ' + t[1] + ' Td (' + esc(t[3]) + ') Tj ET\n'; });
    const cs = add('<< /Length ' + Buffer.byteLength(c, 'latin1') + ' >>\nstream\n' + c + 'endstream');
    kids.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 1224 792] /Resources << /Font << /F1 ' + font + ' 0 R >> >> /Contents ' + cs + ' 0 R >>'));
  });
  add('<< /Type /Pages /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>');
  const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const off = [];
  objs.forEach((o, i) => { off.push(Buffer.byteLength(out, 'latin1')); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
/* a plain PNG (RGB), w × h, light paper with two dark squares */
function makePng(w, h, marks){
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const dark = (marks || []).some(m => Math.abs(x - m[0]) < 4 && Math.abs(y - m[1]) < 4); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = raw[o + 1] = raw[o + 2] = dark ? 30 : 236; } }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, 'latin1'), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/* sheet A-101: the plan, with a 24'-0" dimension between two ticks at x = 200 and x = 680 (y = 600) */
const P1_TEXT = [[60, 740, 20, 'DEMO OFFICE BUILDING'], [400, 612, 12, '24\'-0"'], [900, 120, 16, 'FIRST FLOOR PLAN'], [900, 80, 18, 'SHEET A-101']];
const TICKS = [[200, 600], [680, 600]];
/* sheet A-601: finishes — made-up manufacturers and colours (never a real paint-brand colour) */
const A601 = [
  'FINISH LEGEND',
  'PT-1 PAINT MFR: DEMOCOAT PAINTS PRODUCT: PROLINE 100 COLOR: DC-1001 CLOUD WHITE SHEEN: EGGSHELL HEX: #F2F0EB',
  'PT-2 PAINT MFR: DEMOCOAT PAINTS COLOR: DC-2040 HARBOR GRAY SHEEN: EGGSHELL',
  'CPT-1 CARPET TILE MFR: DEMOFLOOR MILLS PRODUCT: GRID 24 COLOR: SLATE',
  'ROOM FINISH SCHEDULE',
  'NO. ROOM NAME FLOOR BASE NORTH SOUTH EAST WEST CEILING CLG HT',
  '101 KITCHEN LVT-1 RB-1 PT-1 PT-1 PT-2 PT-1 ACT-1 9\'-0"',
  '102 DINING CPT-1 RB-1 PT-1 PT-1 PT-1 PT-1 ACT-1 9\'-0"',
  '103 LIVING ROOM CPT-1 RB-1 PT-2 PT-2 PT-2 PT-2 GYP 9\'-0"',
  '104 STORAGE SC-1 RB-1 PT-1 PT-1 PT-1 PT-1 EXP -',
  'DOOR SCHEDULE',
  'MARK SIZE TYPE MATERIAL FINISH HARDWARE',
  '101 3\'-0" x 7\'-0" A HM PT-3 HW-1',
  '102 3\'-0" x 7\'-0" B WD ST-1 HW-2',
  'GENERAL NOTES',
  '1. ALL GYPSUM BOARD WALLS TO RECEIVE PT-1 UNLESS NOTED OTHERWISE.',
  'KEYNOTES',
  '4. PAINT EXPOSED STRUCTURE PT-4.',
];
const P2_TEXT = A601.map((t, i) => [60, 740 - i * 30, 11, t]).concat([[900, 120, 16, 'FINISH SCHEDULES'], [900, 80, 18, 'SHEET A-601']]);
const PLAN_PDF = makePdf([{ text: P1_TEXT, lines: [[60, 700, 1160, 700], [200, 590, 200, 610], [680, 590, 680, 610], [200, 600, 680, 600], [190, 600, 210, 600], [670, 600, 690, 600]] }, { text: P2_TEXT }]);
/* the bid job's spec book (read on the server with _lib/pdftext.js) */
const SPEC_BOOK = [
  'SECTION 09 91 23 - INTERIOR PAINTING', 'PART 2 - PRODUCTS', '2.1 MANUFACTURERS', 'A. BASIS OF DESIGN: DEMOCOAT PAINTS', '2.2 PAINT SCHEDULE',
  'A. PT-1: PROLINE 100 INTERIOR LATEX, EGGSHELL', 'B. PT-3: DEMOCOAT DTM ACRYLIC, SEMI-GLOSS, COLOR: DC-3300 BRONZE #6B4F2A', 'PART 3 - EXECUTION',
  'SECTION 09 65 13 - RESILIENT BASE', 'PART 2 - PRODUCTS', 'A. RB-1: DEMOBASE 4" RUBBER COVE BASE, COLOR: BLACK',
  'SECTION 09 51 13 - ACOUSTICAL PANEL CEILINGS', 'PART 2 - PRODUCTS', 'A. ACT-1: DEMOTILE 2X2 FINE FISSURED, COLOR: WHITE'];
const SPEC_PDF = makePdf([{ text: SPEC_BOOK.map((t, i) => [60, 740 - i * 26, 11, t]) }]);
const SCOPES = [{ trade: 'Paint', scope: 'Paint all walls per the finish schedule.\nPT-2: DEMOCOAT DC-2050 STONE GRAY, EGGSHELL\nPAINT ALLOWANCE $2,500 FOR TOUCH-UP' }];

/* ================================================================ A. node: plan layers */
console.log('== A. node: plan layers');
const need = ['pascal3d-app/src/specs/layers.mjs', 'pascal3d-app/src/specs/units.mjs', 'pascal3d-app/src/specs/model.mjs', 'netlify/functions/_lib/specread.js', 'pascal3d-specs-crm.js', 'tools/patch_P3DSPECS.py'];
need.forEach(f => { if (!exists(f)) ok(false, 'exists: ' + f); });
if (!exists('pascal3d-app/src/specs/layers.mjs') || !exists('pascal3d-app/src/specs/units.mjs')) done();
const U = await import(pathToFileURL(path.join(repo, 'pascal3d-app/src/specs/units.mjs')).href);
const L = await import(pathToFileURL(path.join(repo, 'pascal3d-app/src/specs/layers.mjs')).href);
ok(near(U.parseFtIn('14\'-6"'), 14.5 * FT) && near(U.parseFtIn('24\'-0"'), 24 * FT) && near(U.parseFtIn('9\''), 9 * FT) && near(U.parseFtIn('12 6'), 12.5 * FT) && near(U.parseFtIn('174"'), 14.5 * FT) && near(U.parseFtIn('10\'-3 1/2"'), (10 * 12 + 3.5) * IN) && U.parseFtIn('abc') === null,
  'feet and inches: 14\'-6", 24\'-0", 9\', "12 6", 174", 10\'-3 1/2"; not a length → null');
ok(U.fmtFtIn(14.5 * FT) === '14\'-6"' && U.fmtFtIn(3 * FT) === '3\'-0"', 'metres → 14\'-6", 3\'-0"');
{
  const sA = { w: 3200, h: 2071 }, sB = { w: 400, h: 300 };
  const gA = { position: [1.5, 0.002, -2], rotation: [0, 0.3, 0], scale: 2.7 }, gB = { position: [0, 0.004, 0], rotation: [0, 0, 0], scale: 1 };
  const pA = [[523, 502], [1778, 502]], pB = [[50, 100], [350, 100]];
  const tr = L.solveAlignToSheet(gA, sA, pA, gB, sB, pB);
  const g2 = Object.assign({}, gB, tr);
  const w1 = L.pixToWorld(g2, sB, 50, 100), w2 = L.pixToWorld(g2, sB, 350, 100), t1 = L.pixToWorld(gA, sA, 523, 502), t2 = L.pixToWorld(gA, sA, 1778, 502);
  ok(near(w1[0], t1[0], 1e-9) && near(w1[1], t1[1], 1e-9) && near(w2[0], t2[0], 1e-9) && near(w2[1], t2[1], 1e-9), 'align: the two points clicked on the picture land exactly on the two points clicked on the plan (turned + sized + moved)', { w1, t1, w2, t2 });
  const back = L.worldToPix(gA, sA, t1[0], t1[1]);
  ok(near(back[0], 523, 1e-6) && near(back[1], 502, 1e-6), 'a point on the level → back to the same sheet pixel');
  const sc = L.solveScale(gA, sA, [523, 502], [1778, 502], 24 * FT);
  const g3 = Object.assign({}, gA, sc), a = L.pixToWorld(g3, sA, 523, 502), b = L.pixToWorld(g3, sA, 1778, 502);
  ok(near(Math.hypot(b[0] - a[0], b[1] - a[1]), 24 * FT, 1e-9) && near(a[0], t1[0], 1e-9) && near(a[1], t1[1], 1e-9), 'scale: the two points are exactly 24\'-0" apart after it; the first point stays put');
  ok(L.solveScale(gA, sA, [10, 10], [10, 10], 3) === null && L.solveScale(gA, sA, [1, 1], [5, 5], 0) === null, 'scale needs two different points and a real length (never guessed)');
}
{
  const lb = L.sheetLabel('DEMO OFFICE BUILDING\n24\'-0"\nFIRST FLOOR PLAN\nSHEET A-101');
  ok(lb.no === 'A-101' && lb.title === 'FIRST FLOOR PLAN', 'sheet label from the page words: A-101 · FIRST FLOOR PLAN', lb);
  ok(L.sheetLabel('some words only').no === '', 'no sheet number in the words → no label invented');
  ok(L.guessDisc('A-101') === 'Arch' && L.guessDisc('S-201') === 'Structural' && L.guessDisc('E-1') === 'MEP' && L.guessDisc('C-1') === 'Civil', 'discipline from the sheet prefix: A → Arch, S → Structural, E → MEP, C → Civil');
  let m = L.normalizeLayers({ sheets: [{ id: 'a', order: 0 }, { id: 'b', order: 1 }, { id: 'c', order: 2, archived: true }] });
  m = L.reorder(m, 'a', +1);
  ok(L.ordered(m).map(s => s.id).join() === 'b,a' && m.sheets.find(s => s.id === 'c').archived, 'reorder: a moves up over b; archived sheets stay in the data (never purged)');
  ok(JSON.stringify(L.normalizeLayers(undefined)) === JSON.stringify({ v: 1, uploads: [], sheets: [] }), 'an older scene (no gcLayers) → empty layers');
}
/* the server's plan ops */
const LIB = require(path.join(repo, 'netlify/functions/_lib/pascal3d.js'));
function memDeps(users){
  const M = new Map(), OBJ = new Map(); let t = Date.parse('2026-12-18T15:00:00Z');
  return { M, OBJ, now: () => (t += 1000), get: async p => (M.has(p) ? JSON.parse(M.get(p)) : null), put: async (p, v) => { M.set(p, JSON.stringify(v)); return true; }, del: async l => { l.forEach(p => M.delete(p)); return l.length; },
    user: async e => (users || []).find(u => u.email === e) || null,
    signUpload: async p => 'https://ieeonhpfahmwwecizdut.supabase.co/storage/v1/object/upload/sign/crm-3d/' + p + '?token=up-demo',
    sign: async (p, secs) => 'https://ieeonhpfahmwwecizdut.supabase.co/storage/v1/object/sign/crm-3d/' + p + '?token=rd-demo&e=' + secs,
    info: async p => (OBJ.has(p) ? { size: OBJ.get(p).body.length } : M.has(p) ? { size: M.get(p).length } : null),
    aiReady: () => false, ask: async () => ({ ok: false, why: 'off' }), bidJobs: async () => [] };
}
{
  const D = memDeps([{ email: 'pm@demo.test', role: 'Project Manager' }]), pm = { ok: true, email: 'pm@demo.test', role: 'staff' }, crew = { ok: true, email: 'crew@demo.test', role: 'staff' };
  let r = await LIB.act(D, pm, { op: 'planUpload', id: 'P7', uploadId: 'upabc123', name: '../../etc/Plan Set (rev 2).pdf', type: 'application/pdf', size: 1000 });
  ok(r.ok && r.path === 'jobs/P7/plans/upabc123/etc-Plan-Set-rev-2.pdf' && /upload\/sign\/crm-3d\/jobs\/P7\/plans\/upabc123\//.test(r.url), 'planUpload: a safe name under the job (no ../), a one-time signed upload address into crm-3d', r);
  r = await LIB.act(D, pm, { op: 'planUpload', id: 'P7', uploadId: 'upabc123', name: 'big.pdf', type: 'application/pdf', size: 51 * 1048576 });
  ok(!r.ok && r.code === 413, 'a PDF over 50 MB is refused (413)');
  r = await LIB.act(D, pm, { op: 'planUpload', id: 'P7', uploadId: 'upabc123', name: 'x.exe', type: 'application/x-msdownload', size: 10 });
  ok(!r.ok && r.code === 415, 'only PDFs and pictures (415 otherwise)');
  r = await LIB.act(D, pm, { op: 'planUpload', id: 'P7', uploadId: 'upabc123', name: 's.jpg', type: 'image/jpeg', size: 16 * 1048576, role: 'sheet' });
  ok(!r.ok && r.code === 413, 'a sheet picture over 15 MB is refused');
  r = await LIB.act(D, crew, { op: 'planUpload', id: 'P7', uploadId: 'upabc123', name: 'a.pdf', type: 'application/pdf', size: 10 });
  ok(!r.ok && r.code === 403, 'a crew member is refused (the 3D model\'s role rule)');
  r = await LIB.act(D, pm, { op: 'planUrls', id: 'P7', paths: ['jobs/P7/plans/upabc123/a.jpg'] });
  ok(r.ok && r.expiresIn === 600 && /token=rd-demo&e=600$/.test(r.urls['jobs/P7/plans/upabc123/a.jpg']), 'planUrls: signed links that last 10 minutes', r);
  for (const bad of ['jobs/P8/plans/upabc123/a.jpg', 'jobs/P7/plans/upabc123/../../current.json', 'jobs/P7/current.json']) {
    r = await LIB.act(D, pm, { op: 'planUrls', id: 'P7', paths: [bad] });
    ok(!r.ok && r.code === 400, 'planUrls refuses a path outside this job\'s plans: ' + bad);
  }
  D.OBJ.set('jobs/P7/plans/upabc123/a.jpg', { body: Buffer.alloc(16 * 1048576) });
  r = await LIB.act(D, pm, { op: 'planCommit', id: 'P7', path: 'jobs/P7/plans/upabc123/a.jpg', role: 'sheet' });
  ok(!r.ok && r.code === 413, 'planCommit checks the stored size: an oversize sheet is not used');
  r = await LIB.act(D, pm, { op: 'planText', id: 'P7', uploadId: 'upabc123', name: 'Demo plans.pdf', pages: [{ page: 1, text: 'SHEET A-101' }] });
  ok(r.ok && JSON.parse(D.M.get('jobs/P7/plans/upabc123/text.json')).pages[0].text === 'SHEET A-101', 'planText keeps the words of each page with the plan files');
}

/* ================================================================ B. node: specs */
console.log('== B. node: specs, schedules, quantities, commercial');
const S = exists('pascal3d-app/src/specs/model.mjs') ? await import(pathToFileURL(path.join(repo, 'pascal3d-app/src/specs/model.mjs')).href) : null;
/* a made-up 30 × 30 ft floor: Kitchen 20 × 12, Dining 10 × 12, Living 30 × 18; 9 ft walls; one 3'-0" × 7'-0" door, one 3'-0" × 4'-0" window */
const mW = (x, y) => [(x - 15) * FT, (y - 15) * FT];
const GEO = {
  walls: [['w1', 0, 0, 30, 0], ['w2', 30, 0, 30, 30], ['w3', 30, 30, 0, 30], ['w4', 0, 30, 0, 0], ['w5', 0, 12, 30, 12], ['w6', 20, 0, 20, 12]].map(([id, ax, ay, bx, by]) => ({ id, start: mW(ax, ay), end: mW(bx, by), height: 9 * FT, thickness: 0.1143, levelId: 'L1' })),
  rooms: [['r1', 'Kitchen', [[0, 0], [20, 0], [20, 12], [0, 12]]], ['r2', 'Dining', [[20, 0], [30, 0], [30, 12], [20, 12]]], ['r3', 'Living room', [[0, 12], [30, 12], [30, 30], [0, 30]]]].map(([id, name, p]) => ({ id, name, number: '', levelId: 'L1', polygon: p.map(q => mW(q[0], q[1])), ceilingHeight: 9 * FT })),
  openings: [{ id: 'd1', kind: 'door', wallId: 'w6', width: 3 * FT, height: 7 * FT, levelId: 'L1' }, { id: 'n1', kind: 'window', wallId: 'w1', width: 3 * FT, height: 4 * FT, levelId: 'L1' }],
  slabs: [], ceilings: [],
};
if (S) {
  let m = S.normalizeSpecs(null);
  ok(JSON.stringify(m) === JSON.stringify({ v: 1, finishes: {}, specs: {}, review: null, handoff: null }), 'an older scene (no gcSpecs) → empty specs');
  ok(S.normTag('pt1') === 'PT-1' && S.normTag('CPT 2') === 'CPT-2' && S.normTag('ACT-1') === 'ACT-1' && S.normTag('hello') === '', 'finish tags: pt1 → PT-1, CPT 2 → CPT-2; other words are not tags');
  m.finishes['PT-1'] = { tag: 'PT-1', manufacturer: 'Democoat Paints', product: 'Proline 100', colorName: 'Cloud White', colorCode: 'DC-1001', hex: '#F2F0EB', sheen: 'Eggshell', csi: '09 91 23' };
  m.finishes['PT-2'] = { tag: 'PT-2', manufacturer: 'Democoat Paints', colorName: 'Harbor Gray', colorCode: 'DC-2040', sheen: 'Eggshell' };
  m.finishes['LVT-1'] = { tag: 'LVT-1', product: 'Demo plank' }; m.finishes['RB-1'] = { tag: 'RB-1', product: '4" cove base' }; m.finishes['ACT-1'] = { tag: 'ACT-1', product: '2x2 tile' };
  m.specs['room:r1:wall'] = { tag: 'PT-1' }; m.specs['room:r2:wall'] = { tag: 'PT-1' }; m.specs['room:r3:wall'] = { tag: 'PT-2' };
  m.specs['room:r1:wallE'] = { tag: 'PT-2' };
  m.specs['room:r1:floor'] = { tag: 'LVT-1' }; m.specs['room:r1:base'] = { tag: 'RB-1' }; m.specs['room:r1:ceiling'] = { tag: 'ACT-1' };
  m.specs['wall:w1:b'] = { tag: 'PT-2', notes: 'exterior side' };
  m.specs['door:d1'] = { mark: '101', type: 'A', material: 'HM', tag: 'PT-1', hardware: 'HW-1' };
  m = S.normalizeSpecs(m);
  const e = S.effective(m, 'room:r1:wall');
  ok(e.manufacturer === 'Democoat Paints' && e.colorCode === 'DC-1001' && e.hex === '#f2f0eb', 'PT-1 defined once in the library fills every surface that uses it', e);
  ok(S.colorOf(S.effective(m, 'room:r3:wall')).set === false && S.colorOf(S.effective(m, 'room:r3:wall')).hex === S.NEUTRAL && S.colorOf(e).hex === '#f2f0eb', 'a hex drives the colour; no hex → the neutral swatch and "color not set"');
  const q = S.quantities(m, GEO);
  const Q = k => (q.lines.find(l => l.key === k) || {}).qty;
  /* hand-worked (sq ft, walls 9 ft = ceiling 9 ft):
     Kitchen (20 × 12): N wall (w1 side a, 20 ft) PT-1: 20×9 − window 12 = 168; S wall (w5 side b, 20 ft) PT-1 180; W wall (w4, 12 ft) PT-1 108;
        E wall (w6, 12 ft) PT-2 (the room's east wall): 12×9 − door 21 = 87.
     Dining (10 × 12): N (w1, 10 ft) PT-1 90 − window? the window is on w1 at its middle — counted once per face of w1: w1 is one wall
        (30 ft) whose side a faces Kitchen at its midpoint probe → the whole face counts for the room its middle looks into. */
  const pt1 = Q('wall:PT-1'), pt2 = Q('wall:PT-2');
  const faces = q.detail.faces;
  const fsum = tag => Math.round(faces.filter(f => f.tag === tag).reduce((t, f) => t + f.sqft, 0));
  ok(pt1 === fsum('PT-1') && pt2 === fsum('PT-2') && pt1 > 0 && pt2 > 0, 'wall area per finish = the sum of its wall faces (PT-1 ' + pt1 + ' SF, PT-2 ' + pt2 + ' SF)', faces);
  const w6a = faces.find(f => f.wall === 'w6' && f.room === 'r1');
  ok(w6a && w6a.tag === 'PT-2' && w6a.dir === 'E' && near(w6a.sqft, 12 * 9 - 21, 0.11), 'the kitchen\'s east wall (w6) takes the room\'s east-wall finish PT-2: 12 × 9 − the 3\'×7\' door = 87 SF', w6a);
  const w1a = faces.find(f => f.wall === 'w1' && f.face === 'a'), w1b = faces.find(f => f.wall === 'w1' && f.face === 'b');
  ok(w1a && w1b && w1b.from === 'wall' && w1b.tag === 'PT-2' && near(w1b.sqft, 30 * 9 - 12, 0.11), 'a wall side\'s own spec (w1 outside, PT-2): 30 × 9 − the 3\'×4\' window = 258 SF', { w1a, w1b });
  ok(near(Q('floor:LVT-1'), 240, 0.5) && near(Q('ceiling:ACT-1'), 240, 0.5), 'kitchen floor LVT-1 and ceiling ACT-1: 20 × 12 = 240 SF each', [Q('floor:LVT-1'), Q('ceiling:ACT-1')]);
  ok(near(Q('base:RB-1'), 64 - 3, 0.5), 'kitchen base RB-1: perimeter 64 ft − the 3 ft door = 61 LF', Q('base:RB-1'));
  ok(q.lines.filter(l => l.group === 'Doors').reduce((t, l) => t + l.qty, 0) === 1 && q.lines.filter(l => l.group === 'Windows').reduce((t, l) => t + l.qty, 0) === 1, 'door and window counts: 1 and 1');
  const h = S.handoff(m, GEO, '2026-12-18T16:00:00.000Z');
  ok(h.lines.length === q.lines.length && h.lines.every(l => l.qty > 0 && l.unit) && !/price|cost|\$/i.test(JSON.stringify(h)), '"Send to estimate": quantities and units only, no prices');
  const rs = S.roomSchedule(m, GEO), k = rs.rows.find(r => r.name === 'Kitchen');
  ok(k && k.floor === 'LVT-1' && k.base === 'RB-1' && k.north === 'PT-1' && k.east === 'PT-2' && k.ceiling === 'ACT-1' && k.height === '9\'-0"', 'room finish schedule row: Kitchen LVT-1 / RB-1 / N PT-1 / E PT-2 / ACT-1 / 9\'-0"', k);
  const csv = S.csv(rs);
  ok(/^No\.,Room,Floor,Base,North,South,East,West,Ceiling,Clg ht,Notes\r\n/.test(csv) && /,Kitchen,LVT-1,RB-1,PT-1,PT-1,PT-2,PT-1,ACT-1,"9'-0"""/.test(csv), 'CSV export of the room finish schedule', csv.slice(0, 200));
  const ds = S.openingSchedule(m, GEO, 'door');
  ok(ds.rows[0].mark === '101' && ds.rows[0].size === '3\'-0" x 7\'-0"' && ds.rows[0].hardware === 'HW-1' && /Kitchen/.test(ds.rows[0].room), 'door schedule row: 101, 3\'-0" x 7\'-0", HW-1, between Kitchen / Dining', ds.rows[0]);
  const lt = S.levelTable([{ id: 'a', height: 14 * FT }, { id: 'b', height: 12 * FT }, { id: 'c', height: 12 * FT }]);
  ok(lt.map(r => U.fmtFtIn(r.elev)).join() === '0\'-0",14\'-0",26\'-0"' && near(S.heightForElevation([{ height: 14 * FT }, { height: 12 * FT }], 0, 15 * FT), 15 * FT), 'level elevations from floor-to-floor heights: 0\'-0", 14\'-0", 26\'-0"; a typed elevation → the height below it');
  const g = S.gridLines({ xBays: S.bays('3 @ 30\'', U.parseFtIn), zBays: S.bays('25\', 25\'', U.parseFtIn), origin: [0, 0] });
  ok(g.lines.filter(l => l.axis === 'x').map(l => l.label).join() === '1,2,3,4' && g.lines.filter(l => l.axis === 'z').map(l => l.label).join() === 'A,B,C' && near(g.xs[3], 90 * FT) && g.cross.length === 12, 'column grid: 1–4 at 30\'-0" bays, A–C at 25\'-0"; 12 crossings for columns');
  ok(S.letters(10).join('') === 'ABCDEFGHJK', 'grid letters skip I and O');
}

/* ================================================================ C. node: reading specs from plan sets, specs and scopes */
console.log('== C. node: spec reading (rules first, then AI words found in the text)');
const SR = exists('netlify/functions/_lib/specread.js') ? require(path.join(repo, 'netlify/functions/_lib/specread.js')) : null;
const MODEL_FOR_READ = { rooms: [{ id: 'r1', name: 'Kitchen', number: '' }, { id: 'r2', name: 'Dining', number: '' }, { id: 'r3', name: 'Living room', number: '' }], doors: [{ id: 'd1', mark: '101' }, { id: 'd2', mark: '' }], windows: [] };
let readOut = null;
if (SR) {
  const D = memDeps([{ email: 'pm@demo.test', role: 'Project Manager' }]), pm = { ok: true, email: 'pm@demo.test', role: 'staff' };
  await D.put('jobs/P7/plans/upabc123/text.json', { v: 1, uploadId: 'upabc123', name: 'Demo plans.pdf', pages: [{ page: 1, text: 'FIRST FLOOR PLAN\nSHEET A-101' }, { page: 2, text: A601.join('\n') + '\nFINISH SCHEDULES\nSHEET A-601' }] });
  D.bidJobs = async pid => (pid === 'P7' ? [{ id: 'bj-demo', title: 'Demo office', files: [{ name: 'Demo spec book.pdf', buf: SPEC_PDF }], tradeScopes: SCOPES, specMats: [] }] : []);
  const r = await LIB.act(D, pm, { op: 'specRead', id: 'P7', uploads: ['upabc123'], model: MODEL_FOR_READ });
  readOut = r;
  ok(r.ok && r.ai && /rules only/.test(r.ai), 'specRead runs on rules only when the AI key is not set', r.ai);
  const P = id => (r.proposals || []).find(p => p.target === id);
  const pt1 = P('finish:PT-1');
  ok(pt1 && pt1.values.manufacturer === 'DEMOCOAT PAINTS' && pt1.values.product === 'PROLINE 100' && pt1.values.colorCode === 'DC-1001' && pt1.values.colorName === 'CLOUD WHITE' && /eggshell/i.test(pt1.values.sheen) && pt1.values.hex === '#f2f0eb' && pt1.conf === 'stated', 'PT-1 from the finish legend: manufacturer, product, colour code + name, sheen and the stated hex (🔵 stated)', pt1);
  ok(pt1 && pt1.src.some(s => s.file === 'Demo plans.pdf' && s.page === 2 && s.sheet === 'A-601' && /^PT-1 PAINT MFR/.test(s.line)), 'each proposal shows its source: file, page, sheet and the line text', pt1 && pt1.src);
  const pt2 = P('finish:PT-2');
  const cf = (r.flags || []).find(f => f.kind === 'conflict' && f.tag === 'PT-2' && f.field === 'colorCode');
  ok(cf && cf.values.length === 2 && cf.values.some(v => v.v === 'DC-2040') && cf.values.some(v => v.v === 'DC-2050' && v.src.file === 'Trade scope: Paint'), 'a conflict (the legend says DC-2040, the paint scope DC-2050) is flagged with both sources — never guessed', cf);
  ok(pt2 && !pt2.values.colorCode && !pt2.values.hex, 'PT-2\'s proposal leaves the disputed colour code out, and has no hex (none stated)', pt2);
  const pt3 = P('finish:PT-3');
  ok(pt3 && /DTM ACRYLIC/.test(pt3.values.product) && pt3.values.colorCode === 'DC-3300' && pt3.values.hex === '#6b4f2a' && pt3.values.csi === '09 91 23' && pt3.src[0].file === 'Demo spec book.pdf', 'PT-3 from the spec book\'s Part 2 (09 91 23): product, colour, the stated hex', pt3);
  const rb = P('finish:RB-1');
  ok(rb && /RUBBER COVE BASE/.test(rb.values.product) && rb.values.colorName === 'BLACK' && rb.values.csi === '09 65 13', 'RB-1 from section 09 65 13', rb);
  const pt1m = pt1 && pt1.values.manufacturer;
  ok(pt1m && P('finish:ACT-1') && P('finish:ACT-1').values.csi === '09 51 13', 'ACT-1 gets its section 09 51 13');
  const kit = P('room:r1');
  ok(kit && kit.values.floor === 'LVT-1' && kit.values.base === 'RB-1' && kit.values.wallN === 'PT-1' && kit.values.wallE === 'PT-2' && kit.values.ceiling === 'ACT-1' && kit.values.height === '9\'-0"' && kit.values.number === '101' && kit.conf === 'stated', 'room 101 KITCHEN → the model\'s Kitchen (by name): LVT-1, RB-1, N PT-1, E PT-2, ACT-1, 9\'-0"', kit);
  ok((r.flags || []).some(f => f.kind === 'unmatched-row' && /104 STORAGE/.test(f.text)), 'schedule room 104 STORAGE has no room in the model → flagged, not guessed');
  ok((r.flags || []).some(f => f.kind === 'unmatched-tag' && f.tag === 'LVT-1'), 'LVT-1 is used but defined nowhere → flagged');
  const d1 = P('door:d1');
  ok(d1 && d1.values.size === '3\'-0" x 7\'-0"' && d1.values.type === 'A' && d1.values.material === 'HM' && d1.values.tag === 'PT-3' && d1.values.hardware === 'HW-1', 'door mark 101 → the model\'s door marked 101: size, type A, HM, finish PT-3, HW-1', d1);
  ok((r.flags || []).some(f => f.kind === 'unmatched-row' && /^Door 102/.test(f.text)) && (r.flags || []).some(f => f.kind === 'unmatched-model' && f.target === 'door:d2'), 'door 102 (no door marked 102) and the model\'s unmarked door are flagged');
  const def = (r.proposals || []).find(p => p.target === 'default:wall');
  ok(def && def.values.tag === 'PT-1' && def.conf === 'derived' && /ALL GYPSUM BOARD WALLS/.test(def.src[0].line), 'general note "ALL GYPSUM BOARD WALLS TO RECEIVE PT-1" → a 🟡 derived default for walls with nothing else', def);
  ok(!/\$|2,500|ALLOWANCE/.test(JSON.stringify(r)), 'the scope\'s price line never comes back (no prices)');
  ok((r.proposals || []).every(p => !p.values.hex || /#[0-9a-f]{6}/i.test(JSON.stringify(p.src))), 'a hex only when a source line states one');
  /* the AI pass: only with its key, only words that are in the documents */
  D.aiReady = () => true;
  D.ask = async o => ({ ok: true, out: { finishes: [{ tag: 'ACT-1', manufacturer: 'DEMOTILE', product: '2X2 FINE FISSURED', quote: 'A. ACT-1: DEMOTILE 2X2 FINE FISSURED' }, { tag: 'PT-9', manufacturer: 'INVENTED CO', colorName: 'MADE UP', hex: '#123456', quote: 'PT-9 INVENTED CO' }] } });
  const r2 = await LIB.act(D, pm, { op: 'specRead', id: 'P7', uploads: ['upabc123'], model: MODEL_FOR_READ });
  const act = (r2.proposals || []).find(p => p.target === 'finish:ACT-1');
  ok(r2.ok && /AI/.test(r2.ai) && act && act.values.manufacturer === 'DEMOTILE' && !(r2.proposals || []).some(p => p.target === 'finish:PT-9'), 'with the key: the AI\'s words found in the text are kept (ACT-1 DEMOTILE), invented ones (PT-9, #123456) dropped', { ai: r2.ai, act });
  const crew = await LIB.act(D, { ok: true, email: 'crew@demo.test', role: 'staff' }, { op: 'specRead', id: 'P7', uploads: [], model: MODEL_FOR_READ });
  ok(!crew.ok && crew.code === 403, 'the spec reading is staff only (by role): a crew member is refused');
  ok(!/claude|opus|sonnet|haiku/i.test(fs.readFileSync(path.join(repo, 'netlify/functions/_lib/specread.js'), 'utf8')), 'no model name in the spec reader');
}

/* ================================================================ D. the browser */
if (process.env.P3D_NODE_ONLY) done();   /* node sections only (quick) */
console.log('== D. the browser: plan layers, commercial building, specs, schedules, spec reading');
if (!exists('pascal3d/index.html')) { ok(false, 'the built 3D page exists'); done(); }
const H = await import(pathToFileURL(path.join(repo, 'tools/tests/lib/wN/harness_N.mjs')).href);
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
  { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true },
  { id: 'u6', name: 'Demo Crew', email: mail('u-crew'), role: 'Crew Lead', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Office Build-out', client: 'Demo Client A', address: '1 Demo St', type: 'Commercial', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) },
  { id: 'P2', po: 'PO-1002', name: 'Demo Old Model', client: 'Demo Client B', address: '2 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) }]);
const W = (id, ax, ay, bx, by, o) => Object.assign({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 0.5, height: 9, exterior: true, phase: 'new' }, o || {});
const PLAN = {
  schema: 1, id: 'prj-specs-1', name: 'Demo office plan', type: 'remodel', updated: '2026-12-18T15:00:00.000Z', crmJob: { pid: 'P1', name: 'Demo Office Build-out', kind: 'job' },
  levels: [{ id: 'lvl-1', name: 'First floor', height: 9, elevation: 0,
    walls: [W('w1', 0, 0, 30, 0), W('w2', 30, 0, 30, 30), W('w3', 30, 30, 0, 30), W('w4', 0, 30, 0, 0), W('w5', 0, 12, 30, 12, { exterior: false, thickness: 0.375 }), W('w6', 20, 0, 20, 12, { exterior: false, thickness: 0.375 })],
    openings: [{ id: 'o1', type: 'door', wallId: 'w6', t: 0.5, width: 3, height: 7 }, { id: 'o2', type: 'door', wallId: 'w5', t: 0.2, width: 3, height: 7 }, { id: 'o3', type: 'window', wallId: 'w1', t: 0.3, width: 3, height: 4, sill: 3 }],
    rooms: [{ id: 'r1', name: 'Kitchen', points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 0, y: 12 }] }, { id: 'r2', name: 'Dining', points: [{ x: 20, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 12 }, { x: 20, y: 12 }] },
      { id: 'r3', name: 'Living room', points: [{ x: 0, y: 12 }, { x: 30, y: 12 }, { x: 30, y: 30 }, { x: 0, y: 30 }] }],
    items: [] }],
  roofs: [], extraLines: []
};
const F = require(path.join(repo, 'netlify/functions/pascal3d.js'));
const STORE = memDeps([]);
STORE.user = async e => (H.cget('users') || []).find(u => String(u.email).toLowerCase() === String(e).toLowerCase()) || null;
STORE.bidJobs = async pid => (pid === 'P1' ? [{ id: 'bj-demo', title: 'Demo office', files: [{ name: 'Demo spec book.pdf', buf: SPEC_PDF }], tradeScopes: SCOPES, specMats: [] }] : []);
F._deps = STORE;
F._auth = async ev => {
  const t = String((ev.headers || {}).authorization || '').replace(/^Bearer\s+/i, ''); const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(t);
  const email = m ? mail(m[1]) : ''; if (!email) return { ok: false, code: 403, error: 'Not on the GrayCo staff list.' };
  const a = H.ACCOUNTS[email]; return { ok: true, email, name: a.name, role: a.role, admin: a.role === 'admin', office: a.role === 'office' };
};
const FN = [];
async function wire(A){
  A.hosts = []; A.p3dErrs = [];
  A.ctx.on('request', rq => { try { const u = new URL(rq.url()); const fr = rq.frame(); const from = fr ? fr.url() : ''; A.hosts.push({ host: u.host, scheme: u.protocol, p3d: /\/pascal3d\//.test(from) || /\/pascal3d\//.test(u.pathname) }); } catch (e) {} });
  await A.ctx.route('**/.netlify/functions/pascal3d', async r => {
    const rq = r.request(); const out = await F.handler({ httpMethod: rq.method(), headers: rq.headers(), body: rq.postData() || '' });
    let jb = {}; try { jb = JSON.parse(rq.postData() || '{}'); } catch (e) {} FN.push({ op: jb.op, status: out.statusCode, paths: jb.paths });
    return r.fulfill({ status: out.statusCode, headers: { 'content-type': 'application/json' }, body: out.body });
  });
  /* the crm-3d bucket's signed upload / read addresses (the same objects the server's info() sees) */
  await A.ctx.route(/\/storage\/v1\/object\/(upload\/sign|sign)\/crm-3d\//, async r => {
    const rq = r.request(), u = new URL(rq.url()); const m = /\/storage\/v1\/object\/(upload\/sign|sign)\/crm-3d\/(.+)$/.exec(u.pathname); const p = decodeURIComponent(m[2]);
    const H2 = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS' };
    if (rq.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H2 });
    if (m[1] === 'upload/sign') { if (u.searchParams.get('token') !== 'up-demo') return r.fulfill({ status: 403, headers: H2, body: '{}' }); STORE.OBJ.set(p, { body: rq.postDataBuffer() || Buffer.alloc(0), type: rq.headers()['content-type'] || '' }); return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, H2), body: JSON.stringify({ Key: 'crm-3d/' + p }) }); }
    const o = STORE.OBJ.get(p); if (!o || u.searchParams.get('token') !== 'rd-demo') return r.fulfill({ status: 404, headers: H2, body: '{}' });
    return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': o.type || 'application/octet-stream' }, H2), body: o.body });
  });
  A.page().on('pageerror', e => { A.p3dErrs.push(String(e && e.message || e).slice(0, 300)); });
}
const PLAN_INIT = `try { if (!localStorage.getItem('pb.projects.v1')) { localStorage.setItem('pb.projects.v1', ${JSON.stringify(JSON.stringify([{ id: PLAN.id, name: PLAN.name, updated: PLAN.updated }]))}); localStorage.setItem('pb.project.v1.${PLAN.id}', ${JSON.stringify(JSON.stringify(PLAN))}); } } catch (e) {}`;
const cur = id => { const v = STORE.M.get('jobs/' + id + '/current.json'); return v ? JSON.parse(v) : null; };
const A = await H.computer('pm', { build: repo, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, init: [PLAN_INIT] });
await wire(A);
const pg = () => A.page();
const fe = (fn, arg) => pg().evaluate(fn, arg);
const fwait = (fn, arg, ms) => pg().waitForFunction(fn, arg, { timeout: ms || 30000 }).then(() => true, () => false);
const shot = async name => { if (shots) { try { await pg().screenshot({ path: path.join(shots, name) }); } catch (e) { console.log('     (screenshot ' + name + ' failed: ' + e.message + ')'); } } };
async function clickPx(tag, u, v){ await fwait(t => { const e = document.querySelector('[data-p3l-img="' + t + '"]'); return !!(e && e.complete && e.naturalWidth); }, tag, 15000); await fe(t => { const e = document.querySelector('[data-p3l-img="' + t + '"]'); if (e) e.scrollIntoView({ block: 'center' }); }, tag); await sleep(100); const p = await fe(([t, a, b]) => window.__p3dLayers.screen(t, a, b), [tag, u, v]); if (!p) throw new Error('no picture ' + tag); await pg().mouse.click(p.x, p.y); await sleep(150); }
const savedNow = async () => { const b = await fe(() => window.__p3d.rev()); return fwait(x => window.__p3d.rev() > x && !window.__p3d.saving() && /All saved/.test(window.__p3d.status().text), b, 60000); };
const idle = () => fwait(() => !window.__p3d.saving() && /All saved/.test(window.__p3d.status().text), null, 60000);
try {
  ok(await H.signIn(A, mail('u-pm'), 20000), 'the PM is signed in');
  await pg().goto('http://app.local/pascal3d/?id=P1&name=Demo%20Office%20Build-out', { waitUntil: 'domcontentloaded' });
  const ready = await fwait(() => window.__p3d && window.__p3d.conversion() && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text), null, 180000);
  ok(ready, 'the 3D model opened from the plan and saved (6 walls)');
  /* ---------------- plan layers */
  ok(!!(await pg().$('[data-p3d-layers]')), 'the 3D page has a "🗂 Layers" button');
  await pg().click('[data-p3d-layers]');
  ok(await fwait(() => !!document.querySelector('[data-p3l-drawer]') && !!window.__p3dLayers), 'it opens the Plan layers drawer');
  const lv1 = await fe(() => window.__p3dLayers.ui() && document.querySelector('[data-p3l-uplevel]').value);
  await pg().setInputFiles('[data-p3l-file]', { name: 'Demo plans.pdf', mimeType: 'application/pdf', buffer: PLAN_PDF });
  ok(await fwait(() => window.__p3dLayers.model().sheets.length === 2 && !window.__p3dLayers.ui().busy, null, 90000), 'the 2-page PDF became 2 sheets', await fe(() => ({ ui: window.__p3dLayers.ui(), n: window.__p3dLayers.model().sheets.length })));
  let lm = await fe(() => window.__p3dLayers.model());
  const s1 = lm.sheets[0], s2 = lm.sheets[1];
  ok(s1.no === 'A-101' && /FIRST FLOOR PLAN/.test(s1.title) && s2.no === 'A-601' && s1.disc === 'Arch' && s1.name === 'A-101 FIRST FLOOR PLAN', 'sheet labels from the PDF words: A-101 FIRST FLOOR PLAN, A-601 …; discipline Arch', lm.sheets.map(s => [s.no, s.title, s.disc]));
  ok(s1.levelId === lv1 && s2.levelId === lv1 && s1.w > 3000 && s1.h > 1900, 'both sheets stack on level 1; each page drawn as a picture (' + s1.w + ' × ' + s1.h + ' px)');
  const g1 = await fe(id => window.__p3dLayers.guide(id), s1.id);
  ok(g1 && g1.url === 'asset://' + s1.id && g1.parentId === lv1, 'each sheet is an underlay (Pascal guide) on its level, picture from this browser\'s store', g1);
  const up = lm.uploads[0];
  ok(up && /^jobs\/P1\/plans\/up[a-z0-9]+\/Demo-plans\.pdf$/.test(up.path) && STORE.OBJ.has(up.path) && STORE.OBJ.has(s1.path) && /\.jpg$/.test(s1.path) && STORE.M.has('jobs/P1/plans/' + up.id + '/text.json'), 'the PDF, each sheet picture and the page words are stored in crm-3d under the job', { up, s1: s1.path });
  ok(FN.some(f => f.op === 'planUpload') && FN.some(f => f.op === 'planCommit') && !A.hosts.some(h => /pascal\.app|byrpxoiotyw/.test(h.host)), 'uploads went through our own plan ops (never Pascal\'s hosted upload)');
  await pg().setInputFiles('[data-p3l-file]', { name: 'Demo survey.png', mimeType: 'image/png', buffer: makePng(400, 300, [[50, 100], [350, 100]]) });
  ok(await fwait(() => window.__p3dLayers.model().sheets.length === 3 && !window.__p3dLayers.ui().busy, null, 60000), 'a picture becomes a third sheet');
  lm = await fe(() => window.__p3dLayers.model()); const s3 = lm.sheets[2];
  ok(s3.w === 400 && s3.h === 300 && s3.levelId === lv1, 'three sheets stacked on one level');
  await shot('p3dspecs_layers_stacked.png');
  /* level 2: one sheet goes up there */
  const lv2 = await fe(() => window.__p3dLayers.addLevel(12 * 0.3048).levelId);
  await sleep(500);
  await pg().selectOption('[data-p3l-level="' + s2.id + '"]', lv2); await sleep(400);
  lm = await fe(() => window.__p3dLayers.model());
  const g2 = await fe(id => window.__p3dLayers.guide(id), s2.id);
  ok(lm.sheets.find(s => s.id === s2.id).levelId === lv2 && g2 && g2.parentId === lv2, 'A-601 moved to level 2 (any sheet on any level)', g2);
  /* show / hide, opacity, rename, discipline + filter, lock */
  await pg().click('[data-p3l-vis="' + s3.id + '"]'); await sleep(200);
  ok((await fe(id => window.__p3dLayers.guide(id), s3.id)).visible === false, 'hide: the picture\'s underlay is hidden');
  await pg().click('[data-p3l-vis="' + s3.id + '"]'); await sleep(200);
  await pg().fill('[data-p3l-op="' + s1.id + '"]', '35'); await sleep(200);
  ok((await fe(id => window.__p3dLayers.guide(id), s1.id)).opacity === 35, 'opacity slider: 35 %');
  await pg().fill('[data-p3l-name="' + s3.id + '"]', 'Survey picture'); await pg().press('[data-p3l-name="' + s3.id + '"]', 'Enter'); await sleep(200);
  await pg().selectOption('[data-p3l-disc="' + s3.id + '"]', 'Site'); await sleep(200);
  await pg().selectOption('[data-p3l-filter]', 'Site'); await sleep(200);
  const shown = await fe(() => [...document.querySelectorAll('[data-p3l-sheet]')].map(e => e.getAttribute('data-p3l-sheet')));
  ok(shown.length === 1 && shown[0] === s3.id && (await fe(id => window.__p3dLayers.model().sheets.find(s => s.id === id).name, s3.id)) === 'Survey picture', 'rename + discipline "Site" + filter by discipline shows only that sheet', shown);
  await pg().selectOption('[data-p3l-filter]', 'All'); await sleep(200);
  await pg().click('[data-p3l-lock="' + s1.id + '"]'); await sleep(200);
  ok(await fe(id => document.querySelector('[data-p3l-name="' + id + '"]').disabled && document.querySelector('[data-p3l-archive="' + id + '"]').disabled && document.querySelector('[data-p3l-scale="' + id + '"]').disabled, s1.id), 'lock: a locked sheet cannot be renamed, scaled or archived');
  await pg().click('[data-p3l-lock="' + s1.id + '"]'); await sleep(200);
  /* reorder */
  const o0 = await fe(() => window.__p3dLayers.model().sheets.map(s => [s.id, s.order]));
  await pg().click('[data-p3l-up="' + s1.id + '"]'); await sleep(300);
  const o1 = await fe(() => window.__p3dLayers.model().sheets.map(s => [s.id, s.order]));
  const gy1 = (await fe(id => window.__p3dLayers.guide(id), s1.id)).position[1], gy2 = (await fe(id => window.__p3dLayers.guide(id), s2.id)).position[1];
  ok(o1.find(x => x[0] === s1.id)[1] === 1 && o1.find(x => x[0] === s2.id)[1] === 0 && gy1 > gy2, 'reorder: A-101 moved above A-601 (it draws on top)', { o0, o1, gy1, gy2 });
  /* archive + restore */
  await pg().click('[data-p3l-archive="' + s3.id + '"]'); await sleep(300);
  lm = await fe(() => window.__p3dLayers.model());
  ok(lm.sheets.length === 3 && lm.sheets.find(s => s.id === s3.id).archived && (await fe(id => window.__p3dLayers.guide(id), s3.id)).visible === false && !!(await pg().$('[data-p3l-archived="' + s3.id + '"]')), 'archive: the sheet leaves the stack, stays in the saved data (never purged), its file kept');
  await pg().click('[data-p3l-archsum]').catch(() => {}); await sleep(200);
  await pg().click('[data-p3l-restore="' + s3.id + '"]'); await sleep(300);
  ok(!(await fe(id => window.__p3dLayers.model().sheets.find(s => s.id === id).archived, s3.id)), 'restore brings it back');
  /* scale: 2 points + 24'-0", confirmed */
  const sc = s1.w / 1224, T1 = [TICKS[0][0] * sc, (792 - TICKS[0][1]) * sc], T2 = [TICKS[1][0] * sc, (792 - TICKS[1][1]) * sc];
  await pg().click('[data-p3l-scale="' + s1.id + '"]'); await sleep(400);
  await clickPx('scale', T1[0], T1[1]); await clickPx('scale', T2[0], T2[1]);
  await pg().fill('[data-p3l-len]', '24\'-0"'); await sleep(200);
  const pv = await fe(() => document.querySelector('[data-p3l-preview]').textContent);
  ok(/24'-0" apart/.test(pv) && /Right\?/.test(pv) && await fe(() => !document.querySelector('[data-p3l-confirm]').disabled), 'the scale waits for a person: "The two points are 24\'-0" apart → the whole sheet is … wide. Right?"', pv);
  ok((await fe(id => window.__p3dLayers.guide(id), s1.id)).scale === 1, 'nothing changes before the confirm');
  await shot('p3dspecs_scale.png');
  await pg().click('[data-p3l-confirm]'); await sleep(400);
  const w1 = await fe(([id, a, b]) => window.__p3dLayers.world(id, a, b), [s1.id, T1[0], T1[1]]), w2 = await fe(([id, a, b]) => window.__p3dLayers.world(id, a, b), [s1.id, T2[0], T2[1]]);
  const dist = Math.hypot(w2[0] - w1[0], w2[1] - w1[1]);
  ok(near(dist, 24 * FT, 0.02) && (await fe(id => window.__p3dLayers.guide(id), s1.id)).scaleReference && (await fe(id => window.__p3dLayers.model().sheets.find(s => s.id === id).scaleSet.realM, s1.id)) > 7, 'after "Yes": the two ticks are 24\'-0" apart in the model (' + (dist / FT).toFixed(3) + ' ft); Pascal\'s scale reference is set', dist);
  /* align: the picture's two marks onto the plan's two ticks */
  await pg().click('[data-p3l-align="' + s3.id + '"]'); await sleep(400);
  await pg().selectOption('[data-p3l-ref]', s1.id); await sleep(500);
  await clickPx('alignB', 50, 100); await clickPx('alignB', 350, 100);
  await clickPx('alignA', T1[0], T1[1]); await clickPx('alignA', T2[0], T2[1]);
  await shot('p3dspecs_align.png');
  const picked = await fe(() => window.__p3dLayers.ui().align);
  await pg().click('[data-p3l-applyalign]'); await sleep(400);
  /* the browser lands a mouse click on a whole screen pixel, so the points staff picked are compared (exact), then the marks (close) */
  const W = (id, p) => fe(([i, a, b]) => window.__p3dLayers.world(i, a, b), [id, p[0], p[1]]);
  const pb1 = await W(s3.id, picked.b[0]), pb2 = await W(s3.id, picked.b[1]), pa1 = await W(s1.id, picked.a[0]), pa2 = await W(s1.id, picked.a[1]);
  ok(near(pb1[0], pa1[0], 1e-6) && near(pb1[1], pa1[1], 1e-6) && near(pb2[0], pa2[0], 1e-6) && near(pb2[1], pa2[1], 1e-6), 'align: the two points picked on the picture now sit exactly on the two points picked on the plan', { picked, pb1, pa1, pb2, pa2 });
  const a1 = await W(s3.id, [50, 100]), a2 = await W(s3.id, [350, 100]);
  ok(near(a1[0], w1[0], 0.15) && near(a1[1], w1[1], 0.15) && near(a2[0], w2[0], 0.15) && near(a2[1], w2[1], 0.15), 'align: the picture\'s two marks land on the plan\'s two ticks (within a screen pixel of clicking)', { a1, w1, a2, w2 });
  await idle();
} catch (e) { ok(false, 'layers section ran without throwing', String(e && e.stack || e).slice(0, 900)); }

/* ---------------- commercial building + specs */
let doorIds = [];
try {
  ok(!!(await pg().$('[data-p3d-specs]')), 'the 3D page has a "🎨 Specs" button');
  await pg().click('[data-p3d-specs]');
  ok(await fwait(() => !!document.querySelector('[data-p3s-drawer]') && !!window.__p3dSpecs), 'it opens the Specs drawer');
  /* building: 3 storeys at 14'-0" / 12'-0" / 12'-0" */
  await pg().click('[data-p3s-tab="building"]'); await sleep(300);
  let lvls = await fe(() => window.__p3dSpecs.levels());
  if (lvls.length < 3) { await pg().fill('[data-p3s-newh]', '12\'-0"'); await pg().click('[data-p3s-addlevel]'); await sleep(600); }
  lvls = await fe(() => window.__p3dSpecs.levels());
  await pg().fill('[data-p3s-lvh="' + lvls[0].id + '"]', '14\'-0"'); await pg().press('[data-p3s-lvh="' + lvls[0].id + '"]', 'Enter'); await sleep(300);
  await pg().fill('[data-p3s-lvh="' + lvls[1].id + '"]', '12\'-0"'); await pg().press('[data-p3s-lvh="' + lvls[1].id + '"]', 'Enter'); await sleep(300);
  lvls = await fe(() => window.__p3dSpecs.levels());
  ok(lvls.length === 3 && near(lvls[0].height, 14 * FT, 0.001) && near(lvls[1].elev, 14 * FT, 0.001) && near(lvls[2].elev, 26 * FT, 0.001), '3 storeys: floor-to-floor 14\'-0", 12\'-0", 12\'-0" → elevations 0\'-0", 14\'-0", 26\'-0"', lvls);
  const elevTxt = await fe(() => [...document.querySelectorAll('[data-p3s-elev]')].map(e => e.textContent));
  ok(elevTxt.join('|') === '0\'-0"|14\'-0"|26\'-0"', 'the elevations show in feet and inches', elevTxt);
  /* column grid */
  await pg().fill('[data-p3s-gx]', '3 @ 30\''); await pg().fill('[data-p3s-gz]', '25\', 25\''); await pg().check('[data-p3s-gcols]'); await pg().click('[data-p3s-mkgrid]'); await sleep(600);
  const grid = await fe(() => window.__p3dSpecs.grid());
  ok(grid.lines.map(l => l.label).sort().join() === '1,2,3,4,A,B,C' && grid.columns === 12, 'column grid A–C × 1–4 (30\'-0" × 25\'-0" bays) with 12 columns at the crossings', grid);
  const asm = await fe(() => window.__p3dSpecs.assemblies());
  ok(asm.includes('steel-stud-358-gwb') && asm.includes('cmu-8-bare') && asm.includes('exterior-steel-stud-6-brick'), 'steel stud and CMU wall assemblies (US presets) are in the wall-type list', asm);
  await pg().selectOption('[data-p3s-glzwall]', await fe(() => window.__p3dSpecs.geo().walls[0].id));
  await pg().click('[data-p3s-glz="storefront"]'); await sleep(400);
  const sf = await fe(() => window.__p3dSpecs.node(window.__p3dSpecs.geo().walls[0].id));
  ok(sf && sf.wallType === 'curtain' && sf.curtainWall && near(sf.curtainWall.columns.spacing, 5 * FT, 0.001), 'storefront preset on a wall: aluminum curtain wall, 5\'-0" max bays', sf && sf.curtainWall);
  await shot('p3dspecs_building.png');
  /* finish library: PT-1 once */
  await pg().click('[data-p3s-tab="finishes"]'); await sleep(300);
  const fill = async (o) => { for (const k of Object.keys(o)) { const sel = '[data-p3s-lf="' + k + '"]'; if (k === 'sheen') await pg().selectOption(sel, o[k]); else await pg().fill(sel, o[k]); } await pg().click('[data-p3s-addfin]'); await sleep(300); };
  await fill({ tag: 'PT-1', manufacturer: 'Democoat Paints', product: 'Proline 100', colorName: 'Cloud White', colorCode: 'DC-1001', hex: '#F2F0EB', sheen: 'Eggshell', csi: '09 91 23' });
  await fill({ tag: 'PT-2', manufacturer: 'Democoat Paints', colorName: 'Harbor Gray', colorCode: 'DC-2040', sheen: 'Eggshell' });
  let sm = await fe(() => window.__p3dSpecs.model());
  ok(sm.finishes['PT-1'] && sm.finishes['PT-1'].hex === '#f2f0eb' && sm.finishes['PT-2'] && !sm.finishes['PT-2'].hex, 'finish library: PT-1 (with a hex) and PT-2 (no hex) defined once for this model');
  ok(await fe(() => !!document.querySelector('[data-p3s-fin="PT-2"] [data-p3s-nocolor]')), 'PT-2 shows a "color not set" badge');
  /* the spec editor: PT-1 on many surfaces */
  await pg().click('[data-p3s-tab="edit"]'); await sleep(300);
  const geo = await fe(() => window.__p3dSpecs.geo());
  const kit = geo.rooms.find(r => r.name === 'Kitchen'), din = geo.rooms.find(r => r.name === 'Dining');
  doorIds = geo.openings.filter(o => o.kind === 'door').map(o => o.id);
  async function spec(el, part, o){ await pg().selectOption('[data-p3s-el]', el); await sleep(150); if (part) { await pg().selectOption('[data-p3s-part]', part); await sleep(150); } for (const k of Object.keys(o)) await pg().fill('[data-p3s-f="' + k + '"]', o[k]); await pg().click('[data-p3s-save]'); await sleep(250); }
  await spec('room:' + kit.id, 'wall', { tag: 'PT-1' });
  await spec('room:' + din.id, 'wall', { tag: 'PT-1' });
  await spec('room:' + kit.id, 'floor', { tag: 'CPT-1', manufacturer: 'Demofloor Mills', colorName: 'Slate' });
  await spec('wall:' + geo.walls[2].id, 'b', { tag: 'PT-2' });
  await spec('door:' + doorIds[0], '', { mark: '101', tag: 'PT-1' });
  sm = await fe(() => window.__p3dSpecs.model());
  ok(sm.specs['room:' + kit.id + ':wall'].tag === 'PT-1' && sm.specs['room:' + din.id + ':wall'].tag === 'PT-1' && sm.specs['door:' + doorIds[0]].mark === '101', 'PT-1 assigned to the kitchen walls, the dining walls and a door (one library entry)', Object.keys(sm.specs));
  const c1 = await fe(id => window.__p3dSpecs.color('room:' + id + ':wall'), kit.id), c2 = await fe(id => window.__p3dSpecs.color('room:' + id + ':floor'), kit.id);
  ok(c1 && c1.color === '#f2f0eb' && /^scene:mat_gcfin_pt_1$/.test(c1.ref), 'the kitchen walls are PT-1\'s colour in the 3D model (Pascal scene material, hex #f2f0eb)', c1);
  ok(c2 && c2.color === '#d6d3d1', 'the kitchen floor (CPT-1, no hex) shows the neutral swatch', c2);
  ok(await fe(() => !!document.querySelector('[data-p3s-nocolor]')), 'the spec editor shows "color not set" for it');
  await shot('p3dspecs_spec_editor.png');
  /* changing PT-1's hex once recolours every surface that uses it */
  await pg().click('[data-p3s-tab="finishes"]'); await sleep(300);
  await pg().fill('[data-p3s-hex="PT-1"]', '#EDE6D6'); await pg().press('[data-p3s-hex="PT-1"]', 'Enter'); await sleep(400);
  const c3 = await fe(id => window.__p3dSpecs.color('room:' + id + ':wall'), din.id);
  ok(c3 && c3.color === '#ede6d6', 'PT-1\'s hex changed once → the dining walls follow', c3);
  /* schedules */
  await pg().click('[data-p3s-tab="schedules"]'); await sleep(300);
  const rows = await fe(() => [...document.querySelectorAll('[data-p3s-sched="room"] [data-p3s-srow]')].map(r => [...r.children].map(td => td.textContent.trim())));
  const kr = rows.find(r => r[1] === 'Kitchen');
  ok(kr && kr[2] === 'CPT-1' && kr[4] === 'PT-1' && kr[5] === 'PT-1', 'Room Finish Schedule from the model: Kitchen CPT-1 floor, PT-1 walls', rows);
  const drows = await fe(() => [...document.querySelectorAll('[data-p3s-sched="door"] [data-p3s-srow]')].map(r => [...r.children].map(td => td.textContent.trim())));
  ok(drows.length === 2 && drows[0][0] === '101' && drows[0][2] === '3\'-0" x 7\'-0"', 'Door Schedule: 2 doors, mark 101 first, size 3\'-0" x 7\'-0"', drows);
  ok(await fe(() => !!document.querySelector('[data-p3s-sched="window"]') && !!document.querySelector('[data-p3s-print]') && !!document.querySelector('[data-p3s-csv="room"]')), 'Window Schedule too; Print / save as PDF and CSV buttons');
  const dl = await Promise.all([pg().waitForEvent('download', { timeout: 10000 }).catch(() => null), pg().click('[data-p3s-csv="room"]')]);
  const csvTxt = dl[0] ? fs.readFileSync(await dl[0].path(), 'utf8') : '';
  ok(/^No\.,Room,Floor/.test(csvTxt) && /Kitchen,CPT-1/.test(csvTxt), 'CSV export downloads the room finish schedule', csvTxt.slice(0, 160));
  await shot('p3dspecs_finish_schedule.png');
  /* quantities → estimate */
  await pg().click('[data-p3s-tab="qty"]'); await sleep(300);
  const ql = await fe(() => window.__p3dSpecs.quantities());
  ok(ql.lines.some(l => l.key === 'wall:PT-1' && l.unit === 'SF' && l.qty > 0) && ql.lines.some(l => l.group === 'Doors') && ql.lines.some(l => l.key === 'floor:CPT-1'), 'quantities: wall SF per finish, floor SF, door counts', ql.lines.map(l => [l.desc, l.qty, l.unit]));
  await pg().click('[data-p3s-send]');
  ok(await savedNow(), 'Send to estimate: saved with the scene');
  const scn = JSON.parse(cur('P1').scene);
  ok(scn.gcSpecs && scn.gcSpecs.handoff && scn.gcSpecs.handoff.lines.length === ql.lines.length && !/"(price|cost|unitPrice)"\s*:/.test(cur('P1').scene), 'the handoff (quantities + units, no prices) is in the saved scene', scn.gcSpecs && scn.gcSpecs.handoff);
  ok(!/\$\s?\d/.test(await fe(() => document.body.innerText)), 'no prices anywhere on the 3D page');
} catch (e) { ok(false, 'specs section ran without throwing', String(e && e.stack || e).slice(0, 900)); }

/* ---------------- spec reading → review → apply */
try {
  await pg().click('[data-p3s-tab="read"]'); await sleep(300);
  await pg().click('[data-p3s-run]');
  ok(await fwait(() => (window.__p3dSpecs.review() || {}).proposals && !window.__p3dSpecs.ui().busy, null, 60000), 'Read specs: the proposals come back for review (nothing applied yet)');
  const rv = await fe(() => window.__p3dSpecs.review());
  const props = await fe(() => [...document.querySelectorAll('[data-p3s-prop]')].map(e => ({ id: e.getAttribute('data-p3s-prop'), conf: e.getAttribute('data-conf'), txt: e.innerText })));
  ok(props.length >= 6 && props.some(p => p.conf === 'stated' && /🔵/.test(p.txt)) && props.some(p => p.conf === 'derived' && /🟡/.test(p.txt)), 'each proposal shows 🔵 stated / 🟡 derived', props.map(p => p.conf));
  ok(props.some(p => /Demo plans\.pdf/.test(p.txt) && /A-601/.test(p.txt) && /p\.?\s?2/.test(p.txt)) && props.some(p => /Demo spec book\.pdf/.test(p.txt)), 'sources shown: file, sheet, page and the line text (the uploaded plan set and the bid job\'s spec book)');
  const flags = await fe(() => [...document.querySelectorAll('[data-p3s-flag]')].map(e => e.getAttribute('data-p3s-flag') + ': ' + e.innerText));
  ok(flags.some(f => /^conflict/.test(f) && /PT-2/.test(f) && /DC-2040/.test(f) && /DC-2050/.test(f)) && flags.some(f => /^unmatched/.test(f) && /STORAGE/.test(f)), 'conflicts (PT-2 DC-2040 vs DC-2050) and unmatched rows (104 STORAGE) are flagged', flags);
  await shot('p3dspecs_review.png');
  const before = await fe(() => JSON.stringify(window.__p3dSpecs.model().specs));
  const kitId = await fe(() => window.__p3dSpecs.geo().rooms.find(r => r.name === 'Kitchen').id);
  await pg().click('[data-p3s-apply="room:' + kitId + '"]'); await sleep(400);
  let sm = await fe(() => window.__p3dSpecs.model());
  ok(sm.specs['room:' + kitId + ':floor'].tag === 'LVT-1' && sm.specs['room:' + kitId + ':wallE'].tag === 'PT-2' && sm.specs['room:' + kitId + ':ceiling'].tag === 'ACT-1', 'apply one: the kitchen gets LVT-1 floor, PT-2 east wall, ACT-1 ceiling from schedule row 101');
  await pg().click('[data-p3s-skip="finish:PT-4"]').catch(() => {}); await sleep(200);
  await pg().click('[data-p3s-applyall]'); await sleep(600);
  sm = await fe(() => window.__p3dSpecs.model());
  ok(sm.finishes['PT-3'] && sm.finishes['PT-3'].hex === '#6b4f2a' && sm.finishes['RB-1'] && sm.finishes['PT-1'].colorCode === 'DC-1001' && !sm.finishes['PT-4'], 'apply all: PT-3 (hex from the spec book), RB-1 …; the skipped PT-4 is not applied', Object.keys(sm.finishes));
  ok(sm.finishes['PT-2'].colorCode === 'DC-2040', 'the conflicting PT-2 colour is left as staff typed it (not changed by the reading)');
  const d101 = sm.specs['door:' + doorIds[0]];
  ok(d101 && d101.type === 'A' && d101.material === 'HM' && d101.hardware === 'HW-1' && d101.tag === 'PT-3', 'door 101 gets type A, HM, PT-3, HW-1 from the door schedule', d101);
  const cE = await fe(() => window.__p3dSpecs.faceColor('Kitchen', 'E'));
  ok(cE && cE.color === '#d6d3d1' && cE.tag === 'PT-2', 'the 3D colours follow: the kitchen\'s east wall is PT-2 (no hex → neutral)', cE);
  const cD = await fe(id => window.__p3dSpecs.color('door:' + id), doorIds[0]);
  ok(cD && cD.color === '#6b4f2a', 'door 101 shows PT-3\'s bronze (#6b4f2a) in 3D', cD);
  await pg().click('[data-p3s-undo]'); await sleep(400);
  const afterUndo = await fe(() => window.__p3dSpecs.model());
  ok(!afterUndo.finishes['PT-3'] && afterUndo.specs['room:' + kitId + ':floor'].tag === 'LVT-1', 'undo takes back the last "apply all" (one step)');
  await pg().click('[data-p3s-undo]'); await sleep(400);
  ok(await fe(b => JSON.stringify(window.__p3dSpecs.model().specs) === b, before), 'undo again takes back "apply one" — back to what staff had');
  await pg().click('[data-p3s-applyall]'); await sleep(600);
  await idle();
} catch (e) { ok(false, 'spec reading section ran without throwing', String(e && e.stack || e).slice(0, 900)); }

/* ---------------- save, reload: everything back; pictures through 10-minute signed links */
try {
  await fe(async () => { const req = indexedDB.open('keyval-store'); await new Promise(r => { req.onsuccess = r; req.onerror = r; }); const db = req.result; if (!db) return; const tx = db.transaction('keyval', 'readwrite'); const st = tx.objectStore('keyval'); const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); }); keys.filter(k => /^asset_data:gs/.test(k)).forEach(k => st.delete(k)); await new Promise(r => { tx.oncomplete = r; }); });
  const n0 = FN.filter(f => f.op === 'planUrls').length;
  await pg().reload({ waitUntil: 'domcontentloaded' });
  const back = await fwait(() => window.__p3d && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text) && window.__p3dLayers && window.__p3dSpecs, null, 180000);
  const lm = back && await fe(() => window.__p3dLayers.model()), sm = back && await fe(() => window.__p3dSpecs.model());
  ok(lm && lm.sheets.length === 3 && lm.sheets.some(s => s.scaleSet) && sm && sm.finishes['PT-3'] && sm.specs['door:' + doorIds[0]], 'after a reload: 3 sheets (scale kept), the finish library and the specs are back');
  ok(FN.filter(f => f.op === 'planUrls').length > n0 && FN.filter(f => f.op === 'planUrls').slice(-1)[0].paths.length === 3, 'the pictures came back through signed links (planUrls, 10 minutes) — this browser had none left');
  const okPics = await fe(async () => { const ids = window.__p3dLayers.model().sheets.map(s => s.id); const req = indexedDB.open('keyval-store'); await new Promise(r => { req.onsuccess = r; }); const st = req.result.transaction('keyval').objectStore('keyval'); const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); }); return ids.every(id => keys.includes('asset_data:' + id)); });
  ok(okPics, 'every sheet picture is back in this browser\'s store');
  const cK = await fe(() => window.__p3dSpecs.faceColor('Kitchen', 'N'));
  ok(cK && cK.tag === 'PT-1' && /^#/.test(cK.color), 'the 3D colours are still there after the reload', cK);
  const errs = A.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
  ok(!errs.length, 'no page errors', A.p3dErrs);
  const bad = A.hosts.filter(h => h.p3d && !/^(data|blob):$/.test(h.scheme) && h.host !== 'app.local' && h.host !== H.SBH);
  ok(!bad.length, 'the 3D page asked no host but our own and Supabase (pdf.js and its worker come from our own site)', bad.slice(0, 8));
} catch (e) { ok(false, 'reload section ran without throwing', String(e && e.stack || e).slice(0, 900)); }

/* ---------------- the CRM: "🎨 Finishes → estimate" */
try {
  await pg().goto('http://app.local/', { waitUntil: 'domcontentloaded' });
  await H.waitFor(A, () => !!(window._crm && (window._crm.users || []).length >= 3 && typeof window._setView === 'function'), null, 90000);
  await sleep(3000);
  await A.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
  const b = await H.waitFor(A, () => { const x = document.querySelector('.mws-pbh [data-p3ds-pull]'); return x ? x.textContent.trim() : null; }, null, 30000);
  ok(b === '🎨 Finishes → estimate', 'PlanBuilder shows "🎨 Finishes → estimate" for the PM', b);
  await A.ev(() => { document.querySelectorAll('#_dailyDig,#_gcHelpWelcome').forEach(o => o.remove()); });
  await H.mclick(pg(), '.mws-pbmore > summary'); /* patch PBSIMPLE */ await H.mclick(pg(), '.mws-pbh [data-p3ds-pull]');
  const note = await H.waitFor(A, () => { const n = window._gcP3DS && window._gcP3DS.lastNote(); return n && /finish lines/.test(n) ? n : null; }, null, 30000);
  ok(!!note, 'the CRM says how many finish lines went into the estimate', note || await A.ev(() => window._gcP3DS && window._gcP3DS.lastNote()));
  const est = await A.ev(async () => { const PB = window._gcPBEST; const L2 = (window._crm && window._crm.estimates) || []; let e = L2.find(x => x && /^est_p3ds_P1$/.test(x.id)); if (!e && PB && PB._newestEst) e = await PB._newestEst('est_p3ds_P1'); return e ? { pid: e.pid, lines: (e.lines || []).map(l => ({ desc: l.desc, qty: l.qty, unit: l.unit, cost: l.cost, notes: l.notes, cat: l.cat, key: l.p3ds && l.p3ds.key })) } : null; });
  const hl = JSON.parse(cur('P1').scene).gcSpecs.handoff.lines;
  ok(est && est.pid === 'P1' && est.lines.length === hl.length && hl.every(h2 => est.lines.some(l => l.key === h2.key && l.qty === h2.qty && l.unit === 'per ' + h2.unit)), 'the job\'s estimate has the finish lines with the model\'s quantity and unit', est);
  ok(est && est.lines.every(l => l.cost === 0 && /price needed/.test(l.notes)), 'no prices came from the model ("price needed" — this made-up Rate Book has none)');
} catch (e) { ok(false, 'CRM section ran without throwing', String(e && e.stack || e).slice(0, 900)); }
await A.close();

/* ================================================================ E. an older scene opens fine */
console.log('== E. an older scene (no layers, no specs) still opens');
{
  const old = cur('P1') ? JSON.parse(cur('P1').scene) : null;
  if (old) { delete old.gcLayers; delete old.gcSpecs; Object.keys(old.nodes).forEach(k => { if (old.nodes[k].type === 'guide') { delete old.nodes[k]; } }); Object.values(old.nodes).forEach(n => { if (Array.isArray(n.children)) n.children = n.children.filter(c => old.nodes[c]); }); old.materials = {}; await STORE.put('jobs/P2/current.json', { v: 1, id: 'P2', name: 'Demo Old Model', rev: 3, at: '2026-12-17T20:00:00.000Z', by: mail('u-pm'), editedAt: '2026-12-17T20:00:00.000Z', scene: JSON.stringify(old), history: [] }); }
  const B = await H.computer('pm2', { build: repo, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await wire(B);
  try {
    ok(await H.signIn(B, mail('u-pm'), 20000), 'signed in');
    await B.page().goto('http://app.local/pascal3d/?id=P2&name=Demo%20Old%20Model', { waitUntil: 'domcontentloaded' });
    const st = await H.waitFor(B, () => (window.__p3d && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text) && window.__p3dLayers && window.__p3dSpecs) ? { l: window.__p3dLayers.model(), s: window.__p3dSpecs.model() } : null, null, 180000);
    ok(st && st.l.sheets.length === 0 && Object.keys(st.s.finishes).length === 0 && Object.keys(st.s.specs).length === 0, 'the older scene opens with empty layers and empty specs');
    await B.page().click('[data-p3d-specs]');
    ok(!!(await H.waitFor(B, () => !!document.querySelector('[data-p3s-drawer]'), null, 10000)), 'its Specs drawer opens');
    const errs = B.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
    ok(!errs.length, 'no page errors on the older scene', B.p3dErrs);
    ok(cur('P2').rev === 3, 'opening an older scene does not rewrite it');
  } catch (e) { ok(false, 'section E ran without throwing', String(e && e.stack || e).slice(0, 600)); }
  await B.close();
}
done();
