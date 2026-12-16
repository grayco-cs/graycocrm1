// test_DUEFIX.mjs <build-dir> — patch DUEFIX, offline. Owner 12/10, on the bid site's ✎ Edit Job Details ("Bid Due Date *" 05/12/2026):
// "it keeps going back to this for some reason i keep changing it".
// The REAL bid-hub.js, subportal.js, bid-inbox.js (the Lead Inbox merge), _lib/bid-portal.js (the Lead Inbox job re-draft) and
// _lib/bid-duesync.js on qaa_world's in-memory Supabase, plus the patched CRM code (index.html, the Lead Inbox import) run in a VM.
// Made-up jobs and dates only; nothing leaves the machine.
//   R. the owner's loop, reproduced: a person changes the date on each path (bid site ✎ Edit Job Details, 📂 Manage → Details, the 📢 sheet,
//      an addendum edit), then every automatic path runs (an old addendum e-mail read again, the Lead Inbox re-draft, the CRM lead sync,
//      the Lead Inbox import into the CRM lead, a stale bid-site page, a stale 📢 sheet) and the job is loaded again — the person's date stays.
//   A. automatic sources may only move it with a NEW addendum's date that has not passed — stamped, logged, staff told.
//   P. the patch script: idempotent, its anchors in index.html.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const FN = path.join(BUILD, 'netlify/functions');
const DS = require(FN + '/_lib/bid-duesync.js');
const IB = require(FN + '/bid-inbox.js');

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
const OLD = DAY(-212);   /* the date it kept going back to (05/12 — months past) */
const NEW = DAY(8), NEW2 = DAY(9), NEW3 = DAY(10), NEW4 = DAY(11);
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false }); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-wesley', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: OWN });
ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; TOK['tok-' + OWN] = OWN;
let ipN = 0; const ip = () => '10.9.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
const bid = async (email, action, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer tok-' + email, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(Object.assign({ action }, body || {})) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: r.body }; };
const hub = async (email, body) => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + email }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: r.body }; };
const hubList = async () => { const r = await F.hub.handler({ httpMethod: 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: { jobs: '1' } }); return JSON.parse(r.body).jobs || []; };
const staffLoad = async id => { const s = await bid(OWN, 'load', { keys: ['jobs'] }); return (s.j.data && s.j.data.jobs || []).find(x => x.id === id); };
const BPm = require(FN + '/_lib/bid-portal.js');
const BPI = BPm.make({ env: () => '', s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v)).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), sbUrl: () => 'https://sb.test', svcH: x => Object.assign({ apikey: 'svc', Authorization: 'Bearer svc' }, x || {}), kvCas: async () => [], kvGet: async () => [] });

/* the CRM's Lead Inbox import, the patched lines themselves (index.html), in a VM */
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const MK = '/* patch DUEFIX v1 */';
const i0 = HTML.indexOf(MK), i1 = HTML.indexOf('})();', HTML.indexOf('never with the old person\'s time */', i0)) + 5;
const importSrc = i0 > 0 ? HTML.slice(i0, i1) : '';
const crmImport = (it, prev) => { const l = Object.assign({}, prev || {}); vm.runInNewContext(importSrc, { s: v => v == null ? '' : String(v).trim(), it, prev, l, Date, Number, isFinite }); return l; };

/* the owner's job: a Lead Inbox job (old e-mail date), put on the bid portal by a person, then the date changed */
const item0 = { id: 'LI_dx', title: 'Sample Clinic Reroof', bidDue: OLD + 'T14:00', addendumCount: 1, addenda: [{ n: 1, at: ago(5000) }], files: [], rev: 1 };
const d0 = await BPI.draft(item0); const JID = d0.jobId;
putRow('jobs', JID, Object.assign({}, rowData('jobs/' + JID), { draft: false, status: 'open', visibility: 'private', createdAt: ago(5000), lastPostedAt: ago(4000), lastPostedBy: OWN, bidDueDate: OLD, bidDueTime: '14:00' }), { job_id: JID });
const job = () => rowData('jobs/' + JID);
const keyOf = j => j.bidDueDate + '|' + (j.bidDueTime || '');

console.log('\nR. the owner\'s loop, reproduced (each person path, then every automatic path, then reload)');
/* R1 the bid site ✎ Edit Job Details (the screenshot): the page saves the whole job with the date it loaded (_baseDue) */
const page = await staffLoad(JID);
let r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, page, { bidDueDate: NEW, _detailsSave: true, _baseDue: keyOf(page) })] });
ok('R1 ✎ Edit Job Details: the new date saves, stamped as a person\'s (dueSetAt / dueSetBy)', r.code === 200 && job().bidDueDate === NEW && !!job().dueSetAt && job().dueSetBy === OWN && !job().dueSetVia, job());
const setAt1 = job().dueSetAt;
/* the CRM then copies it to the lead (dueBack → setDue → tellInbox): the Lead Inbox item is a person's date now */
let item = Object.assign({}, item0, { rev: 2, bidDue: NEW + 'T14:00', bidDueWas: OLD + 'T14:00', bidDueManual: true, bidDueBy: OWN, bidDueAt: new Date(Date.parse(setAt1) + 2000).toISOString() });
/* the revert: an old addendum e-mail (#1, already read) quoting the original date comes in again */
let up = IB._lib.upsert([item], { id: 'LI_dx_again', title: 'Sample Clinic Reroof', bidDue: OLD + 'T14:00', addendum: 1, source: 'email', city: '' });
let it2 = up.items.find(x => x.id === 'LI_dx');
ok('R2 root cause (1): an old addendum read again no longer puts the old date back on the Lead Inbox item (logged "Kept"), and no staff note for it', up.id === 'LI_dx' && it2.bidDue === NEW + 'T14:00' && it2.bidDueAt === item.bidDueAt && !up.dueMove && (it2.history || []).some(h => /Kept bid due/.test(h.text)), { up: up.action, d: it2.bidDue, h: it2.history });
/* the Lead Inbox re-draft of the job (runs on every inbox update) */
await BPI.draft(Object.assign({}, it2, { rev: 3 }));
ok('R3 the Lead Inbox re-draft keeps the person\'s date', job().bidDueDate === NEW, job().bidDueDate);
/* the state the OLD code left behind (the old date with the person\'s newer stamp): the re-draft and the CRM sync both refuse it now */
const bad = Object.assign({}, it2, { rev: 4, bidDue: OLD + 'T14:00', bidDueAt: new Date().toISOString() });
await BPI.draft(bad);
ok('R4 root cause (2): even an inbox item carrying the old date under a newer person stamp (what the old merge left) cannot put a passed date back over a live one', job().bidDueDate === NEW, job().bidDueDate);
r = await hub(OWN, { op: 'crmdue', jobId: JID, due: OLD + 'T14:00', at: new Date().toISOString(), inboxId: 'LI_dx' });
ok('R5 the CRM lead sync (op crmdue) with the old lead date and a newer stamp → unchanged', r.code === 200 && r.j.unchanged === true && job().bidDueDate === NEW, r.raw);
/* the CRM's own Lead Inbox import (index.html) — the lead the person set must not take the reverted inbox date */
const lead = { id: 'LEADIN-dx', bidDue: NEW + 'T14:00', bidDueManual: true, bidDueBy: 'Demo Owner', bidDueAt: item.bidDueAt, bidDueWas: OLD + 'T14:00' };
let l2 = crmImport(Object.assign({}, it2, { bidDue: OLD + 'T14:00', bidDueWas: NEW + 'T14:00', bidDueManual: true, bidDueAt: item.bidDueAt }), lead);
ok('R6 the CRM\'s Lead Inbox import: a lead date a person set stays when the inbox\'s date is not newer (old e-mail, same stamp)', importSrc.length > 100 && l2.bidDue === NEW + 'T14:00' && l2.bidDueAt === lead.bidDueAt && l2.bidDueWas === lead.bidDueWas, l2);
l2 = crmImport(Object.assign({}, it2, { bidDue: OLD + 'T14:00', bidDueManual: true, bidDueAt: new Date().toISOString() }), lead);
ok('R7 … and a passed date never replaces the person\'s live one, even with a newer stamp', l2.bidDue === NEW + 'T14:00', l2);
/* a stale bid-site page (loaded before the change) saves something else on the job */
r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, page, { notes: 'Gate code 4321.', _baseDue: keyOf(page) })] });
ok('R8 a stale bid-site page (loaded with the old date) saving a note does not put the old date back', job().notes === 'Gate code 4321.' && job().bidDueDate === NEW && job().dueSetAt === setAt1, { d: job().bidDueDate });
/* a stale 📢 sheet (opened before the change, or its draft restored) posts again */
r = await hub(OWN, { op: 'postjob', jobId: JID, title: 'Sample Clinic Reroof', address: '', visibility: 'private', trades: ['Roofing'], due: OLD, dueTime: '14:00', baseDue: OLD + '|14:00' });
ok('R9 a stale 📢 Put on bid portal sheet (still showing the old date) posting again keeps the newer date (logged)', r.code === 200 && job().bidDueDate === NEW && job().bidDueTime === '14:00' && (job().log || []).some(x => /Bid due kept/.test(x.what)), { r: r.raw.slice(0, 300), d: job().bidDueDate });
let back = await staffLoad(JID), hl = (await hubList()).find(x => x.id === JID);
ok('R10 reload (the bid site and the CRM\'s 🏗 Bid portal list) → the person\'s date', back && back.bidDueDate === NEW && hl && hl.due === NEW, { b: back && back.bidDueDate, h: hl && hl.due });

/* the other person paths, each followed by the automatic ones */
const autoRun = async tag => {
  const before = keyOf(job());
  const it = Object.assign({}, item, { rev: 10 + Math.random(), bidDue: OLD + 'T14:00', bidDueManual: true, bidDueAt: ago(200) });
  IB._lib.upsert([Object.assign({}, it)], { id: 'x' + tag, title: 'Sample Clinic Reroof', bidDue: OLD + 'T14:00', addendum: 1, source: 'email' });
  await BPI.draft(it);
  await hub(OWN, { op: 'crmdue', jobId: JID, due: OLD + 'T14:00', at: ago(200), inboxId: 'LI_dx' });
  await hub(OWN, { op: 'crmdue', jobId: JID, due: OLD + 'T14:00', auto: true, inboxId: 'LI_dx' });
  return before === keyOf(job()) && keyOf(await staffLoad(JID)) === before;
};
r = await hub(OWN, { op: 'details', jobId: JID, due: NEW2, dueTime: '10:00' });
ok('R11 📂 Manage → 📝 Details: saved and stamped; the automatic paths and a reload keep it', r.code === 200 && job().bidDueDate === NEW2 && job().dueSetBy === OWN && await autoRun('d'), job().bidDueDate);
r = await hub(OWN, { op: 'postjob', jobId: JID, title: 'Sample Clinic Reroof', address: '', visibility: 'private', trades: ['Roofing'], due: NEW3, dueTime: '10:00', baseDue: NEW2 + '|10:00' });
ok('R12 📢 the sheet with a date the person changed: saved and now stamped as a person\'s (it was not — a Lead Inbox update put the inbox date back); the automatic paths keep it', r.code === 200 && job().bidDueDate === NEW3 && Date.parse(job().dueSetAt) > Date.now() - 60e3 && (job().log || []).some(x => /📢 bid portal sheet/.test(x.what)) && await autoRun('p'), { d: job().bidDueDate, s: job().dueSetAt });
const p2 = await staffLoad(JID);
r = await bid(OWN, 'save', { key: 'jobs', upsert: [Object.assign({}, p2, { bidDueDate: NEW4, bidDueTime: '09:00', _baseDue: keyOf(p2) })] });
ok('R13 the bid site\'s quick ⏰ due edit: saved, stamped; the automatic paths keep it', job().bidDueDate === NEW4 && job().bidDueTime === '09:00' && await autoRun('q'), job().bidDueDate);
/* the job made the old way (posted, never stamped) — a Lead Inbox update put the inbox's date back */
putRow('jobs', 'J_old', { id: 'J_old', title: 'Sample Older Post', status: 'open', visibility: 'private', draft: false, leadInbox: { id: 'LI_old' }, createdBy: 'lead-inbox', createdAt: ago(900), lastPostedAt: ago(800), bidDueDate: NEW, bidDueTime: '' }, { job_id: 'J_old' });
await BPI.draft({ id: 'LI_old', title: 'Sample Older Post', bidDue: OLD, rev: 5, files: [], portal: { jobId: 'J_old', state: 'published' } });
ok('R14 a job a person posted with its own date (no dueSetAt — older posts) keeps it when the Lead Inbox item updates with its old date', rowData('jobs/J_old').bidDueDate === NEW, rowData('jobs/J_old').bidDueDate);

console.log('\nA. automatic sources: only a NEW addendum, a date not passed — stamped, logged, staff told');
let base = Object.assign({}, item, { bidDue: NEW + 'T14:00', addendumCount: 1, addenda: [{ n: 1 }], history: [] });
up = IB._lib.upsert([Object.assign({}, base)], { id: 'add2', title: 'Sample Clinic Reroof', bidDue: NEW2 + 'T14:00', addendum: 2, source: 'email' });
let ia = up.items.find(x => x.id === 'LI_dx');
/* patch BIDDATE (owner 12/14): "a staff correction always wins" — a bid date a person set or confirmed is NOT moved by a new addendum
   any more; the date is kept, the lead is flagged and the history says why, so staff check the addendum themselves. */
ok('A1 a NEW addendum (#2) with a later date on a person-set date: the person\'s date is kept (BIDDATE 12/14), the lead flagged for staff, the history says so', ia.bidDue === NEW + 'T14:00' && ia.bidDueManual === true && /Addendum #2/.test(ia.flag || '') && !up.dueMove && (ia.history || []).some(h => /Addendum #2/.test(h.text) && /Kept bid due/.test(h.text) && /a person set or confirmed/.test(h.text)), { ia, dm: up.dueMove });
up = IB._lib.upsert([Object.assign({}, base)], { id: 'add3', title: 'Sample Clinic Reroof', bidDue: OLD + 'T14:00', addendum: 3, source: 'email' });
ia = up.items.find(x => x.id === 'LI_dx');
ok('A2 a new addendum whose date has already passed does not move it (logged)', ia.bidDue === NEW + 'T14:00' && !up.dueMove && (ia.history || []).some(h => /has passed/.test(h.text)), ia.history);
ok('A3 the rule: addendumMay (old addendum number / passed date / the date a person moved away from)', DS.addendumMay({ addendumCount: 2, bidDue: NEW }, { addendum: 2, bidDue: NEW2 }).ok === false && DS.addendumMay({ addendumCount: 1, bidDue: NEW }, { addendum: 2, bidDue: NEW2 }).ok === true && DS.addendumMay({ addendumCount: 1, bidDue: NEW, bidDueManual: true, bidDueWas: NEW2 }, { addendum: 2, bidDue: NEW2 }).ok === false && DS.addendumMay({}, { addendum: 1, bidDue: DAY(-3) }).ok === false);
/* the addendum's date reaches the job (newer than the person's change) and the CRM lead (stamped as the inbox's, not the person's) */
const jBefore = keyOf(job());
const itA = Object.assign({}, item, { rev: 30, bidDue: DAY(14) + 'T14:00', bidDueManual: true, bidDueBy: 'Addendum #2', bidDueAddendum: 2, bidDueAt: new Date(Math.max(Date.now(), Date.parse(item.bidDueAt)) + 60e3).toISOString() });   /* the addendum came after the person's change */
await BPI.draft(itA);
ok('A4 … the Lead Inbox re-draft moves the bid job to the new addendum\'s date, logged on the job, 🔔 notify mark for staff (subs not told by itself)', job().bidDueDate === DAY(14) && jBefore !== keyOf(job()) && !!job().dueNotify && (job().log || []).some(x => /Addendum #2/.test(x.what)), { d: job().bidDueDate, n: job().dueNotify });
l2 = crmImport(itA, lead);
ok('A5 … the CRM lead takes it, stamped with the inbox\'s time and "Addendum #2" (never the old person stamp)', l2.bidDue === DAY(14) + 'T14:00' && l2.bidDueAt === itA.bidDueAt && l2.bidDueBy === 'Addendum #2', l2);
l2 = crmImport({ bidDue: DAY(20), bidDueWas: '' }, { bidDue: '', bidDueManual: false });
ok('A6 a lead nobody set still follows the Lead Inbox as before', l2.bidDue === DAY(20));
const src = fs.readFileSync(path.join(FN, 'bid-inbox.js'), 'utf8'), al = fs.readFileSync(path.join(FN, '_lib/bid-alerts.js'), 'utf8');
ok('A7 staff are told: afterStore sends the dueMove note (notifySooner with dueWhy → "Bid due date changed (Addendum #n)")', /r\.dueMove && !\(r\.sooner\)/.test(src) && /dueWhy/.test(src) && /Bid due date changed \('/.test(al));
const lite = IB._lib.liteList([Object.assign({}, itA, { status: 'new', receivedAt: ago(1) })]).items[0] || {};
ok('A8 the CRM import gets who set the date and when (?leads=1 lite list: bidDueAt / bidDueBy / bidDueManual / bidDueAddendum)', lite.bidDueAt === itA.bidDueAt && lite.bidDueBy === 'Addendum #2' && lite.bidDueManual === true && lite.bidDueAddendum === 2, lite);

console.log('\nP. the patch script');
const out1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_DUEFIX.py'), path.join(BUILD, 'index.html')]).toString();
ok('P1 patch_DUEFIX.py is idempotent ("already patched")', /already patched/.test(out1), out1);
ok('P2 index.html has the import rule, the sync guard, the 📢 sheet baseDue and the draft guard', HTML.split(MK).length === 2 && /UI\.baseDue = J \?/.test(HTML) && /baseDue: typeof UI\.baseDue === 'string'/.test(HTML) && /var dueOk = /.test(HTML) && /patch DUEFIX: an old \(passed\) lead date/.test(HTML));
ok('P3 no 2026-05-12 fallback / default for a bid due date anywhere in the code (only price-sheet rows)', !/bidDue[A-Za-z]*\s*[:=]\s*['"]2026-05-12/.test(HTML) && !fs.readdirSync(FN).concat(fs.readdirSync(path.join(FN, '_lib')).map(f => '_lib/' + f)).filter(f => /\.js$/.test(f)).some(f => /2026-05-12/.test(fs.readFileSync(path.join(FN, f), 'utf8'))));

const fail = R.filter(x => !x).length;
console.log('\n' + (fail ? 'FAILED ' + fail + ' of ' + R.length : 'ALL ' + R.length + ' PASSED'));
process.exit(fail ? 1 : 0);
