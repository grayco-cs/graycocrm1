/* A draft customer invoice (made today, nobody pressed Send) after the page's own passes: still a draft, no sent date, no due date.
   Before: "fill in client and PO" gave it its invoice date as sent date, and the invoice check then called it Sent. */
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const i = h.indexOf('Backfill client + PO on client invoices'), a = h.indexOf('(function(){', i), b = h.indexOf('</script>', a); if (i < 0) throw new Error('not found');
const CODE = h.slice(a, b);
let n = 0, bad = 0; const ok = (c, l, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + l + (c ? '' : ' ' + JSON.stringify(x))); };
const run = inv => { let list = [inv]; const w = { _setInvoices: v => { list = typeof v === 'function' ? v(list) : v; }, console: { log() {}, warn() {} }, setTimeout() {}, setInterval() {} };
  w._crm = { projects: [{ id: 'J', name: 'Sample Porch', client: 'Sample Customer', autoPO: 'N1' }], get invoices() { return list; } }; w.window = w; vm.createContext(w); vm.runInContext(CODE, w); w._gcBackfillInvoiceClientPO(); return list[0]; };
const inv = o => Object.assign({ id: 'I1', pid: 'J', type: 'client', amt: 1200, status: 'draft', date: '2026-12-24' }, o);
for (const st of ['draft', 'pending', 'pm_review']) { const r = run(inv({ status: st })); ok(!r.sentDate && !r.due && r.client === 'Sample Customer' && r.po === 'N1', `"${st}": the client and PO are filled in, no sent date, no due date`, r); }
{ const r = run(inv({ coWait: true })); ok(!r.sentDate && !r.due, 'waiting for change-order work: no dates', r); }
{ const r = run(inv({ status: 'sent' })); ok(r.sentDate === '2026-12-24' && !!r.due, 'an older sent invoice without dates: filled in as before', r); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
