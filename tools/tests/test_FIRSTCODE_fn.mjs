// test_FIRSTCODE_fn.mjs [repo] — patch FIRSTCODE (12/24): a stranger who knows a customer's e-mail (or mobile) and first name could sign in before
// the customer, pick the password, see the job and sign its papers. The REAL portal-access.js / portal.js, an in-memory database with real
// unique keys, made-up people only; data-entry mode ON and 11:40 PM Central for the whole run (a code must go out anyway).
//   A the stranger's exact steps (fail on the code before this patch)      B the real customer      C a company      D a couple, two e-mails
//   E an apartment customer with several jobs   F tries: many at the same moment   G same answers   H nobody reachable   I notice + admin list
import crypto from 'crypto'; import { RD, say, ok, R, tick, T, MAIL, TEXT, kv, tk, world, PA, PO, call, acc, view, pw, codeOf, lastCode, verify, firstTime } from './portalsec_world.mjs';
try {
  world();
  await fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: ['pat@example.com'], subject: 'Your invoice', html: 'x' }) }); ok('A0 (control) data-entry mode is really on: an ordinary customer e-mail does not go', MAIL.length === 0, MAIL.length);
  say('A. the stranger: e-mail (or mobile) + first name');
  for (const [who, word, pid, to] of [['pat@example.com', 'pat', 'P1', 'pat@example.com'], ['901-555-0142', 'Pat', 'P1', 'pat@example.com'], ['ap@harbor.example', 'harbor', 'P2', 'ap@harbor.example']]) {
    world(); const a = await pw(who, word), s = a.d.session, c = await acc({ action: 'c-password', password: 'Stranger-Pass-9' }, { s }), v = await view(pid, s), j = await acc({ action: 'c-jobs' }, { s });
    ok('A1 ' + who + ' + "' + word + '": no session, no password chosen, no job', !s && !c.d.ok && !v.d.ok && !j.d.ok && !(T.gc_portal_login || []).length, [a.d, c.st, v.st, j.st]);
    ok('A2 …the code went only to the address on the job, at night and in data-entry mode', MAIL.length === 1 && [].concat(MAIL[0].to).join() === to && /^\d{6}$/.test(codeOf(MAIL[0]) || '') && !JSON.stringify(a.d).includes(codeOf(MAIL[0])), MAIL.map(m => [m.to, m.subject]));
    const w = await verify(who, '000000'); ok('A3 …a guessed code opens nothing', !w.d.ok && !w.d.session, w.d);
  }
  world(); await pw('pat@example.com', 'pat'); const code0 = lastCode('pat@example.com');
  const wrongWho = await verify('stranger@example.com', code0), other = await verify('ap@harbor.example', code0); ok('A4 a code for one account does not open another', !wrongWho.d.ok && !other.d.ok);
  { const tokS = 'z'.repeat(43); (T.gc_portal_session = T.gc_portal_session || []).push({ id: crypto.createHash('sha256').update(tokS).digest('hex'), kind: 'pwchange', ident: crypto.createHmac('sha256', 'made-up').update('e:pat@example.com').digest('hex'), links: [tk('L0')], created_at: new Date().toISOString(), expires_at: '2027-12-01T00:00:00Z', revoked: false });
    const r = await acc({ action: 'c-password', password: 'Stranger-Pass-9' }, { s: tokS }); ok('A5 a half-finished sign-in from before this change (no code) cannot pick a password any more', !r.d.ok && !(T.gc_portal_login || []).length, r.d); }

  say('B. the real customer');
  world(); { const a = await pw('Pat@Example.com ', 'PAT'); ok('B1 the answer asks for the code', a.st === 200 && a.d.step === 'code' && !a.d.session && /6-digit code/.test(a.d.error), a.d);
    const code = lastCode('pat@example.com'), v = await verify('pat@example.com', code); ok('B2 the code → "set your own password" and nothing else yet', v.d.ok && v.d.mustChange === true && !(await view('P1', v.d.session)).d.ok && (await acc({ action: 'whoami' }, { s: v.d.session })).d.mustChangePassword === true, v.d);
    ok('B3 the same code a second time → refused', !(await verify('pat@example.com', code)).d.ok);
    ok('B4 the first name is not taken as the new password', (await acc({ action: 'c-password', password: 'Pat!!!!!' }, { s: v.d.session })).st === 400);
    const c = await acc({ action: 'c-password', password: 'Blue-house-77' }, { s: v.d.session }); ok('B5 own password saved → the job opens on the same phone', c.d.ok && (await view('P1', v.d.session)).d.ok, c.d);
    const n = MAIL.length, again = await pw('pat@example.com', 'Pat'); ok('B6 once only: the first name sends no code any more', !again.d.session && MAIL.length === n, again.d);
    const own = await pw('901-555-0142', 'Blue-house-77'); ok('B7 own password: straight in, by e-mail or mobile, no code', own.d.ok && own.d.session && own.d.mustChange === false && MAIL.length === n, own.d);
    const app = await acc({ action: 'c-app' }, { s: own.d.session });
    ok('B8 the other device is signed in', (await view('P1', own.d.session)).d.ok && app.d.ok);
    await acc({ action: 'c-password', password: 'Green-house-88' }, { s: v.d.session });
    const cl = await acc({ action: 'app-claim', h: app.d.handoff });
    ok('B9 a new password ends every other session of that login (browser, app, app hand-over), not this one', !(await view('P1', own.d.session)).d.ok && !(await view('P1', app.d.session)).d.ok && !cl.d.ok && (await view('P1', v.d.session)).d.ok, cl.d);
    ok('B10 the link from the welcome message: no code, as before', (await view('P1', '', tk('L0'))).d.ok);
    const reset = await acc({ action: 's-login', op: 'reset', projectId: 'P1' }, { staff: 'good-admin' }); ok('B11 staff reset the password → every session of that login ends; the starter asks for a code again', reset.d.ok && !(await view('P1', v.d.session)).d.ok && !(await pw('pat@example.com', 'Green-house-88')).d.session && (await pw('pat@example.com', 'pat')).d.step === 'code' && MAIL.length === n + 1, [reset.d.error, MAIL.length, n]); }
  world(); { await pw('pat@example.com', 'pat'); tick(10 * 60e3 + 1000); ok('B12 the code runs out after 10 minutes', !(await verify('pat@example.com', lastCode('pat@example.com'))).d.ok); 
    await acc({ action: 'signin-start', who: 'pat@example.com' }); const f = await acc({ action: 'signin-verify', who: 'pat@example.com', code: lastCode('pat@example.com') }); ok('B13 "Forgot password" works as before: e-mailed code → in', f.d.ok && f.d.session && (await view('P1', f.d.session)).d.ok, f.d); }

  say('C–E. a company, a couple, an apartment customer');
  world(); { const r = await firstTime('ap@harbor.example', 'Harbor', 'Dock-side-55'); ok('C1 company: first word → code → own password → the job', r.c.d.ok && (await view('P2', r.s)).d.ok, r.v.d); }
  world(); { const lee = await firstTime('lee@example.com', 'lee', 'Lees-pass-11'); ok('D1 couple: the first one is in with their own e-mail', lee.c.d.ok && (await view('P3', lee.s)).d.ok, lee.v.d);
    const sam = await firstTime('sam@example.com', 'lee', 'Sams-pass-22'); ok('D2 the second e-mail gets its own code and its own password', sam.c.d.ok && (await view('P3', sam.s)).d.ok && [].concat(MAIL[MAIL.length - 1].to).join() === 'sam@example.com', [sam.v.d, MAIL.map(m => m.to)]);
    ok('D3 …and the first one noticed nothing: still signed in, same password', (await view('P3', lee.s)).d.ok && !!(await pw('lee@example.com', 'Lees-pass-11')).d.session && !!(await pw('sam@example.com', 'Sams-pass-22')).d.session); }
  world(); { const same = 'scrypt$' + 'a'.repeat(32) + '$' + 'b'.repeat(64); T.gc_portal_login = ['e:lee@example.com', 'e:sam@example.com'].map(login => ({ login, pw_hash: same, changed: true, created_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-01T12:00:00Z' }));
    await acc({ action: 'signin-start', who: 'lee@example.com' }); const f = await acc({ action: 'signin-verify', who: 'lee@example.com', code: lastCode('lee@example.com') }); await acc({ action: 'c-password', password: 'Taken-back-33' }, { s: f.d.session });
    ok('D4 a password a stranger once set for both e-mails is replaced on both', T.gc_portal_login.every(x => x.pw_hash !== same), T.gc_portal_login.map(x => x.login)); }
  world(); { const o = await firstTime('office@oak.example', 'oak', 'Oak-pass-444'), jobs = await acc({ action: 'c-jobs' }, { s: o.s }); ok('E1 apartment customer: one code, all three jobs', o.c.d.ok && MAIL.length === 1 && ['A1', 'A2', 'A3'].every(p => jobs.raw.includes(p)) && !/"P1"/.test(jobs.raw), jobs.d); 
    ok('E2 …the mobile on the job signs in with the same password', !!(await pw('901-555-0150', 'Oak-pass-444')).d.session); }

  say('F. many tries at the same moment');
  world(); { const names = ['james', 'mary', 'john', 'linda', 'robert', 'susan', 'david', 'karen', 'mike', 'lisa', 'paul', 'anna']; await Promise.all(names.map(n => pw('pat@example.com', n))); const r = await pw('pat@example.com', 'pat');
    ok('F1 no limit on tries (owner 11/13): after 12 wrong first names at once the right one still sends the code, and only to the job', !r.d.session && r.d.step === 'code' && MAIL.length === 1 && [].concat(MAIL[0].to).join() === 'pat@example.com', MAIL.length);
    ok('F2 …none of the 13 tries gave a session or a password', !(T.gc_portal_login || []).length && !/session/.test(JSON.stringify(r.d)));
    for (let i = 0; i < 9; i++) await pw('pat@example.com', 'pat'); ok('F3 …asked for again and again: 5 codes an hour at most', MAIL.length >= 2 && MAIL.length <= 5, MAIL.length);
    ok('F4 …the real customer\'s link still opens', (await view('P1', '', tk('L0'))).d.ok); }
  world(); { await Promise.all(Array.from({ length: 30 }, () => pw('pat@example.com', 'pat'))); ok('F5 30 right ones at the same moment → 5 codes at most', MAIL.length >= 1 && MAIL.length <= 5, MAIL.length); }
  world(); { await Promise.all(Array.from({ length: 30 }, () => acc({ action: 'signin-start', who: 'pat@example.com' }))); ok('F6 "Forgot password" 30 times at the same moment → 5 codes at most', MAIL.length >= 1 && MAIL.length <= 5, MAIL.length); }
  world(); { await pw('pat@example.com', 'pat'); const good = lastCode('pat@example.com'), bad = Array.from({ length: 40 }, (_, i) => String((+good + 1 + i) % 1e6).padStart(6, '0')); await Promise.all(bad.map(c => verify('pat@example.com', c)));
    const row = T.gc_portal_code[0]; ok('F7 40 wrong codes at the same moment: exactly 5 are looked at, then the code is dead', row.tries === 5 && !(await verify('pat@example.com', good)).d.ok, row.tries); }

  say('G. the answers tell nothing'); 
  world(); { const A = async (w, p) => { const t0 = RD.now(), r = await pw(w, p); return { a: JSON.stringify([r.st, r.d]), ms: RD.now() - t0 }; };
    const right = await A('pat@example.com', 'pat'), wrong = await A('pat@example.com', 'zoe'), none = await A('nobody@example.com', 'pat'); await firstTime('ap@harbor.example', 'harbor', 'Dock-side-55'); const has = await A('ap@harbor.example', 'harbor');
    ok('G1 right name, wrong name, unknown e-mail, a customer with a password: the same answer', new Set([right.a, wrong.a, none.a, has.a]).size === 1, [right.a, wrong.a, none.a, has.a]);
    ok('G2 …in about the same time', Math.max(right.ms, wrong.ms, none.ms, has.ms) - Math.min(right.ms, wrong.ms, none.ms, has.ms) < 600, [right.ms, wrong.ms, none.ms, has.ms]);
    const o1 = await A('ap@harbor.example', 'Dock-side-99'), o2 = await A('nobody@example.com', 'Dock-side-99'); ok('G3 a mistyped own password: "don\'t match", as before, known or not', o1.a === o2.a && /^\[401/.test(o1.a) && /don't match/.test(o1.a), o1.a); }

  say('H. nobody reachable'); 
  world(); { const a = await pw('901-555-0160', 'quinn'); ok('H1 a mobile only, no texting: the same answer, nothing sent out, the office is told someone waits', a.d.step === 'code' && !a.d.session && !MAIL.length && !TEXT.length && JSON.stringify(T.gc_kv).includes('waiting for a portal code'), a.d); 
    ok('H2 …the words say what to do then', /open the link we sent you/i.test(a.d.help) && /901-585-0944/.test(a.d.help), a.d);
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACmadeup', TWILIO_AUTH_TOKEN: 'made-up', TWILIO_FROM: '+19015550100' }); await pw('901-555-0160', 'quinn'); const code = (/(\d{6})/.exec(decodeURIComponent(TEXT.join().replace(/\+/g, ' ').replace(/.*Body=/, ''))) || [])[1];
    ok('H3 with texting on, the code is texted to the mobile on the job — at night, in data-entry mode', TEXT.length === 1 && /9015550160/.test(TEXT[0]) && !!code && (await verify('901-555-0160', code)).d.mustChange === true, TEXT);
    ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'].forEach(k => delete process.env[k]); }

  say('I. the notice and the list'); 
  world(); { T.gc_portal_login = [{ login: 'e:lee@example.com', pw_hash: 'scrypt$x$y', changed: true, created_at: '2026-12-10T15:00:00Z', updated_at: '2026-12-10T15:00:00Z' }, { login: 'e:office@oak.example', pw_hash: 'scrypt$x$z', changed: true, created_at: '2026-12-11T15:00:00Z', updated_at: '2026-12-11T15:00:00Z' }];
    T.gc_portal_code = [{ id: 'C0', purpose: 'signin', ident: crypto.createHmac('sha256', 'made-up').update('e:office@oak.example').digest('hex'), code_hash: 'x', created_at: '2026-12-11T14:55:00Z', used_at: '2026-12-11T14:56:00Z', expires_at: '2026-12-11T15:05:00Z', tries: 1 }];
    const r = await firstTime('pat@example.com', 'pat', 'Blue-house-77'); const n = MAIL.length, bell = ((T.gc_lead_inbox_kv || []).find(x => x.key === 'gc_staff_bell') || {}).value, B = [].concat(typeof bell === 'string' ? JSON.parse(bell) : bell || []);
    ok('I1 the first set-up → an in-app notice to the job\'s PM and the office, no e-mail, no text', r.c.d.ok && B.map(x => x.to).sort().join() === 'olive@grayco-cs.com,pam@grayco-cs.com' && /Pat Sample/.test(B[0].title + B[0].body) && n === 1 && !TEXT.length, B);
    await acc({ action: 'c-password', password: 'Green-house-88' }, { s: r.s }); const b2 = JSON.stringify((T.gc_lead_inbox_kv.find(x => x.key === 'gc_staff_bell') || {}).value); ok('I2 a later change makes no second notice', b2 === JSON.stringify(bell));
    const before = JSON.stringify(T.gc_portal_login), l = await acc({ action: 's-first-logins' }, { staff: 'good-admin' }), row = x => (l.d.rows || []).find(y => y.logins.includes(x)) || {};
    ok('I3 admins see the logins set up with only the starter password, with customer, job and date', row('lee@example.com').how === 'starter' && row('lee@example.com').customer === 'Lee Couple' && row('lee@example.com').at === '2026-12-10T15:00:00Z', l.d);
    ok('I4 …a login set up after a code says so, old or new', row('office@oak.example').how === 'code' && row('pat@example.com').how === 'code', l.d.rows);
    ok('I5 read only, no password data in it, admins only', before === JSON.stringify(T.gc_portal_login) && !/scrypt|pw_hash/.test(l.raw) && (await acc({ action: 's-first-logins' }, { staff: 'good-pm' })).st === 403); }

  say('J. "Sign in with your job address" (commit 2): address + last 4 digits, then the same code');
  { const ad = (address, last4, h) => acc({ action: 'addr-signin', address, last4 }, h), av = (address, last4, code) => acc({ action: 'addr-code-verify', address, last4, code });
    world(); const a = await ad('P1 Sample St', '0142').then(() => ad('1 Sample St', '0142')); kv('projects', T.gc_kv.find(r => r.key === 'projects').value.map((p, i) => ({ ...p, address: (i + 1) + '0 Sample St, Memphis' }))); PA._t && PA._t._reset(); MAIL.length = 0;
    const s1 = await ad('10 Sample Street', '0142'), code = lastCode('pat@example.com');
    ok('J1 a stranger with the address and the mobile number: no session', a.st < 500 && s1.d.step === 'code' && !s1.d.session && !T.gc_portal_session.length, s1.d);
    ok('J2 …the code goes to the e-mail on the job (no texting yet), at night, in data-entry mode', MAIL.length === 1 && [].concat(MAIL[0].to).join() === 'pat@example.com' && !!code, MAIL.map(m => m.to));
    ok('J3 …a guessed code, or the right code with another job\'s address → nothing', !(await av('10 Sample St', '0142', '000000')).d.session && !(await av('70 Sample St', '0160', code)).d.session);
    const v = await av('10 Sample St', '0142', code), row = T.gc_portal_session[0]; ok('J4 the customer types it → the job opens, only theirs, and this device stays signed in for a year', !!v.d.session && (await view('P1', v.d.session)).d.ok && !(await view('P2', v.d.session)).d.ok && Date.parse(row.expires_at) - Date.now() > 364 * 864e5, v.d);
    ok('J5 the code works once', !(await av('10 Sample St', '0142', code)).d.session);
    const A = async (x, y) => { const t0 = RD.now(), r = await ad(x, y); return { a: JSON.stringify([r.st, r.d]), ms: RD.now() - t0 }; }; T.gc_portal_lock = []; T.gc_portal_code = [];
    const l = [await A('10 Sample St', '0142'), await A('10 Sample St', '9999'), await A('999 Nowhere Rd', '0142'), await A('20 Sample St', '0142')]; ok('J6 right, wrong digits, unknown address, another job: the same answer in about the same time', new Set(l.map(x => x.a)).size === 1 && Math.max(...l.map(x => x.ms)) - Math.min(...l.map(x => x.ms)) < 600, l);
    T.gc_portal_lock = []; T.gc_portal_code = []; MAIL.length = 0; await Promise.all(Array.from({ length: 12 }, (_, i) => ad('10 Sample St', String(1000 + i)))); await ad('10 Sample St', '0142'); ok('J7 12 guesses at once: after 5 the right digits send nothing', MAIL.length === 0, MAIL.length);
    ok('J8 …the personal link still opens', (await view('P1', '', tk('L0'))).d.ok);
    T.gc_portal_lock = []; T.gc_portal_code = []; await Promise.all(Array.from({ length: 20 }, () => acc({ action: 'addr-code-start', address: '10 Sample St' }))); ok('J9 "Send me a code instead", 20 at once → 5 at most', MAIL.length >= 1 && MAIL.length <= 5, MAIL.length);
    T.gc_portal_lock = []; T.gc_portal_code = []; MAIL.length = 0; T.gc_portal.find(x => x.project_id === 'P1').revoked = true; const off1 = await ad('10 Sample St', '0142'); ok('J10 link turned off by staff → no code, the same answer', MAIL.length === 0 && off1.d.step === 'code', off1.d);
    const q = await ad('70 Sample St', '0160'); ok('J11 nobody reachable: same answer with the office number, the office is told', /901-585-0944/.test(q.d.help) && JSON.stringify(T.gc_kv).includes('waiting for a portal code'), q.d);
    T.gc_portal_lock = []; const apt = await ad('40 Sample St', '0150'), av2 = await av('40 Sample St', '0150', lastCode('office@oak.example')); ok('J12 apartment customer: in, with all their jobs', apt.d.step === 'code' && !!av2.d.session && await acc({ action: 'c-jobs' }, { s: av2.d.session }).then(j => ['A1', 'A2', 'A3'].every(x => j.raw.includes('"' + x + '"'))), av2.d); }

  say('K. who else can open the job, for admins');
  world(); { const own = await firstTime('pat@example.com', 'pat', 'Blue-house-77'), add = await acc({ action: 'c-team-add', name: 'Stranger', email: 'stranger@example.com' }, { s: own.s }); await acc({ action: 'signin-start', who: 'stranger@example.com' }); const st = (await acc({ action: 'signin-verify', who: 'stranger@example.com', code: lastCode('stranger@example.com') })).d.session; await acc({ action: 'c-password', password: 'Stranger-Pass-9' }, { s: st });
    const L = x => acc({ action: 's-login', projectId: 'P1', ...x }, { staff: 'good-admin' }), r = await L({ op: 'reset' }), o = (r.d.others || [])[0] || {};
    ok('K1 a reset lists the person who was added, with who and when', add.d.ok && r.d.others.length === 1 && o.email === 'stranger@example.com' && o.kind === 'team' && !!o.at && !!o.by && (await view('P1', st)).d.ok, [add.d, r.d]);
    ok('K2 a PM does not see the list and cannot end anybody', !((await acc({ action: 's-login', projectId: 'P1' }, { staff: 'good-pm' })).d.others || []).length && (await acc({ action: 's-login', projectId: 'P1', op: 'end', kind: 'team', id: o.id }, { staff: 'good-pm' })).st === 403);
    const e = await L({ op: 'end', kind: 'team', id: o.id }); ok('K3 End: gone from the list, signed out, their password and a code open nothing; kept on record', e.d.ok && !e.d.others.length && !(await view('P1', st)).d.ok && !(await pw('stranger@example.com', 'Stranger-Pass-9')).d.session && (await acc({ action: 'signin-start', who: 'stranger@example.com' }).then(() => acc({ action: 'signin-verify', who: 'stranger@example.com', code: lastCode('stranger@example.com') }))).st === 401 && /"removed"/.test(JSON.stringify(T.sp_rows)), e.d);
    ok('K4 the customer signs in again as at the first time', !!(await firstTime('pat@example.com', 'pat', 'Blue-house-78')).c.d.ok); }
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('FIRSTCODE ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
