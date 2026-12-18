// patch P3DELEC: the electrical model of the open job (saved inside the job's scene as "gcElectrical"), and the 3D model's
// geometry it is drawn on (walls, rooms, levels from Pascal's scene). One small store; the page saves on every change.
import { useSyncExternalStore } from 'react';
import { useScene } from '@pascal-app/core';
import { normalize, emptyModel, roomsOf, FT } from './nec.mjs';

let model = emptyModel();
let ui = { open: false, layer: true, tab: 'plan', tool: 'select', activeCircuit: null, selected: null, levelId: null, panelForm: null, msg: '' };
const subs = new Set();
let onEdit = null;
const emit = () => subs.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });

export const elec = {
  get: () => model,
  ui: () => ui,
  /** a saved value (or none, for an older scene) → the model; not an edit, nothing is saved */
  load(m) { model = normalize(m); emit(); },
  /** an edit: fn gets a copy, returns the new model (or changes the copy); the page saves it */
  edit(fn) {
    const next = JSON.parse(JSON.stringify(model));
    const r = fn(next);
    model = normalize(r && typeof r === 'object' && r.panels ? r : next);
    emit();
    if (onEdit) onEdit(model);
  },
  setUi(patch) { ui = Object.assign({}, ui, typeof patch === 'function' ? patch(ui) : patch); emit(); },
  onEdit(f) { onEdit = f; },
  subscribe(f) { subs.add(f); return () => subs.delete(f); },
};
export function useElec() { return useSyncExternalStore(elec.subscribe, elec.get, elec.get); }
export function useElecUi() { return useSyncExternalStore(elec.subscribe, elec.ui, elec.ui); }

/* ------------------------------------------------------------------ the model's geometry (read from Pascal's scene) */
export function levelsOf(nodes) {
  const L = Object.values(nodes || {}).filter((n) => n && n.type === 'level');
  L.sort((a, b) => (+a.level || 0) - (+b.level || 0));
  return L;
}
export function geometry(nodes) {
  nodes = nodes || useScene.getState().nodes;
  const levels = levelsOf(nodes);
  const walls = Object.values(nodes).filter((n) => n && n.type === 'wall' && Array.isArray(n.start) && Array.isArray(n.end));
  const rooms = roomsOf(nodes);
  const wallH = (levelId) => Math.max(0, ...walls.filter((w) => w.parentId === levelId).map((w) => +w.height || 0));
  const ceiling = (levelId) => {
    /* the walls on the level reach the ceiling: their height first, else the level's storey height, else 8 ft */
    const l = levels.find((x) => x.id === levelId) || levels[0];
    return wallH(l && l.id) || (l && (+l.height || 0)) || 8 * FT;
  };
  const base = (levelId) => {
    let b = 0;
    for (const l of levels) { if (l.id === levelId) return b; b += (+l.height || wallH(l.id) || 8 * FT); }
    return 0;
  };
  return { levels, walls, rooms, ceiling, base };
}
/** the nearest wall to a point on a level: { wall, pos (on the wall's face toward the point), dist, t, angle } */
export function snapToWall(pt, levelId, geo) {
  let best = null;
  for (const w of geo.walls) {
    if (levelId && w.parentId && w.parentId !== levelId) continue;
    const [ax, az] = w.start, [bx, bz] = w.end, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    if (!L2) continue;
    let t = ((pt[0] - ax) * dx + (pt[1] - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cz = az + t * dz, d = Math.hypot(pt[0] - cx, pt[1] - cz);
    if (!best || d < best.dist) {
      const L = Math.sqrt(L2), nx = -dz / L, nz = dx / L, side = ((pt[0] - cx) * nx + (pt[1] - cz) * nz) >= 0 ? 1 : -1;
      const off = ((+w.thickness || 0.1143) / 2) * side;
      best = { wall: w, dist: d, t, pos: [cx + nx * off, cz + nz * off], angle: Math.atan2(dz, dx), normal: [nx * side, nz * side] };
    }
  }
  return best;
}
