// test_SIGNWAIT_fn.mjs <build-dir> — patch SIGNWAIT: the customers signed two proposals; one of the estimates is not on this computer (taken off since). The page
// waited 30 seconds for it at EVERY look for new signatures, and the change orders and online payments behind it waited too. Made-up people only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const html = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8');
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i === undefined ? null : i).slice(0, 400))); };
const at = html.indexOf('/* patch SIGNPLAN: the schedule on the signed estimate goes on the job'), src = html.slice(at, html.indexOf('\nfunction applyCO(r){', at)); ok('the step is in the page', at > 0 && /function signPlan/.test(src));
const now = new Date().toISOString(), jobs = { J1: { id: 'J1', esign: { R1: now } }, J2: { id: 'J2', esign: { R2: now } } }, timers = []; let hooks = 0, saves = 0;
const W = { _crm: { estimates: [{ id: 'E2' }] }, _gcPropTerms: { planFree: (p, e) => !(p.drawPlan && p.drawPlan.from === e.id), jobHook: (q, e) => { hooks++; q.drawPlan = { from: e.id }; } } };
const ctx = vm.createContext({ W, console, Date, Promise, Array, Error, s: v => v == null ? '' : String(v).trim(), ST: (f, ms) => { timers.push({ f, ms }); return timers.length; }, A: { proj: id => jobs[id], saveProject: (id, fn) => { saves++; fn(jobs[id]); return Promise.resolve(true); } } });
const F = vm.runInContext(src + '\n;signPlan', ctx), R = (id, pid, e) => ({ id, pid, refId: e, signed: { at: now } });
const now1 = p => Promise.race([Promise.resolve(p).then(() => 'did', () => 'later'), new Promise(z => setTimeout(() => z('waits'), 250))]);
ok('an estimate that is not here never holds up what comes after it', await now1(F(R('R1', 'J1', 'E1'))) === 'later', 'waits');
ok('the next customer\'s schedule goes on her job at once', await now1(F(R('R2', 'J2', 'E2'))) === 'did' && jobs.J2.drawPlan && jobs.J2.drawPlan.from === 'E2', jobs.J2);
const t0 = timers.length; await now1(F(R('R1', 'J1', 'E1'))); ok('looking again does not start a second wait', t0 === 1 && timers.length === 1, [t0, timers.length]);
W._crm.estimates.push({ id: 'E1' }); timers.shift().f(); await new Promise(z => setTimeout(z, 50));
ok('the estimate arrives a moment later: its schedule goes on the job by itself', jobs.J1.drawPlan && jobs.J1.drawPlan.from === 'E1', jobs.J1); ok('once per job', hooks === 2 && saves === 2, [hooks, saves]);
console.log('\nSIGNWAIT: ' + (n - bad) + ' of ' + n + ' work'); process.exit(bad ? 1 : 0);
