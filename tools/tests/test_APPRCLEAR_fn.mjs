/* patch APPRCLEAR — server tests: node tools/tests/test_APPRCLEAR_fn.mjs [build-dir]
   Owner 12/9 (a photo of Owner 2's ✅ My Approvals): "I already cleared these this is in nicks".
   Made-up people / jobs / leads; a mocked cloud; nothing leaves the machine (Resend is only counted).
   · one admin decides (approve / don't approve / approve-don't send) → a second admin's decision on the same item is refused
     (409) with "Already handled by <who> (<role>) at <time>", and nothing is sent twice
   · the decision closes the escalation's copies: the office To-Do "appr_esc_<id>" (done) and its gc_appr_notices (closed)
   · the 15-minute run (approval-escalate.js → apprSweep): stale escalation To-Dos of decided / removed items close; an admin's
     "don't approve" that never reached the list (its "↩ Fix and resend" To-Do is open) is recorded as that admin — never
     an office deny, never one older than a resubmit; nothing is sent
   · "Escalated — admins didn't answer in 24h" never fires for an item an admin answered; a resubmitted / re-assigned item starts
     a fresh 24 h */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
/* the clock stands in late January 2027: messages to customers start January 4 and nothing made before that day goes out (NEWONLY) */
const RD = Date, SHIFT = RD.parse('2027-01-20T18:00:00Z') - RD.now();
globalThis.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + SHIFT); } static now() { return RD.now() + SHIFT; } };
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const KV = {}, SENT = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x]).map(x => KV[x]));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
const set = (k, v) => { KV[k] = { key: k, value: v, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; };
const get = k => { const v = KV[k] && KV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };

const ESC = require(FN + '/approval-escalate.js');   /* installs the data-entry guard first, like production */
const portal = require(FN + '/portal.js'), C = portal._core;
const PZ = require(FN + '/_lib/pause.js');

const DOM = '@grayco-cs.com';
const USERS = [{ id: 'u1', name: 'Demo Owner One', email: 'owner1.demo' + DOM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Owner Two', email: 'owner2.demo' + DOM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: 'office.demo' + DOM, role: 'Office Admin', active: true },
  { id: 'u4', name: 'Demo PM', email: 'pm.demo' + DOM, role: 'Project Manager', active: true }];
const O1 = { email: 'owner1.demo' + DOM, role: 'admin', name: 'Demo Owner One' }, O2 = { email: 'owner2.demo' + DOM, role: 'admin', name: 'Demo Owner Two' }, OFF = { email: 'office.demo' + DOM, role: 'office', name: 'Office Demo' };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const list = () => get('gc_approval_queue') || [];
const item = id => list().find(x => x.id === id);
const tasks = () => get('gc_office_tasks') || [];
const task = id => tasks().find(t => t.id === id);
const notices = () => get('gc_appr_notices') || [];
function lead(id, extra){
  return Object.assign({ id, kind: 'lead_first_contact', title: '', jobId: 'LEADIN-' + id, jobName: 'Website lead — Sample Lead ' + id, pm: '', pmEmail: '', channel: 'email', to: 'lead.' + id.toLowerCase() + '@sample-customer.test',
    subject: 'GrayCo Construction — we received your request', html: '<p>Thanks for reaching out.</p>', text: 'Thanks for reaching out.', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting',
    createdAt: ago(70), updatedAt: ago(70), adminSince: ago(70), meta: {} }, extra || {});
}
function seed(items, extraTasks){
  for (const k of Object.keys(KV)) delete KV[k]; SENT.length = 0;
  set('users', USERS);
  set('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active' }]);
  set('leads', items.map(i => ({ id: String(i.jobId || i.id), name: i.jobName, email: i.to, createdAt: ago(71), updatedAt: ago(71) })));   /* new customers: first added after January 4 */
  set('gc_automation_pause', { on: false }); PZ.reset();
  set('gc_approval_queue', JSON.stringify(items));
  set('gc_office_tasks', JSON.stringify(extraTasks || []));
  set('gc_appr_notices', JSON.stringify([]));
}
/* the function's door, as the handler runs it */
async function decide(who, body){ const a = await C.approvalAction(body, who); await C.apprAfter(body, a); return a; }

/* 0. escalation: the 15-minute run makes the copies (office To-Do + notices) for an item nobody answered */
seed([lead('A'), lead('B'), lead('C'), lead('D'), lead('N', { approvals: [{ step: 'admin', by: 'Demo Owner One', role: 'admin', at: ago(60) }], status: 'sent', sentBy: 'Demo Owner One', sentAt: ago(60) })]);
let e = await C.escalateDue({});
ok('0. the 24 h escalation: the 4 waiting leads escalate (To-Do appr_esc_<id> + notices for office and admins); the one an admin answered does not', e.ok && e.escalated === 4 && !item('N').escalated && ['A', 'B', 'C', 'D'].every(id => item(id).escalated && task('appr_esc_' + id) && !task('appr_esc_' + id).done) && notices().length === 8, { e, n: notices().length });

/* 1. Owner 1 decides each kind; Owner 2's decision on the same item is refused, nothing goes twice */
let a = await decide(O1, { op: 'approve', id: 'A' });
ok('1a. Owner 1 approves A: sent once', a.status === 200 && a.out.sent && item('A').status === 'sent' && SENT.length === 1, { a: a.out, SENT: SENT.length });
ok('1b. …its escalation To-Do is done and its notices are closed', task('appr_esc_A').done === true && task('appr_esc_A').doneBy === 'Demo Owner One' && notices().filter(n => n.itemId === 'A').every(n => n.closed), { t: task('appr_esc_A'), n: notices().filter(n => n.itemId === 'A') });
let b = await decide(O2, { op: 'approve', id: 'A' });
ok('1c. Owner 2 (a stale card) approves A: refused 409 "Already handled by Demo Owner One (admin) at …", nothing sent again', b.status === 409 && !b.out.ok && b.out.already && b.out.already.by === 'Demo Owner One' && /^Already handled by Demo Owner One \(admin\) at .+ — approved and sent\.$/.test(b.out.error) && SENT.length === 1, b.out);
b = await decide(O2, { op: 'approve', id: 'A', noSend: true });
const b2 = await decide(OFF, { op: 'reject', id: 'A' });
ok('1d. …and "Approve — don\'t send" / the office\'s "Don\'t approve" on it are refused too (still sent once, status sent)', b.status === 409 && b2.status === 409 && item('A').status === 'sent' && SENT.length === 1, [b.out, b2.out]);

a = await decide(O1, { op: 'reject', id: 'B', reason: '' });
b = await decide(O2, { op: 'approve', id: 'B' });
ok('2. Owner 1 "✕ Don\'t approve" B → Owner 2\'s approve is refused ("not approved"), nothing sent, To-Do done', a.status === 200 && item('B').status === 'rejected' && b.status === 409 && /not approved\.$/.test(b.out.error) && SENT.length === 1 && task('appr_esc_B').done, { a: a.out, b: b.out });

a = await decide(O1, { op: 'approve', id: 'C', noSend: true });
b = await decide(O2, { op: 'approve', id: 'C' });
ok('3. Owner 1 "Approve — don\'t send" C → recorded, nothing sent; Owner 2\'s approve refused ("approved without sending"), To-Do done', a.status === 200 && item('C').status === 'recorded' && b.status === 409 && /approved without sending\.$/.test(b.out.error) && SENT.length === 1 && task('appr_esc_C').done, { a: a.out, b: b.out });

a = await decide(O1, { op: 'record', id: 'D' });
b = await decide(O2, { op: 'record', id: 'D' });
ok('4. record-only D by Owner 1, then by Owner 2 → refused, To-Do done', a.status === 200 && item('D').status === 'recorded' && b.status === 409 && b.out.already && task('appr_esc_D').done, { a: a.out, b: b.out });

/* 5. the 15-minute run tidies what is left: stale To-Dos (decided / removed items) + an admin's lost deny */
const denyT = (id, item, by, at, done) => ({ id, label: '↩ Fix and resend: x', note: '', done: !!done, addedAt: at, updatedAt: at, _deny: { key: 'ap2:' + item, src: 'queue', id: item, title: 'x', by, at, reason: 'wrong address', to: 'the office' } });
seed([
  lead('S', { status: 'sent', sentBy: 'Demo Owner One', sentAt: ago(5), approvals: [{ step: 'admin', by: 'Demo Owner One', role: 'admin', at: ago(5) }], escalated: { at: ago(40) } }),
  lead('F'), lead('G'), lead('H', { resubmittedAt: ago(1) }), lead('K'), lead('W')
], [
  { id: 'appr_esc_S', label: '⏫ Approve: S', done: false, addedAt: ago(40), updatedAt: ago(40) },
  { id: 'appr_esc_GONE', label: '⏫ Approve: an item no longer on the list', done: false, addedAt: ago(40), updatedAt: ago(40) },
  { id: 'appr_esc_W', label: '⏫ Approve: W (still waiting)', done: false, addedAt: ago(40), updatedAt: ago(40) },
  denyT('DENYF', 'F', 'Demo Owner One', ago(3)),
  denyT('DENYG', 'G', 'Office Demo', ago(3)),
  denyT('DENYH', 'H', 'Demo Owner One', ago(3)),
  denyT('DENYK', 'K', 'Demo Owner Two', ago(3), true)
]);
set('gc_appr_notices', JSON.stringify([{ id: 'esc_admins_S', to: 'admins', itemId: 'S', at: ago(40), text: 'x' }, { id: 'esc_admins_W', to: 'admins', itemId: 'W', at: ago(40), text: 'x' }]));
const r5 = await C.apprSweep({});
ok('5a. stale escalation To-Dos close: S (sent) and an item gone from the list; W (still waiting) stays open', r5.ok && task('appr_esc_S').done && task('appr_esc_GONE').done && !task('appr_esc_W').done, { r5, t: tasks().map(t => [t.id, t.done]) });
ok('5b. the notice of the decided item is closed, the waiting one\'s not', notices().find(n => n.itemId === 'S').closed && !notices().find(n => n.itemId === 'W').closed, notices());
ok('5c. Owner 1\'s lost "Don\'t approve" on F is recorded as Owner 1 (rejected, his reason kept), nothing sent', item('F').status === 'rejected' && item('F').rejectedBy === 'Demo Owner One' && /wrong address/.test(item('F').reason) && r5.denies === 1 && SENT.length === 0, { f: item('F'), r5 });
ok('5d. never: an office person\'s deny (G), a deny older than a resubmit (H), a deny whose To-Do is done (K)', item('G').status === 'waiting' && item('H').status === 'waiting' && item('K').status === 'waiting', [item('G').status, item('H').status, item('K').status]);
const r5b = await C.apprSweep({});
ok('5e. a second run changes nothing', r5b.ok && r5b.closed === 0 && r5b.denies === 0, r5b);

/* 6. the escalation clock */
seed([lead('R', { status: 'rejected', rejectedBy: 'Demo Owner One', rejectedAt: ago(30), escalated: { at: ago(40), why: 'x' }, adminSince: ago(70) })], [
  Object.assign(denyT('DENYR', 'R', 'Demo Owner One', ago(30), true))]);
/* SENTBACK rule: nothing goes back on Approvals unedited — the resend carries a change */
a = await C.approvalAction({ op: 'resubmit', id: 'R', edit: { text: 'Thanks for reaching out. We will call you today.' } }, O1);
ok('6a. a resubmitted item starts a fresh 24 h: not "escalated", adminSince now (no "admins didn\'t answer" at once)', a.status === 200 && item('R').status === 'waiting' && !item('R').escalated && item('R').escalatedBefore && Date.now() - Date.parse(item('R').adminSince) < 60e3 && !C.escalatedOrDue(item('R'), Date.now()), { a: a.out && (a.out.error || a.out.ok), item: item('R') });
e = await C.escalateDue({});
ok('6b. …and the 15-minute run does not escalate it again', e.escalated === 0 && !item('R').escalated, e);
seed([lead('M', { approvals: [{ step: 'admin', by: 'Demo Owner Two', role: 'admin', at: ago(2) }], status: 'scheduled', scheduledBy: 'Demo Owner Two', scheduledAt: ago(2) })]);
e = await C.escalateDue({});
ok('6c. an item one admin already answered (scheduled for 7 AM) is never escalated', e.escalated === 0 && !item('M').escalated, e);

/* 7. data-entry mode stays on: an approval is held (nothing leaves), it is still final — Owner 2 cannot send it again */
seed([lead('P')]); set('gc_automation_pause', { on: true, at: new Date().toISOString() }); PZ.reset();
a = await decide(O1, { op: 'approve', id: 'P' });
b = await decide(O2, { op: 'approve', id: 'P' });
/* patch WELCOMEAPPR item 4 (owner 12/15): an approved customer e-mail held by data-entry mode is kept as 'scheduled' + pauseHeld
   ("held until Jan 1") and goes out by itself when the pause ends — no longer marked "sent" */
ok('7. data-entry mode: Owner 1\'s approve leaves nothing (held until the pause ends), the item is decided; Owner 2\'s approve is refused', a.status === 200 && item('P').status === 'scheduled' && item('P').pauseHeld === true && SENT.length === 0 && b.status === 409 && b.out.already, { a: a.out, b: b.out, st: item('P').status, SENT: SENT.length });

/* 8. the scheduled function runs the tidy-up */
seed([lead('Q', { status: 'rejected', rejectedBy: 'Demo Owner One', rejectedAt: ago(1) })], [{ id: 'appr_esc_Q', label: '⏫ Approve: Q', done: false, addedAt: ago(30), updatedAt: ago(30) }]);
set('gc_automations', {});
const h = await ESC.handler({ body: JSON.stringify({ next_run: new Date().toISOString() }) });
const hb = JSON.parse(h.body || '{}');
ok('8. approval-escalate.js (every 15 min) runs it: the decided item\'s To-Do is done', h.statusCode === 200 && hb.apprClear && hb.apprClear.ok && task('appr_esc_Q').done, { code: h.statusCode, apprClear: hb.apprClear });

const pass = R.filter(Boolean).length;
console.log('APPRCLEAR_fn ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
