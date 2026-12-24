// test_LEADHANDOFF.mjs <repo> — the two lead steps the "many PMs at once" test could not finish (12/23 watch: C10, C11, C12, C14), on their own
// and without a loaded computer. Made-up data.  1 the office moves another PM's lead to a new PM: saved, and the new PM sees it (the old one no
// longer does).  2 a lead a PM types in is saved and is
// his (nothing to tick: the CRM decides whose lead it is, owner 12/23); the PM cannot approve it as his own; an admin can, and it is saved.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (m, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const E = { admin: 'oowner@example.com', office: 'ooffice@example.com', p1: 'ppm@example.com', p2: 'qpm@example.com' };
H.ACCOUNTS[E.admin] = { id: 'u-o', name: 'Olive Owner', role: 'admin' }; H.ACCOUNTS[E.office] = { id: 'u-f', name: 'Fay Office', role: 'office' };
H.ACCOUNTS[E.p1] = { id: 'u-p', name: 'Pat Pm', role: 'staff' }; H.ACCOUNTS[E.p2] = { id: 'u-q', name: 'Quinn Pm', role: 'staff' };
const at = new Date(Date.now() - 864e5).toISOString(); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: E.admin, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Fay Office', email: E.office, role: 'Office', active: true }, { id: 'u3', name: 'Pat Pm', email: E.p1, role: 'Project Manager', active: true }, { id: 'u4', name: 'Quinn Pm', email: E.p2, role: 'Project Manager', active: true }]);
H.cset('leads', [{ id: 'LH1', client: 'Given Gray', name: 'Given Gray roof repair', leadKind: 'Residential', service: 'roof repair', type: 'Roofing', stage: 'New Lead', phone: '9015550100', createdAt: at, updatedAt: at, pm: 'Pat Pm', pmEmail: E.p1, assignedBy: 'Olive Owner', assignedAt: at, pmAssign: { email: E.p1, name: 'Pat Pm', by: 'Olive Owner', byEmail: E.admin, role: 'admin', at } }]);
['projects', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true })); H.onFn('bid-inbox', () => ({ ok: true, items: [] }));
const OPEN = [];
const boot = async k => { const c = await H.computer(k, { build: BUILD, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c); await H.signIn(c, E[k], 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.leads || []).length && window.GCLeadOriginUI && window._gcLeadScope && window._gcRP && window._gcRP.role()), 60000, 'ready ' + k); await H.sleep(2500); return c; };
const cloud = async f => { for (let i = 0; i < 60; i++) { const l = (H.cget('leads') || []).find(f); if (l) return l; await H.sleep(500); } return null; };
const sees = (c, id) => c.ev(x => window._gcLeadScope.visible().indexOf(x) > -1, id);
try {
  const o = await boot('office'), t0 = Date.now(), r = await o.ev(() => window.GCLeadOriginUI.assign('LH1', 'Quinn Pm')).catch(e => 'err ' + e);
  const l = await cloud(x => x.id === 'LH1' && x.pm === 'Quinn Pm'); ok('1a the office moves another PM\'s lead: saved in ' + Math.round((Date.now() - t0) / 1000) + ' s', r === true && !!l, { r, l: (H.cget('leads') || []).map(x => [x.id, x.pm, x.pmEmail]) });
  await o.close();
  const q = await boot('p2'); let has = false; for (let i = 0; i < 20 && !has; i++) { has = await sees(q, 'LH1'); if (!has) await H.sleep(500); } ok('1b the new PM has it', has); await q.close();
  const p = await boot('p1'); ok('1c the old PM no longer does', !(await sees(p, 'LH1')));
  const own = await p.ev(async () => { const f = document.createElement('div'); f.innerHTML = '<div><input></div>'; document.body.appendChild(f); window.GCLeadOriginUI.mountForm(f);
    const b = document.getElementById('gc-lo-form'), tick = !!(b && b.querySelector('input[type=checkbox]'));
    const o2 = window._gcSelfStamp({ id: 'LH2', name: 'Own Neighbor deck', client: 'Own Neighbor', phone: '901-555-0109', stage: 'New Lead', createdAt: new Date().toISOString() }, 'lead', 'desk'); window._setLeads(a => a.concat([o2])); f.remove(); return { form: !!b, tick }; });
  const w = await cloud(x => x.id === 'LH2'); ok('2a a lead a PM types in is saved and his, with nothing to tick', !!w && w.pm === 'Pat Pm' && own.form && !own.tick, { own, w: w && { pm: w.pm } });
  await H.sleep(1500); const self = await p.ev(() => window.GCLeadOriginUI.decide('LH2', 'approve')).catch(e => 'err ' + e); ok('2b the PM cannot approve it', self === false, self); await p.close();
  const a = await boot('admin'); await H.waitFor(a, () => (window._crm.leads || []).some(x => x.id === 'LH2'), 30000, 'lead'); const d = await a.ev(() => window.GCLeadOriginUI.decide('LH2', 'approve')).catch(e => 'err ' + e);
  const v = await cloud(x => x.id === 'LH2' && x.pmOwn && x.pmOwn.state === 'approved'); ok('2c an admin approves it: saved', d === true && !!v, { d, v });
} catch (e) { ok('the test ran to the end', false, String(e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
