// PlanBuilder project model: creating projects, levels, walls, rooms and the starter templates.
// A project is plain JSON so it can be saved, exported, imported and (later) synced to the CRM.

import { dist, projectOnSeg, footprintRect, pointInPoly } from './geom.js';
import { syncWaterLines, today as waterToday } from './water.js';

export const SCHEMA = 1;

// Work phases. Everything drawn gets the phase picked on the left: 'existing' (already there, not priced),
// 'new' (new work or remodel, priced) or 'demo' (to be torn out: priced as demolition, gone in the After view).
export const PHASES = [['existing', 'Existing'], ['new', 'New / remodel'], ['demo', 'Demolish']];
let drawPhase = 'new';
export function setDrawPhase(p) { drawPhase = PHASES.some(x => x[0] === p) ? p : 'new'; }
export function getDrawPhase() { return drawPhase; }
export const phaseOf = o => (o && o.phase) || 'new';

let _n = 0;
export function uid(prefix = 'x') {
  _n = (_n + 1) % 1e6;
  return prefix + '-' + Date.now().toString(36) + '-' + _n.toString(36) + Math.random().toString(36).slice(2, 6);
}

// Kinds of job. Each one says how the job is built and which tools it gets:
//  group 'residential' = wood frame + trusses, house standards; 'commercial' = steel structure, commercial standards;
//  claim = claim fields (claim #, carrier, adjuster, date of loss), damage marking and Xactimate tools up front.
export const PROJECT_TYPES = [
  ['newhome', 'New home'], ['addition', 'Residential addition'], ['kitchenbath', 'Kitchen / bath remodel'], ['remodel', 'Residential remodel'],
  ['water', 'Water damage (restoration)'], ['fire', 'Fire damage (restoration)'],
  ['commercial-new', 'Commercial new build'], ['commercial', 'Commercial remodel / build-out'],
];
// Values saved by older versions.
export const OLD_TYPES = { insurance: 'water', custom: 'newhome' };
export function projectType(t) { t = OLD_TYPES[t] || t; return PROJECT_TYPES.some(x => x[0] === t) ? t : 'newhome'; }
export const isCommercial = t => /^commercial/.test(projectType(t));
export const isRestoration = t => ['water', 'fire'].includes(projectType(t));
export const buildingKind = t => isCommercial(t) ? 'commercial' : 'residential';
export const typeName = t => (PROJECT_TYPES.find(x => x[0] === projectType(t)) || PROJECT_TYPES[0])[1];

export function defaultSettings() {
  return {
    extThick: 0.5,        // exterior wall thickness, ft (6")
    intThick: 0.375,      // interior wall thickness, ft (4-1/2")
    snap: 0.5,            // grid snap, ft (6")
    angleSnap: 15,        // degrees
    taxRate: 9.75,        // % on materials
    overheadPct: 10,      // overhead %
    profitPct: 10,        // profit %
    floorWaste: 10,       // % added to flooring
    wallWaste: 10,        // % added to wall finishes
    roofWaste: 10,        // % added to roof covering
    exteriorFinishId: 'sid-vinyl',
    drywallId: 'dw-half',
    ceilingFinishId: 'pnt-ceiling',
    baseboardId: 'trm-base',
    casingId: '',           // door casing (LF, both faces of inside doors), set by the build standards
    framingId: '',          // inside-wall framing priced per SF of wall (commercial metal studs), set by the build standards
    pricing: 'catalog',     // 'catalog' = your own prices, or the id of an imported price list
    xmActivity: 'rr',       // with a price list: 'rr' remove & replace, 'replace', 'remove'
    estimateLayout: 'category',   // 'category' (by trade) or 'room' (room by room, the way adjusters read it)
    roofAccessories: { tearoff: 'rf-tearoff', ridgecap: 'rf-ridge', drip: 'rf-drip', starter: 'rf-starter', ice: 'rf-ice', gutter: '' },
  };
}

export function newLevel(name, height = 9, elevation = 0) {
  return { id: uid('lvl'), name, height, elevation, walls: [], openings: [], rooms: [], items: [] };
}

export function newProject(name = 'Untitled plan', type = 'newhome') {
  const now = new Date().toISOString();
  return {
    schema: SCHEMA, id: uid('prj'), name, type: projectType(type),
    client: '', address: '', claimNo: '', carrier: '', adjuster: '', dateOfLoss: '', notes: '',
    created: now, updated: now,
    settings: defaultSettings(),
    levels: [newLevel('First floor', 9, 0)],
    roofs: [],              // roof sections, each tied to a level
    renditions: [],         // saved versions of the house: { id, name, created, thumb, snapshot }
    extraLines: [],         // hand-added estimate lines: { id, productId, qty, note } or { id, name, unit, qty, price, labor, category }
  };
}

// Level elevations follow from the levels below (floor framing 1 ft between levels).
export const FLOOR_DEPTH = 1;
export function restack(project) {
  let z = 0;
  project.levels.forEach((l, i) => { if (i === 0) z = l.elevation || 0; l.elevation = z; z += l.height + FLOOR_DEPTH; });
}
export function levelById(project, id) { return project.levels.find(l => l.id === id) || null; }

// ---- Walls ----
export function addWall(level, a, b, opts = {}) {
  const w = { id: uid('w'), a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, thickness: opts.thickness ?? 0.375, height: opts.height || 0, exterior: !!opts.exterior, finishIn: opts.finishIn || '', finishOut: opts.finishOut || '', phase: opts.phase || drawPhase };
  level.walls.push(w);
  return w;
}
// Is a wall already there (same segment either direction)?
export function findWall(level, a, b, tol = 0.05) {
  return level.walls.find(w => (dist(w.a, a) < tol && dist(w.b, b) < tol) || (dist(w.a, b) < tol && dist(w.b, a) < tol)) || null;
}
// Does an existing wall already cover the segment a-b (collinear and overlapping)?
export function wallCovers(level, a, b, tol = 0.05) {
  return level.walls.some(w => projectOnSeg(a, w.a, w.b).d < tol && projectOnSeg(b, w.a, w.b).d < tol);
}
export function removeWall(level, id) {
  level.walls = level.walls.filter(w => w.id !== id);
  level.openings = level.openings.filter(o => o.wallId !== id);
}

// Walls whose end touches point p (for moving joined corners together).
export function wallsAtPoint(level, p, tol = 0.05) {
  const out = [];
  level.walls.forEach(w => { if (dist(w.a, p) < tol) out.push([w, 'a']); if (dist(w.b, p) < tol) out.push([w, 'b']); });
  return out;
}

// Split a wall at fraction t; openings move to whichever half holds their center.
export function splitWall(level, w, t) {
  const L = dist(w.a, w.b);
  if (t <= 0.02 || t >= 0.98 || L < 0.5) return null;
  const m = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
  const w2 = { ...w, id: uid('w'), a: { ...m }, b: { ...w.b } };
  w.b = { ...m };
  level.walls.push(w2);
  level.openings.forEach(o => {
    if (o.wallId !== w.id) return;
    if (o.t > t) { o.wallId = w2.id; o.t = (o.t - t) / (1 - t); } else o.t = o.t / t;
  });
  return w2;
}

// ---- Openings ----
export function addOpening(level, wall, t, product) {
  const o = { id: uid('op'), wallId: wall.id, t, productId: product ? product.id : '', type: (product && product.openingType) || 'door', width: (product && product.w) || 3, height: (product && product.h) || 6.67, sill: (product && product.sill) || 0, flip: false, hinge: 'left', phase: drawPhase };
  level.openings.push(o);
  return o;
}

// Turn every door so it swings into a room, not into a hall: a room beats outside, outside beats a hall.
// (A door between a hall and the outside, like a warehouse door, swings out of the hall.) Returns how many changed.
export const HALL_RE = /hall|corridor|vestibule/i;
export function swingDoorsIntoRooms(level) {
  let changed = 0;
  level.openings.forEach(o => {
    if (o.type !== 'door') return;
    const w = level.walls.find(x => x.id === o.wallId); if (!w) return;
    const L = dist(w.a, w.b) || 1, d = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, n = { x: -d.y, y: d.x };
    const c = { x: w.a.x + d.x * L * o.t, y: w.a.y + d.y * L * o.t }, off = (w.thickness || 0.5) / 2 + 1;
    const score = sg => {
      const p = { x: c.x + n.x * off * sg, y: c.y + n.y * off * sg };
      const r = level.rooms.find(rm => pointInPoly(p, rm.points));
      return !r ? 1 : (HALL_RE.test(r.name) ? 0 : 2);
    };
    const right = score(1), left = score(-1);
    if (right === left) return;
    const flip = left > right;            // the plan swings a door to the wall's right side unless flipped
    if (!!o.flip !== flip) { o.flip = flip; changed++; }
  });
  return changed;
}

/* patch NOFLOOR (owner: "Never invent quantities: unknown = Needs info"): the first save puts our usual floor into a new room so the picture has one, and notes it
   (o.std.floor). Until a person picks a floor (also the same one), or the plans name it, it is a look only: no list counts it. o.std.ok = a person said so */
export const floorGuess = r => !!(r && !r.outdoor && r.std && !r.std.ok && !(r.plan && r.plan.floor && r.plan.floor === r.floorId) && (!r.floorId || r.std.floor === r.floorId));
export const pickedFloor = r => { if (r && r.std) r.std.ok = 1; else if (r) r.own = [...new Set([...(r.own || []), 'floorId'])]; return r; };

// ---- Rooms ----
export function addRoom(level, points, opts = {}) {
  const r = { id: uid('rm'), name: opts.name || 'Room', points: points.map(p => ({ x: p.x, y: p.y })), floorId: opts.floorId ?? 'flr-lvp-oak', wallFinishId: opts.wallFinishId ?? 'pnt-int-white', ceilingId: opts.ceilingId ?? '', height: opts.height || 0, baseboard: opts.baseboard ?? true, notes: '', phase: opts.phase || drawPhase };
  level.rooms.push(r);
  return r;
}
export function rectPts(x, y, w, h) { return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]; }

// Walls along a room's edges, skipping edges that already have a wall.
export function wallsForRoom(level, points, settings, exterior = false) {
  const made = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (dist(a, b) < 0.25 || wallCovers(level, a, b)) continue;
    made.push(addWall(level, a, b, { exterior, thickness: exterior ? settings.extThick : settings.intThick }));
  }
  return made;
}

// ---- Items (placed products) ----
export function addItem(level, product, x, y) {
  const it = { id: uid('it'), productId: product.id, x, y, rot: 0, w: product.w || 2, d: product.d || 2, h: product.h || 3, elev: product.elev || 0, label: '', phase: drawPhase };
  level.items.push(it);
  return it;
}

// ---- Roofs ----
export function addRoof(project, level, rect, opts = {}) {
  const r = { id: uid('rf'), levelId: level.id, x: rect.x, y: rect.y, w: rect.w, d: rect.h ?? rect.d, style: opts.style || 'gable', pitch: opts.pitch ?? 6, overhang: opts.overhang ?? 1, ridge: opts.ridge || 'auto', materialId: opts.materialId || 'rf-arch-shingle', layers: opts.layers || 1, parapet: opts.parapet || 0, phase: opts.phase || drawPhase };
  project.roofs.push(r);
  return r;
}
export function autoRoof(project, level, opts = {}) {
  const fp = footprintRect(level);
  if (!fp || fp.w < 1 || fp.h < 1) return null;
  return addRoof(project, level, fp, opts);
}

// ---- Mark outside walls ----
// Walls on the outside of the plan: those touching the bounding box of all walls.
export function markExterior(level, settings) {
  const fp = footprintRect({ walls: level.walls });
  if (!fp) return 0;
  let n = 0;
  const t = 0.05, near = (v, e) => Math.abs(v - e) < t;
  const xs = [fp.x, fp.x + fp.w], ys = [fp.y, fp.y + fp.h];
  level.walls.forEach(w => {
    const vert = near(w.a.x, w.b.x) && xs.some(x => near(w.a.x, x));
    const horiz = near(w.a.y, w.b.y) && ys.some(y => near(w.a.y, y));
    if (vert || horiz) { if (!w.exterior) n++; w.exterior = true; w.thickness = settings.extThick; }
  });
  return n;
}

// ---- Migrate / repair loaded files ----
export function normalize(p) {
  const d = newProject(p.name || 'Untitled plan', p.type || 'newhome');
  const out = { ...d, ...p, type: projectType(p.type) };
  out.settings = { ...defaultSettings(), ...(p.settings || {}) };
  out.settings.roofAccessories = { ...defaultSettings().roofAccessories, ...((p.settings || {}).roofAccessories || {}) };
  out.levels = (p.levels && p.levels.length ? p.levels : d.levels).map(l => ({ walls: [], openings: [], rooms: [], items: [], height: 9, elevation: 0, ...l }));
  out.roofs = p.roofs || [];
  out.extraLines = p.extraLines || [];
  out.renditions = p.renditions || [];
  out.refModels = p.refModels || [];
  // what was already on the plan keeps its materials: build standards only fill in pieces drawn from now on
  out.levels.forEach(l => ['rooms', 'openings', 'items'].forEach(k => l[k].forEach(o => { if (!o.std) o.std = {}; })));
  restack(out);
  return out;
}

// ======================= Starter templates =======================
// Small helper so templates read like a drawing: walls by corner, doors by distance along the wall.
function builder(project, level) {
  const s = project.settings;
  const api = {
    level,
    wall(ax, ay, bx, by, ext = false) { return addWall(level, { x: ax, y: ay }, { x: bx, y: by }, { exterior: ext, thickness: ext ? s.extThick : s.intThick }); },
    box(x, y, w, h) { // exterior rectangle, clockwise from top-left
      return [api.wall(x, y, x + w, y, true), api.wall(x + w, y, x + w, y + h, true), api.wall(x + w, y + h, x, y + h, true), api.wall(x, y + h, x, y, true)];
    },
    open(wall, at, productId, catalog) {
      const p = catalog.find(c => c.id === productId);
      const L = dist(wall.a, wall.b);
      return addOpening(level, wall, Math.max(0.01, Math.min(0.99, at / L)), p);
    },
    room(name, x, y, w, h, floorId, wallFinishId) { return addRoom(level, rectPts(x, y, w, h), { name, floorId, wallFinishId }); },
    item(productId, x, y, rot, catalog, over = {}) { const p = catalog.find(c => c.id === productId); const it = addItem(level, p, x, y); it.rot = rot || 0; Object.assign(it, over); return it; },
  };
  return api;
}

export const TEMPLATES = [
  { id: 'blank', name: 'Blank plan', desc: 'Empty first floor. Draw your own walls and rooms.' },
  { id: 'ranch', name: 'Ranch 3 bed / 2 bath – 1,800 SF', desc: '60×30 single story, hip roof 6/12, open kitchen and living.' },
  { id: 'twostory', name: 'Two-story 4 bed – 2,560 SF', desc: '40×32 two floors, gable roof 8/12, attached garage.' },
  { id: 'commercial', name: 'Commercial suite build-out – 2,400 SF', desc: '60×40 tenant space: storefront, offices, conference, restrooms, flat roof.' },
  { id: 'office4056', name: 'Office in front of warehouse – 40×56', desc: 'Drawn from the owner sketch: conference + lobby across the front, center hall and right hall, 5 offices, kitchen and restrooms along the right wall.' },
  { id: 'kitchen', name: 'Kitchen remodel – 14×16', desc: 'An existing 40×28 house (not priced) with the kitchen redone: new floor, paint, white shaker cabinets, quartz, sink and appliances.' },
  { id: 'waterdmg', name: 'Water damage – ranch, wet kitchen + hall bath', desc: 'The 60×30 ranch as it stands (existing), with the kitchen and the hall bath marked damaged and set up to be repaired.' },
  { id: 'waterdry', name: 'Drying job sample – ranch kitchen leak', desc: 'The same ranch, 4 days into drying a dishwasher leak: source pin, wet floor areas, 2 ft flood cuts, 7 moisture points with daily readings, air movers, a dehumidifier, atmospheric readings and repairs per room.' },
];
const TEMPLATE_TYPE = { commercial: 'commercial', office4056: 'commercial', kitchen: 'kitchenbath', waterdmg: 'water', waterdry: 'water' };

export function fromTemplate(id, catalog) {
  const keep = drawPhase; drawPhase = 'new';
  try { return buildTemplate(id, catalog); } finally { drawPhase = keep; }
}
function buildTemplate(id, catalog) {
  const t = TEMPLATES.find(x => x.id === id) || TEMPLATES[0];
  const p = newProject(t.id === 'blank' ? 'New plan' : t.name.split(' – ')[0], TEMPLATE_TYPE[t.id] || 'newhome');
  const L1 = p.levels[0];
  if (t.id === 'ranch' || t.id === 'waterdmg' || t.id === 'waterdry') {
    const b = builder(p, L1);
    const [n, e, s, w] = b.box(0, 0, 60, 30);
    const i1 = b.wall(32, 0, 32, 30);
    const hallN = b.wall(32, 13, 60, 13), hallS = b.wall(32, 17, 60, 17);
    const wb2 = b.wall(44, 0, 44, 13), wb3 = b.wall(50, 0, 50, 13);
    const wm = b.wall(48, 17, 48, 30), wwic = b.wall(48, 24, 60, 24);
    b.open(s, 24, 'dr-ext-steel', catalog);                 // front door (south wall runs 60 -> 0)
    b.open(n, 24, 'dr-patio', catalog);                     // patio door
    b.open(n, 8, 'wn-sh-3050', catalog); b.open(n, 38, 'wn-sh-3050', catalog); b.open(n, 47, 'wn-sh-2440', catalog); b.open(n, 55, 'wn-sh-3050', catalog);
    b.open(s, 40, 'wn-pic-6050', catalog); b.open(s, 8, 'wn-sh-3050', catalog); b.open(s, 20, 'wn-sh-3050', catalog);
    b.open(e, 6, 'wn-sh-3050', catalog); b.open(e, 22, 'wn-sh-2440', catalog); b.open(w, 15, 'wn-sh-3050', catalog);
    b.open(i1, 15, 'op-cased', catalog);
    b.open(hallN, 6, 'dr-int-6p', catalog); b.open(hallN, 15, 'dr-int-2-4', catalog); b.open(hallN, 24, 'dr-int-6p', catalog);
    b.open(hallS, 8, 'dr-int-6p', catalog); b.open(wm, 3.5, 'dr-int-2-4', catalog); b.open(wwic, 4, 'dr-int-2-4', catalog);
    void wb2; void wb3;
    b.room('Living', 0, 0, 18, 30, 'flr-lvp-oak', 'pnt-int-greige');
    b.room('Kitchen', 18, 0, 14, 16, 'flr-tile-porc', 'pnt-int-greige');
    b.room('Dining', 18, 16, 14, 14, 'flr-lvp-oak', 'pnt-int-greige');
    b.room('Bedroom 2', 32, 0, 12, 13, 'flr-carpet', 'pnt-int-white');
    b.room('Bath 2', 44, 0, 6, 13, 'flr-tile-porc', 'pnt-int-white');
    b.room('Bedroom 3', 50, 0, 10, 13, 'flr-carpet', 'pnt-int-white');
    b.room('Hall', 32, 13, 28, 4, 'flr-lvp-oak', 'pnt-int-white');
    b.room('Primary bedroom', 32, 17, 16, 13, 'flr-carpet', 'pnt-int-blue');
    b.room('Primary bath', 48, 17, 12, 7, 'flr-tile-porc', 'pnt-int-white');
    b.room('Walk-in closet', 48, 24, 12, 6, 'flr-carpet', 'pnt-int-white');
    // items are placed by their center point
    b.item('cab-base', 25, 1.0, 0, catalog, { w: 8 });
    b.item('cab-wall', 25, 0.5, 0, catalog, { w: 8 });
    b.item('ap-range', 19.75, 1.1, 0, catalog);
    b.item('ap-fridge', 30.5, 1.25, 0, catalog);
    b.item('cab-island', 25, 8, 0, catalog);
    b.item('fn-table', 25, 23, 0, catalog);
    b.item('fn-sofa', 9, 22, 180, catalog);
    b.item('pl-toilet', 46, 1.5, 0, catalog); b.item('pl-tub', 48.5, 10.25, 90, catalog); b.item('cab-vanity', 45, 6, 90, catalog);
    b.item('pl-shower', 58, 18.5, 0, catalog); b.item('cab-vanity', 52, 17.9, 0, catalog, { w: 5 }); b.item('pl-toilet', 49.3, 22.5, 90, catalog);
    b.item('fn-bed-q', 40, 26, 0, catalog); b.item('fn-bed-q', 38, 3.5, 0, catalog); b.item('fn-bed-q', 55, 3.5, 0, catalog);
    addRoof(p, L1, { x: 0, y: 0, w: 60, h: 30 }, { style: 'hip', pitch: 6, overhang: 1.5 });
  } else if (t.id === 'twostory') {
    const b = builder(p, L1);
    const [n, e, s, w] = b.box(0, 0, 40, 32);
    const gar = b.box(-24, 8, 24, 24);
    // the garage's east wall is the house's west wall: drop the duplicate
    removeWall(L1, gar[1].id);
    const k = b.wall(0, 16, 22, 16); const st = b.wall(22, 0, 22, 32);
    b.open(s, 28, 'dr-ext-steel', catalog); b.open(gar[2], 12, 'dr-garage-16', catalog); b.open(w, 12, 'dr-ext-steel', catalog);
    b.open(n, 8, 'wn-sh-3050', catalog); b.open(n, 30, 'wn-pic-6050', catalog); b.open(s, 8, 'wn-pic-6050', catalog); b.open(s, 18, 'wn-sh-3050', catalog);
    b.open(e, 8, 'wn-sh-3050', catalog); b.open(e, 24, 'wn-sh-3050', catalog);
    b.open(k, 11, 'op-cased', catalog); b.open(st, 8, 'op-cased', catalog); b.open(st, 24, 'op-cased', catalog);
    b.room('Kitchen / dining', 0, 0, 22, 16, 'flr-hardwood', 'pnt-int-greige');
    b.room('Family room', 0, 16, 22, 16, 'flr-hardwood', 'pnt-int-greige');
    b.room('Foyer / stairs', 22, 0, 18, 32, 'flr-tile-porc', 'pnt-int-white');
    b.room('Garage', -24, 8, 24, 24, 'flr-sealed-conc', '');
    b.item('cab-base', 9, 1.0, 0, catalog, { w: 14 }); b.item('cab-wall', 9, 0.5, 0, catalog, { w: 14 }); b.item('cab-island', 9, 8, 0, catalog);
    b.item('ap-fridge', 17.6, 1.25, 0, catalog); b.item('fn-sofa', 11, 26, 180, catalog);
    b.item('cab-tall', 31, 7, 0, catalog, { w: 3.5, d: 10, h: 9, label: 'Stairs' });
    const L2 = newLevel('Second floor', 8, 0); p.levels.push(L2);
    const b2 = builder(p, L2);
    const [n2, e2, s2, w2] = b2.box(0, 0, 40, 32);
    const h1 = b2.wall(0, 14, 40, 14), h2 = b2.wall(0, 18, 40, 18), m1 = b2.wall(16, 0, 16, 14), m2 = b2.wall(26, 18, 26, 32), m3 = b2.wall(12, 18, 12, 32), m4 = b2.wall(28, 0, 28, 14);
    [[n2, 8], [n2, 22], [n2, 34], [s2, 6], [s2, 19], [s2, 33], [e2, 7], [w2, 7]].forEach(([wl, at]) => b2.open(wl, at, 'wn-sh-3050', catalog));
    b2.open(h1, 8, 'dr-int-6p', catalog); b2.open(h1, 22, 'dr-int-2-4', catalog); b2.open(h1, 34, 'dr-int-6p', catalog);
    b2.open(h2, 6, 'dr-int-6p', catalog); b2.open(h2, 19, 'dr-int-6p', catalog); b2.open(h2, 33, 'dr-int-6p', catalog);
    void m1; void m2; void m3; void m4;
    b2.room('Primary bedroom', 0, 0, 16, 14, 'flr-carpet', 'pnt-int-blue'); b2.room('Bath', 16, 0, 12, 14, 'flr-tile-porc', 'pnt-int-white'); b2.room('Bedroom 2', 28, 0, 12, 14, 'flr-carpet', 'pnt-int-white');
    b2.room('Hall', 0, 14, 40, 4, 'flr-carpet', 'pnt-int-white');
    b2.room('Bedroom 3', 0, 18, 12, 14, 'flr-carpet', 'pnt-int-white'); b2.room('Bedroom 4', 12, 18, 14, 14, 'flr-carpet', 'pnt-int-white'); b2.room('Bonus room', 26, 18, 14, 14, 'flr-carpet', 'pnt-int-white');
    restack(p);
    addRoof(p, L2, { x: 0, y: 0, w: 40, h: 32 }, { style: 'gable', pitch: 8, overhang: 1.5, ridge: 'x' });
    addRoof(p, L1, { x: -24, y: 8, w: 24, h: 24 }, { style: 'gable', pitch: 6, overhang: 1, ridge: 'y' });
  } else if (t.id === 'commercial') {
    p.settings.exteriorFinishId = 'sid-metal-panel'; p.settings.drywallId = 'dw-5-8x'; p.settings.ceilingFinishId = '';
    L1.height = 12; L1.name = 'Suite';
    const b = builder(p, L1);
    const [n, e, s, w] = b.box(0, 0, 60, 40);
    const c1 = b.wall(0, 16, 22, 16), c2 = b.wall(22, 0, 22, 40), o1 = b.wall(22, 12, 60, 12), o2 = b.wall(36, 0, 36, 12), o3 = b.wall(48, 0, 48, 12);
    const r1 = b.wall(44, 28, 60, 28), r2 = b.wall(44, 28, 44, 40), r3 = b.wall(52, 28, 52, 40);
    b.open(s, 30, 'dr-sf-storefront', catalog); b.open(s, 38, 'wn-storefront', catalog); b.open(s, 22, 'wn-storefront', catalog); b.open(s, 49, 'wn-storefront', catalog);
    b.open(n, 4, 'dr-ext-steel', catalog);
    b.open(c1, 12, 'dr-int-6p', catalog); b.open(c2, 30, 'dr-int-6p', catalog);
    b.open(o1, 7, 'dr-int-6p', catalog); b.open(o1, 20, 'dr-int-6p', catalog); b.open(o1, 32, 'dr-int-6p', catalog);
    b.open(r2, 6, 'dr-int-6p', catalog); b.open(r3, 6, 'dr-int-6p', catalog);
    void e; void w; void o2; void o3; void r1;
    b.room('Conference', 0, 0, 22, 16, 'flr-carpet', 'pnt-int-greige');
    b.room('Break room', 0, 16, 22, 24, 'flr-vct', 'pnt-int-white');
    b.room('Office 1', 22, 0, 14, 12, 'flr-carpet', 'pnt-int-white'); b.room('Office 2', 36, 0, 12, 12, 'flr-carpet', 'pnt-int-white'); b.room('Office 3', 48, 0, 12, 12, 'flr-carpet', 'pnt-int-white');
    b.room('Open office / reception', 22, 12, 22, 28, 'flr-lvp-gray', 'pnt-int-greige'); b.room('Corridor', 44, 12, 16, 16, 'flr-lvp-gray', 'pnt-int-greige');
    b.room('Restroom (M)', 44, 28, 8, 12, 'flr-tile-porc', 'pnt-int-white'); b.room('Restroom (W)', 52, 28, 8, 12, 'flr-tile-porc', 'pnt-int-white');
    L1.rooms.forEach(r => { if (!/Restroom/.test(r.name)) r.ceilingId = 'cm-act'; });
    b.item('cm-reception', 33, 33, 180, catalog); b.item('fn-table', 11, 8, 0, catalog, { w: 12, d: 4 });
    b.item('cab-base', 8, 39, 180, catalog, { w: 12 }); b.item('ap-fridge', 16, 38.6, 180, catalog);
    b.item('cm-ada-wc', 46, 38.6, 180, catalog); b.item('cm-ada-wc', 58, 38.6, 180, catalog); b.item('cab-vanity', 50.5, 28.9, 0, catalog); b.item('cab-vanity', 54.5, 28.9, 0, catalog);
    [27, 41, 54].forEach(x => b.item('fn-desk', x, 4, 0, catalog));
    addRoof(p, L1, { x: 0, y: 0, w: 60, h: 40 }, { style: 'flat', pitch: 0, overhang: 0, materialId: 'rf-tpo', parapet: 3 });
  } else if (t.id === 'office4056') {
    // The owner's hand sketch, 40' wide × 56' deep. Front (y = 0) is the street side, back (y = 56) the warehouse.
    // Given on the sketch: conference 20', lobby 19' (1' wall between), 14' deep; 4' center hall; Office 1 20' deep;
    // 4' cross hall; Office 3 22'; Offices 4 and 5 18'; 42' behind the lobby. Widths not written on the sketch were
    // taken from its proportions: office columns 12', right hall 5', kitchen / restroom strip 7'.
    p.settings.exteriorFinishId = 'sid-metal-panel'; p.settings.drywallId = 'dw-5-8x'; p.settings.ceilingFinishId = '';
    L1.height = 10; L1.name = 'Office';
    const b = builder(p, L1);
    const [n, e, s, w] = b.box(0, 0, 40, 56);
    const mid = b.wall(20.5, 0, 20.5, 14); mid.thickness = 1;           // 1' wall between conference and lobby
    const back = b.wall(0, 14, 28, 14); b.wall(33, 14, 40, 14);          // back of conference / lobby; open 5' from the lobby into the right hall
    const c2 = b.wall(12, 14, 12, 56);                                   // offices 2 / 3 | center hall, office 4
    b.wall(0, 34, 12, 34);                                               // office 2 | office 3
    const o1w = b.wall(16, 14, 16, 34);                                  // center hall | office 1
    b.wall(16, 34, 28, 34); b.wall(28, 14, 28, 34);                      // office 1
    const t45 = b.wall(12, 38, 28, 38); b.wall(20, 38, 20, 56); b.wall(28, 38, 28, 56);   // offices 4 / 5
    const wet = b.wall(33, 14, 33, 56);                                  // right hall | kitchen + restrooms
    b.wall(33, 29, 40, 29); b.wall(33, 41, 40, 41);
    b.open(n, 24, 'dr-sf-storefront', catalog);                         // front entry into the lobby
    b.open(back, 14, 'dr-int-6p', catalog);                              // conference -> center hall
    b.open(o1w, 17.5, 'dr-int-6p', catalog);                             // office 1 (bottom left, off the center hall)
    b.open(c2, 17.5, 'dr-int-6p', catalog);                              // office 2
    b.open(c2, 22, 'dr-int-6p', catalog);                                // office 3
    b.open(t45, 6.5, 'dr-int-6p', catalog); b.open(t45, 9.5, 'dr-int-6p', catalog);   // offices 4 and 5
    b.open(wet, 12, 'dr-int-6p', catalog); b.open(wet, 16.5, 'dr-int-6p', catalog); b.open(wet, 40, 'dr-int-6p', catalog);   // kitchen, men's, women's
    b.open(s, 9.5, 'dr-ext-steel', catalog);                             // warehouse door at the end of the right hall
    void e; void w;
    b.room('Conference room', 0, 0, 20, 14, 'flr-carpet', 'pnt-int-greige');
    b.room('Lobby', 21, 0, 19, 14, 'flr-lvp-gray', 'pnt-int-greige');
    addRoom(L1, [{ x: 12, y: 14 }, { x: 16, y: 14 }, { x: 16, y: 34 }, { x: 28, y: 34 }, { x: 28, y: 14 }, { x: 33, y: 14 }, { x: 33, y: 56 }, { x: 28, y: 56 }, { x: 28, y: 38 }, { x: 12, y: 38 }], { name: 'Halls', floorId: 'flr-lvp-gray', wallFinishId: 'pnt-int-greige' });
    b.room('Office 1', 16, 14, 12, 20, 'flr-carpet', 'pnt-int-white');
    b.room('Office 2', 0, 14, 12, 20, 'flr-carpet', 'pnt-int-white');
    b.room('Office 3', 0, 34, 12, 22, 'flr-carpet', 'pnt-int-white');
    b.room('Office 4', 12, 38, 8, 18, 'flr-carpet', 'pnt-int-white');
    b.room('Office 5', 20, 38, 8, 18, 'flr-carpet', 'pnt-int-white');
    b.room('Kitchen / breakroom', 33, 14, 7, 15, 'flr-vct', 'pnt-int-white');
    b.room("Men's RR", 33, 29, 7, 12, 'flr-tile-porc', 'pnt-int-white');
    b.room("Women's RR", 33, 41, 7, 15, 'flr-tile-porc', 'pnt-int-white');
    L1.rooms.forEach(r => { if (!/RR/.test(r.name)) r.ceilingId = 'cm-act'; });
    b.item('fn-table', 10, 7, 0, catalog, { w: 12, d: 4 });
    b.item('cm-reception', 30.5, 8, 180, catalog);
    [[22, 22], [6, 22], [6, 45], [16, 49], [24, 49]].forEach(([x, y]) => b.item('fn-desk', x, y, 0, catalog, x === 16 || x === 24 ? { w: 4.5, d: 2.5 } : {}));
    b.item('cab-base', 39, 21, 90, catalog, { w: 10 }); b.item('cab-wall', 39.5, 21, 90, catalog, { w: 10 });
    b.item('ap-fridge', 38.75, 27.5, 90, catalog); b.item('fn-table', 35.5, 18, 0, catalog, { w: 3, d: 3 });
    b.item('cm-ada-wc', 38.75, 35, 90, catalog); b.item('cab-vanity', 39.1, 39, 90, catalog);
    b.item('cm-ada-wc', 38.75, 46, 90, catalog); b.item('cab-vanity', 39.1, 51, 90, catalog);
    swingDoorsIntoRooms(L1);
  } else if (t.id === 'kitchen') {
    // the house as it is (existing, not priced) with the kitchen remodeled (new floor, paint, cabinets, fixtures)
    const b = builder(p, L1);
    const [n, e, s, w] = b.box(0, 0, 40, 28);
    const k1 = b.wall(14, 0, 14, 16), k2 = b.wall(0, 16, 14, 16), h1 = b.wall(26, 0, 26, 28), h2 = b.wall(26, 14, 40, 14);
    b.open(s, 20, 'dr-ext-steel', catalog); b.open(n, 7, 'wn-sh-3050', catalog); b.open(n, 20, 'wn-sh-3050', catalog); b.open(n, 33, 'wn-sh-3050', catalog);
    b.open(s, 8, 'wn-pic-6050', catalog); b.open(e, 7, 'wn-sh-3050', catalog); b.open(e, 21, 'wn-sh-3050', catalog);
    b.open(k1, 10, 'op-cased', catalog); b.open(k2, 10, 'op-cased', catalog); b.open(h1, 8, 'dr-int-6p', catalog); b.open(h1, 21, 'dr-int-6p', catalog);
    void w; void h2;
    b.room('Kitchen', 0, 0, 14, 16, 'flr-lvp-oak', 'pnt-sheen-eggshell');
    b.room('Dining', 0, 16, 14, 12, 'flr-hardwood', 'pnt-int-greige');
    b.room('Living', 14, 0, 12, 28, 'flr-hardwood', 'pnt-int-greige');
    b.room('Bedroom 1', 26, 0, 14, 14, 'flr-carpet', 'pnt-int-white');
    b.room('Bedroom 2', 26, 14, 14, 14, 'flr-carpet', 'pnt-int-white');
    ['walls', 'openings', 'rooms'].forEach(k => L1[k].forEach(o => { o.phase = 'existing'; }));
    L1.rooms.find(r => r.name === 'Kitchen').phase = 'new';
    const cab = id => catalog.some(c => c.id === id) ? id : 'cab-base';
    b.item(cab('cab-shaker-white-base'), 7, 1.0, 0, catalog, { w: 10 });
    b.item(cab('cab-shaker-white-wall'), 7, 0.5, 0, catalog, { w: 10 });
    b.item('ctr-quartz', 7, 1.0, 0, catalog, { w: 10 });
    b.item('pl-ksink', 7, 1.0, 0, catalog); b.item('ap-range', 3, 1.1, 0, catalog); b.item('ap-dw', 9.5, 1.1, 0, catalog); b.item('ap-fridge', 12.75, 1.25, 0, catalog);
    b.item('cab-island', 7, 8.5, 0, catalog);
    addRoof(p, L1, { x: 0, y: 0, w: 40, h: 28 }, { style: 'gable', pitch: 6, overhang: 1, phase: 'existing' });
  }
  if (t.id === 'waterdmg' || t.id === 'waterdry') {
    // everything is there today; the wet kitchen and hall bath are repaired (floor, paint, base, fixtures)
    ['walls', 'openings', 'rooms', 'items'].forEach(k => L1[k].forEach(o => { o.phase = 'existing'; }));
    p.roofs.forEach(r => { r.phase = 'existing'; });
    const wet = { Kitchen: 'Water from the dishwasher supply line: floor cupped, base and drywall wet to 2 ft, lower cabinets swollen.', 'Bath 2': 'Toilet supply line leak: floor and subfloor wet, vanity and drywall wet to 2 ft.' };
    L1.rooms.forEach(r => { if (wet[r.name]) { r.phase = 'new'; r.damaged = true; r.damage = wet[r.name]; } });
    L1.rooms.find(r => r.name === 'Bath 2').name = 'Hall bath';
    L1.items.forEach(it => { if (['cab-base', 'cab-vanity', 'pl-toilet'].includes(it.productId) && (it.x < 32 || it.y < 13) && (it.x < 50)) it.phase = 'new'; });
    p.dateOfLoss = '';
    if (t.id === 'waterdry') dryingSample(p, L1);
  }
  restack(p);
  return p;
}

// The drying sample: a dishwasher supply-line leak 4 days ago (dates follow today), the marking, the daily log, repairs.
function dryingSample(p, L) {
  const pad = n => String(n).padStart(2, '0');
  // days counted back from the drying module's today (the real day, or the one a test / the customer view's "as of" sets)
  const day = k => { const d = new Date(waterToday() + 'T12:00:00'); d.setDate(d.getDate() - 4 + k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const room = n => L.rooms.find(r => r.name === n);
  const K = room('Kitchen'), B = room('Hall bath'), H = room('Hall');
  K.damage = 'Dishwasher supply line let go overnight: tile floor and subfloor wet, base cabinets and drywall wet to 2 ft.';
  B.damage = 'Water ran under the wall from the kitchen side: floor and subfloor wet, drywall wet to 2 ft.';
  H.damaged = true; H.damage = 'Wet LVP at the bath door.'; H.phase = 'new';
  p.dateOfLoss = day(0);
  const rect = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  K.wd = { floor: [rect(18, 0, 14, 9)], ceil: [], cuts: { 0: 2, 1: 2, 3: 2 } };
  B.wd = { floor: [B.points.map(q => ({ ...q }))], ceil: [], cuts: { 0: 2, 1: 2, 2: 2, 3: 2 } };
  H.wd = { floor: [rect(40, 13, 12, 4)], ceil: [], cuts: {} };
  const pt = (id, r, x, y, name, surface, material, goal, vals) => ({ id, levelId: L.id, roomId: r.id, x, y, name, surface, h: surface === 'wall' ? 1 : 0, material, goal, meter: 'Pin meter', readings: vals.map((v, k) => v == null ? null : { t: `${day(k)}T${pad(9 + (k % 2))}:${pad(15 * (k % 3))}`, v, by: k % 2 ? 'Marcus' : 'Dana' }).filter(Boolean) });
  p.water = {
    sources: [{ id: 'wsrc-sample', levelId: L.id, roomId: K.id, x: 25.5, y: 1.6, text: 'Dishwasher supply line', cat: 1, cls: 2, date: day(0) }],
    points: [
      pt('wpt-s1', K, 22, 4.5, 'P1', 'floor', 'wood', 15, [38, 30, 22, 17, 14]),
      pt('wpt-s2', K, 25, 0.6, 'P2', 'wall', 'drywall', 12, [45, 34, 24, 16, 11]),
      pt('wpt-s3', K, 31.45, 8, 'P3', 'wall', 'drywall', 12, [40, 33, 27, 21, 17]),
      pt('wpt-s4', K, 28.5, 6, 'P4', 'floor', 'wood', 15, [36, 31, 25, 19, 15]),
      pt('wpt-s5', B, 47, 7, 'P5', 'floor', 'wood', 15, [42, 39, 33, 27, 22]),
      pt('wpt-s6', B, 44.55, 3, 'P6', 'wall', 'drywall', 12, [48, 40, 31, 20, 13]),
      pt('wpt-s7', H, 46, 15, 'P7', 'floor', 'hardwood', 12, [28, 20, 15, 12, 11]),
    ],
    equip: [
      { id: 'weq-s1', levelId: L.id, roomId: K.id, x: 21, y: 7.5, rot: 0, kind: 'am', label: 'AM-04', set: day(0) + 'T10:00', removed: '' },
      { id: 'weq-s2', levelId: L.id, roomId: K.id, x: 26, y: 3.4, rot: 270, kind: 'am', label: 'AM-07', set: day(0) + 'T10:00', removed: '' },
      { id: 'weq-s3', levelId: L.id, roomId: K.id, x: 29.6, y: 11, rot: 0, kind: 'am', label: 'AM-11', set: day(0) + 'T10:00', removed: '' },
      { id: 'weq-s4', levelId: L.id, roomId: K.id, x: 21.5, y: 12.5, rot: 0, kind: 'lgr', label: 'DH-2', set: day(0) + 'T10:30', removed: '' },
      { id: 'weq-s5', levelId: L.id, roomId: B.id, x: 47, y: 10.5, rot: 180, kind: 'am', label: 'AM-02', set: day(0) + 'T11:00', removed: '' },
      { id: 'weq-s6', levelId: L.id, roomId: B.id, x: 47, y: 3.5, rot: 0, kind: 'inject', label: 'INJ-1', set: day(1) + 'T09:30', removed: '' },
      { id: 'weq-s7', levelId: L.id, roomId: H.id, x: 54, y: 15, rot: 180, kind: 'am', label: 'AM-09', set: day(0) + 'T11:00', removed: day(3) + 'T09:00' },
    ],
    atmos: [0, 1, 2, 3, 4].flatMap(k => [
      { id: 'wat-o' + k, t: `${day(k)}T09:00`, where: 'outside', temp: [74, 77, 72, 70, 75][k], rh: [62, 58, 66, 60, 55][k] },
      { id: 'wat-u' + k, t: `${day(k)}T09:05`, where: 'unaffected', temp: 72, rh: [48, 46, 45, 44, 44][k] },
      { id: 'wat-a' + k, t: `${day(k)}T09:10`, where: 'affected', temp: [78, 82, 84, 83, 82][k], rh: [68, 52, 41, 36, 33][k] },
    ]),
    codes: {}, lines: true,
  };
  p.water.atmos.forEach(a => { const T = (a.temp - 32) * 5 / 9, pws = 0.61094 * Math.exp(17.625 * T / (T + 243.04)), pw = a.rh / 100 * pws; a.gpp = Math.round(0.621945 * pw / (101.325 - pw) * 7000 * 10) / 10; });
  const line = (r, name, qty, unit, status) => ({ id: `xl-s-${r.name.replace(/\W+/g, '')}-${p.extraLines.length}`, code: '', name, unit, qty, price: '', labor: '', category: 'other', roomId: r.id, note: 'Entered estimate', status });
  p.extraLines.push(
    line(K, 'R&R Baseboard - 3 1/4"', 38, 'LF', ''), line(K, 'Detach & reset base cabinets', 12, 'LF', ''), line(K, 'R&R Porcelain tile floor', 126, 'SF', ''),
    line(B, 'Detach & reset toilet', 1, 'EA', ''), line(B, 'R&R Vinyl / tile floor', 78, 'SF', ''),
    line(H, 'Clean and dry LVP – affected area', 48, 'SF', 'done'));
  syncWaterLines(p, null, day(4));
}
