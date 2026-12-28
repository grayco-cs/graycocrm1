/* test_BIDWAIT_fn.mjs <repo> — a PM opens the CRM and presses Award (or Add) on a sub's bid while the estimates are still loading.
   Found 12/26 (BIDSITE_E2E F2 on a slow computer): the job's own estimate was not in the page yet, so the bid went into a SECOND, new estimate.
   The page's own functions are taken out of index.html and run with a made-up page. Exit 1 on any failure. */
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x))); } };
const a = src.indexOf('/* patch BIDWAIT: the estimates') > -1 ? src.indexOf('/* patch BIDWAIT: the estimates') : src.indexOf('function withProject(then, cancel){'), b = src.indexOf('function said(res, verb){', a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const page = (o) => { const c = Object.assign({ W: {}, ESTS: [], TOAST: [], UI: { jobId: 'j' }, navigator: { onLine: true }, setTimeout, Date, Promise, console }, o); c.crmEsts = () => c.ESTS; c.toast = t => c.TOAST.push(t); c.jobOf = () => ({}); c.resolve = () => ({ pid: 'P1' }); c.picker = () => {}; c.link = () => {}; c.draw = c.draw || (() => {}); c.s = v => v == null ? '' : String(v); c.arr = v => Array.isArray(v) ? v : []; vm.createContext(c); vm.runInContext(src.slice(a, b), c); return c; };
let c = page({}), saw = null; c.withProject(() => { saw = c.ESTS.length; });
await sleep(700); ok(saw === null, 'the estimates are not in yet: nothing is written', saw); ok(/Loading/.test(c.TOAST.join()), 'the page says it is loading', c.TOAST);
c.W.__gcPulledOkAt = Date.now(); await sleep(400); c.ESTS.push({ id: 'E1' }); await sleep(800); ok(saw === 1, 'once they are in, the bid goes to the job\'s own estimate by itself (no second press)', saw);
c = page({ W: { __gcPulledOkAt: Date.now() - 60000 }, ESTS: [{ id: 'E1' }] }); saw = null; c.withProject(() => { saw = 1; }); ok(saw === 1 && !c.TOAST.length, 'a page that has been open: at once, no message');
c = page({ W: { __gcPulledOkAt: Date.now() - 5000 } }); saw = null; c.withProject(() => { saw = 1; }); ok(saw === 1, 'a company with no estimates at all: at once');
c = page({ navigator: { onLine: false } }); saw = null; c.withProject(() => { saw = 1; }); ok(saw === 1, 'no signal: what is here is all there is, at once');
/* 12/28, a slow computer: the lists were read 10 s ago, the page does not show them yet. Its own copy says there is an estimate: wait, never a second one */
c = page({ W: { __gcPulledOkAt: Date.now() - 10000, idbGet: () => Promise.resolve([{ id: 'E1' }]) } }); saw = null; c.withProject(() => { saw = c.ESTS.length; }); await sleep(1500); ok(saw === null, 'read but not in the page yet: nothing is written', saw);
c.ESTS.push({ id: 'E1' }); await sleep(900); ok(saw === 1, 'and it goes to the job\'s own estimate when the page has it', saw);
c = page({ W: { __gcPulledOkAt: Date.now() - 10000, idbGet: () => Promise.resolve('[]') } }); saw = null; c.withProject(() => { saw = 1; }); await sleep(900); ok(saw === 1, 'a company with no estimates, this computer\'s copy says so too: goes on', saw);
c = page({ W: { __gcPulledOkAt: Date.now() - 10000, idbGet: () => Promise.resolve([{ id: 'E1' }]) }, draw: () => {} }); saw = null; c.withProject(() => { saw = 1; }); await sleep(26500); ok(saw === null && /still loading/.test(c.TOAST[c.TOAST.length - 1]), 'they never come in: nothing is written, the page says so', [saw, c.TOAST]);
console.log('BIDWAIT_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
