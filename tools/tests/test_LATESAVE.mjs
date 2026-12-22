// test_LATESAVE.mjs <build-dir> — a photo / lead added in the same second as a background refresh is saved (it stayed on the screen only). Made-up data only.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 400))); };
const at = new Date(Date.now() - 5 * 864e5).toISOString(), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Cust', address: '1 Demo St, Memphis TN', status: 'active', pm: 'Ada Admin', autoPO: 'D101', createdAt: at, updatedAt: at }]);
const D = id => ({ id, pid: 'P1', name: id + '.jpg', type: 'photo', at, updatedAt: at }), L = id => ({ id, name: 'Lead ' + id, phone: '9015550100', status: 'new', stage: 'New Lead', source: 'Referral', createdAt: at, updatedAt: at });
H.cset('projectDocs', [D('OLD')]); H.cset('leads', [L('L1')]);
['vendors', 'subs', 'timesheets', 'expenses', 'invoices', 'schedule', 'estimates', 'customers'].forEach(k => H.cset(k, []));
const c = await H.computer('late', { build: B });
await H.signIn(c, AD, 5000); await H.waitFor(c, () => (window._gcProjectDocs || []).length === 1 && (window._crm.leads || []).length === 1 && !!window._gcApplySync && !document.querySelector('#gc-boot-cover'), null, 60000);
await H.sleep(6000);
const ids = a => (a || []).map(x => x.id);
const go = async (key, set, theirs, mine, wait, how) => {
  if (theirs) H.cset(key, H.cget(key).concat([theirs]));                                   /* someone else's row is in the cloud … */
  await c.ev(([key, set, theirs, mine, wait]) => { window.__GC_MANUAL_AT__ = Date.now(); const now = key === 'leads' ? window._crm.leads : window._gcProjectDocs;
    if (theirs) window._gcApplySync(key, now.concat([theirs])); else window.__gcListSetterOf(key)(x => x);                            /* … the background refresh brings it in … */
    if (wait) setTimeout(() => { window.__GC_MANUAL_AT__ = Date.now(); window[set](l => l.concat([mine])); }, wait); if (!wait) window[set](l => l.concat([mine])); }, [key, set, theirs, mine, wait]);   /* … and the person adds theirs in the same second */
  let dev = [], cl = []; for (let i = 0; i < 30; i++) { await H.sleep(500); dev = ids(await c.ev(k => window.idbGet(k), key)); cl = ids(H.cget(key)); if (dev.includes(mine.id) && cl.includes(mine.id)) break; }
  ok(key + ' (' + how + '): it is on the screen', await c.ev(([k, id]) => (k === 'leads' ? window._crm.leads : window._gcProjectDocs).some(x => x.id === id), [key, mine.id]));
  ok(key + ' (' + how + '): it is kept on this device', dev.includes(mine.id), dev);
  ok(key + ' (' + how + '): it reached the cloud', cl.includes(mine.id), cl);
  ok(key + ' (' + how + '): the other person’s row is still there', !theirs || (cl.includes(theirs.id) && dev.includes(theirs.id)), { dev, cl });
};
const now = () => ({ updatedAt: new Date().toISOString() });
await go('projectDocs', '_setProjectDocs', D('THEIRS'), Object.assign(D('MINE'), now()), 150, 'just after a refresh');
await go('projectDocs', '_setProjectDocs', null, Object.assign(D('MINE2'), now()), 150, 'a refresh with nothing new');
await go('projectDocs', '_setProjectDocs', D('THEIRS3'), Object.assign(D('MINE3'), now()), 0, 'in the same redraw');
await go('leads', '_setLeads', null, Object.assign(L('L3'), now()), 150, 'a refresh with nothing new');
await go('leads', '_setLeads', L('L4'), Object.assign(L('L5'), now()), 0, 'in the same redraw');
/* a refresh alone is not a change: nothing is sent back */
await H.sleep(3000); const w0 = H.writes.filter(w => w.key === 'projectDocs').length;
H.cset('projectDocs', H.cget('projectDocs').concat([D('THEIRS2')])); await c.ev(d => { window._gcApplySync('projectDocs', window._gcProjectDocs.concat([d])); }, D('THEIRS2')); await H.sleep(5000);
ok('a refresh alone sends nothing back to the cloud', H.writes.filter(w => w.key === 'projectDocs').length === w0, H.writes.filter(w => w.key === 'projectDocs').slice(w0));
console.log('LATESAVE: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
