// "💧 Drying & repairs" — the customer's view of a water / fire damage job: no prices, plain words, the drying
// timeline played back on the drawing, each room's status (Wet / Drying / Dry / Repairs in progress / Done), and photos.
//
// Self-contained so a later portal page can embed it: renderDryingView(project, opts) → an element (its own styles,
// its own drawing; needs only the project's JSON and this folder's water*.js / geom.js). PlanBuilder shows it from
// 👁 Customer view → 💧 Drying & repairs. It is NOT wired into the customer portal.
//   opts: { day 'YYYY-MM-DD', today 'YYYY-MM-DD', onClose(), onDay(day), dark, autoplay }

import { ensureWater, timeline, dryBy, roomStatus, ROOM_STATUS, STATUS_COLOR, pointsIn, pointState, stateColor, readingsUpTo, equipOn, equipKind, repairLines, isRepairLine, materialName, parseT, damageQty, fmtH, setToday, today as todayOf, roomAffected, EQUIP } from './water.js';
import { drawPlanBase, drawWaterOverlay, fitTransform } from './water2d.js';

const CSS = `
.pbdry{--bg:#f7f8fb;--card:#fff;--ink:#1b2330;--muted:#5b6678;--line:#e2e6ee;--accent:#0e5ec9;font:14px/1.45 Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:var(--ink);background:var(--bg);min-height:100%;box-sizing:border-box}
.pbdry.dark{--bg:#0f1522;--card:#161e2e;--ink:#e9eef7;--muted:#9aa6ba;--line:#26314a;--accent:#5aa2ff}
.pbdry *{box-sizing:border-box}
.pbdry .dv-wrap{max-width:1180px;margin:0 auto;padding:18px 16px 40px}
.pbdry .dv-top{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}
.pbdry h1{font:700 24px/1.2 'Space Grotesk',Inter,system-ui,sans-serif;margin:0}
.pbdry h2{font:600 17px/1.3 Inter,system-ui,sans-serif;margin:22px 0 10px}
.pbdry .dv-sub{color:var(--muted);margin-top:3px}
.pbdry .dv-x{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:7px 12px;font:inherit;cursor:pointer}
.pbdry .dv-loss{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:10px;padding:10px 14px;margin:14px 0}
.pbdry .dv-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.pbdry .dv-chip{display:inline-flex;align-items:center;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-weight:600}
.pbdry .dv-dot{width:10px;height:10px;border-radius:50%;display:inline-block}
.pbdry .dv-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
@media (max-width:820px){.pbdry .dv-grid{grid-template-columns:1fr}}
.pbdry .dv-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.pbdry canvas.dv-plan{width:100%;height:auto;display:block;border-radius:8px;background:#fff}
.pbdry.dark canvas.dv-plan{background:#121826}
.pbdry .dv-time{display:flex;align-items:center;gap:10px;margin:10px 0 4px;flex-wrap:wrap}
.pbdry .dv-time input[type=range]{flex:1;min-width:160px;accent-color:var(--accent)}
.pbdry .dv-play{border:0;background:var(--accent);color:#fff;border-radius:8px;padding:7px 14px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}
.pbdry .dv-day{font-weight:700;min-width:170px}
.pbdry .dv-legend{display:flex;flex-wrap:wrap;gap:12px;color:var(--muted);font-size:12px;margin-top:6px}
.pbdry .dv-legend i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:4px;vertical-align:-2px}
.pbdry .dv-rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.pbdry .dv-room h3{margin:0 0 4px;font:600 16px Inter,system-ui,sans-serif;display:flex;justify-content:space-between;gap:8px;align-items:center}
.pbdry .dv-badge{color:#fff;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;white-space:nowrap}
.pbdry .dv-room p{margin:4px 0;color:var(--muted)}
.pbdry .dv-room ul{margin:4px 0 6px 18px;padding:0}
.pbdry .dv-room li{margin:2px 0}
.pbdry .dv-st{font-size:11px;font-weight:700;border-radius:6px;padding:1px 6px;margin-left:6px;border:1px solid var(--line);color:var(--muted)}
.pbdry .dv-st.done{background:#1d7a3c;color:#fff;border-color:#1d7a3c}.pbdry .dv-st.progress{background:#2f7fd8;color:#fff;border-color:#2f7fd8}
.pbdry .dv-ph{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.pbdry .dv-ph img{width:86px;height:64px;object-fit:cover;border-radius:6px}
.pbdry .dv-spark{display:block;margin:4px 0}
.pbdry .dv-note{color:var(--muted);font-size:12px;margin-top:16px}
`;

const NICE_CAT = { 1: 'clean water (like a supply line)', 2: 'gray water — some contamination, so it is cleaned and treated', 3: 'contaminated water — handled with extra care, wet materials are removed' };
const plainLine = s => String(s || '').replace(/^R&R\s+/i, 'Remove and replace ').replace(/^(D&R|Detach & reset)\s+/i, 'Take off and put back ').replace(/^Remove\s+/i, 'Remove ').replace(/\s+-\s+/g, ' – ');
const fmtDay = (d, long) => { const t = parseT(d); return t ? t.toLocaleDateString('en-US', long ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }) : ''; };
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
  kids.flat().forEach(k => { if (k == null || k === false) return; e.append(k.nodeType ? k : document.createTextNode(String(k))); });
  return e;
}
function spark(pt, day, w = 140, h = 34) {
  const rs = readingsUpTo(pt, day); if (rs.length < 1) return null;
  const vs = rs.map(r => +r.v), goal = pointState(pt, day).goal, hi = Math.max(...vs, goal) * 1.05, lo = Math.min(...vs, goal) * 0.9;
  const X = i => 4 + (rs.length === 1 ? (w - 8) / 2 : i * (w - 8) / (rs.length - 1)), Y = v => h - 4 - (v - lo) / Math.max(1e-6, hi - lo) * (h - 8);
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  s.setAttribute('width', w); s.setAttribute('height', h); s.setAttribute('class', 'dv-spark'); s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const g = document.createElementNS(ns, 'line'); Object.entries({ x1: 0, x2: w, y1: Y(goal), y2: Y(goal), stroke: '#2fa84f', 'stroke-dasharray': '3 3', 'stroke-width': 1 }).forEach(([k, v]) => g.setAttribute(k, v)); s.append(g);
  const pl = document.createElementNS(ns, 'polyline'); pl.setAttribute('points', vs.map((v, i) => `${X(i)},${Y(v)}`).join(' ')); pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', stateColor(pointState(pt, day))); pl.setAttribute('stroke-width', 2); s.append(pl);
  vs.forEach((v, i) => { const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(v)); c.setAttribute('r', 2.5); c.setAttribute('fill', stateColor(pointState(pt, rs[i].t.slice(0, 10)))); s.append(c); });
  return s;
}

export function renderDryingView(project, opts = {}) {
  if (!document.getElementById('pbdry-style')) document.head.append(el('style', { id: 'pbdry-style' }, CSS));
  const P = project; ensureWater(P);
  if (opts.today) setToday(opts.today);
  const days = timeline(P);
  let day = opts.day && days.includes(opts.day) ? opts.day : (days[days.length - 1] || todayOf());
  let levelIx = Math.max(0, P.levels.findIndex(l => P.water.points.some(p => p.levelId === l.id) || l.rooms.some(r => r.wd)));
  const fire = P.type === 'fire';
  const root = el('div', { class: 'pbdry' + (opts.dark ? ' dark' : ''), 'data-pbdry': '1' });
  const wrap = el('div', { class: 'dv-wrap' }); root.append(wrap);
  const cv = el('canvas', { class: 'dv-plan', 'aria-label': 'Drawing of the house with the wet areas and the drying' });
  const dayLbl = el('span', { class: 'dv-day' });
  const slider = el('input', { type: 'range', min: 0, max: Math.max(0, days.length - 1), step: 1, value: Math.max(0, days.indexOf(day)), 'aria-label': 'Day of drying' });
  const playBtn = el('button', { class: 'dv-play', type: 'button' }, '▶ Play');
  const chips = el('div', { class: 'dv-chips' }), rooms = el('div', { class: 'dv-rooms' }), eqLine = el('div', { class: 'dv-sub' });
  let timer = null;

  const src = P.water.sources[0];
  wrap.append(el('div', { class: 'dv-top' },
    el('div', {}, el('h1', {}, P.name || 'Your home'), el('div', { class: 'dv-sub' }, [P.address, fire ? 'Fire damage — cleanup & repairs' : 'Water damage — drying & repairs'].filter(Boolean).join(' · '))),
    opts.onClose ? el('button', { class: 'dv-x', type: 'button', onclick: () => { stop(); opts.onClose(); } }, '✕ Close') : null));
  const lossDate = (src && src.date) || P.dateOfLoss;
  wrap.append(el('div', { class: 'dv-loss' },
    el('b', {}, 'What happened: '), src && src.text ? src.text : (fire ? 'Fire and smoke damage.' : 'Water damage.'), lossDate ? ` (${fmtDay(lossDate, true)})` : '',
    src && src.cat ? el('div', { class: 'dv-sub' }, `The water was ${NICE_CAT[src.cat] || 'category ' + src.cat}.`) : null));
  wrap.append(chips);
  const planCard = el('div', { class: 'dv-card' });
  const lvSel = P.levels.length > 1 ? el('select', { 'aria-label': 'Floor', onchange: e => { levelIx = +e.target.value; draw(); } }, ...P.levels.map((l, i) => { const o = el('option', { value: i }, l.name); if (i === levelIx) o.selected = true; return o; })) : null;
  planCard.append(el('div', { class: 'dv-time' }, playBtn, slider, dayLbl, lvSel), eqLine, cv,
    el('div', { class: 'dv-legend' }, el('span', {}, el('i', { style: 'background:#d63b2f' }), 'Wet'), el('span', {}, el('i', { style: 'background:#e8b923' }), 'Drying'), el('span', {}, el('i', { style: 'background:#2fa84f' }), 'Dry (reached its goal)'), el('span', {}, el('i', { style: 'background:#2f7fd8;border-radius:3px' }), 'Wet area / drying equipment'), el('span', {}, el('i', { style: 'background:#0e5ec9' }), 'Where the water came from')));
  const side = el('div', { class: 'dv-card' });
  wrap.append(el('div', { class: 'dv-grid' }, planCard, side));
  wrap.append(el('h2', {}, 'Room by room'), rooms);
  wrap.append(el('div', { class: 'dv-note' }, 'Dots are the spots we check with a moisture meter. A spot is dry when it reaches its drying goal (the reading of the same material in a dry part of the house). Drying equipment stays until every spot is dry.'));

  function draw() {
    const level = P.levels[levelIx] || P.levels[0];
    const w = Math.max(280, planCard.clientWidth - 28 || 640), h = Math.round(w * 0.62), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = opts.dark ? '#121826' : '#ffffff'; ctx.fillRect(0, 0, w, h);
    const T = fitTransform(level, w, h, 34);
    drawPlanBase(ctx, T, level, { dark: opts.dark, bg: opts.dark ? '#121826' : '#ffffff', roomFill: r => { const s = roomStatus(P, r, day); return s === 'none' ? (opts.dark ? '#1c2433' : '#f6f4ef') : hexA(STATUS_COLOR[s], 0.12); } });
    drawWaterOverlay(ctx, T, P, level, day, { labels: true });
  }
  function summary() {
    const dayN = days.indexOf(day) + 1;
    dayLbl.textContent = days.length ? `Day ${dayN} of ${days.length} · ${fmtDay(day, true)}` : fmtDay(day, true);
    const all = []; P.levels.forEach(l => l.rooms.forEach(r => { if (roomAffected(P, r)) all.push([l, r]); }));
    const counts = {}; all.forEach(([, r]) => { const s = roomStatus(P, r, day); counts[s] = (counts[s] || 0) + 1; });
    chips.innerHTML = '';
    ['wet', 'drying', 'dry', 'repairs', 'done', 'check'].forEach(k => { if (counts[k]) chips.append(el('span', { class: 'dv-chip', 'data-status': k }, el('span', { class: 'dv-dot', style: `background:${STATUS_COLOR[k]}` }), `${counts[k]} ${ROOM_STATUS[k].toLowerCase()}`)); });
    const D = dryBy(P, day);
    if (D.points) chips.append(el('span', { class: 'dv-chip' }, `${D.dry} of ${D.points} spots dry`));
    if (D.allDry && D.dryOn) chips.append(el('span', { class: 'dv-chip', style: 'border-color:#2fa84f' }, `✓ Everything dry ${fmtDay(D.dryOn)}`));
    else if (D.projected) chips.append(el('span', { class: 'dv-chip' }, `Expected dry about ${fmtDay(D.projected)}`));
    const run = {}; P.water.equip.forEach(e => { if (equipOn(e, day)) run[e.kind] = (run[e.kind] || 0) + 1; });
    const PLAIN = { am: ['air mover', 'air movers'], lgr: ['dehumidifier', 'dehumidifiers'], conv: ['dehumidifier', 'dehumidifiers'], scrub: ['air scrubber', 'air scrubbers'], inject: ['wall-drying system', 'wall-drying systems'] };
    const words = EQUIP.filter(k => run[k.id]).map(k => `${run[k.id]} ${PLAIN[k.id][run[k.id] > 1 ? 1 : 0]}`);
    eqLine.textContent = words.length ? 'Running this day: ' + words.join(', ') : (days.length ? 'No drying equipment running this day.' : '');
    // the side card: drying progress in words
    side.innerHTML = '';
    side.append(el('h3', { style: 'margin:0 0 6px;font:600 16px Inter,system-ui,sans-serif' }, 'Drying'));
    if (!D.points) side.append(el('p', { class: 'dv-sub' }, 'Moisture readings will show here once we start drying.'));
    else {
      side.append(el('p', {}, D.allDry ? `Every spot we measure has reached its drying goal${D.dryOn ? ' (' + fmtDay(D.dryOn, true) + ')' : ''}. The house is ready for repairs.` : `${D.dry} of ${D.points} spots have reached their drying goal.` + (D.projected ? ` At this pace everything should be dry about ${fmtDay(D.projected, true)}.` : '')));
      const ready = all.filter(([, r]) => ['dry', 'repairs', 'done'].includes(roomStatus(P, r, day))).map(([, r]) => r.name);
      if (ready.length && !D.allDry) side.append(el('p', { class: 'dv-sub' }, 'Dry now: ' + ready.join(', ')));
    }
    const photos = [P.cover, ...all.flatMap(([, r]) => r.photos || [])].filter(Boolean).slice(0, 6);
    if (photos.length) side.append(el('h3', { style: 'margin:12px 0 6px;font:600 16px Inter,system-ui,sans-serif' }, 'Photos'), el('div', { class: 'dv-ph' }, ...photos.map(s => el('img', { src: s, alt: '' }))));
    // rooms
    rooms.innerHTML = '';
    all.forEach(([l, r]) => {
      const s = roomStatus(P, r, day);
      const card = el('div', { class: 'dv-card dv-room', 'data-room': r.name, 'data-status': s });
      card.append(el('h3', {}, (P.levels.length > 1 ? l.name + ': ' : '') + r.name, el('span', { class: 'dv-badge', style: `background:${STATUS_COLOR[s]}` }, ROOM_STATUS[s])));
      if (r.damage) card.append(el('p', {}, r.damage));
      const q = damageQty(l, r), bits = [];
      if (q.floorSF > 0.5) bits.push(`${Math.round(q.floorSF)} sq ft of wet floor`);
      q.cuts.forEach(c => bits.push(`walls opened ${fmtH(c.h)} up (${Math.round(c.lf)} ft of wall) to dry inside`));
      if (q.ceilSF > 0.5) bits.push(`${Math.round(q.ceilSF)} sq ft of wet ceiling`);
      if (bits.length) card.append(el('p', {}, bits.join(' · ')));
      const pts = pointsIn(P, r);
      if (pts.length) {
        const st = pts.map(p => pointState(p, day));
        card.append(el('p', {}, `Moisture: ${st.filter(x => x.status === 'dry').length} of ${pts.length} spots dry`));
        pts.slice(0, 3).forEach(p => { const sp = spark(p, day); if (sp) card.append(el('div', { style: 'display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)' }, sp, `${p.name || 'Spot'} · ${materialName(p.material)}`)); });
      }
      const eq = P.water.equip.filter(e => e.roomId === r.id && equipOn(e, day));
      if (eq.length) { const c = {}; eq.forEach(e => { c[e.kind] = (c[e.kind] || 0) + 1; }); card.append(el('p', {}, 'Equipment here: ' + Object.entries(c).map(([k, n]) => `${n} ${PLAIN[k][n > 1 ? 1 : 0]}`).join(', '))); }
      const reps = repairLines(P, r);
      if (reps.length) {
        card.append(el('b', {}, 'Repairs'));
        card.append(el('ul', {}, ...reps.map(x => el('li', {}, plainLine(x.name || 'Repair'), el('span', { class: 'dv-st ' + (x.status || '') }, x.status === 'done' ? 'Done' : x.status === 'progress' ? 'In progress' : 'Not started')))));
      }
      if ((r.photos || []).length) card.append(el('div', { class: 'dv-ph' }, ...r.photos.slice(0, 4).map(s2 => el('img', { src: s2, alt: r.name + ' photo' }))));
      rooms.append(card);
    });
    if (!all.length) rooms.append(el('p', { class: 'dv-sub' }, 'No rooms are marked yet.'));
  }
  function setDay(d) { if (!d) return; day = d; slider.value = Math.max(0, days.indexOf(d)); summary(); draw(); if (opts.onDay) opts.onDay(day); }
  function stop() { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play'; }
  slider.addEventListener('input', () => setDay(days[+slider.value]));
  playBtn.addEventListener('click', () => {
    if (timer) return stop();
    if (+slider.value >= days.length - 1) setDay(days[0]);
    playBtn.textContent = '❚❚ Pause';
    timer = setInterval(() => { const i = +slider.value + 1; if (i >= days.length) return stop(); setDay(days[i]); }, opts.speed || 900);
  });
  root.setDay = setDay; root.getDay = () => day; root.days = days;
  root.destroy = () => { stop(); if (ro) ro.disconnect(); if (opts.today) setToday(null); };
  summary();
  let ro = null;
  if (window.ResizeObserver) { ro = new ResizeObserver(() => draw()); ro.observe(planCard); }
  requestAnimationFrame(draw);
  if (opts.autoplay) setTimeout(() => playBtn.click(), 300);
  return root;
}
function hexA(c, a) {
  const m = String(c).match(/^#([0-9a-f]{6})$/i); if (!m) return c;
  const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
export { isRepairLine };
