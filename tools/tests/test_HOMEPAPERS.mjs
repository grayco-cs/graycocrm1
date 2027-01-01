// tools/tests/test_HOMEPAPERS.mjs — patch HOMEPAPERS (owner, pick 3): a homeowner's job skips the schedule of values and the insurance proof
// unless someone asks for them (a small "Add" stays). Commercial, GC, public and insurance jobs stay as they are; papers already made stay.
//   node tools/tests/test_HOMEPAPERS.mjs [shots dir] [prefix]     (all made up, nothing leaves the machine)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '', PRE = process.argv[3] || 'pick3_after';
let pass = 0, fail = 0;
function ok(c, m, x){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x === undefined ? '' : ' — ' + JSON.stringify(x))); } }
const GD = require(path.join(ROOT, 'netlify/functions/_lib/gcdocs.js'));
const KV = {}, mails = [], cards = {};
let clock = Date.parse('2026-12-14T15:00:00Z');
const copy = function(v){ return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); };
let DATA;
Object.assign(GD._D, {
  now: function(){ return clock; }, kvGet: async function(k){ return copy(KV[k]); }, kvCas: async function(k, f){ const r = f(copy(KV[k])); if (r !== undefined) KV[k] = copy(r); return r; },
  crm: async function(){ return DATA; }, queue: async function(o){ cards[o.id] = o; return { ok: true, item: o }; }, pmOf: function(){ return { name: 'Pat PM', email: 'pm@staff-example.com' }; },
  coiCfg: async function(){ return { saved: true, agentEmail: 'agent@insurer-example.com', agentName: 'Agent' }; },
  coiSend: async function(b){ mails.push(b); return { ok: true, request: { id: 'COI-TEST0' + mails.length } }; },
  w9: async function(){ return { ok: true, signed: true, ref: 'sb:crm-files/w9.pdf', name: 'W-9.pdf', day: '2026-12-14' }; },
  store: async function(){ return 'sb:crm-files/x.pdf'; }, signRefs: async function(r){ const o = {}; r.forEach(function(x){ o[x] = 'https://signed.example/' + x; }); return o; }, applyRec: async function(){}, jobMsg: async function(){ return true; }, pdf: function(){ return Buffer.from('x'); }
});
const cust = function(id, type, name, more){ return Object.assign({ id: id, type: type, name: name, address: '5 Oak Ln', city: 'Bartlett', state: 'TN', zip: '38133' }, more || {}); };
const job = function(id, name, c, more){ return Object.assign({ id: id, name: name, customerId: c.id, client: c.name || c.company, status: 'approved', contract: 1000, address: '5 Oak Ln', estSigned: { amount: 1000 } }, more || {}); };
const c1 = cust('c1', 'homeowner', 'Pat Home'), c2 = cust('c2', '', 'Lee Blank'), c3 = cust('c3', 'commercial', 'Sam Shop', { company: 'Shop Example LLC' }), c4 = cust('c4', 'gc', '', { company: 'Acme Example Builders' }),
  c5 = cust('c5', '', 'Sample County Schools'), c6 = cust('c6', 'homeowner', 'Ira Claim'), c7 = cust('c7', 'property_manager', 'Robin Manager'), c8 = cust('c8', 'homeowner', 'Old Paper');
DATA = { customers: [c1, c2, c3, c4, c5, c6, c7, c8],
  leads: [{ id: 'L1', name: 'Ira Claim', isInsurance: true, claimNumber: 'TEST-0001', projectId: 'INS3' }],
  projects: [job('OLD', 'Old paper bath', c8)],
  estimates: ['HOME1', 'HOME2', 'COM1', 'GC1', 'PUB1', 'INS1', 'INS2', 'INS3', 'PM1', 'TURN'].map(function(p){ return { id: 'E_' + p, pid: p, name: 'Estimate', status: 'accepted', lines: [{ cat: 'Work', charge: 1000 }], totalCharge: 1000 }; }), projectDocs: [], cos: [], invoices: [] };
const rec = function(id){ return GD.jobRec(id); }, mailOf = function(id){ return mails.filter(function(m){ return m.rec.pid === id; }).length; }, sovCard = function(id){ return !!cards['appr_gcdocs_sov_' + id]; };
(async function(){
  await GD.sweep();   /* the first sweep only remembers what was approved before */
  /* papers made before this change stay */
  await GD._D.kvCas(GD.KEY, function(v){ v.jobs.OLD = { at: '2026-12-01T00:00:00Z', kind: 'client', name: 'Old paper bath', coi: { state: 'received', reqId: 'COI-OLD001', receivedAt: '2026-12-02', files: [{ ref: 'sb:crm-files/old.pdf', name: 'COI.pdf' }] }, w9: { state: 'posted', ref: 'sb:crm-files/w9.pdf', at: '2026-12-01' }, sov: { state: 'draft', lines: [{ id: 'sov_1', desc: 'Work', value: 1000 }], total: 1000, contract: 1000, warn: [] }, log: [] }; return v; });
  const old0 = JSON.stringify(await rec('OLD'));
  DATA.projects.push(job('HOME1', 'Pat bath', c1), job('HOME2', 'Lee kitchen', c2), job('COM1', 'Shop front', c3, { type: 'Commercial Reno' }), job('GC1', 'Acme clinic', c4, { type: 'Commercial TI' }), job('PUB1', 'School roof', c5, { type: 'Commercial (Government / School)' }), job('INS1', 'Ira water', c6, { isInsurance: true }), job('INS2', 'Ira fire', c6, { claimNumber: 'TEST-0002' }), job('INS3', 'Ira lead claim', c6), job('PM1', 'Rental turn', c7), job('TURN', 'Pat later claim', c1));
  await GD.sweep(); await GD.sweep();
  for (const id of ['HOME1', 'HOME2']) { const r = await rec(id);
    ok(mailOf(id) === 0, id + ' (homeowner): no insurance request goes out', mailOf(id)); ok(!sovCard(id), id + ': no schedule of values card in Approvals'); ok(r.w9 && r.w9.state === 'posted', id + ': the W-9 is there as before', r.w9); }
  for (const id of ['COM1', 'GC1', 'PUB1']) ok(mailOf(id) === 1 && sovCard(id), id + ': stays as it was — one insurance request and a schedule of values draft', [mailOf(id), sovCard(id)]);
  /* owner 12/28: pay applications (and their schedule of values) are for commercial jobs only — never an insurance job, never a job without a commercial type */
  for (const id of ['INS1', 'INS2', 'INS3', 'PM1']) ok(mailOf(id) === 1 && !sovCard(id), id + ': one insurance request, no schedule of values', [mailOf(id), sovCard(id)]);
  ok(JSON.stringify(await rec('OLD')) === old0 && GD.portalFiles(await rec('OLD')).some(function(f){ return f.kind === 'coi'; }), 'papers already made on a homeowner job stay as they were');
  const st = await GD.state('HOME1'); ok(st.home === true && (await GD.state('GC1')).home === false, 'the job page is told it is a homeowner job', st.home);
  /* somebody asks: the small Add */
  let a = await GD.retry('HOME1', 'coi', 'Pat PM'); ok(a.ok && mailOf('HOME1') === 1 && (await rec('HOME1')).coi.state === 'requested', 'Add insurance proof: one request, to our agent');
  a = await GD.retry('HOME1', 'sov', 'Pat PM'); ok(!a.ok && !sovCard('HOME1'), 'a schedule of values asked for on a homeowner job: not made', a);
  await GD.sweep(); ok(mailOf('HOME1') === 1 && mailOf('HOME2') === 0, 'the next sweeps send nothing more');
  /* started by hand */
  DATA.projects.push(job('HAND', 'Pat deck', c1, { estSigned: null, status: 'estimating' })); a = await GD.trigger({ pid: 'HAND', force: true, by: 'Pat PM' });
  ok(a.started && mailOf('HAND') === 0 && !sovCard('HAND') && (await rec('HAND')).w9.state === 'posted', 'Start now on a homeowner job: the W-9 only');
  /* it turns out to be a claim */
  const t = DATA.projects.find(function(p){ return p.id === 'TURN'; }); ok(mailOf('TURN') === 0, 'before it is a claim: nothing');
  t.claimNumber = 'TEST-0003'; t.isInsurance = true; await GD.sweep(); await GD.sweep();
  ok(mailOf('TURN') === 1 && !sovCard('TURN'), 'the job becomes an insurance job later: the insurance request is made then, once; no schedule of values', [mailOf('TURN'), sovCard('TURN')]);
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { chromium } = require('playwright'), b = await chromium.launch(), S = {};
    for (const id of ['HOME2', 'GC1', 'HOME1']) S[id] = Object.assign({ ok: true, level: 'pm', canSign: false, canW9: false }, await GD.state(id));
    const lab = { HOME2: 'Homeowner job', GC1: 'General contractor job', HOME1: 'Homeowner job, both were asked for' };
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;padding:14px;background:#f8fafc;font-family:Arial">' + Object.keys(S).map(function(id){ return '<h3 style="font-size:14px;margin:14px 0 6px">' + lab[id] + '</h3><div data-gcdocs-pid="' + id + '"></div>'; }).join('') + '<script src="/gcdocs.js"></script>';
    for (const vp of [['computer', 1200, 520], ['phone', 390, 700]]) {
      const pg = await b.newPage({ viewport: { width: vp[1], height: vp[2] } }), calls = [];
      await pg.exposeFunction('__call', function(x){ calls.push(JSON.parse(x)); });
      await pg.addInitScript(function(st){ window.__GC_AUTH__ = { isAdmin: function(){ return true; }, session: function(){ return { access_token: 't' }; } }; window.fetch = async function(u, o){ window.__call(o.body); const b = JSON.parse(o.body); return { json: async function(){ return b.op === 'state' ? st[b.pid] : { ok: true, step: b.step }; } }; }; }, S);
      await pg.route('http://crm.test/**', function(rt){ return rt.fulfill(/gcdocs\.js$/.test(rt.request().url()) ? { contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'gcdocs.js'), 'utf8') } : { contentType: 'text/html', body: html }); });
      await pg.goto('http://crm.test/'); await pg.waitForSelector('[data-gcdocs-pid="GC1"] .gcgd .chip');
      const txt = await pg.evaluate(function(){ return document.querySelector('[data-gcdocs-pid="HOME2"]').innerText; });
      ok(!/SOV|not started|COI requested/.test(txt) && (await pg.locator('[data-gcdocs-pid="HOME2"] [data-gd="retry"]').count()) === 1, vp[0] + ': homeowner strip = the W-9 and one small Add', txt);
      ok(await pg.evaluate(function(){ return document.documentElement.scrollWidth <= innerWidth + 1; }), vp[0] + ': nothing runs off the side');
      await pg.screenshot({ path: path.join(SHOTS, PRE + '_' + vp[0] + '.png'), fullPage: true });
      const n = pg.locator('[data-gcdocs-pid="HOME2"] [data-gd="retry"][data-step="coi"]'); if (await n.count()) { await n.first().click(); await pg.waitForTimeout(200); }
      ok(calls.some(function(c){ return c.op === 'retry' && c.step === 'coi' && c.pid === 'HOME2'; }), vp[0] + ': one tap on Add asks for that paper only');
      await pg.close();
    }
    await b.close();
  }
  console.log('\nHOMEPAPERS: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function(e){ console.error(e); process.exit(1); });
