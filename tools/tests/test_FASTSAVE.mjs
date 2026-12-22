/* A PM on a phone saves twice in the same second (adds an RFI, then logs its answer) while the first save is going up.
   Found 12/22: the second save was kept on the phone for good and the office never saw it. Made-up data only.
   Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_FASTSAVE.mjs [build dir] */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href);
let bad = 0, good = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x))); };
const at = new Date(Date.now() - 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed', address: '100 Demo St', status: 'active', pm: 'Pat Pm', autoPO: 'T2001', rfis: [], createdAt: at, updatedAt: at }]);
const cloud = () => ((H.cget('projects') || []).find(x => x.id === 'P1') || {}).rfis || [];
const c = await H.computer('pm-phone', { build: B, mobile: true });
try {
  await H.signIn(c, PM, 6000); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length && window._gcAut && window.__gcFG && !document.querySelector('#gc-boot-cover'), null, 90000); await H.sleep(9000);
  for (const [n, up] of [['A', 150], ['B', 350]]) {
    await c.page().mouse.click(200, 3);   /* a real tap */
    await c.ev(id => { window._gcAut.saveProject('P1', q => { q.rfis = (q.rfis || []).concat([{ id, n: id, subject: id, status: 'open' }]); }); }, n);
    await H.sleep(up); await c.ev(() => { window._gcPushAll(); });   /* the upload starts now … */
    for (let i = 0; i < 20 && !cloud().some(r => r.id === n); i++) await H.sleep(20);
    await c.page().mouse.click(200, 3);   /* … and the answer is saved right behind it */
    await c.ev(id => { window._gcAut.saveProject('P1', q => { q.rfis = q.rfis.map(r => r.id === id ? Object.assign({}, r, { status: 'answered' }) : r); }); }, n);
    let s = 0; for (; s < 40 && !cloud().some(r => r.id === n && r.status === 'answered'); s += 2) await H.sleep(2000);
    ok(cloud().some(r => r.id === n && r.status === 'answered'), 'save ' + n + ': the second, quick save reaches the office', { cloud: cloud(), log: await c.ev(() => window.__gcFG.log.filter(x => x[1] === 'projects').slice(-6)) });
  }
} finally { await c.close().catch(() => {}); }
console.log(good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
