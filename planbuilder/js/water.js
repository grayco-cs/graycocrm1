// PlanBuilder water / fire damage: what we mark on the plan and the drying log. Plain data + math, no screen.
//
// Per room (room.wd):   { floor: [[{x,y}…]…]  affected floor areas drawn inside the room,
//                         ceil:  [[{x,y}…]…]  affected ceiling areas,
//                         cuts:  { <edge index>: <flood-cut height ft> }  edge i = room.points[i] → points[i+1] }
// Per job (project.water):
//   sources:  [{ id, levelId, x, y, text, cat 1|2|3, cls 1–4, date }]           source of loss pins
//   points:   [{ id, levelId, x, y, roomId, name, surface 'floor'|'wall', h, material, goal, meter,
//                readings: [{ t 'YYYY-MM-DDTHH:MM', v, by }] }]               moisture reading points
//   equip:    [{ id, levelId, x, y, rot, roomId, kind, label, set, removed }]   drying equipment
//   atmos:    [{ id, t, where 'affected'|'unaffected'|'outside'|'dehu', roomId, temp °F, rh % }]
//   codes:    { <line kind>: '<Xactimate code>' }  codes the owner gives the lines made here
//   lines:    true / false  keep the estimate lines in step with the marking
// Every estimate line made here (project.extraLines with .wd = key) has NO labor and no made-up price: a price is
// filled only from GrayCo price memory (a code the owner priced before); anything else is "price needed".

import { polyArea, pointInPoly, centroid, signedArea, projectOnSeg, dist } from './geom.js';

export const EQUIP = [
  { id: 'am', name: 'Air mover', short: 'AM', color: '#2f7fd8' },
  { id: 'lgr', name: 'Dehumidifier – LGR', short: 'LGR', color: '#7b4fd6' },
  { id: 'conv', name: 'Dehumidifier – conventional', short: 'DH', color: '#a07be8' },
  { id: 'scrub', name: 'Air scrubber (HEPA)', short: 'AS', color: '#1f9e8f' },
  { id: 'inject', name: 'Injectidry (wall cavity)', short: 'INJ', color: '#d9822b' },
];
export const equipKind = id => EQUIP.find(e => e.id === id) || EQUIP[0];

// Starting dry goals, on the meter's own scale. The owner changes them (or uses a reading from an unaffected spot).
export const MATERIALS = [
  ['drywall', 'Drywall', 12], ['wood', 'Wood framing / subfloor', 15], ['hardwood', 'Hardwood floor', 12], ['plaster', 'Plaster', 12],
  ['concrete', 'Concrete', 4], ['carpet', 'Carpet / pad', 10], ['cabinet', 'Cabinet', 15], ['tile', 'Tile / grout', 10], ['other', 'Other', 15],
];
export const materialName = id => (MATERIALS.find(m => m[0] === id) || [id, id || 'Material'])[1];
export const defaultGoal = id => (MATERIALS.find(m => m[0] === id) || MATERIALS[MATERIALS.length - 1])[2];

export const CATS = [[1, 'Category 1 – clean water'], [2, 'Category 2 – gray water'], [3, 'Category 3 – black water']];
export const CLASSES = [[1, 'Class 1 – small area, little absorbed'], [2, 'Class 2 – a whole room, walls wet under 24"'], [3, 'Class 3 – walls wet above 24", ceilings, insulation'], [4, 'Class 4 – deep, bound water (hardwood, concrete, plaster)']];

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const stamp = d => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export function parseT(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] != null ? +m[4] : 12, m[5] != null ? +m[5] : 0);
}
export const dayOf = s => (s ? String(s).slice(0, 10) : '');
export function addDays(day, n) { const d = parseT(day); d.setDate(d.getDate() + n); return ymd(d); }
export function daysBetween(a, b) { return Math.round((parseT(dayOf(b)) - parseT(dayOf(a))) / 864e5); }
let _today = null;
export function setToday(day) { _today = day || null; }   // tests and the customer view's "as of"
export const today = () => _today || ymd(new Date());
export const nowStamp = () => (_today ? _today + 'T12:00' : stamp(new Date()));

// Grains of moisture per pound of dry air, from °F and % RH (sea level).
export function gpp(tempF, rh) {
  const T = (+tempF - 32) * 5 / 9, R = +rh;
  if (!isFinite(T) || !isFinite(R)) return null;
  const pws = 0.61094 * Math.exp(17.625 * T / (T + 243.04));   // kPa
  const pw = R / 100 * pws;
  const W = 0.621945 * pw / (101.325 - pw);
  return Math.round(W * 7000 * 10) / 10;
}

export function ensureWater(P) {
  if (!P.water) P.water = {};
  const W = P.water;
  ['sources', 'points', 'equip', 'atmos'].forEach(k => { if (!Array.isArray(W[k])) W[k] = []; });
  if (!W.codes) W.codes = {};
  if (W.lines == null) W.lines = true;
  return W;
}
export function roomWD(r, create) {
  if (!r.wd && create) r.wd = { floor: [], ceil: [], cuts: {} };
  if (r.wd) { r.wd.floor = r.wd.floor || []; r.wd.ceil = r.wd.ceil || []; r.wd.cuts = r.wd.cuts || {}; }
  return r.wd || { floor: [], ceil: [], cuts: {} };
}
export const hasWater = P => !!(P.water && (P.water.sources.length || P.water.points.length || P.water.equip.length || P.water.atmos.length)) || P.levels.some(l => l.rooms.some(r => r.wd && (r.wd.floor.length || r.wd.ceil.length || Object.values(r.wd.cuts).some(v => v > 0))));

export function roomAt(level, p) {
  return level.rooms.filter(r => !r.outdoor && pointInPoly(p, r.points)).sort((a, b) => polyArea(a.points) - polyArea(b.points))[0] || null;
}
export function findRoom(P, id) { for (const l of P.levels) { const r = l.rooms.find(x => x.id === id); if (r) return [l, r]; } return [null, null]; }

// ---------- room edges (walls of a room) ----------
export function roomEdges(r) {
  const pts = r.points, n = pts.length, cw = signedArea(pts) > 0;   // plan y runs down: positive = clockwise on screen
  return pts.map((a, i) => {
    const b = pts[(i + 1) % n], L = dist(a, b) || 1;
    const d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const inward = cw ? { x: -d.y, y: d.x } : { x: d.y, y: -d.x };
    const out = { x: -inward.x, y: -inward.y };
    const side = Math.abs(out.y) >= Math.abs(out.x) ? (out.y < 0 ? 'North' : 'South') : (out.x > 0 ? 'East' : 'West');
    return { i, a, b, len: dist(a, b), dir: d, inward, side };
  });
}
// Doors on a room edge (the flood cut stops at them): widths of openings with a sill under 6" on a wall along the edge.
export function doorsOnEdge(level, e) {
  let w = 0;
  level.openings.forEach(o => {
    if ((o.sill || 0) > 0.5) return;
    const wl = level.walls.find(x => x.id === o.wallId); if (!wl) return;
    const c = { x: wl.a.x + (wl.b.x - wl.a.x) * o.t, y: wl.a.y + (wl.b.y - wl.a.y) * o.t };
    const pr = projectOnSeg(c, e.a, e.b);
    if (pr.d < Math.max(0.35, (wl.thickness || 0.5))) w += o.width || 3;
  });
  return Math.min(w, e.len);
}

// ---------- quantities ----------
// { floorSF, ceilSF, cuts: [{ h, lf, sf, edges }], cutLF, cutSF }
export function damageQty(level, r) {
  const wd = roomWD(r);
  const floorSF = wd.floor.reduce((s, pts) => s + polyArea(pts), 0);
  const ceilSF = wd.ceil.reduce((s, pts) => s + polyArea(pts), 0);
  const by = new Map();
  roomEdges(r).forEach(e => {
    const h = +wd.cuts[e.i] || 0; if (h <= 0) return;
    const lf = Math.max(0, e.len - doorsOnEdge(level, e));
    const g = by.get(h) || { h, lf: 0, sf: 0, edges: [] };
    g.lf += lf; g.sf += lf * h; g.edges.push(e.i); by.set(h, g);
  });
  const cuts = [...by.values()].sort((a, b) => a.h - b.h);
  return { floorSF, ceilSF, cuts, cutLF: cuts.reduce((s, c) => s + c.lf, 0), cutSF: cuts.reduce((s, c) => s + c.sf, 0) };
}
export const fmtH = h => (Math.abs(h - Math.round(h)) < 0.01 ? `${Math.round(h)} ft` : `${Math.round(h * 12)} in`);

// ---------- readings ----------
export function sortReadings(pt) { (pt.readings || []).sort((a, b) => String(a.t).localeCompare(String(b.t))); return pt.readings; }
export function readingsUpTo(pt, day) { return (pt.readings || []).filter(r => r.v !== '' && r.v != null && isFinite(+r.v) && (!day || dayOf(r.t) <= day)).sort((a, b) => String(a.t).localeCompare(String(b.t))); }
export function goalOf(pt) { const g = parseFloat(pt.goal); return isFinite(g) ? g : defaultGoal(pt.material); }
// The state of a reading point on a day (the latest reading on or before it).
//   status 'none' (no reading yet) | 'wet' | 'drying' | 'dry'; frac 0 (as wet as the first reading) … 1 (at the goal)
export function pointState(pt, day) {
  const rs = readingsUpTo(pt, day), goal = goalOf(pt);
  if (!rs.length) return { status: 'none', frac: 0, v: null, first: null, goal, n: 0 };
  const first = +rs[0].v, last = rs[rs.length - 1], v = +last.v;
  if (v <= goal) return { status: 'dry', frac: 1, v, first, goal, t: last.t, n: rs.length };
  const frac = first > goal ? Math.max(0, Math.min(1, (first - v) / (first - goal))) : 0;
  return { status: frac < 0.34 ? 'wet' : 'drying', frac, v, first, goal, t: last.t, n: rs.length };
}
export const STATUS_WORD = { none: 'Not read yet', wet: 'Wet', drying: 'Drying', dry: 'Dry' };
// red (wet) → yellow → green (dry); grey for no reading yet
export function stateColor(st) {
  if (!st || st.status === 'none') return '#8a94a3';
  if (st.status === 'dry') return '#2fa84f';
  const f = Math.max(0, Math.min(1, st.frac / 0.95));
  const a = [214, 59, 47], b = [232, 185, 35];
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
// The worst state among some points (for a room / an area).
export function worstState(states) {
  const real = states.filter(s => s.status !== 'none');
  if (!real.length) return states.length ? { status: 'none', frac: 0 } : null;
  const order = { wet: 0, drying: 1, dry: 2 };
  return real.slice().sort((a, b) => order[a.status] - order[b.status] || a.frac - b.frac)[0];
}
export function pointsIn(P, r) { return (P.water ? P.water.points : []).filter(p => p.roomId === r.id); }
export function roomDryState(P, r, day, surface) {
  const pts = pointsIn(P, r).filter(p => !surface || (p.surface || 'floor') === surface);
  return worstState(pts.map(p => pointState(p, day)));
}

// ---------- equipment ----------
export function equipOn(eq, day) {
  if (!eq.set) return false;
  const s = dayOf(eq.set), r = dayOf(eq.removed);
  return s <= day && (!r || r > day);
}
// 24-hour periods the unit ran (to bill): set → removed (or now); at least 1.
export function equipDays(eq, asOf) {
  const a = parseT(eq.set); if (!a) return 0;
  const end = eq.removed ? parseT(eq.removed) : (asOf ? parseT(asOf + 'T12:00') : parseT(nowStamp()));
  return Math.max(1, Math.ceil((end - a) / 864e5 - 1e-9));
}

// ---------- the timeline ----------
export function timeline(P) {
  const W = P.water; if (!W) return [];
  const days = [];
  if (P.dateOfLoss) days.push(dayOf(P.dateOfLoss));
  W.sources.forEach(s => s.date && days.push(dayOf(s.date)));
  W.points.forEach(p => (p.readings || []).forEach(r => r.t && days.push(dayOf(r.t))));
  W.equip.forEach(e => { if (e.set) days.push(dayOf(e.set)); });
  W.atmos.forEach(a => a.t && days.push(dayOf(a.t)));
  const good = days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (!good.length) return [];
  const start = good[0], end = [today(), good[good.length - 1]].sort()[1];
  const out = []; let d = start; let guard = 0;
  while (d <= end && guard++ < 400) { out.push(d); d = addDays(d, 1); }
  return out;
}

// When everything is dry, or when it should be (straight line through each wet point's last two readings).
export function dryBy(P, day) {
  const W = P.water; const at = day || today();
  if (!W || !W.points.length) return { points: 0 };
  let allDry = true, last = '', proj = '', stuck = [];
  W.points.forEach(pt => {
    const st = pointState(pt, at);
    if (st.status === 'dry') { if (st.t && dayOf(st.t) > last) last = dayOf(st.t); return; }
    allDry = false;
    const rs = readingsUpTo(pt, at);
    if (rs.length < 2) { stuck.push(pt); return; }
    const a = rs[rs.length - 2], b = rs[rs.length - 1];
    const dd = Math.max(0.5, (parseT(b.t) - parseT(a.t)) / 864e5), slope = (+b.v - +a.v) / dd;
    if (!(slope < 0)) { stuck.push(pt); return; }
    const need = Math.ceil((+b.v - st.goal) / -slope);
    const p = addDays(dayOf(b.t), Math.max(1, need));
    if (p > proj) proj = p;
  });
  const n = W.points.length, dry = W.points.filter(p => pointState(p, at).status === 'dry').length;
  return { points: n, dry, allDry, dryOn: allDry ? last : '', projected: allDry ? '' : proj, stuck: stuck.map(p => p.name || 'point') };
}

// ---------- room status (customer words) ----------
export const ROOM_STATUS = { wet: 'Wet', drying: 'Drying', dry: 'Dry', repairs: 'Repairs in progress', done: 'Done', none: 'Not affected', check: 'Being checked' };
export function isRepairLine(x) { return !x.wd || /^cutsf\|/.test(x.wd); }
export function repairLines(P, r) { return (P.extraLines || []).filter(x => x.roomId === r.id && isRepairLine(x)); }
export function repairState(P, r) {
  const ls = repairLines(P, r);
  if (!ls.length) return r.repairStatus || '';
  if (ls.every(x => x.status === 'done')) return 'done';
  if (ls.some(x => x.status === 'done' || x.status === 'progress')) return 'progress';
  return 'todo';
}
export function roomAffected(P, r) {
  const wd = r.wd; return !!(r.damaged || pointsIn(P, r).length || (wd && (wd.floor.length || wd.ceil.length || Object.values(wd.cuts).some(v => v > 0))));
}
export function roomStatus(P, r, day) {
  if (!roomAffected(P, r)) return 'none';
  const st = roomDryState(P, r, day);
  if (st && st.status === 'wet') return 'wet';
  if (st && st.status === 'drying') return 'drying';
  const rep = repairState(P, r);
  if (rep === 'done') return 'done';
  if (rep === 'progress') return 'repairs';
  if (st && st.status === 'dry') return 'dry';
  if (st && st.status === 'none') return 'check';
  return rep === 'todo' ? 'dry' : 'check';
}
export const STATUS_COLOR = { wet: '#d63b2f', drying: '#e8a923', dry: '#2fa84f', repairs: '#2f7fd8', done: '#1d7a3c', none: '#8a94a3', check: '#8a94a3' };

// ---------- estimate lines made from the marking and the equipment ----------
export const LINE_KINDS = [
  ['floor', 'Affected floor area – water', 'SF', 'e.g. WTR FLR…'],
  ['cut', 'Flood cut drywall at {h} – tear out and bag', 'LF', 'e.g. a flood-cut code'],
  ['cutsf', 'Drywall below the {h} flood cut – replace', 'SF', 'e.g. DRY 1/2'],
  ['ceil', 'Affected ceiling area – water', 'SF', ''],
  ...EQUIP.map(e => ['eq-' + e.id, e.name + ' (per 24 hr)', 'DA', /^(lgr|conv)$/.test(e.id) ? 'e.g. WTR DHM' : e.id === 'am' ? 'e.g. WTR DRYA' : '']),
];
export function wantedLines(P, asOf) {
  const W = ensureWater(P), out = [];
  const name = (k, h) => (LINE_KINDS.find(x => x[0] === k) || [k, k])[1].replace('{h}', h != null ? fmtH(h) : '');
  P.levels.forEach(l => l.rooms.forEach(r => {
    if (!r.wd) return;
    const q = damageQty(l, r);
    if (q.floorSF > 0.5) out.push({ wd: `floor|${r.id}`, kind: 'floor', roomId: r.id, name: name('floor'), unit: 'SF', qty: round2(q.floorSF) });
    q.cuts.forEach(c => {
      if (c.lf < 0.1) return;
      out.push({ wd: `cut|${r.id}|${c.h}`, kind: 'cut', roomId: r.id, name: name('cut', c.h), unit: 'LF', qty: round2(c.lf) });
      out.push({ wd: `cutsf|${r.id}|${c.h}`, kind: 'cutsf', roomId: r.id, name: name('cutsf', c.h), unit: 'SF', qty: round2(c.sf) });
    });
    if (q.ceilSF > 0.5) out.push({ wd: `ceil|${r.id}`, kind: 'ceil', roomId: r.id, name: name('ceil'), unit: 'SF', qty: round2(q.ceilSF) });
  }));
  const eq = new Map();
  W.equip.forEach(e => {
    if (!e.set) return;
    const key = `eq|${e.roomId || ''}|${e.kind}`, g = eq.get(key) || { wd: key, kind: 'eq-' + e.kind, roomId: e.roomId || '', name: name('eq-' + e.kind), unit: 'DA', qty: 0, units: 0 };
    g.qty += equipDays(e, asOf); g.units++; eq.set(key, g);
  });
  out.push(...eq.values());
  return out;
}
const round2 = v => Math.round(v * 100) / 100;
// Keeps project.extraLines in step: adds, updates and removes the .wd lines. A quantity a person changed is kept;
// a price is only ever taken from price memory (learned(code) → { replace }) when the line is made; labor stays empty.
export function syncWaterLines(P, learned, asOf) {
  const W = ensureWater(P);
  if (W.lines === false) return { added: 0, removed: 0, changed: 0 };
  const want = wantedLines(P, asOf), keep = new Set(want.map(w => w.wd));
  let added = 0, removed = 0, changed = 0;
  const before = P.extraLines.length;
  P.extraLines = P.extraLines.filter(x => !x.wd || keep.has(x.wd));
  removed = before - P.extraLines.length;
  want.forEach(w => {
    const code = W.codes[w.kind] || '';
    let x = P.extraLines.find(e => e.wd === w.wd);
    if (!x) {
      const mem = code && learned ? learned(code) : null;
      x = { id: 'xl-' + w.wd.replace(/[^a-z0-9]+/gi, '-'), wd: w.wd, code, name: w.name, unit: w.unit, qty: w.qty, wdQty: w.qty, price: mem && mem.replace != null ? mem.replace : '', labor: '', category: 'mitigation', roomId: w.roomId, note: 'From the damage marking / drying log' };
      if (w.units) x.units = w.units;
      P.extraLines.push(x); added++; return;
    }
    const userQty = x.wdQty != null && Math.abs((+x.qty || 0) - (+x.wdQty || 0)) > 1e-9;
    const upd = { name: w.name, unit: w.unit, roomId: w.roomId, wdQty: w.qty, category: 'mitigation' };
    if (!userQty) upd.qty = w.qty;
    if (!x.code && code) upd.code = code;
    if (w.units) upd.units = w.units;
    if (Object.keys(upd).some(k => x[k] !== upd[k])) { Object.assign(x, upd); changed++; }
  });
  return { added, removed, changed };
}

// ---------- placing imported points that have no position ----------
// Spots along the inside of the room, away from the walls, for points read from a file.
export function autoSpot(r, k, surface) {
  const pts = r.points, c = centroid(pts);
  if (surface === 'wall') {
    const es = roomEdges(r).filter(e => e.len > 2), e = es[k % es.length];
    const t = ((Math.floor(k / es.length) * 0.37 + 0.3) % 0.8) + 0.1;
    return { x: e.a.x + (e.b.x - e.a.x) * t + e.inward.x * 0.45, y: e.a.y + (e.b.y - e.a.y) * t + e.inward.y * 0.45 };
  }
  const ang = k * 2.39996, rad = 1.2 + 0.9 * Math.sqrt(k);
  let p = { x: c.x + Math.cos(ang) * rad, y: c.y + Math.sin(ang) * rad };
  if (!pointInPoly(p, pts)) p = { x: c.x + Math.cos(ang) * 0.6, y: c.y + Math.sin(ang) * 0.6 };
  return p;
}
