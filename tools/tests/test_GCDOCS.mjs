// tools/tests/test_GCDOCS.mjs — patch GCDOCS: GC paperwork when a job is approved / a proposal is signed (all mocked: no network, no live data).
//   node tools/tests/test_GCDOCS.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const SHOTS = process.env.GCDOCS_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/gcdocs') /* was an old session folder */;
let pass = 0, fail = 0;
function ok(c, m){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const GD = require(path.join(ROOT, 'netlify/functions/_lib/gcdocs.js'));
const Q = require(path.join(ROOT, 'netlify/functions/_lib/coireq.js'));
const TIN = '987654321', AGENT = 'agent@insurer-example.com';
const HEX = function(n){ return String(n).repeat(64).slice(0, 64); };

/* ── stores + mocks ── */
const KV = {}, QKV = {};
const cas = function(store){ return async function(k, f){ const r = f(store[k] === undefined ? undefined : JSON.parse(JSON.stringify(store[k]))); if (r !== undefined) store[k] = JSON.parse(JSON.stringify(r)); return r; }; };
const sent = [], cards = {}, applied = [], msgs = [];
let clock = Date.parse('2026-12-14T15:00:00Z');
Q._D.now = function(){ return clock; }; Q._D.kvGet = async function(k){ return QKV[k]; }; Q._D.kvPut = async function(k, v){ QKV[k] = v; }; Q._D.kvCas = cas(QKV);
Q._D.shell = async function(h){ return h; };
Q._D.send = async function(payload){ sent.push(payload); return { ok: true, id: 're_' + sent.length }; };
let W9 = { ok: true, signed: true, ref: 'sb:crm-files/' + HEX('a') + '.pdf', name: 'Company - W-9 - GrayCo - 2026-12-14.pdf', day: '2026-12-14', base: { info: { tin: TIN } } };
let DATA = null;
Object.assign(GD._D, {
  now: function(){ return clock; }, kvGet: async function(k){ return KV[k]; }, kvCas: cas(KV), crm: async function(){ return DATA; },
  queue: async function(o){ if (!cards[o.id]) cards[o.id] = o; return true; }, pmOf: function(){ return { name: 'Pat PM', email: 'pm@grayco-cs.com' }; },
  w9: async function(){ return JSON.parse(JSON.stringify(W9)); }, store: async function(buf, name){ return 'sb:crm-files/' + HEX('b') + '.pdf'; },
  signRefs: async function(refs){ const o = {}; refs.forEach(function(r){ o[r] = 'https://signed.example/' + encodeURIComponent(r); }); return o; },
  applyRec: async function(item){ applied.push(item); return { ok: true }; }, jobMsg: async function(m){ msgs.push(m); return true; }
});
const setAgent = function(on){ if (on) QKV.gc_insurance_cfg = { agentEmail: AGENT, agentName: 'Ann Agent' }; else delete QKV.gc_insurance_cfg; };

function est(id, pid, status, lines, total){ return { id: id, pid: pid, name: 'Est ' + id, num: id, status: status, lines: lines, totalCharge: total, savedAt: '2026-12-10' }; }
DATA = {
  customers: [
    { id: 'c1', type: 'gc', company: 'Acme Builders', legalName: 'Acme Builders, LLC', address: '100 Main St', city: 'Memphis', state: 'TN', zip: '38103', email: 'pm@acme-example.com' },
    { id: 'c2', type: 'homeowner', name: 'Pat Home', address: '5 Oak Ln', city: 'Bartlett', state: 'TN', zip: '38133', email: 'pat@home-example.com' },
    { id: 'c3', type: 'gc', company: 'Beta GC Inc', address: '9 Pine Rd', city: 'Memphis', state: 'TN', zip: '38117' },
    { id: 'c4', type: 'gc', company: 'NoAddr GC' }
  ],
  projects: [
    { id: 'OLD', name: 'Old GC job', customerId: 'c1', client: 'Acme Builders', status: 'approved', contract: 1000 },
    { id: 'P1', name: 'Acme Clinic', type: 'Commercial TI', customerId: 'c1', client: 'Acme Builders', status: 'estimating', contract: 3500.5, address: '1 Clinic Way', autoPO: 'S101' },
    { id: 'P2', name: 'Home not signed', customerId: 'c2', client: 'Pat Home', status: 'approved' },
    { id: 'P3', name: 'Home signed', customerId: 'c2', client: 'Pat Home', status: 'estimating', contract: 2000 },
    { id: 'P4', name: 'Beta Tower', type: 'Commercial TI', customerId: 'c3', client: 'Beta GC Inc', status: 'estimating', contract: 500 },
    { id: 'P5', name: 'Home pay on completion', customerId: 'c2', client: 'Pat Home', status: 'estimating', contract: 8000, payOnCompletion: true, drawPlan: { key: 'oncomp' } },
    { id: 'P6', name: 'Beta pay on completion', type: 'Commercial TI', customerId: 'c3', client: 'Beta GC Inc', status: 'estimating', contract: 4200, payOnCompletion: true, drawPlan: { key: 'oncomp' } },
    { id: 'P7', name: 'Acme both', type: 'Commercial TI', customerId: 'c1', client: 'Acme Builders', status: 'estimating', contract: 300 },
    { id: 'P8', name: 'Acme no agent', type: 'Commercial TI', customerId: 'c1', client: 'Acme Builders', status: 'estimating', contract: 100 },
    { id: 'P9', name: 'Acme mismatch', type: 'Commercial TI', customerId: 'c1', client: 'Acme Builders', status: 'estimating', contract: 1000 },
    { id: 'P10', name: 'No address GC', customerId: 'c4', client: 'NoAddr GC', status: 'estimating', contract: 100 }
  ],
  estimates: [
    est('E1', 'P1', 'sent', [{ cat: 'Demolition', charge: 1000 }, { cat: 'Framing', charge: 2000.25 }, { cat: 'Framing', charge: 500.25 }], 3500.5),
    est('E3', 'P3', 'draft', [{ cat: 'Paint', charge: 2000 }], 2000),
    est('E4', 'P4', 'sent', [{ cat: 'Drywall', charge: 500 }], 500),
    est('E5', 'P5', 'draft', [{ cat: 'Roof', charge: 8000 }], 8000),
    est('E6', 'P6', 'sent', [{ cat: 'Roof', charge: 4000 }, { cat: 'Gutters', charge: 200 }], 4200),
    est('E7', 'P7', 'sent', [{ cat: 'Work', charge: 300 }], 300),
    est('E9', 'P9', 'sent', [{ cat: 'Work', charge: 900 }], 1000)
  ],
  projectDocs: [{ id: 'D4', pid: 'P4', name: 'Beta Subcontract Agreement.pdf', text: 'Subcontractor shall name Contractor as an additional insured on its CGL policy and provide a waiver of subrogation in favor of Contractor.' }],
  cos: [{ id: 'CO5', pid: 'P5', status: 'approved', signedAt: '2026-12-02T15:00:00Z', amount: 500 }],
  invoices: [{ id: 'I5', pid: 'P5', type: 'client', status: 'paid', amt: 1000 }]
};
const P = function(id){ return DATA.projects.find(function(x){ return x.id === id; }); };
const E = function(id){ return DATA.estimates.find(function(x){ return x.id === id; }); };
const cardsLike = function(re){ return Object.keys(cards).filter(function(k){ return re.test(k); }); };

(async function(){
  console.log('GCDOCS — GC paperwork');
  setAgent(true);
  /* 1. first sweep = baseline: jobs already approved send nothing */
  let r = await GD.sweep();
  ok(r.baseline === true && r.baselined === 1 && sent.length === 0, 'first sweep only records the already-approved GC job (no e-mail)');

  /* 2. GC job → Approved fires once */
  P('P1').status = 'approved';
  r = await GD.sweep();
  ok(r.started === 1 && sent.length === 1, 'GC job → Approved: started once, one insurer e-mail');
  r = await GD.sweep(); const r2 = await GD.trigger({ pid: 'P1', why: 'gc_approved' });
  P('P1').updatedAt = 'resaved'; const r3 = await GD.sweep();
  ok(sent.length === 1 && r2.already === true && r3.started === 0, 're-save / second sweep / second trigger: no duplicate');
  ok(!(await GD.jobRec('OLD')).at, 'the baselined old job was never started by itself');

  /* 3. non-GC customer, nothing signed → nothing */
  const p2 = GD.qualify(DATA, P('P2'));
  ok(!p2.ok && !(await GD.jobRec('P2')).at, 'homeowner job approved with no signed proposal → nothing');

  /* 4. the insurer e-mail */
  const m = sent[0], all = [].concat(m.to, m.cc || [], m.bcc || []);
  ok(m.to.length === 1 && m.to[0] === AGENT, 'goes to our insurance agent only');
  ok(!all.some(function(a){ return /acme-example|home-example/.test(a); }), 'never to the customer');
  ok(/\[COI-[A-Z0-9]{6}\]/.test(m.subject), 'subject carries the COI tag');
  ok(m.text.indexOf('Certificate holder: Acme Builders, LLC') >= 0 && m.text.indexOf('Holder address: 100 Main St, Memphis, TN 38103') >= 0, 'certificate holder = customer legal name + address');
  ok(m.text.indexOf('Acme Clinic') >= 0 && m.text.indexOf('Job #S101') >= 0, 'names the project');
  ok(!/Additional insured|Waiver of subrogation|non-contributory/i.test(m.text), 'no extra wording when the contract says nothing');
  P('P4').status = 'approved'; await GD.sweep();
  const m4 = sent[sent.length - 1];
  ok(/Additional insured: Beta GC Inc/.test(m4.text) && /Waiver of subrogation/.test(m4.text) && !/Primary and non-contributory/.test(m4.text), 'wording only what the contract says (AI + waiver, not PNC)');
  ok(/from Beta Subcontract Agreement\.pdf/.test(m4.text), 'says where the wording came from');
  ok(msgs.some(function(x){ return x.pid === 'P1' && /COI requested/.test(x.text); }), 'logged in the job activity (job messages)');

  /* 5. missing agent → card, nothing sent */
  setAgent(false); const before = sent.length;
  P('P8').status = 'approved'; await GD.sweep();
  ok(sent.length === before && cardsLike(/^appr_gcdocs_agent_/).length === 1 && (await GD.jobRec('P8')).coi.state === 'need_agent', 'no agent e-mail → "Add your insurance agent’s e-mail" card, nothing sent');
  const cA = cards[cardsLike(/^appr_gcdocs_agent_/)[0]];
  ok(cA.pm === null && cA.kind === 'gcp_paper', 'the card goes to an admin (no PM step)');
  let fx = await GD.onApproved({ kind: 'gcp_paper', meta: cA.meta, approvals: [{ by: 'Owner' }] });
  ok(fx.ok === false && sent.length === before, 'approving before adding it: refused, still nothing sent');
  setAgent(true); fx = await GD.onApproved({ kind: 'gcp_paper', meta: cA.meta, approvals: [{ by: 'Owner' }] });
  ok(fx.ok && sent.length === before + 1 && sent[sent.length - 1].text.indexOf('Acme no agent') >= 0, 'after the agent is saved, approving sends the waiting request');
  P('P10').status = 'approved'; await GD.sweep();
  ok((await GD.jobRec('P10')).coi.state === 'need_holder' && cardsLike(/^appr_gcdocs_holder_P10/).length === 1, 'no holder address → card, nothing invented');

  /* 6. W-9: only that GC's portal + staff, tax ID never in a payload */
  const view1 = { docs: [] }, view2 = { docs: [] };
  await GD.portalInto(view1, P('P1')); await GD.portalInto(view2, P('P2'));
  ok(view1.docs.some(function(d){ return d.gcdocs === 'w9' && /signed\.example/.test(d.url); }), 'W-9 posted in P1’s portal at once');
  ok(view2.docs.length === 0, 'another customer’s portal does not get it');
  const g1 = await GD.gcDocs('P1'), g2 = await GD.gcDocs('P2'), st1 = await GD.state('P1');
  ok(g1.some(function(d){ return d.id === 'gcd_w9'; }) && !g2.length, 'GC link (#g=) lists it only for that job');
  const blob = JSON.stringify([view1, g1, st1, KV]);
  ok(blob.indexOf(TIN) < 0 && !/sb:crm-files/.test(JSON.stringify(g1)), 'tax ID never in any payload / ledger; GC list carries no file refs');
  W9 = { ok: true, signed: false, ref: W9.ref, name: W9.name, day: W9.day };
  P('P7').status = 'approved'; E('E7').status = 'accepted'; await GD.sweep();
  ok((await GD.jobRec('P7')).w9.state === 'need_signature' && cardsLike(/^appr_gcdocs_w9_/).length === 1 && !(await GD.gcDocs('P7')).some(function(d){ return d.id === 'gcd_w9'; }), 'no signature → card to an admin, not posted');
  W9.signed = true;

  /* 7. both conditions (GC approved + proposal signed) → one set */
  ok(sent.filter(function(x){ return x.text.indexOf('Acme both') >= 0; }).length === 1, 'GC approved + proposal signed → one COI request');
  /* 8. owner add: any customer's proposal signed → same paperwork (client) */
  E('E3').status = 'accepted'; await GD.sweep();
  const r3rec = await GD.jobRec('P3');
  ok(r3rec.at && r3rec.kind === 'client' && r3rec.w9.state === 'posted' && !sent.some(function(x){ return /Certificate holder: Pat Home/.test(x.text); }) && r3rec.sov.state === 'skipped', 'homeowner proposal accepted → the W-9 only (patch HOMEPAPERS)');
  await GD.retry('P3', 'coi', 'Pat PM');
  ok(sent.some(function(x){ return /Certificate holder: Pat Home/.test(x.text); }), 'asked for (＋ Add COI) → COI with the client as holder');
  const ps = await GD.trigger({ data: DATA, p: P('P2'), why: 'proposal_signed' });
  ok(ps.started && (await GD.jobRec('P2')).why === 'proposal_signed', 'portal signature (portal-sign hook) starts it at once');
  const ps2 = await GD.trigger({ data: DATA, p: P('P2'), why: 'proposal_signed' });
  ok(ps2.already, 'a second signature on the same job → no second set');

  /* 9. SOV */
  const s1 = (await GD.jobRec('P1')).sov;
  ok(s1.state === 'draft' && s1.lines.length === 2 && s1.lines[1].desc === 'Framing' && s1.lines[1].value === 2500.5, 'one line per scope section with its estimate total');
  ok(Math.round(s1.total * 100) === 350050 && s1.contract === 3500.5, 'SOV total = estimate total = contract');
  ok(s1.warn.length === 1 && /sent estimate/.test(s1.warn[0]), 'draft says it came from a sent (not approved) estimate');
  ok(!GD.portalFiles(await GD.jobRec('P1')).some(function(f){ return f.kind === 'sov'; }) && !(await GD.gcDocs('P1')).some(function(d){ return d.id === 'gcd_sov'; }), 'unapproved SOV not visible to the GC');
  ok(cards.appr_gcdocs_sov_P1 && cards.appr_gcdocs_sov_P1.kind === 'gcp_sov' && cards.appr_gcdocs_sov_P1.pm.name === 'Pat PM', 'SOV draft card for the job’s PM');
  let ap = await GD.onApproved({ kind: 'gcp_sov', jobId: 'P1', approvals: [{ by: 'Pat PM' }] });
  const rec1 = await GD.jobRec('P1');
  ok(ap.ok && rec1.sov.state === 'posted' && (await GD.gcDocs('P1')).some(function(d){ return d.id === 'gcd_sov'; }), 'approved → posted to the GC portal');
  const a1 = applied.find(function(x){ return x.jobId === 'P1'; });
  ok(a1 && a1.meta.apply.op === 'set_billing' && a1.meta.apply.data.sovOnly === true && a1.meta.apply.data.sov.reduce(function(t, l){ return t + Math.round(l.value * 100); }, 0) === 350050, 'handed to the pay-app flow as the job’s schedule of values (same total)');
  const s9 = (await GD.jobRec('P9')).sov;
  P('P9').status = 'approved'; await GD.sweep();
  const s9b = (await GD.jobRec('P9')).sov;
  ok(s9b.warn.some(function(w){ return /add up to \$900\.00 but the contract is \$1,000\.00/.test(w); }) && s9b.lines.length === 1, 'lines ≠ contract → ⚠, no plug line added');
  ap = await GD.onApproved({ kind: 'gcp_sov', jobId: 'P9', approvals: [{ by: 'Pat PM' }] });
  ok(!ap.ok && (await GD.jobRec('P9')).sov.state === 'draft', 'a ⚠ draft cannot be approved / published');
  await GD.sovEdit('P9', [{ desc: 'Work', value: 900 }, { desc: 'Cleanup', value: 100 }], 'Pat PM');
  ap = await GD.onApproved({ kind: 'gcp_sov', jobId: 'P9', approvals: [{ by: 'Pat PM' }] });
  ok(ap.ok, 'after a person corrects the lines, it approves');
  void s9;

  /* 10. the COI comes back → that portal */
  const req = QKV.gc_coi_requests.find(function(x){ return x.rec.pid === 'P1'; });
  await GD.onCoiReceived(Object.assign({}, req, { files: [{ ref: 'sb:crm-files/' + HEX('c') + '.pdf', name: 'COI Acme.pdf' }] }));
  ok((await GD.jobRec('P1')).coi.state === 'received' && (await GD.gcDocs('P1')).some(function(d){ return d.kind === 'coi'; }) && !(await GD.gcDocs('P4')).some(function(d){ return d.kind === 'coi'; }), 'returned COI → on the job, in that GC’s portal only');
  /* 11. 2-business-day reminder */
  clock = Date.parse('2026-12-17T16:00:00Z');   /* Mon 12/14 + 2 business days = Wed 12/16 */
  r = await GD.sweep();
  ok(cardsLike(/^appr_gcdocs_coilate_P4_/).length === 1 && cardsLike(/^appr_gcdocs_coilate_P1_/).length === 0, 'COI not back in 2 business days → card (not for the one that came back)');
  r = await GD.sweep();
  ok(cardsLike(/^appr_gcdocs_coilate_/).length === r.reminded + cardsLike(/^appr_gcdocs_coilate_/).length && !r.reminded, 'reminded once');

  /* 12. 💵 pay on completion */
  P('P5').status = 'approved'; E('E5').status = 'accepted'; P('P6').status = 'approved';
  await GD.sweep();
  const r5 = await GD.jobRec('P5'), r6 = await GD.jobRec('P6');
  ok(r5.sov.state === 'skipped' && !cards.appr_gcdocs_sov_P5, 'client paying on completion: SOV skipped (no card)');
  ok(r6.sov.lines.length === 1 && r6.sov.lines[0].value === 4200 && r6.sov.retainagePct === 0 && !r6.sov.warn.length, 'GC paying on completion: one-line SOV = contract, no retainage');
  const rr = await GD.retry('P5', 'sov', 'Pat PM');
  ok(!rr.ok && !((await GD.jobRec('P5')).sov.lines || []).length, 'a schedule of values asked for on a job that is not commercial: not made (owner 12/28)');
  ok(!cardsLike(/^appr_gcdocs_final_/).length, 'no final invoice before completion');
  P('P5').status = 'completed'; await GD.sweep(); await GD.sweep();
  const fc = cards.appr_gcdocs_final_P5;
  ok(fc && fc.kind === 'draw_draft' && fc.meta.apply.op === 'create_invoice' && fc.meta.apply.data.invoice.amt === 7500 && cardsLike(/^appr_gcdocs_final_/).length === 1, 'marked Complete → ONE final invoice draft card: 8,000 + CO 500 − invoiced 1,000 = 7,500');
  ok(fc.meta.apply.data.invoice.status === 'draft' && fc.to === '', 'the draft goes through the normal invoice approval (nothing sent from the card)');

  /* 13. data-entry mode: the insurer request still goes; a customer e-mail does not */
  {
    process.env.SUPABASE_SERVICE_KEY = 'test-dummy-key'; process.env.SUPABASE_URL = 'https://sb.example.test';
    const out = [];
    const fakeResp = function(body){ const b = JSON.stringify(body); return { ok: true, status: 200, headers: { get: function(){ return null; } }, json: async function(){ return JSON.parse(b); }, text: async function(){ return b; }, clone: function(){ return fakeResp(body); } }; };
    globalThis.fetch = async function(url, o){ const u = String(url);
      if (/gc_kv\?.*gc_automation_pause/.test(u)) return fakeResp([{ value: { on: true, at: '2026-12-14T00:00:00Z' } }]);
      if (/api\.resend\.com/.test(u)) { out.push(JSON.parse(o.body)); return fakeResp({ id: 'x' }); }
      return fakeResp([]); };
    const PZ = require(path.join(ROOT, 'netlify/functions/_lib/pause.js')); PZ.reset(); PZ.install();
    const CQ = require(path.join(ROOT, 'netlify/functions/_lib/custquiet.js'));
    const post = function(to){ return fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'GrayCo <office@grayco-cs.com>', to: [to], subject: 'x', text: 'x' }) }); };
    await CQ.run('insurer', function(){ return post(AGENT); });
    await post('pat@home-example.com');
    await CQ.run('insurer', function(){ return fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: [AGENT, 'pat@home-example.com'], subject: 'x' }) }); });
    ok(out.length === 1 && out[0].to[0] === AGENT, 'data-entry mode: COI request to our insurer goes; customer mail (or a customer added to it) is held');
  }

  /* 14. the page patch + strip */
  const tmp = path.join(SHOTS, 'idx_copy.html'); fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(tmp, execFileSync('git', ['-C', ROOT, 'show', 'origin/main:index.html'], { maxBuffer: 1 << 30 }));
  const o1 = execFileSync('python3', [path.join(ROOT, 'tools/patch_GCDOCS.py'), tmp]).toString().trim(), o2 = execFileSync('python3', [path.join(ROOT, 'tools/patch_GCDOCS.py'), tmp]).toString().trim();
  const ih = fs.readFileSync(tmp, 'utf8'); fs.unlinkSync(tmp);
  /* GCDOCS went live: origin/main already carries it, so the first run there says "already patched" too */
  const live0 = /"data-gcdocs-pid":j\.id/.test(execFileSync('git', ['-C', ROOT, 'show', 'origin/main:index.html'], { maxBuffer: 1 << 30 }).toString());
  ok((o1 === 'patched' || (live0 && o1 === 'already patched')) && o2 === 'already patched', 'patch_GCDOCS.py idempotent', [o1, o2, live0]);
  ok(ih.indexOf('"data-gcdocs-pid":j.id') > 0 && ih.indexOf('src="gcdocs.js"') > 0 && ih.indexOf("oncomp: '💵 Pay on completion") > 0 && ih.indexOf("sentence = 'Payment due in full upon completion'") > 0 && ih.indexOf("method: 'lump', retainage: { work: 0 }") > 0, 'job page slot, strip script, 💵 Pay on completion plan / proposal words / lump-sum billing are in the page');
  ok(/canOnComp\(\) \? '<div class="add" data-pt-oncomp-row/.test(ih) && /\['owner', 'admin', 'estimator', 'pm', 'apm'\]/.test(ih), 'the button is gated by role (PM / APM / estimator / admin)');

  /* screenshots (mocked strip) */
  try {
    const { chromium } = require('playwright');
    const b = await chromium.launch();
    const stP1 = await GD.state('P1'), stP9 = await GD.state('P9');
    stP9.rec.sov.state = 'draft'; stP9.rec.sov.warn = ['The lines add up to $900.00 but the contract is $1,000.00 (difference $100.00). Fix the lines — nothing is added to make it match.']; stP9.rec.sov.lines = [{ desc: 'Work', value: 900, warn: '' }];
    const page = function(){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;background:#f8fafc;font-family:Inter,Arial,sans-serif}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px;margin-bottom:10px}.tiles div{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:10px;text-align:center;font-size:12px}h2{font-size:18px;margin:0 0 10px}</style></head><body><h2>Acme Clinic — S101</h2><div class="tiles"><div>CONTRACT<br><b>$3,500.50</b></div><div>SPENT<br><b>$0.00</b></div><div>PROFIT<br><b>$3,500.50</b></div></div><div data-gcdocs-pid="P1" style="display:none"></div><div data-gcdocs-pid="P9" style="display:none"></div><div style="border-bottom:2px solid #e5e7eb;padding:6px 0;color:#6b7280;font-size:13px">Overview · Schedule · Documents · Invoices</div></body></html>'; };
    const ST = { P1: Object.assign({ ok: true, level: 'admin', canSign: true, canW9: true }, stP1), P9: Object.assign({ ok: true, level: 'admin', canSign: true, canW9: true }, stP9) };
    for (const vp of [{ w: 1440, h: 900, n: 'desktop' }, { w: 390, h: 844, n: 'phone' }]) {
      const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2 });
      const pg = await ctx.newPage();
      await pg.addInitScript(function(st){ window._gcPayApps = { show: function(){ return true; } }; window.__GC_AUTH__ = { isAdmin: function(){ return true; }, session: function(){ return { access_token: 't' }; } };
        window.fetch = async function(u, o){ const b = JSON.parse(o.body); return { json: async function(){ return st[b.pid] || { ok: true }; } }; }; }, ST);
      const html = page().replace('</body>', '<script src="/gcdocs.js"></script></body>');
      await pg.route('http://crm.test/**', function(rt){ const u = rt.request().url(); return rt.fulfill(/gcdocs\.js$/.test(u) ? { contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'gcdocs.js'), 'utf8') } : { contentType: 'text/html', body: html }); });
      await pg.goto('http://crm.test/');
      await pg.waitForSelector('[data-gcdocs-pid="P1"] .gcgd .chip');
      await pg.click('[data-gcdocs-pid="P1"] [data-k="sov"]'); await pg.click('[data-gcdocs-pid="P9"] [data-k="sov"]');
      await pg.waitForTimeout(300);
      const over = await pg.evaluate(function(){ return document.documentElement.scrollWidth > window.innerWidth + 1; });
      ok(!over, vp.n + ': no sideways scroll');
      await pg.screenshot({ path: path.join(SHOTS, 'gcdocs_strip_' + vp.n + '.png'), fullPage: true });
      await pg.click('[data-gcdocs-pid="P1"] [data-k="coi"]'); await pg.waitForTimeout(200);
      await pg.screenshot({ path: path.join(SHOTS, 'gcdocs_coi_' + vp.n + '.png'), fullPage: true });
      await ctx.close();
    }
    await b.close();
    ok(fs.existsSync(path.join(SHOTS, 'gcdocs_strip_phone.png')), 'screenshots written');
  } catch (e) { ok(false, 'screenshots: ' + (e && e.message)); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function(e){ console.error(e); process.exit(1); });
