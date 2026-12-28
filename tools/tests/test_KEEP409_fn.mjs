/* test_KEEP409_fn.mjs [build-dir] : patch KEEP409 (12/28, the checker's shuffled day 18030), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: one saved a word on a bill; the office answered that save with 409 (or 408, or 429). In that same second a colleague's new bill arrived at the office. The first save went up again a second later without
   looking, over the new bill, and the new bill was gone everywhere. Both are there, everywhere. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href), U = '2026-12-20T10:00:00.000Z';
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
const bill = (id, more) => ({ id, pid: 'J1', type: 'sub', num: id, vendorName: 'Sample Supply', amt: 900, status: 'approved', payments: [], updatedAt: U, savedAt: U, ...more });
for (const st of [409, 408, 429]) { let wrong = 0; const ex = [];
  for (let s = 1; s <= 4; s++) { let arm = 0, hit = 0; const W = world(build, s * 13, { raw: true, fault: (who, m, q, i) => { if (!arm || who !== 'A' || m !== 'PATCH' || q.key !== 'eq.invs') return null; arm = 0; hit = 1; const at = new Date(W.now).toISOString(); W.cset('invs', [...W.cget('invs'), bill('NEW1', { vendorName: 'Sample Tile', amt: 415, updatedAt: at, savedAt: at })]); W.cloud.get('invs').updated_at = at; return { status: st }; } });
    W.cset('projects', [{ id: 'J1', name: 'Sample Porch', status: 'active', updatedAt: U, savedAt: U }]); W.cset('expenses', []); W.cset('invs', [bill('S1')]);
    const A = W.computer('A', {}); A.w._supaUpsert = A.w._supaUpsert || ((k, v) => A.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new A.w.Date().toISOString() }) }));
    await W.run(60000 + s * 1900); arm = 1; A.act(); const at = new A.w.Date().toISOString(); A.w._setInvoices(l => l.map(r => r.id === 'S1' ? { ...r, note: 'a word', updatedAt: at, savedAt: at } : r)); await W.run(90000);
    if (!hit) { wrong++; ex.push(s + ' no conditional save seen'); }
    for (const [w, l] of [['office', W.cget('invs')], ['A', A.list('invs')]]) { if ((l || []).filter(x => x.id === 'NEW1').length !== 1) { wrong++; ex.push(s + ' ' + w + ' NEW1'); } if (((l || []).find(x => x.id === 'S1') || {}).note !== 'a word') { wrong++; ex.push(s + ' ' + w + ' word'); } } }
  ok(!wrong, 'the save is answered ' + st + " while a colleague's bill arrives: both are there (4 moments)", ex.slice(0, 8)); }
console.log('KEEP409_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
