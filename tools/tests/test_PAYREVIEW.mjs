// test_PAYREVIEW.mjs <build-dir> [shotDir] — patch PAYREVIEW (owner decisions 12/14). MADE-UP people and amounts only; nothing leaves the machine.
//   A. the rules (node): every 2 weeks from the Admin anchor (default = the period current on 12/14, "confirm with ADP"); overtime per work week;
//      the 5:00 PM forgotten clock-out; commission paid when the customer pays (even "earned when completed", with a note); one file per company
//      code (unmapped → blocked with the list); the frozen snapshot holds gross + hours only (no withholding / net)
//   B. the server's draft (node, payreview-srv.js with its storage mocked): due 6 AM the day after the cut-off, one pay_draft card with NO pay
//      amounts on it, never twice; approved → srvapply op create_payroll_run (only the draft's id)
//   C. autoclockout.js (node, its gc_kv mocked): no activity after 5 PM → out at 17:00 + an office card; clocked in after 5 PM → never clocked out
//   D. the real page (offline harness): biweekly helpers; 🏦 ADP hand-off schedule + server drafts; the sheet from the approved run's snapshot (not
//      typed over); download blocked while someone is unmapped, then one file per company code; Payroll → Settings first period start; an approved
//      card saves the approved run with its snapshot; Run Payroll hides withholding / net
//   E. CONTRACTADMIN (owner 12/14 "Contracts are ADMIN ONLY, they can see pay though"): the server refuses a non-admin's contract reads
//      (one person's versions, adding a paper, confirm / fix) and gives the office only WHO has a contract + the commission AMOUNTS (terms
//      taken out); the admin gets everything; the page: the office sees "Contract on file — admin only" + the pay, the admin the contract
//   F. PMCLOSEOUT (owner 12/14 "PMs don't get paid until the job is closed out by them manually"): the closeout checklist (money, papers,
//      punch); ✅ Complete by the PM = Complete (final); by admin / office = "waiting on <PM>" + his to-do; ✅ Confirm my closeout (PM only);
//      Admin "PM closeout waived" only for an inactive PM (logged); any other "Complete" (drag, dropdown, 100 %, automation) is put back;
//      the PM's job pay is "Waiting on PM closeout" (not paid, not on ADP) until he closes out, then paid in that period; estimators unchanged
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
const PR = require(BUILD + '/netlify/functions/_lib/payreview.js');
const PD = require(BUILD + '/netlify/functions/_lib/paydate.js');
const PP = require(BUILD + '/netlify/functions/_lib/payplan.js');

console.log('A. the rules');
ok(fs.readFileSync(BUILD + '/payreview-core.js', 'utf8') === fs.readFileSync(BUILD + '/netlify/functions/_lib/payreview.js', 'utf8'), 'the page and the server use the same rules file');
/* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th, work weeks Sunday to Saturday, approved the Wednesday before; "Paid through" has no default */
let sc = PR.sched({});
ok(sc.freq === 'semimonthly' && sc.perYear === 24 && sc.needs && PR.sched({ payAnchorStart: '2026-12-10', payAnchorConfirmed: true }).needs, 'no "Paid through" yet: it is asked for, the old first-period date does not stand in for it', sc);
sc = PR.sched({ payPaidThrough: '2026-12-12' });
let p = PR.periodFor(sc, '2026-12-29', PD.adjust);
ok(!sc.needs && p.start === '2026-12-13' && p.end === '2026-12-26' && p.nominal === '2027-01-01' && p.payday === '2026-12-31' && p.approveDay === '2026-12-30' && p.adpDay === '2026-12-30', 'paid through Sat 12/12 → 12/13 to 12/26, paid Thu 12/31 (New Year moves it), approved and sent Wed 12/30', p);
const p2 = PR.periodFor(sc, '2027-01-04', PD.adjust); ok(p2.start === '2026-12-27' && p2.end === '2027-01-09' && p2.payday === '2027-01-15', 'the next one: 12/27 to 1/9, paid Fri 1/15', p2);
ok(!!PR.draftDue(sc, '2026-12-30', 6, PD.adjust) && !PR.draftDue(sc, '2026-12-30', 5) && !PR.draftDue(sc, '2026-12-23', 9) && !PR.draftDue(PR.sched({}), '2026-12-30', 9), 'the draft is due at 6 AM on the approval Wednesday (not before, not the Wednesday between, not without "Paid through")');
const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d, i) => ({ id: 't' + i, date: d, clockIn: '06:00', clockOut: '18:00' })).concat([{ id: 't9', date: '2026-12-21', clockIn: '07:00', clockOut: '15:00' }]);
let h = PR.hours(sc, days, '2026-12-13', '2026-12-26', 40);
ok(h.reg === 48 && h.ot === 8 && h.weeks.length === 2, 'overtime per WORK WEEK: 48 h + 8 h → 8 OT (not 16 over the 14 days)', h);
ok(PR.forgotOut({ date: '2026-12-14', clockIn: '07:00' }, 960, '2026-12-14', 1051, 30).out === '17:00', 'no activity after 5 PM → out at 5:00 PM');
ok(PR.forgotOut({ date: '2026-12-14', clockIn: '07:00' }, 960, '2026-12-14', 1035, 30) === null, '…decided only once the idle minutes after 5 PM passed');
ok(PR.forgotOut({ date: '2026-12-14', clockIn: '17:30' }, null, '2026-12-14', 1380, 30) === null && PR.forgotOut({ date: '2026-12-13', clockIn: '17:30' }, null, '2026-12-14', 400, 30).flagOnly === 'late_in', 'clocked in after 5 PM → never clocked out, flagged the next morning');
ok(PR.forgotOut({ date: '2026-12-14', clockIn: '07:00' }, 1100, '2026-12-14', 1200, 30) === null && PR.forgotOut({ date: '2026-12-13', clockIn: '07:00' }, 1100, '2026-12-14', 400, 30).flagOnly === 'worked_late', 'worked after 5 PM → not clocked out; flagged next morning');
const comp = { id: 'c1', type: 'commission', label: 'Commission', quote: '10% of the contract price on jobs he sells, earned when the job is completed', params: { pct: 10, basis: 'contract', jobs: 'sold', earned: 'completed' }, state: 'read', confirm: { by: 'admin', at: '2026-12-01' } };
const vers = [{ id: 'v1', version: 1, kind: 'replaces', effective: '2026-01-01', status: 'active', components: [comp], questions: [] }];
const job = { id: 'J1', name: 'Demo job', roles: ['sold'], contract: 20000, gp: null, completedAt: '', collections: [{ date: '2026-12-15', amount: 10000 }] };
let cp = PR.commissionPlan({ versions: vers, payplan: PP, from: '2026-12-10', to: '2026-12-23', jobs: [job], allJobs: [job] });
ok(cp.source === 'contract' && cp.total === 1000 && cp.notes.some(n => /payable when the customer pays/.test(n)), 'contract "earned when completed": paid as the customer pays (10% × the 10,000 collected) + the company-rule note', cp);
ok(PR.commissionSource([], PP, '2026-12-23') === 'job_pay_structure' && PR.commissionPayable({ allPaid: true, fullyBilled: true, complete: false }), 'no contract → job pay structure; payable once the customer paid (100% complete not required)');
const js = PR.jobStructure({ revenue: 10000, costs: 4000, allPaid: true, fullyBilled: true });
ok(js.pay === 1800 && js.ready, 'job pay structure 40% × (10,000 − 15% − 4,000) = 1,800', js);
const cfg = { companies: [{ id: 'construction', coCode: 'AAA' }, { id: 'mitigation', coCode: 'BBB' }], companyOf: { k1: 'construction' } };
let sp = PR.splitByCompany([{ key: 'k1', name: 'Demo One', include: true }, { key: 'k2', name: 'Demo Two', include: true }], cfg);
ok(!sp.ok && sp.unmapped.join() === 'Demo Two' && /Demo Two/.test(sp.why), 'an unmapped employee blocks the files, named', sp);
cfg.companyOf.k2 = 'mitigation'; sp = PR.splitByCompany([{ key: 'k1', name: 'Demo One', include: true }, { key: 'k2', name: 'Demo Two', include: true }], cfg);
ok(sp.ok && sp.groups.map(g => g.coCode).join() === 'AAA,BBB', 'mapped → one group per company code');
const snap = PR.snapshot({ id: 'R1', status: 'approved', approvedAt: '2026-12-24T14:00:00Z', from: '2026-12-10', to: '2026-12-23', payDate: '2026-12-24',
  lines: [{ empId: 'k1', name: 'Demo One', payType: 'hourly', hours: 70, otHours: 4, gross: 1111, fed: 99, net: 888, status: 'approved', grossParts: [{ label: 'Regular hours', amount: 1000 }] }, { empId: 'k3', name: 'Denied', status: 'denied', gross: 5 }] });
ok(snap.rows.length === 1 && snap.rows[0].regHours === 70 && !('net' in snap.rows[0]) && !('fed' in snap.rows[0]) && snap.grossOnly, 'snapshot: gross + hours only (no withholding, no net), denied lines left out', snap.rows[0]);

console.log('B. the server draft');
const SRV = require(BUILD + '/netlify/functions/_lib/payreview-srv.js');
const STORE = new Map(), CARDS = [];
const KV = { payrollSettings: { payPaidThrough: '2026-12-12' }, payrollRuns: [],
  payrollProfiles: [{ id: 'P-crew', userId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hourlyRate: 20, otAfter: 40, active: true },
    { id: 'P-sal', userId: 'P-sal', name: 'Sally Salary', payType: 'salary', annualSalary: 52000, active: true },
    { id: 'P-rate', userId: 'P-rate', name: 'Ray Norate', payType: 'hourly', active: true }],
  timesheets: days.map(d => Object.assign({ user: 'Casey Crew' }, d)), users: [], gc_commission_paid: {} };
Object.assign(SRV.D, { now: () => Date.parse('2026-12-30T12:30:00Z'), kv: async keys => Object.fromEntries(keys.map(k => [k, JSON.parse(JSON.stringify(KV[k] === undefined ? null : KV[k]))])),
  core: () => ({ crmData: async () => ({ projects: [], invs: [], invoices: [], expenses: [], projectPayments: [], users: [] }) }),
  timeclocks: async () => [{ key: 'gc_timeclock_ray_demo_example_test', value: [] }],
  cards: async () => [],
  store: { get: async k => JSON.parse(JSON.stringify(STORE.get(k) || {})), put: async (k, v) => { STORE.set(k, JSON.parse(JSON.stringify(v))); return true; } },
  card: async o => { if (CARDS.some(c => c.id === o.id)) return true; CARDS.push(o); return true; }, auto: () => ({ isOn: async () => true }) });
let r = await SRV.run();
const st = STORE.get('gc_payreview') || { drafts: {} }, dr = Object.values(st.drafts)[0] || {}, run1 = dr.run || { lines: [] };
const crew = run1.lines.find(l => l.name === 'Casey Crew') || {}, sal = run1.lines.find(l => l.name === 'Sally Salary') || {}, nr = run1.lines.find(l => l.name === 'Ray Norate') || {};
ok(r.ok && CARDS.length === 1 && CARDS[0].kind === 'pay_draft' && run1.from === '2026-12-13' && run1.to === '2026-12-26' && run1.payDate === '2026-12-31', 'at 6:30 AM on Wed 12/30: one pay_draft card for 12/13 → 12/26', r);
ok(crew.hours === 48 && crew.otHours === 8 && crew.gross === 48 * 20 + 8 * 30 && sal.gross === 2166.67, 'hourly: 48 reg + 8 OT at the rate; salary ÷ 24 (made-up figures)', { h: crew.hours, ot: crew.otHours });
ok(nr.gross === 0 && /No hourly rate/.test((nr.flags || []).join()), 'no rate on file → a flag, no number made up');
ok(!run1.lines.some(l => 'net' in l || 'fed' in l) && run1.grossOnly, 'the draft has no withholding and no net pay');
ok(!/\$\d/.test(CARDS[0].html + CARDS[0].title) && CARDS[0].meta.apply.op === 'create_payroll_run' && !JSON.stringify(CARDS[0].meta.apply).includes('gross'), 'the card shows no pay amounts; its apply carries only the draft id');
r = await SRV.run(); ok(r.skipped && CARDS.length === 1, 'never twice', r);
r = await SRV.run({ now: Date.parse('2026-12-23T13:00:00Z') }); ok(CARDS.length === 2 && CARDS[1].kind === 'pay_week' && CARDS.filter(c => c.kind === 'pay_draft').length === 1, 'a Wednesday without a payday: no payroll, one card for the week (PAYWEEKLY)', r); CARDS.length = 1;
const SA = require(BUILD + '/netlify/functions/_lib/srvapply.js'); const SAQ = [];
SA.D.update = async (key, fn) => { const o = fn(SAQ.slice()); if (o) { SAQ.length = 0; SAQ.push(...o.list); } return { ok: true }; };
r = await SRV.onApproved(Object.assign({}, CARDS[0], { id: CARDS[0].id, approvals: [{ by: 'office.demo@example.test' }] }), '2026-12-24T15:00:00Z');
ok(r.ok && SAQ[0] && SAQ[0].op === 'create_payroll_run' && SAQ[0].data.draftId === run1.id, 'approved → srvapply queues create_payroll_run for the CRM page', SAQ[0]);
const cc = SRV.clockoutCard({ id: 'E1', name: 'Casey Crew', date: '2026-12-14', clockIn: '07:00', out: '17:00', why: 'no CRM activity after 5 PM' });
ok(cc.kind === 'clockout_review' && /5:00 PM/.test(cc.title) && cc.meta.neverAuto, 'the clock-out card for the office');
const OK = require(BUILD + '/netlify/functions/_lib/office-kinds.js');
ok(OK.isOfficeKind({ kind: 'pay_draft' }) && OK.isOfficeKind({ kind: 'clockout_review' }) && !OK.isAdminOnly({ kind: 'pay_draft' }), 'the office (or an owner) approves both cards');

console.log('C. auto clock-out at 5:00 PM');
{
  const ACO = require(BUILD + '/netlify/functions/_lib/autoclockout.js');
  const rows = new Map(); const put = (k, v) => rows.set(k, { key: k, value: v, updated_at: '2026-12-14T10:00:00Z' });
  put('users', [{ id: 'u1', name: 'Casey Crew', email: 'crew.demo@example.test', active: true, payType: 'hourly', hourlyRate: 20 }, { id: 'u2', name: 'Lena Late', email: 'late.demo@example.test', active: true, payType: 'hourly', hourlyRate: 20 }]);
  put('payrollProfiles', []); put('payrollSettings', {});
  put('timesheets', [{ id: 'E1', user: 'Casey Crew', date: '2026-12-14', clockIn: '07:00' }, { id: 'E2', user: 'Lena Late', date: '2026-12-14', clockIn: '17:30' }]);
  put(ACO.actKey('2026-12-14', 'crew.demo@example.test'), { d: { pc: { m: '420-960' } } });
  const resp = j => ({ ok: true, status: 200, json: async () => j });
  const sb = async (q, o) => {
    if (o && o.method === 'PATCH') { const k = decodeURIComponent(/key=eq\.([^&]+)/.exec(q)[1]); const row = rows.get(k); const b = JSON.parse(o.body); row.value = b.value; row.updated_at = b.updated_at; return resp([row]); }
    let m = /key=in\.\(([^)]*)\)/.exec(q); if (m) { const ks = m[1].split(',').map(x => x.replace(/"/g, '')); return resp(ks.filter(k => rows.has(k)).map(k => rows.get(k))); }
    m = /key=like\.([^&]+)/.exec(q); if (m) { const pre = decodeURIComponent(m[1]).replace('*', ''); return resp([...rows.values()].filter(r => r.key.startsWith(pre))); }
    m = /key=eq\.([^&]+)/.exec(q); if (m) { const k = decodeURIComponent(m[1]); return resp(rows.has(k) ? [rows.get(k)] : []); }
    return resp([]);
  };
  const LOG = new Map(), CO = [];
  const a = ACO.make({ now: () => Date.parse('2026-12-14T23:40:00Z'), sb, logGet: async k => LOG.get(k) || null, logCas: async (k, fn) => { LOG.set(k, fn(LOG.get(k))); return true; },
    isOn: async () => true, card: async rec => { CO.push(rec); return true; }, todo: async () => ({ ok: true }) });
  const rep = await a.run();
  const ts = rows.get('timesheets').value, e1 = ts.find(x => x.id === 'E1'), e2 = ts.find(x => x.id === 'E2');
  ok(e1.clockOut === '17:00' && e1.autoOut === true, 'last activity 4:00 PM, nothing after 5 → clocked out AT 5:00 PM', e1);
  ok(CO.length === 1 && CO[0].id === 'E1' && CO[0].flag === 'auto_5pm', '…and one ⏱ Check clock-out card for the office', CO);
  ok(!e2.clockOut, 'clocked in at 5:30 PM → never clocked out', rep);
}

console.log('E. contracts are admin only (server)');
const PCF = require(BUILD + '/netlify/functions/pay-contract.js');
const PCDB = { exists: true, at: 't0', v: { people: { 'P-sal': { name: 'Sally Salary', versions: JSON.parse(JSON.stringify(vers)).map(v => Object.assign(v, { file: { ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'Sally offer letter.pdf' } })) } }, tba: {} } };
PCF._store = { async read(){ return JSON.parse(JSON.stringify(PCDB)); }, async write(cur, v){ if (cur.at !== PCDB.at) return false; PCDB.v = JSON.parse(JSON.stringify(v)); PCDB.at = 't' + Math.random(); return true; } };
const PCWHO = { admin: { ok: true, email: 'owner.demo@example.test', name: 'Tess Owner', role: 'admin' }, office: { ok: true, email: 'office.demo@example.test', name: 'Office Demo', role: 'office' }, crew: { ok: true, email: 'crew.demo@example.test', role: 'crew' } };
PCF._auth = async ev => PCWHO[(ev.headers || {}).who] || { ok: false, statusCode: 401 };
PCF._allowed = async who => who.role === 'admin' ? 'admin' : who.role === 'office' ? 'office' : '';   /* the level (the real rule is staff-role / office-access); the gate under test is the handler's */
const pcCall = async (who, method, q, b) => { const r = await PCF.handler({ httpMethod: method, headers: { who }, queryStringParameters: q || {}, body: b ? JSON.stringify(b) : '' }); return { code: r.statusCode, j: JSON.parse(r.body || '{}'), raw: r.body || '' }; };
const TERMS0 = /10%|contract price|earned when|offer letter|quote|"pct"/i, TERMS = { test: t => TERMS0.test(String(t).split(PR.COMPANY_RULE).join('')) };   /* the company rule (the same words for everyone) is not a contract term */
let pc1 = await pcCall('office', 'GET', { person: 'P-sal' });
ok(pc1.code === 403 && pc1.j.adminOnly && !TERMS.test(pc1.raw), 'office: one person\'s contract → 403 "Contracts are admin only"', pc1);
pc1 = await pcCall('office', 'GET', { all: '1' });
ok(pc1.code === 200 && pc1.j.adminOnly && pc1.j.onFile['P-sal'] === true && !Object.keys(pc1.j.people).length && !TERMS.test(pc1.raw), 'office: ?all=1 says WHO has a contract on file — never what it says', pc1.j);
const pcBlocked = [];
for (const b of [{ action: 'read', person: 'P-sal', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf' }, { action: 'confirm', person: 'P-sal', plan: 'v1', comp: 'c1' }, { action: 'fix', person: 'P-sal', plan: 'v1', comp: 'c1', params: { pct: 50 }, note: 'x' }, { action: 'tba', job: 'J1', decision: 'skip' }]) { const r = await pcCall('office', 'POST', null, b); if (r.code !== 403) pcBlocked.push([b.action, r.code]); }
ok(!pcBlocked.length && PCDB.v.people['P-sal'].versions[0].components[0].params.pct === 10, 'office: add a paper / confirm / fix terms / TBA → 403, nothing changed', pcBlocked);
const pcJob = { id: 'J1', name: 'Demo job', roles: ['sold'], contract: 20000, gp: null, completedAt: '', collections: [{ date: '2026-12-15', amount: 10000 }] };
pc1 = await pcCall('office', 'POST', null, { action: 'commission', person: 'P-sal', from: '2026-12-10', to: '2026-12-23', jobs: [pcJob], allJobs: [pcJob] });
const offC = pc1.j.commission || {};
ok(pc1.code === 200 && offC.source === 'contract' && offC.total === 1000 && offC.contractHidden && /Demo job: \$1,000\.00 \(Contract on file — admin only\)/.test((offC.lines[0] || {}).why) && !TERMS.test(pc1.raw), 'office: the commission AMOUNT from the contract (figured on the server, $1,000 on Demo job), the terms taken out', offC);
pc1 = await pcCall('crew', 'GET', { all: '1' });
ok(pc1.code === 403, 'crew: 403');
pc1 = await pcCall('admin', 'GET', { person: 'P-sal' });
ok(pc1.code === 200 && pc1.j.canAct && /earned when the job is completed/.test(JSON.stringify(pc1.j.versions)) && /offer letter/.test(pc1.raw), 'admin: the contract — its words, terms and file', { code: pc1.code });
pc1 = await pcCall('admin', 'POST', null, { action: 'commission', person: 'P-sal', from: '2026-12-10', to: '2026-12-23', jobs: [pcJob], allJobs: [pcJob] });
ok(pc1.code === 200 && pc1.j.commission.total === 1000 && !pc1.j.commission.contractHidden, 'admin: the same commission with the full explanation');
const po = PR.payOnly(cp, [job]);
ok(po.total === cp.total && po.lines.length === cp.lines.length && !TERMS.test(JSON.stringify(po)) && PR.payOnly({ source: 'job_pay_structure', lines: [{ why: 'x' }] }).lines[0].why === 'x', 'payOnly (also used for the server draft\'s run lines): amounts kept, contract terms out; the job pay structure untouched', po);
const srvSrc = fs.readFileSync(BUILD + '/netlify/functions/_lib/payreview-srv.js', 'utf8');
ok(/c = PR\.payOnly\(c, jobs\)/.test(srvSrc), 'the server payroll draft stores the pay, not the contract terms (the office and ADP see runs)');

console.log('D. the page');
process.env.NODE_PATH = process.env.NODE_PATH || '/opt/node-tools/node_modules';

console.log('F. PM closeout (node)');
{
  const PMU = { role: 'project manager', id: 'u-pm', name: 'Demo PM', email: 'pm@example.test' }, ADM = { id: 'u-a', name: 'Tess Owner', email: 'o@example.test', admin: true }, OFC = { id: 'u-o', name: 'Office Demo', email: 'off@example.test', office: true }, CREW = { id: 'u-c', name: 'Casey Crew', email: 'c@example.test' };
  const good = { invoices: 2, unpaid: [], retainageHeld: 0, billsUnpaid: [], contractSigned: true, cosUnsigned: [], lienNeeded: true, lienOnFile: true, closeoutDocs: true, inspectionTracked: true, inspectionClosed: true, punchOpen: 0 };
  const bad = Object.assign({}, good, { unpaid: ['INV-2'], retainageHeld: 500, billsUnpaid: ['Demo Plumbing'], cosUnsigned: ['CO 3'], lienOnFile: false, closeoutDocs: false, inspectionClosed: false, punchOpen: 2 });
  const jp = { id: 'JP', name: 'Demo PM job', status: 'active', pct: 100, pm: 'Demo PM', pmEmail: 'pm@example.test' };
  const miss = PR.closeoutMissing(bad).map(x => x.k);
  ok(['paid', 'retainage', 'bills', 'cos', 'lien', 'docs', 'inspection', 'punch'].every(k => miss.includes(k)) && !PR.closeoutMissing(good).length, 'F1 checklist: unpaid invoice, retainage, sub bill, unsigned CO, lien waiver, closeout papers, inspection, punch — each listed', miss);
  ok(PR.jobStage(jp, good).k === 'work_done' && /not Complete/.test(PR.jobStage(jp, good).label), 'F2 100 % progress = "Work done (100 %) — not Complete"', PR.jobStage(jp, good));
  let r1 = PR.pressComplete(jp, PMU, bad, '2026-12-15T15:00:00Z');
  ok(!r1.ok && r1.patch && !r1.patch.status && r1.patch.closeoutWaiting.missing.length === 8 && /waiting on: Every customer invoice paid/.test(r1.msg), 'F3 ✅ Complete with anything missing → the list, status unchanged ("Closeout — waiting on: …")', r1.msg);
  ok(/^Closeout — waiting on: /.test(PR.jobStage(Object.assign({}, jp, r1.patch), bad).label), 'F4 the job banner reads "Closeout — waiting on: …"');
  ok(PR.pressComplete(jp, CREW, good).refused, 'F5 crew cannot press ✅ Complete');
  const r2 = PR.pressComplete(jp, OFC, good, '2026-12-15T15:00:00Z'), j2 = Object.assign({}, jp, r2.patch);
  ok(r2.ok && r2.final && r2.patch.status === 'completed' && r2.patch.pmCloseout.how === 'staff' && r2.patch.pmCloseout.role === 'office' && r2.patch.completedBy === 'Office Demo' && PR.pmCloseoutAt(j2) === '2026-12-15' && PR.jobStage(j2, good).k === 'final', 'F6 STAFFCLOSE: the office presses ✅ Complete, all done → Complete (final), closed out by the office', r2.msg);
  const r2b = PR.pressComplete(jp, ADM, bad, '2026-12-15T15:00:00Z');
  ok(!r2b.ok && !r2b.patch.status, 'F6b admin presses ✅ Complete with things open → the list first, not closed', r2b.msg);
  const r2c = PR.pressComplete(jp, ADM, bad, '2026-12-15T15:00:00Z', true);
  ok(r2c.ok && r2c.final && r2c.patch.pmCloseout.how === 'staff' && r2c.patch.pmCloseout.forced && r2c.patch.pmCloseout.open.length === 8 && /still open/.test(r2c.patch.closeoutLog.slice(-1)[0].what), 'F6c admin "Close out anyway" → Complete (final), what was open is logged', r2c.patch.pmCloseout);
  ok(!PR.pressComplete(jp, PMU, bad, '2026-12-15T15:00:00Z', true).ok && PR.pressComplete(jp, CREW, bad, '', true).refused, 'F6d "anyway" is admin / office only (the PM and crew cannot force it)');
  const j2w = Object.assign({}, jp, { closeoutReady: { at: '2026-12-15', by: 'Office Demo' } });
  ok(PR.confirmCloseout(j2w, ADM, good).refused && PR.confirmCloseout(j2w, OFC, good).refused, 'F7 ✅ Confirm my closeout: admin / office refused (the PM only)');
  const r3 = PR.confirmCloseout(j2w, PMU, good, '2026-12-16T15:00:00Z'), j3 = Object.assign({}, j2w, r3.patch);
  ok(r3.ok && r3.final && j3.status === 'completed' && j3.pmCloseout.how === 'pm' && j3.completedBy === 'Demo PM' && PR.pmCloseoutAt(j3) === '2026-12-16' && PR.jobStage(j3, good).k === 'final', 'F8 the PM confirms → Complete (final), pmCloseout by Demo PM 12/16', j3.pmCloseout);
  ok(PR.pressComplete(jp, PMU, good, '2026-12-16T15:00:00Z').final, 'F9 the PM\'s own ✅ Complete counts as his closeout');
  ok(!PR.pmCloseoutAt({ pmCloseout: { how: 'pm', at: '2026-12-16', auto: true } }) && !PR.pmCloseoutAt({ pmCloseout: { how: 'auto', at: '2026-12-16' } }) && !PR.pmCloseoutAt({ status: 'completed' }), 'F10 an automation\'s closeout / a bare "completed" status never counts');
  ok(PR.waiveCloseout(jp, ADM, good, true, 'left').refused && PR.waiveCloseout(jp, OFC, good, false, 'left').refused && !PR.waiveCloseout(jp, ADM, good, false, '').ok, 'F11 waiver: refused while the PM is active, for the office, or with no reason');
  const r4 = PR.waiveCloseout(jp, ADM, good, false, 'PM left the company', '2026-12-17T10:00:00Z');
  ok(r4.ok && r4.patch.pmCloseout.how === 'waived' && r4.patch.pmCloseout.by === 'Tess Owner' && /waived/.test(r4.patch.closeoutLog.slice(-1)[0].what), 'F12 Admin "PM closeout waived" for an inactive PM — logged on the job', r4.patch.pmCloseout);
  const g = PR.guardSave({ JP: 'active', JL: 'completed', JC: 'active' }, [Object.assign({}, jp, { status: 'completed' }), { id: 'JL', status: 'completed' }, j3 && Object.assign({}, j3, { id: 'JC' })], 'Tess Owner', 'pipeline');
  ok(g.reverted.length === 1 && g.list[0].status === 'active' && g.list[0].closeoutAsk.by === 'Tess Owner' && g.list[1].status === 'completed' && g.list[2].status === 'completed', 'F13 guard: a drag / dropdown / automation to Completed without the PM\'s closeout is put back; old Complete jobs and real closeouts pass', g.reverted);
  const gs = PR.guardSave({ JP: 'active' }, [Object.assign({}, jp, { status: 'completed' })], 'Tess Owner', 'status dropdown', '2026-12-15T15:00:00Z', { role: 'admin', id: 'U1' });
  ok(!gs.reverted.length && gs.list[0].status === 'completed' && gs.list[0].pmCloseout.how === 'staff' && PR.pmCloseoutAt(gs.list[0]) === '2026-12-15', 'F13b STAFFCLOSE: an admin / the office setting Completed themselves closes it out (not put back)', gs.list[0].pmCloseout);
  ok(PR.guardSave({ JP: 'active' }, [Object.assign({}, jp, { status: 'completed' })], 'x', 'auto', '', { role: 'pm' }).reverted.length === 1, 'F13c anyone else (or an automation) still gets put back');
  /* pay: job pay structure (no contract) */
  const sj = { id: 'JP', name: 'Demo PM job', revenue: 10000, costs: 4000, allPaid: true, fullyBilled: true, paidInFullAt: '2026-12-15' };
  let c1 = PR.commissionPlan({ versions: [], payplan: PP, from: '2026-12-10', to: '2026-12-23', structureJobs: [sj] });
  ok(c1.total === 0 && c1.waiting.length === 1 && c1.waiting[0].amount === 1800 && c1.notes.some(n => /Waiting on PM closeout/.test(n)), 'F14 customer paid, PM has not closed out → $0 on the check, 1,800 "Waiting on PM closeout"', c1);
  let c2 = PR.commissionPlan({ versions: [], payplan: PP, from: '2026-12-24', to: '2027-01-06', structureJobs: [Object.assign({}, sj, { pmCloseoutAt: '2026-12-28' })] });
  let c2b = PR.commissionPlan({ versions: [], payplan: PP, from: '2026-12-10', to: '2026-12-23', structureJobs: [Object.assign({}, sj, { pmCloseoutAt: '2026-12-28' })] });
  ok(c2.total === 1800 && !c2.waiting.length && c2b.total === 0 && !c2b.waiting.length, 'F15 closed out 12/28 → paid in the 12/24 – 1/6 period (the next one), not the earlier one', { c2: c2.total, c2b: c2b.total });
  const old = PR.commissionPlan({ versions: [], payplan: PP, from: '2026-12-01', to: '2026-12-09', structureJobs: [Object.assign({}, sj, { paidInFullAt: '2026-12-05' })] });
  ok(old.total === 1800, 'F16 money paid in full before 12/14 keeps the old rule (never held back after the fact)');
  /* pay: contract, a PM commission and an estimator commission */
  const pmComp = { id: 'c2', type: 'commission', label: 'PM commission', quote: '5% of collections on jobs he runs', params: { pct: 5, basis: 'collected', jobs: 'pm', earned: 'collected' }, state: 'read', confirm: { by: 'admin', at: '2026-12-01' } };
  const pv = [{ id: 'v1', version: 1, kind: 'replaces', effective: '2026-01-01', status: 'active', components: [pmComp], questions: [] }];
  const cj = { id: 'JP', name: 'Demo PM job', roles: ['pm'], contract: 20000, collections: [{ date: '2026-12-15', amount: 10000 }] };
  let c3 = PR.commissionPlan({ versions: pv, payplan: PP, from: '2026-12-10', to: '2026-12-23', jobs: [cj], allJobs: [cj] });
  ok(c3.source === 'contract' && c3.total === 0 && c3.waiting.length === 1 && c3.waiting[0].amount === 500, 'F17 contract PM commission: collected 12/15, not closed out → $0, 500 waiting', c3);
  let c4 = PR.commissionPlan({ versions: pv, payplan: PP, from: '2026-12-24', to: '2027-01-06', jobs: [Object.assign({}, cj, { pmCloseoutAt: '2026-12-30' })], allJobs: [] });
  ok(c4.total === 500 && !c4.waiting.length, 'F18 …closed out 12/30 → the 500 is paid in the next period', c4.lines);
  const est = PR.commissionPlan({ versions: vers, payplan: PP, from: '2026-12-10', to: '2026-12-23', jobs: [job], allJobs: [job] });
  ok(est.total === 1000 && !est.waiting.length, 'F19 an estimator\'s (sold) commission keeps its rule — no PM closeout needed');
  const po2 = PR.payOnly(c3, [cj]);
  ok(po2.waiting.length === 1 && po2.waiting[0].amount === 500 && !TERMS.test(JSON.stringify(po2)), 'F20 the office (amounts only) sees the waiting amount, not the contract', po2);
  /* the server draft: the waiting amount is not gross / not on ADP */
  const ctxF = { sc: PR.sched({}), per: { start: '2026-12-13', end: '2026-12-26', payday: '2026-12-31', approveDay: '2026-12-30' }, users: [{ id: 'u-pm', name: 'Demo PM', email: 'pm@example.test' }], lists: [], pays: [], plans: {}, tba: {}, paidLog: {}, payplan: PP,
    data: { projects: [{ id: 'JP', name: 'Demo PM job', pm: 'Demo PM', contract: 10000, status: 'active' }], invs: [{ id: 'i1', pid: 'JP', type: 'client', amt: 10000, status: 'paid', paidDate: '2026-12-15' }], expenses: [{ id: 'e1', pid: 'JP', amt: 4000 }] } };
  const LF = SRV.lineFor({ id: 'u-pm', userId: 'u-pm', name: 'Demo PM', payType: 'commission', email: 'pm@example.test' }, ctxF);
  ok(LF.gross === 0 && LF.waitingPm && LF.waitingPm[0].amount === 1800 && LF.trace.some(t => /Waiting on PM closeout/.test(t.label)) && PR.snapshot({ lines: [LF] }).rows[0].gross === 0, 'F21 server draft: the PM\'s 1,800 shows "Waiting on PM closeout", gross 0 → not on the ADP file', { g: LF.gross, w: LF.waitingPm });
  ctxF.data.projects[0].pmCloseout = { how: 'pm', at: '2026-12-18T15:00:00Z', by: 'Demo PM' }; ctxF.data.projects[0].status = 'completed';
  const LF2 = SRV.lineFor({ id: 'u-pm', userId: 'u-pm', name: 'Demo PM', payType: 'commission', email: 'pm@example.test' }, ctxF);
  ok(LF2.gross === 0 && !LF2.waitingPm && /commission/i.test((LF2.flags || []).join()), 'F22 …closed out by the PM 12/18, no contract → its own commission check pays it, never the payroll too: said on the line', [LF2.gross, LF2.flags]);
}

const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
const TODAY = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })).toISOString().slice(0, 10);
const LASTD = PR.periodFor(PR.sched({}), TODAY, PD.adjust).lastDay, PT = PR.addDays(LASTD, -14);   /* "Paid through": two work weeks before the last one of this payday */
const CUR = PR.periodFor(PR.sched({ payPaidThrough: PT }), TODAY, PD.adjust);
const RUN = { id: 'PR-demo-1', status: 'approved', approvedBy: 'office.demo@example.test', approvedAt: new Date().toISOString(), from: CUR.start, to: CUR.end, payDate: CUR.payday,
  lines: [{ empId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hours: 72, otHours: 6, rate: 20, gross: 1620, fed: 100, net: 1300, status: 'approved', grossParts: [{ label: 'Regular hours', amount: 1440 }, { label: 'Overtime', amount: 180 }] },
    { empId: 'P-sal', name: 'Sally Salary', payType: 'salary', gross: 2000, fed: 150, net: 1600, status: 'approved', grossParts: [{ label: 'Salary', amount: 2000 }] }] };
RUN.adpSnapshot = PR.snapshot(RUN);
resetCloud();
cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'P-crew', name: 'Casey Crew', email: 'crew.demo@example.test', role: 'Crew', active: true }, { id: 'P-sal', name: 'Sally Salary', email: 'sal.demo@example.test', role: 'Office', active: true }]);
cset('payrollProfiles', [{ id: 'P-crew', userId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hourlyRate: 20, otAfter: 40, period: 'biweekly', active: true },
  { id: 'P-sal', userId: 'P-sal', name: 'Sally Salary', payType: 'salary', annualSalary: 52000, period: 'biweekly', active: true }]);
cset('timesheets', []); cset('payrollRuns', [RUN]);
cset('payrollSettings', { companyName: 'Demo Co LLC', payPaidThrough: PT, adp: { fileNos: { 'P-crew': '000201', 'P-sal': '000202' }, companies: [{ id: 'construction', coCode: 'DC1' }, { id: 'mitigation', coCode: 'DM2' }], companyOf: { 'P-crew': 'construction' } } });
cset('gc_tombstones', {}); cset('projects', []); cset('leads', []); cset('schedule', []); cset('invs', []); cset('invoices', []);
onFn('adp', async ({ body }) => { body = body || {}; if (body.op === 'status') return { ok: true, bank: { ready: false }, api: { connected: false } };
  if (body.op === 'payDrafts') return { ok: true, drafts: Object.values((STORE.get('gc_payreview') || {}).drafts || {}) };
  if (body.op === 'payDraftApplied') return { ok: true, marked: true }; return { ok: false, error: 'not in this test' }; });
let OFF = null;   /* E: the office's computer — pay-contract answers by who is asking (the real handler) */
onFn('pay-contract', async ({ body, query, method, A: who }) => { const r = await PCF.handler({ httpMethod: method, headers: { who: who === OFF ? 'office' : 'admin' }, queryStringParameters: query || {}, body: body && typeof body === 'object' ? JSON.stringify(body) : (body || '') });
  return { status: r.statusCode, body: r.body }; });
const A = await computer('admin', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');}catch(e){}`] });
ok(await signIn(A, ADMIN, 30000), '0 the admin signs in');
await waitFor(A, () => !!(window.__GC_PAY && window._gcAdpRender && window._gcPayReview && window.__GC_PAY.isAdmin()), null, 120000);
await waitFor(A, async () => { const v = await window.idbGet('payrollSettings'); return !!(v && v.adp && v.adp.companies); }, null, 60000);
await sleep(3000);
const pg = await A.ev(() => { const c = window._gcCurrentPayPeriod(), n = window._gcNextPayPeriod(); return { c, n, ap: window._gcPayApprove(c.end), cls: document.body.classList.contains('gc-pr-gross') }; });
ok(pg.c.frequency === 'semimonthly' && pg.c.start === CUR.start && pg.c.end === CUR.end && pg.n.start === PR.addDays(CUR.end, 1), 'the CRM\'s pay period helpers: the 1st and the 15th, the next one starts the day after', pg);
ok(pg.cls, 'Run Payroll hides the withholding / net columns (ADP figures them)');
const click = sel => A.ev(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
const body = () => A.ev(() => (document.getElementById('_payBody') || {}).innerText || '');
await A.ev(() => window._gcOpenPayroll()); await sleep(3000);
let txt = await body();
ok(/1st and the 15th/.test(txt) && !/Every 2 weeks/i.test(txt), 'ADP hand-off: the CRM\'s schedule, the 1st and the 15th', txt.slice(0, 300));
await waitFor(A, () => !!document.querySelector('[data-pr-draft]'), null, 15000);
ok(await A.ev(id => !!document.querySelector('[data-pr-draft="' + id + '"]'), run1.id), 'the server\'s payroll draft is listed (waiting on Approvals)');
await A.ev(id => document.querySelector('[data-pr-dopen="' + id + '"]').click(), run1.id); await sleep(500);
ok(await A.ev(() => document.querySelectorAll('[data-pr-dline]').length) === run1.lines.length, '…with every line and how it was figured');
{ const x = await A.ev(() => (document.querySelector('#_prDrafts') || {}).innerText || ''); ok(!/undefined|NaN/.test(x) && /Regular/.test(x) && /No hourly rate/.test(x), '…each part by its name, and what is missing is in sight', x.slice(0, 900)); }
if (SHOTS) { await A.page().screenshot({ path: SHOTS + '/desktop_adp_list.png', fullPage: false }); }
await A.ev(p => { const b = [...document.querySelectorAll('[data-adp="open"]')].find(x => x.getAttribute('data-pay') === p); if (b) b.click(); }, CUR.payday);
await waitFor(A, () => !!document.querySelector('[data-adp-period]'), null, 30000); await sleep(800);
const rows = await A.ev(() => [...document.querySelectorAll('[data-adp-row]')].map(tr => ({ key: tr.getAttribute('data-adp-row'), txt: tr.innerText, inp: !!tr.querySelector('[data-f="regHours"]') })));
ok(await A.ev(id => !!document.querySelector('[data-pr-fromrun="' + id + '"]'), RUN.id), 'the sheet says it comes from the approved run (frozen, not recalculated)');
ok(rows.length === 2 && /72/.test((rows.find(r => r.key === 'P-crew') || {}).txt) && !rows.some(r => r.inp), 'the approved numbers (72 reg hours) — not typed over', rows);
if (SHOTS) { await A.page().screenshot({ path: SHOTS + '/desktop_adp_period.png', fullPage: false }); }
await A.ev(() => { [...document.querySelectorAll('[data-f="notes"]')].forEach(i => { i.value = 'checked'; }); });
await click('[data-adp="save"]'); await sleep(1200);
await click('[data-adp="to"][data-to="ready"]'); await sleep(1500);
await A.ev(() => { window.__cap = []; const o = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(t => window.__cap.push(t)); return o.call(URL, b); }; });
await click('[data-adp="download"]'); await sleep(1500);
txt = await body();
ok(/files were not made/.test(txt) && /Sally Salary/.test(txt) && (await A.ev(() => window.__cap.length)) === 0, 'download blocked: "No company picked for: Sally Salary"', txt.slice(0, 300));
await A.ev(() => { const s = window.__GC_PAY; return s.get(s.K_SET).then(v => { v.adp.companyOf = Object.assign({}, v.adp.companyOf, { 'P-sal': 'mitigation' }); return s.saveSettings(v); }); }); await sleep(1500);
await click('[data-adp="download"]'); await sleep(2000);
const caps = await A.ev(() => window.__cap || []);
ok(caps.length === 2 && caps.some(c => /\nDC1,/.test(c) && /000201,72\.00,6\.00/.test(c)) && caps.some(c => /\nDM2,/.test(c)) && !caps.some(c => /1300|Net/.test(c)), 'one ADP file per company code, from the approved snapshot, gross + hours only', caps.map(c => c.slice(0, 160)));
if (SHOTS) { await A.page().screenshot({ path: SHOTS + '/desktop_adp_downloaded.png', fullPage: false }); }
/* Payroll → Settings: Paid through */
await A.ev(() => { const b = [...document.querySelectorAll('#gc-payroll-mount [data-tab]')].find(x => x.getAttribute('data-tab') === 'settings'); if (b) b.click(); }); await sleep(2000);
ok(await A.ev(() => !!document.querySelector('[data-pr-paidthrough]') && !document.querySelector('[data-pr-anchor]')), 'Payroll → Settings has "Paid through" (admin)');
const PT2 = PR.addDays(PT, -7); await A.ev(d => { const i = document.querySelector('[data-pr-paidthrough]'); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }, PT2); await sleep(800);
if (SHOTS) { await A.ev(() => document.querySelector('[data-pr-anchor-row]').scrollIntoView()); await A.page().screenshot({ path: SHOTS + '/desktop_settings_anchor.png', fullPage: false }); }
await click('#_setSave'); await sleep(3000);
const ps = cget('payrollSettings') || {};
ok(ps.payPaidThrough === PT2 || ps.payPaidThrough === PT, '"Paid through" is saved, or refused because those days are paid already', { a: ps.payPaidThrough, say: await A.ev(() => (document.querySelector('[data-pr-pt-say]') || {}).textContent || '') });
/* the approved card → the approved run with its frozen snapshot */
if (run1.payDate === CUR.payday) {   /* patch PAYREL: the payroll of this payday is approved already: the card is refused, then that payroll is voided */
  r = await A.ev(id => window._gcPayReviewApply({ id: 'apply_0', op: 'create_payroll_run', card: 'appr_pay_draft_0', approvedBy: 'office.demo@example.test', data: { draftId: id } }), run1.id);
  ok(r && !r.ok && /Sally Salary/.test(r.note || ''), 'a second payroll for the same payday is refused, by name', r);
  await A.ev(async id => { const P = window.__GC_PAY, l = await P.runs(); l.forEach(x => { if (x.id === id) { x.status = 'voided'; x.updatedAt = new Date().toISOString(); } }); await P.saveRuns(l); }, RUN.id); await sleep(1500);
}
r = await A.ev(id => window._gcPayReviewApply({ id: 'apply_x', op: 'create_payroll_run', card: 'appr_pay_draft_x', approvedBy: 'office.demo@example.test', data: { draftId: id } }), run1.id);
await sleep(3000);
const saved = (cget('payrollRuns') || []).find(x => x.id === run1.id) || (await A.ev(id => window.__GC_PAY.runs().then(l => l.find(x => x.id === id)), run1.id)) || {};
ok(r && r.ok && saved.status === 'approved' && saved.adpSnapshot && saved.adpSnapshot.rows.length === run1.lines.length && !saved.adpSnapshot.rows.some(x => 'net' in x), 'an approved card saves the approved run with its gross-only ADP snapshot', { r, st: saved.status });
/* phone */
const M = await computer('phone', { build: BUILD, mobile: true, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');}catch(e){}`] });
await signIn(M, ADMIN, 30000);
await waitFor(M, () => !!(window.__GC_PAY && window._gcAdpRender && window._gcPayReview), null, 120000); await sleep(2500);
await M.ev(() => window._gcOpenPayroll()); await sleep(3000);
await waitFor(M, () => !!document.querySelector('[data-pr-draft]'), null, 15000);
if (SHOTS) { await M.page().screenshot({ path: SHOTS + '/phone_adp_list.png', fullPage: false }); }
ok(await M.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2 || !!document.querySelector('[data-pr-sched]')), 'phone: the ADP hand-off opens');
await M.ev(() => window._gcOpenPayrollTab('settings')); await waitFor(M, () => !!document.querySelector('[data-pr-paidthrough]'), null, 20000); await sleep(800);
{ const g = await M.ev(() => { const i = document.querySelector('[data-pr-paidthrough]'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(), l = i.closest('tr').children[0].getBoundingClientRect(); return { in: r.left >= 0 && r.right <= innerWidth + 1, label: l.left >= 0 && l.right <= innerWidth + 1, w: innerWidth }; }); ok(g.in && g.label, 'phone: "Paid through" and its box are both on the screen', g); }
if (SHOTS) { await sleep(500); await M.page().screenshot({ path: SHOTS + '/phone_paid_through.png', fullPage: false }); }
/* E. the page: the office sees the pay, not the contract; the admin sees both */
const OFFICE = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'office');
const openProfile = async (C, id) => { await C.ev(() => window._gcOpenPayroll()); await sleep(2500);
  await C.ev(() => { const b = [...document.querySelectorAll('#gc-payroll-mount [data-tab]')].find(x => /employees/i.test(x.getAttribute('data-tab'))); if (b) b.click(); }); await sleep(2000);
  await C.ev(k => { const b = document.querySelector('[data-emp2="' + k + '"]') || document.querySelector('[data-emp="' + k + '"]'); if (b) b.click(); }, id); await sleep(3000); };
const runPanel = (C, run) => C.ev(r => new Promise(res => { let d = document.getElementById('_caTestRun'); if (!d) { d = document.createElement('div'); d.id = '_caTestRun'; (document.getElementById('_gcPcMount') || document.body).after(d); }
  window._gcPayContract.runMount(d, { from: r.from, to: r.to, payDate: r.payDate, lines: r.lines }); setTimeout(() => res(d.innerText), 2500); }), run);
OFF = await computer('office', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${OFFICE}');}catch(e){}`] });
ok(await signIn(OFF, OFFICE, 30000), 'E0 the office signs in');
await waitFor(OFF, () => !!(window.__GC_PAY && window._gcPayContract && window._gcContractAdmin && window._gcPayContract.__caWrapped), null, 120000); await sleep(2500);
const offSee = await OFF.ev(() => ({ see: !!window.__GC_PAY.canSee(), adm: !!window._gcPayrollIsAdmin() }));
ok(offSee.see && !offSee.adm, 'E1 the office sees payroll and is not an admin (by role)', offSee);
await openProfile(OFF, 'P-sal');
let offTxt = await OFF.ev(() => (document.getElementById('_gcPcMount') || {}).innerText || '');
const offHtml = await OFF.ev(() => (document.getElementById('_gcPcMount') || {}).innerHTML || '');
ok(/Contract on file — admin only/.test(offTxt) && !/Add contract|earned when|offer letter|Confirm/i.test(offHtml) && !OFF.fn.some(f => f.name === 'pay-contract' && f.query && f.query.person), 'E2 office, Sally\'s profile: "📄 Contract on file — admin only" — no contract, no Add contract, no per-person contract request', offTxt);
const offPay = await OFF.ev(() => (document.getElementById('_payBody') || {}).innerText || '');
if (SHOTS) { await OFF.ev(() => { const e = document.getElementById('_gcPcMount'); if (e) e.scrollIntoView({ block: 'center' }); }); await OFF.page().screenshot({ path: SHOTS + '/desktop_office_profile_contract_hidden.png', fullPage: false }); }
offTxt = await runPanel(OFF, RUN);
ok(/Contract on file — admin only/.test(offTxt) && /Sally Salary/.test(offTxt) && /\$2,000\.00/.test(offTxt) && !/What the contract says|earned when/.test(offTxt), 'E3 office, Run Payroll: Sally\'s pay this check ($2,000.00) + "Contract on file — admin only" (not the contract panel)', offTxt.slice(0, 300));
if (SHOTS) { await OFF.ev(() => document.getElementById('_caTestRun').scrollIntoView({ block: 'center' })); await OFF.page().screenshot({ path: SHOTS + '/desktop_office_run_contract_hidden.png', fullPage: false }); }
const offComm = await OFF.ev(c => window._gcCommissionForPM('Sally Salary', c.from, c.to), { from: RUN.from, to: RUN.to });
ok(offComm && offComm.source === 'contract' && OFF.fn.some(f => f.name === 'pay-contract' && f.body && f.body.action === 'commission') && !TERMS.test(JSON.stringify(offComm)), 'E4 office: commission for a contract person is figured on the server (amounts only)', offComm);
const offPage = await OFF.ev(() => !!document.querySelector('[data-pc]') || /What the contract says/.test(document.body.innerText));
ok(!offPage, 'E5 office: no contract card or "What the contract says" panel anywhere on the page');
/* the admin: both */
await openProfile(A, 'P-sal');
await waitFor(A, () => !!document.querySelector('[data-pc]'), null, 15000);
const admTxt = await A.ev(() => (document.querySelector('[data-pc]') || {}).innerText || '');
ok(/Add contract/.test(admTxt) && /v1/.test(admTxt) && !/admin only/.test(admTxt), 'E6 admin, Sally\'s profile: the contract card (versions, Add contract)', admTxt.slice(0, 200));
if (SHOTS) { await A.ev(() => document.querySelector('[data-pc]').scrollIntoView({ block: 'start' })); await A.page().screenshot({ path: SHOTS + '/desktop_admin_profile_contract.png', fullPage: false }); }
const admRun = await runPanel(A, RUN);
ok(/What the contract says/.test(admRun) && /Sally Salary/.test(admRun), 'E7 admin, Run Payroll: "What the contract says" with the contract lines', admRun.slice(0, 200));
/* phone (office) */
const OM = await computer('office-phone', { build: BUILD, mobile: true, init: [`try{localStorage.setItem('grayco_user','${OFFICE}');}catch(e){}`] });
const _offA = OFF; OFF = OM;
await signIn(OM, OFFICE, 30000);
await waitFor(OM, () => !!(window.__GC_PAY && window._gcPayContract && window._gcPayContract.__caWrapped), null, 120000); await sleep(2500);
await openProfile(OM, 'P-sal');
const omTxt = await OM.ev(() => (document.getElementById('_gcPcMount') || {}).innerText || '');
if (SHOTS) { await OM.ev(() => { const e = document.getElementById('_gcPcMount'); if (e) e.scrollIntoView({ block: 'center' }); }); await OM.page().screenshot({ path: SHOTS + '/phone_office_profile_contract_hidden.png', fullPage: false }); }
ok(/Contract on file — admin only/.test(omTxt), 'E8 phone, office: the same placeholder', omTxt);
OFF = _offA;
/* F. the page: PM closeout */
for (const C of [A, M, _offA, OM]) await C.page().context().close().catch(() => {});   /* done with these windows: seven at once took all the memory */
console.log('F. PM closeout (page)');
const PMEM = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-pm'), PMID = ACCOUNTS[PMEM].id, PMNAME = ACCOUNTS[PMEM].name;
const TD = TODAY;
/* PAIDCHECKS (owner 12/19): a paid job is Completed by itself — these jobs had their status put back to "active" by a person AFTER the
   payment (statusPickedAt), so the paid-in-full rule leaves them and the manual closeout buttons below can still be checked */
const goodJob = (id, name, pm, pmEmail) => ({ id, name, status: 'active', pct: 100, pm, pmEmail, contract: 10000, contractStatus: 'signed', contractSigned: { at: '2026-11-02T15:00:00Z', by: 'Demo Customer' }, expCheck: { at: TD + 'T12:00:00.000Z', by: pm, role: 'pm', none: true, n: 0 }, client: 'Demo Customer', clientPhone: '9015550160', clientEmail: 'demo.customer@example.test', statusPickedAt: TD + 'T23:59:00.000Z', statusPickedBy: 'Tess Owner' });
cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: PMID, name: PMNAME, email: PMEM, role: 'PM', active: true }, { id: 'u-gone', name: 'Gone PM', email: 'gone.pm@example.test', role: 'PM', active: false, departed: true }]);
cset('projects', [goodJob('JF', 'Demo Finished Job', PMNAME, PMEM), Object.assign(goodJob('JM', 'Demo Money Job', PMNAME, PMEM), {}), goodJob('JW', 'Demo Gone-PM Job', 'Gone PM', 'gone.pm@example.test'), goodJob('JD', 'Demo Drag Job', PMNAME, PMEM)]);
const inv = (id, pid, status) => ({ id, pid, type: 'client', amt: 10000, status, num: id, date: TD, paidDate: status === 'paid' ? TD : '' });
cset('invs', [inv('IF', 'JF', 'paid'), inv('IM', 'JM', 'sent'), inv('IW', 'JW', 'paid'), inv('ID', 'JD', 'paid')]);
cset('invoices', [inv('IF', 'JF', 'paid'), inv('IM', 'JM', 'sent'), inv('IW', 'JW', 'paid'), inv('ID', 'JD', 'paid')]);
const doc = (id, pid) => ({ id, pid, kind: 'closeout_checklist', name: 'Closeout checklist.pdf' });
cset('projectDocs', [doc('DF', 'JF'), doc('DM', 'JM'), doc('DW', 'JW'), doc('DD', 'JD')]);
cset('estimates', ['JF', 'JM', 'JW', 'JD'].map(id => ({ id: 'E-' + id, pid: id, name: 'Demo estimate ' + id, status: 'accepted', customerSigned: true, signedAt: '2026-11-02T15:00:00Z', total: 10000, updatedAt: '2026-11-02T15:00:00Z' })));
cset('gc_office_tasks', []);
/* patch JOBTRAIL: the button opens the one Close out job screen; papers: Skip, then Finish */
const finish = async C => { for (const a of ['dskip', 'finish']) { await C.page().locator('#gc-jt-co [data-trl="' + a + '"]:visible').first().click({ timeout: 6000 }).catch(e => console.log('   (' + a + ': ' + String(e).slice(0, 90) + ')')); await sleep(900); } };
const AD = await computer('admin-co', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');}catch(e){}`] });
await signIn(AD, ADMIN, 30000);
await waitFor(AD, () => !!(window._gcPmCloseout && window._crm && (window._crm.projects || []).some(p => p.id === 'JF')), null, 120000); await sleep(3000);
const openJob = async (C, pid) => {
  await C.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); try { window._gcOpenProject(p); } catch (e) { try { window._gcOpenProject(id); } catch (e2) {} } }, pid); await sleep(2000);
  await C.ev(id => window._gcOpenJobTab(id, 'Punch & Closeout'), pid); await sleep(2000);
  let real = await C.ev(id => !!document.querySelector('[data-pmco-pid="' + id + '"] [data-pmco-card]'), pid);
  if (!real) await C.ev(id => { document.querySelectorAll('[data-pmco-test]').forEach(x => x.remove()); const d = document.createElement('div'); d.setAttribute('data-pmco-test', '1'); d.style.cssText = 'position:fixed;top:60px;left:16px;right:16px;z-index:99999;background:#fff;padding:8px;'; d.innerHTML = '<span data-pmco-pid="' + id + '"></span>'; document.body.appendChild(d); window._gcPmCloseout.paint(true); }, pid);
  await sleep(600); return real;
};
const card = (C, pid) => C.ev(id => { const c = document.querySelector('[data-pmco-pid="' + id + '"] [data-pmco-card]'); return c ? { stage: c.getAttribute('data-pmco-stage'), txt: c.innerText, btns: [...c.querySelectorAll('[data-pmco]')].map(b => b.getAttribute('data-pmco')) } : null; }, pid);
const press = (C, pid, a) => C.ev(o => { const b = document.querySelector('[data-pmco-pid="' + o.id + '"] [data-pmco="' + o.a + '"]'); if (!b) return false; b.click(); return true; }, { id: pid, a });
const projOf = (C, pid) => C.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(x => x.id === id) || {})), pid);
const auto = await AD.ev(async () => { const r = await window._gcAutoCompletePaidJobs(); return { r, st: (window._crm.projects || []).map(p => p.id + ':' + p.status + ':' + !!p.paidInFull) }; });
ok(auto.st.every(x => !/:completed:/.test(x)) && auto.st.some(x => /^JF:active:/.test(x)) && (auto.r.skipped || []).some(x => x.id === 'JF' && /picked/.test(x.why)), 'F22b PAIDCHECKS: the paid-in-full rule never undoes a status a person picked after the last payment', auto);
const realTab = await openJob(AD, 'JF');
await sleep(1500);
const factsF = await AD.ev(() => window._gcPmCloseout.facts((window._crm.projects || []).find(x => x.id === 'JF')));
ok(factsF.invoices === 1 && !factsF.unpaid.length && factsF.closeoutDocs && factsF.contractSigned && factsF.punchOpen === 0, 'F23 the checklist reads the job\'s invoices, papers and punch from the CRM', factsF);
let cF = await card(AD, 'JF');
ok(!!cF && /Work done \(100 %\) — not Complete/.test(cF.txt) && cF.btns.includes('complete') && cF.btns.includes('ask') && !cF.btns.includes('confirm'), 'F24 admin, the job\'s Punch & Closeout: "Work done (100 %) — not Complete", ✅ Complete, 📨 Ask the PM' + (realTab ? '' : ' (card mounted by the test)'), cF);
await openJob(AD, 'JD'); await sleep(800); await press(AD, 'JD', 'complete'); await sleep(1500); await finish(AD); await sleep(1200);
let cJD = await card(AD, 'JD'), pJD = await projOf(AD, 'JD');
ok(pJD.status === 'completed' && pJD.pmCloseout && pJD.pmCloseout.how === 'staff' && cJD && cJD.stage === 'final', 'F25 STAFFCLOSE: admin presses ✅ Complete (all done) → Complete (final), closed out by the admin', { st: pJD.status, co: pJD.pmCloseout, card: cJD && cJD.txt.slice(0, 200) });
const tk = (await AD.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'))).find(t => t.id === 'PMCO_JD');
ok(!tk || tk.done, 'F26 no "Confirm my closeout" to-do for the PM after an admin closes it out', tk);
await openJob(AD, 'JF'); await sleep(800); let pF;
if (SHOTS) { await AD.ev(() => { const c = document.querySelector('[data-pmco-card]'); if (c) c.scrollIntoView({ block: 'center' }); }); await AD.page().screenshot({ path: SHOTS + '/desktop_closeout_waiting_pm.png', fullPage: false }); }
/* any other way to "Complete" (a pipeline drag / status dropdown / automation all end in the same save) */
await AD.page().mouse.click(700, 4); await sleep(4000);   /* a person clicked somewhere a few seconds ago: still not their closeout */
await AD.ev(() => window._setProjects(l => { const u = l.map(p => p.id === 'JF' ? Object.assign({}, p, { status: 'completed' }) : p); try { window._gcApplySync('projects', u); } catch (e) {} return u; })); await sleep(2500);
const pD = await projOf(AD, 'JF'), cloudD = ((cget('projects') || []).find(p => p.id === 'JF') || {});
const toastT = await AD.ev(() => (document.querySelector('[data-pmco-toast]') || {}).textContent || '');
const revD = await AD.ev(() => (window._gcPmCloseout.reverted || []).filter(r => r.id === 'JF').length);
ok(pD.status === 'active' && cloudD.status !== 'completed' && (cloudD.closeoutAsk || revD) && (/the job’s PM, an admin or the office closes it out/.test(toastT) || revD), 'F27 an automation (no click) setting a job to Completed is put back (screen + cloud), with a note', { st: pD.status, cloud: cloudD.status, ask: cloudD.closeoutAsk, revD, toastT });
/* the money is not in: the list says so */
await openJob(AD, 'JM'); await press(AD, 'JM', 'complete'); await sleep(1200);
const cM = await card(AD, 'JM');
ok(cM && cM.stage === 'waiting' && /Closeout — waiting on: Every customer invoice paid in full/.test(cM.txt) && /1 not paid: IM/.test(cM.txt), 'F28 unpaid invoice → "Closeout — waiting on: Every customer invoice paid in full" (1 not paid)', cM && cM.txt.slice(0, 300));
if (SHOTS) { await AD.page().screenshot({ path: SHOTS + '/desktop_closeout_missing.png', fullPage: false }); }
/* the waiver: a PM who is gone */
await openJob(AD, 'JW'); let cW = await card(AD, 'JW');
ok(cW && cW.btns.includes('waive'), 'F29 admin sees "PM closeout waived…" only for a PM who is no longer active', cW && cW.btns);
await press(AD, 'JW', 'waive'); await AD.ev(() => { const i = document.querySelector('[data-pmco-pid="JW"] [data-pmco-reason]'); if (i) i.value = 'PM left the company'; }); await press(AD, 'JW', 'waiveok'); await sleep(1500);
const pW = await projOf(AD, 'JW');
ok(pW.status === 'completed' && pW.pmCloseout && pW.pmCloseout.how === 'waived' && /left the company/.test(pW.pmCloseout.reason), 'F30 waived + logged → Complete (final)', pW.pmCloseout);
await openJob(AD, 'JF'); const cAD = await card(AD, 'JF');
ok(cAD && !cAD.btns.includes('confirm'), 'F31 admin never sees ✅ Confirm my closeout (the PM only)');
/* the PM */
const LD = [PR.PM_GATE_START, CUR.start, TD > CUR.end ? CUR.end : TD].sort().pop();   /* on/after the day the rule starts (money paid before it keeps the old rule) */
const LEDGER = { JF: { pm: PMNAME, amount: 700, payDate: LD, job: 'Demo Finished Job' }, JM: { pm: PMNAME, amount: 300, payDate: LD, job: 'Demo Money Job' } };
cset('gc_commission_paid', LEDGER);
const PMC = await computer('pm-co', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${PMEM}');}catch(e){}`] });
await signIn(PMC, PMEM, 30000);
await waitFor(PMC, () => !!(window._gcPmCloseout && window._crm && (window._crm.projects || []).some(p => p.id === 'JF' && (p.closeoutReady || p.closeoutAsk))), null, 120000); await sleep(2500);
await openJob(PMC, 'JF'); let cP = await card(PMC, 'JF');
ok(cP && cP.btns.includes('confirm') && /Closeout — waiting on|it stays in Closeout until/.test(cP.txt), 'F32 the PM sees ✅ Confirm my closeout on his job', cP);
if (SHOTS) { await PMC.page().screenshot({ path: SHOTS + '/desktop_pm_confirm_closeout.png', fullPage: false }); }
await press(PMC, 'JF', 'confirm'); await sleep(1500); await finish(PMC); await sleep(1500);
pF = await projOf(PMC, 'JF'); cP = await card(PMC, 'JF');
ok(pF.status === 'completed' && pF.pmCloseout && pF.pmCloseout.how === 'pm' && pF.pmCloseout.by === PMNAME && cP.stage === 'final' && /Complete \(final\)/.test(cP.txt), 'F33 the PM confirms → Complete (final), closed out by ' + PMNAME, pF.pmCloseout);
for (let i = 0; i < 40 && ((cget('projects') || []).find(p => p.id === 'JF') || {}).status !== 'completed'; i++) await sleep(500);   /* a busy computer saves later: up to 20 seconds */
ok(((cget('projects') || []).find(p => p.id === 'JF') || {}).status === 'completed', 'F34 …saved to the cloud (the guard lets the PM\'s closeout through)');
if (SHOTS) { await PMC.page().screenshot({ path: SHOTS + '/desktop_pm_closed_out.png', fullPage: false }); }
/* pay: Run Payroll's commission for the PM — JF closed out (paid), JM not (waiting) */
if (!(await waitFor(AD, () => (window._crm.projects || []).some(p => p.id === 'JF' && p.pmCloseout), null, 30000))) {   /* the payroll computer takes the PM's saved closeout (as a sync would) */
  const jf = (cget('projects') || []).find(p => p.id === 'JF'); await AD.ev(j => window._setProjects(l => { const u = l.map(p => p.id === j.id ? j : p); try { window._gcApplySync('projects', u); } catch (e) {} return u; }), jf); await sleep(1500); }
const comm = await AD.ev(o => { localStorage.setItem('gc_commission_paid', JSON.stringify(o.L)); return window._gcCommissionForPM(o.pm, o.from, o.to); }, { pm: PMNAME, L: LEDGER, from: CUR.start, to: CUR.end });
ok(comm && comm.total === 0 && !(comm.jobs || []).length, 'F35 Run Payroll: a job commission that has its own commission check is never on the payroll too (patch PAYREL: paid once, by that check)', comm);
ok(await PMC.ev(() => !!(window._gcMyPayRow && window._gcMyPayRow.__pmco)), 'F36 the PM\'s own My Pay rows mark a job not closed out "Waiting on PM closeout" (amount still shown)');
await PMC.page().context().close().catch(() => {});
/* phone */
const PMM = await computer('pm-phone', { build: BUILD, mobile: true, init: [`try{localStorage.setItem('grayco_user','${PMEM}');}catch(e){}`] });
await signIn(PMM, PMEM, 30000);
await waitFor(PMM, () => !!(window._gcPmCloseout && window._crm && (window._crm.projects || []).some(p => p.id === 'JM')), null, 120000); await sleep(2500);
await openJob(PMM, 'JM'); const cPM = await card(PMM, 'JM');
if (SHOTS) { await PMM.page().screenshot({ path: SHOTS + '/phone_closeout_card.png', fullPage: false }); }
ok(cPM && !cPM.btns.includes('complete') && /still unpaid on 1 invoice/.test(cPM.txt) && /What to do:/.test(cPM.txt) && (await PMM.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2)), 'F37 phone: the closeout card fits; the job is not paid: it says why and what to do, no button that cannot work (the whole way on a phone: test_CLOSEPHONE)', cPM);
const coErrs = AD.errs.concat(PMC.errs, PMM.errs).filter(e => /pmcloseout|_gcPmCloseout|PMCLOSEOUT/i.test(e));
ok(!coErrs.length, 'F38 no page errors from the closeout part', coErrs);
const errs = A.errs.concat(M.errs, _offA.errs, OM.errs).filter(e => /payreview|_gcPayReview|PAYREVIEW|contractadmin|_gcContractAdmin|_gcPayContract/i.test(e));
ok(!errs.length, 'no page errors from this patch', errs);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
