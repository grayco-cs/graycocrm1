// test_BILLMETHODS.mjs <build-dir> [shots-dir] — patch BILLMETHODS (owner 12/14: every way GrayCo bills and gets paid, set per job).
// Offline. Made-up jobs and money only; every server dependency is a local fake; nothing live.
//   A  the rules (billmethods-core.js): contract reading (only the paper's numbers, MANDATORY only when it says required), deposit
//      credit, draws by %, milestone and date, the 1-day grace at 100 %, CO bills wait for the CO work, progress + retainage (work /
//      stored / reduced after 50 %), T&M without a rate bills nothing, cost-plus needs the fee %, terms → due date, partial and
//      several payments, the customer-safe portal view, the cut-off reminder day
//   B  the server parts with fakes: suggested setup card (record_fix, apply set_billing, MANDATORY), role gate, srvapply op, the
//      cut-off To-Dos, portal.js / field-ops / auto-wins / srvjobs / docpost wiring
//   C  the index.html patch (markers, idempotent, no AIA form words on the printed pages) + the 💳 Billing screen in a browser
//      (desktop 1440 + phone 390): save a setup, draft a bill, record a part payment — no pop-ups, no page errors, no sideways scroll
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
const FN = path.join(build, 'netlify', 'functions');
const C = require(path.join(build, 'billmethods-core.js'));
const DAY = 864e5, NOW = Date.parse('2026-12-14T16:00:00Z');

/* ══ A. rules ══ */
console.log('A1 contract reading');
const T1 = 'Contractor shall submit an AIA G702/G703 Application for Payment with a Schedule of Values. Pay applications are due by the 25th of each month. Retainage of 10% shall be withheld from each payment. Retainage on stored materials shall be 5%. Upon 50% completion, retainage will be reduced to 5%. Payment terms: Net 30. A deposit of $5,000 is due at signing.';
let d = C.detect(T1); const k = {}; d.found.forEach(f => { k[f.k] = f; });
ok(d.setup.method === 'aia' && d.setup.aiaRequired && k.aia.mandatory, 'A1a AIA pay app found, MANDATORY (the paper says "shall")', d.found);
ok(d.setup.retainage.work === 10 && d.setup.retainage.stored === 5 && d.setup.retainage.reduce.on && d.setup.retainage.reduce.to === 5, 'A1b retainage 10 % work, 5 % stored, reduced to 5 % after 50 %', d.setup.retainage);
ok(d.setup.cutoffDay === 25 && d.setup.terms.kind === 'net' && d.setup.terms.days === 30 && d.setup.deposit.v === 5000, 'A1c cut-off the 25th, Net 30, $5,000 deposit — the paper\'s own numbers', d.setup);
ok(!k.terms.mandatory && !k.cutoff.mandatory, 'A1d not MANDATORY where the paper does not say required');
d = C.detect('Payment schedule:\n- 10% upon signing of the contract\n- 40% upon completion of framing\n- 40% when the job is 75% complete\n- 10% upon final completion\nPayment due upon receipt.');
ok(d.setup.method === 'draws' && d.setup.draws.length === 4 && d.setup.draws[2].trigger === 'pct' && d.setup.draws[2].at === 75 && d.setup.draws[3].at === 100 && d.setup.draws[1].trigger === 'milestone', 'A1e draw schedule: % triggers, milestones, final completion = 100 %', d.setup.draws);
d = C.detect('This is a cost-plus agreement. The contractor fee shall be 12% of the cost of the work. Pay when paid.');
ok(d.setup.method === 'costplus' && d.setup.costPlus.feePct === 12 && d.setup.terms.kind === 'pwp', 'A1f cost-plus + fee 12 % + pay-when-paid', d.setup);
ok(C.detect('Thank you for your business. We look forward to working with you.').found.length === 0, 'A1g a paper with no billing words → nothing suggested');

console.log('A2 deposit, draws, grace, change orders');
const J = { id: 'J1', name: 'Sample Remodel', type: 'Commercial Reno', client: 'Sample Owner', contract: 20000, pct: 60, status: 'Active',
  billing: { method: 'draws', deposit: { on: true, type: 'amt', v: 1000 }, retainage: { work: 0 }, terms: { kind: 'net', days: 15 },
    draws: [{ id: 'a', name: 'Rough-in', trigger: 'milestone', type: 'pct', v: 40 }, { id: 'b', name: 'Half way', trigger: 'pct', at: 50, type: 'pct', v: 30 }, { id: 'c', name: 'Final', trigger: 'pct', at: 100, type: 'pct', v: 30 }] } };
let due = C.due(J, { invs: [], cos: [], now: NOW });
ok(due.length === 2 && due[0].kind === 'deposit' && due[0].amount === 1000 && due[1].drawId === 'b' && due[1].gross === 6000, 'A2a deposit first + the 50 % draw (job at 60 %); the milestone draw waits to be marked', due);
ok(due[1].depositCredit === 1000 && due[1].amount === 5000, 'A2b the deposit is credited on the next bill', due[1]);
ok(due.waiting.some(w => /Rough-in/.test(w.label)) && due.waiting.some(w => /Final/.test(w.label)), 'A2c waiting: the milestone and the 100 % draw, each said why');
const inv = (id, o) => Object.assign({ id: id, pid: 'J1', type: 'client', status: 'sent' }, o);
const billed = [inv('D', { billKind: 'deposit', amt: 1000 }), inv('B', { billKey: 'draw_b', billDrawId: 'b', amt: 5000, gross: 6000, depositCredit: 1000 })];
ok(C.due(J, { invs: billed, cos: [], now: NOW }).length === 0, 'A2d drafted once — never twice');
const J100 = JSON.parse(JSON.stringify(J)); J100.pct = 100;
due = C.due(J100, { invs: billed, cos: [], now: NOW });
ok(!due.some(x => x.drawId === 'c') && due.waiting.some(w => w.need === 'seen'), 'A2e 100 % just reached → the final draw waits (the grace starts now)', due.waiting);
J100.billing.seen100At = new Date(NOW - 2 * 3600e3).toISOString();
ok(!C.due(J100, { invs: billed, cos: [], now: NOW }).some(x => x.drawId === 'c'), 'A2f 2 h later — still in the 1-day grace');
J100.billing.seen100At = new Date(NOW - 25 * 3600e3).toISOString();
due = C.due(J100, { invs: billed, cos: [], now: NOW });
ok(due.some(x => x.drawId === 'c' && x.gross === 6000), 'A2g after 24 h the final draw is due', due);
J100.billGrace = { state: 'hold' };
ok(!C.due(J100, { invs: billed, cos: [], now: NOW }).some(x => x.drawId === 'c'), 'A2h STAGESYNC "Hold" on the job holds it');
const CO = { id: 'CO1', pid: 'J1', status: 'approved', coNum: 1, desc: 'Extra outlet', amount: 800 };
due = C.due(J, { invs: billed, cos: [CO], now: NOW });
ok(!due.some(x => x.coId) && due.waiting.some(w => /CO work not done/.test(w.why)), 'A2i a change order bill waits until the CO work is done');
due = C.due(J, { invs: billed, cos: [Object.assign({}, CO, { workDoneAt: '2026-12-13T15:00:00Z' })], now: NOW });
ok(due.some(x => x.coId === 'CO1' && x.amount === 800 && x.kind === 'co'), 'A2j CO work marked done → its own bill (coId kept for the Approvals hold)', due);
ok(C.due(Object.assign({}, J, { billing: undefined, drawSchedule: '50/50' }), { invs: [], cos: [] }).length === 0, 'A2k a job without its own setup: the engine makes nothing (it bills as before)');

console.log('A3 progress, retainage, records, cost-plus');
const P = { id: 'J2', name: 'Sample Office', contract: 100000, pct: 40, billing: { method: 'progress', retainage: { work: 10, stored: 5, reduce: { on: true, to: 0 } }, deposit: { on: true, type: 'pct', v: 10 } } };
const pinv = [{ id: 'D2', pid: 'J2', type: 'client', status: 'paid', billKind: 'deposit', amt: 10000 }];
let pb = C.progressBill(P, { invs: pinv, cos: [] });
ok(pb.gross === 40000 && pb.retainage === 4000 && pb.depositCredit === 10000 && pb.amount === 26000, 'A3a 40 %: $40,000 less 10 % retainage less the deposit credit', pb);
const pinv2 = pinv.concat([{ id: 'P1', pid: 'J2', type: 'client', status: 'sent', billKind: 'bill', amt: 26000, gross: 40000, retainage: 4000, depositCredit: 10000 }]);
pb = C.progressBill(P, { invs: pinv2, cos: [] }, 70);
ok(pb.gross === 30000 && pb.retainage === 1000 && pb.depositCredit === 0 && pb.amount === 29000, 'A3b 70 %: retainage only up to the half (reduced to 0 % after 50 %)', pb);
const rs = C.retainageSplit(C.clean({ retainage: { work: 10, stored: 5 } }), 50000, 8000, 100000);
ok(rs.work === 5000 && rs.stored === 400 && rs.total === 5400, 'A3c retainage on work 10 % and on stored materials 5 %', rs);
ok(C.clean({}).retainage.work === 0 && C.setupOf({ id: 'x' }).retainage.work === 0, 'A3d retainage default is none');
const TM = { id: 'J3', billing: { method: 'tm', rates: [{ id: 'r1', label: 'Carpenter', unit: 'hr', rate: 65 }, { id: 'r2', label: 'Helper', unit: 'hr', rate: '' }],
  records: [{ id: 'x1', rateId: 'r1', qty: 8, approved: true }, { id: 'x2', rateId: 'r2', qty: 8, approved: true }, { id: 'x3', rateId: 'r1', qty: 5, approved: false }] } };
const rb = C.recordsBill(TM, {});
ok(rb.gross === 520 && rb.noRate.length === 1 && rb.notApproved === 1, 'A3e T&M: approved × typed rate only; no rate / not approved → not billed', rb);
const CP = { id: 'J4', billing: { method: 'costplus', costPlus: { costs: [{ id: 'c1', amt: 1000, approved: true }] } } };
ok(C.costPlusBill(CP, { invs: [], expenses: [{ id: 'e1', pid: 'J4', amt: 500, approved: true }, { id: 'e2', pid: 'J4', amt: 999 }] }).needFee, 'A3f cost-plus without the fee % bills nothing');
CP.billing.costPlus.feePct = 10;
const cpb = C.costPlusBill(CP, { invs: [{ id: 's1', pid: 'J4', type: 'sub', status: 'approved', amt: 2000 }], expenses: [{ id: 'e1', pid: 'J4', amt: 500, approved: true }, { id: 'e2', pid: 'J4', amt: 999 }] });
ok(cpb.cost === 3500 && cpb.fee === 350 && cpb.gross === 3850, 'A3g cost-plus: approved expense + approved sub bill + entered cost, + 10 % fee', cpb);

console.log('A4 terms, payments, summary, portal, cut-off');
ok(C.dueFor(C.clean({ terms: { kind: 'net', days: 15 } }), '2026-12-01') === '2026-12-16' && C.dueFor(C.clean({ terms: { kind: 'receipt' } }), '2026-12-01') === '2026-12-01' && C.dueFor(C.clean({ terms: { kind: 'pwp' } }), '2026-12-01') === '', 'A4a Net 15 / on receipt / pay-when-paid (no due date → no past-due reminder)');
let iv = { id: 'I1', pid: 'J1', type: 'client', status: 'sent', amt: 1000, payAppId: 'PA1' };
let r = C.applyPayment(iv, { amount: 400, date: '2026-12-10', method: 'check', ref: '101' });
ok(!r.error && r.patch.status === 'partial' && r.patch.partialPaid === 400 && r.patch.payments[0].payAppId === 'PA1', 'A4b part payment, applied to the pay app', r);
iv = Object.assign({}, iv, r.patch);
r = C.applyPayment(iv, { amount: 700 }); ok(!!r.error, 'A4c more than the open balance is refused');
r = C.applyPayment(iv, { amount: 600, date: '2026-12-12' });
ok(r.full && r.patch.status === 'paid' && r.patch.payments.length === 2, 'A4d a second payment pays it in full (several payments per bill)');
const SJ = { id: 'J5', contract: 10000, billing: { method: 'progress', retainage: { work: 10 } } };
const sinv = [{ id: 'S1', pid: 'J5', type: 'client', status: 'partial', amt: 4500, gross: 5000, retainage: 500, partialPaid: 2000, costLines: [{ id: 'z', amt: 1 }], feePct: 9 },
  { id: 'S2', pid: 'J5', type: 'client', status: 'draft', amt: 999 }, { id: 'S3', pid: 'J5', type: 'sub', status: 'approved', amt: 700 }];
const sm = C.summary(SJ, sinv, {});
ok(sm.billed === 4500 && sm.paid === 2000 && sm.balance === 2500 && sm.retainageHeld === 500 && sm.bills.length === 1, 'A4e Financial Summary: drafts and sub bills not counted; retainage held', sm);
const pv = C.portalView(sm), pvs = JSON.stringify(pv);
ok(pv.billed === sm.billed && pv.paid === sm.paid && pv.balance === sm.balance && pv.retainageHeld === sm.retainageHeld, 'A4f the portal shows the same numbers');
ok(!/costLines|feePct|rates|records|"id"/.test(pvs), 'A4g the portal view carries no costs, fee %, rates, records or internal ids', pvs);
ok(C.cutoffRemind(C.clean({ cutoffDay: 25 }), '2026-12-22').stage === 'ahead' && C.cutoffRemind(C.clean({ cutoffDay: 25 }), '2026-12-25').stage === 'today' && !C.cutoffRemind(C.clean({ cutoffDay: 25 }), '2026-12-23') && C.cutoffNext(31, '2027-02-10') === '2027-02-28', 'A4h cut-off reminder 3 days before and on the day; the 31st in February is the 28th');

/* ══ B. server ══ */
console.log('B1 suggested setup card');
const BM = require(path.join(FN, '_lib', 'billmethods.js'));
const queued = [], todos = [], pushes = [];
const fakeCore = { crmData: async () => ({ projects: [J, Object.assign({}, J, { id: 'J9', name: 'Cutoff job', status: 'Active', pm: 'Sample PM', billing: { method: 'aia', cutoffDay: 25 } })] }),
  findProject: (data, id) => data.projects.find(p => p.id === id), pmOf: (data, p) => p.pm ? { name: 'Sample PM', email: 'sample.pm@grayco-cs.com' } : null,
  queueApproval: async (o) => { queued.push(o); return true; } };
BM.D.core = () => fakeCore; BM.D.todo = async (id, label, o) => { todos.push({ id, label, o }); return true; }; BM.D.push = async (e, p) => { pushes.push(p); return { sent: 1 }; };
let out = await BM.suggest({ projectId: 'J1', text: T1, file: 'Sample contract.pdf', docId: 'doc1', found: [{ k: 'retainage', label: 'Retainage', value: '99%' }] }, { ok: true, role: 'Project Manager' });
const q = queued[0] || {};
ok(out.status === 200 && q.kind === 'record_fix' && q.meta.apply.op === 'set_billing' && q.channel === 'crm' && !q.to, 'B1a one record_fix card (a person approves; nothing is sent)', q);
ok(/MANDATORY/.test(q.title) && q.meta.apply.data.setup.retainage.work === 10 && q.meta.apply.data.setup.method === 'aia', 'B1b MANDATORY in the title; the server read the words itself (10 %, not the 99 % the page sent)', q.meta && q.meta.apply.data.setup);
out = await BM.suggest({ projectId: 'J1', text: T1 }, { ok: true, role: 'Subcontractor' });
ok(out.status === 403, 'B1c not admin / office / PM → refused');
const SA = require(path.join(FN, '_lib', 'srvapply.js'));
ok(SA.OPS.indexOf('set_billing') >= 0, 'B1d srvapply accepts set_billing');
console.log('B2 cut-off reminder');
const rep = await BM.run({ now: Date.parse('2026-12-22T15:00:00Z') });
ok(rep.cards === 1 && todos.length === 2 && todos.some(t => t.o.email) && todos.some(t => !t.o.email) && pushes.length === 1 && /Internal/.test(todos[0].o.note), 'B2a 3 days before the 25th: PM To-Do + office To-Do + PM push (internal)', { rep, todos: todos.map(t => t.id) });
const before = todos.length; await BM.run({ now: Date.parse('2026-12-23T15:00:00Z') });
ok(todos.length === before, 'B2b no reminder on the other days');
console.log('B3 wiring');
const rd = f => fs.readFileSync(path.join(FN, f), 'utf8');
ok(/billing: \(function\(\)\{ try \{ if \(!p\.billing/.test(rd('portal.js')) && /BC\.portalView\(BC\.summary/.test(rd('portal.js')), 'B3a portal.js sends the customer-safe billing view');
ok(/customerForm/.test(rd('field-ops.js')), 'B3b the customer\'s own pay app form goes along with the pay app');
ok(/key: 'billcut'/.test(rd('auto-wins.js')) && /billcut: 'office_todos'/.test(rd('auto-wins.js')), 'B3c auto-wins runs the cut-off part (Office To-Dos switch)');
ok(/p\.billing && typeof p\.billing === 'object' && s\(p\.billing\.method\)\) continue/.test(rd('_lib/srvjobs.js')), 'B3d the old server draw job skips jobs with their own setup (never two engines)');
const DP = require(path.join(FN, '_lib', 'docpost.js'));
const ex = DP.extract('CONTRACT\nOwner: Sample Owner\nContract Sum: $50,000.00\nRetainage of 10% shall be withheld.\nPayment terms: Net 30.', 'Sample Contract.pdf');
ok(ex && ex.billing && ex.billing.setup.retainage.work === 10, 'B3e 📄 Post job files: the contract\'s billing terms come back with its fill', ex && ex.billing);
for (const f of ['billmethods.js', '_lib/billmethods.js']) { try { execFileSync(process.execPath, ['--check', path.join(FN, f)]); ok(true, 'B3f node --check ' + f); } catch (e) { ok(false, 'B3f node --check ' + f); } }

/* ══ C. page ══ */
console.log('C1 index.html patch');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(['BILLMETHODS-T1', 'BILLMETHODS-T2', 'BILLMETHODS-A1', 'BILLMETHODS-A2', 'BILLMETHODS-R1', 'BILLMETHODS-R2', 'BILLMETHODS-P1', 'BILLMETHODS-P8', 'BILLMETHODS-C1', 'BILLMETHODS-C2', 'BILLMETHODS-C3', 'src="billmethods.js"'].every(m => html.includes(m)), 'C1a every patch step is in');
ok(!html.includes('The undersigned Contractor certifies that to the best of the Contractor') && !html.includes("'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)'") && !html.includes("'CONTINUATION SHEET (G703)'"), 'C1b the printed pay app has GrayCo\'s own words — no AIA form numbers / certification text');
const tmp = path.join(os.tmpdir(), 'bm_idx_' + process.pid + '.html'); fs.writeFileSync(tmp, html);
const second = execFileSync('python3', [path.join(build, 'tools', 'patch_BILLMETHODS.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok(/already patched/.test(second), 'C1c the patch is idempotent');
const newSrc = fs.readFileSync(path.join(build, 'billmethods.js'), 'utf8') + fs.readFileSync(path.join(build, 'billmethods-core.js'), 'utf8');
ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(newSrc) && !/#0f1d2f|#0f2440|#1b1640|navy/i.test(newSrc), 'C1d no alert / confirm / prompt, no navy');

console.log('C2 the 💳 Billing screen (browser)');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const page0 = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f8fafc;font-family:system-ui}</style></head><body>
<script>
window.__GC_BM_TEST_ROLE__ = 'money';
var J = { id: 'J1', name: 'Sample Remodel — Elm St', client: 'Sample Owner', contract: 20000, pct: 60, status: 'Active' };
window._crm = { projects: [J], invoices: [], changeOrders: [{ id: 'CO1', pid: 'J1', status: 'approved', coNum: 1, desc: 'Extra outlet', amount: 800 }], expenses: [], projectDocs: [] };
window.__patches = [];
window._gcxPatchJob = function(pid, patch){ window.__patches.push(patch); window._crm.projects = window._crm.projects.map(function(p){ return p.id === pid ? Object.assign({}, p, patch) : p; }); return Promise.resolve(true); };
window._setInvoices = function(f){ window._crm.invoices = f(window._crm.invoices); };
window.__queued = []; window._gcQueueInvoiceApproval = function(i){ window.__queued.push(i.id); };
window.alert = window.confirm = window.prompt = function(){ window.__popup = true; };
</script>
<script src="onesource-core.js"></script><script src="billmethods-core.js"></script><script src="billmethods.js"></script></body></html>`;
fs.writeFileSync(path.join(build, '__bm_test.html'), page0);
const browser = await chromium.launch();
const errs = [];
try {
  for (const vp of [{ n: 'desktop', w: 1440, h: 1000 }, { n: 'phone', w: 390, h: 844 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2 });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(vp.n + ': ' + e.message));
    await pg.goto('file://' + path.join(build, '__bm_test.html'));
    await pg.evaluate(() => window._gcBillMethods.open('J1'));
    await pg.waitForSelector('#gcbm [data-bm="method"]');
    await pg.selectOption('#gcbm [data-bm="method"]', 'draws');
    await pg.check('#gcbm [data-bm="depOn"]'); await pg.fill('#gcbm [data-bm="depV"]', '1000');
    await pg.fill('#gcbm [data-bm="retWork"]', '5'); await pg.selectOption('#gcbm [data-bm="termsKind"]', 'net'); await pg.fill('#gcbm [data-bm="termsDays"]', '15');
    await pg.fill('#gcbm [data-bm="cutoffDay"]', '25');
    await pg.click('#gcbm [data-bmk="adddraw"]'); await pg.fill('#gcbm tr[data-bmdraw="0"] [data-bmd="name"]', 'Half way'); await pg.fill('#gcbm tr[data-bmdraw="0"] [data-bmd="at"]', '50'); await pg.fill('#gcbm tr[data-bmdraw="0"] [data-bmd="v"]', '50');
    await pg.click('#gcbm [data-bmk="save"]'); await pg.waitForTimeout(300);
    const saved = await pg.evaluate(() => window._crm.projects[0].billing);
    if (vp.n === 'desktop') {
      ok(saved && saved.method === 'draws' && saved.deposit.v === 1000 && saved.retainage.work === 5 && saved.terms.days === 15 && saved.cutoffDay === 25 && saved.draws.length === 1, 'C2a the setup is saved on the job', saved);
      const nDue = await pg.$$eval('#gcbm [data-bmk="draft"]', l => l.length);
      ok(nDue === 2, 'C2b two bills due (deposit + the 50 % draw)', nDue);
      await pg.click('#gcbm [data-bmk="draft"][data-i="0"]'); await pg.waitForTimeout(500);
      const inv1 = await pg.evaluate(() => ({ inv: window._crm.invoices[0], q: window.__queued.slice() }));
      ok(inv1.inv && inv1.inv.status === 'draft' && inv1.inv.billKind === 'deposit' && inv1.inv.amt === 1000 && inv1.q.length === 1 && inv1.inv.terms === 'Net 15 days', 'C2c a draft bill → ✅ Approvals (nothing sent)', inv1);
      await pg.evaluate(() => { window._crm.invoices[0].status = 'sent'; window._gcBillMethods.open('J1'); });
      await pg.waitForSelector('#gcbm [data-bm="payAmt"]');
      await pg.fill('#gcbm [data-bm="payAmt"]', '400'); await pg.click('#gcbm [data-bmk="pay"]'); await pg.waitForTimeout(600);
      const after = await pg.evaluate(() => window._crm.invoices[0]);
      ok(after.status === 'partial' && after.partialPaid === 400 && after.payments.length === 1, 'C2d a part payment is recorded on the bill', after);
      await pg.waitForTimeout(2200);
      const auto = await pg.evaluate(() => ({ ids: window._crm.invoices.map(i => i.billKey), again: window._gcBillMethods.sync() }));
      ok(auto.ids.length === 2 && auto.ids.indexOf('draw_' + saved.draws[0].id) >= 0 && auto.again === 0, 'C2e the engine drafts the due draw by itself after the lists change — once (deposit already there)', auto);
    }
    await pg.evaluate(() => window._gcBillMethods.open('J1'));
    await pg.waitForTimeout(250);
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(sw, 'C2f ' + vp.n + ': no sideways page scroll');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, 'billing_' + vp.n + '.png'), fullPage: true }); }
    ok(!(await pg.evaluate(() => !!window.__popup)), 'C2g ' + vp.n + ': no pop-ups');
    await ctx.close();
  }
} finally { await browser.close(); try { fs.unlinkSync(path.join(build, '__bm_test.html')); } catch (e) {} }
ok(!errs.length, 'C2h no page errors', errs);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
