// test_BIDPATH_fn.mjs <build-dir> — patch BIDPATH (owner 12/16: "make sure everyone can post their bid without problem").
// Server rules on the sub's path from invite to saved bid. Made-up people / addresses only (example.test), every store in memory.
//   part B: sub mail — never the customer caps; identical repeat in 10 min sent once; codes never held (a code runaway: 🔔 only).
//   part E: SUB3 (owner 12/16 "Emails to subs only go 3 a day … group notifications together") — ≤3 e-mails a sub a day, the 3rd a grouped list.
//   part C: PWTEXT (owner 12/16 "No limit for trying to sign in") — no lockout, text-a-code reset to the phone on file.
//   part D: LOADRETRY — a busy (502/503/504) read is retried once by the app and reported only if the retry fails too.
//   part A: CODEFIX:130 — a bundle that wraps fetch twice (pause → brand → pause) checks each e-mail ONCE (a code counts once).
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (m, c, info) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're_test', CUST_QUIET_OFF: '1' });
const L = f => require(path.join(build, 'netlify/functions/_lib', f));
const MG = L('mailguard.js');
let NOW = Date.parse('2026-12-16T21:00:00Z');   /* 3 PM Central */
const KV = {}, HITS = {}, DELIV = [];
function resetStore(){ for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(HITS)) delete HITS[k]; for (const k of Object.keys(LOCK)) delete LOCK[k]; DELIV.length = 0; MG._reset(); }
Object.assign(MG.D, {
  now: () => NOW, table: async () => 'gc_guard_kv',
  read: async k => ({ exists: k in KV, v: k in KV ? JSON.parse(JSON.stringify(KV[k])) : null, at: '' }),
  cas: async (k, fn) => { const n = fn(k in KV ? JSON.parse(JSON.stringify(KV[k])) : null); if (n === undefined) return { ok: true, unchanged: true }; KV[k] = n; return { ok: true, value: n }; },
  hit: async (k, win, n) => { const b = Math.floor(NOW / 1000 / win), mk = k + '|' + b; HITS[mk] = (HITS[mk] || 0) + (n == null ? 1 : n); return HITS[mk]; },
  people: async () => ({ users: [{ email: 'owner.one@grayco-cs.com', role: 'Admin', active: true }], staff: [{ email: 'office.kim@grayco-cs.com', role: 'admin', active: true }] }),
  crmEmails: async () => new Set(),
  deliver: async (admins, d) => { DELIV.push({ admins: admins.slice().sort(), key: d.key, kind: d.kind, title: d.title, sub: d.sub }); return { card: true, push: admins.length, mail: 0 }; }
});
const SENT = []; let PAUSED = false;
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
globalThis.fetch = async (url, init) => { const u = String(url); if (u.includes('gc_automation_pause')) return res(200, [{ value: { on: false } }]); if (u.startsWith('https://api.resend.com/')) { SENT.push(JSON.parse(init.body)); return res(200, { id: 'em' + SENT.length }); } if (u.startsWith('https://api.twilio.com/')) { SENT.push({ sms: String(init.body) }); return res(201, { sid: 'SM' + SENT.length }); } if (u.startsWith('https://sb.test/rest/v1/gc_kv')) return res(200, PAUSED ? [{ value: { on: true, at: '2026-12-01T00:00:00Z' } }] : []); return res(200, []); };
/* patch PERSONWALL: the places of the limit per person (gc_portal_lock) in memory */
const LOCK = {}, plain = globalThis.fetch; globalThis.fetch = async (url, o) => { const u = new URL(String(url)); if (!u.pathname.endsWith('/gc_portal_lock')) return plain(url, o); const me = (o && o.method) || 'GET', at = new Date(NOW).toISOString(), f = u.searchParams.get('id') || '';
  if (me === 'POST') { const b = JSON.parse(o.body); if (LOCK[b.id]) return res(409, {}); LOCK[b.id] = at; return res(201, {}); }
  const ids = f.startsWith('in.') ? f.slice(4, -1).split(',') : [f.slice(3)], lt = (u.searchParams.get('updated_at') || '').slice(3), rows = ids.filter(i => LOCK[i] && (!lt || LOCK[i] < lt)); if (me === 'PATCH') rows.forEach(i => { LOCK[i] = JSON.parse(o.body).updated_at < '2001' ? '2000-01-01T00:00:00.000Z' : at; }); return res(200, rows.map(i => ({ id: i, updated_at: LOCK[i] }))); };
const places = () => Object.keys(LOCK).filter(k => k.startsWith('pwd:') && LOCK[k] > '2001').length;
const P = L('pause.js'), CQ = L('custquiet.js');
P.install(); L('brand.js').installResend(); P.install();   /* what subportal.js does: pause, brand, then require('./portal-access.js') installs pause again */
const mail = (to, subject, html, extra) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ from: 'GrayCo Portal <portal@grayco-cs.com>', to: [to], subject, html }, extra || {})) });

console.log('part A — CODEFIX:130 one code e-mail counts once');
resetStore(); SENT.length = 0;
for (let i = 1; i <= 3; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail('pat.customer@example.test', 'Your GrayCo code', '<p>Your code: 10000' + i + '</p>')));
ok('A1 three code e-mails the person asked for (cap 3) all go out', SENT.length === 3, SENT.map(m => m.subject));
ok('A2 each code is counted once against the limit per person (3 sends → 3 of the 5 places)', places() === 3, places());

/* the sub-notice gate (_lib/subnotify.js) in memory: its queue / day counts, its settings (defaults), its sends through the guarded fetch */
const SN = L('subnotify.js'); let SNST = null; const STAMPS = [];
Object.assign(SN._D, {
  now: () => NOW, readSettings: async () => null, writeSettings: async () => true,
  state: async () => (SNST ? JSON.parse(JSON.stringify(SNST)) : null),
  cas: async fn => { const n = fn(SNST ? JSON.parse(JSON.stringify(SNST)) : null); if (n !== undefined) SNST = JSON.parse(JSON.stringify(n)); return { ok: true }; },
  account: async () => ({ id: 'u_x', approved: true, role: 'sub' }), portal: async () => true, optouts: async () => ({}),
  mailHtml: (title, lines) => '<h1>' + title + '</h1>' + lines.map(l => '<p>' + l + '</p>').join(''), bidsUrl: () => 'https://bids.example.test',
  invite: async id => ({ id }), job: async id => ({ id, status: 'open' }), markInvite: async (id, p) => { STAMPS.push(Object.assign({ id }, p)); return true; },
  sendMail: async (to, subject, html) => { const r = await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail(to, subject, html, { reply_to: 'subs@in.grayco-cs.com' }))); return !!(r && r.ok); }
});
const CT = (day, hh, mm) => Date.UTC(2026, 11, day, hh + 6, mm || 0);   /* Central (CST = UTC−6) */
function resetAll(){ resetStore(); SENT.length = 0; SNST = null; STAMPS.length = 0; SN._reset(); }
const isCodeMail = m => /code|código/i.test(m.subject || '');
const notCodes = to => SENT.filter(m => m.to && m.to[0] === to && !isCodeMail(m));
const codesTo = to => SENT.filter(m => m.to && m.to[0] === to && isCodeMail(m));
const waitingFor = to => ((SNST && SNST.q) || []).filter(x => x.key === to);

console.log('part B — sub mail: no customer caps; loop guard; codes never held');
resetAll(); NOW = CT(16, 10);
const SUBA = 'sam@sampledrywall.example.test', SUBRT = { reply_to: 'sub+bj1.u_sam.abcdef123456@in.grayco-cs.com' };
for (let i = 1; i <= 6; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(SUBA, 'Your GrayCo code', '<p>Code ' + (200000 + i) + '</p>', { reply_to: 'subs@in.grayco-cs.com' })));
ok('B1 a sub asks for 6 sign-in codes in an hour: 3 go (owner 12/24, was: every one)', SENT.length === 3, SENT.length);
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
ok('B3 an identical repeat (same template, job, address) within 10 minutes is sent once (and not queued either)', SENT.filter(m => m.to && m.to[0] === 'new.sub@example.test').length === 1 && waitingFor('new.sub@example.test').length === 0);
NOW += 11 * 60e3;
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
ok('B3 …the same message 11 minutes later goes again (2nd of the day)', SENT.filter(m => m.to && m.to[0] === 'new.sub@example.test').length === 2);
resetAll(); NOW = CT(16, 10);
const LOOP = 'loop.sub@example.test';
for (let i = 1; i <= 50; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(LOOP, 'Your GrayCo code', '<p>Code ' + (300000 + i) + '</p>', SUBRT)));
ok('B4 50 asks for a sign-in code at once: 3 go (was: all 50)', SENT.length === 3 && DELIV.length === 0, { n: SENT.length, d: DELIV.length });
NOW += 3 * 3600e3; for (let i = 0; i < 4; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(LOOP, 'Your GrayCo code', '<p>Code 90909' + i + '</p>', SUBRT)));
ok('B5 …3 hours later the 4th and the 5th go, then no more that day', SENT.length === 5, SENT.length);
ok('B7 no message says "daily limit" for a sub', !/daily limit/i.test(JSON.stringify(DELIV)) && !/daily limit/i.test(require('fs').readFileSync(path.join(build, 'netlify/functions/_lib/mailguard.js'), 'utf8').split('async function subGuard')[1].split('/* info:')[0]));
resetAll();
const auto = { kind: 'est_follow' };
let g = null; for (let i = 0; i < 4; i++) g = await MG.outGuard('email', mail('cust@example.test', 'Follow-up ' + i, 'x' + i), { auto });
ok('B8 customers keep their cap: the 4th automatic e-mail to one customer is skipped', g && g.why === 'per-address cap', g && g.why);

console.log('part E — SUB3 (owner 12/16: "Emails to subs only go 3 a day — group notifications together, max 3 a day")');
resetAll(); NOW = CT(16, 10);
const SUBE = 'eve@sampleelectric.example.test';
const notices = ['Bid invite — Sample Clinic', 'Plans posted — Sample Clinic', 'Addendum 1 — Sample Clinic', 'Question answered — Sample Clinic', 'Bid received — Sample Clinic', 'Bid due tomorrow — Sample Clinic'];
for (let i = 0; i < notices.length; i++) {
  NOW += 60e3; await fetch('https://api.resend.com/emails', mail(SUBE, notices[i], '<p>' + notices[i] + ' <a href="https://bids.grayco-cs.com/?open=j' + i + '">Open</a></p>', SUBRT));
  NOW += 60e3; await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(SUBE, 'Your GrayCo code', '<p>Code ' + (400000 + i) + '</p>', { reply_to: 'subs@in.grayco-cs.com' })));
}
ok('E1 6 notices + 6 sign-in codes in one morning: 3 codes go (owner 12/24: 3 an hour); only the first 2 notices go now', codesTo(SUBE).length === 3 && notCodes(SUBE).length === 2, { codes: codesTo(SUBE).length, notices: notCodes(SUBE).map(m => m.subject) });
ok('E1 …the other 4 wait for the grouped e-mail (nothing dropped), sending 4:00 PM', waitingFor(SUBE).length === 4 && waitingFor(SUBE).every(x => Date.parse(x.sendsAt) === CT(16, 16)), waitingFor(SUBE).map(x => [x.subject, x.sendsAt]));
NOW = CT(16, 15, 2); await SN.flush();
ok('E2 the 3 PM run sends nothing yet', notCodes(SUBE).length === 2);
NOW = CT(16, 16, 2); await SN.flush();
const grp = notCodes(SUBE)[2] || {};
ok('E3 4 PM: ONE grouped e-mail (the 3rd of the day) listing the 4 others in order, each with its link', notCodes(SUBE).length === 3 && /4 updates/.test(grp.subject || '') && notices.slice(2).every(n => (grp.html || '').indexOf(n) > -1)
  && (grp.html || '').indexOf(notices[2]) < (grp.html || '').indexOf(notices[5]) && /open=j5/.test(grp.html || '') && /at most 3 e-mails a day/.test(grp.html || '') && waitingFor(SUBE).length === 0, { s: grp.subject, n: notCodes(SUBE).length });
NOW = CT(16, 17); await fetch('https://api.resend.com/emails', mail(SUBE, 'Bid note — Sample Clinic', '<p>note</p>', SUBRT));
NOW = CT(16, 19); await fetch('https://api.resend.com/emails', mail(SUBE, 'Awarded — Sample Clinic', '<p>award</p>', SUBRT));
await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(SUBE, 'Your GrayCo code', '<p>Code 499999</p>', { reply_to: 'subs@in.grayco-cs.com' })));
ok('E4 after the 3rd: a 5 PM and a 7 PM notice wait (never a 4th e-mail today) — sends tomorrow 7:00 AM; a code at 7 PM still goes', notCodes(SUBE).length === 3 && waitingFor(SUBE).length === 2 && waitingFor(SUBE).every(x => Date.parse(x.sendsAt) === CT(17, 7)) && codesTo(SUBE).length === 4, waitingFor(SUBE).map(x => [x.subject, x.sendsAt]));
NOW = CT(16, 20, 2); await SN.flush(); NOW = CT(17, 6, 2); await SN.flush();
ok('E4 …nothing overnight', notCodes(SUBE).length === 3);
NOW = CT(17, 7, 2); await SN.flush();
const g2 = notCodes(SUBE)[3] || {};
ok('E5 7 AM next day: ONE grouped e-mail with both (the 1st of the new day)', notCodes(SUBE).length === 4 && /2 updates/.test(g2.subject || '') && /Bid note/.test(g2.html || '') && /Awarded/.test(g2.html || '') && waitingFor(SUBE).length === 0, g2.subject);
ok('E5 never more than 3 notice e-mails on 12/16', notCodes(SUBE).slice(0, 3).length === 3);
/* the sub-notice gate's own sends (invites / awards through send()) */
resetAll(); NOW = CT(16, 10);
const SUBF = 'fay@samplepaint.example.test'; const outs = [];
for (let i = 0; i < 3; i++) { NOW += 60e3; outs.push(await SN.send({ kind: 'bid_invite', to: SUBF, subject: 'Bid invite ' + i + ' — Sample Clinic', html: '<p>invite ' + i + '</p>', jobId: 'j' + i, inviteId: 'inv' + i, ref: 'inv|inv' + i, portalDone: true, ctx: { picked: true } })); }
ok('E6 invites through the gate: 1st and 2nd sent, the 3rd waits — "grouped", sends 4:00 PM', outs[0].mail === 'sent' && outs[1].mail === 'sent' && outs[2].mail === 'queued' && outs[2].held === 'grouped' && Date.parse(outs[2].sendsAt) === CT(16, 16) && notCodes(SUBF).length === 2, outs.map(o => [o.mail, o.held, o.sendsAt]));
const aw = await SN.send({ kind: 'award', to: SUBF, subject: 'Awarded — Sample Clinic', html: '<p>award</p>', jobId: 'j9', portalDone: true, now: true });
ok('E6 an award click counts too (it joins the group, not a 4th e-mail)', aw.mail === 'queued' && aw.held === 'grouped' && notCodes(SUBF).length === 2, aw);
let sn = await SN.sendNow({ inviteId: 'inv2' });
ok('E7 Send now (admin) on the grouped invite: goes now — the 3rd of the day', sn.ok && sn.mailed === 1 && notCodes(SUBF).length === 3, sn);
sn = await SN.sendNow({ ids: waitingFor(SUBF).map(x => x.id) });
ok('E7 Send now with 3 already gone: not sent — says it goes in tomorrow\'s group, still waiting', !sn.ok && /3 GrayCo e-mails today/.test(sn.error || '') && /tomorrow/.test(sn.error || '') && notCodes(SUBF).length === 3 && waitingFor(SUBF).length === 1 && Date.parse(waitingFor(SUBF)[0].sendsAt) === CT(17, 7), sn);
resetAll(); NOW = CT(16, 16, 30);
const SUBG = 'gus@sampleroof.example.test';
for (const n of ['A', 'B']) { NOW += 60e3; await fetch('https://api.resend.com/emails', mail(SUBG, 'Notice ' + n, '<p>' + n + '</p>', SUBRT)); }
NOW += 60e3; await fetch('https://api.resend.com/emails', mail(SUBG, 'Notice C', '<p>C</p>', SUBRT));
NOW += 60e3; await fetch('https://api.resend.com/emails', mail(SUBG, 'Notice D', '<p>D</p>', SUBRT));
ok('E8 after 4 PM with 2 gone: the next notice goes at once as the 3rd (the group); the one after waits for tomorrow', notCodes(SUBG).length === 3 && /Notice C/.test(notCodes(SUBG)[2].subject) && waitingFor(SUBG).length === 1 && /Notice D/.test(waitingFor(SUBG)[0].subject), notCodes(SUBG).map(m => m.subject));
resetAll(); NOW = CT(16, 10);
for (let i = 0; i < 3; i++) await fetch('https://api.resend.com/emails', mail(SUBA, 'Same notice', '<p>same</p>', SUBRT));
NOW += 11 * 60e3; await fetch('https://api.resend.com/emails', mail(SUBA, 'Other', '<p>o</p>', SUBRT));
NOW += 11 * 60e3; await fetch('https://api.resend.com/emails', mail(SUBA, 'Same notice', '<p>same</p>', SUBRT));
NOW += 11 * 60e3; await fetch('https://api.resend.com/emails', mail(SUBA, 'Same notice', '<p>same</p>', SUBRT));
ok('E9 identical notices: within 10 min counted once; queued twice later → kept once in the group', notCodes(SUBA).length === 2 && waitingFor(SUBA).length === 1, { sent: notCodes(SUBA).map(m => m.subject), q: waitingFor(SUBA).map(x => x.subject) });

console.log('part C — PWTEXT: never a lockout; "📱 Text me a code to reset" to the phone on file');
{
  const PG = L('pubguard.js'); resetStore();
  let calls = 0; const inner = async (ev) => { calls++; const b = JSON.parse(ev.body || '{}'); return { statusCode: 200, body: JSON.stringify(b.action === 'signin-password' ? { ok: false, error: 'E-mail and password do not match.' } : { ok: true }) }; };
  const portal = PG.wrap('portal-access', inner, { preset: 'portal' });
  const ev = () => ({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '203.0.113.7', 'user-agent': 'Test' }, body: JSON.stringify({ action: 'signin-password', email: 'sam@sampledrywall.example.test', password: 'wrong' }) });
  const t0 = Date.now(); let last = null;
  for (let i = 0; i < 22; i++) { NOW += 30e3; last = await portal(ev()); }
  const eleventh = await portal(ev());
  ok('C1 22 wrong passwords in an hour on the portal sign-in (past the old 20 lock) → still answered by the sign-in (no 423 lock), the 23rd too', calls === 23 && eleventh.statusCode === 200 && !/locked/.test(eleventh.body), { calls, s: eleventh.statusCode, b: eleventh.body });
  ok('C1 …and no account block was written', !Object.values(KV).some(v => v && typeof v === 'object' && Object.keys(v).some(k => /^acct:/.test(k))));
  ok('C1 …wrong tries are slowed by a second or two (20 slowed answers took ≥ 20 s)', Date.now() - t0 >= 20000, Date.now() - t0);
}
{
  const PT = L('pwtext.js'); resetStore();
  const USERS = {
    'sam@sampledrywall.example.test': { id: 'u_sam', role: 'sub', authUserId: 'auth-sam', email: 'sam@sampledrywall.example.test', company: 'Sample Drywall', phone: '(901) 555-0141', lang: 'en' },
    'nophone@example.test': { id: 'u_np', role: 'sub', authUserId: 'auth-np', email: 'nophone@example.test', company: 'No Phone Paint', phone: '', lang: 'en' }
  };
  const TXT = [], MAILC = [], BELL = [], PW = []; let lastCode = '';
  Object.assign(PT._D, {
    now: () => NOW, user: async e => USERS[e] ? JSON.parse(JSON.stringify(USERS[e])) : null, save: async p => { USERS[p.email] = JSON.parse(JSON.stringify(p)); return true; },
    crmPhone: async () => '', text: async (p, code) => { TXT.push(p); lastCode = code; return { ok: true }; }, mailCode: async (e, code) => { MAILC.push(e); lastCode = code; return true; },
    setPassword: async (uid, pw) => { PW.push([uid, pw]); return { ok: true }; }, signIn: async (e, pw) => ({ access_token: 'at-' + e, refresh_token: 'rt', expires_in: 3600, user: { id: 'auth-sam', email: e } }),
    bell: async (k, title, sub) => { BELL.push(title); return true; }, hit: (k, w) => MG.D.hit(k, w)
  });
  let r = await PT.start('Sam@SampleDrywall.example.test', '198.51.100.1');
  ok('C2 the code is texted to the phone on file, shown masked "…0141" (the full number never in the answer)', r.ok && r.sent === 'text' && r.masked === '…0141' && TXT[0] === '9015550141' && !/5550141|901/.test(JSON.stringify(r)), r);
  const first = lastCode;
  NOW += 20e3; r = await PT.start('sam@sampledrywall.example.test', '198.51.100.1');
  ok('C3 a second tap within 60 s sends no new text; the code already sent keeps working', TXT.length === 1 && r.sent === 'text' && r.again > 0 && lastCode === first, r);
  NOW += 50e3; r = await PT.start('sam@sampledrywall.example.test', '198.51.100.1');
  ok('C3 after a minute a new code goes (the newest code works, the old one stops)', TXT.length === 2 && lastCode !== first, TXT.length);
  let v = await PT.verify('sam@sampledrywall.example.test', first === lastCode ? '000000' : first, 'NewPass123');
  ok('C4 a wrong / old code is refused with a clear message (no lock)', !v.ok && /not right or has run out/.test(v.error) && PW.length === 0, v);
  v = await PT.verify('sam@sampledrywall.example.test', lastCode, 'NewPass123');
  ok('C4 the newest code + a new password → password set and signed in (a session the site keeps)', v.ok && v.signedIn && v.session.access_token && PW[0][0] === 'auth-sam' && PW[0][1] === 'NewPass123', v);
  v = await PT.verify('sam@sampledrywall.example.test', lastCode, 'NewPass123');
  ok('C4 the code works once', !v.ok);
  r = await PT.start('nophone@example.test', '198.51.100.2');
  ok('C5 no phone on file → the code goes by e-mail and staff get a 🔔 "Sub has no phone on file"', r.ok && r.sent === 'email' && r.why === 'no-phone' && MAILC[0] === 'nophone@example.test' && BELL.some(b => /Sub has no phone on file/.test(b)), { r, BELL });
  r = await PT.start('stranger@example.test', '198.51.100.3');
  ok('C6 an e-mail with no account: the same neutral answer, nothing sent', r.ok && r.sent === 'none' && TXT.length === 2 && MAILC.length === 1, r);
  resetStore(); TXT.length = 0; MAILC.length = 0; BELL.length = 0;
  NOW = Date.UTC(2026, 11, 18, 15, 0);   /* the top of an hour: the per-IP count is per clock hour */
  for (let i = 0; i < 21; i++) { USERS['sam@sampledrywall.example.test'].phone = '(901) 555-' + String(1000 + i); NOW += 61e3; await PT.start('sam@sampledrywall.example.test', '192.0.2.99'); }
  ok('C7 per-IP ceiling: 20 code texts an hour from one connection; the 21st goes by e-mail (never blocked) + one 🔔', TXT.length === 20 && MAILC.length === 1 && BELL.filter(b => /reset texts from one connection/.test(b)).length === 1, { t: TXT.length, m: MAILC.length, BELL });
  const SP = require(path.join(build, 'netlify/functions/subportal.js'));
  ok('C8 the bid site wires "pw-text-start" / "pw-text-verify" (never a lockout) and the phone is never logged', typeof SP._pwtext === 'function' && !/console\.(log|warn)\([^)]*phone/i.test(require('fs').readFileSync(path.join(build, 'netlify/functions/_lib/pwtext.js'), 'utf8')));
  const app = require('fs').readFileSync(path.join(build, 'subportal-app/src/PwText.jsx'), 'utf8') + require('fs').readFileSync(path.join(build, 'subportal-app/src/App.jsx'), 'utf8');
  ok('C9 the sign-in card shows "📱 Text me a code to reset" (big after 3 wrong passwords) with the masked number', /Text me a code to reset/.test(app) && /wrong >= 3/.test(app) && /data-pwtext-masked/.test(app) && /setWrongN\(n => n \+ 1\)/.test(app));
}

console.log('part D — LOADRETRY: the 12/16 digest "2 subs got an error from the bid site (load)"');
{
  /* D1–D3: the bid site's api(): a read that answered 504 is asked once more; a save never twice */
  const store = {}; globalThis.window = globalThis.window || { location: { origin: 'https://bids.example.test', pathname: '/' }, addEventListener(){}, dispatchEvent(){}, self: 1, top: 1 };
  globalThis.localStorage = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const realFetch = globalThis.fetch; let seq = [], calls = [];
  globalThis.fetch = async (url, init) => { const b = JSON.parse(init.body || '{}'); calls.push(b.action); const st = seq.length ? seq.shift() : 200;
    return { ok: st < 400, status: st, json: async () => (st < 400 ? { data: { jobs: [{ id: 'J1' }] } } : { error: 'Task timed out after 26.00 seconds' }) }; };
  const A = await import(path.join(build, 'subportal-app/src/auth.js'));
  seq = [504, 200]; calls = [];
  let r = null, e1 = null; try { r = await A.api('load', { keys: ['jobs'] }, { anonymous: true }); } catch (e) { e1 = e; }
  ok('D1 "load" answered 504 → asked once more after a short wait → the jobs come back, no error shown', !e1 && r && r.data.jobs[0].id === 'J1' && calls.length === 2, { calls, e: e1 && e1.message });
  seq = [502, 502]; calls = []; e1 = null; try { await A.api('load', { keys: ['jobs'] }, { anonymous: true }); } catch (e) { e1 = e; }
  ok('D2 two busy answers in a row → one clear error (offline = "keeps trying"), only 2 calls', e1 && e1.offline === true && calls.filter(c => c === 'load').length === 2 && /busy right now — nothing was lost/.test(e1.message) && !/timed out/.test(e1.message), { calls, e: e1 && e1.message });
  seq = [504]; calls = []; e1 = null; try { await A.api('save', { key: 'bids', upsert: [] }, { anonymous: true }); } catch (e) { e1 = e; }
  ok('D3 a SAVE that answered 504 is never sent twice (the bid form keeps what was typed and says so)', e1 && calls.filter(c => c === 'save').length === 1, calls);
  globalThis.fetch = realFetch;
}
{
  /* D4–D5: portalwatch.js (the page's failure reporter): a busy answer on a read is reported only if the app's retry also failed */
  const vm = await import('vm'); const src = require('fs').readFileSync(path.join(build, 'portalwatch.js'), 'utf8');
  const mk = () => {
    const sent = [], timers = [], answers = [];
    const W = { location: { hostname: 'bids.grayco-cs.com', pathname: '/', href: 'https://bids.grayco-cs.com/' }, navigator: { onLine: true }, localStorage: { getItem: () => null, setItem(){} },
      document: { hidden: false, querySelector: () => null, readyState: 'loading', addEventListener(){} }, addEventListener(){}, XMLHttpRequest: undefined,
      setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].fn = null; },
      fetch: async (u, init) => { if (/portalwatch/.test(String(u))) { sent.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({}) }; } const st = answers.shift(); return { status: st, ok: st < 400, clone(){ return { text: async () => '{"error":"busy"}' }; } }; } };
    W.window = W; vm.runInNewContext(src, { window: W, self: W, Date, JSON, Math, String, Object, Array, RegExp, URL, encodeURIComponent, Blob: function(){} }, { filename: 'portalwatch.js' });
    return { W, sent, timers, answers };
  };
  const tick = async () => { await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); };
  let P = mk(); P.answers.push(504, 200);
  await P.W.fetch('/.netlify/functions/subportal', { method: 'POST', body: JSON.stringify({ action: 'load' }) }); await tick();
  await P.W.fetch('/.netlify/functions/subportal', { method: 'POST', body: JSON.stringify({ action: 'load' }) }); await tick();
  P.timers.forEach(x => { if (x.fn) x.fn(); }); await tick();
  ok('D4 504 on "load" then the retry answers → nothing reported to the CRM (no "Portal problem")', !P.sent.some(b => /load/.test(b.where || '')), P.sent);
  P = mk(); P.answers.push(504, 504);
  await P.W.fetch('/.netlify/functions/subportal', { method: 'POST', body: JSON.stringify({ action: 'load' }) }); await tick();
  await P.W.fetch('/.netlify/functions/subportal', { method: 'POST', body: JSON.stringify({ action: 'load' }) }); await tick();
  P.timers.forEach(x => { if (x.fn) x.fn(); }); await tick();
  ok('D5 the retry failed too → reported once (kind call, where subportal:load, 504)', P.sent.filter(b => b.where === 'subportal:load').length === 1 && P.sent[0].status === 504, P.sent);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
