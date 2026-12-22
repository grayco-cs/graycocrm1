// test_LOSTKEEP.mjs <build-dir> — Projects → ❌ Lost: "Archive all lost" keeps every job in the CRM (it used to delete them for good). Made-up data only.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 400))); };
const at = new Date(Date.now() - 5 * 864e5).toISOString(), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }]);
const J = (id, status) => ({ id, name: 'Demo ' + id, client: 'Cust ' + id, address: id.length + '1 ' + id + ' St, Memphis TN', status, pm: 'Ada Admin', autoPO: id, createdAt: at, updatedAt: at });
H.cset('projects', [J('LA', 'lost'), J('LB', 'lost'), J('KEEP', 'active')]);
['leads', 'vendors', 'subs', 'timesheets', 'expenses', 'projectDocs', 'invoices', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
const c = await H.computer('lost', { build: B }); let dlg = 0; c.page().on('dialog', d => { dlg++; d.dismiss(); });
await H.signIn(c, AD, 5000); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length === 3 && !!window._gcFoAsk && !document.querySelector('#gc-boot-cover'), null, 60000);
const press = (t, exact) => c.ev(([t, exact]) => { const b = [...document.querySelectorAll('button')].reverse().find(b => b.getClientRects().length && (exact ? b.innerText.trim() === t : b.innerText.includes(t))); if (b) b.click(); return !!b; }, [t, exact]);
await c.ev(() => window._setView('projects')); await H.sleep(2500);
ok('the ❌ Lost tab', await press('Lost')); await H.sleep(1500);
ok('🗄 Archive all lost (2), no "Delete All Lost"', await c.ev(() => /Archive all lost \(\s*2\s*\)/.test(document.body.innerText) && !/Delete All Lost/i.test(document.body.innerText)), await c.ev(() => [...document.querySelectorAll('main button')].map(b => b.innerText).slice(0, 40)));
await press('Archive all lost'); await H.sleep(500);
ok('it asks in the CRM sheet', await c.ev(() => /stay in the CRM/.test(document.body.innerText)));
await press('🗄 Archive them'); await H.sleep(2500);
const st = await c.ev(() => window._crm.projects.map(j => [j.id, !!j.archived, j.status]));
ok('both are archived with their status kept, the active job untouched', st.length === 3 && st.filter(x => x[1]).map(x => x[0]).sort().join() === 'LA,LB' && st.every(x => x[0] === 'KEEP' ? !x[1] : x[2] === 'lost'), st);
ok('they are off the Lost list', await c.ev(() => !/Demo LA|Demo LB/.test((document.querySelector('main') || document.body).innerText)));
ok('🗄 Show archived (2) shows them again', await press('Show archived (2)') && (await H.sleep(1500), await c.ev(() => /Demo LA/.test(document.body.innerText) && /Demo LB/.test(document.body.innerText)))); await press('Hide archived'); await H.sleep(800);
let cl = []; for (let i = 0; i < 40; i++) { cl = H.cget('projects') || []; if (cl.filter(j => j.archived).length === 2) break; await H.sleep(500); }
ok('the cloud still has all three', cl.length === 3 && cl.filter(j => j.archived && j.archivedWhy === 'lost').length === 2, cl.map(j => [j.id, j.archived]));
ok('no browser pop-up', dlg === 0); console.log('LOSTKEEP: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
