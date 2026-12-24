// test_PBLAYERS.mjs <build-dir> [shots-dir] — PlanBuilder's model layers, X-ray, live pricing and the hidden mitigation
// mode, in a real browser (owner 12/7: "much more realistic with layers seeing through layers, pricing etc. I don't even
// wanna see mitigation damages yet"). Offline: the page and its files come from this computer, every other request is
// refused; no cloud, no mail.
//   A. desktop 1440 px:
//      1. mitigation is hidden: no water / fire job types (Type, Kind of job), no water templates, no 💧 Drying &
//         repairs, no "Show damage", no Damage & repair on a room; the code is still there (the flag turns it back on);
//      2. ▤ Layers: nine layers; Walls off → no wall piece is shown in 3D; on again; walls at 40 % → see-through copies
//         (opacity 0.4, no depth write, drawn after the solid pieces, no shadow), the shared materials are untouched;
//         Furniture off → products are not drawn or picked on the 2D plan;
//      3. ◎ X-ray: framing, foundation and MEP turn on; studs / trusses (from the drawing) are shown solid; walls and
//         roof are see-through; inner layers draw before the shell;
//      4. a layer change is not an Undo step, and Undo of a drawing change keeps the layers;
//      5. 💲 Pricing: lines by layer with per-layer subtotals; nothing priced at the start (placeholders are not prices)
//         → "— no price" and a visible count; a unit price typed for one line prices it (qty × price), the total and
//         the layer subtotal follow, the other lines stay out of the total and are still counted;
//      6. save → reload keeps the layers, X-ray and the typed price (and the 3D comes back with them); the job file
//         (Save to computer) carries them;
//      7. no page errors, no blocking pop-ups.
//   B. iPhone-size (390 px, touch): the layers and pricing sheets open on screen, take taps, no sideways scroll, X-ray
//      works, no page errors.
import { press, reveal } from './pbframe_press.mjs'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.'), shots = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 200) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const shot = async (A, n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await A.page().screenshot({ path: path.join(shots, n + '.png') }).catch(() => {}); } };
const NOPICKER = `try{delete window.showSaveFilePicker;window.showSaveFilePicker=undefined}catch(e){}`;
const FRESH = `try{if(!sessionStorage.getItem('pbl.init')){sessionStorage.setItem('pbl.init','1');localStorage.clear();}}catch(e){}`;
const docOver = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function open(opt) {
  const A = await H.computer('pb', Object.assign({ build, init: [FRESH, NOPICKER] }, opt));
  const p = A.page(); p.setDefaultTimeout(90000);
  A.downloads = []; p.on('download', async d => { const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f).catch(() => {}); A.downloads.push(f); });
  await p.goto('http://app.local/planbuilder/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan, null, { timeout: 60000 });
  await sleep(800); if (await p.locator('#pbe-start [data-x]').count()) await p.click('#pbe-start [data-x]');   // the start page, closed the way a person does
  return A;
}
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/dev/shm', 'pblayers-'));
// what the 3D shows of a layer: pieces shown (every parent visible), and their materials
const shown3D = (p, lay) => p.evaluate(lay => {
  const v = PlanBuilder.view3d, out = { n: 0, faded: 0, transparent: 0, opacity: [], depthWrite: 0, order: [], cast: 0, inst: 0 };
  const vis = o => { for (let q = o; q && q !== v.root; q = q.parent) if (!q.visible) return false; return true; };
  const layerOf = o => { for (let q = o; q && q !== v.root; q = q.parent) { if (q.userData.L3) return q.userData.L3; if (q.userData.pick) { const k = q.userData.pick.kind; return k === 'wall' || k === 'opening' ? 'walls' : k === 'roof' ? 'roof' : k === 'room' ? 'finish' : k === 'item' ? 'item' : '?'; } } return null; };
  v.root.traverse(o => {
    if (!(o.isMesh || o.isInstancedMesh) || layerOf(o) !== lay || !vis(o)) return;
    out.n++; if (o.isInstancedMesh) out.inst++; if (o.userData._base !== undefined && o.material !== o.userData._base) out.faded++;
    const ms = [].concat(o.material);
    if (ms.every(m => m.transparent)) out.transparent++;
    ms.forEach(m => { if (m.transparent && out.opacity.length < 40) out.opacity.push(Math.round(m.opacity * 100) / 100); if (m.depthWrite) out.depthWrite++; });
    if (out.order.length < 40) out.order.push(o.renderOrder);
    if (o.castShadow) out.cast++;
  });
  return out;
}, lay);

const ALL = [];
let A, p;
try {
  /* ══ A. desktop ══ */
  console.log('A. desktop 1440 px');
  A = await open({}); ALL.push(A); p = A.page();
  // 1. mitigation hidden
  const M = await A.ev(async () => {
    const F = (await import('./js/features.js')).FEATURES;
    PlanBuilder.select(null);
    const types = [...document.querySelectorAll('#props select')].flatMap(s => [...s.options].map(o => o.text));
    PlanBuilder.showProjects(); await new Promise(r => setTimeout(r, 300));
    const kinds = [...document.querySelectorAll('#new-type option')].map(o => o.text), cards = [...document.querySelectorAll('.modal .card h4')].map(h => h.textContent);
    PlanBuilder.closeModal();
    const r = PlanBuilder.level.rooms.find(x => !x.outdoor); PlanBuilder.select({ kind: 'room', id: r.id });
    const room = document.querySelector('#props').innerText; PlanBuilder.select(null);
    const shown = s => { const e = document.querySelector(s); return !!e && !!(e.offsetParent || e.getClientRects().length); };
    return { flag: F.mitigation, water: types.some(t => /water|fire/i.test(t)), kinds: kinds.some(t => /water|fire/i.test(t)), nKinds: kinds.length, cards: cards.filter(t => /water|drying/i.test(t)), nCards: cards.length, dmgRoom: /Damage & repair|Damaged/.test(room), dry: shown('#btn-dry'), showDmg: shown('#v-dmg'), wdBar: shown('#wd-bar') };
  });
  ok(M.flag === false, 'A1. FEATURES.mitigation is off');
  ok(!M.water && !M.kinds && M.nKinds >= 7, 'A1. no water / fire damage job types (project Type, Kind of job)', M);
  ok(M.cards.length === 0 && M.nCards >= 5, 'A1. no water damage / drying templates in Projects', M.cards);
  ok(!M.dmgRoom && !M.dry && !M.showDmg && !M.wdBar, 'A1. no Damage & repair on a room, no 💧 Drying & repairs, no "Show damage", no drying bar', M);
  const codeKept = await A.ev(async () => { const w = await import('./js/waterui.js'); const m = await import('./js/model.js'); return typeof w.installWater === 'function' && m.PROJECT_TYPES.some(t => t[0] === 'water') && m.TEMPLATES.some(t => t.id === 'waterdry'); });
  ok(codeKept, 'A1. the mitigation code is kept (installWater, the water job type and template still exist)');

  // 2. layers
  await A.ev(() => PlanBuilder.setView('3d'));
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.root.children.length > 0, null, { timeout: 240000 });
  await sleep(1500);
  await press(p, '#v-layers'); await sleep(300);
  const L0 = await A.ev(() => ({ open: !document.querySelector('#layers-pop').hidden, rows: [...document.querySelectorAll('#layers-pop .ly-row')].map(r => r.dataset.ly) }));
  ok(L0.open && L0.rows.length === 9 && ['found', 'frame', 'mep', 'walls', 'roof', 'finish', 'furn', 'site', 'notes'].every(x => L0.rows.includes(x)), 'A2. ▤ Layers opens with the nine layers', L0);
  const w0 = await shown3D(p, 'walls');
  ok(w0.n > 5 && w0.faded === 0 && w0.order.every(o => o === 0), 'A2. walls start solid (their own materials; only window glass is see-through)', w0);
  await p.click('#layers-pop [data-on="walls"]'); await sleep(300);
  const w1 = await shown3D(p, 'walls');
  ok(w1.n === 0, 'A2. Walls off → no wall, door or window shown in 3D', w1);
  ok(await A.ev(() => PlanBuilder.project.settings.layers3d.walls.on === false), 'A2. …kept on the plan (settings.layers3d)');
  await p.click('#layers-pop [data-on="walls"]'); await sleep(300);
  ok((await shown3D(p, 'walls')).n === w0.n, 'A2. Walls on again → all back');
  await p.$eval('#layers-pop [data-op="walls"]', e => { e.value = '40'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(300);
  const w2 = await shown3D(p, 'walls');
  ok(w2.n === w0.n && w2.transparent === w2.n && w2.opacity.every(o => Math.abs(o - 0.4) < 0.02) && w2.depthWrite === 0, 'A2. Walls at 40 % → every wall piece see-through at 0.4, no depth write', w2);
  ok(w2.order.every(o => o > 0) && w2.cast === 0, 'A2. …drawn after the solid pieces (renderOrder) and casting no shadow', { order: w2.order.slice(0, 5), cast: w2.cast });
  ok(await A.ev(() => !PlanBuilder.view3d.matCache.get([...PlanBuilder.view3d.matCache.keys()].find(k => k.startsWith('#d8d4cc'))).transparent), 'A2. the shared materials are untouched (see-through copies only)');
  // furniture off: not drawn / picked on the plan
  const it = await A.ev(() => { const i = PlanBuilder.level.items.find(x => x.w > 1.5 && x.d > 1.5); return i ? { x: i.x, y: i.y, id: i.id } : null; });
  if (it) {
    const before = await A.ev(([x, y]) => { const h = PlanBuilder.plan.hit({ x, y }); return h && h.kind; }, [it.x, it.y]);
    await p.click('#layers-pop [data-on="furn"]'); await sleep(300);
    const after = await A.ev(([x, y]) => { const h = PlanBuilder.plan.hit({ x, y }); return h && h.kind; }, [it.x, it.y]);
    ok(before === 'item' && after !== 'item', 'A2. Furniture off → products are not picked on the 2D plan', { before, after });
    ok((await shown3D(p, 'item')).n === 0, 'A2. …and not shown in 3D');
    await p.click('#layers-pop [data-on="furn"]'); await sleep(300);
  } else ok(false, 'A2. the sample has a placed product to test with');

  // 3. X-ray
  await p.click('#layers-pop [data-xray]'); await sleep(800);
  await p.waitForFunction(() => !!PlanBuilder.view3d._sysLayer, null, { timeout: 30000 }).catch(() => {});
  const X = await A.ev(() => { const s = PlanBuilder.project.settings.layers3d; return { xray: s.xray, frame: s.frame.on, mep: s.mep.on, found: (s.found || {}).on !== false, pressed: document.querySelector('#v-xray').getAttribute('aria-pressed') }; });
  ok(X.xray && X.frame && X.mep && X.found && X.pressed === 'true', 'A3. ◎ X-ray turns on framing, foundation and MEP', X);
  const fr = await shown3D(p, 'frame'), mp = await shown3D(p, 'mep'), wx = await shown3D(p, 'walls'), rf = await shown3D(p, 'roof');
  ok(fr.n > 0 && fr.inst > 0 && fr.transparent === 0, 'A3. studs / trusses from the drawing are shown solid', fr);
  ok(mp.n > 0 && mp.transparent === 0, 'A3. ducts, pipes and boxes (MEP) are shown solid', { n: mp.n });
  ok(wx.n === w0.n && wx.transparent === wx.n && Math.max(...wx.opacity) <= 0.4 * 0.2 + 0.01, 'A3. walls are see-through (their 40 % × X-ray)', wx.opacity.slice(0, 4));
  ok(rf.n > 0 && rf.transparent === rf.n && Math.max(...rf.opacity) <= 0.2, 'A3. the roof is see-through', rf.opacity.slice(0, 4));
  ok(Math.min(...wx.order) > Math.max(...fr.order, ...mp.order) && Math.min(...rf.order) > Math.min(...wx.order), 'A3. inner layers draw before the walls, the walls before the roof', { frame: Math.max(...fr.order), walls: Math.min(...wx.order), roof: Math.min(...rf.order) });
  await shot(A, 'pblayers-A3-xray');

  // 4. undo
  const U = await A.ev(async () => {
    const PB = PlanBuilder, n0 = PB.undo.length;
    PB.toggleXray(); PB.toggleXray();
    const n1 = PB.undo.length;
    const r = PB.level.rooms.find(x => !x.outdoor), name0 = r.name; r.name = 'Layer test room'; PB.commit('Renamed');
    PB.toggleLayers(true); document.querySelector('#layers-pop [data-on="site"]').click();
    PB.doUndo(); await new Promise(res => setTimeout(res, 200));
    const r2 = PB.level.rooms.find(x => x.id === r.id);
    return { n0, n1, back: r2.name === name0, site: PB.project.settings.layers3d.site.on, xray: PB.project.settings.layers3d.xray };
  });
  ok(U.n0 === U.n1, 'A4. a layer change is not an Undo step', U);
  ok(U.back && U.site === false && U.xray === true, 'A4. Undo takes back the drawing change and keeps the layers', U);
  await A.ev(() => document.querySelector('#layers-pop [data-on="site"]').click());

  // 5. pricing
  await press(p, '#v-price'); await sleep(600);
  const P0 = await A.ev(() => { const d = document.querySelector('#price-dock'); return { open: !d.hidden, text: d.innerText, groups: [...d.querySelectorAll('details[data-g]')].map(g => g.dataset.g), missing: +((d.querySelector('[data-missing]') || {}).dataset || {}).missing || 0, noprice: d.querySelectorAll('.noprice').length, grand: PlanBuilder.takeoffNow().totals.grand, lines: PlanBuilder.takeoffNow().lines.length }; });
  ok(P0.open && P0.groups.includes('walls') && P0.groups.includes('roof') && P0.groups.includes('finish'), 'A5. 💲 Pricing opens with lines by layer', P0.groups);
  ok(P0.grand === 0 && P0.missing === P0.lines && P0.noprice === P0.lines && /no price — not in the total/.test(P0.text), 'A5. nothing priced at the start (no made-up prices): every line "— no price", counted', { grand: P0.grand, missing: P0.missing, lines: P0.lines });
  ok(!/NaN|undefined|Infinity/.test(P0.text), 'A5. no NaN / undefined');
  const line = await A.ev(() => { const i = document.querySelector('#price-dock details[data-g="walls"] [data-price^="p:"]'); const tr = i.closest('tr'); return { key: i.dataset.price, qty: parseFloat(tr.children[1].textContent.replace(/,/g, '')) }; });
  await p.fill(`#price-dock [data-price="${line.key}"]`, '2.5'); await p.press(`#price-dock [data-price="${line.key}"]`, 'Enter'); await p.$eval(`#price-dock [data-price="${line.key}"]`, e => e.blur()).catch(() => {});
  await sleep(600);
  const P1 = await A.ev(k => { const d = document.querySelector('#price-dock'); const T = PlanBuilder.takeoffNow(); const l = T.lines.find(x => x.productId === k.slice(2)); const sub = d.querySelector('[data-sub="walls"]').textContent; return { price: l && l.price, qty: l && l.qty, total: l && l.total, from: l && l.priced, grand: T.totals.grand, direct: T.lines.reduce((a, x) => a + x.total, 0), missing: +d.querySelector('[data-missing]').dataset.missing, sub, head: d.querySelector('[data-grand]').textContent, saved: PlanBuilder.project.unitPrices }; }, line.key);
  ok(P1.price === 2.5 && P1.from === 'plan' && Math.abs(P1.total - P1.qty * 2.5) < 0.01, 'A5. a unit price typed for one line prices it: qty × $2.50', P1);
  ok(P1.grand > 0 && Math.abs(P1.direct - P1.total) < 0.01, 'A5. the total is that line only (the lines with no price add $0)', { grand: P1.grand, direct: P1.direct });
  ok(P1.missing === P0.missing - 1, 'A5. the count of lines with no price goes down by one and is still shown', { before: P0.missing, after: P1.missing });
  ok(Math.abs(+P1.sub.replace(/[$,]/g, '') - P1.total) < 0.011 && Math.abs(+P1.head.replace(/[$,]/g, '') - P1.grand) < 0.011, 'A5. the walls subtotal and the panel total follow', { sub: P1.sub, head: P1.head });
  await shot(A, 'pblayers-A5-pricing');

  // 6. save → reload
  const keep = await A.ev(() => ({ id: PlanBuilder.project.id, layers: JSON.stringify(PlanBuilder.project.settings.layers3d), prices: JSON.stringify(PlanBuilder.project.unitPrices), grand: PlanBuilder.takeoffNow().totals.grand }));
  await sleep(1200);   // saved once the edits stop
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan, null, { timeout: 60000 });
  await sleep(1000);
  const back = await A.ev(() => ({ id: PlanBuilder.project.id, layers: JSON.stringify(PlanBuilder.project.settings.layers3d), prices: JSON.stringify(PlanBuilder.project.unitPrices), grand: PlanBuilder.takeoffNow().totals.grand }));
  ok(back.id === keep.id && back.layers === keep.layers, 'A6. after a reload the layers and X-ray are kept', back.layers);
  ok(back.prices === keep.prices && Math.abs(back.grand - keep.grand) < 0.01, 'A6. …and the typed price and the total', { prices: back.prices, grand: back.grand });
  await A.ev(() => PlanBuilder.setView('3d'));
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.root.children.length > 0, null, { timeout: 240000 });
  await sleep(1500);
  const wb = await shown3D(p, 'walls'), fb = await shown3D(p, 'frame');
  ok(wb.transparent === wb.n && wb.n > 0 && fb.n > 0, 'A6. the 3D comes back see-through, with the framing', { walls: wb.n, frame: fb.n });
  await A.ev(() => PlanBuilder.exportAs('json'));
  await sleep(1500);
  const jf = A.downloads.find(f => /\.json$/.test(f));
  let job = null; try { job = JSON.parse(fs.readFileSync(jf, 'utf8')); } catch (e) { /* none */ }
  const jp = job && (job.project || job);
  ok(!!jp && jp.settings && jp.settings.layers3d && jp.settings.layers3d.xray === true && jp.unitPrices && Object.keys(jp.unitPrices).length === 1, 'A6. Save to computer: the job file carries the layers and the typed price', jf);
  ok(A.errs.length === 0, 'A7. no page errors', A.errs);
  ok(A.dialogs.length === 0, 'A7. no blocking pop-ups', A.dialogs);
  await A.close();

  /* the flag turns it back on (a tester's switch, one browser) */
  A = await H.computer('pb', { build, init: [FRESH, `try{localStorage.setItem('pb.feature.mitigation','1')}catch(e){}`] }); ALL.push(A); p = A.page();
  await p.goto('http://app.local/planbuilder/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.PlanBuilder && PlanBuilder.project && PlanBuilder.plan, null, { timeout: 60000 });
  const on = await A.ev(() => { PlanBuilder.select(null); return [...document.querySelectorAll('#props select')].some(s => [...s.options].some(o => /Water damage/.test(o.text))); });
  ok(on, 'A1. with the flag on, the water damage job type is back (one switch)');
  await A.close();

  /* ══ B. phone ══ */
  console.log('B. phone 390 px');
  A = await open({ mobile: true }); ALL.push(A); p = A.page();
  ok(await docOver(p) <= 1, 'B. no sideways scroll at open', await docOver(p));
  await A.ev(() => PlanBuilder.setView('3d'));
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.root.children.length > 0, null, { timeout: 240000 });
  await sleep(1500);
  const tapSel = async sel => { const b = await A.ev(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, hit: !!hit && (hit === e || e.contains(hit)) }; }, sel); if (b && b.hit) await p.touchscreen.tap(b.x, b.y); return b || {}; };
  await reveal(p, '#v-layers'); let t = await tapSel('#v-layers'); await sleep(500);
  const sheet = await A.ev(() => { const e = document.querySelector('#layers-pop'), r = e.getBoundingClientRect(); return { open: !e.hidden, inside: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.top >= 0, w: Math.round(r.width) }; });
  ok(t.hit && sheet.open && sheet.inside, 'B. ▤ Layers opens as a sheet on screen', { t, sheet });
  t = await tapSel('#layers-pop [data-xray]'); await sleep(800);
  ok(t.hit && await A.ev(() => PlanBuilder.project.settings.layers3d.xray === true), 'B. X-ray takes a tap', t);
  ok((await shown3D(p, 'frame')).n > 0, 'B. …the framing shows');
  await shot(A, 'pblayers-B-phone-xray');
  t = await tapSel('#layers-pop [data-x]'); await sleep(300);
  await reveal(p, '#v-price'); t = await tapSel('#v-price'); await sleep(800);
  const ps = await A.ev(() => { const e = document.querySelector('#price-dock'), r = e.getBoundingClientRect(); return { open: !e.hidden, inside: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, inner: e.querySelector('.pr-groups').scrollWidth - e.querySelector('.pr-groups').clientWidth }; });
  ok(t.hit && ps.open && ps.inside && ps.inner <= 1, 'B. 💲 Pricing opens as a sheet on screen, nothing cut off sideways', { t, ps });
  ok(await docOver(p) <= 1, 'B. no sideways page scroll', await docOver(p));
  await shot(A, 'pblayers-B-phone-pricing');
  ok(A.errs.length === 0, 'B. no page errors', A.errs);
  ok(A.dialogs.length === 0, 'B. no blocking pop-ups', A.dialogs);
  await A.close();
} catch (e) {
  fail++; console.log('  ✗ FAIL the run stopped: ' + String(e && e.stack || e).slice(0, 1500));
  for (const X of ALL) { try { await shot(X, 'pblayers-stopped'); } catch (x) { /* closed */ } }
} finally {
  for (const X of ALL) { try { await X.close(); } catch (e) { /* closed */ } }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
console.log(`PBLAYERS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
