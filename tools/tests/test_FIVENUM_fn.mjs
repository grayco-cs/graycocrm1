/* patch FIVENUM, no browser: the five morning numbers are the pages' own totals. node test_FIVENUM_fn.mjs [build-dir]   made-up jobs only */
import path from 'path'; import { fileURLToPath } from 'url'; import { page, world, tally, el } from './lib/cutpage.mjs';
const P = page(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), T = tally(), ok = T.ok, tick = () => new Promise(r => setImmediate(r));
if (P.line('window._gcFiveAcct = function') < 0) { ok(false, 'the page has the five numbers'); T.end(); }
const D = n => { const d = new Date(Date.now() + n * 864e5); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const LAST = (() => { const d = new Date(); d.setDate(0); return D(Math.round((d - Date.now()) / 864e5)); })();
const J = (id, o) => ({ id, name: 'Sample ' + id, status: 'active', pm: 'Demo PM', contract: 0, ...o });
const projects = [J('V1', { contract: 1000 }), J('V2', { contract: 9000 }), J('V3', { contract: 100, status: 'completed' }), J('V4'), J('V5', { contract: 500, status: 'on_hold' }), J('V6', { contract: 700, status: 'lost' })];
const invoices = [{ id: 'C1', type: 'client', pid: 'V2', invNum: '1', amt: 5000, date: D(-45), dueDate: D(-15), status: 'sent' }, { id: 'C2', type: 'client', pid: 'V2', invNum: '2', amt: 1200.4, date: D(-5), dueDate: D(25), status: 'sent' }, { id: 'C3', type: 'client', pid: 'V1', invNum: '3', amt: 640.35, date: D(-40), status: 'paid', paid: true, paidDate: D(0) }, { id: 'C4', type: 'client', pid: 'V1', invNum: '4', amt: 77, date: LAST, status: 'paid', paid: true, paidDate: LAST },
  { id: 'B1', type: 'sub', pid: 'V2', sub: 'Sub One', amt: 700.1, recvDate: D(-14), date: D(-14), status: 'approved' }, { id: 'B2', type: 'supplier', pid: 'V2', supplier: 'Shop One', amt: 210, recvDate: D(-3), date: D(-3), dueDate: D(0), status: 'approved' }, { id: 'B3', type: 'supplier', pid: 'V2', supplier: 'Shop One', amt: 333, recvDate: D(-3), date: D(-3), dueDate: D(40), status: 'approved' }, { id: 'B4', type: 'sub', pid: 'V2', sub: 'Sub One', amt: 88, recvDate: D(-3), date: D(-3), status: 'void' }];
const expenses = [['E1', 'V1', 1500], ['E2', 'V3', 900], ['E3', 'V4', 50], ['E4', 'V5', 500], ['E5', 'V6', 5000]].map(([id, pid, amt]) => ({ id, pid, amt, vendor: 'Shop ' + id, date: D(-10), status: 'approved', category: 'Materials' }));
const users = [{ id: 'u', name: 'Demo Admin', role: 'Admin', payType: 'owner', active: true }];
const w = world(P, { projects, invoices, expenses, users, store: { grayco_user: 'Demo Admin' } }); w._gcIsMoneyIn = () => false; w.idbGet = async () => []; w.CSS = {}; w.performance = performance; w.React = null; w._gcAcctOpenSaw = '';
for (const t of ['W._gcPartPaid = now;', 'W._gcCostGate = function(e){', 'window._gcSpendRows = function(opts)', 'W._gcYearMoney = W._gcDashMoney = {', 'window._gcFiveAcct = function']) w.run(P.block(t));
await w._gcRefreshSpend(); await tick(); let again = 0;
const a = w._gcFiveAcct(() => again++); ok(a.bills === null, 'before the cards and payroll are read: bills say loading, not a part of the number'); await tick(); await tick(); ok(again === 1, 'and the row draws again once they are in');
const f = w._gcFiveAcct(), m = w._gcAcctModel({ jobsPeriod: 'all' });
ok(f.owed.total === 6200.4 && f.owed.total === m.ar.totals.all && f.owed.n === 2 && f.owed.total === w._gcAcctARTotal(), 'Owed to us = Accounting, Money in', f.owed);
ok(f.bills.total === Math.round((m.out.totals.late + m.out.totals.thisFri) * 100) / 100 && f.bills.n === 2 && f.bills.total === 910.1, 'Bills due this week = Accounting, Bills due (late + this Friday)', [f.bills, m.out.totals]);
const now = new Date(), y = now.getFullYear(), mo = now.getMonth() + 1; ok(f.collected.total === 640.35 && f.collected.total === w._gcYearMoney.collected(null, y, null, mo) && f.collected.n === 1, 'Collected this month = the year pages for this month; last month is not in it', [f.collected, w._gcYearMoney.collected(null, y, null, mo)]);
const l = m.jobs.rows.filter(r => r.losing).map(r => r.pid); ok(f.losing.n === 1 && l.join() === 'V1', 'Jobs losing money: an open job over its contract; not a finished or lost one, not one with no contract yet, not one exactly at its contract', l);
w._gcContractWithCOs = id => (projects.find(p => p.id === id) || {}).contract + (id === 'V1' ? 800 : 0); ok(w._gcFiveAcct().losing.n === 0, 'a signed change order that covers the costs takes the job off');
/* who sees them, and what the row says */
let role = 'owner', rdy = false; const five = el(); five.isConnected = true; w._gcDashViews = { role: () => role }; w._gcDashMoney = { ready: () => rdy }; w._gcLeadsHub = { bidsDue: () => 3 }; w.run(P.block('W._gcFive = { on: on'));
const F = w._gcFive, txt = () => five.innerHTML.replace(/<[^>]+>/g, '|');
ok(['owner', 'exec', 'office'].every(r => { role = r; return F.on(true, false); }) && ['pm', ''].every(r => { role = r; return !F.on(true, false); }), 'admins and office only: a PM, an APM, a superintendent never'); role = 'owner'; ok(!F.on(false, false) && !F.on(true, true), 'not on "My Jobs" and not while looking at one person');
F.ref(five); ok((five.innerHTML.match(/loading…/g) || []).length === 5 && !/\$/.test(txt()), 'before the first pull: loading, never $0.00', txt()); rdy = true; F.paint(); ok(/\$6,200\.40/.test(txt()) && /\$910\.10/.test(txt()) && /\$640\.35/.test(txt()) && /Bids due\|\|3\|/.test(txt()) && !/loading/.test(txt()), 'then the five amounts, cents and all', txt());
role = 'pm'; F.paint(); ok(five.innerHTML === '', 'the sign-in turns out to be a PM: the numbers are taken away');
T.end();
