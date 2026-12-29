/* DOCTRUTH (owner 12/28: "im adding a bunch of documents into the system at once its a zip file … if i have invoices in here those ARE correct
   documents and update data" · "any real document with signatures is real and what is fact"). Done the way he does it: 💎 > Import ZIP, one folder
   per school address, typed and scanned papers mixed; then the job's own numbers are read. Made-up jobs, papers and people, offline.
   Papers go through the real reader (doc-post.js readOne → _lib/docpost.js); only the scan reader's answer is made up here.
   WHO=zip: the import. WHO=again: a job loaded before this rule, "Check these papers again". WHO=close: the page closes while it reads.
   Run: WHO=zip|again|close node tools/tests/test_DOCTRUTH.mjs <build> [shots] */
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
import * as P3 from './lib/slice3/paths.mjs';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.'), SH = process.argv[3] || '', WHO = process.env.WHO || 'zip'; if (SH) fs.mkdirSync(SH, { recursive: true });
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
let pass = 0, fail = 0; const T0 = Date.now();
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); return !!c; };
const say = m => console.log(m + ' [' + Math.round((Date.now() - T0) / 1000) + 's]');
const JSZip = require(P3.JSZIP), FN = path.join(build, 'netlify/functions'), DOCPOST = require(path.join(FN, 'doc-post.js')), AI = require(path.join(FN, '_lib/ai.js')), sel = require(path.join(FN, 'selections.js'))._sel;
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n), NICK = acct('Nick Gray'), OFFICE = acct('Office Demo'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ── the papers ── */
const pdf = (head, title, lines) => Buffer.from(sel.buildPdf([{ t: 'title', text: head }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x })))));
const ours = (t, l) => pdf('GrayCo Construction Services', t, l);
const SCANS = {}, READN = {};
const scan = (key, text, signature) => { SCANS[key] = { text, signature }; return Buffer.from('%PDF-1.4\n%SCAN:' + key + ';\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1'); };
AI.ready = () => true;
AI.ask = async o => { const d = o.content.find(c => c.source), t = Buffer.from(d.source.data, 'base64').toString('latin1'), k = (/%SCAN:([a-z0-9]+);/.exec(t) || [])[1]; READN[k] = (READN[k] || 0) + 1; const S = SCANS[k]; if (!S || (S.failOnce && READN[k] === 1)) return { ok: false, error: 'timeout' }; return { ok: true, out: { text: S.text, signature: S.signature } }; };
const G = 'GrayCo Construction Services\n';
const N = '100 Demo Ave, Memphis, TN 38101', So = '200 Demo Ave, Memphis, TN 38102', W = '300 Demo Ave, Memphis, TN 38103', O = '400 Demo Ave, Memphis, TN 38104';
const inv = (num, addr, amt, date) => ours('INVOICE', ['Invoice #: ' + num, 'Invoice date: ' + (date || '12/01/2026'), 'Project: ' + addr, 'Amount due: $' + amt]);
const papers = {
  ['100 Demo Ave/Construction Contract.pdf']: ours('Construction Contract', ['Client: Sample School District', 'Property address: ' + N, 'Contract sum: $62,500.00', 'Contract date: 10/01/2026', 'Signed by: Pat Sample']),
  ['100 Demo Ave/Change Order 1.pdf']: ours('Change Order', ['Change Order No: 1', 'Customer: Sample School District', 'Property address: ' + N, 'Change order amount: $2,500.00', 'New contract sum: $65,000.00', 'Date: 11/02/2026', 'Signed by: Pat Sample']),
  ['100 Demo Ave/Change Order 2.pdf']: scan('co2', G + 'Change Order\nChange Order No: 2\nCustomer: Sample School District\nProperty address: ' + N + '\nChange order amount: $3,200.00\nDate: 11/20/2026\nOwner signature:', 'yes'),
  ['100 Demo Ave/Invoice 3002.pdf']: inv('3002', N, '7,000.00'),
  ['100 Demo Ave/Invoice 3010.pdf']: inv('3010', N, '9,000.00'),
  ['100 Demo Ave/Drywall Invoice D-778.pdf']: pdf('Test Drywall LLC', 'INVOICE', ['Invoice #: D-778', 'Bill to: GrayCo Construction Services', 'Project: ' + N, 'Invoice date: 11/28/2026', 'Amount due: $3,150.00']),
  ['100 Demo Ave/Lien Waiver Test Drywall.pdf']: pdf('Test Drywall LLC', 'Conditional Waiver and Release of Lien', ['Subcontractor: Test Drywall LLC', 'Property address: ' + N, 'Amount: $3,150.00', 'Signed by: Sam Sample']),
  ['100 Demo Ave/COI Test Drywall.pdf']: pdf('Certificate of Liability Insurance', 'ACORD 25', ['Insured: Test Drywall LLC', 'Certificate holder: GrayCo Construction Services']),
  ['200 Demo Ave/Invoice 3001.pdf']: inv('3001', So, '4,500.00'),
  ['200 Demo Ave/Invoice 3003.pdf']: inv('3003', So, '6,000.00'),
  ['200 Demo Ave/Proposal.pdf']: ours('Proposal', ['Client: Sample School District', 'Property address: ' + So, 'Proposal total: $99,000.00']),
  ['300 Demo Ave/Pay App 1.pdf']: ours('Application and Certificate for Payment', ['Application No: 1', 'Project: ' + W, 'Contractor: GrayCo Construction Services', 'Application date: 10/31/2026', 'Period to: 10/31/2026', 'Contract sum to date: $100,000.00', 'Retainage: $1,000.00', 'Current payment due: $10,000.00']),
  ['300 Demo Ave/Pay App 2.pdf']: ours('Application and Certificate for Payment', ['Application No: 2', 'Project: ' + W, 'Contractor: GrayCo Construction Services', 'Application date: 11/30/2026', 'Period to: 11/30/2026', 'Contract sum to date: $100,000.00', 'Retainage: $3,000.00', 'Total completed and stored to date: $33,000.00', 'Less previous certificates for payment: $10,000.00', 'Current payment due: $20,000.00']),
  ['300 Demo Ave/Construction Contract scan.pdf']: scan('unclear', G + 'Construction Contract\nClient: Sample School District\nProperty address: ' + W + '\nContract sum: $77,000.00\nOwner signature:', 'unclear'),
  ['300 Demo Ave/Invoice 3020.pdf']: scan('late', G + 'INVOICE\nInvoice #: 3020\nInvoice date: 12/02/2026\nProject: ' + W + '\nAmount due: $1,250.00', 'no'),
  ['100 Demo Ave/Maple_Certified_Payroll_WE_12-12-2026.pdf']: ours('Certified Payroll', ['Week ending: 12/12/2026']),
  ['100 Demo Ave/Maple_Certified_Payroll_WE_12-19-2026.pdf']: ours('Certified Payroll', ['Week ending: 12/19/2026']),
  ['100 Demo Ave/Maple_Certified_Payroll_WE_12-19-2026_SIGNED.pdf']: ours('Certified Payroll', ['Week ending: 12/19/2026', 'Signed by: Sam Demo']),
  ['misc/walk notes.pdf']: ours('Notes', ['Talked about the paint colours.'])
};
SCANS.late.failOnce = true;
const zipOf = async m => { const z = new JSZip(); for (const k in m) z.file(k, m[k]); return z.generateAsync({ type: 'nodebuffer' }); };
const FILES = new Map(), ref = (buf, ext) => { const h = crypto.createHash('sha256').update(buf).digest('hex'), r = 'sb:crm-files/' + h + '.' + ext; FILES.set(r, { buf, ext }); return { ref: r, hash: h }; };

/* ── the CRM before he imports ── */
resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
const J = (id, name, address, po, o) => Object.assign({ id, name, client: 'Sample School District', address, autoPO: po, type: 'Commercial', pm: 'Demo PM', status: 'Active', subs: [{ id: 'PS' + id, subId: 'SUB1', name: 'Test Drywall LLC' }], updatedAt: ago(2) }, o);
cset('projects', [J('PRJ1', 'Sample School North', N, 'S101', { contract: 50000 }), J('PRJ2', 'Sample School South', So, 'S102', { contract: 80000 }), J('PRJ3', 'Sample School West', W, 'S103', { contract: 70000 }), J('PRJ4', 'Sample Office', O, 'S104', { contract: 20000 })]);
cset('subs', [{ id: 'SUB1', name: 'Test Drywall LLC', contact: 'Sam Sample' }]);
const I = (id, pid, num, amt, o) => Object.assign({ id, pid, type: 'client', invNum: num, qbNum: num, qbKey: 'QB:invoice:' + num, amt, date: '2026-12-01', status: 'sent', source: 'QuickBooks import', client: 'Sample School District', updatedAt: ago(3) }, o);
cset('invs', [I('Q3002', 'PRJ4', '3002', 7000), I('Q3001', 'PRJ2', '3001', 4000), I('Q3003', 'PRJ2', '3003', 5000, { status: 'partial', payments: [{ id: 'PAY1', type: 'Payment', amount: 1000, date: '2026-12-05', method: 'Check' }], amountPaid: 1000, partialPaid: 1000, openBalance: 4000 })]);
cset('cos', [{ id: 'CO1', pid: 'PRJ1', num: 'CO-1', desc: 'More doors', amt: 1000, status: 'pending', date: '2026-10-20', updatedAt: ago(3) }]);
for (const k of ['changeOrders', 'schedule', 'leads', 'expenses', 'projectDocs', 'gc_office_tasks', 'estimates', 'customers']) cset(k, []);

/* ── stubs: the reader for real; anything outward is counted ── */
let PAGE = null, CRM = null, HOLD = null; const OUT = [], READS = {}, WANT = { fail: {} };
onFn('doc-post', async ({ body }) => {
  if (!body) return { ok: true };
  if (body.action === 'read' || body.action === 'text') {
    if (HOLD) await HOLD;
    try { CRM = await PAGE.evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: (window._crm && window._crm.subs) || [], vendors: [] })); } catch (e) {}
    const items = [];
    for (const it of body.items || []) { if (body.action === 'read') READS[it.name] = (READS[it.name] || 0) + 1;
      if (body.action === 'text') { const f = FILES.get(it.ref); const x = f ? await DOCPOST._t.textOf(f.buf, f.ext, it.mime) : { text: '' }; items.push({ ref: it.ref, ok: !!f, text: x.text, via: x.via }); }
      else items.push(await DOCPOST._t.readOne(it, body, CRM, async r => FILES.get(r) || null)); }
    return { ok: true, items };
  }
  if (body.action === 'signed') return { ok: true, items: [] };
  OUT.push(['doc-post', body.action]); return { ok: true, id: 'ss' };
});
onFn('portal-sign', async ({ body }) => { if (body && body.action !== 'list') OUT.push(['portal-sign', body.action]); return { ok: true, id: 'rq' }; });
for (const f of ['send-email', 'send-sms', 'sms', 'push', 'notify', 'portal-notify']) onFn(f, async ({ body }) => { OUT.push([f, body && body.action]); return { ok: true }; });

async function start(email, name, need){
  const A = await computer(name, { build, init: [`window.__GC_DOCTRUTH_SINCE__ = ${Date.now() - 9 * 864e5};`] }); PAGE = A.page();
  await A.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: P3.JSZIP, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await A.page().exposeFunction('nodeStore', async (b64, nm) => { const buf = Buffer.from(b64, 'base64'), ext = (/\.([a-z0-9]+)$/i.exec(nm) || [, 'pdf'])[1].toLowerCase(), r = ref(buf, ext); return { ref: r.ref, hash: r.hash, type: 'application/pdf', size: buf.length }; });
  await A.page().exposeFunction('nodeFile', async r => { const f = FILES.get(r); return f ? f.buf.toString('base64') : ''; });
  await signIn(A, email, 20000); await sleep(9000); /* the first sign-in on a device reloads the tab once */ await ready(A); return A;
}
async function ready(A){
  ok(!!(await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcZipImport && !!window._gcDocTruth && !!window._gcDocUnify && !!window._gcDocFill && typeof window._setProjectDocs === 'function' && !!window._gcDocUnify._seen(), null, 70000)), 'the CRM is open');
  await A.ev(() => { window._gcFileUrl = async r => { const b = await window.nodeFile(String(r)); return b ? 'data:application/pdf;base64,' + b : ''; }; window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); }; });
}
async function importZip(A, buf, name){
  await A.ev(() => { const o = document.getElementById('gczi-ov'); if (o) o.remove(); window._gcZipImport.open(); });
  await A.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: name || 'schools.zip', mimeType: 'application/zip', buffer: buf });
  const S = await waitFor(A, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 40000);
  await sleep(1500); await A.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  const t = await waitFor(A, () => window._gcZipImport.state().done ? document.querySelector('#gczi-ov .sum').innerText : null, null, 60000);
  return { S, t };
}
const docsOf = A => A.ev(async () => ((await window.idbGet('projectDocs')) || []).map(d => ({ id: d.id, pid: d.pid, name: d.name, kind: d.docKind || '', read: d.docRead ? (d.docRead.state || 'done') + ':' + (d.docRead.kind || '') + ':' + (d.docRead.via || '') : '', portal: d.portalShare === true, subs: d.shareSubs === true, unsorted: d.unsorted === true, archived: d.archived === true || d.docArchived === true, inv: d.invId || '', truth: d.truth || null })));
/* reading is over when nothing is waiting: the build's own word when it has one, else no new read for 6 s */
async function settled(A, ms){ const end = Date.now() + (ms || 150000); let n = -1, q = 0; while (Date.now() < end) { const D = await docsOf(A), left = D.filter(d => d.pid && (!d.read || (/^reading/.test(d.read) && WHO !== "close"))).length, s = JSON.stringify([D.map(d => d.read), Object.values(READS).reduce((a, b) => a + b, 0)]); if (s === n && !left && !(await A.ev(() => window._gcDocTruth.busy()))) { if (++q >= 5) return D; } else q = 0; n = s; await sleep(1200); } return docsOf(A); }
const jobs = A => A.ev(() => JSON.parse(JSON.stringify(window._crm.projects.map(p => ({ id: p.id, contract: +p.contract, status: p.status, from: p.contractFrom || null, fill: (p.docFill || []).map(e => e.field + ':' + e.how + ':' + e.value), signAsk: p.signAsk || null })))));
const invsAll = A => A.ev(() => JSON.parse(JSON.stringify((window._crm.invoices || window._crm.invs).map(x => ({ id: x.id, pid: x.pid, type: x.type, n: x.invNum || x.drawType, amt: +x.amt, st: x.status, arch: x.archived === true, src: x.source || '', ret: x.retainage, ctd: x.contractToDate, noSend: x.noSend === true, moved: x.movedFrom || null })))));
const cosAll = A => A.ev(() => JSON.parse(JSON.stringify((window._crm.changeOrders || []).map(c => ({ id: c.id, pid: c.pid, n: c.num, amt: +c.amt, st: c.status, arch: c.archived === true })))));
const live = L => L.filter(x => !x.arch && x.st !== 'void');
const by = (L, pid, n) => live(L).filter(x => (!pid || x.pid === pid) && String(x.n) === n);
function show(t, x){ console.log('  · ' + t + ': ' + JSON.stringify(x)); }

function truths(j, i, c, D){
  const J = id => j.find(x => x.id === id);
  ok(J('PRJ1').contract === 62500, 'the signed contract wins: J1 contract 50,000 → 62,500 (not 65,000: the new sum with the change order is not the contract)', J('PRJ1'));
  ok(by(c, 'PRJ1', 'CO-1').length === 1 && by(c, 'PRJ1', 'CO-1')[0].amt === 2500 && by(c, 'PRJ1', 'CO-1')[0].st === 'approved', 'CO 1 on the job as pending 1,000 is now signed 2,500, once', c);
  ok(live(c).filter(x => x.pid === 'PRJ1' && /2$/.test(x.n)).length === 1 && live(c).some(x => x.pid === 'PRJ1' && /2$/.test(x.n) && x.amt === 3200 && x.st === 'approved'), 'the scanned, hand-signed CO 2 is signed 3,200, once', c);
  ok(by(i, '', '3002').length === 1 && by(i, '', '3002')[0].pid === 'PRJ1' && by(i, '', '3002')[0].id === 'Q3002', 'invoice 3002 (sat on another job) is moved to the job on the paper, never two', i.filter(x => x.n === '3002'));
  ok(by(i, 'PRJ1', '3010').length === 1 && by(i, 'PRJ1', '3010')[0].amt === 9000, 'the new invoice 3010 is made once', i.filter(x => x.n === '3010'));
  ok(by(i, 'PRJ2', '3001').length === 1 && by(i, 'PRJ2', '3001')[0].amt === 4500, 'invoice 3001: our issued paper wins, 4,000 → 4,500', i.filter(x => x.n === '3001'));
  ok(by(i, 'PRJ2', '3003').length === 1 && by(i, 'PRJ2', '3003')[0].amt === 5000, 'invoice 3003 has a payment: its amount is not changed by itself', i.filter(x => x.n === '3003'));
  const pa = live(i).filter(x => x.pid === 'PRJ3' && /^PA-|Pay App/.test(x.n));
  ok(pa.length === 2 && pa.map(x => x.amt).sort().join() === '10000,20000', 'pay apps 1 and 2: two invoices, each only its own amount', pa);
  ok(J('PRJ3').contract === 70000, 'J3: the “contract sum to date” and a contract whose signature is unclear change nothing', J('PRJ3'));
  ok(by(i, 'PRJ3', '3020').length === 1 && by(i, 'PRJ3', '3020')[0].amt === 1250, 'the scan whose first read failed is read again: invoice 3020, once', { i: i.filter(x => x.pid === 'PRJ3'), D: D.filter(d => /3020/.test(d.name)) });
  ok(!live(i).some(x => x.type === 'sub' && !(x.amt > 0)), 'no $0 sub invoice made from a paper that could not be read', i.filter(x => x.type === 'sub'));
  ok(live(i).filter(x => x.type === 'sub').length === 1, 'the sub’s own invoice is a sub invoice, once', i.filter(x => x.type === 'sub'));
  ok(J('PRJ2').contract === 80000, 'the unsigned proposal changes nothing', J('PRJ2'));
  ok(!D.some(d => d.pid && /^reading/.test(d.read)), 'no paper is left half read', D.filter(d => /^reading/.test(d.read)));
}
const all = async A => [await jobs(A), await invsAll(A), await cosAll(A), await docsOf(A)];
const dump = (j, i, c, D) => { j.forEach(x => show('job', x)); i.forEach(x => show('inv', x)); c.forEach(x => show('co', x)); D.forEach(x => show('doc', x)); };

async function shot(A, n, sel){ if (!SH) return; await A.ev(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await sleep(700); const c = await A.ctx.newCDPSession(A.page()), v = A.page().viewportSize(); await c.send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 2, mobile: false }); await sleep(300); await A.page().screenshot({ path: SH + '/' + n + '.png' }); await c.send('Emulation.clearDeviceMetricsOverride'); }
async function openJob(A, id){ for (let k = 0; k < 3; k++) { await waitFor(A, () => document.readyState === 'complete' && !!window._navToJob && !!window._gcFpMoney, null, 60000); await sleep(1500); await A.ev(i => window._navToJob(i), id); if (await waitFor(A, i => window._gcOpenProject && window._gcOpenProject.id === i && !!document.querySelector('.gc-jobhead'), id, 12000)) return true; } ok(false, 'the job page opens'); }
/* one number on every screen */
async function money(A, pid, con, co){
  const x = await A.ev(pid => { const p = window._crm.projects.find(q => q.id === pid), M = window._gcMoneyStrip; return { acct: window._gcAcctTotal(p), contract: +(p.contractAmount || p.contract), cos: window._crm.changeOrders.filter(c => c.pid === pid && c.status === 'approved' && !c.archived).reduce((t, c) => t + +c.amt, 0), inv: window._crm.invoices.filter(i => i.pid === pid && i.type === 'client' && !i.archived && i.status !== 'void').reduce((t, i) => t + +i.amt, 0), left: M.toBill(p) }; }, pid);
  const lf = typeof x.left === 'number' ? x.left : x.left && (x.left.left != null ? x.left.left : x.left.amount); ok(x.acct === con + co && x.contract === con && x.cos === co, 'P&L / commission base, contract and change orders: ' + con + ' + ' + co, x); ok(Math.abs(lf - (con + co - x.inv)) < 0.01, 'left to bill = contract + change orders − invoices', x);
}
async function again(){
  const S = (n, b, o) => { const r = ref(b, 'pdf'); return Object.assign({ id: 'OD' + n, pid: 'PRJ1', ref: r.ref, hash: r.hash, type: 'application/pdf', source: 'zip-import', zipBatch: 'ZB1', by: 'Nick Gray', uploadedAt: ago(0.9), cat: 'Documents', docRead: { at: ago(0.9), by: 'Nick Gray', via: 'intake', kind: (o && o.docKind) || 'other' } }, o); };
  const C1 = papers['100 Demo Ave/Construction Contract.pdf'], wk = 'Maple_Certified_Payroll_WE_12-19-2026';
  cset('projectDocs', [S(1, C1, { name: 'Construction_Contract_EXECUTED_by_KLM.pdf', docKind: 'contract' }), S(2, ours('Construction Contract', ['Contract sum: $58,000.00']), { name: 'Construction_Contract.pdf', docKind: 'contract' }),
    S(3, papers['100 Demo Ave/Maple_Certified_Payroll_WE_12-19-2026_SIGNED.pdf'], { name: wk + '_SIGNED.pdf' }), S(4, papers['100 Demo Ave/Maple_Certified_Payroll_WE_12-19-2026.pdf'], { name: wk + '.pdf' }), S(5, Buffer.from('PK docx'), { name: wk + '.docx' }), S(6, papers['100 Demo Ave/Maple_Certified_Payroll_WE_12-12-2026.pdf'], { name: 'Maple_Certified_Payroll_WE_12-12-2026.pdf' }),
    S(7, papers['100 Demo Ave/Change Order 1.pdf'], { name: 'Change Order 1.pdf', docKind: 'change_order' }), S(8, papers['100 Demo Ave/Invoice 3002.pdf'], { name: 'Invoice 3002.pdf', docKind: 'invoice', invId: 'DUP' }),
    S(12, ours('Certified Payroll', ['Week ending: 12/05/2026']), { name: 'Maple_Certified_Payroll_WE_12-05-2026.pdf', docArchived: true, archivedAt: ago(0.9), archivedWhy: 'superseded', supersededBy: 'OD3', supersededByName: wk + '_SIGNED.pdf' }),
    S(9, Buffer.from('gone'), { name: 'Permit_Form_SIGNED.pdf' }), S(10, ours('Permit', ['x']), { name: 'Permit_Form.pdf' })]);
  cset('invs', cget('invs').concat([I('DUP', 'PRJ1', '3002', 7000, { source: 'document', qbNum: '', qbKey: '', fromDoc: { docId: 'OD8', date: '2026-12-01' }, files: [], docLinks: [{ docId: 'OD8' }] })]));
  const A = await start(NICK, 'again'); await openJob(A, 'PRJ1'); await sleep(8000); const b0 = await all(A);
  ok(b0[0].find(x => x.id === 'PRJ1').contract === 50000 && b0[3].filter(d => d.archived).length === 1, 'nothing by itself on papers that were loaded before', [b0[0][0], b0[3].filter(d => d.archived)]);
  await A.ev(() => window._gcDocTruth.openAgain({ pid: 'PRJ1' })); const pv = await waitFor(A, () => { const e = document.querySelector('#gctr-ov [data-gctr-sum]'); return e && e.querySelector('[data-gctr-go]') ? e.innerText : null; }, null, 60000); console.log('  · ' + String(pv).replace(/\n+/g, ' | ')); await shot(A, '3-again', '#gctr-ov');
  ok(/contract \$50,000 → \$62,500/.test(pv || '') && /3 unsigned copies replaced/.test(pv) && /another week: they come back[\s\S]*WE_12-05/.test(pv) && /signed file does not open[\s\S]*Permit_Form_SIGNED/.test(pv), 'it says first what will change; a signed file that does not open is left alone', pv);
  const b1 = await all(A); ok(b1[0].find(x => x.id === 'PRJ1').contract === 50000 && b1[3].filter(d => d.archived).length === 1, 'nothing is changed before the press');
  await A.ev(() => document.querySelector('#gctr-ov [data-gctr-go]').click()); await waitFor(A, () => document.querySelector('#gctr-ov [data-gctr-done]'), null, 60000); await sleep(2500); await shot(A, '4-again-done', '#gctr-ov');
  const [j, i, c, D] = await all(A); ok(j.find(x => x.id === 'PRJ1').contract === 62500, 'contract 50,000 → 62,500'); ok(by(c, 'PRJ1', 'CO-1').length === 1 && by(c, 'PRJ1', 'CO-1')[0].amt === 2500 && by(c, 'PRJ1', 'CO-1')[0].st === 'approved', 'the old draft CO 1 (1,000) is the signed 2,500, once', c);
  ok(by(i, '', '3002').length === 1 && by(i, '', '3002')[0].pid === 'PRJ1', 'invoice 3002: one, on the job of the paper', i.filter(x => x.n === '3002'));
  ok(D.filter(d => d.archived).map(d => d.id).sort().join() === 'OD2,OD4,OD5', 'the unsigned contract and both unsigned copies of the week are archived; the other weeks and the permit stay, and the week that was put away is back', D.filter(d => d.archived).map(d => d.name)); await money(A, 'PRJ1', 62500, 2500);
  await waitFor(A, () => document.querySelector('#gctr-ov [data-gctr-back="OD2"]'), null, 15000); await A.ev(() => document.querySelector('#gctr-ov [data-gctr-back="OD2"]').click()); await sleep(2500); ok(!(await docsOf(A)).find(d => d.id === 'OD2').archived, 'Undo brings an unsigned copy back');
  await A.ev(() => window._gcDocTruth.openAgain({ pid: 'PRJ1' })); const p2 = await waitFor(A, () => { const e = document.querySelector('#gctr-ov [data-gctr-sum]'); return e && e.querySelector('[data-gctr-go]') ? e.innerText : null; }, null, 60000); ok(/0 unsigned copies replaced · 0 amounts/.test(p2 || ''), 'pressed again: nothing left to do', p2);
  ok(!OUT.filter(o => o[0] !== 'portal-sign' || o[1] !== 'paper-signed').length, 'nothing went out', OUT); ok(!A.errs.length && !(A.dialogs || []).length, 'no page errors, no pop-ups', A.errs);
}
try {
  if (WHO === 'zip' || WHO === 'office') {
    const A = await start(WHO === 'office' ? OFFICE : NICK, WHO), Z = await zipOf(papers), i0 = await invsAll(A); show('before', i0.filter(x => x.n === '3003'));
    say('import'); const r = await importZip(A, Z); console.log('  · ' + String(r.t).replace(/\n/g, ' | '));
    ok(r.S.rows.every(x => /^misc/.test(x.path) || x.pid === { 1: 'PRJ1', 2: 'PRJ2', 3: 'PRJ3' }[x.path[0]]), 'every folder is on its own school job', r.S.rows.map(x => x.path + '>' + x.pid));
    await settled(A); await sleep(5000); say('read');
    const a1 = await all(A); if (process.env.DUMP) dump(...a1); truths(...a1);
    const pay = a1[3].filter(d => /Payroll/.test(d.name)); ok(pay.filter(d => d.archived).map(d => d.name).join() === 'Maple_Certified_Payroll_WE_12-19-2026.pdf', 'the unsigned copy of the signed week is archived; the week without a signed copy stays', pay.map(d => d.name + d.archived));
    const sum = await waitFor(A, () => { const e = document.querySelector('#gczi-ov [data-gctr-sum]'); return e && /papers read/.test(e.innerText) ? e.innerText : null; }, null, 20000); console.log('  · ' + String(sum).replace(/\n+/g, ' | ')); ok(/Contract/.test(sum || '') && /unsigned copy replaced/.test(sum || ''), 'the import sheet says in short what changed');
    await shot(A, '1-summary', '#gczi-ov [data-gctr-sum]');
    const ap = await A.ev(() => (window._gcApxExtra || []).reduce((l, f) => { try { return l.concat(f() || []); } catch (e) { return l; } }, []).filter(x => x.src === 'ziptruth').map(x => x.title)); ok(ap.length === 1, 'all questions of this import are one card on Approvals', ap);
    await money(A, 'PRJ1', 62500, 5700);
    say('Undo on the job page'); await A.ev(() => { const o = document.getElementById('gczi-ov'); if (o) o.remove(); }); await openJob(A, 'PRJ1'); await waitFor(A, () => document.querySelector('#gctr-job [data-gctr-undo]'), null, 15000); await shot(A, '2-job', '#gctr-job');
    const txt = await A.ev(() => document.querySelector('main').innerText); ok(/68,200/.test(txt), 'the job page: 68,200 (contract 62,500 + change orders 5,700)', txt.slice(0, 1200));
    const fc = +((/Files & Docs \(\d+\/(\d+)\)/.exec(txt) || [])[1]), lv = a1[3].filter(d => d.pid === 'PRJ1' && !d.archived).length; ok(fc === lv, 'the job’s file count and list leave the archived copy out', [fc, lv]);
    await A.ev(() => [...document.querySelectorAll('#gctr-job .l')].find(x => /^Contract/.test(x.innerText)).querySelector('[data-gctr-undo]').click()); await sleep(2500); ok((await jobs(A)).find(x => x.id === 'PRJ1').contract === 50000, 'Undo: 50,000 is back');
    say('the same ZIP again'); await importZip(A, Z); await settled(A); await sleep(3000);
    const a2 = await all(A);
    ok(live(a2[1]).length === live(a1[1]).length && live(a2[2]).length === live(a1[2]).length && a2[3].length === a1[3].length, 'the same ZIP again: nothing doubles', [a1, a2].map(a => [live(a[1]).length, live(a[2]).length, a[3].length]).concat([a2[3].filter(d => !a1[3].some(x => x.id === d.id)).map(d => d.name + ' ' + d.read)]));
    ok(!OUT.filter(o => o[1] !== 'paper-signed').length, 'nothing went to a customer or a sub (the open sign requests are only marked signed)', OUT); ok(a2[3].filter(d => d.subs).every(d => /Lien Waiver Test Drywall/.test(d.name)), 'only the sub’s own waiver is on that sub’s portal', a2[3].filter(d => d.subs));
    const w = await A.ev(() => { const T = window._gcDocTruth, U = window._gcDocUnify, L = U._docs(), c = L.find(d => d.truth && d.truth.kind === 'contract' && d.truth.sig === 'yes'), keep = window.__GC_DOCTRUTH_SINCE__, o = x => ({ rec: x, m: { job: { pid: x.pid }, kind: 'contract', audience: 'customer' }, read: { sig: 'yes', fill: { kind: 'contract', contract: 98765, signed: true } } });
      const a = T.takes(o(c)); window.__GC_DOCTRUTH_SINCE__ = Date.now() + 6e4; const b = T.takes(o(c)); window.__GC_DOCTRUTH_SINCE__ = keep; return { a, b }; });
    ok(w.a === true && w.b === false, 'a signed paper put in now counts; one that was on the job before go-live changes nothing by itself', w);
    ok(!A.errs.length && !(A.dialogs || []).length, 'no page errors, no pop-ups', A.errs);
  }
  if (WHO === 'again') await again();
  if (WHO === 'close') {
    const A = await start(NICK, 'close'), Z = await zipOf(papers); let free; HOLD = new Promise(r => { free = r; });
    const pr = importZip(A, Z); setTimeout(() => { free(); HOLD = null; }, 20000);
    await pr; await sleep(1500); const d0 = await docsOf(A); show('at close', d0.map(d => d.name + '=' + d.read));
    say('the page closes while a paper is being read'); await A.page().reload(); HOLD = null; await ready(A); await sleep(195000); say('three minutes later another job is opened'); await openJob(A, 'PRJ2'); await settled(A, 60000); await sleep(5000); say('after reopening');
    const a = await all(A); if (process.env.DUMP) dump(...a); truths(...a);
  }
} catch (e) { ok(false, 'the test ran to its end', String(e && e.stack || e).slice(0, 600)); }
console.log('\n' + (fail ? 'FAILED ' : 'PASSED ') + pass + ' passed, ' + fail + ' failed [' + Math.round((Date.now() - T0) / 1000) + 's]'); process.exit(fail ? 1 : 0);
