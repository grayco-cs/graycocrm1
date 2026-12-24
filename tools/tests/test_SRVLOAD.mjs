// test_SRVLOAD.mjs — owner 12/23 ("we shouldn't be … redownloading things 77 times"): what the scheduled server jobs read from the
// database in one hour. Every job of netlify.toml that runs at least hourly is run once against an in-memory cloud of office size
// (made-up data, nothing leaves the machine) and multiplied by its runs per hour.  Usage: node tools/tests/test_SRVLOAD.mjs  (SHOW=1: tables)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', URL: 'https://site.test' });
const FC = require('./lib/load/fakecloud.cjs'); FC.seed(1); global.fetch = FC.fetch;
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8'), jobs = [];
for (const m of toml.matchAll(/\[functions\."?([\w-]+)"?\]([^\[]*)/g)) { const s = /schedule\s*=\s*"([^"]+)"/.exec(m[2]); if (!s) continue; const [mi, h] = s[1].split(' '); if (h !== '*') continue; jobs.push([m[1], mi.startsWith('*/') ? 60 / +mi.slice(2) : mi.split(',').length]); }
const KS = (() => { try { return require(path.join(ROOT, 'netlify/functions/_lib/kvsame.js')); } catch (e) { return null; } })();
const log = console.log, quiet = () => {}, H = {}, bad = [];
for (const [name] of jobs) { try { const m = require(path.join(ROOT, 'netlify/functions', name + '.js')); H[name] = m.handler; if (typeof m.handler !== 'function') bad.push(name + ': no handler'); } catch (e) { bad.push(name + ': ' + String(e.message).slice(0, 80)); } }
const due = (sp, min) => sp.startsWith('*/') ? min % +sp.slice(2) === 0 : sp.split(',').map(Number).includes(min);
const spec = {}; for (const m of toml.matchAll(/\[functions\."?([\w-]+)"?\]([^\[]*)/g)) { const s = /schedule\s*=\s*"([^"]+)"/.exec(m[2]); if (s) spec[m[1]] = s[1].split(' ')[0]; }
/* one working hour, minute by minute: people save one record 40 times in it; each job keeps its own memory between runs (a warm
   function instance), and gets a new, empty one every `fresh` runs (Netlify starts a new instance now and then) */
async function hour(on, fresh, quietHour){
  process.env.KVSAME_OFF = on ? '' : '1'; FC.seed(1); FC.reset(); const box = {}, runs = {}, ROT = ['projects', 'leads', 'schedule', 'expenses', 'gc_office_tasks', 'customers', 'estimates', 'invs'];
  let e = 0;
  for (let min = 0; min < 60; min++) {
    if (!quietHour && min % 3 !== 2) { const k = ROT[e++ % ROT.length], g = FC.get(k), v = typeof g === 'string' ? JSON.parse(g) : g; v[e % v.length].note2 = 'edit ' + e; FC.set(k, typeof g === 'string' ? JSON.stringify(v) : v, new Date(Date.now() + e).toISOString()); }
    for (const [name] of jobs) { if (!H[name] || !due(spec[name], min)) continue; runs[name] = (runs[name] || 0) + 1;
      if (KS) { if (runs[name] % fresh === 1 || !box[name]) box[name] = { kept: new Map(), big: new Map(), bytes: 0 }; KS._t.box(box[name]); }
      FC.M.fn = name; console.log = console.warn = console.error = quiet;
      try { await Promise.race([H[name]({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ next_run: new Date().toISOString() }), queryStringParameters: {} }, {}), new Promise(r => setTimeout(r, 20000))]); } catch (x) {}
      console.log = log; if (KS) box[name] = KS._t.box(); } }
  const K = Object.entries(FC.M.by).sort((a, b) => b[1].bytes - a[1].bytes), F = Object.entries(FC.M.byFn).sort((a, b) => b[1].down - a[1].down);
  console.log(`  ${quietHour ? 'nobody works, ' : ''}${on ? 'KVSAME on, a new instance every ' + fresh + ' runs' : 'before (KVSAME off)'}: ${(FC.M.down / 1e6).toFixed(0)} MB, ${FC.M.reads} requests in the hour (${(FC.M.down * 24 * 30 / 1e9).toFixed(0)} GB a month at that pace)`);
  console.log('    keys: ' + K.slice(0, 8).map(([k, v]) => k + ' ' + v.n + '× ' + (v.bytes / 1e6).toFixed(1) + ' MB').join(' · ') + '\n    jobs: ' + F.slice(0, 7).map(([k, v]) => k + ' ' + (v.down / 1e6).toFixed(1) + ' MB').join(' · '));
  return { mb: FC.M.down / 1e6, n: Math.max(...['projects', 'schedule', 'leads'].map(k => (FC.M.by[k] || { n: 0 }).n)), reads: FC.M.reads };
}
ok(!bad.length, 'every scheduled job loads (' + jobs.length + ' that run at least hourly)', bad);
const a = await hour(false, 1e9), b = await hour(true, 1e9), c = await hour(true, 3), d = await hour(false, 1e9, true), e = await hour(true, 3, true);
ok(b.mb < a.mb * 0.55, 'warm instances download about half or less of what they did in a busy hour', { before: a.mb, after: b.mb });
ok(c.mb < a.mb * 0.6, 'also with a fresh instance every 3rd run: under 60 %', { before: a.mb, after: c.mb });
ok(e.mb < d.mb * 0.45, 'an hour in which nobody works: under 45 %, also with fresh instances', { before: d.mb, after: e.mb });
ok(b.n <= 40, 'the job list / schedule / leads: at most 40 full downloads an hour by all jobs together (was ' + a.n + ')', b.n);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
