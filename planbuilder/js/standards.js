// Build standards: the materials every room, wall, door and window gets unless the plans say otherwise.
// Two sets, Residential and Commercial (picked by the job type). Every value is a catalog product id, so
// how a product looks and what it costs always comes from the catalog. The owner edits them in
// 📦 Catalog → 📐 Build standards (kept in this browser with the catalog).
//
// Each piece remembers what set it: o.std = { floor: id, ... } (filled by the standards) and
// o.plan = { floor: id, ... } (read from the plans). A field that matches neither was picked by hand.
// sourceOf() turns that into the small "from plans / standard / picked" tag.

import { buildingKind, floorGuess, pickedFloor } from './model.js';
export { pickedFloor };
import { findProduct } from './catalog.js';
import { polyArea } from './geom.js';

// slot: [label, which products fit, residential default, commercial default]
export const SLOTS = [
  ['baseboard', 'Base', p => p.kind === 'wall' && (p.category === 'trim' || /base/i.test(p.name)), 'trm-base', 'cm-base-rubber4'],
  ['casing', 'Door casing', p => p.kind === 'wall' && p.category === 'trim', 'trm-casing-214', ''],
  ['doorRoom', 'Inside door – rooms', p => p.kind === 'opening' && p.openingType === 'door', 'dr-int-6p', 'cm-door-scw-hm'],
  ['doorSmall', 'Inside door – closets & baths', p => p.kind === 'opening' && p.openingType === 'door', 'dr-int-2-4', 'cm-door-scw-hm'],
  ['doorEntry', 'Entry door', p => p.kind === 'opening' && p.openingType === 'door', 'dr-ext-steel', 'dr-sf-storefront'],
  ['doorExt', 'Other outside doors', p => p.kind === 'opening' && p.openingType === 'door', 'dr-ext-steel', 'dr-ext-steel'],
  ['window', 'Windows', p => p.kind === 'opening' && p.openingType === 'window', 'wn-sh-3050', 'wn-storefront'],
  ['drywall', 'Drywall (walls and ceilings)', p => p.kind === 'wall' && p.category === 'drywall', 'dw-half', 'dw-5-8x'],
  ['drywallFire', 'Drywall – garage to house', p => p.kind === 'wall' && p.category === 'drywall', 'dw-5-8x', 'dw-5-8x'],
  ['framing', 'Inside wall framing', p => p.kind === 'wall' && p.category === 'structure', '', 'cm-mstud-358'],
  ['paintWall', 'Wall paint', p => p.kind === 'wall' && p.category === 'paint', 'pnt-sheen-eggshell', 'pnt-sheen-eggshell'],
  ['paintCeiling', 'Ceiling paint', p => p.kind === 'wall' && p.category === 'paint', 'pnt-ceiling', ''],
  ['ceiling', 'Ceiling system', p => !!p.ceiling, '', 'cm-act-2x4'],
  ['floorBed', 'Floor – bedrooms & closets', p => p.kind === 'floor' && !p.ceiling, 'flr-carpet', 'flr-lvt-comm'],
  ['floorMain', 'Floor – living, kitchen, halls, offices', p => p.kind === 'floor' && !p.ceiling, 'flr-lvp-oak', 'flr-lvt-comm'],
  ['floorWet', 'Floor – baths, laundry, restrooms', p => p.kind === 'floor' && !p.ceiling, 'flr-lvp-oak', 'flr-tile-porc'],
  ['floorGarage', 'Floor – garage, shop, storage', p => p.kind === 'floor' && !p.ceiling, 'flr-sealed-conc', 'flr-sealed-conc'],
  ['cabBase', 'Kitchen base cabinets', p => p.kind === 'object' && p.objType === 'base', 'cab-shaker-white-base', 'cab-shaker-white-base'],
  ['cabWall', 'Kitchen wall cabinets', p => p.kind === 'object' && p.objType === 'upper', 'cab-shaker-white-wall', 'cab-shaker-white-wall'],
  ['counter', 'Countertops', p => p.kind === 'object' && (p.category === 'countertop' || /countertop/i.test(p.name)), 'ctr-quartz', 'ctr-quartz'],
  ['vanity', 'Vanity', p => p.kind === 'object', 'cab-vanity', 'cab-vanity'],
  ['toilet', 'Toilet', p => p.kind === 'object' && p.objType === 'toilet', 'pl-toilet', 'cm-ada-wc'],
  ['tub', 'Tub / shower', p => p.kind === 'object' && (p.objType === 'tub' || p.objType === 'shower'), 'pl-tub', ''],
  ['partition', 'Toilet partitions (restrooms with 2+ toilets)', p => p.kind === 'object', '', 'cm-partition'],
];
export const SLOT_NAMES = Object.fromEntries(SLOTS.map(s => [s[0], s[1]]));
export const CEILING_HEIGHT = { residential: 0, commercial: 9 };   // ACT at 9' (0 = the level's wall height)

export function defaultStandards() {
  const r = {}, c = {};
  SLOTS.forEach(([k, , , rd, cd]) => { r[k] = rd; c[k] = cd; });
  return { residential: r, commercial: c, ceilingHeight: { ...CEILING_HEIGHT } };
}
// Saved standards over the defaults (a slot added in a later version gets its default).
export function mergeStandards(saved) {
  const d = defaultStandards();
  if (!saved || typeof saved !== 'object') return d;
  return { residential: { ...d.residential, ...(saved.residential || {}) }, commercial: { ...d.commercial, ...(saved.commercial || {}) }, ceilingHeight: { ...d.ceilingHeight, ...(saved.ceilingHeight || {}) } };
}

// ---------- what kind of room is it (by its name) ----------
export function roomKind(name) {
  const n = String(name || '').toLowerCase();
  if (/rest ?room|toilet|\bwc\b|men'?s|women'?s|\brr\b|lavator/.test(n)) return 'restroom';
  if (/bath|powder|shower/.test(n)) return 'bath';
  if (/laundry|utility|mud/.test(n)) return 'laundry';
  if (/closet|\bclo\b|\bwic\b|w\.i\.c|pantry|linen/.test(n)) return 'closet';
  if (/bed|primary|master|guest|nursery|bunk/.test(n)) return 'bedroom';
  if (/kitchen|kitch|break ?room|breakroom/.test(n)) return 'kitchen';
  if (/garage|carport/.test(n)) return 'garage';
  if (/warehouse|shop|storage|stor\b|mech|elec|janitor|jan\b|server|it room/.test(n)) return 'storage';
  if (/hall|corridor|foyer|entry|vestibule|lobby|reception|stair/.test(n)) return 'hall';
  if (/office|conference|meeting|open|work|sales|retail|classroom/.test(n)) return 'office';
  return 'living';
}
const SMALL_DOOR_ROOMS = new Set(['closet', 'bath', 'laundry']);
const floorSlot = k => k === 'bedroom' || k === 'closet' ? 'floorBed' : (k === 'bath' || k === 'laundry' || k === 'restroom') ? 'floorWet' : (k === 'garage' || k === 'storage') ? 'floorGarage' : 'floorMain';

// Where a field's value came from: 'plan', 'std', 'picked' (by hand) or '' (nothing set).
export function sourceOf(o, field, value) {
  if (!value) return '';
  if (o.plan && o.plan[field] === value) return 'plan';
  if (o.std && o.std[field] === value) return 'std';
  return 'picked';
}
export const SOURCE_TAG = { plan: 'from plans', std: 'standard', picked: 'picked' };

// ---------- applying ----------
const pointIn = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
function roomsBeside(level, w, t) {
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, n = { x: -u.y, y: u.x };
  const c = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }, off = (w.thickness || 0.5) / 2 + 0.8;
  return [1, -1].map(sg => level.rooms.find(r => !r.outdoor && pointIn({ x: c.x + n.x * off * sg, y: c.y + n.y * off * sg }, r.points)) || null);
}
// The entry: an outside door into a lobby / reception / entry room, else the widest outside door.
function entryDoor(level) {
  const ext = level.openings.filter(o => o.type === 'door' && (level.walls.find(w => w.id === o.wallId) || {}).exterior && o.width < 7.5);
  if (!ext.length) return null;
  const into = ext.find(o => { const w = level.walls.find(x => x.id === o.wallId); return roomsBeside(level, w, o.t).some(r => r && /lobby|reception|entry|foyer|vestibule|sales|retail/i.test(r.name)); });
  return into || ext.slice().sort((a, b) => b.width - a.width)[0];
}

/* What model.js addRoom gives a new room. Anything else in a room was chosen by a person, a design or an estimate:
 * the usual materials do not go over it. A room made out of others (split, joined) says so with r.own until its first save. */
const AS_MADE = { floorId: 'flr-lvp-oak', wallFinishId: 'pnt-int-white' }, KEPT = Object.keys(AS_MADE);
export function keepMaterials(room, from) { KEPT.forEach(k => { room[k] = from[k]; }); room.own = KEPT.slice(); if (floorGuess(from)) room.looks = 1; return room; }   /* patch NOFLOOR: half of a floor nobody picked is not picked either */
/* two rooms made into one: the materials of the bigger one. Returns the line for the screen when the other one had different ones. */
export function joinMaterials(room, r1, r2) {
  const big = polyArea(r2.points) > polyArea(r1.points) ? r2 : r1; keepMaterials(room, big);
  return KEPT.some(k => (r1[k] || '') !== (r2[k] || '')) ? 'Floor and walls are from the bigger room. Change them if needed.' : '';
}

/**
 * Put the standard materials on a project (or only on pieces that have none yet).
 * opts.only: 'new' (pieces without o.std, the default) or 'all' (every piece; what came from the plans stays
 * unless opts.overPlans). opts.said: a person pressed it, so the usual floors count. opts.levels: limit to these levels. Returns { std, plan } counts of fields set.
 */
export function applyStandards(project, catalog, standards, opts = {}) {
  const kind = buildingKind(project.type), S = mergeStandards(standards)[kind];
  const has = id => !!id && !!findProduct(catalog, id);
  const pick = slot => has(S[slot]) ? S[slot] : '';
  const all = opts.only === 'all', count = { std: 0, plan: 0 };
  const set = (o, field, key, value) => {
    if (!o.std) o.std = {};
    const fromPlan = o.plan && o.plan[field];
    if (fromPlan && !opts.overPlans) { if (o[key] !== fromPlan) o[key] = fromPlan; count.plan++; return; }
    if (!all && AS_MADE[key] !== undefined && ((o.own || []).includes(key) || (o[key] && o[key] !== AS_MADE[key]))) { if (o[key] === value) o.std[field] = value; return; }   // chosen before its first save
    if (!value) return;
    o[key] = value; o.std[field] = value; count.std++;
  };
  const fresh = o => all || !o.std;
  const s = project.settings;
  if (opts.settings !== false) {
    // project-wide: drywall, ceiling paint, base, casing, framing
    if (!project.plan || !project.plan.drywall) { s.drywallId = pick('drywall') || s.drywallId; } else s.drywallId = project.plan.drywall;
    s.ceilingFinishId = pick('paintCeiling');
    s.baseboardId = (project.plan && project.plan.baseboard) || pick('baseboard');
    s.casingId = pick('casing');
    s.framingId = pick('framing');
  }
  const ceilH = (mergeStandards(standards).ceilingHeight || {})[kind] || 0;
  (opts.levels || project.levels).forEach(level => {
    level.rooms.forEach(r => {
      if (r.outdoor || !fresh(r)) return;
      const k = roomKind(r.name);
      const mine = !all && ((r.own || []).includes('floorId') || (r.floorId && r.floorId !== AS_MADE.floorId));   /* patch NOFLOOR: there before the first save = picked, unless it came from a room where nobody had */
      set(r, 'floor', 'floorId', pick(floorSlot(k)));
      if (r.looks && !all) r.std.floor = r.floorId; else if (mine || opts.said) r.std.ok = 1; delete r.looks;
      set(r, 'wall', 'wallFinishId', pick('paintWall'));
      if (kind === 'commercial' && k !== 'restroom' && k !== 'storage') set(r, 'ceiling', 'ceilingId', pick('ceiling'));
      if (kind === 'commercial' && ceilH && (level.height || 9) > ceilH && pick('ceiling') && !(r.plan && r.plan.height)) r.height = ceilH;   // a height from the plans (RCP) stays
      if (k === 'garage') { set(r, 'drywall', 'drywallId', pick('drywallFire')); r.baseboard = false; }
      if (r.plan && r.plan.base) set(r, 'base', 'baseboardId', r.plan.base);
      delete r.own;
    });
    // garage-to-house walls get the fire-rated drywall
    const garages = level.rooms.filter(r => roomKind(r.name) === 'garage');
    if (garages.length && pick('drywallFire')) level.walls.forEach(w => {
      if (w.exterior) return;
      const side = roomsBeside(level, w, 0.5);
      if (side.some(r => r && garages.includes(r)) && side.some(r => r && !garages.includes(r))) { w.finishIn = pick('drywallFire'); w.stdFire = true; }
    });
    const entry = entryDoor(level);
    level.openings.forEach(o => {
      if (!fresh(o)) return;
      const w = level.walls.find(x => x.id === o.wallId); if (!w) return;
      const cur = findProduct(catalog, o.productId);
      if (cur && /garage|patio|cased|storefront glazing/i.test(cur.name) && !all) { o.std = o.std || {}; return; }   // a chosen special opening stays
      let slot;
      if (o.type === 'window') slot = 'window';
      else if (w.exterior) slot = o === entry ? 'doorEntry' : 'doorExt';
      else slot = roomsBeside(level, w, o.t).some(r => r && SMALL_DOOR_ROOMS.has(roomKind(r.name))) ? 'doorSmall' : 'doorRoom';
      if (cur && /cased/i.test(cur.name) && slot.startsWith('door') && !w.exterior) { o.std = o.std || {}; return; }
      const id = pick(slot); if (!id && !(o.plan && o.plan.product)) { o.std = o.std || {}; return; }
      const before = o.productId;
      set(o, 'product', 'productId', id);
      // the door's size: the plan's width wins; otherwise the standard door's own size
      const p = findProduct(catalog, o.productId);
      if (p && o.productId !== before && !(o.plan && o.plan.width)) { if (p.w) o.width = p.w; if (p.h) o.height = p.h; if (p.sill != null) o.sill = p.sill; }
      if (p && p.openingType) o.type = p.openingType;
    });
    // fixtures and cabinets by what they are
    const toilets = new Map();
    level.items.forEach(it => {
      if (!fresh(it)) return;
      const p = findProduct(catalog, it.productId); if (!p) { it.std = {}; return; }
      const room = level.rooms.find(r => pointIn({ x: it.x, y: it.y }, r.points)), k = room ? roomKind(room.name) : '';
      let slot = '';
      if (p.objType === 'toilet') slot = 'toilet';
      else if (p.objType === 'tub') slot = 'tub';
      else if (/vanity/i.test(p.name)) slot = 'vanity';
      else if (k === 'kitchen' && p.objType === 'base' && !/island/i.test(p.name) && p.category === 'cabinet') slot = 'cabBase';
      else if (k === 'kitchen' && p.objType === 'upper') slot = 'cabWall';
      else if (/countertop/i.test(p.name)) slot = 'counter';
      if (slot === 'toilet' && room) toilets.set(room, (toilets.get(room) || 0) + 1);
      if (slot) set(it, 'product', 'productId', pick(slot)); else it.std = it.std || {};
    });
    // commercial restrooms with two or more toilets: one partition per toilet, as an estimate line for the room
    if (pick('partition')) toilets.forEach((n, room) => {
      if (roomKind(room.name) !== 'restroom') return;
      project.extraLines = (project.extraLines || []).filter(x => !(x.std && x.roomId === room.id));
      if (n >= 2) project.extraLines.push({ id: 'std-' + room.id, productId: pick('partition'), qty: n, roomId: room.id, note: 'Build standard: toilet partitions', std: true });
    });
  });
  return count;
}

// Products a standards set points at that are not in the catalog (shown on the standards screen).
export function missingProducts(standards, catalog) {
  const S = mergeStandards(standards), out = [];
  ['residential', 'commercial'].forEach(k => Object.entries(S[k]).forEach(([slot, id]) => { if (id && !findProduct(catalog, id)) out.push({ kind: k, slot, id }); }));
  return out;
}
