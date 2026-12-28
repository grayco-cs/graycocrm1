/* test_READFIRST_fn.mjs [build-dir] : patch READFIRST (12/28, the checker's shuffled day 15036), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: the phone saved a receipt. The office computer, on a weak signal, had a receipt of its own to send: reading the office's copy failed, sending went through. The phone was put away again. Its receipt is still there, and so is the other one. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href), U = '2026-12-20T10:00:00.000Z';
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
for (const [how, f] of [['the read is answered 503', { status: 503 }], ['the read is answered not at all', { drop: 1 }]]) { let wrong = 0; const ex = [], N = +(process.env.N || 6);
  for (let s = 1; s <= N; s++) { let weak = 0; const W = world(build, s * 11, { raw: true, fault: (who, m) => who === 'A' && weak && m === 'GET' ? f : null });
    W.cset('projects', [{ id: 'J1', name: 'Sample Porch', status: 'active', updatedAt: U, savedAt: U }]); W.cset('expenses', [{ id: 'E0', pid: 'J1', amount: 10, updatedAt: U }]); W.cset('invs', [{ id: 'S1', pid: 'J1', type: 'sub', num: 'S1', vendorName: 'Sample Supply', amt: 900, status: 'approved', payments: [], updatedAt: U, savedAt: U }]);
    const up = X => { X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) })); return X; };
    const A = up(W.computer('A', {})), B = up(W.computer('B', {})); await W.run(60000 + s * 1900);
    const rec = (X, id) => { X.act(); X.w._setExpenses(l => [...l, { id, pid: 'J1', desc: 'receipt ' + id, amount: 20, date: '2026-12-28', updatedAt: new X.w.Date().toISOString() }]); };
    weak = 1; rec(B, 'R1'); await W.run(14000); const sent = (W.cget('expenses') || []).some(x => x.id === 'R1'); B.close(); await W.run(1000); rec(A, 'R2'); await W.run(40000); weak = 0; await W.run(90000);
    for (const [w, l] of [['office', W.cget('expenses')], ['A', A.list('expenses')]]) for (const id of ['E0', 'R1', 'R2']) if ((l || []).filter(x => x.id === id).length !== 1) { wrong++; ex.push(s + ' ' + w + ' ' + id); }
    if (!sent) { wrong++; ex.push(s + ' R1 never arrived'); } }
  ok(!wrong, how + ', sending works: both receipts are there once (' + N + ' moments)', ex.slice(0, 6)); }
console.log('READFIRST_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
