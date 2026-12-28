/* test_PAYWORDS_fn.mjs [build-dir] : patch PAYWORDS (12/28, the checker's shuffled days 13431 and 15253), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: "Save payment" is clicked; while the payment is still being written (the register is read first, longer on a slow computer) a word is typed on the same bill, or a colleague's word comes in.
   The payment and the word are both there, once, everywhere, and the money is right. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href), U = '2026-12-20T10:00:00.000Z';
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
for (const undo of [false, true]) { const ex = []; let N = 0;
  for (const gap of [1, 4, 8, 14, 20, 30, 60, 150]) { N++; const W = world(build, 40 + gap, { raw: true }); W.cset('projects', [{ id: 'J1', name: 'Sample Porch', status: 'active', updatedAt: U, savedAt: U }]); W.cset('expenses', [{ id: 'E0', pid: 'J1', amount: 10, updatedAt: U }]);
    W.cset('invs', [{ id: 'S1', pid: 'J1', type: 'sub', num: 'S1', vendorName: 'Sample Supply', amt: 900, status: 'approved', approved: true, payments: [], updatedAt: U, savedAt: U }]);
    const up = X => { X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) })); return X; };
    const A = up(W.computer('A', {})), B = up(W.computer('B', {})); await W.run(60000);
    const edit = (X, o) => { X.act(); const at = new X.w.Date().toISOString(); X.w._setInvoices(l => l.map(r => r.id === 'S1' ? { ...r, ...o, updatedAt: at } : r)); };
    A.act(); A.w._gcPayDetail.save('S1', { date: '2026-12-27', amount: 60, method: 'check', ref: '5001', add: true, asked: true }); 
    if (undo) { await W.run(15000); A.act(); A.w._gcPayDetail.undo('S1'); }
    await W.run(gap); edit(A, { memo1: 'the word' }); await W.run(150000);
    for (const [w, l] of [['office', W.cget('invs')], ['A', A.list('invs')], ['B', B.list('invs')]]) { const r = (l || []).find(x => x.id === 'S1') || {}, p = (r.payments || []).filter(x => x.status !== 'void').length; if (r.memo1 !== 'the word' || p !== (undo ? 0 : 1) || Number(r.openBalance) !== (undo ? 900 : 840)) { ex.push(gap + ' ms ' + w + ': ' + [r.memo1, p, r.openBalance].join('/')); break; } } }
  ok(!ex.length, 'a word typed right after ' + (undo ? 'a payment is taken off' : 'Save payment') + ': the word stays and the money is right (' + N + ' moments)', ex); }
console.log('PAYWORDS_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
