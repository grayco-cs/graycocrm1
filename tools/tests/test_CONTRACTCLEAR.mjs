// test_CONTRACTCLEAR.mjs <build-dir> — patch ACCTANS part C (owner 12/24: "when a contract clearly shows amount don't ask use that amount").
// In node, with the page's own reader and job writer (made-up papers): a signed job with contract $0 takes the ONE labelled total of its contract,
// keeps where it came from (paper, wording, time) and writes one history line; an unclear paper (no total, different totals, unit prices, only the
// last number on the page) stays on the Data check list; an amount a person entered is never changed; it is done once.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.'), OS = require(path.join(build, 'onesource-core.js')), HTML = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 700))); };
const a = HTML.indexOf('<script id="gc-patch-contractamt">'), SRC = HTML.slice(a + 34, HTML.indexOf('\n</script>', a));
const at = new Date(Date.now() - 864e5).toISOString();
const body = (...l) => ['CONSTRUCTION AGREEMENT', 'This agreement is between the Owner and GrayCo for the work at 10 Sample St.', ...l, 'The Contractor will do the work in a good manner for the Owner.'].join('\n');
const T = { clear: body('Contract Amount: $18,450.00', 'Work starts in the spring.'), price: body('The total contract price is $22,000.00 and will be paid in draws.'), two: body('Contract Amount: $18,000.00', 'Contract Amount: $19,500.00'), unit: body('Tile floor $14.50 per square foot', 'Paint $2.10 per square foot'), foot: body('Labor $4,000.00', 'Material $5,000.00') + '\n$9,000.00' };
const world = (jobs) => {
  const w = { setTimeout: () => 0, addEventListener: () => {}, _crm: { projects: [], projectDocs: [], users: [{ id: 'u', name: 'Demo Admin', email: 'demo.admin@example.com', role: 'Admin' }] }, __GC_AUTH__: { email: () => 'demo.admin@example.com', isAdmin: () => true }, idbGet: async () => w._crm.projectDocs, WRITES: [] };
  w.window = w; w._gcxPatchJob = async (pid, patch, why) => { w.WRITES.push([pid, Object.keys(patch), why]); w._crm.projects = w._crm.projects.map(p => p.id === pid ? Object.assign({}, p, JSON.parse(JSON.stringify(patch))) : p); return true; };
  new Function('window', 'document', SRC)(w, { addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {}, setAttribute() {} }), head: { appendChild() {} }, body: null, documentElement: {} });
  jobs.forEach(j => { const reads = {}; (j.papers || []).forEach((x, i) => { const id = j.id + '-d' + i, r = w._gcCAmt.read(T[x.t]); w._crm.projectDocs.push({ id, pid: j.id, cat: x.cat || 'Contracts', name: x.name, ref: 'sb:crm-files/' + 'a'.repeat(63) + i + '.pdf', uploadedAt: at, by: 'Demo Pm' });
      reads[id] = r.unsure ? { u: 1, w: r.why, sig: r.sig ? 1 : 0, at, v: w._gcCAmt.RV } : { a: r.amount, l: r.label, c: r.conf, sig: r.sig ? 1 : 0, at, v: w._gcCAmt.RV }; });
    w._crm.projects.push(Object.assign({ name: 'Sample ' + j.id, client: 'Sample Customer', address: '10 Sample St', status: 'active', type: 'Residential', contract: '', contractStatus: 'signed', contractSignedAt: at.slice(0, 10), createdAt: at, updatedAt: at, contractDocReads: reads, activity: [{ id: 'old', type: 'note', text: 'before', at }] }, j.o || {}, { id: j.id })); });
  return w; };
const flag = (w, pid) => OS.jobFlags({ projects: w._crm.projects, projectDocs: w._crm.projectDocs, invs: [], expenses: [], cos: [] }, w._crm.projects.find(p => p.id === pid)).some(f => /signed_no_amount/.test(f.code || f.id));
const J = (w, id) => w._crm.projects.find(p => p.id === id);
const w = world([{ id: 'CLR', papers: [{ t: 'clear', name: 'Construction contract.pdf' }] }, { id: 'PRI', papers: [{ t: 'price', name: 'Sample agreement.pdf' }], o: { contract: 0 } }, { id: 'SGN', papers: [{ t: 'clear', name: 'Signed contract.pdf' }] },
  { id: 'TWO', papers: [{ t: 'two', name: 'Construction contract.pdf' }] }, { id: 'PAP', papers: [{ t: 'clear', name: 'Construction contract.pdf' }, { t: 'price', name: 'Owner contract.pdf' }] }, { id: 'UNI', papers: [{ t: 'unit', name: 'Construction contract.pdf' }] },
  { id: 'FOO', papers: [{ t: 'foot', name: 'Signed contract.pdf' }] }, { id: 'TYP', papers: [{ t: 'clear', name: 'Construction contract.pdf' }], o: { contract: 17000, contractTypedAt: at } }, { id: 'DRF', papers: [{ t: 'clear', name: 'Contract draft unsigned.pdf' }] },
  { id: 'EST', papers: [{ t: 'clear', name: 'Construction contract.pdf' }], o: { status: 'estimating', contractStatus: '', contractSignedAt: '' } }, { id: 'SUB', papers: [{ t: 'clear', name: 'Tile subcontract.pdf' }] }, { id: 'PRO', papers: [{ t: 'clear', name: 'Proposal - Sample.pdf' }] }]);
ok(['CLR', 'PRI', 'TWO', 'PAP', 'UNI', 'FOO'].every(id => flag(w, id)), 'before: every signed job with no amount is on the Data check list');
await w._gcCAmt.run({ reads: 0, srv: 0 });
const c = J(w, 'CLR'), f = c.contractFrom || {};
ok(c.contract === 18450, 'a clear "Contract Amount: $18,450.00" is used without asking', c.contract); ok(J(w, 'PRI').contract === 22000, '"total contract price is $22,000.00" too (contract 0)', J(w, 'PRI').contract); ok(J(w, 'SGN').contract === 18450, 'a paper named "Signed contract" as before', J(w, 'SGN').contract);
ok(f.docId === 'CLR-d0' && /contract amount/i.test(f.label || '') && !!f.at && f.amount === 18450, 'where it came from is kept on the job: the paper, the wording, the time', f);
const h = (c.activity || []).filter(x => /18,450\.00/.test(x.text || '')); ok(h.length === 1 && /Construction contract/.test(h[0].text) && c.activity.some(x => x.id === 'old'), 'one line in the job history (the older lines stay)', c.activity);
ok(!flag(w, 'CLR') && !flag(w, 'PRI'), '…and it is off the list');
for (const [id, why] of [['TWO', 'two different totals in the paper'], ['PAP', 'two papers with different totals'], ['UNI', 'unit prices only'], ['FOO', 'no labelled total, only the last number on the page']]) ok(!(+J(w, id).contract > 0) && flag(w, id), 'not clear (' + why + '): nothing filled, still on the list', J(w, id).contract);
ok(J(w, 'TYP').contract === 17000, 'an amount a person entered is never changed'); ok(!(+J(w, 'DRF').contract > 0), 'an unsigned draft is never used'); ok(!(+J(w, 'EST').contract > 0), 'a contract paper on a job that is only estimating is not taken as signed', J(w, 'EST').contract); ok(!(+J(w, 'PRO').contract > 0), 'an unsigned proposal in the Contracts folder is never the contract'); ok(!(+J(w, 'SUB').contract > 0), 'a sub’s contract is never the job’s contract');
const n = w.WRITES.length; await w._gcCAmt.run({ reads: 0, srv: 0 }); ok(w.WRITES.length === n && J(w, 'CLR').activity.length === 2, 'running it again changes nothing (one history line)', w.WRITES.slice(n));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
