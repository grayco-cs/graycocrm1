/* patch SMALL384 (owner 12/29): node tools/tests/test_SMALL384.mjs <build> [shots]. Made-up data only.
   1 Projects at 1366 px: every column, PROFIT too, ends inside its box · 2 the Payroll history button is not on the name / Sign Out · 3 "Sent (awaiting payment)" has a readable color */
import path from 'path'; import fs from 'fs';
const build = path.resolve(process.argv[2]), SHOTS = process.argv[3]; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const H = await import('./lib/wN/harness_demo.mjs'); const zz = H.sleep; let pass = 0, fail = 0;
const ok = (c, n, d) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(d))); };
H.resetCloud(); const J = (i, n, c, st) => ({ id: 'P' + i, name: n, client: 'Demo Customer ' + i, address: i + ' Sample Street, Memphis, TN 38119', status: st || 'active', contract: c, pm: 'Demo PM', progress: 40, startDate: '2026-12-01', _ts: Date.now() });
H.cset('projects', [J(1, 'Demo Warehouse Office Buildout Phase Two', 128450), J(2, 'Demo Kitchen', 38200), J(3, 'Demo Clubhouse Renovation and Repair', 1240300.55), Object.assign(J(4, 'Demo Hall', 42210), { type: 'Commercial Renovation' })]);
H.cset('changeOrders', [{ id: 'CO1', projectId: 'P4', number: 'CO-1', amount: 1200, status: 'approved', _ts: Date.now() }]);
H.cset('expenses', [{ id: 'E1', projectId: 'P1', projId: 'P1', amount: 20111.25, vendor: 'Demo Supply', date: '2026-12-10', _ts: Date.now() }]);
for (const w of [1366, 1280]) {
  const A = await H.computer('pc' + w, { build, viewport: { width: w, height: 768 } }); await H.signIn(A, Object.keys(H.ACCOUNTS).find(k => H.ACCOUNTS[k].role === 'admin'), 60000); await H.waitFor(A, () => window._setView && window._crm, null, 60000);
  await A.ev(() => window._setView('projects')); await H.waitFor(A, () => document.querySelector('#root table[data-gcx-projects].gc-fit tbody td'), null, 30000); await zz(4000);
  const m = await A.ev(() => { const t = document.querySelector('#root table[data-gcx-projects]'); let b = t.parentElement; while (b && getComputedStyle(b).overflowX === 'visible') b = b.parentElement; const r = b.getBoundingClientRect(), h = [...t.querySelectorAll('thead th')].filter(x => x.getClientRects().length); return { box: Math.round(r.right), table: Math.round(t.getBoundingClientRect().right), win: innerWidth, last: h[h.length - 1].innerText, n: h.length }; });
  ok(m.table <= m.box + 1 && m.table <= m.win, w + ' Projects: every column is inside the page', m); if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'projects_' + w + '.png') });
  if (w === 1366) {
    await A.ev(() => { if (window._gcOpenPayrollTab) window._gcOpenPayrollTab('settings'); setInterval(() => { try { localStorage.setItem('grayco_view', 'payroll'); document.body.setAttribute('data-gc-payroll', '1'); } catch (e) {} }, 100); }); await H.waitFor(A, () => { const b = document.getElementById('_gcPayHistBtn'); return b && b.getClientRects().length; }, null, 15000);
    const o = await A.ev(() => { const r = document.getElementById('_gcPayHistBtn').getBoundingClientRect(), a = document.querySelector('aside').getBoundingClientRect(); return { left: Math.round(r.left), menu: Math.round(a.right), others: ['_sbBtn', '_peBtn'].filter(i => { const e = document.getElementById(i); if (!e || !e.getClientRects().length) return false; const q = e.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }) }; });
    ok(o.left >= o.menu && !o.others.length, 'Payroll: the history button is beside the left menu and on nothing else', o); if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'payroll_pc.png') });
  }
  await A.close();
}
ok(/#2563eb;">\\u25CF Sent \(awaiting payment\)/.test(fs.readFileSync(path.join(build, 'index.html'), 'utf8')), 'Invoices: Sent (awaiting payment) can be read');
console.log((fail ? 'FAILED ' : 'SMALL384 ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
