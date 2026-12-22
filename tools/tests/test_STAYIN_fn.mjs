// test_STAYIN_fn.mjs [build-dir] — patch STAYIN, the server side: the auto clock-out after 5 PM Central
// (netlify/functions/_lib/autoclockout.js, run by x10-scheduled.js). Made-up people and a mocked Supabase (gc_kv and the lead-inbox
// store, compare-and-set on updated_at) in this process; nothing leaves this computer.
//   A. before 5 PM Central nothing happens
//   B. the owner's rule of 12/14 (patch PAYREVIEW, replaces "at the last activity"): an hourly person still clocked in with no CRM
//      activity AFTER 5 PM is clocked out AT 5:00 PM once the idle minutes after 5 PM have passed (crew row gc_timeclock_<e-mail> and
//      the office's "timesheets"), marked "auto clock-out (left after 5 PM)", with a "Check clock-out" card for the office. Worked after
//      5 PM, or clocked in after 5 PM → never clocked out, one card the next morning. Salaried, owner, pay-record says salary, typed in
//      by the office, 🚨 call-out → untouched
//   C. idempotent (a second run changes nothing); the person who worked late stays clocked in all evening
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
  { id: 'u8', name: 'Manny Manual', email: 'manny@grayco-cs.com', role: 'Field', payType: 'hourly', active: true },
  { id: 'u9', name: 'Lena Late', email: 'lena@grayco-cs.com', role: 'Field', payType: 'hourly', active: true }];
/* the office's "Check clock-out" cards (✅ Approvals), wherever the row lives */
const cards = () => { const out = []; for (const m of Object.values(T)) for (const row of m.values()) { let v = row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { continue; } }
  (Array.isArray(v) ? v : [v]).forEach(x => { if (x && x.kind === 'clockout_review') out.push(x); }); } return out; };
const cardFor = id => cards().filter(c => JSON.stringify(c).includes(id));
const own = () => (kv('gc_office_tasks') || []).filter(t => t.kind === 'auto_clockout');   /* the people's own morning notes (the cards' To-Dos are the office's) */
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
    entry('TS_M', 'Manny Manual', { manual: true }), entry('TS_E', 'Manny Manual', { emergency: true, clockIn: '19:00' }), entry('TS_H', 'Hank Crew'),
    entry('TS_X', 'Lena Late', { clockIn: '17:30', actualIn: '17:28' })];   /* the office merged Hank's punch in too */
  put('timesheets', opt.textShape ? JSON.stringify(ts) : ts);
  act(D1, 'hank@grayco-cs.com', '478-700,960-1002', '16:42');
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

section('B. no CRM activity after 5 PM → out AT 5:00 PM (owner 12/14, patch PAYREVIEW)');
snap = JSON.stringify(kv('timesheets'));
r = await run(D1, '17:20');
ok(r.out === 0 && JSON.stringify(kv('timesheets')) === snap && !findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut && !cards().length, '5:20 PM: not decided yet (30 minutes after 5 PM have to pass)', r);
r = await run(D1, '18:15');
let h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H'), ht = findE('timesheets', 'TS_H');
ok(h.clockOut === '17:00' && h.autoOut === true && h.autoOutWhy === 'auto clock-out (left after 5 PM)' && h.autoOutLast === '16:42' && h.autoOutIdleMin === 30, 'Hank (crew row), last activity 4:42 PM: clocked out at 5:00 PM, not 6:15; last activity kept for the office', h);
ok(ht.clockOut === '17:00' && ht.autoOut === true, 'the same entry in the office\'s "timesheets" too', ht);
ok(Date.parse(h.updatedAt) === NOW && h.manual === false, 'save stamp = now (the newer copy wins every merge); still not "manual"', h);
ok(findE('gc_timeclock_hank_grayco_cs_com', 'TS_H0').clockOut === '17:05' && !findE('gc_timeclock_hank_grayco_cs_com', 'TS_H0').autoOut, 'his earlier, closed day untouched');
let l = findE('gc_timeclock_holly_grayco_cs_com', 'TS_L');
ok(l.clockOut === '17:00' && l.autoOutLast === '15:02', 'Holly, last activity 3:02 PM → 5:00 PM (never docked back to 3 PM), last activity kept for the office', l);
ok(!findE('timesheets', 'TS_O').clockOut, 'Olivia worked after 5 PM (last 5:50 PM) → still clocked in');
ok(!findE('timesheets', 'TS_X').clockOut && !cardFor('TS_X').length, 'Lena clocked in at 5:28 PM → not clocked out, no card that evening');
ok(['TS_S', 'TS_W', 'TS_P'].every(id => !findE('timesheets', id).clockOut && !findE('timesheets', id).autoOut), 'salaried / owner / payroll profile says salary → never clocked out');
const n1 = findE('timesheets', 'TS_N');
ok(n1.clockOut === '17:00' && n1.autoOut === true && n1.autoOutLast === '', 'hourly with no activity row that day → 5:00 PM too (the card lets the office fix it)', n1);
ok(['TS_H', 'TS_L', 'TS_N'].every(id => cardFor(id).length === 1) && cards().length === 3, 'one "Check clock-out" card for the office per auto clock-out', cards().map(c => c.title || c.id));
ok(!findE('timesheets', 'TS_M').clockOut && !findE('timesheets', 'TS_E').clockOut, 'typed in by the office / 🚨 call-out → untouched');
ok(r.out === 3 && r.active === 1 && r.noActivity === 1 && r.cards === 3 && r.idleMin === 30, 'the run\'s report', r);
let log = ikv('gc_auto_clockout_log_2026-12') || [];
ok(log.length === 3 && log.some(x => x.id === 'TS_H' && x.out === '17:00' && x.email === 'hank@grayco-cs.com' && x.where.length === 2), 'kept in the service-only record (lead-inbox store)', log);
ok(!T.gc_kv.has('gc_auto_clockout_log_2026-12'), 'the record is not in gc_kv (staff never read others\' clock times there)');

section('C. idempotent; the person who worked late');
const atH = at('gc_timeclock_hank_grayco_cs_com'), atT = at('timesheets');
r = await run(D1, '18:17');
ok(r.out === 0 && at('gc_timeclock_hank_grayco_cs_com') === atH && at('timesheets') === atT && (ikv('gc_auto_clockout_log_2026-12') || []).length === 3 && cards().length === 3, 'a second run changes nothing (no second card)', r);
r = await run(D1, '18:25');
let o = findE('timesheets', 'TS_O');
ok(!o.clockOut && !o.autoOut && !cardFor('TS_O').length, 'Olivia idle 35 min at 6:25 → still not clocked out: she worked after 5 PM, the office sets the time', o);

section('D. a stale page writes over it');
{ const v = kv('gc_timeclock_hank_grayco_cs_com'); v.find(e => e.id === 'TS_H').clockOut = '21:00'; v.find(e => e.id === 'TS_H').updatedAt = new Date(cst(D1, '21:00')).toISOString(); put('gc_timeclock_hank_grayco_cs_com', v); }
r = await run(D1, '21:04');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '17:00' && h.autoOut === true && r.restored === 1, 'no CRM activity near 9 PM → 5:00 PM put back', [h, r]);
act(D1, 'nate@grayco-cs.com', '1250-1258', '20:58');
{ const v = kv('timesheets'); v.find(e => e.id === 'TS_N').clockOut = '21:00'; v.find(e => e.id === 'TS_N').updatedAt = new Date(cst(D1, '21:00')).toISOString(); put('timesheets', v); }
r = await run(D1, '21:06');
let nn = findE('timesheets', 'TS_N');
ok(nn.clockOut === '21:00' && nn.autoOut === false && nn.autoOutWas === '17:00' && r.kept === 1, 'Nate came back and worked until 9 PM → his 9:00 PM stands (no longer marked auto)', [nn, r]);

section('E. the office\'s edit stands; the next-morning To-Do');
{ const v = kv('gc_timeclock_holly_grayco_cs_com'); Object.assign(v[0], { clockOut: '16:30', manual: true, updatedAt: new Date(cst(D1, '21:10')).toISOString() }); put('gc_timeclock_holly_grayco_cs_com', v); }
r = await run(D1, '21:12');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '16:30', 'the office set Holly to 4:30 PM → kept');
r = await run(D2, '05:50');
ok(!own().length, 'no note before 6 AM');
r = await run(D2, '06:30');
let tasks = own();
const th = tasks.find(t => (t.assignees || []).includes('hank@grayco-cs.com'));
ok(tasks.length === 1 && th && th.personal === true && /clocked out automatically at 5:00 PM — fix it if that's wrong/.test(th.label) && th.forUser === 'hank@grayco-cs.com', 'Hank: one To-Do of his own, "…at 5:00 PM — fix it if that\'s wrong"', tasks);
ok(!tasks.some(t => /olivia|holly|nate|lena/.test(JSON.stringify(t.assignees))), 'no note for those who kept working (Olivia, Nate), came in late (Lena) or the one the office fixed (Holly)');
o = findE('timesheets', 'TS_O');
ok(!o.clockOut && cardFor('TS_O').length === 1 && !findE('timesheets', 'TS_X').clockOut && cardFor('TS_X').length === 1, 'the next morning: Olivia (worked late) and Lena (came in after 5 PM) are still not clocked out — one card each for the office', cards().map(c => c.title || c.id));
r = await run(D2, '06:32');
ok(own().length === 1 && cards().length === 5, 'never twice (note and cards)', [own().length, cards().length]);

section('F. the setting and the ⚡ switch');
seed({ settings: { autoOutIdleMin: 60 } });
r = await run(D1, '17:45');
ok(!findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut && r.idleMin === 60, 'autoOutIdleMin 60: 5:45 PM → Hank still clocked in', r);
r = await run(D1, '18:15');
ok(findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut === '17:00', '… 6:15 PM → out at 5:00 PM');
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
ok(h.clockOut === '17:00' && h.autoOut, 'a punch left open yesterday is closed at 5:00 PM the next morning', h);
ok(typeof T.gc_kv.get('timesheets').value === 'string' && findE('timesheets', 'TS_N').clockOut === '17:00', '"timesheets" kept as text stays text');
seed();
put('timesheets__manifest', { chunked: true, count: 2, total: 8, at: '2026-12-08T10:00:00Z' });
const tsAt = at('timesheets');
r = await run(D1, '18:15');
ok(at('timesheets') === tsAt && r.timesheetsChunked === true && findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut === '17:00', '"timesheets" in pieces: not edited (signatures); the crew row still is', r);

section('H. no texts, no e-mails');
ok(!EXT.length, 'nothing left for Twilio / Resend / anywhere', EXT);
ok(ACO.roundUpHalf(16*60+10) === 16*60+30 && ACO.roundUpHalf(16*60+30) === 17*60 && ACO.roundUpHalf(16*60+59) === 17*60 && ACO.roundUpHalf(17*60) === 17*60+30, 'rounding: 4:10 → 4:30, 4:30 → 5:00, 4:59 → 5:00 (owner 12/9)');
ok(ACO.wall(cst(D1, '17:00')).hm === '17:00' && ACO.ampm('17:42') === '5:42 PM', 'Central time and the 12-hour label');

console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
