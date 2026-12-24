// test_WELCOME_fn.mjs [worktree] — patch WELCOME (owner 12/4): ONE welcome text (+ e-mail) to a new customer, the appointment notices,
// the 1-hour reminder, the customer's reply, the "new project" text for repeat homeowner / insurance customers. Node only; everything
// mocked (Supabase REST: an in-memory gc_kv + gc_portal; Twilio / Resend: recorded, never sent). Made-up people, numbers and jobs;
// roles only (no real names). The real send path runs: smsalert.sendC → missed-call sendSms → the _lib/pause.js fetch guard.
// The CURRENT rules it checks (each named in _lib/welcome.js): patch CUSTTEXT3 (owner 12/17 — the ONE welcome comes only from an appointment, the
// first photos or a signing; never from entering a customer or moving a job to Estimating), WELCOMEAUTO (owner 12/21 — it goes by itself, with the
// portal link), CUSTMSG (owner 12/17 — appointment notices go, the 1-hour reminder is off unless a job / PM turns it on), APPTREPLY, GCNOTEXT.
// Usage: node tools/tests/test_WELCOME_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1600) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], PORTAL = [], ALLS = [], ALLM = [];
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
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALLS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); ALLM.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
const W = require(path.join(SRC, '_lib/welcome.js'));
const GL = require(path.join(SRC, '_lib/golive.js'));
/* January is over in this test's world (a go-live cutoff whose January ends on the go-live day); the always-a-card kinds stay ON: whatever
   is not the welcome or an appointment notice must land on ✅ Approvals, never on the customer's phone */
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
let T = 0; const clock = () => T;
W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock);
const CT = ms => { /* a Central wall-clock moment: 'YYYY-MM-DD HH:MM' (winter: UTC-6) */ const [d, hm] = ms.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
let OFF = { text: {}, email: {} };   /* 🔕 the per-person switches (claude/ownerdec contactpref) — stubbed here, as on a build that has them */
W._D.contactOff = async (ph, em) => ({ text: !!OFF.text[ph], email: !!OFF.email[em] });

const EM = { pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', off: 'olive@grayco-cs.com', adm: 'ann@grayco-cs.com', fld: 'fred@grayco-cs.com' };
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Project Manager', phone: '9015552003', cell: '9015559993', active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', phone: '9015552005', active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', title: 'Office Manager', phone: '9015552004', active: true },
  { id: 'u-adm', name: 'Ann Owner', email: EM.adm, role: 'Admin', phone: '9015552001', active: true },
  { id: 'u-fld', name: 'Fred Field', email: EM.fld, role: 'Field', phone: '9015552006', active: true }];
const OLD = '2026-06-01T15:00:00Z';
let projects = [], customers = [], leads = [], schedule = [];
function save(){ setKv('projects', projects); setKv('customers', customers); setKv('leads', leads); setKv('schedule', schedule); }
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; PORTAL.length = 0; OFF = { text: {}, email: {} };
  setKv('gc_golive', { cutoff: { date: '2027-01-01', januaryEnd: '2027-01-01' } });
  setKv('users', USERS); setKv('gc_automation_pause', { on: true }); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []);
  customers = [
    { id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', created: '2026-05-01' },
    { id: 'C-oldgc', name: 'Stone Builders LLC', type: 'gc', phone: '9015557101', email: 'pm@stonebuilders.example', created: '2026-05-01' }];
  projects = [
    { id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Miller', createdAt: OLD },
    { id: 'P-oldgc', name: 'Stone TI', client: 'Stone Builders LLC', customerId: 'C-oldgc', status: 'active', createdAt: OLD }];
  leads = []; schedule = []; save();
}
const iso = ms => new Date(ms).toISOString();
const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).indexOf(e) >= 0);
const store = () => getKv('gc_welcome') || {};
const jobMsgs = () => getKv('gc_job_messages') || [];
function addCust(id, name, phone, email, type, extra){ customers.push(Object.assign({ id, name, phone, email, type, created: new Date(T).toISOString().slice(0, 10), createdAt: iso(T) }, extra || {})); }
function addJob(id, name, custId, status, extra){ const c = customers.find(x => x.id === custId) || {}; projects.push(Object.assign({ id, name, client: c.name, customerId: custId, clientPhone: c.phone, clientEmail: c.email, address: '1 ' + name + ' St', status, createdAt: iso(T) }, extra || {})); }
const signed = () => ({ contractSignedAt: iso(T) });   /* the event that brings the welcome when there is no appointment (CUSTTEXT3) */
const cards = () => (getKv('gc_approval_queue') || []).filter(x => x && x.status === 'waiting');
function addAppt(id, o){ schedule.push(Object.assign({ id, title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', addedAt: iso(T) }, o)); }
const run = async () => { save(); P.reset(); return W.tick({}); };
const runs = async n => { let r; for (let i = 0; i < n; i++) { r = await run(); T += 5 * 60e3; } return r; };   /* CUST95: one automatic message a run, some minutes apart */

(async () => {
  console.log('0. WELCOMEAUTO (owner 12/21): entering a customer sends nothing; the first appointment sends the ONE welcome by itself; a staff-only / extra message never does');
  world(); T = CT('2027-02-10 10:00'); setKv('gc_automation_pause', { on: false });
  addCust('C-0', 'Cy Card', '9015557001', 'cy@example.com', 'homeowner');
  addJob('P-0', 'Card Kitchen', 'C-0', 'bidding', { pm: 'Pat Miller' });
  await run(); T += 60e3;
  projects.find(p => p.id === 'P-0').status = 'estimating'; await run(); T += 60e3;
  ok(!SMS.length && !MAIL.length && !(store().items || []).length && !cards().length, 'entering a customer + job, then moving it to Estimating → nothing sent, nothing waiting', { SMS: SMS.length, MAIL: MAIL.length });
  addAppt('S-0', { pid: 'P-0', date: '2027-02-12', time: '14:30', address: '9 Oak St', assignee: 'Pat Miller', assigneeEmail: EM.pat, by: 'Pat Miller' });
  let r = await run();
  ok(SMS.length === 1 && smsTo('9015557001').length === 1 && /^Welcome to GrayCo!/.test(SMS[0].Body) && /https:\/\/portal\.grayco-cs\.com\/#t=/.test(SMS[0].Body) && MAIL.length === 1 && mailTo('cy@example.com').length === 1 && !cards().some(x => x.kind === 'customer_welcome'),
    'the first appointment → exactly one welcome text with the portal link (+ the same words by e-mail), to that customer only, no card', { SMS: SMS.length, MAIL: MAIL.length, cards: cards().map(x => x.kind) });
  GL.resetCutoff && GL.resetCutoff();

  console.log('1. data-entry mode on → nothing, and no backlog when it goes off');
  world(); T = CT('2026-12-30 10:00');
  addCust('C-de', 'Dana Early', '9015557200', 'dana@example.com', 'homeowner');
  addJob('P-de', 'Early Bath', 'C-de', 'estimating');
  addAppt('S-de', { pid: 'P-de', date: '2027-01-06', time: '10:00', address: '1 Early St', assignee: 'Pat Miller', assigneeEmail: EM.pat });
  r = await run();
  ok(r.paused && !SMS.length && !MAIL.length, 'data-entry on: the appointment + estimating job → nothing sent', r);
  T = CT('2027-01-01 00:10'); setKv('gc_automation_pause', { on: false });
  r = await run();
  ok(r.armed && !SMS.length && !MAIL.length, 'data-entry off (Jan 1): armed — what was logged before goes nowhere', r);
  T += 10 * 60e3; r = await run();
  ok(!SMS.length && !MAIL.length && !(store().items || []).length, 'the next run: still nothing (no Jan 1 flood)', { SMS, items: store().items });

  console.log('2. a PM logs an appointment for a new customer → ONE text + ONE e-mail: portal link + the PM');
  T = CT('2027-01-05 10:00');
  addCust('C-1', 'Cara Newman', '9015557301', 'cara@example.com', 'homeowner');
  addJob('P-1', 'Newman Kitchen', 'C-1', 'bidding', { pm: 'Pat Miller' });
  r = await run();
  ok(!SMS.length && !MAIL.length, 'a project in bidding → nothing', SMS);
  addAppt('S-1', { pid: 'P-1', date: '2027-01-07', time: '14:30', address: '9 Oak St', assignee: 'Pat Miller', assigneeEmail: EM.pat, by: 'Pat Miller' });
  r = await run();
  const t1 = (smsTo('9015557301')[0] || {}).Body || '', m1 = mailTo('cara@example.com')[0] || {};
  ok(smsTo('9015557301').length === 1 && mailTo('cara@example.com').length === 1, 'one text and one e-mail', { SMS, MAIL: MAIL.map(x => x.subject) });
  ok(/^Welcome to GrayCo! Your appointment: Thu 1\/7 at 2:30 PM at 9 Oak St with Pat Miller \(901-555-2003\), your project manager\. Reply C to confirm\./.test(t1), 'the text: welcome + the appointment (date, time, address, who is coming, work phone)', t1);
  ok(/https:\/\/portal\.grayco-cs\.com\/#t=[A-Za-z0-9_-]{20,}/.test(t1) && (t1.match(/Pat Miller/g) || []).length === 1 && !/Your project manager is/.test(t1) && /Reply STOP to opt out\.$/.test(t1), 'the portal.grayco-cs.com link; the PM (who is the one coming) is named ONCE, with the work phone (owner 12/17)', t1);
  ok(t1.indexOf('9015559993') < 0 && t1.indexOf('555-9993') < 0, 'never the PM\'s personal cell', t1);
  ok(/Welcome to GrayCo/.test(m1.subject) && /portal-logo\.png/.test(m1.html) && /#0F1D2F/.test(m1.html) && /portal\.grayco-cs\.com\/#t=/.test(m1.html) && /Pat Miller/.test(m1.html) && /2:30 PM/.test(m1.html) && m1.reply_to === EM.pat, 'the e-mail: the GrayCo header + logo, the link, the appointment, the PM; replies go to the PM', { s: m1.subject, rt: m1.reply_to });
  ok(SMS[0].From === '+19015550000', 'from the GrayCo texting number', SMS[0].From);
  const wl = (store().cust || {})['C-1'] || {};
  ok(wl.welcome && wl.welcome.status === 'sent' && wl.welcome.sentAt && (wl.log || []).some(x => /👋 Welcome text \+ e-mail sent/.test(x.what)), 'logged on the customer: "👋 Welcome text + e-mail sent"', wl);
  ok(jobMsgs().some(x => x.pid === 'P-1' && /👋 Welcome text \+ e-mail sent to Cara Newman/.test(x.text)), 'logged on the job (Job Messages): "👋 Welcome text + e-mail sent"', jobMsgs());
  T += 10 * 60e3; projects.find(p => p.id === 'P-1').status = 'estimating'; r = await run();
  T += 10 * 60e3; projects.find(p => p.id === 'P-1').status = 'approved'; r = await run();
  ok(smsTo('9015557301').length === 1 && mailTo('cara@example.com').length === 1, 'the same job reaches estimating, then is signed → no duplicate', SMS.map(x => x.Body.slice(0, 40)));

  console.log('3. second job for the same (homeowner) customer → nothing by itself (one welcome per customer, ever)');
  SMS.length = 0; MAIL.length = 0; T += 3600e3;
  addJob('P-1b', 'Newman Deck', 'C-1', 'estimating'); r = await run();
  ok(!SMS.length && !MAIL.length, 'a second job reaching Estimating → nothing', SMS);
  T += 60e3; Object.assign(projects.find(p => p.id === 'P-1b'), signed()); r = await run();
  ok(!SMS.length && !MAIL.length && !cards().length, '… and signing it → nothing (no second welcome, no "new project" text)', SMS);

  console.log('4. 🔕 texts off → e-mail only (and no 1-hour text)');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-05 11:00');
  addCust('C-4', 'Tess Quiet', '9015557404', 'tess@example.com', 'homeowner'); OFF.text['9015557404'] = true;
  addJob('P-4', 'Quiet Porch', 'C-4', 'bidding', { pm: 'Pat Miller' });
  addAppt('S-4', { pid: 'P-4', date: '2027-01-05', time: '13:00', address: '4 Quiet Ln', assigneeEmail: EM.pat, assignee: 'Pat Miller' });
  r = await run();
  ok(!smsTo('9015557404').length && mailTo('tess@example.com').length === 1, 'texts off: the e-mail only', { SMS, MAIL: MAIL.map(x => x.to) });
  T = CT('2027-01-05 12:00'); P.reset(); r = await W.reminders();
  ok(!smsTo('9015557404').length, 'no 1-hour reminder text for her', r);

  console.log('5. STOP → no text');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-05 12:10');
  setKv('gc_sms_state', { optout: { '9015557505': iso(T - 864e5) } });
  addCust('C-5', 'Sam Stopper', '9015557505', 'sam@example.com', 'homeowner'); addJob('P-5', 'Stopper Siding', 'C-5', 'approved', { pm: 'Pat Miller', ...signed() });
  r = await run();
  ok(!smsTo('9015557505').length && mailTo('sam@example.com').length === 1, 'STOP list: no text (the e-mail still goes)', { SMS, MAIL: MAIL.map(x => x.to) });
  setKv('gc_sms_state', { optout: {} });

  console.log('6. 9 PM → held until 7 AM');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-06 21:00');
  addCust('C-6', 'Nina Night', '9015557606', 'nina@example.com', 'homeowner'); addJob('P-6', 'Night Fence', 'C-6', 'approved', { pm: 'Pat Miller', ...signed() });
  r = await run();
  ok(!SMS.length && !MAIL.length && (store().items || []).some(i => i.custId === 'C-6' && i.status === 'held' && i.releaseAt === iso(CT('2027-01-07 09:00'))), '9 PM: nothing goes; held for 9:00 AM', store().items && store().items.filter(i => i.custId === 'C-6'));
  T = CT('2027-01-07 03:00'); r = await run(); ok(!SMS.length, '3 AM run: still nothing');
  T = CT('2027-01-07 07:05'); r = await run(); ok(!SMS.length, '7:05 AM: not yet (9 AM–5 PM)', SMS);
  T = CT('2027-01-07 09:05'); r = await run();
  ok(smsTo('9015557606').length === 1 && /Welcome to GrayCo/.test(smsTo('9015557606')[0].Body), '9:05 AM run: the welcome goes, once', SMS);
  T += 10 * 60e3; r = await run(); ok(smsTo('9015557606').length === 1, 'the next run: not again');

  console.log('7. Saturday → held until Monday 9 AM, unless an emergency');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-09 11:00');
  addCust('C-7', 'Will Weekend', '9015557707', 'will@example.com', 'homeowner'); addJob('P-7', 'Weekend Roof', 'C-7', 'approved', { pm: 'Pat Miller', ...signed() });
  addCust('C-7e', 'Flo Flood', '9015557708', 'flo@example.com', 'insurance'); addJob('P-7e', 'Flood Dry-out', 'C-7e', 'approved', { pm: 'Pat Miller', ...signed(), jobType: 'water', emergency: true });
  r = await runs(2);
  ok(!smsTo('9015557707').length && smsTo('9015557708').length === 1, 'Saturday: the normal one waits; the water emergency goes now', SMS.map(x => x.To));
  T = CT('2027-01-10 12:00'); r = await run(); ok(!smsTo('9015557707').length, 'Sunday: still waiting');
  T = CT('2027-01-11 08:30'); r = await run(); ok(!smsTo('9015557707').length, 'Monday 8:30: still waiting (9 AM)');
  T = CT('2027-01-11 09:05'); r = await run(); ok(smsTo('9015557707').length === 1, 'Monday 9:05: it goes', SMS.map(x => x.To));

  console.log('8. no PM → the person who logged it (PM / estimator), else Office (by role, from the user records)');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-11 10:00');
  addCust('C-8', 'Omar Office', '9015557808', 'omar@example.com', 'homeowner'); addJob('P-8', 'Office Gutter', 'C-8', 'approved', { ...signed(), createdBy: 'Fred Field' });
  addCust('C-8e', 'Erin Est', '9015557809', 'erin@example.com', 'homeowner'); addJob('P-8e', 'Est Patio', 'C-8e', 'approved', { ...signed(), createdByEmail: EM.est });
  r = await runs(3);
  const t8 = (smsTo('9015557808')[0] || {}).Body || '', t8e = (smsTo('9015557809')[0] || {}).Body || '';
  ok(/Your project manager is Olive Office \(901-555-2004\), olive@grayco-cs\.com\./.test(t8), 'no PM, logged by a field user → the Office (work phone, work e-mail from her user record)', t8);
  ok(/Your project manager is Eddie Est \(901-555-2005\), eddie@grayco-cs\.com\./.test(t8e), 'no PM, logged by an estimator → the estimator', t8e);

  console.log('9. customer types: GC / property manager / homeowner / insurance / unknown; existing customers');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-12 10:00');
  addCust('C-gc', 'Granite General Contractors', '9015557901', 'gc@granite.example', 'gc'); addJob('P-gc1', 'Granite Office TI', 'C-gc', 'approved', { pm: 'Pat Miller', ...signed() });
  addCust('C-pmg', 'Parkside Property Management', '9015557902', 'pm@parkside.example', 'property_manager'); addJob('P-pmg1', 'Parkside Unit 4', 'C-pmg', 'approved', { pm: 'Pat Miller', ...signed() });
  addCust('C-ins', 'Ivy Insured', '9015557903', 'ivy@example.com', 'insurance'); addJob('P-ins1', 'Ivy Water Loss', 'C-ins', 'approved', { pm: 'Pat Miller', ...signed() });
  r = await runs(4);
  /* patch GCNOTEXT (owner 12/10): a GC / commercial customer is never texted, and gets no separate welcome e-mail (the link goes with our bid) */
  ok(!smsTo('9015557901').length && !mailTo('gc@granite.example').length, 'a NEW GC: no welcome text and no welcome e-mail (GCNOTEXT)', { n: smsTo('9015557901').length, m: mailTo('gc@granite.example').length });
  { const g = ((store().cust || {})['C-gc'] || {}).welcome || {}; ok(g.status === 'skipped', 'the GC welcome is held (not sent), with the reason logged', g); }
  ok(smsTo('9015557902').length === 1 && smsTo('9015557903').length === 1, 'a new property manager and a new insurance customer get the welcome too');
  SMS.length = 0; T += 3600e3;
  addJob('P-gc2', 'Granite Warehouse', 'C-gc', 'approved', signed()); addJob('P-pmg2', 'Parkside Unit 9', 'C-pmg', 'approved', signed()); addJob('P-ins2', 'Ivy Roof Claim', 'C-ins', 'approved', signed());
  addJob('P-old2', 'Oldham Gutters', 'C-old', 'approved', signed()); addJob('P-oldgc2', 'Stone Lobby', 'C-oldgc', 'approved', signed());
  r = await run();
  ok(!smsTo('9015557901').length && !smsTo('9015557902').length, 'a GC\'s / property manager\'s second job → nothing (it just appears in their portal)', SMS.map(x => x.To));
  ok(!smsTo('9015557903').length, 'an insurance customer\'s second job → nothing (welcomed once, CUSTTEXT3)', smsTo('9015557903'));
  ok(!smsTo('9015557101').length, 'a GC we worked with before the release → nothing on a new job', SMS.map(x => x.To));
  ok(!smsTo('9015557100').length && !cards().length, 'a homeowner from before the release → nothing on a new job, never a surprise welcome', smsTo('9015557100'));
  SMS.length = 0; T += 3600e3;
  customers.push({ id: 'C-unk', name: 'Uma Unknown', phone: '9015557910', email: 'uma@example.com', created: '2026-03-01' });
  projects.push({ id: 'P-unk0', name: 'Unknown Old', client: 'Uma Unknown', customerId: 'C-unk', status: 'completed', createdAt: OLD });
  addJob('P-unk1', 'Unknown Shed', 'C-unk', 'estimating');
  addAppt('S-unk', { pid: 'P-unk1', date: '2027-01-14', time: '10:00', address: '1 Unknown St', assignee: 'Pat Miller', assigneeEmail: EM.pat }); r = await run();
  ok(smsTo('9015557910').length === 1 && /^GrayCo: your appointment is set for/.test(SMS[0].Body) && !/portal/.test(SMS[0].Body), 'type unknown, an appointment on a new job → only its confirmation, without the new-project link', SMS);
  let st9 = await W.status({ custId: 'C-unk' });
  ok(st9.hint && st9.hint.why === 'set customer type' && st9.hint.pid === 'P-unk1', 'staff see the hint "set customer type" (with a Send button on the page)', st9.hint);
  r = await W.manual({ op: 'send', custId: 'C-gc', pid: 'P-gc2', kind: 'newproj' }, { name: 'Olive Office', email: EM.off, office: true, role: 'office' });
  ok(!r.ok && !smsTo('9015557901').length && /GC \/ commercial/.test(r.why || r.error), 'a manual "new project" text to a GC → not sent (GCNOTEXT: never a text to a GC)', r);

  console.log('10. triggers: a new lead → nothing; estimating with no appointment → welcome; a signed job with no welcome → welcome');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-13 10:00');
  leads.push({ id: 'L-web', name: 'Website lead — Wes Web', contactName: 'Wes Web', phone: '9015558001', email: 'wes@example.com', websiteLead: true, source: 'Website', stage: 'New Lead', createdAt: iso(T) });
  leads.push({ id: 'L-junk', name: 'Junk', contactName: 'Buy SEO Now', phone: '9015558002', source: 'Website', stage: 'New Lead', createdAt: iso(T) });
  addCust('C-cc', 'Pic Import', '', '', 'homeowner'); addJob('P-cc', 'Photos import', 'C-cc', 'bidding', { _ccAuto: true });
  r = await run();
  ok(!SMS.length && !MAIL.length, 'a website lead, a junk lead, a CompanyCam import → nothing', SMS);
  T += 10 * 60e3; addCust('C-g', 'Gary Green', '9015558003', 'gary@example.com', 'homeowner'); addJob('P-g', 'Green Roof', 'C-g', 'approved', { pm: 'Pat Miller', contractSignedAt: iso(T) });
  r = await run();
  ok(smsTo('9015558003').length === 1 && /Welcome to GrayCo/.test(smsTo('9015558003')[0].Body), 'contract signed, no welcome yet → the welcome (safety net)', SMS);

  console.log('11. CompanyCam job with no client → waits; contact added within 7 days → welcome; after 7 days → never');
  SMS.length = 0; T = CT('2027-01-13 11:00');
  projects.push({ id: 'P-cc2', name: 'PRJcc 778', status: 'approved', _ccAuto: true, createdAt: iso(T), ...signed() });
  projects.push({ id: 'P-cc3', name: 'PRJcc 779', status: 'approved', _ccAuto: true, createdAt: iso(T), ...signed() });
  r = await run();
  ok(!SMS.length && (store().pend || {})['j:P-cc2'], 'no customer on it → waits (looked at again each run)', store().pend);
  T += 2 * 864e5; Object.assign(projects.find(p => p.id === 'P-cc2'), { client: 'Carl Camera', clientPhone: '9015558101' }); r = await run();
  ok(smsTo('9015558101').length === 1 && /Welcome/.test(smsTo('9015558101')[0].Body), 'contact added 2 days later → the welcome', SMS);
  T += 7 * 864e5; Object.assign(projects.find(p => p.id === 'P-cc3'), { client: 'Late Lou', clientPhone: '9015558102' }); r = await run();
  ok(!smsTo('9015558102').length, 'contact added after 7 days → nothing', SMS);

  console.log('12. appointments: notice, reschedule → update, the 1-hour reminder once, cancel → notice');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-25 09:00');
  addAppt('S-12', { pid: 'P-old', date: '2027-01-26', time: '10:00', address: '1 Oldham St', assignee: 'Eddie Est', assigneeEmail: EM.est });
  r = await run();
  const t12 = (smsTo('9015557100')[0] || {}).Body || '';
  ok(smsTo('9015557100').length === 1 && /^GrayCo: your appointment is set for Tue 1\/26 at 10:00 AM at 1 Oldham St\. Eddie Est \(Senior Estimator\), \(901\) 555-2005 is coming\. Reply C to confirm\./.test(t12) && !/Welcome/.test(t12), 'an existing customer: the appointment notice (who is coming: name, title, work phone) — no welcome', t12);
  ok(mailTo('ellen@example.com').length === 1 && /appointment/i.test(mailTo('ellen@example.com')[0].subject), '… and its e-mail', MAIL.map(x => x.subject));
  SMS.length = 0; T += 3600e3; Object.assign(schedule.find(x => x.id === 'S-12'), { date: '2027-01-27', time: '13:00' }); r = await run();
  ok(!SMS.length, 'CUST95: one automatic message a day → the change waits for tomorrow 9 AM', SMS);
  { const l = (getKv('gc_office_tasks') || []).filter(x => /^appt_call_/.test(x.id) && x.pid === 'P-old'); ok(l.length === 1 && !l[0].done && /^📞 Call .+: the appointment changed to Wed 1\/27 at 1:00 PM\. They did not get a message\.$/.test(l[0].label) && /goes by itself Tue 1\/26/.test(l[0].note), 'PERSONWALL: … and the office has the To-Do at once: call, the new time, no message yet', l); }
  T = CT('2027-01-26 09:05'); r = await run();
  ok((getKv('gc_office_tasks') || []).filter(x => /^appt_call_/.test(x.id) && x.pid === 'P-old').every(x => x.done), 'PERSONWALL: … the message went the next morning → that To-Do is done');
  ok(smsTo('9015557100').length === 1 && /updated time — your appointment is now Wed 1\/27 at 1:00 PM/.test(smsTo('9015557100')[0].Body), 'rescheduled → the "updated time" notice', SMS);
  SMS.length = 0; T = CT('2027-01-27 12:00'); P.reset(); r = await W.reminders();
  ok(!SMS.length && !cards().length && r.off, 'the 1-hour reminder is OFF unless a job / PM turned it on (CUSTMSG)', r);
  setKv('gc_custmsg', { pm: { [EM.pat]: { kinds: { appt_reminder: true }, at: iso(T), by: 'Pat Miller' } }, job: { 'P-old': { kinds: { appt_reminder: true }, at: iso(T), by: 'Pat Miller' } } }); require(path.join(SRC, '_lib/custmsg.js'))._t.reset();
  r = await W.reminders(); const rem = (cards().find(x => x.to.replace(/\D/g, '').endsWith('9015557100')) || {}).text || '';
  ok(!SMS.length && cards().filter(x => /Reminder: your GrayCo/.test(x.text || '')).length === 1 && rem === 'Reminder: your GrayCo appointment with Eddie Est is at 1:00 PM today at 1 Oldham St. Reply C to confirm or call (901) 555-2005.', '… turned on: the 1-hour reminder (exact words) waits on ✅ Approvals — it never goes by itself', { rem, SMS });
  T += 15 * 60e3; r = await W.reminders(); ok(!SMS.length && cards().filter(x => /Reminder: your GrayCo/.test(x.text || '')).length === 1, 'the next 15-minute run: not again');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-27 15:00');
  addAppt('S-12c', { pid: 'P-g', date: '2027-02-03', time: '09:00', address: '1 Oldham St', assigneeEmail: EM.pat, assignee: 'Pat Miller' }); r = await run();
  SMS.length = 0; T = CT('2027-01-28 09:05'); schedule.find(x => x.id === 'S-12c').status = 'cancelled'; r = await run();
  ok(smsTo('9015558003').length === 1 && /has been cancelled/.test(smsTo('9015558003')[0].Body), 'cancelled by staff → the cancellation notice', SMS);
  /* a Saturday 7:30 AM appointment: CUST95 — no reminder at 6:30 AM (customers get texts 9 AM–5 PM only; its notice went the day before) */
  SMS.length = 0; T = CT('2027-01-29 10:00');
  addAppt('S-sat', { pid: 'P-old', date: '2027-01-30', time: '07:30', address: '1 Oldham St', assigneeEmail: EM.pat, assignee: 'Pat Miller' }); r = await run();
  SMS.length = 0; T = CT('2027-01-30 06:30'); P.reset(); r = await W.reminders();
  ok(!SMS.length && !cards().some(x => /^Reminder: your GrayCo appointment with Pat Miller is at 7:30 AM today/.test(x.text || '')), 'Saturday 6:30 AM: no reminder outside 9 AM–5 PM', { SMS, c: cards().map(x => x.text) });

  console.log('13. the customer replies: C → ✓ Confirmed (no PM text); anything else → the PM\'s 🔔 + ⚠');
  SMS.length = 0; T = CT('2027-01-30 06:40');
  let rr = await W.handleReply('9015557100', 'C', iso(T));
  ok(rr.handled && rr.confirmed && !SMS.length, '"C" → confirmed, no PM text', { rr, SMS });
  st9 = await W.status({ custId: 'C-old' });
  ok(st9.appts.some(a => a.id === 'S-sat' && a.confirmedAt), '✓ Confirmed on the appointment', st9.appts);
  ok(jobMsgs().some(x => x.pid === 'P-old' && /✓ Confirmed/.test(x.text)), '… and on the job\'s messages');
  T = CT('2027-01-30 06:45');
  /* APPTREPLY (owner 12/17): asking for another day → the person coming gets a 🔔 to pick a time; the schedule is not changed, nobody is texted */
  rr = await W.handleReply('9015557100', "Can't make it, can we do Monday?", iso(T));
  ok(rr.handled && rr.moveAsk && (rr.belled || []).indexOf(EM.pat) >= 0 && !SMS.length && schedule.find(x => x.id === 'S-sat').date === '2027-01-30', '"can we do Monday?" → Pat\'s 🔔 with the ask; the schedule unchanged, no text', { rr, SMS });
  rr = await W.handleReply('9015557100', 'We have two big dogs in the back yard', iso(T));
  /* PMTEXTSTRICT (owner 12/22): a PM is texted only for an assignment, an admin's follow-up or an emergency naming him — this answer is a 🔔 */
  const bells = JSON.stringify([...KV.entries()].filter(([k]) => /bell|notif|notice/i.test(k)).map(([, v]) => v.value));
  ok(rr.handled && rr.replied && /Ellen Oldham replied about the 7:30 AM Sat 1\/30 appointment/.test(bells) && /We have two big dogs in the back yard/.test(bells) && /\(901\) 555-7100/.test(bells), 'anything else → Pat\'s 🔔: who, which appointment, their words, the number to call', { rr, keys: [...KV.keys()] });
  T = CT('2027-01-30 07:00'); await SA.flushHeld();
  ok(!smsTo('9015552003').length, '… and no text to the PM, not even at 7 AM', SMS);
  ok(!smsTo('9015557100').length, 'never an automatic reply to the customer', SMS);
  ok(jobMsgs().some(x => x.pid === 'P-old' && /⚠ Customer replied/.test(x.text) && x.urgent), '⚠ Customer replied on the job\'s messages', jobMsgs().slice(-2));
  const fl = await W.apptFlags(); ok(fl.flags['S-sat'] && fl.flags['S-sat'].replied, 'the schedule item shows ⚠ Customer replied', fl.flags['S-sat']);
  /* through the real inbound SMS path (missed-call.js) */
  T = CT('2027-01-27 11:00'); addAppt('S-in', { pid: 'P-old', date: '2027-01-29', time: '10:00', address: '1 Oldham St', assigneeEmail: EM.pat, assignee: 'Pat Miller' }); await run();
  SMS.length = 0;
  let inb = null; try { inb = await require(path.join(SRC, 'missed-call.js'))._test.inboundSms({ From: '+19015557100', To: '+19015550000', Body: 'ok', MessageSid: 'SMin1' }); } catch (e) { inb = { error: String(e && e.stack || e) }; }
  ok(inb && inb.welcomeReply && inb.welcomeReply.confirmed && !SMS.length, 'missed-call.js inbound: "ok" → confirmed there too, nothing texted', inb);

  console.log('14. data-entry turned on → what waits is dropped (no backlog), nothing sent');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-02-05 21:00');
  addCust('C-14', 'Hal Held', '9015558401', 'hal@example.com', 'homeowner'); addJob('P-14', 'Held Roof', 'C-14', 'approved', { pm: 'Pat Miller', ...signed() }); await run();
  setKv('gc_automation_pause', { on: true }); T = CT('2027-02-06 08:00'); r = await run();
  ok(r.paused && !SMS.length && (store().items || []).some(i => i.custId === 'C-14' && i.status === 'skipped'), 'data-entry on: the waiting welcome is dropped', store().items.filter(i => i.custId === 'C-14'));
  setKv('gc_automation_pause', { on: false }); T = CT('2027-02-08 09:00'); await run(); T += 60e3; await run();
  ok(!smsTo('9015558401').length, 'data-entry off again: still nothing for it (no backlog)', SMS);
  r = await W.manual({ op: 'send', custId: 'C-14' }, { name: 'Pat Miller', email: EM.pat, role: 'project manager' });
  const cardTo = d => cards().filter(x => x.channel === 'sms' && String(x.to).replace(/\D/g, '').endsWith(d) && /^Welcome to GrayCo/.test(x.text));
  ok(r.ok && r.card && r.sent === false && !smsTo('9015558401').length && cardTo('9015558401').length === 1, 'a PM can still send it by hand: it waits on ✅ Approvals (always-a-card kind) and the answer says so — never "sent"', { r, SMS });

  console.log('15. 👋 Resend welcome: admin, office, PM — by role');
  SMS.length = 0;
  r = await W.manual({ op: 'send', custId: 'C-1' }, { name: 'Fred Field', email: EM.fld, role: 'field' });
  ok(!r.ok && r.code === 403 && !SMS.length, 'a field user → refused', r);
  r = await W.manual({ op: 'send', custId: 'C-1' }, { name: 'Ann Owner', email: EM.adm, admin: true, role: 'admin' });
  ok(r.ok && r.card && !SMS.length && cardTo('9015557301').length === 1, 'an admin resends the welcome → its card', { r, SMS });
  st9 = await W.status({ custId: 'C-1' });
  ok(st9.welcome && st9.welcome.status === 'sent' && st9.welcome.sentAt && /resent by Ann Owner/.test(st9.welcome.via), '"Welcome sent ✓ <date>" — resent by Ann Owner', st9.welcome);
  r = await W.setting({ newProjText: false }, { name: 'Olive Office', email: EM.off, office: true });
  ok(!r.ok && r.code === 403, 'the "new project" text setting: admins only', r);
  r = await W.setting({ newProjText: false }, { name: 'Ann Owner', email: EM.adm, admin: true });
  SMS.length = 0; T += 3600e3; addJob('P-1c', 'Newman Shed', 'C-1', 'approved', signed()); await run();
  ok(r.ok && !SMS.length, 'setting OFF → a repeat homeowner\'s new job sends nothing', SMS);

  console.log('16. no crm. link anywhere');
  const all = ALLS.map(x => x.Body).join('\n') + JSON.stringify(store()) + ALLM.map(x => x.html + x.text).join('\n');
  ok(ALLS.length >= 15 && !/crm\.grayco-cs\.com/.test(all), 'no crm.grayco-cs.com in any of the ' + ALLS.length + ' texts / ' + ALLM.length + ' e-mails or the store');
  ok(!/crm\.grayco-cs\.com/.test(W.compose('welcome', { pm: { name: 'A', title: 'B', phone: '1', email: 'e' }, link: W.linkOf('tok') })) && W.linkOf('abc') === 'https://portal.grayco-cs.com/#t=abc', 'the link is always https://portal.grayco-cs.com/#t=<token>');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
