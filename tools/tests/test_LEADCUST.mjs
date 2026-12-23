// test_LEADCUST.mjs <build-dir> — patch LEADCUST (12/23, found by the new-PM walk): a job made from a lead carries the lead's CUSTOMER ("Pat Sample"),
// never the lead's / job's own name, whichever way it is made; and 📤 Send on an estimate that hangs on a lead opens the send sheet. Made-up data only.
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SH = process.env.GC_SHOTS || ''; let bad = 0, n = 0;
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), PM = acct('u-pm'), now = new Date().toISOString();
H.resetCloud();
H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: acct('u-wesley'), role: 'Admin', active: true }, { id: 'U3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: '9015550199' }]);
const L = (id, name, x) => Object.assign({ id, name, client: 'Pat Sample', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN 38016', source: 'Referral', stage: 'Estimating', pm: 'Demo PM', assignedTo: 'Demo PM', type: 'Residential Reno', createdAt: now, updatedAt: now }, x);
H.cset('leads', [L('LMY1', 'Mine Sample Porch'), L('LMY2', 'Sample Deck Repair', { client: 'Robin Example', phone: '(901) 555-0113', address: '14 Sample Ave, Cordova, TN 38016' })]);
H.cset('projects', [{ id: 'PRJD1', name: 'Demo Other Job', client: 'Demo Client', address: '1 Demo Rd', pm: 'Demo PM', status: 'Active', createdAt: now, updatedAt: now }]);
H.cset('estimates', [{ id: 'EST9001', name: 'Mine Sample Porch', client: 'Pat Sample', clientPhone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN 38016', leadId: 'LMY1', pm: 'Demo PM', status: 'Draft', totalCharge: 1800, total: 1800, lines: [{ id: 'l1', desc: 'Replace porch boards (sample)', qty: 1, unit: 'LS', price: 1800, total: 1800 }], createdAt: now, updatedAt: now }]);
H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] })); H.onFn('portal-access', () => ({ ok: true, account: false }));
const c = await H.computer('custname', { build }); await H.signIn(c, PM, 9000);
await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.leads || []).length >= 2 && window._gcEstPdf && window._gcLeadInbox && window._gcLeadInbox.createJob ? 1 : 0, null, 60000); await H.sleep(2000);
await c.ev(() => { window.__t = []; new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(k => { if (k.nodeType === 1 && k.parentNode === document.body && (k.innerText || '').length < 300) window.__t.push((k.id || k.className) + ': ' + k.innerText); }))).observe(document.body, { childList: true }); });
/* the made-up PM signs in with a demo address; sending is for @grayco-cs.com accounts only, so the send step gets one */
await c.ev(() => window._setView('estimates')); await H.waitFor(c, () => (window._gcEstimatesState || []).some(e => e.id === 'EST9001') ? 1 : 0, null, 20000); await c.ev(() => { window.__GC_AUTH__.email = () => 'pm@grayco-cs.com'; });
await c.ev(() => window._gcEstPdf.openSend('EST9001')); await H.sleep(2500);
let ui = await c.ev(() => ({ send: !!document.getElementById('gc-estpdf-send'), prof: !!document.getElementById('gc-estpdf-prof'), said: window.__t.slice(-6) }));
ok(ui.send || ui.prof, 'Send on a lead\'s estimate opens the send sheet (or first asks what is missing on the customer)', ui);
if (ui.prof) { await c.ev(() => { const b = document.getElementById('gc-estpdf-prof'), f = (k, v) => { const i = b.querySelector('[data-f="' + k + '"]'); if (i && !i.value) i.value = v; }; f('email', 'pat@example.test'); f('phone', '9015550112'); const m = b.querySelector('[data-f="same"]'); if (m) { m.checked = true; m.dispatchEvent(new Event('change')); } const p = b.querySelector('[data-f="prefer"]'); if (p && !p.value) p.selectedIndex = 1; });
  if (SH) await c.page().screenshot({ path: SH + '/custname_prof.png' });
  await c.ev(() => { const b = [...document.querySelectorAll('#gc-estpdf-prof button')].find(x => /save|next|continue/i.test(x.textContent)); if (b) b.click(); }); await H.sleep(2500); ui = await c.ev(() => ({ send: !!document.getElementById('gc-estpdf-send'), p: (document.getElementById('gc-estpdf-prof') || {}).innerText })); ok(ui.send, 'then the send sheet', ui); }
if (SH) await c.page().screenshot({ path: SH + '/custname_send.png' });
ok(await c.ev(() => /555.?0112/.test((document.querySelector('#gc-estpdf-send [data-ph]') || {}).value || '')), 'with the customer\'s phone filled in'); await c.ev(() => { const o = document.getElementById('gc-estpdf-send'); if (o) o.remove(); });
const r = await c.ev(() => window._gcLeadInbox.createJob('LMY2').then(x => x, e => ({ err: e.message }))); await H.sleep(1500);
const j = await c.ev(i => { const p = (window._crm.projects || []).find(x => x.id === i); return p && { client: p.client, name: p.name, phone: p.clientPhone }; }, r && r.pid);
ok(j && j.client === 'Robin Example' && j.name === 'Sample Deck Repair', 'a job made from a lead has the lead\'s customer on it', [r, j]);
ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs);
console.log(bad ? 'LEADCUST ' + (n - bad) + '/' + n + ' — ' + bad + ' FAILED' : 'LEADCUST ALL ' + n + ' PASSED'); process.exit(bad ? 1 : 0);
