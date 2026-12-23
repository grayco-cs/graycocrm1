// test_KVSAME.mjs — patch KVSAME (_lib/kvsame.js): a big list a server function already holds is not downloaded again while its time
// stamp is the same, and NOTHING else changes: always the database's newest value, compare-and-swap still catches the other writer.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc' });
const FC = require('./lib/load/fakecloud.cjs'), KS = require('../../netlify/functions/_lib/kvsame.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
FC.seed(1); let urls = []; const net = async (u, o) => { urls.push(((o && o.method) || 'GET') + ' ' + decodeURIComponent(String(u))); return FC.fetch(u, o); }, F = KS.wrap(net), U = 'https://sb.test/rest/v1/gc_kv?';
const vals = () => urls.filter(u => /^GET/.test(u) && /select=[^&]*value/.test(u)).length, J = async (u, o) => (await F(u, o)).json(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const H = { headers: { apikey: 'x', 'Content-Type': 'application/json' } };
let r1 = await J(U + 'select=value,updated_at&key=eq.projects', H), n0 = FC.M.down, r2 = await J(U + 'select=value,updated_at&key=eq.projects', H);
ok(same(r1, r2) && same(r1[0].value, FC.get('projects')), 'the second read gives exactly the same rows'); ok(FC.M.down - n0 < 300, 'and downloaded only the time stamp', FC.M.down - n0);
/* somebody saves: the very next read has it */
const v = FC.get('projects'); v[3].notes = 'changed by a person'; FC.set('projects', v, new Date(Date.now() + 5).toISOString());
let r3 = await J(U + 'key=eq.projects&select=key,value,updated_at', H); ok(r3[0].value[3].notes === 'changed by a person' && r3[0].key === 'projects' && r3[0].updated_at === FC.cloud.get('projects').updated_at, 'a change is seen at the very next read, with its real stamp');
/* several rows: only the changed one comes down */
const q = U + 'select=key,value,updated_at&key=in.("projects","leads","schedule","customers","nothere")'; await J(q, H); const l = FC.get('leads'); l[0].name = 'New name'; FC.set('leads', l, new Date(Date.now() + 9).toISOString());
urls = []; let r4 = await J(q, H); const by = Object.fromEntries(r4.map(x => [x.key, x.value])); ok(vals() === 1 && /key=in\.\("leads"\)/.test(urls[1]) && by.leads[0].name === 'New name' && same(by.schedule, FC.get('schedule')) && r4.length === 4, 'of four lists only the changed one is downloaded', urls);
/* a read without the stamp */
await J(U + 'select=value&key=eq.estimates', H); await J(U + 'select=value&key=eq.estimates', H); urls = []; let r5 = await J(U + 'select=value&key=eq.estimates', H); ok(vals() === 0 && same(Object.keys(r5[0]), ['value']) && same(r5[0].value, FC.get('estimates')), 'a read that asks for the value only: kept from its second read on, answered in its own shape', urls);
/* two function instances changing the same row (compare-and-swap): neither loses */
const cas = async (fetch, id, text) => { for (let i = 0; i < 6; i++) { const c = (await (await fetch(U + 'select=value,updated_at&key=eq.leads', H)).json())[0]; await new Promise(r => setTimeout(r, 5)); const nx = c.value.map(x => x.id === id ? Object.assign({}, x, { t: text }) : x);
  const w = await fetch(U + 'key=eq.leads&updated_at=eq.' + encodeURIComponent(c.updated_at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: nx, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }) }); if ((await w.json()).length) return true; } return false; };
const done = await Promise.all([cas(F, 'LE1', 'from one'), cas(net, 'LE2', 'from two'), cas(F, 'LE5', 'from three')]); const L = FC.get('leads'); ok(done.every(Boolean) && L.find(x => x.id === 'LE1').t === 'from one' && L.find(x => x.id === 'LE2').t === 'from two' && L.find(x => x.id === 'LE5').t === 'from three', 'three writers at once: all three changes are in the list', done);
/* what is not a plain read goes through untouched */
for (const [u, o] of [['select=key,value&key=like.gc_*', H], ['select=value&key=eq.leads&updated_at=gt.2020', H], ['select=value&key=eq.leads', { headers: { Accept: 'application/vnd.pgrst.object+json' } }], ['select=value->0&key=eq.leads', H], ['select=value&key=eq.leads&limit=1', H]]) ok(KS.parse(U + u, o) === null, 'left alone: ' + u + (o.headers.Accept ? ' (single object)' : ''));
/* the database does not answer the stamp question: the plain read is done, an error is passed on */
const G = KS.wrap(async (u, o) => /select=key,updated_at/.test(u) ? new Response('busy', { status: 503 }) : net(u, o)); ok(same((await (await G(U + 'select=value,updated_at&key=eq.projects', H)).json())[0].value, FC.get('projects')), 'no stamp: the plain read');
const X = KS.wrap(async () => new Response('busy', { status: 503 })); ok((await X(U + 'select=value,updated_at&key=eq.subs', H)).status === 503, 'an error stays an error (never an old copy)');
KS.reset(); const st = KS.state(); ok(st.kept === 0 && st.keptBytes === 0, 'memory is let go');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
