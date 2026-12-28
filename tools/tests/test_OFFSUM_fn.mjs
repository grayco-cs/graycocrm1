/* test_OFFSUM_fn.mjs [build-dir] : patch OFFPRIOR, second half (12/28, found by the checker's shuffled days), the page's real saving code (lib/savesim.mjs), no browser, made-up data only.
   What the two people did: A takes a part payment ($52) off a bill; a blink later B, whose page still has it, records the next one ($51, or all of the rest). The lines ended right (only B's payment),
   the kept totals did not ("still open" and "paid so far" still counted the $52, or the bill said Paid). */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim.mjs')).href);
let n = 0, bad = 0; const R = '2026-12-01';
const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 700))); };
const nos = r => (r.payments || []).filter(p => p.status !== 'void').map(p => p.checkNo || p.id).sort().join('+');
const show = r => nos(r) + ' open ' + r.openBalance + ' got ' + r.amountPaid + '/' + r.partialPaid + ' ' + r.status;
for (const amt of [51, 548]) {
  let wrong = 0, runs = 0, busy = 0; const ex = [];
  for (let s = 1; s <= +(process.env.N || 6); s++) for (const gap of [0, 30, 160, 400, 900, 1500, 2500, 4000]) {
    const W = world(build, s * 100 + gap + amt, { slow: [60, 700, 1500][s % 3] });
    W.cset('invs', [{ id: 'X1', pid: 'RES', type: 'sub', sub: 'Sample Tile LLC', amt: 600, status: 'approved', approved: true, date: R, recvDate: R, updatedAt: '2026-12-20T10:00:00.000Z' }]);
    const A = W.computer('A'), B = W.computer('B'), both = [A, B];
    for (const X of both) X.w._supaUpsert = (k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) });
    await W.run(20000);
    const settle = async (k = 6) => { for (let i = 0; i < k; i++) for (const X of both) { X.pull(); await W.run(2500); } };
    let r = null;
    const pay = (X, no, amount) => { X.act(); X.w._gcPayDetail.save('X1', { date: '2026-12-27', amount, method: 'check', ref: no, add: true, asked: true }).then(z => { r = z; }); };
    pay(A, '4006', 52); await W.run(3000); await settle(); if (nos(B.bill('X1')) !== '4006') continue;
    A.act(); A.w._gcPayDetail.undo('X1'); await W.run(gap); r = null; pay(B, '4007', amt); await W.run(400); if (!r || !r.ok) continue;
    runs++; await W.run(3000); await settle(8); await W.run(30000); await settle(2);
    const all = [W.cget('invs')[0], A.bill('X1'), B.bill('X1'), A.disk('X1'), B.disk('X1')];
    const good = q => q && nos(q) === '4007' && q.openBalance === 600 - amt && q.amountPaid === amt && q.partialPaid === amt && q.status === 'partial' && !q.paid;
    if (!all.every(good)) { wrong++; ex.push('order ' + s + ', ' + gap + ' ms: ' + [...new Set(all.map(show))].join(' / ')); }
    const v0 = JSON.stringify(W.cget('invs')); await W.run(90000); await settle(3); if (JSON.stringify(W.cget('invs')) !== v0) busy++;
  }
  ok(runs > 5 && !wrong, '$52 taken off while $' + amt + ' comes in: lines and totals say the same everywhere (' + runs + ' orders)', { wrong, ex: ex.slice(0, 4) });
  ok(!busy, '...and then the bill is quiet', busy);
}
/* a bill that was left like that (the lines right, the totals still with the $52): put right by the first computer that saves something, once, and then it is quiet */
{ const W = world(build, 5, {}), four = { id: 'PD_4006', source: 'paydetail', amount: 52, amt: 52, date: '2026-12-26', method: 'check', checkNo: '4006', at: '2026-12-26T10:00:00.000Z' }, five = { ...four, id: 'PD_4007', amount: 51, amt: 51, checkNo: '4007', at: '2026-12-26T10:05:01.000Z' };
  const bill = (id, o) => ({ id, pid: 'RES', type: 'sub', sub: 'Sample Tile LLC', amt: 600, status: 'partial', approved: true, date: R, recvDate: R, updatedAt: '2026-12-26T10:05:02.000Z', payments: [five], amountPaid: 103, partialPaid: 103, openBalance: 497, checkNo: '4007', ...o });
  W.cset('invs', [bill('X1', { voidedPayments: [{ ...four, status: 'void', voidWhy: 'Taken off', voidedAt: '2026-12-26T10:05:00.000Z' }] }), bill('X2', {}), { id: 'X3', pid: 'RES', type: 'sub', sub: 'Sample Tile LLC', amt: 90, status: 'approved', approved: true, date: R, recvDate: R, updatedAt: '2026-12-20T10:00:00.000Z' }]);
  const A = W.computer('A'), B = W.computer('B'); for (const X of [A, B]) X.w._supaUpsert = (k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) });
  await W.run(20000); A.act(); A.w._gcPayDetail.save('X3', { date: '2026-12-27', amount: 10, method: 'check', ref: '4009', add: true, asked: true }); await W.run(4000); for (let i = 0; i < 6; i++) for (const X of [A, B]) { X.pull(); await W.run(2500); }
  const c = id => W.cget('invs').find(x => x.id === id), all = [c('X1'), A.bill('X1'), B.bill('X1')]; ok(all.every(q => nos(q) === '4007' && q.openBalance === 549 && q.amountPaid === 51 && q.partialPaid === 51), 'a bill left with the $52 in its totals: still open is 549 everywhere', all.map(show));
  ok([c('X2'), A.bill('X2'), B.bill('X2')].every(q => q.openBalance === 497 && q.amountPaid === 103), 'a total nobody can explain is left alone', [c('X2'), A.bill('X2')].map(show)); const v0 = JSON.stringify(W.cget('invs')); await W.run(90000); for (const X of [A, B]) { X.pull(); await W.run(2500); } ok(JSON.stringify(W.cget('invs')) === v0, '...and then it is quiet'); }
console.log('OFFSUM_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
