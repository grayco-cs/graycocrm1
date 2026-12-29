// test_INVJOB2_fn.mjs [build-dir] — patch INVJOB2 without a browser. MADE-UP names and data only.
// Owner 12/10 (✅ Approvals): a sub's QuickBooks bill whose memo says "214 Lakeview rd Somerville tn 38068" sat on a job whose address on
// file is a city only (and whose PO the old finder had copied onto the bill) with "❓ Job not confirmed — check it":
// "its matching it wrong here be able to edit where and match it to correct job".
//   A. the one matcher (_lib/jobmatch.js check): a street on the invoice + a city-only job whose PO is not on it → "❓ Pick the job" (unset)
//   B. MATCHOK decide: a copied PO is not "on it"; one PO hit vs another job's street on it → a question, the address's job first
//   C. the ✅ Approvals re-check (gc-patch-jobmatch-page, run in a fake page): a finder's guess is taken off (invoice / approval row /
//      Sub Invoice expense, kept in _jobGuessWas + linkLog), a person's pick is never; a pick logs "job changed from X to Y by <who>",
//      moves the QuickBooks class and reads "✓ job picked by …"
//   D. the page copies = the lib files; the patch is idempotent; ✏ Edit has the Job field (by role)
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const FN = path.join(BUILD, 'netlify/functions/_lib');
const JM = require(FN + '/jobmatch.js'), MO = require(FN + '/matchok.js');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');

const SUB = { subId: 'S_QZ', name: 'Q&Z Demo Builders LLC' };
const R = { id: 'P_R', name: 'Demo Cadet Hall', address: 'Somerville TN', autoPO: 'T724', status: 'active', startDate: '2026-10-01', subs: [SUB] };
const K = { id: 'P_K', name: 'Ortiz Demo Kitchen', address: '9 Sample Club Dr, Demoton, TN 38018', autoPO: 'T703', status: 'active', subs: [SUB] };
const L = { id: 'P_L', name: 'Demo Lake House', address: '214 Lakeview Road, Somerville, TN 38068', autoPO: 'T702', status: 'active', client: 'Demo Lakes LLC' };
const MEMO = 'QuickBooks bill #1530 — 214 Lakeview rd Somerville tn 38068 .Grid install . Tile lay in . Grid repairs';
const bill = (extra) => Object.assign({ id: 'INVQ1', type: 'sub', pid: 'P_R', po: 'T724', sub: SUB.name, subId: '', amt: 8500, desc: MEMO, source: 'quickbooks', qbKey: 'QB:bill:1530:q', importedHistory: true, autoLinked: true, status: 'received', date: '2026-10-26' }, extra || {});

console.log('A. the matcher');
let m = JM.match(bill(), [R, K]);
ok(!m.certain && m.noJobAt === '214 Lakeview Rd' && /No job at 214 Lakeview Rd/.test(m.why), 'A1 no job at 214 Lakeview Rd → not placed (the city-only job, the sub\'s jobs and the copied PO are not evidence)', m);
let c = JM.check(bill(), 'P_R', [R, K]);
ok(c.state === 'conflict' && c.unset === true && c.label === '❓ Pick the job', 'A2 saved on the city-only job → "❓ Pick the job" (unset), not "Job not confirmed"', c);
ok(/214 Lakeview Rd 38068/.test(c.why) && /no street address on file/.test(c.why) && /no job at 214 Lakeview Rd/.test(c.why), 'A3 the why: the invoice\'s street, the job has none on file, no job there', c.why);
ok(JM.check(bill(), 'P_R', [R, K], { byPerson: 'Office Demo' }).state === 'conflict', 'A4 an older "placed by" mark does not hide it (only a pick after the warning stands — the page)');
m = JM.match(bill(), [R, K, L]);
ok(m.certain && m.pid === 'P_L' && m.by === 'address', 'A5 with a job at 214 Lakeview Rd: that job, by its address (beats the sub / city / copied PO)', m);
c = JM.check(bill(), 'P_R', [R, K, L]);
ok(c.state === 'conflict' && !c.unset && c.match.pid === 'P_L', 'A6 …and the saved city-only job is a conflict pointing at it (the picker pre-selects it)', c);
ok(JM.check(bill({ desc: 'QuickBooks bill #1530 — PO T724 · 214 Lakeview rd Somerville tn 38068', source: 'portal', qbKey: '', importedHistory: false, autoLinked: false }), 'P_R', [R, K]).state !== 'conflict', 'A7 the job\'s own PO on the invoice still ties it (no "Pick the job")');
ok(!JM.check(bill({ desc: 'QuickBooks bill #1530 — grid repairs' }), 'P_R', [R, K]).unset, 'A8 no street on the invoice: no "Pick the job" from this rule (as before)');
ok(JM.check(bill(), 'P_L', [R, K, L]).state === 'ok', 'A9 on the job at its address → ✓ matched');
ok(JM.check(bill({ desc: 'QuickBooks bill #1530 — 9 Sample Club Dr Demoton tn' }), 'P_R', [R, K, L]).state === 'conflict', 'A10 another job\'s street → still a conflict (as before)');

console.log('B. MATCHOK decide');
const X = MO.index([R, K, L]);
let d = MO.decide({ vendor: SUB.name, memo: MEMO, po: 'T724', autoLinked: true, source: 'quickbooks' }, { idx: X });
ok(d.auto && d.pid === 'P_L' && d.how === 'address', 'B1 a PO a finder copied onto a QuickBooks bill is not "on it"; the street address in its memo decides (QBJOB, owner 12/28: was a question)', d);
d = MO.decide({ vendor: SUB.name, memo: 'rough-in', po: 'T724', autoLinked: true, source: 'quickbooks' }, { idx: X });
ok(!d.auto && d.pid === '', 'B2 …with no address on it → no job by itself', d);
d = MO.decide({ vendor: SUB.name, memo: 'PO T724 grid · 214 Lakeview Rd Somerville' }, { idx: X });
ok(!d.auto && /PO T724 is Demo Cadet Hall, but the street address 214 Lakeview Road on it is Demo Lake House/.test(d.why) && d.cands[0].pid === 'P_L' && d.cands.some(x => x.pid === 'P_R'), 'B3 one job\'s PO + ANOTHER job\'s street → a question, the address\'s job first, the PO\'s job listed', d);
d = MO.decide({ vendor: SUB.name, memo: 'PO T702 grid · 214 Lakeview Rd Somerville' }, { idx: X });
ok(d.auto && d.pid === 'P_L' && d.how === 'po', 'B4 the PO and the street agree → filed by itself (as before)', d);
d = MO.decide({ vendor: SUB.name, memo: 'PO T703 · 77 Nowhere Cv' }, { idx: X });
ok(d.auto && d.pid === 'P_K', 'B5 a street that is no job\'s does not stop a PO (as before)', d);
d = MO.decide({ vendor: SUB.name, memo: 'grid', po: 'T703' }, { idx: X });
ok(d.auto && d.pid === 'P_K', 'B6 a PO typed on a (non-QuickBooks) item still files it', d);

console.log('C. the ✅ Approvals re-check in a fake page');
function page(state){
  const ls = new Map(Object.entries({ gc_sub_approvals: JSON.stringify(state.rows) }));
  const W = { _crm: { projects: state.projects, invoices: state.invoices, expenses: state.expenses }, _gcJobMatch: JM, _gcMeNow: { name: 'Office Demo' }, _gcToast: () => {},
    _setInvoices(f){ W._crm.invoices = f(W._crm.invoices); }, _setExpenses(f){ W._crm.expenses = f(W._crm.expenses); }, console: { log(){} } };
  W._gcAPX = { refresh(){ W.__refreshed = (W.__refreshed || 0) + 1; } };
  const D = { addEventListener(){}, querySelectorAll(){ return []; }, createElement(){ return { style: {}, setAttribute(){}, remove(){} }; }, body: { appendChild(){} } };
  const ctx = { window: W, document: D, localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) }, console: { log(){}, warn(){} }, Promise, JSON, Date, Object, Array, String, Math, setTimeout, clearTimeout };
  const a = html.indexOf('<script id="gc-patch-jobmatch-page">'), b = html.indexOf('</script>', a);
  vm.runInNewContext(html.slice(a + '<script id="gc-patch-jobmatch-page">'.length, b), ctx);
  return { W, ls, rows: () => JSON.parse(ls.get('gc_sub_approvals') || '[]') };
}
const tick = () => new Promise(r => setTimeout(r, 0));
const EXP = { id: 'EXPQ-INVQ1', pid: 'P_R', subInvId: 'INVQ1', _fromSub: true, type: 'expense', vendor: SUB.name, amt: 8500, category: 'Subcontractor', status: 'pending' };
const ROW = { invId: 'INVQ1', id: 'INVQ1', pid: 'P_R', sub: SUB.name, amt: 8500, desc: MEMO, jobName: 'Demo Cadet Hall', matched: true, status: 'pending_pm' };
let P = page({ projects: [R, K], invoices: [bill({ qbClass: 'Demo Cadet Hall', qbCust: 'Demo Cadets:Demo Cadet Hall' })], expenses: [EXP], rows: [ROW] });
let v = P.W._gcJobMatchUI.state(P.rows()[0]);
ok(v && v.state === 'conflict' && v.unset && v.label === '❓ Pick the job' && v.block && v.auto, 'C1 the card: "❓ Pick the job", Approve held, a finder\'s guess', v);
await tick(); await tick();
let iv = P.W._crm.invoices[0], ex = P.W._crm.expenses[0], row = P.rows()[0];
ok(iv.pid === '' && iv.po === '' && iv.noAutoLink === true && iv.autoLinked === false && iv._jobGuessWas && iv._jobGuessWas.pid === 'P_R' && iv._jobGuessWas.po === 'T724', 'C2 the guess is taken off the invoice (its copied PO too), kept in _jobGuessWas, no finder puts it back (noAutoLink)', iv);
ok((iv.linkLog || []).some(l => /job taken off — T724 · Demo Cadet Hall — Somerville TN was a guess \(the invoice says 214 Lakeview Rd 38068/.test(l.text)), 'C3 …with a line in its linkLog', iv.linkLog);
ok(ex.pid === '' && ex.pidWas === 'P_R' && row.pid === '' && row.jobGuessWas && row.jobName === '', 'C4 its approval row and its Sub Invoice expense too (the job\'s costs no longer carry it)', { ex, row });
ok(P.W.__refreshed >= 1, 'C5 the ✅ Approvals list is redrawn');
v = P.W._gcJobMatchUI.state(P.rows()[0]);
ok(v.state === 'none' && v.label === '❓ Pick the job' && v.was && v.block && v.noJobAt === '214 Lakeview Rd', 'C6 now: "❓ Pick the job" (no job, no job at 214 Lakeview Rd), Approve held', v);
const card = P.W._gcJobMatchUI.card(P.rows()[0]);
ok(/❓ Pick the job/.test(card.badge) && /The CRM had guessed T724 · Demo Cadet Hall — Somerville TN — taken off/.test(card.body) && /data-jm-sel/.test(card.body), 'C7 the old panel\'s card says the same, with the picker', card);
// a person picks (✏ Edit's Job field → setJob)
P.W._crm.projects.push(L);
ok(P.W._gcJobMatchUI.setJob('INVQ1', 'P_L', 'edit') === true, 'C8 setJob (✏ Edit sub invoice → Job) saves');
iv = P.W._crm.invoices[0]; ex = P.W._crm.expenses[0]; row = P.rows()[0];
const last = (iv.linkLog || []).slice(-1)[0] || {};
ok(iv.pid === 'P_L' && iv.po === 'T702' && iv.pidManual === true && iv._jmPick && iv._jmPick.by === 'Office Demo' && iv.noAutoLink === false, 'C9 the invoice is on the new job with its PO, picked by a person', iv);
ok(last.text === 'job changed from no job (the guess T724 · Demo Cadet Hall — Somerville TN was taken off) to T702 · Demo Lake House — 214 Lakeview Road by Office Demo' && last.how === 'edit' && last.by === 'Office Demo', 'C10 logged: "job changed from … to T702 · Demo Lake House — 214 Lakeview Road by Office Demo"', last);
ok(iv.qbClass === 'Demo Lake House' && iv.qbCust === 'Demo Cadets:Demo Lake House' && iv.qbFieldsWas && iv.qbFieldsWas[0].qbClass === 'Demo Cadet Hall', 'C11 the QuickBooks class / Customer:Job it carried move with it (the old ones kept)', iv);
ok(ex.pid === 'P_L' && row.pid === 'P_L' && row.jmPick && (row.jobLog || []).slice(-1)[0].text === last.text && row.jobName === 'Demo Lake House', 'C12 its Sub Invoice expense (job costs) and approval row (sub pay list / the card\'s job line) move too', { ex, row });
v = P.W._gcJobMatchUI.state(P.rows()[0]);
ok(v.state === 'ok' || v.state === 'picked', 'C13 the card: no "Job not confirmed" (' + v.label + ')', v);
ok(/linkedBy/.test('linkedBy') && iv.linkedBy === 'set in ✏ Edit sub invoice by Office Demo', 'C14 linkedBy says where and who', iv.linkedBy);
// a person moves it to the city-only job on purpose → it stays (picked after the warning), and is logged from → to
P.W._gcJobMatchUI.setJob('INVQ1', 'P_R', 'edit');
iv = P.W._crm.invoices[0]; v = P.W._gcJobMatchUI.state(P.rows()[0]);
ok(iv.pid === 'P_R' && v.state === 'picked' && /✓ job picked by Office Demo/.test(v.label) && /job changed from T702 · Demo Lake House — 214 Lakeview Road to T724 · Demo Cadet Hall — Somerville TN by Office Demo/.test(iv.linkLog.slice(-1)[0].text), 'C15 a person\'s pick of the city-only job stands ("✓ job picked by Office Demo"), logged', { v, log: iv.linkLog.slice(-1) });
await tick(); await tick();
ok(P.W._crm.invoices[0].pid === 'P_R', 'C16 …and is never taken off');
// a person's job is never taken off; a job with no finder mark neither
P = page({ projects: [R, K], invoices: [bill({ po: '', autoLinked: false, importedHistory: false, source: 'portal', qbKey: '' })], expenses: [], rows: [ROW] });
v = P.W._gcJobMatchUI.state(P.rows()[0]); await tick(); await tick();
ok(v.state === 'conflict' && v.unset && !v.auto && P.W._crm.invoices[0].pid === 'P_R', 'C17 a job a person / the sub chose: "❓ Pick the job", Approve held, but NOT taken off', { v, pid: P.W._crm.invoices[0].pid });
P = page({ projects: [R, K], invoices: [bill({ pidManual: true })], expenses: [], rows: [ROW] });
P.W._gcJobMatchUI.state(P.rows()[0]); await tick(); await tick();
ok(P.W._crm.invoices[0].pid === 'P_R', 'C18 pidManual → never taken off');

// the approval row came back from an older copy with the guessed job → set right again (the invoice keeps no job)
P = page({ projects: [R, K], invoices: [bill({ pid: '', po: '', autoLinked: false, noAutoLink: true, _jobGuessWas: { pid: 'P_R', name: 'Demo Cadet Hall', line: 'T724 · Demo Cadet Hall', po: 'T724' } })], expenses: [Object.assign({}, EXP)], rows: [ROW] });
v = P.W._gcJobMatchUI.state(P.rows()[0]); await tick(); await tick();
ok(v.unset && v.auto && P.rows()[0].pid === '' && P.W._crm.expenses[0].pid === '' && P.W._crm.invoices[0].pid === '', 'C19 an approval row / expense that came back with the taken-off guess is set right again', { v, row: P.rows()[0], ex: P.W._crm.expenses[0] });

console.log('D. the page');
const strip = t => t.slice(t.indexOf('(function(root){')).trim();
ok(html.includes(strip(fs.readFileSync(FN + '/jobmatch.js', 'utf8'))) && html.includes(strip(fs.readFileSync(FN + '/matchok.js', 'utf8'))), 'D1 the page\'s matcher / MATCHOK = the lib files');
ok((html.match(/__GC_PATCH_INVJOB2__/g) || []).length === 2, 'D2 one marker (gc-patch-jobmatch-page + gc-patch-apx)');
const tmp = fs.mkdtempSync('/tmp/claude-0/ij2-'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp + '/index.html');
let out = ''; try { out = execFileSync('python3', [path.join(BUILD, 'tools/patch_INVJOB2.py'), tmp + '/index.html'], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
ok(/already patched/.test(out) && fs.readFileSync(tmp + '/index.html', 'utf8') === html, 'D3 the patch is idempotent ("already patched", nothing changed)', out);
fs.rmSync(tmp, { recursive: true, force: true });
const apx = html.slice(html.indexOf('<script id="gc-patch-apx">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-apx">')));
ok(/if \(form === 'sub'\) h \+= ij2JobField\(r, recFor\(r\) \|\| \{\}\)/.test(apx) && /data-apx-ejq/.test(apx) && /Search PO, job name, address, customer/.test(apx), 'D4 ✏ Edit sub invoice has the Job field (search: PO, job name, address, customer)');
ok(/function ij2Can\(\)\{ var u = meUser\(\); return realAdmin\(\) \|\| adminLike\(\) \|\| isOfficePerson\(\) \|\| !!\(u && \/\^\(pm\|project \?manager\)\$\/i\.test\(s\(u\.role\)\)\); \}/.test(apx) && /Only an admin, the office or a PM changes the job/.test(apx), 'D5 by role: admins, office, PMs change it; others see it read-only');
ok(/ij2m = ij2Save\(r, v\)/.test(apx) && /W\._gcJobMatchUI\.stamp\(iid, picked, 'edit'\)/.test(apx), 'D6 💾 Save moves it through the one pick (stamp: invoice, row, expense, log)');
ok(!/\balert\(|\bconfirm\(/.test(fs.readFileSync(path.join(BUILD, 'tools/invjob2_apx.js'), 'utf8') + fs.readFileSync(path.join(BUILD, 'tools/invjob2_jm.js'), 'utf8')), 'D7 no alert() / confirm()');

console.log((fail ? 'FAIL' : 'OK') + ' INVJOB2_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
