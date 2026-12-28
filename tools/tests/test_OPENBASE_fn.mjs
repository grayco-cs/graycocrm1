/* test_OPENBASE_fn.mjs [build-dir] : patch OPENBASE (12/28, found by the checker's shuffled days), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: the PM adds a photo to a job on the phone and closes the page before it went up; meanwhile the office adds a question to the same job; the PM opens the page again. The photo stayed on
   the phone for good and nobody else ever saw it. The same with two office computers. And what somebody takes off a job stays off after such a reopening. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href);
let n = 0, bad = 0; const U = '2026-12-20T10:00:00.000Z';
const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 600))); };
const up = X => { X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) })); return X; };
const put = async (X, change, screenOnly) => { X.act(); const at = new X.w.Date().toISOString(), g = p => p.id === 'J1' ? Object.assign({}, p, change(p, at), { updatedAt: at, savedAt: at }) : p; X.w._setProjects(l => l.map(g)); if (screenOnly) return; const next = (await X.w.idbGet('projects')).map(g); await X.w.idbSet('projects', next); X.w._supaUpsert('projects', next); };
const start = async s => { const W = world(build, s, {}); W.cset('projects', [{ id: 'J1', name: 'Sample Kitchen', status: 'active', contract: 60000, rfis: [{ id: 'Q1', status: 'open' }], updates: [], permits: [{ id: 'M1' }, { id: 'M2' }], updatedAt: U, savedAt: U }]); W.cset('invs', []); return W; };
const settle = async (W, l) => { await W.run(40000); for (let i = 0; i < 6; i++) { l.forEach(X => X.pull()); await W.run(8000); } };
const show = l => { const j = (l || []).find(p => p.id === 'J1') || {}, f = k => (j[k] || []).map(x => x.id).sort().join('+'); return f('updates') + ' ' + f('rfis') + ' ' + f('permits') + ' ' + (j.scope || '-'); };
for (const [who, name] of [['P', 'the phone'], ['A', 'an office computer']]) { let wrong = 0, runs = 0; const ex = [];
  for (const s of [1, 2, 3, 4]) { runs++; const W = await start(s * 7 + (who === 'P' ? 1 : 2)); let X = up(W.computer(who, { phone: who === 'P' })); const B = up(W.computer('B')); await W.run(25000);
    put(X, p => ({ updates: (p.updates || []).concat([{ id: 'p1', url: 'x' }]) }), true); await W.run(450); X.close(); await W.run(1500);
    put(B, p => ({ rfis: p.rfis.concat([{ id: 'Q2', status: 'open' }]), scope: 'new words', permits: p.permits.filter(m => m.id !== 'M2') })); await W.run(20000);
    X = up(W.computer(who, { phone: who === 'P', keep: X.keep })); await settle(W, [X, B]);
    const all = [show(W.cget('projects')), show(X.list('projects')), show(B.list('projects'))]; if (!all.every(x => x === 'p1 Q1+Q2 M1 new words')) { wrong++; ex.push(all); } }
  ok(!wrong, name + ' closed right after a photo, the office changed the same job, opened again: photo, question and words are there, the taken-off permit stays off (' + runs + ' orders)', { wrong, ex: ex.slice(0, 2) }); }
{ const W = await start(77); let A = up(W.computer('A')); const B = up(W.computer('B')); await W.run(25000);   /* saved and sent, then closed: the old common copy may not come back into play */
  put(A, p => ({ permits: p.permits.concat([{ id: 'M3' }]) })); await W.run(30000); A.close(); B.pull(); await W.run(8000);
  put(B, p => ({ permits: p.permits.filter(m => m.id !== 'M3') })); await W.run(20000); A = up(W.computer('A', { keep: A.keep })); await W.run(12000); put(A, () => ({ scope: 'later words' })); await settle(W, [A, B]);
  const all = [show(W.cget('projects')), show(A.list('projects')), show(B.list('projects'))]; ok(all.every(x => x === ' Q1 M1+M2 later words'), 'sent, closed, then taken off by the other one: it stays off after opening again and saving', all); }
console.log('OPENBASE_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
