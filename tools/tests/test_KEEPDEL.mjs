// test_KEEPDEL.mjs <build-dir> — a deleted customer / document is kept whole and an admin puts it back (owner rule: archive, never delete). Made-up data only.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 400))); };
const at = new Date(Date.now() - 5 * 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Cust', address: '1 Demo St, Memphis TN', status: 'active', pm: 'Pat Pm', autoPO: 'D101', createdAt: at, updatedAt: at }]);
H.cset('customers', [{ id: 'C1', name: 'Demo Cust', phone: '9015550101', notes: 'gate on the left', updatedAt: at }, { id: 'C2', name: 'Other Cust', phone: '9015550102', updatedAt: at }]);
H.cset('projectDocs', [{ id: 'D1', pid: 'P1', name: 'Demo permit.pdf', cat: 'Permits', ref: 'sb:demo', at, updatedAt: at }, { id: 'D2', pid: 'P1', name: 'Demo plan.pdf', cat: 'Plans', ref: 'sb:demo2', at, updatedAt: at }]);
['vendors', 'subs', 'leads', 'timesheets', 'expenses', 'invoices', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
const kept = () => [...H.cloud.keys()].filter(k => /^gc_kept_/.test(k)).flatMap(k => H.cget(k) || []);
const until = async (fn, ms) => { for (let i = 0; i < ms / 500; i++) { if (await fn()) return true; await H.sleep(500); } return false; };
const boot = async (n, em) => { const c = await H.computer(n, { build: B }); let d = 0; c.page().on('dialog', x => { d++; x.dismiss(); }); c.dlg = () => d; await H.signIn(c, em, 5000); await H.waitFor(c, () => (window._gcProjectDocs || []).length === 2 && !!window._gcKeepDel && !!(window._gcxDel || {}).__gcKeep && !document.querySelector('#gc-boot-cover'), null, 90000); return c; };
const c = await boot('pm', PM);
/* the screens' own delete: a tap, then the delete call and the list without the row (what the 🗑 buttons run) */
/* (a real press with the mouse: the page lets a person's own change through at once, a script's change waits for a quiet moment) */
await c.ev(() => { const b = document.createElement('button'); b.id = 'kd-press'; b.textContent = '🗑'; b.title = '🗑 Delete'; b.style.cssText = 'position:fixed;left:40%;top:40%;width:60px;height:60px;z-index:2147483647'; b.onclick = () => { b.remove(); window._gcxDel('projectDocs', 'D1'); window._setProjectDocs(l => l.filter(d => d.id !== 'D1')); }; document.body.appendChild(b); });
await c.page().click('#kd-press');
ok('a PM deletes a document → the whole record is kept in the cloud', await until(() => kept().some(e => e.id === 'D1' && e.list === 'projectDocs' && e.rec.ref === 'sb:demo' && e.by === PM), 15000), kept());
ok('it is off the job\'s documents', await until(async () => !(await c.ev(() => window._gcProjectDocs.some(d => d.id === 'D1'))), 10000));
await c.ev(() => window._gcOpenKeptDeletes()); await H.sleep(500); ok('a PM has no "Deleted records" page', !(await c.ev(() => !!document.getElementById('gc-kd')))); 
/* the CRM's own clean-ups (no tap) are not a person's delete */
await H.sleep(16000); await c.ev(() => window._gcTombstone('customers', 'C2-auto')); await H.sleep(2500); ok('a clean-up with no tap keeps nothing', !kept().some(e => e.id === 'C2-auto')); await c.close().catch(() => {});
const c2 = await H.computer('ad', { build: B }); let dl = 0; c2.page().on('dialog', x => { dl++; x.dismiss(); }); await H.signIn(c2, AD, 5000); await H.waitFor(c2, () => (window._crm && window._crm.customers || []).some(x => x.id === 'C1') && !!(window._gcxDel || {}).__gcKeep && !document.querySelector('#gc-boot-cover'), null, 90000);
await c2.ev(() => { document.body.dispatchEvent(new MouseEvent('click', { bubbles: true })); window._gcxDel('customers', 'C1'); });
ok('an admin deletes a customer → kept too', await until(() => kept().some(e => e.id === 'C1' && e.rec.notes === 'gate on the left'), 15000), kept());
await c2.ev(() => window._gcOpenKeptDeletes()); await H.waitFor(c2, () => document.querySelectorAll('#gc-kd .kd-r').length >= 2, null, 20000).catch(() => {});
const t = await c2.ev(() => (document.getElementById('gc-kd') || {}).innerText || ''); ok('the admin sees both, in plain words', /Demo permit\.pdf/.test(t) && /Document · deleted/.test(t) && /Demo Cust/.test(t), t);
if (process.env.SHOT) await c2.page().screenshot({ path: process.env.SHOT });
ok('before: the document is gone from the admin\'s list too', !(await c2.ev(() => window._gcProjectDocs.some(d => d.id === 'D1'))));
await c2.ev(() => document.querySelector('#gc-kd [data-kd="projectDocs:D1"]').click()); await H.sleep(17000);
ok('↩ Put back → on the job again', await c2.ev(() => window._gcProjectDocs.some(d => d.id === 'D1' && d.ref === 'sb:demo')), await c2.ev(() => window._gcProjectDocs.map(d => d.id)));
ok('… and in the cloud', await until(() => (H.cget('projectDocs') || []).some(d => d.id === 'D1'), 10000), (H.cget('projectDocs') || []).map(d => d.id));
ok('it is off the deleted list, the other stays', await c2.ev(() => { const x = document.getElementById('gc-kd').innerText; return !/Demo permit/.test(x) && /Demo Cust/.test(x); }));
ok('no browser pop-up', dl === 0 && c.dlg() === 0);
console.log('KEEPDEL: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
