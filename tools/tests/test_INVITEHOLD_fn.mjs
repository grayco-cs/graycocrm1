// test_INVITEHOLD_fn.mjs <build-dir> — patch INVITEHOLD (owner 12/10: "when i invite people after 6pm on bid site send that invite 7 am the
// next day not at 10 pm lol"). Offline: made-up subs and jobs, an in-memory Supabase (qaa_world), every e-mail / text captured where it would
// reach Resend / Twilio — nothing leaves the machine. The clock is the sub-notice gate's (pinned per step).
//   A. the gate (_lib/subnotify.js) with fakes: 2 PM → now; 6:30 PM → held, the 7:02 AM run sends it ONCE (logged); 1 AM → that same
//      morning; DST both ways (the Chicago clock); Send now (once, never again at 7 AM); removed / blocked / job gone before 7 → not sent;
//      a run that is still sending is never doubled (Send now + the run at the same time; a stale "sending" is dropped, not re-sent);
//      the e-mails the sub asked for (password / sign-in) still go at night; a non-bid urgent e-mail unchanged; weekends = every day 7–6
//   B. the real functions: the CRM's ✉️ Invite subs (bid-hub op invite) and the bid site's Invite (subportal invite-send) at night → held,
//      the invite row says when (picker row: ⏰ sendsAt); op invitenow / invite-sendnow (role-gated) → sent once; removed before 7 → never;
//      the 7 AM run stamps the row e-mailed; a daytime invite still goes at once; 📨 Send sign-up link at night waits too
//   C. the wiring: netlify.toml (:02 hourly), the CRM page (patch idempotent, no popups, no navy, no timers), the rebuilt bid site bundle
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf } = W;
W.install();
delete process.env.SUB_BID_HOLD_OFF;   /* this test IS about the clock: the hold on */
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(m => MAIL.push(m)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { const p = {}; new URLSearchParams(String(init.body)).forEach((v, k) => { p[k] = v; }); SMS.push(p); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', TWILIO_ACCOUNT_SID: 'AC_test_sid', TWILIO_AUTH_TOKEN: 'test-twilio-token', TWILIO_FROM: '+19015550100' }); delete process.env.PORTAL_MAIL_OFF;
const SN = require(FN + '/_lib/subnotify.js');
const D0 = Object.assign({}, SN._D);

/* ═══ A. the gate, with fakes ═══ */
const Z = s => Date.parse(s);
const CST = (d, h, mi) => Z(d + 'T00:00:00Z') + (h + 6) * 3600e3 + (mi || 0) * 60e3;   /* winter (CST = UTC−6) */
const A = { now: 0, st: null, mail: [], text: [], inv: {}, jobs: {}, marks: [], slow: 0 };
Object.assign(SN._D, {
  now: () => A.now, readSettings: async () => null, writeSettings: async () => ({ ok: true }),
  state: async () => A.st, cas: async fn => { const v = fn(A.st == null ? null : JSON.parse(JSON.stringify(A.st))); if (v !== undefined) A.st = v; return { ok: true }; },
  account: async e => ({ id: 'u_' + e.split('@')[0], approved: true }), portal: async () => true,
  sendMail: async (to, subject, html) => { if (A.slow) await new Promise(r => setTimeout(r, A.slow)); A.mail.push({ to, subject, html, at: A.now }); return true; },
  sendText: async (ph, body) => { A.text.push({ ph, body, at: A.now }); return { ok: true }; },
  optouts: async () => ({}), mailHtml: (t, lines, b) => '<div><h2>' + t + '</h2>' + lines.map(l => '<p>' + l + '</p>').join('') + (b ? '<a href="' + b.href + '">' + b.label + '</a>' : '') + '</div>',
  invite: async id => A.inv[id] === undefined ? { id } : A.inv[id], job: async id => A.jobs[id] === undefined ? { id, status: 'open' } : A.jobs[id],
  markInvite: async (id, p) => { A.marks.push(Object.assign({ id }, p)); return true; }
});
function reset(now){ A.now = now; A.st = null; A.mail = []; A.text = []; A.inv = {}; A.jobs = {}; A.marks = []; A.slow = 0; SN._reset(); }
const sender = async (to, subject, html) => { A.mail.push({ to, subject, html, at: A.now, direct: true }); return true; };
const inv = (id, to, o) => SN.send(Object.assign({ kind: 'bid_invite', to: to || 'framer@demo.test', subject: 'GrayCo invited you to bid: Demo Clinic', html: '<p>Invite <a href="https://bids.example.test/?invite=tok' + id + '&job=J1">Sign up</a></p>',
  jobId: 'J1', inviteId: id, ref: 'inv|' + id, link: 'https://bids.example.test/?invite=tok' + id + '&job=J1', ctx: { picked: true }, send: sender }, o || {}));

reset(CST('2026-12-16', 14));   /* Wednesday 2 PM */
let r = await inv('i1');
ok('A1 2 PM: the invite goes NOW (one e-mail, nothing held)', r.mail === 'sent' && A.mail.length === 1 && !r.sendsAt && !(A.st && A.st.q.length), r);

reset(CST('2026-12-16', 18, 30));   /* 6:30 PM */
r = await inv('i2');
ok('A2 6:30 PM: held — not sent, it says when: 7:00 AM Central the next morning', r.mail === 'queued' && r.held === 'quiet' && A.mail.length === 0 && r.sendsAt === new Date(CST('2026-12-17', 7)).toISOString() && A.st.q.length === 1 && A.st.q[0].inviteId === 'i2', r);
const again = await inv('i2');
ok('A3 …the same invite again (a second click / re-invite) → still ONE item waiting', again.mail === 'queued' && A.st.q.length === 1);
A.now = CST('2026-12-16', 19, 2); let f = await SN.flush();
ok('A4 the 7:02 PM, 11:02 PM and 6:02 AM runs send nothing (quiet hours)', f.quiet === true && ((A.now = CST('2026-12-16', 23, 2)), (await SN.flush()).quiet) && ((A.now = CST('2026-12-17', 6, 2)), (await SN.flush()).quiet) && A.mail.length === 0);
A.now = CST('2026-12-17', 7, 2); f = await SN.flush();
ok('A5 the 7:02 AM run sends it — once, to that sub, with the invite link', f.mailed === 1 && A.mail.length === 1 && A.mail[0].to === 'framer@demo.test' && /invite=toki2/.test(A.mail[0].html) && A.st.q.length === 0, { f, m: A.mail });
ok('A6 …logged (the run, the item id, "morning") and the invite row stamped e-mailed', A.st.log.length === 1 && A.st.log[0].ids[0] && A.st.log[0].how === 'morning' && A.marks.some(m => m.id === 'i2' && m.mailedAt && m.how === 'morning'), { log: A.st.log, marks: A.marks });
A.now = CST('2026-12-17', 8, 2); await SN.flush(); A.now = CST('2026-12-17', 9, 2); await SN.flush();
ok('A7 the 8:02 and 9:02 runs send nothing more (never twice)', A.mail.length === 1);

reset(CST('2026-12-17', 1));   /* 1 AM */
r = await inv('i3');
ok('A8 1 AM: held until 7:00 AM THAT morning (not the next day)', r.mail === 'queued' && r.sendsAt === new Date(CST('2026-12-17', 7)).toISOString(), r);
A.now = CST('2026-12-17', 7, 2); await SN.flush();
ok('A9 …and the 7:02 AM run sends it', A.mail.length === 1);
reset(CST('2026-12-17', 17, 59)); r = await inv('i3b');
ok('A10 5:59 PM → now; 6:00 PM → held (the window is 7 AM – 6 PM)', r.mail === 'sent' && ((A.now = CST('2026-12-17', 18)), (await inv('i3c')).mail === 'queued'));
reset(CST('2026-12-17', 6, 59)); r = await inv('i3d');
ok('A11 6:59 AM → held for 7:00 AM; 7:00 AM → now', r.mail === 'queued' && r.sendsAt === new Date(CST('2026-12-17', 7)).toISOString() && ((A.now = CST('2026-12-17', 7)), (await inv('i3e')).mail === 'sent'));

/* daylight saving (2027: starts Sun Mar 14, ends Sun Nov 7) */
reset(Z('2027-03-14T04:00:00Z'));   /* Sat Mar 13 10 PM CST */
r = await inv('i4');
ok('A12 DST starts: Sat 10 PM CST → Monday 7:00 AM CDT (12:00 UTC, not 13:00)', r.mail === 'queued' && r.sendsAt === '2027-03-15T12:00:00.000Z', r);
A.now = Z('2027-03-14T15:02:00Z'); const sun = await SN.flush(); A.now = Z('2027-03-15T11:02:00Z'); f = await SN.flush();   /* Sunday 10 AM; Monday 6:02 AM CDT */
const f2a = f.quiet && !sun.mailed; A.now = Z('2027-03-15T12:02:00Z'); f = await SN.flush();
ok('A13 …Sunday sends nothing, Monday\'s 6:02 AM run waits, the 7:02 AM CDT run sends it', f2a === true && f.mailed === 1 && A.mail.length === 1);
reset(Z('2027-11-07T02:00:00Z'));   /* Sat Nov 6 9 PM CDT */
r = await inv('i5');
ok('A14 DST ends: Sat 9 PM CDT → Monday 7:00 AM CST (13:00 UTC)', r.mail === 'queued' && r.sendsAt === '2027-11-08T13:00:00.000Z', r);
A.now = Z('2027-11-08T12:02:00Z'); const f3a = (await SN.flush()).quiet; A.now = Z('2027-11-08T13:02:00Z'); f = await SN.flush();
ok('A15 …12:02 UTC (6:02 AM CST) waits, 13:02 UTC (7:02 AM CST) sends', f3a === true && f.mailed === 1);
ok('A16 the clock: 5:59 PM / 6 PM and 6:59 AM / 7 AM in summer (CDT) too', SN.quiet(Z('2027-07-14T23:00:00Z')) && !SN.quiet(Z('2027-07-14T22:59:00Z')) && SN.quiet(Z('2027-07-14T11:59:00Z')) && !SN.quiet(Z('2027-07-14T12:00:00Z')));

/* weekends (owner 12/24: "bid invites wait until Monday if in weekend"): an invite goes Monday 7:00 AM; a person's Send now still goes at once */
reset(CST('2026-12-19', 10)); r = await inv('i6');   /* Saturday 10 AM */
const MON = new Date(CST('2026-12-21', 7)).toISOString();
ok('A17 Saturday 10 AM → Monday 7:00 AM; Sunday 2 PM and Friday 8 PM too', r.mail === 'queued' && r.held === 'quiet' && r.sendsAt === MON && ((A.now = CST('2026-12-20', 14)), (await inv('i6b')).sendsAt === MON) && ((A.now = CST('2026-12-18', 20)), (await inv('i6c')).sendsAt === MON), r);
A.now = CST('2026-12-19', 12); const sa = await SN.flush(); A.now = CST('2026-12-21', 7) + 120e3; const mo = await SN.flush(); ok('A18 the Saturday run sends no invite; Monday 7:02 AM sends them', !sa.mailed && mo.mailed >= 1, { sa, mo });

/* Send now */
reset(CST('2026-12-16', 21)); await inv('i7');
r = await SN.sendNow({ inviteId: 'i7' });
ok('A18 ⏰ Send now (9 PM): it goes now, once; the row is stamped', r.ok && r.mailed === 1 && A.mail.length === 1 && A.st.q.length === 0 && A.marks.some(m => m.id === 'i7' && m.how === 'now'), r);
const r2 = await SN.sendNow({ inviteId: 'i7' }); A.now = CST('2026-12-17', 7, 2); await SN.flush();
ok('A19 …a second Send now finds nothing, and the 7 AM run sends nothing (never twice)', r2.none === true && A.mail.length === 1);

/* removed / blocked / job gone before 7 */
reset(CST('2026-12-16', 20)); await inv('i8'); await inv('i9', 'blocked@demo.test'); await inv('i10', 'gone@demo.test', { jobId: 'J9' });
A.inv.i8 = { id: 'i8', archivedAt: new Date(CST('2026-12-16', 22)).toISOString() };   /* ✕ removed at 10 PM */
A.jobs.J9 = { id: 'J9', status: 'archived' };
const nCheck = SN.addCheck(async x => x.key === 'blocked@demo.test' ? 'sub blocked' : '');
A.now = CST('2026-12-17', 7, 2); f = await SN.flush();
ok('A20 invite removed before 7 → NOT sent at 7 AM; the row says why', A.mail.every(m => m.to !== 'framer@demo.test') && A.marks.some(m => m.id === 'i8' && m.cancelled === 'invite removed'), { mail: A.mail, marks: A.marks });
ok('A21 a blocked sub (addCheck — the hook for claude/subblock) → not sent; the bid job taken off the site → not sent', nCheck >= 1 && A.mail.length === 0 && f.cancelled === 3 && A.st.q.length === 0 && A.marks.some(m => m.id === 'i9' && m.cancelled === 'sub blocked') && A.marks.some(m => m.id === 'i10' && m.cancelled === 'bid job removed'), { f, marks: A.marks });
ok('A22 …each dropped one is logged (id, why) and off the queue', A.st.log.some(l => (l.cancelled || []).some(c => c.why === 'invite removed')));
reset(CST('2026-12-16', 20)); await inv('i11', 'blocked@demo.test');
r = await SN.sendNow({ inviteId: 'i11' });
ok('A23 Send now on a blocked sub → refused, not sent', r.ok === false && /blocked/.test(r.error) && A.mail.length === 0, r);

/* never twice: Send now and the 7 AM run at the same moment; a stale "sending" */
reset(CST('2026-12-16', 20)); await inv('i12');
A.now = CST('2026-12-17', 7, 2); A.slow = 30;
await Promise.all([SN.flush(), SN.sendNow({ inviteId: 'i12' }), SN.flush()]);
ok('A24 the 7 AM run, a second run and Send now at the same time → ONE e-mail', A.mail.length === 1 && A.st.q.length === 0, A.mail.length);
reset(CST('2026-12-16', 20)); await inv('i13');
A.st.q[0].sending = 'fdead'; A.st.q[0].sendingAt = new Date(CST('2026-12-17', 6, 40)).toISOString();   /* a run that stopped mid-send */
A.now = CST('2026-12-17', 7, 2); await SN.flush();
ok('A25 an item another run was sending 20+ minutes ago → dropped and logged, never sent a second time', A.mail.length === 0 && A.st.q.length === 0 && A.st.log.some(l => l.stale && l.stale.length === 1));

/* what still goes at night */
reset(CST('2026-12-16', 22));
const pr = await SN.send({ kind: 'password_reset', to: 'framer@demo.test', subject: 'Reset', html: '<p>r</p>', send: sender });
const sc = await SN.send({ kind: 'signin_code', to: 'framer@demo.test', subject: 'Code', html: '<p>123</p>', send: sender });
ok('A26 10 PM: a password reset / sign-in code the sub asked for → at once (a reply, not GrayCo reaching out)', pr.mail === 'sent' && sc.mail === 'sent' && A.mail.length === 2);
const pp = await SN.send({ kind: 'payment_problem', to: 'pay@demo.test', subject: 'Pay', html: '<p>p</p>', send: sender });
ok('A27 a non-bid-site urgent e-mail (payment problem) is unchanged — still at once', pp.mail === 'sent' && A.mail.length === 3);
const bd = await SN.send({ kind: 'bid_due', to: 'due@demo.test', subject: 'Bid due', html: '<p>d</p>', jobId: 'J1', ctx: { hoursLeft: 10, bidding: true }, send: sender });
const ad = await SN.send({ kind: 'addendum', to: 'add@demo.test', subject: 'Addendum #2', html: '<p>a</p>', jobId: 'J1', ctx: { bidding: true, scopeChanged: true }, send: sender });
const aw = await SN.send({ kind: 'award', to: 'won@demo.test', subject: 'Awarded', html: '<p>w</p>', jobId: 'J1', send: sender });
ok('A28 the other bid-site notices at 10 PM (bid due, addendum, award) wait for 7:00 AM too', [bd, ad, aw].every(x => x.mail === 'queued' && x.held === 'quiet') && A.mail.length === 3, [bd, ad, aw]);
const tx = await SN.send({ kind: 'bid_invite', phone: '9015550101', text: 'GrayCo: you are invited', ctx: { picked: true }, portalDone: true, inviteId: 'i14', sendText: async () => ({ ok: true }) });
ok('A29 an invite TEXT at 10 PM waits too (and carries its invite)', tx.text === 'queued' && A.st.q.some(x => x.ch === 'text' && x.inviteId === 'i14'));
reset(CST('2026-12-16', 22)); await inv('i15'); await inv('i16', 'framer@demo.test', { jobId: 'J2', subject: 'GrayCo invited you to bid: Demo Gym' });
A.now = CST('2026-12-17', 7, 2); await SN.flush();
ok('A30 two invites held for one sub → ONE morning e-mail with both links', A.mail.length === 1 && /toki15/.test(A.mail[0].html) && /toki16/.test(A.mail[0].html));
reset(CST('2026-12-16', 22)); process.env.SUB_BID_HOLD_OFF = '1'; r = await inv('i17'); delete process.env.SUB_BID_HOLD_OFF;
ok('A31 SUB_BID_HOLD_OFF=1 (Netlify) turns the e-mail hold off — the invite goes at once, as before', r.mail === 'sent' && A.mail.length === 1);
Object.assign(SN._D, D0); SN._reset();

/* ═══ B. the real functions ═══ */
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Library Repaint', address: '5 Demo Ave', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(30), tradesSought: 'Painting', createdAt: now }, { job_id: 'J1' });
putRow('jobs', 'J2', { id: 'J2', title: 'Demo Gym Floors', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(30), createdAt: now }, { job_id: 'J2' });
TOK['tk-owner'] = 'owner@grayco-cs.com'; ACC['owner@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.1.1.1' }, queryStringParameters: {}, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body || '{}') }; };
const BIN = require(path.join(FN, 'bid-inbox.js'));
const hub = async (who, body, qs) => { const ra = BIN._test.staffAuth; BIN._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: qs ? 'GET' : 'POST', headers: {}, queryStringParameters: qs || {}, body: JSON.stringify(body || {}) }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BIN._test.staffAuth = ra; } };
const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' }, CREW = { email: 'crew@grayco-cs.com', name: 'Crew', admin: false, role: 'staff' };
const to = e => MAIL.filter(m => (m.to || []).includes(e) || m.to === e);
const invRow = (job, e) => ((rowsOf('invites').find(x => x.data && x.data.jobId === job && x.data.email === e)) || { data: {} }).data;
const clock = ms => { SN._D.now = () => ms; SN._reset(); };
/* a future winter evening (so the row's "⏰" is current against the real clock too) */
const EVE = CST('2027-01-13', 18, 30), MORN = CST('2027-01-14', 7, 2), NOON = CST('2027-01-14', 12);

putRow('users', 'u_night', { id: 'u_night', role: 'sub', approved: true, email: 'night@sub.test', name: 'Nia Night', company: 'Night Painting', trades: ['Painting'] }, { user_id: 'u_night', email: 'night@sub.test' });   /* on the bid site: a picker row */
clock(EVE);
r = await hub(OWNER, { op: 'invite', jobId: 'J1', emails: ['night@sub.test'] });
let row = invRow('J1', 'night@sub.test');
ok('B1 CRM ✉️ Invite subs at 6:30 PM → nothing e-mailed; 1 waits for 7:00 AM (the answer says so)', r.code === 200 && r.j.mailed === 0 && r.j.queued === 1 && r.j.sendsAt === new Date(CST('2027-01-14', 7)).toISOString() && to('night@sub.test').length === 0, r.j);
ok('B2 …the invite row: sendsAt 7:00 AM, not e-mailed', row.sendsAt === r.j.sendsAt && !row.mailedAt, row);
const subs = await hub(OWNER, null, { subs: '1', job: 'J1' });
const srow = (subs.j.subs || []).find(x => x.email === 'night@sub.test') || {};
ok('B3 the picker row (?subs=) carries it: ⏰ sendsAt + the invite id (Send now)', srow.sendsAt === row.sendsAt && srow.inviteId === row.id, srow);
r = await hub(CREW, { op: 'invitenow', jobId: 'J1', email: 'night@sub.test' });
ok('B4 Send now by staff who may not invite → 403, nothing sent', r.code === 403 && to('night@sub.test').length === 0);
r = await hub(OWNER, { op: 'invitenow', jobId: 'J1', email: 'night@sub.test' });
row = invRow('J1', 'night@sub.test');
ok('B5 Send now (owner) → e-mailed now, once: "GrayCo invited you to bid: Demo Library Repaint" with the sign-up link; the row: e-mailed, no ⏰', r.code === 200 && r.j.mailed === 1 && to('night@sub.test').length === 1 && /GrayCo invited you to bid: Demo Library Repaint/.test(to('night@sub.test')[0].subject) && /invite=[a-f0-9]{32}/.test(to('night@sub.test')[0].html) && row.mailedAt && !row.sendsAt && row.mailedHow === 'now', { j: r.j, row });

clock(EVE);
r = await call('tk-owner', { action: 'invite-send', jobId: 'J2', emails: ['late@sub.test', 'gone@sub.test'] });
ok('B6 bid site Invite at 6:30 PM → held (mailed 0, queued 2), each row ⏰ sendsAt', r.code === 200 && r.b.mailed === 0 && r.b.queued === 2 && r.b.invites.every(x => x.sendsAt) && to('late@sub.test').length === 0, r.b);
const goneId = invRow('J2', 'gone@sub.test').id;
r = await call('tk-owner', { action: 'invite-archive', id: goneId });
ok('B7 ✕ one invite removed at night', r.code === 200 && r.b.invite.archivedAt);
const crewTok = 'tk-crew'; TOK[crewTok] = 'sub1@sub.test'; ACC['sub1@sub.test'] = { pw: 'x', id: 'auth-sub1' };
putRow('users', 'u_sub1', { id: 'u_sub1', role: 'sub', approved: true, email: 'sub1@sub.test', name: 'Sub One', company: 'Sub One Co', authUserId: 'auth-sub1' }, { user_id: 'u_sub1', email: 'sub1@sub.test' });
r = await call(crewTok, { action: 'invite-sendnow', id: invRow('J2', 'late@sub.test').id });
ok('B8 a sub cannot press Send now on the bid site (403)', r.code === 403 && to('late@sub.test').length === 0, r);
clock(CST('2027-01-14', 6, 2)); let fl = await SN.flush();
ok('B9 the 6:02 AM run sends nothing', fl.quiet === true && to('late@sub.test').length === 0);
clock(MORN); fl = await SN.flush();
const lateRow = invRow('J2', 'late@sub.test'), goneRow = invRow('J2', 'gone@sub.test');
ok('B10 the 7:02 AM run: the kept invite is e-mailed once; the removed one is NOT', to('late@sub.test').length === 1 && to('gone@sub.test').length === 0 && fl.mailed >= 1 && fl.cancelled >= 1, { fl, n: MAIL.length });
ok('B11 …the rows: e-mailed (morning, ⏰ gone); the removed one says it was not sent', lateRow.mailedAt && !lateRow.sendsAt && lateRow.mailedHow === 'morning' && goneRow.mailCancelled && goneRow.mailCancelled.why === 'invite removed' && !goneRow.sendsAt, { lateRow, goneRow });
clock(CST('2027-01-14', 8, 2)); await SN.flush(); clock(CST('2027-01-14', 9, 2)); await SN.flush();
ok('B12 later runs send nothing more', to('late@sub.test').length === 1 && to('night@sub.test').length === 1);
r = await call('tk-owner', { action: 'invite-sendnow', id: invRow('J2', 'late@sub.test').id });
ok('B13 Send now after it went → nothing sent again ("already")', r.code === 200 && r.b.already === true && to('late@sub.test').length === 1, r.b);

clock(NOON);
r = await hub(OWNER, { op: 'invite', jobId: 'J1', emails: ['noon@sub.test'] });
ok('B14 an invite at noon → e-mailed at once (nothing held)', r.j.mailed === 1 && r.j.queued === 0 && to('noon@sub.test').length === 1 && !invRow('J1', 'noon@sub.test').sendsAt, r.j);
clock(EVE + 864e5 * 2);
r = await hub(OWNER, { op: 'signuplink', name: 'Lee Link', email: 'lee@sub.test', via: ['email'] });
ok('B15 📨 Send sign-up link at 6:30 PM → waits for 7:00 AM (says so), the row has ⏰', r.code === 200 && r.j.mailed === false && r.j.queued === true && /7:00 AM/.test(r.j.mailWhy) && to('lee@sub.test').length === 0 && rowsOf('invites').some(x => x.data && x.data.email === 'lee@sub.test' && x.data.sendsAt), r.j);
/* a stale bid-site page saving the invites never undoes the server's hold stamps */
const lr = rowsOf('invites').find(x => x.data && x.data.email === 'lee@sub.test').data;
await call('tk-owner', { action: 'save', key: 'invites', upsert: [Object.assign({}, lr, { sendsAt: undefined, mailedAt: '2020-01-01T00:00:00.000Z' })], del: [] });
const lr2 = rowsOf('invites').find(x => x.data && x.data.email === 'lee@sub.test').data;
ok('B16 a stale bid-site save keeps the server\'s ⏰ sendsAt (and never fakes "e-mailed")', lr2.sendsAt === lr.sendsAt && !lr2.mailedAt, lr2);
Object.assign(SN._D, D0);

/* ═══ C. the wiring ═══ */
const toml = fs.readFileSync(path.join(BUILD, 'netlify.toml'), 'utf8');
ok('C1 netlify.toml: sub-notify-scheduled hourly at :02 (7:02 AM Central in CST and CDT — the run reads the Chicago clock)', /\[functions\."sub-notify-scheduled"\]\s*\n\s*schedule = "2 \* \* \* \*"/.test(toml));
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-invitehold">'), blk = i0 > -1 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok('C2 the CRM page: the patch is there once (marker), the picker row asks it for the chip', blk && html.split('<script id="gc-patch-invitehold">').length === 2 && /W\._gcInvHold \? W\._gcInvHold\.chip\(x, INV\.jobId\)/.test(html) && /op: 'invitenow'/.test(blk));
ok('C3 …no popups (alert / confirm / prompt), no navy, no timers', !/\b(alert|confirm|prompt)\s*\(/.test(blk) && !/#140665|#241968|#1F0F7D|navy/i.test(blk) && !/setInterval|setTimeout/.test(blk));
const tmp = path.join(os.tmpdir(), 'invhold_' + process.pid + '.html'); fs.writeFileSync(tmp, html);
const out2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_INVITEHOLD.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok('C4 the patch is idempotent ("already patched")', /already patched/.test(out2));
const spIdx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), bn = (/assets\/(index-[\w-]+\.js)/.exec(spIdx) || [])[1] || '';
const bundle = bn ? fs.readFileSync(path.join(BUILD, 'subportal/assets', bn), 'utf8') : '';
ok('C5 the bid site bundle (rebuilt) has ⏰ Sends + Send now on the invite row', /invite-sendnow/.test(bundle) && /data-invite-held/.test(bundle) && /Send now/.test(bundle), bn);
ok('C6 the previous bundle file is kept (an open tab still loads)', fs.existsSync(path.join(BUILD, 'subportal/assets/index-CiCdwEf7.js')));
const src = fs.readFileSync(path.join(FN, '_lib/subnotify.js'), 'utf8');
ok('C7 the server never reads a customer: the hold only uses the invite / bid job rows it carries', !/collection', 'customers'|gc_customers/.test(src) && /addCheck/.test(src) && /holdCheck/.test(src));

const bad = R.filter(x => !x).length;
console.log(bad ? bad + ' FAILED of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(bad ? 1 : 0);
