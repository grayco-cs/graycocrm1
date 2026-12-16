// test_PROJCLEAN.mjs <build-dir> — patch PROJCLEAN (owner 12/9, the desktop Projects list). Offline harness (GC_HARNESS =
// harness_N.mjs), made-up people, jobs, estimates and papers only.
//   1  Contract cell: no "📄 from <file>" line; the paper is in the amount's title; ⚙ stays for the Owner
//   2  Status column: no grey "Estimating" pill next to ESTIMATING, no 🤝 and no ↩ chips; "📤 Bid sent" stays;
//      🤝 Negotiating is set on the job page (Bid stage tile, one tap, no dialog)
//   3  Contract only on real work with a signed contract: pipeline / on hold / lost / active-from-estimate-only → "Est. $X",
//      preliminary — not counted; _gcCountsAsContract / _gcAcctContract / _gcAcctTotal follow; the totals (P&L, PM reports)
//      leave them out; the server rule (netlify/functions/_lib/contract-rule.js) answers the same for every job
//   4  the blue Est. $X opens the job's estimate (Estimates tab); no estimate → plain text "No estimate linked"; an Estimator
//      (MYSCOPE) gets plain text for a bid that is not theirs
//   5  the black Contract amount opens the signed paper in the document viewer; typed with no paper → the job page,
//      title "No contract file attached"
//   6  phone width: the same cell, no page-wide sideways scroll; no page errors, no blocking dialogs
// Screenshots (deviceScaleFactor 2): PROJCLEAN_SHOT=<file.png> saves the desktop Projects list.
// Usage: node tools/tests/test_PROJCLEAN.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.projclean@grayco-cs.com', EST = 'est.projclean@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-pcown', name: 'Demo Owner PC', role: 'admin' };
ACCOUNTS[EST] = { id: 'u-pcest', name: 'Demo Estimator PC', role: 'staff' };
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64');

const PROJECTS = [
  /* pipeline jobs with a contract amount on file (the owner's screenshot): estimates, not contracts */
  { id: 'PC1', name: 'Demo Clinic Remodel', client: 'Demo Builders LLC', address: '100 Demo Blvd, Memphis TN', autoPO: 'C101', status: 'estimating', contract: 1075000, estValue: 1075000, estimateIds: ['EPC1a', 'EPC1b'], estPipe: { made: { at: ago(3), by: 'Demo Owner PC', via: 'backfill', estId: 'EPC1a', estName: 'Demo Clinic Remodel', total: 1075000 }, ids: ['EPC1a', 'EPC1b'] }, estimator: 'Demo Owner PC', type: 'Commercial Reno', createdAt: ago(30), updatedAt: ago(3) },
  { id: 'PC2', name: 'Demo School Addition', client: 'Demo Prime GC', address: '700 Demo Pkwy, Memphis TN', autoPO: 'C102', status: 'bidding', contract: 2500000, type: 'Commercial Reno', createdAt: ago(40), updatedAt: ago(5) },
  /* active with a signed paper: a contract */
  { id: 'PC3', name: 'Demo Office Buildout', client: 'Demo Office Co', address: '300 Demo Rd, Memphis TN', autoPO: 'C103', status: 'active', contract: 310000, pm: 'Demo Owner PC', contractFrom: { kind: 'doc', file: 'GrayCo_Signed_CDI_Contract_Demo (1).pdf', docId: 'DPC3', amount: 310000, at: ago(6), by: 'Demo Owner PC', signedAt: ago(7), via: 'contractamt' }, contractLog: [{ how: 'signed', at: ago(6), by: 'Demo Owner PC', amount: 310000, src: { file: 'GrayCo_Signed_CDI_Contract_Demo (1).pdf' }, was: { contract: 0, status: 'estimating' } }], type: 'Commercial Reno', createdAt: ago(60), updatedAt: ago(6) },
  /* active, but the amount only came from the estimate when it was moved to active: not signed */
  { id: 'PC4', name: 'Demo Warehouse Reroof', client: 'Demo Storage Inc', address: '400 Demo Ln, Memphis TN', autoPO: 'C104', status: 'active', contract: 6250000, contractFrom: { kind: 'activated', file: 'estimate #12', estId: 'EPC4', amount: 6250000, at: ago(2), by: 'Demo Owner PC', via: 'contractamt' }, type: 'Roofing', createdAt: ago(50), updatedAt: ago(2) },
  /* active, typed by a person, no paper */
  { id: 'PC5', name: 'Demo Kitchen Typed', client: 'Demo Homeowner', address: '500 Demo Way, Memphis TN', autoPO: 'C105', status: 'active', contract: 48000, contractTypedAt: ago(10), pm: 'Demo Owner PC', type: 'Residential Reno', createdAt: ago(70), updatedAt: ago(10) },
  /* on hold and lost: never a contract */
  { id: 'PC6', name: 'Demo Deck On Hold', client: 'Demo Hold Client', address: '600 Demo Ct, Memphis TN', autoPO: 'C106', status: 'on_hold', contract: 80000, contractTypedAt: ago(20), type: 'Residential Reno', createdAt: ago(80), updatedAt: ago(20) },
  { id: 'PC7', name: 'Demo Lost Bid', client: 'Demo Lost Client', address: '800 Demo Dr, Memphis TN', autoPO: 'C107', status: 'lost', contract: 20000, type: 'Residential Reno', createdAt: ago(90), updatedAt: ago(30) },
  /* an old active job (before the contract reader), typed contract, no source: a contract */
  /* estimating with a draft estimate only (the duplicate "Estimating" pill on 12/9) */
  { id: 'PC9', name: 'Demo Church Addition', client: 'Demo Church', address: '150 Demo Pl, Memphis TN', autoPO: 'C109', status: 'estimating', contract: 0, estValue: 412000, estimateIds: ['EPC9'], estPipe: { made: { at: ago(1), by: 'Demo Owner PC', via: 'auto', estId: 'EPC9', estName: 'Demo Church Addition', total: 412000 }, ids: ['EPC9'] }, estimator: 'Demo Owner PC', type: 'Commercial Reno', createdAt: ago(1), updatedAt: ago(1) },
  { id: 'PC8', name: 'Demo Old Active', client: 'Demo Old Client', address: '900 Demo St, Memphis TN', autoPO: 'C108', status: 'active', contract: 125000, pm: 'Demo Owner PC', type: 'Residential Reno', createdAt: '2026-06-01T12:00:00Z', updatedAt: '2026-06-01T12:00:00Z' }
];
function seed(){
  resetCloud();
  cset('users', [
    { id: 'u-pcown', name: 'Demo Owner PC', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pcest', name: 'Demo Estimator PC', email: EST, role: 'Estimator', active: true }]);
  cset('projects', PROJECTS);
  cset('estimates', [
    { id: 'EPC1a', pid: 'PC1', status: 'Draft', name: 'Demo Clinic Remodel', estimator: 'Demo Owner PC', lines: [{ id: 'a', desc: 'Demo framing', qty: 1, cost: 800000, charge: 1075000 }], totalCost: 800000, totalCharge: 1075000, savedAt: ago(3), updatedAt: ago(3) },
    { id: 'EPC1b', pid: 'PC1', status: 'Sent', sentDate: ago(4).slice(0, 10), name: 'Demo Clinic Remodel v1', estimator: 'Demo Owner PC', lines: [{ id: 'b', desc: 'Demo framing', qty: 1, cost: 700000, charge: 990000 }], totalCost: 700000, totalCharge: 990000, savedAt: ago(4), updatedAt: ago(4) },
    { id: 'EPC9', pid: 'PC9', _isDraft: true, status: 'Draft', name: 'Demo Church Addition', estimator: 'Demo Owner PC', lines: [{ id: 'd', desc: 'Demo addition', qty: 1, cost: 300000, charge: 412000 }], totalCost: 300000, totalCharge: 412000, savedAt: ago(1), updatedAt: ago(1) },
    { id: 'EPC4', pid: 'PC4', status: 'Approved', name: 'Demo Warehouse Reroof', estimator: 'Demo Estimator PC', lines: [{ id: 'c', desc: 'Demo roof', qty: 1, cost: 5000000, charge: 6250000 }], totalCost: 5000000, totalCharge: 6250000, savedAt: ago(9), updatedAt: ago(9) }]);
  cset('projectDocs', [{ id: 'DPC3', pid: 'PC3', name: 'GrayCo_Signed_CDI_Contract_Demo (1).pdf', cat: 'Contracts', type: 'application/pdf', data: PDF, signedAt: ago(7), uploadedAt: ago(6) }]);
  ['invs', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'customers', 'cos', 'changeOrders'].forEach(k => cset(k, []));
}
async function boot(name, email, mobile){
  const A = await computer(name, { build, mobile, init: ['window.__GC_CAMT_BF_DELAY__ = 1e9; window.__GC_ESTPIPE_DELAY__ = 1e9;'] });
  await signIn(A, email, 30000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && !!(window._gcCAmt && window._gcCAmt.projclean) && !!window._gcEstPipe, null, 120000);
  await waitFor(A, () => (window._crm.projects || []).length >= 9, null, 30000);
  return A;
}
async function projectsList(A){
  await A.ev(() => { const bt = [...document.querySelectorAll('main button, #root button')].find(x => /← All Projects/.test(x.textContent || '')); if (bt) bt.click(); });
  await sleep(500);
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 3, null, 30000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(1200);
}
const cellOf = (A, id) => A.ev(id => { const c = document.querySelector('[data-gc-ca="' + id + '"]'); if (!c) return null; const v = c.querySelector('[data-gc-ca-v]'); const tr = c.closest('tr');
  return { text: c.innerText.replace(/\s+/g, ' ').trim(), v: v ? v.getAttribute('data-gc-ca-v') : null, tag: v ? v.tagName : '', title: v ? v.getAttribute('title') || '' : '', open: v ? v.getAttribute('data-gc-ca-open') : null,
    estlink: v ? v.getAttribute('data-gc-ca-estlink') : null, from: !!c.querySelector('[data-gc-ca-from]'), gear: !!c.querySelector('[data-gc-ca-ov]'), row: tr ? tr.innerText.replace(/\s+/g, ' ').slice(0, 400) : '' }; }, id);
const statusOf = (A, id) => A.ev(id => { const c = document.querySelector('[data-gc-ca="' + id + '"]'); const tr = c && c.closest('tr'); if (!tr) return null; const ep = tr.querySelector('[data-gc-ep]');
  return { sel: (tr.querySelector('select') || {}).value || '', pill: ep ? ep.innerText.replace(/\s+/g, ' ').trim() : '', est: !!tr.querySelector('[data-gc-ep-est]'), neg: !!tr.querySelector('[data-gc-ep-neg],[data-gc-ep-negbtn]'), undo: !!tr.querySelector('[data-gc-ep-undo]'), hands: /🤝/.test(tr.innerText) }; }, id);

const OPEN = [];
try {
  seed();
  console.log('1-5. the Owner on a desktop');
  const A = await boot('OwnerDesk', OWNER); OPEN.push(A);
  ok(await A.isAdmin(), 'the Owner signs in (admin)');
  await projectsList(A);
  if (process.env.PROJCLEAN_SHOT) {
    const cdp = await A.page().context().newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await sleep(800);
    await A.ev(() => { const c = document.querySelector('[data-gc-ca="PC1"]'); const t = c && c.closest('table'); if (t) t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
    await sleep(500);
    await A.page().screenshot({ path: process.env.PROJCLEAN_SHOT });
    console.log('  📷 ' + process.env.PROJCLEAN_SHOT);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    await sleep(500);
  }

  /* 1 */
  await waitFor(A, () => { const v = document.querySelector('[data-gc-ca="PC3"] [data-gc-ca-v]'); return v && /Signed_CDI/.test(v.getAttribute('title') || ''); }, null, 20000);
  const c3 = await cellOf(A, 'PC3');
  ok(c3 && /\$310,000\.00/.test(c3.text) && !/from/i.test(c3.text) && !c3.from, '1 PC3: $310,000.00 with no "📄 from <file>" line', c3);
  ok(c3 && /GrayCo_Signed_CDI_Contract_Demo/.test(c3.title), '1 the paper is in the amount\'s hover title', c3 && c3.title);
  ok(c3 && c3.gear, '1 ⚙ stays for the Owner', c3);
  ok(await A.ev(() => ![...document.querySelectorAll('[data-gc-ca]')].some(c => /📄 from|from GrayCo|from CDI/.test(c.innerText))), '1 no cell on the list says what its amount is from');
  const tile = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PC3'); const t = window._gcJobMoneyTiles(p, { contract: 310000, spent: 0, cos: 0, profit: 310000, margin: '100' }, v => '$' + v, {}, true); const c = t.find(x => /^Contract/.test(x.l)); return c ? String(c.h || '') : ''; });
  ok(/GrayCo_Signed_CDI_Contract_Demo/.test(tile), '1 the job page\'s Contract tile still names the paper', tile);

  /* 2 */
  const s9 = await statusOf(A, 'PC9');
  ok(s9 && s9.sel === 'estimating' && !s9.est && !/Estimating/i.test(s9.pill) && !s9.hands, '2 PC9 (draft estimate): ESTIMATING once — no grey "Estimating" pill, no 🤝', s9);
  const s1 = await statusOf(A, 'PC1');
  ok(s1 && !s1.neg && !s1.undo && !s1.hands, '2 PC1: no 🤝 and no ↩ chips on the row', s1);
  ok(await A.ev(() => !document.querySelector('[data-gc-ep-negbtn],[data-gc-ep-neg],[data-gc-ep-undo]')), '2 no 🤝 / ↩ chip anywhere on the list');
  await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PC2'); p.proposalSentAt = new Date().toISOString(); window._crm.projects = window._crm.projects.slice(); if (window._gcApplySync) window._gcApplySync('projects', window._crm.projects); });
  const sent = await waitFor(A, () => { const c = document.querySelector('[data-gc-ca="PC2"]'); const tr = c && c.closest('tr'); return tr && tr.querySelector('[data-gc-ep-sent]') ? 1 : 0; }, null, 10000);
  ok(!!sent, '2 "📤 Bid sent" still shows (the dropdown does not say it)');
  const t1 = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PC1'); const t = window._gcJobMoneyTiles(p, { contract: 0, spent: 0, cos: 0, profit: 0, margin: '0' }, v => '$' + v, {}, true); return t.filter(x => x.l === 'Bid stage').length; });
  ok(t1 === 1, '2 the job page has one "Bid stage" tile for a Pipeline job', t1);
  const t3 = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PC3'); return window._gcJobMoneyTiles(p, { contract: 310000, spent: 0, cos: 0, profit: 0, margin: '0' }, v => '$' + v, {}, true).filter(x => x.l === 'Bid stage').length; });
  ok(t3 === 0, '2 no Bid stage tile on an active job', t3);
  await A.ev(() => { window._gcOpenProject = { id: 'PC1' }; window._navToJob('PC1'); });
  const stg = await waitFor(A, () => document.querySelector('[data-gc-ep-stage]') ? 1 : 0, null, 20000);
  ok(!!stg, '2 the job page shows the Bid stage button');
  const dlg0 = A.dialogs.length;
  await A.page().click('[data-gc-ep-stage]').catch(() => {});
  await waitFor(A, () => (window._crm.projects.find(p => p.id === 'PC1') || {}).bidStage === 'negotiating', null, 10000);
  ok((await A.ev(() => window._crm.projects.find(p => p.id === 'PC1').bidStage)) === 'negotiating', '2 one tap on the job page → Negotiating');
  await waitFor(A, () => (document.querySelector('[data-gc-ep-stage]') || {}).getAttribute && document.querySelector('[data-gc-ep-stage]').getAttribute('data-gc-ep-stage') === 'negotiating', null, 10000);
  await A.page().click('[data-gc-ep-stage]').catch(() => {});
  await waitFor(A, () => (window._crm.projects.find(p => p.id === 'PC1') || {}).bidStage === '', null, 10000);
  ok((await A.ev(() => window._crm.projects.find(p => p.id === 'PC1').bidStage)) === '', '2 tap again → cleared');
  ok(A.dialogs.length === dlg0, '2 no pop-up', A.dialogs.slice(dlg0));

  /* 3 */
  const rule = await A.ev(() => { const r = {}; (window._crm.projects || []).forEach(p => { if (/^PC\d$/.test(p.id)) r[p.id] = { counts: window._gcCountsAsContract(p), acct: window._gcAcctContract(p), total: window._gcAcctTotal(p) }; }); return r; });
  const want = { PC1: false, PC2: false, PC3: true, PC4: false, PC5: true, PC6: false, PC7: false, PC8: true, PC9: false };
  ok(Object.keys(want).every(k => rule[k] && rule[k].counts === want[k]), '3 _gcCountsAsContract: only active jobs with a signed / typed contract', rule);
  ok(Object.keys(want).every(k => rule[k] && (want[k] ? rule[k].acct > 0 : rule[k].acct === 0 && rule[k].total === 0)), '3 _gcAcctContract / _gcAcctTotal: 0 for the estimates', rule);
  const req = createRequire(import.meta.url);
  const R = req(path.join(build, 'netlify/functions/_lib/contract-rule.js'));
  const srv = {}; PROJECTS.forEach(p => { srv[p.id] = R.countsAsContract(p); });
  ok(Object.keys(want).every(k => srv[k] === want[k]), '3 the server rule (contract-rule.js) answers the same', srv);
  await A.ev(() => { window._setView('projects'); });
  await projectsList(A);
  for (const [id, amt] of [['PC1', '[0-9,]+\\.00'], ['PC2', '2,500,000.00'], ['PC4', '6,250,000.00'], ['PC6', '80,000.00'], ['PC7', '20,000.00']]) {
    const c = await cellOf(A, id);
    if (!c) { ok(id === 'PC7', '3 ' + id + ' not on the list (lost jobs may be filtered)', c); continue; }
    ok(c.v === '0' && new RegExp('Est\\. \\$' + (/\[/.test(amt) ? amt : amt.replace(/[.,]/g, m => '\\' + m))).test(c.text) && /preliminary — not counted/.test(c.text), '3 ' + id + ': "Est. $' + amt + '" preliminary — not counted', c);
  }
  for (const id of ['PC3', 'PC5', 'PC8']) { const c = await cellOf(A, id); ok(c && c.v === '1' && !/Est\./.test(c.text), '3 ' + id + ': a black Contract amount', c); }
  const pnl = await A.ev(async () => { try { const d = window._gcCompanyPnL ? await window._gcCompanyPnL() : null; if (!d) return null; const r = {}; d.jobs.forEach(j => { if (/^PC\d$/.test(j.pid)) r[j.pid] = j.revenue || 0; }); return r; } catch (e) { return { err: String(e) }; } });
  ok(!pnl || (!(pnl.PC1 > 0) && !(pnl.PC2 > 0) && !(pnl.PC4 > 0) && !(pnl.PC6 > 0)), '3 the P&L counts no revenue for the estimates', pnl);
  const kept = await A.ev(() => ['PC2', 'PC4', 'PC6', 'PC3', 'PC5'].map(id => +(window._crm.projects.find(p => p.id === id) || {}).contract));
  ok(kept.join() === '2500000,6250000,80000,310000,48000', '3 nothing stored changed by the display (the amounts on file stay)', kept);

  /* 4 */
  const e1 = await cellOf(A, 'PC1'), from1 = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PC1'); return (p.estimateFrom && p.estimateFrom.estId) || ''; });
  ok(e1 && e1.tag === 'BUTTON' && e1.estlink === (from1 || 'EPC1b'), '4 PC1: the blue Est. links the estimate it came from (else the sent one beats a newer draft)', { e1, from1 });
  const pick = await A.ev(() => { const p = Object.assign({}, window._crm.projects.find(x => x.id === 'PC1')); delete p.estimateFrom; delete p.contractFrom; return (window._gcCAmt.projclean.estFor(p) || {}).id; });
  ok(pick === 'EPC1b', '4 no estimate named on the job: of its estimates, the sent one (not the newer draft)', pick);
  const e4 = await cellOf(A, 'PC4');
  ok(e4 && e4.tag === 'BUTTON' && e4.estlink === 'EPC4', '4 PC4: Est. links its estimate (contractFrom.estId)', e4);
  const e2 = await cellOf(A, 'PC2');
  ok(e2 && e2.tag === 'SPAN' && /No estimate linked/.test(e2.title), '4 PC2: no estimate → plain text, title "No estimate linked"', e2);
  const dlg1 = A.dialogs.length;
  await A.page().click('[data-gc-ca="PC1"] [data-gc-ca-estlink]').catch(e => console.log('click', e.message));
  const opened = await waitFor(A, () => { try { const st = window._gcEST3 && window._gcEST3.status(); if (st && st.session && st.session.id) return st.session.id; const e = window._gcReadOpenEstimate && window._gcReadOpenEstimate(); return e && e.id ? e.id : null; } catch (x) { return null; } }, null, 15000);
  ok(opened && opened === e1.estlink, '4 a tap opens that estimate in the Estimates tab', { opened, want: e1 && e1.estlink });
  ok(A.dialogs.length === dlg1 && !(await A.ev(() => !!document.getElementById('_gcEstDetailOv'))), '4 no pop-up for it');

  /* 5 */
  await projectsList(A);
  const c5 = await cellOf(A, 'PC5');
  ok(c5 && c5.open === 'job' && /No contract file attached/.test(c5.title), '5 PC5 (typed, no paper): title "No contract file attached"', c5);
  const c3b = await cellOf(A, 'PC3');
  ok(c3b && c3b.tag === 'BUTTON' && c3b.open === 'doc', '5 PC3: the contract amount opens the signed paper', c3b);
  await A.page().click('[data-gc-ca="PC3"] [data-gc-ca-v]').catch(e => console.log('click', e.message));
  const viewer = await waitFor(A, () => { const v = document.getElementById('gc-viewer'); return v ? v.innerText.slice(0, 120) : null; }, null, 10000);
  ok(viewer && /GrayCo_Signed_CDI_Contract_Demo/.test(viewer), '5 the CRM\'s document viewer opens the signed contract', viewer);
  await A.ev(() => { const b = document.querySelector('#gc-viewer [data-gv="back"]'); if (b) b.click(); });
  await A.page().click('[data-gc-ca="PC5"] [data-gc-ca-v]').catch(e => console.log('click', e.message));
  const toJob = await waitFor(A, () => window._gcOpenProject && window._gcOpenProject.id === 'PC5' ? 1 : (document.body.innerText.indexOf('Demo Kitchen Typed') >= 0 && !document.querySelector('[data-gc-ca="PC5"]') ? 1 : 0), null, 10000);
  ok(!!toJob, '5 PC5: a tap opens the job page (to attach the contract)');
  ok(A.dialogs.length === 0, 'no blocking dialogs (Owner)', A.dialogs);
  ok(!A.errs.length, 'no page errors (Owner)', A.errs);

  /* 4 (MYSCOPE) + 6: the Estimator on a phone */
  console.log('4b/6. the Estimator on a phone');
  const P = await boot('EstPhone', EST, true); OPEN.push(P);
  await waitFor(P, () => !!(window._gcMyScope && window._gcMyScope.on()), null, 20000);
  const mine = await P.ev(() => { const P = window._crm.projects, g = id => P.find(x => x.id === id); const L = window._gcCAmt.projclean; return { on: !!(window._gcMyScope && window._gcMyScope.on()), pc1: L.estLink(g('PC1')), pc4: L.estLink(g('PC4')) }; });
  ok(mine.on && !mine.pc1.est && /not one of your bids|role/.test(mine.pc1.why), '4 the Estimator (MYSCOPE) cannot open another person\'s bid: plain text', mine);
  const mine2 = await P.ev(() => { const L = window._gcCAmt.projclean; return L.estLink(window._crm.projects.find(x => x.id === 'PC4')); });
  ok(mine2 && mine2.est && mine2.est.id === 'EPC4', '4 their own bid is a link', mine2);
  await P.ev(() => { window._setView('projects'); });
  const any = await waitFor(P, () => document.querySelectorAll('[data-gc-ca]').length, null, 20000);
  const sw = await P.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1 || !!(document.querySelector('[data-gc-ca]') && document.querySelector('[data-gc-ca]').closest('[style*="overflow"]')));
  ok(!any || sw, '6 phone: the list scrolls inside its own box, not the page', { any, sw });
  ok(!P.errs.length, 'no page errors (phone)', P.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
