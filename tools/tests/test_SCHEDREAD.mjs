// test_SCHEDREAD.mjs <build-dir> — patch SCHEDREAD (owner 12/11): "i posted tentative schedules or schedules in those zip files documents
// and posted to the job, it should read the schedule and transfer it to schedules" + "a superseded schedule: remove ALL the old version's
// dates" + "read schedules from any format".
//   · the reader on its own: key-dates lines (dot leaders, weekday dates, date first, one-year ranges, Super / Sub), TBD / no year /
//     "mid February" → "couldn't read a date" (never added); the version helper (NEW beats early draft; SUPERSEDED never read);
//   · 📅 Read schedule from files (the job's Files & Docs) on a key-dates PDF already posted → the review card "Found 5 dates in Key Dates
//     Schedule (Dec 1 2026) → added to Tentative", the 3 unsure lines listed and not added; the rows: 📋 Tentative, the job's PM, 📄 From;
//     a door schedule / a contract are not read; ✅ Confirm one → Active Company, ✖ Dismiss → archived (kept); reading again adds nothing;
//   · a NEWER version posted → every entry of the old version archived ("Replaced by …"), the new dates in, a person's own entry kept;
//   · a Word .docx (a table with a Who column) and the job's notes text are read too;
//   · the 📋 Tentative tab shows "📄 N dates read from job files … Review";
//   · the 📦 import posts a schedule PDF to a job → it is read right after, the card shows;
//   · an Estimator gets no button and cannot read; no texts / e-mails, no pop-ups, no page errors.
// Usage: node test_SCHEDREAD.mjs <dir with index.html>  (GC_HARNESS, GC_JSZIP = jszip 3.10.1 dist; screenshots to GC_SHOTS)
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || SP + '/jsz/package/dist/jszip.min.js';
const SHOTS = process.env.GC_SHOTS || SP + '/schedread';
const H2P_FILE = process.env.GC_H2P || SP + '/libs/html2pdf.js-0.10.1/package/dist/html2pdf.bundle.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const build = path.resolve(process.argv[2] || '.');
const PDFLib = require(path.join(build, 'vendor/pdf-lib-1.17.1.min.js'));
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* made-up papers */
async function pdf(lines){
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica), pg = doc.addPage([612, 792]);
  lines.forEach((l, i) => pg.drawText(l, { x: 50, y: 740 - i * 18, size: 10, font: f }));
  return Buffer.from(await doc.save());
}
const dataUrl = (buf, mime) => 'data:' + mime + ';base64,' + Buffer.from(buf).toString('base64');
const OLD = await pdf(['10 Key Dates Schedule - Dec 1 2026 early draft', 'Project: Phillips Head Start', 'Revised 11/20/2026',
  'Notice to Proceed ............ Tuesday, December 1, 2026', 'Mobilization 12/07/2026 Super: Demo Super', 'Demolition 12/08/2026 - 12/18/2026 Sub: Sample Demo Co',
  '12/21/2026 Framing inspection', 'Roof dry-in Jan 4 - 15, 2027 Sub: Sample Roofing', 'Substantial Completion TBD', 'Final walk-through mid February', 'Punch list 3/2', 'Page 1 of 1']);
const NEW = await pdf(['03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026', 'Notice to Proceed 12/01/2026 Super: Demo Super', 'Mobilization 12/09/2026 Super: Demo Super',
  'Demolition 12/10/2026 - 12/22/2026 Sub: Sample Demo Co', 'Roof dry-in 01/11/2027 - 01/22/2027 Sub: Sample Roofing', 'Substantial Completion 03/26/2027']);
const DOOR = await pdf(['Door Schedule', 'D1 3070 HM 12/01/2026', 'D2 3070 WD 12/02/2026']);
const CONTRACT = await pdf(['Construction Contract', 'Start of work 12/01/2026', 'Completion 06/01/2027']);
const dx = new JSZip();
dx.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
const cell = t => '<w:tc><w:p><w:r><w:t>' + t + '</w:t></w:r></w:p></w:tc>', row = c => '<w:tr>' + c.map(cell).join('') + '</w:tr>', para = t => '<w:p><w:r><w:t>' + t + '</w:t></w:r></w:p>';
dx.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
  para('Des Arc Head Start — Tentative Schedule') + para('Prepared by GrayCo 11/30/2026') +
  '<w:tbl>' + row(['Activity', 'Start', 'Finish', 'Who']) + row(['Site work', '01/04/2027', '01/15/2027', 'Sample Dirt Co']) + row(['Footings', '01/18/2027', '01/20/2027', 'Super: Demo Super']) +
  row(['Slab pour', '01/25/2027', '', 'Sample Concrete']) + row(['Steel delivery', 'TBD', '', 'Sample Steel']) + '</w:tbl></w:body></w:document>');
const DOCX = await dx.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
const ZNEW = await pdf(['10 Key Dates Schedule - Dec 1 2026 early draft', 'Notice to Proceed 02/01/2027', 'Mobilization 02/08/2027 Super: Demo Super', 'Building pad 02/09/2027 - 02/19/2027 Sub: Sample Dirt Co']);
const z = new JSZip();
z.file('GrayCo_CDI_1044_Gum Springs Head Start/10 Key Dates Schedule - Dec 1 2026 early draft.pdf', ZNEW);
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });

const NICK = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === 'Nick Gray');
const EST = 'sbiffle@grayco-cs.com';
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
const P = (id, name, address, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address, po: 'PO-' + id, pm: 'Demo PM', status: 'bidding', updatedAt: ago(1) }, extra || {});
H.cset('projects', [P('P1', 'Phillips Head Start', '101 Demo Rd, Sampletown, AR'), P('P2', 'Des Arc Head Start', '202 Demo Ave, Sampleville, AR'),
  P('P3', 'Notes Demo Job', '303 Demo Ln, Sampleburg, AR', { notes: 'Tentative schedule per call with the owner:\nSite work 2/1/2027 - 2/12/2027\nFootings 2/15/2027 Sub: Sample Concrete\nFoundation inspection TBD' }),
  P('P4', 'Gum Springs Head Start', '404 Demo Blvd, Sampleford, AR'),
  P('P7', 'Fire Station Demo', '707 Demo Way, Sampletown, TN', { notes: 'Tentative schedule:\nNotice to Proceed 3/1/2027\nFraming 3/8/2027 - 3/19/2027\nFraming inspection 3/22/2027' }),
  P('P5', 'Medical Office Demo', '505 Demo Pkwy, Sampletown, TN', { status: 'active', projectType: 'Commercial', superintendent: 'Demo Super', clientEmail: 'owner@example.com', subs: [{ subId: 'S1', name: 'Sample Drywall LLC', trade: 'Drywall', status: 'Awarded', bidAmt: 98765 }] }),
  P('P6', 'Kitchen Water Loss Demo', '606 Demo Ct, Sampleville, TN', { status: 'active', projectType: 'Residential', type: 'Insurance', companyId: 'mitigation' }),
  P('P9', 'Riverside Clinic', '909 Demo River Rd, Sampletown, TN', { status: 'won', startDate: '2027-01-04', endDate: '2027-05-28', substantialCompletion: '2027-05-14', preconDate: '2026-12-15', walkthroughDate: '2027-05-24', punchDate: '2027-05-17',
    permits: [{ id: 'PM1', type: 'Building', number: 'B-77', issued: '2026-12-01', expires: '2027-06-01', status: 'Active', inspections: [{ id: 'I1', label: 'Framing inspection', date: '2026-12-28' }] }],
    matOrders: [{ id: 'MO1', supplier: 'Sample Lumber', deliveryDate: '2027-01-20' }, { id: 'MO2', supplier: 'Sample Steel', deliveryDate: '2027-01-22' }],
    subs: [{ subId: 'S1', name: 'Sample Drywall LLC', trade: 'Drywall', status: 'Awarded', startDate: '2027-02-08', bidAmt: 98765 }] })]);
H.cset('subs', [{ id: 'S1', company: 'Sample Drywall LLC', trade: 'Drywall', status: 'Approved' }, { id: 'S2', company: 'Sample Floors', trade: 'Flooring', status: 'Approved' }]);
const doc = (id, pid, name, buf, mime, extra) => Object.assign({ id, pid, name, cat: 'Other', type: mime, size: buf.length, data: dataUrl(buf, mime), uploaded: '2026-12-01', uploadedAt: ago(9), by: 'Nick Gray' }, extra || {});
H.cset('projectDocs', [doc('D1', 'P1', '10 Key Dates Schedule - Dec 1 2026 early draft.pdf', OLD, 'application/pdf'), doc('D2', 'P1', 'Door Schedule.pdf', DOOR, 'application/pdf'),
  doc('D3', 'P1', 'Construction Contract.pdf', CONTRACT, 'application/pdf', { cat: 'Contracts' }),
  doc('D5', 'P2', 'Des Arc - Tentative Schedule.docx', DOCX, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')]);
const SR = (id, pid, title, date, end, extra) => Object.assign({ id, pid, title, date, endDateSch: end || '', type: 'work', scope: 'company', assignee: 'Demo PM', by: 'Nick Gray', createdAt: ago(5), updatedAt: ago(5) }, extra || {});
H.cset('schedule', [{ id: 'U1', pid: 'P1', title: 'Owner walk (typed by a person)', date: '2026-12-15', type: 'meeting', scope: 'company', by: 'Nick Gray', createdAt: ago(5) },
  SR('OTH1', 'P1', 'Owner meeting (another job)', '2027-03-20', '', { type: 'meeting' }),
  SR('P5a', 'P5', 'Mobilize / site protection', '2027-02-01', '2027-02-03', { notes: 'Super on site 7 AM' }), SR('P5b', 'P5', 'Rough-in inspection', '2027-03-08'),
  SR('P5c', 'P5', 'Drywall hang & finish', '2027-03-12', '2027-03-23', { assignee: '', schedSubId: 'S1', schedSubName: 'Sample Drywall LLC', notes: 'Hang the Monday after the inspection' }), SR('P5d', 'P5', 'Substantial completion', '2027-04-23'),
  SR('P6a', 'P6', 'Water mitigation — dry-out', '2027-01-05', '2027-01-08'), SR('P6b', 'P6', 'Rebuild — drywall & paint', '2027-01-18', '2027-01-29', { assignee: '', schedSubId: 'S1', schedSubName: 'Sample Drywall LLC' }),
  { id: 'ORD-SCH-MO2', pid: 'P9', fromOrder: 'MO2', title: '🚚 Delivery — Sample Steel', date: '2027-01-22', type: 'delivery', by: 'orders@ (automatic)', createdAt: ago(3) }]);
H.cset('leads', []);

const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  const ACAO = { 'access-control-allow-origin': '*' };
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: ACAO }));
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/html2pdf\.js\/0\.10\.1\/html2pdf\.bundle\.min\.js/, r => r.fulfill({ path: H2P_FILE, contentType: 'application/javascript', headers: ACAO }));
  await H.signIn(a, NICK, 9000);
  await a.ev(() => { try { localStorage.setItem('gc_schedread_other', JSON.stringify({ P5: { file: 'Key Dates - Medical Office.pdf', at: new Date().toISOString(), items: [{ t: 'Prime & paint', s: '2027-03-24', e: '2027-03-31', who: '' }] } })); } catch (e) {} });
  await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcSchedRead && !!window._gcZipImport && typeof window._setSchedule === 'function', null, 45000);
  await sleep(1500);
  const page = a.page();
  const cdp = await a.ctx.newCDPSession(page);   /* the screenshots at deviceScaleFactor 2 */
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
  const S = () => a.ev(() => (window._crm.schedule || []).filter(r => r && r.source === 'schedread'));
  const card = () => a.ev(() => { const c = document.getElementById('gc-schedread-card'); return c ? c.innerText : null; });

  /* 1 · the reader on its own */
  const u = await a.ev(() => {
    const R = window._gcSchedRead;
    return { p: R.parse(['10 Key Dates Schedule - Dec 1 2026 early draft', 'Revised 11/20/2026', 'Notice to Proceed ............ Tuesday, December 1, 2026', 'Mobilization 12/07/2026 Super: Demo Super',
        'Demolition 12/08/2026 - 12/18/2026 Sub: Sample Demo Co', '12/21/2026 Framing inspection', 'Roof dry-in Jan 4 - 15, 2027 Sub: Sample Roofing', 'Year end Dec 28 - Jan 8, 2027',
        'Substantial Completion TBD', 'Final walk-through mid February', 'Punch list 3/2', 'Page 1 of 1']),
      cells: R.parse(['Activity Name', 'Start', 'Finish', 'Site prep', '5d', '01/05/2027', '01/09/2027', 'Foundations', '10d', '01/12/2027', '01/23/2027']),
      none: R.parse('Meeting notes\nWe talked on 1/5/2027 about the job.').items.length,
      cur: R.current([{ id: 'a', name: '10 Key Dates Schedule - Dec 1 2026 early draft.pdf', uploadedAt: '2026-12-01' }, { id: 'b', name: '03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026.pdf', uploadedAt: '2026-12-01' },
        { id: 'c', name: 'Key Dates Schedule SUPERSEDED.pdf', uploadedAt: '2026-12-09' }, { id: 'd', name: '3 Week Look Ahead.pdf' }]),
      lab: R.label('10 Key Dates Schedule - Dec 1 2026 early draft.pdf'),
      nm: ['Door Schedule.pdf', 'Schedule of Values.xlsx', 'Payment schedule.pdf', 'Key Dates.pdf', 'NTP letter.pdf', '3 week look ahead.xlsx'].map(R.isSchedName) };
  });
  const it = t => u.p.items.find(x => x.t === t) || {};
  ok(u.p.items.length === 6, 'key-dates lines: 6 dated items (header, Revised and Page lines left out)', u.p.items.map(x => x.t));
  ok(it('Notice to Proceed').s === '2026-12-01' && it('Mobilization').who === 'Super: Demo Super' && it('Demolition').e === '2026-12-18' && it('Demolition').who === 'Sub: Sample Demo Co', 'dot leaders + weekday date; Super / Sub kept as who; a start – finish range', [it('Notice to Proceed'), it('Mobilization'), it('Demolition')]);
  ok(it('Framing inspection').s === '2026-12-21' && it('Roof dry-in').s === '2027-01-04' && it('Roof dry-in').e === '2027-01-15' && it('Year end').s === '2026-12-28' && it('Year end').e === '2027-01-08', 'a date first; "Jan 4 - 15, 2027" and "Dec 28 - Jan 8, 2027" (the written year shared, across New Year)', [it('Framing inspection'), it('Roof dry-in'), it('Year end')]);
  ok(u.p.unsure.length === 3 && /TBD/.test(u.p.unsure[0].why) && /not a date/.test(u.p.unsure[1].why) && /no year/.test(u.p.unsure[2].why) && !u.p.items.some(x => /Substantial|walk|Punch/.test(x.t)), 'TBD / "mid February" / 3/2 (no year) → couldn\'t read a date, never added', u.p.unsure);
  ok(u.cells.items.length === 2 && u.cells.items[0].t === 'Site prep' && u.cells.items[0].e === '2027-01-09' && u.cells.items[1].e === '2027-01-23', 'cell-per-line layout (MS Project / P6 export)', u.cells.items);
  ok(u.none < 2, 'a meeting note with one stray date is not a schedule (a schedule needs 2 dated lines)', u.none);
  ok(u.cur.current.length === 2 && u.cur.current.some(x => x.d.id === 'b' && x.fam === 'key dates') && u.cur.older.some(x => x.d.id === 'a' && /older/.test(x.why)) && u.cur.older.some(x => x.d.id === 'c' && x.why === 'SUPERSEDED'), 'versions: "03 NEW …" is read, the early draft is older, a SUPERSEDED paper is never read; the look-ahead is its own schedule', u.cur);
  ok(u.lab === 'Key Dates Schedule (Dec 1 2026)', 'the card names it "Key Dates Schedule (Dec 1 2026)"', u.lab);
  ok(JSON.stringify(u.nm) === '[false,false,false,true,true,true]', 'door schedule / schedule of values / payment schedule are not schedules; key dates / NTP / look-ahead are', u.nm);

  /* 2 · the job's Files & Docs → 📅 Read schedule from files */
  await a.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
  await H.waitFor(a, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 15000);
  await a.ev(() => { const b = [...document.querySelectorAll('main button, #root button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); b && b.click(); });
  const btn = await H.waitFor(a, () => { const b = document.getElementById('gc-sr-read'); return b ? b.textContent : null; }, null, 10000);
  ok(btn === '📅 Read schedule from files', 'the job\'s Files & Docs has "📅 Read schedule from files"', btn);
  const e0 = a.errs.length;
  console.log('    status: ' + await a.ev(() => JSON.stringify(window._crm.projects.map(p => [p.id, p.status, p.startDate || '', p.statusWhy || p.activatedBy || '']))));
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c1 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ (key )?dates?/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  console.log('    card: ' + String(c1).replace(/\n+/g, ' | ').slice(0, 400));
  ok(/Found 3 key dates in Key Dates Schedule \(Dec 1 2026\) → added to Tentative/.test(c1 || ''), 'KEY DATES ONLY: the card says "Found 3 key dates in Key Dates Schedule (Dec 1 2026) → added to Tentative" (start, mobilization, the inspection)', c1);
  const oth = await a.ev(() => { const d = document.querySelector('#gc-schedread-card [data-sr-other]'); return d ? d.textContent : ''; });
  ok(/Other activities \(2\) — not added/.test(c1 || '') && /Demolition/.test(oth) && /Roof dry-in/.test(oth), 'the in-between activities are listed collapsed: "Other activities (2) — not added"', c1);
  ok(/Couldn't read a date/.test(c1 || '') && /Substantial Completion/.test(c1) && /Final walk-through/.test(c1) && /Punch list/.test(c1), 'the card lists the 3 lines it could not date (not added)');
  ok(/draft \/ tentative paper/.test(c1 || ''), 'an "early draft" paper is marked draft / tentative');
  await sleep(500);
  let L = await S();
  ok(L.length === 3 && L.every(r => r.pid === 'P1' && r.scope === 'tentative' && r.tentative === true && r.assignee === 'Demo PM' && /^📄 From 10 Key Dates Schedule - Dec 1 2026 early draft\.pdf/.test(r.notes) && r.fromDocId === 'D1' && r.customerVisible === false && r.tentShow === false), '3 key-date rows on P1\'s Schedule (no Demolition / Roof dry-in): 📋 Tentative, assigned to the job\'s PM, "📄 From <file>", hidden from customer / subs', L.map(r => [r.title, r.scope, r.assignee, r.notes]));
  ok(!L.some(r => /Substantial|walk|Punch|D1 3070|Start of work|Demolition|Roof/.test(r.title)), 'nothing guessed; the door schedule and the contract were not read');
  const R0 = L.find(r => r.title === 'Framing inspection') || {}, M0 = L.find(r => r.title === 'Mobilization') || {};
  ok(R0.date === '2026-12-21' && R0.srKind === 'inspection' && M0.crew === 'Super: Demo Super' && /^SR_/.test(R0.id), 'a row: date, kind, who (crew), stable SR_ id', [R0, M0]);
  await page.screenshot({ path: SHOTS + '/schedread_review_card.png' });

  /* confirm one, dismiss one, read again */
  const id = t => (L.find(r => r.title === t) || {}).id;
  await a.ev(i => document.querySelector('#gc-schedread-card [data-sr-ok="' + i + '"]').click(), id('Notice to Proceed'));
  await a.ev(i => document.querySelector('#gc-schedread-card [data-sr-x="' + i + '"]').click(), id('Framing inspection'));
  await sleep(700);
  L = await a.ev(() => (window._crm.schedule || []).filter(r => r && r.source === 'schedread'));
  const ntp = L.find(r => r.title === 'Notice to Proceed'), fr = L.find(r => r.title === 'Framing inspection');
  ok(ntp && ntp.scope === 'company' && ntp.tentative === false && ntp.confirmedBy === 'Nick Gray', '✅ Confirm → 🏢 Active Company (confirmedBy)', ntp);
  ok(fr && fr.archived === true && /^Dismissed by Nick Gray/.test(fr.archiveWhy) && L.length === 3, '✖ Dismiss → archived, the record kept', fr);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c2 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ (key )?dates?/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  L = await S();
  ok(L.length === 3 && L.find(r => r.title === 'Framing inspection').archived === true && L.find(r => r.title === 'Notice to Proceed').scope === 'company' && /3 on the Schedule already/.test(c2 || ''), 'reading the same paper again: nothing added, the dismissed one stays dismissed, the confirmed one stays confirmed', c2);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());

  /* 3 · a newer version → ALL the old version's dates archived, the new ones in */
  await a.ev(async ([buf]) => { const all = (await window.idbGet('projectDocs')) || []; all.push({ id: 'D4', pid: 'P1', name: '03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026.pdf', cat: 'Other', type: 'application/pdf', data: buf, uploadedAt: new Date().toISOString() }); await window.idbSet('projectDocs', all); }, [dataUrl(NEW, 'application/pdf')]);
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c3 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ (key )?dates?/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  console.log('    card: ' + String(c3).replace(/\n+/g, ' | ').slice(0, 500));
  await sleep(500);
  L = await S();
  const oldR = L.filter(r => r.fromDocId === 'D1'), newR = L.filter(r => r.fromDocId === 'D4');
  ok(oldR.length === 3 && oldR.every(r => r.archived === true) && oldR.filter(r => /^Replaced by 03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026\.pdf · \d{4}-\d\d-\d\d$/.test(r.archiveWhy)).length === 2, 'every entry of the old version is archived — "Replaced by <new file> · <date>" (the confirmed one too; the dismissed one stays dismissed)', oldR.map(r => [r.title, r.archiveWhy]));
  ok(newR.length === 3 && newR.every(r => r.scope === 'tentative' && !r.archived) && newR.find(r => r.title === 'Mobilization').date === '2026-12-09' && newR.find(r => r.title === 'Substantial Completion').date === '2027-03-26', 'the new version\'s 3 key dates are in, 📋 Tentative', newR.map(r => [r.title, r.date]));
  ok(/Found 3 key dates in Key Dates Schedule - Supers and Subs \(Dec 1 2026\)/.test(c3 || '') && /2 dates from 10 Key Dates Schedule - Dec 1 2026 early draft\.pdf taken off/.test(c3) && /an older version/.test(c3), 'the card says what replaced what, and lists the draft as the older version', c3);
  const U1 = await a.ev(() => (window._crm.schedule || []).find(r => r.id === 'U1'));
  ok(U1 && !U1.archived && U1.date === '2026-12-15', 'the person\'s own entry is never touched', U1);
  const vis = await a.ev(() => (window._gcSchedVisible ? window._gcSchedVisible(window._crm.schedule) : window._crm.schedule).filter(r => r && r.source === 'schedread' && r.fromDocId === 'D1' && r.deleted !== true).length);
  ok(vis === 0, 'the old version\'s entries are off every Schedule tab (archived + deleted flag, records kept)', vis);
  await sleep(800);
  await a.ev(() => window._gcSweepEverything && window._gcSweepEverything(true));
  await sleep(800);
  const sw = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P1' && r.title === 'Notice to Proceed').map(r => r.id + (r.deleted ? ':archived' : ':live')));
  ok(sw.length === 2 && sw.filter(x => /:live$/.test(x)).length === 1, 'the CRM\'s duplicate sweep keeps the new version\'s entry with the same name and date (not folded into the archived old one)', sw);
  await page.screenshot({ path: SHOTS + '/schedread_review_card_newer.png' });
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());

  /* 4 · Word .docx and the job's notes */
  const rd = await a.ev(async () => { const x = await window._gcSchedRead.readJob('P2', { force: true }); return x.files.map(f => ({ file: f.file, state: f.state, n: f.n, unsure: f.unsure, items: f.items, other: f.other })); });
  const dxf = rd[0] || {};
  ok(dxf.state === 'read' && dxf.n === 1 && dxf.items[0].t === 'Job start — Site work' && dxf.items[0].s === '2027-01-04' && dxf.other.length === 3 && dxf.other[0].e === '2027-01-15' && dxf.other[0].who === 'Sample Dirt Co' && dxf.other[1].who === 'Super: Demo Super' && dxf.other[2].s === '2027-01-25', 'a Word .docx table with no start line: the START is always added ("Job start — Site work"); its 3 activities kept as Other activities with the Who column', rd);
  ok(dxf.unsure && dxf.unsure.some(x => x.t === 'Steel delivery' && /TBD/.test(x.why)), 'the Word row with TBD → couldn\'t read a date', dxf.unsure);
  const rn = await a.ev(async () => { const x = await window._gcSchedRead.readJob('P3', { force: true }); return x.files.map(f => ({ file: f.file, state: f.state, n: f.n, unsure: f.unsure })); });
  await sleep(400);
  const p3 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P3' && r.source === 'schedread'));
  ok(rn.length === 1 && rn[0].state === 'read' && rn[0].n === 1 && p3.length === 1 && p3.every(r => r.scope === 'tentative' && /^📄 From Job notes/.test(r.notes)) && rn[0].unsure.some(x => /Foundation inspection/.test(x.t)), 'the job\'s notes text: 2 dated lines → Tentative, the TBD one listed', { rn, p3: p3.map(r => [r.title, r.date, r.notes]) });

  /* 5 · the 📋 Tentative tab */
  await a.ev(() => window._setView('schedule'));
  await H.waitFor(a, () => [...document.querySelectorAll('button')].some(b => /^📋 Tentative/.test(b.textContent.trim())) || null, null, 10000);
  await a.ev(() => [...document.querySelectorAll('button')].find(b => /^📋 Tentative/.test(b.textContent.trim())).click());
  const strip = await H.waitFor(a, () => { const e = document.getElementById('gc-sr-strip'); return e ? e.innerText : null; }, null, 8000);
  ok(/dates read from job files/.test(strip || '') && /Phillips Head Start \(3\) · Review/.test(strip) && /Des Arc Head Start \(1\)/.test(strip), 'the 📋 Tentative tab: "📄 N dates read from job files … Phillips Head Start (5) · Review"', strip);
  const listTxt = await a.ev(() => (document.querySelector('main') || document.body).innerText);
  ok(/Mobilization/.test(listTxt) && (listTxt.match(/Mobilization/g) || []).length === 1, 'the read dates are listed on the Tentative tab — the replaced version\'s are not', listTxt.slice(0, 900));
  const from = await H.waitFor(a, () => [...document.querySelectorAll('.gc-sr-from')].map(x => x.textContent).join(' | ') || null, null, 5000);
  ok(/📄 From 03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026\.pdf/.test(from || ''), 'each read entry on the list says "📄 From <file>"', from || await a.ev(() => [...document.querySelectorAll('main table, #root table')].map(tb => [...(tb.querySelector('thead tr') || tb.querySelector('tr') || { children: [] }).children].map(c => c.textContent).join(',') + ' / ' + [...tb.querySelectorAll('tbody tr')].slice(0, 3).map(tr => tr.innerText.replace(/\s+/g, ' ')).join(' ; '))));
  const tc = await a.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^📋 Tentative/.test(x.textContent.trim())); const m = /\((\d+)\)/.exec(b ? b.textContent : ''); const sh = (window._gcSchedCache && window._gcSchedCache.val || []).filter(r => r.scope === 'tentative' && (!window._gcSchedJobFilter || r.pid === window._gcSchedJobFilter)); return { n: m ? +m[1] : -1, txt: b && b.textContent, rows: (window._crm.schedule || []).filter(r => r.scope === 'tentative' && r.deleted !== true).length }; });
  ok(tc.n > 0 && tc.n >= 3, 'the "📋 Tentative (N)" tab count includes the tentative items it lists (not "(0)")', tc);
  await a.ev(() => window.scrollTo(0, 0));
  await page.screenshot({ path: SHOTS + '/schedread_tentative_tab.png' });
  await a.ev(() => document.querySelector('#gc-sr-strip [data-sr-open="P2"]').click());
  const c5 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c ? c.innerText : null; }, null, 5000);
  ok(/Des Arc Head Start/.test(c5 || '') && /Confirm all \(1\)/.test(c5), 'Review opens the job\'s card with ✅ Confirm all', c5);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-all]').click());
  await sleep(600);
  const p2 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P2' && r.source === 'schedread'));
  ok(p2.length === 1 && p2.every(r => r.scope === 'company' && r.tentative === false), '✅ Confirm all → the job\'s dates go to 🏢 Active Company', p2.map(r => r.scope));
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());

  /* 6 · the 📦 import posts a schedule → read right after */
  await a.ev(() => window._gcZipImport.open());
  await page.setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'cdi.zip', mimeType: 'application/zip', buffer: ZIPBUF });
  const zs = await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 30000);
  ok(zs && zs.rows[0].pid === 'P4', 'the import placed the key-dates PDF on Gum Springs Head Start', zs && zs.rows.map(r => [r.name, r.pid]));
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  await H.waitFor(a, () => window._gcZipImport.state().done || null, null, 60000);
  const c6 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Gum Springs/.test(c.innerText) && /Found \d+ (key )?dates?/.test(c.innerText) ? c.innerText : null; }, null, 25000);
  console.log('    after import: ' + String(c6).replace(/\n+/g, ' | ').slice(0, 300));
  await sleep(600);
  const p4 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P4' && r.deleted !== true));
  ok(/Found 2 key dates in Key Dates Schedule \(Dec 1 2026\) → (added to Tentative|on the schedule \(the job is active — firm\))/.test(c6 || ''), 'right after the import posts it: "Found 2 key dates in Key Dates Schedule (Dec 1 2026)" (Tentative — or firm when the CRM\'s own AUTOSTAGE already made the job active from the import\'s work rows)', c6);
  ok(p4.length === 2 && p4.every(r => r.source === 'schedread' && (r.scope === 'tentative' || r.scope === 'company')), 'Gum Springs has its 2 key dates once (the import\'s own rows from the same paper swapped for the reader\'s)', p4.map(r => [r.title, r.source, r.scope]));
  await page.screenshot({ path: SHOTS + '/schedread_after_import.png' });
  await a.ev(() => { const c = document.querySelector('#gc-schedread-card [data-sr-close]'); c && c.click(); const x = document.querySelector('#gczi-ov [data-zi="close"]'); x && x.click(); });
  await sleep(800);


  /* 8 · the job's status decides: active → the read key dates go to Active Company; lost → archived */
  await a.ev(async () => { await window._gcSchedRead.readJob('P7', { force: true }); });
  await sleep(500);
  const pre8 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P7' && r.source === 'schedread' && r.deleted !== true).map(r => [r.title, r.scope]));
  ok(pre8.length === 2 && pre8.every(x => x[1] === 'tentative'), 'a bidding job\'s read key dates wait on Tentative', pre8);
  await a.ev(() => { window._gcxPatchJob('P7', { status: 'approved' }, 'test: approved'); window._gcxPatchJob('P3', { status: 'lost' }, 'test: lost'); });
  const s8 = await H.waitFor(a, () => { const L = (window._crm.schedule || []).filter(r => r.source === 'schedread'); const p4 = L.filter(r => r.pid === 'P7' && r.deleted !== true), p3 = L.filter(r => r.pid === 'P3');
    return p4.length && p4.every(r => r.scope === 'company') && p3.length && p3.every(r => r.archived === true) ? { p4: p4.map(r => [r.scope, r.tentative, r.notes, r.confirmedBy]), p3: p3.map(r => [r.archived, r.deleted, r.archiveWhy]) } : null; }, null, 20000);
  ok(s8 && s8.p4.length === pre8.length && s8.p4.every(x => x[0] === 'company' && x[1] === false && /became firm when job went active/.test(x[2]) && x[3] === 'job went active'), 'job went active → its Tentative key dates move to 🏢 Active Company, confirmed, "From <file> · became firm when job went active"', s8);
  ok(s8 && s8.p3.every(x => x[0] === true && x[1] === true && /^Job lost · \d{4}-/.test(x[2])), 'job lost → its document-read Tentative entries are archived (records kept)', s8);
  const u1b = await a.ev(() => (window._crm.schedule || []).find(r => r.id === 'U1'));
  ok(u1b && !u1b.archived && u1b.date === '2026-12-15', 'a person\'s own entry untouched by the status rules', u1b);

  /* 9 · holidays (computed, no service) */
  const hol = await a.ev(() => { const R = window._gcSchedRead; return { dec28: R.holidayNear('2026-12-28'), mar10: R.holidayNear('2027-03-10'), jul2: R.holidayNear('2027-07-02'), tg: R.holidays(2026).find(h => /Thanks/.test(h.n)), aw: R.addDays('2027-03-12', 2, 'work'), ac: R.addDays('2027-03-12', 3, 'cal') }; });
  ok(/Christmas/.test(hol.dec28) && hol.mar10 === '' && /July/.test(hol.jul2) && hol.tg.a === '2026-11-25' && hol.tg.b === '2026-11-30', 'holidays: an inspection on Dec 28 is near Christmas / New Year\'s; mid-March is not; Thanksgiving 2026 = Wed 11/25 – Mon 11/30', hol);
  ok(hol.aw === '2027-03-16' && hol.ac === '2027-03-15', 'work days skip the weekend (Fri +2 work = Tue); calendar days do not', hol);

  /* 10 · the job's Schedule tab: gate, one entry, the job schedule editor, delays */
  const openSched = async pid => {
    await a.ev(() => { window._gcSchedJobFilter = null; const b = [...document.querySelectorAll('button, a, div')].find(x => x.children.length < 3 && /^\W*Projects$/.test(x.textContent.trim())); b && b.click(); });
    await sleep(1500);
    await a.ev(p => window._navToJob(p), pid);
    await H.waitFor(a, () => [...document.querySelectorAll('main button, #root button')].some(x => /^(📅 )?Schedule( \(\d+\))?$/.test(x.textContent.trim())) || null, null, 15000);
    await sleep(600);
    await a.ev(() => { const b = [...document.querySelectorAll('main button, #root button')].find(x => /^(📅 )?Schedule( \(\d+\))?$/.test(x.textContent.trim())); b && b.click(); });
    const okk = await H.waitFor(a, () => document.getElementById('gc-sb-add') ? true : null, null, 10000);
    if (!okk) { await page.screenshot({ path: SHOTS + '/debug_opensched.png' }); console.log('    view: ' + await a.ev(() => (document.querySelector('main') || document.body).innerText.slice(0, 600).replace(/\n+/g, ' | '))); }
    return okk;
  };
  ok(await openSched('P1'), 'the job\'s Schedule tab has "＋ Add to schedule"', await a.ev(() => ({ op: window._gcOpenProject && window._gcOpenProject.id, imp: [...document.querySelectorAll('label')].filter(l => /Import Excel/.test(l.textContent)).length, tabs: [...document.querySelectorAll('main button, #root button')].map(b => b.textContent.trim()).filter(x => /^Schedule|^Files/.test(x)), ov: !!document.getElementById('gczi-ov') })));
  await a.ev(() => document.getElementById('gc-sb-add').click());
  const gate = await H.waitFor(a, () => { const b = document.querySelector('#gc-sb-panel [data-sb-mode="bulk"]'), g = document.querySelector('#gc-sb-panel [data-sb-gate]'); return b ? { dis: b.disabled, g: g && g.textContent } : null; }, null, 5000);
  ok(gate && gate.dis === true && gate.g === 'Only for approved or active jobs', 'a bidding job: 🗂 Job schedule disabled — "Only for approved or active jobs"', gate);

  ok(await openSched('P5'), 'P5 (active) Schedule tab');
  await a.ev(() => document.getElementById('gc-sb-add').click());
  await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-one]') || null, null, 5000);
  const fill1 = async (t, d, e, who) => a.ev(([t, d, e, who]) => { const q = k => document.querySelector('#gc-sb-panel [data-sb1="' + k + '"]'); q('t').value = t; q('a').value = d; q('b').value = e; if (who) q('w').value = who; document.querySelector('#gc-sb-panel [data-sb-save1]').click(); }, [t, d, e, who]);
  await fill1('Dumpster delivery', '2027-02-02', '', 's:S1:Sample Drywall LLC');
  await sleep(300);
  await fill1('Footing inspection', '2026-12-28', '', 'u:Demo PM');
  const m1 = await H.waitFor(a, () => { const m = document.querySelector('#gc-sb-panel [data-sb-msg]'); return m && /Footing inspection/.test(m.textContent) ? m.textContent : null; }, null, 5000);
  const one = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P5' && r.source === 'schedbuild' && r.buildMode === 'one').map(r => ({ t: r.title, d: r.date, a: r.assignee, sub: r.schedSubName, v: r.vendor, sc: r.scope, n: r.notify })));
  ok(one.length === 2 && one.find(x => x.t === 'Footing inspection').a === 'Demo PM' && one.find(x => x.t === 'Dumpster delivery').sub === 'Sample Drywall LLC' && one.every(x => x.sc === 'company' && x.v === '' && x.n === false), 'One entry: name, date, who (PM / a sub on the job) → on the schedule (the sub kept as schedSubName — never texted)', one);
  ok(/Inspections may be delayed around Christmas/.test(m1 || ''), 'an inspection added on Dec 28 gets "Inspections may be delayed around …"', m1);
  await a.ev(() => document.getElementById('gc-sb-panel').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: SHOTS + '/schedread_add_one_entry.png' });

  await a.ev(() => { const s = document.querySelector('#gc-sb-panel [data-sb-subpick]'); s.value = [...s.options].find(o => /Sample Floors/.test(o.textContent)).value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const subs = await H.waitFor(a, () => { const p = window._crm.projects.find(x => x.id === 'P5'); const e = document.querySelector('#gc-sb-panel [data-sb-subs]'); return p && (p.schedSubs || []).length && e ? { list: p.schedSubs.map(x => x.name), txt: e.innerText, panels: document.querySelectorAll('#gc-sb-panel').length, msg: (document.querySelector('#gc-sb-panel [data-sb-msg]') || {}).textContent, errs: (window._gcSchedRead.state().errs || []) } : null; }, null, 8000);
  ok(subs && subs.list.join() === 'Sample Floors' && /Sample Drywall LLC · Drywall/.test(subs.txt) && /Sample Floors · Flooring/.test(subs.txt) && !/98,?765/.test(subs.txt), 'Subs on this job: the awarded sub (no price) + ＋ Add sub from the approved list (kept on the job)', subs);
  /* the job schedule editor: the job's entries + new rows; inline edit; ✕ archives */
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-mode="bulk"]').click());
  const ed0 = await H.waitFor(a, () => { const t = document.querySelector('#gc-sb-panel [data-sb-bulk]'); return t ? [...t.querySelectorAll('[data-sb-row]')].map(r => [r.getAttribute('data-sb-id') || 'new', r.querySelector('[data-sbr="t"]').value]) : null; }, null, 5000);
  ok(ed0 && ed0.length === 7 && ed0.filter(x => x[0] !== 'new').length === 6 && ed0.some(x => x[1] === 'Drywall hang & finish') && ed0.some(x => x[0] === 'new' && x[1] === 'Prime & paint'), 'the editor lists the job\'s 6 entries + the paper\'s other activity as a new row', ed0);
  const holRow = await a.ev(() => { const r = [...document.querySelectorAll('#gc-sb-panel [data-sb-row]')].find(x => x.querySelector('[data-sbr="t"]').value === 'Footing inspection'); return r && r.querySelector('[data-sb-hol]') ? r.querySelector('[data-sb-hol]').textContent : ''; });
  ok(/Inspections may be delayed around Christmas/.test(holRow), 'the Dec 28 inspection row shows the holiday note in the editor', holRow);
  await a.ev(() => {
    const rows = [...document.querySelectorAll('#gc-sb-panel [data-sb-row]')], row = t => rows.find(x => x.querySelector('[data-sbr="t"]').value === t);
    row('Drywall hang & finish').querySelector('[data-sbr="b"]').value = '2027-03-24';
    row('Dumpster delivery').querySelector('[data-sb-del]').click();
  });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-addrow]').click());
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-addrow]').click());
  await a.ev(() => { const nw = [...document.querySelectorAll('#gc-sb-panel [data-sb-new]')]; const set = (r, t, d, e, w) => { r.querySelector('[data-sbr="t"]').value = t; r.querySelector('[data-sbr="a"]').value = d; r.querySelector('[data-sbr="b"]').value = e; if (w) r.querySelector('[data-sbr="w"]').value = w; };
    set(nw[1], 'Flooring', '2027-04-01', '2027-04-07', 's:S2:Sample Floors'); set(nw[2], 'Final clean', '2027-04-21', '2027-04-22', ''); });
  await a.ev(() => document.getElementById('gc-sb-panel').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: SHOTS + '/schedread_job_schedule_editor.png' });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-saveall]').click());
  const m2 = await H.waitFor(a, () => { const m = document.querySelector('#gc-sb-panel [data-sb-msg]'); return m && /Job schedule saved/.test(m.textContent) ? m.textContent : null; }, null, 5000);
  const ed1 = await a.ev(() => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P5'); return { bulk: L.filter(r => r.source === 'schedbuild' && r.buildMode === 'bulk' && r.deleted !== true).map(r => [r.title, r.date, r.endDateSch, r.schedSubName || '', r.schedPhase || '']), dw: L.find(r => r.title === 'Drywall hang & finish'), dump: L.find(r => r.title === 'Dumpster delivery') }; });
  ok(/3 new rows, 1 changed, 1 removed \(archived\)/.test(m2 || '') && ed1.bulk.length === 3 && ed1.bulk.some(x => x[0] === 'Flooring' && x[3] === 'Sample Floors') && ed1.bulk.some(x => x[0] === 'Prime & paint'), 'Save the job schedule: 3 new rows saved at once (sub per row), 1 inline edit, 1 removed', { m2, ed1 });
  ok(ed1.dw && ed1.dw.endDateSch === '2027-03-24' && ed1.dw.editedBy === 'Nick Gray' && ed1.dump && ed1.dump.archived === true && /^Removed in the job schedule/.test(ed1.dump.archiveWhy), 'the inline edit saved; the removed entry archived (record kept)', [ed1.dw, ed1.dump]);

  /* ⏱ Delay / move: everything after it → preview → save → ↩ Undo */
  const rowBtn = (t, sel) => a.ev(([t, sel]) => { const r = [...document.querySelectorAll('#gc-sb-panel [data-sb-row]')].find(x => x.querySelector('[data-sbr="t"]').value === t); r.querySelector(sel).click(); }, [t, sel]);
  await rowBtn('Rough-in inspection', '[data-sb-delay]');
  await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-dl]') || null, null, 5000);
  await a.ev(() => { const n = document.querySelector('#gc-sb-panel [data-sbd="n"]'); n.value = '2'; n.dispatchEvent(new Event('input', { bubbles: true })); const w = document.querySelector('#gc-sb-panel [data-sbd="why"]'); w.value = 'Fixture parts back-ordered (supplier)'; w.dispatchEvent(new Event('input', { bubbles: true })); });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sbd-scope="after"]').click());
  const pv = await H.waitFor(a, () => { const p = document.querySelector('#gc-sb-panel [data-sbd-preview]'); return p && p.querySelectorAll('[data-sbd-mv]').length ? p.innerText : null; }, null, 5000);
  ok(/What moves \(6\)/.test(pv || '') && /Rough-in inspection: Mon 3\/8\/27 → Wed 3\/10\/27/.test(pv) && !/Mobilize/.test(pv), 'the preview lists what moves (the row + the 5 after it, 2 work days) before saving', pv);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-dl]').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: SHOTS + '/schedread_delay_preview.png' });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sbd-save]').click());
  await sleep(500);
  const d1 = await a.ev(() => { const L = window._crm.schedule || [], g = t => L.find(r => r.pid === 'P5' && r.title === t && r.deleted !== true) || {}; const p = window._crm.projects.find(x => x.id === 'P5');
    return { insp: g('Rough-in inspection').date, dw: [g('Drywall hang & finish').date, g('Drywall hang & finish').endDateSch], sub: g('Substantial completion').date, mob: g('Mobilize / site protection').date, other: (L.find(r => r.id === 'OTH1') || {}).date, delays: (p.schedDelays || []).map(d => [d.days, d.unit, d.scope, d.reason, d.by, !!d.at, d.moved]), chip: (document.getElementById('gc-sb-delays') || {}).textContent, msg: (document.querySelector('#gc-sb-panel [data-sb-msg]') || {}).textContent }; });
  ok(d1.insp === '2027-03-10' && d1.dw[0] === '2027-03-16' && d1.dw[1] === '2027-03-26' && d1.sub === '2027-04-27' && d1.mob === '2027-02-01', '"Move this and everything after it": +2 work days for the row and every later entry of the job (key dates / inspections stay in order); earlier ones stay', d1);
  ok(d1.other === '2027-03-20', 'a person\'s entry on ANOTHER job is never moved', d1.other);
  ok(d1.delays.length === 1 && d1.delays[0].join('|') === '2|work|after|Fixture parts back-ordered (supplier)|Nick Gray|true|6' && d1.chip === '⏱ Delays (1, +2 days)', 'the delay is kept on the job (days, reason, who, when) — "⏱ Delays (1, +2 days)" on the tab', d1);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-undo]').click());
  await sleep(1600);
  const d2 = await a.ev(() => { const L = window._crm.schedule || [], g = t => L.find(r => r.pid === 'P5' && r.title === t && r.deleted !== true) || {}; const p = window._crm.projects.find(x => x.id === 'P5'); return { insp: g('Rough-in inspection').date, dw: [g('Drywall hang & finish').date, g('Drywall hang & finish').endDateSch], sub: g('Substantial completion').date, und: (p.schedDelays || []).map(d => d.undone === true), chip: !!document.getElementById('gc-sb-delays') }; });
  ok(d2.insp === '2027-03-08' && d2.dw[0] === '2027-03-12' && d2.dw[1] === '2027-03-24' && d2.sub === '2027-04-23' && d2.und.join() === 'true' && d2.chip === false, '↩ Undo puts every moved entry back and marks the delay undone', d2);
  /* just this, calendar days */
  await rowBtn('Drywall hang & finish', '[data-sb-delay]');
  await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-dl]') || null, null, 5000);
  await a.ev(() => { document.querySelector('#gc-sb-panel [data-sbd="n"]').value = '3'; document.querySelector('#gc-sb-panel [data-sbd="why"]').value = 'Rain — roof not dried in'; });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sbd-unit="cal"]').click());
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sbd-save]').click());
  await sleep(1600);
  const d3 = await a.ev(() => { const L = window._crm.schedule || [], g = t => L.find(r => r.pid === 'P5' && r.title === t && r.deleted !== true) || {}; return { dw: [g('Drywall hang & finish').date, g('Drywall hang & finish').endDateSch], sub: g('Substantial completion').date, fl: g('Flooring').date, chip: (document.getElementById('gc-sb-delays') || {}).textContent }; });
  ok(d3.dw[0] === '2027-03-15' && d3.dw[1] === '2027-03-27' && d3.sub === '2027-04-23' && d3.fl === '2027-04-01' && d3.chip === '⏱ Delays (1, +3 days)', '"Move just this", 3 calendar days: only that entry moves', d3);

  /* 11 · 📄 the schedule documents */
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-doc="super"]').click());
  const sd = await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-docdone="super"]') ? document.querySelector('#gc-sb-panel [data-sb-docdone="super"]').innerText : null, null, 60000);
  const sdoc = await a.ev(async () => { const all = (await window.idbGet('projectDocs')) || []; const d = all.filter(x => x.pid === 'P5' && x.schedDoc === 'super'); const r = window._gcSchedRead.docs().super; return { d: d.map(x => ({ name: x.name, cat: x.cat, type: x.type, ps: x.portalShare, sh: x.docShare, int: x.internal, hide: x.hideFromCustomer, ref: /^sb:/.test(x.ref || ''), arch: !!x.docArchived })), html: r && r.html, pdf: r && r.pdf }; });
  const sh = sdoc.html || '';
  ok(sdoc.d.length === 1 && sdoc.d[0].cat === 'Schedules' && sdoc.d[0].type === 'application/pdf' && sdoc.d[0].ps === false && sdoc.d[0].sh === 'crm' && sdoc.d[0].int === true && sdoc.d[0].ref && /^Super's Schedule - Medical Office Demo - Rev 1\.pdf$/.test(sdoc.d[0].name) && /🔒 CRM only/.test(sd), '📄 Super\'s schedule → a PDF saved to Files & Docs, 🔒 CRM only (Schedules)', { d: sdoc.d, sd });
  ok(/Superintendent’s schedule/.test(sh) && /Sample Drywall LLC/.test(sh) && /Crew \/ sub/.test(sh) && /Rain — roof not dried in/.test(sh) && /<b>Delays\.<\/b>/.test(sh) && /class="m insp">●/.test(sh) && /class="m key">◆/.test(sh) && /Rough-in<\/td>/.test(sh) && /Inspections may be delayed around Christmas/.test(sh), 'the super\'s version: crew / sub company names, ◆ key dates, ● inspections, phase groups, the delay with its reason, the holiday note', sh.length);
  ok(/<img data-gc-logo="1" alt="GrayCo Construction Services" src="data:image\/jpeg;base64,/.test(sh) && !/98,?765/.test(sh) && !/SAMPLE/.test(sh), 'the GrayCo Construction logo is embedded (data URI); no sub price; no SAMPLE watermark', sh.slice(0, 300));
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-doc="cust"]').click());
  const pick = await H.waitFor(a, () => { const p = document.querySelector('#gc-sb-panel [data-sb-custpick]'); return p ? [...p.querySelectorAll('[data-gcsh-v]')].map(b => b.getAttribute('data-gcsh-v') + (b.disabled ? ':off' : '')) : null; }, null, 5000);
  ok(pick && pick.join() === 'crm,portal,tell', 'the customer schedule offers the normal 🔒 / 👁 / 📣 choice', pick);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-custpick] [data-gcsh-v="portal"]').click());
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-docgo]').click());
  await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-docdone="cust"]') || null, null, 60000);
  const cdoc = await a.ev(async () => { const all = (await window.idbGet('projectDocs')) || []; const d = all.filter(x => x.pid === 'P5' && x.schedDoc === 'cust'); const r = window._gcSchedRead.docs().cust; return { d: d.map(x => ({ name: x.name, ps: x.portalShare, sh: x.docShare, live: x.portalLive, int: !!x.internal })), html: r && r.html }; });
  const ch = cdoc.html || '';
  ok(cdoc.d.length === 1 && cdoc.d[0].ps === true && cdoc.d[0].sh === 'portal' && cdoc.d[0].live === true && cdoc.d[0].int === false, '📄 Customer schedule with 👁 → saved to Files & Docs and shown on the portal (nothing sent)', cdoc.d);
  ok(/Project schedule/.test(ch) && /Crew \/ sub/.test(ch) && /Sample Drywall LLC/.test(ch) && !/Rain — roof/.test(ch) && !/Fixture parts/.test(ch) && /Schedule updates\./.test(ch) && /Holiday period/.test(ch) && !/Logged by/.test(ch) && !/98,?765/.test(ch) && !/class="note"/.test(ch), 'the customer version (commercial job): company names, delays summarized without reasons, no notes, no prices, the plain holiday line', ch.length);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-doc="super"]').click());
  await H.waitFor(a, () => { const e = document.querySelector('#gc-sb-panel [data-sb-docdone="super"]'); return e && /Rev 2/.test(e.innerText) ? true : null; }, null, 60000);
  const v2 = await a.ev(async () => ((await window.idbGet('projectDocs')) || []).filter(x => x.pid === 'P5' && x.schedDoc === 'super').map(x => [x.schedRev, !!x.docArchived, x.supersededByName || '', x.portalShare]));
  ok(v2.length === 2 && v2.find(x => x[0] === 1)[1] === true && /Rev 2\.pdf$/.test(v2.find(x => x[0] === 1)[2]) && v2.find(x => x[0] === 2)[1] === false, 'making it again → Rev 2; Rev 1 archived as superseded (DOCSUPER\'s archive, kept)', v2);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-docs]').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: SHOTS + '/schedread_docs_panel.png' });
  /* the documents as they print */
  const dp = await a.ctx.newPage();
  await dp.setViewportSize({ width: 1056, height: 816 });
  const dcdp = await a.ctx.newCDPSession(dp); await dcdp.send('Emulation.setDeviceMetricsOverride', { width: 1056, height: 816, deviceScaleFactor: 2, mobile: false });
  await dp.setContent(sh.replace('</head>', '<style>body{padding:.5in}</style></head>')); await dp.screenshot({ path: SHOTS + '/schedread_super_document.png', fullPage: true });
  await dp.setContent(ch.replace('</head>', '<style>body{padding:.5in}</style></head>')); await dp.screenshot({ path: SHOTS + '/schedread_customer_document.png', fullPage: true });

  /* a Mitigation residential job: its own logo; the customer version has no crew / sub column */
  const mit = await a.ev(async () => { const R = window._gcSchedRead; const c = await R.makeDoc('P6', 'cust', 'crm'); const s0 = await R.makeDoc('P6', 'super'); return { c: c.ok && c.html, s: s0.ok && s0.html, cs: c.share, res: R.residential(window._crm.projects.find(p => p.id === 'P6')), co: R.coInfo(window._crm.projects.find(p => p.id === 'P6')).id }; });
  const mitB64 = fs.readFileSync(path.join(build, 'img/grayco-mitigation-logo.png')).toString('base64').slice(0, 200);
  ok(mit.co === 'mitigation' && (mit.c || '').indexOf('data:image/png;base64,' + mitB64) > 0 && (mit.s || '').indexOf(mitB64) > 0 && /alt="GrayCo Mitigation"/.test(mit.c), 'a GrayCo Mitigation job gets the Mitigation logo (embedded PNG) on both versions', { co: mit.co, c: (mit.c || '').slice(0, 200) });
  ok(mit.res === true && !/Crew \/ sub/.test(mit.c) && !/Sample Mit Crew|Demo PM<\/td>/.test(mit.c.split('<tbody>')[1] || '') && /Crew \/ sub/.test(mit.s) && mit.cs === 'crm', 'a residential job: NO crew / sub column on the customer version; the super\'s version still shows it; 🔒 kept when picked', { res: mit.res });
  fs.writeFileSync(SHOTS + '/schedread_mitigation_customer.html', mit.c || '');

  /* 12 · ⚙ key dates from the job itself (won job P9) */
  const ak = await H.waitFor(a, () => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P9' && r.source === 'autokey' && r.deleted !== true); return L.length >= 13 ? L.map(r => ({ id: r.id, k: r.autoKey, t: r.title, d: r.date, a: r.assignee, sc: r.scope, n: r.notes, sub: r.schedSubName || '', v: r.vendor, fyi: !!r.fyi, sg: !!r.suggested })) : null; }, null, 40000);
  const K = k => (ak || []).find(x => x.k === k) || {};
  ok(ak && ak.length === 13 && ak.every(x => x.sc === 'company' && x.a === 'Demo PM' && /⚙ Auto from /.test(x.n) && x.v === ''), '⚙ a won job: 13 entries from its own dates, Active Company, the PM, "⚙ Auto from <source>"', ak && ak.map(x => x.k + ':' + x.d));
  ok(K('start').t === 'Start — Riverside Clinic' && K('start').d === '2027-01-04' && K('finish').d === '2027-05-28' && K('substantial').d === '2027-05-14' && /the contract/.test(K('substantial').n), 'start (job record), finish, substantial completion (contract)', [K('start'), K('finish'), K('substantial')]);
  ok(K('permit-issued-PM1').d === '2026-12-01' && K('permit-exp-PM1').d === '2027-06-01' && K('permit-exp30-PM1').d === '2027-05-02' && K('permit-exp30-PM1').fyi && /Framing inspection — Building #B-77/.test(K('permit-insp-PM1-I1').t) && /Inspections may be delayed around Christmas/.test(K('permit-insp-PM1-I1').n), 'permit: issued, expires (+ FYI 30 days before), its inspection on Dec 28 with the holiday note', [K('permit-issued-PM1'), K('permit-exp30-PM1'), K('permit-insp-PM1-I1')]);
  ok(K('precon').d === '2026-12-15' && K('delivery-MO1').d === '2027-01-20' && /Sample Lumber/.test(K('delivery-MO1').t) && K('sub-S1').d === '2027-02-08' && K('sub-S1').sub === 'Sample Drywall LLC' && K('walkthrough').d === '2027-05-24' && K('punch').d === '2027-05-17', 'pre-con meeting, PO delivery, the awarded sub\'s start (kept as schedSubName — no text), punch list, final walkthrough', [K('precon'), K('delivery-MO1'), K('sub-S1'), K('walkthrough'), K('punch')]);
  ok(K('warranty-walk').d === '2028-04-14' && K('warranty-walk').a === 'Demo PM' && K('warranty-walk').sg && K('warranty-walk').fyi && /Suggested — not required/.test(K('warranty-walk').n), '11-month warranty walk (substantial + 11 months): the PM\'s, FYI, "Suggested — not required"', K('warranty-walk'));
  ok(!(ak || []).some(x => /delivery-MO2/.test(x.k)), 'a delivery orders@ already put on the schedule is not added twice', ak && ak.map(x => x.k));
  /* a date change moves it; an edit makes it the person's; no duplicates */
  await a.ev(() => { window._gcxPatchJob('P9', { startDate: '2027-01-11', permits: window._crm.projects.find(p => p.id === 'P9').permits.map(x => Object.assign({}, x, { issued: '2026-12-03' })) }, 'test: dates moved'); });
  await a.ev(id => window._setSchedule(prev => prev.map(r => r.id === id ? Object.assign({}, r, { date: '2026-12-04', updatedAt: new Date().toISOString() }) : r)), K('permit-issued-PM1').id);
  const mv = await H.waitFor(a, () => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P9' && r.source === 'autokey'); const st = L.find(r => r.autoKey === 'start'); return st && st.date === '2027-01-11' ? L.map(r => [r.autoKey, r.date, r.autoOwner || '']) : null; }, null, 20000);
  await a.ev(() => window._gcSchedRead.autoKey(true)); await sleep(400); await a.ev(() => window._gcSchedRead.autoKey(true)); await sleep(400);
  const mv2 = await a.ev(() => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P9' && r.source === 'autokey'); const ids = L.map(r => r.id); return { n: L.length, uniq: new Set(ids).size, pi: L.find(r => r.autoKey === 'permit-issued-PM1') }; });
  ok(mv && mv2.n === 13 && mv2.uniq === 13, 'the job\'s start date changed → the entry moved; ticking again adds no duplicates (one id per job + kind)', { mv, n: mv2.n });
  ok(mv2.pi.date === '2026-12-04' && mv2.pi.autoOwner === 'user', 'an entry a person edited is theirs: the permit\'s new date does not move it', mv2.pi);
  /* dismiss the suggested walk */
  ok(await openSched('P9'), 'P9 Schedule tab');
  await a.ev(() => document.getElementById('gc-sb-add').click());
  const sug = await H.waitFor(a, () => { const e = document.querySelector('#gc-sb-panel [data-sb-sugg]'); return e ? e.innerText : null; }, null, 5000);
  ok(/11-month warranty walk \(suggested\)/.test(sug || '') && /Suggested — not required/.test(sug), 'the suggested warranty walk is listed with ✖ Dismiss', sug);
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-dismiss]').click());
  await sleep(500);
  const ww = await a.ev(() => (window._crm.schedule || []).find(r => r.pid === 'P9' && r.autoKey === 'warranty-walk'));
  ok(ww && ww.archived === true && /^Dismissed by Nick Gray/.test(ww.archiveWhy), '✖ Dismiss archives it (kept)', ww);
  /* lost → archived */
  await a.ev(() => window._gcxPatchJob('P9', { status: 'lost' }, 'test: lost'));
  const lost = await H.waitFor(a, () => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P9' && r.source === 'autokey' && r.autoOwner !== 'user'); return L.length && L.every(r => r.archived === true) ? L.map(r => [r.autoKey, r.archiveWhy, r.autoOwner || '']) : null; }, null, 20000);
  const pi2 = await a.ev(() => (window._crm.schedule || []).find(r => r.pid === 'P9' && r.autoKey === 'permit-issued-PM1'));
  ok(lost && lost.filter(x => /^Job lost/.test(x[1])).length === 11, 'job lost → its ⚙ entries archived (never purged)', lost);
  ok(pi2 && pi2.archived !== true, '…the person-edited one is left to them', pi2);

  /* cloud, quiet */
  const t0 = Date.now(); let cl = []; while (Date.now() - t0 < 30000) { cl = (H.cget('schedule') || []).filter(r => r && r.source === 'schedread'); if (cl.length >= 10) break; await sleep(500); }
  ok(cl.length >= 10, 'the rows reached the cloud schedule (old ones kept, archived)', { n: cl.length, by: cl.map(r => r.pid + ':' + r.title + (r.archived ? ':arch' : '')) });
  const sent = a.fn.filter(f => /text|sms|mail|notify|push|twilio|comms|sched-req/i.test(f.name + ' ' + JSON.stringify(f.body || '')) && f.method !== 'GET' && f.name !== 'doc-post' && !(f.body && f.body.op === 'list'));   /* SCHEDSYNC reads the job's change requests when its page opens */
  ok(!sent.length, 'no text / e-mail / notice was sent (only the app\'s own status reads)', sent.map(f => [f.name, f.method]));
  ok(a.errs.length === e0 && a.errs.length === 0, 'no page errors', a.errs.slice(0, 3));
  ok(a.dialogs.length === 0, 'no alert / confirm / prompt', a.dialogs);


  /* 7 · an Estimator: no button, no reading */
  const e = await H.computer('est', { build }); OPEN.push(e);
  await H.signIn(e, EST, 9000);
  await H.waitFor(e, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcSchedRead, null, 45000);
  await sleep(1500);
  const er = await e.ev(async () => { const x = await window._gcSchedRead.readJob('P1', { force: true }); return { err: x.err, files: x.files.length, card: !!window._gcSchedRead.open('P1') }; });
  await e.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
  await sleep(4000);
  await e.ev(() => { const b = [...document.querySelectorAll('main button, #root button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); b && b.click(); });
  await sleep(2500);
  const eb = await e.ev(() => !!document.getElementById('gc-sr-read'));
  ok(/admins, the office and PMs/.test(er.err) && er.files === 0 && !er.card && !eb, 'an Estimator: no 📅 button, readJob refused, no card', { er, eb });
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`SCHEDREAD ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
