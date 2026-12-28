/* test_OPENSAVE_fn.mjs [build-dir] : patch OPENSAVE (12/28, found by the checker's browser rounds), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the person did: the PM opens the app on a weak signal (or an office computer is opened) and saves a receipt or a note on a job while the page is still getting the office's lists; then nothing else.
   It stayed on that device: the office never got it, until something else in the same list was changed there. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href);
let n = 0, bad = 0; const U = '2026-12-20T10:00:00.000Z';
const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 600))); };
const up = X => { X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) })); return X; };
for (const [who, name, net] of [['P', 'the phone on a weak signal', [2500, 5200]], ['A', 'an office computer', [900, 2600]]]) for (const what of ['receipt', 'note on a job']) {
  let wrong = 0, runs = 0; const ex = [];
  for (const s of [3, 7, 13, 17, 18, 19]) { runs++; const W = world(build, s * 11, {});
    W.cset('expenses', [{ id: 'E0', pid: 'J1', desc: 'old', vendor: 'Sample Store', amount: 10, amt: 10, date: '2026-12-01', updatedAt: U }]); W.cset('projects', [{ id: 'J1', name: 'Sample Kitchen', status: 'active', contract: 60000, visitNotes: [], updatedAt: U, savedAt: U }]); W.cset('invs', []);
    const X = up(W.computer(who, { phone: who === 'P', net })); const key = what === 'receipt' ? 'expenses' : 'projects';
    await W.until(() => X.list(key).length > 0, 90000); await W.run(300 * s);
    X.act(); const at = new X.w.Date().toISOString();
    if (what === 'receipt') X.w._setExpenses(l => l.concat([{ id: 'R1', pid: 'J1', desc: 'Receipt', vendor: 'Sample Store', amount: 21, amt: 21, date: '2026-12-28', createdAt: at, updatedAt: at }]));
    else X.w._setProjects(l => l.map(p => p.id === 'J1' ? Object.assign({}, p, { visitNotes: (p.visitNotes || []).concat([{ id: 'R1', text: 'note', at }]), updatedAt: at, savedAt: at }) : p));
    const has = l => what === 'receipt' ? (l || []).filter(x => x.id === 'R1').length : (((l || [])[0] || {}).visitNotes || []).filter(x => x.id === 'R1').length;
    for (let i = 0; i < 6 && has(W.cget(key)) !== 1; i++) { await W.run(30000); X.pull(); }
    if (has(W.cget(key)) !== 1 || has(X.list(key)) !== 1) { wrong++; ex.push((300 * s) + ' ms after it was drawn: office ' + has(W.cget(key)) + ', here ' + has(X.list(key))); } }
  ok(!wrong, name + ': a ' + what + ' saved while the page is still loading reaches the office by itself (' + runs + ' orders)', { wrong, ex: ex.slice(0, 6) });
}
{ let sent = 0; for (const [who, net] of [['P', [2500, 5200]], ['A', [900, 2600]]]) { const W = world(build, who === 'P' ? 501 : 502, {});   /* opening and tapping around without saving anything sends no list */
  W.cset('expenses', [{ id: 'E0', pid: 'J1', desc: 'old', amount: 10, updatedAt: U }]); W.cset('projects', [{ id: 'J1', name: 'Sample Kitchen', status: 'active', updatedAt: U, savedAt: U }]); W.cset('invs', [{ id: 'I1', pid: 'J1', type: 'sub', amt: 10, status: 'approved', updatedAt: U }]);
  const X = up(W.computer(who, { phone: who === 'P', net })), st = () => ['expenses', 'projects', 'invs'].map(k => W.cloud.get(k).updated_at).join(), b = st(); for (let i = 0; i < 40; i++) { X.act(); await W.run(2500); if (i % 12 === 11) X.pull(); } if (st() !== b) sent++; }
  ok(!sent, 'opening the page and tapping around without a save sends none of the three lists', sent); }
console.log('OPENSAVE_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
