// test_OPENCOAPPR.mjs <build-dir> [shot-dir] — patch OPENCOAPPR (owner screenshot, ✅ Approvals, r230).
// Offline harness (GC_HARNESS = harness_N.mjs), made-up people / jobs / files only; nothing leaves the machine.
//   1  a pending change order read from a signed paper shows on ✅ Approvals as "CO pending approval: …" with ✏️ Open change order
//   2  ✏️ Open change order opens the review panel: the PDF inline (iframe), CO # / description / amount / job filled
//   3  edit the amount, ✅ Approve → the CO on the job is approved with the new amount; the card leaves
//   4  a change-order paper in the approval queue (no CO record yet) → the same panel, "Not on the job yet", the PDF; 💾 Save puts
//      it on the job as pending; ✅ Approve hands over to the card's own button (its confirm), nothing sent from the panel
//   5  nothing silent: no job / no PDF → the panel says so; no dialogs, no page errors; desktop 1440 + phone 390 shots
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '/tmp/claude-0/s/056645135592/scratchpad/shots';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.oca@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-ocaown', name: 'Demo Owner OCA', role: 'admin' };
const pdf = name => 'data:application/pdf;base64,' + Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF ${name}`).toString('base64');
const FILE = 'SIGNED BY Demo Customer - Change Order 001 - Extra outlets.pdf';
const DESC = 'Change order from ' + FILE;
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner OCA', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', [{ id: 'P1', name: 'Demo Library Job', client: 'Demo Customer', address: '10 Demo Rd, Memphis TN', autoPO: 'D201', status: 'active', pm: 'Demo Owner OCA', contract: 10000, type: 'Commercial Reno', createdAt: ago(30), updatedAt: ago(30) }]);
  cset('cos', [{ id: 'COX1', pid: 'P1', num: 'CO-001', desc: DESC, amt: 900, status: 'pending', date: ago(1).slice(0, 10), createdAt: ago(1), source: 'post-job-files', fileName: FILE,
    files: [{ name: FILE, data: pdf('co1'), type: 'application/pdf' }] }]);
  cset('changeOrders', []);
  cset('gc_approval_queue', [{ id: 'aq_co_paper', kind: 'change_order', status: 'waiting', step: 'admin', steps: ['admin'], pm: 'Demo Owner OCA', jobId: 'P1', jobName: 'Demo Library Job', to: 'customer@example.test', channel: 'portal',
    title: 'Change order 002 — Demo Library Job', subject: 'Change order 002', html: '<p>Change order 002</p>', meta: { coNum: 'CO-002', desc: 'Add two exit signs', amount: 1200 },
    attachments: [{ name: 'Change Order 002.pdf', data: pdf('co2'), type: 'application/pdf' }], createdAt: ago(0.1), updatedAt: ago(0.1), adminSince: ago(0.1) }]);
  ['invs', 'invoices', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'customers', 'estimates', 'projectDocs'].forEach(k => cset(k, []));
}
const OPEN = [];
try {
  seed();
  const A = await computer('OwnerDesk', { build }); OPEN.push(A);
  const p = A.page();
  const cdp = await p.context().newCDPSession(p);
  const desk = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  const phone = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  ok(await waitFor(A, () => !!window._gcOpenCoAppr && !!window._gcFileDl && (window._crm && window._crm.projects || []).length >= 1, null, 90000), 'opencoappr.js + filedl.js loaded');
  await sleep(3000); await desk();
  await A.ev(async () => { try { await window._gcOMLoadAll(); window._gcTD2 && window._gcTD2.state && window._gcTD2.state(); } catch (e) {} });   // the office to-do list reads the change orders once loaded (as on a real start)
  const coKey = () => A.ev(() => { const e = [...document.querySelectorAll('.apx-row')].find(r => /^td:om:/.test(r.getAttribute('data-k')) && /CO pending approval/i.test(r.textContent)); return e ? e.getAttribute('data-k') : ''; });
  const card = k => A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); return e ? { btns: [...e.querySelectorAll('.apx-bs button')].map(b => b.textContent.trim()), text: e.textContent.slice(0, 300) } : null; }, k);
  const showRow = async test => { for (let i = 0; i < 40; i++) { await A.ev(() => { try { window._gcTD2 && window._gcTD2.state && window._gcTD2.state(); window._gcApprovalSetFresh && window._gcApprovalSetFresh(); window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); const k = await test(); if (k) return k; await A.ev(() => { const m = document.querySelector('[data-apx-more]'); if (m) m.click(); }); await sleep(1500); } return ''; };
  const clickIn = (k, label) => A.ev(([k, label]) => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); const b = e && [...e.querySelectorAll('.apx-bs button')].find(b => b.textContent.trim() === label); if (!b) return false; b.click(); return true; }, [k, label]);
  const panel = () => A.ev(() => { const h = document.getElementById('gc-oca'); if (!h) return null; const v = n => { const i = h.querySelector('[data-oca-f="' + n + '"]'); return i ? i.value : null; };
    const m = h.querySelector('[data-oca-msg]'); return { status: (h.querySelector('[data-oca-status]') || {}).getAttribute ? h.querySelector('[data-oca-status]').getAttribute('data-oca-status') : '', frame: !!h.querySelector('iframe[data-oca-frame]'), frameSrc: (h.querySelector('iframe[data-oca-frame]') || {}).src || '',
      nofile: (h.querySelector('[data-oca-nofile]') || {}).textContent || '', msg: m && m.style.display !== 'none' ? m.textContent : '', num: v('num'), desc: v('desc'), amt: v('amt'), pid: v('pid'), btns: [...h.querySelectorAll('[data-oca]')].map(b => b.textContent.trim()) }; });

  console.log('1. the change-order card');
  const K = await showRow(coKey);
  ok(!!K && /^td:/.test(K), 'a "CO pending approval: Change order from SIGNED BY …" card is on ✅ Approvals', K);
  const c1 = K ? await card(K) : null; console.log('   card', JSON.stringify(c1 && c1.btns));
  ok(c1 && c1.btns.includes('✏️ Open change order'), 'the card has ✏️ Open change order', c1);
  ok(c1 && c1.btns.some(b => /Deny/.test(b)) && c1.btns.some(b => /Open job/.test(b)), 'and ✕ Deny + 🏗 Open job (as in the screenshot)', c1);

  console.log('2. ✏️ Open change order → the review panel');
  ok(await clickIn(K, '✏️ Open change order'), 'clicked ✏️ Open change order');
  await waitFor(A, () => !!document.querySelector('#gc-oca iframe[data-oca-frame]'), null, 8000);
  let P1 = await panel(); console.log('   panel', JSON.stringify(P1));
  ok(P1 && P1.status === 'pending', 'the panel opens with the CO record ("Waiting approval")', P1);
  ok(P1 && P1.frame && /^blob:/.test(P1.frameSrc), 'the attached PDF shows inline (via the shared file resolver)', P1);
  ok(P1 && P1.num === 'CO-001' && P1.desc === DESC && P1.amt === '900' && P1.pid === 'P1', 'CO # / description / amount / job are filled from the record', P1);
  ok(P1 && ['✅ Approve', '✕ Deny', '💾 Save'].every(b => P1.btns.includes(b)), 'Approve / Deny / Save in the panel', P1 && P1.btns);
  await sleep(600);
  await p.screenshot({ path: path.join(SHOTS, 'opencoappr.png') });
  await phone(); await sleep(800);
  await p.screenshot({ path: path.join(SHOTS, 'opencoappr_phone.png') });
  await desk(); await sleep(400);

  console.log('3. edit the amount, ✅ Approve');
  await p.fill('#gc-oca [data-oca-f="amt"]', '950');
  await p.click('#gc-oca [data-oca="approve"]');
  await sleep(800);
  const co1 = await A.ev(() => (window._crm.changeOrders || []).find(c => c.id === 'COX1'));
  ok(co1 && co1.status === 'approved' && co1.amt === 950 && !!co1.approvedBy, 'the CO on the job is approved at $950 (who + when kept)', co1);
  ok(!(await A.ev(() => !!document.getElementById('gc-oca'))), 'the panel closes');
  const toastT = await A.ev(() => [...document.querySelectorAll('[data-oca-toast]')].map(t => t.textContent).join(' | '));
  ok(/approved/.test(toastT), 'an in-page message says it was approved', toastT);
  const gone = await (async () => { for (let i = 0; i < 25; i++) { await A.ev(() => { try { window._gcApprovalSetFresh && window._gcApprovalSetFresh(); window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} }); if (!(await coKey())) return true; await sleep(1500); } return false; })();
  ok(gone, 'the "CO pending approval" card leaves Approvals');

  console.log('4. a change-order paper still in the approval queue');
  const KQ = 'ap2:aq_co_paper';
  ok(!!(await showRow(() => A.ev(k => document.querySelector('.apx-row[data-k="' + k + '"]') ? k : '', KQ))), 'the queue change-order card is on Approvals');
  const cq = await card(KQ); console.log('   card', JSON.stringify(cq && cq.btns));
  ok(cq && cq.btns.includes('✏️ Open change order'), 'it has ✏️ Open change order', cq);
  const fnBefore = A.fn.length;
  ok(await clickIn(KQ, '✏️ Open change order'), 'clicked it');
  await waitFor(A, () => !!document.querySelector('#gc-oca iframe[data-oca-frame]'), null, 8000);
  let P2 = await panel(); console.log('   panel', JSON.stringify(P2));
  ok(P2 && P2.status === 'paper' && P2.frame, 'the panel shows the paper ("Not on the job yet") and its PDF', P2);
  ok(P2 && P2.num === 'CO-002' && P2.desc === 'Add two exit signs' && P2.amt === '1200' && P2.pid === 'P1', 'the read fields are filled and editable', P2);
  await p.click('#gc-oca [data-oca="save"]'); await sleep(600);
  const co2 = await A.ev(() => (window._crm.changeOrders || []).find(c => c.queueId === 'aq_co_paper'));
  ok(co2 && co2.status === 'pending' && co2.amt === 1200 && co2.files.length === 1, '💾 Save puts it on the job as a pending change order with the PDF', co2);
  await p.click('#gc-oca [data-oca="close"]'); await sleep(300);
  await clickIn(KQ, '✏️ Open change order'); await sleep(800);
  P2 = await panel();
  ok(P2 && P2.status === 'pending', 'opening it again finds the saved change order', P2);
  await p.click('#gc-oca [data-oca="close"]'); await sleep(300);
  const sent = A.fn.slice(fnBefore).filter(f => /mail|send|sms|text/i.test(f.name));
  ok(sent.length === 0, 'nothing was sent from the panel', sent.map(f => f.name));

  console.log('5. nothing silent');
  await A.ev(() => window._gcOpenCoAppr.open({ desc: 'A paper with no job', amount: null }));
  await sleep(500);
  const P3 = await panel(); console.log('   panel', JSON.stringify(P3));
  ok(P3 && /No job is linked/.test(P3.msg) && /amount was not read/.test(P3.msg) && P3.amt === '', 'no job / no amount → said in the panel (amount stays blank)', P3);
  ok(P3 && /No PDF is attached/.test(P3.nofile), 'no PDF → said in the panel', P3);
  await p.click('#gc-oca [data-oca="approve"]'); await sleep(300);
  const P3b = await panel();
  ok(P3b && /Pick the job first/.test(P3b.msg), '✅ Approve without a job → "Pick the job first" (nothing saved)', P3b);
  await p.click('#gc-oca [data-oca="close"]');
  const ran = await A.ev(() => { const a = window._gcOpenCoAppr.act({ l: 'x', f: "window.__ocaRan = (window.__ocaRan||0)+1" }); a.f(); return window.__ocaRan; });
  ok(ran === 1, 'a to-do action written as code runs from an Approvals card (was: TypeError, swallowed)', ran);
  ok(A.dialogs.length === 0, 'no alert / confirm / prompt', A.dialogs);
  ok(A.errs.length === 0, 'no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const A of OPEN) try { await A.close(); } catch (e) {} }
console.log(`\nOPENCOAPPR: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
