// test_COSTCODES.mjs <build-dir> [shot-dir] — patch COSTCODES: cost codes on jobs, budget vs committed vs actual, early warning.
// Offline harness, made-up people / jobs / money only (example.test accounts); nothing leaves this computer.
//   A. node: the page carries tools/costcodes_core.js + tools/costcodes_tail.js word for word; the seeded list (codes + names, no prices);
//      the math (budget = estimate line COST + approved CO cost budget, committed = awarded subs + material POs, actual = spend, open
//      commitment, remaining, % used); amber at the threshold, amber when % spent runs ahead of % complete, red over budget; nothing
//      without a code disappears (Unassigned); a QuickBooks class that starts with a code counts as that code; the CSV; no navy, no
//      model names, no alert / confirm / prompt in the new code; the patch says "already patched" on a second run.
//   B. an owner (admin) on the desk: 🧰 Job tools → 💲 Cost codes with a red badge; Budget vs actual; Assign a code to a cost and a cost
//      budget to an approved change order → saved on the job (ccMap / ccCoCost), nothing else rewritten; ⬇ CSV downloads; 💎 → Jobs over
//      budget lists both flagged jobs; 🏷 Code list: add a code, change the threshold, 💾 Save → gc_cost_codes in the cloud.
//   C. a PM on the phone: his own job only (the other PM's job is not in his list and will not open); no Save on the code list.
//   D. a superintendent: no 💲 button, the screens refuse. No page errors from this patch, no browser dialogs.
//   LABOR (time clock): A19–A25 node — netlify/functions/costcodes-labor (hourly at the rate of that day, day rate shared by the
//      minutes, 🚨 1.5×, salary not costed, time on no job, the person's default code, the PM's pick; who may ask; never a rate).
//   E. the superintendent on the desk: clocked in on today's scheduled job (its trade's code), "⏱ On: … · Switch" → another job =
//      a second segment in his own punch (the cloud); no $ anywhere; the labor server refuses him.
//   F. the same superintendent on the phone: the pill and the job sheet.   G. the PM: labor $ per code on his job, the segments
//      with code pickers (no rate), a pick moves the $; another PM's job is not answered.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_cc.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = H.sleep;
const shot = async (A, name) => { if (SHOTS) await A.ev(() => document.querySelectorAll('.gccc-toast').forEach(x => x.remove())).catch(() => {}); if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }).catch(() => {}); };
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const CORE_SRC = fs.readFileSync(path.join(BUILD, 'tools/costcodes_core.js'), 'utf8'), TAIL_SRC = fs.readFileSync(path.join(BUILD, 'tools/costcodes_tail.js'), 'utf8');
const LAB_SRC = fs.readFileSync(path.join(BUILD, 'tools/costcodes_labor.js'), 'utf8'), FN_SRC = fs.readFileSync(path.join(BUILD, 'netlify/functions/costcodes-labor.js'), 'utf8') + fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/costlabor.js'), 'utf8');
const FN = require(path.join(BUILD, 'netlify/functions/costcodes-labor.js'));
const DAYS_AGO = n => { const [y, m, d] = TODAY.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); };
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.GC_TZ || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const C = require(path.join(BUILD, 'tools/costcodes_core.js'));
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ── the made-up world ── */
const P1 = { id: 'P1', name: 'Demo Clinic Build-out', client: 'Sample Clinic LLC', address: '10 Demo Way', type: 'Commercial', status: 'active', pm: 'Demo PM', pct: 30, contract: 60000, updatedAt: ago(2),
  subs: [{ id: 'PSB1', subId: 'SUB1', name: 'Sample Drywall Co', trade: 'Drywall', bidAmt: '18000', status: 'Awarded' }, { id: 'PSB2', subId: 'SUB2', name: 'Sample Paint Co', trade: 'Paint', bidAmt: '', status: 'Awarded' }],
  ccMap: { 'est:E1:L1': '09 29 00', 'est:E1:L2': '09 91 00', 'est:E1:L3': '09 22 16', 'sub:PSB1': '09 29 00' } };
const P2 = { id: 'P2', name: 'Demo Office Refresh', client: 'Sample Office Inc', address: '20 Demo Ave', type: 'Commercial', status: 'active', pm: 'Other PM', superintendent: 'Demo Super', pct: 80, contract: 9000, updatedAt: ago(2) };
const P3 = { id: 'P3', name: 'Demo Bid Only', client: 'Sample Prospect', status: 'bidding', pm: 'Demo PM', updatedAt: ago(2) };
const ESTS = [
  { id: 'E1', pid: 'P1', name: 'Clinic estimate', status: 'won', winning: true, lines: [
    { id: 'L1', desc: 'Hang + finish 5/8 board', cat: 'Drywall', cost: 2, qty: 10000, type: 'sub' },
    { id: 'L2', desc: 'Paint walls 2 coats', cat: 'Paint', cost: 0.5, qty: 12000, type: 'sub' },
    { id: 'L3', desc: 'Metal stud partitions', cat: 'Framing', cost: 6, qty: 1000, type: 'material' },
    { id: 'L4', desc: 'Final clean', cat: 'General', cost: 800, qty: 1, type: 'labor' }] },
  { id: 'E2', pid: 'P2', name: 'Office estimate', status: 'signed', lines: [{ id: 'M1', desc: 'Carpet tile', cat: 'Flooring', cost: 5000, qty: 1 }] }];
const COS = [{ id: 'CO1', pid: 'P1', desc: 'Add soffit at lobby', amt: 3200, status: 'approved', date: ago(5).slice(0, 10) }, { id: 'CO2', pid: 'P1', desc: 'Pending idea', amt: 999, status: 'pending' }];
const EXPS = [
  { id: 'X1', pid: 'P1', vendor: 'Sample Drywall Co', subId: 'SUB1', amt: 9000, date: ago(10).slice(0, 10), desc: 'Pay app 1', category: 'Subcontractor', status: 'approved' },
  { id: 'X2', pid: 'P1', vendor: 'Demo Supply', amt: 5800, date: ago(8).slice(0, 10), desc: 'studs + track', category: 'Materials', status: 'approved', qbClass: '09 22 16 Non-Structural Metal Framing' },
  { id: 'X3', pid: 'P1', vendor: 'Demo Hardware', amt: 120, date: ago(3).slice(0, 10), desc: 'misc fasteners', category: 'Materials', status: 'approved' },
  { id: 'X4', pid: 'P1', vendor: 'Demo Lumber', amt: 400, date: ago(2).slice(0, 10), desc: 'pending receipt', category: 'Materials', status: 'pending' },
  { id: 'X5', pid: 'P2', vendor: 'Demo Floors', amt: 6200, date: ago(4).slice(0, 10), desc: 'carpet tile', category: 'Materials', status: 'approved', costCode: '09 68 00' },
  { id: 'PO1', pid: 'P1', type: 'mpo', vendor: 'Demo Paint Supply', amt: 1500, desc: 'paint order', date: ago(6).slice(0, 10) }];

/* ════ A. node ════ */
{
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return T.slice(i + a.length, j); };
  ok('A1 the page carries the two files word for word', between('<script id="gc-patch-costcodes-core">\n', '\n</script>') === CORE_SRC.replace(/\n+$/, '') && between('<script id="gc-patch-costcodes">\n', '\n</script>') === TAIL_SRC.replace(/\n+$/, ''));
  ok('A2 the page key classes: gc_cost_codes is admin-written', /'gc_bid_fit_profile', 'gc_cost_codes'\]/.test(T));
  const sd = C.seedDoc();
  ok('A3 seeded list: CSI-style codes + names only, no prices', sd.codes.length > 60 && sd.codes.every(c => /^\d{2} \d{2} \d{2}$/.test(c.code) && c.name && Object.keys(c).join() === 'code,name') && sd.warnPct === 90 && sd.aheadPts === 10);
  ok('A4 code formats', C.fmtCode('092900') === '09 29 00' && C.fmtCode('09-29-00 Gypsum') === '09 29 00' && C.fmtCode('Materials') === '' && C.fmtCode('9 29') === '');
  const data = { estimates: ESTS, changeOrders: COS, expenses: EXPS, isSpend: e => e.type !== 'mpo' && e.status !== 'pending' };
  let r = C.report(P1, data, sd);
  const by = k => r.codes.find(b => b.code === k) || {};
  ok('A5 budget = estimate line cost (qty × unit cost); a CO with no cost budget is not guessed', by('09 29 00').budget === 20000 && by('09 91 00').budget === 6000 && by('09 22 16').budget === 6000 && by('').budget === 800 && r.notes.some(n => /change order.*no cost budget/.test(n)), r.codes.map(b => [b.code, b.budget]));
  ok('A6 committed: awarded sub with an amount + the material PO; a sub with no amount is asked for, not invented', by('09 29 00').committed === 18000 && r.total.committed === 19500 && r.notes.some(n => /no contract amount/.test(n)));
  ok('A7 actual: the sub bill follows its sub contract code; QuickBooks class → code; the pending receipt is not a cost', by('09 29 00').actual === 9000 && by('09 22 16').actual === 5800 && by('').actual === 120 && r.total.actual === 14920);
  ok('A8 open commitment = committed − billed; remaining = budget − actual − open', by('09 29 00').open === 9000 && by('09 29 00').remaining === 2000 && by('09 29 00').pctUsed === 90);
  ok('A9 flags: 09 29 00 amber at 90 %, 09 22 16 amber (96.7 % used), the unassigned bucket never flagged', by('09 29 00').flag === 'amber' && by('09 22 16').flag === 'amber' && by('').flag === '' && r.flag === 'amber');
  const r2 = C.report(Object.assign({}, P1, { pct: 10 }), data, Object.assign({}, sd, { warnPct: 120 }));
  ok('A10 spent ahead of complete: 45 % spent at 10 % complete → amber even under the threshold', (r2.codes.find(b => b.code === '09 29 00') || {}).flag === 'amber' && /complete/.test((r2.codes.find(b => b.code === '09 29 00') || {}).why));
  const rP2 = C.report(P2, data, sd);
  ok('A11 over budget → red; a cost on a code with no budget → red', rP2.flag === 'red' && rP2.codes.find(b => b.code === '09 68 00').why === 'cost with no budget' && rP2.codes.find(b => b.code === '').budget === 5000);
  const r3 = C.report(Object.assign({}, P1, { ccCoCost: { CO1: 2500 }, ccMap: Object.assign({}, P1.ccMap, { 'co:CO1': '09 22 16', 'exp:X3': '09 22 16' }) }), data, sd);
  ok('A12 an approved CO cost budget typed on the job adds to its code; the pending CO never does', r3.codes.find(b => b.code === '09 22 16').budget === 8500 && r3.codes.find(b => b.code === '09 22 16').actual === 5920 && !r3.notes.some(n => /change order/.test(n)));
  const noCodes = C.report({ id: 'P1', name: 'x', subs: P1.subs }, data, sd);
  ok('A13 existing data with no codes: everything in Unassigned (only the QuickBooks-coded bill finds its code), totals intact', noCodes.codes.length === 2 && noCodes.codes[1].code === '' && noCodes.codes[1].actual === 9120 && noCodes.total.actual === 14920 && noCodes.total.budget === 32800, noCodes.codes.map(b => [b.code, b.budget, b.actual]));
  const csv = C.csvJob(r);
  ok('A14 CSV: summary + detail, Unassigned row, formula-safe', /^Job,Demo Clinic Build-out/.test(csv) && /\r\nUnassigned,Unassigned,800\.00/.test(csv) && /09 29 00,Gypsum Board,20000\.00,18000\.00,9000\.00,9000\.00,2000\.00,90/.test(csv) && /Detail,Cost code,Kind/.test(csv) && C.csvList([rP2]).split('\r\n').length === 2);
  ok('A15 suggestions from the trade (only when a person presses ✨)', C.suggest('Drywall hang', sd) === '09 29 00' && C.suggest('Carpet tile', sd) === '09 68 00' && C.suggest('zzz', sd) === '');
  const both = CORE_SRC + TAIL_SRC;
  ok('A16 no navy, no model names, no alert / confirm / prompt, no setInterval in the new code', !/#0f2440|#1e3a5f|#0a1628|#241968|navy/i.test(both) && !/claude|gpt-|sonnet|opus|haiku/i.test(both) && !/\b(alert|confirm|prompt)\s*\(/.test(both.replace(/W\._gcToast|toast\(/g, '')) && !/setInterval/.test(both) && !/_gcSpendDedupe\(|data\.dedupe/.test(both));
  let again = ''; try { again = execFileSync('python3', [path.join(BUILD, 'tools/patch_COSTCODES.py'), path.join(BUILD, 'index.html')]).toString(); } catch (e) { again = String(e); }
  ok('A17 the patch is idempotent', /already patched/.test(again), again);
  const sql = fs.readFileSync(path.join(BUILD, 'docs/costcodes.sql'), 'utf8');
  ok('A18 docs/costcodes.sql: idempotent guard, adminwrite, OK check lines', /position\('''gc_cost_codes''' in d\) = 0/.test(sql) && /'adminwrite' then 'OK'/.test(sql) && !/drop table|delete from|truncate/i.test(sql));
}

/* ── made-up pay (only the server function ever sees it) and punches ── */
const LUSERS = [
  { id: 'u1', name: 'Owner Alpha', email: 'owner-a@example.test', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm-c@example.test', role: 'Project Manager', payType: 'salary_commission', active: true },
  { id: 'u4', name: 'Other PM', email: 'pm-o@example.test', role: 'Project Manager', active: true },
  { id: 'u5', name: 'Demo Super', email: 'super-e@example.test', role: 'Superintendent', payType: 'hourly', active: true },
  { id: 'u6', name: 'Demo Crew', email: 'crew-f@example.test', role: 'Laborer', payType: 'hourly', active: true },
  { id: 'u7', name: 'Day Lead', email: 'lead-g@example.test', role: 'Crew Lead', payType: 'day_rate', active: true }];
const PROFILES = [{ userId: 'u6', payType: 'hourly', hourlyRate: 30, rateHistory: [{ field: 'hourlyRate', from: 28, to: 30, effective: '2026-12-01' }] }, { userId: 'u7', payType: 'day_rate', dayRate: 240 }];
const PRIV = { u5: { hourlyRate: 32 } };
const TSX = [
  { id: 'TA', user: 'Demo Crew', date: '2026-12-08', clockIn: '07:00', clockOut: '15:00', jobSegs: [{ pid: 'P1', at: '07:00', code: '09 29 00' }, { pid: 'P2', at: '11:00' }, { pid: 'P1', at: '13:00' }] },
  { id: 'TB', user: 'Demo Crew', date: '2026-11-20', clockIn: '08:00', clockOut: '12:00', jobSegs: [{ pid: 'P1', at: '08:00', code: '09 29 00' }] },
  { id: 'TC', user: 'Day Lead', date: '2026-12-08', clockIn: '06:00', clockOut: '14:00', jobSegs: [{ pid: 'P1', at: '06:00', code: '09 29 00' }, { pid: '', at: '10:00' }] },
  { id: 'TD', user: 'Demo Super', date: '2026-12-09', clockIn: '20:00', clockOut: '22:00', emergency: true, jobSegs: [{ pid: 'P1', at: '20:00' }] },
  { id: 'TE', user: 'Demo PM', date: '2026-12-08', clockIn: '08:00', clockOut: '10:00', jobSegs: [{ pid: 'P1', at: '08:00' }] },
  { id: 'TF', user: 'Demo Crew', date: '2026-12-01', clockIn: '07:00', clockOut: '15:00' },
  { id: 'TG', user: 'Demo Crew', date: '2026-12-10', clockIn: '07:00', clockOut: '', jobSegs: [{ pid: 'P1', at: '07:00' }] },
  /* the week of Mon 2026-12-07: Demo Crew 8 + 21 + 21 = 50 h → 10 h overtime → 10 × 15 = $150 OT premium, shared by hours (P1 6 h → $18, P2 44 h → $132) */
  { id: 'TH', user: 'Demo Crew', date: '2026-12-07', clockIn: '00:00', clockOut: '21:00', jobSegs: [{ pid: 'P2', at: '00:00' }] },
  { id: 'TI', user: 'Demo Crew', date: '2026-12-09', clockIn: '00:00', clockOut: '21:00', jobSegs: [{ pid: 'P2', at: '00:00' }] }];
const X6 = { id: 'X6', pid: 'P1', vendor: 'Payroll', amt: 700, date: '2026-12-09', desc: 'crew payroll wk 12/07', category: 'Labor', status: 'approved' };
const X7 = { id: 'X7', pid: 'P1', vendor: 'Payroll', amt: 300, date: '2026-11-02', desc: 'crew payroll wk 11/02', category: 'Payroll', status: 'approved' };
const PEOPLE = { 'demo crew': '09 91 00' };
const LDATA = (extra) => Object.assign({ users: LUSERS, usersPrivate: PRIV, payrollProfiles: PROFILES, timesheets: TSX, ownLists: [], projects: [P1, P2, P3], costCodes: { people: PEOPLE } }, extra || {});
{
  const ad = FN._answer({ email: 'owner-a@example.test', role: 'admin' }, {}, LDATA()).body, j1 = ad.jobs.P1 || {}, bc = j1.byCode || {};
  ok('A19 labor: hourly at that day\'s rate (30, 28 before a raise), day rate shared by the minutes, 🚨 1.5×, the person\'s default code, + the OT premium', bc['09 29 00'] && bc['09 29 00'].cost === 364 && bc['09 91 00'].cost === 66 && bc[''].cost === 96 && j1.cost === 526 && ad.jobs.P2.byCode['09 91 00'].cost === 1452, { bc, p2: ad.jobs.P2.byCode });
  ok('A20 salary not costed (hours kept apart), an open punch not counted, time on no job (old punches) kept out of every job', j1.notCostedHours === 2 && j1.hours === 18 && ad.noJobHours === 12 && j1.segs.length === 6, { h: j1.hours, n: j1.notCostedHours, nj: ad.noJobHours, s: j1.segs.length });
  const pm = FN._answer({ email: 'pm-c@example.test', role: 'staff' }, {}, LDATA()), opm = FN._answer({ email: 'pm-o@example.test', role: 'staff' }, { pids: ['P1', 'P2'] }, LDATA());
  const js = JSON.stringify(ad), jp = JSON.stringify(pm.body), ta0 = j1.segs.find(x => x.key === 'lab:TA:0') || {};
  ok('A21 never a rate; $ per person only for company-wide viewers (admin: TA $132 incl. $12 OT); a PM gets hours per person, $ per code only', !/rate|hourly|dayRate|payType/i.test(js + jp) && ta0.cost === 132 && ta0.ot === 12 && pm.body.jobs.P1.segs.every(x => !('cost' in x) && !('ot' in x)) && pm.body.jobs.P1.byCode['09 29 00'].cost === 364, { ta0, pmseg: pm.body.jobs.P1.segs[0] });
  ok('A26 weekly overtime: 10 h over 40 → $150 premium shared by hours over the jobs that week (P1 $18, P2 $132); other weeks and 🚨 call-outs none', j1.otPremium === 18 && ad.jobs.P2.otPremium === 132 && bc['09 29 00'].ot === 12 && bc['09 91 00'].ot === 6 && (j1.segs.find(x => x.key === 'lab:TB:0') || {}).ot === 0 && (j1.segs.find(x => x.key === 'lab:TD:0') || {}).ot === 0, { p1: j1.otPremium, p2: ad.jobs.P2.otPremium });
  const dd = { estimates: ESTS, changeOrders: COS, expenses: EXPS.concat([X6, X7]), isSpend: e => e.type !== 'mpo' && e.status !== 'pending', labor: ad.jobs.P1 };
  const rh = C.report(P1, dd, Object.assign(C.seedDoc(), { people: PEOPLE })), rs = C.report(P1, Object.assign({}, dd, { showPayroll: true }), C.seedDoc());
  ok('A28 closing / reloading the app no longer clocks anyone out (the beforeunload clock-out is gone; the time clock itself is kept)', !/beforeunload', function\(\)\{ try\{ clockOutToday\(\)/.test(T) && /no clock-out when the app is closed or reloaded/.test(T) && /async function clockOutToday\(\)/.test(T) && /setTimeout\(clockInToday, 8000\)/.test(T));
  ok('A27 no double count: the payroll labor row in a week with time-clock labor is hidden (noted), another week\'s is kept; an admin can show it', rh.payrollHidden.n === 1 && rh.payrollHidden.rows[0].id === 'X6' && rh.total.actual === 14920 + 300 + 526 && rs.payrollHidden.shown && rs.total.actual === 14920 + 1000 + 526, { h: rh.payrollHidden, a: rh.total.actual, s: rs.total.actual });
  ok('A22 who: a PM gets his own jobs only (no company "no job" hours); another PM asking for P1 gets only P2', pm.statusCode === 200 && pm.body.jobs.P1 && !pm.body.jobs.P2 && !('noJobHours' in pm.body) && opm.body.jobs.P2 && !opm.body.jobs.P1, { pm: Object.keys(pm.body.jobs), o: Object.keys(opm.body.jobs) });
  const su = FN._answer({ email: 'super-e@example.test', role: 'staff' }, {}, LDATA()), cr = FN._answer({ email: 'crew-f@example.test', role: 'staff' }, {}, LDATA());
  ok('A23 crew and superintendents are refused (403)', su.statusCode === 403 && cr.statusCode === 403);
  const ov = FN._answer({ email: 'pm-c@example.test', role: 'staff' }, { map: { P1: { 'lab:TB:0': '09 22 16', 'est:x': '01 00 00' }, P2: { 'lab:TA:1': '09 22 16' } } }, LDATA()).body;
  const pick = FN._answer({ email: 'owner-a@example.test', role: 'admin' }, {}, LDATA({ projects: [Object.assign({}, P1, { ccMap: { 'lab:TD:0': '-' , 'lab:TA:2': '09 22 16' } }), P2, P3] })).body.jobs.P1.byCode;
  ok('A24 the PM\'s picks: from the job (ccMap) or not yet saved (only labor keys, only his jobs); "-" = unassigned', ov.jobs.P1.byCode['09 22 16'].cost === 112 && !ov.jobs.P2 && pick['09 22 16'].cost === 66 && pick[''].cost === 96 && !pick['09 91 00'], { ov: ov.jobs.P1.byCode, pick });
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return T.slice(i + a.length, j); };
  ok('A25 the page carries the job picker word for word; no navy / model names / dialogs / setInterval in it or the server function; no pay field read on the page',
    between('<script id="gc-patch-costcodes-labor">\n', '\n</script>') === LAB_SRC.replace(/\n+$/, '') && !/#0f2440|#1e3a5f|#0a1628|navy/i.test(LAB_SRC + FN_SRC) && !/claude|gpt-|sonnet|opus|haiku/i.test(LAB_SRC + FN_SRC)
    && !/\b(alert|confirm|prompt)\s*\(/.test(LAB_SRC.replace(/toast\(/g, '')) && !/setInterval/.test(LAB_SRC + FN_SRC) && !/hourlyRate|dayRate|payrollProfiles|users_private/.test(LAB_SRC + TAIL_SRC));
}

/* ════ the browsers ════ */
const OW = 'owner-a@example.test', PM = 'pm-c@example.test', SU = 'super-e@example.test';
H.ACCOUNTS[OW] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmc', name: 'Demo PM', role: 'staff' };
H.ACCOUNTS[SU] = { id: 'u-supe', name: 'Demo Super', role: 'staff' };
function world(){
  H.resetCloud();
  H.cset('users', LUSERS);
  H.cset('projects', [P1, P2, P3]);
  H.cset('estimates', ESTS); H.cset('cos', COS); H.cset('changeOrders', COS); H.cset('expenses', EXPS);
  ['invoices', 'invs', 'projectDocs', 'punch', 'timesheets', 'leads', 'subs'].forEach(k => H.cset(k, []));
  H.cset('schedule', [{ id: 'S1', pid: 'P1', date: TODAY, title: 'Drywall hang — lobby', trade: 'Drywall', assignee: 'Demo Super', start: '07:00' }]);
}
/* the labor server function, answered by the real code (netlify/functions/costcodes-labor.js) on made-up pay */
let LABON = false;
const WHO = { owner: { email: OW, role: 'admin' }, pm: { email: PM, role: 'staff' }, pmd: { email: PM, role: 'staff' }, super: { email: SU, role: 'staff' }, 'super-phone': { email: SU, role: 'staff' } };
H.onFn('costcodes-labor', ({ body, A }) => {
  if (!LABON) return { ok: true, jobs: {}, all: true };
  const a = FN._answer(WHO[A.name] || {}, body && typeof body === 'object' ? body : {}, LDATA({ users: H.cget('users'), projects: H.cget('projects'), costCodes: H.cget('gc_cost_codes') }));   /* the super's live punch (section E) stays out: the fixed punches above are the labor */
  return { status: a.statusCode, body: a.body };
});
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build: BUILD, mobile: !!mobile, dsf: 2, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, init: INIT }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._gcCostCodes && window._crm && (window._crm.projects || []).length >= 3 && (window._crm.expenses || []).length >= 5 && ((window._gcEstimatesState || []).length >= 2 || (window._crm.estimates || []).length >= 2) && (window._crm.changeOrders || []).length >= 2 && window._gcMeNow && window._gcMeNow.name), null, 90000);
  await sleep(3000);
  return c;
}
const mine = errs => errs.filter(e => /costcode|gccc|_gcCostCodes|gccl|_gcClockJob/i.test(e));
try {
  /* ════ B. the owner on the desk ════ */
  world();
  const A = await computer(OW, 'owner');
  ok('B1 the owner sees everything', await A.ev(() => { const s = window._gcCostCodes.state(); return s.allowed && s.all && s.admin; }), await A.ev(() => window._gcCostCodes.state()));
  await A.ev(() => window._navToJob('P1'));
  const btn = await H.waitFor(A, () => { const b = document.querySelector('.gc-a8-bar [data-mkt2="costcodes"] button'); return b ? { t: b.textContent, f: b.getAttribute('data-ccflag') } : null; }, null, 30000);
  ok('B2 🧰 Job tools → 💲 Cost codes with the amber badge', btn && /Cost codes/.test(btn.t) && btn.f === 'amber', btn);
  await A.ev(() => document.querySelector('.gc-a8-bar [data-mkt2="costcodes"] button').click());
  await H.waitFor(A, () => !!document.querySelector('#gccc-job .gccc-sumtable tbody tr'), null, 10000); await sleep(600);
  const sum = await A.ev(() => ({ rows: [...document.querySelectorAll('#gccc-job .gccc-sumtable tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ')), txt: document.querySelector('#gccc-job').innerText }));
  ok('B3 Budget vs actual by code, Unassigned row, totals, the same Spent as the job', sum.rows.some(r => /^09 29 00 Gypsum Board \$20,000\.00 \$18,000\.00/.test(r)) && sum.rows.some(r => /^Unassigned/.test(r)) && sum.rows.some(r => /^Total \$32,800\.00/.test(r)) && /same \$14,920\.00 as the job's Spent/.test(sum.txt), sum.rows);
  await shot(A, 'desktop-1-job-budget-vs-actual');
  await A.ev(() => document.querySelector('[data-cctab="asg"]').click()); await sleep(400);
  const asg = await A.ev(() => ({ sels: document.querySelectorAll('#gccc-job select[data-cckey]').length, co: !!document.querySelector('#gccc-job input[data-ccco="CO1"]'), qb: /from QuickBooks/.test(document.querySelector('#gccc-job').innerText), via: /from its sub contract/.test(document.querySelector('#gccc-job').innerText) }));
  ok('B4 Assign: estimate lines, the approved CO, sub contracts / POs and costs each have a code picker; where a code came from is shown', asg.sels >= 4 + 1 + 3 + 3 && asg.co && asg.qb && asg.via, asg);
  await shot(A, 'desktop-2-job-assign');
  const before = H.cget('projects').find(p => p.id === 'P1');
  await A.page().selectOption('#gccc-job select[data-cckey="exp:X3"]', '09 22 16');
  await A.page().selectOption('#gccc-job select[data-cckey="co:CO1"]', '09 22 16');
  await A.page().fill('#gccc-job input[data-ccco="CO1"]', '2500'); await A.page().press('#gccc-job input[data-ccco="CO1"]', 'Tab');
  const saved = await H.waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && p.ccMap && p.ccMap['exp:X3'] === '09 22 16' && p.ccMap['co:CO1'] === '09 22 16' && p.ccCoCost && p.ccCoCost.CO1 === 2500 ? true : null; }, null, 8000);
  if (!saved) console.log('  (local after picks)', JSON.stringify(await A.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return { m: p.ccMap, c: p.ccCoCost, aut: !!(window._gcAut && window._gcAut.saveProject) }; })));
  let cloudP1 = {};
  for (let i = 0; i < 100; i++) { cloudP1 = H.cget('projects').find(p => p.id === 'P1') || {}; if (cloudP1.ccMap && cloudP1.ccMap['exp:X3'] && cloudP1.ccCoCost) break; await sleep(300); }
  const core4 = l => JSON.stringify((l || []).map(x => [x.id, x.pid, x.amt, x.status, x.costCode || '', Object.keys(x).filter(k => /^cc/.test(k)).join()]));   /* the CRM's own automations may stamp other fields (_docFiled …) */
  ok('B5 picks saved on the job (ccMap, ccCoCost) and reach the cloud; the job\'s other fields untouched; expenses / COs not rewritten', saved && cloudP1.ccMap && cloudP1.ccMap['exp:X3'] === '09 22 16' && cloudP1.ccCoCost && cloudP1.ccCoCost.CO1 === 2500
    && cloudP1.contract === before.contract && JSON.stringify(cloudP1.subs) === JSON.stringify(before.subs) && core4(H.cget('expenses')) === core4(EXPS) && core4(H.cget('cos')) === core4(COS), { saved, ccMap: cloudP1.ccMap, ccCoCost: cloudP1.ccCoCost });
  const rep1 = await A.ev(() => { const r = window._gcCostCodes.report('P1'); const b = r.codes.find(x => x.code === '09 22 16'); return { budget: b.budget, actual: b.actual, un: r.codes.find(x => !x.code).actual }; });
  ok('B6 the report follows: 09 22 16 budget 8,500 (incl. the CO), actual 5,920; Unassigned emptied of that cost', rep1.budget === 8500 && rep1.actual === 5920 && rep1.un === 0, rep1);
  const [dl] = await Promise.all([A.page().waitForEvent('download', { timeout: 8000 }).catch(() => null), A.ev(() => document.querySelector('#gccc-job [data-cccsv="job"]').click())]);
  let csvTxt = ''; if (dl) { const p = await dl.path().catch(() => null); if (p) csvTxt = fs.readFileSync(p, 'utf8'); }
  ok('B7 ⬇ CSV downloads the job report', dl && /cost-codes-Demo-Clinic-Build-out\.csv/.test(dl.suggestedFilename()) && /09 22 16,Non-Structural Metal Framing,8500\.00/.test(csvTxt), dl && dl.suggestedFilename());
  /* 💎 → Jobs over budget */
  const hub = await A.ev(() => { try { document.dispatchEvent(new CustomEvent('gc-hub-open', { detail: { panel: (function(){ var p = document.createElement('div'); p.className = 'gc-hub-panel'; p.id = 'gccc-test-panel'; document.body.appendChild(p); return p; })() } })); } catch (e) {} return !!document.querySelector('#gccc-test-panel [data-gccc-hub="list"]'); });
  ok('B8 💎 menu carries "Jobs over budget" and the code list', hub);
  await A.ev(() => { document.querySelector('#gccc-test-panel [data-gccc-hub="list"]').click(); document.getElementById('gccc-test-panel').remove(); });
  await H.waitFor(A, () => !!document.querySelector('#gccc-list'), null, 5000); await sleep(500);
  const lst = await A.ev(() => document.querySelector('#gccc-list').innerText);
  ok('B9 company-wide list: both flagged jobs (P2 red first), the bid-only job not counted', /Demo Office Refresh/.test(lst) && /Demo Clinic Build-out/.test(lst) && lst.indexOf('Demo Office Refresh') < lst.indexOf('Demo Clinic Build-out') && !/Demo Bid Only/.test(lst) && /2 flagged/.test(lst), lst.slice(0, 600));
  await shot(A, 'desktop-3-jobs-over-budget');
  /* 🏷 the code list */
  await A.ev(() => document.querySelector('#gccc-list [data-cccodes]').click());
  await H.waitFor(A, () => !!document.querySelector('#gccc-codes [data-ccnewc]'), null, 6000); await sleep(800);
  await A.page().fill('#gccc-codes [data-ccnewc]', '099100'); await A.page().fill('#gccc-codes [data-ccnewn]', 'Painting');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccadd]').click()); await sleep(200);
  const dup = await A.ev(() => document.querySelector('#gccc-codes .gccc-note').innerText);
  await A.page().fill('#gccc-codes [data-ccnewc]', '09 97 00'); await A.page().fill('#gccc-codes [data-ccnewn]', 'Special Wall Surfacing');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccadd]').click()); await sleep(200);
  await A.page().fill('#gccc-codes [data-ccwarn]', '85'); await A.page().press('#gccc-codes [data-ccwarn]', 'Tab'); await sleep(200);
  await A.ev(() => document.querySelector('#gccc-codes [data-ccarc="13 00 00"]').click()); await sleep(200);
  await A.page().selectOption('#gccc-codes select[data-ccperson="demo crew"]', '09 91 00'); await sleep(200);
  await shot(A, 'desktop-4-code-list');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccsave]').click());
  const doc = await (async () => { for (let i = 0; i < 40; i++) { const d = H.cget('gc_cost_codes'); if (d) return d; await sleep(200); } return null; })();
  ok('B10 a duplicate code is refused in the page', /already on the list/.test(dup), dup);
  ok('B11 💾 Save → gc_cost_codes: the new code, the 85 % threshold, the archived code kept (never deleted)', doc && doc.codes.some(c => c.code === '09 97 00' && c.name === 'Special Wall Surfacing') && doc.warnPct === 85 && doc.codes.some(c => c.code === '13 00 00' && c.archived === true) && doc.codes.length === C.SEED.length + 1 && doc.people && doc.people['demo crew'] === '09 91 00', doc && { n: doc.codes.length, w: doc.warnPct, p: doc.people });
  ok('B12 owner: no page errors from this patch, no browser dialogs', mine(A.errs).length === 0 && A.dialogs.length === 0, { e: mine(A.errs), d: A.dialogs });
  await A.close();

  /* ════ C. the PM on the phone ════ */
  const P = await computer(PM, 'pm', true);
  const st = await P.ev(() => window._gcCostCodes.state());
  ok('C1 the PM is allowed, not company-wide, not an admin; he reads the saved list (85 %)', st.allowed && !st.all && !st.admin, st);
  await P.ev(() => window._gcCostCodes.load(true)); await sleep(500);
  ok('C2 …the saved list reaches him', await P.ev(() => window._gcCostCodes.doc().warnPct === 85 && window._gcCostCodes.doc().codes.some(c => c.code === '09 97 00')));
  const can = await P.ev(() => ({ p1: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P1')), p2: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P2')), open2: !!window._gcCostCodes.open('P2') }));
  ok('C3 his own job yes; the other PM\'s job no (and it will not open)', can.p1 && !can.p2 && !can.open2, can);
  await P.ev(() => { window._gcCostCodes.open('P1'); }); await H.waitFor(P, () => !!document.querySelector('#gccc-job .gccc-cards .gccc-card'), null, 8000); await sleep(600);
  const ph = await P.ev(() => ({ cards: document.querySelectorAll('#gccc-job .gccc-cards .gccc-card').length, wide: document.documentElement.scrollWidth <= window.innerWidth + 1, box: document.querySelector('#gccc-job .gccc-box').getBoundingClientRect().width }));
  ok('C4 phone: one card per code, no sideways scroll', ph.cards >= 3 && ph.wide && ph.box <= 390, ph);
  await shot(P, 'phone-1-job-cost-codes');
  await P.ev(() => document.querySelector('[data-cctab="asg"]').click()); await sleep(400);
  await shot(P, 'phone-2-assign');
  await P.ev(() => { document.querySelector('#gccc-job').remove(); window._gcCostCodes.openList(); }); await sleep(600);
  const pl = await P.ev(() => document.querySelector('#gccc-list').innerText);
  ok('C5 his over-budget list: his job only', /your jobs/.test(pl) && /Demo Clinic Build-out/.test(pl) && !/Demo Office Refresh/.test(pl), pl.slice(0, 400));
  await shot(P, 'phone-3-jobs-over-budget');
  await P.ev(() => window._gcCostCodes.openCodes()); await sleep(800);
  ok('C6 the code list is read-only for him (no Save, no Add)', await P.ev(() => !!document.querySelector('#gccc-codes') && !document.querySelector('#gccc-codes [data-ccsave]') && !document.querySelector('#gccc-codes [data-ccadd]')));
  ok('C7 PM: no page errors from this patch, no browser dialogs', mine(P.errs).length === 0 && P.dialogs.length === 0, { e: mine(P.errs), d: P.dialogs });
  await P.close();

  LABON = true;
  /* ════ D. a superintendent ════ */
  const S = await computer(SU, 'super');
  const ss = await S.ev(() => ({ st: window._gcCostCodes.state(), o: !!window._gcCostCodes.open('P1'), l: !!window._gcCostCodes.openList(), c: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P1')) }));
  ok('D1 a superintendent: not allowed, nothing opens', !ss.st.allowed && !ss.o && !ss.l && !ss.c, ss);
  ok('D2 no page errors from this patch, no browser dialogs', mine(S.errs).length === 0 && S.dialogs.length === 0, { e: mine(S.errs), d: S.dialogs });

  /* ════ E. the superintendent clocks in (desk) ════ */
  const first = await H.waitFor(S, async () => { const r = await window._gcClockJob.punch(); return r && Array.isArray(r.jobSegs) && r.jobSegs.length ? r : null; }, null, 45000);
  ok('E1 clocked in on today\'s scheduled job, with the code from its trade', first && first.jobSegs[0].pid === 'P1' && first.jobSegs[0].code === '09 29 00' && first.jobSegs[0].at === first.clockIn && !first.clockOut, first);
  const pill = await H.waitFor(S, () => { const p = document.getElementById('gccl-pill'); return p ? p.innerText.replace(/\s+/g, ' ') : null; }, null, 8000);
  ok('E2 "⏱ On: Demo Clinic Build-out · Switch" on the desk', /On:\s*Demo Clinic Build-out\s*· Switch/.test(pill || ''), pill);
  await shot(S, 'desktop-5-clock-pill');
  /* he started at midnight in this made-up day, so the switch is a new segment whatever the time is now */
  await S.ev(async () => { const tc = window._gcTimeClock, l = await tc.list(), r = l.find(x => x.user === tc.user() && x.date === tc.today() && !x.manual && !x.emergency); r.clockIn = r.actualIn = '00:00'; r.jobSegs[0].at = '00:00'; r.updatedAt = new Date().toISOString(); await tc.save(l); });
  await S.ev(() => document.getElementById('gccl-pill').click());
  await H.waitFor(S, () => !!document.querySelector('#gccl-sheet [data-gccljob="P2"]'), null, 6000); await sleep(300);
  const sh = await S.ev(() => ({ t: document.querySelector('#gccl-sheet').innerText, jobs: [...document.querySelectorAll('#gccl-sheet [data-gccljob]')].map(b => b.getAttribute('data-gccljob')) }));
  ok('E3 the job sheet: today\'s scheduled job first (marked now), his other job, and "No job"', sh.jobs[0] === 'P1' && sh.jobs.includes('P2') && sh.jobs.includes('') && /✓ now/.test(sh.t) && !/\$/.test(sh.t), sh);
  await shot(S, 'desktop-6-clock-switch-sheet');
  const hm = await S.ev(() => window._gcTimeClock.nowHM());
  await S.ev(() => document.querySelector('#gccl-sheet [data-gccljob="P2"]').click());
  const two = await H.waitFor(S, async () => { const r = await window._gcClockJob.punch(); return r && r.jobSegs && r.jobSegs.length === 2 ? r : null; }, null, 8000);
  let own = null; for (let i = 0; i < 40; i++) { const l = H.cget('gc_timeclock_super_e_example_test'); own = Array.isArray(l) ? l.find(x => x.id === (two || {}).id) : null; if (own && own.jobSegs && own.jobSegs.length === 2) break; await sleep(250); }
  ok('E4 switching = the first job ends now, the new one starts now — still one punch; saved to his own time-clock key in the cloud', two && two.jobSegs[0].pid === 'P1' && two.jobSegs[1].pid === 'P2' && two.jobSegs[1].by === 'switch' && two.jobSegs[1].at >= hm && !two.clockOut && own && own.jobSegs.length === 2 && own.clockIn === '00:00', { two, own });
  const pill2 = await S.ev(() => document.getElementById('gccl-pill') && document.getElementById('gccl-pill').innerText);
  const sfn = await S.ev(() => fetch('/.netlify/functions/costcodes-labor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.status));
  ok('E5 the pill follows the switch; the labor server refuses him (403)', /Demo Office Refresh/.test(pill2 || '') && sfn === 403, { pill2, sfn });
  ok('E6 superintendent: no page errors from this patch, no browser dialogs', mine(S.errs).length === 0 && S.dialogs.length === 0, { e: mine(S.errs), d: S.dialogs });
  /* reload: he stays clocked in, on the same job, with the switch */
  await S.page().reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  const re = await H.waitFor(S, async () => { if (!window._gcClockJob) return null; const p = document.getElementById('gccl-pill'), r = await window._gcClockJob.punch(); return p && r ? { t: p.innerText.replace(/\s+/g, ' '), out: r.clockOut, n: (r.jobSegs || []).length } : null; }, null, 60000);
  let ownR = null; { const l = H.cget('gc_timeclock_super_e_example_test'); ownR = Array.isArray(l) ? l.find(x => x.id === (two || {}).id) : null; }
  ok('E7 after a reload he is still clocked in (no clock-out written), still on Demo Office Refresh, with "Switch"', re && !re.out && re.n === 2 && /Demo Office Refresh\s*· Switch/.test(re.t) && ownR && !ownR.clockOut, { re, cloudOut: ownR && ownR.clockOut });
  await S.ev(() => { if (!document.querySelector('#gccl-sheet')) document.getElementById('gccl-pill').click(); }); await H.waitFor(S, () => !!document.querySelector('#gccl-sheet [data-gccltout]'), null, 6000);
  await S.ev(() => document.querySelector('#gccl-sheet [data-gccltout]').click());
  const outR = await H.waitFor(S, async () => { const r = await window._gcClockJob.punch(); return r && r.clockOut ? r : null; }, null, 8000);
  await sleep(600);
  let ownO = null; for (let i = 0; i < 40; i++) { ownO = (H.cget('gc_timeclock_super_e_example_test') || []).find(x => x.id === (outR || {}).id); if (ownO && ownO.clockOut) break; await sleep(250); }
  ok('E8 "⏹ Clock out for today" clocks him out (saved to the cloud) and the pill goes away', outR && outR.clockOutBy === 'tap' && ownO && ownO.clockOut === outR.clockOut && await S.ev(() => !document.getElementById('gccl-pill')), { outR: outR && outR.clockOut, cloud: ownO && ownO.clockOut });
  await S.close();
  /* back to "clocked in" for the phone part (the office could do the same in Timesheets) */
  H.cset('gc_timeclock_super_e_example_test', (H.cget('gc_timeclock_super_e_example_test') || []).map(x => x.id === (two || {}).id ? Object.assign({}, x, { clockOut: '', clockOutBy: undefined, updatedAt: new Date(Date.now() + 1000).toISOString() }) : x));

  /* an earlier day left open (no clock-out, no activity the server could use) — the next open closes it at 5 PM, for the office to check */
  const OLD = { id: 'TSOLD', user: 'Demo Super', date: DAYS_AGO(2), clockIn: '07:10', clockOut: '', manual: false, updatedAt: ago(2), savedAt: ago(2) };
  H.cset('gc_timeclock_super_e_example_test', (H.cget('gc_timeclock_super_e_example_test') || []).concat([OLD]));

  /* ════ F. the same superintendent on the phone ════ */
  const F2 = await computer(SU, 'super-phone', true);
  const fp = await H.waitFor(F2, () => { const p = document.getElementById('gccl-pill'); return p ? { t: p.innerText.replace(/\s+/g, ' '), r: p.getBoundingClientRect().toJSON() } : null; }, null, 45000);
  ok('F1 phone: the pill shows the job he is on now and fits the screen', fp && /Demo Office Refresh/.test(fp.t) && fp.r.right <= 390 && fp.r.left >= 0, fp);
  await shot(F2, 'phone-4-clock-pill');
  await F2.ev(() => document.getElementById('gccl-pill').click()); await H.waitFor(F2, () => !!document.querySelector('#gccl-sheet [data-gccljob]'), null, 6000); await sleep(300);
  const fw = await F2.ev(() => ({ wide: document.documentElement.scrollWidth <= window.innerWidth + 1, t: document.querySelector('#gccl-sheet').innerText }));
  ok('F2 phone: the job sheet, today\'s jobs in order, no sideways scroll', fw.wide && /12:00 AM Demo Clinic Build-out → \d+:\d\d [AP]M Demo Office Refresh/.test(fw.t), fw);
  await shot(F2, 'phone-5-clock-sheet');
  let old = null; for (let i = 0; i < 160; i++) { old = (H.cget('gc_timeclock_super_e_example_test') || []).find(x => x.id === 'TSOLD'); if (old && old.clockOut) break; await sleep(250); }
  ok('F4 safety net: a punch left open from an earlier day is closed at 5:00 PM on the next open and flagged for the office (kept, not deleted)', old && old.clockOut === '17:00' && old.autoOut === true && old.needsReview === true && old.autoOutBy === 'next-open' && old.clockIn === '07:10', old);
  /* the field ⏱ "Clock out" tile: ends the Site Book day AND clocks him out (one toast) */
  await F2.ev(() => { const o = document.getElementById('gccl-sheet'); if (o) o.remove(); window._gcRP.site().day.start('P1', {}); window._gcField.render(); });
  const tl = await H.waitFor(F2, () => { const b = document.querySelector('button[data-ra-a="clock"]'); return b && /Clock out/.test(b.innerText) ? b.innerText : null; }, null, 10000);
  await F2.ev(() => document.querySelector('button[data-ra-a="clock"]').click());
  const tOut = await H.waitFor(F2, async () => { const r = await window._gcClockJob.punch(); return r && r.clockOut ? r : null; }, null, 8000);
  await sleep(500);
  const tst = await F2.ev(() => ({ toast: [...document.querySelectorAll('.gccl-toast')].map(x => x.textContent).join(' | '), ended: !!(window._gcField.day('P1') || {}).ended, pill: !!document.getElementById('gccl-pill'), label: (document.querySelector('button[data-ra-a="clock"]') || {}).innerText || '' }));
  await shot(F2, 'phone-6-clocked-out');
  let tCl = null; for (let i = 0; i < 40; i++) { tCl = (H.cget('gc_timeclock_super_e_example_test') || []).find(x => x.id === (tOut || {}).id); if (tCl && tCl.clockOut) break; await sleep(250); }
  ok('F5 the field "⏱ Clock out" tile ends the Site Book day and clocks him out (cloud), one in-page toast; the pill goes away', tl && tOut && tOut.clockOutBy === 'tap' && tst.ended && !tst.pill && /Clocked out at \d\d:\d\d — day ended on Demo Clinic Build-out/.test(tst.toast) && tCl && tCl.clockOut === tOut.clockOut && F2.dialogs.length === 0, { tl, out: tOut && tOut.clockOut, tst, cloud: tCl && tCl.clockOut });
  ok('F3 no page errors from this patch, no browser dialogs', F2.errs.filter(e => /gccl|_gcClockJob|costcode|gccc/i.test(e)).length === 0 && F2.dialogs.length === 0, F2.errs.slice(0, 3));
  await F2.close();

  /* ════ G. the PM sees labor $ by code on his job ════ */
  H.cset('expenses', (H.cget('expenses') || []).concat([X6]));   /* a payroll labor row in a week the time clock covers */
  const G = await computer(PM, 'pmd');
  ok('G0 a PM gets no clock pill (no time sheet)', await G.ev(() => !document.getElementById('gccl-pill')));
  await G.ev(() => window._gcCostCodes.open('P1'));
  const lab = await H.waitFor(G, () => { const r = window._gcCostCodes.report('P1'); return r && r.labor ? { lab: r.labor, by: Object.fromEntries(r.codes.map(b => [b.code, b.actual])), tot: r.total.actual, ph: r.payrollHidden.n } : null; }, null, 15000);
  ok('G1 labor joins Actual by code: 09 29 00 + $364 (incl. OT), 09 91 00 $66 (his default code), 🚨 $96 unassigned; the week\'s payroll row not counted twice; total $15,446', lab && lab.by['09 29 00'] === 9364 && lab.by['09 91 00'] === 66 && lab.by[''] === 96 && lab.tot === 15446 && lab.lab.cost === 526 && lab.ph === 1, lab && { by: lab.by, tot: lab.tot, ph: lab.ph });
  ok('G2 no rate and no $ per person reach the PM\'s page (hours per person only)', lab && lab.lab.segs.length === 6 && lab.lab.segs.every(x => x.amt == null && !('rate' in x)) && !/rate/i.test(JSON.stringify(lab.lab)));
  await sleep(400);
  const gt = await G.ev(() => document.querySelector('#gccc-job').innerText);
  ok('G3 the summary says where labor comes from (incl. the OT premium); "1 payroll labor row hidden — counted from time clock", no toggle for a PM', /time-clock labor \(\$526\.00, 18 h, incl\. \$18\.00 OT premium/.test(gt) && /not costed/.test(gt) && /1 payroll labor row hidden — counted from time clock/.test(gt) && await G.ev(() => !document.querySelector('#gccc-job [data-ccpay]')), gt.slice(-900));
  await shot(G, 'desktop-7-labor-summary');
  await G.ev(() => document.querySelector('[data-cctab="asg"]').click()); await sleep(400);
  const ga = await G.ev(() => ({ n: document.querySelectorAll('#gccc-job select[data-cckey^="lab:"]').length, t: document.querySelector('#gccc-job').innerText, dollarCol: [...document.querySelectorAll('#gccc-job th')].some(th => /labor \$/i.test(th.textContent)) }));
  ok('G4 Assign → "⏱ Labor from the time clock": person, date, hours and a code picker per segment; no $ per person', ga.n === 6 && !ga.dollarCol && /Labor from the time clock/.test(ga.t) && /salary — not costed/.test(ga.t) && /from the schedule/.test(ga.t) && /person's default/.test(ga.t), { n: ga.n });
  await G.ev(() => { const s = document.querySelector('#gccc-job select[data-cckey="lab:TD:0"]'); s.scrollIntoView({ block: 'center' }); });
  await shot(G, 'desktop-8-labor-assign');
  await G.page().selectOption('#gccc-job select[data-cckey="lab:TD:0"]', '09 22 16');
  const moved = await H.waitFor(G, () => { const r = window._gcCostCodes.report('P1'); const b = r.codes.find(x => x.code === '09 22 16'); const u = r.codes.find(x => !x.code); return b && b.actual === 6016 && (!u || u.actual === 0) ? { b: b.actual } : null; }, null, 15000);
  const call = G.fn.filter(x => x.name === 'costcodes-labor').pop();
  let pc = {}; for (let i = 0; i < 60; i++) { pc = H.cget('projects').find(p => p.id === 'P1') || {}; if (pc.ccMap && pc.ccMap['lab:TD:0']) break; await sleep(250); }
  ok('G5 a labor code pick saves on the job and the $ moves (09 22 16 → $6,016; the server got the pick)', moved && call && call.body && call.body.map && call.body.map.P1 && call.body.map.P1['lab:TD:0'] === '09 22 16' && pc.ccMap && pc.ccMap['lab:TD:0'] === '09 22 16', { moved, map: call && call.body && call.body.map, cloud: pc.ccMap && pc.ccMap['lab:TD:0'] });
  const other = await G.ev(() => fetch('/.netlify/functions/costcodes-labor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pids: ['P2'] }) }).then(r => r.json()));
  ok('G6 the other PM\'s job is not answered to him', other && other.ok && !other.jobs.P2, other);
  ok('G7 PM: no page errors from this patch, no browser dialogs', mine(G.errs).length === 0 && G.dialogs.length === 0, { e: mine(G.errs), d: G.dialogs });
  await G.close();
} catch (e) { ok('no exception', false, String(e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
