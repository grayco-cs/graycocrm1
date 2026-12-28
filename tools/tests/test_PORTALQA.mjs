// test_PORTALQA.mjs <build-dir> [--no-browser] — patch PORTALQA (owner 12/5: "make sure all portals for subs and customers are actually
// working … test it and make sure it all makes sense and flows within the CRM"). The customer portal and the sub portal, END TO END, with
// the CRM on the other side of the SAME cloud.
// Offline and made-up only: the REAL netlify functions on custportal_world's in-memory Supabase / Resend (nothing leaves this computer,
// no e-mail or text is sent, no live data is read or written); the CRM (index.html) on the offline harness (GC_HARNESS = harness_N.mjs)
// whose gc_kv cloud is kept in step with the functions' (both ways, around every function call), so what the CRM writes the portal reads
// and what the portal writes the CRM files. Clocks: node and both browsers say Monday 2026-12-07 11:00 AM Central (a weekday, daytime);
// the weekend checks move node to Saturday.
//   N. node — the functions, as the customer / the sub / the staff would call them:
//     C1  staff post an estimate to the portal (what _gcEstFlow.post sends: portal-sign request, portalOnly) — in the portal at once, no e-mail
//     C2  the customer opens the link (portal-access open → customer; portal view)        C3  sees the proposal (lines, total) and signs it
//     C4  the PM is told on a weekday (text sent), held on a Saturday (to Monday 8 AM); the office To-Do; the signed copy is a real PDF
//     C5  "✍️ Needs signing" papers (kind doc) → in the portal → signed → a signed copy for the job's Documents
//     C6  invoices: sent / partly paid / paid shown, drafts and sub bills never; an ACCOUNT job's work orders each with their own invoice
//     C7  payment state (balance, Paid) and the card pay link (admin only, https only)   C8  messages both ways (+ unread counts for staff)
//     C9  a customer's photo lands on the RIGHT job (two jobs, one sign-in)              C10 a change order: shown, signed, only approved ones in money
//     C11 every customer / sub link is https://portal.grayco-cs.com                      C12 wrong / revoked / malformed links are refused the same way
//     C13 never a sub name, sub cost, margin / profit, an internal note, or another customer's job (also through a forged projectId / id)
//     S1  a sub is invited (🔗 sub link) / added to a job (weekday only)                 S2  the sub opens it: only their own jobs, scope, schedule, docs
//     S3  the sub sends an invoice → the staff sync sees it on the right job               S5  the sub signs the agreement, sends a COI and a W-9
//     S6  messages both ways (staff ↔ sub)                                                S7  never the contract price, another sub, the customer's money or profit
//   B. browsers — the CRM (desk, admin) + the customer portal (phone) + the sub portal (phone), all on the one cloud:
//     B1  📤 _gcEstFlow.post (portalOnly) → the customer's phone shows it under ✍️ → signs → the CRM (AUTO5 pull): Signed, active, the contract
//         amount (CAREADER green: "📄 from"), the signed copy in the job's 📂 Documents, the office To-Do; a "✍️ Needs signing" paper the same way
//     B2  messages: the customer writes on the phone → the CRM job's 💬 thread shows it; the CRM answers → the phone shows it
//     B3  the sub's phone: their job, scope; ✍️ signs the agreement; 🧾 sends an invoice; 📄 COI → the CRM files them (Sub Invoices on the job,
//         the sub's record) on its next sync
//     B4  no page errors, no blocking dialogs, no sideways scroll on the phones, no call to anything but the local functions
const NOB = process.argv.includes('--no-browser');
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || '.');
const FN = path.join(BUILD, 'netlify/functions');
let pass = 0, fail = 0; const FAILS = [];
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; FAILS.push(m); console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clone = v => JSON.parse(JSON.stringify(v));

/* ═════ the clock: one shifted Date for node (new Date(), Date.now(), Date()) — the world's setAt moves it ═════ */
const RD = Date;
{ function SD(...a){ if (!new.target) return new RD(SD.now()).toString(); return a.length ? new RD(...a) : new RD(SD.now()); }
  SD.prototype = RD.prototype; SD.now = RD.now.bind(RD); SD.parse = RD.parse; SD.UTC = RD.UTC; globalThis.Date = SD; }
const W = await import(pathToFileURL(path.join(BUILD, 'tools/tests/custportal_world.mjs')).href);
const MONDAY = '2026-12-07T17:00:00Z', SATURDAY = '2026-12-12T16:00:00Z';   /* 11:00 AM / 10:00 AM Central */
W.setAt(MONDAY);
const fnMod = n => require(path.join(FN, n + '.js'));
function resetAll(){
  W.resetCaches();
  try { fnMod('portal-access')._core._reset(); } catch (e) {}
  try { fnMod('portal-plus')._x9._reset(); } catch (e) {}
  try { fnMod('subportal')._hub.poCacheClear(); } catch (e) {}
}

/* ═════ the made-up company (role-picked accounts — the harness's sign-ins) ═════ */
const ADMIN = 'wjohnson@grayco-cs.com', OFFICE = 'office@grayco-cs.com', PMM = 'pm@grayco-cs.com', EST = 'sbiffle@grayco-cs.com';
const AUTH = { [ADMIN]: 'Bearer qa-admin', [OFFICE]: 'Bearer qa-office', [PMM]: 'Bearer qa-pm', [EST]: 'Bearer qa-est' };
Object.entries(AUTH).forEach(([e, a]) => { W.STAFF_TOKENS[a] = e; });
const STAFF = who => ({ authorization: AUTH[who], origin: 'https://crm.grayco-cs.com' });
const Q = {
  cust: { id: 'CUQA', name: 'Quinn Sample', firstName: 'Quinn', email: 'quinn.sample@example.com', phone: '901-555-0161', address: '77 Sample Ln, Memphis, TN 38117' },
  cust2: { id: 'CUQB', name: 'Robin Other', firstName: 'Robin', email: 'robin.other@example.com', phone: '901-555-0162' },
  sub: { id: 'SUBQA1', name: 'Quartz Tile Co', company: 'Quartz Tile Co', contact: 'Tess Tiler', phone: '901-555-0171', email: 'tess@quartztile.test', isSub: true, trade: 'Tile', w9: false, coi: false },
  sub2: { id: 'SUBQA2', name: 'Plumb Right LLC', company: 'Plumb Right LLC', contact: 'Paul Pipe', phone: '901-555-0172', email: 'paul@plumbright.test', isSub: true, trade: 'Plumbing' },
  link: W.tok(), link2: W.tok(), linkAcct: W.tok(), linkOther: W.tok(), revoked: W.tok(), subLink: W.tok(), sub2Link: W.tok(),
  pid: 'PQA1', pid2: 'PQA2', acct: 'PQAACCT', other: 'PQAOTHER',
  subPrice: 7345.67, sub2Price: 3999.01, internal: 'QA-INTERNAL margin note', estCost: 9100, estCharge: 14250
};
const USERS = [
  { id: 'u-own', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true, phone: '901-555-0100' },
  { id: 'u-off', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: PMM, role: 'Project Manager', phone: '901-555-0142', active: true },
  { id: 'u-est', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }];
const now0 = () => new Date().toISOString();
function qaWorld(){
  W.setAt(MONDAY);
  W.seedSample({ crmDocs: false, photos: 4 });
  const day = d => '2026-12-0' + d;
  const job = (id, o) => Object.assign({ id, client: Q.cust.name, customerId: Q.cust.id, clientEmail: Q.cust.email, clientPhone: Q.cust.phone, pm: 'Demo PM', type: 'Residential Remodel', created: day(1), updatedAt: day(1) + 'T12:00:00Z' }, o);
  const P1 = job(Q.pid, { name: 'Quinn Sample — Hall bath', address: Q.cust.address, autoPO: 'Q1001', status: 'bidding', contract: '', internalNotes: Q.internal, notes: Q.internal, costTotal: Q.estCost, margin: 36,
    subs: [{ id: 'r1', subId: Q.sub.id, name: Q.sub.name, trade: 'Tile', bidAmt: Q.subPrice, status: 'Awarded', notes: 'internal: fast' }, { id: 'r2', subId: Q.sub2.id, name: Q.sub2.name, trade: 'Plumbing', bidAmt: Q.sub2Price, status: 'Awarded' }],
    schedPlan: { steps: [{ id: 'q1', name: 'Demo the old tub', date: '2026-12-14', portal: true }, { id: 'q2', name: 'Tile walls', date: '2026-12-16', end: '2026-12-18', portal: true }] } });
  const P2 = job(Q.pid2, { name: 'Quinn Sample — Deck stain', address: '79 Sample Ln, Memphis, TN 38117', autoPO: 'Q1002', status: 'active', contract: 2400 });
  const PA = job(Q.acct, { name: 'Sample Court Apartments — account', client: 'Sample Court Apartments', customerId: 'CUQC', clientEmail: 'manager@samplecourt.test', address: '500 Sample Ct, Memphis, TN 38118', autoPO: 'Q2000', status: 'active',
    acctJob: true, acctSince: day(1), type: 'Commercial Maintenance', workOrders: [
      { id: 'WO-1', title: 'Leaky faucet — unit 4B', unit: '4B', status: 'done', price: 185, createdAt: day(2) + 'T12:00:00Z', notes: 'QA-INTERNAL crew note', crew: 'Carl Crew' },
      { id: 'WO-2', title: 'Replace GFCI — unit 7A', unit: '7A', status: 'done', price: 140, createdAt: day(2) + 'T13:00:00Z' },
      { id: 'WO-3', title: 'Patch drywall — hallway', status: 'scheduled', price: 650, schedDate: '2026-12-09', createdAt: day(3) + 'T12:00:00Z' }] });
  const PO = { id: Q.other, name: 'Robin Other — Fence', client: Q.cust2.name, customerId: Q.cust2.id, clientEmail: Q.cust2.email, address: '1 Elsewhere Rd, Bartlett, TN 38134', autoPO: 'Q3000', pm: 'Demo PM', status: 'active', contract: 5150,
    subs: [{ id: 'r3', subId: Q.sub2.id, name: Q.sub2.name, trade: 'Plumbing', bidAmt: 1111.11, status: 'Awarded' }] };
  W.put('projects', W.get('projects').concat([P1, P2, PA, PO]));
  W.put('users', W.get('users').concat(USERS));
  W.put('customers', W.get('customers').concat([Q.cust, Q.cust2, { id: 'CUQC', name: 'Sample Court Apartments', email: 'manager@samplecourt.test', type: 'Property manager' }]));
  W.put('subs', W.get('subs').concat([Q.sub, Q.sub2]));
  W.put('vendors', [Q.sub, Q.sub2]);
  W.put('estimates', W.get('estimates').concat([{ id: 'EQA1', pid: Q.pid, name: 'Hall bath', num: '3001', status: 'Draft', totalCharge: Q.estCharge, totalCost: Q.estCost, margin: 36.1, date: day(4), createdAt: day(4) + 'T12:00:00Z',
    notes: 'INTERNAL: ' + Q.sub.name + ' at cost', scope: { text: 'New tub, tile walls, vanity.' },
    lines: [{ id: 'b1', cat: 'Demolition', desc: 'Remove the old tub and tile', qty: 1, cost: 900, charge: 1500 }, { id: 'b2', cat: 'Tile', desc: 'Tile the tub walls', qty: 1, cost: 5200, charge: 8250, sub: Q.sub.name }, { id: 'b3', cat: 'Plumbing', desc: 'New tub and valve', qty: 1, cost: 3000, charge: 4500 }] }]));
  W.put('invs', W.get('invs').concat([
    { id: 'IQA1', pid: Q.pid2, po: 'Q1002', invNum: '3101', type: 'client', drawType: 'Deposit', amt: 1200, status: 'Sent', date: day(2), dueDate: '2026-12-17', emailedAt: day(2) + 'T15:00:00Z' },
    { id: 'IQA2', pid: Q.pid2, po: 'Q1002', invNum: '3102', type: 'client', drawType: 'Progress draw', amt: 800, partialPaid: 300, status: 'partial',   /* the CRM's payment ledger: a part payment */ date: day(3), dueDate: '2026-12-18', emailedAt: day(3) + 'T15:00:00Z' },
    { id: 'IQA3', pid: Q.pid2, po: 'Q1002', invNum: '3103', type: 'client', drawType: 'Final', amt: 400, status: 'Draft', date: day(4) },
    { id: 'IQAS', pid: Q.pid2, type: 'sub', sub: Q.sub.name, subId: Q.sub.id, amt: 640.5, status: 'received', invNum: 'QT-9' },
    { id: 'IQAW1', pid: Q.acct, po: 'Q2000', invNum: '3201', type: 'client', woId: 'WO-1', woTitle: 'Leaky faucet — unit 4B', amt: 185, status: 'Sent', date: day(4), emailedAt: day(4) + 'T15:00:00Z' },
    { id: 'IQAW2', pid: Q.acct, po: 'Q2000', invNum: '3202', type: 'client', woId: 'WO-2', woTitle: 'Replace GFCI — unit 7A', amt: 140, status: 'Paid', paidDate: day(5), date: day(4), emailedAt: day(4) + 'T15:00:00Z' },
    { id: 'IQAW3', pid: Q.acct, po: 'Q2000', invNum: '3203', type: 'client', woId: 'WO-3', woTitle: 'Patch drywall — hallway', amt: 650, status: 'Draft', date: day(5) },
    { id: 'IQAO', pid: Q.other, invNum: '3301', type: 'client', amt: 5150, status: 'Sent', date: day(4) }]));
  W.put('projectDocs', W.get('projectDocs').concat([
    { id: 'DQAPLAN', pid: Q.pid, name: 'Hall bath plan.pdf', cat: 'Plans/Drawings', type: 'application/pdf', ref: W.storeFile(W.pdfOf('Hall bath plan', ['Tile layout']), 'pdf', 'application/pdf'), uploadedAt: day(4) + 'T12:00:00Z' },
    { id: 'DQASUBAGR', pid: Q.pid, name: 'Subcontract — ' + Q.sub2.name + '.pdf', cat: 'Sub Agreements', type: 'application/pdf', ref: W.storeFile(W.pdfOf('Sub agreement', [Q.sub2.name, '$' + Q.sub2Price]), 'pdf', 'application/pdf'), uploadedAt: day(4) + 'T12:00:00Z' }]));
  W.put('schedule', W.get('schedule').concat([{ id: 'scq1', pid: Q.pid, subId: Q.sub.id, task: 'Tile walls', date: '2026-12-16', title: 'Tile walls' }, { id: 'scq2', pid: Q.pid, subId: Q.sub2.id, task: 'Set the tub', date: '2026-12-15', title: 'Set the tub' }]));
  W.put('gc_portal_gate', W.get('gc_portal_gate').concat([{ id: 'e:EQA1', pid: Q.pid, st: 'approved' }]));
  const T = n => W.TABLES[n] || (W.TABLES[n] = []);
  T('gc_staff').push(...USERS.map(u => ({ email: u.email, name: u.name, role: /admin/i.test(u.role) ? 'admin' : /office/i.test(u.role) ? 'office' : 'staff', active: true })));
  const at = '2026-12-01T12:00:00Z';
  T('gc_portal').push({ token: Q.link, project_id: Q.pid, revoked: false, created_at: at }, { token: Q.link2, project_id: Q.pid2, revoked: false, created_at: at },
    { token: Q.linkAcct, project_id: Q.acct, revoked: false, created_at: at }, { token: Q.linkOther, project_id: Q.other, revoked: false, created_at: at },
    { token: Q.revoked, project_id: Q.pid, revoked: true, created_at: '2026-11-01T12:00:00Z' });
  T('gc_sub_link').push({ token: Q.subLink, sub_id: Q.sub.id, revoked: false, created_at: at }, { token: Q.sub2Link, sub_id: Q.sub2.id, revoked: false, created_at: at });
  T('gc_sub_scope').push({ id: 'SCQ1', sub_id: Q.sub.id, project_id: Q.pid, kind: 'scope', status: 'published', version: 1, title: 'Tile — hall bath', total: Q.subPrice, updated_at: at,
    data: { lines: [{ room: 'Bath', desc: 'Tile the tub walls to the ceiling', qty: 96, unit: 'SF' }], included: 'Tile, thinset, grout, Schluter edge.', excluded: 'Plumbing, paint.', matGc: 'Tile and grout delivered to the garage.', matSub: 'Thinset, tools.', start: '2026-12-16', end: '2026-12-18' } },
    { id: 'SCQ2', sub_id: Q.sub2.id, project_id: Q.pid, kind: 'scope', status: 'published', version: 1, title: 'Plumbing — hall bath', total: Q.sub2Price, updated_at: at, data: { lines: [{ desc: 'Set the tub, new valve' }] } });
  resetAll(); W.RESEND.length = 0;
}

/* ═════ calling the functions as the people do ═════ */
const call = (fn, body, hd) => W.handlerCall(fn, body, hd);
const asCust = (tok, fn, body) => call(fn, body, { 'x-portal-token': tok });
const asSess = (sess, fn, body) => call(fn, body, { 'x-portal-session': sess });
const asStaff = (who, fn, body) => call(fn, body, STAFF(who));
const signBody = (id, name) => ({ action: 'sign', id, name, agree: true, esignConsent: { agree: true, version: 'v1', at: now0() }, strokes: [[[10, 10], [60, 40], [90, 20]]] });
const LEAKWORDS = () => [Q.sub.name, Q.sub2.name, 'Quartz', 'Plumb Right', 'Tess', String(Q.subPrice), '7,345', String(Q.sub2Price), '3,999', 'QA-INTERNAL', 'INTERNAL', 'margin', 'costTotal', 'totalCost', '9100', '9,100', 'profit', 'Robin Other', Q.other, 'Q3000', 'QT-9', '640.5'];
const leaks = (o, extra) => { const j = JSON.stringify(o).toLowerCase(); return LEAKWORDS().concat(extra || []).filter(w => j.includes(String(w).toLowerCase())); };
const mailsTo = who => W.RESEND.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(String(who).toLowerCase()));
const kvList = k => W.get(k) || [];

/* ════════════════════════════════════════ N. node ════════════════════════════════════════ */
async function partN(){
  console.log('N. the functions');
  qaWorld();
  const ST = require(path.join(FN, '_lib/signtext.js'));
  const TX = []; const origNotify = ST._deps.notify; ST._deps.notify = async o => { TX.push(o); return { sent: 1 }; };
  try {
  /* ── C1 ── */
  console.log(' customer');
  const reqBody = { action: 'request', projectId: Q.pid, kind: 'estimate', refId: 'EQA1', title: 'Proposal & Contract — Hall bath', amount: Q.estCharge,
    lines: [{ l: 'Remove the old tub and tile', r: '$1,500.00' }, { l: 'Tile the tub walls', r: '$8,250.00' }, { l: 'New tub and valve', r: '$4,500.00' }], portalOnly: true, note: 'Please review your proposal. Sign it here when you are ready.' };
  let r = await asStaff(EST, 'portal-sign', reqBody);
  const estReq = r.data.id;
  ok(r.data.ok && estReq, 'C1 the estimator posts the estimate to the portal (portal-sign request, portalOnly — what 📤 _gcEstFlow.post sends)', r.data);
  ok(W.RESEND.length === 0, 'C1 portal only: no e-mail and no text to the customer', W.RESEND.map(m => m.subject));
  const aq = JSON.stringify(W.get('gc_approval_queue') || W.get('gc_approvals') || []);
  ok(!aq.includes('EQA1'), 'C1 portal only: nothing waiting on ✅ Approvals to be e-mailed', aq.slice(0, 300));
  r = await asStaff(EST, 'portal-sign', Object.assign({}, reqBody));
  ok(r.data.ok && (r.data.id === estReq || r.data.already || r.data.same), 'C1 posting the same estimate again does not make a second paper to sign', r.data);
  ok(kvList('gc_sign_requests').filter(x => x.refId === 'EQA1' && x.status === 'pending').length === 1, 'C1 one pending "Proposal & Contract" on the job', kvList('gc_sign_requests').filter(x => x.refId === 'EQA1'));

  /* ── C2 ── */
  r = await asCust(Q.link, 'portal-access', { action: 'open' });
  ok(r.status === 200 && r.data.kind === 'customer', 'C2 the customer\'s link opens the portal as a customer (portal-access open)', r.data);
  const view = (await asCust(Q.link, 'portal', { action: 'view' })).data;
  ok(view.ok && view.job && view.job.name === 'Quinn Sample — Hall bath' && view.customer.firstName === 'Quinn', 'C2 the portal: the customer\'s own job', view.job);
  ok(view.pm && view.pm.name === 'Demo PM' && view.pm.phone, 'C2 the PM card: Demo PM and a phone', view.pm);

  /* ── C3 ── */
  let sv = (await asCust(Q.link, 'portal-sign', { action: 'view' })).data;
  let it = (sv.items || []).find(x => x.id === estReq);
  ok(it && it.status === 'pending' && it.kind === 'estimate' && it.amount === Q.estCharge && (it.lines || []).length === 3, 'C3 the customer sees the proposal under ✍️ (3 lines, the total)', it);
  ok(!leaks(sv).length, 'C3 …and nothing internal (no sub, cost or margin) in what the signing page gets', leaks(sv));
  r = await asCust(Q.link, 'portal-sign', Object.assign(signBody(estReq, 'Quinn Sample'), { esignConsent: undefined }));
  ok(r.status === 400 && /electronic/i.test(r.data.error), 'C3 no E-SIGN consent → not signed (a clear message)', r.data);
  r = await asCust(Q.link, 'portal-sign', signBody(estReq, 'Quinn Sample'));
  ok(r.data.ok && r.data.copy, 'C3 the customer signs (typed name, drawn signature, E-SIGN consent) → a signed copy', r.data);
  /* ── C4 ── */
  ok(r.data.pmText === 'sent' && TX.length === 1 && TX[0].only && TX[0].only[0] === PMM && /Quinn Sample signed/.test(TX[0].text) && new RegExp('#job=' + Q.pid).test(TX[0].link), 'C4 a weekday: the job\'s PM (by the job, not a name list) gets the GrayCo text at once, with the CRM job link', { r: r.data, tx: TX[0] });
  ok(mailsTo(PMM).some(m => /\bSigned: Estimate/.test(m.subject)), 'C4 …and the PM\'s e-mail', W.RESEND.map(m => m.subject));
  const sr = kvList('gc_sign_requests').find(x => x.id === estReq);
  ok(sr.status === 'signed' && sr.signed && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(sr.signed.docRef) && W.FILES[sr.signed.docRef.slice(13)].bytes.slice(0, 5).toString() === '%PDF-', 'C4 the signed copy is a real PDF in file storage (what the CRM files into the job\'s Documents)', sr.signed && sr.signed.docRef);
  const todos = kvList('gc_office_tasks').map(t => t.label);
  ok(todos.some(l => /^✍️ Quinn Sample signed the estimate — /.test(l)), 'C4 the office hears it (an office To-Do "✍️ Quinn Sample signed the estimate — …")', todos);
  r = await asCust(Q.link, 'portal-sign', signBody(estReq, 'Quinn Sample'));
  ok(r.status === 409 && /already signed/i.test(r.data.error), 'C4 signing twice → "You already signed this one."', r.data);
  /* the weekend hold: a paper signed on a Saturday → the PM text waits for Monday 8 AM */
  W.setAt(SATURDAY); resetAll();
  const wk = await asStaff(PMM, 'portal-sign', { action: 'request', projectId: Q.pid, kind: 'doc', refId: 'QA_LEAD', title: 'Lead-safe pamphlet acknowledgment', docRef: W.storeFile(W.pdfOf('Lead pamphlet', ['Owner signature ____']), 'pdf', 'application/pdf'), docName: 'Lead pamphlet.pdf', portalOnly: true });
  const sgw = await asCust(Q.link, 'portal-sign', signBody(wk.data.id, 'Quinn Sample'));
  const held = (await ST._deps.kvListRead(ST.KEY) || []).filter(x => x.status === 'held');
  ok(sgw.data.ok && sgw.data.pmText === 'held' && TX.length === 1 && held.length === 1 && held[0].dueAt === '2026-12-14T14:00:00.000Z', 'C4 a Saturday: the PM text is held to Monday 8:00 AM Central (no weekend notification)', { r: sgw.data, held });
  W.setAt(MONDAY); resetAll();

  /* ── C5: "✍️ Needs signing" (a paper on the job) ── */
  const papRef = W.storeFile(W.pdfOf('Material selection sheet', ['Tile: white subway', 'Owner signature ____']), 'pdf', 'application/pdf');
  r = await asStaff(PMM, 'portal-sign', { action: 'request', projectId: Q.pid, kind: 'doc', refId: 'QA_SEL', title: 'Material selections — Hall bath', docRef: papRef, docName: 'Material selections.pdf', portalOnly: true });
  const papReq = r.data.id;
  ok(r.data.ok && papReq, 'C5 "✍️ Send to portal for signing" (kind doc, its PDF) → the request', r.data);
  sv = (await asCust(Q.link, 'portal-sign', { action: 'view' })).data; it = (sv.items || []).find(x => x.id === papReq);
  ok(it && it.status === 'pending' && /^https:\/\//.test(it.doc || it.url || ''), 'C5 the customer sees it with its PDF (https link)', it);
  const cj = (await asCust(Q.link, 'portal-access', { action: 'c-jobs' })).data;
  ok(cj.ok && (cj.jobs || []).some(j => j.id === Q.pid && j.toSign >= 1), 'C5 the job switcher says "✍️ N to sign"', cj.jobs);
  r = await asCust(Q.link, 'portal-sign', signBody(papReq, 'Quinn Sample'));
  const pr2 = kvList('gc_sign_requests').find(x => x.id === papReq);
  ok(r.data.ok && pr2.status === 'signed' && / - Other - Material selections[^-]* - SIGNED - \d{4}-\d\d-\d\d\.pdf$/.test(pr2.signed.docName), 'C5 signed → "Signed document — Material selections …pdf" (the CRM files it into the job\'s Documents)', pr2.signed && pr2.signed.docName);
  sv = (await asCust(Q.link, 'portal-sign', { action: 'view' })).data; it = (sv.items || []).find(x => x.id === papReq);
  ok(it && it.status === 'signed' && /^https:\/\//.test(it.signedUrl || it.copy || (it.signed && it.signed.url) || ''), 'C5 the customer\'s copy: "Open my signed copy"', it);

  /* ── C6 / C7: invoices and pay state ── */
  const v2 = (await asCust(Q.link2, 'portal', { action: 'view' })).data;
  const inv = (v2.money && v2.money.invoices) || [];
  const byNum = n => inv.find(i => i.number === n) || null;
  ok(byNum('3101') && byNum('3102') && !byNum('3103'), 'C6 the deck job: the sent deposit + progress invoices shown, the draft final not', inv.map(i => [i.number, i.status]));
  ok(!inv.some(i => /QT-9/.test(JSON.stringify(i))) && !leaks(v2).length, 'C6 a sub\'s bill on the job is never in the portal (nor anything internal)', leaks(v2));
  ok(byNum('3102') && byNum('3102').balance === 500 && byNum('3101').balance === 1200, 'C7 the balance: $1,200 due on the deposit, $500 left on the part-paid progress draw', inv.map(i => [i.number, i.amount, i.balance, i.status]));
  ok(byNum('3102') && byNum('3102').status === 'Partly paid', 'C7 a part-paid invoice says "Partly paid" (was "Sent" with the full amount)', byNum('3102'));
  ok(v2.money.paid === 300 && v2.money.due === 1700, 'C7 "Paid so far" $300 and "Balance due now" $1,700 agree with the invoices', [v2.money.paid, v2.money.due]);
  const ip = await asCust(Q.link2, 'portal', { action: 'invoice', id: 'IQA1' });
  ok(ip.data.ok && /3101|INV-Q1002/.test(ip.data.html) && /1,200\.00/.test(ip.data.html), 'C6 📄 Open invoice → the CRM\'s own invoice page for THAT invoice', ip.data.number);
  for (const [id, why] of [['IQA3', 'a draft'], ['IQAS', 'a sub\'s bill'], ['IQAO', 'another customer\'s invoice'], ['IQAW1', 'another job\'s invoice']]) {
    const x = await asCust(Q.link2, 'portal', { action: 'invoice', id });
    ok(x.status === 404 && !x.data.html, 'C6/C13 asking for ' + why + ' by its id → "That invoice is not in your portal."', x.data);
  }
  const va = (await asCust(Q.linkAcct, 'portal', { action: 'view' })).data;
  const wos = va.workOrders || [];
  const w1 = wos.find(w => w.id === 'WO-1') || {}, w2 = wos.find(w => w.id === 'WO-2') || {}, w3 = wos.find(w => w.id === 'WO-3') || {};
  ok(w1.status === 'Invoiced' && (w1.invoices || [])[0] && w1.invoices[0].number === '3201' && w2.status === 'Paid' && w3.status === 'Scheduled' && !(w3.invoices || []).length, 'C6 an ACCOUNT job: each work order separately — WO-1 Invoiced #3201, WO-2 Paid, WO-3 Scheduled (its draft invoice not shown)', wos.map(w => [w.id, w.status, (w.invoices || []).map(i => i.number)]));
  ok(va.money.invoices.filter(i => i.woId).map(i => i.woId).sort().join() === 'WO-1,WO-2' && va.money.invoices.every(i => !i.woId || i.woTitle), 'C6 …the account\'s invoices each name their work order (and the draft is not there)', va.money.invoices.map(i => [i.number, i.woId, i.woTitle]));
  ok(!/QA-INTERNAL|Carl Crew|price/i.test(JSON.stringify(wos)), 'C6 …a work order shows no note, crew or un-invoiced price', JSON.stringify(wos).slice(0, 300));
  ok(v2.payCard === null, 'C7 no card pay link until an admin sets one', v2.payCard);
  r = await asStaff(PMM, 'portal', { action: 'settings', set: { card: { url: 'https://pay.example.test/grayco', note: 'Card payments add 3%' } } });
  ok(r.status === 403, 'C7 a PM cannot set the card pay link (admins only, by role)', r.data);
  r = await asStaff(ADMIN, 'portal', { action: 'settings', set: { card: { url: 'http://pay.example.test/x' } } });
  ok(r.status === 400, 'C7 a pay link that is not https:// is refused', r.data);
  r = await asStaff(ADMIN, 'portal', { action: 'settings', set: { card: { url: 'https://pay.example.test/grayco', note: 'Card payments add 3%' } } });
  resetAll();
  const v2b = (await asCust(Q.link2, 'portal', { action: 'view' })).data;
  ok(r.data.ok && v2b.payCard && v2b.payCard.url === 'https://pay.example.test/grayco' && !('by' in v2b.payCard), 'C7 the admin\'s pay link shows on the portal (url + note; never who set it)', v2b.payCard);

  /* ── C8: messages both ways ── */
  r = await asCust(Q.link, 'portal-access', { action: 'c-send', projectId: Q.pid, text: 'QA: can the tile go to the ceiling?' });
  ok(r.data.ok && r.data.pmTold === true, 'C8 the customer writes → saved, the job\'s PM is told', r.data);
  let sy = (await asStaff(PMM, 'portal-access', { action: 's-sync' })).data;
  ok(sy.ok && sy.unread[Q.pid] && sy.unread[Q.pid].c === 1, 'C8 the CRM\'s sync counts 1 unread customer message on that job', sy.unread && sy.unread[Q.pid]);
  let th = (await asStaff(PMM, 'portal-access', { action: 's-thread', projectId: Q.pid, party: 'c' })).data;
  ok(th.ok && (th.messages || th.items || []).some(m => /tile go to the ceiling/.test(m.text)), 'C8 the job\'s 💬 customer thread in the CRM shows it', th);
  r = await asStaff(PMM, 'portal-access', { action: 's-send', projectId: Q.pid, party: 'c', text: 'QA: yes — to the ceiling, same price.' });
  ok(r.data.ok, 'C8 the PM answers from the CRM', r.data);
  th = (await asCust(Q.link, 'portal-access', { action: 'c-msgs', projectId: Q.pid })).data;
  const cm = th.messages || th.items || [];
  ok(cm.some(m => /same price/.test(m.text) && (m.side === 'gc' || m.mine === false)) && cm.some(m => /ceiling\?/.test(m.text)), 'C8 the customer sees both (theirs and the answer)', cm.map(m => [m.side || m.who, m.text]));
  sy = (await asStaff(PMM, 'portal-access', { action: 's-sync' })).data;
  ok(!(sy.unread[Q.pid] && sy.unread[Q.pid].c), 'C8 opening the thread in the CRM marked it read', sy.unread && sy.unread[Q.pid]);
  th = (await asCust(Q.link, 'portal-access', { action: 'c-msgs', projectId: Q.other })).data;
  ok(!th.ok && !JSON.stringify(th).includes('Robin'), 'C13 the customer cannot read another customer\'s thread by naming its job', th);

  /* ── C9: uploads land on the right job ── */
  const jpg = fs.readFileSync(path.join(BUILD, 'portal-icon-192.png'));
  const before = kvList('gc_photos').length;
  r = await asCust(Q.link2, 'portal', { action: 'photo-add', name: 'deck.png', type: 'image/png', data: 'data:image/png;base64,' + jpg.toString('base64') });
  const added = kvList('gc_photos').slice(before);
  ok(r.data.ok && added.length === 1 && added[0].jobId === Q.pid2 && added[0].source === 'customer' && /Quinn Sample \(customer\)/.test(added[0].by), 'C9 a photo from the deck job\'s link lands on the deck job (GrayCo Photos, "Quinn Sample (customer)")', { r: r.data, added });
  r = await asCust(Q.link2, 'portal', { action: 'photo-add', projectId: Q.other, name: 'x.png', type: 'image/png', data: 'data:image/png;base64,' + jpg.toString('base64') });
  const added2 = kvList('gc_photos').slice(before + 1);
  ok(!added2.some(x => x.jobId === Q.other), 'C9/C13 naming another customer\'s job does not put a photo there', added2.map(x => x.jobId));

  /* ── C10: change orders ── */
  W.put('changeOrders', [{ id: 'COQA1', pid: Q.pid, num: 1, desc: 'Niche in the tub wall', amt: 450, status: 'pending', date: '2026-12-07' }]);
  r = await asStaff(PMM, 'portal-sign', { action: 'request', projectId: Q.pid, kind: 'change_order', refId: 'COQA1', title: 'Change order #1 — Niche in the tub wall', amount: 450, lines: [{ l: 'Tile niche 12 × 24', r: '+$450.00' }], portalOnly: true });
  const coReq = r.data.id;
  sv = (await asCust(Q.link, 'portal-sign', { action: 'view' })).data; it = (sv.items || []).find(x => x.id === coReq);
  ok(it && it.kind === 'change_order' && it.amount === 450, 'C10 the change order is in the portal to sign', it);
  r = await asCust(Q.link, 'portal-sign', signBody(coReq, 'Quinn Sample'));
  ok(r.data.ok && kvList('gc_sign_requests').find(x => x.id === coReq).status === 'signed', 'C10 the customer signs it (the CRM marks the CO approved on its next pull — B1)', r.data);

  /* ── C11: every link is portal.grayco-cs.com ── */
  const C = fnMod('portal')._core, PA = fnMod('portal-access')._core;
  ok(C.linkFor(null, 'X'.repeat(43)) === 'https://portal.grayco-cs.com/#t=' + 'X'.repeat(43) && PA.linkFor('Y'.repeat(43)).startsWith('https://portal.grayco-cs.com/'), 'C11 the customer link and the sub link: https://portal.grayco-cs.com', [C.linkFor(null, 'X'.repeat(43)), PA.linkFor('Y'.repeat(43))]);
  r = await asStaff(PMM, 'portal-access', { action: 's-link', subId: Q.sub.id, op: 'create' });
  ok(r.data.ok && /^https:\/\/portal\.grayco-cs\.com\/#/.test(r.data.url), 'C11 🔗 the sub\'s portal link from the CRM', r.data.url && r.data.url.replace(/[A-Za-z0-9_-]{30,}/, '…'));
  /* every e-mail the functions wrote in this run (none went out: the fake Resend) */
  const urls = W.RESEND.flatMap(m => (String(m.html || '').match(/https?:\/\/[^"'<> ]+/g) || []));
  const bad = urls.filter(u => /portal/i.test(u) && !/^https:\/\/portal\.grayco-cs\.com\//.test(u) && !/grayco-cs\.com\/(privacy|terms|sms-consent|portal-terms)/.test(u));
  ok(!bad.length, 'C11 no portal link in any e-mail points anywhere but https://portal.grayco-cs.com (no crm.…/portal.html, no netlify.app)', bad.slice(0, 5));

  /* ── C12: wrong / revoked / malformed links ── */
  const NA = fnMod('portal')._core.NOT_ACTIVE;
  for (const [t, why] of [[W.tok(), 'an unknown link'], [Q.revoked, 'a revoked (old) link'], ['short', 'a malformed link'], ['', 'no link']]) {
    const a = await asCust(t, 'portal', { action: 'view' }), b = await asCust(t, 'portal-sign', { action: 'view' }), c = await asCust(t, 'portal-access', { action: 'open' });
    ok(a.status === 404 && a.data.error === NA && !a.data.job && b.status === 404 && !b.data.items && c.status === 404 && !c.data.kind, 'C12 ' + why + ' → the same plain "' + NA.slice(0, 40) + '…" (404), no job, no papers', [a.status, b.status, c.status, a.data.error]);
  }
  const s0 = await asSess(W.tok(), 'portal-access', { action: 'c-jobs' });
  ok(s0.status === 404 && !s0.data.jobs, 'C12 a made-up sign-in session → refused (no jobs)', s0.data);
  const wr = await asCust(Q.link, 'portal-sign', signBody('sr_' + Q.other + '_x', 'Quinn Sample'));
  ok(wr.status === 404 || wr.status === 400, 'C12 signing a paper that is not on your job → refused', wr.data);

  /* ── C13: never sub / cost / profit / another customer ── */
  const all = [view, v2, va, (await asCust(Q.link, 'portal', { action: 'photos' })).data, (await asCust(Q.link, 'portal-sign', { action: 'view' })).data, (await asCust(Q.link, 'portal-access', { action: 'c-jobs' })).data,
    (await asCust(Q.link, 'portal-access', { action: 'c-msgs', projectId: Q.pid })).data, (await asCust(Q.link, 'portal', { action: 'crew', op: 'state' })).data];
  ok(all.every(x => !leaks(x).length), 'C13 view / photos / papers / jobs / messages / crew: no sub name, sub price, cost, margin, profit, internal note or another customer', all.map(leaks));
  const vforged = (await asCust(Q.link, 'portal', { action: 'view', projectId: Q.other })).data;
  ok(vforged.job && vforged.job.name === 'Quinn Sample — Hall bath', 'C13 a forged projectId in the body is ignored (the link decides the job)', vforged.job && vforged.job.name);
  const cjobs = (await asCust(Q.link, 'portal-access', { action: 'c-jobs' })).data;
  ok((cjobs.jobs || []).every(j => j.id !== Q.other), 'C13 the job list never has another customer\'s job', (cjobs.jobs || []).map(j => j.id));

  /* ══ the sub ══ */
  console.log(' sub');
  /* S1 */
  r = await asStaff(PMM, 'portal-access', { action: 's-job-added', subId: Q.sub.id, projectId: Q.pid });
  ok(r.data.ok, 'S1 "You were added to this job" (the CRM\'s award) answers', r.data);
  W.setAt(SATURDAY); resetAll();
  r = await asStaff(PMM, 'portal-access', { action: 's-job-added', subId: Q.sub2.id, projectId: Q.pid });
  ok(r.data.ok && r.data.sent === false && r.data.skipped === 'weekend', 'S1 on a Saturday the "added to a job" e-mail is not sent (no weekend notifications)', r.data);
  W.setAt(MONDAY); resetAll();
  /* S2 */
  const op = await asCust(Q.subLink, 'portal-access', { action: 'open' });
  ok(op.data.ok && op.data.kind === 'partner' && op.data.need === 'device' && !op.data.session && /•/.test(op.data.to), 'S2 the sub\'s link on a new phone asks for a code first (sent to their e-mail on file, shown masked)', op.data);
  W.RESEND.length = 0;
  await asCust(Q.subLink, 'portal-access', { action: 'device-start' });
  const dm = mailsTo(Q.sub.email)[0], dcode = dm && (/\b(\d{6})\b/.exec(String(dm.html).replace(/<[^>]+>/g, ' ')) || [])[1];
  const dv = (await asCust(Q.subLink, 'portal-access', { action: 'device-verify', code: dcode })).data;
  ok(!!dcode && dv.ok && dv.kind === 'partner' && dv.session && dv.device, 'S2 the code from that e-mail opens THEIR portal (a sub session; this phone remembered)', { code: !!dcode, ok: dv.ok });
  const op2 = (await call('portal-access', { action: 'open' }, { 'x-portal-token': Q.subLink, 'x-portal-device': dv.device })).data;
  ok(op2.ok && op2.kind === 'partner' && op2.session, 'S2 the same phone opens the link again without a code', Object.assign({}, op2, { session: !!op2.session }));
  const SS = dv.session;
  const home = (await asSess(SS, 'portal-access', { action: 'p-home' })).data;
  const hj = JSON.stringify(home);
  ok(home.ok && /Hall bath/.test(hj) && !/Quinn/.test(hj) && !hj.includes('Robin Other') && !hj.includes(Q.other), 'S2 Home: only the jobs the sub is on — by address and work, never the customer\'s name', (home.jobs || []).map(j => j.name || j.id));
  const pj = (await asSess(SS, 'portal-access', { action: 'p-job', projectId: Q.pid })).data;
  const pjs = JSON.stringify(pj);
  ok(pj.ok && /Tile the tub walls to the ceiling/.test(pjs) && /Tile walls/.test(pjs) && /Hall bath plan/.test(pjs), 'S2 the job: their scope, their days, the plans', pjs.slice(0, 300));
  ok(/Tile and grout delivered/.test(pjs), 'S2 the materials (GrayCo / the sub provides)', /matGc/.test(pjs));
  const subLeak = ['14,250', '14250', String(Q.estCharge), 'Plumbing — hall bath', 'Set the tub', Q.sub2.name, 'Paul', String(Q.sub2Price), '3,999', 'QA-INTERNAL', 'margin', '9100', 'Subcontract — Plumb', 'profit', 'Robin'];
  const lk = w => subLeak.filter(x => JSON.stringify(w).toLowerCase().includes(x.toLowerCase()));
  ok(!lk(pj).length && !lk(home).length, 'S7 the sub never sees the customer\'s price, another sub (name, scope, days, price, agreement), a note or profit', { job: lk(pj), home: lk(home) });
  const other = await asSess(SS, 'portal-access', { action: 'p-job', projectId: Q.other });
  ok(other.status === 404 || other.status === 403, 'S7 another job by its id → refused', other.data);
  /* S5: agreement, COI, W-9 */
  r = await asSess(SS, 'portal-access', { action: 'p-scope', id: 'SCQ1', op: 'sign', version: 1, signName: 'Tess Tiler', agree: true, esignConsent: { agree: true, version: 'v1' }, strokes: [[[5, 5], [50, 30]]] });
  ok(r.data.ok && r.data.signed, 'S5 the sub signs the agreement (scope) in the portal', r.data);
  const up = async (name, mime) => (await asSess(SS, 'portal-access', { action: 'p-upload', name, data: 'data:' + mime + ';base64,' + W.pdfOf(name, ['QA']).toString('base64'), purpose: 'paper' })).data;
  const u1 = await up('COI 2027.pdf', 'application/pdf'), u2 = await up('W-9.pdf', 'application/pdf');
  r = await asSess(SS, 'portal-access', { action: 'p-paper', paper: 'coi', uploadId: u1.id });
  ok(r.status === 400 && /insurance runs out/.test(r.data.error), 'S5 a COI without its end date → asked for it', r.data);
  const r1 = await asSess(SS, 'portal-access', { action: 'p-paper', paper: 'coi', uploadId: u1.id, exp: '2027-06-30' });
  const r2 = await asSess(SS, 'portal-access', { action: 'p-paper', paper: 'w9', uploadId: u2.id });
  ok(r1.data.ok && r2.data.ok, 'S5 the COI (with its date) and the W-9 are sent', [r1.data, r2.data]);
  /* S3: invoice */
  const ps = (await asSess(SS, 'portal-access', { action: 'p-photo-state', projectId: Q.pid })).data;
  r = await asSess(SS, 'portal-access', { action: 'p-invoice', projectId: Q.pid, amount: 2500, invNum: 'QT-101', note: 'Tile walls 50%', scopeId: 'SCQ1' });
  if (!r.data.ok && r.data.photos) { /* the photo rule (SUBPHOTOS): add the photos it asks for, then send */
    for (let i = 0; i < Math.max(1, (r.data.photos.need || 1) - (r.data.photos.have || 0)); i++) {
      const ph = (await asSess(SS, 'portal-access', { action: 'p-upload', name: 'wall' + i + '.png', data: 'data:image/png;base64,' + Buffer.concat([jpg, Buffer.from('q' + i)]).toString('base64'), purpose: 'photo', projectId: Q.pid })).data;
      await asSess(SS, 'portal-access', { action: 'p-photos-add', projectId: Q.pid, uploadIds: [ph.id], tag: 'During' });
    }
    const ph = (await asSess(SS, 'portal-access', { action: 'p-upload', name: 'after.png', data: 'data:image/png;base64,' + Buffer.concat([jpg, Buffer.from('after')]).toString('base64'), purpose: 'photo', projectId: Q.pid })).data;
    await asSess(SS, 'portal-access', { action: 'p-photos-add', projectId: Q.pid, uploadIds: [ph.id], tag: 'After' });   /* 📸 Finished work — After */
    r = await asSess(SS, 'portal-access', { action: 'p-invoice', projectId: Q.pid, amount: 2500, invNum: 'QT-101', note: 'Tile walls 50%', scopeId: 'SCQ1' });
  }
  ok(r.data.ok && /^SPI_/.test(r.data.id) && r.data.payDate, 'S3 the sub sends an invoice ($2,500, #QT-101) → its pay date', { r: r.data, ps });
  r = await asSess(SS, 'portal-access', { action: 'p-invoice', projectId: Q.other, amount: 100 });
  ok(!r.data.ok && (r.status === 404 || r.status === 403), 'S7 an invoice on a job the sub is not on → refused', r.data);
  /* S4: what the CRM's sync gets */
  sy = (await asStaff(OFFICE, 'portal-access', { action: 's-sync' })).data;
  const evs = sy.events || [];
  const ei = evs.find(e => e.kind === 'invoice');
  ok(ei && ei.project_id === Q.pid && ei.sub_id === Q.sub.id && ei.data.amount === 2500 && ei.data.invNum === 'QT-101' && ei.data.po === 'Q1001' && ei.data.scopeTitle === 'Tile — hall bath', 'S4 the office\'s CRM sync gets the invoice: the right job, sub, amount, number, PO and scope', ei);
  ok(evs.some(e => e.kind === 'paper' && e.data.paper === 'coi' && e.data.exp === '2027-06-30') && evs.some(e => e.kind === 'paper' && e.data.paper === 'w9') && evs.some(e => e.kind === 'scope' && e.data.op === 'accepted' && e.data.signed), 'S5 …and the COI, the W-9 and the signed agreement', evs.map(e => e.kind + ':' + ((e.data || {}).paper || (e.data || {}).op || '')));
  /* S6: messages */
  r = await asSess(SS, 'portal-access', { action: 'p-send', projectId: Q.pid, text: 'QA: tile is on site, starting Wednesday.' });
  ok(r.data.ok, 'S6 the sub writes to GrayCo from the job', r.data);
  sy = (await asStaff(PMM, 'portal-access', { action: 's-sync' })).data;
  ok(sy.unread[Q.pid] && sy.unread[Q.pid].subs && sy.unread[Q.pid].subs[Q.sub.id] === 1, 'S6 the CRM counts it under that sub on that job', sy.unread[Q.pid]);
  th = (await asStaff(PMM, 'portal-access', { action: 's-thread', projectId: Q.pid, party: 's:' + Q.sub.id })).data;
  ok((th.messages || th.items || []).some(m => /starting Wednesday/.test(m.text)), 'S6 the sub\'s thread in the CRM shows it', th);
  await asStaff(PMM, 'portal-access', { action: 's-send', projectId: Q.pid, party: 's:' + Q.sub.id, text: 'QA: thanks — gate code is in your notes.' });
  const sm = (await asSess(SS, 'portal-access', { action: 'p-msgs', projectId: Q.pid })).data;
  const smm = sm.messages || sm.items || [];
  ok(smm.some(m => /gate code/.test(m.text)) && !smm.some(m => /ceiling/.test(m.text)), 'S6 the sub sees GrayCo\'s answer — and never the customer\'s thread', smm.map(m => m.text));
  W.RESEND.length = 0; await asCust(Q.sub2Link, 'portal-access', { action: 'device-start' });
  const dm2 = mailsTo(Q.sub2.email)[0], c2 = dm2 && (/\b(\d{6})\b/.exec(String(dm2.html).replace(/<[^>]+>/g, ' ')) || [])[1];
  const s2 = (await asCust(Q.sub2Link, 'portal-access', { action: 'device-verify', code: c2 })).data;
  const sm2 = (await asSess(s2.session, 'portal-access', { action: 'p-msgs', projectId: Q.pid })).data;
  ok(!(sm2.messages || sm2.items || []).some(m => /starting Wednesday|gate code/.test(m.text)), 'S7 the other sub on the job never sees this sub\'s messages', (sm2.messages || sm2.items || []).map(m => m.text));
  } catch (e) { fail++; FAILS.push('N threw'); console.log('  ✗ FAIL N threw ' + (e && e.stack || e)); }
  ST._deps.notify = origNotify;
}

await partN();
if (!NOB) await partB();

/* ════════════════════════════════════════ B. the browsers ════════════════════════════════════════ */
async function partB(){
  console.log('B. the CRM + the customer\'s phone + the sub\'s phone, one cloud');
  const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
  qaWorld();
  /* ── the one cloud: the harness's gc_kv (what the CRM reads / writes) ⇄ the functions' gc_kv, both ways around every call ── */
  const LAST = new Map();
  const syncIn = () => { for (const [k, r] of H.cloud) { const js = JSON.stringify(r.value); if (LAST.get(k) !== js) { W.put(k, r.value); LAST.set(k, js); } } };
  const syncOut = () => { for (const k of Object.keys(W.KV)) { const v = W.get(k), js = JSON.stringify(v); if (LAST.get(k) !== js) { H.cset(k, v); LAST.set(k, js); } } };
  H.resetCloud(); syncOut();
  const BRIDGED = ['portal', 'portal-sign', 'portal-access', 'portal-plus', 'portal-cfg', 'portal-req', 'portal-extra', 'portal-home', 'gc-portal', 'sub-photos', 'subportal', 'selections', 'cust-care', 'walkthrough'];
  const OUTSIDE = [];
  for (const n of BRIDGED) {
    const m = fnMod(n); if (m.__qa) continue;
    const h0 = m.handler; m.__qa = true;
    m.handler = async ev => { syncIn(); resetAll(); try { return await h0(ev); } finally { syncOut(); } };
  }
  let ipn = 0;
  const CRMFN = [];
  for (const n of BRIDGED) H.onFn(n, async ({ body, query, method, A }) => {
    const r = await fnMod(n).handler({ httpMethod: method || 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: AUTH[A.email] || '', 'x-forwarded-for': '10.3.0.' + (++ipn % 250) },
      body: typeof body === 'string' ? body : JSON.stringify(body || {}), queryStringParameters: query || {} });
    let b = r.body; try { b = JSON.parse(r.body); } catch (e) {}
    CRMFN.push(n + ':' + ((body && body.action) || '') + ':' + r.statusCode);
    return { status: r.statusCode || 200, body: b };
  });
  const ST = require(path.join(FN, '_lib/signtext.js')); const TX = []; const origNotify = ST._deps.notify; ST._deps.notify = async o => { TX.push(o); return { sent: 1 }; };
  const off = W.realNow() - Date.now();
  const clockInit = { content: '(' + W.clockShim.toString() + ')(' + off + ')' };
  const srv = await W.startServer(), browser = await W.launch();
  const PERR = [], BADCALL = [];
  const watch = (pg, who) => { pg.on('pageerror', e => PERR.push(who + ': ' + String(e.message).slice(0, 200))); pg.on('dialog', d => { PERR.push(who + ': a blocking ' + d.type() + ' — ' + d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
    pg.on('response', r => { const u = r.url(); if (/\.netlify\/functions\//.test(u) && (r.status() >= 500 || r.status() === 401 || r.status() === 403)) BADCALL.push(who + ' ' + u.split('/').pop() + ' ' + r.status()); }); };
  const phone = async who => { const ctx = await W.context(browser, 'phone', { clock: true }); const pg = await ctx.newPage(); watch(pg, who); return { ctx, pg }; };
  let A = null;
  try {
    A = await H.computer('ADMIN', { build: BUILD, viewport: { width: 1366, height: 900 }, init: [clockInit] }); A.email = ADMIN;
    await H.signIn(A, ADMIN, 15000);
    const up = await H.waitFor(A, () => !!(window._gcEstFlow && window._gcAuto5 && window._gcSubHub && window._gcBulkSign && (window._crm && window._crm.projects || []).some(p => p.id === 'PQA1')), null, 90000);
    ok(!!up, 'B0 the CRM is up (admin, desk) with the QA jobs');
    const proj = id => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); return p ? JSON.parse(JSON.stringify(p)) : null; }, id);
    const until = async (fn, arg, ms) => H.waitFor(A, fn, arg, ms || 40000);
    const clientDate = await A.ev(() => new Date().toISOString().slice(0, 10));
    ok(clientDate === '2026-12-07', 'B0 the CRM\'s clock says Monday 2026-12-07 (the same day as the functions)', clientDate);

    /* ── B1: 📤 the estimate → the customer's phone → signed → the CRM ── */
    console.log(' B1 estimate → portal → signed → CRM');
    await until(() => (window._gcEstimatesState || []).some(e => e && e.id === 'EQA1') && ((window._crm || {}).projects || []).some(p => p && p.id === 'PQA1') ? 1 : 0, null, 60000);   /* the CRM has loaded its estimates (slow under load) */
    const po = await A.ev(async LINK => { const r = await fetch('/.netlify/functions/portal-sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'request', projectId: 'PQA1', kind: 'estimate', refId: 'EQA1', title: 'Proposal & Contract — Hall bath', amount: 14250, portalOnly: true,
      lines: [{ l: 'Remove the old tub and tile', r: '$1,500.00' }, { l: 'Tile the tub walls', r: '$8,250.00' }, { l: 'New tub and valve', r: '$4,500.00' }] }) }); return Object.assign({ link: 'https://portal.grayco-cs.com/#t=' + LINK }, await r.json()); }, Q.link);   /* 12/22: what Send leaves in the portal once approved (_gcEstFlow.post has no button any more, patch ESTREVIEW) */
    ok(po && po.ok && po.id, 'B1 📤 the estimate is put in the portal → the real portal-sign request', po);
    ok(po && /^https:\/\/portal\.grayco-cs\.com\/#t=/.test(po.link || ''), 'B1 …the customer\'s portal link it returns is https://portal.grayco-cs.com/#t=…', po && String(po.link).replace(/[A-Za-z0-9_-]{30,}/, '…'));
    ok(W.RESEND.length === 0, 'B1 nothing e-mailed or texted to the customer', W.RESEND.map(m => m.subject));
    const linkTok = /#t=([A-Za-z0-9_-]+)/.exec((po && po.link) || '');
    const LINK = linkTok ? linkTok[1] : Q.link;
    const C1 = await phone('customer');
    await C1.pg.goto(srv.ORIGIN + '/#t=' + LINK); await C1.pg.waitForSelector('#track', { timeout: 30000 });
    const sel = '#gcesign .es-item[data-id="' + po.id + '"]';
    const shown = await C1.pg.waitForSelector(sel, { timeout: 20000 }).then(() => true, () => false);
    const etxt = shown ? await C1.pg.textContent(sel) : '';
    ok(shown && /Hall bath/.test(etxt) && /14,250\.00/.test(etxt) && /Tile the tub walls/.test(etxt), 'B1 the customer\'s phone: the proposal under ✍️ with its lines and the total $14,250.00', etxt.slice(0, 300));
    const homeTxt = await C1.pg.evaluate(() => document.body.innerText);
    ok(!leaks(homeTxt).length, 'B1 nothing internal anywhere on the customer\'s page', leaks(homeTxt));
    async function signOnPhone(pg, s){
      await pg.evaluate(x => document.querySelector(x).scrollIntoView(), s);
      for (const c of await pg.$$(s + ' input[type=checkbox]')) if (!(await c.isChecked())) await c.check();
      await pg.fill(s + ' input.sel-name', 'Quinn Sample');
      const bb = await (await pg.$(s + ' canvas')).boundingBox(); await pg.mouse.move(bb.x + 20, bb.y + 40); await pg.mouse.down(); for (let i = 1; i < 15; i++) await pg.mouse.move(bb.x + 20 + i * 12, bb.y + 40 + (i % 3) * 8); await pg.mouse.up();
      await pg.click(s + ' .es-sign');
      return pg.waitForFunction(x => { const e = document.querySelector(x); return e && e.getAttribute('data-status') === 'signed'; }, s, { timeout: 30000 }).then(() => true, () => false);
    }
    const signed = shown && await signOnPhone(C1.pg, sel);
    ok(signed, 'B1 the customer signs on the phone (consent, name, drawn signature) → ✓ Signed');
    ok(TX.length === 1 && TX[0].only[0] === PMM && /Quinn Sample signed/.test(TX[0].text), 'B1 the job\'s PM gets the "signed" text at once (a weekday)', TX.map(x => x.text));
    await A.ev(() => window._gcAuto5.pull(true));
    const green = await until(() => { const p = (window._crm.projects || []).find(x => x.id === 'PQA1'); return p && /active/i.test(p.status) && +p.contract === 14250 ? 1 : 0; }, null, 60000);
    const p1 = await proj('PQA1');
    ok(!!green, 'B1 the CRM: the job moved to active by itself and the contract is $14,250.00', p1 && { st: p1.status, c: p1.contract });
    ok(p1 && (p1.contractSignedAt || (p1.contractSigned && p1.contractSigned.at)) && /Quinn Sample/.test(JSON.stringify(p1.contractSigned || p1.contractSignedBy || '')), 'B1 …marked signed, by the customer, in the customer portal', p1 && p1.contractSigned);
    const sdoc = await until(() => (window._crm.projectDocs || window._gcProjectDocs || []).filter(d => d && d.pid === 'PQA1' && /^Signed (estimate|contract)| - (Estimate|Contract)\b.* - SIGNED - \d{4}-\d\d-\d\d\.pdf$/i.test(d.name || '')).map(d => d.name)[0] || null, null, 30000);
    ok(!!sdoc, 'B1 the signed copy is in the job\'s 📂 Documents', sdoc);
    await A.ev(() => window._setView('projects'));
    await until(() => document.querySelectorAll('[data-gc-ca]').length >= 2, null, 20000);
    await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
    const cell = await until(() => { const c = document.querySelector('[data-gc-ca="PQA1"]'); const v = c && c.querySelector('[data-gc-ca-v="1"]'); return c && v && /\$14,250\.00/.test(c.innerText) ? { t: c.innerText.replace(/\s+/g, ' '), title: v.getAttribute('title') || '', open: v.getAttribute('data-gc-ca-open') } : null; }, null, 30000);
    await A.ev(() => { const v = document.querySelector('[data-gc-ca="PQA1"] [data-gc-ca-v="1"]'); if (v) v.click(); });
    const vw = await until(() => { const v = document.getElementById('gc-viewer'); return v ? v.innerText.slice(0, 80) : null; }, null, 15000);
    await A.ev(() => { const b = document.querySelector('#gc-viewer [data-gv="back"]'); if (b) b.click(); });
    ok(cell && !/📄 from/.test(cell.t) && !!vw, 'B1 Projects list: Contract $14,250.00 — no "from" line (patch PROJCLEAN); a tap opens the signed paper in the document viewer', { cell, vw });
    const todo = W.get('gc_office_tasks') || [];
    ok(todo.some(t => /^✍️ Quinn Sample signed the estimate/.test(t.label) && !t.done) && JSON.stringify(H.cget('gc_office_tasks') || []).includes('Quinn Sample signed'), 'B1 the office To-Do "✍️ Quinn Sample signed the estimate …" is in the CRM\'s cloud', todo.map(t => t.label));

    /* ── B1b: a "✍️ Needs signing" paper ── */
    const rrp = { id: 'DQARRP', pid: 'PQA1', name: 'RRP Acknowledgment.pdf', cat: 'Forms', type: 'application/pdf', ref: W.storeFile(W.pdfOf('RRP Acknowledgment', ['Renovate Right pamphlet received', 'Owner signature ________ Date ______']), 'pdf', 'application/pdf'), uploadedAt: '2026-12-07T15:00:00Z', portalShare: true };
    await A.ev(d => { window._setProjectDocs(prev => { const L = (Array.isArray(prev) ? prev : []).concat([d]); setTimeout(() => { if (window._supaUpsertNow) window._supaUpsertNow('projectDocs', L); }, 0); return L; }); }, rrp);
    const needs = await until(() => { const l = (window._gcBulkSign.needs('PQA1') || []).map(x => x.d.name); return l.length ? l : null; }, null, 20000);
    if (!needs) console.log('    debug B1b', JSON.stringify(await A.ev(() => ({ crm: (window._crm.projectDocs || []).length, gc: (window._gcProjectDocs || []).length, has: (window._gcProjectDocs || []).some(d => d.id === 'DQARRP'), cls: window._gcBulkSign.classify('RRP Acknowledgment.pdf', ''), p: !!(window._crm.projects || []).find(x => x.id === 'PQA1') }))));
    ok(Array.isArray(needs) && needs.includes('RRP Acknowledgment.pdf'), 'B1b the job\'s "✍️ Needs signing" lists the RRP form', needs);
    const before = (W.get('gc_sign_requests') || []).length;
    await A.ev(() => window._gcBulkSign.send('PQA1', 'DQARRP'));
    for (let i = 0; i < 40 && (W.get('gc_sign_requests') || []).length === before; i++) await sleep(250);
    const rq = (W.get('gc_sign_requests') || []).find(x => x.refId === 'bks_DQARRP');
    ok(rq && rq.status === 'pending' && rq.docRef === rrp.ref, 'B1b "✍️ Send to portal for signing" → a real request with the paper\'s file', rq && { st: rq.status });
    await C1.pg.reload(); await C1.pg.waitForSelector('#track', { timeout: 30000 });
    const sel2 = '#gcesign .es-item[data-id="' + (rq && rq.id) + '"]';
    const sh2 = await C1.pg.waitForSelector(sel2, { timeout: 20000 }).then(() => true, () => false);
    ok(sh2, 'B1b the customer\'s phone shows it to sign');
    ok(sh2 && await signOnPhone(C1.pg, sel2), 'B1b …signed');
    await A.ev(() => window._gcAuto5.pull(true));
    const sd2 = await until(() => (window._gcProjectDocs || window._crm.projectDocs || []).filter(d => d && d.pid === 'PQA1' && /RRP Acknowledgment/.test(d.name || '') && (/^Signed/i.test(d.name || '') || / - SIGNED - \d{4}-/.test(d.name || ''))).map(d => d.name)[0] || null, null, 30000);
    ok(!!sd2, 'B1b the signed RRP copy lands in the job\'s 📂 Documents', sd2);
    const left = await until(() => !(window._gcBulkSign.needs('PQA1') || []).some(x => x.d.name === 'RRP Acknowledgment.pdf') ? 1 : 0, null, 20000);
    ok(!!left, 'B1b …and leaves "✍️ Needs signing"');

    /* ── B1c: "I will not sign this" — the reason box opens in the page (no pop-up), a second tap sends ── */
    const dref = W.storeFile(W.pdfOf('Tile selection', ['Tile: 12x24 porcelain', 'Owner signature ________']), 'pdf', 'application/pdf');
    const dq = await asStaff(PMM, 'portal-sign', { action: 'request', projectId: 'PQA1', kind: 'doc', refId: 'qa_dec1', title: 'Tile selection', docRef: dref, docName: 'Tile selection.pdf', portalOnly: true });
    await C1.pg.reload(); await C1.pg.waitForSelector('#track', { timeout: 30000 });
    const sel3 = '#gcesign .es-item[data-id="' + (dq.data && dq.data.id) + '"]';
    const sh3 = await C1.pg.waitForSelector(sel3, { timeout: 20000 }).then(() => true, () => false);
    if (sh3) await C1.pg.click(sel3 + ' .es-dec');
    const box3 = sh3 && await C1.pg.evaluate(x => { const w = document.querySelector(x + ' .es-why'), b = document.querySelector(x + ' .es-dec'); return { open: !!w && !w.hidden, btn: b && b.textContent }; }, sel3);
    ok(box3 && box3.open && /^Send — I will not sign this$/.test(box3.btn), 'B1c "I will not sign this" opens a reason box in the page (no pop-up) and the button says "Send — I will not sign this"', box3);
    if (box3 && box3.open) { await C1.pg.fill(sel3 + ' .es-why', 'Want a different tile'); await C1.pg.click(sel3 + ' .es-dec'); }
    for (let i = 0; i < 40 && !((W.get('gc_sign_requests') || []).find(x => x.id === (dq.data && dq.data.id)) || {}).status?.match(/declined/); i++) await sleep(250);
    for (let i = 0; i < 20 && !(W.get('gc_office_tasks') || []).some(t => /did not sign the/.test(t.label)); i++) await sleep(250);   /* the office's to-do is written right after the status */
    const dr = (W.get('gc_sign_requests') || []).find(x => x.id === (dq.data && dq.data.id)) || {};
    ok(dr.status === 'declined' && /different tile/.test(JSON.stringify(dr)) && (W.get('gc_office_tasks') || []).some(t => /did not sign the/.test(t.label)), 'B1c …the second tap sends it with the reason: the request is declined and the office gets "↩️ … did not sign the …"', { st: dr.status });

    /* ── B2: messages both ways ── */
    console.log(' B2 messages');
    await C1.pg.click('#tabs button[data-tab="msgs"]'); await C1.pg.waitForSelector('#cMsgText', { timeout: 15000 });
    await C1.pg.fill('#cMsgText', 'QA phone: when does the tile start?'); await C1.pg.click('#cMsgSend');
    await C1.pg.waitForFunction(() => /when does the tile start/.test(document.getElementById('cMsgList').textContent), null, { timeout: 15000 }).catch(() => {});
    await A.ev(() => window._gcSubHub.sync());
    const unread = await until(() => { const u = window._gcUnread && window._gcUnread('PQA1'); return u && u.customer ? u.customer : 0; }, null, 20000);
    ok(unread === 1, 'B2 the CRM shows 1 unread customer message on the job', unread);
    await A.ev(() => window._gcSubHub.thread('PQA1', 'c', 'Quinn Sample'));
    const crmTh = await until(() => { const b = document.getElementById('gcsub-msgs'); return b && /when does the tile start/.test(b.textContent) ? b.textContent : null; }, null, 20000);
    ok(!!crmTh, 'B2 the CRM job\'s 💬 customer thread shows the phone\'s message', crmTh);
    await A.ev(() => { document.getElementById('gcsub-msg').value = 'QA desk: Wednesday at 8.'; document.getElementById('gcsub-send').click(); });
    await until(() => /Wednesday at 8/.test((document.getElementById('gcsub-msgs') || {}).textContent || '') ? 1 : 0, null, 15000);
    await C1.pg.click('#tabs button[data-tab="home"]'); await sleep(300); await C1.pg.click('#tabs button[data-tab="msgs"]');
    const got = await C1.pg.waitForFunction(() => /Wednesday at 8/.test(document.getElementById('cMsgList').textContent), null, { timeout: 20000 }).then(() => true, () => false);
    ok(got, 'B2 the customer\'s phone shows the CRM\'s answer');
    const sw = await C1.pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(sw, 'B4 the customer\'s phone: no sideways scroll');
    await A.ev(() => document.querySelectorAll('.gcsub-sheet, [id^="gcsub-"]').forEach(e => { const x = e.closest('.gcsub-ov') || e; if (x.id !== 'gcsub-msgs') x.remove(); }));
    await C1.ctx.close();

    /* ── B3: the sub's phone ── */
    console.log(' B3 the sub\'s phone → the CRM');
    const S1 = await phone('sub');
    W.RESEND.length = 0;
    await S1.pg.goto(srv.ORIGIN + '/#t=' + Q.subLink);
    const dev = await S1.pg.waitForSelector('#devSend', { timeout: 30000 }).then(() => true, () => false);
    ok(dev, 'B3 a new phone: "send me a code" first');
    if (dev) {
      await S1.pg.click('#devSend'); await S1.pg.waitForSelector('#devCode:not([hidden])', { timeout: 15000 });
      const m = mailsTo(Q.sub.email)[0], code = m && (/\b(\d{6})\b/.exec(String(m.html).replace(/<[^>]+>/g, ' ')) || [])[1];
      await S1.pg.fill('#devCode', code || '000000'); await S1.pg.click('#devVerify');
    }
    await S1.pg.waitForFunction(() => [...document.querySelectorAll('button,a')].some(b => /My jobs/.test(b.textContent) && b.offsetParent), null, { timeout: 30000 }).catch(() => {}); await S1.pg.evaluate(() => { if (document.querySelector('[data-myjob-open="PQA1"]')) return; const b = [...document.querySelectorAll('button,a')].find(b => /My jobs/.test(b.textContent) && b.offsetParent); if (b) b.click(); });
    const homeOk = await S1.pg.waitForSelector('[data-myjob-open="PQA1"]', { timeout: 30000 }).then(() => true, () => false);
    const stxt = await S1.pg.evaluate(() => document.body.innerText);
    ok(homeOk && !/Robin Other|Fence|Quinn/.test(stxt), 'B3 the sub\'s Home: their job (and only theirs)', stxt.slice(0, 200));
    await S1.pg.click('[data-myjob-open="PQA1"]'); await S1.pg.waitForSelector('#jobBack', { timeout: 20000 }); await sleep(800);
    const jtxt = await S1.pg.evaluate(() => document.body.innerText);
    ok(/Tile the tub walls to the ceiling/.test(jtxt) && /7,345\.67/.test(jtxt), 'B3 the job: their scope and their own total', jtxt.slice(0, 300));
    const sleak = ['14,250', 'Plumb Right', 'Paul', '3,999', 'QA-INTERNAL', 'margin', 'Set the tub'].filter(w => jtxt.includes(w));
    ok(!sleak.length, 'B3 never the customer\'s contract, another sub (name, days, price) or a note', sleak);
    const acc = await S1.pg.$('[data-accept="SCQ1"]');
    ok(!!acc, 'B3 "Review & sign" on the scope');
    if (acc) {
      await acc.click(); await S1.pg.waitForSelector('#signName', { timeout: 10000 });
      for (const c of await S1.pg.$$('.sheet input[type=checkbox]')) if (!(await c.isChecked())) await c.check();
      await S1.pg.fill('#signName', 'Tess Tiler'); await S1.pg.click('#signGo');
      await S1.pg.waitForFunction(() => !document.getElementById('signGo'), null, { timeout: 20000 }).catch(() => {});
    }
    const scs = (W.TABLES.gc_sub_scope || []).find(x => x.id === 'SCQ1');
    ok(scs && scs.status === 'accepted' && scs.data.signature && scs.data.signature.name === 'Tess Tiler', 'B3 the sub signed the agreement on the phone', scs && scs.status);
    /* the photo rule first (5 photos + one "After" — SUBPHOTOS), on the same sign-in, then 🧾 Send an invoice on the phone */
    const sess = await S1.pg.evaluate(() => localStorage.getItem('gc_portal_s'));
    const png = fs.readFileSync(path.join(BUILD, 'portal-icon-192.png'));
    for (let i = 0; i < 6; i++) {
      const u = (await asSess(sess, 'portal-access', { action: 'p-upload', name: 'w' + i + '.png', data: 'data:image/png;base64,' + Buffer.concat([png, Buffer.from('b' + i)]).toString('base64'), purpose: 'photo', projectId: Q.pid })).data;
      await asSess(sess, 'portal-access', { action: 'p-photos-add', projectId: Q.pid, uploadIds: [u.id], tag: i === 5 ? 'After' : 'During' });
    }
    await S1.pg.click('[data-jtab="invoices"]'); await sleep(500);
    const nb = await S1.pg.$('#jobNewInv');
    ok(!!nb, 'B3 the job\'s Invoices: "🧾 Send an invoice"');
    if (nb) {
      await nb.click(); await S1.pg.waitForSelector('#invAmt', { timeout: 10000 });
      await S1.pg.fill('#invAmt', '3600'); await S1.pg.fill('#invNum', 'QT-202'); await S1.pg.fill('#invNote', 'Tile walls done');
      const po2 = await S1.pg.inputValue('#invPo'); ok(po2 === 'Q1001', 'B3 the invoice form shows the job\'s PO (read only)', po2);
      await S1.pg.click('#invSend'); await sleep(1500);
    }
    const ev = (W.TABLES.gc_sub_event || []).find(e => e.kind === 'invoice' && e.data && e.data.invNum === 'QT-202');
    ok(ev && ev.project_id === 'PQA1' && ev.data.amount === 3600, 'B3 the invoice went in (the job, $3,600, #QT-202)', ev && ev.data);
    /* a COI from the phone (Papers) — through the same calls the Papers card makes */
    const cu = (await asSess(sess, 'portal-access', { action: 'p-upload', name: 'COI 2027.pdf', data: 'data:application/pdf;base64,' + W.pdfOf('COI', ['GL 1M']).toString('base64'), purpose: 'paper' })).data;
    const pc = (await asSess(sess, 'portal-access', { action: 'p-paper', paper: 'coi', uploadId: cu.id, exp: '2027-06-30' })).data;
    ok(pc.ok, 'B3 the sub sends their COI (ends 2027-06-30)', pc);
    await S1.pg.click('[data-jtab="messages"]'); await sleep(600);
    const mt = await S1.pg.$('textarea'); if (mt) { await mt.fill('QA sub phone: tile is set, grout tomorrow.'); const sb = await S1.pg.$('[data-jtab-body] .btn.gold, #msgSend, button.send, .msgs ~ * button.gold'); if (sb) await sb.click(); else await S1.pg.keyboard.press('Enter'); await sleep(1200); }
    const sm = (W.TABLES.gc_portal_msg || []).find(x => x.party === 's:' + Q.sub.id && /grout tomorrow/.test(x.text));
    ok(!!sm, 'B3 the sub writes from the job\'s Messages', (W.TABLES.gc_portal_msg || []).filter(x => x.party === 's:' + Q.sub.id).map(x => x.text));
    const ssw = await S1.pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(ssw, 'B4 the sub\'s phone: no sideways scroll');
    /* the CRM files what the sub sent (its minute sync; filing starts 20 s after the CRM loaded) */
    await sleep(2000);
    let inv = null;
    for (let i = 0; i < 12 && !inv; i++) { await A.ev(() => window._gcSubHub.sync()); inv = await until(() => (window._crm.invoices || window._crm.invs || []).concat(window._gcInvoicesState || []).find(x => x && x.type === 'sub' && x.invNum === 'QT-202') || null, null, 5000); }
    if (!inv) inv = (H.cget('invs') || []).find(x => x && x.type === 'sub' && x.invNum === 'QT-202') || null;
    ok(inv && inv.pid === 'PQA1' && inv.subId === Q.sub.id && +inv.amt === 3600 && inv.status === 'received' && inv.po === 'Q1001', 'B3 the CRM: a sub bill on THIS job — Quartz Tile Co, $3,600, #QT-202, PO Q1001, received (waits for approval)', inv);
    const p1b = await proj('PQA1');
    const row = (p1b.subs || []).find(r => r.subId === Q.sub.id) || {};
    ok(/Signed|Accepted/.test(row.scopeStatus || '') && row.agreementSignedBy === 'Tess Tiler', 'B3 the job\'s sub row: the agreement "Signed" by Tess Tiler', row);
    ok((p1b.updates || []).some(u => /Quartz Tile Co sent invoice \$3,600/.test(u.text)), 'B3 the job\'s activity: "🧾 Quartz Tile Co sent invoice $3,600.00 … waiting for approval"', (p1b.updates || []).map(u => u.text));
    const subRec = await A.ev(id => JSON.parse(JSON.stringify(((window._crm.subs || []).concat(window._crm.vendors || [])).find(x => x && x.id === id) || null)), Q.sub.id);
    ok(subRec && subRec.coi === true && subRec.insExp === '2027-06-30', 'B3 the sub\'s record: COI on file, ends 2027-06-30', subRec && { coi: subRec.coi, exp: subRec.insExp });
    const u2 = await until(() => { const u = window._gcUnread && window._gcUnread('PQA1'); return u && u.subs && u.subs['SUBQA1'] ? u.subs['SUBQA1'] : 0; }, null, 10000);
    ok(u2 >= 1, 'B3 the CRM shows the sub\'s unread message on the job', u2);
    await S1.ctx.close();
  } catch (e) { fail++; FAILS.push('B threw'); console.log('  ✗ FAIL B threw ' + (e && e.stack || e)); }
  if (A) {
    ok(A.errs.length === 0, 'B4 the CRM: no page errors', A.errs.slice(0, 5));
    ok(A.dialogs.length === 0, 'B4 the CRM: no blocking dialogs', A.dialogs);
  }
  ok(PERR.length === 0, 'B4 the phones: no page errors, no blocking dialogs', PERR.slice(0, 6));
  ok(BADCALL.length === 0, 'B4 the phones: no 401 / 403 / 5xx from the portal\'s own calls', BADCALL.slice(0, 6));
  ok(!W.CALLS.some(c => !/fake-custportal|api\.resend\.com|api\.companycam\.com/.test(c)), 'B4 nothing left this computer (the functions only called the in-memory cloud)', [...new Set(W.CALLS.filter(c => !/fake-custportal|api\.resend\.com|api\.companycam\.com/.test(c)))].slice(0, 5));
  ST._deps.notify = origNotify;
  try { if (A) await A.close(); } catch (e) {}
  try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {}
  try { if (A && A.b) await A.b.close(); } catch (e) {}
}

console.log('\n' + pass + ' passed, ' + fail + ' failed' + (FAILS.length ? '\nFAILED: ' + FAILS.join(' | ') : ''));
process.exit(fail ? 1 : 0);
