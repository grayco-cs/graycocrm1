// test_RATEKEEP.mjs <build-dir> — the company price list keeps every price a person enters (owner 12/22: "keep my database pricing everytime I enter a new
// product or labor"). Found by the overnight run 12/23 on a slow computer: (1) a new device put the built-in starting prices before ours; (2) an upload sent an
// older side copy without the newest price; (3) two changes on one day: the later one could lose; (4) a deleted price came back. Two computers, made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office'), K = '__est__gc_rates_v3';
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), day = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10), HANG = 'Drywall 4.5x12 hang labor';
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]); ['customers', 'leads', 'expenses', 'invs'].forEach(k => H.cset(k, []));
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', createdAt: ago(300), updatedAt: ago(5) }]);
H.cset(K, JSON.stringify([{ id: 'Z1', desc: HANG, cost: 31, unit: 'per sheet', cat: 'Drywall', type: 'labor', date: day(9), supplier: 'GrayCo Default Rate' }, { id: 'Z2', desc: 'Demo siding', cost: 5, unit: 'SQ', cat: 'Siding', type: 'material', date: day(0) }]));
const list = () => { let v = H.cget(K); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; }, inC = d => list().filter(r => r.desc === d).map(r => r.cost).join();
const local = (c, d) => c.ev(async d => { const r = await window.storage.get('gc_rates_v3', true); let v = r && r.value; if (typeof v === 'string') v = JSON.parse(v); return (v || []).filter(x => x.desc === d).map(x => x.cost).join(); }, d);
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 60000)) { if (await f()) return true; await H.sleep(1500); } return false; };
const comp = async (n, e, early) => { const c = await H.computer(n, { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.confirm = () => true; window.alert = () => {}; }].concat(early ? [() => {
  /* a slow line: the builder's list starts before the shared one is here */ const t = setInterval(() => { try { if (window.gcEstBuilder && window._gcEstInitFn && !window.__early) { window.__early = 1; clearInterval(t); window._gcEstInitFn(); } } catch (e) {} }, 30); }] : []) });
  await H.signIn(c, e, 60000); await H.waitFor(c, () => !!(window._gcPBEST && window._crm && (window._crm.projects || []).length), null, 60000); return c; };
const push = c => c.ev(() => { try { window._gcPushAll && window._gcPushAll(); } catch (e) {} });
let A, B;
try {
  A = await comp('A', ADMIN, true); await until(async () => /31/.test(await local(A, HANG)), 60000); await H.sleep(6000); await push(A); await H.sleep(6000);
  ok(await local(A, HANG) === '31', '1. a new computer: our own price, once — not the built-in one', await local(A, HANG)); ok(inC(HANG) === '31', '1. … and the shared list too', inC(HANG)); ok(inC('Demo siding') === '5', '1. nothing of ours is lost', inC('Demo siding'));
  B = await comp('B', OFFICE); await until(async () => await local(B, 'Demo siding') === '5');
  await A.ev(() => { try { localStorage.setItem('gc_rates_v3', JSON.stringify([{ id: 'Z2', desc: 'Demo siding', cost: 5, unit: 'SQ', type: 'material', date: '2026-01-01' }])); } catch (e) {} return window._gcPBEST.addRates([{ desc: 'Demo new caulk', unit: 'EA', cost: 7.25, type: 'material', cat: 'General' }]).then(() => 1); });
  ok(await until(async () => { await push(A); return inC('Demo new caulk') === '7.25'; }), '2. a new product typed on an estimate reaches the shared list, an older side copy or not', inC('Demo new caulk'));
  ok(await until(async () => await local(B, 'Demo new caulk') === '7.25', 80000), '2. … and the other computer', await local(B, 'Demo new caulk'));
  await A.ev(() => window._gcPBEST.addRates([{ desc: 'Demo siding', unit: 'SQ', cost: 6, type: 'material' }]).then(() => 1));
  ok(await until(async () => { await push(A); return inC('Demo siding') === '6'; }), '3. a changed price is shared', inC('Demo siding')); ok(await until(async () => await local(B, 'Demo siding') === '6', 80000), '3. … the other computer takes the later price of the same day', await local(B, 'Demo siding'));
  await push(B); await H.sleep(5000); ok(inC('Demo siding') === '6', '3. … and does not send the old one back', inC('Demo siding'));
  await A.ev(async () => { if (!rates.length || !rates.some(r => r.desc === 'Demo new caulk')) { const r = await window.storage.get('gc_rates_v3', true); rates = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; } delRate(rates.find(r => r.desc === 'Demo new caulk').id); });
  await H.sleep(1000); await A.ev(() => { const b = [...document.querySelectorAll('#gc-sheet button')].find(b => /Delete/.test(b.textContent)); if (b) b.click(); });
  ok(await until(async () => { await push(A); return inC('Demo new caulk') === ''; }), '4. a deleted price leaves the shared list', inC('Demo new caulk'));
  ok(await until(async () => { await push(B); return await local(B, 'Demo new caulk') === ''; }, 150000), '4. … and the other computer', await local(B, 'Demo new caulk')); await push(B); await H.sleep(6000); ok(inC('Demo new caulk') === '' && inC(HANG) === '31', '4. … and does not come back', [inC('Demo new caulk'), inC(HANG)]);
  /* 5. a built-in price a person deleted: the builder's next start does not put it back; and two quiet computers do not keep sending the list */
  const BI = 'Drywall 4x8 hang labor'; ok(inC(BI) === '35', '5. (a built-in price is there)', inC(BI)); await A.ev(d => { delRate(rates.find(r => r.desc === d).id); }, BI); await H.sleep(1000);
  await A.ev(() => { const b = [...document.querySelectorAll('#gc-sheet button')].find(b => /Delete/.test(b.textContent)); if (b) b.click(); }); await until(async () => { await push(A); return inC(BI) === ''; });
  await A.ev(async () => { await window._gcEstInitFn(); }); await B.ev(async () => { await window._gcEstInitFn(); }); await push(A); await push(B); await H.sleep(12000); ok(inC(BI) === '' && inC(HANG) === '31', '5. … deleted, it stays deleted when the builder starts again', [inC(BI), inC(HANG)]);
  const w0 = JSON.stringify(H.cget(K)); await push(A); await push(B); await H.sleep(9000); const w1 = list(), o1 = Object.fromEntries((() => { let v = JSON.parse(w0); return typeof v === 'string' ? JSON.parse(v) : v; })().map(r => [r.id, JSON.stringify(r)])); ok(JSON.stringify(H.cget(K)) === w0, '5. … nobody keeps re-sending the list', { rows: [Object.keys(o1).length, w1.length], changed: w1.filter(r => o1[r.id] !== JSON.stringify(r)).slice(0, 3).map(r => [o1[r.id] || 'new', r]) });
  /* 6. a labor price a person typed is still there after the builder starts again (its built-in price sheet used to put the old one back) */
  await A.ev(d => window._gcPBEST.addRates([{ desc: d, unit: 'per sheet', cost: 44, type: 'labor' }]).then(() => 1), HANG); await until(async () => { await push(A); return inC(HANG) === '44'; });
  await A.ev(async () => { await window._gcEstInitFn(); }); await B.ev(async () => { await window._gcEstInitFn(); }); await push(A); await push(B); await H.sleep(8000); ok(inC(HANG) === '44' && await local(A, HANG) === '44', '6. a labor price a person typed stays after the builder starts again', [inC(HANG), await local(A, HANG)]);
  const all = list(), k = {}; all.forEach(r => { const x = (r.desc + '|' + r.unit).toLowerCase(); k[x] = (k[x] || 0) + 1; }); ok(all.length > 50 && !Object.values(k).some(n => n > 1), 'one row per item in the whole list (' + all.length + ')', Object.entries(k).filter(x => x[1] > 1).slice(0, 4));
  ok(!A.errs.length && !B.errs.length, 'no page errors', A.errs.concat(B.errs));
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
for (const c of [A, B]) if (c) await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`RATEKEEP ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
