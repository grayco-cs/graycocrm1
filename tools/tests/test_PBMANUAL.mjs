// test_PBMANUAL.mjs <build-dir> [shots-dir] — patch PBMANUAL (owner 12/2): the manual Estimate Builder is a button in
// PlanBuilder, both ways of making an estimate share one set of data, and PlanBuilder uses the Estimate Builder's own
// calculators. Offline harness, made-up people / jobs / prices; nothing leaves this computer.
//   1. "📋 Estimate Builder" in PlanBuilder's top bar opens the CRM's Estimate Builder (the same one): every saved
//      estimate is still listed and opens as before; the job's estimates are offered with 🔗 Link and + New;
//   2. an estimate made by hand is linked to the plan: the plan's lines go INTO it (tagged), its own lines stay;
//   3. the plan changes and re-syncs: every line made by hand (and a calculator line) is kept exactly; plan lines follow;
//   4. a calculator in PlanBuilder (filled from a selected room) gives the same lines and numbers as the same
//      calculator in the Estimate Builder for the same inputs, and the builder's own calculator state is left as it was;
//   5. one price book: a Rate Book change shows in PlanBuilder's calculator and PlanBuilder's prices; a price typed in a
//      calculator goes to 💲 Price changes (pending) and changes nothing; labor prefilled only from the Rate Book;
//   6. an empty labor rate is never guessed ("labor rate needed", $0) — also in the estimate it is added to;
//   7. PlanBuilder in a window of its own opens the CRM's estimates (same sign-in) on the job;
//   8. the same templates; no page errors.
import { press, reveal } from './pbframe_press.mjs'; import { pathToFileURL } from 'url';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2], shots = process.argv[3] || '';
if (!build) { console.error('usage: node test_PBMANUAL.mjs <dir with index.html> [shots dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const RATES = [
  { id: 'r1', desc: 'LVP plank natural oak', cost: 3.1, unit: 'per SF', cat: 'Flooring', type: 'material', supplier: 'Demo Supply' },
  { id: 'r2', desc: 'LVP install labor', cost: 1.5, unit: 'per SF', cat: 'Flooring', type: 'labor', supplier: 'GrayCo Default Rate' },
  { id: 'r3', desc: 'Interior paint material', cost: 0.22, unit: 'per SF', cat: 'Paint', type: 'material', supplier: 'Demo Supply' },
  { id: 'r4', desc: 'Paint interior 2 coats labor', cost: 0.8, unit: 'per SF', cat: 'Paint', type: 'labor', supplier: 'GrayCo Default Rate' },
  { id: 'r5', desc: 'Joint compound mud box', cost: 15, unit: 'per box', cat: 'Drywall', type: 'material', supplier: 'Demo Supply' },
  { id: 'r6', desc: 'Drywall paper tape roll 500ft', cost: 7, unit: 'per roll', cat: 'Drywall', type: 'material', supplier: 'Demo Supply' },
  { id: 'r7', desc: '2x4 stud 8 ft', cost: 4.25, unit: 'per unit', cat: 'Framing', type: 'material', supplier: 'Demo Supply' }
];
const L = (id, desc, cost, qty, type, cat) => ({ id, desc, cost, qty, type, cat: cat || 'General', mult: 'type' });
const ESTS = [
  { id: 'E1', name: 'Demo Kitchen — by hand', num: 'PO-1001', gc: 'Demo Client A', estimator: 'Demo Estimator', date: '2026-11-20', status: 'Draft', pid: 'P1', jobId: 'P1', savedAt: ago(5), updatedAt: ago(5), _isDraft: false,
    lines: [L('m1', 'Cabinet install labor', 75, 22, 'labor', 'Cabinets'), L('m2', 'RTA cabinets material', 153, 22, 'material', 'Cabinets'), L('m3', 'Dumpster 20 yards', 550, 1, 'sub', 'Demolition')], scope: { text: 'Kitchen', inc: '', exc: '', notes: '' }, jobMult: 'mat', totalCost: 0, totalCharge: 9000 },
  { id: 'E2', name: 'Demo Roof — by hand', num: 'PO-1002', gc: 'Demo Client B', estimator: 'Demo Estimator', date: '2026-11-18', status: 'Draft', pid: 'P2', jobId: 'P2', savedAt: ago(6), updatedAt: ago(6), _isDraft: false,
    lines: [L('n1', 'Roof labor', 65, 30, 'labor', 'Roofing')], scope: {}, jobMult: 'mat', totalCost: 0, totalCharge: 2600 },
  { id: 'E3', name: 'Demo walk-in estimate', num: '', gc: 'Someone Else', estimator: 'Demo Estimator', date: '2026-11-10', status: 'Won', savedAt: ago(9), updatedAt: ago(9), _isDraft: false,
    lines: [L('o1', 'Service call', 150, 1, 'labor')], scope: {}, jobMult: 'mat', totalCost: 150, totalCharge: 192 }
];

function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Demo Client A', address: '1 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-1002', name: 'Demo Roof Job', client: 'Demo Client B', address: '2 Demo St', type: 'Roofing', pm: 'Wesley Johnson', status: 'Active', contract: 42000, createdAt: ago(30), updatedAt: ago(2) }]);
  H.cset('leads', []);
  H.cset('__est__gc_rates_v3', JSON.stringify(RATES));
  H.cset('__est__gc_ests_v2', JSON.stringify(ESTS));
  H.cset('estimates', ESTS.map(e => Object.assign({ source: 'estimate_builder' }, e)));
}

async function boot(who, acct){
  const A = await H.computer(who, { build, viewport: { width: 1440, height: 900 } });
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 2 && (window._crm.users || []).length >= 5 && window._gcPBMANUAL && window._gcPBEST && window._gcPBEST.savePlan), null, 90000);
  await sleep(6000);
  ok(signed, who + ': signed in');
  return A;
}
/* the CRM's own 📐 PlanBuilder tab (the job P1 open) */
async function pbFrame(A, pid){
  await A.ev(p => { try { sessionStorage.setItem('grayco_openpid', p); } catch (e) {} window._setView('planbuilder'); }, pid);
  let fr = null;
  for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = A.page().frames().find(f => /\/planbuilder\//.test(f.url())); if (fr) { try { await fr.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.ebSend && window.PlanBuilder.openEstimateBuilder && document.getElementById('btn-pbm-eb'), null, { timeout: 30000 }); } catch (e) { fr = null; } } }
  if (fr) await fr.evaluate(() => { window.__pbmErrs = []; window.addEventListener('error', e => window.__pbmErrs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__pbmErrs.push(String(e.reason && e.reason.message || e.reason))); });
  return fr;
}
const est = (A, id) => A.ev(id => Promise.all([window.storage.get('gc_ests_v2'), window.idbGet('estimates')]).then(([a, b]) => ({ eb: (JSON.parse(a && a.value || '[]')).find(e => e.id === id) || null, crm: (b || []).find(e => e.id === id) || null })), id);
const fclick = (fr, sel) => fr.evaluate(s => { const b = document.querySelector(s); if (!b) throw new Error('no ' + s); b.click(); }, sel);
const ffill = (fr, sel, v) => fr.evaluate(([s, v]) => { const el = document.querySelector(s); if (!el) throw new Error('no ' + s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
/* the notices that come and go on a fresh test computer (a To-Do, connect Google), out of the pictures */
const tidy = A => A.ev(() => { document.querySelectorAll('button').forEach(b => { const t = (b.textContent || '').trim(); if (/^(✓ ?Got it|Later)$/.test(t)) b.click(); }); });
const strip = l => ({ desc: l.desc, cost: Math.round(+l.cost * 1e4) / 1e4, qty: +l.qty, type: l.type, cat: l.cat });

world();
console.log('== PlanBuilder ↔ the manual Estimate Builder (admin)');
const A = await boot('admin', 'u-wesley');
let fr, planId;
try {
  fr = await pbFrame(A, 'P1');
  ok(!!fr && await A.ev(() => !!document.querySelector('#gc-pb-mount iframe')), 'PlanBuilder opens in the CRM\'s 📐 PlanBuilder tab');
  // a plan tied to job P1 (not sent yet: it has no estimate)
  planId = await fr.evaluate(async () => {
    const m = await import('/planbuilder/js/model.js');
    const PBA = PlanBuilder, p = m.fromTemplate('ranch', PBA.catalog); p.name = 'Demo manual-link plan'; p.crmJob = { pid: 'P1', name: 'Demo Kitchen Remodel', kind: 'job' }; delete p.ebEstId;
    p.levels[0].rooms.forEach(r => { r.floorId = 'flr-lvp-oak'; r.wallFinishId = 'pnt-int-white'; });
    PBA.open(p, true); return PBA.project.id;
  });
  const seenEB = await reveal(fr, '#btn-pbm-eb'), topbar = await fr.evaluate(() => { const b = document.getElementById('btn-pbm-eb'), c = document.getElementById('btn-customer'); return { text: b && b.textContent, next: !!(b && c && c.closest('[data-g=money]') === b.closest('[data-g=money]')), inMore: !!(b && b.closest('#pbf-panel [data-g=money]')) }; });   /* patch PBSIMPLE: it moved from the bar into More, Money */
  ok(topbar.text === 'Estimate Builder' && topbar.inMore && topbar.next && seenEB, 'PlanBuilder\'s More has "Estimate Builder" under Money, with the price switch', topbar);

  // ── 1. the button opens the CRM's Estimate Builder with every saved estimate
  await fclick(fr, '#btn-pbm-eb');
  await H.waitFor(A, () => { const o = document.getElementById('gc-est-overlay'); const j = document.getElementById('gc-pbm-job'); return o && o.classList.contains('gcv') && j && /Demo Kitchen — by hand/.test(j.innerText); }, null, 30000);
  const open1 = await A.ev(() => {
    const o = document.getElementById('gc-est-overlay'), j = document.getElementById('gc-pbm-job'), sv = document.getElementById('saved-list'), t = document.getElementById('tab-saved');
    return { open: !!(o && o.classList.contains('gcv')), savedShown: !!(t && t.style.display !== 'none'), job: j ? j.innerText : '', saved: sv ? sv.innerText : '', back: !!document.getElementById('gc-pbm-back'), n: (window._gcPBMANUAL.context() || {}).pid };
  });
  ok(open1.open && open1.savedShown, 'the button opens the Estimate Builder (the CRM\'s own) on Saved Estimates, over PlanBuilder', open1);
  ok(/Demo Kitchen — by hand/.test(open1.saved) && /Demo Roof — by hand/.test(open1.saved) && /Demo walk-in estimate/.test(open1.saved), 'every existing saved estimate is still in the list', open1.saved.slice(0, 300));
  ok(/Demo Kitchen — by hand/.test(open1.job) && !/Demo Roof — by hand/.test(open1.job) && /\+ New estimate for Demo Kitchen Remodel/.test(open1.job) && /Link to this plan/.test(open1.job), 'the job\'s estimates are offered with "🔗 Link to this plan" and "+ New estimate"', open1.job.slice(0, 400));
  ok(open1.back, '"📐 Back to PlanBuilder" is on the builder');
  const over = await A.ev(() => { const o = document.getElementById('gc-est-overlay'), f = document.querySelector('#gc-pb-mount iframe'), r = o.getBoundingClientRect(), fr = f.getBoundingClientRect(); const tb = f.contentDocument.querySelector('.topbar').getBoundingClientRect(); return { over: o.classList.contains('gc-pbm-over'), top: Math.round(document.getElementById('gc-est-bar').getBoundingClientRect().top), want: Math.round(fr.top + tb.bottom), left: Math.round(r.left), fl: Math.round(fr.left), view: localStorage.getItem('grayco_view') }; });
  ok(over.over && Math.abs(over.top - over.want) <= 1 && over.left === over.fl && over.view === 'planbuilder', 'it opens over the PlanBuilder panel, under PlanBuilder\'s top bar, without leaving the 📐 PlanBuilder tab', over);
  ok(await fr.evaluate(() => document.getElementById('btn-pbm-eb').classList.contains('on')), 'the 📋 button shows the builder is open');
  // an existing estimate opens as before (its own lines)
  await A.ev(() => { loadEst('E2'); });
  const e2 = await A.ev(() => ({ id: openSlots[activeSlot]._savedEstId, n: lines.length, d: lines.map(l => l.desc) }));
  ok(e2.id === 'E2' && e2.n === 1 && e2.d[0] === 'Roof labor', 'an existing estimate opens as before, with its own lines', e2);
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await A.ev(() => { window._gcPBMANUAL.openBuilder(Object.assign(window._gcPBMANUAL.context(), { estId: '' })); });
    await sleep(1500); await tidy(A);
    await A.page().screenshot({ path: shots + '/1_estimate_builder_from_planbuilder.png' });
  }

  // ── 2. link the estimate made by hand to the plan
  await A.ev(() => { window._gcPBMANUAL.openBuilder(Object.assign(window._gcPBMANUAL.context(), { estId: '' })); });
  await H.waitFor(A, () => !!document.querySelector('[data-pbm-link="E1"]'), null, 15000);
  await A.ev(() => document.querySelector('[data-pbm-link="E1"]').click());
  await fr.waitForFunction(() => PlanBuilder.project.ebEstId === 'E1', null, { timeout: 20000 }).catch(() => {});
  await sleep(2500);
  let E1 = (await est(A, 'E1')).eb;
  const planLines = (E1 && E1.lines || []).filter(l => l.pb && l.pb.planId === planId);
  ok(await fr.evaluate(() => PlanBuilder.project.ebEstId) === 'E1', 'PlanBuilder now sends the plan to the linked estimate (E1)');
  ok(E1 && E1.fromPlan === planId && E1.pbLinked && E1.name === 'Demo Kitchen — by hand' && E1.pid === 'P1', 'the estimate made by hand is linked to the plan (same record, same name, same job)', E1 && { fromPlan: E1.fromPlan, name: E1.name });
  ok(planLines.length > 5 && planLines.every(l => l.pb && l.pb.key), 'the plan\'s lines went into it, each tagged as a plan line (' + planLines.length + ')');
  const hand0 = ESTS[0].lines.map(strip);
  ok(JSON.stringify((E1.lines || []).filter(l => !l.pb).map(strip)) === JSON.stringify(hand0), 'its lines made by hand are all there, unchanged');
  ok(!(await est(A, 'est_pb_' + planId)).eb, 'no second estimate was made for the plan');

  // closing it (📋 again) shows PlanBuilder as it was (never reloaded)
  await fr.evaluate(() => { window.__pbmMark = 1; });
  await fclick(fr, '#btn-pbm-eb');
  await sleep(600);
  const back = await A.ev(() => ({ open: document.getElementById('gc-est-overlay').classList.contains('gcv'), view: localStorage.getItem('grayco_view') }));
  ok(!back.open && back.view === 'planbuilder' && await fr.evaluate(() => window.__pbmMark === 1 && PlanBuilder.project.name === 'Demo manual-link plan'), '📋 again (or "📐 Back to PlanBuilder") closes it: PlanBuilder is right there, as it was', back);
  // ── 4. a calculator in PlanBuilder, filled from a selected room = the same calculator in the Estimate Builder
  const room = await fr.evaluate(async () => {
    const PBA = PlanBuilder, r = PBA.level.rooms.find(x => !x.outdoor && x.points.length >= 4) || PBA.level.rooms[0];
    PBA.select({ kind: 'room', id: r.id });
    await new Promise(res => setTimeout(res, 400));
    const T = await import('/planbuilder/js/takeoff.js'); const st = T.roomStats(r, PBA.level);
    return { id: r.id, name: r.name, wallArea: Math.round(st.wallArea * 10) / 10, area: Math.round(st.area * 10) / 10, btn: !!document.getElementById('pbm-props-btn') };
  });
  ok(room.btn, 'a selected room has "🧮 Calculators" in the right panel');
  await fclick(fr, '#pbm-props-btn button');
  await fr.waitForFunction(() => PlanBuilder.pbm && PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok && PlanBuilder.pbm.key === 'dw', null, { timeout: 30000 }).catch(() => {});
  const dw0 = await fr.evaluate(() => ({ vals: PlanBuilder.pbm.values, res: PlanBuilder.pbm.result, ctx: (document.querySelector('.pbm-ctx') || {}).innerText }));
  ok(+dw0.vals['z:sf'] === room.wallArea && dw0.vals['z:areaDesc'] === room.name, `the drywall calculator is filled from the room (${room.wallArea} SF of wall less openings, "${room.name}")`, { sf: dw0.vals['z:sf'], ctx: dw0.ctx });
  const rbDw = await A.ev(() => rates.filter(r => r.type === 'labor' && /drywall 4x12 hang labor$/i.test(r.desc)).map(r => r.cost));
  const hintDw = await fr.evaluate(() => (document.querySelector('.pbm-f .lab small') || {}).textContent || '');
  ok(rbDw.length && +dw0.vals['z:labor'] === rbDw[0] && /Rate Book: Drywall 4x12 hang labor/.test(hintDw), 'drywall labor is the owner\'s Rate Book line for that sheet (not the calculator\'s own default)', { v: dw0.vals['z:labor'], hint: hintDw });
  if (shots) {
    const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(500); await tidy(A); await sleep(300); await A.page().screenshot({ path: shots + '/2_calculator_prefilled_from_room.png' }); await cdp.send('Emulation.clearDeviceMetricsOverride');
  }
  // the same inputs with a labor rate typed: PlanBuilder vs the Estimate Builder itself
  const before = await A.ev(() => ({ dw: JSON.stringify(dwZones), pt: JSON.stringify(ptZones), cc: JSON.stringify(cc2.dw || null) }));
  await ffill(fr, '#pbm-z-labor', '28');
  await fr.waitForFunction(() => PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok && !PlanBuilder.pbm.result.laborNeeded && PlanBuilder.pbm.values['z:labor'] === '28', null, { timeout: 20000 }).catch(() => {});
  await sleep(500);
  const pbDw = await fr.evaluate(() => PlanBuilder.pbm.result);
  const ebDw = await A.ev(v => {
    const keep = JSON.stringify(dwZones);
    addDwZone(); const z = dwZones[dwZones.length - 1];
    z.sf = +v['z:sf']; z.areaDesc = v['z:areaDesc']; z.labor = 28;   /* the zone the builder adds: its default board, sheet and price */
    calcDw(); const out = JSON.parse(JSON.stringify(cc2.dw.lines)).map(l => Object.assign(l, { desc: String(l.desc).replace(/\s+-{2,}\s+/g, ' - ') }));
    dwZones = JSON.parse(keep); renderDwZones(); calcDw();
    return out;
  }, dw0.vals);
  const same = (a, b) => a.length === b.length && a.every((l, i) => l.desc === b[i].desc && Math.abs(l.cost - b[i].cost) < 1e-9 && l.qty === b[i].qty && l.type === b[i].type && l.cat === b[i].cat);
  ok(same(pbDw.lines, ebDw) && pbDw.lines.some(l => l.type === 'labor' && l.cost === 28), `drywall: PlanBuilder's calculator = the Estimate Builder's for the same inputs (${pbDw.lines.length} lines, the same quantities and prices)`, { pb: pbDw.lines.map(strip).slice(0, 4), eb: ebDw.map(strip).slice(0, 4) });
  // paint, the same way
  await fr.evaluate(() => PlanBuilder.openCalculators('pt'));
  await fr.waitForFunction(() => PlanBuilder.pbm.key === 'pt' && PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok, null, { timeout: 20000 }).catch(() => {});
  const pt0 = await fr.evaluate(() => ({ vals: PlanBuilder.pbm.values, res: PlanBuilder.pbm.result }));
  ok(pt0.vals['z:laborRate'] === '' && pt0.res.laborNeeded, 'paint: no paint labor per gallon in the Rate Book → blank, "labor rate needed"');
  await ffill(fr, '#pbm-z-laborRate', '50');
  await fr.waitForFunction(() => PlanBuilder.pbm.result && !PlanBuilder.pbm.result.laborNeeded && PlanBuilder.pbm.values['z:laborRate'] === '50', null, { timeout: 20000 }).catch(() => {});
  await sleep(400);
  const pbPt = await fr.evaluate(() => PlanBuilder.pbm.result);
  const ebPt = await A.ev(v => {
    const keep = JSON.stringify(ptZones);
    addPtZone(); const z = ptZones[ptZones.length - 1]; z.sf = +v['z:sf']; z.name = v['z:name']; z.laborRate = 50;
    calcPaint(); const out = JSON.parse(JSON.stringify(cc2.pt.lines)).map(l => Object.assign(l, { desc: String(l.desc).replace(/\s+-{2,}\s+/g, ' - ') }));
    ptZones = JSON.parse(keep); renderPtZones(); calcPaint(); return out;
  }, pt0.vals);
  ok(same(pbPt.lines, ebPt), 'paint: the same lines and numbers both ways', { pb: pbPt.lines.map(strip), eb: ebPt.map(strip) });
  const after = await A.ev(() => ({ dw: JSON.stringify(dwZones), pt: JSON.stringify(ptZones), cc: JSON.stringify(cc2.dw || null) }));
  ok(after.dw === before.dw && after.pt === before.pt, 'the Estimate Builder\'s own calculators are left exactly as they were');
  // flooring: labor from the owner's Rate Book line; framing from a wall
  await fr.evaluate(() => PlanBuilder.openCalculators('flr'));
  await fr.waitForFunction(() => PlanBuilder.pbm.key === 'flr' && PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok, null, { timeout: 20000 }).catch(() => {});
  const flr = await fr.evaluate(() => ({ vals: PlanBuilder.pbm.values, res: PlanBuilder.pbm.result, hint: (document.querySelector('.pbm-f .lab small') || {}).textContent }));
  ok(+flr.vals['z:sf'] === room.area && +flr.vals['x:flrLabor'] === 1.5 && /LVP install labor/.test(flr.hint) && flr.res.lines.some(l => l.type === 'labor' && l.cost > 0), 'flooring: the floor SF from the room, install labor from the owner\'s Rate Book line (LVP install labor $1.50)', { sf: flr.vals['z:sf'], lab: flr.vals['x:flrLabor'], hint: flr.hint });
  const wall = await fr.evaluate(async () => {
    const PBA = PlanBuilder, w = PBA.level.walls.find(x => x.exterior) || PBA.level.walls[0];
    PBA.select({ kind: 'wall', id: w.id }); await new Promise(r => setTimeout(r, 300));
    const b = document.querySelector('#pbm-props-btn button'); if (b) b.click();
    for (let i = 0; i < 60 && !(PBA.pbm.result && PBA.pbm.key === 'fr' && PBA.pbm.result.ok); i++) await new Promise(r => setTimeout(r, 250));
    const G = await import('/planbuilder/js/geom.js');
    return { key: PBA.pbm.key, lf: PBA.pbm.values['f:fr-lf'], ht: PBA.pbm.values['f:fr-ht'], lab: PBA.pbm.values['x:frLabor'], wantLf: Math.round(G.wallLength(w) * 10) / 10, wantHt: Math.round(G.wallHeight(w, PBA.level) * 10) / 10, lines: (PBA.pbm.result || {}).lines || [], need: (PBA.pbm.result || {}).laborNeeded };
  });
  const rbFr = await A.ev(() => (rates.find(r => r.type === 'labor' && /partition framing labor per lf of material/i.test(r.desc)) || {}).cost);
  ok(wall.key === 'fr' && +wall.lf === wall.wantLf && +wall.ht === wall.wantHt && wall.lines.length > 0 && !wall.need && +wall.lab === rbFr && wall.lines.some(l => l.type === 'labor' && l.cost > 0), 'a selected wall opens framing with its length and height; labor from the Rate Book line ($/LF of framing material)', wall);
  await ffill(fr, '#pbm-x-frLabor', '');
  await fr.waitForFunction(() => PlanBuilder.pbm.result && PlanBuilder.pbm.values['x:frLabor'] === '' && PlanBuilder.pbm.result.laborNeeded, null, { timeout: 20000 }).catch(() => {});
  const fr0 = await fr.evaluate(() => PlanBuilder.pbm.result);
  ok(fr0.laborNeeded && fr0.lines.filter(l => l.type === 'labor').length && fr0.lines.filter(l => l.type === 'labor').every(l => l.cost === 0 && /labor rate needed/.test(l.desc)), 'framing with the labor rate left blank: "labor rate needed", $0 — the calculator\'s own default is not used', fr0.lines.filter(l => l.type === 'labor'));

  // ── 5. one price book
  await A.ev(() => window._gcPBEST.setPrice({ key: 'rb:joint compound mud box|per box', cost: 16 }));
  await sleep(500);
  await fr.evaluate(() => PlanBuilder.openCalculators('dw', { kind: 'room', id: PlanBuilder.level.rooms.find(x => !x.outdoor && x.points.length >= 4).id }));
  await fr.waitForFunction(() => PlanBuilder.pbm.key === 'dw' && PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok, null, { timeout: 20000 }).catch(() => {});
  const mud = await fr.evaluate(async () => { await PlanBuilder.crmSync(true); return { line: PlanBuilder.pbm.result.lines.find(l => /Joint compound/.test(l.desc)), pb: (PlanBuilder.crm.byKey.get('rb:joint compound mud box|per box') || {}).cost }; });
  ok(mud.line && mud.line.cost === 16 && mud.pb === 16, 'a Rate Book price change shows in PlanBuilder\'s calculator AND in PlanBuilder\'s prices (one price book)', mud);
  const rb0 = await A.ev(() => JSON.stringify(rates));
  await ffill(fr, '#pbm-z-matCost', '19.5');
  await sleep(800);
  await fclick(fr, '[data-prop="z:matCost"]');
  await sleep(1500);
  const pc = await A.ev(() => window._gcPBEST.priceChanges().then(l => l.filter(c => c.type === 'change' && c.kind === 'planbuilder')));
  ok(pc.length === 1 && pc[0].status === 'pending' && pc[0].newCost === 19.5, 'a price typed in a calculator → "💲 Propose" makes a pending 💲 Price changes proposal', pc);
  ok(rb0 === await A.ev(() => JSON.stringify(rates)), '…and no Rate Book price changed (prices change only through approval)');

  // ── add a calculator's lines (paint, labor left blank) to the estimate
  await fr.evaluate(() => PlanBuilder.openCalculators('pt', { kind: 'room', id: PlanBuilder.level.rooms.find(x => !x.outdoor && x.points.length >= 4).id }));
  await fr.waitForFunction(() => PlanBuilder.pbm.key === 'pt' && PlanBuilder.pbm.result && PlanBuilder.pbm.result.ok && PlanBuilder.pbm.result.laborNeeded, null, { timeout: 20000 }).catch(() => {});
  await sleep(400);
  const addN = await fr.evaluate(() => PlanBuilder.pbm.result.lines.length);
  await fclick(fr, '#pbm-add');
  await fr.waitForFunction(() => /added to/.test((document.getElementById('pbm-msg') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  E1 = (await est(A, 'E1')).eb;
  const calcL = (E1.lines || []).filter(l => l.calc && l.calc.from === 'planbuilder');
  ok(calcL.length === addN && calcL.every(l => l.calc.key === 'pt' && l.calc.room === room.name && !l.pb), `"➕ Add to the estimate" put the ${addN} calculator lines into the same estimate (E1), tagged as calculator lines`, calcL.length);
  ok(calcL.some(l => l.laborNeeded && l.cost === 0 && /labor rate needed/.test(l.desc)), 'the labor line in the estimate says "labor rate needed" at $0');
  ok(calcL.every(l => l.type !== 'labor' || l.cost === 0), 'no labor price was invented in the estimate');

  // ── 3. the plan changes and re-syncs: lines by hand + calculator lines are kept; plan lines follow
  await A.ev(() => { if (window._gcPBMANUAL.isOpen()) window._gcPBMANUAL.closeBuilder(); });
  await fclick(fr, '#btn-pbm-eb');   // the plan has an estimate now (E1): the button opens it
  await H.waitFor(A, () => { try { return openSlots[activeSlot]._savedEstId === 'E1' && lines.length > 5; } catch (e) { return false; } }, null, 20000);
  ok(await A.ev(() => openSlots[activeSlot]._savedEstId === 'E1' && window._gcPBMANUAL.isOpen()), 'the plan is linked to an estimate: 📋 Estimate Builder opens that estimate');
  await A.ev(() => { const l = lines.find(x => x.id === 'm1'); ul(l.id, 'qty', '24'); lines.push({ id: 'm9', desc: 'Hand line added in the builder', cost: 40, qty: 2, cat: 'General', type: 'labor', mult: 'type' }); try { saveSlotState(); } catch (e) {} });
  const keepHand = await A.ev(() => JSON.parse(JSON.stringify(lines.filter(l => !l.pb))));
  const banner = await A.ev(() => { try { renderLines(); } catch (e) {} const b = document.getElementById('gc-pbm-banner'); return b ? b.innerText : ''; });
  ok(/from the plan/.test(banner) && /by hand/.test(banner) && /calculator lines from PlanBuilder/.test(banner) && /labor rate needed/.test(banner), 'the builder tells plan lines, lines by hand and calculator lines apart', banner);
  const resync = await fr.evaluate(async () => {
    const PBA = PlanBuilder, P = PBA.project;
    P.levels[0].rooms.forEach(r => { delete r.wallFinishId; });   // paint out of the plan
    P.extraLines.push({ id: 'xl9', productId: 'flr-lvp-oak', qty: 30, note: 'Pantry' });
    PBA.commit('test change'); const r = await PBA.ebSend(true); return r;
  });
  await sleep(1500);
  const E1b = (await est(A, 'E1')).eb;
  const handAfter = (E1b.lines || []).filter(l => !l.pb);
  ok(resync && resync.ok && resync.est && resync.est.id === 'E1', 'the plan re-syncs into the linked estimate', resync && resync.est);
  ok(JSON.stringify(handAfter.map(strip)) === JSON.stringify(keepHand.map(strip)) && handAfter.find(l => l.id === 'm1').qty == 24 && handAfter.some(l => l.id === 'm9'), 'every line made by hand (changed, added) and every calculator line is kept exactly — never overwritten or deleted by the plan', { diff: handAfter.map(strip).filter((x, i) => JSON.stringify(x) !== JSON.stringify(strip(keepHand[i] || {}))).concat(keepHand.map(strip).filter((x, i) => JSON.stringify(x) !== JSON.stringify(strip(handAfter[i] || {})))) });
  ok((E1b.lines || []).some(l => l.pb && /x\|xl9/.test(l.pb.key)) && (E1b.pbArchived || []).some(a => /paint/i.test(a.desc)), 'plan lines follow the plan (a new plan line added, a removed item archived)');
  // a plan's estimate is edited by hand too: the open builder keeps working on it
  ok(await A.ev(() => openSlots[activeSlot]._savedEstId === 'E1' && lines.some(l => l.id === 'm9')), 'the estimate stays open and editable in the builder');

  // the Estimate screen has "🧮 Calculators" too (the whole plan)
  const estTab = await fr.evaluate(async () => {
    PlanBuilder.select(null); await PlanBuilder.setView('estimate'); await new Promise(r => setTimeout(r, 900));
    const b = document.getElementById('pbm-eb-calc'); if (!b) return { b: false };
    b.click();
    for (let i = 0; i < 60 && !(PlanBuilder.pbm.result && PlanBuilder.pbm.meas && PlanBuilder.pbm.meas.scope === 'plan'); i++) await new Promise(r => setTimeout(r, 250));
    return { b: true, scope: PlanBuilder.pbm.meas && PlanBuilder.pbm.meas.scope, sf: PlanBuilder.pbm.values['z:sf'], floor: PlanBuilder.takeoffNow().summary.floorArea, eb: !!document.getElementById('pbm-eb-open') };
  });
  ok(estTab.b && estTab.eb && estTab.scope === 'plan' && +estTab.sf > 0, 'PlanBuilder\'s Estimate screen has "🧮 Calculators" (filled from the whole plan) and "📋 Estimate Builder"', estTab);

  // + New estimate (linked to a second plan)
  const nw = await A.ev(async () => { const r = await window._gcPBMANUAL.newEstimate({ pid: 'P2', kind: 'job', jobName: 'Demo Roof Job', name: 'Demo Roof Job — estimate' }); return r; });
  await sleep(800);
  const nwE = (await est(A, nw.id)).eb;
  ok(nw.ok && nwE && nwE.pid === 'P2' && !nwE._isDraft && nwE.name === 'Demo Roof Job — estimate', '"+ New estimate" makes a saved estimate on the job', nw);

  // ── 8. the same templates
  const tp = await A.ev(() => window._gcPBMANUAL.templates('E1'));
  ok(tp.list.some(t => t.id === 'grayco-resi-portal' && t.name === 'GrayCo — Residential') && tp.using, 'the same estimate templates (GrayCo — Residential: the template is named by its kind, never a person) for the estimate PlanBuilder works on', tp);

  // every saved estimate is still there
  const allIds = await A.ev(() => estimates.map(e => e.id));
  ok(['E1', 'E2', 'E3'].every(id => allIds.includes(id)), 'E1, E2, E3 are all still saved', allIds);
} catch (e) { ok(false, 'part 1 ran', String(e && e.stack || e).slice(0, 900)); }

// ── 7. PlanBuilder in a window of its own → the CRM's estimates (same sign-in)
try {
  const pg = await A.ctx.newPage();
  const perr = []; pg.on('pageerror', e => perr.push(String(e.message)));
  await pg.goto('http://app.local/planbuilder/?plan=' + encodeURIComponent(planId), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && document.getElementById('btn-pbm-eb'), null, { timeout: 60000 });
  await pg.waitForFunction(id => PlanBuilder.project.id === id, planId, { timeout: 20000 }).catch(() => {});
  const [pop] = await Promise.all([A.ctx.waitForEvent('page', { timeout: 30000 }), press(pg, '#btn-pbm-eb')]);
  const u = pop.url();
  ok(/[?&]pbmanual=P1/.test(u) && /pbest=E1/.test(u) && /#estimates$/.test(u), 'in its own window the button opens the CRM\'s estimates for the job / the linked estimate', u);
  const perr2 = []; pop.on('pageerror', e => perr2.push(String(e.message)));
  await pop.waitForFunction(() => window._crm && window._gcPBMANUAL && document.getElementById('gc-est-overlay') && document.getElementById('gc-est-overlay').classList.contains('gcv'), null, { timeout: 90000 }).catch(() => {});
  await pop.waitForFunction(() => { try { return openSlots[activeSlot]._savedEstId === 'E1'; } catch (e) { return false; } }, null, { timeout: 30000 }).catch(() => {});
  const st = await pop.evaluate(() => ({ gate: !!document.getElementById('gc-auth-gate'), open: !!(document.getElementById('gc-est-overlay') || {}).classList && document.getElementById('gc-est-overlay').classList.contains('gcv'), est: (() => { try { return openSlots[activeSlot]._savedEstId; } catch (e) { return ''; } })(), job: (document.getElementById('gc-pbm-job') || {}).innerText || '' }));
  ok(!st.gate && st.open && st.est === 'E1', 'the CRM opens signed in (same session) with the Estimate Builder on the plan\'s estimate', st);
  ok(!perr.length && !perr2.length, 'no page errors in those windows', perr.concat(perr2).slice(0, 4));
  await pop.close(); await pg.close();
} catch (e) { ok(false, 'part 7 ran', String(e && e.stack || e).slice(0, 900)); }

const ferrs = fr ? await fr.evaluate(() => window.__pbmErrs || []).catch(() => []) : [];
const errs = A.errs.filter(e => !/ResizeObserver|Script error/.test(e)).concat(ferrs);
ok(!errs.length, 'no page errors', errs.slice(0, 6));
await A.close();
console.log(`\nPBMANUAL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
