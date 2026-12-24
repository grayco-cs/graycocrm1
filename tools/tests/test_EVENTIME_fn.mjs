// test_EVENTIME_fn.mjs [repo] — patch EVENTIME (12/24): every public page that sends a code or a link must take the same time for somebody on file and for
// a stranger; the words were the same, the seconds were not. The real handlers; the made-up database answers in 80 ms a call and the mail in 200 ms.
import path from 'path'; import { createRequire } from 'module'; import { performance as pf } from 'perf_hooks';
import { HITS, say, ok, R, tick, T, MAIL, world, acc, pw, kv } from './portalsec_world.mjs';
const ROOT = path.resolve(process.argv[2] || '.'), require = createRequire(import.meta.url), F = ROOT + '/netlify/functions/', LAG = 80, pause = ms => new Promise(r => real(r, ms)), real = globalThis.setTimeout; HITS.on = true;
const base = globalThis.fetch; let on = false, sent = 0;
globalThis.fetch = async (u, o) => { const h = String(u && u.url || u);
  if (on && /db\.test/.test(h)) await pause(LAG);
  if (/admin\/generate_link/.test(h)) { const known = /@known\.example/.test(String(o.body)); return new Response(JSON.stringify(known ? { action_link: 'https://db.test/auth/v1/verify?token=x', hashed_token: 'abc' } : { error: 'no' }), { status: known ? 200 : 404 }); }
  if (/api\.resend\.com/.test(h)) { sent++; if (on) await pause(200); } return base(u, o); };
const call = (f, body) => require(F + f).handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', 'x-nf-client-connection-ip': '203.0.113.' + (1 + (Math.random() * 250 | 0)) }, body: JSON.stringify(body) }).then(r => ({ st: r.statusCode, d: JSON.parse(r.body) }));
const setup = () => { world(); kv('projects', T.gc_kv.find(r => r.key === 'projects').value.map((p, i) => ({ ...p, address: (i + 1) + '0 Sample St, Memphis' })));
  kv('subs', [{ id: 'SX1', name: 'Demo Sub Co', email: 'sub@known.example', trade: 'Drywall', isSub: true }]); T.gc_staff.push({ id: 's9', email: 'pm@known.example', name: 'Demo Pm', role: 'staff', active: true });
  const u = (id, email, x) => ({ collection: 'users', id, email, data: { id, email, name: 'Demo ' + id, company: 'Demo ' + id, ...x } });
  T.sp_rows = [u('u1', 'sub@known.example', { approved: true, authUserId: 'a1' }), u('u2', 'waits@known.example', { approved: false, authUserId: 'a2', emailUnverified: true, emailVerify: { hash: 'x', exp: new Date(Date.now() + 864e5).toISOString() } })]; };
const WAYS = [
  ['portal "Forgot password", a customer', () => acc({ action: 'signin-start', who: 'pat@example.com' }), () => acc({ action: 'signin-start', who: 'nobody@example.com' })],
  ['portal "Forgot password", a sub', () => acc({ action: 'signin-start', who: 'sub@known.example' }), () => acc({ action: 'signin-start', who: 'nobody@example.com' })],
  ['portal, first word', () => pw('pat@example.com', 'pat'), () => pw('nobody@example.com', 'pat')],
  ['portal, address + 4 digits', () => acc({ action: 'addr-signin', address: '10 Sample St', last4: '0142' }), () => acc({ action: 'addr-signin', address: '990 Sample St', last4: '0142' })],
  ['portal, code to the job address', () => acc({ action: 'addr-code-start', address: '10 Sample St' }), () => acc({ action: 'addr-code-start', address: '990 Sample St' })],
  ['bid site, reset the password', () => call('subportal.js', { action: 'reset-password', email: 'sub@known.example' }), () => call('subportal.js', { action: 'reset-password', email: 'nobody@example.com' })],
  ['bid site, resend the sign-up link', () => call('subportal.js', { action: 'signup-resend', email: 'waits@known.example' }), () => call('subportal.js', { action: 'signup-resend', email: 'nobody@example.com' })],
  ['CRM "Forgot password"', () => call('password-reset.js', { email: 'pm@known.example' }), () => call('password-reset.js', { email: 'nobody@example.com' })]];
try { for (const [n, known, none] of WAYS) { setup(); on = true; const run = async f => { const t = pf.now(), r = await f(); return [Math.round(pf.now() - t), r]; };
    await run(none);   /* warm: the first call of all reads lists that are then kept a while */
    sent = 0; const b = await run(none), s2 = sent; tick(120e3); await run(none); sent = 0; const a = await run(known), s1 = sent; on = false; tick(3600e3);
    ok(n + ': the same words and the same time (' + a[0] + ' / ' + b[0] + ' ms); only the one on file is sent something', Math.abs(a[0] - b[0]) < 250 && JSON.stringify(a[1].d) === JSON.stringify(b[1].d) && a[1].st === b[1].st && s1 > 0 && s2 === 0, [a[1], b[1], s1, s2]); }
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('EVENTIME ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
