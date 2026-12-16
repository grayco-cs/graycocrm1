// test_THEIRPO.mjs <build-dir> — patch THEIRPO: the GC's / owner's PO on the job, the pay app (G702 / G703), the invoice and the lien
// waiver. Offline harness, made-up data. Owner 12/9: "When we do completion to date pay apps, we also have to put other companies pos on
// their ways to get paid I need a spot for that we need ours too but their po needs to be on it".
//   A. node: the block + the edits are in index.html; the field is the CRM's existing customerPO (no new name).
//   B. desk (admin): 🏗 Pay apps shows "Their PO #" (prefilled from the job) and "Our PO"; typing their PO there saves it on the job
//      (cloud); "Make the PDF & send" → the G702 / G703 text has "Our PO: H393 · Their PO: …" (+ the G702 rows); a job with no
//      their-PO → the G702 has "PO H777", no "Their PO" anywhere; the invoice page's chip has both POs / only ours; the GrayCo final
//      lien waiver has the Our PO / Their PO row / none; the desk 🧾 sheet saves both fields; no alert / confirm; no page errors.
// Usage: node test_THEIRPO.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs; GC_SHOTS = screenshots dir)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || P3.shots('shots') + '/';
const build = process.argv[2];
if (!build) { console.error('usage: node test_THEIRPO.mjs <dir with index.html>'); process.exit(2); }
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. node');
const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(t.includes('<script id="gc-patch-theirpo">') && t.includes('/* __GC_PATCH_THEIRPO__'), 'the THEIRPO block is in index.html');
ok((t.match(/\/\* THEIRPO/g) || []).length >= 10, 'the pay app / invoice / lien waiver / job info edits are in', (t.match(/\/\* THEIRPO/g) || []).length);
ok(/i\('customerPO', "Customer's PO"\)/.test(t) && /field: 'customerPO'/.test(t), 'the field is the CRM\'s existing customerPO (new-job form + data check)');

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'J1', autoPO: 'H393', name: 'Sample Ceilings', client: 'Sample GC LLC', clientEmail: 'billing@example.com', address: '1 Demo Way', type: 'Commercial TI', isCommercial: true, gcJob: true, pm: 'Demo PM', status: 'active', pct: 40, contract: 10000,
      customerPO: '4500-778', customerJobNo: 'GC-22-118', sov: [{ id: 's1', desc: 'Ceilings', value: 10000 }], updatedAt: ago(2) },
    { id: 'J2', autoPO: 'H394', name: 'Sample Walls', client: 'Sample GC LLC', clientEmail: 'billing@example.com', address: '2 Demo Way', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'active', pct: 30, contract: 8000,
      sov: [{ id: 's1', desc: 'Walls', value: 8000 }], updatedAt: ago(2) },
    { id: 'J3', autoPO: 'H777', name: 'Sample Floors', client: 'Sample Owner', clientEmail: 'owner@example.com', address: '3 Demo Way', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'active', pct: 30, contract: 5000,
      sov: [{ id: 's1', desc: 'Floors', value: 5000 }], updatedAt: ago(2) }]);
  H.cset('invs', [
    { id: 'INV1', pid: 'J1', type: 'client', amt: 2500, date: '2026-12-01', status: 'sent', desc: 'Progress bill' },
    { id: 'INV3', pid: 'J3', type: 'client', amt: 1000, date: '2026-12-01', status: 'sent', desc: 'Progress bill' }]);
  H.cset('customers', []); H.cset('subs', []); H.cset('vendors', []); H.cset('projectDocs', []); H.cset('estimates', []); H.cset('leads', []); H.cset('expenses', []); H.cset('schedule', []);
}
/* a stand-in jsPDF (the CDN is offline here): every text() is kept in window.__pdfText */
const FAKEPDF = `(() => { window.__pdfText = []; function J(){ var self = this; this.internal = { pageSize: { getWidth: function(){ return 612; }, getHeight: function(){ return 792; } } };
  return new Proxy(this, { get: function(t, k){ if (k in t) return t[k]; if (typeof k === 'symbol' || k === 'then' || k === 'toJSON') return undefined; return function(){ return self; }; } }); }
  J.prototype.text = function(x){ window.__pdfText.push([].concat(x).join(' ')); return this; };
  J.prototype.splitTextToSize = function(x){ return [String(x)]; };
  J.prototype.output = function(k){ var b = new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }); return k === 'blob' ? b : k === 'datauristring' ? 'data:application/pdf;base64,JVBERi0xLjQ=' : ''; };
  J.prototype.save = function(){ return this; };
  window.jspdf = { jsPDF: J }; })()`;
const OPEN = [];
try {
  seed();
  H.onFn('field-ops', ({ body }) => ({ ok: true, id: 'appr_payapp_' + (body && body.projectId) + '_' + (body && body.number), queued: true }));
  console.log('B. desk (admin)');
  const A = await H.computer('desk', { build, init: [FAKEPDF] }); OPEN.push(A);
  ok(await H.signIn(A, ADMIN, 60000), 'signed in');
  ok(await H.waitFor(A, () => !!(window._gcA8 && window._gcA8.payApp && window._gcTheirPo && (window._crm.projects || []).length >= 3 && (window._crm.invoices || []).length >= 2), null, 90000), 'the CRM is up (pay apps + THEIRPO)');
  ok(await A.ev(() => JSON.stringify(window._gcTheirPo('J1')) === JSON.stringify({ our: 'H393', po: '4500-778', job: 'GC-22-118' }) && window._gcTheirPo('J3').po === '' && window._gcPoLine('J3', true) === ''), '_gcTheirPo reads the job (and an unknown PO is empty — never made up)');

  // 1. the pay app window: prefilled, typed → saved on the job
  await A.ev(() => window._gcA8.payApp.open('J2'));
  ok(await H.waitFor(A, () => !!document.querySelector('#gc-a8-payapps [data-a8="theirPo"]') || !!document.querySelector('[data-a8="theirPo"]'), null, 15000), 'Pay apps shows "Their PO #"');
  ok(await A.ev(() => { const i = document.querySelector('[data-a8="theirPo"]'), o = document.querySelector('[data-a8-ourpo]'); return i.value === '' && /Our PO H394/.test(o.textContent); }), 'empty for a job with none, and "Our PO H394" next to it');
  await A.page().locator('[data-a8="theirPo"]').fill('4500-901');
  await A.page().locator('[data-a8="theirJob"]').fill('W-77');
  await A.page().locator('[data-a8="theirJob"]').press('Tab');
  ok(await (async () => { for (let i = 0; i < 40; i++) { const p = (H.cget('projects') || []).find(x => x.id === 'J2') || {}; if (p.customerPO === '4500-901' && p.customerJobNo === 'W-77') return true; await sleep(400); } return false; })(), 'typed in the pay app → saved on the job in the cloud (customerPO / customerJobNo)', (H.cget('projects') || []).find(x => x.id === 'J2'));
  ok(await H.waitFor(A, () => (document.querySelector('[data-a8="theirPo"]') || {}).value === '4500-901' && (document.querySelector('[data-a8="theirJob"]') || {}).value === 'W-77', null, 8000), 'the boxes keep what was typed (no repaint wipes the next box)');
  await A.page().screenshot({ path: path.join(SHOTS, 'theirpo_payapp.png'), scale: 'device' }).catch(() => {});
  try { const b = await A.ctx.newPage(); await b.close(); } catch (e) {}
  // send → the PDF
  await A.ev(() => { window.__pdfText = []; const i = document.querySelector('tr[data-sov] [data-a8="pct"]'); i.value = '50'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(1200);
  await A.ev(() => { document.querySelector('[data-a8="send"]').click(); });
  const tx2 = await H.waitFor(A, () => (window.__pdfText || []).some(x => /CONTINUATION SHEET/.test(x)) && window.__pdfText.slice(), null, 20000);
  const all2 = (tx2 || []).join('\n');
  ok(/Our PO: H394 · Their PO: 4500-901 · Their job #: W-77/.test(all2), 'G702 / G703 header: "Our PO: H394 · Their PO: 4500-901 · Their job #: W-77"', (tx2 || []).slice(0, 12));
  ok((all2.match(/Our PO: H394 · Their PO: 4500-901/g) || []).length >= 2, 'both pages (G702 and G703) carry both POs');
  ok(/Their PO:\n4500-901|Their PO: 4500-901/.test(all2) && (tx2 || []).includes('Their PO:') && (tx2 || []).includes('4500-901') && (tx2 || []).includes('Our PO:'), 'the G702 lists Our PO / Their PO rows');
  for (let i = 0; i < 40 && !A.fn.some(f => f.name === 'field-ops'); i++) await sleep(300);
  const fo = A.fn.filter(f => f.name === 'field-ops').pop();
  ok(fo && /Our PO: H394 · Their PO: 4500-901/.test(fo.body.html || ''), 'the pay app e-mail (waiting on ✅ Approvals) names both POs', fo && fo.body && String(fo.body.html).slice(0, 300));
  await A.ev(() => { const o = document.getElementById('gc-a8-payapps'); if (o) o.remove(); document.querySelectorAll('.gc-a8-ov,[id^="gc-a8-"]').forEach(x => { if (x.id !== 'gc-a8-css') x.remove(); }); });

  // absent → omitted
  await A.ev(() => window._gcA8.payApp.open('J3'));
  await H.waitFor(A, () => !!document.querySelector('[data-a8="theirPo"]'), null, 15000);
  await A.ev(() => { window.__pdfText = []; const i = document.querySelector('tr[data-sov] [data-a8="pct"]'); i.value = '40'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(1200);
  await A.ev(() => document.querySelector('[data-a8="send"]').click());
  const tx3 = await H.waitFor(A, () => (window.__pdfText || []).some(x => /CONTINUATION SHEET/.test(x)) && window.__pdfText.slice(), null, 20000);
  const all3 = (tx3 || []).join('\n');
  ok(/PO H777 · Sample Floors/.test(all3) && !/Their PO/.test(all3) && !/Their job/.test(all3), 'no their PO → the G702 / G703 say "PO H777" and nothing about theirs', (tx3 || []).slice(0, 10));
  ok(((H.cget('projects') || []).find(x => x.id === 'J3') || {}).customerPO == null || ((H.cget('projects') || []).find(x => x.id === 'J3') || {}).customerPO === '', 'an empty box does not invent one on the job');
  await A.ev(() => { document.querySelectorAll('[id^="gc-a8-"]').forEach(x => { if (x.id !== 'gc-a8-css') x.remove(); }); });

  // 2. the invoice page
  const inv = await A.ev(() => { window.__gcInvoiceReturnHTML = true; let a = '', b = ''; try { a = window._gcViewInvoicePDF('INV1', 'J1') || window.__gcInvoiceLastHTML || ''; window.__gcInvoiceLastHTML = ''; b = window._gcViewInvoicePDF('INV3', 'J3') || window.__gcInvoiceLastHTML || ''; } catch (e) { a = 'ERR ' + e.message; } window.__gcInvoiceReturnHTML = false; return { a: String(a), b: String(b) }; });
  const chipA = (/<div class="chip">([^<]*)<\/div>/.exec(inv.a) || [])[1] || '', chipB = (/<div class="chip">([^<]*)<\/div>/.exec(inv.b) || [])[1] || '';
  ok(/Our PO H393 &middot; Their PO 4500-778 &middot; Their job # GC-22-118/.test(chipA), 'the invoice: "Our PO H393 · Their PO 4500-778 · Their job # GC-22-118"', chipA || inv.a.slice(0, 200));
  ok(/&middot; PO H777$/.test(chipB) && !/Their/.test(chipB), 'an invoice with no their PO: only ours, as before', chipB);
  // the jsPDF invoice
  await A.ev(() => { window.__pdfText = []; return window._gcBuildInvoicePDF ? Promise.resolve(window._gcBuildInvoicePDF({ id: 'INV1', amt: 2500, desc: 'Progress bill' }, window._crm.projects.find(p => p.id === 'J1'))).then(() => 1) : null; });   /* (the jsPDF stand-in itself cannot be sent back) */
  const tx4 = await H.waitFor(A, () => (window.__pdfText || []).length > 3 && window.__pdfText.slice(), null, 8000);
  ok((tx4 || []).some(x => x === 'Our PO: H393 · Their PO: 4500-778 · Their job #: GC-22-118'), 'the PDF invoice prints both POs', (tx4 || []).slice(0, 12));
  await A.ev(() => { window.__pdfText = []; return Promise.resolve(window._gcBuildInvoicePDF({ id: 'INV3', amt: 1000 }, window._crm.projects.find(p => p.id === 'J3'))).then(() => 1); });
  const tx5 = await H.waitFor(A, () => (window.__pdfText || []).length > 3 && window.__pdfText.slice(), null, 8000);
  ok(!(tx5 || []).some(x => /Their PO/.test(x)), 'the PDF invoice of a job with no their PO prints no such line');

  // 3. the lien waiver (📚 Documents → GrayCo final waiver)
  const lw = await A.ev(async () => { const D3 = window._gcDocs3; if (!D3) return { err: 'no docs3' }; const a = await D3.html('gen:lien_uncond_final_gc', 'J1', true); const b = await D3.html('gen:lien_uncond_final_gc', 'J3', true); return { a: String(a || ''), b: String(b || '') }; });
  ok(/Their PO \/ job #/.test(lw.a) && /4500-778 \/ GC-22-118/.test(lw.a) && /H393/.test(lw.a), 'the GrayCo final lien waiver: an Our PO / Their PO row', (lw.err || lw.a.slice(0, 100)));
  ok(lw.b.length > 100 && !/Their PO/.test(lw.b), 'a waiver for a job with no their PO: no such row');

  // 4. the desk sheet (🧾 Their PO / contract #)
  await A.ev(() => window._gcTheirPoEdit('J3'));
  await A.page().locator('#gctp-ov [data-tp="po"]').fill('OWN-5');
  await A.page().locator('#gctp-ov [data-tp-a="save"]').click();
  ok(await (async () => { for (let i = 0; i < 30; i++) { const p = (H.cget('projects') || []).find(x => x.id === 'J3') || {}; if (p.customerPO === 'OWN-5') return true; await sleep(400); } return false; })(), '🧾 sheet → saved on the job (cloud)');
  ok(A.dialogs.filter(d => d.type === 'alert' || d.type === 'confirm').length === 0, 'no alert / confirm', A.dialogs);
  ok(A.errs.length === 0, 'no page errors', A.errs.slice(0, 5));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
