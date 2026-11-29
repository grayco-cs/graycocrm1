// Exterior dressing worked out from the drawing (no page code, so systems.js and the tests can use it):
// which wall is the front, where the entry is, and where the commercial storefront pieces go
// (entry canopy, building sign, vertical metal fin screen, fiber-cement accent panels, parapet) and
// the site around the building (sidewalk, curb, parking, planters, street trees; or for a house the
// driveway, front walk, foundation bed, shrubs, lawn and trees).
// Everything is in plan feet. The site is drawn in 3D only (not priced) until "Make the site editable"
// turns it into real outside areas and plants, which the estimate prices like anything drawn.
// Looks come from catalog products by id (settings.dress.*Id), so a material can be swapped like any other.

import { wallLength, wallOpenings, wallHeight, bbox, pointInPoly, polyArea } from './geom.js';
import { findProduct } from './catalog.js';

const ph = o => (o && o.phase) || 'new';

// Defaults for settings.dress. Commercial jobs get the storefront pieces; every job gets the site.
export function dressSettings(P) {
  const com = /^commercial/.test(P.type);
  const d = (P.settings && P.settings.dress) || {};
  const pick = (k, def) => (d[k] == null ? def : d[k]);
  return {
    site: pick('site', true),
    sign: pick('sign', com), signText: d.signText || '',
    canopy: pick('canopy', com), fins: pick('fins', com), accent: pick('accent', com),
    parapet: pick('parapet', com ? 3 : 0),
    accentId: d.accentId || 'sid-fc-panel-cedar', finId: d.finId || 'ext-fin-black', canopyId: d.canopyId || 'ext-canopy-black',
    capId: d.capId || 'ext-cap-silver', curbId: d.curbId || 'hs-concrete-broom-finish-4', drivewayId: d.drivewayId || 'hs-concrete-broom-finish-4',
    walkId: d.walkId || 'hs-concrete-broom-finish-4', bedId: d.bedId || 'ls-mulch-brown', lawnId: d.lawnId || 'ls-sod-bermuda',
    shrubId: d.shrubId || 'ls-plant-boxwood-3-gal', treeId: d.treeId || 'ls-plant-live-oak-3-cal',
  };
}

const OPEN_SCORE = (o, p) => {
  const s = `${o.productId || ''} ${p ? p.name : ''}`.toLowerCase();
  if (o.type === 'door' && /storefront|sf-/.test(s)) return 4;
  if (o.type === 'door' && /ext|entry|front/.test(s)) return 3;
  if (o.type === 'door') return 1.5;
  if (o.type === 'garage') return 1.2;
  if (o.type === 'slider') return 0.5;
  return 0.1;
};

// Plan normal pointing out of the building from wall w.
function outward(w, level, box) {
  const L = wallLength(w) || 1, d = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, n = { x: -d.y, y: d.x };
  const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, off = (w.thickness || 0.5) / 2 + 0.6;
  const indoor = level.rooms.filter(r => !r.outdoor);
  const in1 = indoor.some(r => pointInPoly({ x: m.x + n.x * off, y: m.y + n.y * off }, r.points));
  const in2 = indoor.some(r => pointInPoly({ x: m.x - n.x * off, y: m.y - n.y * off }, r.points));
  let s;
  if (in1 !== in2) s = in1 ? -1 : 1;
  else { const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 }; s = ((m.x - c.x) * n.x + (m.y - c.y) * n.y) >= 0 ? 1 : -1; }
  return { d, n: { x: n.x * s, y: n.y * s } };
}

// The front: the outside wall with the main entry (storefront door > exterior door > any door), the longest on a tie.
export function frontOf(P, catalog) {
  const L = P.levels && P.levels[0]; if (!L) return null;
  const ext = L.walls.filter(w => w.exterior && ph(w) !== 'demo' && wallLength(w) > 4);
  if (!ext.length) return null;
  const box = bbox(ext.flatMap(w => [w.a, w.b]));
  let best = null;
  ext.forEach(w => {
    const ops = wallOpenings(w, L.openings.filter(o => ph(o) !== 'demo'));
    let top = null, score = 0;
    ops.forEach(sp => { const sc = OPEN_SCORE(sp.o, findProduct(catalog || [], sp.o.productId)); if (sc > score) { score = sc; top = sp; } });
    const total = score * 100 + wallLength(w) / 1000;
    if (!best || total > best.total) best = { w, ops, entry: top, total };
  });
  const w = best.w, Lw = wallLength(w), H = wallHeight(w, L), { d, n } = outward(w, L, box);
  const ang = Math.atan2(n.x, n.y);   // 3D rotation.y that turns local +z to face out of this wall
  const at = (u, off = 0) => ({ x: w.a.x + d.x * u + n.x * off, y: w.a.y + d.y * u + n.y * off });
  // solid stretches of the wall (between openings), longest first
  const solid = []; let u = 0;
  best.ops.forEach(sp => { if (sp.u0 - u > 0.5) solid.push([u, sp.u0]); u = Math.max(u, sp.u1); });
  if (Lw - u > 0.5) solid.push([u, Lw]);
  return { level: L, wall: w, len: Lw, H, d, n, ang, at, ops: best.ops, entry: best.entry, solid, box, thick: w.thickness || 0.5, phase: ph(w) };
}

// The commercial storefront pieces and their quantities (for drawing and for pricing).
export function storefrontPlan(P, catalog) {
  const D = dressSettings(P);
  if (!/^commercial/.test(P.type)) return null;
  const F = frontOf(P, catalog); if (!F) return null;
  const roofs = (P.roofs || []).filter(r => r.levelId === F.level.id && ph(r) !== 'demo');
  const flatPar = roofs.find(r => r.style === 'flat' && r.parapet > 0);
  const parH = flatPar ? flatPar.parapet : roofs.some(r => r.style !== 'flat') ? 0 : Math.max(0, +D.parapet || 0);
  const out = { F, D, parapetH: parH, parapetOwn: !flatPar && parH > 0, top: F.H + parH, pieces: [] };
  const t2 = F.thick / 2;
  // parapet around the outside walls when no roof draws one (shown and priced as part of the envelope)
  if (out.parapetOwn) {
    const ext = F.level.walls.filter(w => w.exterior && ph(w) !== 'demo');
    out.parapetLF = ext.reduce((a, w) => a + wallLength(w), 0);
    out.parapetWalls = ext.map(w => w.id);
  }
  const e = F.entry;
  let canopySpan = null;
  if (e && e.o.type === 'door') {
    const top = Math.min(F.H, (e.o.sill || 0) + (e.o.height || 7));
    if (D.canopy) {
      const wid = Math.max(8, e.u1 - e.u0 + 5), c = (e.u0 + e.u1) / 2, u0 = Math.max(0, c - wid / 2), u1 = Math.min(F.len, c + wid / 2);
      canopySpan = [u0, u1];
      out.pieces.push({ part: 'canopy', u0, u1, z: Math.min(F.H - 0.6, top + 1.2), depth: 5.5, lf: u1 - u0, label: `Entry canopy – steel, ${Math.round(u1 - u0)}′ × 5′-6″` });
    }
    if (D.sign) {
      const text = (D.signText || P.client || P.name || '').trim().toUpperCase();
      if (text) {
        const c = (e.u0 + e.u1) / 2, want = Math.min(F.len * 0.7, Math.max(8, text.length * 1.35 + 2));
        const u0 = Math.max(0.5, Math.min(F.len - 0.5 - want, c - want / 2));
        const z0 = parH >= 1.6 ? F.H + 0.3 : Math.min(F.H - 1.6, top + 2.4), hh = parH >= 1.6 ? Math.min(2.2, parH - 0.5) : Math.max(1.2, Math.min(2, F.H - top - 3));
        out.pieces.push({ part: 'sign', u0, u1: u0 + want, z: z0, h: hh, text, label: `Building sign – channel letters "${text}"` });
      }
    }
  }
  // fins and accent panels on the solid stretches (fins on the longest, accent panels on the rest)
  const spans = F.solid.map(([a, b]) => {
    if (canopySpan && b > canopySpan[0] && a < canopySpan[1]) {   // keep clear of the canopy
      const left = [a, Math.min(b, canopySpan[0])], right = [Math.max(a, canopySpan[1]), b];
      return [left, right].filter(([x, y]) => y - x > 0.5);
    }
    return [[a, b]];
  }).flat().filter(([a, b]) => b - a >= 3).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
  if (D.fins && spans[0] && spans[0][1] - spans[0][0] >= 5) {
    // the fin screen takes the end of the longest stretch nearest the entry; the rest can take accent panels
    const [a, b] = spans.shift(), len = b - a, w = len >= 14 && D.accent ? Math.min(12, len * 0.55) : Math.min(16, len - 1), h = out.top - 0.8;
    const ec = e ? (e.u0 + e.u1) / 2 : F.len / 2, nearEnd = Math.abs(ec - b) < Math.abs(ec - a);
    const u0 = len >= 14 && D.accent ? (nearEnd ? b - w - 0.5 : a + 0.5) : a + (len - w) / 2;
    out.pieces.push({ part: 'fins', u0, u1: u0 + w, z: 0.6, h, sf: w * h, label: `Vertical metal fin screen ${Math.round(w)}′ × ${Math.round(h)}′` });
    if (len >= 14 && D.accent) { const rest = nearEnd ? [a, u0 - 0.5] : [u0 + w + 0.5, b]; if (rest[1] - rest[0] >= 3) spans.unshift(rest); }
  }
  if (D.accent && spans.length) {
    spans.slice(0, 3).forEach(([a, b]) => out.pieces.push({ part: 'accent', u0: a + 0.25, u1: b - 0.25, z: 0, h: out.top - 0.4, sf: (b - a - 0.5) * (out.top - 0.4), label: 'Fiber-cement panel' }));
  }
  out.pieces.forEach(p => { p.c = (p.u0 + p.u1) / 2; p.w = p.u1 - p.u0; p.off = t2; });
  return out;
}

// Box (plan polygon) from a front-relative rectangle: u along the front wall, v out from it.
function rel(F, u0, u1, v0, v1) { return [F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)]; }

// The site around the building: polygons { kind, pts, productId, h, z } and points { kind, x, y, size, productId }.
export function sitePlan(P, catalog) {
  const D = dressSettings(P); if (!D.site) return null;
  const F = frontOf(P, catalog); if (!F) return null;
  const L = F.level, com = /^commercial/.test(P.type), polys = [], pts = [];
  const userAreas = L.rooms.filter(r => r.outdoor && ph(r) !== 'demo').map(r => bbox(r.points));
  const userItems = L.items.filter(it => { const p = findProduct(catalog || [], it.productId); return p && ['landscape', 'hardscape', 'outdoor'].includes(p.category); });
  const clear = poly => { const b = bbox(poly); return !userAreas.some(a => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y); };
  const clearPt = (p, r) => !userAreas.some(a => p.x > a.x - r && p.x < a.x + a.w + r && p.y > a.y - r && p.y < a.y + a.h + r) && !userItems.some(it => Math.hypot(it.x - p.x, it.y - p.y) < r + 1);
  const poly = (kind, pp, productId, h = 0.05, z = 0, label = '') => { if (clear(pp)) polys.push({ kind, pts: pp, productId, h, z, label }); };
  const pt = (kind, p, size, productId, label = '') => { if (clearPt(p, size / 2)) pts.push({ kind, x: p.x, y: p.y, size, productId, label }); };
  // extent of the building along the front (u) and how deep it is (v, negative = into the building)
  const all = L.walls.filter(w => ph(w) !== 'demo').flatMap(w => [w.a, w.b]);
  const uv = q => ({ u: (q.x - F.wall.a.x) * F.d.x + (q.y - F.wall.a.y) * F.d.y, v: (q.x - F.wall.a.x) * F.n.x + (q.y - F.wall.a.y) * F.n.y });
  const us = all.map(q => uv(q).u), vs = all.map(q => uv(q).v);
  const uMin = Math.min(...us), uMax = Math.max(...us), vBack = Math.min(...vs), t = F.thick / 2;
  const e = F.entry, eu = e ? (e.u0 + e.u1) / 2 : (uMin + uMax) / 2;
  const lot = { u0: uMin - (com ? 24 : 18), u1: uMax + (com ? 24 : 18), v0: vBack - (com ? 16 : 30), v1: com ? 58 : 34 };
  polys.push({ kind: 'lawn', pts: rel(F, lot.u0, lot.u1, lot.v0, lot.v1), productId: D.lawnId, h: 0, z: 0, label: 'Lawn' });
  if (com) {
    poly('walk', rel(F, uMin - 12, uMax + 12, t, t + 9), D.walkId, 0.33, 0, 'Sidewalk 9′');
    poly('curb', rel(F, uMin - 12, uMax + 12, t + 9, t + 9.6), D.curbId, 0.55, 0, 'Curb');
    poly('asphalt', rel(F, uMin - 12, uMax + 12, t + 9.6, t + 9.6 + 42), 'hs-asphalt-driveway-3', 0.06, 0, 'Parking lot');
    // stalls: 9′ wide, 18′ deep, along the curb, skipping the entry walk
    for (let u = uMin - 10; u + 9 <= uMax + 10; u += 9) pts.push({ kind: 'stripe', x: F.at(u, t + 9.6 + 9).x, y: F.at(u, t + 9.6 + 9).y, u, v0: t + 9.8, v1: t + 9.6 + 18, size: 18 });
    if (e) {
      [-1, 1].forEach(sg => { const u = eu + sg * ((e.u1 - e.u0) / 2 + 5.5); poly('planter', rel(F, u - 2.5, u + 2.5, t + 1.2, t + 4.2), 'ext-planter-concrete', 2, 0, 'Planter'); pt('planterShrub', F.at(u, t + 2.7), 2.6, D.shrubId, 'Planter shrubs'); });
    }
    for (let u = uMin - 6; u <= uMax + 6; u += 26) if (Math.abs(u - eu) > 9) pt('tree', F.at(u, t + 7.2), 11, D.treeId, 'Street tree');
    [lot.u0 + 6, lot.u1 - 6].forEach(u => pt('tree', F.at(u, vBack - 8), 13, D.treeId, 'Tree'));
  } else {
    // driveway at a garage door on the front, or at the end of the front away from the entry
    const g = F.ops.find(sp => sp.o.type === 'garage');
    let du0, du1;
    if (g) { du0 = g.u0 - 1.5; du1 = g.u1 + 1.5; } else { const left = eu - uMin > uMax - eu; du0 = left ? uMin + 0.5 : uMax - 18.5; du1 = du0 + 18; if (!left) { du0 = Math.max(du0, eu + 6); du1 = du0 + 18; } else { du1 = Math.min(du1, eu - 6); du0 = du1 - 18; } }
    poly('drive', rel(F, du0, du1, t, lot.v1 - 6), D.drivewayId, 0.12, 0, 'Driveway');
    poly('street', rel(F, lot.u0 - 30, lot.u1 + 30, lot.v1 + 0.6, lot.v1 + 26), 'hs-asphalt-driveway-3', 0.04, 0, 'Street');
    poly('walk', rel(F, lot.u0 - 30, lot.u1 + 30, lot.v1 - 5, lot.v1 - 1), D.walkId, 0.12, 0, 'Sidewalk');
    poly('curb', rel(F, lot.u0 - 30, lot.u1 + 30, lot.v1, lot.v1 + 0.6), D.curbId, 0.4, 0, 'Curb');
    // front walk from the entry: out 8′, then over to the driveway
    if (e && e.o.type !== 'garage') {
      poly('walk', rel(F, eu - 2, eu + 2, t, t + 10), D.walkId, 0.12, 0, 'Front walk');
      const a = Math.min(eu - 2, du1), b = Math.max(eu + 2, du0);
      if (du0 > eu) poly('walk', rel(F, eu + 2, du0, t + 6, t + 10), D.walkId, 0.12, 0, 'Front walk'); else poly('walk', rel(F, du1, eu - 2, t + 6, t + 10), D.walkId, 0.12, 0, 'Front walk');
      void a; void b;
    }
    // foundation bed along the front, broken at the walk and the driveway
    const cuts = [[du0 - 0.5, du1 + 0.5]]; if (e) cuts.push([eu - 2.5, eu + 2.5]);
    cuts.sort((x, y) => x[0] - y[0]);
    const runs = []; let u = uMin;
    cuts.forEach(([a, b]) => { if (a - u > 3) runs.push([u, Math.min(a, uMax)]); u = Math.max(u, b); });
    if (uMax - u > 3) runs.push([u, uMax]);
    runs.forEach(([a, b]) => {
      if (b - a < 3) return;
      poly('bed', rel(F, a, b, t, t + 4.5), D.bedId, 0.18, 0, 'Foundation bed');
      const n = Math.max(1, Math.floor((b - a) / 3.6));
      for (let i = 0; i < n; i++) pt('shrub', F.at(a + (b - a) * (i + 0.5) / n, t + 2.2), 2.4, D.shrubId, 'Shrub');
    });
    const yard = [[uMin + (eu - uMin) * 0.4, 20], [uMax - (uMax - eu) * 0.3, 22]];
    yard.forEach(([u, v]) => { if (u < du0 - 6 || u > du1 + 6) pt('tree', F.at(u, v), 13, D.treeId, 'Tree'); });
    [[lot.u0 + 6, vBack - 10], [lot.u1 - 8, vBack - 14]].forEach(([u, v]) => pt('tree', F.at(u, v), 15, D.treeId, 'Tree'));
  }
  return { F, D, polys, pts, lot, com };
}

// Turns the site into real outside areas and plants on the first level (then it is priced and editable).
export function siteToDrawing(P, catalog, addRoom, addItem) {
  const S = sitePlan(P, catalog); if (!S) return 0;
  const L = S.F.level; let n = 0;
  S.polys.forEach(p => {
    if (p.kind === 'lawn' || p.kind === 'street' || p.kind === 'curb' || p.kind === 'stripe') return;
    if (p.kind === 'planter') return;
    const r = addRoom(L, p.pts, { name: p.label || p.kind, floorId: p.productId, wallFinishId: '' }); r.outdoor = true; r.baseboard = false; n++;
  });
  S.pts.forEach(q => {
    if (q.kind === 'stripe') return;
    const prod = findProduct(catalog || [], q.productId); if (!prod) return;
    const it = addItem(L, prod, q.x, q.y); if (q.kind === 'tree') { it.w = it.d = q.size; } n++;
  });
  P.settings.dress = { ...(P.settings.dress || {}), site: false };
  return n;
}
