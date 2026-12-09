// test_STAYIN_fn.mjs [build-dir] — patch STAYIN, the server side: the auto clock-out after 5 PM Central
// (netlify/functions/_lib/autoclockout.js, run by x10-scheduled.js). Made-up people and a mocked Supabase (gc_kv and the lead-inbox
// store, compare-and-set on updated_at) in this process; nothing leaves this computer.
//   A. before 5 PM Central nothing happens
//   B. after 5 PM: an hourly person idle 30+ min is clocked out AT THEIR LAST ACTIVITY (crew row gc_timeclock_<e-mail> and the office's
//      "timesheets"), marked "auto clock-out (left after 5 PM)"; last activity before 5 PM → 5:00 PM (never earlier); still active,
//      salaried, owner, pay-record says salary, no activity row, typed in by the office, 🚨 call-out → untouched
//   C. idempotent (a second run changes nothing); a later run catches the person who was still active
//   D. a stale page writing its own later clock-out with no activity then → put back; with activity then → theirs stands
//   E. the office's edit stands (no note); the next morning (6 AM) one To-Do of their own, never twice
//   F. the setting (Payroll → Settings autoOutIdleMin) and the ⚡ switch (OFF → held, nothing changed)
//   G. yesterday's left-over; "timesheets" kept in pieces is not edited (the crew row still is); a text-shaped row stays text
//   H. nothing is texted or e-mailed
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CRM_URL: 'https://crm.grayco-cs.com' });
['SUPABASE_SERVICE_ROLE_KEY', 'X10_OFF', 'RESEND_API_KEY'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);

/* ── the fake Supabase ── */
const T = { gc_kv: new Map(), gc_lead_inbox_kv: new Map() };
const EXT = [];
let tick = 0; const stamp = () => new Date(Date.parse('2026-12-01T00:00:00Z') + (++tick) * 1000).toISOString();
function res(status, body){ const t = typeof body === 'string' ? body : JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, headers: { get: () => 'application/json' } }; }
const dv = v => decodeURIComponent(String(v || ''));
function likeRe(p){ return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); }
function sel(map, q){
  let rows = [...map.values()];
  for (const [k, v0] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    const v = String(v0);
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dv(v.slice(3)));
    else if (v.startsWith('like.')) { const re = likeRe(dv(v.slice(5))); rows = rows.filter(r => re.test(String(r[k]))); }
    else if (v.startsWith('in.')) { const l = dv(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
globalThis.fetch = async function(url, opts){
  opts = opts || {}; const u = new URL(String(url)); const m = (opts.method || 'GET').toUpperCase();
  if (u.host !== 'sb.test') { EXT.push(u.host + u.pathname); return res(200, { id: 'x' }); }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (!tm || !T[tm[1]]) return res(404, { code: 'PGRST205', message: 'not here' });
  const map = T[tm[1]];
  if (m === 'GET') return res(200, JSON.parse(JSON.stringify(sel(map, u.searchParams))));
  const b = JSON.parse(opts.body || '{}');
  if (m === 'POST') { for (const r of [].concat(b)) map.set(r.key, { key: r.key, value: JSON.parse(JSON.stringify(r.value)), updated_at: stamp() }); return res(201, ''); }
  if (m === 'PATCH') {
    const hit = sel(map, u.searchParams); hit.forEach(r => { r.value = JSON.parse(JSON.stringify(b.value)); r.updated_at = stamp(); });
    return res(200, hit.map(r => ({ key: r.key })));
  }
  return res(405, {});
};
const put = (k, v, t) => (t || T.gc_kv).set(k, { key: k, value: JSON.parse(JSON.stringify(v)), updated_at: stamp() });
const kv = k => { const r = T.gc_kv.get(k); if (!r) return undefined; const v = r.value; return typeof v === 'string' ? JSON.parse(v) : v; };
const ikv = k => { const r = T.gc_lead_inbox_kv.get(k); return r ? r.value : undefined; };
const at = k => (T.gc_kv.get(k) || {}).updated_at;

const X10 = require(FN + '/x10-scheduled.js');
const AUTO = require(FN + '/_lib/automations.js');
const ACO = require(FN + '/_lib/autoclockout.js');
let NOW = 0; X10._now = () => NOW;
const cst = (day, hm) => Date.parse(day + 'T' + hm + ':00-06:00');   /* December: Central = UTC-6 */
const run = async (day, hm) => { NOW = cst(day, hm); AUTO._t.reset(); const out = await X10._test.autoClockOut(); return out; };
const D1 = '2026-12-08', D2 = '2026-12-09';
const mins = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const act = (day, email, ranges, lastHm) => put('gc_activity_' + day + '__' + email.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  { email, day, d: { P1: { k: 'pc', app: 'desk', m: ranges, last: new Date(cst(day, lastHm)).toISOString() } } });
const entry = (id, user, extra) => Object.assign({ id, user, date: D1, clockIn: '08:00', actualIn: '07:58', clockOut: '', manual: false, updatedAt: '2026-12-08T13:58:00.000Z' }, extra || {});
const findE = (key, id) => (kv(key) || []).find(e => e.id === id);

const USERS = [
  { id: 'u1', name: 'Hank Crew', email: 'hank@grayco-cs.com', role: 'Field', payType: 'hourly', hourlyRate: 22, active: true },
  { id: 'u2', name: 'Olivia Office', email: 'olivia@grayco-cs.com', role: 'Office', payType: 'hourly', active: true },
  { id: 'u3', name: 'Holly Hourly', email: 'holly@grayco-cs.com', role: 'Field', hourlyRate: 20, active: true },
  { id: 'u4', name: 'Sam Salary', email: 'sam@grayco-cs.com', role: 'Project Manager', payType: 'salary', salary: 60000, active: true },
  { id: 'u5', name: 'Owner Demo', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u6', name: 'Paula Profile', email: 'paula@grayco-cs.com', role: 'Field', payType: 'hourly', active: true },   /* payroll profile says salary */
  { id: 'u7', name: 'Nate Noact', email: 'nate@grayco-cs.com', role: 'Field', payType: 'hourly', active: true },
  { id: 'u8', name: 'Manny Manual', email: 'manny@grayco-cs.com', role: 'Field', payType: 'hourly', active: true }];
function seed(opt){
  opt = opt || {};
  T.gc_kv.clear(); T.gc_lead_inbox_kv.clear();
  put('users', USERS);
  put('payrollProfiles', [{ id: 'PPu6', userId: 'u6', name: 'Paula Profile', email: 'paula@grayco-cs.com', payType: 'salary', updatedAt: '2026-11-01T00:00:00Z' }]);
  if (opt.settings) put('payrollSettings', opt.settings);
  put('gc_office_tasks', []);
  put('gc_timeclock_hank_grayco_cs_com', [entry('TS_H', 'Hank Crew'), entry('TS_H0', 'Hank Crew', { date: '2026-12-07', clockOut: '17:05' })]);
  put('gc_timeclock_holly_grayco_cs_com', [entry('TS_L', 'Holly Hourly')]);
  const ts = [entry('TS_O', 'Olivia Office'), entry('TS_S', 'Sam Salary'), entry('TS_W', 'Owner Demo'), entry('TS_P', 'Paula Profile'), entry('TS_N', 'Nate Noact'),
    entry('TS_M', 'Manny Manual', { manual: true }), entry('TS_E', 'Manny Manual', { emergency: true, clockIn: '19:00' }), entry('TS_H', 'Hank Crew')];   /* the office merged Hank's punch in too */
  put('timesheets', opt.textShape ? JSON.stringify(ts) : ts);
  act(D1, 'hank@grayco-cs.com', '478-700,1000-1062', '17:42');
  act(D1, 'olivia@grayco-cs.com', '480-1070', '17:50');
  act(D1, 'holly@grayco-cs.com', '470-902', '15:02');
  ['sam', 'owner', 'paula', 'manny'].forEach(n => act(D1, n + '@grayco-cs.com', '480-500', '08:20'));
  if (opt.off) put('gc_automations', { auto_clockout: false });
}

section('A. before 5 PM Central nothing happens');
seed();
let snap = JSON.stringify([...T.gc_kv.values()]);
let r = await run(D1, '16:50');
ok(r && r.idle && JSON.stringify([...T.gc_kv.values()]) === snap, '4:50 PM: nothing read or changed', r);

section('B. after 5 PM: idle 30 min → out at the last activity');
r = await run(D1, '18:15');
let h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H'), ht = findE('timesheets', 'TS_H');
ok(h.clockOut === '18:00' && h.autoOut === true && h.autoOutWhy === 'auto clock-out (left after 5 PM)' && h.autoOutLast === '17:42' && h.autoOutIdleMin === 30, 'Hank (crew row): clocked out at 5:42 PM — his last activity, not 6:15', h);
ok(ht.clockOut === '18:00' && ht.autoOut === true, 'the same entry in the office\'s "timesheets" too', ht);
ok(Date.parse(h.updatedAt) === NOW && h.manual === false, 'save stamp = now (the newer copy wins every merge); still not "manual"', h);
ok(findE('gc_timeclock_hank_grayco_cs_com', 'TS_H0').clockOut === '17:05' && !findE('gc_timeclock_hank_grayco_cs_com', 'TS_H0').autoOut, 'his earlier, closed day untouched');
let l = findE('gc_timeclock_holly_grayco_cs_com', 'TS_L');
ok(l.clockOut === '15:30' && l.autoOutLast === '15:02', 'Holly, last activity 3:02 PM → 3:30 PM (rounded up to the half hour), last activity kept for the office', l);
ok(!findE('timesheets', 'TS_O').clockOut, 'Olivia, active 25 min ago → still clocked in');
ok(['TS_S', 'TS_W', 'TS_P'].every(id => !findE('timesheets', id).clockOut && !findE('timesheets', id).autoOut), 'salaried / owner / payroll profile says salary → never clocked out');
ok(!findE('timesheets', 'TS_N').clockOut, 'hourly with no activity row that day → nothing (cannot be known)');
ok(!findE('timesheets', 'TS_M').clockOut && !findE('timesheets', 'TS_E').clockOut, 'typed in by the office / 🚨 call-out → untouched');
ok(r.out === 2 && r.active === 1 && r.noActivity === 1 && r.idleMin === 30, 'the run\'s report', r);
let log = ikv('gc_auto_clockout_log_2026-12') || [];
ok(log.length === 2 && log.some(x => x.id === 'TS_H' && x.out === '18:00' && x.email === 'hank@grayco-cs.com' && x.where.length === 2), 'kept in the service-only record (lead-inbox store)', log);
ok(!T.gc_kv.has('gc_auto_clockout_log_2026-12'), 'the record is not in gc_kv (staff never read others\' clock times there)');

section('C. idempotent; the still-active person later');
const atH = at('gc_timeclock_hank_grayco_cs_com'), atT = at('timesheets');
r = await run(D1, '18:17');
ok(r.out === 0 && at('gc_timeclock_hank_grayco_cs_com') === atH && at('timesheets') === atT && (ikv('gc_auto_clockout_log_2026-12') || []).length === 2, 'a second run changes nothing', r);
r = await run(D1, '18:25');
let o = findE('timesheets', 'TS_O');
ok(o.clockOut === '18:00' && o.autoOut === true, 'Olivia idle 35 min at 6:25 → out at 5:50 PM', o);

section('D. a stale page writes over it');
{ const v = kv('gc_timeclock_hank_grayco_cs_com'); v.find(e => e.id === 'TS_H').clockOut = '21:00'; v.find(e => e.id === 'TS_H').updatedAt = new Date(cst(D1, '21:00')).toISOString(); put('gc_timeclock_hank_grayco_cs_com', v); }
r = await run(D1, '21:04');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '18:00' && h.autoOut === true && r.restored === 1, 'no CRM activity near 9 PM → 5:42 PM put back', [h, r]);
act(D1, 'olivia@grayco-cs.com', '480-1070,1250-1258', '20:58');
{ const v = kv('timesheets'); v.find(e => e.id === 'TS_O').clockOut = '21:00'; v.find(e => e.id === 'TS_O').updatedAt = new Date(cst(D1, '21:00')).toISOString(); put('timesheets', v); }
r = await run(D1, '21:06');
o = findE('timesheets', 'TS_O');
ok(o.clockOut === '21:00' && o.autoOut === false && o.autoOutWas === '18:00' && r.kept === 1, 'she came back and worked until 9 PM → her 9:00 PM stands (no longer marked auto)', [o, r]);

section('E. the office\'s edit stands; the next-morning To-Do');
{ const v = kv('gc_timeclock_holly_grayco_cs_com'); Object.assign(v[0], { clockOut: '16:30', manual: true, updatedAt: new Date(cst(D1, '21:10')).toISOString() }); put('gc_timeclock_holly_grayco_cs_com', v); }
r = await run(D1, '21:12');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '16:30', 'the office set Holly to 4:30 PM → kept');
r = await run(D2, '05:50');
ok(!(kv('gc_office_tasks') || []).length, 'no note before 6 AM');
r = await run(D2, '06:30');
let tasks = kv('gc_office_tasks') || [];
const th = tasks.find(t => (t.assignees || []).includes('hank@grayco-cs.com'));
ok(tasks.length === 1 && th && th.personal === true && /clocked out automatically at 6:00 PM — fix it if that's wrong/.test(th.label) && th.forUser === 'hank@grayco-cs.com', 'Hank: one To-Do of his own, "…at 6:00 PM — fix it if that\'s wrong"', tasks);
ok(!tasks.some(t => /olivia|holly/.test(JSON.stringify(t.assignees))), 'no note for the one who kept working (Olivia) or the one the office fixed (Holly)');
r = await run(D2, '06:32');
ok((kv('gc_office_tasks') || []).length === 1, 'never twice');

section('F. the setting and the ⚡ switch');
seed({ settings: { autoOutIdleMin: 60 } });
r = await run(D1, '18:15');
ok(!findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut && r.idleMin === 60, 'autoOutIdleMin 60: Hank idle 33 min → still clocked in', r);
r = await run(D1, '18:45');
ok(findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut === '18:00', '… idle 63 min → out at 5:42 PM');
seed({ off: true });
snap = JSON.stringify([...T.gc_kv.values()].filter(x => x.key !== 'gc_auto_held'));
r = await run(D1, '18:15');
ok(JSON.stringify([...T.gc_kv.values()].filter(x => x.key !== 'gc_auto_held')) === snap && r.held >= 2, '⚡ auto_clockout OFF: nothing changed', r);
ok(kv('gc_auto_held') && kv('gc_auto_held').auto_clockout && kv('gc_auto_held').auto_clockout.would >= 2, '… "held: would have done N" recorded', kv('gc_auto_held'));
ok(AUTO.defaults().auto_clockout === true && AUTO.BY.auto_clockout.effect === 'C', 'the registry: auto_clockout, a record change, ON by default (owner 12/9)');

section('G. yesterday\'s left-over; pieces; shape');
seed({ textShape: true });
r = await run(D2, '06:20');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '18:00' && h.autoOut, 'a punch left open yesterday is closed at that day\'s last activity the next morning', h);
ok(typeof T.gc_kv.get('timesheets').value === 'string' && findE('timesheets', 'TS_O').clockOut === '18:00', '"timesheets" kept as text stays text');
seed();
put('timesheets__manifest', { chunked: true, count: 2, total: 8, at: '2026-12-08T10:00:00Z' });
const tsAt = at('timesheets');
r = await run(D1, '18:15');
ok(at('timesheets') === tsAt && r.timesheetsChunked === true && findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut === '18:00', '"timesheets" in pieces: not edited (signatures); the crew row still is', r);

section('H. no texts, no e-mails');
ok(!EXT.length, 'nothing left for Twilio / Resend / anywhere', EXT);
ok(ACO.roundUpHalf(16*60+10) === 16*60+30 && ACO.roundUpHalf(16*60+30) === 17*60 && ACO.roundUpHalf(16*60+59) === 17*60 && ACO.roundUpHalf(17*60) === 17*60+30, 'rounding: 4:10 → 4:30, 4:30 → 5:00, 4:59 → 5:00 (owner 12/9)');
ok(ACO.wall(cst(D1, '17:00')).hm === '17:00' && ACO.ampm('17:42') === '5:42 PM', 'Central time and the 12-hour label');

console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
