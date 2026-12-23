// test_PORTALTEXT2_fn.mjs <build-dir> — patches PORTALTEXT2 + PORTALPO (owner 12/9). Offline: the custportal world (in-memory Supabase /
// Resend, made-up people and jobs); every text, push, To-Do and CRM message goes to a fake — nobody is contacted.
//   A. at once: the job's PM AND estimator get the text; the job's PO is the reply code ("… Reply Q032 + your answer …")
//   B. PO replies: "Q032 answer", "q032- answer", "Q032: answer", "PO Q032 answer", "#Q032 answer", "answer Q032" → the portal thread
//   C. "Q032 note …" stays a job note; a PO with no live thread (answered, quiet 30 min) is a job note again; unassigned staff / strangers:
//      nothing posted, nothing about the job said
//   D. an open lead-text code that reads like the PO: the PO wins only for staff assigned to the job
//   E. a job with no PO → the random code; "Which one?" lists the POs
//   F. 24 h unanswered → the OFFICE (by role) in the CRM only: To-Do + profile message + notification, never a text; once
//   G. 48 h → the Owners: the coded text (⏰ No answer in 48 h) + the CRM message; once; Owner quiet hours (texts until 9 PM, then 7 AM)
//   H. a staff answer stops it — by text at 30 h, or in the CRM: To-Do closed, messages taken back, no Owner step
//   I. no PM and no estimator → the office at once, the Owners 24 h later; the clock keeps the first message's time
//   J. the CRM To-Do's 💬 Open thread button (tools/patch_PORTALTEXT2.py, idempotent)
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const FN = path.join(build, 'netlify/functions');
const S = W.S;
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_FROM_ALERTS', 'SMS_ALERTS_OFF', 'OWNER_EMAILS'].forEach(k => { delete process.env[k]; });
W.seedSample({ photos: 4, crmDocs: false }); W.resetCaches();
const TOK = { 'x-portal-token': S.link }, PMH = { Authorization: 'Bearer good-pm' };
const PM = '9015550142', ADM = '9015550199', EST = '9015550177', OFF = '9015550166', OFM = '9015550155', STRANGER = '9015550400';
W.put('users', W.get('users').concat([
  { id: 'U4', name: 'Eli Estimator', email: 'est.sample@grayco-cs.com', phone: '901-555-0177', role: 'Estimator', active: true },
  { id: 'U5', name: 'Olive Office', email: 'office.sample@grayco-cs.com', phone: '901-555-0166', role: 'Office', active: true },
  { id: 'U6', name: 'Max Manager', email: 'officemgr.sample@grayco-cs.com', phone: '901-555-0155', role: 'Office Manager', active: true }]));
const OFFICE = ['office.sample@grayco-cs.com', 'officemgr.sample@grayco-cs.com'], OWNER = 'admin.sample@grayco-cs.com';
function setJob(id, patch){ const l = W.get('projects'); const p = l.find(x => x.id === id); Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete p[k]; else p[k] = patch[k]; }); W.put('projects', l); W.resetCaches(); }
setJob(S.pid, { autoPO: 'Q032', estimator: 'Eli Estimator' }); setJob(S.other, { autoPO: 'K1234' });
const AT = iso => Date.parse(iso), H = 3600e3;
let T = AT('2026-12-09T16:00:00Z');   /* Wednesday 10 AM Central */
const kv = {}, sent = [], todos = [], done = [], notices = [], dropped = [], pushes = [];
let lsa = {}, answeredDb = {};
const SA = require(FN + '/_lib/smsalert.js'), PT = require(FN + '/_lib/portaltext.js'), J = require(FN + '/_lib/jobmsgnotify.js'), SQ = require(FN + '/_lib/staffquiet.js'), PA = require(FN + '/portal-access.js');
const cas = k => async f => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(SA._D, { now: () => T, kvGet: async k => kv[k], kvCas: (k, f) => cas(k)(f), send: async (to, body, from) => { sent.push({ to, body, from }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, hours: async () => null, people: async () => ({ users: W.get('users'), staff: [] }), textLog: async () => true,
  jobs: async () => ({ projects: W.get('projects'), gc_deleted_projects: [] }), textNote: async () => true });
const ownersMap = () => { const m = {}; require(FN + '/_lib/owners.js').admins(W.get('users'), []).forEach(x => { m[x.email] = true; }); return m; };
/* PMTEXTSTRICT (owner 12/22): a PM gets a 🔔 instead (test_PORTALTEXT_fn.mjs part 0); off here: this file runs the text + code mechanics */
Object.assign(PT._D, { team: async () => false, now: () => T, kvCas: cas('gc_portal_text'), autoOn: async () => true, lsaCodes: async () => ({}), lsaFor: async () => lsa, projects: async () => W.get('projects'),
  quietFn: async () => (e, ms) => SQ.quietFor(ms, SQ.DEF, e, ownersMap()),
  todo: async (id, label, note, extra) => { if (todos.some(x => x.id === id)) return false; todos.push({ id, label, note, extra }); return true; },
  todoDone: async (ids, why) => { done.push({ ids, why }); return { ok: true }; },
  notice: async rec => { if (notices.some(x => x.id === rec.id)) return true; notices.push(rec); return true; },
  noticeDrop: async ids => { dropped.push(...ids); return true; },
  push: async (to, p) => { pushes.push({ to, p }); return { to }; },
  answeredSince: async pid => !!answeredDb[pid] });
Object.assign(J._D, { now: () => T, away: async () => ({}), quiet: async () => false, push: async to => ({ to }), text: async () => { throw new Error('no plain text for portal messages'); }, stateCas: cas('jm') });
const to = ph => sent.filter(x => x.to === ph);
const rows = () => (W.TABLES.gc_portal_msg || []);
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMP2_' + (++sid));
const cmsg = text => W.handlerCall('portal-access', { action: 'c-send', text }, TOK);
const proj = id => W.get('projects').find(p => p.id === id);
const later = async ms => { T += ms; return PT.flush(); };
let T0 = T; const at = async h => { T = T0 + h * H; return PT.flush(); };
function clear(){ Object.keys(kv).forEach(k => { delete kv[k]; }); [sent, todos, done, notices, dropped, pushes].forEach(l => { l.length = 0; }); lsa = {}; answeredDb = {}; }
const officeTexted = () => sent.some(x => x.to === OFF || x.to === OFM);

console.log('A. at once: PM + estimator, the PO is the code');
clear();
let r = await cmsg('Will the crew need the side gate open?');
ok(r.data.ok && !sent.length, 'c-send ok; the ~2-minute bundle waits');
await later(100e3);
let b = (to(PM)[0] || {}).body || '';
ok(b === 'GrayCo: 💬 Sample (portal) · Sample Customer — Roof & Kitchen (Q032): "Will the crew need the side gate open?" Reply Q032 + your answer to post it in the portal.', 'the PM\'s text: "… Reply Q032 + your answer to post it in the portal."', b);
console.log('    PM TEXT: ' + b);
ok(to(EST).length === 1 && /Reply Q032 \+/.test(to(EST)[0].body), 'the job\'s estimator gets it too (by assignment), same PO code', sent);
ok(!to(ADM).length && !officeTexted(), 'nobody else is texted', sent);

console.log('B. PO reply formats → the portal thread');
const forms = [['Q032 we will be there thursday', 'we will be there thursday'], ['q032- yes Mrs smith we will be there thursday', 'yes Mrs smith we will be there thursday'], ['Q032: gate is fine', 'gate is fine'],
  ['PO Q032 see you then', 'see you then'], ['#Q032 lower risk', 'lower risk'], ['thanks, see you at 9 Q032', 'thanks, see you at 9'], ['po# q032 ok', 'ok']];
for (const [f, want] of forms) { const tk = PT.tokens(f).find(x => x.code === 'Q032'); ok(tk && tk.po && PT.answerOf(f, tk) === want, 'parse "' + f + '" → "' + want + '"', tk && PT.answerOf(f, tk)); }
for (const [f, want] of forms.slice(0, 6)) { sent.length = 0; const n0 = rows().length; r = await txt(PM, f); const last = rows().slice(-1)[0] || {};
  ok(r && r.portal === 'posted' && rows().length === n0 + 1 && last.text === want && last.project_id === S.pid && last.side === 'gc' && last.author === S.pm.name, 'posted: "' + f + '"', { r, last });
  ok(to(PM).length === 1 && to(PM)[0].body === 'GrayCo: ✓ Sent to Sample in the portal', '  "✓ Sent to Sample in the portal"', sent); }
let st = await W.handlerCall('portal-access', { action: 's-thread', projectId: S.pid, party: 'c' }, PMH);
ok((st.data.messages || []).some(x => x.by === S.pm.name + ' (via text)' && /thursday/.test(x.text)), 'the CRM thread shows "(via text)"');

console.log('C. job notes and the wrong people');
sent.length = 0; let n0 = rows().length;
r = await txt(PM, 'Q032 note crew finished the tear-off');
ok(rows().length === n0 && r && r.jobNote === 'added', '"Q032 note …" stays a job note (never the customer)', r);
r = await txt(OFF, 'Q032 I can answer that');
ok(rows().length === n0 && r && r.portal == null, 'office staff not assigned to the job, other phone → nothing posted', r);
/* TEXTJOB (owner 12/23): the office may text a note to any job; it is filed as a staff note, and the answer says so */
ok(to(OFF).every(x => !/side gate|thursday/i.test(x.body)) && to(OFF).some(x => /^GrayCo: added to Q032 .* notes\./.test(x.body)), 'it is a staff note on that job, and the customer\'s message is not texted back', to(OFF));
r = await SA.staffInbound(STRANGER, 'Q032 hello', 'SMP2_X');
ok(r === null && rows().length === n0, 'a non-staff phone → the normal customer-text path', r);
T += 31 * 60e3; sent.length = 0;
r = await txt(PM, 'Q032 roof dried in today');
ok(rows().length === n0 && r && r.jobNote === 'added', 'answered and quiet for 30 min → a PO text is a job note again (no live thread)', r);

console.log('D. an open lead code that reads like the PO');
await cmsg('One more question'); await later(100e3); sent.length = 0; n0 = rows().length;
lsa = { Q032: 1 };
r = await txt(PM, 'Q032 yes');
ok(r && r.portal === 'posted' && rows().length === n0 + 1, 'the PM (assigned) → the PO wins', r);
await cmsg('And the dog?'); await later(100e3);
/* the Owner got this thread's text too (as a 48 h escalation would send it) — not assigned: a lead code that reads Q032 wins for him */
{ const s0 = PT.loadState(kv.gc_portal_text); s0.codes['PO:Q032:' + OWNER] = { code: 'Q032', po: true, email: OWNER, name: 'Avery Admin', pid: S.pid, phone: ADM, at: new Date(T).toISOString(), last: new Date(T).toISOString(), cust: 'Sample', job: 'x' }; kv.gc_portal_text = s0; }
n0 = rows().length;
r = await txt(ADM, 'Q032 good');
ok(rows().length === n0 && !(r && r.portal), 'an Owner NOT assigned, with an open lead code "Q032" on his phone → not a portal reply', r);
lsa = {};
r = await txt(ADM, 'Q032 we will call you');
ok(r && r.portal === 'posted' && rows().length === n0 + 1, 'no clashing lead code → the Owner\'s PO reply posts (it was texted to his phone)', r);

console.log('E. no PO → the random code; "Which one?" lists the POs');
clear(); setJob(S.other, { autoPO: undefined });
await PA._portalpol.custMsgNotify(proj(S.other), 'MO1', 'Is the deck wood here yet?'); await later(100e3);
const rc = (/ Reply ([A-Z0-9]{4,5}) \+/.exec((to(PM)[0] || {}).body || '') || [])[1];
ok(PT.CODE_RE.test(rc || ''), 'a job with no PO → the random code (' + rc + ')', sent);
setJob(S.other, { autoPO: 'K1234' }); clear();
await PA._portalpol.custMsgNotify(proj(S.other), 'MO2', 'Is the deck wood here yet?'); await later(100e3);
await cmsg('Gate code?'); await later(100e3);
ok(/Reply K1234 \+/.test((to(PM)[0] || {}).body) && /Reply Q032 \+/.test((to(PM)[1] || {}).body), 'two jobs → K1234 and Q032', sent);
sent.length = 0; r = await txt(PM, 'Tomorrow at 9');
ok(r && r.portal === 'which' && /^GrayCo: Which one\? Start your reply with the code, e\.g\. (Q032|K1234) your message \((Q032|K1234) .*, (Q032|K1234) .*\)\. Nothing was sent\.$/.test((to(PM)[0] || {}).body), '"Which one?" lists the POs', sent);
console.log('    WHICH: ' + ((to(PM)[0] || {}).body));
sent.length = 0; r = await txt(PM, 'K1234 tomorrow at 9');
ok(r && r.portal === 'posted' && rows().slice(-1)[0].project_id === S.other, 'K1234 → the deck job');

console.log('F. 24 h unanswered → the office, in the CRM only');
clear(); T0 = T = AT('2026-12-09T16:00:00Z');   /* Wed 10 AM Central */
await cmsg('Hello, is anyone there?'); await later(100e3);
await at(20); await cmsg('Still waiting on an answer'); await later(100e3);   /* a second message (6 AM Thu: texts held to 7) does not restart the clock */
await at(23.5);
ok(!todos.length && !notices.length, '23.5 h: nothing yet', todos);
sent.length = 0;
await at(24.05);
const td = todos[0] || {};
ok(todos.length === 1 && td.label === '💬 Customer waiting 24h — Sample · Sample Customer — Roof & Kitchen (Q032): "Still waiting on an answer"' && td.extra && td.extra.kind === 'portal_wait' && td.extra.pid === S.pid, '24 h: ONE office To-Do "💬 Customer waiting 24h — <customer> · <job>: "<msg>"" (💬 Open thread)', todos);
const nOff = notices.find(x => /_office$/.test(x.id)) || {};
ok(nOff.recipients && nOff.recipients.map(x => x.email).sort().join() === OFFICE.slice().sort().join() && nOff.channels.join() === 'crm', 'a message on the office staff\'s CRM profile — the office by role (Office + Office Manager), nobody else', nOff);
ok(pushes.length === 1 && pushes[0].to.slice().sort().join() === OFFICE.slice().sort().join() && /\?portaled=PSAMPLE1$/.test(pushes[0].p.url), 'a CRM notification to the office (opens the thread)', pushes);
ok(!officeTexted() && sent.length === 1 && to(PM).length === 1 && /⏰ 2 messages, no answer in 24 h/.test(sent[0].body), 'NO text to the office at 24 h; the PM has his second reminder (PORTALREPLY, owner 12/23)', sent);
await later(2 * 60e3); await later(30 * 60e3);
ok(todos.length === 1 && notices.length === 1 && pushes.length === 1, 'no duplicates on the next runs');

console.log('G. 48 h → the Owners');
await at(47.5);
ok(!to(ADM).length, '47.5 h: not yet');
await at(48.05);   /* Fri 10:03 AM Central */
b = (to(ADM)[0] || {}).body || '';
ok(to(ADM).length === 1 && /^GrayCo: ⏰ No answer in 48 h — 💬 Sample \(portal\) · Sample Customer — Roof & Kitchen \(Q032\): .*Reply Q032 \+ your answer to post it in the portal\.$/.test(b) && to(ADM)[0].from === '+19015550999', '48 h: the Owner gets the coded text from GrayCo Text', b);
console.log('    OWNER TEXT: ' + b);
const nOwn = notices.find(x => /_owners$/.test(x.id)) || {};
ok(nOwn.recipients && nOwn.recipients.map(x => x.email).join() === OWNER && /Customer waiting 48h/.test(nOwn.subject), '+ the CRM message to the Owners (by role)', nOwn);
ok(!officeTexted(), 'still no office text');
const c48 = sent.length; await later(2 * 60e3); await later(5 * H);
ok(sent.length === c48 && notices.length === 2, 'no duplicate Owner text / notice');

console.log('H. a staff answer stops the escalation');
clear(); T0 = T = AT('2026-12-09T16:00:00Z');
await cmsg('Can someone call me?'); await later(100e3);
await at(24.1);
ok(todos.length === 1 && notices.length === 1, '24 h: the office step', todos);
await at(30);
sent.length = 0; r = await txt(PM, 'Q032 sorry for the wait, calling you now');
ok(r && r.portal === 'posted', '30 h: the PM answers by text', r);
ok(done.some(d => d.ids.indexOf(todos[0].id) >= 0) && dropped.indexOf(notices[0].id) >= 0, 'the office To-Do is closed and the profile message taken back', { done, dropped });
await at(48.1); await at(50);
ok(!to(ADM).length && notices.length === 1, '48 h: no Owner text, no Owner notice', sent);
/* the CRM answer stops it too (portal-access s-send → msgInsert) */
clear(); T0 = T = AT('2026-12-09T16:00:00Z');
await cmsg('Another question'); await later(100e3); await at(24.1);
await at(30);
r = await W.handlerCall('portal-access', { action: 's-send', projectId: S.pid, party: 'c', text: 'Answered from the CRM' }, PMH);
ok(r.data.ok && done.length === 1 && dropped.length === 1 && !PT.loadState(kv.gc_portal_text).wait[S.pid], 'an answer in the CRM stops it (To-Do closed, message taken back)', { r: r.data, done, dropped });
await at(48.1); await at(50);
ok(!to(ADM).length && notices.length === 1, 'and no Owner step');
/* an answer found in the thread at step time (written some other way) stops it without a notice */
clear(); T0 = T = AT('2026-12-09T16:00:00Z');
await cmsg('Third question'); await later(100e3); answeredDb[S.pid] = true;
await at(24.1);
ok(!todos.length && !notices.length && !PT.loadState(kv.gc_portal_text).wait[S.pid], 'already answered in the thread → no office step');
/* an Owner text waiting for the morning is dropped when someone answers */
clear(); T0 = T = AT('2026-12-10T04:00:00Z');   /* 10 PM Central Wednesday */
await cmsg('Late question'); await later(100e3);
await at(24.1); await at(48.1);   /* Friday 10 PM: the Owner step — the text waits (Owners until 9 PM) */
ok(notices.some(x => /_owners$/.test(x.id)) && !to(ADM).length, '48 h at 10 PM: the Owners\' CRM message now, the text held (Owner quiet hours)', sent);
r = await W.handlerCall('portal-access', { action: 's-send', projectId: S.pid, party: 'c', text: 'Got it' }, PMH);
T = AT('2026-12-12T13:05:00Z'); await PT.flush();   /* Saturday 7:05 AM — the setting marks Saturday quiet; Monday 7 AM */
T = AT('2026-12-14T13:05:00Z'); await PT.flush();
ok(!to(ADM).length, 'answered → the held Owner text never goes', sent);

console.log('I. no PM and no estimator → the office first, the Owners 24 h later');
clear(); setJob(S.pid, { pm: '', estimator: undefined }); T0 = T = AT('2026-12-09T16:00:00Z');
await cmsg('Who is handling my job?'); await later(100e3);
ok(!sent.length && todos.length === 1 && /^💬 Customer waiting \(no PM or estimator\) — Sample/.test(todos[0].label) && notices.length === 1 && !officeTexted(), 'at once: the office in the CRM (To-Do + message), no text to anyone', { todos, sent });
await at(23);
ok(!to(ADM).length, '23 h: not the Owners yet');
await at(24.1);
ok(to(ADM).length === 1 && /⏰ No answer in 24 h/.test(to(ADM)[0].body) && /Reply Q032 \+/.test(to(ADM)[0].body) && notices.length === 2, '24 h: the Owners (text with the code + CRM message)', sent);
ok(!officeTexted(), 'the office is never texted');
setJob(S.pid, { pm: S.pm.name, estimator: 'Eli Estimator' });

console.log('J. Owner quiet hours, clocks through the night');
clear(); T0 = T = AT('2026-12-10T02:30:00Z');   /* 8:30 PM Central Wednesday */
await cmsg('Evening question'); await later(100e3);
ok(!to(PM).length, 'the PM (employee) is held after 6 PM');
await at(24.1); await at(48.05);   /* Friday 8:33 PM: Owner step */
ok(to(ADM).length === 1, '48 h at 8:30 PM: the Owner text goes (Owners until 9 PM)', sent);

console.log('K. the CRM button');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(html.includes("t.kind === 'portal_wait' && t.pid) o.act = { l: '💬 Open thread'") && (html.match(/patch PORTALTEXT2/g) || []).length === 1, 'the To-Do "💬 Open thread" button is in the page (once)');
const again = execFileSync('python3', [path.join(build, 'tools/patch_PORTALTEXT2.py'), path.join(build, 'index.html')]).toString();
ok(/already patched/.test(again), 'the patch is idempotent: ' + again.trim());
ok(!/alert\(|confirm\(/.test(fs.readFileSync(path.join(FN, '_lib/portaltext.js'), 'utf8')), 'no alert / confirm');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
