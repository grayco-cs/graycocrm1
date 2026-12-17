// tools/tests/test_CLOSEOUT2.mjs — patch CLOSEOUT2 (owner decisions 12/17), MADE-UP data only, no network.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/tests/test_CLOSEOUT2.mjs [repo dir]   (SHOTS=<dir> → screenshots)
//   A. MS contractor tax: added once to a Mississippi estimate without it; never when present; never on a non-MS estimate
//   B. the payment matcher: sure → automatic with how it matched; unsure → the top 3; never the amount alone with 2+ same-amount invoices
//   C. the server sweep: payment card, closeout checklist notice (never completes), photo-job review card (admins, the office after 24 h)
//   D. the card handler (closeout2.js) and the approved-change list: one change per decision
//   E. the closeout rules: only the money stops a closeout; the papers are ticks
//   F. the page: applying a payment (part / full), an own-lead decision, a charge never moved; ✅ Close out job starts the commission and
//      sends "job closed out"; the paid-in-full heartbeat no longer queues commission; the payment sheet; no page timers added
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0;
function ok(c, m, info){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } }
const L = f => path.join(ROOT, f);
const HTML = fs.readFileSync(L('index.html'), 'utf8');

/* ── A. MS contractor tax ── */
console.log('A. MS contractor tax (ms_tax_add)');
const MT = require(L('mstax-core.js'));
ok(MT.shouldAdd({ id: 'E1', address: '1 Commerce St, Hernando, MS 38632', lines: [{ desc: 'Shingles' }] }) === true, 'A1 a Mississippi estimate without the tax → add it');
ok(!MT.shouldAdd({ address: '1 Commerce St, Hernando, MS 38632', lines: [{ desc: 'MS contractor tax', amt: 350 }] }) && !MT.shouldAdd({ address: 'Southaven, MS 38671', lines: [{ desc: 'Mississippi tax' }] })
  && !MT.shouldAdd({ address: 'Southaven, MS 38671', lines: [{ desc: 'Contractor tax 3.5%' }] }) && !MT.shouldAdd({ address: 'Tupelo, MS 38801', taxPct: 3.5 }) && !MT.shouldAdd({ address: 'Tupelo, MS', jobState: 'MS' }),
  'A2 already there (a tax line, "Mississippi tax", "3.5%", a 3.5 % tax percent, the builder\'s MS switch) → not added');
ok(!MT.shouldAdd({ address: '100 Main St, Jackson, TN 38301' }) && !MT.shouldAdd({ address: '1 Elm, Cleveland TN 37311' }) && !MT.shouldAdd({ address: '5 Oak St, West Memphis, AR 72301' })
  && !MT.shouldAdd({ name: 'Bartlett office', address: '6000 Stage Rd, Bartlett, TN 38134' }) && !MT.shouldAdd({ address: 'Columbus, MS 39701', jobState: 'TN' }),
  'A3 never on a non-MS estimate (Jackson TN, Cleveland TN, an Arkansas zip, the estimate\'s own state field TN)');
/* the page's own auto-check, run as the page runs it (twice) */
{
  const m = /<script src="mstax-core\.js"><\/script><script>([\s\S]*?)<\/script>/.exec(HTML);
  ok(!!m, 'A4 index.html loads /mstax-core.js right before the MS tax auto-check');
  const ests = [
    { id: 'M1', name: 'Hernando roof', address: '1 Commerce St, Hernando, MS 38632', settings: {}, lines: [{ desc: 'Shingles' }] },
    { id: 'M2', name: 'Southaven siding', address: 'Southaven, MS 38671', settings: {}, lines: [{ desc: 'MS contractor tax 3.5%' }] },
    { id: 'T1', name: 'Jackson TN porch', address: '100 Main St, Jackson, TN 38301', settings: {}, lines: [] } ];
  const ctx = { console: { log(){}, warn(){} }, localStorage: { getItem(){ return '[]'; }, setItem(){} }, setTimeout(){}, setInterval(){} };
  ctx.window = ctx; ctx._crm = { estimates: ests }; ctx._gcAutoGate = () => true; let saves = 0; ctx._gcApplySync = () => { saves++; };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(L('mstax-core.js'), 'utf8'), ctx); vm.runInContext(m ? m[1] : '', ctx);
  ctx._gcCheckMSTax(); ctx._gcCheckMSTax();
  ok(ests[0].jobState === 'MS' && ests[0]._msTaxApplied === true && saves === 1, 'A5 page: the MS estimate gets the 3.5 % once (two checks, one save)', { e: ests[0], saves });
  ok(!ests[1].jobState && !ests[1]._msTaxApplied, 'A6 page: the estimate with a tax line is left alone (no second 3.5 %)', ests[1]);
  ok(!ests[2].jobState && !ests[2]._msTaxApplied, 'A7 page: the Jackson, TN estimate is never taxed', ests[2]);
}

/* ── B. the payment matcher ── */
console.log('B. which invoice is this payment for (paymatch)');
const PM = require(L('netlify/functions/_lib/paymatch.js'));
const projects = [ { id: 'J1', name: 'Hall roof', client: 'Demo Hall', address: '12 Oak Street, Memphis, TN 38117', autoPO: 'A101' },
  { id: 'J2', name: 'Lake deck', client: 'Demo Lake LLC', address: '9 Pine Ave, Memphis, TN 38104', autoPO: 'A102' },
  { id: 'J3', name: 'Ridge gutters', client: 'Demo Ridge', address: '4 Elm Rd, Bartlett, TN 38134', autoPO: 'A103' } ];
const invoices = [ { id: 'I1', pid: 'J1', type: 'client', num: '1001', amt: 5000, status: 'sent', date: '2026-12-01' },
  { id: 'I2', pid: 'J2', type: 'client', num: '1002', amt: 2400, status: 'sent', date: '2026-12-02' },
  { id: 'I3', pid: 'J3', type: 'client', num: '1003', amt: 2400, status: 'sent', date: '2026-12-03' },
  { id: 'I4', pid: 'J1', type: 'client', num: '1004', amt: 800, status: 'paid', date: '2026-11-01' } ];
const W = { invoices, projects };
let m1 = PM.match({ id: 'P1', amount: 5000, payer: 'HALL, DEMO', date: '2026-12-10' }, W);
ok(m1.decision === 'auto' && m1.pick.invoiceId === 'I1' && /customer name/.test(m1.how) && /amount exact/.test(m1.how), 'B1 customer name ("HALL, DEMO") + exact amount, no rival → automatic, says how', m1);
let m2 = PM.match({ id: 'P2', amount: 2400, date: '2026-12-10' }, W);
ok(m2.decision === 'ask' && m2.top.length >= 2 && m2.top.slice(0, 2).map(x => x.invoiceId).sort().join() === 'I2,I3' && /only the amount \(2 open invoices have it\)/.test(m2.why), 'B2 the amount alone, 2 open invoices of 2,400 → never automatic; asks with the choices', m2);
let m3 = PM.match({ id: 'P3', amount: 1000, memo: 'inv 1003 part pay', date: '2026-12-10' }, W);
ok(m3.decision === 'auto' && m3.pick.invoiceId === 'I3' && m3.partial === true, 'B3 the invoice number in the memo + a part payment → automatic (lowers the balance)', m3);
let m4 = PM.match({ id: 'P4', amount: 1000, payer: 'Demo Ridge', date: '2026-12-10' }, W);
ok(m4.decision === 'ask', 'B4 a part payment on the name only → asks', m4);
let m5 = PM.match({ id: 'P5', amount: 2400, memo: 'PO A102', date: '2026-12-10' }, W);
ok(m5.decision === 'auto' && m5.pick.invoiceId === 'I2', 'B5 the job\'s PO in the memo picks one of two same-amount invoices', m5);
let m6 = PM.match({ id: 'P6', amount: 2400, address: '9 Pine Avenue, Memphis TN 38104', date: '2026-12-10' }, W);
ok(m6.decision === 'auto' && m6.pick.invoiceId === 'I2', 'B6 the address (Ave = Avenue) picks it', m6);
const inv2 = invoices.concat([{ id: 'I5', pid: 'J1', type: 'client', num: '1005', amt: 5000, status: 'sent', date: '2026-12-05' }]);
let m7 = PM.match({ id: 'P7', amount: 5000, pid: 'J1', date: '2026-12-10' }, { invoices: inv2, projects });
ok(m7.decision === 'ask' && m7.top.length >= 2, 'B7 recorded on the job but 2 open invoices of that amount on it → asks', m7);
let m8 = PM.match({ id: 'P8', amount: 2000, payer: 'Demo Hall', date: '2026-12-10' }, { invoices: [Object.assign({}, invoices[0], { amountPaid: 3000 })], projects });
ok(m8.decision === 'auto' && /remaining balance/.test(m8.how), 'B8 the remaining balance after an earlier part payment counts as agreeing', m8);
ok(PM.match({ id: 'P9', amount: 777, date: '2026-12-10' }, W).decision !== 'auto', 'B9 nothing fits → never automatic');

/* ── C. the server sweep ── */
console.log('C. the server sweep (srvjobs)');
const AUTO = require(L('netlify/functions/_lib/automations.js'));
const SJ = require(L('netlify/functions/_lib/srvjobs.js'));
const SA = require(L('netlify/functions/_lib/srvapply.js'));
const NOW0 = Date.parse('2026-12-17T18:00:00Z'); let NOW = NOW0;
function world(){
  const kv = { gc_automations: {}, gc_auto_held: {}, estimates: [], vendors: [], gc_sign_requests: [], gc_supplier_pos: [], gc_proposal_template: {}, schedule: [], gc_approval_queue: [], gc_office_tasks: [], gc_srvjobs: null,
    expenses: [], gc_srv_apply: [], gc_appr_cards: [] };
  const data = { projects: JSON.parse(JSON.stringify(projects)), users: [ { name: 'Pat PM', email: 'pat@example.test', role: 'PM' } ], gc_deleted_projects: [], invs: JSON.parse(JSON.stringify(invoices)), projectPayments: [] };
  const calls = { bell: [] };
  const C = { AQ_KEY: 'gc_approval_queue', crmData: async () => data,
    kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = JSON.parse(JSON.stringify(kv[k] == null ? null : kv[k])); }); return o; },
    kvListRead: async k => ({ list: kv[k] || [], at: 'x' }),
    kvListUpdate: async (k, fn) => { const r = fn(JSON.parse(JSON.stringify(kv[k] || []))); if (r && r.list) kv[k] = r.list; return { ok: true }; },
    queueApproval: async o => { kv.gc_approval_queue.push(Object.assign({ status: 'waiting' }, o)); return true; },
    officeTodo: async (id, label) => { if (kv.gc_office_tasks.some(t => t.id === id)) return false; kv.gc_office_tasks.push({ id, label }); return true; },
    pmOf: (d, p) => ({ name: p.pm || '', email: '' }), jobPaidOffAt: () => NaN, approvalAction: async () => ({ status: 200, out: { ok: true } }) };
  SJ.D.now = () => NOW; SJ.D.core = () => C; SJ.D.paused = async () => false; SJ.D.optouts = async () => ({}); SJ.D.hi = () => 'there';
  SJ.D.kv = { get: async k => kv[k], put: async (k, v) => { kv[k] = JSON.parse(JSON.stringify(v)); return true; } };
  AUTO._t.setStore({ get: async k => kv[k], put: async (k, v) => { kv[k] = v; return true; } }); AUTO._t.reset();
  SA.D.now = () => NOW; SA.D.read = async k => ({ list: kv[k] || [], at: 'x' });
  SA.D.update = async (k, fn) => { const r = fn(JSON.parse(JSON.stringify(kv[k] || []))); if (r && r.list) kv[k] = r.list; return { ok: true }; };
  const IB = { CARDS: 'gc_appr_cards', D: { kvListRead: async k => ({ list: kv[k] || [], at: 'x' }) },
    addCard: async c => { const key = /^card:/.test(c.key) ? c.key : 'card:' + c.key, o = kv.gc_appr_cards.find(x => x.key === key); if (o && o.status !== 'waiting') return { ok: true, already: true };
      kv.gc_appr_cards = kv.gc_appr_cards.filter(x => x.key !== key).concat([Object.assign({ status: 'waiting', createdAt: (o && o.createdAt) || new Date(NOW).toISOString() }, c, { key })]); return { ok: true }; },
    resolveCard: async (key, status, why, by) => { const o = kv.gc_appr_cards.find(x => x.key === key); if (o) Object.assign(o, { status, why, by }); return { ok: true }; } };
  SJ.D.sa = () => SA; SJ.D.ib = () => IB; SJ.D.bell = async (emails, o) => { calls.bell.push({ emails, o }); return true; };
  return { kv, data, calls, C, IB };
}
const hasKeys = ['closeout_autopilot', 'companycam_new_jobs', 'auto_mark_paid', 'supplier_po_drafts', 'expense_job_autofill', 'ms_tax_add'].every(k => AUTO.BY[k] && AUTO.BY[k].defaultOn === true);
ok(hasKeys && AUTO.BY.commission_sweep.defaultOn === false && AUTO.BY.expense_autopost.defaultOn === false && AUTO.BY.mailed_invoice_booking.defaultOn === false && !AUTO.BY.cc_pct_sync,
  'C0 defaults: closeout notice, photo jobs, auto mark paid, supplier drafts, expense autofill, MS tax ON; commission timer, expense autopost, mailed booking OFF; cc_pct_sync gone', Object.keys(AUTO.BY).filter(k => /cc_pct|commission_sweep/.test(k)));
ok(AUTO.BY.closeout_autopilot.where === 'server' && AUTO.BY.auto_mark_paid.where === 'server' && AUTO.BY.expense_job_autofill.where === 'server' && !/archiv/i.test(AUTO.BY.closeout_autopilot.desc.replace(/never[^.]*archiv[^.]*/i, '')),
  'C0b the closeout notice, payment matching and charge autofill run on the server (no page timer)', AUTO.BY.closeout_autopilot);
/* payments */
{
  const w = world();
  w.kv.gc_srvjobs = { since: { auto_mark_paid: '2026-12-01T00:00:00Z' } };
  w.data.projectPayments = [ { id: 'PAYa', amount: 5000, payer: 'Demo Hall', date: '2026-12-15' }, { id: 'PAYb', amount: 2400, date: '2026-12-15' }, { id: 'PAYold', amount: 2400, date: '2026-11-20' } ];
  await SJ.run({ only: ['auto_mark_paid'] });
  const a = w.kv.gc_srv_apply.find(x => x.id === 'apply_paymatch_PAYa'), card = w.kv.gc_appr_cards.find(x => x.key === 'card:paymatch_PAYb');
  ok(a && a.op === 'apply_payment' && a.data.invoiceId === 'I1' && a.status === 'approved' && /customer name/.test(a.data.how), 'C1 a sure payment → recorded on its invoice by itself (approved change, how it matched)', a);
  ok(card && card.kind === 'payment_match' && card.roles.join() === 'office,admin' && card.handler === 'closeout2.js' && card.meta.choices.length === 3 && /Which invoice is this payment for\?/.test(card.title) && card.link === '#paymatch=PAYb',
    'C2 an unsure payment → ONE office card "💵 Which invoice is this payment for?" with the choices (top 3)', card);
  ok(!w.kv.gc_srv_apply.some(x => /PAYold/.test(x.id)) && !w.kv.gc_appr_cards.some(x => /PAYold/.test(x.key)), 'C3 a payment from before the switch was first seen ON is left alone');
  const n = [w.kv.gc_srv_apply.length, w.kv.gc_appr_cards.length]; await SJ.run({ only: ['auto_mark_paid'] });
  ok(w.kv.gc_srv_apply.length === n[0] && w.kv.gc_appr_cards.length === n[1], 'C4 run twice → nothing twice');
  /* D. the office picks */
  const CO = require(L('netlify/functions/_lib/closeout2.js'));
  CO.D.sa = () => SA; CO.D.ib = () => w.IB;
  const g = await CO.get('PAYb');
  ok(g.ok && g.card.choices.length === 3 && g.card.payment.amount === 2400, 'D1 the sheet reads the card\'s payment and choices', g);
  const pk = await CO.pick('PAYb', 'I3', { name: 'Office Demo' });
  const ap = w.kv.gc_srv_apply.find(x => x.id === 'apply_paymatch_PAYb');
  ok(pk.ok && ap && ap.data.invoiceId === 'I3' && /picked by Office Demo/.test(ap.data.how) && w.kv.gc_appr_cards.find(x => x.key === 'card:paymatch_PAYb').status === 'done', 'D2 the office picks choice 2 → recorded on it, the card closed', ap);
  const pk2 = await CO.pick('PAYb', 'I2', { name: 'Office Demo' });
  ok(pk2.already && w.kv.gc_srv_apply.filter(x => x.id === 'apply_paymatch_PAYb').length === 1 && w.kv.gc_srv_apply.find(x => x.id === 'apply_paymatch_PAYb').data.invoiceId === 'I3', 'D3 a second pick changes nothing (one change per payment)');
  ok((await CO.pick('PAYb', 'I9', { name: 'X' })).already, 'D4 an answered card takes no more picks');
  const q1 = await SA.queueAuto({ id: 'apply_x', op: 'apply_payment', data: {} }), q2 = await SA.queueAuto({ id: 'apply_x', op: 'apply_payment', data: {} });
  ok(q1.ok && q2.already && w.kv.gc_srv_apply.filter(x => x.id === 'apply_x').length === 1 && !(await SA.queueAuto({ id: 'y', op: 'send_text' })).ok, 'D5 queueAuto: one change per id; unknown ops refused');
}
/* closeout notice */
{
  const w = world();
  w.data.projects[0].pct = 100; w.data.projects[0].status = 'active'; w.data.projects[0].pm = 'Pat PM';
  await SJ.run({ only: ['closeout_autopilot'] });
  ok(!w.kv.gc_office_tasks.length && !w.calls.bell.length, 'C5 closeout notice: the first run only learns the jobs already done (no burst)');
  w.data.projects[1].pct = 100; w.data.projects[1].status = 'active'; w.data.projects[1].pm = 'Pat PM';
  w.data.projects[2].status = 'active'; w.data.projects[2].pm = 'Pat PM'; w.data.invs.push({ id: 'IF', pid: 'J3', type: 'client', amt: 900, status: 'sent', drawType: 'Final' });
  const before = JSON.stringify(w.data.projects);
  await SJ.run({ only: ['closeout_autopilot'] });
  const t2 = w.kv.gc_office_tasks.find(t => t.id === 'PMCO_J2'), t3 = w.kv.gc_office_tasks.find(t => t.id === 'PMCO_J3');
  ok(t2 && t2.assignees[0] === 'pat@example.test' && /Warranty certificate · Certificate of completion · Final photos · Lien waivers · Permit final/.test(t2.note) && /encouraged, not required/.test(t2.note) && /✅ Close out job/.test(t2.note),
    'C6 100 % → the PM\'s To-Do with the closeout papers list (encouraged, not required) and "✅ Close out job"', t2);
  ok(t3 && /final invoice/.test(t3.label), 'C7 a sent final invoice → the same notice', t3);
  ok(w.calls.bell.length === 2 && w.calls.bell[0].o.kind === 'n_job' && /^#job=/.test(w.calls.bell[0].o.link), 'C8 a 🔔 for the PM with a link to the job', w.calls.bell);
  ok(JSON.stringify(w.data.projects) === before && !w.kv.gc_srv_apply.length, 'C9 nothing is completed or archived (no job changed, no record change)');
  await SJ.run({ only: ['closeout_autopilot'] });
  ok(w.kv.gc_office_tasks.length === 2 && w.calls.bell.length === 2, 'C10 run twice → one notice per job');
}
/* photo jobs */
{
  const w = world();
  await SJ.run({ only: ['companycam_new_jobs'] });   /* switch first seen ON → since = now */
  NOW = NOW0 + 60e3;
  w.data.projects.push({ id: 'PRJx1', name: 'Demo Porch', status: 'bidding', createdVia: 'GrayCo Photos', pm: 'Pat PM', address: '7 Ash St', ownLeadClaim: { state: 'pending', pm: 'Pat PM', why: 'new customer', at: new Date(NOW).toISOString() } },
    { id: 'PRJcc_55', name: 'Demo Shed', status: 'bidding', source: 'companycam', _ccServer: true, pm: 'Pat PM', ownLeadClaim: { state: 'pending', pm: 'Pat PM', at: new Date(NOW).toISOString() } },
    { id: 'PRJold', name: 'Old photo job', status: 'bidding', createdVia: 'GrayCo Photos', ownLeadClaim: { state: 'pending', pm: 'Pat PM', at: '2026-12-01T00:00:00Z' } },
    { id: 'PRJdesk', name: 'Desk job', status: 'bidding', ownLeadClaim: { state: 'pending', pm: 'Pat PM', at: new Date(NOW).toISOString() } });
  const rr = await SJ.run({ only: ['companycam_new_jobs'] }); if (process.env.DBG) console.log(JSON.stringify(rr));
  const c1 = w.kv.gc_appr_cards.find(x => x.key === 'card:photojob_PRJx1'), c2 = w.kv.gc_appr_cards.find(x => x.key === 'card:photojob_PRJcc_55');
  ok(c1 && c1.kind === 'photo_new_job' && c1.roles.join() === 'admin' && /confirm it is Pat PM’s own job/.test(c1.title) && /Bidding · made in GrayCo Photos/.test(c1.sub) && c1.handler === 'closeout2.js', 'C11 a new GrayCo Photos job → ✅ Approvals card for the admins', c1);
  ok(c2 && /made in CompanyCam/.test(c2.sub), 'C12 a new CompanyCam job → the same card', c2);
  ok(!w.kv.gc_appr_cards.some(x => /PRJold|PRJdesk/.test(x.key)), 'C13 an older photo job and a desk-made job get no card');
  NOW = NOW0 + 25 * 3600e3;
  await SJ.run({ only: ['companycam_new_jobs'] });
  const c1b = w.kv.gc_appr_cards.find(x => x.key === 'card:photojob_PRJx1');
  ok(c1b.roles.join() === 'admin,office' && /the office may approve/.test(c1b.sub) && w.kv.gc_appr_cards.filter(x => x.key === 'card:photojob_PRJx1').length === 1, 'C14 no admin in 24 h → the office may approve it too (same card)', c1b);
  w.data.projects.find(p => p.id === 'PRJcc_55').ownLeadClaim = { state: 'confirmed', decidedBy: 'Tess Owner' };
  await SJ.run({ only: ['companycam_new_jobs'] });
  ok(w.kv.gc_appr_cards.find(x => x.key === 'card:photojob_PRJcc_55').status === 'done', 'C15 decided on the job another way → the card closes');
  const CO = require(L('netlify/functions/_lib/closeout2.js')); CO.D.sa = () => SA; CO.D.ib = () => w.IB;
  await CO.onInboxDecision(c1b, 'approved', { name: 'Office Demo' }); await CO.onInboxDecision(c1b, 'approved', { name: 'Office Demo' });
  const ol = w.kv.gc_srv_apply.filter(x => x.id === 'apply_ownlead_PRJx1');
  ok(ol.length === 1 && ol[0].op === 'own_lead_decide' && ol[0].data.decision === 'confirm' && ol[0].data.pm === 'Pat PM', 'D6 approve → own lead confirmed (one change, applied by the page)', ol);
  NOW = NOW0;
}
/* companycam-sync: new projects become jobs when the switch is ON */
{
  const src = fs.readFileSync(L('netlify/functions/companycam-sync.js'), 'utf8');
  ok(/if \(!makeIds\[p\.id\] && autoNew\) d = \{ kind: 'new'/.test(src) && /AUTO\.isOn\('companycam_new_jobs'/.test(src), 'C16 CompanyCam sync: with the switch ON, a new unmatched project with a contact becomes a Bidding job (PM own lead — confirm)');
}

/* ── E. the closeout rules ── */
console.log('E. the closeout rules (payreview-core)');
const PR = require(L('payreview-core.js'));
ok(fs.readFileSync(L('payreview-core.js'), 'utf8') === fs.readFileSync(L('netlify/functions/_lib/payreview.js'), 'utf8'), 'E0 /payreview-core.js is the same text as _lib/payreview.js');
const PMU = { id: 'u-pm', name: 'Demo PM', email: 'pm@example.test' }, OFC = { id: 'u-o', name: 'Office Demo', email: 'off@example.test', office: true };
const job = { id: 'JP', name: 'Demo job', status: 'active', pct: 100, pm: 'Demo PM', pmEmail: 'pm@example.test' };
const paidNoPapers = { invoices: 1, unpaid: [], retainageHeld: 0, billsUnpaid: ['Demo Sub'], contractSigned: false, cosUnsigned: [], closeoutDocs: false, punchOpen: 1, papers: { photos: true } };
ok(PR.closeoutBlocking(paidNoPapers).length === 0 && PR.closeoutMissing(paidNoPapers).length >= 4, 'E1 only the money stops a closeout — papers, sub bills, punch are listed but do not block');
const r1 = PR.pressComplete(job, PMU, paidNoPapers, '2026-12-17T15:00:00Z');
ok(r1.ok && r1.final && r1.patch.status === 'completed' && r1.patch.pmCloseout.how === 'pm' && r1.patch.pmCloseout.open.length >= 4 && /encouraged/.test(r1.patch.closeoutLog.slice(-1)[0].what), 'E2 fully paid → the PM\'s ✅ Close out job completes it; what was not on file is logged', r1.patch.pmCloseout);
const r2 = PR.pressComplete(job, PMU, Object.assign({}, paidNoPapers, { unpaid: ['1001'] }), '2026-12-17T15:00:00Z');
ok(!r2.ok && !r2.patch.status && /Every customer invoice paid/.test(r2.msg) && !/Demo Sub/.test(r2.msg), 'E3 not fully paid → not closed; the message names the money only', r2.msg);
ok(!PR.pressComplete(job, OFC, Object.assign({}, paidNoPapers, { retainageHeld: 500 })).ok && PR.pressComplete(job, OFC, paidNoPapers).final, 'E4 retainage held stops it; the office closes out a paid job (STAFFCLOSE)');
const papers = PR.closeoutPapers(paidNoPapers);
ok(papers.map(x => x.l).join('|') === 'Warranty certificate|Certificate of completion|Final photos|Lien waivers|Permit final' && papers.every(x => x.enc) && papers[2].ok && !papers[0].ok, 'E5 the closeout papers ticks: warranty, completion, final photos, lien waivers, permit final (encouraged)');
ok(PR.jobStage(job, paidNoPapers).k === 'work_done', 'E6 a paid job at 100 % reads "Work done" (not "waiting on" the papers)');

/* ── F. the page ── */
console.log('F. the page');
const pmc = fs.readFileSync(L('pmcloseout.js'), 'utf8');
ok(/'✅ Close out job'/.test(pmc) && /gc:job-closed-out/.test(pmc) && /_gcQueueCommissionForJob\(pid, \{ turnedIn: day/.test(pmc), 'F1 pmcloseout.js: "✅ Close out job", starts the commission, sends gc:job-closed-out');
ok(!/setInterval/.test(pmc.split('CLOSEOUT2')[1] || '') && !/setInterval/.test(fs.readFileSync(L('paymatch-ui.js'), 'utf8')) && !/setInterval|setTimeout/.test(fs.readFileSync(L('mstax-core.js'), 'utf8')), 'F2 no new timers (pmcloseout / payment sheet / MS tax rules)');
ok(!/setInterval\(tick, 120000\)/.test(HTML) && /window\._gcAutoMarkPaid = function\(\)\{ return 0; \};/.test(HTML) && /window\._gcAutoInvoiceFromProgress = function\(\)\{ return 0; \};/.test(HTML) && fs.existsSync(L('tools/archive/cc_pct_sync_page.js')),
  'F3 cc_pct_sync and the amount-only mark-paid (2-minute timer) are out of the page; the old code is archived');
ok(/function closeout\(pid, paid\)\{\n  \/\* patch CLOSEOUT2[\s\S]{0,700}return Promise\.resolve\(null\);\n\}/.test(HTML) && fs.existsSync(L('tools/archive/closeout_autopilot_page.js')), 'F4 the closeout autopilot never completes / archives a job on the page (archived)');
ok(/status: 'draft', needsSupplier: !g\.v\.email \|\| undefined/.test(HTML) && /return null;   \/\* patch CLOSEOUT2 \(owner 12\/17\): drafts only/.test(HTML) && /data-es="posend"/.test(HTML), 'F5 supplier orders: drafts only on the page too; 📨 Send is the person\'s tap');
ok(/\[\]\.forEach\(function\(x\)\{\n    if \(s\(x\.pid\) \|\| x\.overhead/.test(HTML), 'F6 the page timer no longer moves card charges (the server sweep does)');
ok(!/cc_pct_sync/.test(HTML.slice(HTML.indexOf('/* AUTOREG-BEGIN */'), HTML.indexOf('/* AUTOREG-END */')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'F7 the page registry has no cc_pct_sync switch');
const am = HTML.indexOf('/* AUTOREG-BEGIN */\n'), ae = HTML.indexOf('/* AUTOREG-END */');
ok(HTML.slice(am + '/* AUTOREG-BEGIN */\n'.length, ae) === fs.readFileSync(L('netlify/functions/_lib/automations.js'), 'utf8'), 'F8 index.html carries _lib/automations.js word for word');

let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) {}
if (!chromium) { ok(false, 'playwright is needed for the page checks'); }
else {
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  try {
    /* F9–F12 the approved-change applier (the automations core block, as test_SRVJOBS runs it) */
    const core = /<script id="gc-patch-autopanel-core">([\s\S]*?)<\/script>/.exec(HTML);
    const page = await browser.newPage();
    await page.route('http://co2.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
    await page.goto('http://co2.test/');
    const res = await page.evaluate(async ({ code }) => {
      const out = {}; window.__GC_AUTH__ = { email: () => 'office@example.test' };
      let invs = [ { id: 'I1', pid: 'J1', type: 'client', amt: 5000, status: 'sent' } ], projs = [ { id: 'PRJx1', name: 'Demo Porch', pm: 'Pat PM', ownLeadClaim: { state: 'pending', pm: 'Pat PM', at: '2026-12-17' } } ];
      let exps = [ { id: 'X1', amt: 40, pid: 'J9', jobLinkedBy: 'Office Demo' }, { id: 'X2', amt: 20 } ];
      window._crm = { invoices: invs, expenses: exps, projects: projs };
      window._setInvoices = f => { invs = f(invs); window._crm.invoices = invs; };
      window._setProjects = f => { projs = f(projs); window._crm.projects = projs; };
      window._setExpenses = f => { exps = f(exps); window._crm.expenses = exps; };
      window.GCPmTrackCore = { confirmFields: (pm, by, at, prev) => ({ ownLeadClaim: Object.assign({}, prev, { state: 'confirmed', decidedBy: by }), pm }), rejectFields: (by, at, prev) => ({ ownLeadClaim: Object.assign({}, prev, { state: 'rejected', decidedBy: by }) }) };
      const list = [];
      window.fetch = async (url, o) => { if (o && o.method === 'POST') return new Response('{"ok":true}', { status: 200 });
        return new Response(JSON.stringify({ ok: true, settings: {}, row: {}, held: {}, log: [], admin: false, srv: {}, apply: list }), { status: 200 }); };
      const s = document.createElement('script'); s.textContent = code; document.body.appendChild(s);
      const run = async items => { list.length = 0; items.forEach(i => list.push(i)); await window._gcAutomations.load(); await new Promise(r => setTimeout(r, 300)); };
      await run([ { id: 'a1', op: 'apply_payment', status: 'approved', approvedBy: 'automatic — x', data: { invoiceId: 'I1', paymentId: 'PAY1', amount: 2000, paidDate: '2026-12-15', how: 'matched by invoice # 1001 + amount less than the balance (a part payment)' } } ]);
      out.part = JSON.parse(JSON.stringify(invs[0]));
      await run([ { id: 'a1', op: 'apply_payment', status: 'approved', data: { invoiceId: 'I1', paymentId: 'PAY1', amount: 2000 } } ]);
      out.twice = invs[0].payments.length;
      await run([ { id: 'a2', op: 'apply_payment', status: 'approved', approvedBy: 'automatic — y', data: { invoiceId: 'I1', paymentId: 'PAY2', amount: 3000, paidDate: '2026-12-16', how: 'matched by customer name + amount = the remaining balance' } } ]);
      out.full = JSON.parse(JSON.stringify(invs[0]));
      await run([ { id: 'a3', op: 'own_lead_decide', status: 'approved', data: { pid: 'PRJx1', pm: 'Pat PM', decision: 'confirm', by: 'Office Demo' } } ]);
      out.lead = JSON.parse(JSON.stringify(projs[0]));
      await run([ { id: 'a4', op: 'set_expense_job', status: 'approved', data: { expenseId: 'X1', pid: 'J1', onlyIfNoJob: true } }, { id: 'a5', op: 'set_expense_job', status: 'approved', data: { expenseId: 'X2', pid: 'J1', onlyIfNoJob: true, how: 'PO in the memo' } } ]);
      out.x1 = exps[0].pid; out.x2 = exps[1].pid;
      return out;
    }, { code: core ? core[1] : '' });
    ok(res.part.amountPaid === 2000 && res.part.openBalance === 3000 && res.part.status === 'sent' && res.part.payments.length === 1 && /part payment/.test(res.part.paidVia), 'F9 page: a part payment lowers the balance (3,000 left, still open), with how it matched', res.part);
    ok(res.twice === 1, 'F10 page: the same payment handed out again is recorded once');
    ok(res.full.status === 'paid' && res.full.openBalance === 0 && res.full.amountPaid === 5000 && res.full._autoPaid && /remaining balance/.test(res.full.paidVia), 'F11 page: the rest paid → paid in full, with the note', res.full);
    ok(res.lead.ownLeadClaim.state === 'confirmed' && res.lead.ownLeadClaim.decidedBy === 'Office Demo', 'F12 page: the own-lead decision is saved through the lead-origin rules', res.lead);
    ok(res.x1 === 'J9' && res.x2 === 'J1', 'F13 page: a charge someone already put on a job is never moved; one on no job goes on its PO\'s job', res);
    await page.close();

    /* F14–F18 ✅ Close out job (pmcloseout.js on a small page with the made-up job) + the payment sheet + screenshots */
    const files = { '/payreview-core.js': fs.readFileSync(L('payreview-core.js'), 'utf8'), '/pmcloseout.js': pmc, '/paymatch-ui.js': fs.readFileSync(L('paymatch-ui.js'), 'utf8') };
    const shell = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Inter,Arial,sans-serif;margin:0;padding:16px;background:#f1f5f9;color:#0f172a}.tab{background:#fff;border-radius:12px;padding:12px;max-width:900px;border:1px solid #e2e8f0}h2{font-size:16px;margin:0 0 8px}</style>
      <script>
      window.__GC_AUTH__ = { email: () => 'pm@example.test', isAdmin: () => false };
      try { localStorage.setItem('grayco_user', 'pm@example.test'); } catch (e) {}
      window._crm = { users: [ { id: 'u-pm', name: 'Demo PM', email: 'pm@example.test', role: 'PM', active: true } ],
        projects: [ { id: 'JC', name: 'Demo Hall roof', status: 'active', pct: 100, pm: 'Demo PM', pmEmail: 'pm@example.test', contractStatus: 'signed', client: 'Demo Hall' } ],
        invoices: [ { id: 'IC1', pid: 'JC', type: 'client', num: '1001', amt: 12000, status: 'paid' } ], projectDocs: [ { id: 'D1', pid: 'JC', kind: 'photos', name: 'Final photos.zip' }, { id: 'D2', pid: 'JC', kind: 'warranty', name: 'Warranty certificate.pdf' } ] };
      window.__q = []; window.__ev = [];
      window._gcQueueCommissionForJob = function(pid, o){ window.__q.push({ pid: pid, o: o }); return Promise.resolve({ ok: true }); };
      window.addEventListener('gc:job-closed-out', function(e){ window.__ev.push(e.detail); });
      window._setProjects = function(f){ window._crm.projects = f(window._crm.projects); };
      window._gcJobsPaidInFull = function(){ return window._crm.projects.filter(function(p){ return p.status !== 'completed'; }); };
      window._gcAutoCompletePaidJobs = function(){ return Promise.resolve({}); };
      </script>
      <script src="/payreview-core.js"></script></head><body><div class="tab"><h2>Punch &amp; Closeout</h2><span data-pmco-pid="JC"></span></div><script src="/pmcloseout.js"></script><script src="/paymatch-ui.js"></script></body></html>`;
    const mk = async (opts) => { const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 2 }, opts)); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e)));
      await p.route('http://closeout.test/**', r => { const u = new URL(r.request().url()); if (files[u.pathname]) return r.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: files[u.pathname] });
        if (u.pathname.startsWith('/.netlify/functions/automations')) { const b = JSON.parse(r.request().postData() || '{}');
          if (b.op === 'paymatch_get') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, card: { status: 'waiting', why: 'only the amount (2 open invoices have it)', payment: { id: 'PAYb', amount: 2400, date: '2026-12-15', payer: 'Check 4417', memo: 'deck + gutters', method: 'check' },
            choices: [ { invoiceId: 'I2', label: 'Inv 1002 · Lake deck · Demo Lake LLC · $2,400.00', balance: 2400, why: 'amount exact + date on / after the invoice' }, { invoiceId: 'I3', label: 'Inv 1003 · Ridge gutters · Demo Ridge · $2,400.00', balance: 2400, why: 'amount exact + date on / after the invoice' }, { invoiceId: 'I1', label: 'Inv 1001 · Hall roof · Demo Hall · $5,000.00', balance: 5000, why: 'amount less than the balance (a part payment)' } ] } }) });
          if (b.op === 'paymatch_pick') { p.__pick = b; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); } }
        return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: shell }); });
      await p.goto('http://closeout.test/job'); await p.waitForTimeout(700); return { ctx, p, errs }; };
    const D = await mk({ viewport: { width: 1280, height: 860 } });
    const card = await D.p.evaluate(() => { const c = document.querySelector('[data-pmco-card]'); return c ? { txt: c.innerText, req: c.querySelectorAll('[data-pmco-req]').length, enc: c.querySelectorAll('[data-pmco-enc]').length, btn: (c.querySelector('[data-pmco="complete"]') || {}).textContent } : null; });
    ok(card && card.btn === '✅ Close out job' && card.req === 2 && card.enc >= 5 && /encouraged, not required/.test(card.txt) && /✓ Final photos/.test(card.txt) && /○ Lien waivers/.test(card.txt), 'F14 the closeout card: the money (needed) and the papers as ticks (encouraged), "✅ Close out job"', card);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await D.p.screenshot({ path: path.join(SHOTS, 'closeout_checklist_desktop.png'), fullPage: true }); }
    await D.p.evaluate(() => window._gcAutoCompletePaidJobs());
    const q0 = await D.p.evaluate(() => window.__q.length);
    ok(q0 === 0, 'F15 the paid-in-full heartbeat no longer starts the commission');
    await D.p.click('[data-pmco="complete"]'); await D.p.waitForTimeout(500);
    const after = await D.p.evaluate(() => ({ q: window.__q, ev: window.__ev, p: window._crm.projects[0] }));
    ok(after.p.status === 'completed' && after.p.pmCloseout.how === 'pm' && /^\d{4}-\d{2}-\d{2}$/.test(after.p.checkup11Due || ''), 'F16 the PM\'s tap → Completed (final), closed out by the PM, the 11-month check-up date set', after.p);
    ok(after.q.length === 1 && after.q[0].pid === 'JC' && after.q[0].o.via === 'closeout', 'F17 the tap starts the PM\'s commission for that job (queued for the pay run)', after.q);
    ok(after.ev.length === 1 && after.ev[0].pid === 'JC' && after.ev[0].how === 'pm', 'F18 the tap sends "job closed out" (gc:job-closed-out) for the customer portal — no text sent here', after.ev);
    /* the payment sheet */
    await D.p.evaluate(() => { location.hash = '#paymatch=PAYb'; }); await D.p.waitForTimeout(600);
    const sh = await D.p.evaluate(() => { const o = document.getElementById('gc-pmx-ov'); return o ? { txt: o.innerText, n: o.querySelectorAll('[data-pmx-pick]').length } : null; });
    ok(sh && sh.n === 4 && /Which invoice is this payment for\?/.test(sh.txt) && /None of these/.test(sh.txt) && /part payment/.test(sh.txt), 'F19 the sheet: the payment, 3 choices with why, "None of these"', sh);
    if (SHOTS) await D.p.screenshot({ path: path.join(SHOTS, 'payment_match_desktop.png'), fullPage: false });
    await D.p.click('[data-pmx-pick="I3"]'); await D.p.waitForTimeout(400);
    const msg = await D.p.evaluate(() => (document.querySelector('[data-pmx-msg]') || {}).textContent || '');
    ok(/Recorded/.test(msg), 'F20 a pick is saved (no pop-up dialog)', msg);
    const Ph = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const fit = await Ph.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    if (SHOTS) await Ph.p.screenshot({ path: path.join(SHOTS, 'closeout_checklist_phone.png'), fullPage: true });
    await Ph.p.evaluate(() => { location.hash = '#paymatch=PAYb'; }); await Ph.p.waitForTimeout(600);
    const fit2 = await Ph.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && !!document.getElementById('gc-pmx-ov'));
    if (SHOTS) await Ph.p.screenshot({ path: path.join(SHOTS, 'payment_match_phone.png'), fullPage: false });
    ok(fit && fit2, 'F21 phone: the closeout card and the payment sheet fit (no sideways scroll)');
    ok(!D.errs.length && !Ph.errs.length, 'F22 no page errors', D.errs.concat(Ph.errs));
    await D.ctx.close(); await Ph.ctx.close();
  } finally { await browser.close(); }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
