// Submittal pins in 3D (patch PBSWEEP): the CRM's 📑 Submittals pin a submittal on a plan sheet (sheet id "bp:<plan set>:p<page>"
// + x / y 0..1 of the sheet, an optional PlanBuilder element id and room). PlanBuilder reads the job's pins (submittals op 'pins')
// and places each one in the auto 3D model:
//   1. the element id, when the model has that wall / opening / room / item
//   2. the room name, when one room on the model has that name
//   3. the sheet spot, when the sheet is one of the model's floor plans (planSrc: sheet point → feet) and its page size is known
// Anything else is listed as "not on a 3D floor plan" — never guessed. No prices are read or shown (the pins carry none).

const centroid = pts => { let ax = 0, az = 0, A = 0; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const c = pts[b].x * pts[a].y - pts[a].x * pts[b].y; A += c; ax += (pts[b].x + pts[a].x) * c; az += (pts[b].y + pts[a].y) * c; }
  if (Math.abs(A) < 1e-9) { const n = pts.length || 1; return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n }; }
  return { x: ax / (3 * A), y: az / (3 * A) }; };

/** "bp:<file>:p<page>" → { src, file, page } (the same rule as submittal-core.js sheetOf) */
export function sheetOf(id) { const m = /^(bp|doc|pb):(.+?)(?::p(\d{1,4}))?$/.exec(String(id || '')); return m ? { src: m[1], file: m[2], page: m[3] ? +m[3] : 1 } : null; }

/** an element id → { x, y (plan feet), level } or null */
export function elementSpot(P, id) {
  if (!id) return null;
  for (let i = 0; i < (P.levels || []).length; i++) {
    const L = P.levels[i];
    const w = (L.walls || []).find(x => x.id === id); if (w && w.a && w.b) return { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, level: i, how: 'element' };
    const o = (L.openings || []).find(x => x.id === id);
    if (o) { const ow = (L.walls || []).find(x => x.id === o.wallId); if (ow && ow.a && ow.b) { const t = o.t == null ? 0.5 : +o.t; return { x: ow.a.x + (ow.b.x - ow.a.x) * t, y: ow.a.y + (ow.b.y - ow.a.y) * t, level: i, how: 'element' }; } }
    const r = (L.rooms || []).find(x => x.id === id); if (r && r.points && r.points.length > 2) return Object.assign(centroid(r.points), { level: i, how: 'element' });
    const it = (L.items || []).find(x => x.id === id); if (it && it.x != null && it.y != null) return { x: +it.x, y: +it.y, level: i, how: 'element' };
  }
  return null;
}

/** a room name → its middle, only when exactly one room has that name (preferring the pin's level) */
export function roomSpot(P, name, level) {
  const nm = String(name || '').trim().toLowerCase(); if (!nm) return null; const hits = [];
  (P.levels || []).forEach((L, i) => (L.rooms || []).forEach(r => { if (String(r.name || '').trim().toLowerCase() === nm && r.points && r.points.length > 2) hits.push({ r, i }); }));
  const on = level != null ? hits.filter(h => h.i === level) : hits, one = on.length === 1 ? on[0] : hits.length === 1 ? hits[0] : null;
  return one ? Object.assign(centroid(one.r.points), { level: one.i, how: 'room' }) : null;
}

/** the model level read from this page of the plan set → index or -1 */
export function levelOfPage(P, page) { return (P.levels || []).findIndex(L => L.planSrc && Array.isArray(L.planSrc.m) && +L.planSrc.page === +page); }

/** sheet fraction (0..1, top-left) on a floor plan page → plan feet. size = { w, h } of the page in points (pdf.js viewport at scale 1) */
export function sheetSpot(P, page, x, y, size) {
  const i = levelOfPage(P, page); if (i < 0 || !size || !(size.w > 0) || !(size.h > 0) || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  const [a, b, c, d, e, f] = P.levels[i].planSrc.m, px = x * size.w, py = y * size.h;
  return { x: a * px + c * py + e, y: b * px + d * py + f, level: i, how: 'sheet' };
}

/**
 * pins: the submittals 'pins' answer · opts: { planFile (the plan set the model was read from), pageSize(page) → Promise<{w,h}|null> }
 * → { placed: [{ id, label, title, status, color, how, pos: { x, y, z } }], missed: [{ id, label, title, why }] }
 */
export async function placePins(P, pins, opts = {}) {
  const placed = [], missed = [];
  for (const p of (Array.isArray(pins) ? pins : [])) {
    const pin = p && p.pin || {}, sh = sheetOf(pin.sheetId); const base = { id: String(p.id || ''), label: String(p.label || ''), title: String(p.title || ''), status: String(p.status || ''), color: /^#[0-9a-f]{3,8}$/i.test(p.color || '') ? p.color : '#d9a036' };
    const sameSet = sh && sh.src === 'bp' && opts.planFile && sh.file === opts.planFile;
    const lvl = sameSet ? levelOfPage(P, sh.page) : -1;
    let spot = elementSpot(P, pin.elementId) || roomSpot(P, pin.room, lvl >= 0 ? lvl : null);
    if (!spot && sameSet && lvl >= 0 && opts.pageSize) { let size = null; try { size = await opts.pageSize(sh.page); } catch (e) { size = null; } spot = sheetSpot(P, sh.page, +pin.x, +pin.y, size); }
    if (!spot) { missed.push(Object.assign(base, { why: !sh ? 'no sheet' : !sameSet ? 'pinned on another plan set or document' : lvl < 0 ? 'the sheet is not one of the model’s floor plans' : 'the plan set is not available here' })); continue; }
    const L = P.levels[spot.level] || {};
    placed.push(Object.assign(base, { how: spot.how, level: spot.level, pos: { x: spot.x, y: (L.elevation || 0) + 0.2, z: spot.y } }));
  }
  return { placed, missed };
}
