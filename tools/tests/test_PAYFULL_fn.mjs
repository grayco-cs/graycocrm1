/* test_PAYFULL_fn.mjs [repo] — patch PAYFULL without a browser: made-up people, dates and amounts only.
   1 the sub pay rule (every day of 2027, page = server, a moved first period, the approval day) */
import fs from 'fs'; import path from 'path'; import { page, world, tally } from './lib/cutpage.mjs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.'), LIB = R + '/netlify/functions/_lib/', T = tally(), ok = T.ok;
const only = process.argv[3] || '', part = async (n, f) => { if (!only || only.split(',').includes(String(n))) { console.log('— ' + n); try { await f(); } catch (e) { ok(false, 'part ' + n + ' stopped: ' + e.stack.slice(0, 500)); } } };
const add = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const SP = require(LIB + 'subpay.js'), SI = require(LIB + 'subinv.js'), PD = require(LIB + 'paydate.js'), P = page(R);
const same = f => fs.readFileSync(LIB + f[0], 'utf8') === fs.readFileSync(R + '/' + f[1], 'utf8');
const SET = { payAnchorStart: '2026-12-10' };
/* the page with the new block; day = today there */
function pg(o = {}) {
  const day = o.day || '2027-01-04', RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(day + 'T15:00:00Z'); } static now() { return new RD(day + 'T15:00:00Z').getTime(); } }
  const w = world(P, Object.assign({ Date: FD }, o, { day })); w._gcPayDay = PD; w._gcPayDateAdjust = PD.adjust; w.Intl = Intl; w.idbGet = async k => k === 'payrollSettings' ? (o.set === undefined ? SET : o.set) : null;
  w.__GC_PAY = { canSee: () => !o.pm }; w.fetch = async () => ({ ok: false }); w._supaUpsert = (k, v) => { (w.__up = w.__up || []).push([k, v]); };
  w._gcCheckRunSettings = () => Object.assign({ cutoffDay: 3, requireApproval: true }, JSON.parse(w.__store.gc_checkrun_settings || '{}'));
  w.run(fs.readFileSync(R + '/subpay-core.js', 'utf8')); w.run(P.cut('window._gcPayDateFor = function(recvDate, o){', '};')); w._gcInvoiceApproved = iv => iv.status === 'approved' || iv.approved === true;
  w._crm.subs = o.subs || []; w._crm.vendors = [];
  w.run(P.block('patch PAYFULL (owner 12/28) — tools/patch_PAYFULL.py')); return w;
}
const tick = () => new Promise(r => setTimeout(r, 5));

await part(1, async () => {
  ok(same(['subpay.js', 'subpay-core.js']) && same(['payreview.js', 'payreview-core.js']), 'the page\'s copy of the rule is the server\'s file, word for word');
  /* worked out here again without the CRM's calendar: a Friday every 14 days from Dec 25, 2026; the bill in by its Wednesday */
  for (const [name, first, nom0] of [['the calendar in use', '2026-12-10', '2026-12-25'], ['a moved first period', '2026-12-17', '2027-01-01']]) {
    const set = { payAnchorStart: first }, C = SP.cal(set, {}), w = pg({ set }); await tick(); let bad = [], n = 0;
    for (let d = '2027-01-01'; d <= '2027-12-31'; d = add(d, 1)) { let f = nom0; while (add(f, -2) < d) f = add(f, 14); const want = PD.adjust(f), a = SP.where(C, { recv: d }).payDate, b = SI.payDateFor(d, {}, SI.calOf({ payrollSettings: set, gc_checkrun_settings: null })).payDate, c = w._gcPayDateFor(d).payDate; n++; if (a !== want || b !== want || c !== want) bad.push([d, want, a, b, c]); }
    ok(n === 365 && !bad.length, name + ': page, server and the plain sum say the same Friday for all 365 days of 2027', bad.slice(0, 4));
  }
  const C = SP.cal(SET, {}), at = (recv, appr) => SP.where(C, { recv, isApproved: true, approved: appr }).payDate, wait = (recv, today) => SP.where(C, { recv, isApproved: false, today });
  ok(at('2027-01-06', '2027-01-07') === '2027-01-08', 'in Wednesday Jan 6, approved Thursday Jan 7 → Friday Jan 8');
  ok(at('2027-01-06', '2027-01-08') === '2027-01-22', 'in Wednesday Jan 6, approved Friday Jan 8 → Friday Jan 22', at('2027-01-06', '2027-01-08'));
  ok(at('2027-01-07', '2027-01-07') === '2027-01-22' && at('2027-01-20', '2027-01-21') === '2027-01-22', 'in Thursday Jan 7 to Wednesday Jan 20 → Friday Jan 22');
  const a = wait('2027-01-05', '2027-01-06'), b = wait('2027-01-05', '2027-01-08'); ok(a.payDate === '2027-01-08' && /needs the PM's approval by Thursday Jan 7 to be paid Friday Jan 8/.test(a.rule), 'a bill that waits shows the Friday it can still make', a); ok(b.payDate === '2027-01-22', '… and moves on when that Thursday has gone by', b);
  ok(at('2026-12-23', '2026-12-23') === '2026-12-24' && SP.where(C, { recv: '2026-12-23' }).approveBy === '2026-12-23', 'Christmas week: paid Thursday Dec 24, approved by Wednesday Dec 23', SP.where(C, { recv: '2026-12-23' }));
  const none = pg({ pm: true }); await tick(); ok(!none._gcSubPay.ready() && none._gcPayDateFor('2027-01-05').payDate === '', 'no payroll calendar here yet: no date is given');
  const pmw = pg({ pm: true, store: { gc_checkrun_settings: JSON.stringify({ payCal: { v: 1, payAnchorStart: '2026-12-10' } }) } }); await tick(); ok(pmw._gcPayDateFor('2027-01-05').payDate === '2027-01-08', 'a project manager\'s page gets the same Friday from the calendar fields');
  const adm = pg({ set: { payAnchorStart: '2026-12-10', payLagDays: 2, taxId: 'x', employerRate: 9 } }); await tick(); const up = (adm.__up || []).filter(x => x[0] === 'gc_checkrun_settings')[0]; ok(up && up[1].payCal && !('employerRate' in up[1].payCal) && !('taxId' in up[1].payCal), 'the office\'s page leaves only the calendar fields for them', up);
  /* the approval's real moment decides, 11:59 PM in Memphis */
  const bill = o => Object.assign({ id: 'B1', type: 'sub', sub: 'Sample Tile', pid: 'J1', amt: 900, status: 'approved', recvDate: '2027-01-05', payTerms: 'friday' }, o), w = pg({ day: '2027-01-12', projects: [{ id: 'J1', name: 'Sample job', pm: 'Pat Sample' }] }); await tick(); w._gcSubTerms = iv => iv.payTerms || 'friday';
  ok(w._gcSubPay.info(bill({ approvedAt: '2027-01-08T05:58:00Z' })).payDate === '2027-01-08' && w._gcSubPay.info(bill({ approvedAt: '2027-01-08T06:01:00Z' })).payDate === '2027-01-22', 'approved 11:58 PM Thursday → that Friday; 12:01 AM → the next one');
  w.__store.gc_sub_approvals = JSON.stringify([{ id: 'A1', invId: 'B1', status: 'pm_approved', pmDecidedAt: Date.parse('2027-01-07T20:00:00Z') }]);
  ok(w._gcSubPay.info(bill({ approvedAt: '2027-01-11T15:00:00Z' })).payDate === '2027-01-08', 'an approval given Thursday that reached the bill on Monday counts for Thursday');
  ok(w._gcSubPay.dateOf(bill({ payDateOverride: '2027-01-15' })) === '2027-01-15', 'a date an admin set by hand stays');
  ok(w._gcSubPay.pmOf(bill({})) === 'Pat Sample' && w._gcSubPay.pmOf(bill({ enteredBy: 'Pat Sample' })) === '', 'a bill the project manager typed himself does not wait for his own yes');
  /* the server */
  const cal = SI.calOf({ payrollSettings: SET, gc_checkrun_settings: null }); ok(SI.calOf({}) === null && SI.payDateFor('2027-01-05', {}, SI.calOf({})).payDate === '', 'the server gives no date when the payroll settings were not read');
  ok(SI.expectDate({ recvDate: '2027-01-05' }, cal, '2027-01-06', false) === '2027-01-08' && SI.expectDate({ recvDate: '2027-01-05' }, cal, '2027-01-08', false) === '2027-01-22' && SI.expectDate({ recvDate: '2027-01-05', approvedAt: '2027-01-06T15:00:00Z' }, cal, '2027-01-09', true) === '2027-01-22', 'what the sub sees: the Friday it can still make, never a day gone by');
  const html = fs.readFileSync(R + '/index.html', 'utf8') + fs.readFileSync(R + '/portal-app.js', 'utf8') + fs.readFileSync(R + '/bid.html', 'utf8');
  const old = html.match(/(paid the Friday of the following week|paid the next week.{0,3}s Friday|payment issued Friday|se pagan el viernes de la semana siguiente)/g); ok(!old, 'no page still tells the old pay rule', old);
});
/*@@NEXT@@*/
T.end();
