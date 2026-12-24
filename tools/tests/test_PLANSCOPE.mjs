// test_PLANSCOPE.mjs [worktree] — patch PLANSCOPE (phase 1: plans → trade scopes → bid site, coverage, bid-due alerts, auto estimate draft).
// Offline: a small MADE-UP plan + spec PDF (pdf-lib from vendor/), the REAL _lib/planscope.js / planscope-io.js / planscope.js with every
// outside call replaced in _D (rows in memory, ai.ask() mocked, texts / notices recorded — nothing is sent). Made-up people, subs and numbers.
//   S. scopes per trade with sources; 🔵 stated / 🟡 derived / blank; an AI number not in the text is dropped; no prices / labor anywhere
//   G. draft → publish gating (nothing in tradeScopes before publish; the sub view never sees the draft or the 🏠 mark); self-perform still posted
//   R. ⚙ scope rules applied on top; staff edits keep a number only with a source
//   C. coverage counts (invited / viewed / bids / low / high / checklist, 0 bids red)
//   A. alert content (❌ ⚠ 📉 📈 📋 🔁 + 🟡 / estimate on the 2-day one) — to the estimator (else Owner 1), once, held through quiet hours
//   D. auto estimate draft roll-up (low compliant bid, picks, ours / takeoff contract, no bid $0), Ready for review 3 days before, the schedule row
//   P. prime / sub / insurance; General conditions (2 months × super + 3 items + 10 %; needs rate; residential none)
//   E. the Estimate builder's auto-estimate: unmatched lines have no price, exclusions only quoted from the input; no model name in new code
// Usage: node tools/tests/test_PLANSCOPE.mjs [worktree]
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.example.test';
globalThis.fetch = async (u) => { throw new Error('no network in this test: ' + u); };
const PDFLib = require(path.join(BUILD, 'vendor/pdf-lib-1.17.1.min.js'));
const P = require(path.join(FN, '_lib/planscope.js')), IO = require(path.join(FN, '_lib/planscope-io.js')), F = require(path.join(FN, 'planscope.js'));

/* ── the fixture: 4 plan sheets + 2 spec pages (made up) ── */
async function pdfOf(pages){
  const doc = await PDFLib.PDFDocument.create(), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  for (const lines of pages) { const pg = doc.addPage([792, 612]); let y = 580; for (const l of lines) { pg.drawText(l, { x: 30, y, size: 9, font }); y -= 12; } }
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}
const PLANS = await pdfOf([
  ['SAMPLE MEDICAL OFFICE RENOVATION', 'SHEET INDEX', 'A-001 LIFE SAFETY PLAN', 'A-101 FLOOR PLAN', 'A-501 SCHEDULES', 'P-101 PLUMBING PLAN', 'GENERAL NOTES', 'PAINT BY OWNER', 'SHEET A-001'],
  ['FLOOR PLAN', 'PROVIDE 5/8 TYPE X GYPSUM BOARD AT RATED CORRIDOR WALLS', 'LEVEL 5 FINISH AT LOBBY FEATURE WALL', 'SHEET A-101'],
  ['DOOR SCHEDULE', 'MARK SIZE TYPE FRAME', '101 3070 A HM', '102 3070 A HM', '103 3070 B HM', '104 3070 B HM', '105 6070 C HM', '', 'ROOM FINISH SCHEDULE', 'NO. ROOM NAME FLOOR BASE WALL CEILING', '101 EXAM LVT RB PT ACT', '102 EXAM LVT RB PT ACT', '103 OFFICE CPT RB PT ACT', '', 'SHEET A-501'],
  ['PLUMBING FIXTURE SCHEDULE', 'TAG FIXTURE QTY', 'WC-1 WATER CLOSET 4', 'LAV-1 LAVATORY 3', 'SK-1 SINK 2', '', 'SHEET P-101']]);
const SPECS = await pdfOf([['TABLE OF CONTENTS', '09 29 00 GYPSUM BOARD', '09 91 23 INTERIOR PAINTING', '22 40 00 PLUMBING FIXTURES'], ['SECTION 09 29 00 - GYPSUM BOARD', 'PART 1 GENERAL', 'FIRESTOPPING AT MEP PENETRATIONS BY OTHERS']]);
fs.mkdirSync(path.join(BUILD, 'tools/tests/fixtures'), { recursive: true });
fs.writeFileSync(path.join(BUILD, 'tools/tests/fixtures/planscope_plans.pdf'), PLANS); fs.writeFileSync(path.join(BUILD, 'tools/tests/fixtures/planscope_specs.pdf'), SPECS);

/* ── the world in memory ── */
let T = Date.parse('2027-01-18T10:00:00-06:00');
const ROWS = {}, KV = {}, NOTICES = [], TEXTS = [], ASKED = [], SCHED = [];
const key = (c, id) => c + '/' + id;
const JOB = { id: 'job_demo1', title: 'Sample Medical Office Renovation', status: 'open', visibility: 'private', bidDueDate: '2027-01-21', bidDueTime: '14:00', ourDue: '2027-01-25', ourDueTime: '14:00',
  projectType: 'Commercial', grayCoRole: 'gc', duration: '60 days', estimatorId: 'st_est', tradesSought: 'Drywall, Paint, Plumbing — new construction', tradeScopes: [], addenda: [{ num: 1, publishedAt: '2027-01-12T15:00:00Z', title: 'Addendum 1' }], log: [] };
ROWS[key('jobs', JOB.id)] = JSON.parse(JSON.stringify(JOB));
ROWS[key('plans', JOB.id)] = { items: [{ name: 'Sample plans.pdf', type: 'application/pdf', fileRef: 'staff/p/plans.pdf', category: 'Plans', current: true }, { name: 'Sample specs.pdf', type: 'application/pdf', fileRef: 'staff/p/specs.pdf', category: 'Specs', current: true }] };
const FILES = { 'staff/p/plans.pdf': PLANS, 'staff/p/specs.pdf': SPECS };
let BIDS = [];
const PEOPLE = { users: [{ id: 'u1', name: 'Demo Owner One', email: 'owner1@example.test', role: 'Admin' }, { id: 'u2', name: 'Demo Estimator', email: 'est@example.test', role: 'Estimator' }, { id: 'u3', name: 'Demo Super', email: 'super@example.test', role: 'Superintendent', annualSalary: 84000 }], laborRates: [] };
const IX = { byEmail: { 'owner1@example.test': { email: 'owner1@example.test', name: 'Demo Owner One' }, 'est@example.test': { email: 'est@example.test', name: 'Demo Estimator' } }, byId: { st_est: 'est@example.test' }, byName: {}, byUid: {}, uid: { 'est@example.test': 'u2', 'owner1@example.test': 'u1' } };
let QUIET = false, AIOUT = null;
Object.assign(IO._D, {
  now: () => T,
  getRow: async (c, id) => ROWS[key(c, id)] ? { data: JSON.parse(JSON.stringify(ROWS[key(c, id)])) } : null,
  putRow: async (c, id, data) => { ROWS[key(c, id)] = JSON.parse(JSON.stringify(data)); },
  listRows: async () => Object.keys(ROWS).filter(k => k.startsWith('jobs/')).map(k => ({ data: JSON.parse(JSON.stringify(ROWS[k])) })),
  eq: (a, b) => a + '=' + b,
  jobRow: async id => ROWS[key('jobs', id)] ? JSON.parse(JSON.stringify(ROWS[key('jobs', id)])) : null,
  saveJob: async job => { ROWS[key('jobs', job.id)] = JSON.parse(JSON.stringify(job)); },
  plansOf: async id => (ROWS[key('plans', id)] || {}).items || [],
  fileBytes: async ref => FILES[ref] || null,
  scanText: async () => '',
  aiReady: () => true,
  ask: async o => { ASKED.push(o); return { ok: true, out: AIOUT } },
  subBids: async () => JSON.parse(JSON.stringify(BIDS)),
  audience: async () => [{ email: 'a@sub.test', how: 'invited', trades: ['Drywall'], userId: 'su1' }, { email: 'b@sub.test', how: 'invited', trades: ['Drywall'], userId: 'su2' }, { email: 'c@sub.test', how: 'invited', trades: ['Paint'], userId: 'su3' }, { email: 'd@sub.test', how: 'invited', trades: ['Plumbing — new construction'], userId: 'su4' }],
  activity: async () => [{ userId: 'su1', kind: 'view' }, { userId: 'su3', kind: 'view' }],
  people: async () => PEOPLE, kvRead: async () => ({ users: PEOPLE.users, laborRates: PEOPLE.laborRates, leads: [] }),
  kvCas: async (k, f) => { const v = f(KV[k]); if (v !== undefined) KV[k] = JSON.parse(JSON.stringify(v)); return { ok: true }; },
  index: async () => IX, post: async m => { NOTICES.push(m); return true; },
  owners: async () => ({ owner1: 'owner1@example.test', owner2: '' }),
  text: async (e, body) => { TEXTS.push({ e, body, held: QUIET }); return { sent: 1, held: QUIET }; },
  schedUpd: async mut => { const m = mut(SCHED.slice()); if (m) { SCHED.length = 0; m.list.forEach(x => SCHED.push(x)); } return { ok: true }; },
  takeoff: async () => null
});
F._t.D.whoIs = async ev => { const r = (ev.headers || {}).authorization || ''; return r === 'Bearer est' ? { ok: true, email: 'est@example.test', name: 'Demo Estimator', estimator: true } : r === 'Bearer pm' ? { ok: true, email: 'pm@example.test', name: 'Demo PM' } : { ok: false, code: 401, error: 'Please sign in.' }; };
F._t.D.handOff = async () => false;   /* no background in the test: the build runs inline */
const call = async (who, method, body, qs) => JSON.parse((await F.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + who, origin: 'https://crm.example.test' }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' })).body);

/* ════ S. the reading ════ */
console.log('S. plans → scopes per trade');
const txt = require(path.join(FN, '_lib/pdftext.js')).text(PLANS);
ok('S0 the fixture PDF has words (pdftext) and 4 pages', /DOOR SCHEDULE/.test(txt) && txt.split('\f').length === 4, txt.slice(0, 200));
AIOUT = { trades: [
  { trade: 'Drywall', inclusions: [{ text: '5/8 Type X gypsum board at rated corridor walls', ref: 'A-101' }, { text: 'Level 5 finish at lobby feature wall — $4,500 allowance', ref: 'A-101' }, { text: 'Labor rate $55 per hour', ref: 'A-101' }],
    exclusions: [{ text: 'Firestopping at MEP penetrations by others', ref: '09 29 00' }], refs: [{ ref: '09 29 00', what: 'Gypsum board' }],
    counts: [{ item: 'Rated corridor walls', qty: 220, unit: 'LF', source: 'A-101', basis: 'stated', quote: 'about 220 LF of corridor' }, { item: 'Doors to wrap', qty: 5, unit: 'openings', source: 'A-501 door schedule', basis: 'derived', quote: 'counted 5 marks in the door schedule' }],
    checklist: ['Level 5 at lobby feature wall', 'Rated corridor walls per A-001'] },
  { trade: 'Paint', exclusions: [{ text: 'Paint by owner', ref: 'A-001' }], counts: [{ item: 'Coats', qty: 2, basis: 'stated', quote: 'two coats', source: '09 91 23' }] },
  { trade: 'Plumbing — new construction', inclusions: [{ text: 'Fixtures per plumbing fixture schedule', ref: 'P-101' }], counts: [{ item: 'Water closets', qty: 4, unit: 'each', source: 'P-101 plumbing fixture schedule', basis: 'stated', quote: 'WC-1 WATER CLOSET 4' }] }] };
await IO.saveSettings({ admin: true, email: 'owner1@example.test' }, { selfPerform: ['Drywall', 'Paint'], rules: { Drywall: { include: ['Patch walls at demo areas, ready for paint'], exclude: ['Ceiling grid by others'], checklist: ['Lift / scaffold included'] } } });
let r = await call('est', 'POST', { op: 'build', jobId: JOB.id });
let ps = ROWS[key('planscope', JOB.id)];
ok('S1 build ran (inline) → status draft, both files read as text, 6 pages, ONE AI call (3-chunk cap, 60k chars)', r.ok && ps.status === 'draft' && ps.run.pages === 6 && ps.run.aiCalls === 1 && ps.run.files.every(f => f.read === 'text'), ps.run);
ok('S1b the AI call carries no model name (ai.js picks it) and the tool plan_scopes', ASKED.length === 1 && !('model' in ASKED[0]) && ASKED[0].tool.name === 'plan_scopes' && /NEVER write a price/.test(ASKED[0].content[0].text));
const dw = ps.drafts.find(d => d.trade === 'Drywall'), pt = ps.drafts.find(d => d.trade === 'Paint'), pl = ps.drafts.find(d => /Plumbing/.test(d.trade)), dr = ps.drafts.find(d => d.trade === 'Doors & hardware');
ok('S2 trades from the master list: Drywall, Paint, Plumbing — new construction, Doors & hardware (door schedule), Flooring / Acoustic ceilings (finish schedule)', dw && pt && pl && dr && ps.drafts.some(d => d.trade === 'Flooring') && ps.drafts.some(d => d.trade === 'Acoustic ceilings'), ps.drafts.map(d => d.trade));
ok('S3 sheet index + sheet numbers + spec sections read by rules', ps.index.length >= 4 && ps.sheets.some(x => x.no === 'A-501') && ps.sections.some(x => x.code === '09 29 00'), { i: ps.index, s: ps.sections });
const doorCount = dr && dr.counts.find(c => c.item === 'Doors');
ok('S4 🔵 Doors: 5 stated, source "A-501 door schedule" (rules)', doorCount && doorCount.qty === 5 && doorCount.conf === 'stated' && doorCount.source === 'A-501 door schedule', dr && dr.counts);
const fx = pl.counts.find(c => /total/.test(c.item)), wc = pl.counts.find(c => c.item === 'Water closets');
ok('S5 🟡 plumbing fixtures total 9 = sum of the QTY column (derived); 🔵 water closets 4 (AI, quote found in the text)', fx && fx.qty === 9 && fx.conf === 'derived' && wc && wc.qty === 4 && wc.conf === 'stated', pl.counts);
const rated = dw.counts.find(c => /corridor/i.test(c.item)), coats = pt.counts.find(c => c.item === 'Coats');
ok('S6 an AI number whose quote is NOT in the documents → no number, blank confidence (never a guess)', rated && rated.qty === null && rated.conf === '' && coats && coats.qty === null, { rated, coats });
ok('S7 inclusions / exclusions carry their sheet & spec refs', dw.inclusions.some(x => /Type X/.test(x.text) && x.ref === 'A-101') && dw.exclusions.some(x => /Firestopping/.test(x.text) && x.ref === '09 29 00'));
const allTxt = JSON.stringify(ps.drafts);
ok('S8 no price and no labor anywhere in the drafts ($4,500 allowance line / labor rate line dropped)', !/\$|per hour|labor rate|allowance/i.test(allTxt) && !dw.inclusions.some(x => /Level 5.*\$/.test(x.text)), dw.inclusions);
ok('S9 bid checklist per trade (base + trade + stated counts + the AI\'s)', dr.checklist.some(c => /Covers all 5 doors/.test(c.text)) && dw.checklist.some(c => /Level of finish/.test(c.text)) && dw.checklist.some(c => /Level 5 at lobby/.test(c.text)));

/* ════ R. rules + edits ════ */
console.log('R. ⚙ scope rules, staff edits');
ok('R1 ⚙ Drywall rules applied on top: include / exclude / checklist lines (marked rule)', dw.inclusions.some(x => x.rule && /Patch walls/.test(x.text)) && dw.exclusions.some(x => x.rule && /Ceiling grid/.test(x.text)) && dw.checklist.some(x => x.rule && /scaffold/.test(x.text)));
ok('R2 🏠 Drywall and Paint marked self-perform (staff only), Plumbing not', dw.selfPerform === true && pt.selfPerform === true && pl.selfPerform === false);
const ed = JSON.parse(JSON.stringify(ps.drafts)); const edw = ed.find(d => d.trade === 'Drywall');
edw.counts.push({ item: 'Sheets of board', qty: 300 }); edw.counts.push({ item: 'Openings to wrap', qty: 5, source: 'A-501 door schedule' }); edw.inclusions.push({ text: 'Unit price $2.10 per SF' });
r = await call('est', 'POST', { op: 'save', jobId: JOB.id, drafts: ed });
const sdw = r.drafts.find(d => d.trade === 'Drywall');
ok('R3 staff edit: a number with no source is dropped, one with a source kept 🔵; a priced line never saved', sdw.counts.find(c => c.item === 'Sheets of board').qty === null && sdw.counts.find(c => c.item === 'Openings to wrap').qty === 5 && !sdw.inclusions.some(x => /\$|price/i.test(x.text)), sdw.counts);

/* ════ G. draft → publish ════ */
console.log('G. draft → publish');
ok('G1 before publish: the job\'s tradeScopes are empty (nothing reaches a sub)', arr0(ROWS[key('jobs', JOB.id)].tradeScopes).length === 0);
function arr0(v){ return Array.isArray(v) ? v : []; }
r = await call('pm', 'POST', { op: 'publish', jobId: JOB.id });
ok('G2 a PM (not an estimating role) cannot publish', !!r.error && arr0(ROWS[key('jobs', JOB.id)].tradeScopes).length === 0, r);
r = await call('est', 'POST', { op: 'publish', jobId: JOB.id });
const job2 = ROWS[key('jobs', JOB.id)], tsD = job2.tradeScopes.find(x => x.trade === 'Drywall');
ok('G3 publish → tradeScopes mode claude for every trade, Drywall (self-perform) STILL posted to subs', r.ok && job2.tradeScopes.length === ps.drafts.length && tsD && tsD.mode === 'claude' && /INCLUDES:/.test(tsD.scope), job2.tradeScopes.map(x => x.trade));
ok('G4 the published text: refs, counts with source, checklist — no 🏠 mark, no price, no "self-perform"', /A-501 door schedule/.test(job2.tradeScopes.find(x => x.trade === 'Doors & hardware').scope) && /YOUR BID MUST COVER/.test(tsD.scope) && !/self|🏠|\$|price/i.test(job2.tradeScopes.map(x => x.scope).join('\n')));
let SPV = null; try { const SPm = require(path.join(FN, 'subportal.js')); SPV = SPm._test && SPm._test.subJobView ? SPm._test.subJobView : null; } catch (e) {}
const subSrc = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
ok('G5 the sub view keeps only id / trade / scope / files / closed of a trade scope; the planscope collection is not a key a sub can load', /pick\(ts, \['id', 'trade', 'scope', 'files', 'closed'\]\)/.test(subSrc) && /throw Fail\(400, 'Unknown record: ' \+ key\)/.test(subSrc) && !/'planscope'/.test(subSrc.match(/const COLLECTIONS = \[[^\]]*\]/)[0]));
ok('G6 tradesSought gained the new trades; the log says it', /Doors & hardware/.test(job2.tradesSought) && job2.log.some(l => /published to the bid site/.test(l.what)));

/* ════ C. coverage ════ */
console.log('C. coverage');
BIDS = [
  { source: 'portal', id: 'b1', trade: 'Drywall', company: 'Sample Drywall LLC', amount: 44900, at: '2027-01-15T10:00:00Z', read: { status: 'read', inclusions: ['5/8 Type X gypsum board at rated corridor walls', 'Level 5 finish at lobby feature wall', 'Level of finish 4 typical', 'Fire-rated assemblies per the drawings', 'Lift and scaffold included', 'Patch walls at demo areas'], exclusions: [] } },
  { source: 'portal', id: 'b2', trade: 'Drywall', company: 'Sample Walls Co', amount: 29000, at: '2027-01-16T10:00:00Z', read: { status: 'read', inclusions: ['Gypsum board partitions'], exclusions: ['Level 5 finish', 'Rated walls'] } },
  { source: 'portal', id: 'b5', trade: 'Drywall', company: 'Sample Board Inc', amount: 47000, at: '2027-01-16T11:00:00Z', read: { status: 'read', inclusions: ['5/8 Type X gypsum board at rated corridor walls', 'Level 5 finish at lobby feature wall', 'Lift and scaffold'], exclusions: [] } },
  { source: 'email', id: 'b3', trade: 'Plumbing — new construction', company: 'Sample Plumbing LLC', amount: 38400, at: '2027-01-10T10:00:00Z', read: { status: 'read', inclusions: ['Fixtures per plumbing fixture schedule'], lines: [{ desc: 'Water closets', qty: 3, unit: 'ea', amount: null }] } },
  { source: 'portal', id: 'b4', trade: 'Paint', company: 'Sample Painting', amount: 10950, at: '2027-01-16T09:00:00Z', read: { status: 'read', inclusions: ['Number of coats per the finish schedule'] } },
  { source: 'portal', id: 'b6', trade: 'Paint', company: 'Sample Coatings', amount: 19500, at: '2027-01-16T09:30:00Z', read: { status: 'read', inclusions: ['Number of coats per the finish schedule'] } }];
let v = await call('est', 'GET', null, { job: JOB.id });
const cD = v.coverage.find(x => x.trade === 'Drywall'), cDoor = v.coverage.find(x => x.trade === 'Doors & hardware');
ok('C1 Drywall: invited 2, viewed 1, bids 3, low $29,000, high $47,000, checklist coverage of the best bid', cD.invited === 2 && cD.viewed === 1 && cD.bids === 3 && cD.low === 29000 && cD.high === 47000 && cD.checklist.total > 0 && cD.checklist.company === 'Sample Drywall LLC', cD);
ok('C2 Doors & hardware: 0 bids → red', cDoor.bids === 0 && cDoor.red === true);
let vpm = await call('pm', 'GET', null, { job: JOB.id });
ok('C3 a PM sees the counts but no sub prices (low / high blank, no bids list, no auto draft)', vpm.coverage.find(x => x.trade === 'Drywall').low === null && vpm.bids.length === 0 && vpm.autoDraft === null && vpm.coverage.find(x => x.trade === 'Drywall').bids === 3);
ok('C4 not signed in → 401', (await F.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { job: JOB.id } })).statusCode === 401);

/* ════ A. alerts ════ */
console.log('A. alerts');
const Fl = v.flags;
ok('A1 ❌ no bids: Doors & hardware, Flooring, Acoustic ceilings', ['Doors & hardware', 'Flooring', 'Acoustic ceilings'].every(t => Fl.none.indexOf(t) > -1), Fl.none);
ok('A2 ⚠ only one bid: Plumbing', Fl.one.some(x => /Plumbing/.test(x.trade)));
ok('A3 📉 Sample Walls Co 29,000 far below the others (> 25 %) · 📉 Sample Plumbing lists 3 water closets, P-101 states 4', Fl.low.some(x => x.company === 'Sample Walls Co' && x.pct >= 25) && Fl.low.some(x => x.count && x.has === 3 && x.stated === 4), Fl.low);
ok('A4 📈 Sample Coatings 19,500 far above the other paint bid (> 40 %)', Fl.high.some(x => x.company === 'Sample Coatings' && x.pct >= 40), Fl.high);
ok('A5 📋 Sample Walls Co: scope gaps vs the checklist + its exclusion of our Level 5 inclusion', Fl.gap.some(x => x.company === 'Sample Walls Co' && x.hits.length && x.gaps.length), Fl.gap);
ok('A6 🔁 Sample Plumbing bid before addendum #1', Fl.addendum.some(x => x.company === 'Sample Plumbing LLC' && x.num === 1));
ok('A7 the 2-day alert adds the estimate status and the 🟡 items', /🧮 Estimate/.test(v.preview.ourdue2d.notice) && /🟡 Check/.test(v.preview.ourdue2d.notice) && !/🧮/.test(v.preview.subdue.notice));
ok('A8 the text is ≤ 300 characters and links the review', v.preview.subdue.text.length <= 300 && /#bidreview=job_demo1/.test(v.preview.subdue.text), v.preview.subdue.text);
T = Date.parse('2027-01-21T21:00:00-06:00');   /* sub due passed (2 PM) — 9 PM: quiet hours */
QUIET = true;
let sw = await IO.sweep({ leads: [] });
ok('A9 sub due passed → ONE alert to the job\'s estimator (by the job\'s estimator field), 🔔 notice + text held for 7 AM (quiet hours)', sw.alerts === 1 && NOTICES.length === 1 && NOTICES[0].notify[0].e === 'est@example.test' && TEXTS.length === 1 && TEXTS[0].held === true && /❌ No bids/.test(NOTICES[0].text), sw);
sw = await IO.sweep({ leads: [] });
ok('A10 the next run sends nothing more (once per job per alert)', sw.alerts === 0 && NOTICES.length === 1 && TEXTS.length === 1);
ok('A11 never a sub / customer: every notice and text went to staff', NOTICES.concat(TEXTS).every(x => /example\.test/.test(JSON.stringify(x)) && !/sub\.test/.test(JSON.stringify(x.notify || x.e))));

/* ════ D. auto estimate draft ════ */
console.log('D. auto estimate draft');
let ad = v.autoDraft;
const rD = ad.rows.find(x => x.trade === 'Drywall'), rP = ad.rows.find(x => /Plumbing/.test(x.trade)), rDo = ad.rows.find(x => x.trade === 'Doors & hardware'), rPa = ad.rows.find(x => x.trade === 'Paint');
ok('D1 Drywall (self-perform, our takeoff absent): the low bid WITH no scope gaps (Sample Drywall LLC 44,900), not the gappy 29,000; ours "takeoff needed"', rD.source === 'sub' && rD.sub.company === 'Sample Drywall LLC' && rD.cost === 44900 && rD.ours.status === 'takeoff needed', rD);
ok('D2 Doors & hardware: "No bid — $0, needs pricing"', rDo.source === 'none' && rDo.cost === 0 && /No bid — \$0, needs pricing/.test(rDo.status));
ok('D3 Plumbing: the only bid 38,400', rP.cost === 38400);
await call('est', 'POST', { op: 'pick', jobId: JOB.id, trade: 'Paint', choice: 'ours' });
await call('est', 'POST', { op: 'pick', jobId: JOB.id, trade: 'Paint', ours: 12600 });
IO._D.takeoff = async () => ({ at: '2027-01-17', trades: { Drywall: { total: 48200, approved: { by: 'Demo Estimator', at: '2027-01-17' } }, Paint: { total: 11000, approved: null } } });
v = await call('est', 'GET', null, { job: JOB.id }); ad = v.autoDraft;
ok('D4 Use ours on Paint with our typed price 12,600 → in the draft; the pick is kept', ad.rows.find(x => x.trade === 'Paint').source === 'ours' && ad.rows.find(x => x.trade === 'Paint').cost === 12600);
ok('D5 phase 2 takeoff APPROVED for Drywall → ours = 48,200 and (self-perform, ours priced) the default becomes ours', ad.rows.find(x => x.trade === 'Drywall').source === 'ours' && ad.rows.find(x => x.trade === 'Drywall').cost === 48200, ad.rows.find(x => x.trade === 'Drywall'));
IO._D.takeoff = async () => ({ trades: { Drywall: { total: 48200, approved: null } } });
v = await call('est', 'GET', null, { job: JOB.id });
ok('D6 a takeoff not approved → "draft — needs approval", back to the sub bid', v.autoDraft.rows.find(x => x.trade === 'Drywall').ours.status === 'draft — needs approval' && v.autoDraft.rows.find(x => x.trade === 'Drywall').source === 'sub');
ok('V1 🧊 no 3D model yet → model3d.ready false with "3D not ready — plans not read yet"', v.model3d && v.model3d.ready === false && /3D not ready — plans not read yet/.test(v.model3d.why), v.model3d);
{ const keepTk = IO._D.takeoff; IO._D.takeoff = async () => ({ trades: { Drywall: { total: 48200, approved: null } }, model3d: { at: '2027-01-18', url: '/planbuilder/?plan=pb_demo&view=3d' } });
  const v3 = await call('est', 'GET', null, { job: JOB.id }), p3 = await call('pm', 'GET', null, { job: JOB.id });
  ok('V2 phase 2 model3d on the takeoff row → ready, the PlanBuilder address passed through; a PM (not estimating staff) gets none', v3.model3d.ready === true && v3.model3d.url === '/planbuilder/?plan=pb_demo&view=3d' && p3.model3d === null, [v3.model3d, p3.model3d]);
  ok('V3 a model3d address that is not PlanBuilder / https is dropped', IO.m3dOut({ url: 'javascript:alert(1)' }).url === '' && IO.m3dOut(null).ready === false);
  IO._D.takeoff = keepTk; }
const pjs = fs.readFileSync(path.join(BUILD, 'tools/planscope.js'), 'utf8'), jsx = fs.readFileSync(path.join(BUILD, 'subportal-app/src/PlanScope.jsx'), 'utf8');
ok('T6 the CRM review and the bid-site draft card show the target / needs-approval; the rows get a target chip', /Tentative target \(3D, approved\)/.test(pjs) && /3D estimate — needs approval/.test(pjs) && /data-psc-target/.test(fs.readFileSync(path.join(BUILD, 'tools/patch_PLANSCOPE.py'), 'utf8')) && /Tentative target \(3D, approved\)/.test(jsx) && /3D estimate — needs approval/.test(jsx));
ok('V4 🧊 View 3D in the CRM bid review and the bid-site auto draft card; disabled "3D not ready" otherwise', /🧊 View 3D/.test(pjs) && /disabled title="3D not ready — plans not read yet"/.test(pjs) && /View 3D/.test(jsx) && /3D not ready — plans not read yet/.test(jsx));
ok('D7 total = the chosen costs; missing trades counted', v.autoDraft.cost === 44900 + 38400 + 12600 && v.autoDraft.missing === 3, { cost: v.autoDraft.cost, missing: v.autoDraft.missing });
BIDS.push({ source: 'portal', id: 'b7', trade: 'Doors & hardware', company: 'Sample Doors', amount: 9100, at: '2027-01-21T09:00:00Z', read: { status: 'read', inclusions: ['Frames, doors and hardware per the door schedule', 'All 5 doors'] } });
v = await call('est', 'GET', null, { job: JOB.id });
ok('D8 a bid that arrives later updates the draft (Doors & hardware 9,100)', v.autoDraft.rows.find(x => x.trade === 'Doors & hardware').cost === 9100);
T = Date.parse('2027-01-22T08:00:00-06:00');   /* 3 days before our due (Jan 25 2 PM) */
QUIET = false;
sw = await IO.sweep({ leads: [] });
ps = ROWS[key('planscope', JOB.id)];
ok('D9 3 days before our due: the auto draft refreshed and marked "Ready for review" (once)', sw.ready === 1 && ps.autoDraft.status === 'ready' && !!ps.autoDraft.readyAt, sw);
const row = SCHED.find(x => x.source === 'planscope-review');
ok('D10 📋 Review bid row on the ESTIMATOR\'s schedule on the review day (2027-01-22), linking the review; one row (stable id)', row && row.assigneeEmail === 'est@example.test' && row.date === '2027-01-22' && /📋 Review bid: Sample Medical Office Renovation — due 2027-01-25/.test(row.title) && /#bidreview=/.test(row.link) && SCHED.filter(x => x.source === 'planscope-review').length === 1, row);
await IO.sweep({ leads: [] });
ok('D11 a second run adds no second row', SCHED.filter(x => x.source === 'planscope-review').length === 1);
T = Date.parse('2027-01-23T15:00:00-06:00');
sw = await IO.sweep({ leads: [] });
ok('D12 2 days before our due → the 2-day alert once, with the estimate status (Ready for review)', sw.alerts === 1 && /READY FOR REVIEW/.test(NOTICES[NOTICES.length - 1].text), NOTICES[NOTICES.length - 1].text);
ROWS[key('jobs', JOB.id)].estimatorId = ''; ROWS[key('jobs', 'job_demo2')] = Object.assign(JSON.parse(JSON.stringify(JOB)), { id: 'job_demo2', estimatorId: '', ourDue: '2027-01-30' });
T = Date.parse('2027-01-27T09:00:00-06:00');
await IO.sweep({ leads: [] });
ok('D13 no estimator on the job → Owner 1\'s schedule', SCHED.some(x => x.bidJobId === 'job_demo2' && x.assigneeEmail === 'owner1@example.test'));
/* T. phase 2's 3D tentative target (targetEstimate on gc_autotakeoff_<job>) */
const TKK = 'gc_autotakeoff_' + JOB.id, keepTk2 = IO._D.takeoff;
IO._D.takeoff = async id => KV['gc_autotakeoff_' + id] ? JSON.parse(JSON.stringify(KV['gc_autotakeoff_' + id])) : null;
v = await call('est', 'GET', null, { job: JOB.id });
ok('T1 no 3D record → no target (nothing shown)', v.target === null);
KV[TKK] = { trades: {}, targetEstimate: { total: 151000, at: '2027-01-19', source: '3d', gate: 2 } };
v = await call('est', 'GET', null, { job: JOB.id });
ok('T2 a 3D estimate NOT approved → "3D estimate — needs approval", no number', v.target && v.target.approved === false && v.target.total === null && /needs approval/.test(v.target.label), v.target);
let tg = await call('est', 'GET', null, { targets: JOB.id + ',job_nope' });
ok('T2b the lead / job rows batch: unapproved → no number; a job without a 3D record → absent', tg.targets[JOB.id] && tg.targets[JOB.id].total === null && !('job_nope' in tg.targets), tg);
KV[TKK].targetEstimate = { total: 151000, approvedBy: 'Demo Estimator', at: '2027-01-19', source: '3d', gate: 2 };
v = await call('est', 'GET', null, { job: JOB.id }); vpm = await call('pm', 'GET', null, { job: JOB.id }); tg = await call('est', 'GET', null, { targets: JOB.id });
ok('T3 approved → "Tentative target (3D, approved)" $151,000, the working estimate (not superseded); rows batch shows it', v.target.approved && v.target.total === 151000 && v.target.working === true && !v.target.superseded && /Tentative target \(3D, approved\)/.test(v.target.label) && tg.targets[JOB.id].total === 151000, v.target);
ok('T4 a PM sees the label but not the number', vpm.target && vpm.target.approved && vpm.target.total === null);
r = await call('est', 'POST', { op: 'adopt', jobId: JOB.id, estId: 'est_123', estName: 'Sample estimate' });
v = await call('est', 'GET', null, { job: JOB.id });
ok('T5 Adopt as my estimate → the target is superseded (on the review and on the 3D record)', v.target.superseded === true && v.target.working === false && KV[TKK].targetEstimate.superseded === true && KV[TKK].targetEstimate.supersededEst === 'Sample estimate' && ROWS[key('planscope', JOB.id)].autoDraft.targetSuperseded.total === 151000, [v.target, KV[TKK].targetEstimate]);
IO._D.takeoff = keepTk2;
const r2 = await call('est', 'POST', { op: 'adopt', jobId: JOB.id, estId: 'est_456' });
ok('D14 adopt records the real estimate; a second adopt is refused (never overwrites)', r.ok && /Already adopted/.test(r2.error) && ROWS[key('planscope', JOB.id)].autoDraft.adoptedEstId === 'est_123');

/* ════ P. prime / sub / insurance, General conditions ════ */
console.log('P. prime / sub / insurance · General conditions');
const set = await IO.settings();
const gcItems = { gc: { cushionPct: 10, cushionOn: 'gc', items: [{ name: 'Dumpsters', basis: 'month', price: 650 }, { name: 'Portable toilet', basis: 'month', price: 150 }, { name: 'Final clean', basis: 'lump', price: 1200 }] } };
let g = P.generalConditions({ projectType: 'Commercial', duration: '2 months' }, { superEmail: 'super@example.test', superMonthly: 7000 }, gcItems, PEOPLE, 100000, 'prime');   // patch OWNERANS: the super $ / month is filled in (never Team pay)
ok('P1 GC: 2 months × super (filled in: $7,000 / mo) + dumpsters 2 × 650 + toilet 2 × 150 + final clean 1,200 + 10 % of the GC items', g.on && g.lines[0].amount === 14000 && g.items === 14000 + 1300 + 300 + 1200 && g.cushion.amount === 1680 && g.total === 18480 && g.cushion.label === '10% of the GC items', g);
g = P.generalConditions({ projectType: 'Commercial', duration: '' }, {}, gcItems, { users: [], laborRates: [] }, 0, 'prime');
ok('P2 no super $ / month → "needs a price" (patch OWNERANS); no duration → "needs duration"; never invented (not in the total)', g.lines[0].needs === 'needs a price' && g.lines[0].amount === null && g.needs.some(x => /needs a price/.test(x)) && g.duration.months === null, g.lines[0]);
ok('P2b patch OWNERANS: the assigned super\'s Team pay is NOT pulled — blank stays "needs a price"', (x => x.lines[0].price === null && x.lines[0].needs === 'needs a price')(P.generalConditions({ projectType: 'Commercial', duration: '2 months' }, { superEmail: 'super@example.test' }, gcItems, PEOPLE, 0, 'prime')));
g = P.generalConditions({ projectType: 'Residential remodel' }, {}, gcItems, PEOPLE, 0, 'prime');
ok('P3 residential → no GC section (unless the toggle turns it on)', g.on === false && P.generalConditions({ projectType: 'Residential remodel', duration: '1 month' }, { on: true }, gcItems, PEOPLE, 0, 'prime').on === true);
ok('P4 GrayCo as a SUB → no GC section; the draft says no markup (no overhead / profit)', P.generalConditions({ projectType: 'Commercial' }, {}, gcItems, PEOPLE, 0, 'sub').on === false);
ROWS[key('jobs', 'job_sub')] = Object.assign(JSON.parse(JSON.stringify(JOB)), { id: 'job_sub', grayCoRole: 'sub', ourDue: '2027-03-01' });
let vs = await call('est', 'GET', null, { job: 'job_sub' });
ok('P5 a sub-role job: autoDraft.markup false, role sub, GC off — the bid is just by trade', vs.autoDraft.markup === false && vs.role === 'sub' && vs.gc.on === false && vs.autoDraft.view === 'trade', { m: vs.autoDraft.markup, role: vs.role, gc: vs.gc });
ROWS[key('jobs', 'job_prime')] = Object.assign(JSON.parse(JSON.stringify(JOB)), { id: 'job_prime', grayCoRole: 'gc', ourDue: '2027-03-01' });
let vp = await call('est', 'GET', null, { job: 'job_prime' });
ok('P6 unknown role (no lead) → ESTFIX6 rule D: GC off + one "Are we the prime?" ask, markup on, roleUnknown chip', vp.autoDraft.markup === true && vp.gc.on === false && vp.gc.ask === true && vp.autoDraft.roleUnknown === true, vp.gc);
ROWS[key('jobs', 'job_ins')] = Object.assign(JSON.parse(JSON.stringify(JOB)), { id: 'job_ins', projectType: 'Insurance restoration', ourDue: '2027-03-01' });
let vi = await call('est', 'GET', null, { job: 'job_ins' });
ok('P7 insurance → no auto estimate draft: "Estimated in Xactimate" with a link', vi.autoDraft.skip === 'xactimate' && vi.autoDraft.rows.length === 0 && /#insurance/.test(vi.autoDraft.link) && vi.gc.on === false);
const pL = { id: 'L1', bidRole: 'sub', name: 'Lead' };
ok('P8 the server role mirrors PRIMESUB: a lead stamped sub → sub; a manual prime → prime', P.roleOf({}, pL) === 'sub' && P.roleOf({}, { bidRoleManual: true, bidRole: 'prime' }) === 'prime');

/* ════ E. the Estimate builder's auto-estimate ════ */
console.log('E. 🤖 auto-estimate: no invented prices');
const input = 'Hang and finish 5/8 Type X drywall, 4,000 SF. Install 12 hollow metal doors. Paint excluded - by owner.';
const book = [{ desc: '5/8 Type X drywall hang & finish', cost: 2.1, unit: 'per SF', cat: 'Drywall', type: 'labor' }];
const cl = F._t.aeClean({ lines: [{ desc: 'Drywall hang & finish', book: 1, qty: 4000 }, { desc: 'Hollow metal doors', book: null, qty: 12, cost: 450 }, { desc: 'Cleanup', book: 7 }],
  exclusions: [{ text: 'Paint', quote: 'Paint excluded - by owner' }, { text: 'Permits', quote: 'permits are excluded' }] }, book, input);
ok('E1 a line matched to the Rate Book takes the book cost; an unmatched line (even one the AI priced) → $0 "price needed"; a bad book number → price needed', cl.lines[0].cost === 2.1 && cl.lines[0].qty === 4000 && cl.lines[1].cost === 0 && cl.lines[1].priceNeeded && /price needed/.test(cl.lines[1].desc) && cl.lines[2].priceNeeded, cl.lines);
ok('E2 exclusions only when quoted from the input ("Permits" invented → dropped)', cl.exclusions.length === 1 && cl.exclusions[0] === 'Paint', cl.exclusions);
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'), tag = '<script id="gc-patch-planscope">', i0 = html.indexOf(tag);
const block = i0 > -1 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok('E3 index.html: the patch block replaces runClaudeAutoEstimate (server op autoest), no model name in it, no alert / confirm / prompt', !!block && /window\.runClaudeAutoEstimate\s*=/.test(block) && /op: 'autoest'/.test(block) && !/claude-(opus|sonnet|haiku)/.test(block) && !/\b(alert|confirm|prompt)\s*\(/.test(block));
const newCode = ['_lib/planscope.js', '_lib/planscope-io.js', 'planscope.js'].map(f => fs.readFileSync(path.join(FN, f), 'utf8')).join('\n') + block;
ok('E4 no model name hard-coded in the new server code', !/claude-(opus|sonnet|haiku)-\d/.test(newCode));
ok('E5 no navy colour in the new UI', !/#1a2e45|#0b1f3a|#1e3a5f|#0a1f44|navy/i.test(block + fs.readFileSync(path.join(BUILD, 'subportal-app/src/PlanScope.jsx'), 'utf8')));

const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
