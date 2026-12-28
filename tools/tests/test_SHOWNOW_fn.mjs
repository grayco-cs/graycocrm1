/* test_SHOWNOW_fn.mjs [build-dir] : patch SHOWNOW (12/28, the checker's shuffled day 13237), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: a word is typed on a bill. A second computer's own upload picks it up (its refresh got no answer: weak signal). A second or more later the person there records a payment on that same bill. The word and the payment are both there, everywhere. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href), U = '2026-12-20T10:00:00.000Z';
let wrong = 0, behind = 0; const ex = [], N = +(process.env.N || 16), bill = id => ({ id, pid: 'J1', type: 'sub', num: id, vendorName: 'Sample Supply ' + id, amt: id === 'S1' ? 900 : 700, status: 'approved', payments: [], updatedAt: U, savedAt: U });
for (let s = 1; s <= N; s++) { let got = 0, weak = 0; const W = world(build, s * 7, { raw: true, fault: (n, m, p) => n === 'B' && weak && m === 'GET' && /^in\./.test(p.key || '') ? { status: 503 } : null, onDisk: (n, k, v) => { if (n === 'B' && k === 'invs' && (v.find(r => r.id === 'S1') || {}).memo2) got = 1; } }); W.cset('projects', [{ id: 'J1', name: 'Sample Porch', status: 'active', updatedAt: U, savedAt: U }]); W.cset('expenses', [{ id: 'E0', pid: 'J1', amount: 10, updatedAt: U }]); W.cset('invs', [bill('S1'), bill('S2')]);
  const up = X => { X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) })); return X; };
  const A = up(W.computer('A', {})), B = up(W.computer('B', { skew: s % 3 ? 0 : 180000 })); await W.run(60000);
  const edit = (X, id, o) => { X.act(); const at = new X.w.Date().toISOString(); X.w._setInvoices(l => l.map(r => r.id === id ? { ...r, ...o, updatedAt: at } : r)); };
  await W.run(20000);
  const pay = (X, id, amt, no) => { X.act(); X.w._gcPayDetail.save(id, { date: '2026-12-27', amount: amt, method: 'check', ref: no, add: true, asked: true }); };
  await W.run((s * 1700) % 12000); edit(B, 'S2', { memo0: 'x'.repeat(s) }); await W.run((s * 700) % 5000);   /* B has something of its own on its way */
  weak = 1;   /* the refresh's question is lost on the weak signal, the upload gets through */
  edit(A, 'S1', { memo2: 'the word' }); let t = 0; for (; t < 40000 && !got; t += 10) await W.run(10);
  await W.run(700 + (s % 5) * 300); if (!(B.bill('S1') || {}).memo2) behind++;
  pay(B, 'S1', 60, '5002'); await W.run(2000); weak = 0; await W.run(150000);
  for (const [w, l] of [['office', W.cget('invs')], ['A', A.list('invs')], ['B', B.list('invs')]]) { const r = (l || []).find(x => x.id === 'S1') || {}, r2 = (l || []).find(x => x.id === 'S2') || {}, pays = (r.payments || []).filter(p => p.status !== 'void').length; if (r.memo2 !== 'the word' || pays !== 1) { wrong++; ex.push(s + ' ' + w + ': ' + [r.memo2, pays].join('/') + ' t' + t); break; } } }
console.log((wrong ? '  FAIL ' : '  ok   ') + 'a word typed on a bill is still there when a colleague pays that bill a second after it came in (' + N + ' moments, ' + wrong + ' wrong; ' + behind + ' times the screen was still behind its own disk when they paid)' + (wrong ? '  ' + ex.slice(0, 5).join(' ; ') : '')); console.log('SHOWNOW_fn: ' + (wrong ? '0 passed, 1 failed' : '1 passed, 0 failed')); process.exit(wrong ? 1 : 0);
