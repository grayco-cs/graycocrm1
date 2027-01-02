/* patch SIGNFIRST (owner 12/28): "change orders count after customer signs". One change order from draft to signed to billed, asked of every place that
   adds change orders up. Made-up jobs and amounts only; no network, no browser. Run: TZ=America/Chicago node tools/tests/test_COSIGNED_fn.mjs */
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), R = f => require(path.join(ROOT, f));
let bad = 0, n = 0; const ok = (l, c, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + l + (c || x === undefined ? '' : '   → ' + JSON.stringify(x))); };
const opt = f => { try { return R(f); } catch (e) { return null; } };
const MS = R('moneystrip.js'), OS = R('onesource-core.js'), PR = R('payreview-core.js'), PR2 = R('netlify/functions/_lib/payreview.js'), QA = R('qarchive-core.js'), QB = R('qbmatch-core.js'), BT = R('netlify/functions/_lib/brain-tools.js'), SF = opt('signfirst-core.js');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const job = x => Object.assign({ id: 'J1', name: 'Maple Rd Kitchen', status: 'active', contract: 10000, contractSignedAt: '2026-11-02T15:00:00Z', contractSignedVia: 'paper', contractStatus: 'signed', contractFrom: { amount: 10000, kind: 'contract', file: 'x', signedAt: '2026-11-02' }, pct: 40 }, x);
const co = x => Object.assign({ id: 'CO1', pid: 'J1', desc: 'Extra outlets', amt: 1500, date: '2026-12-10', status: 'approved' }, x);
const inv = x => Object.assign({ id: 'IV1', pid: 'J1', type: 'client', amt: 1500, coId: 'CO1', drawType: 'change_order', status: 'sent', date: '2026-12-12', sentAt: '2026-12-12' }, x);

/* the page's own functions, cut out of index.html by their names */
function page(p, cos, invs){
  const W = { document: { readyState: 'complete' }, _crm: { projects: [p], changeOrders: cos, invoices: invs, invs: invs } }; W.window = W; const ctx = vm.createContext(Object.assign(W, { console }));
  const src = f => fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '';
  try { vm.runInContext(src('signfirst-core.js').replace(/\bmodule\b/g, '__none'), ctx); } catch (e) { console.log(e.message); }
  const cut = (a, b) => { const i = html.indexOf(a); if (i < 0) throw new Error('not in the page: ' + a); const j = html.indexOf(b, i); return html.slice(i, j); };
  const out = {}; const all = 'window._gcApprovedCOs=window._gcApprovedCOs||', a0 = html.indexOf(all); vm.runInContext(html.slice(a0, html.indexOf('window._gcContractWithCOs=', a0)), ctx); out.desk = vm.runInContext('window._gcApprovedCOs("J1")', ctx);
  const fn = (code, call) => vm.runInContext('(function(){ var W = window, crm = function(){ return W._crm; }, C = crm, s = function(v){ return v == null ? "" : String(v).trim(); }, low = function(v){ return s(v).toLowerCase(); }, arr = function(v){ return Array.isArray(v) ? v : []; }, num = function(v){ return parseFloat(v) || 0; }, r2 = function(v){ return Math.round((parseFloat(v) || 0) * 100) / 100; }, changeOrders = function(){ return arr(W._crm.changeOrders); }, invsOf = function(){ return arr(W._crm.invoices); }; ' + code + '; return ' + call + '; })()', ctx);
  const i1 = html.indexOf('/approved|signed|accepted|executed/i.test(s(c.status)); });\n}\n/* the schedule of values'), i0 = i1 > 0 ? html.lastIndexOf('function approvedCOs(pid){', i1) : html.indexOf('function approvedCOs(pid){'), i2 = html.indexOf('function retPct(p)', i0);
  out.sov = fn(html.slice(i0, i2), 'sovOf(W._crm.projects[0]).filter(function(l){ return l.co; }).reduce(function(t, l){ return t + l.value; }, 0)');
  out.dash = fn(cut('function approvedCOs(ids){', '/* ── THE YEAR RULES'), 'approvedCOs({ J1: 1 }).reduce(function(t, c){ return t + num(c.amt); }, 0)');
  out.net = fn(cut('function coNet(p){', 'function contractWins(p){'), 'coNet(W._crm.projects[0])');
  return out; }
/* { place: the change orders it adds } */
function places(p, cos, invs){
  const o = page(p, cos, invs), c = p.contract, bt = BT.jobMoney({ projects: [p], invoices: invs, expenses: [], cos, estimates: [], register: [] }, p);
  const r = { 'draws and final invoice': MS.toBill(p, invs, cos).cos, 'refunds and room to bill': OS.contractWith(p, cos, invs).total - c, 'complete check (page)': PR.moneyOpen(p, invs, cos).coTotal, 'complete check (server)': PR2.moneyOpen(p, invs, cos).coTotal, 'job archive': QA.reconcile(p, { changeOrders: cos.map(c => Object.assign({ amount: c.amt }, c)), invs: invs.map(i => Object.assign({ total: i.amt }, i)) }).cos / 100, 'assistant numbers': bt.approvedCOs };
  r['job total and profit'] = o.desk; r['pay application lines'] = o.sov; r['Money page'] = o.dash; return { r, net: o.net, bt }; }
const all = (l, x, want) => { const wrong = Object.keys(x.r).filter(k => Math.abs(x.r[k] - want) > 0.005).map(k => k + ' ' + x.r[k]); ok(l, !wrong.length, wrong); };

console.log('1. from draft to signed to billed');
all('a draft counts nowhere', places(job(), [co({ status: 'draft' })], []), 0);
all('sent for signature counts nowhere', places(job(), [co({ status: 'pending' })], []), 0);
all('approved by us, not signed: in no total', places(job(), [co()], []), 0);
all('… and not with the draft invoice the CRM makes with it', places(job(), [co()], [inv({ status: 'draft', sentAt: '' })]), 0);
all('signed by the customer in the portal: in every total', places(job(), [co({ customerSigned: true, signedAt: '2026-12-11T16:00:00Z' })], []), 1500);
all('a signed paper put in and marked: in every total', places(job({ paperSigned: { 'co:CO1': { at: '2026-12-11T16:00:00Z', by: 'Office Olive', ref: 'x' } } }), [co({ status: 'signed' })], []), 1500);
{ const x = places(job(), [co({ customerSigned: true, signedAt: '2026-12-11T16:00:00Z' })], [inv()]); all('signed and billed: counted once', x, 1500); ok('… the payments left do not ask for it again', x.net === 0, x.net); }
console.log('2. billed or paid before: it keeps counting');
all('approved, on a bill the customer has', places(job(), [co()], [inv()]), 1500);
all('approved, its bill is paid', places(job(), [co()], [inv({ status: 'paid', paid: true })]), 1500);
all('approved, part of it is paid on a draft', places(job(), [co()], [inv({ status: 'draft', amountPaid: 500, payments: [{ id: 'P1', amount: 500 }] })]), 1500);
all('approved, billed on its own bill from before bills carried its number', places(job(), [co()], [inv({ coId: '' })]), 1500);
all('its bill was voided: waiting again', places(job(), [co()], [inv({ status: 'void' })]), 0);
all('on a pay application that was sent', places(job({ payApps: [{ id: 'A1', n: 1, status: 'sent', lines: { co_CO1: { pct: 50 } } }], sov: [] }), [co()], []), 1500);
/* the CRM's own draws and final invoices were made from the contract with every approved change order, and do not name them */
const D = x => Object.assign({ id: 'D1', pid: 'J1', type: 'client', amt: 11500, drawType: 'Final (100%)', isFinal: true, status: 'sent', date: '2026-12-15', desc: 'Final invoice — Maple Rd Kitchen (contract with approved change orders)' }, x), m = (cos, invs) => MS.toBill(job(), invs, cos);
all('inside the final invoice, sent', places(job(), [co()], [D()]), 1500);
all('inside the final invoice, paid', places(job({ status: 'completed' }), [co()], [D({ status: 'paid', paid: true, amountPaid: 11500 })]), 1500);
{ const x = m([co()], [D({ status: 'paid', paid: true })]); ok('… nothing is billed above the contract', x.over === 0 && x.left === 0 && x.base === 11500, x); }
all('inside a 50 % draw that was sent', places(job(), [co()], [D({ amt: 5750, drawType: 'Draw 1 (50%)', isFinal: false })]), 1500);
{ const x = m([co()], [D({ amt: 5750, drawType: 'Draw 1 (50%)', isFinal: false })]); ok('… the other half is still to bill', x.left === 5750, x); }
all('inside the second draw', places(job(), [co()], [D({ amt: 5000, drawType: 'Draw 1 (50%)', isFinal: false, date: '2026-12-01' }), D({ id: 'D2', amt: 3625, drawType: 'Draw 2 (75%)', isFinal: false })]), 1500);
all('the final invoice is only a draft: waiting', places(job(), [co()], [D({ status: 'draft' })]), 0);
all('the final invoice is of the contract only: waiting', places(job(), [co()], [D({ amt: 10000 })]), 0);
all('dated after the final invoice: waiting', places(job(), [co({ date: '2026-12-20' })], [D({ amt: 10000 })]), 0);
all('two of them, the final invoice has one', places(job(), [co(), co({ id: 'CO2', amt: 700, date: '2026-12-20' })], [D()]), 1500);
all('a deduction inside the final invoice', places(job(), [co({ amt: -400 })], [D({ amt: 9600 })]), -400);
all('extra work and a deduction inside it', places(job(), [co(), co({ id: 'CO2', amt: -400 })], [D({ amt: 11100 })]), 1100);
all('one signed, one not, both inside it', places(job(), [co(), co({ id: 'CO2', amt: 700, customerSigned: true, signedAt: '2026-12-11T16:00:00Z' })], [D({ amt: 12200 })]), 2200);
console.log('3. deductions follow the same rule');
all('an approved deduction, not signed', places(job(), [co({ amt: -400 })], []), 0);
{ const x = places(job(), [co({ amt: -400, customerSigned: true, signedAt: '2026-12-11T16:00:00Z' })], []); all('a signed deduction comes off everywhere', x, -400); }
console.log('4. voided, declined and other jobs never count');
all('signed, then voided', places(job(), [co({ status: 'void', customerSigned: true })], []), 0);
all('declined', places(job(), [co({ status: 'declined' })], []), 0);
all('another job’s', places(job(), [co({ pid: 'J2', customerSigned: true })], []), 0);
console.log('5. the bills already out do not change');
{ const p = job(), a = MS.toBill(p, [inv()], [co()]), b = MS.toBill(p, [{ id: 'D1', pid: 'J1', type: 'client', amt: 4000, status: 'sent', drawType: 'Draw 1 (40%)' }], [co()]); ok('a change order on its own bill leaves the draws at the contract', a.base === 10000, a); ok('a draw that was sent stays billed, what is left is the contract without the unsigned one', b.billed === 4000 && b.left === 6000, b); }
console.log('6. what waits is shown apart');
ok('the shared rule is there', !!SF); if (SF) {
  const L = [co(), co({ id: 'CO2', amt: 700, customerSigned: true }), co({ id: 'CO3', amt: 90, status: 'pending' }), co({ id: 'CO4', amt: 55, status: 'declined' })], x = SF.coSums('J1', L, { invs: [], job: job() });
  ok('waiting: only the approved one, with its amount', x.waits === 1500 && x.nWaits === 1 && x.counts === 700, x);
  const w = OS.contractWith(job(), L, []); ok('… the customer’s total and its waiting amount', w.total === 10700 && w.waiting === 1590, w); }
{ const bt = places(job(), [co()], []).bt; ok('the assistant says it waits', bt.pendingCOs === 1, bt); }
console.log('7. the customer’s own page and the lists');
{ const P = R('netlify/functions/portal.js')._core || {}, V = P.buildView; const D0 = (cos, invs) => ({ projects: [job()], cos, changeOrders: [], invs, invoices: [], estimates: [], projectDocs: [], users: [], customers: [], leads: [], schedule: [], gc_sign_requests: [] });
  const ph = fs.readFileSync(path.join(ROOT, 'portal.html'), 'utf8'), k = ph.indexOf("h('span', { class: 'muted', text: 'Change orders' }), h('b', { text: usd("), ex = ph.slice(k).match(/text: usd\((\(m\.changeOrders.*?, 0\))\) \}\)\]\)\n/)[1], sum = m => new Function('m', 'return ' + ex)(m);
  const gc = ph.match(/var allCos = P && P\.changeOrders[^\n]*\n\s*var coTot = [^\n]*?, 0\);/)[0], gcSee = m => new Function('P', 'm', 'crmCos', gc + ' return { tot: coTot, one: allCos[0] };')(null, m, m.changeOrders);
  const see = async (cos, invs) => (await V(D0(cos, invs), job(), {})).money;
  let a = await see([co()], []); ok('not signed: the customer’s total has no change order either', sum(a) === 0 && a.changeOrders.length === 1, [sum(a), a.changeOrders]); { const g = gcSee(a); ok('… nor the general contractor’s total', g.tot === 0 && g.one.counted === false, g); }
  a = await see([co({ customerSigned: true, signedAt: '2026-12-11T16:00:00Z' })], []); ok('signed: it is in his total', sum(a) === 1500 && gcSee(a).tot === 1500 && gcSee(a).one.counted === true, sum(a));
  a = await see([co()], [D({ status: 'sent' })]); ok('inside the final invoice he has: it is in his total', sum(a) === 1500, sum(a)); }
{ const i = html.indexOf("L.add('cos:unsigned'"), j = html.indexOf("'Approved, not billed'", i), src = html.slice(i, j), f = [...src.matchAll(/cl\.filter\((function\(c\)\{.*?\})\)\.map\(/g)].map(x => x[1]);
  const lists = (c, invs) => { const W = { document: {}, _crm: { projects: [job()], changeOrders: [c], invoices: invs } }; W.window = W; const ctx = vm.createContext(W); if (SF) vm.runInContext(fs.readFileSync(path.join(ROOT, 'signfirst-core.js'), 'utf8').replace(/\bmodule\b/g, '__none'), ctx);
    return f.map(q => vm.runInContext('(function(){ var W = window, s = function(v){ return v == null ? "" : String(v).trim(); }, low = function(v){ return s(v).toLowerCase(); }, billedCo = {}; return !!(' + q + ')(W._crm.changeOrders[0]); })()', ctx)); };
  ok('the Dashboard lists an unsigned one once: not signed yet', f.length === 2 && String(lists(co(), [])) === 'true,false', [f.length, lists(co(), [])]);
  ok('… a signed one: approved, not billed', String(lists(co({ customerSigned: true, signedAt: '2026-12-11' }), [])) === 'false,true'); ok('… one inside the final invoice: on neither', String(lists(co(), [D()])) === 'false,false', lists(co(), [D()])); }
{ const nm = [...html.matchAll(/_gcCoUnsigned/g)].length, own = /_gcCoWaits = function\(co\)\{[^\n]*coProofOk/.test(html); ok('the change order form keeps its own "not with the customer yet"', nm > 0 && own && !/_gcCoWaits\b/.test(fs.readFileSync(path.join(ROOT, 'signfirst-core.js'), 'utf8')), [nm, own]); }
if (SF) { const o = { invs: [], job: job() }; ok('old records: Accepted or Completed without a paper waits and is shown', ['accepted', 'completed'].every(st => !SF.coCounts(co({ status: st }), o) && SF.coWaits(co({ status: st }), o))); }
console.log((bad ? 'FAILED ' + bad + ' of ' : 'PASSED ') + n); process.exit(bad ? 1 : 0);
