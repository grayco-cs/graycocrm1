// roomparts.js — patch ROOMDESIGN (owner 12/24: "click the mirror and choose a new mirror, click tile choose a new tile … tile layouts, all types,
// color of accents like hinges handles mirror surround lights etc"). The shared list of looks for the small parts of a kitchen or a bath: metal
// finishes, which parts have a metal of their own, tile layouts, grout colors and joints, accent bands, edges, niches, and the mirrors, lights,
// drains, towel bars and paper holders. PLAIN DATA: it imports nothing, so the website, the plan builder and the customer page read the same file.
// Every id is permanent: never change one and never use one again for something else. No prices here (price needed), no maker names.

/* ── metal finishes: [id, name, name in Spanish, color on the screen, how rough (0 = a mirror)] ── */
export const FINISHES = [
  ['chrome', 'Polished chrome', 'Cromo pulido', '#eef0f2', 0.08], ['nickel', 'Brushed nickel', 'Níquel cepillado', '#b9b5ad', 0.32], ['pnickel', 'Polished nickel', 'Níquel pulido', '#ddd6c9', 0.1], ['stainless', 'Stainless', 'Acero inoxidable', '#c3c6c9', 0.3],
  ['black', 'Matte black', 'Negro mate', '#1d1d1f', 0.55], ['gunmetal', 'Gunmetal', 'Gris plomo', '#55585c', 0.34], ['bronze', 'Oil-rubbed bronze', 'Bronce aceitado', '#3d2f26', 0.45],
  ['bgold', 'Brushed gold', 'Oro cepillado', '#cfa65b', 0.3], ['gold', 'Champagne bronze', 'Bronce champán', '#c2a27a', 0.28], ['brass', 'Brushed brass', 'Latón cepillado', '#b8935a', 0.3], ['pbrass', 'Polished brass', 'Latón pulido', '#dcb455', 0.09], ['abrass', 'Aged brass', 'Latón envejecido', '#8a6b3c', 0.46],
  ['copper', 'Copper', 'Cobre', '#a9643f', 0.3], ['white', 'White', 'Blanco', '#f4f3ef', 0.4]];

/* ── the parts that can have a metal of their own ── id = the part (the plan keeps it as "m" + id: mhng, mfau …; the customer's pick has the same key) */
export const PARTS = [
  ['hng', 'Hinges', 'Bisagras', 'kitchen bath'], ['hdl', 'Door handle', 'Manija de la puerta', 'kitchen bath'], ['shf', 'Shower frame', 'Marco de la ducha', 'bath'], ['fau', 'Faucet', 'Grifo', 'kitchen bath'], ['fil', 'Tub filler', 'Grifo de la bañera', 'bath'],
  ['shd', 'Shower head and valve', 'Regadera y llave', 'bath'], ['mir', 'Mirror frame', 'Marco del espejo', 'bath'], ['lit', 'Lights', 'Luces', 'kitchen bath'], ['pul', 'Cabinet pulls', 'Jaladeras', 'kitchen bath'], ['drn', 'Drain', 'Desagüe', 'bath'], ['twl', 'Towel bar', 'Toallero', 'bath'], ['tph', 'Paper holder', 'Portarrollos', 'bath']];
export const partsFor = space => PARTS.filter(p => p[3].includes(space));
/* the metal of one part of one piece: its own, else the metal of the whole piece */
export const finishOf = (look, part, or) => (look && (look['m' + part] || look.metal)) || or || 'nickel';

/* ── how tile is laid ── [id, name, name in Spanish, 'lay' = any tile of the right shape can be laid so, 'shape' = the tile itself has this shape] */
export const LAYOUTS = [
  ['stack', 'Straight stack', 'Apilado recto', 'lay'], ['vstack', 'Vertical stack', 'Apilado vertical', 'lay'], ['brick', '1/2 brick', 'Ladrillo a la mitad', 'lay'], ['third', '1/3 offset', 'Desfase de un tercio', 'lay'], ['vbrick', 'Vertical brick', 'Ladrillo vertical', 'lay'],
  ['herring', 'Herringbone, 45°', 'Espiga a 45°', 'lay'], ['herr90', 'Herringbone, 90°', 'Espiga a 90°', 'lay'], ['herr2', 'Double herringbone, 45°', 'Espiga doble a 45°', 'lay'], ['herr290', 'Double herringbone, 90°', 'Espiga doble a 90°', 'lay'], ['chev', 'Chevron', 'Chevrón', 'lay'],
  ['basket', 'Basketweave', 'Tejido de cesta', 'lay'], ['diag', 'Diagonal', 'Diagonal', 'lay'], ['pane', 'Windowpane', 'Marco de ventana', 'lay'], ['book', 'Book-matched slab', 'Losa en espejo', 'lay'],
  ['hex', 'Hexagon', 'Hexágono', 'shape'], ['penny', 'Penny round', 'Redondo pequeño', 'shape'], ['picket', 'Picket', 'Estaca', 'shape'], ['fish', 'Scallop', 'Escama', 'shape'], ['rhomb', 'Diamond', 'Rombo', 'shape'], ['arab', 'Lantern', 'Farol', 'shape'], ['check', 'Checkerboard', 'Tablero', 'shape'],
  ['vers', 'Versailles (French)', 'Versalles', 'shape'], ['hop', 'Pinwheel', 'Molinete', 'shape'], ['mosaic', 'Small square mosaic', 'Mosaico cuadrado', 'shape'], ['kitkat', 'Kit-kat (finger) mosaic', 'Mosaico de tiras', 'shape'], ['hand', 'Irregular handmade', 'Hecho a mano irregular', 'shape'], ['dots', 'Basketweave with dots', 'Cesta con puntos', 'shape'], ['ledge', 'Stacked stone', 'Piedra apilada', 'shape'], ['flute', 'Fluted', 'Acanalado', 'shape']];
/* which shape of tile a layout is (a tile = { tw, th, lay, vary … } in inches) */
export function shapeOf(p) { if (!p || !p.tw) return ''; const L = p.lay, m = Math.min(p.tw, p.th), M = Math.max(p.tw, p.th); if (/^(hex|penny|picket|fish|rhomb|arab|check|vers|hop|dots|ledge|flute)$/.test(L)) return L; if (/^stack$/.test(L) && M <= 2.1) return 'mosaic'; if (/^vstack$/.test(L) && m < 1) return 'kitkat'; if (p.vary && p.gloss && !p.rough && M <= 8) return 'hand'; return ''; }
/* the layouts one tile can take: only what makes sense for its shape */
export function laysFor(p) {
  if (!p || !p.tw) return []; const m = Math.min(p.tw, p.th), M = Math.max(p.tw, p.th), r = M / m, n = Number.isInteger(r); if (/^(check|pattern\d?)$/.test(p.lay)) return [p.lay, 'diag']; if (p.vein && p.tw >= 60 && !p.rough) return ['stack', 'book'];
  if (!/^(brick|third|stack|vstack|vbrick|herring|diag|basket|plank)$/.test(p.lay) || p.tw >= 60 || p.rough || (p.color2 && p.lay === 'diag')) return [];
  return ['brick', ...(r >= 2 ? ['third'] : []), 'stack', ...(r > 1.2 ? ['vstack', 'vbrick'] : []), ...(r >= 2 && r <= 6.1 && n ? ['herring', 'herr90'] : []), ...(r >= 4 && r <= 8.1 && n ? ['herr2', 'herr290'] : []), ...(r >= 2.9 && r <= 8.1 ? ['chev'] : []), 'diag', ...(r >= 2 && r <= 4 && n ? ['basket'] : []), ...(r === 1 && m >= 3 && m <= 12 ? ['pane'] : []), ...(p.vein && M >= 24 ? ['book'] : [])];
}
const rgb = h => { const n = parseInt(String(h || '#888888').slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, far = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
/* one tap on a layout: the same tile if it can be laid so, else the tile of that shape nearest in color. list = the tiles that may be used. → { id, lay } or null */
export function tileFor(layout, tile, list) {
  const L = LAYOUTS.find(x => x[0] === layout); if (!L || !tile) return null; if (L[3] === 'lay' && laysFor(tile).includes(layout)) return { id: tile.id, lay: layout }; if (L[3] === 'shape' && shapeOf(tile) === layout) return { id: tile.id, lay: '' };
  const like = p => (shapeOf(p) ? 60 : 0) + far(p.color, tile.color) + (tile.vein && !p.vein ? 25 : 0) + (p.rough ? 90 : 0) + Math.abs(Math.min(p.tw, p.th) - 3) * (layout === 'book' ? 0 : 2), ok = list.filter(p => p.tw && !p.own && (L[3] === 'shape' ? shapeOf(p) === layout : laysFor(p).includes(layout))).sort((a, b) => like(a) - like(b))[0]; return ok ? { id: ok.id, lay: L[3] === 'shape' ? '' : layout } : null;
}

/* ── grout ── the plan keeps one word: color, or color:joint in sixteenths of an inch ("gray:2" = gray, 1/8″; "auto:4" = close to the tile, 1/4″) */
export const GROUTS = [['', 'Close to the tile', '', 'Como el azulejo'], ['white', 'White', '#f4f3ef', 'Blanco'], ['warm', 'Warm white', '#e6dfd1', 'Blanco cálido'], ['lightgray', 'Light gray', '#c9c9c5', 'Gris claro'], ['gray', 'Gray', '#8f908e', 'Gris'], ['charcoal', 'Charcoal', '#4a4b4c', 'Carbón'], ['black', 'Black', '#1f2021', 'Negro'], ['sand', 'Sand', '#c6b18f', 'Arena'], ['brown', 'Brown', '#6f5843', 'Café']];
export const JOINTS = [['', 'As usual', 'Normal'], ['1', '1/16″', '1/16″'], ['2', '1/8″', '1/8″'], ['3', '3/16″', '3/16″'], ['4', '1/4″', '1/4″'], ['6', '3/8″', '3/8″']];
export const splitGrout = g => { const [c, j] = String(g || '').split(':'); return { c: c === 'auto' ? '' : c, j: j || '' }; };
export const joinGrout = (c, j) => (j ? (c || 'auto') + ':' + j : c || '');
export const groutHex = g => { const { c } = splitGrout(g), q = GROUTS.find(x => x[0] === c); return q ? q[2] : /^#[0-9a-f]{6}$/i.test(c) ? c : ''; };
export const jointFt = g => { const n = +splitGrout(g).j; return n > 0 && n <= 8 ? n / 192 : 0; };

/* ── tile height, accent band, edge, niche ── */
export const TILE_TOP = [['', 'As it is', 'Como está'], ['7', 'Just over the glass, 7′', 'Hasta el vidrio, 7′'], ['ceil', 'Up to the ceiling', 'Hasta el techo']];
export const BANDS = [['', 'One line across', 'Una línea'], ['two', 'Two thin lines', 'Dos líneas finas'], ['up', 'A stripe up behind the shower', 'Una franja vertical'], ['top', 'A border at the top', 'Una cenefa arriba']];
export const TILE_EDGES = [['', 'None', 'Sin borde'], ['metal', 'Metal edge', 'Borde de metal'], ['pencil', 'Pencil trim', 'Moldura fina'], ['stone', 'Stone edge, like the counter', 'Borde de piedra']];
export const NICHES = [['', 'One niche', 'Un nicho'], ['tall', 'Tall niche', 'Nicho alto'], ['wide', 'Long niche', 'Nicho largo'], ['two', 'Two niches', 'Dos nichos'], ['no', 'No niche', 'Sin nicho']];

/* ── the pieces ── id | rk (what the 3D draws) | v (which one) | name | width | depth | height | how high it hangs (feet) */
const ROWS = `
rd-mir-full|mir|full|Mirror – full height, thin frame|2|0.1|6|0.4
rd-mir-archfull|mir|archfull|Mirror – full height, arched|2.2|0.1|6|0.4
rd-mir-wide|mir|wide|Mirror – one long mirror over two sinks|5|0.1|3|3.5
rd-mir-soft|mir|soft|Mirror – round corners, thin frame|2.2|0.1|3.2|3.4
rd-mir-thick|mir|thick|Mirror – wide metal frame|2.5|0.1|3.2|3.4
rd-mir-wood|mir|wood|Mirror – wood frame|2.5|0.1|3.2|3.4
rd-mir-beaded|mir|beaded|Mirror – classic beaded frame|2.4|0.1|3.2|3.4
rd-mir-bevel|mir|bevel|Mirror – beveled edge, no frame|2.4|0.1|3|3.5
rd-mir-pane|mir|pane|Mirror – window-pane frame|2.4|0.1|3.2|3.4
rd-mir-hex|mir|hex|Mirror – six sides|2.4|0.1|2.7|3.6
rd-mir-pebble|mir|pebble|Mirror – free shape|2.2|0.1|3|3.5
rd-mir-ledround|mir|ledround|Mirror – round, lit from behind|2.6|0.1|2.6|3.7
rd-mir-ledarch|mir|ledarch|Mirror – arched, lit from behind|2.2|0.1|3.3|3.4
rd-mir-ledwide|mir|ledwide|Mirror – long, lit from behind|5|0.1|2.8|3.6
rd-mir-medlit|mir|medlit|Medicine cabinet – lit edge|2|0.4|2.8|3.5
rd-mir-medarch|mir|medarch|Medicine cabinet – arched|1.7|0.4|2.8|3.5
rd-mir-medthree|mir|medthree|Medicine cabinet – three doors|4|0.4|2.6|3.6
rd-van4|light|van4|Vanity light – four glass shades|2.6|0.5|0.7|6.7
rd-vanglobe|light|vanglobe|Vanity light – three glass globes|2|0.5|0.7|6.7
rd-vanmetal|light|vanmetal|Vanity light – three metal shades|2|0.5|0.7|6.7
rd-vanlinen|light|vanlinen|Vanity light – two linen shades|1.6|0.5|0.8|6.7
rd-vanslim|light|vanslim|Vanity light – slim lit line|3|0.3|0.15|6.9
rd-sconce-globe|light|sconceglobe|Wall light – white globe|0.55|0.6|0.9|5.2
rd-sconce-tube|light|sconcetube|Wall light – up and down tube|0.4|0.45|1|5.1
rd-sconce-linen|light|sconcelinen|Wall light – linen shade|0.6|0.6|1.1|5.1
rd-sconce-candle|light|sconcecandle|Wall light – two candles|0.9|0.5|1.2|5
rd-sconce-arm|light|sconcearm|Wall light – swing arm, metal shade|0.6|0.9|0.9|5.2
rd-sconce-line|light|sconceline|Wall light – tall lit bar|0.25|0.3|2|4.8
rd-drain-square|drain|square|Shower drain – square|0.36|0.36|0.02|0
rd-drain-round|drain|round|Shower drain – round|0.36|0.36|0.02|0
rd-drain-linear|drain|linear|Shower drain – long, along the wall|2.6|0.25|0.02|0
rd-drain-tile|drain|tile|Shower drain – hidden under tile|0.42|0.42|0.02|0
rd-acc-bar18|acc|bar18|Towel bar – 18″|1.5|0.25|0.12|4
rd-acc-bar24|acc|bar24|Towel bar – 24″|2|0.25|0.12|4
rd-acc-bardbl|acc|bardbl|Towel bar – double, 24″|2|0.45|0.3|4
rd-acc-ring|acc|ring|Towel ring|0.55|0.25|0.65|3.8
rd-acc-heat|acc|heat|Towel warmer|1.7|0.4|2.6|2.6
rd-acc-tph|acc|tph|Paper holder – open arm|0.55|0.3|0.25|2.1
rd-acc-tphpost|acc|tphpost|Paper holder – two posts|0.65|0.3|0.25|2.1
rd-acc-tphshelf|acc|tphshelf|Paper holder – with a shelf|0.65|0.33|0.35|2.1
rd-acc-tphcover|acc|tphcover|Paper holder – with a cover|0.55|0.3|0.4|2.1
rd-acc-hook|acc|hook|Robe hook|0.2|0.25|0.3|5.4`;
/* wall tile in shapes we did not have: id | name | color | second color | width | height (inches) | layout */
const TILE = `
tile-w-diamond-3-5-white|Diamond 3×5 – white|#f3f2ed||3|5|rhomb
tile-w-diamond-3-5-sage|Diamond 3×5 – sage|#9dab92||3|5|rhomb
tile-w-diamond-3-5-black|Diamond 3×5 – black|#242527||3|5|rhomb
tile-w-diamond-3-5-blue-and-white|Diamond 3×5 – blue and white|#f1f1ec|#5f7f9a|3|5|rhomb
tile-w-checkerboard-4-4-black-and-white|Checkerboard 4×4 – black and white|#f2f1ec|#242527|4|4|check
tile-w-checkerboard-4-4-sage-and-cream|Checkerboard 4×4 – sage and cream|#efe8d8|#9dab92|4|4|check
tile-w-checkerboard-4-4-blush-and-white|Checkerboard 4×4 – blush and white|#f4f1ec|#d3a99b|4|4|check
tile-w-pinwheel-mosaic-white-with-black|Pinwheel mosaic – white with black|#f2f1ed|#242527|2|1|hop
tile-w-pinwheel-mosaic-white-with-gray|Pinwheel mosaic – white with gray|#f2f1ed|#a3a5a4|2|1|hop
tile-w-french-pattern-ivory-stone-look|French pattern – ivory stone look|#dfd3bd||16|24|vers
tile-w-french-pattern-gray-stone-look|French pattern – gray stone look|#b9b7b1||16|24|vers
tile-w-square-mosaic-2-2-white|Square mosaic 2×2 – white|#f3f3f0||2|2|stack
tile-w-square-mosaic-2-2-black|Square mosaic 2×2 – black|#25262a||2|2|stack
tile-w-square-mosaic-2-2-sea-green|Square mosaic 2×2 – sea green|#86aca2||2|2|stack`;
const CAT = { mir: 'other', light: 'electrical', drain: 'plumbing', acc: 'other' }, TINT = { mir: '#cfdbe2', light: '#b9b5ad', drain: '#b9b5ad', acc: '#b9b5ad' }, base = { price: 0, labor: 0, sku: '', vendor: '', notes: '', priceNeeded: true, laborNeeded: true };
export const ROOMPARTS = [
  ...ROWS.trim().split('\n').map(l => l.split('|')).map(([id, rk, v, name, w, d, h, elev]) => ({ id, category: CAT[rk], kind: 'object', name, unit: 'EA', color: TINT[rk], ...base, w: +w, d: +d, h: +h, objType: 'box', rk, v, elev: +elev, ...(rk === 'drain' ? { style: 1 } : {}) })),
  ...TILE.trim().split('\n').map(l => l.split('|')).map(([id, name, color, color2, tw, th, lay]) => ({ id, category: 'tile', kind: 'object', name: 'Wall tile – ' + name, unit: 'SF', color, ...base, w: 8, d: 0.04, h: 1.5, elev: 3, objType: 'panel', tw: +tw, th: +th, lay, gloss: lay === 'vers' ? 0 : 1, ...(color2 ? { color2 } : {}), ...(lay === 'vers' ? { vein: 'fine' } : {}) }))];

/* ── what opens when a part of the picture is tapped: the part the 3D says → [the choice that opens, the part whose metal shows with it] ── */
export const TAP = { hng: ['metal', 'hng'], hdl: ['metal', 'hdl'], shf: ['metal', 'shf'], fau: ['fau', 'fau'], fil: ['fill', 'fil'], shd: ['trim', 'shd'], mir: ['mir', 'mir'], lit: ['light', 'lit'], pul: ['hw', 'pul'], drn: ['drain', 'drn'], twl: ['twl', 'twl'], tph: ['tph', 'tph'], glass: ['glass', 'shf'], tile: ['tile', ''], pan: ['pan', ''], band: ['band', ''], nich: ['nich', ''], edge: ['edge', ''], counter: ['counter', ''], cab: ['cab', ''], bas: ['bas', ''] };
/* the choice a part's own metal shows with, the other way round */
export const METAL_OF = { fau: 'fau', fill: 'fil', trim: 'shd', mir: 'mir', light: 'lit', hw: 'pul', drain: 'drn', twl: 'twl', tph: 'tph', glass: 'shf' };

/* ── what belongs to a kind of style (roomthemes.js TAGS): put forward first, "In this style", next to the style's own picks ── */
export const BY_STYLE = {
  Modern: { mir: ['rd-mir-soft', 'rd-mir-ledarch', 'rd-mir-ledround', 'rd-mir-full'], light: ['rd-vanslim', 'rd-sconce-tube', 'rd-sconce-line'], twl: ['rd-acc-bar24', 'rd-acc-heat'], tph: ['rd-acc-tph', 'rd-acc-tphshelf'], drain: ['rd-drain-linear', 'rd-drain-tile'], grout: ['', 'lightgray'], metal: ['black', 'gunmetal', 'nickel'] },
  Classic: { mir: ['rd-mir-beaded', 'rd-mir-bevel', 'rd-mir-pane'], light: ['rd-van4', 'rd-sconce-linen', 'rd-sconce-candle'], twl: ['rd-acc-bardbl', 'rd-acc-ring'], tph: ['rd-acc-tphpost', 'rd-acc-tphcover'], drain: ['rd-drain-round', 'rd-drain-square'], grout: ['white', 'lightgray'], metal: ['chrome', 'pnickel', 'pbrass'] },
  'Warm wood': { mir: ['rd-mir-wood', 'rd-mir-pebble'], light: ['rd-vanlinen', 'rd-sconce-linen'], twl: ['rd-acc-bar24'], tph: ['rd-acc-tph'], drain: ['rd-drain-square'], grout: ['warm', 'sand'], metal: ['bronze', 'abrass', 'black'] },
  Dark: { mir: ['rd-mir-thick', 'rd-mir-archfull'], light: ['rd-vanmetal', 'rd-sconce-arm'], twl: ['rd-acc-bar24'], tph: ['rd-acc-tph'], drain: ['rd-drain-linear'], grout: ['charcoal', 'black'], metal: ['black', 'gunmetal', 'bgold'] },
  Light: { mir: ['rd-mir-archfull', 'rd-mir-bevel'], light: ['rd-vanglobe', 'rd-sconce-globe'], twl: ['rd-acc-bar24'], tph: ['rd-acc-tphpost'], drain: ['rd-drain-square'], grout: ['white', 'warm'], metal: ['nickel', 'chrome', 'bgold'] },
  Colorful: { mir: ['rd-mir-pebble', 'rd-mir-hex'], light: ['rd-sconce-globe', 'rd-vanglobe'], twl: ['rd-acc-ring'], tph: ['rd-acc-tphpost'], drain: ['rd-drain-round'], grout: ['white', 'gray'], metal: ['bgold', 'pbrass', 'copper'] }
};
