/* test_PAYAPPOURS_fn.mjs — patch PAYAPPOURS (owner's picture 12/29: "<Job>_Pay_App_01_EXECUTED_by_KLM.pdf", his own pay app to the general contractor who is
   his customer, was booked as a sub invoice with no sub on it). The real doc-post.js readOne → _lib/docpost.js; made-up jobs, people and amounts.
   Run: node tools/tests/test_PAYAPPOURS_fn.mjs */
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), FN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../netlify/functions');
const DP = require(FN + '/doc-post.js'), AI = require(FN + '/_lib/ai.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + '  ' + JSON.stringify(i).slice(0, 700)); } };
const data = { projects: [
  { id: 'J1', name: 'Demo School - Maple - KLM', client: 'KLM', address: '100 Demo Ave, Memphis, TN 38103', autoPO: 'H101', subs: [{ subId: 'S1', name: 'Riverbend Drywall LLC' }] },
  { id: 'J2', name: 'Demo School - Cedar - KLM', client: 'Kestrel Lane Management Group', address: '200 Demo Ave, Memphis, TN 38103', autoPO: 'H102', subs: [{ subId: 'S1', name: 'Riverbend Drywall LLC' }] },
  { id: 'J3', name: 'Porch', client: 'Pat Sample', address: '300 Demo Ave, Memphis, TN 38103', autoPO: 'H103' }],
  subs: [{ id: 'S1', name: 'Riverbend Drywall LLC' }, { id: 'S2', name: 'KLM' }], vendors: [{ id: 'V1', name: 'Demo Lumber Supply' }] };
let OCR = null, asks = 0; AI.ready = () => true; AI.ask = async () => { asks++; return OCR == null ? { ok: false } : { ok: true, out: { text: OCR, signature: 'yes' } }; };
const read = async (name, text, pid, b) => { OCR = text; const r = await DP._t.readOne({ ref: 'x', name, mime: 'application/pdf' }, Object.assign({ pid: pid || 'J1' }, b || {}), data, async () => ({ buf: Buffer.from('%PDF-1.4 picture only'), ext: 'pdf' })); return Object.assign(r, { inv: r.read && r.read.fill && r.read.fill.inv || {} }); };
const say = r => ({ aud: r.match.audience, sub: r.match.sub, q: r.match.question, inv: r.inv });
const N1 = 'Maple_Pay_App_01_EXECUTED_by_KLM.pdf', N2 = 'Cedar_Pay_App_01_EXECUTED_by_KLM.pdf';
const G702 = (no, due, o) => { o = o || {}; return ['APPLICATION AND CERTIFICATE FOR PAYMENT', (o.to || 'TO CONTRACTOR: KLM') + '   ' + (o.project || 'PROJECT: Demo School - Maple') + '   APPLICATION NO: ' + no, (o.from || 'FROM SUBCONTRACTOR: GrayCo Construction Services') + '   PERIOD TO: 12/19/2026', '1. ORIGINAL CONTRACT SUM $100,000.00', '2. Net change by Change Orders $5,000.00', '3. CONTRACT SUM TO DATE $105,000.00', '4. TOTAL COMPLETED & STORED TO DATE $30,000.00', 'Total Retainage $3,000.00', '7. LESS PREVIOUS CERTIFICATES FOR PAYMENT $9,000.00', '8. CURRENT PAYMENT DUE $' + due, 'Drywall by Riverbend Drywall LLC   $4,000.00', 'By: J. Demo   Date: 12/20/2026'].concat(o.more || []).join('\n'); };

console.log('1. his two papers');
for (const [n, pid] of [[N1, 'J1'], [N2, 'J2']]) { const r = await read(n, G702(1, '18,000.00'), pid); ok(r.match.audience === 'customer' && r.match.certain && r.inv.payApp === '1' && r.inv.amountDue === 18000 && r.inv.issued && r.inv.executed && r.inv.retainage === 3000 && r.inv.contractToDate === 105000, n + ': ours, pay app 1, issued, 18,000 due, retainage kept', say(r));
  const z = await read(n, null, pid); ok(z.match.audience === 'customer' && !z.inv.amountDue && !z.match.sub.id, '... the scan cannot be read: still ours by its name, no amount guessed, no sub', say(z)); }
const two = await read('Maple_Pay_App_02.pdf', G702(2, '12,500.00')); ok(two.match.audience === 'customer' && two.inv.payApp === '2' && two.inv.amountDue === 12500, 'number 2 of the same job: its own number and amount', say(two));

console.log('2. the other ways such a form is written');
for (const [t, x] of [['to the owner, from the contractor', { to: 'TO OWNER: KLM', from: 'FROM CONTRACTOR: GrayCo Construction Services' }], ['the other company of ours', { from: 'FROM SUBCONTRACTOR: GrayCo Environmental' }], ['spelled Gray Co', { from: 'FROM (SUBCONTRACTOR): Gray Co Mitigation' }], ['both on one line', { to: 'TO CONTRACTOR: KLM   FROM SUBCONTRACTOR: GrayCo Construction Services', from: '' }], ['the names under the labels', { to: 'TO CONTRACTOR:\nKLM\n', from: 'FROM SUBCONTRACTOR:\nGrayCo Construction Services\n', project: '' }], ['columns mixed on the line under them', { to: 'TO CONTRACTOR:   FROM SUBCONTRACTOR:   VIA ARCHITECT:\nKLM   GrayCo Construction Services   Demo Arch\n', from: '', project: '' }]]) { const r = await read('Pay App 1.pdf', G702(1, '18,000.00', x)); ok(r.match.audience === 'customer' && !r.match.question && r.inv.amountDue === 18000, t, say(r)); }
const iv = await read('Invoice 1055.pdf', 'GrayCo Construction Services\nINVOICE\nInvoice #: 1055\nInvoice date: 12/01/2026\nBill to: KLM\nAmount due: $5,500.00'); ok(iv.match.audience === 'customer' && iv.inv.num === '1055', 'our invoice to the customer', say(iv));

console.log('3. a sub that bills us');
const s1 = await read('Riverbend Pay App 1.pdf', G702(1, '4,000.00', { to: 'TO CONTRACTOR: GrayCo Construction Services', from: 'FROM SUBCONTRACTOR: Riverbend Drywall LLC' })); ok(s1.match.audience === 'office' && s1.match.sub.id === 'S1' && s1.match.certain && !s1.match.dest.sub, 'its own pay app to us is still a sub bill of that sub', say(s1));
const s2 = await read('Invoice D-778.pdf', 'Riverbend Drywall LLC\nINVOICE\nInvoice #: D-778\nBill to: GrayCo Construction Services\nAmount due: $3,150.00'); ok(s2.match.audience === 'office' && s2.match.sub.id === 'S1' && s2.match.certain, 'its invoice too', say(s2));
const s3 = await read('Pay App 1.pdf', G702(1, '4,000.00', { to: 'CONTRACTOR: GrayCo Construction Services', from: 'SUBCONTRACTOR: Riverbend Drywall LLC' })); ok(s3.match.audience === 'office' && s3.match.sub.id === 'S1', '"Contractor: GrayCo, Subcontractor: ..." is the sub\'s', say(s3));
const v1 = await read('INV 88.pdf', 'Demo Lumber Supply\nINVOICE\nInvoice #: 88\nSold to: GrayCo Construction Services\nTotal: $812.40', 'J3'); ok(v1.match.audience === 'office' && v1.match.sub.id === 'V1', 'a supplier we know', say(v1));

console.log('4. not known whose: one question, nobody is guessed');
for (const [t, n, x] of [['a scan nobody can read', 'Scan 12-19.pdf Pay App.pdf', null], ['somebody who is not in Subs bills us', 'Invoice 9.pdf', 'Unknown Tile\nINVOICE\nInvoice #: 19\nBill to: GrayCo Construction Services\nAmount due: $700.00'], ['no names at all', 'Invoice.pdf', 'INVOICE\nInvoice #: 19\nAmount due: $700.00']]) { const r = await read(n, x, 'J3'); ok(!r.match.certain && r.match.question && r.match.question.kind === 'audience' && r.match.audience !== 'customer' && !r.match.sub.id, t, say(r)); }
const a1 = await read('Invoice.pdf', 'INVOICE\nInvoice #: 19\nInvoice date: 12/01/2026\nAmount due: $700.00', 'J3', { audience: 'customer' }), a2 = await read('Invoice.pdf', 'INVOICE\nInvoice #: 19\nAmount due: $700.00', 'J3', { audience: 'sub' }), a3 = await read('Invoice.pdf', 'INVOICE\nInvoice #: 19\nAmount due: $700.00', 'J3', { audience: 'sub', subId: 'S1' });
ok(a1.match.certain && a1.match.audience === 'customer' && a1.inv.issued, 'answered "Ours": our invoice', say(a1)); ok(a2.match.question && a2.match.question.kind === 'sub', 'answered "A sub\'s": which sub', say(a2)); ok(a3.match.certain && a3.match.sub.id === 'S1' && !a3.match.dest.sub, '... that sub\'s bill, in nobody\'s portal', say(a3));
console.log('PAYAPPOURS_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
