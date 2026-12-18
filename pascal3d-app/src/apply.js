// patch PASCAL3D: put a converted plan (fromPlan.mjs) into the open editor with Pascal's own local editing operations (the same
// rules as its wall / door / window / room tools). Runs in this browser only. Each piece that Pascal refuses is skipped and counted.
import { addWall, addWallOpening, createRoom, addLevel, addColumn, createRoof, applyAgentOutcome } from '@pascal-app/core/agent-operations';
import { createAgentHost, liveSceneRuntime } from '@pascal-app/core/runtime';
import { useScene } from '@pascal-app/core';

const nodesNow = () => useScene.getState().nodes;
export function levelIds() { return Object.values(nodesNow()).filter((n) => n && n.type === 'level').map((n) => n.id); }

function run(host, fn) {
  try { const out = fn(); return applyAgentOutcome(out, host) || out.result || {}; }
  catch (e) { return { error: String((e && (e.code || e.message)) || e).slice(0, 160) }; }
}

export function applyPlan(conv) {
  const host = createAgentHost(liveSceneRuntime);
  const done = { walls: 0, openings: 0, rooms: 0, levels: 0, skipped: Object.assign({ walls: 0, openings: 0, rooms: 0 }, conv.skipped || {}), errors: [] };
  let levelId = levelIds()[0] || null;
  conv.levels.forEach((L, i) => {
    if (i > 0) {
      const r = run(host, () => addLevel(host.getNodes(), Object.assign({ position: 'above', name: L.name }, L.height ? { height: L.height } : {}), { activeLevelId: levelId }));
      const made = levelIds().filter((id) => id !== levelId);
      levelId = r.levelId || made[made.length - 1] || levelId;
      if (!r.error) done.levels++;
    }
    const ctx = { activeLevelId: levelId };
    const wallIds = {};
    L.walls.forEach((w) => {
      const input = { levelId, start: w.start, end: w.end };
      if (w.height) input.height = w.height;
      if (w.thickness) input.thickness = w.thickness;
      const r = run(host, () => addWall(host.getNodes(), input, ctx));
      const id = r.wallId || (r.wall && r.wall.id) || (Array.isArray(r.wallIds) && r.wallIds[0]);
      if (r.error || !id) { done.skipped.walls++; if (r.error) done.errors.push('wall: ' + r.error); return; }
      wallIds[w.key] = id; done.walls++;
    });
    L.openings.forEach((o) => {
      const wallId = wallIds[o.wallKey]; if (!wallId) { done.skipped.openings++; return; }
      const input = { kind: o.kind, wallId, t: o.t, width: o.width };
      if (o.height) input.height = o.height;
      if (o.kind === 'window' && o.sill != null) input.sillHeight = o.sill;
      if (o.kind === 'door' && o.hinge) input.hingesSide = o.hinge;
      const r = run(host, () => addWallOpening(host.getNodes(), input));
      if (r.error) { done.skipped.openings++; done.errors.push(o.kind + ': ' + r.error); } else done.openings++;
    });
    L.rooms.forEach((rm) => {
      const r = run(host, () => createRoom(host.getNodes(), { levelId, name: rm.name, polygon: rm.polygon }, ctx));
      if (r.error) { done.skipped.rooms++; done.errors.push('room: ' + r.error); } else done.rooms++;
    });
  });
  return done;
}

/* test hook / small helper: one wall on the first level (metres) */
export function addOneWall(start, end, height) {
  const host = createAgentHost(liveSceneRuntime);
  const levelId = levelIds()[0] || null;
  return run(host, () => addWall(host.getNodes(), Object.assign({ levelId, start, end }, height ? { height } : {}), { activeLevelId: levelId }));
}
export function wallsNow() {
  return Object.values(nodesNow()).filter((n) => n && n.type === 'wall').map((n) => ({ id: n.id, start: n.start, end: n.end, height: n.height }));
}

/* patch P3DLAYERS / P3DSPECS: one more level on top (floor-to-floor height in metres, optional) — Pascal's own add-level operation */
export function addLevelAbove(height, name) {
  const host = createAgentHost(liveSceneRuntime);
  const ids = levelIds(); const lv = Object.values(nodesNow()).filter((n) => n && n.type === 'level').sort((a, b) => (+a.level || 0) - (+b.level || 0));
  const top = lv.length ? lv[lv.length - 1].id : null;
  const before = new Set(ids);
  const r = run(host, () => addLevel(host.getNodes(), Object.assign({ position: 'above' }, name ? { name } : {}, height ? { height } : {}), { activeLevelId: top }));
  const made = levelIds().filter((id) => !before.has(id));
  return Object.assign({}, r, { levelId: r.levelId || made[0] || null });
}

/* patch P3DSPECS: columns at the grid crossings (square 12" steel columns, one storey tall) and a flat / low-slope roof — Pascal's
   own add-column / create-roof operations; a piece Pascal refuses is skipped and counted */
export function addColumnsAt(points, height, levelId) {
  const host = createAgentHost(liveSceneRuntime);
  const out = { made: 0, skipped: 0 };
  points.forEach((p) => {
    const before = new Set(Object.values(nodesNow()).filter((n) => n && n.type === 'column').map((n) => n.id));
    const r = run(host, () => addColumn(host.getNodes(), Object.assign({ x: p[0], z: p[1] }, height ? { height } : {}), { activeLevelId: levelId }));
    const id = Object.values(nodesNow()).filter((n) => n && n.type === 'column' && !before.has(n.id)).map((n) => n.id)[0];
    if (r.error || !id) { out.skipped++; return; }
    try { useScene.getState().updateNode(id, { crossSection: 'square', width: 0.3048, depth: 0.3048, style: 'plain' }); } catch (e) { /* keep Pascal's column */ }
    out.made++;
  });
  return out;
}
export function addRoofOn(levelId, roofType, pitchDeg) {
  const host = createAgentHost(liveSceneRuntime);
  return run(host, () => createRoof(host.getNodes(), Object.assign({ roofType }, levelId ? { levelId } : {}, pitchDeg > 0 ? { pitch: pitchDeg } : {}), { activeLevelId: levelId }));
}
