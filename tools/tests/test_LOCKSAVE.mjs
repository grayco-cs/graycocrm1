/* 12/22: a PM saves on the phone and locks it right away. The save must go up then, not wait for its 20-second turn on a sleeping phone. Made-up data only. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(HERE, '..', '..')); const H = await import(pathToFileURL(path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href);
let bad = 0, good = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); };
const at = new Date(Date.now() - 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff'); H.resetCloud();
H.cset('users', [{ id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed', address: '100 Demo St', status: 'active', pm: 'Pat Pm', autoPO: 'T2001', rfis: [], createdAt: at, updatedAt: at }]);
const ids = () => (((H.cget('projects') || []).find(x => x.id === 'P1') || {}).rfis || []).map(r => r.id).join(',');
const c = await H.computer('ph', { build: B, mobile: true }); await H.signIn(c, PM, 6000); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length && window._gcAut && !document.querySelector('#gc-boot-cover'), null, 90000); await H.sleep(9000);
const save = async id => { await c.page().mouse.click(200, 3); await c.ev(id => { window._gcAut.saveProject('P1', q => { q.rfis = (q.rfis || []).concat([{ id, n: id, subject: id, status: 'open' }]); }); }, id); };
await save('A'); for (let i = 0; i < 60 && ids() !== 'A'; i++) await H.sleep(500); ok(ids() === 'A', 'the first save goes up', ids());
await save('B'); await H.sleep(1200);   /* the 20-second turn has just been used */
const n0 = ids(); await c.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
let ms = 0; for (; ms < 4000 && !/B/.test(ids()); ms += 100) await H.sleep(100);
console.log('   before the lock: ' + n0 + ' · after it: ' + ids() + ' (' + ms + ' ms)'); ok(/B/.test(ids()), 'the phone is locked 1 s after the second save → it is in the cloud within 4 s', ids());
await c.close().catch(() => {}); console.log(good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
