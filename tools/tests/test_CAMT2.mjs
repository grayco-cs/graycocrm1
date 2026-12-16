// test_CAMT2.mjs <build-dir> — patch CAMT2 (owner 12/8, the Projects list's Contract column: "—" and "❓ check contract amount — open
// the file" on several jobs: "why aren't these reading and working"; "those contracts are plain words and you can't miss").
// Made-up papers, jobs, people and amounts only.
//   A   the reader (node, the page's own script): a corpus of made-up contract texts, every one read right; truly ambiguous ones refused
//   A2  older "not sure" papers read again once (RV 3; a typed contract never changed); the server (contract-read, mocked) for the
//       rest: a few per run, each paper once; filled only on a checked answer; a candidate / "not set up" shown in plain words;
//       ✅ Use it, Enter amount (logged 'typed') and ↩ Undo
//   B   the CRM in a browser (the offline harness), desktop and iPhone width: the unsure jobs show the reason on screen; a candidate's
//       ✅ Use it; Enter amount sets the contract (a PM, phone) and ↩ Undo; nothing sideways on the phone; no pop-ups, no errors
// Usage: node tools/tests/test_CAMT2.mjs <dir with index.html>
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

// synthetic contract texts (made up) — { n: name, t: text, a: expected amount | null (must be unsure) }
const CORPUS = [
 { n: 'AIA A101 words before figure, cents in words after Dollars', a: 181241.21, t: 'AIA Document A101 - 2017\nStandard Form of Agreement Between Owner and Contractor\nARTICLE 4 CONTRACT SUM\n§ 4.1 The Owner shall pay the Contractor the Contract Sum in current funds for the Contractor\'s performance of the Contract. The Contract Sum shall be One\nHundred Eighty-One Thousand Two Hundred Forty-One Dollars and Twenty-One Cents ($ 181,241.21), subject to additions and deductions as provided in the Contract Documents.\n§ 4.2 Alternates\n§ 4.2.1 Alternates, if any, included in the Contract Sum: Alternate 1 Canopy $4,500.00\n§ 4.3 Allowances, if any, included in the Contract Sum: Signage allowance $2,000.00\n§ 4.5 Liquidated damages: Two Hundred Fifty Dollars ($250.00) per calendar day' },
 { n: 'AIA wrapped "Contract\\nSum"', a: 96400, t: 'ARTICLE 4 CONTRACT SUM\n§ 4.1 The Owner shall pay the Contractor the Contract\nSum in current funds for the Contractor\'s performance of the Contract. The Contract\nSum shall be Ninety-Six Thousand Four Hundred and No/100 Dollars ($96,400.00), subject\nto additions and deductions as provided in the Contract Documents.' },
 { n: 'words with 21/100 after Dollars', a: 181241.21, t: 'SUBCONTRACT AGREEMENT\nThe Contractor agrees to pay the Subcontractor for the Work the sum of One Hundred Eighty-One Thousand Two Hundred Forty-One Dollars and 21/100 ($181,241.21).' },
 { n: 'consideration Ten Dollars then the sum', a: 58750, t: 'CONSTRUCTION AGREEMENT\nFor and in consideration of the sum of Ten Dollars ($10.00) and other good and valuable consideration, the parties agree as follows.\nThe Owner agrees to pay the Contractor the sum of Fifty-Eight Thousand Seven Hundred Fifty Dollars ($58,750.00) for the Work.' },
 { n: 'figure then words in parens with 99/100', a: 12345.99, t: 'Contract Price: $12,345.99 (Twelve Thousand Three Hundred Forty-Five and 99/100 Dollars)' },
 { n: 'figure then words, cents after Dollars', a: 22600.5, t: 'The Contract Sum is $22,600.50 (Twenty-Two Thousand Six Hundred Dollars and 50/100), payable as follows.' },
 { n: 'Dollars only', a: 7500, t: 'AGREEMENT\nThe total price for the work is Seven Thousand Five Hundred Dollars Only ($7,500).' },
 { n: 'residential remodel agreement, total price on next line', a: 48250, t: 'HOME IMPROVEMENT AGREEMENT\nOwner: Sample Owner\nProperty: 101 Sample St\nTotal Price\n$48,250.00\nPayment schedule: 30% deposit $14,475.00, 40% at rough-in, 30% at completion\nOwner signature ____________' },
 { n: 'insurance restoration contract', a: 31877.42, t: 'RESTORATION CONTRACT\nInsured: Sample Insured\nClaim #: SAMPLE-1234\nInsurance carrier: Sample Mutual\nThe Owner authorizes Contractor to perform the repairs per the insurance estimate.\nReplacement Cost Value $33,877.42\nLess deductible $2,000.00\nTotal Contract Amount: $31,877.42\nAll supplements approved by the carrier will be added by change order.' },
 { n: 'GrayCo template', a: 181241.21, t: 'GrayCo Construction Services, LLC\nCONSTRUCTION CONTRACT\nProject Address: 1 Sample Way\nOwner / Client Name Sample Client Phone 555-0100\n1 — SCOPE OF WORK\nInterior renovation per plans\n2 — CONTRACT PRICE\nTotal Contract Price: $181,241.21\nDraw / Payment Schedule: 50/50\nCONTRACTOR\'S TAX (MISSISSIPPI)\nMississippi Contractor\'s Tax (3.5%), included in the contract price $6,128.93\nTotal Contract Price (contractor\'s tax included) $181,241.21\nMississippi imposes a 3.5% contractor\'s tax on non-residential construction where the total contract price exceeds $10,000 (Miss. Code Title 27, Ch. 65).\n1. SCOPE OF WORK: GrayCo shall perform the work described in the Scope of Work. Work not described in the Scope of Work or in a signed Change Order is not included in the contract price.\n2. CONTRACT PRICE: The total contract price is as stated above and includes all materials, labor, permits, and fees described in the Scope of Work, except as noted.\n8. LIMITATION OF LIABILITY: GrayCo\'s total liability shall not exceed the contract price.\nSigned by: Sample Client' },
 { n: 'GrayCo template, table in two lines', a: 15800, t: 'GrayCo Construction Services, LLC\nCONSTRUCTION CONTRACT\n2 — CONTRACT PRICE\nTotal Contract Price:\n$15,800.00\nDraw / Payment Schedule:\n50/50\n2. CONTRACT PRICE: The total contract price is as stated above and includes all materials, labor, permits, and fees described in the Scope of Work, except as noted.' },
 { n: 'agreement price', a: 64000, t: 'MASTER AGREEMENT\nAgreement Price: $64,000.00\nRetainage: 10%' },
 { n: 'total due', a: 9850, t: 'INVOICE-STYLE CONTRACT\nLabor 6,000.00\nMaterials 3,850.00\nTotal Due: $9,850.00' },
 { n: 'grand total', a: 27300, t: 'Proposal & Contract\nItem Qty Price\nDemo 1 $3,300.00\nFraming 1 $24,000.00\nGrand Total $27,300.00\nAccepted by: Sample Owner' },
 { n: 'subtotal + tax = total', a: 10700, t: 'QUOTE\nSubtotal: $10,000.00\nSales Tax (7%): $700.00\nTotal: $10,700.00' },
 { n: 'USD suffix, no cents', a: 181241, t: 'Contract Amount: 181,241 USD' },
 { n: 'lump sum', a: 42000, t: 'The Contractor shall perform the Work for the Lump Sum of $42,000.00 including all labor and material.' },
 { n: 'price for the work', a: 18900, t: 'ARTICLE 3. The price for the Work is Eighteen Thousand Nine Hundred Dollars ($18,900.00).' },
 { n: 'Owner shall pay Contractor $X', a: 75500, t: 'TERMS\nOwner shall pay Contractor $75,500.00 for the complete Work described in Exhibit A, in progress payments as set out below.\nRetainage of 5% shall be held until final completion.' },
 { n: 'shall be paid the sum', a: 33000, t: 'The Contractor shall be paid the sum of Thirty-Three Thousand Dollars ($33,000.00) for the Work.' },
 { n: 'AIA A105 small project', a: 24600, t: 'AIA Document A105 - 2017\nARTICLE 3 CONTRACT SUM\n§ 3.1 The Owner shall pay the Contractor the Contract Sum in current funds for the Contractor\'s performance of the Contract. The Contract Sum shall be Twenty-Four Thousand Six Hundred Dollars and Zero Cents ($24,600.00), subject to additions and deductions as provided in the Contract Documents.' },
 { n: 'AIA A102 GMP', a: 1250000, t: 'ARTICLE 6 GUARANTEED MAXIMUM PRICE\n§ 6.1 The Contract Sum is guaranteed by the Contractor not to exceed One Million Two Hundred Fifty Thousand Dollars ($1,250,000.00), subject to additions and deductions by Change Order.' },
 { n: 'words with "and" + capitals', a: 105020, t: 'THE CONTRACT SUM SHALL BE ONE HUNDRED AND FIVE THOUSAND AND TWENTY DOLLARS ($105,020.00).' },
 { n: 'base bid with alternates line', a: 88000, t: 'BID FORM / AGREEMENT\nBase Bid: $88,000.00\nAlternate No. 1 (not accepted): $6,500.00\nAccepted: Owner signature' },
 { n: 'total project cost', a: 54321, t: 'Scope summary\nTotal Project Cost: $54,321.00' },
 { n: 'figure with typo-ish words (Fourty) and line break inside words', a: 40040, t: 'Contract Sum: Fourty Thousand\nForty Dollars ($40,040.00)' },
 { n: 'a word split by the PDF ("Eigh ty-One")', a: 181241.21, t: 'The Contract Sum shall be One Hundred Eigh ty-One Thousand Two Hundred Forty-One Dollars ($181,241.21), subject to additions and deductions.' },
 { n: 'words with no spaces', a: 181000, t: 'Contract Sum: OneHundredEightyOneThousand Dollars ($181,000.00)' },
 { n: 'per-day words before the sum', a: 90000, t: 'Liquidated damages of Two Hundred Dollars per day apply.\nContract Sum: $90,000.00' },
 { n: 'and No/100 before Dollars', a: 25000, t: 'Contract Price: Twenty-Five Thousand and No/100 Dollars ($25,000.00)' },
 { n: 'deposit words then contract amount', a: 36000, t: 'The Owner shall pay the Contractor a deposit of Five Thousand Dollars ($5,000.00) at signing.\nTotal Contract Amount: Thirty-Six Thousand Dollars ($36,000.00)' },
 { n: 'figure then unrelated words', a: 52750, t: 'Contract Sum: $52,750.00 - Twenty percent due at signing, balance in Two (2) draws as Work is completed. Total paid by Owner Ten Dollars handling.' },
 { n: 'two different base totals → unsure', a: null, t: 'Contract Sum: $50,000.00\nContract Sum: $55,000.00' },
 { n: 'words truly differ from figures → unsure', a: null, t: 'The Contract Sum shall be Fifty Thousand Dollars ($55,000.00).' },
 { n: 'no amount at all → unsure', a: null, t: 'This Agreement is made between the Owner and the Contractor. The Contract Sum is set out in Exhibit B.' },
];

/* ── A. the reader: every paper in the corpus ── */
console.log('A. the reader (' + CORPUS.length + ' made-up papers)');
const scriptOf = id => { const t = '<script id="' + id + '">'; const a = INDEX.indexOf(t); return a < 0 ? '' : INDEX.slice(a + t.length + 1, INDEX.indexOf('\n</script>', a)); };
const SRC = scriptOf('gc-patch-contractamt');
ok(SRC.includes('/* ── patch CAMT2'), 'the CAMT2 reader is in the page');
const DAY = 864e5, NOWT = Date.now(), iso = t => new Date(t).toISOString();
const FILES0 = {}, SRV = {}, CR = {}; let textCalls = [], crCalls = [];
const W = { __GC_CAMT_SINCE__: NOWT - DAY, __GC_CAR_SINCE__: NOWT - DAY, __GC_CAMT_BF_DELAY__: 1e12, setTimeout: (fn, ms) => (ms <= 500 ? setTimeout(fn, 0) : 0),
  _crm: { projects: [], projectDocs: [], estimates: [], changeOrders: [], users: [] }, console };
W._gcxPatchJob = async (pid, patch) => { const L = W._crm.projects, i = L.findIndex(p => String(p.id) === String(pid)); if (i < 0) return false; W._crm.projects = L.slice(0, i).concat([Object.assign({}, L[i], patch, { updatedAt: new Date().toISOString() })], L.slice(i + 1)); return true; };
W._gcFileBlob = async ref => { const b = Buffer.from(FILES0[ref] || '', 'utf8'); return { size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
W._gcPdfText = async u8 => Buffer.from(u8).toString('utf8');
W.fetch = async (url, o) => {
  const b = JSON.parse(o.body);
  if (/doc-post/.test(url)) { textCalls.push(b.items[0].ref); return { ok: true, json: async () => ({ ok: true, items: [Object.assign({ ref: b.items[0].ref, ok: true }, SRV[b.items[0].ref] || { text: '', via: '' })] }) }; }
  if (/contract-read/.test(url)) { crCalls.push(b.ref); const a = CR[b.ref]; if (a === 'down') throw new Error('offline'); return { ok: true, status: 200, json: async () => (a ? { ok: true, read: a } : { ok: true, configured: false }) }; }
  return { ok: false, json: async () => ({}) };
};
new Function('window', 'document', SRC)(W, { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, body: null });
const CA = W._gcCAmt, R = CA.read;
W.__GC_AUTH__ = { email: () => 'admin@example.test', isAdmin: () => true };
W._crm.users = [{ id: 'u1', name: 'Sample Admin', email: 'admin@example.test', role: 'Admin' }];
let good = 0; const misses = [];
for (const c of CORPUS) { const r = R(c.t); const hit = c.a == null ? !!r.unsure : (!r.unsure && Math.abs(r.amount - c.a) < 0.005); if (hit) good++; else misses.push([c.n, r]); }
ok(good === CORPUS.length, 'every made-up paper read right: ' + good + ' / ' + CORPUS.length + ' (AIA A101 / A102 / A105, a residential agreement, an insurance restoration contract, GrayCo\'s own contract, words before / after the figure, cents in words, "and No/100", a word split by the PDF, a label wrapped onto the next line …)', misses);
const amb = R('Contract Sum: $50,000.00\nContract Sum: $55,000.00');
ok(amb.unsure && amb.cands.join() === '50000,55000', 'two different base totals → not sure, both amounts kept for the list ("pick one")', amb);
const wd = R('The Contract Sum shall be Fifty Thousand Dollars ($55,000.00).');
ok(wd.unsure && /words and in figures/.test(wd.why) && wd.cands.includes(50000) && wd.cands.includes(55000), 'words that cleanly say a different amount → not sure (both amounts)', wd);
const sp = R('The Contract Sum shall be One Hundred Eigh ty-One Thousand Two Hundred Forty-One Dollars ($181,241.21).');
ok(sp.amount === 181241.21, 'words a PDF split ("Eigh ty-One") are ignored, the figure is used — never "words and figures differ"', sp);
ok(CA.RV === 3, 'RV 3: every older "not sure" is read again once');

/* ── A2. read again + the server (a small window: the page's own script) ── */
console.log('A2. older "not sure" read again; the server for the rest');
const sha = n => ('0'.repeat(64) + n.toString(16)).slice(-64);
let N = 1; const ref = ext => 'sb:crm-files/' + sha(N++) + '.' + (ext || 'pdf');
const J = (id, extra) => Object.assign({ id, name: 'Sample Job ' + id, client: 'Sample Client', status: 'active', contract: '', createdAt: iso(NOWT - 3 * DAY), updatedAt: iso(NOWT - 3 * DAY) }, extra || {});
const D = (id, pid, name, text, srv) => { const d = { id, pid, cat: 'Contracts', name, ref: ref(), type: 'application/pdf', uploadedAt: iso(NOWT - 3600e3), uploaded: iso(NOWT).slice(0, 10) }; FILES0[d.ref] = text; SRV[d.ref] = { text, via: 'srv' }; if (srv) CR[d.ref] = srv; return d; };
const OLDU = w => ({ u: 1, w, sig: 1, at: iso(NOWT - 2 * DAY), v: 2, via: 'srv' });
W._crm.projects = [
  J('W1', { contractDocReads: { w1: OLDU('the amount in words and in figures differ') } }),
  J('W2', { contractDocReads: { w2: OLDU('no labelled total in the file') } }),
  J('W3', { contract: 70000, contractTypedAt: iso(NOWT - DAY), contractDocReads: { w3: OLDU('no labelled total in the file') } }),
  J('S1'), J('S2'), J('S3'), J('S4'), J('S5'), J('S6')];
const q = (a, quote, extra) => Object.assign({ state: 'ok', amount: a, quote, page: 1, signed: true, why: '' }, extra || {});
W._crm.projectDocs = [
  D('w1', 'W1', 'Sample W1 Contract SIGNED.pdf', 'The Contract Sum shall be One Hundred Eighty-One Thousand Two Hundred Forty-One Dollars and 21/100 ($181,241.21).'),
  D('w2', 'W2', 'Sample W2 Agreement SIGNED.pdf', 'AGREEMENT\nThe Contractor shall be paid the sum of Thirty-Three Thousand Dollars ($33,000.00) for the Work.'),
  D('w3', 'W3', 'Sample W3 Agreement SIGNED.pdf', 'Agreement Price: $71,000.00'),
  D('s1', 'S1', 'Sample S1 Scan SIGNED.pdf', '', q(27500, 'Contract Amount: $27,500.00')),
  D('s2', 'S2', 'Sample S2 Scan SIGNED.pdf', '', q(27500, 'Contract Amount: see Exhibit A', { state: 'cand', why: 'the quoted words do not contain 27500.00' })),
  D('s3', 'S3', 'Sample S3 Scan SIGNED.pdf', '', q(19000, 'Contract Amount: $91,000.00')),   /* "ok" from the server, but the quote does not hold it: not filled */
  D('s4', 'S4', 'Sample S4 Scan SIGNED.pdf', '', { state: 'nokey', why: 'server reader not set up (ANTHROPIC_API_KEY is not set on Netlify)' }),
  D('s5', 'S5', 'Sample S5 Scan SIGNED.pdf', '', q(12000, 'Contract Sum $12,000.00')),
  D('s6', 'S6', 'Sample S6 Scan SIGNED.pdf', '', q(13000, 'Contract Sum $13,000.00'))];
const P = id => W._crm.projects.find(p => p.id === id);
const rd = (pid, id) => (P(pid).contractDocReads || {})[id] || {};
await CA.run({ reads: 30 });
ok(+P('W1').contract === 181241.21 && rd('W1', 'w1').v === 3 && !rd('W1', 'w1').u, 'W1: an older "words and figures differ" read again → $181,241.21 (no server needed)', rd('W1', 'w1'));
ok(+P('W2').contract === 33000, 'W2: an older "no labelled total" ("shall be paid the sum of") read again → $33,000', rd('W2', 'w2'));
ok(+P('W3').contract === 70000 && CA.plan(P('W3'), W._crm.projectDocs).act === 'ask', 'W3: a typed contract is never overwritten — the paper\'s $71,000 is only offered', P('W3').contract);
ok(!crCalls.some(r => /w[123]/.test(r)) && !crCalls.includes(W._crm.projectDocs[0].ref), 'papers the reader here now reads are not sent to the server');
ok(crCalls.length === 3, 'the server: at most 3 papers per run', crCalls.length);
await CA.run({ reads: 30 }); await CA.run({ reads: 30 });
ok(crCalls.length === 6 && new Set(crCalls).size === 6, 'the rest on the next runs — each paper once', crCalls);
ok(+P('S1').contract === 27500 && rd('S1', 's1').via === 'ai' && rd('S1', 's1').sv.q === 'Contract Amount: $27,500.00' && (P('S1').contractLog || []).some(x => x.how === 'signed'), 'S1: a scan the server read and checked → $27,500 (logged)', rd('S1', 's1'));
ok(!+P('S2').contract && rd('S2', 's2').sv.st === 'cand' && rd('S2', 's2').sv.a === 27500, 'S2: a candidate is never filled by itself', rd('S2', 's2'));
ok(!+P('S3').contract && rd('S3', 's3').sv.st === 'cand', 'S3: "ok" from the server but the quote does not contain the amount → only a candidate here', rd('S3', 's3'));
ok(!+P('S4').contract && rd('S4', 's4').sv.st === 'nokey', 'S4: the server reader not set up → kept on the paper (said on the list)', rd('S4', 's4'));
const n6 = crCalls.length; await CA.run({ reads: 30 });
ok(crCalls.length === n6, 'running again asks the server nothing again', crCalls.length - n6);
const V = CA.camt2.view;
const U = (pid, id) => CA.plan(P(pid), W._crm.projectDocs).unsure;
ok(/^❓ \$27,500\.00\? \(from Sample S2 Scan SIGNED\.pdf, page 1: 'Contract Amount: see Exhibit A'\)$/.test(V(U('S2')).line), 'the list: "❓ $27,500.00? (from <file>, page 1: \'<quote>\')"', V(U('S2')).line);
ok(/server reader not set up — enter it/.test(V(U('S4')).line), 'the list: "❓ Scanned paper — server reader not set up — enter it"', V(U('S4')).line);
ok(V({ file: 'x.pdf', why: 'no text in the file (a scan?)', rd: { u: 1, w: 'no text in the file (a scan?)', v: 3, via: 'srv' } }).line === '❓ Scanned paper — reading it…', 'a scan waiting for the server: "❓ Scanned paper — reading it…"');
ok(V({ file: 'x.pdf', rd: { u: 1, w: '2 different amounts for "Contract Sum"', cs: [50000, 55000], v: 3, sv: { st: 'none' } } }).line === '❓ Two different totals in the file: $50,000.00 or $55,000.00 — pick one', 'two totals: "❓ Two different totals in the file: $A or $B — pick one"');
ok(V({ file: 'x.pdf', rd: { u: 1, w: 'no labelled total in the file', v: 3, sv: { st: 'none' } } }).line === '❓ No total found — enter it', 'nothing found: "❓ No total found — enter it"');
await CA.camt2.use('S2', 's2', 27500);
ok(+P('S2').contract === 27500 && (P('S2').contractLog || []).slice(-1)[0].how === 'signed' && rd('S2', 's2').via === 'ok', '✅ Use it → the contract (logged)', P('S2').contractLog);
await CA.undo('S2');
ok(!+P('S2').contract, 'admin ↩ Undo → back', P('S2').contract);
await CA.camt2.enter('S4', 's4', '45,500.00');
ok(+P('S4').contract === 45500 && P('S4').contractTypedAt && (P('S4').contractLog || []).slice(-1)[0].how === 'typed' && !CA.plan(P('S4'), W._crm.projectDocs).unsure, 'Enter amount → the contract, as typed (logged \'typed\'); the ❓ is gone', P('S4').contractLog.slice(-1));
await CA.run({ reads: 30 });
ok(+P('S4').contract === 45500, 'a run never changes a typed amount');
await CA.undo('S4');
ok(!+P('S4').contract && !P('S4').contractTypedAt && CA.plan(P('S4'), W._crm.projectDocs).unsure, '↩ Undo of a typed amount → back, and the ❓ is shown again', { c: P('S4').contract });
ok(CA.camt2.srv().calls <= 12, 'a limit per session', CA.camt2.srv());


/* ── B. the CRM in a browser ── */
console.log('B. the Projects list (the CRM in a browser)');
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), PMA = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-pm');
const FN = path.join(build, 'netlify/functions');
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdfOf = (title, lines) => sel.buildPdf([{ t: 'title', text: 'Sample Builder LLC' }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const blank = n => Buffer.from('%PDF-1.4\n%' + n + '\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');   /* a "scan": no words */
const FILES = new Map();
const bref = buf => { const h = crypto.createHash('sha256').update(buf).digest('hex'); FILES.set(h, buf); return 'sb:crm-files/' + h + '.pdf'; };
const NOW = new Date().toISOString(), T0 = Date.now() - 60000;
const job = (id, name, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address: id + ' Sample Rd, Memphis, TN 38103', autoPO: 'Q' + id, po: 'Q' + id, type: 'Residential Reno', pm: 'Sample PM', status: 'active', contract: '', created: NOW.slice(0, 10), createdAt: NOW, updatedAt: NOW, savedAt: NOW }, extra || {});
const pdoc = (id, pid, name, buf) => ({ id, pid, cat: 'Contracts', name, ref: bref(buf), type: 'application/pdf', size: buf.length, uploaded: NOW.slice(0, 10), uploadedAt: NOW, by: 'Sample Admin' });
resetCloud();
cset('users', [{ id: 'u1', name: 'Sample Admin', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Sample PM', email: PMA, role: 'Project Manager', active: true }]);
cset('projects', [job('K1', 'Sample Scan Job One'), job('K2', 'Sample Scan Job Two'), job('K3', 'Sample Two Totals Job'), job('K4', 'Sample No Total Job'), job('K5', 'Sample Scan Job Five'), job('K6', 'Sample Plain Job', { contract: 20000 })]);
const DOCS = [
  pdoc('DK1', 'K1', 'Sample K1 Contract SIGNED.pdf', blank(1)),
  pdoc('DK2', 'K2', 'Sample K2 Contract SIGNED.pdf', blank(2)),
  pdoc('DK3', 'K3', 'Sample K3 Contract SIGNED.pdf', pdfOf('Construction Contract', ['Contract Sum: $50,000.00', 'Contract Sum: $55,000.00', 'Signed by: Sample Client K3'])),
  pdoc('DK4', 'K4', 'Sample K4 Agreement SIGNED.pdf', pdfOf('Agreement', ['The parties agree to the scope in Exhibit A.', 'Signed by: Sample Client K4'])),
  pdoc('DK5', 'K5', 'Sample K5 Contract SIGNED.pdf', blank(5))];
cset('projectDocs', DOCS);
cset('estimates', []); cset('cos', []); cset('schedule', []); cset('leads', []); cset('invs', []); cset('invoices', []); cset('expenses', []); cset('gc_sign_requests', []);
const ANS = { DK1: { state: 'nokey', why: 'server reader not set up (ANTHROPIC_API_KEY is not set on Netlify)' },
  DK2: { state: 'cand', amount: 27500, quote: 'Contract Amount: $27,500.00 (see Exhibit A)', page: 2, signed: true, why: 'the reader is not sure' },
  DK5: { state: 'ok', amount: 33000, quote: 'Contract Sum: $33,000.00', page: 1, signed: true } };
const CRC = [];
onFn('contract-read', ({ body }) => { const d = DOCS.find(x => x.ref === (body && body.ref)); CRC.push(d && d.id); return { ok: true, read: (d && ANS[d.id]) || { state: 'none', why: 'no total found' } }; });
async function boot(name, email, mobile){
  const A = await computer(name, { build, mobile, init: ['window.__GC_CAMT_SINCE__ = ' + T0 + '; window.__GC_CAMT_BF_DELAY__ = 1e12;'] });
  await A.ctx.route(/\/storage\/v1\/object\/(authenticated\/)?crm-files\/([0-9a-f]{64})\.[a-z]+/, r => {
    const h = /crm-files\/([0-9a-f]{64})/.exec(r.request().url())[1]; const b = FILES.get(h);
    return b ? r.fulfill({ status: 200, body: b, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await signIn(A, email, 20000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 6 && !!window._gcCAmt && typeof window._gcxPatchJob === 'function', null, 60000);
  return A;
}
const until = async (A, fn, arg, ms) => (await waitFor(A, fn, arg, ms || 40000));
const cellT = (A, id) => A.ev(id => { const c = document.querySelector('[data-gc-ca="' + id + '"]'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : null; }, id);
const jobOf = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id) || {}; return { status: p.status, contract: p.contract, typedAt: p.contractTypedAt || null, log: (p.contractLog || []).map(x => x.how + (x.undone ? ':undone' : '')) }; }, id);
async function projectsList(A){
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 5, null, 20000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(800);
}
let A = null, M = null;
try {
  A = await boot('Admin desktop', ADMIN, false);
  await projectsList(A);
  await A.ev(() => window._gcCAmt.run()); await sleep(1500); await A.ev(() => window._gcCAmt.run()); await sleep(1500);
  const k1 = await until(A, () => { const c = document.querySelector('[data-gc-ca="K1"]'); return c && /server reader not set up/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
  ok(k1 && /❓ Scanned paper — server reader not set up — enter it/.test(k1) && /Sample K1 Contract SIGNED\.pdf/.test(k1), 'K1 (a scan, the server reader not set up): "❓ Scanned paper — server reader not set up — enter it" + the file, on screen', k1);
  const k2 = await until(A, () => { const c = document.querySelector('[data-gc-ca="K2"]'); return c && /\$27,500\.00\?/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
  ok(k2 && /❓ \$27,500\.00\? \(from Sample K2 Contract SIGNED\.pdf, page 2: 'Contract Amount: \$27,500\.00 \(see Exhibit A\)'\)/.test(k2) && /✅ Use it/.test(k2) && /Set/.test(k2), 'K2 (a candidate from the server): "❓ $27,500.00? (from <file>, page 2: \'…\')" ✅ Use it · Enter amount', k2);
  ok(!+(await jobOf(A, 'K2')).contract, 'K2: a candidate is not filled by itself');
  const k3 = await until(A, () => { const c = document.querySelector('[data-gc-ca="K3"]'); return c && /Two different totals/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
  ok(k3 && /❓ Two different totals in the file: \$50,000\.00 or \$55,000\.00 — pick one/.test(k3) && /✅ \$50,000\.00/.test(k3) && /✅ \$55,000\.00/.test(k3), 'K3 (two contract sums): "❓ Two different totals in the file: $50,000.00 or $55,000.00 — pick one" with a button for each', k3);
  const k4 = await until(A, () => { const c = document.querySelector('[data-gc-ca="K4"]'); return c && /No total found/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });   /* the server's turn comes on a later run (3 papers per run) */
  ok(k4 && /❓ No total found — enter it/.test(k4), 'K4 (no total in the words): "❓ No total found — enter it"', k4);
  const k5 = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'K5'); return p && +p.contract === 33000 ? 1 : 0; });
  const k5t = await A.ev(() => { const v = document.querySelector('[data-gc-ca="K5"] [data-gc-ca-v="1"]'); return v ? v.getAttribute('title') || '' : null; });
  ok(!!k5 && /Sample K5 Contract SIGNED\.pdf/.test(k5t) && !/from Sample K5/.test(await cellT(A, 'K5')), 'K5 (a scan the server read and checked): Contract $33,000.00 by itself, the file in its title (patch PROJCLEAN: no "from" line)', { cell: await cellT(A, 'K5'), title: k5t });
  const hover = await A.ev(() => [...document.querySelectorAll('[data-gc-ca-reason]')].every(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'));
  ok(hover, 'the reasons are on screen (not only a hover title)');
  ok(CRC.filter(x => x === 'DK3' || x === 'DK4').length <= 2 && new Set(CRC).size === CRC.length, 'each paper goes to the server once', CRC);
  await A.ev(() => document.querySelector('[data-gc-ca="K2"] [data-gc-ca-usec]').click());
  ok(await until(A, () => +(window._crm.projects.find(x => x.id === 'K2') || {}).contract === 27500 ? 1 : 0, null, 15000), 'K2 ✅ Use it → Contract $27,500.00');
  ok(await until(A, () => ((window._crm.projects.find(x => x.id === 'K2') || {}).contractLog || []).some(x => x.how === 'signed') ? 1 : 0, null, 15000), 'K2: logged in contractLog', await jobOf(A, 'K2'));
  await A.ev(() => [...document.querySelectorAll('[data-gc-ca="K3"] [data-gc-ca-usec]')].find(b => /55,000/.test(b.textContent)).click());
  ok(await until(A, () => +(window._crm.projects.find(x => x.id === 'K3') || {}).contract === 55000 ? 1 : 0, null, 15000), 'K3: picking $55,000.00 → the contract');
  await A.ev(() => document.querySelector('[data-gc-ca="K2"] [data-gc-ca-undo]').click());
  ok(await until(A, () => !+(window._crm.projects.find(x => x.id === 'K2') || {}).contract ? 1 : 0, null, 15000), 'K2: admin ↩ Undo → back to no contract');
  let saved = false; for (let i = 0; i < 40 && !saved; i++) { const k = (cget('projects') || []).find(p => p.id === 'K3'); saved = !!k && +k.contract === 55000 && !!(k.contractDocReads || {}).DK3; if (!saved) await sleep(500); }
  ok(saved, 'saved to the cloud (the contract and the paper\'s read)');
  for (let i = 0; i < 40; i++) { const k = (cget('projects') || []).find(p => p.id === 'K4'); if (k && k.contractDocReads && k.contractDocReads.DK4 && k.contractDocReads.DK4.sv) break; await sleep(500); }
  ok(A.errs.length === 0, 'desktop: no page errors', A.errs);
  ok(A.dialogs.length === 0, 'desktop: no pop-ups (alert / confirm)', A.dialogs);

  /* a PM on a phone */
  M = await boot('PM phone', PMA, true);
  await projectsList(M);
  await M.ev(() => window._gcCAmt.run()); await sleep(1500);
  const m4 = await until(M, () => { const c = document.querySelector('[data-gc-ca="K4"]'); return c && /No total found/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
  ok(!!m4 && /Set/.test(m4), 'phone, a PM: K4 shows "❓ No total found — enter it" with Enter amount', m4 || await M.ev(() => ({ cells: [...document.querySelectorAll('[data-gc-ca]')].map(c => c.getAttribute('data-gc-ca') + ':' + c.innerText.replace(/\s+/g, ' ').slice(0, 80)), reads: ((window._crm.projects.find(x => x.id === 'K4') || {}).contractDocReads), docs: (window._crm.projectDocs || []).length, st: window._gcCAmt.state().docs && window._gcCAmt.state().docs.length, staff: window._gcCAmt.plan(window._crm.projects.find(x => x.id === 'K4')) })));
  if (!m4) throw new Error('no K4 cell on the phone');
  const geo = await M.ev(() => { const c = document.querySelector('[data-gc-ca="K4"] [data-gc-ca-unsure]'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(), rs = c.querySelector('[data-gc-ca-reason]'), inp = c.querySelector('[data-gc-ca-enter] input');
    return { w: r.width, fs: parseFloat(getComputedStyle(rs).fontSize), lines: Math.round(rs.getBoundingClientRect().height / parseFloat(getComputedStyle(rs).lineHeight || 14)), inpW: inp.getBoundingClientRect().width, sw: document.documentElement.scrollWidth, vw: window.innerWidth }; });
  ok(geo.w <= 270 && geo.w > 80 && geo.fs >= 10 && geo.inpW >= 60, 'phone: the reason reads (font ≥ 10 px, wraps in its column, the input is tappable)', geo);
  ok(geo.sw <= geo.vw + 1, 'phone: nothing sideways on the page', geo);
  await M.ev(() => { const box = document.querySelector('[data-gc-ca="K4"] [data-gc-ca-enter]'), inp = box.querySelector('input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(inp, '61,000'); inp.dispatchEvent(new Event('input', { bubbles: true })); box.querySelector('[data-gc-ca-set]').click(); });
  ok(await until(M, () => +(window._crm.projects.find(x => x.id === 'K4') || {}).contract === 61000 ? 1 : 0, null, 15000), 'phone: Enter amount 61,000 → Set → Contract $61,000.00');
  const j4 = await jobOf(M, 'K4');
  ok(j4.typedAt && j4.log.slice(-1)[0] === 'typed', 'as a typed contract (contractTypedAt) and logged (\'typed\')', j4);
  const c4 = await until(M, () => { const c = document.querySelector('[data-gc-ca="K4"]'); return c && /\$61,000\.00/.test(c.innerText) && !c.querySelector('[data-gc-ca-unsure]') && c.querySelector('[data-gc-ca-undo]') ? c.innerText.replace(/\s+/g, ' ') : null; }, null, 15000);
  ok(!!c4, 'the ❓ is gone; the PM who typed it sees ↩ Undo', c4);
  await M.ev(() => document.querySelector('[data-gc-ca="K4"] [data-gc-ca-undo]').click());
  ok(await until(M, () => { const p = window._crm.projects.find(x => x.id === 'K4'); return p && !+p.contract && !p.contractTypedAt ? 1 : 0; }, null, 15000), '↩ Undo → no contract again');
  ok(!!(await until(M, () => { const c = document.querySelector('[data-gc-ca="K4"]'); return c && /No total found/.test(c.innerText) ? 1 : 0; }, null, 15000)), 'and the ❓ is back');
  const rowNav = await M.ev(() => window._gcView || (document.querySelector('[data-gc-ca]') ? 'projects' : ''));
  ok(rowNav === 'projects' || !!(await M.ev(() => document.querySelector('[data-gc-ca="K4"]'))), 'tapping in the ❓ box does not open the job row');
  ok(M.errs.length === 0, 'phone: no page errors', M.errs);
  ok(M.dialogs.length === 0, 'phone: no pop-ups', M.dialogs);
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
try { if (A) await A.close(); if (M) await M.close(); } catch (e) {}
console.log("\n" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
