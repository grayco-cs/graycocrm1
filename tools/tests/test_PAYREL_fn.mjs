/* test_PAYREL_fn.mjs [repo] — patch PAYREL (owner 12/28): the payroll of the Dec 31 payday on the server. Made-up people and amounts, no network.
   1 no "Paid through": no draft, and it says what is missing   2 Wednesday Dec 30: the draft, by hand to the cent   3 something not read: no draft
   4 commission: once only   5 a payroll made by hand for the same payday, a changed "Paid through", a payday gone by: the card is not approved
   6 sub bills: in and approved by 2 PM Wednesday */
import path from 'path'; import { createRequire } from 'module';
globalThis.fetch = async () => { throw new Error('no network in this test'); };
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.'), LIB = R + '/netlify/functions/_lib/';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 900))); };
const near = (a, b) => Math.abs(Number(a) - b) < 0.0051, cp = x => JSON.parse(JSON.stringify(x === undefined ? null : x));
const S = require(LIB + 'payreview-srv.js'), PR = require(LIB + 'payreview.js'), SA = require(LIB + 'srvapply.js'), SP = require(LIB + 'subpay.js'), SI = require(LIB + 'subinv.js');
const T = (user, date, a, b) => ({ id: user + date, user, date, clockIn: a, clockOut: b, manual: true });
const WK = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26'];
const comp = { id: 'c1', type: 'commission', label: 'Commission', quote: '10% of the contract price on jobs he sells', params: { pct: 10, basis: 'contract', jobs: 'sold', earned: 'collected' }, state: 'read', confirm: { by: 'admin', at: '2026-12-01' } };
const plan = { versions: [{ id: 'v1', version: 1, kind: 'replaces', effective: '2026-01-01', status: 'active', components: [comp], questions: [] }] };
const base = () => ({ kv: { payrollSettings: { payPaidThrough: '2026-12-23' }, payrollRuns: [], users: [{ id: 'U3', name: 'Sam Seller', email: 'sam@example.test', role: 'Sales' }, { id: 'U4', name: 'Pat Manager', email: 'pat@example.test', role: 'PM' }], gc_commission_paid: {}, gc_check_queue: [],
    payrollProfiles: [{ id: 'P1', userId: 'P1', name: 'Hank Hourly', payType: 'hourly', hourlyRate: 20, otAfter: 40, active: true, weeklyHours: 40 }, { id: 'P2', userId: 'P2', name: 'Sal Salary', payType: 'salary', annualSalary: 48000, active: true }, { id: 'P3', userId: 'U3', name: 'Sam Seller', email: 'sam@example.test', payType: 'commission', active: true }, { id: 'P4', userId: 'U4', name: 'Pat Manager', email: 'pat@example.test', payType: 'commission', active: true }, { id: 'P5', userId: 'P5', name: 'Ida Idle', payType: 'hourly', hourlyRate: 30, active: true, weeklyHours: 40 }],
    timesheets: WK.map(d => T('Hank Hourly', d, '07:00', '15:00')).concat([T('Hank Hourly', '2026-12-28', '07:00', '15:00')]) },
  data: { projects: [{ id: 'J1', name: 'Sample house', salesperson: 'Sam Seller', soldBy: 'Sam Seller', estimator: 'Sam Seller', contract: 20000, status: 'active' }, { id: 'J2', name: 'Sample porch', pm: 'Pat Manager', pmEmail: 'pat@example.test', contract: 10000, status: 'completed', pmCloseout: { how: 'pm', by: 'Pat Manager', at: '2026-12-27' } }],
    invs: [{ id: 'I2', pid: 'J2', type: 'client', amt: 10000, status: 'paid', paidDate: '2026-12-26' }], invoices: [], expenses: [{ id: 'E2', pid: 'J2', amt: 4000, status: 'approved' }], projectPayments: [{ id: 'PY1', pid: 'J1', amount: 10000, date: '2026-12-28' }], users: [] } });
async function world(change) {
  const w = base(); w.store = { gc_paycontract: { people: { U3: plan }, tba: {} } }; w.cards = []; w.queue = []; w.now = Date.parse('2026-12-30T12:05:00Z'); if (change) change(w);
  Object.assign(S.D, { now: () => w.now, kv: async ks => { if (w.noKv) throw new Error('x'); return Object.fromEntries(ks.map(k => [k, w.kv[k] === undefined ? undefined : cp(w.kv[k])])); }, core: () => ({ crmData: async () => { if (w.noData) throw new Error('x'); return cp(w.data); } }), timeclocks: async () => { if (w.noClock) throw new Error('x'); return [{ key: 'gc_timeclock_x', value: [] }]; },
    store: { get: async k => { if (w.noPlans && k === 'gc_paycontract') throw new Error('x'); return cp(w.store[k] || {}); }, put: async (k, v) => { w.store[k] = cp(v); return true; } }, cards: async () => [], card: async c => { w.cards.push(c); return true; }, recard: async (id, f) => f(w.cards.find(x => x.id === id)), auto: () => ({ isOn: async () => true }) });
  SA.D.update = async (k, f) => { const o = f(w.queue.slice()); if (o) w.queue = o.list; return { ok: true }; };
  w.run = await S.run(); w.draft = (Object.values((w.store.gc_payreview || {}).drafts || {})[0] || {}).run || { lines: [] }; w.line = x => w.draft.lines.find(l => l.name === x) || {}; w.ok = at => S.onApproved(Object.assign({}, w.cards[0], { approvals: [{ by: 'Demo Office' }] }), at || '2026-12-30T16:00:00Z'); return w;
}

console.log('1. "Paid through" is not set');
let w = await world(w => { w.kv.payrollSettings = {}; }); ok('no draft and no card; it says "Paid through" is missing', !w.cards.length && !w.draft.lines.length && /last day already paid/.test(w.run.skipped || ''), w.run);
w = await world(w => { w.now = Date.parse('2026-12-30T11:55:00Z'); }); ok('Wednesday 5:55 AM: not yet', !w.cards.length, w.run); w = await world(w => { w.now = Date.parse('2026-12-29T18:00:00Z'); }); ok('Tuesday: not yet', !w.cards.length, w.run);

console.log('2. Wednesday Dec 30, 6:05 AM');
w = await world(); const h = w.line('Hank Hourly');
ok('one card, for Thursday Dec 31, the days Dec 24 to Dec 26', w.cards.length === 1 && w.draft.payDate === '2026-12-31' && w.draft.from === '2026-12-24' && w.draft.to === '2026-12-26' && w.draft.frequency === 'semimonthly', [w.run, w.draft.from, w.draft.to]);
ok('the card has the day it goes to ADP, and no amount', /ADP by <b>[^<]*Dec 30, 4 PM/.test(w.cards[0].html) && !/\$\d/.test(w.cards[0].html + w.cards[0].title), w.cards[0].html);
/* the week Dec 20-26 has 48 h: 32 h up to Dec 23 (paid before), then 8 h regular and 8 h overtime: 160.00 + 240.00 */
ok('hours from the clock: the week of Dec 20 has 48 h, 32 paid before: 8 regular + 8 overtime = 400.00', near(h.hours, 8) && near(h.otHours, 8) && near(h.gross, 400), [h.hours, h.otHours, h.gross, h.trace]);
ok('Monday Dec 28 waits for the next payday', !/2026-12-27: [1-9]/.test(JSON.stringify(h.trace)));
ok('salary: 48,000 ÷ 24 = 2,000.00', near(w.line('Sal Salary').gross, 2000), w.line('Sal Salary').gross); ok('no clock-in: 0.00, whatever hours the profile says', !(w.line('Ida Idle').gross > 0), w.line('Ida Idle'));
ok('every part of every check has its name and its amount, and they add up', w.draft.lines.every(l => (l.grossParts || []).every(x => x.label && x.amount > 0) && near((l.grossParts || []).reduce((t, x) => t + (+x.amount || 0), 0), l.gross)) && /^Regular/.test(((h.grossParts || [])[0] || {}).label || ''), h.grossParts);
const c1 = w.cards.length; await S.run(); ok('fifteen minutes later: no second card', w.cards.length === c1);
let r = await w.ok(); ok('approved: it goes to payroll once', r.ok && w.queue.length === 1 && w.queue[0].op === 'create_payroll_run', r); await w.ok(); ok('the same card approved again: still once', w.queue.length === 1);

console.log('3. something could not be read');
for (const [k, say] of [['noClock', 'the time clock'], ['noPlans', 'the contracts'], ['noData', 'the jobs, payments and costs'], ['noKv', 'payroll itself']]) { let e = '', x = null; try { x = await world(w => { w[k] = true; }); } catch (q) { e = String(q.message); } ok(say + ': no draft, no card', e || (!x.cards.length && !x.draft.lines.length), x && x.run); }

console.log('4. commission');
w = await world(); const sam = w.line('Sam Seller'), pat = w.line('Pat Manager');
ok('a confirmed contract: 10 % of the 10,000 paid on Dec 28 = 1,000.00, with its job kept', near(sam.gross, 1000) && sam.comm && sam.comm.jobs.length === 1 && sam.comm.jobs[0].job === 'J1', sam);
ok('no contract: the job has its own commission check, never on the payroll; a job without one is named', !(pat.gross > 0) && /Commission without a check: Sample porch/.test((pat.flags || []).join()), pat);
w = await world(w => { w.kv.gc_check_queue = [{ id: 'Q1', kind: 'commission', isCommission: true, pid: 'J1', emp: 'Sam Seller', amount: 1000, status: 'pending' }]; w.kv.gc_commission_paid = { J1: { pm: 'Sam Seller', amount: 1000, date: '2026-12-29', checkId: 'Q1' } }; });
ok('the same commission has a check already: not on the payroll, and it is said', !(w.line('Sam Seller').gross > 0) && /already has a commission check/.test((w.line('Sam Seller').flags || []).join()), w.line('Sam Seller'));
const prev = { id: 'OLD', from: '2026-12-10', to: '2026-12-23', payDate: '2026-12-24', status: 'approved', lines: [{ empId: 'U3', name: 'Sam Seller', gross: 1000, status: 'approved', comm: { from: '2026-12-20', to: '2026-12-29', source: 'contract', jobs: [{ job: 'J1', amount: 1000 }] } }] };
ok('a commission on a payroll is found again, so no check is made for it', !!PR.commissionRun('J1', 'Sam Seller', [prev]) && !PR.commissionRun('J1', 'Sam Seller', [Object.assign({}, prev, { status: 'voided' })]));

console.log('5. nobody is paid twice');
const hand = (st, who) => ({ id: 'HAND', from: '2026-12-24', to: '2026-12-26', payDate: '2026-12-31', status: st, approvedAt: '2026-12-30T14:00:00Z', lines: [{ empId: 'P1', name: who || 'Hank Hourly', payType: 'hourly', gross: 400, hours: 8, otHours: 8, status: st }] });
w = await world(); w.kv.payrollRuns = [hand('approved')]; r = await w.ok(); ok('a payroll made by hand was approved after the draft: the card is not approved', !r.ok && /Hank Hourly/.test(r.error) && !w.queue.length && !/\$/.test(r.error), r);
w = await world(); w.kv.payrollRuns = [hand('pending')]; r = await w.ok(); ok('one that waits: keep one, says which to deny', !r.ok && /Keep one/.test(r.error) && !w.queue.length, r);
w = await world(w => { w.kv.payrollRuns = [hand('approved')]; }); ok('made before Wednesday morning: no draft at all', !w.cards.length && /already there/.test(w.run.skipped || ''), w.run);
w = await world(); w.kv.payrollSettings = { payPaidThrough: '2026-12-19' }; r = await w.ok(); ok('"Paid through" was changed: this draft is not approved', !r.ok && /other days/.test(r.error) && !w.queue.length, r);
w = await world(); r = await S.onApproved(Object.assign({}, w.cards[0], { approvals: [{ by: 'Demo Office' }] }), '2027-01-02T16:00:00Z'); ok('approved after the payday: no', !r.ok && !w.queue.length, r);
w = await world(); w.kv.timesheets = w.kv.timesheets.map(e => e.date === '2026-12-26' ? Object.assign({}, e, { clockOut: '13:00' }) : e); r = await w.ok(); ok('an hour changed after the draft: not approved yet, who and how many hours', !r.ok && /Hank Hourly 16\.00 → 14\.00 hours/.test(r.error), r); r = await w.ok(); ok('… the draft is new; approved again it goes', r.ok && w.queue.length === 1, r);
w = await world(w => { w.now = Date.parse('2027-01-13T12:05:00Z'); w.kv.payrollRuns = [Object.assign(hand('approved'), { clockRule: 1 })]; });
ok('the next one: Friday Jan 15, work weeks Dec 27 to Jan 9: nothing twice, nothing skipped', w.draft.payDate === '2027-01-15' && w.draft.from === '2026-12-27' && w.draft.to === '2027-01-09' && near(w.line('Hank Hourly').gross, 160), [w.draft.from, w.draft.to, w.line('Hank Hourly').gross]);

console.log('6. sub bills of this payday');
const cal = SI.calOf({ payrollSettings: {}, gc_checkrun_settings: null }), pay = (recv, appr) => SP.where(cal, { recv, isApproved: true, approved: appr }).payDate;
ok('in Tuesday, approved Wednesday Dec 30, 1:59 PM: paid Dec 31', pay('2026-12-29', '2026-12-30T19:59:00Z') === '2026-12-31'); ok('approved 2:01 PM: Jan 15', pay('2026-12-29', '2026-12-30T20:01:00Z') === '2027-01-15'); ok('in Wednesday at 2:01 PM: Jan 15', pay('2026-12-30T20:01:00Z', '2026-12-30T20:02:00Z') === '2027-01-15');
ok('in Wednesday Jan 13 at night, approved Thursday 1:59 PM: Friday Jan 15', pay('2027-01-14T04:00:00Z', '2027-01-14T19:59:00Z') === '2027-01-15'); ok('… 2:01 PM: Monday Feb 1', pay('2027-01-14T04:00:00Z', '2027-01-14T20:01:00Z') === '2027-02-01');
console.log(`PAYREL_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
