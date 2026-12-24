// test_CLOSEFREE_fn.mjs — 24 Dec (release tester): a job counts as no-charge only when nothing can be owed. The core rules, made-up jobs, no page.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), C = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../payreview-core.js'));
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i || '').slice(0, 300))); };
const PM = { id: 'u1', name: 'Pat Sample', email: 'pat@example.test' }, AD = { id: 'u2', name: 'Olive Owner', email: 'o@example.test', admin: true }, J = { id: 'J', status: 'active', pct: 100, pm: 'Pat Sample', pmEmail: 'pat@example.test' };
const inv = x => ({ id: 'I', pid: 'J', type: 'client', amt: 900, status: 'sent', ...x }), co = x => ({ id: 'C', pid: 'J', amt: 500, status: 'approved', ...x });
const f = (invs, cos, x, p) => ({ money: C.moneyOpen(p || J, invs, cos), invoices: invs.filter(i => i.status !== 'void').length, unpaid: invs.filter(i => !/paid|void/.test(i.status)).map(i => i.id), listsRead: true, whyFree: 'warranty', ...x });
const press = (F, who, p) => C.pressComplete(p || J, who || PM, F);
let r = press(f([], [])); ok('warranty work, lists read, a reason: closed, the reason is kept', r.ok && r.final && r.patch.pmCloseout.noCharge === 'warranty' && r.patch.pmCloseout.by === 'Pat Sample' && !!r.patch.pmCloseout.at, r);
r = press(f([], [], { whyFree: '' })); ok('no reason: stays open and asks', !r.ok && r.needWhy === true, r);
for (const [m, x] of [['not read', { listsRead: undefined }], ['read failed', { listsRead: false }]]) for (const w of [PM, AD]) { r = press(f([], [], x), w); ok('invoice list ' + m + ' (' + (w.admin ? 'admin' : 'PM') + '): not closed', !r.ok && !r.final && !(r.patch && r.patch.status), r); }
r = C.confirmCloseout(J, PM, f([], [], { listsRead: undefined })); ok('"Confirm my closeout" goes the same way: not closed', !r.ok, r);
r = press(f([inv()], [])); ok('an unpaid invoice: not closed', !r.ok && /900/.test(r.msg), r);
r = press(f([inv({ status: 'draft' })], [])); ok('a draft invoice: not closed', !r.ok, r);
r = press(f([], [co()])); ok('an approved change order, no contract price: not closed', !r.ok, r);
r = press(f([], [co({ status: 'open', signedAt: '2026-12-20' })])); ok('a signed change order: not closed', !r.ok, r);
r = press(f([], [], { coMoney: 500 })); ok('a change order kept on the job itself: not closed', !r.ok, r);
r = press(f([], [co({ status: 'declined' })])); ok('a declined change order does not hold it', r.ok && r.final, r);
r = press(f([], [], {}, { ...J, contract: 8000 }), PM, { ...J, contract: 8000 }); ok('a contract price, nothing billed: not closed', !r.ok && /8,000/.test(r.msg), r);
/* 24 Dec (release tester): an Assistant PM or a superintendent typed in as the job's PM never closes it out; an admin and the office can */
const PAIDINV = [inv({ status: 'paid', paid: 900, paidAmt: 900 })], JP = { ...J, contract: 900 }, paidF = f(PAIDINV, [], {}, JP);
r = press(paidF, PM, JP); ok('paid in full: its PM closes it', r.ok && r.final && r.patch.pmCloseout.how === 'pm', r);
for (const role of ['apm', 'Assistant PM', 'Assistant Project Manager', 'superintendent', 'Superintendent', 'super']) for (const [w, F, P] of [['paid', paidF, JP], ['no charge', f([], []), J]]) {
  const who = { ...PM, role }; r = press(F, who, P); const q = C.confirmCloseout(P, who, F); ok(role + ' typed in as the PM (' + w + '): refused, press and confirm', !r.ok && r.refused && !r.patch && !q.ok && q.refused && !q.patch, [r, q]); }
for (const role of ['Project Manager', 'pm', 'Senior Project Manager', 'Insurance PM', '']) { r = press(paidF, { ...PM, role }, JP); ok('role "' + role + '": the PM still closes it', r.ok && r.final, r); }
const SP = { ...JP, pm: 'Sam Super', pmEmail: 'sam@example.test' }; for (const who of [AD, { id: 'u3', name: 'Fran Office', email: 'f@example.test', office: true }]) { r = press(paidF, who, SP); ok('a superintendent is typed in as the PM: ' + (who.admin ? 'an admin' : 'the office') + ' closes it', r.ok && r.final && r.patch.pmCloseout.how === 'staff', r); }
r = press(paidF, { ...AD, role: 'superintendent', pm: 1 }, { ...JP, pm: AD.name }); ok('an admin who is also the PM: closes it', r.ok && r.final, r);
console.log('CLOSEFREE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
