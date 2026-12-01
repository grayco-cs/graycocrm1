/* patch MSGROUTE — server tests: node tools/tests/test_MSGROUTE_fn.mjs [build-dir] (made-up people and messages; the shared lists,
   pushes, texts, e-mails, the bid portal and the approvals list are in memory — nothing leaves the machine).
   · ➡ Send to…: admins and the office only (by role); the person picked gets a post naming them (→ 🔔 For you), their mention To-Do,
     a push / text by the job-message rules and an e-mail only when their "Messages sent to me" e-mail switch is on; the message gets
     routes[] (additive — nothing else changes); sending it on to someone else is logged too
   · ↩ Reply: a bid question → bid-hub subreply (privately, or 📣 to all bidders); a 📩 plan request → subreply planreq / ✅ Mark sent;
     a sub portal / sub text → subreply portal; a bid → refused (📨 Bids); a CUSTOMER text / e-mail → a ✅ Approvals item only (never
     sent), held note in data-entry mode; a team message → a reply that @tags the writer; the original is marked answered
   · the endpoint: sign-in required, op checked */
import { createRequire } from 'module';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
process.env.CRM_URL = 'https://crm.test';
globalThis.fetch = async (u) => { throw new Error('no network in tests: ' + String(u).slice(0, 60)); };
let pass = 0, fail = 0;
async function t(name, fn){ try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e); } }

const MR = require(path.join(FN, '_lib/msgroute.js'));
const NP = require(path.join(FN, '_lib/notifyprefs.js'));
const H = require(path.join(FN, 'msg-route.js'));
const DOM = '@grayco-cs.com';
const ADM = 'wes.owner' + DOM, OFF = 'olive.desk' + DOM, PM = 'pat.pm' + DOM, EST = 'glen.est' + DOM, FLD = 'fred.field' + DOM;
const USERS = [
  { id: 'U1', name: 'Wes Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'UO', name: 'Olive Front', email: OFF, role: 'Office', active: true },
  { id: 'UP', name: 'Pat Mason', email: PM, role: 'Project Manager', active: true },
  { id: 'UG', name: 'Glen Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'UF', name: 'Fred Field', email: FLD, role: 'Superintendent', active: true },
  { id: 'UX', name: 'Gone Guy', email: 'gone' + DOM, role: 'Project Manager', active: false }
];
const PROJECTS = [{ id: 'P1', name: 'Demo Roof Job', pm: 'Pat Mason', client: 'Demo Client' }];
const MSGS0 = [
  { id: 'M_PR_1', pid: 'bidjob:j_demo1', authorId: 'bidsite:u9', authorName: 'Demo Paint Co (bid site)', text: '📩 @Glen Estimator — Demo Paint Co asked for plans on the bid portal job "Demo School"', at: '2026-11-23T10:00:00Z', source: 'bidsite', bidJobId: 'j_demo1', planReqId: 'pr1', sf: { kind: 'planreq', id: 'pr1', company: 'Demo Paint Co', jobTitle: 'Demo School' } },
  { id: 'M_SF_Q', pid: 'bidjob:j_demo2', authorId: 'bidsite:u8', authorName: 'Demo Builders LLC (sub portal)', text: '❓ @Pat Mason — Demo Builders LLC asked a question on the bid job "Demo Club": “What is the address?”', at: '2026-11-30T10:00:00Z', source: 'bidsite', bidJobId: 'j_demo2', sf: { kind: 'question', id: 'q1', company: 'Demo Builders LLC', jobTitle: 'Demo Club' } },
  { id: 'M_SF_B', pid: 'bidjob:j_demo2', authorId: 'bidsite:u8', authorName: 'Demo Builders LLC (bid site)', text: '📨 sent a bid', at: '2026-11-30T11:00:00Z', bidJobId: 'j_demo2', sf: { kind: 'bid', id: 'b1', company: 'Demo Builders LLC' } },
  { id: 'SMS_IN_1', pid: 'P1', authorId: 'sms:9015550123', authorName: 'Text from (901) 555-0123', text: 'When do you start?', at: '2026-11-30T12:00:00Z', source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550123' },
  { id: 'MAIL_IN_1', pid: 'P1', authorId: 'mail:x', authorName: 'Demo Client', text: 'Can you send the invoice?', at: '2026-11-30T12:30:00Z', channel: 'email', dir: 'in', emailFrom: 'client@demo-client.test', subject: 'Invoice' },
  { id: 'SUBT_1', pid: 'P1', authorId: 'sub:S7', authorName: '📱 Demo Drywall (text)', text: 'We are running late', at: '2026-11-30T13:00:00Z', source: 'sms', channel: 'sms', dir: 'in' },
  { id: 'M_TEAM', pid: 'P1', authorId: 'UP', authorName: 'Pat Mason', authorEmail: PM, text: 'Need the dumpster moved', at: '2026-11-30T14:00:00Z', tags: [] }
];
let LISTS, CALLS;
function reset(o){
  o = o || {};
  LISTS = { gc_job_messages: JSON.parse(JSON.stringify(MSGS0)), gc_office_tasks: [] };
  CALLS = { notify: [], mail: [], bidHub: [], approvals: [], sent: [] };
  const D = MR._D;
  D.now = () => Date.parse('2026-12-01T15:00:00Z');
  D.data = async () => ({ users: USERS, projects: PROJECTS });
  D.crmData = async () => ({ users: USERS, projects: PROJECTS });
  D.listRead = async k => JSON.parse(JSON.stringify(LISTS[k] || []));
  D.listUpdate = async (k, f) => { const r = f(JSON.parse(JSON.stringify(LISTS[k] || []))); if (!r) return { ok: true, unchanged: true }; LISTS[k] = r.list; assert(!r.check || r.check(r.list), 'check after write'); return { ok: true }; };
  D.queueApproval = async x => { CALLS.approvals.push(x); return true; };
  D.pmOf = (d, p) => ({ name: 'Pat Mason', email: PM });
  D.notify = async (who, b) => { CALLS.notify.push({ who, b }); return { ok: true, to: b.tags.map(e => ({ email: e, pushed: true, texted: e !== FLD })) }; };
  D.prefs = async () => NP.build({ people: o.rows || {} }, { users: USERS, staff: [] }, [ADM]);
  D.mail = async (to, subj, html) => { CALLS.mail.push({ to, subj, html }); return { ok: true }; };
  D.paused = async () => !!o.paused;
  D.bidHub = async (ev, body) => { CALLS.bidHub.push(body); if (o.bidErr) return { status: 403, body: { error: o.bidErr } }; return { status: 200, body: { ok: true, posted: 'M_SFR_x', post: { id: 'M_SFR_x', pid: body.pid, text: '↩ Answered', sfReplyTo: body.msgId } } }; };
}
const msg = id => LISTS.gc_job_messages.find(m => m.id === id);
const adminW = { ok: true, email: ADM, name: 'Wes Owner', admin: true, office: false };
const officeW = { ok: true, email: OFF, name: 'Olive Front', admin: false, office: true };
const pmW = { ok: true, email: PM, name: 'Pat Mason', admin: false, office: false };

console.log('➡ Send to…');
await t('an admin sends a bid-site message to the estimator: post naming him (For you), To-Do, push/text, e-mail, routes[] on the message', async () => {
  reset();
  const before = JSON.parse(JSON.stringify(msg('M_SF_Q')));
  const r = await MR.route(adminW, { msgId: 'M_SF_Q', to: EST, note: 'Can you answer this?' });
  assert.ok(r.ok, JSON.stringify(r));
  const m = msg('M_SF_Q');
  assert.equal(m.routes.length, 1); assert.equal(m.routes[0].to, EST); assert.equal(m.routes[0].toName, 'Glen Estimator'); assert.equal(m.routes[0].byName, 'Wes Owner'); assert.equal(m.routes[0].note, 'Can you answer this?');
  assert.equal(m.routedToName, 'Glen Estimator');
  Object.keys(before).forEach(k => assert.deepEqual(m[k], before[k], 'unchanged: ' + k));   /* additive only */
  const post = LISTS.gc_job_messages.find(x => x.routeOf === 'M_SF_Q');
  assert.ok(post && post.pid === 'bidjob:j_demo2' && post.bidJobId === 'j_demo2');
  assert.deepEqual(post.notify, [{ id: 'UG', e: EST, n: 'Glen Estimator', why: 'mention' }]);
  assert.ok(/@Glen Estimator/.test(post.text) && /What is the address/.test(post.text));
  const task = LISTS.gc_office_tasks[0]; assert.ok(task && task.kind === 'mention' && task.forUser === EST && task.source === 'Job Messages' && task.msgId === post.id);
  assert.equal(CALLS.notify.length, 1); assert.deepEqual(CALLS.notify[0].b.tags, [EST]); assert.equal(CALLS.notify[0].b.pid, 'bidjob:j_demo2');
  assert.equal(CALLS.mail.length, 1, 'the estimator e-mail switch for routed messages is on by default'); assert.equal(CALLS.mail[0].to, EST);
  assert.ok(r.notified.pushed && r.notified.texted && r.mailed);
});
await t('the office may send too; a re-send to someone else is allowed and logged', async () => {
  reset();
  assert.ok((await MR.route(adminW, { msgId: 'M_PR_1', to: EST })).ok);
  const r2 = await MR.route(officeW, { msgId: 'M_PR_1', to: 'Pat Mason' });
  assert.ok(r2.ok);
  const m = msg('M_PR_1'); assert.equal(m.routes.length, 2); assert.equal(m.routes[1].to, PM); assert.equal(m.routes[1].byName, 'Olive Front'); assert.equal(m.routedTo, PM);
  assert.equal(LISTS.gc_job_messages.filter(x => x.routeOf === 'M_PR_1').length, 2);
});
await t('a PM (not admin / office) is refused; an inactive / unknown person is refused', async () => {
  reset();
  assert.equal((await MR.route(pmW, { msgId: 'M_PR_1', to: EST })).code, 403);
  assert.equal((await MR.route(adminW, { msgId: 'M_PR_1', to: 'gone' + DOM })).code, 404);
  assert.equal((await MR.route(adminW, { msgId: 'NOPE', to: EST })).code, 404);
  assert.ok(!msg('M_PR_1').routes);
});
await t('their own notification settings: e-mail switch OFF → no e-mail (the CRM notice + push / text still go)', async () => {
  reset({ rows: { [FLD]: NP.applyPatch({}, { mail: { routed: false } }, {}) } });
  const r = await MR.route(adminW, { msgId: 'M_TEAM', to: FLD });
  assert.ok(r.ok); assert.equal(CALLS.mail.length, 0); assert.ok(/off/.test(r.mailWhy)); assert.equal(CALLS.notify.length, 1);
  assert.ok(!r.notified.texted, 'their text row decides the text (mocked off)');
  assert.ok(LISTS.gc_job_messages.some(x => x.routeOf === 'M_TEAM' && x.notify[0].e === FLD));
});
await t('notifyprefs: "Messages sent to me" e-mail kind; PM and estimator default ON', async () => {
  assert.ok(NP.KINDS.some(k => k.id === 'routed' && k.mail && !k.text));
  assert.ok(NP.defaults('pm').mail.routed && NP.defaults('estimator').mail.routed && NP.effective({}, 'office').mail.routed);
});

console.log('↩ Reply');
await t('a bid question → the bid portal\'s reply path, privately, and 📣 to all bidders; the message is marked answered', async () => {
  reset();
  const r = await MR.reply(pmW, { msgId: 'M_SF_Q', text: 'It has no address yet', mode: 'private' }, {});
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.via, 'qa-private');
  assert.deepEqual(CALLS.bidHub[0], { op: 'subreply', kind: 'question', id: 'q1', subId: undefined, pid: 'bidjob:j_demo2', company: 'Demo Builders LLC', msgId: 'M_SF_Q', text: 'It has no address yet', publish: false });
  assert.equal(msg('M_SF_Q').answeredBy, 'Pat Mason'); assert.equal(msg('M_SF_Q').answeredVia, 'qa-private');
  const r2 = await MR.reply(pmW, { msgId: 'M_SF_Q', text: 'For all bidders: no address', mode: 'public' }, {});
  assert.equal(r2.via, 'qa-public'); assert.equal(CALLS.bidHub[1].publish, true);
  assert.equal(CALLS.approvals.length, 0, 'nothing on approvals here — the bid portal holds the bidders\' e-mail itself');
});
await t('a plan request → ↩ Reply (subreply planreq) or ✅ Mark sent (op planreq act sent)', async () => {
  reset();
  assert.ok((await MR.reply(adminW, { msgId: 'M_PR_1', text: 'Plans are posted now' }, {})).ok);
  assert.equal(CALLS.bidHub[0].op, 'subreply'); assert.equal(CALLS.bidHub[0].kind, 'planreq'); assert.equal(CALLS.bidHub[0].id, 'pr1');
  const r = await MR.reply(adminW, { msgId: 'M_PR_1', text: '', mode: 'sent' }, {});
  assert.ok(r.ok); assert.deepEqual(CALLS.bidHub[1], { op: 'planreq', id: 'pr1', act: 'sent', text: '' }); assert.equal(msg('M_PR_1').answeredVia, 'planreq-sent');
});
await t('the bid portal\'s own rule wins (a person it refuses gets its words, nothing is marked)', async () => {
  reset({ bidErr: 'Only an admin, an estimator, the office or the job\'s PM answers bid questions.' });
  const r = await MR.reply({ ok: true, email: FLD, name: 'Fred Field' }, { msgId: 'M_SF_Q', text: 'x' }, {});
  assert.equal(r.code, 403); assert.ok(/answers bid questions/.test(r.error)); assert.ok(!msg('M_SF_Q').answeredAt);
});
await t('a sub text / sub portal message → that sub\'s thread (subreply portal)', async () => {
  reset();
  const r = await MR.reply(pmW, { msgId: 'SUBT_1', text: 'OK, thanks' }, {});
  assert.ok(r.ok); assert.equal(CALLS.bidHub[0].kind, 'portal'); assert.equal(CALLS.bidHub[0].subId, 'S7'); assert.equal(CALLS.bidHub[0].pid, 'P1');
});
await t('a bid is not answered here (📨 Bids)', async () => {
  reset();
  const r = await MR.reply(adminW, { msgId: 'M_SF_B', text: 'x' }, {}); assert.equal(r.code, 400); assert.ok(/Bids/.test(r.error)); assert.equal(CALLS.bidHub.length, 0);
});
await t('a CUSTOMER text → ✅ Approvals only (never sent), the thread says it waits, the message is marked', async () => {
  reset();
  const r = await MR.reply(pmW, { msgId: 'SMS_IN_1', text: 'We start Monday' }, {});
  assert.ok(r.ok && r.queued && !r.paused, JSON.stringify(r));
  assert.equal(CALLS.approvals.length, 1); const a = CALLS.approvals[0];
  assert.equal(a.kind, 'msg_reply'); assert.equal(a.channel, 'sms'); assert.equal(a.to, '9015550123'); assert.equal(a.pid, 'P1'); assert.ok(/We start Monday/.test(a.html)); assert.equal(a.officeOk, true);
  assert.equal(CALLS.bidHub.length, 0); assert.equal(CALLS.notify.length, 0);
  const post = LISTS.gc_job_messages.find(x => x.replyTo === 'SMS_IN_1'); assert.ok(post && /waits on ✅ Approvals/.test(post.text) && post.approvalId === a.id);
  assert.equal(msg('SMS_IN_1').answerApproval, a.id); assert.equal(msg('SMS_IN_1').answeredVia, 'approval-sms');
});
await t('a CUSTOMER e-mail → ✅ Approvals (channel email, Re: subject); data-entry mode says it is held even then', async () => {
  reset({ paused: true });
  const r = await MR.reply(adminW, { msgId: 'MAIL_IN_1', text: 'Attached is the invoice' }, {});
  assert.ok(r.ok && r.queued && r.paused && /data-entry/.test(r.say));
  const a = CALLS.approvals[0]; assert.equal(a.channel, 'email'); assert.equal(a.to, 'client@demo-client.test'); assert.equal(a.subject, 'Re: Invoice');
  assert.equal(CALLS.mail.length, 0);
});
await t('a team message → a reply on the thread that @tags the writer (their push / text by the rules)', async () => {
  reset();
  const r = await MR.reply(adminW, { msgId: 'M_TEAM', text: 'Done this afternoon' }, {});
  assert.ok(r.ok); assert.equal(r.via, 'team');
  const post = LISTS.gc_job_messages.find(x => x.replyTo === 'M_TEAM'); assert.ok(post && post.text === '@Pat Mason Done this afternoon' && post.pid === 'P1');
  assert.deepEqual(post.notify.map(x => x.e), [PM]); assert.deepEqual(CALLS.notify[0].b.tags, [PM]);
  assert.equal(CALLS.approvals.length, 0);
});
await t('kindOf: the sources', async () => {
  const k = id => MR.kindOf(MSGS0.find(m => m.id === id)).kind;
  assert.deepEqual(['M_PR_1', 'M_SF_Q', 'M_SF_B', 'SMS_IN_1', 'MAIL_IN_1', 'SUBT_1', 'M_TEAM'].map(k), ['planreq', 'question', 'bidnote', 'customer', 'customer', 'portal', 'team']);
  assert.equal(MR.kindOf({ smsTo: '9015550123', channel: 'sms', dir: 'out' }).kind, 'team', 'our own outgoing text is not a customer\'s');
});

console.log('the endpoint');
await t('sign-in required; op checked; route / reply go through', async () => {
  reset();
  H._A.auth = async () => ({ ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' });
  assert.equal((await H.handler({ httpMethod: 'POST', body: '{}' })).statusCode, 401);
  H._A.auth = async () => officeW;
  assert.equal((await H.handler({ httpMethod: 'GET' })).statusCode, 405);
  assert.equal((await H.handler({ httpMethod: 'POST', body: JSON.stringify({ op: 'x' }) })).statusCode, 400);
  const r = await H.handler({ httpMethod: 'POST', body: JSON.stringify({ op: 'route', msgId: 'M_PR_1', to: EST }) });
  assert.equal(r.statusCode, 200); assert.ok(JSON.parse(r.body).route);
  H._A.auth = async () => pmW;
  assert.equal((await H.handler({ httpMethod: 'POST', body: JSON.stringify({ op: 'route', msgId: 'M_PR_1', to: EST }) })).statusCode, 403);
  const r2 = await H.handler({ httpMethod: 'POST', body: JSON.stringify({ op: 'reply', msgId: 'SMS_IN_1', text: 'Hi' }) });
  assert.equal(r2.statusCode, 200); assert.ok(JSON.parse(r2.body).queued);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
