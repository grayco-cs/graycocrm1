// test_ESTLAG.mjs <build-dir> — patch ESTLAG (owner 12/3, iPhone, 📐 Estimates → Estimate tab, a new blank estimate):
// "Lagging not working and the autosave is skipping" — and the page was wider than the phone (Customer/GC, Date, Job type cut off).
// Offline harness (harness_N), made-up people / jobs / prices; nothing leaves this computer.
// An iPhone (390 x 844, touch, iPhone user agent), office-sized data (400 jobs, 150 estimates of 25 lines), the CPU slowed 4x
// (a phone is slower than this computer). A new blank estimate; a person types the job name (55 keys, 180 ms apart).
//   1. typing stays responsive: each key reaches the screen fast (median < 80 ms, p90 < 200 ms) and no long task over ~200 ms
//      while typing; the background loops wait while the builder is worked in (PBQUIET's gate) and come back after;
//   2. autosave while typing: the open tabs are saved every few seconds (not only after typing stops), the recovery copy too,
//      and "Saved ✓" shows; the last save has the whole name;
//   3. no horizontal overflow on the Estimate tab: the builder page is the screen's width, nothing past the right edge;
//   4. AWARDSUB: an estimate with trade lines on a job shows the "👷 Subs:" chips; typing does not redraw them per key
//      and they do not loop; ESTOPENRACE: a newer drafts copy (_gcReloadEstimatorData) keeps the opened estimate;
//   5. no page errors, no blocking dialogs.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_ESTLAG.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const THR = +(process.env.ESTLAG_CPU || 4);
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const L = (id, desc, cost, qty, type, cat) => ({ id, desc, cost, qty, type, cat, mult: 'type' });
const E1 = { id: 'E1', name: 'Demo Gym — by hand', num: 'G-1', gc: 'Demo Client A', client: 'Demo Client A', estimator: 'Demo Estimator', date: '2026-11-20', status: 'Draft', pid: 'P1', jobId: 'P1',
  createdAt: ago(8), savedAt: ago(5), updatedAt: ago(5), _isDraft: false, source: 'estimate_builder',
  lines: [L('a1', 'Flooring — gym floor by sub', 9000, 1, 'sub', 'Flooring'), L('a2', 'Electrical — rough + trim by sub', 4000, 1, 'sub', 'Electrical'), L('a3', 'Interior paint', 50, 10, 'labor', 'Paint')],
  scope: { text: 'Gym by hand', inc: '', exc: '', notes: '' }, jobMult: 'mat', totalCost: 13500, totalCharge: 18000 };
const DRAFT = { slotId: 'dS1', label: 'Draft porch', lines: [L('d1', 'Porch framing labor', 60, 10, 'labor', 'Framing')], scope: { text: '', inc: '', exc: '', notes: '' }, jobMult: 'mat', ovrMult: 1.5, useOvr: false,
  fields: { name: 'Draft porch', gc: 'Demo Walk-in', num: '', estimator: 'Demo Estimator', status: 'Draft' } };

function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true }]);
  const P = [{ id: 'P1', po: 'PO-1001', autoPO: 'D101', name: 'Demo Gym Job', client: 'Demo Client A', address: '1 Demo St', type: 'Commercial', pm: 'Wesley Johnson', status: 'estimating', contract: 0, subs: [], createdAt: ago(30), updatedAt: ago(2) }];
  for (let i = 2; i < 400; i++) P.push({ id: 'P' + i, po: 'PO-' + (1000 + i), autoPO: 'D' + (100 + i), name: 'Demo Job ' + i, client: 'Demo Client ' + i, address: i + ' Demo St', pm: 'Wesley Johnson', status: i % 3 ? 'active' : 'complete', contract: 1000 + i, createdAt: ago(60), updatedAt: ago(3) });
  H.cset('projects', P); H.cset('leads', []); H.cset('schedule', []);
  H.cset('vendors', [{ id: 'SUBflr', name: 'Demo Floors', company: 'Demo Floors', isSub: true, trade: 'Flooring' }, { id: 'SUBel', name: 'Demo Electric', company: 'Demo Electric', isSub: true, trade: 'Electrical' }]);
  const EST = [E1];
  for (let i = 0; i < 150; i++) EST.push({ id: 'EX' + i, name: 'Demo Est ' + i, gc: 'Demo Client ' + i, pid: 'P' + (2 + i), status: 'Draft', savedAt: ago(i % 40 + 1), updatedAt: ago(i % 40 + 1), createdAt: ago(50), _isDraft: false, source: 'estimate_builder',
    lines: Array.from({ length: 25 }, (_, k) => L('l' + i + '_' + k, 'Line item ' + k, 10 + k, 5, k % 3 ? 'material' : 'labor', ['Tile', 'Paint', 'Flooring', 'Framing'][k % 4])), scope: { text: 'x'.repeat(400) }, jobMult: 'mat', totalCost: 1000, totalCharge: 1500 });
  H.cset('estimates', EST); H.cset('__est__gc_ests_v2', JSON.stringify(EST));
  H.cset('__est__gc_rates_v3', JSON.stringify([{ id: 'r1', desc: 'Porcelain tile', cost: 4, unit: 'per SF', cat: 'Tile', type: 'material' }]));
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1';
const INIT = `(() => {
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', ${JSON.stringify(IPHONE)}); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5);
  const P = window.__el = { lt: [], key: [], slots: [], rec: [], NMO: MutationObserver };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  document.addEventListener('keydown', () => { const t0 = performance.now(); requestAnimationFrame(() => setTimeout(() => P.key.push(Math.round(performance.now() - t0)), 0)); }, true);
  const si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { try { if (k === 'gc_builder_slots') P.slots.push([Math.round(performance.now()), String(v)]); if (k === 'gc_est_recovery') P.rec.push([Math.round(performance.now()), String(v)]); } catch (e) {} return si.apply(this, arguments); };
})()`;

world();
const A = await H.computer('phone', { build, mobile: true, init: INIT });
try {
  ok(await H.signIn(A, mail('u-wesley'), 30000), 'the owner signs in on an iPhone');
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 400 && window.gcEstBuilder && window._gcEST3 && typeof window._setView === 'function'), null, 90000);
  await sleep(4000);
  /* 📐 Estimates → + New estimate (the Estimate tab of a new blank estimate) */
  await A.ev(() => window._setView('estimates')); await sleep(1500);
  await A.ev(() => window._setView('estbuilder')); await sleep(1500);
  /* 📐 Estimates' list (EST3) comes up over the builder a moment after it opens: + New estimate there, until the
     builder's Estimate tab stays on screen */
  const vis = () => A.ev(() => !!(document.getElementById('ej-name') || {}).offsetParent);
  let shown = false;
  for (let k = 0; k < 6 && !shown; k++) {
    await H.waitFor(A, () => !!(document.getElementById('gc-est-overlay') || {}).className && /gc-est3/.test(document.getElementById('gc-est-overlay').className), null, 15000);
    if (!(await vis())) await A.ev(() => window._gcEST3.newEst('', { full: true }));   /* the full builder is under ⋯ More now (＋ New estimate = the simple one, QELINES) */
    await sleep(3000); shown = await vis(); if (shown) { await sleep(3000); shown = await vis(); }
  }
  ok(shown, 'a new blank estimate: Job / Project name is on screen (and stays)');
  console.log('== 3. the width');
  const wd = await A.ev(() => {
    const W = innerWidth, ov = document.getElementById('gc-est-overlay'), b = ov.getBoundingClientRect();
    const past = [...ov.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && e.offsetParent && !e.closest('.tabs'); }).slice(0, 8).map(e => (e.id || e.tagName) + ':' + Math.round(e.getBoundingClientRect().right));
    const f = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; };
    return { W, ov: [Math.round(b.left), Math.round(b.right)], doc: document.documentElement.scrollWidth, past, gc: f('ej-gc'), date: f('ej-date'), type: f('ej-type') };
  });
  ok(wd.ov[1] <= wd.W + 1 && wd.doc <= wd.W, 'the builder page is the phone\'s width (not its content\'s)', wd);
  ok(!wd.past.length, 'nothing on the Estimate tab past the right edge', wd.past);
  ok(['gc', 'date', 'type'].every(k => wd[k] && wd[k][1] <= wd.W), 'Customer / GC, Date and Job type are on screen', wd);

  console.log('== 1. typing on a slow phone');
  const page = A.page(); const cdp = await A.ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await A.ev(() => { const P = window.__el; P.key = []; P.slots = []; P.rec = []; P.t0 = Math.round(performance.now()); });
  await page.tap('#ej-name');
  const NAME = 'Brinkley Elementary gym floor replacement and bleachers';
  await page.keyboard.type(NAME, { delay: 180 });
  const gate = await A.ev(() => { try { const s = window.__gcPBQuiet.state(); return { on: s.nowOn, parked: s.parked }; } catch (e) { return null; } });
  await A.ev(() => { window.__el.t1 = Math.round(performance.now()); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await sleep(7000);
  const r = await A.ev(() => { const P = window.__el; return { t0: P.t0, t1: P.t1, keys: P.key.slice(), lt: P.lt.filter(x => x[0] >= P.t0 && x[0] <= P.t1), slots: P.slots.map(x => [x[0], (JSON.parse(x[1]).slots || []).map(s => (s.fields || {}).name || '').join('|')]), rec: P.rec.map(x => [x[0], Object.values(JSON.parse(x[1])).map(s => s.name).join('|')]), name: document.getElementById('ej-name').value, banner: (document.getElementById('gc-rp-saved') || {}).textContent || '', gate: (() => { try { const s = window.__gcPBQuiet.state(); return { on: s.nowOn, parked: s.parked }; } catch (e) { return null; } })() }; });
  const ks = r.keys.slice().sort((a, b) => a - b), p90 = ks[Math.floor(ks.length * 0.9)], kmax = ks[ks.length - 1], ltMax = Math.max(0, ...r.lt.map(x => x[1]));
  console.log('    keys: n ' + ks.length + ', median ' + ks[ks.length >> 1] + ' ms, p90 ' + p90 + ' ms, worst ' + kmax + ' ms; long tasks while typing: ' + r.lt.length + ', worst ' + ltMax + ' ms (CPU ' + THR + 'x slower)');
  ok(r.name === NAME, 'every key landed in the field', r.name);
  ok(ks.length >= 50 && ks[ks.length >> 1] < 80 && p90 < 200 && kmax < 400, 'each key reaches the screen fast (median < 80 ms, p90 < 200 ms, worst < 400 ms)', { p90, kmax, median: ks[ks.length >> 1] });
  ok(ltMax < 250, 'no long task over ~200 ms while typing (< 250 ms on the 4x-slowed CPU)', r.lt.filter(x => x[1] >= 150));
  ok(gate && gate.on && gate.parked > 0, 'while the builder is worked in, the background loops wait (PBQUIET gate)', gate);
  ok(r.gate && !r.gate.on && r.gate.parked === 0, '… and come back once typing stops', r.gate);

  console.log('== 2. autosave while typing');
  const during = r.slots.filter(x => x[0] < r.t1), recDuring = r.rec.filter(x => x[0] < r.t1);
  const gaps = during.map((x, i) => i ? x[0] - during[i - 1][0] : x[0] - r.t0);
  console.log('    open-tabs saves while typing: ' + during.length + ' (' + gaps.join(', ') + ' ms apart); recovery copies: ' + recDuring.length);
  ok(during.length >= 3 && Math.max(...gaps.slice(1)) < 5000, 'the open tabs are saved every few seconds WHILE typing (not only when it stops)', { during: during.map(x => [x[0] - r.t0, x[1].slice(0, 40)]) });
  ok(recDuring.length >= 3, 'the recovery copy is written every few seconds while typing', recDuring.map(x => [x[0] - r.t0, x[1].slice(0, 40)]));
  ok(during.length >= 2 && during[during.length - 1][1].length > during[0][1].length, 'each save has more of the name than the one before', during.map(x => x[1].length));
  ok(r.slots.length && r.slots[r.slots.length - 1][1].indexOf(NAME) >= 0 && r.rec.length && r.rec[r.rec.length - 1][1].indexOf(NAME) >= 0, 'the last save has the whole name', { s: r.slots.slice(-1), c: r.rec.slice(-1) });
  ok(!/autosave|saved|not sent/i.test(r.banner || ''), 'nothing about saving shows while it saves (owner 12/22)', r.banner);

  console.log('== 4. AWARDSUB chips and ESTOPENRACE');
  await A.ev(() => window._gcEST3.open('E1'));
  const held = await H.waitFor(A, () => { try { return lines.length === 3 && openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === 'E1'; } catch (e) { return false; } }, null, 20000);
  ok(!!held, 'the estimate on the job opens in the builder', await A.ev(() => { try { return { n: lines.length, est: openSlots[activeSlot]._savedEstId }; } catch (e) { return e.message; } }));
  const chips = await H.waitFor(A, () => { const s = document.getElementById('gc-aws-strip'); return s && s.offsetParent ? [...s.querySelectorAll('[data-aws="pick"]')].map(b => b.getAttribute('data-t')) : null; }, null, 20000);
  ok(chips && chips.indexOf('Flooring') >= 0 && chips.indexOf('Electrical') >= 0, 'the "👷 Subs:" chip strip shows a chip per trade (AWARDSUB)', chips);
  await A.ev(() => { const P = window.__el; P.stripN = 0; P.stripW = []; const s = document.getElementById('gc-aws-strip');
    const o = new P.NMO(ms => { ms.forEach(m => { const hit = m.target === s || [...m.addedNodes, ...m.removedNodes].some(n => n.id === 'gc-aws-strip'); if (hit) { P.stripN++; P.stripW.push(m.target.id || m.target.tagName); } }); });
    o.observe(s, { childList: true }); o.observe(s.parentNode, { childList: true }); });
  await page.tap('#ej-name'); await page.keyboard.press('End'); await page.keyboard.type(' v2', { delay: 150 }); await sleep(4000);
  const sn = await A.ev(() => ({ n: window.__el.stripN, w: window.__el.stripW, here: !!document.getElementById('gc-aws-strip') }));
  ok(sn.here && sn.n <= 2, 'typing does not redraw the chip strip per key, and it does not loop', sn);
  /* a newer drafts copy from the cloud keeps the opened estimate (ESTOPENRACE) */
  await A.ev(async d => { await window.storage.set('gc_builder_slots', JSON.stringify({ slots: [d], active: 0, ts: Date.now() + 1e7 }), true); window.__GC_IS_ACTIVE__ = false; window.__GC_IS_TYPING__ = false; await window._gcReloadEstimatorData(); }, DRAFT);
  await sleep(1000);
  const st = await A.ev(() => { try { return { est: openSlots[activeSlot]._savedEstId, n: lines.length, slots: openSlots.map(x => (x._savedEstId || x.slotId) + ':' + (x.lines || []).length) }; } catch (e) { return { err: e.message }; } });
  ok(st.est === 'E1' && st.n === 3 && st.slots.includes('dS1:1'), 'a newer drafts copy from the cloud: the opened estimate stays, the draft beside it (ESTOPENRACE)', st);
  const chips2 = await A.ev(() => { const s = document.getElementById('gc-aws-strip'); return s ? s.querySelectorAll('[data-aws="pick"]').length : 0; });
  ok(chips2 >= 2, 'the chip strip is still there after it', chips2);

  console.log('== 5.');
  ok(!A.errs.length, 'no page errors', A.errs);
  ok(!A.dialogs.length, 'no blocking dialogs', A.dialogs);
} finally { await A.close(); }

console.log(`\nESTLAG ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
