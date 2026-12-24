// test_PMINBOX.mjs <repo> [shots-dir] — patch PMINBOX (app watch 12/23: a PM on the phone tapped "N new leads not assigned yet" and nothing
// opened; owner: "PMs get leads only from admin or office"). Does what the PM did: phone, ◈ Leads, 📥 Lead Inbox. Made-up data.
//   A PM: no count and no lead there that nobody gave him; the ones given to him stay. An admin: the count and every new lead, as before.
import path from 'path'; import fs from 'fs'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (m, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const E = { admin: 'oowner@example.com', pm: 'ppm@example.com' };
H.ACCOUNTS[E.admin] = { id: 'u-o', name: 'Olive Owner', role: 'admin' }; H.ACCOUNTS[E.pm] = { id: 'u-pm', name: 'Pat Pm', role: 'staff' };
const at = new Date(Date.now() - 864e5).toISOString(), ME = { pm: 'Pat Pm', pmEmail: E.pm };
const L = (id, name, o) => Object.assign({ id, inboxId: 'LI-' + id, client: name, name: name + ' roof repair', leadKind: 'Residential', service: 'roof repair', type: 'Roofing', source: 'Website', stage: 'New Lead', status: 'new', inboxState: 'new', phone: '9015550100', createdAt: at, receivedAt: at, updatedAt: at }, o);
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: E.admin, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Pm', email: E.pm, role: 'Project Manager', active: true }, { id: 'u3', name: 'Quinn Pm', email: 'qpm@example.com', role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'PRJPI1', name: 'Mine Alder', client: 'Alder LLC', type: 'Residential', status: 'active', pm: 'Pat Pm', autoPO: 'Z101', address: '1 Demo St, Memphis, TN', createdAt: at, updatedAt: at }]);
H.cset('leads', [
  L('PI_MINE', 'Given Gray', Object.assign({ inboxState: 'assigned', assignedBy: 'Olive Owner', assignedAt: at, pmAssign: { email: E.pm, name: 'Pat Pm', by: 'Olive Owner', byEmail: E.admin, role: 'admin', at } }, ME)),
  L('PI_OTHER', 'Quinnlead Quill', { inboxState: 'assigned', assignedBy: 'Olive Owner', assignedAt: at, pm: 'Quinn Pm', pmEmail: 'qpm@example.com' }),
  L('PI_NONE1', 'Nobody Nunn', {}), L('PI_NONE2', 'Unclaimed Ulm', {})]);
['vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true })); H.onFn('bid-inbox', () => ({ ok: true, items: [] }));
const OPEN = [];
async function inbox(k, mobile, file){
  const c = await H.computer(k + (mobile ? 'm' : ''), { build: BUILD, mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, E[k], 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.leads || []).length >= 4 && window._gcLeadInbox && window._gcLeadScope && window._gcRP && window._gcRP.role()), 60000, 'ready ' + k);
  await H.sleep(3000); await c.ev(() => window._setView('leads')); await H.sleep(4500);
  const first = await c.ev(() => document.body.innerText);
  const v = await c.ev(() => { const b = document.querySelector('#gc-leads-tabs [data-gc-tab="bidboard"]'), bd = b && b.querySelector('.gcls-badge'); return { tab: !!b, title: b ? b.title : '', badge: bd ? bd.textContent : '', count: window._gcLeadInbox.count(), chip: (document.getElementById('gc-leadsee') || {}).innerText || '' }; });
  await c.ev(() => { const b = document.querySelector('#gc-leads-tabs [data-gc-tab="bidboard"]'); if (b) b.click(); }); await H.sleep(4500);
  v.on = await c.ev(() => (document.getElementById('gc-leads-tabs') || { getAttribute(){ return ''; } }).getAttribute('data-tab')); v.text = await c.ev(() => document.body.innerText);
  v.first = /Given Gray/.test(first); v.tick = /Nobody Nunn|Unclaimed Ulm|Quinnlead Quill/.test(first);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); try { await c.page().screenshot({ path: path.join(SHOTS, file) }); } catch (e) {} }
  return v;
}
const has = (v, l) => l.filter(x => v.text.toLowerCase().includes(x.toLowerCase())), NOT = ['Quinnlead Quill', 'Nobody Nunn', 'Unclaimed Ulm'];
try {
  for (const m of [true, false]) { const v = await inbox('pm', m, 'pm-inbox-' + (m ? 'phone' : 'desk') + '.png'), w = m ? 'phone' : 'computer', i = Object.assign({}, v, { text: has(v, NOT) });
    ok('1 PM on a ' + w + ': no "new leads not assigned yet" count', !v.badge && !/not assigned yet/.test(v.title) && v.count === 0 && !/\d+ new/.test(v.chip), i);
    ok('2 PM on a ' + w + ': the Lead Inbox names nobody else\'s lead', !has(v, NOT).length, i);
    ok('3 PM on a ' + w + ': the Leads page has the lead he was given, and no other', v.first && !v.tick, i); }
  const a = await inbox('admin', false, 'admin-inbox.png'), j = Object.assign({}, a, { text: has(a, NOT.concat(['Given Gray'])) });
  ok('4 an admin still sees the count of new leads', a.count === 2 && a.badge === '2', j); ok('5 an admin still sees every new lead in the Lead Inbox', has(a, ['Nobody Nunn', 'Unclaimed Ulm']).length === 2, j);
} catch (e) { ok('the test ran to the end', false, String(e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
