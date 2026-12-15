// PBEASY — the SETUP QUESTIONS PlanBuilder asks before a takeoff, an auto estimate or the 3D, so it asks instead of guessing.
// Pure functions (no DOM): the tests run them in Node.
//   • Every answer is { value, src, at, by }: src 'plans' (read from the plan set), 'job' (the CRM job / lead), 'drawing'
//     (measured from what is drawn), 'you' (typed / picked here). Nothing is ever filled in from a default.
//   • A question nobody can answer yet is a "Needs info" line — never a guess.
//   • Saved on the plan (project.setup) and so with its estimate (the plan record the CRM keeps), reused next time.
// Owner rules kept here: no labor, prices or quantities are made up; labor is "Sub needed" unless the Rate Book has it;
// the GC block only when GrayCo is the prime.

import { polyArea, fmtFtIn, parseFtIn, wallLength, bbox } from './geom.js';

export const JOB_TYPES = [
  ['residential', 'Residential remodel'], ['kitchenbath', 'Kitchen / bath'], ['newhome', 'New home / new construction'],
  ['addition', 'Addition'], ['commercial', 'Commercial TI / build-out'], ['commercial-new', 'Commercial new build'],
  ['insurance', 'Insurance / restoration'], ['roofing', 'Roofing'],
];
// our job type → PlanBuilder's kind of job (model.js PROJECT_TYPES)
export const TYPE_TO_PROJECT = { residential: 'remodel', kitchenbath: 'kitchenbath', newhome: 'newhome', addition: 'addition', commercial: 'commercial', 'commercial-new': 'commercial-new', insurance: 'remodel', roofing: 'remodel' };
export const TRADES = [['framing', 'Framing'], ['drywall', 'Drywall'], ['paint', 'Paint'], ['flooring', 'Flooring'], ['ceilings', 'Ceilings'], ['doors', 'Doors & trim'], ['cabinets', 'Cabinets / counters'], ['plumbing', 'Plumbing'], ['electrical', 'Electrical'], ['hvac', 'HVAC'], ['roofing', 'Roofing'], ['demo', 'Demolition']];
export const CEILINGS = [['drywall', 'Drywall (painted)'], ['act', 'ACT grid (2×4 / 2×2)'], ['open', 'Open to structure'], ['existing', 'Existing — no work']];
export const FLOORS = [['lvp', 'LVP'], ['carpet', 'Carpet'], ['tile', 'Tile'], ['wood', 'Hardwood'], ['vct', 'VCT / LVT'], ['concrete', 'Sealed concrete'], ['existing', 'Existing — no work']];
export const ROOFS = [['none', 'No roof in the model'], ['gable', 'Gable'], ['hip', 'Hip'], ['shed', 'Shed'], ['flat', 'Flat']];
export const SHEET_KINDS = [['plan', 'Floor plan'], ['elevation', 'Elevation'], ['rcp', 'Ceiling plan (RCP)'], ['other', 'Other / skip']];
// PBTRADES (owner 12/15): two more setup questions that feed the trade drafts instead of "Needs info" lines when answered
export const FOUNDATIONS = [['slab', 'Slab on grade'], ['crawlspace', 'Crawl space'], ['basement', 'Basement'], ['piers', 'Piers / pier & beam'], ['unknown', 'Unknown']];
export const SERVICE_AMPS = [['100', '100 A'], ['150', '150 A'], ['200', '200 A'], ['400', '400 A'], ['unknown', 'Unknown']];
export const FIXTURES = [['shower', 'Shower'], ['tub', 'Tub'], ['vanity2', 'Double vanity'], ['vanity1', 'Single vanity'], ['toilet', 'Toilet']];
export const SRC_LABEL = { plans: 'from plans', job: 'from the job', drawing: 'from the drawing', photo: 'from the photo', you: 'you entered' };

const r1 = v => Math.round(v * 10) / 10;
const s = v => String(v == null ? '' : v).trim();
export const isRemodel = P => !!(P && P.setup && P.setup.remodel) || (P && P.setup && P.setup.answers && P.setup.answers.jobType && /residential|kitchenbath|insurance/.test(P.setup.answers.jobType.value) && hasExisting(P));
export const hasExisting = P => (P.levels || []).some(L => L.walls.some(w => w.phase === 'existing'));

/** The questions for this plan, in order. Each: { key, label, kind: 'choice'|'multi'|'ftin'|'number'|'text'|'scale'|'sheetkind'|'yesno', opts, level, sheet, group } */
export function questionsFor(P) {
  const Q = [];
  const add = q => Q.push(q);
  add({ key: 'jobType', group: 'Job', label: 'What kind of job is it?', kind: 'choice', opts: JOB_TYPES });
  add({ key: 'scope', group: 'Job', label: 'What are we pricing?', kind: 'scope', opts: TRADES });
  add({ key: 'prime', group: 'Job', label: 'Are we the prime (GC) or a sub?', kind: 'choice', opts: [['prime', 'Prime / GC'], ['sub', 'Sub to another GC']], help: 'The GC block (precon, mobilization, supervision) is added only when we are the prime.' });
  add({ key: 'sf', group: 'Building', label: 'Building size (SF)', kind: 'number', unit: 'SF' });
  add({ key: 'stories', group: 'Building', label: 'Stories', kind: 'number' });
  (P.levels || []).forEach(L => add({ key: 'wallHeight_' + L.id, group: 'Building', label: `Wall height — ${L.name}`, kind: 'ftin', level: L.id }));
  add({ key: 'roof', group: 'Building', label: 'Roof (for the 3D)', kind: 'choice', opts: ROOFS });
  add({ key: 'roofPitch', group: 'Building', label: 'Roof pitch (x / 12)', kind: 'number', unit: '/12', when: a => a.roof && !/none|flat/.test(a.roof.value) });
  const sheets = planSheets(P);
  sheets.forEach(sh => {
    add({ key: 'sheetKind_' + sh.number, group: 'Sheets', label: `${sh.number} — ${sh.title || 'sheet'}: what is it?`, kind: 'sheetkind', opts: SHEET_KINDS, sheet: sh.number });
    if (sh.kind === 'plan' || sh.kind === 'rcp' || sh.kind === 'elevation') add({ key: 'sheetScale_' + sh.number, group: 'Sheets', label: `${sh.number}: drawing scale`, kind: 'scale', read: sh.scale || '', sheet: sh.number });
  });
  if (P.planPhoto) add({ key: 'photoScale', group: 'Sheets', label: 'Photo of the plan: scale', kind: 'scale', read: P.planPhoto.scaleLabel || '', sheet: 'photo' });
  if (!isRemodel(P)) add({ key: 'foundation', group: 'Building', label: 'Foundation type', kind: 'choice', opts: FOUNDATIONS });
  add({ key: 'serviceAmps', group: 'Building', label: 'Electrical service (amps)', kind: 'choice', opts: SERVICE_AMPS });
  add({ key: 'ceiling', group: 'Finishes', label: 'Ceiling type where the plans don’t say', kind: 'choice', opts: CEILINGS });
  add({ key: 'flooring', group: 'Finishes', label: 'Flooring where the plans don’t say', kind: 'choice', opts: FLOORS });
  if (isRemodel(P)) remodelQuestions(P).forEach(add);
  return Q;
}

/** Remodel questions (the existing plan + the changes marked on it). */
export function remodelQuestions(P) {
  const Q = [], L = (P.levels || [])[0]; if (!L) return Q;
  const ch = (P.setup && P.setup.changes) || [];
  if (ch.some(c => c.kind === 'convert' && /bath/i.test(c.to)) || ch.some(c => c.kind === 'split')) Q.push({ key: 'fixtures', group: 'Remodel', label: 'Bath fixtures wanted', kind: 'multi', opts: FIXTURES });
  if (ch.some(c => /closet/i.test(c.to || '') || /closet/i.test(c.names || ''))) Q.push({ key: 'closetSize', group: 'Remodel', label: 'Closet size (W × D)', kind: 'text', ph: "6' x 5'" });
  if (ch.some(c => c.kind === 'split')) Q.push({ key: 'splitLine', group: 'Remodel', label: 'Where does the split line go?', kind: 'split' });
  Q.push({ key: 'ceilingHeight', group: 'Remodel', label: 'Ceiling height in the remodel', kind: 'ftin' });
  L.walls.filter(w => w.phase === 'demo').forEach(w => Q.push({ key: 'loadBearing_' + w.id, group: 'Remodel', label: `Is the wall being removed (${fmtFtIn(wallLength(w))}) load-bearing?`, kind: 'choice', opts: [['no', 'No'], ['yes', 'Yes — needs a header / engineer'], ['unknown', 'Don’t know — check on site']], wall: w.id }));
  if (L.openings.some(o => o.phase === 'new' && o.type !== 'window')) Q.push({ key: 'doorSwing', group: 'Remodel', label: 'New doors swing', kind: 'choice', opts: [['in', 'Into the room'], ['out', 'Out of the room'], ['pocket', 'Pocket / barn'], ['shown', 'As drawn']] });
  return Q;
}

/** The sheets of a read plan set (number, title, kind, scale label) — floor plans, ceiling plans and elevations only. */
export function planSheets(P) {
  const PL = P.planLayers; if (!PL || !Array.isArray(PL.sheets)) return [];
  return PL.sheets.filter(sh => sh && sh.number && ['plan', 'rcp', 'elevation'].includes(sh.kind)).slice(0, 24);
}

// ---------------------------------------------------------------- what we can tell without asking
const JOBTYPE_FROM_TEXT = [[/roof/i, 'roofing'], [/insur|claim|water|fire|restor/i, 'insurance'], [/kitchen|bath/i, 'kitchenbath'], [/new\s*(home|const|build)|custom\s*home/i, 'newhome'], [/addition/i, 'addition'], [/\bti\b|tenant|commercial|build.?out|office|retail|suite/i, 'commercial'], [/remodel|renov/i, 'residential']];
export function jobTypeFromText(t) { t = s(t); if (!t) return ''; const m = JOBTYPE_FROM_TEXT.find(([re]) => re.test(t)); return m ? m[1] : ''; }

/**
 * Pre-filled answers: only what the plans, the job or the drawing actually say. job: { type, name, sf, role } from the CRM (optional).
 * Never overwrites an answer the person entered.
 */
export function prefill(P, job) {
  const out = {}, put = (k, value, src) => { if (value == null || value === '' || (typeof value === 'number' && !isFinite(value))) return; out[k] = { value, src }; };
  const fromPlans = !!(P.planLayers && Array.isArray(P.planLayers.sheets) && P.planLayers.sheets.length);
  const fromPhoto = !!P.planPhoto;
  if (job) {
    put('jobType', jobTypeFromText(job.type) || jobTypeFromText(job.name), 'job');
    if (+job.sf > 0) put('sf', Math.round(+job.sf), 'job');
    if (/^(prime|gc|general)/i.test(s(job.role))) put('prime', 'prime', 'job'); else if (/^sub/i.test(s(job.role))) put('prime', 'sub', 'job');
  }
  const area = (P.levels || []).reduce((a, L) => a + L.rooms.filter(r => !r.outdoor && r.phase !== 'demo').reduce((b, r) => b + polyArea(r.points), 0), 0);
  if (area > 0 && !out.sf) put('sf', Math.round(area), fromPlans ? 'plans' : fromPhoto ? 'photo' : 'drawing');
  if ((fromPlans || fromPhoto) && (P.levels || []).some(L => L.walls.length)) put('stories', P.levels.filter(L => L.walls.length).length, fromPlans ? 'plans' : 'photo');
  (P.levels || []).forEach(L => { if (L.heightSrc && !/standard|default|guess/i.test(L.heightSrc) && L.height > 0) put('wallHeight_' + L.id, fmtFtIn(L.height), 'plans'); });
  planSheets(P).forEach(sh => { if (sh.kind) put('sheetKind_' + sh.number, sh.kind, 'plans'); });
  return out;
}

/** Every answer for the plan: what was entered wins, then the pre-fill. */
export function answersFor(P, job) {
  const mine = (P.setup && P.setup.answers) || {}, pre = prefill(P, job), all = {};
  Object.keys(pre).forEach(k => { all[k] = pre[k]; });
  Object.keys(mine).forEach(k => { if (mine[k] && mine[k].value != null && mine[k].value !== '') all[k] = mine[k]; });
  return all;
}
const answered = (a, q) => { const x = a[q.key]; if (!x || x.value == null || x.value === '') return false; if (Array.isArray(x.value)) return x.value.length > 0 || q.kind === 'multi'; if (q.kind === 'scale') return x.value === 'ok' || x.value === 'nts' || /^set:/.test(x.value); if (x.value === 'unknown') return false; return true; };

/** The lines still to answer — "Needs info", never a guess. → [{ key, label, group, why }] */
export function needsInfo(P, job) {
  const a = answersFor(P, job);
  return questionsFor(P).filter(q => !q.when || q.when(a)).filter(q => !answered(a, q)).map(q => ({ key: q.key, label: q.label, group: q.group,
    why: q.kind === 'scale' ? (q.read ? `Read ${q.read} — confirm it or set it by measuring a known dimension` : 'No scale read — set it by measuring a known dimension') : (a[q.key] && a[q.key].value === 'unknown' ? 'Not known yet — check on site' : 'Not on the plans or the job') }));
}

/** Save one answer (the person's): { value, src: 'you', at, by }. */
export function setAnswer(P, key, value, by) {
  P.setup = P.setup || { v: 1, answers: {}, changes: [] };
  P.setup.answers = P.setup.answers || {};
  P.setup.answers[key] = { value, src: 'you', at: new Date().toISOString(), by: by || '' };
  return P.setup.answers[key];
}
/** Keep the pre-filled answers too (so they are saved with the plan and reused), marked with where they came from. */
export function keepPrefill(P, job) {
  P.setup = P.setup || { v: 1, answers: {}, changes: [] }; P.setup.answers = P.setup.answers || {};
  const pre = prefill(P, job);
  Object.keys(pre).forEach(k => { if (!P.setup.answers[k]) P.setup.answers[k] = { ...pre[k], at: new Date().toISOString() }; });
}

/**
 * What the answers change on the model — only answers someone gave or the plans gave (never a default):
 * wall heights, job type, ceiling height of the remodel. → list of what changed (strings).
 */
export function applySetup(P, job) {
  const a = answersFor(P, job), did = [];
  (P.levels || []).forEach(L => {
    const x = a['wallHeight_' + L.id]; const h = x && parseFtIn(String(x.value));
    if (h > 3 && h < 60 && Math.abs((L.height || 0) - h) > 1e-6) { L.height = Math.round(h * 12) / 12; L.heightSrc = x.src === 'you' ? 'you entered' : L.heightSrc; did.push(`${L.name}: walls ${fmtFtIn(L.height)}`); }
  });
  const ch = a.ceilingHeight && parseFtIn(String(a.ceilingHeight.value));
  if (ch > 3 && ch < 40 && P.levels[0] && !a['wallHeight_' + P.levels[0].id]) { P.levels[0].height = Math.round(ch * 12) / 12; did.push(`ceiling ${fmtFtIn(ch)}`); }
  if (a.jobType && TYPE_TO_PROJECT[a.jobType.value] && P.type !== TYPE_TO_PROJECT[a.jobType.value]) { P.type = TYPE_TO_PROJECT[a.jobType.value]; did.push('kind of job'); }
  let z = 0; (P.levels || []).forEach((L, i) => { if (i === 0) z = L.elevation || 0; L.elevation = z; z += L.height + 1; });
  return did;
}

/** The GC block is only for a prime job. Unknown → ask (never add GC lines on a guess). */
export function gcBlock(P, job) { const a = answersFor(P, job); return !a.prime ? 'ask' : a.prime.value === 'prime' ? 'yes' : 'no'; }

/** A scale answer → feet per drawing unit when set by measuring ("set:<ft>/<units>"), else null. */
export function scaleFromMeasure(knownFt, measuredUnits) { const k = +knownFt / +measuredUnits; return k > 0 && isFinite(k) ? k : null; }

/** One-line questions for the takeoff: setup lines still open + levels whose height is a standard, low-confidence plan questions. */
export function inlineQuestions(P, job, max = 4) {
  const out = [], a = answersFor(P, job);
  (P.levels || []).forEach(L => { if (L.walls.length && !a['wallHeight_' + L.id]) out.push({ key: 'wallHeight_' + L.id, text: `Wall height on ${L.name}? It isn’t on the plans.`, kind: 'ftin' }); });
  if (!a.prime) out.push({ key: 'prime', text: 'Are we the prime (GC) on this job?', kind: 'choice', opts: [['prime', 'Prime'], ['sub', 'Sub']] });
  if (!a.ceiling) out.push({ key: 'ceiling', text: 'Ceiling type where the plans don’t say?', kind: 'choice', opts: CEILINGS });
  if (!a.flooring) out.push({ key: 'flooring', text: 'Flooring where the plans don’t say?', kind: 'choice', opts: FLOORS });
  (P.planQuestions || []).filter(q => q.answer == null && (q.confidence == null || q.confidence < 0.7)).slice(0, 2).forEach(q => out.push({ key: 'pq:' + q.id, text: s(q.text || q.title || 'A question from the plans').slice(0, 120), kind: 'plan' }));
  return out.slice(0, max);
}

// ---------------------------------------------------------------- remodel changes (what the person marked)
/** The list of changes, from the drawing itself: walls removed / added, rooms converted, doors moved. Lengths are measured
 *  from the drawing (never typed in by us); labor is "Sub needed"; no prices here — prices come from the Rate Book only. */
export function changeList(P) {
  const L = (P.levels || [])[0]; if (!L) return [];
  const out = [], a = (P.setup && P.setup.answers) || {};
  L.walls.filter(w => w.phase === 'demo').forEach(w => { const lb = a['loadBearing_' + w.id]; out.push({ kind: 'remove-wall', id: w.id, text: `Remove wall — ${fmtFtIn(wallLength(w))} long`, qty: r1(wallLength(w)), unit: 'LF', note: !lb || lb.value === 'unknown' ? 'Load-bearing? Needs info' : lb.value === 'yes' ? 'Load-bearing — header / engineer' : 'Not load-bearing', labor: 'Sub needed' }); });
  L.walls.filter(w => w.phase === 'new').forEach(w => out.push({ kind: 'add-wall', id: w.id, text: `New wall — ${fmtFtIn(wallLength(w))} long`, qty: r1(wallLength(w)), unit: 'LF', labor: 'Sub needed' }));
  L.rooms.filter(r => r.remodel && r.remodel.from && r.phase !== 'demo').forEach(r => { const b = bbox(r.points); out.push({ kind: 'convert', id: r.id, text: `${r.remodel.from} → ${r.name} (${fmtFtIn(b.w)} × ${fmtFtIn(b.h)})`, qty: Math.round(polyArea(r.points)), unit: 'SF', labor: 'Sub needed' }); });
  L.openings.filter(o => o.phase === 'demo' && o.type !== 'window').forEach(o => out.push({ kind: 'door-out', id: o.id, text: `Take out a door (${fmtFtIn(o.width)})`, qty: 1, unit: 'EA', labor: 'Sub needed' }));
  L.openings.filter(o => o.phase === 'new' && o.type !== 'window' && hasExisting(P)).forEach(o => out.push({ kind: 'door-in', id: o.id, text: `New door (${fmtFtIn(o.width)})${o.movedFrom ? ' — moved' : ''}`, qty: 1, unit: 'EA', labor: 'Sub needed' }));
  return out;
}

/** A room rectangle split by a line: axis 'x' (vertical line at x = at) or 'y'. → two point lists, or null. */
const BB = pts => { const b = bbox(pts); return { minX: b.x, minY: b.y, maxX: b.x + b.w, maxY: b.y + b.h }; };
export function splitRect(points, axis, at) {
  const b = BB(points); if (axis === 'x' ? !(at > b.minX + 1 && at < b.maxX - 1) : !(at > b.minY + 1 && at < b.maxY - 1)) return null;
  const R = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  return axis === 'x' ? [R(b.minX, b.minY, at, b.maxY), R(at, b.minY, b.maxX, b.maxY)] : [R(b.minX, b.minY, b.maxX, at), R(b.minX, at, b.maxX, b.maxY)];
}
/** Two rooms joined across a wall: their union when it is a rectangle (they share a whole side), else null. */
export function joinRects(p1, p2, tol = 1.2) {
  const a = BB(p1), b = BB(p2);
  const sameX = Math.abs(a.minX - b.minX) < tol && Math.abs(a.maxX - b.maxX) < tol, sameY = Math.abs(a.minY - b.minY) < tol && Math.abs(a.maxY - b.maxY) < tol;
  const touchY = Math.abs(a.maxY - b.minY) < tol || Math.abs(b.maxY - a.minY) < tol, touchX = Math.abs(a.maxX - b.minX) < tol || Math.abs(b.maxX - a.minX) < tol;
  if (!((sameX && touchY) || (sameY && touchX))) return null;
  const x0 = Math.min(a.minX, b.minX), x1 = Math.max(a.maxX, b.maxX), y0 = Math.min(a.minY, b.minY), y1 = Math.max(a.maxY, b.maxY);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}
