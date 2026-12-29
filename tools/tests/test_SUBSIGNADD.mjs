// test_SUBSIGNADD.mjs <build-dir> [shot-dir] — patch SUBSIGNADD (owner 12/21, a screenshot of "Which sub signs this?" saying "No subs on this
// job yet — add the sub on the job, then approve again": "be able to add the sub from here to the job"). Offline harness; made-up data.
// Exactly what they did: a Davis-Bacon paper on a job with NO subs → approve → the box. The portal function here refuses a sub the CLOUD
// job does not have yet, as the real portal.js does ("That sub is not on this job.").
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.subsign@grayco-cs.com'; ACCOUNTS[OWNER] = { id: 'u-ssown', name: 'Demo Owner SS', role: 'admin' };
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64');
const SUBS = [{ id: 'SUBJ', name: 'Example Concrete LLC', contact: 'Jose Example', email: 'jose@example-concrete.test', trade: 'Concrete' }, { id: 'SUBO', name: 'Other Paint Co', contact: 'Olive Other', email: 'olive@otherpaint.test', trade: 'Paint' }];
const DOCS = { DOC1: 'Demo_Davis_Bacon_Forms_Filled.pdf', DOC2: 'Prevailing wage form Week 2.pdf' };
const item = (id, refId) => ({ id, kind: 'portal_publish', status: 'waiting', step: 'admin', steps: ['admin'], pm: 'Demo Owner SS', jobId: 'P1', jobName: 'Demo Clinic Job', to: '', channel: 'portal', title: '📄 Put in the customer portal — Document: ' + DOCS[refId],
  subject: 'Show in the customer’s portal', html: '<p>Approve</p>', attachments: [], createdAt: ago(0.1), updatedAt: ago(0.1), adminSince: ago(0.1), meta: { gateKey: 'd:' + refId, type: 'd', refId, urgency: 'soon' } });
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner SS', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Clinic Job', client: 'Demo Customer', address: '10 Demo Rd, Memphis TN', autoPO: 'D301', status: 'active', pm: 'Demo Owner SS', contract: 1, type: 'Commercial Reno', createdAt: ago(30), updatedAt: ago(30), subs: [] }]);
cset('projectDocs', Object.keys(DOCS).map(id => ({ id, pid: 'P1', name: DOCS[id], cat: 'Payroll', data: PDF, type: 'application/pdf', uploaded: ago(0.2).slice(0, 10), portalShare: true, confirmed: true })));
cset('gc_approval_queue', [item('aq_1', 'DOC1'), item('aq_2', 'DOC2')]);
cset('subs', SUBS);
['estimates', 'invs', 'invoices', 'expenses', 'schedule', 'leads', 'vendors', 'punch', 'customers', 'cos', 'changeOrders'].forEach(k => cset(k, []));
const CALLS = [], TOLD = [];
const cloudSubs = () => ((cget('projects') || []).find(p => p.id === 'P1') || {}).subs || [];
H.onFn('portal-access', ({ body }) => { if (body && body.action === 's-job-added') TOLD.push(body); return { ok: true }; });
H.onFn('portal', ({ body }) => {
  if (!body || body.action !== 'approval' || body.op !== 'approve') return { ok: true, items: [], list: [] };
  const on = cloudSubs().some(r => r.subId === body.subPick); CALLS.push({ id: body.id, subPick: body.subPick || '', on });
  if (!body.subPick) return { status: 409, body: { ok: false, needSub: true, error: 'Pick the sub.', title: '', subs: [], allowCustomer: true } };
  if (!on) return { status: 400, body: { ok: false, error: 'That sub is not on this job.' } };
  const q = cget('gc_approval_queue') || [], it = q.find(x => x.id === body.id);
  it.status = 'sent'; it.sentAt = new Date().toISOString(); it.approvals = [{ by: 'Demo Owner SS', step: 'admin' }]; cset('gc_approval_queue', q);
  return { ok: true, sent: true, item: it, subPortal: (SUBS.find(s => s.id === body.subPick) || {}).name };
});
const OPEN = [];
try {
  const A = await computer('OwnerDesk', { build }); OPEN.push(A); const p = A.page();
  const cdp = await p.context().newCDPSession(p);
  const size = (w, h, m) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: m });
  const shot = async f => { if (!SHOTS) return; const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, f), Buffer.from(r.data, 'base64')); };
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.projectDocs || []).length >= 2 && typeof window._gcCustApprovals === 'function' && !!window._gcSubSign && !!window._gcSubJobs, null, 90000);
  await sleep(3000); await size(1440, 900, false);
  const openBox = async id => { const k = 'ap2:' + id;
    for (let i = 0; i < 12; i++) {
      await A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); });
      await p.locator(`[data-apx-act$="|${k}|approve"]`).first().click({ timeout: 3000 }).catch(() => {}); await sleep(700);
      const y = p.locator(`[data-apx-conf="yes"][data-k="${k}"]`).first();
      if (await y.count()) { await y.click({ timeout: 3000 }).catch(() => {}); if (await waitFor(A, () => !!document.querySelector('.gcss-pick'), null, 4000)) return true; }
    } return false; };
  const waitCall = async (id, n = 40) => { for (let i = 0; i < n; i++) { const c = CALLS.find(x => x.id === id && x.on); if (c) return c; await sleep(500); } return null; };

  console.log('1. a job with no subs');
  ok(await openBox('aq_1'), 'approving opens "Which sub signs this?"');
  await shot('box_desktop.png');
  const find = p.locator('.gcss-pick [data-ss-find]');
  ok(await find.count() === 1, 'the box has a search to add a sub to this job');
  if (await find.count()) {
    await size(390, 844, true); await sleep(400); await shot('box_phone.png');
    ok(await A.ev(() => { const b = document.querySelector('.gcss-pick [role=dialog]').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }), 'it fits a phone');
    await size(1440, 900, false);
    await find.fill('zzzz'); await sleep(200);
    ok(await p.locator('.gcss-pick [data-ss-add]').count() === 0 && /No sub/i.test(await p.locator('.gcss-pick').innerText()), 'no match says so');
    await find.fill('jose'); await sleep(200);   /* the contact's name, not the company's */
    ok(await p.locator('.gcss-pick [data-ss-add]').count() === 1, 'typing a contact name finds the company');
    await shot('box_search.png');
    ok(!CALLS.some(c => c.id === 'aq_1' && c.subPick), 'nothing approved before a sub is tapped');
    await p.locator('.gcss-pick [data-ss-add="SUBJ"]').click();
    const c = await waitCall('aq_1');
    ok(c && c.subPick === 'SUBJ', 'one tap: added to the job, then approved for that sub', CALLS);
    await sleep(1500);
    ok(cloudSubs().filter(r => r.subId === 'SUBJ').length === 1, 'the sub is on the job once, in the cloud', cloudSubs());
    ok((cget('gc_approval_queue') || []).find(x => x.id === 'aq_1').status === 'sent', 'the approval is done');
    console.log('2. the next paper');
    ok(await openBox('aq_2'), 'the box opens for the next paper');
    ok(await p.locator('.gcss-pick [data-ss-sub="SUBJ"]').count() === 1, 'the sub just added is now in the job’s list');
    await p.locator('.gcss-pick [data-ss-find]').fill('concrete'); await sleep(200);
    ok(await p.locator('.gcss-pick [data-ss-add="SUBJ"]').count() === 0, 'and is not offered a second time to add');
    const n = CALLS.filter(c => c.subPick).length; await p.locator('.gcss-pick [data-ss-x]').click(); await sleep(1000);
    ok(CALLS.filter(c => c.subPick).length === n && cloudSubs().length === 1, 'Cancel changes nothing');
    await sleep(3500); ok(!TOLD.length, 'nothing is e-mailed to the sub, as the box says', TOLD);
  }
  ok(!A.dialogs.length, 'no alert / confirm / prompt', A.dialogs);
  ok(!(A.errs || []).some(e => /SUBSIGN|_gcSubSign/.test(String(e))), 'no page errors from this block', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`SUBSIGNADD ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
