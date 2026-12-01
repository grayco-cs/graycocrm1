// node planbuilder/tests/water.test.js — no browser: water-damage math (quantities, readings, equipment-days, dry-by,
// room status, estimate lines with no labor and no made-up prices) and the Xactimate / MICA readers on the SYNTHETIC
// fixtures in tests/fixtures (made by make-water-fixtures.py; not real Xactimate or MICA files).
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fromTemplate, newProject, addRoom, rectPts, wallsForRoom, addOpening } from '../js/model.js';
import { DEFAULT_CATALOG } from '../js/catalog.js';
import { computeTakeoff } from '../js/takeoff.js';
import * as Wt from '../js/water.js';
import { readESX, parseXML, estimateFromXML, parseEstimatePdfText, zipEntries, actName } from '../js/xactimport.js';
import { readCSV, readXLSX, readReportText, tablesToDrying, guessColumns, toStamp, recognised, tableKind } from '../js/micaimport.js';

const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const rd = n => fs.readFileSync(path.join(FX, n));
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };
const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) < eps, `${msg || ''} ${a} ≈ ${b}`);

t('GPP from temperature and RH', () => {
  near(Wt.gpp(70, 50), 54.7, 0.8); near(Wt.gpp(80, 60), 92.2, 1); assert.equal(Wt.gpp('x', 50), null);
});
t('room edges, flood cuts less doors, wet floor and ceiling areas', () => {
  const p = newProject('t', 'water'), L = p.levels[0];
  const pts = rectPts(0, 0, 12, 10); const r = addRoom(L, pts, { name: 'Kitchen' }); wallsForRoom(L, pts, p.settings, true);
  const e = Wt.roomEdges(r);
  assert.deepEqual(e.map(x => x.side), ['North', 'East', 'South', 'West']);
  assert.ok(e[0].inward.y > 0, 'north edge points into the room');
  const south = L.walls.find(w => w.a.y === 10 && w.b.y === 10); addOpening(L, south, 0.5, { id: 'd', openingType: 'door', w: 3, h: 6.67, sill: 0 });
  Wt.roomWD(r, true).cuts = { 0: 2, 2: 2, 3: 4 };
  r.wd.floor.push(rectPts(0, 0, 6, 5)); r.wd.ceil.push(rectPts(0, 0, 4, 4));
  const q = Wt.damageQty(L, r);
  near(q.floorSF, 30); near(q.ceilSF, 16);
  assert.equal(q.cuts.length, 2);
  near(q.cuts[0].lf, 12 + 9); near(q.cuts[0].sf, 42);   // north 12 + south 12 less the 3' door, at 2 ft
  near(q.cuts[1].lf, 10); near(q.cuts[1].sf, 40);       // west at 4 ft
});
t('reading point status: wet → drying → dry, colors, worst of a room', () => {
  const pt = { material: 'drywall', goal: 12, readings: [{ t: '2026-11-26T09:00', v: 44 }, { t: '2026-11-27T09:00', v: 34 }, { t: '2026-11-28T09:00', v: 22 }, { t: '2026-11-29T09:00', v: 12 }] };
  assert.equal(Wt.pointState(pt, '2026-11-25').status, 'none');
  assert.equal(Wt.pointState(pt, '2026-11-26').status, 'wet');
  assert.equal(Wt.pointState(pt, '2026-11-27').status, 'wet');      // 10/32 of the way
  assert.equal(Wt.pointState(pt, '2026-11-28').status, 'drying');
  assert.equal(Wt.pointState(pt, '2026-11-29').status, 'dry');
  assert.equal(Wt.stateColor(Wt.pointState(pt, '2026-11-29')), '#2fa84f');
  assert.equal(Wt.stateColor(Wt.pointState(pt, '2026-11-26')), 'rgb(214,59,47)');
  assert.equal(Wt.goalOf({ material: 'concrete' }), 4);
  assert.equal(Wt.worstState([Wt.pointState(pt, '2026-11-29'), Wt.pointState(pt, '2026-11-28')]).status, 'drying');
});
t('equipment on a day and 24-hour periods to bill', () => {
  const e = { set: '2026-11-26T10:00', removed: '2026-11-29T09:00' };
  assert.equal(Wt.equipOn(e, '2026-11-25'), false); assert.equal(Wt.equipOn(e, '2026-11-26'), true); assert.equal(Wt.equipOn(e, '2026-11-28'), true); assert.equal(Wt.equipOn(e, '2026-11-29'), false);
  assert.equal(Wt.equipDays(e), 3);
  assert.equal(Wt.equipDays({ set: '2026-11-26T10:00', removed: '2026-11-29T11:00' }), 4);
  assert.equal(Wt.equipDays({ set: '2026-11-26T10:00', removed: '' }, '2026-11-28'), 3);
});
t('the drying sample: timeline, dry-by, room status, estimate lines (no labor, no invented prices)', () => {
  Wt.setToday('2026-12-01');
  try {
    const p = fromTemplate('waterdry', DEFAULT_CATALOG);
    const days = Wt.timeline(p); assert.equal(days.length, 5); assert.equal(days[4], '2026-12-01');
    const D = Wt.dryBy(p); assert.equal(D.points, 7); assert.equal(D.dry, 4); assert.equal(D.allDry, false); assert.ok(D.projected > '2026-12-01', D.projected);
    const D0 = Wt.dryBy(p, days[0]); assert.equal(D0.dry, 0);
    const L = p.levels[0], room = nm => L.rooms.find(r => r.name === nm);
    assert.equal(Wt.roomStatus(p, room('Kitchen'), days[4]), 'drying');
    assert.equal(Wt.roomStatus(p, room('Kitchen'), days[0]), 'wet');
    assert.equal(Wt.roomStatus(p, room('Hall'), days[4]), 'done');
    assert.equal(Wt.roomStatus(p, room('Living'), days[4]), 'none');
    const wd = p.extraLines.filter(x => x.wd);
    assert.ok(wd.some(x => x.wd.startsWith('floor|') && x.unit === 'SF'), 'wet floor line');
    assert.ok(wd.some(x => x.wd.startsWith('cut|') && x.unit === 'LF'), 'flood cut LF line');
    assert.ok(wd.some(x => x.wd.startsWith('cutsf|') && x.unit === 'SF'), 'flood cut SF line');
    const am = wd.find(x => x.wd === `eq|${room('Kitchen').id}|am`); assert.equal(am.qty, 15); assert.equal(am.units, 3);   // 3 air movers × 5 days
    wd.forEach(x => { assert.equal(x.labor, ''); assert.equal(x.price, ''); });
    const T = computeTakeoff(p, DEFAULT_CATALOG);
    const lines = T.lines.filter(l => l.extraId && wd.some(x => x.id === l.extraId));
    assert.equal(lines.length, wd.length);
    lines.forEach(l => { assert.equal(l.needPrice, true, l.name); assert.equal(l.laborTotal, 0); assert.equal(l.total, 0); });
    // a quantity a person changed is kept; a removed marking removes its line; price only from price memory
    const fl = wd.find(x => x.wd.startsWith('floor|' + room('Kitchen').id)); fl.qty = 100;
    p.water.codes.cut = 'WTR FCC';
    room('Hall').wd.floor = [];
    Wt.syncWaterLines(p, code => code === 'WTR FCC' ? { replace: 1.85 } : null, '2026-12-01');
    assert.equal(p.extraLines.find(x => x.id === fl.id).qty, 100);
    assert.ok(!p.extraLines.some(x => x.wd === `floor|${room('Hall').id}`));
    const cut = p.extraLines.find(x => x.wd && x.wd.startsWith('cut|')); assert.equal(cut.code, 'WTR FCC'); assert.equal(cut.price, '', 'existing lines are not repriced');
    room('Dining').wd = { floor: [], ceil: [], cuts: { 0: 2 } };
    Wt.syncWaterLines(p, code => code === 'WTR FCC' ? { replace: 1.85 } : null, '2026-12-01');
    const nc = p.extraLines.find(x => x.wd === `cut|${room('Dining').id}|2`); assert.equal(nc.price, 1.85); assert.equal(nc.labor, '');
    // turned off: left alone
    p.water.lines = false; const before = JSON.stringify(p.extraLines); room('Dining').wd.cuts = {}; Wt.syncWaterLines(p, null); assert.equal(JSON.stringify(p.extraLines), before);
  } finally { Wt.setToday(null); }
});
t('ESX: inner ZIP › XML read into rooms (with sizes) and line items', () => {
  const R = readESX(new Uint8Array(rd('xact-sample.esx')));
  assert.equal(R.ok, true); assert.equal(R.encrypted, false);
  assert.ok(R.entries.some(e => /XACTDOC\.ZIPXML › XACTDOC\.XML/.test(e.name)), JSON.stringify(R.entries));
  assert.deepEqual(R.rooms.map(r => r.name), ['Kitchen', 'Hall Bath', 'Laundry']);
  assert.equal(R.rooms[0].length, 14); assert.equal(R.rooms[0].width, 16); assert.equal(R.rooms[0].level, 'Main Level');
  assert.equal(R.lines.length, 6);
  const dry = R.lines.find(l => l.code === 'DRY 1/2'); assert.equal(dry.room, 'Kitchen'); assert.equal(dry.act, 'R&R'); assert.equal(dry.qty, 72); assert.equal(dry.unit, 'SF'); near(dry.price, 2.95);
  const tl = R.lines.find(l => l.code === 'PLM TLT'); assert.equal(tl.act, 'Detach & reset'); assert.equal(tl.price, null); assert.equal(tl.room, 'Hall Bath');
  assert.equal(R.lines.find(l => l.code === 'WTR FCC').act, 'Remove');
});
t('ESX: encrypted or not a ZIP → said plainly, with the way in', () => {
  const R = readESX(new Uint8Array(rd('xact-encrypted.esx')));
  assert.equal(R.ok, false); assert.equal(R.encrypted, true);
  assert.ok(R.notes.some(x => /encrypted/i.test(x))); assert.ok(R.notes.some(x => /paste the lines|estimate PDF/i.test(x)));
  assert.equal(zipEntries(new Uint8Array(rd('xact-encrypted.esx')))[0].encrypted, true);
  const R2 = readESX(new Uint8Array([1, 2, 3, 0, 0, 9, 200, 100]));
  assert.equal(R2.ok, false); assert.ok(R2.notes[0].includes('not a ZIP'));
});
t('XML reader and Xactimate activity symbols', () => {
  const x = parseXML('<a><b n="1 &amp; 2"/><c>t<![CDATA[<x>]]></c></a>');
  assert.equal(x.kids[0].kids[0].attrs.n, '1 & 2'); assert.equal(x.kids[0].kids[1].text, 't<x>');
  assert.equal(actName('+'), 'Replace'); assert.equal(actName('&'), 'R&R'); assert.equal(actName('-'), 'Remove'); assert.equal(actName('R'), 'Detach & reset');
  const e = estimateFromXML(parseXML('<EST><ROOM name="Den"><LINEITEM><CODE>CLN FLR</CODE><DESCRIPTION>Clean floor</DESCRIPTION><QUANTITY>10</QUANTITY><UNIT>SF</UNIT></LINEITEM></ROOM></EST>'));
  assert.equal(e.lines.length, 1); assert.equal(e.lines[0].room, 'Den'); assert.equal(e.lines[0].code, 'CLN FLR');
});
t('estimate PDF text: rooms with LxWxH and numbered lines', () => {
  const R = parseEstimatePdfText(rd('xact-estimate.txt').toString('utf8'));
  assert.deepEqual(R.rooms.map(r => r.name), ['Kitchen', 'Hall Bath']);
  assert.equal(R.rooms[0].length, 14); assert.equal(R.rooms[1].width, 13); assert.equal(R.rooms[0].height, 8);
  assert.equal(R.lines.length, 5);
  assert.deepEqual(R.lines.map(l => l.room), ['Kitchen', 'Kitchen', 'Kitchen', 'Hall Bath', 'Hall Bath']);
  const l2 = R.lines[1]; assert.equal(l2.act, 'R&R'); assert.equal(l2.desc, 'Drywall - 1/2"'); assert.equal(l2.qty, 72); assert.equal(l2.unit, 'SF'); near(l2.price, 2.95);
  assert.equal(R.lines[0].act, 'Remove'); assert.equal(R.lines[3].act, 'Detach & reset'); assert.equal(R.lines[3].desc, 'Toilet');
});
t('MICA-style CSV (one row per reading): points, readings with time, rows without a value skipped', () => {
  const T = readCSV(rd('mica-readings.csv').toString('utf8'), 'mica-readings.csv');
  assert.equal(T.length, 1); assert.equal(T[0].kind, 'readings'); assert.equal(T[0].ok, true);
  const D = tablesToDrying(T, 2026);
  assert.deepEqual(D.points.map(p => p.room + ' ' + p.name), ['Kitchen K1', 'Kitchen K2', 'Hall Bath B1', 'Office X9']);
  const k1 = D.points[0]; assert.equal(k1.goal, 12); assert.equal(k1.material, 'Drywall'); assert.equal(k1.surface, 'wall'); assert.equal(k1.readings.length, 3);
  assert.equal(k1.readings[0].t, '2026-11-26T09:10'); assert.equal(k1.readings[0].v, 44); assert.equal(k1.readings[2].by, 'Marcus');
  assert.equal(D.points[1].surface, 'floor');
  assert.equal(D.points[2].readings[1].t, '2026-11-27T12:00');
  assert.equal(D.skipped, 1);
});
t('MICA-style Excel: wide readings (shared strings), atmospheric, equipment sheets', () => {
  const T = readXLSX(new Uint8Array(rd('mica-log.xlsx')));
  assert.deepEqual(T.map(x => x.name + ':' + x.kind), ['Moisture:readings', 'Atmospheric:atmos', 'Equipment:equip']);
  assert.ok(T.every(x => x.ok));
  const D = tablesToDrying(T, 2026);
  assert.equal(D.points.length, 3); assert.equal(D.points[1].room, 'Kitchen', 'a blank room cell keeps the room above');
  assert.deepEqual(D.points[0].readings.map(r => r.v), [44, 31, 19]); assert.equal(D.points[0].readings[2].t, '2026-11-28T12:00');
  assert.equal(D.atmos.length, 3); near(D.atmos[0].gpp, 72.3, 1); assert.equal(D.atmos[1].gpp, 87.6); assert.equal(D.atmos[2].where, 'unaffected');
  assert.deepEqual(D.equip.map(e => `${e.room}:${e.kind}:${e.count}`), ['Kitchen:am:2', 'Kitchen:lgr:1', 'Hall Bath:inject:1']);
  assert.equal(D.equip[1].label, 'DH-2'); assert.equal(D.equip[0].removed, '2026-11-29T12:00'); assert.equal(D.equip[1].removed, '');
});
t('drying report PDF text: readings by date, atmospheric and equipment tables', () => {
  const T = readReportText(rd('mica-report.txt').toString('utf8'));
  assert.deepEqual(T.map(x => x.kind), ['readings', 'atmos', 'equip']);
  const D = tablesToDrying(T, 2026);
  assert.equal(D.points.length, 3); assert.deepEqual(D.points[0].readings.map(r => r.v), [44, 31, 19, 11]);
  assert.equal(D.atmos.length, 3); assert.equal(D.atmos[0].where, 'outside');
  assert.equal(D.equip.length, 3); assert.equal(D.equip[0].count, 3); assert.equal(D.equip[1].kind, 'lgr');
});
t('unknown columns → not recognised, matched by hand', () => {
  const T = readCSV(rd('mica-odd.csv').toString('utf8'), 'odd');
  assert.equal(T.length, 1); assert.equal(T[0].ok, false);
  T[0].map = ['point', 'material', 'date', 'reading', ''];
  assert.equal(recognised(T[0].map), true); assert.equal(tableKind(T[0].map), 'readings');
  const D = tablesToDrying(T, 2026); assert.equal(D.points.length, 1); assert.deepEqual(D.points[0].readings.map(r => r.v), [44, 30]);
});
t('dates in files', () => {
  assert.equal(toStamp('11/26', 2026), '2026-11-26'); assert.equal(toStamp('11/26/26 3:05 pm'), '2026-11-26T15:05'); assert.equal(toStamp('2026-11-26 08:30'), '2026-11-26T08:30');
  assert.equal(toStamp('46352'), '2026-11-26'); assert.equal(toStamp('11/26/2026', 0, '12:10 AM'), '2026-11-26T00:10'); assert.equal(toStamp('soon'), '');
  assert.deepEqual(guessColumns(['Room', 'Point', 'Material', 'Goal', '11/26/2026']), ['room', 'point', 'material', 'goal', 'dated']);
});
console.log(`water tests: ${n} passed`);
