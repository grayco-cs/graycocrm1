// test_PREBID_fn.mjs [worktree] — patch PREBID (owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins,
// estimator or PM on the job"). Offline: the REAL _lib/prebid.js + /prebid-core.js on qaa_world's in-memory Supabase, the real smsalert /
// staffquiet / route / jobassign; Twilio answered here (recorded, never sent). Made-up people, numbers and jobs; roles only.
//   P. parsing: mandatory vs not ("non-mandatory", "not required", "optional", "encouraged"), dates (written out, 12/15/2026, no year → the
//      next one), times (a.m. / noon / 24 h), time zones → America/Chicago (EST, ET, MST, PDT in summer, CST), the place, not-a-meeting words,
//      a digest of several projects (only this project's words), a spec PDF (planpick), the item (person's edit wins; an addendum moves it)
//   R. routing: admins (by role) + the lead's estimator + PM; no estimator → the admins (+ their To-Do); never a sub / a customer / the office
//   M. mandatory: ONE 🔔 notice "⚠ MANDATORY pre-bid meeting — <job> — <date time> @ <where>", ONE work-hours text, ONE To-Do (estimator)
//   N. non-mandatory: the notice only (no text, no To-Do)
//   D. dedupe: a second run / the bid job linked to the lead → nothing new; a passed meeting / a closed lead / a person-cleared one → nothing
//   Q. quiet hours: the notice at once, the text at the next work-hours run (7 AM), never twice
//   S. reminders: the WORK day before (Fri for a Monday meeting, 8 AM) and 7 AM that day — each once; To-Do ticked → they stop
//   C. ⚙ "In the CRM only" → notices, no texts; a rescheduled meeting → announced again
//   K. the schedule (owner 12/10: "put that in Owner 2's and the PM's schedule"): assign → the assignee's + Owner 2's row; the PM is Owner 2 →
//      one row; reassigned → moved (the old one archived, Owner 2's kept); the date moved → updated in place; passed → nothing; idempotent
//      (stable ids, no second write); the Owner 2 seat empty → the assignee only; found later → added; the assign notice path adds at
//      once; a bid job; a person's deletion stays; cleared → archived; no text, no e-mail, no notice from the schedule.
//      Owner 12/10: the PM AND the estimator both get it (one row per person, deduped); the Owner 1 SEAT is skipped when only the
//      estimator (kept as the PM); a reassign of either role moves only that role's row
//   TEXTRULES (owner 12/11): a pre-bid meeting is a bid reminder — 🔔 notices (and the To-Do) only, never a text; M2 / R3 / S1 / Q1 /
//   Q3 / S3 below assert that.
// Usage: node tools/tests/test_PREBID_fn.mjs [worktree]
import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); };
W.install();
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-prebid', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
const SMS = [];
const base = globalThis.fetch;
const OUT = [];   /* every request that leaves for anything but the in-memory cloud (texts, e-mails, pushes) */
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host !== 'sb.test') OUT.push(u.host);
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init && init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return base(url, init); };
W.fns(BUILD);
const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), JA = require(path.join(FN, '_lib/jobassign.js')), RT = require(path.join(FN, '_lib/route.js'));
const PX = require(path.join(FN, '_lib/prebid.js')), PB = require(path.join(BUILD, 'prebid-core.js')), PP = require(path.join(FN, '_lib/planpick.js')), BR = require(path.join(FN, '_lib/bidremind.js'));
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const clock = () => T; SA._D.now = clock; SQ.D.now = clock; JA._D.now = clock; RT._D.now = clock; PX._D.now = clock;
PX._D.minPrio = async () => 1;   // patch OWNERANS: these cases are about every meeting — the owner's priority-10 floor (default) is tested in test_OWNERANS_fn.mjs
const CT = (day, hm) => Date.parse(day + 'T' + hm + ':00-06:00');
const P = v => typeof v === 'string' ? JSON.parse(v) : v;

/* ════ P. parsing ════ */
console.log('P. reading the words');
const ref = '2026-12-01T12:00:00Z';
const pz = (t, r) => PB.parse(t, { ref: r || ref });
let p = pz('A MANDATORY pre-bid meeting will be held on Tuesday, December 15, 2026 at 10:00 AM at City Hall, 125 N Main St, Memphis, TN. Bids are due January 5, 2027 at 2:00 PM.');
ok('P1 "A MANDATORY pre-bid meeting … December 15, 2026 at 10:00 AM at City Hall" → mandatory, 2026-12-15T10:00, the place (not the bid due date)', p && p.mandatory === true && p.at === '2026-12-15T10:00' && /^City Hall, 125 N Main St/.test(p.where), p);
p = pz('Pre-Bid Conference: December 16, 2026 at 2:00 PM EST, Room 101, Science Building. Attendance is not mandatory but strongly encouraged.');
ok('P2 "Attendance is not mandatory but strongly encouraged" → NOT mandatory; 2 PM EST → 1:00 PM Central', p && p.mandatory === false && p.at === '2026-12-16T13:00' && p.tz === 'EST' && /Room 101/.test(p.where), p);
p = pz('PRE-BID MEETING:\nDecember 17, 2026 10:00 a.m.\nLocation: Germantown Municipal Center, 1930 S Germantown Rd\nAttendance is required.');
ok('P3 a heading block, "Location:", "Attendance is required." → mandatory, 10:00', p && p.mandatory === true && p.at === '2026-12-17T10:00' && /^Germantown Municipal Center/.test(p.where), p);
p = pz('A non-mandatory pre-proposal conference is scheduled for 12/18/2026 at 9:30 am CST in the Board Room.');
ok('P4 "non-mandatory pre-proposal conference" 12/18/2026 9:30 am CST → not mandatory, 09:30 (CST = Central)', p && p.mandatory === false && p.at === '2026-12-18T09:30' && p.where === 'Board Room', p);
p = pz('Site visit: Jan 6 at 1:30 PM MST. Meet at the main gate.');
ok('P5 no year in December → next January (2027); 1:30 PM MST → 2:30 PM Central; a site visit counts; not mandatory', p && p.at === '2027-01-06T14:30' && p.mandatory === false && /main gate/.test(p.where), p);
p = pz('Optional site walk on 06/10/2027 at 11:00 AM PDT at the warehouse');
ok('P6 summer: 11 AM PDT → 1 PM CDT; "Optional" → not mandatory', p && p.at === '2027-06-10T13:00' && p.mandatory === false, p);
p = pz('Pre-bid walkthrough 12/12/2026 at noon ET, mandatory for all prime bidders.');
ok('P7 noon ET → 11:00 Central; "mandatory for all prime bidders" → mandatory', p && p.at === '2026-12-12T11:00' && p.mandatory === true, p);
/* MANDFIX: a dangling "required" no longer counts — the words must say attendance at the meeting is required */
p = pz('Pre-bid meeting 2026-12-14 14:00 at the Demo Library. Attendance is required.');
ok('P8 ISO date + 24-hour time; "Attendance is required" → mandatory', p && p.at === '2026-12-14T14:00' && p.mandatory === true, p);
p = pz('Job walk on December 9, 2026. Contractors are encouraged to attend.');
ok('P9 a day with no time → the date only; "encouraged" → not mandatory', p && p.at === '2026-12-09' && p.mandatory === false, p);
ok('P10 not a meeting: "Pre-bid documents are available", a pre-bid with no date, "site visits by appointment" → nothing',
  !pz('Pre-bid documents are available from the plan room. Bids due 12/20/2026.') && !pz('A pre-bid meeting will be scheduled later. Bids due December 20, 2026.') && !pz('Site visits by appointment only — call the office.'));
p = pz('There will be a pre-bid site visit at 10:00 AM on December 14, 2026 at 4500 Demo Poplar Ave. Attendance at the pre-bid site visit is mandatory for all bidders.');
ok('P11 the time before the date; "Attendance at the pre-bid site visit is mandatory" (the next sentence) → mandatory', p && p.at === '2026-12-14T10:00' && p.mandatory === true && /4500 Demo Poplar Ave/.test(p.where), p);
p = pz('Pre-bid: Tue Dec 15, 2026 10:00 AM at City Hall (MANDATORY)');
ok('P12 the CRM\'s own note line ("Pre-bid: … (MANDATORY)") reads back the same', p && p.at === '2026-12-15T10:00' && p.mandatory === true && p.where === 'City Hall', p);
const m0 = { at: '2026-12-15T10:00', where: 'City Hall', mandatory: true };
ok('P13 the words: notice "⚠ MANDATORY pre-bid meeting — <job> — <date time> @ <where>", banner "⚠ Mandatory pre-bid <date time> — <where>"',
  PB.notice(m0, 'Demo Job') === '⚠ MANDATORY pre-bid meeting — Demo Job — Tue 12/15/2026 10:00 AM @ City Hall' && PB.banner(m0) === '⚠ Mandatory pre-bid Tue 12/15/2026 10:00 AM — City Hall', [PB.notice(m0, 'Demo Job'), PB.banner(m0)]);
ok('P14 passed: a time → after it; a date only → after that day (Central)', !PB.passed(m0, CT('2026-12-15', '09:59')) && PB.passed(m0, CT('2026-12-15', '10:00')) && !PB.passed({ at: '2026-12-15' }, CT('2026-12-15', '23:00')) && PB.passed({ at: '2026-12-15' }, CT('2026-12-16', '00:01')));
const dig = 'Projects this week:\nDemo Oak School Roof — bids due 12/20/2026. A mandatory pre-bid meeting is December 14, 2026 at 9:00 AM at the school gym.\n\nDemo Pine Clinic — bids due 12/22/2026. No pre-bid.';
ok('P15 a plan-room digest: the pre-bid goes on its own project only', (PX.fromMail(dig, 'Demo Oak School Roof', true, ref) || {}).mandatory === true && !PX.fromMail(dig, 'Demo Pine Clinic', true, ref), [PX.fromMail(dig, 'Demo Oak School Roof', true, ref), PX.fromMail(dig, 'Demo Pine Clinic', true, ref)]);
/* a spec PDF picked up from a plan room */
function pdf(lines){ const content = lines.map((l, i) => 'BT /F1 11 Tf 50 ' + (750 - i * 16) + ' Td (' + l.replace(/[()\\]/g, '\\$&') + ') Tj ET').join('\n'); const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; objs.forEach((o, i) => { out += o === null ? (i + 1) + ' 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n' + z.toString('latin1') + '\nendstream\nendobj\n' : (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; }); return Buffer.from(out + 'trailer\n<< /Root 1 0 R >>\n%%EOF', 'latin1'); }
{
  const buf = pdf(['SECTION 00 11 13 INVITATION TO BID', 'A MANDATORY pre-bid conference will be held on December 15, 2026 at 10:00 AM', 'at the Demo County Annex, 100 Demo St. Attendance is mandatory.']);
  const fr = PP._t.preBidOf(buf, 'application/pdf', 'Project Manual.pdf', { kind: 'specs', addendum: 0 }, { now: clock });
  const dr = PP._t.preBidOf(buf, 'application/pdf', 'A101 Floor Plan.pdf', { kind: 'plans' }, { now: clock });
  ok('P16 a picked-up spec PDF (planpick: plain PDF text) → the MANDATORY pre-bid, its place, "Plan file …" as the source; a drawing set is not read', fr && fr.mandatory === true && fr.at === '2026-12-15T10:00' && /Demo County Annex/.test(fr.where) && /^Plan file “Project Manual\.pdf”/.test(fr.source) && dr === null, { fr, dr });
}
{ /* the Lead Inbox item: the reading fills a blank; a person's edit wins; a new addendum moves one the reading set */
  const it = { id: 'LI-a', preBid: '' };
  ok('P17 a blank item gets the meeting (+ where it came from, when)', PX.fillItem(it, { at: '2026-12-15T10:00', where: 'Hall A', mandatory: true, source: 'e-mail words' }) && it.preBid === '2026-12-15T10:00' && it.preBidMandatory === true && it.preBidSource === 'e-mail words' && !!it.preBidFoundAt, it);
  const hit = Object.assign({}, it), rec = { preBid: '2026-12-17T14:00', preBidLocation: 'Hall B', preBidMandatory: true, preBidSource: 'Addendum 1 words', addendum: 1 };
  ok('P18 a NEW addendum with another date replaces the reading\'s meeting (logged on the item)', PX.mergeItem(hit, rec, new Date(T).toISOString()) && hit.preBid === '2026-12-17T14:00' && hit.preBidLocation === 'Hall B' && (hit.history || []).some(h => /Pre-bid .* → .*Addendum #1/.test(h.text)), hit);
  const per = { preBid: '2026-12-15T10:00', preBidBy: 'Demo Estimator', preBidLocation: 'Typed place', preBidMandatory: false };
  ok('P19 a person\'s edit wins: neither an e-mail nor an addendum changes it; a person-cleared one stays cleared', !PX.mergeItem(per, rec) && per.preBid === '2026-12-15T10:00' && per.preBidLocation === 'Typed place' && !PX.fillItem({ preBidCleared: true, preBidBy: 'X' }, { at: '2026-12-15' }), per);
  const nonAdd = { preBid: '2026-12-15', preBidLocation: '' };
  ok('P20 a plain later e-mail on the same day only adds the time / place (never another date)', PX.fillItem(nonAdd, { at: '2026-12-15T09:00', where: 'Hall C', mandatory: false }) === true && nonAdd.preBid === '2026-12-15T09:00' && nonAdd.preBidLocation === 'Hall C' && !PX.fillItem(nonAdd, { at: '2026-12-19T09:00', where: 'X' }), nonAdd);
  ok('P21 of(): the stored fields first; a person-cleared lead → none; words only when nothing is stored', (PB.of({ preBid: '2026-12-15T10:00', preBidMandatory: true, preBidLocation: 'Hall' }) || {}).from === 'stored' && PB.of({ preBidCleared: true, notes: 'Mandatory pre-bid December 15, 2026 at 10 AM.' }) === null && (PB.of({ notes: 'Mandatory pre-bid December 15, 2026 at 10 AM at Hall.' }, { ref }) || {}).from === 'text');
}
p = pz('Pre-bid walk Dec 14. Bonds are required.');
ok('P23 "required" about something else (the next sentence: bonds) → NOT mandatory', p && p.at === '2026-12-14' && p.mandatory === false, p);
p = pz('Pre-bid meeting Dec. 14, 2026 at 10 a.m. at City Hall is mandatory.');
ok('P24 "Dec." / "a.m." do not end the sentence → mandatory, 10:00, City Hall', p && p.at === '2026-12-14T10:00' && p.mandatory === true && p.where === 'City Hall', p);
{ /* bid-inbox: the e-mail's own words fill what the AI reading left out; the AI's "mandatory" needs the words */
  const BI = require(path.join(FN, 'bid-inbox.js'))._test;
  const mail = { id: 'm1', subject: 'Invitation to Bid: Demo Oak School Roof', text: 'You are invited to bid. A mandatory pre-bid meeting will be held December 14, 2026 at 9:00 AM CST at the Demo Oak School gym, 1 Demo Oak Rd. Bids due 12/20/2026 at 2:00 PM.', from: { email: 'gc@demo-gc.test', name: 'Demo GC', domain: 'demo-gc.test' }, to: [{ email: 'bids@grayco-cs.com' }], cc: [], date: '2026-12-08T15:00:00Z', files: [], skipped: [] };
  const r1 = BI.recordsFrom(mail, { ok: true, kind: 'invitation', leads: [{ project_name: 'Demo Oak School Roof', gc_name: 'Demo GC', bid_due_date: '2026-12-20', bid_due_time: '14:00' }] }, [], '', [], 'raw1', [])[0];
  ok('P25 a bid e-mail (bids@): the AI gave no pre-bid → the words give it (mandatory, 9:00, the gym), its source, the MANDATORY note', r1.preBid === '2026-12-14T09:00' && r1.preBidMandatory === true && /Demo Oak School gym/.test(r1.preBidLocation) && /mandatory pre-bid meeting/.test(r1.preBidSource) && r1.notes.includes('Pre-bid meeting is MANDATORY.') && !!r1.preBidFoundAt, r1);
  const r2 = BI.recordsFrom(Object.assign({}, mail, { text: 'Site walk Dec 14 at 10 AM. Bonds are required.' }), { ok: true, kind: 'invitation', leads: [{ project_name: 'Demo Oak School Roof', prebid_date: '2026-12-14', prebid_mandatory: true }] }, [], '', [], 'raw1', [])[0];
  ok('P26 the AI said "mandatory" but the words do not → not mandatory (no MANDATORY note)', r2.preBid === '2026-12-14T10:00' && r2.preBidMandatory === false && !r2.notes.includes('Pre-bid meeting is MANDATORY.'), r2);
}
ok('P22 the bid-requirement reminders leave a MANDATORY pre-bid to the pre-bid alerts (one set of texts, never two)', (() => { const it = BR.itemsOf({ planRoom: { fields: { preBid: { date: '2026-12-15', time: '10:00', mandatory: true } } } }); return it.some(x => x.kind === 'prebid' && x.mandatory); })());

/* ════ the world ════ */
const OWN = 'owner@grayco-cs.com', ADM = 'admin2@grayco-cs.com', EST = 'est@grayco-cs.com', EST2 = 'est2@grayco-cs.com', PM = 'pm@grayco-cs.com', OFF = 'office@grayco-cs.com', SUB = 'bob@roofsub.test';
const CELL = { [OWN]: '9015557001', [ADM]: '9015557002', [EST]: '9015557003', [EST2]: '9015557004', [PM]: '9015557005', [OFF]: '9015557006' };
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages', 'gc_office_tasks', 'projects'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN] }, { id: 'u6', name: 'Demo Admin', email: ADM, role: 'Admin', active: true, phone: CELL[ADM] },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: CELL[EST] }, { id: 'u4', name: 'Demo Estimator Two', email: EST2, role: 'Estimator', active: true, phone: CELL[EST2] },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: CELL[PM] }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true, phone: CELL[OFF] },
  { id: 'u9', name: 'Bob Roofsub', email: SUB, role: 'Estimator', active: true, phone: '9015557099' }]);
W.DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: ADM, name: 'Demo Admin', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true },
  { email: EST2, name: 'Demo Estimator Two', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
const LEADS = [
  { id: 'L1', name: 'Demo Aspen Clinic', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, pm: 'Demo PM', pmEmail: PM, preBid: '2026-12-14T10:00', preBidLocation: '10 Demo Aspen Way', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid meeting …' },
  { id: 'L2', name: 'Demo Birch Depot', stage: 'New Lead', estimator: 'Demo Estimator Two', estimatorEmail: EST2, pm: 'Bob Roofsub', preBid: '2026-12-16T14:00', preBidLocation: 'Birch site trailer', preBidMandatory: false, phone: '9015550123', email: 'customer@example.test' },
  { id: 'L3', name: 'Demo Cedar Annex', stage: 'New Lead', notes: 'Invitation to bid. A MANDATORY pre-bid meeting will be held December 15, 2026 at 9:00 AM EST at 30 Demo Cedar Hall. Bids due 12/22/2026.', createdAt: '2026-12-08T15:00:00Z' },
  { id: 'L4', name: 'Demo Dogwood Hall', stage: 'New Lead', estimatorEmail: EST, estimator: 'Demo Estimator', preBid: '2026-12-01T10:00', preBidMandatory: true },
  { id: 'L5', name: 'Demo Elm Shop', stage: 'New Lead', estimatorEmail: EST, estimator: 'Demo Estimator', preBidCleared: true, preBidBy: 'Demo Estimator', preBid: '', notes: 'Mandatory pre-bid meeting December 18, 2026 at 10 AM at the shop.' },
  { id: 'L6', name: 'Demo Fir Lofts', stage: 'Lost', estimatorEmail: EST, estimator: 'Demo Estimator', preBid: '2026-12-17T10:00', preBidMandatory: true }
];
const ITEMS = [{ id: 'LI-i1', status: 'new', title: 'Demo Gum Plaza', estimator: 'Demo Estimator Two', estimatorEmail: EST2, preBid: '2026-12-17T09:00', preBidLocation: 'Gum Plaza lobby', preBidMandatory: true, receivedAt: '2026-12-09T15:00:00Z' }];
const JOBS = [{ id: 'jb_1', title: 'Demo Aspen Clinic', status: 'open', crmLeadId: 'L1', siteWalk: { date: '2026-12-14', time: '10:00', location: '10 Demo Aspen Way', mandatory: true }, contacts: { estEmail: EST } },
  { id: 'jb_2', title: 'Demo Hazel Barn', status: 'open', siteWalk: { date: '2026-12-17', time: '13:00', location: '80 Demo Hazel Pl', mandatory: true }, contacts: { estEmail: EST2, estName: 'Demo Estimator Two' } },
  { id: 'jb_3', title: 'Demo Old Job', status: 'archived', siteWalk: { date: '2026-12-17', time: '13:00', mandatory: true } }];
const msgs = () => (P(W.H.cget('gc_job_messages')) || []).filter(m => m && m.source === 'prebid');
const forE = (l, e) => l.filter(m => (m.notify || []).some(n => n.e === e));
const to = e => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(CELL[e]));
const tasks = () => (P(W.H.cget('gc_office_tasks')) || []).filter(x => x && x.kind === 'prebid');
const run = (extra) => PX.sweep(Object.assign({ leads: LEADS, items: ITEMS, jobs: JOBS }, extra || {}));
const ofJob = (l, id) => l.filter(m => m.pid === id);

(async () => {
  console.log('R/M/N. the first run (Thu 10 AM)');
  let r = await run();
  const a1 = ofJob(msgs(), 'L1');
  ok('R1 Aspen (mandatory, estimator + PM): the admins (Owner, Admin — by role), the estimator and the PM each get ONE 🔔 notice — not the office', [OWN, ADM, EST, PM].every(e => forE(a1, e).length === 1) && a1.length === 4 && !forE(a1, OFF).length, a1.map(m => m.notify));
  ok('M1 the notice: "⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic — Mon 12/14/2026 10:00 AM @ 10 Demo Aspen Way" + the lead\'s link', a1.every(m => m.text.indexOf('⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic — Mon 12/14/2026 10:00 AM @ 10 Demo Aspen Way') === 0 && /#leads&lead=L1/.test(m.text)), a1.map(m => m.text));
  ok('M2 TEXTRULES: no text (a pre-bid meeting is a bid reminder — the 🔔 notice only)', !SMS.some(x => /Aspen/.test(x.Body)), SMS.map(x => [x.To, x.Body]));
  const tA = tasks().find(x => x.leadId === 'L1');
  ok('M3 a ✅ To-Do for the estimator, due the meeting day', tA && JSON.stringify(tA.assignees) === JSON.stringify([EST]) && tA.due === '2026-12-14' && /MANDATORY pre-bid — Demo Aspen Clinic/.test(tA.label), tasks());
  const b1 = ofJob(msgs(), 'L2');
  ok('N1 Birch (NOT mandatory): the 🔔 notice "🚶 Pre-bid meeting — …" to its estimator + the admins; no text, no To-Do', b1.length === 3 && [OWN, ADM, EST2].every(e => forE(b1, e).length === 1) && /^🚶 Pre-bid meeting — Demo Birch Depot — Wed 12\/16\/2026 2:00 PM @ Birch site trailer/.test(b1[0].text) && !SMS.some(x => /Birch/.test(x.Body)) && !tasks().some(x => x.leadId === 'L2'), b1.map(m => m.text));
  ok('R2 never a sub (a sub named as the lead\'s PM) and never the customer', !forE(msgs(), SUB).length && !SMS.some(x => /9015557099|9015550123/.test(x.To)), SMS.map(x => x.To));
  const c1 = ofJob(msgs(), 'L3');
  ok('R3 Cedar (read from the lead\'s own words, NO estimator): the admins are still alerted — 9:00 AM EST → 8:00 AM Central', c1.length === 2 && [OWN, ADM].every(e => forE(c1, e).length === 1) && /Tue 12\/15\/2026 8:00 AM @ 30 Demo Cedar Hall/.test(c1[0].text) && !SMS.some(x => /Cedar/.test(x.Body)), c1.map(m => m.text));
  const tC = tasks().find(x => x.leadId === 'L3');
  ok('R4 … and its To-Do goes to the admins (no estimator)', tC && tC.assignees.slice().sort().join(',') === [ADM, OWN].sort().join(','), tC);
  const g1 = ofJob(msgs(), 'LEADIN-i1');
  ok('R5 a Lead Inbox item not in the CRM yet: its estimator + the admins', g1.length === 3 && forE(g1, EST2).length === 1 && /Demo Gum Plaza/.test(g1[0].text), g1.map(m => m.notify));
  const h1 = msgs().filter(m => m.pid === 'bidjob:jb_2');
  ok('R6 a bid portal job\'s mandatory site walk (no CRM lead): its estimator + the admins; the bid job link', h1.length === 3 && forE(h1, EST2).length === 1 && /bids\.grayco-cs\.com|\?open=jb_2/.test(h1[0].text), h1.map(m => m.text));
  ok('D1 the bid job linked to Aspen is the SAME meeting (no second notice); a passed meeting, a person-cleared lead, a lost lead, an archived job → nothing',
    ofJob(msgs(), 'bidjob:jb_1').length === 0 && !ofJob(msgs(), 'L4').length && !ofJob(msgs(), 'L5').length && !ofJob(msgs(), 'L6').length && !msgs().some(m => m.pid === 'bidjob:jb_3'), r);
  const n1 = msgs().length, s1 = SMS.length, k1 = tasks().length;
  r = await run(); T += 10 * 60e3; await run();
  ok('D2 the next runs → nothing new (no notice, text or To-Do twice)', msgs().length === n1 && SMS.length === s1 && tasks().length === k1, { m: msgs().length - n1, s: SMS.slice(s1) });

  console.log('S. reminders: Friday 8 AM for a Monday meeting (the work day before), 7 AM Monday');
  T = CT('2026-12-11', '07:55'); r = await run();
  ok('S0 Friday 7:55 → not yet', msgs().length === n1 && SMS.length === s1);
  T = CT('2026-12-11', '08:05'); r = await run();
  const fri = msgs().slice(n1);
  ok('S1 Friday 8:05 → Aspen\'s reminder: "⏰ MONDAY: ⚠ MANDATORY pre-bid meeting — …" 🔔 to each of its 4 people, no text (TEXTRULES); Cedar (Tue) not yet',
    fri.length === 4 && fri.every(m => m.pid === 'L1' && /^⏰ MONDAY: ⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic/.test(m.text)) && SMS.slice(s1).length === 0, { fri: fri.map(m => m.text), sms: SMS.slice(s1).map(x => x.Body) });
  const n2 = msgs().length, s2 = SMS.length;
  T = CT('2026-12-11', '08:15'); await run();
  ok('S2 … once (the next run sends nothing)', msgs().length === n2 && SMS.length === s2);

  console.log('Q. quiet hours');
  LEADS.push({ id: 'L7', name: 'Demo Ivy Court', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-16T10:00', preBidLocation: '100 Demo Ivy Ct', preBidMandatory: true });
  T = CT('2026-12-11', '19:00'); await run();
  const iv = ofJob(msgs(), 'L7');
  ok('Q1 found at 7 PM Friday: every 🔔 notice at once; no text to anyone (TEXTRULES: pre-bid → 🔔 only)', iv.length === 3 && !SMS.some(x => /Ivy/.test(x.Body)), { iv: iv.map(m => m.notify[0].e), sms: SMS.slice(s2).map(x => [x.To, x.Body]) });
  const s3 = SMS.length;
  T = CT('2026-12-12', '10:00'); await run();
  ok('Q2 Saturday (quiet all day): still no text, nothing new', SMS.length === s3 && msgs().length === n2 + 3, SMS.slice(s3));
  T = CT('2026-12-14', '07:00'); await run();
  ok('Q3 Monday 7:00 (work hours) → still no Ivy text (nothing was held; its 🔔 is already there)', !SMS.some(x => /Ivy/.test(x.Body)), to(EST).map(x => x.Body));
  const mon7 = msgs().filter(m => m.pid === 'L1' && m.step === 'day');
  ok('S3 Monday 7:00 → Aspen\'s morning-of: "⏰ TODAY: …" 🔔 notice to each, once; no text', mon7.length === 4 && /^⏰ TODAY: ⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic/.test(mon7[0].text) && !SMS.some(x => /TODAY: .*Aspen/.test(x.Body)), { mon7: mon7.length, sms: SMS.slice(s3).map(x => x.Body) });
  T = CT('2026-12-14', '08:05'); await run();
  const cedD1 = msgs().filter(m => m.pid === 'L3' && m.step === 'd1');
  ok('S4 Monday 8:05 → Cedar (Tuesday) "⏰ TOMORROW: …" to the admins', cedD1.length === 2 && /^⏰ TOMORROW: ⚠ MANDATORY pre-bid meeting — Demo Cedar Annex/.test(cedD1[0].text), cedD1.map(m => m.text));
  /* the Cedar To-Do is ticked done → its 7 AM reminder does not come */
  W.H.cset('gc_office_tasks', (P(W.H.cget('gc_office_tasks')) || []).map(x => x.leadId === 'L3' ? Object.assign({}, x, { done: true }) : x));
  const n4 = msgs().length, s4 = SMS.length;
  T = CT('2026-12-14', '10:30'); await run();
  ok('D3 Aspen at 10:30 Monday has passed → nothing more for it', msgs().length === n4 && SMS.length === s4, msgs().slice(n4).map(m => m.text));
  T = CT('2026-12-15', '07:00'); await run();
  ok('S5 the To-Do ticked done → Cedar\'s 7 AM reminder does not come', !msgs().some(m => m.pid === 'L3' && m.step === 'day') && SMS.length === s4 + (SMS.length - s4) && !SMS.slice(s4).some(x => /Cedar/.test(x.Body)), SMS.slice(s4).map(x => x.Body));

  console.log('C. ⚙ In the CRM only; rescheduled');
  await RT.save({ targets: { prebid: 'crm' } }, OWN); RT._reset();
  LEADS.push({ id: 'L8', name: 'Demo Juniper Row', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-21T10:00', preBidLocation: 'Juniper Row', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid meeting …' });   // MANDFIX: the words decide, not the bare flag
  const s5 = SMS.length; T = CT('2026-12-15', '10:00'); await run();
  ok('C1 ⚙ "In the CRM only" → the 🔔 notices (and the To-Do), no texts', ofJob(msgs(), 'L8').length === 3 && SMS.length === s5 && tasks().some(x => x.leadId === 'L8'), SMS.slice(s5));
  await RT.save({ targets: {} }, OWN); RT._reset();
  const b0 = ofJob(msgs(), 'L2').length;
  LEADS[1] = Object.assign({}, LEADS[1], { preBid: '2026-12-18T09:00' });
  await run();
  ok('C2 Birch moved to another day → announced again (a new meeting), still no text (not mandatory)', ofJob(msgs(), 'L2').length === b0 + 3 && ofJob(msgs(), 'L2').some(m => /Fri 12\/18\/2026 9:00 AM/.test(m.text)) && !SMS.some(x => /Birch/.test(x.Body)), ofJob(msgs(), 'L2').map(m => m.text));
  const st = P(await SA._D.kvGet(PX.KEY)) || {};
  ok('C3 the ledger holds who was told what (group|meeting|person|step)', Object.keys(st.told || {}).some(k => /^lead:L1\|2026-12-14T10:00\|est@grayco-cs\.com\|found$/.test(k)), Object.keys(st.told || {}).slice(0, 5));
  ok('Z1 every text went to a staff cell, from the alerts number; never a customer or a sub', SMS.every(x => Object.values(CELL).some(c => String(x.To).endsWith(c)) && x.From === '+19015550099'), SMS.map(x => [x.To, x.From]));

  console.log('K. the pre-bid meeting on the schedules (assignee + Owner 2, by role)');
  T = CT('2026-12-15', '10:00');
  W.H.cset('schedule', [{ id: 'S_other', date: '2026-12-18', time: '08:00', title: 'Someone else\'s work', assignee: 'Demo Office' }]);
  const sch = () => (P(W.H.cget('schedule')) || []);
  const pre = () => sch().filter(x => x && x.source === 'prebid');
  const liveP = () => pre().filter(x => !x.deleted && !x.archived);
  const rowsOf = (lid, e) => liveP().filter(x => x.leadId === lid && (!e || x.assigneeEmail === e));
  const SL = [
    { id: 'K1', name: 'Demo Larch Library', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-18T10:00', preBidLocation: '1 Demo Larch Ln', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid meeting …' /* MANDFIX */, phone: '9015550111', email: 'cust1@example.test' }
  ];
  let SJ = [];
  /* P10SCHED (owner 12/14): the Owner 2 seat gets the auto row only for a Priority 10 bid (or one an owner answered) → these bids are 10s
     unless they say otherwise; K23 checks a lower one */
  const P10 = l => Object.assign({ priority: 10 }, l);
  const sk = (x) => PX.schedule(Object.assign({ leads: SL.map(P10), items: [], jobs: SJ }, x || {}));
  const n0m = (P(W.H.cget('gc_job_messages')) || []).length, s0 = SMS.length, o0 = OUT.length;
  let k = await sk();
  ok('K1 the Owner 2 seat empty (no saved Team role, nobody titled Owner 2) → ONLY the assignee\'s row (never an admin guessed)', rowsOf('K1').length === 1 && rowsOf('K1', EST).length === 1 && k.owner2 === 'empty', { k, rows: pre() });
  const r1 = rowsOf('K1', EST)[0] || {};
  ok('K2 the row: "Pre-bid meeting — <job> (MANDATORY)", the date, 10:00–11:00, the place, mandatory, the lead link, on the estimator\'s schedule (name + e-mail), staff only — no CRM job, no customer details',
    r1.title === 'Pre-bid meeting — Demo Larch Library (MANDATORY)' && r1.date === '2026-12-18' && r1.time === '10:00' && r1.endTime === '11:00' && r1.address === '1 Demo Larch Ln' && r1.mandatory === true && /#leads&lead=K1/.test(r1.link) && /#leads&lead=K1/.test(r1.notes)
    && r1.assignee === 'Demo Estimator' && r1.schedFor === 'Demo Estimator' && r1.assigneeEmail === EST && r1.pid === '' && r1.internal === true && r1.customerVisible === false && r1.portal === false && r1.draft === false && r1.type === 'meeting' && /^SCH_prebid_[0-9a-f]{16}$/.test(r1.id)
    && !/9015550111|cust1@/.test(JSON.stringify(r1)), r1);
  /* Owner 2 is set (⚙ Team roles saves the seat by user id) */
  await SA._D.kvCas('gc_owner_roles', () => ({ owner1: 'u1', owner2: 'u6' }));
  SL.push({ id: 'K2', name: 'Demo Maple Tower', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, pm: 'Demo PM', pmEmail: PM, preBid: '2026-12-21T09:00', preBidLocation: 'Maple Tower lobby', preBidMandatory: false });
  k = await sk();
  ok('K3 BOTH GET IT: a PM + an estimator with Owner 2 set → THREE rows — the PM\'s, the estimator\'s and Owner 2\'s (one each), not Owner 1', rowsOf('K2').length === 3 && rowsOf('K2', PM).length === 1 && rowsOf('K2', EST).length === 1 && rowsOf('K2', ADM).length === 1 && !rowsOf('K2', OWN).length && k.owner2 === 'set'
    && JSON.stringify(rowsOf('K2', PM)[0].prebidFor) === '["pm"]' && JSON.stringify(rowsOf('K2', EST)[0].prebidFor) === '["est"]' && /the estimator/.test(rowsOf('K2', EST)[0].notes)
    && rowsOf('K2', ADM)[0].title === 'Pre-bid meeting — Demo Maple Tower' && rowsOf('K2', ADM)[0].mandatory === false && /Owner 2/.test(rowsOf('K2', ADM)[0].notes), rowsOf('K2'));
  ok('K4 … and the lead already on the schedule now gets Owner 2\'s row too (the estimator\'s stays)', rowsOf('K1').length === 2 && rowsOf('K1', ADM).length === 1 && rowsOf('K1', EST)[0].id === r1.id, rowsOf('K1'));
  SL.push({ id: 'K3', name: 'Demo Spruce Yard', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, pm: 'Demo Admin', pmEmail: ADM, preBid: '2026-12-22T14:00', preBidLocation: 'Spruce gate', preBidMandatory: true });
  await sk();
  const k3 = rowsOf('K3');
  ok('K5 DEDUPE: the PM IS Owner 2 → ONE row for them (as the PM and Owner 2) + the estimator\'s', k3.length === 2 && rowsOf('K3', ADM).length === 1 && JSON.stringify(rowsOf('K3', ADM)[0].prebidFor) === '["pm","owner2"]' && /the PM and Owner 2/.test(rowsOf('K3', ADM)[0].notes) && rowsOf('K3', EST).length === 1, k3);
  const snap = JSON.stringify(sch()), nRows = sch().length;
  await sk(); await sk(); await PX.scheduleLead(P10(SL[1])); await PX.scheduleLead(P10(SL[2]));
  ok('K6 idempotent: more runs and the assign path again → not one row more, nothing rewritten (the same ids)', JSON.stringify(sch()) === snap && sch().length === nRows, sch().length - nRows);
  ok('K7 the stable id is per bid + person', PX.schedId('lead:K2', PM) === rowsOf('K2', PM)[0].id && PX.schedId('lead:K2', PM) !== PX.schedId('lead:K2', ADM) && PX.schedId('lead:K2', PM) !== PX.schedId('lead:K3', PM));
  /* reassigned: the PM is now Estimator Two */
  const adm0 = JSON.stringify(rowsOf('K2', ADM)[0]), est0 = JSON.stringify(rowsOf('K2', EST)[0]), pmId = rowsOf('K2', PM)[0].id;
  SL[1] = Object.assign({}, SL[1], { pm: 'Demo Estimator Two', pmEmail: EST2 });
  await sk();
  const old = pre().find(x => x.id === pmId);
  ok('K8 the PM reassigned → only the old PM\'s row is ARCHIVED (kept, never purged), the new PM gets theirs; the estimator\'s and Owner 2\'s rows are untouched', old && old.deleted === true && old.archived === true && /reassigned/.test(old.archivedWhy) && rowsOf('K2', EST2).length === 1 && !rowsOf('K2', PM).length && JSON.stringify(rowsOf('K2', ADM)[0]) === adm0 && JSON.stringify(rowsOf('K2', EST)[0]) === est0, { old, rows: rowsOf('K2') });
  /* the date moves (an addendum / a rescan) */
  SL[1] = Object.assign({}, SL[1], { preBid: '2026-12-23T13:30', preBidLocation: 'Maple Tower, room 2' });
  const n8 = sch().length; await sk();
  const mv = rowsOf('K2');
  ok('K9 the meeting moved → every row updated IN PLACE (same ids, the new date / time / place, a history line), no new rows', sch().length === n8 && mv.length === 3 && mv.every(x => x.date === '2026-12-23' && x.time === '13:30' && x.endTime === '14:30' && x.address === 'Maple Tower, room 2' && (x.history || []).some(h => /moved .* → /.test(h.text))) && mv.some(x => x.assigneeEmail === EST2) && mv.some(x => x.assigneeEmail === ADM), mv);
  /* the estimator reassigned to the PM: dedupe to one row for them; only the old estimator's row moves */
  const estId = rowsOf('K2', EST)[0].id, adm1 = JSON.stringify(rowsOf('K2', ADM)[0]);
  SL[1] = Object.assign({}, SL[1], { estimator: 'Demo Estimator Two', estimatorEmail: EST2 });
  await sk();
  const oldE = pre().find(x => x.id === estId);
  ok('K9b the estimator reassigned to the PM → the old estimator\'s row archived; ONE row for the new person (PM + estimator); Owner 2\'s untouched', oldE && oldE.archived === true && oldE.deleted === true && rowsOf('K2').length === 2 && rowsOf('K2', EST2).length === 1 && JSON.stringify(rowsOf('K2', EST2)[0].prebidFor) === '["pm","est"]' && JSON.stringify(rowsOf('K2', ADM)[0]) === adm1, rowsOf('K2'));
  /* a meeting already passed */
  SL.push({ id: 'K4', name: 'Demo Walnut Gym', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-14T10:00', preBidMandatory: true });
  await sk(); await PX.scheduleLead(P10(SL[SL.length - 1]));
  ok('K10 the meeting has already passed → nothing added (the full run nor the assign path)', !pre().some(x => x.leadId === 'K4'));
  /* found later on an already-assigned lead (bid-watch / plan-scan / an addendum fills it in) */
  SL.push({ id: 'K5', name: 'Demo Poplar Court', stage: 'New Lead', estimator: 'Demo Estimator Two', estimatorEmail: EST2 });
  await sk();
  ok('K11 an assigned lead with no meeting yet → nothing', !pre().some(x => x.leadId === 'K5'));
  SL[SL.length - 1] = Object.assign({}, SL[SL.length - 1], { preBid: '2026-12-28', preBidLocation: 'Poplar Court office', preBidMandatory: false, preBidSource: 'Addendum 1' });
  await sk();
  const k5 = rowsOf('K5');
  ok('K12 … the meeting found later → the assignee\'s + Owner 2\'s rows (a date with no time: all day)', k5.length === 2 && rowsOf('K5', EST2).length === 1 && rowsOf('K5', ADM).length === 1 && k5.every(x => x.date === '2026-12-28' && x.time === '' && x.endTime === ''), k5);
  /* the assign notice path (jobassign leadNotice — the CRM's assign, AUTOASG, the lead-watch switch all end there) puts it on at once */
  const L6 = { priority: 10, id: 'K6', name: 'Demo Hickory Lab', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-29T08:30', preBidLocation: 'Hickory Lab dock', preBidMandatory: true };
  const nm6 = (P(W.H.cget('gc_job_messages')) || []).length;
  const ln = await JA.leadNotice(L6, EST, { by: OWN, byName: 'Demo Owner' });
  ok('K13 the assign path (jobassign leadNotice) adds the rows at once — the estimator\'s and Owner 2\'s — and only the existing assign notice is posted', rowsOf('K6', EST).length === 1 && rowsOf('K6', ADM).length === 1 && ln.preBidSchedule && ln.preBidSchedule.added === 2 && (P(W.H.cget('gc_job_messages')) || []).length === nm6 + 1, { ln, rows: rowsOf('K6') });
  SL.push(L6);
  /* a bid portal job (no CRM lead), assigned on the bid hub */
  const J9 = { id: 'jb_k9', title: 'Demo Chestnut Depot', status: 'open', priority: 10 /* P10SCHED: Owner 2's seat for 10s */, siteWalk: { date: '2026-12-30', time: '11:00', location: '9 Demo Chestnut Rd', mandatory: true }, contacts: { estEmail: EST2, estName: 'Demo Estimator Two' }, estimatorId: EST2 };
  const bj = await PX.scheduleJob(J9);
  const jr = liveP().filter(x => x.bidJobId === 'jb_k9');
  ok('K14 a bid portal job\'s pre-bid / site walk → its estimator\'s + Owner 2\'s rows, linked to the bid job', jr.length === 2 && jr.some(x => x.assigneeEmail === EST2) && jr.some(x => x.assigneeEmail === ADM) && jr.every(x => /\?open=jb_k9/.test(x.link) && x.prebidKey === 'bid:jb_k9'), { bj, jr });
  SJ = [J9];
  const s14 = JSON.stringify(sch()); await sk();
  ok('K15 … and the 10-minute run agrees with it (nothing changes)', JSON.stringify(sch()) === s14);
  /* the Owner 1 seat (Team roles: owner1 = u1): skipped when ONLY the estimator, kept when the PM */
  SL.push({ id: 'K7', name: 'Demo Alder Works', stage: 'New Lead', estimator: 'Demo Owner', estimatorEmail: OWN, preBid: '2026-12-29T10:00', preBidLocation: 'Alder Works', preBidMandatory: true },
    { id: 'K8', name: 'Demo Beech Point', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, pm: 'Demo Owner', pmEmail: OWN, preBid: '2026-12-29T13:00', preBidLocation: 'Beech Point', preBidMandatory: false },
    { id: 'K9', name: 'Demo Cherry Hall', stage: 'New Lead', estimator: 'Demo Owner', estimatorEmail: OWN, pm: 'Demo PM', pmEmail: PM, preBid: '2026-12-30T09:00', preBidLocation: 'Cherry Hall', preBidMandatory: false });
  await sk();
  ok('K15b OWNER 1 SKIP: Owner 1 (by seat) as the only estimator → no row for them, Owner 2\'s only', !rowsOf('K7', OWN).length && rowsOf('K7').length === 1 && rowsOf('K7', ADM).length === 1, rowsOf('K7'));
  ok('K15c Owner 1 as the PM → their row stays (+ the estimator\'s + Owner 2\'s)', rowsOf('K8', OWN).length === 1 && JSON.stringify(rowsOf('K8', OWN)[0].prebidFor) === '["pm"]' && rowsOf('K8', EST).length === 1 && rowsOf('K8', ADM).length === 1 && rowsOf('K8').length === 3, rowsOf('K8'));
  ok('K15d Owner 1 as the estimator with another PM → the PM\'s + Owner 2\'s rows, none for Owner 1', rowsOf('K9').length === 2 && rowsOf('K9', PM).length === 1 && rowsOf('K9', ADM).length === 1 && !rowsOf('K9', OWN).length, rowsOf('K9'));
  ok('K15e the seat, not the person\'s admin rights: an admin who is NOT in the Owner 1 seat keeps an estimator row', PX.schedWant([{ gk: 'lead:x', leadId: 'x', title: 'Demo X', m: { at: '2026-12-30T09:00' }, est: OWN, pm: '', jobIds: [] }], { byEmail: { [OWN]: { name: 'Demo Owner' } } }, '', T, '').length === 1);
  /* a person deleted their row in the CRM (its tombstone) → it is not put back */
  const delId = rowsOf('K5', EST2)[0].id;
  W.H.cset('schedule', sch().filter(x => x.id !== delId));
  await sk({ tombs: { ['schedule:' + delId]: new Date(T).toISOString() } });
  ok('K16 a row a person deleted in the CRM stays deleted', !sch().some(x => x.id === delId) && rowsOf('K5', ADM).length === 1);
  /* cleared on the lead / the lead lost → archived */
  SL[0] = Object.assign({}, SL[0], { preBid: '', preBidCleared: true, preBidBy: 'Demo Estimator' });
  SL[2] = Object.assign({}, SL[2], { stage: 'Lost' });
  await sk({ tombs: { ['schedule:' + delId]: 'x' } });
  ok('K17 the meeting cleared / the lead lost → its rows archived (still in the list, never purged)', !rowsOf('K1').length && !rowsOf('K3').length && pre().filter(x => (x.leadId === 'K1' || x.leadId === 'K3') && x.archived === true && x.deleted === true).length === 4, pre().filter(x => x.leadId === 'K1' || x.leadId === 'K3'));
  /* the meeting passes: its rows stay as they were (history, not archived) */
  const before = JSON.stringify(rowsOf('K2')); T = CT('2026-12-23', '15:00'); await sk({ tombs: { ['schedule:' + delId]: 'x' } });
  ok('K18 after the meeting the rows stay on the schedule as they were', JSON.stringify(rowsOf('K2')) === before && rowsOf('K2').length === 2);
  ok('K19 a failed read (no leads at all) never archives anything', await (async () => { const n = liveP().length; await PX.schedule({ leads: [], items: [], jobs: [] }); return liveP().length === n; })());
  ok('K20 the rest of the CRM schedule is untouched', sch().filter(x => x.id === 'S_other').length === 1 && sch().find(x => x.id === 'S_other').title === 'Someone else\'s work');
  ok('K21 no text and no e-mail from any of it; the schedule posts no notice of its own (only K13\'s existing assign notice)', SMS.length === s0 && OUT.length === o0 && (P(W.H.cget('gc_job_messages')) || []).length === n0m + 1, { sms: SMS.slice(s0), out: OUT.slice(o0) });
  SL.push({ id: 'K10', priority: 4, name: 'Demo Linden Shop', stage: 'New Lead', estimator: 'Demo Estimator', estimatorEmail: EST, preBid: '2026-12-31T09:00', preBidLocation: 'Linden Shop' });
  await sk({ tombs: { ['schedule:' + delId]: 'x' } });
  ok('K23 P10SCHED: a Priority 4 bid → the estimator\'s row only, no Owner 2 row', rowsOf('K10', EST).length === 1 && !rowsOf('K10', ADM).length, rowsOf('K10'));
  ok('K22 never a customer / a sub: every row is an active GrayCo staff member\'s', pre().every(x => /@grayco-cs\.com$/.test(x.assigneeEmail)));
  const pass = R.filter(Boolean).length;
  console.log(`\nPREBID_fn ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
