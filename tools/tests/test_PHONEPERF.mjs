// test_PHONEPERF.mjs <build-dir> — patch PHONEPERF: lag on phones (owner: "Lots of lags here still on everyone's phone").
// Offline harness, made-up people / jobs; an emulated iPhone (390 x 844, installed app) with a 4x CPU throttle.
//   0. tools/patch_PHONEPERF.py: the marker once, a second run says "already patched" (needs the repo's tools/ next to <build-dir>)
//   1. owner (admin) on the phone, 60 s left alone on home:
//      - no add-on re-wraps another's function over and over (TILEDUP class: _setView, doSave, buildTodoItems, ... keep their identity)
//      - idle long tasks / timer callbacks within the budgets below
//      - each bottom-bar tab answers within the tap budget (median)
//   2. a field (hourly) person: the same re-wrap check, idle long tasks
//   3. no page errors from the patch; window.__gcPhonePerf.state() is there
// Budgets (this file's made-up data, 60 s idle after start-up settles, CPU x4): measured with the patch: admin long tasks ~1.1 s,
// field ~0.8 s, ~21K timer callbacks, 0 new intervals, tab tap median ~0.8 s (1.2 s before). The re-wrap check is the one that
// tells before from after: before the patch 6-9 of these names were replaced again inside every idle minute; with it, none.
// Usage: node tools/tests/test_PHONEPERF.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const IDLE = +(process.env.IDLE || 60000);
const BUDGET = { idleLongMs: +(process.env.B_LONG || 4000), idleTimerCb: +(process.env.B_CB || 30000), tapMedian: +(process.env.B_TAP || 1500), fieldLongMs: +(process.env.B_FLONG || 4000) };
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const NAMES = ['_setView', 'doSave', 'idbSet', 'buildTodoItems', '_gcMarkEstimateWinner', '_gcOpenCheckRun', '_gcQueueCommissionForJob', '_gcDedupeRegister', '_gcDedupeSubInvoices', '_gcPurgeZeroRegister', '_gcJobDashboard'];

/* 0 · the patch tool is idempotent */
{
  const here = path.dirname(fileURLToPath(import.meta.url)); const tool = path.join(here, '..', 'patch_PHONEPERF.py');
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const n = html.split('__GC_PATCH_PHONEPERF__').length - 1;
  console.log('  (build: ' + (n ? 'PHONEPERF' : 'before PHONEPERF') + ')');
  ok(n === 1, 'the PHONEPERF marker is in index.html once', n);
  if (n && fs.existsSync(tool)) {
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pp-')); fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', tool, tmp], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || e); }
    ok(/already patched/i.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'a second run of tools/patch_PHONEPERF.py says "already patched" and changes nothing', out.slice(0, 200));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* made-up data: enough jobs / schedule / leads that the idle loops have work to do */
ACCOUNTS['field.demo@example.test'] = { id: 'u-field', name: 'Demo Field', role: 'staff' };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const WHO = { admin: { email: byId('u-wesley'), name: 'Wesley Johnson', role: 'Admin', payType: 'owner' }, pm: { email: byId('u-pm'), name: 'Demo PM', role: 'Project Manager', payType: 'salary' }, field: { email: 'field.demo@example.test', name: 'Demo Field', role: 'Field', payType: 'hourly' } };
const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10);
function seed(){
  resetCloud();
  cset('users', Object.keys(WHO).map((k, i) => Object.assign({ id: 'u' + i, active: true, phone: '901555010' + i }, WHO[k])));
  const P = (id, name, x) => Object.assign({ id, name, client: 'Demo Client ' + id, address: id + ' Demo St', pm: 'Demo PM', super: 'Demo Field', crew: ['Demo Field'], status: 'active', contract: 20000, contractSigned: true, createdAt: iso(9), updatedAt: iso(1) }, x || {});
  const pj = [P('P1', 'Demo Kitchen Job'), P('P2', 'Demo Roof Job', { pm: 'Wesley Johnson' })];
  for (let i = 0; i < 150; i++) pj.push(P('PB' + i, 'Demo Bulk Job ' + i, { status: i % 3 ? 'completed' : 'active', pm: i % 2 ? 'Demo PM' : 'Wesley Johnson' }));
  const sc = [{ id: 'S1', pid: 'P1', projectId: 'P1', date: day(0), start: day(0), end: day(0), title: 'Demo framing', crew: ['Demo Field'] }];
  for (let i = 0; i < 800; i++) sc.push({ id: 'SB' + i, pid: 'PB' + (i % 150), projectId: 'PB' + (i % 150), date: day(30 - (i % 60)), start: day(30 - (i % 60)), end: day(30 - (i % 60)), title: 'Demo bulk work ' + i, crew: ['Demo Field'] });
  const ld = []; for (let i = 0; i < 300; i++) ld.push({ id: 'LB' + i, name: 'Demo bulk lead ' + i, client: 'Demo Lead B' + i, type: 'Residential Reno', stage: i % 4 ? 'Lost' : 'New Lead', createdAt: iso(i % 90), updatedAt: iso(i % 90) });
  cset('projects', pj); cset('schedule', sc); cset('leads', ld);
  cset('timesheets', Array.from({ length: 200 }, (_, i) => ({ id: 'TS' + i, employee: 'Demo Field', date: day(i % 30), hours: 8, pid: 'PB' + (i % 150) })));
  cset('invoices', []); cset('projectDocs', []); cset('punch', []);
}

const INIT = `(() => {
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1');
  d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true);
  const mm = window.matchMedia; window.matchMedia = function(q){ if (/display-mode:\\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; return mm.call(window, q); };
  try { localStorage.setItem('gc_away_push_later', String(Date.now())); localStorage.setItem('gc_away_home_later', String(Date.now())); } catch (e) {}
  const M = window.__ppt = { on: false, lt: [], cb: 0, si: 0 };
  try { new PerformanceObserver(l => { if (M.on) for (const e of l.getEntries()) M.lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  const st = window.setTimeout, si = window.setInterval;
  const wr = f => function(){ if (M.on) M.cb++; return f.apply(this, arguments); };
  window.setTimeout = function(f){ if (typeof f !== 'function') return st.apply(this, arguments); const a = [].slice.call(arguments); a[0] = wr(f); return st.apply(this, a); };
  window.setInterval = function(f){ if (typeof f !== 'function') return si.apply(this, arguments); if (M.on) M.si++; const a = [].slice.call(arguments); a[0] = wr(f); return si.apply(this, a); };
  M.mark = n => { M.tap = { n, t: performance.now(), at: 0 }; };
  const MO = window.MutationObserver; M.waitPaint = () => new Promise(res => { const t0 = performance.now(); let done = false, last = t0; const o = new MO(() => { last = performance.now(); }); o.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    const chk = () => { if (done) return; const now = performance.now(); if (now - last > 250 || now - t0 > 6000) { done = true; o.disconnect(); requestAnimationFrame(() => res(Math.round(last - t0))); } else st(chk, 50); }; st(chk, 50); });
})()`;

const snap = (A, names) => A.ev(N => { const M = window.__ppIds || (window.__ppIds = new Map()); const out = {}; N.forEach(k => { let f; try { f = window[k]; } catch (e) {} if (typeof f !== 'function') { out[k] = null; return; } if (!M.has(f)) M.set(f, M.size + 1); out[k] = M.get(f); }); return out; }, names);
const changed = (a, b) => Object.keys(a).filter(k => a[k] !== null && b[k] !== a[k]);

async function phone(role){
  seed();
  const who = WHO[role];
  const A = await computer('PP-' + role, { build, mobile: true, init: [INIT], viewport: { width: 390, height: 844 } });
  const p = A.page();
  await signIn(A, who.email, 30000);
  const cdp = await A.ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const home = await waitFor(A, () => !!document.querySelector('#_gcJobPick, [data-ra-bar], #gc-fh-tabs'), null, 120000);
  ok(!!home, role + ': the phone home opens');
  /* the start-up pulls, redraws and first wraps settle: 3 s with no long task (at most 150 s), then 30 s more */
  await A.ev(() => { const M = window.__ppt; M.lt = []; M.on = true; M.last = performance.now(); try { new PerformanceObserver(l => { M.last = performance.now(); }).observe({ type: 'longtask' }); } catch (e) {} });
  { const t = Date.now(); while (Date.now() - t < 150000) { const q = await A.ev(() => performance.now() - window.__ppt.last); if (q > 3000) break; await sleep(1000); } }
  await sleep(30000);
  const s0 = await snap(A, NAMES);
  await A.ev(() => { const M = window.__ppt; M.lt = []; M.cb = 0; M.si = 0; M.on = true; });
  await sleep(IDLE / 2);
  const s1 = await snap(A, NAMES);
  await sleep(IDLE / 2);
  const s2 = await snap(A, NAMES);
  const idle = await A.ev(() => { const M = window.__ppt; M.on = false; return { n: M.lt.length, ms: M.lt.reduce((a, b) => a + b, 0), max: Math.max(0, ...M.lt), cb: M.cb, si: M.si }; });
  const ch = [...new Set(changed(s0, s1).concat(changed(s1, s2)))];
  console.log('  [' + role + '] idle ' + IDLE / 1000 + ' s: long tasks ' + idle.n + ' (' + idle.ms + ' ms, max ' + idle.max + '), timer callbacks ' + idle.cb + ', new intervals ' + idle.si + '; replaced: ' + JSON.stringify(ch));
  ok(!ch.length, role + ': no function is re-wrapped while the phone sits idle (TILEDUP class)', ch);
  ok(idle.si <= 10, role + ': no new repeating timers pile up while idle (' + idle.si + ')', idle.si);
  const st = await A.ev(() => { try { return window.__gcPhonePerf && window.__gcPhonePerf.state(); } catch (e) { return 'ERR ' + e; } });
  ok(st && typeof st === 'object', role + ': window.__gcPhonePerf.state() answers', st);
  return { A, p, idle };
}

let A1, A2;
try {
  /* 1 · the owner on the phone */
  const r1 = await phone('admin'); A1 = r1.A;
  ok(r1.idle.ms <= BUDGET.idleLongMs, 'admin: idle long tasks ' + r1.idle.ms + ' ms / ' + IDLE / 1000 + ' s ≤ ' + BUDGET.idleLongMs, r1.idle);
  ok(r1.idle.cb <= BUDGET.idleTimerCb, 'admin: idle timer callbacks ' + r1.idle.cb + ' ≤ ' + BUDGET.idleTimerCb, r1.idle);
  const tabs = await A1.ev(() => { const b = document.querySelector('#gc-fh-tabs, [data-ra-bar]'); return b ? [...b.querySelectorAll('button, a, [data-t]')].filter(x => x.getClientRects().length).map((x, i) => i) : []; });
  const taps = [];
  for (const i of tabs.slice(0, 5)) {
    const loc = A1.page().locator('#gc-fh-tabs button:visible, #gc-fh-tabs a:visible, [data-ra-bar] button:visible').nth(i);
    const t0 = Date.now(); const pr = A1.ev(() => window.__ppt.waitPaint());
    await loc.tap({ timeout: 5000 }).catch(() => {});
    const ms = await pr.catch(() => -1); taps.push(ms < 0 ? Date.now() - t0 : ms);
    await sleep(2500);
    await A1.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-to-ov,.gc-fh-sheet,._gcSheetOv,.gcfp-sheet,#gcpd-sheet').forEach(o => o.remove()); }).catch(() => {});
  }
  const med = taps.length ? taps.slice().sort((a, b) => a - b)[taps.length >> 1] : 0;
  console.log('  [admin] tab taps (ms to the screen settling): ' + JSON.stringify(taps));
  ok(taps.length >= 3, 'admin: the bottom-bar tabs are there', taps.length);
  ok(med <= BUDGET.tapMedian, 'admin: tab tap median ' + med + ' ms ≤ ' + BUDGET.tapMedian, taps);
  ok(!A1.errs.some(e => /PHONEPERF|__gcPhonePerf/.test(e)), 'admin: no page errors from the patch', A1.errs.slice(0, 5));
  await A1.close(); A1 = null;

  /* 2 · a field (hourly) person */
  const r2 = await phone('field'); A2 = r2.A;
  ok(r2.idle.ms <= BUDGET.fieldLongMs, 'field: idle long tasks ' + r2.idle.ms + ' ms / ' + IDLE / 1000 + ' s ≤ ' + BUDGET.fieldLongMs, r2.idle);
  ok(!A2.errs.some(e => /PHONEPERF|__gcPhonePerf/.test(e)), 'field: no page errors from the patch', A2.errs.slice(0, 5));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { if (A1) await A1.close(); if (A2) await A2.close(); if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
