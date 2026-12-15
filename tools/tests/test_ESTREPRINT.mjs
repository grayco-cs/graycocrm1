// test_ESTREPRINT.mjs [build-dir] — Glenn (estimator, 12/15): "I am trying to reprint an estimate in PDF and my screen is showing crazy shit".
// Does exactly that: an estimator opens Estimates, taps 📄 PDF on a saved estimate (never sent, and one sent with a stored copy),
// and we look at what the screen shows: page errors, console errors, failed calls, and a screenshot. Made-up data only.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/glenn';
fs.mkdirSync(SHOTS, { recursive: true });
const H = await import(pathToFileURL(HARNESS).href), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const until = async (fn, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; };
const EST = process.env.EST_EMAIL || Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === (process.env.EST_ID || 'u-sbiffle'));
H.resetCloud();
const P1 = { id: 'P1', name: 'Test Kitchen Remodel', customer: 'Test Customer', address: '1 Test St, Bartlett, TN', status: 'Estimating', pm: H.ACCOUNTS[EST].name, estimator: H.ACCOUNTS[EST].name };
const items = [{ id: 'i1', name: 'Demo cabinets', qty: 1, unit: 'ls', cost: 400, price: 600, section: 'Demo' }, { id: 'i2', name: 'Drywall patch', qty: 10, unit: 'sf', cost: 3, price: 5, section: 'Drywall' }];
H.cset('projects', [P1]);
H.cset('estimates', [{ id: 'E1', pid: 'P1', num: 101, name: 'Kitchen remodel', customer: 'Test Customer', date: '2026-12-10', status: 'draft', items, lineItems: items, total: 650, totalCharge: 650 },
  { id: 'E2', pid: 'P1', num: 102, name: 'Bath add-on', customer: 'Test Customer', date: '2026-12-11', status: 'sent', sentAt: '2026-12-11T15:00:00Z', items, lineItems: items, total: 650, totalCharge: 650 }]);
['leads', 'customers', 'schedule', 'expenses', 'punch', 'projectDocs', 'vendors', 'subs', 'invs'].forEach(k => H.cset(k, []));
H.cset('users', Object.keys(H.ACCOUNTS).map(e => ({ id: H.ACCOUNTS[e].id, name: H.ACCOUNTS[e].name, email: e, role: H.ACCOUNTS[e].role === 'admin' ? 'Admin' : 'Estimator', active: true })));
const OPEN = [];
try {
  for (const [label, o] of [['desk', {}], ['phone', { phone: true }]]) {
    console.log(label);
    const c = await H.computer('Est-' + label, Object.assign({ build }, o)); OPEN.push(c);
    const bad = []; c.page().on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(r.status() + ' ' + r.url().replace(/\?.*/, '').slice(-80)); });
    const cons = []; c.page().on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 200)); });
    ok(await H.signIn(c, EST, 90000), 'estimator signs in');
    const p = c.page();
    const went = await until(() => p.evaluate(() => { try { window._setView('estimates'); } catch (e) {} return !!document.querySelector('[data-estpdf]'); }), 40000);
    ok(went, 'Estimates list shows a 📄 PDF button');
    await p.screenshot({ path: path.join(SHOTS, label + '_1_list.png') });
    for (const id of ['E1', 'E2']) {
      const pops = []; const onPop = pg => pops.push(pg); c.ctx.on('page', onPop);
      await p.evaluate(id => { const b = document.querySelector('[data-estpdf="' + id + '"]'); if (b) b.click(); }, id);
      await sleep(4000);
      c.ctx.off('page', onPop);
      const view = await p.evaluate(() => { const v = document.getElementById('gc-est-pdfview') || document.querySelector('[id*="pdfview"],[id*="estpdf"]'); return v ? { id: v.id, text: v.innerText.slice(0, 300), html: v.innerHTML.length } : null; });
      await p.screenshot({ path: path.join(SHOTS, label + '_2_' + id + '.png') });
      for (const [i, pg] of pops.entries()) { try { await pg.waitForLoadState('load', { timeout: 8000 }); await pg.screenshot({ path: path.join(SHOTS, label + '_3_' + id + '_pop' + i + '.png') }); } catch (e) {} }
      console.log('   ' + id + ' view=' + JSON.stringify(view) + ' popups=' + pops.length);
      ok(view || pops.length, id + ': something opens');
      await p.evaluate(() => { const x = document.querySelector('#gc-est-pdf-x') || document.querySelector('#gc-est-pdfview [aria-label="Close"]'); if (x) x.click(); else { const v = document.getElementById('gc-est-pdfview'); if (v) v.remove(); } });
    }
    console.log('   page errors: ' + JSON.stringify(c.errs.slice(0, 6)));
    console.log('   console errors: ' + JSON.stringify(cons.slice(0, 8)));
    console.log('   failed calls: ' + JSON.stringify([...new Set(bad)].slice(0, 10)));
    ok(!c.errs.length, label + ': no page errors', c.errs.slice(0, 4));
  }
} catch (e) { fail++; console.log('  ✗ FAIL the test stopped: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.ctx.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
