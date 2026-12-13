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
function ok(c, m){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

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
      { id: 'P1', name: 'Smith', status: 'active', autoPO: 'PO-100', address: '1 Main', pm: 'Pat PM', clientEmail: 'c1@example.test', clientPhone: '9015550101', jobType: 'Residential' },
      { id: 'P2', name: 'Jones', status: 'bidding', autoPO: 'PO-200', clientEmail: 'c2@example.test', jobType: 'Residential' },
      { id: 'P3', name: 'Paid job', status: 'complete', clientPhone: '9015550103', jobType: 'Residential' },
      { id: 'P4', name: 'STOP job', status: 'complete', clientPhone: '9015550104', jobType: 'Residential' },
      { id: 'P5', name: 'Mall', status: 'complete', clientPhone: '9015550105', jobType: 'Commercial TI' } ],
    users: [ { name: 'Pat PM', email: 'pat@grayco-cs.com', phone: '901-555-0199' } ], gc_deleted_projects: [] };
  const calls = { queue: [], sign: [], todo: [] };
  const C = {
    AQ_KEY: 'gc_approval_queue',
    crmData: async () => data,
    kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = JSON.parse(JSON.stringify(kv[k] == null ? null : kv[k])); }); return o; },
    kvListRead: async k => ({ list: kv[k] || [], at: 'x' }),
    kvListUpdate: async (k, fn) => { const m = fn(JSON.parse(JSON.stringify(kv[k] || []))); if (m && m.list) kv[k] = m.list; return { ok: true }; },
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
  return { kv, data, calls };
}
world.paused = false;

console.log('SRVJOBS — server jobs');
/* 1. defaults: everything OFF → nothing made, held recorded */
let W1 = world();
let r = await SJ.run();
ok(SJ.KEYS.every(k => r.jobs[k] && r.jobs[k].off), 'all four switches OFF by default → every job is off');
ok(W1.kv.gc_approval_queue.length === 0 && W1.kv.gc_supplier_pos.length === 0, 'OFF: no card, no PO');
ok(SJ.KEYS.every(k => W1.kv.gc_auto_held[k] && W1.kv.gc_auto_held[k].n >= 1), 'OFF: "held" recorded for each key');
ok(!W1.kv.gc_srvjobs.ran.supplier_po_drafts, 'OFF: no server-run marker (the page is not told to stand down)');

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
const poCard = W1.calls.queue.find(c => c.body.kind === 'supplier_po');
ok(poCard && /enter qty/.test(poCard.body.html) && /enter qty on 1 line/.test(poCard.body.title), 'PO card: "enter qty" shown and flagged in the title');
ok(poCard && !/\$|99/.test(poCard.body.html), 'PO card: no price in the supplier e-mail');
ok(W1.calls.queue.filter(c => c.body.kind === 'supplier_po').length === 1, 'PO card only for the supplier with a Vendors e-mail');
ok(W1.calls.todo.includes('estin_po_E1'), 'supplier without an e-mail → one office To-Do');
ok(W1.calls.sign.length === 1 && W1.calls.sign[0].refId === 'E2' && W1.calls.sign[0].docRef.endsWith('.pdf'), 'proposal: own-PDF estimate requested once; template estimate left for the page');
ok(W1.calls.sign[0].amount === null, 'proposal: no amount invented on the request');
const ty = W1.calls.queue.filter(c => c.body.kind === 'thank_you').map(c => c.body.projectId);
ok(ty.length === 1 && ty[0] === 'P3', 'thank-you: paid residential job queued; STOP-list cell and commercial job skipped');
ok(r.jobs.thank_you_queue.stop === 1, 'thank-you: STOP counted');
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
  await page.setContent('<!doctype html><html><body></body></html>');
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
    return out;
  }, { code: m[1], nowIso: new Date().toISOString(), staleIso: new Date(Date.now() - 3 * 3600e3).toISOString() });
  ok(res.owns === true, 'page: a fresh server run → _gcSrvOwns true');
  ok(res.gateAppt === false && res.gatePo === false, 'page: appointment / PO automations stand down while the server runs them');
  ok(res.gateProp === true, 'page: proposal gate stays open (template proposals still made on the page)');
  ok(res.gateApptStale === true, 'page: server run older than 2 h → the page takes over again');
  ok(res.gateApptOff === false, 'page: switch OFF stays OFF');
} finally { await browser.close(); }
const estinOk = /srvProp\(e\)\) pm\.push\(e\)/.test(src) && /if \(srvPo\) poOn = false;/.test(src) && /!poOn && !srvPo && w\.po\.length/.test(src);
ok(estinOk, 'page: proposal maker skips own-PDF estimates and PO drafts stand down (no false "held")');
ok(!/patch SRVJOBS[^\n]*setInterval/.test(src), 'page: no new timers');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
