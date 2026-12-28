// test_SUBQUIET_fn.mjs <build-dir> — patch SUBQUIET (owner 12/9: "Don't send a bunch of e-mails to subs. They use the portal — don't
// bombard their e-mail, just when it's urgent."). Offline: made-up subs, in-memory fakes, every send goes to a fake (nobody is contacted).
//   A. the rule: each kind urgent or not (bid invite picked / mass, bid due 24 h + bidding + no bid, addendum, award, schedule 72 h,
//      paper expired vs expiring, payment, transactional), the Owner's list editable
//   B. send(): every kind → the portal ALWAYS; the e-mail / text ONLY when urgent; transactional always sent, no portal row
//   C. the daily cap: one non-transactional e-mail per sub per day, the extras wait → one bundled e-mail the next morning
//   D. quiet hours 6 PM – 7 AM Central: no text (it waits for 7 AM); an urgent e-mail still goes; the bundled digest waits for 7 AM
//   E. no portal account → the e-mail anyway (switchable); the settings: Owner-editable, junk cleaned
//   F. wired senders: bid site award / not awarded / addendum (bidding or not) / bid-due reminder, ✅-approved addendum (bp-notice),
//      the sub portal thread (message vs schedule change within 72 h), papers (care11 7-day text → portal), paper denied, scope sent
//   G. the CRM page (📬 Urgent for subs tab: marker, no popups, no navy, by role) + patch idempotent; the server op is admin-only;
//      the bid site shows job-less notices (rebuilt bundle, old bundle stub kept)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're_test' });
delete process.env.PORTAL_MAIL_OFF;
globalThis.fetch = async (url) => { throw new Error('no network in this test: ' + String(url).slice(0, 60)); };
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const SN = require(FN + '/_lib/subnotify.js');
/* Wednesday Dec 9 2026 */
const AT = h => Date.parse('2026-12-09T06:00:00Z') + h * 3600e3;   /* h o'clock Central on Dec 9 (CST = UTC−6) */
const W = { now: AT(10), set: null, st: null, portal: [], mail: [], text: [], accounts: { 'acct@demo.test': { id: 'u_acct', approved: true }, 'bidder@demo.test': { id: 'ub', approved: true }, 'notbidding@demo.test': { id: 'un', approved: true } } };
Object.assign(SN._D, {
  now: () => W.now, readSettings: async () => W.set, writeSettings: async v => { W.set = JSON.parse(JSON.stringify(v)); return { ok: true }; },
  state: async () => W.st, cas: async fn => { const v = fn(W.st == null ? null : JSON.parse(JSON.stringify(W.st))); if (v !== undefined) W.st = v; return { ok: true }; },
  account: async e => W.accounts[e] || null, portal: async r => { W.portal.push(r); return true; },
  sendMail: async (to, subject, html) => { W.mail.push({ to, subject, html, via: 'default' }); return true; },
  sendText: async (ph, body) => { W.text.push({ ph, body, via: 'default' }); return { ok: true }; },
  optouts: async () => ({}), mailHtml: (t, lines, b) => '<div><h2>' + t + '</h2>' + lines.map(l => '<p>' + l + '</p>').join('') + (b ? '<a href="' + b.href + '">' + b.label + '</a>' : '') + '</div>'
});
function reset(o){ o = o || {}; W.now = o.now || AT(10); W.set = o.set || null; W.st = null; W.portal = []; W.mail = []; W.text = []; SN._reset(); }
const mailFn = async (to, subject, html) => { W.mail.push({ to, subject, html, via: 'caller' }); return true; };
const textFn = async (ph, body) => { W.text.push({ ph, body, via: 'caller' }); return { ok: true }; };
const D = SN.DEF;

/* ── A. the rule ── */
const t0 = AT(10);
ok('A1 bid invite to a sub GrayCo picked → urgent; a mass "new public bid" → not', SN.urgent('bid_invite', { picked: true }, D, t0) && !SN.urgent('bid_invite', { mass: true }, D, t0) && !SN.urgent('bid_new_public', {}, D, t0));
ok('A2 bid due: within 24 h AND bidding AND no bid → urgent; 30 h out, not bidding, or already bid → not',
  SN.urgent('bid_due', { hoursLeft: 5, bidding: true }, D, t0) && !SN.urgent('bid_due', { hoursLeft: 30, bidding: true }, D, t0) && !SN.urgent('bid_due', { hoursLeft: 5, bidding: false }, D, t0) && !SN.urgent('bid_due', { hoursLeft: 5, bidding: true, submitted: true }, D, t0));
ok('A3 addendum changing scope / due on a bid they are bidding → urgent; not bidding → not', SN.urgent('addendum', { bidding: true, scopeChanged: true }, D, t0) && SN.urgent('addendum', { bidding: true, dueChanged: true }, D, t0) && !SN.urgent('addendum', { bidding: false, scopeChanged: true }, D, t0) && !SN.urgent('addendum', { bidding: true }, D, t0));
ok('A4 award → urgent; not awarded / job lost, Q&A, bid note, bid update, plans posted → not', SN.urgent('award', {}, D, t0) && ['not_awarded', 'qa_answer', 'bid_note', 'bid_update', 'plans_posted'].every(k => !SN.urgent(k, {}, D, t0)));
ok('A5 schedule change for work within 72 h → urgent; 4 days out → not; a schedule reminder / message / site note / scope sent → not',
  SN.urgent('schedule_change', { workAt: new Date(t0 + 48 * 3600e3).toISOString() }, D, t0) && !SN.urgent('schedule_change', { workAt: new Date(t0 + 96 * 3600e3).toISOString() }, D, t0) && ['schedule_reminder', 'message', 'scope_sent', 'sign_request', 'materials'].every(k => !SN.urgent(k, {}, D, t0)));
ok('A6 paper expired / within 7 days → urgent (SUBREVIEW), 14 days → portal; expiring in 30 days, denied, W-9 / COI request → portal only', SN.urgent('paper_expired', { days: -1 }, D, t0) && SN.urgent('paper_expired', { days: 0 }, D, t0) && SN.urgent('paper_expired', { days: 5 }, D, t0) /* SUBREVIEW 12/14: 7 days before → e-mail */ && !SN.urgent('paper_expired', { days: 14 }, D, t0) && ['paper_expiring', 'paper_denied', 'paper_request'].every(k => !SN.urgent(k, { days: 30 }, D, t0)));
ok('A7 payment problem and the lien waiver (needed to get paid) → urgent', SN.urgent('payment_problem', {}, D, t0) && SN.urgent('lien_waiver', {}, D, t0));
ok('A8 transactional (password reset, sign-up / sign-in code, approved, team join) → always; an unknown kind → never', ['password_reset', 'signup_confirm', 'signin_code', 'account_approved', 'team_join'].every(k => SN.urgent(k, {}, D, t0)) && !SN.urgent('whatever', {}, D, t0));
const off = SN.clean({ kinds: { award: false, message: true } });
ok('A9 the Owner\'s list decides: award switched off → portal only; message switched on → urgent', !SN.urgent('award', {}, off, t0) && SN.urgent('message', {}, off, t0));
ok('A10 quiet hours 6 PM – 7 AM Central', SN.quiet(AT(18), D) && SN.quiet(AT(23), D) && SN.quiet(AT(0) + 5 * 3600e3, D) && !SN.quiet(AT(7), D) && !SN.quiet(AT(17), D));

/* ── B. every kind: portal always, e-mail only when urgent ── */
const CTX = { bid_invite: { picked: true }, bid_due: { hoursLeft: 3, bidding: true }, addendum: { bidding: true, scopeChanged: true }, schedule_change: { workAt: new Date(AT(10) + 24 * 3600e3).toISOString() }, paper_expired: { days: -2 } };
const rows = [];
for (const k of SN.KINDS.map(x => x[0])) {
  reset();
  const r = await SN.send({ kind: k, to: 'sub' + rows.length + '@demo.test', subId: 'S' + rows.length, subject: 'Notice ' + k, html: '<p>Notice ' + k + '</p>', ctx: CTX[k] || {}, jobId: 'J1', send: mailFn });
  rows.push({ k, urgent: r.urgent, portal: W.portal.length, mail: W.mail.length, gate: r.mail });
}
const want = { bid_invite: 1, bid_due: 1, addendum: 1, award: 1, schedule_change: 1, paper_expired: 1, payment_problem: 1, lien_waiver: 1, bid_intent: 1 /* INVONCE: the one "Are you bidding?" nudge is on the urgent list */ };
ok('B1 every one of the ' + rows.length + ' kinds lands in the portal (one 🔔 row each)', rows.every(x => x.portal === 1), rows.filter(x => x.portal !== 1));
ok('B2 the e-mail goes ONLY for the urgent ones (' + Object.keys(want).join(', ') + ')', rows.every(x => (x.mail === 1) === !!want[x.k] && (x.gate === 'sent') === !!want[x.k] && (want[x.k] || x.gate === 'portal')), rows);
reset();
await SN.send({ kind: 'qa_answer', to: 'acct@demo.test', subject: 'Answer', html: '<p>Answer <b>here</b></p>', jobId: 'J9', link: 'https://bids.grayco-cs.com/?open=J9', send: mailFn });
const pr = W.portal[0] || {};
ok('B3 the portal row: the sub\'s bid-site account, the job, the words (no HTML), the link, not urgent, unread', pr.userId === 'u_acct' && pr.jobId === 'J9' && pr.body === 'Answer here' && pr.title === 'Answer' && pr.link === 'https://bids.grayco-cs.com/?open=J9' && pr.urgent === false && pr.readAt === '' && /^sn:/.test(pr.step) && W.mail.length === 0, pr);
reset();
await SN.send({ kind: 'qa_answer', to: 'acct@demo.test', subject: 'Answer', html: '<p>x</p>', jobId: 'J9', ref: 'q1', send: mailFn });
await SN.send({ kind: 'qa_answer', to: 'acct@demo.test', subject: 'Answer', html: '<p>x</p>', jobId: 'J9', ref: 'q1', send: mailFn });
ok('B4 the same notice twice → the same portal row (one id)', W.portal.length === 2 && W.portal[0].id === W.portal[1].id);
reset();
const tr = await SN.send({ kind: 'password_reset', to: 'acct@demo.test', subject: 'Reset', html: '<p>r</p>', send: mailFn });
ok('B5 transactional (password reset) → sent at once, no portal row', tr.mail === 'sent' && W.mail.length === 1 && W.portal.length === 0, tr);
reset();
const pd = await SN.send({ kind: 'message', to: 'acct@demo.test', subject: 'Msg', html: '<p>m</p>', portalDone: true, send: mailFn });
ok('B6 portalDone (the sender\'s own portal copy: the thread, the banner) → no second row, still no e-mail', W.portal.length === 0 && W.mail.length === 0 && pd.mail === 'portal' && SN.handled(pd), pd);
reset();
const tx = await SN.send({ kind: 'message', phone: '9015550101', text: 'hello', portalDone: true, sendText: textFn });
const tx2 = await SN.send({ kind: 'schedule_change', ctx: { hoursLeft: 20 }, phone: '9015550102', text: 'moved', portalDone: true, sendText: textFn });
ok('B7 a text: not urgent → no text; urgent (schedule change tomorrow) → texted', tx.text === 'portal' && tx2.text === 'sent' && W.text.length === 1 && W.text[0].ph === '9015550102');
const ret = await SN.mail('award', 'acct@demo.test', 'Awarded', '<p>a</p>', { send: mailFn });
const ret2 = await SN.mail('not_awarded', 'acct@demo.test', 'Not awarded', '<p>n</p>', { send: mailFn });
ok('B8 mail() answers like the old sendMail: true when an e-mail went now, false when portal only', ret === true && ret2 === false);

/* ── C. the daily cap ── */
reset();
const c1 = await SN.send({ kind: 'award', to: 'cap@demo.test', subId: 'SC', subject: 'You got the job A', html: '<p>A</p>', send: mailFn });
const c2 = await SN.send({ kind: 'paper_expired', ctx: { days: -1 }, to: 'cap@demo.test', subId: 'SC', subject: 'Your COI expired', html: '<p>B</p>', send: mailFn });
const c3 = await SN.send({ kind: 'bid_invite', ctx: { picked: true }, to: 'cap@demo.test', subId: 'SC', subject: 'Invited: Job C', html: '<p>C</p>', send: mailFn });
/* BIDPATH SUB3 (owner 12/16: "Emails to subs only go 3 a day — group notifications together, max 3 a day"): was one a day */
ok('C1 three urgent notices the same day (10 AM): the first two e-mailed, the third waits for the grouped e-mail at 4 PM', c1.mail === 'sent' && c2.mail === 'sent' && c3.mail === 'queued' && c3.held === 'grouped' && Date.parse(c3.sendsAt) === AT(16) && W.mail.length === 2, [c1.mail, c2.mail, c3.mail, c3.sendsAt]);
const f0 = await SN.flush();
ok('C2 the hourly run before 4 PM: nothing more yet', f0.mailed === 0 && f0.waiting === 1 && W.mail.length === 2, f0);
W.now = AT(16) + 2 * 60e3;
const f1 = await SN.flush();
const b = W.mail[2] || {};
ok('C3 4 PM: the waiting one goes — the 3rd e-mail of the day', f1.mailed === 1 && W.mail.length === 3 && b.to === 'cap@demo.test' && /Invited: Job C/.test(b.subject + b.html), { f1, b });
const f2 = await SN.flush();
ok('C4 the queue is empty after it; a second run sends nothing', f2.mailed === 0 && W.mail.length === 3 && (W.st.q || []).length === 0);
const c4 = await SN.send({ kind: 'award', to: 'cap@demo.test', subject: 'Another award', html: '<p>D</p>', send: mailFn });
ok('C5 3 gone today — a new urgent one waits for tomorrow\'s 7 AM group (never a 4th today)', c4.mail === 'queued' && c4.held === 'grouped' && Date.parse(c4.sendsAt) === AT(7) + 864e5 && W.mail.length === 3, c4);
const c5 = await SN.send({ kind: 'award', to: 'other@demo.test', subject: 'Award', html: '<p>E</p>', send: mailFn });
ok('C6 the cap is per sub: another sub gets theirs', c5.mail === 'sent');
reset({ set: { cap: 2 } });
const k1 = await SN.send({ kind: 'award', to: 'cap2@demo.test', subject: 'A', html: '<p>A</p>', send: mailFn }), k2 = await SN.send({ kind: 'award', to: 'cap2@demo.test', subject: 'B', html: '<p>B</p>', send: mailFn }), k3 = await SN.send({ kind: 'award', to: 'cap2@demo.test', subject: 'C', html: '<p>C</p>', send: mailFn });
ok('C7 e-mails: 2 now, the 3rd grouped (the Owner\'s cap setting is for texts now)', k1.mail === 'sent' && k2.mail === 'sent' && k3.mail === 'queued');

/* ── D. quiet hours ── */
reset({ now: AT(20) });
const q1 = await SN.send({ kind: 'payment_problem', to: 'night@demo.test', subject: 'Payment problem at night', html: '<p>N</p>', send: mailFn });   /* patch INVITEHOLD (owner 12/10): a BID-SITE notice (award, invite …) now waits for 7 AM — e-mail too (test_INVITEHOLD_fn.mjs); every other urgent e-mail still goes at once */
const q2 = await SN.send({ kind: 'schedule_change', ctx: { hoursLeft: 12 }, phone: '9015550103', text: 'Tomorrow moved to 9 AM', portalDone: true, sendText: textFn });
ok('D1 8 PM: an urgent text waits (no texts 6 PM – 7 AM); an urgent e-mail goes at once', q1.mail === 'sent' && q2.text === 'queued' && W.mail.length === 1 && W.text.length === 0, [q1, q2]);
const q3 = await SN.send({ kind: 'password_reset', to: 'night@demo.test', subject: 'Reset', html: '<p>r</p>', send: mailFn });
ok('D2 …a password reset goes at once too (they just asked; transactional, never capped)', q3.mail === 'sent' && W.mail.length === 2);
const fq = await SN.flush();
ok('D3 the hourly run at 8 PM sends nothing (quiet)', fq.quiet === true && W.mail.length === 2 && W.text.length === 0);
W.now = AT(6) + 864e5;   /* Thursday 6 AM — still quiet */
ok('D4 6 AM: still quiet', (await SN.flush()).quiet === true && W.text.length === 0);
W.now = AT(7) + 864e5 + 5 * 60e3;
const fm = await SN.flush();
ok('D5 7:05 AM: the waiting text goes', fm.mailed === 0 && fm.texted === 1 && W.text[0].ph === '9015550103', fm);
reset({ now: AT(19), set: { quietFrom: 21, quietTo: 6 } });
const q4 = await SN.send({ kind: 'award', to: 'late@demo.test', subject: 'A', html: '<p>A</p>', send: mailFn });
ok('D6 the Owner can move quiet hours (9 PM – 6 AM): 7 PM sends', q4.mail === 'sent');

/* ── E. no portal account; the settings ── */
reset();
const n1 = await SN.send({ kind: 'qa_answer', to: 'nobody@demo.test', subject: 'Answer', html: '<p>a</p>', send: mailFn });
ok('E1 a person with no portal account at all → the e-mail anyway (the portal cannot reach them) — and the note kept by e-mail', n1.mail === 'sent' && /no portal account/.test(n1.why) && W.portal[0].userId === 'e:nobody@demo.test', n1);
const n2 = await SN.send({ kind: 'qa_answer', to: 'acct@demo.test', subject: 'Answer', html: '<p>a</p>', send: mailFn });
ok('E2 …someone with an account → portal only', n2.mail === 'portal');
reset({ set: { noPortalMail: false } });
const n3 = await SN.send({ kind: 'qa_answer', to: 'nobody@demo.test', subject: 'Answer', html: '<p>a</p>', send: mailFn });
ok('E3 the Owner can switch that off → portal only', n3.mail === 'portal' && W.mail.length === 0);
reset();
const sv = await SN.save({ kinds: { award: false, message: true, bogus: true }, quietFrom: 99, cap: 9 }, 'owner@grayco-cs.com');
ok('E4 save(): kinds kept, unknown kinds dropped, bad hours / cap → defaults, who / when stamped', sv.kinds.award === false && sv.kinds.message === true && sv.kinds.bogus === undefined && sv.quietFrom === 18 && sv.cap === 1 && W.set.setBy === 'owner@grayco-cs.com');
const aw = await SN.send({ kind: 'award', to: 'acct@demo.test', subject: 'A', html: '<p>A</p>', send: mailFn });
ok('E5 after the save: award is portal only', aw.mail === 'portal' && W.mail.length === 0);
const v = await SN.view();
ok('E6 view(): the list with labels / rules / defaults, quiet hours, cap, who changed it — never an address', v.kinds.length === SN.KINDS.length && v.kinds.find(k => k.kind === 'award').on === false && v.kinds.find(k => k.kind === 'award').dflt === true && v.setBy === 'owner@grayco-cs.com' && !/@demo\.test/.test(JSON.stringify(v)));

/* ── F. wired senders ── */
reset();
const HUB = require(FN + '/subportal.js')._hub;
const ROWS = { users: [{ id: 'ub', data: { id: 'ub', role: 'sub', email: 'bidder@demo.test', approved: true } }, { id: 'un', data: { id: 'un', role: 'sub', email: 'notbidding@demo.test', approved: true } }],
  intents: [{ id: 'J1__ub', job_id: 'J1', user_id: 'ub', data: { jobId: 'J1', userId: 'ub', userEmail: 'bidder@demo.test', intent: 'yes' } }],
  invites: [{ id: 'i1', job_id: 'J1', email: 'bidder@demo.test', data: {} }, { id: 'i2', job_id: 'J1', email: 'notbidding@demo.test', data: {} }],
  bids: [{ id: 'b1', job_id: 'J1', data: { userId: 'ub', userEmail: 'bidder@demo.test', accepted: false } }], mquotes: [], settings: [] };
const HMAIL = [];
Object.assign(HUB, {
  listRows: async f => { const col = (f.find(x => x[0] === 'collection') || [])[1]; return (ROWS[col] || []).filter(r => f.every(x => x[0] === 'collection' || (x[0] === 'job_id' ? r.job_id === x[1] : x[0] === 'email' ? (r.data.email || r.email) === x[1] : x[0] === 'user_id' ? r.user_id === x[1] : true))); },
  getRow: async () => null, upsertRows: async rows => { rows.forEach(r => W.portal.push(Object.assign({ col: r.collection }, r.data))); return true; },
  sendMail: async (to, subject, html) => { HMAIL.push({ to, subject }); return true; }
});
const realEq = HUB.eq; HUB.eq = (k, v) => [k, v];
const BM = require(FN + '/_lib/bidmail.js');
const notWon = await BM.accepted({ id: 'J1', title: 'Demo Clinic' }, 'bidder@demo.test', false);
ok('F1a their bid was picked but we have not won the job: nothing goes to them (owner 12/23, patch AWARDWON)', notWon.sent === false && notWon.held === true && HMAIL.length === 0, notWon);
const acc = await BM.accepted({ id: 'J1', title: 'Demo Clinic', status: 'won' }, 'bidder@demo.test', false);
ok('F1 bid site: "your bid was accepted" (award) → e-mailed + in the portal', acc.sent === true && HMAIL.length === 1 && W.portal.some(p => p.step === 'sn:award'), { acc, HMAIL });
HMAIL.length = 0; W.portal = [];
const won = await BM.result({ id: 'J1', title: 'Demo Clinic' }, 'won');
/* owner 12/14: no "not selected" notes to losing bidders at all (not even in the portal) */
ok('F2 bid site: "we won — your bid was not used" → nothing sent to the losing bidders (owner 12/14), no e-mail', won.sent === 0 && won.off === true && HMAIL.length === 0 && !W.portal.some(p => p.step === 'sn:not_awarded'), { won, HMAIL });
const bs = await BM.biddingSet('J1');
ok('F3 who is bidding a job: said ✋ I\'m bidding or already bid', bs['bidder@demo.test'] === true && !bs['notbidding@demo.test']);
HMAIL.length = 0; W.portal = []; W.st = null;   /* a new day for the cap */
const BP = require(FN + '/_lib/bp-notice.js');
const ap = await BP.onApproved({ meta: { jobId: 'J1', what: 'addendum', ref: '2', to: [{ email: 'bidder@demo.test', lang: 'en' }, { email: 'notbidding@demo.test', lang: 'en' }], en: { subject: 'Addendum #2 — Demo Clinic', html: '<p>Addendum</p>' } } });
ok('F4 an approved addendum: e-mailed to the sub who is bidding; the other sub sees it in the portal only', HMAIL.length === 1 && HMAIL[0].to === 'bidder@demo.test' && ap.ok && ap.portalOnly === 1 && W.portal.some(p => p.step === 'sn:addendum' && p.email === 'notbidding@demo.test'), { ap, HMAIL });
HMAIL.length = 0;
const up = await BP.onApproved({ meta: { jobId: 'J1', what: 'post', ref: 'p1', to: [{ email: 'bidder@demo.test', lang: 'en' }], en: { subject: 'Update from GrayCo — Demo Clinic', html: '<p>Parking moved</p>' } } });
ok('F5 an approved general update (not the due date) → portal only, even to a bidder (it is on the bid site\'s Messages)', HMAIL.length === 0 && up.ok && up.portalOnly === 1, { up, HMAIL });
HMAIL.length = 0;
await BP.onApproved({ meta: { jobId: 'J1', what: 'post', ref: 'p2', dueChanged: true, to: [{ email: 'bidder@demo.test', lang: 'en' }], en: { subject: 'Bid due date changed', html: '<p>due</p>' } } });
ok('F6 …a due-date change to a bidder → e-mailed (next day\'s cap — queued counts as going)', HMAIL.length === 1 || (W.st && (W.st.q || []).some(x => x.key === 'bidder@demo.test')), HMAIL);
HUB.eq = realEq;
/* the sub portal thread */
reset();
const TH = require(FN + '/_lib/subthread.js'), TM = [], TT = [];
const thd = (sub) => ({ crmData: async () => ({}), subById: () => sub, core: () => ({ kvListUpdate: async () => ({ ok: true }) }), dbGet: async () => [], subLinkCreate: async () => ({ token: 'tok' }), linkFor: t => 'https://portal.grayco-cs.com/#t=' + t,
  jobTagOf: () => 'PO 1', okEmail: e => /@/.test(e), mailHtml: (sj, b) => '<p>' + b + '</p>', sendMail: async (to, sj) => { TM.push({ to, sj }); return { ok: true }; }, textReady: () => true, phone10: p => String(p || '').replace(/\D/g, '').slice(-10), sendText: async (p, b) => { TT.push({ p, b }); return { ok: true }; }, now: () => W.now });
const sub = { id: 'S1', company: 'Demo Framing', email: 'framing@demo.test', phone: '901-555-0104' };
const m1 = await TH.after(thd(sub), { id: 'm1', pid: 'P1', subId: 'S1', side: 'gc', author: 'PM', text: 'Site note: gate code changed' });
ok('F7 sub portal thread: a message / site note → in the thread only (no e-mail, no text)', TM.length === 0 && TT.length === 0 && m1.gate && m1.gate.mail === 'portal', m1);
const m2 = await TH.after(thd(sub), { id: 'm2', pid: 'P1', subId: 'S1', side: 'gc', author: 'PM', text: '📅 GrayCo approved: Framing is now Dec 10', kind: 'schedule_change', ctx: { workAt: new Date(W.now + 20 * 3600e3).toISOString() } });
ok('F8 …a schedule change for work tomorrow → e-mail + text', TM.length === 1 && TT.length === 1 && m2.notified && m2.texted, m2);
const m3 = await TH.after(thd(Object.assign({}, sub, { id: 'S2', email: 'far@demo.test', phone: '9015550105' })), { id: 'm3', pid: 'P1', subId: 'S2', side: 'gc', text: '📅 moved', kind: 'schedule_change', ctx: { workAt: new Date(W.now + 10 * 864e5).toISOString() } });
ok('F9 …a schedule change for work 10 days out → thread only', TM.length === 1 && TT.length === 1 && m3.gate.mail === 'portal', m3);
/* papers: owner 12/14 — from 7 days before, care11 sends paper_expired (the sub's e-mail / text); further out it stays portal only */
reset();
const C11 = require(FN + '/_lib/care11.js');
ok('F10 care11 (paper expiry, 7 days before): the gate sees "expired" (owner 12/14) → the sub\'s e-mail / text (source wired)', fs.readFileSync(FN + '/_lib/care11.js', 'utf8').includes("kind = minDays <= 7 ? 'paper_expired' : 'paper_expiring'") && typeof C11 === 'object');
/* paper denied */
reset();
const DENY = require(FN + '/_lib/subdocdeny.js'), DM = [], DT = [];
const dr = await DENY.reject({ act: 'reject', subId: 'S7', kind: 'coi', reason: 'Expired', fileName: 'coi.pdf' }, { name: 'Office' }, { readsUpdate: async () => ({ ok: true }), hub: HUB, crmSubs: async () => [{ id: 'S7', name: 'Demo Paint', email: 'paint@demo.test', phone: '9015550106' }],
  sendMail: async (to) => { DM.push(to); return true; }, sendSms: async (p) => { DT.push(p); return { ok: true }; }, optout: async () => ({}), portalLink: async () => 'https://portal.grayco-cs.com/', bidsUrl: 'https://bids.grayco-cs.com', now: () => W.now }).catch(e => ({ error: e.message }));
ok('F11 a paper not accepted → shown in their portal; no e-mail, no text (not on the urgent list)', DM.length === 0 && DT.length === 0, { dr, DM, DT });
/* sources: every wired sender names its kind */
const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
const WIRED = [['_lib/bidmail.js', ["'award'", "'not_awarded'", "'addendum'", "'bid_due'"]], ['_lib/bidinvite.js', ["'bid_invite'"]], ['bid-hub.js', ["'award'", "'not_awarded'", "'bid_note'"]], ['_lib/bp-notice.js', ["'addendum'", "'bid_update'"]],
  ['subportal.js', ["'qa_answer'", "'plans_posted'", "'message'", "'signup_confirm'", "'password_reset'", "'account_approved'", "'team_join'"]], ['_lib/subthread.js', ["'message'"]], ['_lib/schedsync.js', ["'schedule_change'"]], ['_lib/subsched.js', ["'schedule_change'"]],
  ['_lib/subauto.js', ["'paper_expired'", "'paper_expiring'"]], ['_lib/care11.js', ["'paper_expired'", "'paper_expiring'"]], ['_lib/paperwait.js', ["'paper_request'"]], ['_lib/subdocdeny.js', ["'paper_denied'"]], ['_lib/subsign.js', ["'sign_request'"]],
  ['_lib/lien.js', ["'lien_waiver'"]], ['portal-access.js', ["'scope_sent'"]], ['sub-texts.js', ["'schedule_reminder'"]], ['_lib/bidnote.js', ["'bid_note'"]], ['sub-accounts.js', ["'password_reset'"]]];
const miss = []; WIRED.forEach(([f, ks]) => { const t = src(f); ks.forEach(k => { if (!t.includes(k)) miss.push(f + ' ' + k); }); if (!/_lib\/(schedsync|subsched)\.js/.test(f) && !t.includes('subnotify')) miss.push(f + ' (no gate)'); });   /* schedsync / subsched go through the thread (subthread.js) */
ok('F12 every sub sender goes through the gate with its kind (' + WIRED.length + ' files)', miss.length === 0, miss);
ok('F13 every kind a sender uses is on the list (or transactional)', WIRED.every(([f, ks]) => ks.every(k => { const kk = k.replace(/'/g, ''); return SN.BY[kk] || SN.TRANSACTIONAL[kk]; })));
ok('F14 the hourly run is scheduled (netlify.toml) and refuses anything but the schedule', /\[functions\."sub-notify-scheduled"\]/.test(fs.readFileSync(path.join(BUILD, 'netlify.toml'), 'utf8')) && (await require(FN + '/sub-notify-scheduled.js').handler({ body: '' })).statusCode === 403);

/* ── G. the CRM page, the server op, the bid site ── */
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-subquiet">'), blk = i0 > -1 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok('G1 index.html: the marker and ⚙ Admin → 📬 Urgent for subs (after ⚡ Automations)', html.includes('__GC_PATCH_SUBQUIET__') && blk.includes("id: 'suburgent', after: 'automations'") && blk.includes("op: 'suburgent'"));
ok('G2 the tab: no popups (alert / confirm / prompt), no navy, Owner / executive by role (no names)', blk && !/\b(alert|confirm|prompt)\(/.test(blk) && !/#0F1D2F|#140665|#1e3a8a|navy/i.test(blk) && blk.includes('isAdmin()') && !/Wesley|Glenn/i.test(blk));
ok('G3 the automations rows on the page say they go through the gate (word for word with automations.js)', /* SUBREVIEW / SCHEDREVIEW (owner 12/13–14) rewrote three of these rows (one expiry system; schedule texts opt-in) — their tag now names that patch */
  Object.entries({ sub_doc_expiry: 'SUBREVIEW', coi_requests: 'SUBREVIEW', sub_schedule_texts: 'SCHEDREVIEW', sub_firstday_text: 'SUBQUIET' }).every(([k, tag]) => { const l = src('_lib/automations.js').split('\n').find(x => x.startsWith("  ['" + k + "',")); return l && l.includes(tag) && html.includes(l); }) && html.includes(src('_lib/automations.js')));
{
  const tmp = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'sq-')), 'index.html'); fs.writeFileSync(tmp, html);
  const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUBQUIET.py'), tmp], { encoding: 'utf8' });
  ok('G4 patch_SUBQUIET.py again → "already patched", the file unchanged', /already patched/.test(out) && fs.readFileSync(tmp, 'utf8') === html, out);
}
const au = src('automations.js');
ok('G5 server op suburgent: anyone on staff reads (never an address); saving needs the admin role (Owner / executive)', au.includes("body.op === 'suburgent'") && au.includes("if (!adm) return J(403") && au.includes("require('./_lib/staff-role.js').isAdmin(who)"));
const app = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8'), idx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8');
const bundle = (/assets\/(index-[^"]+\.js)/.exec(idx) || [])[1] || '', bsrc = bundle ? fs.readFileSync(path.join(BUILD, 'subportal/assets', bundle), 'utf8') : '';
ok('G6 bid site 🔔 Reminders: job-less notices (papers, payment) show too, with their link — in the source and the built bundle', app.includes('!n.jobId || (jobs || []).some') && bsrc.includes('data-bidreminder-open') && bsrc.length > 100000, bundle);
ok('G7 the previous bundle name is kept as a stub (an open tab / home-screen app reloads)', fs.existsSync(path.join(BUILD, 'subportal/assets/index-Bgud4HyX.js')) && /OLD bundle name/.test(fs.readFileSync(path.join(BUILD, 'subportal/assets/index-Bgud4HyX.js'), 'utf8')));
const BI = src('_lib/bidintent.js');
ok('G8 the sub\'s notices: job-less ones kept, and ones saved by e-mail before they had an account', BI.includes("!s(n.jobId) || ok[s(n.jobId)]") && BI.includes("'e:' + low(email)"));
ok('G9 the gate never adds customer data: it only uses the addresses / numbers the sender passes (no CRM customer read in subnotify.js)', !/projects|customer|client/i.test(src('_lib/subnotify.js').replace(/Never a customer[^\n]*/g, '').replace(/never a customer/gi, '')), '');

const bad = R.filter(x => !x).length;
console.log(bad ? bad + ' FAILED of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(bad ? 1 : 0);
