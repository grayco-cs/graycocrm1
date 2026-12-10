// test_OXFORD_fn.mjs <build-dir> — patch OXFORD, node only. Oxford MS and Mississippi state work near Oxford, for bids and planning.
// Fixtures (tools/tests/fixtures/oxford), each saved from one read on 2026-12-10 and cut down: Lafayette County School District's
// finance page (its Apptegy page state only; staff names replaced), the IHL board meetings table, an excerpt of the text our PDF
// reader got from the November 19, 2026 IHL board book (a trustee's name removed), and the Bureau of Building's current-projects
// tables for Itawamba CC (207) and Coahoma CC (201) (the surety column emptied, phone numbers replaced by 662-555-0100). Parts marked
// MADE-UP use invented words. A fake fetch; nothing reaches the network.
//   A. the place list: Oxford, Lafayette County and the towns around are inside the planning radius
//   B. bid-watch: Lafayette County Schools read automatically; the Oxford-area sign-in / no-list / blocked sites are manual with a
//      "how" to leads@; nothing reads ms.gov's procurement search, Tupelo's Plan House room, oxfordsd.org or northwestms.edu
//   C. the Lafayette schools page: today nothing open; MADE-UP: a proposal under its "Request for Proposals" heading is read, without
//      a name / phone; a staff list or a non-bid document is never a bid
//   D. PPRB: an Ole Miss project ("University, Mississippi" / Lafayette County / the agency alone) is kept; UMMC (Jackson) is not
//   E. IHL: the meetings table → the board books; the November book → nine Ole Miss projects (initiations dated to the October
//      minutes, design approvals, advertise), awarded / change-order / other-university items skipped; MADE-UP edge cases
//   F. Bureau of Building: GS numbers with a designer and no contractor are "in design"; JOC tasks and awarded ones skipped; the GS
//      number joins the PPRB record
//   G. run(): the weekly state pass reads the IHL page + book and the BoB lists (robots.txt first); a second pass re-reads neither
//      the book nor re-adds a project already reported in design
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FX = path.join(BUILD, 'tools/tests/fixtures/oxford'), fx = n => fs.readFileSync(path.join(FX, n), 'utf8');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const L = p => require(path.join(BUILD, 'netlify/functions', p));
const PS = L('_lib/planscan.js'), ST = L('_lib/planscan-state.js'), MS = L('_lib/planscan-ms.js'), BW = L('bid-watch.js'), FN = L('plan-scan.js'), D = FN._test.D;
const NOPII = /662-555-0100|Staff Name|@|\(?\d{3}\)?[ .-]\d{3}-\d{4}|Hubbard/;

/* ── A ── */
const P = PS.places().places, want = ['Oxford', 'Lafayette County', 'Batesville', 'Holly Springs', 'Water Valley', 'Pontotoc', 'New Albany', 'Tupelo', 'Senatobia', 'Hernando', 'Grenada', 'Clarksdale', 'Booneville', 'Fulton'];
const miss = want.filter(n => { const p = P.find(x => x.st === 'MS' && x.name === n); return !p || !PS.nearestMetro(p.lat, p.lon); });
ok('A1 Oxford, Lafayette County and the towns / college towns around it are in the place list, inside 150 mi of Memphis', !miss.length, miss);

/* ── B ── */
const S = BW.SOURCES, by = id => S.find(x => x.id === id) || {};
const lc = by('lafayette-schools');
ok('B1 Lafayette County School District: read automatically (its Apptegy finance page, document links under its RFP heading)', lc.auto === true && lc.kind === 'apptegy' && lc.docLinks === true && lc.state === 'MS' && lc.city === 'Oxford' && /^https:\/\/www\.gocommodores\.org\/page\/finance-department\/$/.test(lc.url), lc);
const man = ['loc-oxford', 'loc-lafayette-county', 'loc-oxford-schools', 'loc-tupelo', 'loc-holly-springs-batesville-new-albany', 'loc-ms-colleges-near-oxford'];
ok('B2 Oxford (and Oxford Utilities), Lafayette County, Oxford SD, Tupelo, Holly Springs / Batesville / New Albany, the colleges: manual, each with how to sign up with leads@', man.every(id => by(id).auto === false && /leads@grayco-cs\.com/.test(by(id).how) && by(id).local === true)
  && /Oxford Utilities/.test(by('loc-oxford').name) && /tupelomsbids\.com/.test(by('loc-tupelo').url) && /Central Bidding/.test(by('loc-ms-colleges-near-oxford').how), man.filter(id => !(by(id).auto === false && /leads@/.test(by(id).how))));
ok('B3 no automatic source reads ms.gov\'s procurement search, Tupelo\'s Plan House room, oxfordsd.org or northwestms.edu (blocked / terms / browser check)', !S.filter(x => x.auto).some(x => /ms\.gov\/dfa\/contract_bid_search|tupelomsbids|oxfordsd\.org|northwestms\.edu|oxfordeagle/.test(x.url)));
ok('B4 the old "towns near Memphis" entry no longer claims Oxford / Lafayette / Tupelo / Batesville / Holly Springs have no list (they have their own entries)', !/^[^(]*\b(Oxford|Lafayette|Tupelo|Batesville|Holly Springs)\b/.test(by('loc-ms-ar-near-memphis').name), by('loc-ms-ar-near-memphis').name);
ok('B5 the sources\' texts keep no person\'s name / phone (only leads@)', S.filter(x => /oxford|lafayette|tupelo|holly|colleges-near/.test(x.id)).every(x => !/\(?\d{3}\)?[ .-]\d{3}-\d{4}/.test(x.how || '') && !/[\w.]+@(?!grayco-cs\.com)/.test(x.how || '')));

/* ── C ── */
const LC_URL = 'https://www.gocommodores.org/page/finance-department/', page0 = fx('lcsd_finance_2026-12-10.html');
const today = BW._test.parseApptegy(page0, LC_URL, lc);
ok('C1 the page as saved on 12/10: no request for proposals posted → nothing (and nothing made up from the staff list)', today.length === 0, today);
ok('C2 robots.txt (Disallow: /api/ only) lets the bid watcher read the page', BW._test.robotsAllows('User-agent: *\nDisallow: /api/\n', '/page/finance-department/'));
function withState(html, edit){   /* MADE-UP: change the saved page state, write it back the way the site does */
  const k = html.indexOf('clientWorkStateTemp'), i0 = html.indexOf('JSON.parse("', k); let j = i0 + 12; while (html[j] !== '"') j += html[j] === '\\' ? 2 : 1;
  const st = JSON.parse(JSON.parse('"' + html.slice(i0 + 12, j) + '"')); edit(st);
  return html.slice(0, i0) + 'JSON.parse(' + JSON.stringify(JSON.stringify(st)) + html.slice(j + 1);
}
function nodes(st){ const out = []; (function w(y){ if (!y || typeof y !== 'object') return; if (Array.isArray(y)) { y.forEach(w); return; } if (y.type && y.content) out.push(y); Object.keys(y).forEach(q => w(y[q])); })(st); return out; }
const made = withState(page0, st => {
  const ns = nodes(st), h = ns.findIndex(n => /Request for Proposals/.test(n.content.html || '')), t = ns.slice(h + 1).find(n => n.type === 'CONTENT_NODE_TEXT');
  t.content.html = '<p><a href="/o/lcsd/documents/madeup-roof.pdf">Lafayette Middle School Roof Replacement</a> Sealed proposals due January 15, 2027 at 2:00 p.m. Questions to Staff Name B at 662-555-0100 or bids@example.org.</p>';
  const staff = ns.find(n => n.type === 'CONTENT_NODE_TEXT' && /Purchasing Agent/.test(n.content.html || ''));
  staff.content.html += '<p><a href="/o/lcsd/documents/2026-audit.pdf">2026 Audit Report</a></p>';
});
const got = BW._test.parseApptegy(made, LC_URL, lc);
const roof = got[0] || {};
ok('C3 MADE-UP: the proposal under "Request for Proposals" is read: title, due date, link; the audit PDF under the staff list is not', got.length === 1 && roof.title === 'Lafayette Middle School Roof Replacement' && /^2027-01-15/.test(roof.due) && roof.url === 'https://www.gocommodores.org/o/lcsd/documents/madeup-roof.pdf' && roof.status === '', got);
ok('C4 MADE-UP: no name, phone or e-mail in what is kept ("Questions to …" sentence dropped)', !NOPII.test(JSON.stringify(got)) && /Request for Proposals/.test(roof.context), roof.context);
ok('C5 without docLinks (another Apptegy board) the page reads as before (panels only)', BW._test.parseApptegy(made, LC_URL).length === 0);
const rec0 = BW._test.toRecord(lc, roof, ['roof']);
ok('C6 it becomes a bid-inbox record for Lafayette County School District, Oxford MS', rec0.owner === 'Lafayette County School District' && rec0.city === 'Oxford' && rec0.state === 'MS' && /^2027-01-15/.test(rec0.bidDue), rec0);

/* ── D ── */
const pprb = (agency, loc) => ['VI. DFA Bureau of Building, Grounds and Real Property Management (BOB/RPM)', '1. Using Agency: ' + agency, 'Project Number: GS# 107- 998', 'Title: Made-up Hall Renovation',
  loc ? 'Location: ' + loc : '', 'Budget: $4,000,000.00', 'Professional: Example Architects, P.A.', 'Scope: Renovation of 20,000 square feet.', 'Staff Recommendation: BOB recommends PPRB approval.'].filter(Boolean).join('\n');
const mdoc = { body: 'Mississippi Public Procurement Review Board', date: '2026-12-02', url: 'https://x.example/pprb.pdf', title: 'PPRB' };
const d1 = ST.msProjects(ST.msItems(pprb('University of Mississippi', 'University, Mississippi')), mdoc), d2 = ST.msProjects(ST.msItems(pprb('University of Mississippi', 'Oxford, Mississippi')), mdoc);
const d3 = ST.msProjects(ST.msItems(pprb('Lafayette County Example Agency', 'Lafayette County, Mississippi')), mdoc), d4 = ST.msProjects(ST.msItems(pprb('University of Mississippi', '')), mdoc);
const d5 = ST.msProjects(ST.msItems(pprb('University of Mississippi Medical Center', 'Jackson, Mississippi')), mdoc), d6 = ST.msProjects(ST.msItems(pprb('University of Mississippi Medical Center', '')), mdoc);
ok('D1 PPRB (MADE-UP items): "University, Mississippi" and "Oxford, Mississippi" → Oxford; "Lafayette County, Mississippi" → Lafayette County; no location, agency Ole Miss → Oxford',
  d1.length === 1 && d1[0].placeName === 'Oxford' && d2.length === 1 && d2[0].placeName === 'Oxford' && d3.length === 1 && d3[0].placeName === 'Lafayette County' && d4.length === 1 && d4[0].placeName === 'Oxford' && d1[0].caseNos[0] === 'GS# 107-998', [d1, d3, d4].map(x => x.map(p => p.placeName)));
ok('D2 PPRB: UMMC (Jackson, outside the place list / no town) is not made an Oxford project', d5.length === 0 && d6.length === 0, [d5, d6]);

/* ── E ── */
const docs = MS.ihlDocs(fx('ihl_page.html'), MS.IHL_PAGE), nov = docs.find(d => d.date === '2026-11-19');
ok('E1 the meetings table → one board book per meeting, dated by its row; the minutes column and empty rows skipped', docs.length >= 10 && !!nov && /November%202026%20Board%20Book/.test(nov.url) && docs.every(d => /\/sites\/default\/files\/ihl\//.test(d.url) && !/\/Bd[A-Z]/.test(d.url) && !/ /.test(d.url))
  && !docs.some(d => d.date === '2026-12-17') && docs.some(d => d.date === '2026-10-26'), docs.map(d => d.date));
const doc = Object.assign({}, nov), E = MS.ihlProjects(MS.ihlItems(fx('ihl_book_2026-11-19.txt'), doc), doc), e = no => E.find(p => p.caseNos[0] === 'IHL ' + no) || {};
ok('E2 the November book → the nine Ole Miss projects before construction (all Oxford, owner University of Mississippi)', E.length === 9 && E.every(p => p.placeName === 'Oxford' && p.st === 'MS' && p.owner === 'University of Mississippi' && p.src === 'ihl' && p.type === 'institutional'), E.map(p => p.caseNos[0] + ' ' + p.name));
ok('E3 the October minutes inside the book: initiation + designer appointed, dated 10/15, approved; budget from "$19 million"', e('207-530').step.step === 'Project initiated – designer appointed (IHL)' && e('207-530').step.status === 'approved' && e('207-530').date === '2026-10-15' && e('207-530').kind === 'minutes'
  && e('207-530').budget === 19000000 && e('207-530').architect === 'McCarty Architects, PA.' && e('207-530').name === 'SOC-UMMC Health Related Professions Renovations' && e('207-532').budget === 6000000, [e('207-530'), e('207-532').budget]);
ok('E4 the consent agenda (11/19, on agenda): golf complex scope change, in design, designer, $10,000,000; names in plain case', e('207-489').step.step === 'Budget / scope revision (IHL)' && e('207-489').step.status === 'on agenda' && e('207-489').date === '2026-11-19'
  && e('207-489').budget === 10000000 && e('207-489').architect === 'JBHM Architects, PA' && e('207-489').name === 'Ole Miss Golf Complex' && /Phase: Design Phase/.test(e('207-489').desc), e('207-489'));
ok('E5 staff approvals: Rebel Market expansion approved to advertise (10/9); Coulter Hall design development approved (10/30)', e('207-524').step.step === 'Approved to advertise for bids (IHL)' && e('207-524').step.status === 'approved' && e('207-524').date === '2026-10-09'
  && e('207-490.1').step.step === 'Design approval (IHL)' && e('207-490.1').date === '2026-10-30', [e('207-524'), e('207-490.1')].map(p => [p.name, p.step, p.date]));
ok('E6 skipped: contracts awarded (Gillom, NW Mechanical Plant III award), change orders (parking garage, data center), the table of contents, other universities', !E.some(p => /207-50[27]|407-002/.test(p.caseNos[0])) && !E.some(p => /\.{4}/.test(p.name)) && !E.some(p => /102-295|104-216|205-320/.test(p.caseNos[0]))
  && E.filter(p => p.caseNos[0] === 'IHL 407-015').length === 1 && e('407-015').date === '2026-10-15');
ok('E7 nothing invented / no personal details: no budget or designer the item does not state; no names, phones', e('207-524').budget === 0 && e('207-468.1A').architect === '' && !NOPII.test(JSON.stringify(E)));
const MADE = ['BOARD OF TRUSTEES OF STATE INSTITUTIONS OF HIGHER LEARNING', 'INFORMATION AGENDA', 'REAL ESTATE', 'DECEMBER 17, 2026',
  '3.UM-IHL 207-999 SAMPLE HALL RENOVATION Approval Request: Design Development Documents', 'Board staff approved the Design Development Documents as submitted by Example Architects, P.A.', 'Approval Status & Date: Approved, December 1, 2026',
  '4. UM – GS 107-997– MADE-UP TUPELO CENTER ROOF', 'Project Request: Approval to initiate the project and appoint the design professional.', 'Current Project Phase: Initiation', 'Design Professional: Example Engineers, PLLC', 'General Contractor: TBD',
  '5. UM – IHL 207-996– MADE-UP CLINIC IN JACKSON', 'Project Request: Approval to initiate.', 'General Contractor: TBD',
  '6. UMMC-IHL 209-111 MADE-UP TOWER', 'Approval Request: Advertise', 'Board staff approved request to advertise for receipt of bids.'].join('\n');
const mdoc2 = { body: 'Mississippi IHL Board of Trustees', date: '2026-12-17', url: 'https://www.mississippi.edu/x.pdf', title: 'IHL board book 2026-12-17' }, M2 = MS.ihlProjects(MS.ihlItems(MADE, mdoc2), mdoc2);
ok('E8 MADE-UP: a title run into "Approval Request" on one line is cut; a GS number is the PPRB / BoB key; a Tupelo-campus title → Tupelo; Jackson / UMMC skipped',
  M2.length === 2 && M2[0].name === 'Sample Hall Renovation' && M2[0].date === '2026-12-01' && M2[1].caseNos[0] === 'GS# 107-997' && M2[1].placeName === 'Tupelo' && M2[1].step.step === 'Project initiated – designer appointed (IHL)', M2.map(p => [p.name, p.caseNos, p.placeName, p.step, p.date]));

/* ── F ── */
const n207 = MS.BOB_NEAR.find(n => n.code === '207'), n201 = MS.BOB_NEAR.find(n => n.code === '201'), bdoc = { date: '2026-12-10', url: MS.BOB_BASE + '207', title: 'BoB' };
const F207 = MS.bobProjects(MS.bobDesign(fx('bob_207.html'), n207), bdoc), F201 = MS.bobProjects(MS.bobDesign(fx('bob_201.html'), n201), bdoc);
ok('F1 Itawamba CC: 207-055 (new administration building) and 207-065 are in design (Fulton); awarded ones (Tupelo campus 207-061 …) skipped', F207.map(p => p.caseNos[0]).join() === 'GS# 207-055,GS# 207-065' && F207.every(p => p.placeName === 'Fulton' && p.step.step === 'In design (Bureau of Building)')
  && F207[0].architect === 'PryorMorrow PC - Columbus' && F207[0].owner === 'Itawamba Community College', F207.map(p => [p.caseNos, p.name, p.architect]));
ok('F2 Coahoma CC: four in design (Clarksdale); JOC tasks and the awarded administration building skipped; no phone kept', F201.map(p => p.caseNos[0]).join() === 'GS# 201-082,GS# 201-085,GS# 201-089,GS# 201-090' && F201.every(p => p.placeName === 'Clarksdale') && !NOPII.test(JSON.stringify(F201.concat(F207))), F201.map(p => p.caseNos[0] + ' ' + p.name));
const hol = MS.bobProjects(MS.bobDesign(fx('bob_207.html'), MS.BOB_NEAR.find(n => n.code === '206')), bdoc);
ok('F3 Holmes CC: only work naming Grenada is kept (its other campuses are outside the area)', hol.length === 0);
const join = PS.merge(PS.merge([], ST.msProjects(ST.msItems(pprb('Itawamba Community College', 'Fulton, Mississippi').replace('107- 998', '207- 055')), mdoc), '2026-12-03T09:00:00Z').list, F207, '2026-12-10T09:00:00Z');
const adm = join.list.filter(p => p.caseNos.indexOf('GS# 207-055') >= 0);
ok('F4 the BoB "in design" step joins the PPRB designer-contract record of the same GS number (one record, two steps)', adm.length === 1 && adm[0].steps.length === 2 && adm[0].steps[1].step === 'In design (Bureau of Building)', adm.map(p => p.steps));

/* ── G. run() ── */
function resp(status, body, ct){ const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body)); return { status, headers: { get: k => (/content-type/i.test(k) ? ct || '' : /content-length/i.test(k) ? String(buf.length) : null) }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; }
const KV = new Map(), FETCHED = []; let NOW = Date.parse('2026-12-13T09:00:00Z');
const PAGE = fx('ihl_page.html').replace(/<tr>(?:(?!<\/tr>)[\s\S])*<\/tr>/g, r => /November 19, 2026|<th/.test(r) ? r : '');   /* only the November row */
Object.assign(D, {
  fetch: async (u) => { FETCHED.push(u); const x = new URL(u);
    if (x.pathname === '/robots.txt') return x.host === 'www.mississippi.edu' ? resp(200, 'User-agent: *\nDisallow: /admin/\n', 'text/plain') : resp(404, '');
    if (u === MS.IHL_PAGE) return resp(200, PAGE, 'text/html');
    if (x.host === 'www.mississippi.edu' && /November%202026%20Board%20Book/.test(u)) return resp(200, Buffer.from('%PDF-1.4 the November book', 'latin1'), 'application/pdf');
    if (u === MS.BOB_BASE + '207') return resp(200, fx('bob_207.html'), 'text/html');
    if (u === MS.BOB_BASE + '201') return resp(200, fx('bob_201.html'), 'text/html');
    if (x.host === 'current-projects.dfa.ms.gov') return resp(200, '<html><body>no projects</body></html>', 'text/html');
    return resp(404, ''); },   /* TN / AR / PPRB pages: not this test */
  pdfText: buf => (/the November book/.test(buf.toString('latin1')) ? fx('ihl_book_2026-11-19.txt') : ''),
  kvGet: async k => (KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null),
  kvCas: async (k, f) => { const cur = KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null; const n = await f(cur); if (n !== undefined) KV.set(k, n); return n; },
  now: () => NOW, sleep: async () => {}, aiReady: () => false, ai: async () => { throw new Error('no AI in tests'); }, users: async () => [], post: async () => ({ ok: true }), routing: async () => ({}),
  once: async () => false, env: k => ({ SUPABASE_SERVICE_KEY: 'test-only-not-a-secret' }[k] || ''), isEstimator: async () => false, kick: async () => true });
const r1 = await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const prs = KV.get(PS.K.PROJECTS) || [], st = (KV.get(PS.K.STATUS) || {}).state || {};
const ox = prs.filter(p => p.origin === 'ihl'), bob = prs.filter(p => p.origin === 'bob');
ok('G1 run(): robots.txt asked first; the IHL page, the November book and the six BoB lists read; 9 Ole Miss + 6 in-design projects stored', FETCHED.indexOf('https://www.mississippi.edu/robots.txt') >= 0 && FETCHED.indexOf('https://www.mississippi.edu/robots.txt') < FETCHED.indexOf(MS.IHL_PAGE)
  && MS.BOB_NEAR.every(n => FETCHED.indexOf(MS.BOB_BASE + n.code) >= 0) && ox.length === 9 && bob.length === 6 && st.ms && st.ms.read === 1 && st.sources.some(x => x.url === MS.IHL_PAGE && x.ok), { ox: ox.length, bob: bob.length, ms: st.ms, fetched: FETCHED.filter(u => !/tn\.gov|adhe|dfa\.ms\.gov\/agendas/.test(u)) });
const n1 = FETCHED.length; NOW += 7 * 864e5;
await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const prs2 = KV.get(PS.K.PROJECTS) || [], adm2 = prs2.find(p => p.caseNos.indexOf('GS# 207-055') >= 0) || {};
ok('G2 the next week: the board book is not fetched again; a project already reported in design gets no second step', !FETCHED.slice(n1).some(u => /Board%20Book/.test(u)) && prs2.length === prs.length && arr(adm2.steps).length === 1, { again: FETCHED.slice(n1).filter(u => /mississippi\.edu/.test(u)), steps: adm2.steps });
ok('G3 no AI used, nothing written but the planning tables', r1.ai === 0 && [...KV.keys()].every(k => /^gc_plan_/.test(k)), [...KV.keys()]);
function arr(v){ return Array.isArray(v) ? v : []; }

const fails = R.filter(x => !x).length;
console.log((fails ? 'FAILED ' : 'ALL PASS ') + (R.length - fails) + '/' + R.length);
process.exit(fails ? 1 : 0);
