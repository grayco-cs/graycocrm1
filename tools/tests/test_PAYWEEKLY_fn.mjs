// test_PAYWEEKLY_fn.mjs [repo] — patch PAYWEEKLY (owner 12/28: "Every week we will approve payroll for that week"). MADE-UP people and amounts; nothing leaves the machine.
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.'), L = R + '/netlify/functions/_lib/';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
globalThis.fetch = async () => { throw new Error('no outside call in this test'); };
const SRV = require(L + 'payreview-srv.js'), PW = require(L + 'payweek.js'), PD = require(L + 'paydays.js'), OK = require(L + 'office-kinds.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const copy = v => JSON.parse(JSON.stringify(v)), at = (d, h) => Date.parse(d + 'T' + String(h + 6).padStart(2, '0') + ':30:00Z');   /* Central, winter */
const P = (id, name, x) => Object.assign({ id, userId: id, name, payType: 'hourly', hourlyRate: 20, otAfter: 40, active: true }, x);
const day = (who, date, a, b, x) => Object.assign({ id: who + date, user: who, date, clockIn: a, clockOut: b }, x);
let KV, STORE, CARDS, clock, dead;
function fresh(paid){
  STORE = new Map(); CARDS = []; dead = false;
  KV = { payrollSettings: paid ? { payPaidThrough: paid } : {}, payrollRuns: [], users: [], gc_commission_paid: {},
    payrollProfiles: [P('p1', 'Ann Alder'), P('p2', 'Ben Brick', { hourlyRate: 30 }), P('p3', 'Dee Drift'), P('p4', 'Sal Salary', { payType: 'salary', annualSalary: 48000 }), P('p5', 'Vera Vendor', { taxType: '1099' })],
    timesheets: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].flatMap(d => [day('Ann Alder', d, '06:00', '18:00'), day('Ben Brick', d, '08:00', '16:00')]).concat([day('Dee Drift', '2026-12-29', '08:00', ''), day('Vera Vendor', '2026-12-29', '08:00', '16:00'),
      day('Stu Stray', '2026-12-30', '08:00', '12:00'), day('Ann Alder', '2027-01-04', '08:00', '16:00')]) };
}
Object.assign(SRV.D, { now: () => clock, kv: async ks => Object.fromEntries(ks.map(k => [k, copy(KV[k] === undefined ? null : KV[k])])), core: () => ({ crmData: async () => ({ projects: [], invs: [], invoices: [], expenses: [], projectPayments: [], users: [] }) }),
  timeclocks: async () => { if (dead) throw new Error('down'); return []; }, cards: async () => [], auto: () => ({ isOn: async () => true }),
  store: { get: async k => copy(STORE.get(k) || {}), put: async (k, v) => { STORE.set(k, copy(v)); return true; } },
  card: async o => { if (!CARDS.some(c => c.id === o.id)) CARDS.push(Object.assign({ status: 'pending' }, copy(o))); return true; }, recard: async (id, fn) => { const c = CARDS.find(x => x.id === id); return !!(c && fn(c)); } });
const SA = require(L + 'srvapply.js'), Q = []; SA.D.update = async (k, fn) => { const o = fn(Q.slice()); if (o) { Q.length = 0; Q.push(...o.list); } return { ok: true }; };
const run = (d, h) => { clock = at(d, h); return SRV.run(); }, yes = (c, d, h, by) => { clock = at(d, h); return SRV.onApproved(Object.assign({}, c, { approvals: [{ by: by || 'Amy Admin' }] }), clock); };

console.log('1. which Wednesday, which week');
const sc = PD.sched({ payPaidThrough: '2026-12-26' });
ok(!PW.weekDue(sc, '2027-01-06', 5) && PW.weekDue(sc, '2027-01-06', 6).sun === '2026-12-27' && PW.weekDue(sc, '2027-01-06', 6).payday === '2027-01-15', 'Wed Jan 6, 6 AM: the week Dec 27 to Jan 2, paid Jan 15');
ok(PW.weekDue(sc, '2027-01-10', 9).sun === '2026-12-27' && !PW.weekDue(sc, '2027-01-13', 6), 'still that week on Sunday; on Wed Jan 13 the payroll card takes over');
ok(!PW.weekDue(sc, '2026-12-30', 9) && !PW.weekDue(PD.sched({}), '2027-01-06', 9), 'a week already paid, or no "Paid through": no card');
let bad = [], n = 0, seen = {}; const y = PD.sched({ payPaidThrough: '2026-12-26' });
for (let d = '2026-12-27'; d < '2028-01-05'; d = PD.addDays(d, 1)) { const w = PW.weekDue(y, d, 12), pd = PD.draftDue(y, d, 12); if (w) { seen[w.sun] = 1; if (w.check || w.payday < d) bad.push([d, w]); if (pd && pd.end === w.to) bad.push([d, 'both']); } }
for (let k = PD.addDays('2026-12-27', 0); k < '2027-12-20'; k = PD.addDays(k, 7)) { const w = PW.weekOf(y, PD.addDays(k, 6)); n++; if (!w || (w.check ? !!seen[k] : !seen[k])) bad.push([k, w]); }
ok(!bad.length && n > 50, 'all of 2027: every week has either its own card or its payroll, never both, never none (' + n + ' weeks)', bad.slice(0, 3));
ok(PW.weekDue(y, '2027-11-10', 9) === null || PW.weekDue(y, '2027-11-10', 9).sun === '2027-10-31', 'Wed Nov 10, 2027');

console.log('2. the card of the week');
fresh('2026-12-26'); let r = await run('2027-01-06', 5); ok(r.skipped && !CARDS.length, '5:30 AM: nothing yet', r);
r = await run('2027-01-06', 6); const c1 = CARDS[0] || {}; ok(r.ok && CARDS.length === 1 && c1.kind === 'pay_week' && c1.id === 'appr_pay_week_2026-12-27', '6:30 AM: one card', r);
const f1 = (STORE.get('gc_payweek_2026-12-27') || {}).shown || { lines: [] }, ln = nm => f1.lines.find(l => l.name === nm) || {};
ok(ln('Ann Alder').reg === 40 && ln('Ann Alder').ot === 8 && ln('Ann Alder').gross === 1040, '48 hours: 40 + 8 overtime, $1,040 (made up)', ln('Ann Alder'));
ok(ln('Ben Brick').hours === 32 && ln('Ben Brick').gross === 960 && f1.lines.length === 3 && !JSON.stringify(f1.lines).includes('Vera') && !JSON.stringify(f1.lines).includes('Sal S'), 'only this week’s days; no vendor, no salary');
ok(/Dee Drift.*no clock-out/.test(c1.html) && /Stu Stray: 1 day on the clock, not on payroll/.test(c1.html), 'the missing clock-out and the person not on payroll are named');
ok(!/\$/.test(c1.title + c1.html) && c1.meta.neverAuto && c1.meta.payroll && OK.isAdminOnly(c1), 'no pay amount on the card; an Admin approves, never by itself');
ok(OK.isAdminOnly({ kind: 'pay_week', meta: { payroll: true } }), 'Admin only, also for the office');
r = await run('2027-01-06', 7); ok(r.skipped && CARDS.length === 1, 'never twice', r);

console.log('3. approving');
KV.timesheets.find(e => e.id === 'Dee Drift2026-12-29').clockOut = '16:00';
r = await yes(c1, '2027-01-06', 9); ok(!r.ok && /Dee Drift 0\.00 → 8\.00 hours/.test(r.error) && !/\$/.test(r.error) && /24\.00|88\.00/.test(CARDS[0].html), 'a clock-out came in since: not approved, told who, the card has the new hours', r);
ok(!(STORE.get('gc_payweek_2026-12-27').approved), 'nothing recorded by that press');
dead = true; r = await yes(CARDS[0], '2027-01-06', 9); ok(!r.ok && /could not be read/.test(r.error), 'the time clock is down: nothing approved', r); dead = false;
r = await yes(CARDS[0], '2027-01-06', 9); const a1 = STORE.get('gc_payweek_2026-12-27').approved || {};
ok(r.ok && r.sent === false && a1.by === 'Amy Admin' && a1.hours === 88 && !Q.length && !KV.payrollRuns.length, 'approved: recorded, nobody paid, nothing sent', [r, a1.hours]);
let v = await PW.view(at('2027-01-06', 10)); ok(v && v.approved.by === 'Amy Admin' && !v.changes.length && v.gross === 1040 + 960 + 160, 'the payroll page shows it with the pay', v && v.gross);
KV.timesheets.find(e => e.id === 'Ben Brick2026-12-28').clockOut = '15:00';
v = await PW.view(at('2027-01-07', 10)); ok(v.changes.join() === 'Ben Brick 32.00 → 31.00 hours', 'changed after the approval: said', v.changes);

console.log('4. the payroll of the payday');
r = await run('2027-01-13', 6); const pay = CARDS.find(c => c.kind === 'pay_draft') || {}, dr = Object.values((STORE.get('gc_payreview') || {}).drafts || {})[0].run;
ok(r.ok && /2026-12-27 → 2027-01-09/.test(pay.title) && /changed after Amy Admin approved it: Ben Brick 32\.00 → 31\.00 hours/.test(pay.html) && /Sun Jan 3 to Sat Jan 9: approved with this payroll/.test(pay.html), 'one payroll card; it says what changed since and what this approval covers', pay.html);
ok(dr.weeks.length === 2 && Math.abs(dr.weeks.reduce((t, w) => t + w.gross, 0) - dr.lines.filter(l => l.payType === 'hourly').reduce((t, l) => t + l.gross, 0)) < 0.01, 'the two weeks add up to the payroll', dr.weeks.map(w => w.gross));
ok(dr.lines.find(l => l.name === 'Sal Salary').gross === 2000 && /Sub check run/.test(pay.html), 'salary comes with the payroll; the card points to the sub checks');
r = await yes(pay, '2027-01-13', 9); ok(r.ok && Q.length === 1 && Q[0].op === 'create_payroll_run', 'approving the payroll works as before', r);

console.log('5. a week nobody approved never stops the pay');
fresh('2026-12-26'); await run('2027-01-06', 6); await run('2027-01-13', 6); const p2 = CARDS.find(c => c.kind === 'pay_draft'), w2 = CARDS.find(c => c.kind === 'pay_week');
ok(p2 && /was not approved, this approves it too/.test(p2.html) && w2.status === 'archived' && w2.why, 'the payroll says so; the old week card is archived', [w2 && w2.status]);
Q.length = 0; r = await yes(p2, '2027-01-13', 9); ok(r.ok && Q.length === 1, 'and it can be approved', r);

console.log('6. odd cases');
fresh('2026-12-26'); dead = true; r = await run('2027-01-06', 6); ok(r.skipped && !CARDS.length, 'time clock not readable: no card with missing hours', r); dead = false; r = await run('2027-01-06', 6); ok(r.ok && CARDS.length === 1, '…made 15 minutes later');
fresh('2026-12-26'); KV.payrollRuns = [{ id: 'R1', status: 'approved', from: '2026-12-27', to: '2027-01-09', payDate: '2027-01-15', lines: [] }]; r = await run('2027-01-06', 6); ok(!CARDS.length, 'already on an approved payroll: no card', r);
fresh('2026-12-29'); r = await run('2027-01-06', 6); const s6 = (STORE.get('gc_payweek_2026-12-27') || {}).shown; ok(r.ok && s6.lines.find(l => l.name === 'Ann Alder').hours === 24 && s6.lines.find(l => l.name === 'Ann Alder').ot === 8, 'paid through a Tuesday: only the new days, overtime looks at the whole week', s6 && s6.lines);
fresh('2026-12-26'); KV.timesheets = []; r = await run('2027-01-06', 6); ok(!CARDS.length, 'nobody worked: no card', r);
fresh(''); r = await run('2027-01-06', 6); ok(!CARDS.length && r.skipped, 'no "Paid through" yet: no card', r);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
