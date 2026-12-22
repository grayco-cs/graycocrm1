/* 12/22: a job was last saved by a phone or computer whose clock is hours ahead. Everybody else's saves on that job must still reach the cloud (they were silently
   kept on their own computer until the clock caught up). Made-up data only. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(HERE, '..', '..')); const H = await import(pathToFileURL(path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href);
let bad = 0, good = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 700))); };
const at = new Date(Date.now() - 864e5).toISOString(), ahead = new Date(Date.now() + 10 * 36e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }]);
H.cset('vendors', [{ id: 'S1', name: 'Demo Drywall', company: 'Demo Drywall', isSub: true, trade: 'Drywall' }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed', address: '100 Demo St', status: 'active', autoPO: 'T2001', rfis: [], createdAt: at, updatedAt: ahead, savedAt: ahead }, { id: 'P2', name: 'Other', client: 'Y', status: 'active', autoPO: 'T2002', createdAt: at, updatedAt: at }]);
const job = () => (H.cget('projects') || []).find(x => x.id === 'P1') || {}, until = async (f, s) => { for (let i = 0; i < s * 4; i++) { if (f()) return true; await H.sleep(250); } return false; };
const d = await H.computer('desk', { build: B, viewport: { width: 1440, height: 900 } }); await H.signIn(d, AD, 1000); await H.waitFor(d, () => (window._crm && window._crm.projects || []).length && window._gcAut && !document.querySelector('#gc-boot-cover'), null, 60000); await H.sleep(12000);
const base = job().updatedAt;
await d.page().mouse.click(700, 5); await d.ev(() => window._gcAut.saveProject('P1', q => { q.rfis = (q.rfis || []).concat([{ id: 'R1', n: 'RFI-1', subject: 'Header size', status: 'open' }]); }));
ok(await until(() => (job().rfis || []).some(r => r.id === 'R1'), 40), 'an RFI added on a computer with the right time reaches the cloud', { rfis: job().rfis, at: job().updatedAt });
await d.page().mouse.click(700, 5); await d.ev(() => window._setProjects(L => L.map(p => p.id === 'P1' ? Object.assign({}, p, { subs: [{ id: 'PSB1', subId: 'S1', name: 'Demo Drywall', status: 'Awarded' }], updatedAt: new Date().toISOString(), savedAt: new Date().toISOString() }) : p)));
ok(await until(() => (job().subs || []).length === 1, 40), 'a sub added to the job reaches the cloud too', { subs: job().subs, at: job().updatedAt, was: base, mem: await d.ev(() => { const p = window._crm.projects.find(x => x.id === 'P1'); return [p.subs, p.updatedAt, p.savedAt]; }) });
await d.page().reload(); await H.waitFor(d, () => (window._crm && window._crm.projects || []).some(p => p.id === 'P1'), null, 60000); await H.sleep(9000);
const back = await d.ev(() => { const p = window._crm.projects.find(x => x.id === 'P1'); return [(p.rfis || []).length, (p.subs || []).length]; }); ok(back[0] === 1 && back[1] === 1, 'both are still there after opening the page again', back);
await d.close().catch(() => {}); console.log(good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
