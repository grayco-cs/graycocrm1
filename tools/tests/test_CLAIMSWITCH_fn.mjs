/* patch CLAIMSWITCH (owner 12/24: "I don't hate the steps … default that off and if I want to turn on steps for a pm I can but the new guy we hire doesn't need those steps"):
   the switch "Show claim steps" on the server. node tools/tests/test_CLAIMSWITCH_fn.mjs [dir]. Made-up people, a mocked cloud; nothing leaves this computer. */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const STAFF = [['boss', 'admin'], ['office', 'office'], ['manager', 'staff'], ['holder', 'staff'], ['senior', 'staff'], ['exec', 'admin']].map(([n, r]) => ({ email: n + '@x.test', role: r, active: true, name: n, profile: n === 'manager' ? 'pm' : n === 'office' ? 'office' : '', admin_tier: n === 'exec' ? 'executive' : null, exec_grants: {}, exec_title: n === 'exec' ? 'COO' : null }));
let KV = { gc_team_settings: { apmCanApprove: true, leadRoles: { insurancePm: { email: 'senior@x.test' } } } }, PUT = [], DOWN = false;
const R = (s, b) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
globalThis.fetch = async (u, o = {}) => {
  u = decodeURIComponent(String(u)); const h = o.headers || {}, m = o.method || 'GET';
  if (/\/auth\/v1\/user/.test(u)) { const t = String(h.Authorization || h.authorization || '').replace(/^Bearer /, ''), p = STAFF.find(x => 'tok-' + x.name === t); return p ? R(200, { id: 'a-' + p.name, email: p.email, app_metadata: {} }) : R(401, {}); }
  if (/\/gc_staff/.test(u)) { const e = /email=(?:eq|ilike)\.([^&]+)/.exec(u); return R(200, STAFF.filter(x => !e || x.email === e[1].toLowerCase())); }
  if (/\/gc_kv/.test(u) && m === 'GET') { if (DOWN) return R(500, {}); const k = /key=eq\.([\w]+)/.exec(u); return R(200, k && KV[k[1]] ? [{ key: k[1], value: KV[k[1]] }] : []); }
  if (/\/gc_kv/.test(u) && m === 'POST') { const b = JSON.parse(o.body); PUT.push(b.key); KV[b.key] = b.value; return R(201, {}); }
  return R(200, []);
};
const { handler } = require(path.join(ROOT, 'netlify/functions/staff-admin.js'));
const call = async (who, body) => { const r = await handler({ httpMethod: 'POST', headers: who ? { authorization: 'Bearer tok-' + who } : {}, queryStringParameters: {}, body: JSON.stringify(Object.assign({ action: 'claim-steps' }, body)) }); return { s: r.statusCode, j: JSON.parse(r.body || '{}') }; };
for (const w of ['office', 'manager', 'holder', 'senior', '']) { const r = await call(w, { email: (w || 'holder') + '@x.test', on: true }); ok((w || 'nobody signed in') + ' may not save the switch, also not for himself', (r.s === 401 || r.s === 403) && !PUT.length, r); }
let r = await call('exec', { email: 'holder@x.test', on: true }); ok('an Executive without the Team access switch may not', r.s === 403 && !PUT.length, r);
r = await call('boss', { email: ' Holder@X.test ', on: true }); ok('an Admin turns it on for one person', r.s === 200 && r.j.ok && JSON.stringify(KV.gc_team_settings.claimSteps) === '{"holder@x.test":true}', [r, KV]);
ok('the other team settings stay', KV.gc_team_settings.apmCanApprove === true && KV.gc_team_settings.leadRoles.insurancePm.email === 'senior@x.test', KV);
r = await call('boss', { email: 'manager@x.test', on: true }); ok('a second person beside him', Object.keys(KV.gc_team_settings.claimSteps).length === 2);
r = await call('boss', { email: 'manager@x.test', on: 'yes' }); ok('anything but a clear yes is off, and the off is written down', KV.gc_team_settings.claimSteps['manager@x.test'] === false && KV.gc_team_settings.claimSteps['holder@x.test'] === true, KV);
r = await call('boss', { email: 'holder@x.test', on: false }); ok('turned off: written down as off, since nobody written down means on', r.j.ok && KV.gc_team_settings.claimSteps['holder@x.test'] === false && r.j.claimSteps['holder@x.test'] === false, KV);
r = await call('boss', { email: 'nobody', on: true }); ok('no sign-in e-mail: refused in plain words', r.s === 400, r);
PUT = []; DOWN = true; r = await call('boss', { email: 'holder@x.test', on: true }); ok('the cloud does not answer: nothing is overwritten', r.s >= 500 && !PUT.length, [r, PUT]); DOWN = false;
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
