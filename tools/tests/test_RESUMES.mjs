// test_RESUMES.mjs <build-dir> [--shots <dir>] [--no-ui] — patch RESUMES (owner: "when i get resumes in my email i need those to go in my
// crm too automatically in hiring"). Offline only: made-up people, made-up mail, in-memory stores; nothing is sent anywhere.
//   A. the 15-minute mailbox sync's row check: job-board application notices, "résumé" subjects, files with résumé words → queued once;
//      our own job search, job alerts, the boards' billing, internal mail, spam → never
//   B. the whole message: sure (board notice with a name; a résumé attached + a résumé subject) / maybe / no — name, e-mail, phone,
//      position only on an exact match, source
//   C. the background half: the résumé stored in the CRM's file store, the application on the careers list ('new' / 'maybe'),
//      never twice (the same Message-ID in two mailboxes; the same e-mail / phone already on the board → 'duplicate', archived),
//      one 🔔 For you notice per application to the routed people (the office) — no e-mail / text to anyone, nothing to the applicant
//   D. Maybe list: Add → 'new', Not a resume → archived (kept); website-intake's doors (admin / office only)
//   E. wiring: mail-all's sync queues, hands off to the background; the route table has hiring_resume → the office
//   F. index.html: the patch is there once, idempotent; in the CRM (Chromium): the e-mailed candidate lands on the Hiring board at Applied
//      with source, résumé reference, "📄 from e-mail" + link; a duplicate is not added; Admin → Hiring shows "📄 Maybe résumés — review"
//      (Add / Not a resume) — no pop-up dialogs, no navy
import path from 'path'; import fs from 'fs'; import os from 'os'; import zlib from 'zlib'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const argv = process.argv.slice(3), SHOTS = argv.indexOf('--shots') >= 0 ? argv[argv.indexOf('--shots') + 1] : '', NOUI = argv.indexOf('--no-ui') >= 0;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FNS = path.join(BUILD, 'netlify/functions');
/* nothing may leave this process */
const OUT = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { OUT.push(String(url)); throw new Error('offline test: no network (' + String(url).slice(0, 60) + ')'); };
['RESEND_API_KEY', 'TWILIO_ACCOUNT_SID', 'OWNER_EMAILS', 'RESUME_MAIL_OFF'].forEach(k => delete process.env[k]);

/* a real one-page text PDF */
function textPdf(lines){
  const content = 'BT /F1 12 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = Buffer.from('%PDF-1.4\n'); const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); const n = i + 1; out = Buffer.concat([out, o === null ? Buffer.concat([Buffer.from(n + ' 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n'), z, Buffer.from('\nendstream\nendobj\n')]) : Buffer.from(n + ' 0 obj\n' + o + '\nendobj\n')]); });
  const x = out.length, xr = 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.concat([out, Buffer.from(xr + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF')]);
}
const RESUME = (name, email, phone) => textPdf([name, email + ' | ' + phone, 'Summary', 'Hard-working carpenter with 6 years of framing.', 'Work Experience', 'Demo Framing Co 2019-2025', 'Education', 'Demo High School diploma', 'Skills', 'Framing, trim, OSHA 10', 'References available']);
const INVOICE = textPdf(['Demo Lumber Supply', 'Invoice 4411', 'Amount due $1,200.00']);
const now = new Date().toISOString(), old = new Date(Date.now() - 40 * 864e5).toISOString();
const RM = require(path.join(FNS, '_lib/resumemail.js'));

console.log('A. the row check (every synced mailbox)');
{
  const B = 'owner@grayco-cs.com';
  const rows = [
    { id: 'r1', dir: 'in', from: 'noreply@indeed.com', subject: 'New application: Laborer - Jane Sample', at: now, labels: ['INBOX'] },
    { id: 'r2', dir: 'in', from: 'alerts@indeed.com', subject: 'Indeed Application: Site Superintendent', at: now },
    { id: 'r3', dir: 'in', from: 'jobs@ziprecruiter.com', subject: '25 new jobs for you near Demo City', at: now },
    { id: 'r4', dir: 'in', from: 'billing@indeed.com', subject: 'Your Indeed invoice is ready', at: now },
    { id: 'r5', dir: 'in', from: 'pat.demo@example.test', subject: 'Resume - Carpenter position', at: now, att: true },
    { id: 'r6', dir: 'in', from: 'pm@grayco-cs.com', subject: 'resume of the meeting notes', at: now },
    { id: 'r7', dir: 'in', from: 'pm@grayco-cs.com', subject: 'Fwd: Resume', at: now, att: true },
    { id: 'r8', dir: 'in', from: 'lee.demo@example.test', subject: 'Hello', snippet: 'Attached is my CV for any opening', at: now, att: true },
    { id: 'r9', dir: 'in', from: 'lee.demo@example.test', subject: 'Resume', at: now, labels: ['SPAM'] },
    { id: 'r10', dir: 'out', from: B, subject: 'Resume for you', at: now },
    { id: 'r11', dir: 'in', from: 'sam@example.test', subject: 'Application for Estimator', at: old },
    { id: 'r12', dir: 'in', from: 'notification@facebookmail.com', subject: 'New job application for Roofer', at: now },
    { id: 'r13', dir: 'in', from: 'sales@demolumber.test', subject: 'Invoice 4411', at: now, att: true }
  ];
  const want = { r1: true, r2: false, r3: false, r4: false, r5: true, r6: false, r7: true, r8: true, r9: false, r10: false, r11: true, r12: true, r13: false };
  const got = {}; rows.forEach(r => { got[r.id] = RM.rowLooks(r); });
  ok(JSON.stringify(got) === JSON.stringify(want), 'board notices, résumé subjects, files with résumé words — not our own job search, alerts, billing, internal, spam, sent, invoices', got);
  ok(!RM.rowLooks({ id: 'v1', dir: 'in', from: 'pm@demogc.test', subject: 'Resume work on Monday at Harbor Point', at: now }) && RM.rowLooks({ id: 'v2', dir: 'in', from: 'kim@example.test', subject: 'My resume', at: now }), '"resume" the verb ("Resume work on Monday") is not a résumé; "My resume" is');
  const KV = {}; const C = { kvListRead: async k => ({ list: (KV[k] || []).slice() }), kvListUpdate: async (k, f) => { const r = f((KV[k] || []).slice()); if (r) KV[k] = r.list; return { ok: true }; } };
  const n1 = await RM.queue(B, rows, { core: C }), n2 = await RM.queue(B, rows, { core: C });
  ok(n1 === 5 && n2 === 0 && !KV[RM.QKEY].some(q => q.id === 'r11'), 'queued once each (5); mail older than 2 weeks (the first 30-day look) is left alone', { n1, n2, q: (KV[RM.QKEY] || []).map(q => q.id) });
  process.env.RESUME_MAIL_OFF = '1'; ok(await RM.queue('x@grayco-cs.com', rows, { core: C }) === 0, 'RESUME_MAIL_OFF=1 switches it off'); delete process.env.RESUME_MAIL_OFF;
}

console.log('B. the whole message → sure / maybe / no');
const POS = RM.POSITIONS_BASE.concat(['Water Mitigation Tech']);
const mail = (o) => Object.assign({ from: { email: '', name: '' }, subject: '', text: '', html: '', files: [], headers: {}, messageId: '<' + Math.random().toString(36).slice(2) + '@demo.test>', date: now }, o);
const pdfFile = (name, buf) => ({ name, type: 'application/pdf', size: buf.length, buf });
const MAILS = {
  indeed: mail({ from: { email: 'noreply@indeed.com', name: 'Indeed' }, subject: 'New application: Laborer - Jane Sample', headers: { 'reply-to': 'jane-sample-x1@indeedemail.com' }, text: 'Jane Sample applied to your Laborer job.', files: [pdfFile('Jane_Sample_Resume.pdf', RESUME('Jane Sample', 'jane.sample@example.test', '(555) 010-2233'))] }),
  zip: mail({ from: { email: 'candidates@ziprecruiter.com', name: 'ZipRecruiter' }, subject: 'Sam Example applied to your Roofing Helper job', text: 'Sam Example is interested. Phone: 555-010-4455' }),
  direct: mail({ from: { email: 'pat.demo@example.test', name: 'Pat Demo' }, subject: 'Resume for Carpenter position', text: 'Hello, please see my resume attached. Pat', files: [pdfFile('resume.pdf', RESUME('Pat Demo', 'pat.demo@example.test', '555-010-7788'))] }),
  vague: mail({ from: { email: 'lee.demo@example.test', name: 'Lee Demo' }, subject: 'Hello', text: 'Attached is my CV for any opening', files: [pdfFile('document.pdf', RESUME('Lee Demo', 'lee.demo@example.test', '555-010-9900'))] }),
  nofile: mail({ from: { email: 'sam.c@example.test', name: 'Sam Carter' }, subject: 'Application for Estimator', text: 'I would like to apply. Call me at 555 010 1212.' }),
  invoice: mail({ from: { email: 'sales@demolumber.test', name: 'Demo Lumber' }, subject: 'Resume work on order 4411', files: [pdfFile('Invoice_4411.pdf', INVOICE)] }),
  fwd: mail({ from: { email: 'pm@grayco-cs.com', name: 'A PM' }, subject: 'Fwd: Resume', text: '---------- Forwarded message ---------\nFrom: Chris Demo <chris.demo@example.test>\nSubject: Resume\n\nMy resume is attached.', files: [pdfFile('Chris_Demo_Resume.pdf', RESUME('Chris Demo', 'chris.demo@example.test', '555-010-3434'))] }),
  fb: mail({ from: { email: 'notification@facebookmail.com', name: 'Facebook' }, subject: 'New job application for Roofer', text: 'Someone applied on Facebook.' }),
  seeker: mail({ from: { email: 'alerts@indeed.com', name: 'Indeed' }, subject: 'Indeed Application: Site Superintendent', text: 'Your application has been submitted.' })
};
const J = {}; Object.keys(MAILS).forEach(k => { J[k] = RM.judge(MAILS[k], { positions: POS }); });
ok(J.indeed.verdict === 'sure' && J.indeed.source === 'Indeed' && J.indeed.name === 'Jane Sample' && J.indeed.position === 'Laborer' && J.indeed.email === 'jane-sample-x1@indeedemail.com' && J.indeed.phone === '(555) 010-2233' && J.indeed.file && J.indeed.file.name === 'Jane_Sample_Resume.pdf',
  'Indeed notice: sure — name, position (exact), the reply-to address, the phone from the résumé, the résumé file', Object.assign({}, J.indeed, { file: J.indeed.file && J.indeed.file.name }));
ok(J.zip.verdict === 'sure' && J.zip.source === 'ZipRecruiter' && J.zip.name === 'Sam Example' && J.zip.position === '' && J.zip.phone === '(555) 010-4455', 'ZipRecruiter "applied to your Roofing Helper job": sure; "Roofing Helper" is not a GrayCo position → blank', Object.assign({}, J.zip, { file: null }));
ok(J.direct.verdict === 'sure' && J.direct.source === 'E-mail' && J.direct.name === 'Pat Demo' && J.direct.email === 'pat.demo@example.test' && J.direct.position === 'Carpenter' && J.direct.phone === '(555) 010-7788', 'a person e-mails "Resume for Carpenter position" + résumé: sure, position Carpenter', Object.assign({}, J.direct, { file: J.direct.file && J.direct.file.name }));
ok(J.vague.verdict === 'maybe' && J.vague.file, 'subject "Hello" + a file that reads like a résumé → maybe (review), file kept', J.vague.why);
ok(J.nofile.verdict === 'maybe' && J.nofile.position === 'Estimator' && !J.nofile.file, '"Application for Estimator" with no file → maybe', J.nofile.why);
ok(J.invoice.verdict === 'no', 'an invoice PDF ("Resume work on order…") → no', J.invoice.why);
ok(J.fwd.verdict === 'sure' && J.fwd.name === 'Chris Demo' && J.fwd.email === 'chris.demo@example.test', 'a GrayCo person forwards a résumé: judged by the original sender', Object.assign({}, J.fwd, { file: null }));
ok(J.fb.verdict === 'maybe' && J.fb.source === 'Facebook' && J.fb.position === 'Roofer', 'Facebook notice with no name → maybe (position Roofer)', Object.assign({}, J.fb, { file: null }));
ok(J.seeker.verdict === 'no', 'our own job search ("Indeed Application: …", "your application has been submitted") → no');
ok(RM.isPersonName('Jane Sample') && !RM.isPersonName('Indeed Team') && !RM.isPersonName('Laborer') && !RM.isPersonName('jane@x.com'), 'a person\'s name, not a sender name / position / address');

console.log('C. the background half');
const KV = {}, STORED = [], POSTS = [];
let APPS = [];
const C = { kvListRead: async k => ({ list: JSON.parse(JSON.stringify(KV[k] || [])) }), kvListUpdate: async (k, f) => { const r = f(JSON.parse(JSON.stringify(KV[k] || []))); if (r) KV[k] = r.list; if (k === 'gc_job_messages' && r) POSTS.splice(0, POSTS.length, ...r.list); return { ok: true }; } };
const STORE = { get: async () => JSON.parse(JSON.stringify(APPS)), cas: async fn => { const v = fn(JSON.parse(JSON.stringify(APPS))); if (v !== undefined) APPS = v; return { ok: true }; } };
const BYID = { m1: MAILS.indeed, m2: MAILS.direct, m3: MAILS.vague, m4: MAILS.invoice, m5: Object.assign({}, MAILS.indeed), m6: mail({ from: { email: 'dana.demo@example.test', name: 'Dana Demo' }, subject: 'Resume for Laborer', files: [pdfFile('Dana_Demo_Resume.pdf', RESUME('Dana Demo', 'dana.demo@example.test', '555-010-6060'))] }), m7: MAILS.zip };
const MB = { mailOf: async (g, box, id) => { if (!BYID[id]) throw new Error('404 not found'); return BYID[id]; } };
const storeFile = async (buf, type, name) => { const h = require('crypto').createHash('sha256').update(buf).digest('hex'); STORED.push({ name, type, h }); return { ref: 'sb:crm-files/' + h + '.' + (type === 'application/pdf' ? 'pdf' : 'bin'), hash: h, stored: true }; };
const PEOPLE = { users: [{ id: 'u_off', name: 'Demo Office', email: 'office.person@grayco-cs.com', role: 'Office', active: true }, { id: 'u_own', name: 'Demo Owner', email: 'owner.person@grayco-cs.com', role: 'Admin', active: true }], staff: [] };
let ROUTE = { via: 'office', target: 'office', to: ['office@grayco-cs.com'] };
const notifyDeps = { core: C, people: async () => PEOPLE, route: async () => ROUTE };
const EXISTING = [{ id: 'C_old', name: 'Dana Demo', email: 'dana.demo@example.test', phone: '', stage: 'Interview', position: 'Laborer' }];
const q = (box, id) => ({ key: box + ':' + id, box, id, thread: 't_' + id, mid: '', at: now });
KV[RM.QKEY] = [q('owner@grayco-cs.com', 'm1'), q('owner@grayco-cs.com', 'm2'), q('owner@grayco-cs.com', 'm3'), q('owner@grayco-cs.com', 'm4'), q('office@grayco-cs.com', 'm5'), q('owner@grayco-cs.com', 'm6'), q('owner@grayco-cs.com', 'm99')];
const D1 = await RM.drain({ gmail: { configured: () => true }, core: C, moneyBox: MB, storeFile, apps: STORE, candidates: async () => EXISTING, notifyDeps });
const byStatus = st => APPS.filter(a => a.status === st);
ok(D1.read === 6 && D1.sure === 2 && D1.maybe === 1 && D1.no === 1 && D1.duplicate === 1, 'read 6 (one gone from Gmail): 2 sure, 1 maybe, 1 not a résumé, 1 duplicate', D1);
const jane = APPS.find(a => a.name === 'Jane Sample');
ok(jane && jane.status === 'new' && jane.via === 'email' && jane.source === 'Indeed' && jane.position === 'Laborer' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(jane.resume.ref) && jane.resume.name === 'Jane_Sample_Resume.pdf' && /mail\.google\.com.*#all\/t_m1/.test(jane.gmail),
  'sure → on the careers list as "new": source, position, the résumé in the CRM file store (reference), the link back to the e-mail', jane);
ok(APPS.filter(a => a.name === 'Jane Sample').length === 1, 'the same e-mail (same Message-ID) in the office mailbox too → one application, not two');
ok(byStatus('maybe').length === 1 && byStatus('maybe')[0].name === 'Lee Demo', 'unsure → "maybe" (review list)');
const dana = APPS.find(a => a.name === 'Dana Demo');
ok(dana && dana.status === 'duplicate' && dana.dupOf.kind === 'candidate' && dana.dupOf.id === 'C_old' && dana.archivedAt, 'Dana is already on the Hiring board (same e-mail) → kept as duplicate (archived), not a second candidate', dana && dana.dupOf);
ok(STORED.some(x => x.name === 'Jane_Sample_Resume.pdf') && !STORED.some(x => /Invoice/.test(x.name)), 'the invoice file is never stored as a résumé');
ok(POSTS.length === 3 && POSTS.every(p => p.pid === 'office:hiring' && p.notify.length === 1 && p.notify[0].e === 'office.person@grayco-cs.com' && p.notify[0].why === 'mention'), 'one 🔔 For you notice per new / maybe application, to the office (the route\'s target) — none for the duplicate', POSTS.map(p => [p.pid, p.notify]));
ok(POSTS.every(p => !/@example\.test|indeedemail|555|\d{3}\)?[ -]\d{3}-\d{4}/.test(p.text)), 'the notice carries no applicant e-mail or phone', POSTS.map(p => p.text));
ok(/Maybe résumés/.test(POSTS.find(p => /may be a résumé/.test(p.text)).text), 'the maybe notice points at Admin → Hiring → Maybe résumés');
const qd = KV[RM.QKEY]; ok(qd.every(x => x.done) && qd.find(x => x.id === 'm4').result.verdict === 'no', 'every queue item is done (with its verdict)', qd.map(x => [x.id, x.done, x.result && (x.result.verdict || x.result.error)]));
const D2 = await RM.drain({ gmail: { configured: () => true }, core: C, moneyBox: MB, storeFile, apps: STORE, candidates: async () => EXISTING, notifyDeps });
ok(D2.read === 0 && POSTS.length === 3 && APPS.length === 4, 'run again: nothing read, kept or told twice', { D2, apps: APPS.length });
/* an application already waiting with the same phone (another mailbox, different Message-ID) */
KV[RM.QKEY].push(q('estimator@grayco-cs.com', 'm7'));
APPS.push({ id: 'WAPP1', status: 'new', name: 'Sam Example', phone: '555.010.4455', email: '' });
await RM.drain({ gmail: { configured: () => true }, core: C, moneyBox: MB, storeFile, apps: STORE, candidates: async () => EXISTING, notifyDeps });
ok(APPS.find(a => a.via === 'email' && a.name === 'Sam Example').status === 'duplicate', 'same phone as an application still waiting (website form) → duplicate');
ok(OUT.length === 0, 'no network call of any kind (no e-mail, no text — nothing to the applicant)', OUT);
/* routing: an Owner picked "Owner 1" for hiring → the Owner is named, in the CRM only */
const who = RM.whoFor({ via: 'owner1', target: 'owner1', to: ['owner.person@grayco-cs.com'] }, PEOPLE);
ok(who.length === 1 && who[0].e === 'owner.person@grayco-cs.com' && who[0].id === 'u_own', 'route target Owner 1 → that person by role slot (never a name in the code)', who);
ok(RM.whoFor({ via: 'crm', target: 'crm', to: [] }, PEOPLE)[0].e === 'office.person@grayco-cs.com', '"in the CRM only" → still a 🔔 For you for the office');

console.log('D. the Maybe list');
const ML = await RM.maybeList(STORE);
ok(ML.length === 1 && ML[0].name === 'Lee Demo' && ML[0].resume && ML[0].resume.ref && ML[0].gmail, 'the maybe list: name, résumé reference, e-mail link', ML);
let r = await RM.decide(ML[0].id, 'add', 'owner.person@grayco-cs.com', STORE);
ok(r.ok && APPS.find(a => a.id === ML[0].id).status === 'new', 'Add → "new" (the admin\'s CRM files it on the board)');
r = await RM.decide(ML[0].id, 'no', 'x', STORE); ok(r.ok && r.already === 'new', 'a second decision on the same one changes nothing');
APPS.push({ id: 'MAPPX', via: 'email', status: 'maybe', name: 'Not Really' });
r = await RM.decide('MAPPX', 'no', 'owner.person@grayco-cs.com', STORE);
const nx = APPS.find(a => a.id === 'MAPPX'); ok(r.ok && nx && nx.status === 'notresume' && nx.archivedAt && nx.archivedBy, 'Not a resume → archived (kept, with who / when) — never deleted', nx);
ok(!(await RM.decide('MAPPX', 'zap', 'x', STORE)).ok && !(await RM.decide('', 'add', 'x', STORE)).ok, 'bad requests are refused');

/* website-intake's doors (the real handler; its stores swapped for memory) */
{
  const BI = require(path.join(FNS, 'bid-inbox.js'));
  const MEM = { users__website_apps: JSON.parse(JSON.stringify(APPS)) };
  const save = { kvGet: BI._lib.kvGet, kvCas: BI._lib.kvCas, kvTable: BI._test.kvTable, staffAuth: BI._test.staffAuth };
  BI._test.kvTable = async () => 'gc_kv';
  BI._lib.kvGet = async k => JSON.parse(JSON.stringify(MEM[k] || null));
  BI._lib.kvCas = async (k, f) => { const v = f(JSON.parse(JSON.stringify(MEM[k] || null))); if (v !== undefined) MEM[k] = v; return { ok: true, value: v }; };
  globalThis.fetch = async (url) => { OUT.push(String(url)); return { ok: false, status: 404, json: async () => [], text: async () => '' }; };   /* the legacy gc_kv look: nothing there */
  let WHO = { ok: true, admin: true, email: 'owner.person@grayco-cs.com' };
  BI._test.staffAuth = async () => WHO;
  const WI = require(path.join(FNS, 'website-intake.js'));
  const call = async (method, qs, body) => { const r = await WI.handler({ httpMethod: method, queryStringParameters: qs, headers: { origin: 'https://crm.grayco-cs.com' }, body: body ? JSON.stringify(body) : '' }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; };
  let x = await call('GET', { list: '1' });
  const ej = (x.j.apps || []).find(a => a.name === 'Jane Sample');
  ok(x.status === 200 && ej && ej.resume.stored === false && /^sb:crm-files\//.test(ej.resume.ref) && ej.via === 'email' && !(x.j.apps || []).some(a => a.status !== 'new'), '?list=1: e-mailed applications come with their résumé reference (no download); only "new" ones', x.j.apps && x.j.apps.map(a => [a.id, a.status]));
  MEM.users__website_apps.push({ id: 'MAPPY', via: 'email', status: 'maybe', name: 'Maybe Person', at: now, subject: 'Hi', source: 'E-mail' });
  x = await call('GET', { resumes: 'maybe' }); ok(x.status === 200 && x.j.rows.length === 1 && x.j.rows[0].id === 'MAPPY', '?resumes=maybe: the review list', x.j);
  x = await call('POST', { act: 'resume' }, { id: 'MAPPY', do: 'no' }); ok(x.status === 200 && MEM.users__website_apps.find(a => a.id === 'MAPPY').status === 'notresume', 'POST ?act=resume Not a resume → archived', x);
  WHO = { ok: true, admin: false, office: false, email: 'pm.person@grayco-cs.com' };
  x = await call('GET', { resumes: 'maybe' }); ok(x.status === 403, 'a PM (not admin / office) is refused', x.status);
  Object.assign(BI._lib, { kvGet: save.kvGet, kvCas: save.kvCas }); Object.assign(BI._test, { kvTable: save.kvTable, staffAuth: save.staffAuth });
  globalThis.fetch = async (url) => { OUT.push(String(url)); throw new Error('offline'); };
}

console.log('E. wiring');
{
  const MA = fs.readFileSync(path.join(FNS, 'mail-all.js'), 'utf8'), BIs = fs.readFileSync(path.join(FNS, 'bid-inbox.js'), 'utf8');
  ok(/require\('\.\/_lib\/resumemail\.js'\)\.queue\(box, rows\)/.test(MA) && /handOffJson\(\{ type: 'resume\.pull' \}\)/.test(MA), 'mail-all\'s sync queues each mailbox\'s rows and hands the reading to the background');
  ok(/evt\.type === 'resume\.pull'[^\n]*resumemail\.js'\)\.drain/.test(BIs), 'the background function runs the drain');
  const R = require(path.join(FNS, '_lib/route.js'));
  const k = R.kindOf('hiring_resume');
  ok(k && k.def === 'owner2' && R.route('hiring_resume', { office: ['office@grayco-cs.com'], owners: [{ slot: 1, email: 'o1@grayco-cs.com' }, { slot: 2, email: 'o2@grayco-cs.com' }] }).to.join() === 'o2@grayco-cs.com' && R.route('hiring_resume', { office: ['office@grayco-cs.com'] }).to.join() === 'office@grayco-cs.com', 'the route table: hiring_resume → Owner 2 by default (owner 12/9; the office while Owner 2 is not set; changeable in 🔔 Who gets alerts)');
  const src = fs.readFileSync(path.join(FNS, '_lib/resumemail.js'), 'utf8');
  ok(!/sendMail|sendText|resend|twilio|pushTo/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'resumemail.js has no way to send an e-mail, a text or a push');
  /* the real sync with a fake Gmail: one mailbox, one Indeed notice → queued */
  const G = require(path.join(FNS, '_lib/gmail.js')), X = require(path.join(FNS, '_lib/mailidx.js')), P = require(path.join(FNS, 'portal.js'))._core, BI = require(path.join(FNS, 'bid-inbox.js'));
  const sv = { configured: G.configured, profile: G.profile, listIds: G.listIds, meta: G.meta, history: G.history, xget: X.get, xcas: X.cas, xadd: X.addRows, lr: P.kvListRead, lu: P.kvListUpdate, sb: BI._lib.sb, kvGet: BI._lib.kvGet, ho: BI._lib.handOffJson };
  const QM = {};
  Object.assign(G, { configured: () => true, profile: async () => ({ historyId: '9' }), listIds: async () => ({ ids: ['g1', 'g2'] }), history: async () => ({ ids: [], historyId: '9' }),
    meta: async (box, id) => id === 'g1' ? { id: 'g1', thread: 'tg1', mailbox: box, at: now, from: 'noreply@indeed.com', subject: 'New application: Laborer - Jane Sample', dir: 'in', labels: ['INBOX'], to: [box] } : { id: 'g2', mailbox: box, at: now, from: 'a@example.test', subject: 'Lunch?', dir: 'in', to: [box] } });
  Object.assign(X, { get: async () => null, cas: async () => ({}), addRows: async () => ({}) });
  P.kvListRead = async k => ({ list: JSON.parse(JSON.stringify(QM[k] || [])) }); P.kvListUpdate = async (k, f) => { const r2 = f(JSON.parse(JSON.stringify(QM[k] || []))); if (r2) QM[k] = r2.list; return { ok: true }; };
  BI._lib.sb = async () => ({ ok: true, json: async () => [{ email: 'owner.person@grayco-cs.com', active: true }] }); BI._lib.kvGet = async () => null;
  let handed = 0; BI._lib.handOffJson = async o => { if (o.type === 'resume.pull') handed++; return true; };
  const out = await require(path.join(FNS, 'mail-all.js')).runSync({ budgetMs: 8000 });
  ok(out.ok && out.resumesQueued >= 1 && (QM[RM.QKEY] || []).some(x => x.id === 'g1') && !(QM[RM.QKEY] || []).some(x => x.id === 'g2') && handed === 1, 'the real 15-minute sync (fake Gmail): the Indeed notice is queued, the lunch e-mail is not; the background is asked once', { out, q: (QM[RM.QKEY] || []).map(x => x.id), handed });
  Object.assign(G, { configured: sv.configured, profile: sv.profile, listIds: sv.listIds, meta: sv.meta, history: sv.history }); Object.assign(X, { get: sv.xget, cas: sv.xcas, addRows: sv.xadd });
  P.kvListRead = sv.lr; P.kvListUpdate = sv.lu; Object.assign(BI._lib, { sb: sv.sb, kvGet: sv.kvGet, handOffJson: sv.ho });
}

console.log('F. index.html');
const page0 = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok((page0.match(/<script id="gc-patch-hirecv">/g) || []).length === 1 && (page0.match(/_gcResumeCand\(a, _gcRc/g) || []).length === 1, 'the patch is in the page once (the hook in patch WEB\'s import + its script)');
{ const tmp = path.join(os.tmpdir(), 'resumes_idem_' + process.pid + '.html'); fs.writeFileSync(tmp, page0);
  const o = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_RESUMES.py'), tmp]).toString(); ok(/already patched/.test(o) && fs.readFileSync(tmp, 'utf8') === page0, 'patch_RESUMES.py is idempotent ("already patched")'); fs.unlinkSync(tmp); }
const tailSrc = /<script id="gc-patch-hirecv">([\s\S]*?)<\/script>/.exec(page0)[1];
ok(!/\balert\(|\bconfirm\(|#241968|#0f1d2f|navy/i.test(tailSrc.replace(/\/\*[\s\S]*?\*\//g, '')), 'the page code: no alert / confirm, no navy');

globalThis.fetch = f0;
if (!NOUI) {
  console.log('F2. in the CRM (Chromium, offline harness, made-up people)');
  const HN = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
  const { computer, signIn, cset, cget, resetCloud, onFn, ACCOUNTS } = await import(HN);
  const ADMIN = 'demo.owner@grayco-cs.com';
  ACCOUNTS[ADMIN] = { id: 'u-demoowner', name: 'Demo Owner', role: 'admin' };
  resetCloud();
  cset('users', [{ id: 'u_adm', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
  cset('candidates', [{ id: 'C_old', name: 'Dana Demo', email: 'dana.demo@example.test', phone: '', position: 'Laborer', stage: 'Interview', source: 'Referral', appliedDate: '2026-11-20', rating: 3 },
    { id: 'C_old2', name: 'Morgan Sample', email: 'morgan@example.test', phone: '', position: 'Carpenter', stage: 'Phone Screen', source: 'Website (grayco-cs.com)', appliedDate: '2026-12-01', rating: 0 }]);
  const REF = 'sb:crm-files/' + 'c'.repeat(64) + '.pdf';
  const FAPPS = [
    { id: 'MAPPA1', at: now, status: 'new', via: 'email', source: 'Indeed', name: 'Jane Sample', email: 'jane-sample-x1@indeedemail.com', phone: '(555) 010-2233', position: 'Laborer', resume: { name: 'Jane_Sample_Resume.pdf', type: 'application/pdf', size: 2048, stored: false, ref: REF, hash: 'c'.repeat(64) }, mailbox: ADMIN, gmail: 'https://mail.google.com/mail/?authuser=' + ADMIN + '#all/t1', subject: 'New application: Laborer - Jane Sample' },
    { id: 'MAPPA2', at: now, status: 'new', via: 'email', source: 'E-mail', name: 'Dana Demo', email: 'dana.demo@example.test', phone: '', position: 'Laborer', resume: null, mailbox: ADMIN, gmail: 'https://mail.google.com/mail/#all/t2', subject: 'Resume' }];
  let MAYBE = [
    { id: 'MAPPB1', at: now, name: 'Lee Demo', position: '', source: 'E-mail', subject: 'Hello', mailbox: ADMIN, why: 'a file that reads like a résumé', gmail: 'https://mail.google.com/mail/#all/t3', resume: { name: 'document.pdf', stored: true, ref: REF } },
    { id: 'MAPPB2', at: now, name: '', position: 'Roofer', source: 'Facebook', subject: 'New job application for Roofer', mailbox: 'office@grayco-cs.com', why: 'Facebook notice — the applicant\'s name was not found', gmail: 'https://mail.google.com/mail/#all/t4', resume: null }];
  const IMPORTED = [], DECIDED = [];
  onFn('website-intake', ({ query, body, method }) => {
    if (query.list === '1') return { ok: true, apps: FAPPS.filter(a => IMPORTED.indexOf(a.id) < 0 && a.status === 'new') };
    if (query.act === 'imported') { (body && body.ids || []).forEach(i => IMPORTED.push(i)); return { ok: true, marked: (body.ids || []).length }; }
    if (query.resumes === 'maybe') return { ok: true, rows: MAYBE };
    if (query.act === 'resume') { DECIDED.push(body); const m = MAYBE.find(x => x.id === body.id); MAYBE = MAYBE.filter(x => x.id !== body.id);
      if (body.do === 'add' && m) FAPPS.push({ id: m.id, at: m.at, status: 'new', via: 'email', source: m.source, name: 'Lee Demo', email: 'lee.demo@example.test', phone: '', position: '', resume: { name: 'document.pdf', stored: false, ref: REF }, mailbox: m.mailbox, gmail: m.gmail, subject: m.subject });
      return { ok: true, status: body.do === 'add' ? 'new' : 'notresume' }; }
    return { ok: true };
  });
  const A = await computer(ADMIN, { build: BUILD });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  const signed = await signIn(A, ADMIN, 20000); await sleep(7000);
  ok(signed && await A.isAdmin(), 'signed in as an admin');
  ok(await A.ev(() => window._gcResumeHold({ via: '' }) === false), 'e-mailed applications wait until the Hiring list has loaded (website ones never wait)');
  for (let i = 0; i < 30 && await A.ev(() => window._gcResumeHold({ via: 'email' })); i++) await sleep(1000);
  const imp = await A.ev(() => window._gcWEB.importApps(true));
  /* (patch WEB's own heal puts the list back if the CRM's start-up load lands on top of it — 6 s / 15 s later) */
  for (let i = 0; i < 25; i++) { if (await A.ev(() => (window._crm.candidates || []).some(c => c.name === 'Jane Sample'))) break; await sleep(1000); }
  const cands = await A.ev(() => (window._crm.candidates || []).map(c => ({ id: c.id, name: c.name, stage: c.stage, source: c.source, position: c.position, resume: c.resume, resumeName: c.resumeName, notes: c.notes, emailLink: c.emailLink })));
  const cj = cands.find(c => c.name === 'Jane Sample');
  ok(imp && imp.added === 1 && cj && cj.stage === 'Applied' && cj.source === 'Indeed' && cj.position === 'Laborer' && cj.resume === REF && cj.resumeName === 'Jane_Sample_Resume.pdf' && /^📄 from e-mail /.test(cj.notes) && /mail\.google\.com/.test(cj.notes) && /mail\.google\.com/.test(cj.emailLink),
    'the e-mailed application is a candidate at Applied: Indeed, Laborer, the résumé as a CRM file reference, "📄 from e-mail <date>" + the link', { imp, cj });
  ok(cands.filter(c => c.name === 'Dana Demo').length === 1 && IMPORTED.indexOf('MAPPA2') >= 0, 'Dana (same e-mail already on the board) is not added twice — and is marked handled', cands.map(c => c.name));
  for (let i = 0; i < 12; i++) { await sleep(1000); if (/Jane Sample/.test(JSON.stringify(cget('candidates') || ''))) break; }
  ok(/Jane Sample/.test(JSON.stringify(cget('candidates') || '')), 'saved to the cloud list "candidates"');
  /* Admin → Hiring */
  await A.ev(() => { const b = [...document.querySelectorAll('aside button, nav button, button')].find(x => /^\W*Admin$/.test((x.textContent || '').trim())); if (b) b.click(); });
  await sleep(1500);
  await A.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => (x.textContent || '').trim().replace(/^\S+\s+/, '') === 'Hiring'); if (b) b.click(); });
  await sleep(3500);
  const pnl = await A.ev(() => { const el = document.getElementById('gc-res-maybe'); if (!el) return null; const cs = getComputedStyle(el); return { shown: el.style.display !== 'none', rows: el.querySelectorAll('.row').length, txt: el.innerText, bg: cs.backgroundColor, links: [...el.querySelectorAll('a.lnk')].map(a => a.getAttribute('href')) }; });
  ok(pnl && pnl.shown && pnl.rows === 2 && /Maybe résumés — review \(2\)/.test(pnl.txt) && /Add to Hiring/.test(pnl.txt) && /Not a resume/.test(pnl.txt) && pnl.links.indexOf(REF) >= 0, 'Admin → Hiring shows "📄 Maybe résumés — review (2)" with Add / Not a resume, the résumé and the e-mail', pnl);
  const board = await A.ev(() => (document.querySelector('main') || document.body).innerText);
  ok(/Jane Sample/.test(board), 'Jane Sample is on the Hiring board');
  if (SHOTS) {
    const cdp = await A.ctx.newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await sleep(800);
    await A.ev(() => { const el = document.getElementById('gc-res-maybe'); if (el) el.scrollIntoView({ block: 'center' }); }); await sleep(400);
    await A.page().screenshot({ path: path.join(SHOTS, 'resumes_hiring_board.png') });
    const bx = await A.ev(() => { const el = document.getElementById('gc-res-maybe'); const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 16, height: r.height + 16 }; });
    await A.page().screenshot({ path: path.join(SHOTS, 'resumes_maybe_list.png'), clip: bx });
  }
  /* Not a resume, then Add */
  await A.ev(() => document.querySelector('#gc-res-maybe .row[data-id="MAPPB2"] button[data-res="no"]').click()); await sleep(1500);
  await A.ev(() => document.querySelector('#gc-res-maybe .row[data-id="MAPPB1"] button[data-res="add"]').click()); await sleep(2000);
  for (let i = 0; i < 25; i++) { if (await A.ev(() => (window._crm.candidates || []).some(c => c.name === 'Lee Demo'))) break; await sleep(1000); }
  const after = await A.ev(() => ({ rows: document.querySelectorAll('#gc-res-maybe .row').length, shown: (document.getElementById('gc-res-maybe') || {}).style.display !== 'none', lee: (window._crm.candidates || []).filter(c => c.name === 'Lee Demo').map(c => [c.stage, c.source, c.resume]) }));
  ok(DECIDED.length === 2 && DECIDED[0].do === 'no' && DECIDED[1].do === 'add' && after.rows === 0 && !after.shown && after.lee.length === 1 && after.lee[0][0] === 'Applied' && after.lee[0][2] === REF, 'Not a resume archives it; Add puts Lee Demo on the board at Applied (with the résumé); the list empties and hides', { DECIDED, after });
  for (let i = 0; i < 25; i++) { if (await A.ev(() => /Lee Demo/.test((document.querySelector('main') || document.body).innerText))) break; await sleep(1000); }
  const board2 = await A.ev(() => ({ txt: (document.querySelector('main') || document.body).innerText, raw: typeof window._gcApplySyncRaw, crm: (window._crm.candidates || []).length }));
  ok(/Lee Demo/.test(board2.txt), 'Lee Demo shows on the Hiring board right away', { raw: board2.raw, crm: board2.crm, has: /Lee Demo/.test(board2.txt) });
  if (SHOTS) {
    await A.ev(() => { const el = [...document.querySelectorAll('main b')].find(x => x.textContent.trim() === 'Hiring Pipeline'); if (el) el.scrollIntoView({ block: 'center' }); });
    await sleep(600); await A.page().screenshot({ path: path.join(SHOTS, 'resumes_board_after.png') });
  }
  ok(A.dialogs.length === 0, 'no pop-up dialogs (alert / confirm / prompt)', A.dialogs);
  ok(!errs.length, 'no page errors', errs);
  /* a non-admin never sees the panel */
  const vis = await A.ev(() => { const o = window.__GC_AUTH__.isAdmin; window.__GC_AUTH__.isAdmin = () => false; window._gcResumes.mount(); const v = !!document.getElementById('gc-res-maybe'); window.__GC_AUTH__.isAdmin = o; return v; });
  ok(!vis, 'not an admin → no Maybe panel (by role)');
  await A.close();
  await A.b.close().catch(() => {});
}
console.log('RESUMES: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
