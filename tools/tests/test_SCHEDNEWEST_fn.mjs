// test_SCHEDNEWEST_fn.mjs [build dir] — patch SCHEDNEWEST (owner 12/16): "When I'm posting schedule documents ... it should read what
// document it is and where it's supposed to go. If it's a schedule it should edit that job's schedule to match the document ..." +
// (12/16) "Make sure key dates are marked key dates and yes if a schedule is on contract it stays but a newer revised schedule can be
// approved to supersede it but only approved. If there is a schedule not in contract but hand written it gets overturned by real
// documentation without approval as soon as document is in it overrides schedule to this document."
// Pure unit test of /schednewest-core.js. MADE-UP data only ("Center A" / "Center B", demo dates).
//   1. the document's date: "Revised 12/15/2026" / "Updated" / "as of" > a date in the name > the upload day
//   2. full schedule vs look-ahead; the schedule exhibit inside a contract; contract schedule or not
//   3. per-site matching: sibling jobs "Demo Agency - Center A/B", a Center column / section header / title word
//   4. hand rows + a document → overridden at once (no approval); a hand edit AFTER the document stays (fact) until the next document
//   5. contract rows + a revision → gated (approval), never applied by itself; approve → applied, contract mark kept; decline → nothing
//   6. key dates: start / substantial completion / inspection / "milestone" / "deadline" marked; the mark survives a newer document and a
//      hand edit; new rows added; rows missing from a newer FULL schedule marked (never removed); a look-ahead marks nothing
//   7. ↩ Undo restores the rows; history entries (old → new, file, who); an older document never beats a newer one
//   8. 🧹 Tidy: newest schedule document per job + site stays, older unsigned ones archived; a signed / contract one never
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const C = require(path.join(build, 'schednewest-core.js'));
const SS = require(path.join(build, 'netlify/functions/_lib/schedsync.js'));
const DV = require(path.join(build, 'docver-core.js'));

console.log('1. the document\'s date');
{
  ok(C.docDate('Center A Schedule\nRevised 12/15/2026\nTask Start Finish', 'Schedule.pdf', '2026-12-16T15:00:00Z').date === '2026-12-15', '"Revised 12/15/2026" printed on it');
  ok(C.docDate('Updated: December 10, 2026', 'x.pdf', '2026-12-16T15:00:00Z').date === '2026-12-10' && C.docDate('Schedule as of 2026-12-01', 'x.pdf', '2026-12-16T15:00:00Z').why === 'printed', '"Updated: December 10, 2026" / "as of 2026-12-01"');
  ok(C.docDate('Printed 12/16/2026\nRevised 12/12/2026', 'x.pdf', '2026-12-16T15:00:00Z').date === '2026-12-12', 'a "Revised" date beats a "Printed" date');
  ok(C.docDate('Task Start\nFraming 1/5/2027', 'Center A Schedule 2026-12-08.pdf', '2026-12-16T15:00:00Z').date === '2026-12-08', 'no printed date: the date in the file name');
  const u = C.docDate('Task Start\nFraming 1/5/2027', 'Center A Schedule.pdf', '2026-12-16T15:00:00Z');
  ok(u.date === '2026-12-16' && u.why === 'upload', 'nothing printed, nothing in the name: the upload day', u);
}

console.log('2. what the document is');
{
  ok(C.isFull('Center A Construction Schedule.pdf') && !C.isFull('3 Week Look Ahead.pdf') && !C.isFull('2-week lookahead.xlsx'), 'a full schedule vs a look-ahead');
  const ct = 'AGREEMENT between Owner and Contractor\nArticle 3 Contract Sum $100,000\nAppendix B - Tentative Construction Schedule\nMobilization 1/4/2027 1/8/2027\nFraming 1/11/2027 1/29/2027\nSubstantial Completion 3/31/2027';
  const sec = C.schedSection(ct);
  ok(sec && /^Appendix B - Tentative Construction Schedule/.test(sec) && !/Contract Sum/.test(sec), 'the schedule appendix inside a contract is found', sec);
  ok(C.schedSection('AGREEMENT\nContract Sum $5,000\nThe Contractor shall keep a schedule.') === '', 'a contract that only mentions a schedule: none');
  ok(C.isContractDoc({ name: 'Signed Contract - Center A.pdf', cat: 'Contracts' }) && C.isContractDoc({ name: 'Exhibit C - Construction Schedule.pdf' }) && C.isContractDoc({ name: 'Contract Center A.pdf', cat: 'Contracts', signedCopy: true }),
    'a contract schedule: a signed contract, a contract exhibit / appendix');
  ok(!C.isContractDoc({ name: 'Center A Schedule Rev 3.pdf' }) && !C.isContractDoc({ name: 'Contract Center A.pdf', cat: 'Contracts' }) && !C.isContractDoc({ name: 'Schedule of Values.pdf' }), 'a revised schedule / an unsigned contract draft: not a contract schedule');
  ok(C.isSchedName('Center A Schedule Rev 3.pdf') && !C.isSchedName('Schedule of Values.pdf') && !C.isSchedName('Payment schedule.pdf') && C.isSchedName('3 Week Look Ahead.pdf'), 'schedule file names (never a schedule of values / payment schedule)');
}

console.log('3. per-site matching');
const PJ = [{ id: 'PA', name: 'Demo Agency - Center A', client: 'Demo Agency' }, { id: 'PB', name: 'Demo Agency - Center B', client: 'Demo Agency' }, { id: 'PX', name: 'Kitchen - Sample', client: 'Sample Homeowner' }];
{
  const sib = C.siblings(PJ[0], PJ);
  ok(sib.map(p => p.id).join() === 'PA,PB', 'sibling jobs: the same customer + the same name before the site', sib.map(p => p.id));
  ok(C.siteOfJob(PJ[0], PJ) === 'Center A' && C.siteOfJob(PJ[2], PJ) === '', 'a job\'s site: the part after " - " when it has siblings');
  const sites = C.sitesFor(PJ[0], PJ);
  ok(C.siteOf({ t: 'Framing', site: 'Ctr B' }, sites) === '' && C.siteOf({ t: 'Framing', site: 'Center B' }, sites) === 'Center B' && C.siteOf({ t: 'Framing', sec: 'CENTER A — Phase 1' }, sites) === 'Center A' && C.siteOf({ t: 'Center B roof' }, sites) === 'Center B',
    'an item\'s site: its Center column, its section header, a word in its title');
  ok(C.norm('1.2  Rough-In Plumbing:') === C.norm('rough in plumbing') && C.norm('Framing') !== C.norm('Framing inspection'), 'task titles match without numbering / punctuation / case');
  const items = [{ t: 'Framing', s: '2027-01-11', site: 'Center A' }, { t: 'Framing', s: '2027-01-18', site: 'Center B' }, { t: 'Roofing', s: '2027-02-01' }];
  const r = C.route(items, PJ[0], PJ);
  ok(r.PA.length === 2 && r.PB.length === 1 && r.PB[0].s === '2027-01-18' && r.PA.some(x => x.t === 'Roofing'), 'a Center B row in a file posted on Center A goes to the Center B job; a row with no site stays', r);
}

console.log('3b. sibling jobs named site first ("<Center> - <Base>") or only by the client');
{
  const HS = [{ id: 'H1', name: 'Brinkley - CDI', client: 'Head Start' }, { id: 'H2', name: 'Des Arc - CDI', client: 'Head Start' }, { id: 'H3', name: 'Clarendon - CDI', client: 'Head Start' },
    { id: 'H4', name: 'Kitchen - CDI', client: 'Other Client' }, { id: 'H5', name: 'Brinkley - Roof', client: 'Head Start' }];
  const sib = C.siblings(HS[0], HS).map(p => p.id).sort();
  ok(JSON.stringify(sib) === '["H1","H2","H3"]', '"Brinkley - CDI" / "Des Arc - CDI" / "Clarendon - CDI": siblings (same client, shared "CDI"); another client\'s "… - CDI" is not', sib);
  ok(C.siteOfJob(HS[1], HS) === 'Des Arc' && JSON.stringify(C.sitesFor(HS[0], HS).sort()) === '["Brinkley","Clarendon","Des Arc"]', 'the center is the part BEFORE " - "', C.sitesFor(HS[0], HS));
  const BS = [{ id: 'B1', name: 'Head Start - Brinkley', client: 'Head Start' }, { id: 'B2', name: 'Head Start - Des Arc', client: 'Head Start' }];
  ok(C.siteOfJob(BS[0], BS) === 'Brinkley' && C.siblings(BS[1], BS).length === 2, '"<Base> - <Center>" still works');
  const r = C.route([{ t: 'Framing', s: '2027-01-11', site: 'Brinkley Head Start' }, { t: 'Framing', s: '2027-01-18', site: 'Des Arc Head Start' }, { t: 'Roofing', s: '2027-02-01', sec: 'CLARENDON' }], HS[0], HS);
  ok(r.H1.length === 1 && r.H2 && r.H2.length === 1 && r.H3 && r.H3.length === 1 && r.H2[0].site === 'Des Arc', 'a combined schedule posted on Brinkley - CDI: each center\'s rows go to its job', r);
  const CO = [{ id: 'C1', name: 'Brinkley Center Renovation', client: 'Head Start' }, { id: 'C2', name: 'Des Arc Center Renovation', client: 'Head Start' }, { id: 'C3', name: 'Brinkley Kitchen', client: 'Other Client' }];
  ok(C.siblings(CO[0], CO).length === 1, 'no shared part and no schedule sites: not grouped');
  const r2 = C.route([{ t: 'Framing', s: '2027-01-11', site: 'Brinkley' }, { t: 'Framing', s: '2027-01-18', site: 'Des Arc' }], CO[0], CO);
  ok(r2.C1.length === 1 && r2.C2 && r2.C2.length === 1 && !r2.C3 && JSON.stringify(C.siblings(CO[0], CO, ['Brinkley', 'Des Arc']).map(p => p.id)) === '["C1","C2"]', 'client alone: the job names hold the schedule\'s site names → grouped (never another client\'s job)', r2);
  const D = [{ id: 'k1', pid: 'H1', name: 'Brinkley Schedule.pdf', uploadedAt: '2026-11-01T10:00:00Z', portalShare: true }, { id: 'k2', pid: 'H1', name: 'Brinkley Schedule Rev 2.pdf', uploadedAt: '2026-12-10T10:00:00Z', portalShare: true },
    { id: 'k3', pid: 'H2', name: 'Des Arc Schedule.pdf', uploadedAt: '2026-11-01T10:00:00Z', portalShare: true }, { id: 'k4', pid: 'H2', name: 'Des Arc Schedule Rev 1.pdf', uploadedAt: '2026-12-11T10:00:00Z', portalShare: true }];
  const td = C.tidy(D, { pids: C.siblings(HS[0], HS).map(p => p.id), projects: HS });
  ok(JSON.stringify(td.archive.map(a => a.id).sort()) === '["k1","k3"]', '🧹 Tidy across "<Center> - CDI" jobs: the older paper of each center archived, the newest kept', td.archive);
}

console.log('4. hand rows + a document');
const AT1 = '2026-12-10T15:00:00.000Z', AT2 = '2026-12-16T15:00:00.000Z';
const HAND = [{ id: 'h1', pid: 'PX', title: 'Demo', date: '2027-01-04', endDateSch: '2027-01-05', by: 'Demo PM', createdAt: '2026-12-01T10:00:00Z' },
  { id: 'h2', pid: 'PX', title: 'Cabinets', date: '2027-01-20', createdAt: '2026-12-01T10:00:00Z' },
  { id: 'h3', pid: 'PX', title: 'Paint', date: '2027-02-01', createdAt: '2026-12-01T10:00:00Z' },
  { id: 'h9', pid: 'PX', title: 'Lunch with customer', date: '2027-01-06', scope: 'personal' }];
const DOC1 = { id: 'd1', pid: 'PX', name: 'Kitchen Schedule.pdf', uploadedAt: AT1, docDate: '2026-12-09' };
const IT1 = [{ t: 'Demo', s: '2027-01-06', e: '2027-01-07' }, { t: 'Cabinets', s: '2027-01-20' }, { t: 'Project start', s: '2027-01-06' }, { t: 'Final inspection', s: '2027-02-10' }, { t: 'Countertop template', s: '2027-01-25', key: true }];
let rows1, ap1;
{
  const pl = C.plan(HAND, IT1, DOC1, { pid: 'PX', hist: [] });
  ok(pl.changes.length === 1 && pl.changes[0].id === 'h1' && pl.changes[0].to.s === '2027-01-06' && pl.changes[0].to.e === '2027-01-07' && !pl.gated.length, 'a hand row the document changes: overridden at once (no approval)', pl);
  ok(pl.adds.length === 3 && pl.same === 1, 'new rows added (Project start, Final inspection, Countertop template); Cabinets the same', { adds: pl.adds.map(x => x.t), same: pl.same });
  ok(pl.missing.length === 1 && pl.missing[0].id === 'h3', 'Paint is not in this full schedule: marked, not removed (the personal row is never touched)', pl.missing);
  ok(pl.keys.sort().join('|') === 'Countertop template|Final inspection|Project start', 'key dates found: Project start, Final inspection, the row the document marks key', pl.keys);
  ap1 = C.apply(HAND, pl, DOC1, { at: AT1, by: 'Demo Office', pid: 'PX', address: '1 Demo Rd' });
  rows1 = ap1.rows;
  const h1 = rows1.find(r => r.id === 'h1');
  ok(h1.date === '2027-01-06' && h1.endDateSch === '2027-01-07' && h1.schedSrc.kind === 'document' && h1.schedSrc.file === 'Kitchen Schedule.pdf' && h1.schedSrc.docDate === '2026-12-09' && h1.schedSrc.by === 'Demo Office', 'applied: the dates + where they came from (file, document date, who)', h1);
  const ad = rows1.filter(r => r.schedSrc && r.schedSrc.added);
  ok(ad.length === 3 && ad.every(r => r.pid === 'PX' && r.fromFile === 'Kitchen Schedule.pdf' && r.type === 'work') && ad.find(r => r.title === 'Project start').keyDate === true && ad.find(r => r.title === 'Countertop template').keyDate === true && SS.isKey(ad.find(r => r.title === 'Final inspection')), 'the new rows are on the schedule; key dates marked (SCHEDSYNC reads them as key dates)', ad);
  ok(rows1.find(r => r.id === 'h3').schedMissing && rows1.find(r => r.id === 'h3').schedMissing.file === 'Kitchen Schedule.pdf' && rows1.find(r => r.id === 'h3').archived !== true, 'Paint: "Not in the latest schedule (Kitchen Schedule.pdf)" — still on the schedule');
  ok(ap1.hist.length === 4 && ap1.hist.every(h => h.how === 'document' && h.file === 'Kitchen Schedule.pdf' && h.by === 'Demo Office' && h.pid === 'PX') && ap1.hist.find(h => h.rowIds[0] === 'h1').changes[0].from === '2027-01-04' && ap1.hist.find(h => h.rowIds[0] === 'h1').changes[0].to === '2027-01-06', 'history: old → new, the file, who applied it', ap1.hist);
  /* the hand edit AFTER the document */
  const edited = rows1.map(r => r.id === 'h1' ? Object.assign({}, r, { date: '2027-01-08' }) : r);
  const hist = [{ id: 'SHx', pid: 'PX', at: '2026-12-12T10:00:00Z', kind: 'changed', how: 'manual', by: 'Demo PM', rowIds: ['h1'], changes: [{ f: 'date' }] }].concat(ap1.hist);
  const m = C.rowMeta(edited.find(r => r.id === 'h1'), hist);
  ok(m.src === 'hand' && m.handBy === 'Demo PM' && m.handAt === '2026-12-12T10:00:00Z', 'a hand edit after the document: the row\'s source is "hand" (who, when)', m);
  const DOCold = { id: 'd0', pid: 'PX', name: 'Kitchen Schedule (old copy).pdf', uploadedAt: '2026-12-11T09:00:00Z', docDate: '2026-12-11' };
  const pk = C.plan(edited, [{ t: 'Demo', s: '2027-01-02' }], DOCold, { pid: 'PX', hist });
  ok(!pk.changes.length && pk.kept.length === 1 && pk.kept[0].id === 'h1' && /kept — your hand edit on Dec 12, 2026 is newer/.test(pk.kept[0].why), 'a document posted BEFORE that hand edit: "kept — your hand edit on Dec 12, 2026 is newer"', pk.kept);
  const DOC2 = { id: 'd2', pid: 'PX', name: 'Kitchen Schedule Rev 2.pdf', uploadedAt: AT2, docDate: '2026-12-15' };
  const p2 = C.plan(edited, [{ t: 'Demo', s: '2027-01-11' }, { t: 'Project start', s: '2027-01-11' }], DOC2, { pid: 'PX', hist });
  ok(p2.changes.some(c => c.id === 'h1' && c.to.s === '2027-01-11'), 'the NEXT document overrides the hand edit again', p2.changes);
  const p3 = C.plan(rows1, [{ t: 'Demo', s: '2027-01-01' }], { id: 'd3', pid: 'PX', name: 'Kitchen Schedule.pdf', uploadedAt: AT2, docDate: '2026-12-01' }, { pid: 'PX', hist: ap1.hist });
  ok(!p3.changes.length && p3.kept.length === 1 && /newer schedule/.test(p3.kept[0].why), 'an OLDER document (dated before the one applied) never beats the newer one', p3.kept);
  const la = C.plan(rows1, [{ t: 'Demo', s: '2027-01-06', e: '2027-01-07' }, { t: 'Cabinets', s: '2027-01-21' }], { id: 'd4', pid: 'PX', name: '2 Week Look Ahead.pdf', uploadedAt: AT2, docDate: '2026-12-16' }, { pid: 'PX', hist: ap1.hist });
  ok(la.missing.length === 0 && la.changes.length === 1, 'a look-ahead updates its rows but marks nothing missing', la);
}

console.log('5. contract rows + a revision');
{
  const CT = { id: 'c1', pid: 'PA', name: 'Signed Contract - Center A.pdf', cat: 'Contracts', signedCopy: true, uploadedAt: '2026-11-20T15:00:00Z', docDate: '2026-11-20', contract: true };
  const items = [{ t: 'Mobilization', s: '2027-01-04', e: '2027-01-08' }, { t: 'Framing', s: '2027-01-11', e: '2027-01-29' }, { t: 'Substantial Completion', s: '2027-03-31' }];
  const pc = C.plan([], items, CT, { pid: 'PA', hist: [] });
  const ac = C.apply([], pc, CT, { at: '2026-11-20T15:00:00Z', by: 'Demo Admin', pid: 'PA' });
  ok(ac.rows.length === 3 && ac.rows.every(r => r.schedSrc.contract === true) && ac.rows.find(r => r.title === 'Substantial Completion').keyDate === true, 'the contract schedule: its rows are the schedule of record (contract), Substantial Completion a key date', ac.rows);
  const REV = { id: 'r1', pid: 'PA', name: 'Center A Schedule Revised.pdf', uploadedAt: AT2, docDate: '2026-12-15' };
  const handHist = [{ id: 'SHk', pid: 'PA', at: '2026-12-01T10:00:00Z', kind: 'changed', how: 'manual', by: 'Demo PM', rowIds: [ac.rows.find(r => r.title === 'Substantial Completion').id], changes: [{ f: 'title' }] }];
  const pr = C.plan(ac.rows, [{ t: 'Mobilization', s: '2027-01-04', e: '2027-01-08' }, { t: 'Framing', s: '2027-01-18', e: '2027-02-05' }, { t: 'Substantial Completion', s: '2027-04-09' }, { t: 'Owner walk-through deadline', s: '2027-04-12' }], REV, { pid: 'PA', hist: handHist });
  ok(pr.gated.length === 2 && !pr.changes.length && pr.gated.every(g => g.contract) && pr.gated.find(g => /Framing/.test(g.title)).from.s === '2027-01-11' && pr.gated.find(g => /Framing/.test(g.title)).to.s === '2027-01-18', 'a revision would change 2 contract dates → waiting for approval (old → new), nothing changed by itself', pr);
  ok(pr.adds.length === 1 && pr.keys.indexOf('Owner walk-through deadline') >= 0, 'a new row in the revision (a "deadline": key date)');
  const before = JSON.stringify(ac.rows);
  const ap = C.apply(ac.rows, pr, REV, { at: AT2, by: 'Demo Office', pid: 'PA' });
  ok(ap.rows.filter(r => r.schedSrc && r.schedSrc.contract && !r.schedSrc.added).every(r => JSON.stringify(ac.rows.find(o => o.id === r.id)) === JSON.stringify(r)), 'apply (no approval): the contract rows are untouched');
  ok(JSON.stringify(ac.rows) === before, '(nothing changed in place)');
  const ok1 = C.approve(ap.rows, pr.gated, REV, { at: '2026-12-16T16:00:00.000Z', by: 'Demo Admin', pid: 'PA' });
  const sc = ok1.rows.find(r => r.title === 'Substantial Completion'), fr = ok1.rows.find(r => r.title === 'Framing');
  ok(fr.date === '2027-01-18' && fr.endDateSch === '2027-02-05' && sc.date === '2027-04-09' && sc.keyDate === true && fr.schedSrc.contract === true && fr.schedSrc.file === 'Center A Schedule Revised.pdf' && fr.schedSrc.approvedBy === 'Demo Admin',
    '✅ Approve: the contract dates move, still contract rows, the key-date mark kept (the hand edit never dropped it)', { fr, sc });
  ok(ok1.hist.length === 2 && ok1.hist.every(h => h.how === 'approval' && h.by === 'Demo Admin' && /Approved revised schedule/.test(h.why)), 'history: who approved, when', ok1.hist);
  ok(ok1.undo.length === 2, '↩ Undo list for the approval too');
}

console.log('6. key dates + undo');
{
  ok(C.isKeyItem({ t: 'Substantial Completion' }) && C.isKeyItem({ t: 'Building inspection' }) && C.isKeyItem({ t: 'Owner move-in deadline' }) && C.isKeyItem({ t: 'Roof dried in', key: true }) && C.isKeyItem({ t: 'Milestone: dry in' }) && !C.isKeyItem({ t: 'Framing' }), 'key dates: completion, inspection, deadline, milestone, a row the document marks key');
  /* the key mark survives a hand edit + a newer document */
  const r0 = rows1.find(r => r.title === 'Project start');
  const edited = rows1.map(r => r.id === r0.id ? Object.assign({}, r, { date: '2027-01-07', keyDate: true }) : r);
  const p = C.plan(edited, [{ t: 'Project start', s: '2027-01-12' }], { id: 'd5', pid: 'PX', name: 'Kitchen Schedule Rev 3.pdf', uploadedAt: '2026-12-20T15:00:00Z', docDate: '2026-12-20' }, { pid: 'PX', hist: ap1.hist });
  const a = C.apply(edited, p, { id: 'd5', pid: 'PX', name: 'Kitchen Schedule Rev 3.pdf' }, { at: '2026-12-20T15:00:00Z', by: 'Demo PM', pid: 'PX' });
  ok(a.rows.find(r => r.id === r0.id).date === '2027-01-12' && a.rows.find(r => r.id === r0.id).keyDate === true, 'a newer document moves a key date: still a key date');
  /* undo */
  const back = C.undo(ap1.rows, ap1.undo, { at: AT2, by: 'Demo PM' });
  ok(back.rows.find(r => r.id === 'h1').date === '2027-01-04' && back.rows.find(r => r.id === 'h1').endDateSch === '2027-01-05' && back.rows.find(r => r.id === 'h1').schedSrc.kind === 'hand' && !C.isDocRow(back.rows.find(r => r.id === 'h1')), '↩ Undo: the hand row is back as it was (a hand row again)', back.rows.find(r => r.id === 'h1'));
  ok(back.rows.filter(r => r.schedSrc && r.schedSrc.added).every(r => r.archived === true) && back.rows.length === ap1.rows.length, '↩ Undo: the added rows are archived (never purged)');
  ok(!C.isMissing(back.rows.find(r => r.id === 'h3')), '↩ Undo: the "not in the latest schedule" mark is gone');
  ok(back.hist.length >= 1 && back.hist.every(h => h.how === 'document-undo'), 'history: the undo');
  const later = ap1.rows.map(r => r.id === 'h1' ? Object.assign({}, r, { date: '2027-01-09' }) : r);
  const b2 = C.undo(later, ap1.undo, { at: AT2, by: 'Demo PM' });
  ok(b2.rows.find(r => r.id === 'h1').date === '2027-01-09' && b2.kept.length === 1, '↩ Undo never overwrites a hand edit made after the document', b2.kept);
}

console.log('7. 🧹 tidy schedule documents');
{
  const D = (id, pid, name, day, extra) => Object.assign({ id, pid, name, ref: 'sb:crm-files/' + id, uploadedAt: '2026-12-' + day + 'T15:00:00Z', portalShare: true }, extra || {});
  const docs = [D('a1', 'PA', 'Center A Schedule.pdf', '01'), D('a2', 'PA', 'Center A Schedule Rev 1.pdf', '05'), D('a3', 'PA', 'Center A Schedule Rev 2.pdf', '10', { schedNew: { docDate: '2026-12-09', sites: ['Center A'], n: 8 } }),
    D('a4', 'PA', 'Signed Contract - Center A.pdf', '02', { cat: 'Contracts', signedCopy: true, schedNew: { contract: true, n: 3 } }),
    D('b1', 'PB', 'Center B Schedule.pdf', '01'), D('b2', 'PB', 'Center B Schedule Revised 2026-12-12.pdf', '03'),
    D('c1', 'PA', 'Head Start Schedule of Values.pdf', '01'), D('a5', 'PA', 'Center A Schedule (signed by owner).pdf', '03', { signedCopy: true })];
  const t = C.tidy(docs, { pids: ['PA', 'PB'], projects: PJ });
  const ids = t.archive.map(x => x.id).sort();
  ok(ids.join() === 'a1,a2,b1', 'Center A: Rev 2 stays, the two older ones archived; Center B: the revised one (by its date) stays', t);
  ok(t.archive.find(x => x.id === 'a1').to === 'a3' && t.archive.find(x => x.id === 'b1').to === 'b2', 'each points to the one that superseded it');
  ok(!ids.includes('a4') && !ids.includes('a5') && !ids.includes('c1'), 'the signed contract, a signed schedule, the schedule of values: never archived');
  const arch = C.archiveDocs(docs, t.archive, { at: AT2, by: 'Demo PM', how: 'tidy', run: 'T1' });
  const res = DV.resolve(arch.filter(d => d.pid === 'PA'));
  ok(DV.hidden(res, 'a1') && DV.hidden(res, 'a2') && !DV.hidden(res, 'a3') && !DV.hidden(res, 'a4'), 'off the portals (docver): the older unsigned ones; the newest + the signed contract stay');
  ok(arch.filter(d => d.docArchived).every(d => d.schedTidyRun === 'T1' && d.archivedBy === 'Demo PM' && d.deleted !== true), 'archived (restorable), never deleted');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
