/* 12/22: an RFI a PM adds on the phone must survive (1) an office computer opened with yesterday's copy whose start-up steps re-save the job,
   (2) two people changing the same job at once, (3) one person removing an item while the other adds one. Made-up data only.
   Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_JOB3.mjs [build dir] */
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
let bad = 0, good = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 600))); };
console.log('A. the combine rule by itself');
{ const src = fs.readFileSync(path.join(HERE, '..', 'job3_block.html'), 'utf8').replace(/<\/?script[^>]*>/g, ''); const w = {}; vm.runInNewContext(src, { window: w, Date, JSON, Object, Array, String, Math, isNaN }); const G = w._gcJob3;
  const T = n => new Date(Date.UTC(2027, 0, 5, 12, n)).toISOString(), b = { id: 'P', name: 'Job', address: '1 A St', rfis: [{ id: 'a', s: 'open' }, { id: 'b', s: 'open' }], notes: 'n', updatedAt: T(0) };
  const run = (c, r) => { const g = {}; vm.runInNewContext(src, { window: g, Date, JSON, Object, Array, String, Math, isNaN }); g._gcJob3.seen([b]); g._gcJob3.disk([b]); const rows = [{ key: 'projects', value: [r] }]; g._gcJob3.wire(rows, [c], 'projects'); return rows[0].value[0]; };
  let o = run({ ...b, rfis: [...b.rfis, { id: 'c', s: 'open' }], updatedAt: T(5) }, { ...b, addrSameAt: 1, updatedAt: T(9) });
  ok(o.rfis.length === 3 && o.addrSameAt === 1 && o.updatedAt > T(9), 'added there + a start-up save here → both, stamped newest', o);
  o = run({ ...b, rfis: [{ id: 'a', s: 'answered' }, b.rfis[1]], address: '2 B St', updatedAt: T(5) }, { ...b, rfis: [b.rfis[0], { id: 'b', s: 'closed' }], notes: 'mine', updatedAt: T(9) });
  ok(o.rfis[0].s === 'answered' && o.rfis[1].s === 'closed' && o.address === '2 B St' && o.notes === 'mine', 'two people, different items and fields → all four changes', o);
  o = run({ ...b, rfis: [b.rfis[1]], updatedAt: T(5) }, { ...b, rfis: [...b.rfis, { id: 'd', s: 'open' }], updatedAt: T(9) });
  ok(o.rfis.map(x => x.id).join() === 'b,d', 'removed there, added here → the removed one stays removed', o);
  o = run({ ...b, name: 'Theirs', updatedAt: T(5) }, { ...b, name: 'Mine', updatedAt: T(9) }); ok(o.name === 'Mine', 'the same field on both → the newer save', o.name);
  o = run({ ...b, name: 'Theirs', updatedAt: T(5) }, b); ok(o.name === 'Theirs' && o.updatedAt === T(5), 'nothing changed here → the cloud\'s copy goes back as it is', o);
  const mine = { ...b, name: 'Mine', updatedAt: T(9) }; o = run(b, mine); ok(o === mine || JSON.stringify(o) === JSON.stringify(mine), 'nobody else changed it → sent exactly as before', o); }
console.log('B. an office computer with yesterday\'s copy');
const H = await import(pathToFileURL(path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href);
const at = new Date(Date.now() - 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed', address: '100 Demo St', status: 'active', pm: 'Pat Pm', autoPO: 'T2001', rfis: [{ id: 'R1', n: 'RFI-1', subject: 'Outlet', status: 'open' }], createdAt: at, updatedAt: at }, { id: 'P2', name: 'Other', client: 'Y', status: 'active', autoPO: 'T2002', createdAt: at, updatedAt: at }]);
const job = () => (H.cget('projects') || []).find(x => x.id === 'P1'), ids = () => job().rfis.map(r => r.id).join(','), until = async (f, s) => { for (let i = 0; i < s * 4; i++) { if (f()) return true; await H.sleep(250); } return false; };
const d = await H.computer('desk', { build: B, viewport: { width: 1440, height: 900 } }); await H.signIn(d, AD, 1000); await H.waitFor(d, () => (window._crm && window._crm.projects || []).length && window._gcAut, null, 60000); await H.sleep(14000);
const url = d.page().url(); await d.page().goto('about:blank');
/* the PM's phone meanwhile: straight into the cloud, as its upload does */
{ const L = H.cget('projects'), p = L.find(x => x.id === 'P1'); p.rfis.push({ id: 'R2', n: 'RFI-2', subject: 'Header size', status: 'open' }); p.updatedAt = p.savedAt = new Date().toISOString(); H.cset('projects', L); }
/* a slow morning signal: the cloud's answers take 8 s (longer than the 4 s the check used to wait), so the start-up steps work on yesterday's copy */
let slowOn = true; const slow = r => { if (slowOn && r.request().method() === 'GET') setTimeout(() => r.fallback().catch(() => {}), 8000); else r.fallback(); }; await d.page().route(/\/rest\/v1\/gc_kv/, slow);
await d.page().addInitScript(() => { const iv = setInterval(() => { try { const o = window._crm && (window._crm.projects || []).find(p => p.id === 'P1'); if (!o || typeof window._setProjects !== 'function') return; clearInterval(iv); window.__had = (o.rfis || []).map(r => r.id).join(',');
  window._setProjects(L => (L || []).map(p => p.id === 'P1' ? Object.assign({}, p, { addrSameAt: 'x', updatedAt: new Date().toISOString(), savedAt: new Date().toISOString() }) : p)); } catch (e) {} }, 20); });
await d.page().goto(url); await H.waitFor(d, () => window.__had !== undefined, null, 60000);
console.log('   the start-up save was made on a copy with: ' + await d.ev(() => window.__had));
await H.sleep(14000); slowOn = false;
await until(() => job().addrSameAt === 'x', 45); await H.sleep(2000);
ok(/R2/.test(ids()), 'the PM\'s RFI is still in the cloud after the start-up save', { ids: ids(), addrSameAt: job().addrSameAt });
ok(await H.waitFor(d, () => ((window._crm.projects.find(x => x.id === 'P1') || {}).rfis || []).some(r => r.id === 'R2'), null, 45000), 'and shows on the office\'s screen', null);
console.log('   ', JSON.stringify(await d.ev(() => window._gcJob3 && window._gcJob3.state())));
if (!job().rfis.some(r => r.id === 'R2')) { const L = H.cget('projects'), p = L.find(x => x.id === 'P1'); p.updatedAt = p.savedAt = new Date().toISOString(); H.cset('projects', L); }
console.log('C. two people on one job at the same time');
{ const L = H.cget('projects'), p = L.find(x => x.id === 'P1'); p.rfis.push({ id: 'R3', n: 'RFI-3', subject: 'From the phone', status: 'open' }); p.updatedAt = p.savedAt = new Date().toISOString(); H.cset('projects', L); }
await d.page().mouse.click(700, 5); await d.ev(() => window._gcAut.saveProject('P1', q => { q.rfis = (q.rfis || []).concat([{ id: 'R4', n: 'RFI-4', subject: 'From the office', status: 'open' }]); }));
ok(await until(() => /R4/.test(ids()), 40), 'the office\'s RFI is in the cloud', ids()); await H.sleep(3000);
ok(/R3/.test(ids()) && /R4/.test(ids()), 'and the phone\'s is still there', ids());
ok(await H.waitFor(d, () => ((window._crm.projects.find(x => x.id === 'P1') || {}).rfis || []).some(r => r.id === 'R3'), null, 60000), 'the office\'s screen shows both', await d.ev(() => window._crm.projects.find(x => x.id === 'P1').rfis.map(r => r.id)));
ok(d.errs.length === 0, 'no page errors', d.errs);
await d.close().catch(() => {}); console.log(good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
