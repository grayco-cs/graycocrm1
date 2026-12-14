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
let sc = PR.sched({});
ok(sc.freq === 'biweekly' && sc.anchor === '2026-12-10' && !sc.anchorSet && /Confirm with ADP/.test(sc.note) && sc.endDay === 3, 'default: every 2 weeks from Thu 12/10 (the period current on 12/14), Wednesday cut-off, "confirm with ADP"', sc);
let p = PR.periodFor(sc, '2026-12-14', PD.adjust);
ok(p.start === '2026-12-10' && p.end === '2026-12-23' && p.nominal === '2026-12-25' && p.payday === '2026-12-24', '14-day period 12/10 → 12/23, paid Thu 12/24 (Christmas moves it a day earlier)', p);
ok(PR.periodFor(sc, '2026-12-26', PD.adjust).start === '2026-12-24' && PR.periodContaining(sc, '2027-01-06').end === '2027-01-06', 'the next period starts 12/24; 1/6 is its cut-off');
ok(PR.sched({ payAnchorStart: '2027-01-01', payAnchorConfirmed: true }).confirmed && PR.sched({ payAnchorStart: '2027-01-01' }).weekStartDay === 5, 'an admin anchor sets the work week (and "confirmed with ADP")');
ok(!!PR.draftDue(sc, '2026-12-24', 6, PD.adjust) && !PR.draftDue(sc, '2026-12-24', 5) && !PR.draftDue(sc, '2026-12-17', 9), 'the draft is due at 6 AM the day after the cut-off (not before, not the in-between Thursday)');
const days = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((d, i) => ({ id: 't' + i, date: d, clockIn: '06:00', clockOut: '18:00' })).concat([{ id: 't9', date: '2026-12-17', clockIn: '07:00', clockOut: '15:00' }]);
let h = PR.hours(sc, days, '2026-12-10', '2026-12-23', 40);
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
const KV = { payrollSettings: {}, payrollRuns: [],
  payrollProfiles: [{ id: 'P-crew', userId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hourlyRate: 20, otAfter: 40, active: true },
    { id: 'P-sal', userId: 'P-sal', name: 'Sally Salary', payType: 'salary', annualSalary: 52000, active: true },
    { id: 'P-rate', userId: 'P-rate', name: 'Ray Norate', payType: 'hourly', active: true }],
  timesheets: days.map(d => Object.assign({ user: 'Casey Crew' }, d)), users: [], gc_commission_paid: {} };
Object.assign(SRV.D, { now: () => Date.parse('2026-12-24T12:30:00Z'), kv: async keys => Object.fromEntries(keys.map(k => [k, JSON.parse(JSON.stringify(KV[k] === undefined ? null : KV[k]))])),
  core: () => ({ crmData: async () => ({ projects: [], invs: [], invoices: [], expenses: [], projectPayments: [], users: [] }) }),
  timeclocks: async () => [{ key: 'gc_timeclock_ray_demo_example_test', value: [] }],
  store: { get: async k => JSON.parse(JSON.stringify(STORE.get(k) || {})), put: async (k, v) => { STORE.set(k, JSON.parse(JSON.stringify(v))); return true; } },
  card: async o => { if (CARDS.some(c => c.id === o.id)) return true; CARDS.push(o); return true; }, auto: () => ({ isOn: async () => true }) });
let r = await SRV.run();
const st = STORE.get('gc_payreview') || { drafts: {} }, dr = Object.values(st.drafts)[0] || {}, run1 = dr.run || { lines: [] };
const crew = run1.lines.find(l => l.name === 'Casey Crew') || {}, sal = run1.lines.find(l => l.name === 'Sally Salary') || {}, nr = run1.lines.find(l => l.name === 'Ray Norate') || {};
ok(r.ok && CARDS.length === 1 && CARDS[0].kind === 'pay_draft' && run1.from === '2026-12-10' && run1.payDate === '2026-12-24', 'at 6:30 AM the day after the cut-off: one pay_draft card for 12/10 → 12/23', r);
ok(crew.hours === 48 && crew.otHours === 8 && crew.gross === 48 * 20 + 8 * 30 && sal.gross === 2000, 'hourly: 48 reg + 8 OT at the rate; salary ÷ 26 (made-up figures)', { h: crew.hours, ot: crew.otHours });
ok(nr.gross === 0 && /No hourly rate/.test((nr.flags || []).join()), 'no rate on file → a flag, no number made up');
ok(!run1.lines.some(l => 'net' in l || 'fed' in l) && run1.grossOnly, 'the draft has no withholding and no net pay');
ok(!/\$\d/.test(CARDS[0].html + CARDS[0].title) && CARDS[0].meta.apply.op === 'create_payroll_run' && !JSON.stringify(CARDS[0].meta.apply).includes('gross'), 'the card shows no pay amounts; its apply carries only the draft id');
r = await SRV.run(); ok(r.skipped && CARDS.length === 1, 'never twice', r);
r = await SRV.run({ now: Date.parse('2026-12-17T13:00:00Z') }); ok(!!r.skipped && /not the morning/.test(r.skipped), 'the in-between Thursday: nothing', r);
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
const HN = process.env.GC_HARNESS_N || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
const TODAY = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })).toISOString().slice(0, 10);
const CUR = PR.periodFor(PR.sched({}), TODAY, PD.adjust);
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
cset('payrollSettings', { companyName: 'Demo Co LLC', adp: { fileNos: { 'P-crew': '000201', 'P-sal': '000202' }, companies: [{ id: 'construction', coCode: 'DC1' }, { id: 'mitigation', coCode: 'DM2' }], companyOf: { 'P-crew': 'construction' } } });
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
ok(pg.c.frequency === 'biweekly' && pg.c.start === CUR.start && pg.c.end === CUR.end && pg.n.start === PR.addDays(CUR.start, 14), 'the CRM\'s pay period helpers are every 2 weeks', pg);
ok(pg.cls, 'Run Payroll hides the withholding / net columns (ADP figures them)');
const click = sel => A.ev(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
const body = () => A.ev(() => (document.getElementById('_payBody') || {}).innerText || '');
await A.ev(() => window._gcOpenPayroll()); await sleep(3000);
let txt = await body();
ok(/Every 2 weeks/.test(txt) && /Confirm with ADP/.test(txt), 'ADP hand-off: the CRM\'s every-2-weeks schedule, "confirm with ADP"', txt.slice(0, 300));
await waitFor(A, () => !!document.querySelector('[data-pr-draft]'), null, 15000);
ok(await A.ev(id => !!document.querySelector('[data-pr-draft="' + id + '"]'), run1.id), 'the server\'s payroll draft is listed (waiting on Approvals)');
await A.ev(id => document.querySelector('[data-pr-dopen="' + id + '"]').click(), run1.id); await sleep(500);
ok(await A.ev(() => document.querySelectorAll('[data-pr-dline]').length) === run1.lines.length, '…with every line and how it was figured');
if (SHOTS) { await A.page().screenshot({ path: SHOTS + '/desktop_adp_list.png', fullPage: false }); }
await A.ev(p => { const b = [...document.querySelectorAll('[data-adp="open"]')].find(x => x.getAttribute('data-pay') === p); if (b) b.click(); }, CUR.nominal);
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
/* Payroll → Settings: the first period start */
await A.ev(() => { const b = [...document.querySelectorAll('#gc-payroll-mount [data-tab]')].find(x => x.getAttribute('data-tab') === 'settings'); if (b) b.click(); }); await sleep(2000);
ok(await A.ev(() => !!document.querySelector('[data-pr-anchor]')), 'Payroll → Settings has "first period start date" (admin)');
await A.ev(() => { document.querySelector('[data-pr-anchor]').value = '2026-12-10'; document.querySelector('[data-pr-anchor-ok]').checked = true; });
if (SHOTS) { await A.ev(() => document.querySelector('[data-pr-anchor-row]').scrollIntoView()); await A.page().screenshot({ path: SHOTS + '/desktop_settings_anchor.png', fullPage: false }); }
await click('#_setSave'); await sleep(3000);
const ps = cget('payrollSettings') || {};
ok(ps.payAnchorStart === '2026-12-10' && ps.payAnchorConfirmed === true, 'saved in payrollSettings (confirmed with ADP)', { a: ps.payAnchorStart, c: ps.payAnchorConfirmed });
/* the approved card → the approved run with its frozen snapshot */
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
const errs = A.errs.concat(M.errs, _offA.errs, OM.errs).filter(e => /payreview|_gcPayReview|PAYREVIEW|contractadmin|_gcContractAdmin|_gcPayContract/i.test(e));
ok(!errs.length, 'no page errors from this patch', errs);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
