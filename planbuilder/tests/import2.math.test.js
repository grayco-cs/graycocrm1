// node planbuilder/tests/import2.math.test.js — no browser: project types, build standards, plan text
// (schedules and notes) over the standards, DXF door swings / angled walls / dimension units.
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseDXF, planFromDXF, dxfScale, dxfDimensionUnits, normalizePlan, applyImport } from '../js/planimport.js';
import { fromTemplate, normalize, projectType, isCommercial, isRestoration, addWall, addOpening, addRoom, swingDoorsIntoRooms, newLevel, rectPts } from '../js/model.js';
import { DEFAULT_CATALOG } from '../js/catalog.js';
import { applyStandards, defaultStandards, roomKind, sourceOf } from '../js/standards.js';
import { readPlanText, applyPlanSpec, matchProduct } from '../js/planspec.js';
import { computeTakeoff } from '../js/takeoff.js';
import { parseFtIn } from '../js/geom.js';
import { structureType } from '../js/systems.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let n = 0;
const t = (name, fn) => { fn(); n++; };
const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const cat = () => DEFAULT_CATALOG.map(p => ({ ...p }));
const M = { addWall, addOpening, addRoom, swingDoorsIntoRooms };

t('project types: old values still open, groups behave', () => {
  assert.equal(projectType('insurance'), 'water'); assert.equal(projectType('custom'), 'newhome');
  assert.equal(projectType('remodel'), 'remodel'); assert.equal(projectType('commercial'), 'commercial');
  assert.equal(normalize({ name: 'old', type: 'insurance', levels: [] }).type, 'water');
  assert.ok(isCommercial('commercial-new') && isCommercial('commercial') && !isCommercial('newhome'));
  assert.ok(isRestoration('fire') && isRestoration('water') && !isRestoration('kitchenbath'));
  assert.equal(structureType({ type: 'commercial-new', settings: {} }), 'steel');
  assert.equal(structureType({ type: 'commercial', settings: {} }), 'steel');
  assert.equal(structureType({ type: 'addition', settings: {} }), 'wood');
  assert.equal(fromTemplate('waterdmg', DEFAULT_CATALOG).type, 'water');
  assert.equal(fromTemplate('kitchen', DEFAULT_CATALOG).type, 'kitchenbath');
  const w = fromTemplate('waterdmg', DEFAULT_CATALOG).levels[0].rooms.filter(r => r.damaged).map(r => r.name).sort();
  assert.deepEqual(w, ['Hall bath', 'Kitchen']);
});

t('DXF: angled wall, door swings from ARC and a bulged polyline, column, dimensions give the units', () => {
  const dxf = parseDXF(fs.readFileSync(path.join(here, 'fixtures/plan-angled.dxf'), 'utf8'));
  assert.equal(dxf.units, 0);
  assert.equal(dxf.arcs.length, 2); assert.equal(dxf.circles.length, 1); assert.equal(dxf.dims.length, 2);
  const du = dxfDimensionUnits(dxf, parseFtIn);
  assert.equal(du.units, 1); assert.equal(du.agree, 2);
  const plan = normalizePlan(planFromDXF(dxf, dxfScale(du.units)));
  const angled = plan.walls.filter(w => Math.abs(w.a.x - w.b.x) > 1 && Math.abs(w.a.y - w.b.y) > 1);
  assert.equal(angled.length, 1, 'one 45° wall'); near(Math.hypot(angled[0].b.x - angled[0].a.x, angled[0].b.y - angled[0].a.y), Math.SQRT2 * 6, 0.3);
  assert.equal(plan.swings, 2);
  const doors = plan.openings.filter(o => o.type === 'door');
  assert.equal(doors.length, 2); assert.ok(doors.every(d => d.arc));
  assert.deepEqual(doors.map(d => d.width).sort(), [2 + 8 / 12, 3].map(x => Math.round(x * 12) / 12).sort());
  assert.equal(plan.columns, 1);
  assert.deepEqual(plan.rooms.map(r => r.name).sort(), ['Bedroom', 'Living']);
  const L = newLevel('L', 9, 0), r = applyImport(L, plan, { extThick: 0.5, intThick: 0.375 }, M, { door: DEFAULT_CATALOG[0], window: null }, {});
  assert.equal(r.doors, 2);
  near(plan.rooms.reduce((a, x) => a + x.area, 0), 36 * 24 - 18, 10);   // to wall centerlines, less the cut corner
});

t('residential standards on a new room and door', () => {
  const C = cat(), p = fromTemplate('blank', C); p.type = 'newhome';
  const L = p.levels[0];
  const b = rectPts(0, 0, 12, 12); b.forEach((a, i) => addWall(L, a, b[(i + 1) % 4], { exterior: true, thickness: 0.5 }));
  addWall(L, { x: 8, y: 0 }, { x: 8, y: 12 }, { thickness: 0.375 });
  const bed = addRoom(L, rectPts(0, 0, 8, 12), { name: 'Bedroom 2' }), clo = addRoom(L, rectPts(8, 0, 4, 12), { name: 'Closet' });
  const d = addOpening(L, L.walls[4], 0.5, C.find(x => x.id === 'dr-int-6p'));
  const e = addOpening(L, L.walls[2], 0.5, C.find(x => x.id === 'dr-int-6p'));
  applyStandards(p, C, defaultStandards(), { only: 'all' });
  assert.equal(bed.floorId, 'flr-carpet'); assert.equal(clo.floorId, 'flr-carpet'); assert.equal(bed.wallFinishId, 'pnt-sheen-eggshell');
  assert.equal(d.productId, 'dr-int-2-4', 'closet door is a 2/4'); near(d.width, 2.33, 0.02);
  assert.equal(e.productId, 'dr-ext-steel', 'outside door is the steel entry');
  assert.equal(p.settings.baseboardId, 'trm-base'); assert.equal(p.settings.drywallId, 'dw-half'); assert.equal(p.settings.ceilingFinishId, 'pnt-ceiling'); assert.equal(p.settings.casingId, 'trm-casing-214');
  assert.equal(sourceOf(bed, 'floor', bed.floorId), 'std');
  const T = computeTakeoff(p, C);
  assert.ok(T.lines.some(l => l.productId === 'trm-casing-214'), 'casing priced');
  assert.ok(T.needsPrice.some(x => x.productId === 'trm-casing-214' && x.labor), 'casing flagged: labor price needed');
  assert.ok(T.warnings.some(w => /Labor price needed/.test(w)));
  assert.equal(roomKind('Primary bath'), 'bath'); assert.equal(roomKind("Men's RR"), 'restroom');
});

t('commercial standards', () => {
  const C = cat(), p = fromTemplate('office4056', C);
  assert.equal(p.type, 'commercial');
  applyStandards(p, C, defaultStandards(), { only: 'all' });
  const L = p.levels[0], room = n => L.rooms.find(r => r.name === n);
  assert.equal(room('Office 1').floorId, 'flr-lvt-comm'); assert.equal(room("Men's RR").floorId, 'flr-tile-porc');
  assert.equal(room('Office 1').ceilingId, 'cm-act-2x4'); assert.equal(room('Office 1').height, 9);
  assert.equal(p.settings.baseboardId, 'cm-base-rubber4'); assert.equal(p.settings.drywallId, 'dw-5-8x'); assert.equal(p.settings.framingId, 'cm-mstud-358');
  const doors = L.openings.filter(o => o.type === 'door'), ids = doors.map(o => o.productId);
  assert.ok(ids.includes('dr-sf-storefront'), 'storefront at the lobby entry');
  assert.equal(ids.filter(x => x === 'cm-door-scw-hm').length, doors.filter(o => !L.walls.find(w => w.id === o.wallId).exterior).length, 'inside doors solid core in HM frames');
  assert.ok(L.items.filter(i => i.productId === 'cm-ada-wc').length >= 2);
  const T = computeTakeoff(p, C);
  assert.ok(T.lines.some(l => l.productId === 'cm-mstud-358'));
});

t('plan text beats the standards; unknown text makes a flagged unpriced item', () => {
  const C = cat(), p = fromTemplate('office4056', C), L = p.levels[0];
  L.rooms.forEach(r => { delete r.std; }); L.openings.forEach(o => { delete o.std; });
  const T = [], row = (y, cells) => cells.forEach(([x, s]) => T.push({ x, y, text: s }));
  row(0, [[0, 'ROOM FINISH SCHEDULE']]);
  row(10, [[0, 'ROOM'], [80, 'FLOOR'], [140, 'BASE'], [190, 'WALLS'], [240, 'CEILING']]);
  row(20, [[0, 'LOBBY'], [80, 'PORCELAIN TILE'], [140, 'RB'], [190, 'PAINT'], [240, 'ACT 2x4']]);
  row(30, [[0, 'CONFERENCE ROOM'], [80, 'CARPET TILE'], [140, '4" RB'], [190, 'PAINT'], [240, 'ACT']]);
  row(40, [[0, 'KITCHEN / BREAKROOM'], [80, 'SHEET VINYL'], [140, 'RB'], [190, 'FRP'], [240, 'GYP BD']]);
  row(80, [[0, 'DOOR SCHEDULE']]); row(90, [[0, 'MARK'], [40, 'SIZE'], [100, 'TYPE']]); row(100, [[0, '1'], [40, "3'-0\" x 7'-0\""], [100, 'BIRCH SOLID CORE']]);
  row(140, [[0, 'GENERAL NOTES: 1. ALL GYP BD 5/8" TYPE X.']]);
  const spec = readPlanText(T, 4);
  assert.equal(spec.rooms.length, 3); assert.equal(spec.doors.length, 1); assert.ok(spec.notes.drywall);
  const res = applyPlanSpec(p, L, spec, C, []);
  const cnt = applyStandards(p, C, defaultStandards(), {});
  const room = n => L.rooms.find(r => r.name === n);
  assert.equal(room('Lobby').floorId, 'flr-tile-porc', 'schedule floor, not the LVT standard');
  assert.equal(sourceOf(room('Lobby'), 'floor', room('Lobby').floorId), 'plan');
  assert.equal(room('Conference room').floorId, 'flr-carpet-commercial-carpet-tile-charcoal');
  assert.equal(room('Office 1').floorId, 'flr-lvt-comm', 'not in the schedule: the standard');
  assert.equal(room('Kitchen / breakroom').wallFinishId, 'wc-frp');
  const sv = C.find(x => x.id === room('Kitchen / breakroom').floorId);
  assert.ok(sv.fromPlans && sv.price === 0 && sv.labor === 0 && /Sheet Vinyl/.test(sv.name), 'SHEET VINYL became a flagged item');
  assert.deepEqual(res.made.map(x => x.name), ['Sheet Vinyl']);
  const inside = L.openings.filter(o => o.type === 'door' && !L.walls.find(w => w.id === o.wallId).exterior);
  assert.ok(inside.every(o => o.productId === 'cm-door-scw-hm' && o.plan && o.plan.product), 'one-type door schedule on every inside door');
  assert.equal(p.settings.drywallId, 'dw-5-8x');
  assert.ok(cnt.plan > 0 && cnt.std > 0);
  const TT = computeTakeoff(p, C);
  assert.ok(TT.needsPrice.some(x => x.fromPlans && x.price), 'plan item listed as price needed');
  assert.equal(matchProduct('Quartz countertop', 'floor', C), null);
});

console.log(`PlanBuilder import + standards math: ${n} tests passed`);
