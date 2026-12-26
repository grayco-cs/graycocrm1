// test_CHKCENTS_fn.mjs <build-dir> — a check is written from the screen: the screen shows the cents. Made-up data.
import { page, world, tally, el } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok;
const q = [{ id: 'C1', dir: 'out', emp: 'Made Up Electric', amount: 1234.56, type: 'sub', jobId: 'J1', status: 'entered', enteredBy: 'Office' }, { id: 'C2', dir: 'out', emp: 'Made Up PM', amount: 9000.5, type: 'commission', jobId: 'J1', status: 'entered' }];
const mk = () => { const w = world(P, { projects: [{ id: 'J1', name: 'Made-up job', contract: 50000 }], users: [{ name: 'Made Up Admin', role: 'Admin', email: 'a@example.test' }], store: { grayco_user: 'a@example.test', gc_check_queue: JSON.stringify(q) } });
  const pp = () => null; Object.assign(pp, { check: c => ({ amount: c.amount, done: false }), paid: () => false, draftAmount: (i, a) => a, asks: () => [], askBtn: () => '', forBill: () => false, line: () => '', html: () => '', box: () => '', stale: () => '', find: () => null }); w._gcPartPaid = pp; return w; };
const html = w => w.__made.map(e => e.innerHTML).join('\n');
{ const w = mk(); w.run(P.block('GrayCo Check Approval')); w._gcOpenCheckApprovals(); const h = html(w); ok(h.includes('$1,234.56') && !/\$1,235(?![.\d])/.test(h), '1 Checks to write: $1,234.56, not $1,235', (h.match(/\$[\d,.]+/g) || []).join(' ')); }
{ const w = mk(); w.run(P.block('GrayCo Owner Financials')); w._gcOpenOwnerFinancials(); const h = html(w); ok(h.includes('$1,234.56') || h.includes('$9,000.50'), '2 Financials, Checks to be made: with cents', (h.match(/\$[\d,.]+/g) || []).join(' ')); }
for (const t of ['GrayCo Record a Check', 'GrayCo Sub Payment Chain']) { const w = mk(); ok(w.run(P.block(t).split('\n').filter(l => /^  function money\(n\)/.test(l))[0] + '; money(1234.56) + " " + money(null) + " " + money("8500")') === '$1,234.56 $0.00 $8,500.00', '3 ' + t + ': cents'); }
T.end();
