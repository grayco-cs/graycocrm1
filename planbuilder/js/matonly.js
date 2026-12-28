// matonly.js — patch MATONLY (owner 12/24: "New takeoffs only do the material list and takeoff for material and we can fill out the material unless it's in the
// notes then it can work but if it has no price we have to fill that in"). For the automatic takeoff: which measured lines need a material, what the plans say in
// words (schedule or a clear note, with the sheet), and the material list made from what is known. A blank never becomes a waste, a sheet count, a roll or a price.
import * as MP from './matpick-core.js';
const s = v => String(v == null ? '' : v).trim(), low = v => s(v).toLowerCase(), arr = v => (Array.isArray(v) ? v : []);
const up = v => s(v).toUpperCase().replace(/[“”″]/g, '"').replace(/[’′]/g, "'").replace(/\s+/g, ' ');

// ---- what the notes say. subject = the place in a sentence; word = the material itself
const PARTS = {
  floor: { subject: /\bFLOOR(?:S|ING)?\b/, word: /\b(?:LUXURY VINYL (?:PLANK|TILE)|LVP|LVT|VCT|SHEET VINYL|CARPET TILE|CARPET|(?:PORCELAIN|CERAMIC|QUARRY) TILE|ENGINEERED (?:WOOD|HARDWOOD)|HARDWOOD|LAMINATE|(?:SEALED|POLISHED|STAINED) CONCRETE|EPOXY)\b/g },
  base: { subject: /\bBASE(?:BOARDS?)?\b/, word: /\b(?:\d(?:[ -]?\d\/\d)?" ?)?(?:VINYL|RUBBER|WOOD|MDF|PINE|TILE)(?: COVE)?(?= BASE)/g },
  board: { subject: /\b(?:WALLS?|PARTITIONS?)\b/, word: /\b\d\/\d" ?(?:TYPE ['"]?[XC]['"]? )?(?:(?:MOISTURE|MOLD|FIRE)[- ](?:RESISTANT|RATED) )?(?:GYPSUM(?: WALL)? ?BOARD|GYP\.? ?(?:BD|BOARD)\b\.?|GWB|DRYWALL)/g },
  ceil: { subject: /\bCEILINGS?\b/, word: null },
  studs: { subject: /\b(?:WALLS?|PARTITIONS?)\b/, word: /\b(?:2 ?X ?[3468](?: WOOD| SPF| SYP)?|\d[ -]\d\/\d" ?(?:\d\d ?GA\.? )?(?:METAL|STEEL)) STUDS?\b/g },
  insul: { subject: /\b(?:EXTERIOR|EXT\.?) (?:WALLS?|WALL)\b/, word: /\bR-? ?\d\d(?:\.\d)?(?: (?:FIBERGLASS|MINERAL WOOL|KRAFT[- ]FACED|UNFACED))?(?: BATTS?| SPRAY FOAM| BLOWN)?/g }
};
PARTS.ceil.word = PARTS.board.word;
const NOTNEW = /\b(?:EXISTING|E\.?T\.?R|REMAIN|DEMO(?:LISH|LITION)?|REMOVE[DS]?|BY OWNER|BY OTHERS|N\.?I\.?C|ALTERNATE|ALT\.)\b/;
const UNCLEAR = /\b(?:EXCEPT|UNLESS|U\.?N\.?O|OR EQUAL TO BE|MAY BE|OPTION(?:AL)?|AS SELECTED|T\.?B\.?D|SOME|WHERE (?:SHOWN|NOTED|INDICATED))\b| OR (?!EQUAL|APPROVED)/;
/** one material written two ways is one material: "LUXURY VINYL PLANK" = "LVP-1" */
export const canon = v => up(v).replace(/LUXURY VINYL PLANK/g, 'LVP').replace(/LUXURY VINYL TILE/g, 'LVT').replace(/VINYL COMPOSITION TILE/g, 'VCT').replace(/GYPSUM(?: WALL)? ?BOARD|GYP\.? ?(?:BD|BOARD)\.?|DRYWALL/g, 'GWB').replace(/\bBATTS?\b/g, 'BATT').replace(/STUDS?\b/g, 'STUD').replace(/\bCPT\b/g, 'CARPET').replace(/[^A-Z0-9/ ]+/g, ' ').replace(/([A-Z]) ?\d+$/, '$1').replace(/\s+/g, ' ').trim();
const same = (a, b) => { const x = canon(a), y = canon(b), w = z => new Set(z.split(' ')); if (!x || !y) return false; if (x === y) return true; const X = w(x), Y = w(y), [m, M] = X.size < Y.size ? [X, Y] : [Y, X]; return [...m].every(q => M.has(q)) && ![...M].some(q => !m.has(q) && /^(TILE|TYPE|X|C|RESISTANT|RATED|FACED|FOAM|BLOWN|METAL|STEEL|COVE|SHEET)$/.test(q)); };
/** the sentences of the sheets that name a material → [{ part, material, sheet, text, all, clear }] (general notes, legends, plan notes; no schedules, no title blocks) */
// split(), where the first group stays with the piece before it (older iPhones cannot read a look-behind)
export const cutAt = (t, re) => { const o = []; let i = 0, m; re.lastIndex = 0; while ((m = re.exec(t))) { o.push(t.slice(i, m.index + (m[1] || '').length)); i = m.index + m[0].length; } o.push(t.slice(i)); return o; };
export function notesOf(set) {
  const out = [];
  arr(set && set.sheets).forEach(x => { if (x.disc && !/^[AGIS]/.test(x.disc)) return; const T = arr(x.texts);
    T.forEach(t => { const h = t.h || 10, a = up(t.text); if (a.length < 8) return;
      const nx = T.find(u => u !== t && u.y > t.y && u.y - t.y < h * 2.2 && Math.abs(u.x - t.x) < h * 3 && !/^\d+[.)]/.test(s(u.text))), joined = nx && !/[.;:]$/.test(a) ? a + ' ' + up(nx.text) : a;
      cutAt(joined, /([A-Z)"])[.;](?= |$)/g).forEach((q, n) => { if (NOTNEW.test(q)) return;
        Object.entries(PARTS).forEach(([part, P]) => { if (!P.subject.test(q) || (nx && n && !a.includes(q.slice(0, 12)))) return; const m = [...new Set((q.match(P.word) || []).map(s))]; if (!m.length) return;
          if (part === 'board' && /\bCEILINGS?\b/.test(q) || part === 'ceil' && /\bWALLS?\b/.test(q)) { if (!/\bWALLS? (?:AND|&) CEILINGS?\b/.test(q)) return; }
          m.forEach(w => out.push({ part, material: w, sheet: s(x.number), text: q.trim().slice(0, 160), all: /\b(?:ALL|TYP(?:ICAL)?\.?|THROUGHOUT|EVERY)\b/.test(q), clear: m.length === 1 && !UNCLEAR.test(q), ext: /\bEXT(?:ERIOR|\.)/.test(q), int: /\bINT(?:ERIOR|\.)/.test(q) })); }); }); }); });
  const seen = new Set(); return out.filter(n => { const k = [n.part, canon(n.material), n.sheet, n.text.slice(0, 40)].join('|'); if (seen.has(k) || !n.sheet) return false; seen.add(k); return true; }).slice(0, 200);
}
const roomWords = r => up(r).replace(/[^A-Z ]/g, ' ').split(' ').filter(w => w.length > 3 && !/^(ROOM|AREA|SPACE|MAIN|UNIT|MASTER|PRIMARY)$/.test(w)).map(w => w.replace(/S$/, ''));
const PLACE = /\b(?:BED|BATH|MASTER|PRIMARY|KITCHEN|CLOSET|HALL|CORRIDOR|OFFICE|GARAGE|LAUNDRY|UTILITY|LOBBY|RESTROOM|TOILET|LIVING|DINING|FAMILY|FOYER|ENTRY|PANTRY|MUD|STAIR|STORAGE|WET|SHOWER|BREAK|CONFERENCE|CLASSROOM|MECH)/, LEVEL = /\b(?:FIRST|SECOND|THIRD|GROUND|BASEMENT|1ST|2ND|3RD|UPPER|LOWER|LEVEL|UNIT|BUILDING|BLDG)\b/;
/** what the notes say about this place. A note that names a room is for that room only; one that says "all" is for every place of its kind; any other is shown,
 *  and a person decides. side: 'ext' | 'int' for walls */
function saysOf(notes, part, room, side, rooms) {
  const names = (t, r) => roomWords(r).some(w => new RegExp('\\b' + w).test(t)), out = [];
  arr(notes).forEach(n => { if (n.part !== part || (side && (n.ext || n.int) && !n[side])) return; const here = !!room && names(n.text, room), other = PLACE.test(n.text) || rooms.some(r => names(n.text, r));
    if (other && !here && room) return; out.push({ material: n.material, sheet: n.sheet, clear: n.clear && !LEVEL.test(n.text) && (here || (!other && (n.all || part === 'insul' || !!(side && n[side])))) }); });
  return out; }

// ---- the lines that need a material
const tail = i => (/ — /.test(i.item) ? i.item.split(' — ').slice(1).join(' — ') : ''), firstSheet = i => s(i.ref).split(/[/,]/)[0].trim();
/** [{ i, part, where, qty, unit, plan (material the schedule names), key (notes), room, side }] */
function lines(trade, items) {
  const out = [], put = (i, part, o = {}) => out.push({ i, part, where: [], qty: i.qty, unit: i.unit, plan: '', ...o }), rooms = (i, part, key) => {
    const whole = i.method !== 'manual' || (i.manual && i.manual.confirmed) || (i.auto && i.auto.qty === i.qty), by = whole ? arr(i.byRoom) : []; const plan = i.pick ? '' : s(i.finish) || (i.method === 'manual' ? tail(i) : '');
    if (by.length) by.forEach(r => put(i, part, { where: [r.room], room: r.room, qty: r.qty, plan, key })); else put(i, part, { where: arr(i.rooms), room: arr(i.rooms).length === 1 ? i.rooms[0] : '', plan, key }); };
  arr(items).forEach(i => { if (!i || i.info || i.qty == null || !(+i.qty > 0)) return; const n = s(i.item);
    if (trade === 'flooring' && i.unit === 'SF') rooms(i, 'Floor', 'floor');
    else if (trade === 'trim' && i.unit === 'LF') rooms(i, 'Baseboard', 'base');
    else if (trade === 'drywall' && i.unit === 'SF' && /board/i.test(n)) { const c = /ceiling/i.test(n); put(i, c ? 'Drywall, ceilings' : 'Drywall, walls', { where: arr(i.rooms).length ? i.rooms : [tail(i)], key: c ? 'ceil' : 'board' }); }
    else if (trade === 'framing' && i.unit === 'LF' && /wall$/i.test(n)) put(i, 'Studs, ' + low(n) + 's', { key: 'studs', side: /^ext/i.test(n) ? 'ext' : 'int' });
    else if (trade === 'insulation' && i.unit === 'SF') put(i, 'Insulation, exterior walls', { key: 'insul' });
    else if (trade === 'paint' && i.unit === 'SF') put(i, /^primer/i.test(n) ? 'Primer, walls' : 'Paint, walls', { where: arr(i.rooms), plan: /^primer/i.test(n) ? 'Primer' : i.finish || '' });
    else if (trade === 'ceilings' && i.unit === 'SF') put(i, 'Ceiling tile and grid', { where: arr(i.rooms), plan: i.pick ? '' : i.finish || tail(i) });
    else if (trade === 'roofing' && /^Roofing squares/.test(n) && !items.some(x => /^Roof covering/.test(x.item))) put(i, 'Roof covering');
    else if (trade === 'roofing' && /^(Roof covering|Underlayment|Drip edge|Ridge vent) — /.test(n)) put(i, n.split(' — ')[0], { plan: tail(i) });
    else if (trade === 'siding' && /^(Siding|House wrap|Wall sheathing)( —|$)/.test(n)) put(i, n.split(' — ')[0], { plan: tail(i) });
    else if (trade === 'siding' && /^Stone \/ masonry veneer/.test(n)) put(i, 'Stone or masonry veneer');
    else if (trade === 'doors' && i.casing) put(i, 'Door casing');
    else if ((trade === 'doors' || trade === 'windows') && i.pick) put(i, trade === 'doors' ? 'Doors' : 'Windows', { where: i.size || i.mark ? ['size ' + s(i.size || i.mark)] : [] }); });
  return out;
}
const PICKED = o => ({ ...MP.blank(o), material: o.material, status: 'picked' });
/** the picks of a trade. prev = the picks before (a person's choice and what the plans said stay); notes = null when the plans are not at hand */
export function picksFor(trade, items, notes, prev, unproven) {
  const old = arr(prev), T = lines(trade, items), names = [...new Set(T.flatMap(l => l.where))].filter(w => T[0].key === 'floor' || T[0].key === 'base'), take = p => { const q = old.find(x => x.id === p.id) || old.find(x => x.part === p.part && arr(x.where).join('|') === p.where.join('|')); if (q || !old.length) return q;
    const of = old.filter(x => x.part === p.part && arr(x.where).length && arr(x.where).every(w => p.where.includes(w))); return of.length && of.every(x => x.material && x.material === of[0].material && x.by === of[0].by) ? of[0] : null; };
  return T.map(l => { const o = { part: l.part, where: l.where.filter(Boolean), qty: l.qty, unit: l.unit, src: s(l.i.ref) }, id = s(l.i.id || l.i.item) + '|' + low(l.where.join(',')).slice(0, 60), was = take({ id, part: l.part, where: o.where });
    let r; if (was && was.by) r = { ...PICKED({ ...o, material: was.material }), by: was.by, at: was.at, ...(was.seen ? { seen: was.seen } : {}) };
    else if (!notes) r = was && was.seen && was.seen.length ? MP.two({ ...o, seen: was.seen }) : was && was.material && was.sheet ? MP.named({ ...o, material: was.material, sheet: was.sheet }) : was && was.status === 'picked' ? PICKED({ ...o, material: was.material }) : l.plan && !was ? MP.named({ ...o, material: l.plan, sheet: firstSheet(l.i) }) : MP.blank(o);
    else { const S = (l.plan ? [{ material: l.plan, sheet: firstSheet(l.i), clear: true }] : []).concat(l.key ? saysOf(notes, l.key, l.room, l.side, names) : []), D = []; S.forEach(x => { const d = D.find(y => same(y.material, x.material)); if (!d) D.push({ ...x }); else d.clear = d.clear || x.clear; });
      r = !D.length ? MP.blank(o) : D.length === 1 && D[0].clear ? MP.named({ ...o, material: D[0].material, sheet: D[0].sheet }) : MP.two({ ...o, seen: D }); }
    r = { ...r, label: MP.say(o).replace(/\. Pick the material$/, '') }; delete r.say; delete r.price;
    return { ...r, id, of: s(l.i.id || l.i.item), ...(unproven(l.i) ? { read: true } : {}) }; });
}

// ---- the material list: only what is known, waste and pieces after the material is known
const strip = p => ({ item: p.item, qty: p.qty, unit: p.unit, basis: p.basis, key: p.key, from: p.from, ...(p.mat ? { mat: p.mat } : {}) });
/** make = the takeoff's own materialsFor(trade, items, rules).materials; usable = its proof rule */
export function listFrom(trade, items, picks, rules, make, usable) {
  const known = arr(picks).filter(p => p.material && !p.read && p.qty > 0), by = new Map(); known.forEach(p => { const k = low(p.material), g = by.get(k) || by.set(k, { material: p.material, L: [] }).get(k); g.L.push(p); });
  const g = [...by.values()], sum = L => Math.round(L.reduce((a, p) => a + p.qty, 0) * 10) / 10, sure = o => ({ method: 'manual', confidence: 'manual', ...o }), out = [], put = (L, main, material, name) => L.forEach(m => out.push(strip(m === main || (main === 'all') ? { ...m, item: name(m), mat: material } : m)));
  if (trade === 'flooring' || trade === 'trim') g.forEach(x => { const L = make(trade, [sure({ id: 'k', item: x.material, finish: x.material, qty: sum(x.L), unit: x.L[0].unit })], rules); put(L, L[0], x.material, m => m.item.replace(/^Base — /, '')); });
  else if (trade === 'drywall') g.forEach(x => { const L = make(trade, [sure({ item: 'board', qty: sum(x.L), unit: 'SF' })], rules); put(L, L[0], x.material, m => m.item.replace('Drywall board', x.material + ',')); });
  else if (trade === 'framing') { const rest = items.filter(i => usable(i) && !/wall$/i.test(i.item)), big = g.slice().sort((a, b) => sum(b.L) - sum(a.L))[0];
    g.forEach(x => { const L = make(trade, [sure({ item: 'wall', qty: sum(x.L), unit: 'LF' })].concat(x === big ? rest : rest.filter(i => !/openings/i.test(i.item))), rules); put(L, L[0], x.material, m => m.item.replace(/^Studs/, x.material)); }); }
  else if (trade === 'insulation') g.forEach(x => { const L = make(trade, [sure({ item: 'insulation', qty: sum(x.L), unit: 'SF' })], rules); put(L, L[0], x.material, () => `${x.material} (bag)`); });
  else if (trade === 'paint') { const pr = g.find(x => /^primer/i.test(x.material)), R = pr ? { ...rules, paint: { ...rules.paint, primerCoats: 0 } } : rules;
    g.forEach(x => { if (x === pr) { const c = Math.max(1, ...items.filter(i => /^primer/i.test(i.item)).map(i => +((s(i.item).match(/\((\d+) coat/) || [])[1] || 1))), L = make(trade, [sure({ item: 'paint', qty: sum(x.L), unit: 'SF' })], { ...rules, paint: { ...rules.paint, coats: c, primerCoats: 0 } }); put(L, L[0], x.material, () => 'Primer (gal)'); return; }
      const L = make(trade, [sure({ item: 'paint', qty: sum(x.L), unit: 'SF' })], R); put(L, L[0], x.material, () => `${x.material} (gal)`); }); }
  else if (trade === 'ceilings') g.forEach(x => { const z = up(x.material).match(/\b(2|24"?)\s*[X×]\s*(2|4|24"?|48"?)\b/), q = sum(x.L), w = +(rules.ceilings || {}).wastePct || 0; if (!z) { out.push({ item: x.material, mat: x.material, qty: q, unit: 'SF', basis: 'as measured: the tile size is not on the plans (no waste)', key: low(x.material) }); return; }
    const sf = /^(4|48)/.test(z[2]) ? 8 : 4, L = make(trade, [sure({ item: 'act', qty: q, unit: 'SF' })], { ...rules, ceilings: { ...rules.ceilings, tileSF: sf, wastePct: w } }); put(L, L[0], x.material, () => x.material); });
  else if (trade === 'doors' || trade === 'windows') { put(make(trade, items.filter(i => !i.pick), { ...rules, trim: { ...rules.trim, casingSides: 0 } }), null); known.filter(p => p.of !== 'casing').forEach(p => out.push({ item: p.material + (p.where.length ? ` (${p.where[0]})` : ''), mat: p.material, qty: p.qty, unit: 'EA', basis: 'one per opening', key: low(p.material) }));
    known.filter(p => p.of === 'casing').forEach(p => { const w = +rules.trim.wastePct || 0, ft = +rules.trim.stickFt || 16; out.push({ item: `${p.material} (${ft} ft pieces)`, mat: p.material, qty: Math.ceil(p.qty * (1 + w / 100) / ft - 1e-9), unit: 'PC', basis: `${p.qty} LF × (1 + ${w}%) ÷ ${ft} ft`, key: low(p.material) }); }); }
  else if (trade === 'roofing' || trade === 'siding') { g.forEach(x => { const u = new Map(); x.L.forEach(p => u.set(p.part + '|' + p.unit, (u.get(p.part + '|' + p.unit) || 0) + p.qty)); u.forEach((q, k) => { const [part, unit] = k.split('|'); out.push({ item: `${part}: ${x.material}`, mat: x.material, qty: Math.round(q * 10) / 10, unit, basis: 'as measured (no waste)', key: low(x.material) }); }); });
    put(make(trade, items.filter(i => i.unit === 'EA' || /^Roof sheathing/.test(i.item)), rules), null); }
  else put(make(trade, items, rules), null);   /* counted things (fixtures, lights, heads) and poured concrete: the plans name them */
  return out.filter(m => m.qty != null && m.qty > 0);
}

// ---- prices: only for exactly that material and unit
const name = v => low(v).replace(/[^a-z0-9/×"']+/g, ' ').trim();
/** { price, source } · { two: [{ price, source }] } · null. srcs = [[label, lines, price of a line]] */
export function exactPrice(m, srcs, unitOk) {
  const want = [m.mat, m.item].filter(Boolean).map(name), hit = [];
  srcs.forEach(([label, L, priceOf]) => arr(L).forEach(l => { const p = MP.price(priceOf(l)), n = name(l.desc || l.name); if (p == null || !n || !want.includes(n) || !unitOk(l.unit, m.unit)) return; const r = Math.round(p * 100) / 100, d = s(l.date || l.updatedAt || l.priceDate || l.at).slice(0, 10); if (!hit.some(h => h.price === r)) hit.push({ price: r, source: label + (d ? ', ' + d : '') }); }));
  return !hit.length ? null : hit.length === 1 ? hit[0] : { two: hit.slice(0, 6) };
}
export { MP };
