/* patch ACCTNOW: the rules behind typing jobs into a running account (made-up data; no browser):  node tools/tests/test_ACCTNOW_fn.mjs
   an account stays open when its invoices are paid · a big project with the same customer, address and name stays its own project · a small job has
   its own place and dates · one invoice, one payment, one cost are counted once · the office note stays in the office. */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import fs from 'fs';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), rq = createRequire(path.join(R, 'x.js'));
let n = 0, bad = 0; const ok = (c, t, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 900))); }, tr = f => { try { return f(); } catch (e) { return { err: String(e.message) }; } };
const AJ = rq('./netlify/functions/_lib/acctjob.js'), D = rq('./dupes-core.js'), DJ = rq('./dupjob-core.js'), PM = rq('./photo-match-core.js'), OS = rq('./onesource-core.js');
const at = new Date().toISOString(), old = '2026-10-01T15:00:00.000Z';
const A = { id: 'P_A', name: 'Sample First Bank', client: 'Sample First Bank', clientPhone: '901-555-0133', address: '100 Sample Main St, Memphis, TN 38103', status: 'active', acctJob: true, autoPO: 'S100', createdAt: old, workOrders: [] };
const B = { id: 'P_B', name: 'Sample First Bank', client: 'Sample First Bank', clientPhone: '901-555-0133', address: '100 Sample Main St, Memphis, TN 38103', status: 'active', contract: 90000, autoPO: 'S101', createdAt: at };

for (const f of ['./payreview-core.js', './netlify/functions/_lib/payreview.js']) {
  const P = rq(f), mo = { ok: true, billed: 200 };
  ok(P.paidCloseout({ ...A }, mo, {}, at, '', at).ok === false, f + ': every invoice so far is paid, the account stays Active');
  ok(P.paidCloseout({ ...B }, mo, {}, at, '', at).ok === true, f + ': an ordinary paid job is completed as before');
}
ok(fs.readFileSync(R + '/payreview-core.js', 'utf8') === fs.readFileSync(R + '/netlify/functions/_lib/payreview.js', 'utf8'), 'both payroll files are the same');

/* a big project with the same customer, address and name */
for (const [x, y, w] of [[A, B, 'the project is typed after the account'], [B, A, 'the account is made after the project']]) {
  ok(D.compare('job', y, x).outcome === 'none', w + ': not a double', D.compare('job', y, x));
  const g = D.guard('job', [x], [x, y], {}); ok(g.list.length === 2 && !g.merged.length && !g.likely.length, w + ': both stay, nothing is asked', g.merged);
  ok(PM.guardNew(y, [x]).outcome === 'none', w + ': the page does not fold it in', PM.guardNew(y, [x]));
}
ok(!DJ.groups([A, B]).length, 'they are not on the double-jobs list'); ok(DJ.groups([B, { ...B, id: 'P_C' }]).length === 1 && D.compare('job', B, { ...B, id: 'P_C' }).outcome === 'likely', 'two ordinary copies of one job are still found (with a contract: a person is asked, patch JOBAPART)');
ok(D.compare('job', { ...A, qbId: 'Q100' }, { ...A, id: 'P_Z', acctJob: undefined, qbId: 'Q100' }).outcome === D.compare('job', { ...B, qbId: 'Q100' }, { ...B, id: 'P_Z', qbId: 'Q100' }).outcome, 'the same imported record twice is still one');

/* a small job: its own place and dates */
const long = '7777 Sample Germantown Parkway, Building 12, Suite 400, Memphis, TN 38138';
const w = AJ.clean({ title: 'Fix the door', unit: 'Lobby', address: long, price: '240', requestedAt: '2026-10-02', doneAt: '2026-10-05', what: 'Door sticks', notes: 'Demo Sub quoted 80' }, { id: 'WO-1' });
ok(w.address === long && w.doneAt === '2026-10-05' && w.requestedAt === '2026-10-02', 'the full address and the real dates are kept', w);
const i1 = AJ.invoiceFor(A, w, { at, date: '2026-10-06', num: '3101', sent: true }) || {};
ok(i1.date === '2026-10-06' && i1.created === '2026-10-06' && i1.invNum === '3101' && i1.status === 'sent' && i1.sentDate === '2026-10-06' && !i1.due, 'an invoice typed in later has its own date and number, and no due date that starts reminders', i1);
ok((i1.lines || [{}])[0].desc.includes(long), 'the whole address is on the invoice line', i1.lines);
ok(AJ.invoiceFor(A, w, { at }).status === 'draft', 'without that it is a draft as before');
ok(AJ.invoiceFor(A, w, { at }).id !== AJ.invoiceFor(A, { ...w, id: 'WO-2' }, { at }).id, 'two invoices made in the same moment are two');
ok(AJ.splitJob(A, w, { at }).address.startsWith(long), 'made its own job, it has its own address', AJ.splitJob(A, w, { at }).address);
const cv = AJ.custView({ ...A, workOrders: [w] }, [], {})[0]; ok(cv.unit.includes(long) && !/quoted/.test(JSON.stringify(cv)), 'the customer sees the place, never the office note', cv);
const fi = AJ.fromIntake({ id: 'L', name: 'Pat Sample', notes: 'office words' }, 'lead', at, 'x'); ok(!/office words/.test(fi.title + fi.what) && fi.notes === 'office words', 'office notes of a lead stay office notes', fi);

/* money */
const acc = { ...A, workOrders: [{ id: 'WO-1', title: 'A', price: 100 }, { id: 'WO-2', title: 'B', price: 300 }] }, sh = { ...AJ.invoiceForMany(acc, acc.workOrders, { at }), status: 'partial', payments: [{ id: 'p', amount: 200, amt: 200, date: '2026-10-20' }], amountPaid: 200 };
const m1 = tr(() => AJ.moneyOf(acc, acc.workOrders[0], [sh])), m2 = tr(() => AJ.moneyOf(acc, acc.workOrders[1], [sh]));
ok(m1.invoiced === 100 && m1.paid === 50 && m1.owed === 50 && m2.paid === 150 && m2.owed === 150, 'half of a shared invoice is paid: each small job shows its part', [m1, m2]);
const t = AJ.totals(acc, [sh], [{ pid: 'P_A', woId: 'WO-1', amt: 20 }]); ok(t.invoiced === 400 && t.paid === 200 && t.owed === 200 && t.cost === 20, 'and the sum is the invoice, once', t);
const E = (id, woId) => ({ id, pid: 'P_A', type: 'expense', vendor: 'Sample Supply', amt: 48.5, date: '2026-10-05', category: 'Materials', status: 'approved', woId }), rows = l => OS.cost.rows({ expenses: l, invoices: [], register: [] }).rows.length;
ok(rows([E('E1', 'WO-1'), E('E2', 'WO-2')]) === 2, 'the same part bought twice on one day for two small jobs is two costs'); ok(rows([E('E1'), E('E2')]) === rows([E('E1', 'WO-1'), E('E2', 'WO-1')]), 'everything else as before');

/* the question at a new job */
const mt = (n, l) => tr(() => DJ.match({ ...n, status: 'active' }, l.map(x => ({ ...x, status: 'active' })), {}).outcome);
ok(mt(B, [A]) === 'none' && mt(A, [B]) === 'none', 'a new big job of the account’s customer is not asked about, nor put into the account', [mt(B, [A]), mt(A, [B])]); ok(mt({ ...B, id: 'P_B2', name: B.name }, [B]) !== 'none' && mt({ ...A, id: 'P_A2' }, [A]) !== 'none', 'two of the same kind are, as before');

/* a big project of the account: a person says so */
const L = [A, { ...B, acctPid: 'P_A' }, { ...B, id: 'P_D', name: 'Sample other', client: 'Someone else', clientPhone: '', address: '9 Else Rd' }], li = tr(() => AJ.linked(A, L).map(p => p.id).join());
ok(li === 'P_B', 'the account lists the project that was put on it', li); ok(!AJ.acctFor(L[1], L) && (AJ.acctFor(B, L) || {}).p === A, 'it is offered until a person has said so');

/* two people add one at the same moment */
const X = { id: 'WO-1', title: 'Mine', createdAt: '2026-12-29T14:00:01.000Z', createdBy: 'A' }, Y = { id: 'WO-1', title: 'Theirs', createdAt: '2026-12-29T14:00:00.000Z', createdBy: 'B' };
const u = (a, b) => { const r = tr(() => AJ.apart(a, b)); if (r.err) return r; const o = r.mine.slice(); r.theirs.forEach(x => { if (!o.some(y => y.id === x.id)) o.push(x); }); return o; }, s = l => Array.isArray(l) ? l.map(x => x.id + x.title).sort().join() : l;
ok(s(u([X], [Y])) === 'WO-1Theirs,WO-2Mine' && s(u([Y], [X])) === 'WO-1Theirs,WO-2Mine', 'both are kept, with the same numbers on both computers', [u([X], [Y]), u([Y], [X])]);
const one = u([X], [Y]); ok(s(u(one, [X])) === 'WO-1Theirs,WO-2Mine' && s(u(one, one)) === 'WO-1Theirs,WO-2Mine', 'and nothing is doubled the next time', u(one, [X]));
/* two people add a small job in the same seconds; the numbers were changed and both list the one invoice (test_ACCTTYPE two) */
{ const p = { id: 'P_Z', acctJob: true, workOrders: [{ id: 'WO-1', title: 'PM job', status: 'new', invoiceIds: ['I41'] }, { id: 'WO-2', title: 'Office job', status: 'done', invoiceIds: ['I41'] }] }, iv = [{ id: 'I41', pid: 'P_Z', type: 'client', amt: 40, status: 'sent', woId: 'WO-1', woTitle: 'Office job' }];
  const g = k => tr(() => AJ.moneyOf(p, p.workOrders[k], iv).invoiced); ok(g(0) === 0 && g(1) === 40, 'an invoice two small jobs list is on the one it names', [g(0), g(1)]);
  p.workOrders[1].title = 'Office job, new name'; ok(tr(() => AJ.moneyOf(p, p.workOrders[1], iv).invoiced) === 40, 'a small job that got a new name keeps its invoice'); }
console.log('ACCTNOW_fn ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
