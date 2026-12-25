// patch WALLSTOP (owner's real plan set, 12/24: grid dots, tags and dimension lines were read as walls — 2.7 times too much drywall).
// Before any amount is taken from a floor plan's walls, the walls are checked against what the same sheet prints and against what a
// building can be. ONE check that fails = "walls not sure": no wall amount is given (autotakeoff.js, takeoff.js), the line stays with
// "Needs measuring". Nothing is corrected here and nothing is guessed. Plain functions (no DOM): page, worker, server and tests.
import { isDimText, parseDim } from './planscale.js';

const hyp = Math.hypot, s = v => (v == null ? '' : String(v)).trim();
const lenOf = w => hyp(w.b.x - w.a.x, w.b.y - w.a.y);
const xf = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const segDist = (p, w) => { const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - w.a.x) * dx + (p.y - w.a.y) * dy) / L2)); return hyp(p.x - w.a.x - t * dx, p.y - w.a.y - t * dy); };

/* the most wall a floor can have: about 0.2 ft of wall per SF of floor in a normal building, 0.3 in small, much divided units; the
   outside wall weighs more on a small floor. The real sets we checked have 0.18 to 0.26; a misread one had 0.48 to 0.57 */
export const mostWallPerSF = area => 0.32 + 2.6 / Math.sqrt(Math.max(area, 60));

/* walls that border no closed space on either side (a fence, a dimension line, a property line — or an outside wall that does not
   close), by filling the sheet from outside on half-foot cells → LF */
export function openWallLF(walls) {
  if (!walls.length) return 0;
  const xs = walls.flatMap(w => [w.a.x, w.b.x]), ys = walls.flatMap(w => [w.a.y, w.b.y]), x0 = Math.min(...xs) - 2, y0 = Math.min(...ys) - 2;
  const W = Math.max(...xs) + 2 - x0, H = Math.max(...ys) + 2 - y0, c = Math.max(0.5, Math.sqrt(W * H / 4e5)), nx = Math.ceil(W / c) + 1, ny = Math.ceil(H / c) + 1, g = new Uint8Array(nx * ny);
  walls.forEach(w => { const L = lenOf(w), n = Math.max(1, Math.ceil(L / (c * 0.4))); for (let i = 0; i <= n; i++) { const x = Math.round((w.a.x + (w.b.x - w.a.x) * i / n - x0) / c), y = Math.round((w.a.y + (w.b.y - w.a.y) * i / n - y0) / c); g[y * nx + x] = 1; if (x + 1 < nx) g[y * nx + x + 1] = 1; if (y + 1 < ny) g[(y + 1) * nx + x] = 1; } });
  const q = [0]; g[0] = 2;
  while (q.length) { const i = q.pop(), x = i % nx, y = (i - x) / nx; if (x > 0 && !g[i - 1]) { g[i - 1] = 2; q.push(i - 1); } if (x < nx - 1 && !g[i + 1]) { g[i + 1] = 2; q.push(i + 1); } if (y > 0 && !g[i - nx]) { g[i - nx] = 2; q.push(i - nx); } if (y < ny - 1 && !g[i + nx]) { g[i + nx] = 2; q.push(i + nx); } }
  const at = (x, y) => { const i = Math.round((x - x0) / c), j = Math.round((y - y0) / c); return i < 0 || j < 0 || i >= nx || j >= ny ? 2 : g[j * nx + i]; };
  let open = 0;
  walls.forEach(w => { const L = lenOf(w); if (L < 0.5) return; const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, n = Math.max(1, Math.round(L)); let o = 0;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * L, x = w.a.x + ux * t, y = w.a.y + uy * t; const v = [-1, 1].map(sd => [1.1, 1.7].map(d => at(x - uy * sd * d, y + ux * sd * d))); if (v.every(e => e.includes(2) && !e.includes(0))) o++; }
    open += L * o / n; });
  return open;
}

/** plan: { walls, rooms } in feet · texts: the sheet's text runs (sheet points) · m: sheet → feet · ftPerPt.
 *  → { v: 1, sure, why: [plain sentences], n: the numbers behind them } */
export function wallsSure(plan, texts, m, ftPerPt) {
  const walls = ((plan && plan.walls) || []).filter(w => !w.deleted && lenOf(w) > 0.3), rooms = (plan && plan.rooms) || [], why = [];
  const LF = walls.reduce((a, w) => a + lenOf(w), 0), area = rooms.reduce((a, r) => a + (+r.area || 0), 0), n = { walls: walls.length, lf: Math.round(LF), sf: Math.round(area) };
  if (!walls.length) return { v: 1, sure: true, why, n };
  const T = (texts || []).filter(t => s(t.text)), k = ftPerPt || (m ? hyp(m[0], m[1]) : 0), at = t => xf(m, t.cx ?? t.x, t.cy ?? t.y);
  // 1. far more wall than a floor can have
  n.perSF = area > 0 ? Math.round(LF / area * 100) / 100 : null; n.most = Math.round(mostWallPerSF(area) * 100) / 100;
  if (area > 0 && LF / area > mostWallPerSF(area)) why.push(`${Math.round(LF).toLocaleString('en-US')} ft of walls on ${Math.round(area).toLocaleString('en-US')} SF of floor is more than a building can have`);
  // 2. slanted pieces that end loose or at a tag
  const slant = walls.filter(w => { const a = Math.abs(Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180 / Math.PI) % 90; return Math.min(a, 90 - a) > 3; });
  const tags = m ? T.filter(t => s(t.text).length <= 5 && !isDimText(t.text)).map(at) : [];
  n.slant = slant.filter(w => [w.a, w.b].some(p => !walls.some(v => v !== w && segDist(p, v) < 0.75) || (lenOf(w) < 12 && tags.some(q => hyp(q.x - p.x, q.y - p.y) < 2)))).length;
  if (n.slant >= 3) why.push(`${n.slant} slanted pieces that end at a tag or in the open were read as walls`);
  // 3. walls that lie on dimension strings
  n.dims = 0; n.onDims = 0; let mx = 0, my = 0;
  if (m && k > 0) T.forEach(t => {
    if (!isDimText(t.text)) return; const v = parseDim(t.text); if (!(v > 1.5)) return;
    const vert = Math.abs(Math.abs(t.rot || 0) - Math.PI / 2) < 0.1; if (!vert && Math.abs(t.rot || 0) > 0.1) return;
    n.dims++; if (vert) my = Math.max(my, v); else mx = Math.max(mx, v);
    const p = at(t), h = (t.h || 6) * k;
    if (walls.some(w => { const l = lenOf(w); if (l < 2) return false; const ux = (w.b.x - w.a.x) / l, uy = (w.b.y - w.a.y) / l; if (Math.abs(vert ? uy : ux) < 0.98) return false; const dx = p.x - w.a.x, dy = p.y - w.a.y, d = dx * ux + dy * uy; return d > -0.3 && d < l + 0.3 && Math.abs(dy * ux - dx * uy) < h * 1.3; })) n.onDims++;
  });
  if (n.onDims >= 3 || (n.onDims === 2 && n.dims < 30)) why.push(`${n.onDims} dimension lines were read as walls`);
  // 4. rooms without a name
  const un = rooms.filter(r => !r.named), unSF = un.reduce((a, r) => a + (+r.area || 0), 0); n.unnamed = un.length; n.unnamedPct = area > 0 ? Math.round(unSF / area * 100) : null;
  if (!rooms.length && walls.length >= 4) why.push('the walls close no room');
  else if (un.length >= 3 && unSF > area * 0.25) why.push(`${un.length} of ${rooms.length} spaces between the walls have no room name`);
  // 5. outside walls that do not close
  n.openLF = Math.round(openWallLF(walls)); n.openPct = Math.round(n.openLF / LF * 100);
  if (n.openLF > 30 && n.openLF > LF * 0.06) why.push(`${n.openLF} ft of the walls close no space (the outside wall is open, or these are not walls)`);
  // 6. the building against its longest dimension
  const X = walls.flatMap(w => [w.a.x, w.b.x]), Y = walls.flatMap(w => [w.a.y, w.b.y]), bw = Math.max(...X) - Math.min(...X), bh = Math.max(...Y) - Math.min(...Y);
  n.size = [Math.round(bw * 10) / 10, Math.round(bh * 10) / 10]; n.longest = [Math.round(mx * 10) / 10, Math.round(my * 10) / 10];
  if (mx > bw * 1.06 + 1.5 || my > bh * 1.06 + 1.5) { const x = mx > bw * 1.06 + 1.5; why.push(`the sheet prints ${Math.round(x ? mx : my)} ft for the building, the walls read are only ${Math.round(x ? bw : bh)} ft`); }
  return { v: 1, sure: !why.length, why, n };
}

/* PLANEXACT (owner, 12/25: "make sure my takeoffs are accurate"): made-up plans with known truth gave wrong amounts from walls that were
   read right — the sheet was printed at another size, or the wrong sheets were added up. More checks, same rule: hold it back, say why,
   guess nothing. */
/** does anything on the sheet back the scale up? scale: planscale.sheetScale's answer → [reasons] (empty = backed up, or set by a person) */
export function scaleWhy(scale) {
  const k = scale && scale.ftPerPt; if (!(k > 0)) return [];
  if (scale.mismatch) return ['the scale note and the printed dimensions disagree'];
  if (scale.source !== 'note') return [];
  const pairs = scale.pairs || [], bars = scale.bars || [], near = (v, t = 0.01) => pairs.filter(p => Math.abs(p.ftPerPt / v - 1) <= t).length, on = near(k);
  if (pairs.length) {
    const best = pairs.reduce((a, p) => Math.max(a, near(p.ftPerPt)), 0);
    if (!on || (best >= 3 && best > on * 2 && pairs.filter(p => Math.abs(p.ftPerPt / k - 1) > 0.01).some(p => near(p.ftPerPt) === best))) return [`the printed dimensions do not measure as the scale note says (${scale.label || 'scale'}): the sheet may be printed at another size`];
    return [];
  }
  if (bars.length) return bars.some(b => Math.abs(b.ftPerPt / k - 1) <= 0.015) ? [] : ['the scale bar and the scale note do not agree: the sheet may be printed at another size'];
  return [`only the scale note gives the size (${scale.label || 'scale'}): no dimension or scale bar on the sheet proves it`];
}
/** two buildings (or two floors) on one sheet, read as one floor → [reasons]: two floor titles, or an empty strip with rooms on both sides
    (walls in one line across such a strip are joined by the reader, so the walls alone do not show it) */
export function apartWhy(plan, texts) {
  const NAMES = new Set((texts || []).map(t => (/^\W*(?:\d\s+)?((?:BASEMENT|GROUND|FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|UPPER|LOWER|MAIN|LOFT|1ST|2ND|3RD|4TH|5TH|6TH)(?:\s+(?:FLOOR|LEVEL))?|(?:LEVEL|FLOOR)\s+\d{1,2})\s+(?:FLOOR\s+)?PLAN\W*$/i.exec(s(t.text)) || [])[1]).filter(Boolean).map(x => x.toUpperCase().replace(/\s+(FLOOR|LEVEL)$/, '')));
  if (NAMES.size > 1) return [`the sheet shows more than one floor plan (${[...NAMES].map(x => x.toLowerCase()).join(', ')}) and they were read as one floor`];
  const R = ((plan && plan.rooms) || []).filter(r => r.points && r.points.length > 2 && +r.area > 0), all = R.reduce((a, r) => a + +r.area, 0);
  for (const ax of ['x', 'y']) {
    const I = R.map(r => ({ a: Math.min(...r.points.map(p => p[ax])), b: Math.max(...r.points.map(p => p[ax])), sf: +r.area })).sort((p, q) => p.a - q.a); let end = -Infinity, sf = 0;
    for (const i of I) { if (end > -Infinity && i.a - end >= 6 && sf > all * 0.2 && all - sf > all * 0.2) return [`two separate plans stand ${Math.round(i.a - end)} ft apart on this sheet and were read as one floor`]; end = Math.max(end, i.b); sf += i.sf; }
  }
  return [];
}
/** levels: [{ n, name, sheet: { number, title, scale, levelGuess }, plan, list: [all sheets of this floor] }] → Map(level → [reasons]) */
export function floorsWhy(levels) {
  const out = new Map(), len = p => ((p && p.walls) || []).filter(w => !w.deleted).reduce((a, w) => a + lenOf(w), 0);
  levels.forEach(L => {
    const S = L.sheet, title = s(S.title).toUpperCase(), why = [...scaleWhy(S.scale), ...(S.view ? [] : apartWhy(L.plan, S.texts))], more = (L.list || []).filter(x => x !== S);
    // another sheet of the same floor with other walls: a part of the floor, a newer drawing, an option
    const lf = len(S.plan || L.plan), other = more.filter(x => Math.abs(len(x.plan) / (lf || 1) - 1) > 0.02);
    if (other.length && !L.picked) why.push(`${L.name} is drawn on ${more.length + 1} sheets (${[S, ...more].map(x => x.number).join(', ')}) that do not show the same walls; only one was read`);
    if (levels.length > 1 && S.levelGuess) why.push(`the title of ${S.number} (“${s(S.title).slice(0, 60)}”) does not say which floor it is: it may be another version, option or part of the same floor`);
    if (/\bTYP(ICAL|\.)?\s+(FLOOR|LEVEL)|\bTHRU\b|\bTHROUGH\b|(ST|ND|RD|TH)\s*(-|–|TO|&|AND)\s*\d+(ST|ND|RD|TH)\b|\b(FLOORS|LEVELS)\s+\d/.test(title)) why.push(`${S.number} (“${s(S.title).slice(0, 60)}”) stands for more than one floor and was counted once`);
    if (why.length) out.set(L, why);
  });
  return out;
}
