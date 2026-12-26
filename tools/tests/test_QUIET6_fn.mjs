// test_QUIET6_fn.mjs — patch QUIET6 (owner 12/8: "No texts after 6 PM for any employees unless emergency; admin can get them up to
// 9 PM for their company"). Offline: mocked clock, KV, people and Twilio (nothing is sent).
//   A. _lib/staffquiet.js: the window by tier (employees 6 PM → 7 AM, Owners 9 PM → 7 AM, weekends unchanged), the saved setting.
//   B. _lib/smsalert.js notify / flushHeld: an employee's text held at 6:05 PM and sent at 7 AM; an Owner's sent at 8:55 PM, held at
//      9:05 PM (sent at 7 AM); an emergency at 11 PM reaches both; an Executive is an employee here.
//   C. a direct reply to a staff member's own text at 8 PM goes (they texted us).
//   D. staffDirect (a proactive text outside notify, e.g. a customer's appointment reply → the PM): held at 6:05 PM for an employee.
//   E. phone pushes (_lib/staffpush.js send): an employee's held at 6:05 PM, an Owner's not; the 7 AM bundle only takes
//      what is due (an employee's stays held between 6 and 9 PM while an Owner's goes).
//   F. the index.html patch: idempotent, the two start times in the setting.
// Usage: NODE_PATH=<node_modules> node tools/tests/test_QUIET6_fn.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..', '..'), FN = path.join(ROOT, 'netlify/functions');
const build = process.argv[2] || ROOT;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
process.env.TWILIO_FROM = '+19015550999'; process.env.CRM_URL = 'https://crm.test';
delete process.env.SMS_ALERTS_OFF;

const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), SP = require(path.join(FN, '_lib/staffpush.js'));
const AU = require(path.join(FN, '_lib/automations.js')); AU.isOn = async () => true;   /* staff_text_alerts ON (no database here) */
/* TEXTDIET (owner 12/16): routine kinds default to 🔔 now; this test is about quiet hours, so an admin has set every kind to Text
   (an explicit choice, which still wins) */
const ST = require(path.join(FN, '_lib/stafftext.js'));
ST.settings = async () => ST.clean({ modes: Object.fromEntries(ST.KINDS.map(k => [k.id, 'text'])), chosen: Object.fromEntries(ST.KINDS.map(k => [k.id, true])), dv: ST.DEFV });

const OWN = 'owner1@grayco-cs.com', EXE = 'gm@grayco-cs.com', EMP = 'pat@grayco-cs.com';
const USERS = [
  { name: 'Olive Owner', email: OWN, role: 'admin', cell: '9015550001', active: true, title: 'Owner 1' },
  { name: 'Gary Manager', email: EXE, role: 'admin', cell: '9015550005', active: true, adminTier: 'executive' },
  { name: 'Pat PM', email: EMP, role: 'PM', cell: '9015550003', active: true }
];
const STAFF = [{ email: OWN, role: 'admin', admin_tier: 'owner' }, { email: EXE, role: 'admin', admin_tier: 'executive' }, { email: EMP, role: 'staff' }];
/* Tuesday 12/8/2026 (Central = UTC−6) */
const C = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');
const CELL = { [OWN]: '9015550001', [EXE]: '9015550005', [EMP]: '9015550003' };
let NOW = C('08', '10:00');
const KV = {}, SENT = [];
Object.assign(SA._D, {
  now: () => NOW,
  kvGet: async k => KV[k],
  kvCas: async (k, f) => { const nv = f(KV[k] == null ? null : JSON.parse(JSON.stringify(KV[k]))); if (nv !== undefined) KV[k] = nv; return { ok: true, value: KV[k] }; },
  send: async (to, body, from, tag) => { SENT.push({ to, body, from, tag }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false,
  hours: async () => null,
  people: async () => ({ users: USERS, staff: STAFF }),
  textLog: async () => ({ ok: true })
});
SQ.D.now = () => NOW;
let QSET = SQ.clean(null);   /* the defaults: Owners 9 PM, employees 6 PM, to 7 AM, weekends quiet */
SQ.settings = async () => QSET;
SQ.owners = async () => { const m = {}; require(path.join(FN, '_lib/owners.js')).admins(USERS, STAFF).forEach(x => { m[x.email] = true; }); return m; };
const SETTINGS = { at: 'x', people: { [OWN]: { on: true, newAll: true, emerg: true, phone: CELL[OWN] }, [EXE]: { on: true, newAll: true, emerg: true, phone: CELL[EXE] }, [EMP]: { on: true, newAll: true, newMine: true, emerg: true, phone: CELL[EMP] } } };
const reset = () => { Object.keys(KV).forEach(k => delete KV[k]); KV[SA.KEY] = JSON.parse(JSON.stringify(SETTINGS)); SENT.length = 0; };
const to = () => SENT.map(x => x.to).sort();
const msg = (only, o) => SA.notify(Object.assign({ type: 'jobmsg', only, hold: true, sqOnly: true, thread: 'q6:' + Math.random(), text: 'Team note on S251', link: 'https://crm.test/?jobmsg=P1' }, o || {}));

(async () => {
  console.log('A. the window by tier');
  const set = SQ.clean(null);
  ok(set.from === 21 && set.fromEmp === 18 && set.to === 7, 'defaults: Owners 9 PM, employees 6 PM, until 7 AM', set);
  ok(SQ.clean({ on: true, from: 21, to: 7 }).fromEmp === 18, 'a setting saved before 12/8 (no fromEmp) → employees 6 PM');
  ok(SQ.quiet(C('08', '17:59'), set, 'emp') === false && SQ.quiet(C('08', '18:00'), set, 'emp') === true && SQ.quiet(C('08', '18:05'), set, 'emp') === true, 'an employee: quiet from 6:00 PM');
  ok(SQ.quiet(C('08', '20:59'), set, 'owner') === false && SQ.quiet(C('08', '21:00'), set, 'owner') === true, 'an Owner: quiet from 9:00 PM');
  ok(SQ.quiet(C('09', '06:59'), set, 'emp') === true && SQ.quiet(C('09', '07:00'), set, 'emp') === false && SQ.quiet(C('09', '07:00'), set, 'owner') === false, 'both end at 7:00 AM');
  ok(SQ.quiet(C('08', '19:00'), set) === false, 'no tier (the staff e-mails) = the Owners\' window, as before');
  ok(SQ.quiet(C('12', '12:00'), set, 'owner') === true && SQ.quiet(C('12', '12:00'), set, 'emp') === true, 'Saturday stays quiet all day for both (weekend rule unchanged)');
  const ow = await SQ.owners();
  ok(ow[OWN] === true && !ow[EXE] && !ow[EMP], 'Owner tier by role: the Owner yes, an Executive and a PM no', ow);
  ok(SQ.tierOf(EXE, ow) === 'emp' && SQ.tierOf(OWN, ow) === 'owner', 'an Executive counts as an employee');
  const sp = await SQ.split([OWN, EXE, EMP], C('08', '18:05'));
  ok(JSON.stringify(sp) === JSON.stringify({ quiet: [EXE, EMP], go: [OWN] }), 'at 6:05 PM: the employees quiet, the Owner not', sp);

  console.log('B. staff texts (smsalert notify / flushHeld)');
  reset(); NOW = C('08', '18:05');
  let r = await msg([EMP]);
  ok(SENT.length === 0 && (r.skipped.held || []).includes(EMP), 'an employee\'s text at 6:05 PM is held', r);
  NOW = C('08', '22:00'); let f = await SA.flushHeld();
  ok(SENT.length === 0, 'still held at 10 PM', f);
  NOW = C('09', '07:00'); f = await SA.flushHeld();
  ok(SENT.length === 1 && SENT[0].to === CELL[EMP] && /Team note on S251/.test(SENT[0].body), 'sent at 7:00 AM', SENT);

  reset(); NOW = C('08', '20:55');
  r = await msg([OWN]);
  ok(to().join() === CELL[OWN], 'an Owner\'s text at 8:55 PM goes', r);
  reset(); NOW = C('08', '21:05');
  r = await msg([OWN]);
  ok(SENT.length === 0 && (r.skipped.held || []).includes(OWN), 'an Owner\'s text at 9:05 PM is held', r);
  NOW = C('09', '07:00'); await SA.flushHeld();
  ok(to().join() === CELL[OWN], 'and sent at 7:00 AM');

  reset(); NOW = C('08', '19:30');
  r = await msg([OWN, EXE, EMP]);
  ok(to().join() === CELL[OWN] && (r.skipped.held || []).sort().join() === [EMP, EXE].sort().join(), 'one alert at 7:30 PM: the Owner gets it, the Executive and the PM wait', r);
  NOW = C('08', '20:00'); await SA.flushHeld();
  ok(SENT.length === 1, 'flushHeld between 6 and 9 PM sends nothing held for employees');

  reset(); NOW = C('08', '23:00');
  r = await msg([OWN, EMP], { emergency: true, text: '🚨 Water loss at 12 Oak' });
  ok(to().join() === [CELL[OWN], CELL[EMP]].sort().join(), 'an emergency at 11 PM reaches both', r);
  reset(); NOW = C('12', '11:00');
  r = await msg([OWN, EMP]);
  ok(SENT.length === 0, 'Saturday: both held (weekend rule unchanged)', r);
  reset(); NOW = C('08', '18:05');
  r = await msg([EMP], { sqOnly: false, hold: true });
  ok(SENT.length === 0 && (r.skipped.held || []).includes(EMP), 'a non-team alert to an employee at 6:05 PM is held too', r);
  QSET = SQ.clean({ on: false }); reset(); NOW = C('08', '18:05');
  r = await msg([EMP]); ok(SENT.length === 1, 'quiet hours switched off → it goes', r); QSET = SQ.clean(null);

  console.log('C. a direct reply to a staff member\'s own text');
  reset(); NOW = C('08', '20:00');
  r = await SA.staffInbound(CELL[EMP], 'hello?', 'SMq6a');
  ok(r && r.handled && SENT.length === 1 && SENT[0].to === CELL[EMP] && /your text was not sent/.test(SENT[0].body), 'at 8 PM the answer to a PM\'s own text goes', { r, SENT });

  console.log('D. staffDirect (a proactive text outside notify)');
  reset(); NOW = C('08', '18:05');
  r = await SA.staffDirect(CELL[EMP], 'GrayCo: Pat Sample replied about the 9 AM Wed appointment: \'running late\' — call them: (901) 555-0100', { email: EMP });
  ok(r && r.held === true && SENT.length === 0, 'held at 6:05 PM for an employee', r);
  NOW = C('09', '07:00'); await SA.flushHeld();
  ok(SENT.length === 1 && SENT[0].to === CELL[EMP] && /running late/.test(SENT[0].body), 'sent at 7:00 AM', SENT);
  reset(); NOW = C('08', '18:05');
  r = await SA.staffDirect(CELL[OWN], 'GrayCo: a customer replied', { email: OWN });
  ok(r && r.ok && !r.held && SENT.length === 1, 'an Owner at 6:05 PM: it goes', r);

  console.log('E. phone pushes');
  const held = []; const hold0 = SQ.hold; SQ.hold = async (emails, rec) => { held.push({ emails: emails.slice(), rec }); return { held: emails.length }; };
  NOW = C('08', '18:05');
  let p = await SP.send([OWN, EMP], { title: '💬 Team note', body: 'x' }, { noAway: true });
  ok(JSON.stringify(p.held) === JSON.stringify([EMP]) && held.length === 1 && held[0].emails.join() === EMP && p.none.includes(OWN) && !p.none.includes(EMP), 'at 6:05 PM the employee\'s push is held, the Owner\'s goes on', { p, held });
  held.length = 0; NOW = C('08', '23:00');
  p = await SP.send([OWN, EMP], { title: '🚨 Water loss', body: 'x' }, { noAway: true });
  ok(!held.length && !(p.held || []).length, 'an emergency push at 11 PM is not held', p);
  held.length = 0; NOW = C('08', '21:30');
  p = await SP.send([OWN, EMP], { title: '💬 Team note', body: 'x' }, { noAway: true });
  ok((p.held || []).length === 2 && held[0].emails.length === 2, 'at 9:30 PM both are held', p);
  SQ.hold = hold0;
  /* the morning bundle takes only what is due */
  let taken = null;
  const HL = [{ email: OWN, title: 'a' }, { email: EMP, title: 'b' }];
  const portal = require(path.join(FN, 'portal.js'));
  require(path.join(FN, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
  const kvl0 = portal._core.kvListUpdate; portal._core.kvListUpdate = async (k, fn) => { const r2 = fn(HL.slice()); taken = taken || r2 && r2.list; return { ok: true }; };
  const dl0 = SQ.deliver; const got = [];
  NOW = C('08', '20:00'); const fl = await SQ.flush({ now: NOW });
  ok(taken && taken.filter(x => x.taking).map(x => x.email).join() === OWN && taken.length === 2 && fl.people === 1,   /* taken = marked; it leaves the list once it went (HELDKEEP) */
     'the bundle at 8 PM takes the Owner\'s held push, keeps the employee\'s', { taken, fl });
  NOW = C('09', '06:30'); taken = null; const fl2 = await SQ.flush({ now: NOW });
  ok(fl2.quiet === true && taken === null, 'nothing before 7 AM', fl2);
  portal._core.kvListUpdate = kvl0;

  console.log('F. the page');
  const page = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(page.split('/* QUIET6 (owner 12/8) */').length === 2, 'the patch is in the page once');
  ok(/Employees: quiet from<\/span>' \+ hr\('fromEmp', qs\.fromEmp\)/.test(page) && /Owners: quiet from<\/span>' \+ hr\('from', qs\.from\)/.test(page) && /fromEmp: qv\('fromEmp'\)/.test(page), 'two start times, saved with the rest');
  { const tmp = path.join(os.tmpdir(), 'quiet6_' + process.pid + '.html'); fs.writeFileSync(tmp, page);
    const out = execFileSync('python3', [path.join(ROOT, 'tools', 'patch_QUIET6.py'), tmp]).toString(); ok(/already patched/.test(out) && fs.readFileSync(tmp, 'utf8') === page, 'the patch is idempotent'); fs.unlinkSync(tmp); }
  const AA = require(path.join(FN, 'appr-away.js'));
  let saved = null; const save0 = SQ.save; SQ.save = async v => { saved = v; return v; };
  const sr = await AA._act({ op: 'quiet', on: true, from: 21, fromEmp: 18, to: 7 }, { email: OWN, admin: true });
  ok(sr.status === 200 && saved && saved.fromEmp === 18 && saved.from === 21 && saved.to === 7, 'appr-away saves both start times', sr);
  const sr2 = await AA._act({ op: 'quiet', on: true, from: 21, fromEmp: 30, to: 7 }, { email: OWN, admin: true });
  ok(sr2.status === 400, 'a bad hour is refused');
  const sr3 = await AA._act({ op: 'quiet', on: true, from: 21, fromEmp: 18 }, { email: EMP, admin: false });
  ok(sr3.status === 403, 'not an admin → refused');
  SQ.save = save0;

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
