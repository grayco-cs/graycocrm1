// test_SPECMATS_fn.mjs [worktree] — patch SPECMATS (owner 12/15: "We should automatically give all subs the materials or specced materials if
// notified in notes of the project" · "If we havnt put a scope in at the least show them materials for their trade").
// Offline: the REAL _lib/specmats.js, _lib/planscope-io.js (every outside call replaced in _D), subportal.js subJobView. Made-up job, subs, text.
//   X. rules: spec PART 2 (manufacturers / basis of design / product lines), sheet notes + finish schedule rows, each with its source
//   V. AI lines: kept only when their words are in the documents; an invented brand / model / "no substitutions" is dropped
//   Q. no quantities, no prices anywhere a sub can see
//   E. staff ✕ hide / ✎ edit win over a re-read; an unsure-trade line stays staff-only until staff give it a trade
//   S. the sub's copy: only their trades; supplier / no trade → all; never the staff fields; no scope → materials in its place
//   B. the plan read stores + pushes job.specMats (no Publish); an automatic re-read keeps the drafts; addendum marks; specAuto gating
//   K. the ⬇ Scopes download (scope-pack): under the trade's scope, or "Materials for <trade>"
//   U. wiring: subportal save keeps the server's copy, portal-access allow-list, portal-app + bid site add-on, the CRM block = tools source
// Usage: node tools/tests/test_SPECMATS_fn.mjs [worktree]
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const FN = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CRM_URL: 'https://crm.example.test' });
globalThis.fetch = async (u) => { throw new Error('no network in this test: ' + u); };
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const SM = require(path.join(FN, '_lib/specmats.js'));
const IO = require(path.join(FN, '_lib/planscope-io.js'));
const SP = require(path.join(FN, 'subportal.js'));
const subJobView = SP._hub.subJobView;

const SPEC = `SECTION 09 29 00 - GYPSUM BOARD
PART 1 - GENERAL
1.1 SUMMARY
A. Section includes interior gypsum board.
PART 2 - PRODUCTS
2.1 GYPSUM BOARD
A. Manufacturers: Subject to compliance with requirements, provide products by one of the following:
1. USG Corporation.
2. National Gypsum Company.
3. CertainTeed Corporation.
B. Basis-of-Design Product: USG Sheetrock Brand Firecode X Panels.
C. Gypsum Board, Type X: ASTM C 1396, 5/8 inch thick, 1,200 SF total.
D. Joint Compound: ASTM C 475, all-purpose. Unit price $12.00 per bucket.
PART 3 - EXECUTION
3.1 INSTALLATION
A. Install per GA-216.
SECTION 09 91 23 - INTERIOR PAINTING
PART 2 - PRODUCTS
A. Manufacturers: Sherwin-Williams Company, Benjamin Moore. No substitutions.
B. Interior Latex, Eggshell: SW ProMar 200 Zero VOC, color SW 7006 Extra White.
PART 3 - EXECUTION
A. Apply two coats.`;
const SHEET = `GENERAL NOTES
1. ALL DIMENSIONS ARE TO FACE OF STUD.
2. PROVIDE TOILET ACCESSORIES BY BOBRICK OR EQUAL, 12 EA.
3. PROVIDE 1/2" CEMENT BOARD BEHIND ALL TILE, DUROCK OR EQUAL.
FINISH SCHEDULE
CPT-1 CARPET TILE MOHAWK GROUP DESIGN MEDLEY II COLOR 959
PT-1 PAINT SHERWIN WILLIAMS SW 7006 EXTRA WHITE EGGSHELL
SHEET A-501`;
const FILES0 = [{ name: 'Project Manual.pdf', pages: [SPEC] }, { name: 'A-501.pdf', pages: [SHEET] }];
const CORPUS = SPEC + '\n' + SHEET;

/* ════ X. rules ════ */
console.log('X. the rules read the documents');
const RL = SM.ruleRead(FILES0, { 'A-501.pdf#1': { no: 'A-501' } });
const find = (rx, tr) => RL.find(l => rx.test(l.item + ' ' + l.spec) && (tr === undefined || l.trade === tr));
const mf = find(/manufacturers/i, 'Drywall'), bod = find(/basis of design/i, 'Drywall'), tx = find(/Type X/, 'Drywall');
ok(mf && /USG Corporation; National Gypsum Company; CertainTeed Corporation/.test(mf.spec) && mf.ref === 'Section 09 29 00', 'X1 spec PART 2 "Manufacturers:" list → Drywall, its section as the source', mf);
ok(bod && /Firecode X/.test(bod.spec), 'X2 "Basis-of-Design Product" → a Drywall line with the product word for word', bod);
ok(tx && /ASTM C 1396, 5\/8 inch thick/.test(tx.spec), 'X3 a product line "Gypsum Board, Type X: ASTM C 1396, 5/8 inch thick" — the spec (5/8 inch, Type X) stays', tx);
const pmf = find(/Sherwin-Williams/, 'Paint');
ok(pmf && pmf.subs === 'no substitutions' && !/No substitutions/i.test(pmf.spec), 'X4 "No substitutions." in the section → the chip, not part of the names', pmf);
ok(find(/SW 7006/, 'Paint') && find(/SW 7006/, 'Paint').subs === 'no substitutions', 'X5 the section\'s "no substitutions" covers its product lines');
const cpt = find(/MOHAWK/), pt1 = find(/^PT-1/);
ok(cpt && cpt.trade === 'Flooring' && cpt.ref === 'A-501 finish schedule CPT-1', 'X6 finish schedule row CPT-1 (carpet tile) → Flooring (the tag), source sheet + schedule + mark', cpt);
ok(pt1 && pt1.trade === 'Paint' && /SHERWIN WILLIAMS SW 7006/.test(pt1.spec), 'X7 finish schedule PT-1 → Paint', pt1);
const tile = find(/CEMENT BOARD/);
ok(tile && tile.trade === 'Tile' && tile.subs === 'or equal' && tile.ref === 'A-501 note 3', 'X8 general note 3 → Tile, "or equal" chip, "A-501 note 3"', tile);
const acc = find(/TOILET ACCESSORIES/);
ok(acc && acc.trade === '' && acc.ref === 'A-501 note 2', 'X9 "TOILET ACCESSORIES BY BOBRICK" names no trade (BOBRICK is not brick work) → trade left blank (staff only)', acc);
ok(!find(/DIMENSIONS/), 'X10 a note that names no product is not a material');
ok(RL.every(l => s(l.ref)), 'X11 every line carries its source');
function s(v){ return v == null ? '' : String(v); }

/* ════ Q. no quantities, no prices ════ */
console.log('Q. quantities and prices stay out');
const RLtxt = JSON.stringify(RL);
ok(!/1,200|12 EA|\bSF\b/.test(RLtxt), 'Q1 "1,200 SF" and "12 EA" are stripped (notakeoff) — the subs do their own takeoff', RL.filter(l => /SF|EA/.test(l.spec + l.item)));
ok(!/\$|unit price|Joint Compound/i.test(RLtxt), 'Q2 a line with a price ("Unit price $12.00") is dropped whole');
ok(SM.clean('Gypsum board 5/8" Type X, 2x4 studs, R-13') === 'Gypsum board 5/8" Type X, 2x4 studs, R-13', 'Q3 specs (5/8", 2x4, R-13) are kept');

/* ════ V. AI lines verified against the text ════ */
console.log('V. the AI lines are checked against the documents');
const AI = [{ trade: 'Drywall', specMaterials: [
  { item: 'Gypsum board', spec: 'USG Sheetrock Brand Firecode X Panels', ref: 'Section 09 29 00', subs: '' },
  { item: 'Gypsum board', spec: 'Georgia-Pacific ToughRock Fireguard X', ref: 'Section 09 29 00' },           /* invented brand */
  { item: 'Shaft wall', spec: 'USG Sheetrock Model 9988 liner panels', ref: 'Section 09 29 00' },              /* invented model number */
  { item: 'Joint compound', spec: 'ASTM C 475 all-purpose, $12.00 per bucket', ref: 'Section 09 29 00' },     /* a price */
  { item: 'Gypsum board Type X', spec: 'ASTM C 1396 5/8 inch thick, 1200 SF', ref: 'Section 09 29 00', subs: 'no substitutions' },  /* a quantity + an unsupported claim */
  { item: 'Corner bead', spec: 'USG Corporation', ref: '' }] },                                               /* no source */
  { trade: 'Paint', specMaterials: [{ item: 'Interior latex', spec: 'SW ProMar 200 Zero VOC, color SW 7006 Extra White', ref: 'Section 09 91 23', subs: 'no substitutions' }] },
  { trade: 'Plumbing', specMaterials: [{ item: 'Toilet accessories', spec: 'Bobrick', ref: 'A-501 note 2', tradeSure: false }] }];
const AL = SM.fromAi(AI, CORPUS);
ok(AL.some(l => /Firecode X/.test(l.spec) && l.trade === 'Drywall' && l.by === 'ai'), 'V1 a line whose words are in the documents is kept');
ok(!AL.some(l => /ToughRock|Georgia/.test(l.spec)), 'V2 an invented manufacturer / product is dropped', AL);
ok(!AL.some(l => /9988/.test(l.spec)), 'V3 a model number that is not in the documents is dropped');
ok(!AL.some(l => /\$|bucket/.test(l.spec)), 'V4 a price → the line is dropped');
const tx2 = AL.find(l => /Type X/.test(l.item));
ok(tx2 && !/1200|SF/.test(tx2.spec) && tx2.subs === '', 'V5 its quantity is stripped and "no substitutions" (not in the Drywall text… nor anywhere for it) — kept only when the documents say it', tx2);
ok(!AL.some(l => /Corner bead/.test(l.item)), 'V6 a line with no source is dropped');
const pa = AL.find(l => l.trade === 'Paint'); ok(pa && pa.subs === 'no substitutions', 'V7 "no substitutions" kept when the documents say it');
const tp = AL.find(l => /Toilet/.test(l.item)); ok(tp && tp.trade === '', 'V8 the AI not sure of the trade (tradeSure false) → no trade (staff only)', tp);

/* ════ E. staff edits / hide win over a re-read ════ */
console.log('E. staff hide / edit');
const read1 = { at: '2027-01-10T10:00:00Z', lines: SM.merge(RL, AL, null, null) };
ok(read1.lines.filter(l => /Firecode X/.test(l.spec)).length === 1, 'E0 the rules line and the AI line for the same product are one line');
const edits = {};
edits[tx.id] = SM.cleanEdit({ hidden: true }, 'Demo Estimator', '2027-01-11T10:00:00Z');
edits[pmf.id] = SM.cleanEdit({ spec: 'Sherwin-Williams Company (basis of design) — 2,400 SF', subs: 'or equal' }, 'Demo Estimator', '2027-01-11T10:00:00Z');
edits[acc.id] = SM.cleanEdit({ trade: 'Specialties' }, 'Demo Estimator', '2027-01-11T10:00:00Z');
const read2 = { at: '2027-01-12T10:00:00Z', lines: SM.merge(SM.ruleRead(FILES0, { 'A-501.pdf#1': { no: 'A-501' } }), AL, read1, null) };
const st2 = SM.staffList(read2, edits);
ok(st2.find(l => l.id === tx.id).hidden && st2.find(l => l.id === pmf.id).spec === 'Sherwin-Williams Company (basis of design)' && st2.find(l => l.id === pmf.id).subs === 'or equal', 'E1 after a re-read the hide and the edit still apply (the same line id); an edited quantity is stripped too', st2.find(l => l.id === pmf.id));
const J2 = SM.forJob(read2, edits);
const allJ = JSON.stringify(J2);
ok(!/ASTM C 1396/.test(allJ), 'E2 a hidden line is not on the job\'s copy');
ok(J2.trades.some(g => /Specialt/.test(g.trade) && g.lines.some(l => /TOILET ACCESSORIES/.test(l.item))), 'E3 staff gave the unsure line a trade → it goes to that trade', J2.trades.map(g => g.trade));
const J1 = SM.forJob(read2, {});
ok(!JSON.stringify(J1).includes('TOILET ACCESSORIES'), 'E4 without a trade the unsure line never reaches the job\'s copy');
ok(!/"by"|"guess"|"hidden"|"edited"/.test(allJ), 'E5 the job\'s copy has no staff fields (who read / edited / hid)');

/* ════ S. the sub's copy ════ */
console.log('S. what a sub sees');
const JOBV = { id: 'jb1', title: 'Made-up Clinic', status: 'open', specMats: J1,
  tradeScopes: [{ id: 't1', trade: 'Paint', mode: 'claude', scope: 'INCLUDES:\n• Paint walls per finish schedule — 1,800 SF' }, { id: 't2', trade: 'Drywall', mode: 'manual', scope: '' }] };
const vP = subJobView(JSON.parse(JSON.stringify(JOBV)), ['Paint'], []);
ok(Array.isArray(vP.specMaterials) && vP.specMaterials.length === 1 && vP.specMaterials[0].trade === 'Paint', 'S1 a Paint sub sees only the Paint materials', vP.specMaterials && vP.specMaterials.map(g => g.trade));
ok(!('specMats' in vP), 'S2 the job\'s raw copy is never in the sub\'s view');
ok(!/Gypsum|USG|MOHAWK|CEMENT/i.test(JSON.stringify(vP.specMaterials)), 'S3 no other trade\'s materials to the Paint sub');
ok(vP.specMaterials[0].noScope === false && /Paint walls/.test((vP.tradeScopes[0] || {}).scope), 'S4 scope + materials → both (noScope false, the scope stays)', vP.specMaterials[0]);
ok(vP.specMaterials[0].lines.every(l => Object.keys(l).sort().join(',') === 'item,ref,spec,subs,upd'), 'S5 each line: item, spec, ref, subs, upd — nothing else', vP.specMaterials[0].lines[0]);
const vD = subJobView(JSON.parse(JSON.stringify(JOBV)), ['Drywall'], []);
const gD = (vD.specMaterials || [])[0];
ok(gD && gD.trade === 'Drywall' && gD.noScope === true && !(vD.tradeScopes || []).some(t => t.trade === 'Drywall'), 'S6 no scope written for Drywall + materials → the materials, marked noScope (shown in the scope\'s place)', { gD, ts: vD.tradeScopes });
const vT = subJobView(JSON.parse(JSON.stringify(Object.assign({}, JOBV, { specMats: { trades: [] } }))), ['Drywall'], []);
const vT0 = subJobView(JSON.parse(JSON.stringify(Object.assign({}, JOBV, { specMats: undefined }))), ['Drywall'], []);
ok(!('specMaterials' in vT) && JSON.stringify(vT.tradeScopes) === JSON.stringify(vT0.tradeScopes), 'S7 no scope + no materials → unchanged (no specMaterials key, same trade scopes as before)');
const vX = subJobView(JSON.parse(JSON.stringify(JOBV)), ['Landscaping'], []);
ok((vX.specMaterials || []).length === J1.trades.length, 'S8 a sub whose trade matches none → every trade\'s materials (the same fallback as the scope text)', (vX.specMaterials || []).map(g => g.trade));
const vSup = SP._hub.supplierJobView ? null : null;
const vAll = subJobView(JSON.parse(JSON.stringify(JOBV)), [], []);
ok((vAll.specMaterials || []).length === J1.trades.length, 'S9 a supplier / a sub with no trade on file → every trade\'s materials (what the plans specify — no sub\'s data)');
ok(!/\b\d[\d,]*\s*(SF|EA|LF)\b|\$/.test(JSON.stringify(vAll.specMaterials)), 'S10 no quantity, no price in any sub\'s copy');
/* a sub with a job copy someone tampered with (quantities / price inside) still gets them stripped */
const vBad = subJobView({ id: 'jb2', specMats: { trades: [{ trade: 'Paint', lines: [{ item: 'Paint', spec: 'SW 7006 — 2,400 SF', ref: 'A-501', subs: 'x', upd: '<b>' }, { item: 'Primer $40 per gallon', spec: '', ref: 'A-501' }] }] } }, ['Paint'], []);
ok(vBad.specMaterials[0].lines.length === 1 && vBad.specMaterials[0].lines[0].spec === 'SW 7006' && vBad.specMaterials[0].lines[0].subs === '' && vBad.specMaterials[0].lines[0].upd === '', 'S11 the sub\'s copy is cleaned again on the way out (quantity, price line, odd values)', vBad.specMaterials);

/* ════ B. the plan read → stored → on the job by itself ════ */
console.log('B. the plan read and the automatic delivery');
const ROWS = {}, KV = {}, ASKED = [], HAND = [];
const key = (c, id) => c + '/' + id;
let T = Date.parse('2027-01-18T10:00:00-06:00');
const JOB = { id: 'job_sm1', title: 'Made-up Clinic Fit-out', status: 'open', bidDueDate: '2027-02-21', tradesSought: 'Drywall, Paint', tradeScopes: [], addenda: [], plans: [{ name: 'Project Manual.pdf' }, { name: 'A-501.pdf' }], updatedAt: '2027-01-17T10:00:00Z' };
ROWS[key('jobs', JOB.id)] = JSON.parse(JSON.stringify(JOB));
ROWS[key('plans', JOB.id)] = { items: [{ name: 'Project Manual.pdf', type: 'application/pdf', fileRef: 'staff/p/spec.pdf', category: 'Specs', size: 100 }, { name: 'A-501.pdf', type: 'application/pdf', fileRef: 'staff/p/a501.pdf', category: 'Plans', size: 200 }] };
const FILES = { 'staff/p/spec.pdf': SPEC, 'staff/p/a501.pdf': SHEET, 'staff/p/add1.pdf': 'ADDENDUM 1\nSHEET A-502\nGENERAL NOTES\n1. PROVIDE TOILET PARTITIONS, SCRANTON PRODUCTS HINY HIDERS OR APPROVED EQUAL.\n2. RESTROOM WALL TILE: DALTILE KEYSTONES, COLOR D617 NO SUBSTITUTIONS.' };
let AIOUT = { trades: AI };
Object.assign(IO._D, {
  now: () => T,
  getRow: async (c, id) => ROWS[key(c, id)] ? { data: JSON.parse(JSON.stringify(ROWS[key(c, id)])) } : null,
  putRow: async (c, id, data) => { ROWS[key(c, id)] = JSON.parse(JSON.stringify(data)); },
  listRows: async () => Object.keys(ROWS).filter(k => k.startsWith('jobs/')).map(k => ({ data: JSON.parse(JSON.stringify(ROWS[k])) })),
  eq: (a, b) => a + '=' + b,
  jobRow: async id => ROWS[key('jobs', id)] ? JSON.parse(JSON.stringify(ROWS[key('jobs', id)])) : null,
  saveJob: async job => { job.updatedAt = new Date(T).toISOString(); ROWS[key('jobs', job.id)] = JSON.parse(JSON.stringify(job)); },
  plansOf: async id => (ROWS[key('plans', id)] || {}).items || [],
  fileBytes: async ref => FILES[ref] ? Buffer.from(FILES[ref]) : null,
  pdfText: buf => buf.toString('utf8'),
  scanText: async () => '',
  aiReady: () => true,
  ask: async o => { ASKED.push(o); return { ok: true, out: JSON.parse(JSON.stringify(AIOUT)) }; },
  kvRead: async ks => { const o = {}; ks.forEach(k => { o[k] = KV[k]; }); return o; },
  kvCas: async (k, f) => { const v = f(KV[k]); if (v !== undefined) KV[k] = JSON.parse(JSON.stringify(v)); return { ok: true }; },
  handOff: async o => { HAND.push(o); return true; },
  takeoff: async () => null
});
let r = await IO.build(JOB.id, { by: 'Demo Estimator' });
let ps = ROWS[key('planscope', JOB.id)], job = ROWS[key('jobs', JOB.id)];
ok(r.ok && ps.status === 'draft' && arr(ps.specMats && ps.specMats.lines).length >= 8, 'B1 the plan read stores the specified materials on the planscope row (staff)', r);
ok(ASKED.length === 1 && /specMaterials/.test(JSON.stringify(ASKED[0].tool)) && /NEVER a quantity/.test(ASKED[0].content[0].text) && !('model' in ASKED[0]), 'B2 the same single AI call asks for them (no extra call, no model name)');
ok(job.specMats && job.specMats.trades.some(g => g.trade === 'Paint') && job.specMats.trades.some(g => g.trade === 'Drywall'), 'B3 the job carries the subs\' copy right away — no Publish click', job.specMats && job.specMats.trades.map(g => g.trade));
ok(!arr(job.tradeScopes).length, 'B4 the draft scopes themselves still wait for Publish (only the materials go by themselves)');
ok(ps.planSig && ps.specRun && ps.specRun.lines === ps.specMats.lines.length, 'B5 the read remembers the plan set it covered (planSig)');
ok(!JSON.stringify(job.specMats).includes('ToughRock') && !JSON.stringify(job.specMats).includes('TOILET ACCESSORIES'), 'B6 the invented AI line never lands; the unsure-trade line stays off the job');
/* the sub sees it through the real view */
const vB = subJobView(JSON.parse(JSON.stringify(job)), ['Paint'], []);
ok(vB.specMaterials && vB.specMaterials[0].trade === 'Paint' && vB.specMaterials[0].noScope === true, 'B7 a Paint sub\'s job view: Paint materials, in the scope\'s place (no scope published)', vB.specMaterials);
/* staff hide / edit through the endpoint function → the job copy follows; a re-read keeps it */
const who = { email: 'est@example.test', name: 'Demo Estimator', estimator: true };
const swLine = ps.specMats.lines.find(l => l.trade === 'Paint' && /SW 7006/.test(l.spec) && /Latex/i.test(l.item));
let sv = await IO.specSave(who, { jobId: JOB.id, id: swLine.id, hidden: true });
job = ROWS[key('jobs', JOB.id)];
ok(sv.ok && sv.pushed && sv.pushed.changed && !JSON.stringify(job.specMats).includes('ProMar'), 'B8 ✕ Hide → the line leaves the job copy at once', sv.pushed);
const mohawk = ps.specMats.lines.find(l => /MOHAWK/.test(l.spec));
await IO.specSave(who, { jobId: JOB.id, id: mohawk.id, spec: 'MOHAWK GROUP DESIGN MEDLEY II COLOR 959 (or Shaw equal)' });
r = await IO.build(JOB.id, { by: 'Demo Estimator' });
job = ROWS[key('jobs', JOB.id)]; ps = ROWS[key('planscope', JOB.id)];
ok(!JSON.stringify(job.specMats).includes('ProMar') && JSON.stringify(job.specMats).includes('(or Shaw equal)'), 'B9 a re-read: the hidden line stays hidden, the edit stays (staff edit wins)');
ok(ps.specEdits && ps.specEdits[swLine.id] && ps.specEdits[swLine.id].hidden, 'B10 the edits are kept on the row across the read');
let bad = await IO.specSave(who, { jobId: JOB.id, id: 'sm_nope' });
ok(bad.code === 404, 'B11 an unknown line → 404, nothing saved');
/* staff publish their drafts; then an automatic re-read must not touch the drafts / status */
ps.drafts[0].status = 'published'; ps.status = 'published'; ps.drafts[0].editedBy = 'Demo Estimator'; ROWS[key('planscope', JOB.id)] = JSON.parse(JSON.stringify(ps));
const draftsBefore = JSON.stringify(ps.drafts);
/* addendum 1 arrives with a new sheet */
T += 3600e3;
const j3 = ROWS[key('jobs', JOB.id)]; j3.addenda = [{ num: 1, publishedAt: new Date(T).toISOString(), title: 'Addendum 1', files: [{ name: 'Addendum 1.pdf', type: 'application/pdf', fileRef: 'staff/p/add1.pdf' }] }]; j3.updatedAt = new Date(T).toISOString(); ROWS[key('jobs', JOB.id)] = j3;
T += 6 * 60e3;
let au = await IO.specAuto();
ok(au.started === 1 && HAND.length === 1 && HAND[0].type === 'planscope.build' && HAND[0].auto === true, 'B12 specAuto (the 10-minute run): the addendum changed the plan set → ONE background read, marked automatic', au);
au = await IO.specAuto();
ok(au.started === 0 && HAND.length === 1, 'B13 the next run does not start another (already looked at this version of the job)', au);
r = await IO.build(JOB.id, { by: 'Plans read (automatic)', auto: true });
ps = ROWS[key('planscope', JOB.id)]; job = ROWS[key('jobs', JOB.id)];
ok(JSON.stringify(ps.drafts) === draftsBefore && ps.status === 'published', 'B14 the automatic read leaves the drafts and their published status exactly as staff left them');
const part = job.specMats.trades.flatMap(g => g.lines).find(l => /SCRANTON/.test(l.spec));
const dal = job.specMats.trades.find(g => g.trade === 'Tile');
ok(dal && dal.lines.some(l => /DALTILE KEYSTONES/.test(l.spec) && l.subs === 'no substitutions' && l.upd === 'Addendum 1'), 'B15 the addendum\'s tile line reaches Tile, "No substitutions", "Updated by Addendum 1"', dal);
ok(!part, 'B16 "TOILET PARTITIONS" names no trade → staff list only', part);
ok(ps.specRun.auto === true && ps.autoRuns === 1, 'B17 the automatic read is counted (cap 8 per job)');
T += 10 * 60e3; const j4 = ROWS[key('jobs', JOB.id)]; j4.updatedAt = new Date(T - 6 * 60e3).toISOString(); ROWS[key('jobs', JOB.id)] = j4;
au = await IO.specAuto();
ok(au.started === 0 && au.list.some(x => x.why === 'already read'), 'B18 the job changed but its plan set did not → no read (no AI cost)', au);
/* a job read BEFORE this feature (drafts, no plan-set mark): no read on deploy — its current set becomes the mark; it refreshes on the next change */
const OLD = { id: 'job_old', title: 'Made-up Older Job', status: 'open', bidDueDate: '2027-02-21', plans: [{ name: 'Old.pdf' }], addenda: [], updatedAt: new Date(T - 3600e3).toISOString() };
ROWS[key('jobs', OLD.id)] = OLD; ROWS[key('plans', OLD.id)] = { items: [{ name: 'Old.pdf', type: 'application/pdf', fileRef: 'staff/p/old.pdf', size: 5 }] };
ROWS[key('planscope', OLD.id)] = { jobId: OLD.id, status: 'draft', finishedAt: '2027-01-02T10:00:00Z', drafts: [{ id: 'd1', trade: 'Paint' }] };
const NEVER = { id: 'job_never', title: 'Made-up New Job', status: 'open', bidDueDate: '2027-02-21', plans: [{ name: 'New.pdf' }], addenda: [], updatedAt: new Date(T - 3600e3).toISOString() };
ROWS[key('jobs', NEVER.id)] = NEVER; ROWS[key('plans', NEVER.id)] = { items: [{ name: 'New.pdf', type: 'application/pdf', fileRef: 'staff/p/new.pdf', size: 7 }] };
const h0 = HAND.length; au = await IO.specAuto();
ok(HAND.slice(h0).map(x => x.jobId).join() === 'job_never' && ROWS[key('planscope', OLD.id)].planSig && !ROWS[key('planscope', OLD.id)].autoRuns, 'B18b on deploy: only the bidding job never read gets a read; a job read before just gets its plan-set mark', au);
ROWS[key('plans', OLD.id)].items.push({ name: 'Old rev.pdf', type: 'application/pdf', fileRef: 'staff/p/old2.pdf', size: 9 }); OLD.updatedAt = new Date(T - 600e3).toISOString(); ROWS[key('jobs', OLD.id)] = OLD;
au = await IO.specAuto();
ok(HAND.slice(h0).some(x => x.jobId === 'job_old'), 'B18c …and its next plan change starts the read', au);
await IO.saveSettings({ admin: true, email: 'owner1@example.test' }, { specAuto: false });
au = await IO.specAuto();
ok(au.off === true, 'B19 ⚙ specAuto off → the automatic read stops');
const view = await IO.specView(JOB.id);
ok(view.ok && view.lines.some(l => l.hidden) && view.lines.some(l => l.trade === '' && /TOILET/.test(l.item)) && view.auto === false, 'B20 the staff view: every line, hidden ones marked, unsure ones listed');

/* ════ K. the ⬇ Scopes download (scope-pack) ════ */
console.log('K. the scope-pack download');
{
  const v = subJobView(JSON.parse(JSON.stringify(JOBV)), ['Paint'], []), pk = SM.packOf(v);
  const pl = pk.forTrade('Paint').map(x => x[1]).join('\n');
  ok(pk.forTrade('Paint')[0][1] === 'Specified materials' && /SW 7006/.test(pl) && /\[No substitutions\]/.test(pl) && /\(Section 09 91 23\)/.test(pl) && !pk.extra.length, 'K1 a Paint sub\'s pack: "Specified materials" under the Paint scope, with refs + chips', pl);
  const vd = subJobView(JSON.parse(JSON.stringify(JOBV)), ['Drywall'], []), pd = SM.packOf(vd);
  ok(pd.extra.length === 1 && pd.extra[0].trade === 'Materials for Drywall' && pd.extra[0].mats.some(x => /Firecode X/.test(x[1])), 'K2 no Drywall scope: a "Materials for Drywall" section', pd.extra);
  /* the real scopePack (staff look = every trade), sp_rows from memory */
  const SPJ = Object.assign({}, JOBV, { id: 'jpk', status: 'open', visibility: 'public' });
  const f0 = globalThis.fetch;
  globalThis.fetch = async (u) => { const url = new URL(String(u)); const body = url.pathname.endsWith('/sp_rows') && /jpk/.test(decodeURIComponent(url.search)) ? [{ key: 'jobs/jpk', collection: 'jobs', id: 'jpk', job_id: 'jpk', data: SPJ }] : [];
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) }; };
  let r = null, er = ''; try { r = await SP._pm.scopePack({ isAdmin: true, email: 'est@example.test' }, { jobId: 'jpk' }, {}); } catch (e) { er = e.message; }
  globalThis.fetch = f0;
  const txt = r ? r.pdfs.map(p => Buffer.from(p.pdf, 'base64').toString('latin1')).join('\n') : '';
  ok(r && r.trades.some(x => x.trade === 'Materials for Drywall' && x.materials.some(m => /Firecode X/.test(m))) && r.trades.find(x => x.trade === 'Paint').materials.some(m => /SW 7006/.test(m)), 'K3 scopePack: materials under the Paint scope + a "Materials for Drywall" section', r ? r.trades : er);
  ok(/Specified materials/.test(txt) && /Materials for Drywall/.test(txt) && /Firecode X/.test(txt) && r.pdfs.some(p => /Drywall/.test(p.label)), 'K4 in the PDFs (all-in-one + its own PDF)', r && r.pdfs.map(p => p.label));
  ok(!/1,?200|1,?800|\bSF\b|\$/.test(txt + JSON.stringify(r && r.trades)), 'K5 no quantities / prices in the download');
}

/* ════ U. wiring ════ */
console.log('U. wiring');
const SPSRC = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
ok(/if \(old && old\.specMats !== undefined\) rec\.specMats = old\.specMats; else delete rec\.specMats;/.test(SPSRC), 'U1 the bid site job save never takes specMats from a page (the server\'s copy stays)');
ok((SPSRC.match(/specmats\.js/g) || []).length === 2, 'U2 subportal.js: two small requires (the sub view, the scope-pack download)');
const PA = fs.readFileSync(path.join(FN, 'portal-access.js'), 'utf8');
ok(/specMaterials: arr\(j\.specMaterials\)/.test(PA), 'U3 portal.grayco-cs.com "Jobs to bid": the allow-listed specMaterials');
const APP = fs.readFileSync(path.join(WT, 'portal-app.js'), 'utf8');
ok(/function smAdd\(j, kids\)/.test(APP) && /'Materials for '/.test(APP) && /'Specified materials'/.test(APP), 'U4 portal-app.js renders "Specified materials" / "Materials for <trade>"');
const UI = fs.readFileSync(path.join(WT, 'specmats-ui.js'), 'utf8'), SPI = fs.readFileSync(path.join(WT, 'subportal/index.html'), 'utf8');
ok(/<script src="\/specmats-ui\.js"><\/script>/.test(SPI) && /bids\.grayco-cs\.com\/specmats-ui\.js/.test(fs.readFileSync(path.join(WT, 'netlify.toml'), 'utf8')), 'U5 the bid site loads /specmats-ui.js (redirect on the bids domain too)');
const IX = fs.readFileSync(path.join(WT, 'index.html'), 'utf8'), STAFF = fs.readFileSync(path.join(WT, 'tools/specmats-staff.js'), 'utf8');
const blk = IX.split('<script id="gc-patch-specmats">\n')[1];
ok(blk && blk.split('</script>')[0] === '/* patch SPECMATS (script) */\n' + STAFF.trim() + '\n', 'U6 the CRM block is tools/specmats-staff.js word for word');
const NEW = [UI, STAFF, APP.slice(APP.indexOf('patch SPECMATS (owner 12/15)'), APP.indexOf('function bidSheet(j){')), fs.readFileSync(path.join(FN, '_lib/specmats.js'), 'utf8')].join('\n');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(NEW.replace(/window\._gc\w+/g, '')), 'U7 no alert / confirm / prompt');
ok(!/only you|other subs|never see|can see|cannot see|can't see|visible to/i.test(UI + APP.slice(APP.indexOf('patch SPECMATS (owner 12/15)'), APP.indexOf('function bidSheet(j){'))), 'U8 no portal wording about who can see what');
ok(!/claude|opus|sonnet|haiku|gpt-|gemini/i.test(NEW), 'U9 no model names in the new code');
ok(!/setInterval|setTimeout\([^)]*fetch/.test(UI + STAFF), 'U10 no browser timers hitting the cloud');
ok(!/#0b1f3a|#0f2747|#1e2a44|navy/i.test(STAFF), 'U11 no navy in the staff card');
function arr(v){ return Array.isArray(v) ? v : []; }
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' SPECMATS ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
