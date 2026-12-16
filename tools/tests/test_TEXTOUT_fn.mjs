// test_TEXTOUT_fn.mjs [build-dir] — patch TEXTOUT (owner 12/9): an hourly employee texts "out" / "out 5" / "clock out at 4:45"
// to the GrayCo Text number → clocked out at that EXACT time (never rounded), replacing the auto clock-out; one answer back.
// netlify/functions/_lib/textclockout.js through missed-call.js's inbound-text path, and autoclockout.js afterwards.
// Made-up people (555 numbers) and a mocked Supabase / Twilio in this process; nothing leaves this computer. Phones are never printed.
//   A. the words: accepted forms, times (345 / 5 / 5pm / 4:45 / 17:00), what is NOT a clock-out (PO / lead codes, STOP, chat)
//   B. "out" with no time → the minute it arrived; "out 5" → 5:00 PM exactly; one reply "✓ Clocked out at …"; both copies
//   C. replaces an auto clock-out (autoOutWas kept, autoOut false), the auto log is closed (no morning To-Do; a made one withdrawn)
//   D. the auto clock-out never overrides it afterwards; a stale page writing over it → put back
//   E. the office's edit wins ("the office already set your time — call them"); before clock-in / > 15 min ahead → helpful, nothing changed
//   F. salaried / owner / not staff / two records on one phone → not this (the text goes on as before); a retried webhook → once
//   G. yesterday's entry before 7 AM (needs a time); a second text corrects the first; the record (no phones in it)
//   H. the page tag (tools/patch_TEXTOUT.py, idempotent)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CRM_URL: 'https://crm.grayco-cs.com',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550100' });
['SUPABASE_SERVICE_ROLE_KEY', 'X10_OFF', 'RESEND_API_KEY', 'CUST_QUIET_OFF'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).replace(/\d{10}/g, '##########').slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);

/* ── the fake Supabase + Twilio ── */
const T = { gc_kv: new Map(), gc_lead_inbox_kv: new Map() };
const SMS = [], EXT = [];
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
  if (u.host === 'api.twilio.com') { const b = new URLSearchParams(String(opts.body || '')); SMS.push({ to: b.get('To'), from: b.get('From'), body: b.get('Body') }); return res(201, { sid: 'SMx' }); }
  if (u.host !== 'sb.test') { EXT.push(u.host + u.pathname); return res(200, { id: 'x' }); }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (!tm || !T[tm[1]]) return res(404, { code: 'PGRST205', message: 'not here' });
  const map = T[tm[1]];
  if (m === 'GET') return res(200, JSON.parse(JSON.stringify(sel(map, u.searchParams))));
  const b = JSON.parse(opts.body || '{}');
  if (m === 'POST') { for (const r of [].concat(b)) map.set(r.key, { key: r.key, value: JSON.parse(JSON.stringify(r.value)), updated_at: stamp() }); return res(201, ''); }
  if (m === 'PATCH') { const hit = sel(map, u.searchParams); hit.forEach(r => { r.value = JSON.parse(JSON.stringify(b.value)); r.updated_at = stamp(); }); return res(200, hit.map(r => ({ key: r.key }))); }
  return res(405, {});
};
const put = (k, v, t) => (t || T.gc_kv).set(k, { key: k, value: JSON.parse(JSON.stringify(v)), updated_at: stamp() });
const kv = k => { const r = T.gc_kv.get(k); if (!r) return undefined; const v = r.value; return typeof v === 'string' ? JSON.parse(v) : v; };
const ikv = k => { const r = T.gc_lead_inbox_kv.get(k); if (!r) return undefined; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; };
const findE = (key, id) => (kv(key) || []).find(e => e.id === id);

const MC = require(FN + '/missed-call.js');
const X10 = require(FN + '/x10-scheduled.js');
const AUTO = require(FN + '/_lib/automations.js');
const TX = require(FN + '/_lib/textclockout.js');
let NOW = 0; MC._now = () => NOW; X10._now = () => NOW;
const cst = (day, hm) => Date.parse(day + 'T' + hm + ':00-06:00');   /* December: Central = UTC-6 */
const D1 = '2026-12-08', D2 = '2026-12-09';
const HANK = '9015550111', HOLLY = '9015550112', SAM = '9015550113', OWN = '9015550114', MANNY = '9015550115', TWIN = '9015550116', STRANGER = '9015550199', GC = '9015550100';
const USERS = [
  { id: 'u1', name: 'Hank Crew', email: 'hank@grayco-cs.com', phone: '(901) 555-0111', role: 'Field', payType: 'hourly', hourlyRate: 22, active: true },
  { id: 'u3', name: 'Holly Hourly', email: 'holly@grayco-cs.com', cell: '901-555-0112', role: 'Field', hourlyRate: 20, active: true },
  { id: 'u4', name: 'Sam Salary', email: 'sam@grayco-cs.com', phone: '9015550113', role: 'Project Manager', payType: 'salary', salary: 60000, active: true },
  { id: 'u5', name: 'Owner Demo', email: 'owner@grayco-cs.com', phone: '9015550114', role: 'Admin', payType: 'owner', active: true },
  { id: 'u8', name: 'Manny Manual', email: 'manny@grayco-cs.com', phone: '9015550115', role: 'Field', payType: 'hourly', active: true },
  { id: 'u9', name: 'Tia Twin', email: 'tia@grayco-cs.com', phone: '9015550116', role: 'Field', payType: 'hourly', active: true },
  { id: 'u10', name: 'Tom Twin', email: 'tom@grayco-cs.com', phone: '9015550116', role: 'Field', payType: 'hourly', active: true }];
const entry = (id, user, extra) => Object.assign({ id, user, date: D1, clockIn: '08:00', actualIn: '07:58', clockOut: '', manual: false, updatedAt: '2026-12-08T13:58:00.000Z' }, extra || {});
const act = (day, email, ranges, lastHm) => put('gc_activity_' + day + '__' + email.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  { email, day, d: { P1: { k: 'pc', app: 'desk', m: ranges, last: new Date(cst(day, lastHm)).toISOString() } } });
function seed(){
  T.gc_kv.clear(); T.gc_lead_inbox_kv.clear(); SMS.length = 0;
  put('users', USERS);
  put('payrollProfiles', []);
  put('gc_office_tasks', []);
  put('gc_timeclock_hank_grayco_cs_com', [entry('TS_H', 'Hank Crew')]);
  put('gc_timeclock_holly_grayco_cs_com', [entry('TS_L', 'Holly Hourly')]);
  put('timesheets', [entry('TS_H', 'Hank Crew'), entry('TS_S', 'Sam Salary'), entry('TS_W', 'Owner Demo'), entry('TS_M', 'Manny Manual', { manual: true, clockOut: '16:00' }),
    entry('TS_T', 'Tia Twin'), entry('TS_U', 'Tom Twin')]);
  act(D1, 'hank@grayco-cs.com', '478-700,900-945', '15:45');
  act(D1, 'holly@grayco-cs.com', '470-902', '15:02');
}
let sidN = 0;
const text = async (from, body, day, hm, sid) => { NOW = cst(day, hm); SMS.length = 0; AUTO._t.reset(); return MC._test.inboundSms({ From: '+1' + from, To: '+1' + GC, Body: body, MessageSid: sid || 'SMtest' + (++sidN) }); };
const auto = async (day, hm) => { NOW = cst(day, hm); AUTO._t.reset(); return X10._test.autoClockOut(); };
const repliesTo = ph => SMS.filter(x => x.to === '+1' + ph);

section('A. the words');
const P = b => TX.parse(b);
for (const b of ['out', 'Out.', 'OUT!', 'clock out', 'Clocking out', 'clocked out', 'clockout', 'clock-out', 'off the clock', "I'm out", 'out now'])
  ok(P(b) && P(b).time === null, 'accepted, no time: "' + b + '"');
const times = [['out 5', 5, 0, false], ['out 5pm', 17, 0, true], ['out 5 PM', 17, 0, true], ['out 5:00 p.m.', 17, 0, true], ['clock out at 4:45', 4, 45, false], ['clocked out 445', 4, 45, false],
  ['out at 17:00', 17, 0, true], ['out 345', 3, 45, false], ['clocking out @ 4:30pm', 16, 30, true], ['Clocked out at 1700', 17, 0, true], ['off the clock at 4', 4, 0, false]];
for (const [b, h, m, fx] of times) { const r = P(b); ok(r && r.time && r.time.h === h && r.time.m === m && r.time.fixed === fx, 'time: "' + b + '" → ' + h + ':' + String(m).padStart(2, '0') + (fx ? '' : ' (AM or PM by the day)'), r); }
for (const b of ['Q032 out', 'Q032 we are out of shingles', 'PO Q032 out at 5', 'A12 good', 'L7 BAD', 'STOP', 'stop', 'START', 'out of shingles', 'outside', 'without', 'out 25', 'out 5:75',
  'GOOD', 'C', 'yes', 'clock in', 'in', 'running out at 5 for material', 'are you out?', 'out out', 'rated L7', 'S251 note out today'])
  ok(P(b) === null, 'not a clock-out: "' + b + '"');
const rs = (t, inM, nowM) => TX.resolve(TX.parseTime(t), inM, nowM, true);
ok(rs('5', 480, 17 * 60 + 10).min === 17 * 60, '"5" after an 8 AM clock-in at 5:10 PM → 5:00 PM');
ok(rs('345', 480, 17 * 60 + 10).min === 15 * 60 + 45, '"345" → 3:45 PM (3:45 AM is before the clock-in)');
ok(rs('11', 480, 13 * 60).min === 11 * 60, '"11" at 1 PM → 11:00 AM (11 PM is ahead)');
ok(rs('445', 480, 16 * 60 + 35).min === 16 * 60 + 45, '"445" at 4:35 PM → 4:45 PM (within 15 minutes ahead)');
ok(rs('6pm', 480, 17 * 60).why === 'ahead', '"6pm" at 5 PM → more than 15 minutes ahead');
ok(rs('7am', 480, 17 * 60).why === 'before', '"7am" with an 8 AM clock-in → before the clock-in');

section('B. "out" / "out 5" — exact time, one reply');
seed();
let r = await text(HANK, 'out', D1, '15:47');
let h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H'), ht = findE('timesheets', 'TS_H');
ok(r.textClockOut && h.clockOut === '15:47' && h.outByText === true && h.autoOut === false && Date.parse(h.outTextAt) === NOW, '"out" at 3:47 PM → 3:47 PM exactly (not rounded to 4:00)', h);
ok(ht.clockOut === '15:47' && ht.outByText === true, 'the same entry in the office\'s "timesheets" too', ht);
ok(SMS.length === 1 && repliesTo(HANK).length === 1 && repliesTo(HANK)[0].body === '✓ Clocked out at 3:47 PM (Tue 12/8). If that\'s wrong, text the right time like: out 4:45', 'ONE reply, to him only: "✓ Clocked out at 3:47 PM (Tue 12/8). If that\'s wrong, text the right time like: out 4:45"', SMS.map(x => x.body));
ok(repliesTo(HANK)[0].from === '+1' + GC, '… from the GrayCo Text number he texted');
r = await text(HANK, 'out 5', D1, '17:05');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '17:00' && h.outByText && SMS.length === 1 && /✓ Clocked out at 5:00 PM \(Tue 12\/8\)/.test(SMS[0].body), 'stopped at 3:45, went somewhere, "out 5" → counts until 5:00 PM (replaces his earlier text)', [h, SMS.map(x => x.body)]);
seed();
r = await text(HOLLY, 'clock out at 4:52', D1, '16:55');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '16:52', 'hourly by rate (no pay type) + phone in "cell": 4:52 PM exactly (never rounded up)');
r = await text(HOLLY, 'clocked out 445', D1, '17:20');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '16:45', '"clocked out 445" → 4:45 PM');
r = await text(HOLLY, 'out at 17:00', D1, '17:20');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '17:00', '"out at 17:00" → 5:00 PM');
r = await text(HOLLY, 'out 5pm', D1, '18:40');
ok(findE('gc_timeclock_holly_grayco_cs_com', 'TS_L').clockOut === '17:00' && SMS.length === 1, '"out 5pm" texted at 6:40 PM (customer quiet hours) → 5:00 PM, the answer still goes at once', SMS.length);

section('C. replaces the auto clock-out; no morning To-Do');
seed();
r = await auto(D1, '18:15');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
/* PAYREVIEW (owner 12/14, replaces "at the last activity"): no CRM activity after 5 PM → clocked out AT 5:00 PM (+ an office card) */
ok(h.autoOut === true && h.clockOut === '17:00', 'first the auto clock-out: no activity after 5 PM → 5:00 PM (PAYREVIEW)', h);
r = await text(HANK, 'out 5:30', D1, '18:20');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H'); ht = findE('timesheets', 'TS_H');
ok(h.clockOut === '17:30' && h.outByText && h.autoOut === false && h.autoOutWas === '17:00' && ht.clockOut === '17:30' && ht.autoOutWas === '17:00', 'his text replaces it: 5:30 PM, outByText, autoOut false, autoOutWas 5:00 PM kept for the office', [h, ht]);
let alog = ikv('gc_auto_clockout_log_2026-12') || [];
alog = alog.filter(x => x.id === 'TS_H');
ok(alog.length === 1 && alog[0].superseded === 'text', 'the auto clock-out record is closed (superseded: text), kept', alog);
r = await auto(D2, '06:30');
ok(!(kv('gc_office_tasks') || []).some(t => t.entryId === 'TS_H'), 'next morning: no "you were clocked out automatically" To-Do');
/* a To-Do already made, then the text before 7 AM → withdrawn (kept, marked done) */
seed();
await auto(D1, '18:15'); await auto(D2, '06:05');
let tasks = (kv('gc_office_tasks') || []).filter(t => t.entryId === 'TS_H');
ok(tasks.length === 1 && !tasks[0].done, 'the 6 AM note was made', tasks);
r = await text(HANK, 'out 5:15pm', D2, '06:20');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H'); tasks = (kv('gc_office_tasks') || []).filter(t => t.entryId === 'TS_H');
ok(h.clockOut === '17:15' && h.outByText && h.date === D1, 'before 7 AM a text fixes YESTERDAY\'s auto clock-out: 5:15 PM', h);
ok(tasks.length === 1 && tasks[0].done === true && tasks[0].withdrawn, 'the note is withdrawn (marked done, kept — never deleted)', tasks);
ok(SMS.length === 1 && /\(Tue 12\/8\)/.test(SMS[0].body), 'one reply naming yesterday (Tue 12/8)', SMS.map(x => x.body));

section('D. the auto clock-out never overrides it afterwards');
seed();
r = await text(HANK, 'out', D1, '15:47'); SMS.length = 0;
for (const hm of ['17:00', '18:15', '21:00', '23:58']) await auto(D1, hm);
await auto(D2, '06:10'); await auto(D2, '06:40');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '15:47' && h.outByText && !h.autoOut && !(ikv('gc_auto_clockout_log_2026-12') || []).some(x => x.id === 'TS_H') && !(kv('gc_office_tasks') || []).some(t => t.entryId === 'TS_H'), 'every later auto run: 3:47 PM stands, no auto record, no To-Do', h);
/* a stale page saves its old copy (still open) over it */
{ const v = kv('gc_timeclock_hank_grayco_cs_com'); Object.assign(v[0], { clockOut: '', outByText: undefined, updatedAt: new Date(cst(D1, '18:00')).toISOString() }); delete v[0].outByText; put('gc_timeclock_hank_grayco_cs_com', v); }
r = await auto(D1, '18:16');
h = findE('gc_timeclock_hank_grayco_cs_com', 'TS_H');
ok(h.clockOut === '15:47' && h.outByText === true && !h.autoOut && r.textRestored === 1 && r.out === 0, 'a stale page re-opened it → his 3:47 PM is put back (not an auto clock-out)', [h, r]);
{ const v = kv('timesheets'); Object.assign(v.find(e => e.id === 'TS_H'), { clockOut: '17:30', updatedAt: new Date(cst(D1, '12:00')).toISOString() }); put('timesheets', v); }
NOW = cst(D1, '12:30'); AUTO._t.reset();
r = await auto(D1, '12:30');
ok(findE('timesheets', 'TS_H').clockOut === '15:47' && r.textRestored === 1 && r.idle, 'outside the auto window too (12:30): a page writing 5:30 PM over it → put back', r);
ok(!SMS.length, 'the auto runs text nobody');

section('E. the office wins; times that cannot be');
seed();
r = await text(MANNY, 'out 5', D1, '17:10');
ok(findE('timesheets', 'TS_M').clockOut === '16:00' && r.textOut === 'office' && SMS.length === 1 && SMS[0].body === 'GrayCo: the office already set your time for Tue 12/8 — call them to change it.', 'an office-typed entry → untouched; "the office already set your time — call them to change it"', [r.textOut, SMS.map(x => x.body)]);
r = await text(HANK, 'out', D1, '16:00');
{ const v = kv('timesheets'); Object.assign(v.find(e => e.id === 'TS_H'), { clockOut: '16:30', manual: true, updatedAt: new Date(cst(D1, '16:10')).toISOString() }); put('timesheets', v); }
r = await text(HANK, 'out 5', D1, '17:05');
ok(findE('timesheets', 'TS_H').clockOut === '16:30' && findE('gc_timeclock_hank_grayco_cs_com', 'TS_H').clockOut === '16:00' && r.textOut === 'office', 'the office edited his texted entry → a later text never touches it', r.textOut);
r = await auto(D1, '18:20');
ok(findE('timesheets', 'TS_H').clockOut === '16:30' && (ikv('gc_text_clockout_log_2026-12') || [])[0].superseded === 'office', '… and the auto run does not put the text back over the office (record superseded: office)');
seed();
r = await text(HANK, 'out 7am', D1, '15:00');
ok(!findE('timesheets', 'TS_H').clockOut && r.textOut === 'before' && SMS.length === 1 && /7:00 AM is before you clocked in \(8:00 AM, Tue 12\/8\) — nothing changed/.test(SMS[0].body), 'before the clock-in → "7:00 AM is before you clocked in … nothing changed"', SMS.map(x => x.body));
r = await text(HANK, 'out 6pm', D1, '15:00');
ok(!findE('timesheets', 'TS_H').clockOut && r.textOut === 'ahead' && /6:00 PM is more than 15 minutes from now — nothing changed/.test(SMS[0].body), 'more than 15 minutes ahead → nothing changed, helpful answer', SMS.map(x => x.body));
r = await text(HANK, 'out 3:10', D1, '15:00');
ok(findE('timesheets', 'TS_H').clockOut === '15:10', 'up to 15 minutes ahead is fine ("out 3:10" at 3:00)');
seed(); put('timesheets', []); put('gc_timeclock_hank_grayco_cs_com', []);
r = await text(HANK, 'out', D1, '15:00');
ok(r.textOut === 'not clocked in' && SMS.length === 1 && /not clocked in today \(Tue 12\/8\)/.test(SMS[0].body), 'not clocked in today → says so, nothing changed', SMS.map(x => x.body));

section('F. not this: other people, other commands, retries');
seed();
const before = JSON.stringify(kv('timesheets'));
for (const [ph, who] of [[SAM, 'salaried PM'], [OWN, 'an Owner'], [STRANGER, 'a number not on file'], [TWIN, 'two staff records on one phone']]) {
  r = await text(ph, 'out', D1, '17:10');
  ok(!(r && r.textClockOut) && JSON.stringify(kv('timesheets')) === before && !SMS.some(x => /Clocked out|clocked in/.test(x.body)), who + ': not a clock-out (goes on as before)', r && Object.keys(r));
}
r = await text(HANK, 'STOP', D1, '17:10');
ok(r && r.optout && !findE('timesheets', 'TS_H').clockOut, 'STOP from an hourly phone → the opt-out, not a clock-out');
r = await text(HANK, 'out', D1, '17:12');
ok(r.textClockOut && findE('timesheets', 'TS_H').clockOut === '17:12' && !SMS.length, 'after STOP the clock-out still works, but nothing is texted to an opted-out phone');
seed();
for (const b of ['Q032 out at 5', 'A12 good', 'L7 BAD', 'S251 note out today']) {
  r = await text(HANK, b, D1, '17:10');
  ok(!(r && r.textClockOut) && !findE('timesheets', 'TS_H').clockOut, 'staff command "' + b + '" → not a clock-out (the staff commands get it)');
}
seed();
r = await text(HANK, 'out', D1, '17:10', 'SMretry1');
r = await text(HANK, 'out', D1, '17:11', 'SMretry1');
ok(findE('timesheets', 'TS_H').clockOut === '17:10' && !SMS.length && r.textOut === 'already handled', 'Twilio retries the same message → handled once, no second reply', r.textOut);

section('G. yesterday; the record');
seed();
r = await text(HANK, 'out', D2, '06:15');
ok(!findE('timesheets', 'TS_H').clockOut && r.textOut === 'need a time' && /still clocked in from Tue 12\/8 — text the time you stopped/.test(SMS[0].body), 'still open from yesterday, "out" with no time before 7 AM → asks for the time', SMS.map(x => x.body));
r = await text(HANK, 'out 445', D2, '06:16');
ok(findE('timesheets', 'TS_H').clockOut === '16:45', '"out 445" → yesterday 4:45 PM');
r = await text(HANK, 'out 4:30', D2, '06:18');
const tlog = ikv('gc_text_clockout_log_2026-12') || [];
ok(tlog.length === 1 && tlog[0].out === '16:30' && tlog[0].history.length === 1 && tlog[0].history[0].out === '16:45' && tlog[0].email === 'hank@grayco-cs.com', 'one record per entry; the earlier text kept in its history (archived)', tlog);
ok(!/\d{10}|555/.test(JSON.stringify(tlog)), 'no phone numbers in the record');
ok(!T.gc_kv.has('gc_text_clockout_log_2026-12'), 'the record lives in the service-only store, not gc_kv');
seed();
r = await text(HANK, 'out', D2, '08:30');
ok(r.textOut === 'not clocked in' && !findE('timesheets', 'TS_H').clockOut, 'after 7 AM yesterday\'s entry is the office\'s (today has none → "not clocked in")');
ok(!EXT.length, 'nothing else left this process', EXT);

section('H. the page tag (patch_TEXTOUT.py)');
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'textout-'));
  const f = path.join(tmp, 'index.html');
  fs.copyFileSync(path.join(BUILD, 'index.html'), f);
  const was = fs.readFileSync(f, 'utf8');
  let o1 = '', o2 = '';
  if (was.includes('__GC_PATCH_TEXTOUT__')) { o1 = 'TEXTOUT: patched (built)'; o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTOUT.py'), f]).toString(); }
  else { o1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTOUT.py'), f]).toString(); o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTOUT.py'), f]).toString(); }
  const src = fs.readFileSync(f, 'utf8');
  ok(/patched/.test(o1) && /already patched/.test(o2), 'idempotent: "already patched" on the second run', [o1, o2]);
  ok(src.includes('📱 clocked out by text') && src.includes('data-ts-text="1"') && src.split('__GC_PATCH_TEXTOUT__').length === 2, 'Timesheets: "📱 clocked out by text" tag by the OUT time');
  const line = src.split('\n').find(l => l.includes('data-ts-text="1"')) || '';
  ok(!/#0e1a2b|#12233c|#1e3a5f|navy/i.test(line.slice(line.indexOf('data-ts-text'))) && /#dcfce7/.test(line), 'a small light tag (no navy)');
  /* render the cell with the patched expression */
  const m = /(\+'<td style="padding:6px 8px;">'\+\(r\.clockOut\|\|'—'\).*?\+'<\/td>')/.exec(line);
  let html = ''; try { html = new Function('r', 'return ""' + m[1] + ';')({ clockOut: '17:00', outByText: true, outTextAt: new Date(cst(D1, '17:05')).toISOString(), outTextSaid: 'out 5 <b>', autoOutWas: '16:00' }); } catch (e) { html = 'ERR ' + e.message; }
  ok(/📱 clocked out by text/.test(html) && /replaced the auto clock-out 16:00/.test(html) && !/<b>/.test(html) && !/⏱ auto clock-out/.test(html), 'renders: the tag, what it replaced in the tooltip, their words escaped, no auto tag', html);
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
