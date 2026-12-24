// roomlevels.js — patch LEVELS (owner 12/24, a standing rule: "Always have good better best options"). For every part of a room: which of our products
// are Good, Better and Best. Plain data and two small functions, nothing imported, so the website can read it too. A level is only our order of the
// choices (a plain builder's piece → a nicer one → the showpiece): it is never a price, and staff can choose other pieces per style in Edit styles.
export const LEVELS = [['good', 'Good', 'Bueno'], ['better', 'Better', 'Mejor'], ['best', 'Best', 'Lo mejor']];
/* the parts that have the three levels, per room. Colors of paint, grout and layouts are taste, not a level */
export const LEVEL_SLOTS = {
  kitchen: ['cab', 'isl', 'hw', 'counter', 'splash', 'floor', 'metal', 'fau', 'light', 'sink', 'app', 'range', 'hood'],
  bath: ['cab', 'van', 'hw', 'counter', 'tile', 'pan', 'floor', 'metal', 'fau', 'light', 'mir', 'tub', 'glass', 'trim', 'fill', 'drain', 'wc', 'twl', 'tph']
};
/* a list = the pieces of that level by their short name, the most usual first. A pattern list is tried from Best down to Good */
const RANK = {
  hw: ['knob bar square', 'cup sknob long', 'ring edge leather'], metal: ['nickel chrome white', 'black stainless bronze gunmetal', 'pnickel bgold brass pbrass abrass gold copper'],
  'kitchen.fau': ['klow ktwo', 'kpull ksquare', 'kbridge kspring'], 'bath.fau': ['bsingle bcenter', 'bwide bsquare bcross btall', 'bwall bgoose bwater'],
  'kitchen.light': ['dome cone', 'globe cylinder', 'lantern drum'], 'bath.light': ['van3 van2 sconce', 'vanbar van4 vanglobe vanmetal vanlinen sconce-globe sconce-tube sconce-linen', 'vanslim sconce-line sconce-arm sconce-candle'],
  sink: ['drop dropone double', 'under low white dark darkdouble', 'farm farmfl work farmss farmbk farmcu'], app: ['wh bk', 'ss bs', 'pn'], range: ['back coil', 'slide ind', 'pro classic'], hood: ['under', 'chimney chimney-bk glass angled insert', 'box taper curve pro copper'],
  van: ['cab', 'drawers furn float vessel console', 'wood trough tower makeup'], mir: ['rect bare med', 'round arch pill soft thick wood bevel wide hex full pane', 'led ledround ledarch ledwide archfull beaded pebble medlit medarch medthree'],
  tub: ['soak', 'rect barrel slip1 slipper oval-bk', 'claw plinth copper'], glass: ['clear frosted', 'lowiron rain gray', 'reeded grid'], trim: ['round square bar', 'rain sqrain cross spray', 'rainwall panel pipe'], fill: ['wall deck', 'floor floorsq', 'tel'],
  drain: ['round', 'square', 'linear tile'], wc: ['round tall ada', 'skirted square black', 'wall smart high'], twl: ['bar18 ring', 'bar24 bardbl', 'heat'], tph: ['tph tphpost', 'tphcover', 'tphshelf']
};
const PRE = { fau: 'rd-fau-', light: /^rd-(pend-)?/, sink: 'rd-sink-', hood: 'rd-hood-', van: 'rd-van-', mir: 'rd-mir-', tub: 'rd-tub-', glass: 'rd-glass-', trim: 'rd-trim-', fill: 'rd-fill-', drain: 'rd-drain-', wc: 'rd-wc-', twl: 'rd-acc-', tph: 'rd-acc-' };
const CTR = [/quartzite|marble-(carrara|black|emerald)|soapstone|travertine|end-grain|calacatta|bold-gray|gold-veins|with-white-veins/, /quartz|granite|concrete|stainless/, /laminate|solid|butcher/];
const TILE = [/marble(?!-look)|zellige|slab|copper|pinwheel|french|travertine|chevron-mosaic|herringbone|glass-sheet|stacked-stone|fluted|lantern/, /handmade|picket|penny|hexagon|glass|finger|slim|chevron|fish|extra-large|patterned|basketweave|brick|diamond|checkerboard|tin|stainless|shiplap/, /./];
const FLR = [/marble-(carrara|checker)|travertine|slate|terrazzo|24-48|36-36|star-and|herringbone|chevron|french|basketweave|pebbles|walnut|white-oak|brazilian|mahogany|teak|reclaimed|rough|pinwheel|cherry|hickory$|maple|saltillo/, /eng-|solid|stain|hardwood|porcelain|24-24|8-48|wood-look|hexagon|penny|patterned|checkerboard|polished|terracotta/, /./], CHEAP = /^flr-(lvp|lam)-/;
const DOOR = { 'flat-slab': 0, shaker: 0, beadboard: 1, 'slim-shaker': 1, 'raised-panel': 2, reeded: 2 }, down = (l, s) => 2 - l.findIndex(r => r.test(s));
/* 0 good, 1 better, 2 best, -1 = it has no level (for example "no handles") */
export function gradeOf(space, k, id) {
  id = String(id || ''); if (k === 'cab' || k === 'isl') { const d = Object.keys(DOOR).sort((a, b) => b.length - a.length).find(x => id.startsWith('cab-' + x + '-')); return d ? Math.min(2, DOOR[d] + (/-(walnut|white-oak|rift-oak)$/.test(id.replace(/-base$/, '')) ? 1 : 0)) : -1; }
  if (k === 'counter') return /^ctr-/.test(id) ? down(CTR, id) : -1; if (k === 'splash' || k === 'tile') return /^tile-/.test(id) ? down(TILE, id) : -1;
  if (k === 'floor') return CHEAP.test(id) ? 0 : /^flr-/.test(id) ? down(FLR, id) : -1; if (k === 'pan') return !/^flr-/.test(id) ? -1 : /mosaic/.test(id) ? 0 : /basketweave|pebbles/.test(id) ? 2 : 1;
  const R = RANK[space + '.' + k] || RANK[k]; if (!R) return -1; const s = PRE[k] ? id.replace(PRE[k], '') : id; return R.findIndex(l => l.split(' ').includes(s));
}
/* where a piece stands in its own level: the usual one first */
export function orderOf(space, k, id) { const R = RANK[space + '.' + k] || RANK[k]; if (!R) return 0; const s = PRE[k] ? String(id).replace(PRE[k], '') : id, l = R[gradeOf(space, k, id)]; return l ? l.split(' ').indexOf(s) : 99; }
/* pieces with sizes and looks of their own (the plan builder's list of models): the first pattern that fits, Best first */
const MODEL = {
  range: [/range-(36|48|p\d+|classic|dual)/, /range-(g?30|ind|two)/, /back|coil/], fridge: [/four|cd-|window|built|col/, /french/, /./], dw: [/panel|-pn/, /-ss|-bs|wine/, /./], micro: [/built/, /-ss|-bs/, /./], oven: [/steam|speed|coffee/, /two|wall|micro/, /./], cook: [/pro|ind36|down36/, /ind|gas|down/, /./],
  shower: [/tile/, /mid|neo/, /base/], basin: [/vstone|vglass|trough|vesselsq/, /under|vessel/, /./], gdoor: [/zero|double/, /hinged|slider|half|open/, /./], ped: [/console|trough/, /rd-ped|half/, /./], uc: [/-pn/, /-ss|-bs/, /./]
};
export const modelGrade = p => { const R = MODEL[(p || {}).rk]; return R ? 2 - R.findIndex(r => r.test(p.id)) : -1; };
/* does it belong in that room at all? wood and carpet do not go on a bathroom floor, carpet not in a kitchen */
export const fits = (space, k, id) => (k === 'fill' ? !/deck/.test(id) : k !== 'floor' || (space === 'bath' ? !/carpet|hardwood|-solid-|-eng-|-stain-|-lam-/.test(id) : !/carpet|penny|2-hexagon|pebbles|mosaic/.test(id)));
export const woodish = id => /lvp|lam-|hardwood|solid|eng-|stain|wood-look/.test(id);
