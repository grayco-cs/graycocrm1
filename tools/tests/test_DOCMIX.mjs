// test_DOCMIX.mjs <build-dir> — found 12/25 with several people signed in: the CRM is open and nobody touches it; coworkers change job files, estimates, customers
// and subs in the same few seconds. The job files list must hold job files only, on the screen and in the cloud. Made-up data only.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 400))); };
const at = new Date(Date.now() - 5 * 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
const docs = [1, 2, 3].map(i => ({ id: 'D' + i, pid: 'P1', name: 'Demo paper ' + i + '.pdf', cat: 'Plans', ref: 'sb:demo' + i, at, updatedAt: at }));
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Cust', address: '1 Demo St, Memphis TN', status: 'active', autoPO: 'D101', createdAt: at, updatedAt: at }]);
const cust = n => Array.from({ length: n }, (_, i) => ({ id: 'C' + i, name: 'Demo Cust ' + i, phone: '901-555-01' + String(10 + i), updatedAt: at }));
const est = n => Array.from({ length: n }, (_, i) => ({ id: 'E' + i, name: 'Demo estimate ' + i, status: 'Draft', totalCharge: 1000 + i, lines: [], updatedAt: at }));
const sub = n => Array.from({ length: n }, (_, i) => ({ id: 'S' + i, name: 'Demo Sub ' + i, company: 'Demo Sub ' + i, isSub: true, updatedAt: at }));
H.cset('projectDocs', docs.slice(0, 2)); H.cset('customers', cust(3)); H.cset('estimates', est(3)); H.cset('subs', sub(3));   /* the files come first: the lists after them are the ones that got mixed in */
['vendors', 'leads', 'timesheets', 'expenses', 'invoices', 'schedule'].forEach(k => H.cset(k, []));
const c = await H.computer('ad', { build: B }); c.page().on('dialog', x => x.dismiss()); await H.signIn(c, AD, 5000);
await H.waitFor(c, () => (window._gcProjectDocs || []).length === 2 && !!window._gcCrossBrowserPull && !document.querySelector('#gc-boot-cover'), null, 90000);
await H.sleep(12000);   /* the page is quiet: nobody has clicked for a while */
const strange = l => (l || []).filter(d => !/^D\d/.test(String(d && d.id))).map(d => d.id);
for (let r = 1; r <= 3; r++) {
  H.cset('projectDocs', docs); await H.sleep(30); H.cset('customers', cust(3 + r)); await H.sleep(30); H.cset('estimates', est(3 + r)); await H.sleep(30); H.cset('subs', sub(3 + r));
  await c.ev(() => window._gcCrossBrowserPull()); await H.sleep(9000);
}
const scr = await c.ev(() => (window._gcProjectDocs || []).map(d => ({ id: d.id })));
ok('job files on the screen: the coworker\'s new file is there', scr.some(d => d.id === 'D3'), scr);
ok('job files on the screen: only job files', !strange(scr).length, strange(scr));
await H.sleep(20000);   /* the next save round */
const cl = H.cget('projectDocs') || []; ok('job files in the cloud: only job files', !strange(cl).length, strange(cl));
ok('job files in the cloud: all three are there', ['D1', 'D2', 'D3'].every(i => cl.some(d => d.id === i)), cl.map(d => d.id));
const disk = await c.ev(() => window.idbGet('projectDocs')); ok('job files saved on the computer: only job files', !strange(disk).length, strange(disk));
ok('customers, estimates and subs are untouched', H.cget('customers').length >= 6 && H.cget('estimates').length >= 6 && H.cget('subs').length >= 6, [H.cget('customers').length, H.cget('estimates').length, H.cget('subs').length]);
await c.close().catch(() => {}); console.log('DOCMIX: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
