/* 12/24: a floor or wall color that was chosen is still there after the plan builder saves.
 * Live fault: Split this room / Join them as … and a new bathroom got the usual vinyl and paint, and the material list followed.
 * Does what a person does: pick, split or join, save, undo, open again. Run: node tools/tests/test_ROOMKEEP_fn.mjs [root] */
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const ROOT = path.resolve(process.argv[2] || '.'), J = n => import(pathToFileURL(path.join(ROOT, 'planbuilder/js', n + '.js')).href);
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(`  ${c ? '✓' : '✗ FAIL'} ${m}${c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400)}`); };
const M = await J('model'), S = await J('standards'), T = await J('takeoff'), { DEFAULT_CATALOG: CAT, findProduct } = await J('catalog');
const F1 = 'flr-eng-white-oak', W1 = 'pnt-sherwin-williams-shoji-white-sw-7042', F2 = 'flr-carpet', W2 = 'pnt-ceiling';
[F1, W1, F2, W2].forEach(id => { if (!findProduct(CAT, id)) ok(false, 'made-up plan uses a product that exists', id); });
/* the same as app.js autoStandards + save + open */
const save = P => { P.levels.forEach(l => l.items.forEach(i => { if (!i.std) i.std = {}; })); if (P.levels.some(l => l.rooms.some(r => !r.std))) S.applyStandards(P, CAT, S.defaultStandards(), { only: 'new', settings: false }); return JSON.stringify(P); };
const open = s => M.normalize(JSON.parse(s)), L = P => P.levels[0], rm = (P, x, w, name, o) => M.addRoom(L(P), M.rectPts(x, 0, w, 14), { name, ...o });
const start = (...rooms) => { let P = M.newProject('t', 'remodel'); L(P).rooms = []; rooms.forEach(q => rm(P, ...q)); P = open(save(P)); return P; };
const mat = r => [r.floorId, r.wallFinishId], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

{ const P = start([0, 20, 'Bedroom']), r = L(P).rooms[0]; ok(eq(mat(r), [F2, 'pnt-sheen-eggshell']), 'a new bedroom still gets the usual materials', mat(r)); r.floorId = F1; r.wallFinishId = W1; const Q = open(save(P)); ok(eq(mat(L(Q).rooms[0]), [F1, W1]), 'a floor and wall color picked by hand stay after saving and opening'); }
for (const [f, w, t] of [[F1, W1, 'picked materials'], ['flr-lvp-oak', 'pnt-int-white', 'what every new room starts with'], [F2, 'pnt-sheen-eggshell', 'the usual materials']]) {
  const P = start([0, 20, 'Bedroom']), r = L(P).rooms[0]; r.floorId = f; r.wallFinishId = w; const before = save(P); L(P).rooms = [];
  ['Office', 'Master bath'].forEach((n, i) => S.keepMaterials(rm(P, i * 10, 10, n, { phase: 'new' }), r)); const Q = open(save(P));
  ok(L(Q).rooms.every(q => eq(mat(q), [f, w])), `split: both rooms keep the floor and walls of the old room (${t})`, L(Q).rooms.map(mat));
  if (f === F1) { const rows = JSON.stringify(T.takeoff ? T.takeoff(Q, CAT) : T.computeTakeoff(Q, CAT)); ok(rows.includes(F1) && !rows.includes('"flr-lvp-oak"'), 'split: the material list has the picked floor and not the usual one'); ok(!L(Q).rooms.some(q => 'own' in q), 'nothing extra is left in the saved plan'); const U = open(before); ok(L(U).rooms.length === 1 && eq(mat(L(U).rooms[0]), [f, w]), 'undo: the old room is back with its materials'); }
}
const join = (a, b) => { const P = start([0, a[0], 'Bedroom'], [a[0], b[0], 'Closet']), [r1, r2] = L(P).rooms; [r1.floorId, r1.wallFinishId, r2.floorId, r2.wallFinishId] = [a[1], a[2], b[1], b[2]]; const before = save(P); L(P).rooms = []; const n = rm(P, 0, a[0] + b[0], 'Living', { phase: 'new' }), say = S.joinMaterials(n, r1, r2); return { r: L(open(save(P))).rooms[0], say, undo: L(open(before)).rooms.map(mat) }; };
{ const same = join([10, F1, W1], [10, F1, W1]); ok(eq(mat(same.r), [F1, W1]) && !same.say, 'join, same materials: they stay, and no line on the screen', same);
  const big1 = join([14, F1, W1], [6, F2, W2]), big2 = join([6, F2, W2], [14, F1, W1]); ok(eq(mat(big1.r), [F1, W1]) && eq(mat(big2.r), [F1, W1]), 'join, different materials: the ones of the bigger room, whichever comes first', [mat(big1.r), mat(big2.r)]);
  ok(big1.say === 'Floor and walls are from the bigger room. Change them if needed.' && big2.say === big1.say, 'join, different materials: one plain line says so', big1.say);
  ok(eq(big1.undo, [[F1, W1], [F2, W2]]), 'undo: both old rooms are back, each with its own materials', big1.undo); }
{ const P = M.newProject('t', 'remodel'), tile = CAT.find(p => /^flr-tl/.test(p.id)).id; L(P).rooms = []; rm(P, 0, 8, 'Bathroom').floorId = tile; ok(L(open(save(P))).rooms[0].floorId === tile, 'a new bathroom that starts with tile keeps the tile'); }
{ const P = start([0, 20, 'Bedroom']); L(P).rooms[0].floorId = F1; S.applyStandards(P, CAT, S.defaultStandards(), { only: 'all' }); ok(L(P).rooms[0].floorId === F2, 'the button "Put the build standards on this plan" still changes every room'); }
{ const src = fs.readFileSync(path.join(ROOT, 'planbuilder/js/pbeasy.js'), 'utf8'), lines = src.split('\n').filter(l => /addRoom\(L, (pp|j\.pts)/.test(l)); ok(lines.length === 2 && /keepMaterials\(r, room\)/.test(lines.join()) && /joinMaterials\(r, j\.r1, j\.r2\)/.test(lines.join()), 'Split and Join in the plan builder use these two', lines.length); }
/* every ready design of every kind, put into a brand-new room (never saved), then saved and opened: floors, walls, ceilings, pieces and wall finishes are the same */
const has = n => fs.existsSync(path.join(ROOT, 'planbuilder/js', n + '.js')), picked = P => JSON.stringify(P.levels.map(l => [l.rooms.filter(r => r.name !== 'House' /* the inside of the sample house belongs to no outdoor design */).map(r => [r.id, r.floorId, r.wallFinishId, r.cave || r.od ? r.ceilingId : 0]), l.items.map(i => [i.id, i.productId, i.look || 0]), l.walls.map(w => [w.id, w.finishIn || ''])]));
const every = (kind, list, make) => { const bad = []; list.forEach(d => { const P = make(d); if (!P) return bad.push([d.id, 'not made']); const a = picked(P), b = picked(open(save(P))); if (a !== b) { const x = JSON.parse(a), y = JSON.parse(b); bad.push([d.id, x.flatMap((l, i) => l.flatMap((g, k) => g.filter((q, n) => JSON.stringify(q) !== JSON.stringify(y[i][k][n])))).slice(0, 2)]); } }); ok(list.length && !bad.length, `${kind}: all ${list.length} designs keep every material after saving and opening`, [bad.length, bad.slice(0, 3)]); };
if (has('roomthemes')) { const TH = await J('roomthemes'), A = await J('roomauto'), R = await J('room-core');
  for (const [space, w, d] of [['kitchen', 16, 13], ['bath', 12, 10]]) every(space, TH.THEMES.filter(t => t.space === space), t => { const P = M.newProject('t', 'remodel'), l = L(P), pts = M.rectPts(0, 0, w, d); l.rooms = []; const r = M.addRoom(l, pts, { name: space === 'bath' ? 'Bathroom' : 'Kitchen' }); M.wallsForRoom(l, pts, P.settings, false); const o = A.designRoom(P, l, r, CAT, { space }).options[0]; if (!o) return null; A.put(P, l, r, CAT, o); TH.applyTheme(P, l, t, CAT, { room: r }); R.applyRooms(P, CAT); return P; }); }
if (has('caveplan')) { const V = await J('caveplan'); every('garage', V.CAVES, d => { const P = M.newProject('t', 'new'); L(P).rooms = []; V.layCave(P, L(P), CAT, d.id, {}); return P; }); }
if (has('outdoorplan')) { const O = await J('outdoorplan'), { DESIGNS } = await J('outdoordesigns'); every('outdoor', DESIGNS, d => { const P = M.newProject('t', 'remodel'); L(P).rooms = []; O.layDesign(P, L(P), CAT, d.id || d, {}); P.outdoor = true; return P; }); }
console.log(`${fail ? 'FAIL' : 'PASS'} ROOMKEEP_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
