// test_PBTRADES.mjs [shot-dir] — patch PBTRADES (owner 12/15): every trade drafted from a simple floor plan (drawn, traced from a
// photo or a pencil sketch), trades on / off in 3D, choices placed in 3D. Offline: a local static server, a made-up plan, a
// stand-in CRM page with an in-memory Estimate Builder; nothing leaves this computer, no live data.
//   1. pure: quantities only from the drawing + setup answers (unknown → Needs info), labor "Sub needed", prices only from the
//      Rate Book / Products with the same unit (else none), electrical through GElecCalc with the devices counted on the plan,
//      demolition from what is marked to come out
//   2. CRM: draftAll makes ONE draft with a section per trade (the line category, in the 14 trades' order, empty trades
//      skipped, Needs info / Sub needed inside each section), not linked to the plan; sending again updates the same draft and
//      archives the old lines (a typed line stays); a sent estimate is never changed (a new draft instead)
//   1b. setup: foundation type and electrical service (amps) questions; answered, they replace the Needs info lines
//   3. PlanBuilder: 📤 All trades → the sheet (every trade, Needs info / Sub needed / price needed) → drafts in the Estimate
//      Builder; role gate; fits 390 px
//   4. 3D: 🧱 Trades on / off (structure off hides the walls; an empty trade says "nothing drawn yet"); 🎨 Choices placed in a
//      room; customers never see a price; no alert / confirm / prompt, no page errors
import { press } from './pbframe_press.mjs'; import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const imp = f => import(pathToFileURL(path.join(ROOT, f)).href);

// ---------------------------------------------------------------- 1. pure (Node)
{
  const M = await imp('planbuilder/js/model.js'), C = await imp('planbuilder/js/catalog.js'), TC = await imp('planbuilder/js/pbtrades-core.js');
  const E = require(path.join(ROOT, 'eleccalc-core.js'));
  const cat = C.DEFAULT_CATALOG;
  const P = M.newProject('Pencil plan', 'newhome'), L = P.levels[0]; M.setDrawPhase('new');
  const bed = M.rectPts(0, 0, 12, 12), bath = M.rectPts(12, 0, 8, 12);
  M.addRoom(L, bed, { name: 'Bedroom', floorId: 'flr-carpet' }); M.wallsForRoom(L, bed, P.settings, true);
  M.addRoom(L, bath, { name: 'Bath', floorId: 'flr-tile-porc' }); M.wallsForRoom(L, bath, P.settings, true);
  const find = id => C.findProduct(cat, id);
  [[2, 0.3, 'el-recep'], [6, 0.3, 'el-recep'], [11.6, 6, 'el-recep'], [1, 11.6, 'el-switch'], [6, 6, 'el-recessed'], [6, 4, 'el-smoke'], [15, 6, 'pl-toilet'], [17, 2, 'cab-vanity']].forEach(([x, y, id]) => M.addItem(L, find(id), x, y));
  let r = TC.tradeTakeoff(P, cat, { answers: {}, elec: E, prices: [] });
  const tr = id => r.trades.find(t => t.id === id);
  ok(r.trades.length === 14 && r.trades.every(t => t.lines.some(l => l.status === 'sub-needed')), 'all 14 trades, each with its labor as "Sub needed"', r.trades.map(t => t.id));
  ok(tr('framing').lines.some(l => l.status === 'needs-info' && /Wall height/.test(l.desc)) && !tr('drywall').lines.some(l => l.status === 'measured' && /Walls/.test(l.desc)) && tr('framing').lines.some(l => l.desc === 'Exterior walls' && l.qty === 76), 'no wall height answered → "Needs info", no wall SF made up; wall LF measured (76 LF)', tr('framing').lines);
  ok(tr('drywall').lines.some(l => l.status === 'needs-info' && /Ceiling type/.test(l.desc)), 'ceiling type not answered → "Needs info"');
  ok(r.trades.every(t => t.lines.every(l => !l.price)), 'no price list → no prices at all (never invented)');
  const A = { ['wallHeight_' + L.id]: { value: "8'", src: 'you' }, ceiling: { value: 'drywall', src: 'you' } };
  const prices = [{ from: 'Rate Book', kind: 'material', name: 'Drywall 1/2" sheetrock', unitText: 'per SF', cost: 0.52 }, { from: 'Rate Book', kind: 'labor', name: 'Drywall hang & finish', unitText: 'per SF', cost: 1.1 },
    { from: 'Rate Book', kind: 'material', name: 'Carpet w/ pad', unitText: 'per SY', cost: 30 }, { from: 'Products', kind: 'material', name: 'Toilet elongated white', unitText: 'each', cost: 199 }, { from: 'Past jobs', kind: 'material', name: 'Porcelain tile', unitText: 'per SF', cost: 3 }];
  r = TC.tradeTakeoff(P, cat, { answers: A, elec: E, prices });
  const dw = tr('drywall').lines.find(l => /Walls/.test(l.desc));
  ok(dw && Math.abs(dw.qty - (48 + 40) * 8) < 1 && dw.price && dw.price.cost === 0.52 && dw.price.from === 'Rate Book', 'drywall wall SF from the answered height, priced from the Rate Book material line (not the labor line)', dw);
  ok(!tr('flooring').lines.find(l => /Carpet/.test(l.desc)).price, 'a Rate Book line in another unit (carpet per SY vs SF) is not used → price needed');
  ok(tr('plumbing').lines.find(l => /Toilet/.test(l.desc)).price.from === 'Products' && !tr('tile').lines.find(l => /Porcelain/.test(l.desc)).price, 'Products list price used; a past-job price is never used');
  const el = tr('electrical');
  ok(el.elec && el.elec.input.rooms.find(x => x.name === 'Bedroom').devices.recep === 3 && el.elec.input.ceilingFt === 8, 'electrical: GElecCalc fed with the devices counted in each room and the answered ceiling height', el.elec && el.elec.input.rooms);
  ok(el.lines.some(l => l.status === 'measured' && /receptacle/i.test(l.desc)) && el.lines.some(l => l.status === 'needs-info' && /Service size/i.test(l.desc)), 'electrical lines from the calculator; service size unknown → Needs info', el.lines.map(l => l.status + ':' + l.desc).slice(0, 14));
  const eb = TC.ebTradeLines(tr('drywall'));
  ok(eb.every(l => l.type !== 'labor') && eb.some(l => l.type === 'sub' && l.cost === 0 && l.laborNeeded && /Sub needed/.test(l.desc)) && TC.ebTradeLines(tr('hvac')).filter(l => /^Needs info/.test(l.desc)).every(l => l.cost === 0 && l.qty === 0), 'Estimate Builder lines: labor one $0 "Sub needed" line, Needs info lines $0');
  // remodel: a wall marked to come out
  const R = M.newProject('Remodel', 'remodel'), RL = R.levels[0]; M.setDrawPhase('existing'); const rp = M.rectPts(0, 0, 20, 12); M.addRoom(RL, rp, { name: 'Den' }); M.wallsForRoom(RL, rp, R.settings, true);
  M.setDrawPhase('demo'); M.addWall(RL, { x: 10, y: 0 }, { x: 10, y: 12 }); R.setup = { remodel: true, answers: {}, changes: [] };
  const rr = TC.tradeTakeoff(R, cat, { answers: {} }), demo = rr.trades.find(t => t.id === 'demo');
  ok(demo.lines.some(l => l.status === 'measured' && l.qty === 12 && l.unit === 'LF') && demo.lines.some(l => l.status === 'needs-info' && /Load-bearing/.test(l.desc)) && rr.trades.find(t => t.id === 'framing').measured === 0, 'remodel: demolition from the wall marked to come out (12 LF), load-bearing → Needs info; existing walls are not counted');
  M.setDrawPhase('new');
  // 1b. the two setup questions: foundation type, electrical service (amps)
  const SU = await imp('planbuilder/js/pbsetup.js');
  const qs = SU.questionsFor(P), qf = qs.find(q => q.key === 'foundation'), qa = qs.find(q => q.key === 'serviceAmps');
  ok(qf && qf.opts.map(o => o[0]).join() === 'slab,crawlspace,basement,piers,unknown' && qa && qa.opts.map(o => o[0]).join() === '100,150,200,400,unknown', 'setup sheet: foundation type (slab, crawl space, basement, piers, unknown) and service amps (100 / 150 / 200 / 400 / unknown)', { qf, qa });
  ok(!SU.questionsFor(R).some(q => q.key === 'foundation') && SU.needsInfo(P, null).some(x => x.key === 'foundation') && SU.needsInfo(P, null).some(x => x.key === 'serviceAmps'), 'open until answered (Needs info); no foundation question on a remodel');
  const conc = rr0 => rr0.trades.find(t => t.id === 'concrete');
  let q0 = TC.tradeTakeoff(P, cat, { answers: { ...A, foundation: { value: 'unknown', src: 'you' }, serviceAmps: { value: 'unknown', src: 'you' } }, elec: E, prices: [] });
  ok(conc(q0).lines.some(l => l.status === 'needs-info' && /Foundation type/.test(l.desc)) && q0.trades.find(t => t.id === 'electrical').lines.some(l => l.status === 'needs-info' && /Service size/.test(l.desc)), '"unknown" answers stay "Needs info" (never a guess)');
  const q1 = TC.tradeTakeoff(P, cat, { answers: { ...A, foundation: { value: 'slab', src: 'you' }, serviceAmps: { value: '200', src: 'you' } }, elec: E, prices: [] });
  const c1 = conc(q1), e1 = q1.trades.find(t => t.id === 'electrical');
  ok(c1.lines.some(l => l.status === 'measured' && l.desc === 'Slab on grade' && Math.abs(l.qty - 240) < 1) && !c1.lines.some(l => /Foundation type/.test(l.desc)) && c1.lines.some(l => l.status === 'needs-info' && /thickness/.test(l.desc)), 'foundation answered (slab) → "Slab on grade" 240 SF instead of the foundation-type Needs info; thickness still asked', c1.lines.map(l => l.status + ':' + l.desc));
  ok(!e1.lines.some(l => l.status === 'needs-info' && /Service size/.test(l.desc)) && e1.lines.some(l => l.status === 'measured' && /Service size/.test(l.desc) && l.qty === 200), 'service answered (200 A) → into the electrical calculator, no "Service size" Needs info', e1.lines.map(l => l.status + ':' + l.desc).slice(0, 12));
  const q2 = TC.tradeTakeoff(P, cat, { answers: { ...A, foundation: { value: 'crawlspace', src: 'you' } }, elec: null, prices: [] });
  ok(q2.trades.find(t => t.id === 'framing').lines.some(l => /over the crawl space/.test(l.desc) && l.qty > 0) && conc(q2).lines.some(l => /Crawl space vapor barrier/.test(l.desc)), 'crawl space answered → floor framing over the crawl space + vapor barrier');
  const q3 = TC.tradeTakeoff(P, cat, { answers: { ...A, serviceAmps: { value: '400', src: 'you' } }, elec: null, prices: [] });
  ok(q3.trades.find(t => t.id === 'electrical').lines.some(l => l.status === 'measured' && /service — 400 A/.test(l.desc)), 'service answered and no calculator on the page → a "service — 400 A" line');
}

// ---------------------------------------------------------------- the browser part
const blockOf = (id) => { const s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); const i = s.indexOf('<script id="' + id + '">'); if (i < 0) return ''; const b = s.indexOf('</script>', i); return s.slice(i + ('<script id="' + id + '">').length, b); };
const PBTRADES_JS = blockOf('gc-patch-pbtrades');
ok(!!PBTRADES_JS && PBTRADES_JS === fs.readFileSync(path.join(ROOT, 'tools/pbtrades_block.js'), 'utf8').replace(/^<script id="gc-patch-pbtrades">/, '').replace(/<\/script>\s*$/, ''), 'index.html carries patch PBTRADES word for word (tools/pbtrades_block.js)');
const CRM_HTML = `<!doctype html><meta charset="utf-8"><title>CRM stand-in</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style>
<script>
window.__T = { ests: {}, can: true };
const clone = v => JSON.parse(JSON.stringify(v));
window._gcPBEST = { savePlan: async () => ({ ok: true }), plans: async () => [], jobs: async () => [{ id: 'J1', name: 'Demo Job', client: 'Demo Client', address: '1 Demo St', kind: 'job' }], me: () => ({ role: 'estimator' }), on: () => {},
  priceData: async () => ({ rateBook: [{ desc: 'Drywall 1/2" sheetrock', unit: 'per SF', cost: 0.52, type: 'material' }, { desc: 'Drywall hang and finish', unit: 'per SF', cost: 1.1, type: 'labor' }, { desc: 'Toilet elongated white', unit: 'each', cost: 199, type: 'material' }], custom: [], edits: {}, laborRates: [], settings: { tax: 9.75, marginPct: 30 } }),
  priceChanges: () => [], setPrice: async () => ({}), propose: async () => ({}), openEstimate: () => {},
  totalsOf: (lines) => ({ totalCost: lines.reduce((a, l) => a + (+l.cost || 0) * (+l.qty || 0), 0), totalCharge: 0 }),
  _newestEst: async id => window.__T.ests[id] ? clone(window.__T.ests[id]) : null, _writeEst: async e => { window.__T.ests[e.id] = clone(e); } };
let n = 0;
window._gcPBMANUAL = { canEstimate: () => window.__T.can, run: async () => ({ ok: false }), list: () => [], schema: async () => ({ ok: false }),
  newEstimate: async o => { const id = 'est_' + (++n); window.__T.ests[id] = { id, name: o.name, status: 'Draft', pid: o.pid, lines: [] }; return { ok: true, id, name: o.name }; },
  addLines: async (id, list, meta) => { const e = window.__T.ests[id]; list.forEach(l => e.lines.push({ ...l, calc: { key: meta.key, planId: meta.planId, from: 'planbuilder' } })); return { ok: true, added: list.length, name: e.name, total: 0 }; } };
</script><script>${PBTRADES_JS}</script><iframe id="pb" src="/planbuilder/?nostart=1"></iframe>`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/__t/crm.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(CRM_HTML); }
  let fp = path.join(ROOT, u); if (u.endsWith('/')) fp = path.join(fp, 'index.html');
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const { chromium } = require('playwright');
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const AUTH_STUB = 'export async function requireSignIn(){ document.body.classList.remove("locked"); return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';
async function open(url, view) {
  const ctx = await br.newContext({ viewport: view, isMobile: view.width < 500, hasTouch: view.width < 500 });
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH_STUB, contentType: 'text/javascript' }));
  await ctx.route(/\/\.netlify\/functions\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'offline test' }) }));
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await ctx.addInitScript(() => { window.__dialogs = 0; window.alert = window.confirm = window.prompt = function () { window.__dialogs++; }; });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', x => errs.push(x.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + url);
  let fr = null; for (let i = 0; i < 160 && !fr; i++) { await sleep(250); fr = p.frames().find(f => /\/planbuilder\//.test(f.url())); }
  await fr.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.trades && window.PlanBuilder.project, null, { timeout: 60000 });
  return { ctx, p, fr, errs };
}
const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const fits = (fr, sel) => fr.evaluate(s => { const els = [...document.querySelectorAll(s)]; return els.length > 0 && document.documentElement.scrollWidth <= innerWidth + 1 && els.every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }); }, sel);
// a simple plan, as if drawn by hand (or traced from a pencil sketch): two rooms, a door, a window, a few devices
const DRAW = async fr => fr.evaluate(async () => {
  const M = await import('./js/model.js'), A = window.PlanBuilder;
  const p = M.newProject('Pencil plan', 'newhome'); p.crmJob = { pid: 'J1', name: 'Demo Job', kind: 'job' }; A.open(p, true);
  const L = A.level; M.setDrawPhase('new');
  const a = M.rectPts(0, 0, 14, 12), b = M.rectPts(14, 0, 8, 12);
  M.addRoom(L, a, { name: 'Bedroom', floorId: 'flr-carpet' }); M.wallsForRoom(L, a, A.project.settings, true);
  M.addRoom(L, b, { name: 'Bath', floorId: 'flr-tile-porc' }); M.wallsForRoom(L, b, A.project.settings, true);
  const cat = A.catalog, f = id => cat.find(x => x.id === id), w = L.walls.find(x => Math.abs(x.a.y) < 0.01 && Math.abs(x.b.y) < 0.01);
  M.addOpening(L, w, 0.5, f('wn-sh-3050'));
  [[3, 0.4, 'el-recep'], [10, 0.4, 'el-recep'], [1, 11.5, 'el-switch'], [7, 6, 'el-recessed'], [18, 6, 'pl-toilet']].forEach(([x, y, id]) => M.addItem(L, f(id), x, y));
  A.project.setup = { v: 1, answers: { ['wallHeight_' + L.id]: { value: "9'", src: 'you' }, ceiling: { value: 'drywall', src: 'you' } }, changes: [], done: true };
  A.commit('test plan');
});

try {
  // ---------------------------------------------------------------- 3. desktop: the sheet, the send, the resend, the role gate
  { const { ctx, p, fr, errs } = await open('/__t/crm.html', { width: 1440, height: 900 });
    await DRAW(fr);
    ok(await fr.$eval('#btn-pbt', b => b.classList.contains('price-only') && /all trades/i.test(b.textContent) && !!b.closest('#pbf-panel [data-g=money]')), 'More, Money: Send all trades to the estimate (staff-only, price-only)');
    await press(fr, '#btn-pbt'); await fr.waitForSelector('#pbt-sheet [data-send]', { timeout: 20000 });
    const sh = await fr.$$eval('#pbt-sheet [data-tr]', l => l.map(d => d.dataset.tr));
    const txt = await fr.$eval('#pbt-sheet', e => e.textContent);
    ok(sh.length === 14 && /Needs info/.test(txt) && /Sub needed/.test(txt) && /price needed/.test(txt), 'the sheet lists every trade with Needs info / Sub needed / price needed', sh);
    ok(/\$0\.52 \/ SF/.test(txt) && !/\$1\.10/.test(txt), 'drywall priced from the Rate Book material line only (the labor rate is never used)');
    await fr.evaluate(() => document.querySelectorAll('#pbt-sheet details').forEach((d, i) => { if (i < 2) d.open = true; }));
    await shot(p, 'trades_sheet_desktop');
    ok(/one draft/.test(await fr.$eval('#pbt-sheet [data-send]', b => b.textContent)), 'the send button says one draft');
    await fr.evaluate(() => { const c = document.querySelector('#pbt-sheet [data-pick="demo"]'); if (c && !c.checked) c.click(); });
    await fr.click('#pbt-sheet [data-send]'); await fr.waitForSelector('#pbt-sheet [data-sent]', { timeout: 20000 });
    let ests = await p.evaluate(() => Object.values(window.__T.ests));
    const ORDER = ['Framing', 'Drywall', 'Paint', 'Flooring', 'Tile', 'Roofing', 'Siding', 'Insulation', 'Electrical', 'Plumbing', 'HVAC', 'Doors, windows & trim', 'Concrete', 'Demolition'];
    const secsOf = e => { const out = []; e.lines.forEach(l => { if (out[out.length - 1] !== l.cat) out.push(l.cat); }); return out; };
    const d1 = ests[0], s1 = d1 ? secsOf(d1) : [];
    ok(ests.length === 1 && d1.name === 'Draft — All trades — Pencil plan' && d1.pbTradesAll === true && d1.pbTradePlan && !d1.pbLinked && d1.pid === 'J1', 'ONE draft estimate for all trades, on the job, tagged (not linked) to the plan', ests.map(e => e.name));
    ok(s1.length >= 8 && new Set(s1).size === s1.length && s1.every((c, i) => i === 0 || ORDER.indexOf(c) > ORDER.indexOf(s1[i - 1])) && (d1.pbTradeSections || []).map(x => x.name).join() === s1.join(), 'a section per trade (the line category), each together, in the 14 trades\' order', s1);
    ok(!s1.includes('Demolition'), 'an empty trade (nothing but its labor line) is skipped even when ticked', s1);
    ok(s1.every(c => d1.lines.filter(l => l.cat === c && l.type === 'sub' && /Sub needed/.test(l.desc)).length === 1) && d1.lines.filter(l => /^Needs info/.test(l.desc)).every(l => ORDER.includes(l.cat) && l.calc.key === 'pbtrades:' + ['framing', 'drywall', 'paint', 'flooring', 'tile', 'roofing', 'siding', 'insulation', 'electrical', 'plumbing', 'hvac', 'doors', 'concrete', 'demo'][ORDER.indexOf(l.cat)]), 'each section keeps its own "Needs info" lines and its "Sub needed" labor line');
    const lines = d1.lines;
    ok(lines.filter(l => l.type === 'sub').every(l => l.cost === 0 && /Sub needed/.test(l.desc)) && lines.every(l => l.cost === 0 || /Rate Book|Products/.test(l.notes || '')), 'labor $0 "Sub needed"; every price comes from the Rate Book / Products', lines.filter(l => l.cost > 0).map(l => l.notes));
    const elecL = lines.filter(l => l.cat === 'Electrical');
    ok(elecL.some(l => /receptacle/i.test(l.desc) && l.qty >= 2) && elecL.some(l => /^Needs info/.test(l.desc)), 'electrical section from GElecCalc with the devices on the plan', elecL.map(l => l.desc).slice(0, 10));
    const n1 = lines.length;
    // a line a person typed into the Drywall section stays (and stays in that section) when PlanBuilder sends again
    await p.evaluate(id => { window.__T.ests[id].lines.unshift({ id: 'typed1', desc: 'Typed by hand: drywall patch', cat: 'Drywall', cost: 5, qty: 1, type: 'material' }); }, d1.id);
    await fr.click('#pbt-sheet [data-send]'); await fr.waitForFunction(() => /updated/.test((document.querySelector('#pbt-sheet [data-sent]') || {}).textContent || ''), null, { timeout: 20000 });
    ests = await p.evaluate(() => Object.values(window.__T.ests));
    const d2 = ests[0], s2 = secsOf(d2), dwi = d2.lines.map(l => l.cat).lastIndexOf('Drywall');
    ok(ests.length === 1 && d2.id === d1.id && d2.pbTradeArchived && d2.pbTradeArchived.length === n1 && d2.lines.length === n1 + 1 && s2.join() === s1.join(), 'sending again updates the same one draft and archives the earlier lines (never deleted)', { n: ests.length, arch: (d2.pbTradeArchived || []).length, n1, l2: d2.lines.length, s2 });
    ok(d2.lines.some(l => l.id === 'typed1') && d2.lines.findIndex(l => l.id === 'typed1') <= dwi && d2.lines.findIndex(l => l.id === 'typed1') >= d2.lines.map(l => l.cat).indexOf('Drywall'), 'a typed line stays, inside its trade\'s section');
    // a draft that was sent to the customer is never changed: a new draft is made instead
    await p.evaluate(id => { window.__T.ests[id].status = 'Sent'; }, d1.id);
    const before = await p.evaluate(id => JSON.stringify(window.__T.ests[id]), d1.id);
    await fr.click('#pbt-sheet [data-send]'); await fr.waitForFunction(() => /new draft/.test((document.querySelector('#pbt-sheet [data-sent]') || {}).textContent || ''), null, { timeout: 20000 });
    ests = await p.evaluate(() => Object.values(window.__T.ests));
    ok(ests.length === 2 && (await p.evaluate(id => JSON.stringify(window.__T.ests[id]), d1.id)) === before && ests.find(e => e.id !== d1.id).pbTradesAll, 'a sent estimate is never touched: a new draft is made', ests.map(e => e.name + ':' + e.status));
    await shot(p, 'trades_sent_desktop');
    // patch ONEEST: a person changed the estimate: PlanBuilder asks once, in the sheet, and "Keep it" sends nothing
    await p.evaluate(() => { const M = window._gcPBMANUAL; window.__modes = []; window.__da = M.draftAll; M.draftAll = o => { window.__modes.push(o.mode); return Promise.resolve({ ok: false, ask: true, kept: o.mode === 'keep', name: 'Kitchen estimate' }); }; });
    await fr.click('#pbt-sheet [data-send]'); await fr.waitForSelector('#pbt-sheet [data-ask]', { timeout: 20000 }); const askT = await fr.$eval('#pbt-sheet [data-msg]', e => e.innerText); await shot(p, 'trades_ask_desktop'); await fr.click('#pbt-sheet [data-estmode="keep"]'); await fr.waitForSelector('#pbt-sheet [data-kept]', { timeout: 20000 });
    ok(/Update your estimate or keep it\?/.test(askT) && /Update it/.test(askT) && /Keep it/.test(askT) && (await p.evaluate(() => { const m = window.__modes.join(); window._gcPBMANUAL.draftAll = window.__da; return m; })) === ',keep', 'an estimate a person changed: asked once, Keep it sends nothing', askT);
    await p.evaluate(() => { window.__T.can = false; });
    await fr.click('#pbt-sheet [data-send]'); await sleep(600);
    ok(/admins, the office, estimators/.test(await fr.$eval('#pbt-sheet [data-msg]', e => e.textContent)), 'not an estimating role → nothing is sent (by role)');
    await p.evaluate(() => { window.__T.can = true; });
    await fr.click('#pbt-sheet [data-x]');

    // ---------------------------------------------------------------- 4. 3D: trades + choices
    await fr.evaluate(() => window.PlanBuilder.setView('3d')); await fr.waitForFunction(() => window.PlanBuilder.view3d && window.PlanBuilder.view3d.root.children.length > 0, null, { timeout: 30000 }); await sleep(800);
    await press(fr, '#v-pbt-trades');
    const rows = await fr.$$eval('#pbt-trades [data-trow]', l => l.map(r => r.dataset.trow + ':' + r.textContent));
    ok(rows.length === 5 && /hvac:.*nothing drawn yet/i.test(rows.join('|')) && /electrical:.*4 drawn/.test(rows.join('|')), 'trades: structure, electrical, plumbing, HVAC, finishes — HVAC says "nothing drawn yet"', rows);
    const vis = () => fr.evaluate(() => { let w = 0; window.PlanBuilder.view3d.root.traverse(o => { if (o.userData.pick && o.userData.pick.kind === 'wall') { let v = true, x = o; while (x) { if (!x.visible) v = false; x = x.parent; } if (v) w++; } }); return w; });
    const w0 = await vis();
    await fr.click('#pbt-trades [data-t="structure"]'); await sleep(300);
    const w1 = await vis();
    await fr.click('#pbt-trades [data-t="structure"]'); await sleep(300);
    ok(w0 > 0 && w1 === 0 && (await vis()) === w0, 'structure off hides the walls in 3D, on shows them again', { w0, w1 });
    await fr.click('#pbt-trades [data-t="electrical"]'); await fr.click('#pbt-trades [data-t="electrical"]'); await sleep(200);
    ok(await fr.evaluate(() => { const s = window.PlanBuilder.project.settings; return s.trades3d.electrical === true && s.layers3d.mep.on === true; }), 'turning electrical on shows the MEP layer it lives in');
    await press(fr, '#v-pbt-choices'); await fr.click('#pbt-choices [data-cat="toilet"]'); await fr.click('#pbt-choices [data-opt="0"]');
    const cp = await fr.evaluate(() => { const t = document.querySelector('#pbt-choices [data-opt="0"] [data-price]').textContent, m = /\$([\d.]+) \/ EA/.exec(t); const crm = window.PlanBuilder.crm.sources.filter(x => /^(Rate Book|Products)$/.test(x.from) && /toilet/i.test(x.name)).map(x => x.cost); return { t, ok: !!m && crm.includes(+m[1]) }; });
    ok(cp.ok, 'choices show a price only from the CRM Rate Book / Products (else "price needed")', cp);
    const nItems = await fr.evaluate(() => window.PlanBuilder.level.items.length);
    const bathId = await fr.evaluate(() => window.PlanBuilder.level.rooms.find(r => r.name === 'Bath').id);
    await fr.selectOption('#pbt-choices [data-room]', bathId); await fr.click('#pbt-choices [data-place]'); await sleep(500);
    ok(await fr.evaluate(n => { const L = window.PlanBuilder.level, it = L.items[L.items.length - 1]; return L.items.length === n + 1 && it.choice && it.choice.cat === 'toilet' && it.x > 14; }, nItems), 'a choice is placed in the picked room (in the model, counted like anything drawn)');
    await fr.click('#pbt-choices [data-cat="paint"]'); await fr.click('#pbt-choices [data-opt="1"]'); await fr.click('#pbt-choices [data-place]'); await sleep(300);
    ok(await fr.evaluate(id => { const r = window.PlanBuilder.level.rooms.find(x => x.id === id); return !!(r.choice && r.choice.paint); }, bathId), 'a paint color choice paints the room');
    await shot(p, 'choices_3d_desktop');
    await fr.evaluate(() => { const b = document.getElementById('btn-customer'); if (b) b.click(); }); await sleep(300);
    await fr.evaluate(() => { const T = window.PlanBuilder.trades; T.renderChoices(); });
    ok(await fr.evaluate(() => window.PlanBuilder.customer === true && !/\$\d/.test(document.getElementById('pbt-choices').innerText) && !document.querySelector('#pbt-choices [data-price]')), 'customer view: no prices in the choices');
    ok(await fr.evaluate(() => getComputedStyle(document.getElementById('btn-pbt')).display === 'none'), 'customer view: no 📤 All trades');
    ok((await fr.evaluate(() => window.__dialogs)) === 0 && errs.length === 0, 'no alert / confirm / prompt, no page errors', errs);
    await ctx.close(); }

  // ---------------------------------------------------------------- 390 px
  { const { ctx, p, fr, errs } = await open('/__t/crm.html', { width: 390, height: 844 });
    await DRAW(fr);
    await fr.evaluate(() => window.PlanBuilder.trades.open()); await fr.waitForSelector('#pbt-sheet [data-send]', { timeout: 20000 });
    ok(await fits(fr, '#pbt-sheet .pbe-in, #pbt-sheet [data-send], #pbt-sheet .pbt-tr'), 'the all-trades sheet fits 390 px');
    await shot(p, 'trades_sheet_phone');
    await fr.click('#pbt-sheet [data-x]');
    await fr.evaluate(() => window.PlanBuilder.setView('3d')); await sleep(1200);
    await fr.evaluate(() => document.getElementById('v-pbt-trades').click()); await sleep(200);
    ok(await fits(fr, '#pbt-trades'), 'the 3D trades panel fits 390 px');
    await shot(p, 'trades_3d_phone');
    ok(errs.length === 0, 'no page errors (phone)', errs);
    await ctx.close(); }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
await br.close(); srv.close();
console.log(`\nPBTRADES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
