// test_PBEST.mjs <build-dir> [shots-dir] — patch PBEST (owner 11/29): PlanBuilder and the Estimate Builder work hand in hand;
// price changes need approval. Offline harness, made-up people / jobs / prices, nothing leaves this computer.
//   A. PlanBuilder in the CRM's 📐 tab (a frame on the CRM page, /planbuilder/?job=P1):
//      1. the plan is tied to the job; PlanBuilder reads the Estimate Builder Rate Book through the CRM page;
//      2. linking: a product linked to Rate Book lines takes their material and labor prices; clear matches are linked
//         automatically (marked "check"); placeholders are listed and not priced on a job's plan;
//      3. a price typed in PlanBuilder on a linked product goes into the Rate Book; a Rate Book edit shows in PlanBuilder;
//      4. online prices: a product with no price of its own shows "No price yet → $X", one with a price keeps it ("a
//         suggestion"); "Use online price" makes a pending 💲 proposal and changes nothing;
//      5. the plan's estimate becomes an Estimate Builder estimate on the job with the SAME lines (name, room, quantity,
//         unit, material, labor) and the SAME total; the plan is saved in the cloud (gc_pb_plans);
//      6. a plan change updates it; a line changed by a person in the Estimate Builder is kept (PlanBuilder says so);
//         a line deleted there stays deleted; an item taken out of the plan is archived (not purged);
//      7. no labor is invented: every labor line's cost is a Rate Book labor price or one a person typed (or 0, "price needed").
//   B. 💲 Price changes:
//      8. the monthly online prices become one pending batch + an admin To-Do; nothing changes before approval;
//      9. an estimator sees the list but cannot approve before 48 h; after 48 h the office + estimators get the To-Do and may approve;
//     10. approve / edit then approve / reject; the decision log is kept; labor is untouched;
//     11. a batch that lands on a weekend waits for Monday 8 AM;
//     12. a receipt → proposals → approve → the Rate Book and PlanBuilder have the new price;
//     13. no page errors.
import { pathToFileURL } from 'url';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2], shots = process.argv[3] || '';
if (!build) { console.error('usage: node test_PBEST.mjs <dir with index.html> [shots dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const WED = Date.parse('2026-11-25T16:00:00Z');   // a Wednesday, 10 AM in Memphis
const SAT = Date.parse('2026-11-28T16:00:00Z');   // a Saturday
const RATES = [
  { id: 'r1', desc: 'LVP plank natural oak', cost: 3.1, unit: 'per SF', cat: 'Flooring', type: 'material', supplier: 'Demo Supply' },
  { id: 'r2', desc: 'LVP install labor', cost: 1.5, unit: 'per SF', cat: 'Flooring', type: 'labor', supplier: 'GrayCo Default Rate' },
  { id: 'r3', desc: 'Interior paint material', cost: 0.22, unit: 'per SF', cat: 'Paint', type: 'material', supplier: 'Demo Supply' },
  { id: 'r4', desc: 'Paint interior 2 coats labor', cost: 0.8, unit: 'per SF', cat: 'Paint', type: 'labor', supplier: 'GrayCo Default Rate' },
  { id: 'r5', desc: 'VCT commercial floor tile', cost: 1.6, unit: 'per SF', cat: 'Flooring', type: 'material', supplier: 'Demo Supply' },
  { id: 'r6', desc: '10-mil vapor barrier', cost: 0.1, unit: 'per SF', cat: 'Concrete', type: 'material', supplier: 'Demo Supply' },
  { id: 'r7', desc: 'Sod (Bermuda)', cost: 0.5, unit: 'per SF', cat: 'Landscaping', type: 'material', supplier: 'Demo Supply' },
  { id: 'r8', desc: 'Concrete pavers', cost: 9.25, unit: 'per SF', cat: 'Landscaping', type: 'material', supplier: 'Demo Supply' },
  { id: 'r9', desc: '2x4 stud 8 ft', cost: 4.25, unit: 'per unit', cat: 'Framing', type: 'material', supplier: 'Demo Supply' },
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
  H.cset('leads', [{ id: 'L1', name: 'Demo Lead', phone: '9015550101', stage: 'New Lead', status: 'new', pm: 'Demo PM', source: 'Website', createdAt: ago(1), updatedAt: ago(1) }]);
  H.cset('__est__gc_rates_v3', JSON.stringify(RATES));
}

async function boot(who, acct, clock){
  const A = await H.computer(who, { build, viewport: { width: 1440, height: 900 }, init: [`window._gcPBEST = { _clock: ${clock} };`] });
  A.acceptConfirm = true;
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 2 && (window._crm.users || []).length >= 5 && window._gcPBEST && window._gcPBEST.savePlan), null, 90000);
  await sleep(8000);
  ok(signed, who + ': signed in');
  return A;
}
const ebRates = A => A.ev(() => window.storage.get('gc_rates_v3').then(r => JSON.parse(r && r.value || '[]')));
const rate = (L, desc) => (L.find(r => r.desc === desc) || {}).cost;

async function pbFrame(A, url){
  await A.ev(u => { let f = document.getElementById('pbt-frame'); if (f) f.remove(); f = document.createElement('iframe'); f.id = 'pbt-frame'; f.setAttribute('data-gc-keep', '1'); f.setAttribute('data-gcnav-ignore', '1'); f.src = u; f.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000;border:0;background:#fff'; document.body.appendChild(f); }, url);
  let fr = null;
  for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = A.page().frames().find(f => /\/planbuilder\//.test(f.url())); if (fr) { try { await fr.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.ebSend, null, { timeout: 30000 }); } catch (e) { fr = null; } } }
  return fr;
}

world();
console.log('== A. PlanBuilder ↔ Estimate Builder (admin)');
const A = await boot('admin', 'u-wesley', WED);
A.page().on('framenavigated', f => { if (f === A.page().mainFrame()) console.log('   (the CRM page navigated: ' + f.url() + ')'); });
A.page().on('framedetached', f => console.log('   (frame detached: ' + f.url() + ')'));
const RING = []; A.page().on('console', m => { RING.push(m.text().slice(0, 220)); if (RING.length > 40) RING.shift(); });
A.page().on('framenavigated', f => { if (f === A.page().mainFrame() && process.env.PBEST_DEBUG) console.log(RING.slice(-25).join('\n')); });
let fr;
try {
  // ── 1. tied to the job, reading the Rate Book through the CRM page
  fr = await pbFrame(A, '/planbuilder/?job=P1');
  ok(!!fr, 'PlanBuilder opens in the CRM page');
  await fr.waitForFunction(() => PlanBuilder.project.crmJob && PlanBuilder.project.crmJob.pid === 'P1', null, { timeout: 20000 }).catch(() => {});
  ok(await fr.evaluate(() => PlanBuilder.project.crmJob && PlanBuilder.project.crmJob.pid === 'P1' && PlanBuilder.project.crmJob.name), 'the plan opened from the job is tied to it (?job=P1)');
  await fr.evaluate(() => PlanBuilder.crmSync(true));
  const st = await fr.evaluate(() => ({ found: PlanBuilder.crm.found, rb: PlanBuilder.crm.counts.rateBook, has: PlanBuilder.crm.byKey.has('rb:lvp plank natural oak|per sf') }));
  ok(st.found && st.rb >= RATES.length && st.has, 'PlanBuilder reads the Estimate Builder Rate Book from the CRM page', st);

  // ── 2. linking
  const auto = await fr.evaluate(() => PlanBuilder.catalog.filter(p => p.crm && ((p.crm.mat && p.crm.mat.auto) || (p.crm.lab && p.crm.lab.auto))).map(p => p.id));
  ok(auto.length >= 1, 'clear matches were linked automatically and marked "check"', auto.slice(0, 8));
  const link = await fr.evaluate(async () => {
    const A = PlanBuilder, oak = A.catalog.find(p => p.id === 'flr-lvp-oak'), paint = A.catalog.find(p => p.id === 'pnt-int-white');
    oak.crm = { mat: { key: 'rb:lvp plank natural oak|per sf' }, lab: { key: 'rb:lvp install labor|per sf' } };
    paint.crm = { mat: { key: 'rb:interior paint material|per sf' }, lab: { key: 'rb:paint interior 2 coats labor|per sf' } };
    A.saveCat(); await A.crmSync(true);
    return { oak: [oak.price, oak.labor], paint: [paint.price, paint.labor] };
  });
  ok(link.oak[0] === 3.1 && link.oak[1] === 1.5 && link.paint[0] === 0.22 && link.paint[1] === 0.8, 'linked products use the Estimate Builder material AND labor prices', link);

  // ── 3. price edit both directions
  await fr.evaluate(() => { const p = PlanBuilder.catalog.find(x => x.id === 'flr-lvp-oak'); p.price = 3.35; PlanBuilder.onPriceTyped(p, 'price'); PlanBuilder.saveCat(); });
  await sleep(1500);
  ok(rate(await ebRates(A), 'LVP plank natural oak') === 3.35, 'a price typed on a linked product in PlanBuilder is saved in the Estimate Builder Rate Book');
  await A.ev(() => window._gcPBEST.setPrice({ key: 'rb:interior paint material|per sf', cost: 0.25 }));   /* the Rate Book edit (same path as the builder's save) */
  await sleep(600);
  await fr.evaluate(() => PlanBuilder.crmSync(true));
  ok(await fr.evaluate(() => PlanBuilder.catalog.find(x => x.id === 'pnt-int-white').price) === 0.25, 'an Estimate Builder price change shows in PlanBuilder');

  // ── 4. online prices: a suggestion, never a change
  const on = await fr.evaluate(async () => {
    const A = PlanBuilder;
    const vct = A.catalog.find(p => p.id === 'ap-dw');                                // a placeholder price: "no price yet"
    const oak = A.catalog.find(p => p.id === 'flr-lvp-oak');                          // the owner's (linked) price
    A.showCRM('ph'); await new Promise(r => setTimeout(r, 1200));
    const txt = (document.querySelector('.crm-win') || document.body).innerText;
    const o = A.onlineFor(vct);
    A.closeModal && A.closeModal();
    return { vct: o && o.material, label: o && A.onlineLabel(o), txt: [(txt.match(/No price yet → \$550\.00/) || [''])[0], (txt.match(/placeholder — enter your price/) || [''])[0], (txt.match(/low confidence — check/) || [''])[0]].join(' | '), vctPrice: vct.price, oakOnline: !!A.onlineFor(oak) };
  });
  ok(on.vct === 550 && /Online · 2026-11-29 · Home Depot/.test(on.label), 'an online material price is found for a product, labeled "Online · date · source"', on.label);
  ok(/No price yet → \$550\.00/.test(on.txt) && /placeholder — enter your price/.test(on.txt), 'a product with no price of its own shows "No price yet → $X"; placeholders are listed', on.txt.slice(0, 300));
  ok(/low confidence — check/.test(on.txt), 'a low-confidence online price says "low confidence — check"');
  const before = await ebRates(A);
  await fr.evaluate(() => { const p = PlanBuilder.catalog.find(x => x.id === 'ap-dw'); PlanBuilder.proposeOnline(p, PlanBuilder.onlineFor(p)); });
  await sleep(1500);
  const pend = await A.ev(() => window._gcPBEST.priceChanges().then(l => l.filter(c => c.type === 'change' && c.kind === 'online' && c.pbProductId === 'ap-dw')));
  ok(pend.length === 1 && pend[0].status === 'pending' && pend[0].newCost === 550 && !!pend[0].target.newRate, '"Use online price" makes a pending 💲 proposal', pend);
  ok(JSON.stringify(before) === JSON.stringify(await ebRates(A)) && await fr.evaluate(() => PlanBuilder.catalog.find(x => x.id === 'ap-dw').price) === on.vctPrice, '…and changes no price before it is approved');

  // ── 5. the plan → an Estimate Builder estimate with the same lines and total
  const made = await fr.evaluate(async () => {
    const m = await import('/planbuilder/js/model.js');
    const A = PlanBuilder, job = A.project.crmJob;
    const p = m.fromTemplate('ranch', A.catalog); p.name = 'Demo ranch plan'; p.crmJob = job;
    p.levels[0].rooms.forEach(r => { r.floorId = 'flr-lvp-oak'; r.wallFinishId = 'pnt-int-white'; });
    p.settings.taxRate = 9.75; p.settings.overheadPct = 10; p.settings.profitPct = 20;
    A.open(p, true);
    const own = A.catalog.find(x => x.id === 'trm-base');
    if (own) { own.labor = 1.1; A.onPriceTyped(own, 'labor'); A.saveCat(); }
    A.refresh(); const r = await A.ebSend(true);
    const t = A.takeoffNow();
    return { r, total: t.totals.grand, lines: t.lines.map(l => ({ key: l.key, name: l.name, qty: l.qty, unit: l.unit, price: l.price, labor: l.labor, ph: l.placeholder || null, src: l.sources })), id: A.project.id, own: own && own.id, ownLabor: own && own.labor };
  });
  ok(made.r && made.r.ok && made.r.est && made.r.est.id === 'est_pb_' + made.id, 'a plan tied to the job made an Estimate Builder estimate', made.r);
  await sleep(1500);
  const est = await A.ev(id => Promise.all([window.storage.get('gc_ests_v2'), window.idbGet('estimates')]).then(([a, b]) => ({ eb: (JSON.parse(a && a.value || '[]')).find(e => e.id === id), crm: (b || []).find(e => e.id === id) })), 'est_pb_' + made.id);
  const E = est.eb || est.crm;
  ok(!!est.eb && !!est.crm, 'it is in the Estimate Builder and in the CRM\'s estimates list');
  ok(E && E.name === 'From PlanBuilder: Demo ranch plan' && E.pid === 'P1' && E.fromPlan === made.id, 'named "From PlanBuilder: <plan>", on job P1, linked to the plan', E && { name: E.name, pid: E.pid });
  const want = made.lines.flatMap(l => [{ k: l.key + '#mat', qty: l.qty, cost: l.price, type: 'material' }].concat(l.labor > 0 || (l.ph && l.ph.labor != null) ? [{ k: l.key + '#lab', qty: l.qty, cost: l.labor, type: 'labor' }] : []));
  const got = (E ? E.lines : []).filter(l => l.pb);
  const same = want.every(w => got.some(g => g.pb.key === w.k && Math.abs(g.qty - w.qty) < 1e-6 && Math.abs(g.cost - w.cost) < 1e-6 && g.type === w.type)) && got.length === want.length;
  ok(same, `the same lines: ${want.length} (material and labor each) with the same quantity, unit price and type`, { want: want.length, got: got.length, miss: want.filter(w => !got.some(g => g.pb.key === w.k)).slice(0, 4) });
  ok(got.every(g => g.desc && g.pb.unit && g.cat) && got.some(g => / — .+: /.test(g.desc)), 'each line has its name, room / area, unit and trade', got.slice(0, 2).map(g => g.desc + ' | ' + g.cat + ' | ' + g.pb.unit));
  ok(E && Math.abs(E.totalCharge - made.total) < 0.01 && Math.abs(made.r.est.total - made.total) < 0.01, `the Estimate Builder total = PlanBuilder's total (${made.total.toFixed(2)})`, E && { eb: E.totalCharge, pb: made.total });
  const plans = H.cget('gc_pb_plans'); const pr = (Array.isArray(plans) ? plans : JSON.parse(plans || '[]')).find(p => p.id === made.id);
  ok(!!pr && pr.pid === 'P1' && pr.data && pr.data.levels && pr.est && pr.est.lines.length === want.length, 'the plan is saved in the CRM cloud (gc_pb_plans) with the job and its estimate', pr && { pid: pr.pid });
  // ── 7. no labor invented
  const labOk = got.filter(g => g.type === 'labor').every(g => g.cost === 0 || [1.5, 0.8, made.ownLabor].includes(g.cost));
  ok(labOk && got.filter(g => g.type === 'labor').length > 0, 'no labor invented: every labor line is a Rate Book labor price or one a person typed', got.filter(g => g.type === 'labor').map(g => g.cost));
  ok(got.some(g => g.pb.needPrice && g.cost === 0), 'a placeholder price is not priced on a job\'s plan ("price needed")');

  // ── 6. person edits in the Estimate Builder are kept; deletes stay deleted; removed plan items are archived
  await A.ev(id => window._gcPBEST.openEstimate(id), 'est_pb_' + made.id);
  await H.waitFor(A, id => { try { return window._gcPBEST.ebReady() && openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === id && lines.length > 0; } catch (e) { return false; } }, 'est_pb_' + made.id, 30000);
  const edited = await A.ev(() => {
    const l = lines.find(x => x.pb && x.pb.part === 'mat' && /LVP/.test(x.desc));
    const d = lines.find(x => x.pb && x.pb.part === 'lab' && /LVP/.test(x.desc));   // its item stays in the plan
    ul(l.id, 'qty', '999');
    dl(d.id); dl(d.id);
    return { key: l.pb.key, del: d.pb.key, delDesc: d.desc };
  });
  ok(!!edited.key, 'a person changes a line\'s quantity and deletes another in the Estimate Builder');
  if (shots) await A.ev(() => { const f = document.getElementById('pbt-frame'); if (f) f.style.display = 'none'; });
  const upd = await fr.evaluate(async () => {
    const A = PlanBuilder, P = A.project, lv = P.levels[0];
    const gone = 'Interior paint'; lv.rooms.forEach(r => { delete r.wallFinishId; });          // an item out of the plan (paint)
    P.extraLines.push({ id: 'xl1', productId: 'flr-lvp-oak', qty: 40, note: 'Closet' });   // a new line
    P.settings.profitPct = 25;                                                                // a changed setting
    A.commit('test change'); const r = await A.ebSend(true);
    return { r, total: A.takeoffNow().totals.grand, gone };
  });
  await sleep(1500);
  const E2 = await A.ev(id => window.storage.get('gc_ests_v2').then(a => (JSON.parse(a && a.value || '[]')).find(e => e.id === id)), 'est_pb_' + made.id);
  const kept = E2.lines.find(l => l.pb && l.pb.key === edited.key);
  ok(kept && String(kept.qty) === '999' && kept.pbEdited && kept.pbEdited.qty, 'after a plan change the line a person changed in the Estimate Builder keeps their value', kept && { qty: kept.qty });
  ok(upd.r.est.kept.some(k => k.fields.includes('qty')), 'PlanBuilder says "changed in Estimate Builder, kept"', upd.r.est.kept);
  ok(!E2.lines.some(l => l.pb && l.pb.key === edited.del) && E2.pbDeleted.some(d => d.key === edited.del), 'a line a person deleted in the Estimate Builder stays deleted', E2.pbDeleted);
  ok(E2.lines.some(l => l.pb && l.pb.key.indexOf('x|xl1') === 0), 'a line added to the plan is added to the estimate');
  ok(E2.pbArchived.some(a => a.archivedAt && new RegExp(upd.gone).test(a.desc)), 'an item taken out of the plan is archived on the estimate (not purged)', E2.pbArchived.map(a => a.desc).slice(0, 4));
  ok(E2.lines.filter(l => l.pb).every(l => l.pb.key === edited.key || l.mult === String(Math.round((1 + 0.35) * 1e4) / 1e4)), 'the new overhead / profit reached every line the person did not change');
  const panel = await fr.evaluate(() => { PlanBuilder.setView('estimate'); return new Promise(r => setTimeout(() => r((document.getElementById('eb-panel') || {}).innerText || ''), 800)); });
  ok(/Changed in Estimate Builder, kept/.test(panel) && /Open in Estimate Builder/.test(panel), 'the Estimate screen shows the kept lines and "Open in Estimate Builder"', panel.slice(0, 300));
  const btn = await A.ev(() => { try { renderSaved(); } catch (e) {} return !!document.querySelector('[data-pb-openplan-id]') || !!document.querySelector('[data-pb-openplan]'); });
  ok(btn, 'the estimate has "📐 Open plan"');
  // totals still match when nothing was changed by a person: a second plan
  const two = await fr.evaluate(async () => {
    const m = await import('/planbuilder/js/model.js');
    const A = PlanBuilder, p = m.fromTemplate('ranch', A.catalog); p.name = 'Demo second plan'; p.crmJob = { pid: 'P2', name: 'Demo Roof Job', kind: 'job' };
    p.levels[0].rooms.forEach(r => { r.floorId = 'flr-lvp-oak'; }); p.settings.taxRate = 9.75; p.settings.overheadPct = 5; p.settings.profitPct = 15; p.settings.estimateLayout = 'room';
    A.open(p, true); const r = await A.ebSend(true); return { r, total: A.takeoffNow().totals.grand };
  });
  ok(two.r && two.r.est && Math.abs(two.r.est.total - two.total) < 0.01, `room-by-room plan: the Estimate Builder total = PlanBuilder's (${two.total.toFixed(2)})`, two.r && two.r.est);

  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    const cdp = await A.ctx.newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await A.ev(() => { const f = document.getElementById('pbt-frame'); if (f) f.style.display = ''; });
    await fr.evaluate(async () => { const l = PlanBuilder.ebPlans ? await PlanBuilder.ebPlans() : []; const r = l.find(x => x.name === 'Demo ranch plan'); if (r) PlanBuilder.openCloudPlan(r); PlanBuilder.setView('estimate'); await PlanBuilder.ebSend(true); });
    await sleep(1500);
    await A.page().screenshot({ path: shots + '/1_planbuilder_estimate.png' });
    await A.ev(() => { const f = document.getElementById('pbt-frame'); if (f) f.style.display = 'none'; });
    await A.ev(id => window._gcPBEST.openEstimate(id), 'est_pb_' + made.id); await sleep(2500);
    await A.ev(() => { const b = document.getElementById('gc-pb-banner'); if (b) b.scrollIntoView(); });
    await A.page().screenshot({ path: shots + '/2_estimate_builder_estimate.png' });
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  }
} catch (e) { ok(false, 'part A ran', String(e && e.stack || e).slice(0, 800)); }

// ═════ B. 💲 Price changes ═════
console.log('== B. 💲 Price changes');
try {
  await A.ev(() => window._gcPBEST.loadOnline(true).then(() => window._gcPBEST.check()));
  await sleep(1500);
  let L = await A.ev(() => window._gcPBEST.priceChanges());
  const batch = L.find(x => x.type === 'batch' && x.kind === 'online' && /^OPB_/.test(x.id));
  const ch = L.filter(x => x.type === 'change' && batch && x.batchId === batch.id);
  ok(!!batch && ch.length >= 30 && ch.every(c => c.status === 'pending'), 'the monthly online prices are one batch of pending proposals', batch && { n: ch.length });
  const vct = ch.find(c => c.name === 'VCT commercial floor tile'), sod = ch.find(c => c.name === 'Sod (Bermuda)'), pav = ch.find(c => c.name === 'Concrete pavers');
  ok(vct && vct.oldCost === 1.6 && vct.newCost === 1.85 && vct.target.key, 'a Rate Book item gets old → new (VCT 1.60 → 1.85)', vct);
  ok(ch.some(c => c.oldCost == null && c.target.newRate), 'an item with no price yet shows "no price yet → $X" (a new Rate Book item)');
  ok(ch.every(c => !/labor/i.test(c.name) || c.target.newRate), 'no proposal changes a labor line');
  const r0 = await ebRates(A);
  ok(rate(r0, 'VCT commercial floor tile') === 1.6 && rate(r0, 'Sod (Bermuda)') === 0.5, 'nothing changed before approval');
  const tasks = await A.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => t.priceBatch));
  const at = tasks.find(t => /_admin$/.test(t.id) && t.priceBatch === batch.id);
  ok(at && at.assignees.includes(mail('u-wesley')) && at.assignees.includes(mail('u-nick')) && !at.assignees.includes(mail('u-office')) && /Monthly prices: \d+ changed \(\d+ up, \d+ down\) — review/.test(at.label), 'admins (by role) get the To-Do "Monthly prices: N changed (X up, Y down) — review"', at);
  ok(at && /Up most:|Down most:/.test(at.note), 'the To-Do has the biggest moves up and down', at && at.note);
  ok(A.fn.some(f => f.name === 'appr-away' && f.body && f.body.op === 'notify' && /Monthly prices/.test(f.body.title || '')), 'the admins get a CRM notice');
  if (shots) {
    const cdp = await A.ctx.newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await A.ev(() => { try { gcEstBuilder.close(); } catch (e) {} window._gcPBEST.openPriceChanges(); }); await sleep(2000);
    await A.page().screenshot({ path: shots + '/3_price_changes_online_prices.png' });
    await A.ev(() => { const o = document.getElementById('gc-pc'); if (o) o.remove(); });
    await A.ev(() => { const f = document.getElementById('pbt-frame'); if (f) f.style.display = ''; });
    await fr.evaluate(async () => { PlanBuilder.showCRM('products'); await new Promise(r => setTimeout(r, 1500)); const q = document.querySelector('#crm-q'); if (q) { q.value = 'vct'; q.dispatchEvent(new Event('input')); } });
    await sleep(800);
    await A.page().screenshot({ path: shots + '/4_planbuilder_price_links.png' });
    await fr.evaluate(() => PlanBuilder.closeModal && PlanBuilder.closeModal());
    await A.ev(() => { const f = document.getElementById('pbt-frame'); if (f) f.style.display = 'none'; });
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  }

  // estimator: sees it, cannot approve before 48 h
  const E = await boot('estimator', 'u-sbiffle', WED + 3600e3);
  try {
    await E.ev(() => window._gcPBEST.check());
    const v = await E.ev(id => ({ view: window._gcPBEST.canView(), role: window._gcPBEST.role() }));
    ok(v.view && v.role === 'estimator', 'an estimator can view 💲 Price changes', v);
    const html = await E.ev(() => { window._gcPBEST.openPriceChanges(); return new Promise(r => setTimeout(() => r(document.getElementById('gc-pc').innerText), 1500)); });
    ok(/VCT commercial floor tile/.test(html) && /Admins decide/.test(html), 'the estimator sees the proposals and "Admins decide" (no approve buttons before 48 h)', html.slice(0, 200));
    const no = await E.ev(id => window._gcPBEST.decide(id, 'approve'), vct.id);
    ok(no && !no.ok, 'an estimator cannot approve before 48 hours', no);
    await E.ev(t => { window._gcPBEST._clock = t; return window._gcPBEST.check(); }, WED + 49 * 3600e3);
    await sleep(1200);
    const ot = await E.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').find(t => /_office$/.test(t.id)));
    ok(ot && ot.assignees.includes(mail('u-office')) && ot.assignees.includes(mail('u-sbiffle')) && !ot.assignees.includes(mail('u-pm')), 'after 48 h without a decision the office and estimators get the To-Do', ot && ot.assignees);
    const yes = await E.ev(id => window._gcPBEST.decide(id, 'approve'), sod.id);
    ok(yes && yes.ok, 'after 48 h an estimator may approve', yes);
    let upC = false; for (let i = 0; i < 40 && !upC; i++) { await sleep(500); const cl = H.cget('gc_price_changes'); upC = (Array.isArray(cl) ? cl : JSON.parse(cl || '[]')).some(c => c.id === sod.id && c.status === 'approved'); }
    ok(upC, 'the estimator\'s decision reaches the cloud');
  } finally { await E.close(); }

  // admin: approve, edit then approve, reject
  await A.ev(t => { window._gcPBEST._clock = t; }, WED + 50 * 3600e3);
  const a1 = await A.ev(id => window._gcPBEST.decide(id, 'approve'), vct.id);
  const a2 = await A.ev(id => window._gcPBEST.decide(id, 'approve', 8.75), pav.id);
  const rj = ch.find(c => c.name === 'Stamped concrete') || ch.find(c => c !== vct && c !== pav && c !== sod);
  const a3 = await A.ev(id => window._gcPBEST.decide(id, 'reject'), rj.id);
  await sleep(1000);
  const r1 = await ebRates(A);
  ok(a1.ok && rate(r1, 'VCT commercial floor tile') === 1.85, 'approve: the Rate Book has the new price (VCT $1.85)');
  ok(a2.ok && rate(r1, 'Concrete pavers') === 8.75, 'edit then approve: the Rate Book has the edited price (pavers $8.75)');
  ok(a3.ok && !r1.some(r => r.desc === rj.name && r.addedFrom === 'price_changes'), 'reject: nothing changes');
  ok(rate(r1, 'LVP install labor') === 1.5 && rate(r1, 'Paint interior 2 coats labor') === 0.8, 'labor untouched');
  L = await A.ev(() => window._gcPBEST.priceChanges());
  const log = L.filter(c => [vct.id, pav.id, rj.id, sod.id].includes(c.id));
  ok(log.length === 4 && log.every(c => c.decided && c.decided.by && c.decided.at) && log.find(c => c.id === pav.id).decided.edited && log.find(c => c.id === rj.id).status === 'rejected', 'every decision is kept: who, when, old → new, edited', log.map(c => [c.name, c.status, c.decided && c.decided.by]));
  await fr.evaluate(() => PlanBuilder.crmSync(true));
  const vctPB = await fr.evaluate(() => { const p = PlanBuilder.catalog.find(x => x.id === 'flr-vct'); return { price: p.price, link: p.crm && p.crm.mat && p.crm.mat.key }; });
  ok(vctPB.price === 1.85 || vctPB.link, 'PlanBuilder follows the approved Estimate Builder price', vctPB);

  // weekend batch waits for Monday
  const wk = await A.ev(async t => {
    window._gcPBEST._clock = t;
    const r = await window._gcPBEST.propose([{ kind: 'online', name: '2x4 stud 8 ft', unit: 'EA', newCost: 4.6, target: { key: 'rb:2x4 stud 8 ft|per unit' }, source: { kind: 'online', store: 'Demo store', date: '2026-11-28' } }], { kind: 'online', label: 'Weekend test' });
    await window._gcPBEST.check();
    const L = await window._gcPBEST.priceChanges(); const b = L.find(x => x.id === r.batchId);
    const t1 = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').some(x => x.priceBatch === r.batchId);
    window._gcPBEST._clock = Date.parse(b.notifyAt) + 3600e3; await window._gcPBEST.check();
    const t2 = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').some(x => x.priceBatch === r.batchId);
    return { notifyAt: b.notifyAt, day: new Date(b.notifyAt).getDay(), hour: new Date(b.notifyAt).getHours(), t1, t2 };
  }, SAT);
  ok(wk.day === 1 && wk.hour === 8 && !wk.t1 && wk.t2, 'a batch that lands on a Saturday notifies Monday 8 AM (the 48 h clock starts then)', wk);

  // a receipt
  const rc = await A.ev(async () => {
    window._gcAUTAI = window._gcAUTAI || {};
    window._gcAUTAI.readReceipt = () => Promise.resolve({ vendor: 'Demo Lumber Yard', date: '2026-11-27', total: 51, lineItems: [{ name: '2x4 stud 8 ft', price: 4.4, qty: 10 }, { name: 'Construction adhesive tube', price: 7.1, qty: 1 }] });
    const rows = await window._gcPBEST.receiptRows(await window._gcAUTAI.readReceipt());
    const r = await window._gcPBEST.postReceipt(rows, { vendor: 'Demo Lumber Yard', date: '2026-11-27', fileName: 'receipt.jpg' });
    const L = await window._gcPBEST.priceChanges();
    const c = L.filter(x => x.batchId === r.batchId);
    return { rows: rows.map(x => [x.name, x.pick]), c };
  });
  const stud = rc.c.find(c => c.name === '2x4 stud 8 ft');
  ok(stud && stud.kind === 'receipt' && stud.oldCost === 4.25 && stud.newCost === 4.4 && stud.source.vendor === 'Demo Lumber Yard', 'a receipt line matched to its Rate Book item becomes a proposal ("Receipt · vendor · date")', rc);
  ok(rc.c.some(c => c.name === 'Construction adhesive tube' && c.target.newRate), 'a receipt line with no match is proposed as a new item');
  const ap = await A.ev(id => window._gcPBEST.decide(id, 'approve', 4.45), stud.id);
  await sleep(800);
  ok(ap.ok && rate(await ebRates(A), '2x4 stud 8 ft') === 4.45, 'the admin approves it right there (edited to $4.45): the Rate Book has it');
  await fr.evaluate(() => PlanBuilder.crmSync(true));
  ok(await fr.evaluate(() => PlanBuilder.crm.byKey.get('rb:2x4 stud 8 ft|per unit').cost) === 4.45, '…and PlanBuilder has it');
  ok(rate(await ebRates(A), 'LVP install labor') === 1.5, 'labor still untouched');
} catch (e) { ok(false, 'part B ran', String(e && e.stack || e).slice(0, 800)); }

const errs = A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 6));
await A.close();
console.log(`\nPBEST: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
