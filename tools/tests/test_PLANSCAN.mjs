// test_PLANSCAN.mjs <build-dir> — the weekly planning-commission scan (patch PLANSCAN). Node only for A–H (every network call and
// all storage are fakes; no live network); I runs the CRM in the offline browser harness when it is there (made-up data only).
//   A. the jurisdictions: 150-mile radius of Memphis / Little Rock / Nashville, coverage, admin overrides
//   B. each platform adapter on a made-up page in the platform's shape: Legistar, CivicClerk, PrimeGov, Agenda Center, Granicus, a plain page
//   C. the PDF reader: a plain text PDF, and a TrueType font whose ToUnicode map has a 2-byte code space (the Southaven agendas)
//   D. reading an item (no AI): project fields, routine / text-amendment / small items skipped; the AI's answer checked against the text
//   E. the same project across weeks: one record, step history, minutes update the agenda step, never a duplicate
//   F. run() end to end with a fake fetch: every adapter, robots.txt honoured, the cache, two weeks, one in-CRM notice per week
//   G. the CRM's calls: roles (admin / office / estimator; nobody else), Make a lead / Not for us, source-set checks, Scan now
//   H. notice routing: estimators, else the admins; in the CRM only (no e-mail, no push)
//   I. the CRM (browser): 🏛 Planning pipeline on Leads, filters, timeline, Make a lead, Not for us, coverage; who sees the button
// PLANSCAN_SHOTS=<dir> saves screenshots (deviceScaleFactor 2). PLANSCAN_NO_UI=1 skips I.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const L = p => require(path.join(build, 'netlify/functions', p));
const PS = L('_lib/planscan.js'), AD = L('_lib/planscan-adapters.js'), PT = L('_lib/pdftext.js'), RT = L('_lib/route.js');
const FN = L('plan-scan.js'), T = FN._test, D = T.D;

/* ── A. jurisdictions ── */
const P = PS.places(), cov = PS.coverage({});
ok('A1 the three metros are the centres', P.metros.map(m => m.key).join() === 'memphis,littlerock,nashville' && P.radiusMiles === 150);
ok('A2 every listed place is within 150 miles of a metro (checked again from its coordinates)', P.places.every(p => { const n = PS.nearestMetro(p.lat, p.lon); return n && n.mi <= 150 && Math.abs(n.mi - p.mi) <= 1; }) && P.places.length > 1500, P.places.length);
ok('A3 Memphis, Little Rock, Nashville, Tupelo and Fayette / Tipton counties are in; Jackson MS and Atlanta are not', ['tn-memphis', 'ar-little-rock', 'tn-nashville', 'ms-tupelo', 'tn-co-fayette-county', 'tn-co-tipton-county'].every(id => P.places.some(p => p.id === id))
  && !PS.nearestMetro(32.2988, -90.1848) && !PS.nearestMetro(33.749, -84.388));
ok('A4 coverage: a built-in source makes a place covered; places without one are listed as not covered (never guessed)', cov.some(p => p.id === 'tn-nashville' && p.covered && p.src.platform === 'legistar') && cov.filter(p => !p.covered).length > 1000 && cov.every(p => p.covered === !!(p.src && PS.READ[p.src.platform])));
const ov = PS.coverage({ 'tn-memphis': { platform: 'page', url: 'https://example.gov/agendas' }, 'tn-nashville': { off: true } });
ok('A5 an admin override adds a source; "off" stops one', ov.find(p => p.id === 'tn-memphis').covered && ov.find(p => p.id === 'tn-memphis').src.manual && !ov.find(p => p.id === 'tn-nashville').covered);
ok('A6 BoardDocs is listed but not read (it needs a browser)', !PS.READ.boarddocs && !!PS.PLATFORMS.boarddocs);

/* ── fixtures (made up, in the shape each platform publishes) ── */
function pdf(lines){
  const body = 'BT /F1 11 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'];
  let out = '%PDF-1.4\n'; objs.forEach((o, i) => { out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  return Buffer.from(out + 'trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
}
function pdfTrueType(line){
  const cm = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <20> <7E> <0020> endbfrange endcmap end end';
  const body = 'BT /TT0 1 Tf 9 0 0 9 72 700 Tm [(' + line.slice(0, 7) + ')-4.7 (' + line.slice(7) + ')]TJ ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /Resources << /Font << /TT0 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /TrueType /BaseFont /ABCDEF+TimesNewRomanPS-BoldMT /Encoding /WinAnsiEncoding /ToUnicode 6 0 R >>', '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream', '<< /Length ' + cm.length + ' >>\nstream\n' + cm + '\nendstream'];
  let out = '%PDF-1.6\n'; objs.forEach((o, i) => { out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  return Buffer.from(out + 'trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
}
const ITEM_SITE = 'PC-26-014 Site plan review for a 42,000 square foot retail building at 1200 Sample Parkway on 6.2 acres. Applicant: Example Retail Partners LLC. Engineer: Sample Civil Engineering. Staff recommends approval.';
const ITEM_SUB = 'S-26-031 Preliminary plat for Maple Ridge Subdivision, 86 lots on 41.5 acres at 4400 Fictional Road. Owner: Demo Land Company.';
const ITEM_FENCE = 'BZA-26-090 Request for a fence variance at 18 Example Lane.';
const ITEM_TEXT = 'Text amendment to the zoning ordinance regarding signs in commercial districts.';
const LEG_EVENT = { EventId: 1001, EventBodyName: 'Planning Commission', EventDate: '2026-12-01T00:00:00', EventInSiteURL: 'https://nashville.legistar.com/MeetingDetail.aspx?ID=1001', EventMinutesFile: null };
const LEG_ITEMS = [{ EventItemTitle: 'Public Hearings: Specific Plans' },
  { EventItemTitle: '2026SP-044-001 A request to rezone from AR2a to SP zoning for property located at 5100 Sample Boulevard, to permit 120 multi-family residential units on 9.5 acres', EventItemMatterFile: '2026SP-044-001', EventItemMatterId: 55, EventItemMatterGuid: 'G55', EventItemActionName: '' },
  { EventItemTitle: 'Approval of minutes of November 3, 2026', EventItemMatterFile: '' },
  { EventItemTitle: ITEM_TEXT + ' 2026Z-019TX-001', EventItemMatterFile: '2026Z-019TX-001', EventItemMatterId: 56 }];
const CC_EVENTS = [{ id: 501, eventName: 'Planning Commission Meeting', categoryName: 'Planning Commission', startDateTime: '2026-12-02T23:00:00Z', publishedFiles: [{ type: 'Agenda', name: 'Agenda', fileId: 77 }] },
  { id: 502, eventName: 'Parks Board', categoryName: 'Parks', startDateTime: '2026-12-03T23:00:00Z', publishedFiles: [{ type: 'Agenda', name: 'Agenda', fileId: 78 }] }];
const PG_MEETINGS = [{ title: 'Regional Planning Commission', dateTime: '2026-12-03T17:00:00', documentList: [{ templateId: 9001, templateName: 'Agenda', compileOutputType: 1 }] },
  { title: 'Beer Board', dateTime: '2026-12-03T17:00:00', documentList: [{ templateId: 9002, templateName: 'Agenda', compileOutputType: 1 }] }];
const AC_HTML = '<div class="listing" id="cat7"><h2>Planning Commission</h2><table><tr class="catAgendaRow"><td><strong>Dec 1, 2026</strong><p><a href="/AgendaCenter/ViewFile/Agenda/_12012026-55">Planning Commission Regular Meeting</a></p></td><td><a href="/AgendaCenter/ViewFile/Minutes/_12012026-55">Minutes</a></td></tr></table></div>'
  + '<div class="listing" id="cat9"><h2>Library Board</h2><table><tr class="catAgendaRow"><td><p><a href="/AgendaCenter/ViewFile/Agenda/_12022026-60">Library Board</a></p></td></tr></table></div>';
const GR_RSS = '<rss><channel><item><title>Planning Commission - Dec 3, 2026</title><link>https://conwayar.granicus.com/AgendaViewer.php?view_id=3&amp;clip_id=9</link><pubDate>Thu, 03 Dec 2026 18:00:00 GMT</pubDate></item><item><title>Animal Shelter Board - Dec 3, 2026</title><link>https://conwayar.granicus.com/AgendaViewer.php?view_id=3&amp;clip_id=10</link></item></channel></rss>';
const PAGE_HTML = '<h3>Board of Zoning Appeals</h3><ul><li><a href="/files/BZA%20Agenda%2012-04-2026.pdf">BZA Agenda December 4, 2026</a></li><li><a href="/private/PC%20Agenda%2012-04-2026.pdf">Planning Commission Agenda 12-04-2026</a></li><li><a href="/files/newsletter.pdf">Newsletter</a></li></ul>';

/* ── B. adapters ── */
const lg = AD.legistarDoc(LEG_EVENT, LEG_ITEMS, { client: 'nashville' });
ok('B1 Legistar: the items as data, the section heading kept as status, a link to each item', lg.kind === 'agenda' && lg.date === '2026-12-01' && lg.items.length === 3 && /Public Hearings/.test(lg.items[0].text) && lg.items[0].url === 'https://nashville.legistar.com/LegislationDetail.aspx?ID=55&GUID=G55' && lg.items[0].caseNo === '2026SP-044-001', lg);
const lgM = AD.legistarDoc(Object.assign({}, LEG_EVENT, { EventMinutesFile: 'x.pdf', EventMinutesStatusName: 'Final' }), [Object.assign({}, LEG_ITEMS[1], { EventItemActionName: 'Approved' })], { client: 'nashville' });
ok('B1 … final minutes → kind minutes, the action in the item', lgM.kind === 'minutes' && /Approved/.test(lgM.items[0].text));
const cc = AD.civicclerkDocs(CC_EVENTS, 'olivebranchms');
ok('B2 CivicClerk: the planning meeting\'s agenda file; the Parks board skipped', cc.length === 1 && cc[0].fetch === 'https://olivebranchms.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=77,plainText=false)' && cc[0].body === 'Planning Commission' && cc[0].date === '2026-12-02', cc);
const pg = AD.primegovDocs(PG_MEETINGS, 'https://hendersonvilletn.primegov.com');
ok('B3 PrimeGov: the planning agenda (compiled PDF); the beer board skipped', pg.length === 1 && /CompiledDocument\?meetingTemplateId=9001/.test(pg[0].fetch), pg);
const ac = AD.agendaCenterDocs(AC_HTML, 'https://ac.example.gov/AgendaCenter');
ok('B4 Agenda Center: agenda + minutes of the planning category, dated from the file name; the library skipped', ac.length === 2 && ac.every(d => d.date === '2026-12-01') && ac.some(d => d.kind === 'minutes') && ac.every(d => /^https:\/\/ac\.example\.gov\/AgendaCenter\/ViewFile\//.test(d.fetch)), ac);
const gr = AD.granicusDocs(GR_RSS);
ok('B5 Granicus RSS: the planning commission item; the shelter board skipped', gr.length === 1 && gr[0].date === '2026-12-03' && /clip_id=9/.test(gr[0].url), gr);
const pd = AD.pageDocs(PAGE_HTML, 'https://pages.example.gov/agendas');
ok('B6 a plain page: agenda PDFs with their dates; the newsletter skipped (robots.txt is checked when fetching — F3)', pd.length === 2 && pd.every(d => d.date === '2026-12-04') && !pd.some(d => /newsletter/.test(d.url)), pd);
ok('B7 an unknown / unread platform is an error, not a guess', await AD.list({ platform: 'boarddocs' }, {}, {}).then(() => false, e => /not read yet/.test(e.message)));

/* ── C. PDF text ── */
ok('C1 a plain text PDF reads', /Site plan review for a 42,000 square foot retail building/.test(PT.text(pdf([ITEM_SITE]))));
ok('C2 a TrueType font with a 2-byte ToUnicode code space reads one byte a letter (was empty)', /MEETING OF THE PLANNING COMMISSION/.test(PT.text(pdfTrueType('MEETING OF THE PLANNING COMMISSION'))), PT.text(pdfTrueType('MEETING OF THE PLANNING COMMISSION')));

/* ── D. one item → a project ── */
const h1 = PS.heuristic(ITEM_SITE, { kind: 'agenda' }), h2 = PS.heuristic(ITEM_SUB, { kind: 'agenda' });
ok('D1 site plan: address, case, type, size, applicant, engineer, step', h1 && h1.address === '1200 Sample Parkway' && h1.caseNos[0] === 'PC-26-014' && h1.type === 'commercial' && h1.size.sqft === 42000 && h1.size.acres === 6.2
  && h1.applicant === 'Example Retail Partners LLC' && h1.engineer === 'Sample Civil Engineering' && h1.step.step === 'Site plan' && h1.step.status === 'on agenda', h1);
ok('D2 subdivision plat: name, lots, acres, owner', h2 && /Maple Ridge Subdivision/.test(h2.name) && h2.type === 'subdivision' && h2.size.lots === 86 && h2.size.acres === 41.5 && h2.owner === 'Demo Land Company', h2);
ok('D3 skipped: a fence variance, a text amendment, approval of minutes', !PS.heuristic(ITEM_FENCE, {}) && !PS.heuristic(ITEM_TEXT, {}) && !PS.heuristic('Approval of minutes of November 3, 2026', {}));
const hb = PS.heuristic(LEG_ITEMS[1].EventItemTitle + ' [Approved · Planning Commission]', { kind: 'agenda' });
ok('D4 a Legistar action in brackets is the result (approved)', hb && hb.step.status === 'approved' && hb.size.units === 120, hb);
const ai = PS.fromAi({ projects: [{ item: 1, name: 'Sample Parkway Retail', address: '1200 Sample Parkway', case_no: 'PC-26-014', applicant: 'Example Retail Partners LLC', engineer: 'Invented Engineers Inc', sqft: 42000, units: 300, acres: 6.2, type: 'commercial', step: 'Site plan', status: 'on agenda', next_hearing: '2027-01-05' },
  { item: 1, name: 'Ghost project', address: '999 Nowhere Street', case_no: 'ZZ-99-999' }] }, [ITEM_SITE], { kind: 'agenda' });
ok('D5 the AI\'s answer is checked against the text: an engineer / unit count / hearing / address not in the item are dropped', ai[0].engineer === '' && ai[0].size.units == null && ai[0].size.sqft === 42000 && ai[0].nextHearing === '' && ai[0].applicant === 'Example Retail Partners LLC'
  && ai[1].address === '' && ai[1].caseNos.length === 0, ai);
ok('D6 the split of an agenda\'s text into items', PS.splitItems('1. Call to order\n2. ' + ITEM_SITE + '\n3. ' + ITEM_SUB + '\n4. Adjourn').filter(t => PS.candidate(t)).length === 2);

/* ── E. across weeks ── */
const meta = { place: 'tn-sample', placeName: 'Sampleton', st: 'TN', metro: 'memphis', mi: 20 };
const wk1 = [Object.assign({}, h1, meta, { body: 'Planning Commission', date: '2026-12-01', kind: 'agenda', url: 'https://x.example/a1' })];
const m1 = PS.merge([], wk1, '2026-12-07T09:00:00Z');
const wk2 = [Object.assign({}, PS.heuristic(ITEM_SITE + ' Approved with conditions.', { kind: 'minutes' }), meta, { body: 'Planning Commission', date: '2026-12-01', kind: 'minutes', url: 'https://x.example/m1' }),
  Object.assign({}, PS.heuristic('Ordinance on first reading: rezoning for PC-26-014, 1200 Sample Parkway, retail building', { kind: 'agenda' }), meta, { body: 'City Council', date: '2026-12-15', kind: 'agenda', url: 'https://x.example/a2' })];
const m2 = PS.merge(JSON.parse(JSON.stringify(m1.list)), wk2, '2026-12-14T09:00:00Z');
const one = m2.list[0];
ok('E1 week 1: one new project', m1.added.length === 1 && m1.list.length === 1 && m1.list[0].steps.length === 1);
ok('E2 week 2: the same project (same case) — no duplicate; the minutes close the agenda step; the council reading is a new step', m2.list.length === 1 && m2.added.length === 0 && m2.updated.length === 1 && one.steps.length === 2
  && one.steps[0].status === 'approved with conditions' && one.steps[0].kind === 'minutes' && one.steps[1].body === 'City Council' && one.links.length === 3, one.steps);
const m3 = PS.merge(JSON.parse(JSON.stringify(m2.list)), wk2, '2026-12-21T09:00:00Z');
ok('E3 the same documents read again change nothing', m3.updated.length === 0 && m3.added.length === 0 && m3.list[0].steps.length === 2, m3.updated);
const m4 = PS.merge(JSON.parse(JSON.stringify(m2.list)), [Object.assign({}, h1, { caseNos: [] }, meta, { body: 'Design Review', date: '2027-01-05', kind: 'agenda' })], '2026-12-28T09:00:00Z');
ok('E4 found again by address alone (no case number): same record, one more step', m4.list.length === 1 && m4.list[0].steps.length === 3);
const arch = JSON.parse(JSON.stringify(m2.list)); arch[0].state = 'archived';
const big = arch.concat(Array.from({ length: PS.KEEP + 5 }, (_, i) => ({ key: 'k' + i, keys: ['x' + i], state: 'new', updatedAt: '2026-01-01' })));
ok('E5 the cap never drops an archived ("Not for us") or made-lead project', PS.trim(big).some(x => x.state === 'archived') && PS.trim(big).length === PS.KEEP);

/* ── F. run() end to end ── */
const KV = new Map(); const told = new Set(); const posts = []; const kicked = []; let NOW = Date.parse('2026-12-07T09:00:00Z');
const FETCHED = [];
function resp(status, body, ct){ const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return { status, headers: { get: k => (/content-type/i.test(k) ? ct || '' : /content-length/i.test(k) ? String(buf.length) : null) }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; }
let WEEK = 1;
function fakeFetch(url, o){
  FETCHED.push(url); const u = new URL(url);
  if (!(o && o.headers && /agenda-reader\/1\.0; read-only/.test(o.headers['User-Agent']))) return resp(400, 'no client name');
  if (u.pathname === '/robots.txt') return u.host === 'pages.example.gov' ? resp(200, 'User-agent: *\nDisallow: /private/\n') : resp(404, '');
  if (u.host === 'webapi.legistar.com') {
    if (/eventitems/.test(url)) return resp(200, WEEK === 1 ? LEG_ITEMS : LEG_ITEMS.map(x => x.EventItemMatterId === 55 ? Object.assign({}, x, { EventItemActionName: 'Approved' }) : x));
    if (/\/events/.test(u.pathname)) return resp(200, WEEK === 1 ? [LEG_EVENT] : [Object.assign({}, LEG_EVENT, { EventMinutesFile: 'm.pdf', EventMinutesStatusName: 'Final' })]);
  }
  if (u.host === 'olivebranchms.api.civicclerk.com') { if (/fileId=77/.test(url)) return resp(200, pdf(['OLIVE BRANCH PLANNING COMMISSION', '1. Call to order', '2. ' + ITEM_SUB]), 'application/pdf'); if (/Events/.test(u.pathname)) return resp(200, { value: CC_EVENTS }); }
  if (u.host === 'hendersonvilletn.primegov.com') { if (/ListUpcomingMeetings/.test(url)) return resp(200, PG_MEETINGS); if (/ListArchivedMeetings/.test(url)) return resp(200, []); if (/CompiledDocument/.test(url)) return resp(200, pdf(['1. 2026-PUD-07 Planned unit development for Sample Commons, a 180 unit apartment community on 22 acres at 700 Demo Pike.']), 'application/pdf'); }
  if (u.host === 'ac.example.gov') { if (/\/AgendaCenter$/.test(u.pathname)) return resp(200, AC_HTML, 'text/html'); if (/Agenda\/_12012026-55/.test(url)) return resp(200, pdf(['1. Call to order', '2. ' + ITEM_SITE])); if (/Minutes\/_12012026-55/.test(url)) return resp(200, pdf(['2. ' + ITEM_SITE + ' Approved with conditions.'])); }
  if (u.host === 'conwayar.granicus.com') { if (/ViewPublisherRSS/.test(url)) return resp(200, GR_RSS, 'application/rss+xml'); if (/clip_id=9/.test(url)) return resp(200, '<html><body><p>Item 4. CUP-26-12 Conditional use permit for a 15,000 square foot church at 2500 Mockingbird Lane.</p></body></html>', 'text/html'); }
  if (u.host === 'pages.example.gov') { if (u.pathname === '/agendas') return resp(200, PAGE_HTML, 'text/html'); if (/BZA/.test(url)) return resp(200, pdf(['1. V-26-3 Variance for a new 60,000 square foot warehouse at 900 Industrial Sample Drive.'])); if (/private/.test(url)) return resp(200, pdf(['SHOULD NEVER BE READ'])); }
  return resp(404, '');
}
const cas = async (k, f) => { const cur = KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null; const n = await f(cur); if (n !== undefined) KV.set(k, n); return n; };
Object.assign(D, { fetch: async (u, o) => fakeFetch(u, o), kvGet: async k => (KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null), kvCas: cas, now: () => NOW, sleep: async () => {}, aiReady: () => false,
  ai: async () => { throw new Error('no AI in tests'); },
  users: async () => [{ id: 'u1', name: 'Demo Admin', email: 'admin@example.com', role: 'Admin', active: true }, { id: 'u2', name: 'Demo Estimator', email: 'est@example.com', role: 'Estimator', active: true }, { id: 'u3', name: 'Demo PM', email: 'pm@example.com', role: 'Project Manager', active: true }],
  post: async m => { posts.push(m); return { ok: true }; }, routing: async () => ({}), once: async k => { if (told.has(k)) return false; told.add(k); return true; },
  env: k => ({ SUPABASE_SERVICE_KEY: 'test-only-not-a-secret' }[k] || ''), isEstimator: async e => e === 'est@example.com', kick: async b => { kicked.push(b); return true; } });
KV.set(PS.K.SOURCES, { 'tn-collierville': { platform: 'agendacenter', url: 'https://ac.example.gov/AgendaCenter' }, 'ar-conway': { platform: 'granicus', url: 'https://conwayar.granicus.com/ViewPublisher.php?view_id=3', client: 'conwayar', viewId: '3' },
  'tn-germantown': { platform: 'page', url: 'https://pages.example.gov/agendas' }, 'tn-hendersonville': { platform: 'primegov', url: 'https://hendersonvilletn.primegov.com/public/portal', client: 'hendersonvilletn' },
  'ms-olive-branch': { platform: 'civicclerk', url: 'https://olivebranchms.portal.civicclerk.com/', client: 'olivebranchms' } });
const ONLY = ['tn-nashville', 'ms-olive-branch', 'tn-hendersonville', 'tn-collierville', 'ar-conway', 'tn-germantown'];
const r1 = await FN.run({ only: ONLY, gapMs: 0, budgetMs: 600000, final: true });
const pr1 = KV.get(PS.K.PROJECTS) || [], st1 = KV.get(PS.K.STATUS);
const has = rx => pr1.find(p => rx.test(p.name + ' ' + p.address));
ok('F1 week 1: every platform read, a project from each', r1.ok && r1.places === 6 && !!has(/5100 Sample Boulevard/) && !!has(/Maple Ridge/) && !!has(/700 Demo Pike/) && !!has(/1200 Sample Parkway/) && !!has(/2500 Mockingbird/) && !!has(/900 Industrial Sample/), { r1: Object.assign({}, r1, { stats: 0 }), names: pr1.map(p => p.name), places: st1 && st1.places });
ok('F2 nothing invented: no text-amendment item; each project carries place, metro, miles, a link, a step', pr1.length === 6 && pr1.every(p => p.place && p.metro && p.mi >= 0 && p.links.length && p.steps.length && p.state === 'new') && !pr1.some(p => /amendment/i.test(p.desc)), pr1.map(p => p.name));
ok('F3 robots.txt honoured: the /private/ PDF was never fetched', !FETCHED.some(u => /\/private\//.test(u)) && FETCHED.some(u => u === 'https://pages.example.gov/robots.txt'));
const sp = has(/1200 Sample Parkway/);
ok('F4 the agenda and its minutes are one project, one step, closed by the minutes', pr1.filter(p => /1200 Sample Parkway/.test(p.address)).length === 1 && sp && sp.steps.length === 1 && sp.steps[0].status === 'approved with conditions', sp && sp.steps);
ok('F5 status: per place, the run log, the queue', Object.keys(st1.places).length === 6 && st1.runs.length === 1 && st1.runs[0].added === pr1.length && Array.isArray(st1.queue));
ok('F6 one in-CRM notice: 💬 post naming the estimator (never e-mail / text)', posts.length === 1 && posts[0].notify.length === 1 && posts[0].notify[0].e === 'est@example.com' && /Planning scan, week of 2026-12-07/.test(posts[0].text) && /Leads → 🏛 Planning pipeline/.test(posts[0].text), posts);
const n1 = FETCHED.length;
const r1b = await FN.run({ only: ONLY, gapMs: 0, budgetMs: 600000, final: true });
ok('F7 run again the same week: final minutes not fetched again, nothing added or changed, no second notice', r1b.ok && r1b.added === 0 && r1b.updated === 0 && posts.length === 1 && FETCHED.slice(n1).filter(u => /Minutes\/_12012026/.test(u)).length === 0, Object.assign({}, r1b, { stats: 0 }));
WEEK = 2; NOW += 7 * 864e5;
const r2 = await FN.run({ only: ONLY, gapMs: 0, budgetMs: 600000, final: true, fresh: true });
const pr2 = KV.get(PS.K.PROJECTS), nash = pr2.find(p => /5100 Sample Boulevard/.test(p.address));
ok('F8 week 2: Nashville\'s item now approved — same record, its step updated, no duplicate', r2.ok && pr2.length === pr1.length && nash.steps.length === 1 && nash.steps[0].status === 'approved' && r2.updated >= 1, nash && nash.steps);
ok('F9 week 2 notice (a new week: one more post)', posts.length === 2 && /week of 2026-12-14/.test(posts[1].text));
KV.set(PS.K.STATUS, Object.assign(KV.get(PS.K.STATUS), { running: { at: new Date(NOW).toISOString(), by: 'x' } }));
ok('F10 a second scan while one runs is refused (the lock)', (await FN.run({ only: ONLY, gapMs: 0 })).busy === true);
const stx = KV.get(PS.K.STATUS); delete stx.running; KV.set(PS.K.STATUS, stx);

/* ── G. the CRM's calls ── */
const call = async (body, who) => { const r = await T.staffAction(body, who, {}); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const ADM = { ok: true, admin: true, email: 'admin@example.com', name: 'Demo Admin' }, EST = { ok: true, email: 'est@example.com', name: 'Demo Estimator', role: '' }, OFF = { ok: true, office: true, email: 'office@example.com' }, PM = { ok: true, email: 'pm@example.com', role: 'Project Manager' };
ok('G1 the PM (no admin / office / estimator role) gets 403', (await call({ action: 'list' }, PM)).code === 403);
const gl = await call({ action: 'list' }, EST);
ok('G2 an estimator lists the projects (not allowed to edit sources)', gl.code === 200 && gl.b.items.length === pr2.length && gl.b.canEdit === false && gl.b.role === 'estimator');
ok('G3 an estimator may not change a source or start a scan', (await call({ action: 'source-set', id: 'tn-memphis', platform: 'page', url: 'https://example.gov/x' }, EST)).code === 403 && (await call({ action: 'run' }, EST)).code === 403);
ok('G4 source-set: https only, a known jurisdiction, the site name read from the address', (await call({ action: 'source-set', id: 'tn-memphis', platform: 'page', url: 'http://example.gov/x' }, ADM)).code === 400
  && (await call({ action: 'source-set', id: 'tn-memphis', platform: 'legistar', url: 'https://memphis.legistar.com/Calendar.aspx' }, OFF)).b.source.client === 'memphis'
  && (await call({ action: 'source-set', id: 'nowhere', platform: 'page', url: 'https://example.gov/x' }, ADM)).code === 400);
const gc = await call({ action: 'coverage' }, EST);
ok('G5 coverage: totals in the radius, covered + not covered, the admin\'s source shown as manual, last scanned', gc.code === 200 && gc.b.totals.inRadius === P.places.length && gc.b.totals.covered + gc.b.totals.uncovered === gc.b.totals.inRadius && gc.b.rows.find(r => r.id === 'tn-memphis').manual && !!gc.b.rows.find(r => r.id === 'tn-collierville').at);
const key = nash.key;
ok('G6 Make a lead / Not for us / Bring back (kept, never purged)', (await call({ action: 'set-state', key, state: 'lead', leadId: 'LPLN_x' }, EST)).b.item.leadId === 'LPLN_x' && (await call({ action: 'set-state', key, state: 'archived' }, EST)).b.item.state === 'archived'
  && KV.get(PS.K.PROJECTS).some(p => p.key === key) && (await call({ action: 'set-state', key, state: 'new' }, EST)).b.item.state === 'new' && (await call({ action: 'set-state', key: 'nope', state: 'lead' }, EST)).code === 404);
ok('G7 Scan now (admin / office) hands off to the background function', (await call({ action: 'run' }, ADM)).code === 200 && kicked.length === 1);
const ts = String(Date.now());
ok('G8 the background hand-off must be signed', T.handoffOk({ 'x-ps-ts': ts, 'x-ps-sig': T.sig(ts) }) && !T.handoffOk({ 'x-ps-ts': ts, 'x-ps-sig': 'f'.repeat(64) }) && (await FN.backgroundHandler({ httpMethod: 'POST', headers: {}, body: '{}' })).statusCode === 401);
await call({ action: 'source-set', id: 'tn-memphis' }, ADM);   /* back to the built-in */

/* ── H. routing ── */
const kd = RT.KINDS.find(k => k.id === 'planning_scan');
ok('H1 the notice kind is in the CRM only, estimators by default', kd && kd.crmOnly && kd.def === 'estimators');
const rr = RT.route('planning_scan', { settings: {}, estimators: ['e@example.com'], admins: ['a@example.com'], office: ['o@example.com'] }), rr0 = RT.route('planning_scan', { settings: {}, estimators: [], admins: ['a@example.com'], office: ['o@example.com'] });
ok('H2 estimators get it; nobody with the role → the admins; never e-mail or push', rr.crm.join() === 'e@example.com' && rr.to.length === 0 && rr.push.length === 0 && rr0.crm.join() === 'a@example.com', [rr, rr0]);

/* ── J. PLANSCAN2: the State Building Commission, STREAM, Mississippi PPRB; Memphis-area MS / AR first ── */
const ST = L('_lib/planscan-state.js');
const SBC_TEXT = ['State Building Commission – January 14, 2027 Page 2 of 9', 'CONSENT AGENDA', '1. Agency: University of Memphis', 'Project Title: Sample Hall Renovation', 'SBC Project No: 367/999-01-2027',
  'Requested Action: Approval of a project and proceeding with the process to select a designer', '', 'DEPARTMENT OF GENERAL SERVICES', '', 'Sample Park, Jackson, Madison County, Tennessee', '',
  'Requested Action: Approval of a project and proceeding with the process to select a designer', '', 'Project Title: Region 1 New Sample Lake Concession Building', '',
  'Project Description: Demolition of the existing concession building and construction of a new one.', '', 'SBC Number: 220/999-01-2026', '', 'Total Project Budget: $1,250,000.00', '',
  'Previous Action:', 'Date Meeting Action', '08/13/2026 SBC Approved project and to select a designer', '', 'DEPARTMENT OF GENERAL SERVICES', '', '100 Example Street, Knoxville, Knox County, Tennessee', '',
  'Requested Action: Approval of a project and proceeding with the process to select a designer', '', 'Project Title: Knoxville Sample Office', '', 'SBC Number: 529/999-02-2026', '',
  'DEPARTMENT OF GENERAL SERVICES', '', 'Sample Plaza, Memphis, Shelby County, Tennessee', '', 'Requested Action: Approval of a lease', '', 'Project Title: Sample Office Lease', '', 'SBC Number: 529/999-03-2026'].join('\n');
const si = ST.sbcItems(SBC_TEXT), sp2 = ST.sbcProjects(si, { kind: 'agenda', body: 'State Building Commission', date: '2027-01-14', url: 'https://x.example/sbc.pdf', title: 'SBC' });
ok('J1 SBC agenda: consent line + full write-up read; Knoxville (outside 150 mi) and a lease dropped', si.length === 4 && sp2.length === 2 && sp2.some(p => p.name === 'Sample Hall Renovation' && p.placeName === 'Memphis' && p.owner === 'University of Memphis')
  && sp2.some(p => p.caseNos[0] === '220/999-01-2026' && p.placeName === 'Jackson' && p.budget === 1250000 && p.step.step === 'Project approved – designer to be selected' && /2026-08-13 SBC Approved project/.test(p.desc)), sp2.map(p => [p.name, p.placeName, p.step.step]));
const SB_HTML = '<div class="accordion-item"><h2><button class="accordion-button">220/999-01-2026 - Region 1 New Sample Lake Concession Building</button></h2><div>Project: Region 1 New Sample Lake Concession Building Region 1 - West Jackson, Madison County, Tennessee SBC Project No. 220/999-01-2026 Designer: Example Design Group, Inc. Contact: Pat Sample Phone: (555) 555-0100 E-Mail: pat@example.com Description: New concession building. Pre-Bid: At the site Thursday, January 7, 2027 10:00 AM CT Bid Opening: Thursday, January 28, 2027 11:00 AM CT</div></div>';
const sb = ST.streamProjects(require(path.join(build, 'netlify/functions/bid-watch.js'))._test.parseAccordion(SB_HTML, ST.STREAM_PAGE, {}));
ok('J2 STREAM bid ad → "Out for bid", bids due, the designer; no contact name / phone / e-mail kept', sb.length === 1 && sb[0].step.step === 'Out for bid' && sb[0].nextHearing === '2027-01-28' && sb[0].architect === 'Example Design Group, Inc.' && !/Pat Sample|555|@/.test(JSON.stringify(sb[0])), sb);
const one2 = PS.merge(PS.merge([], sp2, '2027-01-15T09:00:00Z').list, sb, '2027-01-22T09:00:00Z');
const lake = one2.list.filter(p => /Sample Lake/.test(p.name));
ok('J3 the SBC approval and the later STREAM bid are ONE record (same SBC number): approved → out for bid', lake.length === 1 && lake[0].steps.length === 2 && lake[0].steps[1].step === 'Out for bid' && one2.updated.length === 1, lake.map(p => p.steps));
const PPRB = ['VI. DFA Bureau of Building, Grounds and Real Property Management (BOB/RPM)', 'A. Consideration of Contracts for Project Professionals', '1. Using Agency: University of Mississippi', 'Project Number: GS# 107- 999',
  'Title: Sample Science Building', 'Location: Oxford, Mississippi', 'Budget: $22,000,000.00', 'Professional: Example Architects, P.A.', 'Scope: New 60,000 square feet science building.', 'Staff Recommendation: BOB recommends PPRB approval.'].join('\n');
const ms = ST.msProjects(ST.msItems(PPRB), { body: 'Mississippi Public Procurement Review Board', date: '2026-12-02', url: 'https://x.example/pprb.pdf', title: 'PPRB' });
ok('J4 Mississippi PPRB: the Bureau of Building designer contract (GS#, town, budget, professional, size)', ms.length === 1 && ms[0].placeName === 'Oxford' && ms[0].budget === 22000000 && ms[0].architect === 'Example Architects, P.A.' && ms[0].size.sqft === 60000 && PS.keysOf(ms[0]).indexOf('msgs:107-999') >= 0, ms);
ok('J5 SBC / ESC agenda page → its PDFs (other commissions skipped)', ST.sbcDocs('<a href="/content/dam/tn/statearchitect/agenda-minutes/JanSBC27_Agenda.pdf">January 14, 2027-SBC</a><a href="/content/dam/tn/statearchitect/scc/Agenda.pdf">September 15, 2026-SCC</a>', ST.AGENDA_PAGE, 'agenda').map(d => d.date + ' ' + d.body).join() === '2027-01-14 State Building Commission');
const KV_SAVED = new Map(KV), NOW_SAVED = NOW;   /* section I shows the F/G data */
KV.clear(); posts.length = 0; told.clear(); NOW = Date.parse('2027-01-18T09:00:00Z');
const realFetch = D.fetch; FETCHED.length = 0;
D.fetch = async (u, o) => {
  if (u === ST.AGENDA_PAGE) return resp(200, '<a href="/content/dam/tn/statearchitect/agenda-minutes/JanSBC27_Agenda.pdf">January 14, 2027-SBC</a>', 'text/html');
  if (/JanSBC27_Agenda\.pdf/.test(u)) return resp(200, pdf(SBC_TEXT.split('\n').filter(Boolean)), 'application/pdf');
  if (u === ST.MINUTES_PAGE) return resp(200, '<p>none yet</p>', 'text/html');
  if (u === ST.MS_PPRB_PAGE) return resp(200, '<a href="/sites/default/files/PPRB%20Home/Agendas/2027/January%20Agenda%202027-01-06.pdf">January 2027</a>', 'text/html');
  if (/PPRB.*January/.test(decodeURIComponent(u))) return resp(200, pdf(PPRB.split('\n')), 'application/pdf');
  if (u === ST.STREAM_PAGE) return resp(200, SB_HTML, 'text/html');
  if (/robots\.txt$/.test(u)) return resp(404, '');
  return realFetch(u, o);
};
const rs = await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const prs = KV.get(PS.K.PROJECTS) || [], sts = KV.get(PS.K.STATUS) || {};
const lk = prs.find(p => /Sample Lake/.test(p.name));
ok('J6 run(): the state pass reads the SBC agenda, the PPRB agenda and STREAM; the lake project has both steps', rs.ok && sts.state && sts.state.ok !== false && sts.stateWeek && !!lk && lk.steps.length === 2 && prs.some(p => /Sample Science Building/.test(p.name)) && prs.some(p => /Sample Hall/.test(p.name)), { rs: Object.assign({}, rs, { stats: 0 }), state: sts.state, names: prs.map(p => p.name), lake: lk && lk.steps });
D.fetch = realFetch;
const prioCov = PS.coverage({}), prioIds = PS.PRIORITY.filter(id => prioCov.some(p => p.id === id));
ok('J7 the Memphis-area MS / AR list: every id is a real place in the radius', prioIds.length === PS.PRIORITY.length, PS.PRIORITY.filter(id => prioIds.indexOf(id) < 0));
KV.clear(); FETCHED.length = 0;
await FN.run({ gapMs: 0, budgetMs: 1, fresh: true });   /* no time: nothing read, the week's queue is just written */
const q = (KV.get(PS.K.STATUS) || {}).queue || [], firstBig = q.indexOf('tn-nashville');
ok('J8 the weekly queue starts with Bartlett, Tipton and Fayette (owner 12/27), then the covered MS / AR places next to Memphis (before Nashville)', q.length > 50 && PS.PRIORITY.filter(id => prioCov.find(p => p.id === id && p.covered)).every(id => q.indexOf(id) >= 0 && q.indexOf(id) < firstBig) && q[0] === 'tn-bartlett' && q.indexOf('ms-co-desoto-county') < 10, q.slice(0, 8));
KV.clear(); KV_SAVED.forEach((v, k) => KV.set(k, v)); NOW = NOW_SAVED;

/* ── source hygiene ── */
const ui = fs.readFileSync(path.join(build, 'tools/planscan_block.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
ok('S1 the UI: no alert / confirm, no navy, no polling timer', !/\balert\(|\bconfirm\(|#0b1f3a|#1e3a8a|navy|setInterval/i.test(ui));
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok('S2 index.html carries the patch once; the patch script says "already patched"', html.split('<script id="gc-patch-planscan">').length === 2 && /already patched/.test(execFileSync('python3', [path.join(build, 'tools/patch_PLANSCAN.py')], { cwd: build }).toString()));

/* ── I. the CRM in the browser ── */
const HARN = process.env.PLANSCAN_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_PS.mjs';
if (!fs.existsSync(HARN) || process.env.PLANSCAN_NO_UI) console.log('SKIP I (no browser harness here)');
else {
  const { computer, signIn, sleep, cset, resetCloud, onFn, ACCOUNTS } = await import(HARN);
  const acct = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
  const ADMIN_E = acct('u-wesley'), EST_E = acct('u-sbiffle'), PM_E = acct('u-pm');
  const SHOTS = process.env.PLANSCAN_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  resetCloud();
  const now = new Date().toISOString();
  cset('users', [{ id: 'u1', name: ACCOUNTS[ADMIN_E].name, email: ADMIN_E, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo Estimator', email: EST_E, role: 'Estimator', active: true }, { id: 'u5', name: 'Demo PM', email: PM_E, role: 'Project Manager', active: true }]);
  cset('leads', [{ id: 'L0', name: 'Existing Demo Lead', company: 'Existing Demo Lead', type: 'Commercial', status: 'new', updatedAt: now }]);
  const ITEMS = JSON.parse(JSON.stringify(KV.get(PS.K.PROJECTS)));
  const STATUS = { week: '2026-12-14', lastRun: now, left: 0, runs: [{ at: now, places: 6, docs: 9, added: 0, updated: 1 }], weekAdded: 6, weekUpdated: 1 };
  const COV = JSON.parse((await T.staffAction({ action: 'coverage' }, ADM, {})).body);
  onFn('plan-scan', ({ body: b }) => {
    b = b || {};
    if (b.action === 'list') return { ok: true, items: ITEMS, counts: {}, canEdit: true, role: 'admin', metros: P.metros, status: STATUS, aiReady: true };
    if (b.action === 'coverage') return COV;
    if (b.action === 'set-state') { const x = ITEMS.find(y => y.key === b.key); if (!x) return { ok: false, error: 'gone' }; x.state = b.state; if (b.leadId) x.leadId = b.leadId; return { ok: true, item: x }; }
    if (b.action === 'run') return { ok: true, started: true };
    return { ok: false, error: 'Bad request' };
  });
  const st = C => C.ev(() => window._gcPlanScan.state());
  const tap = (C, sel) => C.ev(q => { const b = document.querySelector(q); if (b) b.click(); return !!b; }, sel);   /* the app's own banners can sit over a card */
  const A = await computer(ADMIN_E, { build, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await signIn(A, ADMIN_E, 15000); await sleep(4000);
  await A.ev(() => window._setView('leads')); await sleep(2500);
  ok('I1 admin: Leads has the 🏛 Planning pipeline button', await A.ev(() => !!document.querySelector('[data-gcl-v="planning"]')));
  await tap(A, '[data-gcl-v="planning"]'); await sleep(2000);
  const s1 = await st(A);
  ok('I2 the pipeline shows the projects (new ones)', s1.mounted && s1.items === ITEMS.length && s1.shown === ITEMS.filter(x => x.state === 'new').length && !s1.err, s1);
  const c3 = await A.ev(() => [...document.querySelectorAll('#gc-ps .card')].map(c => ({ tl: !!c.querySelector('.tl'), mi: /area, \d+ mi(?![a-z])/.test(c.textContent), link: !!c.querySelector('a[href^="https://"]') })));
  ok('I3 each card: place + metro + miles, step timeline, a link', c3.length === s1.shown && c3.every(x => x.tl && x.mi && x.link), c3);
  if (SHOTS) await A.page().screenshot({ path: SHOTS + '/planscan_pipeline.png' });
  await A.page().selectOption('[data-ps-f="type"]', 'multifamily'); await sleep(600);
  const s2 = await st(A); ok('I4 filter by type (multifamily)', s2.shown === ITEMS.filter(x => x.type === 'multifamily' && x.state === 'new').length && s2.shown >= 1, s2);
  await A.page().selectOption('[data-ps-f="type"]', ''); await A.page().selectOption('[data-ps-f="metro"]', 'nashville'); await sleep(600);
  const s3 = await st(A); ok('I5 filter by metro (Nashville)', s3.shown === ITEMS.filter(x => x.metro === 'nashville' && x.state === 'new').length && s3.shown >= 1, s3);
  await A.page().selectOption('[data-ps-f="metro"]', ''); await A.page().selectOption('[data-ps-f="size"]', 'u100'); await sleep(600);
  const s4 = await st(A); ok('I6 filter by size (100+ units)', s4.shown === ITEMS.filter(x => x.state === 'new' && ((+x.size.units || 0) >= 100 || (+x.size.lots || 0) >= 100)).length && s4.shown >= 1, s4);
  await A.page().selectOption('[data-ps-f="size"]', ''); await sleep(500);
  const k0 = ITEMS.find(x => /1200 Sample Parkway/.test(x.address)).key;
  const tapped = await tap(A, '[data-ps-a="lead"][data-k="' + k0 + '"]'); await sleep(2500);
  const planLeads = () => A.ev(() => { let l = null; window._setLeads(p => { l = p; return p; }); return (l || []).filter(x => x.leadKind === 'Planning').map(x => ({ id: x.id, source: x.source, address: x.address, name: x.name, note: x.note })); });
  const ld = await planLeads();
  ok('I7 Make a lead: a normal CRM lead, source "Planning commission – <place>", the steps in its note', ld.length === 1 && /^Planning commission – /.test(ld[0].source) && ld[0].address === '1200 Sample Parkway' && /Steps:/.test(ld[0].note) && ITEMS.find(x => x.key === k0).state === 'lead', { tapped, ld, item: ITEMS.find(x => x.key === k0).state });
  await A.ev(k => window._gcPlanScan.makeLead(k), k0); await sleep(800);
  ok('I8 never a second lead for the same project', (await planLeads()).length === 1);
  const k1 = ITEMS.find(x => /Mockingbird/.test(x.address)).key;
  await tap(A, '[data-ps-a="arch"][data-k="' + k1 + '"]'); await sleep(1000);
  ok('I9 Not for us: archived (kept), gone from the new list', ITEMS.find(x => x.key === k1).state === 'archived' && !(await A.ev(k => !!document.querySelector('#gc-ps [data-ps-a="arch"][data-k="' + k + '"]'), k1)));
  await tap(A, '[data-ps-a="cov"]'); await sleep(1500);
  ok('I10 the coverage panel: totals, covered / not covered rows', await A.ev(() => { const c = document.getElementById('gc-ps-cov'); return !!c && /covered/i.test(c.textContent) && c.querySelectorAll('tr').length > 5; }));
  if (SHOTS) await A.page().screenshot({ path: SHOTS + '/planscan_coverage.png' });
  ok('I11 no page errors, no alert / confirm dialogs', errs.length === 0 && A.dialogs.length === 0, errs.concat(A.dialogs));
  await A.close();
  const E = await computer(EST_E, { build, viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await signIn(E, EST_E, 15000); await sleep(6000); await E.page().waitForLoadState('load').catch(() => {});
  await E.ev(() => window._setView('leads')); await sleep(2500);
  const estSees = await E.ev(() => ({ btn: !!document.querySelector('[data-gcl-v="planning"]'), can: window._gcPlanScan.canSee() }));
  ok('I12 an estimator (by role) sees it', estSees.can === true && estSees.btn === true, estSees);
  if (estSees.btn && SHOTS) { await tap(E, '[data-gcl-v="planning"]'); await sleep(1500); await E.page().screenshot({ path: SHOTS + '/planscan_estimator.png' }); }
  await E.close();
  const M = await computer(PM_E, { build, viewport: { width: 1280, height: 900 } });
  await signIn(M, PM_E, 15000); await sleep(6000); await M.page().waitForLoadState('load').catch(() => {});
  ok('I13 a PM (no admin / office / estimator role) does not', (await M.ev(() => window._gcPlanScan.canSee())) === false);
  await M.close();
}

const fails = R.filter(x => !x).length;
console.log((fails ? 'FAILED ' : 'ALL PASS ') + (R.length - fails) + '/' + R.length);
process.exit(fails ? 1 : 0);
