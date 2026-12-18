// tools/tests/test_SRVJOBS.mjs — patch SRVJOBS: page-only automations on the server (mocks only; no network, no live data).
//   node tools/tests/test_SRVJOBS.mjs [path/to/index.html]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HTML = process.argv[2] || path.join(ROOT, 'index.html');
let pass = 0, fail = 0;
function ok(c, m, info){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } }

const AUTO = require(path.join(ROOT, 'netlify/functions/_lib/automations.js'));
const SJ = require(path.join(ROOT, 'netlify/functions/_lib/srvjobs.js'));

/* ── a fake cloud ── */
const NOW = Date.parse('2026-12-14T23:30:00Z');   /* Mon 5:30 PM Central */
function world(){
  const kv = {
    gc_automations: {},
    gc_auto_held: {},
    estimates: [
      { id: 'E1', pid: 'P1', name: 'Smith roof', status: 'signed', signedAt: '2026-12-14T20:00:00Z', createdAt: '2026-12-01',
        lines: [ { desc: 'Shingles', qty: 30, unit: 'sq', type: 'material', supplier: 'ABC Supply', cost: 99 },
                 { desc: 'Drip edge', qty: '', unit: 'pc', type: 'material', supplier: 'ABC Supply', cost: 5 },
                 { desc: 'Vent', qty: 2, unit: 'ea', type: 'material', supplier: 'Nobody Inc' },
                 { desc: 'Labor', qty: 10, type: 'labor', cost: 50 } ] },
      { id: 'E2', pid: 'P2', name: 'Jones gutters', status: 'sent', createdAt: '2026-12-10', savedAt: '2026-12-14T21:00:00Z', totalCharge: 4000,
        sourceRef: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', sourceName: 'Jones.pdf' },
      { id: 'E3', pid: 'P2', name: 'Template one', status: 'sent', createdAt: '2026-12-10', savedAt: '2026-12-14T21:00:00Z', totalCharge: 900, customerSees: 'template' },
      { id: 'E4', pid: 'P1', name: 'Old signed', status: 'signed', signedAt: '2026-11-01T00:00:00Z', createdAt: '2026-10-30', lines: [ { desc: 'X', qty: 1, type: 'material', supplier: 'ABC Supply' } ] }
    ],
    vendors: [ { id: 'V1', name: 'ABC Supply', orderEmail: 'orders@abc.example' } ],
    gc_sign_requests: [], gc_supplier_pos: [], gc_proposal_template: {},
    schedule: [ { id: 'S1', pid: 'P1', type: 'appointment', title: 'Inspection', date: '2026-12-15', time: '09:00' } ],
    gc_approval_queue: [], gc_office_tasks: [], gc_srvjobs: null
  };
  const data = { projects: [
      { id: 'P1', name: 'Smith', status: 'active', autoPO: 'K100', address: '1 Main', pm: 'Pat PM', clientEmail: 'c1@example.test', clientPhone: '9015550101', jobType: 'Residential' },
      { id: 'P2', name: 'Jones', status: 'bidding', autoPO: 'B244', clientEmail: 'c2@example.test', jobType: 'Residential' },
      { id: 'P3', name: 'Paid job', status: 'complete', clientPhone: '9015550103', jobType: 'Residential' },
      { id: 'P4', name: 'STOP job', status: 'complete', clientPhone: '9015550104', jobType: 'Residential' },
      { id: 'P5', name: 'Mall', status: 'complete', clientPhone: '9015550105', jobType: 'Commercial TI' } ],
    users: [ { name: 'Pat PM', email: 'pat@grayco-cs.com', phone: '901-555-0199' } ], gc_deleted_projects: [],
    invs: [ { id: 'I1', pid: 'P1', type: 'client', amt: 5000, status: 'sent', drawType: 'Draw 1' },
            { id: 'I2', pid: 'P2', type: 'client', amt: 1200, status: 'sent' },
            { id: 'S1a', pid: 'P1', type: 'sub', sub: 'Roofer LLC', amt: 800, po: 'PO-100', date: '2026-12-01', invNum: '77', createdAt: '2026-12-01T10:00:00Z' },
            { id: 'S1b', pid: 'P1', type: 'sub', sub: 'Roofer LLC', amt: 800, po: 'PO-100', date: '2026-12-01', invNum: '77', createdAt: '2026-12-02T10:00:00Z' },
            { id: 'S0', pid: 'P1', type: 'sub', sub: 'X', amt: 0, createdAt: '2026-12-03T10:00:00Z' },
            { id: 'I9', type: 'sub', sub: 'Dump Co', amt: 300, po: 'b244', createdAt: '2026-12-03T10:00:00Z' } ],
    projectPayments: [ { id: 'PAY1', pid: 'P2', amount: 1200, date: '2026-12-12' } ] };
  data.projects[0].contract = 20000; data.projects[0].pct = 60; data.projects[0].drawSchedule = '25/25/25/25';
  kv.expenses = [ { id: 'X1', vendor: 'Home Depot', amt: 45.5, memo: 'nails B244 job', date: '2026-12-10' }, { id: 'X2', vendor: 'Gas', amt: 20, memo: 'K100 B244' } ];
  const calls = { queue: [], sign: [], todo: [] };
  const C = {
    AQ_KEY: 'gc_approval_queue',
    crmData: async () => data,
    kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = JSON.parse(JSON.stringify(kv[k] == null ? null : kv[k])); }); return o; },
    kvListRead: async k => ({ list: kv[k] || [], at: 'x' }),
    kvListUpdate: async (k, fn) => { const m = fn(JSON.parse(JSON.stringify(kv[k] || []))); if (m && m.list) kv[k] = m.list; return { ok: true }; },
    queueApproval: async o => { calls.queue.push({ id: o.id, body: Object.assign({ kind: o.kind }, o), who: { server: true } }); if (!kv.gc_approval_queue.some(x => x.id === o.id)) kv.gc_approval_queue.push(Object.assign({ status: 'waiting' }, o)); return true; },
    officeTodo: async (id, label) => { if (kv.gc_office_tasks.some(t => t.id === id)) return false; kv.gc_office_tasks.push({ id, label }); calls.todo.push(id); return true; },
    pmOf: (d, p) => ({ name: p.pm || '', email: '', phone: '901-555-0199' }),
    jobPaidOffAt: (d, p) => ({ P3: Date.parse('2026-12-14T22:00:00Z'), P4: Date.parse('2026-12-14T22:00:00Z'), P5: Date.parse('2026-12-14T22:00:00Z') })[p.id] ?? NaN,
    approvalAction: async (body, who) => {
      const id = body.kind === 'supplier_po' ? 'appr_supplier_po_' + body.projectId + '_' + body.poId
        : body.kind === 'thank_you' ? 'appr_thanks_' + body.projectId : 'appr_' + body.kind + '_' + body.projectId + '_' + body.ref;
      calls.queue.push({ id, body, who });
      if (!kv.gc_approval_queue.some(x => x.id === id)) kv.gc_approval_queue.push({ id, kind: body.kind, status: 'waiting', title: body.title, html: body.html, to: body.to });
      return { status: 200, out: { ok: true, queued: true, id } };
    }
  };
  SJ.D.now = () => NOW;
  SJ.D.core = () => C;
  SJ.D.ps = () => ({ request: async (b, who) => { calls.sign.push(b); const id = 'sr_' + b.projectId + '_estimate_' + b.refId;
    if (!kv.gc_approval_queue.some(x => x.id === 'appr_sign_' + id)) kv.gc_approval_queue.push({ id: 'appr_sign_' + id, kind: 'proposal_send', status: 'waiting' }); return { status: 200, out: { ok: true, id } }; } });
  SJ.D.paused = async () => world.paused;
  SJ.D.optouts = async () => ({ '9015550104': true });
  SJ.D.hi = () => 'there';
  SJ.D.kv = { get: async k => kv[k], put: async (k, v) => { kv[k] = JSON.parse(JSON.stringify(v)); return true; } };
  AUTO._t.setStore({ get: async k => kv[k], put: async (k, v) => { kv[k] = v; return true; } });
  /* patch CLOSEOUT2: the approved-change list (srvapply), the ✅ Approvals generic cards and the bell — in memory */
  const SA0 = require(path.join(ROOT, 'netlify/functions/_lib/srvapply.js'));
  kv.gc_srv_apply = []; kv.gc_appr_cards = []; calls.bell = [];
  SA0.D.now = () => NOW;
  SA0.D.read = async k => ({ list: kv[k] || [], at: 'x' });
  SA0.D.update = async (k, fn) => { const m = fn(JSON.parse(JSON.stringify(kv[k] || []))); if (m && m.list) kv[k] = m.list; return { ok: true }; };
  SJ.D.sa = () => SA0;
  SJ.D.ib = () => ({ CARDS: 'gc_appr_cards', D: { kvListRead: async k => ({ list: kv[k] || [], at: 'x' }) },
    addCard: async c => { const key = /^card:/.test(c.key) ? c.key : 'card:' + c.key; const o = kv.gc_appr_cards.find(x => x.key === key); if (o && o.status !== 'waiting') return { ok: true, already: true }; const rec = Object.assign({ status: 'waiting', createdAt: (o && o.createdAt) || new Date(NOW).toISOString() }, c, { key }); kv.gc_appr_cards = kv.gc_appr_cards.filter(x => x.key !== key).concat([rec]); return { ok: true }; },
    resolveCard: async (key, status, why, by) => { const o = kv.gc_appr_cards.find(x => x.key === key); if (o) Object.assign(o, { status, why, by }); return { ok: true }; } });
  SJ.D.bell = async (emails, o) => { calls.bell.push({ emails, o }); return true; };
  return { kv, data, calls };
}
world.paused = false;

console.log('SRVJOBS — server jobs');
/* 1. defaults: everything OFF → nothing made, held recorded */
let W1 = world();
let r = await SJ.run();
const OFFK = SJ.KEYS.filter(k => !AUTO.BY[k].defaultOn), ONK = ['supplier_po_drafts', 'closeout_autopilot', 'companycam_new_jobs'];
ok(OFFK.length >= 3 && OFFK.every(k => r.jobs[k] && r.jobs[k].off), 'switches OFF by default → those jobs are off');
ok(ONK.every(k => AUTO.BY[k].defaultOn && SJ.KEYS.includes(k) && r.jobs[k] && !r.jobs[k].off), 'CLOSEOUT2: supplier PO drafts, the closeout notice and the photo-job review are ON by default');
ok(W1.kv.gc_approval_queue.length === 0 && W1.kv.gc_supplier_pos.length === 0, 'first run: no card, no PO (since = now — nothing old picked up)');
ok(OFFK.every(k => W1.kv.gc_auto_held[k] && W1.kv.gc_auto_held[k].n >= 1), 'OFF: "held" recorded for each OFF key');
ok(SJ.fresh(W1.kv.gc_srvjobs.ran, 'supplier_po_drafts', NOW), 'ON by default: server-run marker (the page stands down)');

/* 2. switches ON, first run stamps "since" (no burst) */
W1.kv.gc_automations = { supplier_po_drafts: true, proposal_maker: true, thank_you_queue: true, appt_confirmations: true };
AUTO._t.reset();
W1.kv.gc_srvjobs = { since: { supplier_po_drafts: '2026-12-14T00:00:00Z', proposal_maker: '2026-12-14T00:00:00Z', thank_you_queue: '2026-12-14T00:00:00Z' }, seen: { appt: {} } };
r = await SJ.run();
const pos = W1.kv.gc_supplier_pos;
ok(pos.length === 2 && pos.every(p => p.estimateId === 'E1'), 'POs: one per supplier for the newly signed estimate only (old signed estimate skipped)');
const abc = pos.find(p => p.supplier === 'ABC Supply');
ok(abc && abc.items.length === 2 && abc.items.find(i => i.desc === 'Drip edge').qty === null, 'POs: a blank quantity stays blank (never a made-up 1)');
ok(abc && !('cost' in abc.items[0]), 'POs: no costs carried on the supplier lines');
ok(pos.every(p => p.status === 'draft') && abc.missingQty === 1 && pos.find(p => p.supplier !== 'ABC Supply').needsSupplier === true, 'POs: drafts (CLOSEOUT2) — the blank quantity counted, the supplier with no e-mail flagged');
ok(!W1.calls.queue.some(c => c.body.kind === 'supplier_po') && !W1.kv.gc_approval_queue.some(x => x.kind === 'supplier_po'), 'POs: no ✅ Approvals card, nothing e-mailed (a person taps 📨 Send)');
ok(W1.calls.todo.includes('estin_po_E1'), 'supplier without an e-mail → one office To-Do');
/* patch ESTSEND (owner 12/18): saving an estimate never posts or sends it — the server proposal maker makes no portal / send card */
ok(W1.calls.sign.length === 0 && /never posts/.test(String(r.jobs.proposal_maker && r.jobs.proposal_maker.off)), 'proposal (ESTSEND, owner 12/18): a saved estimate is NOT put in the portal / sent — no "Put proposal in customer portal + send" card', { sign: W1.calls.sign.length, pm: r.jobs.proposal_maker });
const ty = W1.calls.queue.filter(c => c.body.kind === 'thank_you').map(c => c.body.projectId);
ok(ty.length === 0 && /custtext3/.test(String(r.jobs.thank_you_queue.moved)), 'CUSTTEXT3 (owner 12/17): no thank-you card from here — the thank-you + review is ONE automatic text on paid completion (_lib/custtext3.js)', r.jobs.thank_you_queue);
const appt = W1.calls.queue.filter(c => /^appt_/.test(c.body.kind));
ok(appt.some(c => c.body.kind === 'appt_confirm' && c.body.ref === 'S1_202612150900'), 'appointment: confirmation card with the page\'s ref');
ok(appt.some(c => c.body.kind === 'appt_reminder' && c.body.ref === 'S1_20261215'), 'appointment: day-before reminder after 4 PM Central');
ok(W1.calls.queue.every(c => c.who && c.who.server === true), 'every card is made as the server job (no person signs off)');
ok(['supplier_po_drafts', 'proposal_maker', 'thank_you_queue', 'appt_confirmations'].every(k => SJ.fresh(W1.kv.gc_srvjobs.ran, k, NOW)), 'server-run markers written (fresh)');
ok(!W1.calls.queue.some(c => /^(\+?1?\d{10}|.*@example\.test)$/.test(String(c.body.to || '')) && c.body.kind === 'supplier_po'), 'a PO never goes to a customer address');

/* 3. run twice → nothing twice */
const before = { q: W1.kv.gc_approval_queue.length, po: W1.kv.gc_supplier_pos.length, sign: W1.calls.sign.length, calls: W1.calls.queue.length, todo: W1.kv.gc_office_tasks.length };
r = await SJ.run();
ok(W1.kv.gc_approval_queue.length === before.q && W1.kv.gc_supplier_pos.length === before.po && W1.kv.gc_office_tasks.length === before.todo, 'second run: no new card, PO or To-Do');
ok(W1.calls.sign.length === before.sign && W1.calls.queue.length === before.calls, 'second run: nothing even asked again');

/* 4. first look at the schedule only learns it */
let W2 = world();
W2.kv.gc_automations = { appt_confirmations: true }; AUTO._t.reset();
r = await SJ.run();
ok(r.jobs.appt_confirmations.learned === 1 && r.jobs.appt_confirmations.confirm === 0 && r.jobs.appt_confirmations.remind === 0, 'appointments: the first run learns the schedule, queues nothing');
W2.kv.schedule[0].time = '13:00';
r = await SJ.run();
ok(r.jobs.appt_confirmations.confirm === 1, 'appointments: a moved appointment → one confirmation');

/* 5. data-entry mode → no drafts */
let W3 = world(); world.paused = true;
W3.kv.gc_automations = { supplier_po_drafts: true, thank_you_queue: true }; AUTO._t.reset();
W3.kv.gc_srvjobs = { since: { supplier_po_drafts: '2026-12-01T00:00:00Z', thank_you_queue: '2026-12-01T00:00:00Z' } };
r = await SJ.run();
ok(r.jobs.supplier_po_drafts.paused && W3.kv.gc_approval_queue.length === 0 && W3.kv.gc_supplier_pos.length === 0, 'data-entry mode: no drafts at all');
world.paused = false;

/* 6. a switch first seen ON → since = now (nothing old picked up) */
let W4 = world();
W4.kv.gc_automations = { supplier_po_drafts: true }; AUTO._t.reset();
r = await SJ.run();
ok(W4.kv.gc_supplier_pos.length === 0 && W4.kv.gc_srvjobs.since.supplier_po_drafts === new Date(NOW).toISOString(), 'switch first ON: no burst of older signed estimates');

/* 7. round 2: record changes → draft cards (switches OFF by default → nothing) */
console.log('SRVJOBS — round 2 (record changes as draft cards)');
/* PAYTERMS2 (owner 12/17): progress_autodraw is ON by default now and bills from a person's drag on the CRM page — the server never sweeps jobs into draw cards */
const R2 = ['auto_mark_paid', 'expense_job_autofill', 'legacy_po_route', 'dup_invoice_delete'];
let W5 = world();
r = await SJ.run({ only: R2.concat(['progress_autodraw']) });
ok(R2.filter(k => !AUTO.BY[k].defaultOn).every(k => r.jobs[k].off) && W5.kv.gc_approval_queue.length === 0 && !W5.kv.gc_srv_apply.some(x => x.op === 'apply_payment'), 'round 2: OFF ones off; auto_mark_paid (ON) leaves payments recorded before it was first seen ON alone');
ok(!r.jobs.progress_autodraw.off && r.jobs.progress_autodraw.drag === true && !r.jobs.progress_autodraw.cards, 'progress_autodraw ON by default, but the server sweep makes no draw cards (a person\'s drag bills on the page)');
W5.kv.gc_automations = Object.fromEntries(R2.map(k => [k, true])); AUTO._t.reset();
W5.kv.gc_srvjobs.since.auto_mark_paid = '2026-12-01T00:00:00Z';
world.paused = true;   /* internal cards are still built in data-entry mode */
r = await SJ.run({ only: R2 });
world.paused = false;
const card = id => W5.kv.gc_approval_queue.find(x => x.id === id);
ok(!card('appr_draw_draft_P1_50') && !W5.kv.gc_approval_queue.some(x => x.kind === 'draw_draft'), 'draw: the server makes no draw_draft card (PAYTERMS2)');
/* an older draw_draft card (made before PAYTERMS2) still approves the same way */
const dd = { id: 'appr_draw_draft_P1_50', kind: 'draw_draft', channel: 'crm', meta: { apply: { op: 'create_invoice', data: { pid: 'P1', invoice: { id: 'INV_AUTO_P1_50', pid: 'P1', amt: 5000, status: 'draft', drawType: 'Progress to 50%' } } } } };
const mp = W5.kv.gc_srv_apply.find(x => x.id === 'apply_paymatch_PAY1');
ok(mp && mp.op === 'apply_payment' && mp.data.invoiceId === 'I2' && mp.data.amount === 1200 && mp.status === 'approved' && /automatic/.test(mp.approvedBy) && !card('appr_record_fix_paid_I2'), 'mark paid (CLOSEOUT2): recorded on its job + the amount, one invoice → recorded by itself, with how it matched', mp);
const ex = W5.kv.gc_srv_apply.find(x => x.id === 'apply_expjob_X1');
ok(ex && ex.op === 'set_expense_job' && ex.data.pid === 'P2' && ex.data.onlyIfNoJob === true && !W5.kv.gc_srv_apply.some(x => x.id === 'apply_expjob_X2') && !card('appr_record_fix_exp_X1'), 'expense (CLOSEOUT2): one PO in the memo → put on the job by itself; two POs → nothing');
ok(card('appr_record_fix_inv_I9') && card('appr_record_fix_inv_I9').meta.apply.data.pid === 'P2', 'invoice PO route: PO matches one job (any case) → card');
ok(card('appr_record_fix_dup_S1b') && !card('appr_record_fix_dup_S1a') && card('appr_record_fix_dup_S0'), 'duplicates: the newer copy and the $0 row → archive cards; the oldest is kept');
ok(card('appr_record_fix_dup_S1b').meta.apply.op === 'archive_invoice', 'duplicates: approve ARCHIVES (never deletes)');
const n1 = W5.kv.gc_approval_queue.length, n1a = W5.kv.gc_srv_apply.length; await SJ.run({ only: R2 });
ok(W5.kv.gc_approval_queue.length === n1 && W5.kv.gc_srv_apply.length === n1a, 'round 2: run twice → nothing twice');
const AA = require(path.join(ROOT, 'netlify/functions/_lib/autoappr.js'));
ok(typeof AA.excluded !== 'function' || AA.excluded({ kind: 'record_fix' }) === 'record', 'Feb 1 auto-approve never takes a record change');
ok(AUTO.before().invoice_autopost === false && AUTO.BY.invoice_autopost.optIn === true, 'invoice_autopost: never part of "turn on everything"');

/* 7b. round 3: expense 5-day rules */
let W6 = world();
W6.kv.gc_expense_approvals = [ { expId: 'X1', jobId: 'P2', matched: true, status: 'pending_pm', amount: 45.5, payee: 'Home Depot', enteredAt: '2026-12-01T10:00:00Z' },
  { expId: 'X2', jobId: null, matched: false, status: 'pending_pm', amount: 20, payee: 'Gas', enteredAt: '2026-12-01T10:00:00Z' },
  { expId: 'X1', matched: true, status: 'pending_pm', enteredAt: '2026-12-13T10:00:00Z' } ];
W6.kv.gc_automations = { expense_autopost: true }; AUTO._t.reset();
W6.kv.gc_srvjobs = { since: { expense_autopost: '2026-11-01T00:00:00Z' } };
r = await SJ.run({ only: ['expense_autopost'] });
const c6 = id => W6.kv.gc_approval_queue.find(x => x.id === id);
ok(c6('appr_record_fix_post_X1') && c6('appr_record_fix_post_X1').meta.apply.op === 'post_expense', 'expense 5 days, matched → "post to the job P&L?" card');
ok(c6('appr_record_fix_esc_X2') && c6('appr_record_fix_esc_X2').meta.apply.op === 'escalate_expense', 'expense 5 days, no job → "needs a job" card');
ok(W6.kv.gc_approval_queue.length === 2, 'expense under 5 days → nothing');
await SJ.run({ only: ['expense_autopost'] });
ok(W6.kv.gc_approval_queue.length === 2, 'expense: run twice → nothing twice');
let W7 = world(); W7.kv.gc_expense_approvals = W6.kv.gc_expense_approvals; W7.kv.gc_automations = { expense_autopost: true }; AUTO._t.reset();
await SJ.run({ only: ['expense_autopost'] });
ok(W7.kv.gc_approval_queue.length === 0, 'expense: switch first ON → the 5 days count from then (no burst)');

/* 8. approve → the approved change list → claim (lock) → done */
const SA = require(path.join(ROOT, 'netlify/functions/_lib/srvapply.js'));
const store = { gc_srv_apply: [] }; let clock = NOW;
SA.D.now = () => clock;
SA.D.read = async k => ({ list: store[k] || [], at: 'x' });
SA.D.update = async (k, fn) => { const m = fn(JSON.parse(JSON.stringify(store[k] || []))); if (m && m.list) store[k] = m.list; return { ok: true }; };
const ap = await SA.onApproved(Object.assign({}, dd, { approvals: [{ by: 'Pat PM' }] }));
ok(ap.ok && ap.sent === false && store.gc_srv_apply.length === 1 && store.gc_srv_apply[0].status === 'approved', 'approve: change recorded for the page, nothing sent');
await SA.onApproved(Object.assign({}, dd, { approvals: [{ by: 'Pat PM' }] }));
ok(store.gc_srv_apply.length === 1, 'approve twice → one change');
const c1 = await SA.claim('apply_' + dd.id, { email: 'a@grayco-cs.com' }), c2 = await SA.claim('apply_' + dd.id, { email: 'b@grayco-cs.com' });
ok(c1.ok && !c2.ok, 'lock: a second computer cannot claim it');
ok((await SA.pending()).length === 0, 'claimed → not handed out again');
clock += 6 * 60e3;
ok((await SA.pending()).length === 1, 'a claim older than 5 minutes may be taken over');
clock -= 6 * 60e3;
await SA.done('apply_' + dd.id, { email: 'a@grayco-cs.com' }, { ok: true });
ok(store.gc_srv_apply[0].status === 'done', 'done recorded');
const PSRC = fs.readFileSync(path.join(ROOT, 'netlify/functions/portal.js'), 'utf8');
ok(/async function aqSend0\(item, now\)\{\n  if \(item && \/\^\(draw_draft\|record_fix\)\$\/\.test\(s\(item\.kind\)\)\) return require\('\.\/_lib\/srvapply\.js'\)\.onApproved/.test(PSRC), 'portal.js: an approved draw_draft / record_fix goes to srvapply (never a send)');

/* ── the page: patch SRVJOBS in index.html ── */
console.log('SRVJOBS — page');
const src = fs.readFileSync(HTML, 'utf8');
ok(src.includes('/* __GC_PATCH_SRVJOBS__ */') && src.includes("W._gcSrvOwns = srvOwns;"), 'index.html carries patch SRVJOBS');
const m = src.match(/<script id="gc-patch-autopanel-core">([\s\S]*?)<\/script>/);
ok(!!m, 'automations core block found');
const { chromium } = require('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('http://srvjobs.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto('http://srvjobs.test/');   /* a real origin: localStorage works */
  const res = await page.evaluate(async ({ code, nowIso, staleIso }) => {
    const out = {};
    window.__GC_AUTH__ = { email: () => 'tester@grayco-cs.com' };
    let srv = { appt_confirmations: nowIso, supplier_po_drafts: nowIso, proposal_maker: nowIso }, settings = { appt_confirmations: true, supplier_po_drafts: true, proposal_maker: true };
    const posts = [];
    window.fetch = async (url, o) => {
      if (o && o.method === 'POST') { posts.push(JSON.parse(o.body)); return new Response('{"ok":true}', { status: 200 }); }
      return new Response(JSON.stringify({ ok: true, settings, row: settings, held: {}, log: [], admin: false, srv }), { status: 200 });
    };
    const s = document.createElement('script'); s.textContent = code; document.body.appendChild(s);
    await window._gcAutomations.load();
    out.owns = window._gcSrvOwns('appt_confirmations');
    out.gateAppt = window._gcAutoGate('appt_confirmations');
    out.gatePo = window._gcAutoGate('supplier_po_drafts');
    out.gateProp = window._gcAutoGate('proposal_maker');   /* the page still makes template proposals itself */
    out.gateThanks = window._gcAutoGate('thank_you_queue'); /* not deferred (OFF here) → false + held */
    srv = { appt_confirmations: staleIso }; await window._gcAutomations.load();
    out.gateApptStale = window._gcAutoGate('appt_confirmations');
    settings = { appt_confirmations: false }; srv = { appt_confirmations: nowIso }; await window._gcAutomations.load();
    out.gateApptOff = window._gcAutoGate('appt_confirmations');
    out.timers = typeof window._gcSrvOwns === 'function';
    /* round 2: the applier */
    let invs = [ { id: 'S1b', type: 'sub', amt: 800, status: 'approved' } ];
    window._crm = { invoices: invs, expenses: [] };
    window._setInvoices = f => { invs = f(invs); window._crm.invoices = invs; };
    settings = { appt_confirmations: true }; srv = {};
    const applyList = [ { id: 'apply_a', op: 'archive_invoice', status: 'approved', data: { invoiceId: 'S1b', why: 'duplicate' } },
                        { id: 'apply_b', op: 'create_invoice', status: 'approved', data: { invoice: { id: 'INV_AUTO_P1_50', pid: 'P1', type: 'client', amt: 5000, status: 'draft' } } } ];
    const realFetch = window.fetch;
    window.fetch = async (url, o) => {
      if (o && o.method === 'POST') { const b = JSON.parse(o.body); posts.push(b); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }
      return new Response(JSON.stringify({ ok: true, settings, row: settings, held: {}, log: [], admin: false, srv, apply: applyList }), { status: 200 });
    };
    await window._gcAutomations.load();
    await new Promise(r => setTimeout(r, 300));
    out.archived = invs.find(x => x.id === 'S1b');
    out.created = invs.filter(x => x.id === 'INV_AUTO_P1_50').length;
    out.claims = posts.filter(p => p.op === 'apply_claim').length;
    out.dones = posts.filter(p => p.op === 'apply_done' && p.result && p.result.ok).length;
    await window._gcAutomations.load(); await new Promise(r => setTimeout(r, 300));
    out.created2 = invs.filter(x => x.id === 'INV_AUTO_P1_50').length;
    window._crm.expenses = [ { id: 'X1', amt: 45.5, pid: 'P2' } ];
    window._gcApplySync = (k, v) => { if (k === 'expenses') window._crm.expenses = v; };
    localStorage.setItem('gc_expense_approvals', JSON.stringify([{ expId: 'X1', status: 'pending_pm' }]));
    applyList.length = 0; applyList.push({ id: 'apply_c', op: 'post_expense', status: 'approved', data: { expenseId: 'X1', how: 'auto (5-day, matched) — approved' } });
    await window._gcAutomations.load(); await new Promise(r => setTimeout(r, 300));
    out.posted = window._crm.expenses[0]._posted === true && JSON.parse(localStorage.getItem('gc_expense_approvals'))[0].status === 'auto_posted';
    out.ownsExp = (srv = { expense_autopost: nowIso }, settings = { expense_autopost: true }, await (async () => { await window._gcAutomations.load(); return window._gcAutoGate('expense_autopost'); })());
    out.ownsDraw = (srv = { progress_autodraw: nowIso }, settings = { progress_autodraw: true }, await (async () => { window.fetch = realFetch; await window._gcAutomations.load(); return window._gcAutoGate('progress_autodraw'); })());
    return out;
  }, { code: m[1], nowIso: new Date().toISOString(), staleIso: new Date(Date.now() - 3 * 3600e3).toISOString() });
  ok(res.owns === true, 'page: a fresh server run → _gcSrvOwns true');
  ok(res.gateAppt === false && res.gatePo === false, 'page: appointment / PO automations stand down while the server runs them');
  ok(res.gateProp === true, 'page: proposal gate stays open (template proposals still made on the page)');
  ok(res.gateApptStale === true, 'page: server run older than 2 h → the page takes over again');
  ok(res.gateApptOff === false, 'page: switch OFF stays OFF');
  ok(res.archived && res.archived.archived === true && res.archived.status === 'void' && res.archived.statusBeforeArchive === 'approved', 'page applier: duplicate archived (kept, voided), not deleted');
  ok(res.created === 1 && res.created2 === 1, 'page applier: draw invoice made once, even when handed out again');
  ok(res.claims >= 2 && res.dones >= 2, 'page applier: claims each change, then reports done');
  ok(res.posted === true, 'page applier: approved expense posted to the job and its list entry marked');
  ok(res.ownsExp === false, 'page: expense 5-day rules stand down while the server runs them');
  ok(res.ownsDraw === false, 'page: progress draws stand down while the server makes the draft cards');
} finally { await browser.close(); }
const estinOk = /srvProp\(e\)\) pm\.push\(e\)/.test(src) && /if \(srvPo\) poOn = false;/.test(src) && /!poOn && !srvPo && w\.po\.length/.test(src);
ok(estinOk, 'page: proposal maker skips own-PDF estimates and PO drafts stand down (no false "held")');
ok(!/patch SRVJOBS[^\n]*setInterval/.test(src), 'page: no new timers');
ok(src.includes("qty: (num(l._rawQty !== undefined ? l._rawQty : l.qty) > 0") && src.includes('enter qty</b>'), 'page PO drafts: a blank quantity stays blank ("enter qty")');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
