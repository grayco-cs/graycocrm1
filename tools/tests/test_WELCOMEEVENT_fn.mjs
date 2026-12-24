// test_WELCOMEEVENT_fn.mjs [worktree] — patch CUSTTEXT3 (owner 12/17: "I don't want to put them in our system and it automatically do a welcome
// text … only once we make an appointment or add photos"). Entering / importing a customer, job or hand-typed lead sends nothing;
// moving to Estimating sends nothing; the ONE welcome (portal link + PM, named once) goes on the first appointment, the first photos or
// signing — in data-entry mode too, never as an approval card, once per customer. Node only; everything mocked; made-up people.
// Usage: node tools/tests/test_WELCOMEEVENT_fn.mjs [worktree]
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
const run = async () => { save(); P.reset(); return W.tick({}); };

let SAMPLE = '';
const welcomeItems = () => (store().items || []).filter(i => i.kind === 'welcome' && i.status !== 'skipped');
const cardsOf = () => { const q = getKv('gc_approval_queue'); return (Array.isArray(q) ? q : []).filter(x => /welcome|appr_link/i.test(String(x.kind) + ' ' + String(x.id))); };
const firstCount = (txt, first) => (txt.match(new RegExp('\\b' + first + '\\b', 'g')) || []).length;

(async () => {
  console.log('1. data-entry mode ON (as today): the first run arms; nothing is sent');
  KV.clear(); setKv('users', USERS); pauseOn(); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []); setKv('gc_sign_requests', []);
  T = CT('2026-12-17 09:00');
  customers = [{ id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', created: '2026-05-01' }];
  projects = [{ id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Miller', createdAt: OLD }];
  leads = []; schedule = [];
  await run(); T += 5 * 60e3; await run();
  ok(!SMS.length && !MAIL.length, 'arming runs send nothing', { n: SMS.length });

  console.log('2. entering a customer, a job and a hand-typed lead sends nothing');
  T = CT('2026-12-17 10:00');
  addLead('L-hand', 'Hana Typed', '9015557401', 'hana@example.com', { source: 'Phone', channel: 'manual', createdVia: 'new-lead-button' });
  addJob('P-hand', 'Typed Bath', 'L-hand', { status: 'estimating' });
  leads.push({ id: 'L-2', name: 'Abe Added — gutters', contactName: 'Abe Added', phone: '9015557402', email: 'abe@example.com', source: 'Phone', stage: 'New', createdAt: iso(T) });
  projects.push({ id: 'P-entered', name: 'Entered Fence', client: 'Erin Entered', clientPhone: '9015557403', clientEmail: 'erin@example.com', status: 'approved', jobType: 'residential', pm: 'Pat Miller', createdAt: iso(T) });
  T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  ok(!SMS.length && !MAIL.length, 'no text, no e-mail for an entered customer / job / hand-typed lead', { n: SMS.length, m: MAIL.length });
  ok(!welcomeItems().length && !cardsOf().length, 'and nothing waiting (no welcome item, no approval card)', { w: welcomeItems().length, c: cardsOf().length });

  console.log('3. moving a job to Estimating sends nothing');
  projects.find(p => p.id === 'P-entered').status = 'estimating'; T += 10 * 60e3; await run();
  ok(!SMS.length && !MAIL.length && !welcomeItems().length && !cardsOf().length, 'Estimating → nothing sent, nothing queued', { n: SMS.length, w: welcomeItems().length, c: cardsOf().length });

  console.log('4. the first appointment → ONE welcome (with the appointment, the portal link, the PM named once)');
  T = CT('2026-12-17 11:00');
  addLead('L-1', 'Nora Newman', '9015557301', 'nora@example.com'); addJob('P-1', 'Newman Kitchen', 'L-1');
  addAppt('S-1', { leadId: 'L-1', pid: 'P-1', date: '2026-12-22', time: '10:00', address: '9 Oak St' });
  await run();
  const t1 = (smsTo('9015557301')[0] || {}).Body || '';
  ok(smsTo('9015557301').length === 1 && SMS.length === 1, 'exactly one text, to that customer', { n: SMS.length });
  ok(/^Welcome to GrayCo! Your appointment: .*10:00 AM.* with Pat Miller \(901-555-2003\), your project manager\. Reply C to confirm\. /.test(t1), 'wording: the PM with the number right after the name, "your project manager"', t1);
  ok(firstCount(t1, 'Pat') === 1, 'the PM\'s first name appears only once', firstCount(t1, 'Pat'));
  ok(/https:\/\/portal\.grayco-cs\.com\/#t=/.test(t1) && /Reply STOP to opt out\.$/.test(t1), 'with the portal link; STOP line', t1);
  ok(!cardsOf().length, 'not an approval card (one of the main 5)', cardsOf());
  SAMPLE = t1;
  const n4 = SMS.length;
  addAppt('S-1b', { leadId: 'L-1', pid: 'P-1', date: '2026-12-29', time: '09:00', address: '9 Oak St' }); T += 10 * 60e3; await run();
  setKv('gc_photos', [{ id: 'ph1', jobId: 'P-1', at: iso(T), by: 'Pat Miller' }]); T += 10 * 60e3; await run();
  ok(SMS.length === n4, 'a second appointment / photos on the same job → no second welcome; its one confirmation waits for tomorrow (CUST95: one automatic message a day)', { n: SMS.length - n4, b: SMS.slice(n4).map(x => x.Body.slice(0, 50)) });

  console.log('5. the first photos added to a job with no welcome → ONE welcome');
  T = CT('2026-12-17 12:00');
  addLead('L-3', 'Paula Photo', '9015557501', 'paula@example.com'); addJob('P-3', 'Photo Roof', 'L-3', { status: 'active' });
  T += 10 * 60e3; await run();
  ok(!smsTo('9015557501').length, 'the job alone (active) → nothing', smsTo('9015557501').length);
  setKv('gc_photos', (getKv('gc_photos') || []).concat([{ id: 'ph3', jobId: 'P-3', at: iso(T), by: 'Carl Crew' }])); T += 10 * 60e3; await run();
  ok(smsTo('9015557501').length === 1 && /^Welcome to GrayCo!/.test(smsTo('9015557501')[0].Body) && /portal\.grayco-cs\.com\/#t=/.test(smsTo('9015557501')[0].Body), 'first photos → one welcome with the portal link', smsTo('9015557501').length);
  setKv('gc_photos', (getKv('gc_photos') || []).concat([{ id: 'ph3b', jobId: 'P-3', at: iso(T), by: 'Carl Crew' }])); T += 10 * 60e3; await run();
  ok(smsTo('9015557501').length === 1, 'more photos → no second welcome', smsTo('9015557501').length);

  console.log('6. signing → ONE welcome when none was sent');
  T = CT('2026-12-17 13:00');
  addLead('L-4', 'Sam Signer', '9015557601', 'sam@example.com'); addJob('P-4', 'Signer Siding', 'L-4', { status: 'estimating' });
  T += 10 * 60e3; await run();
  setKv('gc_sign_requests', [{ id: 'sr_P-4_estimate_E4', pid: 'P-4', kind: 'estimate', status: 'signed', signed: { name: 'Sam Signer', at: iso(T) } }]); T += 10 * 60e3; await run();
  ok(smsTo('9015557601').length === 1 && /^Welcome to GrayCo!/.test(smsTo('9015557601')[0].Body), 'estimate signed → one welcome', smsTo('9015557601').length);
  addAppt('S-4', { leadId: 'L-4', pid: 'P-4', date: '2026-12-23', time: '10:00', address: '4 Sign St' }); T += 10 * 60e3; await run();
  ok(smsTo('9015557601').length === 1, 'an appointment after that → no second welcome; its confirmation waits for tomorrow (CUST95)', smsTo('9015557601').map(x => x.Body.slice(0, 50)));

  console.log('7. nothing for the hand-typed lead / entered job all along; quiet hours hold');
  ok(!smsTo('9015557401').length && !smsTo('9015557402').length && !smsTo('9015557403').length, 'the hand-typed lead / added lead / entered job got no text of any kind', SMS.length);
  T = CT('2026-12-17 20:00');
  addLead('L-5', 'Quinn Quiet', '9015557701', 'quinn@example.com'); addJob('P-5', 'Quiet Patio', 'L-5');
  addAppt('S-5', { leadId: 'L-5', pid: 'P-5', date: '2026-12-21', time: '10:00', address: '5 Hush St' }); await run();
  ok(!smsTo('9015557701').length, 'an appointment set at 8 PM → held overnight (quiet hours)', smsTo('9015557701').length);
  T = CT('2026-12-18 07:05'); await run();
  ok(!smsTo('9015557701').length, '7 AM → not yet (customers 9 AM–5 PM)', smsTo('9015557701').length);
  T = CT('2026-12-18 09:00'); { const n = SMS.length; await run(); ok(SMS.length === n + 1, 'CUST95: 9:00 AM with three waiting → ONE goes', SMS.length - n); for (let i = 0; i < 4; i++) { T += 5 * 60e3; await run(); } ok(SMS.length === n + 3, '… the other two one by one, 5 minutes apart', SMS.length - n); }
  ok(smsTo('9015557301').length === 2 && /your appointment is set for/.test(smsTo('9015557301')[1].Body) && smsTo('9015557601').length === 2 && /your appointment is set for/.test(smsTo('9015557601')[1].Body), 'each second appointment got its one confirmation the next morning');
  ok(smsTo('9015557701').length === 1, '9 AM → the one welcome goes', smsTo('9015557701').length);

  console.log('8. PHOTOBID (owner 12/23: "Anytime the lead gets put in as photos or appointment it gets a welcome text auto if not already done"): a Bidding job made by the phone 📷 GrayCo Photos button');
  const FROM = 'GrayCo Photos (phone Home)';
  const photoJob = (id, name, phone, extra) => { projects.push(Object.assign({ id, name: name + ' roof', client: name, clientPhone: phone, address: id.length + '4 ' + name.split(' ')[1] + ' Ln', status: 'bidding', pm: 'Pat Miller', createdFrom: FROM, createdAt: iso(T) }, extra || {})); snap(id, extra && extra._phAt); };
  const snap = (id, at) => setKv('gc_photos', (getKv('gc_photos') || []).concat([{ id: 'ph_' + id, jobId: id, at: at || iso(T), by: 'Carl Crew', shared: false }]));
  const mode = async on => { setKv('gc_automation_pause', { on, at: '2026-12-01T12:00:00Z', by: 'office' }); };
  const many = async n => { for (let i = 0; i < n; i++) { T += 5 * 60e3; await run(); } };
  const bidding = async tag => {
    const d = x => tag === 'on' ? '90155581' + x : '90155582' + x, id = x => 'P' + tag + '-' + x, n0 = SMS.length;
    photoJob(id('ph'), 'Phoebe Phone' + tag, d('01'));                                                                   /* made from photos */
    photoJob(id('again'), 'Nora Newman', '9015557301', { clientEmail: 'nora@example.com' });                             /* welcomed already (section 4) */
    projects.push({ id: id('plain'), name: 'Plain bid', client: 'Plain Bidder', clientPhone: d('02'), address: '5 Plain Rd', status: 'bidding', createdAt: iso(T) }); snap(id('plain'));
    for (let i = 0; i < 40; i++) { const m = T - (4 + i) * 864e5; projects.push({ id: id('old' + i), name: 'Old bid ' + i, client: 'Olden Name' + i, clientPhone: (tag === 'on' ? '90155583' : '90155584') + String(10 + i), address: (100 + i) + ' Older Rd', status: 'bidding', createdFrom: i % 2 ? FROM : undefined, createdAt: iso(m) }); snap(id('old' + i)); }
    photoJob(id('3d'), 'Threeday Late', d('03'), { createdAt: iso(T - 3 * 864e5) });                                     /* made 3 days ago, photos today */
    photoJob(id('gc'), 'Big Builders LLC', d('04'), { jobType: 'commercial', type: 'Commercial' });                       /* a commercial bid */
    photoJob(id('stop'), 'Stan Stopped', d('05'));                                                                       /* texted STOP */
    photoJob(id('nophone'), 'Nophone Ned', '');
    setKv('gc_sms_state', { optout: { [d('05')]: iso(T - 864e5) } });
    save(); P.reset(); await Promise.all([W.tick({}), W.tick({})]);   /* two sweeps at once */
    await many(8);
    return { sent: SMS.slice(n0), ph: smsTo(d('01')), d };
  };
  T = CT('2026-12-21 10:00'); { const x = await bidding('on');
    ok(x.ph.length === 1 && /^Welcome to GrayCo!/.test(x.ph[0].Body) && /portal\.grayco-cs\.com\/#t=/.test(x.ph[0].Body), 'data-entry mode ON: made from photos, still in Bidding → exactly one welcome with the portal link (two sweeps at once, then 8 more)', { n: x.ph.length, seen: store().jobArm.seen });
    ok(x.sent.length === 1, '… and nobody else: welcomed before, an ordinary Bidding job, 40 older Bidding jobs with photos, a photos job made 3 days ago, a commercial bid, a STOP number, no phone → none', x.sent.map(y => [y.To, y.Body.slice(0, 40)]));
    photoJob('Pon-2nd', 'Phoebe Phoneon', x.d('01')); await many(3); ok(smsTo(x.d('01')).length === 1, 'the same customer, a second photos job → no second welcome'); }
  /* the same rule once data-entry mode is off (January on); armed afresh there */
  { await mode(false); GL._D.now = clock; T = CT('2027-02-10 09:00'); await run(); T += 10 * 60e3; const x = await bidding('off');
    ok(x.ph.length === 1 && /^Welcome to GrayCo!/.test(x.ph[0].Body), 'data-entry mode OFF: exactly one welcome', { n: x.ph.length, items: (store().items || []).slice(-3) });
    ok(x.sent.length === 1, '… and nobody else', x.sent.map(y => [y.To, y.Body.slice(0, 40)])); }
  T = CT('2027-02-11 20:00'); photoJob('P-night', 'Nina Night', '9015558501'); await many(2); ok(!smsTo('9015558501').length, 'photos at 8 PM → nothing at night'); T = CT('2027-02-12 09:00'); await many(2); ok(smsTo('9015558501').length === 1, '… one at 9 AM');

  console.log('\nthe welcome text (sample): ' + SAMPLE.replace(/#t=[A-Za-z0-9_-]+/, '#t=<token>'));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
