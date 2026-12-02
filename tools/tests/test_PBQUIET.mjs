// test_PBQUIET.mjs <build-dir> — patch PBQUIET (owner 12/2: "PlanBuilder is lagging badly"). Offline harness, the invented
// LEADPERF world (made-up people / jobs), nothing leaves this computer.
//   PlanBuilder is a same-origin frame in the CRM's 📐 tab: one main thread for both. While the 📐 tab is up the CRM's
//   background loops are parked (tools/patch_PBQUIET.py); leaving runs them once.
//   A. desktop 1530 px, the 📐 tab with the job's plan, sitting idle (after the tab-change sync has settled), a 60 s profile:
//      1. no long task over 50 ms; 2. the CRM page's own JavaScript under 30 ms per second (the total is printed);
//      3. the gate is on (loops parked).
//   B. a plan edit on the 📐 tab is saved to the cloud (gc_pb_plans) within seconds — saves are not held.
//   B2. the CRM's Estimate Builder opened over PlanBuilder (📋) is a CRM screen: the gate is off while it is open.
//   C. leaving the tab runs the deferred work: the To-Do badge, taken off while on the 📐 tab, stays off there (paused) and
//      is back within seconds of leaving; every parked loop restarted.
//   D. iPhone 13 (390 px): the 📐 tab's 2D plan pane is taller than 300 px (it was 0 px).
//   E. no page errors.
// PBQ_SECS (default 60) = the idle profile's length.
import { pathToFileURL } from 'url';
import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const LP = await import(pathToFileURL(path.join(path.dirname(new URL(import.meta.url).pathname), 'leadperf_world.mjs')).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_PBQUIET.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep, SECS = +(process.env.PBQ_SECS || 60);
const LT = `(()=>{ if (window.__lt2) return; const L = window.__lt2 = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => L.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); } catch (e) {} })();`;
const JOB = { id: 'P1', po: 'PO-1', name: 'Demo Plan Job', client: 'Demo Client', status: 'Active', updatedAt: new Date().toISOString() };
const ADMIN = Object.keys(H.ACCOUNTS)[0];
const world = async () => {
  const snap = await LP.settled(H, build, 7, process.env.LEADPERF_CACHE || path.dirname(HARNESS));
  const projects = (snap.projects || []).concat([JOB]); H.cset('projects', projects);
};
/* a person closes the CRM's pop-ups that cover PlanBuilder (the invented world's schedule asks "No job linked" once) */
const clearOver = (A) => A.ev(() => { const f = document.querySelector('#gc-pb-mount iframe'); if (!f) return 0; const r = f.getBoundingClientRect(); let n = 0; for (const [fx, fy] of [[.5, .5], [.3, .5], [.7, .5], [.5, .3], [.5, .7]]) { for (let k = 0; k < 6; k++) { const e = document.elementFromPoint(r.left + r.width * fx, Math.max(r.top, 0) + (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * fy); if (!e || e === f || f.contains(e)) break; let x = e; while (x.parentElement && x.parentElement !== document.body) x = x.parentElement; if (x.contains(f)) break; x.style.display = 'none'; n++; } } return n; });
const toPB = async (A) => {
  const p = A.page();
  await A.ev(j => { sessionStorage.setItem('grayco_openpid', j); window._setView('planbuilder'); }, 'P1');
  let fr = null; for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = p.frames().find(f => /\/planbuilder\//.test(f.url())); }
  if (fr) await fr.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.plan, null, { timeout: 60000 });
  await clearOver(A);
  return fr;
};

/* ── A. desktop, idle on the 📐 tab ── */
console.log('A. desktop 1530 px, PlanBuilder idle in the 📐 tab');
await world();
const A = await H.computer('desk', { build, viewport: { width: 1530, height: 860 }, init: [LT] });
await H.signIn(A, ADMIN, 25000);
await sleep(8000);
const p = A.page();
const badge0 = await A.ev(() => document.querySelectorAll('.gc-td-nb').length);
const fr = await toPB(A);
ok(!!fr, 'PlanBuilder opens in the 📐 tab');
await sleep(25000);   /* the tab change's own sync (and the one after its 20 s gap) */
await clearOver(A); await sleep(1000);
const cdp = await A.ctx.newCDPSession(p);
await cdp.send('Performance.enable');
const task = async () => ((await cdp.send('Performance.getMetrics')).metrics.find(x => x.name === 'TaskDuration') || {}).value || 0;
await A.ev(() => { window.__lt2.length = 0; });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
const t0 = Date.now(), c0 = await task();
await sleep(SECS * 1000);
const c1 = await task(), secs = (Date.now() - t0) / 1000;
const { profile } = await cdp.send('Profiler.stop');
const lts = await A.ev(() => window.__lt2.slice());
const nodes = new Map(profile.nodes.map(n => [n.id, n])), par = new Map();
profile.nodes.forEach(n => (n.children || []).forEach(c => par.set(c, n.id)));
const memo = new Map();
const isCrm = id => { if (memo.has(id)) return memo.get(id); let x = id, r = false; while (x != null) { const u = nodes.get(x).callFrame.url; if (u) { r = !/\/planbuilder\//.test(u); break; } x = par.get(x); } memo.set(id, r); return r; };
let crmUs = 0; profile.samples.forEach((s, i) => { if (isCrm(s)) crmUs += profile.timeDeltas[i] || 0; });
const crmMs = Math.round(crmUs / 1000 / secs), allMs = Math.round((c1 - c0) * 1000 / secs);
const pq = await A.ev(() => window.__gcPBQuiet && window.__gcPBQuiet.state());
console.log('   idle ' + Math.round(secs) + ' s: CRM JS ' + crmMs + ' ms/s, whole page CPU ' + allMs + ' ms/s, long tasks ' + lts.length + (lts.length ? ' (worst ' + Math.max(...lts) + ' ms)' : '') + ', parked loops ' + (pq && pq.parked));
ok(lts.filter(d => d > 50).length === 0, 'no long task over 50 ms while PlanBuilder sits idle', lts);
ok(crmMs < 30, 'the CRM page uses under 30 ms of CPU per second (JavaScript)', { crmMs, allMs });
ok(!!(pq && pq.on && pq.parked > 50), 'the background work gate is on: the screen / badge / sweep loops are parked', pq && { on: pq.on, parked: pq.parked, heldT: pq.heldT });

/* ── B. a plan edit on the 📐 tab is saved ── */
console.log('B. a save on the 📐 tab goes out');
const w0 = H.writes.length;
await fr.evaluate(() => { const L = PlanBuilder.level; if (!L.rooms.length) PlanBuilder.plan.makeRectRoom({ x: 0, y: 0, w: 12, h: 10 }); else { const r = L.rooms[0]; r.points = r.points.map(q => ({ x: q.x + 0.5, y: q.y })); PlanBuilder.commit('Move'); } });
const tSave = Date.now(); let saved = null;
for (let i = 0; i < 60 && !saved; i++) { await sleep(250); saved = H.writes.slice(w0).find(w => w.key === 'gc_pb_plans'); }
ok(!!saved, 'the plan edit reached the cloud (gc_pb_plans) while the 📐 tab is up', { ms: saved ? saved.at - tSave : null, keys: H.writes.slice(w0).map(w => w.key) });
ok(!!saved && saved.at - tSave < 8000, 'within 8 s (not held for the gate)', saved && { ms: saved.at - tSave });

/* ── B2. the CRM's Estimate Builder opened over PlanBuilder (📋 button) is a CRM screen: its loops run ── */
console.log('B2. the Estimate Builder over PlanBuilder runs as usual');
const ebOpen = await fr.evaluate(() => { const b = document.querySelector('#btn-pbm-eb'); if (!b) return 'no 📋 button'; b.click(); return true; });
let gateEB = null; for (let i = 0; i < 60; i++) { await sleep(250); gateEB = await A.ev(() => ({ open: !!(window._gcPBMANUAL && window._gcPBMANUAL.isOpen()), on: window.__gcPBQuiet ? window.__gcPBQuiet.state().on : null })); if (gateEB.open && gateEB.on === false) break; }
ok(ebOpen === true && gateEB.open && gateEB.on === false, 'with the Estimate Builder open over PlanBuilder the gate is off (its timers run)', { ebOpen, gateEB });
await A.ev(() => { try { window._gcPBMANUAL.closeBuilder(); } catch (e) {} });
let gateBack = null; for (let i = 0; i < 20; i++) { await sleep(250); gateBack = await A.ev(() => window.__gcPBQuiet ? window.__gcPBQuiet.state().on : null); if (gateBack) break; }
ok(gateBack === true, 'closing it puts the gate back on', { gateBack });

/* ── C. leaving runs the deferred work ── */
console.log('C. leaving the 📐 tab runs the deferred work');
await A.ev(() => document.querySelectorAll('.gc-td-nb').forEach(b => b.remove()));
await sleep(6000);
const offOnPB = await A.ev(() => document.querySelectorAll('.gc-td-nb').length);
const tLeave = Date.now();
await A.ev(() => window._setView('dashboard'));
let back = 0; for (let i = 0; i < 40 && !back; i++) { await sleep(250); back = await A.ev(() => document.querySelectorAll('.gc-td-nb').length); }
const backMs = Date.now() - tLeave;
await sleep(2000);
const pq2 = await A.ev(() => window.__gcPBQuiet ? window.__gcPBQuiet.state() : {});
if (badge0) {
  ok(offOnPB === 0, 'on the 📐 tab the To-Do badge count is paused (a badge taken off stays off)', { offOnPB });
  ok(back > 0 && backMs < 10000, 'leaving the tab brings the To-Do badge back within seconds', { back, backMs });
} else ok(false, 'the invented world gives this person a To-Do badge to watch', { badge0 });
ok(!pq2.on && pq2.parked === 0 && pq2.flushed > 0, 'every parked loop restarted and the held work ran once', { on: pq2.on, parked: pq2.parked, flushes: pq2.flushes, flushed: pq2.flushed });
ok(A.errs.length === 0, 'no page errors (desktop)', A.errs.slice(0, 5));
await A.close();

/* ── D. iPhone 13 ── */
console.log('D. iPhone 13: the 2D plan pane has a usable height');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADMIN].name, email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [JOB]);
const P = await H.computer('iphone', { build, mobile: true, viewport: { width: 390, height: 844 } });
await H.signIn(P, ADMIN, 25000);
await sleep(5000);
const pf = await toPB(P);
ok(!!pf, 'PlanBuilder opens in the 📐 tab on the phone');
if (pf) {
  await sleep(2500);
  const r = await pf.evaluate(() => { const b = document.querySelector('#plan').getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width), canvasH: Math.round(PlanBuilder.plan.h) }; });
  ok(r.h > 300 && r.canvasH > 300, 'the 2D plan pane is taller than 300 px on an iPhone 13', r);
}
ok(P.errs.length === 0, 'no page errors (iPhone)', P.errs.slice(0, 5));
await P.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
