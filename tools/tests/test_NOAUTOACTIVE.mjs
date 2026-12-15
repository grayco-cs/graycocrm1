// test_NOAUTOACTIVE — patch NOAUTOACTIVE: a job turns Active by itself only from a real schedule entry linked by its id,
// or progress above 0 %. Local fixtures only (no network, no live data). Runs the real index.html blocks in a vm.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
function block(startNeedle){
  const i = html.indexOf(startNeedle); if (i < 0) throw new Error('missing block ' + startNeedle);
  const a = html.indexOf('>', html.lastIndexOf('<script', i)) + 1, b = html.indexOf('</script>', i);
  return html.slice(a, b);
}
const codes = [block('<script id="gc-patch-schedpick-core">'), block('<script id="gc-patch-dupfix-core">'), block('__GC_PATCH_STATUSAUTO__'), block('<script id="gc-patch-autostage">')];

let pass = 0, fail = 0;
function ok(c, msg){ if (c) { pass++; } else { fail++; console.log('FAIL', msg); } }

const ymd = (d) => d.toISOString().slice(0, 10);
const DAY = 864e5, NOW = Date.now();
const PID = 'PRJTEST1';
function world(job, sched, extraJobs){
  const W = { _crm: { projects: [job].concat(extraJobs || []), schedule: sched, estimates: [], leads: [], users: [] },
    __GC_AUTH__: { email: () => 'admin@example.test', isAdmin: () => true }, console: { log(){}, warn(){} },
    setTimeout: () => 0, setInterval: () => 0 };
  W.window = W; W.document = { getElementById: () => null, createElement: () => ({ style: {} }), addEventListener(){} };
  W.module = undefined;
  const ctx = vm.createContext(W);
  codes.forEach((c) => vm.runInContext(c, ctx));
  return W;
}
const baseJob = () => ({ id: PID, name: 'Test fire job', client: 'Test client', status: 'approved', pct: 0, startDate: ymd(new Date(NOW - 200 * DAY)), wonAt: new Date(NOW - 210 * DAY).toISOString(), statusLog: [] });
const iso = (t) => new Date(t).toISOString();
// rows that are NOT a real schedule entry for this job
const junk = () => [
  { id: 'SCHa', pid: PID, title: 'Start — Test fire job', date: baseJob().startDate, type: 'milestone', by: 'Job start date', notes: 'Project start (from the job’s start date)' },   // bookend, marker lost
  { id: 'r_board', pid: PID, title: 'Test fire job — Board-up / tarp / secure', date: ymd(new Date(NOW - 199 * DAY)), type: 'crew', vendor: 'Crew A', tpl: 'fire', draft: true, by: 'Automations' },   // suggestion
  { id: 'r_old', pid: PID, title: 'Test fire job — Demo', date: ymd(new Date(NOW - 190 * DAY)), type: 'crew', tpl: 'fire', by: 'Automations' },   // old suggestion
  { id: 'r_bid', pid: PID, title: 'Review bid', date: ymd(new Date(NOW - 5 * DAY)), type: 'task', vendor: 'Someone' },
  { id: 'r_can', pid: PID, title: 'Roof crew', date: ymd(new Date(NOW - 3 * DAY)), type: 'crew', status: 'Cancelled' },
  { id: 'r_dec', pid: PID, title: 'Roof crew', date: ymd(new Date(NOW - 3 * DAY)), type: 'sub', subId: 's1', status: 'declined' },
  { id: 'r_other', pid: 'PRJOTHER', title: 'Test client — crew', date: ymd(new Date(NOW - 3 * DAY)), type: 'crew', vendor: 'Crew A' },   // another job of the same client
  { id: 'r_nodate', pid: PID, title: 'Crew day', type: 'crew', vendor: 'Crew A' },
];
const realRow = (createdAt) => ({ id: 'r_real', pid: PID, title: 'Tear-off crew', date: ymd(new Date(NOW + 2 * DAY)), type: 'crew', vendor: 'Crew A', by: 'Steven', createdAt: iso(createdAt) });
const other = { id: 'PRJOTHER', name: 'Other job', client: 'Test client', status: 'active' };

// 1. approved, start date past, 0 %, signed, only junk rows → stays approved
{ const j = baseJob(), W = world(j, junk(), [other]); const p = W._gcAutoStage.plan(j);
  ok(!p || p.to !== 'active', '1 junk rows / start date must not make it Active: ' + JSON.stringify(p));
  ok(W._gcAutoStage.work(j).length === 0, '1 no row counts as work');
  ok(W._gcStatusAuto.next(j, []) === null, '1 STATUSAUTO fallback: start date is not work'); }
// 2. a real crew row linked by id → Active
{ const j = baseJob(), W = world(j, junk().concat([realRow(NOW - DAY)]), [other]); const p = W._gcAutoStage.plan(j);
  ok(p && p.to === 'active' && /work is scheduled/.test(p.why), '2 real schedule entry → Active: ' + JSON.stringify(p)); }
// 3. progress above 0 → Active
{ const j = Object.assign(baseJob(), { pct: 5 }), W = world(j, junk(), [other]); const p = W._gcAutoStage.plan(j);
  ok(p && p.to === 'active', '3 progress > 0 → Active'); }
// 4. a person set Approved by hand → old rows do not move it; a row made after does; progress does
{ const T = NOW - 2 * DAY;
  const mk = () => Object.assign(baseJob(), { _fe: { status: { v: 'approved', at: iso(T), by: 'Owner', was: ['active'] } }, statusLog: [{ from: 'approved', to: 'active', at: iso(T - DAY), why: 'work is scheduled: x', by: 'auto' }] });
  let j = mk(), W = world(j, junk().concat([realRow(T - 10 * DAY)]), [other]);
  ok(!W._gcAutoStage.plan(j), '4a manual Approved not overwritten by a row made before it');
  j = mk(); W = world(j, junk().concat([realRow(T + 60000)]), [other]);
  ok((W._gcAutoStage.plan(j) || {}).to === 'active', '4b a schedule entry made after the manual pick → Active');
  j = Object.assign(mk(), { pct: 10 }); W = world(j, [realRow(T - 10 * DAY)], [other]);
  ok(!W._gcAutoStage.plan(j), '4c progress from before the manual pick does not move it (patch STATUSKEEP, owner 12/15)');
  j = Object.assign(mk(), { pct: 10, _pctUpdatedAt: iso(T + 60000) }); W = world(j, [realRow(T - 10 * DAY)], [other]);
  ok((W._gcAutoStage.plan(j) || {}).to === 'active', '4d progress changed after the manual pick still moves it'); }
// 5. back: the CRM moved it Active from the schedule, all entries gone, 0 % → back to Approved; a person's Active stays
{ const mk = () => Object.assign(baseJob(), { status: 'active', statusLog: [{ from: 'approved', to: 'active', at: iso(NOW - 5 * DAY), why: 'work is scheduled: Start — Test fire job on x', by: 'auto' }] });
  let j = mk(), W = world(j, junk(), [other]); let p = W._gcAutoStage.plan(j);
  ok(p && p.to === 'approved' && p.back, '5a automatic Active with no real entry → back to Approved: ' + JSON.stringify(p));
  j = Object.assign(mk(), { _fe: { status: { v: 'active', at: iso(NOW - DAY), by: 'Owner' } } }); W = world(j, junk(), [other]);
  ok(!W._gcAutoStage.plan(j), '5b a person picked Active afterwards → never undone');
  j = Object.assign(baseJob(), { status: 'active', statusLog: [] }); W = world(j, junk(), [other]);
  ok(!W._gcAutoStage.plan(j), '5c Active set by a person (no automatic move) → never undone');
  j = Object.assign(mk(), { pct: 20 }); W = world(j, junk(), [other]);
  ok(!W._gcAutoStage.plan(j), '5d progress > 0 → stays Active');
  j = mk(); W = world(j, junk().concat([realRow(NOW - DAY)]), [other]);
  ok(!W._gcAutoStage.plan(j), '5e a real entry still there → stays Active');
  j = mk(); W = world(j, [], [other]);
  ok(!W._gcAutoStage.plan(j), '5f schedule not loaded → nothing moves'); }
// 6. signature path: Approved unless real work is scheduled
{ const j = baseJob(), W = world(j, junk(), [other]);
  ok(W._gcAutoStage.signedStage(j) === 'approved', '6 signedStage with only junk rows = approved'); }

console.log('NOAUTOACTIVE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
