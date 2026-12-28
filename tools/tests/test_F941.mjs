// test_F941.mjs <build-dir> — patch F941: the read-only 🧾 Form 941 worksheet in a real (headless) browser.
// Owner signed in (offline harness GC_HARNESS, default the session scratchpad's wN/harness_N.mjs), MADE-UP payroll only:
// Payroll → 🧾 Form 941 shows Q3 2026 by default with the hand-checked numbers of tools/tests/test_F941_fn.mjs'
// simpler cousin below; the office does not get the tab; the tax calendar's Form 941 row has "📄 Form 941 numbers";
// Copy / CSV work; nothing is written to payroll data; no page errors.
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const { computer, sleep, waitFor, resetCloud, ACCOUNTS, cget, cset } = await import(pathToFileURL(HARNESS).href);
const { chromium } = createRequire(HARNESS)('playwright');
const build = process.argv[2];
if (!build) { console.error('usage: node test_F941.mjs <dir with index.html>'); process.exit(2); }
const shared = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
chromium.launch = async () => ({ newContext: o => shared.newContext(o), close: async () => {}, isConnected: () => shared.isConnected() });   /* the shared harness asks isConnected() */
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

const ADMIN = 'wjohnson@grayco-cs.com', OFFICE = 'office@grayco-cs.com';
const PDFLIB = process.env.PDFLIB_JS || (process.cwd() + '/vendor/pdf-lib-1.17.1.min.js') /* the repo's vendored copy (was an old session folder) */;
const USERS = [
  { id: 'UA1', name: 'Tess Owner', email: ADMIN, role: 'Admin', active: true, payType: 'owner' },
  { id: 'U5', name: 'Office', email: OFFICE, role: 'Office', active: true, payType: 'salary' },
  { id: 'UT1', name: 'Avery Testworth', email: 'avery.test@example.test', role: 'Crew', active: true, payType: 'hourly', hourlyRate: 25 },
  { id: 'UT2', name: 'Blake Sampleton', email: 'blake.test@example.test', role: 'Crew', active: true, payType: 'salary', salary: 52000 }];
const r2 = v => Math.round(v * 100) / 100;
const L = (name, gross, fed, x) => Object.assign({ empId: name, name, payType: 'hourly', gross, taxable: gross, medWages: gross, ssWages: gross, fed,
  ss: r2(gross * .062), med: r2(gross * .0145), addlMed: 0, state: 0, futa: 0, suta: 0, status: 'approved', checkNo: '1' }, x);
// biweekly: Q3 pay dates 7/10, 7/24, 8/7, 8/21, 9/4, 9/18 (period = payDate−13 … payDate; 9/5–9/18 includes Sept 12)
const PD = ['2026-07-10', '2026-07-24', '2026-08-07', '2026-08-21', '2026-09-04', '2026-09-18'];
const back = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
const RUNS = PD.map((pd, i) => ({ id: 'RF' + i, from: back(pd, 13), to: pd, payDate: pd, status: 'approved', createdBy: 'Tess Owner',
  lines: [L('Avery Testworth', 2000, 200), L('Blake Sampleton', 1000, 80, { payType: 'salary' })].concat(i === 5 ? [L('Ad Vendor LLC', 750, 0, { payType: 'contractor_1099', ss: 0, med: 0, ssWages: 0 })] : []) }));
// per run: wages 3000, fed 280, EE FICA 124+29+62+14.5 = 229.50 → 941 liability 280 + 3000×0.153 = 739.00
const PAYS = [{ id: 'TXPa', kind: '941', date: '2026-08-14', amount: 1478 }, { id: 'TXPb', kind: '941', date: '2026-09-15', amount: 1478 }];   // Sept's 1,478 not recorded
resetCloud();
cset('payrollSettings', { companyName: 'Test Co LLC', companyAddr: '100 Test Way, Memphis, TN 38103', ein: '12-3456789' }); cset('gc_payroll_approvals', []);
cset('users', USERS); cset('payrollRuns', RUNS); cset('payrollTaxPayments', PAYS); cset('payrollProfiles', []); cset('gc_tombstones', {}); cset('timesheets', []);

async function signIn(c, email){
  const p = c.page(); await p.route(/pdf-lib\.min\.js/, r => r.fulfill({ path: PDFLIB, contentType: 'text/javascript' }));
  await p.goto('https://app.local/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 }) /* the shared harness keeps a request open: wait for the document, not 'load' */; await sleep(2500);
  if (await p.locator('#gc-auth-email').count()) { await p.locator('#gc-auth-email').fill(email); await p.locator('#gc-auth-password').fill(ACCOUNTS[email].pw || 'pw'); await sleep(300);
    const bb = await p.locator('#gc-auth-submit').boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); }
  await waitFor(c, async () => !!(window.__GC_PAY && window._gcF941 && window.__GC_PAY.canSee()) && (await window.__GC_PAY.runs()).length >= 6, null, 120000, 400);
}
const A = await computer('A', { build });
const p = A.page();
await signIn(A, ADMIN);
await sleep(5000);
await waitFor(A, () => !!window.__GC_F941__ && !!window._gcF941CanSee && window._gcF941CanSee(), null, 120000, 400).catch(() => 0); await sleep(1500);   /* the page loads once more right after the sign-in */
ok(await A.ev(() => !!window.__GC_F941__ && window._gcF941CanSee()), 'owner signed in; patch F941 loaded; the owner may see it');
const before = await A.ev(async () => JSON.stringify([(await window.idbGet('payrollRuns') || []).map(r => { const o = { ...r }; ['payday', 'date', 'updatedAt', 'stubsIssuedAt' /* the pay stub stamp the page sets by itself some seconds after opening */].forEach(k => delete o[k]); return o; }), await window.idbGet('payrollTaxPayments')]));

await A.ev(() => window._gcOpenPayrollTab('f941')); await sleep(2500);
const tabs = await A.ev(() => [...document.querySelectorAll('#gc-payroll-mount [data-tab]')].map(b => b.getAttribute('data-tab')));
ok(tabs.includes('f941'), 'Payroll has the 🧾 Form 941 tab', tabs);
await waitFor(A, () => !!document.querySelector('[data-f941] [data-f941-line="12"]'), null, 20000, 300);
const shown = await A.ev(() => {
  const v = n => { const r = document.querySelector('[data-f941] tr[data-f941-line="' + n + '"]'); return r ? r.lastElementChild.textContent.trim() : null; };
  return { title: (document.querySelector('[data-f941]') || {}).innerText.slice(0, 80), L1: v('1'), L2: v('2'), L3: v('3'), L5e: v('5e'), L6: v('6'), L7: v('7'), L12: v('12'), L13: v('13'), L14: v('14'),
    m1: v('Month 1'), m3: v('Month 3'), tot: v('Total'), warns: [...document.querySelectorAll('[data-f941-warn]')].map(w => w.textContent) };
});
ok(/Q3 2026/.test(shown.title), 'it opens on the last ended quarter (Q3 2026)', shown.title);
ok(shown.L1 === '2', 'line 1 = 2 employees (the 1099 vendor is not counted)', shown.L1);
ok(shown.L2 === '$18,000.00' && shown.L3 === '$1,680.00', 'lines 2 and 3', [shown.L2, shown.L3]);
ok(shown.L5e === '$2,754.00' && shown.L6 === '$4,434.00' && shown.L7 === '$0.00' && shown.L12 === '$4,434.00', 'lines 5e, 6, 7, 12', shown);
ok(shown.L13 === '$2,956.00' && shown.L14 === '$1,478.00', 'line 13 = recorded deposits; line 14 = balance due', [shown.L13, shown.L14]);
ok(shown.m1 === '$1,478.00' && shown.m3 === '$1,478.00' && shown.tot === '$4,434.00', 'Part 2 monthly liability totals line 12', [shown.m1, shown.m3, shown.tot]);
ok(shown.warns.some(w => /does not equal line 12/.test(w)), 'the red warning: line 13 ≠ line 12', shown.warns);

const reg = await A.ev(() => ({ rows: document.querySelectorAll('[data-f941-register] tr[data-f941-reg-row]').length, tot: (document.querySelector('[data-f941-register] tr[data-f941-reg-total]') || {}).innerText || '' }));
ok(reg.rows === 12 && /\$18,000\.00/.test(reg.tot) && /\$1,680\.00/.test(reg.tot), 'Payroll register: 6 pay dates × 2 employees, grand total = line 2 / line 3', reg);
const pdfName = await (async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => null), p.locator('[data-f941-pdf]').click()]); return dl ? dl.suggestedFilename() : null; })();
ok(pdfName === 'Form941_Q3_2026_DRAFT.pdf', '📄 Filled Form 941 (PDF) downloads', pdfName);
const csvName = await (async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.locator('[data-f941-csv]').click()]); return dl ? dl.suggestedFilename() : null; })();
ok(csvName === 'Form941_Q3_2026.csv', 'Download CSV', csvName);
await p.locator('[data-f941-copy]').click(); await sleep(600);
ok(await A.ev(() => /Copied/.test(document.querySelector('[data-f941-copy]').textContent)), 'Copy all numbers');
await p.locator('[data-f941-q]').selectOption('2026-2'); await sleep(2000);
ok(await A.ev(() => /Q2 2026/.test(document.querySelector('[data-f941]').innerText) && [...document.querySelectorAll('[data-f941-warn]')].some(w => /No approved payroll was paid in April/.test(w.textContent))), 'another quarter (Q2, no runs) shows the red no-payroll warning');

// the tax calendar's Form 941 row
await A.ev(() => window._setView('admin')); await sleep(3000);
const btn = await A.ev(() => { const r = document.querySelector('tr[data-tax-item="941q"]'); return r ? !!r.querySelector('[data-f941-open]') : null; });
if (btn === null) console.log('  (tax calendar not on the Admin page in this build — button check skipped)');
else {
  ok(btn, 'the tax calendar\'s "Form 941 — quarterly" row has "📄 Form 941 numbers"');
  await p.locator('tr[data-tax-item="941q"] [data-f941-open]').first().click(); await sleep(3000);
  ok(await A.ev(() => !!document.querySelector('[data-f941]')), 'the button opens the worksheet');
}
// the quarterly approval item (one per quarter, owners + the office)
await A.ev(() => window._gcF941Ensure(true)); await A.ev(() => window._gcF941Ensure(true));
const recs = await A.ev(() => JSON.parse(localStorage.getItem('gc_payroll_approvals') || '[]').filter(x => x.kind === 'f941'));
ok(recs.length === 1 && recs[0].id === 'f941_2026_Q3' && recs[0].status === 'waiting' && recs[0].due === '2026-11-02' && recs[0].numbers.L12 === 4434, 'ONE Form 941 approval record for Q3 2026 (asked twice), due 2026-11-02', recs);
const it = await A.ev(() => window._gcF941Items().map(x => x.title + ' | ' + x.sub));
ok(it.length === 1 && /Form 941 for Q3 2026 is ready/.test(it[0]) && /L12 \$4,434\.00/.test(it[0]), 'it is on ✅ Approvals with the key numbers', it);
await A.ev(() => window._gcF941OpenCard('f941_2026_Q3')); await sleep(2500);
ok(await A.ev(() => !!document.querySelector('#_gcF941Card [data-ok]') && /How to file/.test(document.querySelector('#_gcF941Card').innerText) && /EFTPS/.test(document.querySelector('#_gcF941Card').innerText)), 'the card: Approve (owner), How to file, EFTPS');
await p.locator('#_gcF941Card [data-ok]').click(); await sleep(1500);
ok(await A.ev(() => JSON.parse(localStorage.getItem('gc_payroll_approvals')).find(x => x.id === 'f941_2026_Q3').status === 'approved'), 'Approve → approved, ready to file');
await A.ev(() => { const c = document.getElementById('_gcF941Card'); if (c) c.remove(); });
const B = await computer('B', { build }); await signIn(B, OFFICE); await sleep(4000);
let seen = null; for (let i = 0; i < 40 && !seen; i++) { await sleep(1500); seen = await B.ev(() => (window._gcF941Items() || []).map(x => x.title)[0] || null); }
ok(!!seen && /approved, ready to file/.test(seen), 'the office sees the same item (synced)', seen);
ok(await B.ev(() => !(window.__GC_PAY.isAdmin()) && !window._gcF941CanSee() && window._gcF941CanFile()), 'office: no worksheet tab, but may file');
await B.ev(() => window._gcF941OpenCard('f941_2026_Q3')); await sleep(2500);
const pb = B.page();
ok(await B.ev(() => !document.querySelector('#_gcF941Card [data-ok]') && !!document.querySelector('#_gcF941Card [data-pdf]') && !!document.querySelector('#_gcF941Card [data-copy]')), 'office card: PDF + Copy all, no Approve button');
await pb.locator('#_gcF941Card [data-fc]').fill('EFILE-TEST-1'); await pb.locator('#_gcF941Card [data-filed]').click(); await sleep(1500);
const fr = await B.ev(() => JSON.parse(localStorage.getItem('gc_payroll_approvals')).find(x => x.id === 'f941_2026_Q3'));
ok(fr && fr.status === 'filed' && fr.confirm === 'EFILE-TEST-1' && /^\d{4}-\d{2}-\d{2}$/.test(fr.filedOn), 'office: Mark filed with date + confirmation', fr && { st: fr.status, c: fr.confirm, d: fr.filedOn });
ok(await B.ev(() => window._gcF941Items().length === 0), 'a filed quarter leaves ✅ Approvals');
let cloudN = -1; for (let i = 0; i < 30; i++) { await sleep(1000); let v = cget('gc_payroll_approvals'); if (typeof v === 'string') v = JSON.parse(v); cloudN = (Array.isArray(v) ? v : []).filter(x => x.id === 'f941_2026_Q3' && x.status === 'filed').length; if (cloudN === 1) break; }
ok(cloudN === 1, 'the cloud keeps ONE Q3 2026 record, filed', cloudN);
const after = await A.ev(async () => JSON.stringify([(await window.idbGet('payrollRuns') || []).map(r => { const o = { ...r }; ['payday', 'date', 'updatedAt', 'stubsIssuedAt' /* the pay stub stamp the page sets by itself some seconds after opening */].forEach(k => delete o[k]); return o; }), await window.idbGet('payrollTaxPayments')]));
ok(before === after, 'read-only: payroll runs and tax payments are unchanged', before === after ? undefined : (() => { let i = 0; while (before[i] === after[i]) i++; return { before: before.slice(Math.max(0, i - 90), i + 160), after: after.slice(Math.max(0, i - 90), i + 160) }; })());
const errs = (A.errs || []).concat(B.errs || []).filter(e => /PAGEERROR/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await shared.close();
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
