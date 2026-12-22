// test_BIDDUE.mjs <build-dir> [--no-browser] — patch BIDDUE, offline. Owner 12/2: "i changed bid date to 12/4 and on here its still 12/2".
// The REAL bid-hub.js (the CRM's 🏗 Bid portal), subportal.js (the bid site's API) and _lib/bid-portal.js (the Lead Inbox job) on qaa_world's
// in-memory Supabase; the built subportal/ and the CRM (offline harness) in Chromium. Made-up people, jobs and dates only; e-mail captured where it
// would reach Resend — nothing leaves the machine.
//   F. the server: bid-hub op crmdue (the CRM lead's bid date → the job; newest wins; a typed date is never undone by an automatic one; the
//      our-due gap kept; subs NOT told), op duenotify (🔔 Notify bidders of new date), the bid site API / list / late cutoff read the new date,
//      a stale bid-site page no longer puts the old date back, a Lead Inbox re-draft takes a newer typed lead date.
//   C. the CRM: the owner's lead date (changed to the new day) reaches the bid site job by itself (the existing bid-jobs list, no new timer);
//      📂 Manage shows "🔔 Notify bidders of new date" (nothing sent until it is clicked).
//   B. the bid site (sub): the list card and the job header show the new date; the ⏰ late-bid notice is gone (the cutoff uses it).
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const NOB = process.argv.includes('--no-browser');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(250); } return false; };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const mdy = d => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + '/' + d.slice(0, 4);
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const DS = require(path.join(BUILD, 'netlify/functions/_lib/bid-duesync.js'));

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
const OLD = DAY(-1), NEW = DAY(2);   /* the bid site said the old day (already past: late bids only); the owner moved it two days out */
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false }); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-wesley', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: OWN });
putRow('users', 'u_a', { id: 'u_a', role: 'sub', approved: true, email: 'al@alpha.test', name: 'Al Alpha', company: 'Alpha Drywall LLC', trades: ['Drywall'], authUserId: 'auth-u_a' }, { user_id: 'u_a', email: 'al@alpha.test' });
ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC['al@alpha.test'] = { pw: 'Sub-Pass-1', id: 'auth-u_a' };
[OWN, 'al@alpha.test'].forEach(e => { TOK['tok-' + e] = e; });
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: OLD, bidDueTime: '14:00', tradesSought: 'Drywall', createdAt: ago(72) }, x), { job_id: id });
let ipN = 0; const ip = () => '10.7.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
const bid = async (email, action, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer tok-' + email, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(Object.assign({ action }, body || {})) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: r.body }; };
const hub = async (email, body) => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + email }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: r.body }; };
const hubList = async () => { const r = await F.hub.handler({ httpMethod: 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: { jobs: '1' } }); return JSON.parse(r.body).jobs || []; };
const queue = () => { let v = W.H.cget ? W.H.cget('gc_approval_queue') : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return Array.isArray(v) ? v : (v && Array.isArray(v.v) ? v.v : []); };
const msgsFor = id => rowsOf('messages').filter(x => x.job_id === id && /Bid due date changed to/.test(x.data.body));
const subJob = async id => { const s = await bid('al@alpha.test', 'load', { keys: ['jobs'] }); return (s.j.data && s.j.data.jobs || []).find(x => x.id === id); };
const SPH = F.sp._hub;

/* ═══════════════════ F. the server ═══════════════════ */
console.log('\nF. the server');
job('JF', { title: 'Sample Apartment Fire', address: '2817 Sample Ct', leadInbox: { id: 'LI-f1', source: 'email' }, createdBy: 'lead-inbox' });
await bid('al@alpha.test', 'save', { key: 'activity', upsert: [{ id: 'a_jf1', jobId: 'JF', kind: 'view' }] });
const MS = MAIL.length, Q0 = queue().length;
let s0 = await subJob('JF');
ok('F0 before: the sub\'s bid site says the old day and "past due" (late bids only) — the cutoff reads bidDueDate', s0 && s0.bidDueDate === OLD && s0.pastDue === true, s0 && { d: s0.bidDueDate, p: s0.pastDue });
let r = await hub(OWN, { op: 'crmdue', jobId: 'JF', due: NEW + 'T14:00', at: ago(1), inboxId: 'LI-f1' });
let jf = rowData('jobs/JF');
ok('F1 root cause fixed: the CRM lead\'s bid date (a person\'s, newer than the job\'s) → the bid site job\'s bidDueDate / bidDueTime', r.code === 200 && r.j.moved === true && jf.bidDueDate === NEW && jf.bidDueTime === '14:00' && jf.ourDue === NEW && jf.dueSetVia === 'crm', { r: r.raw, jf });
ok('F2 subs are NOT told by themselves: no message, nothing queued on ✅ Approvals, no e-mail — the job is marked 🔔 to notify', msgsFor('JF').length === 0 && queue().length === Q0 && MAIL.length === MS && jf.dueNotify && jf.dueNotify.from === OLD + ' 14:00' && jf.dueNotify.to === NEW + ' 14:00', { m: msgsFor('JF').length, q: queue().length - Q0, n: jf.dueNotify });
let s1 = await subJob('JF'), hl = (await hubList()).find(x => x.id === 'JF');
ok('F3 the bid site API (the sub\'s list / job) and the CRM\'s 🏗 Bid portal list show the new date; no staff-only date fields reach the sub', s1.bidDueDate === NEW && !('dueNotify' in s1) && !('ourDue' in s1) && !('dueSetBy' in s1) && hl.due === NEW && hl.dueNotify && hl.dueNotify.to === NEW + ' 14:00', { s1: s1 && { d: s1.bidDueDate, k: Object.keys(s1).filter(k => /due/i.test(k)) }, hl });
ok('F4 the late cutoff uses it: not past due any more (sub view and the server\'s dueOver / dueAt)', !s1.pastDue && !s1.lateBid && !SPH.dueOver(jf) && SPH.dueAt(jf) > Date.parse(NEW + 'T12:00:00Z'), { p: s1.pastDue });
r = await hub(OWN, { op: 'crmdue', jobId: 'JF', due: NEW + 'T14:00', at: ago(0.5), inboxId: 'LI-f1' });
ok('F5 the same date again → nothing to do (no second write, no log line)', r.code === 200 && r.j.unchanged === true && (rowData('jobs/JF').log || []).filter(l => /CRM lead/.test(l.what)).length === 1, r.raw);
/* newest wins: the bid site's own later change stays; an older CRM change does not undo it */
await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, rowData('jobs/JF'), { bidDueDate: DAY(3), _detailsSave: true, _baseDue: NEW + '|14:00' })] });
r = await hub(OWN, { op: 'crmdue', jobId: 'JF', due: DAY(4) + 'T14:00', at: ago(0.25), inboxId: 'LI-f1' });
ok('F6 newest wins: a bid-site change made AFTER the CRM\'s stays (an older CRM date does not move it)', rowData('jobs/JF').bidDueDate === DAY(3) && r.j.unchanged === true && !rowData('jobs/JF').dueNotify, { d: rowData('jobs/JF').bidDueDate, r: r.raw });
r = await hub(OWN, { op: 'crmdue', jobId: 'JF', due: DAY(5) + 'T14:00', at: new Date().toISOString(), inboxId: 'LI-f1' });
ok('F7 … and a CRM change made later than that wins again', r.j.moved === true && rowData('jobs/JF').bidDueDate === DAY(5), r.raw);
r = await hub(OWN, { op: 'crmdue', jobId: 'JF', due: DAY(9), auto: true, inboxId: 'LI-f1' });
ok('F8 a person\'s date is permanent: an AUTOMATIC date (a Lead Inbox e-mail) never moves it', r.j.unchanged === true && rowData('jobs/JF').bidDueDate === DAY(5), r.raw);
job('JA', { title: 'Sample Auto Lead Job', leadInbox: { id: 'LI-a1' }, createdBy: 'lead-inbox', bidDueDate: DAY(6), bidDueTime: '' });
r = await hub(OWN, { op: 'crmdue', jobId: 'JA', due: DAY(7), auto: true, inboxId: 'LI-a1' });
ok('F9 … but a Lead Inbox job nobody ever set by hand follows the newer automatic date (and is not stamped as a person\'s)', r.j.moved === true && rowData('jobs/JA').bidDueDate === DAY(7) && !rowData('jobs/JA').dueSetAt, r.raw);
r = await hub(OWN, { op: 'crmdue', jobId: 'JA', due: DAY(8), at: ago(0.1), leadId: 'SOMEONE-ELSE' });
ok('F10 only the job\'s own lead moves it (another lead id → refused)', r.code === 409 && rowData('jobs/JA').bidDueDate === DAY(7), r.raw);
/* the our-due gap (PLANREQ-F): sub due 1 day before our due → 1 day before the new one; the same day → the same day */
const mon = (() => { let d = DAY(10); while (new Date(d + 'T12:00:00Z').getUTCDay() !== 1) d = new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10); return d; })();
const wed = new Date(Date.parse(mon + 'T12:00:00Z') + 2 * 864e5).toISOString().slice(0, 10), tue = new Date(Date.parse(mon + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
const fri = new Date(Date.parse(mon + 'T12:00:00Z') - 3 * 864e5).toISOString().slice(0, 10);
job('JG', { title: 'Sample Gap Job', crmLeadId: 'L-gap', ourDue: mon, ourDueTime: '10:00', bidDueDate: fri, bidDueTime: '10:00', postedAt: ago(48) });
r = await hub(OWN, { op: 'crmdue', jobId: 'JG', due: wed + 'T10:00', at: ago(1), leadId: 'L-gap' });
ok('F11 the gap is kept: posted with our due Mon / subs Fri (1 day before) → our due Wed → subs Tue; our bid due follows the lead', rowData('jobs/JG').bidDueDate === tue && rowData('jobs/JG').ourDue === wed && rowData('jobs/JG').bidDueTime === '10:00', rowData('jobs/JG'));
job('JH', { title: 'Sample Same-Day Job', crmLeadId: 'L-same', ourDue: OLD, ourDueTime: '14:00', bidDueDate: OLD, bidDueTime: '14:00', postedAt: ago(48) });
r = await hub(OWN, { op: 'crmdue', jobId: 'JH', due: NEW + 'T16:00', at: ago(1), leadId: 'L-same' });
ok('F12 posted with subs due the same day as ours → the new day and time', rowData('jobs/JH').bidDueDate === NEW && rowData('jobs/JH').bidDueTime === '16:00', rowData('jobs/JH'));
job('JP', { title: 'Sample Posted After', crmLeadId: 'L-post', bidDueDate: DAY(4), postedAt: ago(1) });
r = await hub(OWN, { op: 'crmdue', jobId: 'JP', due: DAY(6), at: ago(2), leadId: 'L-post' });
ok('F13 a lead date set BEFORE the job was posted (the person picked the sub date when posting) does not move it', r.j.unchanged === true && rowData('jobs/JP').bidDueDate === DAY(4), r.raw);
/* the stale page (root cause #2): the bid site saves the whole job it loaded — the date it loaded must not overwrite a newer one */
job('JS', { title: 'Sample Stale Page', leadInbox: { id: 'LI-s1' } });
const stale = Object.assign({}, rowData('jobs/JS'));
await hub(OWN, { op: 'crmdue', jobId: 'JS', due: NEW + 'T14:00', at: ago(1), inboxId: 'LI-s1' });
r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, stale, { notes: 'Bring ladders.', _baseDue: OLD + '|14:00' })] });
const jsv = rowData('jobs/JS');
ok('F14 a bid-site page loaded before the change saves the job (a note) → the note is saved, the CRM\'s newer date stays (not put back, not stamped, subs not told)', r.code === 200 && jsv.notes === 'Bring ladders.' && jsv.bidDueDate === NEW && jsv.dueSetVia === 'crm' && msgsFor('JS').length === 0 && !('_baseDue' in jsv), { r: r.raw, d: jsv.bidDueDate });
r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, rowData('jobs/JS'), { bidDueDate: DAY(3), _detailsSave: true, _baseDue: NEW + '|14:00' })] });
ok('F15 a date typed on the bid site itself still saves (and clears the 🔔 mark — that change tells the subs itself)', rowData('jobs/JS').bidDueDate === DAY(3) && !rowData('jobs/JS').dueNotify && !rowData('jobs/JS').dueSetVia, rowData('jobs/JS'));
/* 🔔 Notify bidders of new date */
job('JN', { title: 'Sample Notify Job', leadInbox: { id: 'LI-n1' } });
await bid('al@alpha.test', 'save', { key: 'activity', upsert: [{ id: 'a_jn1', jobId: 'JN', kind: 'view' }] });
await hub(OWN, { op: 'crmdue', jobId: 'JN', due: NEW + 'T14:00', at: ago(1), inboxId: 'LI-n1' });
const q1 = queue().length, m1 = MAIL.length;
r = await hub(OWN, { op: 'duenotify', jobId: 'JN' });
const mn = msgsFor('JN');
ok('F16 🔔 Notify bidders of new date (a person\'s click): the subs get "Bid due date changed to … (was …)" on the bid site; the e-mail waits on ✅ Approvals; the mark is cleared', r.code === 200 && mn.length >= 1 && mn[0].data.body.includes(NEW + ' 14:00') && mn[0].data.body.includes('was ' + OLD + ' 14:00') && queue().length === q1 + 1 && MAIL.length === m1 && !rowData('jobs/JN').dueNotify, { r: r.raw, m: mn.map(x => x.data.body) });
r = await hub(OWN, { op: 'duenotify', jobId: 'JN' });
ok('F17 pressing it again sends nothing more', r.j.already === true && msgsFor('JN').length === mn.length, r.raw);
/* the Lead Inbox re-draft (_lib/bid-portal.js): BIDREMIND2 kept any stamped date — a NEWER date a person typed on the lead now wins */
const BPm = require(path.join(BUILD, 'netlify/functions/_lib/bid-portal.js'));
const BPI = BPm.make({ env: () => '', s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v)).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), sbUrl: () => 'https://sb.test', svcH: x => Object.assign({ apikey: 'svc', Authorization: 'Bearer svc' }, x || {}), kvCas: async () => [], kvGet: async () => [] });
const item = { id: 'LI_rd', title: 'Sample Redraft Job', bidDue: DAY(4) + 'T10:00', files: [] };
const d1 = await BPI.draft(item); const rid = d1.jobId;
putRow('jobs', rid, Object.assign({}, rowData('jobs/' + rid), { draft: false, status: 'open', visibility: 'public', createdAt: ago(72), dueSetAt: ago(5), bidDueDate: DAY(5) }), { job_id: rid });
await BPI.draft(Object.assign({}, item, { rev: 2, bidDue: DAY(6) + 'T10:00', bidDueManual: true, bidDueAt: ago(1) }));
ok('F18 Lead Inbox re-draft: the lead\'s date a person typed AFTER the bid site\'s → the job takes it', rowData('jobs/' + rid).bidDueDate === DAY(6) && rowData('jobs/' + rid).bidDueTime === '10:00', rowData('jobs/' + rid).bidDueDate);
await BPI.draft(Object.assign({}, item, { rev: 3, bidDue: DAY(8) + 'T10:00', bidDueManual: true, bidDueAt: ago(10) }));
await BPI.draft(Object.assign({}, item, { rev: 4, bidDue: DAY(9) + 'T10:00' }));
ok('F19 … an older typed date, or an automatic one, does not (BIDREMIND2 kept)', rowData('jobs/' + rid).bidDueDate === DAY(6), rowData('jobs/' + rid).bidDueDate);
ok('F20 the rule: plan() is pure (no date → nothing; the same date → nothing)', DS.plan({ bidDueDate: OLD }, { due: 'soon', at: ago(1) }) === null && DS.plan({ bidDueDate: NEW, ourDue: NEW, ourDueTime: '' }, { due: NEW, at: ago(1) }) === null);

/* ═══════════════════ N. the name, both ways (same job, PO H-sample) ═══════════════════ */
console.log('\nN. the name, both ways');
const PN0 = 'Sample fire- other buildings', PN1 = 'Sample fire', PN2 = 'Sample fire - Bldg B';
W.H.cset('projects', [{ id: 'P_R', name: PN0, autoPO: 'H901', client: 'Sample Roofs', status: 'bidding', address: '2817 Sample Ct', pm: 'Demo Owner', createdAt: ago(200), updatedAt: ago(100) }]);
job('JR', { title: PN0, address: '2817 Sample Ct', crmProjectId: 'P_R', poNumber: 'H901', poSource: 'crm', bidDueDate: DAY(3), postedAt: ago(90) });
SPH.poCacheClear(); await hubList();
ok('N0 the first sync only remembers the pair (nothing guessed)', rowData('jobs/JR').nameSync && rowData('jobs/JR').nameSync.project === PN0 && rowData('jobs/JR').title === PN0, rowData('jobs/JR').nameSync);
r = await hub(OWN, { op: 'details', jobId: 'JR', title: PN1 });
SPH.poCacheClear(); let hr = (await hubList()).find(x => x.id === 'JR');
ok('N1 renamed on the bid portal (📂 Manage → Details) → the bid job keeps the new name (the sync does not put the CRM name back) and asks the CRM to take it (nameSync.want)', r.code === 200 && rowData('jobs/JR').title === PN1 && !!rowData('jobs/JR').titleSetAt && hr.title === PN1 && hr.nameSync && hr.nameSync.want === PN1, { r: r.raw, hr });
const staleR = Object.assign({}, rowData('jobs/JR'), { title: PN0 });
r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, staleR, { notes: 'Gate code 1234.', _baseTitle: PN0, _baseDue: DAY(3) + '|14:00' })] });
ok('N2 a bid-site page loaded before the rename saves the job → the newer name stays', rowData('jobs/JR').title === PN1 && rowData('jobs/JR').notes === 'Gate code 1234.', rowData('jobs/JR').title);
const s2 = await subJob('JR');
ok('N3 the sub never gets the staff-only name marks', s2 && s2.title === PN1 && !('nameSync' in s2) && !('titleSetBy' in s2), s2 && Object.keys(s2).filter(k => /name|title/i.test(k)));
/* the reverse due date: a Lead Inbox job whose date a person set on the bid site AFTER the lead's → the lead (checked in the CRM below) */
job('JDB', { title: 'Sample Reverse Due', leadInbox: { id: 'LI-rev1' }, createdBy: 'lead-inbox', bidDueDate: DAY(6), bidDueTime: '11:00', dueSetAt: ago(0.5), dueSetBy: OWN });

/* ═══════════════════ C. the CRM → B. the bid site ═══════════════════ */
/* the owner's case: a Lead Inbox job showing the old day; the lead's bid date changed to the new day in the CRM (✏️ Fix) an hour ago */
const FIRE = 'JFIRE', FT = 'Sample Ct Apartment Fire';
job(FIRE, { title: FT, address: '2817 Sample Ct', leadInbox: { id: 'LI-fire1', source: 'email' }, createdBy: 'lead-inbox', postedAt: ago(71) /* patch PORTALONLY: the staff list shows only jobs a person put on the portal */, bidDueDate: OLD, bidDueTime: '14:00', addenda: [{ num: 1, date: DAY(-3), title: 'Addendum #1', text: 'Revised scope.', files: [], publishedAt: ago(70) }] });
await bid('al@alpha.test', 'save', { key: 'activity', upsert: [{ id: 'a_fire1', jobId: FIRE, kind: 'view' }] });
W.H.cset('leads', [{ id: 'LEADIN-rev1', inboxId: 'LI-rev1', name: 'Sample Reverse Due', type: 'Commercial', stage: 'Bidding', bidDue: DAY(4) + 'T11:00', bidDueManual: true, bidDueAt: ago(3), dueToCompany: 'Sample GC', createdAt: ago(96), updatedAt: ago(3) }, { id: 'LEADIN-fire1', inboxId: 'LI-fire1', name: FT, type: 'Insurance', stage: 'Bidding', source: 'Lead Inbox', bidDue: NEW + 'T14:00', bidDueWas: OLD + 'T14:00', bidDueManual: true, bidDueBy: 'Demo Owner', bidDueAt: ago(1), dueToCompany: 'Sample Owner LLC', createdAt: ago(96), updatedAt: ago(1) }]);
if (!NOB) {
  const { chromium } = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright'));
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const OPEN = [], errs = [];
  try {
    const q0 = queue().length, mm0 = rowsOf('messages').length;
    const C = await W.H.computer(OWN, { build: BUILD }); OPEN.push(C);
    C.page().on('dialog', d => d.accept().catch(() => {}));
    await W.wireCrm(C, BUILD, F);
    ok('C1 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
    ok('C2 the lead\'s new bid date reaches the bid site job by itself (op crmdue, from the bid-jobs list the CRM already loads)', await until(() => rowData('jobs/' + FIRE).bidDueDate === NEW, 60000) && W.CALLS.some(c => /^bid-hub:crmdue:200/.test(c)), { d: rowData('jobs/' + FIRE).bidDueDate, calls: W.CALLS.filter(c => /bid-hub/.test(c)).slice(-8) });
    ok('C3 nothing sent to the subs (no message, nothing on ✅ Approvals); sent once only', rowsOf('messages').length === mm0 && queue().length === q0 && W.CALLS.filter(c => /^bid-hub:crmdue/.test(c)).length === 1, W.CALLS.filter(c => /crmdue/.test(c)));
    await W.H.waitFor(C, () => !!window._gcSys2, null, 60000);
    await C.ev(id => window._gcSys2.open(id, 'details'), FIRE);
    const hdr = await W.H.waitFor(C, () => { const b = document.querySelector('#gcsys2 [data-a="duenotify"]'), h = document.querySelector('#gcsys2 [data-hdr-due]'); return b && h ? h.textContent + ' | ' + b.textContent : null; }, null, 20000);
    ok('C4 📂 Manage: "Subs due ' + NEW + ' 14:00" and the optional "🔔 Notify bidders of new date"', !!hdr && hdr.includes('Subs due ' + NEW + ' 14:00') && /Notify bidders of new date/.test(hdr), hdr);
    await C.ev(() => document.querySelector('#gcsys2 [data-a="duenotify"]').click());
    ok('C5 clicked → the subs get the update (bid site now, the e-mail on ✅ Approvals); the button goes away', await until(() => msgsFor(FIRE).length >= 1 && queue().length === q0 + 1 && !rowData('jobs/' + FIRE).dueNotify, 20000) && await W.H.waitFor(C, () => !document.querySelector('#gcsys2 [data-a="duenotify"]') && document.querySelector('#gcsys2 [data-hdr-due]') ? true : null, null, 20000));
    /* the name: renamed on the bid portal → the CRM job (its header reads project.name) */
    ok('C7 the bid portal rename reaches the CRM job: its name is "' + PN1 + '" on this computer and saved to the cloud', await W.H.waitFor(C, n => { const p = ((window._crm || {}).projects || []).find(x => x.id === 'P_R'); return p && p.name === n ? true : null; }, PN1, 30000) && await until(() => ((W.H.cget('projects') || []).find(x => x.id === 'P_R') || {}).name === PN1, 30000), (W.H.cget('projects') || []).find(x => x.id === 'P_R'));
    SPH.poCacheClear(); await hubList();
    ok('C8 … and the pair is in step again (no more rename asked)', rowData('jobs/JR').nameSync && !rowData('jobs/JR').nameSync.want && rowData('jobs/JR').nameSync.project === PN1, rowData('jobs/JR').nameSync);
    /* the due date the other way: set on the bid portal after the lead's → the lead */
    ok('C9 a due date a person set on the bid portal (newer than the lead\'s) → the CRM lead\'s bid date', await until(() => ((W.H.cget('leads') || []).find(x => x.id === 'LEADIN-rev1') || {}).bidDue === DAY(6) + 'T11:00', 30000), { cloud: (W.H.cget('leads') || []).find(x => x.id === 'LEADIN-rev1'), page: await C.ev(() => ({ lead: (((window._crm || {}).leads || []).find(l => l.id === 'LEADIN-rev1') || {}).bidDue, kit: ((window._gcLeadsHubKit && window._gcLeadsHubKit.all() || []).find(l => l.id === 'LEADIN-rev1') || {}).bidDue, setDue: typeof (window._gcLA || {}).setDue })) });
    await sleep(3000);
    ok('C10 … with no echo back to the job (it is not moved again)', rowData('jobs/JDB').bidDueDate === DAY(6) && !rowData('jobs/JDB').dueNotify, rowData('jobs/JDB'));
    ok('C6 no page errors (CRM)', !C.errs.length, C.errs.slice(0, 5));
    /* now renamed in the CRM (Edit Project) → the bid portal, through the PO sync on the next load */
    W.H.cset('projects', (W.H.cget('projects') || []).map(p => p.id === 'P_R' ? Object.assign({}, p, { name: PN2, updatedAt: new Date().toISOString() }) : p)); SPH.poCacheClear();
    /* the bid site, a sub on a phone */
    const S = await (await W.bidsCtx(browser, BUILD, F, 'phone')).newPage(); S.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await S.goto('https://bids.test/'); await W.bidsLogin(S, 'al@alpha.test', 'Sub-Pass-1');
    await S.waitForSelector('h3:has-text("' + FT + '")', { timeout: 60000 }).catch(async e => { console.log('the sub\'s screen:', (await S.evaluate(() => document.body.innerText).catch(() => '')).slice(0, 1500)); throw e; });
    const want = await S.evaluate(d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12).toLocaleDateString(), NEW);
    const card = await S.evaluate(t => { const h = [...document.querySelectorAll('h3')].find(x => x.textContent.includes(t)); let c = h; for (let i = 0; i < 6 && c && !/Due /.test(c.innerText); i++) c = c.parentElement; return c ? c.innerText : ''; }, FT);
    ok('B1 the bid site list card: "Due ' + want + '" (not ' + mdy(OLD) + ')', card.includes('Due ' + want) && !card.includes(mdy(OLD)), card.slice(0, 300));
    await S.click('h3:has-text("' + FT + '")');
    await S.waitForSelector('h1', { timeout: 15000 });
    const head = await S.evaluate(() => document.body.innerText);
    ok('B2 the job header: "Due ' + want + '"; the PLANS / ADDENDUM #1 job is the same one', head.includes('Due ' + want) && /Addend/i.test(head), head.slice(0, 400));
    ok('B3 the late cutoff uses the new date: no "⏰ the bid due date has passed" notice', !(await S.$('[data-bidlate="1"]')) && !(await S.$('[data-bidding-closed="1"]')));
    await S.goto('https://bids.test/'); await S.waitForSelector('h3:has-text("' + PN2 + '")', { timeout: 30000 }).catch(() => null);
    ok('B5 renamed in the CRM → the bid site list shows "' + PN2 + '" (and the job record has it)', !!(await S.$('h3:has-text("' + PN2 + '")')) && rowData('jobs/JR').title === PN2, rowData('jobs/JR').title);
    ok('B4 no page errors (bid site)', errs.length === 0, errs);
  } finally { for (const c of OPEN) await c.close().catch(() => {}); await browser.close(); }
} else {
  const r2 = await hub(OWN, { op: 'crmdue', jobId: FIRE, due: NEW + 'T14:00', at: ago(1), inboxId: 'LI-fire1' });
  ok('C2 (no browser) the owner\'s job: the lead\'s new date reaches it', r2.j.moved === true && rowData('jobs/' + FIRE).bidDueDate === NEW, r2.raw);
  W.H.cset('projects', (W.H.cget('projects') || []).map(p => p.id === 'P_R' ? Object.assign({}, p, { name: PN1, updatedAt: new Date().toISOString() }) : p)); SPH.poCacheClear(); await hubList();
  W.H.cset('projects', (W.H.cget('projects') || []).map(p => p.id === 'P_R' ? Object.assign({}, p, { name: PN2, updatedAt: new Date().toISOString() }) : p)); SPH.poCacheClear();
  const s3 = await subJob('JR');
  ok('B5 (no browser) renamed in the CRM → the sub\'s bid site has the new name', s3 && s3.title === PN2 && rowData('jobs/JR').title === PN2, s3 && s3.title);
}
const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
