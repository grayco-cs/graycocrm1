// What the plans say about materials. Plans trump the build standards: room finish schedules
// (floor / base / walls / ceiling), door and window schedules (size, type, material) and general notes
// ("4\" rubber base", "solid core", "5/8 type X", "ACT 2x4", "LVT", "carpet tile" …) are read from the text of
// a PDF, a DXF (TEXT / MTEXT) or an IFC (property sets and materials), mapped to the closest catalog product,
// and put on the imported rooms and doors as o.plan = { floor: id, … }. Text that matches nothing becomes a new
// catalog item named from the plan, with no price and no labor, flagged until the owner prices it.

import { roomKind } from './standards.js';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9/"'.\- ]+/g, ' ').replace(/\s+/g, ' ').trim();
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const titleCase = s => String(s).trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Act|Lvt|Vct|Rb|Hm|Sc|Gyp|Gwb|Frp)\b/g, m => m.toUpperCase());

// ---------- words on plans → catalog products (first id found in the catalog wins) ----------
const WORDS = {
  floor: [
    [/carpet\s*tile|\bcpt\s*t\b|\bct-?cpt\b/, ['flr-carpet-commercial-carpet-tile-charcoal']],
    [/carpet|\bcpt\b/, ['flr-carpet']],
    [/\blvt\b|\blvp\b|luxury\s*vinyl|vinyl\s*plank/, ['flr-lvt-comm', 'flr-lvp-oak']],
    [/\bvct\b|vinyl\s*comp/, ['flr-vct']],
    [/porcelain|ceramic|\bpt\b|\bct\b|\btile\b|quarry/, ['flr-tile-porc']],
    [/epoxy/, ['pnt-epoxy']],
    [/polish/, ['flr-polished-conc']],
    [/seal|concrete|\bconc\b|\bsc\b|exposed/, ['flr-sealed-conc']],
    [/rubber/, ['flr-rubber']],
    [/hard\s*wood|\bwood\b|\boak\b/, ['flr-hardwood']],
  ],
  base: [
    [/rubber|\brb\b|vinyl\s*(cove\s*)?base|cove/, ['cm-base-rubber4']],
    [/wood|mdf|paint\s*grade|\bpg\b|\bwd\b/, ['trm-base']],
  ],
  wall: [
    [/semi[\s-]*gloss/, ['pnt-sheen-semi-gloss']],
    [/satin/, ['pnt-sheen-satin']],
    [/\bfrp\b|fiberglass/, ['wc-frp']],
    [/eggshell|paint|\bptd?\b|\bpt-?\d|gyp|gwb|drywall/, ['pnt-sheen-eggshell']],
  ],
  ceiling: [
    [/2\s*x\s*4|2'\s*x\s*4'|24\s*x\s*48/, ['cm-act-2x4']],
    [/\bact\b|acoustic|lay[\s-]*in|\bapc\b/, ['cm-act-2x4', 'cm-act']],
  ],
  door: [
    [/solid[\s-]*core|\bscw?\b|\bs\.?c\.?\b/, ['cm-door-scw-hm']],
    [/store\s*front|alum/, ['dr-sf-storefront']],
    [/hollow\s*metal|\bhm\b|steel|metal/, ['dr-ext-steel']],
    [/barn/, ['dr-barn']],
    [/french/, ['dr-french-int']],
    [/garage|overhead|roll[\s-]*up/, ['dr-garage-16']],
    [/6[\s-]*panel|six[\s-]*panel|hollow[\s-]*core|\bhc\b|prehung/, ['dr-int-6p']],
  ],
  window: [
    [/store\s*front/, ['wn-storefront']],
    [/single[\s-]*hung|\bsh\b/, ['wn-sh-3050']],
    [/picture|fixed/, ['wn-pic-6050']],
  ],
};
const KIND_OF = { floor: 'floor', base: 'wall', wall: 'wall', ceiling: 'floor', door: 'opening', window: 'opening' };
const NONE_RE = /^(none|n\/?a|-+|—|existing|exist\.?|ex|no change|to remain|match exist\w*)$/i;

/** The catalog product for what the plan says, or null. field: floor | base | wall | ceiling | door | window. */
export function matchProduct(text, field, catalog) {
  const t = norm(text); if (!t) return null;
  for (const [re, ids] of WORDS[field] || []) if (re.test(t)) { const p = ids.map(id => catalog.find(c => c.id === id)).find(Boolean); if (p) return p; }
  // closest name among products of that kind (most shared words)
  const kind = KIND_OF[field], words = t.split(' ').filter(w => w.length >= 3 && !/^(and|the|with|per|all|typ|typical|finish)$/.test(w));
  if (!words.length) return null;
  let best = null, score = 0;
  catalog.forEach(p => {
    if (p.kind !== kind) return;
    if (field === 'ceiling' && !p.ceiling) return;
    if (field === 'door' && p.openingType !== 'door') return;
    if (field === 'window' && p.openingType !== 'window') return;
    const name = norm(p.name + ' ' + (p.material || '') + ' ' + (p.finish || ''));
    const hit = words.filter(w => name.includes(w)).length / words.length;
    if (hit > score) { score = hit; best = p; }
  });
  return score >= 0.6 ? best : null;
}
/** A catalog item named from the plan text: no price, no labor, flagged "from plans". */
export function planProduct(text, field, catalog) {
  const id = 'plan-' + field + '-' + slug(text);
  let p = catalog.find(c => c.id === id);
  if (p) return p;
  const unit = field === 'base' ? 'LF' : (field === 'door' || field === 'window') ? 'EA' : 'SF';
  const category = { floor: 'flooring', base: 'trim', wall: 'paint', ceiling: 'commercial', door: 'door', window: 'window' }[field];
  p = { id, category, kind: KIND_OF[field], name: titleCase(text), unit, price: 0, labor: 0, color: '#b0b0b0', sku: '', vendor: '', notes: `Made from the plans: "${String(text).trim()}". Enter its price and labor.`, fromPlans: true, priceNeeded: true, laborNeeded: true };
  if (field === 'ceiling') p.ceiling = true;
  if (field === 'door') Object.assign(p, { openingType: 'door', w: 3, h: 6.67, sill: 0 });
  if (field === 'window') Object.assign(p, { openingType: 'window', w: 3, h: 5, sill: 3 });
  catalog.push(p);
  return p;
}
function resolve(text, field, catalog, made) {
  if (!text || NONE_RE.test(String(text).trim())) return null;
  const m = matchProduct(text, field, catalog);
  if (m) return m.id;
  const before = catalog.length, p = planProduct(text, field, catalog);
  if (catalog.length > before) made.push(p);
  return p.id;
}

// ---------- sizes: 3'-0" x 7'-0", 3-0 x 7-0, 3070, 2868, 36x80, 3'x5' ----------
export function parseSize(s) {
  const t = String(s || '').replace(/[″]/g, '"').replace(/[′]/g, "'");
  const ftin = v => { const m = String(v).trim().match(/^(\d+)\s*'?\s*[-\s]?\s*(\d+(?:\.\d+)?)?\s*"?$/); if (!m) return NaN; return +m[1] + (m[2] ? +m[2] / 12 : 0); };
  let m = t.match(/(\d+\s*'\s*-?\s*\d*\s*"?|\d+-\d+)\s*[x×X]\s*(\d+\s*'\s*-?\s*\d*\s*"?|\d+-\d+)/);
  if (m) { const w = ftin(m[1].replace(/'/, ' ').replace(/-/, ' ')), h = ftin(m[2].replace(/'/, ' ').replace(/-/, ' ')); if (w > 0 && h > 0) return { w, h }; }
  m = t.match(/\b(\d{2,3})\s*[x×X]\s*(\d{2,3})\b/);
  if (m) { const a = +m[1], b = +m[2]; if (a >= 18 && b >= 18) return { w: a / 12, h: b / 12 }; }
  m = t.match(/\b([1-9])([0-9])([1-9])([0-9])\b/);   // 3070 = 3'-0" × 7'-0"
  if (m) return { w: +m[1] + +m[2] / 12, h: +m[3] + +m[4] / 12 };
  return null;
}

// ---------- tables from positioned text ----------
// texts: [{ x, y, text }] with y growing down, in any unit; tol: how far apart two lines are.
function rowsOf(texts, tol) {
  const s = texts.filter(t => t.text && t.text.trim()).slice().sort((a, b) => a.y - b.y || a.x - b.x), rows = [];
  s.forEach(t => { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - t.y) <= tol) r.items.push(t); else rows.push({ y: t.y, items: [t] }); });
  rows.forEach(r => { r.items.sort((a, b) => a.x - b.x); r.text = r.items.map(i => i.text).join(' '); });
  return rows;
}
const HEAD = {
  room: [['name', /^(room( name)?|space|name|area)$/], ['no', /^(no\.?|number|room no\.?|#|rm\.? ?no\.?)$/], ['floor', /^(floor|flooring|flr\.?)$/], ['base', /^(base|cove|skirting)$/], ['wall', /^(walls?|wall finish)$/], ['ceiling', /^(ceiling|clg\.?|ceil\.?)$/], ['sf', /^(sf|s\.f\.|sq\.? ?ft\.?|area \(?sf\)?|net sf)$/]],
  door: [['mark', /^(mark|door|no\.?|door no\.?|#|tag)$/], ['size', /^(size|width x height|w x h)$/], ['width', /^(width|w)$/], ['height', /^(height|h|ht\.?)$/], ['type', /^(type|style|door type)$/], ['material', /^(material|matl\.?|door material|construction|core)$/], ['frame', /^(frame|frame material|frm\.?)$/], ['qty', /^(qty\.?|quan\.?|quantity|count|no\. req\.?)$/]],
  window: [['mark', /^(mark|window|no\.?|#|tag|type mark)$/], ['size', /^(size|width x height|w x h|rough opening)$/], ['width', /^(width|w)$/], ['height', /^(height|h|ht\.?)$/], ['type', /^(type|style|operation|window type)$/], ['material', /^(material|frame|matl\.?)$/], ['qty', /^(qty\.?|quan\.?|quantity|count|no\. req\.?)$/]],
};
function headerOf(row, kind) {
  const cols = [];
  row.items.forEach(it => { const w = norm(it.text); const hit = HEAD[kind].find(([, re]) => re.test(w)); if (hit && !cols.some(c => c.key === hit[0])) cols.push({ key: hit[0], x: it.x }); });
  return cols;
}
function readTable(rows, i, cols, tol, used) {
  rows[i].items.forEach(it => used.add(it));
  const out = [], xs = cols.map(c => c.x).sort((a, b) => a - b), gap = xs.length > 1 ? Math.min(...xs.slice(1).map((x, k) => x - xs[k])) : 50;
  let lastY = rows[i].y;
  for (let j = i + 1; j < rows.length; j++) {
    const r = rows[j];
    if (r.y - lastY > tol * 8) break;
    const cells = {};
    r.items.forEach(it => {
      // the column whose header starts nearest to the left of (or just right of) this text
      let best = null, bd = Infinity;
      cols.forEach(c => { const d = it.x - c.x; const score = d >= -gap * 0.35 ? Math.abs(d) : Infinity; if (score < bd) { bd = score; best = c; } });
      if (best) cells[best.key] = cells[best.key] ? cells[best.key] + ' ' + it.text : it.text;
    });
    if (Object.keys(cells).length < 2) { if (out.length) break; else continue; }
    if (/schedule/i.test(r.text)) break;
    out.push(cells); lastY = r.y; r.items.forEach(it => used.add(it));
  }
  return out;
}

/**
 * Everything the plans say. texts: [{x, y, text}] (y down). tol: line spacing tolerance in those units.
 * Returns { rooms: [{name, no, floor, base, wall, ceiling}], doors: [{mark, size, type, material}], windows: […],
 *           notes: { floor, floorOffice, floorWet, base, ceiling, drywall, door } (plan text per slot), tags: texts }.
 */
export function readPlanText(texts, tol = 4) {
  const rows = rowsOf(texts, tol), spec = { rooms: [], doors: [], windows: [], notes: {}, tags: texts }, used = new Set();
  rows.forEach((r, i) => {
    let cols;
    if ((cols = headerOf(r, 'room')).some(c => c.key === 'floor') && cols.some(c => ['base', 'wall', 'ceiling'].includes(c.key)) && cols.some(c => c.key === 'name' || c.key === 'no')) spec.rooms.push(...readTable(rows, i, cols, tol, used));
    else {
      const ctx = norm((rows[i - 1] ? rows[i - 1].text : '') + ' ' + r.text);
      for (const kind of ['window', 'door']) {
        if (!ctx.includes(kind)) continue;
        cols = headerOf(r, kind);
        if (cols.some(c => c.key === 'mark') && cols.some(c => ['size', 'width', 'type', 'material'].includes(c.key))) { (kind === 'window' ? spec.windows : spec.doors).push(...readTable(rows, i, cols, tol, used)); break; }
      }
    }
  });
  // general notes: anywhere in the text
  // general notes: the text that is not in a schedule
  const all = ' ' + texts.filter(t => !used.has(t)).map(t => t.text).join(' \n ') + ' ';
  const note = (re, slot) => { const m = all.match(re); if (m && !spec.notes[slot]) spec.notes[slot] = m[0].trim(); };
  note(/\d*\s*(["”]|in\.?|inch)?\s*(rubber|vinyl)\s*(cove\s*)?base/i, 'base');
  note(/solid[\s-]*core[\w\s-]{0,30}?door|doors?[\w\s,-]{0,20}?solid[\s-]*core/i, 'door');
  note(/5\/8\s*["”]?\s*(type|typ\.?)\s*["”]?\s*x\b[^.\n]{0,30}/i, 'drywall');
  note(/\bACT\b[^.\n]{0,20}|acoustic(al)?\s*ceiling[^.\n]{0,20}|lay[\s-]*in\s*ceiling[^.\n]{0,20}/i, 'ceiling');
  note(/carpet\s*tile[^.\n]{0,25}/i, 'floorOffice');
  note(/\bLVT\b[^.\n]{0,25}|luxury\s*vinyl\s*(tile|plank)[^.\n]{0,25}/i, 'floor');
  note(/\bVCT\b[^.\n]{0,25}/i, 'floor');
  note(/(porcelain|ceramic)\s*tile[^.\n]{0,40}(rest\s*rooms?|toilet|bath)/i, 'floorWet');
  return spec;
}

const sameRoom = (a, b) => { const x = norm(a).replace(/\broom\b/g, '').trim(), y = norm(b).replace(/\broom\b/g, '').trim(); return !!x && !!y && (x === y || (x.length > 3 && y.length > 3 && (x.includes(y) || y.includes(x)))); };

/**
 * Put what the plans say on a level's rooms and openings (as o.plan) and on the project (project.plan:
 * drywall, base). labels: the plan's text in plan feet [{x, y, text}] (to find door tags near doors).
 * Returns { fields, made: [new catalog items], rooms, doors }.
 */
export function applyPlanSpec(project, level, spec, catalog, labels = []) {
  const made = [];
  let fields = 0;
  const put = (o, field, id) => { if (!id) return; o.plan = o.plan || {}; o.plan[field] = id; fields++; };
  const N = spec.notes || {};
  const noteId = slot => N[slot] ? resolve(N[slot], slot === 'drywall' ? 'wall' : slot === 'door' ? 'door' : slot === 'base' ? 'base' : slot === 'ceiling' ? 'ceiling' : 'floor', catalog, made) : null;
  project.plan = project.plan || {};
  if (N.drywall) { const dw = catalog.find(p => p.id === 'dw-5-8x') || null; if (dw) { project.plan.drywall = dw.id; fields++; } }
  const nBase = noteId('base'); if (nBase) { project.plan.baseboard = nBase; fields++; }
  const nCeil = noteId('ceiling'), nFloor = noteId('floor'), nOffice = noteId('floorOffice'), nWet = noteId('floorWet'), nDoor = noteId('door');
  let roomsHit = 0;
  level.rooms.forEach(r => {
    const row = spec.rooms.find(x => sameRoom(x.name, r.name)) || spec.rooms.find(x => x.no && labels.some(l => norm(l.text) === norm(x.no) && inPoly(l, r.points)));
    const k = roomKind(r.name);
    if (row) {
      roomsHit++;
      if (row.floor) put(r, 'floor', resolve(row.floor, 'floor', catalog, made));
      if (row.base) { if (NONE_RE.test(row.base.trim())) { r.baseboard = false; fields++; } else put(r, 'base', resolve(row.base, 'base', catalog, made)); }
      if (row.wall) put(r, 'wall', resolve(row.wall, 'wall', catalog, made));
      if (row.ceiling) put(r, 'ceiling', /gyp|gwb|drywall|\bgb\b/i.test(row.ceiling) && !/act|acoustic/i.test(row.ceiling) ? null : resolve(row.ceiling, 'ceiling', catalog, made));
      return;
    }
    if (k === 'office' && nOffice) put(r, 'floor', nOffice);
    else if ((k === 'restroom' || k === 'bath') && nWet) put(r, 'floor', nWet);
    else if (!['bedroom', 'closet', 'restroom', 'bath', 'laundry', 'garage', 'storage'].includes(k) && nFloor) put(r, 'floor', nFloor);
    if (nCeil && k !== 'restroom' && k !== 'storage') put(r, 'ceiling', nCeil);
  });
  // doors and windows: a schedule row by the tag printed next to it; one-type schedules apply to all
  let doorsHit = 0;
  const near = (o, w) => { const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; let best = null, bd = 4; labels.forEach(l => { const d = Math.hypot(l.x - c.x, l.y - c.y); if (d < bd) { bd = d; best = l; } }); return best; };
  level.openings.forEach(o => {
    const w = level.walls.find(x => x.id === o.wallId); if (!w) return;
    const list = o.type === 'window' ? spec.windows : spec.doors, field = o.type === 'window' ? 'window' : 'door';
    // an IFC door / window: its own material and type text
    if (o.specText && !(o.plan && o.plan.product)) { put(o, 'product', resolve(o.specText, field, catalog, made)); doorsHit++; return; }
    let row = null;
    if (list.length) {
      const tag = near(o, w);
      if (tag) row = list.find(x => x.mark && norm(x.mark) === norm(tag.text));
      if (!row) { const kinds = new Set(list.map(x => norm((x.type || '') + ' ' + (x.material || '')))); if (kinds.size === 1 && !w.exterior) row = list[0]; }
    }
    if (row) {
      doorsHit++;
      const text = [row.type, row.material].filter(Boolean).join(' ');
      if (text) put(o, 'product', resolve(text, field, catalog, made));
      const sz = parseSize(row.size || (row.width && row.height ? row.width + ' x ' + row.height : ''));
      if (sz) { o.width = Math.round(sz.w * 12) / 12; o.height = Math.round(sz.h * 12) / 12; o.plan = o.plan || {}; o.plan.width = o.width; fields++; }
    } else if (field === 'door' && nDoor && !w.exterior) put(o, 'product', nDoor);
  });
  return { fields, made, rooms: roomsHit, doors: doorsHit };
}
function inPoly(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }
