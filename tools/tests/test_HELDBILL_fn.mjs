/* HELDBILL (owner 12/28, about two bills that came by e-mail: "I'm not sure these got into our CRM or not"): mail to invoices@ / receipts@ from a
   sender the CRM does not know was held where only Security showed it. An Admin sees it with the e-mailed invoices, presses "Let it in", and it goes
   on the normal way to the bills to approve. Mail held for a real danger is not offered. Nobody is written to.
   Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_HELDBILL_fn.mjs [root]   (made-up data, no network) */
import path from 'path'; import zlib from 'zlib';
import { world, quiet } from './mailsafe_world.mjs';
const root = path.resolve(process.argv[2] || process.cwd()), say = quiet(), w = world(root, { at: '2026-12-22T17:00:00Z' }), B = w.B(), MG = w.req(w.W + '_lib/mailguard.js'); MG._reset();
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; say((c ? 'ok   ' : 'FAIL ') + t + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); return !!c; };
w.put('users', [{ id: 'U1', name: 'Olive Owner', email: 'boss@grayco-cs.com', role: 'Admin', active: true }]);
w.put('projects', [{ id: 'P1', name: 'Sample Porch', client: 'Nora Newcomb', autoPO: 'A101', status: 'active', pm: 'Demo Pm' }]);
function pdf(lines){
  const content = 'BT /F1 11 Tf 50 750 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/([()\\])/g, '\\$1') + ') Tj').join(' ') + ' ET';
  const comp = zlib.deflateSync(Buffer.from(content, 'latin1'));
  return Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + comp.length + '/Filter/FlateDecode>>\nstream\n', 'latin1'), comp, Buffer.from('\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF', 'latin1')]);
}
const paper = (no, amt) => ({ name: 'invoice-' + no + '.pdf', type: 'application/pdf', buf: pdf(['New Roofer Co', 'INVOICE', 'Invoice # ' + no, 'Invoice Date: 12/20/2026', 'PO: A101', 'Bill To: GrayCo Construction Services', 'Roof repair', 'Total Due: $' + amt]) });
const money = () => w.get('gc_mail_money') || [], NEW1 = 'office@new-roofer.example', NEW2 = 'store@new-store.example', BADG = 'boss@grayco-cs.com';
const send = async (from, box, subj, text, files, h) => { const r = await w.send(w.mail(from, box + '@grayco-cs.com', subj, text, files || [], h ? { headers: h } : {})); await w.idle(); return r; };
const list = async (q, who) => { const r = await B.handler({ httpMethod: 'GET', headers: { authorization: who || 'Bearer admin' }, queryStringParameters: q, body: '' }); return { status: r.statusCode, body: JSON.parse(r.body || '{}') }; };
/* the owner's two bills: from people the CRM has not met */
await send(NEW1, 'invoices', 'Invoice 5521 for Sample Porch', 'Invoice 5521. PO A101. Amount due $1,840.00', [paper('5521', '1,840.00')]);
await send(NEW2, 'receipts', 'Your receipt 77', 'Receipt 77. Total $64.10', []);
await send(NEW1, 'bids', 'Bid for something', 'Our bid is $900.00', []);
/* a forged GrayCo sender: a real danger, not only "new" */
await send(BADG, 'invoices', 'Pay this now', 'Invoice 9. Amount due $9,999.00', [w.pdf('forged')], { 'authentication-results': 'mx; spf=fail; dkim=none; dmarc=fail header.from=grayco-cs.com' });
ok(!money().length, 'they are held, not in the bills yet', money().map(x => x.subject));
const Q = () => (w.get('mg_quarantine', 'gc_guard_kv') || w.get('mg_quarantine') || []);
const before = w.out.length;
let r = await list({ moneymail: '1' }), h = r.body.heldBills || [];
ok(r.status === 200 && h.length === 2, 'an Admin gets both held bills with the e-mailed invoices', r.body.heldBills);
const a = h.find(x => /5521/.test(x.subject)) || {}, b = h.find(x => /receipt 77/i.test(x.subject)) || {};
ok(a.from === NEW1 && a.box === 'invoices' && !!a.at && a.files === 1, 'who, which box, when, and that it has a file', a); ok(b.from === NEW2 && b.box === 'receipts' && !b.files, 'the receipt has no file', b);
ok(!h.some(x => /Pay this now|Bid for/.test(x.subject)), 'a forged sender or a bid is not offered here', h); ok(!JSON.stringify(h).includes('evt'), 'the raw e-mail stays on the server');
{ const iv = await list({ invmail: '1' }); ok((iv.body.heldBills || []).length === 2, 'the same two are with "Possible invoices from e-mail"', [iv.status, Object.keys(iv.body)]); }
w.put('users', [{ id: 'U1', name: 'Olive Owner', email: 'boss@grayco-cs.com', role: 'Office', active: true }]);
{ const f = globalThis.fetch; globalThis.fetch = async (u, i) => /gc_staff\?/.test(String(u)) ? new Response(JSON.stringify([{ email: 'boss@grayco-cs.com', role: 'office', active: true }]), { status: 200 }) : f(u, i);
  const o = await list({ moneymail: '1' }); ok(o.status === 200 && o.body.heldBills === undefined, 'the office reads the invoices as before, letting a new sender in stays with Admins', [o.status, o.body.heldBills]);
  const G = w.req(w.W + 'mailguard.js'), no = await G.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer admin' }, queryStringParameters: {}, body: JSON.stringify({ op: 'approve', id: a.id }) }); ok(no.statusCode === 403, '… and is refused on the server too', no.statusCode); globalThis.fetch = f; }
w.put('users', [{ id: 'U1', name: 'Olive Owner', email: 'boss@grayco-cs.com', role: 'Admin', active: true }]);
/* the two buttons */
const G = w.req(w.W + 'mailguard.js'), press = async body => { const x = await G.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer admin' }, queryStringParameters: {}, body: JSON.stringify(body) }); await w.idle(); return { status: x.statusCode, body: JSON.parse(x.body || '{}') }; };
r = await press({ op: 'approve', id: a.id }); ok(r.status === 200 && r.body.ok, '"Let it in" is taken', r);
const m = money().find(x => /5521/.test(JSON.stringify(x))); ok(money().length === 1 && !!m, 'the bill is with the bills to approve, once', money().length);
ok(!!m && ((m.si || {}).job || {}).pid === 'P1' && m.si.read.total === 1840 && !!(m.si.file || {}).ref && m.si.route === 'match', '… on its job, with the amount and its file, waiting for a person to say which sub it is', m && { r: m.si.route, w: m.si.why, job: m.si.job });
r = await press({ op: 'approve', id: a.id }); ok(!r.body.ok && money().length === 1, 'pressed again: nothing twice', [r.body, money().length]);
r = await press({ op: 'archive', id: b.id }); ok(r.body.ok && money().length === 1 && Q().some(x => x.id === b.id && x.status === 'archived'), '"Not a bill": put away, still kept', r);
r = await list({ moneymail: '1' }); ok(r.body.heldBills && !r.body.heldBills.length, 'nothing waits any more', r.body.heldBills);
await send(NEW1, 'invoices', 'Invoice 5522 for Sample Porch', 'Invoice 5522. PO A101. Amount due $210.00', [paper('5522', '210.00')]); ok(money().length === 2, 'the next bill from that sender comes straight in', money().length);
/* a sub the CRM knows, writing from a new address: held once, let in, then it is a bill to approve like any other */
await send('pat.sample@home-mail.example', 'invoices', 'Invoice 88 Sample Drywall LLC', 'Sample Drywall LLC invoice 88. PO A101. Amount due $950.00', [{ name: 'invoice-88.pdf', type: 'application/pdf', buf: pdf(['Sample Drywall LLC', 'INVOICE', 'Invoice # 88', 'Invoice Date: 12/20/2026', 'PO: A101', 'Bill To: GrayCo Construction Services', 'Drywall', 'Total Due: $950.00']) }]);
r = await list({ moneymail: '1' }); const c = (r.body.heldBills || [])[0]; ok(!!c && /88/.test(c.subject) && money().length === 2, 'a known sub from a new address is held and shown', r.body.heldBills);
if (c) await press({ op: 'approve', id: c.id }); const k = money().find(x => /Invoice 88/.test(x.subject)); ok(!!k && k.si.route === 'book' && k.si.sub && k.si.sub.name === 'Sample Drywall LLC' && k.si.job.pid === 'P1' && k.si.read.total === 950, '… let in, it is a bill to approve: the sub, the job and the amount are there', k && { r: k.si.route, w: k.si.why, sub: k.si.sub });
ok(!w.out.slice(before).some(x => /twilio|resend|push|onesignal|fcm/i.test(x[1])), 'no text, e-mail or push to anyone', w.out.slice(before).map(x => x[1]));
say((bad ? bad + ' FAILED of ' : 'all ok, ') + n); process.exit(bad ? 1 : 0);
