// test_APPTWELCOME_fn.mjs [worktree] — patch APPTWELCOME (owner 12/10: "once the lead gets made into an appointment from the lead it
// auto sends text to customer with portal link") + patch GCNOTEXT (owner 12/10: "we dont text gcs our portal we can email the company
// email on file with our bid and thats it").
// While data-entry mode is ON only the welcome for a NEW customer's FIRST appointment set from a lead goes (welcome + appointment +
// portal link, one message); everything else stays held. GC / commercial customers never get a text, and their portal link goes only
// in our bid e-mail to the company e-mail on file.
// Node only; everything mocked (Supabase REST: an in-memory gc_kv + gc_portal; Twilio / Resend: recorded, never sent). Made-up
// people, numbers and jobs; roles only. The real send path runs: smsalert.sendC → missed-call sendSms → the _lib/pause.js fetch guard.
// Failure details never print a customer's phone or e-mail (counts and redacted bodies only).
// Usage: node tools/tests/test_APPTWELCOME_fn.mjs [worktree]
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
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
const GL = require(path.join(SRC, '_lib/golive.js'));
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let T = 0; const clock = () => T;
W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock); P._clock.now = clock; GL._D.now = clock;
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
const run0 = async () => { save(); P.reset(); return W.tick({}); };
let LASTT = 0; const run = async () => { if (T < LASTT) setKv('gc_cust_quiet', {}); LASTT = T; return run0(); };   /* the sections jump back in time: the send ledger starts afresh then (CUST95 paces by its last send) */
let SAMPLE_TEXT = '', SAMPLE_SUBJECT = '';

(async () => {
  console.log('1. the first paused run stamps the exemption; what is already on the schedule / waiting stays held');
  KV.clear(); setKv('users', USERS); pauseOn(); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []);
  T = CT('2026-12-09 09:00');
  customers = [{ id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', created: '2026-05-01' },
    { id: 'C-oldgc', name: 'Stone Builders LLC', company: 'Stone Builders LLC', type: 'gc', phone: '9015557101', email: 'office@stonebuilders.example', created: '2026-05-01' }];
  projects = [{ id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Miller', createdAt: OLD },
    { id: 'P-oldgc', name: 'Stone TI', client: 'Stone Builders LLC', customerId: 'C-oldgc', clientPhone: '9015557101', status: 'active', pm: 'Pat Miller', createdAt: OLD }];
  leads = []; schedule = [];
  addLead('L-pre', 'Pre Existing', '9015557201', 'pre@example.com'); addJob('P-pre', 'Pre Deck', 'L-pre');
  addAppt('S-pre', { leadId: 'L-pre', pid: 'P-pre', date: '2026-12-15', time: '10:00', address: '2 Pre St' });
  addLead('L-pend', 'Penny Pending', '', ''); addJob('P-pend', 'Pending Porch', 'L-pend');
  addAppt('S-pend', { leadId: 'L-pend', pid: 'P-pend', date: '2026-12-16', time: '10:00', address: '3 Pend St' });
  setKv('gc_welcome', { pend: { 'a:S-pend': { at: iso(T), why: 'no mobile or e-mail yet', pid: 'P-pend', leadId: 'L-pend' } },
    items: [{ id: 'wi-old', kind: 'welcome', status: 'held', custId: 'C-heldold', name: 'Held Old', phone: '9015557202', pid: 'P-pre', releaseAt: iso(T - 3600e3), createdAt: iso(T - 7200e3), auto: true }] });
  T = CT('2026-12-09 10:00');
  let r = await run();
  ok(r.paused && r.apptWelcome && r.apptWelcome.armed && !SMS.length && !MAIL.length, 'paused: the first run arms the exemption, sends nothing', r);
  ok(store().apptArm && store().apptArm.at === iso(T) && store().apptArm.seen['S-pre'] && store().apptArm.seen['S-pend'], 'the arm time is stamped in gc_welcome; the appointments already there are recorded as seen', store().apptArm);
  ok((store().items || []).find(i => i.id === 'wi-old').status === 'skipped', 'a welcome already waiting from before is dropped (data-entry mode, no backlog)', store().items);
  T += 10 * 60e3; Object.assign(leads.find(l => l.id === 'L-pend'), { phone: '9015557203', email: 'penny@example.com' }); Object.assign(projects.find(p => p.id === 'P-pend'), { clientPhone: '9015557203', clientEmail: 'penny@example.com' });
  r = await run();
  ok(!SMS.length && !MAIL.length, 'a pre-existing pending appointment (contact added now) and a pre-existing appointment → none', { n: SMS.length, m: MAIL.length });

  console.log('2. a NEW appointment set from a lead while paused → exactly one welcome (text + e-mail): appointment + portal link + PM');
  T = CT('2026-12-09 10:30');
  addLead('L-1', 'Nora Newman', '9015557301', 'nora@example.com'); addJob('P-1', 'Newman Kitchen', 'L-1');
  addAppt('S-1', { leadId: 'L-1', pid: 'P-1', date: '2026-12-11', time: '14:30', address: '9 Oak St' });
  r = await run();
  const t1 = (smsTo('9015557301')[0] || {}).Body || '', m1 = mailTo('nora@example.com')[0] || {};
  ok(SMS.length === 1 && MAIL.length === 1 && smsTo('9015557301').length === 1 && mailTo('nora@example.com').length === 1, 'exactly one text and one e-mail, to that customer only', { n: SMS.length, m: MAIL.length });
  ok(/^Welcome to GrayCo! Your appointment: Fri 12\/11 at 2:30 PM at 9 Oak St with Pat Miller \(901-555-2003\), your project manager\. Reply C to confirm\. /.test(t1), 'the text: welcome + the appointment (day, time, address, who is coming + work phone; the PM named once — owner 12/17)', t1);
  ok(/https:\/\/portal\.grayco-cs\.com\/#t=[A-Za-z0-9_-]{20,}/.test(t1) && / Reply STOP to opt out\.$/.test(t1) && (t1.match(/\bPat\b/g) || []).length === 1 && !/crm\.grayco-cs\.com/.test(t1), 'with the portal link (portal.grayco-cs.com) and the PM; STOP line', t1);
  ok(/Welcome to GrayCo/.test(m1.subject) && /portal\.grayco-cs\.com\/#t=/.test(m1.html) && /2:30 PM/.test(m1.html), 'the e-mail: welcome, the appointment, the portal button', m1.subject);
  SAMPLE_TEXT = t1; SAMPLE_SUBJECT = m1.subject || '';
  const w1 = Object.values(store().cust || {}).find(e => (e.emails || []).indexOf('nora@example.com') >= 0) || {};
  ok(w1.welcome && w1.welcome.status === 'sent' && /data-entry mode/.test(w1.welcome.via), 'logged on the customer: welcome sent (data-entry mode exemption)', w1.welcome);
  T += 10 * 60e3; r = await run();
  ok(SMS.length === 1 && MAIL.length === 1, 'the next run: not again (one welcome per customer)', { n: SMS.length });

  console.log('4. other welcomes while paused → none');
  SMS.length = 0; MAIL.length = 0;
  T = CT('2026-12-10 09:30');
  customers.push({ id: 'C-nj', name: 'Jay Newjob', type: 'homeowner', phone: '9015557401', email: 'jay@example.com', createdAt: iso(T), created: '2026-12-10' });
  projects.push({ id: 'P-nj', name: 'Newjob Bath', client: 'Jay Newjob', customerId: 'C-nj', clientPhone: '9015557401', clientEmail: 'jay@example.com', status: 'estimating', pm: 'Pat Miller', createdAt: iso(T) });
  r = await run();
  ok(!SMS.length && !MAIL.length, 'a new job in Estimating (new-job / estimating welcome) → none', { n: SMS.length });
  addAppt('S-nj', { pid: 'P-nj', date: '2026-12-15', time: '10:00', address: '4 Newjob St', source: 'schedule' }); r = await run();
  ok(SMS.length === 1 && MAIL.length === 1, 'CUSTTEXT3 (owner 12/17): the first appointment set on a job (not from a lead) → the ONE welcome too', { n: SMS.length });
  SMS.length = 0; MAIL.length = 0;
  r = await W.manual({ op: 'send', custId: 'C-nj' }, { name: 'Pat Miller', email: EM.pat, role: 'project manager' });
  ok(((!r.ok && r.paused) || (r.ok && r.card && r.sent === false)) && !SMS.length && !MAIL.length, 'a staff "Send welcome" → never sent in data-entry mode (WELCOMEAPPR: until Jan 1 it becomes an approval card)', r);

  console.log('5. quiet hours → deferred to 7 AM, then once');
  T = CT('2026-12-09 21:00');
  addLead('L-q', 'Quinn Quiet', '9015557501', 'quinn@example.com'); addJob('P-q', 'Quiet Fence', 'L-q');
  addAppt('S-q', { leadId: 'L-q', pid: 'P-q', date: '2026-12-11', time: '10:00', address: '5 Quiet Ln' });
  r = await run();
  const hq = (store().items || []).find(i => i.apptId === 'S-q');
  ok(!smsTo('9015557501').length && !mailTo('quinn@example.com').length && hq && hq.status === 'held' && hq.releaseAt === iso(CT('2026-12-10 09:00')), '9 PM: nothing goes; held for 9:00 AM', hq);
  T = CT('2026-12-10 03:00'); r = await run(); ok(!smsTo('9015557501').length, '3 AM run: still nothing');
  T = CT('2026-12-10 09:05'); r = await run();
  ok(smsTo('9015557501').length === 1 && /^Welcome to GrayCo! Your appointment: Fri 12\/11 at 10:00 AM/.test(smsTo('9015557501')[0].Body) && mailTo('quinn@example.com').length === 1, '9:05 AM: the welcome goes, once', { n: smsTo('9015557501').length });
  T += 10 * 60e3; r = await run(); ok(smsTo('9015557501').length === 1, 'the next run: not again');
  /* Saturday → Monday 8 AM */
  T = CT('2026-12-12 11:00');
  addLead('L-sat', 'Sal Saturday', '9015557502', ''); addJob('P-sat', 'Sat Gutter', 'L-sat');
  addAppt('S-sat', { leadId: 'L-sat', pid: 'P-sat', date: '2026-12-16', time: '10:00', address: '6 Sat St' }); r = await run();
  ok(!smsTo('9015557502').length && (store().items || []).some(i => i.apptId === 'S-sat' && i.status === 'held' && i.releaseAt === iso(CT('2026-12-14 09:00'))), 'Saturday: held until Monday 9:00 AM', (store().items || []).find(i => i.apptId === 'S-sat'));
  T = CT('2026-12-14 09:05'); r = await run(); ok(smsTo('9015557502').length === 1, 'Monday 9:05: it goes', { n: smsTo('9015557502').length });

  /* TEXTWINDOW (owner 12/17): the welcome follows the same 9 AM–5 PM window as every automatic customer text */
  T = CT('2026-12-15 18:30');
  addLead('L-six', 'Sid Sixthirty', '9015557503', ''); addJob('P-six', 'Six Deck', 'L-six');
  addAppt('S-six', { leadId: 'L-six', pid: 'P-six', date: '2026-12-18', time: '10:00', address: '7 Six St' }); r = await run();
  const h6 = (store().items || []).find(i => i.apptId === 'S-six');
  ok(!smsTo('9015557503').length && h6 && h6.status === 'held' && h6.releaseAt === iso(CT('2026-12-16 09:00')), '6:30 PM: the welcome waits for 9:00 AM (texts go 9 AM–5 PM)', h6);
  T = CT('2026-12-16 09:05'); r = await run(); ok(smsTo('9015557503').length === 1, '9:05 AM: it goes, once', { n: smsTo('9015557503').length });

  console.log('6. STOP → none');
  T = CT('2026-12-10 10:00'); setKv('gc_sms_state', { optout: { '9015557601': iso(T - 864e5) } });
  addLead('L-stop', 'Sam Stopper', '9015557601', ''); addJob('P-stop', 'Stopper Siding', 'L-stop');
  addAppt('S-stop', { leadId: 'L-stop', pid: 'P-stop', date: '2026-12-15', time: '10:00', address: '7 Stop St' }); r = await run();
  ok(!smsTo('9015557601').length && (store().items || []).some(i => i.apptId === 'S-stop' && i.status === 'skipped'), 'on the STOP list (no e-mail on file) → nothing sent; the item says why', (store().items || []).find(i => i.apptId === 'S-stop'));
  setKv('gc_sms_state', { optout: {} });

  console.log('7. the kill switch APPT_WELCOME_OFF=1 → none (and what it queued is dropped)');
  T = CT('2026-12-10 21:00');
  addLead('L-k2', 'Kim Killed', '9015557702', ''); addJob('P-k2', 'Killed Shed', 'L-k2');
  addAppt('S-k2', { leadId: 'L-k2', pid: 'P-k2', date: '2026-12-15', time: '10:00', address: '8 Kill St' }); r = await run();
  ok((store().items || []).some(i => i.apptId === 'S-k2' && i.status === 'held'), 'queued at night (held for 7 AM)');
  process.env.APPT_WELCOME_OFF = '1';
  T = CT('2026-12-11 07:05');
  addLead('L-k', 'Kit Kill', '9015557701', 'kit@example.com'); addJob('P-k', 'Kill Roof', 'L-k');
  addAppt('S-k', { leadId: 'L-k', pid: 'P-k', date: '2026-12-15', time: '11:00', address: '8 Kill St' }); r = await run();
  ok(!smsTo('9015557701').length && !mailTo('kit@example.com').length && !smsTo('9015557702').length && !(store().items || []).some(i => i.apptId === 'S-k'), 'switch on: the new appointment → none; the night one → none', { a: smsTo('9015557701').length, b: smsTo('9015557702').length });
  ok((store().items || []).some(i => i.apptId === 'S-k2' && i.status === 'skipped'), 'the waiting one is dropped (never sent later)', (store().items || []).find(i => i.apptId === 'S-k2'));
  { let rr = null; await CQ.run('customer', async () => { rr = await fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', body: new URLSearchParams({ To: '+19015557799', From: '+19015550000', Body: 'x' }).toString() }); }, { apptWelcome: 'test' });
    ok(P.heldAnswer(rr) && !smsTo('9015557799').length, 'pause.js: with the switch on even a marked send is held', { n: smsTo('9015557799').length }); }
  delete process.env.APPT_WELCOME_OFF;
  T += 10 * 60e3; r = await run();
  ok(!smsTo('9015557701').length && !smsTo('9015557702').length, 'switch off again: those two still never go (seen / dropped)', { n: SMS.length });
  { let rr = null; await CQ.run('customer', async () => { rr = await fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', body: new URLSearchParams({ To: '+19015557798', From: '+19015550000', Body: 'x' }).toString() }); });
    ok(P.heldAnswer(rr) && !smsTo('9015557798').length, 'pause.js: an unmarked customer text is still held in data-entry mode', { n: smsTo('9015557798').length }); }

  console.log('8. never: imported / data-entry records, past appointments, existing customers, the ⚡ switch OFF');
  SMS.length = 0; MAIL.length = 0; T = CT('2026-12-11 09:00');
  addLead('L-de', 'Dee Entry', '9015557801', '', { dataEntry: true }); addJob('P-de', 'Entry Job', 'L-de');
  addAppt('S-de', { leadId: 'L-de', pid: 'P-de', date: '2026-12-15', time: '10:00', address: '1 A St' });
  addLead('L-qb', 'Quincy Books', '9015557802', ''); addJob('QB_1787_x1', 'QB Job', 'L-qb');
  addAppt('S-qb', { leadId: 'L-qb', pid: 'QB_1787_x1', date: '2026-12-15', time: '10:00', address: '2 A St' });
  addLead('L-iv', 'Ivan Invoice', '9015557803', ''); addJob('P-iv', 'Invoice Job', 'L-iv', { createdVia: 'invoice-entry' });
  addAppt('S-iv', { leadId: 'L-iv', pid: 'P-iv', date: '2026-12-15', time: '10:00', address: '3 A St' });
  addLead('L-ih', 'Ida History', '9015557804', ''); addJob('P-ih', 'History Job', 'L-ih', { importedHistory: true });
  addAppt('S-ih', { leadId: 'L-ih', pid: 'P-ih', date: '2026-12-15', time: '10:00', address: '4 A St' });
  addLead('L-past', 'Pat Past', '9015557805', ''); addJob('P-past', 'Past Job', 'L-past');
  addAppt('S-past', { leadId: 'L-past', pid: 'P-past', date: '2026-12-10', time: '10:00', address: '5 A St' });
  addLead('L-ex', 'Ellen Oldham', '9015557100', 'ellen@example.com'); addJob('P-ex', 'Oldham Gutters', 'L-ex', { customerId: 'C-old' });
  addAppt('S-ex', { leadId: 'L-ex', pid: 'P-ex', date: '2026-12-15', time: '10:00', address: '1 Oldham St' });
  r = await run();
  ok(SMS.every(x => /5557100$/.test(String(x.To).replace(/\D/g, ''))) && !['9015557801', '9015557802', '9015557803', '9015557804', '9015557805'].some(d => smsTo(d).length), 'data-entry lead, QB_ job, invoice-entry job, imported history, a past appointment → none', { to: SMS.map(x => x.To) });
  ok(smsTo('9015557100').length <= 1 && !smsTo('9015557100').some(x => /Welcome to GrayCo/.test(x.Body)) && !MAIL.some(x => /Welcome/.test(x.subject || '')), 'an existing customer → no welcome (owner 12/17: at most one appointment confirmation for a future appointment)', { sms: smsTo('9015557100').map(x => x.Body) });
  SMS.length = 0; MAIL.length = 0;
  const seen = store().apptArm.seen;
  ok(/imported/.test(seen['S-de']) && /imported/.test(seen['S-qb']) && /imported/.test(seen['S-iv']) && /imported/.test(seen['S-ih']) && /passed/.test(seen['S-past']) && /another job|before this lead|welcome list/.test(seen['S-ex']), 'each one is recorded with its reason', { de: seen['S-de'], qb: seen['S-qb'], iv: seen['S-iv'], ih: seen['S-ih'], past: seen['S-past'], ex: seen['S-ex'] });
  setKv('gc_automations', { customer_welcome: false }); AUTO._t.reset();
  T += 10 * 60e3; addLead('L-off', 'Otto Off', '9015557806', ''); addJob('P-off', 'Off Job', 'L-off');
  addAppt('S-off', { leadId: 'L-off', pid: 'P-off', date: '2026-12-15', time: '10:00', address: '6 A St' }); r = await run();
  ok(r.held === 'customer_welcome' && !SMS.length, '⚡ "Customer welcome" OFF → none', r);
  setKv('gc_automations', { customer_welcome: true }); AUTO._t.reset();

  console.log('9. no project yet → waits for the lead\'s project (the link needs one); no contact → waits (7 days)');
  SMS.length = 0; MAIL.length = 0; T = CT('2026-12-11 10:00');
  addLead('L-np', 'Nell Noproj', '9015557901', '');
  addAppt('S-np', { leadId: 'L-np', pid: '', date: '2026-12-15', time: '10:00', address: '7 A St' }); r = await run();
  ok(!smsTo('9015557901').length && (store().pend || {})['a:S-np'] && store().pend['a:S-np'].pausePass, 'a lead with no project yet → waits (nothing sent)', store().pend && store().pend['a:S-np']);
  T += 10 * 60e3; addJob('P-np', 'Noproj Patio', 'L-np'); r = await run();
  ok(smsTo('9015557901').length === 1 && /portal\.grayco-cs\.com\/#t=/.test(smsTo('9015557901')[0].Body), 'the project is made → the welcome goes with its link', { n: smsTo('9015557901').length });
  /* owner 12/23 (WELCOMEIN): "sometimes it falls through appointments" — with no job after 30 minutes the welcome used to be dropped for good; now the server makes the job */
  T += 10 * 60e3; addLead('L-nj30', 'Ned Nojob', '9015557903', '');
  addAppt('S-nj30', { leadId: 'L-nj30', pid: '', date: '2026-12-15', time: '11:00', address: '9 A St' }); r = await run();
  ok(!smsTo('9015557903').length && (store().pend || {})['a:S-nj30'], 'no job yet → waits', (store().pend || {})['a:S-nj30']);
  T += 29 * 60e3; r = await run(); projects = getKv('projects'); schedule = getKv('schedule'); T += 10 * 60e3; r = await run();
  ok(smsTo('9015557903').length === 1 && /#t=/.test(smsTo('9015557903')[0].Body), 'nobody made its job → the server did, the welcome goes with its link', { n: smsTo('9015557903').length, seen: store().apptArm.seen['S-nj30'] });
  ok(projects.filter(p => p.leadId === 'L-nj30').length === 1 && schedule.find(x => x.id === 'S-nj30').pid, 'one job, the appointment is on it');
  T += 10 * 60e3; addLead('L-nc', 'Nico Nocontact', '', ''); addJob('P-nc', 'Nocontact Job', 'L-nc');
  addAppt('S-nc', { leadId: 'L-nc', pid: 'P-nc', date: '2026-12-18', time: '10:00', address: '8 A St' }); r = await run();
  ok((store().pend || {})['a:S-nc'] && store().pend['a:S-nc'].noContactSince, 'no mobile / e-mail → waits', store().pend['a:S-nc']);
  T += 2 * 3600e3; Object.assign(leads.find(l => l.id === 'L-nc'), { phone: '9015557902' }); projects.find(p => p.id === 'P-nc').clientPhone = '9015557902'; r = await run();
  ok(smsTo('9015557902').length === 1, 'a mobile added later that day → the welcome goes', { n: smsTo('9015557902').length, seen: store().apptArm.seen['S-nc'], pend: (store().pend || {})['a:S-nc'], items: (store().items || []).filter(i => i.apptId === 'S-nc') });

  console.log('10. GC / commercial (GCNOTEXT): never a text, no separate welcome e-mail; the link goes only with our bid to the company e-mail');
  SMS.length = 0; MAIL.length = 0; T = CT('2026-12-14 10:00');
  customers.push({ id: 'C-gc', name: 'Granite General Contractors', company: 'Granite General Contractors', type: 'gc', phone: '9015558001', email: 'office@granitegc.example', createdAt: iso(T), created: '2026-12-14',
    contacts: [{ name: 'Joe Estimator', email: 'joe.personal@gmail.example', phone: '9015558002' }] });
  addLead('L-gc', 'Granite General Contractors', '9015558001', 'office@granitegc.example', { customerId: 'C-gc', company: 'Granite General Contractors', leadKind: 'commercial' });
  addJob('P-gc', 'Granite Office TI', 'L-gc', { customerId: 'C-gc', client: 'Granite General Contractors', jobType: 'commercial' });
  addAppt('S-gc', { leadId: 'L-gc', pid: 'P-gc', date: '2026-12-16', time: '10:00', address: '10 Granite Way' }); r = await run();
  ok(!smsTo('9015558001').length && !mailTo('office@granitegc.example').length && /GC \/ commercial/.test(store().apptArm.seen['S-gc'] || ''), 'paused: a GC\'s first appointment from a lead → no text, no e-mail', { seen: store().apptArm.seen['S-gc'] });
  const SE = require(path.join(SRC, 'send-email.js'));
  const who = { email: EM.est, name: 'Eddie Est' };
  setKv('gc_automation_pause', { on: false }); P.reset();
  let b1 = await SE._bid.sendBid({ mode: 'bid', to: 'office@granitegc.example', subject: 'Granite Office TI — GrayCo bid', html: '<p>Our bid is attached.</p>', gc: 'Granite General Contractors', pid: 'L-gc', gcId: 'g1' }, who, 're-test', {});
  const bm = MAIL[MAIL.length - 1] || {};
  ok(b1.statusCode === 200 && (bm.to || [])[0] === 'office@granitegc.example' && /Your GrayCo project portal: <a href="https:\/\/portal\.grayco-cs\.com\/#t=[A-Za-z0-9_-]{20,}">/.test(bm.html || '') && !/crm\.grayco-cs\.com\/#t=/.test(bm.html || ''), 'the bid to the company e-mail on file carries ONE portal-link line', { code: b1.statusCode, has: /portal\.grayco-cs\.com\/#t=/.test(bm.html || '') });
  ok(((bm.html || '').match(/portal\.grayco-cs\.com\/#t=/g) || []).length === 2, '… one line (the link shown once, as its own text and href)', ((bm.html || '').match(/portal\.grayco-cs\.com\/#t=/g) || []).length);
  let b2 = await SE._bid.sendBid({ mode: 'bid', to: 'joe.personal@gmail.example', subject: 'Granite Office TI — GrayCo bid', html: '<p>Our bid is attached.</p>', gc: 'Granite General Contractors', pid: 'L-gc', gcId: 'g2', portalUrl: 'https://portal.grayco-cs.com/#t=fromthebrowser' }, who, 're-test', {});
  const bm2 = MAIL[MAIL.length - 1] || {};
  ok(b2.statusCode === 200 && (bm2.to || [])[0] === 'joe.personal@gmail.example' && !/#t=/.test(bm2.html || ''), 'a bid to a personal contact → no portal link (not even one the browser sent)', { code: b2.statusCode });
  const SMS0 = SMS.length;
  /* data-entry off: normal mode — a GC never gets a text (appointment notice / reminder), nor a separate e-mail */
  T = CT('2026-12-15 09:00'); r = await run(); T += 10 * 60e3;
  addAppt('S-gc2', { pid: 'P-oldgc', date: '2026-12-17', time: '10:00', address: '11 Stone St' }); r = await run();
  ok(SMS.length === SMS0 && !mailTo('office@stonebuilders.example').length && (store().items || []).some(i => i.apptId === 'S-gc2' && i.status === 'skipped' && /GC \/ commercial/.test((i.result || {}).why || '')), 'data-entry off: a GC\'s appointment notice → no text, no e-mail (held, reason logged)', (store().items || []).find(i => i.apptId === 'S-gc2'));
  T = CT('2026-12-17 09:00'); P.reset(); r = await W.reminders();
  ok(!smsTo('9015557101').length, 'and no 1-hour reminder text to the GC', { n: smsTo('9015557101').length });

  console.log('\nthe customer text (sample): ' + SAMPLE_TEXT.replace(/#t=[A-Za-z0-9_-]+/, '#t=<token>'));
  console.log('the e-mail subject (sample): ' + SAMPLE_SUBJECT);
  console.log('3. (CUST95: one automatic message a day per customer) a second appointment, a change, a cancellation while paused → one notice each, the next morning at the soonest; the 1-hour reminder stays off');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-05 09:30'); setKv('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' }); setKv('gc_golive', { cutoff: '2027-02-01T00:00:00Z' }); await run(); addLead('L-ch', 'Chad Change', '9015557311', 'chad@example.com'); addJob('P-ch', 'Change Deck', 'L-ch');
  const ch = () => smsTo('9015557311').map(x => x.Body);
  addAppt('S-ch', { leadId: 'L-ch', pid: 'P-ch', date: '2027-01-12', time: '10:00', address: '9 Ch St' }); r = await run();
  ok(ch().length === 1 && /^Welcome to GrayCo!/.test(ch()[0]), 'the welcome with the first appointment', ch());
  T += 10 * 60e3; addAppt('S-ch2', { leadId: 'L-ch', pid: 'P-ch', date: '2027-01-15', time: '09:00', address: '9 Ch St' }); r = await run();
  ok(ch().length === 1, 'a second appointment the same day → its confirmation waits', ch());
  T = CT('2027-01-06 09:05'); r = await run();
  ok(ch().length === 2 && /1\/15/.test(ch()[1]) && !/Welcome to GrayCo/.test(ch()[1]), 'the next morning → exactly ONE appointment confirmation (owner 12/17; not a second welcome)', ch());
  T += 10 * 60e3; schedule.find(x => x.id === 'S-ch').time = '15:00'; r = await run(); T = CT('2027-01-07 09:05'); r = await run();
  ok(ch().length === 3 && /3:00 PM/.test(ch()[2]), 'rescheduled → exactly one "updated time" notice', ch());
  T += 10 * 60e3; schedule.find(x => x.id === 'S-ch2').status = 'cancelled'; r = await run(); T = CT('2027-01-08 09:05'); r = await run();
  ok(ch().length === 4 && /cancel/i.test(ch()[3]), 'cancelled by staff → exactly one cancellation notice', ch());
  T += 10 * 60e3; r = await run(); ok(ch().length === 4, 'the next run: not again', ch());
  T = CT('2027-01-12 14:00'); P.reset(); save(); SMS.length = 0; r = await W.reminders(); ok(!SMS.length, 'the 1-hour reminder → none (stays off)', r);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
