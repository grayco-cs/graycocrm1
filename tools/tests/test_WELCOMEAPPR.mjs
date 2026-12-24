// test_WELCOMEAPPR.mjs [build-dir] [shot-dir] — patch WELCOMEAPPR (owner 12/15: "Let the welcome to Grayco texts and customer portals send
// out but keep all other auto texts and emails until January 1 … as approvals to admin … for the jobs that customers are using portal make
// sure extra for the pm to use it").
// Offline: the customer-portal world (custportal_world.mjs — in-memory Supabase, Resend recorded, never sent); made-up people and jobs only.
//   A  server: a new job's portal invite and the "Welcome to GrayCo" message → an ✅ Approvals card for an admin, NOT sent (data-entry mode
//      on); Approve (day) → sent; Approve at night → scheduled, sent at 7 AM; Don't send → kept as rejected (archived, never deleted);
//      every other automatic customer text / e-mail stays paused; a keyed-in job makes no card; the PM and a superintendent cannot approve
//      it (an admin or the office may — owner answer 12/15); from Jan 1 the normal rules again.
//   A9 a new customer's job reaching estimating / a staff "Send welcome" → a welcome card too (not for keyed-in jobs or known customers).
//   A10 item 4: another customer card approved in data-entry mode is "✅ Approved — held until Jan 1 (data-entry mode)", never "sent";
//      it never goes (owner 12/24: nothing from before January 4 is sent): kept with the reason, one list for the office.
//   B  page (desktop 1440 + phone 390): the 👷 PM panel on a portal job (not on a job whose customer never signed in, not for a
//      superintendent), its quick actions open the existing tools, the To-Do nudge, the ✅ Approvals row shows the job + message, fits 390.
// Failure details never print a customer's phone or e-mail.
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs'; import os from 'os';
import { fileURLToPath, pathToFileURL } from 'url';
process.env.PORTAL_INVITE_ON_ENTRY = '1';   /* CUSTTEXT3 (owner 12/17): no portal-link message on entry by default — this test keeps checking the old path behind its switch */
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/welcomeappr';
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?[\d-]{10,12}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 700);
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + redact(info) : '')); } };

const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const FN = W.FNDIR;
const C = require(path.join(FN, 'portal.js'))._core;
const P = require(path.join(FN, '_lib/pause.js'));
const GL = require(path.join(FN, '_lib/golive.js'));
const CQ = require(path.join(FN, '_lib/custquiet.js'));
const AUTO = require(path.join(FN, '_lib/automations.js'));
const S = W.S;
const NORA = 'nora.newman@example.com', OTTO = 'otto.other@example.com';
const AQ = () => { const v = W.get('gc_approval_queue'); return Array.isArray(v) ? v : (v && Array.isArray(v.v) ? v.v : []); };
const card = id => AQ().find(x => x.id === id);
const mailsTo = e => W.RESEND.filter(m => m && [].concat(m.to || []).join(',').toLowerCase().includes(e));
W.STAFF_TOKENS['Bearer good-super'] = 'super.sample@grayco-cs.com';
W.STAFF_TOKENS['Bearer good-office'] = 'office.sample@grayco-cs.com';
const appr = (tok, op, id, extra) => W.handlerCall('portal', Object.assign({ action: 'approval', op, id }, extra || {}), { Authorization: 'Bearer ' + tok });
function job(id, name, client, email, extra){ return Object.assign({ id, name, client, clientEmail: email, clientPhone: '901-555-01' + String(id.length).padStart(2, '0'), address: '7 ' + name + ' Ln, Memphis, TN 38103', pm: S.pm.name, status: 'bidding', createdAt: new Date(Date.now() - 3600e3).toISOString(), created: new Date().toISOString().slice(0, 10) }, extra || {}); }
function world(){
  W.seedSample({ photos: 5, crmDocs: false });
  W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'admin.sample@grayco-cs.com' });
  const ps = W.get('projects');
  ps.push(job('PNEW1', 'Newman Kitchen', 'Nora Newman', NORA), job('PNEW2', 'Other Porch', 'Otto Other', OTTO), job('POLD1', 'Oldfield Roof', 'Olga Oldfield', 'olga.oldfield@example.com', { dataEntry: true }));
  W.put('projects', ps);
  const us = W.get('users'); us.push({ id: 'U9', name: 'Sam Super', email: 'super.sample@grayco-cs.com', role: 'Superintendent', active: true }, { id: 'U8', name: 'Olive Office', email: 'office.sample@grayco-cs.com', role: 'Office', active: true }); W.put('users', us);
  W.TABLES.gc_staff.push({ email: 'office.sample@grayco-cs.com', name: 'Olive Office', role: 'office', active: true });
  W.TABLES.gc_staff.push({ email: 'super.sample@grayco-cs.com', name: 'Sam Super', role: 'staff', active: true });
  W.resetCaches(); P.reset(); try { AUTO._t.reset(); } catch (e) {}
}

console.log('A1 before Jan 1, data-entry mode ON: the portal invite → an admin approval card, nothing sent');
W.setAt('2026-12-15T16:00:00Z');   /* Tue 10:00 AM Central */
world();
ok(await P.isPaused({ fresh: true }), 'data-entry mode is on');
ok(GL.welcomeApprOn() === true, 'the exception is on before Jan 1');
let r = await C.sendLink('PNEW1', {}, 'auto: new job');
let inv = card('appr_link_PNEW1');
ok(r && r.ok && r.todo && r.approval, 'sendLink answers "waiting for approval"', r);
ok(inv && inv.status === 'waiting' && inv.kind === 'portal_link' && JSON.stringify(inv.steps) === '["admin"]' && inv.meta.welcomeAppr === true && !inv.meta.adminOnly, 'one waiting portal_link card, admin step only, marked', inv && { steps: inv.steps, meta: inv.meta, status: inv.status });
ok(inv && /Newman Kitchen/.test(inv.title + inv.jobName) && /GrayCo Portal/.test(inv.text || inv.html), 'the card carries the job and the message text', inv && inv.title);
ok(mailsTo(NORA).length === 0, 'nothing was e-mailed to the customer');
r = await C.sendLink('PNEW1', {}, 'auto: new job');
ok(AQ().filter(x => x.id === 'appr_link_PNEW1').length === 1, 'asked again → still one card (no duplicate)');
r = await C.sendLink('POLD1', {}, 'auto: new job');
ok(r.skipped && /keyed-in|imported/.test(r.skipped) && !card('appr_link_POLD1'), 'a keyed-in (data-entry) job makes no card', r);

console.log('A2 the "Welcome to GrayCo" message (welcome.js send path) → an admin card, nothing sent');
const welcomeMail = { from: 'GrayCo Construction Services <portal@grayco-cs.com>', to: [NORA], subject: 'Welcome to GrayCo, Nora', html: '<p>Hi Nora, welcome to GrayCo! Your project page: https://portal.grayco-cs.com/#t=abc. Your PM is Dana Rivers.</p>', text: 'Hi Nora, welcome to GrayCo! Your project page: https://portal.grayco-cs.com/#t=abc. Your PM is Dana Rivers.' };
const sendW = () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer re_test_only', 'Content-Type': 'application/json' }, body: JSON.stringify(welcomeMail) });
const wr = await GL.auto('welcome_welcome', () => CQ.run('customer', sendW, { apptWelcome: 'wi_t1' }), { pid: 'PNEW1', jobName: 'Newman Kitchen', key: 'wi_t1' });
const wc = AQ().find(x => x.kind === 'customer_welcome' && x.jobId === 'PNEW1');
ok(wr && wr.ok && wc && wc.status === 'waiting' && wc.meta.welcomeAppr === true && wc.meta.preselect === true && require(path.join(FN, '_lib/apprrisk.js')).riskOf(wc).level === 'low' && wc.officeOk === true, 'the welcome becomes a waiting card for an admin or the office (Low risk, pre-selected)', wc && wc.meta);
ok(wc && /welcome to GrayCo/i.test(wc.text + wc.html) && wc.jobName === 'Newman Kitchen', 'the card shows the message text and the job');
ok(mailsTo(NORA).length === 0, 'nothing was e-mailed');

console.log('A3 every OTHER automatic customer text / e-mail stays paused');
const n0 = W.RESEND.length, aq0 = AQ().length;
const other = await GL.auto('final_reminder', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'billing@grayco-cs.com', to: [NORA], subject: 'Reminder', html: '<p>x</p>' }) }), { pid: 'PNEW1' });
ok(P.heldAnswer(other) && W.RESEND.length === n0 && AQ().length === aq0, 'a final-invoice reminder: skipped by data-entry mode (no send, no card)');
const appt = await GL.auto('welcome_appt', () => CQ.run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ to: [NORA], subject: 'Your appointment', html: '<p>x</p>' }) })), { pid: 'PNEW1' });
ok(P.heldAnswer(appt) && W.RESEND.length === n0 && AQ().length === aq0, 'an appointment notice (not the welcome) stays paused');
const sms = await fetch('https://api.twilio.com/2010-04-01/Accounts/ACx/Messages.json', { method: 'POST', body: 'To=%2B19015550199&Body=hi' });
ok(P.heldAnswer(sms), 'an automatic customer text stays paused');
const fake = await CQ.run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: [NORA], subject: 'x', html: 'x' }) }), { welcomeAppr: 'forged' });
ok(P.heldAnswer(fake) === false && W.RESEND.length === n0 + 1, '(the pass works only through a send that carries it — portal.js gives it to an approved welcome / invite card only)');
W.RESEND.pop();
C.queueApproval && await C.queueApproval({ id: 'appr_other_1', kind: 'payment_reminder', pid: 'PNEW1', jobName: 'Newman Kitchen', pm: null, to: NORA, subject: 'Payment reminder', html: '<p>Reminder</p>', attachments: [], meta: {} });
r = await appr('good-admin', 'approve', 'appr_other_1');
ok(mailsTo(NORA).length === 0, 'an admin approving another customer card (payment reminder) still reaches nobody in data-entry mode (skipped by the pause)', r.data && (r.data.error || r.status));
const o1 = card('appr_other_1');
ok(r.status === 200 && r.data.held === true && r.data.sent === false && o1.status === 'scheduled' && o1.pauseHeld === true && o1.heldSay === '✅ Approved, but not sent: messages to customers start January 4 and nothing from before goes out. Send it again then if it is still needed' && !o1.sentAt, 'item 4: it is NOT marked sent, and the words say so', o1 && { st: o1.status, held: o1.pauseHeld, say: o1.heldSay, data: r.data });
ok(o1 && o1.releaseAt === new Date(P.ENDS_AT).toISOString() && /but not sent: messages to customers start January 4/.test(JSON.stringify(o1.log || [])), 'it waits for the end of data-entry mode (logged on the card)', o1 && o1.releaseAt);
r = await appr('good-admin', 'approve', 'appr_other_1');
ok(r.status === 409 && /but not sent: messages to customers start January 4/.test(JSON.stringify(r.data)), 'a second tap says it is already approved and held', r.data);
let rel = await C.releaseScheduled({});
ok(rel.sent === 0 && card('appr_other_1').status === 'scheduled' && mailsTo(NORA).length === 0, 'a release run while data-entry mode is still on sends nothing', rel);

console.log('A4 who may approve (by role: an admin or the office)');
r = await appr('good-pm', 'approve', 'appr_link_PNEW1');
ok(r.status === 403 && card('appr_link_PNEW1').status === 'waiting', 'the job\'s PM cannot approve it (admin / office only)', r.status);
r = await appr('good-pm', 'reject', 'appr_link_PNEW1', { reason: 'x' });
ok(r.status === 403 && card('appr_link_PNEW1').status === 'waiting', 'the PM cannot decline it either', r.status);
r = await appr('good-super', 'approve', 'appr_link_PNEW1');
ok(r.status === 403 && card('appr_link_PNEW1').status === 'waiting', 'a superintendent cannot approve it', r.status);

console.log('A5 an admin approves (day) → sent, passing data-entry mode');
r = await appr('good-admin', 'approve', 'appr_link_PNEW1');
ok(r.status === 200 && r.data.sent === true && card('appr_link_PNEW1').status === 'sent', 'Approve & send → sent', r.data);
const im = mailsTo(NORA);
ok(im.length === 1 && /GrayCo Portal|project page/i.test(im[0].subject) && /portal\.grayco-cs\.com|#t=/.test(im[0].html), 'exactly one invite e-mail with the portal link reached the customer', im.map(m => m.subject));
ok(await P.isPaused({ fresh: true }), 'data-entry mode is still on');

console.log('A6 approved at night → waits for 7 AM, then goes once');
W.setAt('2026-12-16T03:30:00Z');   /* Tue 9:30 PM Central */
r = await appr('good-admin', 'approve', wc.id);
const wc2 = card(wc.id);
ok(r.status === 200 && r.data.scheduled === true && wc2.status === 'scheduled' && wc2.releaseAt === '2026-12-16T15:00:00.000Z', 'approved at 9:30 PM → scheduled for 9:00 AM', { st: wc2 && wc2.status, at: wc2 && wc2.releaseAt });
ok(mailsTo(NORA).length === 1, 'nothing more went out at night');
rel = await C.releaseScheduled({});
ok(rel.quiet === true && mailsTo(NORA).length === 1, 'a release run at night sends nothing');
W.setAt('2026-12-16T15:05:00Z');   /* Wed 9:05 AM Central */
rel = await C.releaseScheduled({});
ok(rel.sent === 1 && card(wc.id).status === 'sent' && mailsTo(NORA).some(m => /Welcome to GrayCo/.test(m.subject)), 'at 9 AM the welcome goes (once)', rel);
rel = await C.releaseScheduled({});
ok(rel.sent === 0 && mailsTo(NORA).length === 2, 'a second run sends nothing again');

console.log('A7 Don\'t send → archived (kept as rejected), never sent');
W.setAt('2026-12-16T16:00:00Z');
await C.sendLink('PNEW2', {}, 'auto: new job');
ok(card('appr_link_PNEW2') && card('appr_link_PNEW2').status === 'waiting', 'a second job → its own card');
ok(card('appr_link_PNEW2').officeOk === true, 'the invite card is the office\'s too (owner answer 12/15)');
r = await appr('good-office', 'reject', 'appr_link_PNEW2', { reason: 'not yet' });
ok(r.status === 200 && card('appr_link_PNEW2') && card('appr_link_PNEW2').status === 'rejected' && mailsTo(OTTO).length === 0, 'the office declines it → still on the list as rejected (archived), nothing sent', r.data);

console.log('A9 other welcome messages (a new customer\'s job reaching estimating, a staff "Send welcome") → cards too');
const WL = require(path.join(FN, '_lib/welcome.js'));
let tk = await WL.tick();
ok(tk.paused && tk.jobWelcome && tk.jobWelcome.armed, 'first paused sweep stamps the start (jobs already in the CRM never get one)', tk.jobWelcome);
const EVE = 'eve.estes@example.com', MIA = 'mia.manual@example.com';
{ const ps2 = W.get('projects'); const nowI = new Date(Date.now() + 1000).toISOString();
  ps2.push(job('PEST1', 'Estes Bath', 'Eve Estes', EVE, { status: 'estimating', createdAt: nowI, clientPhone: '' }), job('POLD2', 'Keyed Garage', 'Kim Keyed', 'kim.keyed@example.com', { status: 'estimating', createdAt: nowI, dataEntry: true, clientPhone: '' }),
    job('PEST2', 'Second Shed', 'Nora Newman', NORA, { status: 'estimating', createdAt: nowI, clientPhone: '' }), job('PMAN1', 'Manual Fence', 'Mia Manual', MIA, { status: 'bidding', createdAt: nowI, clientPhone: '' }));
  W.put('projects', ps2); W.resetCaches(); }
W.setAt(new Date(Date.now() + 5000).toISOString());
tk = await WL.tick();
const ec = AQ().find(x => x.kind === 'customer_welcome' && x.jobId === 'PEST1');
ok(!ec && !(tk.jobWelcome && tk.jobWelcome.queued), 'CUSTTEXT3 (owner 12/17): a new customer\'s job in Estimating → no welcome and no card (only an appointment / first photos / signing bring the ONE welcome)', { tk: tk.jobWelcome });
ok(mailsTo(EVE).length === 0, 'nothing was sent to that customer');
ok(!AQ().some(x => x.kind === 'customer_welcome' && (x.jobId === 'POLD2' || x.jobId === 'PEST2')), 'no card for a keyed-in (data-entry) job, nor for a customer we already have (another job)');
process.env.PORTAL_INVITE_ON_ENTRY = ''; r = await C.sendLink('PEST1', {}, 'auto: new job'); process.env.PORTAL_INVITE_ON_ENTRY = '1';
ok(!card('appr_link_PEST1') && /no portal-link message on entry/.test(String(r.skipped)), 'CUSTTEXT3: entering the job makes no portal-link message or card (the ONE welcome carries the link)', r);
tk = await WL.tick();
ok(AQ().filter(x => x.kind === 'customer_welcome' && x.jobId === 'PEST1').length === 0, 'the next sweep: still nothing');
ok(mailsTo(EVE).length === 0, 'nothing went to that customer');   /* CUSTTEXT3: no card to approve any more */
const man = await WL.manual({ pid: 'PMAN1' }, { admin: true, email: 'admin.sample@grayco-cs.com', name: 'Avery Admin' });
const mc = AQ().find(x => x.kind === 'customer_welcome' && x.jobId === 'PMAN1');
ok(mc && mc.status === 'waiting' && mc.meta.welcomeAppr === true && mailsTo(MIA).length === 0, 'a staff "Send welcome" in data-entry mode → a card, not sent', { man: man && { ok: man.ok, status: man.status, why: man.why }, mc: !!mc });

console.log('A10 item 4: held cards stay unsent when data-entry mode ends');
await C.queueApproval({ id: 'appr_other_2', kind: 'payment_reminder', pid: 'PNEW1', jobName: 'Newman Kitchen', pm: null, to: NORA, subject: 'Appointment Dec 20', html: '<p>See you Dec 20</p>', attachments: [], meta: { expiresAt: '2026-12-31T23:00:00Z', expireWhy: 'the appointment time passed' } });
r = await appr('good-admin', 'approve', 'appr_other_2');
ok(r.data.held === true && card('appr_other_2').status === 'scheduled' && card('appr_other_2').pauseHeld === true, 'a time-sensitive card approved now → held too');
await C.queueApproval({ id: 'appr_other_3', kind: 'payment_reminder', pid: 'PNEW1', jobName: 'Newman Kitchen', pm: null, to: NORA, subject: 'Night reminder', html: '<p>Night</p>', attachments: [], meta: {} });
W.setAt('2026-12-17T03:30:00Z');   /* 9:30 PM Central */
r = await appr('good-admin', 'approve', 'appr_other_3');
ok(r.data.scheduled === true && card('appr_other_3').status === 'scheduled' && !card('appr_other_3').pauseHeld, 'approved at night → scheduled for 7 AM first');
W.setAt('2026-12-17T15:05:00Z');
rel = await C.releaseScheduled({});
ok(rel.held === 1 && rel.sent === 0 && card('appr_other_3').status === 'scheduled' && card('appr_other_3').pauseHeld === true && mailsTo(NORA).length === 2, 'at 7 AM, still in data-entry mode → kept, not "sent"', rel);
/* owner 12/24: nothing that waited before January 4 ever goes; it is kept with the reason, the office gets one list */
W.newOnly(true); const before4 = W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to))).length, KEEP = JSON.stringify([W.KV, W.TABLES]);
W.setAt('2027-01-04T14:30:00Z'); P.reset();   /* 8:30 AM Central, Monday January 4 */
ok(await P.isPaused({ fresh: true }), 'data-entry mode is still on at 8:30 AM on January 4');
await C.releaseScheduled({}); ok(mailsTo(NORA).length === 2, 'nothing goes at 8:30 AM');
for (const at of ['2027-01-04T15:05:00Z', '2027-01-04T15:20:00Z', '2027-01-04T18:00:00Z', '2027-01-05T15:05:00Z', '2027-01-06T15:05:00Z']) { W.setAt(at); W.resetCaches(); P.reset(); rel = await C.releaseScheduled({}); }
ok(!(await P.isPaused({ fresh: true })), 'data-entry mode ended by itself on January 4, 9 AM');
ok(W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to))).length === before4, 'what was approved and waiting goes to nobody: 0 e-mails on January 4, 5 and 6', mailsTo(NORA).map(m => m.subject));
ok(['appr_other_1', 'appr_other_2', 'appr_other_3'].every(id => card(id) && card(id).status === 'expired') && /from before January 4/.test(card('appr_other_1').note) && /from before January 4/.test(card('appr_other_3').note), 'the cards are kept with the reason (never deleted)', ['appr_other_1', 'appr_other_2', 'appr_other_3'].map(id => card(id) && [card(id).status, card(id).note]));
{ const l = (W.get('gc_office_tasks') || []).filter(x => /before_jan4/.test(x.id)); ok(l.length === 1 && /Payment reminder|Newman Kitchen/.test(JSON.stringify(l[0])), 'the office gets ONE list', l); }
{ const b = JSON.parse(KEEP); Object.assign(W.KV, b[0]); Object.assign(W.TABLES, b[1]); } W.resetCaches(); W.newOnly(false);
W.setAt('2026-12-16T16:00:00Z'); P.reset();

console.log('A8 from January 4: the normal rules');
W.setAt('2027-01-05T16:00:00Z'); P.reset();
ok(GL.welcomeApprOn() === false, 'the exception is off from January 4');
const late = await CQ.run('customer', () => P.shouldSkip('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: [NORA] }) }), { welcomeAppr: 'x' });
ok(P.welcomeApprPass() === false, 'the data-entry-mode pass never applies from Jan 1');
void late;
const ps = W.get('projects'); ps.push(job('PNEW3', 'January Deck', 'Jan Newcomb', 'jan.newcomb@example.com')); W.put('projects', ps);
W.put('gc_automations', { portal_invite_email: true }); try { AUTO._t.reset(); } catch (e) {}
r = await C.sendLink('PNEW3', {}, 'auto: new job');
const jc = card('appr_link_PNEW3');
ok(!jc || (jc.meta.welcomeAppr !== true && JSON.stringify(jc.steps) !== '["admin"]'), 'a January invite follows the January rule (not an until-Jan-1 admin card)', jc && { steps: jc.steps, meta: jc.meta });
W.setDay();

/* ══ B. the page ══ */
console.log('B the 👷 PM portal panel, the To-Do nudge, the ✅ Approvals row');
let pw = null; try { pw = require('playwright'); } catch (e) { pw = null; }
if (!pw) ok(false, 'playwright is available');
else {
  fs.mkdirSync(SHOTS, { recursive: true });
  const rows = AQ().filter(x => x.meta && x.meta.welcomeAppr === true && /^PNEW[12]$/.test(x.jobId)).map(x => Object.assign({}, x, { status: 'waiting' }));
  const page0 = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title></head>
<body style="margin:0;background:#F5F1E8;font-family:Inter,-apple-system,system-ui,sans-serif"><div style="padding:12px 16px;max-width:900px">
<h3 style="margin:4px 0 8px">Newman Kitchen</h3>
${['P1', 'P2', 'P3'].map(p => `<div class="gcq-card" data-pid="${p}" style="background:#fff;border:1px solid #E2DCCD;border-left:4px solid #D4A017;border-radius:12px;padding:8px 10px;margin:10px 0">
<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🏠 Portal</b> <span data-q="seen" style="font-size:12px;color:#55626F">Link ready</span></div>
<div class="gcch-strip gcau5-strip"><button type="button" data-gcau5="sign">✍️ Signatures</button></div></div>`).join('')}
<h3 style="margin:16px 0 8px">✅ Approvals</h3><div id="ap"></div></div>
<script>
window.__ACT = []; window.__ME = 'pm.sample@grayco-cs.com'; window.__ADMIN = false;
window.alert = window.confirm = window.prompt = function(){ window.__DIALOG = true; };
window._crm = { users: [{ name: 'Dana Rivers', email: 'pm.sample@grayco-cs.com', role: 'Project Manager' }, { name: 'Sam Super', email: 'super.sample@grayco-cs.com', role: 'Superintendent' }, { name: 'Avery Admin', email: 'admin.sample@grayco-cs.com', role: 'Admin' }],
  projects: [{ id: 'P1', name: 'Newman Kitchen', client: 'Nora Newman', pm: 'Dana Rivers' }, { id: 'P2', name: 'Quiet Porch', client: 'Quinn Quiet', pm: 'Dana Rivers' }, { id: 'P3', name: 'Invited Deck', client: 'Ivy Invited', pm: 'Dana Rivers', portalSentAt: new Date(Date.now() - 2 * 864e5).toISOString() }, { id: 'PNEW1', name: 'Newman Kitchen', client: 'Nora Newman', pm: 'Dana Rivers' }, { id: 'PNEW2', name: 'Other Porch', client: 'Otto Other', pm: 'Dana Rivers' }] };
window.__GC_AUTH__ = { email: function(){ return window.__ME; }, isAdmin: function(){ return window.__ADMIN; } };
window._gcSubHub = { unreadOf: function(pid){ return { customer: pid === 'P1' ? 2 : 0 }; }, state: function(){ return { unread: { P1: { c: 2 } } }; }, thread: function(pid, party){ window.__ACT.push('msg:' + pid + ':' + party); }, toast: function(){} };
window._gcPortal = { post: function(pid){ window.__ACT.push('post:' + pid); } };
window._gcPortalEd = { can: function(){ return true; }, open: function(pid){ window.__ACT.push('see:' + pid); } };
var ROWS = ${JSON.stringify(rows)};
window._gcCustApprovals = function(){ return { all: ROWS.concat([{ id: 'preq1', kind: 'preq_change', jobId: 'P1', status: 'waiting' }]) }; };
document.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-gcau5]'); if (b) window.__ACT.push('sign'); });
</script><script src="${pathToFileURL(path.join(ROOT, 'welcomeappr-ui.js')).href}"></script>
<script>
window.__draw = function(){
  document.querySelectorAll('.gcwa-pm').forEach(function(n){ n.remove(); });
  var V = { P1: new Date(Date.now() - 3 * 3600e3).toISOString(), P2: null, P3: null };
  document.querySelectorAll('.gcq-card').forEach(function(c){ var pid = c.getAttribute('data-pid'); window._gcWelcomeAppr.seen(pid, V[pid], c.querySelector('[data-q="seen"]')); });
  document.getElementById('ap').innerHTML = ROWS.map(function(r){ return '<div class="apx-row" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:10px"><div style="font-weight:700">' + r.title.replace(/</g, '&lt;') + '</div><div style="color:#475569;font-size:13px">🏗 ' + r.jobName + '</div>' + window._gcWelcomeAppr.rowHtml({ src: 'queue', id: r.id }) + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button style="min-height:44px;padding:0 14px;border-radius:10px;border:0;background:#166534;color:#fff;font-weight:800">✅ Approve &amp; send</button><button style="min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;font-weight:700">Don\\'t send</button></div></div>'; }).join('');
};
</script></body></html>`;
  const tmp = path.join(os.tmpdir(), 'welcomeappr_' + process.pid + '.html'); fs.writeFileSync(tmp, page0);
  const browser = await pw.chromium.launch();
  const errs = [];
  try {
    for (const vp of [{ name: 'desktop', width: 1440, height: 1100, mobile: false }, { name: 'phone', width: 390, height: 1400, mobile: true }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(vp.name + ': ' + e.message));
      await page.goto(pathToFileURL(tmp).href);
      await page.evaluate(() => window.__draw());
      const st = await page.evaluate(() => {
        const q = p => document.querySelector('.gcq-card[data-pid="' + p + '"] .gcwa-pm');
        return { p1: q('P1') && q('P1').getAttribute('data-gcwa'), p1btn: q('P1') ? q('P1').querySelectorAll('[data-gcwa-a]').length : 0, p1txt: q('P1') ? q('P1').textContent : '', p2: !!q('P2'), p3: q('P3') && q('P3').getAttribute('data-gcwa'), p3txt: q('P3') ? q('P3').textContent : '',
          sw: document.documentElement.scrollWidth, over: [...document.querySelectorAll('.gcwa-pm button, .gcwa-row, .gcwa-pm')].filter(b => b.getBoundingClientRect().right > window.innerWidth + 0.5).length,
          rows: document.querySelectorAll('.gcwa-row').length, rowTxt: [...document.querySelectorAll('.gcwa-row')].map(n => n.textContent).join(' | '), toLines: [...document.querySelectorAll('.gcwa-row')].map(n => n.children[1].textContent) };
      });
      ok(st.p1 === 'active' && st.p1btn === 4 && /last visit/.test(st.p1txt) && /2 unread/.test(st.p1txt) && /1 portal request/.test(st.p1txt), vp.name + ': portal job → the PM panel (status, 2 unread, 1 request, 4 actions)', st);
      ok(!st.p2, vp.name + ': a job whose customer never signed in and was never invited → no panel');
      ok(st.p3 === 'invited' && /Invited/.test(st.p3txt), vp.name + ': an invited job → one slim status line', st.p3txt);
      ok(st.rows === rows.length && rows.length === 3 && /Newman Kitchen/.test(st.rowTxt) && /welcome to GrayCo/i.test(st.rowTxt) && /GrayCo Portal/.test(st.rowTxt) && st.toLines.every(t => /^To: (Nora Newman|Otto Other) — job /.test(t) && !/@/.test(t)), vp.name + ': the Approvals rows show the job, the customer and the message (the To: line names the customer, not their address)', { rows: st.rows, t: st.rowTxt.slice(0, 400) });
      ok(st.sw <= vp.width && st.over === 0, vp.name + ': fits the width (no sideways scroll)', { sw: st.sw, over: st.over });
      if (vp.name === 'desktop') {
        for (const a of ['post', 'msg', 'sign', 'see']) await page.click('.gcq-card[data-pid="P1"] [data-gcwa-a="' + a + '"]');
        const acts = await page.evaluate(() => window.__ACT.slice());
        ok(acts.join() === 'post:P1,msg:P1:c,sign,see:P1', 'the quick actions open the existing tools (📣 Post, 💬 the customer thread, ✍️ Signatures, 👤 portal editor)', acts);
        const td = await page.evaluate(() => window._gcWelcomeAppr.todo());
        ok(td.length === 1 && td[0].pid === 'P1' && /Portal customer waiting/.test(td[0].title) && td[0].who[0] === 'Dana Rivers' && td[0].cat === 'cust', 'the PM\'s To-Do: "💬 Portal customer waiting — Newman Kitchen"', td.map(x => x.title));
        await page.evaluate(() => { window.__ME = 'super.sample@grayco-cs.com'; window.__draw(); });
        const sup = await page.evaluate(() => ({ n: document.querySelectorAll('.gcwa-pm').length, td: window._gcWelcomeAppr.todo().length }));
        ok(sup.n === 0 && sup.td === 0, 'a superintendent (not the job\'s PM, not admin / office) sees no PM panel and no nudge', sup);
        await page.evaluate(() => { window.__ME = 'admin.sample@grayco-cs.com'; window.__ADMIN = true; window.__draw(); });
        ok(await page.evaluate(() => !!document.querySelector('.gcq-card[data-pid="P1"] .gcwa-pm')), 'an admin sees the panel');
        await page.evaluate(() => { window.__ME = 'pm.sample@grayco-cs.com'; window.__ADMIN = false; window.__draw(); });
      }
      await page.screenshot({ path: path.join(SHOTS, 'welcomeappr_' + vp.name + '.png'), fullPage: true });
      await page.locator('.gcq-card[data-pid="P1"]').screenshot({ path: path.join(SHOTS, 'pm_panel_' + vp.name + '.png') });
      await page.locator('#ap').screenshot({ path: path.join(SHOTS, 'approval_card_' + vp.name + '.png') });
      ok(!(await page.evaluate(() => !!window.__DIALOG)), vp.name + ': no alert / confirm / prompt');
      await ctx.close();
    }
  } finally { await browser.close(); try { fs.unlinkSync(tmp); } catch (e) {} }
  ok(errs.length === 0, 'no page errors', errs);
}

/* the patch */
const IDX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(IDX.includes('__GC_PATCH_WELCOMEAPPR__') && IDX.includes('<script src="welcomeappr-ui.js"></script>') && IDX.includes('window._gcWelcomeAppr.seen(pid, v, el)') && IDX.includes('W._gcWelcomeAppr.rowHtml(r)') && IDX.includes("x.pauseHeld === true ? '✅ Approved — held until Jan 1 (data-entry mode)'") && IDX.includes("d.pauseHeld ? 'approved — held until Jan 1 (data-entry mode)'") && !IDX.includes('x.meta.welcomeAppr === true) return false;'), 'index.html carries the patch (held label; the office is not shut out)');
const t2 = path.join(os.tmpdir(), 'wa_idx_' + process.pid + '.html'); fs.writeFileSync(t2, IDX);
const again = require('child_process').execFileSync('python3', [path.join(ROOT, 'tools/patch_WELCOMEAPPR.py'), t2]).toString(); fs.unlinkSync(t2);
ok(/already patched/.test(again), 'the patch is idempotent');
const UI = fs.readFileSync(path.join(ROOT, 'welcomeappr-ui.js'), 'utf8');
ok(!/navy|#0F1D2F|#1A3A5F|setInterval|setTimeout|fetch\(|alert\(|confirm\(|prompt\(/i.test(UI), 'the page file: no navy, no timers, no cloud calls, no dialogs');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
