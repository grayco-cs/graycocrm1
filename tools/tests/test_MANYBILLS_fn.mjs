/* Audit #23: a sub e-mails several bills in ONE e-mail. The first is booked as always, every other bill gets a record of its own that waits for a person (it never books by itself).
   A supplier's paper sold to the sub is backup; when that is not clear a person is asked. A waiver, a W-9 or a second copy makes no record.
   Real code (netlify/functions/_lib/money-mail.js + subinv.js), made-up people, no network.
   run: TZ=America/Chicago node tools/tests/test_MANYBILLS_fn.mjs <build-dir> */
import { createRequire } from 'module'; import crypto from 'crypto'; import path from 'path';
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.');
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

const books = () => L.filter(x => x.si && x.si.route === 'book'), asks = () => L.filter(x => x.si && x.si.route !== 'book'), brief = () => L.map(x => [x.si.read.invoiceNumber, x.si.read.total, x.si.route, x.si.job && x.si.job.pid, x.si.why]);
start(); let m = mail('c', 'Invoices 501 and 502', [A, B]); await MM.fromEmail(m, 'sub_invoice', deps());
ok(L.length === 2 && row('501').length === 1 && row('502').length === 1, '1 one e-mail, two invoices: two records', brief());
const a = row('501')[0] || {}, b = row('502')[0] || {};
ok(a.si && a.si.read.total === 1200 && a.si.route === 'book' && a.si.job.pid === 'P1', '2 the first is booked on its job as always', brief());
ok(b.si && b.si.read.total === 3400 && b.si.route === 'review' && b.si.job && b.si.job.pid === 'P2' && /more than one bill/.test(b.si.why) && b.si.sub.id === 'S1', '3 the second waits for a person: its own amount, its own job suggested, the sub', b.si);
ok((b.files || []).length === 1 && b.files[0].name === 'inv502.pdf' && (a.files || []).length === 2, '4 it opens its own paper');
ok(L.every(x => /^MM-[0-9a-f]{8,40}$/.test(x.id)) && L.length === new Set(L.map(x => x.id)).size, '5 each has its own number', L.map(x => x.id));
await MM.fromEmail(m, 'sub_invoice', deps()); ok(L.length === 2, '6 the same e-mail once more: still two', brief());
await MM.fromEmail(mail('c2', 'Invoices 501 and 502', [A, B]), 'sub_invoice', deps()); ok(books().length === 1, '7 sent again as a new e-mail: nothing more is booked', brief());
await MM.fromEmail(mail('c3', 'Invoice 502', [B]), 'sub_invoice', deps()); ok(books().length === 1, '8 the second alone: a person is asked, not booked', brief());
start(); await MM.fromEmail(mail('e', 'Invoice 501', [A, P('Lien waiver 501.pdf', pdf(['CONDITIONAL LIEN WAIVER', 'Invoice #: 501', 'Amount: $1,200.00', 'Signed by Sample Roofing LLC'])), P('W-9.pdf', pdf(['Form W-9 Request for Taxpayer', 'Sample Roofing LLC, made up for this test only']))]), 'sub_invoice', deps());
ok(L.length === 1 && books().length === 1 && L[0].files.length === 3, '9 an invoice with a waiver and a W-9: one record, booked as before', brief());
start(); await MM.fromEmail(mail('g', 'Invoice 501', [A, P('inv501 copy.pdf', Buffer.concat([inv('501', 'K101', '12 Oak St, Memphis TN 38104', '1,200.00'), Buffer.from('\n%copy')]))]), 'sub_invoice', deps()); ok(L.length === 1, '10 the same invoice twice: one record', brief());
start(); await MM.fromEmail(mail('h', 'Invoices', [A, P('invoice 502 scan.pdf', Buffer.from('%PDF-1.4\n% a picture only\n%%EOF'))]), 'sub_invoice', deps());
ok(L.length === 2 && books().length === 1 && books()[0].si.read.total === 1200 && /could not be read \(invoice 502 scan\.pdf\)/.test(asks()[0].si.why), '11 a second invoice that is only a picture: a person is told', brief());
const jpg = f('image001.png', 'image/png', Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(6000, 7)]));
start(); await MM.fromEmail(mail('k', 'Invoice 501', [jpg, A, f('IMG_2001.jpg', 'image/jpeg', Buffer.alloc(9000, 5))]), 'sub_invoice', deps()); ok(L.length === 1 && books().length === 1, '12 an invoice with a logo and a job photo: booked as before', brief());
start(); await MM.fromEmail(mail('r', 'Receipts', [P('r1.pdf', inv('R1', 'K101', '12 Oak St, Memphis TN 38104', '88.10')), P('r2.pdf', inv('R2', 'K102', '44 Elm St, Memphis TN 38111', '91.55'))]), 'receipt', deps());
ok(L.length === 2 && books().length <= 1 && L.map(x => x.si.read.total).sort().join() === '88.1,91.55', '13 two receipts in one e-mail: two records', brief());
/* another company's paper beside the sub's invoice */
const abc = (name, sold, t = '900.00', top = 'ABC Supply Co') => P(name, pdf([top, 'INVOICE', 'Invoice #: 77812', 'Date: 12/20/2026'].concat(sold, ['PO #: K101', 'Ship To: 12 Oak St, Memphis TN 38104', 'Shingles', 'Total Due: $' + t])));
const own = (nm, l) => { ok(books().length <= 1 && books().every(x => x.si.read.invoiceNumber === '501' && x.si.read.total === 1200), nm + ': only 501 for 1,200 can book', brief()); if (l) ok(L.length === l, nm + ': ' + (l === 1 ? 'backup, no second record' : 'a person is asked'), brief()); };
for (const [nm, files] of [['14 after', [A, abc('ABC 77812.pdf', ['Sold To:', 'Sample Roofing LLC', '9 Shop Rd, Memphis TN 38118'])]], ['15 before', [abc('invoice 77812.pdf', ['Sold To: Sample Roofing LLC']), P('oak st.pdf', A.buf)]]]) { start(); await MM.fromEmail(mail('s' + nm, 'Invoice 501', files), 'sub_invoice', deps()); own(nm + ', sold to the sub', 1); ok(books().length === 1 && L[0].files.length === 2 && /77812/.test((L[0].backup || []).join()), nm + ': 501 is booked and keeps the backup', brief()); }
let i0 = 16; for (const [nm, sold] of [['Customer #', ['Customer #: 4410 Sample Roofing LLC']], ['Account Name', ['Account Name: Sample Roofing LLC']], ['To:', ['To: Sample Roofing LLC']], ['Ordered by', ['Ordered by: Sample Roofing LLC']], ['nobody named', []], ['GrayCo named', ['Sold To: GrayCo Construction Services', 'Ordered by: Sample Roofing LLC']], ['the sub only at the bottom', ['Pickup', 'Truck 4', 'Will call', 'Sample Roofing LLC']]])
  for (const first of [0, 1]) { start(); const x = abc(first ? 'invoice 77812.pdf' : 'ABC 77812.pdf', sold), y = first ? P('oak st.pdf', A.buf) : A; await MM.fromEmail(mail('t' + i0, 'Invoice 501', first ? [x, y] : [y, x]), 'sub_invoice', deps()); own(i0++ + ' another firm, ' + nm + (first ? ', read first' : '')); ok(L.length === 1 ? !!L[0].backup : L.length === 2, '   it is backup or a person is asked', brief()); if (/nobody|GrayCo/.test(nm)) ok(L.length === 2, '   and here a person IS asked', brief()); }
start(); await MM.fromEmail(mail('u', 'Invoice 501', [A, abc('ABC 77812.pdf', ['Sold To: Sample Roofing LLC'], '900.00', '4400 Lamar Ave')]), 'sub_invoice', deps()); own('30 no company at the top (a guess)', 2);
start(); await MM.fromEmail(mail('s5', 'Invoice 501', [A, P('inv 9001.pdf', pdf(['Sample Roofing LLC', 'INVOICE', 'Invoice #: 9001', 'Bill To: Some Other Builder', 'Total Due: $700.00']))]), 'sub_invoice', deps()); own('31 the sub\'s own bill to somebody else', 2);
start(); m = mail('s6', 'Two invoices', [A, B, abc('ABC 77812.pdf', ['Sold To:', 'Sample Roofing LLC'])]); m.from.name = 'Pat Jones'; await MM.fromEmail(m, 'sub_invoice', deps()); ok(L.length === 2 && books().length === 1 && L.reduce((t, x) => t + x.si.read.total, 0) === 4600, '32 two invoices and one backup, sent under a person\'s name: two records', brief());
const two = (no, po, ad, t) => pdf(['INVOICE', 'Sample Roofing LLC', '5 Shop Rd, Memphis TN 38118', 'Bill To     Ship To', 'GrayCo Construction Services   ' + ad, 'Invoice #: ' + no, 'PO #: ' + po, 'Total Due: $' + t]);
start(); m = mail('s7', 'Two invoices', [P('a.pdf', two('601', 'K101', '12 Oak St, Memphis TN 38104', '1,000.00')), P('b.pdf', two('602', 'K102', '44 Elm St, Memphis TN 38111', '2,000.00'))]); m.from.name = 'Pat Jones'; await MM.fromEmail(m, 'sub_invoice', deps()); ok(L.length === 2 && row('601').length === 1 && row('602').length === 1 && books().length === 1, '33 Bill To and Ship To side by side: two records', brief());
/* a bill whose company name is only a picture (logo): never thrown away as backup */
start(); await MM.fromEmail(mail('v', 'Invoice 501', [A, P('b503.pdf', pdf(['INVOICE', 'Customer: Bob Hill', '44 Elm St, Memphis TN 38111', 'Sample Roofing LLC', 'Invoice #: 503', 'Total Due: $650.00']))]), 'sub_invoice', deps()); own('34 the sub\'s bill with a picture logo', 2);
/* already in the CRM by hand */
start(); CRM.invs = [{ id: 'I9', type: 'sub', sub: 'Sample Roofing LLC', subId: 'S1', invNum: '502', amt: 3400, pid: 'P2', status: 'approved' }]; await MM.fromEmail(mail('w', 'Two', [A, B]), 'sub_invoice', deps()); ok(row('502').length === 1 && row('502')[0].si.route === 'dup', '35 the second was typed by hand already: it says so', brief());
/* a supplier's e-mail with two bills */
start(); CRM.vendors = [{ id: 'V1', name: 'ABC Supply Co', email: 'ar@abc.test', isSub: false }]; m = mail('y', 'Your invoices', [abc('a.pdf', ['Sold To: GrayCo Construction Services']), P('b.pdf', pdf(['ABC Supply Co', 'INVOICE', 'Invoice #: 77813', 'Sold To: GrayCo Construction Services', 'PO #: K102', 'Shingles', 'Total Due: $410.00']))]); m.from = { email: 'ar@abc.test', name: 'ABC Supply Co' }; await MM.fromEmail(m, 'sub_invoice', deps()); ok(L.length === 2 && books().length <= 1 && L.every(x => x.si.payee === 'supplier'), '36 a supplier\'s e-mail with two bills: two records, one waits', brief());
/* the page: nothing there books a record that waits like this by itself */
{ const h = require('fs').readFileSync(R + '/index.html', 'utf8'); ok(/if \(si\.route === 'match'\) \{ var nj = poRulePid/.test(h) && /if \(!\(si\.route === 'match' \|\| \(si\.route === 'book' && held === 'match'\)\)\) return false;/.test(h) && /if \(si\.route !== 'book' \|\| !si\.job \|\| !proj\(si\.job\.pid\)\) return;/.test(h), '37 the page books only "book" and, by rule, "match": never "review"'); }
console.log(bad ? 'MANYBILLS ' + bad + ' of ' + n + ' FAILED' : 'MANYBILLS all ok ' + n); process.exit(bad ? 1 : 0);
