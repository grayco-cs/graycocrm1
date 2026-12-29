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
  if (o.nat) w.__GC_NATIVE_SETTIMEOUT__ = o.nat;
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
await part(2, async () => {
  /* the project manager's one notice on the approval day (made-up people) */
  const Q = require(LIB + 'subpayday.js'), users = [{ name: 'Pat Sample', email: 'pat@example.test', role: 'pm' }, { name: 'Lee Sample', email: 'lee@example.test', role: 'pm' }, { name: 'Ada Sample', email: 'ada@example.test', role: 'admin' }];
  const projects = [{ id: 'J1', name: 'Sample job', pm: 'Pat Sample' }, { id: 'J2', name: 'Other job', pm: 'Lee Sample' }, { id: 'J3', name: 'No PM job', pm: '' }], iv = (id, sub, o) => Object.assign({ id, type: 'sub', sub, pid: 'J1', amt: 4321.5, status: 'received', recvDate: '2027-01-05' }, o);
  const run = async (when, invs, st = {}, away = {}) => { const bells = st.bells = st.bells || {}, push = []; Object.assign(Q.D, { base: () => 'https://crm.test', away: async () => away, core: () => ({ kvRead: async () => ({ payrollSettings: st.set === undefined ? SET : st.set, gc_checkrun_settings: null, gc_sub_approvals: invs.map(v => ({ id: 'A' + v.id, invId: v.id, pid: v.pid, sub: v.sub, amt: v.amt, status: v.q || 'pending_pm', pmName: 'Pat Sample' })) }), crmData: async () => ({ projects, users, invs }) }),
    bell: async (e, o) => { const k = e[0] + o.key; if (bells[k]) return { added: [] }; bells[k] = o; return { added: e }; }, push: async (e, p) => { push.push([e, p]); return { sent: 1 }; } }); const r = await Q.run({ now: Date.parse(when) }); return { r, push, bells }; };
  const L = [iv('B1', 'Sample Tile'), iv('B2', 'Sample Roofing'), iv('B3', 'Sample Paint', { pid: 'J3' }), iv('B4', 'Sample Drywall', { recvDate: '2027-01-07' }), iv('B5', 'Sample Floors', { enteredBy: 'Pat Sample' }), iv('B6', 'Sample Fence', { status: 'void' })], st = {};
  ok(!(await run('2027-01-07T12:30:00Z', L, st)).push.length, 'Thursday 6:30 AM: nothing yet');
  const a = await run('2027-01-07T13:05:00Z', L, st); ok(a.push.length === 1 && a.push[0][0].join() === 'pat@example.test', 'Thursday 7:05 AM: one notice, to the job\'s own project manager', a.push);
  const p = (a.push[0] || [])[1] || {}; ok(/2 sub bills wait/.test(p.title) && /Sample Tile, Sample Roofing/.test(p.body) && /Friday Jan 8/.test(p.body) && !/Paint|Drywall|Floors|Fence/.test(p.body), 'it names the subs whose bills he can still approve for this Friday, and only those', p);
  ok(!/\$|4,?321/.test(JSON.stringify(p)), 'no amount on the lock screen'); ok(/#apx=subs$/.test(p.url), 'a tap opens those bills', p.url);
  ok(!(await run('2027-01-07T13:10:00Z', L, st)).push.length, 'five minutes later: not a second time');
  ok(!(await run('2027-01-07T13:05:00Z', [iv('B9', 'X', { status: 'approved', q: 'pm_approved' })], {})).push.length, 'nothing waits: nothing is sent');
  ok(!(await run('2027-01-14T13:05:00Z', L, {})).push.length && !(await run('2027-01-06T13:05:00Z', L, {})).push.length, 'no notice on a Thursday without payroll, or on another day');
  const h = await run('2026-12-23T13:05:00Z', [iv('H1', 'Sample Tile', { recvDate: '2026-12-22' })], {}); ok(h.push.length === 1 && /Thursday Dec 24/.test(h.push[0][1].body), 'Christmas week: the notice comes on Wednesday Dec 23', h.push);
  const two = await run('2027-01-07T13:05:00Z', [iv('B1', 'Sample Tile'), iv('C1', 'Sample Stone', { pid: 'J2' })], {}); ok(two.push.length === 2 && /Sample Tile/.test(two.push.find(x => x[0][0][0] === 'p')[1].body) && !/Stone/.test(two.push.find(x => x[0][0][0] === 'p')[1].body), 'two project managers: each his own bills only', two.push);
  const aw = await run('2027-01-07T13:05:00Z', L, {}, { 'pat@example.test': {} }); ok(!aw.push.length && Object.keys(aw.bells).length === 1, 'on Away: it waits in his bell, nobody else gets it');
  ok(!/sms|sendText|sendMail|twilio/i.test(fs.readFileSync(LIB + 'subpayday.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'no text and no e-mail in it');
  /* his own list in the app */
  const w = pg({ day: '2027-01-05', store: { grayco_user: 'Pat Sample' }, projects, users, invoices: L }); await tick();
  ok(w._gcSubPay.mineFirst('B1') === true && w._gcSubPay.mineFirst('B4') === false && w._gcSubPay.mineFirst('B5') === false, 'his bills for this payday come first'); ok(w._gcSubPay.why('B1') === 'needs your approval by Thursday Jan 7 to be paid Friday Jan 8', 'with the Thursday', w._gcSubPay.why('B1'));
});
/* a page that can pay: the bills, the check list, the register, the pay lists and the papers check are the page's own code */
const NAT = setTimeout, wait = ms => new Promise(r => NAT(r, ms || 150));
async function pp(o = {}) {
  const users = [{ name: 'Olive Office', email: 'olive@example.test', role: 'Office' }, { name: 'Pat Sample', email: 'pat@example.test', role: 'PM' }];
  const w = pg(Object.assign({ nat: NAT, users, projects: [{ id: 'J1', name: 'Sample job', pm: 'Pat Sample', autoPO: 'PO-1', subs: [] }, { id: 'J2', name: 'No PM job', pm: '' }], subs: [{ id: 'S1', name: 'Sample Tile', coi: true, insExp: '2028-01-01', w9: true }, { id: 'S2', name: 'Bare Sub' }] }, o, { store: Object.assign({ grayco_user: 'Olive Office', grayco_sb_url: 'https://db.test', grayco_sb_key: 'k' }, o.store) }));
  w.__GC_NATIVE_SETTIMEOUT__ = NAT; w.setTimeout = NAT; w.clearTimeout = clearTimeout; w.performance = { now: () => 99999 }; w._gcAdp = null; w.__reg = []; w._gcAddToRegister = r => { w.__reg.push(JSON.parse(JSON.stringify(r))); };
  w._gcMeUser = () => users.find(u => u.name === w.__store.grayco_user); w.confirm = () => true; w._gcSubsReady = () => true; w.__GC_PAY.canSee = () => w.__store.grayco_user === 'Olive Office';
  w._gcScope = { on: () => false }; w.fetch = async u => ({ ok: true, json: async () => /key=in/.test(u) ? [{ key: 'invs', value: JSON.parse(JSON.stringify((o.cloud || (() => w._crm.invoices))())) }] : [{ key: 'payrollSettings', value: SET }] });
  w._gcDraftCheck = c => { const q = JSON.parse(w.__store.gc_check_queue || '[]'); const x = Object.assign({ id: 'D' + q.length, status: 'entered' }, c); q.unshift(x); w.__store.gc_check_queue = JSON.stringify(q); return x; };
  w._gcVoidCheck = (id, why) => { const q = JSON.parse(w.__store.gc_check_queue), was = q.find(x => x.id === id); w.__store.gc_check_queue = JSON.stringify(q.map(x => x.id === id ? Object.assign({}, x, { status: 'voided', voidNote: why }) : x)); w._gcPartPaid.voided(was, why); };
  w.run(P.block('patch PARTPAID (12/24): a sub or supplier bill')); w.run(P.block('__GC_PATCH_AUTO6__')); w.run(P.block('GrayCo — Approve STICKS')); w.run(P.block('var SUB_SCHED = {')); w._gcSubTerms = iv => iv.payTerms || 'friday'; await wait(20);
  w.bill = id => w._crm.invoices.find(x => x.id === id); w.q = () => JSON.parse(w.__store.gc_check_queue || '[]'); w.appr = () => JSON.parse(w.__store.gc_sub_approvals || '[]');
  w.runOn = d => { const A = w._gcAdp.core; return A.subRun(d, w._crm.invoices, A.crsOf(w._gcCheckRunSettings()), {}, '2027-01-04', iv => iv.payTerms || 'friday'); };
  return w;
}
const B = o => Object.assign({ id: 'B1', type: 'sub', sub: 'Sample Tile', subId: 'S1', pid: 'J1', amt: 900, status: 'approved', approvedAt: '2027-01-04T15:00:00Z', recvDate: '2027-01-04', payTerms: 'friday' }, o), V = o => Object.assign({ no: '5123', date: '2027-01-04', amt: 900, acct: 'Operating', why: 'he needed it today', files: [] }, o);
await part(3, async () => {
  let w = await pp({ invoices: [B()] }), O = w._gcOwnCheck, r = await O.record(w.bill('B1'), V()), b = w.bill('B1');
  ok(w.runOn('2027-01-08').lines.length === 0 && r.ok, 'our own check on a bill: it is off the Friday run', r);
  const p = (b.payments || [])[0] || {}; ok(b.status === 'paid' && p.amount === 900 && p.checkNo === '5123' && p.account === 'Operating' && p.own === true && p.date === '2027-01-04' && p.why === 'he needed it today' && p.writtenBy === 'Olive Office' && !!p.writtenAt, 'number, date, amount, account, reason, who and when are on the bill', p);
  const c = w.q()[0] || {}; ok(w.q().length === 1 && c.status === 'signed' && c.checkNo === '5123' && c.account === 'Operating' && c.billPay === p.id && c.payDate === '2027-01-04', 'one check in the check list', w.q());
  ok(w.__reg.length === 1 && w.__reg[0].srcInvId === 'B1' && w.__reg[0].amount === 900 && w.__reg[0].checks[0].no === '5123', 'one line in the register, with the check', w.__reg);
  r = await w._gcPartPaid.pay('B1', { method: 'check', checkNo: '9', anyway: true }); ok(!r.ok && /Already paid/.test(r.error), 'it cannot be paid again', r);
  ok(w._gcPaidToSubs(2027).length === 1 && w._gcPaidToSubs(2027)[0].amount === 900, 'the sub\'s year total has it once', w._gcPaidToSubs(2027));
  ok(O.used('5123', 'Operating').length === 1 && O.used('05123', 'operating').length === 1 && !O.used('5123', 'Payroll').length, 'the same number from the same account is noticed', O.used('5123', 'Operating'));
  const n = O.cashed([{ checkNo: '5123', amount: 900, date: '2027-01-11' }], 'Operating'); await wait(60); ok(n === 1 && w.bill('B1').payments[0].cashedAt === '2027-01-11' && w.q()[0].cashedAt === '2027-01-11' && w.__reg.length === 1, 'its bank line marks it as cashed, nothing is booked again', [n, w.bill('B1').payments]);
  w._gcVoidCheck(w.q()[0].id, 'wrong bill'); await wait(60); b = w.bill('B1'); ok(b.status === 'approved' && !(b.payments || []).length && b.voidedPayments.length === 1 && b.voidedPayments[0].voidWhy === 'wrong bill' && w.q()[0].status === 'voided' && w.runOn('2027-01-08').lines.length === 1, 'voided with a reason: nothing is deleted, the bill is back on the list', b);
  /* a part */
  w = await pp({ invoices: [B()] }); r = await w._gcOwnCheck.record(w.bill('B1'), V({ amt: 400 })); b = w.bill('B1'); ok(r.ok && r.left === 500 && w.runOn('2027-01-08').lines[0].amt === 500 && w.__reg.length === 1 && w.__reg[0]._sofar === 1 && w.__reg[0].paidSoFar === 400, 'a part: the rest stays on the run, the bill\'s own register line says how much', [r, w.__reg]);
  /* before the project manager said yes */
  w = await pp({ invoices: [B({ status: 'received', approvedAt: '' })] }); w.run(P.block('GrayCo Sub Payment Chain')); w.run(P.block('GrayCo — Approve STICKS').replace(/__GC_APPROVE_STICKS__/g, 'x2')); w._gcQueueSubApprovals();
  ok(w.appr().length === 1 && w.appr()[0].status === 'pending_pm', 'a bill waits for its project manager', w.appr());
  r = await w._gcOwnCheck.record(w.bill('B1'), V()); w._gcQueueSubApprovals(); b = w.bill('B1');
  ok(r.ok && b.paidBeforePm && b.payments[0].beforePm === true && w.appr()[0].status === 'pending_pm', 'paid before his approval: marked so, and still on his list', [b.paidBeforePm, w.appr()]);
  w.__store.grayco_user = 'Pat Sample'; ok(/Paid by our own check 5123/.test(w._gcSubPay.why('B1')) && /before your approval/.test(w._gcSubPay.why('B1')) && /he needed it today/.test(w._gcSubPay.why('B1')), 'he reads that it was paid, and why', w._gcSubPay.why('B1'));
  w._gcPmDecideSub('B1', true, ''); b = w.bill('B1'); ok(b.status === 'paid' && b.approvedBy === 'Pat Sample' && !!b.paidBeforePm.seenAt && w.appr()[0].status === 'pm_approved' && w.q().length === 1, 'his yes makes no second check and the bill stays paid', [b, w.q().length]);
  w = await pp({ invoices: [B({ status: 'received', approvedAt: '' })] }); await w._gcOwnCheck.record(w.bill('B1'), V()); w.__store.grayco_user = 'Pat Sample'; w._gcPmDecideSub('B1', false, 'work is not done'); b = w.bill('B1'); ok(b.status === 'paid' && b.notAgreed.note === 'work is not done' && /does not agree/.test(w.__store.gc_office_tasks || ''), 'his no: the money stays where it is, the office is told', [b.status, b.notAgreed]);
  /* without papers */
  w = await pp({ invoices: [B({ sub: 'Bare Sub', subId: 'S2' })] }); r = await w._gcPartPaid.pay('B1', { method: 'check', checkNo: '1' }); ok(!r.ok && /W-9/.test(r.error), 'the run does not pay a sub without COI and W-9', r);
  r = await w._gcOwnCheck.record(w.bill('B1'), V()); b = w.bill('B1'); ok(r.ok && /W-9/.test(b.payments[0].noPapers) && /Paper missing/.test(w.__store.gc_office_tasks || ''), 'our own check goes, the missing paper stays open for the office', [r, b.payments]);
  /* a bank file that went out */
  w = await pp({ invoices: [B()], store: { gc_checkrun_settings: JSON.stringify({ bankFiles: [{ date: '2027-01-08', at: '2027-01-08T15:00:00Z', by: 'Olive Office', paid: { B1: 900 } }] }) } }); ok(!!w._gcSubPay.sentIn(w.bill('B1')) && w.runOn('2027-01-08').lines.length === 1 && w.runOn('2027-01-22').held.length === 1, 'a bill in a bank file is not in the next run a second time', w.runOn('2027-01-22'));
  r = await w._gcOwnCheck.record(w.bill('B1'), V()); ok(!r.ok && /bank payment file/.test(r.error) && !(w.bill('B1').payments || []).length, '… and gets no second check', r);
  r = await w._gcPartPaid.pay('B1', { method: 'bank', checkNo: 'GC-1' }); ok(r.ok, '… and can be marked paid by the bank', r);
  /* a check without a bill */
  w = await pp({ invoices: [] }); const own = { id: 'INVOWN1', type: 'sub', sub: 'Sample Tile', subId: 'S1', pid: 'J1', amt: 900, recvDate: '2027-01-04', needsInvoice: true, status: 'received', createdAt: '2027-01-04T15:00:00Z', payTerms: 'friday' };
  r = await w._gcOwnCheck.record(own, V(), { fresh: true }); ok(r.ok && w.bill('INVOWN1').needsInvoice === true && w.bill('INVOWN1').status === 'paid', 'a check without a bill makes one: invoice still needed', [r, w._crm.invoices]);
  const late = B({ id: 'P1', invNum: '77', status: 'received', approvedAt: '', createdAt: '2027-01-06T15:00:00Z', recvDate: '2027-01-06', amt: 950 }); w._crm.invoices = [late].concat(w._crm.invoices); ok(w._gcOwnCheck.sweep() === 0 && w._gcSubPay.hold(late).kind === 'join' && !(await w._gcPartPaid.pay('P1', { method: 'check', anyway: true })).ok, 'an invoice with another amount: a person is asked, it is not paid meanwhile', w._gcSubPay.hold(late));
  late.amt = 900; ok(w._gcOwnCheck.sweep() === 1, 'the invoice with the same sub, job and amount joins the check'); await wait(200); b = w.bill('P1'); const a = w.bill('INVOWN1');
  ok(b.status === 'paid' && b.payments.length === 1 && b.payments[0].checkNo === '5123' && a.status === 'void' && a.joinedTo === 'P1' && w.q()[0].subInvId === 'P1', 'the check is on the invoice, the stand-in is closed, nothing is paid twice', [b, a]);
  ok(w._gcPaidToSubs(2027)[0].amount === 900 && w.__reg.some(x => x._gone && x.srcInvId === 'INVOWN1'), 'the year total stays one payment', [w._gcPaidToSubs(2027), w.__reg]);
});
await part(4, async () => {
  /* nothing leaves a bill unpaid without a word */
  const D = '2027-01-08', L = [B({ id: 'OK1' }), B({ id: 'ZERO', amt: 0 }), B({ id: 'NOJOB', pid: 'GONE' }), B({ id: 'BARE', sub: 'Bare Sub', subId: 'S2' }), B({ id: 'WHO', sub: 'Nobody Known', subId: '' }), B({ id: 'WAIT', status: 'received', approvedAt: '' }), B({ id: 'MAN', payTerms: 'manual' }), B({ id: 'LATER', recvDate: '2027-01-07' }), B({ id: 'BIG', type: 'Sub' }), B({ id: 'VOID', status: 'void', approved: true }), B({ id: 'DEL', deleted: true }), B({ id: 'TXT', recvDate: '01/04/2027' }), B({ id: 'BACK', status: 'denied', approvedAt: '' })];
  const w = await pp({ invoices: L, store: { gc_sub_approvals: JSON.stringify([{ invId: 'BACK', pid: 'J1', status: 'pending_pm', kickedBackToPm: true, deniedBy: 'Olive Office', denyNote: 'amount is wrong', pmName: 'Pat Sample' }]) } }); w._gcSubTerms = iv => iv.payTerms;
  const on = w.runOn(D).lines.map(l => l.id).sort().join(), not = w._gcSubPay.notOn(D, iv => iv.payTerms), by = Object.fromEntries(not.map(x => [x.id, x]));
  ok(on === 'BIG,NOJOB,OK1,TXT', 'the run: every approved bill, also with an unusual type or date; no void and no deleted bill', on);
  ok(['ZERO', 'BARE', 'WHO', 'WAIT', 'MAN', 'LATER', 'BACK'].every(k => by[k] && by[k].why && by[k].act) && !by.VOID && !by.DEL, 'every other open bill is on "Not on this list yet" with a reason and a button', not);
  ok(/amount/.test(by.ZERO.why) && /W-9/.test(by.BARE.why) && /not on the Subs list/.test(by.WHO.why) && /needs the PM's approval/.test(by.WAIT.why) && /pick a day/.test(by.MAN.why) && /Friday Jan 22/.test(by.LATER.why) && /Sent back to the PM by Olive Office: amount is wrong/.test(by.BACK.why), 'the reasons are in plain words', not.map(x => x.why));
  const h = w._gcSubPay.runRows(D, iv => iv.payTerms); ok(/Not on this list yet \(7\)/.test(h) && !/<details[^>]* open/.test(h) && !/navy|#0f2440|#1e3a5f/.test(h), 'it is one closed line');
  const due = null; w.run(P.block('window._gcChecksDue = async function')); w._gcCheckRunSettings = () => Object.assign({ cutoffDay: 3, requireApproval: true, requireCompliance: true }, JSON.parse(w.__store.gc_checkrun_settings || '{}')); const d2 = await w._gcChecksDue(D); ok(d2.subs.map(x => x.id).sort().join() === on, 'the Friday "Checks to write" list says the same', d2.subs.map(x => x.id)); ok(!d2.subs.concat(d2.blocked).some(x => /VOID|DEL/.test(x.id)), '… and has no void bill');
  /* the bank file */
  const M = require(R + '/moneyreview.js'); ok(/_gcSubPay\.hold/.test(fs.readFileSync(R + '/moneyreview.js', 'utf8')), 'the bank file asks the same question');
  /* a bill the project manager typed in himself */
  const s = await pp({ invoices: [B({ id: 'T1', status: 'received', approvedAt: '', enteredBy: 'Pat Sample' })], store: { grayco_user: 'Pat Sample', gc_sub_approvals: JSON.stringify([{ invId: 'T1', pid: 'J1', status: 'pending_pm', pmName: 'Pat Sample' }]) } });
  ok(s._gcPmDecideSub('T1', true) === false && s.bill('T1').status === 'received' && !s.q().length, 'he cannot approve it himself'); s.__store.grayco_user = 'Olive Office'; s._gcQueueSubApprovals(); ok(s.appr()[0].pmName === '' && s.appr()[0].selfTyped === true, 'it goes to an admin or the office', s.appr()); s._gcPmDecideSub('T1', true); ok(s.bill('T1').status === 'approved', '… who can', s.bill('T1'));
  /* an admin's no goes back to the project manager */
  const k = await pp({ invoices: [B({ id: 'K1', status: 'received', approvedAt: '' })], store: { gc_sub_approvals: JSON.stringify([{ invId: 'K1', pid: 'J1', status: 'pending_pm', pmName: 'Pat Sample' }]) } }); k._gcPmDecideSub('K1', false, 'look again'); k._gcQueueSubApprovals(); ok(k.appr()[0].status === 'pending_pm' && k.appr()[0].kickedBackToPm === true, 'an office no stays with the project manager', k.appr());
  /* Complete & Invoice */
  const c = await pp({ invoices: [B({ id: 'C1', amt: 1000 })], projects: [{ id: 'J1', name: 'Sample job', pm: 'Pat Sample', subs: [{ subId: 'S1', name: 'Sample Tile LLC', bidAmt: '2500' }] }] }), j = c._crm.projects[0], bl = c._gcSubPay.bidLeft(j, 'Sample Tile', 'S1'); ok(bl.bid === 2500 && bl.billed === 1000 && bl.left === 1500, 'a finished task bills only what is left of the bid', bl);
  c._crm.invoices.push(B({ id: 'C2', amt: 1500 })); ok(c._gcSubPay.bidLeft(j, 'Sample Tile', 'S1').left === 0, '… and nothing when the bid is billed');
  /* the year total for the 1099 */
  const y = await pp({ invoices: [B({ id: 'Y1', status: 'paid', amt: 3000, payments: [{ id: 'a', amount: 1000, date: '2026-12-30' }, { id: 'b', amount: 2000, date: '2027-01-08' }] }), B({ id: 'Y2', sub: 'Sample Tile, LLC', subId: '', status: 'partial', amt: 5000, payments: [{ id: 'c', amount: 700, date: '2027-02-05' }] }), B({ id: 'Y3', status: 'approved', amt: 9000 })],
    expenses: [{ id: 'E1', subInvId: 'Y1', vendor: 'Sample Tile', amt: 3000, date: '2027-01-08', status: 'paid' }, { id: 'E2', vendor: 'Lumber Store', amt: 800, date: '2027-01-08', status: 'paid' }, { id: 'E3', vendor: 'Sample Tile', amt: 60, date: '2027-01-09', status: 'paid', payMethod: 'Check' }, { id: 'E4', vendor: 'Sample Tile', amt: 90, date: '2027-01-09', status: 'paid', payMethod: 'Credit Card' }],
    store: { gc_check_queue: JSON.stringify([{ id: 'q1', isSub: true, status: 'written', emp: 'Sample Tile', amount: 2000, subInvId: 'Y1', payDate: '2027-01-08' }]) } }), yl = y._gcPaidToSubs(2027); ok(yl.length === 1 && yl[0].amount === 2760, 'the 1099 total: what was paid in that year, once, under one name; no store and no card', yl); ok(y._gcPaidToSubs(2026)[0].amount === 1000, '… a payment in December counts for December\'s year', y._gcPaidToSubs(2026));
  const html = fs.readFileSync(R + '/index.html', 'utf8'); ok(/if\(k==="invoices"\)k="invs"/.test(html) && !/status:'pending_pm', pm:job\.pm\|\|myName\(\), photo/.test(html), 'a bill typed in on the job page is saved like every bill');
  ok(/var lost = !!pid && ev\.kind === 'invoice' && !proj\(pid\)/.test(html), 'a portal invoice for a job that is gone comes in without a job');
});
await part(5, async () => {
  /* the sub's own portal */
  process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'; globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [], text: async () => '[]', headers: { get: () => null } });
  const PA = require(R + '/netlify/functions/portal-access.js')._subreview, inv = [B({ id: 'A', status: 'paid', paidDate: '2027-01-04', payments: [{ id: 'x', amount: 900, method: 'check', date: '2027-01-04', why: 'he needed it today', account: 'Operating', own: true }] }), B({ id: 'C', payments: [{ id: 'y', amount: 400, method: 'check', date: '2027-01-04' }] })];
  const l = await PA.partnerInvoices({ data: { invs: inv, payrollSettings: SET }, sub: { id: 'S1', name: 'Sample Tile' }, jobs: [{ id: 'J1', name: 'Sample job' }] }), a = l.find(x => x.id === 'A'), c = l.find(x => x.id === 'C');
  ok(a.state === 'paid' && a.byCheck === true && a.paidDate === '2027-01-04', 'the portal says "Paid by check" with its date', a); ok(c.part && c.part.amount === 400 && c.part.byCheck, '… and a part that is paid', c); ok(!/needed it today|Operating/.test(JSON.stringify(l)), '… never our reason or our account');
});
/*@@NEXT@@*/
T.end();
