// test_OPENPDF.mjs <build-dir> — patch OPENPDF (owner 12/17): "be able to click open those signed copies and anytime it says pdf so I
// can read and check things. In approving, if I'm approving something I should be able to see everything about it."
//   1. desk (admin): the job's "✍ Signed copies" box — the unsigned twin AND the signed copy are links; a tap opens the file in the
//      CRM's viewer (name in the bar, the PDF drawn, ⬇️ Download); 📎 Upload → the "✍ Signed copies?" card — the picked file's name
//      opens (before and after it is saved).
//   2. desk: ✅ Approvals — an invoice e-mail card with an attached PDF has "🔍 Details": the amount, the invoice's line items, who /
//      when (the PM's approval), the job + customer, the message, and the attached PDF as a link that opens it; the card's own
//      "🧾 Invoice PDF" is there too; no QuickBooks wording; no navy; no pop-ups.
//   3. phone (390 px): the same Details; the PDF opens full screen with ✕ Close and ⬇️ Download; no sideways scroll.
//   4. by role: a sub / customer role gets no Details; GCOpen.link on a record with no file is plain text.
// Made-up data only; nothing leaves the machine. Screenshots → GC_SHOTS (default the temp dir's gc-shots/openpdf).
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/openpdf');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const HARNESS = process.env.GC_HARNESS || build + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
{
  const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
  const { chromium } = require(path.join(NM, 'playwright'));
  const b0 = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const proto = Object.getPrototypeOf(b0); await b0.close();
  if (!proto.__dsf2) { const orig = proto.newContext; proto.newContext = function(o){ return orig.call(this, Object.assign({ deviceScaleFactor: 2 }, o || {})); }; proto.__dsf2 = true; }
}
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const REFX = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const N = { un: 'GrayCo_CDI_Contract_Sample.pdf', sg: 'GrayCo_Signed_CDI_Contract_Sample.pdf', inv: 'Invoice_T200-2.pdf', up: 'GrayCo_Signed_Site_Access_Sample.pdf' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Center - Des Arc', client: 'Sample Agency', clientEmail: 'agency@example.test', address: '1 Demo Rd, Memphis, TN', autoPO: 'T200', pm: 'Demo PM', status: 'Active', createdAt: ago(9), updatedAt: ago(1) },
  { id: 'P2', name: 'Roof - Sample', client: 'Sample Homeowner B', address: '202 Demo Ave, Memphis, TN', autoPO: 'K791', pm: 'Demo PM', status: 'Active', createdAt: ago(9), updatedAt: ago(1) }]);
H.cset('projectDocs', [
  { id: 'u1', pid: 'P1', name: N.un, cat: 'Contracts', ref: REFX('1'), hash: '1'.repeat(64), size: 2100, type: 'application/pdf', uploadedAt: ago(10), uploaded: ago(10).slice(0, 10), docArchived: true, archivedAt: ago(1), signedReplacedBy: 'sg1', signedReplacedAt: ago(1), signedReplacedHow: 'upload', portalShare: false },
  { id: 'sg1', pid: 'P1', name: N.sg, cat: 'Contracts', ref: REFX('2'), hash: '2'.repeat(64), size: 2300, type: 'application/pdf', uploadedAt: ago(1), uploaded: ago(1).slice(0, 10), signedCopy: true, portalShare: true }]);
H.cset('schedule', []); H.cset('leads', []); H.cset('gc_sign_requests', []);
H.cset('invs', [{ id: 'INV9', pid: 'P1', type: 'client', drawType: 'Progress', invNum: 'T200-2', amt: 2500, status: 'sent', date: ago(1).slice(0, 10), createdAt: ago(1),
  lines: [{ desc: 'Drywall hang and finish', qty: 2, rate: 1000, amount: 2000 }, { desc: 'Paint touch-up', qty: 1, rate: 500, amount: 500 }] }]);
H.cset('gc_approval_queue', JSON.stringify([{ id: 'OP1', kind: 'invoice', title: '🧾 Invoice T200-2 — Sample Center - Des Arc', jobId: 'P1', jobName: 'Sample Center - Des Arc', pm: 'Demo PM', channel: 'email',
  to: 'agency@example.test', subject: 'Invoice T200-2 from GrayCo', html: '<p>Hello, invoice T200-2 for the drywall is attached. Thank you!</p>', text: 'Hello, invoice T200-2 for the drywall is attached. Thank you!',
  attachments: [{ name: N.inv, ref: REFX('c'), type: 'application/pdf', invoiceId: 'INV9' }], steps: ['pm', 'admin'], step: 'admin', approvals: [{ step: 'pm', role: 'pm', by: 'Demo PM', at: ago(0.5), note: 'Checked the amounts' }],
  status: 'waiting', createdAt: ago(1), updatedAt: ago(0.5), adminSince: ago(0.5), meta: { amount: 2500, invoiceId: 'INV9' } }]));
function pdf(text){
  const st = 'BT /F1 18 Tf 72 700 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const PDF64 = pdf('Sample paper - made-up data').toString('base64');
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  /* pdf.js for the viewer from the repo's own copy (the page asks cdnjs; this machine is offline) */
  const VEND = path.join(build, 'tools/tests/lib/slice3/vendor/pdfjs-3.11.174');
  if (fs.existsSync(VEND)) await c.page().route(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/(pdf(\.worker)?\.min\.js)/, (route) => { const f = /pdf\.worker/.test(route.request().url()) ? 'pdf.worker.min.js' : 'pdf.min.js'; route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(VEND, f)) }); });
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcSignedRep && !!window._gcAPX && document.readyState !== 'loading', null, 60000);
  /* the company file store, offline: every stored file is the same made-up PDF */
  await c.ev(b64 => { const raw = atob(b64), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
    window.__opBlobs = 0; window._gcFileBlob = async ref => { window.__opBlobs++; return new Blob([u], { type: 'application/pdf' }); }; }, PDF64);
  await H.sleep(1500);
  return c;
}
async function toFiles(c){
  for (let i = 0; i < 4; i++) {
    await c.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
    if (await H.waitFor(c, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
  }
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); });
}
const viewer = c => H.waitFor(c, () => { const v = document.getElementById('gc-viewer'); if (!v) return null; const body = v.querySelector('[data-gv-body]'); const drawn = !!(body && body.querySelector('img.gv-page, iframe.gv-page'));
  return drawn ? { name: (v.querySelector('.gv-bar b') || {}).textContent, close: (v.querySelector('[data-gv="back"]') || {}).textContent, dl: !!v.querySelector('[data-gv="dl"]'), mode: v.getAttribute('data-gcop-viewer'), full: (() => { const r = v.getBoundingClientRect(); const de = document.documentElement; return r.left <= 0 && r.top <= 0 && r.width >= de.clientWidth - 1 && r.height >= Math.min(innerHeight, de.clientHeight) - 1; })(), rect: (() => { const r = v.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, innerWidth, innerHeight, document.documentElement.clientWidth]; })(),
    navy: /rgb\(15, 36, 64\)|rgb\(30, 58, 95\)|rgb\(0, 0, 128\)/.test(getComputedStyle(v.querySelector('.gv-bar')).backgroundColor) } : null; }, null, 20000);
const closeViewer = c => c.ev(() => { const b = document.querySelector('#gc-viewer [data-gv="back"]'); if (b) b.click(); });
async function toApprovals(c){
  await c.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
  for (let i = 0; i < 6; i++) {
    const got = await H.waitFor(c, () => document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"]') ? true : null, null, 8000);
    if (got) return true;
    await c.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); const m = document.querySelector('[data-apx-more]'); if (m) m.click(); const all = [...document.querySelectorAll('button')].find(b => /^All\b/.test(b.textContent.trim())); if (all) all.click(); });
  }
  return false;
}
try {
  const a = await computer(NICK, 'nick');
  /* ══ 2. desk: ✅ Approvals — 🔍 Details ══ */
  console.log('2. desk — ✅ Approvals 🔍 Details');
  const shown = await toApprovals(a);
  ok(shown, 'the invoice e-mail card is on ✅ Approvals', await a.ev(() => ({ rows: [...document.querySelectorAll('.apx-row')].map(r => r.getAttribute('data-k')), view: localStorage.getItem('grayco_view'), apx: !!document.querySelector('.apx-list'), q: (window._gcCustApprovals && window._gcCustApprovals().all || []).map(x => x.id + ':' + x.status), st: window._gcAPX && window._gcAPX.state() })));
  const tg = await a.ev(() => { const r = document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"]'); const b = r && r.querySelector('[data-apdt-toggle]'); return b ? b.textContent : null; });
  ok(tg === '🔍 Details', 'the card has "🔍 Details"', tg);
  if (tg) {
    await a.ev(() => document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"] [data-apdt-toggle]').click());
    const P = await H.waitFor(a, () => { const p = document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"] [data-apdt-panel]'); return p ? { t: p.innerText, links: [...p.querySelectorAll('a[data-gcop]')].map(x => x.textContent), acts: [...p.querySelectorAll('[data-apdt-act]')].map(x => x.textContent),
      navy: [...p.querySelectorAll('*')].some(e => /rgb\(15, 36, 64\)|rgb\(30, 58, 95\)|rgb\(0, 0, 128\)/.test(getComputedStyle(e).backgroundColor)) } : null; }, null, 10000);
    ok(P && P.links.some(x => x.indexOf(N.inv) >= 0), 'Details: the attached invoice PDF is a link', P && P.links);
    ok(P && /\$2,500\.00/.test(P.t) && /Drywall hang and finish/.test(P.t) && /Paint touch-up/.test(P.t) && /\$2,000\.00/.test(P.t), 'Details: the amount and the invoice\'s line items (with their amounts)', P && P.t.slice(0, 1500));
    ok(P && /Demo PM/.test(P.t) && /Checked the amounts/.test(P.t) && /agency@example\.test/.test(P.t) && /Invoice T200-2 from GrayCo/.test(P.t), 'Details: who / when / why (the PM\'s approval + note), to whom, the subject', P && P.t.slice(0, 1500));
    ok(P && /The job/.test(P.t) && /Sample Agency/.test(P.t) && /1 Demo Rd/.test(P.t) && /T200/.test(P.t), 'Details: the job, the customer, the address, the PO', P && P.t.slice(-800));
    ok(P && /invoice T200-2 for the drywall is attached/.test(P.t), 'Details: the message itself', P && P.t.slice(0, 600));
    ok(P && P.acts.some(x => /Invoice PDF/.test(x)), 'Details: the card\'s own "🧾 Invoice PDF" button is there too', P && P.acts);
    ok(P && !/quickbooks/i.test(P.t) && !P.navy, 'no QuickBooks wording, no navy', P && P.navy);
    await a.page().evaluate(() => document.querySelector('.apx-row[data-k="ap2:OP1"]').scrollIntoView({ block: 'start' }));
    { const vs = a.page().viewportSize(); await a.page().setViewportSize({ width: vs ? vs.width : 1280, height: 2600 }); await H.sleep(500);
      await a.page().evaluate(() => document.querySelector('.apx-row[data-k="ap2:OP1"]').scrollIntoView({ block: 'start' }));
      await (await a.page().$('.apx-list .apx-row[data-k="ap2:OP1"]')).screenshot({ path: path.join(SHOTS, '3_desk_approval_details.png') });
      if (vs) await a.page().setViewportSize(vs); await H.sleep(300); }
    /* still open after the tab paints again */
    await a.ev(() => { try { window._gcApprDetailsPaint(); } catch (e) {} });
    await H.sleep(600);
    ok(await a.ev(() => !!document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"] [data-apdt-panel]')), 'the Details stay open when the tab draws again');
    await a.ev(n => [...document.querySelectorAll('.apx-row[data-k="ap2:OP1"] [data-apdt-panel] a[data-gcop]')].find(x => x.textContent.indexOf(n) >= 0).click(), N.inv);
    const v4 = await viewer(a);
    ok(v4 && v4.name === N.inv && v4.mode === 'desk', 'a tap on the attached PDF opens it (desk: the CRM\'s viewer)', v4);
    await closeViewer(a);
  }
  /* ══ 1. desk: ✍ Signed copies ══ */
  console.log('1. desk — ✍ Signed copies');
  await toFiles(a);
  const jb = await H.waitFor(a, () => { const h = document.getElementById('gcsr-job'); return h && h.querySelectorAll('a[data-gcop]').length ? [...h.querySelectorAll('a[data-gcop]')].map(x => x.textContent) : (h && /Signed copies/.test(h.innerText) && !window.GCOpen ? ['(no links)'] : null); }, null, 20000);
  ok(jb && jb.includes(N.un) && jb.includes(N.sg), 'the job\'s "✍ Signed copies" box: the unsigned twin (archived) and the signed copy are links', jb || await a.ev(() => (document.getElementById('gcsr-job') || {}).innerHTML));
  if (jb && jb.includes(N.un)) {
    await a.page().evaluate(() => document.getElementById('gcsr-job').scrollIntoView({ block: 'center' }));
    await (await a.page().$('#gcsr-job')).screenshot({ path: path.join(SHOTS, '1_desk_signed_copies_links.png') });
    await a.ev(n => [...document.querySelectorAll('#gcsr-job a[data-gcop]')].find(x => x.textContent === n).click(), N.un);
    const v1 = await viewer(a);
    ok(v1 && v1.name === N.un && v1.dl && !v1.navy, 'a tap on the unsigned twin opens it in the CRM\'s viewer (its name, the PDF drawn, ⬇️ Download, no navy)', v1);
    await closeViewer(a); await H.sleep(300);
    await a.ev(n => [...document.querySelectorAll('#gcsr-job a[data-gcop]')].find(x => x.textContent === n).click(), N.sg);
    const v2 = await viewer(a);
    ok(v2 && v2.name === N.sg, 'a tap on the signed copy opens the signed copy', v2);
    await closeViewer(a); await H.sleep(300);
  }
  /* 📎 Upload → the card */
  const inp = await a.page().$$('main input[type=file]:not([data-bp-pick])');
  if (inp.length) await inp[0].setInputFiles([{ name: N.up, mimeType: 'application/pdf', buffer: pdf('site access signed') }]);
  const card = await H.waitFor(a, () => { const h = document.getElementById('gcsr-up'); if (!h) return null; const r = [...h.querySelectorAll('[data-sr-file] .n')]; return r.length ? r.map(x => ({ t: x.textContent, link: !!x.querySelector('a[data-gcop]') })) : null; }, null, 10000);
  ok(card && card.length === 1 && card[0].t === N.up && card[0].link, 'the "✍ Signed copies?" card: the picked file\'s name is a link', card);
  if (card && card[0].link) {
    await a.ev(() => document.querySelector('#gcsr-up [data-sr-file] .n a[data-gcop]').click());
    const v3 = await viewer(a);
    ok(v3 && v3.name === N.up, '…a tap opens the picked file (before / after it is saved)', v3);
    await closeViewer(a);
    await H.waitFor(a, () => { const st = window._gcSignedRep.state(); return st.pend.length && st.pend[0].files.every(f => f.docId) ? true : null; }, null, 30000);
    await H.sleep(800);
    const card2 = await a.ev(() => [...document.querySelectorAll('#gcsr-up [data-sr-file] .n a[data-gcop]')].length);
    ok(card2 === 1, '…and stays a link once the file is saved on the job', card2);
    await (await a.page().$('#gcsr-up')).screenshot({ path: path.join(SHOTS, '2_desk_upload_card_link.png') });
    await a.ev(() => { const x = document.querySelector('#gcsr-up [data-sr-close]'); if (x) x.click(); });
  }

  const dlg = a.dialogs.filter(d => !/What is this document\?/.test(String(d && (d.message || d.text || d))));
  ok(!dlg.length, 'no alert / confirm / prompt', a.dialogs);
  const E = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR|Script error/.test(e));
  ok(!E.length, 'no page errors (desk)', E);
  /* by role */
  const rl = await a.ev(() => { if (!window._gcApprDetails || !window.GCOpen) return null; const R = window._gcRP, o = R && R.role; const r0 = window._gcApprDetails.rowHtml({ key: 'x:1', title: 't' }, 'tab', null);
    if (R) R.role = () => 'Subcontractor'; const r1 = window._gcApprDetails.rowHtml({ key: 'x:1', title: 't' }, 'tab', null); if (R) R.role = o;
    return { staff: /Details/.test(r0), sub: r1, plain: window.GCOpen.link({ name: 'Nothing.pdf' }, 'Nothing.pdf') }; });
  ok(rl && rl.staff && rl.sub === '' && !/data-gcop=/.test(rl.plain), 'by role: staff get Details, a sub role does not; a record with no file stays plain text', rl);

  /* ══ 3. phone ══ */
  console.log('3. phone (390 px)');
  const p = await computer(NICK, 'nickphone', true);
  const wide = await p.ev(() => innerWidth);
  await toFiles(p);
  const pj = await H.waitFor(p, () => { const h = document.getElementById('gcsr-job'); return h && h.querySelector('a[data-gcop]') ? { n: h.querySelectorAll('a[data-gcop]').length, wide: document.documentElement.scrollWidth <= innerWidth + 1 } : null; }, null, 20000);
  ok(pj && pj.n >= 2 && pj.wide, 'phone: the "✍ Signed copies" names are links; no sideways scroll (' + wide + ' px)', pj);
  if (pj) { await p.page().evaluate(() => document.getElementById('gcsr-job').scrollIntoView({ block: 'center' })); await p.page().screenshot({ path: path.join(SHOTS, '4_phone_signed_copies_links.png') }); }
  const shownP = await toApprovals(p);
  if (shownP) {
    await p.ev(() => document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"] [data-apdt-toggle]').click());
    const PP = await H.waitFor(p, () => { const x = document.querySelector('.apx-list .apx-row[data-k="ap2:OP1"] [data-apdt-panel]'); return x ? { links: x.querySelectorAll('a[data-gcop]').length, t: x.innerText, wide: document.documentElement.scrollWidth <= innerWidth + 1 } : null; }, null, 10000);
    ok(PP && PP.links >= 1 && /Drywall hang and finish/.test(PP.t) && PP.wide, 'phone: 🔍 Details with the file link and the line items; no sideways scroll', PP && { links: PP.links, wide: PP.wide });
    await p.page().evaluate(() => document.querySelector('.apx-row[data-k="ap2:OP1"] [data-apdt-panel]').scrollIntoView({ block: 'start' }));
    await p.page().screenshot({ path: path.join(SHOTS, '5_phone_approval_details.png') });
    await p.ev(() => document.querySelector('.apx-row[data-k="ap2:OP1"] [data-apdt-panel] a[data-gcop]').click());
    const v5 = await viewer(p);
    ok(v5 && v5.mode === 'phone' && v5.close === '✕ Close' && v5.dl && v5.full && !v5.navy, 'phone: the PDF opens full screen with ✕ Close and ⬇️ Download', v5);
    await H.sleep(800);
    await p.page().screenshot({ path: path.join(SHOTS, '6_phone_pdf_open.png') });
    await closeViewer(p);
    ok(await p.ev(() => !document.getElementById('gc-viewer')), '✕ Close closes it');
  } else ok(false, 'phone: the card is on ✅ Approvals');
  const E2 = p.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR|Script error/.test(e));
  ok(!E2.length, 'no page errors (phone)', E2);
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log('\nOPENPDF ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
