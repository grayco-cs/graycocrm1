/* test_OUTBACK_fn.mjs [build-dir] : patch OUTBACK (12/28). A change waits on a computer (its upload failed); before it goes, somebody (or the same person) changes that thing again and right
   back to what it was. The waiting older change must not go over it: a payment taken off stays off, a job put back to Active stays Active. What nobody touched since still goes up.
   No browser, made-up data only. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const dir = path.resolve(process.argv[2] || '.'), C = createRequire(import.meta.url)(path.join(dir, 'localsafe-core.js')); let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
const T = m => '2026-12-28T10:' + String(m).padStart(2, '0') + ':00.000Z';
const go = (k, base, mine, cloud) => { const ob = C.newOutbox(), now = Date.parse(mine.updatedAt); C.addEntries(ob, C.diff(k, [mine], C.baseOf([base]), { now, why: 'failed' }), 'failed', now); return C.applyEntries([cloud], JSON.parse(JSON.stringify(C.pending(ob))), {}).list[0]; };
{ const b = { id: 'P', name: 'Job', status: 'Active', note: 'a', updatedAt: T(0) }, hold = { ...b, status: 'On hold', updatedAt: T(5), _fe: { status: { v: 'On hold', at: T(5) } } };
  let g = go('projects', b, hold, { ...b, updatedAt: T(8), _fe: { status: { v: 'Active', at: T(8) } } }); ok(g.status === 'Active', 'a job put on hold (upload failed), then Active again elsewhere: Active stays', g);
  g = go('projects', b, hold, { ...b, note: 'b', updatedAt: T(8), _fe: { note: { v: 'b', at: T(8) } } }); ok(g.status === 'On hold' && g.note === 'b', '…only the note was changed elsewhere: the hold goes up, the note stays', g);
  g = go('projects', b, hold, { ...b, updatedAt: T(4), _fe: { status: { v: 'Active', at: T(4) } } }); ok(g.status === 'On hold', '…the office\'s Active is the older one: the hold goes up', g); }
{ const h = (id, kind, m, o) => ({ id, kind, at: T(m), ...o }), b = { id: 'B', type: 'sub', amt: 900, status: 'approved', updatedAt: T(0) }, pd = { id: 'PD1', amount: 400, checkNo: '4501', at: T(5) };
  const paid = { ...b, status: 'partial', amountPaid: 400, openBalance: 500, partialPaid: 400, checkNo: '4501', payments: [pd], payHistory: [h('H1', 'record', 5)], updatedAt: T(5) };
  const off = { ...b, checkNo: undefined, payments: [], voidedPayments: [{ ...pd, status: 'void', voidedAt: T(8) }], payHistory: [h('H1', 'record', 5, { undone: true }), h('H2', 'undo', 8, { undid: 'H1' })], updatedAt: T(8) }; delete off.checkNo;
  let g = go('invs', b, paid, off); ok(g.status === 'approved' && !g.amountPaid && !g.openBalance && !g.checkNo, 'a payment recorded (upload failed), then taken off elsewhere: it stays off', g);
  g = go('invs', b, paid, { ...b, note: 'x', updatedAt: T(8) }); ok(g.status === 'partial' && g.amountPaid === 400 && g.note === 'x' && g.payments.length === 1, '…somebody only wrote a note there: the payment goes up', g);
  g = go('invs', off, { ...off, status: 'partial', amountPaid: 250, openBalance: 650, checkNo: '4502', payments: [{ id: 'PD2', amount: 250, checkNo: '4502', at: T(9) }], payHistory: off.payHistory.concat(h('H3', 'record', 9)), updatedAt: T(9) }, off); ok(g.status === 'partial' && g.amountPaid === 250, '…and recorded again after that: it goes up', g); }
{ const s = fs.readFileSync(path.join(dir, "localsafe.js"), "utf8"); ok(!/if \(TRACK\[k\]\) again\(k\)/.test(s), "only the job list puts a waiting change onto a copy that comes in (patch OUTJOBS; bills have their own payment rules)", 0); }
console.log(`OUTBACK_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
