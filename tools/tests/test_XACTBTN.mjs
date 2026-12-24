// test_XACTBTN.mjs <build-dir> — patch XACTBTN (owner): "all insurance jobs are bid with xactimate make sure i can add xactimate
// button in insurance tab and MICA button in mitigation" — Open + import.
//   · Admin: 🛡 Insurance board header has "Open Xactimate ↗" (new tab, rel noopener, the default link) + "⬇ Import from Xactimate";
//     the board import asks which claim in the CRM's own sheet (no prompt()) and the PDF goes through patch BB's importer, tagged
//     program Xactimate; a claim page (reconstruction) has the Xactimate pair only; the Projects job's "🛡 Claim" tab has it too.
//   · The links: Admin edits them on the claims ⚙ Integrations screen (and ⚙ Admin settings section) → the buttons use them;
//     a non-https link is refused; they live in gc_integration_settings.launchLinks.
//   · 💧 Mitigation board: "Open MICA ↗" + "⬇ Import from MICA"; a MICA drying report → the claim's documents (kind dryreport =
//     BB_KIND 'mitigation'); a MICA estimate PDF → the Xactimate importer tagged MICA (side GrayCo); a PDF picked as an estimate
//     but named "moisture readings" is filed as a drying report; a mitigation job's page has both pairs.
//   · Mitigation role (staff): the MICA pair shows, no link editor, saveLinks refused. Project Manager: no buttons at all.
//   · Role rule unit check; no dialogs (alert / confirm / prompt), no page errors, nothing posted to integrations.
// Usage: node test_XACTBTN.mjs <dir with index.html>   (XACTBTN_SHOTS=<dir> → screenshots at deviceScaleFactor 2)
import { crmReady } from './lib/crmready.mjs';   // the CRM loads a second time after a first sign-in on a slow computer
import fs from 'fs';
import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HARNESS = process.env.GC_HARNESS || (fs.existsSync(SP + '/hx/harness_dsf.mjs') ? SP + '/hx/harness_dsf.mjs' : process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const SHOT = process.env.XACTBTN_SHOTS || '';
if (SHOT) { process.env.GC_DSF = '2'; fs.mkdirSync(SHOT, { recursive: true }); }
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor } = H;
const BUILD = process.argv[2];
let pass = 0, fail = 0; const ok = (m, c, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const shot = async (A, name, sel) => { if (!SHOT) return; const p = A.page(); if (sel) { const el = await p.$(sel); if (el) return el.screenshot({ path: SHOT + '/' + name + '.png' }); } await p.screenshot({ path: SHOT + '/' + name + '.png' }); };

resetCloud();
const now = new Date().toISOString(), d2 = new Date(Date.now() - 2 * 864e5).toISOString();
const USERS = role => [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role, active: true, companies: ['mitigation'] },
  { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
cset('users', USERS('Mitigation PM'));
cset('projects', [
  { id: 'P1', name: 'Demo Lane roof + interior', client: 'Demo Lane', status: 'active', type: 'Insurance Claim', isInsurance: true, pm: 'Demo PM', address: '10 Demo Ln, Memphis, TN', updatedAt: now },
  { id: 'M1', name: 'Demo Ross basement', client: 'Demo Ross', status: 'active', type: 'Water Damage', companyId: 'mitigation', pm: 'Demo PM', updatedAt: now }]);
cset('gc_claims', [
  { id: 'CL1', projectId: 'P1', title: 'Demo Lane roof + interior', phase: 'Estimate written', scope: 'reconstruction', jobType: 'storm', carrier: 'Demo Mutual', claimNumber: 'D-200', createdAt: d2, updatedAt: now },
  { id: 'CL2', projectId: 'M1', title: 'Demo Ross basement', phase: 'Work', scope: 'mitigation', jobType: 'water', carrier: 'Demo Mutual', claimNumber: 'D-100', createdAt: d2, updatedAt: now,
    equipment: [{ id: 'e1', kind: 'airmover', room: 'Basement', qty: 4, placedAt: d2 }], moisture: [{ id: 'm1', room: 'Basement', material: 'Drywall', point: 'N1', reading: 30, goal: 12, date: d2.slice(0, 10) }] }]);
cset('gc_integration_settings', { programs: {} });

const RAW = n => ({ header: { insured: 'Demo Lane', claimNumber: 'D-200' }, lines: [{ room: 'Kitchen', cat: 'DRY', sel: '1/2', desc: 'Drywall 1/2" hung taped floated', qty: 100, unit: 'SF', unitPrice: 2.5, rcv: 250 + n, dep: 0, acv: 250 + n }], totals: { rcv: 250 + n, acv: 250 + n, dep: 0 } });
const setup = async A => {
  await A.ev(raw => {
    let n = 0;
    window._gcClaims._test.setImporter(() => Promise.resolve(JSON.parse(raw)));
    window.__xbFiles = []; window.__xbStored = [];
    window._gcStoreFile = (f, o) => { window.__xbStored.push({ name: f.name, o }); return Promise.resolve({ ref: 'test-ref-' + (++n) }); };
    window._gcXactBtn._test.setChooser(accept => { window.__xbAccept = accept; const x = window.__xbNext; window.__xbNext = null; return x ? new File([x.body], x.name, { type: x.type }) : null; });
  }, JSON.stringify(RAW(0)));
};
const nextFile = (A, name, type) => A.ev(([n, t]) => { window.__xbNext = { name: n, type: t, body: t === 'application/pdf' ? '%PDF-1.4 demo' : 'PK demo' }; }, [name, type]);
const fullCrm = A => A.ev(() => { const b = document.querySelector('#gc-ra-desk [data-ra-a="full"]'); if (b) b.click(); });
const groups = (A, sel) => A.ev(sel => [...document.querySelectorAll(sel + ' .gcxb')].map(g => ({ k: g.getAttribute('data-gcxb'), where: g.getAttribute('data-gcxb-where'), open: (g.querySelector('a') || {}).innerText, href: (g.querySelector('a') || {}).href, target: (g.querySelector('a') || {}).target, rel: (g.querySelector('a') || {}).rel, imp: (g.querySelector('button') || {}).innerText, vis: !!(g.offsetParent) })), sel);
const claimNow = (id) => (cget('gc_claims') || []).find(c => c.id === id);
const errs = [];
const OPEN = [];
try {
  /* ═══ 0. role rule (unit) ═══ */
  /* ═══ 1. ADMIN ═══ */
  const A = await computer('wjohnson@grayco-cs.com', { build: BUILD }); OPEN.push(A);
  A.page().on('pageerror', e => errs.push('A ' + String(e.message).slice(0, 200))); A.page().on('console', m => { if (/XACTBTN/.test(m.text())) console.log('    [console] ' + m.text().slice(0, 300)); });
  await signIn(A, 'wjohnson@grayco-cs.com', 15000); await crmReady(A);
  await waitFor(A, () => !!window._gcXactBtn && !!window._gcClaims && window._gcClaims.list().length >= 2, null, 45000);
  await sleep(4000); await fullCrm(A); await sleep(600); await setup(A);
  const unit = await A.ev(() => ['Admin', 'Insurance', 'Mitigation', 'Mitigation PM', 'Mitigation Technician', 'Estimator', 'Senior Estimator', 'Project Manager', 'Office', 'Field Supervisor', 'Superintendent', ''].map(r => r + ':' + window._gcXactBtn.roleAllowed(r, '')).concat(['PM+est:' + window._gcXactBtn.roleAllowed('Project Manager', 'Estimator')]));
  ok('role rule: Admin / Insurance / Mitigation* / Estimator / Senior Estimator (or a 2nd role of Estimator) yes; Project Manager, Office, Field, Superintendent no', unit.join() === 'Admin:true,Insurance:true,Mitigation:true,Mitigation PM:true,Mitigation Technician:true,Estimator:true,Senior Estimator:true,Project Manager:false,Office:false,Field Supervisor:false,Superintendent:false,:false,PM+est:true', unit);

  await A.ev(() => window._setView('insurance'));
  let g = await waitFor(A, () => document.querySelectorAll('#gc-ins-mount .gcbb-hd .gcxb').length ? 1 : 0, null, 20000);
  let G1 = await groups(A, '#gc-ins-mount');
  ok('🛡 Insurance board header: "Open Xactimate ↗" + "⬇ Import from Xactimate" (only the Xactimate pair)', G1.length === 1 && G1[0].k === 'xact' && G1[0].where === 'board' && G1[0].open === 'Open Xactimate ↗' && /Import from Xactimate/.test(G1[0].imp) && G1[0].vis, G1);
  ok('… the link opens in a new tab (target _blank, rel noopener) at the default https://www.xactimate.com', G1[0] && G1[0].target === '_blank' && /noopener/.test(G1[0].rel) && /^https:\/\/www\.xactimate\.com\/?$/.test(G1[0].href), G1[0]);
  ok('… sits in the header before ⚙ Integrations', await A.ev(() => { const w = document.querySelector('#gc-ins-mount .gcbb-hd .gcxb-wrap'); const s = document.querySelector('#gc-ins-mount .gcbb-hd [data-a="settings"]'); return !!w && !!s && w.nextElementSibling === s; }));
  if (SHOT) { await A.page().setViewportSize({ width: 1440, height: 760 }); await sleep(400); await shot(A, 'insurance_header', '#gc-ins-mount .gcbb-hd'); await shot(A, 'insurance_tab', null); }

  /* board import: which claim? (the CRM's own sheet) → the PDF → patch BB's importer */
  await A.ev(() => document.querySelector('#gc-ins-mount [data-gcxb-imp="xact"]').click()); await sleep(400);
  const sh = await A.ev(() => { const o = document.getElementById('gcxb-ov'); return o ? { rows: [...o.querySelectorAll('[data-gcxb-claim]')].map(b => b.getAttribute('data-gcxb-claim')), text: o.innerText.slice(0, 200) } : null; });
  ok('board "⬇ Import from Xactimate" asks which claim in the CRM\'s own list (both claims, no prompt)', !!sh && sh.rows.includes('CL1') && sh.rows.includes('CL2') && !A.dialogs.length && !A.prompts.length, { sh, d: A.dialogs, p: A.prompts });
  if (SHOT) await shot(A, 'insurance_pick_claim', '#gcxb-ov .gcxb-sh');
  await nextFile(A, 'Lane estimate.pdf', 'application/pdf');
  await A.ev(() => document.querySelector('#gcxb-ov [data-gcxb-claim="CL1"]').click());
  let est = await waitFor(A, () => { const c = window._gcClaims.get('CL1'); const e = (c.estimates || []).filter(x => !x.deleted); return e.length && e[e.length - 1].program ? e[e.length - 1] : null; }, null, 20000);
  ok('… the PDF went through patch BB\'s importer (_gcClaims.importPdf → stored with the job, estimate v1) tagged program "Xactimate"', !!est && est.program === 'Xactimate' && est.source === 'pdf' && est.version === 1 && est.fileName === 'Lane estimate.pdf', est && { program: est.program, source: est.source, v: est.version, f: est.fileName });
  ok('… the file chooser asked for PDF / ESX and the sheet closed', await A.ev(() => /\.pdf/.test(window.__xbAccept) && /\.esx/.test(window.__xbAccept) && !document.getElementById('gcxb-ov')));

  /* a claim page (reconstruction): the Xactimate pair; its import goes straight to that claim */
  await A.ev(() => { const a = window._gcClaims._test.apps().find(x => x.root.id === 'gc-ins-mount' || x.root.closest('#gc-ins-mount')); a.S.screen = 'claim'; a.S.claimId = 'CL1'; a.S.easy = false; a.S.tab = 'overview'; a.render(true); });
  await waitFor(A, () => { const w = document.querySelector('#gc-ins-mount .gcbb-hd .gcxb-wrap'); return w && w.getAttribute('data-claim') === 'CL1'; }, null, 8000);
  G1 = await groups(A, '#gc-ins-mount');
  ok('claim page (reconstruction claim): "Open Xactimate ↗" + "⬇ Import from Xactimate" in its header, no MICA', G1.length === 1 && G1[0].k === 'xact' && G1[0].where === 'claim', { G1, dbg: await A.ev(() => { const a = window._gcClaims._test.apps().filter(x => x.root.closest('#gc-ins-mount')); return { n: a.length, sc: a.map(x => x.S.screen + ':' + x.S.claimId + ':' + x.dead), plan: a.map(x => window._gcXactBtn.plan(x)), st: window._gcXactBtn.state(), hd: [...document.querySelectorAll('#gc-ins-mount .gcbb-hd')].map(h => h.innerText.slice(0, 120)), man: (window._gcXactBtn.paint(), document.querySelectorAll('.gcxb').length) }; }) });
  if (SHOT) { await A.page().setViewportSize({ width: 1440, height: 900 }); await sleep(400); await shot(A, 'claim_page', null); }
  await nextFile(A, 'Lane estimate supplement.pdf', 'application/pdf');
  await A.ev(() => document.querySelector('#gc-ins-mount [data-gcxb-imp="xact"]').click());
  est = await waitFor(A, () => { const e = (window._gcClaims.get('CL1').estimates || []).filter(x => !x.deleted); return e.length >= 2 && e[e.length - 1].program ? e[e.length - 1] : null; }, null, 20000);
  const onEst = await waitFor(A, () => window._gcClaims._test.apps().some(a => a.S.claimId === 'CL1' && a.S.tab === 'estimate'), null, 5000);
  ok('… its import: straight to the chooser (no sheet) → v2 on that claim, tagged Xactimate; the claim shows its Estimate tab', !!est && est.version === 2 && est.program === 'Xactimate' && onEst, est && { v: est.version, p: est.program, onEst });
  await A.ev(() => { window.__xbNext = null; });

  /* the easy view of the claim page too */
  await A.ev(() => { const a = window._gcClaims._test.apps().find(x => x.root.closest('#gc-ins-mount')); a.S.easy = true; a.S.ep = ''; a.render(true); });
  await sleep(500);
  const dbgApp = () => A.ev(() => { let pe = ''; const st0 = window._gcXactBtn.state(); try { window._gcXactBtn.paint(); } catch (e) { pe = e.message; } const aft = document.querySelectorAll('.gcxb').length; const a = window._gcClaims._test.apps(); return { n: a.length, sc: a.map(x => (x.root.id || x.root.parentElement && x.root.parentElement.id) + ':' + x.S.screen + ':' + x.S.claimId + ':' + x.S.easy + ':' + x.dead + ':' + x.root.isConnected), plan: a.map(x => window._gcXactBtn.plan(x)), st: window._gcXactBtn.state(), hd: [...document.querySelectorAll('#gc-ins-mount .gcbb-hd')].map(h => h.innerText.slice(0, 160)), view: localStorage.getItem('grayco_view'), pe, aft, st0 }; });
  ok('… and in the claim\'s easy view header', (await groups(A, '#gc-ins-mount')).some(x => x.k === 'xact' && x.where === 'claim'), await dbgApp());

  /* the Projects job's "🛡 Claim" tab (the app mounted with projectId) */
  await A.ev(() => { const d = document.createElement('div'); d.id = 'gc-ins-claim-mount'; d.setAttribute('data-pid', 'P1'); d.style.cssText = 'width:1100px'; document.body.appendChild(d); });
  const pj = await waitFor(A, () => document.querySelector('#gc-ins-claim-mount .gcxb') ? [...document.querySelectorAll('#gc-ins-claim-mount .gcxb')].map(x => x.getAttribute('data-gcxb') + ':' + x.getAttribute('data-gcxb-where')) : null, null, 20000);
  ok('Projects job → "🛡 Claim" tab: the Xactimate pair for that job\'s claim', pj && pj.join() === 'xact:claim' && await A.ev(() => document.querySelector('#gc-ins-claim-mount .gcxb-wrap').getAttribute('data-claim') === 'CL1'), pj);
  await A.ev(() => document.getElementById('gc-ins-claim-mount').remove());

  /* the links: ⚙ Integrations (Admin) */
  await A.ev(() => { const a = window._gcClaims._test.apps().find(x => x.root.closest('#gc-ins-mount')); a.S.screen = 'board'; a.S.claimId = ''; a.render(true); });
  await sleep(300);
  await A.ev(() => document.querySelector('#gc-ins-mount [data-a="settings"]').click());
  const sp = await waitFor(A, () => { const p = document.querySelector('#gc-ins-mount .gcxb-setpanel'); return p ? p.innerText : null; }, null, 8000);
  ok('⚙ Integrations (Admin): "Xactimate & MICA — link to open" with both links, the defaults named, "no passwords"', !!sp && /Xactimate — link to open/.test(sp) && /MICA — link to open/.test(sp) && /www\.xactware\.com/.test(sp) && /No passwords/i.test(sp), sp && sp.slice(0, 300));
  ok('… the ⚙ Admin settings section "📐 Xactimate & MICA links" is registered after Integrations', await A.ev(() => window._gcAdmAddSection({ id: 'xactlinks' }) === false));
  await A.ev(() => { const p = document.querySelector('#gc-ins-mount .gcxb-setpanel'); p.querySelector('[data-gcxb-l="xactimate"]').value = 'javascript:alert(1)'; p.querySelector('[data-gcxb-save]').click(); });
  await sleep(500);
  ok('… a link that is not https:// is refused (message, nothing saved)', await A.ev(() => /https/.test(document.querySelector('#gc-ins-mount .gcxb-setpanel .gcxb-msg').textContent) && !((window._gcClaims.settings().launchLinks || {}).xactimate)));
  await A.ev(() => { const p = document.querySelector('#gc-ins-mount .gcxb-setpanel'); p.querySelector('[data-gcxb-l="xactimate"]').value = 'https://identity.example.test/xact-login'; p.querySelector('[data-gcxb-l="mica"]').value = 'https://mica.example.test/signin'; p.querySelector('[data-gcxb-save]').click(); });
  await waitFor(A, () => /Saved/.test(document.querySelector('#gc-ins-mount .gcxb-setpanel .gcxb-msg').textContent), null, 8000);
  const ll = await waitFor(A, () => (window._gcClaims.settings().launchLinks || {}).mica ? window._gcClaims.settings().launchLinks : null, null, 5000);
  ok('… Save: gc_integration_settings.launchLinks has both links (no credentials)', ll && ll.xactimate === 'https://identity.example.test/xact-login' && ll.mica === 'https://mica.example.test/signin' && !/pass|token|key/i.test(Object.keys(ll).join()), ll);
  await sleep(2500);
  const cl = cget('gc_integration_settings') || {};
  ok('… and it reaches the cloud row (synced by the insurance module)', (cl.launchLinks || {}).xactimate === 'https://identity.example.test/xact-login', cl.launchLinks);
  await A.ev(() => document.querySelector('#gc-ins-mount [data-a="board"]').click());
  await waitFor(A, () => { const w = document.querySelector('#gc-ins-mount .gcbb-hd .gcxb-wrap'); return w && w.getAttribute('data-claim') === ''; }, null, 8000);
  G1 = await groups(A, '#gc-ins-mount');
  ok('… the board\'s "Open Xactimate ↗" now opens the saved link', G1[0] && G1[0].href === 'https://identity.example.test/xact-login', G1);

  /* ═══ 💧 MITIGATION ═══ */
  await A.ev(() => window._setView('mitigation'));
  await waitFor(A, () => document.querySelector('[data-gcbb] .gcbb-hd [data-a="mitnew"]') && document.querySelector('[data-gcbb] .gcbb-hd .gcxb') ? 1 : 0, null, 20000);
  const MS = await A.ev(() => { const r = document.querySelector('[data-gcbb] .gcbb-hd [data-a="mitnew"]').closest('[data-gcbb]'); r.setAttribute('data-xb-mit', '1'); return true; });
  let GM = await groups(A, '[data-xb-mit]');
  ok('💧 Mitigation board header: "Open MICA ↗" (the saved MICA link, new tab, noopener) + "⬇ Import from MICA" — no Xactimate pair', MS && GM.length === 1 && GM[0].k === 'mica' && GM[0].open === 'Open MICA ↗' && /Import from MICA/.test(GM[0].imp) && GM[0].href === 'https://mica.example.test/signin' && GM[0].target === '_blank' && /noopener/.test(GM[0].rel), GM);
  if (SHOT) { await A.page().setViewportSize({ width: 1440, height: 760 }); await sleep(400); await shot(A, 'mitigation_tab', null); await shot(A, 'mitigation_header', '[data-xb-mit] .gcbb-hd'); }
  /* board MICA import: drying report → documents */
  await A.ev(() => document.querySelector('[data-xb-mit] [data-gcxb-imp="mica"]').click()); await sleep(400);
  const ms = await A.ev(() => { const o = document.getElementById('gcxb-ov'); return o ? { rows: [...o.querySelectorAll('[data-gcxb-claim]')].map(b => b.getAttribute('data-gcxb-claim')), kinds: [...o.querySelectorAll('[name="gcxbkind"]')].map(i => i.value) } : null; });
  ok('… "⬇ Import from MICA" asks which mitigation job (only CL2) and what the file is (estimate / drying report)', ms && ms.rows.join() === 'CL2' && ms.kinds.join() === 'estimate,dry', ms);
  await A.ev(() => { const i = document.querySelector('#gcxb-ov [name="gcxbkind"][value="dry"]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); });
  if (SHOT) await shot(A, 'mica_import_sheet', '#gcxb-ov .gcxb-sh');
  await nextFile(A, 'Ross Day 3 report.pdf', 'application/pdf');
  await A.ev(() => document.querySelector('#gcxb-ov [data-gcxb-claim="CL2"]').click());
  let dr = await waitFor(A, () => (window._gcClaims.get('CL2').docs || []).find(d => d.name === 'Ross Day 3 report.pdf') || null, null, 15000);
  ok('… a MICA drying report → the claim\'s documents as kind "dryreport" (BB_KIND → Mitigation / moisture), program MICA, stored with the job', dr && dr.kind === 'dryreport' && dr.program === 'MICA' && dr.ref === 'test-ref-' + (await A.ev(() => window.__xbStored.length)) && await A.ev(() => window.__xbStored.some(x => x.name === 'Ross Day 3 report.pdf' && x.o.pid === 'M1')), dr);
  ok('… the chooser asked for a PDF only for the report', await A.ev(() => window.__xbAccept === '.pdf,application/pdf'));
  const grp = await A.ev(d => window._gcInsPortal.group(d), dr);
  ok('… and the insurance documents put it in the "Mitigation / moisture" group (BB_KIND dryreport → mitigation)', grp === 'mitigation', grp);

  /* a mitigation job's page: both pairs; MICA estimate → Xactimate importer tagged MICA */
  await A.ev(() => document.querySelector('[data-xb-mit] [data-a="mitopen"][data-v="CL2"]').click());
  await waitFor(A, () => { const w = document.querySelector('[data-xb-mit] .gcbb-hd .gcxb-wrap'); return w && w.getAttribute('data-claim') === 'CL2'; }, null, 8000);
  GM = await groups(A, '[data-xb-mit]');
  ok('a mitigation job\'s page: "Open MICA ↗ / ⬇ Import from MICA" and "Open Xactimate ↗ / ⬇ Import from Xactimate"', GM.map(x => x.k + ':' + x.where).join() === 'mica:claim,xact:claim', GM);
  if (SHOT) { await A.page().setViewportSize({ width: 1440, height: 900 }); await sleep(400); await shot(A, 'mitigation_job', null); }
  await A.ev(() => document.querySelector('[data-xb-mit] [data-gcxb-imp="mica"]').click()); await sleep(300);
  ok('… its MICA import asks only what the file is (the job is known)', await A.ev(() => { const o = document.getElementById('gcxb-ov'); return !!o && !o.querySelector('[data-gcxb-claim]') && !!o.querySelector('[data-gcxb-go]') && /Demo Ross basement/.test(o.innerText); }));
  await nextFile(A, 'Ross mitigation estimate.pdf', 'application/pdf');
  await A.ev(() => document.querySelector('#gcxb-ov [data-gcxb-go]').click());
  est = await waitFor(A, () => { const e = (window._gcClaims.get('CL2').estimates || []).filter(x => !x.deleted); return e.length && e[e.length - 1].program ? e[e.length - 1] : null; }, null, 20000);
  ok('… a MICA estimate PDF → patch BB\'s Xactimate importer, tagged program "MICA", side GrayCo, label "MICA — …"', est && est.program === 'MICA' && est.side === 'grayco' && /^MICA/.test(est.label) && est.source === 'pdf', est && { p: est.program, side: est.side, l: est.label });
  if (!await waitFor(A, () => !!document.querySelector('[data-xb-mit] [data-gcxb-imp="mica"]'), null, 8000)) console.log('DBG', JSON.stringify(await A.ev(() => { const st0 = window._gcXactBtn.state(); const r = document.querySelector('[data-xb-mit]'); const a = window._gcClaims._test.apps().map(x => ({ same: x.root === r, sc: x.S.screen, c: x.S.claimId, dead: x.dead, plan: window._gcXactBtn.plan(x) })); return { st0, a, hd: r && r.querySelector('.gcbb-hd') && r.querySelector('.gcbb-hd').innerText }; })));
  await A.ev(() => document.querySelector('[data-xb-mit] [data-gcxb-imp="mica"]').click()); await sleep(300);
  await nextFile(A, 'Moisture readings 12-10.pdf', 'application/pdf');
  await A.ev(() => document.querySelector('#gcxb-ov [data-gcxb-go]').click());
  dr = await waitFor(A, () => (window._gcClaims.get('CL2').docs || []).find(d => d.name === 'Moisture readings 12-10.pdf') || null, null, 15000);
  ok('… a PDF picked as an estimate but named "Moisture readings" is filed as a drying report (not an estimate)', dr && dr.kind === 'dryreport' && (await A.ev(() => (window._gcClaims.get('CL2').estimates || []).filter(x => !x.deleted).length)) === 1, dr);
  ok('Admin: no alert / confirm / prompt anywhere; nothing posted to the integrations function by these buttons', !A.dialogs.length && !A.prompts.length && !A.fn.some(f => f.name === 'integrations' && f.method === 'POST' && JSON.stringify(f.body || '').includes('MICA')), { d: A.dialogs, p: A.prompts });
  await A.b.close().catch(() => {});

  /* ═══ 2. MITIGATION PM (staff) ═══ */
  cset('users', USERS('Mitigation PM'));
  const B = await computer('sbiffle@grayco-cs.com', { build: BUILD }); OPEN.push(B);
  B.page().on('pageerror', e => errs.push('B ' + String(e.message).slice(0, 200)));
  await signIn(B, 'sbiffle@grayco-cs.com', 15000); await crmReady(B);
  await waitFor(B, () => !!window._gcXactBtn && !!window._gcClaims && window._gcClaims.list().length >= 2, null, 45000);
  await sleep(6000); await fullCrm(B); await sleep(800);
  await B.ev(() => window._setView('mitigation'));
  const bm = await waitFor(B, () => { const r = document.querySelector('[data-gcbb] .gcbb-hd [data-a="mitnew"]'); const x = r && r.closest('[data-gcbb]').querySelector('.gcxb'); return x ? x.getAttribute('data-gcxb') + ':' + x.querySelector('a').href : null; }, null, 20000);
  ok('Mitigation PM (staff role): the mitigation board has "Open MICA ↗" (the Admin\'s saved link) + "⬇ Import from MICA"', bm === 'mica:https://mica.example.test/signin', { bm, st: await B.ev(() => window._gcXactBtn.state()) });
  const bs = await B.ev(() => window._gcXactBtn.saveLinks('https://x.example.test', '').then(() => 'saved', e => e.message));
  ok('… they cannot change the links (only an Admin)', /Admin/.test(bs), bs);
  await B.b.close().catch(() => {});

  /* ═══ 3. PROJECT MANAGER — no buttons ═══ */
  const C = await computer('pm@grayco-cs.com', { build: BUILD }); OPEN.push(C);
  C.page().on('pageerror', e => errs.push('C ' + String(e.message).slice(0, 200)));
  await signIn(C, 'pm@grayco-cs.com', 15000); await crmReady(C);
  await waitFor(C, () => !!window._gcXactBtn && !!window._gcClaims && window._gcClaims.list().length >= 2, null, 45000);
  await sleep(6000); await fullCrm(C); await sleep(800);
  await C.ev(() => window._setView('insurance')); await sleep(2500);
  const cm = await C.ev(() => ({ apps: document.querySelectorAll('[data-gcbb]').length, xb: document.querySelectorAll('.gcxb').length, st: window._gcXactBtn.state() }));
  ok('Project Manager (not Admin / Insurance / Mitigation / Estimator): no Xactimate / MICA buttons in the claims app', cm.xb === 0 && cm.st.allowed === false, cm);
  await C.ev(() => { const d = document.createElement('div'); d.id = 'gc-ins-claim-mount'; d.setAttribute('data-pid', 'P1'); document.body.appendChild(d); });
  const cmount = await waitFor(C, () => !!document.querySelector('#gc-ins-claim-mount[data-gcbb] .gcbb-hd'), null, 20000); await sleep(1000);
  ok('… nor on their job\'s "🛡 Claim" tab', cmount && await C.ev(() => !document.querySelector('#gc-ins-claim-mount .gcxb')), { cmount, html: await C.ev(() => (document.getElementById('gc-ins-claim-mount') || {}).innerHTML.slice(0, 300)) });
  await C.b.close().catch(() => {});

  const bad = errs.filter(e => /xactbtn|gcxb|_gcXactBtn/i.test(e));
  ok('no page errors from this patch', !bad.length, bad);
} catch (e) {
  fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e));
} finally {
  for (const x of OPEN) await x.b.close().catch(() => {});
}
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
