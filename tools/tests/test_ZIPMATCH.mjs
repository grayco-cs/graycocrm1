// test_ZIPMATCH.mjs <build-dir> — patch ZIPMATCH (owner 12/4): the 📦 ZIP import finds the job from file names such as
//   "GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc (1).pdf" (word runs vs the job's name / city / customer, glued / misspelled
//   words, paper words ignored, Des Arc ≠ another "Arc"), open jobs before closed ones, a tie → still "needs a job" with one-tap
//   picks, the text inside a PDF (PO, address, customer, city), a tie broken by the PDF, a blank form stays unmatched.
// Usage: node test_ZIPMATCH.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist/jszip.min.js)
// Made-up jobs, customers and POs only (Arkansas town names as towns); nothing leaves the machine.
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/jsz/package/dist/jszip.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const build = process.argv[2];
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), OFFICE = acct('Office Demo');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }]);
const P = (id, name, client, address, po, extra) => Object.assign({ id, name, client, address, po, pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }, extra || {});
H.cset('projects', [
  P('BR', 'Brinkley - CDI — x — O875', 'Sample Housing Board', '101 Elm St, Brinkley, AR 72021', 'O875'),
  P('BRold', 'Brinkley Old', 'Sample Housing Board', '77 Old Rd, Brinkley, AR 72021', 'O101', { status: 'Complete' }),
  P('DVB', 'De Valls bluff- CDI — Arkansas , multi', 'Sample Housing Board', '22 Oak St, De Valls Bluff, AR', 'O876'),
  P('DA', 'Des Arc - CDI — Rehab', 'Sample Housing Board', '5 Cedar St, Des Arc, AR', 'O877'),
  P('ARC', 'Arc Light Office TI', 'Arcwell Holdings', '9 Pine Rd, Memphis, TN', 'O878'),
  P('PH1', 'Phillips - CDI A', 'Sample Owner One', '1 Main St, Helena, AR', 'O879'),
  P('PH2', 'Phillips - CDI B', 'Sample Owner Two', '2 Main St, Marvell, AR', 'O880'),
  P('SE', 'Duplex Rehab', 'Pat Quarrystone', '400 Race Ave, Searcy, AR', 'PO-4410')]);
H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []);

function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const BLANK_RRP = 'Pre-Renovation Form. Renovate Right pamphlet received. Owner signature ____ Date ____';
const z = new JSZip();
const F = {
  da: 'GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc (1).pdf',
  ph: 'GrayCo_RRP_PreRenovation_Acknowledgment_Phillips (1).pdf',
  br: 'GrayCo_RRP_PreRenovation_Acknowledgment_Brinkley (1).pdf',
  dvb: 'GrayCo_RRP_PreRenovation_Acknowledgment_De_Valls_Bluff (1).pdf',
  sov: 'GrayCo_CDI_Schedule_of_Values_Approval (1) (1).pdf',
  llp: 'GrayCo_CDI_Lead_Left_in_Place_Des_Arc_SIGN 11-20-2026.pdf',
  slip: 'GrayCo_RRP_Acknowledgment_De_Vals_Bluf.pdf',
  glue: 'DesArc_PreRenovation.pdf',
  arc: 'Arc_Light_permit.pdf',
  po: 'scan_0042.pdf',
  cust: 'notes 12-01.pdf',
  city: 'walkthrough.pdf',
  phx: 'Phillips_lead_notice.pdf'
};
z.file(F.da, pdf(BLANK_RRP));
z.file(F.ph, pdf(BLANK_RRP));
z.file(F.br, pdf(BLANK_RRP));
z.file(F.dvb, pdf(BLANK_RRP));
z.file(F.sov, pdf('SCHEDULE OF VALUES  Item  Description of work  Scheduled value  Previous  This period  Total  Retainage'));
z.file(F.llp, pdf('Lead left in place notice. Owner signature ____'));
z.file(F.slip, pdf(BLANK_RRP));
z.file(F.glue, pdf(BLANK_RRP));
z.file(F.arc, pdf('Building permit'));
z.file(F.po, pdf('Job site: 400 Race Ave Searcy AR 72143   PO 4410   punch list'));
z.file(F.cust, pdf('Met with customer Pat Quarrystone about the trim colors'));
z.file(F.city, pdf('Walkthrough at the De Valls Bluff house with the inspector'));
z.file(F.phx, pdf('Notice for the home at 2 Main St Marvell AR'));
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });

const OPEN = [];
async function computer(email, who){
  const c = await H.computer(who, { build }); OPEN.push(c);
  const ACAO = { 'access-control-allow-origin': '*' };
  await c.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: ACAO }));
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 8 && !!window._gcZipImport, null, 45000);
  await sleep(1500);
  return c;
}
const byName = (S, n) => S.rows.find(r => r.name === n) || {};
async function loadZip(c, buf, name){
  await c.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: name || 'cdi docs.zip', mimeType: 'application/zip', buffer: buf });
  return H.waitFor(c, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 20000);
}

try {
  const a = await computer(NICK, 'nick');
  /* ── file names alone ── */
  const pl = await a.ev(F => { const o = {}; Object.keys(F).forEach(k => { o[k] = window._gcZipImport.placeByPath(F[k], ''); }); return o; }, F);
  ok(pl.da.pid === 'DA' && /file name/.test(pl.da.how) && /Des Arc/.test(pl.da.how), '“…_Des_Arc (1).pdf” → the Des Arc job, says why (file name, “Des Arc”)', pl.da);
  ok(pl.dvb.pid === 'DVB', '“…_De_Valls_Bluff (1).pdf” → the “De Valls bluff- CDI …” job', pl.dvb);
  ok(pl.br.pid === 'BR' && /closed job/.test(pl.br.how), '“…_Brinkley (1).pdf” → the open Brinkley job (the other Brinkley job is closed)', pl.br);
  ok(!pl.ph.pid && pl.ph.amb && pl.ph.amb.cands.slice().sort().join() === 'PH1,PH2', '“…_Phillips (1).pdf” → two open Phillips jobs tie: no guess, both listed', pl.ph);
  ok(!pl.sov.pid && !pl.sov.amb, '“GrayCo_CDI_Schedule_of_Values_Approval (1) (1).pdf” → no job from the name (only paper words)', pl.sov);
  ok(pl.llp.pid === 'DA', '“GrayCo_CDI_Lead_Left_in_Place_Des_Arc_SIGN …” → Des Arc (Lead / Left / Place / SIGN / date ignored)', pl.llp);
  ok(pl.slip.pid === 'DVB', 'a small spelling slip (“De_Vals_Bluf”) still finds De Valls Bluff', pl.slip);
  ok(pl.glue.pid === 'DA', 'glued words (“DesArc_PreRenovation”) → Des Arc', pl.glue);
  ok(pl.arc.pid === 'ARC', '“Arc_Light_permit” → the Arc Light job — and Des Arc files never go there', pl.arc);
  ok(![pl.da, pl.llp, pl.glue].some(x => x.pid === 'ARC'), 'Des Arc never matches the other “Arc” job');
  const misc = await a.ev(() => ['Searcy', 'Pine_Bluff_contract', 'Arc_permit', 'GrayCo_CDI_Approval'].map(t => window._gcZipImport.placeByPath(t + '.pdf', '')));
  ok(misc[0].pid === 'SE', '“Searcy.pdf” → the job in Searcy (city in its address)', misc[0]);
  ok(!misc[1].pid && !misc[2].pid && !misc[3].pid, 'Pine Bluff ≠ De Valls Bluff; a bare “Arc” (3 letters) and paper words name no job', misc.slice(1));
  const fold = await a.ev(() => window._gcZipImport.placeByPath('Des Arc/photos/IMG_0001.jpg', 'cdi.zip'));
  ok(fold.pid === 'DA' && /folder “Des Arc”/.test(fold.how), 'a folder named “Des Arc” → Des Arc', fold);

  /* ── the whole ZIP through the sheet: PDF text, ties, picks ── */
  await a.ev(() => window._gcZipImport.open());
  await H.waitFor(a, () => !!document.querySelector('#gczi-ov [data-zi-in="files"]'), null, 8000);
  const S = await loadZip(a, ZIPBUF);
  const r = n => byName(S, n);
  ok(S.rows.length === 13, '13 files read', S.rows.map(x => x.name));
  ok(r(F.po).pid === 'SE' && /text inside the PDF/.test(r(F.po).auto.how) && /PO|address/.test(r(F.po).auto.how), 'a scan named “scan_0042” → the Searcy job from the PO / address in the PDF', r(F.po).auto);
  ok(r(F.cust).pid === 'SE' && /client|customer/.test(r(F.cust).auto.how), 'a PDF naming the customer → that customer’s job', r(F.cust).auto);
  ok(r(F.city).pid === 'DVB' && /De Valls Bluff/.test(r(F.city).auto.how), 'a PDF naming the town (“De Valls Bluff”) → that job', r(F.city).auto);
  ok(r(F.phx).pid === 'PH2' && /text inside the PDF/.test(r(F.phx).auto.how), 'a Phillips file name tie broken by the address in the PDF → Phillips B', r(F.phx).auto);
  ok(!r(F.ph).pid && r(F.ph).auto.amb && r(F.ph).auto.amb.cands.length === 2, 'the blank Phillips form: still “needs a job”, 2 jobs listed', r(F.ph).auto);
  const sovPid = r(F.sov).pid;
  ok(!['BR', 'BRold', 'DVB', 'DA', 'ARC', 'PH1', 'PH2', 'SE'].includes(sovPid) && !(r(F.sov).auto || {}).amb, 'a blank Schedule of Values form stays off every job', r(F.sov).auto);
  ok(r(F.da).pid === 'DA' && r(F.br).pid === 'BR' && r(F.dvb).pid === 'DVB' && r(F.llp).pid === 'DA', 'Des Arc / Brinkley / De Valls Bluff files placed automatically in the sheet', S.rows.map(x => x.name + ':' + x.pid));
  const rowTxt = await a.ev(n => { const row = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => x.querySelector('.fn').firstChild.textContent === n); return row ? { t: row.innerText, picks: [...row.querySelectorAll('[data-zm-pick]')].map(b => [b.getAttribute('data-zm-pick'), b.textContent]) } : null; }, F.ph);
  ok(rowTxt && /needs a job/.test(rowTxt.t) && rowTxt.picks.length === 2 && rowTxt.picks.some(p => /Phillips - CDI A/.test(p[1])), 'the needs-a-job row shows the 2 matching jobs as one-tap picks', rowTxt);
  const daTxt = await a.ev(n => { const row = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => x.querySelector('.fn').firstChild.textContent === n); return row ? row.innerText : ''; }, F.da);
  ok(/file name/.test(daTxt) && /Des Arc/.test(daTxt), 'a placed row says why (file name, “Des Arc” = the job’s …)', daTxt);
  const pid1 = rowTxt.picks.find(p => /CDI A/.test(p[1]))[0];
  await a.ev(sel => document.querySelector('#gczi-ov [data-zm-pick="' + sel + '"]').click(), pid1);
  await sleep(300);
  const after = await a.ev(n => { const s = window._gcZipImport.state(); const x = s.rows.find(y => y.name === n); const row = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(y => y.querySelector('.fn').firstChild.textContent === n); return { pid: x.pid, sel: row.querySelector('[data-zi-job]').value, t: row.innerText }; }, F.ph);
  ok(after.pid === 'PH1' && after.sel === 'PH1' && /picked from the jobs that match/.test(after.t), 'one tap → the file is on that job (pulldown follows)', after);
  const fit = await a.ev(() => ({ ov: document.getElementById('gczi-ov').scrollWidth, ovw: document.getElementById('gczi-ov').clientWidth }));
  ok(fit.ov <= fit.ovw + 1, 'no sideways scroll in the sheet', fit);
  ok(a.errs.length === 0, 'no page errors', a.errs.slice(0, 3));
  ok(a.dialogs.length === 0, 'no alert / confirm / prompt', a.dialogs);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`ZIPMATCH ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
