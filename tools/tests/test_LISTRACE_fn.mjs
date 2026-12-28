// test_LISTRACE_fn.mjs [index.html] — patch LISTRACE, in node (vm), MADE-UP records only. A coworker saves an estimate (invoice, expense …) between this page's
// read and its upload: the coworker's stays. The page's own code: the layer gc-patch-ifsame and the union push.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
let P = path.resolve(process.argv[2] || 'index.html'); if (fs.statSync(P).isDirectory()) P = path.join(P, 'index.html'); const html = fs.readFileSync(P, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const i0 = html.indexOf('<script id="gc-patch-ifsame">'), IF = html.slice(html.indexOf('>', i0) + 1, html.indexOf('</script>', i0));
const u0 = html.indexOf('if(window.__GC_UNIONPUSH__) return;'), us = html.lastIndexOf('(function(){', u0), UP = html.slice(us, html.indexOf('</script>', u0));
let T = 0; const tick = () => new Date(1798000000000 + (T += 1000)).toISOString();
function world(o = {}){
  const row = o.rows || {}, log = [];
  const db = async (url, init) => {
    const u = new URL(url), q = u.searchParams, m = (init && init.method || 'GET').toUpperCase(), key = (q.get('key') || '').replace(/^eq\./, '') || (x => (Array.isArray(x) ? x[0] : x).key)(JSON.parse(init.body)); log.push(m + ' ' + key);
    if (o.before) await o.before(m, key, row, log);
    if (m === 'GET') { if (o.noread) return new Response('{}', { status: 500 }); return new Response(JSON.stringify(row[key] ? [{ value: JSON.parse(JSON.stringify(row[key].value)), updated_at: row[key].at }] : []), { status: 200 }); }
    const b = JSON.parse(init.body);
    if (m === 'PATCH') { if (o.nopatch) return new Response('{}', { status: 400 }); if (!row[key] || 'eq.' + row[key].at !== q.get('updated_at')) return new Response('[]', { status: 200 }); row[key] = { value: b.value, at: tick() }; return new Response('[{"updated_at":"x"}]', { status: 200 }); }
    (Array.isArray(b) ? b : [b]).forEach(r => { row[r.key] = { value: r.value, at: tick() }; }); return new Response(null, { status: 201 });
  };
  const w = { fetch: db, console: { log(){}, warn(){} }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 2)) };
  w._gcUnionMerge = (k, a, b) => { const m = new Map(b.map(r => [r.id, r])); a.forEach(r => { const c = m.get(r.id); if (!c || (r.t || 0) >= (c.t || 0)) m.set(r.id, r); }); return [...m.values()].filter(r => !(o.dead || []).includes(r.id)); };
  const ctx = vm.createContext({ window: w, console: w.console, setTimeout: w.setTimeout, JSON, Date, Object, Array, String, Math, Promise, Headers, Response, URL, encodeURIComponent, TypeError,
    localStorage: { getItem: k => k === 'grayco_sb_url' ? 'https://db.example.test' : 'made-up-for-the-test' } });
  vm.runInContext(IF, ctx); vm.runInContext(UP, ctx); return { w, row, log };
}
const post = (W, body) => W.w.fetch('https://db.example.test/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(body) });
const ids = v => v.map(r => r.id).sort().join();
for (const key of ['estimates', 'invs', 'expenses', 'leads', 'schedule', 'vendors']) {
  let done = 0; const W = world({ rows: { [key]: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m !== 'GET' && !done++) row[k] = { value: row[k].value.concat({ id: 'COWORKER' }), at: tick() }; } });
  const r = await post(W, { key, value: [{ id: 'A' }, { id: 'MINE' }] });
  ok(ids(W.row[key].value) === 'A,COWORKER,MINE' && r.ok, key + ': a coworker saves between the read and the upload: both stay', { v: ids(W.row[key].value), st: r.status });
}
{ let n = 0; const W = world({ rows: { invs: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m === 'PATCH' && n < 3) row[k] = { value: row[k].value.concat({ id: 'C' + n++ }), at: tick() }; } });
  const r = await post(W, { key: 'invs', value: [{ id: 'A' }, { id: 'MINE' }] }); ok(r.ok && ids(W.row.invs.value) === 'A,C0,C1,C2,MINE', 'three coworkers in a row: all five are there', ids(W.row.invs.value)); }
{ let n = 0; const W = world({ rows: { invs: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m === 'PATCH') row[k] = { value: row[k].value.concat({ id: 'C' + n++ }), at: tick() }; } });
  const r = await post(W, { key: 'invs', value: [{ id: 'A' }, { id: 'MINE' }] }); ok(!r.ok && r.status === 503 && n === 12 && !/MINE/.test(ids(W.row.invs.value)), 'never ends in a loop: after 12 tries it waits for the next turn, never over what somebody saved (NOBLIND)', { n, st: r.status }); }
{ const W = world({ rows: { invs: { value: [{ id: 'A' }, { id: 'GONE' }], at: tick() } }, dead: ['GONE'] }); await post(W, { key: 'invs', value: [{ id: 'A' }] }); ok(ids(W.row.invs.value) === 'A', 'a delete still sticks', ids(W.row.invs.value)); ok(W.log.join('|') === 'GET invs|PATCH invs', 'nobody else saved: one read and one upload, like before', W.log); }
{ const W = world({ rows: {} }); const r = await post(W, { key: 'invs', value: [{ id: 'MINE' }] }); ok(r.ok && ids(W.row.invs.value) === 'MINE' && W.log.join('|') === 'GET invs|POST invs', 'a list the office does not have yet is made', W.log); }
{ const W = world({ rows: { invs: { value: [{ id: 'A' }], at: tick() } }, nopatch: true }); const r = await post(W, { key: 'invs', value: [{ id: 'MINE' }] }); ok(r.ok && ids(W.row.invs.value) === 'A,MINE', 'the checked upload is refused: the plain one goes, nothing is stuck', { st: r.status, l: W.log }); }
{ const W = world({ rows: { projects: { value: [{ id: 'A' }], at: tick() } } }); await post(W, { key: 'projects', value: [{ id: 'A' }, { id: 'B' }] }); ok(W.log.join('|') === 'GET projects|POST projects', 'the job list keeps its own guard: not touched here', W.log); }
{ const W = world({ rows: { invs: { value: [{ id: 'A' }], at: tick() }, leads: { value: [{ id: 'L' }], at: tick() } } }); await post(W, [{ key: 'invs', value: [{ id: 'B' }] }, { key: 'leads', value: [{ id: 'M' }] }]); ok(ids(W.row.invs.value) === 'A,B' && ids(W.row.leads.value) === 'L,M', 'several lists in one upload: as before'); }
console.log('LISTRACE_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
