// test_ENVDOCS_fn.mjs [build dir] — ENVDOCS without a browser: envcomp-core.js (who does the asbestos work, the licensed sub, the lead
// decon unit, the program administrators, the per-job Employee Protection Plan, the sign set, filling a Word program) and the Word / PDF
// files in company-docs/ (new versions added, the originals kept). Made-up data, no network, no live writes.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import zlib from 'zlib';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const C = require(path.join(BUILD, 'envcomp-core.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const day = n => C.addDays(C.today(), n);
const DIR = path.join(BUILD, 'company-docs/01667c529f454cf1');
/* a tiny zip reader (the Word files) */
function unzip(file){ const b = fs.readFileSync(file), out = {}; let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; const n = b.readUInt16LE(e + 10); let q = b.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) { const m = b.readUInt16LE(q + 10), cs = b.readUInt32LE(q + 20), nl = b.readUInt16LE(q + 28), el = b.readUInt16LE(q + 30), cl = b.readUInt16LE(q + 32), lo = b.readUInt32LE(q + 42), name = b.slice(q + 46, q + 46 + nl).toString();
    const ln = b.readUInt16LE(lo + 26), le = b.readUInt16LE(lo + 28), d = b.slice(lo + 30 + ln + le, lo + 30 + ln + le + cs); out[name] = m === 8 ? zlib.inflateRawSync(d).toString() : d.toString(); q += 46 + nl + el + cl; }
  return out; }
const docText = f => { const z = unzip(path.join(DIR, f)); return (z['word/document.xml'].match(/<w:t[^>]*>[^<]*<\/w:t>|<\/w:p>/g) || []).map(x => x === '</w:p>' ? '\n' : x.replace(/<[^>]+>/g, '')).join('').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'); };

/* ── the people, the jobs ── */
const users = [{ name: 'Demo Owner', email: 'owner@example.com', role: 'Admin', active: true, phone: '(901) 555-0101' }, { name: 'Demo Lead Admin', email: 'leadadmin@example.com', role: 'Admin', active: true, phone: '(901) 555-0102' },
  { name: 'Sam Sup', email: 'sam@example.com', role: 'Abatement Supervisor' }, { name: 'Wes Work', email: 'wes@example.com', role: 'Abatement Worker' }];
const certs = [{ id: 'c1', holderType: 'person', holder: 'leadadmin@example.com', holderName: 'Demo Lead Admin', ckind: 'lead_supervisor', name: 'Lead Abatement Supervisor', issuer: 'Demo Training', state: 'AR', issued: '2026-11-16', expires: day(360) },
  { id: 'c2', holderType: 'person', holder: 'sam@example.com', holderName: 'Sam Sup', ckind: 'lead_supervisor', name: 'Lead Abatement Supervisor', state: 'TN', expires: day(300) }];
const ctx = { rules: C.rules(), certs, users, schedule: [], medStatus: {}, today: C.today(), company: p => p.companyId || 'construction' };
const asb = { id: 'J1', name: 'Demo Asbestos Job', type: 'Asbestos abatement', companyId: 'environmental', address: '1 Demo St, Memphis, TN 38103', status: 'active', pct: 10, startDate: day(-2), abatementSupervisor: 'Sam Sup', crew: ['Wes Work'], pm: 'Pat PM' };
const lead = { id: 'J2', name: 'Demo Lead Abatement', type: 'Lead abatement', companyId: 'environmental', address: '2 Demo Rd, Little Rock, AR 72201', status: 'active', pct: 10, startDate: day(-1), abatementSupervisor: 'Sam Sup', crew: ['Wes Work'], pm: 'Pat PM' };

console.log('1 · who does the asbestos work (owner 11/17: "GrayCo will hire an asbestos contractor for now")');
let E = C.evaluate(asb, ctx);
ok(C.asbBy(asb, ctx.rules) === 'sub' && E.asbBy === 'sub', 'every asbestos job defaults to a licensed abatement sub');
ok(!E.items.some(x => /^asb-(worker|sup|firm)/.test(x.id)) && E.items.some(x => x.id === 'asb-aware:wes work'), 'the GrayCo crew is not held to asbestos abatement licenses — awareness training instead', E.items.map(x => x.id));
ok(!E.items.some(x => /^med:|^fit:/.test(x.id)), 'no asbestos medical surveillance / fit test for the GrayCo crew on a sub\'s asbestos job');
const sf = E.items.find(x => x.id === 'sub-firm'), scp = E.items.find(x => x.id === 'sub-cp');
ok(sf && sf.st === 'block' && scp && scp.st === 'block' && /confirm/i.test(sf.note), 'the sub\'s license and competent person are ⛔ until entered (labelled "confirm with your state program")', [sf, scp]);
ok(E.items.some(x => x.id === 'asb-notice-tn' && /filed by the abatement sub/.test(x.label)) && E.items.some(x => x.id === 'asb-personal' && /by the abatement sub/.test(x.label)), 'the state notice and air monitoring are the sub\'s — GrayCo records them');
ok(E.items.some(x => x.sec === 'program' && x.id === 'asb') && !E.items.some(x => x.id === 'asbcrew') && !E.items.some(x => x.id === 'resp'), 'the awareness program applies (not the crew program, not the respirator program)');
const subbed = Object.assign({}, asb, { envComp: { asbSub: { company: 'Demo Abatement LLC', license: 'TN-A-123', state: 'TN', licenseExp: day(200), competent: 'Ann Demo', competentLic: 'S-9', competentPhone: '(901) 555-0199', notice: { on: day(-12), conf: 'TDEC-555' }, workPlan: { on: day(-10) } } } });
let E2 = C.evaluate(subbed, ctx);
ok(E2.items.find(x => x.id === 'sub-firm').st === 'ok' && E2.items.find(x => x.id === 'sub-cp').st === 'ok' && E2.items.find(x => x.id === 'sub-notice').st === 'ok' && E2.items.find(x => x.id === 'sub-release').st === 'wait', 'the sub\'s license, competent person and notice → ✅; the release waits for the end of the job');
const crewJob = Object.assign({}, asb, { envComp: { asbBy: 'crew' } });
let E3 = C.evaluate(crewJob, ctx);
ok(E3.items.some(x => x.id === 'asb-worker:wes work' && x.st === 'block') && E3.items.some(x => x.id === 'asbcrew' && /NOT IN USE/.test(x.note)) && !E3.items.some(x => x.sec === 'sub'), 'GrayCo crew: the abatement licenses apply, the GrayCo Asbestos Program shows "NOT IN USE"');
ok(C.asbBy(asb, C.rules({ settings: { asbDefault: 'crew' } })) === 'crew', 'the default is an admin setting');

console.log('2 · the written programs — administrator from the people list, never a name in the code');
const src = fs.readFileSync(path.join(BUILD, 'envcomp-core.js'), 'utf8');
ok(!/Wesley|Johnson|Nick Gray/.test(src), 'no person\'s name is written in envcomp-core.js');
const PI = C.programInfo(ctx.rules, 'lead', ctx);
ok(PI.admin === 'Demo Lead Admin' && PI.phone === '(901) 555-0102' && PI.adminDefault && /lead abatement supervisor certification/i.test(PI.why), 'lead program: the default administrator is the admin holding the lead supervisor certification', PI);
ok(C.programInfo(ctx.rules, 'hazcom', ctx).admin === 'Demo Owner', 'a program with no certification rule: the first admin on the people list');
const R5 = C.rules({ programs: C.DEFAULT_RULES.programs.map(r => r.id === 'resp' ? Object.assign({}, r, { adminName: 'Demo Set Name', adminPhone: '555', approvedBy: 'Demo Owner', approvedOn: '2026-11-17', reviewed: day(-400) }) : r) });
const PR = C.programInfo(R5, 'resp', ctx);
ok(PR.admin === 'Demo Set Name' && PR.approvedBy === 'Demo Owner' && PR.reviewDue && PR.overdue, 'the admin\'s settings win; a review more than a year ago is due (the yearly review reminder)', PR);
ok(C.DEFAULT_RULES.programs.every(r => fs.existsSync(path.join(BUILD, r.file))), 'every program file the rules point to exists');
ok(C.DEFAULT_RULES.programs.find(r => r.id === 'asbcrew').inUse === false, 'the GrayCo Asbestos Program is NOT in use by default');

console.log('3 · the per-job Employee Protection Plan');
let EL = C.evaluate(lead, ctx), pl = EL.items.find(x => x.id === 'epp');
ok(pl && pl.st === 'due' && EL.plan.st === 'none', 'no plan → ⚠ on the job');
ok(C.evaluate(lead, Object.assign({}, ctx, { rules: C.rules({ settings: { planBlock: true } }) })).items.find(x => x.id === 'epp').st === 'block', 'configurable to ⛔');
const P = C.buildPlan(lead, Object.assign({}, ctx, { E: EL }), { v: 1, by: 'Demo Office', company: { name: 'GrayCo Environmental, LLC', address: '5792 Ferguson Rd, Bartlett, TN 38134', phone: '(901) 555-0100' } });
const heads = P.sections.map(s => s.h).join(' | '), txt = JSON.stringify(P);
['Job', 'Scope of work and tasks', 'Expected exposure and basis', 'Engineering controls', 'Work-practice controls', 'Respiratory protection', 'Protective clothing and equipment', 'Hygiene facilities and decon unit', 'Housekeeping', 'Exposure monitoring schedule', 'Medical surveillance and medical removal', 'Training and certifications', 'Signs and labels', 'Competent person / supervisor on site', 'Inspection schedule', 'Record keeping', 'Emergency contacts', 'Written programs']
  .forEach(h => ok(heads.indexOf(h) >= 0, 'plan part: ' + h));
ok(/Sam Sup/.test(txt) && /Demo Lead Admin/.test(txt) && /kept forever/.test(txt) && /911/.test(txt) && /up to 18 months/.test(txt) && /confirm with your state program/i.test(P.note), 'the plan names the competent person, the program administrator, records forever, 911, removal protection, the "confirm" label');
ok(/Decon unit/.test(txt) && /NOT SET UP YET/.test(txt) && /Lead work area — DANGER/.test(txt), 'the plan carries the decon unit and the job\'s signs');
ok(!/\d+\s*µg\/dL/.test(JSON.stringify(P.sections.find(s => /Medical/.test(s.h)).rows.filter(r => r[0] !== 'Medical removal protection'))), 'medical status only — no worker\'s result on the plan');
const rec = { id: 'e1', kind: 'epp', v: 1, fp: P.fp, date: C.today(), plan: P, signed: {} };
let L2 = Object.assign({}, lead, { envLog: [rec] });
ok(C.evaluate(L2, ctx).plan.st === 'unsigned', 'generated, not signed → still ⚠');
rec.signed = { cp: { name: 'Sam Sup', at: new Date().toISOString() } };
ok(C.evaluate(L2, ctx).plan.st === 'unsigned' && /owner/.test(C.evaluate(L2, ctx).plan.note), 'the owner\'s signature is needed too');
rec.signed.owner = { name: 'Demo Owner', at: new Date().toISOString() };
ok(C.evaluate(L2, ctx).items.find(x => x.id === 'epp').st === 'ok', 'signed by the competent person and the owner → ✅');
const L3 = Object.assign({}, L2, { abatementSupervisor: 'Other Sup' });
ok(C.evaluate(L3, ctx).plan.st === 'stale', 'the job changed (another supervisor) → a new version is asked for');
const AP = C.buildPlan(subbed, Object.assign({}, ctx, { E: E2 }), { v: 1 }), at = JSON.stringify(AP);
ok(/Demo Abatement LLC/.test(at) && /TN-A-123/.test(at) && /Ann Demo/.test(at) && /TDEC-555/.test(at) && /by the subcontractor/.test(at) && /STOP WORK/.test(at) && /awareness/i.test(at), 'asbestos plan: the sub (company, license, competent person, notice confirmation, its air monitoring) and the crew\'s awareness duties');
ok(C.planLines(P).length > 60 && C.planLines(P)[0].h === P.title, 'the plan flattens to lines for the PDF');

console.log('4 · the lead decon unit (owner: "Set up decon unit for lead.")');
let dI = EL.items.find(x => x.id === 'decon');
ok(dI && dI.st === 'due' && /confirm with your state program/i.test(dI.note), 'lead abatement: ⚠ until the decon set-up checklist is done (labelled "confirm")');
const all = {}; C.DEFAULT_RULES.decon.setup.forEach((x, i) => { all[i] = true; });
const dNoPh = Object.assign({}, lead, { envLog: [{ id: 'd1', kind: 'decon', at: '2026-11-17T10:00:00Z', date: C.today(), type: 'Portable decon trailer', location: 'driveway', setBy: 'Sam Sup', checks: all, photos: [] }] });
ok(C.evaluate(dNoPh, ctx).items.find(x => x.id === 'decon').st === 'due', 'the checklist done but no photo → still ⚠');
dNoPh.envLog[0].photos = [{ ref: 'r1', name: 'decon.jpg' }];
ok(C.evaluate(dNoPh, ctx).items.find(x => x.id === 'decon').st === 'ok', 'checklist + photo → ✅');
ok(C.evaluate(lead, Object.assign({}, ctx, { rules: C.rules({ settings: { deconBlock: true } }) })).items.find(x => x.id === 'decon').st === 'block', 'configurable to ⛔');
const rrp = { id: 'J4', name: 'RRP', type: 'Lead RRP renovation', status: 'active', companyId: 'construction' };
ok(!C.evaluate(rrp, ctx).items.some(x => x.id === 'decon') && C.evaluate(Object.assign({}, rrp, { envComp: { decon: { required: true } } }), ctx).items.some(x => x.id === 'decon'), 'RRP: no decon by default; required per job when set');
const df = C.dailyFields(lead, ['lead_abate'], ctx.rules).map(f => f.key), dm = C.dailyFields({ id: 'm' }, ['mold'], ctx.rules).map(f => f.key);
ok(['deconOk', 'deconWater', 'deconPhotos', 'signs', 'signPhotos'].every(k => df.includes(k)) && !dm.includes('deconOk') && dm.includes('signPhotos'), 'the daily log: decon checked / wash water / photo on lead abatement; signs posted + photo everywhere');
const PL = C.DECON_PURCHASE;
ok(PL.length >= 15 && PL.every(x => x.item && x.qty && !/\$/.test(JSON.stringify(x))), 'the purchase list (no invented prices)');

console.log('5 · the sign set (owner: "Make sure all signs for env work are designed for GrayCo.")');
const SW = docText('GrayCo_Lead_Asbestos_Warning_Signs.docx').split('\n').map(s => s.trim());
C.SIGNS.filter(g => g.required).forEach(g => {
  const inDoc = g.lines.filter(l => !/^Material: _+$/.test(l)).every(l => SW.includes(l));
  ok(inDoc, 'required legend unchanged from the GrayCo warning signs: ' + g.id, g.lines.filter(l => !SW.includes(l)));
});
const env = { legal: 'GrayCo Environmental, LLC', phone: '(901) 555-0177', logo: '/img/grayco-environmental-logo.jpg' }, con = { legal: 'GrayCo Construction Services, LLC', phone: '(901) 585-0944', logo: '/portal-logo.png' };
C.SIGNS.forEach(g => {
  const B = C.signBlocks(g, { size: 'shop', bilingual: true, brand: env, fallback: con }), leg = B.blocks.filter(x => x.kind === 'legend').map(x => x.text), br = B.blocks.find(x => x.kind === 'brand');
  ok(JSON.stringify(leg) === JSON.stringify(g.lines) && br && br.text === 'GrayCo Environmental, LLC  |  (901) 555-0177' && br.logo === env.logo && B.blocks[0].text === g.head && B.blocks[B.blocks.length - 1] === br, 'sign ' + g.id + ': legend exactly as written, branding in its own bottom band');
});
const b0 = C.signBlocks(C.SIGNS[0], { size: 'letter', brand: { legal: 'GrayCo Environmental, LLC' }, fallback: con }), b1 = C.signBlocks(C.SIGNS[0], { size: 'shop', bilingual: true, brand: env });
ok(b0.blocks.find(x => x.kind === 'brand').text === 'GrayCo Environmental, LLC  |  (901) 585-0944' && b0.blocks.find(x => x.kind === 'brand').logo === '/portal-logo.png', 'no Environmental phone / logo set → GrayCo Construction\'s (fallback)');
ok(b1.blocks[1].size > b0.blocks[1].size * 2 && b1.w === 18 && b1.h === 24 && !b0.blocks.some(x => x.kind === 'es') && b1.blocks.some(x => x.kind === 'es'), 'sizes letter / 18 × 24 scale the text; Spanish only when bilingual');
const ids = C.SIGNS.map(g => g.id);
['lead_warning', 'rrp', 'asb_danger', 'mold', 'bio', 'decon_dirty', 'decon_wash', 'decon_clean', 'resp', 'negair', 'lead_waste', 'asb_waste', 'handwash', 'noeat'].forEach(id => ok(ids.includes(id), 'sign in the set: ' + id));
ok(C.jobSigns(lead, ['lead_abate'], ctx.rules).some(g => g.id === 'decon_dirty') && !C.jobSigns(asb, ['asbestos'], ctx.rules).some(g => /^lead/.test(g.id)) && C.jobSigns({ id: 'm' }, ['mold'], ctx.rules).some(g => g.id === 'mold'), 'each job links its own signs (by kind; the decon signs where the decon applies)');
ok(/verify the legend/i.test(C.SIGN_NOTE), 'the note: verify the legend with the current OSHA / state rules');

console.log('6 · the Word programs: new versions added, the originals kept');
const orig = ['GrayCo_Lead_Safety_Program.docx', 'GrayCo_Respiratory_Protection_Program.docx', 'GrayCo_Asbestos_Awareness_and_Control_Program.docx', 'GrayCo_Lead_06_Supply_and_Equipment_Checklist.docx'];
ok(orig.every(f => fs.existsSync(path.join(DIR, f)) && /4007 Broadway/.test(docText(f))), 'the earlier versions are still there, unchanged');
const addr = (fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').match(/var DEF = \{ current: '([^']+)'/) || [])[1];
const LV = docText('GrayCo_Lead_Safety_Program_v2.docx');
/* patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027"): the current address is still the old one until the switch
   date, so v2 carries the current address and not yet the next one (it no longer has to differ from the earlier versions) */
const nextA = (fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').match(/var DEF = \{ current: '[^']+', next: '([^']+)'/) || [])[1];
ok(addr && LV.includes(addr) && !(nextA && LV.includes(nextA)), 'Lead Safety Program v2: the current address from the company setting (' + addr + '), not the next one yet');
['6. ENGINEERING CONTROLS', '7. HOUSEKEEPING', '8. RESPIRATORY PROTECTION', '9. PROTECTIVE CLOTHING AND EQUIPMENT', '10.1 DECON UNIT (LEAD)', '11. MEDICAL SURVEILLANCE', '12. MEDICAL REMOVAL PROTECTION', '13. TRAINING', '15. PER-JOB EMPLOYEE PROTECTION PLAN', 'NEGATIVE INITIAL DETERMINATION', 'BLOOD LEAD AND ZPP TRACKING', 'LEAD TRAINING RECORD'].forEach(h => ok(LV.includes(h), 'Lead v2 has: ' + h));
ok(/earnings, seniority and all other employment rights and benefits/.test(LV) && /up to 18 months/.test(LV) && /confirm every number and step with your attorney \/ state program/i.test(LV) && /no dry sweeping/i.test(LV) && /no compressed air/i.test(LV) && /no cost/.test(LV) && /never dumped on the ground/.test(LV), 'medical removal protection, housekeeping, clothing at no cost, wash water — labelled to confirm');
ok(/Program administrator: \t\tPhone: /.test(LV.replace(/\n/g, '')) || /Program administrator: /.test(LV), 'the administrator / approval blanks stay (the CRM fills them)');
const RV = docText('GrayCo_Respiratory_Protection_Program_v2.docx');
ok(RV.includes(addr) && /Licensed abatement subcontractor/.test(RV) && /GrayCo Asbestos Program/.test(RV) && !/GrayCo employees do not perform asbestos work/.test(RV) && /Program administrator: /.test(RV) && /APPENDIX D/.test(RV), 'Respiratory v2: address, the asbestos line by who does the work, the blanks, Appendix D kept');
const AV = docText('GrayCo_Asbestos_Program.docx');
ok(/NOT IN USE/.test(AV) && ['COMPETENT PERSON', 'REGULATED AREAS', 'EXPOSURE ASSESSMENT AND MONITORING', 'METHODS OF COMPLIANCE BY WORK CLASS', 'RESPIRATORY PROTECTION', 'PROTECTIVE CLOTHING', 'HYGIENE AND DECONTAMINATION', 'MEDICAL SURVEILLANCE', 'TRAINING', 'SIGNS AND LABELS', 'RECORD KEEPING', 'MULTI-EMPLOYER COORDINATION', 'STATE LICENSING AND NOTIFICATION CHECKLIST (TN · AR · MS)'].every(h => AV.includes(h)) && AV.includes(addr), 'the GrayCo Asbestos Program: every part, marked NOT IN USE', AV.slice(0, 300));
ok(/Tennessee \(TDEC\)/.test(AV) && /confirm/.test(AV) && /kept permanently/.test(AV), 'the state checklist is labelled to confirm; records forever');
ok(/When this program applies/.test(docText('GrayCo_Asbestos_Awareness_and_Control_Program_v2.docx')) && /DECON UNIT/.test(docText('GrayCo_Lead_06_Supply_and_Equipment_Checklist_v2.docx')), 'awareness v2 says when it applies; Lead 06 v2 has the decon unit parts');
ok(fs.statSync(path.join(DIR, 'GrayCo_Lead_Decon_Unit_Setup_Checklist.pdf')).size > 2000 && /LEAD DECON UNIT SET-UP CHECKLIST/.test(docText('GrayCo_Lead_Decon_Unit_Setup_Checklist.docx')) && /PURCHASE LIST/.test(docText('GrayCo_Lead_Decon_Unit_Purchase_List.docx')), 'the decon set-up checklist (Word + PDF with the layout) and the purchase list');

console.log('7 · a filled copy of a Word program');
const xml = unzip(path.join(DIR, 'GrayCo_Respiratory_Protection_Program_v2.docx'))['word/document.xml'];
const fx = C.fillDocxXml(xml, { admin: 'Demo Lead Admin', phone: '(901) 555-0102', approvedBy: 'Demo Owner', approvedOn: '11/17/2026', address: '9 New Demo Way, Bartlett, TN 38134' });
const ft = fx.replace(/<[^>]+>/g, '');
ok(/Program administrator: Demo Lead Admin/.test(ft) && /Phone: \(901\) 555-0102/.test(ft) && /Approved by \(owner\): Demo Owner/.test(ft) && /Date: 11\/17\/2026/.test(ft) && /9 New Demo Way, Bartlett, TN 38134  \|  \(901\) 585-0944/.test(ft), 'administrator, phone, approval and the current address filled in');
ok((fx.match(/<w:p[ >]/g) || []).length === (xml.match(/<w:p[ >]/g) || []).length && /Program administrator: runs this program/.test(ft), 'nothing else changes (same paragraphs; the responsibilities text untouched)');
ok(C.fillDocxXml(xml, {}) === xml, 'nothing to fill → the file is unchanged');

console.log('8 · TCLP waste characterization (owner: "TCLP")');
ok(C.tclpThreshold(ctx.rules) === 5 && /confirm with EPA/i.test(C.tclpNote(ctx.rules)) && /Levels: 2026 v\.3/.test(C.tclpNote(ctx.rules)) && C.tclpThreshold(C.rules({ levels: { waste: { tclp: 4.5 } } })) === 4.5, 'the threshold comes from the lead levels record (5 ppm, "Levels: 2026 v.3", labelled to confirm with EPA / state)');
ok(C.tclpClass('5.0', 5) === 'hazardous' && C.tclpClass('7.2', 5) === 'hazardous' && C.tclpClass('4.99', 5) === 'non-hazardous' && C.tclpClass('<0.5', 5) === 'non-hazardous' && C.tclpClass('ND', 5) === 'non-hazardous' && C.tclpClass('', 5) === 'pending' && C.tclpClass('waiting', 5) === 'pending', 'result ≥ threshold → hazardous; below / non-detect → non-hazardous; blank → pending');
let WJ = Object.assign({}, lead, { envLog: [] });
ok(C.evaluate(WJ, ctx).items.some(x => x.id === 'waste-none' && x.st === 'due'), 'a lead abatement job without a waste stream → ⚠ add and characterize them');
WJ.envLog = [{ id: 'cd1', kind: 'compday', date: C.today(), rows: { waste: [{ stream: 'Lead paint chips / debris', bags: '6' }] } }];
let wi = C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris');
ok(wi && wi.st === 'due' && /not yet characterized/.test(wi.label), 'the daily log\'s waste row names the stream → ⚠ "not yet characterized"', wi);
ok(!C.canDispose(WJ, 'Lead paint chips / debris', ctx.rules), 'it cannot be disposed of yet');
WJ.envLog.push({ id: 'cd2', kind: 'compday', date: C.today(), rows: { waste: [{ stream: 'Lead paint chips / debris', bags: '2', manifest: 'MAN-1' }] } });
wi = C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris');
ok(wi.st === 'block' && /WITHOUT CHARACTERIZATION/.test(wi.note), 'shipped (a manifest # in the daily log) without characterization → ⛔');
ok(C.evaluate(WJ, Object.assign({}, ctx, { rules: C.rules({ settings: { wasteShipBlock: false } }) })).items.find(x => x.id === 'waste:lead paint chips / debris').st === 'due', 'configurable to ⚠');
WJ.envLog.push({ id: 't1', kind: 'tclp', stream: 'Lead paint chips / debris', date: C.today(), sampler: 'Sam Sup', containers: 'B-01..B-08', lab: 'Demo Lab', coc: 'COC-42', analyte: 'lead', result: '12.3', threshold: 5, cls: C.tclpClass('12.3', 5), file: { ref: 'r', name: 'lab.pdf' } });
wi = C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris');
ok(/HAZARDOUS/.test(wi.label) && /12\.3 mg\/L lead vs 5/.test(wi.note) && /COC-42/.test(wi.note) && /manifest, hauler, TSD facility, generator status/.test(wi.note) && C.canDispose(WJ, 'lead paint chips / debris', ctx.rules), 'TCLP 12.3 mg/L → HAZARDOUS → the hazardous path (manifest, hauler, TSD, generator status); now it may be shipped');
WJ.envLog.push({ id: 's1', kind: 'wship', stream: 'Lead paint chips / debris', cls: 'hazardous', date: C.today(), manifest: 'MAN-1', hauler: 'Demo Hauler' });
wi = C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris');
ok(wi.st === 'due' && /TSD facility, generator status/.test(wi.note), 'a hazardous shipment missing the TSD facility and generator status → ⚠');
WJ.envLog[WJ.envLog.length - 1] = Object.assign({}, WJ.envLog[WJ.envLog.length - 1], { tsd: 'Demo TSD', generatorStatus: 'SQG' });
ok(C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris').st === 'ok', 'complete hazardous papers → ✅');
WJ.envLog.push({ id: 'g1', kind: 'wgk', stream: 'Lead paint chips / debris', date: C.addDays(C.today(), 1), cls: 'non-hazardous', basis: 'looks fine' });
ok(/HAZARDOUS/.test(C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:lead paint chips / debris').label), 'generator knowledge never overrides a hazardous TCLP result');
WJ.envLog.push({ id: 'g2', kind: 'wgk', stream: 'Plastic sheeting / PPE / filters', date: C.today(), cls: 'non-hazardous', basis: 'TCLP of the same sheeting on this job 10/2026: 0.3 mg/L' }, { id: 's2', kind: 'wship', stream: 'Plastic sheeting / PPE / filters', cls: 'non-hazardous', date: C.today(), landfill: 'Demo Landfill' });
let w2 = C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:plastic sheeting / ppe / filters');
ok(/NON-HAZARDOUS/.test(w2.label) && /generator knowledge: TCLP of the same sheeting/.test(w2.note) && w2.st === 'due' && /landfill acceptance letter/.test(w2.note), 'generator knowledge with its basis → non-hazardous → the landfill acceptance letter is needed');
WJ.envLog[WJ.envLog.length - 1].acceptanceOn = C.today();
ok(C.evaluate(WJ, ctx).items.find(x => x.id === 'waste:plastic sheeting / ppe / filters').st === 'ok', 'with the acceptance letter → ✅');
const WP = JSON.stringify(C.buildPlan(WJ, ctx, { v: 1 }));
ok(/Waste characterization \(TCLP\) and disposal/.test(WP) && /Lead paint chips \/ debris/.test(WP) && /HAZARDOUS — TCLP 12.3 mg\/L lead \(threshold 5\)/.test(WP) && /TCLP threshold used: 5 ppm/.test(WP), 'the plan\'s waste section: each stream, its classification and disposal path, the threshold');
ok(['tclp', 'wgk', 'wship'].every(k => C.recCat({ kind: k }, ['lead_abate']) === 'project') && C.retainYears(ctx.rules, 'project') === Infinity, 'TCLP samples, generator knowledge and shipments are project records — kept forever');
const daily = C.DEFAULT_RULES.daily.find(f => f.key === 'waste');
ok(/stream\|Waste stream/.test(daily.cols), 'the daily log\'s waste rows carry the waste stream');

console.log('9 · training and certification by role — read from the certification tracking, never stored here');
const TR = P.sections.find(x => /Training and certifications \(by role\)/.test(x.h));
ok(TR && TR.rows.some(r => /^Company \(GrayCo\) — /.test(r[0])) && TR.rows.some(r => /^Supervisor \/ competent person — /.test(r[0]) && /supervisor/i.test(r[1])) && TR.rows.some(r => /^Each worker — /.test(r[0]) || /^Everyone on the job — /.test(r[0])) && /does not store certificates/.test(TR.text.join(' ')), 'the plan lists what each role needs and points to 📜 Certifications', TR);
ok(/Training and certification by role/.test(LV) && /does not store them/.test(LV) && /By role: the company/.test(AV) && /Who needs what/.test(RV), 'the Lead, Asbestos and Respiratory programs list the training / certification by role and link to the CRM tracking');
console.log('10 · lead levels 2026 v.3 — ONE record, every result compared, every document stamped');
const LV0 = C.levels();
ok(LV0.v === '2026 v.3' && LV0.air.al === 30 && LV0.air.pel === 50 && LV0.air.cassette === '37 mm' && LV0.blood.removal === 50 && LV0.blood.back === 40 && LV0.blood.childEbll === 3.5 && LV0.dlal.sills === 40 && LV0.dlal.troughs === 100 && LV0.waste.tclp === 5 && LV0.waste.storageDays === 180 && LV0.waste.storageDaysFar === 270 && LV0.soil.play === 400 && LV0.water.hud === 15 && LV0.fall.triggerFt === 6 && LV0.apf.find(a => a.key === 'fullPapr').apf === 1000, 'the owner\'s sheet is the default record');
ok(LV0.stamp === 'Levels: 2026 v.3' && LV0.year === 2026 && LV0.version === 'v.3' && LV0.dlal.sill === 40 && LV0.paint.mgcm2 === 1 && LV0.blood.cdcChild === 3.5 && LV0.blood.backToWork === 40 && LV0.osha.pel === 50, 'the same numbers under the names the EPA/HUD papers read (one record)');
const b52 = C.bloodAction(52, false, LV0), b38 = C.bloodAction(38, true, LV0), b45 = C.bloodAction(45, true, LV0);
ok(b52.act === 'remove' && b52.flag === 'red' && /Removal From Work/.test(b52.text) && /pay protection/.test(b52.action), 'blood 52 → 🔴 Removal From Work with pay protection');
ok(b38.act === 'return' && b38.flag === 'green' && /Back to work at <40: cleared to return/.test(b38.text) && b45.act === 'stay', 'removed + blood 38 → 🟢 cleared to return ("Back to work at <40"); 45 → stays removed');
ok(C.compareLevel('blood', 32, {}, LV0).act === 'action' && C.compareLevel('blood', 12, {}, LV0).flag === 'green', 'blood 32 → OSHA additional action; 12 → green');
const sw = C.compareLevel('wipe', 45, { surface: 'Interior window sills' }, LV0);
ok(sw.flag === 'red' && /clearance FAILS/.test(sw.text) && C.compareLevel('wipe', 4, { surface: 'Floors' }, LV0).flag === 'green' && C.compareLevel('wipe', 99, { surface: 'Window troughs' }, LV0).flag === 'green', 'sill wipe 45 → clearance fails (DLAL 40); floor 4, trough 99 pass');
ok(C.compareLevel('riskwipe', 2, { surface: 'floors' }, LV0).act === 'concern' && C.compareLevel('riskwipe', 6, { surface: 'floors' }, LV0).act === 'recommend', 'risk assessment: floors detectable → concern; 6 → recommend action');
const t6 = C.compareLevel('tclp', 6, {}, LV0);
ok(t6.flag === 'red' && /HAZARDOUS/.test(t6.text) && /180 days/.test(t6.action) && C.compareLevel('tclp', 6, { residential: true }, LV0).flag === 'green' && /NON-TOXIC/.test(C.compareLevel('tclp', 6, { residential: true }, LV0).text), 'TCLP 6 → hazardous (storage limit); from a residence → non-toxic');
ok(C.compareLevel('xrf', 1.2, {}, LV0).act === 'lbp' && C.compareLevel('chip', 0.4, {}, LV0).flag === 'green' && C.compareLevel('water', 12, {}, LV0).act === 'epa' && C.compareLevel('water', 16, {}, LV0).act === 'hud' && C.compareLevel('soil', 500, { area: "Children's play area" }, LV0).flag === 'red' && C.compareLevel('soil', 500, { area: 'Non-play area' }, LV0).flag === 'green' && C.compareLevel('air', 35, {}, LV0).act === 'al' && C.compareLevel('air', 60, {}, LV0).act === 'pel', 'XRF, chip, water (EPA / HUD), soil (play / non-play), air (AL / PEL) — green / red with the action');
const mr = C.minRespirator(1200, LV0);
ok(mr.pick.key === 'fullApr' && mr.math.some(l => /1200 ÷ 10 .* = 120 µg\/m³ ≥ PEL 50/.test(l)) && mr.math.some(l => /1200 ÷ 50 .* = 24 µg\/m³ < PEL 50/.test(l)) && /Minimum: Full-face air-purifying respirator \(APF 50\)/.test(mr.text), 'the minimum respirator from the exposure, with the math (1200 ÷ 10 = 120 ≥ 50 → full-face APF 50: 24 < 50)', mr);
/* the storage clock */
const TJ = Object.assign({}, lead, { envLog: [{ id: 'tc', kind: 'tclp', stream: 'Blast media', date: C.addDays(C.today(), -160), result: '6', threshold: 5, cls: C.tclpClass('6', 5) }] });
let ti = C.evaluate(TJ, ctx).items.find(x => x.id === 'waste:blast media');
ok(/HAZARDOUS/.test(ti.label) && ti.st === 'due' && /day 160 of 180/.test(ti.note) && ti.clock.st === 'alert', 'TCLP 6, generated 160 days ago → hazardous, storage day 160 of 180 → ⚠ (alert at 150)', ti);
TJ.envLog[0].date = C.addDays(C.today(), -185); ti = C.evaluate(TJ, ctx).items.find(x => x.id === 'waste:blast media');
ok(ti.st === 'block' && /OVER THE STORAGE LIMIT/.test(ti.note), 'past 180 days → ⛔ over the storage limit');
TJ.envLog[0].far = true; ti = C.evaluate(TJ, ctx).items.find(x => x.id === 'waste:blast media');
ok(ti.clock.limit === 270 && ti.st === 'ok', 'destination over 200 miles → 270 days (alert at 240)');
const HJ = Object.assign({}, lead, { envComp: { wasteStreams: [{ name: 'Household debris', residential: true }] }, envLog: [] });
const hi = C.evaluate(HJ, ctx).items.find(x => x.id === 'waste:household debris');
ok(hi && hi.st === 'ok' && /NON-TOXIC \(household\)/.test(hi.label) && /household exemption; still logged/.test(hi.note), 'residential waste → non-toxic (household exemption), still listed in the log', hi);
/* every document pulls the numbers from the record — a change shows up; an old plan keeps its own version */
const R27 = C.rules({ levels: { v: '2027 v.1', air: { al: 25, pel: 45 }, blood: { removal: 45, back: 35 } } });
const P26 = C.buildPlan(lead, ctx, { v: 1 }), P27 = C.buildPlan(lead, Object.assign({}, ctx, { rules: R27 }), { v: 2 });
const j26 = JSON.stringify(P26), j27 = JSON.stringify(P27);
ok(P26.stamp === 'Levels: 2026 v.3' && /Action level 30 µg\/m³, PEL 50 µg\/m³/.test(j26) && /Removal From Work at a blood lead of 50/.test(j26) && /Back to work at <40/.test(j26), 'the plan prints the 2026 v.3 numbers and its stamp');
ok(P27.stamp === 'Levels: 2027 v.1' && /Action level 25 µg\/m³, PEL 45 µg\/m³/.test(j27) && /Removal From Work at a blood lead of 45/.test(j27) && !/PEL 50 µg/.test(j27) && P26.stamp === 'Levels: 2026 v.3', 'a changed record → the new plan carries the new numbers; the earlier plan still shows 2026 v.3');
const LXML = unzip(path.join(DIR, 'GrayCo_Lead_Safety_Program_v2.docx'))['word/document.xml'];
const lx27 = C.levelsDocxXml(LXML, R27.levels).replace(/<[^>]+>/g, ''), lx26 = LXML.replace(/<[^>]+>/g, '');
ok(/Levels: 2026 v\.3/.test(lx26) && /Lead levels – OSHA personal air: action level 30/.test(lx26) && /Levels: 2027 v\.1/.test(lx27) && /\(PEL\): 45 µg\/m³/.test(lx27) && /Removal From Work 45/.test(lx27) && /two consecutive blood lead tests below 35/.test(lx27), 'the Lead Safety Program Word file: printed with 2026 v.3; a filled copy carries the record\'s current numbers + stamp');
ok(C.levelsLines(LV0).length === 10 && C.levelsLines(LV0).every(x => /^Lead levels – /.test(x[1])), 'the levels lines (air, blood, factors, DLAL, DLRL, waste, paint, water, soil, fall)');
const dfl = C.dailyFields(lead, ['lead_abate'], ctx.rules).filter(f => f.key === 'fallProt' || f.key === 'ladder').map(f => f.label).join(' | ');
ok(/at 6 ft or more/.test(dfl) && /extend 3 ft over/.test(dfl) && /at 9 ft/.test(C.dailyFields(lead, ['lead_abate'], C.rules({ levels: { fall: { triggerFt: 9 } } })).find(f => f.key === 'fallProt').label), 'the daily safety checklist: fall protection at 6 ft, ladder 3 ft over — from the record');
const EA = C.evaluate(lead, Object.assign({}, ctx, { levelsAck: { '2026 v.3': { 'sam@example.com': { name: 'Sam Sup', at: '2026-11-17T10:00:00Z' } } } }));
ok(EA.items.find(x => x.id === 'lvack:sam sup').st === 'ok' && EA.items.find(x => x.id === 'lvack:wes work').st === 'due' && C.evaluate(lead, Object.assign({}, ctx, { rules: R27, levelsAck: { '2026 v.3': { 'sam@example.com': { at: 'x' } } } })).items.find(x => x.id === 'lvack:sam sup').st === 'due', 'each worker acknowledges the levels card once per version (a new version asks again)');
const LT = Object.assign({}, lead, { envLog: [{ id: 'x1', kind: 'leadtest', ttype: 'xrf', value: '1.4', location: 'kitchen sill' }, { id: 'x2', kind: 'leadtest', ttype: 'water', value: '4' }] });
const lti = C.evaluate(LT, ctx).items.filter(x => x.sec === 'levels');
ok(lti.length === 1 && /XRF kitchen sill — 1.4 mg\/cm² ≥ 1 — LEAD-BASED PAINT/.test(lti[0].label) && /Lead-safe work practices/.test(lti[0].note), 'a red lead test (XRF 1.4) → its action on the job; a green one (water 4) adds nothing', lti);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
