// test_ESTPAYFIX.mjs <build-dir> — patch ESTPAYFIX (owner 12/10, iPhone screenshots): the 📐 New estimate's Payment section and the
// PM's job page, with real finger taps (iPhone emulation: isMobile + hasTouch, 390 px, deviceScaleFactor 2). Offline harness, made-up
// people / jobs / money; nothing is sent.
//   A. node: tools/patch_ESTPAYFIX.py says "already patched" on a rerun; no pop-ups / navy / model names in what it adds
//   B. a PM on an iPhone, a home at $10,000 (10 / 40 / 50; commercial jobs have no completion switch now):
//      · the add-up line in dollars (no 100% rule), the one-tap fixes, Save always works, Send waits while it does not add up
//      · "Final payment due on completion": one tap on the row turns it on (the switch shows it), the last payment is due on completion
//        (the Net 30 note goes, the amounts stay), a tap turns it off (Net 30 back), on again
//      · the "when" dropdowns: the words fit (scrollWidth <= clientWidth and the chosen words' width fits the box)
//      · ＋ Add payment, ✕ remove (down to none), ＋ Add on an empty schedule, ↺ Template default on an empty schedule
//      · 👁 Preview / PDF: blocked with the reason on the line above the buttons (not in a template chip) while the schedule does not add
//        up; opens the in-page preview when it does
//      · 💾 Save → saved with the switch on (payTerms.final, quick.pay.final, the schedule's last row due on completion; the paper says so)
//      · after a reload: the job's 📐 Estimate opens the saved estimate with the switch still on
//      · 📤 Send for approval: the approval door is called, its answer on the line above the buttons
//   D. a new estimate's first schedule (owner 12/10): under $10,000 "$100 deposit + balance at completion"; a home at $10,000+ 10 / 40 / 50;
//      crossing $10,000 swaps until a person changes it; $100 + end at $15,000 → inline warning, Send blocked, Save works; ↺ Template
//      default; a commercial job keeps its template default; insurance: $100 / the insurance payment(s) / the deductible less the $100
//      (25,000 with $1,000 → 100 / 24,000 / 900), no deductible on file → flagged, never guessed; the preview, the draws ($100 deposit
//      invoice) and estimates saved before keep their schedules
//      · commercial at $8,000 and $50,000 (first day on site 10 / 40 / 40 / 10 Net 30), the customer's terms Net 15, none on file →
//        Net 30 + a picker saved to the customer; a home's balance at the final walkthrough, the 40% draw due within 15 days;
//        the 🏁 Final walkthrough's balance reminder (under $10,000); the PM's mid-job draw #2 reminder on the job page
//   C. the job page on an iPhone: Project Manager (a roofing PM), Assistant Project Manager and a "Roofing PM" role get the simple PM
//      page (8 buttons, the rest under ➕ More); the Admin keeps the full grid; screenshots of the same commercial job, Admin and PM
// Screenshots → $GC_SHOTS (default the estpayfix scratch dir)
import { pathToFileURL } from 'url';
import { execFileSync } from 'child_process';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const SHOTS = process.env.GC_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/estpayfix') /* was an old session folder */;
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. node');
{
  const out = execFileSync('python3', [path.join(ROOT, 'tools/patch_ESTPAYFIX.py'), path.join(build, 'index.html')], { encoding: 'utf8' });
  ok(/already patched/.test(out), 'patch rerun: "already patched"', out);
  const P = fs.readFileSync(path.join(ROOT, 'tools/patch_ESTPAYFIX.py'), 'utf8'), T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(P) && !/navy|#1e3a8a|#172554|#0f2440/i.test(P) && !/claude-|sonnet|opus|haiku|gpt-?\d/i.test(P), 'no pop-ups, navy or model names in the patch');
  ok(T.split('__GC_PATCH_ESTPAYFIX__').length === 2, 'the marker is in index.html once');
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep, now = new Date().toISOString();
const ADM = 'ngray@grayco-cs.com', PM = 'pm@grayco-cs.com';
function world(pmRole, title){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: pmRole || 'Project Manager', title: title === undefined ? 'Roofing manager' : title, active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-1', autoPO: 'PO-1', name: 'Demo attic repair', client: 'Demo Builders LLC', address: '1 Demo Pkwy, Memphis TN', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'P2', po: 'PO-2', autoPO: 'PO-2', name: 'Demo Retail TI', client: 'Demo Builders LLC', address: '2 Demo Pkwy, Memphis TN', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'Active', contract: 50000, updatedAt: now, createdAt: now },
    { id: 'R1', po: 'PO-R1', autoPO: 'PO-R1', name: 'Demo Homeowner — Kitchen', client: 'Demo Homeowner', address: '10 Demo St, Memphis TN', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'P3', po: 'PO-3', autoPO: 'PO-3', name: 'Demo Office TI', client: 'Demo GC Two', address: '3 Demo Pkwy, Memphis TN', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'P4', po: 'PO-4', autoPO: 'PO-4', name: 'Demo Warehouse TI', client: 'Demo GC Two', address: '4 Demo Pkwy, Memphis TN', type: 'Commercial TI', isCommercial: true, pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'J2', po: 'PO-J2', autoPO: 'PO-J2', name: 'Demo Homeowner — Addition', client: 'Demo Homeowner', address: '14 Demo St, Memphis TN', type: 'Residential Reno', pm: 'Demo PM', status: 'In Progress', pct: 50, contract: 20000, contractSignedAt: now, drawMode: 'plan',
      drawPlan: { key: 'dep5050', v: 2, rows: [{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40, inv: 15, walk: 'mid' }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }], total: 20000, from: 'EVJ2', at: now } },
    ...['H1', 'H2', 'H3'].map(id => ({ id, po: 'PO-' + id, autoPO: 'PO-' + id, name: 'Demo Home ' + id, client: 'Demo Homeowner ' + id, address: '20 Demo St, Memphis TN', type: 'Residential Reno', pm: 'Demo PM', status: 'In Progress', pct: 0, contract: 20000, drawMode: 'plan',
      drawPlan: { key: 'dep5050', v: 2, rows: [{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40, inv: 15, walk: 'mid' }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }], total: 20000, from: 'EV' + id, at: now } })),
    { id: 'I1', po: 'PO-I1', autoPO: 'PO-I1', name: 'Demo Claim — Roof', client: 'Demo Insured A', address: '11 Demo St, Memphis TN', type: 'Insurance Claim', claimNumber: 'CLM-DEMO-1', insCarrier: 'Demo Mutual', deductible: 1000, pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'I2', po: 'PO-I2', autoPO: 'PO-I2', name: 'Demo Claim — Water', client: 'Demo Insured B', address: '12 Demo St, Memphis TN', type: 'Insurance Claim', claimNumber: 'CLM-DEMO-2', insCarrier: 'Demo Mutual', pm: 'Demo PM', status: 'bidding', updatedAt: now, createdAt: now },
    { id: 'J1', po: 'PO-J1', autoPO: 'PO-J1', name: 'Demo Homeowner — Deck', client: 'Demo Homeowner', address: '13 Demo St, Memphis TN', type: 'Residential Reno', pm: 'Demo PM', status: 'In Progress', pct: 5, contract: 9999, contractSignedAt: now, drawMode: 'plan',
      drawPlan: { key: 'dep5050', v: 2, rows: [{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: 100, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, lab: true, walk: 'final' }], total: 9999, from: 'EVJ', at: now } }]);
  const OLD = [{ id: 'd1', name: 'signing', when: 'signing', type: 'amt', v: 100, credit: true }, { id: 'd2', name: 'the agreed halfway mark', when: 'mark', atPct: 50, type: 'pct', v: 50 }, { id: 'd3', name: 'final completion', when: 'final', type: 'pct', v: 50 }];
  const L = [{ cat: 'Kitchen', desc: 'Cabinets', qty: 1, unit: 'LS', unitPrice: 12000, cost: 12000, charge: 12000, type: 'sub' }];
  H.cset('estimates', [{ id: 'EVOLD1', pid: 'R1', name: 'Kitchen (saved 12/9)', client: 'Demo Homeowner', status: 'Draft', lines: L, totalCharge: 12000, firstSavedAt: '2026-12-09T15:00:00Z', savedAt: '2026-12-09T15:00:00Z', drawPlan: { key: 'dep5050', _fe: false, by: 'default', rows: OLD } },
    { id: 'EVOLD2', pid: 'R1', name: 'Kitchen (saved, no schedule rows)', client: 'Demo Homeowner', status: 'Draft', lines: L, totalCharge: 12000, firstSavedAt: '2026-12-01T15:00:00Z', savedAt: '2026-12-01T15:00:00Z' }]);
  for (const k of ['projectDocs', 'leads', 'cos', 'invs', 'schedule', 'subs', 'changeOrders', 'invoices']) H.cset(k, []);
  H.cset('invs', [{ id: 'INVJ2D1', pid: 'J2', type: 'client', drawIds: ['d1'], amt: 2000, status: 'paid', paidAt: now, date: now.slice(0, 10) }, { id: 'INVJ2D2', pid: 'J2', type: 'client', drawIds: ['d2'], amt: 8000, status: 'draft', date: now.slice(0, 10) }]);
  H.cset('customers', [{ id: 'CU1', name: 'Demo Builders LLC', type: 'GC', gcInfo: { payTerms: 'Net 15' }, updatedAt: now }, { id: 'CU2', name: 'Demo GC Two', type: 'GC', gcInfo: {}, updatedAt: now }]);
}
H.onFn('automations', () => ({ ok: true, settings: true, row: { progress_autodraw: true }, log: [], admin: true, held: {} }));
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'platform', { get: () => 'iPhone' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); } catch (e) {} };
async function phone(name, email){
  const A = await H.computer(name, { build, mobile: true, init: IPHONE, viewport: { width: 390, height: 844 } });
  let lastNav = Date.now(); A.page().on('framenavigated', f => { if (f === A.page().mainFrame()) lastNav = Date.now(); });
  await H.signIn(A, email, 9000);
  const ready = () => H.waitFor(A, () => !!(window._gcQuickEst && window._gcPayTerms && window._gcPropTerms && window._gcFieldMore && window._gcJobDashboard && (window._crm && window._crm.projects || []).length >= 2), null, 60000);
  await ready();
  /* the page may reload itself once or twice after a sign-in (the app's own version / sign-in reloads): wait until it has been quiet 15 s */
  for (const t0 = Date.now(); Date.now() - t0 < 90000 && Date.now() - lastNav < 15000;) await sleep(1000);
  await ready();
  await sleep(3000);
  return A;
}
const CS = [];
try {
  console.log('B. the payment section on a PM\'s iPhone');
  world();
  const M = await phone('PM', PM); CS.push(M);
  const pg = M.page();
  const tap = async (sel, ms) => { const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await sleep(150); await l.tap(); await sleep(ms || 600); };
  const openFromJob = async () => {
    await M.ev(() => { document.querySelectorAll('#gc-qe,#gc-qe-pv,#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('R1'); });
    await H.waitFor(M, () => { const b = document.querySelector('#_gcJobDash [data-fs-j="est"]'); return b && b.offsetParent; }, null, 15000);
    await tap('#_gcJobDash [data-fs-j="est"]', 300);
    await sleep(700); if (await M.ev(() => !!document.querySelector('[data-je="new"]'))) {   /* JOBEST (12/22): a job with a signed / sent estimate shows them first, then ＋ New */
      await tap('[data-je="new"]', 400); const first = await M.ev(() => { const b = [...document.querySelectorAll('[data-je-ch] button')].filter(x => x.offsetParent); return b.map(x => x.textContent + '|' + x.getAttribute('data-je')); }); console.log('    ＋ New: ' + first.join(' · ')); await tap('[data-je-ch] [data-je="add"]', 500); }
    await H.waitFor(M, () => !!document.querySelector('#gc-qe [data-qe-sched] .gcps'), null, 20000);
    await sleep(2500);   /* the saved list's answer redraws the form once */
  };
  await openFromJob();
  ok(await M.ev(() => !!document.getElementById('gc-qe')), 'the job\'s 📐 Estimate (a tap) opens the quick form');
  const sty = await M.ev(() => { const g = document.querySelector('#gc-qe .gcps'), n = g && g.querySelector('[data-ps-f="name"]'); return { css: !!document.getElementById('gcps-pay-css'), bg: g && getComputedStyle(g).backgroundColor, nameW: n ? Math.round(n.getBoundingClientRect().width) : 0, formW: Math.round(document.querySelector('#gc-qe .in').clientWidth) }; });
  ok(sty.css && sty.bg !== 'rgba(0, 0, 0, 0)' && sty.nameW < sty.formW - 60, 'opened from the job page: the schedule has its own styles (its style id was shared with two other modules — the first one drawn won)', sty);
  await tap('#gc-qe [data-qe-st="q-roof"]', 400);
  await pg.fill('#gc-qe [data-qe-price="0"]', '10000'); await pg.locator('#gc-qe [data-qe-price="0"]').press('Tab'); await sleep(400);
  const S = () => M.ev(() => { const o = document.getElementById('gc-qe'), st = window._gcQuickEst.state().cur, ck = o.querySelector('[data-qe-f="final"]');
    return { rows: o.querySelectorAll('[data-ps-row]').length, on: !!(ck && ck.checked), aria: ck && ck.getAttribute('aria-checked'), final: st.pay && st.pay.final, words: (o.querySelector('[data-qe-ck] small') || {}).textContent,
      notes: [...o.querySelectorAll('.gcps .psr .gm')].map(x => x.textContent), amts: [...o.querySelectorAll('[data-ps-amt]')].map(x => x.textContent), tx: (o.querySelector('[data-ps-text]') || {}).textContent,
      sum: (o.querySelector('[data-ps-sum]') || {}).textContent, msg: (o.querySelector('[data-qe-msg]') || {}).textContent, chip: (o.querySelector('[data-qe-st="q-roof"]') || {}).textContent }; });
  const s0 = await S();
  ok(s0.rows === 3 && s0.on && /^On/.test(s0.words) && /50% at completion: \$5,000/.test(s0.tx), 'start (a home, $10,000): 10 / 40 / 50 and "Final payment due on completion" on', s0);
  const row = await M.ev(() => { const r = document.querySelector('#gc-qe [data-qe-ck="final"]').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  ok(row.h >= 48 && row.w >= 300, 'the switch row is a big target (the whole row, ≥ 48 px tall)', row);
  await tap('#gc-qe [data-qe-ck="final"] .ckw');   /* a finger on the words of the row */
  const s1 = await S();
  ok(!s1.on && s1.aria === 'false' && s1.final === '' && s1.words === 'Off' && s1.amts.join() === s0.amts.join(), 'one tap on the row: off (the switch, aria-checked, the words say Off; the amounts unchanged)', s1);
  await tap('#gc-qe [data-qe-f="final"]');   /* a finger on the switch itself */
  const s2 = await S();
  ok(s2.on && s2.aria === 'true' && s2.final === 'completion' && /^On/.test(s2.words), 'a tap on the switch: on again (saved choice: completion)', s2);
  await M.ev(() => document.querySelector('#gc-qe [data-qe-ck="final"]').scrollIntoView({ block: 'start' })); await sleep(300);
  await pg.screenshot({ path: path.join(SHOTS, 'estpayfix_toggle_on_iphone.png') });

  const fit = await M.ev(() => [...document.querySelectorAll('#gc-qe select[data-ps-f="when"]')].map(sel => {
    const cs = getComputedStyle(sel), c = document.createElement('canvas').getContext('2d'); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const w = c.measureText(sel.options[sel.selectedIndex].text).width, room = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 18;
    return { t: sel.options[sel.selectedIndex].text, sw: sel.scrollWidth, cw: sel.clientWidth, w: Math.round(w), room: Math.round(room) };
  }));
  ok(fit.length === 3 && fit.every(x => x.sw <= x.cw && x.w <= x.room), 'the "when" dropdowns are not cut off (scrollWidth ≤ clientWidth, the words fit beside the arrow)', fit);
  const longest = await M.ev(() => { const sel = document.querySelector('#gc-qe select[data-ps-f="when"]'), cs = getComputedStyle(sel), c = document.createElement('canvas').getContext('2d'); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return { w: Math.max(...[...sel.options].map(o => c.measureText(o.text).width)), room: sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 18 }; });
  ok(longest.w <= longest.room, '"Milestone (staff mark it)" — the longest choice — fits too', longest);

  await tap('#gc-qe [data-ps-a="add"]');
  ok((await S()).rows === 4, '＋ Add payment (a tap): a row added');
  for (let i = 0; i < 6 && (await S()).rows > 0; i++) await tap('#gc-qe [data-ps-a="del"]');
  const s3 = await S();
  ok(s3.rows === 0, '✕ (taps): down to no payments', s3);
  await tap('#gc-qe [data-ps-a="add"]');
  const s4 = await S();
  ok(s4.rows === 1 && /^Payments come to \$0 — \$10,000 short\. 0% so far — 100% to go/.test(s4.sum), '＋ Add on an empty schedule: one row (the line says "Payments come to $0 — $10,000 short.")', s4);

  await tap('#gc-qe [data-qe="pv"]');
  const pv0 = await M.ev(() => { const m = document.querySelector('#gc-qe [data-qe-msg]'), b = document.querySelector('#gc-qe [data-qe="pv"]'); const r1 = m.getBoundingClientRect(), r2 = b.getBoundingClientRect(); return { pv: !!document.getElementById('gc-qe-pv'), msg: m.textContent, near: r1.bottom <= r2.top + 1 && r2.top - r1.bottom < 200, inView: r1.top >= 0 && r1.bottom <= innerHeight }; });
  ok(!pv0.pv && /Payment schedule/.test(pv0.msg) && pv0.near && pv0.inView, '👁 Preview while the schedule does not add up: the reason on the line right above the buttons, in view', pv0);
  ok((await S()).chip === 'Roofing', 'the template chip keeps its name (the message no longer lands in it)');

  await tap('#gc-qe [data-ps-a="del"]');
  await tap('#gc-qe [data-ps-a="reset"]');
  const s5 = await S();
  ok(s5.rows === 3 && s5.sum === '✓ Adds up to $10,000 (100%)' && /50% at completion: \$5,000/.test(s5.tx), '↺ Template default on an empty schedule: 10 / 40 / 50 back, "✓ Adds up to $10,000"', s5);

  /* owner 12/10: no "100%" check — the dollars must come to the total; one-tap fixes */
  const AU = () => M.ev(() => { const o = document.getElementById('gc-qe'), sm = o.querySelector('[data-ps-sum]'); return { sum: sm.textContent, bg: getComputedStyle(sm).backgroundColor, fixes: [...o.querySelectorAll('[data-ps-fix] button')].map(b => b.getAttribute('data-fix') + ': ' + b.textContent), tx: (o.querySelector('[data-ps-text]') || {}).textContent, amts: [...o.querySelectorAll('[data-ps-amt]')].map(x => x.textContent) }; });
  await pg.fill('#gc-qe [data-ps-f="v"][data-i="1"]', '30'); await pg.locator('#gc-qe [data-ps-f="v"][data-i="1"]').press('Tab'); await sleep(600);
  const a1 = await AU();
  ok(!/Payment schedule/.test(await M.ev(() => document.querySelector('#gc-qe [data-qe-msg]').textContent)), 'an old "Payment schedule: …" message above the buttons clears when the schedule changes');
  ok(a1.sum === 'Payments come to $9,000 — $1,000 short. 90% so far — 10% to go.' && a1.bg === 'rgb(255, 251, 235)', '10 / 30 / 50: a neutral amber line in dollars — "Payments come to $9,000 — $1,000 short." (no red, no 100% rule)', a1);
  ok(a1.fixes.length === 3 && a1.fixes[0] === 'last: Put the difference on the last payment → 60% ($6,000)' && a1.fixes[1] === 'rest: Make the last one “the rest” → $6,000' && a1.fixes[2] === 'even: Spread evenly → 33.33% each, the last 33.34%', 'three one-tap fixes, each showing its new number', a1.fixes);
  await M.ev(() => document.querySelector('#gc-qe [data-ps-sum]').scrollIntoView({ block: 'center' })); await sleep(300);
  await pg.screenshot({ path: path.join(SHOTS, 'estpayfix_addup_suggest_iphone.png') });
  await M.ev(() => { window.__send = []; window._gcEstin.process = e => { window.__send.push(e.id); return Promise.resolve({ ok: true, state: 'held' }); }; });
  await tap('#gc-qe [data-qe="send"]', 600);
  const a2 = await M.ev(() => ({ msg: document.querySelector('#gc-qe [data-qe-msg]').textContent, n: window.__send.length }));
  ok(/^Payment schedule: Payments come to \$9,000 — \$1,000 short/.test(a2.msg) && a2.n === 0, '📤 Send waits while it does not add up', a2);
  await tap('#gc-qe [data-qe="save"]', 300);
  ok(!!(await H.waitFor(M, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 10000)), '💾 Save works even so');
  ok((await AU()).fixes.length === 3, 'nothing changed until a tap (the fixes are still offered)');
  await tap('#gc-qe [data-ps-fix] [data-fix="last"]', 600);
  const a3 = await AU();
  ok(a3.sum === '✓ Adds up to $10,000 (100%)' && /60% at completion: \$6,000/.test(a3.tx) && !a3.fixes.length, 'tap "Put the difference on the last payment": 10 / 30 / 60, "✓ Adds up to $10,000"', a3);
  await pg.fill('#gc-qe [data-ps-f="v"][data-i="1"]', '20'); await pg.locator('#gc-qe [data-ps-f="v"][data-i="1"]').press('Tab'); await sleep(600);
  await tap('#gc-qe [data-ps-fix] [data-fix="rest"]', 600);
  const a4 = await AU();
  ok(a4.sum === '✓ Adds up to $10,000' && a4.amts.join() === '$1,000,$2,000,$7,000', 'tap "Make the last one the rest": $1,000 / $2,000 / $7,000', a4);
  ok(/Balance due at completion: \$7,000/.test(a4.tx), '… the converted row reads "Balance due at completion"', a4.tx);
  await pg.fill('#gc-qe [data-ps-f="v"][data-i="1"]', '95'); await pg.locator('#gc-qe [data-ps-f="v"][data-i="1"]').press('Tab'); await sleep(600);
  const a5 = await AU();
  ok(a5.sum === 'Payments come to $10,500 before the balance — $500 over.' && a5.fixes.length === 1 && a5.fixes[0] === 'last: Put the difference on the last payment → 90% ($9,000)', 'over the total: "… $500 over." with the fix that takes it off', a5);
  await tap('#gc-qe [data-ps-a="reset"]');
  ok((await AU()).sum === '✓ Adds up to $10,000 (100%)', '↺ back to 10 / 40 / 50');

  await tap('#gc-qe [data-qe="pv"]', 1200);
  const pv1 = await M.ev(() => { const o = document.getElementById('gc-qe-pv'), f = o && o.querySelector('iframe'); return { pv: !!o, vis: !!(o && o.getBoundingClientRect().height > 400), html: f ? (f.srcdoc || '') : '' }; });
  ok(pv1.pv && pv1.vis, '👁 Preview / PDF (a tap): the proposal opens in the page (no pop-up window)', { pv: pv1.pv, vis: pv1.vis });
  ok(/50% at completion: \$5,000/.test(pv1.html) && /mid-job walkthrough/.test(pv1.html) && /Final payment is due on completion/.test(pv1.html), 'the paper: "40% … (due within 15 days — we ask for it at the mid-job walkthrough)", "50% at completion", "Final payment is due on completion"', (pv1.html.match(/data-gc-pt-paysched="1">[^<]*/) || [])[0]);
  ok(M.ctx.pages().length === 1, 'no new window or tab');
  await tap('#gc-qe-pv [data-pv="x"]', 400);
  ok(await M.ev(() => !document.getElementById('gc-qe-pv') && !!document.getElementById('gc-qe')), '← Back to the form');

  await tap('#gc-qe [data-qe="save"]', 300);
  const sv = await H.waitFor(M, () => { const m = document.querySelector('#gc-qe [data-qe-msg]'); return m && /Saved ✓/.test(m.textContent) ? m.textContent : null; }, null, 10000);
  ok(!!sv, '💾 Save (a tap): "Saved ✓" on the line above the buttons', sv);
  const est = await H.waitFor(M, () => { const e = (window._gcEstimatesState || window._crm.estimates || []).find(x => (x.quickEst || x.quick) && x.pid === 'R1'); return e ? { final: e.payTerms && e.payTerms.final, q: e.quick && e.quick.pay && e.quick.pay.final, rows: e.drawPlan && e.drawPlan.rows, h: (/data-gc-pt-paysched="1">([^<]*)</.exec(window._gcEstin.proposalHtml(e)) || [])[1] } : null; }, null, 10000);
  ok(est && est.final === 'completion' && est.q === 'completion', 'saved with the estimate: payTerms.final and quick.pay.final = completion', est && { final: est.final, q: est.q });
  ok(est && Array.isArray(est.rows) && est.rows.length === 3 && !est.rows[2].net && est.rows[1].inv === 15 && /50% at completion/.test(est.h || ''), 'the saved schedule: 10 / 40 (Net 15, at the walkthrough) / 50 at completion (the paper too)', est && { rows: est.rows, h: est.h });
  const cloud = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 90000) { const l = H.cget('estimates'); const e = Array.isArray(l) && l.find(x => x && (x.quickEst || x.quick) && x.pid === 'R1'); if (e) return e; await M.ev(() => { try { if (window._gcPushAll) window._gcPushAll(); } catch (e) {} }); await sleep(2000); } return null; })();
  ok(cloud && cloud.payTerms && cloud.payTerms.final === 'completion', 'in the cloud (gc_kv estimates) with final = completion', cloud && cloud.payTerms);

  /* reload → the job's 📐 Estimate → the saved estimate, the switch still on */
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(M, () => !!(window._gcQuickEst && window._gcPayTerms && window._gcFieldMore && (window._crm && window._crm.projects || []).length >= 2 && (window._gcEstimatesState || window._crm.estimates || []).length >= 1), null, 60000);
  await sleep(3000);
  await openFromJob();
  const s6 = await S();
  ok(s6.on && s6.final === 'completion' && /50% at completion/.test(s6.tx) && /^On/.test(s6.words), 'after a reload: the estimate reopens with the switch on and the schedule due on completion', s6);

  await M.ev(() => { window.__send = []; window._gcEstin.process = e => { window.__send.push(e.id); return Promise.resolve({ ok: true, state: 'held' }); }; });
  await tap('#gc-qe [data-qe="send"]', 300);
  const sd = await H.waitFor(M, () => { const m = document.querySelector('#gc-qe [data-qe-msg]'); return m && /sent for approval/.test(m.textContent) ? { m: m.textContent, n: window.__send.length } : null; }, null, 10000);
  ok(sd && sd.n === 1, '📤 Send for approval (a tap): the approval door once, its answer above the buttons', sd);
  ok(!M.errs.length && !M.dialogs.filter(d => d.type !== 'beforeunload').length, 'no page errors, no pop-up dialogs (the test\'s own reload may meet the browser\'s leave-page guard)', [M.errs.slice(0, 3), M.dialogs]);
  await M.close(); CS.length = 0;

  console.log('D. the starting schedule by total and job (owner 12/10)');
  world();
  const Q = await phone('PM-D', PM); CS.push(Q);
  const qp = Q.page();
  const qtap = async (sel, ms) => { const l = qp.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await sleep(150); await l.tap(); await sleep(ms || 600); };
  const qopen = async pid => { await Q.ev(pid => { document.querySelectorAll('#gc-qe,#gc-qe-pv').forEach(o => o.remove()); try { window._gcQuickEst.close(); } catch (e) {} window._gcQuickEst.open({ pid }); }, pid); await H.waitFor(Q, () => !!document.querySelector('#gc-qe [data-qe-sched] .gcps'), null, 20000); await sleep(2500); };
  const price = async v => { await qp.fill('#gc-qe [data-qe-price="0"]', String(v)); await sleep(500); };
  const QS = () => Q.ev(() => { const o = document.getElementById('gc-qe'), st = window._gcQuickEst.state().cur;
    return { names: [...o.querySelectorAll('[data-ps-f="name"]')].map(x => x.value), amts: [...o.querySelectorAll('[data-ps-amt]')].map(x => x.textContent), tx: (o.querySelector('[data-ps-text]') || {}).textContent.replace(/^Prints: /, ''),
      sum: (o.querySelector('[data-ps-sum]') || {}).textContent, warn: (o.querySelector('[data-ps-warn]') || {}).textContent || '', final: st.pay && st.pay.final, sched: !!st.sched, msg: (o.querySelector('[data-qe-msg]') || {}).textContent,
      need: [...o.querySelectorAll('input.psneed')].map(x => x.placeholder), terms: ((o.querySelector('[data-qe-terms] label') || {}).textContent || ''), ck: !!o.querySelector('[data-qe-ck]'), pay: st.pay }; });
  await qopen('R1');
  await qtap('#gc-qe [data-qe-st="q-roof"]', 400);
  await price(9999);
  const d1 = await QS();
  ok(d1.tx === 'Deposit at signing: $100 · Balance due at the final walkthrough: $9,899' && /✓/.test(d1.sum) && !d1.warn, '$9,999 (a home): "Deposit at signing: $100 · Balance due at completion: $9,899" — adds up, no % error', d1);
  ok(d1.final === 'completion', 'a new estimate: "Final payment due on completion" is on');
  await Q.ev(() => document.querySelector('#gc-qe [data-qe-sched]').scrollIntoView({ block: 'start' })); await sleep(300);
  await qp.screenshot({ path: path.join(SHOTS, 'estpayfix_default_under10k_iphone.png') });
  await price(10000);
  const d2 = await QS();
  ok(d2.tx === '10% deposit at signing: $1,000 · 40% at 50% complete: $4,000 (due within 15 days — we ask for it at the mid-job walkthrough) · 50% at completion: $5,000' && !d2.warn, '$10,000 (a home): 10 / 40 / 50 — "40% at 50% complete"', d2);
  await Q.ev(() => document.querySelector('#gc-qe [data-qe-sched]').scrollIntoView({ block: 'start' })); await sleep(300);
  await qp.screenshot({ path: path.join(SHOTS, 'estpayfix_default_10k_iphone.png') });
  await price(9999); const d3 = await QS(); await price(12000); const d4 = await QS(); await price(5000); const d5 = await QS();
  ok(/^Deposit at signing: \$100 · Balance/.test(d3.tx) && /^10% deposit at signing: \$1,200 · 40%/.test(d4.tx) && d5.tx === 'Deposit at signing: $100 · Balance due at the final walkthrough: $4,900' && !d5.sched, 'crossing $10,000 back and forth swaps the two defaults (nobody changed it)', [d3.tx, d4.tx, d5.tx]);
  /* a person changes the schedule → never swapped again */
  await qp.fill('#gc-qe [data-ps-f="v"][data-i="0"]', '100'); await qp.locator('#gc-qe [data-ps-f="v"][data-i="0"]').press('Tab'); await sleep(500);
  await price(15000);
  const d6 = await QS();
  ok(d6.sched && d6.tx === 'Deposit at signing: $100 · Balance due at the final walkthrough: $14,900', 'changed by a person: $15,000 keeps "$100 + the rest at the end" (no swap)', d6);
  ok(/\$10,000 or more/.test(d6.warn), '… with the inline warning ($10,000 or more needs a progress payment)', d6.warn);
  await Q.ev(() => { window.__send = []; window._gcEstin.process = e => { window.__send.push(e.id); return Promise.resolve({ ok: true }); }; });
  await qtap('#gc-qe [data-qe="send"]', 900);
  const d7 = await QS();
  ok(/Payment schedule: A job of \$10,000 or more/.test(d7.msg) && (await Q.ev(() => window.__send.length)) === 0, '📤 Send on $15,000 with $100 + end: blocked, the reason above the buttons', d7.msg);
  await qtap('#gc-qe [data-qe="save"]', 300);
  ok(!!(await H.waitFor(Q, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 10000)), '💾 Save still works (no pop-up)');
  ok(!Q.dialogs.length, 'no alert / confirm');
  await qtap('#gc-qe [data-ps-a="reset"]');
  const d8 = await QS();
  ok(d8.tx === '10% deposit at signing: $1,500 · 40% at 50% complete: $6,000 (due within 15 days — we ask for it at the mid-job walkthrough) · 50% at completion: $7,500' && !d8.warn && !d8.sched, '↺ Template default at $15,000 (a home): 10 / 40 / 50, the warning gone, following the total again', d8);
  /* owner 12/10: commercial / GC at any total — 10 / 40 / 40 / 10; Net X from each milestone invoice = the customer's terms */
  await qopen('P1'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(50000);
  const c1 = await QS();
  ok(c1.tx === '10% on the first day on site (start / mobilization): $5,000 · 40% at 50% complete: $20,000 · 40% at substantial completion (before the punch list): $20,000 · 10% due Net 30 after completion: $5,000' && !c1.warn && c1.final !== 'completion' && !c1.ck, 'commercial $50,000: first day on site 10% / 40% at 50% complete / 40% at substantial completion / 10% Net 30 after completion; no completion switch', c1);
  ok(/^Terms: Net 15 \(Demo Builders LLC’s terms\)/.test(c1.terms) && c1.pay && c1.pay.days === 15 && c1.pay.key === 'net15', 'the customer\'s terms on file: Net 15 from each milestone invoice', { terms: c1.terms, pay: c1.pay });
  await price(8000);
  const c2 = await QS();
  ok(c2.tx === '10% on the first day on site (start / mobilization): $800 · 40% at 50% complete: $3,200 · 40% at substantial completion (before the punch list): $3,200 · 10% due Net 30 after completion: $800' && !c2.warn && !/Deposit at signing: \$100/.test(c2.tx), 'commercial $8,000: the same 10 / 40 / 40 / 10 (the $10,000 rule and the $100 start do not apply)', c2.tx);
  await qtap('#gc-qe [data-qe="pv"]', 1200);
  const cph = await Q.ev(() => { const f = document.querySelector('#gc-qe-pv iframe'); return f ? f.srcdoc : ''; });
  ok(/10% on the first day on site \(start \/ mobilization\): \$800/.test(cph) && /10% due Net 30 after completion: \$800/.test(cph) && /Net 15/.test(cph), 'the PDF: "10% on the first day on site (start / mobilization)", "10% due Net 30 after completion", the terms Net 15', (cph.match(/data-gc-pt-paysched="1">[^<]*/) || [])[0]);
  await Q.ev(() => { document.querySelectorAll('#gc-qe-pv').forEach(o => o.remove()); });
  await qopen('P3'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(20000);
  const c3 = await QS();
  ok(/^Terms: Net 30 \(set the customer’s terms\)/.test(c3.terms) && c3.pay && c3.pay.days === 30, 'no terms on file: Net 30 and a small picker "(set the customer\'s terms)"', { terms: c3.terms, pay: c3.pay });
  await Q.ev(() => document.querySelector('#gc-qe [data-qe-terms]').scrollIntoView({ block: 'center' })); await sleep(300);
  await qp.selectOption('#gc-qe [data-qe-f="cterms"]', '15'); await sleep(800);
  const c4 = await QS(), rec = await Q.ev(() => (window._crm.customers || []).find(c => c.name === 'Demo GC Two'));
  ok(c4.pay && c4.pay.days === 15 && /^Terms: Net 15 \(Demo GC Two’s terms\)/.test(c4.terms) && rec && rec.gcInfo && rec.gcInfo.payTerms === 'Net 15', 'picking Net 15: the estimate is Net 15 and the customer record keeps it', { terms: c4.terms, rec: rec && rec.gcInfo });
  const recCloud = await (async () => { for (let k = 0; k < 30; k++) { const l = H.cget('customers'), r = Array.isArray(l) && l.find(c => c && c.name === 'Demo GC Two'); if (r && r.gcInfo && r.gcInfo.payTerms === 'Net 15') return r.gcInfo; await Q.ev(() => { try { if (window._gcPushAll) window._gcPushAll(); } catch (e) {} }); await sleep(2000); } return null; })();
  ok(!!recCloud, '… saved to the customer record in the cloud', recCloud);
  await qopen('P4'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(20000);
  const c5 = await QS();
  ok(c5.pay && c5.pay.days === 15 && /^Terms: Net 15/.test(c5.terms), 'the customer\'s next job starts Net 15', { terms: c5.terms, pay: c5.pay });
  /* insurance */
  await qopen('I1'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(25000);
  const i1 = await QS();
  ok(i1.amts.join() === '$100,$24,000,$900' && /^Deposit at signing: \$100 · Insurance payment\(s\) due as the insurance company pays .*: \$24,000 · Deductible \(less \$100 deposit\) due at completion: \$900$/.test(i1.tx) && !i1.warn, 'insurance $25,000, deductible $1,000 on file: 100 / 24,000 / 900 (the deposit counts toward the deductible; exempt from the $10,000 rule)', i1);
  await price(8000);
  const i2 = await QS();
  ok(i2.amts.join() === '$100,$7,000,$900', 'insurance $8,000: 100 / 7,000 / 900', i2.amts);
  await qtap('#gc-qe [data-ps-a="add"]');
  const whenOpts = await Q.ev(() => [...document.querySelectorAll('#gc-qe select[data-ps-f="when"]')].pop() ? [...[...document.querySelectorAll('#gc-qe select[data-ps-f="when"]')].pop().options].map(o => o.text) : []);
  ok(whenOpts.includes('When insurance pays') && (await QS()).names.length === 4, '＋ Add payment splits the insurance payments; the when list has "When insurance pays"', whenOpts);
  await Q.ev(() => { const s = [...document.querySelectorAll('#gc-qe select[data-ps-f="when"]')][2]; s.value = 'ins'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(500);
  const i2b = await QS();
  ok(/when the insurance company pays/.test(i2b.tx), 'a split row prints "… when the insurance company pays"', i2b.tx);
  await qopen('I2'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(12000);
  const i3 = await QS();
  ok(i3.need.length === 1 && /Deductible \(enter amount\) due at completion/.test(i3.tx) && /Deductible: none on file/.test(i3.warn) && !/\$900|\$1,000/.test(i3.tx), 'insurance, no deductible on file: the row is flagged "Deductible (enter amount)", nothing guessed', i3);
  await Q.ev(() => { window.__send = []; });
  await qtap('#gc-qe [data-qe="send"]', 900);
  ok(/Deductible/.test((await QS()).msg) && (await Q.ev(() => window.__send.length)) === 0, '… 📤 Send waits until it is filled');
  await qp.fill('#gc-qe input.psneed', '650'); await qp.locator('#gc-qe [data-ps-f="v"][data-i="2"]').press('Tab'); await sleep(500);
  const i4 = await QS();
  ok(!i4.need.length && !i4.warn && /Deductible \(less \$100 deposit\) due at completion: \$650/.test(i4.tx) && i4.amts.join() === '$100,$11,250,$650', 'typed: "Deductible (less $100 deposit)" $650, the insurance payments $11,250', i4);
  /* the paper and the job's draws */
  await qopen('R1'); await qtap('#gc-qe [data-qe-st="q-roof"]', 400); await price(9999);
  await qtap('#gc-qe [data-qe="pv"]', 1200);
  const ph = await Q.ev(() => { const f = document.querySelector('#gc-qe-pv iframe'); return f ? f.srcdoc : ''; });
  const phs = (ph.match(/data-gc-pt-paysched="1">[^<]*/) || [''])[0];
  ok(/Deposit at signing: \$100 · Balance due at the final walkthrough: \$9,899/.test(phs) && !/Net 30/i.test(phs) && !/must add up/.test(ph), 'the preview / PDF prints "Deposit at signing: $100 · Balance due at the final walkthrough: $9,899"', (ph.match(/data-gc-pt-paysched="1">[^<]*/) || [])[0]);
  const dr = await Q.ev(() => { const L = window._gcPayTerms.draws([{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: 100, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, lab: true }], 9999); return L.map(d => d.ms + ':' + d.amount); });
  ok(dr.join() === 'signing:100,finished:9899', 'the draws: signing $100, at completion $9,899', dr);
  const dep = await Q.ev(async () => { const n = window._gcPayTerms.scanDeposits(); await new Promise(r => setTimeout(r, 800)); const l = (window._crm.invoices || []).filter(i => i && i.pid === 'J1'); return { n, inv: l.map(i => ({ amt: i.amt, ids: i.drawIds, st: i.status })) }; });
  ok(dep.inv.length === 1 && Math.abs(dep.inv[0].amt - 100) < 0.005 && (dep.inv[0].ids || []).join() === 'd1', 'a won job on this schedule: the deposit invoice draft is $100', dep);
  const wk = await Q.ev(async () => { const p = window._crm.projects.find(x => x.id === 'J1'), n = window._gcPayTerms.walkNote(p); let sheet = null; try { if (window._gcA8 && window._gcA8.wt && window._gcA8.wt.open) { window._gcA8.wt.open('J1'); await new Promise(r => setTimeout(r, 900)); const w = document.querySelector('[data-ps-walk]'); sheet = w ? w.textContent : ''; } } catch (e) { sheet = 'ERR ' + e.message; } return { n: n.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), sheet }; });
  const mid = async () => { await Q.ev(() => { document.querySelectorAll('#_gcJobDash,#gc-qe,#gc-qe-pv,.gc-a8-ov').forEach(o => o.remove()); window._gcJobDashboard('J2'); }); await H.waitFor(Q, () => !!document.getElementById('_gcJobDash'), null, 15000); await sleep(1500); return Q.ev(() => { const e = document.querySelector('#_gcJobDash [data-ps-mid]'); return e ? { t: e.textContent, vis: e.getClientRects().length > 0 } : null; }); };
  const m1 = await mid();
  const j2inv = await Q.ev(() => (window._crm.invoices || []).filter(i => i && i.pid === 'J2').map(i => i.id + ':' + (i.drawIds || []).join('+') + ':' + i.amt));
  ok(j2inv.join() === 'INVJ2D1:d1:2000,INVJ2D2:d2:8000', 'draw #1 already invoiced → draw #2 has its own invoice ($8,000, no catch-up bundle)', j2inv);
  ok(m1 && m1.vis && /^💵 Mid-job walkthrough: ask for draw #2 — \$8,000 \(due within 15 days\)/.test(m1.t) && /nothing is sent to the customer/.test(m1.t), 'a home of $10,000+: the 40% draw\'s invoice exists, not paid → the PM\'s job page: "Mid-job walkthrough: ask for draw #2 — $8,000 (due within 15 days)"', m1);
  await Q.ev(() => document.querySelector('#_gcJobDash [data-ps-mid]').scrollIntoView({ block: 'center' })); await sleep(300);
  await qp.screenshot({ path: path.join(SHOTS, 'estpayfix_mid_draw_pm_iphone.png') });
  ok((await Q.ev(() => window._gcPayTerms.walkNote(window._crm.projects.find(x => x.id === 'J2')))) === '', '… and not on the Final walkthrough sheet (too late there)');
  { const cl = H.cget('invoices'); if (Array.isArray(cl)) H.cset('invoices', cl.map(i => i && i.pid === 'J2' && (i.drawIds || []).includes('d2') ? Object.assign({}, i, { status: 'paid', paidAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : i)); }   /* paid in the office (the cloud too) */
  await Q.ev(() => { const f = l => (l || []).map(i => i && i.pid === 'J2' && (i.drawIds || []).includes('d2') ? Object.assign({}, i, { status: 'paid', paidAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : i); window._crm.invoices = f(window._crm.invoices); if (window._setInvoices) window._setInvoices(f); });
  await H.waitFor(Q, () => (window._crm.invoices || []).filter(i => i && i.pid === 'J2' && (i.drawIds || []).includes('d2')).every(i => i.status === 'paid'), null, 10000);
  const m2 = await mid();
  ok(!m2, 'paid → the reminder is gone', m2 && await Q.ev(() => ({ inv: (window._crm.invoices || []).filter(i => i && i.pid === 'J2').map(i => i.id + ':' + i.status + ':' + (i.drawIds || []).join('+')), note: window._gcPayTerms.midNote(window._crm.projects.find(x => x.id === 'J2')).slice(0, 60) })));
  const m3 = await Q.ev(() => { window._crm.invoices = (window._crm.invoices || []).map(i => i && i.id === 'INVJ2D2' ? Object.assign({}, i, { status: 'draft', paidAt: '' }) : i); const p = Object.assign({}, window._crm.projects.find(x => x.id === 'J2'), { pm: 'Someone Else' }); return window._gcPayTerms.midNote(p); });
  ok(m3 === '', 'only the job\'s own PM sees it', m3);
  /* owner 12/10: one progress change → ONE invoice for every draw it makes due; a later change joins the unsent draft */
  const drag = async (pid, v) => (await qp.keyboard.press('Shift'), Q.ev(([pid, v]) => { window._gcSetProjectPct(pid, v); }, [pid, v]).then(() => sleep(1200)));   /* a real key press first: only a person's own move is billed at once (PAYTERMS2) */
  const invs = pid => Q.ev(pid => (window._crm.invoices || []).filter(i => i && i.pid === pid && (i.drawIds || []).length).map(i => ({ id: i.id, ids: i.drawIds.join('+'), amt: i.amt, lines: (i.drawLines || []).map(l => l.desc + ' = ' + l.amt), st: i.status })), pid);
  await drag('H1', 100);
  const h1 = await invs('H1');
  ok(h1.length === 1 && h1[0].ids === 'd1+d2+d3' && h1[0].amt === 20000 && h1[0].lines.length === 3 && h1[0].lines.every(l => /\S+ = \d/.test(l)), 'drag 0 → 100 on a $20,000 home: ONE invoice, 3 labelled lines, $20,000', h1);
  await drag('H2', 60);
  const h2a = await invs('H2');
  ok(h2a.length === 1 && h2a[0].ids === 'd1+d2' && h2a[0].amt === 10000, 'drag 0 → 60: one invoice (deposit + draw #2), $10,000', h2a);
  const mn = await Q.ev(() => window._gcPayTerms.midNote(window._crm.projects.find(x => x.id === 'H2')).replace(/<[^>]+>/g, ' '));
  ok(/ask for draw #2 — \$8,000/.test(mn), '… the draw #2 reminder follows the invoice that holds draw #2', mn.slice(0, 120));
  await drag('H2', 100);
  const h2b = await invs('H2');
  ok(h2b.length === 2 && h2b.some(i => i.id === h2a[0].id && i.ids === 'd1+d2' && i.amt === 10000) && h2b.some(i => i.ids === 'd3' && i.amt === 10000), '… then 60 → 100: the first invoice is on its way to the portal (2 minutes to undo) so it is left alone, and the final draw is billed ($10,000)', h2b);
  await drag('H3', 60);
  await Q.ev(() => { const f = l => (l || []).map(i => i && i.pid === 'H3' && (i.drawIds || []).length ? Object.assign({}, i, { status: 'sent', sentAt: new Date().toISOString() }) : i); window._crm.invoices = f(window._crm.invoices); if (window._setInvoices) window._setInvoices(f); });
  await sleep(600);
  await drag('H3', 100);
  const h3 = await invs('H3');
  ok(h3.length === 2 && h3.some(i => i.ids === 'd1+d2' && i.st === 'sent' && i.amt === 10000) && h3.some(i => i.ids === 'd3' && i.amt === 10000), 'the same with the first invoice SENT: it is left alone; the final draw is a second invoice', h3);
  const old = await Q.ev(() => { const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id), P = window._gcPropTerms; return [P.state(E('EVOLD1')).plan, P.state(E('EVOLD2')).plan].map(pl => window._gcPayTerms.text(window._gcPayTerms.calc(pl.rows, pl.total))); });
  ok(/^Deposit at signing: \$100 · 50% at the agreed halfway mark: \$5,900 \(\$6,000 less the \$100 deposit\) · 50% at final completion: \$6,000$/.test(old[0]) && /^Deposit at signing: \$100 · 50%/.test(old[1]), 'estimates saved before keep their schedules (saved rows; one saved without rows keeps the old default)', old);
  ok(!Q.errs.length, 'no page errors', Q.errs.slice(0, 3));
  await Q.close(); CS.length = 0;

  console.log('C. the job page by role (iPhone)');
  const jobPage = async (A) => {
    await A.ev(() => { document.querySelectorAll('#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('P2'); });
    await H.waitFor(A, () => { const d = document.getElementById('_gcJobDash'); return d && d.querySelector('.gcfp-grid[data-fm-kind]'); }, null, 15000);
    await sleep(2500);
    return A.ev(() => { const d = document.getElementById('_gcJobDash'), vis = e => e.getClientRects().length > 0;
      return { simple: document.documentElement.classList.contains('gc-fs-pm'), main: [...d.querySelectorAll('.gc-fs-jm [data-fs-j]')].filter(vis).map(b => b.getAttribute('data-fs-j')),
        grid: [...d.querySelectorAll('.gcfp-grid > button')].filter(vis).map(b => b.innerText.replace(/\s+/g, ' ').trim()), more: !!d.querySelector('[data-fs-j="more"]') }; });
  };
  world();
  const AD = await phone('ADMIN', ADM); CS.push(AD);
  const ja = await jobPage(AD);
  ok(!ja.simple && ja.grid.length >= 16, 'Admin: the full grid (every tile, no simple page)', ja);
  await AD.page().screenshot({ path: path.join(SHOTS, 'estpayfix_job_admin_iphone.png') });
  await AD.close(); CS.length = 0;
  for (const [role, title] of [['Project Manager', 'Roofing manager'], ['Assistant Project Manager', ''], ['Roofing PM', '']]) {
    world(role, title);
    const P = await phone('PM ' + role, PM); CS.push(P);
    const jp = await jobPage(P);
    ok(jp.simple && jp.main.join() === (/Assistant/.test(role) ? 'update,photos,receipt,sched,msg,docs,punch' : 'update,photos,receipt,sched,msg,co,docs,punch,portal,auto') && jp.more && jp.grid.length === 0, role + (title ? ' (' + title + ')' : '') + ': the simple PM page — 8 buttons + Customer portal · Automations, the rest under ➕ More', jp);
    if (role === 'Project Manager') {
      await P.page().screenshot({ path: path.join(SHOTS, 'estpayfix_job_pm_iphone.png') });
      await P.ev(() => document.querySelector('#_gcJobDash [data-fs-j="more"]').click()); await sleep(800);
      const more = await P.ev(() => [...document.querySelectorAll('#_gcJobDash .gcfp-grid > button')].filter(b => b.getClientRects().length).map(b => b.innerText.replace(/\s+/g, ' ').trim()));
      ok(more.length >= 8 && more.some(t => /Pay apps/.test(t)) && more.some(t => /Safety/.test(t)), '➕ More for this job: the other tiles are still there (nothing removed)', more);
    }
    await P.close(); CS.length = 0;
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const A of CS) { try { await A.close(); } catch (e) {} }
console.log(`ESTPAYFIX ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
