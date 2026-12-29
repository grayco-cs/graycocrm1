// test_BILLPO_fn.mjs <repo folder> — owner 12/28: a small job was billed twice: he typed the invoice, then the automatic final one came.
// The final-invoice card waits in Approvals, somebody types an invoice by hand meanwhile, then the card is approved. Made-up data only.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module';
const R = path.resolve(process.argv[2] || '.'), require = createRequire(import.meta.url), h = fs.readFileSync(R + '/index.html', 'utf8');
let p = 0, f = 0; const ok = (c, m, i) => { c ? p++ : f++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const a = h.indexOf('function srvRec(list, id)'), b = h.indexOf("  if (a.op === 'set_billing')", a), core = require(R + '/moneystrip.js');
function run(typed, amt, contract){
  const job = { id: 'J1', name: 'Demo repair', autoPO: 'G-1001', contract: contract || 1500 }; let list = typed, sent = 0, asked = 0;
  const W = { _crm: { projects: [job], invoices: list, changeOrders: [] }, _setInvoices: g => { list = g(list); }, _gcInvSend: { made: i => { sent++; return Object.assign({}, i, { status: 'sent' }); } }, _gcQueueInvoiceApproval: () => { asked++; } };
  W._gcMoneyStrip = { toBill: q => core.toBill(q, W._crm.invoices, W._crm.changeOrders) };
  const x = vm.createContext({ W, T: g => g(), console, srvExpense(){}, srvSched(){}, srvOwnLead(){}, srvPayment(){} }); vm.runInContext(h.slice(a, b) + '\n return null; }\nthis.go = srvApplyOne;', x);
  const r = x.go({ op: 'create_invoice', data: { invoice: { id: 'INV_FIN_J1', pid: 'J1', type: 'client', amt, status: 'draft' } } });
  return { r, made: list.filter(i => i.id === 'INV_FIN_J1')[0], n: list.length, sent, asked };
}
const inv = o => Object.assign({ id: 'h1', pid: 'J1', type: 'client', amt: 1500, status: 'paid' }, o);
let o = run([], 1500); ok(o.made && o.made.amt === 1500 && o.sent === 1, 'nothing typed: the approved card makes the invoice as before', o);
o = run([inv()], 1500); ok(!o.made && o.n === 1 && !o.sent && o.r && o.r.ok, 'typed and paid by hand meanwhile: no second invoice, nothing sent', o);
o = run([inv({ pid: '', po: 'G-1001' })], 1500); ok(!o.made && !o.sent, 'the same when the typed one carries only the PO', o);
o = run([inv({ amt: 500 })], 1500); ok(o.made && o.made.amt === 1000 && o.made.status === 'draft' && !o.sent && o.asked === 1, 'part typed by hand: a draft for the rest, a person sends it', o);
o = run([inv({ status: 'void' })], 1500); ok(o.made && o.made.amt === 1500, 'the typed one was voided: the card counts in full', o);
console.log('BILLPO_fn ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
