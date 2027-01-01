/* test_PARTKEEP_fn.mjs [repo] — a customer paid part of an invoice that has no "sent" date (patch PARTKEEP, 12/30).
   Before: the CRM's own invoice check, minutes later and with nobody touching it, called it "draft" again. A draft is not counted as owed, so what was
   left to pay disappeared; one screen said DRAFT, the other PARTIAL. Now it stays "partial" and no sent date is made up.
   A draft without money, one marked sent, a void one and a paid one come out as before. Made-up numbers. */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.'), h = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const n0 = h.lastIndexOf('<script', h.indexOf('window._gcNormalizeInvoice = function')), n1 = h.indexOf('>', n0) + 1, src = h.slice(n1, h.indexOf('</script>', n1));
const st = new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : st, apply: () => st, set: () => true });
const world = core => { const w = { console: { log() {}, warn() {} }, setTimeout() {}, setInterval() {}, Date, document: st, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, _crm: { projects: [], invoices: [] } };
  w.GCSentProof = require(path.join(R, 'sentproof-core.js')); if (core) w.GCOneSrc = require(path.join(R, 'onesource-core.js')); w.window = w; vm.createContext(w); try { vm.runInContext(src, w); } catch (e) {} return w; };
let n = 0, bad = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x).slice(0, 300))); };
const day = k => new Date(Date.now() - k * 864e5).toISOString().slice(0, 10), pay = [{ id: 'A', amount: 500, date: day(2), method: 'Check' }];
const mk = o => Object.assign({ id: 'I1', pid: 'P1', type: 'client', amt: 2000, date: day(5), dueDate: day(-10), createdAt: day(5) + 'T12:00:00Z' }, o);
for (const core of [false, true]) { const w = world(core), run = o => { const i = mk(o); for (let k = 0; k < 3; k++) w._gcNormalizeInvoice(i); return i; }, t = core ? ' (with the payment rule)' : '';
  let i = run({ status: 'partial', payments: pay, amountPaid: 500, partialPaid: 500, openBalance: 1500 }); ok(i.status === 'partial', 'part paid, no sent date: stays partial' + t, i); ok(!i.sentDate, 'no sent date is made up' + t, i); ok(i.openBalance === 1500 && i.amountPaid === 500, 'what is paid and left is not touched' + t, i);
  i = run({ status: 'partial', amountPaid: 500 }); ok(i.status === 'partial', 'the same with only the paid amount written' + t, i);
  i = run({ status: 'partial', payments: pay.map(x => Object.assign({}, x, { status: 'voided', voided: true })) }); ok(i.status === 'draft', 'the only payment was voided and nobody sent it: draft, as before' + t, i);
  i = run({ status: 'partial' }); ok(i.status === 'draft', '"partial" without any money and never sent: draft, as before' + t, i);
  i = run({ status: 'draft' }); ok(i.status === 'draft' && !i.sentDate, 'a draft stays a draft' + t, i);
  i = run({ status: 'draft', payments: pay, amountPaid: 500 }); ok(i.status === 'draft', 'a person’s own "draft" is not changed' + t, i);
  i = run({ status: 'sent' }); ok(i.status === 'sent' && !!i.sentDate, 'marked sent: sent, as before' + t, i);
  i = run({ status: 'void', payments: pay, amountPaid: 500 }); ok(i.status === 'void', 'void stays void' + t, i);
  i = run({ status: 'partial', sentDate: day(4), payments: pay, amountPaid: 500 }); ok(i.status === 'partial', 'sent and part paid: partial, as before' + t, i); }
console.log('PARTKEEP ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
