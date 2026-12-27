// test_FRESHREAD_fn.mjs [index.html] — patch FRESHREAD, in node (vm), MADE-UP records only. A coworker saves between this page's read and its upload; the page reads
// again - and got its own remembered answer (the same read within 4 s), so after 4 tries the coworker's save was gone.
// The page's own code: gc-patch-ifsame, gc-patch-storecut, both list guards. The 4-second memory of the outer layer is a short copy of its rule (the browser test runs the real one).
import fs from 'fs'; import vm from 'vm'; import path from 'path';
let P = path.resolve(process.argv[2] || 'index.html'); if (fs.statSync(P).isDirectory()) P = path.join(P, 'index.html'); const html = fs.readFileSync(P, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const block = at => html.slice(html.indexOf('>', html.lastIndexOf('<script', at)) + 1, html.indexOf('</script>', at));
const IF = block(html.indexOf('__GC_PATCH_IFSAME__')), SC = block(html.indexOf('window.__GC_PATCH_STORECUT__')), LA = block(html.indexOf('if(window.__GC_UNIONPUSH__) return')), CC = block(html.indexOf("window._ccSyncKeys = CC_ALL.map"));
let ahead = 0; class Clock extends Date { constructor(...a){ if (a.length) super(...a); else super(Date.now() + ahead); } static now(){ return Date.now() + ahead; } }
/* the outer layer's rule: the same read asked again within 4 s is answered once; not a no-store one; a write of this page empties it */
function memory(w){ const nf = w.fetch; let C2 = {}; w.fetch = async (u, i) => { const m = (i && i.method || 'GET').toUpperCase(); if (m !== 'GET') { C2 = {}; return nf(u, i); } if (i && i.cache === 'no-store') return nf(u, i);
  if (!C2[u]) { const r = await nf(u, i); C2[u] = { s: r.status, b: await r.text() }; } return new Response(C2[u].b, { status: C2[u].s }); }; }
let T = 0; const tick = () => new Date(1798000000000 + (T += 1000)).toISOString(), C = x => JSON.parse(JSON.stringify(x));
function world(o = {}){
  const row = o.rows || {}, log = [], disk = {}, ls = { grayco_sb_url: 'https://db.example.test', grayco_sb_key: 'made-up' }, el = () => ({ style: {}, appendChild(){}, setAttribute(){}, addEventListener(){} });
  const db = async (url, init) => {
    const u = new URL(url), q = u.searchParams, m = (init && init.method || 'GET').toUpperCase(), key = (q.get('key') || '').replace(/^eq\./, '') || (x => (Array.isArray(x) ? x[0] : x).key)(JSON.parse(init.body)); log.push(m + ' ' + key);
    if (o.before) await o.before(m, key, row);
    if (m === 'GET') { if (o.noread) return new Response('{}', { status: 500 }); return new Response(JSON.stringify(row[key] ? [{ value: C(row[key].value), updated_at: row[key].at }] : []), { status: 200, headers: { 'content-length': '60' } }); }
    const b = JSON.parse(init.body);
    if (m === 'PATCH') { if (o.nopatch) return new Response('{}', { status: 400 }); if (!row[key] || 'eq.' + row[key].at !== q.get('updated_at')) return new Response('[]', { status: 200 }); row[key] = { value: b.value, at: tick() }; return new Response('[{"updated_at":"x"}]', { status: 200 }); }
    (Array.isArray(b) ? b : [b]).forEach(r => { row[r.key] = { value: r.value, at: tick() }; }); return new Response(null, { status: 201 });
  };
  const w = { fetch: db, addEventListener(){}, setTimeout: (f, ms) => setTimeout(f, Math.min(ms || 0, 2)), setInterval: () => 0, location: { href: 'https://crm.example.test/' }, idbGet: async k => (k in disk ? C(disk[k]) : null), idbSet: async (k, v) => { if (v == null) delete disk[k]; else disk[k] = C(v); return true; } };
  w.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
  Object.assign(w, { document: { visibilityState: o.hidden ? 'hidden' : 'visible', addEventListener(){}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), documentElement: el(), readyState: 'complete' }, navigator: { userAgent: 'test' } }); Object.assign(disk, C(o.disk || {}));
  const ctx = vm.createContext({ window: w, document: w.document, navigator: w.navigator, localStorage: w.localStorage, console: { log(){}, warn(){}, error(){} }, setTimeout: w.setTimeout, setInterval: w.setInterval, clearInterval(){}, clearTimeout(){}, JSON, Date: Clock, Map, Set, Object, Array, String, Math, Promise, Headers, Response, URL, encodeURIComponent, isNaN, parseFloat, parseInt, RegExp, Error, TypeError });
  vm.runInContext(IF, ctx); vm.runInContext(SC, ctx); vm.runInContext(LA, ctx); vm.runInContext(CC, ctx); if (o.memory) memory(w); ahead = 40000; return { w, row, log, disk };
}
const post = (W, body) => W.w.fetch('https://db.example.test/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(body) });
const ids = v => (Array.isArray(v) ? v : []).map(r => r.id).sort().join();
for (const [name, how] of [['asked again within seconds', { memory: true }], ['a hidden tab', { hidden: true }]]) for (const key of ['logs', 'gc_payroll_approvals', 'leads', 'expenses']) { ahead = 0;
  let done = 0; const W = world(Object.assign({ rows: { [key]: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m !== 'GET' && !done++) row[k] = { value: row[k].value.concat({ id: 'COWORKER' }), at: tick() }; } }, how));
  W.w._gcUnionMerge = (k, a, b) => { const m = new Map(); b.concat(a).forEach(r => m.set(r.id, r)); return [...m.values()]; };
  const r = await post(W, { key, value: [{ id: 'A' }, { id: 'MINE' }] }); ok(r.ok && ids(W.row[key].value) === 'A,COWORKER,MINE', key + ' (' + name + '): both saves are there', { v: ids(W.row[key].value), log: W.log.join(' ') });
  ok(W.log.filter(x => /^PATCH/.test(x)).length === 2 && !W.log.some(x => /^POST/.test(x)), key + ' (' + name + '): one refused upload, one good one', W.log.join(' ')); }
console.log('FRESHREAD_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
