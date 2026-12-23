// test_PAGEASK.mjs <build-dir> — an admin (and everybody) gets its questions on the page, never in the browser's own boxes: the payroll / cash screen's questions follow each other and Cancel records nothing, a job's invoice amount, "no longer on the schedule". Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]); ['customers', 'leads', 'expenses', 'invs'].forEach(k => H.cset(k, []));
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Demo Homeowner', autoPO: 'T2001', status: 'active', type: 'Residential', contract: 9000, contractSigned: true, createdAt: ago(300), updatedAt: ago(5) }]);
const c = await H.computer('Adm', { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.__dlg = []; ['alert', 'confirm', 'prompt'].forEach(k => { window[k] = m => { window.__dlg.push(k + ': ' + m); return k === 'prompt' ? null : true; }; }); }] });
const q = () => c.ev(() => { const e = document.getElementById('gc-sheet'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
const asks = async re => { for (let i = 0; i < 25; i++) { const t = await q(); if (re.test(t)) return t; await H.sleep(200); } return false; };
const ans = async (v, w) => { await c.ev(([v, w]) => { const i = document.querySelector('#gc-sheet [data-gc-sheet-input]'); if (i && v != null) i.value = v; const b = [...document.querySelectorAll('#gc-sheet button')].find(b => b.textContent.trim() === w); if (b) b.click(); }, [v, w]); await H.sleep(350); };
const press = sel => c.ev(sel => { const b = document.querySelector(sel); if (b) b.click(); return !!b; }, sel);
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!(window._gcSheet && window._gcOpenAccounts && window._gcOpenJobsToInvoice && window._crm && (window._crm.projects || []).length), null, 60000); await H.sleep(3000);
  await c.ev(() => window._gcOpenAccounts()); await H.sleep(800); const led = () => c.ev(() => Object.keys(localStorage).filter(k => /account|ledger/i.test(k)).map(k => localStorage.getItem(k)).join('|')); const l0 = await led();
  ok(await press('#_acPay') && await asks(/Job payment amount/), 'payroll / cash: the amount is asked on the page'); await ans('1000', 'Save'); ok(await asks(/goes to PAYROLL/), '… then the %'); await ans('60', 'Save'); ok(await asks(/Note \/ job name/), '… then a note'); await ans(null, 'Cancel');
  ok(await led() === l0, 'Cancel on the last question records nothing', [l0, await led()]); await press('#_acPay'); await asks(/Job payment amount/); await ans('1000', 'Save'); await asks(/PAYROLL/); await ans('60', 'Save'); await asks(/Note/); await ans('Demo Kitchen', 'Save'); await H.sleep(700);
  const done = await c.ev(() => { const n = document.querySelector('.gc-note-sheet'); return n ? n.innerText : ''; }); ok(/Recorded \$1,000/.test(done) && /600/.test(done) && /400/.test(done) && !/\\n/.test(done), 'all three answered: recorded, 600 to payroll and 400 to cash', done); if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/pageask.png' }); 
  await c.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(c, () => !!(window._gcSheet && window._gcOpenJobsToInvoice && window._crm && (window._crm.projects || []).length), null, 60000); await H.sleep(4000);
  await c.ev(() => window._gcOpenJobsToInvoice()); await H.sleep(1500); ok(await press('[data-inv="P1"]') && await asks(/Invoice amount for/), 'the invoice amount is asked on the page', await q()); await ans('2500', 'Save'); let inv; for (let i = 0; i < 40 && !inv; i++) { inv = (H.cget('invs') || []).find(x => +x.amt === 2500 && x.pid === 'P1'); await H.sleep(500); } ok(!!inv, '… and the invoice is made for that amount', H.cget('invs'));
  ok(!(await c.ev(() => window.__dlg)).length, 'no browser box at all', await c.ev(() => window.__dlg)); ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`PAGEASK ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
