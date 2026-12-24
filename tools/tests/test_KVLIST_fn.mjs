// The one writer of the shared lists (netlify/functions/_lib/kvlist.js, used by portal.js kvListUpdate and subportal.js kvListUpd):
// saves that meet at the same moment all stay, and nobody is told "saved" when it was not. Made-up data, no network.
// Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_KVLIST_fn.mjs [folder of the site]
import { createRequire } from 'module';
import path from 'path';
const root = path.resolve(process.argv[2] || '.'), req = createRequire(import.meta.url), FN = root + '/netlify/functions/';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't' });
let bad = 0, n = 0; const ok = (c, l, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + l + (x === undefined ? '' : '  ' + JSON.stringify(x))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* a database that answers like the real one: stamps to the microsecond, written "+00:00" with the last zeros cut; one key once */
const DB = {}; let lat = () => 1 + Math.random() * 4, hook = null, reqs = [];
const pg = t => { const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|\+00:00)$/.exec(t); if (!m) throw new Error('bad stamp ' + t); const f = ((m[3] || '') + '000000').slice(0, 6).replace(/0+$/, ''); return m[1] + 'T' + m[2] + (f ? '.' + f : '') + '+00:00'; };
const J = (v, st = 200) => new Response(v === null ? null : JSON.stringify(v), { status: st, headers: { 'content-type': 'application/json' } });
globalThis.fetch = (u, o = {}) => { const p = answer(u, o), sg = o.signal; if (!sg) return p; p.catch(() => 0); return Promise.race([p, new Promise((_, no) => { const f = () => no(Object.assign(new Error('aborted'), { name: 'AbortError' })); if (sg.aborted) f(); else sg.addEventListener('abort', f); })]); };
const answer = async (u, o) => {
  const url = new URL(String(u)), q = url.searchParams, m = (o.method || 'GET').toUpperCase(); if (url.pathname !== '/rest/v1/gc_kv') return J([]);
  reqs.push(m); await sleep(lat());
  const body = o.body ? JSON.parse(o.body) : null, k = q.get('key') ? q.get('key').slice(3) : body && body.key;
  const run = () => {
    if (m === 'GET') return J(DB[k] ? [{ value: DB[k].value, updated_at: DB[k].at }] : []);
    if (m === 'PATCH') { const c = q.get('updated_at'), r = DB[k]; const hit = r && (!c || (c === 'is.null' ? r.at === null : r.at !== null && c.slice(3) && pg(c.slice(3)) === r.at)); if (!hit) return J([]); DB[k] = { value: body.value, at: pg(body.updated_at) }; return J([{ key: k, updated_at: DB[k].at }]); }
    if (m === 'POST') { const merge = /merge-duplicates/.test(o.headers.Prefer || ''); if (DB[k] && !merge) return J({ code: '23505' }, 409); DB[k] = { value: body.value, at: pg(body.updated_at) }; return J(null, 201); }
  };
  const r = hook ? hook({ m, k, q, run, body }) : run(); const res = r instanceof Promise ? await r : r;
  await sleep(lat()); return res;
};
const put = (k, v, at) => { DB[k] = { value: v, at: at === undefined ? pg(new Date().toISOString()) : at }; };
const get = k => { const v = DB[k] && DB[k].value; return typeof v === 'string' ? (v ? JSON.parse(v) : []) : v || []; };
const fresh = f => { const p = req.resolve(FN + f); Object.keys(req.cache).forEach(x => { if (x.startsWith(root)) delete req.cache[x]; }); return req(p); };
let warned = 0; console.warn = () => { warned++; };
/* two servers: two separate copies of the code; and the sub site's own door to the same lists */
const A = fresh('portal.js')._core.kvListUpdate, B = fresh('portal.js')._core.kvListUpdate, sp = fresh('subportal.js'), C = sp._hub.kvListUpd;
ok(A !== B && typeof C === 'function', 'two servers and the sub site');
const add = (U, k, id) => U(k, l => l.some(x => x.id === id) ? null : { list: l.concat([{ id }]), check: z => z.some(x => x.id === id) });
const who = i => [A, B, C][i % 3];

for (const [N, rounds] of [[2, 25], [3, 15], [5, 10], [20, 4], [50, 3]]) {
  let lost = 0, busy = 0, t = 0;
  for (let r = 0; r < rounds; r++) { put('l', '[]'); const t0 = Date.now(); const a = await Promise.all(Array.from({ length: N }, (_, i) => add(who(i), 'l', i))); t += Date.now() - t0; const l = get('l'); a.forEach((x, i) => { if (x.ok && !l.some(y => y.id === i)) lost++; if (!x.ok) busy++; }); if (l.length !== new Set(l.map(x => x.id)).size) lost += 1000; }
  ok(!lost && !busy, N + ' saves at once, ' + rounds + ' times', { lost, busy, msPerRound: Math.round(t / rounds) });
}
{ let lost = 0; for (const N of [2, 20]) for (let r = 0; r < 4; r++) { delete DB.new; const a = await Promise.all(Array.from({ length: N }, (_, i) => add(who(i), 'new', i))); lost += a.filter((x, i) => !x.ok || !get('new').some(y => y.id === i)).length; } ok(!lost, 'no row yet: 2 and 20 first saves at once', { lost }); }
{ /* the clock stands still: two saves in the same millisecond still differ */ const D = Date.now; const t = D(); Date.now = () => t; let lost = 0; for (let r = 0; r < 10; r++) { put('c', '[]', pg(new Date(t).toISOString())); await Promise.all([0, 1, 2].map(i => add(who(i), 'c', i))); lost += 3 - get('c').length; } Date.now = D; ok(!lost, 'three saves in the same millisecond', { lost }); }
for (const [l, v, at, want] of [['text', '[{"id":"o"}]', undefined, 2], ['array', [{ id: 'o' }], undefined, 2], ['empty text', '', undefined, 1], ['null', null, undefined, 1], ['no stamp', '[{"id":"o"}]', null, 2], ['whole second', '[{"id":"o"}]', '2025-01-02T03:04:05+00:00', 2], ['ms', '[{"id":"o"}]', '2025-01-02T03:04:05.12+00:00', 2], ['microseconds', '[{"id":"o"}]', '2025-01-02T03:04:05.123456+00:00', 2], ['a computer 2 min ahead', '[{"id":"o"}]', pg(new Date(Date.now() + 120000).toISOString()), 2]]) {
  put('old', v, at); const was = DB.old.at, r = await add(A, 'old', 'n'); ok(r.ok && get('old').length === want && typeof DB.old.value === 'string' && (!was || DB.old.at > was), 'an old row (' + l + ') takes the save, kept as text, stamp goes up'); }
for (const v of ['{"a":1}', { a: 1 }, 'not json', 5]) { put('x', v); const was = JSON.stringify(DB.x), r = await add(A, 'x', 'n'); ok(!r.ok && r.error === 'unreadable' && JSON.stringify(DB.x) === was, 'not a list is never written over: ' + JSON.stringify(v)); }
{ put('u', '[{"id":"o"}]'); const at = DB.u.at; let r = await A('u', () => null); ok(r.ok && r.unchanged && r.list.length === 1 && DB.u.at === at, 'nothing to change: nothing written'); r = await A('u', l => ({ list: null, result: l[0].id })); ok(r.ok && r.result === 'o' && DB.u.at === at, 'only a result: nothing written'); r = await A('u', l => ({ list: l.concat([{ id: 'p' }]), result: 7 })); ok(r.ok && r.result === 7 && r.list.length === 2, 'a change without a check: result and list come back'); }
{ put('q', '[]', '2025-01-02T03:04:05.123456+00:00'); reqs = []; await add(A, 'q', 1); ok(reqs.length <= 3, 'nobody else writing: at most 3 trips to the database (it was 4)', reqs); }

/* the CRM page saves the whole list without a condition: it reads, puts its own record in, writes */
/* (a page whose upload is still on its way long after our save can still write over it: only the page's own code can end that) */
for (const N of [2, 5, 20]) {
  let lost = 0, no = 0, pageLost = 0; const rounds = N === 20 ? 4 : 15;
  for (let r = 0; r < rounds; r++) {
    put('m', '[]');
    const page = async p => { for (let i = 0; i < 3; i++) { const l = await (await fetch('https://sb.test/rest/v1/gc_kv?select=value,updated_at&key=eq.m')).json(); const v = l[0].value, a = typeof v === 'string' ? JSON.parse(v) : v; const mine = 'page' + p + i; await fetch('https://sb.test/rest/v1/gc_kv', { method: 'POST', headers: { Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify({ key: 'm', value: a.concat([{ id: mine }]), updated_at: new Date().toISOString() }) }); await sleep(20 * Math.random()); } };
    const [a] = await Promise.all([Promise.all(Array.from({ length: N }, (_, i) => sleep(Math.random() * 40).then(() => add(who(i), 'm', i)))), page(1)]);
    const l = get('m'); a.forEach((x, i) => { const there = l.some(y => y.id === i); if (x.ok && !there) lost++; if (!x.ok) no++; });
    pageLost += 3 - l.filter(x => String(x.id).startsWith('page')).length;
  }
  ok(!lost, N + ' server saves while the CRM page saves the same list', { lost, notSaved: no, of: N * rounds, pageLost });
}
/* a slow database */
{ lat = () => 350; put('s', '[]'); const t0 = Date.now(), a = await Promise.all([0, 1, 2].map(i => add(who(i), 's', i))); ok(a.every(x => x.ok) && get('s').length === 3, 'a slow database (0.7 s an answer), 3 at once', { ms: Date.now() - t0 }); lat = () => 1; }
/* a failing database */
const F = async (l, h, want) => { put('f', '[{"id":"o"}]'); hook = h; const t0 = Date.now(); let r; try { r = await add(A, 'f', 'n'); } catch (e) { r = { threw: e.message }; } hook = null; const l2 = get('f'); ok(want(r, l2), l, { r: r.threw || r.error || 'ok', rows: l2.length, ms: Date.now() - t0 }); };
const gone = l => !l.some(x => x.id === 'n'), once = l => l.filter(x => x.id === 'n').length === 1; let c = 0;
await F('reads fail: not saved, and it says so', () => J({}, 500), (r, l) => r.ok === false && gone(l));
await F('writes fail: not saved, and it says so', x => x.m === 'GET' ? x.run() : J({}, 503), (r, l) => r.ok === false && gone(l));
await F('no network on writes: the error comes out as before', x => { if (x.m !== 'GET') throw new Error('no network'); return x.run(); }, (r, l) => (r.threw || r.ok === false) && gone(l));
await F('a write that is refused (403) is not tried again', x => { if (x.m !== 'GET') { c++; return J({}, 403); } return x.run(); }, (r, l) => r.ok === false && gone(l) && c === 1);
c = 0; await F('two bad answers, then fine: saved', x => ++c < 3 ? J({}, 500) : x.run(), (r, l) => r.ok && once(l));
c = 0; await F('429 twice, then fine: saved', x => x.m !== 'GET' && ++c < 3 ? J({}, 429) : x.run(), (r, l) => r.ok && once(l));
c = 0; await F('written, but the answer was an error: saved once, said ok', x => { const r = x.run(); return x.m !== 'GET' && ++c === 1 ? J({}, 504) : r; }, (r, l) => r.ok && once(l));
c = 0; await F('written, but the answer got lost: saved once, said ok', x => { const r = x.run(); if (x.m !== 'GET' && ++c === 1) throw new Error('reset'); return r; }, (r, l) => r.ok && once(l));
{ put('f', '[]'); c = 0; let id = 0; hook = x => { const r = x.run(); if (x.m !== 'GET' && ++c === 1) throw new Error('reset'); return r; }; const r = await A('f', l => ({ list: l.concat([{ id: 'k' + (++id) }]) })); hook = null; ok(r.ok && get('f').length === 1, 'the same for a change that has no check: still only once', get('f')); }
/* the answer is lost AND somebody else saves right after, before we can look: a change with no check of its own (20 times each kind) */
for (const [what, mk] of [['a row with an id', i => ({ id: 'n' + i, t: 'hello' })], ['a row without an id', i => ({ at: 't' + i, text: 'log line' })]]) {
  let twice = 0, none = 0, said = 0; for (let i = 0; i < 20; i++) { put('f', '[{"id":"o"}]'); c = 0; hook = x => { const res = x.run(); if (x.m !== 'GET' && ++c === 1) { put('f', JSON.stringify(get('f').concat([{ id: 'other' }])), pg(new Date(Date.now() + 5).toISOString())); throw new Error('reset'); } return res; };
    const res = await A('f', l => ({ list: l.concat([mk(i)]) })).catch(() => ({})); hook = null; const m = get('f').filter(x => JSON.stringify(x) === JSON.stringify(mk(i))).length; if (m > 1) twice++; if (!m) none++; if (res.ok) said++; }
  ok(!twice && !none && said === 20, 'answer lost and somebody else saves in between, no check: ' + what + ' is in once', { twice, none, said }); }
{ put('f', '[]'); c = 0; let got = false; hook = x => { const res = x.run(); if (x.m !== 'GET' && ++c === 1) { put('f', JSON.stringify(get('f').concat([{ k: 'other' }])), pg(new Date(Date.now() + 5).toISOString())); throw new Error('reset'); } return res; };
  const res = await A('f', l => { got = false; if (l.some(x => x.k === 'claim')) return null; got = true; return { list: l.concat([{ k: 'claim' }]) }; }); hook = null; ok(res.ok && got && get('f').filter(x => x.k === 'claim').length === 1, 'the same for a "this one is mine" mark: it stays ours, so the text still goes once'); }
/* the clock: a scheduled function has 30 seconds and may save more than once; one save must end long before that, with a true word */
for (const [l, ms, want] of [['4 s an answer, nobody else writing: saved', 4000, true], ['6 s an answer: not saved, and it says so', 6000, false], ['the database never answers: it says so', 60000, false]]) {
  put('t', '[]', '2025-01-02T03:04:05.123456+00:00'); lat = () => ms / 2; const t0 = Date.now(), res = await add(A, 't', 'x'); const took = Date.now() - t0; lat = () => 1; await sleep(20); ok(!!res.ok === want && took < 9000 && (want || (res.error === 'slow' && !get('t').length)), l, { ms: took, r: res.error || 'ok' }); }
{ put('t', '[]'); lat = () => 2000; hook = x => { if (x.m === 'PATCH') put('t', '[{"id":"z"}]', pg(new Date(Date.now() + 5000 * Math.random()).toISOString())); return x.run(); }; const t0 = Date.now(), res = await add(A, 't', 'x'), took = Date.now() - t0; hook = null; lat = () => 1; ok(res.ok === false && took < 9000 && !get('t').some(x => x.id === 'x'), '4 s an answer and somebody else is always first: not saved, said in time', { ms: took, r: res.error }); }
{ put('t', '[]'); hook = x => x.m === 'PATCH' ? new Promise(() => 0) : x.run(); const t0 = Date.now(), res = await add(A, 't', 'x'), took = Date.now() - t0; hook = null; ok(res.ok === false && res.error === 'slow' && took < 9000, 'the write hangs for ever: given up in time', { ms: took }); }
/* never endless */
{ put('b', '[]'); hook = x => { if (x.m === 'PATCH') put('b', DB.b.value, pg(new Date(Date.now() + Math.random() * 1000).toISOString())); return x.run(); }; const t0 = Date.now(), r = await A('b', l => ({ list: l.concat([{ id: 1 }]), check: z => z.length > 0 }), { ms: 1500 }); hook = null; ok(r.ok === false && r.error === 'busy' && Date.now() - t0 < 2500, 'always somebody else first: it stops in time and says busy', { ms: Date.now() - t0 }); }
/* the condition itself does not work (it never matches / is not understood): the saves go on the old way */
warned = 0; await F('the condition never matches: still saved', x => x.m === 'PATCH' ? J([]) : x.run(), (r, l) => r.ok && once(l) && l.length === 2); ok(warned > 0, 'and the server log says so'); 
await F('the condition is not understood (400): still saved', x => x.m === 'PATCH' ? J({}, 400) : x.run(), (r, l) => r.ok && once(l) && l.length === 2);
await F('the answer shows the row as it was (nothing written): still saved, once', x => x.m === 'PATCH' ? J([{ key: 'f', updated_at: DB.f.at }]) : x.run(), (r, l) => r.ok && once(l) && l.length === 2);
await F('no word about how many rows were written: looked up, saved once', x => { const r = x.run(); return x.m === 'PATCH' ? J(null, 204) : r; }, (r, l) => r.ok && once(l));
console.log((bad ? bad + ' FAILED of ' : 'all ok, ') + n); process.exit(bad ? 1 : 0);
