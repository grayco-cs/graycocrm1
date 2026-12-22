// test_APPROFFICE.mjs <build-dir> [shot-dir] — owner 12/21, a screenshot of "Dup review · Possible duplicate document — same file (same
// contents), differs in job" with "Approve & send" on HIS list: "admin definitely doesn't approve basic office type things like possible
// duplicates, that's office". The same made-up cards, the admin's Approvals and the office's. Offline.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const OWN = 'owner.apo@grayco-cs.com', OFF = 'office.apo@grayco-cs.com';
ACCOUNTS[OWN] = { id: 'u-apown', name: 'Demo Owner AO', role: 'admin' }; ACCOUNTS[OFF] = { id: 'u-apoff', name: 'Demo Office AO', role: 'office' };
const at = new Date(Date.now() - 39 * 36e5).toISOString();
const q = (id, kind, title, extra) => Object.assign({ id, kind, status: 'waiting', step: 'pm', steps: ['pm', 'admin'], pm: 'Demo Owner AO', pmEmail: OWN, jobId: 'P1', jobName: 'Demo Clinic Job', to: '', channel: 'crm', title, subject: title, html: '<p>' + title + '</p>', attachments: [], createdAt: at, updatedAt: at, meta: {} }, extra || {});
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner AO', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Office AO', email: OFF, role: 'Office Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Clinic Job', client: 'Demo Customer', address: '10 Demo Rd', autoPO: 'D301', status: 'active', pm: 'Demo Owner AO', type: 'Commercial Reno', createdAt: at, updatedAt: at }]);
cset('gc_approval_queue', [
  q('d_doc', 'dup_review', 'Possible duplicate document — same file (same contents), differs in job'),
  q('d_inv', 'dup_review', 'Possible duplicate invoice — same job, number, differs in amount', { meta: { dup: { kind: 'invoice', aLine: 'Invoice 1042', bLine: 'Invoice 1042', differs: ['amount'] } } }),
  q('w9', 'w9_reply', 'W-9 to Demo Company', { channel: 'email', to: 'ap@example.test' }),
  q('ty', 'thank_you', 'Thank you — Demo Customer', { channel: 'email', to: 'cust@example.test' }),
  q('ct', 'contract', 'Contract to sign — Demo Customer', { channel: 'email', to: 'cust@example.test', step: 'admin', steps: ['admin'], adminSince: at })]);
['estimates', 'invs', 'invoices', 'expenses', 'schedule', 'leads', 'vendors', 'punch', 'customers', 'cos', 'changeOrders', 'projectDocs', 'subs'].forEach(k => cset(k, []));
H.onFn('portal', () => ({ ok: true, items: [], list: [] }));
async function see(name, email){
  const A = await computer(name, { build }), p = A.page(), r = { A };
  const ev = async f => { for (let i = 0; ; i++) { try { return await A.ev(f); } catch (e) { if (i > 5 || !/context was destroyed|navigation/i.test(String(e))) throw e; await sleep(1500); } } };   /* the page may reload itself once after sign-in */
  r.in = await signIn(A, email, 30000);
  await waitFor(A, () => typeof window._gcCustApprovals === 'function' && (window._gcCustApprovals().all || []).length >= 4 && !!window._gcApprSlim, null, 60000); await sleep(2500);
  for (let i = 0; i < 8; i++) { await ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); await sleep(1000); if (await p.locator('.apx-row').count()) break; }
  r.rows = await ev(() => [...document.querySelectorAll('.apx-row')].map(e => ({ k: e.getAttribute('data-k'), text: e.innerText, btns: [...e.querySelectorAll('button')].map(b => b.textContent.trim()) })));
  if (SHOTS) { await ev(() => { [...document.querySelectorAll('button')].filter(b => /^Later$/.test(b.textContent.trim())).forEach(b => b.click()); const e = document.querySelector('.apx-row[data-k="ap2:d_inv"]') || document.querySelector('.apx-row'); if (e) e.scrollIntoView({ block: 'center' }); }); await sleep(500); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); }
  return r;
}
let L = [];
try {
  L = await Promise.all([see('admin', OWN), see('office', OFF)]);
  const [a, o] = L, ks = r => (r.rows || []).map(x => x.k);
  ok(a.in && o.in, 'the admin and the office sign in');
  ok(!ks(a).some(k => /d_doc|d_inv|:w9$/.test(k)), 'admin: no possible duplicates, no W-9 reply (even as the job’s PM)', ks(a));
  ok(ks(a).includes('ap2:ct') && ks(a).includes('ap2:ty'), 'admin: the contract and the customer message are still his', ks(a));
  ok(ks(o).includes('ap2:d_inv') && ks(o).includes('ap2:w9'), 'office: has the possible duplicate and the W-9 reply', ks(o));
  ok(!ks(o).includes('ap2:d_doc'), 'nobody: the same file on two jobs is not a duplicate', ks(o));
  const d = (o.rows || []).find(x => x.k === 'ap2:d_inv') || { btns: [], text: '' };
  ok(d.btns.some(b => /Merge/.test(b)) && !d.btns.some(b => /send/i.test(b)) && !/to the customer|sends this e-mail/i.test(d.text), 'its buttons say Merge; nothing about sending to a customer', d);
  ok(!L.some(r => (r.A.errs || []).some(e => /APPRSLIM|APPROFFICE/.test(String(e)))), 'no page errors');
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const r of L) { try { await r.A.close(); } catch (e) {} }
console.log(`APPROFFICE ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
