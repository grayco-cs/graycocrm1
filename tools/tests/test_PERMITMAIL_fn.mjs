// test_PERMITMAIL_fn.mjs [build-dir] — patch PERMITMAIL, the server side (node only; invmail_world.mjs mocks Supabase, Resend and sign-in
// at fetch(): nothing leaves the machine; made-up jobs, people and permit offices — only the Owner's example notice is real wording).
// Owner: "permit and inspection e-mails from the county/city permit office should post themselves to the correct job's permits section."
//   A. the parser: the Owner's Arlington notice + made-up Shelby Co. (Accela), Collierville, DeSoto, Germantown and Bartlett variants;
//      not a notice: a bid invite, a homeowner asking about a permit, the MSCCE permit-list reply.
//   B. the address rules: number + street (VALLEY / VLY …) + ZIP; a different number / ZIP / street is not the job.
//   C. the inbound path (bid-inbox.js, the real webhook code): permits@in → matched by ADDRESS, the permit # kept; the same notice again
//      is kept once; the next notice for that permit matches by PERMIT # (no address in it); a permit # already on a job's 🏛 Permits.
//   D. FAILED → one To-Do for the job's PM (by assignment), high priority, "Re-inspection needed: …"; PASSED / cancelled → only logged.
//   E. no confident match (two jobs at one address, no job) → "unmatched", no To-Do, no guess; the office's "Post to job…"
//      (portal-extra permit-assign, by role): a failed one then makes the To-Do (no PM → the office); a crew role cannot.
//   F. other roads: a notice that reached leads@ is not a lead; the e-mail-history copy is filed AND posted; permits@ mail that is not a
//      notice is still the MSCCE reply. No e-mail or text is sent by any of it.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
process.env.INVMAIL_FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const WM = await import(path.join(BUILD, 'tools/tests/invmail_world.mjs'));
const { kv, resend, deliver, put, FN } = WM;
const PM = require(path.join(FN, '_lib/permitmail.js'));

/* every outgoing e-mail / text is caught here — nothing leaves; the count must stay 0 */
const SENT = []; const inner = globalThis.fetch;
globalThis.fetch = async (u, o) => { if (/api\.resend\.com\/emails$|api\.twilio\.com|\/functions\/v1\/|fcm|push/i.test(String(u)) && o && /POST/i.test(o.method || '')) { SENT.push(String(u)); return { ok: true, status: 200, json: async () => ({ id: 's' }), text: async () => '{}', headers: { get: () => null } }; } return inner(u, o); };

/* ── the Owner's example (as received) + made-up variants from other offices ── */
const EX = { from: 'Auto_Sender <auto_sender@permits.example.test>', subject: 'Important Notice: Inspection Status Update for Your Residential Addition Permit RES-ADD-26-000482',
  text: 'Dear GrayCo Construction Services, LLC - Nicholas Thomas, We are informing you on an inspection status change on your Residential Addition Permit numbered RES-ADD-26-000482 for 10513 ASHLYN VALLEY Arlington 38002.\n\nInspection Result Information: Date: 12/9/2026 Type: 006 Building - Framing Result: Failed Comments: will need eng letter on footings. needs elec permit. pool will need to be finalled upon completion.' };
const ACCELA = { from: 'DPD Notifications <noreply@accela.example.test>', subject: 'Inspection Result - Record BLD2026-04417',
  text: 'Memphis and Shelby County Division of Planning and Development\n\nRecord Number: BLD2026-04417\nRecord Type: Residential Remodel\nAddress: 4521 Quail Hollow Dr, Memphis, TN 38117\n\nInspection Type: 310 Electrical Rough-In\nInspection Date: December 8, 2026\nResult: Approved\nInspector: J. Demo\nComments: OK to cover.\n\nThis is an automated message.' };
const COLL = { from: 'Development Dept <permits@collierville.example.test>', subject: 'Your permit B26-00981 has been issued',
  text: 'Town of Collierville Development Department\nPermit #: B26-00981\nPermit Type: Residential Reroof\nSite Address: 220 Demo Creek Cv, Collierville TN 38017\nIssued Date: 12/02/2026\nExpiration Date: 06/02/2027\nPrint your permit card from the portal.' };
const DESOTO = { from: 'Inspections <inspections@desoto.example.test>', subject: 'Inspection cancelled: permit DC-RES-2026-0310',
  text: 'DeSoto County Building Department. The inspection for permit DC-RES-2026-0310 at 88 Demo Lake Rd Hernando MS 38632 was cancelled.\nInspection: Final Building\nDate: 12/07/2026\nStatus: Cancelled\nRemarks: Contractor requested.' };
const GTN = { from: 'Codes <codes@germantown.example.test>', subject: 'Permit Expiration Warning - Permit No. GTN-26-1188',
  text: 'City of Germantown. Permit No. GTN-26-1188 at 77 Demo Oaks Ln, Germantown, TN 38138 will expire on 01/15/2027 unless an inspection is requested.' };
const BRT = { from: 'Code Enforcement <inspect@bartlett.example.test>', subject: 'Inspection Results for Permit BRT-2026-0077',
  text: 'City of Bartlett Code Enforcement\nPermit Number: BRT-2026-0077\nPermit Type: Residential Deck\nAddress: 6100 Demo Pkwy, Bartlett, TN 38134\nInspection Type: Footing\nInspection Date: 12/08/2026\nResult: Disapproved\nInspector: R. Sample\nComments: Footings too shallow. Re-dig to 24 in.' };
const mail = o => ({ from: { email: (/<([^>]+)>/.exec(o.from) || [])[1] || o.from, name: (/^([^<]+)</.exec(o.from) || [])[1] || '' }, subject: o.subject, text: o.text });

/* ═════ A. the parser ═════ */
{
  const n = PM.parse(mail(EX));
  ok('A1 the Owner\'s notice: an inspection, permit RES-ADD-26-000482, Residential Addition, 10513 ASHLYN VALLEY Arlington 38002', n && n.kind === 'inspection' && n.permitNo === 'RES-ADD-26-000482' && n.permitType === 'Residential Addition' && n.address === '10513 ASHLYN VALLEY Arlington 38002', n);
  ok('A1 … date 2026-12-09, "006 Building – Framing", Failed, the comments as one line', n && n.date === '2026-12-09' && n.inspType === '006 Building – Framing' && n.result === 'Failed' && n.comments === 'will need eng letter on footings; needs elec permit; pool will need to be finalled upon completion', n);
  const a = PM.parse(mail(ACCELA));
  ok('A2 Shelby Co. (Accela, one field per line): record BLD2026-04417, Residential Remodel, 310 Electrical Rough-In, Approved → Passed, inspector J. Demo, Dec 8', a && a.permitNo === 'BLD2026-04417' && a.permitType === 'Residential Remodel' && a.inspType === '310 Electrical Rough-In' && a.result === 'Passed' && a.inspector === 'J. Demo' && a.date === '2026-12-08' && /4521 Quail Hollow Dr/.test(a.address), a);
  const c = PM.parse(mail(COLL));
  ok('A3 Collierville "permit issued": B26-00981, Residential Reroof, issued 12/02, expires 06/02/2027', c && c.kind === 'issued' && c.permitNo === 'B26-00981' && c.result === 'Issued' && c.issued === '2026-12-02' && c.expires === '2027-06-02' && /Collierville/.test(c.office), c);
  const d = PM.parse(mail(DESOTO));
  ok('A4 DeSoto (sentence + fields): DC-RES-2026-0310, Final Building, Cancelled, remarks', d && d.permitNo === 'DC-RES-2026-0310' && d.inspType === 'Final Building' && d.result === 'Cancelled' && d.comments === 'Contractor requested' && /DeSoto/.test(d.office), d);
  const g = PM.parse(mail(GTN));
  ok('A5 Germantown "will expire": GTN-26-1188, Expiring, expires 2027-01-15, the address from the sentence', g && g.kind === 'expiring' && g.permitNo === 'GTN-26-1188' && g.expires === '2027-01-15' && /77 Demo Oaks Ln/.test(g.address), g);
  const b = PM.parse(mail(BRT));
  ok('A6 Bartlett: Disapproved → Failed, Footing, R. Sample', b && b.result === 'Failed' && b.inspType === 'Footing' && b.inspector === 'R. Sample', b);
  const rv = PM.parse(mail({ from: 'Plans <plans@bartlett.example.test>', subject: 'Plan review comments for permit BRT-2026-0091', text: 'Permit Number: BRT-2026-0091\nComments: Provide truss layout. Show egress window size on sheet A2.' }));
  ok('A7 plan review comments → kind review, the comments', rv && rv.kind === 'review' && /truss layout; Show egress/.test(rv.comments), rv);
  const notOnes = [
    { from: 'Ridge GC <est@ridgegc.test>', subject: 'Invitation to Bid: Fire Station No. 4', text: 'Bids due 12/01. Permit 2026-0099 and inspection services by the city. Scheduled site walk.' },
    { from: 'Dana Demo <dana@home.test>', subject: 'Roof inspection?', text: 'Do I need a permit? Can you get an inspection scheduled at 123 Demo St, Memphis, TN 38117 this week?' },
    { from: 'MSCCE <records@mscce.example.test>', subject: 'RE: Public records request — November permit list', text: 'Attached is the list of permits issued in November. Permit BLD2026-00001 …' },
    { from: 'News <news@supply.test>', subject: 'November newsletter', text: 'Lumber prices fell.' }];
  ok('A8 not a notice: a bid invite, a homeowner asking about a permit / inspection, the MSCCE permit-list reply, a newsletter', notOnes.every(m => !PM.isNotice(mail(m))), notOnes.map(m => PM.parse(mail(m))));
}

/* ═════ B. the address rules ═════ */
{
  const N = '10513 ASHLYN VALLEY Arlington 38002';
  ok('B1 "10513 Ashlyn Valley Cv, Arlington, TN 38002" and "10513 Ashlyn Vly, Arlington TN 38002" are the notice\'s address', PM.sameAddress('10513 Ashlyn Valley Cv, Arlington, TN 38002', N) && PM.sameAddress('10513 Ashlyn Vly, Arlington, TN 38002', N));
  ok('B2 not the same: another house number, another ZIP, another street', !PM.sameAddress('10515 Ashlyn Valley Cv, Arlington, TN 38002', N) && !PM.sameAddress('10513 Ashlyn Valley Cv, Arlington, TN 38004', N) && !PM.sameAddress('10513 Oak Valley Dr, Arlington, TN 38002', N));
  ok('B3 "Quail Hollow Drive" = "QUAIL HOLLOW DR"; North / N dropped', PM.sameAddress('4521 Quail Hollow Drive, Memphis, TN 38117', '4521 QUAIL HOLLOW DR MEMPHIS TN 38117') && PM.sameAddress('300 N Main St, Memphis, TN 38103', '300 North Main Street Memphis 38103'));
}

/* ═════ the made-up company ═════ */
const JOBS = [
  { id: 'PJ1', name: 'Demo Addition', address: '10513 Ashlyn Valley Cv, Arlington, TN 38002', pm: 'Pat Mason', status: 'Active', type: 'Residential Reno', autoPO: 'T601' },
  { id: 'PJ2', name: 'Quail Hollow Remodel', address: '4521 Quail Hollow Dr, Memphis, TN 38117', pm: 'Pat Mason', status: 'Active', type: 'Residential Reno', permits: [{ id: 'PX1', kind: 'electrical', number: 'BLD2026-04417', office: 'MSCCE' }] },
  { id: 'PJ3', name: 'Lake Rd Reroof', address: '88 Demo Lake Rd, Hernando, MS 38632', pm: '', status: 'Active', type: 'Roofing' },
  { id: 'PJ3b', name: 'Lake Rd Reroof (copy)', address: '88 Demo Lake Rd, Hernando, MS 38632', pm: '', status: 'Active', type: 'Roofing' },
  { id: 'PJ4', name: 'Old job, same street', address: '10513 Ashlyn Valley Cv, Arlington, TN 38002', pm: 'Pat Mason', status: 'Archived', archived: true }];
put('gc_kv', 'projects', JSON.stringify(JOBS));
put('gc_kv', 'gc_office_tasks', '[]');
const notices = () => kv(PM.KEY) || [];
const tasks = () => kv('gc_office_tasks') || [];
const PERMITS_IN = { envelope: ['permitmail@in.grayco-cs.com'], toHdr: ['nthomas@grayco-cs.com'] };
let N = 0; const send = (o, road) => deliver(resend(Object.assign({ mid: '<pm' + (++N) + '@permits.example.test>' }, o, road || PERMITS_IN)));

/* ═════ C + D. matched ═════ */
let r = await send(EX);
let rec = notices().find(x => x.permitNo === 'RES-ADD-26-000482');
ok('C1 the Owner\'s notice (the Gmail rule\'s copy to permitmail@in) → the permit path (not a lead / bid / order)', r.status === 200 && r.body && r.body.inbox === 'permit-notices', r.body);
ok('C1 … matched BY ADDRESS to the one live job at 10513 Ashlyn Valley Cv (the archived job there is not a candidate)', rec && rec.pid === 'PJ1' && rec.matchedBy === 'address' && rec.status === 'matched', rec);
ok('C1 … the record keeps permit #, type, inspection, date, result, comments, the e-mail (subject, from, Message-ID, text)', rec && rec.permitType === 'Residential Addition' && rec.inspType === '006 Building – Framing' && rec.date === '2026-12-09' && rec.result === 'Failed' && /eng letter/.test(rec.comments) &&
  /Inspection Status Update/.test(rec.subject) && rec.from === 'auto_sender@permits.example.test' && /^<pm\d+@/.test(rec.messageId) && /Dear GrayCo/.test(rec.text), rec);
let t = tasks().filter(x => x.kind === 'permit_fail');
ok('D1 FAILED → one To-Do for the job\'s PM (by assignment: the job\'s PM → their e-mail), high priority, on the job', t.length === 1 && t[0].pid === 'PJ1' && JSON.stringify(t[0].assignees) === '["pat@grayco-cs.com"]' && t[0].priority === 'high' && t[0].done === false, t);
ok('D1 … "Re-inspection needed: 006 Building – Framing failed — will need eng letter on footings; needs elec permit; …"', t[0] && /^Re-inspection needed: 006 Building – Framing failed — will need eng letter on footings; needs elec permit; pool/.test(t[0].label) && /RES-ADD-26-000482/.test(t[0].note), t[0]);
r = await send(EX);
ok('C2 the same notice again (another copy) → kept once, no second To-Do', r.body && r.body.already === true && notices().filter(x => x.permitNo === 'RES-ADD-26-000482').length === 1 && tasks().filter(x => x.kind === 'permit_fail').length === 1, r.body);
const PASS2 = { from: EX.from, subject: 'Important Notice: Inspection Status Update for Your Residential Addition Permit RES-ADD-26-000482',
  text: 'We are informing you on an inspection status change on your Residential Addition Permit numbered RES-ADD-26-000482.\n\nInspection Result Information: Date: 12/14/2026 Type: 006 Building - Framing Result: Passed Comments: none' };
r = await send(PASS2);
rec = notices().find(x => x.permitNo === 'RES-ADD-26-000482' && x.result === 'Passed');
ok('C3 the next notice for that permit (no address in it) matches BY PERMIT #', rec && rec.pid === 'PJ1' && rec.matchedBy === 'permit', rec);
ok('D2 PASSED → logged only (no To-Do)', tasks().filter(x => x.kind === 'permit_fail').length === 1, tasks());
r = await send(ACCELA);
rec = notices().find(x => x.permitNo === 'BLD2026-04417');
ok('C4 a permit # already on a job\'s 🏛 Permits → that job, by permit #; Approved = Passed, no To-Do', rec && rec.pid === 'PJ2' && rec.matchedBy === 'permit' && rec.result === 'Passed' && tasks().filter(x => x.kind === 'permit_fail').length === 1, rec);
r = await send(COLL);
rec = notices().find(x => x.permitNo === 'B26-00981');
ok('C5 a "permit issued" notice for an address with no job → kept as unmatched (no guess)', rec && rec.kind === 'issued' && !rec.pid && rec.status === 'unmatched', rec);

/* ═════ E. unmatched ═════ */
r = await send(DESOTO);
rec = notices().find(x => x.permitNo === 'DC-RES-2026-0310');
ok('E1 two live jobs at the notice\'s address → unmatched, both offered, no To-Do', rec && !rec.pid && rec.status === 'unmatched' && JSON.stringify(rec.cands) === '["PJ3","PJ3b"]' && /more than one job/.test(rec.why) && tasks().filter(x => x.kind === 'permit_fail').length === 1, rec);
r = await send(BRT);
const brt = notices().find(x => x.permitNo === 'BRT-2026-0077');
ok('E2 a FAILED notice with no job → unmatched and NO To-Do yet', brt && !brt.pid && tasks().filter(x => x.kind === 'permit_fail').length === 1, brt);
const PX = require(path.join(FN, 'portal-extra.js'));
const pe = async (tok, body) => { const x = await PX.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(body) }); return { status: x.statusCode, body: JSON.parse(x.body || '{}') }; };
let a = await pe('tok-pm', { action: 'permit-assign', id: brt.id, pid: 'PJ3' });
ok('E3 a staff account whose role is not admin / office / PM cannot post a notice (by role)', a.status === 403 && !notices().find(x => x.id === brt.id).pid, a);
a = await pe('tok-office', { action: 'permit-assign', id: brt.id, pid: 'PJ3' });
const brt2 = notices().find(x => x.id === brt.id);
ok('E4 the office posts it to a job ("Post to job…") → assigned, by office', a.status === 200 && a.body.ok && brt2.pid === 'PJ3' && brt2.status === 'assigned' && brt2.matchedBy === 'office', [a, brt2]);
t = tasks().filter(x => x.kind === 'permit_fail' && x.pid === 'PJ3');
ok('E4 … the failed inspection now makes its To-Do — the job has no PM, so it is the office\'s (no assignee), high priority', t.length === 1 && !t[0].assignees.length && t[0].forRole === 'office' && t[0].priority === 'high' && /Re-inspection needed: Footing failed — Footings too shallow; Re-dig to 24 in/.test(t[0].label), t);
a = await pe('tok-office', { action: 'permit-assign', id: brt.id, pid: 'PJ3' });
ok('E5 posting it again changes nothing (one To-Do)', a.body.ok && tasks().filter(x => x.kind === 'permit_fail' && x.pid === 'PJ3').length === 1, a);
a = await pe('tok-office', { action: 'permit-assign', id: notices().find(x => x.permitNo === 'B26-00981').id, dismiss: true });
ok('E6 "Not ours" sets a notice aside (kept, marked dismissed)', a.body.ok && notices().find(x => x.permitNo === 'B26-00981').deleted === true, a);
a = await pe('tok-office', { action: 'permit-assign', id: rec.id, pid: 'NOPE' });
ok('E7 a job that is not in the cloud → refused', a.status === 404 && !notices().find(x => x.id === rec.id).pid, a);

/* ═════ F. other roads ═════ */
r = await send(GTN, { envelope: ['leads@in.grayco-cs.com'], toHdr: ['leads@grayco-cs.com'] });
ok('F1 a notice that reached leads@ → the permit path, never a lead', r.body && r.body.inbox === 'permit-notices' && !(kv('gc_lead_inbox', 'gc_lead_inbox_kv') || []).some(l => /GTN-26-1188/.test(JSON.stringify(l))) && notices().some(x => x.permitNo === 'GTN-26-1188' && x.status === 'unmatched'), r.body);
const HIST = { from: 'Inspections <inspect@arlington.example.test>', subject: 'Inspection Status Update for Your Residential Addition Permit RES-ADD-26-000482',
  text: 'Permit numbered RES-ADD-26-000482 for 10513 ASHLYN VALLEY Arlington 38002.\nInspection Result Information: Date: 12/16/2026 Type: 008 Building - Insulation Result: Partial Comments: Garage wall not done.' };
r = await send(HIST, { envelope: ['mail@in.grayco-cs.com'], toHdr: ['nthomas@grayco-cs.com'], headers: { 'X-GrayCo-Journal': '1' } });
ok('F2 the e-mail-history copy: filed as history AND posted (partial → a To-Do for the PM)', r.body && r.body.inbox === 'history' && r.body.permitNotice && r.body.permitNotice.pid === 'PJ1' && tasks().filter(x => x.kind === 'permit_fail' && x.pid === 'PJ1').length === 2, r.body);
r = await send({ from: 'MSCCE <records@mscce.example.test>', subject: 'RE: Public records request — November permit list', text: 'Attached is the list of permits issued in November.' }, { envelope: ['permits@in.grayco-cs.com'], toHdr: ['permits@in.grayco-cs.com'] });
ok('F3 permits@ mail that is not a notice is still the MSCCE reply (office To-Do "import it")', r.body && r.body.inbox === 'permits' && tasks().some(x => /^mscce_reply_/.test(x.id)), r.body);
const t0 = tasks().length, n0 = notices().length;
r = await send({ from: 'Demo Supply <news@supply.example.test>', subject: 'Permit fee update for 2027', text: 'Fees change in January.' });
ok('F3b the Gmail rule\'s copy of something that is not a notice → let go (no notice, no To-Do, not the MSCCE reply)', r.body && r.body.ignored === 'not a permit-office notice' && tasks().length === t0 && notices().length === n0, r.body);
r = await send(Object.assign({}, COLL, { subject: 'Fwd: Your permit B26-00981 has been issued', from: 'Nick Demo <nthomas@grayco-cs.com>' }), { envelope: ['permits@in.grayco-cs.com'], toHdr: ['permits@in.grayco-cs.com'] });
ok('F3c a forward from a GrayCo person to permits@ is read as the notice (already kept → once)', r.body && r.body.inbox === 'permit-notices' && r.body.already === true, r.body);
ok('F4 no e-mail, text or push was sent by any of it', SENT.length === 0, SENT);
ok('F5 the To-Dos say nothing about texting / e-mailing anyone', tasks().filter(x => x.kind === 'permit_fail').every(x => !/text|e-mail them|sms/i.test(x.label)));

const n = R.filter(Boolean).length;
console.log('\nPERMITMAIL_fn ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
