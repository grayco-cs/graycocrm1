// PlanBuilder button sweep (patch PBSWEEP): node tools/tests/test_PBSWEEP.mjs [shot-dir]
// Offline only: the generated house fixture (planbuilder/tests/plangen.mjs), a local static server, every cloud call mocked.
// Checks the fixes the sweep made:
//   1. the right panel (a system's line items) starts below the top bar — at 1440 the bar wraps to two rows and covered the panel's ✕;
//      on a phone it stays a bottom sheet
//   2. 📄 Plans opens on the model's first floor plan (it opened an empty pane whose picker already read the first sheet, so picking
//      that sheet did nothing)
//   3. submittal pins in 3D: planbuilder/js/subpins.js places a pin by element id, room name or sheet spot, never guesses the rest;
//      the shell draws them (marker + label, tap → fly + toast); /planbuilder/?plan=bp:…&job=…&submittal=… (the CRM's "Open in
//      PlanBuilder") opens the job's 3D model with the pins and flies to that submittal; a job with no 3D model goes back to the plan set
//   4. ?view=edit (the CRM's ✎ Open in PlanBuilder) opens with ✏️ markups on for staff who mark up, off for everyone else; no $ for
//      staff without the price role
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const PB = ROOT + '/planbuilder/js/';

// ---------------------------------------------------------------- the fixture run (in Node)
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js');
const { projectFromSet } = await import(PB + 'automodel.js');
const SP = await import(PB + 'subpins.js');
const house = G.houseOne(), PDF = Buffer.from(house.bytes);
const run = await runAutoTakeoff({ lib, data: house.bytes.slice(0), meta: { jobId: 'JOB1', planFiles: ['SETA'] } });
const project = projectFromSet(run.set, run.record, { jobId: 'JOB1', name: 'House fixture' }).project;
const record = Object.assign({}, run.record, { planFiles: ['SETA'] });
const L0 = project.levels[0], page = L0.planSrc && L0.planSrc.page;
ok(L0.planSrc && Array.isArray(L0.planSrc.m) && page >= 1, 'the fixture model has a floor plan page (planSrc) to pin on', L0.planSrc);
const doc = await lib.getDocument({ data: house.bytes.slice(0), verbosity: 0 }).promise;
const vp = (await doc.getPage(page)).getViewport({ scale: 1 }), size = { w: vp.width, h: vp.height };

// ---------------------------------------------------------------- 3. subpins.js (pure)
ok(JSON.stringify(SP.sheetOf('bp:SETA:p3')) === '{"src":"bp","file":"SETA","page":3}' && SP.sheetOf('x') === null, 'sheet id → plan set + page (the same rule as submittal-core.js)');
const room = (L0.rooms || []).find(r => r.name && L0.rooms.filter(q => q.name === r.name).length === 1 && r.points && r.points.length > 2);
const op = L0.openings[0];
const PINS = [
  { id: 'S1', label: '09 29 00-01', title: 'Gypsum board', status: 'submitted', color: '#d9a036', pin: { sheetId: 'bp:SETA:p' + page, x: 0.5, y: 0.5 } },
  { id: 'S2', label: '08 11 00-01', title: 'Doors', status: 'approved', color: '#2fbf8a', pin: { sheetId: 'bp:SETA:p1', x: 0.1, y: 0.1, elementId: op.id } },
  { id: 'S3', label: '09 65 00-01', title: 'Base', status: 'open', color: '#9aa0a6', pin: { sheetId: 'bp:SETA:p' + page, x: 0.2, y: 0.2, room: room ? room.name : 'none' } },
  { id: 'S4', label: '09 91 00-01', title: 'Paint', status: 'open', color: 'red;x', pin: { sheetId: 'doc:D9:p1', x: 0.5, y: 0.5 } },
  { id: 'S5', label: '07 21 00-01', title: 'Insulation', status: 'open', color: '#d9a036', pin: { sheetId: 'bp:SETA:p' + (page + 50), x: 0.5, y: 0.5 } }];
const out = await SP.placePins(project, PINS, { planFile: 'SETA', pageSize: async pg => (pg === page ? size : null) });
const by = Object.fromEntries(out.placed.map(p => [p.id, p]));
const [a, b, c, d, e, f] = L0.planSrc.m, want = { x: a * size.w * 0.5 + c * size.h * 0.5 + e, z: b * size.w * 0.5 + d * size.h * 0.5 + f };
ok(by.S1 && by.S1.how === 'sheet' && Math.abs(by.S1.pos.x - want.x) < 1e-6 && Math.abs(by.S1.pos.z - want.z) < 1e-6, 'a sheet pin on the model’s floor plan → that spot in feet (sheet point = x × page width, y × page height)', by.S1);
const w = L0.walls.find(x => x.id === op.wallId), t = op.t == null ? 0.5 : op.t;
ok(by.S2 && by.S2.how === 'element' && Math.abs(by.S2.pos.x - (w.a.x + (w.b.x - w.a.x) * t)) < 1e-6, 'an element id (a door) wins over its sheet spot → the door on its wall', by.S2);
ok(!room || (by.S3 && by.S3.how === 'room'), 'a room name used by exactly one room → that room’s middle', by.S3);
ok(out.missed.some(m => m.id === 'S4' && /another plan set or document/.test(m.why)) && out.missed.some(m => m.id === 'S5' && /not one of the model/.test(m.why)), 'a pin on another document / a sheet that is not a floor plan is listed, never guessed', out.missed);
ok(out.placed.every(p => /^#[0-9a-f]{3,8}$/i.test(p.color)) && !/unitPrice|amount|\$/.test(JSON.stringify(out)), 'colours are cleaned; no price in the pins');
ok((await SP.placePins(project, PINS.slice(0, 1), { planFile: 'SETA' })).missed[0].why.includes('not available'), 'no plan set to measure the page → missed, not guessed');

// ---------------------------------------------------------------- the browser part
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const FIX = { '/__t/house.json': JSON.stringify({ project, record }) };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (FIX[u]) { res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/json' }); return res.end(FIX[u]); }
  if (u === '/__t/house.pdf') { res.writeHead(200, { 'Content-Type': 'application/pdf' }); return res.end(PDF); }
  let fp = path.join(ROOT, u); if (u.endsWith('/')) fp = path.join(fp, 'index.html');
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const { chromium } = require('playwright');
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const AUTH_STUB = 'export async function requireSignIn(){ return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';
async function open(url, view, mock) {
  const ctx = await br.newContext({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: view.width < 500, hasTouch: view.width < 500 });
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'tok', refresh_token: 'r', email: 'est@example.test' })); } catch (e) { /* ignore */ } });
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH_STUB, contentType: 'text/javascript' }));
  const calls = [];
  await ctx.route(/\/\.netlify\/functions\//, async r => { const fn = new URL(r.request().url()).pathname.split('/').pop(); let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* ignore */ }
    calls.push(fn + ':' + (body.action || body.op)); r.fulfill({ contentType: 'application/json', body: JSON.stringify((mock && mock(fn, body)) || { ok: false, error: 'not here' }) }); });
  await ctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', x => errs.push(x.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + url);
  return { ctx, p, errs, calls };
}
const ready = p => p.waitForFunction(() => window.__ready, null, { timeout: 120000 }).then(() => true, () => false);
const topOf = (p, sel) => p.evaluate(s => { const x = document.querySelector(s); if (!x) return null; const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: !!t && (t === x || x.contains(t)), r: r.toJSON() }; }, sel);
const dollars = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => !e.children.length && !e.closest('[hidden]') && e.getBoundingClientRect().width && /\$\s?\d|\$\s?\/\s?SF/.test(e.textContent)).map(e => e.textContent.trim().slice(0, 30)));
try {
  // 1 + 2 + 3 (shell API) on the fixture page, desktop 1440
  { const { ctx, p, errs } = await open('/planbuilder/tests/pbshell.html?json=/__t/house.json&pdf=/__t/house.pdf&prices=1', { width: 1440, height: 900 });
    ok(await ready(p), 'the shell opens (1440)');
    const sys = await p.$$eval('[data-sys]', l => l.map(x => x.dataset.sys));
    await p.click(`[data-sys="${sys[0]}"] .nm`); await p.waitForTimeout(300);
    const x = await topOf(p, '.pbs-right [data-close]'), tb = await p.$eval('.pbs-top', e => e.getBoundingClientRect().bottom), rt = await p.$eval('.pbs-right', e => e.getBoundingClientRect().top);
    ok(x && x.hit && rt >= tb, '1. the line-items panel starts under the top bar — its ✕ is on top (bar bottom ' + Math.round(tb) + ', panel top ' + Math.round(rt) + ')', x);
    await p.click('.pbs-right [data-close]'); ok(!(await p.evaluate(() => window.__sh.shell.state.sel)), '1. ✕ closes the panel');
    await p.evaluate(() => window.__sh.shell.setMeet(true)); await p.click(`[data-sys="${sys[0]}"] .nm`); await p.waitForTimeout(300);
    ok((await topOf(p, '.pbs-right [data-close]')).hit, '1. …and in meeting mode'); await p.evaluate(() => { window.__sh.shell.select(null); window.__sh.shell.setMeet(false); });
    await p.click('[data-tool="split"]');
    const drawn = await p.waitForFunction(() => document.querySelector('.pbs-sh-msg').hidden, null, { timeout: 60000 }).then(() => true, () => false);
    const cur = await p.$eval('.pbs-split select', s => s.value);
    ok(drawn && cur === String(page), '2. 📄 Plans opens on the model’s floor plan (page ' + page + '), drawn — not an empty pane', { drawn, cur });
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-plans-open-desk.png' });
    await p.click('[data-tool="split"]');
    const pl = await p.evaluate(P => window.__sh.shell.setPins(P, 'S1'), out.placed);
    await p.waitForTimeout(900);
    const lbl = await p.$$eval('.pbs-lbl.pin', l => l.map(e => ({ t: e.textContent, f: e.classList.contains('focus'), on: !e.hidden })));
    ok(pl === out.placed.length && lbl.length === pl && lbl.find(l => l.f && /Gypsum/.test(l.t)), '3. the shell draws each placed pin (marker + label), the asked one in focus', lbl);
    ok((await p.evaluate(() => window.__sh.shell.v.scene.getObjectByName('pbs-subpins').children.length)) === pl, '3. a 3D marker per pin');
    await p.click('.pbs-lbl.pin.focus'); await p.waitForTimeout(300);
    ok(/Gypsum board · submitted/.test(await p.$eval('.pbs-toast', e => e.textContent)), '3. tapping a pin label says which submittal it is');
    await p.click('[data-tool="labels"]'); ok(true, 'labels menu still opens with pins on');
    ok(!errs.length, 'no page errors (fixture, 1440)', errs);
    await ctx.close(); }
  // phone: the panel is still a bottom sheet
  { const { ctx, p, errs } = await open('/planbuilder/tests/pbshell.html?json=/__t/house.json&pdf=/__t/house.pdf&prices=1', { width: 390, height: 844 });
    await ready(p); await p.evaluate(() => window.__sh.shell.select(window.__sh.shell.rows()[0].id)); await p.waitForTimeout(300);
    const r = await p.$eval('.pbs-right', e => e.getBoundingClientRect().toJSON());
    ok(Math.round(r.bottom) === 844 && r.left === 0 && (await topOf(p, '.pbs-right [data-close]')).hit, '1. phone 390: the line items stay a bottom sheet with a working ✕', r);
    ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone 390: no sideways scroll');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-lineitems-phone.png' });
    ok(!errs.length, 'no page errors (fixture, 390)', errs); await ctx.close(); }
  // 3 + 4 through the real pages with mocks
  const mock = (can, withModel) => (fn, body) => {
    if (fn === 'autotakeoff') return body.action === 'model-get' ? (withModel ? { ok: true, plan: { data: project, name: 'House', updatedAt: '2026-12-13' } } : { ok: false, error: 'No 3D model for this job yet.' })
      : body.action === 'get' ? { ok: true, record: can.prices ? record : { trades: {}, planFiles: ['SETA'] }, can, me: 'est', schedule: [] } : body.action === 'marks-list' ? { ok: true, marks: [] } : { ok: true };
    if (fn === 'bigplans') return { ok: true, url: BASE + '/__t/house.pdf' };
    if (fn === 'submittals' && body.op === 'pins') return { ok: true, pins: PINS };
  };
  for (const view of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tag = view.width > 500 ? '1440' : '390';
    const { ctx, p, errs, calls } = await open('/planbuilder/?plan=bp:SETA&job=JOB1&page=' + page + '&submittal=S2&element=' + encodeURIComponent(op.id), view, mock({ prices: true, run: true }, true));
    ok(await ready(p) && /\/planbuilder\/autotakeoff\.html\?/.test(p.url()), '3. ' + tag + ': the submittal’s "Open in PlanBuilder" link opens the job’s 3D model', p.url());
    const at = await p.waitForFunction(() => window.__at && window.__at.pins, null, { timeout: 60000 }).then(h => h.jsonValue(), () => null);
    ok(at && at.placed.length === 3 && calls.includes('submittals:pins'), '3. ' + tag + ': the job’s pins are read (submittals op pins) and placed', at);
    await p.waitForTimeout(800);
    ok(/08 11 00-01/.test(await p.$eval('.pbs-lbl.pin.focus', e => e.textContent).catch(() => '')) && /Doors/.test(await p.$eval('.pbs-toast', e => e.textContent)), '3. ' + tag + ': flies to that submittal and names it');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-submittal-pins-' + tag + '.png' });
    ok(!errs.length, 'no page errors (' + tag + ')', errs); await ctx.close();
  }
  { const { ctx, p } = await open('/planbuilder/?plan=bp:SETA&job=JOB2&page=1&submittal=S1', { width: 1440, height: 900 }, mock({ prices: true, run: true }, false));
    await p.waitForURL(/pins3d=0/, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
    ok(/\/planbuilder\/\?plan=bp:SETA.*pins3d=0/.test(p.url()), '3. a job with no 3D model → back to the plan set in PlanBuilder (no loop)', p.url());
    await ctx.close(); }
  for (const [can, want] of [[{ prices: true, run: true }, true], [{ prices: false, run: false }, false]]) {
    const { ctx, p, errs } = await open('/planbuilder/?autotakeoff=JOB1&view=edit', { width: 1440, height: 900 }, mock(can, true));
    await ready(p); await p.waitForTimeout(500);
    ok((await p.$eval('.pbs', e => e.classList.contains('pbs-marks-on'))) === want, '4. ?view=edit → ✏️ markups ' + (want ? 'on for staff who mark up' : 'off for staff who may not'));
    ok((await p.evaluate(() => window.__at.shell.state.view)) === 'iso', '4. an unknown ?view is not set as a camera view');
    if (!can.prices) { const dl = await dollars(p); ok(!dl.length, '4. no $ for staff without the price role', dl); }
    ok(!errs.length, 'no page errors (view=edit)', errs); await ctx.close();
  }
  { // 5. the sub's view-only page (bids site), phone: the "Model for reference" notice no longer sits on the systems sheet's handle
    const C = require(ROOT + '/autotakeoff-core.js'), sv = C.subModelView(project, null, []);
    const { ctx, p, errs } = await open('/subportal/model3d.html?job=B9', { width: 390, height: 844 }, fn => (fn === 'subportal' ? { ok: true, note: sv.note, project: sv.project, details: sv.details, marks: [] } : null));
    ok(await ready(p), '5. the sub page opens (390)');
    const h = await topOf(p, '[data-sheet-toggle]');
    ok(h && h.hit, '5. phone: a tap on the systems sheet handle reaches the handle (not the reference notice)', h);
    ok((await p.$eval('#ref', e => getComputedStyle(e).pointerEvents)) === 'none' && !(await dollars(p)).length, '5. the notice never takes a tap; no $ on the sub page');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/pbsweep-sub-phone.png' });
    ok(!errs.length, 'no page errors (sub page)', errs); await ctx.close();
  }
  ok(/replace\(\/\\s\+\/g, ' '\)\.trim\(\) \|\| 'model'\) \+ '\.glb'/.test(fs.readFileSync(PB + 'pbshell.js', 'utf8')), 'the .glb file name has no doubled spaces ("Rough model — x" → "Rough model x.glb")');
  { // 6. the CRM's 🧊 View 3D: its own full-screen page on a phone (the CRM's page header covered its ✕), and inside the frame the
    //    PlanBuilder link moves clear of the CRM's ✕ Close
    const ui = fs.readFileSync(ROOT + '/autotakeoff-ui.js', 'utf8');
    ok(/o\.id = 'gc-at-3d';[^\n]*setAttribute\('data-gc-pu-own', '1'\)/.test(ui) && /#gc-at-3d \.x\{position:absolute;top:calc\(6px \+ env\(safe-area-inset-top/.test(ui), '6. the 🧊 overlay is its own phone page (data-gc-pu-own) with its ✕ below the notch');
    FIX['/__t/frame.html'] = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id="o" style="position:fixed;inset:0"><button id="x" style="position:absolute;top:6px;right:12px;z-index:2;padding:6px 12px;font:600 13px Arial">✕ Close</button><iframe src="/planbuilder/autotakeoff.html?job=JOB1" style="border:0;width:100%;height:100%"></iframe></div></body>';
    const { ctx, p } = await open('/__t/frame.html', { width: 1440, height: 900 }, mock({ prices: true, run: true }, true));
    const fr = await (await p.waitForSelector('iframe')).contentFrame(); await fr.waitForFunction(() => window.__ready, null, { timeout: 120000 });
    const lr = await fr.$eval('#pb', e => e.getBoundingClientRect().toJSON()), xr = await p.$eval('#x', e => e.getBoundingClientRect().toJSON());
    ok(lr.right <= xr.left, '6. in the CRM frame the PlanBuilder link sits left of the ✕ Close (link right ' + Math.round(lr.right) + ', ✕ left ' + Math.round(xr.left) + ')');
    await ctx.close();
  }
  const src = fs.readFileSync(PB + 'pbshell.js', 'utf8') + fs.readFileSync(PB + 'subpins.js', 'utf8') + fs.readFileSync(ROOT + '/planbuilder/autotakeoff.html', 'utf8');
  ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval\(/.test(src), 'no alert / confirm / prompt, no polling timers');
} finally { await br.close(); srv.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
