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
const P = (id, name, address, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address, po: 'PO-' + id, pm: 'Demo PM', status: 'active', updatedAt: ago(1) }, extra || {});
H.cset('projects', [P('P1', 'Phillips Head Start', '101 Demo Rd, Sampletown, AR'), P('P2', 'Des Arc Head Start', '202 Demo Ave, Sampleville, AR'),
  P('P3', 'Notes Demo Job', '303 Demo Ln, Sampleburg, AR', { notes: 'Tentative schedule per call with the owner:\nSite work 2/1/2027 - 2/12/2027\nFootings 2/15/2027 Sub: Sample Concrete\nFoundation inspection TBD' }),
  P('P4', 'Gum Springs Head Start', '404 Demo Blvd, Sampleford, AR')]);
const doc = (id, pid, name, buf, mime, extra) => Object.assign({ id, pid, name, cat: 'Other', type: mime, size: buf.length, data: dataUrl(buf, mime), uploaded: '2026-12-01', uploadedAt: ago(9), by: 'Nick Gray' }, extra || {});
H.cset('projectDocs', [doc('D1', 'P1', '10 Key Dates Schedule - Dec 1 2026 early draft.pdf', OLD, 'application/pdf'), doc('D2', 'P1', 'Door Schedule.pdf', DOOR, 'application/pdf'),
  doc('D3', 'P1', 'Construction Contract.pdf', CONTRACT, 'application/pdf', { cat: 'Contracts' }),
  doc('D5', 'P2', 'Des Arc - Tentative Schedule.docx', DOCX, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')]);
H.cset('schedule', [{ id: 'U1', pid: 'P1', title: 'Owner walk (typed by a person)', date: '2026-12-15', type: 'work', scope: 'company', by: 'Nick Gray', createdAt: ago(5) }]);
H.cset('leads', []);

const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  const ACAO = { 'access-control-allow-origin': '*' };
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: ACAO }));
  await H.signIn(a, NICK, 9000);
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
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c1 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ dates/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  console.log('    card: ' + String(c1).replace(/\n+/g, ' | ').slice(0, 400));
  ok(/Found 5 dates in Key Dates Schedule \(Dec 1 2026\) → added to Tentative/.test(c1 || ''), 'the card: "Found 5 dates in Key Dates Schedule (Dec 1 2026) → added to Tentative"', c1);
  ok(/Couldn't read a date/.test(c1 || '') && /Substantial Completion/.test(c1) && /Final walk-through/.test(c1) && /Punch list/.test(c1), 'the card lists the 3 lines it could not date (not added)');
  ok(/draft \/ tentative paper/.test(c1 || ''), 'an "early draft" paper is marked draft / tentative');
  await sleep(500);
  let L = await S();
  ok(L.length === 5 && L.every(r => r.pid === 'P1' && r.scope === 'tentative' && r.tentative === true && r.assignee === 'Demo PM' && /^📄 From 10 Key Dates Schedule - Dec 1 2026 early draft\.pdf/.test(r.notes) && r.fromDocId === 'D1' && r.customerVisible === false && r.tentShow === false), '5 rows on P1\'s Schedule: 📋 Tentative, assigned to the job\'s PM, "📄 From <file>", hidden from customer / subs', L.map(r => [r.title, r.scope, r.assignee, r.notes]));
  ok(!L.some(r => /Substantial|walk|Punch|D1 3070|Start of work/.test(r.title)), 'nothing guessed; the door schedule and the contract were not read');
  const R0 = L.find(r => r.title === 'Roof dry-in') || {};
  ok(R0.date === '2027-01-04' && R0.endDateSch === '2027-01-15' && R0.crew === 'Sub: Sample Roofing' && /^SR_/.test(R0.id), 'a row: date, endDateSch, who (crew), stable SR_ id', R0);
  await page.screenshot({ path: SHOTS + '/schedread_review_card.png' });

  /* confirm one, dismiss one, read again */
  const id = t => (L.find(r => r.title === t) || {}).id;
  await a.ev(i => document.querySelector('#gc-schedread-card [data-sr-ok="' + i + '"]').click(), id('Notice to Proceed'));
  await a.ev(i => document.querySelector('#gc-schedread-card [data-sr-x="' + i + '"]').click(), id('Framing inspection'));
  await sleep(700);
  L = await a.ev(() => (window._crm.schedule || []).filter(r => r && r.source === 'schedread'));
  const ntp = L.find(r => r.title === 'Notice to Proceed'), fr = L.find(r => r.title === 'Framing inspection');
  ok(ntp && ntp.scope === 'company' && ntp.tentative === false && ntp.confirmedBy === 'Nick Gray', '✅ Confirm → 🏢 Active Company (confirmedBy)', ntp);
  ok(fr && fr.archived === true && /^Dismissed by Nick Gray/.test(fr.archiveWhy) && L.length === 5, '✖ Dismiss → archived, the record kept', fr);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c2 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ dates/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  L = await S();
  ok(L.length === 5 && L.find(r => r.title === 'Framing inspection').archived === true && L.find(r => r.title === 'Notice to Proceed').scope === 'company' && /5 on the Schedule already/.test(c2 || ''), 'reading the same paper again: nothing added, the dismissed one stays dismissed, the confirmed one stays confirmed', c2);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());

  /* 3 · a newer version → ALL the old version's dates archived, the new ones in */
  await a.ev(async ([buf]) => { const all = (await window.idbGet('projectDocs')) || []; all.push({ id: 'D4', pid: 'P1', name: '03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026.pdf', cat: 'Other', type: 'application/pdf', data: buf, uploadedAt: new Date().toISOString() }); await window.idbSet('projectDocs', all); }, [dataUrl(NEW, 'application/pdf')]);
  await a.ev(() => document.getElementById('gc-sr-read').click());
  const c3 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Found \d+ dates/.test(c.innerText) ? c.innerText : null; }, null, 20000);
  console.log('    card: ' + String(c3).replace(/\n+/g, ' | ').slice(0, 500));
  await sleep(500);
  L = await S();
  const oldR = L.filter(r => r.fromDocId === 'D1'), newR = L.filter(r => r.fromDocId === 'D4');
  ok(oldR.length === 5 && oldR.every(r => r.archived === true) && oldR.filter(r => /^Replaced by 03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026\.pdf · \d{4}-\d\d-\d\d$/.test(r.archiveWhy)).length === 4, 'every entry of the old version is archived — "Replaced by <new file> · <date>" (the confirmed one too; the dismissed one stays dismissed)', oldR.map(r => [r.title, r.archiveWhy]));
  ok(newR.length === 5 && newR.every(r => r.scope === 'tentative' && !r.archived) && newR.find(r => r.title === 'Mobilization').date === '2026-12-09' && newR.find(r => r.title === 'Substantial Completion').date === '2027-03-26', 'the new version\'s 5 dates are in, 📋 Tentative', newR.map(r => [r.title, r.date]));
  ok(/Found 5 dates in Key Dates Schedule - Supers and Subs \(Dec 1 2026\)/.test(c3 || '') && /4 dates from 10 Key Dates Schedule - Dec 1 2026 early draft\.pdf taken off/.test(c3) && /an older version/.test(c3), 'the card says what replaced what, and lists the draft as the older version', c3);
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
  const rd = await a.ev(async () => { const x = await window._gcSchedRead.readJob('P2', { force: true }); return x.files.map(f => ({ file: f.file, state: f.state, n: f.n, unsure: f.unsure, items: f.items })); });
  const dxf = rd[0] || {};
  ok(dxf.state === 'read' && dxf.n === 3 && dxf.items[0].t === 'Site work' && dxf.items[0].e === '2027-01-15' && dxf.items[0].who === 'Sample Dirt Co' && dxf.items[1].who === 'Super: Demo Super' && dxf.items[2].s === '2027-01-25', 'a Word .docx table: 3 dated rows with the Who column', rd);
  ok(dxf.unsure && dxf.unsure.some(x => x.t === 'Steel delivery' && /TBD/.test(x.why)), 'the Word row with TBD → couldn\'t read a date', dxf.unsure);
  const rn = await a.ev(async () => { const x = await window._gcSchedRead.readJob('P3', { force: true }); return x.files.map(f => ({ file: f.file, state: f.state, n: f.n, unsure: f.unsure })); });
  await sleep(400);
  const p3 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P3' && r.source === 'schedread'));
  ok(rn.length === 1 && rn[0].state === 'read' && rn[0].n === 2 && p3.length === 2 && p3.every(r => r.scope === 'tentative' && /^📄 From Job notes/.test(r.notes)) && rn[0].unsure.some(x => /Foundation inspection/.test(x.t)), 'the job\'s notes text: 2 dated lines → Tentative, the TBD one listed', { rn, p3: p3.map(r => [r.title, r.date, r.notes]) });

  /* 5 · the 📋 Tentative tab */
  await a.ev(() => window._setView('schedule'));
  await H.waitFor(a, () => [...document.querySelectorAll('button')].some(b => /^📋 Tentative/.test(b.textContent.trim())) || null, null, 10000);
  await a.ev(() => [...document.querySelectorAll('button')].find(b => /^📋 Tentative/.test(b.textContent.trim())).click());
  const strip = await H.waitFor(a, () => { const e = document.getElementById('gc-sr-strip'); return e ? e.innerText : null; }, null, 8000);
  ok(/dates read from job files/.test(strip || '') && /Phillips Head Start \(5\) · Review/.test(strip) && /Des Arc Head Start \(3\)/.test(strip), 'the 📋 Tentative tab: "📄 N dates read from job files … Phillips Head Start (5) · Review"', strip);
  const listTxt = await a.ev(() => (document.querySelector('main') || document.body).innerText);
  ok(/Mobilization/.test(listTxt) && (listTxt.match(/Mobilization/g) || []).length === 1, 'the read dates are listed on the Tentative tab — the replaced version\'s are not', listTxt.slice(0, 900));
  const from = await H.waitFor(a, () => [...document.querySelectorAll('.gc-sr-from')].map(x => x.textContent).join(' | ') || null, null, 5000);
  ok(/📄 From 03 NEW - Key Dates Schedule - Supers and Subs - Dec 1 2026\.pdf/.test(from || ''), 'each read entry on the list says "📄 From <file>"', from || await a.ev(() => [...document.querySelectorAll('main table, #root table')].map(tb => [...(tb.querySelector('thead tr') || tb.querySelector('tr') || { children: [] }).children].map(c => c.textContent).join(',') + ' / ' + [...tb.querySelectorAll('tbody tr')].slice(0, 3).map(tr => tr.innerText.replace(/\s+/g, ' ')).join(' ; '))));
  const tc = await a.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^📋 Tentative/.test(x.textContent.trim())); const m = /\((\d+)\)/.exec(b ? b.textContent : ''); const sh = (window._gcSchedCache && window._gcSchedCache.val || []).filter(r => r.scope === 'tentative' && (!window._gcSchedJobFilter || r.pid === window._gcSchedJobFilter)); return { n: m ? +m[1] : -1, txt: b && b.textContent, rows: (window._crm.schedule || []).filter(r => r.scope === 'tentative' && r.deleted !== true).length }; });
  ok(tc.n > 0 && tc.n >= 5, 'the "📋 Tentative (N)" tab count includes the tentative items it lists (not "(0)")', tc);
  await a.ev(() => window.scrollTo(0, 0));
  await page.screenshot({ path: SHOTS + '/schedread_tentative_tab.png' });
  await a.ev(() => document.querySelector('#gc-sr-strip [data-sr-open="P2"]').click());
  const c5 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c ? c.innerText : null; }, null, 5000);
  ok(/Des Arc Head Start/.test(c5 || '') && /Confirm all \(3\)/.test(c5), 'Review opens the job\'s card with ✅ Confirm all', c5);
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-all]').click());
  await sleep(600);
  const p2 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P2' && r.source === 'schedread'));
  ok(p2.length === 3 && p2.every(r => r.scope === 'company' && r.tentative === false), '✅ Confirm all → the job\'s dates go to 🏢 Active Company', p2.map(r => r.scope));
  await a.ev(() => document.querySelector('#gc-schedread-card [data-sr-close]').click());

  /* 6 · the 📦 import posts a schedule → read right after */
  await a.ev(() => window._gcZipImport.open());
  await page.setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'cdi.zip', mimeType: 'application/zip', buffer: ZIPBUF });
  const zs = await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 30000);
  ok(zs && zs.rows[0].pid === 'P4', 'the import placed the key-dates PDF on Gum Springs Head Start', zs && zs.rows.map(r => [r.name, r.pid]));
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  await H.waitFor(a, () => window._gcZipImport.state().done || null, null, 60000);
  const c6 = await H.waitFor(a, () => { const c = document.getElementById('gc-schedread-card'); return c && /Gum Springs/.test(c.innerText) && /Found \d+ dates/.test(c.innerText) ? c.innerText : null; }, null, 25000);
  console.log('    after import: ' + String(c6).replace(/\n+/g, ' | ').slice(0, 300));
  await sleep(600);
  const p4 = await a.ev(() => (window._crm.schedule || []).filter(r => r.pid === 'P4' && r.deleted !== true));
  ok(/Found 3 dates in Key Dates Schedule \(Dec 1 2026\) → added to Tentative/.test(c6 || ''), 'right after the import posts it: "Found 3 dates in Key Dates Schedule (Dec 1 2026) → added to Tentative"', c6);
  ok(p4.length === 3 && p4.every(r => r.source === 'schedread' && r.scope === 'tentative'), 'Gum Springs has the 3 dates once (the import\'s own rows from the same paper swapped for the reader\'s)', p4.map(r => [r.title, r.source, r.scope]));
  await page.screenshot({ path: SHOTS + '/schedread_after_import.png' });

  /* cloud, quiet */
  const t0 = Date.now(); let cl = []; while (Date.now() - t0 < 30000) { cl = (H.cget('schedule') || []).filter(r => r && r.source === 'schedread'); if (cl.length >= 18) break; await sleep(500); }
  ok(cl.length >= 18, 'the rows reached the cloud schedule (old ones kept, archived)', { n: cl.length, by: cl.map(r => r.pid + ':' + r.title + (r.archived ? ':arch' : '')) });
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
