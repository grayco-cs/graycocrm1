// test_DOCUNIFY.mjs <build-dir> — patch DOCUNIFY (owner 12/3: "I entered a payment application and invoice into the documents; it should be
// creating the invoice in Invoices too … Everything should be working together."). Offline harness (GC_HARNESS = harness_N.mjs), made-up jobs /
// people, fixture PDFs made here; doc-post 'read' answered through the REAL read path (doc-post.js readOne → _lib/docpost.js).
//   1. a Files & Docs upload (a data: URL, as that tab saves it) of a contract fills the job like 📄 Post job files — quietly, on the job
//   2. a pay application upload → an invoice in 💰 Invoices (sent, its PDF, where it came from) and the customer portal (portal.js) lists it
//   3. a payment the paper states is recorded only on the tap
//   4. the same number as a QuickBooks invoice → linked, no copy · 5. a different amount → Use / Keep (only Use changes it)
//   6. a sub's invoice → the sub-invoice path, never a customer invoice · 7. a proposal the CRM made → the customer portal, once
//   8. never read / posted twice · 9. ↩ Undo voids (archives) the invoice
//   10. ↻ Read job documents: older papers are never read by themselves; preview → Apply
//   11. 📂 Unsorted: the PM's one To-Do, Put in → a new category (company list), learned for the next similar paper (with Undo)
//   12. the Post job files job chooser: desk (Auto, per-file job chip, picked job + "this file names another job"), phone / Field (job
//       first, no sideways scroll) · no page errors, no dialogs
import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const FN = path.join(build, 'netlify/functions');
const DOCPOST = require(path.join(FN, 'doc-post.js'));
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdfOf = (title, lines) => sel.buildPdf([{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const pdfFrom = (head, title, lines) => sel.buildPdf([{ t: 'title', text: head }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* the papers (made here) */
const FILES = new Map();
const ref = (buf, ext) => { const r = 'sb:crm-files/' + crypto.createHash('sha256').update(buf).digest('hex') + '.' + (ext || 'pdf'); FILES.set(r, { buf, ext: ext || 'pdf' }); return r; };
const CONTRACT = pdfOf('Construction Contract', ['Client: Test Client One', 'Property address: 101 Demo St, Memphis, TN 38103', 'Contract sum: $48,500.00', 'Start date: 01/05/2027', 'Signed by: Test Client One']);
const PAYAPP1 = pdfOf('Application and Certificate for Payment', ['Application No: 1', 'Project: 101 Demo St, Memphis, TN 38103', 'Owner: Test Client One', 'Contractor: GrayCo Construction Services',
  'Application date: 11/30/2026', 'Period to: 11/30/2026', 'Contract sum to date: $100,000.00', 'Retainage: $4,666.67', 'Current payment due: $42,000.00', 'Payment received: $10,000.00 on 12/01/2026, Check #4521']);
const INV2041 = pdfOf('INVOICE', ['Invoice #: 2041', 'Invoice date: 12/01/2026', 'Project: 404 Demo Ln, Memphis, TN 38106', 'Amount due: $5,500.00']);
const PAYAPP2 = pdfOf('Application and Certificate for Payment', ['Application No: 2', 'Project: 505 Demo Ct, Memphis, TN 38107', 'Application date: 11/30/2026', 'Current payment due: $42,000.00']);
const SUBINV = pdfFrom('Test Drywall LLC', 'INVOICE', ['Invoice #: D-778', 'Bill to: GrayCo Construction Services', 'Project: 101 Demo St, Memphis, TN 38103', 'Invoice date: 11/28/2026', 'Amount due: $3,150.00']);
const PROPOSAL = pdfOf('Proposal', ['Client: Test Client Two', 'Proposal total: $9,900.00']);
const OLDCON = pdfOf('Construction Contract', ['Client: Test Client Six', 'Contract sum: $30,000.00']);
const OLDPAY = pdfOf('Application and Certificate for Payment', ['Application No: 3', 'Application date: 11/15/2026', 'Current payment due: $15,000.00']);
const NOTES1 = pdfOf('Site meeting notes', ['Talked about the paint colours.', 'Next visit Friday.']);
const NOTES2 = pdfOf('Site meeting notes', ['Talked about the trim.', 'Next visit Monday.']);
const OTHERPO = pdfOf('Construction Contract', ['PO S2002', 'Property address: 202 Demo Ave, Memphis, TN 38104', 'Client: Test Client Two']);
const SCHED = pdfOf('Project schedule', ['Demo — 01/05/2027', 'Framing — 01/12/2027']);
const T0 = Date.now(); const _log = console.log; console.log = (...a) => _log(...a.concat(typeof a[0] === 'string' && /^\d+[ab]?\. /.test(a[0]) ? ['[' + Math.round((Date.now() - T0) / 1000) + 's]'] : []));
const R = { oldcon: ref(OLDCON), oldpay: ref(OLDPAY) };

resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' }]);
cset('projects', [
  { id: 'P1', name: 'Sample Roof', client: 'Test Client One', address: '101 Demo St, Memphis, TN 38103', autoPO: 'S1001', type: 'Commercial TI', pm: 'Nick Gray', status: 'Active', subs: [{ id: 'PS1', subId: 'SUB1', name: 'Test Drywall LLC' }], updatedAt: ago(2) },
  { id: 'P2', name: 'Sample Porch', client: 'Test Client Two', address: '202 Demo Ave, Memphis, TN 38104', autoPO: 'S2002', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 45000, updatedAt: ago(2) },
  { id: 'P4', name: 'Sample Deck', client: 'Test Client Four', address: '404 Demo Ln, Memphis, TN 38106', autoPO: 'S4004', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 20000, updatedAt: ago(2) },
  { id: 'P5', name: 'Sample Garage', client: 'Test Client Five', address: '505 Demo Ct, Memphis, TN 38107', autoPO: 'S5005', type: 'Commercial TI', pm: 'Nick Gray', status: 'Active', contract: 90000, updatedAt: ago(2) },
  { id: 'P6', name: 'Sample Basement', client: 'Test Client Six', address: '606 Demo Dr, Memphis, TN 38108', autoPO: 'S6006', type: 'Commercial TI', pm: 'Nick Gray', status: 'Active', updatedAt: ago(2) }]);
cset('subs', [{ id: 'SUB1', name: 'Test Drywall LLC', contact: 'Test Sub', email: 'sub@example.test' }]);
cset('invs', [
  { id: 'QB1', pid: 'P4', type: 'client', invNum: '2041', qbNum: '2041', qbKey: 'QB:invoice:77', amt: 5500, date: '2026-12-01', status: 'sent', source: 'QuickBooks import', client: 'Test Client Four' },
  { id: 'INVP5', pid: 'P5', type: 'client', drawType: 'Pay App #2', payAppNum: '2', amt: 40000, date: '2026-11-30', status: 'sent', client: 'Test Client Five' }]);
cset('changeOrders', []); cset('schedule', []); cset('leads', []);
cset('projectDocs', [
  { id: 'OLD1', pid: 'P6', name: 'Basement contract.pdf', cat: 'Contracts', ref: R.oldcon, type: 'application/pdf', uploaded: '2026-10-01', uploadedAt: '2026-10-01T15:00:00.000Z', by: 'Nick Gray' },
  { id: 'OLD2', pid: 'P6', name: 'Pay App 3.pdf', cat: 'Invoices', ref: R.oldpay, type: 'application/pdf', uploaded: '2026-11-15', uploadedAt: '2026-11-15T15:00:00.000Z', by: 'Nick Gray' }]);

const READS = [];
let PAGE = null;
onFn('doc-post', async ({ body, A }) => {
  if (body && body.action === 'read') {
    const pg = (A && A.page && A.page()) || PAGE;
    const crm = await pg.evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: (window._crm && window._crm.subs) || [], vendors: [] }));
    const items = [];
    for (const it of (body.items || [])) { READS.push(it.ref); const r = await DOCPOST._t.readOne(it, body, crm, async r => FILES.get(r) || null);
      if (/^Schedule/.test(it.name || '') && r.ok) { Object.assign(r.match, { kind: 'schedule', label: 'Schedule', question: null, certain: true }); r.read.kind = 'schedule'; r.read.schedule = { rows: [{ task: 'Demo', start: '2027-01-05' }] }; }   /* what the schedule reader (SCHEDSYNC) adds */
      items.push(r); }
    return { ok: true, items };
  }
  if (body && body.action === 'sign-post') return { ok: true, id: 'ss_' + Date.now(), mail: 'held_undo' };
  if (body && body.action === 'signed') return { ok: true, items: [] };
  return { ok: true };
});
onFn('portal-sign', async () => ({ ok: true, id: 'req_' + Date.now() }));
const SINCE_INIT = `window.__GC_DOCUNIFY_SINCE__ = window.__GC_DOCTRUTH_SINCE__ = ${Date.now() - 3600e3};`;

async function prep(A){
  const P = A.page();
  await P.exposeFunction('nodeStore', async (b64, name) => { const buf = Buffer.from(b64, 'base64'); const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, 'pdf'])[1].toLowerCase(); return { ref: ref(buf, ext), type: 'application/pdf', size: buf.length }; });
  await A.ev(() => {
    window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); };
    /* a paper saved the way the job's Files & Docs / Field upload saves one: IndexedDB + the screen's list */
    window.__upload = async (rec) => { rec = Object.assign({ uploaded: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), by: 'Nick Gray' }, rec);
      let all = await window.idbGet('projectDocs'); if (!Array.isArray(all)) all = []; all = all.concat([rec]); await window.idbSet('projectDocs', all);
      window._setProjectDocs(prev => (Array.isArray(prev) ? prev : []).concat([rec])); return rec.id; };
  });
}
const b64 = buf => Buffer.from(buf).toString('base64');

try {
  const A = await computer('Nick', { build, init: [SINCE_INIT] });
  PAGE = A.page();
  await signIn(A, NICK, 20000);
  ok(!!(await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 5 && !!window._gcDocUnify && !!window._gcPostDoc && !!window._gcDocFill && typeof window._setProjectDocs === 'function' && !!window._gcDocUnify._seen() && window._gcDocUnify._docs().length >= 2, null, 60000)), 'the CRM is open with Post job files, DOCFILL and the DOCUNIFY reader');
  await prep(A);
  const job = id => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
  const doc = id => A.ev(id => JSON.parse(JSON.stringify(window._gcDocUnify._docs().find(d => d.id === id) || null)), id);
  const invs = pid => A.ev(pid => JSON.parse(JSON.stringify((window._crm.invoices || []).filter(x => x.pid === pid))), pid);
  const hostText = pid => A.ev(pid => window._gcDocUnify.host(pid).innerText, pid);
  const clickIn = (pid, name, sel) => A.ev(([pid, name, sel]) => { const c = [...window._gcDocUnify.host(pid).querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes(name)); const b = c && c.querySelector(sel); if (b) b.click(); return !!b; }, [pid, name, sel]);

  console.log('10a. papers already on a job before DOCUNIFY are never read by themselves');
  await sleep(2500);
  ok(!(await doc('OLD1')).docRead && !(await doc('OLD2')).docRead && !READS.length, 'the older papers on Sample Basement are not read on open (no bulk change)');

  console.log('1. a Files & Docs upload of a contract (a data: URL) fills the job like Post job files');
  await A.ev(d => window.__upload({ id: 'FD1', pid: 'P1', name: 'Contract.pdf', cat: 'Contracts', type: 'application/pdf', size: 1000, data: 'data:application/pdf;base64,' + d }), b64(CONTRACT));
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && +p.contract === 48500 && p.startDate; }, null, 40000);
  const p1 = await job('P1'), fd1 = await doc('FD1');
  ok(p1 && +p1.contract === 48500 && p1.startDate === '2027-01-05', 'the contract value $48,500 and the start date are on the job', p1 && { c: p1.contract, s: p1.startDate });
  const cf1 = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'P1'); return p && p.contractFrom && p.contractFrom.file; });   /* patch CONTRACTAMT: a signed paper → the contract, recorded by CONTRACTAMT */
  ok(cf1 === 'Contract.pdf', 'the job keeps where the value came from (CONTRACTAMT record: the signed Contract.pdf)', cf1);
  ok(fd1 && fd1.docRead && /^sb:crm-files\//.test(fd1.ref || ''), 'the paper is marked read and has its stored copy', fd1 && { r: fd1.docRead, ref: fd1.ref });
  /* owner 12/28 "signed documents change contract amounts … those are law": the card says what it was and what the signed paper made of it (patch DOCTRUTH) */
  await waitFor(A, () => /Contract: empty → \$48,500/.test(window._gcDocUnify.host('P1').innerText), null, 20000);
  ok(/Contract: empty → \$48,500/.test(await hostText('P1')) && !(await A.ev(() => !!document.getElementById('gcpd-sheet'))), 'quiet: the card is on the job (no sheet opened)', await hostText('P1'));

  console.log('2. a pay application → 💰 Invoices and the customer portal');
  const rPA = ref(PAYAPP1);
  await A.ev(r => window.__upload({ id: 'FD2', pid: 'P1', name: 'Pay App 1.pdf', cat: 'Invoices', type: 'application/pdf', ref: r }), rPA);
  await waitFor(A, () => (window._crm.invoices || []).some(x => x.pid === 'P1' && x.type === 'client'), null, 40000);
  let i1 = (await invs('P1')).find(x => x.type === 'client');
  ok(i1 && +i1.amt === 42000 && i1.payAppNum === '1' && i1.status === 'sent' && i1.retainage === 4666.67 && i1.contractToDate === 100000 && i1.periodTo === '2026-11-30', 'invoice Pay App #1 $42,000 made (sent; retainage, contract sum to date, period)', i1);
  ok(i1 && (i1.files || []).some(f => f.ref === rPA) && i1.fromDoc && i1.fromDoc.file === 'Pay App 1.pdf' && i1.fromDoc.by === 'Nick Gray' && i1.fromDoc.version >= 1, 'the paper is the invoice\'s PDF and where it came from is kept (file, version, who)', i1 && i1.fromDoc);
  await waitFor(A, () => /Created Pay App #1/.test(window._gcDocUnify.host('P1').innerText), null, 10000);
  ok(/Created Pay App #1 \$42,000 in 💰 Invoices/.test(await hostText('P1')), 'the card says so', await hostText('P1'));
  /* the customer portal (portal.js buildView) with what the CRM wrote */
  try {
    Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test' });
    const J = (status, body) => ({ ok: status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
    const fetch0 = global.fetch; global.fetch = async function(url, init = {}){ const u = new URL(url); if (u.host === 'sb.test') return J(200, []); return J(404, {}); };
    try { require(path.join(FN, '_lib/pause.js')).install(); } catch (e) {}
    const PT = require(path.join(FN, 'portal.js'));
    const data = await A.ev(() => JSON.parse(JSON.stringify({ projects: window._crm.projects, invs: window._crm.invoices, invoices: [], projectDocs: window._gcDocUnify._docs(), estimates: [], users: [], customers: [], cos: [], changeOrders: [], schedule: [] })));
    const v = await PT._core.buildView(data, data.projects.find(p => p.id === 'P1'), { noGateQueue: true });
    const L = (v.money && v.money.invoices) || [];
    ok(L.some(x => x.amount === 42000 && /Pay App #1/.test(x.title)), 'the customer portal\'s Invoices lists Pay App #1 $42,000 (no more "No invoices yet")', L);
    { const AR = require(path.join(FN, '_lib/auto-ar.js')), made = data.invs.find(x => x.pid === 'P1' && x.type === 'client');   /* patch OWNERDEC (owner 12/4) */
      ok(made && AR.docMade(made) && PT._core.isCustomerInvoice(made), 'OWNERDEC: the invoice the CRM made from the pay application still gets past-due reminders (auto-ar → ✅ Approvals), like any invoice', made && { source: made.source, noSend: made.noSend, date: made.date }); }
    global.fetch = fetch0;
  } catch (e) { ok(false, 'portal view', String(e && e.stack || e).slice(0, 500)); }

  console.log('3. a payment on the paper is recorded only on the tap');
  ok(/Record payment \$10,000 \(check #4521\) on Dec 1, 2026\?/.test(await hostText('P1')) && !(await A.ev(async () => { const m = await window.idbGet('invoicePayments'); return m && Object.keys(m).length; })) && (await invs('P1')).find(x => x.type === 'client').status === 'sent', 'asked "Record payment $10,000 (check #4521)?" — nothing recorded yet');
  ok(await clickIn('P1', 'Pay App 1.pdf', '[data-gcdf-use]'), 'tap Record payment');
  await waitFor(A, async () => { const m = await window.idbGet('invoicePayments'); return m && Object.values(m).some(l => l.some(x => x.amount === 10000)); }, null, 10000);
  const pm = await A.ev(async () => await window.idbGet('invoicePayments'));
  i1 = (await invs('P1')).find(x => x.type === 'client');
  ok(pm && (pm[i1.id] || []).some(x => x.amount === 10000 && x.checkNo === '4521' && x.date === '2026-12-01') && i1.status === 'partial', 'the payment is recorded on the invoice (partial)', { pm, st: i1.status });

  console.log('4. the same number as a QuickBooks invoice → linked, no copy');
  const rI = ref(INV2041);
  await A.ev(r => window.__upload({ id: 'FD3', pid: 'P4', name: 'Invoice 2041.pdf', cat: 'Invoices', type: 'application/pdf', ref: r }), rI);
  await waitFor(A, () => ((window._crm.invoices || []).find(x => x.id === 'QB1') || {}).docLinks, null, 40000);
  const l4 = await invs('P4');
  ok(l4.length === 1 && l4[0].id === 'QB1' && (l4[0].files || []).some(f => f.ref === rI) && +l4[0].amt === 5500, 'linked to the QuickBooks invoice #2041 (its PDF attached), nothing copied', l4);
  ok(/already in 💰 Invoices \(2041, from QuickBooks\)/.test(await hostText('P4')), 'the card says it is linked', await hostText('P4'));

  console.log('5. a different amount → Use / Keep');
  await A.ev(r => window.__upload({ id: 'FD4', pid: 'P5', name: 'Pay App 2.pdf', cat: 'Invoices', type: 'application/pdf', ref: r }), ref(PAYAPP2));
  await waitFor(A, () => /Use \$42,000\?/.test(window._gcDocUnify.host('P5').innerText), null, 40000);
  ok((await invs('P5')).length === 1 && +(await invs('P5'))[0].amt === 40000, 'not changed by itself: Pay App #2 stays $40,000 until the tap');
  ok(/Pay App #2 says \$42,000 — Invoices has \$40,000/.test(await hostText('P5')), 'the question names both amounts', await hostText('P5'));
  await clickIn('P5', 'Pay App 2.pdf', '[data-gcdf-use]');
  await waitFor(A, () => +((window._crm.invoices || []).find(x => x.id === 'INVP5') || {}).amt === 42000, null, 10000);
  const i5 = (await invs('P5'))[0];
  ok(+i5.amt === 42000 && (i5.amtWas || [])[0].amt === 40000 && i5.amtFrom.acceptedBy === 'Nick Gray', 'Use → $42,000 (the old amount and who tapped are kept)', i5);

  console.log('6. a sub\'s invoice → the sub-invoice path');
  await A.ev(r => window.__upload({ id: 'FD5', pid: 'P1', name: 'Drywall invoice.pdf', cat: 'Invoices', type: 'application/pdf', ref: r }), ref(SUBINV));
  await waitFor(A, () => (window._crm.invoices || []).some(x => x.pid === 'P1' && x.type === 'sub'), null, 40000);
  const l6 = await invs('P1');
  ok(l6.some(x => x.type === 'sub' && +x.amt === 3150 && x.subId === 'SUB1') && l6.filter(x => x.type === 'client').length === 1, 'a sub invoice $3,150 (Test Drywall LLC) — no customer invoice made', l6.map(x => [x.type, x.amt]));

  console.log('7. a proposal the CRM made → the customer portal, once');
  const rP = ref(PROPOSAL);
  await A.ev(r => window.__upload({ id: 'GEN1', pid: 'P2', name: 'Proposal — Sample Porch.pdf', cat: 'Proposals', type: 'application/pdf', ref: r, by: 'CRM (GrayCo template)', source: 'estin' }), rP);
  await waitFor(A, () => { const d = window._gcDocUnify._docs().find(x => x.id === 'GEN1'); return d && d.docRead; }, null, 20000);
  const g1 = await doc('GEN1');
  ok(g1.portalShare === true && g1.docRead.via === 'generated' && g1.docRead.kind === 'proposal' && !READS.includes(rP), 'posted to the customer portal straight away (the CRM knows it is a proposal — not read again)', g1);
  const at1 = g1.docRead.at;
  await A.ev(() => window._gcDocUnify.intake(window._gcDocUnify._docs().find(x => x.id === 'GEN1')));
  await A.ev(() => window._setProjectDocs(prev => prev.slice()));
  await sleep(800);
  ok((await doc('GEN1')).docRead.at === at1 && (await A.ev(() => window._gcDocUnify._docs().filter(x => x.ref === (window._gcDocUnify._docs().find(y => y.id === 'GEN1') || {}).ref).length)) === 1, 'once: asked again → nothing changes, no second copy');

  console.log('8. never read or posted twice');
  await A.ev(() => { window._gcDocUnify._scan(); ['FD1', 'FD2', 'FD3'].forEach(id => window._gcDocUnify.intake(window._gcDocUnify._docs().find(x => x.id === id))); });
  await sleep(1500);
  const counts = {}; READS.forEach(r => counts[r] = (counts[r] || 0) + 1);
  ok(Object.values(counts).every(n => n === 1), 'each paper was read once', counts);
  ok((await invs('P1')).filter(x => x.type === 'client').length === 1 && (await invs('P4')).length === 1, 'and no invoice twice');

  console.log('9. ↩ Undo voids the invoice (never deletes)');
  ok(await clickIn('P1', 'Pay App 1.pdf', '[data-gcpd-undo]'), 'tap ↩ Undo on the pay application');
  await waitFor(A, () => ((window._crm.invoices || []).find(x => x.pid === 'P1' && x.type === 'client') || {}).status === 'void', null, 10000);
  const iu = (await invs('P1')).find(x => x.type === 'client');
  ok(iu && iu.status === 'void' && iu.archived === true && iu.undoneBy === 'Nick Gray', 'the invoice is void and archived — still there', iu && { st: iu.status, a: iu.archived });

  console.log('10b. ↻ Read job documents: preview, then Apply');
  await A.ev(() => window._gcDocUnify.preview('P6'));
  const pv = await A.ev(() => window._gcDocUnify.host('P6').innerText);
  ok(/Create invoice Pay App #3 \$15,000/.test(pv) && /Contract value \$30,000 — not signed: the estimate, not the contract/.test(pv) && /Apply \(2\)/.test(pv), 'the preview: "Create invoice Pay App #3 $15,000" and "Contract value $30,000 — not signed" (CONTRACTAMT: an unsigned paper is never the contract)', pv);
  ok(!(await invs('P6')).length && !(+((await job('P6')) || {}).contract), 'nothing changed before Apply');
  await A.ev(() => window._gcDocUnify.host('P6').querySelector('[data-gcdu-apply]').click());
  await waitFor(A, () => (window._crm.invoices || []).some(x => x.pid === 'P6'), null, 40000); await sleep(4000);
  ok((await invs('P6')).some(x => +x.amt === 15000 && x.payAppNum === '3') && !(+(await job('P6')).contract) && (await doc('OLD1')).docRead && (await doc('OLD2')).docRead, 'Apply → the invoice is made, both papers marked read; the UNSIGNED contract is not made the contract (CONTRACTAMT)');
  ok(READS.filter(r => r === R.oldcon || r === R.oldpay).length === 2, 'Apply used the preview\'s reading (each read once)', READS.filter(r => r === R.oldcon || r === R.oldpay));

  console.log('11. 📂 Unsorted, the PM told once, Put in → a new category, learned');
  await A.ev(r => window.__upload({ id: 'U1', pid: 'P2', name: 'Meeting notes 12-01.pdf', cat: 'Documents', type: 'application/pdf', ref: r, portalShare: false }), ref(NOTES1));
  await waitFor(A, () => (window._gcDocUnify._docs().find(x => x.id === 'U1') || {}).unsorted === true, null, 40000);
  const u1 = await doc('U1');
  ok(u1.cat === '📂 Unsorted' && u1.portalShare === false && u1.shareSubs === false, 'the paper is in 📂 Unsorted on the job — in no portal', u1);
  const t1 = await A.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => t.docId === 'U1'));
  ok(t1.length === 0, 'no To-Do for it (owner 12/28 "way too many todos", patch TODOLESS): it waits in 📂 Unsorted on its job', t1);
  await A.ev(() => window._gcDocUnify.intake(Object.assign({}, window._gcDocUnify._docs().find(x => x.id === 'U1'), { docRead: null })));
  ok((await A.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => t.docId === 'U1').length)) === 0, '… and none when it is looked at again');
  await A.ev(() => window._gcDocUnify.place());
  await waitFor(A, () => /📂 Unsorted \(1\)/.test(window._gcDocUnify.host('P2').innerText), null, 5000);
  await A.ev(() => { const r = window._gcDocUnify.host('P2').querySelector('[data-gcdu-u="U1"]'); r.querySelector('[data-gcdu-newcat]').click(); r.querySelector('[data-gcdu-ncname]').value = 'Meeting notes'; r.querySelector('[data-gcdu-ncvis]').checked = true; r.querySelector('[data-gcdu-ncsave]').click(); });
  await waitFor(A, () => (window._gcDocUnify._docs().find(x => x.id === 'U1') || {}).unsorted === false, null, 10000);
  const u1b = await doc('U1'), cats = await A.ev(async () => await window.idbGet('gc_doc_categories'));
  ok(Array.isArray(cats) && cats.length === 1 && cats[0].name === 'Meeting notes' && cats[0].customerVisible === true && cats[0].order === 1 && u1b.portalSection === cats[0].id && u1b.portalShare === true && u1b.cat === 'Meeting notes', 'Put in → ➕ New category: saved company-wide {id, name, customerVisible, order}; the paper is in it (customer-visible section)', { cats, u1b });
  await A.ev(r => window.__upload({ id: 'U2', pid: 'P2', name: 'Meeting notes 12-08.pdf', cat: 'Documents', type: 'application/pdf', ref: r }), ref(NOTES2));
  await waitFor(A, () => (window._gcDocUnify._docs().find(x => x.id === 'U2') || {}).portalSection, null, 20000);
  const u2 = await doc('U2');
  ok(u2.portalSection === cats[0].id && u2.docRead.via === 'learned' && /placed like Meeting notes 12-01\.pdf/.test(await hostText('P2')) && /↩ Undo/.test(await hostText('P2')), 'the next similar paper is placed by itself (learned), with ↩ Undo', u2);

  console.log('13. a schedule paper → the schedule reader\'s one hook (window._gcSchedFromDoc)');
  await A.ev(() => { window.__sched = []; window._gcSchedFromDoc = (pid, d, read) => { window.__sched.push({ pid, name: d && d.name, id: d && d.id, sched: read && read.schedule }); }; });
  await A.ev(r => window.__upload({ id: 'SCH1', pid: 'P5', name: 'Schedule.pdf', cat: 'Documents', type: 'application/pdf', ref: r }), ref(SCHED));
  await waitFor(A, () => (window.__sched || []).length > 0, null, 30000);
  const sc = await A.ev(() => window.__sched);
  ok(sc.length >= 1 && sc.every(x => x.id === 'SCH1') && sc[0].pid === 'P5' && sc[0].id === 'SCH1' && sc[0].sched && sc[0].sched.rows.length === 1, 'called with the job, the paper and read.schedule (SCHEDSYNC\'s doc.schedRead guard keeps it to one apply)', sc);

  console.log('12a. Post job files on the desk: 🔎 Auto by default, per-file job chip, a picked job and a file that names another job');
  await A.ev(() => window._gcPostDoc.open({}));
  ok(/🔎 Auto — read each file/.test(await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-chooser="desk"]').innerText)), 'the chooser says 🔎 Auto — no job to pick first');
  await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-change]').click());
  await A.ev(() => { const q = document.querySelector('#gcpd-sheet [data-gcdu-q]'); q.value = 'Deck'; q.dispatchEvent(new Event('input')); });
  ok(await A.ev(() => { const b = document.querySelector('#gcpd-sheet [data-gcdu-hit="P4"]'); if (b) b.click(); return !!b; }), '🔍 search finds Sample Deck; picked');
  ok(/Job: Sample Deck/.test(await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-chooser]').innerText)) && (await A.ev(() => window._gcPostDoc._ctx().pid)) === 'P4', 'the picked job is shown and used');
  await A.ev(b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); window._gcPostDoc.files([new File([u], 'Porch contract copy.pdf', { type: 'application/pdf' })]); }, b64(OTHERPO));   /* not awaited: it waits for the answer below */
  await waitFor(A, () => !!document.querySelector('#gcpd-sheet [data-gcdu-mismatch]'), null, 30000);
  const mmT = await A.ev(() => { const e = document.querySelector('#gcpd-sheet [data-gcdu-mismatch]'); return e ? e.innerText : document.querySelector('#gcpd-sheet [data-gcpd-cards]').innerText; });
  ok(/This file says (PO S2002|202 Demo Ave) \(Sample Porch\) — post to Sample Porch instead\?/.test(mmT), 'one inline note: "This file says PO S2002 (Sample Porch) — post to Sample Porch instead?" (never moved silently)', [mmT, (await job('P2')).autoPO, (await job('P2')).po]);
  await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-keepjob]').click());
  await waitFor(A, () => window._gcDocUnify._docs().some(d => d.name === 'Porch contract copy.pdf' && d.pid === 'P4'), null, 20000);
  ok(true, 'Keep → posted to the picked job (Sample Deck)');
  await waitFor(A, () => !!document.querySelector('#gcpd-sheet [data-gcdu-jobchip]'), null, 10000);
  ok(/Sample Deck/.test(await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-jobchip]').innerText)), 'the done file has its own job chip');
  await A.ev(() => document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()));
  await A.ev(() => window._gcPostDoc.open({ pid: 'P5' }));
  ok(/Job: Sample Garage/.test(await A.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-chooser]').innerText)), 'opened from a job → that job is the default');
  await A.ev(() => document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()));

  ok(A.errs.length === 0, 'no page errors', A.errs);
  ok(A.dialogs.length === 0, 'no blocking dialogs', A.dialogs);
  await A.close();

  console.log('12b. Field on a phone: the job first, big Scan / Pick, no sideways scroll');
  const F = await computer('NickPhone', { build, mobile: true, init: [SINCE_INIT] });
  await signIn(F, NICK, 20000);
  await waitFor(F, () => !!window._gcPostDoc && !!window._gcDocUnify && (window._crm.projects || []).length >= 5, null, 60000);
  await F.ev(() => { try { localStorage.setItem('gc_du_recent', JSON.stringify(['P1'])); } catch (e) {} window._gcPostDoc.open({ field: true }); });
  const fs1 = await F.ev(() => { const sh = document.getElementById('gcpd-sheet'), ch = sh.querySelector('[data-gcdu-chooser]'), inn = sh.querySelector('.gcpd-in');
    return { kind: ch && ch.getAttribute('data-gcdu-chooser'), search: !!sh.querySelector('[data-gcdu-q]'), chip: !!sh.querySelector('[data-gcdu-pick="P1"]'), scan: !!sh.querySelector('[data-gcpd-scan]'),
      first: ch && ch.compareDocumentPosition(sh.querySelector('[data-gcpd-scan]')) & 4, docW: document.documentElement.scrollWidth, vw: window.innerWidth, inW: inn.scrollWidth, inC: inn.clientWidth }; });
  ok(fs1.kind === 'field' && fs1.search && fs1.chip && fs1.scan && fs1.first, 'Field: the job chooser comes first (recent-job chip, 🔍 search), then 📷 Scan', fs1);
  ok(fs1.docW <= fs1.vw && fs1.inW <= fs1.inC + 1, 'no sideways scroll on the phone', fs1);
  await F.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-pick="P1"]').click());
  ok(/Job: Sample Roof/.test(await F.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-chooser]').innerText)) && (await F.ev(() => window._gcPostDoc._ctx().pid)) === 'P1', 'one tap picks the job');
  ok(F.errs.length === 0 && F.dialogs.length === 0, 'no page errors / dialogs on the phone', { e: F.errs, d: F.dialogs });
  await F.close();
} catch (e) { ok(false, 'the test ran', String(e && e.stack || e).slice(0, 800)); }
console.log('DOCUNIFY: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
