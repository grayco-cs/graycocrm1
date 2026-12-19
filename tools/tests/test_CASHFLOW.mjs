// test_CASHFLOW.mjs [build-dir] [shots-dir] — patch CASHFLOW: Accounting → 📈 Cash Forecast (30 / 60 / 90 days).
//   A. node (cashflow-core.js): open invoices on the due date moved by the customer's pay history (≥ 3 paid invoices), past due →
//      this week, no due date → undated, sub bill net of retainage on its pay Friday + the retainage owed (undated), supplier bills,
//      pay app with / without a due date, retainage held, the deposit of a signed job, payroll runs (gross + employer taxes) and the
//      weekly estimate for Fridays with no run, card payment, recurring (monthly day / undated), manual items, what-ifs (delay, move,
//      skip, amount, "pay on the due date"), the weekly balance from the starting balance, 30/60/90 totals, the low-balance weeks.
//   B. the page (offline harness, made-up data): an admin opens Accounting → 📈 Cash forecast on the desktop tab bar; KPIs, chart,
//      list, undated; sets the starting balance + low line; adds a recurring expense, a one-off item and a what-if (all saved to
//      gc_cashflow); "Run docs/cashflow.sql first" while the table is missing; a PM sees no tab; nothing written to invoices / QuickBooks;
//      no dialogs, no page errors. Screenshots desktop 1440 + phone 390.
// Usage: node tools/tests/test_CASHFLOW.mjs . [shots dir]   (GC_HARNESS = harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };

const C = require(path.join(BUILD, 'cashflow-core.js'));
const U = C.util;
const pad = n => (n < 10 ? '0' : '') + n;
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const T = ymd(new Date()), D = n => U.addDays(T, n);

/* ══ made-up records (no real customer, sub or amount) ══ */
function world(){
  const hist = [1, 2, 3].map(i => ({ id: 'H' + i, type: 'client', client: 'Demo Builder LLC', pid: 'P1', amt: 1000, date: D(-100 - i * 20), dueDate: D(-70 - i * 20), status: 'paid', payments: [{ date: D(-70 - i * 20 + 14), amount: 1000 }] }));
  const invoices = hist.concat([
    { id: 'A1', type: 'client', client: 'Demo Builder LLC', pid: 'P1', amt: 10000, date: D(-20), dueDate: D(10), status: 'sent', invNum: '1001' },
    { id: 'B1', type: 'client', client: 'Demo Homeowner', pid: 'P2', amt: 5000, date: D(-35), dueDate: D(-5), status: 'sent', invNum: '1002', payments: [{ date: D(-10), amount: 1000 }] },
    { id: 'C1', type: 'client', client: 'Demo Homeowner', pid: 'P2', amt: 700, date: D(-3), status: 'sent', invNum: '1003' },
    { id: 'R1', type: 'client', client: 'Demo Builder LLC', pid: 'P1', amt: 900, date: D(-3), dueDate: D(3), status: 'sent', needsReview: true },
    { id: 'S1', type: 'sub', sub: 'Demo Drywall', pid: 'P1', amt: 4000, retainage: 400, recvDate: D(-1), status: 'received', invNum: 'S-77' },
    { id: 'S2', type: 'sub', sub: 'Demo Paint', pid: 'P1', amt: 800, recvDate: D(-30), status: 'paid' },
    { id: 'P1b', type: 'supplier', vendor: 'Demo Lumber', pid: 'P1', amt: 1200, dueDate: D(20), status: 'received' },
    { id: 'P2b', type: 'supplier', vendor: 'Demo Lumber', pid: 'P1', amt: 300, status: 'received' }
  ]);
  const projects = [
    { id: 'P1', name: 'Demo Warehouse', client: 'Demo Builder LLC', status: 'active', retainageBilled: 0,
      payApps: [{ id: 'PA1', n: 1, status: 'paid', due: 6000, retainage: 1000 }, { id: 'PA2', n: 2, status: 'queued', due: 8000, retainage: 2000, date: D(-2), dueDate: D(30) }, { id: 'PA3', n: 3, status: 'draft', due: 0 }] },
    { id: 'P2', name: 'Demo Kitchen', client: 'Demo Homeowner', status: 'active' },
    { id: 'P3', name: 'Demo Addition', client: 'Demo Family', status: 'active', contract: 50000, drawPlan: { key: 'r203050' } },
    { id: 'P4', name: 'Demo Old Job', client: 'Demo Family', status: 'active', payApps: [{ id: 'X1', n: 1, status: 'queued', due: 2500 }] }
  ];
  return { invoices, projects };
}
const fri = U.addDays(T, (5 - new Date(T + 'T12:00:00').getDay() + 7) % 7);
const HOOKS = {
  subPayDate: iv => U.addDays(iv.recvDate, (5 - new Date(iv.recvDate + 'T12:00:00').getDay() + 7) % 7 + 7),
  payAnchor: () => fri,
  drawsOf: p => p.drawPlan && p.drawPlan.key === 'r203050' ? [{ id: 'd1', amount: 10000, ms: 'signing', label: '20% deposit' }, { id: 'd2', amount: 15000, ms: 'pct50' }] : [],
  depositPaid: () => false
};

console.log('A. cashflow-core.js');
{
  const w = world();
  const raw = Object.assign({ today: T,
    payrollRuns: [{ id: 'RUN1', payDate: fri, from: D(-6), to: D(0), status: 'approved', lines: [{ gross: 3000, employerSS: 186, employerMed: 43.5 }, { gross: 1000, employerSS: 62, employerMed: 14.5 }] }],
    payrollProfiles: [{ id: 'pp1', name: 'Demo Crew', payType: 'hourly', hourlyRate: 25, period: 'weekly' }, { id: 'pp2', name: 'Demo Sub 1099', payType: 'contractor_1099', annualSalary: 52000, period: 'weekly' }, { id: 'pp3', name: 'Demo NoRate', payType: 'hourly' }],
    cards: [{ id: 'CC1', name: 'Demo Card', dueDay: 15 }], charges: [{ cardId: 'CC1', date: D(-3), amount: 450 }], reg: [],
    recurring: [{ id: 'r1', label: 'Demo rent', amount: 2500, freq: 'monthly', day: 1 }, { id: 'r2', label: 'Demo insurance', amount: 900, freq: 'monthly' }, { id: 'r3', label: 'Demo loan', amount: 0, freq: 'monthly', day: 5 }],
    manual: [{ id: 'm1', dir: 'in', label: 'Demo equipment sale', amount: 3000, date: D(40) }, { id: 'm2', dir: 'out', label: 'Demo tax bill', amount: 1500 }]
  }, w);
  const col = C.collect(raw, HOOKS);
  const it = k => col.items.find(x => x.key === k);
  ok(col.lags['demo builder llc'] && col.lags['demo builder llc'].days === 14 && col.lags['demo builder llc'].n === 3, 'pay history: Demo Builder pays 14 days after due (3 paid invoices); Demo Homeowner has no history', col.lags);
  ok(it('inv:A1').date === D(24) && it('inv:A1').due === D(10) && it('inv:A1').basis === 'pay history', 'open invoice A1: due +10, expected +24 (due + 14 day habit)', it('inv:A1'));
  ok(it('inv:B1').amount === 4000 && it('inv:B1').date === D(-5), 'B1: balance after the partial payment (4,000), on its due date (no history)', it('inv:B1'));
  ok(it('inv:C1').date === '' && it('inv:C1').basis === 'no due date', 'C1 has no due date → undated (the invoice date is not used as a guess)', it('inv:C1'));
  ok(!it('inv:R1') && !it('inv:H1'), 'a QuickBooks invoice that needs review and paid invoices are not counted');
  ok(it('sub:S1').amount === 3600 && it('sub:S1').date === HOOKS.subPayDate({ recvDate: D(-1) }) && it('subret:S1').amount === 400 && it('subret:S1').date === '', 'sub bill: 3,600 on its pay Friday; the 400 retainage owed is undated', [it('sub:S1'), it('subret:S1')]);
  ok(!it('sub:S2') && it('sup:P1b').date === D(20) && it('sup:P2b').date === '', 'paid sub bill left out; supplier bill on its due date; one with no due date → undated');
  ok(it('payapp:P1:PA2').amount === 8000 && it('payapp:P1:PA2').date === D(30) && !it('payapp:P1:PA1') && !it('payapp:P1:PA3') && it('payapp:P4:X1').date === '', 'pay apps: #2 waiting (8,000 on its due date); paid and draft ones left out; one with no due date → undated');
  ok(it('retin:P1').amount === 2000 && it('retin:P1').date === '', 'retainage held on the pay apps: 2,000, undated (no release date)');
  ok(it('dep:P3').amount === 10000 && it('dep:P3').date === '' && !it('dep:P1'), 'signed job with no deposit invoice: the 10,000 deposit, undated');
  ok(it('pay:RUN1').amount === 4000 && it('paytax:RUN1').amount === 306 && it('pay:RUN1').date === fri, 'payroll run: gross 4,000 and employer taxes 306 on its own line, this Friday');
  const est = col.items.filter(x => x.key.indexOf('payest:pp1:') === 0), estTax = col.items.filter(x => x.key.indexOf('paytaxest:pp1:') === 0), est1099 = col.items.filter(x => x.key.indexOf('paytaxest:pp2:') === 0);
  /* PAYBIWEEKLY (owner 12/18): a W-2 is paid every 2 weeks even when its old profile says weekly ($25 × 80 h); weekly is for a 1099 only */
  const pay1099 = col.items.filter(x => x.key.indexOf('payest:pp2:') === 0), gap = l => l.length > 1 ? Math.round((Date.parse(l[1].date) - Date.parse(l[0].date)) / 864e5) : 0;
  ok(est.length === 6 && gap(est) === 14 && est.every(x => x.amount === 2000 && x.est && x.date !== fri) && estTax.length === 6 && estTax[0].amount === 153 && !est1099.length && gap(pay1099) === 7, 'payroll estimate: W-2 2,000 every 2 weeks with no run (6 more), employer tax 153 each; the weekly 1099 every week with no tax; the run Friday not doubled', { n: est.length, first: est[0] });
  ok(col.unknown.some(u => /NoRate/.test(u.label)) && col.unknown.some(u => /loan/.test(u.label)), 'a pay profile with no rate and a recurring line with no amount are listed as "amount unknown", not counted');
  const rent = col.items.filter(x => x.key.indexOf('rec:r1:') === 0);
  ok(rent.length === 3 && rent.every(x => x.date.slice(8) === '01'), 'recurring rent on the 1st: 3 in the next 90 days', rent.map(x => x.date));
  ok(it('rec:r2') && it('rec:r2').date === '', 'recurring with no day entered → undated');
  ok(it('man:m1').date === D(40) && it('man:m2').date === '' && it('card:CC1').amount === 450, 'manual items (dated / undated) and the card payment');
  const f = C.forecast(col, { start: 20000, low: 15000 });
  const sumW = f.weeks.reduce((a, w) => a + w.net, 0);
  ok(Math.abs(f.weeks[f.weeks.length - 1].balance - (20000 + sumW)) < 0.01 && f.weeks.length >= 13, 'weekly balance = starting balance + every week\'s net (13+ weeks)');
  ok(f.items.find(x => x.key === 'inv:B1').pastDue && f.weeks[0].items.some(x => x.key === 'inv:B1'), 'past due B1 is counted in this week, marked past due');
  const und = f.undated.items.map(x => x.key).sort();
  ok(['card:CC1'].every(k => !und.includes(k)) && ['inv:C1', 'subret:S1', 'sup:P2b', 'payapp:P4:X1', 'retin:P1', 'dep:P3', 'rec:r2', 'man:m2'].every(k => und.includes(k)) && Math.abs(f.undated.in - (700 + 2500 + 2000 + 10000)) < 0.01, 'undated bucket holds every record with no date (in 15,200), and none of them is in a week', { und, in: f.undated.in });
  const in30 = f.items.filter(x => !x.skipped && x.when && x.when <= D(29) && x.dir === 'in').reduce((a, x) => a + x.amount, 0);
  ok(Math.abs(f.totals[30].in - in30) < 0.01 && f.totals[90].in >= f.totals[60].in && f.totals[60].in >= f.totals[30].in && f.totals[30].end === Math.round((20000 + f.totals[30].net) * 100) / 100, '30/60/90 totals add up, and the 30-day end balance = start + net', f.totals);
  ok(f.belowWeeks.length === f.weeks.filter(w => w.balance < 15000).length && (f.lowest.balance === Math.min(...f.weeks.map(w => w.balance))), 'weeks under the low-balance line and the lowest point', { below: f.belowWeeks, lowest: f.lowest });
  const g = C.forecast(col, { start: 20000, low: 15000, whatifs: [{ key: 'inv:A1', kind: 'delay', days: 30 }, { key: 'sup:P1b', kind: 'skip' }, { key: 'sub:S1', kind: 'move', date: D(50) }, { key: 'man:m1', kind: 'amount', amount: 1000 }, { key: 'x', kind: 'nolag', on: false }] });
  const gi = k => g.items.find(x => x.key === k);
  ok(gi('inv:A1').date === D(54) && gi('sup:P1b').skipped && gi('sub:S1').date === D(50) && gi('man:m1').amount === 1000 && Math.abs(g.totals[90].out - (f.totals[90].out - 1200)) < 0.01, 'what-ifs: A1 late 30 days, a bill left out, a bill moved, an amount changed (a switched-off what-if does nothing)', { a1: gi('inv:A1').date, out: [f.totals[90].out, g.totals[90].out] });
  const h = C.forecast(col, { start: 20000, whatifs: [{ key: '', kind: 'nolag' }] });
  ok(h.items.find(x => x.key === 'inv:A1').date === D(10), '"customers pay on the due date": A1 back on its due date');
  const n0 = C.forecast(col, {});
  ok(n0.start === null && n0.lowest === null && n0.belowWeeks.length === 0, 'no starting balance: no balance and no low-balance warning are invented');
  ok(JSON.stringify(raw.invoices) === JSON.stringify(world().invoices.map((x, i) => raw.invoices[i])), 'the records are not changed by the forecast');
}

/* ══ B. the page ══ */
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
if (!fs.existsSync(HARNESS)) { console.log('B. (no harness at ' + HARNESS + ' — page part skipped)'); }
else {
  console.log('B. the page (offline harness)');
  const H = await import(pathToFileURL(HARNESS).href);
  const ADMIN = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com';
  const w = world();
  H.resetCloud();
  H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  H.cset('projects', w.projects); H.cset('invs', w.invoices); H.cset('expenses', []); H.cset('customers', []); H.cset('gc_automation_pause', { paused: false });
  H.onFn('bid-inbox', ({ query }) => query.moneymail ? { ok: true, list: [], done: {} } : { ok: true, configured: false, items: [], rows: [], list: [] });
  /* the table is missing at first (docs/cashflow.sql not run) */
  let tableThere = false;

  const A = await H.computer('admin', { build: BUILD });
  await A.page().route(/\/rest\/v1\/gc_cashflow/, r => tableThere ? r.fallback() : r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":"PGRST205","message":"Could not find the table public.gc_cashflow"}' }));
  await H.signIn(A, ADMIN, 60000);
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcCashflow && window._gcAcctCF && (window._crm.invoices || []).length), null, 90000);
  await A.ev(() => window._setView('taxcenter'));
  /* TIMING: the 26 MB page is still parsing after sign-in and the simple tab bar (#acu-nav) is drawn by a late script; poll for it instead of 2.5 s */
  await H.waitFor(A, () => !!document.getElementById('gck-root') && document.readyState !== 'loading' && document.querySelectorAll('#acu-nav .acu-t').length > 0, null, 120000); await H.sleep(2500);
  const tabs = await A.ev(() => ({ acu: [...document.querySelectorAll('#acu-nav .acu-t')].map(b => b.textContent.trim()), k: [...document.querySelectorAll('#gck-tabs .gck-tab')].map(b => b.getAttribute('data-tab')) }));
  ok(tabs.acu.some(t => /Cash forecast/.test(t)) && tabs.k.includes('k_cf'), 'admin: 📈 Cash forecast in the desktop tab bar (after Next 8 weeks)', tabs);
  /* the "📋 New To-Do from GrayCo" toast (top right) can sit over the end of the tab bar for a few seconds — a person taps ✓ Got it first */
  await A.ev(() => { document.querySelectorAll('#gcn-card, #_gcTodoToast').forEach(x => { x.style.display = 'none'; }); });
  await A.page().click('#acu-nav [data-acu-go="cf"]').catch(() => {});
  await H.waitFor(A, () => !!document.querySelector('#gccf-root .gccf-svg'), null, 15000); await H.sleep(1500);
  const p1 = await A.ev(() => { const r = document.getElementById('gccf-root'); return { kpi: [...r.querySelectorAll('[data-kpi]')].map(e => e.getAttribute('data-kpi')), ban: [...r.querySelectorAll('.gccf-ban')].map(e => e.textContent), rows: r.querySelectorAll('[data-cf-list] tbody tr[data-key]').length, keys: [...r.querySelectorAll('[data-cf-list] tr[data-key]')].map(e => e.getAttribute('data-key')), bars: r.querySelectorAll('.gccf-in,.gccf-out').length, st: window._gcCashflow.state() }; });
  ok(JSON.stringify(p1.kpi) === '["30","60","90","undated"]' && p1.bars > 0 && p1.rows > 0, 'the screen: 30 / 60 / 90 / Undated tiles, the weekly chart, the item list', p1);
  ok(p1.ban.some(t => /Run docs\/cashflow\.sql first/.test(t)) && p1.st.state === 'missing', '"Run docs/cashflow.sql first" while the table is missing', p1.ban);
  ok(p1.keys.includes('inv:A1') && p1.keys.includes('sub:S1') && !p1.keys.includes('payapp:P4:X1'), 'dated items listed (A1, S1); the pay app with no due date only under Undated (the CRM itself stamps Net 30 / a pay Friday on invoices and bills with none)', { keys: p1.keys, sup: await A.ev(() => (window._crm.invoices || []).filter(x => x.type === 'supplier')) });
  /* the table now exists (the owner ran the SQL): reload the screen's store */
  tableThere = true;
  await A.ev(() => window._gcCashflow.load()); await A.page().click('#acu-nav [data-acu-go="w8"]').catch(() => {}); await H.sleep(600); await A.page().click('#acu-nav [data-acu-go="cf"]').catch(() => {});
  await H.waitFor(A, () => window._gcCashflow.state().state === 'ready' && !!document.querySelector('#gccf-root'), null, 10000);
  /* starting balance + low line */
  const pg = A.page();
  await pg.fill('#gccf-start', '20000'); await pg.click('[data-cf="savestart"]'); await H.sleep(500);
  await pg.fill('#gccf-low', '15000'); await pg.click('[data-cf="savelow"]'); await H.sleep(1500);
  const p2 = await A.ev(() => { const r = document.getElementById('gccf-root'); return { low: !!r.querySelector('.gccf-low'), bal: !!r.querySelector('.gccf-bal'), anchor: window._gcGetCashAnchor && window._gcGetCashAnchor(), m: window._gcCashflow.model() }; });
  const rowLow = (H.tables.other.gc_cashflow || []).find(r => r.id === 'setting:low');
  ok(p2.low && p2.bal && p2.anchor && p2.anchor.amount === 20000 && rowLow && rowLow.data.amount === 15000 && p2.m.low === 15000 && p2.m.start === 20000, 'starting balance (cash on hand) and the low-balance line saved; the balance line and the dashed low line are drawn', { anchor: p2.anchor, rowLow });
  /* recurring expense */
  await pg.click('[data-cf="recadd"]'); await pg.fill('#gccf-rl', 'Demo rent'); await pg.fill('#gccf-ra', '2500'); await pg.fill('#gccf-rd', '1'); await pg.click('[data-cf="recsave"]'); await H.sleep(1200);
  /* one-off item, undated */
  await pg.click('[data-cf="manadd"]'); await pg.selectOption('#gccf-md', 'out'); await pg.fill('#gccf-ml', 'Demo truck down payment'); await pg.fill('#gccf-ma', '6000'); await pg.click('[data-cf="mansave"]'); await H.sleep(1200);
  /* a what-if: A1 late 30 days */
  await pg.click('tr[data-key="inv:A1"] [data-cf="wi"]'); await pg.selectOption('#gccf-wik', 'delay'); await pg.fill('#gccf-wid', '30'); await pg.click('[data-cf="wisave"]'); await H.sleep(1200);
  const rows = H.tables.other.gc_cashflow || [];
  const m3 = await A.ev(() => { const m = window._gcCashflow.model(); const a1 = m.items.find(x => x.key === 'inv:A1'); return { a1: a1 && a1.date, wi: a1 && a1.whatif, rent: m.items.filter(x => x.cat === 'recurring' && x.date).length, man: m.undated.items.some(x => x.label === 'Demo truck down payment'), shown: !!document.querySelector('#gccf-wis') }; });
  ok(rows.some(r => r.kind === 'recurring' && r.data.label === 'Demo rent' && r.data.day === 1) && rows.some(r => r.kind === 'manual' && r.data.amount === 6000) && rows.some(r => r.kind === 'whatif' && r.data.key === 'inv:A1' && r.data.days === 30), 'recurring expense, one-off item and what-if saved to gc_cashflow', rows.map(r => r.kind + ':' + JSON.stringify(r.data).slice(0, 60)));
  ok(m3.a1 === D(54) && /delayed 30/.test(m3.wi) && m3.rent === 3 && m3.man && m3.shown, 'the forecast uses them: A1 moved 30 days (what-if), rent 3 times, the undated truck payment under Undated', m3);
  await pg.click('[data-cf="filter"][data-v="undated"]'); await H.sleep(500);
  const und = await A.ev(() => [...document.querySelectorAll('#gccf-root [data-cf-list] tr[data-key]')].map(e => e.getAttribute('data-key')));
  ok(und.includes('payapp:P4:X1') && und.includes('dep:P3') && und.includes('retin:P1') && !und.includes('inv:A1'), 'Undated filter lists the records with no date', und);
  if (SHOTS) { await pg.click('[data-cf="filter"][data-v="all"]'); await H.sleep(400); await A.ev(() => document.getElementById('gccf-root').scrollIntoView()); await H.sleep(300); await pg.screenshot({ path: SHOTS + '/cashflow_desktop.png' }); await A.ev(() => document.getElementById('gccf-list').scrollIntoView()); await H.sleep(300); await pg.screenshot({ path: SHOTS + '/cashflow_desktop_list.png' }); }
  /* archive, never purge */
  const manId = rows.find(r => r.kind === 'manual').id;
  await pg.click('[data-cf="filter"][data-v="undated"]'); await H.sleep(300);
  await pg.click('[data-cf="delman"][data-id="' + manId + '"]'); await H.sleep(1000);
  const after = (H.tables.other.gc_cashflow || []).find(r => r.id === manId);
  ok(after && after.archived === true, 'removing an item archives it (the row stays)');
  const same = await A.ev(() => { const snap = () => JSON.stringify([window._crm.invoices, window._crm.projects]); const a = snap(); window._gcCashflow.model(); document.querySelector('#gccf-root [data-cf="filter"][data-v="all"]').click(); document.querySelector('#gccf-root [data-cf="filter"][data-v="undated"]').click(); return a === snap(); });
  ok(same && !A.fn.some(f => /^qb/.test(f.name)), 'the forecast changes no invoice, bill or job record (same in memory before / after), no QuickBooks call');
  ok(!A.dialogs.length, 'no alert / confirm / prompt', A.dialogs);
  ok(!A.errs.filter(e => /cashflow|gccf|_gcCashflow/i.test(e)).length, 'no page errors from the forecast', A.errs.slice(0, 5));
  await A.close();

  /* phone (390) */
  const Ph = await H.computer('phone', { build: BUILD, mobile: true, viewport: { width: 390, height: 844 } });
  await H.signIn(Ph, ADMIN, 60000);
  await H.waitFor(Ph, () => !!(window._crm && window._setView && window._gcCashflow), null, 90000);
  /* the phone opens on the Field home; go to the desk screens the way 🖥 Desk does */
  await Ph.ev(() => { try { if (window._gcSetFieldMode) window._gcSetFieldMode(false); } catch (e) {} document.documentElement.classList.remove('_fieldmode', '_fmAppOpen', '_fm', 'gc-fh-on'); document.querySelectorAll('#_gcJobPick,#_gcJobDash,#_gcFieldHomeOv,#_gcAppTabs,#_gcAppHead,#_gcDeskBtn,#gc-fh-backfield,.gc-fh-sheet,._gcSheetOv').forEach(o => o.remove()); window._setView('taxcenter'); });
  await H.waitFor(Ph, () => !!document.querySelector('#gck-tabs .gck-tab[data-tab="k_cf"]'), null, 40000);
  await Ph.ev(() => document.querySelector('#gck-tabs .gck-tab[data-tab="k_cf"]').click());
  await H.waitFor(Ph, () => !!document.querySelector('#gccf-root .gccf-svg'), null, 15000); await H.sleep(1500);
  const ph = await Ph.ev(() => { const k = document.querySelector('.gccf-kpis'); return { w: document.documentElement.scrollWidth, kp: k ? getComputedStyle(k).gridTemplateColumns.split(' ').length : 0, st: window._gcCashflow.state() }; });
  ok(ph.kp === 2 && ph.w <= 392, 'phone: tiles two across, no sideways page scroll', ph);
  if (SHOTS) { await Ph.page().evaluate(() => { const st = document.createElement('style'); st.textContent = '#_gcJobPick,#_gcJobDash,#_gcFieldHomeOv,#gc-fh-tabs{display:none!important}'; document.head.appendChild(st); /* the Field home layer, for the picture only */ const r = document.getElementById('gccf-root'); if (r) r.scrollIntoView(); }); await Ph.page().screenshot({ path: SHOTS + '/cashflow_phone.png' }); await Ph.page().screenshot({ path: SHOTS + '/cashflow_phone_full.png', fullPage: true }); }
  await Ph.close();

  /* a PM: no tab, nothing drawn */
  const B = await H.computer('pm', { build: BUILD });
  await H.signIn(B, PM, 60000);
  await H.waitFor(B, () => !!(window._crm && window._setView && window._gcAcctCF) && document.readyState !== 'loading', null, 120000);   /* TIMING: page still parsing after sign-in */
  await B.ev(() => window._setView('taxcenter')); await H.sleep(4000);
  const pm = await B.ev(() => ({ tab: !!document.querySelector('[data-tab="k_cf"],[data-acu-go="cf"]'), may: window._gcAcctCF.isAdmin(), root: !!document.getElementById('gccf-root') }));
  ok(!pm.tab && !pm.may && !pm.root, 'a PM: no Cash forecast tab, no screen', pm);
  await B.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
