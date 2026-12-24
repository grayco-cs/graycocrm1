// PlanBuilder shell, the parts with no screen (patch PBSHELL): systems by trade with their dollars, the key quantity
// tiles, the build sequence (the job's CRM schedule when it has one, else the 16 standard phases) and the sheet ↔ model
// mapping that lets every line open its plan sheet at the spot. Plain functions: the page uses them, the tests run them in Node.
// Rules: a dollar figure only from a price that exists (the approved target, or priced material lines); otherwise null
// ("—" + Needs pricing). Quantities only from the takeoff record. Prices only reach this code for staff (the page passes
// prices: false for everyone else, and the server never sends them to subs / customers).

import * as ACNS from '../../autotakeoff-core.js';   /* patch COUNTSTOP: the takeoff's gate */
const AC = ACNS.gate ? ACNS : ACNS.default || globalThis.GCAutoTakeoffCore;
export const NOBODY = 'Not counted by a person';

export const STD_PHASES = ['Site Prep', 'Footings', 'Underground', 'Rebar + Vapor', 'Slab Pour', 'Steel Erection', 'Joists + Deck', 'Roofing',
  'Exterior Framing', 'Envelope', 'Interior Framing', 'MEP Rough-in', 'Drywall', 'Ceilings', 'Interior Finishes', 'Site + Landscape'];

// the systems list (Perplexity order), each with the 3D trade layers it shows and the takeoff trades it prices
export const SYSTEMS = [
  { id: 'sitework', name: 'Sitework', layers: ['site'], trades: ['site', 'sitework', 'paving'], step: 15, color: '#9aa0a6' },
  { id: 'siteutil', name: 'Site utilities', layers: ['siteutil'], trades: ['siteutil', 'utilities'], step: 2, color: '#33c3b0' },
  { id: 'found', name: 'Foundations + slab', layers: ['concrete'], trades: ['concrete', 'foundation', 'rebar'], step: 1, color: '#b4b0a6' },
  { id: 'steel', name: 'Structural steel', layers: ['steel'], trades: ['steel', 'structural'], step: 5, color: '#ff7a59' },
  { id: 'framing', name: 'Framing', layers: ['framing'], trades: ['framing'], step: 8, color: '#e6b46a' },
  { id: 'roofing', name: 'Roofing', layers: ['roofing'], trades: ['roofing'], step: 7, color: '#8a96a0' },
  { id: 'envelope', name: 'Envelope + insulation', layers: ['siding', 'insulation'], trades: ['siding', 'insulation', 'envelope'], step: 9, color: '#d9cdb6' },
  { id: 'windows', name: 'Storefront + windows', layers: ['windows'], trades: ['windows', 'storefront', 'glazing'], step: 9, color: '#7fd0f0' },
  { id: 'doors', name: 'Doors + hardware', layers: ['doors'], trades: ['doors', 'hardware'], step: 14, color: '#d08a4c' },
  { id: 'stairs', name: 'Stairs, decks + railings', layers: ['stairs'], trades: ['stairs', 'decks', 'railings'], step: 10, color: '#c9b79c' },
  { id: 'hvac', name: 'HVAC', layers: ['hvac'], trades: ['hvac', 'mechanical'], step: 11, color: '#b9c6d0' },
  { id: 'plumbing', name: 'Plumbing', layers: ['plumbing'], trades: ['plumbing'], step: 11, color: '#4aa8ff' },
  { id: 'electrical', name: 'Electrical', layers: ['electrical', 'lowvolt'], trades: ['electrical', 'lowvolt', 'lowvoltage'], step: 11, color: '#ffd23f' },
  { id: 'fire', name: 'Fire sprinkler + alarm', layers: ['fire', 'firealarm'], trades: ['fire', 'firealarm', 'sprinkler'], step: 11, color: '#ff4d57' },
  { id: 'drywall', name: 'Drywall', layers: ['drywall'], trades: ['drywall'], step: 12, color: '#f1efe9' },
  { id: 'ceilings', name: 'Ceilings', layers: ['ceilings'], trades: ['ceilings'], step: 13, color: '#f5f5f0' },
  { id: 'casework', name: 'Casework', layers: ['casework'], trades: ['casework', 'cabinets', 'millwork'], step: 14, color: '#a77b52' },
  { id: 'finishes', name: 'Interior finishes', layers: ['paint', 'flooring', 'trim'], trades: ['paint', 'flooring', 'trim', 'finishes'], step: 14, color: '#c49662' },
  { id: 'landscape', name: 'Landscape', layers: ['landscape'], trades: ['landscape', 'landscaping'], step: 15, color: '#5fbf5a' }
];
const LAYER_SYS = {}; SYSTEMS.forEach(s => s.layers.forEach(l => { LAYER_SYS[l] = s.id; }));
const TRADE_SYS = {}; SYSTEMS.forEach(s => s.trades.forEach(t => { TRADE_SYS[t] = s.id; }));
export const systemOfLayer = layer => LAYER_SYS[layer] || null;
export const systemOfTrade = trade => TRADE_SYS[trade] || LAYER_SYS[trade] || null;

const num = v => (v == null || v === '' || !isFinite(+v) ? null : +v);
const low = v => String(v == null ? '' : v).toLowerCase();

/** a material line's dollars: only when it has a unit price and a quantity */
export function lineAmount(m) { const up = num(m && m.unitPrice), q = num(m && m.qty); return up == null || q == null ? null : Math.round(up * q * 100) / 100; }

/**
 * record (takeoff) + layersDrawn (trade layer ids that have 3D) + { prices } → the systems rows:
 * { id, name, color, layers, trades, step, amount (null = needs pricing / not shown), priced, needPricing, items, materials, drawn }
 * prices false → every amount is null and no unit price is kept (nothing to leak into the DOM).
 */
export function systemsOf(record, layersDrawn, opts = {}) {
  const prices = !!opts.prices, T = (record && record.trades) || {}, drawn = new Set(layersDrawn || []);
  const rows = SYSTEMS.map(s => ({ ...s, amount: null, priced: 0, needPricing: 0, items: [], materials: [], drawn: s.layers.some(l => drawn.has(l)) }));
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  Object.keys(T).forEach(k => {
    const sid = systemOfTrade(k); if (!sid) return; const r = by[sid], tr = T[k] || {};
    (tr.items || []).forEach(i => r.items.push({ ...(i.qty != null && AC.gate('line', i) == null ? { read: true } : {}), trade: k, id: i.id, item: i.item, qty: num(i.qty), unit: i.unit || '', confidence: i.confidence || null, ref: i.ref || '', method: i.method || '', question: i.question || '' }));
    const listOk = AC.gate('list', tr);
    (tr.materials || []).forEach(m => {
      const amt = prices ? lineAmount(m) : null;
      if (!listOk) r.read = true; r.materials.push({ ...(!listOk && m.qty != null ? { read: true } : {}), trade: k, item: m.item, qty: num(m.qty), unit: m.unit || '', ref: m.ref || '', unitPrice: prices ? num(m.unitPrice) : null, priceSource: prices && amt != null ? String(m.priceSource || '') : '', amount: amt });
      if (amt == null) r.needPricing++; else { r.priced++; r.amount = Math.round(((r.amount || 0) + amt) * 100) / 100; }
    });
  });
  return rows.filter(r => r.drawn || r.items.length || r.materials.length);
}

/** gross floor area (SF) from the model's rooms — null when no room was found */
export function grossSF(P) {
  let a = 0; (P && P.levels || []).forEach(L => (L.rooms || []).forEach(r => { const p = r.points || []; let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j].x + p[i].x) * (p[j].y - p[i].y); a += Math.abs(s / 2); }));
  return a > 0 ? Math.round(a) : null;
}

/** TOTAL: the approved tentative target when there is one, else the priced lines (with how many still need pricing); null = nothing priced */
export function totalOf(record, rows, opts = {}) {
  if (!opts.prices) return { amount: null, source: '', needPricing: 0 };
  const t = AC.gate('target', record && record.targetEstimate), read = rows.some(r => r.read && r.amount != null);
  const need = rows.reduce((a, r) => a + r.needPricing, 0);
  if (t && t.approvedBy && +t.total > 0 && !t.superseded) return { amount: +t.total, source: 'Approved target', needPricing: need };
  const priced = rows.filter(r => r.amount != null);
  return priced.length ? { amount: Math.round(priced.reduce((a, r) => a + r.amount, 0) * 100) / 100, source: 'Priced lines only' + (read ? ' · ' + NOBODY.toLowerCase() : ''), needPricing: need } : { amount: null, source: '', needPricing: need };
}

/** key quantity tiles: only quantities the takeoff has (never computed from a guess); missing → not returned */
export function keyTiles(record) {
  const T = (record && record.trades) || {}, all = [];
  Object.keys(T).forEach(k => { (T[k].items || []).forEach(i => all.push({ k, src: 'item', ...i, read: AC.gate('line', i) == null })); (T[k].materials || []).forEach(m => all.push({ k, src: 'mat', ...m, read: !AC.gate('list', T[k]) })); });
  let read = false; const sum = (pred) => { const L = all.filter(x => num(x.qty) != null && pred(x)); read = L.some(x => x.read); return L.length ? Math.round(L.reduce((a, x) => a + +x.qty, 0) * 10) / 10 : null; };
  const out = [];
  const cy = sum(x => /^(CY|YD3|CUYD)$/i.test(x.unit || '')); if (cy != null) out.push({ id: 'cy', label: 'Concrete', value: cy, unit: 'CY', ...(read ? { note: NOBODY } : {}) });
  const tn = sum(x => /^(TN|TON|TONS)$/i.test(x.unit || '')); if (tn != null) out.push({ id: 'tn', label: 'Steel', value: tn, unit: 'TN', ...(read ? { note: NOBODY } : {}) });
  const st = sum(x => x.src === 'mat' && /\bstuds?\b/i.test(x.item || '') && /^EA$/i.test(x.unit || '')); if (st != null) out.push({ id: 'studs', label: 'Studs', value: st, unit: 'EA', ...(read ? { note: NOBODY } : {}) });
  const dw = sum(x => x.k === 'drywall' && x.src === 'item' && /board/i.test(x.item || '') && /^SF$/i.test(x.unit || '')); if (dw != null) out.push({ id: 'dw', label: 'Drywall', value: dw, unit: 'SF', ...(read ? { note: NOBODY } : {}) });
  const lf = sum(x => x.k === 'framing' && x.src === 'item' && /wall$/i.test(x.item || '') && /^LF$/i.test(x.unit || '')); if (lf != null) out.push({ id: 'walls', label: 'Walls', value: lf, unit: 'LF', ...(read ? { note: NOBODY } : {}) });
  const fl = sum(x => x.k === 'flooring' && x.src === 'item' && /^SF$/i.test(x.unit || '')); if (fl != null) out.push({ id: 'floor', label: 'Flooring', value: fl, unit: 'SF', ...(read ? { note: NOBODY } : {}) });
  const dr = sum(x => x.k === 'doors' && x.src === 'item' && /total/i.test(x.item || '') && !/leaves/i.test(x.item || '')); if (dr != null) out.push({ id: 'doors', label: 'Doors', value: dr, unit: 'EA', ...(read ? { note: NOBODY } : {}) });
  const wn = sum(x => x.k === 'windows' && x.src === 'item' && /total/i.test(x.item || '')); if (wn != null) out.push({ id: 'windows', label: 'Windows', value: wn, unit: 'EA', ...(read ? { note: NOBODY } : {}) });
  return out;
}

// ---------------------------------------------------------------- build sequence
const PHASE_WORDS = [[0, /site\s*prep|clear|grub|mobiliz|demo|excavat|grading|layout|survey/], [1, /footing|foundation|pier|stem\s*wall/], [2, /underground|under.?slab|rough.?in\s*plumb.*slab|site\s*util|sewer|water\s*line/],
  [3, /rebar|vapor|gravel|base\s*course/], [4, /slab|pour|flatwork/], [5, /steel|erect|frame\s*erect|structur/], [6, /joist|deck(?!ing)|sheathing\s*roof/], [7, /roof/],
  [8, /exterior\s*fram|framing|frame\b|wall\s*panel/], [9, /envelope|siding|stucco|masonry|brick|window|storefront|glaz|wrap|insulat/], [10, /interior\s*fram|metal\s*stud|partition|stair/],
  [11, /mep|rough|hvac|plumb|electric|sprinkler|fire\s*alarm|low\s*volt|duct/], [12, /drywall|sheetrock|gyp|tape|mud/], [13, /ceiling|act\b|grid/], [14, /finish|paint|floor|tile|trim|cabinet|casework|millwork|door|hardware|fixture|punch/], [15, /landscap|paving|asphalt|stripe|sod|seed|site\s*concrete|final\s*clean|closeout/]];
export function stdIndexOf(title) { const t = low(title); for (const [i, re] of PHASE_WORDS) if (re.test(t)) return i; return null; }

/**
 * schedule: the job's CRM schedule entries ({ title, date, endDate, done }) — or nothing.
 * → [{ name, std (0..15: what is in place by the end of it), date, endDate, done, today }]
 */
export function phasesOf(schedule, today) {
  const L = (schedule || []).filter(x => x && x.title && !x.deleted && !x.archived && !/meeting|walk|inspection/i.test(String(x.type || ''))).map(x => ({ name: String(x.title).slice(0, 60), date: String(x.date || '').slice(0, 10), endDate: String(x.endDate || x.date || '').slice(0, 10), done: !!x.done, std: stdIndexOf(x.title) }))
    .filter(x => x.std != null).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  if (L.length < 3) return STD_PHASES.map((name, i) => ({ name, std: i, date: '', endDate: '', done: false, today: false, standard: true }));
  let hi = -1; L.forEach(x => { hi = Math.max(hi, x.std); x.std = hi; });   // what is in place never goes backwards
  const d = String(today || '').slice(0, 10); let ti = -1; if (d) L.forEach((x, i) => { if (x.date && x.date <= d) ti = i; });
  return L.map((x, i) => ({ ...x, today: i === ti, standard: false }));
}

/** at a step (0..phases.length), which systems are in place: a system shows once the phase it belongs to has passed */
export function inPlace(rows, phases, step) {
  const reached = step <= 0 ? -1 : phases[Math.min(step, phases.length) - 1].std;
  return new Set(rows.filter(r => r.step <= reached).map(r => r.id));
}
export function inPlaceAmount(rows, phases, step, opts = {}) {
  if (!opts.prices) return null; const on = inPlace(rows, phases, step); const L = rows.filter(r => on.has(r.id) && r.amount != null);
  return L.length ? Math.round(L.reduce((a, r) => a + r.amount, 0) * 100) / 100 : null;
}

// ---------------------------------------------------------------- sheet ↔ model
/** the levels' plan sheets: model feet ↔ sheet points (planSrc.m maps sheet → feet) */
export function sheetMap(P) {
  const out = {}; (P && P.levels || []).forEach((L, i) => { const s = L.planSrc; if (!s || !s.sheet || !Array.isArray(s.m)) return; const [a, b, c, d, e, f] = s.m, det = a * d - b * c; if (!det) return;
    out[s.sheet] = { level: i, levelId: L.id, page: s.page || null, m: s.m, toSheet: (x, y) => ({ x: (d * (x - e) - c * (y - f)) / det, y: (-b * (x - e) + a * (y - f)) / det }), toFeet: (x, y) => ({ x: a * x + c * y + e, y: b * x + d * y + f }) }; });
  return out;
}
/** an item's sheet refs ("A2.1, A2.2") → the first one */
export function firstRef(ref) { return String(ref || '').split(/[,;]\s*/).map(x => x.trim()).filter(Boolean)[0] || ''; }

/** feet → 12'-6" */
export function ftIn(ft) { if (ft == null || !isFinite(ft)) return ''; const t = Math.round(Math.abs(ft) * 12), f = Math.floor(t / 12), i = t % 12; return (ft < 0 ? '-' : '') + f + "'-" + i + '"'; }
export const money = v => (v == null ? '—' : '$' + Math.round(v).toLocaleString('en-US'));
export const moneyK = v => { if (v == null) return '—'; const a = Math.abs(v); return a >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : a >= 1e4 ? '$' + Math.round(v / 1e3) + 'K' : '$' + Math.round(v).toLocaleString('en-US'); };

/** the "rough model" detail levels (3D from one sheet / picture) */
export const DETAIL_LEVELS = [
  { id: 'basic', name: 'Basic', what: 'Walls, doors and windows' },
  { id: 'standard', name: 'Standard', what: '+ rooms, floors and a roof' },
  { id: 'detailed', name: 'Detailed', what: '+ finishes, schedules and plan layers the sheet shows' }
];
export function trimToDetail(P, level) {
  if (!P) return P; const lv = level || 'standard';
  if (lv === 'basic') { P.roofs = []; P.levels.forEach(L => { L.rooms = []; L.items = []; }); delete P.planLayers; }
  if (lv === 'standard') { P.levels.forEach(L => { L.items = []; }); if (P.planLayers) P.planLayers = { on: { A: true }, levelMap: P.planLayers.levelMap || {}, sheets: P.planLayers.sheets || [] }; }
  P.roughModel = { detail: lv };
  return P;
}

/** the sequence for this building: the frame (studs / steel) always goes up before the roof is on */
export function sequenceFor(rows, schedule, today) {
  const phases = phasesOf(schedule, today), steel = rows.some(r => r.id === 'steel' && r.drawn), frame = rows.some(r => r.id === 'framing' && r.drawn);
  if (frame) { rows.forEach(r => { if (r.id === 'framing') r.step = Math.min(r.step, 5); }); if (phases[0] && phases[0].standard) phases[5] = { ...phases[5], name: steel ? 'Steel + Frame Erection' : 'Frame Erection' }; }
  return phases;
}
