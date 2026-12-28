/* test_JOBITEMS_fn.mjs [build-dir] : patch JOBITEMS (12/28, found by the checker's browser rounds), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the two people did: the PM has no signal and adds a question (RFI) to a job; 4 seconds later the office adds another one to the same job; the signal comes back. One of the two was gone,
   on every screen. The same for two work orders on an account. Also: an answer given on one computer is not undone by the other one's new question. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href);
let n = 0, bad = 0; const U = '2026-12-20T10:00:00.000Z';
const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 600))); };
for (const f of ['rfis', 'workOrders']) {
  let wrong = 0, runs = 0; const ex = [];
  for (const s of [1, 2, 3]) for (const gap of [300, 4000]) {
    runs++; const W = world(build, s * 100 + gap, {});
    W.cset('projects', [{ id: 'J1', name: 'Sample Kitchen', status: 'active', contract: 60000, [f]: [{ id: 'Q1', subject: 'first', status: 'open' }], updatedAt: U, savedAt: U }]); W.cset('invs', []);
    const P = W.computer('P'), B = W.computer('B'), both = [P, B];
    for (const X of both) X.w._supaUpsert = X.w._supaUpsert || ((k, v) => X.w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new X.w.Date().toISOString() }) }));
    await W.run(25000);
    /* a job's own writer: the list on the device, the screen, then the upload */
    const put = async (X, change) => { X.act(); const at = new X.w.Date().toISOString(), g = p => p.id === 'J1' ? Object.assign({}, p, { [f]: change(p[f] || [], at), updatedAt: at, savedAt: at }) : p; const next = (await X.w.idbGet('projects')).map(g); X.w._setProjects(l => l.map(g)); await X.w.idbSet('projects', next); X.w._supaUpsert('projects', next); };
    const add = id => l => l.concat([{ id, subject: 'Question ' + id, status: 'open' }]);
    P.online(false); put(P, add('Q2')); await W.run(gap); put(B, l => add('Q3')(l.map(x => x.id === 'Q1' ? Object.assign({}, x, { status: 'answered', answer: 'yes', updatedAt: new B.w.Date().toISOString() }) : x))); await W.run(5000); P.online(true); await W.run(40000);
    for (let i = 0; i < 6; i++) { P.pull(); B.pull(); await W.run(8000); }
    const show = l => (((l || []).find(p => p.id === 'J1') || {})[f] || []).map(r => r.id + (r.answer ? ' answered' : '')).sort().join('+'), all = [show(W.cget('projects')), show(P.list('projects')), show(B.list('projects'))];
    if (!all.every(x => x === 'Q1 answered+Q2+Q3')) { wrong++; ex.push(gap + ' ms: office ' + all[0] + ' | phone ' + all[1] + ' | desk ' + all[2]); }
  }
  ok(!wrong, f + ': two people add one to the same job, one without signal: both are there once, the answer stays (' + runs + ' orders)', { wrong, ex: ex.slice(0, 3) });
}
console.log('JOBITEMS_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
