// test_SAVEFAULT_fn.mjs [index.html] — five ways a save got lost with several people on the CRM (patch SAVEFAULT), in node, MADE-UP records only.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const html = fs.readFileSync(path.resolve(process.argv[2] || 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const block = id => { const i = html.indexOf('<script id="' + id + '">'); return html.slice(html.indexOf('>', i) + 1, html.indexOf('</script>', i)); };
const J = JSON.stringify, C = x => JSON.parse(J(x)), T = s => new Date(Date.parse('2026-12-25T04:00:00Z') + s * 1000).toISOString();
function page(l){ const w = {}; w.localStorage = { getItem: () => null }; w.IDBObjectStore = function(){}; w.IDBObjectStore.prototype.put = function(){}; w.indexedDB = { open: () => ({}) };
  vm.runInContext(block('gc-patch-job3'), vm.createContext({ window: w, console, JSON, Date, Object, Array, String, Math, isNaN })); const p = w._gcJob3; p.seen(C(l)); p.disk(C(l)); p._touch(); return p; }
const tap = async p => { await new Promise(r => setTimeout(r, 5)); p._touch(); };   /* he taps on the page */
/* one save as the page does it: read the cloud, join, write, remember */
const save = (p, db, mine) => { const b = { key: 'projects', value: C(mine) }, cl = C(db.v), m = p.wire(b, cl, 'projects'); p.settle(b, cl, 'projects'); db.v = C(b.value); p.sent([b], 'projects', m); return db.v[0]; };
const I = (id, x) => Object.assign({ id, text: 'item ' + id, done: false }, x || {}), ids = l => l.map(x => x.id).join();
const s0 = [{ id: 'A', name: 'Sample Kitchen', status: 'active', updatedAt: T(0), punch: [I('p1'), I('p2')] }], job = (n, punch, x) => [Object.assign(C(s0[0]), { updatedAt: T(n), punch: C(punch) }, x || {})];

console.log('a. two people on one list, then the PM takes his own back');
for (const reads of [false, true]) { const how = reads ? ' (his page got the joined list first)' : '';
  let db = { v: C(s0) }, p = page(s0); db.v = job(5, [I('p1'), I('p2'), I('co')]);   /* the coworker adds one */
  let o = save(p, db, job(6, [I('p1'), I('p2'), I('me')])); ok(ids(o.punch) === 'p1,p2,me,co' || ids(o.punch) === 'p1,p2,co,me', 'both new items are there' + how, ids(o.punch));
  if (reads) { p.seen(C(db.v)); p.disk(C(db.v)); await tap(p); } const his = reads ? C(db.v[0].punch) : [I('p1'), I('p2'), I('me')];
  o = save(p, db, job(9e7, his.filter(x => x.id !== 'me'))); ok(ids(o.punch) === 'p1,p2,co', 'he takes his new item off again: it stays off, the coworker\'s stays' + how, ids(o.punch));
  db = { v: C(s0) }; p = page(s0); db.v = job(5, [I('p1'), I('p2', { done: true })]); o = save(p, db, job(6, [I('p1', { done: true }), I('p2')])); ok(o.punch.every(x => x.done), 'two ticks on two items: both' + how, o.punch);
  if (reads) { p.seen(C(db.v)); p.disk(C(db.v)); await tap(p); } o = save(p, db, job(9e7, reads ? C(db.v[0].punch).map(x => x.id === 'p1' ? I('p1') : x) : [I('p1'), I('p2')])); ok(o.punch[0].done === false && o.punch[1].done === true, 'he unticks his: off, the coworker\'s tick stays' + how, o.punch);
  db = { v: C(s0) }; p = page(s0); db.v = job(5, [I('p2')]); o = save(p, db, job(6, [I('p1'), I('p2'), I('me')])); ok(ids(o.punch) === 'p2,me', 'the coworker took one off while he added one' + how, ids(o.punch));
  if (!reads) { o = save(p, db, job(9e7, [I('p1'), I('p2'), I('me'), I('me2')])); ok(ids(o.punch) === 'p2,me,me2', 'his page still shows the removed one and he adds another: the removed one does not come back', ids(o.punch)); } }
{ const db = { v: C(s0) }, p = page(s0); db.v = job(5, [I('p1'), I('p2')], { notes: [{ id: 'c', t: 'coworker' }], crew: { a: 1 } }); save(p, db, job(6, [I('p1'), I('p2')], { notes: [{ id: 'm', t: 'mine' }], crew: { b: 2 } }));
  const o = save(p, db, job(9e7, [I('p1'), I('p2')], { notes: [], crew: {} })); ok(ids(o.notes) === 'c' && o.crew.a === 1 && !('b' in o.crew), 'a list and a group of fields neither had before: his undo holds, the coworker\'s stays', o); }

console.log('b. a tick with no signal, the coworker\'s newer copy comes in first');
{ let p = page(s0), co = job(50, [I('p1'), I('p2', { by: 'Sam' }), I('co')], { client: 'Sample' }), db = { v: C(co) }; p.seen(C(co)); p.disk(C(co));
  let o = save(p, db, job(20, [I('p1', { done: true }), I('p2')])); ok(o.punch.find(x => x.id === 'p1').done === true, 'the tick made with no signal is kept', o.punch); ok(ids(o.punch) === 'p1,p2,co' && o.punch[1].by === 'Sam' && o.client === 'Sample', 'and everything of the coworker\'s', o);
  p = page(s0); db = { v: C(co) }; p.seen(C(co)); p.disk(C(co)); o = save(p, db, job(20, [I('p1'), I('p2', { done: true })])); ok(o.punch[1].done === true && o.punch[1].by === 'Sam', 'the same item changed by both, different parts: both', o.punch);
  p = page(s0); db = { v: C(co) }; p.seen(C(co)); p.disk(C(co)); o = save(p, db, s0); ok(J(o) === J(co[0]), 'an old copy with no tick changes nothing', o);
  const co2 = job(80, [I('p1', { done: true, by: 'Sam' }), I('p2')]); p.seen(C(co2)); p.disk(C(co2)); db = { v: C(co2) }; o = save(p, db, job(60, [I('p1'), I('p2', { by: 'Sam' }), I('co')], { client: 'Sample' })); ok(o.punch[0].done === true && o.punch[0].by === 'Sam', 'a copy that is only behind never unticks', o.punch); }

console.log('c/d. a list over 2,000 rows');
{ const i = html.indexOf('/* patch RTSTAMP: for a big list'), a = html.indexOf('var _wkLast', i), b = html.indexOf('function _oneWrite(', a);
  const mk = w => { const out = { w }, cx = vm.createContext({ window: w, WeakSet, Map, JSON, Date, Array, Object, String, Math, out }); vm.runInContext('var CORE = { projectDocs: 1 }; function _oneWrite(k, v){ out.v = v; return v; }\n' + html.slice(a, b) + '\nout.write = writeKV; out.seed = _wkSeed;', cx); return out; };
  const docs = () => Array.from({ length: 2500 }, (_, n) => ({ id: 'D' + n, name: 'Plan ' + n, updatedAt: T(0), savedAt: T(0) })), now = l => l.filter(d => Date.now() - Date.parse(d.updatedAt) < 6e5).length;
  const newer = l => l.map(d => +d.id.slice(1) < 60 ? Object.assign({}, d, { seen: 'office', updatedAt: T(100) }) : d);   /* a coworker's change of 60 papers came in */
  let o = mk({ __GC_IS_ACTIVE__: false }); o.seed('projectDocs', docs()); o.write('projectDocs', newer(docs())); o.w.__GC_IS_ACTIVE__ = true;
  let l = docs().map(d => +d.id.slice(1) < 45 ? Object.assign(d, { cat: 'Permits' }) : d); const full = newer(docs()).map(d => +d.id.slice(1) < 45 ? l[+d.id.slice(1)] : d); o.write('projectDocs', full); ok(now(full) === 45, '45 papers moved to another folder at once, on a screen a little behind: all 45 marked', now(full));
  o = mk({ __GC_IS_ACTIVE__: false }); o.seed('projectDocs', docs()); o.write('projectDocs', newer(docs())); o.w.__GC_IS_ACTIVE__ = true; l = docs(); o.write('projectDocs', l); ok(now(l) === 0, 'an old copy of the whole list: nothing marked', now(l));
  o = mk({ __GC_IS_ACTIVE__: true }); o.seed('projectDocs', newer(docs()).map(d => d)); l = docs().map(d => Object.assign(d, { name: d.name + ' old', updatedAt: T(-500) })); o.write('projectDocs', l); ok(now(l) === 0, 'an older list never seen here: nothing marked', now(l));
  const up = mk({ __GC_IS_ACTIVE__: false, __GC_LAST_INPUT__: Date.now() - 180000 }); up.seed('projectDocs', docs()); l = docs(); l[7].ref = 'sb:demo'; up.write('projectDocs', l); ok(now(l) === 1 && Date.now() - Date.parse(l[7].updatedAt) < 6e5, 'an upload that finishes 3 minutes after the last click: that one is marked', now(l));
  const id = mk({ __GC_IS_ACTIVE__: false, __GC_LAST_INPUT__: 0 }); id.seed('projectDocs', docs()); l = docs(); l[7].ref = 'sb:demo'; id.write('projectDocs', l); ok(now(l) === 0, 'nobody at this computer: not marked now'); id.w.__GC_IS_ACTIVE__ = true; l = C(l); l[9].name = 'x'; id.write('projectDocs', l); ok(now(l) === 2, 'the next click marks it (and the one changed then)', now(l));
  l = C(l); const k = J(l); id.write('projectDocs', l); ok(J(l) === k, 'written again: nothing marked'); }

console.log('e. the server answers with an error after the save landed');
for (const how of ['504 after it landed', 'an answer that breaks off']) { const row = { v: 'old', at: T(0) }, log = []; let first = true;
  const w = { fetch: async (u, i) => { const at = decodeURIComponent((String(u).match(/updated_at=eq\.([^&]+)/) || [])[1] || ''), b = JSON.parse(i.body); log.push(i.method);
    if (i.method === 'PATCH') { if (at !== row.at) return new Response('[]', { status: 200 }); row.v = b.value; row.at = T(1); if (first) { first = false; row.v = 'coworker+' + row.v; row.at = T(2); return how[0] === '5' ? new Response('', { status: 504 }) : new Response('{"half', { status: 200 }); } return new Response('[{"updated_at":"x"}]', { status: 200 }); }
    row.v = b.value; return new Response(null, { status: 201 }); } };
  vm.runInContext(block('gc-patch-ifsame'), vm.createContext({ window: w, JSON, Object, Array, String, Response, Headers, encodeURIComponent, Promise }));
  const r = await w.fetch('https://demo.invalid/rest/v1/gc_kv', { method: 'POST', body: J({ key: 'projects', value: 'mine' }), __gcIfAt: T(0) });
  ok(row.v === 'coworker+mine' && r.status === 409 && r.headers.get('x-gc-raced') === '1' && log.join() === 'PATCH', how + ': the coworker\'s save in between stays, and the page is told to read and join again', { v: row.v, s: r.status, log }); }
console.log('SAVEFAULT_fn: ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
