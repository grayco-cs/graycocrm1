// test_PORTALREPLY_fn.mjs <build-dir>: patch PORTALREPLY (owner 12/23: "all messages from customer portal from a customer automatically go to
// the PM's phone from the CRM, they can reply right there, if no answer for 3 hours send a notification to the PM to reply to the portal
// message, after 24 hours send another notice"). Offline: the custportal world, made-up people and jobs; every text / push goes to a fake.
//   1. 10:00 message → the PM's text (who, which job, the words); he answers by text → in the portal thread, "(via text)" in the CRM
//   2. no reply → one reminder at 13:00, one more the next day at 10:00 (and the office sees it), then never again to him; nothing to the customer
//   3. answered at 12:59 (portal, a text on the job, an e-mail, a logged call, "no reply needed") → no reminder
//   4. three messages → one text and one reminder that says 3 · an answer the CRM cannot see yet, then a new message → a new clock
//   5. 4:30 PM → the reminder at 7 AM, once; 8 PM → his text at 7 AM, the reminder at 10 AM; an owner's row until 9 PM; the weekend → Monday 7 AM
//   6. text off → a phone push in place of the text, never both; the automation off → no reminders
//   7. no PM → the office at once; an APM running the job gets it with no dollar amounts
//   8. every other way a customer writes: a change request, a warranty note, a paper not signed, a photo note, a date change, a home-record
//      question, a property board, a check-in, a maintenance request, a choice note
//   9. an automatic post is not an answer
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const FN = path.join(build, 'netlify/functions'), S = W.S;
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_FROM_ALERTS', 'SMS_ALERTS_OFF', 'OWNER_EMAILS'].forEach(k => { delete process.env[k]; });
W.seedSample({ photos: 4, crmDocs: false }); W.resetCaches();
const TOK = { 'x-portal-token': S.link }, PMH = { Authorization: 'Bearer good-pm' }, PM = '9015550142', ADM = '9015550199', APM = '9015550188', OFF = '9015550166', CUST = '9015550123';
W.put('users', W.get('users').concat([{ id: 'U5', name: 'Olive Office', email: 'office.sample@grayco-cs.com', phone: '901-555-0166', role: 'Office', active: true },
  { id: 'U7', name: 'Abe Helper', email: 'apm.sample@grayco-cs.com', phone: '901-555-0188', role: 'Assistant Project Manager', active: true }]));
function setJob(id, patch){ const l = W.get('projects'); const p = l.find(x => x.id === id); Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete p[k]; else p[k] = patch[k]; }); W.put('projects', l); W.resetCaches(); }
setJob(S.pid, { autoPO: 'Q032' });
const AT = iso => Date.parse(iso), H = 3600e3, MIN = 60e3, TEN = AT('2026-12-09T16:00:00Z');   /* Wednesday 10:00 AM Central */
let T = TEN;
const kv = {}, sent = [], pushes = [], bells = [], todos = [], notices = []; let row = {}, remind = true, answered = {};
const SA = require(FN + '/_lib/smsalert.js'), PT = require(FN + '/_lib/portaltext.js'), J = require(FN + '/_lib/jobmsgnotify.js'), SQ = require(FN + '/_lib/staffquiet.js'), PO = require(FN + '/_lib/pmtextonly.js');
const cas = k => async f => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(SA._D, { now: () => T, kvGet: async k => kv[k], kvCas: (k, f) => cas(k)(f), send: async (to, body, from) => { sent.push({ to, body, from, at: T }); return { ok: true }; },
  paused: async () => true /* data-entry mode is on: a staff text goes anyway */, optouts: async () => ({}), consentNo: async () => false, hours: async () => null, people: async () => ({ users: W.get('users'), staff: [] }), textLog: async () => true });
const ownersMap = () => { const m = {}; require(FN + '/_lib/owners.js').admins(W.get('users'), []).forEach(x => { m[x.email] = true; }); return m; };
const realAnswered = PT._D.answeredSince;
Object.assign(PT._D, { team: async e => !ownersMap()[String(e).toLowerCase()], bell: async (e, o) => { bells.push({ e, o }); return { added: [e] }; }, now: () => T, kvCas: cas('gc_portal_text'), autoOn: async () => true, remindOn: async () => remind,
  lsaCodes: async () => ({}), lsaFor: async () => ({}), projects: async () => W.get('projects'), alertSet: async () => ({ people: row }), quietFn: async () => (e, ms) => SQ.quietFor(ms, SQ.DEF, e, ownersMap()),
  todo: async (id, label, note, extra) => { if (!todos.some(x => x.id === id)) todos.push({ id, label, extra, at: T }); return true; }, todoDone: async () => ({ ok: true }), notice: async r => { notices.push(r); return true; }, noticeDrop: async () => true,
  push: async (to, p) => { pushes.push({ to, p, at: T }); return { to }; }, answeredSince: async (pid, iso) => !!answered[pid] && Date.parse(answered[pid]) > Date.parse(iso) });
Object.assign(J._D, { now: () => T, away: async () => ({}), quiet: async () => false, push: async to => ({ to }), text: async () => { throw new Error('no plain text for portal messages'); }, stateCas: cas('jm') });
const to = ph => sent.filter(x => x.to === ph), rows = () => W.TABLES.gc_portal_msg || [];
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMPR_' + (++sid));
const cmsg = text => W.handlerCall('portal-access', { action: 'c-send', text }, TOK);
/* the 2-minute server clock (x10-scheduled.js → flush), from now to `end` */
const run = async (end, step) => { while (T < end) { T = Math.min(end, T + (step || 10 * MIN)); await PT.flush(); } };
function clear(at){ Object.keys(kv).forEach(k => { delete kv[k]; }); [sent, pushes, bells, todos, notices].forEach(l => { l.length = 0; }); answered = {}; row = {}; remind = true; T = at || TEN; }
const central = ms => new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const reminders = () => to(PM).filter(x => /⏰/.test(x.body)), pmPush = () => pushes.filter(x => x.to.includes(S.pm.email));
const near = (ms, want) => ms >= want && ms <= want + 11 * MIN;

console.log('1. 10:00 message → the PM\'s phone; he replies by text');
clear(); let r = await cmsg('Will the crew need the side gate open?'); await run(TEN + 2 * MIN, MIN);
let b = (to(PM)[0] || {}).body || '';
ok(r.data.ok && to(PM).length === 1 && b.includes('Sample') && b.includes('Q032') && b.includes('"Will the crew need the side gate open?"') && /Reply Q032 \+ your answer/.test(b) && to(PM)[0].from === '+19015550999', 'the PM has a text within 2 minutes: who, which job, the words, how to answer', sent);
console.log('    ' + b);
ok(!to(CUST).length && !to(OFF).length && !to(ADM).length && !bells.length, 'nobody else is texted');
sent.length = 0; T += 5 * MIN; r = await txt(PM, 'Yes please, we start at 8');
let last = rows().slice(-1)[0] || {};
ok(r && r.portal === 'posted' && last.text === 'Yes please, we start at 8' && last.side === 'gc' && last.author === S.pm.name && last.project_id === S.pid, 'he just replies → it is in the customer\'s portal thread, from him', { r, last });
let th = await W.handlerCall('portal-access', { action: 's-thread', projectId: S.pid, party: 'c' }, PMH);
ok(th.data.messages.slice(-1)[0].by === S.pm.name + ' (via text)' && !th.data.waiting, 'the CRM thread shows who wrote it; nothing waits', th.data.waiting);
await run(TEN + 30 * H, 30 * MIN); ok(!reminders().length && !todos.length, 'answered → no reminder', sent);

console.log('2. nobody answers → 13:00 and the next day 10:00');
clear(); await cmsg('Will the crew need the side gate open?'); await run(TEN + 3 * H - MIN); sent.length = 0;
await run(TEN + 4 * H, MIN);
ok(reminders().length === 1 && central(reminders()[0].at) === 'Wed 1:00 PM' && /^GrayCo: ⏰ No answer in 3 h — 💬 Sample .*side gate.*Reply Q032 \+/.test(reminders()[0].body) && !pmPush().length, 'one reminder at 1:00 PM, by text only', { sent, pushes });
console.log('    ' + (reminders()[0] || {}).body);
th = await W.handlerCall('portal-access', { action: 's-thread', projectId: S.pid, party: 'c' }, PMH); ok(th.data.waiting && th.data.waiting.n === 1 && Date.parse(th.data.waiting.since) === TEN, 'the CRM thread says it waits since 10:00', th.data.waiting);
await run(TEN + 24 * H - MIN); ok(reminders().length === 1 && !todos.length, 'nothing more that day');
await run(TEN + 25 * H, MIN);
ok(reminders().length === 2 && central(reminders()[1].at) === 'Thu 10:00 AM' && /No answer in 24 h/.test(reminders()[1].body), 'the second at 10:00 AM the next day', sent.map(x => central(x.at)));
ok(todos.length === 1 && notices.length === 1 && !to(OFF).length, 'and it shows for the office in the CRM (no text)', todos);
await run(TEN + 9 * 24 * H, 2 * H); ok(reminders().length === 2, 'never a third to him', reminders().length);
ok(!to(CUST).length && !W.RESEND.some(m => JSON.stringify(m).includes(S.customer.email)), 'nothing goes to the customer');

console.log('3. answered at 12:59 → none');
clear(); await cmsg('Can someone call me?'); await run(TEN + 2 * H + 59 * MIN); sent.length = 0;
r = await W.handlerCall('portal-access', { action: 's-send', projectId: S.pid, party: 'c', text: 'Calling you now' }, PMH); await run(TEN + 26 * H); ok(r.data.ok && !reminders().length && !todos.length, 'in the portal at 12:59', sent);
clear(); await cmsg('Can someone call me?'); await run(TEN + 2 * H + 59 * MIN); r = await W.handlerCall('portal-access', { action: 's-answered', projectId: S.pid }, PMH); await run(TEN + 26 * H);
ok(r.data.ok && !reminders().length && !todos.length, '"✓ No reply needed" in the CRM', r.data);
r = await W.handlerCall('portal-access', { action: 's-answered', projectId: S.pid }, TOK); ok(r.status >= 400, 'only signed-in staff can do that', r);
PT._D.answeredSince = realAnswered;   /* the real look at texts, e-mails and calls */
const since = new Date(TEN).toISOString(), late = new Date(TEN + 2 * H + 59 * MIN).toISOString(), before = new Date(TEN - H).toISOString();
const msgOut = (o) => Object.assign({ id: 'SMSO_1', pid: S.pid, authorId: S.pm.email, text: 'hi', at: late, source: 'sms', channel: 'sms', dir: 'out', smsTo: CUST, purpose: 'customers' }, o);
const cases = [['a text to the customer on the job', { gc_job_messages: [msgOut()] }, true], ['a text to somebody else', { gc_job_messages: [msgOut({ smsTo: '9015550777' })] }, false], ['a text to a sub on the job', { gc_job_messages: [msgOut({ purpose: 'subs' })] }, false],
  ['a team note', { gc_job_messages: [{ id: 'M1', pid: S.pid, authorId: S.pm.email, text: 'call her', at: late }] }, false], ['an older text', { gc_job_messages: [msgOut({ at: before })] }, false],
  ['an e-mail from the CRM', { gc_email_log: [{ id: 'em_1', pid: S.pid, at: late, kind: 'personal', from: S.pm.email, to: [S.customer.email] }] }, true], ['an e-mail held by data-entry mode', { gc_email_log: [{ id: 'em_1', pid: S.pid, at: late, held: true, kind: 'personal', from: S.pm.email, to: [S.customer.email] }] }, false],
  ['a call logged on the customer', { customers: [Object.assign({}, S.customer, { log: [{ id: 'L1', kind: 'call', at: late, by: S.pm.name, text: 'talked' }] })] }, true], ['a follow-up logged on the job', { followUp: { id: 'FU1', method: 'phone', date: '2026-12-09', at: '12:59:00 PM', notes: 'talked', by: S.pm.name } }, true]];
for (const [name, data, want] of cases) {
  const keep = {}; ['gc_job_messages', 'gc_email_log', 'customers', 'projects'].forEach(k => { keep[k] = W.get(k); });
  if (data.followUp) setJob(S.pid, { followUps: [data.followUp] }); else Object.keys(data).forEach(k => { W.put(k, k === 'customers' ? (keep.customers || []).filter(c => c.id !== S.customer.id).concat(data[k]) : data[k]); });
  if (name.includes('customer') || name.includes('job')) { /* one job for this customer: the call is about it */ }
  W.resetCaches(); W.TABLES.gc_portal_msg = [];
  clear(); PT._D.answeredSince = realAnswered; await cmsg('Can someone call me?'); await run(TEN + 5 * H, 30 * MIN);
  ok(want ? !reminders().length : reminders().length === 1, name + (want ? ' → answered, no reminder' : ' → not an answer: he is reminded'), reminders().length);
  Object.keys(keep).forEach(k => W.put(k, keep[k] == null ? [] : keep[k])); setJob(S.pid, { followUps: undefined }); W.resetCaches();
}
ok(/recheck\(pid\)/.test(fs.readFileSync(path.join(FN, 'texts.js'), 'utf8')) && /recheck\(entry\.pid\)/.test(fs.readFileSync(path.join(FN, 'send-email.js'), 'utf8')), 'a text or an e-mail from the CRM stops the clock right away');
PT._D.answeredSince = async (pid, iso) => !!answered[pid] && Date.parse(answered[pid]) > Date.parse(iso);

console.log('4. several messages → one');
clear(); await cmsg('Hello?'); T += 20e3; await cmsg('Is the crew coming?'); T += 20e3; await cmsg('The dog is out'); await run(TEN + 3 * MIN, MIN);
ok(to(PM).length === 1 && ['Hello?', 'Is the crew coming?', 'The dog is out'].every(x => to(PM)[0].body.includes(x)), 'three messages in a row → one text', sent);
await run(TEN + 5 * H, 5 * MIN); ok(reminders().length === 1 && /⏰ 3 messages, no answer in 3 h/.test(reminders()[0].body) && near(reminders()[0].at, TEN + 3 * H), 'one reminder that says 3, on the first one\'s clock', reminders());
console.log('    ' + (reminders()[0] || {}).body);
clear(); await cmsg('First'); await run(TEN + H); answered[S.pid] = new Date(TEN + 30 * MIN).toISOString(); T = TEN + 2 * H; await cmsg('Second'); await run(TEN + 4 * H);
ok(!reminders().length, 'the first was answered some other way: the second has its own clock', reminders());
await run(TEN + 6 * H); ok(reminders().length === 1 && near(reminders()[0].at, TEN + 5 * H) && !/First/.test(reminders()[0].body), 'and its own reminder 3 hours after it', reminders());

{ clear(); await cmsg('Text me back'); await run(TEN + H); const was = PT._D.answeredSince; PT._D.answeredSince = async () => true; ok(await PT.recheck(S.pid) && !(await PT.waiting(S.pid)) && !(await PT.recheck(S.pid)), 'recheck closes a waiting thread, once'); PT._D.answeredSince = was; }
console.log('5. quiet hours');
const E430 = AT('2026-12-09T22:30:00Z'), SEVEN = AT('2026-12-10T13:00:00Z');
clear(E430); await cmsg('Are you coming tomorrow?'); await run(E430 + 5 * MIN); ok(to(PM).length === 1 && near(to(PM)[0].at, E430), '4:30 PM: his text at once');
await run(SEVEN - MIN); ok(!reminders().length, '7:30 PM is quiet: nothing'); await run(SEVEN + 2 * H, MIN);
ok(reminders().length === 1 && central(reminders()[0].at) === 'Thu 7:00 AM', 'the reminder at 7:00 AM, once', reminders().map(x => central(x.at)));
console.log('    ' + (reminders()[0] || {}).body);
clear(AT('2026-12-10T02:00:00Z')); await cmsg('Evening question'); await run(SEVEN + 5 * MIN); ok(to(PM).length === 1 && central(to(PM)[0].at) === 'Thu 7:00 AM' && !reminders().length, '8 PM: his text at 7:00 AM and no reminder with it', sent.map(x => central(x.at)));
await run(SEVEN + 4 * H, MIN); ok(reminders().length === 1 && central(reminders()[0].at) === 'Thu 10:00 AM', 'the reminder 3 hours after he could see it');
clear(AT('2026-12-10T02:00:00Z')); await cmsg('🚨 Water is pouring through the ceiling, emergency'); await run(T + 5 * MIN); ok(to(PM).length === 1, 'an emergency goes at once, at 8 PM');
const FRI = AT('2026-12-11T22:30:00Z'), MON = AT('2026-12-14T13:00:00Z');
clear(FRI); await cmsg('Friday question'); await run(MON - MIN, 30 * MIN); ok(to(PM).length === 1 && !reminders().length, 'Friday 4:30 PM: his text; nothing on the weekend', sent.map(x => central(x.at)));
await run(MON + 30 * H, 10 * MIN); ok(reminders().length === 1 && near(reminders()[0].at, MON), 'Monday 7 AM: both are due, one goes', reminders().map(x => central(x.at)));

console.log('6. text or push, never both');
clear(); row = { [S.pm.email]: { on: false } }; await cmsg('No texts please'); await run(TEN + 4 * H); ok(!to(PM).length && pmPush().length === 1 && /⏰/.test(pmPush()[0].p.title), 'his texts are off → the reminder is a phone push', { sent, pushes });
clear(); remind = false; await cmsg('Quiet please'); await run(TEN + 26 * H); ok(to(PM).length === 1 && !reminders().length && !pmPush().length && todos.length === 1, 'the automation off → his text and the office step stay, no reminders', sent);
const AUTO = require(FN + '/_lib/automations.js'), A = AUTO.LIST.find(a => a.key === 'portal_pm_remind'); ok(A && A.defaultOn && A.group === 'staff' && fs.readFileSync(path.join(build, 'index.html'), 'utf8').includes("'portal_pm_remind'"), 'one row in the automations list, on by default', A);

console.log('7. no PM → the office; an APM sees no amounts');
clear(); setJob(S.pid, { pm: '', pmEmail: undefined }); await cmsg('Who has my job?'); await run(TEN + 3 * MIN); ok(!to(PM).length && todos.length === 1 && notices.length === 1 && !to(OFF).length, 'no PM: the office has it in the CRM at once', { todos, sent });
clear(); setJob(S.pid, { apm: 'Abe Helper' }); await cmsg('Is the $4,500 deposit in?'); await run(TEN + 4 * H); ok(to(APM).length === 2 && to(APM).every(x => !/\$|4,500/.test(x.body)) && !todos.length, 'the APM runs the job: he has the text and the reminder, no dollar amounts', to(APM));
setJob(S.pid, { pm: S.pm.name, pmEmail: S.pm.email, apm: undefined }); clear(); await cmsg('Is the $4,500 deposit in?'); await run(TEN + 3 * MIN); ok(/\$4,500/.test(to(PM)[0].body), 'the PM sees the words as written');

console.log('8. every other way a customer writes');
const SAID = require(FN + '/_lib/portalsaid.js'), proj = () => W.get('projects').find(p => p.id === S.pid);
const way = async (name, f, re) => { clear(); const n0 = rows().length; let x; try { x = await f(); } catch (e) { x = { threw: String(e && e.stack || e).slice(0, 400) }; } await run(TEN + 3 * MIN, MIN); const l = rows().slice(n0).filter(m => m.side === 'them' && m.project_id === S.pid);
  ok(to(PM).length === 1 && re.test(to(PM)[0].body) && l.length === 1 && re.test(l[0].text), name + ' → his phone, and in the thread', { x: x && (x.data || x.out || x), sent, l }); };
await way('a change request', () => W.handlerCall('portal-req', { action: 'change', projectId: S.pid, text: 'Please add an outlet by the sink' }, TOK), /outlet by the sink/);
await way('a warranty note', () => W.handlerCall('portal-extra', { action: 'issue', text: 'The back door sticks', where: 'Kitchen' }, TOK), /back door sticks/);
await way('a date change', async () => { const l = W.get('schedule') || []; W.put('schedule', l.concat([{ id: 'SCHX', pid: S.pid, projectId: S.pid, title: 'Cabinets', date: '2027-03-02', customerVisible: true, shareCustomer: true, custVisible: true, portalShare: true }])); W.resetCaches(); require(FN + '/portal-access.js')._core._reset(); return W.handlerCall('portal-access', { action: 'c-sched-req', projectId: S.pid, rowId: 'SCHX', rowName: 'Cabinets', date: '2027-03-09', reason: 'We are out of town' }, TOK); }, /out of town/);
await way('a check-in note', () => require(FN + '/_lib/gcp.js').custCheckin({ projects: W.get('projects'), users: W.get('users') }, proj(), { mood: 'ok', note: 'The yard is messy' }, '1.1.1.1'), /yard is messy/);
{ const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await way('a note on a photo', () => W.handlerCall('portal', { action: 'photo-add', data: png.toString('base64'), note: 'Is this crack normal?' }, TOK), /crack normal/); }
await way('any comment (the shared helper)', () => SAID.said(proj(), '🎨 Cabinets: can we see it in grey?', {}), /in grey/);
{ clear(); await SAID.said(proj(), 'Same words', {}); const n = rows().length; await SAID.said(proj(), 'Same words', {}); ok(rows().length === n, 'the same words twice in a row are one message'); }
{ clear(); const n0 = rows().length; const PMG = require(FN + '/_lib/propmgr.js'); await SAID.said(proj(), 'Trash day moved to Friday', { board: { cid: S.customer.id, propId: 'gen' }, customer: 'Oak Court' }); await run(TEN + 3 * MIN, MIN); const code = (/Reply ([A-Z0-9]{4}) \+/.exec((to(PM)[0] || {}).body) || [])[1];
  ok(code && !/Q032 \+/.test(to(PM)[0].body) && rows().length === n0, 'a property board post → his phone, with its own code', sent);
  r = await txt(PM, code + ' got it, thanks'); const bd = (W.get(PMG.BOARD_KEY) || []).slice(-1)[0] || {}; ok(r && r.portal === 'posted' && bd.text === 'got it, thanks' && bd.side === 'us' && bd.cid === S.customer.id && rows().length === n0, 'his answer goes on that board, not in the job thread', { r, bd });
  sent.length = 0; await run(TEN + 26 * H, 30 * MIN); ok(!reminders().length, 'and the clock stops'); }
{ clear(); await SAID.said(proj(), '🏗 Change requested: add a door', { noReply: true, customer: 'Big GC' }); await run(TEN + 5 * H, 10 * MIN); ok(to(PM).length === 1 && !/Reply /.test(to(PM)[0].body) && /Answer in the CRM: crm\.grayco-cs\.com/.test(to(PM)[0].body), 'a contractor\'s page has no message thread: a text that points to the CRM, no code', sent); }
{ clear(AT('2026-12-10T05:00:00Z')); await SAID.said(proj(), '🏢 Service call: No heat, emergency', { calm: true }); await run(T + H); const at11 = to(PM).length; await run(SEVEN + 5 * MIN); ok(at11 === 0 && to(PM).length === 1 && central(to(PM)[0].at) === 'Thu 7:00 AM', 'a 24 to 48 hour service call at 11 PM (owner 12/22): no text at night even with the word "emergency"; 7 AM', { at11, sent }); }
const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
ok(['_lib/portalreq.js', '_lib/propmgr.js', '_lib/portalchoices.js', '_lib/schedsync.js', '_lib/gcp.js', 'gc-portal.js', 'portal-extra.js', 'portal-sign.js', 'portal-plus.js', 'portal.js', 'homesel.js'].every(f => /portalsaid\.js'\)/.test(src(f))), 'each way in uses it');

console.log('9. an automatic post is not an answer');
clear(); await cmsg('Still there?'); W.TABLES.gc_portal_msg = rows(); await require(FN + '/portal-access.js')._core.msgInsert(S.pid, 'c', 'gc', 'GrayCo', 'Rain tomorrow: your day moves to Friday', [], { auto: true }); await run(TEN + 4 * H);
ok(reminders().length === 1, 'a weather note by itself → he is still reminded', reminders());
ok(/auto: true/.test(src('_lib/schedreview.js')), 'the weather notes are marked automatic');
ok(!/setInterval|setTimeout/.test(src('_lib/portaltext.js') + src('_lib/portalsaid.js')) && !/\b(alert|confirm|prompt)\(/.test(src('_lib/portaltext.js')), 'no timers of its own');
console.log('10. an Insurance PM: no reminder after 3 and 24 hours (owner 12/24), at once and the office step stay');
{ const e0 = JSON.stringify(W.get('users')), pmU = JSON.parse(e0).find(u => /project manager/i.test(String(u.role)) && String(u.phone || '').replace(/\D/g, '').slice(-10) === PM) || {}, set = (role, staff) => { const l = JSON.parse(e0); l.forEach(u => { if (u.email === pmU.email) u.role = role; }); W.put('users', l); W.resetCaches(); SA._D.people = async () => ({ users: l, staff }); };
  ok(!!pmU.email, 'the made-up PM is there');
  for (const [n, role, staff, want] of [['by his role', 'Insurance', [], 0], ['the senior position, whatever the list says', 'Project Manager', [{ email: pmU.email, active: true, position_id: 'senior_insurance_pm' }], 0], ['by position', 'Project Manager', [{ email: pmU.email, active: true, position_id: 'insurance_pm' }], 0], ['a normal PM position on the same day', 'Project Manager', [{ email: pmU.email, active: true, position_id: 'pm' }], 2]]) {
    clear(); set(role, staff); await cmsg('Is the adjuster coming today?'); await run(TEN + 3 * H - MIN); const once = to(PM).length; pushes.length = 0; sent.length = 0; await run(TEN + 25 * H, 5 * MIN);
    ok(reminders().length === want && (want || !to(PM).length && !pmPush().length) && todos.length === 1 && once === 1, n + ': ' + want + ' reminders, the first one and the office step as before', { rem: reminders().length, once, todos: todos.length, sent: sent.length }); }
  W.put('users', JSON.parse(e0)); W.resetCaches(); }
console.log('\nPORTALREPLY_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
