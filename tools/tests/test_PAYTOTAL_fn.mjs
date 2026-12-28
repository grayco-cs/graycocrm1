/* test_PAYTOTAL_fn.mjs [build-dir] [random runs] [first dice] : patch PAYTOTAL (12/28), no browser. Two people on the same bill, the page's real saving code (lib/savesim.mjs):
   one records a part payment, the other takes it off, both record again, while a program writes the list it read earlier and uploads fail now and then.
   Never: the payment taken off comes back, a payment counts twice, a payment or its history line is gone. Made-up data only.
   (r362 before the patch: the four pinned cases are wrong every time or nearly.) */
import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), N = process.argv[3] === undefined ? 24 : +process.argv[3], FROM = +(process.argv[4] || 1), here = path.dirname(new URL(import.meta.url).pathname), { flow, CASES, failing } = await import(pathToFileURL(path.join(here, 'lib/savesim.mjs')).href);
const I = createRequire(import.meta.url)(path.join(build, 'onesource-core.js')).inv; let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 500))); };
const NAME = { total: 'a part payment taken off does not come back as a bare total under the next payment', history: 'the line in the payment history stays when a program writes the older list over it', twice: 'a payment whose total arrives before its row counts once', waiting: 'a payment taken off while its upload was failing stays off' };
for (const k in CASES) { let w = 0, ex; for (let s = 1; s <= 6; s++) { const r = await CASES[k](build, s, {}); if (!r.ok) { w++; ex = ex || r; if (process.env.SIM_LOG) console.log(r.W.log.join('\n')); } } ok(!w, NAME[k] + ' (6 orders)', ex && { wrong: w, office: ex.got, want: ex.want }); }
/* the bill as an older page leaves it: read right by every screen */
const h = (id, kind, at, o) => ({ id, kind, at: '2026-12-27T10:0' + at + ':00.000Z', by: 'Sample', ...o }), prev = o => ({ status: 'approved', paid: null, paidDate: null, openBalance: null, amountPaid: null, checkNo: null, payMethod: null, payInfo: null, payments: null, ...o });
const old = o => ({ id: 'P', type: 'sub', amt: 900, status: 'approved', partialPaid: 400, amountPaid: 400, openBalance: 500, voidedPayments: [{ id: 'X', amount: 400, status: 'void', voidedAt: '2026-12-27T10:02:00.000Z' }], payHistory: [h('H1', 'record', 1, { undone: true, prev: prev() }), h('H2', 'undo', 2, { undid: 'H1' })], ...o });
if (I.undone) {
  ok(I.got(old()) === 0 && I.balance(old()) === 900, 'an older page took $400 off and left the total: nothing received, 900 open', [I.got(old()), I.balance(old())]);
  ok(I.got(old({ voidedPayments: [{ id: 'X', amount: 250, status: 'void' }] })) === 400, '…a total that is not the payment taken off still counts');
  ok(I.got(old({ status: 'partial' })) === 400, '…a bill that says part paid still counts'); ok(I.got(old({ payHistory: [] })) === 400, '…a total without a history still counts');
  ok(I.got(old({ payHistory: [h('H1', 'record', 1, { undone: true, prev: prev({ status: 'partial', openBalance: 500 }) }), h('H2', 'undo', 2, { undid: 'H1' })] })) === 400, '…money that was there before that payment still counts');
  const pr = { id: 'PRIOR_P', amount: 300, method: 'check', checkNo: '4501', source: 'prior', at: '2026-12-27T10:05:00.000Z' }, real = { id: 'PD1', amount: 300, methodKey: 'check', checkNo: '4501', at: '2026-12-27T10:01:00.000Z' }, two = { id: 'PD2', amount: 250, methodKey: 'check', checkNo: '4502', at: '2026-12-27T10:05:00.000Z' };
  const j = (a, b) => I.join({ id: 'P', type: 'sub', amt: 900, status: 'partial', payments: a, updatedAt: '2026-12-27T10:06:00.000Z' }, { id: 'P', type: 'sub', amt: 900, status: 'partial', payments: b, updatedAt: '2026-12-27T10:02:00.000Z' });
  ok(I.got(j([pr, two], [real])) === 550, '"paid before" 300 with check 4501 next to check 4501 of 300: once', j([pr, two], [real]).payments); ok(I.got(j([{ ...pr, checkNo: '4400' }, two], [real])) === 850, '…another check number: both stay');
  ok(I.got(j([{ ...pr, checkNo: '', method: 'ach' }, two], [{ ...real, checkNo: '', methodKey: 'ach' }])) === 550, '…the same without a check number (ACH), recorded before: once');
} else ok(false, 'onesource-core.js has the PAYTOTAL rules');
/* random orders of test_PAYKEEP steps 1 to 5: half with a good signal, half with 1 upload in 4 failing */
let red = {}, up = 0, orders = 0; for (let s = FROM; s < FROM + N; s++) { const f = s % 2 ? null : failing(s), r = await flow(build, s, { slow: 300, fault: f }); orders++; if (f) up += f.n; if (r.fails.length) red[s] = r.fails; if (process.env.SIM_EACH && orders % 50 === 0) console.log('   ' + orders + ' orders, wrong ' + Object.keys(red).length); }
if (N) ok(!Object.keys(red).length, orders + ' random orders of two people paying, taking off and paying again (' + up + ' uploads failed): nothing lost, nothing back, nothing twice', red);
console.log(`PAYTOTAL_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
