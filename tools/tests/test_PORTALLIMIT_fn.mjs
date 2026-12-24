// test_PORTALLIMIT_fn.mjs [repo] — patch PORTALLIMIT (12/24): the tries on the portal sign-ins are counted first and by the database, so 300 guesses
// at the same moment from 300 places get 5 looks in all (on the code before this patch all 300 were looked at). Made-up people, nothing leaves here.
//   A job address + last 4 digits    B guessing first names (patch STARTLIMIT)    C guessing the 6-digit code / asking for codes    D honest customers: nothing changes
//   E a password set, or a person put on the team, after a job-address sign-in → a notice in the CRM for the PM and the office
import { say, ok, R, tick, T, MAIL, TEXT, kv, tk, world, PA, acc, view, pw, lastCode } from './portalsec_world.mjs';
import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url), AD = require(path.resolve(process.argv[2] || '.') + '/netlify/functions/_lib/addrsign.js');
let looked = 0; const p4 = AD.phoneByLast4; AD.phoneByLast4 = (...a) => { looked++; return p4(...a); };
const ip = i => ({ ip: '198.51.' + (i >> 8) + '.' + (i & 255) }), many = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
const ad = (address, last4, h, app) => acc({ action: 'addr-signin', address, last4, app }, h);
const place = () => { world(); PA._addr.reset(); kv('projects', T.gc_kv.find(r => r.key === 'projects').value.map((p, i) => ({ ...p, address: (i + 1) + '0 Sample St, Memphis' }))); MAIL.length = TEXT.length = looked = 0; };
const bells = () => { const v = ((T.gc_lead_inbox_kv || []).find(x => x.key === 'gc_staff_bell') || {}).value; return [].concat(typeof v === 'string' ? JSON.parse(v) : v || []); };
try {
  say('A. job address + last 4 digits');
  place(); { const r = await many(300, i => ad('10 Sample St', String(1000 + i), ip(i)));
    ok('A1 300 guesses at once from 300 places: at most 5 looked at, nobody in', looked <= 5 && !r.some(x => x.d.session), { looked, in: r.filter(x => x.d.session).length });
    const st = r.map(x => x.st); ok('A2 …the rest: "too many tries … ask for a code"', st.filter(x => x === 401).length <= 5 && st.filter(x => x === 429).length >= 295, { 401: st.filter(x => x === 401).length, 429: st.filter(x => x === 429).length });
    looked = 0; ok('A3 …then even the right digits wait', !(await ad('10 Sample St', '0142', ip(301))).d.session && looked === 0);
    await acc({ action: 'addr-code-start', address: '10 Sample St' }); const c = lastCode('pat@example.com'), v = await acc({ action: 'addr-code-verify', address: '10 Sample St', code: c });
    ok('A4 …the real customer still gets in: a code, their own link, "Forgot password"', !!v.d.session && (await view('P1', '', tk('L0'))).d.ok && await acc({ action: 'signin-start', who: 'pat@example.com' }).then(() => acc({ action: 'signin-verify', who: 'pat@example.com', code: lastCode('pat@example.com') })).then(x => !!x.d.session));
    ok('A5 …another job\'s address is not affected', !!(await ad('70 Sample St', '0160', ip(302))).d.session);
    tick(31 * 60e3); ok('A6 …after half an hour the address works again', !!(await ad('10 Sample St', '0142', ip(303))).d.session); }

  say('B. guessing first names on a login with no password of its own');
  world(); { const r = await many(300, i => pw('pat@example.com', 'name' + String.fromCharCode(97 + i % 26) + i, ip(i))); ok('B1 300 wrong names at once, then the right one: refused', !r.some(x => x.d.session) && !(await pw('pat@example.com', 'pat', ip(301))).d.session);
    ok('B2 …the same words as any wrong password, never "locked"', new Set(r.map(x => x.st + x.d.error)).size === 1 && r[0].st === 401, r[0].d);
    ok('B3 …the link and "Forgot password" work', (await view('P1', '', tk('L0'))).d.ok && await acc({ action: 'signin-start', who: 'pat@example.com' }).then(() => acc({ action: 'signin-verify', who: 'pat@example.com', code: lastCode('pat@example.com') })).then(x => !!x.d.session)); }

  say('C. the 6-digit code');
  world(); { await acc({ action: 'signin-start', who: 'pat@example.com' }); const code = lastCode('pat@example.com'); await many(300, i => acc({ action: 'signin-verify', who: 'pat@example.com', code: code === '999999' ? '000000' : '999999' }, ip(i)));
    ok('C1 300 guesses at once use up the code after 5', !(await acc({ action: 'signin-verify', who: 'pat@example.com', code }, ip(301))).d.session && T.gc_portal_code[0].tries === 5, T.gc_portal_code[0].tries);
    world(); await many(40, i => acc({ action: 'signin-start', who: 'pat@example.com' }, ip(i))); ok('C2 40 "send me a code" at once: 5 e-mails at most', MAIL.length >= 1 && MAIL.length <= 5, MAIL.length);
    world(); await acc({ action: 'signin-start', who: 'pat@example.com' }); const c2 = lastCode('pat@example.com'), r = await many(10, i => acc({ action: 'signin-verify', who: 'pat@example.com', code: c2 }, ip(i))); ok('C3 the right code ten times at once: one sign-in', r.filter(x => x.d.session).length === 1, r.map(x => x.st)); }

  say('D. honest customers notice nothing');
  place(); { const l = []; for (let i = 0; i < 8; i++) l.push(!!(await ad('10 Sample St', '0142', ip(i))).d.session); ok('D1 the right address + digits, eight times in a row: always in', l.every(Boolean), l);
    await many(4, i => ad('10 Sample St', String(1000 + i), ip(20 + i))); ok('D2 four typing mistakes, then right: in', !!(await ad('10 Sample St', '0142', ip(30))).d.session);
    for (let i = 0; i < 4; i++) await pw('ap@harbor.example', 'wrong' + i, ip(70 + i));
    const p = []; for (let i = 0; i < 8; i++) p.push(!!(await pw('ap@harbor.example', 'Harbor', ip(40 + i))).d.session); ok('D3 the starting password after four wrong ones, eight times in a row: always in', p.every(Boolean), p);
    const a = await pw('901-555-0142', 'Pat', ip(50)); await acc({ action: 'c-password', password: 'Blue-house-77' }, { s: a.d.session }); const n = bells().length; await many(30, i => pw('pat@example.com', 'wrongone' + i, ip(60 + i)));
    ok('D4 a login with its own password: as many wrong tries as they want, then right → in', !!(await pw('pat@example.com', 'Blue-house-77', ip(95))).d.session); ok('D5 a password picked the usual way makes no notice', n === 0, bells()); }

  say('E. a password set after signing in with the job address');
  place(); { const s1 = (await ad('10 Sample St', '0142')).d.session, own = (await pw('pat@example.com', 'pat')).d.session; await acc({ action: 'c-password', password: 'Blue-house-77' }, { s: own });
    const st = await acc({ action: 'c-app' }, { s: s1 }), app = st.d.session || s1, cl = st.d.handoff ? (await acc({ action: 'app-claim', h: st.d.handoff })).d.session : app;
    const m0 = MAIL.length, c = await acc({ action: 'c-password', password: 'Other-house-88' }, { s: cl }), b = bells();
    ok('E1 a notice in the CRM for the job\'s PM and the office, also when it was done from the installed app; no e-mail, no text', c.d.ok && cl !== s1 && b.map(x => x.to).sort().join() === 'olive@grayco-cs.com,pam@grayco-cs.com' && /job address/.test(b[0].title) && /Pat Sample/.test(b[0].title) && /#job=P1$/.test(b[0].link) && MAIL.length === m0 && !TEXT.length, [st.d, c.d, b]);
    ok('E2 …it says how they got in, and never shows the password', /last 4 digits/.test(b[0] && b[0].body) && !JSON.stringify(b).includes('Other-house'), b[0]); }
  place(); { const s1 = (await ad('10 Sample St', '0142')).d.session, m0 = MAIL.length, r = await acc({ action: 'c-team-add', name: 'New Person', email: 'new@example.com' }, { s: s1 }), b = bells();
    ok('E3 no password, but a person added to the customer\'s team instead: the same notice, with who', r.d.ok && b.map(x => x.to).sort().join() === 'olive@grayco-cs.com,pam@grayco-cs.com' && /team changed/.test(b[0].title) && /new@example\.com/.test(b[0].body), [r.st, r.d, b]);
    await acc({ action: 'c-team' }, { s: s1 }); ok('E4 …looking at the team rings nothing', bells().length === 2);
    const own = (await pw('ap@harbor.example', 'Harbor')).d.session; await acc({ action: 'c-password', password: 'Blue-house-77' }, { s: own }); await acc({ action: 'c-team-add', name: 'Second', email: 'second@harbor.example' }, { s: own }); ok('E5 a customer who signed in the usual way: no notice', bells().length === 2, bells()); }
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('PORTALLIMIT ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
