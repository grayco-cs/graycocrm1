// test_MONEYREVIEW.mjs <build-dir> [shots-dir] — patch MONEYREVIEW (owner 12/14, Review 6: job money decisions).
// Offline. Made-up jobs, subs and money only; every server dependency is a local fake; nothing live.
//   A  pure rules: pay app → invoice (make / no double / link a typed one / paid), bank payment file (approved only, net of retainage,
//      one row per sub, no formula cells), retainage receivable + payable, the series allowlist (payment_reminder), Money In partialPaid
//   B  the server parts with fakes: sub bill 48 h → office To-Do + PM note + pushes (once), retainage release card on a complete job,
//      past-due reminders: first card waits for a person, later steps send by themselves only after a PERSON approved the first
//   C  the index.html patch (markers, idempotent) + the pages (browser, desktop 1440 + phone 390): 🧾 Sub check run with the 🏦 bank
//      payment file, the job money tiles with Retainage, pay app → invoice on the page — no pop-ups, no page errors, no sideways scroll
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Module = require('module');
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const FN = path.join(build, 'netlify', 'functions');
function fake(rel, exp){ const id = require.resolve(path.join(FN, rel)); const m = new Module(id); m.filename = id; m.loaded = true; m.exports = exp; require.cache[id] = m; return exp; }

/* ══ A. pure rules ══ */
console.log('A1 pay app → invoice');
const MR = require(path.join(build, 'moneyreview.js'));
const JOB = { id: 'PJ1', name: 'Sample Tenant Finish', client: 'Sample GC LLC', autoPO: 'S101', payApps: [
  { id: 'PA1', n: 1, status: 'queued', due: 9000, retainage: 1000, completed: 10000, approvalId: 'appr_payapp_PJ1_1', periodTo: '2026-11-30' },
  { id: 'PA2', n: 2, status: 'queued', due: 4500, retainage: 1500, completed: 15000, approvalId: 'appr_payapp_PJ1_2' },
  { id: 'PA3', n: 3, status: 'draft', due: 100 }] };
const cards = [{ id: 'appr_payapp_PJ1_1', status: 'sent', sentAt: '2026-12-02T15:00:00Z' }, { id: 'appr_payapp_PJ1_2', status: 'waiting' }];
let pl = MR.plans([JOB], [], cards);
ok(pl.length === 1 && pl[0].op === 'make' && pl[0].inv.id === 'INV_PA_PJ1_PA1' && pl[0].inv.payAppId === 'PA1' && pl[0].inv.amt === 9000 && pl[0].inv.type === 'client' && pl[0].inv.status === 'sent' && pl[0].inv.source === 'pay-app' && pl[0].inv.due === '2027-01-01', 'A1a approved pay app #1 → ONE client invoice (payAppId, amount due, due +30); #2 still waiting and the draft → nothing', pl);
ok(!pl[0].inv.noSend && pl[0].inv.date === '2026-12-02', 'A1b dated the day it was approved and sent; not marked history (so it shows and is reminded)');
ok(MR.plans([JOB], [pl[0].inv], cards).length === 0, 'A1c run again with the invoice there → nothing (never a second one)');
const typed = { id: 'INV_TYPED', pid: 'PJ1', type: 'client', amt: 9000, status: 'sent' };
pl = MR.plans([JOB], [typed], cards);
ok(pl.length === 1 && pl[0].op === 'link' && pl[0].id === 'INV_TYPED' && pl[0].patch.payAppId === 'PA1', 'A1d an invoice the office already typed (same job, same amount) is LINKED, not doubled', pl);
const paidJob = JSON.parse(JSON.stringify(JOB)); paidJob.payApps[0].status = 'paid'; paidJob.payApps[0].paidAt = '2026-12-10T10:00:00Z';
pl = MR.plans([paidJob], [Object.assign({}, typed, { payAppId: 'PA1' })], cards);
ok(pl.length === 1 && pl[0].op === 'update' && pl[0].patch.status === 'paid' && pl[0].patch.paidDate === '2026-12-10', 'A1e pay app marked paid → its invoice paid', pl);
const gcJob = { id: 'PJ2', name: 'GC job', client: 'GC Co', payApps: [{ id: 'PB1', n: 4, status: 'queued', due: 777 }] };
ok(MR.plans([gcJob], [], [{ id: 'appr_gcp_pa_AIA_PJ2_4', status: 'scheduled' }]).length === 1, 'A1f a GC-portal pay app (approved, waiting for 7 AM) counts as approved too');

console.log('A2 bank payment file');
const run = { date: '2026-12-18', lines: [{ id: 'B1', sub: 'Sample Framing', amt: 1000, invNum: 'F-1' }, { id: 'B2', sub: 'Sample Framing', amt: 500, invNum: 'F-2' }, { id: 'B3', sub: '=Sample Drywall', amt: 300, invNum: 'D-9' }, { id: 'B4', sub: 'Sample Paint', amt: 200 }] };
const binvs = [{ id: 'B1', type: 'sub', subId: 'S1', status: 'approved', amt: 1000, retainage: 100, invNum: 'F-1' }, { id: 'B2', type: 'sub', subId: 'S1', status: 'approved', amt: 500, invNum: 'F-2' },
  { id: 'B3', type: 'sub', subId: 'S2', status: 'approved', amt: 300, invNum: 'D-9' }, { id: 'B4', type: 'sub', status: 'received', amt: 200 }];
const bf = MR.bankFile(run, binvs), rows = bf.csv.trim().split('\r\n');
ok(bf.payees === 2 && bf.total === 1700 && rows.length === 3, 'A2a approved bills only, one row per sub: 2 payees, $1,700 (Framing 900 + 500 net, Drywall 300)', bf);
ok(rows[0] === 'Payee name,Payee ID,Amount,Payment date,Memo,Reference' && /^Sample Framing,S1,1400\.00,2026-12-18,GrayCo inv F-1, F-2 \(retainage 100\.00 held\)/.test(rows[1].replace(/"/g, '')), 'A2b Framing: $1,400.00 (retainage $100 stays held), memo has the invoice numbers', rows[1]);
ok(/^'=Sample Drywall/.test(rows[2]), 'A2c a payee name starting with = is made safe (no spreadsheet formula)', rows[2]);
ok(bf.left.length === 1 && bf.left[0].why === 'not approved yet' && !/account|routing/i.test(rows[0]), 'A2d the unapproved bill is left out and named; no bank account / routing columns (nothing stored)', bf.left);

console.log('A3 retainage');
const subInvs = [{ id: 'S1', type: 'sub', pid: 'PJ1', sub: 'Sample Framing', retainage: 250 }, { id: 'S2', type: 'sub', pid: 'PJ1', sub: 'Sample Framing', retainage: 100, retainageReleased: true }, { id: 'S3', type: 'sub', pid: 'PJ1', sub: 'Sample Electric', retainage: 80, status: 'void' }, { id: 'S4', type: 'sub', pid: 'PJ9', retainage: 999 }];
const R = MR.retainageOf(Object.assign({}, JOB, { retainageBilled: 400 }), subInvs);
ok(R.receivable === 1100 && R.payable === 250 && R.bySub['Sample Framing'] === 250, 'A3a receivable = last sent pay app retainage 1,500 − billed 400; payable = unreleased, not void, this job only', R);
const SMR = require(path.join(FN, '_lib/moneyreview.js'));
ok(JSON.stringify(SMR.retainageOf(Object.assign({}, JOB, { retainageBilled: 400 }), subInvs)) === JSON.stringify(R), 'A3b the server copy gives the same numbers');

console.log('A4 series allowlist');
const AA = require(path.join(FN, '_lib/autoappr.js'));
const firstOk = { id: 'f1', kind: 'payment_reminder', status: 'sent', approvals: [{ step: 'admin', by: 'Office Sample', role: 'office' }] };
ok(AA.seriesMaySend('payment_reminder', firstOk) && AA.seriesMaySend('adjuster_followup', Object.assign({}, firstOk, { kind: 'adjuster_followup' })), 'A4a payment_reminder is on the list (adjuster_followup still is)');
ok(!AA.seriesMaySend('payment_reminder', Object.assign({}, firstOk, { autoApproved: { at: 'x' } })) && !AA.seriesMaySend('payment_reminder', Object.assign({}, firstOk, { status: 'waiting' })) && !AA.seriesMaySend('invoice', Object.assign({}, firstOk, { kind: 'invoice' })), 'A4b auto-approved / still waiting first card, or a kind not on the list → never by itself');

console.log('A5 Money In: a partly paid invoice');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const cm = /  collected: function\(iv\)\{[\s\S]*?\n  \},/.exec(IDX);
const collected = cm ? new Function('n2', 'low', 'amtOf', 'r2', 'window', 'return {' + cm[0] + '}.collected;')(v => +v || 0, v => String(v || '').toLowerCase(), iv => +iv.amt || 0, v => Math.round(v * 100) / 100, { GCOneSrc: require(path.join(build, 'onesource-core.js')) }) : null;   /* the page's one paid / owed rule */
ok(collected && collected({ amt: 1000, status: 'partial', partialPaid: 400 }) === 400 && collected({ amt: 1000, status: 'paid', partialPaid: 400 }) === 1000 && collected({ amt: 1000, status: 'sent' }) === 0, 'A5a partialPaid (portal card / bank payment, the payment ledger) counts as collected', !!cm);

/* ══ B. server parts with fakes ══ */
console.log('B1 sub bill waiting on the PM 48 h → the office');
const NOW = Date.parse('2026-12-14T16:00:00Z');
const KV = { gc_sub_approvals: [
  { id: 'SA1', status: 'pending_pm', pmName: 'PM Sample', sub: 'Sample Framing', amt: 1200, jobName: 'Sample Job', pid: 'PJ1', createdAt: NOW - 49 * 3600e3 },
  { id: 'SA2', status: 'pending_pm', pmName: 'PM Sample', sub: 'Sample Paint', amt: 300, createdAt: NOW - 47 * 3600e3 },
  { id: 'SA3', status: 'pending_pm', pmName: '', sub: 'No PM Sub', amt: 50, createdAt: NOW - 90 * 3600e3 },
  { id: 'SA4', status: 'approved', pmName: 'PM Sample', amt: 9, createdAt: NOW - 99 * 3600e3 }], gc_subbill_esc: [] };
const TODOS = [], PUSH = [];
SMR.D.now = () => NOW;
SMR.D.todo = async (id, label, o) => { if (TODOS.some(t => t.id === id)) return false; TODOS.push(Object.assign({ id, label }, o)); return true; };
SMR.D.push = async (to, p) => { PUSH.push({ to, p }); return { sent: to.length }; };
SMR.D.core = () => ({ kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = KV[k]; }); return o; }, crmData: async () => ({ users: [] }), officeEmails: () => ['office.sample@grayco-cs.com'],
  pmByName: async n => n === 'PM Sample' ? { name: 'PM Sample', email: 'pm.sample@grayco-cs.com' } : null,
  kvListUpdate: async (k, f) => { const m = f(KV[k].slice()); if (m && m.list) KV[k] = m.list; return { ok: true }; } });
let e1 = await SMR.subBillEsc({});
ok(e1.moved === 1 && e1.ids.join() === 'SA1', 'B1a only the bill 49 h at the PM moves (47 h waits; no PM = already the office\'s; approved = done)', e1);
const offT = TODOS.find(t => t.id === 'subbill_esc_SA1'), pmT = TODOS.find(t => t.id === 'subbill_esc_pm_SA1');
ok(offT && !offT.email && /48 hours/.test(offT.note) && pmT && pmT.email === 'pm.sample@grayco-cs.com' && /Internal note/.test(pmT.note), 'B1b one shared office To-Do + one internal note To-Do for the PM', TODOS);
ok(PUSH.length === 2 && PUSH.some(x => x.to[0] === 'office.sample@grayco-cs.com') && PUSH.some(x => x.to[0] === 'pm.sample@grayco-cs.com') && !JSON.stringify(PUSH).includes('Sample Framing <'), 'B1c a push to the office and to the PM (through staffpush — the staff quiet hours hold them)', PUSH);
const e2 = await SMR.subBillEsc({});
ok(e2.moved === 0 && PUSH.length === 2 && KV.gc_subbill_esc.length === 1, 'B1d run again → nothing new (handed off once)', e2);
const AE = fs.readFileSync(path.join(FN, 'approval-escalate.js'), 'utf8');
ok(!/PM-step items are never escalated/.test(AE) && /subBillEsc/.test(AE), 'B1e approval-escalate.js: "PM-step items are never escalated" is gone; the 15-minute sweep runs the sub bill hand-off');
// quiet hours: the real staffpush holds a push in the quiet window (employee, 8 PM Central)
fake('_lib/../portal.js', { _core: {} });
const SQ = require(path.join(FN, '_lib/staffquiet.js'));
ok(SQ.quiet(Date.parse('2026-12-15T02:00:00Z'), SQ.DEF, 'emp') === true && SQ.quiet(Date.parse('2026-12-15T16:00:00Z'), SQ.DEF, 'emp') === false, 'B1f staff quiet hours: 8 PM Central is quiet for an employee, 10 AM is not (staffpush.send holds pushes then)');

console.log('B2 retainage release card');
TODOS.length = 0;
SMR.D.core = () => ({ crmData: async () => ({ projects: [Object.assign({}, JOB, { status: 'Complete' }), Object.assign({}, gcJob, { status: 'Active', payApps: [{ id: 'X', n: 1, status: 'queued', retainage: 50 }] })], invs: subInvs }), listOf: (d, ks) => d.invs });
const rr = await SMR.run({});
const card = TODOS.find(t => t.id === 'retrel_PJ1');
ok(rr.cards === 1 && card && /Release retainage/.test(card.label) && /\$1,500\.00 to collect/.test(card.note) && /\$250\.00 held back from subs/.test(card.note), 'B2a complete job → ONE office card with both sides; an active job → none', { rr, card });
ok((await SMR.run({})).cards === 0, 'B2b the card is made once');

console.log('B3 past-due reminders: the first one waits, later ones go by themselves');
const AQ = { list: [] }, SENT = [];
const core = { crmData: async () => ({ invs: [{ id: 'I1', pid: 'PJ1', type: 'client', amt: 5000, dueDate: '2026-11-20', date: '2026-10-25', status: 'sent' }], projects: [{ id: 'PJ1', name: 'Sample Home', client: 'Pat Sample', clientEmail: 'pat@example.test' }], customers: [] }),
  kvListRead: async () => ({ list: AQ.list }), AQ_KEY: 'gc_approval_queue', listOf: (d) => d.invs, isCustomerInvoice: () => true, isHistoryInvoice: () => false, invBalance: r => r.amt, findProject: (d, id) => d.projects.find(p => p.id === id),
  jaAllows: () => true, invNumber: () => '1001', invAmount: r => r.amt, pmOf: () => ({ name: 'PM Sample', email: 'pm.sample@grayco-cs.com' }),
  queueApproval: async o => { AQ.list.push(Object.assign({ status: 'waiting', createdAt: new Date().toISOString() }, o)); return true; },
  ruleSendOne: async (id, ro) => { const x = AQ.list.find(y => y.id === id); if (!ro.ok(x)) return { ok: false }; SENT.push({ id, note: ro.note }); x.status = 'sent'; return { ok: true }; } };
fake('portal.js', { _core: core });
fake('_lib/pause.js', { isPaused: async () => false, install: () => {} });
fake('_lib/golive.js', { loadCutoff: async () => {}, isOld: () => false, earliest: () => NaN });
fake('_lib/auto-common.js', Object.assign({}, require(path.join(FN, '_lib/auto-common.js')), { core: () => core, paused: async () => false, todo: async () => true }));
const AR = require(path.join(FN, '_lib/auto-ar.js'));
let r1 = await AR.run({ now: Date.parse('2026-11-28T15:00:00Z') });   /* 8 days late → step 1 */
ok(r1.queued === 1 && !SENT.length && AQ.list[0].id === 'appr_arrem_I1_7' && AQ.list[0].status === 'waiting' && /FIRST reminder/.test(AQ.list[0].meta.note), 'B3a the FIRST reminder is a card that waits for the office (not sent)', r1);
let r2 = await AR.run({ now: Date.parse('2026-12-06T15:00:00Z') });
ok(r2.queued === 0, 'B3b while the first waits, no next one');
AQ.list[0].status = 'sent'; AQ.list[0].autoApproved = { at: 'x' }; AQ.list[0].approvals = [{ by: 'Auto-approved after 24 h', role: 'auto', auto: true }];
r2 = await AR.run({ now: Date.parse('2026-12-06T15:00:00Z') });   /* 16 days → step 2 */
ok(r2.queued === 1 && !SENT.length && AQ.list[1].status === 'waiting', 'B3c first one went by the 24 h auto-approval (no person) → step 2 waits for a person too', r2);
AQ.list.length = 0;
await AR.run({ now: Date.parse('2026-11-28T15:00:00Z') });
AQ.list[0].status = 'sent'; AQ.list[0].approvals = [{ step: 'admin', by: 'Office Sample', role: 'office' }];
const r3 = await AR.run({ now: Date.parse('2026-12-06T15:00:00Z') });
ok(r3.queued === 1 && r3.series === 1 && SENT.length === 1 && SENT[0].id === 'appr_arrem_I1_15' && /series the office approved/.test(SENT[0].note), 'B3d a PERSON approved the first → step 2 goes by itself through Approvals\' own send (logged, quiet hours there)', { r3, SENT });
fake('_lib/pause.js', { isPaused: async () => true, install: () => {} });
fake('_lib/auto-common.js', Object.assign({}, require.cache[require.resolve(path.join(FN, '_lib/auto-common.js'))].exports, { paused: async () => true }));
delete require.cache[require.resolve(path.join(FN, '_lib/auto-ar.js'))];
const r4 = await require(path.join(FN, '_lib/auto-ar.js')).run({ now: Date.parse('2026-12-25T15:00:00Z') });
ok(r4.dataEntryMode === true && SENT.length === 1, 'B3e data-entry mode (until January 4) → nothing queued, nothing sent');
const AUT = fs.readFileSync(path.join(FN, '_lib/automations.js'), 'utf8');
ok(/\['ar_reminders', 'cust', 'C', 0, 0,/.test(AUT) && /OFF until data-entry mode ends January 4/.test(AUT) && IDX.includes("OFF until data-entry mode ends January 4 (the go-live turns it on). Then the office approves the FIRST reminder"), 'B3f the switch stays OFF by default; its words (server + page copy) say first one approved, later by themselves');
ok(fs.readFileSync(path.join(FN, 'portal.js'), 'utf8').includes("if (s(r.source) === 'pay-app' && s(r.payAppId)) return false;"), 'B3g the pay app\'s invoice gets no second "invoice to customer" e-mail (invMailWanted)');

/* ══ C. the index.html patch + pages ══ */
console.log('C1 index.html');
ok(['MONEYREVIEW-B1', 'MONEYREVIEW-B2', 'MONEYREVIEW-B3', 'MONEYREVIEW-E1', 'MONEYREVIEW-P1', 'MONEYREVIEW-PA', 'MONEYREVIEW-Q1', 'src="moneyreview.js"', 'payment_reminder: \'Past-due invoice reminders'].every(m => IDX.includes(m)), 'C1a every step is in');
ok(!IDX.includes('QuickBooks bill-pay ref') && !IDX.includes('CSV for checks / ACH / QuickBooks') && !IDX.includes("id: 'acct_qbmail'"), 'C1b no QuickBooks bill-pay / QuickBooks invoice-copy prompts left in the money screens');
const tmp = path.join(SHOTS || '/tmp', 'mr_idx_copy.html'); fs.writeFileSync(tmp, IDX);
const again = execFileSync('python3', [path.join(build, 'tools/patch_MONEYREVIEW.py'), tmp]).toString().trim(); fs.unlinkSync(tmp);
ok(again === 'already patched', 'C1c the patch is idempotent', again);

console.log('C2 pages');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const MRJS = fs.readFileSync(path.join(build, 'moneyreview.js'), 'utf8');
const s0 = IDX.indexOf('GrayCo — PAYROLL → ADP HAND-OFF'), b0 = IDX.lastIndexOf('<script>', s0), b1 = IDX.indexOf('</script>', s0) + 9;
const ADP = IDX.slice(b0, b1);
const SETUP = `<script>
window.__GC_PAY = { isAdmin: function(){ return true; }, canSee: function(){ return true; }, get: function(){ return Promise.resolve(null); }, K_SET: 'x', settings: function(){ return Promise.resolve({}); } };
localStorage.setItem('gc_checkrun_settings', JSON.stringify({ requireApproval: false }));
localStorage.setItem('grayco_user', 'Office Sample');
window.__GC_AUTH__ = { email: function(){ return 'office.sample@grayco-cs.com'; } };
window._crm = { subs: [{ id: 'S1', company: 'Sample Framing' }, { id: 'S2', company: 'Sample Drywall' }, { id: 'S3', company: 'Sample Paint' }],
  invoices: [{ id: 'B1', type: 'sub', sub: 'Sample Framing', subId: 'S1', status: 'approved', amt: 1000, retainage: 100, invNum: 'F-1', recvDate: '2026-12-01' },
    { id: 'B2', type: 'sub', sub: 'Sample Framing', subId: 'S1', status: 'approved', amt: 500, invNum: 'F-2', recvDate: '2026-12-02' },
    { id: 'B3', type: 'sub', sub: 'Sample Drywall', subId: 'S2', status: 'approved', amt: 300, invNum: 'D-9', recvDate: '2026-12-02' },
    { id: 'B4', type: 'sub', sub: 'Sample Paint', subId: 'S3', status: 'received', amt: 200, invNum: 'P-4', recvDate: '2026-12-03' },
    { id: 'S1R', type: 'sub', pid: 'PJ1', sub: 'Sample Framing', retainage: 250, amt: 2500, status: 'paid' }],
  projects: [${JSON.stringify(Object.assign({}, JOB, { retainageBilled: 400, contract: 150000 }))}] };
window._setInvoices = function(f){ window._crm.invoices = f(window._crm.invoices); window.__set = (window.__set || 0) + 1; };
window._gcCustApprovals = function(){ return { all: [{ id: 'appr_payapp_PJ1_1', status: 'sent', sentAt: '2026-12-02T15:00:00Z' }] }; };
window._gcJobMoneyTiles = function(j){ return [{ l: 'Contract + COs', v: '$150,000' }, { l: 'Billed', v: '$10,000' }, { l: 'Collected', v: '$0' }]; };
['alert','confirm','prompt'].forEach(function(k){ window[k] = function(){ window.__popup = k; }; });
</script>`;
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a}h3{margin:6px 0 10px}.tiles{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}.tile{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;min-width:140px;flex:1}.tile b{display:block;font-size:15px}.tile span{font-size:12px;color:#64748b}</style></head><body>
<h3>Job money tiles — Sample Tenant Finish</h3><div class="tiles" id="tiles"></div><h3>Payroll → 🧾 Sub check run</h3><div id="box"></div>${SETUP}${ADP}<script>${MRJS}</script>
<script>setTimeout(function(){ var t = window._gcJobMoneyTiles(window._crm.projects[0], {}, null, null, true); document.getElementById('tiles').innerHTML = t.map(function(x){ return '<div class="tile" data-tile="' + x.l + '"><b>' + x.v + '</b><span>' + x.l + (x.h ? ' — ' + x.h : '') + '</span></div>'; }).join(''); window._gcSubRunRender(document.getElementById('box')).then(function(){ window.__ready = 1; }); }, 1800);</script></body></html>`;
const browser = await chromium.launch();
try {
  for (const kind of ['desktop', 'phone']) {
    const ctx = await browser.newContext(kind === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, acceptDownloads: true });
    await ctx.route('**/*', r => { const u = r.request().url(); if (u === 'http://mr.test/money.html') return r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }); return r.fulfill({ status: 404, body: '' }); });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => { errs.push('dialog ' + d.type()); d.dismiss(); });
    await pg.goto('http://mr.test/money.html'); await pg.waitForFunction(() => window.__ready === 1, null, { timeout: 15000 });
    const st = await pg.evaluate(() => ({ inv: window._crm.invoices.filter(x => x.payAppId).map(x => x.id + ':' + x.amt), ret: (document.querySelector('[data-tile="Retainage"]') || {}).innerText || '', qb: /QuickBooks/.test(document.getElementById('box').innerText), bankBtn: !!document.querySelector('[data-sr="bank"]'), opts: [...document.querySelectorAll('[data-srvia] option')].map(o => o.textContent).slice(0, 3).join('|') }));
    ok(st.inv.join() === 'INV_PA_PJ1_PA1:9000', kind + ': the approved pay app became its invoice on the page (once)', st.inv);
    ok(/\$1,100\.00 owed to us/.test(st.ret) && /\$250\.00 we hold for subs/.test(st.ret), kind + ': the Retainage tile (owed to us / held for subs)', st.ret);
    ok(st.bankBtn && !st.qb && st.opts === 'Check #|ACH ref|Bank file ref', kind + ': Sub check run: 🏦 bank file button, no QuickBooks words', st);
    const dl = pg.waitForEvent('download'); await pg.click('[data-sr="bank"]'); const d = await dl; const txt = fs.readFileSync(await d.path(), 'utf8');
    await pg.waitForSelector('#_srMsg');
    const msg = await pg.evaluate(() => document.getElementById('_srMsg').innerText);
    ok(/^Payee name,/.test(txt) && /Sample Framing,S1,1400\.00/.test(txt) && !/Sample Paint/.test(txt) && /2 subs, \$1,700\.00/.test(msg) && /Sample Paint \(not approved yet\)/.test(msg), kind + ': the downloaded bank file + the in-page message (left out: the unapproved bill)', { txt, msg });
    await pg.evaluate(() => window.dispatchEvent(new Event('gc-approvals-changed'))); await pg.waitForTimeout(1800);
    ok(await pg.evaluate(() => window._crm.invoices.filter(x => x.payAppId).length) === 1, kind + ': the approvals changing again makes no second invoice');
    const wide = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (kind === 'phone') ok(wide <= 1, 'phone: no sideways scroll', wide);
    ok(!errs.length && !(await pg.evaluate(() => window.__popup)), kind + ': no page errors, no alert / confirm / prompt', errs);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.evaluate(() => window.scrollTo(0, 0)); await pg.screenshot({ path: path.join(SHOTS, 'moneyreview-' + kind + '.png'), fullPage: true }); }
    await ctx.close();
  }
} finally { await browser.close(); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
