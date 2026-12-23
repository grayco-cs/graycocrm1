// test_LOADPERF.mjs <build-dir> — how long the CRM takes to open (owner: "19 s desktop / 13 s phone … that can't happen").
// Offline harness, MADE-UP people / jobs / leads only. Each profile (desk 1440x900, phone 390x844 iPhone) signs in once, lets the
// data settle on the device, then measures two opens with the CPU slowed 4x (CDP) and a simulated "Fast 4G" link:
//   cold  — every file comes over the link (nothing in the browser's cache);
//   cpu   — no link at all (only the CPU: parse, compile, run, draw) — the fair baseline for one big page, which a real
//           browser starts reading while it still arrives (the simulated link hands each file over whole);
//   warm  — a reload: the page (index.html, never cached) comes over the link again; the split files (/gcb/<hash>.js,
//           immutable, kept by the service worker / HTTP cache) do not.
// The link: 9 Mbit/s x 0.9 down, 165 ms round trip (Chrome's "Fast 4G" preset); one shared pipe, each file costs one round trip
// plus its gzip-6 size; files are charged in the order the page asks for them. (Playwright's route() turns the HTTP cache off,
// so the link is simulated here instead of throttled in Chromium; the CPU throttle is real.)
// What "usable" means (a concrete DOM signal):
//   desk  — the "Loading the CRM…" cover (#gc-boot-cover) is gone, the side menu and the dashboard heading are drawn;
//   phone — GrayCo Field's home (#_gcJobPick / the bottom bar) is on screen and the page has finished reading (DOMContentLoaded).
// Reported per open: bytes over the link before usable / in all, script elements, ScriptDuration (parse + compile + run), main-thread
// CPU time (ThreadTime — the least affected by other work on this machine),
// long tasks, DOMContentLoaded, usable. Checks (deterministic): the page opens as the signed-in person in both profiles, the
// page's build id is in the page itself (FASTOPEN / BOOTWATCH read it there), no page errors from the split loader, and — when the
// build is split (/gcb/ files) — a repeat open with the build files kept needs under 2 MB over the link before usable. The targets
// (cold under 2 MB before usable, cold usable ≤ 3 s, warm ≤ 1.5 s) are only checked when LOADPERF_BUDGET=1 (this machine's load changes them; the load average is printed with the numbers).
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LOADPERF.mjs <dir with index.html>
//   ONLY=desk|phone   one profile;  RUNS=n   opens per mode (median; default 1);  MODES=cpu,cold,warm;  CPU=4 (slowdown)
import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const RUNS = Math.max(1, +(process.env.RUNS || 1));
const BW = 9e6 * 0.9 / 8, RTT = 165;   /* bytes per second, ms */
const CPU = +(process.env.CPU || 4);   /* CPU slowdown (4 = the target profile) */
const MODES = (process.env.MODES || 'cpu,cold,warm').split(',');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

const page0 = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const BUILD = (/var BUILD_ID = "([^"]{1,60})"/.exec(page0) || [])[1] || '';
const split = /<script[^>]+src="\/gcb\//.test(page0);
let SOURCE = split ? fs.readFileSync(path.join(fs.realpathSync(path.join(build, 'tools')), '..', 'index.html'), 'utf8') : '';
/* patch LOADLEAN: the published page carries the source's scripts with the build's start-up changes (tools/build_lean.mjs) */
if (split && process.env.GC_LEAN !== '0') { const LP = path.join(fs.realpathSync(path.join(build, 'tools')), 'build_lean.mjs'); if (fs.existsSync(LP)) SOURCE = (await import(pathToFileURL(LP).href)).lean(SOURCE).html; }
console.log('  build ' + (BUILD || '?') + (split ? ' (split)' : ' (one page)') + ', index.html ' + (page0.length / 1e6).toFixed(1) + ' MB chars; load average ' + os.loadavg().map(x => x.toFixed(1)).join(' '));
ok(!!BUILD, 'the page itself carries var BUILD_ID (FASTOPEN / BOOTWATCH read it from the page)');

/* gzip-6 size of each static file, cached */
const GZ = new Map();
function gz(f){ if (GZ.has(f)) return GZ.get(f); let n = 0; try { n = zlib.gzipSync(fs.readFileSync(f), { level: 6 }).length; } catch (e) {} GZ.set(f, n); return n; }

/* made-up data */
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10);
function seed(){
  resetCloud();
  cset('users', [{ id: 'u0', active: true, email: byId('u-wesley'), name: 'Wesley Johnson', role: 'Admin', payType: 'owner' }, { id: 'u1', active: true, email: byId('u-pm'), name: 'Demo PM', role: 'Project Manager', payType: 'salary' }]);
  const P = (id, name, x) => Object.assign({ id, name, client: 'Demo Client ' + id, address: id + ' Demo St', pm: 'Demo PM', status: 'active', contract: 20000, contractSigned: true, createdAt: iso(9), updatedAt: iso(1) }, x || {});
  const pj = []; for (let i = 0; i < 120; i++) pj.push(P('PB' + i, 'Demo Job ' + i, { status: i % 3 ? 'completed' : 'active', pm: i % 2 ? 'Demo PM' : 'Wesley Johnson' }));
  const sc = []; for (let i = 0; i < 400; i++) sc.push({ id: 'SB' + i, pid: 'PB' + (i % 120), projectId: 'PB' + (i % 120), date: day(20 - (i % 40)), start: day(20 - (i % 40)), end: day(20 - (i % 40)), title: 'Demo work ' + i });
  const ld = []; for (let i = 0; i < 200; i++) ld.push({ id: 'LB' + i, name: 'Demo lead ' + i, client: 'Demo Lead ' + i, type: 'Residential Reno', stage: i % 4 ? 'Lost' : 'New Lead', createdAt: iso(i % 90), updatedAt: iso(i % 90) });
  cset('projects', pj); cset('schedule', sc); cset('leads', ld); cset('invoices', []); cset('projectDocs', []); cset('punch', []);
}

const INIT = phone => `(() => {
  const M = window.__lp = { lt: [], usableAt: 0, dcl: 0 };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) M.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  ${process.env.LATE === '1' ? "try { localStorage.setItem('gc_late', '1'); } catch (e) {}" : process.env.LATE === '0' ? "try { localStorage.setItem('gc_late', '0'); } catch (e) {}" : ''}
  /* the page's own "read" moment (the navigation entry) — with LATEBOOT on, DOMContentLoaded listeners wait for the late scripts */
  const dclNow = () => { try { const n = performance.getEntriesByType('navigation')[0]; if (n && n.domContentLoadedEventStart) M.dcl = Math.round(n.domContentLoadedEventStart); } catch (e) {} return M.dcl; };
  M.dclNow = dclNow;
  document.addEventListener('DOMContentLoaded', () => { M.dcl = M.dcl || Math.round(performance.now()); });
  const phone = ${phone ? 'true' : 'false'};
  const usable = () => {
    if (phone) return !!((M.dcl || dclNow()) && document.querySelector('#_gcJobPick, [data-ra-bar], #gc-fh-tabs'));
    if (document.getElementById('gc-boot-cover')) return false;
    if (!document.querySelector('nav button, nav a')) return false;
    return !![].some.call(document.querySelectorAll('h1'), h => h.getClientRects().length);
  };
  const tick = () => { if (M.usableAt) return; if (usable()) { M.usableAt = Math.round(performance.now()); return; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;

async function profile(kind){
  seed();
  const mobile = kind === 'phone';
  const A = await computer('LP-' + kind, { build, mobile, init: [INIT(mobile)] });
  const p = A.page();
  const okIn = await signIn(A, byId('u-wesley'), 90000);
  ok(okIn, kind + ': signs in (made-up admin)');
  await sleep(6000);
  /* the simulated link (a later route wins over the harness's) */
  const net = { on: false, warm: false, free: 0, t0: 0, log: [] };
  await A.ctx.route(u => new URL(u).host === 'app.local' && !new URL(u).pathname.startsWith('/.netlify/'), async r => {
    if (!net.on) return r.fallback();
    let pth = decodeURIComponent(new URL(r.request().url()).pathname); if (pth.endsWith('/')) pth += 'index.html';
    const f = path.join(build, pth);
    const cached = net.warm && pth.startsWith('/gcb/');
    const bytes = cached ? 0 : gz(f);
    const now = Date.now(); const start = Math.max(now, net.free);
    const end = cached ? now : start + RTT + bytes / BW * 1000;
    if (!cached) net.free = end - RTT;   /* the pipe is busy for the body; round trips overlap */
    net.log.push({ p: pth, bytes, at: end - net.t0 });
    const wait = end - now; if (wait > 0) await sleep(wait);
    return r.fallback();
  });
  const cdp = await A.ctx.newCDPSession(p);
  await cdp.send('Performance.enable');
  const res = [];
  for (const mode of MODES) for (let k = 0; k < RUNS; k++) {
    net.on = mode !== 'cpu'; net.warm = mode === 'warm'; net.free = 0; net.log = []; net.t0 = Date.now();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const prof = process.env.LOADPERF_PROFILE && k === 0 && mode === MODES[0];   /* LOADPERF_PROFILE=<dir>: a CPU profile of the first open */
    if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    await p.reload({ waitUntil: 'commit', timeout: 300000 }).catch(() => {});
    const t0 = Date.now();
    const u = await waitFor(A, () => window.__lp && window.__lp.usableAt, null, 300000);
    const wall = Date.now() - t0;
    /* main-thread CPU counts every start-up script: with LATEBOOT on, wait until the late ones have run too */
    await waitFor(A, () => !window.__gcLate || window.__gcLate.ready, null, 300000);
    if (prof) { const { profile: cp } = await cdp.send('Profiler.stop'); fs.mkdirSync(process.env.LOADPERF_PROFILE, { recursive: true }); fs.writeFileSync(path.join(process.env.LOADPERF_PROFILE, kind + '-' + mode + (process.env.LATE === '1' ? '-late' : '') + '.cpuprofile'), JSON.stringify(cp)); }
    const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const st = await A.ev(() => { const M = window.__lp; M.dclNow(); return { ready: (window.__gcLate && window.__gcLate.doneP) || 0, late: !!(window.__gcLate && window.__gcLate.on), lateN: (window.__gcLate && window.__gcLate.n) || 0, batches: (window.__gcLate && window.__gcLate.batches) || 0, held: (window.__gcLate && window.__gcLate.held) || 0, dcl: M.dcl, usable: M.usableAt, ltN: M.lt.filter(x => x[0] < M.usableAt).length, ltMs: M.lt.filter(x => x[0] < M.usableAt).reduce((a, x) => a + x[1], 0), scripts: document.scripts.length, gcb: document.querySelectorAll('script[src^="/gcb/"]').length, who: !!(window._crm && !document.getElementById('gc-auth-gate')) }; }).catch(e => ({ err: String(e) }));
    await sleep(4000);   /* the rest arrives */
    const bUsable = net.log.filter(x => x.at <= (st.usable || 0) + 50).reduce((a, x) => a + x.bytes, 0);
    const bAll = net.log.reduce((a, x) => a + x.bytes, 0);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    net.on = false;
    const r = { kind, mode, usable: st.usable || 0, ready: st.ready || st.usable || 0, late: !!st.late, dcl: st.dcl || 0, wall, scriptMs: Math.round((m1.ScriptDuration < m0.ScriptDuration ? m1.ScriptDuration : m1.ScriptDuration - m0.ScriptDuration) * 1000), taskMs: Math.round((m1.TaskDuration < m0.TaskDuration ? m1.TaskDuration : m1.TaskDuration - m0.TaskDuration) * 1000), threadMs: Math.round(((m1.ThreadTime || 0) < (m0.ThreadTime || 0) ? (m1.ThreadTime || 0) : (m1.ThreadTime || 0) - (m0.ThreadTime || 0)) * 1000), longN: st.ltN, longMs: st.ltMs, scripts: st.scripts, gcb: st.gcb, files: net.log.length, bytesUsable: bUsable, bytesAll: bAll, who: !!st.who };
    console.log('  [' + kind + ' ' + mode + '] usable ' + r.usable + ' ms' + (r.late ? ' · ready ' + r.ready + ' ms (late on: ' + st.lateN + ' scripts in ' + st.batches + ' batches, ' + st.held + ' requests held)' : '') + ' · DCL ' + r.dcl + ' ms · link ' + (bUsable / 1e6).toFixed(2) + ' MB before usable / ' + (bAll / 1e6).toFixed(2) + ' MB all (' + r.files + ' files) · scripts ' + r.scripts + ' (' + r.gcb + ' split) · script time ' + r.scriptMs + ' ms (task ' + r.taskMs + ', main-thread CPU ' + r.threadMs + ') · long tasks ' + r.longN + ' / ' + r.longMs + ' ms');
    res.push(r);
    if (mode === 'cold' && split) {
      /* the worker keeps a copy of each build file (gcbPrefetch); a real browser serves that copy from its HTTP cache, but a routed
         test page has no HTTP cache, so only a second fetch BEFORE the page is ready (both racing over the link) counts */
      const rdy = r.ready || r.usable, g = net.log.filter(x => /^\/gcb\/[0-9a-f]{20}\.js$/.test(x.p) && x.bytes);
      const twice = g.filter((x, i) => g.findIndex(y => y.p === x.p) !== i), early = twice.filter(x => x.at <= rdy);
      ok(!early.length, kind + ' cold: no build file comes over the link twice before ready (' + g.length + ' fetches; ' + twice.length + ' repeats, all after ready — the worker\'s copy)', early.slice(0, 3).map(x => [x.p, Math.round(x.at), rdy])); }
    ok(!!u && r.who, kind + ' ' + mode + ': the CRM opens usable as the signed-in person', st);
  }
  if (split) {
    /* the published page runs the very same scripts, in the same order, as the source page (each its own element, id, text) */
    /* (each moved script ends with its index.html line for FIELDWATCH — "\n//# sourceURL=/index.html?gcbL=<n>" — taken off here) */
    const got = await A.ev(() => [].map.call(document.scripts, s => { if (s.getAttribute('src')) return 'src:' + s.getAttribute('src'); const t = s.text.replace(/\n\/\/# sourceURL=\/index\.html\?gcbL=x[0-9a-f]{8}$/, ''); return (s.id || '') + ':' + t.length + ':' + t.slice(0, 40) + t.slice(-40); }).filter(x => !/^src:\/gcb\/|^gc-gcb-loader:/.test(x)));
    const want = []; { const rx = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi; let mm; while ((mm = rx.exec(SOURCE))) { const sm = /\bsrc\s*=\s*"([^"]*)"/.exec(mm[1]); const im = /\bid\s*=\s*"([^"]*)"/.exec(mm[1]); want.push(sm ? 'src:' + sm[1] : (im ? im[1] : '') + ':' + mm[2].length + ':' + mm[2].slice(0, 40) + mm[2].slice(-40)); } }
    /* scripts the page adds at run time sit in between: the source's scripts must appear in this order (a subsequence) */
    let j = 0, miss = -1; for (let i = 0; i < want.length; i++) { while (j < got.length && got[j] !== want[i]) j++; if (j >= got.length) { miss = i; break; } j++; }
    ok(miss < 0, kind + ': the published page has the source page\'s ' + want.length + ' scripts, same order, ids and text (' + (got.length - want.length) + ' more added at run time)', miss < 0 ? undefined : { miss, want: want[miss], near: got.slice(Math.max(0, miss - 1), miss + 2) });
  }
  ok(!A.errs.some(e => /gcb|__gcb/i.test(e)), kind + ': no page errors from the split loader', A.errs.filter(e => /gcb/i.test(e)).slice(0, 3));
  if (A.errs.length) console.log('  (' + kind + ' page errors: ' + A.errs.length + ' — first: ' + JSON.stringify(A.errs.slice(0, 3)) + ')');
  await A.close();
  return res;
}

const all = [];
try {
  for (const k of ['desk', 'phone']) if (!process.env.ONLY || process.env.ONLY === k) all.push(...await profile(k));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { if (H.closeAll) await H.closeAll(); } catch (e) {} }

const med = (k, m, f) => { const v = all.filter(r => r.kind === k && r.mode === m).map(r => r[f]).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
console.log('\n  summary (median of ' + RUNS + '; load average ' + os.loadavg().map(x => x.toFixed(1)).join(' ') + ')');
for (const k of ['desk', 'phone']) for (const m of ['cpu', 'cold', 'warm']) if (med(k, m, 'usable') != null)
  console.log('   ' + (k + ' ' + m).padEnd(11) + ' usable ' + String(med(k, m, 'usable')).padStart(6) + ' ms   link before usable ' + (med(k, m, 'bytesUsable') / 1e6).toFixed(2) + ' MB   scripts ' + med(k, m, 'scripts') + '   script time ' + med(k, m, 'scriptMs') + ' ms   main-thread CPU ' + med(k, m, 'threadMs') + ' ms   ready ' + med(k, m, 'ready') + ' ms');
// split: a repeat open (build files already kept) only fetches the small page — under 2 MB over the link before usable.
if (split) for (const k of ['desk', 'phone']) if (med(k, 'warm', 'bytesUsable') != null) ok(med(k, 'warm', 'bytesUsable') < 2e6, k + ': repeat open needs under 2 MB over the link before usable (split files kept)', med(k, 'warm', 'bytesUsable'));
if (process.env.LOADPERF_BUDGET === '1') {
  for (const k of ['desk', 'phone']) if (med(k, 'cold', 'bytesUsable') != null) ok(med(k, 'cold', 'bytesUsable') < 2e6, k + ' cold: under 2 MB over the link before usable', med(k, 'cold', 'bytesUsable'));
  for (const k of ['desk', 'phone']) if (med(k, 'cold', 'usable') != null) { ok(med(k, 'cold', 'usable') <= 3000, k + ' cold: usable ≤ 3 s', med(k, 'cold', 'usable')); ok(med(k, 'warm', 'usable') <= 1500, k + ' warm: usable ≤ 1.5 s', med(k, 'warm', 'usable')); }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
