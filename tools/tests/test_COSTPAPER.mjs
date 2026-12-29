/* COSTPAPER: the estimator opens an estimate typed in the builder from the Estimates list. Its proposal must show each trade at the
   customer's price ($750 + $500 = $1,250) and never what it costs us ($600 / $400).   node tools/tests/test_COSTPAPER.mjs <build-dir> [shots] */
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const SHOT = process.argv[3]; let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };
H.resetCloud(); const WHO = 'demo_293@example.com', now = new Date().toISOString();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'demo_29@example.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Estimator', email: WHO, role: 'Estimator', active: true }]);
const ln = (id, desc, cat, cost) => ({ id, desc, qty: 100, cost, mult: 'type', type: 'labor', cat });
H.cset('estimates', [{ id: 'STDC', name: 'Sample Clinic Walls', gc: 'Sample Builders', client: 'Sample Builders', address: '1 Test St, Memphis, TN 38103', estimator: 'Demo Estimator', status: 'Draft', jobType: 'Commercial', jobMult: '1.25', totalCost: 1000, totalCharge: 1250, savedAt: now, updatedAt: now, createdAt: now, lines: [ln('x', 'Hang board', 'Drywall', 6), ln('y', 'Paint walls', 'Paint', 4)] }]);
const c = await H.computer('costpaper', { build: process.argv[2] || '.', viewport: { width: 1440, height: 900 } }); const P = c.page(), errs = []; P.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
const paper = async () => { await P.waitForSelector('#gc-est-pdf-frame', { timeout: 20000 }); await H.sleep(1500); return c.ev(() => { const d = document.getElementById('gc-est-pdf-frame').contentDocument; return d && d.body ? d.body.innerText : ''; }); };
const seen = t => (t.match(/\$\s?[\d,]+\.\d\d/g) || []), good = t => /750\.00/.test(t) && /500\.00/.test(t) && /1,250\.00/.test(t) && !/\b600\.00|\b400\.00|\$1,000\.00/.test(t);
try {
  await H.signIn(c, WHO, 12000); await H.sleep(5000); await c.ev(() => window._setView('estbuilder')); await H.sleep(3500);
  const row = await c.ev(() => { try { window._gcEST3.mode('list'); } catch (e) {} return true; }); await H.sleep(1500);
  const name = P.getByText('Sample Clinic Walls', { exact: false }).first(); ok('the estimate is in the list', row && await name.isVisible().catch(() => false));
  const first = errs.length;
  /* the 📄 way: the paper the list, Docs and the job open */
  await c.ev(() => window._gcEstPdfOpen(window._gcEST3.list().find(e => e.id === 'STDC'), { current: true })); let t = await paper();
  ok('the proposal shows each trade at our price, not our cost', good(t), seen(t)); if (SHOT) await P.screenshot({ path: SHOT + '/paper.png' });
  await c.ev(() => { const v = document.getElementById('gc-est-pdfview'); if (v) v.remove(); });
  /* what Send puts in front of the customer: unchanged, the same prices */
  t = await c.ev(() => { const d = document.createElement('div'); d.innerHTML = window._gcEstPdf.proposalHtml(window._gcEST3.list().find(e => e.id === 'STDC'), 'std').replace(/<style[\s\S]*?<\/style>/g, ''); return d.textContent; });
  ok('Send shows the same prices', good(t), seen(t));
  t = await c.ev(() => { const d = document.createElement('div'); d.innerHTML = window._gcEstimateProposalHTML(window._gcEST3.list().find(e => e.id === 'STDC')); return d.textContent; });
  ok('the estimate summary shows the same prices', good(t), seen(t));
  const e1 = await c.ev(() => { const e = window._gcEST3.list().find(e => e.id === 'STDC'); return { t: e.totalCharge, c: e.lines.map(l => l.cost + '/' + (l.charge === undefined)) }; });
  ok('the saved estimate itself is not changed', e1.t === 1250 && e1.c.join() === '6/true,4/true', e1); ok('no error on the way', errs.length === first, errs.slice(first));
} catch (e) { ok('the test ran to its end', false, String(e && e.message)); }
console.log(bad ? 'FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
