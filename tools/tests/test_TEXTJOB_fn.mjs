// test_TEXTJOB_fn.mjs [worktree] — owner 12/23: "if I type in a new lead or appointment in my Grayco text … it should read that as making the
// job on our system and that should send that auto welcome text with portal", and "we can also text notes, a photo, screenshot or link …
// that puts that information into the job's notes". From the text that reaches the GrayCo number to the job, the notes, the photos and
// the ONE welcome. Everything mocked; made-up people, addresses and numbers only.   Usage: node tools/tests/test_TEXTJOB_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', TEXTIN_INLINE: '1' });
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
    if (u.pathname.startsWith('/storage/v1/object/')) return J(200, {});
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
  if (u.host === 'api.twilio.com' && m === 'GET') return { ok: true, status: 200, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => Buffer.from('img ' + u.pathname), json: async () => ({}), text: async () => '' };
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
const MC = require(path.join(SRC, 'missed-call.js')), SL = require(path.join(SRC, '_lib/stafflead.js')), TI = require(path.join(SRC, '_lib/textin.js'));
SL._D.now = clock; TI._D.now = clock; try { require(path.join(SRC, '_lib/textjob.js'))._D.now = clock; } catch (e) {}

W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock); P._clock.now = clock; GL._D.now = clock;
const CT = ms => { /* a Central wall-clock moment: 'YYYY-MM-DD HH:MM' (winter: UTC-6) */ const [d, hm] = ms.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
W._D.contactOff = async () => ({ text: false, email: false });

const EM = { pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', off: 'olive@grayco-cs.com' };
const USERS = [
  { id: 'u-adm', name: 'Owen Admin', email: 'owner@grayco-cs.com', role: 'Admin', phone: '9015550111', active: true },
  { id: 'u-ap2', name: 'Paul Second', email: 'paul@grayco-cs.com', role: 'Project Manager', phone: '9015552009', active: true },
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


const ADM = '9015550111', PAT = '9015552003', PAUL = '9015552009', OFF = '9015552004', SUB = '9015550133';
let n = 0;
const text = (from, words, files, extra) => { const p = { From: '+1' + from, To: '+19015550000', Body: words || '', MessageSid: 'SMJ' + (++n), NumMedia: String((files || []).length) };
  (files || []).forEach((f, i) => { p['MediaUrl' + i] = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM' + n + '/Media/ME' + f; p['MediaContentType' + i] = 'image/jpeg'; }); return MC._test.inboundSms(Object.assign(p, extra || {})); };
const jobs = () => getKv('projects') || [], jobOf = ph => jobs().filter(p => String(p.clientPhone || '').replace(/\D/g, '').endsWith(ph));
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub), notes = () => getKv('gc_text_notes') || [], photos = () => getKv('gc_photos') || [], sched = () => getKv('schedule') || [];
const said = ph => (smsTo(ph).slice(-1)[0] || {}).Body || '';
const tick = async mins => { T += (mins || 0) * 60e3; P.reset(); return W.tick({}); };
const portalText = b => /portal\.grayco-cs\.com\/#t=/.test(b || '');
async function world(day, paused){
  KV.clear(); SMS.length = 0; MAIL.length = 0; PORTAL.length = 0; T = CT(day + ' 09:30');
  setKv('users', USERS); if (paused !== false) pauseOn(); else setKv('gc_automation_pause', { on: false });
  setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []); setKv('gc_sign_requests', []); setKv('gc_text_notes', []); setKv('gc_office_tasks', []);
  setKv('subs', [{ id: 's1', name: 'Rex Roofing', phone: SUB }]);
  setKv('customers', [{ id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', created: '2026-05-01' }]);
  setKv('projects', [{ id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', address: '12 Birch Ln, Memphis, TN', autoPO: 'Z4100', status: 'active', pm: 'Pat Miller', createdAt: OLD },
    { id: 'P1', name: 'Hill Kitchen', client: 'Ann Hill', autoPO: 'Z4101', address: '77 Maple Dr, Memphis, TN', status: 'In Progress', pm: 'Pat Miller', createdAt: OLD }, { id: 'P2', name: 'Hill Bath', client: 'Bo Hill', autoPO: 'Z4102', address: '77 Maple Dr Unit B, Memphis, TN', status: 'In Progress', pm: 'Pat Miller', createdAt: OLD }]);
  setKv('leads', [{ id: 'L-open', name: 'Vera Vance — deck', contactName: 'Vera Vance', phone: '9015557555', address: '31 Cedar Cove, Memphis, TN', source: 'Phone', stage: 'New', createdAt: OLD }]);
  setKv('schedule', []);
  await tick(0); await tick(10);   /* the arming runs */
  SMS.length = 0; MAIL.length = 0;
}

(async () => {
  for (const paused of [true, false]) {
    console.log('\n1. an admin texts a new lead' + (paused ? ' (data-entry mode, as today)' : ' (data-entry mode off, from Jan 1)'));
    await world('2026-12-22', paused);
    const ph = '9015550177';
    let r = await text(ADM, 'New lead Casey Ford 901-555-0177 455 Oak St Memphis TN roof leak over the kitchen');
    const j = jobOf(ph)[0], L1 = inbox().find(x => /0177/.test((x.contact || {}).phone || ''));
    ok(!!L1 && inbox().length === 1, 'one lead in the Lead Inbox', inbox().length);
    ok(!!j && jobOf(ph).length === 1 && jobs().length === 4, 'one job made on the server, nothing else touched', { n: jobs().length, r });
    ok(j && j.client === 'Casey Ford' && /455 Oak St/.test(j.address) && /^[A-Z]\d{4}$/.test(j.autoPO) && String(j.status).toLowerCase() === 'bidding' && L1 && j.leadId === 'LEADIN-' + String(L1.id).replace(/^LI-/, ''), 'client, address, its own PO, Bidding, linked to the lead (the page links it, never makes a second)', j);
    ok(j && /roof leak over the kitchen/.test(j.notes) && /Owen Admin/.test(j.notes) && /12\/22/.test(j.notes), 'what was said is in the job notes, with who and when', j && j.notes);
    ok(j && new RegExp(j.autoPO).test(said(ADM)) && /Lead added — Casey Ford/.test(said(ADM)) && said(ADM).length < 160, 'one short answer with the PO', said(ADM));
    await text(ADM, 'New lead Casey Ford 901-555-0177 455 Oak St Memphis TN roof leak over the kitchen', [], { MessageSid: 'SMJ' + n });
    ok(jobOf(ph).length === 1 && inbox().length === 1, 'the same text delivered twice: still one');
    await tick(4); ok(!smsTo(ph).length, 'nothing in the first minutes (an appointment text may still follow)');
    await tick(10); await tick(10);
    ok(smsTo(ph).length === 1 && portalText(smsTo(ph)[0].Body), 'the customer gets the ONE welcome with the portal link', smsTo(ph).map(x => x.Body));
    await text(OFF, 'new lead Casey Ford 901-555-0177 also wants the porch looked at'); for (let i = 0; i < 6; i++) await tick(10); T = CT('2026-12-23 10:00'); await tick(10);
    ok(jobOf(ph).length === 1 && smsTo(ph).length === 1, 'texted in again by the office: no second job, no second welcome', { j: jobOf(ph).length, s: smsTo(ph).length });
    ok(notes().some(x => x.pid === j.id && /porch/.test(x.text) && x.by === 'Olive Office') , '… and the new words are in that job\'s notes, with who', notes());

    console.log('2. a new appointment by text');
    T = CT('2026-12-23 11:00'); const ph2 = '9015550188'; SMS.length = 0;
    r = await text(PAT, 'new appointment Dana Reed 901-555-0188 900 Elm St Mon 10');
    const j2 = jobOf(ph2)[0], a = sched().find(x => j2 && x.pid === j2.id);
    ok(!!j2 && j2.pm === 'Pat Miller', 'the job is made, with the PM who texted it', j2);
    ok(a && a.date === '2026-12-28' && a.time === '10:00' && a.internal !== true && a.scope !== 'personal' && a.assigneeEmail === EM.pat, 'the appointment is on the job\'s schedule (Mon 12/28, 10 AM assumed), for the person who texted it', sched());
    ok(/10:00 AM/.test(said(PAT)) && new RegExp((j2 || {}).autoPO || 'zz').test(said(PAT)), 'the answer says the time and the PO', said(PAT));
    for (let i = 0; i < 5; i++) await tick(10);
    ok(smsTo(ph2).length === 1 && portalText(smsTo(ph2)[0].Body) && /12\/28|Dec(ember)? 28|Mon/.test(smsTo(ph2)[0].Body), 'one message: the welcome, the portal link and the appointment', smsTo(ph2).map(x => x.Body));
    const ta = (getKv('gc_text_appts') || []).slice(-1)[0]; ok(a && ta && a.textId === ta.id, 'the sender\'s own computer does not add it a second time (textId)', { a: a && a.textId, ta: ta && ta.id });

    console.log('3. the lead first, the appointment in the next text');
    const ph3 = '9015550199'; T = CT('2026-12-23 13:00');
    await text(ADM, 'add lead Lou Park 901-555-0199 fence'); T += 3 * 60e3; await text(ADM, 'appointment Tue 2'); for (let i = 0; i < 5; i++) await tick(10);
    const j3 = jobOf(ph3)[0], a3 = sched().find(x => j3 && x.pid === j3.id);
    ok(a3 && a3.date === '2026-12-29' && a3.time === '14:00' && jobOf(ph3).length === 1, '"appointment Tue 2" goes on that same job, 2 PM', a3);
    ok(smsTo(ph3).length === 1 && portalText(smsTo(ph3)[0].Body), 'still one message', smsTo(ph3).map(x => x.Body));

    console.log('4. texted at night');
    const ph4 = '9015550166'; T = CT('2026-12-23 18:40'); await text(ADM, 'new lead Nia Night 901-555-0166 gutters'); for (let i = 0; i < 80; i++) await tick(10);
    ok(jobOf(ph4).length === 1 && !smsTo(ph4).length, 'the job is there at once; no text to the customer all night, none at 7 AM', { t: new Date(T).toISOString(), s: smsTo(ph4).length });
    T = CT('2026-12-24 09:10'); await tick(10); await tick(10); ok(smsTo(ph4).length === 1, 'the welcome goes after 9 AM', smsTo(ph4).length);
  }

  console.log('\n5. notes, photos, screenshots and links');
  await world('2026-12-22'); const ph = '9015550177';
  await text(ADM, 'New lead Casey Ford 901-555-0177 455 Oak St Memphis TN roof leak'); const j = jobOf(ph)[0] || {};
  T += 4 * 60e3; await text(ADM, '', ['a', 'b']);
  ok(photos().filter(x => x.jobId === j.id && x.by === 'Owen Admin' && x.at && x.shared === false).length === 2, 'two photos right after the lead, no words: on that job, with who and when, staff only', photos());
  ok(/Oak|Casey|Z?\d{4}/.test(said(ADM)) && !/Which PO/.test(said(ADM)), 'the answer says where they went', said(ADM));
  T += 3 * 3600e3; let k = smsTo(ADM).length;
  await text(ADM, '455 oak st gate code is 4415, dog in the yard');
  ok(notes().some(x => x.pid === j.id && /gate code is 4415/.test(x.text) && x.by === 'Owen Admin' && x.at), 'a note with the address: in that job\'s notes', notes());
  ok(smsTo(ADM).length === k + 1 && !/Which/.test(said(ADM)), 'one short answer, no question', said(ADM));
  await text(ADM, 'Casey Ford https://photos.example.com/share/AbC-12345?k=77 inspiration pictures');
  ok(notes().some(x => x.pid === j.id && x.text.includes('https://photos.example.com/share/AbC-12345?k=77')), 'a link with the customer\'s name: whole link in the notes', notes().slice(-1));
  await text(PAT, 'screenshot of the color for 77 Maple Dr Unit B', ['c']);
  await text(PAT, 'Hill Kitchen customer picked the white quartz');
  ok(notes().some(x => x.pid === 'P1' && /white quartz/.test(x.text) && x.by === 'Pat Miller'), 'a note with the job name', notes().slice(-2));
  await text(OFF, 'Z4101 cabinets arrive Friday'); ok(notes().some(x => x.pid === 'P1' && /cabinets arrive/.test(x.text)), 'the office: a note by PO', said(OFF));
  await text(ADM, '455 Oak St', ['d']); ok(photos().some(x => x.jobId === j.id && x.at > '2026-12-22T18' ), 'a photo with only the address: on that job', photos().length);

  console.log('6. not clear which job: one short question');
  await world('2026-12-22'); await text(ADM, '77 Maple Dr the tile is in the garage');
  ok(smsTo(ADM).length === 1 && /Z4101/.test(said(ADM)) && /Z4102/.test(said(ADM)) && /\?/.test(said(ADM)) && said(ADM).length <= 160 && !notes().length, 'names both jobs, asks once, files nothing yet', said(ADM));
  await text(ADM, 'and the grout is gray'); ok(smsTo(ADM).length === 1, 'more words: not asked again', smsTo(ADM).length);
  await text(ADM, 'Z4102'); ok(notes().some(x => x.pid === 'P2' && /tile is in the garage/.test(x.text) && /grout is gray/.test(x.text)), 'the answer files them on that job', notes());
  await text(ADM, 'New lead Quinn Ray 901-555-0122 5 Fir St deck'); T += 60e3; await text(ADM, 'photo for 99 Unknown St', ['z']);
  ok(!photos().length && /Which/.test(said(ADM)), 'an address the CRM does not know is asked about, never put on the last lead', { p: photos(), s: said(ADM) });

  console.log('7. a lead with no job yet');
  await world('2026-12-22'); await text(ADM, '31 Cedar Cove wants composite, not wood'); await text(ADM, 'Vera Vance deck sketch', ['s']);
  ok(notes().some(x => x.leadId === 'L-open' && /composite/.test(x.text) && x.by === 'Owen Admin'), 'the words are in the lead\'s notes', notes());
  ok(notes().some(x => x.leadId === 'L-open' && (x.files || []).some(f => f.ref && /photo/i.test(f.name))), 'the photo is kept with the lead and can be opened', notes());
  ok(jobs().length === 3 && !SMS.some(x => String(x.To).endsWith('9015557555')), 'no job made from a note, nothing to the customer');

  console.log('7b. a customer is waiting for this phone\'s answer: a private note never goes to them, an answer still does');
  await world('2026-12-22', false);
  const RW = () => setKv('gc_sms_alerts_state', Object.assign({}, getKv('gc_sms_alerts_state') || {}, { reply: { [ADM]: { to: '9015557555', leadId: 'L-open', at: iso(T) } } }));
  RW(); T += 60e3; await text(ADM, '77 Maple Dr Unit B he is slow to pay, get a deposit'); await text(ADM, 'Hill Bath gate code 4415');
  ok(!smsTo('9015557555').length && notes().some(x => x.pid === 'P2' && /gate code/.test(x.text)), 'words that start with a job go to its notes, never to the customer', { c: smsTo('9015557555').map(x => x.Body), n: notes() });
  await text(ADM, 'We will meet you at 77 Maple Dr at 3'); 
  ok(smsTo('9015557555').length + ((getKv('gc_cust_quiet') || {}).held || []).length > 0 && !notes().some(x => /We will meet/.test(x.text)), 'an answer to the customer is still the answer', { c: smsTo('9015557555').map(x => x.Body), s: said(ADM) });
  console.log('8. who never gets a welcome or a second job');
  await world('2026-12-22');
  await text(ADM, 'new lead Ellen Oldham 901-555-7100 wants gutters too'); await text(ADM, 'new lead Bill Best 901-555-0144 general contractor, commercial bid for 3 buildings');
  for (let i = 0; i < 8; i++) await tick(10);
  ok(jobOf('9015557100').length === 1 && notes().some(x => x.pid === 'P-old' && /gutters/.test(x.text)), 'an existing customer: a note on their job, no second job', { j: jobs().map(p => p.name), n: notes() });
  ok(!smsTo('9015557100').length, 'an existing customer: no welcome');
  ok(!smsTo('9015550144').length && !MAIL.some(m => /0144/.test(JSON.stringify(m))), 'a general contractor / commercial bid: no text');
  await text(SUB, 'new lead Max Lowe 901-555-0155 deck'); await text('9015550999', 'new lead Max Lowe 901-555-0155 deck'); for (let i = 0; i < 4; i++) await tick(10);
  ok(!jobOf('9015550155').length && !smsTo('9015550155').length, 'a sub or an unknown number cannot make a job or a welcome');
  await text(PAUL, '77 Maple Dr Unit A left side'); await text(PAUL, 'Hill Kitchen customer is upset'); ok(!notes().some(x => x.pid === 'P1' && x.by === 'Paul Second'), 'a PM cannot add to another PM\'s job by text', { s: said(PAUL) });

  console.log('8b. the other ways people say it');
  await world('2026-12-22'); let i = 0;
  for (const [w, appt] of [['new job Ivy One 901-555-0131 12 Pine St deck', ''], ['estimate Ivy Two 901-555-0132 14 Pine St Mon 2pm', '14:00'], ['Schedule an appointment with Ivy Three 901-555-0133x', null], ['book appointment Ivy Four 901-555-0134 16 Pine St Mon 9', '09:00'], ['site visit Ivy Five 901-555-0135 18 Pine St tomorrow 1pm', '13:00']]) {
    i++; if (appt === null) continue; await text(ADM, w); const ph = '901555013' + i, j = jobOf(ph)[0], a = j && sched().find(x => x.pid === j.id);
    ok(!!j && jobOf(ph).length === 1 && /^Ivy/.test(j.client) && (appt ? a && a.time === appt : !a), '"' + w.replace(/901-\S+/, '<phone>') + '"', { r: said(ADM), j: j && j.client, a: a && a.time });
  }
  console.log('9. saves at the same moment, and a big list kept in pieces');
  await world('2026-12-22'); await Promise.all([text(ADM, 'new lead Ann One 901-555-0121 deck'), text(OFF, 'new lead Ben Two 901-555-0124 fence'), text(PAT, 'new lead Cal Three 901-555-0125 roof')]);
  ok(['0121', '0124', '0125'].every(x => jobOf('901555' + x).length === 1) && jobs().length === 6, 'three people at once: three jobs, none lost', jobs().map(p => p.name));
  await world('2026-12-22'); const all = jobs(); KV.delete('projects'); setKv('projects__chunk0', all.slice(0, 2)); setKv('projects__chunk1', all.slice(2)); const SIG = require(path.join(SRC, '_lib/kvpieces.js')).sig; setKv('projects__manifest', { chunked: true, count: 2, total: 3, at: 'x', gen: 'g', sig: [all.slice(0, 2), all.slice(2)].map(SIG) }); setKv('gc_epoch', { epoch: 'E9' });
  await text(ADM, 'new lead Deb Four 901-555-0126 deck');
  const c1 = getKv('projects__chunk1'), man = getKv('projects__manifest');
  ok(!KV.has('projects') && c1.length === 2 && /Deb Four/.test(c1[1].client) && man.total === 4 && man.count === 2 && JSON.stringify(man.sig) === JSON.stringify([getKv('projects__chunk0'), c1].map(SIG)), 'the job goes in the last piece and the pieces still read as one complete set', { man, n: c1.length });

  /* what test_TEXTNOTES.mjs shows on a computer and a phone: the stored result of real texts, as the server left it */
  if (process.env.TJ_OUT) {
    await world('2026-12-22');
    await text(ADM, 'New lead Casey Ford 901-555-0177 455 Oak St Memphis TN roof leak over the kitchen, two layers of shingles'); T += 60e3;
    await text(ADM, '', ['p1']); T += 60e3; await text(ADM, 'appointment Mon 10'); T += 3600e3;
    await text(ADM, '455 Oak St wants the tan color https://photos.example.com/share/AbC-12345?k=77'); await text(ADM, '31 Cedar Cove sketch from the customer', ['p2']);
    const o = {}; ['projects', 'schedule', 'gc_text_notes', 'gc_photos', 'gc_text_appts', 'gc_lead_inbox', 'gc_job_messages'].forEach(k => { o[k] = getKv(k) || []; });
    (await import('fs')).writeFileSync(process.env.TJ_OUT, JSON.stringify(o));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
