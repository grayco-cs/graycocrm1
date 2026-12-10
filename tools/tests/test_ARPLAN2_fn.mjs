// test_ARPLAN2_fn.mjs <build-dir> — patch ARPLAN2, node only. Arkansas's OTHER state building projects before they are bid (prisons,
// parks, Human Services, the National Guard, Agriculture …): the Division of Building Authority's monthly report to the Legislative
// Council (its scanned "Design Review" table, read by OCR) and the Legislative Council's Review Subcommittee / PEER reports (text).
// Fixtures (tools/tests/fixtures/arplan2), saved 12/10/2026: the ALC past-meetings page and the DBA Forms page (page chrome removed);
// what the OCR read from the Nov / Oct / Jun 2026 DBA reports (people's names in the firm column replaced by invented ones); the text
// our PDF reader got from the Nov / Oct Review Subcommittee reports (to the end of the construction contracts) and the Nov PEER report
// (legislators' names replaced). NO OCR runs here: the OCR step is a fake, and a synthetic ruled page tests the table reader.
//   A. the ALC page → each meeting's Review / PEER / DBA PDFs; the DBA page → the newest report; fiscal-year months
//   B. DBA Nov: the four State Reviews (Gould, Pine Bluff, Conway, Little Rock); OCR slips put right only where safe; no person's name
//   C. DBA Oct (no project-number border; misread headings): Camp Robinson / Fort Chaffee / a state park placed; vague places dropped
//   D. DBA Jun: a misread town next to "AR" found; "Delta Heritage Trail" is not the town of Hermitage
//   E. Review Subcommittee / PEER: methods of finance (colleges' towns), designer contracts (parks, A-State); on-call, several-park,
//      builder's and no-town items skipped; non-building appropriations skipped
//   F. the OCR reader on a synthetic scanned page: the page turned, a crooked scan, a faint left border, words put in their cells
//   G. run(): robots.txt first, sas.arkansas.gov's Crawl-delay kept, at most two OCRs a pass, each PDF OCR'd once (its words cached),
//      a re-read uses the cached words, nothing written but the planning tables
import path from 'path'; import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FX = path.join(BUILD, 'tools/tests/fixtures/arplan2'), fx = n => fs.readFileSync(path.join(FX, n), 'utf8'), fj = n => JSON.parse(fx(n));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const L = p => require(path.join(BUILD, 'netlify/functions', p));
const PS = L('_lib/planscan.js'), ST = L('_lib/planscan-state.js'), PI = L('_lib/pdfimg.js'), OCR = L('_lib/dbaocr.js'), FN = L('plan-scan.js'), D = FN._test.D;
const dba = month => ({ kind: 'agenda', src: 'dba', month, date: month + '-28', body: 'Arkansas Division of Building Authority', url: 'https://arkleg.state.ar.us/x.pdf', title: 'DBA monthly report' });
const dbaRun = (file, month) => ST.dbaProjects(ST.dbaItems(fj(file)), dba(month));
const PEOPLE = /Pat Sample|Sam Example|Lee Example|Senator|Representative/;

/* ── A ── */
const al = ST.alcDocs(fx('alc_meetings.html'), ST.AR_ALC_PAGE), nov = al.filter(d => d.meeting === '2026-11-20');
ok('A1 the ALC meetings page → each meeting\'s Review Subcommittee, PEER and DBA reports, dated by the meeting', al.length >= 30 && nov.length === 3 && ['alcrev', 'peer', 'dba'].every(k => nov.some(d => d.src === k))
  && al.every(d => /^https:\/\/arkleg\.state\.ar\.us\/Home\/FTPDocument\?path=/.test(d.url) && !/&#x|&amp;| /.test(d.url)) && !al.some(d => /Admin.Rules|Revenue|Inmate|Investments/i.test(decodeURIComponent(d.url))), al.map(d => d.meeting + ' ' + d.src));
const nd = nov.find(d => d.src === 'dba');
ok('A2 a DBA report is dated by the month it covers ("FY27 Nov" → Nov 2026; "FY26 June" → Jun 2026; the fiscal year starts in July)', nd.month === '2026-11' && nd.date === '2026-11-30' && ST.fyMonth('Report.ALC.FY26 June') === '2026-06' && ST.fyMonth('FY27 July') === '2026-07' && ST.fyMonth('FY26.Jan') === '2026-01', [nd, ST.fyMonth('FY26 June')]);
const dd = ST.dbaDocs(fx('dba_forms.html'), ST.AR_DBA_PAGE);
ok('A3 the DBA Forms & Resources page → its "Monthly Report" PDF (the quarterly real-estate report is not it)', dd.length === 1 && /SAS-DBA-Monthly-ALC-Report-FY27-Nov\.pdf$/.test(dd[0].url) && dd[0].month === '2026-11' && dd[0].src === 'dba', dd);

/* ── B ── */
const b = dbaRun('dba_ocr_2026-11.json', '2026-11'), bn = n => b.find(p => p.caseNos[0] === 'DBA ' + n) || {};
ok('B1 Nov State Reviews: four projects in four places (Varner Unit → Gould; Pine Bluff; Conway; Little Rock)', b.length === 4 && bn(4802602).placeName === 'Gould' && bn(4802615).placeName === 'Pine Bluff' && bn(7102712).placeName === 'Conway' && bn(7102713).placeName === 'Little Rock' && b.every(p => p.st === 'AR' && p.src === 'dba'), b.map(p => [p.caseNos, p.placeName]));
const hv = bn(7102713);
ok('B2 the HVAC job: title, agency (OCR\'s "Department of - Human Servicas" put right), cost, area, firm, street, the step', hv.name === 'Replacement of Rooftop HVAC Units at Donaghey South' && hv.owner === 'Department of Human Services' && hv.budget === 5300000 && hv.size.sqft === 158000
  && hv.architect === 'Lockeby & Associates' && hv.address === '700 Main St' && hv.step.step === 'Design review (DBA)' && hv.step.status === 'under review' && /Read by OCR/.test(hv.desc) && /Public Bid/.test(hv.desc), hv);
ok('B3 nothing invented: a building area of "1" is no size; "Carrection" read as Correction; no person in the firm column kept', !Object.keys(bn(4802602).size).length && bn(4802602).owner === 'Department of Correction' && bn(4802615).architect === '' && !PEOPLE.test(JSON.stringify(b)), b.map(p => [p.owner, p.architect, p.size]));

/* ── C ── */
const c = dbaRun('dba_ocr_2026-10.json', '2026-10'), cn = t => c.find(p => t.test(p.name)) || {};
ok('C1 Oct (the left border faint, headings misread "Canstr. Cast"): ten projects, the cost column still found', c.length === 10 && cn(/State Data Center/).budget === 1250000 && cn(/MAC Building/).budget === 1698415 && cn(/MAC Building/).placeName === 'Little Rock', c.map(p => [p.name, p.budget, p.placeName]));
ok('C2 Camp Robinson → North Little Rock, Fort Chaffee → Fort Smith, Historic Washington State Park → Washington', /North Little Rock/.test(cn(/16504 Barracks/).placeName) && cn(/CMTC 1524/).placeName === 'Fort Smith' && cn(/Sara Duke Williams/).placeName === 'Washington', c.map(p => p.placeName));
ok('C3 "Approval to Bid" + Closed → approved to bid; "Waiting for Responses" → under review', cn(/State Data Center/).step.status === 'approved to bid' && cn(/16504 Barracks/).step.status === 'under review', c.map(p => p.step.status));
ok('C4 a misspelt park ("lacksanport State park") and "Eastern Arkansas" name no place → left out; a person named with the firm is dropped', !c.some(p => /Jacks|AWIN/.test(p.name)) && cn(/Quachita River/).architect === 'WDD Architects' && cn(/State Data Center/).architect === 'Petit & Pettit Consulting Engineers' && !PEOPLE.test(JSON.stringify(c)), c.map(p => p.architect));

/* ── D ── */
const d = dbaRun('dba_ocr_2026-06.json', '2026-06');
ok('D1 Jun: "UTTLE ROCK, AR." (a misread Little Rock next to AR) is found; Dierks, Wrightsville, Jonesboro too', (d.find(p => p.caseNos[0] === 'DBA 4002601') || {}).placeName === 'Little Rock' && d.some(p => p.placeName === 'Dierks') && d.some(p => p.placeName === 'Wrightsville') && d.some(p => p.placeName === 'Jonesboro'), d.map(p => [p.caseNos[0], p.placeName]));
ok('D2 "Delta Heritage Trail State Park" is not Hermitage (a near spelling only counts next to "AR"); "Army Navy Hospital" names no town', !d.some(p => /Yancopin|Army Navy/.test(p.name)) && !d.some(p => p.placeName === 'Hermitage'), d.map(p => p.name));
ok('D3 a person (a PE) given as the designer is not kept', !PEOPLE.test(JSON.stringify(d)) && (d.find(p => p.caseNos[0] === 'DBA 4002601') || {}).architect === '');

/* ── E ── */
const rv = (f, src, date) => { const doc = { kind: 'minutes', src, date, body: 'ALC', url: 'https://arkleg.state.ar.us/r.pdf', title: 'r' }; return ST.alcProjects(ST.alcItems(fx(f), doc), doc); };
const e = rv('review_2026-11.txt', 'alcrev', '2026-11-20'), en = t => e.find(p => t.test(p.name)) || {};
ok('E1 Nov methods of finance: Arkansas Tech ×4 → Russellville, ASU Mid-South → West Memphis, A-State → Jonesboro, UAMS → Little Rock, with the amount', e.filter(p => p.placeName === 'Russellville').length === 4 && en(/Marion Berry/).placeName === 'West Memphis' && en(/Fowler Center/).placeName === 'Jonesboro'
  && en(/Inpatient MRI/).placeName === 'Little Rock' && en(/Dean Hall Roof/).budget === 700000 && en(/Dean Hall Roof/).step.step === 'Funding reviewed (ALC)', e.map(p => [p.name, p.placeName, p.budget]));
ok('E2 designer contracts: A-State\'s CREST Center (Fennell Purifoy Architects), Queen Wilhelmina State Park → Mena, Historic Washington → Washington', en(/^CREST Center$/).placeName === 'Jonesboro' && /FENNELL PURIFOY ARCHITECTS/.test(en(/^CREST Center$/).architect) && en(/Queen Wilhelmina/).placeName === 'Mena'
  && en(/Historic Washington/).placeName === 'Washington' && en(/^CREST Center$/).step.step === 'Designer hired (ALC review)', e.filter(p => p.step.step !== 'Funding reviewed (ALC)').map(p => [p.name, p.placeName, p.architect]));
ok('E3 skipped: on-call "various projects" contracts, a contract naming several parks, a builder\'s A101 contract, mine reclamation (no building)', !e.some(p => /various|on-call|Mississippi River|Alumni Hall|Charter Field|Stryton|Campus repairs/i.test(p.name + p.desc.slice(0, 300))), e.map(p => p.name));
const e2 = rv('review_2026-10.txt', 'alcrev', '2026-10-16'), pe = rv('peer_2026-11.txt', 'peer', '2026-11-20');
ok('E4 Oct: UA Fayetteville\'s $25M Maple Hill conversion; the National Guard\'s designer contracts name no town → left out', e2.length === 1 && e2[0].placeName === 'Fayetteville' && e2[0].budget === 25000000, e2.map(p => [p.name, p.placeName]));
ok('E5 PEER: Southern Arkansas University Tech\'s facilities appropriation → Camden; grants, vehicles, pay plans skipped; no legislator kept', pe.length === 1 && pe[0].placeName === 'Camden' && pe[0].step.step === 'Appropriation request (ALC-PEER)' && !PEOPLE.test(JSON.stringify(e.concat(e2, pe))), pe.map(p => [p.name, p.placeName]));

/* ── F. the OCR reader on a synthetic scanned page (the OCR itself faked) ── */
function page(){
  /* a 1-bit "landscape" page 1100 × 850: a marker where its title is, a 4-column × 3-row table (faint left border), drawn turned 90°
     counter-clockwise (as the scanner stores the report's design-review page) and 0.4° crooked */
  const W = 1100, H = 850, px = new Uint8Array(W * H).fill(255), set = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = 0; };
  for (let y = 20; y < 60; y++) for (let x = 20; x < 120; x++) set(x, y);   /* the "title" */
  const xs = [60, 300, 540, 780, 1020], ys = [150, 200, 280, 360];
  ys.forEach(y => { for (let x = xs[0]; x <= xs[4]; x++) for (let t = 0; t < 3; t++) set(x, y + t + Math.round(x * 0.007)); });
  xs.forEach((x, i) => { for (let y = ys[0]; y <= ys[3] + 8; y++) for (let t = 0; t < 3; t++) if (i || y % 9 < 5) set(x + t - Math.round(y * 0.007), y + Math.round(x * 0.007)); });
  const turned = PI.rotate({ w: W, h: H, px }, 270), rb = Math.ceil(turned.w / 8), bits = Buffer.alloc(rb * turned.h);
  for (let y = 0; y < turned.h; y++) for (let x = 0; x < turned.w; x++) if (turned.px[y * turned.w + x] > 127) bits[y * rb + (x >> 3)] |= 0x80 >> (x & 7);
  const img = zlib.deflateSync(bits), objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Rotate 0 /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>'];
  let out = Buffer.from('%PDF-1.4\n', 'latin1');
  objs.forEach((o, i) => { out = Buffer.concat([out, Buffer.from((i + 1) + ' 0 obj\n' + o + '\nendobj\n', 'latin1')]); });
  out = Buffer.concat([out, Buffer.from('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + turned.w + ' /Height ' + turned.h + ' /BitsPerComponent 1 /ColorSpace /DeviceGray /Filter /FlateDecode /Length ' + img.length + ' >>\nstream\n', 'latin1'), img, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
  return Buffer.concat([out, Buffer.from('5 0 obj\n<< /Length 30 >>\nstream\nq 612 0 0 792 0 0 cm /Im1 Do Q\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1')]);
}
const P = page(), pg = PI.pages(P);
ok('F1 the page picture is found and decoded (1-bit Flate; the first page tree, its /Rotate)', pg.length === 1 && pg[0].img && pg[0].img.w === 850 && pg[0].img.h === 1100 && PI.gray(pg[0].img).px.length === 850 * 1100, pg.map(p => p.img && [p.img.w, p.img.h, p.img.filter]));
const calls = [];
const fake = async (img, o) => {
  const hd = img.slice(0, 20).toString('latin1').split(/\s+/), w = +hd[1], h = +hd[2], px = img.slice(img.length - w * h); calls.push({ psm: o.psm, w, h });
  if (o.psm === 6) { let n = 0; for (let y = 10; y < Math.min(h, 30); y++) for (let x = 10; x < 60; x++) if (px[y * w + x] < 128) n++; return { text: n > 200 ? 'III. Division of Building Authority – Design Review   State Reviews' : 'Lease Number', words: [] }; }
  /* the table (twice the size): one word in the middle of each cell, as the OCR would place it */
  const cols = [180, 420, 660, 900].map(x => (x - 56) * 2), rows = [175, 240, 320].map(y => (y - 146 + 4) * 2), T = [['Project Number', 'Agency Name', 'Project Type', 'Project Title'], ['4802699', '480 - Department of Carrection', 'Public Bid', 'Sample Barracks Roof'], ['9752699', '975 - Military Department', 'Other', 'Sample Armory HVAC']];
  const words = []; T.forEach((r, i) => r.forEach((t, j) => t.split(' ').forEach((wd, k) => words.push({ text: wd, x0: cols[j] - 60 + k * 30, x1: cols[j] - 40 + k * 30, y0: rows[i] - 8, y1: rows[i] + 8 }))));
  return { text: '', words };
};
const fr = await OCR.read(P, { ocr: fake });
ok('F2 the title found by reading the top of the page turned each way; the table\'s lines found through the crooked scan and the faint left border', fr.ok && fr.pages.length === 1 && fr.header.join('|') === 'Project Number|Agency Name|Project Type|Project Title' && calls.filter(x => x.psm === 6).length <= 3 && calls.filter(x => x.psm === 11).length === 1, [fr, calls]);
ok('F3 each word lands in its cell: two rows, four columns', fr.pages[0] && fr.pages[0].rows.length === 2 && fr.pages[0].rows[0][0] === '4802699' && fr.pages[0].rows[1][3] === 'Sample Armory HVAC' && fr.pages[0].rows[0][1] === '480 - Department of Carrection', fr.pages);
const nr = await OCR.read(Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'), { ocr: fake }), np = await OCR.read(Buffer.from('not a pdf'), { ocr: fake });
ok('F4 a PDF with no page picture / not a PDF → a plain error, never a throw', nr.ok === false && !!nr.error && np.ok === false && np.error === 'not a PDF', [nr, np]);

/* ── G. run() ── */
function pdf(lines){
  const body = 'BT /F1 11 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'];
  let out = '%PDF-1.4\n'; objs.forEach((o, i) => { out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  return Buffer.from(out + 'trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
}
function resp(status, body, ct){ const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body)); return { status, headers: { get: k => (/content-type/i.test(k) ? ct || '' : /content-length/i.test(k) ? String(buf.length) : null) }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; }
const KV = new Map(), FETCHED = [], SLEPT = [], OCRED = []; let NOW = Date.parse('2026-12-10T09:00:00Z');
const FAKE_OCR = { Nov: 'dba_ocr_2026-11.json', Oct: 'dba_ocr_2026-10.json' };
Object.assign(D, {
  fetch: async (u) => { FETCHED.push(u); const x = new URL(u), q = decodeURIComponent(x.search).replace(/\+/g, ' ');
    if (x.pathname === '/robots.txt') return x.host === 'sas.arkansas.gov' ? resp(200, 'Crawl-delay: 10\nUser-agent: *\nDisallow: /?s=\nDisallow: /wp-json/\n') : x.host === 'arkleg.state.ar.us' ? resp(200, 'User-agent: *\nAllow: /\n') : resp(404, '');
    if (u === ST.AR_ALC_PAGE) return resp(200, fx('alc_meetings.html'), 'text/html');
    if (u === ST.AR_DBA_PAGE) return resp(200, fx('dba_forms.html'), 'text/html');
    if (x.host === 'arkleg.state.ar.us' && /FTPDocument/.test(x.pathname)) {
      if (/Review/.test(q) && /28069/.test(q)) return resp(200, pdf(fx('review_2026-11.txt').split('\n')), 'application/pdf');
      if (/Review/.test(q) && /28041/.test(q)) return resp(200, pdf(fx('review_2026-10.txt').split('\n')), 'application/pdf');
      if (/PEER/.test(q) && /28069/.test(q)) return resp(200, pdf(fx('peer_2026-11.txt').split('\n')), 'application/pdf');
      if (/PEER/.test(q)) return resp(200, pdf(['REPORT OF THE PEER SUBCOMMITTEE', 'A. Various Temporary Appropriation Requests', '1. Department of Labor - Meals - $1,000']), 'application/pdf');
      const m = /DBA.*FY27[ .](Nov|Oct|Sept)/.exec(q); if (m) return resp(200, Buffer.from('%PDF-1.4\n% fake scanned report ' + m[1] + '\n'), 'application/pdf');
      if (/Review/.test(q)) return resp(200, pdf(['REPORT OF THE REVIEW SUBCOMMITTEE', 'A. The Subcommittee Reviewed Various Methods of Finance (On File)']), 'application/pdf');
    }
    return resp(404, ''); },
  ocrRead: async (buf) => { const m = /fake scanned report (\w+)/.exec(buf.toString('latin1')); OCRED.push(m && m[1]);
    if (m && FAKE_OCR[m[1]]) return Object.assign(fj(FAKE_OCR[m[1]]), { ms: 4200 });
    return { ok: false, pages: [], header: [], ms: 9000, error: 'no design review page could be read (page 15 is a picture kind this reader cannot open)' }; },
  kvGet: async k => (KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null),
  kvCas: async (k, f) => { const cur = KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null; const n = await f(cur); if (n !== undefined) KV.set(k, n); return n; },
  now: () => NOW, sleep: async ms => { SLEPT.push(ms); NOW += ms; }, aiReady: () => false, ai: async () => { throw new Error('no AI in tests'); }, users: async () => [], post: async () => ({ ok: true }), routing: async () => ({}),
  once: async () => false, env: k => ({ SUPABASE_SERVICE_KEY: 'test-only-not-a-secret' }[k] || ''), isEstimator: async () => false, kick: async () => true });
const r1 = await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const prs = () => KV.get(PS.K.PROJECTS) || [], st = () => (KV.get(PS.K.STATUS) || {}).state || {};
const ia = u => FETCHED.indexOf(u);
ok('G1 robots.txt asked before each site\'s pages; the ALC page and the DBA Forms page read', ia('https://arkleg.state.ar.us/robots.txt') >= 0 && ia('https://arkleg.state.ar.us/robots.txt') < ia(ST.AR_ALC_PAGE) && ia('https://sas.arkansas.gov/robots.txt') >= 0 && ia('https://sas.arkansas.gov/robots.txt') < ia(ST.AR_DBA_PAGE)
  && st().sources.some(x => x.url === ST.AR_ALC_PAGE && x.ok) && st().sources.some(x => x.url === ST.AR_DBA_PAGE && x.ok), FETCHED.slice(0, 20));
ok('G2 sas.arkansas.gov\'s "Crawl-delay: 10" kept (10 s between its requests); the same month\'s report on both sites read once (the ALC copy)', SLEPT.some(ms => ms >= 9000) && !FETCHED.some(u => /SAS-DBA-Monthly/.test(u)), { slept: SLEPT.filter(x => x > 0), sas: FETCHED.filter(u => /sas\.arkansas/.test(u)) });
const dbaP = prs().filter(p => p.origin === 'dba'), revP = prs().filter(p => p.origin === 'alcrev'), peerP = prs().filter(p => p.origin === 'peer');
ok('G3 first pass: at most two reports OCR\'d (Nov, Oct); their projects stored; the Review and PEER reports\' projects stored', OCRED.length === 2 && OCRED.join() === 'Nov,Oct' && dbaP.length === 14 && revP.length >= 18 && peerP.length === 1 && (st().ocr || []).length === 2 && st().ocr.every(x => x.ok && x.ms === 4200), { ocr: OCRED, dba: dbaP.length, rev: revP.length, peer: peerP.length, state: st() });
const cache = KV.get(PS.K.CACHE) || {}, nk = Object.keys(cache).find(k => /FY27\+Nov/.test(k));
ok('G4 the OCR\'d words are cached with the PDF (per URL), the step reads "Design review (DBA)"', nk && cache[nk].ocr && cache[nk].ocr.pages[0].rows.length === 4 && cache[nk].n === 4 && /Design review \(DBA\)/.test((dbaP.find(p => p.caseNos.indexOf('DBA 7102713') >= 0) || {}).lastStep), nk && cache[nk]);
const f1 = FETCHED.length; await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const again = FETCHED.slice(f1).filter(u => /FTPDocument/.test(u));
ok('G5 the next pass: what was read is not fetched again; the September report (left for this pass) is tried once and its error kept', OCRED.length === 3 && OCRED[2] === 'Sept' && again.length === 1 && /Sept/.test(decodeURIComponent(again[0])) && (st().ocr || []).some(x => !x.ok && /cannot open/.test(x.error)), { again, ocr: OCRED, st: st().ocr });
await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
ok('G6 a third pass OCRs nothing (the September file is cached with why it could not be read)', OCRED.length === 3, OCRED);
await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000, reread: true });
ok('G7 a re-read uses the cached words: no second OCR of any report; the projects unchanged', OCRED.length === 3 && prs().filter(p => p.origin === 'dba').length === 14, OCRED);
ok('G8 no AI used; nothing written but the planning tables; no person\'s name stored', r1.ai === 0 && [...KV.keys()].every(k => /^gc_plan_/.test(k)) && !PEOPLE.test(JSON.stringify(prs())), [...KV.keys()]);

const fails = R.filter(x => !x).length;
console.log((fails ? 'FAILED ' : 'ALL PASS ') + (R.length - fails) + '/' + R.length);
process.exit(fails ? 1 : 0);
