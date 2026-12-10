// test_ARPLAN_fn.mjs <build-dir> — patch ARPLAN, node only. Arkansas state building projects before they are bid: the Higher Education
// Coordinating Board (adhe.edu) approves each state college's bond / loan for a building ("Economic Feasibility of Bond / Loan Issue")
// in its quarterly agenda book, and its minutes say it was approved. Fixtures (tools/tests/fixtures/arplan): the meetings table saved
// on 12/10 (styles removed), the text our PDF reader got from the Jan / Apr / Oct 2026 agenda books and the Apr 2026 minutes (board
// members' names replaced), and one MADE-UP agenda page (invented names) for the edge cases. A fake fetch; nothing reaches the network.
//   A. the meetings table → its Agenda / Minutes PDFs (dated by the row; Proposal / Synopsis skipped)
//   B. the January book: two A-State Jonesboro projects (Kays Hall; the barns + library chiller); the SAU refunding skipped
//   C. the October book: UAMS's proton-system purchase and its equipment financing are not building → nothing
//   D. the April book + April minutes: UA Fayetteville's two projects; the minutes' approval joins the same record (its step → approved)
//   E. made-up: an earlier meeting's minutes inside an agenda book skipped; ASU Mid-South → West Memphis (no contact phone / e-mail
//      kept); NorthWest Arkansas CC (Bentonville, outside the radius) dropped; a refunding-only issue skipped; nothing invented
//   F. run(): the state pass reads the page and the PDFs (robots.txt asked first), stores the projects; a second pass does not fetch
//      the agenda books again
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FX = path.join(BUILD, 'tools/tests/fixtures/arplan'), fx = n => fs.readFileSync(path.join(FX, n), 'utf8');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const L = p => require(path.join(BUILD, 'netlify/functions', p));
const PS = L('_lib/planscan.js'), ST = L('_lib/planscan-state.js'), FN = L('plan-scan.js'), D = FN._test.D;
const doc = (kind, date) => ({ kind, date, body: 'Arkansas Higher Education Coordinating Board', url: 'https://adhe.edu/File/x.pdf', title: 'AHECB ' + kind + ' ' + date });
const run = (file, kind, date) => ST.arProjects(ST.arItems(fx(file), doc(kind, date)), doc(kind, date));

/* ── A ── */
const docs = ST.arDocs(fx('ahecb_page.html'), ST.AR_AHECB_PAGE);
const jan = docs.filter(d => d.date === '2026-01-23');
ok('A1 the meetings table → Agenda and Minutes PDFs dated by their row; Proposal / Synopsis skipped', docs.length >= 15 && jan.length === 2 && jan.some(d => d.kind === 'agenda' && /Agenda%20Book,%20January%2023,%202026/.test(d.url)) && jan.some(d => d.kind === 'minutes' && /01-23-2026%20Regular%20Meeting%20Minutes\.pdf$/.test(d.url))
  && !docs.some(d => /Synopsis|Summaries/.test(d.url)) && docs.every(d => /^https:\/\/adhe\.edu\/File\//.test(d.url) && !/ /.test(d.url)), docs.map(d => d.date + ' ' + d.kind));
ok('A2 a special meeting with only an agenda (12/01/26) is listed; the July book (file name has no day) gets the row\'s date', docs.some(d => d.date === '2026-12-01' && d.kind === 'agenda') && docs.some(d => d.date === '2026-07-24' && /July%202026/.test(d.url)));

/* ── B ── */
const b = run('agenda_2026-01-23.txt', 'agenda', '2026-01-23');
const kays = b.find(p => p.name === 'Renovate Kays Hall'), barn = b.find(p => /Equine Barn/.test(p.name));
ok('B1 January: two A-State Jonesboro projects; the Southern Arkansas refunding (no new money) skipped', b.length === 2 && !!kays && !!barn && b.every(p => p.placeName === 'Jonesboro' && p.st === 'AR' && p.place === 'ar-jonesboro') && !b.some(p => /refund|Magnolia/i.test(p.name + p.placeName)), b.map(p => [p.name, p.placeName]));
ok('B2 the name is the document\'s words ("Dean B. Ellis" not cut at the initial; "at ASUJ" dropped)', barn && barn.name === 'Construction of an Equine Barn and a Bovine Barn, and for the replacement of the Dean B. Ellis Library Chiller', barn && barn.name);
ok('B3 owner, the step, the amount in words; nothing invented (no budget, designer, address, size the item does not state)', kays.owner === 'Arkansas State University-Jonesboro' && kays.step.step === 'Financing approved (AHECB)' && kays.step.status === 'on agenda'
  && /bond issue not to exceed \$16 million for: renovate Kays Hall/.test(kays.desc) && kays.budget === 0 && kays.architect === '' && kays.address === '' && !Object.keys(kays.size).length && barn.src === 'ahecb' && barn.type === 'institutional', kays);

/* ── C ── */
const c = run('agenda_2026-10-23.txt', 'agenda', '2026-10-23');
ok('C1 October: UAMS buying a proton therapy system and an equipment financing agreement are not building → nothing', c.length === 0 && ST.arItems(fx('agenda_2026-10-23.txt'), doc('agenda', '2026-10-23')).length === 0, c.map(p => p.name));

/* ── D ── */
const d1 = run('agenda_2026-04-24.txt', 'agenda', '2026-04-24'), d2 = run('minutes_2026-04-24.txt', 'minutes', '2026-04-24');
ok('D1 April book: UA Fayetteville\'s two projects, each named as the document names it (a bare "Utility Project" gets the college\'s short name)', d1.length === 2 && d1.some(p => p.name === 'UAF Utility Project') && d1.some(p => p.name === 'Maple Hill Central Project') && d1.every(p => p.placeName === 'Fayetteville' && p.owner === 'University of Arkansas at Fayetteville'), d1.map(p => [p.name, p.owner]));
ok('D2 April minutes: "moved to approve … unanimously approved" → approved; no board member\'s name kept', d2.length === 1 && d2[0].step.status === 'approved' && /approved the economic feasibility/.test(d2[0].desc) && !/Member (One|Two)|asked|seconded/.test(JSON.stringify(d2)), d2);
const m = PS.merge(PS.merge([], d1, '2026-04-25T09:00:00Z').list, d2, '2026-05-02T09:00:00Z'), mh = m.list.filter(p => p.name === 'Maple Hill Central Project');
ok('D3 the agenda and the minutes are ONE record: the same meeting\'s step now reads approved (minutes)', mh.length === 1 && mh[0].steps.length === 1 && mh[0].steps[0].kind === 'minutes' && mh[0].steps[0].status === 'approved' && m.added.length === 0 && m.updated.length === 1, mh.map(p => p.steps));

/* ── E ── */
const eI = ST.arItems(fx('agenda_madeup.txt'), doc('agenda', '2027-01-22')), e = ST.arProjects(eI, doc('agenda', '2027-01-22'));
ok('E1 an earlier meeting\'s minutes inside an agenda book are left to that meeting\'s minutes', !eI.some(x => /Sample Hall/.test(x.name)) && ST.arItems(fx('agenda_madeup.txt'), doc('minutes', '2026-10-23')).some(x => /Sample Hall/.test(x.name) && x.approved), eI.map(x => x.name));
const ms = e.find(p => p.placeName === 'West Memphis');
ok('E2 ASU Mid-South → West Memphis, its size as stated, the E&G-purposes line not taken as the project', e.length === 1 && !!ms && ms.name === 'Construction of a Sample Workforce Training Center' && ms.size.sqft === 24000 && ms.metro === 'memphis', e.map(p => [p.name, p.placeName, p.size]));
ok('E3 no contact phone / e-mail / name kept', !/555|@|Pat Sample/.test(JSON.stringify(e)), e);
ok('E4 NorthWest Arkansas CC (Bentonville, outside the 150-mile radius) dropped; a refunding-only issue skipped', eI.some(x => /Science Building/.test(x.name)) && !e.some(p => /Science Building/.test(p.name)) && !eI.some(x => /refund/i.test(x.use)) && !PS.places().places.some(p => p.st === 'AR' && p.name === 'Bentonville'));

/* ── F. run() ── */
function pdf(lines){
  const body = 'BT /F1 11 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'];
  let out = '%PDF-1.4\n'; objs.forEach((o, i) => { out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  return Buffer.from(out + 'trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
}
function resp(status, body, ct){ const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body)); return { status, headers: { get: k => (/content-type/i.test(k) ? ct || '' : /content-length/i.test(k) ? String(buf.length) : null) }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; }
/* the page as it stood in May 2026: only the January and April rows */
const PAGE = fx('ahecb_page.html').replace(/<tr>(?:(?!<\/tr>)[\s\S])*<\/tr>/g, r => /<td>\s*(04\/24\/26|01\/23\/26)\s*<\/td>/.test(r) || /<th/.test(r) ? r : '');
const KV = new Map(), FETCHED = []; let NOW = Date.parse('2026-05-10T09:00:00Z');
const PDFS = { 'Agenda Book, January 23, 2026': 'agenda_2026-01-23.txt', 'Agenda Book, April 24, 2026': 'agenda_2026-04-24.txt', '04-24-2026 Regular Meeting Minutes': 'minutes_2026-04-24.txt' };
Object.assign(D, {
  fetch: async (u, o) => { FETCHED.push(u); const x = new URL(u), name = decodeURIComponent(x.pathname);
    if (x.host !== 'adhe.edu') return resp(404, '');   /* TN / MS state pages: not this test */
    if (x.pathname === '/robots.txt') return resp(404, '');
    if (u === ST.AR_AHECB_PAGE) return resp(200, PAGE, 'text/html');
    const k = Object.keys(PDFS).find(n => name.indexOf(n) >= 0); return k ? resp(200, pdf(fx(PDFS[k]).split('\n')), 'application/pdf') : resp(404, ''); },
  kvGet: async k => (KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null),
  kvCas: async (k, f) => { const cur = KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null; const n = await f(cur); if (n !== undefined) KV.set(k, n); return n; },
  now: () => NOW, sleep: async () => {}, aiReady: () => false, ai: async () => { throw new Error('no AI in tests'); }, users: async () => [], post: async () => ({ ok: true }), routing: async () => ({}),
  once: async () => false, env: k => ({ SUPABASE_SERVICE_KEY: 'test-only-not-a-secret' }[k] || ''), isEstimator: async () => false, kick: async () => true });
const r1 = await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const prs = KV.get(PS.K.PROJECTS) || [], st = (KV.get(PS.K.STATUS) || {}).state || {};
const ar = prs.filter(p => p.origin === 'ahecb');
ok('F1 run(): robots.txt asked first, then the page and the three PDFs; the four projects stored (Jonesboro ×2, Fayetteville ×2)', FETCHED.indexOf('https://adhe.edu/robots.txt') >= 0 && FETCHED.indexOf('https://adhe.edu/robots.txt') < FETCHED.indexOf(ST.AR_AHECB_PAGE)
  && ar.length === 4 && ar.filter(p => p.placeName === 'Jonesboro').length === 2 && st.sources.some(x => x.url === ST.AR_AHECB_PAGE && x.ok), { names: ar.map(p => p.name + ' — ' + p.placeName), state: st, fetched: FETCHED });
ok('F2 the Maple Hill record reads approved (the minutes); Kays Hall stays "on agenda" (its minutes answered 404 — reported, not invented)', ((ar.find(p => p.name === 'Maple Hill Central Project') || {}).lastStep || '').indexOf('approved') >= 0 && /on agenda/.test((ar.find(p => p.name === 'Renovate Kays Hall') || {}).lastStep) && /AHECB PDF answered 404/.test(st.error || ''), [st.error, ar.map(p => p.lastStep)]);
const n1 = FETCHED.length; await FN.run({ only: [], state: true, gapMs: 0, budgetMs: 600000 });
const again = FETCHED.slice(n1).filter(u => /adhe\.edu\/File\//.test(u));
ok('F3 the next pass: the agenda books / minutes already read are not fetched again (only the one that answered 404)', again.length === 1 && /01-23-2026/.test(decodeURIComponent(again[0])), again);
ok('F4 no AI used, nothing written but the planning tables', r1.ai === 0 && [...KV.keys()].every(k => /^gc_plan_/.test(k)), [...KV.keys()]);

const fails = R.filter(x => !x).length;
console.log((fails ? 'FAILED ' : 'ALL PASS ') + (R.length - fails) + '/' + R.length);
process.exit(fails ? 1 : 0);
