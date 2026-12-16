/* patch APPRSEND — server tests: node tools/tests/test_APPRSEND.mjs [build-dir]
   Made-up people, jobs and customers; a mocked cloud (Supabase, Google token, Gmail send, Resend) — nothing leaves the machine.
   Owner 12/9: "auto emails … in approvals and … when I hit send it will send the email from PMs or employees email"; then
   "not every auto email … make it easy to create an auto email" (existing automatic e-mails keep going as before).
   · ✉️ Auto e-mails: role gating (admin / office: every job; PM: own jobs; others refused); archive keeps it (never deleted)
   · a rule that fires → a waiting draft on ✅ Approvals (nothing sent), merge fields filled, no backfill, no duplicates,
     sub recipients never get customer names
   · Send → Gmail as the job's PM (token for gmail.send with sub = the PM; MIME From / To / Reply-To / Subject, attachments)
   · Google refuses → office@ via Resend with Reply-To + BCC the PM, and the card says so
   · changing From (role-gated; only active staff mailboxes or office@) → Gmail as that person
   · the send is logged on the job (gc_email_log: approved by, from, to, when, which way)
   · ⏸ data-entry mode: drafts are made, Send is held (nothing sent, item keeps waiting)
   · quiet hours for the auto-send (no click): employees from 6 PM, Owners from 9 PM; the Feb 1 auto-send goes from the PM's Gmail
   · other approvals (not ✉️ Auto e-mails) are untouched: still Resend, their old From */
import { createRequire } from 'module';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test',
  GOOGLE_SA_EMAIL: 'crm-test@sample-project.iam.gserviceaccount.com', GOOGLE_SA_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }), GMAIL_DOMAIN: 'grayco-cs.com' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS; delete process.env.APPRSEND_OFF; delete process.env.AUTO_EMAILS_OFF;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const KV = {}, RESEND = [], GMAIL = [], TOKREQ = [];
let tick = 0, GOOGLE = 'ok';
const DOM = '@grayco-cs.com';
const STAFF = [{ email: 'owner.demo' + DOM, name: 'Demo Owner', role: 'admin', active: true }, { email: 'office.demo' + DOM, name: 'Office Demo', role: 'office', active: true },
  { email: 'pm.demo' + DOM, name: 'Demo PM', role: 'staff', active: true }, { email: 'pm2.demo' + DOM, name: 'Second PM', role: 'staff', active: true },
  { email: 'est.demo' + DOM, name: 'Demo Estimator', role: 'staff', active: true }, { email: 'crew.demo' + DOM, name: 'Crew Demo', role: 'staff', active: true },
  { email: 'gone.demo' + DOM, name: 'Gone Demo', role: 'staff', active: false }];
const res = (status, body, hdr) => ({ ok: status < 400, status, headers: { get: k => (hdr || {})[String(k).toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body), clone() { return this; }, arrayBuffer: async () => new ArrayBuffer(0) });
const b64d = v => Buffer.from(String(v).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { RESEND.push(JSON.parse(o.body)); return res(200, { id: 're_' + RESEND.length }); }
  if (/oauth2\.googleapis\.com\/token/.test(url)) {
    const a = new URLSearchParams(o.body).get('assertion'), claims = JSON.parse(b64d(a.split('.')[1]).toString());
    TOKREQ.push(claims);
    if (GOOGLE === 'denied') return res(401, { error: 'unauthorized_client', error_description: 'Client is unauthorized to retrieve access tokens using this method.' });
    return res(200, { access_token: 'tok:' + claims.sub, expires_in: 3600 });
  }
  if (/gmail\.googleapis\.com\/gmail\/v1\/users\/me\/messages\/send/.test(url)) {
    const tok = String((o.headers || {}).Authorization || '').replace('Bearer tok:', '');
    GMAIL.push({ as: tok, raw: b64d(JSON.parse(o.body).raw).toString('utf8') });
    return res(200, { id: 'g' + GMAIL.length, threadId: 't' + GMAIL.length });
  }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const t = String((o.headers || {}).Authorization || '').replace('Bearer tok-', ''); return t ? res(200, { email: t, id: 'id-' + t }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return res(200, STAFF.filter(x => !e || x.email === decodeURIComponent(e))); }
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

require(FN + '/approval-escalate.js');   /* installs the data-entry guard first, like production */
const portal = require(FN + '/portal.js'), C = portal._core;
const AE = require(FN + '/_lib/autoemail.js'), AS = require(FN + '/_lib/apprsend.js'), PZ = require(FN + '/_lib/pause.js'), AA = require(FN + '/_lib/autoappr.js');
const H = require(FN + '/auto-emails.js');
/* the rules live in a service-only table in production — here an in-memory copy */
const MEM = {};
AE._D.kvGet = async k => (MEM[k] === undefined ? null : JSON.parse(JSON.stringify(MEM[k])));
AE._D.kvCas = async (k, fn) => { const n = fn(MEM[k] === undefined ? null : JSON.parse(JSON.stringify(MEM[k]))); if (n !== undefined) MEM[k] = JSON.parse(JSON.stringify(n)); return { ok: true }; };
AE._D.live = async () => true;
AE._D.data = () => C.crmData(true);
let NOW = Date.parse('2027-01-11T16:00:00Z');   /* Mon Jan 11 2027, 10 AM Central */
AE._D.now = () => NOW; AS._D.now = () => NOW;

const USERS = [{ id: 'u1', name: 'Demo Owner', email: 'owner.demo' + DOM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: 'office.demo' + DOM, role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm.demo' + DOM, role: 'Project Manager', active: true }, { id: 'u5', name: 'Second PM', email: 'pm2.demo' + DOM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: 'est.demo' + DOM, role: 'Estimator', active: true }, { id: 'u6', name: 'Crew Demo', email: 'crew.demo' + DOM, role: 'Field Crew', active: true }];
function seed(){
  for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(MEM)) delete MEM[k];
  RESEND.length = 0; GMAIL.length = 0; TOKREQ.length = 0; GOOGLE = 'ok'; AS._t.reset();
  set('users', USERS);
  set('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Estimating', jobType: 'Roofing', startDate: '2027-01-13', subs: [{ subId: 'V1', name: 'Sample Gutters LLC' }] },
    { id: 'P2', name: 'Other Job', client: 'Lee Example', clientEmail: 'lee@sample-customer.test', address: '2 Sample Ln', pm: 'Second PM', status: 'Estimating', jobType: 'Siding', startDate: '2027-01-13' }]);
  set('vendors', [{ id: 'V1', company: 'Sample Gutters LLC', email: 'gutters@sample-sub.test', isSub: true }]);
  set('gc_automation_pause', { on: false }); PZ.reset();
  set('gc_approval_queue', '[]');
}
const list = () => get('gc_approval_queue') || [];
const call = async (email, body) => { const r = await H.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + email, origin: 'https://crm.test' }, body: JSON.stringify(body) }); return Object.assign({ __s: r.statusCode }, JSON.parse(r.body)); };
const ADM = 'owner.demo' + DOM, OFF = 'office.demo' + DOM, PM = 'pm.demo' + DOM, PM2 = 'pm2.demo' + DOM, EST = 'est.demo' + DOM, CREW = 'crew.demo' + DOM;
const rule = o => Object.assign({ name: 'Two days before start', trigger: { type: 'date', field: 'startDate', dir: 'before', days: 2 }, to: 'customer',
  subject: 'Your project {{job_name}} starts {{start_date}}', body: 'Hi {{customer_first}},\nWe start at {{address}} on {{start_date}}.\n{{pm_name}}', applies: {} }, o || {});

/* 1. making auto e-mails — by role */
seed();
let r = await call(CREW, { op: 'save', rule: rule() });
ok('1. a field employee (not admin / office / PM) cannot make an auto e-mail', r.__s === 403 && !r.ok, r);
r = await call(PM, { op: 'save', rule: rule({ name: 'PM rule' }) });
ok('1b. a PM can — and it only ever applies to the jobs they are PM of (pmOnly)', r.ok && r.rule.pmOnly === PM && r.rule.status === 'active' && r.rule.createdBy.role === 'pm', r);
const pmRule = r.rule.id;
r = await call(OFF, { op: 'save', rule: rule({ to: 'customer', subject: 'Hi {{sub_name}}' }) });
ok('1c. a customer e-mail can never carry sub / supplier fields', !r.ok && /cannot carry sub/.test(r.error), r);
r = await call(PM2, { op: 'pause', id: pmRule });
ok('1d. another PM cannot pause someone else\'s auto e-mail', r.__s === 409 && /Only an admin or the person/.test(r.error), r);
r = await call(ADM, { op: 'archive', id: pmRule });
ok('1e. an admin archives it — it is kept (never deleted) with its history', r.ok && MEM.gc_auto_emails.length === 1 && MEM.gc_auto_emails[0].status === 'archived' && /Archived/.test(MEM.gc_auto_emails[0].history.slice(-1)[0].what), MEM.gc_auto_emails);
r = await call(ADM, { op: 'resume', id: pmRule });
ok('1f. an archived auto e-mail cannot come back on (make a new one)', !r.ok, r);

/* 2. firing → drafts on ✅ Approvals, nothing sent */
NOW = Date.parse('2027-01-10T16:00:00Z');
r = await call(OFF, { op: 'save', rule: rule() });
const rid = r.rule.id;
r = await call(OFF, { op: 'save', rule: rule({ name: 'Sub heads-up', to: 'sub', subject: 'Start {{start_date}} at {{address}}', body: 'Hi {{recipient_name}}, {{customer_name}} job {{job_name}} starts {{start_date}}.' , applies: { jobTypes: ['Roofing'] } }) });
const subRule = r.rule.id;
NOW = Date.parse('2027-01-11T16:00:00Z');
let t = await AE.tick({});
const drafts = list().filter(x => x.kind === 'autoemail');
const d1 = drafts.find(x => x.jobId === 'P1' && x.meta.autoEmail === rid), dSub = drafts.find(x => x.meta.autoEmail === subRule);
ok('2. the rule fires (2 days before the start) → one waiting draft per job / person on ✅ Approvals; NOTHING is sent', t.drafts === 3 && drafts.length === 3 && drafts.every(x => x.status === 'waiting') && RESEND.length === 0 && GMAIL.length === 0, { t, n: drafts.length });
ok('2b. the draft: To the customer, merged subject / body, the job\'s PM step, "Will send from" = the job\'s PM', d1 && d1.to === 'pat@sample-customer.test' && d1.subject === 'Your project Sample Reroof starts January 13, 2027' && /Hi Pat,/.test(d1.text) && /1 Sample Ln/.test(d1.text) && d1.step === 'pm' && d1.sendFrom && d1.sendFrom.email === PM, d1);
ok('2c. a sub draft goes to the sub (job types: Roofing only) and never carries the customer\'s name', dSub && dSub.to === 'gutters@sample-sub.test' && !/Pat/.test(dSub.text) && drafts.filter(x => x.meta.autoEmail === subRule).length === 1, dSub);
t = await AE.tick({});
ok('2d. the next run makes no second draft for the same event', t.drafts === 0 && list().filter(x => x.kind === 'autoemail').length === 3, t);
r = await call(OFF, { op: 'list' });
ok('2e. the list shows how many fired', r.ok && r.rules.find(x => x.id === rid).stats.fired === 2, r.rules && r.rules.map(x => x.stats));
/* no backfill: a rule made AFTER the event day never fires for it */
seed(); NOW = Date.parse('2027-01-14T16:00:00Z');
await call(OFF, { op: 'save', rule: rule({ trigger: { type: 'date', field: 'startDate', dir: 'after', days: 0 } }) });
t = await AE.tick({});
ok('2f. no backfill: an event dated before the auto e-mail was made never fires', t.drafts === 0, t);
/* status trigger: the first run only notes the status; a change fires */
seed(); NOW = Date.parse('2027-01-11T16:00:00Z');
await call(ADM, { op: 'save', rule: rule({ name: 'Job sold', trigger: { type: 'status', status: 'Active' }, subject: 'Welcome aboard', body: 'Hi {{customer_first}}' }) });
await AE.tick({});
const ps = get('projects'); ps[0].status = 'Active'; set('projects', ps);
NOW += 15 * 60e3; t = await AE.tick({});
ok('2g. "status becomes Active" fires once the job changes to Active (not on the first look)', t.drafts === 1 && list()[0].to === 'pat@sample-customer.test', t);

/* a PM's own auto e-mail fires only on their jobs */
seed(); NOW = Date.parse('2027-01-10T16:00:00Z');
await call(PM, { op: 'save', rule: rule({ name: 'Mine' }) });
NOW = Date.parse('2027-01-11T16:00:00Z'); t = await AE.tick({});
ok('2h. a PM\'s auto e-mail fires only for the jobs they are PM of', t.drafts === 1 && list()[0].jobId === 'P1', { t, jobs: list().map(x => x.jobId) });

/* 3. Send → from the PM's own Gmail */
seed(); NOW = Date.parse('2027-01-10T16:00:00Z');
await call(OFF, { op: 'save', rule: rule() });
NOW = Date.parse('2027-01-11T16:00:00Z'); await AE.tick({});
const id1 = list().find(x => x.jobId === 'P1').id;
r = await C.approvalAction({ op: 'approve', id: id1 }, { email: PM, role: 'staff', name: 'Demo PM' });
let it = list().find(x => x.id === id1);
const g = GMAIL[0] || { raw: '' };
ok('3. the PM presses Send → it goes through Gmail AS the PM (token for gmail.send, sub = the PM); Resend is not used', r.status === 200 && r.out.sent && GMAIL.length === 1 && g.as === PM && TOKREQ[0].sub === PM && TOKREQ[0].scope === 'https://www.googleapis.com/auth/gmail.send' && RESEND.length === 0, { r, TOKREQ, RESEND: RESEND.length });
ok('3b. the MIME: From the PM, To the customer, Reply-To the PM, the subject, HTML part', /^From: Demo PM <pm\.demo@grayco-cs\.com>$/m.test(g.raw) && /^To: pat@sample-customer\.test$/m.test(g.raw) && /^Reply-To: pm\.demo@grayco-cs\.com$/m.test(g.raw) && /^Subject: Your project Sample Reroof starts January 13, 2027$/m.test(g.raw) && /Content-Type: text\/html/.test(g.raw), g.raw.slice(0, 900));
ok('3c. the card says how it went (sentAs via gmail, approved by the PM) and the item is sent', it.status === 'sent' && it.sentAs && it.sentAs.via === 'gmail' && it.sentAs.from === PM && it.sentAs.approvedBy === 'Demo PM' && /their Gmail/.test(it.log.slice(-1)[0].what), it.sentAs);
const lg = (get('gc_email_log') || []).find(x => x.apprId === id1);
ok('3d. logged on the job: who approved, from, to, when, which way', lg && lg.pid === 'P1' && lg.approvedBy === 'Demo PM' && lg.from === PM && lg.to[0] === 'pat@sample-customer.test' && lg.via === 'gmail' && !!lg.at, lg);
ok('3e. the auto e-mail counts the send', MEM.gc_auto_emails[0].stats.sent === 1, MEM.gc_auto_emails[0].stats);
/* attachments as MIME parts */
const pdf = Buffer.from('%PDF-1.4 sample'), png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const mm = AS.mime({ to: ['pat@sample-customer.test'], cc: 'lee@sample-customer.test', subject: 'Papers — résumé', html: '<p>Hi</p>', attachments: [{ filename: 'Estimate.pdf', content: pdf.toString('base64') }, { filename: 'photo.png', content: png.toString('base64') }] }, { name: 'Demo PM', email: PM });
ok('3f. attachments go as MIME parts (multipart/mixed, the right types, base64), a non-ASCII subject is encoded', /multipart\/mixed/.test(mm) && /Content-Type: application\/pdf; name="Estimate.pdf"/.test(mm) && mm.indexOf(pdf.toString('base64')) > 0 && /Content-Type: image\/png; name="photo.png"/.test(mm) && /^Cc: lee@sample-customer\.test$/m.test(mm) && /^Subject: =\?UTF-8\?B\?/m.test(mm), mm.slice(0, 600));
GMAIL.length = 0;
const raw0 = globalThis.fetch.__gcRaw || globalThis.fetch;
await AS.withSender({ sender: { name: 'Demo PM', email: PM, person: true } }, () => globalThis.fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ from: 'x <office@grayco-cs.com>', to: ['pat@sample-customer.test'], subject: 'With file', html: '<p>x</p>', attachments: [{ filename: 'Estimate.pdf', content: pdf.toString('base64') }] }) }));
ok('3g. …and the same through the real send path (pause.js → Gmail as the PM, with the PDF)', GMAIL.length === 1 && /filename="Estimate.pdf"/.test(GMAIL[0].raw) && GMAIL[0].as === PM, GMAIL.map(x => x.as));
ok('3h. header injection is cut (no new header from a subject with a line break)', !/^Bcc: evil/m.test(AS.mime({ to: 'a@b.test', subject: 'Hi\r\nBcc: evil@x.test', html: 'x' }, { name: 'A', email: PM })), '');

/* 4. Google refuses → fallback */
seed(); NOW = Date.parse('2027-01-10T16:00:00Z');
await call(OFF, { op: 'save', rule: rule() });
NOW = Date.parse('2027-01-11T16:00:00Z'); await AE.tick({});
GOOGLE = 'denied';
const id2 = list().find(x => x.jobId === 'P1').id;
r = await C.approvalAction({ op: 'approve', id: id2 }, { email: OFF, role: 'office', name: 'Office Demo' });
it = list().find(x => x.id === id2);
const rs = RESEND[0] || {};
ok('4. Google refuses gmail.send → it goes from office@ (Resend) with Reply-To the PM and a BCC to the PM', r.out.sent && GMAIL.length === 0 && /office@grayco-cs\.com/.test(rs.from) && rs.reply_to === PM && (rs.bcc || []).indexOf(PM) >= 0 && rs.to[0] === 'pat@sample-customer.test', rs);
ok('4b. the card shows which way it went and why', it.sentAs.via === 'fallback' && it.sentAs.replyTo === PM && /refused gmail\.send/.test(it.sentAs.why) && it.sentAs.role === 'office', it.sentAs);
GOOGLE = 'ok';

/* 5. changing who it is from */
const id3 = list().find(x => x.jobId === 'P2').id;
r = await call(CREW, { op: 'sendas', id: id3, email: EST });
ok('5. someone who is not admin / office / the job\'s PM cannot change who it is from', r.__s === 403, r);
r = await call(PM2, { op: 'sendas', id: id3, email: 'gone.demo' + DOM });
ok('5b. a deactivated person cannot be picked', r.__s === 400, r);
r = await call(PM2, { op: 'sendas', id: id3, email: 'someone@outside.test' });
ok('5c. an outside address cannot be picked', r.__s === 400, r);
r = await call(OFF, { op: 'sendas_info', id: id3 });
ok('5d. the picker lists office@ and the active staff mailboxes only', r.ok && r.canChange && r.choices[0].email === 'office@grayco-cs.com' && r.choices.some(c => c.email === EST) && !r.choices.some(c => c.email === 'gone.demo' + DOM) && r.sender.email === PM2, r);
r = await call(PM2, { op: 'sendas', id: id3, email: EST });
ok('5e. the job\'s PM picks the estimator → saved on the card and logged', r.ok && r.sender.email === EST && list().find(x => x.id === id3).sendAs.email === EST, r);
GMAIL.length = 0; TOKREQ.length = 0;
r = await C.approvalAction({ op: 'approve', id: id3 }, { email: PM2, role: 'staff', name: 'Second PM' });
ok('5f. Send → Gmail as the estimator now', r.out.sent && GMAIL.length === 1 && GMAIL[0].as === EST && /^From: Demo Estimator <est\.demo@grayco-cs\.com>$/m.test(GMAIL[0].raw), GMAIL.map(x => x.as));

/* 6. data-entry mode */
seed(); NOW = Date.parse('2027-01-10T16:00:00Z');
await call(OFF, { op: 'save', rule: rule() });
set('gc_automation_pause', { on: true, at: '2027-01-02T12:00:00Z' }); PZ.reset();
NOW = Date.parse('2027-01-11T16:00:00Z'); t = await AE.tick({});
ok('6. ⏸ data-entry mode: the drafts are still made (nothing is sent)', t.drafts === 2 && RESEND.length === 0 && GMAIL.length === 0, t);
const id4 = list()[0].id;
r = await C.approvalAction({ op: 'approve', id: id4 }, { email: ADM, role: 'admin', name: 'Demo Owner' });
it = list().find(x => x.id === id4);
ok('6b. …and Send is held: nothing goes (no Gmail, no Resend), the item keeps waiting and says why', !r.out.ok && it.status === 'waiting' && /Data-entry mode/.test(it.lastError) && GMAIL.length === 0 && RESEND.length === 0 && TOKREQ.length === 0, { out: r.out, it: it.status, err: it.lastError });
set('gc_automation_pause', { on: false }); PZ.reset();

/* 7. quiet hours (sends without a click) + the Feb 1 auto-send from the PM's Gmail */
const CT = (y, mo, d, h) => AA.atCentral(y, mo, d, h, 0);
ok('7. quiet hours for a send without a click: an employee sender at 6:30 PM is quiet', await AS.quietNow({ person: true, email: PM }, CT(2027, 2, 3, 18) + 30 * 60e3) === true, '');
ok('7b. …an Owner sender at 6:30 PM is not (Owners until 9 PM), at 9:30 PM is', await AS.quietNow({ person: true, email: ADM }, CT(2027, 2, 3, 18) + 30 * 60e3) === false && await AS.quietNow({ person: true, email: ADM }, CT(2027, 2, 3, 21) + 30 * 60e3) === true, '');
seed(); NOW = CT(2027, 2, 1, 9);
set('projects', get('projects').map(p => Object.assign(p, { startDate: '2027-02-04' })));
await call(OFF, { op: 'save', rule: rule() });
NOW = CT(2027, 2, 2, 10); await AE.tick({});
const aq = list(); aq.forEach(x => { x.createdAt = new Date(CT(2027, 2, 2, 10)).toISOString(); }); set('gc_approval_queue', JSON.stringify(aq));
const realQ = AS._D.quietFor; AS._D.quietFor = async () => true;
let a = await C.autoApproveDue({ now: CT(2027, 2, 3, 11) });
/* STALE (patch APPRINBOX, owner decision 12/13): the 24 h auto-send is for internal items only — a customer auto-e-mail never goes
   by itself (autoappr excluded → 'customer'), so it is neither sent in quiet hours nor after them; a person approves it. */
ok('7c. a customer auto-e-mail is not sent by itself in quiet hours (nothing claimed, nothing sent; excluded: customer)', a.sent === 0 && list().every(x => x.status === 'waiting' && AA.excluded(x, AA.cfgOf(null)) === 'customer') && GMAIL.length === 0, { a, list: list().map(x => [x.id, x.kind, x.status, x.step, x.createdAt, x.adminSince]) });
AS._D.quietFor = realQ;
a = await C.autoApproveDue({ now: CT(2027, 2, 3, 11) });
it = list().find(x => x.jobId === 'P1');
ok('7d. …nor after quiet hours: 24 h with no answer, it still waits for a person (patch APPRINBOX), nothing from the PM\'s Gmail', a.sent === 0 && it.status === 'waiting' && !it.autoApproved && GMAIL.length === 0 && RESEND.length === 0, { a, s: it.sentAs });

/* 8. other approvals are untouched */
seed();
await C.queueApproval({ id: 'D1', kind: 'document', pid: 'P1', jobName: 'Sample Reroof', pm: { name: 'Demo PM', email: PM }, to: 'pat@sample-customer.test', subject: 'Your papers', html: '<p>Here they are.</p>', attachments: [] });
r = await C.approvalAction({ op: 'approve', id: 'D1' }, { email: PM, role: 'staff', name: 'Demo PM' });
ok('8. an existing approval kind still goes the old way (Resend, its old From) — no Gmail', r.out.sent && RESEND.length === 1 && GMAIL.length === 0 && !/pm\.demo/.test(RESEND[0].from) && !list()[0].sentAs, RESEND[0] && RESEND[0].from);
r = await call(PM, { op: 'sendas_info', id: 'D1' });
ok('8b. "send from" cannot be changed on other approval kinds', r.__s === 400, r);

/* 9. the admin's dry check */
seed(); TOKREQ.length = 0;
r = await call(ADM, { op: 'status' });
ok('9. Admin status (dry check): a token for gmail.send only — nothing is sent', r.ok && r.check.ok && /Working/.test(r.check.say) && TOKREQ.length === 1 && GMAIL.length === 0 && RESEND.length === 0, r);
GOOGLE = 'denied'; r = await call(ADM, { op: 'status' });
ok('9b. …not authorized → "Not working" with the setup steps', r.ok && !r.check.ok && /Not working/.test(r.check.say) && r.check.setup.some(x => /gmail\.send/.test(x)), r);
r = await call(PM, { op: 'status' });
ok('9c. only admins see it', r.__s === 403, r);

const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
