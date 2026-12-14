// test_NIGHTAPPR.mjs <build-dir> — night audit fixes to the mail guard (made-up addresses only, every store in memory):
//   1. a held e-mail whose hold could not be saved (database down) answers 503 (retry) — never a 200 for mail kept nowhere;
//      a hold that was saved still answers 200; mail with the SQL not run yet (gc_guard_* missing) still flows.
//   2. staff self-unlock: asking for a new code does not reset the wrong tries; 10 wrong codes in all → an Admin must unlock.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? ' ' + JSON.stringify(i).slice(0, 300) : '')); } };
process.env.SUPABASE_SERVICE_KEY = 'test-key'; process.env.SUPABASE_URL = 'https://db.example.test';
const KV = { users: [{ email: 'pm.sam@grayco-cs.com', role: 'PM', active: true }], vendors: [{ email: 'billing@acme.example.test' }] };
let MODE = 'nosql';
globalThis.fetch = async (url, opts = {}) => { const u = new URL(url), R = (st, b) => ({ ok: st < 300, status: st, json: async () => b, text: async () => JSON.stringify(b) });
  if (MODE === 'down') return R(503, {});
  if (u.pathname.includes('gc_guard') || u.pathname.endsWith('/gc_staff')) return R(404, { code: 'PGRST205' });
  if (u.pathname.endsWith('/gc_kv')) { const key = u.searchParams.get('key') || '';
    if (opts.method === 'POST') { const b = JSON.parse(opts.body); KV[b.key] = b.value; return R(201, []); }
    if (opts.method === 'PATCH') { KV[key.slice(3)] = JSON.parse(opts.body).value; return R(200, [{}]); }
    if (key.startsWith('eq.')) { const k = key.slice(3); return R(200, k in KV ? [{ key: k, value: KV[k], updated_at: '2026-12-14T00:00:00Z' }] : []); }
    if (key.startsWith('in.(')) { const ks = key.slice(4, -1).split(','); return R(200, ks.filter(k => k in KV).map(k => ({ key: k, value: KV[k] }))); }
    return R(200, []); }
  return R(404, {}); };
const MG = require(path.join(build, 'netlify/functions/_lib/mailguard.js'));
const PASS = { 'authentication-results': 'mx; spf=pass; dkim=pass header.d=grayco-cs.com; dmarc=pass header.from=grayco-cs.com' };
const d = (from, to) => ({ email_id: 'e' + Math.random().toString(36).slice(2), from, to: [to], subject: 'x' });
const m = (from, h) => ({ from: { email: from }, headers: h || {}, files: [], skipped: [] });
async function run(from, to, h){ const x = d(from, to); return (await MG.pre(x, 'bid')) || (await MG.post(x, m(from, h), [to], 'bid')); }
console.log('1 — holds and a database outage');
let r = await run('pm.sam@grayco-cs.com', 'crm@grayco-cs.com', PASS); ok(r === null, 'SQL not run: a verified GrayCo e-mail to crm@ is processed');
r = await run('billing@acme.example.test', 'invoices@grayco-cs.com'); ok(r === null, 'SQL not run: a known vendor to invoices@ is processed');
r = await run('new@unknown.example.test', 'invoices@grayco-cs.com'); ok(r && r.status === 200 && r.body.quarantined, 'SQL not run: an unknown sender to invoices@ is held (200, saved)', r);
ok(Array.isArray(KV.mg_quarantine) && KV.mg_quarantine.length === 1, 'the hold is saved in the shared table until the SQL runs');
MODE = 'down'; MG._reset();
r = await run('new2@unknown.example.test', 'invoices@grayco-cs.com'); ok(r && r.status === 503, 'database down: the hold cannot be saved → 503 so the e-mail is retried', r);
r = await run('a@b.example.test', 'leads@grayco-cs.com'); ok(r === null, 'database down: leads@ (open) still flows to the normal intake (which retries on its own)');
console.log('2 — staff self-unlock tries add up');
MODE = 'nosql'; MG._reset();
await MG.block('acct', 'pm.sam@grayco-cs.com', 'test', 'pm');
let codes = [];
for (let round = 0; round < 3; round++) { await MG.unlockStart('pm.sam@grayco-cs.com', { send: (to, c) => codes.push(c) }); for (let i = 0; i < 4; i++) await MG.unlockFinish('pm.sam@grayco-cs.com', '000000'); }
const b = (await MG.blocks(true))[MG.bkey('acct', 'pm.sam@grayco-cs.com')];
ok(b && b.codeTries >= 10, 'new codes do not reset the wrong tries', b && b.codeTries);
await MG.unlockStart('pm.sam@grayco-cs.com', { send: (to, c) => codes.push(c) });
r = await MG.unlockFinish('pm.sam@grayco-cs.com', codes[codes.length - 1]);
ok(!r.ok, 'after 10 wrong codes even the right code is refused (an Admin unlocks it)', r);
MG._reset(); await MG.unblock(MG.bkey('acct', 'pm.sam@grayco-cs.com'), 't'); await MG.block('acct', 'pm.sam@grayco-cs.com', 'test', 'pm');
codes = []; await MG.unlockStart('pm.sam@grayco-cs.com', { send: (to, c) => codes.push(c) }); await MG.unlockFinish('pm.sam@grayco-cs.com', '000000');
r = await MG.unlockFinish('pm.sam@grayco-cs.com', codes[0]); ok(r.ok, 'a person who mistypes once still unlocks with the right code', r);
console.log('3 — public pages: busy use slowed first, blocked only on clear abuse');
MODE = 'nosql'; MG._reset();
const PG = require(path.join(build, 'netlify/functions/_lib/pubguard.js'));
let T = Date.parse('2026-12-14T15:00:00Z'); MG.D.now = () => T;
const inner = async () => ({ statusCode: 200, body: '{"ok":true}' });
const up = PG.wrap('sub-photos', inner, { preset: 'upload' });
const ev = ip => ({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': ip, 'user-agent': 'phone', 'content-type': 'application/json' }, body: JSON.stringify({ action: 'upload', name: 'p.jpg', data: 'x' }) });
let sc = { 200: 0, 429: 0 }, blocked = false;
for (let i = 0; i < 900; i++) { T += 3000; const r = await up(ev('10.0.0.7')); sc[r.statusCode] = (sc[r.statusCode] || 0) + 1; if (/blocked/.test(r.body)) blocked = true; }
ok(!blocked && !(await MG.isBlocked('ip', '10.0.0.7')), 'a sub uploading 900 photos from one phone in 45 minutes is never blocked', sc);
ok(sc[429] > 0, 'over the hourly limit it is slowed (429 + wait), not blocked', sc);
const fm = PG.wrap('lead-intake', inner, { preset: 'form' });
let slowed = 0, blk = false;
for (let i = 0; i < 400; i++) { T += 1000; const r = await fm(ev('10.0.0.8')); if (r.statusCode === 429 && !/blocked/.test(r.body)) slowed++; if (/blocked/.test(r.body)) { blk = true; break; } }
ok(slowed > 0 && !blk, 'a form over its hourly limit (400 in ~7 min) is slowed first, not blocked', { slowed, blk });
for (let i = 0; i < 800 && !blk; i++) { T += 200; const r = await fm(ev('10.0.0.8')); if (/blocked/.test(r.body)) blk = true; }
ok(blk && !!(await MG.isBlocked('ip', '10.0.0.8')), 'clear abuse (several times the hourly limit) blocks until an Admin reviews');
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
