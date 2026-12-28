// test_ACCTWEEK_fn.mjs <build-dir> — the first week of January in accounting: a Net 30 bill due that week, payroll of the week typed by
// hand with check numbers, a statement for one of two customers with the same name. Made-up data.
import path from 'path'; import { createRequire } from 'module'; import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok, PD = createRequire(import.meta.url)(path.join(P.dir, 'netlify/functions/_lib/paydate.js'));
/* 1 Net 30 */
{ const bills = [{ id: 'B1', type: 'supplier', sub: 'Sample Supply', amt: 800, status: 'approved', recvDate: '2026-12-01', pid: 'J1' }, { id: 'B2', type: 'supplier', sub: 'Sample Supply', amt: 300, status: 'approved', recvDate: '2026-12-01', payDate: '2027-01-01', payDateOverride: '2027-01-01', pid: 'J1' },
    { id: 'B3', type: 'supplier', sub: 'Other Supply', amt: 200, status: 'approved', recvDate: '2026-12-08', pid: 'J1' }];
  const w = world(P, { invoices: bills, projects: [{ id: 'J1', name: 'Sample job' }], day: '2026-12-29' }); w._gcPayDateAdjust = PD.adjust; w._crm.vendors = []; w._crm.subs = []; w._crm.customers = [];
  w.__GC_ROLE__ = 'admin'; const src = P.L.findIndex(x => x.startsWith('function weekPayDay(due)')); const a = src; const blk = P.block('function weekPayDay(due)').replace(/W\._gcVendorAcct = \{/, 'W.__stampNet = stampNet; W.__dueOf = dueOf; W._gcVendorAcct = {');
  const core = P.L.findIndex(x => x.includes('dupStatements: dupStatements')); if (core > 0) { try { w.run(P.block('dupStatements: dupStatements')); } catch (e) {} }
  if (!w._gcVendorAcct) w.run(blk);
  if (!w.__stampNet) { delete w.__GC_LUMPACCT__; w.run(blk.replace(/if ?\(W\.__GC_LUMPACCT__\) ?return;/, '')); }
  const V = w._gcVendorAcct; ok(V && V.netPayDate(bills[0]) === '2026-12-31', '1 a Net 30 bill due December 31 is paid Thursday December 31, not on New Year\'s Day', V && V.netPayDate(bills[0]));
  ok(V.netPayDate(bills[2]) === '2027-01-08', '2 a normal week stays Friday', V.netPayDate(bills[2])); w.__stampNet(); const now = id => w._crm.invoices.find(x => x.id === id);
  ok(now('B1').payDate === '2026-12-31' && /paid Thursday 12-31/.test(now('B1').payDateRule), '3 the bill says Thursday 12-31', now('B1')); ok(now('B2').payDate === '2027-01-01', '4 a date typed by hand is left alone', now('B2'));
  ok(w.__dueOf(Object.assign({}, bills[0], { payDate: '2027-01-01' })).pays === '2026-12-31', '5 an old stamp of January 1 is shown as December 31');
  const g = V.weekGroups('2026-12-29').map(x => [x.name, x.payDay, x.ids.join()]); ok(JSON.stringify(g) === '[["Sample Supply","2026-12-31","B1,B2"]]' , '6 this week\'s supplier checks are for December 31', g); }
/* 2 payroll of the week typed by hand */
{ const w = world(P); w.run(P.cut('window._gcCheckCounter=', '};')); const C = w._gcCheckCounter, hand = (pay, at, o) => ({ id: 'H', payDate: pay, enteredAt: at, approvedAt: at, enteredManually: true, status: 'approved', lines: [{ checkNo: '1001', enteredManually: true }, { checkNo: '1002', enteredManually: true }], ...(o || {}) });
  ok(C.next({ nextCheckNo: 1001 }, [hand('2026-12-31', '2026-12-29T15:00:00Z')]) === 1003, '7 the current week typed by hand used 1001 and 1002: the next check is 1003', C.next({ nextCheckNo: 1001 }, [hand('2026-12-31', '2026-12-29T15:00:00Z')]));
  ok(C.next({ nextCheckNo: 1001 }, [hand('2026-12-24', '2026-12-28T15:00:00Z')]) === 1003, '8 last Friday\'s, typed on Monday, too');
  ok(C.next({ nextCheckNo: 1001 }, [hand('2026-10-02', '2026-12-29T15:00:00Z')]) === 1001, '9 a week of October typed now does not move the counter');
  ok(C.next({ nextCheckNo: 1001 }, [hand('2026-12-31', '2026-12-29T15:00:00Z', { source: 'paystub-entry', noBooks: true })]) === 1001, '10 paystubs never do');
  ok(C.next({ nextCheckNo: 1001 }, [hand('2026-12-31', '2026-12-29T15:00:00Z', { status: 'voided' })]) === 1003, '11 a voided check\'s number is used up'); }
/* 3 the statement button */
{ const w = world(P); let btn = null, sent = null; const cu = [{ id: 'C1', name: 'John Sample' }, { id: 'C2', name: 'John Sample' }]; w._crm.customers = cu;
  const L = P.L, a = L.findIndex(x => x.startsWith('function wrapProfile(){')), wp = L.slice(a, L.findIndex((x, i) => i > a && x === '}') + 1).join('\n');
  const attrs = {}; const ov = { querySelector: () => null, children: [], appendChild(b) { btn = b; } }; w.document.querySelectorAll = () => [ov]; w.document.createElement = () => ({ style: {}, setAttribute(k, v) { attrs[k] = v; }, getAttribute: k => attrs[k] == null ? null : attrs[k], hasAttribute: k => k in attrs });
  w._gcOpenCustomerProfile = () => 1; let click = null; const lb = L.findIndex((x, i) => i > a && x.startsWith("D.addEventListener('click', function(ev){")), li = L.slice(lb, L.findIndex((x, i) => i > lb && x.startsWith('}, true)') || i > lb && x.startsWith('});')) + 1).join('\n');
  w.__cap = f => { click = f; }; w.__open = o => { sent = o; }; w.run('(function(){ var W=window, D={ querySelectorAll:document.querySelectorAll, createElement:document.createElement, addEventListener:function(k,f){ W.__cap(f); } }, arr=function(v){ return Array.isArray(v)?v:[]; }, s=function(v){ return v==null?"":String(v); }, crm=function(){ return W._crm; }, canStatement=function(){ return true; }, openStatement=W.__open;' + wp + ';' + li + '; wrapProfile(); })()');
  w._gcOpenCustomerProfile('C2'); click({ target: { closest: () => btn }, preventDefault() {}, stopPropagation() {} }); ok(sent && sent.customerId === 'C2' && sent.customer === 'John Sample', '12 🧾 Statement on the second John\'s page asks for the second John', sent);
  ok(/customerId: s\(o\.customerId\)/.test(P.L[P.line("action: 'statement', customer: s(o.customer)")]), '13 and the number goes to the server'); }
T.end();
