// The vector drawing on a PDF sheet, read from pdf.js's operator list (not from pixels): every stroked line,
// door-swing arc, circle (grid bubbles, sprinkler heads) and filled shape (poché walls, columns), in sheet
// points with y growing down, with its line weight, grey level and dash. Text comes from getTextContent.
// Pure functions (no page, no pdf.js import) so the tests run them in Node too.

const I = [1, 0, 0, 1, 0, 0];
// p' = m · p  (PDF matrices [a b c d e f])
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const grayOf = a => {
  if (a == null) return 0;
  if (typeof a === 'string') { const h = a.replace('#', ''); if (h.length >= 6) return (parseInt(h.slice(0, 2), 16) + parseInt(h.slice(2, 4), 16) + parseInt(h.slice(4, 6), 16)) / 765; return 0; }
  const v = [a[0], a[1], a[2]].map(Number);
  if (v.some(x => !isFinite(x))) return 0;
  const k = v.some(x => x > 1) ? 255 : 1;
  return (v[0] + v[1] + v[2]) / 3 / k;
};

/**
 * fnArray / argsArray: page.getOperatorList(); OPS: pdfjs OPS; vt: viewport.transform at scale 1 (sheet points, y down).
 * opts.maxSegs: stop collecting after this many lines (huge sheets), opts.keepText.
 * Returns { segs: [{x1,y1,x2,y2,w,g,d}], arcs: [{cx,cy,r,a0,a1,x1,y1,x2,y2,w}], circles: [{cx,cy,r,w,fill}],
 *           fills: [{pts:[[x,y]...], g, rect}], images: [{x,y,w,h}], counts: {paths, text} }
 */
/* + AUTOTAKEOFF round 3: PDF optional-content layers (OCGs: A-WALL, A-DOOR, S-GRID …). The document's id → name map is set once per
   file (setLayerNames, from pdf.getOptionalContentConfig()); each stroke inside a marked "OC" block carries its layer name (ly). */
let LAYER_NAMES = null;
export function setLayerNames(map) { LAYER_NAMES = map && typeof map === 'object' ? map : null; }
export async function layerNamesOf(pdf) {
  try { const cfg = await pdf.getOptionalContentConfig(); const g = cfg && cfg.getGroups ? cfg.getGroups() : null; if (!g) return null;
    const out = {}; for (const [id, x] of (g instanceof Map ? g : Object.entries(g))) if (x && x.name) out[id] = String(x.name); return Object.keys(out).length ? out : null; } catch (e) { return null; }
}
export function geometryFromOps(fnArray, argsArray, OPS, vt = I, opts = {}) {
  const maxSegs = opts.maxSegs || 400000;
  const out = { segs: [], arcs: [], circles: [], fills: [], images: [], counts: { paths: 0, text: 0, truncated: false } };
  const names = opts.layerNames || LAYER_NAMES, oc = []; let ly = null; out.layers = {};   /* marked-content stack: the innermost OC layer wins */
  const curLy = () => { for (let i = oc.length - 1; i >= 0; i--) if (oc[i]) return oc[i]; return null; };
  let st = { m: vt.slice(), lw: 1, dash: false, sg: 0, fg: 0 };
  const stack = [];
  let path = [];   // subpaths: { pts: [[x,y]], curves: [{p0,c1,c2,p3}], closed }
  let cur = null;
  const start = (x, y) => { cur = { pts: [[x, y]], parts: [], closed: false }; path.push(cur); };
  const lineTo = (x, y) => { if (!cur) start(x, y); const p = cur.pts[cur.pts.length - 1]; cur.parts.push({ k: 'l', a: p, b: [x, y] }); cur.pts.push([x, y]); };
  const curveTo = (c1, c2, p3) => { if (!cur) start(c1[0], c1[1]); const p0 = cur.pts[cur.pts.length - 1]; cur.parts.push({ k: 'c', a: p0, c1, c2, b: p3 }); cur.pts.push(p3); };
  const scaleOf = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  const T = (p) => apply(st.m, p[0], p[1]);
  const paint = (stroke, fill) => {
    out.counts.paths++;
    const w = st.lw * scaleOf(st.m);
    path.forEach(sp => {
      // circles: 4 curve pieces of the same radius → one circle
      const cv = sp.parts.filter(p => p.k === 'c');
      if (cv.length >= 3 && cv.length === sp.parts.length) {
        const arcs = cv.map(c => arcOf(T(c.a), T(c.c1), T(c.c2), T(c.b))).filter(Boolean);
        if (arcs.length === cv.length) {
          const span = arcs.reduce((s, a) => s + Math.abs(a.a1 - a.a0), 0), c0 = arcs[0];
          if (span > Math.PI * 1.9 && arcs.every(a => Math.abs(a.r - c0.r) < c0.r * 0.05 && Math.hypot(a.cx - c0.cx, a.cy - c0.cy) < c0.r * 0.08)) { out.circles.push({ cx: c0.cx, cy: c0.cy, r: c0.r, w, fill: !!fill, g: fill ? st.fg : st.sg }); return; }
        }
      }
      if (stroke) sp.parts.forEach(p => {
        if (p.k === 'l') { if (out.segs.length < maxSegs) { const a = T(p.a), b = T(p.b); if (a[0] !== b[0] || a[1] !== b[1]) out.segs.push(ly ? { x1: a[0], y1: a[1], x2: b[0], y2: b[1], w, g: st.sg, d: st.dash, ly } : { x1: a[0], y1: a[1], x2: b[0], y2: b[1], w, g: st.sg, d: st.dash }); if (ly) out.layers[ly] = (out.layers[ly] || 0) + 1; } else out.counts.truncated = true; }
        else {
          const a = arcOf(T(p.a), T(p.c1), T(p.c2), T(p.b));
          if (a) out.arcs.push({ ...a, w });
          else { const P = [0, 0.25, 0.5, 0.75, 1].map(t => T(bez(p.a, p.c1, p.c2, p.b, t))); for (let i = 0; i < 4; i++) out.segs.push({ x1: P[i][0], y1: P[i][1], x2: P[i + 1][0], y2: P[i + 1][1], w, g: st.sg, d: st.dash, curve: true }); }
        }
      });
      if (stroke && sp.closed && sp.pts.length > 2) {
        const a = T(sp.pts[sp.pts.length - 1]), b = T(sp.pts[0]);
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) out.segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], w, g: st.sg, d: st.dash });
      }
      if (fill && sp.pts.length >= 3 && !cv.length) out.fills.push({ pts: sp.pts.map(T), g: st.fg, rect: !!sp.rect });
      if (stroke && sp.rect && sp.pts.length === 5) out.boxes = (out.boxes || []), out.boxes.push({ pts: sp.pts.slice(0, 4).map(T), w, g: st.sg });
    });
    path = []; cur = null;
  };
  const N = fnArray.length;
  for (let i = 0; i < N; i++) {
    const fn = fnArray[i], a = argsArray[i];
    switch (fn) {
      case OPS.save: stack.push({ ...st, m: st.m.slice() }); break;
      case OPS.restore: if (stack.length) st = stack.pop(); break;
      case OPS.transform: st.m = mul(st.m, a); break;
      case OPS.paintFormXObjectBegin: stack.push({ ...st, m: st.m.slice() }); if (a && a[0] && a[0].length === 6) st.m = mul(st.m, Array.from(a[0])); break;
      case OPS.paintFormXObjectEnd: if (stack.length) st = stack.pop(); break;
      case OPS.setLineWidth: st.lw = a[0]; break;
      case OPS.setDash: st.dash = !!(a && a[0] && a[0].length); break;
      case OPS.setStrokeRGBColor: case OPS.setStrokeColor: st.sg = grayOf(a); break;
      case OPS.setFillRGBColor: case OPS.setFillColor: st.fg = grayOf(a); break;
      case OPS.setStrokeGray: st.sg = a[0]; break;
      case OPS.setFillGray: st.fg = a[0]; break;
      case OPS.setStrokeCMYKColor: st.sg = 1 - Math.min(1, (a[3] || 0) + ((a[0] || 0) + (a[1] || 0) + (a[2] || 0)) / 3); break;
      case OPS.setFillCMYKColor: st.fg = 1 - Math.min(1, (a[3] || 0) + ((a[0] || 0) + (a[1] || 0) + (a[2] || 0)) / 3); break;
      case OPS.constructPath: {
        const ops = a[0], c = a[1]; let j = 0;
        for (const op of ops) {
          if (op === OPS.moveTo) { start(c[j], c[j + 1]); j += 2; }
          else if (op === OPS.lineTo) { lineTo(c[j], c[j + 1]); j += 2; }
          else if (op === OPS.curveTo) { curveTo([c[j], c[j + 1]], [c[j + 2], c[j + 3]], [c[j + 4], c[j + 5]]); j += 6; }
          else if (op === OPS.curveTo2) { const p0 = cur ? cur.pts[cur.pts.length - 1] : [c[j], c[j + 1]]; curveTo(p0, [c[j], c[j + 1]], [c[j + 2], c[j + 3]]); j += 4; }
          else if (op === OPS.curveTo3) { curveTo([c[j], c[j + 1]], [c[j + 2], c[j + 3]], [c[j + 2], c[j + 3]]); j += 4; }
          else if (op === OPS.closePath) { if (cur) { cur.closed = true; const p = cur.pts[0]; cur = { pts: [p.slice()], parts: [], closed: false }; path.push(cur); } }
          else if (op === OPS.rectangle) {
            const x = c[j], y = c[j + 1], w = c[j + 2], h = c[j + 3]; j += 4;
            start(x, y); lineTo(x + w, y); lineTo(x + w, y + h); lineTo(x, y + h); lineTo(x, y); cur.closed = true; cur.rect = true; cur = null;
          }
        }
        break;
      }
      case OPS.stroke: case OPS.closeStroke: paint(true, false); break;
      case OPS.fill: case OPS.eoFill: paint(false, true); break;
      case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: paint(true, true); break;
      case OPS.endPath: path = []; cur = null; break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: case OPS.paintJpegXObject: {
        const p0 = apply(st.m, 0, 0), p1 = apply(st.m, 1, 1);
        out.images.push({ x: Math.min(p0[0], p1[0]), y: Math.min(p0[1], p1[1]), w: Math.abs(p1[0] - p0[0]), h: Math.abs(p1[1] - p0[1]) });
        break;
      }
      case OPS.showText: case OPS.showSpacedText: out.counts.text++; break;
      case OPS.beginMarkedContent: oc.push(null); break;
      case OPS.beginMarkedContentProps: { const pr = a && a[1]; const id = a && a[0] === 'OC' && pr && (pr.id || (typeof pr === 'string' ? pr : null)); oc.push(id ? String((names && names[id]) || id) : null); ly = curLy(); break; }
      case OPS.endMarkedContent: oc.pop(); ly = curLy(); break;
      default: break;
    }
  }
  return out;
}
function bez(p0, c1, c2, p3, t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]; }
// A cubic that is a circular arc (door swings, bubbles): the circle through its start, middle and end, checked at ¼ and ¾.
export function arcOf(p0, c1, c2, p3) {
  const m = bez(p0, c1, c2, p3, 0.5), q1 = bez(p0, c1, c2, p3, 0.25), q3 = bez(p0, c1, c2, p3, 0.75);
  const ax = p0[0], ay = p0[1], bx = m[0], by = m[1], cx = p3[0], cy = p3[1];
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-9) return null;
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy); if (!(r > 0.5)) return null;
  for (const q of [q1, q3]) if (Math.abs(Math.hypot(q[0] - ux, q[1] - uy) - r) > r * 0.02 + 0.05) return null;
  let a0 = Math.atan2(ay - uy, ax - ux), a1 = Math.atan2(cy - uy, cx - ux), am = Math.atan2(by - uy, bx - ux);
  // sweep that passes through the middle
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  let dm = am - a0; while (dm > Math.PI) dm -= 2 * Math.PI; while (dm < -Math.PI) dm += 2 * Math.PI;
  if (Math.sign(dm) !== Math.sign(da) || Math.abs(dm) > Math.abs(da)) da = da > 0 ? da - 2 * Math.PI : da + 2 * Math.PI;
  return { cx: ux, cy: uy, r, a0, a1: a0 + da, x1: ax, y1: ay, x2: cx, y2: cy };
}

/**
 * Text on a sheet from getTextContent, in sheet points (y down): [{ x, y, w, h, text, rot }]. Pieces on one
 * baseline that touch (CAD exports often split words or letters) are joined into one run.
 */
export function textRuns(items, vt = I) {
  const raw = [];
  items.forEach(it => {
    const s = it.str; if (!s || !s.trim()) return;
    const t = it.transform, m = mul(vt, t);
    const h = Math.hypot(m[2], m[3]) || Math.hypot(t[2], t[3]) || 1;
    const rot = Math.atan2(m[1], m[0]);
    const wPt = Math.abs(it.width) || s.length * h * 0.5;
    raw.push({ x: m[4], y: m[5], w: Math.abs(wPt), h, text: s, rot: Math.abs(rot) < 0.05 ? 0 : rot });
  });
  // join pieces on the same line (same rotation, baseline within ¼ height, gap under ~0.6 height)
  const out = [], horiz = raw.filter(r => r.rot === 0).sort((a, b) => a.y - b.y || a.x - b.x), rest = raw.filter(r => r.rot !== 0);
  const lines = [];
  horiz.forEach(r => { let L = lines.find(l => Math.abs(l.y - r.y) <= Math.max(0.25 * r.h, 0.6) && Math.abs(l.h - r.h) < r.h * 0.3); if (!L) { L = { y: r.y, h: r.h, items: [] }; lines.push(L); } L.items.push(r); });
  lines.forEach(L => {
    L.items.sort((a, b) => a.x - b.x);
    let run = null;
    L.items.forEach(r => {
      const gap = run ? r.x - (run.x + run.w) : Infinity;
      if (run && gap < r.h * 0.6 && gap > -r.h * 0.5) { run.text += (gap > r.h * 0.18 && !/\s$/.test(run.text) ? ' ' : '') + r.text; run.w = r.x + r.w - run.x; }
      else { run = { ...r }; out.push(run); }
    });
  });
  rest.forEach(r => out.push({ ...r }));
  out.forEach(r => { r.text = r.text.replace(/\s+/g, ' ').trim(); const c = Math.cos(r.rot), sn = Math.sin(r.rot); r.cx = r.x + c * r.w / 2 + sn * r.h * 0.35; r.cy = r.y + sn * r.w / 2 - c * r.h * 0.35; });
  return out.filter(r => r.text);
}

/** Is this sheet a scan (one big picture, few lines)? */
export function isScan(geom, pageW, pageH) {
  const big = geom.images.some(im => im.w * im.h > pageW * pageH * 0.5);
  return big && geom.segs.length < 200;
}
