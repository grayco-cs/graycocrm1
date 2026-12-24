// test_LOAD.mjs — owner 12/23: "We will have 15+ people working in this with 50+ customers at a time and 50 subs … Make sure we can handle that."
// No browser, made-up data, nothing leaves the machine. The REAL server functions answer what the open pages ask by themselves:
//   a customer's portal page: portal.js "view" once a minute; a sub's bid site: subportal.js "load" once a minute; each pass on one running function instance, 3 minutes.
// Counted: requests, bytes from the database, bytes to the person, time per answer — with 10 and with 50 people (what grows with the number of people), and with twice the data.
// The staff pages' share is measured by test_DATALOAD.mjs (STAFF_MB / STAFF_RQ: MB and requests per person per hour, passed in).
// Usage: node tools/tests/test_LOAD.mjs
import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url'; import path from 'path'; import { createRequire } from 'module';
const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../..'), require = createRequire(import.meta.url), role = process.argv[2];
const pad = n => 'Made-up words. '.repeat(Math.ceil(n / 15)).slice(0, n), ago = d => new Date(Date.now() - d * 864e5).toISOString();
const D = { bytes: 0, n: 0, by: {} };
const meter = () => { const f = globalThis.fetch; globalThis.fetch = async (u, o) => { const r = await f(u, o); D.n++; if (r && typeof r.json === 'function') { const j0 = r.json.bind(r); r.json = async () => { let v = await j0(); const sel = new URL(String(u)).searchParams.get('select'); if (/gc_kv$/.test(new URL(String(u)).pathname) && sel && !/value|\*/.test(sel) && Array.isArray(v)) v = v.map(x => ({ key: x.key, updated_at: x.updated_at }));   /* the made-up database ignores select= */ const b = JSON.stringify(v || '').length; D.bytes += b; const k = new URL(String(u)).pathname.replace('/rest/v1/', ''); D.by[k] = (D.by[k] || 0) + b; return v; }; } return r; }; };
const lists = x => { const o = {}, L = (k, n, size, f) => { o[k] = Array.from({ length: Math.round(n * x) }, (_, i) => Object.assign({ id: 'LD' + k.slice(0, 2) + i, notes: pad(size), createdAt: ago(20), updatedAt: ago(20) }, f(i))); };
  L('projects', 200, 2800, i => ({ name: 'Demo Job ' + i, client: 'Sample Customer ' + i, status: i % 3 ? 'active' : 'complete' })); L('leads', 200, 2800, i => ({ name: 'Lead ' + i })); L('schedule', 900, 700, i => ({ pid: 'LDpr' + i % 200, title: 'Day ' + i, date: ago(i % 60 - 30).slice(0, 10) }));
  L('customers', 400, 200, i => ({ name: 'Sample Customer ' + i })); L('invs', 300, 900, i => ({ pid: 'LDpr' + i % 200, num: 'D-' + i, amt: 5, status: 'sent' })); L('estimates', 220, 11000, i => ({ pid: 'LDpr' + i % 200, name: 'Est ' + i })); L('projectDocs', 1500, 260, i => ({ pid: 'LDpr' + i % 200, name: 'Paper ' + i + '.pdf' }));
  L('subs', 120, 600, i => ({ name: 'Sample Sub ' + i, trade: 'Drywall' })); L('vendors', 120, 300, i => ({ name: 'Demo Vendor ' + i })); return o; };
const real = Date.now, T0 = real(); let clock = 0; const tick = () => { Date.now = () => T0 + clock; };
const run = async (people, one) => { const MIN = 3; await one(0, clock); D.bytes = D.n = 0; D.by = {}; let out = 0, ms = [], bad = 0; const start = clock + 40e3;
  for (let m = 0; m < MIN; m++) for (let i = 0; i < people; i++) { clock = start + m * 60e3 + Math.round(i * 60e3 / people); tick(); const a = process.hrtime.bigint(); const r = await one(i); ms.push(Number(process.hrtime.bigint() - a) / 1e6); out += r.len; if (!r.ok) { if (!bad++) console.error('first bad answer', r.why); } }
  ms.sort((a, b) => a - b); const res = { people, perMin: people, dbMB: D.bytes / 1e6 / MIN, dbRq: D.n / MIN, outMB: out / 1e6 / MIN, p50: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)], bad, by: Object.fromEntries(Object.entries(D.by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [k, +(v / 1e6 / MIN).toFixed(2)])) }; clock += 300e3; return res; };

if (role === 'cust') {
  const W = await import('./custportal_world.mjs'); const x = +process.argv[3]; W.seedSample(); Date.now = real;
  const L = lists(x); Object.keys(L).forEach(k => W.put(k, (Array.isArray(W.get(k)) ? W.get(k) : []).concat(L[k]))); meter(); tick(); const out = [];
  for (const n of [10, 50]) out.push(await run(n, async () => { const r = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': W.S.link }); return { ok: r.data.ok === true, why: r.data.error, len: String(r.raw || '').length }; }));
  console.log('RES ' + JSON.stringify(out)); process.exit(0);
}
if (role === 'sub') {
  const W = await import('./qaa_world.mjs'), x = +process.argv[3]; W.install(); W.H.resetCloud(); const L = lists(x); Object.keys(L).forEach(k => W.H.cset(k, L[k]));
  const now = new Date().toISOString(), SUBS = 60;
  for (let i = 0; i < SUBS * x; i++) { const em = 'sub' + i + '@trade.test'; W.putRow('users', 'U' + i, { id: 'U' + i, email: em, role: 'sub', status: 'approved', companyName: 'Sample Sub ' + i, trades: ['Drywall'], description: pad(400), emailVerifiedAt: now, createdAt: now }, { email: em, user_id: 'U' + i }); W.TOK['tk' + i] = em; W.ACC[em] = { pw: 'x', id: 'auth-U' + i, last: now }; }
  for (let i = 0; i < 80 * x; i++) W.putRow('jobs', 'J' + i, { id: 'J' + i, name: 'Demo Bid Job ' + i, status: i % 4 ? 'closed' : 'open', trades: ['Drywall'], scope: pad(5000), documents: [], createdAt: now }, { job_id: 'J' + i });
  for (let i = 0; i < 600 * x; i++) W.putRow('bids', 'B' + i, { id: 'B' + i, jobId: 'J' + i % 80, userId: 'U' + i % SUBS, amount: 1000 + i, notes: pad(900), status: 'submitted', createdAt: now }, { job_id: 'J' + i % 80, user_id: 'U' + i % SUBS });
  for (let i = 0; i < 1000 * x; i++) W.putRow('messages', 'M' + i, { id: 'M' + i, jobId: 'J' + i % 80, userId: 'U' + i % SUBS, text: pad(200), at: now }, { job_id: 'J' + i % 80, user_id: 'U' + i % SUBS });
  for (let i = 0; i < 2000 * x; i++) W.putRow('activity', 'A' + i, { id: 'A' + i, userId: 'U' + i % SUBS, type: 'view', at: now, text: pad(80) }, { user_id: 'U' + i % SUBS });
  const SP = require(path.join(ROOT, 'netlify/functions/subportal.js')), COL = ['users', 'jobs', 'bids', 'estimates', 'activity', 'messages', 'invites', 'links', 'questions', 'acks', 'mquotes']; meter(); tick(); const out = [];
  for (const n of [10, 50]) out.push(await run(n, async i => { const r = await SP.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', 'x-nf-client-connection-ip': '10.1.2.' + i, authorization: 'Bearer tk' + i }, queryStringParameters: {}, body: JSON.stringify({ action: 'load', keys: COL.concat('subdocs:U' + i) }) }); return { ok: r.statusCode === 200, why: r.statusCode + ' ' + String(r.body).slice(0, 200), len: String(r.body || '').length }; }));
  console.log('RES ' + JSON.stringify(out)); process.exit(0);
}
let p = 0, f = 0; const ok = (c, m, i) => { c ? p++ : f++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const child = (r, x, env) => { const o = spawnSync(process.execPath, [ME, r, String(x)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 5e7, env: Object.assign({}, process.env, env || {}) }); const m = /RES (.*)/.exec(o.stdout || ''); if (!m) { console.log(String(o.stderr || o.stdout).slice(-900)); return null; } if (/first bad/.test(o.stderr || '')) console.log(String(o.stderr).slice(0, 300)); return JSON.parse(m[1]); };
const show = (n, r) => console.log('  ' + n.padEnd(34) + ' ' + String(r.people).padStart(3) + ' people: ' + r.perMin + ' requests a minute, database ' + r.dbMB.toFixed(2) + ' MB in ' + r.dbRq.toFixed(0) + ' reads a minute, to the people ' + r.outMB.toFixed(2) + ' MB, half of the answers under ' + r.p50.toFixed(0) + ' ms, 95 % under ' + r.p95.toFixed(0) + ' ms  ' + JSON.stringify(r.by));
const R = {};
for (const [n, r, x, env] of [['customers, before', 'cust', 1, { KVSAME_OFF: '1' }], ['customers', 'cust', 1], ['customers, twice the data', 'cust', 2], ['subs, before', 'sub', 1, { KVSAME_OFF: '1' }], ['subs', 'sub', 1], ['subs, twice the data', 'sub', 2]]) { R[n] = child(r, x, env); if (R[n]) R[n].forEach(z => show(n, z)); }
ok(Object.values(R).every(x => x && x.every(z => !z.bad)), 'every page got its answer', Object.fromEntries(Object.entries(R).map(([k, x]) => [k, x && x.map(z => z.bad)])));
if (R.customers && R.subs) {
  const C = R.customers[1], S = R.subs[1], sm = +(process.env.STAFF_MB || 0), sr = +(process.env.STAFF_RQ || 0);
  ok(C.dbMB < R['customers, before'][1].dbMB * 0.5, '50 customers: under half the database traffic of before', [C.dbMB, R['customers, before'][1].dbMB]);
  const inv = (C.perMin + S.perMin) * 60 * 9 * 22, eg = (C.dbMB + S.dbMB + C.outMB * 0 + sm * 15 / 60) * 60 * 9 * 22 / 1000;
  console.log('  ALL TOGETHER (15 staff + 50 customers + 50 subs, all pages open and visible, 9 h × 22 days): ' + (inv / 1000).toFixed(0) + ',000 function calls a month, ' + eg.toFixed(0) + ' GB a month from the database before compression' + (sr ? ', ' + (sr * 15 / 60 + C.dbRq + S.dbRq).toFixed(0) + ' database requests a minute' : ''));
}
console.log(`${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
