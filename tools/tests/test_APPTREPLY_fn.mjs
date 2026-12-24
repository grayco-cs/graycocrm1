// test_APPTREPLY_fn.mjs [worktree] — patch APPTREPLY (owner 12/17, item 10): the customer cancels or asks to move an appointment by text.
//   · "cancel" → the appointment is ARCHIVED (status cancelled-by-customer, never deleted), gone from the schedule, the PM's 🔔, no later
//     reminder, no "your appointment was cancelled" text;
//   · "can we do Thursday at 2" → the schedule is NOT changed; the appointment's person gets a 🔔 + 💬 entry with the parsed time,
//     "✅ Move it to …" (only with a clear time) and "📅 Pick a new time"; the PM's tap moves it and the normal update text goes;
//   · anything unclear → a normal message to the PM, nothing changed (never a guessed cancellation).
// Node only; everything mocked (in-memory Supabase, Twilio / Resend recorded, never sent); made-up people.
// Usage: node tools/tests/test_APPTREPLY_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'APPT_WELCOME_OFF', 'BID_SEND_FROM'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?\d{10}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 1200);
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + redact(i) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], PORTAL = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, []);
    if (u.pathname === '/rest/v1/gc_portal') {
      const pidq = (u.searchParams.get('project_id') || '').replace(/^eq\./, ''), tq = (u.searchParams.get('token') || '').replace(/^eq\./, '');
      if (m === 'GET') return J(200, PORTAL.filter(r => (!pidq || r.project_id === pidq) && (!tq || r.token === tq) && !r.revoked));
      if (m === 'POST') { PORTAL.push(JSON.parse(init.body)); return J(201, null); }
      return J(200, []);
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: stampNow() }); return J(200, [{ key }]); }
      if (m === 'POST') {
        const list = Array.isArray(body) ? body : [body], prefer = String((init.headers || {}).Prefer || '');
        if (/ignore-duplicates/.test(prefer) && list.every(b => KV.has(b.key))) return J(201, []);
        list.forEach(b => KV.set(b.key, { value: b.value, updated_at: stampNow() })); return J(201, /representation/.test(prefer) ? list : null);
      }
    }
    return J(200, []);
  }
  /* every send is stubbed here: recorded, never sent */
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* owner 12/24: the new-customers-only rule has its own test (test_NEWONLY_fn) */
const W = require(path.join(SRC, '_lib/welcome.js'));
const CM = require(path.join(SRC, '_lib/custmsg.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
const GL = require(path.join(SRC, '_lib/golive.js'));
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let T = 0; const clock = () => T;
W._D.now = clock; CM._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock); P._clock.now = clock; GL._D.now = clock;
const CT = ms => { /* a Central wall-clock moment: 'YYYY-MM-DD HH:MM' (winter: UTC-6) */ const [d, hm] = ms.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
W._D.contactOff = async () => ({ text: false, email: false });

const EM = { pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', off: 'olive@grayco-cs.com' };
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Project Manager', phone: '9015552003', cell: '9015559993', active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', phone: '9015552005', active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', title: 'Office Manager', phone: '9015552004', active: true }];
const OLD = '2026-06-01T15:00:00Z';
let projects = [], customers = [], leads = [], schedule = [];
function save(){ setKv('projects', projects); setKv('customers', customers); setKv('leads', leads); setKv('schedule', schedule); }
const iso = ms => new Date(ms).toISOString();
const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).indexOf(e) >= 0);
const store = () => getKv('gc_welcome') || {};
const itemsOf = custId => (store().items || []).filter(i => i.custId === custId);
const pauseOn = () => setKv('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' });
function addLead(id, name, phone, email, extra){ leads.push(Object.assign({ id, name: name + ' — repair', contactName: name, phone, email, source: 'Phone', stage: 'Site Visit', createdAt: iso(T) }, extra || {})); }
function addJob(id, name, leadId, extra){ const l = leads.find(x => x.id === leadId) || {}; projects.push(Object.assign({ id, name, client: l.contactName, clientPhone: l.phone, clientEmail: l.email, leadId, fromLeadId: leadId, address: '1 ' + name + ' St', status: 'bidding', jobType: 'residential', pm: 'Pat Miller', createdAt: iso(T) }, extra || {})); }
function addAppt(id, o){ schedule.push(Object.assign({ id, title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', assignee: 'Pat Miller', assigneeEmail: EM.pat, by: 'Pat Miller', addedAt: iso(T) }, o)); }
const run = async () => { save(); P.reset(); return W.tick({}); };

const textsTo = d => smsTo(d).map(x => x.Body);
const setCM = v => { setKv('gc_custmsg', v); CM._t.reset(); };
const BELLS = [], STAFF = [];
W._D.bell = async (emails, o) => { BELLS.push({ emails: [].concat(emails), o }); return { added: [].concat(emails) }; };
W._D.staffText = async (ph, body, o) => { STAFF.push({ ph, body, o }); return { ok: true }; };
const rawSched = () => getKv('schedule') || [];
const msgs = () => (getKv('gc_job_messages') || []);
const AF = require(path.join(SRC, 'appt-ask.js'));
const SV = require(path.join(SRC, '_lib/schedvis.js'));
const callAsk = async (who, method, q, body) => { AF._auth = async () => Object.assign({ ok: true }, who); const r = await AF.handler({ httpMethod: method, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : undefined, headers: {} }); return { status: r.statusCode, d: JSON.parse(r.body) }; };
const PAT = { email: EM.pat, name: 'Pat Miller', role: 'Project Manager' }, EDDIE = { email: EM.est, name: 'Eddie Est', role: 'Estimator' };
const PH = '9015557301';

(async () => {
  console.log('0. a customer with two appointments, both confirmed by text (data-entry mode ON, as today)');
  KV.clear(); setKv('users', USERS); pauseOn(); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []); setKv('gc_sign_requests', []);
  T = CT('2026-12-17 09:00');
  customers = []; projects = [{ id: 'P-seed', name: 'Seed Roof', client: 'Sid Seed', clientPhone: '9015557000', status: 'active', pm: 'Pat Miller', createdAt: OLD }]; leads = []; schedule = [];
  await run(); T += 5 * 60e3; await run();
  T = CT('2026-12-17 10:00');
  addLead('L-1', 'Nora Newman', PH, 'nora@example.com'); addJob('P-1', 'Newman Kitchen', 'L-1');
  addAppt('S-1', { leadId: 'L-1', pid: 'P-1', date: '2026-12-22', time: '10:00', address: '9 Oak St' }); await run(); T += 10 * 60e3; await run();
  addAppt('S-2', { leadId: 'L-1', pid: 'P-1', date: '2026-12-29', time: '09:00', address: '9 Oak St' }); T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  ok(textsTo(PH).length === 1, 'CUST95: one automatic message a day — the second waits for tomorrow 9 AM', textsTo(PH).length);
  T = CT('2026-12-18 09:05'); await run();
  ok(textsTo(PH).length === 2, 'the welcome (first appointment) + one confirmation (second)', textsTo(PH).map(x => x.slice(0, 40)));
  const n0 = textsTo(PH).length;

  console.log('1. "Sorry, I need to cancel" → archived (cancelled-by-customer), off the schedule, the PM\'s 🔔, no later reminder, no text back');
  T = CT('2026-12-18 13:00');
  let r = await W.handleReply(PH, 'Sorry, I need to cancel', iso(T));
  const row1 = rawSched().find(x => x.id === 'S-1') || {};
  ok(r && r.handled && r.cancelled && r.apptId === 'S-1', 'read as a cancellation of the next appointment', r);
  ok(row1.archived === true && row1.status === 'cancelled-by-customer' && row1.cancelledBy === 'customer', 'the schedule row is ARCHIVED with status cancelled-by-customer (kept, never deleted)', row1);
  ok(rawSched().length === 2 && !SV.visible(rawSched()).some(x => x.id === 'S-1'), 'it is still stored, but gone from the schedule everyone sees', SV.visible(rawSched()).map(x => x.id));
  const b1 = BELLS.find(x => /cancelled/.test(x.o.title)) || {};
  ok(b1.o && /^❌ Nora Newman cancelled Tue 12\/22 at 10:00 AM$/.test(b1.o.title) && b1.emails.indexOf(EM.pat) >= 0, 'the PM\'s 🔔: "❌ Nora Newman cancelled Tue 12/22 at 10:00 AM"', b1);
  ok(msgs().some(m => /cancelled/.test(m.text) && m.pid === 'P-1'), 'a 💬 Messages entry on the job', msgs().map(m => m.text.slice(0, 60)));
  schedule = rawSched(); T += 10 * 60e3; await run(); T += 15 * 60e3; await run();
  ok(textsTo(PH).length === n0, 'no "your appointment was cancelled" text (and nothing else) to the customer', textsTo(PH).slice(n0));
  setKv('gc_automation_pause', { on: false }); P.reset(); setCM({ pm: { [EM.pat]: { kinds: { appt_reminder: true }, at: iso(T), by: 'Pat Miller' } } });
  T = Date.parse('2026-12-22T15:10:00Z');   /* 50 minutes before S-1 */
  const rr = await W.reminders();
  ok(textsTo(PH).length === n0, 'no reminder for the cancelled appointment (even with the PM\'s reminder default on)', { rr, t: textsTo(PH).slice(n0) });
  setCM({}); pauseOn(); P.reset();

  console.log('2. "Can we do Thursday at 2 instead?" → the schedule is NOT changed; 🔔 with the parsed time; ✅ Move it moves it and the update text goes');
  T = CT('2026-12-23 11:00');
  const before = JSON.stringify(rawSched().find(x => x.id === 'S-2'));
  r = await W.handleReply(PH, 'Can we do Thursday at 2 instead?', iso(T));
  ok(r && r.handled && r.moveAsk && r.apptId === 'S-2' && r.to && r.to.date === '2026-12-24' && r.to.time === '14:00', 'read as a move request; the clear time parsed: Thu 12/24 2:00 PM', r);
  ok(JSON.stringify(rawSched().find(x => x.id === 'S-2')) === before, 'the schedule is unchanged', rawSched().find(x => x.id === 'S-2'));
  const b2 = BELLS.find(x => /asked to move/.test(x.o.title)) || {};
  ok(b2.o && b2.o.title === '📅 Nora Newman asked to move Tue 12/29 at 9:00 AM → Thu 12/24 at 2:00 PM' && b2.emails.indexOf(EM.pat) >= 0 && /#apptask=/.test(b2.o.link) && /✅ Move it to Thu 12\/24 at 2:00 PM/.test(b2.o.body) && /📅 Pick a new time/.test(b2.o.body), 'the 🔔 to the appointment\'s person: "📅 Nora Newman asked to move … → Thu 12/24 at 2:00 PM", with ✅ Move it + 📅 Pick a new time', b2);
  ok(msgs().some(m => /asked to move/.test(m.text) && m.apptAsk && m.apptAsk.id === r.askId), 'a 💬 Messages entry carrying the request', msgs().slice(-1));
  ok(textsTo(PH).length === n0, 'nothing texted to the customer yet', textsTo(PH).slice(n0));
  let w = await callAsk(EDDIE, 'POST', null, { id: r.askId, op: 'move' });
  ok(w.status === 403, 'someone not on the appointment / job (an estimator) cannot move it', w);
  w = await callAsk(PAT, 'GET', { id: r.askId });
  ok(w.status === 200 && w.d.toLabel === 'Thu 12/24 at 2:00 PM', 'the PM opens the request (✅ Move it to Thu 12/24 at 2:00 PM)', w.d);
  w = await callAsk(PAT, 'POST', null, { id: r.askId, op: 'move' });
  const row2 = rawSched().find(x => x.id === 'S-2') || {};
  ok(w.status === 200 && w.d.moved && row2.date === '2026-12-24' && row2.time === '14:00' && row2.movedBy === 'Pat Miller', 'the PM\'s tap moves it (their own action)', { w: w.d, row2 });
  schedule = rawSched(); T += 10 * 60e3; await run();
  const up = textsTo(PH).slice(n0);
  ok(up.length === 1 && /^GrayCo: updated time — your appointment is now Thu 12\/24 .*2:00 PM/.test(up[0]), 'then the normal "updated time" text goes to the customer (once)', up);

  console.log('3. "📅 Pick a new time" (no clear time in the reply)');
  T = CT('2026-12-23 12:00');
  r = await W.handleReply(PH, 'Something came up, can we reschedule?', iso(T));
  ok(r && r.moveAsk && r.to === null, 'a move request with no clear time', r);
  const b3 = BELLS.filter(x => /asked to move/.test(x.o.title)).pop() || {};
  ok(b3.o && /asked to move Thu 12\/24 at 2:00 PM$/.test(b3.o.title) && !/✅/.test(b3.o.body) && /📅 Pick a new time/.test(b3.o.body), 'the 🔔 offers only "📅 Pick a new time" (no ✅ without a clear time)', b3.o);
  w = await callAsk(PAT, 'POST', null, { id: r.askId, op: 'move' });
  ok(w.status === 400, '✅ without a time is refused', w);
  w = await callAsk(PAT, 'POST', null, { id: r.askId, op: 'move', date: '2026-12-28', time: '11:30' });
  ok(w.status === 200 && (rawSched().find(x => x.id === 'S-2') || {}).time === '11:30', 'picking a day and time moves it', w.d);

  console.log('4. unclear replies → a message to the PM, nothing changed (never a guessed cancel)');
  T = CT('2026-12-23 13:00');
  const snap = JSON.stringify(rawSched()), nS = STAFF.length, nB = BELLS.length;
  r = await W.handleReply(PH, 'Do I need to move my car out of the driveway?', iso(T));
  ok(r && r.handled && r.replied && !r.cancelled && !r.moveAsk, 'a question → routed to the PM as a normal message', r);
  r = await W.handleReply(PH, "Please don't cancel, we will be there", iso(T + 60e3));
  ok(r && r.replied && !r.cancelled, '"don\'t cancel" is not a cancellation', r);
  ok(JSON.stringify(rawSched()) === snap && BELLS.length === nB && STAFF.length === nS + 2, 'the schedule is unchanged; the PM got both as messages', { staff: STAFF.length - nS, bells: BELLS.length - nB });

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
