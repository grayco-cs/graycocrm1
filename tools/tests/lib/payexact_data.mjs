// payexact_data.mjs — the made-up company of test_PAYEXACT_fn.mjs / test_PAYEXACT.mjs (patch PAYEXACT). Every name, rate and job is invented.
// Pay period Thu 2026-12-10 → Wed 2026-12-23, checks dated 2026-12-24 (12/25 is a holiday). Work weeks 12/10–12/16 and 12/17–12/23.
// "Now" is Wed 2026-12-23, 2:00 PM Central.
//
// HAND SUMS (hours to the hundredth × rate)
//  Ann Able    20.00  Thu 12/10 07:00–15:20 (8 h 20) + 9 days of 8 h. Week 1 = 40 h 20 min → 40.00 + 0.33 OT; week 2 = 40.
//                     80.00 × 20 = 1,600.00   0.33 × 30 = 9.90                                       → 1,609.90
//  Ben Brick   18.00  week 1: 5 × 9 h = 45 → 40 + 5 OT; week 2: 40.   80 × 18 = 1,440.00  5 × 27 = 135.00  → 1,575.00
//  Cal Cross   22.00  10 days of 8 h, 07:00–11:00 on Job A, 11:00–15:00 on Job B.   80 × 22                → 1,760.00  (880.00 on each job)
//  Dee Drift   16.00  9 days of 8 h; Fri 12/18 has a clock-in 07:00 and no clock-out → not paid until it is in.  72 × 16 → 1,152.00
//                     once the office enters 15:00: 80 × 16 = 1,280.00 (+128.00)
//  Eve Early   20.00 until 12/16, 24.00 from Thu 12/17.   40 × 20 = 800.00   40 × 24 = 960.00           → 1,760.00
//  Fay Night   19.00  week 1: 4 × 8 h + Tue 12/15 22:00 → 06:00 the next morning (8 h) = 40.  Week 2: 4 × 8 h… Mon 12/21 was
//                     07:00–15:00, corrected by the office to 07:00–13:30 (6.5 h) = 30.5 h; today 12/23 clocked in at 07:00, still working.
//                     70.50 × 19                                                                             → 1,339.50
//  six hourly people: 1,609.90 + 1,575.00 + 1,760.00 + 1,152.00 + 1,760.00 + 1,339.50 = 9,196.40
//  Gil Fixed   salary 52,000 ÷ 26                                                                            → 2,000.00
//  Hal Piece   paid by the job (commission): no job of his was paid this period                              → nothing
//  Ida Idle    25.00  hourly, "13 hours a week" on her profile, no clock-in                                  → 0.00 "no clock-ins"
//  GROSS 9,196.40 + 2,000.00 = 11,196.40
// EMPLOYER TAXES 2026 (6.2 % + 1.45 % + 0.6 % FUTA + 2.7 % TN, each line to the cent)
//  Ann 99.81+23.34+9.66+43.47 = 176.28 · Ben 97.65+22.84+9.45+42.53 = 172.47 · Cal 109.12+25.52+10.56+47.52 = 192.72
//  Dee 71.42+16.70+6.91+31.10 = 126.13 · Eve 192.72 · Fay 83.05+19.42+8.04+36.17 = 146.68 · Gil 124.00+29.00+12.00+54.00 = 219.00
//  → 1,226.00.   COST OF THE RUN 11,196.40 + 1,226.00 = 12,422.40
export const FROM = '2026-12-10', TO = '2026-12-23', PAY = '2026-12-24', NOW = Date.parse('2026-12-23T14:00:00-06:00');
export const WANT = { 'Ann Able': 1609.90, 'Ben Brick': 1575, 'Cal Cross': 1760, 'Dee Drift': 1152, 'Eve Early': 1760, 'Fay Night': 1339.5, 'Gil Fixed': 2000 };
export const HOURS = { 'Ann Able': [80, 0.33], 'Ben Brick': [80, 5], 'Cal Cross': [80, 0], 'Dee Drift': [72, 0], 'Eve Early': [80, 0], 'Fay Night': [70.5, 0] };
export const GROSS = 11196.40, EMPLOYER = 1226, COST = 12422.40, HOURLY = 9196.40;
const U = '2026-12-01T12:00:00.000Z';
export const DAYS = ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'];
const mail = n => n.toLowerCase().split(' ')[0] + '@example.test', id = n => 'P-' + n.split(' ')[0].toLowerCase();
const P = (name, x) => Object.assign({ id: id(name), userId: id(name), name, email: mail(name), otAfter: 40, otMultiplier: 1.5, period: 'biweekly', filing: 'single', state: 'TN', workState: 'TN', otherDeductions: [], active: true, editedAt: U, updatedAt: U }, x);
const H = (name, rate, x) => P(name, Object.assign({ payType: 'hourly', hourlyRate: rate }, x || {}));
export const profiles = () => [H('Ann Able', 20), H('Ben Brick', 18), H('Cal Cross', 22), H('Dee Drift', 16),
  H('Eve Early', 24, { rateHistory: [{ field: 'hourlyRate', from: 20, to: 24, effective: '2026-12-17', at: U }] }), H('Fay Night', 19),
  P('Gil Fixed', { payType: 'salary', annualSalary: 52000 }), P('Hal Piece', { payType: 'commission' }), H('Ida Idle', 25, { defaultWeeklyHours: 13 })];
export const people = () => profiles().map(p => ({ id: p.userId, name: p.name, email: p.email, role: p.name === 'Gil Fixed' ? 'Superintendent' : 'Crew', payType: p.payType, active: true }));
const T = (name, date, a, b, x) => Object.assign({ id: 'T-' + name.split(' ')[0] + '-' + date, user: name, date, clockIn: a, actualIn: a, clockOut: b, updatedAt: date + 'T23:30:00.000Z' }, x || {});
/* the shared list, and Fay's own phone list (older copy of the corrected punch; her night punch and the open one are only there) */
export function clock() {
  const list = [], own = [];
  DAYS.forEach((d, i) => {
    list.push(T('Ann Able', d, '07:00', i ? '15:00' : '15:20'));
    list.push(T('Ben Brick', d, '07:00', i < 5 ? '16:00' : '15:00'));
    list.push(T('Cal Cross', d, '07:00', '15:00', { jobSegs: [{ pid: 'JOB-A', at: '07:00' }, { pid: 'JOB-B', at: '11:00' }] }));
    list.push(T('Dee Drift', d, '07:00', d === '2026-12-18' ? '' : '15:00'));
    list.push(T('Eve Early', d, '07:00', '15:00'));
    if (d === '2026-12-15') own.push(T('Fay Night', d, '22:00', '06:00'));
    else if (d === '2026-12-23') own.push(T('Fay Night', d, '07:00', ''));
    else if (d === '2026-12-21') { own.push(T('Fay Night', d, '07:00', '15:00')); list.push(T('Fay Night', d, '07:00', '13:30', { manual: true, updatedAt: '2026-12-22T15:00:00.000Z' })); }
    else own.push(T('Fay Night', d, '07:00', '15:00'));
  });
  return { list, own, ownKey: 'gc_timeclock_fay_example_test' };
}
export const jobs = () => [{ id: 'JOB-A', name: 'Sample Kitchen', client: 'Sample Customer', status: 'active', type: 'Residential', companyId: 'construction', contract: 60000, address: '10 Sample St, Memphis, TN' },
  { id: 'JOB-B', name: 'Sample Bath', client: 'Sample Customer', status: 'active', type: 'Residential', companyId: 'construction', contract: 30000, address: '12 Sample St, Memphis, TN' }];
export const settings = () => ({ companyName: 'Demo Co LLC', taxYear: 2026, updatedAt: U });
/* an old run that was saved twice in the register: 1,750.00 wages + 191.63 employer taxes (1,941.63); the second copy has the net 1,504.97;
   and a payroll tax payment of 500.00, which pays down what is owed */
export const oldRun = () => ({ id: 'PROLD', from: '2026-11-26', to: '2026-12-09', payDate: '2026-12-11', status: 'approved', approvedAt: '2026-12-10T15:00:00.000Z', createdAt: '2026-12-10T14:00:00.000Z', updatedAt: '2026-12-10T15:00:00.000Z',
  totals: { gross: 1750, net: 1504.97, employerSS: 108.5, employerMed: 25.38, futa: 10.5, suta: 47.25, employerTotal: 191.63 },
  lines: [{ empId: 'P-ben', name: 'Ben Brick', payType: 'hourly', hours: 70, otHours: 0, rate: 25, gross: 1750, net: 1504.97, ss: 108.5, med: 25.38, fed: 111.15, state: 0, employerSS: 108.5, employerMed: 25.38, futa: 10.5, suta: 47.25, taxable: 1750, ssWages: 1750, medWages: 1750, status: 'approved', checkNo: '901', grossParts: [{ label: 'Regular hours', amount: 1750, hours: 70, rate: 25 }] }] });
const R = (srcInvId, category, amt, status, x) => Object.assign({ _id: 'R-' + srcInvId, id: 'R-' + srcInvId, srcInvId, pid: '', type: 'expense', category, payee: 'Ben Brick', vendor: 'Ben Brick', desc: 'Payroll', amt, amount: amt, date: '2026-12-11', status, updatedAt: '2026-12-11T12:00:00.000Z' }, x || {});
export const register = () => [R('PAYROLL_PROLD_P-ben_WAGES', 'Payroll — Wages', 1750, 'paid'), R('PAYROLL_PROLD_ERTAX', 'Payroll — Employer Taxes', 191.63, 'pending', { payee: 'IRS / State', vendor: 'IRS / State' }),
  R('PAYROLL:PROLD#0', 'Payroll — Wages', 1504.97, 'paid', { source: 'payroll' }), R('PAYROLLTAX:PROLD', 'Payroll — Employer Taxes', 191.63, 'paid', { payee: 'GrayCo', vendor: 'GrayCo', source: 'payroll' }),
  R('PAYROLLTAX_TXPOLD1', 'Payroll Taxes Paid', 500, 'paid', { payee: 'IRS', vendor: 'IRS', desc: '941 deposit' }),
  R('EXP-FUEL', 'Fuel', 60, 'paid', { payee: 'Sample Fuel', vendor: 'Sample Fuel', desc: 'Fuel' })];
