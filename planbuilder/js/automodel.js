// 🧊 The auto takeoff's 3D model (patch AUTOTAKEOFF, owner add-on): the plan set the auto takeoff read → a PlanBuilder project,
// built the same way 📐 Import → plan set → Build does it (planset.js build(), target "new"): one level per floor plan with
// its height, walls / doors / windows / rooms through planimport.applyImport, the schedules over the build standards
// (applyPlanSpec, applyStandards), an auto roof, the discipline layers and the plan questions. No new 3D engine: PlanBuilder
// opens this project and shows it with its own 3D (view3d.js + planlayers3d.js, Studio).
// What the auto takeoff left BLANK is marked: each blank item becomes a plan question (kind 'autotakeoff') and the rooms /
// openings it is about carry it in .unverified — PlanBuilder draws those dashed magenta "?" in 2D and with a magenta marker
// in 3D (planlayers3d.js) until the question is answered.
// Plain functions (no DOM): the CRM page runs it after the takeoff, the tests run it in Node.
import { addWall, addOpening, addRoom, swingDoorsIntoRooms, autoRoof, fromTemplate, newLevel, restack } from './model.js';
import { applyImport } from './planimport.js';
import { applyPlanSpec, matchProduct } from './planspec.js';
import { applyStandards } from './standards.js';
import { DEFAULT_CATALOG } from './catalog.js';
import { roofPitchFrom } from './planreader.js';

const xf = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const hash = t => { let h = 5381; t = String(t); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const norm = v => String(v || '').toLowerCase().replace(/\broom\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * set: planreader.buildSet output · record: autotakeoff.buildRecord output (for the blank items) · meta: { jobId, name, catalog }
 * → { project, model3d: { levels, rooms, walls, openings, blankMarked, flags } }
 */
export function projectFromSet(set, record, meta = {}) {
  const cat = meta.catalog || DEFAULT_CATALOG, find = id => cat.find(p => p.id === id), pick = (...ids) => ids.map(find).find(Boolean) || null;
  const prods = { door: pick('dr-int-6p'), extDoor: pick('dr-ext-steel'), window: pick('wn-sh-3050'), garage: pick('dr-garage-16'), cased: pick('op-cased', 'dr-int-6p') };
  const P = fromTemplate('blank', cat);
  P.name = (meta.name || 'Auto takeoff') + ' (auto)';
  P.id = 'auto_' + String(meta.jobId || 'job').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  if (meta.jobId) P.crmJob = { pid: String(meta.jobId), name: meta.jobName || '', kind: 'job' };
  P.autoTakeoff = { jobId: String(meta.jobId || ''), at: record && record.at || new Date().toISOString() };
  const commercial = !!set.grid || (set.sheets || []).some(s => ['M', 'E', 'P', 'FP', 'C'].includes(s.disc)) || set.levels.some(L => L.plan.rooms.some(r => /suite|lobby|tenant|office|conference|corridor|restroom|\bmen\b|women/i.test(r.name)));
  const resi = set.levels.some(L => L.plan.rooms.some(r => /bed|kitchen|living|family/i.test(r.name)));
  if (commercial && !resi) P.type = 'commercial-new';
  const flags = [];
  const res = { walls: 0, doors: 0, windows: 0, rooms: 0 };
  const PL = P.planLayers = { on: { A: true }, levelMap: {}, sheets: (set.sheets || []).map(s => ({ i: s.i, number: s.number, title: s.title, disc: s.disc, kind: s.kind })), uploads: [], archive: [] };
  if (!set.levels.length) { flags.push('No floor plan was read — no 3D model.'); return { project: null, model3d: { levels: 0, flags } }; }
  if (set.autoSite) P.autoSite = JSON.parse(JSON.stringify(set.autoSite));   /* + AUTOTAKEOFF round 4: decks / railings / stairs for the 3D view */
  P.roofs = [];
  const built = set.levels.map((Ls, n) => {
    const L = n === 0 ? P.levels[0] : newLevel(Ls.name, Ls.height, 0);
    if (n === 0) { P.levels = [L]; L.walls = []; L.openings = []; L.rooms = []; L.items = []; } else P.levels.push(L);
    L.name = Ls.name; L.height = Math.round(Ls.height * 12) / 12; L.heightSrc = Ls.heightSrc;
    L.planSrc = { sheet: Ls.sheet, ftPerPt: Ls.scale && Ls.scale.ftPerPt, page: Ls.page, m: Array.isArray(Ls.m) ? Ls.m.slice(0, 6) : null };   /* + PBSHELL: sheet point → feet, so a line opens its sheet at that spot */
    const plan = { ...Ls.plan, walls: Ls.plan.walls.filter(w => !w.deleted) };
    if (plan.walls.length !== Ls.plan.walls.length) { const map = new Map(); Ls.plan.walls.forEach((w, i) => { if (!w.deleted) map.set(i, map.size); }); plan.openings = Ls.plan.openings.filter(o => map.has(o.wall)).map(o => ({ ...o, wall: map.get(o.wall) })); }
    plan.openings = plan.openings.map(o => ({ ...o, type: o.type === 'window' ? 'window' : 'door' }));
    const r = applyImport(L, plan, P.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, prods, { height: 0 });
    Object.keys(res).forEach(k => { res[k] += r[k] || 0; });
    L.rooms.forEach((rm, i) => { const s0 = plan.rooms[i]; if (s0) { if (s0.unit) rm.unit = s0.unit; if (s0.nameGuess) rm.nameGuess = s0.nameGuess; } });   /* + ROUND 5: unit tag / guessed name */
    L.rooms.forEach((rm, i) => { const src = plan.rooms[i]; if (src && src.ceiling) { rm.height = Math.round(src.ceiling.height * 12) / 12; rm.plan = { ...(rm.plan || {}), height: rm.height }; if (/GYP|GWB|DRYWALL/.test(src.ceiling.type)) rm.plan.gypCeiling = true; else { const pr = matchProduct(src.ceiling.type, 'ceiling', cat); if (pr) rm.plan.ceiling = pr.id; } } });
    PL.levelMap[Ls.n] = L.id;
    if (Ls.doubtful && Ls.doubtful.length) L.doubtfulWalls = Ls.doubtful.slice(0, 3000).map(w => ({ a: { x: +w.a.x.toFixed(2), y: +w.a.y.toFixed(2) }, b: { x: +w.b.x.toFixed(2), y: +w.b.y.toFixed(2) } }));   /* + AUTOTAKEOFF: drawn faint, never counted */
    if (Ls.wallCheck) L.wallCheck = Ls.wallCheck;
    if (Ls.wallsRead) L.wallsRead = { sure: Ls.wallsRead.sure, sheet: Ls.sheet, why: Ls.wallsRead.why };   /* patch WALLSTOP: takeoff.js gives no wall amount from a floor that is not sure */
    return { L, Ls };
  });
  restack(P);
  built.forEach(({ L, Ls }) => {
    const sheet = (set.sheets || []).find(s => s.number === Ls.sheet && (Ls.page == null || s.i === Ls.page) && (Ls.view == null || (s.view && s.view.n === Ls.view))) || (set.sheets || []).find(s => s.number === Ls.sheet), m = Ls.m;   /* + PBSWEEP: the level's own view of a two-plan sheet */
    const labels = sheet && m ? sheet.texts.map(t => ({ ...xf(m, t.cx ?? t.x, t.cy ?? t.y), text: t.text })) : [];
    try { applyPlanSpec(P, L, set.spec, cat, labels); } catch (e) { flags.push('Schedules could not be put on ' + L.name + '.'); }
    const marks = new Set([...(set.spec.doors || []), ...(set.spec.windows || [])].map(r => String(r.mark || '').toUpperCase()).filter(Boolean));
    L.openings.forEach(o => { const w = L.walls.find(x => x.id === o.wallId); if (!w) return; const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; let best = null, bd = 4.5; labels.forEach(l => { const t = String(l.text).toUpperCase(); if (!marks.has(t)) return; const d = Math.hypot(l.x - c.x, l.y - c.y); if (d < bd) { bd = d; best = t; } }); if (best) o.planMark = best; });
  });
  try { applyStandards(P, cat, null, { only: 'new', levels: P.levels, settings: true }); } catch (e) { flags.push('Build standards were not applied.'); }
  P.levels.forEach(L => L.rooms.forEach(r => { if (r.plan && r.plan.gypCeiling) { r.ceilingId = ''; if (r.std) delete r.std.ceiling; } }));
  const pitchRead = (() => { try { return roofPitchFrom(set.sheets); } catch (e) { return null; } })(), comm = P.type && /^commercial/.test(P.type);
  try { autoRoof(P, P.levels[P.levels.length - 1], comm ? { style: 'flat', pitch: 0.25, overhang: 0 } : { style: 'gable', pitch: pitchRead ? pitchRead.rise : 6, overhang: 1 }); } catch (e) { flags.push('No roof could be framed (a model without a roof).'); }
  /* + AUTOTAKEOFF round 3: the pitch only from a printed slope ratio — else the roof is drawn as a placeholder and asked */
  (P.roofs || []).forEach(r => { r.fromWalls = true; if (comm) return; if (pitchRead) r.pitchFrom = { sheet: pitchRead.sheet, text: pitchRead.text }; else r.pitchUnknown = true; });
  if (!comm && (P.roofs || []).length) P.roofPitch = pitchRead ? { rise: pitchRead.rise, sheet: pitchRead.sheet, text: pitchRead.text, others: pitchRead.others } : { rise: null, why: 'no slope ratio (x:12) is printed on the roof plan, elevations or sections' };
  Object.entries(set.layers || {}).forEach(([d, Lr]) => { PL[d] = Lr; PL.on[d] = true; });
  if (set.grid || set.baseBox) PL.frame = { grid: set.grid || null, baseBox: set.baseBox || null };
  // the plan questions, + one per blank auto takeoff item, on the elements they are about
  P.planQuestions = (set.questions || []).map(q => { const o = { ...q }; delete o.affects; return o; });
  if (P.roofPitch && P.roofPitch.rise == null) P.planQuestions.push({ id: 'roofpitch', kind: 'roof', sheet: '', key: 'roofPitch', text: 'Roof pitch: no slope ratio (x:12) is printed on the roof plan, elevations or sections — the 3D roof is a placeholder until it is given.', input: 'number' });
  let marked = 0;
  const mark = (o, id) => { o.unverified = [...new Set([...(o.unverified || []), id])]; marked++; };
  Object.entries((record && record.trades) || {}).forEach(([trade, tr]) => (tr.items || []).filter(i => i.qty == null).forEach(it => {
    const id = 'at' + hash(trade + '|' + it.item);
    P.planQuestions.push({ id, kind: 'autotakeoff', sheet: it.ref || '', text: `Auto takeoff (${trade}): "${it.item}" is blank — ${it.method}${it.alt ? ' (' + it.alt.map(a => (a.method || a.room) + ' ' + (a.qty == null ? '?' : a.qty)).join(' vs. ') + ')' : ''}.`, suggestion: null, input: 'text' });
    const names = new Set((it.rooms || []).map(norm));
    (it.alt || []).forEach(a => { if (a.room) names.add(norm(a.room)); });
    P.levels.forEach(L => {
      if (names.size) L.rooms.forEach(r => { if (names.has(norm(r.name))) mark(r, id); });
      if (it.mark) L.openings.forEach(o => { if (o.planMark === String(it.mark).toUpperCase()) mark(o, id); });
      if (/nothing drawn/i.test(it.item)) L.openings.forEach(o => { if ((o.unverified || []).length) mark(o, id); });
      if (/no tag/i.test(it.item)) L.openings.forEach(o => { if (!o.planMark && (trade === 'windows') === (o.type === 'window')) mark(o, id); });
    });
  }));
  const counts = P.levels.reduce((a, L) => ({ walls: a.walls + L.walls.length, openings: a.openings + L.openings.length, rooms: a.rooms + L.rooms.length }), { walls: 0, openings: 0, rooms: 0 });
  return { project: P, model3d: { levels: P.levels.length, ...counts, roofs: P.roofs.length, layers: Object.keys(set.layers || {}), blankMarked: marked, flags } };
}
