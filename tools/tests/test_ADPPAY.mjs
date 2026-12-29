// test_ADPPAY.mjs <build-dir> — patch ADPPAY in the real page (offline harness_N, MADE-UP people, banks and subs only).
// The Netlify function adp.js runs for real in this process (its database table mocked in memory), behind the harness.
//   A. Payroll opens on 🏦 ADP hand-off: "ADP not connected yet — use the export file"; the paydays of the 1st and the 15th (patch PAYREL)
//   B. the period's input sheet from the CRM (time clock hours; a person with no hours is FLAGGED, not invented; a 1099
//      contractor is left off); Ready is blocked until the flag is explained; Draft → Ready → Sent → Paid, kept in the cloud
//   C. the ADP file: pay-data layout, file numbers + hours, no bank columns by default, NO sub
//   D. direct deposit: refused while the server is not set up ("isn't set up for bank info yet"); then saved, shown masked,
//      revealed by the admin (logged); the number is never in this browser's storage or in gc_kv
//   E. the office: sees the ADP tab and masked bank info, has no Reveal
//   F. 🧾 Sub check run: in by Wednesday → that Friday, Thursday → the next; a "same as payroll" sub joins the payroll pay
//      date's run; Pay now needs a reason and logs it; mark paid with a check number
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn, cloud } = H;
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

/* ── the real function, its table in memory ── */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
['PAYROLL_ENC_KEY', 'ADP_CLIENT_ID', 'ADP_CLIENT_SECRET', 'ADP_CERT', 'ADP_KEY', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
const ADP = require(BUILD + '/netlify/functions/adp.js');
const BANK = new Map(); let TABLE_OK = false;
Object.assign(ADP._D, {
  async tableExists(){ return TABLE_OK; },
  async tableGet(k){ return BANK.has(k) ? JSON.parse(JSON.stringify(BANK.get(k))) : null; },
  async tableList(p){ return [...BANK.keys()].filter(k => k.startsWith(p)).map(k => ({ key: k, value: JSON.parse(JSON.stringify(BANK.get(k))) })); },
  async tablePut(k, v){ BANK.set(k, JSON.parse(JSON.stringify(v))); }
});
/* the harness's first admin account and its office account: picked by role, never by name */
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'office');
const WHO = { [ADMIN]: { role: 'admin', payrollFlag: false }, [OFFICE]: { role: 'staff', payrollFlag: true } };
let CUR = ADMIN;
onFn('adp', async ({ body }) => { const w = Object.assign({ ok: true, email: CUR, active: true }, WHO[CUR]); const r = await ADP._core.op(w, body || {}); return { status: r.code, body: r.out }; });

/* ── dates from today (the real clock, Chicago) ── */
const C = require(BUILD + '/tools/adppay_block.js');
const pad = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const TODAY = ymd(new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })));
const add = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
/* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th. "Paid through" = the Saturday two work weeks before the last one this payday pays */
const PRV = require(BUILD + '/netlify/functions/_lib/payreview.js'), SPV = require(BUILD + '/netlify/functions/_lib/subpay.js'), LASTD = PRV.periodFor(PRV.sched({}), TODAY).lastDay, PT = add(LASTD, -14), NOWP = PRV.periodFor(PRV.sched({ payPaidThrough: PT }), TODAY);
const R = NOWP.payday, WEEKS = SPV.paydays(SPV.cal({}, {}), R, 0, 1), CUT = WEEKS[0].cutoff, R3 = WEEKS[1].payDate;   /* the next payday, the last day a sub bill can come in for it, the payday after it */
const CFG = C.cfgOf({ adp: { anchorPayDate: R, lagDays: 2, coCode: 'DM1', fileNos: { 'P-crew': '000201', 'P-none': '000202', 'P-pm': '000203' } } });
const PER = { id: 'ADP_' + R, start: NOWP.start, end: NOWP.end, payDate: R };
const D1 = add(PER.end, -3), D2 = add(PER.end, -2);

/* ── made-up company ── */
ACCOUNTS[OFFICE].role = 'staff';
resetCloud();
cset('users', [
  { id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Olive Office', email: OFFICE, role: 'Office Admin', active: true },
  { id: 'u-crew', name: 'Casey Crew', email: 'crew.demo@example.test', role: 'Crew', active: true },
  { id: 'u-none', name: 'Nolan Nohours', email: 'none.demo@example.test', role: 'Crew', active: true }]);
cset('payrollProfiles', [
  { id: 'P-crew', userId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hourlyRate: 25, otAfter: 40, period: 'biweekly', active: true },
  { id: 'P-none', userId: 'P-none', name: 'Nolan Nohours', payType: 'hourly', hourlyRate: 20, otAfter: 40, period: 'biweekly', active: true },
  { id: 'P-1099', userId: 'P-1099', name: 'Cora Contract', payType: 'contractor_1099', annualSalary: 26000, period: 'biweekly', active: true }]);
cset('timesheets', [
  { id: 'T1', user: 'Casey Crew', date: D1, clockIn: '07:00', clockOut: '15:00' },
  { id: 'T2', user: 'Casey Crew', date: D2, clockIn: '07:00', clockOut: '17:00' }]);
/* the ADP numbers come only from the APPROVED run (owner 12/14) */
cset('payrollRuns', [{ id: 'RUN-1', from: PER.start, to: PER.end, payDate: PER.payDate, status: 'approved', approvedBy: 'Tess Owner', approvedAt: new Date().toISOString(), lines: [
  { userId: 'P-crew', name: 'Casey Crew', payType: 'hourly', hours: 18, otHours: 0, rate: 25, gross: 450 },
  { userId: 'P-none', name: 'Nolan Nohours', payType: 'hourly', hours: 0, otHours: 0, rate: 20, gross: 0 },
  { userId: 'P-1099', name: 'Cora Contract', payType: 'contractor_1099', taxType: '1099', gross: 1000 }] }]);
cset('payrollSettings', { companyName: 'Demo Co LLC', payPaidThrough: PT, /* the CRM's one pay schedule (patch PAYREL) */ adp: { anchorPayDate: R, companies: [{ id: 'construction', coCode: 'DM1' }], companyOf: { 'P-crew': 'construction', 'P-none': 'construction' }, fileNos: CFG.fileNos } });
const SUBS = [{ id: 'SB1', company: 'Weekly Demo Roofing', name: 'Weekly Demo Roofing' }, { id: 'SB2', company: 'Biweekly Demo Framing', name: 'Biweekly Demo Framing', payTerms: 'nextpayroll' },   /* the sub's existing pay terms */
  { id: 'SB3', company: 'Manual Demo Hauling', name: 'Manual Demo Hauling' }];
cset('subs', SUBS); cset('vendors', []);
const INV = [
  { id: 'IW', type: 'sub', sub: 'Weekly Demo Roofing', invNum: 'W-1', amt: 1500, status: 'approved', recvDate: add(CUT, -7), date: add(CUT, -7) },     /* in long before the Wednesday */
  { id: 'IT', type: 'sub', sub: 'Weekly Demo Roofing', invNum: 'T-1', amt: 700, status: 'approved', recvDate: add(CUT, -6), date: add(CUT, -6) },      /* in before the Wednesday too */
  { id: 'IL', type: 'sub', sub: 'Weekly Demo Roofing', invNum: 'L-1', amt: 310, status: 'approved', recvDate: add(CUT, 1), date: add(CUT, 1) },      /* the day after the cut-off Wednesday: the next payday (owner 12/28) */
  { id: 'IB', type: 'sub', sub: 'Biweekly Demo Framing', invNum: 'B-1', amt: 900, status: 'approved', recvDate: add(CUT, -7), date: add(CUT, -7) }       /* a week before the Wednesday */
];
cset('invs', INV); cset('invoices', INV);
cset('gc_checkrun_settings', { cutoffDay: 3, payDay: 5, weeksAfter: 0, requireApproval: true, requireCompliance: false });
cset('gc_tombstones', {}); cset('projects', []); cset('leads', []); cset('schedule', []);

const A = await computer('admin', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');localStorage.setItem('gc_checkrun_settings', JSON.stringify({cutoffDay:3,payDay:5,weeksAfter:0,requireApproval:true,requireCompliance:false}))}catch(e){}`] });
ok(await signIn(A, ADMIN, 30000), '0 the admin signs in');
await waitFor(A, () => !!(window.__GC_PAY && window._gcAdpRender && window.__GC_PAY.isAdmin() && window._crm && (window._crm.invoices || window._crm.invs || []).length >= 3), null, 120000);
await waitFor(A, async () => { const v = await window.idbGet('payrollSettings'); return !!(v && v.adp && v.adp.anchorPayDate); }, null, 60000);
await sleep(2500);
const body = () => A.ev(() => (document.getElementById('_payBody') || {}).innerText || '');
const click = sel => A.ev(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);

console.log('A. the ADP tab');
for (let i = 0; i < 4; i++) { await A.ev(() => window._gcOpenPayroll()); if (await waitFor(A, () => !!document.querySelector('#gc-payroll-mount [data-tab]') && !!document.querySelector('[data-adp-per]'), null, 15000).catch(() => false)) break; } await sleep(2500);   /* a busy machine: opened when the page is ready */
let tabs = await A.ev(() => [...document.querySelectorAll('#gc-payroll-mount [data-tab]')].map(b => b.getAttribute('data-tab')));
ok(tabs[0] === 'adp' && tabs[1] === 'subrun' && tabs.includes('run'), 'Payroll opens with 🏦 ADP hand-off first (Run Payroll kept)', tabs);
let txt = await body();
ok(/ADP not connected yet — use the export file/.test(txt), '"ADP not connected yet — use the export file"');
ok(/1st and the 15th/.test(txt) && !/Every 2 weeks|First period starts/i.test(txt), 'the CRM\'s one pay schedule: the 1st and the 15th', txt.slice(0, 2500));
ok(await A.ev(id => !!document.querySelector('[data-adp-per="' + id + '"]'), PER.id), 'the current period is listed', PER);

console.log('B. the input sheet');
await A.ev(p => document.querySelector('[data-adp="open"][data-pay="' + p + '"]').click(), R);
await waitFor(A, () => !!document.querySelector('[data-adp-period]'), null, 30000);
const rows = await A.ev(() => [...document.querySelectorAll('[data-adp-row]')].map(tr => ({ key: tr.getAttribute('data-adp-row'), inc: tr.querySelector('[data-inc]').checked,
  reg: (x => x ? (x.value != null && x.tagName === 'INPUT' ? x.value : x.textContent) : tr.children[3].textContent)(tr.querySelector('[data-f="regHours"]')).trim(), flags: tr.querySelector('[data-adp-rowflags]').textContent })));
const by = k => rows.find(r => r.key === k) || {};
ok(by('P-crew').reg === '18' && by('P-crew').flags === '', 'hours from the time clock (8 + 10 = 18), no flag', by('P-crew'));
ok(/^[0—–-]?$/.test(by('P-none').reg) && /No time-clock hours/.test(by('P-none').flags), 'no clock-ins → a flag, no hours made up', by('P-none'));
ok(by('P-1099').inc === false, 'the 1099 contractor is left off the ADP file');
ok(await A.ev(() => document.querySelector('[data-adp="to"][data-to="ready"]').disabled), 'Mark Ready is blocked while a flag is open');
await A.ev(() => { [...document.querySelectorAll('[data-adp-row]')].forEach(tr => { if (tr.querySelector('[data-adp-rowflags]').textContent) tr.querySelector('[data-f="notes"]').value = tr.getAttribute('data-adp-row') === 'P-none' ? 'on leave this period' : 'checked with ADP'; }); document.querySelector('[data-adp="save"]').click(); });
await sleep(1500);
await click('[data-adp="to"][data-to="ready"]'); await sleep(1500);
ok(await A.ev(() => (document.querySelector('[data-adp-period] [data-adp-chip]') || {}).getAttribute('data-adp-chip')) === 'ready', 'explained with a note → Ready (locked)');
ok(await A.ev(() => !document.querySelector('[data-row]')), '…the sheet is locked while Ready');

console.log('C. the ADP file');
await A.ev(() => { window.__cap = []; const o = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(t => window.__cap.push(t)); return o.call(URL, b); }; });
await click('[data-adp="download"]'); await sleep(1500);
const csv = await A.ev(() => (window.__cap || [])[0] || '');
const lines = csv.trim().split(/\r\n/);
ok(/^Co Code,Batch ID,File #,Reg Hours,O\/T Hours,Earnings 3 Code/.test(lines[0]), 'ADP pay-data layout', lines[0]);
ok(lines.some(l => /^DM1,GC\d{4},000201,18\.00,/.test(l)), 'Casey: company code, batch, file #, 18.00 hours', lines);
ok(!/Routing|Account #/.test(csv) && !/Cora|Demo Roofing|Demo Framing/.test(csv), 'no bank columns by default; no 1099 contractor and no sub in the file');
await click('[data-adp="to"][data-to="sent"]'); await sleep(1200);
await click('[data-adp="to"][data-to="paid"]'); await sleep(3000);
const cl = (cget('payrollSettings') || {}).adp || {};
const cp = (cl.periods || {})[PER.id] || {};
ok(cp.status === 'paid' && (cp.history || []).map(h => h.to).join() === 'ready,sent,paid' && (cl.sendLog || []).length === 1, 'Draft → Ready → Sent → Paid kept in the cloud (payroll-only payrollSettings), with who / when', { st: cp.status, h: cp.history });

console.log('D. direct deposit');
await click('[data-adp="back"]'); await sleep(1500);
txt = await body();
ok(/isn't set up for bank info yet/.test(txt), 'no PAYROLL_ENC_KEY / table → "the server isn\'t set up for bank info yet"');
let r = await A.ev(() => fetch('/.netlify/functions/adp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'bankSave', empKey: 'P-crew', routing: '000000000', account: '00001111' }) }).then(r => r.status));
ok(r === 503 && BANK.size === 0, 'a save is refused and nothing is kept anywhere');
process.env.PAYROLL_ENC_KEY = crypto.randomBytes(32).toString('base64'); TABLE_OK = true;
await A.ev(() => { window._gcAdpReset(); window._gcPayrollRender(); }); await sleep(2000);
await click('[data-adp="loadBank"]'); await sleep(1500);
await A.ev(() => document.querySelector('[data-adp="editBank"][data-key="P-crew"]').click()); await sleep(800);
function aba(p8){ const d = p8.split('').map(Number); for (let c = 0; c < 10; c++) { const x = d.concat([c]); if ((3 * (x[0] + x[3] + x[6]) + 7 * (x[1] + x[4] + x[7]) + (x[2] + x[5] + x[8])) % 10 === 0) return x.join(''); } }
const ACCT = '8' + String(crypto.randomInt(1000000, 9999999)) + '2468', ROUT = aba('03300003');
await A.ev(([a, rt]) => { const f = document.querySelector('[data-adp-form="P-crew"]'); f.querySelector('[data-bf="bankName"]').value = 'Demo Credit Union'; f.querySelector('[data-bf="routing"]').value = rt; f.querySelector('[data-bf="account"]').value = a; document.querySelector('[data-adp="saveBank"]').click(); }, [ACCT, ROUT]);
await sleep(2000);
let acct = await A.ev(() => document.querySelector('[data-adp-acct="P-crew"] [data-adp-account]').textContent);
ok(acct === '••••2468', 'saved; shown masked', acct);
ok(!(await A.ev(a => document.body.innerHTML.includes(a), ACCT)), 'the full number is not on the page');
await A.ev(() => document.querySelector('[data-adp="reveal"][data-key="P-crew"]').click()); await sleep(1500);
acct = await A.ev(() => document.querySelector('[data-adp-acct="P-crew"] [data-adp-account]').textContent);
ok(acct === ACCT, 'the admin reveals it');
await A.ev(() => document.querySelector('[data-adp="hide"][data-key="P-crew"]').click()); await sleep(800);
await click('[data-adp="audit"]'); await sleep(1200);
const audit = await A.ev(() => (document.querySelector('[data-adp-audit]') || {}).innerText || '');
ok(/reveal/.test(audit) && /add/.test(audit) && /••••2468/.test(audit) && !audit.includes(ACCT), 'the log: add + reveal, last 4 only', audit);
const ls = await A.ev(() => { let t = ''; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); t += k + '=' + localStorage.getItem(k); } for (let i = 0; i < sessionStorage.length; i++) t += sessionStorage.getItem(sessionStorage.key(i)); return t; });
ok(!ls.includes(ACCT) && !ls.includes(ROUT), 'never in localStorage / sessionStorage');
const idb = await A.ev(async a => { const dbs = indexedDB.databases ? await indexedDB.databases() : []; let hit = false;
  for (const d of dbs) { await new Promise(res => { const q = indexedDB.open(d.name); q.onsuccess = () => { const db = q.result; const names = [...db.objectStoreNames]; if (!names.length) { db.close(); return res(); }
    const tx = db.transaction(names, 'readonly'); let left = names.length; names.forEach(n => { const g = tx.objectStore(n).getAll(); g.onsuccess = () => { try { if (JSON.stringify(g.result).includes(a)) hit = true; } catch (e) {} if (!--left) { db.close(); res(); } }; g.onerror = () => { if (!--left) { db.close(); res(); } }; }); }; q.onerror = () => res(); }); }
  return hit; }, ACCT);
ok(!idb, 'never in IndexedDB');
ok(![...cloud.values()].some(x => JSON.stringify(x.value).includes(ACCT)), 'never in gc_kv');
ok(![...BANK.values()].some(v => JSON.stringify(v).includes(ACCT)), 'the server table holds it encrypted only');

console.log('E. the office');
const B = await computer('office', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${OFFICE}')}catch(e){}`] });
CUR = OFFICE;
ok(await signIn(B, OFFICE, 30000), 'the office signs in');
await waitFor(B, () => !!(window.__GC_PAY && window._gcAdpRender && window.__GC_PAY.canSee()), null, 120000);
await sleep(2000);
await B.ev(() => window._gcOpenPayroll());
await waitFor(B, () => !!document.querySelector('[data-adp="loadBank"]'), null, 30000);
await B.ev(() => document.querySelector('[data-adp="loadBank"]').click());
await waitFor(B, () => !!document.querySelector('[data-adp-acct="P-crew"] [data-adp-account]'), null, 30000);
const off = await B.ev(() => ({ acct: (document.querySelector('[data-adp-acct="P-crew"] [data-adp-account]') || {}).textContent, reveal: !!document.querySelector('[data-adp="reveal"]'), sched: !!document.querySelector('[data-adp="saveSched"]') }));
ok(off.acct === '••••2468' && !off.reveal && !off.sched, 'the office sees it masked, no Reveal, cannot change the schedule', off);
r = await B.ev(() => fetch('/.netlify/functions/adp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'bankReveal', empKey: 'P-crew' }) }).then(r => r.status));
ok(r === 403, 'the server refuses the office a reveal');
await B.close(); CUR = ADMIN;

console.log('F. the sub check run');
await A.ev(() => window._gcOpenPayrollTab('subrun')); await sleep(2000);
const runIds = async d => { await A.ev(d => { const s = document.getElementById('_srDate'), P = n => new Date(Date.parse(d + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10); /* a bank holiday on that Friday: the run is on the work day before */ s.value = [d, P(1), P(2)].find(x => [...s.options].some(o => o.value === x)) || ''; s.onchange(); }, d); await sleep(1200);
  return A.ev(() => [...document.querySelectorAll('[data-sr-line]')].map(x => x.getAttribute('data-sr-line')).sort().join()); };
const R2 = await A.ev(d => window._gcPayDateAdjust ? window._gcPayDateAdjust(d) : d, R);   /* a bank holiday on that Friday: paid the work day before */
let ids = await runIds(R);
ok(ids === 'IB,IT,IW', 'payday ' + R + ': the bills in by Wednesday + the "same as payroll" sub (payroll pay date ' + R + ')', ids);
/* that run is over on most days and no longer offered in the list: ask the rule itself, with the page's own bills */
ids = await A.ev(([d, cfg]) => { const c = window._gcAdp.core, day = n => new Date(Date.parse(d + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10), r = window._gcPayDateAdjust ? window._gcPayDateAdjust(d) : d;
  return c.subRun(r, (window._crm.invoices || []).map(x => Object.assign({}, x)), c.crsOf({}), cfg, day(9), window._gcSubTerms).lines.map(l => l.id).sort().join(); }, [add(R, -7), CFG]);
ok(ids === '', 'the biweekly sub is NOT in the weekly run a week earlier', ids);
ids = await runIds(R3);
ok(ids.split(',').includes('IL'), 'the invoice of the day after goes to the next payday ' + R3, ids);
const due = await A.ev(async ([a, b]) => { const x = await window._gcChecksDue(a), y = await window._gcChecksDue(b); return [x.subs.map(r => r.id).sort().join(), y.subs.map(r => r.id).sort().join()]; }, [add(R, -7), R]);
ok(!due[0].includes('IB') && due[1].includes('IB') && due[1].includes('IW') && !due[1].includes('IL'), 'the Friday "Checks to write" list follows the sub schedules too (biweekly sub waits for the payroll date)', due);
await A.ev(() => { document.getElementById('_pnInv').value = 'IT'; document.getElementById('_pnReason').value = ''; document.querySelector('[data-sr="payNow"]').click(); }); await sleep(1000);
ok(/needs a reason/.test(await A.ev(() => (document.getElementById('_srMsg') || {}).textContent || '')), 'Pay now without a reason is refused');
await A.ev(() => { document.getElementById('_pnInv').value = 'IT'; document.getElementById('_pnReason').value = 'crew leaves town Monday'; document.getElementById('_pnRef').value = '5521'; document.querySelector('[data-sr="payNow"]').click(); });
const cloudInv = async (id, f) => { let x = {}; for (let i = 0; i < 40; i++) { x = ((cget('invs') || []).find(v => v.id === id)) || {}; if (f(x)) break; await sleep(500); } return x; };
const it = await cloudInv('IT', x => x.status === 'paid');
const itPage = await A.ev(() => { const x = ((window._crm.invoices || window._crm.invs || []).find(v => v.id === 'IT')) || {}; return { status: x.status, paidVia: x.paidVia }; });
ok(it.status === 'paid' && it.paidVia === 'pay-now' && it.payNow && it.payNow.reason === 'crew leaves town Monday' && it.checkNo === '5521', 'Pay now: paid outside the run, on the existing invoice', { cloud: it, page: itPage });
const crs = cget('gc_checkrun_settings') || {};
ok((crs.payNowLog || []).some(x => x.invId === 'IT' && x.reason === 'crew leaves town Monday' && x.by), 'Pay now is logged with who and why', crs.payNowLog);
ids = await runIds(R);
await A.ev(() => { document.querySelector('[data-srref="IW"]').value = '1001'; document.querySelector('[data-sr="paid"][data-id="IW"]').click(); }); const iw = await cloudInv('IW', x => x.status === 'paid');
ok(iw.status === 'paid' && iw.checkNo === '1001' && iw.paidRun === R2, 'Mark paid with a check number', iw);
await A.ev(() => window._gcOpenPayrollTab('subrun')); await sleep(1500);
const sched0 = await A.ev(() => [...document.querySelectorAll('[data-srsched]')].map(x => x.getAttribute('data-srsched') + '=' + x.value).join('|'));
ok(/^Weekly Demo Roofing=weekly\|Biweekly Demo Framing=payroll\|Manual Demo Hauling=weekly/.test(sched0), 'per-sub schedules come from the existing sub pay terms; a new sub is weekly', sched0);
await A.ev(() => { const x = [...document.querySelectorAll('[data-srsched]')].find(x => x.getAttribute('data-srsched') === 'Manual Demo Hauling'); x.value = 'manual'; document.querySelector('[data-sr="saveSched"]').click(); });
let sb3 = {}; for (let i = 0; i < 40; i++) { sb3 = ((cget('subs') || []).concat(cget('vendors') || []).find(x => x && (x.company || x.name) === 'Manual Demo Hauling' && x.payTerms)) || {}; if (sb3.payTerms) break; await sleep(500); }
ok(sb3.payTerms === 'manual', 'changing it saves the pay terms with the CRM\'s own vendor / sub terms tool (no second store)', { sb3, msg: await A.ev(() => (document.getElementById('_srMsg') || {}).textContent) });
const due2 = await A.ev(async d => { const iv = { id: 'IM', type: 'sub', sub: 'Manual Demo Hauling', amt: 60, status: 'approved', recvDate: d, date: d };
  return { pd: window._gcSubPayDate(iv), terms: window._gcSubTerms(iv) }; }, add(R, -2));
ok(due2.terms === 'manual' && due2.pd === '', 'a "per invoice / manual" sub gets no automatic pay date (paid with Pay now)', due2);
const dlg = A.dialogs.filter(d => d.type === 'alert' || d.type === 'confirm' || d.type === 'prompt');
ok(!dlg.length, 'no blocking popups', dlg);
const errs = (A.errs || []).filter(e => !/ResizeObserver/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await A.close();
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
