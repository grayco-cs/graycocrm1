// test_SUBSIGN.mjs <build-dir> [shot-dir] — patch SUBSIGN (owner 12/16: "documents for approval for sub to sign have to go in their portal
// too, that's like davis bacon papers scopes etc."). The owner's ✅ Approvals card "FOR JOSE TO SIGN - Q&A Certified Payroll" offered
// "Put in portal" — and it went in the CUSTOMER's portal. Offline harness (GC_HARNESS = harness_N.mjs); made-up job, customer and subs;
// the portal function is answered here (the server side is test_SUBSIGN_fn.mjs on the real portal.js).
//   1. the card reads "✅ Put in Example Concrete LLC’s portal" and its sentence says never the customer's
//   2. tapping it sends Jose's sub id (subPick) — the toast says it is in his portal, not the customer's
//   3. a sub paper with no name (prevailing wage form) → the CRM's own picker of the job's subs (no alert / confirm / prompt); the pick is sent
//   4. a customer paper keeps "✅ Approve — put in portal" and sends no sub
//   5. no dialogs, no page errors; 2x screenshots of the card (desktop + phone)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.subsign@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-ssown', name: 'Demo Owner SS', role: 'admin' };
const pdf = name => 'data:application/pdf;base64,' + Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF ${name}`).toString('base64');
const T_JOSE = 'FOR JOSE TO SIGN - Q&A Certified Payroll.pdf', T_WH = 'Prevailing wage form Week 2.pdf', T_CUST = 'Change order #3 — Fence (signed).pdf';
const SUBS = [{ id: 'SUBJ', name: 'Example Concrete LLC', contact: 'Jose Example', email: 'jose@example-concrete.test', trade: 'Concrete' }, { id: 'SUBO', name: 'Other Paint Co', contact: 'Olive Other', email: 'olive@otherpaint.test', trade: 'Paint' }];
function item(id, title, refId){
  return { id, kind: 'portal_publish', status: 'waiting', step: 'admin', steps: ['admin'], pm: 'Demo Owner SS', jobId: 'P1', jobName: 'Demo Clinic Job', to: '', channel: 'portal', title: '📄 Put in the customer portal — Document: ' + title,
    subject: 'Show in the customer’s portal', html: '<p>Approve to show it on the portal page.</p>', attachments: [], createdAt: ago(0.1), updatedAt: ago(0.1), adminSince: ago(0.1), meta: { gateKey: 'd:' + refId, type: 'd', refId, urgency: 'soon' } };
}
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner SS', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', [{ id: 'P1', name: 'Demo Clinic Job', client: 'Demo Customer', address: '10 Demo Rd, Memphis TN', autoPO: 'D301', status: 'active', pm: 'Demo Owner SS', contract: 1, type: 'Commercial Reno', createdAt: ago(30), updatedAt: ago(30),
    subs: [{ id: 'PSJ', subId: 'SUBJ', name: 'Example Concrete LLC', trade: 'Concrete', status: 'Awarded' }, { id: 'PSO', subId: 'SUBO', name: 'Other Paint Co', trade: 'Paint', status: 'Awarded' }] }]);
  const doc = (id, name, cat) => ({ id, pid: 'P1', name, cat, data: pdf(name), type: 'application/pdf', uploaded: ago(0.2).slice(0, 10), portalShare: true, confirmed: true });
  cset('projectDocs', [doc('DOCJOSE', T_JOSE, 'Payroll'), doc('DOCWH', T_WH, 'Payroll'), doc('DOCCUST3', T_CUST, 'Change Orders')]);
  cset('gc_approval_queue', [item('aq_gate_jose', T_JOSE, 'DOCJOSE'), item('aq_gate_wh', T_WH, 'DOCWH'), item('aq_gate_cust', T_CUST, 'DOCCUST3')]);
  cset('subs', SUBS);
  ['estimates', 'invs', 'invoices', 'expenses', 'schedule', 'leads', 'vendors', 'punch', 'customers', 'cos', 'changeOrders'].forEach(k => cset(k, []));
}
/* the portal function: an approval is recorded here (the real server's rules are in test_SUBSIGN_fn.mjs) */
const APPROVALS = [];
H.onFn('portal', ({ body }) => {
  if (!body || body.action !== 'approval' || body.op !== 'approve') return { ok: true, items: [], list: [] };
  APPROVALS.push(body);
  const q = cget('gc_approval_queue') || [], it = q.find(x => x.id === body.id);
  if (!it) return { status: 404, body: { ok: false, error: 'gone' } };
  const sub = it.meta.refId !== 'DOCCUST3';
  if (sub && !body.subPick) return { status: 409, body: { ok: false, needSub: true, error: 'Pick the sub.', title: it.title, subs: SUBS.map(s => ({ id: s.id, name: s.name, contact: s.contact, trade: s.trade })), allowCustomer: true } };
  it.status = 'sent'; it.sentAt = new Date().toISOString(); it.approvals = [{ by: 'Demo Owner SS', step: 'admin' }]; cset('gc_approval_queue', q);
  return { ok: true, sent: true, item: it, subPortal: sub ? (SUBS.find(s => s.id === body.subPick) || {}).name : undefined };
});
const OPEN = [];
try {
  seed();
  const A = await computer('OwnerDesk', { build }); OPEN.push(A);
  const p = A.page();
  const cdp = await p.context().newCDPSession(p);
  const desk = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  const phone = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const shot = async f => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, f), Buffer.from(r.data, 'base64')); };   /* 2x: the device metrics above */
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.projectDocs || []).length >= 3 && typeof window._gcCustApprovals === 'function' && !!window.GCSubSign && !!window._gcSubSign, null, 90000);
  await sleep(3000); await desk();
  const K = 'ap2:aq_gate_jose', KW = 'ap2:aq_gate_wh', KC = 'ap2:aq_gate_cust';
  const card = k => A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); return e ? { btns: [...e.querySelectorAll('button')].map(b => b.textContent.trim()), text: e.innerText } : null; }, k);
  const showCard = async k => { for (let i = 0; i < 20; i++) { await A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); if (await A.ev(k => !!document.querySelector('.apx-row[data-k="' + k + '"]'), k)) return true; await A.ev(() => { const m = document.querySelector('[data-apx-more]'); if (m) m.click(); }); await sleep(1000); } return false; };
  const approveBtn = k => p.locator(`[data-apx-act$="|${k}|approve"]`).first();
  const yesBtn = k => p.locator(`[data-apx-conf="yes"][data-k="${k}"]`).first();
  const hasYes = k => A.ev(k => !!document.querySelector('[data-apx-conf="yes"][data-k="' + k + '"]'), k);
  const openConf = async k => { for (let i = 0; i < 6 && !(await hasYes(k)); i++) { await showCard(k); await approveBtn(k).click({ timeout: 5000 }).catch(() => {}); await sleep(800); } return hasYes(k); };   /* the list repaints after each approval */
  const toastText = () => A.ev(() => [...document.querySelectorAll('div,span')].filter(e => e.children.length === 0 && /portal to sign|Approved|Not approved yet/.test(e.textContent || '')).map(e => e.textContent.trim()).slice(-3));

  console.log('1. the card');
  ok(await showCard(K), 'the "FOR JOSE TO SIGN - Q&A Certified Payroll" card is on ✅ Approvals');
  await sleep(1200);
  const c1 = await card(K); console.log('   card', JSON.stringify(c1 && c1.btns));
  ok(c1 && c1.btns.includes('✅ Put in Example Concrete LLC’s portal'), 'its button reads "✅ Put in Example Concrete LLC’s portal"', c1 && c1.btns);
  ok(c1 && !c1.btns.some(b => /^✅ Approve — put in portal$/.test(b)), 'no "put in (customer) portal" button on it', c1 && c1.btns);
  await openConf(K);
  const c1b = await card(K);
  ok(c1b && /Example Concrete LLC’s portal to view, download and sign — never the customer’s/.test(c1b.text), 'its sentence: in Example Concrete LLC’s portal to view, download and sign — never the customer’s', c1b && c1b.text.slice(0, 400));
  if (SHOTS) {
    await p.locator(`.apx-row[data-k="${K}"]`).scrollIntoViewIfNeeded(); await shot('approvals_card_desktop.png');
  }

  console.log('2. tap it');
  await yesBtn(K).click();
  await waitFor(A, () => true, null, 100); await sleep(2500);
  const a1 = APPROVALS.find(b => b.id === 'aq_gate_jose');
  ok(a1 && a1.subPick === 'SUBJ', 'the approval carries Jose\'s sub (subPick SUBJ)', APPROVALS);
  const t1 = await toastText();
  ok(t1.some(x => /In Example Concrete LLC’s portal to sign — not the customer’s/.test(x)), 'the toast: "In Example Concrete LLC’s portal to sign — not the customer’s"', t1);

  console.log('3. a sub paper with no name (prevailing wage form) → pick the sub');
  ok(await showCard(KW), 'the prevailing wage card is listed');
  const c3 = await card(KW);
  ok(c3 && c3.btns.includes('✅ Put in a sub’s portal'), 'its button reads "✅ Put in a sub’s portal"', c3 && c3.btns);
  await openConf(KW); await yesBtn(KW).click();
  const pk = await waitFor(A, () => { const o = document.querySelector('.gcss-pick'); return o ? { subs: [...o.querySelectorAll('[data-ss-sub]')].map(b => b.getAttribute('data-ss-sub')), text: o.innerText } : null; }, null, 8000);
  ok(pk && pk.subs.includes('SUBJ') && pk.subs.includes('SUBO'), 'the CRM\'s own picker lists the job\'s subs', pk);
  ok(pk && /never the customer’s/.test(pk.text), 'it says the paper goes in that sub\'s portal, never the customer\'s', pk && pk.text);
  if (SHOTS) await shot('approvals_picker_desktop.png');
  ok(!APPROVALS.some(b => b.id === 'aq_gate_wh'), 'nothing sent before a sub is picked');
  await p.locator('.gcss-pick [data-ss-sub="SUBO"]').click(); await sleep(2500);
  const a3 = APPROVALS.find(b => b.id === 'aq_gate_wh');
  ok(a3 && a3.subPick === 'SUBO', 'the picked sub is sent (subPick SUBO)', APPROVALS);

  console.log('4. a customer paper — unchanged');
  ok(await showCard(KC), 'the change order card is listed');
  const c4 = await card(KC);
  ok(c4 && c4.btns.includes('✅ Approve — put in portal'), 'its button stays "✅ Approve — put in portal"', c4 && c4.btns);
  await openConf(KC);
  const c4b = await card(KC);
  ok(c4b && /customer’s portal/.test(c4b.text), 'its sentence still says the customer\'s portal', c4b && c4b.text.slice(0, 300));
  await yesBtn(KC).click(); await sleep(2500);
  const a4 = APPROVALS.find(b => b.id === 'aq_gate_cust');
  ok(a4 && !a4.subPick, 'approved with no sub (the customer portal, as before)', a4);

  console.log('5. the rules on screen');
  ok(!A.dialogs.length && !(A.prompts || []).length, 'no alert / confirm / prompt', A.dialogs);
  const errs = (A.errs || []).filter(e => /SUBSIGN|GCSubSign|_gcSubSign/.test(String(e)));
  ok(!errs.length, 'no page errors from this block', errs);
  if (SHOTS) {   /* the same card on a phone (the CRM's phone layout), 2x */
    seed(); APPROVALS.length = 0;
    const B = await computer('OwnerPhone', { build, mobile: true }); OPEN.push(B);
    const q = B.page(), cq = await q.context().newCDPSession(q);
    if (await signIn(B, OWNER, 30000)) {
      await waitFor(B, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.projectDocs || []).length >= 3 && typeof window._gcCustApprovals === 'function' && !!window._gcSubSign, null, 90000);
      await sleep(3000);
      await cq.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      let there = false;
      for (let i = 0; i < 20 && !there; i++) { await B.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); there = await B.ev(k => !!document.querySelector('.apx-row[data-k="' + k + '"]'), K); if (!there) await sleep(1000); }
      if (there) {
        await B.ev(() => { [...document.querySelectorAll('button')].filter(b => /^Later$/.test(b.textContent.trim())).forEach(b => b.click()); });
        await q.locator(`[data-apx-act$="|${K}|approve"]`).first().click(); await sleep(800);
        await B.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); if (e) e.scrollIntoView({ block: 'start' }); }, K); await sleep(500);
        const r = await cq.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, 'approvals_card_phone.png'), Buffer.from(r.data, 'base64'));
      }
      ok(there, 'phone: the card is on ✅ Approvals (screenshot)');
      ok(!B.dialogs.length, 'phone: no alert / confirm / prompt', B.dialogs);
    }
  }
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`SUBSIGN ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
