// test_ESTSIGNED.mjs <repo> — patch ESTSIGNED (owner 12/22): "once the estimate is saved … be able to edit that direct estimate if not signed
// yet from the pdf or from the estimate saved buttons … if it's signed I have to do a change order … signed automatically take place in the
// estimate saved area … and archives the previous document that wasn't signed" · "when customer signs in portal or we put document in that
// was signed then it should replace". Made-up people, jobs and numbers; nothing leaves this computer. Screenshots → $GC_SHOTS/estsigned_*.png
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '/tmp/shots'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), REF = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const pdfDoc = (id, est, c, x) => Object.assign({ id, pid: 'P1', projectId: 'P1', estimateId: est, cat: 'Estimates', name: 'Estimate — Sample ' + est + ' — sent 2026-12-10.pdf', ref: REF(c), type: 'application/pdf', uploadedAt: ago(9), source: 'estimate-sent', sentPdf: true, version: 1, portalShare: true, confirmed: true }, x || {});

console.log('1. the rule (CRM file and portal file)');
{
  const SR = require(path.join(build, 'signedrep-core.js')), DV = require(path.join(build, 'docver-core.js'));
  const reqs = [{ id: 'R1', kind: 'estimate', refId: 'E1', pid: 'P1', status: 'signed', docRef: REF('1') }];
  const sig = { id: 'S1', pid: 'P1', name: 'Signed proposal.pdf', ref: REF('9'), source: 'portal-signature', signRequestId: 'R1', signedFromRef: REF('1'), signedAt: ago(1), uploadedAt: ago(1), portalShare: true };
  const base = [pdfDoc('D1', 'E1', '1'), pdfDoc('D2', 'E1', '2', { version: 2 }), pdfDoc('D3', 'E2', '3'), { id: 'X1', pid: 'P1', name: 'Sample scope.pdf', ref: REF('4'), uploadedAt: ago(5), portalShare: true }];
  const g = (L, id) => L.find(d => d.id === id);
  let r = SR.sweep(base.concat([sig]), { reqs, at: ago(0), by: 'T' });
  ok(g(r.list, 'D1').docArchived && g(r.list, 'D2').docArchived && g(r.list, 'S1').signedEstId === 'E1', 'signed in the portal: every unsigned PDF of that estimate is archived');
  ok(!g(r.list, 'D3').docArchived && !g(r.list, 'X1').docArchived, 'an unsigned estimate and paper with no signed copy stay');
  const v = DV.resolve(base.concat([sig]), { reqs });
  ok(DV.hidden(v, 'D1') && DV.hidden(v, 'D2') && !DV.hidden(v, 'D3') && !DV.hidden(v, 'S1'), 'the portals: the same at once, before the CRM did anything');
  const up = { id: 'U1', pid: 'P1', name: 'Signed Estimate — Sample E2.pdf', ref: REF('8'), uploadedAt: ago(0), signedCopy: true, signedCopyAt: ago(0) };
  r = SR.sweep(base.concat([up]), { reqs: [], at: ago(0), by: 'T' });
  ok(g(r.list, 'D3').docArchived && !g(r.list, 'D1').docArchived && g(r.list, 'U1').signedEstId === 'E2', 'a signed copy we put in: takes the place of ITS estimate only', r.list.map(d => [d.id, d.docArchived]));
  const u = SR.unmark(r.list, 'U1', { at: ago(0) }); ok(!g(u.list, 'D3').docArchived && !g(u.list, 'U1').signedEstId, 'box unticked: the unsigned one is back');
}

console.log('2. the CRM');
const ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'); let A = null, M = null;
const line = (d, c) => ({ id: 'L' + d, desc: d, cat: 'Roofing', qty: 1, unit: 'LS', cost: c, mult: 1.4, type: 'labor' });
const est = (id, st, x) => Object.assign({ id, pid: 'P1', name: 'Sample ' + id, num: 'N-' + id, client: 'Sample Homeowner', gc: 'Sample Homeowner', address: '123 Sample St, Memphis TN', status: st, date: '2026-12-08', createdAt: ago(12), firstSavedAt: ago(12), savedAt: ago(9), updatedAt: ago(9), lines: [line('Shingles', 1000)], totalCost: 1000, totalCharge: 1400 }, x || {});
const sent = (id, c) => { const v = { id: 'sv' + id, ref: REF(c), sha256: c.repeat(64), version: 1, status: 'sent', via: 'crm-email', sentAt: ago(9), sentTo: 'sample.customer@example.com', name: 'x.pdf' }; return { sentPdfs: [v], sentPdf: { ref: v.ref, fileId: v.id, version: 1, sentAt: v.sentAt }, sentDate: ago(9).slice(0, 10) }; };
try {
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-P1', autoPO: 'PO-P1', name: 'Sample Roof', client: 'Sample Homeowner', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno', status: 'Estimate', pm: 'Demo Owner', updatedAt: ago(1) }]);
  H.cset('estimates', [est('E1', 'Sent', sent('E1', '1')), est('E1B', 'Draft', { name: 'Sample E1 — v2', version: 2, versionOf: 'E1' }), est('E2', 'Sent', sent('E2', '3')), est('E3', 'Sent', sent('E3', '5'))]);
  H.cset('projectDocs', [pdfDoc('D1', 'E1', '1'), pdfDoc('D3', 'E2', '3'), pdfDoc('D5', 'E3', '5')]);
  for (const k of ['customers', 'invs', 'leads', 'cos', 'changeOrders', 'gc_sign_requests']) H.cset(k, []);
  H.onFn('portal', () => ({ ok: true }));
  A = await H.computer('ADMIN', { build, viewport: { width: 1366, height: 900 } }); await H.signIn(A, ADM, 9000);
  const ready = c => H.waitFor(c, () => !!(window._gcEST3 && window._gcEstPdf && (window._crm && window._crm.projects || []).length && window._gcEST3.list().length > 1), null, 60000);
  await ready(A); const pg = A.page(); const shot = n => pg.screenshot({ path: path.join(SHOTS, 'estsigned_' + n + '.png') }).catch(() => {});
  const rec = id => A.ev(i => { const e = window._gcEST3.list().find(x => x.id === i); return e ? { st: e.status, n: (e.lines || []).length, sent: (e.sentPdfs || []).length, signed: e.customerSigned === true, v: e.versionOf || '' } : null; }, id);
  const rows = async () => { for (let k = 0; k < 8; k++) { await A.ev(() => { window._setView('estbuilder'); window._gcEST3.mode('list'); }).catch(() => {}); if (await H.waitFor(A, () => !!document.querySelector('#gc-est3-rows .r,#gc-est3-rows .gh'), null, 5000)) break; } await H.sleep(500); return A.ev(() => { document.querySelectorAll('#gc-est3-list [data-g][aria-expanded="false"]').forEach(b => b.click()); const a = document.querySelector('#gc-est3-chips [data-f="all"]'); a.click(); document.querySelectorAll('#gc-est3-list [data-g][aria-expanded="false"]').forEach(b => b.click()); return [...document.querySelectorAll('#gc-est3-rows .r')].map(r => ({ id: r.dataset.id, t: r.innerText.replace(/\s+/g, ' ') })); }); };
  let L = await rows(); const row = id => (L.find(x => x.id === id) || { t: '' }).t;
  ok(/✏ Edit/.test(row('E3')) && /Sent/.test(row('E3')), 'the saved list: a sent, unsigned estimate has ✏ Edit', L); await shot('list_before');
  /* edit it from the PDF */
  await A.ev(() => window._gcEstPdf.view('E3')); const eb = await H.waitFor(A, () => { const b = document.querySelector('#gc-estpdf-view [data-gces="edit"]'); return b ? b.textContent : ''; }, null, 8000);
  ok(/Edit estimate/.test(eb || ''), 'the PDF has ✏ Edit estimate', eb); await shot('pdf_edit');
  if (eb) await pg.click('#gc-estpdf-view [data-gces="edit"]'); else await A.ev(() => window._gcEST3.open('E3'));
  const up = await H.waitFor(A, () => !document.getElementById('gc-estpdf-view') && document.getElementById('ej-name') && document.getElementById('ej-name').value === 'Sample E3', null, 20000);
  ok(up, 'it opens that same estimate'); await H.sleep(3500);
  await A.ev(() => { document.getElementById('nl-desc').value = 'New gutter'; document.getElementById('nl-cost').value = '200'; addLine(); });
  await H.waitFor(A, () => (window._gcEST3.list().find(e => e.id === 'E3').lines || []).length === 2, null, 15000); let e3 = await rec('E3');
  ok(e3 && e3.n === 2 && e3.sent === 1 && /sent|submitted/i.test(e3.st), 'a line added and saved on the SAME estimate; it still knows it was sent', e3);
  ok(await A.ev(() => window._gcEST3.list().filter(e => /E3/.test(e.name)).length) === 1, 'no second copy');
  /* the customer signs E1 in the portal */
  await A.ev(async a => { const r = [{ id: 'R1', kind: 'estimate', refId: 'E1', pid: 'P1', title: 'Proposal — Sample E1', amount: 1400, status: 'signed', docRef: a.o, createdAt: a.t0, updatedAt: a.t, signed: { at: a.t, name: 'Sample Homeowner', docRef: a.n, docName: 'Signed proposal.pdf', sigId: 'SG1' } }];
    await window.idbSet('gc_sign_requests', r); const d = await window.idbGet('projectDocs'); const n = d.concat([{ id: 'esdoc_SG1', pid: 'P1', name: 'Signed proposal.pdf', cat: 'Contracts', type: 'application/pdf', ref: a.n, uploadedAt: a.t, source: 'portal-signature', signedBy: 'Sample Homeowner', signedAt: a.t, signRequestId: 'R1', signedFromRef: a.o, portalShare: true, updatedAt: a.t }]);
    await window.idbSet('projectDocs', n); if (window._setProjectDocs) window._setProjectDocs(() => n); window._crm.projectDocs = n; await window._gcSignedRep.tick(true); document.dispatchEvent(new CustomEvent('gc:contract-signed', { detail: { pid: 'P1' } })); }, { o: REF('1'), n: REF('9'), t: ago(0), t0: ago(9) });
  await H.waitFor(A, () => window._gcEST3.list().some(e => e.id === 'E1' && e.customerSigned === true) && !window._gcEST3.list().some(e => e.id === 'E1B'), null, 15000);
  L = await rows(); const D = () => A.ev(async () => (await window.idbGet('projectDocs')).map(d => [d.id, d.docArchived === true]));
  ok(/Signed/.test(row('E1')) && /Change order/.test(row('E1')) && !/✏ Edit/.test(row('E1')), 'signed: the saved list shows it as Signed with 🔁 Change order, no Edit', L); await shot('list_signed');
  ok(!row('E1B'), 'its unsigned v2 is off the saved list'); ok(await A.ev(async () => { const e = (await window.idbGet('estimates')).find(x => x.id === 'E1B'); return !!e && e.deleted !== true && e.signedReplacedBy === 'E1'; }), '… archived, not deleted');
  let d = Object.fromEntries(await D()); ok(d.D1 === true && !d.esdoc_SG1 && !d.D5, 'its unsigned PDF is archived; the others stay', d);
  await A.ev(() => window._gcEST3.open('E1')); const lk = await H.waitFor(A, () => { const b = document.getElementById('gc-es-lock'), w = document.getElementById('gc-est-wrap'); return b && w.inert && document.getElementById('ej-name').value === 'Sample E1' ? b.innerText : ''; }, null, 15000);
  ok(/Signed by Sample Homeowner/.test(lk || '') && /change order/i.test(lk || ''), 'open it: to look at only, with the way to a change order', lk); ok(await A.ev(() => [...document.querySelectorAll('#gc-est-bar [data-a="send"],#gc-est-bar [data-a="del"]')].every(b => !b.offsetParent)), 'no Send and no Delete on it'); await H.sleep(800); await shot('locked');
  await A.ev(() => { lines[0].desc = 'CHANGED'; window.doSave(true); window._gcEST3.save(); }); await H.sleep(800);
  ok(await A.ev(() => window._gcEST3.list().find(e => e.id === 'E1').lines[0].desc) === 'Shingles', 'nothing can save over a signed estimate');
  if (lk) await pg.click('#gc-es-lock [data-gces="co"]'); ok(await H.waitFor(A, () => !!document.getElementById('gc-co-amt'), null, 5000), '🔁 opens the job\'s change order'); await A.ev(() => window.gcAddCO.close());
  await A.ev(() => window._gcEST3.open('E3')); ok(await H.waitFor(A, () => document.getElementById('ej-name').value === 'Sample E3' && !document.getElementById('gc-es-lock') && !document.getElementById('gc-est-wrap').inert, null, 15000), 'the next unsigned one is open to edit again');
  /* we put in a signed copy of E2. Its file opens from the storage (an unsigned copy goes only when the signed file really opens, patch DOCTRUTH); the portal's own signature above needs no file */
  await A.ev(() => { window._gcFileUrl = async () => 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK'; });
  await A.ev(async a => { const x = await window.idbGet('projectDocs'), n = x.concat([{ id: 'U2', pid: 'P1', name: 'Signed Estimate — Sample E2.pdf', cat: 'Contracts', type: 'application/pdf', ref: a.n, uploadedAt: a.t, signedCopy: true, signedCopyAt: a.t, updatedAt: a.t }]); await window.idbSet('projectDocs', n); if (window._setProjectDocs) window._setProjectDocs(() => n); window._crm.projectDocs = n; await window._gcSignedRep.tick(true); }, { n: REF('8'), t: ago(0) });
  await H.waitFor(A, () => window._gcEST3.list().some(e => e.id === 'E2' && e.customerSigned === true), null, 15000); L = await rows(); d = Object.fromEntries(await D());
  ok(/Signed/.test(row('E2')) && d.D3 === true && !d.U2 && /✏ Edit/.test(row('E3')) && d.D5 === false, 'a signed copy we put in: E2 is Signed, its unsigned PDF archived, E3 untouched', { L, d });
  const card = await A.ev(() => { const el = document.createElement('div'); el.className = 'gcep-slot'; el.setAttribute('data-est', 'E1'); const w = document.createElement('div'); w.appendChild(el); document.body.appendChild(w); window._gcEstPdf.paintSlot(el, 'E1', ''); const a = el.innerText; const c = document.createElement('div'); w.appendChild(c); window._gcEstPdf.paintSlot(c, 'E3', ''); const b = c.innerText; w.remove(); return [a, b]; });
  ok(/Signed estimate/.test(card[0]) && /1 unsigned version archived/.test(card[0]) && !/Send|Edit/.test(card[0]) && /✏ Edit estimate/.test(card[1]), 'the job\'s estimate cards say the same', card);
  const pgErr = A.errs || []; ok(!pgErr.filter(x => /estsigned/i.test(String(x))).length, 'no errors', pgErr.slice(0, 3));
} catch (e) { fail++; console.log('  FAIL crash ' + (e && e.stack || e).toString().slice(0, 600)); }
console.log('ESTSIGNED: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
