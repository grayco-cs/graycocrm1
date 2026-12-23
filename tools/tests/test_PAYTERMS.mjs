// test_PAYTERMS.mjs <build-dir> — patch PAYTERMS (owner 12/9): the payment schedule on every proposal → the job's billing milestones,
// its invoice drafts, the portal's "what is due next", the cash forecast. Offline harness; made-up people, jobs and money; nothing is sent.
//   1. residential default: $100 deposit at signing, 50% at the agreed halfway mark LESS the $100, 50% at final (the paper says so)
//   2. commercial default: 10% deposit at signing / 40% at 50% complete / 40% at substantial completion (before the punch list) / 10% Net 30
//      after completion (and that invoice is due 30 days after the completion date)
//   3. a PM's edit (milestone named "drywall hung") → the proposal's words; the rows must add to 100% (core + the phone form blocks Save)
//   4. won → the job's milestones; the deposit invoice is a DRAFT; ✓ Mark reached → a draft; a change order moves the remaining rows
//      (invoices already made unchanged); a pay-app contract wins; the cash forecast reads the rows
//   5. ⏸ data-entry mode: no deposit draft made, nothing sent anywhere
//   6. the customer portal (the real portal function): 💵 Payment schedule — "Next payment" / "Due now"
// Screenshots (deviceScaleFactor 2) → $GC_SHOTS/payterms_*.png
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.GC_SHOTS || (process.env.TMPDIR || '/tmp') + '/shots';   // screenshots: the temp folder
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ADM = 'wjohnson@grayco-cs.com', PMM = 'pm@grayco-cs.com';
const SEND = /send|mail|sms|text|twilio|resend|notify|push/i;
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Pat Sample', email: PMM, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner' }, { id: 'C2', name: 'Sample Builders LLC', phone: '9015550177', type: 'GC' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Homeowner', clientPhone: '(901) 555-0100', pm: 'Pat Sample', status: 'Estimate', updatedAt: now }, o);
  const RES = [{ id: 'd1', name: 'signing', when: 'signing', type: 'amt', v: 100, credit: true }, { id: 'd2', name: 'drywall hung', when: 'mark', atPct: 50, type: 'pct', v: 50 }, { id: 'd3', name: 'final completion', when: 'final', type: 'pct', v: 50 }];
  H.cset('projects', [
    pj('P1', { name: 'Sample Homeowner — Kitchen', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno' }),
    pj('P2', { name: 'Sample Retail TI', client: 'Sample Builders LLC', address: '500 Sample Pkwy, Memphis TN 38118', type: 'Commercial TI', isCommercial: true, gc: 'Sample Builders LLC' }),
    pj('P9', { name: 'Sample Bath Remodel', address: '140 Sample St, Memphis TN 38117', type: 'Residential Reno', status: 'In Progress', pct: 30, contract: 20000, drawMode: 'plan', payTerms: 'net15', payTermsDays: 15,
      drawPlan: { key: 'dep5050', v: 2, rows: RES, total: 20000, from: 'EVX', at: now, depAt: now } }),
    pj('P10', { name: 'Sample Clinic (pay apps)', client: 'Sample Builders LLC', address: '600 Sample Pkwy, Memphis TN 38118', type: 'Commercial TI', isCommercial: true, status: 'In Progress', pct: 40, contract: 100000, drawMode: 'plan',
      drawPlan: { key: 'c1040', v: 2, rows: [], total: 100000 }, payApps: [{ id: 'pa1', n: 1, status: 'sent', amount: 30000 }] })]);
  const L = [{ cat: 'Kitchen', desc: 'Cabinets and counters', qty: 1, unit: 'LS', unitPrice: 9660, cost: 9660, charge: 9660, type: 'sub' }, { cat: 'Kitchen', desc: 'Backsplash tile', qty: 1, unit: 'LS', unitPrice: 800, cost: 800, charge: 800, type: 'sub' }];
  const ev = (id, pid, o) => Object.assign({ id, pid, estimator: 'Pat Sample', client: 'Sample Homeowner', jobType: 'Residential', status: 'Draft', lines: L, totalCharge: 10460, firstSavedAt: now, savedAt: now }, o);
  H.cset('estimates', [ev('EV1', 'P1', { name: 'Kitchen', address: '123 Sample St, Memphis TN 38117' }), ev('EV2', 'P2', { name: 'Retail TI', client: 'Sample Builders LLC', jobType: 'Commercial' }),
    ev('EV3', 'P1', { name: 'Kitchen (PM terms)', drawPlan: { key: 'dep5050', _fe: true, by: 'person', rows: RES } })]);
  H.cset('invs', [{ id: 'INVP9D1', pid: 'P9', type: 'client', drawIds: ['d1'], drawLines: [{ id: 'd1', amt: 100 }], amt: 100, status: 'Paid', date: '2026-11-20', due: '2026-12-05' }]);
  for (const k of ['projectDocs', 'leads', 'cos', 'changeOrders']) H.cset(k, []);
}
H.onFn('automations', () => ({ ok: true, settings: true, row: { progress_autodraw: true }, log: [], admin: true, held: {} }));
H.onFn('portal', () => ({ ok: true }));
async function comp(name, email, mobile){
  const A = await H.computer(name, { build, mobile, viewport: mobile ? undefined : { width: 1366, height: 900 } });
  await H.signIn(A, email, 9000);
  await H.waitFor(A, () => !!(window._gcPayTerms && window._gcPropTerms && window._gcEstin && (window._crm && window._crm.projects || []).length >= 4 && (window._gcEstimatesState || window._crm.estimates || []).length >= 3), null, 90000);
  await sleep(2500);
  return A;
}
async function shotHtml(A, html, file, sel){
  const ctx = await A.b.newContext({ viewport: { width: 860, height: 1100 }, deviceScaleFactor: 2 }), pg = await ctx.newPage();
  await pg.setContent(html.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' });
  const box = await pg.evaluate(sel => { const a = document.querySelector('[data-gc-pt-draws]'), b = document.querySelector(sel); if (!a || !b) return null; const r1 = a.getBoundingClientRect(), r2 = b.getBoundingClientRect(); return { y: r1.top + scrollY - 30, h: r2.bottom - r1.top + 120 }; }, sel);
  if (box) await pg.screenshot({ path: path.join(SHOTS, file), clip: { x: 0, y: Math.max(0, box.y), width: 860, height: Math.min(700, box.h) }, fullPage: true });
  await ctx.close(); return !!box;
}
const CS = [];
try {
  world();
  const A = await comp('ADMIN', ADM, false); CS.push(A);
  const fn0 = A.fn.length;

  console.log('1. residential default');
  const r1 = await A.ev(() => { const P = window._gcPropTerms, E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id), st = P.state(E('EV1'));
    const h = window._gcEstin.proposalHtml(E('EV1')), m = /data-gc-pt-paysched="1">([^<]*)</.exec(h); return { key: st.plan.key, amts: st.plan.draws.map(d => d.amount), text: m && m[1], h }; });
  ok(r1.key === 'dep5050' && JSON.stringify(r1.amts) === '[100,5130,5230]', 'a home job: $100 / 50% less the $100 / 50% of $10,460 → $100 · $5,130 · $5,230', r1.amts);
  const T1 = 'Deposit at signing: $100 · 50% at the agreed halfway mark: $5,130 ($5,230 less the $100 deposit) · 50% at final completion: $5,230';
  ok(r1.text === T1, 'the paper prints the schedule plainly: "' + T1 + '"', r1.text);
  ok(await shotHtml(A, r1.h, 'payterms_proposal_residential.png', '[data-gc-pt-paysched]'), 'screenshot: the residential proposal\'s payment section');

  console.log('2. commercial default');
  const r2 = await A.ev(() => { const P = window._gcPropTerms, E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id), st = P.state(E('EV2'));
    const h = window._gcEstin.proposalHtml(E('EV2')), m = /data-gc-pt-paysched="1">([^<]*)</.exec(h); return { key: st.plan.key, amts: st.plan.draws.map(d => d.amount), text: m && m[1], h,
      auto: [P.planAuto('commercial', 'commercial', 1, 'grayco-commercial-gc'), P.planAuto('newcon', 'homeowner', 1, 'grayco-newcon'), P.planAuto('insurance', 'homeowner', 1, 'grayco-insurance'), P.planAuto('residential', 'homeowner', 90000, 'grayco-resi-portal'), P.planAuto('roofing', 'homeowner', 1, 'grayco-roofing'), P.planAuto('mitigation', 'homeowner', 1, 'grayco-mitigation')] }; });
  ok(r2.key === 'c1040' && JSON.stringify(r2.amts) === '[1046,4184,4184,1046]', 'a GC\'s commercial job: 10 / 40 / 40 / 10', r2.amts);
  const T2 = '10% deposit at signing: $1,046 · 40% at 50% complete: $4,184 · 40% at substantial completion (before the punch list): $4,184 · 10% due Net 30 after completion: $1,046';
  ok(r2.text === T2, 'commercial paper: "' + T2 + '"', r2.text);
  ok(JSON.stringify(r2.auto) === '["c1040","c1040","dep5050","dep5050","dep5050","mit"]', 'defaults by job type: commercial GC / new construction → 10/40/40/10; insurance, a $90k home, a home roof → $100 + 50/50; mitigation keeps its own', r2.auto);
  ok(await shotHtml(A, r2.h, 'payterms_proposal_commercial.png', '[data-gc-pt-paysched]'), 'screenshot: the commercial proposal\'s payment section');

  console.log('3. a PM\'s edit; must add to 100%');
  const r3 = await A.ev(() => { const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id), h = window._gcEstin.proposalHtml(E('EV3')), m = /data-gc-pt-paysched="1">([^<]*)</.exec(h);
    const K = window._gcPayTerms, bad = K.calc([{ name: 'signing', when: 'signing', type: 'pct', v: 10 }, { name: 'final', when: 'final', type: 'pct', v: 80 }], 10000), amt = K.calc([{ name: 'signing', when: 'signing', type: 'amt', v: 500 }, { name: 'final', when: 'final', type: 'pct', v: 95 }], 10000);
    return { text: m && m[1], bad: [bad.ok, bad.why], amt: [amt.ok, amt.rows.map(r => r.amount)] }; });
  ok(/^Deposit at signing: \$100 · 50% when drywall hung: \$5,130 \(\$5,230 less the \$100 deposit\) · 50% at final completion: \$5,230$/.test(r3.text || ''), 'the PM named the milestone → "50% when drywall hung" on the paper', r3.text);
  ok(r3.bad[0] === false && r3.bad[1] === 'Payments come to $9,000 — $1,000 short.', '10% + 80% → not adding up: "Payments come to $9,000 — $1,000 short." (ESTPAYFIX: dollars, no 100% rule)', r3.bad);
  ok(r3.amt[0] === true && JSON.stringify(r3.amt[1]) === '[500,9500]', 'a $500 fixed payment (not a credited deposit) + 95% adds up', r3.amt);

  console.log('4. the desktop builder: the editor');
  await A.ev(() => window._setView && window._setView('projects')).catch(() => {});
  let bOpen = false;
  for (let k = 0; k < 3 && !bOpen; k++) { await A.ev(() => window._gcEST3.newEst('P1', { full: true })).catch(() => null); bOpen = !!await H.waitFor(A, () => !!document.querySelector('#ej-pt .gcps'), null, 45000); }
  ok(bOpen, 'the builder\'s 📋 Terms panel shows the 💵 Payment schedule editor');
  if (bOpen) {
    const pg = A.page(); await pg.click('#ej-pt [data-pt-dd]'); await sleep(300);   /* patch TERMSDROP: the terms open with one tap */
    await A.ev(() => { window.addLine && (document.getElementById('nl-desc').value = 'Bathroom remodel', document.getElementById('nl-cost').value = '10000', document.getElementById('nl-qty').value = '1', window.addLine()); }).catch(() => {});
    await sleep(800); await A.ev(() => { const b = document.getElementById('ej-pt'); if (b) b.__h = ''; window._gcPropTerms.paint(); });
    await pg.fill('#ej-pt [data-ps-f="name"][data-i="1"]', 'drywall hung'); await pg.locator('#ej-pt [data-ps-f="name"][data-i="1"]').press('Tab'); await sleep(600);
    const b1 = await A.ev(() => ({ rows: document.querySelectorAll('#ej-pt .gcps .psr').length, sum: (document.querySelector('#ej-pt [data-ps-sum]') || {}).textContent, tx: (document.querySelector('#ej-pt [data-ps-text]') || {}).textContent, st: window._gcPropTerms.slotState().draw }));
    ok(b1.rows === 3 && /^✓ Adds up to \$/.test(b1.sum || '') && /when drywall hung/.test(b1.tx || '') && b1.st && b1.st._fe && b1.st.rows[1].name === 'drywall hung', 'a new $10,000 home estimate starts 10% / 40% / 50% (ESTPAYFIX); the PM names the halfway mark; it adds up', b1);
    await pg.locator('#ej-pt [data-ps-a="add"]').click(); await sleep(500);
    const b2 = await A.ev(() => ({ rows: document.querySelectorAll('#ej-pt .gcps .psr').length, sum: (document.querySelector('#ej-pt [data-ps-sum]') || {}).textContent }));
    ok(b2.rows === 4 && /Name each milestone/.test(b2.sum || ''), '＋ Add payment → a new row; Save waits until the milestone is named', b2);
    await pg.fill('#ej-pt [data-ps-f="name"][data-i="2"]', 'cabinets set'); await pg.locator('#ej-pt [data-ps-f="name"][data-i="2"]').press('Tab'); await sleep(400);
    await pg.fill('#ej-pt [data-ps-f="v"][data-i="2"]', '10'); await sleep(300);
    const b3 = await A.ev(() => (document.querySelector('#ej-pt [data-ps-sum]') || {}).textContent);
    ok(/^Payments come to [^—]*— \$[\d,.]+ over\.$/.test(b3 || ''), 'typing 10% more → "Payments come to $X — $Y over." (ESTPAYFIX)', b3);
    const blocked = await A.ev(() => window._gcPayTerms.builderBlock());
    ok(blocked === false, 'Save is not blocked (ESTPAYFIX, owner 12/10: Save always works; Send waits)', blocked);
    await pg.locator('#ej-pt [data-ps-a="del"][data-i="2"]').click(); await sleep(500);
    const b4 = await A.ev(() => ({ sum: (document.querySelector('#ej-pt [data-ps-sum]') || {}).textContent, blk: window._gcPayTerms.builderBlock() }));
    ok(/^✓/.test(b4.sum || '') && b4.blk === false, '✕ removed it → adds up again; Save allowed', b4);
    const cdp = await pg.context().newCDPSession(pg); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 2, mobile: false }); await sleep(600);
    await pg.evaluate(() => { document.querySelector('#ej-pt .gcps').scrollIntoView({ block: 'center' }); [...document.querySelectorAll('body *')].forEach(e => { const c = getComputedStyle(e); if (c.position === 'fixed' && !e.contains(document.getElementById('ej-pt'))) e.style.visibility = 'hidden'; }); }); await sleep(300);
    await (await pg.$('#ej-pt .gcps')).screenshot({ path: path.join(SHOTS, 'payterms_editor_desktop.png') });
    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); await cdp.detach().catch(() => {});
  }
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} });

  console.log('5. won → the job\'s milestones; the deposit draft; ✓ Mark reached; a change order');
  const r5 = await A.ev(() => { const P = window._gcPropTerms, E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id);
    const p = { id: 'PN', name: 'Sample Homeowner — Kitchen (won)', client: 'Sample Homeowner', address: '150 Sample St, Memphis TN 38117', status: 'estimating', contract: 0, pct: 0, autoPO: 'PO-PN', updatedAt: new Date().toISOString() };
    P.jobHook(p, Object.assign({}, E('EV3'), { pid: 'PN' }), true);
    return { mode: p.drawMode, key: p.drawPlan.key, rows: (p.drawPlan.rows || []).map(r => r.id + ':' + r.name), p }; });
  ok(r5.mode === 'plan' && r5.key === 'dep5050' && JSON.stringify(r5.rows) === '["d1:signing","d2:drywall hung","d3:final completion"]', 'the job made from the proposal carries its rows as billing milestones', r5);
  const won = Object.assign({}, r5.p, { status: 'In Progress', contract: 10460, contractSignedAt: now });
  await A.ev(p => { window._setProjects(l => (l || []).concat([p])); }, won);
  const dep = await H.waitFor(A, () => (window._crm.invoices || []).find(i => i.pid === 'PN' && (i.drawIds || []).includes('d1')) || null, null, 20000) || await A.ev(() => { window._gcPayTerms.scanDeposits(); return (window._crm.invoices || []).find(i => i.pid === 'PN' && (i.drawIds || []).includes('d1')) || null; });
  ok(dep && dep.status === 'draft' && dep.amt === 100 && JSON.stringify(dep.drawIds) === '["d1"]', 'won → the $100 deposit invoice is ready as a DRAFT (✅ Approvals / Send as always)', dep && { st: dep.status, amt: dep.amt, ids: dep.drawIds });
  const again = await A.ev(() => { window._gcPayTerms.scanDeposits(); return (window._crm.invoices || []).filter(i => i.pid === 'PN' && (i.drawIds || []).includes('d1')).length; });
  ok(again === 1, 'only one deposit draft (a second pass makes none)', again);
  const mk = await A.ev(() => window._gcPayTerms.markReached('PN', 'd2'));
  const iv2 = await A.ev(() => (window._crm.invoices || []).find(i => i.pid === 'PN' && (i.drawIds || []).includes('d2')) || null);
  ok(mk.ok && iv2 && iv2.status === 'draft' && iv2.amt === 5230 && iv2.drawIds.join() === 'd1,d2' && iv2.drawLines.find(l => l.id === 'd2').amt === 5130 && /drywall hung/.test(iv2.desc), '✓ Mark reached "drywall hung" → $5,130 (50% less the $100) joins the unsent deposit draft: one invoice, $5,230 (ESTPAYFIX, owner 12/10)', { mk, iv2: iv2 && { st: iv2.status, amt: iv2.amt, desc: iv2.desc } });
  await A.ev(() => { window._crm.changeOrders = (window._crm.changeOrders || []).concat([{ id: 'CON1', pid: 'PN', desc: 'Extra outlet run', amt: 1000, status: 'approved' }]); if (window._setChangeOrders) window._setChangeOrders(l => (l || []).concat([{ id: 'CON1', pid: 'PN', desc: 'Extra outlet run', amt: 1000, status: 'approved' }])); });
  const co = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PN'); const d = window._gcPropTerms.drawsOf(p.drawPlan.key, 10460, p); return { d: d.map(x => [x.id, x.amount, x.was == null ? null : x.was]), inv2: (window._crm.invoices || []).find(i => i.pid === 'PN' && (i.drawIds || []).includes('d2')).amt, net: window._gcPayTerms.coNet(p), card: window._gcPayTerms.cardHtml(p) }; });
  ok(co.net === 1000 && JSON.stringify(co.d) === '[["d1",100,null],["d2",5130,null],["d3",6230,5230]]' && co.inv2 === 5230, 'a $1,000 change order → the remaining final payment $5,230 → $6,230; the invoiced rows unchanged', co.d);
  ok(/data-pj-co/.test(co.card) && /\$5,230 → \$6,230/.test(co.card), 'the job card shows the move ("$5,230 → $6,230")', null);
  const fc = await A.ev(() => window._gcPayTerms.forecast(window._crm.projects.find(x => x.id === 'PN')));
  ok(fc && fc.amt === 6230 && /50% at final completion \$6,230/.test(fc.text), 'the cash forecast: the unbilled row by name, $6,230', fc);
  const cw = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'P10'); return { w: window._gcPayTerms.contractWins(p), due: window._gcPropTerms.drawsDue(p, 100).length, mk: window._gcPayTerms.markReached('P10', 'd2') }; });
  ok(cw.w && cw.due === 0 && cw.mk.ok === false, 'a pay-application contract wins: no milestone invoices from the proposal', cw);

  console.log('6. the job page');
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(1000);
  await A.ev(() => window._navToJob('PN'));
  const card = await H.waitFor(A, () => { const c = document.getElementById('gc-payterms-job'); return c && c.getAttribute('data-pid') === 'PN' ? { rows: c.querySelectorAll('[data-pj-draw]').length, st: [...c.querySelectorAll('[data-pj-draw]')].map(r => r.getAttribute('data-pj-st')), btn: c.querySelectorAll('[data-pj-a="reach"]').length } : null; }, null, 25000);
  ok(card && card.rows === 3 && JSON.stringify(card.st) === '["draft","draft","later"]', 'the job page: 💵 Payment schedule — deposit draft, "drywall hung" draft, final not reached yet', card);
  const tile = await A.ev(() => [...document.querySelectorAll('main *')].some(e => e.children.length === 0 && /^Next payment$/.test((e.textContent || '').trim())));
  ok(tile, 'the money tiles: "Next payment"', tile);
  if (card) { const pg = A.page(), cdp = await pg.context().newCDPSession(pg); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 2, mobile: false }); await sleep(800);
    await pg.evaluate(() => { document.getElementById('gc-payterms-job').scrollIntoView({ block: 'center' }); [...document.querySelectorAll('body *')].forEach(e => { const c = getComputedStyle(e); if (c.position === 'fixed' && !e.contains(document.getElementById('gc-payterms-job'))) e.style.visibility = 'hidden'; }); }); await sleep(300); await (await pg.$('#gc-payterms-job')).screenshot({ path: path.join(SHOTS, 'payterms_job_milestones.png'), timeout: 8000 }).catch(() => console.log('  · picture skipped: the job card was being drawn again')); await cdp.detach().catch(() => {}); }

  console.log('7. ⏸ data-entry mode');
  await A.ev(() => { window.__ptPause = window._gcPause; window._gcPause = { state: () => ({ paused: true }) }; window._setProjects(l => (l || []).concat([{ id: 'PQ', name: 'Sample Paused Job', client: 'Sample Homeowner', status: 'In Progress', contract: 8000, pct: 0, drawMode: 'plan', drawPlan: { key: 'dep5050', v: 2, rows: window._gcPayTerms.defaults('res'), total: 8000 } }])); });
  await sleep(2500);
  const pz = await A.ev(() => ({ n: window._gcPayTerms.scanDeposits(), inv: (window._crm.invoices || []).filter(i => i.pid === 'PQ').length }));
  ok(pz.n === 0 && pz.inv === 0, 'data-entry mode on: no deposit draft is made', pz);
  await A.ev(() => { window._gcPause = window.__ptPause; });
  const sent = A.fn.slice(fn0).filter(c => SEND.test(c.name) && c.method === 'POST' && /send|reply|text|mail|notify|push/i.test(JSON.stringify(c.body || '').slice(0, 300)));
  if (process.env.GC_DEBUG) console.log(JSON.stringify(A.fn.slice(fn0).filter(c => SEND.test(c.name)).map(c => [c.name, c.method, JSON.stringify(c.body).slice(0, 120)])));
  ok(sent.length === 0, 'nothing sent anywhere (no e-mail / text / push calls) during the whole run', sent.map(c => c.name));
  ok(A.dialogs.length === 0, 'no pop-up dialogs', A.dialogs);
  ok(A.errs.length === 0, 'no page errors', A.errs.slice(0, 3));
  await A.close(); CS.length = 0;

  console.log('8. the phone\'s Quick estimate');
  const M = await comp('PM-PHONE', PMM, true); CS.push(M);
  const mp = M.page();
  await M.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await H.waitFor(M, () => !!document.querySelector('#gc-qe [data-qe-sched] .gcps'), null, 20000);
  await mp.locator('#gc-qe [data-qe-st="q-paint"]').tap(); await sleep(400);
  await mp.fill('#gc-qe [data-qe-price="0"]', '12000'); await mp.locator('#gc-qe [data-qe-price="0"]').press('Tab'); await sleep(300);
  await M.ev(() => { window._gcQuickEst.state && 0; });
  await mp.evaluate(() => { const x = document.querySelector('#gc-qe [data-qe-sched]'); x.scrollIntoView({ block: 'start' }); });
  await mp.fill('#gc-qe [data-ps-f="name"][data-i="1"]', 'cabinets set'); await mp.locator('#gc-qe [data-ps-f="name"][data-i="1"]').press('Tab'); await sleep(500);
  const q1 = await M.ev(() => ({ amts: [...document.querySelectorAll('#gc-qe [data-ps-amt]')].map(x => x.textContent), sum: (document.querySelector('#gc-qe [data-ps-sum]') || {}).textContent, sw: document.documentElement.scrollWidth, inn: (() => { const i = document.querySelector('#gc-qe .in'); return [i.scrollWidth, i.clientWidth]; })() }));
  ok(JSON.stringify(q1.amts) === '["$1,200","$4,800","$6,000"]' && /^✓ Adds up to \$12,000/.test(q1.sum || ''), 'the phone form: a new $12,000 residential estimate starts 10% / 40% / 50% (ESTPAYFIX) with each row\'s $', q1);
  ok(q1.sw <= 390 && q1.inn[0] <= q1.inn[1], 'fits the phone (no sideways scroll)', q1);
  await mp.evaluate(() => document.querySelector('#gc-qe [data-ps-f="name"][data-i="1"]').scrollIntoView({ block: 'center' })); await sleep(300);
  await mp.screenshot({ path: path.join(SHOTS, 'payterms_editor_phone.png') });
  await mp.fill('#gc-qe [data-ps-f="v"][data-i="2"]', '40'); await mp.locator('#gc-qe [data-ps-f="v"][data-i="2"]').press('Tab'); await sleep(400);
  await mp.locator('#gc-qe [data-qe="save"]').tap(); await sleep(800);
  const q2 = await M.ev(() => ({ st: (document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent, saved: (window._gcEstimatesState || window._crm.estimates || []).filter(e => e.quickEst).length }));
  ok(/Saved ✓/.test(q2.st || '') || q2.saved >= 1, '10% + 40% + 40% → 💾 Save still works (ESTPAYFIX: only Send waits)', q2);
  await mp.fill('#gc-qe [data-ps-f="v"][data-i="2"]', '50'); await mp.locator('#gc-qe [data-ps-f="v"][data-i="2"]').press('Tab'); await sleep(400);
  await mp.locator('#gc-qe [data-qe="save"]').tap();
  const q3 = await H.waitFor(M, () => { const e = (window._gcEstimatesState || window._crm.estimates || []).find(x => x.quickEst); return e && e.drawPlan ? { dp: e.drawPlan, h: /data-gc-pt-paysched="1">([^<]*)</.exec(window._gcEstin.proposalHtml(e)) } : null; }, null, 10000);
  ok(q3 && q3.dp._fe === true && q3.dp.rows[1].name === 'cabinets set' && q3.h && /40% when cabinets set: \$4,800/.test(q3.h[1]), 'fixed → saved; the estimate carries the rows; its proposal says "40% when cabinets set: $4,800"', q3 && { dp: q3.dp, h: q3.h && q3.h[1] });
  ok(M.dialogs.length === 0 && M.errs.length === 0, 'phone: no dialogs, no page errors', [M.dialogs, M.errs.slice(0, 3)]);
  await M.close(); CS.length = 0;
} catch (e) { ok(false, 'the CRM run finished', String(e && e.stack || e).slice(0, 900)); }
finally { for (const c of CS) { try { await c.close(); } catch (e) {} } }

/* 9. the customer portal (the real portal function on the sample world) */
console.log('9. the customer portal: what is due next');
try {
  const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
  W.setDay(); W.seedSample({ photos: 5, crmDocs: false });
  const P = W.get('projects'), job = P.find(p => p.id === W.S.pid);
  job.contract = 20000; job.drawMode = 'plan';
  job.drawPlan = { key: 'dep5050', v: 2, total: 20000, rows: [{ id: 'd1', name: 'signing', when: 'signing', type: 'amt', v: 100, credit: true }, { id: 'd2', name: 'drywall hung', when: 'mark', atPct: 50, type: 'pct', v: 50 }, { id: 'd3', name: 'final completion', when: 'final', type: 'pct', v: 50 }] };
  W.put('projects', P);
  const inv = W.get('invs').filter(i => i.type === 'sub').concat([
    { id: 'INVPT1', pid: W.S.pid, invNum: '2001', type: 'client', drawType: 'Draw plan', drawIds: ['d1'], drawLines: [{ id: 'd1', amt: 100 }], amt: 100, status: 'Paid', date: '2026-11-02', paidDate: '2026-11-03' },
    { id: 'INVPT2', pid: W.S.pid, invNum: '2002', type: 'client', drawType: 'Draw plan', drawIds: ['d2'], drawLines: [{ id: 'd2', amt: 9900 }], amt: 9900, status: 'Sent', date: '2026-11-20', dueDate: '2026-12-05', emailedAt: '2026-11-20T15:00:00Z' },
    { id: 'INVPT3', pid: W.S.pid, invNum: '2003', type: 'client', drawType: 'Draw plan', drawIds: ['d3'], drawLines: [{ id: 'd3', amt: 10000 }], amt: 10000, status: 'draft', date: '2026-12-01' }]);
  W.put('invs', inv);
  W.resetCaches();
  const srv = await W.startServer(), browser = await W.launch();
  try {
    const ctx = await W.context(browser, 'phone'), pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e.message || e)));
    await pg.goto(srv.ORIGIN + '/#t=' + W.S.link); await pg.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 30000 });
    await pg.click('#tabs button[data-tab="pay"]'); await pg.waitForSelector('#gcPaySched', { timeout: 15000 });
    const v = await pg.evaluate(() => { const c = document.getElementById('gcPaySched'); return { next: (c.querySelector('[data-ps-next]') || {}).textContent, rows: [...c.querySelectorAll('[data-ps-row]')].map(r => r.textContent), sw: document.documentElement.scrollWidth }; });
    ok(/^Due now: \$9,900/.test(v.next || '') && /invoice 2002/.test(v.next || ''), 'Payments → 💵 Payment schedule: "Due now: $9,900 — 50% when drywall hung · invoice 2002" (the approved $1,450 change order moved the rows not invoiced; the draft is not shown)', v);
    ok(v.rows.length === 3 && /Paid$/.test(v.rows[0]) && /Invoiced$/.test(v.rows[1]) && /Next$/.test(v.rows[2]) && /\$11,450/.test(v.rows[2]), 'each payment with its state: Paid · Invoiced · Next (final $11,450 after the change order)', v.rows);
    ok(v.sw <= 400 && errs.length === 0, 'portal: fits the phone, no page errors', { sw: v.sw, errs });
    const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(600);
    await pg.evaluate(() => document.getElementById('gcPaySched').scrollIntoView({ block: 'start' })); await sleep(300);
    await (await pg.$('#gcPaySched')).screenshot({ path: path.join(SHOTS, 'payterms_portal_next_due.png') });
    await ctx.close();
  } finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
} catch (e) { ok(false, 'the portal run finished', String(e && e.stack || e).slice(0, 900)); }
console.log('\nPAYTERMS: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
