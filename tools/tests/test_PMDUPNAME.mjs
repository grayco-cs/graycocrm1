// test_PMDUPNAME.mjs <build-dir> — patch PMDUPNAME (12/23, from the Launch Job check): on a PM's open lead page the yellow "Already in the CRM" box
// named another PM's lead. PMs see only their own: a PM / APM / estimator who does not own the other record reads only "This may already be in the
// CRM. Ask the office." (no name, address or PM, no Link button). His own second record, and the office / an admin: the full box. Made-up data.
// Usage: node tools/tests/test_PMDUPNAME.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H, BUILD = process.argv[2] || '.';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = byId('u-wesley'), PM = byId('u-pm'), ago = n => new Date(Date.now() - n * 864e5).toISOString();
const ld = (id, name, pm, addr, phone, d) => ({ id, name, client: name, contactName: name, stage: 'New Lead', source: 'Website', address: addr, phone, pm, createdBy: pm, createdAt: ago(d), updatedAt: ago(d) });
function seed(role, adm){
  H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role, title: role, active: true }, { id: 'u3', name: 'Zeta Other', email: 'zeta@example.com', role: 'Project Manager', title: 'Project Manager', active: true }]);
  /* the same address and customer: L1 is his, L2 is the other PM's · L3 and L4 are both his */
  H.cset('leads', [ld('L1', 'Sam Sample', 'Demo PM', '12 Sample Oak St, Memphis, TN 38103', '9015557611', 2), /* (an admin's computer merges the very same customer + address by itself: his pair shares the address only) */ ld('L2', adm ? 'Zoe Zebra' : 'Sam Sample Zebra', 'Zeta Other', '12 Sample Oak St, Memphis, TN 38103', adm ? '9015557699' : '9015557611', 5), ld('L3', 'Ann Own', 'Demo PM', '40 Sample Elm St, Memphis, TN 38104', '9015557622', 2), ld('L4', 'Ann Own Second', 'Demo PM', '40 Sample Elm St, Memphis, TN 38104', '9015557622', 5)]);
  H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Other Customer', address: '1 Demo St', pm: 'Demo PM', status: 'active', createdAt: ago(9), updatedAt: ago(9) }]); for (const k of ['subs', 'vendors', 'schedule', 'customers', 'projectDocs']) H.cset(k, []);
}
const box = async (c, id) => { await c.ev(id => { window._gcLeadsHub.open(id); }, id); await sleep(3500); return c.ev(() => { const b = document.querySelector('#gcl-drawer [data-gcls2]'); return b ? { t: b.textContent.replace(/\s+/g, ' '), h: b.innerHTML } : null; }); };
for (const [role, email] of [['Project Manager', PM], ['Assistant PM', PM], ['Estimator', PM], ['Project Manager', ADMIN]].filter(x => !process.env.ADMIN_ONLY || x[1] === ADMIN)) {
  const adm = email === ADMIN; console.log(adm ? 'Admin' : role); seed(role, adm); const c = await H.computer('Desk', { build: BUILD }); await H.signIn(c, email, 45000);
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => (window._crm && window._crm.leads || []).length >= 2 && !!(window._gcLeadsHub && window._gcLeadsHub.open), null, 60000); await c.ev(() => window._setView('leads')); await sleep(5000);
  let b = await box(c, 'L1'); if (!b) { ok(false, 'the lead opens with its box'); await c.close(); continue; }
  if (adm) ok(/Already in the CRM/.test(b.t) && /Zebra/.test(b.t) && /Zeta Other/.test(b.t) && /Link to it/.test(b.t), 'the full box, with the name and Link to it', b.t);
  else { ok(/This may already be in the CRM\. Ask the office\./.test(b.t) && !/Zebra|Zeta|Link to it/.test(b.t) && !/L2|Zebra|Zeta/.test(b.h), 'another PM’s lead: one plain line, no name, no PM, no button', b.t);
    b = await box(c, 'L3'); ok(b && /Already in the CRM/.test(b.t) && /Ann Own Second/.test(b.t), 'his own second lead: the full box', b && b.t); }
  await c.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
