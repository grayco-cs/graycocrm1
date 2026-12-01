// Drawing the water-damage marking and the drying log on a 2D canvas: affected areas (hatched), flood cuts, the source
// of loss pin, moisture points and drying equipment, colored for one day of the drying log. Used by the plan editor
// (over the plan) and by the customer "Drying & repairs" view (dryview.js, with its own simple plan underneath).

import { polyArea, centroid, bbox } from './geom.js';
import { roomWD, roomEdges, pointState, stateColor, equipOn, equipKind, roomDryState, worstState, fmtH } from './water.js';

export const AREA_BLUE = '#2f7fd8';

function path(ctx, T, pts) { ctx.beginPath(); pts.forEach((p, i) => { const s = T.toScreen(p); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath(); }
function hatch(ctx, T, pts, color, step = 9, cross) {
  ctx.save(); path(ctx, T, pts); ctx.clip();
  const b = bbox(pts), a0 = T.toScreen({ x: b.x, y: b.y }), a1 = T.toScreen({ x: b.x + b.w, y: b.y + b.h });
  const H = a1.y - a0.y;
  ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath();
  for (let k = a0.x - H; k < a1.x; k += step) { ctx.moveTo(k, a1.y); ctx.lineTo(k + H, a0.y); if (cross) { ctx.moveTo(k, a0.y); ctx.lineTo(k + H, a1.y); } }
  ctx.stroke(); ctx.restore();
}
function label(ctx, x, y, text, color, bg, size = 11, bold) {
  ctx.font = `${bold ? '700 ' : '600 '}${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 8, h = size + 6;
  ctx.fillStyle = bg || 'rgba(255,255,255,.88)'; roundRect(ctx, x - w / 2, y - h / 2, w, h, 4); ctx.fill();
  ctx.fillStyle = color || '#1b2330'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// The color of an affected floor / wall: the worst reading point there that day; blue when nothing is read yet.
export function areaColor(P, r, day, surface) {
  const st = roomDryState(P, r, day, surface);
  return st && st.status !== 'none' ? stateColor(st) : AREA_BLUE;
}

export function drawWaterOverlay(ctx, T, P, level, day, opts = {}) {
  const W = P.water; const sel = opts.sel || null, s = T.scale;
  // affected floors and ceilings, flood cuts
  level.rooms.forEach(r => {
    if (!r.wd) return;
    const wd = roomWD(r);
    const fc = areaColor(P, r, day, 'floor');
    wd.floor.forEach((pts, k) => {
      path(ctx, T, pts); ctx.globalAlpha = 0.22; ctx.fillStyle = fc; ctx.fill(); ctx.globalAlpha = 1;
      hatch(ctx, T, pts, fc, 8);
      path(ctx, T, pts); ctx.setLineDash([6, 3]); ctx.strokeStyle = fc; ctx.lineWidth = sel && sel.kind === 'wd-area' && sel.id === `${r.id}|floor|${k}` ? 3.5 : 2; ctx.stroke(); ctx.setLineDash([]);
      if (opts.labels !== false && s > 6) { const c = T.toScreen(centroid(pts)); label(ctx, c.x, c.y + 24, `Wet floor ${Math.round(polyArea(pts))} SF`, '#fff', fc, 10, true); }
    });
    wd.ceil.forEach((pts, k) => {
      hatch(ctx, T, pts, 'rgba(123,79,214,.75)', 12, true);
      path(ctx, T, pts); ctx.setLineDash([2, 4]); ctx.strokeStyle = '#7b4fd6'; ctx.lineWidth = sel && sel.kind === 'wd-area' && sel.id === `${r.id}|ceil|${k}` ? 3.5 : 2; ctx.stroke(); ctx.setLineDash([]);
      if (opts.labels !== false && s > 6) { const c = T.toScreen(centroid(pts)); label(ctx, c.x, c.y - 26, `Wet ceiling ${Math.round(polyArea(pts))} SF`, '#fff', '#7b4fd6', 10, true); }
    });
    const wc = areaColor(P, r, day, 'wall');
    roomEdges(r).forEach(e => {
      const h = +wd.cuts[e.i] || 0; if (h <= 0) return;
      const off = 0.42, a = T.toScreen({ x: e.a.x + e.inward.x * off, y: e.a.y + e.inward.y * off }), b = T.toScreen({ x: e.b.x + e.inward.x * off, y: e.b.y + e.inward.y * off });
      ctx.strokeStyle = wc; ctx.lineWidth = Math.max(4, Math.min(9, s * 0.45)); ctx.lineCap = 'butt'; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
      // little ticks = the cut line
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
      if (opts.labels !== false && s > 5 && e.len > 3) { const m = { x: (a.x + b.x) / 2 + e.inward.x * 13, y: (a.y + b.y) / 2 + e.inward.y * 13 }; label(ctx, m.x, m.y, `cut ${fmtH(h)}`, '#fff', wc, 9, true); }
    });
  });
  if (!W) return;
  // equipment that is running that day
  W.equip.filter(e => e.levelId === level.id && (!day || equipOn(e, day) || opts.allEquip)).forEach(e => {
    const k = equipKind(e.kind), c = T.toScreen(e), on = !day || equipOn(e, day);
    const w = Math.max(22, Math.min(34, s * 1.6)), h = Math.max(14, Math.min(20, s * 1.0));
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate((e.rot || 0) * Math.PI / 180);
    ctx.globalAlpha = on ? 1 : 0.35;
    ctx.fillStyle = k.color; roundRect(ctx, -w / 2, -h / 2, w, h, 4); ctx.fill();
    ctx.strokeStyle = sel && sel.kind === 'wd-eq' && sel.id === e.id ? '#ffd54a' : '#fff'; ctx.lineWidth = sel && sel.kind === 'wd-eq' && sel.id === e.id ? 3 : 1.5; ctx.stroke();
    if (e.kind === 'am') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(w / 2 + 2, -4); ctx.lineTo(w / 2 + 9, 0); ctx.lineTo(w / 2 + 2, 4); ctx.closePath(); ctx.fill(); }
    ctx.rotate(-(e.rot || 0) * Math.PI / 180);
    ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(h * 0.6)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(k.short, 0, 0.5);
    ctx.restore(); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  });
  // moisture points
  W.points.filter(p => p.levelId === level.id).forEach(p => {
    const st = pointState(p, day), c = T.toScreen(p), col = stateColor(st), R = Math.max(6, Math.min(10, s * 0.5));
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath();
    if ((p.surface || 'floor') === 'wall') { ctx.moveTo(c.x, c.y - R - 1); ctx.lineTo(c.x + R + 1, c.y); ctx.lineTo(c.x, c.y + R + 1); ctx.lineTo(c.x - R - 1, c.y); ctx.closePath(); }
    else ctx.arc(c.x, c.y, R, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    if (sel && sel.kind === 'wd-pt' && sel.id === p.id) { ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.x, c.y, R + 5, 0, Math.PI * 2); ctx.stroke(); }
    if (opts.labels !== false && s > 5) {
      const txt = (p.name || '') + (st.v != null ? ` · ${st.v}` : '');
      if (txt.trim()) label(ctx, c.x, c.y - R - 9, txt, '#1b2330', 'rgba(255,255,255,.9)', 9);
    }
  });
  // source of loss
  W.sources.filter(x => x.levelId === level.id).forEach(src => {
    const c = T.toScreen(src), R = 11;
    ctx.save();
    ctx.fillStyle = '#0e5ec9'; ctx.strokeStyle = sel && sel.kind === 'wd-src' && sel.id === src.id ? '#ffd54a' : '#fff'; ctx.lineWidth = sel && sel.kind === 'wd-src' && sel.id === src.id ? 3.5 : 2;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.bezierCurveTo(c.x - R, c.y - R * 1.3, c.x - R, c.y - R * 2.6, c.x, c.y - R * 2.6); ctx.bezierCurveTo(c.x + R, c.y - R * 2.6, c.x + R, c.y - R * 1.3, c.x, c.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y - R * 1.75, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (opts.labels !== false) label(ctx, c.x, c.y - R * 2.6 - 11, 'Source: ' + (src.text || 'source of loss') + (src.cat ? ` · Cat ${src.cat}` : '') + (src.cls ? ` · Class ${src.cls}` : ''), '#fff', '#0e5ec9', 10, true);
  });
}

// A simple plan for views that are not the editor: rooms (light), walls (dark), room names.
export function drawPlanBase(ctx, T, level, opts = {}) {
  const dark = !!opts.dark;
  level.rooms.forEach(r => {
    path(ctx, T, r.points); ctx.fillStyle = r.outdoor ? (dark ? '#1d2a22' : '#eef3ea') : (opts.roomFill ? opts.roomFill(r) : (dark ? '#1c2433' : '#f6f4ef')); ctx.fill();
  });
  ctx.strokeStyle = dark ? '#d8dee9' : '#2b3442'; ctx.lineCap = 'square';
  level.walls.forEach(w => {
    const a = T.toScreen(w.a), b = T.toScreen(w.b);
    ctx.lineWidth = Math.max(2, (w.thickness || 0.4) * T.scale); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  });
  // door gaps
  ctx.strokeStyle = opts.bg || (dark ? '#121826' : '#ffffff');
  level.openings.forEach(o => {
    const w = level.walls.find(x => x.id === o.wallId); if (!w) return;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, d = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t };
    const a = T.toScreen({ x: c.x - d.x * o.width / 2, y: c.y - d.y * o.width / 2 }), b = T.toScreen({ x: c.x + d.x * o.width / 2, y: c.y + d.y * o.width / 2 });
    ctx.lineWidth = Math.max(1.5, (w.thickness || 0.4) * T.scale - 1.5); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    if ((o.type || '') === 'window') { ctx.save(); ctx.strokeStyle = dark ? '#7fb3ff' : '#5b8fd6'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore(); }
  });
  if (opts.names !== false) level.rooms.forEach(r => {
    if (r.outdoor) return;
    const c = T.toScreen(centroid(r.points));
    ctx.font = `600 ${Math.max(10, Math.min(13, T.scale * 0.7))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = dark ? '#e9eef7' : '#2b3442';
    ctx.fillText(r.name, c.x, c.y + 4); ctx.textAlign = 'start';
  });
}

// A view that fits the level into w × h pixels.
export function fitTransform(level, w, h, pad = 30) {
  const pts = []; level.walls.forEach(x => pts.push(x.a, x.b)); level.rooms.forEach(r => pts.push(...r.points));
  const b = pts.length ? bbox(pts) : { x: 0, y: 0, w: 10, h: 10 };
  const scale = Math.min((w - pad * 2) / Math.max(1, b.w), (h - pad * 2) / Math.max(1, b.h));
  const ox = (w - b.w * scale) / 2 - b.x * scale, oy = (h - b.h * scale) / 2 - b.y * scale;
  return { scale, toScreen: p => ({ x: p.x * scale + ox, y: p.y * scale + oy }), toWorld: (x, y) => ({ x: (x - ox) / scale, y: (y - oy) / scale }) };
}
export { worstState };
