/* test_OLDANSWER_fn.mjs [build-dir] : patch OLDANSWER (12/28, shuffled day 16009 and the three-computer practice), the page's real saving code (lib/savesim2.mjs), no browser, made-up data only.
   What the people did: B's page asks the office for a list; the answer is slow. A colleague saves something on ANOTHER record. B saves a word of its own: its upload reads the list again (with the colleague's work), joins both
   and is about to go up. Only now the first, slow answer comes in, with the list from before. B's page took it for "what the office has now" and took the colleague's work out of its own upload as an old copy:
   gone at the office. The colleague's work and B's word are both there, everywhere. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href), U = '2026-12-20T10:00:00.000Z';
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
const bill = (id, more) => ({ id, pid: 'J1', type: 'sub', num: id, vendorName: 'Sample Supply', amt: 900, status: 'approved', payments: [], updatedAt: U, savedAt: U, ...more }), job = (id, more) => ({ id, name: 'Sample ' + id, client: 'Sample Customer', status: 'active', visitNotes: [], updates: [], updatedAt: U, savedAt: U, ...more });
const up = (l, id, f) => l.map(r => r.id === id ? { ...r, ...f(r) } : r), has = (l, id, f) => { const r = (l || []).find(x => x.id === id); return !!(r && f(r)); };
const CASES = [
  ['a note on another job', 'projects', (l, s) => up(l, 'J2', r => ({ visitNotes: [...r.visitNotes, { id: 'nX', text: 'note of A' }], ...s })), l => has(l, 'J2', r => r.visitNotes.some(x => x.id === 'nX'))],
  ['a photo on another job', 'projects', (l, s) => up(l, 'J2', r => ({ updates: [...r.updates, { id: 'pX', url: 'https://x/pX' }], ...s })), l => has(l, 'J2', r => r.updates.some(x => x.id === 'pX'))],
  ['a new job', 'projects', (l, s) => [...l, job('J3', s)], l => has(l, 'J3', () => 1)],
  ['a new bill', 'invs', (l, s) => [...l, bill('NEW1', { vendorName: 'Sample Tile', amt: 415, ...s })], l => has(l, 'NEW1', () => 1)],
  ['a payment on another bill', 'invs', (l, s) => up(l, 'S2', r => ({ payments: [{ id: 'PX', amount: 50, amt: 50, date: '2026-12-27', checkNo: '4001' }], status: 'partial', ...s })), l => has(l, 'S2', r => (r.payments || []).some(x => x.id === 'PX'))]];
const mine = { projects: ['_setProjects', 'J1'], invs: ['_setInvoices', 'S1'] };
for (const [name, key, theirs, there] of CASES) { let wrong = 0, seen = 0; const ex = [];
  for (let s = 1; s <= 8; s++) { let arm = 0, let2 = null, sent = 0; const late = new Promise(r => { let2 = r; });
    const W = world(build, s * 17, { raw: true, fault: (who, m, q) => { if (who !== 'B' || !arm) return null; if (arm === 4 && m === 'GET' && q.key === 'eq.gc_tombstones') { arm = 5; W.at(s * 4, let2); } if (q.key !== 'eq.' + key) return null; if (m === 'GET' && arm === 1) { arm = 2; return { late }; } if (m === 'GET' && arm === 3 && /updated_at/.test(q.select) && !/key/.test(q.select)) { arm = 4; } if (m === 'PATCH' && arm === 5) { sent = 1; } return null; } });
    W.cset('projects', [job('J1'), job('J2')]); W.cset('expenses', []); W.cset('invs', [bill('S1'), bill('S2', { vendorName: 'Sample Lumber', amt: 1400 })]);
    const C = {}; for (const c of ['A', 'B']) { C[c] = W.computer(c, {}); const w = C[c].w; w._supaUpsert = w._supaUpsert || ((k, v) => w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: v, updated_at: new w.Date().toISOString() }) })); }
    await W.run(97000 + s * 1400);   /* the page reads the delete list once a minute; a save more than 30 s after that reads it again first: the moment in between */ const B = C.B.w, a0 = new Date(W.now).toISOString(); W.cset(key, up(W.cget(key), key === 'invs' ? 'S2' : 'J2', () => ({ siteNote2: 'first save of A', updatedAt: a0, savedAt: a0 }))); W.cloud.get(key).updated_at = a0; arm = 1; B.fetch('https://db.example/rest/v1/gc_kv?select=key,value,updated_at&key=eq.' + key, { headers: {} }).then(r => r.json(), () => 0); await W.run(120);
    const at = new Date(W.now).toISOString(), st = { updatedAt: at, savedAt: at }; W.cset(key, theirs(W.cget(key), st)); W.cloud.get(key).updated_at = at; await W.run(60);   /* the colleague's save arrives at the office */
    arm = 3; C.B.act(); const a2 = new B.Date().toISOString(); B[mine[key][0]](l => up(l, mine[key][1], () => ({ note: 'a word', updatedAt: a2, savedAt: a2 }))); await W.run(70000); let2(); await W.run(40000);
    if (sent) seen++; for (const [w, l] of [['office', W.cget(key)], ['A', C.A.list(key)], ['B', C.B.list(key)]]) { if (!there(l)) { wrong++; ex.push(s + ' ' + w + ' colleague'); } if (!has(l, mine[key][1], r => r.note === 'a word')) { wrong++; ex.push(s + ' ' + w + ' word'); } } }
  ok(!wrong && seen > 5, `an old answer comes in between: ${name} of a colleague and this page's own word are both there (8 moments, ${seen} with the slow answer in the way)`, ex.slice(0, 9)); }
console.log('OLDANSWER_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
