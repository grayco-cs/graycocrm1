// test_LISTRACE2_fn.mjs [index.html] — patch LISTRACE2, in node (vm), MADE-UP records only. The second set of shared lists (payroll approvals, logs, settings,
// ccw_*): a coworker saves between this page's read and its upload: both stay. The page's own code: gc-patch-ifsame and the ccw_* / shared-keys layer.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
let P = path.resolve(process.argv[2] || 'index.html'); if (fs.statSync(P).isDirectory()) P = path.join(P, 'index.html'); const html = fs.readFileSync(P, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const block = at => html.slice(html.indexOf('>', html.lastIndexOf('<script', at)) + 1, html.indexOf('</script>', at));
const IF = block(html.indexOf('__GC_PATCH_IFSAME__')), CC = block(html.indexOf("window._ccSyncKeys = CC_ALL.map"));
let T = 0; const tick = () => new Date(1798000000000 + (T += 1000)).toISOString(), C = x => JSON.parse(JSON.stringify(x));
function world(o = {}){
  const row = o.rows || {}, log = [], disk = {}, ls = {}, el = () => ({ style: {}, appendChild(){}, setAttribute(){}, addEventListener(){} });
  const db = async (url, init) => {
    const u = new URL(url), q = u.searchParams, m = (init && init.method || 'GET').toUpperCase(), key = (q.get('key') || '').replace(/^eq\./, '') || (x => (Array.isArray(x) ? x[0] : x).key)(JSON.parse(init.body)); log.push(m + ' ' + key);
    if (o.before) await o.before(m, key, row);
    if (m === 'GET') { if (o.noread) return new Response('{}', { status: 500 }); return new Response(JSON.stringify(row[key] ? [{ value: C(row[key].value), updated_at: row[key].at }] : []), { status: 200 }); }
    const b = JSON.parse(init.body);
    if (m === 'PATCH') { if (o.nopatch) return new Response('{}', { status: 400 }); if (!row[key] || 'eq.' + row[key].at !== q.get('updated_at')) return new Response('[]', { status: 200 }); row[key] = { value: b.value, at: tick() }; return new Response('[{"updated_at":"x"}]', { status: 200 }); }
    (Array.isArray(b) ? b : [b]).forEach(r => { row[r.key] = { value: r.value, at: tick() }; }); return new Response(null, { status: 201 });
  };
  const w = { fetch: db, addEventListener(){}, setTimeout: (f, ms) => setTimeout(f, Math.min(ms || 0, 2)), setInterval: () => 0, location: { href: 'https://crm.example.test/' }, idbGet: async k => (k in disk ? C(disk[k]) : null), idbSet: async (k, v) => { if (v == null) delete disk[k]; else disk[k] = C(v); return true; } };
  w.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
  Object.assign(w, { document: { addEventListener(){}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), documentElement: el(), readyState: 'complete' }, navigator: { userAgent: 'test' } }); Object.assign(disk, C(o.disk || {}));
  const ctx = vm.createContext({ window: w, document: w.document, navigator: w.navigator, localStorage: w.localStorage, console: { log(){}, warn(){}, error(){} }, setTimeout: w.setTimeout, setInterval: w.setInterval, clearInterval(){}, clearTimeout(){}, JSON, Date, Object, Array, String, Math, Promise, Headers, Response, URL, encodeURIComponent, isNaN, parseFloat, parseInt, RegExp, Error, TypeError });
  vm.runInContext(IF, ctx); vm.runInContext(CC, ctx); return { w, row, log, disk };
}
const post = (W, body) => W.w.fetch('https://db.example.test/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(body) });
const ids = v => (Array.isArray(v) ? v : []).map(r => r.id).sort().join();
for (const key of ['gc_payroll_approvals', 'logs', 'gc_contract_approvals', 'gc_job_inspections', 'ccTrans', 'priceEdits', 'ccw_loans']) {
  let done = 0; const W = world({ rows: { [key]: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m !== 'GET' && !done++) row[k] = { value: row[k].value.concat({ id: 'COWORKER' }), at: tick() }; } });
  const r = await post(W, { key, value: [{ id: 'A' }, { id: 'MINE' }] });
  ok(ids(W.row[key].value) === 'A,COWORKER,MINE' && r.ok, key + ': a coworker saves in the same moment: both stay', { v: W.row[key].value, st: r.status });
}
{ let done = 0; const W = world({ rows: { gc_commission_paid: { value: { J1: { paid: true } }, at: tick() } }, before: async (m, k, row) => { if (m !== 'GET' && !done++) row[k] = { value: Object.assign({}, row[k].value, { J2: { paid: true } }), at: tick() }; } });
  await post(W, { key: 'gc_commission_paid', value: { J1: { paid: true }, J3: { paid: true } } }); ok(Object.keys(W.row.gc_commission_paid.value).sort().join() === 'J1,J2,J3', 'commission paid (a map): both marks stay', W.row.gc_commission_paid.value); }
{ let done = 0; const W = world({ disk: { gc_setbase_payrollSettings: { ot: 1.5, day: 'Fri' } }, rows: { payrollSettings: { value: { ot: 1.5, day: 'Fri' }, at: tick() } }, before: async (m, k, row) => { if (m !== 'GET' && !done++) row[k] = { value: { ot: 1.5, day: 'Thu' }, at: tick() }; } });
  const r = await post(W, { key: 'payrollSettings', value: { ot: 2, day: 'Fri' } }); ok(r.ok && W.row.payrollSettings.value.ot === 2 && W.row.payrollSettings.value.day === 'Thu', 'payroll settings: each one changed another value: both hold', W.row.payrollSettings.value);
  ok(W.disk.gc_setbase_payrollSettings && W.disk.gc_setbase_payrollSettings.ot === 2, 'and what was sent is the shared copy', W.disk.gc_setbase_payrollSettings); }
{ let n = 0; const W = world({ rows: { logs: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m === 'PATCH' && n < 3) row[k] = { value: row[k].value.concat({ id: 'C' + n++ }), at: tick() }; } });
  const r = await post(W, { key: 'logs', value: [{ id: 'A' }, { id: 'MINE' }] }); ok(r.ok && ids(W.row.logs.value) === 'A,C0,C1,C2,MINE', 'three coworkers in a row: all five are there', W.row.logs.value); }
{ let n = 0; const W = world({ rows: { logs: { value: [{ id: 'A' }], at: tick() } }, before: async (m, k, row) => { if (m === 'PATCH') row[k] = { value: row[k].value.concat({ id: 'C' + n++ }), at: tick() }; } });
  const r = await post(W, { key: 'logs', value: [{ id: 'A' }, { id: 'MINE' }] }); ok(!r.ok && r.status === 503 && n === 12 && !/MINE/.test(ids(W.row.logs.value)), 'never ends in a loop: after 12 tries it waits for the next turn, never over what somebody saved (NOBLIND)', { n, st: r.status }); }
{ const W = world({ rows: { logs: { value: [{ id: 'A' }], at: tick() } } }); await post(W, { key: 'logs', value: [{ id: 'A' }, { id: 'B' }] }); ok(W.log.join('|') === 'GET logs|PATCH logs', 'nobody else saved: one read and one upload', W.log); }
{ const W = world({}); const r = await post(W, { key: 'logs', value: [{ id: 'MINE' }] }); ok(r.ok && ids(W.row.logs.value) === 'MINE' && W.log.join('|') === 'GET logs|POST logs', 'a list the office does not have yet is made', W.log); }
{ const W = world({ rows: { logs: { value: [{ id: 'A' }], at: tick() } }, nopatch: true }); const r = await post(W, { key: 'logs', value: [{ id: 'MINE' }] }); ok(r.ok && ids(W.row.logs.value) === 'A,MINE', 'the checked upload is refused: the plain one goes, nothing is stuck', { st: r.status, l: W.log }); }
{ const W = world({ rows: { logs: { value: [{ id: 'A' }], at: tick() }, ccTrans: { value: [{ id: 'L' }], at: tick() } } }); await post(W, [{ key: 'logs', value: [{ id: 'B' }] }, { key: 'ccTrans', value: [{ id: 'M' }] }]); ok(ids(W.row.logs.value) === 'A,B' && ids(W.row.ccTrans.value) === 'L,M', 'several lists in one upload: as before'); }
console.log('LISTRACE2_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
