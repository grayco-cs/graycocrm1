// Synthetic architect plan sets for PlanBuilder's plan-set tests: vector PDFs like a CAD program exports them
// (heavy wall lines with or without poché, thin door swings, window triple lines, dimension strings, room names and
// numbers, title blocks, grid bubbles, schedules, sections, RCPs, structural / MEP / civil sheets). Each building also
// returns its TRUTH (walls, rooms, doors, windows in feet) so the tests can measure the reader.
// No dependencies: runs in Node (tests write the files at run time) and in the browser (served as a module).
//   import { houseOne, houseTwo, commercialSet, scanPdf } from './plangen.mjs'
// Plan coordinates are feet with y growing down (south); PDF points have y up.

const enc = s => new TextEncoder().encode(s);
const f2 = v => (Math.round(v * 100) / 100).toString();
const esc = s => String(s).replace(/[\\()]/g, c => '\\' + c);

// ---------------------------------------------------------------- a tiny PDF writer
export class Pdf {
  constructor() { this.objs = []; this.pages = []; this.font = this.add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); this.fontB = this.add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); }
  add(body) { this.objs.push(body); return this.objs.length; }
  page(w = 2592, h = 1728) { const p = new Page(this, w, h); this.pages.push(p); return p; }
  // an image XObject: raw 8-bit RGB (or gray) samples, Flate-compressed by the caller (deflate) or stored raw
  image(w, h, bytes, { gray = false, filter = '' } = {}) {
    return this.add({ dict: `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /${gray ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8${filter ? ' /Filter /' + filter : ''}`, data: bytes });
  }
  save() {
    const pagesId = this.add(null), ids = [];
    this.pages.forEach(p => {
      const xo = Object.entries(p.xobj).map(([n, id]) => `/${n} ${id} 0 R`).join(' ');
      const forms = p.forms.map(f => { const id = this.add({ dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 ${p.w} ${p.h}] /Resources << /Font << /F1 ${this.font} 0 R /F2 ${this.fontB} 0 R >> >>`, data: enc(f.ops.join('\n')) }); return `/${f.name} ${id} 0 R`; }).join(' ');
      const c = this.add({ dict: '<<', data: enc(p.ops.join('\n')) });
      ids.push(this.add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /Font << /F1 ${this.font} 0 R /F2 ${this.fontB} 0 R >> /XObject << ${xo} ${forms} >> >> /Contents ${c} 0 R >>`));
    });
    this.objs[pagesId - 1] = `<< /Type /Pages /Kids [${ids.map(i => i + ' 0 R').join(' ')}] /Count ${ids.length} >>`;
    const cat = this.add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    const parts = [enc('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n')], offs = []; let len = parts[0].length;
    const push = b => { parts.push(b); len += b.length; };
    this.objs.forEach((o, i) => {
      offs.push(len);
      push(enc(`${i + 1} 0 obj\n`));
      if (o && typeof o === 'object') { const d = o.dict === '<<' ? '<<' : o.dict; push(enc(`${d} /Length ${o.data.length} >>\nstream\n`)); push(o.data); push(enc('\nendstream')); }
      else push(enc(o));
      push(enc('\nendobj\n'));
    });
    const xref = len;
    push(enc(`xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${this.objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
    const out = new Uint8Array(len); let k = 0; parts.forEach(b => { out.set(b, k); k += b.length; }); return out;
  }
}
class Page {
  constructor(doc, w, h) { this.doc = doc; this.w = w; this.h = h; this.ops = []; this.xobj = {}; this.forms = []; this.st = {}; this.target = this.ops; }
  o(s) { this.target.push(s); }
  style(lw, g = 0, dash = null) {
    const st = this.st;
    if (st.lw !== lw) { this.o(`${f2(lw)} w`); st.lw = lw; }
    if (st.g !== g) { this.o(`${g} G ${g} g`); st.g = g; }
    const d = dash ? `[${dash.join(' ')}] 0 d` : '[] 0 d';
    if (st.d !== d) { this.o(d); st.d = d; }
  }
  line(x1, y1, x2, y2, lw = 0.5, g = 0, dash = null) { this.style(lw, g, dash); this.o(`${f2(x1)} ${f2(y1)} m ${f2(x2)} ${f2(y2)} l S`); }
  poly(pts, lw = 0.5, g = 0, close = true) { this.style(lw, g); this.o(pts.map((p, i) => `${f2(p[0])} ${f2(p[1])} ${i ? 'l' : 'm'}`).join(' ') + (close ? ' h S' : ' S')); }
  rect(x, y, w, h, lw = 0.5, g = 0) { this.style(lw, g); this.o(`${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re S`); }
  fillRect(x, y, w, h, g = 0) { this.style(this.st.lw || 0.5, g); this.o(`${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`); }
  fillPoly(pts, g = 0) { this.style(this.st.lw || 0.5, g); this.o(pts.map((p, i) => `${f2(p[0])} ${f2(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' h f'); }
  // circular arc from angle a0 to a1 (radians, counter-clockwise in PDF space) as cubic Béziers
  arc(cx, cy, r, a0, a1, lw = 0.35, g = 0) {
    this.style(lw, g);
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2))), da = (a1 - a0) / n, k = 4 / 3 * Math.tan(da / 4);
    let s = `${f2(cx + r * Math.cos(a0))} ${f2(cy + r * Math.sin(a0))} m`;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + da * i, t1 = t0 + da, c0 = [cx + r * Math.cos(t0), cy + r * Math.sin(t0)], c1 = [cx + r * Math.cos(t1), cy + r * Math.sin(t1)];
      s += ` ${f2(c0[0] - k * r * Math.sin(t0))} ${f2(c0[1] + k * r * Math.cos(t0))} ${f2(c1[0] + k * r * Math.sin(t1))} ${f2(c1[1] - k * r * Math.cos(t1))} ${f2(c1[0])} ${f2(c1[1])} c`;
    }
    this.o(s + ' S');
  }
  circle(cx, cy, r, lw = 0.5, g = 0) { this.arc(cx, cy, r, 0, Math.PI * 2, lw, g); }
  text(x, y, s, size = 8, { bold = false, rot = 0, anchor = 'left' } = {}) {
    const w = String(s).length * size * 0.55, dx = anchor === 'center' ? -w / 2 : anchor === 'right' ? -w : 0;
    const c = Math.cos(rot), sn = Math.sin(rot);
    this.o(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${f2(c)} ${f2(sn)} ${f2(-sn)} ${f2(c)} ${f2(x + dx * c)} ${f2(y + dx * sn)} Tm (${esc(s)}) Tj ET`);
  }
  image(id, x, y, w, h) { const n = 'Im' + Object.keys(this.xobj).length; this.xobj[n] = id; this.o(`q ${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(y)} cm /${n} Do Q`); }
  // draw into a Form XObject placed with a translation (CAD exports often wrap the model in one)
  form(dx, dy, fn) {
    const f = { name: 'Fm' + this.forms.length, ops: [] }; this.forms.push(f);
    const keep = this.target, st = this.st; this.target = f.ops; this.st = {};
    fn(); this.target = keep; this.st = st;
    this.o(`q 1 0 0 1 ${f2(dx)} ${f2(dy)} cm /${f.name} Do Q`); this.st = {};
  }
}

// ---------------------------------------------------------------- feet ↔ inches text
export function ftIn(v) {
  const neg = v < 0; v = Math.abs(v);
  let ft = Math.floor(v + 1e-9), inch = Math.round((v - ft) * 12 * 8) / 8;
  if (inch >= 12) { ft++; inch -= 12; }
  const whole = Math.floor(inch), fr = Math.round((inch - whole) * 8);
  const frac = fr ? ` ${[0, '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][fr]}` : '';
  return `${neg ? '-' : ''}${ft}'-${whole}${frac}"`;
}

// ---------------------------------------------------------------- drawing a building on a sheet
// B = { walls: [{a:[x,y], b:[x,y], t, ext, demising}], openings: [{wall, c, w, type, swing, hinge, mark, store}], rooms: [{name, no, pts}] }
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]], len = v => Math.hypot(v[0], v[1]);
function onSeg(p, w) { const d = sub(w.b, w.a), L = len(d), u = [d[0] / L, d[1] / L], q = sub(p, w.a), s = q[0] * u[0] + q[1] * u[1], e = Math.abs(q[0] * -u[1] + q[1] * u[0]); return e < 1e-6 && s > 1e-6 && s < L - 1e-6; }
const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;

/**
 * Draw B at k points per foot with plan (0,0) at PDF (ox, oy). opts: { poche, wallLw, thinLw, dims, labels, tags, light (walls only, as background on MEP / RCP sheets) }
 */
export function drawBuilding(pg, B, k, ox, oy, opts = {}) {
  const X = x => ox + x * k, Y = y => oy - y * k, P = p => [X(p[0]), Y(p[1])];
  const wl = opts.light ? 0.3 : (opts.wallLw ?? 1.4), wg = opts.light ? 0.55 : 0, thin = opts.thinLw ?? 0.3;
  B.walls.forEach((w, wi) => {
    const d = sub(w.b, w.a), L = len(d), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
    // extension of each face at each end
    const ext = (end, s) => {
      const p = end === 'a' ? w.a : w.b, inward = end === 'a' ? u : [-u[0], -u[1]];
      let best = null;
      B.walls.forEach((v, vi) => {
        if (vi === wi) return;
        if (onSeg(p, v)) best = -v.t / 2;
        else if (best === null && (same(p, v.a) || same(p, v.b))) {
          const into = same(p, v.a) ? sub(v.b, v.a) : sub(v.a, v.b), il = len(into);
          if (Math.abs((into[0] / il) * u[0] + (into[1] / il) * u[1]) > 0.5) return;   // collinear continuation
          best = (n[0] * s * into[0] + n[1] * s * into[1]) < 0 ? v.t / 2 : -v.t / 2;
        }
      });
      void inward; return best;
    };
    const ops = B.openings.filter(o => o.wall === wi).map(o => [o.c - o.w / 2, o.c + o.w / 2]).sort((a, b) => a[0] - b[0]);
    // T junctions on this wall's faces: another wall's end touching this wall's middle
    const tees = B.walls.map((v, vi) => {
      if (vi === wi) return null;
      for (const p of [v.a, v.b]) if (onSeg(p, w)) { const q = sub(p, w.a), s = q[0] * u[0] + q[1] * u[1], o = sub(p === v.a ? v.b : v.a, p), side = Math.sign(o[0] * n[0] + o[1] * n[1]); return { s, t: v.t, side }; }
      return null;
    }).filter(Boolean);
    [-1, 1].forEach(s => {
      const ea = ext('a', s), eb = ext('b', s);
      let runs = [[-(ea ?? 0), L + (eb ?? 0)]];
      const cut = (c0, c1) => { runs = runs.flatMap(([r0, r1]) => c1 <= r0 || c0 >= r1 ? [[r0, r1]] : [[r0, c0], [c1, r1]].filter(([x0, x1]) => x1 - x0 > 1e-6)); };
      ops.forEach(([c0, c1]) => cut(c0, c1));
      tees.filter(t => t.side === s).forEach(t => cut(t.s - t.t / 2, t.s + t.t / 2));
      runs.forEach(([r0, r1]) => {
        const off = s * w.t / 2, A = [w.a[0] + u[0] * r0 + n[0] * off, w.a[1] + u[1] * r0 + n[1] * off], Bp = [w.a[0] + u[0] * r1 + n[0] * off, w.a[1] + u[1] * r1 + n[1] * off];
        pg.line(...P(A), ...P(Bp), wl, wg);
      });
      if (opts.poche && s === 1 && !opts.light) {
        // poché: solid wall fill between the openings
        let fr = [[-(Math.max(ea ?? 0, ext('a', -1) ?? 0)), L + Math.max(eb ?? 0, ext('b', -1) ?? 0)]];
        ops.forEach(([c0, c1]) => { fr = fr.flatMap(([r0, r1]) => c1 <= r0 || c0 >= r1 ? [[r0, r1]] : [[r0, c0], [c1, r1]].filter(([x0, x1]) => x1 - x0 > 1e-6)); });
        fr.forEach(([r0, r1]) => {
          const c = (r, o) => P([w.a[0] + u[0] * r + n[0] * o, w.a[1] + u[1] * r + n[1] * o]);
          pg.fillPoly([c(r0, -w.t / 2), c(r1, -w.t / 2), c(r1, w.t / 2), c(r0, w.t / 2)], opts.poche);
        });
      }
    });
    // free ends get a cap
    ['a', 'b'].forEach(end => { if (ext(end, 1) === null && ext(end, -1) === null) { const p = w[end]; pg.line(...P([p[0] + n[0] * w.t / 2, p[1] + n[1] * w.t / 2]), ...P([p[0] - n[0] * w.t / 2, p[1] - n[1] * w.t / 2]), wl, wg); } });
    if (opts.light) return;
    // openings: jambs, door leaf + swing, window triple lines
    B.openings.filter(o => o.wall === wi).forEach(o => {
      const at = (r, off) => [w.a[0] + u[0] * r + n[0] * off, w.a[1] + u[1] * r + n[1] * off];
      const c0 = o.c - o.w / 2, c1 = o.c + o.w / 2;
      [c0, c1].forEach(c => pg.line(...P(at(c, -w.t / 2)), ...P(at(c, w.t / 2)), wl, wg));
      if (o.type === 'window') {
        [-w.t / 2, 0, w.t / 2].forEach(off => pg.line(...P(at(c0, off)), ...P(at(c1, off)), thin, 0));
        if (o.store) for (let m = c0 + 5; m < c1 - 1; m += 5) pg.line(...P(at(m, -w.t / 4)), ...P(at(m, w.t / 4)), thin, 0);
      } else if (o.type === 'door') {
        const s = o.swing || 1, leaves = o.pair ? [[c0, 1], [c1, -1]] : [[o.hinge === 'b' ? c1 : c0, o.hinge === 'b' ? -1 : 1]];
        const lw = o.pair ? o.w / 2 : o.w;
        leaves.forEach(([hc, dir]) => {
          const H = at(hc, s * w.t / 2), E = [H[0] + n[0] * s * lw, H[1] + n[1] * s * lw], J = at(hc + dir * lw, s * w.t / 2);
          pg.line(...P(H), ...P(E), thin, 0);
          // quarter arc from the leaf end to the far jamb, centred on the hinge (PDF angles: y flipped)
          const a0 = Math.atan2(-(E[1] - H[1]), E[0] - H[0]), a1 = Math.atan2(-(J[1] - H[1]), J[0] - H[0]);
          let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
          pg.arc(...P(H), lw * k, a0, a0 + da, 0.25, 0);
        });
      }
      if (opts.tags && o.mark) {
        const side = o.type === 'door' ? -(o.swing || 1) : (w.ext ? -1 : 1), T = at(o.c, side * (w.t / 2 + 1.6));
        const [tx, ty] = P(T);
        if (o.type === 'door') pg.circle(tx, ty + 2.5, 7, 0.25); else pg.poly([[tx - 8, ty - 3], [tx + 8, ty - 3], [tx + 8, ty + 8], [tx - 8, ty + 8]], 0.25);
        pg.text(tx, ty, o.mark, 5.5, { anchor: 'center' });
      }
    });
  });
  if (opts.light) return;
  if (opts.labels !== false) B.rooms.forEach(r => {
    if (r.hideLabel) return;
    const xs = r.pts.map(p => p[0]), ys = r.pts.map(p => p[1]), c = r.label || [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    pg.text(X(c[0]), Y(c[1]) + 2, r.name, opts.nameSize || 8, { anchor: 'center', bold: true });
    if (r.no) pg.text(X(c[0]), Y(c[1]) - 9, r.no, 6.5, { anchor: 'center' });
  });
  if (opts.fixtures) opts.fixtures.forEach(f => pg.rect(X(f[0]), Y(f[1] + f[3]), f[2] * k, f[3] * k, thin, 0));
}

// a dimension string between plan points along x (horizontal, at plan y) or along y (vertical, at plan x)
export function dimension(pg, k, ox, oy, a, b, at, horiz, text) {
  const X = x => ox + x * k, Y = y => oy - y * k, tick = 3;
  if (horiz) {
    const y = Y(at), x0 = X(a), x1 = X(b);
    pg.line(x0, y, x1, y, 0.2); pg.line(x0 - tick, y - tick, x0 + tick, y + tick, 0.5); pg.line(x1 - tick, y - tick, x1 + tick, y + tick, 0.5);
    pg.text((x0 + x1) / 2, y + 2.5, text || ftIn(b - a), 6, { anchor: 'center' });
  } else {
    const x = X(at), y0 = Y(a), y1 = Y(b);
    pg.line(x, y0, x, y1, 0.2); pg.line(x - tick, y0 - tick, x + tick, y0 + tick, 0.5); pg.line(x - tick, y1 - tick, x + tick, y1 + tick, 0.5);
    const txt = text || ftIn(b - a), cy = (y0 + y1) / 2;
    pg.text(x - 2.5, cy, txt, 6, { rot: Math.PI / 2, anchor: 'center' });
  }
}
export function titleBlock(pg, { project, number, title, scale = 'AS NOTED', date = '11/14/2026', rev = '' }) {
  const x = pg.w - 216;
  pg.rect(36, 36, pg.w - 72, pg.h - 72, 1.2); pg.line(x, 36, x, pg.h - 36, 1.2);
  pg.text(x + 12, pg.h - 80, 'SMITH + PARTNERS ARCHITECTS', 9, { bold: true });
  pg.text(x + 12, pg.h - 94, '120 MAIN STREET, SUITE 400', 6.5);
  pg.text(x + 12, 420, 'PROJECT', 6); pg.text(x + 12, 404, project, 9, { bold: true });
  pg.text(x + 12, 380, 'DATE', 6); pg.text(x + 70, 380, date, 7);
  if (rev) { pg.text(x + 12, 366, 'REVISION', 6); pg.text(x + 70, 366, rev, 7); }
  pg.text(x + 12, 300, 'SHEET TITLE', 6); pg.text(x + 12, 284, title, 10, { bold: true });
  pg.line(x, 260, pg.w - 36, 260, 0.8);
  pg.text(x + 12, 236, 'SHEET', 6); pg.text(x + 100, 160, number, 34, { bold: true, anchor: 'center' });
}
export function drawingTitle(pg, x, y, title, scale) {
  pg.circle(x, y + 6, 12, 0.6); pg.line(x + 14, y, x + 300, y, 1.2);
  pg.text(x + 18, y + 4, title, 12, { bold: true }); if (scale) pg.text(x + 18, y - 12, 'SCALE: ' + scale, 7.5);
}
export function scaleBar(pg, x, y, k, steps = [0, 4, 8, 16]) {
  for (let i = 0; i < steps.length - 1; i++) { pg.rect(x + steps[i] * k, y, (steps[i + 1] - steps[i]) * k, 4, 0.4); if (i % 2 === 0) pg.fillRect(x + steps[i] * k, y, (steps[i + 1] - steps[i]) * k, 4, 0); }
  steps.forEach(v => pg.text(x + v * k, y + 8, String(v), 6, { anchor: 'center' }));
  pg.text(x + steps[steps.length - 1] * k + 10, y, 'FEET', 6);
}
// a table: header row + rows, columns at given x, written top-down from y
export function table(pg, x, y, title, cols, rows, size = 7) {
  const xs = []; let cx = x; cols.forEach(c => { xs.push(cx); cx += c[1]; });
  pg.text(x, y + 16, title, 11, { bold: true });
  const rh = size * 2.1, W = cx - x;
  pg.rect(x, y - rh * (rows.length + 1) + rh * 0.6, W, rh * (rows.length + 1), 0.6);
  cols.forEach((c, i) => pg.text(xs[i] + 3, y, c[0], size, { bold: true }));
  rows.forEach((r, j) => { const yy = y - rh * (j + 1); pg.line(x, yy + rh * 0.6, x + W, yy + rh * 0.6, 0.15); r.forEach((v, i) => v !== '' && pg.text(xs[i] + 3, yy, v, size)); });
  return y - rh * (rows.length + 2);
}
function grid(pg, k, ox, oy, G, { bubbles = true, ext = 12 } = {}) {
  const X = x => ox + x * k, Y = y => oy - y * k;
  const y0 = Math.min(...G.ys.map(g => g[1])) - ext, y1 = Math.max(...G.ys.map(g => g[1])) + ext, x0 = Math.min(...G.xs.map(g => g[1])) - ext, x1 = Math.max(...G.xs.map(g => g[1])) + ext;
  G.xs.forEach(([lab, x]) => { pg.line(X(x), Y(y0), X(x), Y(y1), 0.25, 0, [12, 3, 2, 3]); if (bubbles) { pg.circle(X(x), Y(y0) + 14, 14, 0.6); pg.text(X(x), Y(y0) + 10.5, lab, 10, { anchor: 'center' }); } });
  G.ys.forEach(([lab, y]) => { pg.line(X(x0), Y(y), X(x1), Y(y), 0.25, 0, [12, 3, 2, 3]); if (bubbles) { pg.circle(X(x0) - 14, Y(y), 14, 0.6); pg.text(X(x0) - 14, Y(y) - 3.5, lab, 10, { anchor: 'center' }); } });
}

// ---------------------------------------------------------------- buildings (truth in feet)
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export function houseOneTruth() {
  const E = 0.5, I = 0.375;
  const walls = [
    { a: [0, 0], b: [56, 0], t: E, ext: true }, { a: [56, 0], b: [56, 32], t: E, ext: true }, { a: [56, 32], b: [0, 32], t: E, ext: true }, { a: [0, 32], b: [0, 0], t: E, ext: true },
    { a: [0, 18], b: [56, 18], t: I }, { a: [22, 0], b: [22, 18], t: I }, { a: [40, 0], b: [40, 18], t: I },
    { a: [14, 18], b: [14, 32], t: I }, { a: [22, 18], b: [22, 32], t: I }, { a: [30, 18], b: [30, 32], t: I }, { a: [44, 18], b: [44, 32], t: I }, { a: [44, 26], b: [56, 26], t: I },
  ];
  const openings = [
    { wall: 0, c: 11, w: 3, type: 'door', swing: -1, mark: '1' }, { wall: 0, c: 4, w: 5, type: 'window', mark: 'A' }, { wall: 0, c: 31, w: 4, type: 'window', mark: 'B' }, { wall: 0, c: 48, w: 4, type: 'window', mark: 'B' },
    { wall: 1, c: 9, w: 3, type: 'door', swing: -1, mark: '1' }, { wall: 1, c: 22, w: 3, type: 'window', mark: 'C' },
    { wall: 2, c: 49, w: 4, type: 'window', mark: 'B' }, { wall: 2, c: 34, w: 2.5, type: 'window', mark: 'C' }, { wall: 2, c: 19, w: 4, type: 'window', mark: 'B' },
    { wall: 3, c: 23, w: 6, type: 'window', mark: 'D' },
    { wall: 4, c: 7, w: 2.667, type: 'door', swing: 1, mark: '2' }, { wall: 4, c: 18, w: 2.5, type: 'door', swing: 1, mark: '3' }, { wall: 4, c: 26, w: 2.667, type: 'door', swing: 1, mark: '2' }, { wall: 4, c: 37, w: 2.667, type: 'door', swing: 1, mark: '2' }, { wall: 4, c: 50, w: 2.5, type: 'door', swing: 1, mark: '3' },
    { wall: 5, c: 9, w: 6, type: 'cased' }, { wall: 11, c: 6, w: 2.333, type: 'door', swing: 1, mark: '3' },
  ];
  const rooms = [
    { name: 'LIVING ROOM', pts: rect(0, 0, 22, 18) }, { name: 'KITCHEN', pts: rect(22, 0, 40, 18) }, { name: 'MASTER BEDROOM', pts: rect(40, 0, 56, 18) },
    { name: 'BEDROOM 2', pts: rect(0, 18, 14, 32) }, { name: 'BATH', pts: rect(14, 18, 22, 32) }, { name: 'LAUNDRY', pts: rect(22, 18, 30, 32) }, { name: 'BEDROOM 3', pts: rect(30, 18, 44, 32) },
    { name: 'MASTER BATH', pts: rect(44, 18, 56, 26) }, { name: 'W.I.C.', pts: rect(44, 26, 56, 32) },
  ];
  // furniture / fixtures (thin lines): beds, tub, kitchen counters, island
  const fixtures = [[2, 21, 5, 6.7], [33, 21, 6.7, 5], [15, 27, 5, 2.5], [23, 1, 16, 2], [28, 8, 6, 3], [46, 3, 6.7, 7], [45, 19, 5, 2.5]];
  return { walls, openings, rooms, fixtures };
}
function sheetSize() { return [2592, 1728]; }

/** 1-story house at 1/4" = 1'-0": floor plan sheet + cover with schedules. Returns { bytes, truth }. */
export function houseOne({ form = true, uniform = false, poche = 0, k = 18, note = '1/4" = 1\'-0"', bar = true, dims = true, unnamed = [], gap = null } = {}) {
  // k: points per foot it is drawn at (18 = 1/4"); note: the scale note printed (null: none); unnamed: room names left off;
  // gap: { wall, c, w } an extra plain gap (no swing, no glass) — for the "don't guess" tests
  const doc = new Pdf(), B = houseOneTruth();
  if (unnamed.length) B.rooms.forEach(r => { if (unnamed.includes(r.name)) r.hideLabel = true; });
  if (gap) B.openings.push({ ...gap, type: 'cased' });
  const [W, H] = sheetSize();
  // A0.0 cover / schedules
  let pg = doc.page(W, H);
  titleBlock(pg, { project: 'SMITH RESIDENCE', number: 'A0.0', title: 'COVER SHEET' });
  pg.text(200, 1500, 'SMITH RESIDENCE', 40, { bold: true }); pg.text(200, 1460, 'NEW SINGLE FAMILY RESIDENCE', 16);
  let y = table(pg, 200, 1300, 'SHEET INDEX', [['SHEET', 80], ['TITLE', 260]], [['A0.0', 'COVER SHEET'], ['A1.0', 'FLOOR PLAN']]);
  y = table(pg, 200, y - 30, 'DOOR SCHEDULE', [['MARK', 50], ['SIZE', 110], ['TYPE', 120], ['MATERIAL', 140]], [['1', '3\'-0" x 6\'-8"', 'ENTRY', 'INSULATED STEEL'], ['2', '2\'-8" x 6\'-8"', 'PANEL', 'HOLLOW CORE'], ['3', '2\'-6" x 6\'-8"', 'PANEL', 'HOLLOW CORE']]);
  y = table(pg, 200, y - 30, 'WINDOW SCHEDULE', [['MARK', 50], ['SIZE', 110], ['TYPE', 140]], [['A', '5\'-0" x 5\'-0"', 'SINGLE HUNG'], ['B', '4\'-0" x 5\'-0"', 'SINGLE HUNG'], ['C', '3\'-0" x 4\'-0"', 'SINGLE HUNG'], ['D', '6\'-0" x 5\'-0"', 'PICTURE']]);
  table(pg, 900, 1300, 'ROOM FINISH SCHEDULE', [['ROOM', 140], ['FLOOR', 110], ['BASE', 80], ['WALLS', 80], ['CEILING', 90]], [['LIVING ROOM', 'LVP', 'WOOD', 'PAINT', 'GYP BD'], ['KITCHEN', 'PORCELAIN TILE', 'WOOD', 'PAINT', 'GYP BD'], ['MASTER BEDROOM', 'CARPET', 'WOOD', 'PAINT', 'GYP BD'], ['BATH', 'PORCELAIN TILE', 'WOOD', 'SEMI-GLOSS', 'GYP BD']]);
  pg.text(900, 1000, 'GENERAL NOTES: 1. ALL CEILINGS 9\'-0" A.F.F. UNLESS NOTED.', 8);
  // A1.0 floor plan
  pg = doc.page(W, H);
  titleBlock(pg, { project: 'SMITH RESIDENCE', number: 'A1.0', title: 'FLOOR PLAN' });
  const ox = 400, oy = 1300;
  const draw = () => {
    drawBuilding(pg, B, k, ox, oy, { tags: true, poche, fixtures: B.fixtures, ...(uniform ? { wallLw: 0.5, thinLw: 0.5 } : {}) });
    if (!dims) return;
    // dimensions to outside faces and chains along the top
    dimension(pg, k, ox, oy, -0.25, 56.25, -6, true);
    [[-0.25, 22], [22, 40], [40, 56.25]].forEach(([a, b]) => dimension(pg, k, ox, oy, a, b, -3.5, true));
    dimension(pg, k, ox, oy, -0.25, 32.25, -6, false);
    dimension(pg, k, ox, oy, -0.25, 18, -3.5, false); dimension(pg, k, ox, oy, 18, 32.25, -3.5, false);
    dimension(pg, k, ox, oy, -0.25, 14, 37, true); dimension(pg, k, ox, oy, 14, 30, 37, true); dimension(pg, k, ox, oy, 30, 56.25, 37, true);
  };
  if (form) pg.form(0, 0, draw); else draw();
  drawingTitle(pg, ox, oy - 42 * 18, 'FLOOR PLAN', note);
  if (bar) scaleBar(pg, ox + 420, oy - 42 * 18 - 6, k);
  pg.text(ox, oy - 42 * k - 50, 'GENERAL NOTES: 1. DIMENSIONS ARE TO FACE OF STUD U.N.O.  2. SEE A0.0 FOR SCHEDULES.', 7);
  return { bytes: doc.save(), truth: B, k };
}

export function houseTwoTruth() {
  const E = 0.5, I = 0.375;
  const f1 = {
    walls: [{ a: [0, 0], b: [40, 0], t: E, ext: true }, { a: [40, 0], b: [40, 30], t: E, ext: true }, { a: [40, 30], b: [0, 30], t: E, ext: true }, { a: [0, 30], b: [0, 0], t: E, ext: true },
      { a: [24, 0], b: [24, 30], t: I }, { a: [0, 16], b: [24, 16], t: I }, { a: [24, 20], b: [40, 20], t: I }, { a: [32, 20], b: [32, 30], t: I }],
    openings: [{ wall: 0, c: 12, w: 3, type: 'door', swing: -1 }, { wall: 0, c: 4, w: 5, type: 'window' }, { wall: 0, c: 32, w: 6, type: 'window' }, { wall: 2, c: 10, w: 6, type: 'door', swing: 1, pair: true },
      { wall: 4, c: 8, w: 6, type: 'cased' }, { wall: 4, c: 24, w: 3, type: 'cased' }, { wall: 5, c: 16, w: 3, type: 'cased' }, { wall: 6, c: 4, w: 2.667, type: 'door', swing: 1 }, { wall: 7, c: 5, w: 2.5, type: 'door', swing: 1, hinge: 'b' }, { wall: 1, c: 10, w: 4, type: 'window' }],
    rooms: [{ name: 'FAMILY ROOM', pts: rect(0, 0, 24, 16) }, { name: 'DINING', pts: rect(0, 16, 24, 30) }, { name: 'KITCHEN', pts: rect(24, 0, 40, 20) }, { name: 'MUD ROOM', pts: rect(24, 20, 32, 30) }, { name: 'POWDER', pts: rect(32, 20, 40, 30) }],
  };
  const f2 = {
    walls: [{ a: [0, 0], b: [40, 0], t: E, ext: true }, { a: [40, 0], b: [40, 30], t: E, ext: true }, { a: [40, 30], b: [0, 30], t: E, ext: true }, { a: [0, 30], b: [0, 0], t: E, ext: true },
      { a: [0, 14], b: [40, 14], t: I }, { a: [16, 0], b: [16, 14], t: I }, { a: [14, 14], b: [14, 30], t: I }, { a: [26, 14], b: [26, 30], t: I }],
    openings: [{ wall: 0, c: 8, w: 4, type: 'window' }, { wall: 0, c: 28, w: 4, type: 'window' }, { wall: 2, c: 7, w: 4, type: 'window' }, { wall: 2, c: 33, w: 4, type: 'window' },
      { wall: 4, c: 10, w: 2.667, type: 'door', swing: -1 }, { wall: 4, c: 30, w: 2.667, type: 'door', swing: -1 }, { wall: 4, c: 6, w: 2.667, type: 'door', swing: 1 }, { wall: 4, c: 34, w: 2.667, type: 'door', swing: 1 }, { wall: 4, c: 20, w: 2.5, type: 'door', swing: 1 }],
    rooms: [{ name: 'BEDROOM 2', pts: rect(0, 0, 16, 14) }, { name: 'PRIMARY BEDROOM', pts: rect(16, 0, 40, 14) }, { name: 'BEDROOM 3', pts: rect(0, 14, 14, 30) }, { name: 'HALL BATH', pts: rect(14, 14, 26, 30) }, { name: 'BEDROOM 4', pts: rect(26, 14, 40, 30) }],
  };
  return { floors: [f1, f2], levels: [{ name: 'FIRST FLOOR', elev: 0 }, { name: 'SECOND FLOOR', elev: 10 + 1 / 12 }], plate: 19 + 1 / 12 };
}
/** 2-story house: cover, two floor plan sheets (the second drawn at another spot on its sheet), elevations. */
export function houseTwo() {
  const doc = new Pdf(), T = houseTwoTruth(), k = 18, [W, H] = sheetSize();
  let pg = doc.page(W, H);
  titleBlock(pg, { project: 'JONES RESIDENCE', number: 'A0.1', title: 'COVER SHEET' });
  pg.text(200, 1500, 'JONES RESIDENCE', 40, { bold: true });
  table(pg, 200, 1300, 'SHEET INDEX', [['SHEET', 80], ['TITLE', 260]], [['A0.1', 'COVER SHEET'], ['A1.1', 'FIRST FLOOR PLAN'], ['A1.2', 'SECOND FLOOR PLAN'], ['A2.1', 'EXTERIOR ELEVATIONS']]);
  const spots = [[420, 1250], [700, 1100]];
  T.floors.forEach((B, i) => {
    pg = doc.page(W, H);
    const nm = ['FIRST FLOOR PLAN', 'SECOND FLOOR PLAN'][i];
    titleBlock(pg, { project: 'JONES RESIDENCE', number: 'A1.' + (i + 1), title: nm });
    const [ox, oy] = spots[i];
    drawBuilding(pg, B, k, ox, oy, { poche: i === 1 ? 0.6 : 0 });
    dimension(pg, k, ox, oy, -0.25, 40.25, -5, true); dimension(pg, k, ox, oy, -0.25, 30.25, -5, false);
    drawingTitle(pg, ox, oy - 32 * k - 50, nm, '1/4" = 1\'-0"');
  });
  pg = doc.page(W, H);
  titleBlock(pg, { project: 'JONES RESIDENCE', number: 'A2.1', title: 'EXTERIOR ELEVATIONS' });
  const k2 = 18, ox = 300, base = 500;
  pg.poly([[ox, base], [ox + 40 * k2, base], [ox + 40 * k2, base + T.plate * k2], [ox + 20 * k2, base + (T.plate + 8) * k2], [ox, base + T.plate * k2]], 1.2);
  [['FIRST FLOOR', 0], ['SECOND FLOOR', T.levels[1].elev], ['TOP OF PLATE', T.plate]].forEach(([n, e]) => {
    const yy = base + e * k2; pg.line(ox - 40, yy, ox + 40 * k2 + 120, yy, 0.3, 0, [8, 4]);
    pg.text(ox + 40 * k2 + 130, yy + 6, n, 8, { bold: true }); pg.text(ox + 40 * k2 + 130, yy - 6, ftIn(e), 8);
  });
  drawingTitle(pg, ox, base - 60, 'FRONT ELEVATION', '1/4" = 1\'-0"');
  return { bytes: doc.save(), truth: T, k };
}

// ---------------------------------------------------------------- the commercial building (3 stories, steel grid)
export function commercialTruth() {
  const X = 1, D = 0.667, I = 0.4167;
  const G = { xs: [['A', 0], ['B', 30], ['C', 60], ['D', 90], ['E', 120], ['F', 150]], ys: [['1', 0], ['2', 30], ['3', 60], ['4', 90]] };
  const shell = () => [{ a: [0, 0], b: [150, 0], t: X, ext: true }, { a: [150, 0], b: [150, 90], t: X, ext: true }, { a: [150, 90], b: [0, 90], t: X, ext: true }, { a: [0, 90], b: [0, 0], t: X, ext: true }];
  const core = () => [{ a: [75, 0], b: [75, 15], t: I }, { a: [60, 15], b: [90, 15], t: I }];
  // level 1: two tenant suites with demising walls, lobby, restroom core
  const l1 = { walls: [...shell(), { a: [60, 0], b: [60, 90], t: D, demising: true }, { a: [90, 0], b: [90, 90], t: D, demising: true }, { a: [60, 30], b: [90, 30], t: I }, ...core()] };
  l1.openings = [
    { wall: 2, c: 75, w: 6, type: 'door', swing: 1, pair: true, mark: '101' }, { wall: 2, c: 84, w: 9, type: 'window', store: true, mark: 'SF1' }, { wall: 2, c: 66, w: 9, type: 'window', store: true, mark: 'SF1' },
    { wall: 2, c: 30, w: 16, type: 'window', store: true, mark: 'SF2' }, { wall: 2, c: 50, w: 3, type: 'door', swing: 1, mark: '102' }, { wall: 2, c: 120, w: 16, type: 'window', store: true, mark: 'SF2' }, { wall: 2, c: 100, w: 3, type: 'door', swing: 1, mark: '102' },
    { wall: 0, c: 30, w: 3, type: 'door', swing: -1, mark: '103' }, { wall: 0, c: 120, w: 3, type: 'door', swing: -1, mark: '103' }, { wall: 0, c: 15, w: 6, type: 'window', mark: 'W1' }, { wall: 0, c: 135, w: 6, type: 'window', mark: 'W1' },
    { wall: 3, c: 45, w: 6, type: 'window', mark: 'W1' }, { wall: 1, c: 45, w: 6, type: 'window', mark: 'W1' },
    { wall: 4, c: 60, w: 3, type: 'door', swing: -1, mark: '104' }, { wall: 5, c: 60, w: 3, type: 'door', swing: 1, mark: '104' }, { wall: 6, c: 15, w: 3, type: 'door', swing: -1, mark: '105' },
    { wall: 8, c: 7, w: 3, type: 'door', swing: 1, mark: '106' }, { wall: 8, c: 23, w: 3, type: 'door', swing: 1, mark: '106' },
  ];
  l1.rooms = [{ name: 'SUITE A', no: '101', pts: rect(0, 0, 60, 90) }, { name: 'LOBBY', no: '102', pts: rect(60, 30, 90, 90) }, { name: 'SUITE B', no: '103', pts: rect(90, 0, 150, 90) },
    { name: 'MEN', no: '104', pts: rect(60, 0, 75, 15) }, { name: 'WOMEN', no: '105', pts: rect(75, 0, 90, 15) }, { name: 'CORRIDOR', no: '106', pts: rect(60, 15, 90, 30) }];
  const upper = (n) => {
    const L = { walls: [...shell(), { a: [0, 30], b: [150, 30], t: I }, { a: [60, 0], b: [60, 90], t: I }, { a: [90, 0], b: [90, 90], t: I }, ...core()] };
    L.openings = [
      { wall: 0, c: 15, w: 6, type: 'window', mark: 'W1' }, { wall: 0, c: 45, w: 6, type: 'window', mark: 'W1' }, { wall: 0, c: 105, w: 6, type: 'window', mark: 'W1' }, { wall: 0, c: 135, w: 6, type: 'window', mark: 'W1' },
      { wall: 2, c: 15, w: 6, type: 'window', mark: 'W1' }, { wall: 2, c: 45, w: 6, type: 'window', mark: 'W1' }, { wall: 2, c: 75, w: 6, type: 'window', mark: 'W1' }, { wall: 2, c: 105, w: 6, type: 'window', mark: 'W1' }, { wall: 2, c: 135, w: 6, type: 'window', mark: 'W1' },
      { wall: 4, c: 30, w: 3, type: 'door', swing: -1, mark: n + '04' }, { wall: 4, c: 120, w: 3, type: 'door', swing: -1, mark: n + '04' }, { wall: 4, c: 70, w: 6, type: 'cased' },
      { wall: 5, c: 60, w: 3, type: 'door', swing: -1, mark: n + '04' }, { wall: 6, c: 60, w: 3, type: 'door', swing: 1, mark: n + '04' },
      { wall: 8, c: 7, w: 3, type: 'door', swing: 1, mark: n + '06' }, { wall: 8, c: 23, w: 3, type: 'door', swing: 1, mark: n + '06' },
    ];
    L.rooms = [{ name: 'OFFICE', no: n + '01', pts: rect(0, 0, 60, 30) }, { name: 'OPEN OFFICE', no: n + '02', pts: rect(0, 30, 60, 90) }, { name: 'BREAK ROOM', no: n + '03', pts: rect(60, 30, 90, 90) },
      { name: n === '2' ? 'CONFERENCE' : 'TRAINING', no: n + '05', pts: rect(90, 30, 150, 90) }, { name: 'WORKROOM', no: n + '07', pts: rect(90, 0, 150, 30) },
      { name: 'MEN', no: n + '08', pts: rect(60, 0, 75, 15) }, { name: 'WOMEN', no: n + '09', pts: rect(75, 0, 90, 15) }, { name: 'CORRIDOR', no: n + '10', pts: rect(60, 15, 90, 30) }];
    return L;
  };
  return { grid: G, floors: [l1, upper('2'), upper('3')], levels: [['LEVEL 1', 0], ['LEVEL 2', 14], ['LEVEL 3', 28], ['ROOF', 42]], ceilings: { 'LOBBY': ['ACT 2x4', 11], 'SUITE A': ['ACT 2x4', 10], 'SUITE B': ['ACT 2x4', 10], MEN: ['GYP BD', 9], WOMEN: ['GYP BD', 9], CORRIDOR: ['ACT 2x2', 9] } };
}

/**
 * The commercial set in ONE file, every discipline mixed (the owner's normal upload): G, C, L, A, S, M, P, E, FP.
 * opts.pages: pad to this many sheets with more MEP / detail sheets; opts.imageMB: add scanned-detail pages with
 * this many MB of raster images in total (needs opts.deflate (bytes→bytes) to keep the file honest about size);
 * opts.only: a discipline list to make a split upload (e.g. ['A'], ['S'], ['M']); opts.rev: revision text.
 */
export function commercialSet(opts = {}) {
  const doc = new Pdf(), T = commercialTruth(), k = 9, [W, H] = sheetSize(), ox = 360, oy = 1380;
  const proj = 'MAPLE STREET OFFICE BUILDING', only = opts.only ? new Set(opts.only) : null, sheets = [];
  const want = d => !only || only.has(d);
  const S = (number, title, fn, d) => { if (!want(d)) return; const pg = doc.page(W, H); titleBlock(pg, { project: proj, number, title, rev: opts.rev || '' }); fn(pg); sheets.push([number, title, d]); };
  const plan = (pg, i, o = {}) => drawBuilding(pg, T.floors[i], k, ox, oy, { poche: o.light ? 0 : 0.35, tags: !o.light, ...o });
  const grd = pg => grid(pg, k, ox, oy, T.grid);
  const title = (pg, t, sc = '1/8" = 1\'-0"') => drawingTitle(pg, ox, oy - 112 * k, t, sc);
  const levelNames = ['FIRST', 'SECOND', 'THIRD'];
  // ---- the sheet list (index) first, so the cover can print it
  const list = [];
  const L = (n, t, d) => list.push([n, t, d]);
  L('G001', 'COVER SHEET AND SHEET INDEX', 'G'); L('G002', 'CODE ANALYSIS', 'G'); L('C101', 'SITE PLAN', 'C'); L('C201', 'UTILITY PLAN', 'C'); L('L101', 'LANDSCAPE PLAN', 'L');
  L('A001', 'GENERAL NOTES AND LEGEND', 'A'); levelNames.forEach((n, i) => L('A10' + (i + 1), n + ' FLOOR PLAN', 'A')); L('A104', 'ROOF PLAN', 'A'); L('A105', 'ENLARGED RESTROOM PLANS', 'A');
  L('A201', 'EXTERIOR ELEVATIONS', 'A'); L('A202', 'EXTERIOR ELEVATIONS', 'A'); L('A301', 'BUILDING SECTIONS', 'A');
  levelNames.forEach((n, i) => L('A40' + (i + 1), n + ' FLOOR REFLECTED CEILING PLAN', 'A')); L('A501', 'DETAILS', 'A'); L('A601', 'DOOR AND WINDOW SCHEDULES', 'A'); L('A602', 'ROOM FINISH SCHEDULE', 'A');
  L('S001', 'GENERAL STRUCTURAL NOTES', 'S'); L('S101', 'FOUNDATION PLAN', 'S'); L('S102', 'SECOND FLOOR FRAMING PLAN', 'S'); L('S103', 'THIRD FLOOR FRAMING PLAN', 'S'); L('S104', 'ROOF FRAMING PLAN', 'S'); L('S501', 'STRUCTURAL DETAILS', 'S');
  levelNames.forEach((n, i) => L('M10' + (i + 1), n + ' FLOOR HVAC PLAN', 'M')); L('M501', 'MECHANICAL SCHEDULES', 'M');
  levelNames.forEach((n, i) => L('P10' + (i + 1), n + ' FLOOR PLUMBING PLAN', 'P'));
  levelNames.forEach((n, i) => L('E10' + (i + 1), n + ' FLOOR LIGHTING PLAN', 'E')); L('E601', 'PANEL SCHEDULES', 'E');
  L('FP101', 'FIRE SPRINKLER PLAN', 'FP');
  const pad = Math.max(0, (opts.pages || 0) - list.length - (opts.imageMB ? 4 : 0));
  for (let i = 0; i < pad; i++) { const d = ['M', 'E', 'P', 'A', 'S'][i % 5]; L(`${d}${700 + i}`, ['ENLARGED MECHANICAL ROOM', 'LIGHTING DETAILS', 'PLUMBING RISER DIAGRAM', 'WALL TYPES AND DETAILS', 'CONNECTION DETAILS'][i % 5], d); }
  if (opts.imageMB) for (let i = 0; i < 4; i++) L('A9' + String(i).padStart(2, '0'), 'EXISTING CONDITIONS PHOTOS', 'A');

  let imgIds = null;
  for (const [num, ttl, d] of list) {
    S(num, ttl, pg => {
      const t = ttl;
      if (num === 'G001') {
        pg.text(200, 1520, proj, 36, { bold: true }); pg.text(200, 1480, 'NEW 3-STORY OFFICE BUILDING - SHELL AND TENANT IMPROVEMENTS', 14);
        let y = 1380, x = 200;
        const rows = list.map(r => [r[0], r[1]]);
        for (let i = 0; i < rows.length; i += 40) { table(pg, x, y, i ? 'SHEET INDEX (CONT.)' : 'SHEET INDEX', [['SHEET', 70], ['TITLE', 300]], rows.slice(i, i + 40), 7); x += 420; }
      } else if (num === 'G002') { pg.text(200, 1500, 'CODE ANALYSIS: IBC 2021, OCCUPANCY B, TYPE IIB, FULLY SPRINKLERED', 10); }
      else if (num === 'C101') {
        const kc = 3.6, cx = 700, cy = 1300;   // 1" = 20'
        const X = x => cx + x * kc, Y = y => cy - y * kc;
        pg.rect(X(0), Y(90), 150 * kc, 90 * kc, 1.4); pg.text(X(75), Y(45), 'PROPOSED BUILDING', 9, { anchor: 'center', bold: true });
        pg.text(X(75), Y(45) - 12, 'FF EL. 100.00', 7, { anchor: 'center' });
        pg.rect(X(-30), Y(200), 240 * kc, 90 * kc, 0.8); pg.text(X(90), Y(160), 'ASPHALT PAVING', 8, { anchor: 'center' });
        for (let i = 0; i < 24; i++) { const x = -20 + i * 9; pg.line(X(x), Y(110), X(x), Y(128), 0.4); }
        for (let i = 0; i < 24; i++) { const x = -20 + i * 9; pg.line(X(x), Y(182), X(x), Y(200), 0.4); }
        pg.text(X(90), Y(140), '46 PARKING SPACES (2 ACCESSIBLE)', 8, { anchor: 'center' });
        pg.line(X(-30), Y(110), X(210), Y(110), 1.0); pg.text(X(214), Y(110), '6" CONCRETE CURB', 6.5);
        drawingTitle(pg, cx, cy - 260 * kc - 10 + 100, 'SITE PLAN', '1" = 20\'-0"');
      } else if (num === 'C201') {
        const kc = 3.6, cx = 700, cy = 1300, X = x => cx + x * kc, Y = y => cy - y * kc;
        pg.rect(X(0), Y(90), 150 * kc, 90 * kc, 1.0);
        pg.line(X(20), Y(90), X(20), Y(260), 0.8, 0, [10, 4]); pg.text(X(22), Y(200), '8" SS', 7);
        pg.line(X(130), Y(90), X(130), Y(260), 0.8, 0, [10, 4]); pg.text(X(132), Y(200), '6" W', 7);
        pg.line(X(150), Y(45), X(240), Y(45), 0.8, 0, [10, 4]); pg.text(X(200), Y(47), '4" FS', 7);
        drawingTitle(pg, cx, cy - 300 * kc + 100, 'UTILITY PLAN', '1" = 20\'-0"');
      } else if (num === 'L101') { pg.text(400, 900, 'LANDSCAPE PLAN - SEE PLANTING SCHEDULE', 10); for (let i = 0; i < 30; i++) pg.circle(400 + i * 40, 800, 10, 0.3); }
      else if (/^A10[123]$/.test(num)) {
        const i = +num[3] - 1; grd(pg); plan(pg, i);
        dimension(pg, k, ox, oy, -0.5, 150.5, -14, true); dimension(pg, k, ox, oy, -0.5, 90.5, -14, false);
        T.grid.xs.slice(1).forEach(([, x], j) => dimension(pg, k, ox, oy, T.grid.xs[j][1], x, -10, true));
        if (i === 0) { pg.text(ox + 60 * k + 8, oy - 75 * k, 'DEMISING WALL', 6, { rot: Math.PI / 2 }); pg.text(ox + 90 * k + 8, oy - 75 * k, 'DEMISING WALL', 6, { rot: Math.PI / 2 }); }
        // columns at the grid (filled)
        T.grid.xs.forEach(([, x]) => T.grid.ys.forEach(([, y]) => pg.fillRect(ox + (x - 0.5) * k, oy - (y + 0.5) * k, k, k, 0)));
        title(pg, t);
      } else if (num === 'A104') { grd(pg); pg.rect(ox, oy - 90 * k, 150 * k, 90 * k, 1.2); pg.text(ox + 75 * k, oy - 45 * k, 'TPO ROOFING', 9, { anchor: 'center' }); [30, 75, 120].forEach(x => pg.rect(ox + x * k - 30, oy - 40 * k, 60, 40, 0.6)); title(pg, t); }
      else if (num === 'A105') { drawBuilding(pg, { walls: T.floors[0].walls.slice(6), openings: [], rooms: [] }, 36, 200 - 60 * 36, 1500, { labels: false }); drawingTitle(pg, 300, 900, 'ENLARGED RESTROOM PLAN', '1/2" = 1\'-0"'); }
      else if (num === 'A201' || num === 'A202') { pg.rect(300, 400, 150 * k, 42 * k, 1.2); T.levels.forEach(([n, e]) => { const y = 400 + e * k; pg.line(240, y, 300 + 150 * k + 60, y, 0.3, 0, [8, 4]); pg.text(300 + 150 * k + 70, y + 6, n, 8, { bold: true }); pg.text(300 + 150 * k + 70, y - 6, 'EL. ' + ftIn(e), 7); }); drawingTitle(pg, 300, 330, num === 'A201' ? 'SOUTH ELEVATION' : 'NORTH ELEVATION', '1/8" = 1\'-0"'); }
      else if (num === 'A301') {
        pg.rect(300, 400, 90 * k, 42 * k, 1.2);
        T.levels.forEach(([n, e]) => { const y = 400 + e * k; pg.line(260, y, 300 + 90 * k + 60, y, 0.3, 0, [8, 4]); pg.text(300 + 90 * k + 70, y + 6, n, 8, { bold: true }); pg.text(300 + 90 * k + 70, y - 6, 'EL. ' + ftIn(e), 7); });
        drawingTitle(pg, 300, 330, 'BUILDING SECTION', '1/8" = 1\'-0"');
      } else if (/^A40[123]$/.test(num)) {
        const i = +num[3] - 1; grd(pg); plan(pg, i, { light: true });
        T.floors[i].rooms.forEach(r => {
          const [ct, ht] = T.ceilings[r.name] || ['ACT 2x4', 9];
          const xs = r.pts.map(p => p[0]), ys = r.pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          if (/ACT/.test(ct)) for (let x = Math.min(...xs) + 2; x < Math.max(...xs) - 0.5; x += 2) pg.line(ox + x * k, oy - (Math.min(...ys) + 0.5) * k, ox + x * k, oy - (Math.max(...ys) - 0.5) * k, 0.1, 0.5);
          pg.rect(ox + cx * k - 26, oy - cy * k - 14, 52, 24, 0.4); pg.text(ox + cx * k, oy - cy * k + 1, ct, 6, { anchor: 'center' }); pg.text(ox + cx * k, oy - cy * k - 8, ftIn(ht) + ' AFF', 6, { anchor: 'center' });
        });
        title(pg, t);
      } else if (num === 'A601') {
        const doors = [['101', '6\'-0" x 7\'-0"', 'STOREFRONT PAIR', 'ALUMINUM'], ['102', '3\'-0" x 7\'-0"', 'STOREFRONT', 'ALUMINUM'], ['103', '3\'-0" x 7\'-0"', 'FLUSH', 'HOLLOW METAL'], ['104', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'], ['105', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'], ['106', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'],
          ['204', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'], ['206', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'], ['304', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD'], ['306', '3\'-0" x 7\'-0"', 'FLUSH', 'SOLID CORE WOOD']];
        let y = table(pg, 200, 1500, 'DOOR SCHEDULE', [['MARK', 60], ['SIZE', 120], ['TYPE', 140], ['MATERIAL', 140], ['FRAME', 100]], doors.map(r => [...r, 'HM']));
        table(pg, 200, y - 40, 'WINDOW AND STOREFRONT SCHEDULE', [['MARK', 60], ['SIZE', 120], ['TYPE', 160], ['MATERIAL', 120]], [['SF1', '9\'-0" x 9\'-0"', 'STOREFRONT', 'ALUMINUM'], ['SF2', '16\'-0" x 9\'-0"', 'STOREFRONT', 'ALUMINUM'], ['W1', '6\'-0" x 5\'-0"', 'FIXED', 'ALUMINUM']]);
      } else if (num === 'A602') {
        const rows = [];
        T.floors.forEach(F => F.rooms.forEach(r => rows.push([r.no, r.name, /MEN|WOMEN/.test(r.name) ? 'PORCELAIN TILE' : /LOBBY|CORRIDOR/.test(r.name) ? 'LVT' : 'CARPET TILE', /MEN|WOMEN/.test(r.name) ? 'TILE' : '4" RUBBER', /MEN|WOMEN/.test(r.name) ? 'SEMI-GLOSS' : 'PAINT', (T.ceilings[r.name] || ['ACT 2x4'])[0]])));
        table(pg, 200, 1500, 'ROOM FINISH SCHEDULE', [['NO.', 50], ['ROOM NAME', 130], ['FLOOR', 120], ['BASE', 90], ['WALLS', 90], ['CEILING', 90]], rows);
      } else if (num === 'A001' || num === 'S001' || num === 'S501' || num === 'A501' || /^[A-Z]{1,2}[79]\d\d$/.test(num)) {
        if (/EXISTING CONDITIONS/.test(ttl) && opts.imageMB) {
          if (!imgIds) imgIds = [];
          const each = opts.imageMB * 1e6 / 4, side = Math.round(Math.sqrt(each / 3));
          const raw = new Uint8Array(side * side * 3); let s = (num.charCodeAt(3) * 7919) >>> 0;
          for (let j = 0; j < raw.length; j++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; raw[j] = (s >>> 16) & 0xff; }
          const id = doc.image(side, side, opts.deflate ? opts.deflate(raw) : raw, { filter: opts.deflate ? 'FlateDecode' : '' });
          pg.image(id, 200, 300, 1200, 1200); pg.text(200, 280, 'PHOTO: EXISTING SITE CONDITIONS', 9);
        } else {
          pg.text(200, 1500, t, 14, { bold: true });
          for (let j = 0; j < 30; j++) pg.text(200, 1460 - j * 14, `${j + 1}. THE CONTRACTOR SHALL VERIFY ALL CONDITIONS IN THE FIELD PRIOR TO STARTING WORK ITEM ${j + 1}.`, 7);
          for (let j = 0; j < 6; j++) { const x = 1100 + (j % 3) * 380, y = 1100 - Math.floor(j / 3) * 420; pg.rect(x, y, 320, 320, 0.6); for (let q = 0; q < 12; q++) pg.line(x + 20, y + 20 + q * 22, x + 300, y + 30 + q * 20, 0.2); drawingTitle(pg, x, y - 30, 'DETAIL ' + (j + 1), '1 1/2" = 1\'-0"'); }
        }
      } else if (num === 'S101') {
        grd(pg); plan(pg, 0, { light: true });
        T.grid.xs.forEach(([, x]) => T.grid.ys.forEach(([, y]) => { pg.rect(ox + (x - 3) * k, oy - (y + 3) * k, 6 * k, 6 * k, 0.5); pg.text(ox + (x + 3.5) * k, oy - (y - 3.5) * k, 'F6', 6); pg.fillRect(ox + (x - 0.5) * k, oy - (y + 0.5) * k, k, k, 0); }));
        pg.text(ox + 75 * k, oy - 50 * k, '5" CONCRETE SLAB ON GRADE W/ 6x6 W2.9xW2.9 WWF', 7, { anchor: 'center' });
        pg.text(ox + 5 * k, oy - 92 * k, 'CONTINUOUS FOOTING CF2 24" WIDE', 6.5);
        pg.text(ox + 30 * k, oy + 30, 'FOOTING SCHEDULE: F6 = 6\'-0" x 6\'-0" x 1\'-6"', 7);
        title(pg, t);
      } else if (/^S10[234]$/.test(num)) {
        grd(pg);
        T.grid.xs.forEach(([, x]) => T.grid.ys.forEach(([, y]) => pg.fillRect(ox + (x - 0.5) * k, oy - (y + 0.5) * k, k, k, 0)));
        T.grid.ys.forEach(([, y]) => T.grid.xs.slice(1).forEach(([, x], j) => { const x0 = T.grid.xs[j][1]; pg.line(ox + (x0 + 0.5) * k, oy - y * k, ox + (x - 0.5) * k, oy - y * k, 1.6); pg.text(ox + ((x0 + x) / 2) * k, oy - y * k + 4, 'W18x35', 6, { anchor: 'center' }); }));
        T.grid.xs.forEach(([, x]) => T.grid.ys.slice(1).forEach(([, y], j) => { const y0 = T.grid.ys[j][1]; pg.line(ox + x * k, oy - (y0 + 0.5) * k, ox + x * k, oy - (y - 0.5) * k, 1.2); pg.text(ox + x * k + 4, oy - ((y0 + y) / 2) * k, 'W16x26', 6, { rot: Math.PI / 2 }); }));
        pg.text(ox + 15 * k, oy - 15 * k, '24K8 @ 5\'-0" O.C.', 7);
        title(pg, t);
      } else if (/^M10[123]$/.test(num)) {
        const i = +num[3] - 1; grd(pg); plan(pg, i, { light: true });
        // a supply trunk along the corridor line, branches, diffusers, an RTU tag on each floor
        const duct = (x0, y0, x1, y1, w) => { const h = x0 === x1; [-w / 2, w / 2].forEach(o => pg.line(ox + (x0 + (h ? o : 0)) * k, oy - (y0 + (h ? 0 : o)) * k, ox + (x1 + (h ? o : 0)) * k, oy - (y1 + (h ? 0 : o)) * k, 0.5)); };
        duct(5, 45, 145, 45, 2); pg.text(ox + 70 * k, oy - 43.5 * k, '24x14 SA', 6);
        [15, 45, 105, 135].forEach(x => { duct(x, 46, x, 75, 1); for (let y = 55; y <= 75; y += 10) { pg.rect(ox + (x - 1) * k, oy - (y + 1) * k, 2 * k, 2 * k, 0.4); pg.text(ox + (x + 1.5) * k, oy - y * k, 'SD-1', 5); } });
        if (i === 0) pg.text(ox + 75 * k, oy - 70 * k, 'RTU-1 ABOVE', 7, { anchor: 'center' });
        title(pg, t);
      } else if (num === 'M501') { table(pg, 200, 1500, 'ROOFTOP UNIT SCHEDULE', [['MARK', 60], ['TONS', 60], ['CFM', 80]], [['RTU-1', '25', '10000'], ['RTU-2', '25', '10000'], ['RTU-3', '20', '8000']]); }
      else if (/^P10[123]$/.test(num)) {
        const i = +num[3] - 1; grd(pg); plan(pg, i, { light: true });
        [[63, 3], [66, 3], [69, 3], [63, 11], [78, 3], [81, 3], [84, 3], [78, 11]].forEach(([x, y], j) => { pg.rect(ox + x * k, oy - (y + 2) * k, 1.5 * k, 2 * k, 0.4); pg.text(ox + (x + 0.75) * k, oy - (y + 3) * k, j % 4 === 3 ? 'LAV-1' : 'WC-1', 5, { anchor: 'center' }); });
        pg.line(ox + 75 * k, oy - 1 * k, ox + 75 * k, oy - 45 * k, 0.8, 0, [8, 3]); pg.text(ox + 76 * k, oy - 30 * k, '4" SAN', 6);
        pg.line(ox + 70 * k, oy - 1 * k, ox + 70 * k, oy - 45 * k, 0.8, 0, [4, 2]); pg.text(ox + 71 * k, oy - 30 * k, '1-1/2" CW', 6);
        title(pg, t);
      } else if (/^E10[123]$/.test(num)) {
        const i = +num[3] - 1; grd(pg); plan(pg, i, { light: true });
        for (let x = 6; x < 150; x += 12) for (let y = 36; y < 88; y += 10) { if (x > 58 && x < 92) continue; pg.rect(ox + x * k, oy - (y + 4) * k, 2 * k, 4 * k, 0.4); }
        pg.text(ox + 62 * k, oy - 20 * k, 'PANEL L' + (i + 1), 6);
        title(pg, t);
      } else if (num === 'E601') { table(pg, 200, 1500, 'PANEL SCHEDULE', [['PANEL', 80], ['VOLTS', 80], ['AMPS', 80]], [['MDP', '480/277', '800'], ['L1', '208/120', '225'], ['L2', '208/120', '225'], ['L3', '208/120', '225']]); }
      else if (num === 'FP101') { grd(pg); plan(pg, 0, { light: true }); for (let x = 7; x < 150; x += 15) for (let y = 7; y < 90; y += 15) pg.circle(ox + x * k, oy - y * k, 3, 0.4); title(pg, t); }
    }, d);
  }
  return { bytes: doc.save(), truth: T, k, sheets };
}

/** A scan of a PDF page: the page rendered to a JPEG (by the caller, in a browser) wrapped in a one-page PDF. */
export function scanPdf(jpegBytes, w, h, pageW = 2592, pageH = 1728) {
  const doc = new Pdf(), id = doc.image(w, h, jpegBytes, { filter: 'DCTDecode' }), pg = doc.page(pageW, pageH);
  pg.image(id, 0, 0, pageW, pageH); return doc.save();
}
