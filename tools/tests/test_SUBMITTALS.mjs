// test_SUBMITTALS.mjs [shot-dir] — patch SUBMITTALS (owner 12/13): the submittal log. Offline: made-up jobs / people / subs only
// (example.test), an in-memory store, no network, nothing live.
//   A · the rules (netlify/functions/_lib/submittals.js + /submittal-core.js): spec-section numbers per job (09 29 00-01, -02, never
//       reused), the status flow (Open → Submitted → Under review → results; Revise & resubmit → a sub's resubmission is Rev 1), the
//       required-by date follows a linked schedule entry, ball in court, overdue, the PM list, archive / restore (never deleted), pins
//       (sheet + x / y 0..1 + element id), who may edit (by role / job assignment), Marketing refused;
//       a sub sees ONLY their own submittals (never another sub's, never staff notes / reviewer), can attach only their own uploaded
//       files, the PM gets a bell + push through staffpush (quiet hours) — never an e-mail, never a customer;
//   B · the CRM panel (desktop 1440 + phone 390): 🧰 Job tools → 📑 Submittals, ＋ New submittal, status moves, 📍 Pin on plan on a real
//       PDF sheet (pdf.js), the pin drawn in its status color and clicking it opens the submittal, ⏰ My list; no dialogs, no page errors;
//   C · the sub portal (built subportal/): 📑 My submittals on My Work — only their own, ⬆ Upload & submit.
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const C = require(path.join(ROOT, 'submittal-core.js'));
const L = require(path.join(ROOT, 'netlify/functions/_lib/submittals.js'));
const H = require(path.join(ROOT, 'netlify/functions/submittals.js'));

const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const W = { pushes: [], bells: [], mails: 0 };
W.data = {
  users: [
    { id: 'u1', name: 'Owner Alpha', email: 'owner-a@example.test', role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: 'pm-c@example.test', role: 'Project Manager', active: true },
    { id: 'u3', name: 'Other PM', email: 'pm-o@example.test', role: 'Project Manager', active: true },
    { id: 'u4', name: 'Demo Helper', email: 'helper@example.test', role: 'Laborer', active: true },
    { id: 'u5', name: 'Demo Marketing', email: 'mkt@example.test', role: 'Marketing', active: true }],
  projects: [
    { id: 'P1', name: 'Demo Office Build-out', client: 'Sample Owner LLC', pm: 'Demo PM', type: 'Commercial', status: 'Active',
      subs: [{ id: 'r1', vendorId: 'V_DRY', name: 'Sample Drywall Co', trade: 'Drywall', status: 'Awarded' }, { id: 'r2', vendorId: 'V_PNT', name: 'Sample Paint Co', trade: 'Painting', status: 'Awarded' }] },
    { id: 'P2', name: 'Demo Clinic', client: 'Sample Clinic', pm: 'Other PM', type: 'Commercial', status: 'Active', subs: [] }]
};
W.schedule = [{ id: 'S1', pid: 'P1', title: 'Hang drywall', date: ymd(20) }, { id: 'S2', pid: 'P1', title: 'Paint walls', date: ymd(30) }, { id: 'S9', pid: 'P2', title: 'Other job work', date: ymd(5) }];
W.subs = [{ id: 'V_DRY', name: 'Sample Drywall Co', trade: 'Drywall', isSub: true }, { id: 'V_PNT', name: 'Sample Paint Co', trade: 'Painting', isSub: true }, { id: 'V_ELE', name: 'Sample Electric', trade: 'Electrical', isSub: true }];
const KV = {};
const Dp = {
  now: () => Date.now(),
  kvGet: async k => KV[k] == null ? null : JSON.parse(JSON.stringify(KV[k])),
  kvCas: async (k, f) => { const n = f(KV[k] == null ? null : JSON.parse(JSON.stringify(KV[k]))); if (n !== undefined) KV[k] = JSON.parse(JSON.stringify(n)); return { ok: true }; },
  crmData: async () => W.data, schedule: async () => W.schedule, subs: async () => W.subs,
  signRefs: async refs => Object.fromEntries(refs.map(r => [r, 'https://files.example.test/' + r.replace(/[^A-Za-z0-9.]/g, '_')])),
  signSub: async p => 'https://files.example.test/sub/' + p.replace(/[^A-Za-z0-9.]/g, '_'),
  push: async (e, p) => { W.pushes.push({ e, p }); return { sent: 1 }; },
  bell: async (e, o) => { W.bells.push({ e, o }); return { added: e }; },
  isAdmin: who => /^(admin|owner)/i.test(who.role || ''), isOffice: who => /^(admin|owner|office)/i.test(who.role || ''),
  owners: () => ['owner-a@example.test']
};
const PM = { ok: true, email: 'pm-c@example.test', role: 'staff', name: 'Demo PM' };
const OWN = { ok: true, email: 'owner-a@example.test', role: 'admin', name: 'Owner Alpha' };
const OPM = { ok: true, email: 'pm-o@example.test', role: 'staff', name: 'Other PM' };
const HELP = { ok: true, email: 'helper@example.test', role: 'staff', name: 'Demo Helper' };
const MKT = { ok: true, email: 'mkt@example.test', role: 'marketing', name: 'Demo Marketing' };
const SUBA = { isSub: true, approved: true, isAdmin: false, profile: { id: 'SUBA', crmSubId: 'V_DRY', company: 'Sample Drywall Co', role: 'sub' } };
const SUBB = { isSub: true, approved: true, isAdmin: false, profile: { id: 'SUBB', crmSubId: 'V_PNT', company: 'Sample Paint Co', role: 'sub' } };
const st = (who, b) => L.staffAct(Dp, who, b);
const sub = (who, b) => L.subAct(Dp, who, b);

console.log('A · the rules');
ok(C.normSpec('092900') === '09 29 00' && C.normSpec('09-29-00') === '09 29 00' && C.normSpec('9 29 00') === '09 29 00' && C.normSpec('0929') === '09 29 00' && C.normSpec('Section 09 29 00.13') === '09 29 00.13' && C.normSpec('drywall') === '', 'spec sections normalize (092900 / 09-29-00 / 9 29 00 / 0929 → 09 29 00)');
let r = await st(PM, { op: 'save', projectId: 'P1', spec: '092900', title: 'Gypsum board — product data', type: 'product', subId: 'V_DRY', scheduleId: 'S1', reviewer: 'Sample Architects', notes: 'INTERNAL: push them on lead time' });
const A = r.item; ok(r.ok && A.number === '09 29 00-01' && A.status === 'open' && A.requiredBy === ymd(20) && A.subName === 'Sample Drywall Co', 'new submittal: 09 29 00-01, Open, required-by from the linked schedule entry, the sub picked', r);
r = await st(PM, { op: 'save', projectId: 'P1', spec: '09 29 00', title: 'Gypsum board — shop drawings', type: 'shop', subId: 'V_DRY', requiredBy: ymd(25) });
const A2 = r.item; ok(A2.number === '09 29 00-02', 'the next one in the same section is -02', A2.number);
r = await st(PM, { op: 'save', projectId: 'P1', spec: '087100', title: 'Door hardware', type: 'product', requiredBy: ymd(-3) });
const B = r.item; ok(B.number === '08 71 00-01' && B.ball === 'gc' && B.overdue === true, 'another section starts at -01; no sub yet + past due → ball GrayCo, overdue', B);
r = await st(PM, { op: 'save', projectId: 'P1', spec: '099123', title: 'Interior painting — samples', type: 'sample', subId: 'V_PNT', requiredBy: ymd(4) });
const P = r.item;
r = await st(OPM, { op: 'save', projectId: 'P2', spec: '092900', title: 'Clinic gypsum board', type: 'product', subId: 'V_DRY', requiredBy: ymd(10) });
ok(r.item.number === '09 29 00-01', 'numbers are per job (the other job also starts at 09 29 00-01)');
r = await st(PM, { op: 'save', projectId: 'P1', spec: 'drywall', title: 'x' }); ok(!r.ok && /spec section/.test(r.error), 'a spec that is not a section is refused');
r = await st(HELP, { op: 'save', projectId: 'P1', spec: '092900', title: 'x' }); ok(!r.ok && r.code === 403, 'a staff member who is not office / PM / super / estimator and not on the job cannot add');
r = await st(MKT, { op: 'list', projectId: 'P1' }); ok(!r.ok && r.code === 403, 'the Marketing profile does not see the log');
r = await st(HELP, { op: 'list', projectId: 'P1' }); ok(r.ok && r.canEdit === false && r.items.length === 4, 'other staff can see the log (read only)');
r = await st(PM, { op: 'status', projectId: 'P1', id: A.id, status: 'approved' }); ok(!r.ok && /can go to/.test(r.error), 'Open cannot jump to Approved');
r = await st(PM, { op: 'status', projectId: 'P1', id: P.id, status: 'submitted', note: 'e-mailed' }); ok(r.ok && r.item.status === 'submitted' && r.item.ball === 'gc', 'GrayCo logs a submission (ball → GrayCo)');
r = await st(PM, { op: 'status', projectId: 'P1', id: P.id, status: 'review', reviewDue: ymd(-1) }); ok(r.item.ball === 'reviewer' && r.item.overdue === true, 'Under review → ball reviewer; past the review due date → overdue');

// the sub's side
r = await sub(SUBA, { op: 'list' }); ok(r.ok && r.items.length === 3 && r.items.every(x => x.number.startsWith('09 29 00')), 'sub A sees only their own 3 (both jobs), not door hardware or painting', r.items.map(x => x.number));
const vA = r.items.find(x => x.id === A.id);
ok(vA && !('notes' in vA) && !('reviewer' in vA) && !('history' in vA) && !JSON.stringify(r).includes('INTERNAL') && !JSON.stringify(r).includes('Sample Architects') && !JSON.stringify(r).includes('example.test'), 'the sub view has no staff notes, reviewer, history or staff e-mails');
r = await sub(SUBB, { op: 'list' }); ok(r.items.length === 1 && r.items[0].id === P.id && !JSON.stringify(r).includes('Drywall'), 'sub B sees only painting — nothing of sub A');
r = await sub(SUBB, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBB/0123456789abcdef-x.pdf', name: 'x.pdf' }] }); ok(!r.ok && r.code === 400 && /No such/.test(r.error), 'sub B cannot submit on sub A\'s submittal');
r = await sub(SUBA, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBB/0123456789abcdef-x.pdf', name: 'x.pdf' }] }); ok(!r.ok && r.code === 403, 'sub A cannot attach a file from another account\'s folder');
r = await sub(SUBA, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBA/../SUBB/0123456789abcdef-x.pdf', name: 'x.pdf' }] }); ok(!r.ok, 'no ../ paths');
r = await sub({ ...SUBA, approved: false }, { op: 'list' }); ok(!r.ok && r.code === 403, 'a sub waiting for approval gets nothing');
r = await sub({ ...SUBA, profile: { ...SUBA.profile, crmSubId: '' } }, { op: 'list' }); ok(r.ok && r.linked === false && !r.items.length, 'a sub not linked to a CRM record sees none');
W.pushes = []; W.bells = [];
r = await sub(SUBA, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBA/0123456789abcdef-gypsum-data.pdf', name: 'gypsum-data.pdf', type: 'application/pdf' }], note: 'USG data' });
ok(r.ok && r.item.status === 'submitted' && r.item.rev === 0 && r.item.files.length === 1 && r.item.files[0].mine, 'sub A submits Rev 0 with their file');
ok(W.pushes.length === 1 && W.pushes[0].e.join() === 'pm-c@example.test' && W.bells.length === 1 && W.bells[0].e.join() === 'pm-c@example.test', 'the job\'s PM gets one bell + one push (and nobody else)', { p: W.pushes, b: W.bells });
const realPush = L.realDeps().push.toString();
ok(/staffpush/.test(realPush) && !/noQuiet|emergency/.test(realPush), 'the push goes through staffpush.send without skipping quiet hours (employees 6 PM–7 AM, Owners 9 PM) ');
ok(!Object.keys(L.realDeps()).some(k => /mail|sms|text|customer/i.test(k)), 'the log has no e-mail / text / customer channel at all');
r = await sub(SUBA, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBA/0123456789abcdef-again.pdf', name: 'again.pdf' }] }); ok(!r.ok && /GrayCo has it/.test(r.error), 'once submitted the sub waits (cannot submit again until a result)');
r = await st(PM, { op: 'status', projectId: 'P1', id: A.id, status: 'revise', comments: 'Need the fire-rated board data too.' }); ok(r.ok && r.item.ball === 'sub', 'Revise & resubmit → ball back with the sub');
r = await sub(SUBA, { op: 'list' }); const vA2 = r.items.find(x => x.id === A.id); ok(vA2.canSubmit && vA2.revisions[0].comments === 'Need the fire-rated board data too.', 'the sub sees GrayCo\'s comments and can resubmit');
r = await sub(SUBA, { op: 'submit', projectId: 'P1', id: A.id, files: [{ path: 'u/SUBA/fedcba9876543210-gypsum-rev1.pdf', name: 'gypsum-rev1.pdf' }] });
ok(r.ok && r.item.rev === 1 && r.item.label === '09 29 00-01 Rev 1' && r.item.revisions.length === 2, 'the resubmission is Rev 1 (same number)', r.item);
r = await st(PM, { op: 'attach', projectId: 'P1', id: A.id, files: [{ ref: 'sb:crm-files/abc123.pdf', name: 'markups.pdf', type: 'application/pdf' }], shareSub: false });
const mk = r.item.files.find(f => f.name === 'markups.pdf');
r = await sub(SUBA, { op: 'file', projectId: 'P1', id: A.id, fileId: mk.id }); ok(!r.ok && r.code === 404, 'a GrayCo file is not the sub\'s until it is returned');
await st(PM, { op: 'file-flags', projectId: 'P1', id: A.id, fileId: mk.id, shareSub: true });
r = await sub(SUBA, { op: 'file', projectId: 'P1', id: A.id, fileId: mk.id }); ok(r.ok && /^https:/.test(r.url), '↩ Return to sub → the sub can open it');
r = await sub(SUBB, { op: 'file', projectId: 'P1', id: A.id, fileId: mk.id }); ok(!r.ok, '…sub B still cannot');
r = await st(PM, { op: 'status', projectId: 'P1', id: A.id, status: 'approved_noted', comments: 'Use Type X at corridors.' }); ok(r.item.status === 'approved_noted' && r.item.ball === '' && !r.item.overdue, 'Approved as noted closes it (no ball)');
// schedule link follows the schedule
W.schedule[0].date = ymd(15);
r = await st(PM, { op: 'list', projectId: 'P1' }); ok(r.items.find(x => x.id === A.id).requiredBy === ymd(15) && r.schedule.length === 2 && r.subs[0].onJob, 'required-by follows the linked schedule entry when it moves; the job\'s schedule + subs are offered');
// pins
r = await st(PM, { op: 'pin', projectId: 'P1', id: B.id, pin: { sheetId: 'doc:D1:p1', sheetLabel: 'A101', x: 1.4, y: 0.25, elementId: 'room-104', room: 'Corridor 104' } });
ok(r.ok && r.item.pin.x === 1 && r.item.pin.y === 0.25 && r.item.pin.elementId === 'room-104', 'a pin = sheet id + x / y (kept to 0..1) + element id + room');
r = await st(PM, { op: 'pin', projectId: 'P1', id: B.id, pin: { sheetId: 'javascript:alert(1)', x: 0.1, y: 0.1 } }); ok(!r.ok, 'a bad sheet id is refused');
r = await st(PM, { op: 'pins', projectId: 'P1' }); ok(r.pins.length === 1 && r.pins[0].color === C.STATUS_COLOR.open, 'op pins lists the pinned ones with their status color (for the sheet viewer / PlanBuilder)');
// PM list
r = await st(PM, { op: 'mine' }); ok(r.ok && r.scope === 'mine' && r.groups.overdue.some(x => x.id === B.id) && r.groups.overdue.some(x => x.id === P.id) && !JSON.stringify(r).includes('Clinic gypsum'), 'PM list: my jobs only — door hardware + painting overdue, nothing from the other PM\'s job', r.groups);
r = await st(OWN, { op: 'mine' }); ok(r.scope === 'all' && JSON.stringify(r).includes('Clinic gypsum'), 'an Owner (admin) sees every job');
// archive / restore
r = await st(PM, { op: 'archive', projectId: 'P1', id: A2.id }); ok(r.item.archived, 'archived');
r = await sub(SUBA, { op: 'list' }); ok(!r.items.some(x => x.id === A2.id), 'an archived one leaves the sub\'s list');
r = await st(PM, { op: 'restore', projectId: 'P1', id: A2.id }); ok(!r.item.archived && KV['gc_submittals__P1'].items.length === 4, 'restore; nothing was deleted');
r = await st(PM, { op: 'save', projectId: 'P1', spec: '092900', title: 'Gypsum — accessories', type: 'product' }); ok(r.item.number === '09 29 00-03', 'numbers are never reused');
// the handler
H._auth = async ev => /tok-pm/.test(ev.headers.authorization) ? PM : { ok: false, statusCode: 401, error: 'Sign in' }; H._deps = Dp;
let hr = await H.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-pm' }, body: JSON.stringify({ op: 'list', projectId: 'P1' }) });
ok(hr.statusCode === 200 && JSON.parse(hr.body).items.length === 5, 'the function answers a signed-in PM');
hr = await H.handler({ httpMethod: 'POST', headers: {}, body: '{}' }); ok(hr.statusCode === 401, 'no sign-in → 401');
const sp = fs.readFileSync(path.join(ROOT, 'netlify/functions/subportal.js'), 'utf8');
ok(/action === 'submittals'/.test(sp) && sp.indexOf("action === 'submittals'") > sp.indexOf('pendingGate(who, action, body);'), 'subportal.js: the sub action sits after the not-yet-approved gate');

// ── B · the CRM panel ──
console.log('B · the CRM panel');
const { chromium } = require('playwright');
const PDFLib = require(path.join(ROOT, 'vendor/pdf-lib-1.17.1.min.js'));
const pdf = await PDFLib.PDFDocument.create(); const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
for (let n = 1; n <= 2; n++) {
  const pg = pdf.addPage([1224, 792]); const g = PDFLib.rgb(0.2, 0.25, 0.3);
  pg.drawRectangle({ x: 30, y: 30, width: 1164, height: 732, borderColor: g, borderWidth: 2 });
  pg.drawRectangle({ x: 120, y: 160, width: 820, height: 480, borderColor: g, borderWidth: 4 });
  [[120, 400, 940, 400], [520, 160, 520, 640], [720, 400, 720, 640]].forEach(l => pg.drawLine({ start: { x: l[0], y: l[1] }, end: { x: l[2], y: l[3] }, thickness: 3, color: g }));
  [['OFFICE 101', 260, 520], ['OFFICE 102', 590, 520], ['CORRIDOR 104', 260, 280], ['CONF 103', 780, 520], ['RESTROOM 105', 590, 280]].forEach(t => pg.drawText(t[0], { x: t[1], y: t[2], size: 16, font, color: g }));
  pg.drawText('A10' + n + '  FIRST FLOOR PLAN', { x: 960, y: 60, size: 16, font, color: g });
}
const PDFBYTES = Buffer.from(await pdf.save());
const PID_CRM = JSON.stringify({ projects: W.data.projects, users: W.data.users, projectDocs: [{ id: 'D1', pid: 'P1', name: 'A101 Floor plan.pdf', type: 'application/pdf', ref: 'sb:crm-files/plan.pdf' }] });
const HARNESS = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Job</title></head>
<body style="margin:0;font-family:Arial,sans-serif;background:#f8fafc"><main><div style="padding:16px"><h1 style="font-size:20px;margin:0 0 10px">Demo Office Build-out</h1>
<div id="gc-job-widgets"><div class="gc-a8-bar light" data-pid="P1" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:10px;padding:6px 10px"><b>🧰 Job tools</b><button type="button">🏁 Final walkthrough</button></div></div></div></main>
<script>window._crm=${PID_CRM};window.__GC_AUTH__={session:function(){return{access_token:'tok-pm'}},email:function(){return 'pm-c@example.test'},isAdmin:function(){return false}};
window._gcFileUrl=function(r){return Promise.resolve('/__sheet.pdf')};window._gcStoreFile=function(f){return Promise.resolve({ref:'sb:crm-files/up'+Date.now()+'.pdf'})};</script>
<script src="/submittal-core.js"></script><script src="/submittals-ui.js" defer></script></body></html>`;
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, res) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/__harness.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(HARNESS); }
  if (u === '/__sheet.pdf') { res.writeHead(200, { 'Content-Type': 'application/pdf', 'Accept-Ranges': 'none' }); return res.end(PDFBYTES); }
  if (u === '/__upload') { q.resume(); q.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"Key":"ok"}'); }); return; }
  let f = path.join(ROOT, u); if (u.endsWith('/')) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + srv.address().port;
const browser = await chromium.launch();
const errors = [], dialogs = [];
async function crmPage(vp, mobile){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e && e.message || e))); page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await page.route('**/.netlify/functions/submittals', async route => { const q = route.request(); const out = await H.handler({ httpMethod: 'POST', headers: { authorization: q.headers()['authorization'] || '' }, body: q.postData() }); await route.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body }); });
  await page.route('**/.netlify/functions/bigplans', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, files: [] }) }));
  await page.goto(BASE + '/__harness.html');
  return page;
}
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n) }); };
const page = await crmPage({ width: 1440, height: 900 });
await page.waitForSelector('.gc-a8-bar [data-gcsm-open]', { timeout: 8000 }).catch(() => {});
ok(await page.$('.gc-a8-bar > [data-mkt2="submittals"] [data-gcsm-open="P1"]'), '🧰 Job tools has 📑 Submittals');
await page.click('[data-gcsm-open="P1"]');
await page.waitForSelector('#gcsm-ov .gcsm-row', { timeout: 8000 });
let rows = await page.$$eval('#gcsm-ov .gcsm-row .gcsm-num', n => n.map(x => x.textContent));
ok(rows.includes('08 71 00-01') && rows.includes('09 91 23-01') && !rows.includes('09 29 00-01 Rev 1'), 'the log opens on the open ones (approved-as-noted hidden by default)', rows);
await page.click('[data-sm-a="new"]');
await page.fill('[data-sm="newform"] [name="spec"]', '092116');
await page.fill('[data-sm="newform"] [name="title"]', 'Gypsum board assemblies — shop drawings');
await page.selectOption('[data-sm="newform"] [name="type"]', 'shop');
await page.selectOption('[data-sm="newform"] [name="subId"]', 'V_DRY');
await page.selectOption('[data-sm="newform"] [name="scheduleId"]', 'S1');
await page.fill('[data-sm="newform"] [name="reviewer"]', 'Sample Architects');
await page.click('[data-sm-a="create"]');
await page.waitForFunction(() => /09 21 16-01/.test(document.querySelector('#gcsm-ov [data-sm="detailcard"]') ? document.querySelector('#gcsm-ov [data-sm="detailcard"]').textContent : ''), null, { timeout: 8000 }).catch(() => {});
if (!(await page.$('#gcsm-ov [data-sm="detailcard"]'))) console.log('DEBUG', await page.evaluate(() => [(document.querySelector('#gcsm-ov [data-sm="detail"]')||{}).innerText, [...document.querySelectorAll('.gcsm-toast')].map(t => t.textContent)]));
ok(await page.$eval('#gcsm-ov [data-sm="detailcard"]', n => /09 21 16-01/.test(n.textContent) && /Open/.test(n.textContent)), '＋ New submittal → 09 21 16-01, Open, opened on the right');
await page.click('[data-sm-st="submitted"]'); await page.fill('[data-sm="ask"] [name="note"]', 'paper copy from the sub'); await page.click('[data-sm-a="stgo"]');
await page.waitForFunction(() => /Submitted/.test((document.querySelector('#gcsm-ov [data-sm="detailcard"] .gcsm-chip') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
await page.click('[data-sm-st="review"]'); await page.click('[data-sm-a="stgo"]');
await page.waitForFunction(() => /Under review/.test((document.querySelector('#gcsm-ov [data-sm="detailcard"] .gcsm-chip') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
ok(/Under review/.test(await page.$eval('#gcsm-ov [data-sm="detailcard"] .gcsm-chip', n => n.textContent)) && /Sample Architects/.test(await page.$eval('#gcsm-ov [data-sm="detailcard"]', n => n.textContent)), 'Submitted → Under review; ball with the reviewer');
await shot(page, 'desktop_1_log.png');
// pin it
await page.click('[data-sm-a="pinit"]');
await page.waitForSelector('[data-sm-f="sheet"] option[value="doc:D1"]', { timeout: 8000, state: 'attached' });
await page.selectOption('[data-sm-f="sheet"]', 'doc:D1');
await page.waitForSelector('#gcsm-ov [data-sm="sheet"] canvas', { timeout: 15000 }).catch(() => {});
const cv = await page.$('#gcsm-ov [data-sm="sheet"] canvas'); ok(!!cv, 'the PDF plan sheet is drawn (pdf.js from PlanBuilder\'s vendor folder)');
if (cv) {
  const bb = await cv.boundingBox();
  await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height * 0.62);
  await page.fill('[data-sm-pf="room"]', 'Corridor 104');
  await page.click('[data-sm-a="pinsave"]');
  await page.waitForFunction(() => document.querySelectorAll('#gcsm-ov [data-sm-pin]').length >= 2, null, { timeout: 8000 }).catch(() => {});
}
const pin = KV['gc_submittals__P1'].items.find(x => x.number === '09 21 16-01').pin;
ok(pin && pin.sheetId === 'doc:D1:p1' && Math.abs(pin.x - 0.3) < 0.02 && Math.abs(pin.y - 0.62) < 0.02 && pin.room === 'Corridor 104', 'the pin is saved as sheet + x / y (0..1) + room', pin);
const pins = await page.$$eval('#gcsm-ov [data-sm-pin]', n => n.map(x => ({ id: x.getAttribute('data-sm-pin'), bg: getComputedStyle(x).backgroundColor })));
ok(pins.length === 2 && pins.some(p => p.bg === 'rgb(217, 119, 6)') && pins.some(p => p.bg === 'rgb(100, 116, 139)'), 'both pins on A101 show, in their status colors (Under review amber, Open gray)', pins);
await shot(page, 'desktop_2_plan_pins.png');
await page.click('#gcsm-ov [data-sm-pin="' + B.id + '"]');
await page.waitForSelector('#gcsm-ov [data-sm="detailcard"]', { timeout: 5000 });
ok(/08 71 00-01/.test(await page.$eval('#gcsm-ov [data-sm="detailcard"]', n => n.textContent)), 'clicking a pin opens its submittal');
await page.click('[data-sm-tab="mine"]');
await page.waitForSelector('#gcsm-ov .gcsm-grp', { timeout: 6000 });
const mineTxt = await page.$eval('#gcsm-ov [data-sm="body"]', n => n.innerText);
ok(/Overdue \(2\)/.test(mineTxt) && /08 71 00-01/.test(mineTxt) && !/Clinic/.test(mineTxt), '⏰ My list: overdue + ball in court, my jobs only', mineTxt.slice(0, 300));
await shot(page, 'desktop_3_my_list.png');
await page.click('[data-sm-a="close"]');
ok(!(await page.$('#gcsm-ov')), '✕ Close');
await page.evaluate(() => { location.hash = '#submittals'; });
await page.waitForSelector('#gcsm-ov .gcsm-grp', { timeout: 6000 }).catch(() => {});
ok(!!(await page.$('#gcsm-ov .gcsm-grp')), 'crm…/#submittals opens the PM list');
await page.context().close();
// phone
const ph = await crmPage({ width: 390, height: 844 }, true);
await ph.waitForSelector('[data-gcsm-open="P1"]', { timeout: 8000 });
await ph.click('[data-gcsm-open="P1"]');
await ph.waitForSelector('#gcsm-ov .gcsm-row', { timeout: 8000 });
const wide = await ph.evaluate(() => document.querySelector('#gcsm-ov .gcsm-box').scrollWidth <= window.innerWidth + 1);
ok(wide, 'phone: no sideways scroll');
await shot(ph, 'phone_1_log.png');
await ph.click('#gcsm-ov [data-sm-sel="' + P.id + '"]');
await ph.waitForSelector('#gcsm-ov [data-sm="detailcard"]');
await ph.$eval('#gcsm-ov [data-sm="detailcard"]', n => n.scrollIntoView());
await shot(ph, 'phone_2_detail.png');
await ph.click('[data-sm-tab="pins"]'); await ph.waitForSelector('[data-sm-f="sheet"] option[value="doc:D1"]', { timeout: 8000, state: 'attached' }); await ph.selectOption('[data-sm-f="sheet"]', 'doc:D1');
await ph.waitForSelector('#gcsm-ov [data-sm-pin]', { timeout: 15000 }).catch(() => {});
await shot(ph, 'phone_3_pins.png');
await ph.context().close();
ok(!dialogs.length, 'no browser dialogs', dialogs);

// ── C · the sub portal ──
console.log('C · the sub portal');
const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const sp1 = await sctx.newPage();
sp1.on('pageerror', e => errors.push('subportal: ' + String(e && e.message || e))); sp1.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
await sctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'tok-suba', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'office@sample-drywall.example.test', uid: 'SUBA', role: 'sub', roleKnown: true, validatedAt: Date.now() })); } catch (e) {} });
await sctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await sctx.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'SUBA', email: 'office@sample-drywall.example.test' }) }));
const subUser = { id: 'SUBA', role: 'sub', approved: true, company: 'Sample Drywall Co', name: 'Sample Drywall Co', email: 'office@sample-drywall.example.test', crmSubId: 'V_DRY', trades: ['Drywall'], serviceAreas: ['Memphis'], phone: '', status: 'approved' };
await sctx.route('**/.netlify/functions/subportal', async route => {
  const b = JSON.parse(route.request().postData() || '{}'), a = b.action;
  let out = { ok: true };
  if (a === 'me') out = { user: subUser, role: 'sub', owner: false };
  else if (a === 'load') { const data = {}; (b.keys || []).forEach(k => { data[k] = /^(users|jobs|bids|estimates|activity|messages|invites|links|questions|acks|mquotes)$/.test(k) ? (k === 'users' ? [subUser] : []) : null; }); out = { data }; }
  else if (a === 'my-work') out = { linked: true, crm: { name: 'Sample Drywall Co' }, totals: { waitingApproval: 0, approvedUnpaid: 0, paidThisYear: 0, paidAllTime: 0 }, invoices: [], jobs: [], scopes: [], agreements: [], compliance: {}, tax: { paidByYear: {}, threshold: 600 } };
  else if (a === 'upload') out = { path: 'u/SUBA/' + 'a1b2c3d4e5f60718' + '-' + String(b.name).replace(/[^A-Za-z0-9.\-]/g, '_'), url: BASE + '/__upload' };
  else if (a === 'submittals') { const res = await L.subAct(Dp, SUBA, b); const code = res.code || 200; delete res.code; return route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(res) }); }
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
});
await sp1.goto(BASE + '/subportal/');
await sp1.waitForTimeout(2500);
const nav = await sp1.$('text=/My Work/i');
if (nav) await nav.click();
await sp1.waitForSelector('[data-sub-submittals]', { timeout: 10000 }).catch(() => {});
const subTxt = await sp1.$eval('[data-sub-submittals]', n => n.innerText).catch(() => '');
ok(/09 29 00-02/.test(subTxt) && /09 21 16-01/.test(subTxt) && !/08 71 00|09 91 23|Painting|Sample Paint/i.test(subTxt), 'the sub portal lists only this sub\'s submittals', subTxt.slice(0, 400));
await shot(sp1, 'subportal_1_my_submittals.png');
const card = await sp1.$('[data-sub-submittal="' + A2.id + '"]');
if (card) {
  await (await card.$('[data-sub-sm-open]')).click();
  const tmp = path.join(ROOT, 'tools/tests/.tmp_shop.pdf'); fs.writeFileSync(tmp, PDFBYTES);
  await (await card.$('[data-sub-sm-files]')).setInputFiles(tmp);
  await (await card.$('[data-sub-sm-send]')).click();
  await sp1.waitForFunction(id => /Submitted/.test((document.querySelector('[data-sub-submittal="' + id + '"]') || {}).textContent || ''), A2.id, { timeout: 8000 }).catch(() => {});
  fs.unlinkSync(tmp);
}
const a2 = KV['gc_submittals__P1'].items.find(x => x.id === A2.id);
ok(a2.status === 'submitted' && a2.files.some(f => f.src === 'sub' && /^u\/SUBA\//.test(f.path)), '⬆ Upload & submit: the file is on the submittal, status Submitted', a2.files);
await shot(sp1, 'subportal_2_submitted.png');
await sctx.close();
const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await pctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'tok-suba', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'office@sample-drywall.example.test', uid: 'SUBA', role: 'sub', roleKnown: true, validatedAt: Date.now() })); } catch (e) {} });
await pctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await pctx.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await pctx.route('**/.netlify/functions/subportal', async route => {
  const b = JSON.parse(route.request().postData() || '{}'), a = b.action; let out = { ok: true };
  if (a === 'me') out = { user: subUser, role: 'sub', owner: false };
  else if (a === 'load') { const data = {}; (b.keys || []).forEach(k => { data[k] = k === 'users' ? [subUser] : /^(jobs|bids|estimates|activity|messages|invites|links|questions|acks|mquotes)$/.test(k) ? [] : null; }); out = { data }; }
  else if (a === 'my-work') out = { linked: true, crm: { name: 'Sample Drywall Co' }, totals: { waitingApproval: 0, approvedUnpaid: 0, paidThisYear: 0, paidAllTime: 0 }, invoices: [], jobs: [], scopes: [], agreements: [], compliance: {}, tax: { paidByYear: {}, threshold: 600 } };
  else if (a === 'submittals') { const res = await L.subAct(Dp, SUBA, b); delete res.code; out = res; }
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
});
const sp2 = await pctx.newPage(); sp2.on('pageerror', e => errors.push('subportal phone: ' + String(e && e.message || e)));
await sp2.goto(BASE + '/subportal/'); await sp2.waitForTimeout(2500);
const menu = await sp2.$('text=/My Work/i'); if (menu && await menu.isVisible()) await menu.click(); else { const burger = await sp2.$('button[aria-label*="enu" i]'); if (burger) { await burger.click(); const m2 = await sp2.$('text=/My Work/i'); if (m2) await m2.click(); } }
await sp2.waitForSelector('[data-sub-submittals]', { timeout: 10000 }).catch(() => {});
if (await sp2.$('[data-sub-submittals]')) await sp2.$eval('[data-sub-submittals]', n => n.scrollIntoView());
await shot(sp2, 'subportal_phone_my_submittals.png');
ok(!!(await sp2.$('[data-sub-submittals]')), 'phone: 📑 My submittals shows on My Work');
await pctx.close();
await browser.close(); srv.close();
ok(!errors.length, 'no page errors', errors);
ok(!dialogs.length, 'no dialogs at all', dialogs);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
