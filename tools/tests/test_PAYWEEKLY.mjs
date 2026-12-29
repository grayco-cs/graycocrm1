// test_PAYWEEKLY.mjs <build-dir> [shotDir] — patch PAYWEEKLY on the real page (offline, MADE-UP people and amounts): Payroll > ADP hand-off shows the week with
//   hours and pay per person, what to check, who approved it and what changed since; the payroll of the payday lists its weeks. Env GC_HARNESS = harness file.
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs');
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
const L = (name, reg, ot, gross) => ({ empId: name, name, reg, ot, em: 0, cls: 0, hours: reg + ot, gross });
let WEEK = { week: { sun: '2026-12-27', from: '2026-12-27', to: '2027-01-02', payday: '2027-01-15' }, people: [L('Ann Alder', 40, 8, 1040), L('Ben Brick', 32, 0, 960), L('Dee Drift', 0, 0, 0)], hours: 80, gross: 2000, check: ['Dee Drift, Tue Dec 29, in 08:00: no clock-out, no pay for it yet.'], approved: null, changes: [] };
const RUN = { id: 'PRsrv_2027-01-15', from: '2026-12-27', to: '2027-01-09', payDate: '2027-01-15', status: 'draft', grossOnly: true, lines: [{ empId: 'Ann Alder', name: 'Ann Alder', payType: 'hourly', hours: 48, otHours: 8, gross: 1200, grossParts: [], flags: [] }],
  weeks: [{ from: '2026-12-27', to: '2027-01-02', hours: 80, gross: 2000, by: 'Amy Admin', at: '2027-01-06T15:00:00Z', changes: ['Ben Brick 32.00 → 31.00 hours'] }, { from: '2027-01-03', to: '2027-01-09', hours: 8, gross: 160, by: '', at: '', changes: [], last: true }] };
let DR = [];
resetCloud(); cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
for (const k of ['timesheets', 'payrollRuns', 'payrollProfiles', 'projects', 'leads', 'schedule', 'invs', 'invoices']) cset(k, []); cset('payrollSettings', { payPaidThrough: '2026-12-26' }); cset('gc_tombstones', {});
onFn('adp', async ({ body }) => { const op = (body || {}).op; return { status: 200, body: JSON.stringify(op === 'payDrafts' ? { ok: true, drafts: DR, week: WEEK } : op === 'status' ? { ok: true, bank: { ready: false }, api: { connected: false } } : { ok: false, error: 'not in this test' }) }; });
for (const kind of ['pc', 'phone']) {
  WEEK = Object.assign({}, WEEK, { approved: null, changes: [] }); DR = [];
  const A = await computer('adm_' + kind, Object.assign({ build: BUILD, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');}catch(e){}`] }, kind === 'phone' ? { mobile: true } : {}));
  ok(await signIn(A, ADMIN, 60000), kind + ': signed in');
  await waitFor(A, () => !!(window.__GC_PAY && window._gcAdpRender && window._gcPayReview && window.__GC_PAY.isAdmin()), null, 150000); await sleep(2500);
  await A.ev(() => window._gcOpenPayroll()); await waitFor(A, () => !!document.querySelector('[data-pr-week]'), null, 40000); await sleep(400);
  const txt = s => A.ev(q => { const e = document.querySelector(q); return e ? e.innerText : ''; }, s), snap = async n => { if (!SHOTS) return; await A.ev(() => { const e = document.querySelector('[data-pr-week]'); if (e) e.scrollIntoView({ block: 'center' }); }); await sleep(300); await A.page().screenshot({ path: SHOTS + '/' + kind + '_' + n + '.png' }); };
  let t = await txt('[data-pr-week]'); ok(/Payroll week .*Dec 27.*Jan 2/.test(t) && /3 people, 80\.00 hours, \$2,000\.00/.test(t) && /Waiting for approval/.test(t), kind + ': the week with the pay', t);
  ok(/Dee Drift.*no clock-out/.test(t), kind + ': the missing clock-out is named');
  await A.ev(() => document.querySelector('[data-pr-week] summary').click()); await sleep(300); t = await txt('[data-pr-week]');
  ok(/Ann Alder/.test(t) && /40\.00 h \+ 8\.00 h at 1\.5/.test(t) && /\$1,040\.00/.test(t) && !/undefined|NaN/.test(t), kind + ': hours and pay per person', t);
  const w = await A.ev(() => { const r = document.querySelector('[data-pr-week]').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; }); ok(w.l >= 0 && w.r <= w.w + 1, kind + ': fits the screen', w); await snap('1_week');
  await A.ev(() => { window.__op = 0; const o = window._gcOpenApprovals; window._gcOpenApprovals = function(){ window.__op++; }; document.querySelector('[data-pr-weekgo]').click(); window._gcOpenApprovals = o; }); ok(await A.ev(() => window.__op) === 1, kind + ': the button opens Approvals');
  WEEK = Object.assign({}, WEEK, { approved: { by: 'Amy Admin', at: '2027-01-06T15:00:00Z' }, changes: ['Ben Brick 32.00 → 31.00 hours'] }); DR = [{ id: RUN.id, run: RUN, periodStart: RUN.from, periodEnd: RUN.to, payDate: RUN.payDate, payday: RUN.payDate, card: 'c', status: 'waiting' }];
  await A.ev(() => { window._gcPayReview._dr.at = 0; window._gcAdpRender && window._gcOpenPayroll(); }); await waitFor(A, () => !!document.querySelector('[data-pr-weekok]'), null, 30000); await sleep(300); t = await txt('[data-pr-week]');
  ok(/Approved by Amy Admin/.test(t) && /Ben Brick 32\.00 → 31\.00 hours/.test(t) && !/Open Approvals/.test(t), kind + ': approved, and what changed since', t);
  await A.ev(id => { const b = document.querySelector('[data-pr-dopen="' + id + '"]'); if (b && !document.querySelector('[data-pr-weeks]')) b.click(); }, RUN.id); await sleep(400); t = await txt('[data-pr-weeks]');
  ok(/Approved by Amy Admin\. Changed since: Ben Brick/.test(t) && /Approved with this payroll/.test(t), kind + ': the payroll lists its weeks', t); await snap('2_approved');
}
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
