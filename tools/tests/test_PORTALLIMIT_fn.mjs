// test_PORTALLIMIT_fn.mjs [repo] — patch PORTALLIMIT (12/24): the tries on the portal sign-ins are counted first and by the database, so 300 guesses
// at the same moment from 300 places get 5 looks in all (on the code before this patch all 300 were looked at). Made-up people, nothing leaves here.
//   A job address + last 4 digits    B guessing first names (patch STARTLIMIT)    C guessing the 6-digit code / asking for codes    D honest customers: nothing changes
//   E sign-ins from before the address sign-in asked for a code: no password, no team change without one
import { say, ok, R, tick, T, MAIL, TEXT, kv, tk, world, PA, acc, view, pw, lastCode, firstTime } from './portalsec_world.mjs';
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module'; const require = createRequire(import.meta.url), AD = require(path.resolve(process.argv[2] || '.') + '/netlify/functions/_lib/addrsign.js');
const sha = v => crypto.createHash('sha256').update(v).digest('hex'), hm = v => crypto.createHmac('sha256', 'made-up').update(v).digest('hex'); let looked = 0; const p4 = AD.phoneByLast4; AD.phoneByLast4 = (...a) => { looked++; return p4(...a); };
const ip = i => ({ ip: '198.51.' + (i >> 8) + '.' + (i & 255) }), many = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
const ad = (address, last4, h, app) => acc({ action: 'addr-signin', address, last4, app }, h);
const place = () => { world(); PA._addr.reset(); kv('projects', T.gc_kv.find(r => r.key === 'projects').value.map((p, i) => ({ ...p, address: (i + 1) + '0 Sample St, Memphis' }))); MAIL.length = TEXT.length = looked = 0; };
const bells = () => { const v = ((T.gc_lead_inbox_kv || []).find(x => x.key === 'gc_staff_bell') || {}).value; return [].concat(typeof v === 'string' ? JSON.parse(v) : v || []); };
try {
  say('A. job address + last 4 digits');
  place(); { const r = await many(300, i => ad('10 Sample St', String(1000 + i), ip(i)));
    ok('A1 300 guesses at once from 300 places: at most 5 looked at, nobody in', looked <= 5 && !r.some(x => x.d.session), { looked, in: r.filter(x => x.d.session).length });
    /* patch CODEDAY: the 5 that may be looked at read "if it matches", all others "wait an hour" — by the count of tries at this address, never by what is right */
    const kinds = r.reduce((a, x) => { const k = x.st + ' ' + x.d.step + ' ' + (x.d.noMore || 'if'); a[k] = (a[k] || 0) + 1; return a; }, {}); ok('A2 …5 read "if it matches", 295 "wait an hour", and no code goes out', JSON.stringify(Object.entries(kinds).sort()) === JSON.stringify([['200 code hour', 295], ['200 code if', 5]]) && new Set(r.map(x => x.raw)).size === 2 && MAIL.length === 0, [kinds, MAIL.length]);
    looked = 0; await ad('10 Sample St', '0142', ip(301)); ok('A3 …then even the right digits send nothing', MAIL.length === 0);
    await acc({ action: 'addr-code-start', address: '10 Sample St' }); const c = lastCode('pat@example.com'), v = await acc({ action: 'addr-code-verify', address: '10 Sample St', code: c });
    ok('A4 …the real customer still gets in: a code, their own link, "Forgot password"', !!v.d.session && (await view('P1', '', tk('L0'))).d.ok && await acc({ action: 'signin-start', who: 'pat@example.com' }).then(() => acc({ action: 'signin-verify', who: 'pat@example.com', code: lastCode('pat@example.com') })).then(x => !!x.d.session));
    MAIL.length = 0; await ad('40 Sample St', '0150', ip(302)); ok('A5 …another job\'s address is not affected', MAIL.length === 1);
    tick(31 * 60e3); MAIL.length = 0; await ad('10 Sample St', '0142', ip(303)); ok('A6 …after half an hour the address works again', MAIL.length === 1); }

  { place(); const w = [], z = []; for (let i = 0; i < 7; i++) w.push((await ad('10 Sample St', '0142', ip(i))).raw); place(); for (let i = 0; i < 7; i++) z.push((await ad('990 Sample St', '0142', ip(i))).raw); ok('A2b …the right address and digits get word for word the answers of a wrong one, try by try', w.join() === z.join(), [w, z]); }
  place(); { await ad('10 Sample St', '0142'); looked = 0; const r = await many(60, i => acc({ action: 'addr-code-verify', address: '10 Sample St', last4: String(2000 + i), code: '123456' }, ip(i)));
    ok('A7 60 guesses of the digits at the code step from 60 places: at most 10 looked at, one answer', looked <= 10 && !r.some(x => x.d.session) && new Set(r.map(x => x.st + x.raw)).size === 1, { looked, a: r[0].d });
    place(); const t = async l => { const a = performance.now(); await acc({ action: 'addr-code-verify', address: '10 Sample St', last4: l, code: '123456' }); return performance.now() - a; }; const [a, b] = [await t('0142'), await t('9999')]; ok('A8 …right and wrong digits take the same time there', a > 2100 && b > 2100 && Math.abs(a - b) < 400, [a, b]); }

  say('B. guessing first names on a login with no password of its own');
  world(); { const r = await many(300, i => pw('pat@example.com', 'n' + String.fromCharCode(97 + i % 26) + i, ip(i))); ok('B1 300 wrong names at once open nothing and send nothing', !r.some(x => x.d.session) && MAIL.length === 0, MAIL.length);
    const y = await pw('pat@example.com', 'pat', ip(301)); ok('B1b …then the right one (no limit on tries, owner 11/13): one code, to the job only, and still no session', !y.d.session && MAIL.length === 1 && [].concat(MAIL[0].to).join() === 'pat@example.com', MAIL.length);
    ok('B2 …always the same answer, never "locked"', new Set(r.map(x => x.st + x.d.error)).size === 1, r[0].d);
    ok('B3 …the link and "Forgot password" work', (await view('P1', '', tk('L0'))).d.ok && await acc({ action: 'signin-start', who: 'pat@example.com' }).then(() => acc({ action: 'signin-verify', who: 'pat@example.com', code: lastCode('pat@example.com') })).then(x => !!x.d.session)); }

  say('C. the 6-digit code');
  world(); { await acc({ action: 'signin-start', who: 'pat@example.com' }); const code = lastCode('pat@example.com'); await many(300, i => acc({ action: 'signin-verify', who: 'pat@example.com', code: code === '999999' ? '000000' : '999999' }, ip(i)));
    ok('C1 300 guesses at once use up the code after 5', !(await acc({ action: 'signin-verify', who: 'pat@example.com', code }, ip(301))).d.session && T.gc_portal_code[0].tries === 5, T.gc_portal_code[0].tries);
    world(); await many(40, i => acc({ action: 'signin-start', who: 'pat@example.com' }, ip(i))); ok('C2 40 "send me a code" at once: 5 e-mails at most', MAIL.length >= 1 && MAIL.length <= 5, MAIL.length);
    world(); await acc({ action: 'signin-start', who: 'pat@example.com' }); const c2 = lastCode('pat@example.com'), r = await many(10, i => acc({ action: 'signin-verify', who: 'pat@example.com', code: c2 }, ip(i))); ok('C3 the right code ten times at once: one sign-in', r.filter(x => x.d.session).length === 1, r.map(x => x.st)); }

  say('D. honest customers notice nothing');
  place(); { await many(4, i => ad('10 Sample St', String(1000 + i), ip(20 + i))); await ad('10 Sample St', '0142', ip(30)); const c = lastCode('pat@example.com');
    ok('D2 four typing mistakes in the address sign-in, then right: the code comes and opens the job', !!(await acc({ action: 'addr-code-verify', address: '10 Sample St', last4: '0142', code: c }, ip(31))).d.session);
    for (let i = 0; i < 4; i++) await pw('ap@harbor.example', 'wrong' + i, ip(70 + i));
await pw('ap@harbor.example', 'Harbor', ip(40)); ok('D3 the starting password after four wrong ones: the code goes out', MAIL.some(m => [].concat(m.to).includes('ap@harbor.example')));
    await firstTime('901-555-0142', 'Pat', 'Blue-house-77', 'pat@example.com'); const n = bells().filter(b => /job address/.test(b.title)).length; await many(30, i => pw('pat@example.com', 'wrongone' + i, ip(60 + i)));
    ok('D4 a login with its own password: as many wrong tries as they want, then right → in', !!(await pw('pat@example.com', 'Blue-house-77', ip(95))).d.session); ok('D5 a password picked the usual way makes no job-address notice', n === 0, bells()); }

  say('E. sign-ins from before the code (address + last 4 only): they stay signed in, but change no password and no team');
  for (const [k, age] of [['marked', 0], ['only in the address log', 1]]) { place(); const own = await firstTime('pat@example.com', 'pat', 'Blue-house-77'), tok = tk('Z' + age), id = sha(tok), at = new Date().toISOString();
    T.gc_portal_session.push({ id, kind: 'customer', ident: hm('p:9015550142'), links: [tk('L0')], created_at: at, expires_at: '2027-12-01T00:00:00Z', revoked: false });
    if (!age) T.gc_portal_lock.push({ id: 'av:' + id, fails: 1, updated_at: at }); else T.gc_lead_inbox_kv = [...(T.gc_lead_inbox_kv || []).filter(x => x.key !== 'gc_portal_addr_log'), { key: 'gc_portal_addr_log', value: [{ at, ok: true, how: 'last4' }] }];
    const app = (await acc({ action: 'c-app' }, { s: tok })).d; const h0 = T.gc_portal_login.map(x => x.pw_hash).join();
    const tries = [await acc({ action: 'c-password', password: 'Other-house-88' }, { s: tok }), await acc({ action: 'c-team-add', name: 'New', email: 'new@example.com' }, { s: tok })].concat(age ? [] : [await acc({ action: 'c-password', password: 'Other-house-88' }, { s: app.session }), await acc({ action: 'c-team-add', name: 'New', email: 'new@example.com' }, { s: (await acc({ action: 'app-claim', h: app.handoff })).d.session })]);
    ok('E1 ' + k + ': password and team changes → "sign in with a code first", nothing saved', tries.every(x => x.st === 403 && x.d.needCode) && h0 === T.gc_portal_login.map(x => x.pw_hash).join() && !(T.sp_rows || []).length, tries.map(x => [x.st, x.d]));
    ok('E2 …the job still opens and the team can be looked at', (await view('P1', tok)).d.ok && (await acc({ action: 'c-team' }, { s: tok })).d.ok); }
  { const own = await firstTime('ap@harbor.example', 'Harbor', 'Blue-house-77'), r = await acc({ action: 'c-team-add', name: 'Second', email: 'second@harbor.example' }, { s: own.s }), p = await acc({ action: 'c-password', password: 'Green-house-99' }, { s: own.s }); ok('E3 signed in with a code or their own password: both work as before', r.d.ok && p.d.ok, [r.d, p.d]); }
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('PORTALLIMIT ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
