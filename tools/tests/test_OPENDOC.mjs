// test_OPENDOC.mjs <build-dir> [shot-dir] — patch OPENDOC (owner screen recording, live r228, ✅ Approvals).
// Offline harness (GC_HARNESS = harness_N.mjs), made-up people / jobs / files only; nothing leaves the machine.
//   1  a "Put in the customer portal — Document: <file>.pdf" card: 📄 Open document · 📄 Details; no "✉️ The e-mail", no
//      "✏️ Edit before sending"; the file shows as a chip on the card
//   2  📄 Open document → THAT file in the viewer beside the card (iframe); the screen stays on Approvals; the template library is
//      not opened; no "estimate added to Pipeline" toast; ↩ Back closes it and the same card is flashed
//   3  a card whose file is gone → "File not found" (no screen change, no file picker); 🧾 Invoice PDF of a missing invoice → the same
//   4  _gcOpenJobTab('docs') clicks the job's "Docs (2)" tab, never a menu item "Forms & Docs"
//   5  estimate → Pipeline: a priced estimate written in the background makes NO job by itself — listed as waiting; ➕ Add to Pipeline
//      (a person's tap) makes it
//   6  the template library is in the staff palette (no navy); desktop 1440 + phone 390 shots; no dialogs, no page errors
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.opendoc@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-odown', name: 'Demo Owner OD', role: 'admin' };
const pdf = name => 'data:application/pdf;base64,' + Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF ${name}`).toString('base64');
const FILE = 'Certified Payroll WE 12-06 signed.pdf';
function item(id, extra){
  return Object.assign({ id, kind: 'portal_publish', status: 'waiting', step: 'admin', steps: ['admin'], pm: 'Demo Owner OD', jobId: 'P1', jobName: 'Demo School Job', to: '', channel: 'portal',
    subject: 'Show in the customer’s portal', html: '<p>Approve to show it on the portal page.</p>', attachments: [], createdAt: ago(0.1), updatedAt: ago(0.1), adminSince: ago(0.1) }, extra);
}
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner OD', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', [{ id: 'P1', name: 'Demo School Job', client: 'Demo District', address: '10 Demo Rd, Memphis TN', autoPO: 'D101', status: 'active', pm: 'Demo Owner OD', contract: 1, type: 'Commercial Reno', createdAt: ago(30), updatedAt: ago(30) }]);
  cset('projectDocs', [{ id: 'DOCPAY1', pid: 'P1', name: FILE, cat: 'Payroll', data: pdf('payroll'), type: 'application/pdf', uploaded: ago(1).slice(0, 10), portalShare: true, confirmed: true }]);
  cset('gc_approval_queue', [
    item('aq_gate_doc1', { title: '📄 Put in the customer portal — Document: ' + FILE, meta: { gateKey: 'd:DOCPAY1', type: 'd', refId: 'DOCPAY1', urgency: 'soon' } }),
    item('aq_gate_gone', { title: '📄 Put in the customer portal — Document: Old lien release.pdf', meta: { gateKey: 'd:DOCGONE', type: 'd', refId: 'DOCGONE', urgency: 'soon' } }),
    item('aq_inv_gone', { kind: 'invoice', channel: 'email', to: 'billing@example.test', title: 'Invoice e-mail', meta: { invoiceId: 'INVNOPE' } })]);
  cset('estimates', []);
  ['invs', 'invoices', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'customers', 'cos', 'changeOrders'].forEach(k => cset(k, []));
}
const OPEN = [];
try {
  seed();
  const A = await computer('OwnerDesk', { build, init: ['window.__GC_ESTPIPE_SINCE__ = ' + JSON.stringify(ago(1)) + '; window.__GC_ESTPIPE_DELAY__ = 1500;'] }); OPEN.push(A);
  const p = A.page();
  const cdp = await p.context().newCDPSession(p);
  const desk = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._gcEstPipe && typeof window._gcCustApprovals === 'function', null, 90000);
  await sleep(4000); await desk();
  const K = 'ap2:aq_gate_doc1', KG = 'ap2:aq_gate_gone';
  const card = k => A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); return e ? { btns: [...e.querySelectorAll('.apx-bs button')].map(b => b.textContent.trim()), chips: [...e.querySelectorAll('.apxd-chip')].map(b => b.textContent.trim()) } : null; }, k);
  const showCard = async k => { for (let i = 0; i < 20; i++) { await A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); if (await A.ev(k => !!document.querySelector('.apx-row[data-k="' + k + '"]'), k)) return true; await A.ev(() => { const m = document.querySelector('[data-apx-more]'); if (m) m.click(); }); await sleep(1000); } return false; };

  console.log('1. the portal card');
  ok(await showCard(K), 'the "Put in the customer portal — Document" card is on ✅ Approvals');
  await sleep(1500);
  let c1 = await card(K); console.log('   card', JSON.stringify(c1));
  ok(c1 && c1.btns.includes('📄 Open document') && c1.btns.includes('📄 Details'), 'buttons: 📄 Open document · 📄 Details', c1);
  ok(c1 && !c1.btns.some(b => /The e-mail|Edit before sending|Attachments/.test(b)), 'no "✉️ The e-mail" / "✏️ Edit before sending" on a portal card (nothing is sent)', c1);
  ok(c1 && c1.chips.some(x => x.indexOf('Certified Payroll') >= 0), 'the card shows its own file as a chip', c1);

  console.log('2. 📄 Open document');
  await A.ev(() => { window.__odView0 = localStorage.getItem('grayco_view'); });
  await p.locator(`[data-apx-act$="|${K}|edit"]`).first().click();
  const vw = await waitFor(A, () => { const v = document.getElementById('apxd-view'); const f = v && v.querySelector('iframe.apxd-frame'); return f ? { src: f.getAttribute('src').slice(0, 5), shown: v.querySelector('.apxd-body').getAttribute('data-apxd-shown'), back: !!v.querySelector('[data-od-back]'), acts: [...v.querySelectorAll('[data-apxd-act]')].map(b => b.textContent.trim()) } : null; }, null, 15000);
  console.log('   viewer', JSON.stringify(vw));
  ok(vw && vw.src === 'blob:' && vw.shown === 'Certified Payroll WE 12-06 signed.pdf', 'opens THAT file in the viewer beside the card', vw);
  ok(vw && vw.back && vw.acts.some(a => /Approve/.test(a)), 'the viewer has ↩ Back and the card\'s Approve', vw);
  await sleep(2500);
  const st = await A.ev(() => ({ view: localStorage.getItem('grayco_view'), was: window.__odView0, lib: !!document.querySelector('.gc-dl-card') && [...document.querySelectorAll('.gc-dl-card')].some(e => e.getClientRects().length), toast: /added to Pipeline/.test(document.body.innerText), card: !!document.querySelector('.apx-row[data-k="ap2:aq_gate_doc1"]') }));
  ok(st.view === st.was && st.card && !st.lib, 'the screen stays on Approvals (no job page, no template library)', st);
  ok(!st.toast, 'no "estimate added to Pipeline" toast', st);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_open_document.png') });
  await p.locator('#apxd-view [data-od-back]').click(); await sleep(400);
  const bk = await A.ev(() => ({ viewer: !!document.getElementById('apxd-view'), flash: !!document.querySelector('.apx-row.apx-flash[data-k="ap2:aq_gate_doc1"]') }));
  ok(!bk.viewer && bk.flash, '↩ Back closes the viewer and flashes the same card', bk);

  console.log('3. a missing file');
  ok(await showCard(KG), 'the card with a gone file is listed');
  let fc = false; p.once('filechooser', () => { fc = true; });
  await p.locator(`[data-apx-act$="|${KG}|edit"]`).first().click();
  const miss = await waitFor(A, () => { const e = document.querySelector('#apxd-view [data-od-missing]'); return e ? e.textContent.trim() : null; }, null, 10000);
  await sleep(600);
  ok(miss === 'File not found' && !fc, '"File not found" in the viewer (no file picker)', { miss, fc });
  ok(await A.ev(w => localStorage.getItem('grayco_view') === w, st.was), '… and no screen change');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_file_not_found.png') });
  await p.keyboard.press('Escape'); await sleep(300);
  const KI = 'ap2:aq_inv_gone';
  if (await showCard(KI)) {
    const ib = await card(KI); console.log('   invoice card', JSON.stringify(ib));
    await p.locator(`[data-apx-act$="|${KI}|doc"]`).first().click();
    const m2 = await waitFor(A, () => { const e = document.querySelector('#apxd-view [data-od-missing]'); return e ? e.textContent.trim() : null; }, null, 8000);
    ok(m2 === 'File not found' && !A.dialogs.length, '🧾 Invoice PDF of an invoice not on this computer → "File not found" (no alert)', { m2, d: A.dialogs });
    await p.keyboard.press('Escape'); await sleep(300);
  } else ok(false, 'the invoice card is listed');

  console.log('4. the job-tab helper');
  const tab = await A.ev(() => new Promise(res => {
    const w = document.createElement('div'); w.id = 'odtab';
    w.innerHTML = '<nav><button id="od-menu">📄 Forms &amp; Docs</button></nav><div><button id="od-other">Upload docs here</button><button id="od-tab">Docs (2)</button></div>';
    document.body.appendChild(w); const hit = []; w.addEventListener('click', e => hit.push(e.target.id), true);
    window._gcOpenJobTab('P1', 'docs'); setTimeout(() => { w.remove(); res(hit); }, 900);
  }));
  ok(tab.length === 1 && tab[0] === 'od-tab', '_gcOpenJobTab(docs) clicks the job\'s "Docs (2)" tab only — never "Forms & Docs"', tab);

  console.log('5. estimate → Pipeline needs a person');
  const before = await A.ev(() => (window._crm.projects || []).length);
  await A.ev(() => {
    const e = { id: 'EST_od1', status: 'Draft', name: 'Demo Porch Rebuild', client: 'Demo Porch Client', address: '55 Demo Way, Memphis TN', estimator: 'Demo Owner OD',
      lines: [{ id: 'l1', desc: 'Demo framing', qty: 1, cost: 7000, charge: 9100 }], totalCost: 7000, totalCharge: 9100, savedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (window._gcSetEstimates) window._gcSetEstimates(prev => (Array.isArray(prev) ? prev : []).concat([e]));
    window._crm.estimates = (window._crm.estimates || []).concat([e]);
    window._gcApplySync && window._gcApplySync('estimates', window._crm.estimates);
  });
  await sleep(9000);
  const s5 = await A.ev(() => ({ n: (window._crm.projects || []).length, porch: (window._crm.projects || []).filter(p => p && p.name === 'Demo Porch Rebuild').length, wait: window._gcEstPipe.waiting().map(w => w.name), toast: /added to Pipeline/.test(document.body.innerText) }));
  console.log('   ', JSON.stringify(s5));
  ok(s5.porch === 0 && s5.n === before && !s5.toast, 'a priced estimate written in the background makes NO Pipeline job by itself (no toast)', s5);
  ok(s5.wait.includes('Demo Porch Rebuild'), '… it is listed as waiting for ➕ Add to Pipeline', s5);
  await A.ev(() => window._gcEstPipe.panel());
  const pw = await waitFor(A, () => { const b = document.querySelector('#gc-ep-panel [data-ep="add"]'); return b ? b.textContent.trim() : null; }, null, 5000);
  ok(pw === '➕ Add to Pipeline', 'the 🧾 panel lists it with ➕ Add to Pipeline', pw);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_pipeline_waiting.png') });
  if (pw) await p.locator('#gc-ep-panel [data-ep="add"]').first().click();
  const made = await waitFor(A, () => (window._crm.projects || []).filter(p => p && p.name === 'Demo Porch Rebuild').map(p => ({ status: p.status, via: ((p.estPipe || {}).made || {}).via }))[0] || null, null, 20000);
  ok(made && made.status === 'estimating', 'the tap makes it (one Pipeline job, Estimating)', made);
  await A.ev(() => { const e = document.getElementById('gc-ep-panel'); if (e) e.remove(); });

  console.log('6. the template library — no navy');
  await A.ev(() => { try { window._setView('forms'); } catch (e) {} });
  let lib = await waitFor(A, () => [...document.querySelectorAll('.gc-dl-card')].some(e => e.getClientRects().length), null, 15000);
  if (!lib) { await A.ev(() => { try { window.gcDocLib.open(''); } catch (e) {} }); lib = await waitFor(A, () => [...document.querySelectorAll('.gc-dl-card')].some(e => e.getClientRects().length), null, 10000); }
  ok(!!lib, 'the template library is shown');
  const col = await A.ev(() => {
    const navy = c => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c || ''); if (!m) return false; const [r, g, b] = [+m[1], +m[2], +m[3]]; return b > r + 15 && b > g && (r + g + b) / 3 < 110; };
    const cards = [...document.querySelectorAll('.gc-dl-card')].filter(e => e.getClientRects().length).slice(0, 8);
    const btns = cards.flatMap(c => [...c.querySelectorAll('button')]);
    const box = document.getElementById('gc-doclib-box');
    return { cards: cards.length, navyCards: cards.filter(c => navy(getComputedStyle(c).backgroundColor)).length, navyBtns: btns.filter(b => navy(getComputedStyle(b).backgroundColor)).length, btns: btns.length,
      box: box ? getComputedStyle(box).backgroundColor : '', title: cards[0] ? getComputedStyle(cards[0].querySelector('.gc-dl-title')).color : '' };
  });
  console.log('   colours', JSON.stringify(col));
  ok(col.cards > 0 && col.navyCards === 0 && col.navyBtns === 0 && col.btns > 0, 'template rows and their buttons are not navy', col);
  ok(/rgb\(17, 24, 39\)/.test(col.title) && !/rgb\(1[0-9], 2[0-9], 4[0-9]\)|rgba\(0, 0, 0, 0\)/.test(col.box), 'dark text on a light panel', col);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_template_library.png') });

  if (SHOTS) {   /* phone 390 (deviceScaleFactor 2): the card, the viewer, the library */
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(800);
    await p.screenshot({ path: path.join(SHOTS, 'phone_template_library.png') });
    await showCard(K); await sleep(1200);
    await A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); if (e) e.scrollIntoView({ block: 'start' }); }, K); await sleep(300);
    await p.screenshot({ path: path.join(SHOTS, 'phone_portal_card.png') });
    await p.locator(`[data-apx-act$="|${K}|edit"]`).first().click();
    await waitFor(A, () => !!document.querySelector('#apxd-view iframe.apxd-frame'), null, 10000); await sleep(800);
    await p.screenshot({ path: path.join(SHOTS, 'phone_open_document.png') });
    await p.keyboard.press('Escape');
  }
  ok(!A.dialogs.length, 'no browser dialogs', A.dialogs);
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw', e && e.stack || e); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`OPENDOC ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
