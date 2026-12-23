/* patch PMEXP: the one same-purchase check with a PERSON's entry and the copy that comes in by itself. node tools/tests/test_PMEXP_fn.mjs — made-up data. */
import { createRequire } from 'module'; const B = createRequire(import.meta.url)('../../netlify/functions/_lib/samebuy.js');
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i))); };
const T = o => Object.assign({ id: 'H1', pid: 'P1', vendor: 'Home Depot', amt: 84.12, date: '2026-12-22', source: 'field', typed: true, by: 'Demo PM', status: 'approved' }, o);
const M = o => Object.assign({ id: 'EXPM-1', mailId: 'MM-1', pid: 'P1', vendor: 'THE HOME DEPOT #0999', amt: 84.12, date: '2026-12-22', source: 'email:receipts@', by: 'receipts@ (automatic)', invNum: 'H0101-202020', receipt: 'sb:crm-files/demo.pdf', receiptName: 'r.pdf', status: 'pending', enteredAt: '2026-12-23' }, o);
const C = o => Object.assign({ id: 'IMP1', pid: '', vendor: 'HOME DEPOT 0999 MEMPHIS', amt: 84.12, date: '2026-12-24', source: 'cc', ccRef: 'x1', by: 'CC import', status: 'pending' }, o);
let r = B.sweep([T(), M()]); ok(r.archive.length === 1 && r.archive[0].id === 'EXPM-1' && r.archive[0].keep === 'H1' && !r.flag.length, 'typed + its e-mailed receipt = one; the typed one stays', r);
r = B.sweep([M({ enteredAt: '2026-12-20', pid: '' }), T({ savedAt: '2026-12-23' })]); ok(r.archive[0] && r.archive[0].keep === 'H1', 'the e-mail came first: still the PM\'s own entry stays (it has the job)', r);
const j = B.join(T({ amt: 84 }), M(), B.handMatch(T({ amt: 84 }), M()), 'now'); ok(j.amt === 84.12 && j.amtTyped === 84 && j.invNum === 'H0101-202020' && j.receipt === 'sb:crm-files/demo.pdf' && j.pid === 'P1' && j.vendor === 'Home Depot', 'typed $84: the exact cents, receipt and number are filled in', j);
ok(B.unjoin(j, 'EXPM-1', 'now').amt === 84, 'not the same after all: the typed amount comes back');
r = B.sweep([j, Object.assign(M(), { archived: true, _dupOf: 'H1', status: 'duplicate' }), C()]); ok(r.archive.length === 1 && r.archive[0].id === 'IMP1' && r.archive[0].keep === 'H1', 'then the card charge comes in too: joined as well', r);
r = B.sweep([T(), T({ id: 'H2' }), M()]); ok(r.archive.length === 1, 'two typed entries, one receipt: only one is joined', r);
const no = (h, a, m) => ok(!B.handMatch(h, a), 'left alone: ' + m);
no(T(), M({ pid: 'P2' }), 'on another job'); no(T(), M({ amt: 86.4 }), 'another amount'); no(T({ amt: 84.5 }), M({ amt: 84.12 }), 'typed cents that differ'); no(T(), M({ date: '2026-12-10' }), 'twelve days apart'); no(T(), M({ vendor: 'Lowes' }), 'another store');
no(T({ ticketNo: 'Z99887' }), M(), 'another receipt number'); no(T({ paidOwn: true }), C(), '"pay me back" and a company card charge'); no(T(), M({ amt: -84.12 }), 'a return'); no(T({ notSameAs: ['EXPM-1'] }), M(), 'a person said not the same');
r = B.sweep([M(), M({ id: 'EXPM-2', mailId: 'MM-2', invNum: '', receipt: '' })]); ok(!r.archive.length && r.flag.length === 1, 'two automatic ones: the office still decides, as before', r);
console.log('PMEXP: ' + (bad ? bad + ' failed' : 'all passed')); process.exit(bad ? 1 : 0);
