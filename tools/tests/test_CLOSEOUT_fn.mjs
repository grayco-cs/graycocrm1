// test_CLOSEOUT_fn.mjs — node only, made-up data. patch CLOSEOUT / WARRANTY / THEIRPO server + reader pieces:
//   1. send-email "jobshare": a sub's lien waiver goes to the job's GC contact ONLY in a closeout package (closeout: true) that a
//      person ticked; a homeowner never gets it; a W-9 / sub invoice never goes to anyone on the customer side.
//   2. the contract reader's warranty term (window._gcWarranty.fromText): stated → months + quote; silent / manufacturer-only /
//      two lengths → nothing (never a guess); applyRead keeps a person's own entry.
//   3. portal.js: the portal's warranty follows the job's contract term / the 5-year rule; the invoice e-mail names their PO.
// Usage: node tools/tests/test_CLOSEOUT_fn.mjs [repo dir]
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const root = path.resolve(process.argv[2] || '.');
const require = createRequire(path.join(root, 'package.json'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test';
const PDF = 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK';

console.log('1. jobshare: sub lien waivers to the GC side');
const SE = require(path.join(root, 'netlify/functions/send-email.js'));
const data = {
  projects: [
    { id: 'G1', name: 'Sample GC Job', client: 'Sample GC LLC', clientEmail: 'gcbilling@example.com', gcJob: true, gcContacts: [{ name: 'GC PM', email: 'gcpm@example.com' }] },
    { id: 'R1', name: 'Sample Home', client: 'Sample Homeowner', clientEmail: 'home@example.com', type: 'Residential Reno' }],
  projectDocs: [
    { id: 'W1', pid: 'G1', name: 'Sub lien waiver - final - Sample Drywall Sub.pdf', data: PDF },
    { id: 'W9', pid: 'G1', name: 'W-9 Sample Drywall Sub.pdf', data: PDF },
    { id: 'SI', pid: 'G1', name: 'Sub invoice - Sample Drywall Sub.pdf', data: PDF },
    { id: 'W2', pid: 'R1', name: 'Sub lien waiver - final - Sample Tile Sub.pdf', data: PDF },
    { id: 'OM', pid: 'G1', name: 'O&M manual.pdf', data: PDF }],
  customers: [], subs: [], vendors: [], invoices: [], invs: [], estimates: [], changeOrders: [], gc_photos: [], expenses: [], gc_sub_docs: {}, schedule: [] };
const sent = [];
const deps = { core: { kvRead: async () => data, kvListUpdate: async () => ({ ok: true }) }, sendPersonal: async (o) => { sent.push(o); return { statusCode: 200, body: JSON.stringify({ ok: true, entry: { id: 'e1' } }) }; } };
const who = { ok: true, email: 'staff@example.com', name: 'Staff' };
const go = (b) => SE._jobshare.sendJobShare(Object.assign({ mode: 'jobshare', subject: 'Closeout', message: 'Hi' }, b), who, 'k', {}, deps).then(r => ({ code: r.statusCode, j: JSON.parse(r.body || '{}') }));
const it = id => ({ k: 'doc', id, name: id });
let r = await go({ pid: 'G1', to: 'gcpm@example.com', audience: 'customer', closeout: true, items: [it('W1'), it('OM')] });
ok(r.code === 200 && sent.length === 1 && sent[0].attachments.length === 2, 'GC contact + closeout package + ticked sub lien waiver → sent', r);
r = await go({ pid: 'G1', to: 'gcbilling@example.com', audience: 'customer', closeout: true, items: [it('W1')] });
ok(r.code === 200, 'the GC job\'s own customer contact (the GC / owner) may get it too', r);
r = await go({ pid: 'G1', to: 'gcpm@example.com', audience: 'customer', items: [it('W1')] });
ok(r.code === 403, 'without the closeout flag (📄 Documents → ✉️ E-mail) it stays blocked — not a general unblock', r.j.error);
r = await go({ pid: 'G1', to: 'someone@example.com', audience: 'customer', closeout: true, items: [it('W1')] });
ok(r.code === 403, 'a typed address that is not the job\'s GC side: blocked', r.j.error);
r = await go({ pid: 'R1', to: 'home@example.com', audience: 'customer', closeout: true, items: [it('W2')] });
ok(r.code === 403 && /sub-cost/.test(r.j.error), 'a homeowner never gets a sub lien waiver', r.j.error);
r = await go({ pid: 'G1', to: 'gcpm@example.com', audience: 'customer', closeout: true, items: [it('W9')] });
ok(r.code === 403 && /W-9/.test(r.j.error), 'a W-9 is blocked even to the GC in a closeout package', r.j.error);
r = await go({ pid: 'G1', to: 'gcpm@example.com', audience: 'customer', closeout: true, items: [it('SI')] });
ok(r.code === 403, 'a sub invoice is blocked even to the GC in a closeout package', r.j.error);
r = await go({ pid: 'G1', to: 'gcpm@example.com', audience: 'customer', closeout: true, items: [it('W1'), it('W9')] });
ok(r.code === 403 && sent.length === 2, 'a package with a W-9 in it is not sent at all');

console.log('2. the contract reader: the warranty term');
const W = { document: { getElementById: () => null, createElement: () => ({}) }, localStorage: { getItem: () => null }, console, setTimeout: () => 0 };
W.window = W; W._crm = { projects: [{ id: 'P1', name: 'x' }, { id: 'P2', name: 'y', warrantyTerm: { months: 36, note: 'typed', src: 'staff' } }] };
const patched = []; W._gcxPatchJob = async (pid, patch) => { patched.push([pid, patch]); const p = W._crm.projects.find(x => x.id === pid); Object.assign(p, patch); return true; };
vm.runInNewContext(fs.readFileSync(path.join(root, 'tools/warranty.js'), 'utf8'), W);
const F = W._gcWarranty.fromText;
const cases = [
  ['Subcontractor warrants its Work for a period of two (2) years from substantial completion of the Project.', 24, /substantial completion/],
  ['13.2 Correction Period. Contractor shall correct defective Work for 1 year from final acceptance by Owner.', 12, /final acceptance/],
  ['WARRANTY. The warranty period shall be eighteen (18) months after Substantial Completion.', 18, /Substantial Completion/],
  ['GrayCo warrants its workmanship for five (5) years from the date of completion of the roof installation.', 60, /completion/]];
for (const [t, mo, fr] of cases) { const x = F('Payment is due within 30 days of invoice. ' + t + ' Retainage of 10% will be held.'); ok(x && x.months === mo && fr.test(x.from) && x.quote.length > 20 && t.includes(x.quote.slice(0, 25)), 'reads "' + t.slice(0, 60) + '…" → ' + mo + ' months', x); }
for (const t of ['Payment is due within 30 days. Late charges of 1.5% per month apply.', 'All manufacturer warranties shall be delivered to Owner. Shingles carry a 30 year manufacturer warranty.',
  'One (1) year warranty on workmanship from Substantial Completion (roofing work: five (5) years).', 'This Agreement may be terminated on 10 days notice.', ''])
  ok(F(t) === null, 'nothing invented: "' + (t.slice(0, 55) || '(empty)') + '"', F(t));
const v = await W._gcWarranty.applyRead('P1', 'The Contractor warrants the Work for two (2) years from substantial completion.', 'Signed contract.pdf');
ok(v && v.months === 24 && v.src === 'contract-reader' && /substantial completion — Signed contract\.pdf/.test(v.note) && patched.length === 1, 'a read contract → job.warrantyTerm (from contract — …)', v);
ok(/from contract — substantial completion — Signed contract\.pdf/.test(W._gcWarranty.term(W._crm.projects[0]).note) && W._gcWarranty.term(W._crm.projects[0]).months === 24, 'the preview says "from contract — …"');
const v2 = await W._gcWarranty.applyRead('P2', 'The Contractor warrants the Work for two (2) years.', 'Other.pdf');
ok(v2 === null && W._crm.projects[1].warrantyTerm.months === 36, 'a person\'s own entry is never overwritten');
ok((await W._gcWarranty.applyRead('P1', 'No warranty words here.', 'x.pdf')) === null && W._crm.projects[0].warrantyTerm.months === 24, 'a contract with no term changes nothing');

console.log('3. portal.js');
const PT = require(path.join(root, 'netlify/functions/portal.js'))._warrantyTest;
const wo = (p) => PT.warrantyOf(Object.assign({ completionDate: '2026-01-10' }, p), 9);
ok(wo({ type: 'Roofing' }).months === 60 && wo({ type: 'Insurance claim', isInsurance: true }).months === 60, 'roofing / insurance restoration on our contract: 5 years');
ok(wo({ type: 'Residential Reno' }).months === 12 && wo({ type: 'Mitigation', companyId: 'mitigation' }).months === 12 && wo({ type: 'Roofing', gcJob: true }).months === 12, 'other work, mitigation, a GC subcontract: 1 year');
ok(wo({ type: 'Commercial', warrantyTerm: { months: 24 } }).months === 24 && wo({ type: 'Commercial', warrantyTerm: { months: 24 } }).end === '2028-01-10', 'the contract\'s term on the job wins (2 years)');
const doc = { job: 'Sample', greet: 'Sam', number: 'INV-1', total: 100, balance: 100, po: 'H393', theirPo: '4500-778', theirJob: 'GC-22-118', pm: 'PM' };
ok(/Our PO: H393 · Your PO: 4500-778 · Your job #: GC-22-118/.test(PT.invoiceMailHtml(doc, '')), 'the invoice e-mail names their PO');
ok(!/Your PO/.test(PT.invoiceMailHtml(Object.assign({}, doc, { theirPo: '', theirJob: '' }), '')), 'no their PO → no line');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
