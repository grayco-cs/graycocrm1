// test_ESTOPENRACE.mjs <build-dir> — patch ESTOPENRACE: an estimate opened as the first thing must not come up blank.
// The Estimate Builder's first-open init() is made slow on purpose (its read of the saved drafts answers 2.5 s late), as on a loaded machine.
// Offline harness (harness_N), made-up people / jobs / prices; nothing leaves this computer.
//   1. _gcEST3.open(<estimate>) as the first action: its lines stay loaded after init() ends; the saved drafts come back beside it;
//   2. the builder opened with no estimate: the saved drafts restore exactly as before;
//   3. a newer drafts copy from the cloud (_gcReloadEstimatorData) keeps the opened estimate too;
//   4. no page errors, no blocking dialogs.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_ESTOPENRACE.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const L = (id, desc, cost, qty, type, cat) => ({ id, desc, cost, qty, type, cat, mult: 'type' });
const E1 = { id: 'E1', name: 'Demo Bath — by hand', num: 'B-1', gc: 'Demo Client A', client: 'Demo Client A', estimator: 'Demo Estimator', date: '2026-11-20', status: 'Draft', pid: 'P1', jobId: 'P1',
  createdAt: ago(8), savedAt: ago(5), updatedAt: ago(5), _isDraft: false, source: 'estimate_builder',
  lines: [L('a1', 'Tile install labor', 9, 120, 'labor', 'Tile'), L('a2', 'Porcelain tile', 4, 130, 'material', 'Tile'), L('a3', 'Plumbing rough-in', 1800, 1, 'sub', 'Plumbing')],
  scope: { text: 'Bath by hand', inc: '', exc: '', notes: '' }, jobMult: 'mat', totalCost: 4400, totalCharge: 7000 };
const DRAFT = { slotId: 'dS1', label: 'Draft porch', lines: [L('d1', 'Porch framing labor', 60, 10, 'labor', 'Framing')], scope: { text: '', inc: '', exc: '', notes: '' }, jobMult: 'mat', ovrMult: 1.5, useOvr: false,
  fields: { name: 'Draft porch', gc: 'Demo Walk-in', num: '', estimator: 'Demo Estimator', status: 'Draft' } };

function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-1001', autoPO: 'D101', name: 'Demo Bath Remodel', client: 'Demo Client A', address: '1 Demo St', type: 'Residential Reno', pm: 'Wesley Johnson', status: 'active', contract: 7000, createdAt: ago(30), updatedAt: ago(2) }]);
  H.cset('leads', []);
  H.cset('__est__gc_rates_v3', JSON.stringify([{ id: 'r1', desc: 'Porcelain tile', cost: 4, unit: 'per SF', cat: 'Tile', type: 'material' }]));
  H.cset('__est__gc_ests_v2', JSON.stringify([E1]));
  H.cset('estimates', [E1]);
}
/* before the builder's first open: the saved drafts on disk, and init()'s read of them slow (a loaded machine) */
const prime = A => A.ev(async d => {
  const payload = JSON.stringify({ slots: [d], active: 0, ts: Date.now() - 60000 });
  try { localStorage.setItem('gc_builder_slots', payload); } catch (e) {}
  try { await window.storage.set('gc_builder_slots', payload, true); } catch (e) {}
  const o = window._gcEstInitFn; window.__initDone = 0;
  /* init() reads the drafts as they were on disk, then answers late (2.5 s): the estimate is opened and saved meanwhile */
  const g = window.storage.get; let first = true;
  window.storage.get = function(k){ if (k === 'gc_builder_slots' && first) { first = false; return new Promise(r => setTimeout(() => r({ value: payload, key: '__est__' + k }), 2500)); } return g.apply(this, arguments); };
  window._gcEstInitFn = function(){ return Promise.resolve(o.apply(this, arguments)).then(() => { window.__initDone = Date.now(); }, () => { window.__initDone = -1; }); };
  return { inited: !!(window.gcEstBuilder && window.gcEstBuilder._inited), fn: typeof o };
}, DRAFT);
const state = A => A.ev(() => { try { const sl = openSlots[activeSlot]; return { n: lines.length, est: sl && sl._savedEstId || '', name: (document.getElementById('ej-name') || {}).value || '', slots: openSlots.map(x => (x._savedEstId || x.slotId) + ':' + (x.lines || []).length), sess: (window._gcEST3.status().session || {}).id || '' }; } catch (e) { return { err: e.message }; } });
async function boot(who, acct){
  const A = await H.computer(who, { build, viewport: { width: 1440, height: 900 } });
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.estimates || []).length >= 1 && window._gcEST3 && typeof window._gcEstInitFn === 'function'), null, 90000);
  await sleep(3000);
  ok(signed, who + ': signed in');
  return A;
}

world();
console.log('== 1. an estimate opened as the first thing (init() slow)');
const A = await boot('admin', 'u-wesley');
try {
  const pr = await prime(A);
  ok(!pr.inited && pr.fn === 'function', 'the builder has not been opened yet (its init() still to run)', pr);
  await A.ev(() => window._gcEST3.open('E1'));
  const early = await H.waitFor(A, () => { try { return lines.length > 0 && !window.__initDone; } catch (e) { return false; } }, null, 15000);
  ok(early, 'the estimate loaded before init() ended (the race is set up)', await state(A));
  await H.waitFor(A, () => !!window.__initDone, null, 30000); await sleep(1500);
  let st = await state(A);
  ok(st.est === 'E1' && st.n === 3 && /Demo Bath/.test(st.name) && st.sess === 'E1', 'after init() ends: still the estimate, its 3 lines, its name — not a blank "Estimate 1"', st);
  ok(st.slots.includes('dS1:1'), 'the saved draft came back beside it (a tab of its own)', st.slots);
  ok(!st.slots.some(x => /^s1:0$/.test(x)), 'no blank "Estimate 1" tab left behind', st.slots);
  await sleep(3000); st = await state(A);
  ok(st.est === 'E1' && st.n === 3, 'still loaded 3 s later', st);
  // 3. a newer drafts copy from the cloud
  await A.ev(async d => { await window.storage.set('gc_builder_slots', JSON.stringify({ slots: [d], active: 0, ts: Date.now() + 1e7 }), true); window.__GC_IS_ACTIVE__ = false; window.__GC_IS_TYPING__ = false; await window._gcReloadEstimatorData(); }, DRAFT);
  await sleep(800); st = await state(A);
  ok(st.est === 'E1' && st.n === 3 && st.slots.includes('dS1:1'), 'a newer drafts copy from the cloud: the opened estimate stays (drafts beside it)', st);
  ok(!A.errs.length, 'no page errors', A.errs);
  ok(!A.dialogs.length, 'no blocking dialogs', A.dialogs);
} finally { await A.close(); }

world();
console.log('== 2. the builder opened with no estimate: the drafts restore as before');
const B = await boot('admin, a second computer', 'u-wesley');
try {
  await prime(B);
  await B.ev(() => window.gcEstBuilder.open());
  await H.waitFor(B, () => !!window.__initDone, null, 30000); await sleep(1500);
  const st = await state(B);
  ok(st.slots.length === 1 && st.slots[0] === 'dS1:1' && st.n === 1 && st.name === 'Draft porch', 'the saved draft is the open tab with its line (unchanged)', st);
  ok(!B.errs.length, 'no page errors', B.errs);
} finally { await B.close(); }

console.log(`\nESTOPENRACE ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
