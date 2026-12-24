// styleset.js — patch ROOMDESIGN (owner 12/24: "Have where our employees can edit styles and also post their actual photos of that style"): one set of
// styles for PlanBuilder, the customer's portal and (later) the website. The styles we start with stay in code (roomthemes.js; outdoor below); what staff
// change is kept on the server as an override (netlify/functions/design-styles.js) and is laid over them here. The shape everywhere:
//   { id, space:'kitchen'|'bath'|'outdoor', name, words, tags[], picks{}, order, shown, photos:[{ id, url, caption, cover }] }
import { THEMES, TAGS } from './roomthemes.js';
import * as C from './roomchoices.js';
import { FRAMES } from './roomcat.js';
import { EXTRAS } from './roominside.js';
import { WOODS, FACES, TOPS, CABS, FABRICS, FRAMES as FURN } from './outdoorlib.js';

export { TAGS };
export const LEVELS = C.LEVELS, levelsOf = (t, k, cat) => (t.space === 'outdoor' || !C.LEVEL_SLOTS[t.space].includes(k) ? null : C.trio(C.slotOf(t.space, k), t.space, t, cat));
export const SPACES = [['kitchen', 'Kitchen'], ['bath', 'Bath'], ['outdoor', 'Outdoor']];
/* outdoor: name | words | tags | wood | stone | counter | doors | floor | cushions | furniture */
const OUT = `
Mountain Timber|Heavy timber, fieldstone and a fire|WD|fir-dark|stn-field-earth|ctr-od-granite-leathered-black|teak|hs-od-flag-brown|charcoal|teak
Classic Back Porch|Cedar posts and red brick|WK|cedar|brk-red-smooth|ctr-od-concrete-smooth-gray|stainless|hs-brick-runbond-red|sand|wicker
Modern Black|Black frame, concrete and clean lines|DM|black|stn-stacked-stone-charcoal|ctr-od-concrete-charcoal|black|hs-od-porc-gray|charcoal|black
Coastal White|White beams and easy blues|LC|white|sid-stucco-white-od|ctr-od-porcelain-slab-white-marble-look|white|hs-od-trav-ivory|blue|teak
Tuscan Courtyard|Limestone, warm wood and clay|WK|oak|stn-limestone-cut|ctr-od-limestone-honed-cream|teak|hs-travertine-french-ivory|rust|wicker
River Lodge|River rock and honey fir|WD|fir-honey|stn-river-rock-mix|ctr-soapstone-charcoal|green|hs-od-flag-tan|green|wicker
Southern Brick|White-washed brick and light wood|LK|cedar-light|brk-white-washed|ctr-granite-white-ice|gray|hs-brick-herring-clay|cream|gray
Warm Contemporary|Walnut tones over smooth tan|WM|walnut|stn-ledgestone-tan|ctr-od-porcelain-slab-warm-stone-look|black|hs-od-porc-sand|cream|black`;
const TG = { L: 'Light', D: 'Dark', W: 'Warm wood', C: 'Colorful', K: 'Classic', M: 'Modern' }, slug = n => n.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const OUTDOOR = OUT.trim().split('\n').map((l, i) => { const [name, words, t, wood, face, counter, cab, floor, fabric, frame] = l.split('|'); return { id: 'o-' + slug(name), space: 'outdoor', name, words, tags: [...t].map(c => TG[c]), order: i, picks: { wood, face, counter, cab, floor, fabric, frame } }; });
export const BUILT = [...THEMES, ...OUTDOOR];
export const builtOf = space => BUILT.filter(t => t.space === space);

/* ── what can be picked for a style: k, name, how it is drawn, options ({ id, name } or a product), blank = may be left empty, many = more than one ── */
const code = l => l.map(q => ({ id: q[0], name: q[1], color: q[2], code: true })), ids = (l, re) => p => (l ? l.includes(p.id) : re.test(p.id));
const fromChoices = space => C.SLOTS[space].filter(s => !/^(ac[cwl]|m[a-z]{3}|joint|th|band|bandat|nich|nichk|edge|trim|fill)$/.test(s.k)).map(s => ({ k: s.k, n: s.n, pic: s.pic, slot: s, of: cat => C.optionsOf(s, cat).map(p => ({ id: s.list ? p.id : C.idFor(s, p), name: C.nameOf(s, s.list ? p.id : C.idFor(s, p), cat), p: s.list ? null : p })).concat(s.slab ? [{ id: 'slab', name: 'Same as the counter' }] : []), blank: s.k === 'isl' ? 'Same as the cabinets' : s.k === 'lay' ? 'As the tile comes' : /^(grout|drain|twl|tph)$/.test(s.k) ? 'Nothing special' : '' }));
const rk = (k, n, pic, r, strip) => ({ k, n, pic, of: cat => cat.filter(p => p.rk === r).map(p => ({ id: p.id, name: p.name.replace(strip, ''), p })) }), few = (k, n, l, more) => ({ k, n, pic: '', of: () => code(l), ...more });
const prods = (k, n, pic, f) => ({ k, n, pic, of: cat => cat.filter(f).map(p => ({ id: p.id, name: p.name.replace(/^Countertop – /, '').replace(/ \(per[^)]*\)/, ''), p })) });
const plus = (s, f, strip) => ({ ...s, of: cat => [...s.of(cat), ...cat.filter(f).map(p => ({ id: p.id, name: p.name.replace(strip, ''), p }))] });
export const PICKS = {
  kitchen: [...fromChoices('kitchen').map(s => (s.k === 'light' ? plus(s, p => p.rk === 'light' && /^(rd-chand|rd-lin|rd-flush)$/.test(p.id), /^(Light|Lights) – /) : s)), few('ext', 'Finishing pieces', EXTRAS.filter(q => /^(crown|stack|rail|valance|corbel|ends|flute|toel|ucl)$/.test(q.v)).map(q => [q.v, q.name]), { many: true })],
  bath: [...fromChoices('bath').map(s => (s.k === 'van' ? plus(s, p => p.id === 'rd-ped', /$^/) : s.k === 'pan' ? plus(s, p => p.category === 'tile' && p.tw && p.tw <= 6 && /mosaic|penny|hexagon|pebble/i.test(p.name) || p.id === 'tile-w-large-12-24-white-matte', /^Wall tile – /) : s.k === 'tub' ? plus(s, p => /^rd-tub-(deck|walkin)$/.test(p.id), /^Tub – /) : s)), rk('bas', 'Sink bowl', 'model', 'basin', /^Bath sink – |^Sink – /), rk('trim', 'Shower trim', 'model', 'trim', /^Shower trim – /), rk('fill', 'Tub filler', 'model', 'fill', /^Tub filler – /), rk('front', 'Shower front', 'model', 'gdoor', /^Shower front – /), few('frame', 'Shower frame', FRAMES)],
  outdoor: [few('wood', 'Wood', WOODS), prods('face', 'Stone, brick', 'floor', ids(FACES)), prods('counter', 'Counter', 'slab', ids(TOPS)), few('cab', 'Doors and drawers', CABS), prods('floor', 'Floor', 'floor', p => p.kind === 'floor' && (ids(null, /^(hs-od-|od-deck-|hs-(travertine-french|brick-(runbond|herring|basket)|bluestone|paver-(runbond|herring45|basket)|flagstone-irregular))/)(p))), few('fabric', 'Cushions', FABRICS), few('frame', 'Furniture', FURN)]
};
/* the ids the server accepts for each pick */
export function pickIds(cat) { const o = {}; SPACES.forEach(([sp]) => { o[sp] = {}; PICKS[sp].forEach(s => { o[sp][s.k] = { ids: s.of(cat).map(q => q.id), ...(s.blank ? { blank: 1 } : {}), ...(s.many ? { many: 1 } : {}) }; }); }); return o; }

/* the server's list over our own: rows = [{ id, space, name, words, tags, picks, shown, photos, order … }]; nothing from the server = our own */
export function merged(rows) {
  const by = new Map((rows || []).map(r => [r.id, r])), l = BUILT.map(t => (by.has(t.id) ? { ...t, ...by.get(t.id) } : { ...t, shown: true, photos: [] })); (rows || []).forEach(r => { if (!BUILT.some(t => t.id === r.id) && r.picks) l.push(r); });
  const at = {}; l.forEach((t, i) => { at[t.id] = i; }); return l.sort((a, b) => (a.order == null ? 999 : a.order) - (b.order == null ? 999 : b.order) || at[a.id] - at[b.id]);
}
