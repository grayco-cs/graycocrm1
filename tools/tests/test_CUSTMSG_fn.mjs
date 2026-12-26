// test_CUSTMSG_fn.mjs [worktree] — patch CUSTMSG (owner 12/17, item 7): per-job and per-PM switches for the automatic customer messages
// + appointment confirmations ON. Data-entry mode ON (as today) unless said:
//   · the first appointment → exactly ONE text (the welcome, the appointment in it) — no separate confirmation;
//   · a second appointment → one confirmation; moved → one update; cancelled by staff → one cancellation; the 1-hour reminder stays OFF;
//   · Pat's default "off" → Pat's jobs send no optional message; a job's own "on" sends even with Pat's default off;
//   · cust-msg.js: the deciding level ("Off — company default", "On — Pat's default", "On — this job"); who may change what (by role).
// Node only; everything mocked (in-memory Supabase, Twilio / Resend recorded, never sent); made-up people.
// Usage: node tools/tests/test_CUSTMSG_fn.mjs [worktree]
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
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
const W = require(path.join(SRC, '_lib/welcome.js'));
const CM = require(path.join(SRC, '_lib/custmsg.js'));
const CMF = require(path.join(SRC, 'cust-msg.js'));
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

const welcomeItems = () => (store().items || []).filter(i => i.kind === 'welcome' && i.status !== 'skipped');
const cardsOf = () => { const q = getKv('gc_approval_queue'); return (Array.isArray(q) ? q : []).filter(x => /welcome|appr_link/i.test(String(x.kind) + ' ' + String(x.id))); };
const itemsK = k => (store().items || []).filter(i => i.kind === k);
const textsTo = d => smsTo(d).map(x => x.Body);
const setCM = v => { setKv('gc_custmsg', v); CM._t.reset(); };
const call = async (who, method, q, body) => { CMF._auth = async () => Object.assign({ ok: true }, who); const r = await CMF.handler({ httpMethod: method, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : undefined, headers: {} }); return { status: r.statusCode, d: JSON.parse(r.body) }; };
const ADMIN = { email: 'wes@grayco-cs.com', name: 'Wes Admin', role: 'admin', admin: true }, PAT = { email: EM.pat, name: 'Pat Miller', role: 'Project Manager' }, EDDIE = { email: EM.est, name: 'Eddie Est', role: 'Estimator' };

(async () => {
  console.log('1. data-entry mode ON: arm');
  KV.clear(); setKv('users', USERS); pauseOn(); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []); setKv('gc_sign_requests', []);
  T = CT('2026-12-17 09:00');
  customers = []; projects = [{ id: 'P-seed', name: 'Seed Roof', client: 'Sid Seed', clientPhone: '9015557000', status: 'active', pm: 'Pat Miller', createdAt: OLD }]; leads = []; schedule = [];
  await run(); T += 5 * 60e3; await run();
  ok(!SMS.length, 'arming sends nothing', SMS.length);

  console.log('2. the first appointment → exactly ONE text: the welcome with the appointment in it');
  T = CT('2026-12-17 10:00');
  addLead('L-1', 'Nora Newman', '9015557301', 'nora@example.com'); addJob('P-1', 'Newman Kitchen', 'L-1');
  addAppt('S-1', { leadId: 'L-1', pid: 'P-1', date: '2026-12-22', time: '10:00', address: '9 Oak St' });
  await run(); T += 10 * 60e3; await run();
  ok(textsTo('9015557301').length === 1 && /^Welcome to GrayCo! Your appointment: /.test(textsTo('9015557301')[0]), 'one text, the welcome carrying the appointment', textsTo('9015557301'));
  ok(!itemsK('appt').some(i => i.apptId === 'S-1'), 'no separate appointment confirmation item for the first appointment', itemsK('appt'));

  console.log('3. a second appointment → one confirmation');
  T = CT('2026-12-17 11:00');
  addAppt('S-2', { leadId: 'L-1', pid: 'P-1', date: '2026-12-29', time: '09:00', address: '9 Oak St' });
  await run(); T += 10 * 60e3; await run(); ok(textsTo('9015557301').length === 1, 'CUST95: one automatic message a day — it waits for tomorrow 9 AM', textsTo('9015557301').length); T = CT('2026-12-18 09:05'); await run();
  const c2 = textsTo('9015557301').slice(1);
  ok(c2.length === 1 && /^GrayCo: your appointment is set for .*9:00 AM/.test(c2[0]) && /Reply STOP/.test(c2[0]), 'exactly one confirmation text for the second appointment', c2);

  console.log('4. moved by staff → one update; cancelled by staff → one cancellation');
  T = CT('2026-12-18 12:00');
  schedule.find(r => r.id === 'S-2').time = '13:30'; await run(); T = CT('2026-12-21 09:05'); await run();
  const c3 = textsTo('9015557301').slice(2);
  ok(c3.length === 1 && /^GrayCo: updated time — your appointment is now .*1:30 PM/.test(c3[0]), 'one "updated time" text', c3);
  T = CT('2026-12-21 13:00');
  schedule.find(r => r.id === 'S-2').status = 'cancelled'; await run(); T = CT('2026-12-22 09:05'); await run();
  const c4 = textsTo('9015557301').slice(3);
  ok(c4.length === 1 && /has been cancelled/.test(c4[0]), 'one cancellation text', c4);
  T = CT('2026-12-22 14:00'); await run();
  ok(textsTo('9015557301').length === 4, 'nothing twice on the next runs', textsTo('9015557301').length);
  ok(!cardsOf().length, 'never an approval card', cardsOf().map(x => x.title));

  console.log('5. quiet hours (7 AM–6 PM): a later appointment set at 6:30 PM waits for 7 AM');
  T = CT('2026-12-22 18:30');
  addAppt('S-3', { leadId: 'L-1', pid: 'P-1', date: '2026-12-30', time: '10:00', address: '9 Oak St' }); await run();
  ok(textsTo('9015557301').length === 4, '6:30 PM → held (nothing after 5 PM)', textsTo('9015557301').length);
  T = CT('2026-12-23 07:05'); await run(); ok(textsTo('9015557301').length === 4, '7 AM: not yet', textsTo('9015557301').length); T = CT('2026-12-23 09:05'); await run();
  ok(textsTo('9015557301').length === 5 && /your appointment is set for/.test(textsTo('9015557301')[4]), '9 AM → the confirmation goes', textsTo('9015557301').slice(4));

  console.log('6. the 1-hour reminder stays OFF (data-entry mode off, company default off)');
  setKv('gc_automation_pause', { on: false }); P.reset();
  T = Date.parse('2026-12-22T15:10:00Z');   /* 9:10 AM Central — S-1 at 10:00 is 50 minutes out */
  const nR = SMS.length; const rr = await W.reminders();
  ok(SMS.length === nR && rr && rr.off, 'no 1-hour reminder', { rr, n: SMS.length - nR });
  pauseOn(); P.reset();

  console.log('7. Pat\'s default OFF → Pat\'s jobs send no optional messages; a job\'s own ON still sends');
  T = CT('2026-12-23 11:00');
  setCM({ pm: { [EM.pat]: { kinds: { appt_confirm: false, appt_update: false, appt_cancel: false, appt_reminder: false, newproj: false }, at: iso(T), by: 'Pat Miller' } } });
  addAppt('S-4', { leadId: 'L-1', pid: 'P-1', date: '2026-12-31', time: '10:00', address: '9 Oak St' }); await run(); T = CT('2026-12-24 09:05'); await run();
  ok(textsTo('9015557301').length === 5, 'Pat\'s default off → no confirmation for a new appointment on Pat\'s job', textsTo('9015557301').slice(5));
  const it4 = itemsK('appt').find(i => i.apptId === 'S-4') || {};
  ok(it4.status === 'skipped' && /Pat.s default/.test(String((it4.result || {}).why)), 'the item says why: "Off — Pat\'s default"', it4.result);
  schedule.find(r => r.id === 'S-4').time = '11:00'; T += 10 * 60e3; await run();
  ok(textsTo('9015557301').length === 5, 'and no update text either', textsTo('9015557301').slice(5));
  /* another job of Pat's with its own switch ON */
  addLead('L-2', 'Olga Override', '9015557302', 'olga@example.com'); addJob('P-2', 'Override Deck', 'L-2');
  addAppt('S-5', { leadId: 'L-2', pid: 'P-2', date: '2026-12-30', time: '10:00', address: '2 Elm St' }); T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  ok(textsTo('9015557302').length === 1 && /^Welcome to GrayCo!/.test(textsTo('9015557302')[0]), 'the welcome (a main-five message) still goes on Pat\'s other job', textsTo('9015557302'));
  setCM(Object.assign(getKv('gc_custmsg'), { job: { 'P-2': { kinds: { appt_confirm: true }, at: iso(T), by: 'Pat Miller' } } }));
  addAppt('S-6', { leadId: 'L-2', pid: 'P-2', date: '2026-12-31', time: '14:00', address: '2 Elm St' }); T += 10 * 60e3; await run(); T = CT('2026-12-28 09:05'); await run();
  ok(textsTo('9015557302').length === 2 && /your appointment is set for .*2:00 PM/.test(textsTo('9015557302')[1]), 'job override ON → the confirmation goes although Pat\'s default is off', textsTo('9015557302'));
  /* the env kill switch MAIN5_AUTO_OFF=1 still stops everything, a job's own ON included */
  process.env.MAIN5_AUTO_OFF = '1'; P.reset();
  addAppt('S-6k', { leadId: 'L-2', pid: 'P-2', date: '2026-12-30', time: '11:00', address: '2 Elm St' }); T += 10 * 60e3; await run(); T = CT('2026-12-29 09:05'); await run();
  ok(textsTo('9015557302').length === 2, 'MAIN5_AUTO_OFF=1 → nothing goes by itself, even with the job\'s own switch ON', textsTo('9015557302').slice(2));
  delete process.env.MAIN5_AUTO_OFF; P.reset();
  /* a main-five message turned off per job */
  setCM(Object.assign(getKv('gc_custmsg'), { job: Object.assign(getKv('gc_custmsg').job, { 'P-3': { kinds: { welcome: false }, at: iso(T), by: 'Wes Admin' } }) }));
  addLead('L-3', 'Quiet Quinn', '9015557303', 'qq@example.com'); addJob('P-3', 'Quinn Porch', 'L-3');
  addAppt('S-7', { leadId: 'L-3', pid: 'P-3', date: '2026-12-31', time: '10:00', address: '3 Ash St' }); T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  ok(!textsTo('9015557303').length, 'a job with the welcome turned off → no welcome text (the main five can be turned off per job)', textsTo('9015557303'));

  console.log('8. cust-msg.js: the deciding level, and who may change what');
  setCM({ pm: { [EM.pat]: { kinds: { appt_reminder: true }, at: iso(T), by: 'Pat Miller' } }, job: { 'P-1': { kinds: { ctext_due: false }, at: iso(T), by: 'Pat Miller' } } });
  let g = await call(EDDIE, 'GET', { pid: 'P-1' });
  const byK = {}; (g.d.kinds || []).forEach(k => { byK[k.k] = k; });
  ok(g.status === 200 && byK.newproj && byK.newproj.say === 'Off — company default' && byK.newproj.level === 'company', '"Off — company default" (an optional message nobody turned on)', g.d.error || byK.newproj);
  ok(byK.appt_reminder && byK.appt_reminder.say === 'On — Pat\u2019s default' && byK.appt_reminder.level === 'pm', '"On — Pat\'s default"', byK.appt_reminder);
  ok(byK.ctext_due && byK.ctext_due.say === 'Off — this job' && byK.ctext_due.level === 'job', '"Off — this job" (a main-five message turned off on the job)', byK.ctext_due);
  ok(byK.appt_confirm && byK.appt_confirm.say === 'On — company default', 'appointment confirmations: "On — company default"', byK.appt_confirm);
  ok(g.d.canEdit === false, 'an estimator (not the job\'s PM / APM, not an admin) sees it read-only', g.d.canEdit);
  let w = await call(EDDIE, 'POST', null, { scope: 'job', pid: 'P-1', kind: 'newproj', value: true });
  ok(w.status === 403, 'the estimator cannot change the job', w);
  w = await call(PAT, 'POST', null, { scope: 'job', pid: 'P-1', kind: 'newproj', value: true });
  ok(w.status === 200 && w.d.kinds.find(k => k.k === 'newproj').say === 'On — this job', 'the job\'s PM turns it on for the job → "On — this job"', w);
  w = await call(PAT, 'POST', null, { scope: 'pm', email: EM.est, kind: 'newproj', value: true });
  ok(w.status === 403, 'a PM cannot set someone else\'s default', w);
  w = await call(EDDIE, 'POST', null, { scope: 'pm', name: 'Eddie Est', kind: 'ctext_invoice', value: false });
  ok(w.status === 200 && w.d.kinds.find(k => k.k === 'ctext_invoice').say === 'Off — Eddie\u2019s default', 'each staff member sets their own default', w.d.kinds && w.d.kinds.find(k => k.k === 'ctext_invoice'));
  w = await call(ADMIN, 'POST', null, { scope: 'pm', email: EM.pat, kind: 'newproj', value: false });
  ok(w.status === 200, 'an admin sets anyone\'s default', w.status);
  w = await call(ADMIN, 'POST', null, { scope: 'job', pid: 'P-1', kind: 'newproj', value: null });
  g = await call(PAT, 'GET', { pid: 'P-1' });
  ok(w.status === 200 && g.d.kinds.find(k => k.k === 'newproj').say === 'Off — Pat\u2019s default' && g.d.canEdit === true, 'an admin puts the job back to the default → "Off — Pat\'s default"; the PM can edit', g.d.kinds && g.d.kinds.find(k => k.k === 'newproj'));
  g = await call(PAT, 'GET', { pm: EM.est });
  ok(g.status === 403, 'a PM cannot read someone else\'s defaults', g.status);

  console.log('8b. a job on hold (data-entry mode on): the visits held with it bring no text at all; Active brings the waiting one');
  const hold = (ids, on) => schedule.forEach(r => { if (ids.indexOf(r.id) < 0) return; if (on) Object.assign(r, { heldByStatus: 'on_hold', heldAt: iso(T), heldWas: { scope: r.scope, tentative: false }, tentative: true, scope: 'tentative' }); else { r.heldByStatus = ''; r.tentative = false; r.scope = r.heldWas.scope; delete r.heldWas; } });
  const HB = '9015557310', jobSt = v => { projects.find(p => p.id === 'P-10').status = v; };
  setCM({}); T = CT('2026-12-29 09:30');
  addLead('L-10', 'Holly Hold', HB, 'holly@example.com'); addJob('P-10', 'Hold Porch', 'L-10');
  addAppt('S-10', { leadId: 'L-10', pid: 'P-10', date: '2027-01-05', time: '10:00', address: '10 Elm St' }); await run(); T += 10 * 60e3; await run();
  ok(textsTo(HB).length === 1 && /^Welcome/.test(textsTo(HB)[0]), 'she was told about the first visit', textsTo(HB));
  addAppt('S-11', { leadId: 'L-10', pid: 'P-10', date: '2027-01-06', time: '09:00', address: '10 Elm St' }); T += 10 * 60e3; await run();
  hold(['S-10', 'S-11'], true); jobSt('on_hold'); T = CT('2026-12-29 13:00'); await run(); T = CT('2026-12-30 09:05'); await run(); T = CT('2026-12-30 11:00'); await run();
  ok(textsTo(HB).length === 1, 'on hold: no confirmation of the waiting visit and no surprise "cancelled" text', textsTo(HB).slice(1));
  ok((store().appts || {})['S-10'].status === 'set', 'the visit she knows about is not marked cancelled', (store().appts || {})['S-10']);
  hold(['S-10', 'S-11'], false); jobSt('active'); T = CT('2026-12-30 12:00'); await run(); T += 10 * 60e3; await run();
  ok(textsTo(HB).length === 2 && /set for .*9:00 AM/.test(textsTo(HB)[1]), 'active again: the waiting confirmation goes, once', textsTo(HB).slice(1));

  console.log('9. data-entry mode OFF: a later appointment → one confirmation, still no approval card');
  setCM({}); setKv('gc_automation_pause', { on: false }); P.reset();
  T = CT('2026-12-30 14:00'); await run(); T += 10 * 60e3; await run();   /* the first run with data-entry mode off arms (nothing from before goes) */
  const n9 = textsTo('9015557302').length;
  addAppt('S-8', { leadId: 'L-2', pid: 'P-2', date: '2026-12-31', time: '15:00', address: '2 Elm St' }); T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  const c9 = textsTo('9015557302').slice(n9);
  ok(c9.length === 1 && /your appointment is set for .*3:00 PM/.test(c9[0]), 'one confirmation text', c9);
  ok(!cardsOf().length, 'no approval card', cardsOf().map(x => x.title));

  console.log('10. the same with data-entry mode off');
  T = CT('2026-12-30 15:30'); addAppt('S-12', { leadId: 'L-10', pid: 'P-10', date: '2027-01-07', time: '11:00', address: '10 Elm St' }); await run(); const n10 = textsTo(HB).length;
  hold(['S-10', 'S-11', 'S-12'], true); jobSt('on_hold'); T = CT('2026-12-31 09:05'); await run(); T = CT('2026-12-31 11:00'); await run();
  ok(textsTo(HB).length === n10, 'on hold: nothing goes', textsTo(HB).slice(n10));
  hold(['S-10', 'S-11', 'S-12'], false); jobSt('active'); T = CT('2026-12-31 12:00'); await run(); T += 10 * 60e3; await run();
  ok(textsTo(HB).length === n10 + 1 && /set for .*11:00 AM/.test(textsTo(HB)[n10]), 'active again: the one confirmation', textsTo(HB).slice(n10));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
