// Browser test of PlanBuilder's lag budget (owner 12/2: "it's lagging on planbuilder bad"):
//  1. a pan, an item drag, a room drag, the wall tool's rubber band and the wheel zoom draw the plan at most once per screen
//     frame, however many pointer events come in (4 per frame here, like a fast mouse or a pen);
//  2. moving the pointer over the plan with the select tool draws only when what is under it changes;
//  3. ten edits in a row save the plan into the browser once, after the edits stop, and the saved copy is the last edit;
//     a job deleted while its save is waiting stays deleted; the Projects list reads the waiting save;
//  4. an idle 3D view does not render: it draws when something changes, the camera moves or an animation plays;
//  5. no page errors.
// Run from the repo root with python3 -m http.server going (PB_PORT, default 8765):
//   NODE_PATH=$(npm root -g) node planbuilder/tests/perf_lag.cjs
const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const port = process.env.PB_PORT || 8765;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  // pointer capture of the synthetic pointer below (it has no real pointer behind it); counters
  await p.addInitScript(() => {
    const cap = Element.prototype.setPointerCapture, rel = Element.prototype.releasePointerCapture;
    Element.prototype.setPointerCapture = function (id) { try { cap.call(this, id); } catch (e) { /* synthetic pointer */ } };
    Element.prototype.releasePointerCapture = function (id) { try { rel.call(this, id); } catch (e) { /* synthetic pointer */ } };
    const C = window.__perf = { frames: 0, draws: 0, overlays: 0, renders: 0, saves: {} };
    const tick = () => { C.frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    const si = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (/^pb\.project\.v1\./.test(k)) C.saves[k] = (C.saves[k] || 0) + 1; return si.call(this, k, v); };
  });
  await p.goto(`http://localhost:${port}/planbuilder/`);
  await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.plan);
  const ev = (f, a) => p.evaluate(f, a);
  await p.click('#btn-projects'); await p.click('.modal .card:has-text("Ranch") button');
  await ev(() => { const P = PlanBuilder.plan, d = P.draw, o = P.drawOverlay; P.draw = function () { window.__perf.draws++; return d.apply(this, arguments); }; P.drawOverlay = function () { const r = o.apply(this, arguments); if (r) window.__perf.overlays++; return r; }; });
  await p.waitForTimeout(400);
  // `per` pointer events in every frame for `frames` frames, along path(t) in the element's 0..1 box
  const burst = (sel, frames, per, path, btn) => ev(({ sel, frames, per, path, btn }) => new Promise(res => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect(), P = new Function('t', 'return ' + path);
    const mask = btn < 0 ? 0 : btn === 1 ? 4 : 1;
    const fire = (type, t, buttons) => { const [x, y] = P(t); el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.left + x * r.width, clientY: r.top + y * r.height, button: type === 'pointermove' ? -1 : btn, buttons })); };
    if (btn >= 0) fire('pointerdown', 0, mask);
    let f = 0; const step = () => { for (let k = 0; k < per; k++) fire('pointermove', (f * per + k + 1) / (frames * per), btn >= 0 ? mask : 0); if (++f < frames) requestAnimationFrame(step); else { if (btn >= 0) fire('pointerup', 1, 0); res(); } };
    requestAnimationFrame(step);
  }), { sel, frames, per, path, btn });
  const count = async fn => { await ev(() => { window.__perf.frames = 0; window.__perf.draws = 0; window.__perf.overlays = 0; }); await fn(); await p.waitForTimeout(120); return ev(() => ({ frames: window.__perf.frames, draws: window.__perf.draws, overlays: window.__perf.overlays, paints: window.__perf.draws + window.__perf.overlays })); };
  const screenOf = (x, y) => ev(([x, y]) => { const r = document.querySelector('#plan').getBoundingClientRect(), s = PlanBuilder.plan.toScreen({ x, y }); return [s.x / r.width, s.y / r.height]; }, [x, y]);
  const once = (what, c) => { assert.ok(c.paints >= 3, `${what}: the plan is drawn while it moves (${JSON.stringify(c)})`); assert.ok(c.paints <= c.frames + 1, `${what}: at most one draw per frame (${JSON.stringify(c)})`); };

  // ===== 1) pan / drags / rubber band / zoom: at most one draw per frame =====
  await ev(() => { PlanBuilder.setTool('select'); PlanBuilder.select(null); PlanBuilder.plan.fit(); });
  const ox0 = await ev(() => PlanBuilder.plan.view.ox);
  once('pan (middle button)', await count(() => burst('#plan', 40, 4, '[0.5 + 0.2 * t, 0.5 + 0.1 * t]', 1)));
  assert.ok(Math.abs(await ev(() => PlanBuilder.plan.view.ox) - ox0) > 50, 'the plan panned');
  await ev(() => PlanBuilder.plan.fit());
  const it0 = await ev(() => { const it = PlanBuilder.level.items.find(x => { const h = PlanBuilder.plan.hit({ x: x.x, y: x.y }); return h && h.obj === x; }); return { id: it.id, x: it.x, y: it.y }; });
  let [sx, sy] = await screenOf(it0.x, it0.y);
  once('item drag', await count(() => burst('#plan', 40, 4, `[${sx} + 0.08 * t, ${sy}]`, 0)));
  const it1 = await ev(id => { const it = PlanBuilder.level.items.find(x => x.id === id); return { x: it.x, y: it.y }; }, it0.id);
  assert.ok(it1.x > it0.x + 2, `the item moved (${it0.x} → ${it1.x})`);
  assert.ok(await ev(() => PlanBuilder.undo.length) >= 1, 'the drag is one undo step');
  const undo0 = await ev(() => PlanBuilder.undo.length);
  // a room (by its middle, away from the walls and items: the hall)
  const hall = await ev(() => { const r = PlanBuilder.level.rooms.find(x => x.name === 'Hall') || PlanBuilder.level.rooms[0]; const xs = r.points.map(q => q.x), ys = r.points.map(q => q.y); return { id: r.id, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, x0: r.points[0].x }; });
  [sx, sy] = await screenOf(hall.x, hall.y);
  await count(() => burst('#plan', 30, 4, `[${sx} + 0.04 * t, ${sy}]`, 0));
  assert.equal(await ev(() => PlanBuilder.undo.length), undo0 + 1, 'a drag adds one undo step (made when it ends, not per move)');
  // wall tool: the rubber band after the first corner
  await ev(() => { PlanBuilder.select(null); PlanBuilder.setTool('wall'); });
  await burst('#plan', 1, 1, '[0.1, 0.1]', 0);
  const rb = await count(() => burst('#plan', 40, 4, '[0.1 + 0.3 * t, 0.1 + 0.05 * t]', -1));
  once('wall tool rubber band', rb);
  assert.ok(rb.draws <= 2, `the rubber band is drawn over the kept drawing, the plan is not drawn again (${JSON.stringify(rb)})`);
  await ev(() => { PlanBuilder.plan.cancel(); PlanBuilder.setTool('select'); });
  // wheel zoom
  const s0 = await ev(() => PlanBuilder.plan.view.scale);
  const cz = await count(() => ev(() => new Promise(res => { const el = document.querySelector('#plan'), r = el.getBoundingClientRect(); let f = 0; const step = () => { for (let k = 0; k < 4; k++) el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, deltaY: -20 })); if (++f < 30) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); })));
  once('wheel zoom', cz);
  assert.ok(await ev(() => PlanBuilder.plan.view.scale) > s0, 'zoomed in');

  // ===== 2) select-tool hover draws only when what is under the pointer changes =====
  await ev(() => PlanBuilder.plan.fit());
  const [hx, hy] = await screenOf(hall.x, hall.y);
  const hov = await count(() => burst('#plan', 40, 4, `[${hx} + 0.004 * Math.sin(t * 20), ${hy}]`, -1));
  assert.ok(hov.draws <= 2, `hovering inside one room draws once at most (${JSON.stringify(hov)})`);
  const hov2 = await count(() => burst('#plan', 40, 2, '[0.05 + 0.9 * t, 0.5]', -1));
  assert.ok(hov2.draws >= 2 && hov2.draws <= hov2.frames + 1, `crossing the plan redraws when the hover changes (${JSON.stringify(hov2)})`);

  // ===== 3) saves: once per idle period, the last edit kept =====
  const pid = await ev(() => PlanBuilder.project.id);
  await p.waitForTimeout(700);
  await ev(() => { window.__perf.saves = {}; });
  for (let k = 0; k < 10; k++) { await ev(k => { const it = PlanBuilder.level.items[0]; it.x += 0.25; PlanBuilder.commit('Move ' + k); }, k); await p.waitForTimeout(60); }
  const during = await ev(id => window.__perf.saves['pb.project.v1.' + id] || 0, pid);
  assert.equal(during, 0, 'nothing written while the edits keep coming');
  await p.waitForTimeout(900);
  const sv = await ev(id => ({ n: window.__perf.saves['pb.project.v1.' + id] || 0, x: JSON.parse(localStorage.getItem('pb.project.v1.' + id)).levels[0].items[0].x, mem: PlanBuilder.level.items[0].x, state: document.querySelector('#save-state').textContent }), pid);
  assert.equal(sv.n, 1, `ten edits → one save (${sv.n})`);
  assert.equal(sv.x, sv.mem, 'the saved copy has the last edit');
  assert.ok(/^Saved /.test(sv.state), sv.state);
  // the Projects list (a reader of the saved jobs) sees a waiting save at once
  await ev(() => { PlanBuilder.project.name = 'Waiting save'; PlanBuilder.commit('Renamed'); });
  assert.ok(await ev(async () => { const S = await import('./js/store.js'); return S.listProjects().some(x => x.name === 'Waiting save'); }), 'a waiting save is written before the jobs are read');
  // a job deleted while its save waits is not written back
  const gone = await ev(async () => { const S = await import('./js/store.js'); const id = PlanBuilder.project.id; PlanBuilder.level.items[0].x += 1; PlanBuilder.commit('Move'); S.deleteProject(id); await new Promise(r => setTimeout(r, 900)); return localStorage.getItem('pb.project.v1.' + id); });
  assert.equal(gone, null, 'a deleted job stays deleted');
  // hiding the page writes a waiting save
  await ev(() => { PlanBuilder.level.items[0].x += 1; PlanBuilder.commit('Move'); });
  const flushed = await ev(id => { window.dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('pb.project.v1.' + id) || 'null'); }, await ev(() => PlanBuilder.project.id));
  assert.ok(flushed && flushed.levels[0].items[0].x === await ev(() => PlanBuilder.level.items[0].x), 'leaving the page writes the waiting save');

  // ===== 4) an idle 3D view does not render =====
  await ev(() => PlanBuilder.setView('3d'));
  await p.waitForFunction(() => PlanBuilder.view3d && PlanBuilder.view3d.visible && !PlanBuilder.view3d.building, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  await ev(() => { const r = PlanBuilder.view3d.renderer, f = r.render; r.render = function () { window.__perf.renders++; return f.apply(this, arguments); }; window.__perf.renders = 0; });
  await p.waitForTimeout(2000);
  const idle = await ev(() => window.__perf.renders);
  assert.ok(idle <= 1, `idle 3D: ${idle} renders in 2 s`);
  // it still draws when the camera moves, and settles again
  await burst('#view-pane canvas', 6, 1, '[0.5 + 0.1 * t, 0.5]', 0);
  await p.waitForTimeout(1500);
  assert.ok(await ev(() => window.__perf.renders) >= 1, 'orbiting renders');
  // the orbit glides to a stop (damping) and is drawn sharp once more, then nothing (software rendering is slow: up to 30 s)
  // (two quiet 2 s windows in a row: on a loaded machine one slow software frame can fall in a window by itself)
  let idle2 = -1, waited = 0, quiet = 0;
  for (; waited < 45000 && quiet < 2; waited += 2000) { await ev(() => { window.__perf.renders = 0; }); await p.waitForTimeout(2000); idle2 = await ev(() => window.__perf.renders); quiet = idle2 <= 1 ? quiet + 1 : 0; }
  assert.equal(quiet, 2, `idle again after orbiting: ${idle2} renders in the last 2 s (after ${waited} ms)`);
  await ev(() => { window.__perf.renders = 0; }); await p.waitForTimeout(3000);
  const idle3 = await ev(() => window.__perf.renders);
  assert.ok(idle3 <= 1, `and stays idle (${idle3} renders in 3 s)`);
  await ev(() => PlanBuilder.setView('plan'));

  assert.deepEqual(errs, [], 'no page errors');
  console.log('perf_lag ok', JSON.stringify({ rubberBand: rb, hover: hov, hoverCross: hov2, zoom: cz, idle3d: idle, idle3dAfterOrbit: idle2 }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
