// test_ESTSYNC.mjs <build-dir> — patch ESTSYNC (12/11). Offline harness (GC_HARNESS = harness_N.mjs), made-up jobs and estimates.
//   1  the Projects list's "Est. $X" = the job page's Bid / Estimate (the live estimate's totalCharge), not a stale estValue
//   2  a person saves the linked estimate with a new total → the unsigned job's estValue / estimateFrom.amount follow, logged
//      (contractLog how 'estimate', _fe by the person saving)
//   3  a job with a signed contract amount is never touched · no page errors, no pop-ups
// Screenshot (deviceScaleFactor 2): ESTSYNC_SHOT=<file.png> saves the Projects row.
// Usage: node tools/tests/test_ESTSYNC.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.estsync@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-esown', name: 'Demo Owner ES', role: 'admin' };
const J = (id, name, status, extra) => Object.assign({ id, name, client: name + ' Client', address: id + ' Demo St, Memphis TN', autoPO: 'S' + id.replace(/\D/g, '').padStart(3, '0'), status, type: 'Commercial Reno', pm: 'Demo Owner ES', createdAt: ago(20), updatedAt: ago(3) }, extra || {});
const PROJECTS = [
  J('PRJES1', 'Demo Dormitory', 'estimating', { contract: 0, estValue: 354887.93, estimateId: 'EES1', estimateIds: ['EES1'],
    estimateFrom: { file: 'estimate #Z9001', estId: 'EES1', amount: 354887.93, at: ago(3), estAt: ago(3), by: 'Demo Owner ES', via: 'estpipe' },
    estPipe: { made: { at: ago(3), by: 'Demo Owner ES', via: 'auto', estId: 'EES1', total: 354887.93 }, ids: ['EES1'], latestId: 'EES1', total: 354887.93 } }),
  J('PRJES2', 'Demo Signed Hall', 'estimating', { contract: 40000, contractSignedAt: ago(2), estValue: 41000, estimateId: 'EES2', estimateIds: ['EES2'] })
];
const E = (id, pid, total, extra) => Object.assign({ id, pid, name: 'Demo estimate ' + id, num: 'Z900' + id.slice(-1), status: 'Draft', estimator: 'Demo Owner ES', lines: [{ id: 'l1', desc: 'Demo work', qty: 1, cost: Math.round(total * 0.7), charge: total }], totalCost: Math.round(total * 0.7), totalCharge: total, savedAt: ago(1), updatedAt: ago(1) }, extra || {});
const ESTIMATES = [E('EES1', 'PRJES1', 553689.2855, { versionNo: 6 }), E('EES2', 'PRJES2', 41000)];
function seed(){
  resetCloud();
  cset('users', [{ id: 'u-esown', name: 'Demo Owner ES', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', PROJECTS); cset('estimates', ESTIMATES);
  ['schedule', 'leads', 'invs', 'expenses', 'subs', 'vendors', 'punch', 'customers', 'cos', 'changeOrders', 'projectDocs'].forEach(k => cset(k, []));
}
const job = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); return p ? { st: p.status, c: +p.contract || 0, ev: +p.estValue || 0, efa: +((p.estimateFrom || {}).amount) || 0, efId: (p.estimateFrom || {}).estId, log: (p.contractLog || []).map(x => x.how + ':' + x.by + ':' + (x.now && x.now.estValue)), es: (p.contractLog || []).filter(x => /estimate saved with a new total/.test(x.why || '')).length, fe: p._fe && p._fe.estValue ? p._fe.estValue.by : '' } : null; }, id);
const OPEN = [];
try {
  seed();
  const A = await computer('OwnerDesk', { build, init: ['window.__GC_CAMT_BF_DELAY__ = 1e9; window.__GC_ESTPIPE_DELAY__ = 1e9; window.__GC_AUTOSTAGE_DELAY__ = 1e9;'] }); OPEN.push(A);
  await signIn(A, OWNER, 30000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 2 && (window._crm.estimates || []).length >= 2 && !!window._gcEstSync && !!window._gcJobBid, null, 120000);

  console.log('1. the Projects list = the job page');
  const pg = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PRJES1'); const b = window._gcJobBid(p); return { bid: b && b.amount, id: b && b.id, price: window._gcAutoStage ? window._gcAutoStage.price(p).amount : null }; });
  ok(Math.abs(pg.bid - 553689.2855) < 0.01 && pg.id === 'EES1', '1 the job page\'s lookup: the live estimate EES1 $553,689.29', pg);
  ok(Math.abs(pg.price - 553689.29) < 0.01, '1 AUTOSTAGE price(): the same', pg);
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 1, null, 30000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  const cell = await waitFor(A, () => { const c = document.querySelector('[data-gc-ca="PRJES1"]'); return c ? { t: c.innerText.replace(/\s+/g, ' ').trim(), link: (c.querySelector('[data-gc-ca-estlink]') || {}).getAttribute && c.querySelector('[data-gc-ca-estlink]').getAttribute('data-gc-ca-estlink') } : null; }, null, 30000);
  ok(cell && /Est\. \$553,689\.29/.test(cell.t) && /preliminary — not counted/.test(cell.t) && !/354,887/.test(cell.t), '1 Projects: "Est. $553,689.29 · preliminary — not counted" (not the stored $354,887.93)', cell);
  ok(cell && cell.link === 'EES1', '1 the amount opens the same estimate', cell);
  if (process.env.ESTSYNC_SHOT) {
    const pgx = A.page(); const cdp = await pgx.context().newCDPSession(pgx);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await sleep(900);
    const box = await A.ev(() => { const c = document.querySelector('[data-gc-ca="PRJES1"]'); if (!c) return null; const r0 = c.closest('tr') || c.parentElement; r0.scrollIntoView({ block: 'center' }); const t = (c.closest('table') || r0).getBoundingClientRect(), r = r0.getBoundingClientRect(); return { x: Math.max(0, t.left), y: Math.max(0, r.top - 70), w: Math.min(1440, t.width), h: r.height + 140 }; });
    await sleep(500);
    await pgx.screenshot({ path: process.env.ESTSYNC_SHOT, clip: box ? { x: box.x, y: box.y, width: box.w, height: Math.min(box.h, 400) } : undefined });
    console.log('  📷 ' + process.env.ESTSYNC_SHOT);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  }

  console.log('2-3. a person saves the estimates with new totals');
  await A.ev(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })); window.__GC_LAST_INPUT__ = Date.now();
    const at = new Date().toISOString();
    const B = window._crm.estimates && window._crm.estimates.length ? window._crm.estimates : (window._gcEstimatesState && window._gcEstimatesState.length ? window._gcEstimatesState : (window._gcEST ? window._gcEST.all() : []));
    const L = B.map(e => e.id === 'EES1' ? Object.assign({}, e, { totalCharge: 561234.5, savedAt: at, updatedAt: at }) : e.id === 'EES2' ? Object.assign({}, e, { totalCharge: 45000, savedAt: at, updatedAt: at }) : e);
    window._crm.estimates = L; try { if (window._gcSetEstimates) window._gcSetEstimates(L); } catch (x) {} window.idbSet('estimates', L); });
  const j1 = await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PRJES1'); return p && Math.abs(+p.estValue - 561234.5) < 0.01 && (p.contractLog || []).length ? true : null; }, null, 20000) && await job(A, 'PRJES1');
  ok(j1 && j1.ev === 561234.5 && j1.efa === 561234.5 && j1.efId === 'EES1', '2 the unsigned job: estValue and estimateFrom.amount = the new total', j1);
  ok(j1 && j1.log.some(l => l === 'estimate:Demo Owner ES:561234.5') && j1.fe, '2 logged: contractLog (how estimate, by the person saving) + the _fe stamp', j1);
  await sleep(1500);
  const j2 = await job(A, 'PRJES2');
  /* (CONTRACTAMT's own older 'estimate' rule may still move estValue on it — not this patch's; the contract never moves) */
  ok(j2 && j2.c === 40000 && j2.es === 0, '3 the signed job: contract untouched, ESTSYNC wrote nothing', j2);
  ok(A.dialogs.length === 0, '3 no pop-ups', A.dialogs);
  ok(!A.errs.length, '3 no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
