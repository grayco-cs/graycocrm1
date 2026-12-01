// The disciplines of a plan set as LAYERS on one model: Architectural (walls, doors, rooms — the base), Structural
// (grid, columns, beams, footings), Civil / site (pad, paving, parking, curbs, utilities), Mechanical (ducts, units,
// diffusers), Plumbing (fixtures, pipes), Electrical (panels, lights), Fire protection (heads), Landscape (trees).
// project.planLayers = { on: {A: true, S: true, …}, levelMap: {n: levelId}, S: {items, grid, sheets, …}, M: {…}, …,
//                        sheets: [sheet list], uploads: [...], archive: [...], questions: [...] }
// Each layer toggles in 2D, 3D and Studio, has its own colour, and its quantities feed the matching Studio system
// (with no labor invented: the plan-only rates start at 0 for the owner to enter). A system no layer gives
// stays "figured from the drawing" and is marked "estimated, not from plans".
// No three.js here (systems.js imports it and runs in Node); the 3D layer is planlayers3d.js.

import { DISC_COLOR, DISC_NAME } from './plansheets.js';

export const LAYERS = ['A', 'S', 'C', 'M', 'P', 'E', 'FP', 'L'];
export const LAYER_NAME = { ...DISC_NAME, A: 'Architectural (base)' };
export const LAYER_COLOR = DISC_COLOR;
export const layerOn = (P, d) => !(P && P.planLayers && P.planLayers.on && P.planLayers.on[d] === false);
export const hasLayer = (P, d) => !!(P && P.planLayers && P.planLayers[d] && ((P.planLayers[d].items || []).length || P.planLayers[d].grid));
const hyp = Math.hypot;
const W_LB = s => { const m = String(s || '').match(/W\d+\s*X\s*(\d+)/i); return m ? +m[1] : 30; };

// which Studio systems each layer replaces
const REPLACES = { S: ['frame:steel', 'frame:basePlate', 'found:colFooting'], M: ['hvac', 'roof:rtu'], P: ['plumb'], E: ['elec'], FP: ['fire'], C: [], L: [] };
const SYS_OF = { S: ['frame', 'found', 'deck'], M: ['hvac', 'roof'], P: ['plumb', 'ugp'], E: ['elec'], FP: ['fire'], C: ['site'], L: ['land'] };

/**
 * Called at the end of systems.js buildSystems. ctx: { members, lines, add, line, R, steel, levels }.
 * Replaces the figured members / lines of every system a layer gives with the plans' own, tags them with the layer,
 * and marks the rest "estimated, not from plans".
 */
export function applyPlanLayers(P, ctx) {
  const PL = P.planLayers; if (!PL) return;
  const { members, lines, add, line, levels } = ctx;
  const lvl = n => { const id = PL.levelMap && PL.levelMap[n]; return levels.find(l => l.id === id) || (n === 0 ? levels[0] : null) || levels[0]; };
  const top = levels.length ? Math.max(...levels.map(l => (l.elevation || 0) + (l.height || 9))) : 10;
  const drop = (pred) => { for (let i = members.length - 1; i >= 0; i--) if (pred(members[i])) members.splice(i, 1); };
  const dropLines = (pred) => { for (let i = lines.length - 1; i >= 0; i--) if (pred(lines[i])) lines.splice(i, 1); };
  const given = new Set();
  const tag = (m, d, sheet) => Object.assign(m, { layer: d, fromPlans: true, label: m.label + (sheet ? ` · from plans ${sheet}` : ' · from plans') });
  // ---- Structural
  const S = PL.S;
  if (S && S.items && S.items.length) {
    const cols = S.items.filter(i => i.type === 'column'), beams = S.items.filter(i => i.type === 'beam'), foots = S.items.filter(i => i.type === 'footing');
    if (cols.length) {
      given.add('frame');
      drop(m => m.sys === 'frame' && m.steelPart === 'col'); drop(m => m.sys === 'found' && /Spread footing/.test(m.label || ''));
      dropLines(l => (l.sys === 'frame' && (l.key === 'basePlate' || (l.key === 'steel' && /HSS|column/i.test(l.name)))) || (l.sys === 'found' && l.key === 'colFooting'));
      let lb = 0;
      cols.forEach(c => { const h = top; lb += 27.48 * h; add(tag({ sys: 'frame', step: 6, type: 'box', cx: c.x, cy: c.y, z: 0, len: Math.max(0.5, c.w || 0.5), wid: Math.max(0.5, c.h || 0.5), h, ang: 0, label: `Column · ${Math.round(h)}′`, cost: 0, steelPart: 'col' }, 'S', c.sheet)); });
      line('frame', 'steel', lb, `from plans: ${cols.length} columns × ${Math.round(top)}′`, 'Steel columns (from plans)');
      line('frame', 'basePlate', cols.length, `from plans: ${cols.length} columns`);
    }
    if (beams.length) {
      drop(m => m.sys === 'frame' && m.steelPart === 'beam');
      dropLines(l => l.sys === 'frame' && l.key === 'steel' && /girder|edge beam/i.test(l.name));
      const bySize = {};
      beams.forEach(b => {
        const L0 = lvl(b.level), z = L0 ? (L0.elevation || 0) - 1.33 : top - 1.33, len = hyp(b.b.x - b.a.x, b.b.y - b.a.y);
        const zz = b.level === 'roof' ? top - 1.33 : z;
        add(tag({ sys: 'frame', step: 6, type: 'box', cx: (b.a.x + b.b.x) / 2, cy: (b.a.y + b.b.y) / 2, z: zz < 0 ? top - 1.33 : zz, len, wid: 0.5, h: 1.33, ang: Math.atan2(b.b.y - b.a.y, b.b.x - b.a.x), label: `${b.size} beam · ${Math.round(len)}′`, cost: 0, steelPart: 'beam' }, 'S', b.sheet));
        bySize[b.size] = (bySize[b.size] || 0) + len;
      });
      Object.entries(bySize).forEach(([sz, lf]) => line('frame', 'steel', lf * W_LB(sz), `from plans: ${Math.round(lf)} LF of ${sz}`, `${sz} beams (from plans)`));
    }
    if (foots.length) {
      given.add('found');
      foots.forEach(f => { const s = f.size || [4, 4, 1.5]; add(tag({ sys: 'found', step: 2, type: 'box', cx: f.x, cy: f.y, z: -1 - s[2], len: s[0], wid: s[1], h: s[2], ang: 0, label: `Footing ${f.mark} ${s[0]}′×${s[1]}′×${s[2]}′`, cost: 0 }, 'S', f.sheet)); });
      line('found', 'colFooting', foots.length, `from plans: ${foots.length} spread footings (${[...new Set(foots.map(f => f.mark))].join(', ')})`);
    }
  }
  // ---- Mechanical
  const M = PL.M;
  if (M && M.items && M.items.length) {
    given.add('hvac');
    drop(m => m.sys === 'hvac' || (m.sys === 'roof' && m.rtu)); dropLines(l => l.sys === 'hvac' || (l.sys === 'roof' && l.key === 'rtu'));
    let lf = 0, nd = 0, nu = 0;
    M.items.forEach(it => {
      const L0 = lvl(it.level), z = L0 ? (L0.elevation || 0) + (L0.height || 9) - 1.5 : 8;
      if (it.type === 'duct') { const len = hyp(it.b.x - it.a.x, it.b.y - it.a.y); lf += len; add(tag({ sys: 'hvac', step: 12, type: 'duct', a: { ...it.a, z }, b: { ...it.b, z }, w: Math.max(0.5, it.w), h: Math.max(0.5, it.w * 0.6), label: `Duct ${Math.round(len)} LF`, cost: 0 }, 'M', it.sheet)); }
      else if (it.type === 'diffuser') { nd++; add(tag({ sys: 'hvac', step: 12, type: 'box', cx: it.x, cy: it.y, z: z + 1.2, len: 2, wid: 2, h: 0.15, ang: 0, label: `Diffuser ${it.tag}`, cost: 0 }, 'M', it.sheet)); }
      else if (it.type === 'unit') { nu++; const roof = /RTU/.test(it.tag); add(tag({ sys: roof ? 'roof' : 'hvac', step: roof ? 8 : 12, type: 'box', cx: it.x, cy: it.y, z: roof ? top + 0.9 : z, len: 7, wid: 4.5, h: 3.6, ang: 0, label: `${it.tag}`, cost: 0, rtu: roof }, 'M', it.sheet)); }
    });
    line('hvac', 'ductLF', lf, `from plans: ${Math.round(lf)} LF of duct`);
    line('hvac', 'diffuser', nd, `from plans: ${nd} diffusers`);
    const units = [...new Set(M.items.filter(i => i.type === 'unit').map(i => i.tag))];
    const sched = (M.schedule || []).length;
    line('roof', 'rtu', Math.max(units.length, sched), `from plans: ${units.join(', ') || sched + ' in the schedule'}`);
    void nu;
  }
  // ---- Plumbing
  const Pl = PL.P;
  if (Pl && Pl.items && Pl.items.some(i => i.type === 'fixture')) {
    given.add('plumb');
    drop(m => m.sys === 'plumb' && m.type !== 'ref'); dropLines(l => l.sys === 'plumb');
    let n = 0, lf = 0;
    Pl.items.forEach(it => {
      const L0 = lvl(it.level), E = L0 ? L0.elevation || 0 : 0, H = L0 ? L0.height || 9 : 9;
      if (it.type === 'fixture') { n++; add(tag({ sys: 'plumb', step: 12, type: 'pipe', a: { x: it.x, y: it.y, z: E }, b: { x: it.x, y: it.y, z: E + H + 1 }, r: 0.09, label: `${it.tag} supply & vent`, cost: 0 }, 'P', it.sheet)); }
      else if (it.type === 'pipe') { const len = hyp(it.b.x - it.a.x, it.b.y - it.a.y); lf += len; add(tag({ sys: 'plumb', step: 12, type: 'pipe', a: { ...it.a, z: E + H - 0.5 }, b: { ...it.b, z: E + H - 0.5 }, r: 0.08, label: `${it.label} · ${Math.round(len)} LF`, cost: 0 }, 'P', it.sheet)); }
    });
    line('plumb', 'plumbFixture', n, `from plans: ${n} fixtures`);
    line('plumb', 'pipeLF', lf, `from plans: ${Math.round(lf)} LF of pipe`);
  }
  // ---- Electrical
  const El = PL.E;
  if (El && El.items && El.items.length) {
    given.add('elec');
    drop(m => m.sys === 'elec' && m.type !== 'ref'); dropLines(l => l.sys === 'elec');
    let nl = 0, np = 0;
    El.items.forEach(it => {
      const L0 = lvl(it.level), E = L0 ? L0.elevation || 0 : 0, H = L0 ? L0.height || 9 : 9;
      if (it.type === 'light') { nl++; add(tag({ sys: 'elec', step: 12, type: 'box', cx: it.x, cy: it.y, z: E + Math.min(H, 10) - 0.25, len: it.w || 2, wid: it.h || 4, h: 0.2, ang: 0, label: `Light ${it.size}`, cost: 0, light: true }, 'E', it.sheet)); }
      else if (it.type === 'panel') { np++; add(tag({ sys: 'elec', step: 12, type: 'box', cx: it.x, cy: it.y, z: E + 4, len: 1.4, wid: 0.5, h: 2.4, ang: 0, label: it.tag, cost: 0 }, 'E', it.sheet)); }
    });
    line('elec', 'lightFixture', nl, `from plans: ${nl} light fixtures`);
    line('elec', 'panel', np, `from plans: ${np} panels`);
  }
  // ---- Fire protection
  const Fp = PL.FP;
  if (Fp && Fp.items && Fp.items.length) {
    given.add('fire');
    drop(m => m.sys === 'fire'); dropLines(l => l.sys === 'fire');
    Fp.items.forEach(it => { const L0 = lvl(it.level), z = L0 ? (L0.elevation || 0) + (L0.height || 9) - 0.2 : 9; add(tag({ sys: 'fire', step: 12, type: 'pipe', a: { x: it.x, y: it.y, z: z + 0.6 }, b: { x: it.x, y: it.y, z }, r: 0.08, label: 'Sprinkler head', cost: 0 }, 'FP', it.sheet)); });
    line('fire', 'sprinklerHead', Fp.items.length, `from plans: ${Fp.items.length} heads`);
  }
  // ---- Civil / site
  const C = PL.C;
  if (C && C.items && C.items.length) {
    given.add('site');
    let sf = 0, cl = 0, ul = 0;
    C.items.forEach(it => {
      if (it.type === 'paving') { sf += it.area; add(tag({ sys: 'site', step: 1, type: 'poly', pts: it.pts.map(p => ({ x: p[0], y: p[1] })), z: -0.95, thick: 0.3, label: `${it.label} · ${Math.round(it.area).toLocaleString()} SF`, cost: 0 }, 'C', it.sheet)); }
      else if (it.type === 'curb') { const len = hyp(it.b.x - it.a.x, it.b.y - it.a.y); cl += len; add(tag({ sys: 'site', step: 16, type: 'box', cx: (it.a.x + it.b.x) / 2, cy: (it.a.y + it.b.y) / 2, z: -1, len, wid: 0.5, h: 0.5, ang: Math.atan2(it.b.y - it.a.y, it.b.x - it.a.x), label: 'Curb', cost: 0 }, 'C', it.sheet)); }
      else if (it.type === 'utility') { const len = hyp(it.b.x - it.a.x, it.b.y - it.a.y); ul += len; add(tag({ sys: 'site', step: 3, type: 'pipe', a: { ...it.a, z: -4 }, b: { ...it.b, z: -4 }, r: 0.25, label: `${it.label} · ${Math.round(len)} LF`, cost: 0 }, 'C', it.sheet)); }
    });
    line('site', 'paving', sf, `from plans: ${Math.round(sf).toLocaleString()} SF`);
    if (C.counts && C.counts.parking) line('site', 'parkingStall', C.counts.parking, `from plans: ${C.counts.parking} spaces`);
    line('site', 'curb', cl, `from plans: ${Math.round(cl)} LF`);
    line('site', 'siteUtility', ul, `from plans: ${Math.round(ul)} LF`);
  }
  const Ld = PL.L;
  if (Ld && Ld.items && Ld.items.length) { given.add('land'); line('land', 'tree', Ld.items.filter(i => i.type === 'tree').length, 'from plans'); }
  // everything a layer does not give: estimated, not from plans
  lines.forEach(l => { if (!l.fromPlansMark && !/^from plans/.test(l.detail || '') && !given.has(l.sys) && ['frame', 'found', 'deck', 'hvac', 'plumb', 'elec', 'fire', 'site', 'land', 'ugp', 'roof'].includes(l.sys)) { l.detail = (l.detail ? l.detail + ' · ' : '') + 'estimated, not from plans'; l.estimated = true; } else if (/^from plans/.test(l.detail || '')) l.fromPlans = true; });
  members.forEach(m => { if (!m.layer && !m.ref && ['frame', 'found', 'deck', 'hvac', 'plumb', 'elec', 'fire', 'site', 'land', 'ugp'].includes(m.sys) && !given.has(m.sys)) m.estimated = true; });
  void REPLACES; void SYS_OF;
}

// ---------------------------------------------------------------- 2D: the layers and the unverified marks on the plan
export function drawLayers2D(view, P, level) {
  const PL = P.planLayers, c = view.ctx, T = p => view.toScreen(p), s = view.view.scale;
  if (PL) {
    const n = Object.keys(PL.levelMap || {}).find(k => PL.levelMap[k] === level.id);
    const here = it => it.level == null || String(it.level) === String(n) || (it.levels && it.levels.map(String).includes(String(n))) || (it.type === 'footing' && String(n) === String(Math.min(...Object.keys(PL.levelMap || { 1: 1 }).map(Number))));
    c.save();
    // grid first
    if (PL.S && PL.S.grid && layerOn(P, 'S')) {
      const G = PL.S.grid, xs = G.xs.map(g => g.x), ys = G.ys.map(g => g.y), x0 = Math.min(...xs) - 8, x1 = Math.max(...xs) + 8, y0 = Math.min(...ys) - 8, y1 = Math.max(...ys) + 8;
      c.strokeStyle = LAYER_COLOR.S; c.globalAlpha = 0.7; c.lineWidth = 1; c.setLineDash([10, 4, 2, 4]);
      G.xs.forEach(g => { const a = T({ x: g.x, y: y0 }), b = T({ x: g.x, y: y1 }); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); });
      G.ys.forEach(g => { const a = T({ x: x0, y: g.y }), b = T({ x: x1, y: g.y }); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); });
      c.setLineDash([]); c.globalAlpha = 1; c.fillStyle = LAYER_COLOR.S; c.font = '600 11px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const bub = (p, t) => { c.beginPath(); c.arc(p.x, p.y, 10, 0, Math.PI * 2); c.strokeStyle = LAYER_COLOR.S; c.stroke(); c.fillText(t, p.x, p.y); };
      G.xs.forEach(g => bub(T({ x: g.x, y: y0 - 1.5 }), g.label)); G.ys.forEach(g => bub(T({ x: x0 - 1.5, y: g.y }), g.label));
      c.textBaseline = 'alphabetic';
    }
    ['C', 'L', 'S', 'M', 'P', 'E', 'FP'].forEach(d => {
      const Ly = PL[d]; if (!Ly || !Ly.items || !layerOn(P, d)) return;
      c.strokeStyle = c.fillStyle = LAYER_COLOR[d]; c.lineWidth = 1.2;
      Ly.items.forEach(it => {
        if (!(d === 'C' || d === 'L') && !here(it)) return;
        if (it.pts) { c.globalAlpha = 0.25; c.beginPath(); it.pts.forEach((p, i) => { const q = T({ x: p[0], y: p[1] }); i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y); }); c.closePath(); if (it.type === 'paving') c.fill(); c.globalAlpha = 0.9; c.stroke(); c.globalAlpha = 1; return; }
        if (it.a) {
          const a = T(it.a), b = T(it.b);
          if (it.type === 'duct') { const L = hyp(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L * it.w * s / 2, ny = (b.x - a.x) / L * it.w * s / 2; c.beginPath(); c.moveTo(a.x + nx, a.y + ny); c.lineTo(b.x + nx, b.y + ny); c.moveTo(a.x - nx, a.y - ny); c.lineTo(b.x - nx, b.y - ny); c.stroke(); return; }
          c.setLineDash(it.type === 'utility' || it.type === 'pipe' ? [8, 4] : []); c.lineWidth = it.type === 'beam' ? 2.5 : 1.4; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]); c.lineWidth = 1.2; return;
        }
        const p = T(it), r = Math.max(3, (it.type === 'column' ? (it.w || 1) : it.type === 'tree' ? 3 : 1.2) * s / 2);
        if (it.type === 'column') c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
        else if (it.type === 'footing') { const sz = (it.size ? it.size[0] : 4) * s; c.setLineDash([4, 3]); c.strokeRect(p.x - sz / 2, p.y - sz / 2, sz, sz); c.setLineDash([]); }
        else if (it.type === 'light') { const w = (it.w || 2) * s, h = (it.h || 4) * s; c.strokeRect(p.x - w / 2, p.y - h / 2, w, h); }
        else if (it.type === 'head') { c.beginPath(); c.arc(p.x, p.y, 2.5, 0, Math.PI * 2); c.fill(); }
        else if (it.type === 'unit' || it.type === 'panel') { c.fillRect(p.x - 7, p.y - 5, 14, 10); c.font = '600 10px Inter, sans-serif'; c.textAlign = 'left'; c.fillText(it.tag, p.x + 9, p.y + 4); }
        else { c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.stroke(); }
      });
    });
    c.restore();
  }
  // unverified: dashed magenta + "?"
  const qs = (P.planQuestions || []).filter(q => q.answer == null);
  if (!qs.length) return;
  const open = new Set(qs.map(q => q.id)), un = o => (o.unverified || []).some(id => open.has(id));
  c.save(); c.strokeStyle = '#ff3df2'; c.fillStyle = '#ff3df2'; c.setLineDash([6, 4]); c.lineWidth = 2; c.font = '700 12px Inter, sans-serif'; c.textAlign = 'center';
  const badge = p => { c.save(); c.setLineDash([]); c.beginPath(); c.arc(p.x, p.y, 9, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillText('?', p.x, p.y + 4); c.restore(); };
  level.rooms.filter(un).forEach(r => { c.beginPath(); r.points.forEach((p, i) => { const q = T(p); i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y); }); c.closePath(); c.stroke(); const m = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 }); badge({ ...T(m), y: T(m).y - 26 }); });
  level.walls.filter(un).forEach(w => { const a = T(w.a), b = T(w.b); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); badge({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); });
  level.openings.filter(un).forEach(o => { const w = level.walls.find(x => x.id === o.wallId); if (!w) return; const p = T({ x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }); c.beginPath(); c.arc(p.x, p.y, Math.max(10, o.width * s / 2), 0, Math.PI * 2); c.stroke(); badge({ x: p.x + 12, y: p.y - 12 }); });
  c.restore();
}
