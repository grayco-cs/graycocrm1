// patch PASCAL3D: a starting 3D model from the job's PlanBuilder plan (pure; tools/tests/test_PASCAL3D.mjs runs it in Node too).
// Only what was measured / drawn is converted — never a made-up dimension:
//   · walls: their two ends (PlanBuilder feet → metres), their own height (else the level's height, which a person set on the
//     plan; neither → the editor's storey height, no number written), their own thickness (none → the editor's default);
//   · doors / windows: on their wall at the same place along it, with their width / height / sill from the plan;
//   · rooms: their outline and name, only when a drawn wall runs along every side (else the room is left out and counted).
// Walls marked Demolish are not converted (they are gone in the finished job). A plan with no usable wall gives null: the page
// then starts from an empty scene with the job's name.
const FT = 0.3048;
const fin = (v) => typeof v === 'number' && isFinite(v);
const r4 = (v) => Math.round(v * 10000) / 10000;
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/* is point p on segment a-b (within tol feet)? */
function onSeg(p, a, b, tol) {
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; if (!L2) return dist(p, a) < tol;
  let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))) < tol;
}
/* a room side a-b is covered when it lies along drawn walls end to end (sampled every ~0.5 ft) */
function sideCovered(a, b, walls) {
  const n = Math.max(2, Math.ceil(dist(a, b) / 0.5));
  for (let i = 0; i <= n; i++) {
    const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n };
    if (!walls.some((w) => onSeg(p, w.a, w.b, Math.max(0.3, (w.thickness || 0) / 2 + 0.1)))) return false;
  }
  return true;
}
const pt = (p) => p && fin(p.x) && fin(p.y);

/** PlanBuilder project → { name, levels: [{ name, height, elevation, walls, openings, rooms }], skipped } in metres, or null */
export function planToScene(P) {
  if (!P || !Array.isArray(P.levels)) return null;
  const skipped = { walls: 0, openings: 0, rooms: 0 };
  // centre the drawing on the site (over every level's walls)
  const all = [];
  P.levels.forEach((L) => (L && Array.isArray(L.walls) ? L.walls : []).forEach((w) => { if (w && pt(w.a) && pt(w.b)) all.push(w.a, w.b); }));
  if (!all.length) return null;
  const cx = (Math.min(...all.map((p) => p.x)) + Math.max(...all.map((p) => p.x))) / 2;
  const cy = (Math.min(...all.map((p) => p.y)) + Math.max(...all.map((p) => p.y))) / 2;
  const m = (p) => [r4((p.x - cx) * FT), r4((p.y - cy) * FT)];
  const levels = [];
  P.levels.forEach((L, li) => {
    if (!L) return;
    const lvH = fin(L.height) && L.height > 0 ? L.height : 0;
    const keep = (Array.isArray(L.walls) ? L.walls : []).filter((w) => {
      const ok = w && pt(w.a) && pt(w.b) && dist(w.a, w.b) >= 0.5 && w.phase !== 'demo';
      if (!ok) skipped.walls++;
      return ok;
    });
    if (!keep.length) return;
    const walls = keep.map((w) => {
      const h = fin(w.height) && w.height > 0 ? w.height : lvH;
      const o = { key: String(w.id), start: m(w.a), end: m(w.b), lengthFt: r4(dist(w.a, w.b)) };
      if (h > 0) o.height = r4(h * FT);
      if (fin(w.thickness) && w.thickness > 0) o.thickness = r4(w.thickness * FT);
      if (w.exterior) o.exterior = true;
      return o;
    });
    const ids = new Set(walls.map((w) => w.key));
    const openings = [];
    (Array.isArray(L.openings) ? L.openings : []).forEach((o) => {
      if (!o || !ids.has(String(o.wallId)) || !fin(o.t) || !(o.width > 0) || o.phase === 'demo') { skipped.openings++; return; }
      const kind = o.type === 'window' ? 'window' : 'door';
      const x = { wallKey: String(o.wallId), kind, t: Math.max(0, Math.min(1, o.t)), width: r4(o.width * FT) };
      if (o.height > 0) x.height = r4(o.height * FT);
      if (kind === 'window' && fin(o.sill) && o.sill >= 0) x.sill = r4(o.sill * FT);
      if (kind === 'door') { x.hinge = o.hinge === 'right' ? 'right' : 'left'; }
      openings.push(x);
    });
    const rooms = [];
    (Array.isArray(L.rooms) ? L.rooms : []).forEach((r) => {
      const pts = r && Array.isArray(r.points) ? r.points.filter(pt) : [];
      if (pts.length < 3) { skipped.rooms++; return; }
      const sides = pts.every((p, i) => sideCovered(p, pts[(i + 1) % pts.length], keep));
      if (!sides) { skipped.rooms++; return; }
      rooms.push({ name: String(r.name || 'Room').slice(0, 60), polygon: pts.map(m) });
    });
    levels.push({ index: li, name: String(L.name || 'Level ' + (li + 1)).slice(0, 60), height: lvH > 0 ? r4(lvH * FT) : undefined, elevation: fin(L.elevation) ? r4(L.elevation * FT) : 0, walls, openings, rooms });
  });
  if (!levels.length) return null;
  return { name: String(P.name || ''), levels, skipped };
}

/** the newest PlanBuilder plan tied to this lead / job: the CRM's saved copies (gc_pb_plans through the CRM page) and this browser's */
export async function findPlan(id, win) {
  win = win || (typeof window !== 'undefined' ? window : null);
  const found = [];
  const look = (w) => { try { return w && w !== win && w._gcPBEST && typeof w._gcPBEST.plans === 'function' ? w._gcPBEST : null; } catch (e) { return null; } };
  const B = win && (look(win.parent) || look(win.opener));
  if (B) {
    try { (await B.plans() || []).forEach((r) => { if (r && String(r.pid) === String(id) && r.data) found.push({ data: r.data, at: String(r.updatedAt || r.data.updated || '') }); }); } catch (e) { /* ignore */ }
  }
  try {
    const idx = JSON.parse(win.localStorage.getItem('pb.projects.v1') || '[]') || [];
    idx.forEach((x) => {
      try { const p = JSON.parse(win.localStorage.getItem('pb.project.v1.' + x.id) || 'null'); if (p && p.crmJob && String(p.crmJob.pid) === String(id)) found.push({ data: p, at: String(p.updated || '') }); } catch (e) { /* ignore */ }
    });
  } catch (e) { /* ignore */ }
  found.sort((a, b) => b.at.localeCompare(a.at));
  return found[0] ? found[0].data : null;
}
