// test_PAPERWORDS_fn.mjs <build-dir> — a superintendent opens a job's messages and papers: a proposal, invoice, estimate or signed contract is
// left out also when the job, street or customer name has "sub", "plan" or "spec" in it; plans, permits, sub bids, sub contracts and lien
// waivers stay. Server rule (nomoney.js) and page rule (docPriced of the PMPOSTALL block). Made-up names only.
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const B = path.resolve(process.argv[2] || '.'), NM = createRequire(import.meta.url)(path.join(B, 'netlify/functions/_lib/nomoney.js'));
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const HIDE = ['Proposal - Demo Clinic.pdf', 'Proposal - Sub floor repair.pdf', 'Invoice 1001 - Planters Row.pdf', 'Signed contract - Specialty Foods.pdf', 'Estimate - Plantation Dr.pdf', 'Change Order CO-1 Permitter Hall.pdf', 'Payment receipt photo.jpg', 'Signed_contract_Planters_Row.pdf'];
const SHOW = ['Floor plan A1.pdf', 'Sub contract - Ace Drywall.pdf', 'Subcontract - Ace Drywall signed.pdf', 'Sub bid Ace Drywall', 'Building permit.pdf', 'Lien waiver - final payment.pdf', 'Contract drawings set 2.pdf', 'Contractor license.pdf', 'Kitchen photo.jpg', 'Sub quote - Ace.pdf'];
const left = (n, job) => NM.thread({ ok: true, messages: [{ text: 'see attached', files: [{ name: n, ref: 'x', type: 'application/pdf' }] }] }, job).messages[0].files.length;
ok('server: every priced paper is left out of the thread', !HIDE.some(n => left(n)), HIDE.filter(n => left(n))); ok('server: plans, permits, photos, sub papers and lien waivers stay', SHOW.every(n => left(n)), SHOW.filter(n => !left(n)));
const job = { id: 'j', name: 'Estimate Hall', client: 'Contract Packers', address: '12 Proposal Dr, Sample TN' };
ok('server: the job\'s own name, customer and street do not make a photo or a schedule priced', left('Schedule - Estimate Hall.pdf', job) && left('Contract Packers - site visit.pdf', job) && left('12 Proposal Dr front.pdf', job)); ok('… and a proposal for it is still left out', !left('Proposal - Estimate Hall.pdf', job));
ok('server: the document\'s category decides over its name', NM.docPriced({ category: 'Invoices', name: 'Planters Row.pdf' }) && !NM.docPriced({ category: 'Plans', name: 'Estimate set A1.pdf' }) && NM.docPriced({ category: 'Documents', name: 'Proposal.pdf' }));
const T = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), L = T.split('\n'), k = L.findIndex(x => x.startsWith('W._gcPMPostAll = {')), exp = L[k], at = exp.indexOf('docPriced: '), fn = exp.slice(at + 11, exp.indexOf(', unname: unname', at));
const c = {}; vm.runInNewContext('function s(v){return v==null?"":String(v).trim()} function unname(t){return String(t||"")}\n' + L.filter((x, i) => i > k - 400 && i < k && /^var DOC_(PRICED|OK|SUBS) =/.test(x)).join('\n') + '\nthis.f=' + fn, c);
ok('page: the same on the phone\'s Documents list', HIDE.every(n => c.f(n)) && SHOW.every(n => !c.f(n)), [HIDE.filter(n => !c.f(n)), SHOW.filter(n => c.f(n))]);
const block = T.slice(T.indexOf('/* __GC_PATCH_PMPOSTALL__')); const copy = path.join(B, 'tools/pmpostall.js'); if (fs.existsSync(copy)) ok('tools/pmpostall.js is the block word for word', block.startsWith(fs.readFileSync(copy, 'utf8').trim()));
console.log('PAPERWORDS: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
