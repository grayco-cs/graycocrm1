// test_LSACALLRATE.mjs [worktree] [--no-browser] — patch LSACALLRATE (owner 12/18): after a PM calls a Google LSA lead,
//   · an appointment → "This was an LSA lead — mark it GOOD in Google LSA" (in-page) + the rating recorded good (source "appt") + a text with
//     the LSA link (through our short /lsa/ redirect, which logs the open);
//   · no appointment and no "📞 Will call back tomorrow" by 7 PM that day → "Bad lead (no appointment)" + ONE rating text (staff quiet hours hold it);
//   · "call back tomorrow" (button or TOMORROW text) once per lead → a 9 AM To-Do + text; bad by 7 PM that day or 4 h before Google's 48 h;
//   · GOOD / BAD texted back (only from the person texted, only bare GOOD / BAD / TOMORROW) → rated; GOOD clears the bad flag;
//   · 8 AM reminders (1 a day, max 3, never past 48 h), the 44 h "4 h left" text + Admin flag, the PM's banner, Admin's "LSA ratings owed".
// Node part: everything mocked (the inbox store, texts, To-Dos). Browser part: the offline CRM harness. Made-up people, numbers, links.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(HERE, '../..'));
const NO_BROWSER = process.argv.includes('--no-browser');
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-lsacall', CRM_URL: 'https://crm.grayco-cs.com' });
['SMS_ALERTS_OFF', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });   /* never the network */
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } }

let LC = null;
try { LC = require(path.join(SRC, '_lib/lsacall.js')); } catch (e) { console.log('  (no _lib/lsacall.js: ' + String(e && e.message).slice(0, 120) + ')'); }
ok(!!LC, '_lib/lsacall.js exists and loads');

/* ── the made-up world ── */
const PM = { email: 'pm.demo@example.test', name: 'Demo PM', phone: '9015550101' };
const PM2 = { email: 'pm.two@example.test', name: 'Second PM', phone: '9015550102' };
const OWN = { email: 'owner.demo@example.test', name: 'Owner Demo', phone: '9015550109', admin: true };
let STORE = [], SMS = [], TODO = [], DONE = [], TLOG = [], RATED = [], TRAIL = [];
let T = 0;
const at = (d, h, m) => new Date(2026, 11, d, h, m || 0).getTime();   /* TZ=America/Chicago: Mon 12/14/2026 … */
const lead = (id, o) => Object.assign({ id, title: 'Google LSA caller', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', status: 'imported',
  contact: { name: 'Pat Sample', phone: '(901) 555-0' + (200 + STORE.length) }, pm: PM.name, pmEmail: PM.email, leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-' + id, receivedAt: new Date(at(14, 9)).toISOString() }, receivedAt: new Date(at(14, 9)).toISOString() }, o || {});
const get = id => STORE.find(x => x.id === id) || {};
const lc = id => get(id).lsaRateCall || {};
const smsTo = (ph, rx) => SMS.filter(x => x.to === ph && (!rx || rx.test(x.text)));
if (LC) {
  Object.assign(LC._D, {
    now: () => T,
    all: async () => JSON.parse(JSON.stringify(STORE)),
    cas: async f => { const l = JSON.parse(JSON.stringify(STORE)); const r = f(l); if (r) STORE = r; return !!r; },
    staff: async () => ({ list: [PM, PM2, OWN].map(p => Object.assign({ admin: false }, p)), owners: [OWN.email] }),
    send: async (ph, text) => { SMS.push({ to: ph, text, at: T }); return { ok: true }; },
    optouts: async () => ({}),
    textLog: async r => { TLOG.push(r); return true; },
    todo: async o => { if (!TODO.some(x => x.id === o.id)) TODO.push(Object.assign({ at: T }, o)); return { ok: true }; },
    done: async (ids, why) => { DONE.push({ ids, why }); return true; },
    markRated: async (id, by) => { RATED.push({ id, by }); const x = STORE.find(y => y.id === id); if (x && !x.lsaRatedAt) { x.lsaRatedAt = new Date(T).toISOString(); x.lsaRatedBy = by.name; } return { ok: true }; },
    trail: async () => TRAIL.slice()
  });
}
const ev = (kind, id, who, extra) => Object.assign({ kind, leadId: 'LEADIN-' + id.slice(3), inboxId: id, by: (who || PM).name, byEmail: (who || PM).email, at: new Date(T).toISOString() }, extra || {});
const tick = async t => { T = t; return LC.tick(); };

async function node(){
  if (!LC) return;
  ok(LC.RATE_WINDOW_H === 48 && typeof LC.BAD_HOUR === 'number' && typeof LC.CB_HOUR === 'number', 'the windows are constants (48 h to rate, 7 PM bad, 9 AM callback)', { w: LC.RATE_WINDOW_H, b: LC.BAD_HOUR, c: LC.CB_HOUR });

  /* 1. call + appointment → good prompt + rating good (appt) + a text with the LSA link (redirect) */
  STORE = [lead('LI-A', { lsaCall: true }), lead('LI-B'), lead('LI-N', { source: 'Website', leadSource: 'Website', lsaCheck: '', leadExtra: { leadSource: 'Website', receivedAt: new Date(at(14, 9)).toISOString() } })];
  T = at(14, 10); let r = await LC.onTrail(ev('call', 'LI-A'));
  ok(lc('LI-A').callAt && lc('LI-A').callByEmail === PM.email, 'a call on an LSA lead is recorded (who, when)', lc('LI-A'));
  T = at(14, 10, 5); r = await LC.onTrail(ev('appt', 'LI-A', PM, { date: '2026-12-15', time: '10:00' }));
  ok(r && r.prompt === 'good' && /\/lsa\//.test(r.link || ''), 'appointment added → the good prompt (with the LSA link through our redirect)', r);
  const vA = (lc('LI-A').verdict || {});
  ok(vA.v === 'good' && vA.src === 'appt' && vA.email === PM.email && vA.at, 'the rating is recorded good — the PM, the time, source "appt"', vA);
  ok(get('LI-A').lsaCheck === 'good', 'the lead is marked good (lsaCheck)', get('LI-A').lsaCheck);
  ok(get('LI-A').lsaCall === true, 'LSAREC\'s own lsaCall flag on the lead is left alone', get('LI-A').lsaCall);
  let tA = smsTo(PM.phone);
  ok(tA.length === 1 && /^GrayCo: Rate Pat \(LSA\) in Google now: https:\/\/crm\.grayco-cs\.com\/lsa\/\S+ · Reply GOOD or BAD when done\. CRM: https:\/\/crm\.grayco-cs\.com\//.test(tA[0].text), 'the text contains the LSA link (and GOOD / BAD + the CRM link)', tA);
  ok(!/c\.gle/.test((tA[0] || {}).text || ''), 'the LSA link in the text goes through our redirect (so the open is logged)', tA);
  ok(get('LI-A').lsaDue && get('LI-A').lsaDue.pmTx && get('LI-A').lsaDue.pmTx.at, 'the existing LSA deadline text to the PM is told (no double text)', get('LI-A').lsaDue);
  await tick(at(14, 19, 5));
  ok(!lc('LI-A').bad && smsTo(PM.phone).length === 1, 'appointment → never the bad flag', lc('LI-A'));
  T = at(14, 19, 10); await LC.rate('LI-A', 'good', PM, 'crm');
  ok(lc('LI-A').rated && lc('LI-A').rated.v === 'good', 'the PM taps "✅ I marked it good" → rated', lc('LI-A').rated);

  /* 2. a non-LSA lead → nothing */
  T = at(14, 10); r = await LC.onTrail(ev('call', 'LI-N')); const rN = await LC.onTrail(ev('appt', 'LI-N', PM, { date: '2026-12-15' }));
  ok(!r && !rN && !get('LI-N').lsaRateCall, 'a non-LSA lead: nothing recorded, no prompt', { r, rN, x: get('LI-N').lsaRateCall });

  /* 3. call + no action → bad at 7 PM the same day; quiet hours hold the text to 7 AM; one text */
  T = at(14, 10); await LC.onTrail(ev('call', 'LI-B'));
  ok(LC.badAtOf(get('LI-B')) === at(14, 19), 'the bad time = 7 PM the day of the call', new Date(LC.badAtOf(get('LI-B'))).toString());
  SMS = []; await tick(at(14, 18, 55));
  ok(!lc('LI-B').bad, 'before 7 PM: not bad yet');
  await tick(at(14, 19, 0));
  ok(lc('LI-B').bad && get('LI-B').lsaBadNoAppt && get('LI-B').lsaBadNoAppt.label === 'Bad lead (no appointment)', 'call + no appointment by 7 PM → "Bad lead (no appointment)"', { lc: lc('LI-B'), b: get('LI-B').lsaBadNoAppt });
  ok(smsTo(PM.phone).length === 0 && lc('LI-B').tx && lc('LI-B').tx.due >= at(15, 7) && !lc('LI-B').tx.sent, 'quiet hours (employee, after 6 PM): the text is held to 7 AM', lc('LI-B').tx);
  await tick(at(14, 23)); await tick(at(15, 6, 50));
  ok(smsTo(PM.phone).length === 0, 'still held overnight');
  await tick(at(15, 7, 0));
  let tB = smsTo(PM.phone);
  ok(tB.length === 1 && /Rate Pat \(LSA\) in Google now: https:\/\/crm\.grayco-cs\.com\/lsa\//.test(tB[0].text), '7 AM: the one rating text goes', tB);
  await tick(at(15, 7, 10)); await tick(at(15, 7, 30));
  ok(smsTo(PM.phone, /Rate Pat/).length === 1, 'one text per lead — never repeated', smsTo(PM.phone));
  let mine = await LC.mine(PM.email);
  const mB = mine.find(x => x.leadId === 'LI-B');
  ok(mB && mB.verdict === 'bad' && /no appointment/i.test(mB.badLabel || '') && /\/lsa\//.test(mB.link) && mB.deadline === at(14, 9) + 48 * 3600e3, 'the PM\'s banner list has it: mark it BAD in LSA + the link + the 48 h deadline', mB);

  /* 4. the PM's other replies: GOOD → good + the flag cleared; "ok" → not a rating; another staff member → ignored */
  SMS = [];
  r = await LC.reply(PM.phone, 'ok', 'SMok');
  ok(r === null && !lc('LI-B').rated, '"ok" is not a rating (falls through to the normal paths)', r);
  r = await LC.reply(PM2.phone, 'GOOD', 'SMx1');
  ok(r === null && !lc('LI-B').rated, 'GOOD from a staff member who was not texted for it → ignored', r);
  r = await LC.reply(PM.phone, '  good ', 'SMg1');
  ok(r && r.handled && lc('LI-B').rated && lc('LI-B').rated.v === 'good' && lc('LI-B').rated.method === 'text' && lc('LI-B').rated.email === PM.email, 'GOOD (trimmed, any case) → rated good, by text, who + when', lc('LI-B').rated);
  ok(!get('LI-B').lsaBadNoAppt && lc('LI-B').bad && lc('LI-B').bad.cleared, 'GOOD clears the bad flag (kept as history)', { b: get('LI-B').lsaBadNoAppt, lc: lc('LI-B').bad });
  ok(RATED.some(x => x.id === 'LI-B'), 'rated in Google (the existing lsaRatedAt) — the other LSA reminders stop', RATED);
  ok(smsTo(PM.phone).length === 1 && /^GrayCo: Thanks — please also mark it good in LSA: https:\/\/crm\.grayco-cs\.com\/lsa\//.test(smsTo(PM.phone)[0].text), 'the reply: "Thanks — please also mark it good in LSA: <link>"', smsTo(PM.phone));
  r = await LC.reply(PM.phone, 'GOOD', 'SMg1');
  ok(!r || r.skipped || r === null, 'a Twilio retry of the same message does nothing more', r);
  mine = await LC.mine(PM.email);
  ok(!mine.some(x => x.leadId === 'LI-B'), 'rated → off the banner');

  /* 5. BAD reply → bad; several pending → the oldest, and it says which */
  STORE.push(lead('LI-C', { contact: { name: 'Chris Older', phone: '9015550301' } }), lead('LI-D', { contact: { name: 'Dana Newer', phone: '9015550302' } }));
  T = at(15, 9); await LC.onTrail(ev('call', 'LI-C')); T = at(15, 9, 30); await LC.onTrail(ev('call', 'LI-D'));
  SMS = []; await tick(at(15, 19)); await tick(at(16, 7));
  ok(smsTo(PM.phone, /Rate Chris \(LSA\) in Google/).length === 1 && smsTo(PM.phone, /Rate Dana \(LSA\) in Google/).length === 1 && SMS.length === 2, 'two leads → one text each', smsTo(PM.phone));
  SMS = []; r = await LC.reply(PM.phone, 'BAD', 'SMb1');
  ok(lc('LI-C').rated && lc('LI-C').rated.v === 'bad' && !lc('LI-D').rated, 'BAD → the OLDEST pending lead is rated bad', { c: lc('LI-C').rated, d: lc('LI-D').rated });
  ok(/Chris/.test((smsTo(PM.phone)[0] || {}).text || '') && /mark it bad in LSA/.test((smsTo(PM.phone)[0] || {}).text || ''), 'the reply says which lead (and "mark it bad in LSA")', smsTo(PM.phone));

  /* 6. no double text: the existing LSA reminder already reached this PM for this lead */
  STORE.push(lead('LI-E', { contact: { name: 'Eli Twice', phone: '9015550303' }, lsaDue: { emp: { step: 'h8', at: new Date(at(15, 8)).toISOString() }, pmTx: { step: 'h8', at: new Date(at(15, 8)).toISOString(), email: PM.email } } }));
  T = at(15, 10); await LC.onTrail(ev('call', 'LI-E')); SMS = [];
  await tick(at(15, 19)); await tick(at(16, 7)); await tick(at(16, 7, 20));
  ok(lc('LI-E').bad && smsTo(PM.phone, /Eli/).length === 0, 'the PM already got the existing LSA rating reminder → no second text (still flagged)', { lc: lc('LI-E'), sms: smsTo(PM.phone) });

  /* 7. Owners' quiet hours run to 9 PM: an owner who called is texted at 7 PM */
  STORE.push(lead('LI-O', { contact: { name: 'Olga Ownercall', phone: '9015550304' }, pm: OWN.name, pmEmail: OWN.email }));
  T = at(15, 11); await LC.onTrail(ev('call', 'LI-O', OWN)); SMS = [];
  await tick(at(15, 19));
  ok(smsTo(OWN.phone, /Olga/).length === 1, 'an Owner (until 9 PM) gets the bad-lead text at 7 PM', smsTo(OWN.phone));

  /* 8. "call back tomorrow": no bad that night, 9 AM To-Do + text, bad by 7 PM on the callback day; once only */
  STORE.push(lead('LI-H', { contact: { name: 'Hank Later', phone: '9015550305' }, receivedAt: new Date(at(15, 8)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-H', receivedAt: new Date(at(15, 8)).toISOString() } }));
  T = at(15, 11); await LC.onTrail(ev('call', 'LI-H'));
  T = at(15, 11, 5); r = await LC.tomorrow('LI-H', PM, 'crm');
  ok(r && r.ok && r.cbAt === at(16, 9), '📞 Will call back tomorrow → the callback is 9 AM the next day', r);
  const td = TODO.find(x => /LI-H/.test(x.id));
  ok(td && /Call back Hank \(LSA\)/.test(td.label) && (td.assignees || []).includes(PM.email), 'a To-Do for the PM: "Call back Hank (LSA)"', td);
  r = await LC.tomorrow('LI-H', PM, 'crm');
  ok(r && !r.ok && /once/i.test(r.error || ''), '"call back tomorrow" works only once per lead', r);
  mine = await LC.mine(PM.email);
  ok((mine.find(x => x.leadId === 'LI-H') || {}).cbUsed === true, 'the CRM knows it was used (the button hides)', mine.find(x => x.leadId === 'LI-H'));
  SMS = []; await tick(at(15, 19)); await tick(at(15, 22));
  ok(!lc('LI-H').bad && !smsTo(PM.phone, /Hank/).length, 'that night: no bad flag, no text');
  await tick(at(16, 8, 59));
  ok(!smsTo(PM.phone, /Hank/).length, 'not before 9 AM');
  await tick(at(16, 9));
  const cbt = smsTo(PM.phone, /Hank/);
  ok(cbt.length === 1 && /Call back Hank \(LSA\)/.test(cbt[0].text) && /crm\.grayco-cs\.com\//.test(cbt[0].text) && /\/lsa\//.test(cbt[0].text), '9 AM: the callback text (CRM link to call + the LSA link)', cbt);
  await tick(at(16, 18, 55));
  ok(!lc('LI-H').bad, 'callback day: not bad before 7 PM');
  await tick(at(16, 19));
  ok(lc('LI-H').bad, 'callback day with no action → bad by 7 PM', lc('LI-H'));

  /* 9. TOMORROW by text */
  STORE.push(lead('LI-I', { contact: { name: 'Ivy Textback', phone: '9015550306' }, receivedAt: new Date(at(14, 14)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-I', receivedAt: new Date(at(14, 14)).toISOString() } }));
  T = at(14, 15); await LC.onTrail(ev('call', 'LI-I'));
  SMS = []; await tick(at(14, 19)); await tick(at(15, 7));
  ok(smsTo(PM.phone, /Ivy/).length === 1, 'Ivy: bad + the rating text');
  SMS = []; T = at(15, 7, 30); r = await LC.reply(PM.phone, 'Tomorrow', 'SMt1');
  ok(r && r.handled && lc('LI-I').cb && Date.parse(lc('LI-I').cb.cbAt) === at(16, 9) && !get('LI-I').lsaBadNoAppt, 'a TOMORROW text reply schedules the callback (and lifts the bad flag for now)', { r, cb: lc('LI-I').cb });
  ok(/Ivy/.test((smsTo(PM.phone)[0] || {}).text || ''), 'the reply says which lead and when', smsTo(PM.phone));

  /* 10. a lead arriving at 6 PM on day 1 is still rated before 48 h */
  STORE.push(lead('LI-J', { contact: { name: 'Jo Lateday', phone: '9015550307' }, receivedAt: new Date(at(14, 18)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-J', receivedAt: new Date(at(14, 18)).toISOString() } }));
  T = at(15, 16); await LC.onTrail(ev('call', 'LI-J'));
  T = at(15, 16, 5); r = await LC.tomorrow('LI-J', PM, 'crm');
  const dlJ = at(14, 18) + 48 * 3600e3;
  ok(r && r.ok && r.cbAt <= dlJ - 4 * 3600e3, 'a 6 PM day-1 lead: the callback leaves at least 4 h before the deadline', { r, dl: new Date(dlJ).toString() });
  ok(LC.badAtOf(get('LI-J')) <= dlJ - 4 * 3600e3, 'its bad time is 4 h before Google\'s deadline at the latest', new Date(LC.badAtOf(get('LI-J'))).toString());
  SMS = []; await tick(at(16, 9)); await tick(LC.badAtOf(get('LI-J')));
  ok(lc('LI-J').bad && lc('LI-J').bad.at && Date.parse(lc('LI-J').bad.at) < dlJ && smsTo(PM.phone, /Jo/).length >= 1, 'flagged + texted before the 48 h deadline', { bad: lc('LI-J').bad, sms: smsTo(PM.phone) });

  /* 11. the 44 h final warning + Admin flag (never for a rated lead) */
  STORE.push(lead('LI-K', { contact: { name: 'Kim Finalwarn', phone: '9015550308' }, receivedAt: new Date(at(14, 13)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-K', receivedAt: new Date(at(14, 13)).toISOString() } }));
  T = at(14, 14); await LC.onTrail(ev('call', 'LI-K')); await tick(at(14, 19)); await tick(at(15, 7));
  ok(smsTo(PM.phone, /Rate Kim \(LSA\) in Google/).length >= 1, 'Kim: bad + the rating text');
  SMS = []; TODO = []; await tick(at(16, 8, 50));
  ok(!smsTo(PM.phone, /4 h left/).length, 'no final warning before 44 h');
  await tick(at(16, 9));
  ok(smsTo(PM.phone, /Kim.*4 h left|4 h left.*Kim/).length === 1, '44 h: "rate now, 4 h left" text', smsTo(PM.phone));
  ok(TODO.some(x => /LI-K/.test(x.id) && (x.assignees || []).includes(OWN.email)), '44 h: Admin is flagged (by role: the Owners)', TODO);
  await tick(at(16, 9, 20));
  ok(smsTo(PM.phone, /4 h left/).length === 1, 'the final warning goes once', smsTo(PM.phone));
  ok(!smsTo(PM.phone, /4 h left/).some(x => /Pat|Chris/.test(x.text)), 'rated leads get no final warning');

  /* 12. the 8 AM reminder: once a day, stops after the rating; never past 48 h */
  STORE.push(lead('LI-L', { contact: { name: 'Lou Morning', phone: '9015550309' }, receivedAt: new Date(at(14, 10)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-L', receivedAt: new Date(at(14, 10)).toISOString() } }));
  STORE.push(lead('LI-M', { contact: { name: 'Max Unrated', phone: '9015550310' }, receivedAt: new Date(at(14, 10)).toISOString(), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-M', receivedAt: new Date(at(14, 10)).toISOString() } }));
  T = at(14, 11); await LC.onTrail(ev('call', 'LI-L')); await LC.onTrail(ev('appt', 'LI-L', PM, { date: '2026-12-16' }));
  await LC.onTrail(ev('call', 'LI-M')); await LC.onTrail(ev('appt', 'LI-M', PM, { date: '2026-12-16' }));
  SMS = []; await tick(at(15, 7, 50));
  ok(!smsTo(PM.phone, /Lou|Max/).length, 'no reminder before 8 AM');
  await tick(at(15, 8));
  ok(smsTo(PM.phone, /Lou/).length === 1 && smsTo(PM.phone, /Max/).length === 1, '8 AM the next morning: one reminder per unrated lead', smsTo(PM.phone));
  await tick(at(15, 9)); await tick(at(15, 12));
  ok(smsTo(PM.phone, /Lou/).length === 1, 'max one reminder a day per lead');
  T = at(15, 12, 5); r = await LC.rate('LI-L', 'good', PM, 'crm');
  ok(r && r.ok && lc('LI-L').rated && lc('LI-L').rated.method === 'crm', 'rated from the CRM button (method "crm")', lc('LI-L').rated);
  await tick(at(16, 8));
  ok(smsTo(PM.phone, /Lou/).length === 1, 'the daily reminder stops after the rating', smsTo(PM.phone, /Lou/));
  ok(smsTo(PM.phone, /Max/).length === 2, 'still unrated → the next morning\'s reminder (still before 48 h)', smsTo(PM.phone, /Max/));
  await tick(at(17, 8)); await tick(at(18, 8));
  ok(smsTo(PM.phone, /Max/).length === 2, 'never past the 48 h deadline', smsTo(PM.phone, /Max/));
  const rem = LC.remindPlan ? LC.remindPlan({ lsaRateCall: { callAt: new Date(at(14, 11)).toISOString(), rem: { n: 3 } }, receivedAt: new Date(at(14, 10)).toISOString() }, at(15, 8)) : 'x';
  ok(rem === null || (rem && rem.stop), 'after 3 reminders: no more texts (the lead goes to Admin)', rem);

  /* 13. the banner list persists until rated; Admin's owed list */
  mine = await LC.mine(PM.email);
  ok(mine.some(x => x.leadId === 'LI-M') && mine.every(x => x.deadline && typeof x.leftH === 'number'), 'unrated leads stay on the PM\'s banner list with the deadline / hours left', mine.map(x => [x.leadId, x.leftH]));
  ok(!mine.some(x => x.leadId === 'LI-L' || x.leadId === 'LI-A' && lc('LI-A').rated), 'a rated lead is off the list');
  const owed = await LC.owed();
  const oPM = owed.find(x => x.email === PM.email);
  ok(oPM && oPM.n >= 2 && oPM.oldest && oPM.oldest.leadId && oPM.name === PM.name, 'Admin\'s "LSA ratings owed": each PM, how many, the oldest', owed);
  let ap = await LC.api('GET', { lsacall: '1', owed: '1' }, {}, { email: PM.email, name: PM.name, admin: false });
  ok(ap && ap.code === 403, 'the owed list is Admin-only (by role)', ap);
  ap = await LC.api('GET', { lsacall: '1', owed: '1' }, {}, { email: OWN.email, name: OWN.name, admin: true });
  ok(ap && ap.code === 200 && Array.isArray(ap.body.owed) && ap.body.owed.length, 'an admin gets it', ap && ap.body);

  /* 14. the LSA link open is logged (short redirect through the CRM) */
  const url = LC.linkFor('LI-M', PM.email);
  ok(/^https:\/\/crm\.grayco-cs\.com\/lsa\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(url) && url.length < 90, 'the link is short and goes through the CRM', url);
  T = at(16, 10); const op = await LC.open(url.split('/lsa/')[1], 'phone');
  ok(op && op.to === 'https://c.gle/DEMO-M' && (lc('LI-M').opens || []).length === 1 && lc('LI-M').opens[0].email === PM.email, 'opening it → logged (who, when) and sent on to the lead in Google LSA', { op, opens: lc('LI-M').opens });
  const bad = await LC.open('nope.bad', 'x');
  ok(bad && /localservices/.test(bad.to) && !bad.logged, 'a bad link → Google\'s LSA leads page, nothing logged', bad);
  T = at(16, 10, 5); r = await LC.rate('LI-M', 'good', PM, 'crm');
  ok(lc('LI-M').rated && lc('LI-M').rated.method === 'lsa_link', '"I marked it" after opening the LSA link → method "lsa link opened"', lc('LI-M').rated);
  let H = null; try { H = require(path.join(SRC, 'lsago.js')); } catch (e) {}
  if (H) { T = at(16, 11); const res = await H.handler({ path: '/lsa/' + LC.linkFor('LI-D', PM.email).split('/lsa/')[1], queryStringParameters: {}, headers: {} });
    ok(res && res.statusCode === 302 && res.headers.Location === 'https://c.gle/DEMO-LI-D' && (lc('LI-D').opens || []).length === 1, 'netlify/functions/lsago.js redirects + logs', res); }
  else ok(false, 'netlify/functions/lsago.js exists');

  /* 15. tapping 📞 Call on the PM's lead page counts as the call */
  STORE.push(lead('LI-P', { contact: { name: 'Pia Tapper', phone: '9015550311' } }));
  T = at(16, 12); r = await LC.tap('LI-P', PM);
  ok(r && r.ok && lc('LI-P').callAt, 'the 📞 Call tap is the call', { r, lc: lc('LI-P') });
  r = await LC.tap('LI-N', PM);
  ok(!lc('LI-N').callAt && !get('LI-N').lsaRateCall, 'a tap on a non-LSA lead records nothing');
}

/* ── the wiring (small, self-contained hooks) ── */
function wiring(){
  const rd = p => { try { return fs.readFileSync(path.join(WT, p), 'utf8'); } catch (e) { return ''; } };
  ok(/require\('\.\/lsacall\.js'\)\.onTrail\(/.test(rd('netlify/functions/_lib/sendpm.js')), 'sendpm.log tells lsacall about calls / appointments');
  ok(/require\('\.\/lsacall\.js'\)\.reply\(/.test(rd('netlify/functions/_lib/smsalert.js')), 'the inbound staff text path asks lsacall first (GOOD / BAD / TOMORROW)');
  ok(/require\('\.\/lsacall\.js'\)\.tick\(/.test(rd('netlify/functions/_lib/bid-alerts.js')), 'the 10-minute scheduled run does the checks (no browser timers)');
  ok(/qs\.lsacall/.test(rd('netlify/functions/texts.js')), 'texts.js ?lsacall (the CRM banner / buttons)');
  ok(/from = "\/lsa\/\*"[\s\S]{0,80}lsago/.test(rd('netlify.toml')), 'netlify.toml: /lsa/* → lsago');
  const html = rd('index.html'), m = /<script id="gc-patch-lsacallrate">([\s\S]*?)<\/script>/.exec(html);
  ok(!!m, 'index.html carries the LSACALLRATE block');
  const blk = m ? m[1] : '';
  ok(blk && !/\balert\(|\bconfirm\(|\bprompt\(/.test(blk), 'no alert / confirm / prompt');
  ok(blk && !/navy|#1e3a8a|#172554|#1e40af|#0b1f4d|#001f3f/i.test(blk), 'no navy');
  ok(blk && !/setInterval|setTimeout[^;]*fetch/.test(blk), 'no browser timers that call the cloud');
  ok(blk && /LSA rating required/.test(blk) && /This was an LSA lead — mark it GOOD in Google LSA/.test(blk) && /I marked it good/.test(blk) && /Will call back tomorrow/.test(blk) && /LSA ratings owed/.test(blk), 'the banner, the good prompt, the callback button, the owed list');
  ok(blk && !/position\s*:\s*(fixed|sticky)/.test(blk) && !/gc-lsacall-top/.test(blk), 'no fixed / floating LSA bar or card anywhere');
  ok(blk && /#root:has\(#gc-leads-tabs:not\(\[data-tab="leads"\]\)\)/.test(blk) && /_gcLeadsChips/.test(blk), 'Leads tab only (the Leads header chip slot; hidden on the other Leads tabs)');
  ok(/W\._gcLsaCall && lsa \? W\._gcLsaCall\.cbBtn\(l\)/.test(html), 'the PM\'s lead page has the 📞 Will call back tomorrow button next to the appointment');
  ok(/gc-spm-logged/.test(html), 'the lead page tells the block when a call / appointment was logged');
}

/* ── the browser (owner 12/18: "rating LSA leads is on leads tab — don't blare it all over every screen or my Home Screen"):
   nothing on Home / other tabs, the chip + list on the Leads tab only, nothing fixed, no pop-up on opening, the open lead's buttons,
   the appointment prompt inline on the PM's lead page, the callback button once, Admin's owed list on the Leads tab ── */
async function browserPart(){
  const H = await import('./lib/wN/harness_N.mjs');
  const { computer, signIn, sleep, cset, resetCloud, onFn } = H;
  const SHOTS = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
  resetCloud();
  const now = Date.now(), iso = t => new Date(t).toISOString();
  const PMB = 'pm@grayco-cs.com';
  const L = (id, name, ph) => ({ id: 'LEADIN-' + id, inboxId: 'LI-' + id, name, phone: ph, source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', pm: 'Demo PM', pmEmail: PMB, stage: 'New Lead', createdAt: iso(now - 3 * 3600e3), leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMO-' + id } });
  cset('users', [{ id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PMB, role: 'Project Manager', active: true }]);
  cset('leads', [L('Q1', 'Quinn Banner', '9015550401'), L('Q2', 'Rae Flagged', '9015550402')]);
  const ITEMS = () => [
    { leadId: 'LI-Q1', crmId: 'LEADIN-Q1', name: 'Quinn Banner', first: 'Quinn', arrivedAt: now - 17 * 3600e3, deadline: now + 31 * 3600e3, leftH: 31, verdict: '', link: 'https://crm.grayco-cs.com/lsa/demo.tok1', cbUsed: false },
    { leadId: 'LI-Q2', crmId: 'LEADIN-Q2', name: 'Rae Flagged', first: 'Rae', arrivedAt: now - 20 * 3600e3, deadline: now + 28 * 3600e3, leftH: 28, verdict: 'bad', src: 'noappt', badLabel: 'Bad lead (no appointment)', link: 'https://crm.grayco-cs.com/lsa/demo.tok2', cbUsed: false }];
  let items = ITEMS();
  const OWED = [{ email: PMB, name: 'Demo PM', n: 2, oldest: { leadId: 'LI-Q2', name: 'Rae Flagged', leftH: 28 } }];
  const seen = [];
  onFn('texts', ({ query, method, body }) => {
    if (query.sendpm && query.open) return { ok: true, sid: 'SIDQ1', leadId: 'LEADIN-Q1', inboxId: 'LI-Q1', mine: true, isLsa: true, code: 'Q1Q1', lsaLink: 'https://c.gle/DEMO-Q1', name: 'Quinn Banner', to: 'Demo PM', toEmail: PMB };
    if (query.sendpm) return { ok: true, events: [] };
    if (!query.lsacall) return { ok: true };
    seen.push({ q: query, m: method, b: body });
    if (method === 'GET') return { ok: true, items: items.slice(), owed: query.owed ? OWED : undefined };
    if (body && body.op === 'rate') { items = items.filter(x => x.leadId !== body.leadId); return { ok: true, rated: { v: body.v } }; }
    if (body && body.op === 'tomorrow') { items = items.map(x => x.leadId === body.leadId ? Object.assign({}, x, { cbUsed: true, cbAt: now + 15 * 3600e3 }) : x); return { ok: true, cbAt: now + 15 * 3600e3, cbLabel: 'Tue 9:00 AM' }; }
    if (body && body.op === 'tap') return { ok: true };
    return { ok: false };
  });
  const lsaUi = P => P.ev(() => { const out = []; document.querySelectorAll('[id^="gc-lsacall"]').forEach(e => { if (e.id === 'gc-lsacall-css') return; const cs = getComputedStyle(e); out.push({ id: e.id, vis: e.getClientRects().length > 0 && cs.display !== 'none' && cs.visibility !== 'hidden', fixed: cs.position === 'fixed' || cs.position === 'sticky' }); });
    return { els: out, text: /LSA to rate|LSA rating required|LSA ratings owed|LSA owed/.test(document.body.innerText) }; });
  const goLeads = async P => { await P.ev(() => window._setView('leads')); await sleep(3500); await P.ev(() => { const t = document.querySelector('#gc-leads-tabs [data-tab="leads"],#gc-leads-tabs button'); if (t && document.getElementById('gc-leads-tabs').getAttribute('data-tab') !== 'leads') t.click(); }); await sleep(1500); };
  const chip = P => P.ev(() => { const c = document.getElementById('gc-lsacall-chip'); return c ? { t: c.innerText, inSlot: !!c.closest('#gc-leads-chips'), vis: c.getClientRects().length > 0 } : null; });
  const list = P => P.ev(() => { const b = document.getElementById('gc-lsacall-list'); if (!b) return null; const hub = document.getElementById('gc-leads-hub');
    return { t: b.innerText, vis: b.getClientRects().length > 0, beforeHub: b.parentNode === hub.parentNode && !!(b.compareDocumentPosition(hub) & 4), links: [...b.querySelectorAll('a[data-lsac-link]')].map(a => a.href), good: b.querySelectorAll('[data-lsac-rate="good"]').length, x: !!b.querySelector('[aria-label="Close"],[aria-label="Dismiss"],[data-lsac-x]') }; });

  items = ITEMS();
  const A = await computer(PMB, { build: WT });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  if (process.env.LSAC_DBG) { A.page().on('framenavigated', f => { if (f === A.page().mainFrame()) console.log('  NAV', f.url().slice(0, 120), new Date().toISOString()); }); A.page().on('console', m => { if (/reload|boot|version|sign/i.test(m.text())) console.log('  CON', m.text().slice(0, 160)); }); }
  ok(await signIn(A, PMB, 20000), 'the PM signs in'); await sleep(8000);
  await A.ev(() => window._gcLsaCall && window._gcLsaCall.load()); await sleep(1500);
  ok(!(await A.ev(() => !!document.getElementById('gc-lsacall-prompt'))), 'no pop-up when the CRM opens (even with a bad-flagged lead)');
  await A.ev(() => window._setView('dashboard')); await sleep(3000);
  let u = await lsaUi(A);
  ok(!u.els.some(e => e.vis) && !u.text, 'Home: nothing LSA renders', u);
  await A.ev(() => window._setView('projects')); await sleep(2500);
  u = await lsaUi(A);
  ok(!u.els.some(e => e.vis) && !u.text, 'Jobs: nothing LSA renders', u);
  await A.ev(() => window._setView('schedule')); await sleep(2500);
  u = await lsaUi(A);
  ok(!u.els.some(e => e.vis) && !u.text, 'Schedule: nothing LSA renders', u);
  await goLeads(A);
  let c = await chip(A);
  ok(c && c.inSlot && c.vis && /⚠ 2 LSA to rate/.test(c.t), 'the Leads tab: "⚠ 2 LSA to rate" chip in the Leads header row', c);
  ok(!(await list(A)), 'the list stays folded until the chip is tapped');
  await A.ev(() => document.getElementById('gc-lsacall-chip').click()); await sleep(1000);
  let b = await list(A);
  ok(b && b.vis && b.beforeHub && /Quinn/.test(b.t) && /Rae/.test(b.t) && /rate within 31 h/.test(b.t), 'tap → the list just above the Leads list: each lead, "rate within 31 h"', b);
  ok(b && !b.x && b.links.length === 2 && b.links.every(x => /\/lsa\//.test(x)) && b.good >= 2, 'each lead has the LSA link and GOOD / BAD; no dismiss', b);
  ok(b && /Bad lead \(no appointment\)/.test(b.t) && /mark it BAD/i.test(b.t), 'the bad-flagged lead asks to mark it BAD in LSA', b);
  u = await lsaUi(A);
  ok(!u.els.some(e => e.fixed), 'nothing LSA is fixed / floating', u);
  const n0 = (await A.ev(() => window._gcLsaCall.state().n)); await sleep(3000); const n1 = (await A.ev(() => window._gcLsaCall.state().n));
  ok(n1 - n0 < 30, 'the Leads tab sits still (no redraw loop: ' + (n1 - n0) + ' checks in 3 s)', { n0, n1 });
  if (SHOTS) {   /* screenshots: the Leads tab with 2 owed leads (list open) + Home with nothing LSA — 1280 px desk, 390 px phone */
    const later = P => P.ev(() => { [...document.querySelectorAll('button')].filter(x => /^Later$/.test(x.innerText.trim()) && x.getClientRects().length && x.parentElement && /Take the tour/.test(x.parentElement.innerText)).forEach(x => x.click()); });
    const snap = async (P, w) => {
      await later(P); await sleep(800);
      if (!(await list(P))) { await P.ev(() => { const c = document.getElementById('gc-lsacall-chip'); if (c) c.click(); }); await sleep(800); }
      await P.page().screenshot({ path: path.join(SHOTS, 'lsacall-leads-' + w + '.png') });
      await P.ev(() => window._setView('dashboard')); await sleep(2500); await later(P); await sleep(500);
      await P.page().screenshot({ path: path.join(SHOTS, 'lsacall-home-' + w + '.png') });
      console.log('  shot ' + path.join(SHOTS, 'lsacall-leads-' + w + '.png') + ' / lsacall-home-' + w + '.png');
    };
    await A.page().setViewportSize({ width: 1280, height: 860 }); await sleep(1500);
    await snap(A, 1280);
    await A.page().setViewportSize({ width: 1440, height: 900 }); await goLeads(A);
    if (!(await list(A))) { await A.ev(() => { const c = document.getElementById('gc-lsacall-chip'); if (c) c.click(); }); await sleep(800); }
    const M = await computer('PM-phone', { build: WT, mobile: true });
    await signIn(M, PMB, 20000); await sleep(8000);
    for (let i = 0; i < 4; i++) { try { await M.ev(() => window._gcLsaCall.load()); break; } catch (e) { await sleep(5000); } }   /* the phone build may reload once after sign-in */
    await sleep(1500);
    await goLeads(M); await snap(M, 390);
    await M.ctx.close();
  }
  await A.ev(() => document.getElementById('gc-lsacall-chip').click()); await sleep(600);
  c = await chip(A);
  ok(c && c.vis && !(await list(A)), 'the chip folds the list but stays (cannot be dismissed)', c);
  await A.ev(() => document.getElementById('gc-lsacall-chip').click()); await sleep(600);
  await A.ev(() => { const x = document.querySelector('#gc-lsacall-list [data-lsac-rate="bad"][data-id="LI-Q2"]'); if (x) x.click(); }); await sleep(1800);
  b = await list(A); c = await chip(A);
  ok(b && !/Rae/.test(b.t) && /Quinn/.test(b.t) && c && /⚠ 1 LSA to rate/.test(c.t) && seen.some(x => x.b && x.b.op === 'rate' && x.b.leadId === 'LI-Q2' && x.b.v === 'bad'), 'rated → that lead leaves; the chip counts the rest', { b, c });
  /* the open lead: its own buttons */
  await A.ev(() => window._gcLeadsHub && window._gcLeadsHub.open('LEADIN-Q1')); await sleep(2500);
  const lb = await A.ev(() => { const x = document.getElementById('gc-lsacall-lead'); return x ? { t: x.innerText, inDrawer: !!x.closest('#gcl-drawer'), link: !!x.querySelector('a[data-lsac-link]'), good: !!x.querySelector('[data-lsac-rate="good"]'), bad: !!x.querySelector('[data-lsac-rate="bad"]'), cb: !!x.querySelector('[data-lsac-cb]') } : null; });
  ok(lb && lb.inDrawer && lb.link && lb.good && lb.bad && lb.cb && /Will call back tomorrow/.test(lb.t), 'the open lead shows Open in Google LSA / GOOD / BAD / Will call back tomorrow', lb);
  await A.ev(() => { const x = document.getElementById('gcl-drawer'); const k = x && x.querySelector('[aria-label="Close"],.gcl-x,[data-close]'); if (k) k.click(); }); await sleep(800);
  /* the PM's lead page: the callback button, then the appointment prompt inline */
  await A.ev(() => window._gcSendPm.land('SIDQ1')); await sleep(3500);
  let ld = await A.ev(() => { const o = document.getElementById('gc-spm-land'); return o ? { cb: !!o.querySelector('[data-lsac-cb]'), t: o.innerText } : null; });
  ok(ld && ld.cb, 'the PM\'s lead page has "📞 Will call back tomorrow"', ld && ld.t.slice(0, 300));
  await A.ev(() => window.dispatchEvent(new CustomEvent('gc-spm-logged', { detail: { lead: { id: 'LEADIN-Q1', inboxId: 'LI-Q1' }, body: { kind: 'appt' }, res: { ok: true, lsaCall: { lsa: true, prompt: 'good', leadId: 'LI-Q1', link: 'https://crm.grayco-cs.com/lsa/demo.tok1', name: 'Quinn' } } } }))); await sleep(1500);
  const pr = await A.ev(() => { const p = document.getElementById('gc-lsacall-prompt'); if (!p) return null; const cs = getComputedStyle(p); return { t: p.innerText, inLand: !!p.closest('#gc-spm-land'), fixed: cs.position === 'fixed', link: (p.querySelector('a[data-lsac-link]') || {}).href || '', btn: !!p.querySelector('[data-lsac-rate="good"]') }; });
  ok(pr && pr.inLand && !pr.fixed && /This was an LSA lead — mark it GOOD in Google LSA/.test(pr.t) && /\/lsa\//.test(pr.link) && /I marked it good/.test(pr.t) && pr.btn, 'appointment saved → the good prompt INLINE on the lead page (link + "✅ I marked it good")', pr);
  await A.ev(() => document.querySelector('#gc-lsacall-prompt [data-lsac-rate="good"]').click()); await sleep(1800);
  ok(!(await A.ev(() => !!document.getElementById('gc-lsacall-prompt'))) && seen.some(x => x.b && x.b.op === 'rate' && x.b.leadId === 'LI-Q1' && x.b.v === 'good'), '"✅ I marked it good" → saved; the prompt goes');
  await A.ev(() => { const x = document.querySelector('#gc-spm-land [data-lsac-cb]'); if (x) x.click(); }); await sleep(1800);
  ld = await A.ev(() => { const o = document.getElementById('gc-spm-land'); return o ? { cb: !!o.querySelector('[data-lsac-cb]'), done: !!o.querySelector('[data-lsac-cbdone]') } : null; });
  ok(seen.some(x => x.b && x.b.op === 'tomorrow' && x.b.leadId === 'LI-Q1') && ld && !ld.cb && ld.done, 'tapping it saves the callback; then the button is gone (once per lead)', ld);
  ok(!A.dialogs.length && !errs.length, 'no pop-up dialogs, no page errors', { d: A.dialogs, errs });
  /* Admin: the owed list, on the Leads tab only */
  items = [];
  const AD = await computer('ngray@grayco-cs.com', { build: WT });
  ok(await signIn(AD, 'ngray@grayco-cs.com', 20000), 'the admin signs in'); await sleep(8000);
  await AD.ev(() => window._gcLsaCall && window._gcLsaCall.load()); await sleep(1500);
  await AD.ev(() => window._setView('dashboard')); await sleep(2500);
  u = await lsaUi(AD);
  ok(!u.els.some(e => e.vis) && !u.text, 'Admin\'s Home: nothing LSA', u);
  await goLeads(AD);
  await AD.ev(() => { const c = document.getElementById('gc-lsacall-chip'); if (c) c.click(); }); await sleep(1000);
  const ow = await AD.ev(() => { const b = document.getElementById('gc-lsacall-owed'); return b ? { t: b.innerText, inList: !!b.closest('#gc-lsacall-list') } : null; });
  ok(ow && ow.inList && /LSA ratings owed/.test(ow.t) && /Demo PM/.test(ow.t) && /2/.test(ow.t) && /Rae/.test(ow.t), 'Admin, Leads tab: "LSA ratings owed" — the PM, how many, the oldest', { ow, st: await AD.ev(() => window._gcLsaCall.state()), chip: await chip(AD), q: seen.filter(x => x.m === 'GET').map(x => x.q), hub: await AD.ev(() => !!document.getElementById('gc-leads-hub')) });
}

await node();
wiring();
if (!NO_BROWSER) { try { await browserPart(); } catch (e) { ok(false, 'browser part ran', String(e && e.stack || e).slice(0, 400)); } }
console.log(fail ? 'LSACALLRATE FAILED ' + fail + ' of ' + (pass + fail) : 'LSACALLRATE ' + pass + '/' + pass);
process.exit(fail ? 1 : 0);
