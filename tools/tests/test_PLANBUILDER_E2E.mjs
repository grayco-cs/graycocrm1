// test_PLANBUILDER_E2E.mjs <build-dir> [shots-dir] — PlanBuilder, the estimating tool, end to end in a real browser
// (owner 12/6: "the plan builder hasn't worked, it needs tested bad"). Offline harness: made-up people, jobs, plans and
// prices; every cloud call, function call, mail and text is answered on this computer; nothing leaves it.
//   A. PlanBuilder on its own, desktop 1440 px, as the estimator, behind its sign-in:
//      1. the sign-in gate is up and a wrong password is refused; the right one opens PlanBuilder;
//      2. a 2-sheet plan set (cover A0.0 + floor plan A1.0 at 1/4" = 1'-0", 56' x 32', drawn here) → the plan-set reader
//         finds both sheets, knows A1.0 is the floor plan and reads its scale (1/4"); Build → the walls and rooms, the floor
//         area within 4 % of the plan's;
//      3. every view button (2D / Split / 3D / Studio / Estimate) switches the view; no freeze of 2 s or more;
//      4. the 📏 measure tool: two clicks along the 56' wall read 56';
//      5. the estimate: starting-catalog prices are placeholders, so a line with no price of a person's own says
//         "price needed" and adds $0 (never a made-up number); a price typed in 📦 Catalog prices the floor line and the
//         estimate total is above $0, with no NaN / undefined anywhere;
//      6. Projects, Catalog, Renditions, Export (CSV) and File → Save to computer each answer; the job survives a reload.
//   B. the CRM's 📐 PlanBuilder tab on job P1, as the estimator:
//      7. the plan is tied to job P1; the one-page 40' x 30' plan (no scale, no dimensions) is read as a picture: Create
//         with only the guessed size → it warns (nothing built); the width typed (40') → ~1,200 sq ft, still tied to P1;
//      8. a Rate Book price linked → the estimate goes to the Estimate Builder (estimate est_pb_<plan> on P1, the same
//         total, lines priced, no NaN); "Open in the Estimate Builder" answers;
//      9. 🏗 Scope to the sub bid portal → the scope (no prices, no "$") goes on the job's PRIVATE sub bid job (one
//         bid-inbox call, op portal, mode private); nobody is contacted (no mail / text function is called);
//     10. reload the CRM, open the tab again → the same plan, the same area, still tied.
//   C. the bid portal's plan link (?plan=<file>&bp=&name=&job=P1): the plan-set viewer opens, the plan is tied to P1, and
//      "Use this page" opens the page in the plan-set reader (with its vector reading, not a flat picture).
//   D. iPhone 13 (390 px), as an admin: no sideways scroll on the plan, the estimate or the top bar; every top-bar button
//      is on screen and answers a tap; the measure tool answers taps; customer view turns on and off; the job survives a
//      reload.
//   E. on every page: no page errors, no blocking pop-ups (alert / confirm / prompt).
import { press, reveal } from './pbframe_press.mjs'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.'), shots = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 200) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/dev/shm', 'pbe2e-'));
const shot = async (A, n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await A.page().screenshot({ path: path.join(shots, n + '.png') }).catch(() => {}); } };

/* ── the plans, drawn here (never committed) ── */
const G = await import(pathToFileURL(path.join(build, 'planbuilder/tests/plangen.mjs')).href);
const HOUSE = path.join(TMP, 'demo-house-plans.pdf');
fs.writeFileSync(HOUSE, G.houseOne().bytes);
const P40 = path.join(build, 'planbuilder/tests/fixtures/plan-40x30.pdf');

/* freezes: a gap of 2 s or more between animation frames, in every frame of the page */
const WATCH = `window.__gaps=[];(function(){let last=performance.now();function f(){const n=performance.now();if(n-last>=2000&&document.visibilityState==='visible')window.__gaps.push(Math.round(n-last)+'ms '+(window.__step||''));last=n;requestAnimationFrame(f)}requestAnimationFrame(f)})();`;
const NOPICKER = `try{delete window.showSaveFilePicker;window.showSaveFilePicker=undefined}catch(e){}`;   // a browser with no save picker (an iPhone): Save downloads the file
const step = (fr, n) => fr.evaluate(x => { window.__step = x; }, n).catch(() => {});
const allGaps = fr => fr.evaluate(() => window.__gaps || []).catch(() => []);
// A gap while the 3D is first drawn is the shader compile of this test machine's software GPU (no graphics card): it is
// timed and printed, not judged. Every other step (reading, catalog, estimate, CRM, menus) must never freeze.
const gaps = async fr => (await allGaps(fr)).filter(g => !/ 3D/.test(g));
const gaps3D = async (fr, where) => { const g = (await allGaps(fr)).filter(g => / 3D/.test(g)); if (g.length) console.log('    (' + where + ': first 3D draws on the software GPU: ' + g.join(', ') + ')'); };
const docOver = fr => fr.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const est = fr => fr.evaluate(() => { const t = document.querySelector('#est-pane').innerText; return { nan: /NaN|undefined|Infinity/.test(t), grand: PlanBuilder.takeoffNow().totals.grand, lines: PlanBuilder.takeoffNow().lines.length, need: /price needed/i.test(t), text: t.slice(0, 600) }; });
const ft = s => { const m = /Measured:\s*(\d+)'(?:\s*-?\s*(\d+(?:\.\d+)?)")?/.exec(s || ''); return m ? +m[1] + (m[2] ? +m[2] / 12 : 0) : NaN; };

function world() {
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Demo Owner One', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo Owner Two', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Demo Client A', address: '1 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) }]);
  H.cset('leads', [{ id: 'L1', name: 'Demo Bid Lead', phone: '9015550101', stage: 'New Lead', status: 'new', pm: 'Demo PM', source: 'Website', createdAt: ago(1), updatedAt: ago(1) }]);
  H.cset('__est__gc_rates_v3', JSON.stringify([
    { id: 'r1', desc: 'LVP plank natural oak', cost: 3.1, unit: 'per SF', cat: 'Flooring', type: 'material', supplier: 'Demo Supply' },
    { id: 'r2', desc: 'LVP install labor', cost: 1.5, unit: 'per SF', cat: 'Flooring', type: 'labor', supplier: 'Demo Labor Rate' }]));
}
const MAILFN = /mail|sms|text|twilio|resend|notify|send-?email/i;
H.onFn('bid-inbox', ({ body }) => (body && body.op === 'portal') ? { ok: true, jobId: 'SB-DEMO-1', state: 'private', visibility: 'private', at: new Date().toISOString() } : { ok: true, items: [], list: [] });

/* PlanBuilder on its own, behind its sign-in */
async function standalone(opt, url) {
  const A = await H.computer('pb', Object.assign({ build, init: [`try{localStorage.setItem('pb.forceGate','1')}catch(e){}`, WATCH, NOPICKER] }, opt));
  const p = A.page(); p.setDefaultTimeout(90000);
  A.downloads = []; p.on('download', d => A.downloads.push(d.suggestedFilename()));
  await p.goto('http://app.local/planbuilder/' + (url || ''), { waitUntil: 'domcontentloaded' });
  return A;
}
async function gateIn(A, email) {
  const p = A.page();
  await p.waitForSelector('#gate-email', { timeout: 30000 });
  await p.fill('#gate-email', email); await p.fill('#gate-pw', 'pw'); await p.click('.gate-go');
  return p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan && !document.querySelector('#pb-gate'), null, { timeout: 60000 }).then(() => true, () => false);
}
/* a tap / click on what is really on screen there (not a script click): proves the button can be reached */
async function tap(A, sel, fr) {
  fr = fr || A.page();
  const b = await fr.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, hit: !!hit && (hit === e || e.contains(hit)), on: r.width > 0 && r.right <= innerWidth + 1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.top >= -1 }; }, sel);
  if (!b || !b.hit || !b.on) return b || { missing: true };
  if (fr === A.page()) { if (A.mobile) await A.page().touchscreen.tap(b.x, b.y); else await A.page().mouse.click(b.x, b.y); }
  else await fr.click(sel);
  return b;
}
async function measure(A, fr, x0, x1, y, touch) {
  await fr.evaluate(() => document.querySelector('[data-tool="measure"]').click());
  await fr.evaluate(() => { window.__pe = []; if (!window.__peOn) { window.__peOn = 1; ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click'].forEach(n => document.addEventListener(n, e => window.__pe.push(n + ':' + (e.pointerId || '') + (e.isPrimary ? 'p' : '') + '>' + ((e.target && (e.target.id || e.target.className)) || '').toString().slice(0, 20)), true)); } });
  const hits = [];
  for (const x of [x0, x1]) {   // where the end is on screen now (the page may move after a tap)
    const q = await fr.evaluate(([x, y]) => { const P = PlanBuilder.plan, r = P.cv.getBoundingClientRect(), s = P.toScreen({ x, y }), q = { x: r.left + s.x, y: r.top + s.y }; const e = document.elementFromPoint(q.x, q.y); q.hit = e ? (e.id || String(e.className) || e.tagName) : null; q.sy = Math.round(scrollY); return q; }, [x, y]);
    hits.push(q.hit + '@' + Math.round(q.y) + '/' + q.sy);
    if (touch) await A.page().touchscreen.tap(q.x, q.y); else await A.page().mouse.click(q.x, q.y);
    await sleep(450);
  }
  const st = await fr.evaluate(() => document.querySelector('#status').innerText);
  const dbg = /Measured/.test(st) ? '' : ' [' + hits.join(', ') + ' | ' + (await fr.evaluate(() => window.__pe.join(' '))) + ']';
  await fr.evaluate(() => document.querySelector('[data-tool="select"]').click());
  return st + dbg;
}
const extent = fr => fr.evaluate(() => { const W = PlanBuilder.level.walls; const xs = W.flatMap(w => [w.a.x, w.b.x]), ys = W.flatMap(w => [w.a.y, w.b.y]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });

const ALL = [];
// PBE2E_PART=ABCD (default: every part) — to run one part while fixing it; the pass mark is every part
const PARTS = process.env.PBE2E_PART || 'ABCD', part = x => PARTS.includes(x);
let A, p, fr, B7 = {};
try {
  world();
  /* ══ A. on its own, desktop, the estimator ══ */
  if (part('A')) {
  console.log('A. PlanBuilder on its own — desktop, estimator');
  A = await standalone({});
  ALL.push(A);
  p = A.page();
  await p.waitForSelector('#gate-email', { timeout: 30000 });
  ok(await A.ev(() => !!document.querySelector('#pb-gate')), 'A1. the sign-in gate is up before anyone signs in');
  await p.fill('#gate-email', mail('u-sbiffle')); await p.fill('#gate-pw', 'not-the-password'); await p.click('.gate-go');
  await p.waitForFunction(() => (document.querySelector('#pb-gate .gate-msg') || {}).textContent, null, { timeout: 20000 }).catch(() => {});
  ok(await A.ev(() => !!document.querySelector('#pb-gate') && !!document.querySelector('#pb-gate .gate-msg').textContent.trim()), 'A1. a wrong password is refused, with a message', await A.ev(() => (document.querySelector('#pb-gate .gate-msg') || {}).textContent));
  ok(await gateIn(A, mail('u-sbiffle')), 'A1. the estimator signs in and PlanBuilder opens');
  await shot(A, 'e2e-A1-open');

  // 2. the plan set
  await A.ev(() => document.querySelector('[data-view="plan"]').click());
  /* PlanBuilder's simple start page (owner 12/15, commit 44e21d27) opens first and sits over the tool panel: a person taps 📄 Upload plans there */
  const easy = await A.ev(() => { const b = document.querySelector('#pbe-start [data-go="upload"]'); if (b) { b.click(); return true; } return false; });
  ok(easy || (await tap(A, '#btn-import')).hit, 'A2. ⤒ Import answers' + (easy ? ' (📄 Upload plans on the start page)' : ''));
  await step(p, 'reading the set');
  await p.setInputFiles('#imp-file', HOUSE);
  await p.waitForSelector('#ps-build', { timeout: 60000 });
  await p.waitForFunction(() => window.__pbPlanSet && window.__pbPlanSet.done, null, { timeout: 180000 });
  const S = await A.ev(() => window.__pbPlanSet.sheets.map(s => ({ n: s.number, kind: s.kind, ft: s.scale && s.scale.ftPerPt, label: s.scale && s.scale.label })));
  const fp = S.find(s => s.n === 'A1.0');
  ok(S.length === 2 && !!S.find(s => s.n === 'A0.0') && !!fp, 'A2. the reader finds both sheets (A0.0, A1.0)', S);
  ok(fp && fp.kind === 'plan', 'A2. A1.0 is known as the floor plan', fp);
  ok(fp && Math.abs(fp.ft * 18 - 1) < 0.01, 'A2. the scale is read: 1/4" = 1\'-0" (1 ft = 18 pt)', fp);
  await shot(A, 'e2e-A2-planset');
  await step(p, 'build + 3D');
  await A.ev(() => document.querySelector('#ps-build').click());
  await p.waitForFunction(() => !document.querySelector('#ps-build'), null, { timeout: 120000 }).catch(() => {});
  await sleep(1500);
  const B1 = await A.ev(() => ({ walls: PlanBuilder.level.walls.length, rooms: PlanBuilder.level.rooms.map(r => r.name), area: PlanBuilder.takeoffNow().summary.floorArea }));
  ok(B1.walls >= 11, 'A2. Build makes the walls', B1.walls);
  ok(['LIVING ROOM', 'KITCHEN', 'MASTER BEDROOM', 'BATH'].every(n => B1.rooms.some(r => r.toUpperCase() === n)) && B1.rooms.length >= 8, 'A2. …and the rooms, with their names', B1.rooms);
  ok(Math.abs(B1.area - 1792) / 1792 < 0.04, 'A2. the floor area is the plan\'s (56\' x 32\' = 1,792 sq ft, within 4 %)', Math.round(B1.area));
  await shot(A, 'e2e-A2-built');

  // 3. every view
  for (const v of ['split', '3d', 'studio', 'estimate', 'plan']) {
    await step(p, 'view ' + v + (/3d|studio|split/.test(v) ? ' 3D' : ''));
    await A.ev(x => document.querySelector(`[data-view="${x}"]`).click(), v);
    await p.waitForFunction(x => PlanBuilder.view === x, v, { timeout: 30000 }).catch(() => {});
    await sleep(1200);
    ok(await A.ev(() => PlanBuilder.view) === v, 'A3. the ' + v + ' view button switches the view');
  }
  ok((await gaps(p)).length === 0, 'A3. no freeze of 2 s or more (reading the set, the 2D plan, the estimate)', await gaps(p));
  await gaps3D(p, 'A');

  // 4. measure
  await step(p, 'after the views');
  await A.ev(() => { const b = document.querySelector('#pbe-setup [data-later]'); if (b) b.click(); });   /* the setup questions sheet (owner 12/15, 44e21d27) pops up after a build: 'Answer later' */
  const X = await extent(p);
  const m1 = await measure(A, p, X.x0, X.x1, X.y0, false);
  ok(Math.abs(ft(m1) - (X.x1 - X.x0)) < 0.1 && Math.abs(X.x1 - X.x0 - 56) < 1, 'A4. 📏 measure along the long wall reads ~56\'', m1);

  // 5. the estimate
  await A.ev(() => document.querySelector('[data-view="estimate"]').click()); await sleep(1500);
  const E0 = await est(p);
  ok(E0.lines > 0 && !E0.nan, 'A5. the estimate has lines and no NaN / undefined', E0.lines);
  ok(E0.need && E0.grand === 0, 'A5. starting-catalog prices are placeholders: "price needed", $0 — no made-up number', { grand: E0.grand });
  const floor = await A.ev(() => { const l = PlanBuilder.takeoffNow().lines.find(l => l.category === 'flooring' && l.unit === 'SF' && l.qty > 0); return l && { id: l.productId, name: (PlanBuilder.catalog.find(p => p.id === l.productId) || {}).name, qty: l.qty }; });
  ok(!!floor, 'A5. a floor line is taken off', floor);
  await A.ev(() => { const b = document.querySelector('#pbe-setup [data-later]'); if (b) b.click(); });   /* the setup questions sheet (owner 12/15, 44e21d27) pops up after a build: 'Answer later' */
  await reveal(p, '#btn-catalog'); ok((await tap(A, '#btn-catalog')).hit, 'A5. 📦 Catalog answers');
  await p.waitForSelector('.cat-table tbody tr', { timeout: 20000 });
  await p.fill('#modal input[type="search"]', floor.name);
  await sleep(500);
  const rowIdx = await A.ev(n => [...document.querySelectorAll('#modal .cat-table tbody tr')].findIndex(tr => { const i = tr.querySelector('td:nth-child(2) input'); return i && i.value === n; }), floor.name);
  ok(rowIdx >= 0, 'A5. the floor product is found in the catalog', floor.name);
  const priceIn = `#modal .cat-table tbody tr:nth-child(${rowIdx + 1}) td.num input[type="number"]`;
  await p.fill(priceIn, '4.25'); await p.press(priceIn, 'Tab'); await sleep(800);
  await A.ev(() => PlanBuilder.closeModal());
  await sleep(1200);
  const E1 = await est(p);
  const fl = await A.ev(id => PlanBuilder.takeoffNow().lines.find(l => l.productId === id), floor.id);
  ok(fl && fl.price === 4.25 && Math.abs(fl.material - fl.qty * 4.25) < 0.02, 'A5. the typed price prices the floor line (qty × $4.25)', fl && { qty: fl.qty, price: fl.price, material: fl.material });
  ok(E1.grand > 0 && !E1.nan && Number.isFinite(E1.grand), 'A5. the estimate total is above $0, no NaN', E1.grand);
  ok(await A.ev(() => PlanBuilder.takeoffNow().lines.filter(l => l.labor > 0).every(l => { const p = PlanBuilder.catalog.find(x => x.id === l.productId); return p && p.own && p.own.labor; })), 'A5. no labor is invented: only labor a person typed is priced');
  await shot(A, 'e2e-A5-estimate');

  // 6. the menus
  await A.ev(() => document.querySelector('[data-view="plan"]').click());
  for (const [sel, h] of [['#btn-projects', /Jobs|Projects/i], ['#btn-rend', /Rendition/i]]) {
    await reveal(p, sel); const t = await tap(A, sel); await sleep(1200);   /* patch PBSIMPLE: from More */
    const head = await A.ev(() => !document.querySelector('#modal').hidden && (document.querySelector('#modal h2') || {}).textContent || '');
    ok(t.hit && h.test(head), 'A6. ' + sel + ' opens its window', head);
    await A.ev(() => PlanBuilder.closeModal());
  }
  await press(p, '[data-exp="csv"]'); await sleep(1500);
  ok(A.downloads.some(f => /\.csv$/.test(f)), 'A6. Export → estimate CSV downloads', A.downloads);
  await press(p, '[data-file="save"]'); await sleep(1500);
  ok(A.downloads.some(f => /\.json$/.test(f)), 'A6. File → Save to computer downloads the job', A.downloads);
  const before = await A.ev(() => ({ id: PlanBuilder.project.id, walls: PlanBuilder.level.walls.length, grand: Math.round(PlanBuilder.takeoffNow().totals.grand) }));
  await sleep(1200);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan, null, { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  const after = await A.ev(() => ({ id: PlanBuilder.project.id, walls: PlanBuilder.level.walls.length, grand: Math.round(PlanBuilder.takeoffNow().totals.grand) }));
  ok(JSON.stringify(before) === JSON.stringify(after), 'A6. after a reload the same job is open: walls and price kept', { before, after });
  ok(A.errs.length === 0, 'A. no page errors', A.errs);
  ok(A.dialogs.length === 0, 'A. no blocking pop-ups', A.dialogs);
  await A.close();
  }

  /* ══ B. the CRM's 📐 tab, job P1, the estimator ══ */
  if (part('B')) {
  console.log('B. the CRM 📐 PlanBuilder tab — job P1, estimator');
  world();
  A = await H.computer('crm', { build, init: [WATCH] });
  ALL.push(A);
  p = A.page(); p.setDefaultTimeout(90000);
  ok(await H.signIn(A, mail('u-sbiffle'), 30000), 'B. the estimator signs in to the CRM');
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 1 && window._gcPBEST && window._gcPBEST.savePlan && window._gcSubBidScope), null, 90000);
  await sleep(3000);
  const openTab = async () => {
    await A.ev(() => { sessionStorage.setItem('grayco_openpid', 'P1'); window._setView('planbuilder'); });
    let fr = null;
    for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = p.frames().find(f => /\/planbuilder\//.test(f.url())); }
    if (fr) await fr.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.ebSend && PlanBuilder.project.crmJob, null, { timeout: 60000 }).catch(() => {});
    await sleep(2500);
    return fr;
  };
  fr = await openTab();
  ok(!!fr && await fr.evaluate(() => (PlanBuilder.project.crmJob || {}).pid) === 'P1', 'B7. the 📐 tab opens PlanBuilder tied to job P1');
  await fr.evaluate(() => document.querySelector('#btn-import').click());
  await fr.setInputFiles('#imp-file', P40);
  await fr.waitForSelector('#imp-work:not([hidden])', { timeout: 30000 });
  await sleep(1500);
  const w0 = await fr.evaluate(() => PlanBuilder.level.walls.length);
  await fr.evaluate(() => document.querySelector('#imp-go').click()); await sleep(1200);
  const warn = await fr.evaluate(() => document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').innerText);
  ok(/only a guess/i.test(warn) && await fr.evaluate(() => !!document.querySelector('#imp-go')) && await fr.evaluate(() => PlanBuilder.level.walls.length) === w0, 'B7. Create with only the guessed size warns first and builds nothing', warn);
  await fr.fill('#imp-width', "40'"); await sleep(700);
  await step(fr, 'create + 3D');
  await fr.evaluate(() => document.querySelector('#imp-go').click());
  await fr.waitForFunction(() => !document.querySelector('#imp-go') && PlanBuilder.level.walls.length > 0, null, { timeout: 60000 }).catch(() => {});
  await sleep(2000);
  await step(fr, 'estimate');
  B7 = await fr.evaluate(() => ({ area: PlanBuilder.takeoffNow().summary.floorArea, pid: (PlanBuilder.project.crmJob || {}).pid, id: PlanBuilder.project.id }));
  ok(Math.abs(B7.area - 1200) / 1200 < 0.05, 'B7. typed 40\' wide → the floor area is ~1,200 sq ft (within 5 %)', Math.round(B7.area));
  ok(B7.pid === 'P1', 'B7. the imported plan is still tied to job P1');
  await shot(A, 'e2e-B7-crm-tab');

  // 8. to the Estimate Builder
  const link = await fr.evaluate(async () => {
    const A = PlanBuilder; await A.crmSync(true);
    const l = A.takeoffNow().lines.find(l => l.category === 'flooring' && l.unit === 'SF' && l.qty > 0); const p = l && A.catalog.find(x => x.id === l.productId);
    if (!p) return null;
    p.crm = { mat: { key: 'rb:lvp plank natural oak|per sf' }, lab: { key: 'rb:lvp install labor|per sf' } }; A.saveCat(); await A.crmSync(true);
    return { id: p.id, price: p.price, labor: p.labor };
  });
  ok(link && link.price === 3.1 && link.labor === 1.5, 'B8. a floor product linked to the Rate Book takes its material and labor prices', link);
  await fr.evaluate(() => PlanBuilder.setView('estimate')); await sleep(2000);
  /* patch PLANPIC: a plan read from a picture waits for a person, like every sheet: say the walls and the openings were checked, with the buttons on the screen */
  ok(await fr.evaluate(() => !!document.querySelector('#est-pane [data-walls] button') && !PlanBuilder.takeoffNow().lines.some(l => l.qty > 0 && !l.held && !l.measure && /wall|floor|roof/i.test(l.name || ''))), 'B8. a plan read from a picture: no wall, floor or roof amount until somebody checked its walls');
  await fr.click('#est-pane [data-walls] button', { timeout: 15000 }); await sleep(600);
  if (await fr.$('#est-pane [data-opens] button')) { await fr.click('#est-pane [data-opens] button', { timeout: 15000 }); await sleep(600); }
  ok((await tap(A, '#eb-send', fr)).hit, 'B8. "Send to the Estimate Builder" answers');
  await sleep(3000);
  const E8 = await fr.evaluate(() => ({ grand: PlanBuilder.takeoffNow().totals.grand, nan: /NaN|undefined/.test(document.querySelector('#est-pane').innerText) }));
  const CE = await A.ev(id => window.storage.get('gc_ests_v2').then(a => { const e = (JSON.parse(a && a.value || '[]')).find(e => e.id === id); return e ? { pid: e.pid, total: e.totalCharge, lines: e.lines.length, nan: /NaN/.test(JSON.stringify(e)) } : null; }), 'est_pb_' + B7.id);
  ok(!!CE && CE.pid === 'P1' && CE.lines > 0, 'B8. the estimate is in the Estimate Builder on job P1', CE);
  ok(!!CE && E8.grand > 0 && Math.abs(CE.total - E8.grand) < 0.02 && !CE.nan && !E8.nan, 'B8. …with the same total as PlanBuilder (above $0, no NaN)', { pb: E8.grand, eb: CE && CE.total });
  ok((await tap(A, '#eb-open', fr)).hit, 'B8. "Open in the Estimate Builder" answers');
  await sleep(3000);
  ok(await A.ev(() => !!(window._gcPBEST.ebReady && window._gcPBEST.ebReady())), 'B8. …and the Estimate Builder opens');
  await shot(A, 'e2e-B8-estimate-builder');

  // 9. the scope → the private sub bid job
  await reveal(fr, '#btn-pbm-eb'); ok((await tap(A, '#btn-pbm-eb', fr)).hit, 'B8. PlanBuilder\'s 📋 Estimate Builder button closes the builder again');
  await sleep(1500);
  ok(await A.ev(() => { const o = document.getElementById('gc-est-overlay'); return !(o && o.classList.contains('gc-pbm-over')); }), 'B8. …and PlanBuilder is back on top, as it was');
  await fr.evaluate(() => PlanBuilder.setView('estimate')); await sleep(1500);
  const n0 = A.fn.length;
  ok((await tap(A, '#eb-scope', fr)).hit, 'B9. 🏗 Scope to the sub bid portal answers');
  await sleep(3000);
  const calls = A.fn.slice(n0), bi = calls.filter(c => c.name === 'bid-inbox' && c.body && c.body.op === 'portal');
  ok(bi.length === 1 && bi[0].body.mode === 'private' && /floor|LVP|plank|wall/i.test(bi[0].body.scope || ''), 'B9. one bid-inbox call puts the scope on the job\'s PRIVATE sub bid job', bi.map(c => ({ op: c.body.op, mode: c.body.mode, scope: String(c.body.scope).slice(0, 160) })));
  ok(bi.length === 1 && !/\$/.test(bi[0].body.scope), 'B9. the scope has no prices');
  ok(!calls.some(c => MAILFN.test(c.name)), 'B9. nobody is contacted: no mail or text function is called', calls.map(c => c.name));
  ok(/Nothing was sent to anyone/.test(await fr.evaluate(() => document.querySelector('#toast').innerText)), 'B9. PlanBuilder says so');

  // 10. reload and reopen
  await sleep(2500);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(A, () => !!(window._crm && window._gcPBEST && window._gcPBEST.savePlan), null, 90000);
  await sleep(3000);
  fr = await openTab();
  const B10 = fr && await fr.evaluate(() => ({ id: PlanBuilder.project.id, area: PlanBuilder.takeoffNow().summary.floorArea, pid: (PlanBuilder.project.crmJob || {}).pid }));
  ok(!!B10 && B10.id === B7.id && Math.abs(B10.area - B7.area) < 1 && B10.pid === 'P1', 'B10. after a CRM reload the tab reopens the same plan, same area, tied to P1', B10);
  ok((await gaps(p)).length === 0 && (fr ? (await gaps(fr)).length === 0 : true), 'B. no freeze of 2 s or more (the CRM page and PlanBuilder in it)', [await gaps(p), fr && await gaps(fr)]);
  if (fr) await gaps3D(fr, 'B');
  ok(A.errs.length === 0, 'B. no page errors', A.errs);
  ok(A.dialogs.length === 0, 'B. no blocking pop-ups', A.dialogs);
  await A.close();
  }

  /* ══ C. the bid portal's plan link ══ */
  if (part('C')) {
  console.log('C. the bid portal plan link (?plan=…&job=P1)');
  world();
  A = await standalone({}, '?plan=' + encodeURIComponent('/planbuilder/tests/fixtures/plan-3pages.pdf') + '&bp=BP1&name=Demo%20plans.pdf&job=P1');
  ALL.push(A);
  p = A.page();
  ok(await gateIn(A, mail('u-sbiffle')), 'C. signed in through the gate');
  await p.waitForSelector('#gc-planset [data-use]', { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  const C0 = await A.ev(() => ({ box: !!document.querySelector('#gc-planset'), of: (document.querySelector('#gc-planset [data-of]') || {}).textContent || '', pid: (PlanBuilder.project.crmJob || {}).pid }));
  ok(C0.box && /3/.test(C0.of), 'C. the plan-set viewer opens on the 3-page set', C0);
  ok(C0.pid === 'P1', 'C. the plan is tied to job P1 (job= is kept)', C0.pid);
  await A.ev(() => document.querySelector('#gc-planset [data-next]').click()); await sleep(800);
  await A.ev(() => document.querySelector('#gc-planset [data-use]').click());
  await p.waitForSelector('#ps-build, #imp-work:not([hidden])', { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  const C1 = await A.ev(() => ({ reader: !!document.querySelector('#ps-build'), work: !!document.querySelector('#imp-work:not([hidden])'), pdfPages: (document.querySelector('#imp-page-wrap') && !document.querySelector('#imp-page-wrap').hidden) ? document.querySelectorAll('#imp-page option').length : 0, page: (document.querySelector('#imp-page') || {}).value, found: (document.querySelector('#imp-found') || {}).innerText || '' }));
  ok(C1.reader || (C1.work && C1.pdfPages === 3 && C1.page === '2' && /walls/.test(C1.found)), 'C. "Use this page" hands the whole PDF to Import (its vector page 2, not a flat picture) and the walls are found', C1);
  ok(await A.ev(() => (PlanBuilder.project.crmJob || {}).pid) === 'P1', 'C. …still tied to job P1');
  await shot(A, 'e2e-C-use');
  ok(A.errs.length === 0 && A.dialogs.length === 0, 'C. no page errors, no pop-ups', [A.errs, A.dialogs]);
  await A.close();
  }

  /* ══ D. iPhone, an admin ══ */
  if (part('D')) {
  console.log('D. iPhone 13 (390 px) — admin');
  world();
  A = await standalone({ mobile: true });
  A.mobile = true; ALL.push(A);
  p = A.page();
  ok(await gateIn(A, mail('u-wesley')), 'D. the admin signs in on the phone');
  await sleep(1500);
  ok(await docOver(p) <= 1, 'D. no sideways scroll at open', await docOver(p));
  /* the simple start page (owner 12/15, 44e21d27) opens first on the phone too: a person taps 📄 Upload plans there */
  await A.ev(() => { const b = document.querySelector('#pbe-start [data-go="upload"]'); if (b) b.click(); else document.querySelector('#btn-import').click(); });
  await p.setInputFiles('#imp-file', HOUSE);
  await p.waitForSelector('#ps-build', { timeout: 60000 });
  await p.waitForFunction(() => window.__pbPlanSet && window.__pbPlanSet.done, null, { timeout: 180000 });
  ok((await tap(A, '#ps-build')).hit, 'D. the plan-set Build button is on screen and takes a tap');
  await p.waitForFunction(() => !document.querySelector('#ps-build') && PlanBuilder.level.walls.length > 0, null, { timeout: 120000 }).catch(() => {});
  await sleep(1500);
  ok(await A.ev(() => PlanBuilder.level.walls.length) >= 11, 'D. the plan is built on the phone');
  await A.ev(() => { const b = document.querySelector('#pbe-setup [data-later]'); if (b) b.click(); });   /* the setup questions sheet after a build: 'Answer later' */
  const tb = await A.ev(() => [...document.querySelectorAll('.topbar button, .topbar [data-view]')].filter(b => !b.hidden && b.offsetParent && !b.closest('.menu')).map(b => { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { id: b.id || b.dataset.view || b.textContent.trim().slice(0, 12), out: r.right > innerWidth + 1 || r.left < -1 || r.width < 1 || !(hit === b || b.contains(hit)) }; }));
  await A.ev(() => scrollTo(0, 0));
  ok(tb.length >= 7 && tb.every(b => !b.out), 'D. every top-bar and bottom-bar button is on screen and is not covered', [tb.length, tb.filter(b => b.out)]);
  {
    const t0 = await reveal(p, '#btn-projects'); await sleep(400);
    const t1 = await tap(A, '#btn-projects'); await sleep(1000);
    ok(t0 && t1.hit && await A.ev(() => !document.querySelector('#modal').hidden), 'D. More → Projects opens on a phone', [t0, t1]);
    await A.ev(() => PlanBuilder.closeModal());
  }
  for (const sel of ['#btn-catalog', '#btn-rend']) {
    await reveal(p, sel); await sleep(300); const t = await tap(A, sel); await sleep(1000);
    ok(t.hit && await A.ev(() => !document.querySelector('#modal').hidden), 'D. ' + sel + ' takes a tap and opens', t);
    ok(await docOver(p) <= 1, 'D. ' + sel + ': no sideways page scroll', await docOver(p));
    await A.ev(() => PlanBuilder.closeModal());
  }
  for (const v of ['estimate', 'plan']) {
    const vs = v === 'estimate' ? '#pbf-est' : `[data-view="${v}"]`; await reveal(p, vs); await sleep(300); const t = await tap(A, vs); await sleep(1200);   /* patch PBSIMPLE: on a phone the estimate is in More */
    ok(t.hit && await A.ev(() => PlanBuilder.view) === v && await docOver(p) <= 1, 'D. the ' + v + ' view takes a tap, no sideways scroll', { t, over: await docOver(p) });    await A.ev(() => { const b = document.querySelector('#pbe-setup [data-later]'); if (b) b.click(); });   /* the first estimate asks the setup questions once (pbeasy.js): 'Answer later' */
  }
  const X2 = await extent(p);
  const m2 = await measure(A, p, X2.x0, X2.x1, X2.y0, true);
  ok(Math.abs(ft(m2) - (X2.x1 - X2.x0)) < 0.2, 'D. 📏 measure answers two taps with the length', m2);
  await reveal(p, '#btn-customer'); await sleep(300); let t = await tap(A, '#btn-customer'); await sleep(600);
  ok(t.hit && await A.ev(() => PlanBuilder.customer === true), 'D. 👁 Customer view turns on with a tap');
  await reveal(p, '#btn-customer'); await sleep(300); t = await tap(A, '#btn-customer'); await sleep(600);
  const q = await A.ev(() => (document.querySelector('#pb-ask .pa-msg') || {}).textContent || '');
  ok(/Leave customer view/.test(q) && await A.ev(() => PlanBuilder.customer === true), 'D. turning it off asks first, in the page (the customer may be looking)', q);
  const t2 = await tap(A, '#pb-ask-ok'); await sleep(600);
  ok(t.hit && t2.hit && await A.ev(() => PlanBuilder.customer === false), 'D. …"Show prices" turns it off', [t, t2]);
  await shot(A, 'e2e-D-phone');
  const pb0 = await A.ev(() => ({ id: PlanBuilder.project.id, walls: PlanBuilder.level.walls.length }));
  await sleep(1200);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan, null, { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  ok(JSON.stringify(pb0) === JSON.stringify(await A.ev(() => ({ id: PlanBuilder.project.id, walls: PlanBuilder.level.walls.length }))), 'D. after a reload on the phone the job is kept', pb0);
  ok((await gaps(p)).length === 0, 'D. no freeze of 2 s or more', await gaps(p));
  ok(A.errs.length === 0, 'D. no page errors', A.errs);
  ok(A.dialogs.length === 0, 'D. no blocking pop-ups', A.dialogs);
  await A.close();
  }
} catch (e) {
  fail++; console.log('  ✗ FAIL the run stopped: ' + String(e && e.stack || e).slice(0, 1500));
  for (const A of ALL) { try { await shot(A, 'e2e-stopped-' + A.name); } catch (x) { /* closed */ } }
} finally {
  for (const A of ALL) { try { await A.close(); } catch (e) { /* closed */ } }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
console.log(`PLANBUILDER_E2E ${PARTS === 'ABCD' ? '' : '(only parts ' + PARTS + ') '}${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
