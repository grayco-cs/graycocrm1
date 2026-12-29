// test_SUBONCE_fn.mjs <repo> [index.html] [dir of onesource-core.js / dupes-core.js] [dir of the server files] — Schedule › "✅ Complete & Invoice" books only what is left of the sub's bid (owner 12/28).
// The page's own button code, the page's own block (patch SUBONCE), the page's own sub invoice reader and draw drafts, run without a browser. Made-up people and amounts only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const repo = path.resolve(process.argv[2] || '.'), page = process.argv[3] || repo + '/index.html', core = process.argv[4] || repo;
const src = fs.readFileSync(page, 'utf8'); let ok = 0, bad = 0; const t = (c, m, x) => { c ? ok++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c ? '' : '  ' + String(JSON.stringify(x)).slice(0, 700))); };
const lines = src.split('\n'), line = lines.find(l => l.includes('Complete & Invoice"')), z = line.indexOf('✅ Complete & Invoice"})') + '✅ Complete & Invoice"})'.length, a0 = line.lastIndexOf('e.jsx("button",{"data-pgk":"1"', z), code = line.slice(a0, z);
const u0 = line.indexOf('e.jsx("button",{"data-gc-undone"'), undoCode = u0 < 0 ? '' : line.slice(u0, line.indexOf('children:"↩ Undo complete"})') + 'children:"↩ Undo complete"})'.length);
const bi = src.indexOf('<script id="gc-patch-subonce">'), block = bi < 0 ? '' : src.slice(src.indexOf('>', bi) + 1, src.indexOf('</script>', bi));
t(!block || block.trim() === fs.readFileSync(repo + '/tools/subonce.js', 'utf8').trim(), 'the block in the page is word for word tools/subonce.js');
const cf = f => fs.readFileSync(fs.existsSync(core + '/' + f) ? core + '/' + f : repo + '/' + f, 'utf8');
const T = '2026-12-28';

/* a small page: the lists, who is signed in, and a document that is enough for the little step */
function world(o) {
  o = o || {}; const w = { console, Date, JSON, Math, Object, Array, String, Number, RegExp, isFinite, parseFloat, parseInt, isNaN, Promise }; w.window = w; const LS = {};
  w.localStorage = { getItem: k => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); } };
  const L = { say: [], box: 0, el: null };
  const node = () => { const kids = {}, ev = {}; const n = { kids, ev, value: '', textContent: '', focus() {}, setAttribute() {}, querySelector: q => (kids[q] = kids[q] || node()), addEventListener: (k, f) => { ev[k] = f; }, remove() { if (L.el === n) L.el = null; } }; return n; };
  w.document = { createElement: node, head: { appendChild() {} }, body: { appendChild: n => { L.el = n; } }, getElementById: id => (id === 'gc-subonce' ? L.el : null), addEventListener() {}, removeEventListener() {} };
  const role = o.role || 'Admin', no = /super|field|assistant/i.test(role), office = /admin|office/i.test(role), pm = /project manager/i.test(role) && !no;
  w._gcSeesMoney = { no: () => no, yes: () => !no, state: () => (o.wait ? 'wait' : no ? 'no' : 'yes') }; w._gcNoCustMoney = () => no; w._gcProjSeesAll = () => office; w._gcProjViewer = () => ({ name: 'Demo Person', role }); w._gcMeUser = () => ({ name: 'Demo Person', role });
  w._gcPMNoCo = { on: () => pm, apm: () => false, own: p => pm && p.pm === 'Demo Person' }; w._gcDay = () => T; w._gcInvTombstones = () => o.gone || []; w._gcSetProjectPct = () => {};
  const job = Object.assign({ id: 'P1', name: 'Demo Kitchen', autoPO: 'D101', pm: 'Demo Person', pct: 40, contract: 20000, subs: [{ id: 'R1', subId: 'SB1', name: "Ann's Drywall", trade: 'Drywall', bidAmt: '5000', status: 'Awarded' }] }, o.job);
  w._crm = { projects: [job], schedule: o.sched || [], invoices: o.invoices || [], subs: o.subs || [{ id: 'SB1', name: "Ann's Drywall", isSub: true }], vendors: [], changeOrders: o.cos || [], expenses: o.expenses || [], gcAcctRegister: [] };
  w._setInvoices = f => { w._crm.invoices = f(w._crm.invoices); }; w._setSchedule = f => { w._crm.schedule = f(w._crm.schedule); };
  vm.createContext(w); vm.runInContext(cf('onesource-core.js'), w); if (block) vm.runInContext(block, w);
  L.w = w; L.job = job;
  const env = H => ({ window: w, e: { jsx: (k, p) => p }, ot: {}, ht: {}, u: {}, H, la: w._crm.schedule, se: x => L.say.push(x), _: v => { L.H = v; }, Wt: w._crm.projects, rn: w._setSchedule, Oa: w._setInvoices, $t: p => p + Math.random().toString(36).slice(2), Lt: () => T, prompt: () => { L.box++; return null; }, setTimeout: f => f() });
  L.press = id => { const H = w._crm.schedule.find(x => x.id === id), c = env(H); vm.createContext(c); vm.runInContext('(' + code + ')', c).onClick(); return L; };
  L.undo = id => { const H = w._crm.schedule.find(x => x.id === id), c = env(H); vm.createContext(c); vm.runInContext('(' + undoCode + ')', c).onClick(); return L; };
  L.text = () => (L.el ? L.el.querySelector('[data-so-say]').textContent : ''); L.msg = () => (L.el ? L.el.querySelector('[data-so-msg]').textContent : ''); L.input = () => L.el.querySelector('[data-so-amt]');
  L.pick = (k, amt) => { if (!L.el) return L; if (amt !== undefined) L.input().value = String(amt); L.el.ev.click({ target: { closest: () => ({ getAttribute: () => k }) } }); return L; };
  L.bills = () => w._crm.invoices.filter(i => i.type === 'sub' && !/void/.test(i.status)); L.sum = () => L.bills().reduce((n, i) => n + (+i.amt || 0), 0); L.item = id => w._crm.schedule.find(x => x.id === id);
  L.q = () => JSON.parse(LS.gc_sub_approvals || '[]'); L.setQ = v => { LS.gc_sub_approvals = JSON.stringify(v); };
  return L;
}
const S = (id, more) => Object.assign({ id, pid: 'P1', title: 'Drywall ' + id, date: T, vendor: "Ann's Drywall", scope: 'company' }, more);
/* press, and take "all that is left" when the page asks */
const all = (L, id) => L.press(id).pick('all');

console.log('two and three items, one $5,000 bid');
let L = world({ sched: [S('A'), S('B')] }); L.press('A');
t(L.bills().length === 0 && !L.item('A').completed, 'the first of two: nothing is booked before somebody says how much', { bills: L.bills(), item: L.item('A') });
t(L.text() === "Ann's Drywall: bid $5,000, billed so far $0, left $5,000. This sub has 1 more item on the schedule. How much is due for this part?", 'it says bid, billed, left and that one more item is open', L.text());
L.pick('amt', 6000); t(L.el && /Only \$5,000 is left/.test(L.msg()) && !L.bills().length, 'more than what is left is not taken', L.msg());
L.pick('amt', ''); t(L.el && /Type the amount/.test(L.msg()), 'no amount typed: it asks for it', L.msg());
L.pick('amt', '2,000'); const b1 = L.bills()[0] || {};
t(L.item('A').completed && L.bills().length === 1 && b1.amt === 2000 && b1.type === 'sub' && b1.status === 'received' && b1.pid === 'P1' && b1.subId === 'SB1' && b1.po === 'D101' && b1.recvDate === T, 'the part he typed: one bill of $2,000, complete, waiting like today', L.bills());
L.press('B'); t(/billed so far \$2,000, left \$3,000/.test(L.text()) && /last item/.test(L.text()) && L.input().value === '3000', 'the last one: the rest is suggested', [L.text(), L.el && L.input().value]);
L.pick('all'); t(L.sum() === 5000 && L.bills().length === 2 && L.item('B').completed, 'both done: $5,000 together, never $10,000', L.sum());
L = world({ sched: [S('A'), S('B'), S('C')] }); all(L, 'A'); all(L, 'B'); all(L, 'C'); t(L.sum() === 5000 && ['A', 'B', 'C'].every(i => L.item(i).completed) && L.say.some(x => /Already billed in full/.test(x)), 'three items, all of it on the first: $5,000 in total, the others say "Already billed in full"', [L.sum(), L.say]);
L = world({ sched: [S('A'), S('B')] }); L.press('A').pick('none'); t(L.item('A').completed && !L.bills().length, '"No bill now": complete, no bill', L.bills()); L.press('B').pick('x'); t(!L.item('B').completed && !L.el && !L.bills().length, 'closed with ✕: nothing changed', L.item('B'));
L = world({ sched: [S('A', { groupId: 'G' }), S('A2', { groupId: 'G' }), S('A3', { groupId: 'G' }), S('B', { groupId: 'H' }), S('B2', { groupId: 'H' })] }); L.press('A'); t(/1 more item/.test(L.text()) && /2 more days/.test(L.text()), 'a run of days is one item', L.text());

console.log('the agreed amount');
L = world({ sched: [S('A')], cos: [{ id: 'CO1', pid: 'P1', sub: "Ann's Drywall", amt: 600, status: 'Approved' }, { id: 'CO2', pid: 'P1', sub: "Ann's Drywall", amt: 900, status: 'Pending approval' }, { id: 'CO3', pid: 'P1', amt: 4000, status: 'Approved' }] }); all(L, 'A');
t(L.sum() === 5600, 'an approved change order to that sub counts, a waiting one and the customer\'s do not', L.sum());
L = world({ sched: [S('A')], job: { subs: [{ id: 'R1', subId: 'SB1', name: "Ann's Drywall", bidAmt: '5000', status: 'Awarded', agreementAmt: 4800, agreementSignedAt: '2026-12-01', signedCOs: [{ id: 'X1', total: 200 }] }] } }); all(L, 'A'); t(L.sum() === 5000 && L.bills()[0], 'the signed agreement ($4,800) and its signed change order ($200)', L.sum());
L = world({ sched: [S('A', { vendor: 'ANNS DRYWALL, LLC' })], job: { subs: [{ id: 'R1', name: "Ann's  Drywall L.L.C.", bidAmt: '5000', status: 'Awarded' }] }, subs: [], invoices: [{ id: 'I1', type: 'sub', pid: 'P1', sub: "ann's drywall llc", amt: 1500, status: 'approved' }] }); L.press('A');
t(/billed so far \$1,500, left \$3,500/.test(L.text()), 'LLC, case, dots and blanks: the same sub', L.text());
L = world({ sched: [S('A')], job: { subs: [{ id: 'R1', subId: 'SB1', name: "Ann's Drywall", bidAmt: '5000', status: 'Awarded' }, { id: 'R2', subId: 'SB2', name: 'Bob Paint', bidAmt: '900', status: 'Awarded' }] }, invoices: [{ id: 'I1', type: 'sub', pid: 'P1', sub: 'Bob Paint', subId: 'SB2', amt: 900, status: 'received' }, { id: 'I2', type: 'sub', pid: 'P2', sub: "Ann's Drywall", subId: 'SB1', amt: 700, status: 'received' }, { id: 'I3', type: 'client', pid: 'P1', amt: 9000, status: 'sent' }] }); all(L, 'A');
t(L.bills().filter(b => b.pid === 'P1' && b.subId === 'SB1').reduce((n, b) => n + b.amt, 0) === 5000, 'another sub, another job and the customer\'s invoice do not count', L.bills());

console.log('billed: whatever way it came in');
const ways = { invoices: [{ id: 'I1', type: 'sub', pid: 'P1', subId: 'SB1', sub: 'x', amt: 1000, status: 'paid' }, { id: 'I2', type: 'sub', pid: 'P1', sub: "Ann's Drywall", amt: 500, status: 'received', source: 'sub-portal' }, { id: 'I3', type: 'sub', pid: 'P1', sub: "Ann's Drywall", amt: 5000, status: 'void' }, { id: 'I4', type: 'sub', pid: 'P1', sub: "Ann's Drywall", amt: 400, status: 'received', _pmDenied: true }],
  expenses: [{ id: 'E1', pid: 'P1', vendor: "Ann's Drywall", amt: 1000, subInvId: 'I1', status: 'paid', date: T }, { id: 'E2', pid: 'P1', vendor: "Ann's Drywall", amt: 250, status: 'approved', date: '2026-12-02', category: 'Subcontractor' }, { id: 'E3', pid: 'P1', vendor: 'Demo Lumber', amt: 80, status: 'approved', date: T }] };
L = world(Object.assign({ sched: [S('A')] }, ways)); L.setQ([{ invId: 'GONE1', pid: 'P1', sub: "Ann's Drywall", amt: 300, status: 'pending_pm' }, { invId: 'I2', pid: 'P1', sub: "Ann's Drywall", amt: 500, status: 'pending_pm' }, { invId: 'GONE2', pid: 'P1', sub: "Ann's Drywall", amt: 5000, status: 'pm_denied' }]); L.press('A');
t(/billed so far \$2,050, left \$2,950/.test(L.text()), 'paid $1,000 (with its cost line, once) + portal $500 + waiting $300 + paid with no bill $250; void and denied do not count', L.text());

console.log('no bid');
L = world({ sched: [S('A')], job: { subs: [] } }); L.press('A'); t(L.item('A').completed && !L.w._crm.invoices.length && L.say.some(x => /No bid on file: add the bill when it comes/.test(x)), 'the sub is not on the job: complete, no $0 bill, and it says why', [L.w._crm.invoices, L.say]);
L = world({ sched: [S('A')], job: { subs: [{ id: 'R1', subId: 'SB1', name: "Ann's Drywall", bidAmt: '', status: 'Awarded' }] } }); L.press('A'); t(L.item('A').completed && !L.w._crm.invoices.length && L.say.some(x => /No bid on file/.test(x)), 'on the job with no bid: the same', [L.w._crm.invoices, L.say]);

console.log('undo, void, twice');
L = world({ sched: [S('A'), S('B')] }); L.press('A').pick('amt', 2000); t(!!undoCode, 'a complete item has "↩ Undo complete"'); if (undoCode) {
  L.undo('A'); t(!L.item('A').completed && L.sum() === 0 && L.w._crm.invoices.length === 1 && L.w._crm.invoices[0].status === 'void', 'opened again: its bill is void (kept, not deleted) and the amount is free', L.w._crm.invoices); t(L.q().some(a => a.status === 'void'), 'and it is not asked about in Approvals', L.q());
  L.press('A'); t(/billed so far \$0, left \$5,000/.test(L.text()), 'all of it is left again', L.text()); L.pick('amt', 1000); t(L.sum() === 1000 && L.w._crm.invoices.length === 2, 'complete again: a new bill', L.w._crm.invoices.map(i => [i.id, i.status]));
  L.setQ([{ invId: L.bills()[0].id, status: 'pm_approved' }]); L.undo('A'); t(!L.item('A').completed && L.sum() === 1000 && /stays/.test(L.say[L.say.length - 1]), 'an approved bill stays, and it says so', L.say.slice(-1)); L.press('A'); t(L.item('A').completed && L.sum() === 1000 && !L.el, 'complete once more: its bill is there, no second one', L.sum()); }
L = world({ sched: [S('A'), S('B')] }); L.press('A').pick('amt', 2000); L.w._crm.invoices = L.w._crm.invoices.map(i => Object.assign({}, i, { status: 'void' })); L.press('B'); t(/billed so far \$0, left \$5,000/.test(L.text()), 'the bill voided by hand: the amount is free', L.text());
L = world({ sched: [S('A')] }); const open = L.press('A').el; L.press('A'); if (open) { open.ev.click({ target: { closest: () => ({ getAttribute: () => 'all' }) } }); open.ev.click({ target: { closest: () => ({ getAttribute: () => 'all' }) } }); } L.press('A'); t(L.sum() === 5000 && L.w._crm.invoices.length === 1, 'pressed again and again: one bill', L.w._crm.invoices);
{ const X = world({ sched: [S('A')] }), Y = world({ sched: [S('A')] }); X.press('A'); Y.press('A'); X.pick('all'); Y.pick('all'); const m = {}; X.w._crm.invoices.concat(Y.w._crm.invoices).forEach(i => { m[i.id] = i; }); t(Object.keys(m).length === 1 && Object.values(m)[0].amt === 5000, 'two people at the same moment on two computers: the same bill, once', Object.keys(m));
  const Z = world({ sched: [S('A')] }); Z.press('A'); Z.w._crm.schedule = Z.w._crm.schedule.map(x => Object.assign({}, x, { completed: true })); Z.pick('all'); t(!Z.w._crm.invoices.length && /Already marked complete/.test(Z.say.join()), 'somebody else was first while the step was open: no bill', Z.say);
  const V = world({ sched: [S('A')] }); V.press('A'); V.w._crm.invoices = [{ id: 'I9', type: 'sub', pid: 'P1', sub: "Ann's Drywall", amt: 4000, status: 'received' }]; V.pick('all'); t(V.el && /Another bill came in\. \$1,000 is left/.test(V.msg()) && V.sum() === 4000, 'a bill came in meanwhile: it shows what is left now', V.msg()); V.pick('all'); t(V.sum() === 5000, 'then the rest', V.sum()); }

console.log('the sub\'s own bill comes later');
const own = (o) => Object.assign({ id: 'SPI_E1', type: 'sub', pid: 'P1', sub: "Ann's Drywall", subId: 'SB1', amt: 5000, invNum: '88', source: 'sub-portal', status: 'received', recvDate: '2027-03-15', files: [{ ref: 'f1', name: 'bill.pdf' }] }, o);
const take = (L, iv) => { const M = L.w._gcSubOnce && L.w._gcSubOnce.match(iv); if (!M) L.w._crm.invoices = L.w._crm.invoices.concat([iv]); return M; };
L = world({ sched: [S('A')] }); all(L, 'A'); L.setQ(L.bills().map(b => ({ invId: b.id, amt: b.amt, status: 'pending_pm' }))); take(L, own()); t(L.sum() === 5000 && L.bills().length === 1 && L.bills()[0].invNum === '88' && L.bills()[0].files.length === 1, 'the same amount, months later: one bill, with the sub\'s number and paper', L.bills()); take(L, own()); t(L.sum() === 5000 && L.bills().length === 1, 'the same paper read twice: still one', L.sum());
L = world({ sched: [S('A')] }); all(L, 'A'); L.setQ(L.bills().map(b => ({ invId: b.id, amt: b.amt, status: 'pending_pm' }))); take(L, own({ amt: 4800 })); t(L.sum() === 4800 && L.bills().length === 1 && (L.q()[0] || {}).amt === 4800, 'another amount that would go over the bid: the sub\'s own amount counts, once, and Approvals shows it', [L.sum(), L.q()]);
L = world({ sched: [S('A'), S('B')] }); L.press('A').pick('amt', 2000); L.press('B').pick('all'); take(L, own()); t(L.sum() === 5000 && L.bills().length === 1, 'one bill from the sub for both parts: one bill of $5,000', L.bills().map(b => b.amt));
L = world({ sched: [S('A'), S('B')] }); L.press('A').pick('amt', 2000); take(L, own({ amt: 1200 })); t(L.sum() === 3200 && L.bills().length === 2, 'a bill for other work inside the bid is its own bill', L.bills().map(b => b.amt));
{ const G = {}; vm.createContext(G); vm.runInContext('var module={exports:{}},window=undefined;' + cf('dupes-core.js') + ';var OUT=module.exports&&module.exports.compare?module.exports:(typeof GCDupes!=="undefined"?GCDupes:module.exports);', G); const cmp = G.OUT && (G.OUT.compare || G.OUT.same); const A = { id: 'INVSCH-A', type: 'sub', pid: 'P1', sub: "Ann's Drywall", po: 'D101', amt: 2500, recvDate: T, schedId: 'A' };
  if (typeof cmp === 'function') { const two = cmp('bill', A, Object.assign({}, A, { id: 'INVSCH-B', schedId: 'B' })), same = cmp('bill', Object.assign({}, A, { schedId: '' }), Object.assign({}, A, { id: 'Z', schedId: '' }));
    t(two.outcome === 'none', 'two parts of $2,500 on one day are not "the same bill"', two); t(same.outcome === 'exact', 'a real double is still one', same); } else t(false, 'the double check could be asked', Object.keys(G.OUT || {})); }

console.log('the sub\'s portal');
{ const { createRequire } = await import('module'), req = createRequire(repo + '/netlify/functions/portal-access.js'), srv = process.argv[5] || repo + '/netlify/functions', pa = fs.readFileSync(srv + '/portal-access.js', 'utf8'), i0 = pa.indexOf('async function partnerInvoices(ctx){'), i1 = pa.indexOf('function scopeOut(', i0);
  const go = async (invs, events) => { const w = { console, Date, Math, Set, require: x => req(x), s: v => (v == null ? '' : String(v)).trim(), arr: v => (Array.isArray(v) ? v : []), num: v => +v || 0, money: v => Math.round((+v || 0) * 100) / 100, ymd: v => String(v || '').slice(0, 10), eq: x => x, payDateFor: () => '', rowIsSub: () => false,
      invState: iv => (/void/.test(iv.status) ? 'void' : /paid/.test(iv.status) ? 'paid' : /approved/.test(iv.status) ? 'approved' : 'submitted'), dbGet: async () => events, deletedTest: () => () => false };
    vm.createContext(w); vm.runInContext(pa.slice(i0, i1), w); return w.partnerInvoices({ sub: { id: 'SB1', name: "Ann's Drywall" }, jobs: [{ id: 'P1', name: 'Demo Kitchen' }], data: { invs, invoices: [] } }); };
  const made = { id: 'INVSCH-A', type: 'sub', pid: 'P1', subId: 'SB1', sub: "Ann's Drywall", amt: 5000, status: 'received', recvDate: T, schedId: 'A' }, ev = [{ id: 'E1', project_id: 'P1', created_at: '2027-03-15T12:00:00Z', data: { invId: 'SPI_E1', invNum: '88', amount: 4800, files: [{}] } }];
  const st = l => { const m = { exports: {} }; vm.runInNewContext('(function(module,exports,require,Buffer,process){' + fs.readFileSync(srv + '/_lib/subinvmake.js', 'utf8') + '})', { console })(m, m.exports, createRequire(repo + '/netlify/functions/_lib/subinvmake.js'), Buffer, process); return m.exports.agreementState({ pid: 'P1', scopes: [], invoices: l, row: { bidAmt: '5000' }, subId: 'SB1' }); };
  const a = await go([made], []); t(st(a).left === 5000, 'the bill the office made from the schedule does not take the room for the sub\'s own one', st(a));
  const b = await go([Object.assign({}, made, { amt: 4800, invNum: '88', ownBill: { id: 'SPI_E1' } })], ev); t(b.length === 1 && b[0].amount === 4800 && b[0].number === '88' && st(b).left === 200, 'their bill on ours: it shows once, and $200 is left', b);
  const c = await go([Object.assign({}, made, { status: 'approved' })], []); t(st(c).left === 0, 'an approved one counts', st(c)); }

console.log('who');
for (const role of ['Superintendent', 'Field Supervisor', 'Assistant Project Manager']) { L = world({ sched: [S('A')], role }); L.press('A'); t(L.item('A').completed && !L.w._crm.invoices.length && !L.el && !/\$|bill/i.test(L.say.join(' ')), role + ': only complete, no amount, no bill', [L.w._crm.invoices, L.say]); }
L = world({ sched: [S('A')], role: 'Project Manager', job: { pm: 'Somebody Else' } }); L.press('A'); t(L.item('A').completed && !L.w._crm.invoices.length, 'a PM on another PM\'s job: only complete', L.w._crm.invoices);
for (const role of ['Project Manager', 'Office', 'Admin']) { L = world({ sched: [S('A')], role }); L.press('A'); t(!!L.el, role + ': gets the step', L.say); }
L = world({ sched: [S('A')], wait: true }); L.press('A'); t(!L.item('A').completed && !L.w._crm.invoices.length && !L.el, 'the page does not know yet who it is: nothing happens, it says so', L.say);
L = world({ sched: [S('A', { vendor: '' })] }); L.press('A'); t(L.box === 1 && L.item('A').completed, 'our own crew: the question about the percent as before', L.box);

console.log('other places');
const form = lines.find(l => l.includes('var _sn=W.target.value,_bidAmt=""')) || '', f0 = form.indexOf('W=>{var _sn=W.target.value,_bidAmt=""'), f1 = form.indexOf('Y({...L,sub:_sn,amt:L.amt||_bidAmt})}', f0) + 'Y({...L,sub:_sn,amt:L.amt||_bidAmt})}'.length;
{ const X = world({ invoices: [{ id: 'I1', type: 'sub', pid: 'P1', sub: "Ann's Drywall", amt: 3000, status: 'approved' }] }); let out = null; const c = { window: X.w, Wt: X.w._crm.projects, L: { pid: 'P1', amt: '' }, Y: v => { out = v; } }; vm.createContext(c); vm.runInContext('(' + form.slice(f0, f1) + ')', c)({ target: { value: "Ann's Drywall" } }); t(out && String(out.amt) === '2000', 'the sub invoice form offers what is left ($2,000), not the bid', out); }
{ const O = await (async () => { const m = { exports: {} }; vm.runInNewContext('(function(module,exports){' + cf('onesource-core.js') + '})', { console })(m, m.exports); return m.exports; })(); const p = { id: 'P1', name: 'Demo Kitchen', status: 'Active', subs: [{ id: 'R1', subId: 'SB1', name: "Ann's Drywall", bidAmt: 5000, status: 'Awarded' }] }, inv = i => ({ id: i, type: 'sub', pid: 'P1', sub: i === 'I1' ? "Ann's Drywall" : 'Anns Drywall LLC', amt: 5000, status: 'received', recvDate: T, desc: 'Demo — from schedule' });
  const f = O.jobFlags({ projects: [p], invoices: [inv('I1'), inv('I2')], subs: [{ id: 'SB1', name: "Ann's Drywall" }] }, p).filter(x => x.code === 'sub_over_po'); t(f.length === 1 && /^Billed more than the bid: Ann's Drywall · bid \$5,000\.00 · billed \$10,000\.00 · \$5,000\.00 too much/.test(f[0].what) && (f[0].list || []).length === 3 && f[0].fix, 'Data check: "Billed more than the bid" with the numbers, the bills and a link', f);
  t(!O.jobFlags({ projects: [p], invoices: [inv('I1'), Object.assign(inv('I2'), { status: 'void' })], subs: [] }, p).some(x => x.code === 'sub_over_po'), 'the extra one voided: the line is gone'); }

console.log('the customer\'s draft at a milestone');
{ const i0 = lines.findIndex(l => l.startsWith('window._gcClientInvoiced = function')), i1 = lines.findIndex(l => l.startsWith('// ── ACCOUNTS: who we bill')); const chunk = lines.slice(i0, i1).join('\n');
  for (const [a, b, m] of [[25, 30, '25% and 30%, one milestone'], [100, 100, 'straight to 100% twice']]) {
    const store = { inv: [], pend: [] }, w = { console, localStorage: { getItem: () => null, setItem() {} } }; w.window = w; const job = { id: 'P1', name: 'Demo Kitchen', contract: 20000, pct: 0, drawSchedule: '25/50/25' }; w._crm = { projects: [job], invoices: [], changeOrders: [] };
    w._gcFindProject = id => w._crm.projects.find(p => p.id === id); w._gcDay = () => T; w._gcAutoGate = () => true; w._gcDrawMilestones = () => [{ n: 1, at: 25, share: 25, pctOfContract: .25 }, { n: 2, at: 75, share: 50, pctOfContract: .5 }, { n: 3, at: 100, share: 25, pctOfContract: .25 }]; w._gcDrawInvoiced = () => null; w._gcPT2Note = () => {};
    w._gcMoneyStrip = { toBill: p => { const billed = w._crm.invoices.filter(i => i.pid === p.id && i.type === 'client').reduce((n, i) => n + i.amt, 0); return { base: 20000, billed, left: 20000 - billed, cos: 0 }; } };
    w._setInvoices = f => store.pend.push(f); w._setProjects = () => {}; w._gcMergeInvoices = l => store.pend.push(c => (c || []).concat(l.filter(x => !(c || []).some(y => y.id === x.id)))); vm.createContext(w); vm.runInContext(chunk, w);
    w._gcFindProject = id => w._crm.projects.find(p => p.id === id); w._gcSetProjectPct('P1', a); await new Promise(r => setTimeout(r, 5)); w._gcSetProjectPct('P1', b); let list = []; store.pend.forEach(f => { list = f(list); }); t(list.length === 1, 'two items finished before the list is drawn again (' + m + '): one draft', list.map(x => [x.drawType, x.amt])); } }
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
