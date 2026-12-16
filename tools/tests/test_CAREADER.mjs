// test_CAREADER.mjs <build-dir> — patch CAREADER (owner 12/4, the Projects list's Contract column full of "❓ check contract amount —
// open the file": "shouldnt this be reading my documents and putting the contract values in"; "the most recent contract / proposal
// etc and signed is the executed contract … otherwise it's blue and estimating"; "if I estimate 20k it'll say 20k in blue, not count
// in data; once I enter a signed contract OR move the job to active, then the contract value is in green").
// Made-up papers, jobs, people and amounts only (the wording mirrors the kinds of papers on the live jobs: a general contractor's
// contract, its signed copies, our own proposals, a final quote). Node only, the page's own CONTRACTAMT script in a small window.
//   A  the reader: subcontract sum in words + figures, a signed copy (/s/), "TOTAL PROJECT INVESTMENT", "Total Estimated Restoration
//      Cost", a final quote's totals block in two columns, original vs. revised / to-date sums, change order / allowance / per-day
//      lines, tax, ties → not sure, words ≠ figures → not sure, symbols (a font not decoded) → not sure, nothing → not sure
//   B  the server: doc-post 'text' gives the words of a PDF whose fonts the page's own reader cannot decode (when LibreOffice is here)
//   C  the owner's rule: the most recent SIGNED paper is the contract (job green); an unsigned later proposal never replaces it; only
//      unsigned papers → the estimate only, the job stays estimating, nothing counted
//   D  papers an older reader was not sure of are read again once (server words; a scan read on the server; a scan with no words
//      stays not sure); a typed contract is never changed; our own proposal takes its estimate's total without a download
//   E  a job a person moves to active with an estimate → that estimate is the contract (logged, admin ↩ Undo, never again by itself);
//      a move the CRM made itself, a typed contract or a signed paper → not this way
//   F  the Projects list cell: the estimate in blue, "preliminary — not counted"; "❓ check contract amount" says why on a tap
// Usage: node tools/tests/test_CAREADER.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const scriptOf = id => { const t = '<script id="' + id + '">'; const a = INDEX.indexOf(t); return a < 0 ? '' : INDEX.slice(a + t.length + 1, INDEX.indexOf('\n</script>', a)); };
const SRC = scriptOf('gc-patch-contractamt');
ok(SRC.includes('/*CAREADER*/'), 'the CAREADER reader is in the page');

/* ── a small window for the script ── */
const DAY = 864e5, NOW = Date.now(), iso = t => new Date(t).toISOString();
const T0 = NOW - DAY;   /* "the release" for this run */
const FILES = {}, SRV = {}; let fetchCalls = [], blobCalls = [];
const W = {
  __GC_CAMT_SINCE__: T0, __GC_CAR_SINCE__: T0, __GC_CAMT_BF_DELAY__: 1e12,
  setTimeout: (fn, ms) => (ms <= 500 ? setTimeout(fn, 0) : 0),   /* short waits run; the load-time / kick timers stay off (each run is called here) */
  _crm: { projects: [], projectDocs: [], estimates: [], changeOrders: [], users: [] },
  console,
};
W._gcxPatchJob = async (pid, patch) => { const L = W._crm.projects, i = L.findIndex(p => String(p.id) === String(pid)); if (i < 0) return false; const n = Object.assign({}, L[i], patch, { updatedAt: new Date().toISOString() }); W._crm.projects = L.slice(0, i).concat([n], L.slice(i + 1)); return true; };
W._gcFileBlob = async ref => { blobCalls.push(ref); const t = FILES[ref] || ''; const b = Buffer.from(t, 'utf8'); return { size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
W._gcPdfText = async u8 => Buffer.from(u8).toString('utf8');   /* the page's own reader: here it gets the file's words as they are */
W.fetch = async (url, o) => {
  const b = JSON.parse(o.body); fetchCalls.push(b.items[0].ref);
  if (!/doc-post/.test(url) || b.action !== 'text') return { ok: false, json: async () => ({}) };
  const r = SRV[b.items[0].ref]; if (r === 'down') return { ok: false, json: async () => ({ ok: false }) };
  return { ok: true, json: async () => ({ ok: true, items: [Object.assign({ ref: b.items[0].ref, ok: true }, r || { text: '', via: '' })] }) };
};
new Function('window', 'document', SRC)(W, { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, body: null });
const CA = W._gcCAmt, R = CA.read;
W.__GC_AUTH__ = { email: () => 'admin@example.test', isAdmin: () => true };
W._crm.users = [{ id: 'u1', name: 'Sample Admin', email: 'admin@example.test', role: 'Admin' }];

/* ── A. the reader ── */
console.log('A. the reader');
const CDI = ['SUBCONTRACT AGREEMENT', 'This Agreement is made by Sample Builders Inc. ("Contractor") and GrayCo ("Subcontractor") for the Sample Head Start Center.',
  'ARTICLE 4 SUBCONTRACT SUM', '4.1 The Contractor shall pay the Subcontractor for the performance of the Work the Subcontract Sum of Forty-Two Thousand Five',
  'Hundred and 00/100 Dollars ($42,500.00), subject to additions and deductions by Change Order.', '4.2 Liquidated damages: $250.00 per day of delay.',
  'ARTICLE 9 INSURANCE', 'General liability limits $1,000,000 per occurrence, $2,000,000 aggregate.', 'Allowance for unforeseen conditions: $3,000.00'].join('\n');
let r = R(CDI);
ok(r.amount === 42500 && r.conf === 3, 'a contract: "Subcontract Sum of Forty-Two Thousand Five Hundred and 00/100 Dollars ($42,500.00)" (per-day damages, insurance limits, an allowance are not it)', r);
r = R(CDI + '\nCONTRACTOR: /s/ Sam Sample\nSUBCONTRACTOR: /s/ Pat Example');
ok(r.amount === 42500 && r.sig === true, 'its signed copy: the same amount + the signature on the paper', r);
r = R('CONTRACT\nTotal Contract Amount\n$61,234.00\nThe Contractor shall be paid the sum of $61,234.00 in monthly payments.');
ok(r.amount === 61234, 'a table: "Total Contract Amount" with its amount on the next line, and the same sum in the text', r);
r = R('GrayCo Construction Services\nREVISED PROPOSAL\nScope: classroom flooring\nPROJECT INVESTMENT\nLabor $8,000.00\nMaterials $10,900.00\nTOTAL PROJECT INVESTMENT $18,900.00');
ok(r.amount === 18900, 'our proposal: "TOTAL PROJECT INVESTMENT $18,900.00"', r);
r = R('GrayCo Construction Services\nRESTORATION PROPOSAL\nTOTAL ESTIMATED RESTORATION COST $26,450.00');
ok(r.amount === 26450, 'our insurance proposal: "TOTAL ESTIMATED RESTORATION COST"', r);
r = R('FINAL QUOTE\nSample Owner\nSubtotal\nSales Tax\nTotal\n$40,000.00\n$3,000.00\n$43,000.00');
ok(r.amount === 43000, 'a final quote whose totals block came out in two columns (labels, then amounts): the Total, not the subtotal', r);
r = R('FINAL QUOTE\nSubtotal\nTax\nTotal\n$40,000.00\n$43,000.00');
ok(r.unsure === true, 'two-column totals where the amounts do not line up with the labels → not sure', r);
r = R('Quote Total: $9,800.00\nGrand Total $9,800.00');
ok(r.amount === 9800, '"Quote Total" and "Grand Total" agree', r);
r = R('Original Contract Sum $50,000.00\nNet change by Change Orders $5,000.00\nContract Sum to Date $55,000.00');
ok(r.amount === 50000, 'original sum vs. the sum to date with change orders in it → the original', r);
r = R('Revised Contract Sum: $55,000.00');
ok(r.amount === 55000, 'a paper that only gives a revised sum → that sum', r);
r = R('Change Order #1 $2,000.00\nAllowance $1,500.00\nContract Price: $30,000.00');
ok(r.amount === 30000, 'a change order line and an allowance line are not the base total', r);
r = R('PROPOSAL\nSubtotal $10,000.00\nTax $800.00\nTotal $10,800.00');
ok(r.amount === 10800, 'a proposal with tax stated: the Total (the tax line itself is never the total)', r);
r = R('Lump Sum Price: $20,000.00\nLump Sum Price: $21,000.00');
ok(r.unsure === true && /2 different amounts/.test(r.why), 'two different sums of the same rank → not sure, never a guess', r);
r = R('Contract Sum: Twelve Thousand Dollars ($13,000.00)');
ok(r.unsure === true && /words and in figures/.test(r.why), 'the amount in words and in figures differ → not sure', r);
r = R('The Owner agrees that the Contract Sum includes all costs. The Contractor carries coverage.\nGeneral\n$2,000,000.00 coverage for the project as required');
ok(r.unsure === true, 'a sentence that names the Contract Sum without an amount; an insurance figure on the last line → not sure', r);
r = R('!"#$ %& ()*+ ,-./01 '.repeat(30));
ok(r.unsure === true && /could not be read|no text/.test(r.why), 'words that came out as symbols → not sure', r);
r = R('');
ok(r.unsure === true && /no text/.test(r.why), 'a scan (no words) → not sure', r);
ok(CA.words('One Hundred Twenty-Three Thousand Four Hundred Fifty-Six and 50/100 Dollars') === 123456.5, 'an amount in words is read');

/* ── B. the server's words of a real PDF (fonts the page's reader cannot decode) ── */
console.log('B. the server reads the PDF\'s fonts');
let soffice = ''; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true']).toString().trim(); } catch (e) {}
if (soffice) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'car-'));
  const body = '<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2" office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text>' +
    ['SUBCONTRACT AGREEMENT', 'ARTICLE 4 SUBCONTRACT SUM', 'The Contractor shall pay the Subcontractor the Subcontract Sum of Twelve Thousand Three Hundred Dollars ($12,300.00).'].map(x => '<text:p>' + x.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text:p>').join('') + '</office:text></office:body></office:document>';
  fs.writeFileSync(path.join(dir, 'c.fodt'), body);
  try { execFileSync(soffice, ['--headless', '-env:UserInstallation=file://' + dir + '/u', '--convert-to', 'pdf', '--outdir', dir, path.join(dir, 'c.fodt')], { stdio: 'ignore', timeout: 120000 }); } catch (e) {}
  const pdfp = path.join(dir, 'c.pdf');
  if (fs.existsSync(pdfp)) {
    const buf = fs.readFileSync(pdfp);
    const DP = require(path.join(build, 'netlify/functions/doc-post.js'));
    const tx = await DP._t.textOf(buf, 'pdf', 'application/pdf');
    const sr = R(tx.text);
    ok(sr.amount === 12300 && tx.via === 'pdf', 'doc-post text of a word-processor PDF → the reader finds $12,300.00', { via: tx.via, sr });
  } else ok(true, '(LibreOffice could not make a PDF here — skipped)');
  fs.rmSync(dir, { recursive: true, force: true });
} else ok(true, '(no LibreOffice here — skipped)');
const dpSrc = fs.readFileSync(path.join(build, 'netlify/functions/doc-post.js'), 'utf8');
ok(/act === 'text'/.test(dpSrc) && dpSrc.indexOf("act === 'text'") > dpSrc.indexOf('canPost(who)'), "doc-post 'text' is behind the same staff sign-in and role gate as 'read'");

/* ── the jobs and papers (made up) ── */
const sha = n => ('0'.repeat(64) + n.toString(16)).slice(-64);
let N = 1; const ref = () => 'sb:crm-files/' + sha(N++) + '.pdf';
const J = (id, status, extra) => Object.assign({ id, name: 'Sample Job ' + id, client: 'Sample Client', status, contract: '', createdAt: iso(NOW - 3 * DAY), updatedAt: iso(NOW - 3 * DAY) }, extra || {});
const D = (id, pid, name, at, text, extra) => { const d = Object.assign({ id, pid, cat: 'Contracts', name, ref: ref(), type: 'application/pdf', uploadedAt: iso(at), uploaded: iso(at).slice(0, 10) }, extra || {}); SRV[d.ref] = { text, via: 'pdf' }; FILES[d.ref] = text; return d; };
const contractTxt = amt => 'CONTRACT\nThe Owner shall pay the Contractor the Contract Sum of $' + amt + '.';
const propTxt = amt => 'GrayCo Construction Services\nPROPOSAL\nTOTAL PROJECT INVESTMENT $' + amt;
const OLD = Date.parse('2026-10-01T15:00:00Z');
const old = (w) => ({ u: 1, w, sig: 0, at: '2026-11-20T15:00:00.000Z' });
W._crm.projects = [
  J('C1', 'estimating'),   /* an older SIGNED contract and a later unsigned revised proposal */
  J('C2', 'estimating'),   /* two signed papers */
  J('C3', 'estimating'),   /* only unsigned papers */
  J('R1', 'active', { contractDocReads: { r1: old('no labelled total in the file') } }),   /* an older reader was not sure */
  J('R2', 'active', { contract: 99000, contractTypedAt: iso(NOW - 2 * DAY), contractDocReads: { r2: old('no labelled total in the file') } }),
  J('R3', 'active', { contractDocReads: { r3: old('no text in the file (a scan?)') } }),
  J('R4', 'active', { contractDocReads: { r4: old('no text in the file (a scan?)') } }),
  J('R5', 'active', { contractDocReads: { r5: { a: 15000, l: 'Contract Sum', c: 3, sig: 1, at: '2026-11-20T15:00:00.000Z' } }, contract: 15000, contractFrom: { kind: 'doc', docId: 'r5', file: 'Sample R5 Contract SIGNED.pdf', amount: 15000, at: '2026-11-21T15:00:00.000Z' } }),
  J('P1', 'estimating'),
  J('A1', 'active', { statusChangedAt: iso(NOW - 60000), estValue: 20000, estimateFrom: { file: 'Sample A1 Proposal.pdf', amount: 20000, at: iso(NOW - 2 * DAY) } }),
  J('A2', 'active', { statusChangedAt: iso(NOW - 60000), estValue: 21000, statusLog: [{ from: 'estimating', to: 'active', at: iso(NOW - 60000), why: 'signed in the customer portal', by: 'auto' }] }),
  J('A3', 'active', { statusChangedAt: iso(NOW - 60000), estValue: 22000, contract: 25000, contractTypedAt: iso(NOW - 30000) }),
  J('A4', 'active', { statusChangedAt: iso(NOW - 60000), estValue: 23000 }),
  J('A5', 'active', { statusChangedAt: iso(NOW - 5 * DAY), estValue: 24000 }),
];
W._crm.estimates = [{ id: 'E1', pid: 'P1', name: 'Sample P1 estimate', totalCharge: 18500, estin: { ref: '' } }];
const P1doc = D('p1', 'P1', 'GrayCo Sample P1 Proposal.pdf', NOW - 2 * 3600e3, '', { cat: 'Proposals', source: 'estin', estimateId: 'E1' });
W._crm.estimates[0].estin.ref = P1doc.ref;
W._crm.projectDocs = [
  D('c1a', 'C1', 'Sample C1 CDI Contract SIGNED GRAYCO.pdf', NOW - 5 * 3600e3, contractTxt('30,000.00')),
  D('c1b', 'C1', 'GrayCo Revised Proposal CDI Sample C1.pdf', NOW - 1 * 3600e3, propTxt('35,000.00')),
  D('c2a', 'C2', 'CDI Contract Sample C2 SIGNED GRAYCO.pdf', NOW - 5 * 3600e3, contractTxt('30,000.00')),
  D('c2b', 'C2', 'GrayCo Signed CDI Contract Sample C2.pdf', NOW - 1 * 3600e3, contractTxt('32,000.00')),
  D('c3a', 'C3', 'Sample C3 CDI Contract.pdf', NOW - 5 * 3600e3, contractTxt('40,000.00')),
  D('c3b', 'C3', 'Proposal Sample C3 Final Quote.pdf', NOW - 1 * 3600e3, 'FINAL QUOTE\nSubtotal\nTax\nTotal\n$41,000.00\n$0.00\n$41,000.00'),
  D('r1', 'R1', 'Sample R1 CDI Contract SIGNED GRAYCO.pdf', OLD, CDI),
  D('r2', 'R2', 'GrayCo Signed CDI Contract Sample R2.pdf', OLD, contractTxt('50,000.00')),
  D('r3', 'R3', 'Sample R3 CDI Contract Final SIGNED.pdf', OLD, ''),
  D('r4', 'R4', 'Sample R4 CDI Contract SIGNED.pdf', OLD, ''),
  D('r5', 'R5', 'Sample R5 Contract SIGNED.pdf', OLD, contractTxt('16,000.00')),
  P1doc,
  D('a4', 'A4', 'Sample A4 Contract SIGNED.pdf', NOW - 2 * 3600e3, contractTxt('26,000.00')),
];
SRV[W._crm.projectDocs.find(d => d.id === 'r3').ref] = { text: 'CONSTRUCTION CONTRACT\nContract Amount: $27,500.00\nSigned by: Sam Sample', via: 'ai' };   /* a scan, read on the server */
SRV[W._crm.projectDocs.find(d => d.id === 'r4').ref] = { text: '', via: '' };   /* a scan the server could not read either */
const P = id => W._crm.projects.find(p => p.id === id);
const docs = () => W._crm.projectDocs;

/* ── C. the owner's rule ── */
console.log('C. the most recent SIGNED paper is the contract');
await CA.run({ reads: 30 });
await CA.run({ reads: 30 });
ok(+P('C1').contract === 30000 && P('C1').status === 'approved' /* STALE: patch AUTOSTAGE — a signed paper moves a pipeline job to the signed stage 'approved', not 'active' */ && /SIGNED/.test(P('C1').contractFrom.file), 'an older SIGNED contract + a later UNSIGNED revised proposal → the signed one ($30,000) is the contract, the job is green (active)', P('C1'));
ok(+P('C2').contract === 32000 && P('C2').status === 'approved' /* STALE: patch AUTOSTAGE — a signed paper moves a pipeline job to the signed stage 'approved', not 'active' */ && P('C2').contractFrom.docId === 'c2b' && (P('C2').contractFrom.others || []).some(x => x.amount === 30000), 'two signed papers → the most recent ($32,000); the older one listed, not added', P('C2').contractFrom);
ok(!+P('C3').contract && P('C3').status === 'estimating' && +P('C3').estValue === 41000 && W._gcAcctContract(P('C3')) === 0 && W._gcAcctTotal(P('C3')) === 0, 'only unsigned papers → the latest one\'s total is the estimate only ($41,000), the job stays estimating, nothing counted', { c: P('C3').contract, st: P('C3').status, est: P('C3').estValue });
ok(W._gcAcctContract(P('C1')) === 30000, 'the signed contract counts', W._gcAcctContract(P('C1')));

/* ── D. read again ── */
console.log('D. papers an older reader was not sure of');
ok(CA.needRead({ u: 1, w: 'x' }) && !CA.needRead({ u: 1, w: 'x', v: CA.RV }) && !CA.needRead({ a: 1 }) && !CA.needRead({ u: 1, via: 'post' }), 'an older "not sure" is read again; a new one, an amount, or a posted read are not');
fetchCalls = []; blobCalls = [];
await CA.backfill({ batch: 8, pause: 0 });
const rd = (pid, id) => (P(pid).contractDocReads || {})[id] || {};
ok(+P('R1').contract === 42500 && rd('R1', 'r1').v === CA.RV && rd('R1', 'r1').via === 'srv' && !rd('R1', 'r1').u, 'R1: the signed contract an older reader could not read → $42,500 from the server\'s words', rd('R1', 'r1'));
ok(+P('R2').contract === 99000 && CA.plan(P('R2'), docs()).act === 'ask' && rd('R2', 'r2').a === 50000, 'R2: a typed contract ($99,000) is never changed — the signed paper\'s $50,000 is offered (use it?)', { c: P('R2').contract, r: rd('R2', 'r2') });
ok(+P('R3').contract === 27500 && rd('R3', 'r3').via === 'scan', 'R3: a scan, read on the server → $27,500', rd('R3', 'r3'));
ok(!+P('R4').contract && rd('R4', 'r4').u === 1 && rd('R4', 'r4').v === CA.RV && /no text/.test(rd('R4', 'r4').w), 'R4: a scan nobody could read stays not sure (read once more, not again)', rd('R4', 'r4'));
ok(+P('R5').contract === 15000 && !fetchCalls.includes(docs().find(d => d.id === 'r5').ref), 'R5: a paper already read with an amount is not read again', fetchCalls.length);
ok(+P('P1').estValue === 18500 && rd('P1', 'p1').via === 'est' && !fetchCalls.includes(P1doc.ref) && !blobCalls.includes(P1doc.ref) && P('P1').status === 'estimating', 'P1: our own proposal made from an estimate → that estimate\'s total ($18,500) as the estimate, no download', rd('P1', 'p1'));
const f0 = fetchCalls.length; await CA.backfill({ batch: 8, pause: 0 }); await CA.run({ reads: 30 });
ok(fetchCalls.length === f0, 'running again reads nothing again', fetchCalls.length - f0);

/* ── E. moved to active by hand ── */
console.log('E. a job moved to active by hand');
await CA.run({ reads: 30 });
const lg = id => (P(id).contractLog || []).map(x => x.how);
ok(+P('A1').contract === 20000 && P('A1').contractFrom.kind === 'activated' && lg('A1').includes('activated') && W._gcAcctContract(P('A1')) === 0, 'A1: moved to active by a person, estimate $20,000 → $20,000 on file (logged) but not counted until a contract is signed (patch PROJCLEAN, owner 12/9)', { c: P('A1').contract, log: lg('A1') });
ok(!+P('A2').contract && !lg('A2').includes('activated'), 'A2: a move the CRM made itself (a portal signature) → not this way', P('A2').contract);
ok(+P('A3').contract === 25000 && !lg('A3').includes('activated'), 'A3: a typed contract is never changed', P('A3').contract);
ok(+P('A4').contract === 26000 && !lg('A4').includes('activated'), 'A4: a signed paper on the job decides ($26,000), not the estimate', P('A4').contract);
ok(!+P('A5').contract, 'A5: moved to active before this release → left as it was', P('A5').contract);
await CA.undo('A1');
ok(!+P('A1').contract && P('A1').status === 'active', 'admin ↩ Undo: A1 back to no contract (the stage stays)', P('A1').contract);
await CA.run({ reads: 30 });
ok(!+P('A1').contract, 'and the CRM does not put it back by itself', P('A1').contract);

/* ── F. the cell ── */
console.log('F. the Projects list');
const el = (t, p) => ({ t, p });
const E = { jsx: el, jsxs: el };
const U = { tx2: '#64748b' };
const ue = v => '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const flat = (n, out = []) => { if (!n) return out; if (Array.isArray(n)) { n.forEach(x => flat(x, out)); return out; } if (typeof n !== 'object') return out; out.push(n); flat(n.p && n.p.children, out); return out; };
const txt = n => Array.isArray(n) ? n.map(txt).join(' ') : (n && typeof n === 'object' ? txt(n.p && n.p.children) : (n == null ? '' : String(n)));
let cell = CA.cell(P('C3'), { contract: 0 }, E, U, ue), all = flat(cell);
const est = all.find(n => n.p && n.p['data-gc-ca-est']);
ok(est && est.p.style.color === '#2563eb' && /Est\. \$41,000\.00/.test(txt(est)) && /not counted/.test(txt(cell)), 'an estimating job: "Est. $41,000.00" in blue, "preliminary — not counted"', txt(cell));
cell = CA.cell(P('R4'), { contract: 0 }, E, U, ue); all = flat(cell);
const det = all.find(n => n.p && n.p['data-gc-ca-unsure']), why = all.find(n => n.p && n.p['data-gc-ca-why']);   /* patch CAMT2: the reason is on screen (no tap needed) */
ok(det && all.some(n => n.p && n.p['data-gc-ca-reason'] && /❓ Scanned paper/.test(txt(n))) && why && /Sample R4 CDI Contract SIGNED\.pdf/.test(txt(why)), '"❓ Scanned paper …" says why on screen (the file and the reason)', txt(cell));
let stopped = false; det && det.p.onClick({ stopPropagation: () => { stopped = true; } });
ok(stopped, 'tapping it does not open the job row');
cell = CA.cell(P('C1'), { contract: 30000 }, E, U, ue);
ok(/\$30,000\.00/.test(txt(cell)) && !flat(cell).some(n => n.p && n.p['data-gc-ca-est']), 'a signed job: the contract, no estimate line', txt(cell));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
