// test_CLAIMSTRAIGHT.mjs <build> [shots-dir] — patch CLAIMSTRAIGHT (owner 12/24): the claim that came in to claims@ and went straight to the insurance PM.
//   A. the office's computer takes it in: his name and the rule stay on it.  B. the insurance PM's phone: it is in his own Leads list.
//   C. a plain PM does not see it.  D. several insurance PMs: the Senior has it and can pick who takes it; the insurance PM cannot pass on his own. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href), at = new Date(Date.now() - 36e5).toISOString();
const E = { admin: 'oowner@example.com', ins: 'iins@example.com', sr: 'ssenior@example.com', pm: 'ppm@example.com' }, N = { admin: 'Olive Owner', ins: 'Ira Insurance', sr: 'Sam Senior', pm: 'Pat Pm' };
Object.keys(E).forEach(k => { H.ACCOUNTS[E[k]] = { id: 'u-' + k, name: N[k], role: k === 'admin' ? 'admin' : 'staff' }; });
H.resetCloud();
H.cset('users', [{ id: 'u1', name: N.admin, email: E.admin, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: N.ins, email: E.ins, role: 'Insurance', title: 'Insurance Restoration PM', active: true },
  { id: 'u3', name: N.sr, email: E.sr, role: 'Insurance', title: 'Senior Insurance PM', active: true }, { id: 'u4', name: N.pm, email: E.pm, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'PRJ1', name: 'Demo Job', client: 'Demo', status: 'active', pm: N.pm, createdAt: at, updatedAt: at }]);
H.cset('leads', [{ id: 'L_OLD', client: 'Old Demo', name: 'Old Demo roof', leadKind: 'Residential', type: 'Roofing', stage: 'New Lead', phone: '9015550100', pm: N.pm, pmEmail: E.pm, assignedBy: N.admin, createdAt: at, updatedAt: at }]);
['vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
const item = (id, who, k, by) => ({ id, rev: 1, status: 'new', origin: 'claims', sourceKind: 'claims-email', source: 'Claims e-mail (claims@)', title: 'Insurance claim — ' + who + ' — 12 Demo Rd', type: 'insurance', isInsurance: true, address: '12 Demo Rd', city: 'Memphis', state: 'TN', receivedAt: at, updatedAt: at,
  contact: { name: who, phone: '(901) 555-0122', email: '' }, notes: ['Insurance claim'], leadRole: 'insurance', pm: N[k], pmEmail: E[k], assignedBy: by, assignedAt: at, pmAssign: { email: E[k], name: N[k], by, byEmail: '', role: 'position', at }, leadExtra: { unassigned: false, claimNumber: 'DEMO-' + id, contactName: who, insurance: 'yes' } });
const ITEMS = [item('LI-cs1', 'Given Gail', 'ins', 'Given to the insurance PM'), item('LI-cs2', 'Pick Perry', 'sr', 'Given to the Senior Insurance PM')];
H.onFn('texts', () => ({ ok: true })); H.onFn('bid-inbox', () => ({ ok: true, items: ITEMS, takers: [] }));
const OPEN = [];
async function boot(k, mobile){
  while (OPEN.length) { try { await OPEN.pop().close(); } catch (e) {} }   /* one browser window at a time: four open at once ran out of memory */
  const c = await H.computer(k, { build: BUILD, mobile: !!mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c); await H.signIn(c, E[k], 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && window._gcLeadScope && window._gcMyScope && window._gcRP && window._gcRP.role() && window._gcLeadsHub && (window._crm.leads || []).length >= 1), null, 60000); await H.sleep(3500); return c;
}
const mine = c => c.ev(() => window._gcLeadScope.visible().filter(x => /cs[12]$/.test(x)).sort()), pic = async (c, f) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); try { await c.page().screenshot({ path: path.join(SHOTS, f) }); } catch (e) {} } };
const drawer = async (c, id) => { await c.ev(() => window._setView('leads')); await H.sleep(3000); await c.ev(i => window._gcLeadsHub.open ? window._gcLeadsHub.open(i) : 0, id); return H.waitFor(c, () => { const s = document.querySelector('#gcl-drawer select[data-d="assign"]'); return s ? { off: s.disabled, t: s.closest('#gcl-drawer').innerText.slice(0, 1500) } : null; }, null, 15000); };
try {
  let c = await boot('admin');
  const L = await H.waitFor(c, () => { const l = (window._crm.leads || []).filter(x => /cs[12]$/.test(x.id)); return l.length === 2 ? l.map(x => ({ id: x.id, pm: x.pm, e: x.pmEmail, by: x.assignedBy, st: x.inboxState, r: (x.pmAssign || {}).role })) : null; }, null, 60000);
  const g = (L || []).find(x => /cs1$/.test(x.id)) || {}; ok('A. the lead comes in with the insurance PM on it, given by the rule', g.pm === N.ins && g.e === E.ins && /^Given to the insurance PM/.test(g.by) && g.r === 'position' && g.st === 'assigned', L);
  await H.sleep(5000);   /* saved to the cloud */
  c = await boot('ins', true); let v = await mine(c); ok('B. the insurance PM, on the phone: his claim is in his Leads, the Senior\'s is not', JSON.stringify(v) === JSON.stringify(['LEADIN-cs1']), v);
  let d = await drawer(c, 'LEADIN-cs1'); ok('B. it opens; he does not pass it on himself', !!d && d.off === true && /Given Gail/.test(d.t), d); await pic(c, 'ins_phone.png');
  c = await boot('pm'); v = await mine(c); ok('C. a plain PM sees neither', v.length === 0, v);
  c = await boot('sr'); v = await mine(c); ok('D. the Senior has the one to pass on', v.includes('LEADIN-cs2'), v);
  d = await drawer(c, 'LEADIN-cs2'); ok('D. he can pick who takes it', !!d && d.off === false, d); await pic(c, 'senior.png');
  await c.ev(n => { const s = document.querySelector('#gcl-drawer select[data-d="assign"]'); s.value = n; s.dispatchEvent(new Event('change', { bubbles: true })); }, N.ins);
  const p = await H.waitFor(c, x => { const l = (window._crm.leads || []).find(y => y.id === 'LEADIN-cs2'); return l && l.pm === x ? { by: l.assignedBy, e: l.pmEmail } : null; }, N.ins, 15000); ok('D. he gives it to the insurance PM: saved, by him', !!p && p.by === N.sr, p);
} catch (e) { ok('no crash', false, String(e && e.message).slice(0, 300)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log('CLAIMSTRAIGHT: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
