/* test_OLDPRIOR_fn.mjs [build-dir] : patch OLDPRIOR (12/28, the checker's browser round 2 with one computer on yesterday's page), made-up data only, no browser.
   What the people did: a bill of $700 had $200 paid. On the computer still showing yesterday's page the $200 was taken off, on the other $150 was recorded. Yesterday's page sent the bill with an extra line "earlier $50".
   Right on every updated page: $150 paid, $550 open, whichever of the two copies is the newer one. */
import path from 'path'; import { createRequire } from 'module'; const build = path.resolve(process.argv[2] || '.'), I = createRequire(import.meta.url)(build + '/onesource-core.js').inv;
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
const D = '2026-12-27', p = (no, a) => ({ id: 'PD_' + no, source: 'paydetail', amount: a, date: D, method: 'check', checkNo: no, at: D + 'T10:00:' + no.slice(-2) + '.000Z' }), off = x => ({ ...x, status: 'void', voidWhy: 'Taken off', voidedAt: D + 'T10:00:30.000Z' });
const prior = a => ({ id: 'PRIOR-B2', amount: a, date: D, method: 'earlier', note: 'Received before this list was kept' });
const bill = (pays, got, sec, v) => ({ id: 'B2', pid: 'J1', type: 'sub', amt: 700, status: 'partial', approved: true, date: '2026-12-01', payments: pays, voidedPayments: v || [off(p('7003', 200))], amountPaid: got, partialPaid: got, openBalance: 700 - got, updatedAt: D + `T10:00:${sec}.000Z` });
const live = r => (r.payments || []).filter(x => x.status !== 'void').map(x => x.checkNo || x.id).sort().join('+'), say = r => ({ rows: live(r), got: I.got(r), open: r.openBalance }), good = r => live(r) === '7005' && I.got(r) === 150 && r.openBalance === 550;
const mine = bill([p('7005', 150)], 150, '40'), old = s => bill([prior(50), p('7005', 150)], 200, s);
const a = I.join(mine, old('50')), b = I.join(old('50'), mine), c = I.join(mine, old('35')), d = I.join(old('35'), mine);
ok(good(a) && good(b), "yesterday's page saved last: its invented $50 is not taken over", [say(a), say(b)]); ok(good(c) && good(d), 'the updated page saved last: the same', [say(c), say(d)]);
const e = I.join(old('50'), old('40')); ok(live(e) === '7005+PRIOR-B2', 'a line both copies have stays', say(e));
const f = I.join(mine, bill([prior(80), p('7005', 150)], 230, '50')); ok(live(f) === '7005+PRIOR-B2' && I.got(f) === 230, 'another amount from before the list stays', say(f));
const g = I.join({ ...mine, voidedPayments: [] }, bill([prior(50), p('7005', 150)], 200, '50', [])); ok(live(g) === '7005+PRIOR-B2' && I.got(g) === 200, 'nothing was taken off: the older $50 stays', say(g));
/* patch OLDPRIOR2 */ const h = I.join(old('50'), bill([prior(50), p('7003', 200), p('7005', 150)], 400, '45', [])), k = I.join(bill([prior(50), p('7003', 200), p('7005', 150)], 400, '55', []), old('50')); ok(good(h) && good(k), 'this computer had taken the line over before it heard the $200 was taken off: it goes with that news', [say(h), say(k)]);
console.log(`OLDPRIOR_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
