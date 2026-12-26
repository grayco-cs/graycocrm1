// test_CJBAL_fn.mjs <build-dir> — the Certificate of Completion packet's "Balance due": this customer's open invoices, less what he paid. Made-up data.
import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok, w = world(P);
w.run(P.cut('window._cjBalance=function', '};')); if (P.line('window._cjUnsent=') > 0) w.run(P.cut('window._cjUnsent=', '};'));
const I = (id, type, amt, status, more) => Object.assign({ id, pid: 'J1', type, amt, status }, more), bal = l => w._cjBalance('J1', l);
ok(bal([I('I1', 'client', 50000, 'paid'), I('S1', 'sub', 18500, 'approved', { sub: 'Made Up Electric' }), I('I2', 'client', 50000, 'void')]) === 0, '1 paid up, one open sub bill, one voided invoice: 0');
ok(bal([I('I1', 'client', 20000, 'partial', { amountPaid: 15000, payments: [{ id: 'p', amount: 15000 }] })]) === 5000, '2 15,000 paid of 20,000: 5,000');
ok(bal([I('I1', 'client', 20000, 'sent'), I('I2', 'client', 300.45, 'overdue'), I('V1', 'vendor', 900, 'approved'), I('I3', 'client', 700, 'sent', { archived: true })]) === 20300.45, '3 unpaid invoices are still owed, supplier bills and archived ones are not');
ok(bal([I('I1', 'client', 50000, 'paid'), I('I9', 'client', 10000, 'draft')]) === 0, '4 a draft is not owed yet');
ok(!!w._cjUnsent && w._cjUnsent('J1', [I('I1', 'client', 50000, 'paid'), I('I9', 'client', 10000, 'draft')]) === true && w._cjUnsent('J1', [I('I1', 'client', 50000, 'paid'), I('S9', 'sub', 100, 'draft'), I('I8', 'client', 100, 'draft', { archived: true })]) === false, '5 but it is seen');
/* the packet's own words */
Object.assign(w, { _cjToday: () => '2026-12-29', _cjWarranty: () => [], _cjEsc: x => String(x == null ? '' : x), _CJ_CHECKLIST: [], _cjLetterText: () => '', _cjProjWords: () => 'project' });
w.run(P.cut('window._cjPacketHTML=function', '};'));
const say = l => { const h = w._cjPacketHTML({ id: 'J1', name: 'Made-up job', client: 'Made Up Client' }, bal(l), l, ''); return /PAID IN FULL/.test(h) ? 'full' : /Balance due: \$([\d,.]+)/.test(h) ? 'due ' + RegExp.$1 : 'none'; };
ok(say([I('I1', 'client', 50000, 'paid'), I('S1', 'sub', 18500, 'approved'), I('I2', 'client', 50000, 'void')]) === 'full', '6 the packet says PAID IN FULL');
ok(say([I('I1', 'client', 20000, 'partial', { amountPaid: 15000 })]) === 'due 5,000.00', '7 the packet says 5,000');
ok(say([I('I1', 'client', 50000, 'paid'), I('I9', 'client', 10000, 'draft')]) === 'none', '8 a last invoice not sent yet: the packet does not say PAID IN FULL');
T.end();
