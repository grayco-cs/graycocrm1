/* DOCTRUTH, the rules (owner 12/28: "any real document with signatures is real and what is fact" · "a signed document always takes away the unsigned and
   replaces it" · "signed documents change contract amounts, change orders do too"). Made-up jobs, papers and people. No network.
   Run: node tools/tests/test_DOCTRUTH_fn.mjs [build] */
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), B = path.resolve(process.argv[2] || '.');
const SR = require(path.join(B, 'signedrep-core.js')), DP = require(path.join(B, 'netlify/functions/doc-post.js')), AI = require(path.join(B, 'netlify/functions/_lib/ai.js')), sel = require(path.join(B, 'netlify/functions/selections.js'))._sel;
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };

console.log('1. the signed copy takes the place of its own unsigned copy');
{
  let n = 0; const T = '2026-12-29T15:0'; const D = (name, o) => Object.assign({ id: 'd' + (++n), pid: 'P1', name, ref: 'sb:crm-files/' + String(n).padStart(64, '0') + '.pdf', uploadedAt: T + '0:00Z', source: 'zip-import', zipBatch: 'Z1' }, o);
  const go = (L, o) => { const r = SR.sweep(L, Object.assign({ at: T + '9:00Z', by: 'Office Demo' }, o)); return { r, gone: L.filter(d => r.list.find(x => x.id === d.id).docArchived).map(d => d.name), ask: r.ask.length }; };
  const wk = 'Maple_Certified_Payroll_WE_12-19-2026';
  let g = go([D(wk + '_SIGNED.pdf'), D(wk + '.pdf'), D(wk + '.docx'), D('Maple_Certified_Payroll_WE_12-12-2026.pdf'), D('Maple_Certified_Payroll_WE_12-26-2026_NO_WORK.pdf'), D('Maple_Certified_Payroll_WE_12-26-2026_NO_WORK_SIGNED.pdf')]);
  ok(g.gone.sort().join() === [wk + '.docx', wk + '.pdf', 'Maple_Certified_Payroll_WE_12-26-2026_NO_WORK.pdf'].sort().join() && !g.ask, 'the .pdf and .docx of the same week go; the week without a signed copy stays', g);
  g = go([D('Maple_Certified_Payroll_WE_12-19-2026_SIGNED.pdf'), D('Maple_Certified_Payroll_WE_12-12-2026.pdf')]); ok(!g.gone.length && !g.ask, 'another week alone: stays, no question', g);
  g = go([D('Change Order 2 signed.pdf'), D('Change Order 3.pdf'), D('Change Order 2.pdf', { subId: 'S1' }), D('Change Order 2.pdf')]); ok(g.gone.length === 2, 'change order 2 only, not 3', g);
  g = go([D('Agreement_signed.pdf', { subId: 'S1' }), D('Agreement.pdf', { subId: 'S2' })]); ok(!g.gone.length || g.gone.length === 0, 'another sub: stays', g);
  g = go([D('Contract_signed.pdf'), D('Contract.pdf', { pid: 'P2' })]); ok(!g.gone.length, 'another job: stays');
  g = go([D('Cedar_Pay_App_01_EXECUTED_by_KLM.pdf', { docKind: 'pay_app', invId: '' }), D('Cedar_Pay_App_01.pdf', { docKind: 'pay_app', invId: 'I1' }), D('Cedar_Pay_App_02.pdf', { docKind: 'pay_app', invId: 'I2' })]); ok(g.gone.join() === 'Cedar_Pay_App_01.pdf', 'the executed pay app 1 takes the place of pay app 1, not 2', g);
  g = go([D('Contract_signed_by_GrayCo.pdf'), D('Contract.pdf')]); ok(!g.gone.length && !g.ask, 'signed by one side only: the copy that is still out stays', g);
  g = go([D('Contract_signed_by_GrayCo.pdf'), D('Contract_fully_signed.pdf'), D('Contract.pdf')]); ok(g.gone.sort().join() === 'Contract.pdf,Contract_signed_by_GrayCo.pdf', 'fully signed takes both', g);
  g = go([D('Contract_signed.pdf'), D('Contract_executed.pdf')]); ok(!g.gone.length, 'two signed copies: both stay');
  g = go([D('Contract_signed.pdf'), D('Contract.pdf', { zipBatch: 'Z2', uploadedAt: '2026-12-30T15:00:00Z' })]); ok(!g.gone.length, 'an unsigned one put in a day later stays beside it; the signed one is never touched', g);
  g = go([D(wk + '_SIGNED.pdf'), D(wk + '.pdf')], { opens: () => false }); ok(!g.gone.length && g.r.wait.length === 1 && !Object.keys(g.r.changed).length, 'the signed file does not open: nothing is touched', g.r.wait);
  const L = [D(wk + '_SIGNED.pdf', { uploadedAt: '2026-12-28T10:00:00Z' }), D(wk + '.pdf', { uploadedAt: '2026-12-28T10:00:05Z' }), D(wk + '.docx', { uploadedAt: '2026-12-28T10:00:05Z' })];
  ok(!go(L).gone.length && go(L, { all: true }).gone.length === 2, 'pairs from before this rule: nothing by itself, all of them with "Check these papers again"');
  const a = go(L, { all: true }).r, id = L[1].id, b = SR.restore(a.list, id, { at: T + '9:30Z', by: 'x' }); ok(!b.list.find(d => d.id === id).docArchived && !SR.sweep(b.list, { all: true }).replaced.some(x => x.targets.some(t => t.id === id)), 'Restore brings it back for good');
}

{ const X = require(path.join(B, 'docsuper-core.js')), g = (...n) => X.plan(n.map((name, i) => ({ id: 'x' + i, pid: 'P1', name, order: i }))).flatMap(x => x.members.filter(m => m.status === 'archive').map(m => m.name)).join();
  ok(g('Maple_Certified_Payroll_WE_12-12-2026.pdf', 'Maple_Certified_Payroll_WE_12-19-2026.pdf', 'Maple_Certified_Payroll_WE_12-26-2026_SIGNED.pdf') === '', 'another week is never put away as an "older version"');
  ok(g('Exhibit A Scope 12-12-2026.pdf', 'Exhibit A Scope 12-19-2026.pdf') === 'Exhibit A Scope 12-12-2026.pdf', 'an older version of a scope still is'); }

console.log('2. the reader');
const pdf = (h, t, l) => Buffer.from(sel.buildPdf([{ t: 'title', text: h }, { t: 'h', text: t }].concat(l.map(x => ({ t: 'p', text: x })))));
const G = 'GrayCo Construction Services', A = '100 Demo Ave, Memphis, TN 38101', DATA = { projects: [{ id: 'P1', name: 'Demo School - Maple - KLM', client: 'Kestrel Lane Management Group', address: A, autoPO: 'S101', subs: [{ subId: 'S1', name: 'Test Drywall LLC' }] }, { id: 'P2', name: 'Demo School - Cedar - KLM', client: 'Kestrel Lane Management Group', address: '200 Demo Ave, Memphis, TN 38102', autoPO: 'S102' }], subs: [{ id: 'S1', name: 'Test Drywall LLC' }], vendors: [] };
let SAY = null, ASKS = 0; AI.ready = () => !!SAY; AI.ask = async () => { ASKS++; return { ok: true, out: SAY }; };
const read = async (name, buf, o) => (await DP._t.readOne({ ref: 'r', name, mime: 'application/pdf' }, Object.assign({ pid: 'P1', sig: true }, o), DATA, async () => ({ buf, ext: 'pdf' })));
const C0 = ['Client: Kestrel Lane Management Group', 'Property address: ' + A, 'Contract sum: $62,500.00', 'Contract date: 10/01/2026'];
{
  let r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0.concat('Signed by: Pat Sample'))); ok(r.read.sig === 'yes' && r.read.fill.contract === 62500 && r.read.paperDate === '2026-10-01' && r.read.named.by, 'a signed contract: amount, date, job', r.read);
  r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0)); ok(r.read.sig === 'no', 'not signed', r.read.sig);
  r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0.concat('GrayCo Construction Services', 'Signed by: Sam Demo'))); ok(r.read.sig === 'no' && r.read.oneSide === true && r.read.fill.signed === false, 'only our own signature: not signed yet', [r.read.sig, r.read.oneSide, r.read.fill]);
  SAY = { signature: 'yes', customer_signature: 'yes' }; ASKS = 0; r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0)); ok(r.read.sig === 'yes' && ASKS === 1, 'typed, with a drawn signature: one look', [r.read.sig, ASKS]);
  SAY = { signature: 'yes', customer_signature: 'no' }; r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0)); ok(r.read.sig === 'no' && r.read.oneSide, 'drawn, only our side', r.read.sig);
  SAY = { signature: 'no' }; r = await read('Contract_SIGNED.pdf', pdf(G, 'Construction Contract', C0)); ok(r.read.sig === 'unclear', 'the name says signed, the paper shows none: a question', r.read.sig);
  SAY = null; r = await read('Contract.pdf', pdf(G, 'Construction Contract', C0.slice(0, 2).concat('Original contract sum: $62,500.00', 'Net change by change orders: $2,500.00', 'Contract sum to date: $65,000.00', 'Signed by: Pat Sample'))); ok(r.read.fill.contract === 62500 && r.read.fill.toDate === 65000, 'original sum + net change + sum to date: the original is the contract', r.read.fill);
  r = await read('CO.pdf', pdf(G, 'Change Order', ['Change Order No: 4', 'Customer: Kestrel Lane Management Group', 'Property address: ' + A, 'Change order amount: $1,200.00 (deduct)', 'Signed by: Pat Sample'])); ok(r.match.audience === 'customer' && r.read.fill.co.amount === -1200 && r.read.sig === 'yes', 'a deduct is a minus', [r.match.audience, r.read.fill]);
  r = await read('Sub_Agreement_Test_Drywall.pdf', pdf(G, 'Subcontract Agreement', ['Subcontractor: Test Drywall LLC', 'Property address: ' + A, 'Subcontract amount: $18,000.00', 'Agreement date: 10/05/2026', 'Subcontractor signature', 'Signed by: Sam Sample'])); ok(r.match.audience === 'sub' && r.match.sub.id === 'S1' && r.read.subFill && r.read.subFill.amount === 18000 && r.read.sig === 'yes', 'a sub agreement: the sub and its amount', [r.match.audience, r.match.sub, r.read.subFill, r.read.sig]);
  r = await read('Contract_SIGNED.pdf', Buffer.from('%PDF-1.4\n%%EOF')); ok(r.read.unread === 'off' && r.read.nameSig, 'a scan that cannot be read says so', r.read.unread);
}

console.log('3. what a paper does to the job');
{
  const W = { console, setTimeout: () => 0, addEventListener() {}, CustomEvent: function(){} }, doc = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ setAttribute() {}, querySelectorAll: () => [], appendChild() {} }), head: { appendChild() {} }, body: { appendChild() {} } };
  W.window = W; W.__gcListsIn = true; W.document = doc; W.navigator = { onLine: true };
  W.GCOneSrc = require(path.join(B, 'onesource-core.js'));
  const st = W._crm = { projects: [], invoices: [], changeOrders: [], projectDocs: [], users: [{ name: 'Office Demo', email: 'o', role: 'Office' }] };
  W.__GC_AUTH__ = { email: () => 'o' }; W._gcZipImport = { office: () => true, admin: () => true };
  const pj = id => st.projects.find(p => p.id === id);
  W._gcxPatchJob = async (id, p) => { st.projects = st.projects.map(x => x.id === id ? Object.assign({}, x, p) : x); return true; };
  W._gcSetCOs = () => {}; W._gcPostDoc = { canPost: () => true, _setDoc: async (id, fn) => { st.projectDocs = st.projectDocs.map(d => { if (d.id !== id) return d; const q = Object.assign({}, d); fn(q); return q; }); } };
  W._gcDocUnify = { _docs: () => st.projectDocs, findInv: () => null };
  W._gcCAmt = { typed: p => !p.contractFrom, use: async (id, x) => { const p = pj(id), e = { id: 'cl' + Math.random(), how: 'used', src: { docId: x.docId }, was: { contract: +p.contract || 0, contractFrom: p.contractFrom || null }, now: { contract: x.amount } }; return W._gcxPatchJob(id, { contract: x.amount, contractFrom: { kind: 'doc', docId: x.docId, file: x.file, amount: x.amount, paperDate: x.date }, contractLog: (p.contractLog || []).concat([e]) }); },
    undo: async id => { const p = pj(id), L = p.contractLog.slice(), i = L.length - 1; L[i] = Object.assign({}, L[i], { undone: 1 }); return W._gcxPatchJob(id, { contract: L[i].was.contract, contractFrom: L[i].was.contractFrom, contractLog: L }); } };
  vm.runInNewContext(fs.readFileSync(path.join(B, 'doctruth.js'), 'utf8'), W); const T = W._gcDocTruth;
  let n = 0; const paper = async (kind, fill, o) => { o = o || {}; const id = 'D' + (++n); st.projectDocs = st.projectDocs.concat([{ id, pid: 'P1', name: (o.name || kind + n) + '.pdf', ref: 'sb:x' + n, by: 'Office Demo', uploadedAt: '2026-12-29T10:00:00Z' }]);
    await T.settle(st.projectDocs.find(d => d.id === id), { match: { kind, audience: o.sub ? 'sub' : 'customer', sub: o.sub || null, job: { pid: 'P1' } }, read: { sig: o.sig || 'yes', signed: o.sig !== 'no', paperDate: o.date || '', unread: o.unread || '', nameSig: !!o.nameSig, fill: o.sub || !fill ? null : Object.assign({ kind }, fill), subFill: o.sub ? fill : null, named: o.named || { by: 'po', other: '' } } }); const d = st.projectDocs.find(x => x.id === id); return Object.assign({ docId: id }, d.truth); };
  const reset = (c, o) => { st.projects = [Object.assign({ id: 'P1', name: 'Demo School - Maple - KLM', contract: c, status: 'active' }, o), { id: 'P2', name: 'Demo School - Cedar - KLM' }]; st.changeOrders = []; st.projectDocs = []; }, now = () => +pj('P1').contract, cos = () => st.changeOrders.filter(c => c.pid === 'P1' && !c.archived).map(c => c.num + ':' + c.amt + ':' + c.status).join();
  reset(50000); let t = await paper('contract', { contract: 62500 }, { date: '2026-10-01' }); ok(now() === 62500 && !t.ask.length && t.did[0].a === '$50,000', 'contract raised by itself, over a typed amount; the old one is kept', t);
  await T.undo(t.docId, t.did[0].id); ok(now() === 50000, 'Undo: the typed amount is back', now());
  reset(70000, { contractOverride: { state: 'signed' }, contractTypedAt: '2026-11-01' }); await paper('contract', { contract: 62500 }, { date: '2026-10-01' }); ok(now() === 62500, 'contract lowered, also over an admin’s own number', now());
  t = await paper('contract', { contract: 60000 }, { date: '2026-09-01' }); ok(now() === 62500 && !t.ask.length, 'an older signed one changes nothing', t);
  t = await paper('contract', { contract: 64000 }, { date: '2026-11-01' }); ok(now() === 64000, 'a newer signed one wins', now());
  t = await paper('contract', { contract: 61000 }); ok(now() === 64000 && t.ask.length === 1, 'signed, no date, another amount: one question', t.ask);
  reset(50000); t = await paper('contract', { contract: 99000 }, { sig: 'no' }); ok(now() === 50000 && !t.ask.length && !t.did.length, 'not signed: nothing', t);
  t = await paper('contract', { contract: 77000 }, { sig: 'unclear' }); ok(now() === 50000 && t.ask.length === 1, 'signature not clear: one question', t.ask); await T.answer(t.docId, t.ask[0].id, true); ok(now() === 77000, '"It is signed": it counts', now());
  reset(50000); t = await paper('contract', null, { unread: 'empty', nameSig: true }); ok(now() === 50000 && t.ask.length === 1 && t.ask[0].k === 'look', 'a scan nobody can read: one question, nothing guessed', t.ask);
  t = await paper('contract', {}, {}); ok(now() === 50000 && t.ask.length === 1, 'signed, no clear amount: one question', t.ask);
  reset(62500); t = await paper('change_order', { co: { num: '1', amount: 2500 } }); ok(cos() === 'CO-1:2500:approved', 'signed change order: new, approved', cos()); await paper('change_order', { co: { num: '1', amount: 2500 } }); ok(cos() === 'CO-1:2500:approved', 'the same one again: once', cos());
  await paper('change_order', { co: { num: '2', amount: -1200 } }); ok(cos().includes('CO-2:-1200:approved'), 'a deduct', cos()); t = await paper('contract', { contract: 63800 }, { date: '2026-10-01' }); ok(now() === 62500 && !t.did.length, 'a contract paper whose total already has the change orders in it: not counted twice', t);
  st.changeOrders = [{ id: 'c1', pid: 'P1', num: 'CO-3', amt: 900, status: 'draft' }]; t = await paper('change_order', { co: { num: '3', amount: 1100 } }); ok(cos() === 'CO-3:1100:approved', 'a draft with another amount: that one is updated, not doubled', cos()); await T.undo(t.docId, t.did[0].id); ok(cos() === 'CO-3:900:draft', 'Undo: the draft is back', cos());
  await paper('change_order', { co: { num: '4', amount: 700 } }, { sig: 'no' }); ok(!/CO-4/.test(cos()), 'a change order nobody signed does not count', cos());
  reset(0); await paper('change_order', { co: { num: '1', amount: 2500 } }); await paper('contract', { contract: 62500 }); ok(now() === 62500 && cos() === 'CO-1:2500:approved', 'the change order came before the contract: 62,500 and the change order once', [now(), cos()]);
  t = await paper('contract', { contract: 80000 }, { named: { by: '', other: 'P2' } }); ok(now() === 62500 && t.ask[0].k === 'job', 'a paper that names another job: one question', t.ask);
  const sub = { id: 'S1', name: 'Test Drywall LLC' }, ag = () => (pj('P1').subAgreements || []).filter(a => !a.deleted).map(a => a.subId + ':' + a.amount).join();
  reset(62500); t = await paper('sub_agreement', { amount: 18000 }, { sub }); ok(ag() === 'S1:18000' && now() === 62500, 'signed sub agreement: the sub’s amount, never the contract', ag()); t = await paper('change_order', { co: true, num: '1', amount: 1500 }, { sub }); ok(ag() === 'S1:19500', 'signed sub change order: added once', ag()); await paper('change_order', { co: true, num: '1', amount: 1500 }, { sub }); ok(ag() === 'S1:19500' && !st.changeOrders.length, 'again: once, and never a change order of the customer', ag()); await T.undo(t.docId, t.did[0].id); ok(ag() === 'S1:18000', 'Undo', ag());
  W._gcInvVoid = { ledger: async () => ({}), after: () => new Date().toISOString(), save: async ch => { st.invoices = st.invoices.map(x => ch[x.id] ? Object.assign({}, x, ch[x.id]) : x); }, voidIt: async id => { st.invoices = st.invoices.map(x => x.id === id ? Object.assign({}, x, { status: 'void', archived: true }) : x); return { ok: true }; } };
  W._gcDocUnify.findInv = (pid, iv) => st.invoices.find(x => x.pid === pid && x.invNum === iv.num && !x.archived) || null;
  const iv = (id, pid, o) => Object.assign({ id, pid, type: 'client', invNum: '3002', amt: 7000, status: 'sent' }, o), left = () => st.invoices.filter(x => !x.archived).map(x => x.id + ':' + x.pid + ':' + x.amt).join();
  reset(50000); st.invoices = [iv('Q1', 'P2'), iv('X1', 'P1', { source: 'document', fromDoc: { docId: 'D' + (n + 1) } })]; await paper('invoice', { inv: { num: '3002', amountDue: 7000, issued: true, date: '2026-12-01' } }); ok(left() === 'Q1:P1:7000', 'the same invoice on two jobs: one is kept, on the job of the paper', left());
  st.invoices = [iv('Q1', 'P1', { amt: 6000 })]; await paper('invoice', { inv: { num: '3002', amountDue: 7000, issued: true, date: '2026-12-01' } }); ok(left() === 'Q1:P1:7000', 'our issued invoice: the paper’s amount', left());
  st.invoices = [iv('Q1', 'P1', { amt: 6000, status: 'paid' })]; t = await paper('invoice', { inv: { num: '3002', amountDue: 7000, issued: true, date: '2026-12-01' } }); ok(left() === 'Q1:P1:6000' && t.ask.length === 1, 'a paid one is not rewritten: one question', t.ask);
  ok(!JSON.stringify(st).includes('undefined'), 'no holes in what is kept');
}
console.log('\n' + (fail ? 'FAILED ' : 'PASSED ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
