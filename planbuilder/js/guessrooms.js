// 🏠 Guess the inside: from the outside of a house (the walls traced over a Google Earth / satellite photo) lay out a
// believable floor plan — garage, living room, kitchen, dining, a bedroom wing with a hall, the primary suite at the
// back, a hall bath, laundry — with interior walls, doors, windows, a front door and a garage door.
// It is a GUESS, and it says so: every room, wall and opening it adds carries `guess: true` and the plan question
// "Rooms guessed from the outside", so 2D, 3D and the estimate show them as unverified until someone checks them on
// site. Nothing here is a measured quantity. Running it again replaces the last guess; rooms drawn by hand are never
// touched (it refuses when a floor already has rooms of its own).
// Plain functions (no DOM): the Match photo panel calls guessInside(), the tests call it in Node.

import { addWall, addRoom, addOpening, swingDoorsIntoRooms } from './model.js';
import { pointInPoly, projectOnSeg, polyArea, bbox as bbox0 } from './geom.js';
const bbox = pts => { const b = bbox0(pts); return { minX: b.x, minY: b.y, maxX: b.x + b.w, maxY: b.y + b.h }; };

const CELL = 0.5;   // ft: the layout is worked out on a half-foot grid
const OPEN = new Set(['living', 'kitchen', 'dining']);   // open plan: no walls between these

/** The outside of the floor: the exterior walls (all walls when none is marked) chained into a closed outline,
 *  else the box around them. → { pts, closed } or null when the floor has no walls. */
export function outlineOf(level) {
  let ws = level.walls.filter(w => w.exterior && !w.guess);
  if (ws.length < 3) ws = level.walls.filter(w => !w.guess);
  if (!ws.length) return null;
  const key = p => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
  const adj = new Map(); const link = (a, b) => { const k = key(a); if (!adj.has(k)) adj.set(k, []); adj.get(k).push(b); };
  ws.forEach(w => { link(w.a, w.b); link(w.b, w.a); });
  // walk the loop from the left-most point, always taking an unused neighbour
  const start = ws.map(w => w.a).concat(ws.map(w => w.b)).sort((p, q) => p.x - q.x || p.y - q.y)[0];
  const pts = [start], used = new Set([key(start)]); let cur = start;
  for (let i = 0; i < ws.length + 2; i++) {
    const nx = (adj.get(key(cur)) || []).find(p => !used.has(key(p)));
    if (!nx) { const back = (adj.get(key(cur)) || []).some(p => key(p) === key(start)); if (back && pts.length >= 3) return { pts: simplify(pts), closed: true }; break; }
    pts.push(nx); used.add(key(nx)); cur = nx;
  }
  const all = ws.flatMap(w => [w.a, w.b]), b = bbox(all);
  return { pts: [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }], closed: false };
}
function simplify(pts) {   // drop points on a straight run
  return pts.filter((p, i) => { const a = pts[(i - 1 + pts.length) % pts.length], c = pts[(i + 1) % pts.length]; return Math.abs((p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x)) > 0.01; });
}

/** Bedrooms a house this size usually has (heated SF, garage left out). */
export function bedroomsFor(sf) { return sf < 1000 ? 2 : sf < 1900 ? 3 : sf < 2800 ? 4 : 5; }

// Local frame: u runs left → right as seen from the street, f runs from the front wall (0) to the back.
function frame(b, street) {
  const W = b.maxX - b.minX, H = b.maxY - b.minY;
  if (street === 'top') return { Wd: W, Dp: H, toPlan: (u, f) => ({ x: b.maxX - u, y: b.minY + f }) };
  if (street === 'left') return { Wd: H, Dp: W, toPlan: (u, f) => ({ x: b.minX + f, y: b.minY + u }) };
  if (street === 'right') return { Wd: H, Dp: W, toPlan: (u, f) => ({ x: b.maxX - f, y: b.maxY - u }) };
  return { Wd: W, Dp: H, toPlan: (u, f) => ({ x: b.minX + u, y: b.maxY - f }) };   // 'bottom': the street below the plan (north-up photo, house facing south)
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NAMES = { garage: 'Garage', living: 'Living room', kitchen: 'Kitchen', dining: 'Dining', hall: 'Hall', master: 'Primary bedroom', mbath: 'Primary bath', wic: 'Walk-in closet', bath: 'Hall bath', laundry: 'Laundry' };
const nameOf = k => NAMES[k] || (k.startsWith('bed') ? 'Bedroom ' + k.slice(3) : k);

/** The zones of the plan in the local frame. → { zoneAt(u, f) → key, access: {key: [keys…]}, notes } */
export function zonePlan(Wd, Dp, o) {
  const notes = [], access = {};
  let gw = 0; const gd = Math.min(23, Dp);
  if (o.garage !== 'none') { gw = Wd >= 56 ? 22 : Wd >= 44 ? 12 : 0; if (!gw) notes.push('The house is too narrow for an attached garage, so none was put in.'); }
  const gLeft = o.garage === 'left', inG = (u, f) => gw && f < gd && (gLeft ? u < gw : u > Wd - gw);
  const houseW = Wd - gw, laundryBehind = gw && Dp - gd >= 7;
  const inLaundry = (u, f) => laundryBehind ? (f >= gd && f < gd + 7 && (gLeft ? u >= Math.max(0, gw - 9) && u < gw : u > Wd - gw && u <= Wd - gw + 9)) : false;
  let nb = Math.max(1, o.bedrooms | 0);
  const privLeft = o.garage === 'none' ? true : !gLeft;   // bedrooms on the side away from the garage
  const zones = [];   // drawn later win: [test(u, f), key]
  if (houseW >= 40) {
    // side split: bedroom wing on one side, living / kitchen / dining on the other
    const s = u => privLeft ? u : Wd - u, md = clamp(Dp * 0.38, 12.5, 18), deep = Dp >= 48, BED = 10, BATH = 5;
    // deep house: a long hall down the inside of the wing, bedrooms in a row on the outside, the suite across the back.
    // shallow house: a hall across the wing, bedrooms and the hall bath at the front, the suite (and more bedrooms) at the back.
    const hf = clamp(Dp * 0.45, 10, Dp - 16.5);
    const cap = pw => deep ? 1 + Math.max(0, Math.floor((Dp - md - BATH) / BED)) : 1 + Math.max(0, Math.floor((pw - BATH) / BED)) + Math.max(0, Math.floor((pw - 23) / BED));
    let pw = 22; const pwMax = Math.max(22, Math.min(40, houseW - 22));
    while (pw < pwMax && cap(pw) < nb) pw++;
    pw = Math.max(pw, clamp(houseW * 0.45, 22, pwMax));
    const onWing = Math.min(nb - 1, cap(pw) - 1);
    zones.push([(u, f) => s(u) >= pw, 'pub']);
    const row = []; for (let i = 0; i < onWing; i++) row.push('bed' + (i + 2));
    if (deep) {
      const wingFront = Dp - md, rowD = wingFront;
      zones.push([(u, f) => s(u) < pw && f >= wingFront && s(u) >= 9, 'master']);   // suite across the back: bath and closet on the outside wall
      zones.push([(u, f) => s(u) < 9 && f >= wingFront && f >= Dp - md * 0.55, 'mbath']);
      zones.push([(u, f) => s(u) < 9 && f >= wingFront && f < Dp - md * 0.55, 'wic']);
      zones.push([(u, f) => s(u) >= pw - 4 && s(u) < pw && f < wingFront, 'hall']);
      row.splice(Math.ceil(row.length / 2), 0, 'bath');
      const bedD = onWing ? (rowD - BATH) / onWing : 0; let f0 = 0;
      row.forEach(k => { const d = k === 'bath' ? (onWing ? BATH : rowD) : bedD, a = f0, b = f0 + d; zones.push([(u, f) => s(u) < pw - 4 && f >= a && f < b, k]); f0 = b; });
    } else {
      const front = Math.min(onWing, Math.max(0, Math.floor((pw - BATH) / BED))), backBeds = onWing - front;
      zones.push([(u, f) => s(u) < pw && f >= hf && f < hf + 4, 'hall']);
      const fr = row.slice(0, front); fr.splice(Math.ceil(fr.length / 2), 0, 'bath');
      const bw = front ? (pw - BATH) / front : 0; let s0 = 0;
      fr.forEach(k => { const w = k === 'bath' ? (front ? BATH : pw) : bw, a = s0, b = s0 + w; zones.push([(u, f) => s(u) >= a && s(u) < b && f < hf, k]); s0 = b; });
      const suiteEnd = pw - backBeds * BED;   // back row: closet + bath on the outside wall, the bedroom, then any more bedrooms
      zones.push([(u, f) => s(u) < Math.min(9, suiteEnd) && f >= hf + 4 && f >= Dp - (Dp - hf - 4) * 0.55, 'mbath']);
      zones.push([(u, f) => s(u) < Math.min(9, suiteEnd) && f >= hf + 4 && f < Dp - (Dp - hf - 4) * 0.55, 'wic']);
      zones.push([(u, f) => s(u) >= 9 && s(u) < suiteEnd && f >= hf + 4, 'master']);
      row.slice(front).forEach((k, i) => { const a = suiteEnd + i * BED, b = a + BED; zones.push([(u, f) => s(u) >= a && s(u) < b && f >= hf + 4, k]); });
    }
    const pubW = Wd - pw, sp = u => s(u) - pw;   // 0 at the wing, pubW at the far wall
    const freeFront = pubW - (gw && privLeft !== gLeft ? gw : 0);
    const maxLeft = Math.max(0, Math.floor((freeFront - 14) / 12));
    const leftover = Math.min(nb - 1 - onWing, maxLeft);
    if (nb - 1 - onWing > leftover) { notes.push(`Only ${1 + onWing + leftover} bedrooms fit in a house this size.`); nb = 1 + onWing + leftover; }
    // public side: living at the front, kitchen (toward the garage) and dining at the back
    const back = Dp * 0.48;
    zones.push([(u, f) => s(u) >= pw && f < back, 'living']);
    zones.push([(u, f) => s(u) >= pw && f >= back && sp(u) >= pubW * 0.45, 'kitchen']);
    zones.push([(u, f) => s(u) >= pw && f >= back && sp(u) < pubW * 0.45, 'dining']);
    for (let i = 0; i < leftover; i++) {   // more bedrooms than the wing holds: a split plan, at the front of the far side
      const k = 'bed' + (onWing + 2 + i), a = 12 * i, b = 12 * (i + 1);   // next to the wing, off the living room
      zones.push([(u, f) => s(u) >= pw && sp(u) >= a && sp(u) < b && f < Math.min(12.5, back) && !inG(u, f), k]); access[k] = ['living', 'hall'];
    }
    if (leftover) notes.push(`${leftover} bedroom${leftover > 1 ? 's are' : ' is'} at the front, off the living room: the bedroom wing only holds ${onWing + 1}.`);
    if (!laundryBehind) { const lw = 7, ld = 6; zones.push([(u, f) => s(u) >= pw && sp(u) >= pubW - lw && f >= Dp - ld, 'laundry']); }
  } else {
    // narrow house: living / kitchen at the front, a hall across, bedrooms at the back
    const fb = Dp * 0.45, hb = fb + 4, x0 = gLeft ? gw : 0, x1 = gLeft ? Wd : Wd - gw, hw = x1 - x0;
    zones.push([(u, f) => f < fb && u >= x0 && u < x0 + hw * 0.55, 'living']);
    zones.push([(u, f) => f < fb && u >= x0 + hw * 0.55, 'kitchen']);
    zones.push([(u, f) => f >= fb && f < hb, 'hall']);
    const fitsB = Math.max(1, Math.floor((hw - 8) / 11)); nb = Math.min(nb, fitsB);
    if (nb < (o.bedrooms | 0)) notes.push(`Only ${nb} bedroom${nb > 1 ? 's fit' : ' fits'} across the back of a house this narrow.`);
    const cells = ['master', 'bath']; for (let i = 2; i <= nb; i++) cells.push('bed' + i);
    const wEach = (hw - 8) / nb; let u0 = x0;
    cells.forEach(k => { const w = k === 'bath' ? 8 : wEach, a = u0, b = u0 + w; if (k === 'bath') { zones.push([(u, f) => f >= hb && u >= a && u < b, 'master']); zones.push([(u, f) => f >= hb && f < hb + 9 && u >= a && u < b, 'bath']); } else zones.push([(u, f) => f >= hb && u >= a && u < b, k]); u0 = b; });   // the bath is 8 × 9; behind it the primary bedroom wraps round
    if (!laundryBehind) zones.push([(u, f) => f >= fb - 6 && f < fb && u >= x1 - 7 && u < x1, 'laundry']);   // laundry off the kitchen, by the hall
  }
  zones.push([(u, f) => inLaundry(u, f), 'laundry']);
  zones.push([(u, f) => inG(u, f), 'garage']);
  const zoneAt = (u, f) => { let k = 'living'; for (const [t, key] of zones) if (t(u, f)) k = key; return k === 'pub' ? 'living' : k; };
  Object.assign(access, { master: ['hall', 'living'], mbath: ['master'], wic: ['master', 'mbath'], bath: ['hall', 'living'], hall: ['living', 'dining', 'kitchen'], laundry: ['kitchen', 'garage', 'hall', 'dining', 'living'], garage: ['laundry', 'kitchen', 'dining', 'living'] });
  for (let i = 2; i <= 9; i++) if (!access['bed' + i]) access['bed' + i] = ['hall', 'living'];
  return { zoneAt, access, notes, garage: gw ? { gLeft, gw, gd } : null, bedrooms: nb };
}

/**
 * level: the floor with its outside walls drawn. opts: { street: 'bottom'|'top'|'left'|'right', garage: 'none'|'left'|'right'
 * (as seen from the street), bedrooms: number|0 (0 = by size), catalog, questionId }.
 * → { ok, rooms, walls, openings, bedrooms, sf, notes } — or { ok: false, why } with nothing changed.
 */
export function guessInside(level, opts = {}) {
  const mine = level.rooms.filter(r => !r.guess);
  if (mine.length) return { ok: false, why: 'This floor already has rooms. The guess only fills an empty floor (delete the rooms, or add a new level).' };
  const out = outlineOf(level);
  if (!out) return { ok: false, why: 'Trace the outside walls first: put the satellite photo on the 2D plan, set its scale, and draw the walls around the house.' };
  clearGuess(level);
  const b = bbox(out.pts), street = opts.street || 'bottom', F = frame(b, street);
  if (F.Wd < 16 || F.Dp < 16) return { ok: false, why: 'The outline is too small for a house (under 16 ft on a side). Check the picture scale.' };
  const notes = out.closed ? [] : ['The outside walls do not close into one outline, so the box around them was used.'];
  const nu = Math.ceil(F.Wd / CELL), nf = Math.ceil(F.Dp / CELL), poly = out.pts;
  const inside = new Uint8Array(nu * nf), id = (i, j) => i * nf + j;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nf; j++) inside[id(i, j)] = pointInPoly(F.toPlan((i + 0.5) * CELL, (j + 0.5) * CELL), poly) ? 1 : 0;
  let inCells = 0; for (let k = 0; k < inside.length; k++) inCells += inside[k];
  const totalSf = inCells * CELL * CELL;
  const garageWanted = opts.garage && opts.garage !== 'none';
  const sf0 = garageWanted ? Math.max(0, totalSf - 22 * 23) : totalSf;
  const want = opts.bedrooms > 0 ? opts.bedrooms : bedroomsFor(sf0);
  const Z = zonePlan(F.Wd, F.Dp, { garage: opts.garage || 'none', bedrooms: want });
  notes.push(...Z.notes);
  // label every cell
  const keys = [], kid = new Map(), cell = new Int16Array(nu * nf).fill(-1);
  const kIndex = k => { if (!kid.has(k)) { kid.set(k, keys.length); keys.push(k); } return kid.get(k); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nf; j++) if (inside[id(i, j)]) cell[id(i, j)] = kIndex(Z.zoneAt((i + 0.5) * CELL, (j + 0.5) * CELL));
  // rooms cut into pieces by the outline keep their biggest piece; tiny pieces join the neighbour they touch most
  for (let pass = 0; pass < 2; pass++) {
    const seen = new Uint8Array(nu * nf);
    const comps = [];
    for (let s0 = 0; s0 < cell.length; s0++) {
      if (cell[s0] < 0 || seen[s0]) continue;
      const k = cell[s0], stack = [s0], list = []; seen[s0] = 1;
      while (stack.length) { const c = stack.pop(); list.push(c); const i = Math.floor(c / nf), j = c % nf; [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].forEach(([a, bb]) => { if (a < 0 || bb < 0 || a >= nu || bb >= nf) return; const n = id(a, bb); if (!seen[n] && cell[n] === k) { seen[n] = 1; stack.push(n); } }); }
      comps.push({ k, list });
    }
    const best = new Map(); comps.forEach(c => { if (!best.has(c.k) || best.get(c.k).list.length < c.list.length) best.set(c.k, c); });
    comps.forEach(c => {
      const small = c.list.length * CELL * CELL < (keys[c.k] === 'wic' || keys[c.k] === 'laundry' ? 12 : 30);
      if (best.get(c.k) === c && !small) return;
      const votes = new Map();
      c.list.forEach(x => { const i = Math.floor(x / nf), j = x % nf; [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].forEach(([a, bb]) => { if (a < 0 || bb < 0 || a >= nu || bb >= nf) return; const n = cell[id(a, bb)]; if (n >= 0 && n !== c.k) votes.set(n, (votes.get(n) || 0) + 1); }); });
      const to = [...votes.entries()].sort((p, q) => q[1] - p[1])[0]; if (to) c.list.forEach(x => { cell[x] = to[0]; });
    });
  }
  const present = new Set(); for (let k = 0; k < cell.length; k++) if (cell[k] >= 0) present.add(cell[k]);
  const P = (u, f) => { const p = F.toPlan(u, f); return { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }; };
  const tag = o => { o.guess = true; if (opts.questionId) o.unverified = [opts.questionId]; return o; };
  // the rooms: each one's outline traced around its cells
  const rooms = [], roomOf = new Map();
  [...present].forEach(k => {
    const pts = traceCells(cell, nu, nf, k).map(([i, j]) => P(i * CELL, j * CELL));
    if (pts.length < 3 || Math.abs(polyArea(pts)) < 4) return;
    const key = keys[k], opt = { name: nameOf(key) };
    if (key === 'garage') opt.floorId = (opts.catalog || []).some(p => p.id === 'flr-concrete') ? 'flr-concrete' : undefined;
    const r = tag(addRoom(level, pts, opt)); r.guessKey = key; if (key === 'garage') r.garage = true;
    rooms.push(r); roomOf.set(k, r);
  });
  // interior walls: grid edges between two different rooms, merged into straight runs (none inside the open plan)
  const runs = new Map();   // "a|b" → [{ u0, f0, u1, f1 }]
  const addEdge = (ka, kb, u0, f0, u1, f1) => {
    if (OPEN.has(keys[ka]) && OPEN.has(keys[kb])) return;
    const pk = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`, L = runs.get(pk) || []; runs.set(pk, L);
    const last = L[L.length - 1];
    if (last && last.u1 === u0 && last.f1 === f0 && (last.u0 === last.u1) === (u0 === u1)) { last.u1 = u1; last.f1 = f1; } else L.push({ u0, f0, u1, f1 });
  };
  for (let i = 1; i < nu; i++) for (let j = 0; j < nf; j++) { const a = cell[id(i - 1, j)], c = cell[id(i, j)]; if (a >= 0 && c >= 0 && a !== c) addEdge(a, c, i * CELL, j * CELL, i * CELL, (j + 1) * CELL); }
  for (let j = 1; j < nf; j++) for (let i = 0; i < nu; i++) { const a = cell[id(i, j - 1)], c = cell[id(i, j)]; if (a >= 0 && c >= 0 && a !== c) addEdge(a, c, i * CELL, j * CELL, (i + 1) * CELL, j * CELL); }
  // the vertical-edge loop above runs j fastest, so a column's edges arrive in order; the horizontal loop runs i fastest
  const walls = [], wallsByPair = new Map();
  runs.forEach((L, pk) => L.forEach(s => {
    const len = Math.hypot(s.u1 - s.u0, s.f1 - s.f0); if (len < 1.2) return;
    const w = tag(addWall(level, P(s.u0, s.f0), P(s.u1, s.f1), { thickness: 0.375 }));
    walls.push(w); const W = wallsByPair.get(pk) || []; W.push({ w, len }); wallsByPair.set(pk, W);
  }));
  // doors: each room to the first room it can reach in its access list (the longest shared wall, in the middle)
  const prod = id => (opts.catalog || []).find(p => p.id === id) || { id, w: id === 'dr-garage-16' ? 16 : id === 'dr-patio' ? 6 : id === 'op-cased' ? 4 : id === 'dr-int-2-4' ? 2.33 : id.startsWith('wn-') ? 3 : 2.67, h: 6.67, openingType: id.startsWith('wn-') ? 'window' : id === 'dr-garage-16' ? 'garage' : id === 'op-cased' ? 'opening' : 'door' };
  const openings = [], linked = new Set();
  const doorBetween = (ka, kb, pid) => {
    const pk = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`, W = (wallsByPair.get(pk) || []).slice().sort((p, q) => q.len - p.len)[0];
    const pr = prod(pid); if (!W || W.len < (pr.w || 3) + 0.6) return false;
    const o = tag(addOpening(level, W.w, 0.5, pr)); if (pr.openingType === 'opening') o.type = 'door'; openings.push(o); linked.add(pk); return true;
  };
  const byKey = k => kid.has(k) && present.has(kid.get(k)) ? kid.get(k) : -1;
  [...present].forEach(k => {
    const key = keys[k], acc = Z.access[key]; if (!acc || OPEN.has(key)) return;
    const pid = key === 'hall' ? 'op-cased' : key === 'garage' ? 'dr-ext-steel' : /bath|wic|laundry/.test(key) ? 'dr-int-2-4' : 'dr-int-6p';
    for (const t of acc) { const kt = byKey(t); if (kt >= 0 && kt !== k && doorBetween(k, kt, pid)) return; }
    // nothing on its list: any neighbour that is not a closet or a bath
    for (const pk of wallsByPair.keys()) { const [a, c] = pk.split('|').map(Number); const other = a === k ? c : c === k ? a : -1; if (other >= 0 && !/wic|bath/.test(keys[other]) && doorBetween(k, other, pid)) return; }
    notes.push(`${nameOf(key)} has no door: it does not touch a room it could open into.`);
  });
  // outside: front door, garage door, back door, windows — on the traced outside walls
  const outer = level.walls.filter(w => !w.guess);
  const outsideRuns = new Map();   // room key index → [{ u0, f0, u1, f1, len, side }]
  const pushOut = (k, s) => { const L = outsideRuns.get(k) || []; outsideRuns.set(k, L); const last = L[L.length - 1]; if (last && last.side === s.side && last.u1 === s.u0 && last.f1 === s.f0) { last.u1 = s.u1; last.f1 = s.f1; last.len += CELL; } else L.push({ ...s, len: CELL }); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nf; j++) {
    const k = cell[id(i, j)]; if (k < 0) continue;
    const out1 = (a, bb) => a < 0 || bb < 0 || a >= nu || bb >= nf || cell[id(a, bb)] < 0;
    if (out1(i, j - 1)) pushOut(k, { side: 'front', u0: i * CELL, f0: j * CELL, u1: (i + 1) * CELL, f1: j * CELL });
    if (out1(i, j + 1)) pushOut(k, { side: 'back', u0: i * CELL, f0: (j + 1) * CELL, u1: (i + 1) * CELL, f1: (j + 1) * CELL });
  }
  for (let j = 0; j < nf; j++) for (let i = 0; i < nu; i++) {
    const k = cell[id(i, j)]; if (k < 0) continue;
    const out1 = (a, bb) => a < 0 || bb < 0 || a >= nu || bb >= nf || cell[id(a, bb)] < 0;
    if (out1(i - 1, j)) pushOut(k, { side: 'left', u0: i * CELL, f0: j * CELL, u1: i * CELL, f1: (j + 1) * CELL });
    if (out1(i + 1, j)) pushOut(k, { side: 'right', u0: (i + 1) * CELL, f0: j * CELL, u1: (i + 1) * CELL, f1: (j + 1) * CELL });
  }
  const onOuter = (k, pid, pref) => {
    const L = (outsideRuns.get(k) || []).filter(s => !pref || pref.includes(s.side)).sort((p, q) => (pref ? pref.indexOf(p.side) - pref.indexOf(q.side) : 0) || q.len - p.len);
    const pr = prod(pid);
    for (const s of L) {
      if (s.len < (pr.w || 3) + 1) continue;
      const mid = P((s.u0 + s.u1) / 2, (s.f0 + s.f1) / 2);
      const hit = outer.map(w => ({ w, pr: projectOnSeg(mid, w.a, w.b) })).filter(x => x.pr.d < 1.2).sort((p, q) => p.pr.d - q.pr.d)[0];
      if (!hit) continue;
      const w = hit.w, len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), half = (pr.w || 3) / 2 / len, t = clamp(hit.pr.t, half + 0.02, 1 - half - 0.02);
      if (len < (pr.w || 3) + 0.5) continue;
      if (level.openings.some(o => o.wallId === w.id && Math.abs(o.t - t) * len < (pr.w || 3) / 2 + (o.width || 3) / 2 + 0.5)) continue;
      const o = tag(addOpening(level, w, t, pr)); openings.push(o); return o;
    }
    return null;
  };
  const K = k => byKey(k);
  if (K('living') >= 0) onOuter(K('living'), 'dr-ext-steel', ['front']) && onOuter(K('living'), 'wn-pic-6050', ['front', 'left', 'right']);
  if (K('garage') >= 0) onOuter(K('garage'), 'dr-garage-16', ['front']) || onOuter(K('garage'), 'dr-garage-16', ['left', 'right']);
  if (K('dining') >= 0) onOuter(K('dining'), 'dr-patio', ['back', 'left', 'right']);
  if (K('kitchen') >= 0) onOuter(K('kitchen'), 'wn-sh-3050', ['back', 'left', 'right']);
  keys.forEach((key, k) => {
    if (!present.has(k)) return;
    if (key === 'master' || key.startsWith('bed')) { onOuter(k, 'wn-sh-3050'); if (key === 'master') onOuter(k, 'wn-sh-3050'); }
    if (key === 'bath' || key === 'mbath') onOuter(k, 'wn-sh-2440');
  });
  swingDoorsIntoRooms(level);
  const beds = rooms.filter(r => r.guessKey === 'master' || /^bed/.test(r.guessKey)).length;
  return { ok: true, rooms, walls, openings, bedrooms: beds, sf: Math.round(totalSf), notes, street, outline: out };
}

/** Take the last guess back out (rooms, walls and openings it added). */
export function clearGuess(level) {
  const gone = new Set(level.walls.filter(w => w.guess).map(w => w.id));
  level.openings = level.openings.filter(o => !o.guess && !gone.has(o.wallId));
  level.walls = level.walls.filter(w => !w.guess);
  level.rooms = level.rooms.filter(r => !r.guess);
}

// The outline (grid corners [i, j]) around the cells labelled k: the boundary edges chained into loops; the longest loop.
function traceCells(cell, nu, nf, k) {
  const at = (i, j) => i >= 0 && j >= 0 && i < nu && j < nf && cell[i * nf + j] === k;
  const next = new Map(), put = (a, b) => { next.set(a[0] + ',' + a[1], b); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nf; j++) {
    if (!at(i, j)) continue;
    if (!at(i, j - 1)) put([i, j], [i + 1, j]);
    if (!at(i + 1, j)) put([i + 1, j], [i + 1, j + 1]);
    if (!at(i, j + 1)) put([i + 1, j + 1], [i, j + 1]);
    if (!at(i - 1, j)) put([i, j + 1], [i, j]);
  }
  let best = [];
  const used = new Set();
  for (const s of next.keys()) {
    if (used.has(s)) continue;
    const loop = []; let cur = s;
    for (let n = 0; n < 100000 && !used.has(cur); n++) { used.add(cur); const [i, j] = cur.split(',').map(Number); loop.push([i, j]); const nx = next.get(cur); if (!nx) break; cur = nx[0] + ',' + nx[1]; }
    if (loop.length > best.length) best = loop;
  }
  // keep corners only
  return best.filter((p, n) => { const a = best[(n - 1 + best.length) % best.length], c = best[(n + 1) % best.length]; return (p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0]) !== 0; });
}
