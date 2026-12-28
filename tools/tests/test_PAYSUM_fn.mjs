/* test_PAYSUM_fn.mjs [build-dir] : patch PAYSUM (12/28, found by the checker's shuffled days), no browser, the page's real saving code (lib/savesim.mjs), made-up data only.
   What the two people did: a bill with two part payments; B records a third one, and seconds later A, whose page does not have it yet, takes the second one off. Both payments that are left
   were on the bill, but "still open" and "paid so far" stayed as A's page had them (one payment). Now the kept totals follow the payment lines, on every computer. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim.mjs')).href);
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 500))); }, R = '2026-12-01';
const nos = r => (r.payments || []).filter(p => p.status !== 'void').map(p => p.checkNo).sort().join('+'), show = r => `${nos(r)} open ${r.openBalance} got ${r.amountPaid}/${r.partialPaid} ${r.status}`;
let wrong = 0, ex = '', runs = 0, busy = 0;
for (let s = 1; s <= +(process.env.N || 10); s++) for (const gap of [300, 2000, 4500, 6700, 9000]) { runs++;
  const W = world(build, s * 100 + gap, { slow: [100, 700, 1500][s % 3] }); W.cset('invs', [{ id: 'X1', pid: 'RES', type: 'sub', sub: 'Sample Tile LLC', amt: 600, status: 'approved', approved: true, date: R, recvDate: R, updatedAt: '2026-12-20T10:00:00.000Z' }]); const A = W.computer('A'), B = W.computer('B'), both = [A, B];
  for (const X of both) X.w._supaUpsert = (k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) });
  await W.run(20000); const settle = async (k = 6) => { for (let i = 0; i < k; i++) for (const X of both) { X.pull(); await W.run(2500); } }, pay = (X, no, amount) => { X.act(); X.w._gcPayDetail.save('X1', { date: '2026-12-27', amount, method: 'check', ref: no, add: true, asked: true }); };
  pay(B, '4002', 48); await W.run(3000); await settle(); pay(A, '4008', 47); await W.run(3000); await settle(); pay(B, '4012', 53); await W.run(gap); const had = nos(A.bill('X1')).includes('4012'); A.act(); A.w._gcPayDetail.undo('X1'); await W.run(3000); await settle(8); await W.run(30000); await settle(2);
  const left = had ? '4002+4008' : '4002+4012', sum = had ? 95 : 101, all = [W.cget('invs')[0], A.bill('X1'), B.bill('X1'), A.disk('X1'), B.disk('X1')], good = r => r && nos(r) === left && r.openBalance === 600 - sum && r.amountPaid === sum && r.partialPaid === sum && r.status === 'partial'; if (!all.every(good)) { wrong++; ex = ex || `order ${s}, ${gap} ms: ` + all.map(show).join(' / '); }
  const v0 = JSON.stringify(W.cget('invs')); await W.run(90000); await settle(3); if (JSON.stringify(W.cget('invs')) !== v0) busy++; }
ok(!wrong, `one payment taken off while another comes in: the lines and the totals say the same everywhere (${runs} orders)`, { wrong, ex }); ok(!busy, '…and then the bill is quiet: no computer keeps writing it', busy);
console.log(`PAYSUM_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
