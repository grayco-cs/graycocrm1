// test_ESTGROUP.mjs <build-dir> [shots-dir] — patch ESTGROUP (owner 12/2): "if plan builder and manual estimate is made
// make one entry for the job but be able to click both estimates to then choose what we use in portal send off etc".
// Offline harness, made-up people / jobs / prices; nothing leaves this computer.
//   1. a job with a 📐 PlanBuilder estimate and a ✍️ manual one is ONE entry with both versions (total, date, author,
//      status) — on the 📐 Estimates list, the builder's Saved Estimates, PlanBuilder's estimates panel, the job's tab;
//   2. each version opens in its own editor (PlanBuilder's Estimate view / the Estimate Builder);
//   3. the default is the one already sent (auto), not the newest edit;
//   4. ⭐ Use this one changes what the portal, 📄 Generate Proposal, 📝 Word Doc, 📤 Send and the header bid use;
//      the unsigned one in the portal is replaced (archived), a signed one stays and the new one is added beside it;
//   5. the pick is permanent: a later edit of another version, another computer, a reload — still the pick;
//   6. ⚖ Compare: totals and per-trade differences; 7. nothing is deleted, no price / labor changed; roles; no page errors.
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2], shots = process.argv[3] || '';
if (!build) { console.error('usage: node test_ESTGROUP.mjs <dir with index.html> [shots dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const L = (id, desc, cost, qty, type, cat, pb) => Object.assign({ id, desc, cost, qty, type, cat, mult: 'type' }, pb ? { pb: { planId: 'PL1', key: id } } : {});
const EM1 = { id: 'EM1', name: 'Demo Kitchen — by hand', num: 'K-100', gc: 'Demo Client A', client: 'Demo Client A', estimator: 'Demo Estimator', date: '2026-11-20', status: 'Sent', pid: 'P1', jobId: 'P1',
  sentPdf: { ref: 'sb:crm-files/demo1.pdf', version: 1, sentAt: ago(4), via: 'crm-email' }, sentDate: ago(4).slice(0, 10), portalShare: true, createdAt: ago(8), savedAt: ago(5), updatedAt: ago(5), _isDraft: false, source: 'estimate_builder',
  lines: [L('m1', 'Cabinet install labor', 75, 20, 'labor', 'Cabinets'), L('m2', 'RTA cabinets material', 150, 20, 'material', 'Cabinets'), L('m3', 'Dumpster 20 yards', 550, 1, 'sub', 'Demolition')],
  scope: { text: 'Kitchen by hand', inc: '', exc: '', notes: '' }, jobMult: 'mat', totalCost: 5050, totalCharge: 9000 };
const EP1 = { id: 'est_pb_PL1', name: 'From PlanBuilder: Demo kitchen plan', num: 'K-200', gc: '', estimator: 'Demo PM', date: '2026-11-28', status: 'Draft', pid: 'P1', jobId: 'P1', source: 'planbuilder', fromPlan: 'PL1', pbPlanName: 'Demo kitchen plan',
  createdAt: ago(3), savedAt: ago(1), updatedAt: ago(1), _isDraft: false, pbRev: 2,
  lines: [L('p1', 'LVP plank natural oak', 3.1, 400, 'material', 'Flooring', 1), L('p2', 'LVP install labor', 1.5, 400, 'labor', 'Flooring', 1), L('p3', 'Interior paint material', 0.22, 900, 'material', 'Paint', 1), L('p4', 'RTA cabinets material', 150, 18, 'material', 'Cabinets', 1)],
  scope: { text: '', inc: '', exc: '', notes: '' }, jobMult: 'mat', totalCost: 5000, totalCharge: 7000 };
const E2 = { id: 'E2', name: 'Demo Roof — by hand', num: 'R-1', gc: 'Demo Client B', estimator: 'Demo Estimator', date: '2026-11-18', status: 'Draft', pid: 'P2', jobId: 'P2', savedAt: ago(6), updatedAt: ago(6), _isDraft: false,
  lines: [L('n1', 'Roof labor', 65, 30, 'labor', 'Roofing')], scope: {}, jobMult: 'mat', totalCost: 1950, totalCharge: 2600 };
/* no job: the same client + street → one entry; E3 is signed (stays in the portal) */
const E3 = { id: 'E3', name: 'Demo porch — option A', num: '', gc: 'Demo Walk-in', client: 'Demo Walk-in', address: '77 Demo Lane, Memphis, TN', estimator: 'Demo Estimator', date: '2026-11-10', status: 'Signed', signedAt: ago(9), portalShare: true,
  savedAt: ago(9), updatedAt: ago(9), _isDraft: false, lines: [L('o1', 'Porch framing labor', 60, 10, 'labor', 'Framing')], scope: {}, jobMult: 'mat', totalCost: 600, totalCharge: 800 };
const E4 = { id: 'E4', name: 'Demo porch — option B', num: '', gc: 'Demo Walk-in', client: 'Demo Walk-in', address: '77 Demo Lane', estimator: 'Demo Estimator', date: '2026-11-12', status: 'Draft',
  savedAt: ago(2), updatedAt: ago(2), _isDraft: false, lines: [L('q1', 'Porch framing labor', 60, 14, 'labor', 'Framing'), L('q2', 'Porch decking material', 4, 120, 'material', 'Decking')], scope: {}, jobMult: 'mat', totalCost: 1320, totalCharge: 1900 };
const ESTS = [EM1, EP1, E2, E3, E4];
const RATES = [{ id: 'r1', desc: 'LVP plank natural oak', cost: 3.1, unit: 'per SF', cat: 'Flooring', type: 'material' }, { id: 'r2', desc: 'LVP install labor', cost: 1.5, unit: 'per SF', cat: 'Flooring', type: 'labor' }];

function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Field Tech', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', autoPO: 'D101', name: 'Demo Kitchen Remodel', client: 'Demo Client A', clientEmail: 'demo.client.a@example.com', clientPhone: '901-555-0101', address: '1 Demo St', type: 'Residential Reno', pm: 'Wesley Johnson', status: 'bidding', contract: 0, createdAt: ago(20), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-1002', autoPO: 'D102', name: 'Demo Roof Job', client: 'Demo Client B', address: '2 Demo St', type: 'Roofing', pm: 'Wesley Johnson', status: 'active', contract: 42000, createdAt: ago(30), updatedAt: ago(2) }]);
  H.cset('leads', []);
  H.cset('__est__gc_rates_v3', JSON.stringify(RATES));
  H.cset('__est__gc_ests_v2', JSON.stringify(ESTS));
  H.cset('estimates', ESTS.map(e => Object.assign({ source: 'estimate_builder' }, e)));
  H.cset('gc_portal_gate', [{ id: '_meta', since: '2026-10-24T00:00:00Z', gf: {} }].concat(ESTS.map(e => ({ id: 'e:' + e.id, pid: e.pid || '', st: 'approved' }))));
}
async function boot(who, acct){
  const A = await H.computer(who, { build, viewport: { width: 1440, height: 900 } });
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 2 && (window._crm.estimates || []).length >= 5 && window._gcESTGROUP && window._gcJobBid && window._gcJobBid.__eg), null, 90000);
  await sleep(4000);
  ok(signed, who + ': signed in');
  return A;
}
const tidy = A => A.ev(() => { document.querySelectorAll('button').forEach(b => { const t = (b.textContent || '').trim(); if (/^(✓ ?Got it|Later)$/.test(t)) b.click(); }); });
const chosen = (A, key) => A.ev(k => { const c = window._gcESTGROUP.chosen(k); return c && { id: c.id, auto: c.auto, why: c.why }; }, key);
const ests = () => (H.cget('estimates') || []);
const cloudEst = id => ests().find(e => e && e.id === id);
const linesSig = e => JSON.stringify((e && e.lines || []).map(l => [l.desc, +l.cost, +l.qty, l.type]));

world();
console.log('== one entry per job, ⭐ the one used (admin)');
const A = await boot('admin', 'u-wesley');
const P = () => A.page();
try {
  // ── grouping
  const g = await A.ev(() => window._gcESTGROUP.groups().map(x => ({ key: x.key, v: x.versions.map(v => v.id + ':' + v.kind) })));
  const g1 = g.find(x => x.key === 'p:P1'), gC = g.find(x => /^c:demo walk in\|77 demo/.test(x.key));
  ok(g1 && g1.v.length === 2 && g1.v[0] === 'est_pb_PL1:plan' && g1.v[1] === 'EM1:manual', 'the job with a 📐 PlanBuilder and a ✍️ manual estimate is one group (both versions)', g1);
  ok(gC && gC.v.length === 2, 'no job: the same client + street address are one group too', gC || g.map(x => x.key));
  ok(g.filter(x => x.key === 'p:P2').length === 1 && g.find(x => x.key === 'p:P2').v.length === 1, 'a job with one estimate stays one estimate');
  // ── 3. default: the one already sent (auto), not the newest edit
  let c = await chosen(A, 'p:P1');
  ok(c && c.id === 'EM1' && c.auto && /sent|portal/.test(c.why), 'default: the one already sent / in the portal (EM1), flagged auto — not the newer PlanBuilder edit', c);
  c = await chosen(A, gC.key);
  ok(c && c.id === 'E3' && c.auto && c.why === 'signed', 'default with a signed one: the signed one (auto)', c);

  // ── 1a. the 📐 Estimates list (patch EST3)
  await A.ev(() => window._setView('estbuilder'));
  await H.waitFor(A, () => !!document.querySelector('#gc-est3-rows .gc-est3-g .gc-eg[data-eg-key="p:P1"]'), null, 30000);
  const l1 = await A.ev(() => {
    const g = document.querySelector('#gc-est3-rows .gc-eg[data-eg-key="p:P1"]');
    const vs = [...g.querySelectorAll('.gc-eg-v')].map(v => v.innerText.replace(/\s+/g, ' '));
    return { vs, head: g.querySelector('.gc-eg-hd').innerText, groups: document.querySelectorAll('#gc-est3-rows .gc-est3-g').length, p2: !!document.querySelector('#gc-est3-rows .gc-eg[data-eg-key="p:P2"]'), stars: g.querySelectorAll('[data-eg-pick]').length, using: g.querySelectorAll('.gc-eg-v.on').length };
  });
  ok(l1.vs.length === 2 && /📐 PlanBuilder estimate/.test(l1.vs[0]) && /✍️ Manual estimate/.test(l1.vs[1]), '📐 Estimates list: the job\'s entry has both versions (📐 PlanBuilder, ✍️ manual)', l1.vs);
  ok(/\$7,000\.00/.test(l1.vs[0]) && /Demo PM/.test(l1.vs[0]) && /Draft/.test(l1.vs[0]) && /\$9,000\.00/.test(l1.vs[1]) && /Demo Estimator/.test(l1.vs[1]) && /Sent/.test(l1.vs[1]) && /20\d\d/.test(l1.vs[0]), 'each version shows its total, date, author and status', l1.vs);
  ok(l1.using === 1 && l1.stars >= 1 && /auto/.test(l1.vs[1]) && /Using/.test(l1.head), 'one is "⭐ Using" (auto); the other offers "⭐ Use this one"', l1);
  ok(!l1.p2, 'a job with one estimate has no entry box (nothing to choose)');
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await tidy(A); await A.ev(() => { const g = document.querySelector('#gc-est3-rows .gc-eg[data-eg-key="p:P1"]'); g.closest('.gc-est3-g').scrollIntoView({ block: 'center' }); }); await sleep(500);
    await P().screenshot({ path: shots + '/estgroup_1440_estimates_list.png' });
  }

  // ── 2. each version opens in its own editor
  await A.ev(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await A.ev(() => document.querySelector('#gc-est3-rows .gc-eg[data-eg-key="p:P1"] [data-eg-open="est_pb_PL1"]').click());
  await sleep(300);
  const op1 = await A.ev(() => window.__opened.slice());
  ok(op1.length === 1 && /\/planbuilder\/\?plan=PL1/.test(op1[0]) && /view=estimate/.test(op1[0]) && /job=P1/.test(op1[0]), 'the 📐 version opens in PlanBuilder\'s Estimate view (its plan, its job)', op1);
  await A.ev(() => document.querySelector('#gc-est3-rows .gc-eg[data-eg-key="p:P1"] [data-eg-open="EM1"]').click());
  const op2 = await H.waitFor(A, () => { try { return openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === 'EM1' && document.getElementById('ej-name').value === 'Demo Kitchen — by hand' ? 'EM1' : ''; } catch (e) { return ''; } }, null, 20000);
  ok(op2 === 'EM1', 'the ✍️ version opens in the Estimate Builder (its own lines)', op2);

  // ── 1b. the builder's Saved Estimates + PlanBuilder's estimates panel (patch PBMANUAL)
  await A.ev(() => window._gcPBMANUAL.openBuilder({ pid: 'P1', kind: 'job', jobName: 'Demo Kitchen Remodel', client: 'Demo Client A', planId: 'PL1', planName: 'Demo kitchen plan', embedded: false }));
  await H.waitFor(A, () => !!document.querySelector('#saved-list [data-eg-entry="p:P1"] .gc-eg') && !!document.querySelector('#gc-pbm-job .gc-eg[data-eg-key="p:P1"]'), null, 30000);
  const sv = await A.ev(() => {
    const ent = document.querySelector('#saved-list [data-eg-entry="p:P1"]');
    const rowsIn = [...ent.querySelectorAll('details .mr')].map(r => (/loadEst\('([^']+)'\)/.exec(r.getAttribute('onclick')) || [])[1]).sort();
    const top = [...document.querySelectorAll('#saved-list .mr')].filter(r => !r.closest('[data-eg-entry]')).map(r => (/loadEst\('([^']+)'\)/.exec(r.getAttribute('onclick')) || [])[1]);
    const pbm = document.querySelector('#gc-pbm-job .gc-eg[data-eg-key="p:P1"]');
    return { entries: document.querySelectorAll('#saved-list [data-eg-entry="p:P1"]').length, rowsIn, top, vers: ent.querySelectorAll('.gc-eg-v').length, pbm: pbm ? pbm.querySelectorAll('.gc-eg-v').length : 0, pbmLink: !!document.querySelector('#gc-pbm-job [data-pbm-new]') };
  });
  ok(sv.entries === 1 && sv.vers === 2 && sv.rowsIn.indexOf('est_pb_PL1') >= 0 && sv.top.indexOf('est_pb_PL1') < 0, 'Saved Estimates: ONE entry for the job, both versions; its saved rows (details, versions, delete) inside it', sv);
  ok(sv.top.indexOf('E2') >= 0 && sv.top.indexOf('EM1') < 0, 'other jobs\' estimates are listed as before', sv.top);
  ok(sv.pbm === 2 && sv.pbmLink, 'PlanBuilder\'s estimates panel: the job\'s one entry on top (🔗 Link / + New still there)', sv);
  await A.ev(() => window._gcPBMANUAL.closeBuilder());

  // ── 1c. the job's 📝 Estimates tab
  const openJob = async pid => {
    await A.ev(pid => { try { sessionStorage.setItem('grayco_subtab', 'projestimates'); } catch (e) {} window._setView('projects'); window._navToJob(pid); }, pid);
    await sleep(1500);
    await A.ev(() => { const b = [...document.querySelectorAll('button,div')].find(x => x.offsetParent && /^📝 Estimates \(/.test((x.textContent || '').trim())); if (b) b.click(); });
    return H.waitFor(A, () => !!document.querySelector('.gc-eg-mount .gc-eg'), null, 20000);
  };
  ok(await openJob('P1'), 'the job\'s 📝 Estimates tab: the job\'s one entry on top');
  const jt = await A.ev(() => ({ v: document.querySelectorAll('.gc-eg-mount .gc-eg-v').length, cards: document.querySelectorAll('.gcep-slot[data-est]').length }));
  ok(jt.v === 2 && jt.cards === 2, 'both versions in it; each estimate\'s own card (send / PDF) still below', jt);
  if (shots) {
    await tidy(A); await A.ev(() => { const g = document.querySelector('.gc-eg-mount .gc-eg'); g.scrollIntoView({ block: 'center' }); }); await sleep(600);
    await P().screenshot({ path: shots + '/estgroup_1440_job_entry.png' });
  }

  // ── before the pick: Generate Proposal / bid / Word Doc use the auto one (EM1)
  /* the header button runs the proposal generator for the job (no estimate given): its data, as ESTPDF reads it */
  const genProp = () => A.ev(() => {
    const j = window._crm.projects.find(p => p.id === 'P1'), b = [...document.querySelectorAll('main button')].some(x => /📄 Generate Proposal/.test(x.textContent || ''));
    const E = window._gcProposal5.data(j); return E ? { btn: b, items: (E.lineItems || []).map(x => x.desc), amt: E.contractAmt } : { none: 'no data' };
  });
  let gp = await genProp();
  ok(gp.btn && gp.items && gp.items.some(d => /Cabinet install labor/.test(d)) && !gp.items.some(d => /LVP/.test(d)), '📄 Generate Proposal (job header) is made from the auto choice (EM1)', gp);
  const bid0 = await A.ev(() => window._gcJobBid(window._crm.projects.find(p => p.id === 'P1')));
  ok(bid0 && bid0.id === 'EM1' && bid0.num === 'K-100', 'the header\'s Bid / Estimate # is the auto choice (EM1, #K-100) — not the newest edit', bid0);

  // ── 4. ⭐ Use this one (the 📐 PlanBuilder estimate)
  const before = { EM1: linesSig(cloudEst('EM1')), EP1: linesSig(cloudEst('est_pb_PL1')) };
  await A.ev(() => document.querySelector('.gc-eg-mount [data-eg-pick="est_pb_PL1"]').click());
  await H.waitFor(A, () => /is used for the portal/.test((document.querySelector('.gc-eg-mount [data-eg-msg]') || {}).textContent || ''), null, 15000);
  c = await chosen(A, 'p:P1');
  ok(c && c.id === 'est_pb_PL1' && !c.auto, '⭐ Use this one: the PlanBuilder estimate is the job\'s choice (a person\'s pick, not auto)', c);
  const ui = await A.ev(() => ({ on: [...document.querySelectorAll('.gc-eg-mount .gc-eg-v.on')].map(v => v.getAttribute('data-eg-v')), msg: document.querySelector('.gc-eg-mount [data-eg-msg]').textContent, list: [...document.querySelectorAll('.gc-eg[data-eg-key="p:P1"] .gc-eg-v.on')].map(v => v.getAttribute('data-eg-v')) }));
  ok(ui.on.join() === 'est_pb_PL1' && ui.list.every(x => x === 'est_pb_PL1'), 'only one is chosen at a time (every entry on the screen shows it)', ui);
  ok(/replaces the unsigned one in the portal/.test(ui.msg), 'the person is told: it replaces the unsigned one in the portal (archived)', ui.msg);
  // portal flags on the records (synced)
  const synced = await H.waitFor(A, () => { const l = window._gcESTGROUP._test.all(); const a = l.find(e => e.id === 'EM1'), b = l.find(e => e.id === 'est_pb_PL1'); return a && b && a.portalHide === true && b.portalShare === true; }, null, 15000);
  ok(synced, 'the portal: the unsigned one (EM1) is replaced — hidden from the portal, kept; the chosen one is posted');
  await H.waitFor(A, () => true, null, 100);
  // header, proposal, Word Doc, Send
  gp = await genProp();
  ok(gp.items && gp.items.some(d => /LVP/.test(d)) && !gp.items.some(d => /Cabinet install labor/.test(d)), '📄 Generate Proposal now uses the chosen PlanBuilder estimate', gp);
  const bid1 = await A.ev(() => window._gcJobBid(window._crm.projects.find(p => p.id === 'P1')));
  ok(bid1 && bid1.id === 'est_pb_PL1' && bid1.num === 'K-200' && Math.abs(bid1.amount - 7000) < 0.01, 'the header\'s Bid / Estimate # follows the pick (#K-200, $7,000)', bid1);
  const tile = await A.ev(() => { const t = window._gcJobMoneyTiles(window._crm.projects.find(p => p.id === 'P1'), { contract: 0, spent: 0, cos: 0 }, x => '$' + x, {}, true); return t.map(x => x.l + '=' + x.v); });
  ok(tile.some(x => /^Bid \/ Estimate #K-200=\$7000/.test(x)), 'the job header tile reads "Bid / Estimate #K-200"', tile);
  const wd = await A.ev(() => { const e = window._gcCurrentBuilderEst && window._gcCurrentBuilderEst(); return e && e.id; });
  ok(wd === 'est_pb_PL1', '📝 Word Doc on the job uses the chosen estimate', wd);
  const sent = await A.ev(async () => {
    const o = window._gcEstPdf.openSend, got = []; window._gcEstPdf.openSend = function(id, opts){ got.push(id + '|' + (opts && opts.pid)); };
    const b = document.querySelector('.gcep-jobsend button'); if (b) b.click();
    await new Promise(r => setTimeout(r, 200)); window._gcEstPdf.openSend = o;
    return { got, picker: !!document.getElementById('gc-estpdf-pick'), bar: !!b };
  });
  ok(sent.bar && sent.got.join() === 'est_pb_PL1|P1' && !sent.picker, '📤 Send estimate (the e-mail to the customer) sends the chosen one', sent);
  const offer = await A.ev(() => { const b = window._gcJobBid(Object.assign({}, window._crm.projects.find(p => p.id === 'P1'), { status: 'approved' })); return b && b.id; });
  ok(offer === 'est_pb_PL1', 'the contract made when the job is signed comes from the chosen estimate', offer);

  // ── 5. permanent: another version edited later stays not chosen
  await A.ev(() => { const at = new Date().toISOString(); window._gcSetEstimates(prev => prev.map(e => e.id === 'EM1' ? Object.assign({}, e, { name: e.name, notes: 'edited later', savedAt: at, updatedAt: at }) : e)); window._gcESTGROUP._flush(); });
  await sleep(800);
  c = await chosen(A, 'p:P1');
  ok(c && c.id === 'est_pb_PL1' && !c.auto, 'the pick is permanent: a later edit of the other version does not change it', c);
  const picks = H.cget('gc_est_picks') || [];
  const pr = picks.find(r => r.id === 'p:P1');
  ok(pr && pr.estId === 'est_pb_PL1' && pr.by === 'Wesley Johnson' && pr.at, 'the pick is stored for every computer (gc_kv gc_est_picks: estimate, who, when)', pr);
  const p1 = await H.waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && p.estPick === 'est_pb_PL1' && p._fe && p._fe.estPick && p._fe.estPick.v === 'est_pb_PL1' ? p._fe.estPick : null; }, null, 10000);
  ok(p1 && p1.by === 'Wesley Johnson', 'and on the job as a person\'s edit (estPick + _fe.estPick)', p1);

  // ── 6. ⚖ Compare
  await A.ev(() => document.querySelector('.gc-eg-mount [data-eg-cmp]').click());
  await H.waitFor(A, () => !!document.querySelector('.gc-eg-cmp-ov .gc-eg-tbl'), null, 8000);
  const cmp = await A.ev(() => ({ txt: document.querySelector('.gc-eg-cmp-ov').innerText, data: window._gcESTGROUP.compare('p:P1') }));
  const sum = id => cmp.data.trades.reduce((a, r) => a + (r.by[id] || 0), 0);
  const vP = cmp.data.versions.find(v => v.id === 'est_pb_PL1'), vM = cmp.data.versions.find(v => v.id === 'EM1');
  const m$ = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ok(cmp.data.versions.length === 2 && cmp.txt.indexOf(m$(vP.total)) >= 0 && cmp.txt.indexOf(m$(vM.total)) >= 0 && cmp.txt.indexOf('+' + m$(Math.round((vM.total - vP.total) * 100) / 100)) >= 0 && Math.abs(vP.total - 7000) < 0.01, '⚖ Compare: the versions side by side with their totals and the difference (' + m$(vM.total - vP.total) + ')', cmp.txt.slice(0, 400));
  ok(['Cabinets', 'Demolition', 'Flooring', 'Paint'].every(t => cmp.data.trades.some(r => r.trade === t)) && Math.abs(sum('est_pb_PL1') - 7000) < 0.05 && Math.abs(sum('EM1') - vM.total) < 0.05, '⚖ per trade: every trade of both, each version\'s total split by trade', cmp.data.trades.map(r => r.trade));
  const fl = cmp.data.trades.find(r => r.trade === 'Flooring');
  ok(fl && fl.by.EM1 === 0 && fl.by.est_pb_PL1 > 0 && fl.diff.EM1 < 0 && vP.chosen && !vM.chosen, '⚖ per-trade differences against ⭐ the chosen one', fl);
  if (shots) { await sleep(300); await P().screenshot({ path: shots + '/estgroup_1440_compare.png' }); }
  await A.ev(() => document.querySelector('.gc-eg-cmp-ov [data-eg-x]').click());

  // ── signed one in the portal: it stays, the new pick is added beside it (v2)
  const keyC = gC.key;
  const rC = await A.ev(k => window._gcESTGROUP.pick(k, 'E4'), keyC);
  await sleep(600);
  const sC = await A.ev(() => { const l = window._gcESTGROUP._test.all(); const a = l.find(e => e.id === 'E3'), b = l.find(e => e.id === 'E4'); return { E3hide: !!a.portalHide, E3share: a.portalShare, E4share: b.portalShare, beside: b.portalBeside, v: b.portalVersion }; });
  ok(rC.ok && rC.post.kept.join() === 'E3' && !sC.E3hide && sC.E3share && sC.E4share && sC.beside === 'E3' && sC.v === 2, 'a signed one in the portal stays; the new pick is added beside it as v2', { rC, sC });

  // ── 7. nothing deleted, no price / labor changed
  await sleep(2500);
  const all = ests();
  ok(['EM1', 'est_pb_PL1', 'E2', 'E3', 'E4'].every(id => all.some(e => e.id === id)) && await A.ev(() => !['EM1', 'est_pb_PL1', 'E3', 'E4'].some(id => window._gcIsTombstoned && window._gcIsTombstoned('estimates', id))), 'nothing is merged or deleted: every version is still there (none tombstoned)');
  ok(linesSig(cloudEst('EM1')) === before.EM1 && linesSig(cloudEst('est_pb_PL1')) === before.EP1, 'their lines, prices and labor are unchanged');
  const rb = JSON.parse(H.cget('__est__gc_rates_v3') || '[]');
  ok(rb.length === 2 && rb[1].cost === 1.5, 'the Rate Book (labor) is unchanged');

  // ── roles: a field role sees the entry but cannot pick
  var errsA = A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
  ok(!errsA.length, 'no page errors (admin)', errsA.slice(0, 6));
} catch (e) { ok(false, 'admin flow threw', String(e && e.stack || e).slice(0, 800)); }
const cloudAfter = { estimates: ests(), projects: H.cget('projects') || [] };
await A.close();

console.log('== another computer: the pick is still there; a field role cannot pick');
const B = await boot('office', 'u-office');
try {
  await H.waitFor(B, () => { const c = window._gcESTGROUP.chosen('p:P1'); return c && c.id === 'est_pb_PL1'; }, null, 20000);
  const cB = await chosen(B, 'p:P1');
  ok(cB && cB.id === 'est_pb_PL1' && !cB.auto, 'the office\'s computer: the same pick (a person\'s, kept)', cB);
  ok(await B.ev(() => window._gcESTGROUP.canPick()), 'the office may pick');
  const errsB = B.errs.filter(e => !/ResizeObserver|Script error/.test(e));
  ok(!errsB.length, 'no page errors (office)', errsB.slice(0, 6));
} catch (e) { ok(false, 'office flow threw', String(e).slice(0, 600)); }
await B.close();
const F = await boot('field role', 'u-pm');
try {
  const r = await F.ev(() => ({ can: window._gcESTGROUP.canPick(), html: window._gcESTGROUP.entryHtml('p:P1') }));
  const tryPick = await F.ev(() => window._gcESTGROUP.pick('p:P1', 'EM1'));
  ok(!r.can && /gc-eg-v/.test(r.html) && !/data-eg-pick/.test(r.html) && tryPick && !tryPick.ok, 'a field role sees the versions but no ⭐ (roles, not names)', { can: r.can, tryPick });
  ok((await chosen(F, 'p:P1')).id === 'est_pb_PL1', 'and the pick stays');
  const errsF = F.errs.filter(e => !/ResizeObserver|Script error/.test(e));
  ok(!errsF.length, 'no page errors (field role)', errsF.slice(0, 6));
} catch (e) { ok(false, 'field flow threw', String(e).slice(0, 600)); }
await F.close();

// ── the customer portal itself (netlify/functions/portal.js buildView) with the data the CRM wrote
console.log('== the customer portal (its own view)');
try {
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test' });
  const KV = new Map([['gc_portal_gate', JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00Z', gf: {} }].concat(ESTS.map(e => ({ id: 'e:' + e.id, pid: e.pid || '', st: 'approved' }))))]]);
  const J = (status, body) => ({ ok: status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
  const fetch0 = global.fetch;
  global.fetch = async function(url, init = {}){ const u = new URL(url); if (u.host === 'sb.test' && u.pathname === '/rest/v1/gc_kv' && (init.method || 'GET') === 'GET') { const key = (u.searchParams.get('key') || '').replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r, updated_at: '2026-11-01T00:00:00Z' }] : []); } if (u.host === 'sb.test') return J(200, []); return J(404, {}); };
  const FN = path.resolve(build, 'netlify/functions');
  try { require(path.join(FN, '_lib/pause.js')).install(); } catch (e) {}
  const PT = require(path.join(FN, 'portal.js'));
  const data = { projects: cloudAfter.projects, estimates: cloudAfter.estimates, projectDocs: [], users: [], customers: [], invs: [], invoices: [], cos: [], changeOrders: [], schedule: [] };
  const p1 = data.projects.find(p => p.id === 'P1');
  const v = await PT._core.buildView(data, p1, { noGateQueue: true });
  const shown = JSON.stringify(v.estimates || []) + JSON.stringify(v.docs || []);
  ok(/K-200|est_pb_PL1|From PlanBuilder/.test(shown) && !/EM1|K-100|Demo Kitchen — by hand/.test(shown), 'the customer portal shows the chosen estimate, not the replaced unsigned one', shown.slice(0, 600));
  global.fetch = fetch0;
} catch (e) { ok(false, 'portal view threw', String(e && e.stack || e).slice(0, 600)); }

console.log('\nESTGROUP: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
