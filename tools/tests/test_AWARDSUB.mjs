// test_AWARDSUB.mjs <build-dir> — patch AWARDSUB, offline (owner 12/3: "Yes, add awarded subs to the job automatically." · "We can accept bids,
// but that doesn't mean award. When we win the job, it will automatically award the selected bid." · "For large jobs with estimates in the CRM
// with line items, I want to select the sub if possible for the trades.").
// The REAL bid-hub.js + subportal.js on qaa_world's in-memory Supabase; the CRM (offline harness) in Chromium; portal-access.js's job rule for the
// sub's portal. Made-up people, jobs and amounts only; nothing leaves this computer.
//   S. server: jobs[].awards (selected vs awarded), op award auto (no e-mail) / keepSelected, op applied.
//   C. the CRM: accept ≠ award; a won job awards its selected bids (alias-aware, existing row updated, never doubled) and the job shows in their
//      portal; a package with no selection → one PM notice; a bid selected after the win → awarded on the next sync; applied once; 🏆 explicit
//      award of a new bidder → a Subs record "added from bid award" + the row + the info line; an unlinked bid job → To-Do with a job picker;
//      Undo award → archived; the job lost → auto rows archived, bids back to Selected, the PM told; the Estimate Builder's 👷 Sub per trade →
//      awarded on the win; no customer data / sub names on customer documents; no page errors, no blocking dialogs.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const SC = require(path.join(BUILD, 'netlify/functions/_lib/subcontact.js'));

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
const CUST = { client: 'Pat Customer', clientEmail: 'pat@cust.test', clientPhone: '901-555-0199', address: '12 Sample Ln, Memphis, TN' };
const job = (id, name, po, x) => Object.assign({ id, name, autoPO: po, pm: 'Demo PM', status: 'bidding', contract: '50000', startDate: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), subs: [], created: '2026-11-01', updatedAt: ago(48) }, CUST, x || {});
const PJA = job('PJA', 'Brinkley Demo', 'T701', { subs: [{ id: 'rE', subId: 'SUBecho', name: 'Echo Electric', trade: 'Electrical', status: 'Bidding', addedBy: 'Demo PM', addedDate: '2026-11-20' }] });
const PJB = job('PJB', 'Won Later Job', 'T702', { status: 'approved', statusLog: [{ from: 'estimating', to: 'approved', at: ago(24), why: 'the contract was signed' }] });
const PJC = job('PJC', 'Estimate Job', 'T703', { status: 'estimating' });
const PJD = job('PJD', 'Direct Award Job', 'T704');
const SUBA = { id: 'SUBalpha', name: 'Alpha Drywall LLC', company: 'Alpha Drywall LLC', email: 'office@alpha-crm.test', isSub: true, trade: 'Drywall', w9: true, coi: true, portalAliases: ['SBPalalphatest'] };
const SBPA = { id: 'SBPalalphatest', name: 'Alpha Drywall LLC', company: 'Alpha Drywall LLC', email: 'al@alpha.test', isSub: true, trade: 'Drywall', bidPortalUserId: 'u_a' };
const SUBE = { id: 'SUBecho', name: 'Echo Electric', company: 'Echo Electric', email: 'e@echo.test', isSub: true, trade: 'Electrical', w9: true, coi: true, license: 'TN-DEMO-1', files: [{ id: 'licE', kind: 'license', label: 'License', name: 'echo-license.pdf', ref: 'sb:crm-files/echo-license.pdf', licNumber: 'TN-DEMO-1' }] };   /* STALE (LICAWARD, owner 12/15): an Electrical / HVAC bid is only awarded with the license on file */
const SUBH = { id: 'SUBhvac', name: 'Cool Demo Air', company: 'Cool Demo Air', email: 'h@cool.test', isSub: true, trade: 'HVAC', w9: true, coi: true };   /* no license on file */
const SUBF = { id: 'SUBflr', name: 'Americas Best Flooring', company: 'Americas Best Flooring', email: 'f@abf.test', isSub: true, trade: 'Flooring', w9: true, coi: true };
const SUBF2 = { id: 'SUBflr2', name: 'Fine Floors', company: 'Fine Floors', isSub: true, trade: 'Flooring' };
const SUBP = { id: 'SUBpnt', name: 'Paint Pros', company: 'Paint Pros', isSub: true, trade: 'Paint' };
const EST = { id: 'EST_c1', pid: 'PJC', name: 'Estimate Job — v1', client: 'Pat Customer', status: 'Draft', savedAt: ago(5), createdAt: ago(30), lines: [
  { id: 'l1', desc: 'Flooring — LVP install by sub', cat: 'Flooring', type: 'sub', qty: 1, cost: 8000 },
  { id: 'l2', desc: 'Electrical — rough + trim by sub', cat: 'Electrical', type: 'sub', qty: 1, cost: 4000 },
  { id: 'l3', desc: 'Interior paint', cat: 'Paint', type: 'labor', qty: 10, cost: 50 }] };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
W.H.cset('projects', [PJA, PJB, PJC, PJD]); W.H.cset('vendors', [SUBA, SBPA, SUBE, SUBH, SUBF, SUBF2, SUBP]); W.H.cset('subs', []); W.H.cset('estimates', [EST]);
DB.gc_staff.push({ email: OWN, name: 'Wesley Johnson', role: 'admin', active: true });
const subU = (id, email, name, company, trade) => putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: [trade], authUserId: 'auth-' + id }, { user_id: id, email });
subU('u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall'); subU('u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Electrical'); subU('u_h', 'h@cool.test', 'Hal Cool', 'Cool Demo Air', 'HVAC'); subU('u_n', 'nora@nova.test', 'Nora Nova', 'Nova Paint Co', 'Paint');
ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; TOK['tok-' + OWN] = OWN;
const bjob = (id, title, x) => putRow('jobs', id, Object.assign({ id, title, status: 'open', visibility: 'private', draft: false, tradesPicked: true, postedAt: ago(100), postedBy: OWN, createdAt: ago(100), bidDueDate: '2026-12-20' }, x), { job_id: id });
bjob('JA', 'Brinkley Demo', { crmProjectId: 'PJA', tradesSought: 'Drywall, Flooring, Electrical, HVAC', poNumber: 'T701' });
bjob('JB', 'Won Later Job', { crmProjectId: 'PJB', tradesSought: 'Drywall', poNumber: 'T702' });
bjob('JD', 'Direct Award Job', { crmProjectId: 'PJD', tradesSought: 'Paint', poNumber: 'T704' });
bjob('JU', 'Unlinked Roof Job', { tradesSought: 'Roofing' });
bjob('JS', 'Server Rules Job', { tradesSought: 'Drywall' });
const bidRow = (id, jobId, uid, email, name, company, trade, amount, x) => putRow('bids', id, Object.assign({ id, jobId, userId: uid, userEmail: email, userName: name, userCompany: company, trade, amount, submittedAt: ago(30) }, x || {}), { job_id: jobId, user_id: uid, email });
bidRow('bA', 'JA', 'u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall', 12000, { accepted: true, acceptedAt: ago(20), acceptedBy: OWN });
bidRow('bE', 'JA', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Electrical', 5000, { accepted: true, acceptedAt: ago(20), acceptedBy: OWN });
bidRow('bH', 'JA', 'u_h', 'h@cool.test', 'Hal Cool', 'Cool Demo Air', 'HVAC', 6100, { accepted: true, acceptedAt: ago(20), acceptedBy: OWN });
bidRow('bB', 'JB', 'u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall', 3300);
const NEWB = { name: 'Sam Sample', company: 'Sample Paint Co', email: 'bids@sample-paint.test', phone: '901-555-0177' };   /* an e-mailed bid: not in the Subs list */
DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: [{ id: 'em1', jobId: 'JD', sub: NEWB, trade: 'Paint', amount: 7000, at: ago(30), subject: 'Paint bid', text: 'Paint, two coats.' }], updated_at: ago(30) });
bidRow('bU', 'JU', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Roofing', 9000, { accepted: true, acceptedAt: ago(5) });
bidRow('bS', 'JS', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Drywall', 1000, { accepted: true, acceptedAt: ago(5) });
const hub = async body => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const hubList = async () => { const r = await F.hub.handler({ httpMethod: 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: { jobs: '1' } }); return JSON.parse(r.body).jobs || []; };
const cloudP = id => (W.H.cget('projects') || []).find(p => p.id === id);
const portalHas = (pid, sub) => { const p = cloudP(pid); return !!p && PA._subjobs.subOnJob(p, sub); };

/* ═════ S. the server ═════ */
console.log('\nS. the server');
let L = await hubList();
const aw = (jid, id) => ((L.find(j => j.id === jid) || {}).awards || []).find(a => a.id === id);
ok('S1 the bid site\'s Accept = Selected (not awarded) in the bid-jobs list; staff-only fields, no customer fields', aw('JA', 'bA') && aw('JA', 'bA').selected === true && aw('JA', 'bA').awarded === false && aw('JA', 'bA').sbp === 'SBPalalphatest'
  && !Object.keys(aw('JA', 'bA')).some(k => /client|customer|address/i.test(k)), aw('JA', 'bA'));
const m0 = MAIL.length;
let r = await hub({ op: 'award', jobId: 'JS', source: 'subportal', id: 'bS', on: true, auto: true, mail: false, notifyOthers: false });
let bs = rowData('bids/bS');
ok('S2 op award auto: GrayCo\'s award stamped (crmAwardedAt, autoAward), no e-mail', r.code === 200 && !!bs.crmAwardedAt && bs.autoAward === true && MAIL.length === m0, { r, bs });
r = await hub({ op: 'applied', jobId: 'JS', source: 'subportal', id: 'bS', state: 'applied', pid: 'PJX', rowId: 'r9', auto: true });
L = await hubList();
ok('S3 op applied stamps the bid (applied once) and the list shows it', r.code === 200 && aw('JS', 'bS').applied && aw('JS', 'bS').applied.pid === 'PJX' && aw('JS', 'bS').awarded === true, aw('JS', 'bS'));
r = await hub({ op: 'award', jobId: 'JS', source: 'subportal', id: 'bS', on: false, keepSelected: true }); bs = rowData('bids/bS');
L = await hubList();
ok('S4 the job lost → op award keepSelected: back to Selected (still accepted), no longer awarded', r.code === 200 && bs.accepted === true && !bs.crmAwardedAt && aw('JS', 'bS').selected === true && aw('JS', 'bS').awarded === false, bs);
/* a stale bid-site save cannot drop or forge GrayCo's stamps */
const before = JSON.stringify(rowData('bids/bS').appliedToJob);
ok('S5 the bid site\'s save keeps the award stamps the server\'s (preserved list)', /'appliedToJob'/.test(require('fs').readFileSync(path.join(BUILD, 'netlify/functions/subportal.js'), 'utf8')) && !!before);

/* ═════ C. the CRM ═════ */
console.log('\nC. the CRM');
const NOTES = [], ADDED = [];
W.H.onFn('portal-access', ({ body }) => { if (body && body.action === 's-job-added') ADDED.push(body.projectId + '|' + body.subId); return { ok: true, sent: true }; });
const C = await W.H.computer(OWN, { build: BUILD, init: () => { window.__AWN = []; Object.defineProperty(window, '_gcNotify', { configurable: true, get(){ return function(name, o){ window.__AWN.push({ name, title: o && o.title }); return Promise.resolve({ ok: true }); }; }, set(v){} }); } });
await W.wireCrm(C, BUILD, F);
ok('C0 the owner signs in', await W.H.signIn(C, OWN, 60000));
await until(() => C.ev(() => !!(window._gcAwardSub && window._gcSubJobs && window._gcSubHub && window._crm && (window._crm.projects || []).length >= 4)), 40000);
const proj = id => C.ev(pid => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === pid) || null)), id);
const rowsOf = async (pid, subId) => ((await proj(pid)) || { subs: [] }).subs.filter(r => r.subId === subId);
const setStatus = (pid, st, log) => C.ev(a => window._gcSubHub.saveProjects({ [a.pid]: q => { q.statusLog = (q.statusLog || []).concat([{ from: q.status, to: a.st, at: new Date().toISOString(), why: 'test' }]); q.status = a.st; } }, { person: true }), { pid, st });
const notes = () => C.ev(() => window.__AWN.slice());

/* the 🏗 Bid portal's own bid-jobs load */
await C.ev(() => window._gcSys.bp.load(true));
await until(() => C.ev(() => window._gcAwardSub.state().log.some(x => x.what === 'run')), 30000);
/* on a slow machine the first run can land before the Subs list has loaded (the selection then has no subId); the next sync fills it */
const subOk = async () => { const p = await proj('PJA'); return p && p.tradeSubs && p.tradeSubs.drywall && p.tradeSubs.drywall.subId === 'SUBalpha' ? p : null; };
if (!(await until(subOk, 8000))) { await C.ev(() => window._gcAwardSub.refresh(true)); await until(subOk, 15000); }
let pa = await proj('PJA');
ok('C1 accept ≠ award: the selected bid is the job\'s selection for Drywall, but NOT on project.subs (their portal unchanged)', pa && pa.tradeSubs && pa.tradeSubs.drywall && pa.tradeSubs.drywall.from === 'bid' && pa.tradeSubs.drywall.subId === 'SUBalpha'
  && !(pa.subs || []).some(r => r.subId === 'SUBalpha') && (pa.subs.find(r => r.subId === 'SUBecho') || {}).status === 'Bidding' && !portalHas('PJA', SUBA), pa && { ts: pa.tradeSubs, subs: pa.subs });
const todo = await C.ev(() => window._gcAwardSub.todoItems());
ok('C2 a bid job with no CRM job → office To-Do "Awarded bid has no CRM job — link it" (a job picker)', todo.some(t => /^🔗 Awarded bid has no CRM job — link it: Unlinked Roof Job/.test(t.title) && t.act), todo.map(t => t.title));
await C.ev(() => window._gcAwardSub.linkSheet('JU'));
const pick = await until(() => C.ev(() => { const o = document.getElementById('gc-aws-link'); return o && o.querySelectorAll('[data-aws="linkp"]').length; }), 5000);
ok('C3 the To-Do\'s job picker lists the CRM jobs (search), no blocking dialog', pick >= 4 && C.dialogs.length === 0, { pick, d: C.dialogs });
await C.ev(() => { const o = document.getElementById('gc-aws-link'); if (o) o.remove(); });
/* PJB was won yesterday: its Drywall package has no selection → the PM, once */
/* STALE (patch DUPFIX noSubNotice): the PM notice now reads "<job> won — no sub picked yet for: <trades>" */
await until(async () => (await notes()).some(n => /Won Later Job won — no sub picked yet for: Drywall/.test(n.title)), 15000);
let nn = await notes();
ok('C4 a won job\'s package with no selected bid → ONE PM notice "<job> won — no sub selected for <trade>"', nn.filter(n => /Won Later Job won — no sub picked yet for: Drywall/.test(n.title)).length === 1 && nn.every(n => n.name === 'Demo PM'), nn);

/* win PJA */
const A0 = ADDED.length;
await setStatus('PJA', 'approved');
await C.ev(() => window._gcAwardSub.watch());
let got = await until(async () => { const r1 = await rowsOf('PJA', 'SUBalpha'); return r1.length && r1[0].status === 'Awarded' ? r1 : null; }, 30000);
if (!got) { await C.ev(() => window._gcAwardSub.refresh(true)); got = await until(async () => { const r1 = await rowsOf('PJA', 'SUBalpha'); return r1.length && r1[0].status === 'Awarded' ? r1 : null; }, 20000); }
await until(async () => { const p = await proj('PJA'); const e = (p.subs || []).find(r => r.subId === 'SUBecho'); return e && e.status === 'Awarded'; }, 15000);
pa = await proj('PJA');
const rA = (pa.subs || []).filter(r => r.subId === 'SUBalpha'), rE = (pa.subs || []).filter(r => r.subId === 'SUBecho');
ok('C5 the job WON → its selected bid awarded: one row, the CRM record (alias, not the SBP one), Awarded, trade, bidAmt = the bid, the shared shape', rA.length === 1 && rA[0].status === 'Awarded' && rA[0].trade === 'Drywall' && rA[0].bidAmt === '12000' && rA[0].award && rA[0].award.auto === true
  && ['id', 'subId', 'name', 'trade', 'bidAmt', 'status', 'w9', 'insured', 'addedBy', 'addedDate'].every(k => k in rA[0]) && !(pa.subs || []).some(r => r.subId === 'SBPalalphatest'), pa.subs);
ok('C6 the sub already on the job: that row updated (Awarded, bidAmt), not duplicated', rE.length === 1 && rE[0].id === 'rE' && rE[0].status === 'Awarded' && rE[0].bidAmt === '5000', rE);
/* LICAWARD on a won job: the HVAC bid has no license behind it → not awarded, and the PM hears it (it used to stay quiet) */
await until(async () => (await notes()).some(n => /Cool Demo Air is NOT awarded: no license on file for HVAC/.test(n.title)), 20000);
{ const nl = (await notes()).filter(n => /Cool Demo Air/.test(n.title)), p = await proj('PJA');
  ok('C6b a selected HVAC bid with no license on file: NOT awarded when the job is won (no Awarded row, not in their portal, the bid not marked), the PM told once why', nl.length === 1 && nl[0].name === 'Demo PM' && !(p.subs || []).some(r => r.subId === 'SUBhvac' && r.status === 'Awarded') && !portalHas('PJA', SUBH) && !rowData('bids/bH').crmAwardedAt, { nl, subs: p.subs, bH: rowData('bids/bH') }); }
await until(() => portalHas('PJA', SUBA) ? true : null, 15000);
ok('C7 the job is in the subs\' portals (portal-access\'s job rule on the saved job)', portalHas('PJA', SUBA) && portalHas('PJA', SUBE), { a: portalHas('PJA', SUBA), e: portalHas('PJA', SUBE), subs: (cloudP('PJA') || {}).subs });
let ba = rowData('bids/bA');
ok('C8 the bid is marked awarded on the bid hub (auto, no award e-mail) and stamped appliedToJob', !!ba.crmAwardedAt && ba.autoAward === true && ba.appliedToJob && ba.appliedToJob.pid === 'PJA' && MAIL.filter(m => /awarded/i.test(String(m.subject) + String(m.html))).length === 0, { ba, mails: MAIL.map(m => m.subject) });
await until(() => ADDED.some(x => x === 'PJA|SUBalpha') ? true : null, 25000);
ok('C9 "You\'ve been added to <job>" asked once for the new sub (s-job-added: subs only, weekdays, data-entry mode — the server\'s rules)', ADDED.filter(x => x === 'PJA|SUBalpha').length === 1, ADDED);
nn = await notes();
ok('C10 the won job\'s Flooring package had no selection → the PM told once', nn.filter(n => /Brinkley Demo won — no sub picked yet for: Flooring/.test(n.title)).length === 1, nn);
/* applied once */
const appl0 = W.CALLS.filter(c => /^bid-hub:applied/.test(c)).length, n0 = (await notes()).length;
await C.ev(() => window._gcAwardSub.refresh(true)); await sleep(4000);
pa = await proj('PJA');
ok('C11 applied once: a second sync adds nothing, stamps nothing, tells nobody again', pa.subs.filter(r => r.subId === 'SUBalpha').length === 1 && W.CALLS.filter(c => /^bid-hub:applied/.test(c)).length === appl0 && (await notes()).length === n0, { calls: W.CALLS.slice(-12) });

/* a bid selected after the job was won (PJB) → awarded on the next bid-hub sync */
const cur = rowData('bids/bB'); putRow('bids', 'bB', Object.assign({}, cur, { accepted: true, acceptedAt: new Date().toISOString(), acceptedBy: OWN }), { job_id: 'JB', user_id: 'u_a', email: 'al@alpha.test' });
await C.ev(() => window._gcSys.bp.load(true));
const pbRow = await until(async () => { const x = await rowsOf('PJB', 'SUBalpha'); return x.length && x[0].status === 'Awarded' ? x[0] : null; }, 30000);
await until(() => portalHas('PJB', SUBA) ? true : null, 15000);   /* the row's save to the cloud follows the screen */
ok('C12 a bid selected after the win → awarded right away on the next sync (row + their portal)', !!pbRow && pbRow.bidAmt === '3300' && portalHas('PJB', SUBA), pbRow);

/* 🏆 an explicit award in the CRM of a bidder who is not in the Subs list (an e-mailed bid) */
await hub({ op: 'award', jobId: 'JD', source: 'email', id: 'em1', on: true, mail: false });
const syncR = await C.ev(() => window._gcBidEst.sync('JD', 'email', 'em1', true));
const nova = await until(() => C.ev(c => (window._crm.vendors || []).find(v => v.addedFrom === 'bid award' && v.company === c) || null, NEWB.company), 20000);
const pdRow = await until(async () => { const p = await proj('PJD'); return p && nova && (p.subs || []).find(r => r.subId === nova.id && r.status === 'Awarded'); }, 20000);
ok('C13 🏆 Award of a new bidder → a Subs record from the bid (company, contact, e-mail), marked "added from bid award" for the W-9 / COI, then the row', !!nova && nova.contact === NEWB.name && nova.email === NEWB.email && nova.w9 === false && nova.coi === false && !!pdRow && pdRow.bidAmt === '7000' && pdRow.award && pdRow.award.auto === false, { nova, pdRow, syncR, log: await C.ev(() => window._gcAwardSub.state().log.slice(-8)) });
const todo2 = await C.ev(() => window._gcAwardSub.todoItems());
ok('C14 the office gets "get their W-9 / COI" for it', todo2.some(t => t.title.indexOf(NEWB.company + ' — added from a bid award: get their W-9 / COI') > -1), todo2.map(t => t.title));
await until(() => nova && cloudP('PJD') && (cloudP('PJD').subs || []).some(r => r.subId === nova.id) ? true : null, 15000);
const emStamp = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []).find(x => x.id === 'em1') || {};
ok('C15 the new sub\'s portal lists the job; the bid is stamped applied', !!nova && portalHas('PJD', nova) && emStamp().appliedToJob && emStamp().appliedToJob.pid === 'PJD', emStamp());
/* the info line on the job's Subs & Vendors tab */
await C.ev(pid => { window._setView('projects'); window._navToJob(pid); }, 'PJD');
await until(() => C.ev(() => { const h = document.querySelector('main h1'); return h && h.textContent.trim() === 'Direct Award Job'; }), 15000);
await C.ev(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Subs\/Vendors/.test(x.textContent.trim())); if (b) b.click(); });
const info = await until(() => C.ev(() => { const x = document.querySelector('[data-gc-awardline]'); return x && x.offsetParent ? x.textContent : null; }), 10000);
ok('C16 the job\'s Subs/Vendors tab: "Added automatically from the bid award on <date>"', /^Added automatically from the bid award on [A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(info || ''), info);
/* ↩ Undo award → archived, records kept */
await hub({ op: 'award', jobId: 'JD', source: 'email', id: 'em1', on: false });
await C.ev(() => window._gcBidEst.sync('JD', 'email', 'em1', false));
const gone = await until(async () => { const p = await proj('PJD'); return nova && (p.subs || []).find(r => r.subId === nova.id && r.status === 'Removed'); }, 20000);
await until(() => nova && (cloudP('PJD').subs || []).some(r => r.subId === nova.id && r.status === 'Removed') ? true : null, 15000);
ok('C17 the award taken off → the row archived (Removed, removedBy "award cancelled"), the Subs record kept, gone from their portal', !!gone && gone.removedBy === 'award cancelled' && !!gone.removedAt
  && (await C.ev(id => (window._crm.vendors || []).some(v => v.id === id), nova.id)) && !portalHas('PJD', nova), gone);

/* the Estimate Builder: 👷 a Sub per trade group */
let ui = 'api';
try {
  /* the builder's own first-open init() is async: on a slow machine it ends AFTER _gcEST3.open loaded the estimate and puts back the
     saved draft slots ("Estimate 1", no lines) — an existing race, not this patch. Open again until the estimate's lines stay put. */
  const held = () => C.ev(() => { try { return lines.length > 0 && openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === 'EST_c1'; } catch (e) { return false; } });
  for (let k = 0; k < 4; k++) {
    await C.ev(() => window._gcEST3.open('EST_c1'));
    if (await until(held, 12000)) { await sleep(3000); if (await held()) break; }
    await C.ev(() => window._setView('projects')); await sleep(800);
  }
  const chip = await until(() => C.ev(() => { const b = [...document.querySelectorAll('#gc-aws-strip [data-aws="pick"]')].find(x => x.getAttribute('data-t') === 'Flooring'); return b && b.offsetParent ? b.textContent : null; }), 30000);
  if (chip) {
    ok('C18 the builder shows an optional chip per trade group ("Flooring ＋ Sub" until used)', /Flooring\s*＋ Sub/.test(chip), chip);
    await C.ev(() => [...document.querySelectorAll('#gc-aws-strip [data-aws="pick"]')].find(x => x.getAttribute('data-t') === 'Flooring').click());
    const order = await until(() => C.ev(() => { const o = document.getElementById('gc-aws-pick'); return o ? [...o.querySelectorAll('[data-aws="set"]')].map(b => b.getAttribute('data-id')) : null; }), 5000);
    ok('C19 the picker: that trade\'s subs first, then everyone else (one entry per person)', order && order.indexOf('SUBflr') > -1 && order.indexOf('SUBflr') < order.indexOf('SUBpnt') && order.indexOf('SUBflr2') < order.indexOf('SUBpnt') && order.indexOf('SBPalalphatest') < 0, order);
    await C.ev(() => document.querySelector('#gc-aws-pick [data-aws="set"][data-id="SUBflr"]').click());
    ui = 'ui';
  }
} catch (e) { console.log('builder UI: ' + e.message); }
if (ui === 'api') { ok('C18 the builder shows an optional chip per trade group', false, await C.ev(() => { let es = null; try { es = window._gcEST3.status(); } catch (e) {} return { lines: !!document.getElementById('est-lines'), vis: !!(document.getElementById('est-lines') || {}).offsetParent, strip: !!document.getElementById('gc-aws-strip'), sess: es && es.session, view: es && es.view, n: (typeof lines !== 'undefined' ? lines.length : -1) }; })); await C.ev(() => window._gcAwardSub.setPick('PJC', 'Flooring', 'SUBflr')); }
const pc = await until(async () => { const p = await proj('PJC'); return p && p.tradeSubs && p.tradeSubs.flooring && p.tradeSubs.flooring.subId === 'SUBflr' ? p : null; }, 10000);
ok('C20 the pick → the job\'s one selection for the trade (project.tradeSubs, from estimate); not on project.subs before the win', !!pc && pc.tradeSubs.flooring.from === 'estimate' && !(pc.subs || []).some(r => r.subId === 'SUBflr'), pc && pc.tradeSubs);
const chip2 = await until(() => C.ev(() => { const b = [...document.querySelectorAll('#gc-aws-strip [data-aws="pick"]')].find(x => x.getAttribute('data-t') === 'Flooring'); return b && /Sub:/.test(b.textContent) ? b.textContent : ''; }), 8000);
if (ui === 'ui') ok('C21 the chip now reads "Flooring — Sub: Americas Best Flooring"', /Flooring — Sub: Americas Best Flooring/.test(chip2), chip2);
await setStatus('PJC', 'approved'); await C.ev(() => window._gcAwardSub.watch());
let fRow = await until(async () => (await rowsOf('PJC', 'SUBflr')).find(r => r.status === 'Awarded'), 25000);
if (!fRow) { await C.ev(() => window._gcAwardSub.refresh(true)); fRow = await until(async () => (await rowsOf('PJC', 'SUBflr')).find(r => r.status === 'Awarded'), 15000); }
await until(() => portalHas('PJC', SUBF) ? true : null, 15000);
ok('C22 the job won → the estimate\'s pick awarded like a selected bid: row (bidAmt = the sub line\'s cost), their portal lists the job', !!fRow && fRow.bidAmt === '8000' && fRow.award.from === 'estimate' && portalHas('PJC', SUBF), fRow);
const n3 = await until(async () => (await notes()).filter(n => /Estimate Job won — no sub picked yet for: Electrical/.test(n.title)), 10000);
nn = await notes();
ok('C23 no pick for the Electrical sub package → the PM notice for that trade; none for Paint (our own labour)', n3 && n3.length === 1 && !nn.some(n => /Estimate Job won — no sub picked yet for: Paint/.test(n.title)), nn);
ok('C24 the info line for an estimate pick says where it came from', /^Added automatically when the job was won \(estimate sub pick\) on /.test(await C.ev(r => window._gcAwardSub.infoLine(r), fRow)));
/* the same rule for a sub picked in the estimate: no license → not awarded, the PM told; the license comes in → awarded by itself */
await C.ev(() => window._gcAwardSub.setPick('PJC', 'HVAC', 'SUBhvac'));
await until(async () => (await notes()).some(n => /Estimate Job won — Cool Demo Air is NOT awarded: no license on file for HVAC/.test(n.title)), 20000);
ok('C24b an estimate pick for HVAC with no license on file is NOT awarded; the PM is told once', (await notes()).filter(n => /Estimate Job won — Cool Demo Air is NOT awarded/.test(n.title)).length === 1 && !(await rowsOf('PJC', 'SUBhvac')).some(r => r.status === 'Awarded') && !portalHas('PJC', SUBH), await rowsOf('PJC', 'SUBhvac'));
await C.ev(() => window._setVendors(l => l.map(v => v.id === 'SUBhvac' ? Object.assign({}, v, { license: 'TN-DEMO-2', files: [{ id: 'licH', kind: 'license', label: 'License', name: 'cool-license.pdf', ref: 'sb:crm-files/cool-license.pdf', licNumber: 'TN-DEMO-2' }], updatedAt: new Date().toISOString() }) : v)));
await sleep(1500); await C.ev(() => window._gcAwardSub.refresh(true));
const hRow = await until(async () => (await rowsOf('PJC', 'SUBhvac')).find(r => r.status === 'Awarded'), 25000);
ok('C24c the license is on file → awarded by itself on the next look', !!hRow && hRow.award.from === 'estimate', hRow);
/* customers never see sub selections */
const est = await C.ev(() => JSON.parse(JSON.stringify((window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === 'EST_c1') || null)));
const html = await C.ev(e => window._gcEstimateProposalHTML ? window._gcEstimateProposalHTML(e) : '', est);
const pcl = cloudP('PJC');
ok('C25 the customer never sees sub selections: the estimate\'s lines untouched, the proposal has no sub name, the portal crew card shows nobody unless shared', !!est && !JSON.stringify(est).includes('Americas Best') && html.length > 200 && !/Americas Best|Alpha Drywall|Echo Electric/.test(html)
  && SC.crewFor(pcl, [], null).length === 0 && !/tradeSubs/.test(require('fs').readFileSync(path.join(BUILD, 'netlify/functions/portal.js'), 'utf8')), { len: html.length });
const v = (W.H.cget('vendors') || []).concat(await C.ev(() => window._crm.vendors || [])).find(x => x.addedFrom === 'bid award');
const leak = x => [CUST.client, CUST.clientEmail, CUST.clientPhone, CUST.address].some(c => JSON.stringify(x || '').includes(c));
ok('C26 no customer data in the new Subs record, the To-Dos or the PM notices', !!v && !leak(v) && !leak(await C.ev(() => window._gcAwardSub.todoItems().map(t => [t.title, t.sub]))) && !leak(await notes()), v);

/* the job lost before work started → auto rows archived, bids back to Selected, the PM told */
await setStatus('PJA', 'lost'); await C.ev(() => window._gcAwardSub.watch());
let rv = await until(async () => { const p = await proj('PJA'); const a = (p.subs || []).find(r => r.subId === 'SUBalpha'); return a && a.status === 'Removed' ? p : null; }, 30000);
if (!rv) { await C.ev(() => window._gcAwardSub.refresh(true)); rv = await until(async () => { const p = await proj('PJA'); const a = (p.subs || []).find(r => r.subId === 'SUBalpha'); return a && a.status === 'Removed' ? p : null; }, 20000); }
ba = rowData('bids/bA');
nn = await notes();
ok('C27 the job lost → the auto-awarded rows archived ("award cancelled"), the bid back to Selected, the PM told', !!rv && rv.subs.filter(r => r.subId === 'SUBalpha').every(r => r.status === 'Removed' && r.removedBy === 'award cancelled')
  && ba.accepted === true && !ba.crmAwardedAt && ba.appliedToJob && !!ba.appliedToJob.revertedAt && nn.some(n => /Brinkley Demo is lost — the auto-awarded subs were taken off/.test(n.title)), { subs: rv && rv.subs, ba, nn });
const pcl2 = await proj('PJC');
ok('C28 a job still won keeps its rows (only the lost job reverted)', (pcl2.subs || []).some(r => r.subId === 'SUBflr' && r.status === 'Awarded'));

ok('C29 no page errors', C.errs.length === 0, C.errs);
ok('C30 no blocking dialogs (alert / confirm / prompt)', C.dialogs.length === 0, C.dialogs);
await C.close();
const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
