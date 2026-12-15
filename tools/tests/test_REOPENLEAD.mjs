// test_REOPENLEAD.mjs <build-dir> — patch REOPENLEAD (owner 12/15: a lead marked Lost and opened back up did not show as a live lead /
// estimating everywhere). Made-up data only.
//   A. node: patch re-run "already patched"; reopenlead.js loaded; the reopen rule (every Lost mark off, history kept, expired waived).
//   B. owner, desktop (offline harness): mark a bid Lost → hidden from the Leads list, 🧮 Estimating's open bids; reopen with the drawer's
//      stage picker (the real select) → visible in the list, the estimator's bids / counts, not expired, alerts eligible; history kept.
//      A lead left half-reopened by the old code (stage Estimating, bid status Lost, inbox item dismissed, bid job deleted by the Lost):
//      hidden; the drawer says why; ↺ Reopen fully → visible, the Lead Inbox item restored, the bid portal job restored (only that one).
//   C. the estimator (desktop): the reopened bids are in their Leads list.
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/reopen/';
fs.mkdirSync(SHOTS, { recursive: true });

console.log('A. node');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reo-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, T);
  const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_REOPENLEAD.py'), f], { encoding: 'utf8' });
  ok('A1 re-run: "already patched", nothing changed', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === T, out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
ok('A2 reopenlead.js loaded; moveStage / 🧮 Estimating / expired use it', /<script src="reopenlead\.js" id="gc-patch-reopenlead">/.test(T) && /RO\.apply\(l, st, myName\(\) \|\| myEmail\(\), at\)/.test(T) && /W\._gcLeadReopen\.apply\(l, more\.__reopen, who, at\)/.test(T) && /W\._gcLeadReopen\.waivesDue\(l, ms\)/.test(T));
const W0 = { console: { log(){} }, localStorage: { getItem(){ return null; } } }; W0.window = W0; vm.createContext(W0);
vm.runInContext(fs.readFileSync(path.join(BUILD, 'reopenlead.js'), 'utf8'), W0);
const R = W0._gcLeadReopen;
{
  const l = { id: 'X1', name: 'Sample Bid', stage: 'Lost', status: 'lost', bidStatus: 'Lost', notBidding: true, notBiddingBy: 'A', lostAt: '2026-12-01T10:00:00Z', lostReason: 'price', bidDue: '2026-12-05T14:00',
    stageHistory: [{ from: 'Estimating', to: 'Lost', at: '2026-12-01T10:00:00Z', by: 'Sample Person' }] };
  ok('A3 lostish: a Lost lead / a half-reopened one / an open one / an archived one', R.lostish(l) && R.lostish({ stage: 'Estimating', bidStatus: 'Lost' }) && !R.lostish({ stage: 'Estimating', bidStatus: 'Estimating' }) && !R.lostish({ stage: 'Lost', archived: true }));
  const e = R.apply(l, 'Estimating', 'Sample Owner', '2026-12-15T15:00:00Z');
  ok('A4 apply: every Lost mark off; stage Estimating, bid status Estimating, status open', !R.lostish(l) && l.stage === 'Estimating' && l.bidStatus === 'Estimating' && l.status === 'open' && l.notBidding === false && !l.lostAt && !l.lostReason, l);
  ok('A5 history kept: reopenHistory (lost reason, when, by whom, the old marks), stage history, "↺ Reopened by Sample Owner 12/15/2026"', e && l.reopenHistory.length === 1 && l.reopenHistory[0].lostReason === 'price' && l.reopenHistory[0].lostBy === 'Sample Person' && l.reopenHistory[0].was.bidStatus === 'Lost'
    && l.stageHistory.length === 2 && l.stageHistory[1].why === 'reopened' && /↺ Reopened by Sample Owner 12\/15\/2026 → Estimating \(was lost: price\)/.test(l.activity[0].text), l);
  ok('A6 a bid reopened after its bid date is not expired; a later bid date still counts', R.waivesDue(l, Date.parse('2026-12-05T14:00')) && !R.waivesDue(l, Date.parse('2026-12-20T14:00')) && !R.waivesDue({}, 1));
  ok('A7 🧮 Estimating status → stage: Submitted = Estimate Sent; Reviewing = the stage before the Lost', R.stageForBid('Submitted', {}) === 'Estimate Sent' && R.stageForBid('Reviewing', { stageHistory: [{ from: 'Site Visit', to: 'Lost' }] }) === 'Site Visit');
}

const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'wjohnson@grayco-cs.com', ESTE = 'sbiffle@grayco-cs.com', ON = 'Wesley Johnson', EN = 'Demo Estimator';
H.resetCloud();
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), ahead = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 16);
H.cset('users', [
  { id: 'u1', name: ON, email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: EN, email: ESTE, role: 'Estimator', active: true }]);
const L = (id, name, extra) => Object.assign({ id, name, client: 'Sample GC ' + id, address: '1 Demo St', city: 'Memphis', stage: 'Estimating', status: 'new', type: 'Commercial', leadKind: 'Commercial', bidRole: 'sub', source: 'BuildingConnected',
  estimator: EN, estimatorEmail: ESTE, assignManual: true, assignedTo: EN, assignedBy: ON, assignedAt: ago(4), priority: 8, bidDue: ahead(6), bidStatus: 'Estimating', createdAt: ago(9), receivedAt: ago(9), updatedAt: ago(3), contactedAt: ago(8) }, extra || {});
H.cset('leads', [
  L('LR1', 'Sample Waters Apartments'),
  L('LR2', 'Sample Lakeside Clinic', { inboxId: 'LI-r2', inboxRev: 1, inboxState: 'assigned', bidDue: ago(3).slice(0, 16), status: 'lost', bidStatus: 'Lost', lostAt: ago(2), lostReason: 'Not bidding (bid job deleted)', lostPortalJob: 'BJR2',
    stageHistory: [{ from: 'Estimating', to: 'Lost', at: ago(2), by: ON }, { from: 'Lost', to: 'Estimating', at: ago(1), by: ON }], stageChangedAt: ago(1) }),
  L('LR3', 'Sample Open Warehouse'),
  L('LR4', 'Sample Gone Office', { stage: 'Lost', bidStatus: 'Lost', lostAt: ago(5), lostReason: 'price' })]);
['projects', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
const ITEMS = [{ id: 'LI-r2', status: 'dismissed', reason: 'Not bidding (bid job deleted)', rev: 1, title: 'Sample Lakeside Clinic', type: 'commercial', source: 'BuildingConnected', city: 'Memphis', leadId: 'LR2', estimator: EN, estimatorEmail: ESTE, bidDue: ago(3).slice(0, 16), receivedAt: ago(9), updatedAt: ago(2), bidRole: 'sub' }];
const INB = { acts: [] };
H.onFn('bid-inbox', ({ query, body, method }) => {
  const q = query || {};
  if (q.notify) return { ok: true, sent: true };
  if (q.act || (body && body.op && method === 'POST')) { INB.acts.push(body); if (body.op === 'restore') { const it = ITEMS.find(x => x.id === body.id); if (it) it.status = 'imported'; } return { ok: true }; }
  return { ok: true, lite: true, items: JSON.parse(JSON.stringify(ITEMS)), at: new Date().toISOString() };
});
const JOBS = [{ id: 'BJR2', title: 'Sample Lakeside Clinic', crmLeadId: 'LR2', status: 'archived', visibility: 'private', archivedFrom: { status: 'open', visibility: 'private' } },
  { id: 'BJX', title: 'Sample Other Job', crmLeadId: 'LR9', status: 'archived', visibility: 'private' }];
const HUB = { calls: [] };
H.onFn('bid-hub', ({ query, body }) => {
  if (body && body.op) { HUB.calls.push(body); if (body.op === 'restore') { const j = JOBS.find(x => x.id === body.jobId); if (j) j.status = 'open'; return { ok: true, jobId: body.jobId }; } return { ok: true }; }
  if (query && query.jobs) return { ok: true, jobs: JSON.parse(JSON.stringify(JOBS)), me: { admin: true, canPublic: true } };
  return { ok: true };
});

const OPEN = [];
async function open(email, who){
  const c = await H.computer(who, { build: BUILD, mobile: false, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.leads || []).length >= 4 && window._gcLeadReopen && window._gcLeadsHub), null, 60000);
  await sleep(2500);
  return c;
}
async function toLeads(c){
  return c.ev(async () => { window._setView('leads'); for (let i = 0; i < 40; i++) { await new Promise(z => setTimeout(z, 300)); if (document.querySelector('#gc-leads-hub tr.gcl-lr')) break; } await new Promise(z => setTimeout(z, 800)); return true; });
}
const rowIds = c => c.ev(() => [...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(tr => tr.getAttribute('data-gcl-id')));
const leadOf = (c, id) => c.ev(id => JSON.parse(JSON.stringify((window._crm.leads || []).find(l => l && l.id === id) || null)), id);
const state = (c, id) => c.ev(id => { const l = (window._crm.leads || []).find(x => x && x.id === id); const K = window._gcLeadsHubKit, A = window._gcLA;
  return { shut: !!K.shut(l), stage: K.stageOf(l), expired: !!window._gcBidExpired(l), la: A._test.statusOf(l), estBids: A.bids('Demo Estimator').indexOf(id) > -1, nc: window._gcLeadNC ? !!window._gcLeadNC.shut(l) : null }; }, id);
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));
const redraw = c => c.ev(async () => { try { window._gcLeadsHub.redraw(); } catch (e) {} await new Promise(z => setTimeout(z, 900)); });

console.log('B. owner, desktop');
const A = await open(OWN, 'owner');
await toLeads(A);
let ids = await rowIds(A);
ok('B1 before: the open bid (LR1) is in the Leads list; the half-reopened LR2 and the lost LR4 are not', ids.includes('LR1') && ids.includes('LR3') && !ids.includes('LR2') && !ids.includes('LR4'), ids);
let s2 = await state(A, 'LR2');
ok('B2 the half-reopened lead (old code): stage Estimating, yet shut + 🧮 Estimating says Lost', s2.stage === 'Estimating' && s2.shut && s2.la === 'Lost', s2);
const cnt0 = await A.ev(() => window._gcLA.stats('Demo Estimator'));
/* mark LR1 lost (the hub's own save, reason given, as the ✖ Lost button does after its question) */
await A.ev(async () => { await window._gcLeadsHub.moveStage('LR1', 'Lost', 'price too high'); await new Promise(z => setTimeout(z, 900)); });
await redraw(A); ids = await rowIds(A);
let s1 = await state(A, 'LR1');
ok('B3 marked Lost → hidden from the Leads list and the estimator\'s open bids', !ids.includes('LR1') && s1.shut && s1.la === 'Lost', { ids, s1 });
/* reopen with the drawer's stage picker (the real select, a change event) */
const pick = await A.ev(async () => { window._gcLeadsHub.open('LR1'); await new Promise(z => setTimeout(z, 700)); const sel = document.querySelector('#gcl-drawer select[data-d="stage"]'); if (!sel) return { err: 'no stage select' };
  sel.value = 'Estimating'; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(z => setTimeout(z, 1800)); return { ok: true }; });
await A.ev(async () => { try { window._gcLeadsHub.close(); } catch (e) {} });
await redraw(A); ids = await rowIds(A);
let l1 = await leadOf(A, 'LR1'); s1 = await state(A, 'LR1');
ok('B4 reopened with the stage picker → back in the Leads list', pick.ok && ids.includes('LR1'), { pick, ids });
ok('B5 ... a live lead everywhere: not shut, 🧮 Estimating = Estimating, the estimator\'s bids include it, Lead NC (alerts) open', !s1.shut && s1.la === 'Estimating' && s1.estBids && s1.nc === false, s1);
ok('B6 ... history kept: reopenHistory with the lost reason, stage history Lost → Estimating, "↺ Reopened by Wesley Johnson"', l1 && l1.reopenHistory && l1.reopenHistory[0].lostReason === 'price too high' && !l1.lostReason && !l1.lostAt
  && (l1.stageHistory || []).some(h => h.from === 'Lost' && h.to === 'Estimating' && h.by === ON) && (l1.activity || []).some(a => /↺ Reopened by Wesley Johnson/.test(a.text)), l1 && { rh: l1.reopenHistory, sh: l1.stageHistory });
/* the half-reopened lead: the drawer says why; ↺ Reopen fully */
const bar = await A.ev(async () => { window._gcLeadsHub.open('LR2'); await new Promise(z => setTimeout(z, 1500)); const b = document.querySelector('#gcl-drawer [data-gcl-reopenbar]'); if (b) b.scrollIntoView({ block: 'center' }); await new Promise(z => setTimeout(z, 300)); return b ? b.innerText : ''; });
ok('B7 the drawer of the half-reopened lead says it still carries Lost marks (bid status Lost)', /still carries Lost marks/.test(bar) && /bid status Lost/.test(bar), bar);
await A.page().screenshot({ path: path.join(SHOTS, 'reopen_drawer_bar.png') });
await A.ev(async () => { const b = document.querySelector('#gcl-drawer [data-d="reopenfix"]'); if (b) b.click(); await new Promise(z => setTimeout(z, 2500)); try { window._gcLeadsHub.close(); } catch (e) {} });
await sleep(1500);
await redraw(A); ids = await rowIds(A);
const l2 = await leadOf(A, 'LR2'); s2 = await state(A, 'LR2');
ok('B8 ↺ Reopen fully → LR2 in the Leads list, not shut, not expired (bid date before the reopen), 🧮 Estimating = Estimating', ids.includes('LR2') && !s2.shut && !s2.expired && s2.la === 'Estimating' && s2.estBids, { ids, s2 });
ok('B9 the Lead Inbox item restored (op restore, this item only)', INB.acts.filter(a => a.op === 'restore').length === 1 && INB.acts.some(a => a.op === 'restore' && a.id === 'LI-r2' && a.leadId === 'LR2'), INB.acts);
ok('B10 the bid portal job the Lost deleted is restored (logged with why), no other job touched', HUB.calls.filter(c => c.op === 'restore').length === 1 && HUB.calls.some(c => c.op === 'restore' && c.jobId === 'BJR2' && /lead reopened/.test(c.why)), HUB.calls);
ok('B11 LR2 history: reopenHistory keeps the reason + the deleted job; a note lists what came back', l2 && l2.reopenHistory && l2.reopenHistory[0].lostReason === 'Not bidding (bid job deleted)' && l2.reopenHistory[0].was.lostPortalJob === 'BJR2' && !l2.lostPortalJob
  && (l2.activity || []).some(a => /Lead Inbox item restored/.test(a.text) && /Bid portal job restored/.test(a.text)), l2 && { lpj: l2.lostPortalJob, st: l2.status, bs: l2.bidStatus, act: (l2.activity || []).map(a => a.text) });
const cnt1 = await A.ev(() => window._gcLA.stats('Demo Estimator'));
ok('B12 counts: the estimator\'s open bid count went up by the reopened lead (LR2)', JSON.stringify(cnt1) !== JSON.stringify(cnt0), { cnt0, cnt1 });
ok('B13 an untouched lost lead (LR4) stays lost and hidden; nothing reopened by itself', !ids.includes('LR4') && (await state(A, 'LR4')).shut);
/* 🧮 Estimating's status picker: Lost, then Estimating again (the old code left the stage Lost) */
await A.ev(async () => { await window._gcLA.setStatus('LR3', 'Lost'); await new Promise(z => setTimeout(z, 900)); });
let s3 = await state(A, 'LR3');
ok('B15 🧮 Estimating → Lost: hidden (shut, Lost)', s3.shut && s3.la === 'Lost', s3);
await A.ev(async () => { await window._gcLA.setStatus('LR3', 'Estimating'); await new Promise(z => setTimeout(z, 900)); });
for (let i = 0; i < 10; i++) { await redraw(A); ids = await rowIds(A); if (ids.includes('LR3')) break; await sleep(1000); } s3 = await state(A, 'LR3'); const l3 = await leadOf(A, 'LR3');
ok('B16 🧮 Estimating → Estimating again: reopened (stage Estimating, in the list, history kept)', ids.includes('LR3') && !s3.shut && s3.la === 'Estimating' && l3.stage === 'Estimating' && (l3.reopenHistory || []).length === 1, { ids, s3, st: l3 && l3.stage, rh: l3 && l3.reopenHistory });
await A.ev(() => { window.scrollTo(0, 0); const t = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LR1"]'); if (t) { t.style.outline = '3px solid #f59e0b'; t.scrollIntoView({ block: 'center' }); } });
await A.page().screenshot({ path: path.join(SHOTS, 'reopen_leads_list.png') });
ok('B14 no page errors, no dialogs', !errsOf(A).length && !(A.dialogs || []).length, { e: errsOf(A), d: A.dialogs });

console.log('C. estimator');
const E = await open(ESTE, 'estimator');
await toLeads(E); await redraw(E);
ids = await rowIds(E);
ok('C1 the estimator\'s Leads list has both reopened bids', ids.includes('LR1') && ids.includes('LR2') && !ids.includes('LR4'), ids);
ok('C2 no page errors for the estimator', !errsOf(E).length, errsOf(E));

for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
