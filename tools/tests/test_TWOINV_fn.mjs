/* A sub e-mails several invoices in ONE e-mail: each one is entered. A real double stays once, a waiver or a second copy makes no bill.
   Real code (netlify/functions/_lib/money-mail.js + subinv.js), made-up people, no network.
   run: TZ=America/Chicago node tools/tests/test_TWOINV_fn.mjs */
import { createRequire } from 'module'; import crypto from 'crypto'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = async u => { throw new Error('no network ' + u); };
const MM = require(R + '/netlify/functions/_lib/money-mail.js');
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
let L = [], CRM = {};
const crm0 = () => ({ projects: [{ id: 'P1', name: 'Oak St roof', client: 'Ann Lake', address: '12 Oak St, Memphis TN 38104', status: 'Active', autoPO: 'K101' }, { id: 'P2', name: 'Elm St roof', client: 'Bob Hill', address: '44 Elm St, Memphis TN 38111', status: 'Active', autoPO: 'K102' }],
  subs: [{ id: 'S1', name: 'Sample Roofing LLC', email: 'pay@sampleroof.test', isSub: true }], vendors: [], invs: [], invoices: [], expenses: [] });
const deps = () => ({ storeFile: async (b, t, nm) => { const h = crypto.createHash('sha256').update(b).digest('hex'); return { stored: true, ref: 'sb:crm-files/' + h + '.x', hash: h }; },
  kvListRead: async () => ({ list: JSON.parse(JSON.stringify(L)) }), kvListUpdate: async (k, f) => { if (k !== MM.KEY) return { ok: true }; const r = f(JSON.parse(JSON.stringify(L))); if (r) L = r.list; return { ok: true, unchanged: !r }; },
  crmData: async () => CRM, doneRead: async () => ({}), ai: null, poGuard: async () => {}, via: 'invoices@' });
const pdf = lines => { const st = 'BT /F1 12 Tf 50 750 Td ' + lines.map(l => '(' + l.replace(/[()]/g, '') + ') Tj 0 -16 Td ').join('') + 'ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ' + st.length + '>>stream\n' + st + '\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF', 'latin1'); };
const inv = (no, po, ad, t) => pdf(['Sample Roofing LLC', 'INVOICE', 'Invoice #: ' + no, 'Date: 12/28/2026', 'Bill To: GrayCo Construction Services', 'Job Address: ' + ad, 'PO #: ' + po, 'Labor', 'Total Due: $' + t]);
const f = (name, type, buf) => ({ name, type, size: buf.length, buf }), P = (name, b) => f(name, 'application/pdf', b);
const mail = (id, sub, files) => ({ id, messageId: '<' + id + '@x>', from: { email: 'pay@sampleroof.test', name: 'Sample Roofing LLC' }, to: [{ email: 'invoices@grayco-cs.com' }], cc: [], subject: sub, text: 'Please see attached. Thanks', date: '2026-12-28T15:00:00Z', files, headers: {} });
const A = P('inv501.pdf', inv('501', 'K101', '12 Oak St, Memphis TN 38104', '1,200.00')), B = P('inv502.pdf', inv('502', 'K102', '44 Elm St, Memphis TN 38111', '3,400.00'));
const row = no => L.filter(x => x.si && x.si.read && x.si.read.invoiceNumber === no);
const start = () => { L = []; CRM = crm0(); };

start(); let m = mail('c', 'Invoices 501 and 502', [A, B]);
await MM.fromEmail(m, 'sub_invoice', deps());
ok(L.length === 2 && row('501').length === 1 && row('502').length === 1, 'one e-mail, two invoices: two records', L.map(x => x.si && x.si.read && x.si.read.invoiceNumber));
const a = row('501')[0] || {}, b = row('502')[0] || {};
ok(a.si && a.si.read.total === 1200 && b.si && b.si.read.total === 3400, 'each with its own amount');
ok(a.si && a.si.job && a.si.job.pid === 'P1' && b.si && b.si.job && b.si.job.pid === 'P2', 'each on its own job', [a.si && a.si.job, b.si && b.si.job]);
ok((a.files || []).length === 1 && (b.files || []).length === 1 && b.files[0].name === 'inv502.pdf', 'each opens its own paper');
ok(L.every(x => /^MM-[0-9a-f]{8,40}$/.test(x.id)) && L.length === new Set(L.map(x => x.id)).size, 'both numbers can be booked / set aside from the screen', L.map(x => x.id));
await MM.fromEmail(m, 'sub_invoice', deps()); ok(L.length === 2, 'the same e-mail once more: still two', L.length);
await MM.fromEmail(mail('c2', 'Invoices 501 and 502', [A, B]), 'sub_invoice', deps());
ok(L.filter(x => x.si && x.si.route === 'book').length <= 2, 'sent again as a new e-mail: nothing is booked twice', L.map(x => [x.si.read.invoiceNumber, x.si.route]));
await MM.fromEmail(mail('c3', 'Invoice 502', [B]), 'sub_invoice', deps());
ok(row('502').filter(x => x.si.route === 'book').length <= 1, 'the second invoice alone, already entered: a person is asked, not booked again', row('502').map(x => x.si.route));

/* a record from before: both papers on it, only 501 was read */
start(); CRM.subs = crm0().subs; await MM.fromEmail(mail('d', 'Invoice 501', [A]), 'sub_invoice', deps());
const h = crypto.createHash('sha256').update(B.buf).digest('hex'); L[0].files.push({ name: B.name, type: B.type, size: B.size, ref: 'sb:crm-files/' + h + '.x', hash: h });
await MM.fromEmail(mail('d2', 'Invoice 502 again', [B]), 'sub_invoice', deps());
ok(row('502').length === 1 && row('502')[0].si.route !== 'dup', 'the sub sends the forgotten second invoice again: it comes in as new', row('502').map(x => [x.si.route, x.si.why]));

start(); await MM.fromEmail(mail('e', 'Invoice 501', [A, P('Lien waiver 501.pdf', pdf(['CONDITIONAL LIEN WAIVER', 'Invoice #: 501', 'Amount: $1,200.00', 'Signed by Sample Roofing LLC'])), P('W-9.pdf', pdf(['Form W-9 Request for Taxpayer', 'Sample Roofing LLC, made up for this test only']))]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.route === 'book' && !L[0].si.more && L[0].files.length === 3, 'an invoice with a waiver and a W-9: one record, booked as before', L.map(x => [x.si.route, x.si.why]));
start(); await MM.fromEmail(mail('g', 'Invoice 501', [A, P('inv501 copy.pdf', inv('501', 'K101', '12 Oak St, Memphis TN 38104', '1,200.00') )]), 'sub_invoice', deps());
ok(L.length === 1, 'the same invoice twice in one e-mail: one record', L.length);
start(); await MM.fromEmail(mail('h', 'Invoices', [A, P('invoice 502 scan.pdf', Buffer.from('%PDF-1.4\n% a picture only\n%%EOF'))]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.route === 'match' && /1 more invoice may be in this e-mail: invoice 502 scan\.pdf/.test(L[0].si.why), 'a second invoice that cannot be read here: a person is told, nothing books by itself', L.map(x => [x.si.route, x.si.why]));
const jpg = f('image001.png', 'image/png', Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(6000, 7)]));
start(); await MM.fromEmail(mail('k', 'Invoice 501', [jpg, A]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.route === 'book', 'an invoice with a signature logo: booked as before', L.map(x => [x.si.route, x.si.why]));
start(); await MM.fromEmail(mail('r', 'Receipts', [P('r1.pdf', inv('R1', 'K101', '12 Oak St, Memphis TN 38104', '88.10')), P('r2.pdf', inv('R2', 'K102', '44 Elm St, Memphis TN 38111', '91.55'))]), 'receipt', deps());
ok(L.length === 2 && L.map(x => x.si && x.si.read && x.si.read.total).sort().join() === '88.1,91.55', 'two receipts in one e-mail: two records', L.map(x => x.si && x.si.read && x.si.read.total));
/* another company's paper with the sub's invoice: backup, never a second bill to the sub; not sure → a person */
const abc = (name, to, t) => P(name, pdf(['ABC Supply Co', 'INVOICE', 'Invoice #: 77812', 'Date: 12/20/2026'].concat(to ? ['Sold To:', to, '9 Shop Rd, Memphis TN 38118'] : [], ['PO #: K101', 'Ship To: 12 Oak St, Memphis TN 38104', 'Shingles', 'Total Due: $' + t]))), books = () => L.filter(x => x.si && x.si.route === 'book');
for (const [nm, files] of [['after', [A, abc('ABC 77812.pdf', 'Sample Roofing LLC', '900.00')]], ['before', [abc('invoice 77812.pdf', 'Sample Roofing LLC', '900.00'), P('oak st.pdf', A.buf)]]]) {
  start(); await MM.fromEmail(mail('s' + nm, 'Invoice 501', files), 'sub_invoice', deps());
  ok(L.length === 1 && L[0].si.route === 'book' && L[0].si.read.total === 1200 && L[0].si.read.invoiceNumber === '501' && L[0].files.length === 2, 'a supplier bill sold to the sub (' + nm + ' the invoice): one record of 1,200 with the backup on it', L.map(x => [x.si.read.invoiceNumber, x.si.read.total, x.si.route, x.si.why])); }
start(); await MM.fromEmail(mail('s3', 'Invoice 501', [A, abc('ABC 77812.pdf', '', '900.00')]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.read.total === 1200 && books().length === 1, 'another seller, no name it was sold to: backup', L.map(x => [x.si.read.total, x.si.route, x.si.why]));
start(); await MM.fromEmail(mail('s4', 'Invoice 501', [A, abc('ABC 77812.pdf', 'GrayCo Construction Services', '900.00')]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.read.total === 1200 && L[0].si.route === 'match' && /1 more invoice may be in this e-mail: ABC 77812\.pdf/.test(L[0].si.why), 'another seller billed to GrayCo: a person decides, nothing books', L.map(x => [x.si.read.total, x.si.route, x.si.why]));
start(); await MM.fromEmail(mail('s5', 'Invoice 501', [A, P('inv 9001.pdf', pdf(['Sample Roofing LLC', 'INVOICE', 'Invoice #: 9001', 'Bill To: Some Other Builder', 'Total Due: $700.00']))]), 'sub_invoice', deps());
ok(L.length === 1 && L[0].si.route === 'match' && /inv 9001\.pdf/.test(L[0].si.why), 'the sub\'s own bill to somebody else: a person decides', L.map(x => [x.si.read.total, x.si.route, x.si.why]));
start(); m = mail('s6', 'Two invoices', [A, B, abc('ABC 77812.pdf', 'Sample Roofing LLC', '900.00')]); m.from.name = 'Pat Jones'; await MM.fromEmail(m, 'sub_invoice', deps());
ok(L.length === 2 && books().length === 2 && L.reduce((t, x) => t + x.si.read.total, 0) === 4600, 'two real invoices and one backup, sent by a person\'s name: two records', L.map(x => [x.si.read.invoiceNumber, x.si.route, x.si.why]));
const two = (no, po, ad, t) => pdf(['INVOICE', 'Sample Roofing LLC', '5 Shop Rd, Memphis TN 38118', 'Bill To     Ship To', 'GrayCo Construction Services   ' + ad, 'Invoice #: ' + no, 'PO #: ' + po, 'Total Due: $' + t]);
start(); m = mail('s7', 'Two invoices', [P('a.pdf', two('601', 'K101', '12 Oak St, Memphis TN 38104', '1,000.00')), P('b.pdf', two('602', 'K102', '44 Elm St, Memphis TN 38111', '2,000.00'))]); m.from.name = 'Pat Jones'; await MM.fromEmail(m, 'sub_invoice', deps());
ok(L.length === 2 && row('601').length === 1 && row('602').length === 1, 'Bill To and Ship To side by side: still two records', L.map(x => [x.si.read.invoiceNumber, x.si.route, x.si.why]));
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
