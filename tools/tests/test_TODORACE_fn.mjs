// test_TODORACE_fn.mjs [index.html] — patch TODORACE, in node (vm), MADE-UP records only: the office ticks a to-do in the moment the server (portal, a text)
// puts a new one into the cloud list. Both must be there. The page's own code: gc-patch-ifsame and gc-patch-todo.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
let P = path.resolve(process.argv[2] || 'index.html'); if (fs.statSync(P).isDirectory()) P = path.join(P, 'index.html'); const html = fs.readFileSync(P, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const block = id => { const a = html.indexOf('<script id="' + id + '">'); return html.slice(html.indexOf('>', a) + 1, html.indexOf('</script>', a)); }, K = 'gc_office_tasks';
let T = 0; const tick = () => new Date(1798000000000 + (T += 1000)).toISOString(), J = x => JSON.stringify(x), list = v => typeof v === 'string' ? JSON.parse(v) : v, ids = v => list(v).map(t => t.id).sort().join();
function world(o){
  const row = { v: o.cloud, at: tick() }, ls = Object.assign({}, o.ls), log = [];
  const db = async (url, init) => { const m = (init && init.method || 'GET').toUpperCase(), q = new URL(url).searchParams; log.push(m); if (o.before) await o.before(m, row, log);
    if (m === 'GET') return o.noread ? new Response('{}', { status: 503 }) : new Response(J([{ value: row.v, updated_at: row.at }]), { status: 200 });
    let b = JSON.parse(init.body); if (Array.isArray(b)) b = b[0]; if (m === 'PATCH') { if ('eq.' + row.at !== q.get('updated_at')) return new Response('[]', { status: 200 }); row.v = b.value; row.at = tick(); return new Response('[{"updated_at":"x"}]', { status: 200 }); }
    row.v = b.value; row.at = tick(); return new Response(null, { status: 201 }); };
  const w = { fetch: db, addEventListener(){}, setTimeout: (f, ms) => setTimeout(f, Math.min(ms || 0, 2)), setInterval: () => 0, localStorage: { getItem: k => k in ls ? ls[k] : null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } } };
  const ctx = vm.createContext({ window: w, document: { addEventListener(){}, readyState: 'complete' }, localStorage: w.localStorage, console: { log(){}, warn(){}, error(){} }, setTimeout: w.setTimeout, setInterval: w.setInterval, clearInterval(){}, clearTimeout(){}, Headers, Response, URL, encodeURIComponent });
  vm.runInContext(block('gc-patch-ifsame'), ctx); vm.runInContext(block('gc-patch-todo'), ctx); return { w, row, ls, log };
}
const post = (W, v) => W.w.fetch('https://db.example.test/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'x' }, body: J({ key: K, value: v, updated_at: tick() }) });
const t0 = tick(), A = { id: 'a', title: 'Call Demo', addedAt: t0 }, tickd = Object.assign({}, A, { done: true, doneAt: tick(), updatedAt: tick() }), NEW = i => ({ id: 'portal_' + i, title: 'Approve & send ' + i, addedAt: tick() });
for (const text of [true, false]) { const f = v => text ? J(v) : v; let n = 0;
  const W = world({ cloud: f([A]), ls: { [K]: J([tickd]) }, before: (m, r) => { if (m !== 'GET' && !n++) { r.v = f(list(r.v).concat(NEW(1))); r.at = tick(); } } }), r = await post(W, J([tickd]));
  ok(r.ok && ids(W.row.v) === 'a,portal_1' && list(W.row.v).find(t => t.id === 'a').done, 'a tick, and the server adds one in the same moment (' + (text ? 'text' : 'list') + '): both are there', W.row.v); ok(ids(W.ls[K]) === 'a,portal_1', 'and the new one is on this computer', W.ls[K]); }
{ let n = 0; const W = world({ cloud: J([A]), ls: { [K]: J([tickd]) }, before: (m, r) => { if (m === 'PATCH' && n < 3) { n++; r.v = J(list(r.v).concat(NEW(n))); r.at = tick(); } } }); await post(W, J([tickd])); ok(ids(W.row.v) === 'a,portal_1,portal_2,portal_3', 'three in a row: all are there', W.row.v); }
{ let n = 0; const W = world({ cloud: J([A]), ls: { [K]: J([tickd]) }, before: (m, r) => { if (m === 'PATCH') { n++; r.v = J(list(r.v).concat(NEW(n))); r.at = tick(); } } }), r = await post(W, J([tickd])); ok(r.ok && n === 4 && ids(W.row.v).split(',').length === 5, 'never a loop: after 4 tries as before', { n, v: W.row.v }); }
{ const W = world({ cloud: J([A, NEW(9)]), ls: { [K]: J([tickd]) }, noread: true }), r = await post(W, J([tickd])); ok(!r.ok && ids(W.row.v) === 'a,portal_9', 'the cloud copy can\'t be read: nothing goes over it, and the page hears "not sent"', { s: r.status, v: W.row.v }); }
{ const W = world({ cloud: J([A]), ls: { [K]: J([tickd]) } }), r = await post(W, J([tickd])); ok(r.ok && W.log.join() === 'GET,PATCH' && ids(W.row.v) === 'a', 'alone: one read, one upload', W.log); }
{ const W = world({ cloud: J([A, { id: 'b', addedAt: t0 }]), ls: { [K]: J([tickd]), gc_office_tasks_known: J({ a: 1, b: 1 }) } }); await post(W, J([tickd])); ok(ids(W.row.v) === 'a', 'one taken away here stays away', W.row.v); }
console.log('TODORACE_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
