// test_PLANJOBCOUNT_fn.mjs : patch PLANJOBCOUNT, the nightly count of plans that are on another job than their estimate. Made-up data, no network.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = f => path.join(ROOT, 'netlify/functions', f);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key'; process.env.SUPABASE_URL = 'https://made-up.invalid';
let KV = {}, asked = [], most = 0;
/* the database as PostgREST answers: only what select names; -> and ->> on a stored text give the text itself / nothing */
globalThis.fetch = async u => {
  u = new URL(u); if (u.host !== 'made-up.invalid') throw new Error('no network in tests'); const q = u.searchParams, sel = q.get('select'), key = q.get('key'); asked.push(sel);
  let keys = Object.keys(KV); if (/^eq\./.test(key)) keys = keys.filter(k => k === key.slice(3)); else keys = keys.filter(k => key.includes('"' + k + '"'));
  const walk = (v, p) => p.reduce((x, n) => x == null || typeof x !== 'object' ? (typeof x === 'string' && n === '0' ? x : null) : x[n] === undefined ? null : x[n], v);
  if (q.get('value->0')) keys = keys.filter(k => walk(KV[k].value, ['0']) !== null);
  const rows = keys.map(k => { const o = {}; sel.split(',').forEach(c => { const m = /^(?:(\w+):)?(\w+)((?:->>?\w+)*)$/.exec(c), p = m[3] ? m[3].split(/->>?/).slice(1) : [], v = m[2] === 'key' ? k : walk(KV[k][m[2]], p); o[m[1] || p[p.length - 1] || m[2]] = /->>/.test(m[3]) && v !== null ? (typeof v === 'object' ? JSON.stringify(v) : String(v)) : v; }); return o; });
  const t = JSON.stringify(rows); most = Math.max(most, t.length); return { ok: true, status: 200, json: async () => JSON.parse(t) };
};
const C = require(at('_lib/planjobcount.js')), BIG = 'NAME-A '.repeat(3000), plan = (id, pid, x) => ({ id, pid, name: BIG, jobName: 'NAME-B', data: { levels: [BIG] }, ...x }), own = (p, pid, x) => ({ id: 'est_pb_' + p, fromPlan: p, pid, name: 'NAME-C', ...x });
const plans = [plan('a', 'P1'), plan('b', 'P2'), plan('c', 'P2'), plan('d', 'P1'), plan('e', ''), plan('e2', '', { practice: true }), plan('e3', '', { archived: true }), plan('f', 'P2', { archived: true }), plan('g', 'P2'), plan('h', 'P3')]; for (let i = 0; i < 25; i++) plans.push(plan('z' + i, 'P1')); plans.push(plan('last', 'P2'));
const data = { projects: [{ id: 'P1' }, { id: 'P2' }, { id: 'P3', leadId: 'L3' }], leads: [{ id: 'L3' }], estimates: [own('a', 'P1'), own('b', 'P1'), { id: 'E9', fromPlan: 'c', pbLinked: true, pid: 'P1' }, own('c', 'P2'), own('e', 'P1'), own('f', 'P1'), own('g', 'P1', { deleted: true }), { id: 'est_pb_h', fromPlan: 'h', leadId: 'L3' }, own('last', 'P1'), ...plans.filter(p => /^z/.test(p.id)).map(p => own(p.id, 'P1'))] };
const row = (value, t = '2026-01-01T00:00:00Z') => ({ value, updated_at: t }), is = (r, m, l, n = m === null ? null : 0) => JSON.stringify(r) === JSON.stringify({ mixed: m, linked: l, loose: n });
KV = { gc_pb_plans: row(plans) }; let r = await C.count(data);
ok(is(r, 2, 1, 1), 'two mixed up (also the 34th plan), one linked by hand, one on no job (a practice plan and an archived one are not counted); the same job, a job and its lead, no job, archived and deleted are not counted', r);
ok(!asked.some(x => /(^|,)value(,|$)|data|name/i.test(x)) && most < 1200, 'no plan is ever read: only id, job and archived, a few plans per question', { most }); ok(!/NAME|P1|P2|est_/.test(JSON.stringify(r)), 'two numbers, no name, no job number');
KV = { gc_pb_plans: row(plans.slice(0, 1), '2026-01-01T00:00:00Z'), gc_pb_plans__manifest: row({ chunked: true, count: 2 }, '2026-01-02T00:00:00Z'), gc_pb_plans__chunk0: row(plans.slice(0, 20)), gc_pb_plans__chunk1: row(plans.slice(20)) }; r = await C.count(data); ok(is(r, 2, 1, 1), 'the list in pieces: the same', r);
delete KV.gc_pb_plans__chunk1; r = await C.count(data); ok(is(r, null, null), 'a piece missing: no number instead of a wrong one', r);
KV = { gc_pb_plans: row(JSON.stringify(plans)) }; r = await C.count(data); ok(is(r, null, null), 'stored as text: no number instead of 0', r);
KV = { gc_pb_plans: row([]) }; r = await C.count(data); ok(is(r, 0, 0), 'no plans: 0 and 0', r); KV = {}; r = await C.count(data); ok(is(r, 0, 0), 'no list yet: 0 and 0', r);
C.LIMIT.ms = 0; r = await C.count(data); ok(is(r, null, null), 'too slow: no number', r); C.LIMIT.ms = 8000;
/* the real nightly function: the numbers are in its answer, nothing else is written or read twice, and the 7 AM alert run does not count */
KV = { gc_pb_plans: row(plans) }; const reads = [], stub = (f, x) => { const id = require.resolve(at(f)); require.cache[id] = { id, filename: id, loaded: true, exports: x }; }; let hour = 2;
const core = { kvRead: async k => { reads.push(k); return data; } }; stub('_lib/pause.js', { install() {} }); stub('_lib/automations.js', { gate: async () => null }); stub('portal.js', { _core: core }); stub('_lib/auto-common.js', { central: () => ({ hour }) }); stub('_lib/lead-origin.js', { nightly: async () => ({ ok: true }) });
stub('_lib/datacheck.js', { run: async c => { await c.kvRead(['customers', 'projects', 'leads', 'estimates']); return { ok: true, count: 0 }; }, morning: async () => ({ ok: true }) });
const F = require(at('data-check.js')), call = async () => { const x = await F.handler({ body: '{"next_run":"x"}' }); return [x.statusCode, JSON.parse(x.body)]; }; let [st, b] = await call();
ok(st === 200 && is(b.planJobs, 2, 1, 1) && b.leadOrigin && b.leadOrigin.ok && reads.length === 1, 'the night run answers with the two numbers and reads the estimates once', [st, b, reads.length]); hour = 7; asked = []; [st, b] = await call(); ok(st === 200 && b.morning && !b.planJobs && !asked.length, 'the 7 AM alert has nothing of it', b);
console.log(`\ntest_PLANJOBCOUNT_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
