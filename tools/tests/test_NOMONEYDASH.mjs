// test_NOMONEYDASH.mjs <repo> — an Assistant PM, a superintendent and the Marketing Manager open the CRM and every page they can: no job
// money anywhere, also not for a moment (12/24: an Assistant PM's Dashboard showed "My active jobs $121,500"). The job's PM still sees his. Made-up data.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (m, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const at = new Date(Date.now() - 864e5).toISOString(), P = { apm: ['Demo Apm', 'Assistant PM'], super: ['Demo Super', 'Superintendent'], mk: ['Demo Mk', 'Marketing Manager'], pm: ['Demo Pm', 'Project Manager'] };
H.resetCloud(); for (const k in P) H.ACCOUNTS['demo.' + k + '@example.com'] = { id: 'u-' + k, name: P[k][0], role: 'staff' };
H.cset('users', Object.keys(P).map(k => ({ id: 'n-' + k, name: P[k][0], email: 'demo.' + k + '@example.com', role: P[k][1], payType: 'salary', active: true })));
const job = (id, name, c) => ({ id, name, client: name + ' Customer', phone: '9015550100', address: '10 Sample St, Memphis, TN', status: 'active', phase: 'In Progress', pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', apm: 'Demo Apm', apmEmail: 'demo.apm@example.com', superintendent: 'Demo Super', superEmail: 'demo.super@example.com', super: 'Demo Super', companyId: 'construction', contract: c, contractStatus: 'signed', createdAt: at, updatedAt: at });
H.cset('projects', [job('J1', 'Sample Kitchen', 21507), job('J2', 'Sample Tenant Finish', 100003)]);
H.cset('invs', [{ id: 'I1', pid: 'J1', invNum: '7001', type: 'client', amt: 8009, status: 'sent', date: at.slice(0, 10), sentDate: at.slice(0, 10), companyId: 'construction', updatedAt: at }]);
['leads', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'cos', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
const RX = '(121,?51\\d|21,?507|100,?003|8,?009|\\$ ?\\d{1,3}(,\\d{3})+)';
for (const who of (process.env.WHO || 'apm,super,mk,pm').split(',')) {
  const c = await H.computer('nm-' + who, { build: BUILD, mobile: who === 'super', init: [H.fillNone || (() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} })] });
  try {
    await c.ev(rx => { const R = new RegExp(rx), seen = window.__SEEN = {}; setInterval(() => { const t = (document.body && document.body.innerText || '').replace(/\s+/g, ' '), m = t.match(new RegExp('.{0,50}' + rx)); if (m) { const k = m[0].slice(-70); seen[k] = (seen[k] || 0) + 1; } }, 120); }, RX).catch(() => {});
    await H.signIn(c, 'demo.' + who + '@example.com', 9000); await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length), null, 60000); await H.sleep(5000);
    await c.ev(rx => { if (window.__SEEN) return; const seen = window.__SEEN = {}; setInterval(() => { const m = document.body.innerText.replace(/\s+/g, ' ').match(new RegExp('.{0,50}' + rx)); if (m) { const k = m[0].slice(-70); seen[k] = (seen[k] || 0) + 1; } }, 120); }, RX);
    for (const v of ['dashboard', 'projects', 'accounting', 'invoices', 'payments', 'reports', 'dashboard']) { await c.ev(v => { try { window._setView(v); } catch (e) {} }, v); await H.sleep(2600); }
    const seen = await c.ev(() => window.__SEEN);
    if (who === 'pm') ok('the job\'s PM still sees his own money', Object.keys(seen).length > 0, seen); else ok(P[who][1] + ': no money on any page, not even for a moment', !Object.keys(seen).length, seen);
    if (process.env.SHOTS) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'nomoney_' + who + '.png') });
  } catch (e) { ok(who + ': ran to the end', false, String(e && e.stack || e)); }
  try { await (c.ctx ? c.ctx.close() : c.close()); } catch (e) {}
}
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
