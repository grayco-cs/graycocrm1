/* PAYFLASH (part of patch TYPEDKEEP): a payment is recorded and undone again within seconds. It is off the screen at once and stays off everywhere; the part that guards what is typed must not put it back, not even for a
   moment (shuffled days 503 and 510). An earlier payment on the same bill stays. The page's real save code, made-up data, no browser. usage: node tools/tests/test_PAYFLASH_fn.mjs [dir]   N=orders */
import path from 'path'; import { world } from './lib/savesim2.mjs';
const B0 = path.resolve(process.argv[2] || '.'), N = +process.env.N || 12, U0 = '2026-12-20T10:00:00.000Z'; let bad = 0, good = 0; const ok = (t, w) => { !w.length ? good++ : bad++; console.log((w.length ? '  FAIL ' : '  ok   ') + `${t} (${N - w.length} of ${N} orders)` + (w.length ? '  ' + JSON.stringify(w) : '')); };
const live = r => ((r && r.payments) || []).filter(p => p.status !== 'void').map(p => p.checkNo).join();
const flash = [], end = [];
for (let s = 1; s <= N; s++) {
  const W = world(B0, s, { raw: true }); W.cset('invs', [{ id: 'ONE', pid: 'J1', type: 'sub', sub: 'Sample Tile LLC', amt: 900, status: 'approved', approved: true, date: '2026-12-01', recvDate: '2026-12-01', updatedAt: U0 }]); W.cset('projects', [{ id: 'J1', name: 'Sample', status: 'active', updatedAt: U0, savedAt: U0 }]);
  const A = W.computer('A', { build: B0, skew: 0 }), B = W.computer('B', { build: B0, skew: 0 }); await W.run(25000);
  const pay = (ref, amount) => { A.act(); A.w._gcPayDetail.save('ONE', { date: '2026-12-27', amount, method: 'check', ref, add: true, asked: true }); };
  pay('4001', 50); await W.run(20000); pay('4002', 45); await W.run(1000 + s * 577 % 6000); A.act(); A.w._gcPayDetail.undo('ONE');
  let back = false; for (let i = 0; i < 40; i++) { await W.run(10); if (live(A.bill('ONE')) !== '4001') back = true; } if (back) flash.push(s);
  await W.run(60000); A.pull(); B.pull(); await W.run(20000); if (![W.cget('invs'), A.list('invs'), B.list('invs')].every(l => live(l.find(r => r.id === 'ONE')) === '4001')) end.push(s);
}
ok('undone within seconds: off the screen at once', flash); ok('…and off in the office and on both computers, the earlier payment stays', end);
console.log(`PAYFLASH_fn: ${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
