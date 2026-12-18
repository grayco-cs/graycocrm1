// patch P3DELEC: the ⚡ Electrical layer's rules — pure functions, no browser, no React (tools/tests/test_P3DELEC.mjs runs them
// in Node too). Everything here works on the electrical model saved with the job's scene (scene JSON key "gcElectrical"):
//   { v: 1, settings, panels: [...], devices: [...], circuits: [...], handoff }
// Distances are metres (the 3D model's unit) and shown in feet; heights of devices are inches above the floor.
//
// These are planning numbers: typical values from the NEC tables and nameplate-style defaults, every one editable.
// Estimate to guide planning — final design and permit by a licensed electrician; local code may differ.
export const DISCLAIMER = 'Estimate to guide planning — final design and permit by a licensed electrician; local code may differ.';
export const FT = 0.3048;
export const IN = 0.0254;

/* ------------------------------------------------------------------ choices */
export const PANEL_AMPS = [100, 125, 150, 200, 225, 400];
export const PANEL_SPACES = [20, 24, 30, 40, 42];
export const SYSTEMS = {
  '120/240-1': { label: '120/240 V single-phase', phases: 1, ln: 120, ll: 240, legs: ['A', 'B'], use: 'residential' },
  '208Y/120-3': { label: '208Y/120 V three-phase', phases: 3, ln: 120, ll: 208, legs: ['A', 'B', 'C'], use: 'commercial' },
  '480Y/277-3': { label: '480Y/277 V three-phase', phases: 3, ln: 277, ll: 480, legs: ['A', 'B', 'C'], use: 'commercial' },
};
export const BREAKER_AMPS = [15, 20, 30, 40, 50, 60];
export const FEEDER_AMPS = [60, 70, 80, 90, 100, 125, 150, 175, 200, 225];
export const PROTECTION = { std: 'Standard', GFCI: 'GFCI', AFCI: 'AFCI', DF: 'Dual-function (AFCI + GFCI)' };
export const CIRCUIT_KINDS = {
  general: 'General (lights / receptacles)',
  sa: 'Small-appliance (kitchen / dining counters)',
  bath: 'Bathroom',
  laundry: 'Laundry',
  dedicated: 'Dedicated (one appliance)',
  feeder: 'Feeder to a subpanel',
};

/* copper, 60/75 °C as NM-B / THHN branch circuits are sized in practice (NEC 240.4(D), 310.16) */
const BRANCH_WIRE = { 15: 14, 20: 12, 30: 10, 40: 8, 50: 6, 60: 6 };
const FEEDER_WIRE = { 60: '6', 70: '4', 80: '4', 90: '3', 100: '3', 125: '1', 150: '1/0', 175: '2/0', 200: '3/0', 225: '4/0', 400: '600 kcmil' };
/* equipment grounding conductor, NEC Table 250.122 */
function groundFor(amps) { return amps <= 15 ? '14' : amps <= 20 ? '12' : amps <= 60 ? '10' : amps <= 100 ? '8' : amps <= 200 ? '6' : amps <= 400 ? '3' : '2'; }

/** the wire a breaker size asks for (copper): 15 A → 14 AWG, 20 → 12, 30 → 10, 40 → 8, 50–60 → 6; feeders by 310.16 75 °C */
export function wireFor(amps) {
  const a = +amps || 0;
  if (BRANCH_WIRE[a]) return String(BRANCH_WIRE[a]);
  if (FEEDER_WIRE[a]) return FEEDER_WIRE[a];
  const k = Object.keys(FEEDER_WIRE).map(Number).sort((x, y) => x - y).find((x) => x >= a);
  return k ? FEEDER_WIRE[k] : '';
}

/* ------------------------------------------------------------------ devices */
// mount: wall | ceiling. h: inches above the floor (ceiling devices sit at the ceiling). va / volts: nameplate-style defaults.
// calc: how the NEC 220 dwelling calculation counts it (gl = covered by 3 VA/sq ft, fixed = fastened-in-place appliance,
// range / dryer / heat / cool / ev, none). neutral: a 240 V load that also needs a neutral (120/240 V: range, dryer).
// cont: a continuous load by code (water heater 422.13, EV charger 625.42) — sized at 125 %.
export const DEVICE_TYPES = {
  duplex: { label: 'Duplex receptacle', short: 'REC', group: 'Receptacles', mount: 'wall', h: 16, va: 180, volts: 120, calc: 'gl', rec: true },
  counter: { label: 'Counter receptacle', short: 'CTR', group: 'Receptacles', mount: 'wall', h: 42, va: 180, volts: 120, calc: 'gl', rec: true },
  gfci: { label: 'GFCI receptacle', short: 'GFCI', group: 'Receptacles', mount: 'wall', h: 16, va: 180, volts: 120, calc: 'gl', rec: true, gfci: true },
  afci: { label: 'AFCI / dual-function receptacle', short: 'AFCI', group: 'Receptacles', mount: 'wall', h: 16, va: 180, volts: 120, calc: 'gl', rec: true, afci: true, gfci: true },
  rec_dryer: { label: '240 V dryer receptacle (14-30R)', short: 'DRY-R', group: 'Receptacles', mount: 'wall', h: 36, va: 5000, volts: 240, calc: 'dryer', neutral: true, minAmps: 30 },
  rec_range: { label: '240 V range receptacle (14-50R)', short: 'RNG-R', group: 'Receptacles', mount: 'wall', h: 6, va: 12000, volts: 240, calc: 'range', neutral: true, minAmps: 40 },
  switch: { label: 'Switch', short: 'S', group: 'Switches', mount: 'wall', h: 48, va: 0, volts: 120, calc: 'none' },
  switch3: { label: '3-way switch', short: 'S3', group: 'Switches', mount: 'wall', h: 48, va: 0, volts: 120, calc: 'none' },
  dimmer: { label: 'Dimmer', short: 'DIM', group: 'Switches', mount: 'wall', h: 48, va: 0, volts: 120, calc: 'none' },
  light: { label: 'Ceiling light', short: 'LT', group: 'Lighting', mount: 'ceiling', h: 0, va: 100, volts: 120, calc: 'gl', light: true },
  can: { label: 'Recessed can', short: 'CAN', group: 'Lighting', mount: 'ceiling', h: 0, va: 65, volts: 120, calc: 'gl', light: true },
  fan: { label: 'Ceiling fan', short: 'FAN', group: 'Lighting', mount: 'ceiling', h: 0, va: 120, volts: 120, calc: 'gl', light: true },
  exterior: { label: 'Exterior light', short: 'EXT', group: 'Lighting', mount: 'wall', h: 78, va: 100, volts: 120, calc: 'gl', light: true },
  smoke: { label: 'Smoke / CO detector', short: 'SD', group: 'Life safety', mount: 'ceiling', h: 0, va: 5, volts: 120, calc: 'none' },
  range: { label: 'Range point', short: 'RNG', group: 'Appliance points', mount: 'wall', h: 6, va: 12000, volts: 240, calc: 'range', neutral: true, dedicated: true, minAmps: 40 },
  dryer: { label: 'Dryer point', short: 'DRY', group: 'Appliance points', mount: 'wall', h: 36, va: 5000, volts: 240, calc: 'dryer', neutral: true, dedicated: true, minAmps: 30 },
  water_heater: { label: 'Water heater point', short: 'WH', group: 'Appliance points', mount: 'wall', h: 48, va: 4500, volts: 240, calc: 'fixed', dedicated: true, cont: true },
  condenser: { label: 'HVAC condenser point', short: 'AC', group: 'Appliance points', mount: 'wall', h: 24, va: 5000, volts: 240, calc: 'cool', dedicated: true },
  air_handler: { label: 'Air handler / furnace point (electric heat)', short: 'AH', group: 'Appliance points', mount: 'wall', h: 60, va: 9600, volts: 240, calc: 'heat', dedicated: true },
  dishwasher: { label: 'Dishwasher point', short: 'DW', group: 'Appliance points', mount: 'wall', h: 12, va: 1200, volts: 120, calc: 'fixed', dedicated: true },
  disposal: { label: 'Disposal point', short: 'DSP', group: 'Appliance points', mount: 'wall', h: 18, va: 1176, volts: 120, calc: 'fixed', dedicated: true },
  microwave: { label: 'Microwave point (built-in)', short: 'MW', group: 'Appliance points', mount: 'wall', h: 66, va: 1500, volts: 120, calc: 'fixed', dedicated: true },
  fridge: { label: 'Refrigerator point', short: 'REF', group: 'Appliance points', mount: 'wall', h: 44, va: 720, volts: 120, calc: 'none', dedicated: true, rec: true },
  ev: { label: 'EV charger point (Level 2)', short: 'EV', group: 'Appliance points', mount: 'wall', h: 48, va: 7680, volts: 240, calc: 'ev', dedicated: true, cont: true },
  sub_feed: { label: 'Sub-panel feed point', short: 'SUB', group: 'Appliance points', mount: 'wall', h: 60, va: 0, volts: 240, calc: 'none', dedicated: true },
};
export const DEVICE_GROUPS = ['Receptacles', 'Switches', 'Lighting', 'Life safety', 'Appliance points'];

/* ------------------------------------------------------------------ rooms (from the model's named rooms) */
export function roomKind(name) {
  const n = String(name || '').toLowerCase();
  if (/kitchen|pantry|breakfast|butler/.test(n)) return 'kitchen';
  if (/bath|powder|wc\b|lav|restroom|toilet/.test(n)) return 'bath';
  if (/laundry|utility|mud/.test(n)) return 'laundry';
  if (/garage|carport|shop/.test(n)) return 'garage';
  if (/porch|patio|deck|outdoor|exterior|balcony|yard/.test(n)) return 'outdoor';
  if (/basement|crawl|unfinished|attic/.test(n)) return 'unfinished';
  if (/dining/.test(n)) return 'dining';
  if (/bed|master|nursery|guest/.test(n)) return 'bedroom';
  if (/hall|closet|foyer|entry|stair|corridor/.test(n)) return 'hall';
  if (/living|family|den|great|office|study|rec|media|sun|bonus|play/.test(n)) return 'living';
  return 'other';
}
const GFCI_ROOMS = { kitchen: 1, bath: 1, laundry: 1, garage: 1, outdoor: 1, unfinished: 1 };          // NEC 210.8(A)
const AFCI_ROOMS = { kitchen: 1, dining: 1, bedroom: 1, living: 1, hall: 1, laundry: 1, other: 0 };    // NEC 210.12(A)
const SA_ROOMS = { kitchen: 1, dining: 1 };                                                              // NEC 210.52(B)
const NOT_LIVING = { garage: 1, outdoor: 1, unfinished: 1 };                                             // NEC 220.11 / 220.5

export function polygonArea(poly) {
  let a = 0; const p = Array.isArray(poly) ? poly : [];
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
export function inPolygon(pt, poly) {
  let c = false; const [x, y] = pt; const p = poly || [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) c = !c;
  }
  return c;
}
/** rooms of the model: [{ id, name, kind, levelId, polygon, sqft }] from Pascal's zone nodes */
export function roomsOf(nodes) {
  return Object.values(nodes || {}).filter((n) => n && n.type === 'zone' && Array.isArray(n.polygon) && n.polygon.length >= 3)
    .map((n) => ({ id: n.id, name: String(n.name || 'Room'), kind: roomKind(n.name), levelId: n.parentId || null, polygon: n.polygon, sqft: polygonArea(n.polygon) / (FT * FT) }));
}
export function roomAt(pos, levelId, rooms) {
  return (rooms || []).find((r) => (!levelId || !r.levelId || r.levelId === levelId) && inPolygon(pos, r.polygon)) || null;
}

/* ------------------------------------------------------------------ the model */
let seq = 0;
export function newId(prefix) { seq = (seq + 1) % 1e6; return prefix + '_' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6); }

export function emptyModel() {
  return { v: 1, settings: { occupancy: 'residential', allowancePct: 10, heights: { receptacle: 16, switch: 48, counter: 42 }, method: 'standard', demandPct: 100 }, panels: [], devices: [], circuits: [], handoff: null };
}
/** any saved value (or none — an r274 scene) → a well-formed model; unknown fields kept, nothing invented */
export function normalize(m) {
  const e = emptyModel();
  if (!m || typeof m !== 'object') return e;
  const out = Object.assign({}, e, m);
  out.settings = Object.assign({}, e.settings, m.settings || {});
  out.settings.heights = Object.assign({}, e.settings.heights, (m.settings && m.settings.heights) || {});
  out.panels = (Array.isArray(m.panels) ? m.panels : []).filter((p) => p && p.id);
  out.devices = (Array.isArray(m.devices) ? m.devices : []).filter((d) => d && d.id && DEVICE_TYPES[d.type]);
  out.circuits = (Array.isArray(m.circuits) ? m.circuits : []).filter((c) => c && c.id).map((c) => Object.assign({ deviceIds: [] }, c, { deviceIds: Array.isArray(c.deviceIds) ? c.deviceIds.slice() : [] }));
  out.v = 1;
  return out;
}

export function makePanel(o) {
  o = o || {};
  const sys = SYSTEMS[o.system] ? o.system : '120/240-1';
  return { id: o.id || newId('pnl'), name: String(o.name || (o.kind === 'sub' ? 'Subpanel' : 'Main panel')), kind: o.kind === 'sub' ? 'sub' : 'main',
    amps: PANEL_AMPS.includes(+o.amps) ? +o.amps : 200, system: sys, main: o.main === 'lug' ? 'lug' : 'breaker', spaces: PANEL_SPACES.includes(+o.spaces) ? +o.spaces : 40,
    levelId: o.levelId || null, wallId: o.wallId || null, pos: Array.isArray(o.pos) ? o.pos.slice(0, 2) : [0, 0], h: o.h != null ? +o.h : 60, fedFrom: o.fedFrom || null };
}
export function makeDevice(type, o) {
  const T = DEVICE_TYPES[type]; if (!T) throw new Error('unknown device type ' + type);
  o = o || {};
  return { id: o.id || newId('dev'), type, levelId: o.levelId || null, wallId: o.wallId || null, mount: T.mount, pos: Array.isArray(o.pos) ? o.pos.slice(0, 2) : [0, 0],
    h: o.h != null ? +o.h : T.h, va: o.va != null ? +o.va : T.va, volts: o.volts != null ? +o.volts : T.volts, label: o.label || '', room: o.room || '' };
}
export function makeCircuit(panelId, o) {
  o = o || {};
  const poles = [1, 2, 3].includes(+o.poles) ? +o.poles : 1;
  const amps = +o.amps || 20;
  return { id: o.id || newId('ckt'), panelId, desc: String(o.desc || ''), amps, poles, protection: PROTECTION[o.protection] ? o.protection : 'std',
    kind: CIRCUIT_KINDS[o.kind] ? o.kind : 'general', deviceIds: Array.isArray(o.deviceIds) ? o.deviceIds.slice() : [], neutral: o.neutral, continuous: !!o.continuous, feeds: o.feeds || null };
}

/* ------------------------------------------------------------------ lookups */
export const byId = (list, id) => (list || []).find((x) => x && x.id === id) || null;
export function circuitOf(model, deviceId) { return (model.circuits || []).find((c) => c.deviceIds.includes(deviceId)) || null; }
export function systemOf(panel) { return SYSTEMS[panel && panel.system] || SYSTEMS['120/240-1']; }
export function circuitVolts(model, c) { const s = systemOf(byId(model.panels, c.panelId)); return c.poles === 1 ? s.ln : s.ll; }

/** a panel's connected load (VA): its circuits' devices, plus the whole of every subpanel it feeds */
export function panelVA(model, panelId, seen) {
  seen = seen || {}; if (seen[panelId]) return 0; seen[panelId] = 1;
  return (model.circuits || []).filter((c) => c.panelId === panelId).reduce((t, c) => t + circuitVA(model, c, seen), 0);
}
export function circuitVA(model, c, seen) {
  if (c.kind === 'feeder' && c.feeds) return panelVA(model, c.feeds, Object.assign({}, seen || {}));
  return c.deviceIds.reduce((t, id) => { const d = byId(model.devices, id); return t + (d ? +d.va || 0 : 0); }, 0);
}
/** does this circuit need a neutral? (1-pole always; 2/3-pole when a device on it is a 120/240 V load, or a feeder) */
export function needsNeutral(model, c) {
  if (c.neutral === true || c.neutral === false) return c.neutral;
  if (c.poles === 1 || c.kind === 'feeder') return true;
  return c.deviceIds.some((id) => { const d = byId(model.devices, id); return d && DEVICE_TYPES[d.type].neutral; });
}

/** the wire for a circuit: gauge, conductors and type (NM-B for residential, THHN in conduit for commercial) */
export function circuitWire(model, c) {
  const awg = wireFor(c.amps), neutral = needsNeutral(model, c), hots = c.poles, gnd = groundFor(c.amps);
  const commercial = (model.settings && model.settings.occupancy) === 'commercial';
  const current = hots + (neutral ? 1 : 0);
  if (commercial) {
    return { awg, ground: gnd, type: 'THHN', conductors: current + 1, current, neutral,
      text: current + ' #' + awg + ' THHN + #' + gnd + ' G in conduit', cable: null };
  }
  const big = c.kind === 'feeder' && !/^(14|12|10|8|6)$/.test(awg);
  const n = Math.max(2, current);
  const cable = big ? (awg + ' AWG ' + (n >= 3 ? 'SER' : 'SEU') + ' cable') : (awg + '/' + n + ' NM-B w/ ground');
  return { awg, ground: gnd, type: big ? 'SER' : 'NM-B', conductors: current + 1, current, neutral, text: cable + ' (' + (current + 1) + ' conductors incl. ground)', cable };
}

/* ------------------------------------------------------------------ the run: panel → each device in order, through the walls / ceiling */
// Each leg goes up from the start to the ceiling, along the ceiling square to the walls (x then z), and down to the next device.
// Heights come from the model: the level's ceiling height and each device's own height. Nothing is guessed.
export function runPath(model, c, geo) {
  const p = byId(model.panels, c.panelId); if (!p) return { points: [], lengthM: 0, legs: [] };
  geo = geo || {};
  const ceil = (levelId) => (geo.ceiling && geo.ceiling(levelId)) || 8 * FT;
  const base = (levelId) => (geo.base && geo.base(levelId)) || 0;
  const stops = [{ pos: p.pos, h: (+p.h || 60) * IN, levelId: p.levelId }];
  if (c.kind === 'feeder' && c.feeds) { const sp = byId(model.panels, c.feeds); if (sp) stops.push({ pos: sp.pos, h: (+sp.h || 60) * IN, levelId: sp.levelId }); }
  c.deviceIds.forEach((id) => {
    const d = byId(model.devices, id); if (!d) return;
    const H = ceil(d.levelId);
    stops.push({ pos: d.pos, h: d.mount === 'ceiling' ? H : (+d.h || 0) * IN, levelId: d.levelId });
  });
  const pts = []; const legs = []; let total = 0;
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i], y = base(s.levelId) + s.h;
    if (i === 0) { pts.push([s.pos[0], y, s.pos[1]]); continue; }
    const a = stops[i - 1];
    const ya = base(a.levelId) + a.h, top = Math.max(base(a.levelId) + ceil(a.levelId), base(s.levelId) + ceil(s.levelId));
    const up = Math.max(0, top - ya), down = Math.max(0, top - y);
    const dx = Math.abs(s.pos[0] - a.pos[0]), dz = Math.abs(s.pos[1] - a.pos[1]);
    pts.push([a.pos[0], top, a.pos[1]], [s.pos[0], top, a.pos[1]], [s.pos[0], top, s.pos[1]], [s.pos[0], y, s.pos[1]]);
    const leg = up + dx + dz + down; legs.push(leg); total += leg;
  }
  return { points: pts, lengthM: total, legs };
}
export const feet = (m) => m / FT;

/* ------------------------------------------------------------------ panel schedule */
// Odd spaces down the left, even down the right; a row is a bus position, so a 2-pole breaker takes the space under it too
// (1 + 3), a 3-pole three (1 + 3 + 5). Rows alternate legs A / B (single-phase) or A / B / C (three-phase).
// Placement: multi-pole breakers first (in the order made), then single-pole ones, largest load first, each on the free
// space whose leg carries the least so far (lowest number on a tie) — that keeps the legs balanced.
export function legOfSpace(space, legs) { const row = Math.ceil(space / 2); return legs[(row - 1) % legs.length]; }
export function schedule(model, panelId) {
  const panel = byId(model.panels, panelId);
  const out = { panel, rows: [], spaces: {}, legs: {}, unplaced: [], warnings: [], used: 0, totalVA: 0 };
  if (!panel) return out;
  const sys = systemOf(panel), N = panel.spaces;
  sys.legs.forEach((l) => { out.legs[l] = 0; });
  const cs = (model.circuits || []).filter((c) => c.panelId === panelId);
  const multi = cs.filter((c) => c.poles > 1), single = cs.filter((c) => c.poles === 1)
    .map((c, i) => ({ c, i, va: circuitVA(model, c) })).sort((a, b) => b.va - a.va || a.i - b.i).map((x) => x.c);
  const taken = {};
  const place = (c) => {
    const va = circuitVA(model, c);
    let best = null;
    for (let s = 1; s <= N; s++) {
      const sp = []; for (let k = 0; k < c.poles; k++) sp.push(s + 2 * k);
      if (sp.some((x) => x > N || taken[x])) continue;
      if (c.poles > 1) { best = sp; break; }
      const load = out.legs[legOfSpace(s, sys.legs)];
      if (!best || load < out.legs[legOfSpace(best[0], sys.legs)] - 1e-9) best = sp;
    }
    if (!best) { out.unplaced.push(c); return; }
    best.forEach((x) => { taken[x] = c.id; });
    const legs = best.map((x) => legOfSpace(x, sys.legs));
    legs.forEach((l) => { out.legs[l] += va / legs.length; });
    out.spaces[c.id] = best;
    out.rows.push({ circuit: c, spaces: best, legs, va, volts: circuitVolts(model, c), wire: circuitWire(model, c), amps: va / circuitVolts(model, c) });
  };
  multi.forEach(place); single.forEach(place);
  out.rows.sort((a, b) => a.spaces[0] - b.spaces[0]);
  out.used = Object.keys(taken).length;
  out.totalVA = out.rows.reduce((t, r) => t + r.va, 0);
  out.free = N - out.used;
  out.legAmps = {}; Object.keys(out.legs).forEach((l) => { out.legAmps[l] = out.legs[l] / sys.ln; });
  const maxLeg = Math.max(0, ...Object.values(out.legAmps)), minLeg = Math.min(...Object.values(out.legAmps));
  out.imbalancePct = maxLeg > 0 ? Math.round(((maxLeg - minLeg) / maxLeg) * 100) : 0;
  if (out.unplaced.length) out.warnings.push({ level: 'bad', code: 'spaces', text: panel.name + ' is out of spaces: ' + out.unplaced.length + ' breaker(s) do not fit in ' + N + ' spaces.' });
  else if (out.free <= 2 && N > 0) out.warnings.push({ level: 'warn', code: 'spaces-low', text: panel.name + ' has ' + out.free + ' space(s) left.' });
  if (maxLeg > panel.amps) out.warnings.push({ level: 'bad', code: 'overload', text: panel.name + ' is overloaded: ' + Math.round(maxLeg) + ' A on one leg (connected load) over its ' + panel.amps + ' A rating.' });
  else if (maxLeg > 0.8 * panel.amps) out.warnings.push({ level: 'warn', code: 'overload-80', text: panel.name + ' carries ' + Math.round(maxLeg) + ' A on one leg (connected load), over 80 % of ' + panel.amps + ' A.' });
  return out;
}
/** the grid as printed: row r → [left space 2r-1, right space 2r] */
export function scheduleGrid(sch) {
  const N = sch.panel ? sch.panel.spaces : 0, at = {};
  sch.rows.forEach((r) => r.spaces.forEach((s, k) => { at[s] = { row: r, first: k === 0, k }; }));
  const sys = systemOf(sch.panel), grid = [];
  for (let r = 1; r <= N / 2; r++) grid.push({ row: r, leg: sys.legs[(r - 1) % sys.legs.length], left: { space: 2 * r - 1, at: at[2 * r - 1] || null }, right: { space: 2 * r, at: at[2 * r] || null } });
  return grid;
}

/* ------------------------------------------------------------------ warnings */
export function deviceRoom(d, rooms) { const r = roomAt(d.pos, d.levelId, rooms); return r ? r : (d.room ? { name: d.room, kind: roomKind(d.room) } : null); }
export function circuitWarnings(model, c, rooms) {
  const W = [], volts = circuitVolts(model, c), va = circuitVA(model, c), cap = c.amps * volts;
  const devs = c.deviceIds.map((id) => byId(model.devices, id)).filter(Boolean);
  const name = c.desc || ('Circuit ' + c.amps + ' A');
  const cont = c.continuous || devs.some((d) => DEVICE_TYPES[d.type].cont);
  if (va > cap) W.push({ level: 'bad', code: 'over', text: name + ': ' + Math.round(va) + ' VA is over the breaker (' + c.amps + ' A × ' + volts + ' V = ' + cap + ' VA).' });
  else if (cont && va > 0.8 * cap) W.push({ level: 'warn', code: 'cont80', text: name + ': continuous load ' + Math.round(va) + ' VA is over 80 % of ' + cap + ' VA (size it at 125 %).' });
  if ((c.amps === 15 || c.amps === 20) && (c.kind === 'general' || c.kind === 'bath' || c.kind === 'laundry')) {
    const general = devs.filter((d) => DEVICE_TYPES[d.type].rec || DEVICE_TYPES[d.type].light);
    const typical = c.amps === 15 ? 8 : 10;
    if (general.length > typical) W.push({ level: 'warn', code: 'count', text: name + ': ' + general.length + ' outlets — more than the typical ' + typical + ' on a ' + c.amps + ' A general circuit (a guide, not a code rule).' });
  }
  devs.forEach((d) => {
    const T = DEVICE_TYPES[d.type];
    if (c.poles === 1 && T.volts === 240) W.push({ level: 'bad', code: 'volts', text: name + ': ' + T.label + ' needs 240 V (a 2-pole breaker).' });
    if (T.minAmps && c.amps < T.minAmps) W.push({ level: 'warn', code: 'small', text: name + ': ' + T.label + ' usually needs at least ' + T.minAmps + ' A.' });
  });
  /* GFCI — NEC 210.8(A): receptacles in kitchens, baths, laundry, garages, outdoors, unfinished basements */
  let fed = c.protection === 'GFCI' || c.protection === 'DF';
  devs.forEach((d) => {
    const T = DEVICE_TYPES[d.type], r = deviceRoom(d, rooms);
    if (T.gfci) fed = true;           /* a GFCI receptacle protects itself and the ones after it on the run */
    if (T.rec && T.volts === 120 && r && GFCI_ROOMS[r.kind] && !fed)
      W.push({ level: 'bad', code: 'gfci', device: d.id, text: name + ': the receptacle in the ' + r.name + ' needs GFCI protection (NEC 210.8) — use a GFCI breaker or a GFCI receptacle ahead of it.' });
  });
  /* AFCI — NEC 210.12(A): 120 V 15/20 A circuits feeding outlets in living areas, bedrooms, kitchens, laundry, halls */
  if (c.poles === 1 && (c.amps === 15 || c.amps === 20) && (model.settings.occupancy !== 'commercial')) {
    const afciOk = c.protection === 'AFCI' || c.protection === 'DF' || (devs[0] && DEVICE_TYPES[devs[0].type].afci);
    const where = devs.map((d) => deviceRoom(d, rooms)).filter((r) => r && AFCI_ROOMS[r.kind]);
    if (!afciOk && where.length) W.push({ level: 'warn', code: 'afci', text: name + ': feeds the ' + [...new Set(where.map((r) => r.name))].join(', ') + ' — NEC 210.12 asks for AFCI (an AFCI or dual-function breaker).' });
  }
  if (c.kind === 'sa') {
    if (c.amps !== 20) W.push({ level: 'bad', code: 'sa20', text: name + ': small-appliance circuits are 20 A (NEC 210.11(C)(1)).' });
    const out = devs.filter((d) => { const r = deviceRoom(d, rooms); return !r || !SA_ROOMS[r.kind]; });
    if (out.length) W.push({ level: 'warn', code: 'sa-only', text: name + ': a small-appliance circuit serves only kitchen / dining receptacles (NEC 210.52(B)(2)); ' + out.length + ' outlet(s) are elsewhere.' });
  }
  devs.forEach((d) => {
    const r = deviceRoom(d, rooms), T = DEVICE_TYPES[d.type];
    if (r && T.rec && T.volts === 120 && (r.kind === 'bath' || r.kind === 'laundry') && c.amps < 20) W.push({ level: 'warn', code: r.kind + '20', text: name + ': ' + r.name + ' receptacles need a 20 A circuit (NEC 210.11(C)).' });
  });
  if (devs.filter((d) => DEVICE_TYPES[d.type].dedicated).length > 1) W.push({ level: 'warn', code: 'dedicated', text: name + ': more than one appliance point on one circuit — appliance points are usually on their own circuit.' });
  return W;
}
export function allWarnings(model, rooms) {
  const W = [];
  (model.circuits || []).forEach((c) => circuitWarnings(model, c, rooms).forEach((w) => W.push(Object.assign({ circuit: c.id }, w))));
  (model.panels || []).forEach((p) => schedule(model, p.id).warnings.forEach((w) => W.push(Object.assign({ panel: p.id }, w))));
  /* the two 20 A small-appliance circuits — NEC 210.11(C)(1) */
  const kitchen = (rooms || []).some((r) => r.kind === 'kitchen') || (model.devices || []).some((d) => { const r = deviceRoom(d, rooms); return r && r.kind === 'kitchen'; });
  if (kitchen && model.settings.occupancy !== 'commercial') {
    const sa = (model.circuits || []).filter((c) => c.kind === 'sa' && c.amps === 20).length;
    if (sa < 2) W.push({ level: 'bad', code: 'sa2', text: 'The kitchen needs at least two 20 A small-appliance circuits (NEC 210.11(C)(1)); ' + sa + ' drawn.' });
  }
  const loose = (model.devices || []).filter((d) => DEVICE_TYPES[d.type].va > 0 && !circuitOf(model, d.id));
  if (loose.length) W.push({ level: 'warn', code: 'unassigned', text: loose.length + ' device(s) are not on a circuit yet.' });
  (model.panels || []).filter((p) => p.kind === 'sub').forEach((p) => {
    const f = (model.circuits || []).find((c) => c.kind === 'feeder' && c.feeds === p.id);
    if (!f) W.push({ level: 'warn', code: 'feed', text: p.name + ' is not fed from a breaker in another panel yet.' });
  });
  return W;
}

/* ------------------------------------------------------------------ service and panel sizing (NEC Article 220) */
export function nextSize(amps, list) { return (list || PANEL_AMPS).find((a) => a >= amps - 1e-9) || null; }
/** the dwelling inputs from the model: living area from the rooms (garages / porches / unfinished left out), appliances from points */
export function dwellingInputs(model, rooms) {
  const living = (rooms || []).filter((r) => !NOT_LIVING[r.kind]);
  const sqft = living.reduce((t, r) => t + r.sqft, 0);
  const pick = (k) => (model.devices || []).filter((d) => DEVICE_TYPES[d.type].calc === k).map((d) => ({ id: d.id, label: DEVICE_TYPES[d.type].label, va: +d.va || 0 }));
  const sa = (model.circuits || []).filter((c) => c.kind === 'sa').length;
  const laundry = (model.circuits || []).filter((c) => c.kind === 'laundry').length;
  return { sqft, rooms: living.map((r) => ({ name: r.name, sqft: r.sqft })), saCircuits: Math.max(2, sa), laundryCircuits: Math.max(1, laundry),
    fixed: pick('fixed'), ranges: pick('range'), dryers: pick('dryer'), heat: pick('heat'), cool: pick('cool'), ev: pick('ev') };
}
const r0 = (v) => Math.round(v);
/** NEC 220 Part III standard method for a dwelling. Returns every step so the page can show the working. */
export function dwellingStandard(inp, volts) {
  volts = volts || 240; const steps = [];
  const gl = inp.sqft * 3, sa = 1500 * inp.saCircuits, ld = 1500 * inp.laundryCircuits, sub = gl + sa + ld;
  steps.push({ ref: '220.14(J) / 220.41', what: 'General lighting: ' + r0(inp.sqft) + ' sq ft × 3 VA', va: gl });
  steps.push({ ref: '220.52(A)', what: 'Small-appliance circuits: ' + inp.saCircuits + ' × 1,500 VA', va: sa });
  steps.push({ ref: '220.52(B)', what: 'Laundry circuit: ' + inp.laundryCircuits + ' × 1,500 VA', va: ld });
  const first = Math.min(sub, 3000), next = Math.min(Math.max(sub - 3000, 0), 117000), rest = Math.max(sub - 120000, 0);
  const glD = first + next * 0.35 + rest * 0.25;
  steps.push({ ref: 'Table 220.42 (220.45 in NEC 2023)', what: 'Demand on ' + r0(sub) + ' VA: first 3,000 at 100 % + ' + r0(next) + ' at 35 %' + (rest ? ' + ' + r0(rest) + ' at 25 %' : ''), va: glD, demand: true });
  const fx = inp.fixed.reduce((t, a) => t + a.va, 0), fxD = inp.fixed.length >= 4 ? fx * 0.75 : fx;
  steps.push({ ref: '220.53', what: 'Fixed appliances: ' + inp.fixed.length + ' (' + r0(fx) + ' VA)' + (inp.fixed.length >= 4 ? ' × 75 % (4 or more)' : ' at 100 %'), va: fxD, demand: true });
  const dr = inp.dryers.reduce((t, a) => t + Math.max(5000, a.va), 0), dn = inp.dryers.length;
  const DRY = [1, 1, 1, 1, 1, 0.85, 0.75, 0.65, 0.6, 0.55, 0.5];
  const drD = dr * (DRY[Math.min(dn, 10)] || 0.5);
  steps.push({ ref: '220.54', what: 'Dryer(s): ' + dn + ' at the larger of 5,000 VA or nameplate', va: drD, demand: true });
  const rgD = rangeDemand(inp.ranges.map((a) => a.va));
  steps.push({ ref: 'Table 220.55', what: 'Range(s): ' + inp.ranges.length + (inp.ranges.length ? ' (' + inp.ranges.map((a) => r0(a.va)).join(' + ') + ' VA)' : ''), va: rgD, demand: true });
  const heat = inp.heat.reduce((t, a) => t + a.va, 0), cool = inp.cool.reduce((t, a) => t + a.va, 0), hv = Math.max(heat, cool);
  steps.push({ ref: '220.60', what: 'Heating ' + r0(heat) + ' VA or cooling ' + r0(cool) + ' VA, the larger', va: hv, demand: true });
  const ev = inp.ev.reduce((t, a) => t + Math.max(7200, a.va), 0);
  if (inp.ev.length) steps.push({ ref: '220.57', what: 'EV charger(s): larger of 7,200 VA or nameplate', va: ev, demand: true });
  const total = glD + fxD + drD + rgD + hv + ev;
  return finish(steps, total, volts, 'NEC 220 standard method (dwelling)');
}
/** Table 220.55 Column C for ranges up to 12 kW (+5 % per kW over 12 for each range); counts beyond 3 approximated */
export function rangeDemand(list) {
  const n = list.length; if (!n) return 0;
  const C = [0, 8000, 11000, 14000, 17000, 20000, 21000, 22000, 23000, 24000, 25000, 26000, 27000, 28000, 29000, 30000];
  const avgKw = Math.max(12, list.reduce((t, v) => t + Math.max(12000, v), 0) / n / 1000);
  const base = C[Math.min(n, 15)] || 15000 + n * 1000;
  return base * (1 + 0.05 * Math.max(0, Math.ceil(avgKw - 12 - 1e-9)));
}
/** NEC 220.82 optional method for a dwelling (service 100 A or more) */
export function dwellingOptional(inp, volts) {
  volts = volts || 240; const steps = [];
  const gl = inp.sqft * 3, sa = 1500 * inp.saCircuits, ld = 1500 * inp.laundryCircuits;
  const apps = [].concat(inp.fixed, inp.ranges, inp.dryers, inp.ev).reduce((t, a) => t + a.va, 0);
  steps.push({ ref: '220.82(B)(1)', what: 'General lighting: ' + r0(inp.sqft) + ' sq ft × 3 VA', va: gl });
  steps.push({ ref: '220.82(B)(2)', what: 'Small-appliance + laundry: ' + (inp.saCircuits + inp.laundryCircuits) + ' × 1,500 VA', va: sa + ld });
  steps.push({ ref: '220.82(B)(3)', what: 'Appliances at nameplate (fixed, ranges, dryers, EV)', va: apps });
  const gen = gl + sa + ld + apps, gD = Math.min(gen, 10000) + Math.max(gen - 10000, 0) * 0.4;
  steps.push({ ref: '220.82(B)', what: 'Demand on ' + r0(gen) + ' VA: first 10,000 at 100 % + ' + r0(Math.max(gen - 10000, 0)) + ' at 40 %', va: gD, demand: true });
  const heat = inp.heat.reduce((t, a) => t + a.va, 0), cool = inp.cool.reduce((t, a) => t + a.va, 0), hv = Math.max(cool, heat * 0.65);
  steps.push({ ref: '220.82(C)', what: 'Cooling ' + r0(cool) + ' VA at 100 % or electric heat ' + r0(heat) + ' VA at 65 %, the larger', va: hv, demand: true });
  return finish(steps, gD + hv, volts, 'NEC 220.82 optional method (dwelling)');
}
/** commercial: connected load with simple demand — lighting 125 % continuous, receptacles 10 kVA at 100 % + rest at 50 % (220.44), the rest at a set % */
export function commercialLoad(model, panelSystem) {
  const sys = SYSTEMS[panelSystem] || SYSTEMS['208Y/120-3'], steps = [];
  const sum = (f) => (model.devices || []).filter(f).reduce((t, d) => t + (+d.va || 0), 0);
  const light = sum((d) => DEVICE_TYPES[d.type].light), rec = sum((d) => DEVICE_TYPES[d.type].rec && !DEVICE_TYPES[d.type].dedicated);
  const other = sum((d) => !DEVICE_TYPES[d.type].light && !(DEVICE_TYPES[d.type].rec && !DEVICE_TYPES[d.type].dedicated));
  const pct = Math.max(0, Math.min(100, +((model.settings && model.settings.demandPct) || 100)));
  steps.push({ ref: '210.20 / 215.3', what: 'Lighting ' + r0(light) + ' VA × 125 % (continuous)', va: light * 1.25 });
  const recD = Math.min(rec, 10000) + Math.max(rec - 10000, 0) * 0.5;
  steps.push({ ref: '220.44', what: 'Receptacles ' + r0(rec) + ' VA: first 10,000 at 100 % + rest at 50 %', va: recD });
  steps.push({ ref: 'connected', what: 'Equipment and appliance points ' + r0(other) + ' VA at ' + pct + ' %', va: other * pct / 100 });
  const total = light * 1.25 + recD + other * pct / 100;
  return finish(steps, total, sys.ll, 'Commercial connected load with demand (' + sys.label + ')', sys.phases);
}
function finish(steps, total, volts, title, phases) {
  const amps = phases === 3 ? total / (volts * Math.sqrt(3)) : total / volts;
  const size = nextSize(Math.max(amps, phases === 3 ? 0 : 100));
  return { title, steps: steps.map((s) => Object.assign({}, s, { va: Math.round(s.va) })), totalVA: Math.round(total), volts, phases: phases || 1,
    amps: Math.round(amps * 10) / 10, service: size, panel: size, note: (phases === 3 ? 'VA ÷ (' + volts + ' V × √3)' : 'VA ÷ ' + volts + ' V') + (phases === 3 ? '' : '; 100 A is the least for a one-family dwelling (NEC 230.79(C))'),
    disclaimer: DISCLAIMER };
}
export function loadCalc(model, rooms) {
  const occ = (model.settings && model.settings.occupancy) || 'residential';
  if (occ === 'commercial') { const p = (model.panels || []).find((x) => x.kind === 'main') || model.panels[0]; return commercialLoad(model, p ? p.system : '208Y/120-3'); }
  const inp = dwellingInputs(model, rooms);
  const r = model.settings.method === 'optional' ? dwellingOptional(inp) : dwellingStandard(inp);
  r.inputs = inp; return r;
}

/* ------------------------------------------------------------------ quantities (no prices, ever) */
export function breakerLabel(c) { return c.amps + ' A ' + c.poles + '-pole ' + (c.protection === 'std' ? 'breaker' : PROTECTION[c.protection] + ' breaker'); }
export function panelLabel(p) { const s = systemOf(p); return p.amps + ' A ' + s.label + ' ' + p.spaces + '-space ' + (p.main === 'lug' ? 'main-lug' : 'main-breaker') + ' ' + (p.kind === 'sub' ? 'subpanel' : 'panel'); }
/** everything drawn → counts and lengths. Wire: the measured run of each circuit + the allowance %, by cable / conductor */
export function quantities(model, geo) {
  const allow = Math.max(0, +((model.settings && model.settings.allowancePct) != null ? model.settings.allowancePct : 10));
  const lines = []; const add = (group, key, desc, qty, unit) => { const l = lines.find((x) => x.key === key); if (l) l.qty += qty; else lines.push({ group, key, desc, qty, unit }); };
  (model.panels || []).forEach((p) => add('Panels', 'panel:' + panelLabel(p), panelLabel(p), 1, 'EA'));
  (model.devices || []).forEach((d) => add('Devices', 'device:' + d.type, DEVICE_TYPES[d.type].label, 1, 'EA'));
  const wire = {};
  (model.circuits || []).forEach((c) => {
    add('Breakers', 'breaker:' + breakerLabel(c), breakerLabel(c), c.poles > 1 ? 1 : 1, 'EA');
    const run = runPath(model, c, geo), ft = feet(run.lengthM); if (!(ft > 0)) return;
    const w = circuitWire(model, c);
    if (w.type === 'THHN') {
      const k1 = '#' + w.awg + ' THHN'; wire[k1] = (wire[k1] || 0) + ft * w.current;
      const k2 = '#' + w.ground + ' THHN (ground)'; wire[k2] = (wire[k2] || 0) + ft;
      wire['Conduit (EMT, size per fill)'] = (wire['Conduit (EMT, size per fill)'] || 0) + ft;
    } else { wire[w.cable] = (wire[w.cable] || 0) + ft; }
  });
  Object.keys(wire).sort().forEach((k) => add('Wire', 'wire:' + k, k, Math.ceil(wire[k] * (1 + allow / 100)), 'LF'));
  const order = { Panels: 0, Breakers: 1, Devices: 2, Wire: 3 };
  lines.sort((a, b) => order[a.group] - order[b.group] || a.desc.localeCompare(b.desc));
  return { lines, allowancePct: allow, measuredFt: Object.fromEntries(Object.keys(wire).map((k) => [k, Math.round(wire[k] * 10) / 10])) };
}
/** the "Send to estimate" payload: quantities and units only — the estimate's own price book prices them */
export function handoff(model, geo, at, by) {
  const q = quantities(model, geo);
  return { v: 1, trade: 'Electrical', at: at || new Date().toISOString(), by: by || '', allowancePct: q.allowancePct,
    lines: q.lines.map((l) => ({ key: l.key, desc: l.desc, qty: l.qty, unit: l.unit, group: l.group, cat: 'Electrical' })) };
}
