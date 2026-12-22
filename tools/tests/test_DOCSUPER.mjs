// test_DOCSUPER.mjs <build-dir> — patch DOCSUPER (owner 12/11: "archive the old documents and always use the most recent or signed
// documents if i add documents that are the same again, signed is very important always have on their portal the documents they already
// signed and show documents needing signature …" + "certified payroll stuff can be shown to customers, other payroll shouldn't, and other
// money-paying-to-subs documents, no sub scopes with prices etc allowed in portals").
//   A  node: docsuper-core.js — the owner's example names (SUPERSEDED / NEW / REVISED / early draft / "01 " / dates / the job's words)
//      group as versions; a signed copy wins, SUPERSEDED never wins over a clean name, else the newest; the money classes; docver-core
//      hides an archived unsigned paper and never a signed one.
//   B  node: the REAL portal.js (custportal_world, offline) — an archived version is off the customer's list, the signed paper stays with
//      "✅ Signed" beside the newer one ("✍️ Needs your signature"); sub money paperwork and payroll never show even when ticked;
//      certified payroll and our own G702/G703 pay app do.
//   C  the CRM (harness_N, index.html): the 📦 Import files dialog — the "🔁 Same document" groups ("4 versions of “Key Dates Schedule”
//      → keeping …"), chips under each file, the footer count, "Keep:" per group; certified payroll ON + "Certified payroll — OK for the
//      customer's portal" (a "not for any portal" folder still wins), sub money locked off, other payroll off; Import → older versions
//      archived (the drop's and the job's own), the signed one kept, nothing deleted, nothing sent; the job's Files & Docs "🗄 Show
//      archived" → ↩ Restore; a PM sees it, a field user without the role does not; no pop-ups, no page errors.
//   D  the portal page (phone): "✍️ Needs your signature" and "✅ Already signed" sections; the archived paper is not listed.
// Screenshots (deviceScaleFactor 2) → GC_SHOTS (default the scratchpad's docsuper folder).
// Usage: node tools/tests/test_DOCSUPER.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/docsuper') /* was an old session folder */;
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

const EX = {
  kdSup: 'SUPERSEDED Dec 10 - 03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026.pdf',
  kdDraft: '10 Key Dates Schedule - Dec 1 2026 early draft.pdf',
  kdNew: '03 Key Dates Schedule - Supers and Subs - Dec 10 2026.pdf',
  f10Sup: 'SUPERSEDED Dec 10 - 01 NEW - Owner Form 10 REVISED - No Children Present Lead Work - Dec 1 2026.pdf',
  f10Sup2: 'SUPERSEDED - Form 10 Phillips - Dec 4 2026.pdf',
  f10Signed: '01 Owner Form 10 - No Children Present Lead Work - Dec 10 2026 - signed.pdf',
  pkg: '01 CDI Contract Package - Phillips - Nov 24 2026.pdf',
  pkgSigned: 'CDI Contract Package - Phillips - signed.pdf'
};

/* ══ A. the rules ══ */
console.log('A. docsuper-core.js');
const DS = require(path.join(build, 'docsuper-core.js'));
const DV = require(path.join(build, 'docver-core.js'));
{
  const jw = DS.jobWords({ client: 'Phillips', name: 'GrayCo_CDI_1046_Phillips', po: '1046' });
  const w = n => DS.words(n, jw).join(' ');
  ok(w(EX.kdSup) === 'key dates schedule supers subs' && w(EX.kdDraft) === 'key dates schedule' && w(EX.kdNew) === 'key dates schedule supers subs', 'Key Dates names: SUPERSEDED + its date, "03 NEW -", "10 ", the dates, "early draft" come off', [w(EX.kdSup), w(EX.kdDraft), w(EX.kdNew)]);
  ok(w(EX.f10Sup) === 'owner form 10 no children present lead work' && w(EX.f10Sup2) === 'form 10' && w(EX.pkg) === 'contract package', 'Form 10 / Contract Package: REVISED, the job\'s words (Phillips, CDI) come off; "Form 10" keeps its number', [w(EX.f10Sup), w(EX.f10Sup2), w(EX.pkg)]);
  ok(DS.sameDoc(DS.words(EX.kdDraft, jw), DS.words(EX.kdSup, jw)) && DS.sameDoc(DS.words(EX.f10Sup2, jw), DS.words(EX.f10Sup, jw)) && !DS.sameDoc(['lien', 'waiver'], ['lien', 'waiver', 'final', 'roof']) && !DS.sameDoc(['form', '10'], ['form', '11']),
    'the same document: "Key Dates Schedule" ⊂ "… Supers and Subs", "Form 10" ⊂ "Owner Form 10 …"; two loose words or another number do not match');
  ok(DS.nameDate(EX.kdSup) === '2026-12-01' && DS.nameDate(EX.f10Sup2) === '2026-12-04' && DS.nameDate(EX.kdNew) === '2026-12-10' && DS.nameDate('Plan 12-03-2026 (1).pdf') === '2026-12-03', 'the paper\'s own date — not the SUPERSEDED date');
  ok(DS.supInfo(EX.kdSup).sup && DS.supInfo(EX.f10Sup2).sup && !DS.supInfo(EX.kdNew).sup && DS.supInfo('x.pdf', 'Job/Superseded/x.pdf').sup, 'SUPERSEDED in the name (or the folder) is seen');
  ok(DS.signedName(EX.f10Signed) && DS.signedName('Contract - Fully Executed.pdf') && !DS.signedName('Contract - to be signed.pdf') && !DS.signedName('Unsigned contract.pdf'), 'signed / executed in the name; "to be signed" / "unsigned" are not');
  ok(DS.label(EX.f10Sup2, '', jw) === 'Form 10' && DS.label(EX.pkg, '', jw) === 'CDI Contract Package', 'the shown name of a group', [DS.label(EX.f10Sup2, '', jw), DS.label(EX.pkg, '', jw)]);
  const items = [EX.kdSup, EX.kdDraft, EX.kdNew, EX.f10Sup, EX.f10Sup2, EX.pkg].map((n, i) => ({ id: 'r' + i, pid: 'P', name: n, order: i + 1 }));
  items.push({ id: 'e1', pid: 'P', name: EX.pkgSigned, existing: true, signed: true, mtime: '2026-11-25T10:00:00Z' });
  const G = DS.plan(items, { jobWords: { P: jw } });
  const kd = G.find(g => /Key Dates/.test(g.label)), f10 = G.find(g => g.label === 'Form 10'), pk = G.find(g => /Contract Package/.test(g.label));
  ok(G.length === 3 && kd && kd.n === 3 && kd.winName === EX.kdNew, '3 versions of "Key Dates Schedule" → keeping the newest (Dec 10)', G.map(g => DS.say(g)));
  ok(/^3 versions of “Key Dates Schedule” → keeping “03 Key Dates Schedule - Supers and Subs - Dec 10 2026\.pdf” \(newest: Dec 10, 2026\) · 2 archived$/.test(DS.say(kd)), 'the words: "3 versions of “Key Dates Schedule” → keeping … (newest: Dec 10, 2026) · 2 archived"', DS.say(kd));
  ok(f10 && f10.n === 2 && f10.winName === EX.f10Sup2 && /every version says SUPERSEDED/.test(DS.say(f10)), 'every version says SUPERSEDED → the newest of them is kept, and it says so', f10 && DS.say(f10));
  ok(pk && pk.win === 'e1' && pk.members.find(m => m.id === 'r5').status === 'archive', 'the signed copy already on the job wins over the newer unsigned "01 CDI Contract Package - Nov 24"', pk);
  const G2 = DS.plan([{ id: 'a', pid: 'P', name: EX.f10Sup, order: 1 }, { id: 'b', pid: 'P', name: '01 Owner Form 10 - No Children Present Lead Work - Nov 1 2026.pdf', order: 2 }], { jobWords: { P: jw } });
  ok(G2[0].win === 'b', 'a SUPERSEDED name never wins over a clean one, even with a newer date', G2[0]);
  const G3 = DS.plan([{ id: 's', pid: 'P', name: EX.f10Signed, order: 1 }, { id: 'n', pid: 'P', name: '01 Owner Form 10 - No Children Present Lead Work - Dec 20 2026.pdf', order: 2 }, { id: 'o', pid: 'P', name: '01 Owner Form 10 - No Children Present Lead Work - Dec 2 2026.pdf', order: 3 }], { jobWords: { P: jw } });
  const st3 = Object.fromEntries(G3[0].members.map(m => [m.id, m.status]));
  ok(G3[0].win === 's' && st3.n === 'beside' && st3.o === 'archive', 'signed wins; a NEWER unsigned version stays beside it (to be signed); an older unsigned one is archived', st3);
  const G4 = DS.plan([{ id: 'x', pid: 'P', name: 'Plan.pdf', mtime: Date.parse('2026-12-01'), order: 2 }, { id: 'y', pid: 'P', name: 'Plan (1).pdf', mtime: Date.parse('2026-12-05'), order: 1 }, { id: 'z', pid: 'Q', name: 'Plan.pdf', order: 3 }]);
  ok(G4.length === 1 && G4[0].win === 'y' && G4[0].n === 2, 'no date in the name → the file\'s modified date; another job never joins', G4);
  const G5 = DS.plan([{ id: 'x', pid: 'P', name: 'Plan copy.pdf', order: 1 }, { id: 'y', pid: 'P', name: 'Plan.pdf', order: 2 }]);
  ok(G5[0].win === 'y', '…then the import order (the later one)');
  const sig = G[0].sig, Gp = DS.plan(items, { jobWords: { P: jw }, pick: { [kd.sig]: 'r1' } }), kdp = Gp.find(g => g.sig === kd.sig);
  ok(kdp.win === 'r1' && kdp.chosen && /picked by you/.test(DS.say(kdp)), 'a person\'s pick per group wins ("picked by you")', DS.say(kdp));
  const Ga = DS.plan(items, { jobWords: { P: jw }, pick: { [kd.sig]: '__all' } }).find(g => g.sig === kd.sig);
  ok(Ga.members.every(m => m.status === 'keep') && /keeping all/.test(DS.say(Ga)), '"Keep all — they are not versions"', DS.say(Ga));
  const Gl = DS.plan([{ id: 'l', pid: 'P', name: 'SUPERSEDED - Site logistics plan - Dec 2 2026.pdf', order: 1 }]);
  ok(Gl.length === 1 && Gl[0].lone && Gl[0].members[0].status === 'archive' && /says SUPERSEDED and nothing newer/.test(DS.say(Gl[0])), 'a lone SUPERSEDED file with nothing newer → archived (a person can keep it)', Gl);
  ok(DS.plan([{ id: 'e', pid: 'P', name: 'A.pdf', existing: true }, { id: 'f', pid: 'P', name: 'A (1).pdf', existing: true }]).length === 0, 'the job\'s own files alone are never touched (only a new drop starts a group)');
  ok(DS.plan([{ id: 'p', pid: 'P', name: 'roof 1.jpg' }, { id: 'q', pid: 'P', name: 'roof 1 (1).jpg' }]).length === 0, 'photos are not versions');
  /* the money papers */
  const mc = n => DS.moneyClass(n, '', '');
  ok(mc('Certified Payroll Packet - Week Ending Dec 5 2026.pdf') === 'certpay' && mc('WH-347 week 3.pdf') === 'certpay' && mc('Davis-Bacon wage forms.pdf') === 'certpay' && mc('Prevailing wage payroll report.pdf') === 'certpay' && mc('Statement of Compliance - week 2.pdf') === 'certpay',
    'certified payroll: certified payroll, WH-347, Davis-Bacon, prevailing wage payroll, statement of compliance');
  ok(['Payroll register Dec 2026.pdf', 'Paystub - J Doe.pdf', 'W-2 2025 Smith.pdf', 'W-4 new hire.pdf', 'Form 941 Q3.pdf', 'I-9 Doe.pdf', 'Timesheets with pay rates week 49.pdf'].every(n => mc(n) === 'payroll'), 'other payroll / tax: register, paystub, W-2, W-4, 941, I-9, timesheets with pay rates');
  ok(['Sub invoice - Ridge Drywall.pdf', 'Ridge Drywall sub pay app 3.pdf', 'Sub lien waiver - paid $4,200.pdf', 'Sub PO 1182 - Framing.pdf', 'Subcontract - Ridge Drywall.pdf', 'Sub scope with prices - Paint.pdf', 'Sub quote - Electric.pdf', 'Subcontractor bid - HVAC.pdf'].every(n => mc(n) === 'submoney'),
    'paying subs: sub invoice, sub pay app, sub lien waiver with amounts, sub PO, subcontract, sub scope with prices, sub quote, sub bid');
  ok(mc('Pay App 2 - G703 Schedule of Values.pdf') === '' && mc('G702 Application for Payment - Owner.pdf') === '' && mc('Key Dates Schedule - Supers and Subs.pdf') === '' && DS.moneyClass('Invoice 22.pdf', '', 'Sub Docs') === 'submoney',
    'our own G702 / G703 to the owner and a schedule naming subs are not sub money; an invoice in "Sub Docs" is');
  ok(DS.custNever({ name: 'Sub invoice - Ridge.pdf', portalShare: true }) === 'submoney' && DS.custNever({ name: 'Payroll register.pdf' }) === 'payroll' && !DS.custNever({ name: 'Certified Payroll WH-347.pdf' }) && DS.custNever({ name: 'x.pdf', subMoney: true }) === 'submoney', 'custNever (the portal server)');
  /* docver-core: archived → hidden; signed → never */
  const res = DV.resolve([{ id: 'a', name: EX.kdSup, docArchived: true, supersededBy: 'b', supersededByName: EX.kdNew, archivedAt: '2026-12-11T15:00:00Z' }, { id: 'b', name: EX.kdNew }, { id: 'c', name: EX.f10Signed, docArchived: true }, { id: 'd', name: 'Contract.pdf', docArchived: true, customerSignedAt: '2026-12-01' }]);
  ok(DV.hidden(res, 'a') && !DV.hidden(res, 'b') && !DV.hidden(res, 'c') && !DV.hidden(res, 'd'), 'docver-core: an archived unsigned version is off every portal; a signed one (name or e-sign record) never', ['a', 'b', 'c', 'd'].map(x => DV.hidden(res, x)));
  ok(DV.chainLine(res.of('a')) === '🗄 Superseded by ' + EX.kdNew + ' · Dec 11, 2026 · off the portal', 'the staff line: "🗄 Superseded by <name> · <date>"', DV.chainLine(res.of('a')));
  const rb = DS.restore(DS.archive({ id: 'q', name: 'Q.pdf', portalShare: true }, { to: 'z', toName: 'Z.pdf', at: '2026-12-11T00:00:00Z', by: 'Nick' }), { at: '2026-12-12T00:00:00Z', by: 'Nick' });
  ok(rb.docArchived === false && !DS.isArchived(rb) && DS.archLine(rb) === '' && rb.portalShare === true && rb.restoredBy === 'Nick', 'restore: a current paper again, its portal choice as it was');
}

/* ══ B. the real portal.js ══ */
console.log('B. portal.js: the customer\'s list');
const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const PS = Wd.S;
Wd.seedSample({ photos: 5, crmDocs: false }); Wd.resetCaches();
const R = n => Wd.storeFile(Wd.pdfOf(n.replace(/\.pdf$/, ''), [n]), 'pdf', 'application/pdf');
const PD = (id, name, day, extra) => Object.assign({ id, pid: PS.pid, name, ref: R(name + id), type: 'application/pdf', size: 3000, uploadedAt: '2026-12-' + day + 'T15:00:00Z', portalShare: true, portalLive: true, portalLiveAt: '2026-12-' + day + 'T15:00:00Z', source: 'zip-import' }, extra || {});
const BDOCS = [
  PD('ds1', EX.pkgSigned, '01', { signed: true, bsSigned: 'signed', bsKind: 'contract' }),
  PD('ds2', 'CDI Contract Package - Phillips - Dec 10 2026 rev 2.pdf', '10', { bsSign: true, bsSigned: '' }),
  PD('ds3', '01 Owner Form 10 - No Children Present Lead Work - Dec 10 2026.pdf', '10'),
  PD('ds4', EX.f10Sup, '10', { docArchived: true, supersededBy: 'ds3', supersededByName: 'Owner Form 10', archivedAt: '2026-12-11T15:00:00Z' }),
  PD('ds5', 'Sub invoice - Ridgeline Framing - paid.pdf', '10'),
  PD('ds6', 'Payroll register Dec 2026.pdf', '10'),
  PD('ds7', 'Certified Payroll Packet - Week Ending Dec 5 2026.pdf', '10', { certPayroll: true }),
  PD('ds8', 'Pay App 2 - G703 Schedule of Values.pdf', '10'),
  PD('ds9', 'Sub scope with prices - Paint.pdf', '10', { cat: 'Sub Docs' })
];
Wd.put('projectDocs', (Wd.get('projectDocs') || []).concat(BDOCS)); Wd.resetCaches();
{
  const C = require(path.join(Wd.FNDIR, 'portal.js'))._core;
  ok(!C.docShown(BDOCS[4], PS.pid, {}) && !C.docShown(BDOCS[5], PS.pid, {}) && !C.docShown(BDOCS[8], PS.pid, {}) && C.docShown(BDOCS[6], PS.pid, {}) && C.docShown(BDOCS[7], PS.pid, {}),
    'docShown: a ticked sub invoice / payroll register / sub scope with prices → never; certified payroll and our G703 pay app → shown');
  ok(!C.insDocShown(BDOCS[4], PS.pid, {}) && !C.insDocShown(Object.assign({}, BDOCS[4], { name: 'Sub lien waiver - paid $4,200.pdf' }), PS.pid, {}), '…the insurance list too');
  const v = (await Wd.handlerCall('portal', { action: 'view' }, { 'x-portal-token': PS.link })).data;
  const L = (v.docs || []), T = L.map(d => d.title + ' [' + (d.sign ? d.sign.state : '') + ']');
  const has = re => L.find(d => re.test(d.title + ' ' + (d.file || '')));
  ok(!has(/SUPERSEDED/) && !!has(/Owner Form 10/), 'the archived "SUPERSEDED … Owner Form 10 REVISED" is off the customer\'s list; the kept one is on it', T);
  const sg = has(/Contract Package - Phillips - signed/), nw = has(/rev 2/);
  ok(sg && sg.sign && sg.sign.state === 'signed', 'the signed contract package stays — "✅ Signed"', sg);
  ok(nw && nw.sign && nw.sign.state === 'needs' && nw.sign.later === true, 'the newer version beside it — "✍️ Needs your signature" (their PM sends it; no request made here)', nw);
  ok(!has(/Sub invoice|Payroll register|Sub scope/), 'sub money paperwork and payroll never reach the portal even though the box is ticked', T);
  ok(!has(/Certified Payroll/) && !!has(/G703/), 'our own G703 pay app is shown; certified payroll is a sub\'s paper → only after ✅ Approvals (owner 12/16, SUBSIGN)', T);
  const st = (await Wd.handlerCall('portal', { action: 'portal-docs', projectId: PS.pid }, { authorization: 'Bearer good-pm' })).data;
  ok(st.ok && !st.docs.some(d => /SUPERSEDED|Sub invoice|Payroll register/.test(d.title + (d.file || ''))), 'the CRM\'s "📄 Portal documents" list matches (staff see what the customer sees)', st.error);
}

/* ══ C. the CRM ══ */
console.log('C. the CRM: 📦 Import files');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || (process.cwd() + '/vendor/jszip-3.10.1.min.js') /* the repo's vendored copy (was an old session folder) */;
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
/* screenshots at deviceScaleFactor 2: every new browser context of this run */
{
  const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
  const { chromium } = require(path.join(NM, 'playwright'));
  const b0 = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const proto = Object.getPrototypeOf(b0); await b0.close();
  if (!proto.__dsf2) { const orig = proto.newContext; proto.newContext = function(o){ return orig.call(this, Object.assign({ deviceScaleFactor: 2 }, o || {})); }; proto.__dsf2 = true; }
}
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'GrayCo_CDI_1046_Phillips', client: 'Phillips', address: '1046 Demo Rd, Memphis, TN', po: 'C1046', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'P2', name: 'Roof - Sample', client: 'Sample Homeowner B', address: '202 Demo Ave, Memphis, TN', po: 'K791', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }]);
const REFX = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const OLD = [
  { id: 'old1', pid: 'P1', name: EX.pkgSigned, cat: 'Contracts', ref: REFX('a'), hash: 'a'.repeat(64), size: 2100, signed: true, bsSigned: 'signed', uploadedAt: '2026-11-25T15:00:00Z', uploaded: '2026-11-25', portalShare: true, portalLive: true, portalLiveAt: '2026-11-25T15:00:00Z' },
  { id: 'old2', pid: 'P1', name: 'Key Dates Schedule - Nov 20 2026.pdf', cat: 'Other', ref: REFX('b'), hash: 'b'.repeat(64), size: 2200, uploadedAt: '2026-11-20T15:00:00Z', uploaded: '2026-11-20', portalShare: true, portalLive: true, portalLiveAt: '2026-11-20T15:00:00Z' },
  { id: 'old3', pid: 'P1', name: 'Site photo.jpg', cat: 'Other', ref: REFX('c'), size: 900, uploadedAt: '2026-11-20T15:00:00Z' }];
H.cset('projectDocs', OLD); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_sign_requests', []);
function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const F = 'GrayCo_CDI_1046_Phillips/';
const z = new JSZip(), dt = s => ({ date: new Date(s) });
z.file(F + EX.kdSup, pdf('Key dates superseded'), dt('2026-12-01T12:00:00Z'));
z.file(F + EX.kdDraft, pdf('Key dates early draft'), dt('2026-11-30T12:00:00Z'));
z.file(F + EX.kdNew, pdf('Key dates Dec 10'), dt('2026-12-10T12:00:00Z'));
z.file(F + EX.f10Sup, pdf('Owner form 10 revised'), dt('2026-12-01T12:00:00Z'));
z.file(F + EX.f10Sup2, pdf('Form 10 Phillips'), dt('2026-12-04T12:00:00Z'));
z.file(F + EX.f10Signed, pdf('Owner form 10 signed'), dt('2026-12-10T12:00:00Z'));
z.file(F + EX.pkg, pdf('CDI contract package'), dt('2026-11-24T12:00:00Z'));
z.file(F + 'Certified Payroll Packet - Week Ending Dec 5 2026.pdf', pdf('WH-347 certified payroll'), dt('2026-12-06T12:00:00Z'));
z.file(F + 'Sub invoice - Ridge Drywall - paid.pdf', pdf('Invoice 2231 drywall labor 4,200.00'), dt('2026-12-06T12:00:00Z'));
z.file(F + 'Payroll register Dec 2026.pdf', pdf('Payroll register'), dt('2026-12-06T12:00:00Z'));
z.file(F + 'Not for any portal/Certified Payroll WH-347 week 2.pdf', pdf('WH-347 week 2'), dt('2026-12-06T12:00:00Z'));
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await c.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcZipImport && !!window.GCDocSuper, null, 45000);
  await H.sleep(1500);
  return c;
}
const docs = c => c.ev(async () => (await window.idbGet('projectDocs')) || []);
try {
  const a = await computer(NICK, 'nick');
  await a.ev(() => window._gcZipImport.open());
  await H.waitFor(a, () => !!document.querySelector('#gczi-ov [data-zi-in="files"]'), null, 8000);
  await a.ev(() => { const s = document.querySelector('#gczi-ov [data-zi="mode"]'); s.value = 'P1'; s.dispatchEvent(new Event('change')); });
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'Phillips job files.zip', mimeType: 'application/zip', buffer: ZIPBUF });
  await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length === 11 && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent && document.querySelector('#gczi-ov [data-ds="groups"]') ? 1 : 0; }, null, 30000);
  const G = await a.ev(() => window._gcZipImport.ds().map(g => ({ sig: g.sig, label: g.label, n: g.n, win: g.win, winName: g.winName, members: g.members.map(m => ({ id: m.id, name: m.name, st: m.status })) })));
  const kd = G.find(g => /Key Dates/.test(g.label)), f10 = G.find(g => /Form 10/.test(g.label)), pk = G.find(g => /Contract Package/.test(g.label));
  ok(kd && kd.n === 4 && kd.winName === EX.kdNew && kd.members.filter(m => m.st === 'archive').length === 3 && kd.members.some(m => m.id === 'd:old2' && m.st === 'archive'),
    'Key Dates: 3 files of the drop + the one already on the job → keeping "03 … Dec 10 2026"; the other 3 archived (the job\'s own Nov 20 copy too)', kd);
  ok(f10 && f10.n === 3 && f10.winName === EX.f10Signed && f10.members.filter(m => m.st === 'archive').length === 2, 'Form 10: the signed one is kept; both SUPERSEDED ones archived', f10);
  ok(pk && pk.win === 'd:old1' && pk.members.find(m => m.name === EX.pkg).st === 'archive', 'Contract Package: the signed copy already on the job stays; the new unsigned "01 … Nov 24" is archived', pk);
  ok(!G.some(g => g.members.some(m => /Payroll|Sub invoice|photo/i.test(m.name))), 'unrelated papers (payroll, sub invoice) and photos are in no group', G.map(g => g.label));
  const ui = await a.ev(() => { const b = document.querySelector('#gczi-ov [data-ds="groups"]'); return { txt: b.innerText, foot: (document.querySelector('#gczi-ov [data-bs="preview"]') || {}).textContent || '', chips: [...document.querySelectorAll('#gczi-ov [data-zi-row] [data-ds-st]')].map(x => x.closest('[data-zi-row]').querySelector('.fn').firstChild.textContent + ' → ' + x.textContent) }; });
  ok(/4 versions of “Key Dates Schedule” → keeping “03 Key Dates Schedule - Supers and Subs - Dec 10 2026\.pdf” \(newest: Dec 10, 2026\) · 3 archived/.test(ui.txt), 'the dialog: "4 versions of “Key Dates Schedule” → keeping “03 Key Dates Schedule - Supers and Subs - Dec 10 2026.pdf” (newest: Dec 10, 2026) · 3 archived"', ui.txt.slice(0, 600));
  ok(/already on the job/.test(ui.txt) && /✅ signed/.test(ui.txt) && /SUPERSEDED in the name/.test(ui.txt), 'each version shows: already on the job / ✅ signed / SUPERSEDED in the name');
  ok(ui.chips.some(t => t.startsWith(EX.kdDraft) && /older version — archived, superseded by “03 Key Dates/.test(t)) && ui.chips.some(t => t.startsWith(EX.kdNew) && /the version kept/.test(t)), 'under each file: "🗄 older version — archived, superseded by …" / "✓ the version kept"', ui.chips);
  ok(/🗄 6 older versions archived \(kept on the job, off the portal\)/.test(ui.foot) && /11 files → 1 job/.test(ui.foot), 'the footer: "… · 🗄 6 older versions archived (kept on the job, off the portal)"', ui.foot);
  /* the money rows */
  const S0 = await a.ev(() => window._gcZipImport.state());
  const row = n => S0.rows.find(r => r.name === n) || {};
  const rowUi = n => a.ev(n => { const r = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => x.querySelector('.fn').firstChild.textContent === n); if (!r) return null; const cb = r.querySelector('[data-zi-portal]'); return { on: cb.checked, dis: cb.disabled, txt: r.querySelector('label.pt').innerText, cat: r.querySelector('[data-zi-cat]').value }; }, n);
  const cp = await rowUi('Certified Payroll Packet - Week Ending Dec 5 2026.pdf');
  ok(cp && cp.on && !cp.dis && /Certified payroll — OK for the customer’s portal/.test(cp.txt) && cp.cat === 'Certified Payroll', 'certified payroll: the box ON, "Certified payroll — OK for the customer’s portal", category Certified Payroll', cp);
  const cpn = await rowUi('Certified Payroll WH-347 week 2.pdf');
  ok(cpn && !cpn.on && cpn.dis && /not for any portal/.test(cpn.txt), 'certified payroll in a "Not for any portal" folder: the folder still wins (off, locked)', cpn);
  const sb = await rowUi('Sub invoice - Ridge Drywall - paid.pdf');
  ok(sb && !sb.on && sb.dis && /Sub money paperwork — never shown to customers/.test(sb.txt), 'a sub invoice: off and locked, "Sub money paperwork — never shown to customers"', sb);
  const pr = await rowUi('Payroll register Dec 2026.pdf');
  ok(pr && !pr.on && /payroll \/ tax paperwork — never shown to customers/.test(pr.txt), 'other payroll stays off: "Off: looks like payroll / tax paperwork — never shown to customers"', pr);
  /* a person's pick, then back to automatic */
  await a.ev(sig => { const s = document.querySelector('#gczi-ov [data-ds-pick="' + sig + '"]'); s.value = '__all'; s.dispatchEvent(new Event('change')); }, kd.sig);
  const all = await a.ev(sig => window._gcZipImport.ds().find(g => g.sig === sig).members.map(m => m.status), kd.sig);
  ok(all.every(x => x === 'keep'), '"Keep all — they are not versions" → nothing of that group is archived', all);
  await a.ev(sig => { const s = document.querySelector('#gczi-ov [data-ds-pick="' + sig + '"]'); s.value = ''; s.dispatchEvent(new Event('change')); }, kd.sig);
  await a.page().evaluate(() => document.querySelector('#gczi-ov [data-ds="groups"]').scrollIntoView());
  await (await a.page().$('#gczi-ov .gczi')).screenshot({ path: path.join(SHOTS, '1_import_dialog_versions.png') });
  await (await a.page().$('#gczi-ov [data-ds="groups"]')).screenshot({ path: path.join(SHOTS, '1b_import_version_groups.png') });
  /* import */
  const n0 = (await docs(a)).length;
  const fn0 = a.fn.length;
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  const sum = await H.waitFor(a, () => window._gcZipImport.state().done ? document.querySelector('#gczi-ov [data-zi="list"]').innerText : null, null, 60000);
  ok(/🗄 6 older versions archived — kept in the job’s files/.test(sum || ''), 'done: "🗄 6 older versions archived — kept in the job’s files (Files & Docs → 🗄 Show archived) …"', sum);
  const D1 = await docs(a), by = n => D1.find(d => d.name === n && d.pid === 'P1');
  ok(D1.length === n0 + 11 && OLD.every(o => D1.some(d => d.id === o.id && d.deleted !== true)), 'all 11 files saved, nothing deleted (the job\'s own files are all still there)', { n0, n1: D1.length });
  const win = by(EX.kdNew);
  ok(win && !win.docArchived && [EX.kdSup, EX.kdDraft].every(n => by(n).docArchived === true && by(n).supersededBy === win.id && by(n).supersededByName === EX.kdNew && by(n).archivedBy === 'Nick Gray' && by(n).deleted !== true),
    'the drop\'s older Key Dates versions: archived, "superseded by" the kept one (its record id + name), by whom, never deleted', [EX.kdSup, EX.kdDraft].map(n => by(n)));
  const o2 = D1.find(d => d.id === 'old2');
  ok(o2.docArchived === true && o2.supersededBy === win.id && o2.portalShare === true, 'the job\'s own Nov 20 Key Dates copy: archived too (its portal choice kept for a restore; the portal rule hides it)', o2);
  ok(by(EX.f10Signed).docArchived !== true && by(EX.f10Sup).docArchived && by(EX.f10Sup2).docArchived && D1.find(d => d.id === 'old1').docArchived !== true && by(EX.pkg).docArchived === true && by(EX.pkg).supersededBy === 'old1',
    'the signed Form 10 and the signed Contract Package stay current; the others are archived pointing at them');
  const cpd = by('Certified Payroll Packet - Week Ending Dec 5 2026.pdf'), sbd = by('Sub invoice - Ridge Drywall - paid.pdf'), prd = by('Payroll register Dec 2026.pdf');
  ok(cpd.portalShare === true && cpd.certPayroll === true && cpd.cat === 'Certified Payroll' && sbd.portalShare === false && sbd.subMoney === true && sbd.portalNever === true && /Sub money paperwork/.test(sbd.portalOffWhy) && prd.portalShare === false,
    'records: certified payroll on the portal; the sub invoice off for good (subMoney, portalNever); payroll off', { cpd, sbd, prd });
  const lines = await a.ev(ids => ids.map(id => { const d = (window._crm.projectDocs || []).find(x => x.id === id); return window.GCDocSuper.archLine(d); }), ['old2']);
  ok(/^🗄 Superseded by 03 Key Dates Schedule - Supers and Subs - Dec 10 2026\.pdf · [A-Z][a-z]{2} \d{1,2}, 20\d\d$/.test(lines[0]), 'the line: "🗄 Superseded by <name> · <date>"', lines);
  const sent = a.fn.slice(fn0).filter(x => x.method !== 'GET' && /mail|sms|text|notify|comms|portal-sign|resend|push/i.test(x.name)).map(x => x.name + ' ' + x.method + ' ' + JSON.stringify(x.body).slice(0, 200) + ' ' + JSON.stringify(x.query).slice(0, 100));
  ok(!sent.length, 'nothing is sent to anyone (no e-mail / text / push / signing request)', sent);
  const log = await a.ev(() => (window._gcZipImport.state().done, (JSON.parse(localStorage.getItem('gc_zipimp_cache') || '[]')[0] || {}).versions || []));
  ok(log.length === 3 && log.some(x => /Key Dates/.test(x.label) && x.archived.length === 3), 'the import log keeps each group (what was kept, what was archived)', log);
  await a.ev(() => document.getElementById('gczi-ov').remove());
  /* the job's Files & Docs: 🗄 Show archived → ↩ Restore */
  for (let i = 0; i < 4; i++) {
    await a.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
    if (await H.waitFor(a, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
  }
  await a.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); });
  const t0 = await H.waitFor(a, () => { const h = document.getElementById('gcds-arch'); return h ? h.innerText : null; }, null, 12000);
  ok(t0 && /▸ Show archived \(6\)/.test(t0) && /older versions — kept, off the customer’s portal/.test(t0), 'Files & Docs: "▸ Show archived (6) · 🗄 older versions — kept, off the customer’s portal"', t0);
  await a.ev(() => document.querySelector('#gcds-arch [data-dsa-toggle]').click());
  const t1 = await H.waitFor(a, () => { const h = document.getElementById('gcds-arch'); return h && h.querySelectorAll('[data-dsa-id]').length === 6 ? h.innerText : null; }, null, 6000);
  ok(t1 && /Hide archived/.test(t1) && /🗄 Superseded by 03 Key Dates Schedule - Supers and Subs - Dec 10 2026\.pdf/.test(t1) && /🗄 Superseded by CDI Contract Package - Phillips - signed\.pdf/.test(t1) && (t1.match(/↩ Restore/g) || []).length === 6, 'Show archived: each archived version with its line and ↩ Restore', t1);
  await a.page().evaluate(() => document.getElementById('gcds-arch').scrollIntoView({ block: 'center' }));
  await (await a.page().$('#gcds-arch')).screenshot({ path: path.join(SHOTS, '2_job_files_archived.png') });
  await a.page().screenshot({ path: path.join(SHOTS, '2b_job_files_page.png') });
  await a.ev(() => document.querySelector('#gcds-arch [data-dsa-restore="old2"]').click());
  const rs = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'old2'); return d && d.docArchived === false ? d : null; }, null, 8000);
  ok(rs && rs.docArchived === false && rs.restoredBy === 'Nick Gray' && rs.portalShare === true, '↩ Restore: the job\'s Nov 20 copy is a current paper again (its portal choice as before)', rs);
  const t2 = await H.waitFor(a, () => { const h = document.getElementById('gcds-arch'); return h && h.querySelectorAll('[data-dsa-id]').length === 5 ? h.innerText : null; }, null, 8000);
  ok(t2 && /Hide archived \(5\)/.test(t2), 'the list shows 5 now', t2);
  ok(!a.dialogs.length, 'no alert / confirm / prompt', a.dialogs);
  const E = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR/.test(e));
  ok(!E.length, 'no page errors', E);
  /* roles: a PM sees it; the dialog colours are light */
  const p = await computer(PM, 'pm');
  for (let i = 0; i < 4; i++) {
    await p.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
    if (await H.waitFor(p, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
  }
  await p.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); });
  const pmS = await H.waitFor(p, () => { const h = document.getElementById('gcds-arch'); return h ? h.innerText : null; }, null, 12000);
  ok(pmS && /Show archived/.test(pmS), 'a PM sees 🗄 Show archived on the job', pmS);
  const noRole = await p.ev(() => { const r = window._gcRP; const orig = r && r.role; if (r) r.role = () => 'Field Tech'; const u = (window._crm.users || []).find(x => x.name === 'Demo PM'); const ur = u && u.role; if (u) u.role = 'Field Tech'; window._gcZipImport.dsPaint(); const gone = !document.getElementById('gcds-arch'); if (r) r.role = orig; if (u) u.role = ur; window._gcZipImport.dsPaint(); return gone; });
  ok(noRole, 'a role without file importing (a field tech) does not get it');
  const navy = await a.ev(() => [...document.querySelectorAll('#gcds-arch, #gcds-arch *')].some(e => /rgb\(0, 0, 128\)|rgb\(30, 58, 95\)/.test(getComputedStyle(e).backgroundColor)));
  ok(!navy, 'no navy');
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }

/* ══ D. the portal page ══ */
console.log('D. the portal page (phone)');
{
  Wd.resetCaches();
  const srv = await Wd.startServer(), browser = await Wd.launch();
  const errs = [];
  try {
    const ctx = await Wd.context(browser, 'phone'), pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); });
    await pg.goto(srv.ORIGIN + '/#t=' + PS.link); await pg.waitForSelector('#tabs button[data-tab="docs"]', { timeout: 20000 });
    await pg.click('#tabs button[data-tab="docs"]'); await pg.waitForSelector('.doc[data-doc-n]', { timeout: 15000 });
    const d = await pg.evaluate(() => ({ need: (document.querySelector('[data-doc-sec="tosign"]') || {}).innerText || '', signed: (document.querySelector('[data-doc-sec="signed"]') || {}).innerText || '', rows: [...document.querySelectorAll('.doc[data-doc-n]')].map(x => x.innerText.replace(/\s+/g, ' ')), wide: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ok(/✍️ Needs your signature \(\d+\)/.test(d.need) && /Contract Package - Phillips - Dec 10 2026 rev 2[^\n]*your project manager will send it to you to sign/.test(d.need), '"✍️ Needs your signature" lists the newer contract package (their PM sends it — nothing sent here)', d.need);
    ok(/✅ Already signed/.test(d.signed) && /Contract Package - Phillips - signed — ✅ Signed/.test(d.signed), '"✅ Already signed" keeps the signed contract package listed, "✅ Signed <date>"', d.signed);
    ok(d.rows.some(r => /Contract Package - Phillips - signed/.test(r) && /✅ Signed/.test(r)) && d.rows.some(r => /rev 2/.test(r) && /✍️ Needs your signature/.test(r)), 'in the list: both, the signed one "✅ Signed", the newer one "✍️ Needs your signature"', d.rows);
    ok(!d.rows.some(r => /SUPERSEDED|Sub invoice|Payroll register|Sub scope/.test(r)) && d.rows.some(r => /G703/.test(r)), 'the archived version, sub money and payroll are not listed; our own pay app is', d.rows);
    ok(d.wide, 'phone: no sideways scrolling');
    await pg.evaluate(() => document.querySelector('[data-doc-sec="tosign"]').scrollIntoView());
    await pg.screenshot({ path: path.join(SHOTS, '3_portal_needs_and_signed.png') });
    await pg.screenshot({ path: path.join(SHOTS, '3b_portal_docs_full.png'), fullPage: true });
    ok(!errs.length, 'no page errors, no pop-ups', errs);
    await ctx.close();
  } finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
