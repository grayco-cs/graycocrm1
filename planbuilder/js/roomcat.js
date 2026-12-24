// roomcat.js — patch ROOMDESIGN (owner 12/24: "add backsplashes and have a catalog of different types of tubs vanities toilets cooktops granite and
// quartz colors faucets and shower trims shower glass different floor tile and wall tile … appliances too all kinds microwaves wine cooler fridges
// ovens sinks"). More pieces, slabs and tile for roomlib.js, and the sections of the Catalog. Pure data: no page, no 3D.
// NO PRICE AND NO LABOR (priceNeeded / laborNeeded). No maker is named; stones go by their common trade names. Colors are screen approximations.
// rk = which piece the 3D draws (roomfix3d.js, roommore.js), v = which model of it, vein = how a slab is drawn (STONES, tilelook.js).

import { LAYOUTS } from './roomparts.js';
export { GROUTS, JOINTS, groutHex, jointFt, splitGrout, joinGrout, laysFor } from './roomparts.js';

const slug = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/½/g, '-half').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out = [], add = (id, category, kind, name, unit, color, x = {}) => out.push({ id, category, kind, name, unit, price: 0, labor: 0, color, sku: '', vendor: '', notes: '', priceNeeded: true, laborNeeded: true, ...x });
const O = (id, cat, name, color, w, d, h, rk, v, x = {}) => add(id, cat, 'object', name, 'EA', color, { w, d, h, objType: 'box', rk, v, ...x });
const W0 = '#f8f8f6', SS = '#c7cbcf', BK = '#2f3134', BS = '#54575b', WT = '#f3f4f4', PN = '#e9e4da';

/* ── choices that are not a product by themselves ── */
export const EDGES = [['eased', 'Square'], ['bull', 'Round'], ['bevel', 'Bevel'], ['ogee', 'Ogee'], ['thick', 'Thick, 2½″']];
export const SPLASH = [['no', 'None'], ['low', '4″ strip'], ['full', 'Up to the wall cabinets'], ['ceil', 'Up to the ceiling'], ['range', 'Behind the range only']];
export const GLASST = [['clear', 'Clear glass'], ['lowiron', 'Extra-clear glass'], ['frosted', 'Frosted glass'], ['rain', 'Rain glass'], ['reeded', 'Reeded glass'], ['gray', 'Gray tinted glass'], ['grid', 'Clear glass with a metal grid']];
export const FRAMES = [['frameless', 'No frame'], ['semi', 'Slim frame'], ['framed', 'Full frame']];
/* the glass of a shower as a type and a frame; older plans kept both in one word */
export const glassOf = K => { const g = (K || {}).glass || 'frameless', f = (K || {}).frame; return g === 'frameless' || g === 'framed' ? { t: 'clear', f: f || g } : { t: g, f: f || (g === 'grid' ? 'framed' : 'frameless') }; };
/* a shower's trim, from an older plan's head */
export const trimOf = K => (K || {}).trim || { rain: 'rain', both: 'bar' }[(K || {}).head] || 'round';

/* ── stone: how each slab is made up. ft = feet the picture covers; b = clouds, g = grains, f = bands that flow, v = veins (numbers for 1024 × 1024) ── */
export const STONES = {
  /* granite */
  cecilia: { ft: 4, b: [['#d9c08c', 46, 40, 90, 0.5], ['#8f7446', 22, 25, 60, 0.45]], g: [['#e6d6ae', 2600, 4, 13, 0.6], ['#a98b56', 1500, 4, 12, 0.55], ['#4b3c2b', 1100, 2, 8, 0.75], ['#6e2f2a', 230, 3, 8, 0.8]] },
  venetian: { ft: 4, b: [['#e6d5b0', 50, 40, 100, 0.5], ['#b79a6b', 26, 25, 60, 0.4]], g: [['#f0e6cd', 2600, 4, 14, 0.55], ['#b3956a', 900, 3, 11, 0.5], ['#5a4836', 800, 2, 7, 0.7], ['#c9a24e', 500, 3, 9, 0.5]] },
  ornamental: { ft: 4, b: [['#cdae74', 40, 40, 90, 0.5]], g: [['#e8d3a3', 2300, 5, 15, 0.6], ['#a37d45', 1600, 4, 12, 0.55], ['#5e4527', 900, 2, 8, 0.7]] },
  ubatuba: { ft: 4, b: [['#1f2a22', 40, 40, 90, 0.6]], g: [['#3e4a38', 2400, 4, 14, 0.55], ['#161b17', 2400, 4, 14, 0.6], ['#8a7a45', 420, 3, 9, 0.7], ['#aab4a0', 160, 2, 6, 0.7]] },
  baltic: { ft: 4, b: [['#3a2a22', 40, 40, 90, 0.5]], g: [['#1c1614', 1400, 4, 12, 0.7], ['#7e553d', 620, 16, 34, 0.85], ['#a77a5a', 520, 8, 18, 0.6], ['#2a1e19', 700, 3, 10, 0.7]], ring: ['#c0a48a', 620, 0.28] },
  tanbrown: { ft: 4, b: [['#33231d', 40, 40, 90, 0.5]], g: [['#171312', 2200, 5, 15, 0.7], ['#6d3c2c', 1500, 6, 17, 0.7], ['#9a8b84', 330, 3, 8, 0.5]] },
  bluepearl: { ft: 4, b: [['#3a4656', 40, 40, 90, 0.5]], g: [['#1d2128', 2200, 6, 16, 0.75], ['#64788f', 1300, 6, 17, 0.75], ['#a9bccd', 420, 4, 11, 0.75]] },
  galaxy: { ft: 4, b: [['#0f0f11', 30, 60, 120, 0.4]], g: [['#1d1d20', 1600, 3, 9, 0.6], ['#c98f55', 240, 1.5, 4.5, 0.95], ['#f0e3cf', 120, 1, 3.4, 0.95]] },
  steelgray: { ft: 4, b: [['#4c5053', 40, 40, 90, 0.5]], g: [['#2b2e30', 3800, 3, 10, 0.6], ['#7b8082', 3000, 3, 9, 0.6], ['#b8bdbe', 500, 2, 6, 0.6]] },
  luna: { ft: 4, b: [['#c9c7c2', 40, 40, 90, 0.5]], g: [['#f3f2ee', 2600, 4, 13, 0.75], ['#8d8d8a', 2300, 3, 11, 0.6], ['#2e2e2e', 1500, 2, 8, 0.75], ['#b9a08c', 420, 3, 8, 0.4]] },
  moon: { ft: 4, b: [['#ded7cb', 50, 40, 110, 0.5], ['#aaa49b', 20, 30, 80, 0.35]], g: [['#f6f2ea', 2300, 4, 14, 0.7], ['#a59d92', 1200, 3, 10, 0.45], ['#4a4440', 620, 2, 7, 0.65], ['#7f4a42', 110, 2, 6, 0.8]] },
  alaska: { ft: 4, b: [['#eceae6', 50, 50, 120, 0.6], ['#9c9a98', 22, 25, 70, 0.4]], g: [['#faf9f7', 1900, 5, 17, 0.75], ['#8a8886', 1100, 3, 12, 0.5], ['#33302f', 800, 2, 9, 0.75]] },
  riverw: { ft: 8, b: [['#efeae2', 30, 60, 160, 0.5]], f: { c: ['#a9a49d', '#cfc8bc', '#8f8a85', '#e2dacb'], n: 200, amp: 46, w: [1.5, 12], a: 0.4 }, g: [['#7c2f30', 260, 1.5, 4, 0.75], ['#6f6b67', 1300, 1, 4, 0.4]] },
  fantasy: { ft: 8, b: [['#dcd3c8', 30, 60, 160, 0.5]], f: { c: ['#8c8078', '#b7a898', '#efe9e0', '#6f6a68', '#a28d7c'], n: 260, amp: 80, w: [2, 20], a: 0.5 } },
  viscount: { ft: 8, b: [['#e9e9e8', 40, 60, 160, 0.5]], f: { c: ['#6b6d70', '#a5a7a9', '#33363a', '#f6f6f5'], n: 240, amp: 90, w: [1.5, 12], a: 0.45 }, g: [['#3a3b3d', 1300, 1, 5, 0.4]] },
  antico: { ft: 4, b: [['#c9bcb0', 40, 40, 100, 0.5], ['#8d8580', 20, 30, 80, 0.4]], g: [['#efe7dd', 1700, 5, 17, 0.7], ['#938a84', 1500, 4, 13, 0.5], ['#b48a80', 500, 4, 12, 0.45], ['#3d3735', 600, 2, 8, 0.7]] },
  bordeaux: { ft: 8, b: [['#d2b790', 30, 60, 150, 0.5]], f: { c: ['#6b2f2a', '#a96d4b', '#ead9b6', '#3b2724', '#c69a63'], n: 280, amp: 110, w: [2, 18], a: 0.5 }, g: [['#4b2c27', 900, 1, 5, 0.5]] },
  caledonia: { ft: 4, b: [['#a69c8f', 40, 40, 90, 0.5]], g: [['#d6cbbb', 2100, 5, 15, 0.65], ['#7d6f64', 1700, 4, 13, 0.55], ['#33302e', 1300, 3, 10, 0.75], ['#a86f5a', 420, 4, 11, 0.5]] },
  dallas: { ft: 4, b: [['#e4e0d8', 50, 40, 100, 0.5]], g: [['#f7f5f0', 2300, 4, 13, 0.7], ['#b9b2a8', 1500, 3, 10, 0.5], ['#6b3b3c', 420, 2, 7, 0.8], ['#4c4a49', 420, 2, 6, 0.7]] },
  verde: { ft: 4, b: [['#36483c', 40, 40, 90, 0.5]], g: [['#1e2a22', 2300, 5, 15, 0.7], ['#5c7562', 1700, 4, 13, 0.6], ['#b7a978', 330, 3, 8, 0.6]] },
  /* quartz: clean fields and drawn veins. v: [color, how many, width, strength, slant 0.4 flat … 1.5 steep, branches] */
  qstatuary: { ft: 8, b: [['#f8f8f7', 24, 80, 200, 0.4], ['#e6e7e8', 12, 60, 160, 0.35]], v: [['#7e8388', 4, 6.5, 0.62, 0.72, 3], ['#aeb2b5', 6, 2, 0.5, 0.8, 1]] },
  qborghini: { ft: 8, b: [['#f7f5f1', 24, 80, 200, 0.4]], v: [['#a99f93', 3, 8, 0.5, 0.65, 3], ['#c09a5a', 5, 2.4, 0.75, 0.7, 2], ['#c9c3ba', 6, 1.6, 0.5, 0.9, 1]] },
  qfeather: { ft: 8, b: [['#f4f4f3', 24, 80, 200, 0.4]], v: [['#a7abae', 22, 1.5, 0.55, 0.9, 2]] },
  qblackgold: { ft: 8, b: [['#1b1c1e', 24, 80, 200, 0.4]], v: [['#c39a55', 4, 3.4, 0.85, 0.7, 3], ['#8e7448', 6, 1.3, 0.6, 0.8, 1]] },
  qblackwhite: { ft: 8, b: [['#1c1d20', 24, 80, 200, 0.4], ['#2c2e32', 14, 60, 140, 0.5]], v: [['#eceae6', 5, 3.6, 0.8, 0.75, 3], ['#9fa1a3', 7, 1.3, 0.5, 0.9, 1]] },
  qgraystorm: { ft: 8, b: [['#8f9294', 40, 60, 180, 0.5], ['#6f7376', 20, 50, 130, 0.4]], v: [['#f0f0ee', 5, 3, 0.7, 0.7, 3], ['#4c5053', 6, 1.6, 0.5, 0.8, 1]] },
  qtaj: { ft: 8, b: [['#ece2d0', 40, 60, 180, 0.5], ['#d6c4a5', 20, 50, 130, 0.4]], v: [['#c4a878', 6, 3, 0.4, 0.55, 2], ['#b4966a', 6, 1.3, 0.45, 0.6, 1]] },
  qsparkle: { ft: 3, g: [['#c9ced1', 900, 2, 6, 0.9], ['#9fa6aa', 420, 2, 5, 0.9]] },
  qsparkleb: { ft: 3, g: [['#7d858b', 700, 2, 6, 0.95], ['#d5dadd', 260, 1.5, 4, 0.95]] },
  qterrazzo: { ft: 4, g: [['#b9b3a8', 260, 12, 34, 0.95], ['#8a8f8d', 200, 10, 30, 0.95], ['#d3b796', 160, 10, 28, 0.95], ['#5f6462', 120, 8, 22, 0.95], ['#ffffff', 260, 8, 22, 0.9]] },
  qconcrete: { ft: 8, b: [['#a8a7a3', 60, 40, 180, 0.4], ['#8c8b88', 60, 30, 150, 0.35]], g: [['#77767a', 900, 0.6, 2.4, 0.3]] },
  qblue: { ft: 8, b: [['#f2f3f4', 24, 80, 200, 0.4]], v: [['#5b7690', 4, 5.5, 0.6, 0.7, 3], ['#a5b6c4', 6, 1.8, 0.5, 0.8, 1]] },
  qgreen: { ft: 8, b: [['#2f4a40', 40, 60, 180, 0.5], ['#223830', 20, 50, 130, 0.5]], v: [['#dfe6df', 4, 2.6, 0.65, 0.7, 3], ['#86a294', 7, 1.4, 0.5, 0.8, 1]] },
  qcream: { ft: 4, g: [['#fbf5e9', 2300, 2, 7, 0.6], ['#c9b698', 1500, 1.5, 5, 0.5], ['#a28c6d', 420, 1.5, 4, 0.5]] },
  qpepper: { ft: 4, g: [['#2c2d2e', 1700, 1.2, 4.2, 0.8], ['#9b9c9c', 1700, 1.2, 4, 0.6], ['#ffffff', 900, 1.5, 4, 0.7]] },
  qespresso: { ft: 4, g: [['#5d4537', 1900, 2, 6, 0.6], ['#241a15', 1900, 2, 6, 0.7], ['#a88f79', 300, 1.5, 4, 0.7]] },
  /* others, also used by tile */
  emerald: { ft: 8, b: [['#1f4a3c', 40, 60, 180, 0.6], ['#12332a', 24, 50, 130, 0.5]], v: [['#dbe6dc', 5, 2.4, 0.6, 0.8, 3], ['#6f9a86', 9, 1.6, 0.5, 0.9, 2]] },
  travertine: { ft: 6, b: [['#dccbb0', 40, 60, 160, 0.5]], f: { c: ['#c4ad8a', '#ece0c9', '#b59b78', '#e3d3b7'], n: 130, amp: 7, w: [1, 9], a: 0.42 }, g: [['#9c835f', 700, 1, 5, 0.6]] },
  slate: { ft: 4, b: [['#5e6362', 60, 30, 120, 0.5], ['#7a6a55', 14, 30, 90, 0.35], ['#46505a', 26, 30, 100, 0.45]], f: { c: ['#3f4444', '#7a7f7e'], n: 40, amp: 26, w: [0.6, 3], a: 0.3 } },
  terrazzo: { ft: 3, g: [['#b06d4b', 210, 8, 22, 0.95], ['#6f7d74', 210, 8, 22, 0.95], ['#3b3d3f', 160, 6, 18, 0.95], ['#d9b98a', 210, 7, 20, 0.95], ['#ffffff', 160, 6, 16, 0.9]] }
};
const slab = (n, color, vein) => add(`ctr-${slug(n)}`, 'countertop', 'object', `Countertop – ${n}`, 'SF', color, { material: n.split(' – ')[0], w: 8, d: 2.125, h: 0.125, elev: 2.875, objType: 'box', vein });
[['New Venetian Gold', '#cdb68c', 'venetian'], ['Giallo Ornamental', '#c6a467', 'ornamental'], ['Baltic Brown', '#54392c', 'baltic'], ['Tan Brown', '#3d2a24', 'tanbrown'], ['Blue Pearl', '#3f4b5a', 'bluepearl'], ['Black Galaxy', '#141416', 'galaxy'], ['Steel Gray', '#505457', 'steelgray'], ['Luna Pearl', '#c4c2bd', 'luna'], ['Moon White', '#dcd5c9', 'moon'], ['Alaska White', '#e2dfda', 'alaska'], ['River White', '#e6e1d8', 'riverw'], ['Viscount White', '#dfdfde', 'viscount'], ['Bianco Antico', '#c8bbb0', 'antico'], ['Typhoon Bordeaux', '#c9a982', 'bordeaux'], ['Caledonia', '#a2968a', 'caledonia'], ['Dallas White', '#dfdad2', 'dallas'], ['Verde Butterfly', '#3a4d40', 'verde']].forEach(([n, c, v]) => slab('Granite – ' + n, c, v));
[['bright white with bold gray veins', '#f5f5f4', 'qstatuary'], ['white with warm gray and gold veins', '#f5f2ec', 'qborghini'], ['white with fine feather veins', '#f3f3f2', 'qfeather'], ['white with blue-gray veins', '#f0f1f2', 'qblue'], ['white with sparkle', '#f2f2f0', 'qsparkle'], ['ivory with soft gold drift', '#e9dfcb', 'qtaj'], ['cream, fine grain', '#e4d8c2', 'qcream'], ['salt and pepper', '#bdbdbb', 'qpepper'], ['terrazzo white', '#efece5', 'qterrazzo'], ['light concrete', '#aeada9', 'qconcrete'], ['storm gray with white veins', '#85898c', 'qgraystorm'], ['espresso brown', '#3f2e26', 'qespresso'], ['deep green with white veins', '#2c463c', 'qgreen'], ['black with white veins', '#1d1e21', 'qblackwhite'], ['black with gold veins', '#1c1d1f', 'qblackgold'], ['black with sparkle', '#1b1c1e', 'qsparkleb']].forEach(([n, c, v]) => slab('Quartz – ' + n, c, v));
[['Quartzite – Fantasy Brown', '#cfc4b7', 'fantasy'], ['Marble – emerald green', '#1d4437', 'emerald'], ['Travertine – ivory', '#dccbb0', 'travertine'], ['Butcher block – walnut end grain', '#6a4a35', '']].forEach(([n, c, v]) => slab(n, c, v || undefined));

/* ── wall tile. tw × th inches; lay = how it lies; gloss; vary = 1 uneven glaze, 2 stronger, 3 a mix of color and color2 ── */
const T = (n, color, tw, th, lay, x = {}) => add(`tile-w-${slug(n)}`, 'tile', 'object', `Wall tile – ${n}`, 'SF', color, { w: 8, d: 0.04, h: 1.5, elev: 3, objType: 'panel', tw, th, lay, gloss: 1, ...x });
const many = (l, f) => l.forEach(([c, h, x]) => f(c, h, x || {}));
many([['cream', '#eadfca'], ['taupe', '#b7aa9b'], ['teal', '#2f6b6c'], ['brick red', '#94483a']], (c, h) => T(`Subway 3×6 – ${c}`, h, 6, 3, 'brick'));
many([['white', '#f4f4f1'], ['pearl gray', '#d2d3d1'], ['black', '#26272a']], (c, h) => T(`Beveled subway 3×6 – ${c}`, h, 6, 3, 'brick', { bevel: 1 }));
many([['white', '#f3f3ef'], ['light gray', '#c9ccca'], ['ink blue', '#33475e'], ['olive', '#7c805c']], (c, h) => T(`Slim subway 2×8 – ${c}`, h, 8, 2, 'stack'));
many([['white', '#f4f4f0'], ['almond', '#e4d8c4'], ['smoke', '#8d9090']], (c, h) => T(`Wide subway 4×12 – ${c}`, h, 12, 4, 'third'));
many([['white', '#f0ece2'], ['sea', '#6fa39b'], ['emerald', '#2f6a53'], ['honey', '#c99a58'], ['midnight', '#2b3b52'], ['blush', '#d9b3a4']], (c, h) => T(`Zellige look 4×4 – ${c}`, h, 4, 4, 'stack', { vary: 2 }));
many([['white', '#efebe1'], ['jade', '#4f8a76'], ['ash', '#a9aaa5']], (c, h) => T(`Zellige look 2½×8 – ${c}`, h, 8, 2.5, 'brick', { vary: 2 }));
many([['white', '#f3f2ec'], ['sage', '#97a68a'], ['clay', '#b87a5c'], ['charcoal', '#46484a']], (c, h) => T(`Finger mosaic ½×6 – ${c}`, h, 6, 0.75, 'vstack', { vary: 1 }));
many([['old red', '#9a5340'], ['whitewash', '#ddd6cb'], ['charcoal', '#54504d'], ['sand', '#c2a582']], (c, h) => T(`Thin brick – ${c}`, h, 8, 2.375, 'brick', { gloss: 0, vary: 2, rough: 'brick' }));
many([['gray', '#8f8d88'], ['golden', '#b99a6c'], ['charcoal', '#4f5152'], ['white quartz', '#dedcd6']], (c, h) => T(`Stacked stone – ${c}`, h, 24, 6, 'ledge', { gloss: 0, vary: 2, rough: 'stone' }));
many([['white', '#f4f3ee'], ['soft green', '#a8b39d'], ['slate blue', '#6d7f8e']], (c, h) => T(`Beadboard panel – ${c}`, h, 3, 96, 'bead', { gloss: 0, rough: 'bead' }));
T('Shiplap boards – white', '#f2f1ec', 96, 7, 'ship', { gloss: 0, rough: 'bead' }); T('Shiplap boards – natural wood', '#b08a5e', 96, 7, 'ship', { gloss: 0, wood: 1, rough: 'bead' });
many([['silver', '#c2c5c7'], ['copper', '#b0694a'], ['antique white', '#e9e3d4'], ['black', '#2d2d2e']], (c, h) => T(`Pressed tin 12×12 – ${c}`, h, 12, 12, 'tin', { gloss: 0, metal: /silver|copper/.test(c) ? 1 : 0 }));
T('Stainless steel sheet', '#c5c8ca', 48, 48, 'sheet', { metal: 1, gloss: 0 }); T('Hammered copper sheet', '#b26a45', 48, 48, 'hammer', { metal: 1, gloss: 0 });
many([['white', '#eef4f2'], ['sea green', '#8db9ab'], ['sky', '#a9c4d3'], ['graphite', '#3b4146']], (c, h) => T(`Glass sheet, one piece – ${c}`, h, 96, 48, 'sheet', { gloss: 2 }));
T('Glass mosaic 1×1 – ocean mix', '#5f93a3', 1, 1, 'stack', { vary: 3, color2: '#cfe0df', gloss: 2 }); T('Glass mosaic 1×1 – smoke mix', '#777d80', 1, 1, 'stack', { vary: 3, color2: '#d5d3cc', gloss: 2 }); T('Glass strip mosaic – earth mix', '#8c7660', 4, 0.6, 'brick', { vary: 3, color2: '#d9cdb8', gloss: 2 });
T('Basketweave mosaic – marble look, black dots', '#eceae5', 2, 1, 'dots', { gloss: 0, vein: 'gray', color2: '#2a2b2d' }); T('Basketweave mosaic – cream, brown dots', '#e6dac5', 2, 1, 'dots', { gloss: 0, vein: 'fine', color2: '#6b5442' });
many([['marble look', '#e9e7e2', { vein: 'gray' }], ['gray stone look', '#a7a7a3', { vein: 'fine' }]], (c, h, x) => T(`Chevron mosaic – ${c}`, h, 4, 1.4, 'chev', { gloss: 0, ...x })); T('Chevron 3×12 – white', '#f3f3ef', 12, 3, 'chev'); T('Chevron 3×12 – forest green', '#355443', 12, 3, 'chev');
many([['white', '#f4f4f0'], ['pearl gray', '#c4c8c8'], ['aqua', '#7fb0ad']], (c, h) => T(`Lantern – ${c}`, h, 6, 7, 'arab')); many([['white', '#f2f2ee'], ['peacock', '#2c6b73'], ['sage', '#96a893']], (c, h) => T(`Fish scale – ${c}`, h, 5, 5, 'fish', { vary: 1 }));
many([['navy', '#2f4059'], ['green', '#4c7160'], ['gray', '#b9bbb9'], ['copper tone', '#a86b4b', { metal: 1, gloss: 0 }]], (c, h, x) => T(`Penny round – ${c}`, h, 1, 1, 'penny', x));
many([['sage', '#a2ae95'], ['navy', '#30425b']], (c, h) => T(`Hexagon 2″ – ${c}`, h, 2, 2, 'hex')); many([['white', '#f1f0eb'], ['terracotta', '#b8714f'], ['green', '#54745f']], (c, h) => T(`Hexagon 5″ – ${c}`, h, 5, 5, 'hex', { vary: 1 })); T('Picket 3×12 – light gray', '#cfd1cf', 12, 3, 'picket'); T('Picket 3×12 – black', '#242528', 12, 3, 'picket');
many([['white', '#f2f1ec'], ['sage', '#a5b09a'], ['terracotta', '#b87657']], (c, h) => T(`Fluted 6×12 – ${c}`, h, 6, 12, 'flute', { gloss: 0 }));
T('Patterned 6×6 – blue and white', '#f0eee8', 6, 6, 'pattern', { gloss: 0, color2: '#3f638c' }); T('Patterned 6×6 – terracotta and cream', '#efe5d3', 6, 6, 'pattern2', { gloss: 0, color2: '#b0633f' });
T('Travertine 3×6 – ivory', '#dccbb0', 6, 3, 'brick', { gloss: 0, vein: 'travertine' }); T('Tumbled travertine 4×4', '#d3bf9f', 4, 4, 'stack', { gloss: 0, vein: 'travertine', vary: 1 }); T('Marble herringbone mosaic – green', '#1f4a3c', 3, 1, 'herring', { gloss: 0, vein: 'emerald' });
T('Large 12×24 – travertine look', '#dccbb0', 24, 12, 'brick', { gloss: 0, vein: 'travertine' }); T('Large 12×24 – slate look', '#5e6362', 24, 12, 'brick', { gloss: 0, vein: 'slate' }); T('Large 12×24 – terrazzo', '#eae6dd', 24, 12, 'stack', { gloss: 0, vein: 'terrazzo' });
T('Large slab 60×120 – white marble look', '#f5f5f4', 120, 60, 'stack', { gloss: 1, vein: 'qstatuary' }); T('Large slab 60×120 – black marble look', '#1d1e21', 120, 60, 'stack', { gloss: 1, vein: 'qblackwhite' }); T('Large slab 60×120 – warm gold marble look', '#f5f2ec', 120, 60, 'stack', { gloss: 1, vein: 'qborghini' }); T('Large slab 60×120 – green marble look', '#1d4437', 120, 60, 'stack', { gloss: 1, vein: 'emerald' });

/* ── floor tile ── */
const F = (n, color, tw, th, lay, x = {}) => add(`flr-tl-${slug(n)}`, 'flooring', 'floor', `Floor tile – ${n}`, 'SF', color, { material: 'Tile', tw, th, lay, gloss: 0, ...x });
F('Travertine, French pattern', '#dccbb0', 24, 16, 'vers', { vein: 'travertine' }); F('Gray limestone look, French pattern', '#b5b2aa', 24, 16, 'vers', { vein: 'fine' }); F('Pinwheel 12×12 with 6×6 stone look', '#d2c5b1', 12, 6, 'hop', { vein: 'fine', color2: '#7a6b58' });
F('Travertine 18×18 on the diagonal', '#d8c6a9', 18, 18, 'diag', { vein: 'travertine' }); F('Marble checkerboard on the diagonal', '#ecebe7', 12, 12, 'diag', { vein: 'gray', color2: '#33363a' }); F('Checkerboard green and cream', '#ece5d4', 12, 12, 'check', { color2: '#46614f' }); F('Checkerboard terracotta and cream', '#ece2cf', 12, 12, 'check', { color2: '#b06d4b' });
F('Basketweave marble look, black dots', '#eceae5', 2, 1, 'dots', { vein: 'gray', color2: '#2a2b2d' }); F('Basketweave 6×12 slate look', '#5e6362', 12, 6, 'basket', { vein: 'slate' });
many([['white marble look', '#eceae5', { vein: 'gray' }], ['concrete gray', '#a7a6a2', { vein: 'fine' }], ['black', '#2b2c2e'], ['terracotta', '#b26f4e', { vary: 1 }]], (c, h, x) => F(`8″ hexagon ${c}`, h, 8, 8, 'hex', x));
F('Star and cross, terracotta and white', '#f0ebe0', 8, 8, 'star', { color2: '#b26f4e' }); F('Star and cross, gray and white', '#efeeea', 8, 8, 'star', { color2: '#8d9191' });
F('Patterned 8×8 charcoal star', '#ebe8e0', 8, 8, 'pattern2', { color2: '#45484a' }); F('Patterned 8×8 sage lattice', '#eeebe2', 8, 8, 'pattern3', { color2: '#7f917a' }); F('Patterned 8×8 terracotta star', '#eee3d1', 8, 8, 'pattern2', { color2: '#ab6443' });
/* rough wood: knots, saw marks and worn edges (drawn in tilelook.js, rough: 'wood') */
[['Rough-sawn dark hickory', '#6b4a33', '#3f2a1d'], ['Reclaimed barn oak', '#83654a', '#5a4433']].forEach(([n, c, c2]) => add(`flr-solid-${slug(n)}`, 'flooring', 'floor', `Solid hardwood 3/4" – ${n.toLowerCase()}`, 'SF', c, { color2: c2, material: 'Solid hardwood', tw: 96, th: 7, lay: 'plank', gloss: 0, vary: 3, rough: 'wood' }));
F('Wood-look plank 8×48 walnut', '#6d4d38', 48, 8, 'plank'); F('Wood-look plank 8×48 white oak', '#d6c19d', 48, 8, 'plank'); F('Wood-look herringbone 6×24 oak', '#bf9c70', 24, 6, 'herring', { wood: 1 }); F('Wood-look herringbone 6×24 gray', '#a29a8f', 24, 6, 'herring', { wood: 1 });
F('Slate 12×24 multicolor', '#5e6362', 24, 12, 'brick', { vein: 'slate' }); F('Terrazzo 24×24', '#eae6dd', 24, 24, 'stack', { vein: 'terrazzo' }); F('24×48 white marble look', '#f4f4f3', 48, 24, 'stack', { vein: 'qstatuary' }); F('24×48 concrete look', '#a8a7a3', 48, 24, 'stack', { vein: 'qconcrete' }); F('36×36 warm concrete look', '#b9b1a5', 36, 36, 'stack', { vein: 'qconcrete' });
F('Brick paver herringbone', '#9a5a45', 8, 4, 'herring', { vary: 2, rough: 'brick' }); F('River pebbles, gray and tan', '#a59c8e', 2, 2, 'pebble', { color2: '#6d6a64', vary: 3 }); F('River pebbles, white', '#e2dfd7', 2, 2, 'pebble', { color2: '#c3beb3', vary: 3 });
F('Penny round black', '#26272a', 1, 1, 'penny'); F('Penny round gray', '#b4b6b4', 1, 1, 'penny'); F('Mosaic 2×2 white', '#f1f0ec', 2, 2, 'stack'); F('Mosaic 2×2 gray stone look', '#9b9b98', 2, 2, 'stack', { vein: 'fine' }); F('Mosaic 2×2 black', '#2a2b2d', 2, 2, 'stack'); F('Chevron 3×12 marble look', '#e9e7e2', 12, 3, 'chev', { vein: 'gray' });

/* ── toilets, tubs, showers ── */
O('rd-wc-ada', 'plumbing', 'Toilet – chair height with grab bars', W0, 1.5, 2.45, 2.55, 'wc', 'ada', { objType: 'toilet' }); O('rd-wc-high', 'plumbing', 'Toilet – old style, high wall tank', W0, 1.5, 2.2, 6.6, 'wc', 'high', { objType: 'toilet' }); O('rd-wc-black', 'plumbing', 'Toilet – one-piece, matte black', '#2a2b2d', 1.4, 2.4, 2.4, 'wc', 'skirted', { objType: 'toilet' });
const tb = (v, n, w, d, h, x = {}) => O('rd-tub-' + v, 'plumbing', n, W0, w, d, h, 'tub', v, { objType: 'tub', ...x });
tb('alcoveplain', 'Alcove tub – deep, no shower', 5, 2.65, 1.75); tb('alcovejet', 'Alcove tub – with jets', 5, 2.75, 1.75); tb('deckjet', 'Drop-in tub – with jets, tiled deck', 6, 3.75, 1.9); tb('corner', 'Corner tub – with jets', 5, 5, 1.9); tb('walkin', 'Walk-in tub – door and seat', 4.4, 2.5, 3.2);
tb('slip1', 'Freestanding tub – one high back', 5.5, 2.6, 2.5); tb('plinth', 'Freestanding tub – on a base, both ends high', 5.6, 2.6, 2.35); tb('back', 'Tub – flat back against the wall', 5.6, 2.7, 1.95); tb('barrel', 'Round deep soaking tub – wood', 4, 4, 2.35);
O('rd-tub-oval-bk', 'plumbing', 'Freestanding tub – oval, black outside', '#232426', 5.5, 2.6, 1.95, 'tub', 'oval', { objType: 'tub' }); O('rd-tub-copper', 'plumbing', 'Freestanding tub – copper', '#a9643f', 5.5, 2.6, 2.2, 'tub', 'slipper', { objType: 'tub', metal: 1 });
O('rd-shower-neo', 'plumbing', 'Corner shower – angled glass front', '#f0f0ec', 3.5, 3.5, 8, 'shower', 'neo', { objType: 'shower' });

/* ── vanities: common sizes, and more styles ── */
const V = (id, v, n, w, h, x = {}) => O('rd-van-' + id, 'plumbing', n, '#f1efe9', w, 1.8, h, 'van', v, { objType: 'base', ...x });
[[24, ''], [30, ''], [36, ''], [48, ''], [60, ', one sink', '1'], [60, ', two sinks', '2'], [72, ', two sinks', '2']].forEach(([w, t, s]) => V('w' + w + (w === 60 ? '-' + s : ''), 'cab', `Bath vanity ${w}″${t}`, w / 12, 2.83, { size: 1, ...(s ? { sinks: s } : {}) }));
V('drawers', 'drawers', 'Vanity – all drawers', 4, 2.83); V('console', 'console', 'Console vanity – metal legs', 3, 2.83); V('trough', 'trough', 'Vanity – one long trough sink', 5, 2.83); V('tower', 'tower', 'Double vanity with a tower in the middle', 6, 2.83); V('makeup', 'makeup', 'Vanity with a seat in the middle', 6, 2.83); V('wood', 'open', 'Open wood vanity – slatted shelf', 3.5, 2.83);
/* bath sinks: on a vanity, or on the wall by themselves */
[['under', 'Undermount – squared'], ['oval', 'Undermount – oval'], ['drop', 'Drop-in, oval with a rim'], ['vessel', 'Vessel bowl – round'], ['vesselsq', 'Vessel – rectangle'], ['vglass', 'Vessel bowl – tinted glass'], ['vstone', 'Vessel bowl – stone'], ['trough', 'Trough – long, two faucets']].forEach(([v, n]) => O('rd-basin-' + v, 'plumbing', 'Bath sink – ' + n.toLowerCase(), v === 'vglass' ? '#7fb0ad' : v === 'vstone' ? '#8f8b84' : W0, v === 'trough' ? 3.4 : 1.6, 1.4, 0.5, 'basin', v, { elev: 2.83 }));
O('rd-lav-wall', 'plumbing', 'Bath sink – wall-mounted', W0, 1.7, 1.5, 2.9, 'ped', 'wall'); O('rd-lav-half', 'plumbing', 'Bath sink – half pedestal', W0, 1.9, 1.6, 2.9, 'ped', 'half'); O('rd-lav-console', 'plumbing', 'Bath sink – on metal legs', W0, 2.5, 1.6, 2.9, 'ped', 'legs'); O('rd-lav-trough', 'plumbing', 'Bath sink – long wall trough', W0, 4, 1.5, 2.9, 'ped', 'trough');

/* ── faucets, trims, tub fillers: a style; the metal is picked with it ── */
const S = (g, v, n, w, d, h) => O(`rd-${g}-${v}`, 'plumbing', n, '#c9ccce', w, d, h, g, v, { style: 1 });
[['kpull', 'Kitchen faucet – pull-down, high arc'], ['ksquare', 'Kitchen faucet – square'], ['kspring', 'Kitchen faucet – spring, chef style'], ['kbridge', 'Kitchen faucet – bridge with side spray'], ['klow', 'Kitchen faucet – single lever, low'], ['ktwo', 'Kitchen faucet – two handles, high arc']].forEach(([v, n]) => S('fau', v, n, 1, 0.9, 1.5)); S('fau', 'pot', 'Pot filler – over the range', 1.6, 0.8, 0.6);
[['bsingle', 'Bath faucet – single hole'], ['bwide', 'Bath faucet – widespread'], ['bcross', 'Bath faucet – widespread, cross handles'], ['bcenter', 'Bath faucet – 4″ centerset'], ['bsquare', 'Bath faucet – square'], ['bwater', 'Bath faucet – waterfall'], ['bgoose', 'Bath faucet – high arc'], ['btall', 'Bath faucet – tall, for a vessel sink'], ['bwall', 'Bath faucet – wall-mounted']].forEach(([v, n]) => S('fau', v, n, 0.9, 0.6, 0.6));
[['round', 'Shower trim – round, wall head'], ['square', 'Shower trim – square, wall head'], ['cross', 'Shower trim – cross handle, bell head'], ['bar', 'Shower trim – with a hand shower on a bar'], ['rain', 'Shower trim – rain head from the ceiling'], ['sqrain', 'Shower trim – square rain head and hand shower'], ['rainwall', 'Shower trim – rain head and wall head'], ['spray', 'Shower trim – rain, hand shower and body sprays'], ['pipe', 'Shower trim – exposed pipe'], ['panel', 'Shower trim – all-in-one panel']].forEach(([v, n]) => S('trim', v, n, 2.4, 1, 5.6));
[['floor', 'Tub filler – floor-standing, round'], ['floorsq', 'Tub filler – floor-standing, square'], ['deck', 'Tub filler – on the rim'], ['wall', 'Tub filler – from the wall'], ['tel', 'Tub filler – old style with a cradle']].forEach(([v, n]) => S('fill', v, n, 1.4, 1, 3.3));
GLASST.forEach(([v, n]) => O('rd-glass-' + v, 'plumbing', 'Shower glass – ' + n.toLowerCase(), '#dcebee', 3, 0.3, 4, 'glass', v, { style: 1 }));
export const DOORS2 = [['hinged', 'Hinged door'], ['double', 'Two hinged doors'], ['slider', 'One rolling door'], ['bypass', 'Two sliding doors'], ['open', 'Walk-in, one fixed panel'], ['zero', 'Walk-in, no curb'], ['half', 'Half wall with glass above'], ['curtain', 'Curtain rod']];
DOORS2.forEach(([v, n]) => O('rd-gdoor-' + v, 'plumbing', 'Shower front – ' + n.toLowerCase(), '#dcebee', 5, 3, 7.6, 'gdoor', v, { style: 1 }));

/* ── kitchen sinks ── */
[['drop', 'Kitchen sink – drop-in stainless, two bowls', '#c3c6c9', 2.75], ['dropone', 'Kitchen sink – drop-in white enamel', '#f8f8f6', 2.75], ['low', 'Kitchen sink – low divide stainless', '#c3c6c9', 2.75], ['work', 'Kitchen sink – workstation with a board', '#c3c6c9', 2.75], ['darkdouble', 'Kitchen sink – black composite, two bowls', '#2a2b2d', 2.75], ['white', 'Kitchen sink – white composite', '#efeeea', 2.6], ['farmfl', 'Kitchen sink – fluted white farmhouse', '#f8f8f6', 2.75], ['farmbk', 'Kitchen sink – black farmhouse', '#2a2b2d', 2.75], ['farmcu', 'Kitchen sink – hammered copper farmhouse', '#a9643f', 2.75], ['round', 'Bar sink – round, hammered copper', '#a9643f', 1.4], ['laundry', 'Laundry sink – deep, drop-in', '#f3f4f4', 2]].forEach(([v, n, c, w]) => O('rd-sink-' + v, 'plumbing', n, c, w, 1.6, 0.8, 'sink', v, { elev: 2.2 }));
O('rd-util', 'plumbing', 'Laundry tub – on legs', '#f0f0ee', 2, 2, 2.9, 'util', '');

/* ── appliances. The end of the id is the finish: ss stainless, bk black, bs black stainless, wh white, pn cabinet front ── */
const FIN = { ss: ['stainless', SS], bk: ['black', BK], bs: ['black stainless', BS], wh: ['white', WT], pn: ['cabinet fronts', PN] };
const A = (id, n, fins, w, d, h, rk, v, x = {}) => fins.split(' ').forEach(f => O(`rd-${id}-${f}`, 'appliance', `${n} – ${FIN[f][0]}`, FIN[f][1], w, d, h, rk, v, { ...x, ...(f === 'pn' ? { panel: 1 } : {}) }));
A('fr-french', 'Refrigerator 36″ French door', 'bs', 3, 2.4, 5.85, 'fridge', 'french'); A('fr-side', 'Refrigerator 36″ side by side', 'bs', 3, 2.4, 5.85, 'fridge', 'side'); A('fr-four', 'Refrigerator 36″ four door', 'ss bs', 3, 2.4, 5.85, 'fridge', 'four'); A('fr-cd', 'Refrigerator 36″ French door, counter depth', 'ss bs', 3, 2.08, 5.85, 'fridge', 'french'); A('fr-bottom', 'Refrigerator 33″ bottom freezer', 'ss bk wh', 2.75, 2.35, 5.75, 'fridge', 'bottom'); A('fr-window', 'Refrigerator 36″ with a glass door', 'ss', 3, 2.3, 6.4, 'fridge', 'window');
A('fr-col', 'Refrigerator column 30″, built-in', 'ss pn', 2.5, 2.05, 7, 'fridge', 'column'); A('fz-col', 'Freezer column 24″, built-in', 'ss pn', 2, 2.05, 7, 'fridge', 'column'); A('wine-col', 'Wine column 24″, tall', 'ss bk', 2, 2.05, 7, 'fridge', 'wine');
A('uc-fr', 'Under-counter refrigerator 24″', 'ss pn', 2, 2, 2.85, 'uc', 'fridge'); A('uc-drawers', 'Refrigerator drawers 24″', 'ss pn', 2, 2, 2.85, 'uc', 'drawers'); A('uc-bev', 'Beverage cooler 24″', 'ss bk', 2, 2, 2.85, 'uc', 'bev'); A('uc-wine15', 'Wine cooler 15″', 'ss bk', 1.25, 2, 2.85, 'uc', 'wine'); A('uc-ice', 'Ice maker 15″', 'ss pn', 1.25, 2, 2.85, 'uc', 'ice');
A('range-back', 'Range 30″ electric, controls on the back', 'ss bk wh', 2.5, 2.2, 3, 'range', 'back'); A('range-coil', 'Range 30″ electric coil', 'wh bk', 2.5, 2.2, 3, 'range', 'coil'); A('range-two', 'Range 30″ electric, two ovens', 'ss bs', 2.5, 2.2, 3, 'range', 'two'); A('range-ind', 'Range 30″ slide-in, induction', 'ss bs', 2.5, 2.2, 3, 'range', 'ind'); A('range-g30', 'Range 30″ slide-in, gas', 'bs', 2.5, 2.2, 3, 'range', 'gas'); A('range-30', 'Range 30″ slide-in, electric', 'bs', 2.5, 2.2, 3, 'range', 'elec'); A('range-dual', 'Range 30″ dual fuel, gas top and electric oven', 'ss bs', 2.5, 2.2, 3, 'range', 'gas'); A('range-p30', 'Range 30″ gas, pro style', 'ss bk', 2.5, 2.3, 3, 'range', 'pro'); A('range-p36d', 'Range 36″ dual fuel, pro style', 'ss', 3, 2.3, 3, 'range', 'pro'); A('range-p60', 'Range 60″ gas, pro style, two ovens', 'ss', 5, 2.3, 3, 'range', 'pro');
[['cream', '#efe6d2'], ['forest', '#33493c'], ['blue', '#4a6378']].forEach(([c, h]) => O('rd-range-classic-' + c, 'appliance', `Range 36″ classic, brass trim – ${c === 'forest' ? 'forest green' : c === 'blue' ? 'dusty blue' : c}`, h, 3, 2.3, 3, 'range', 'classic'));
/* patch LEVELS: the same in the usual width, a refrigerator behind cabinet fronts as wide as the usual one, and a shower between the panels and all tile */
[['cream', '#efe6d2'], ['forest', '#33493c'], ['blue', '#4a6378']].forEach(([c, h]) => O('rd-range-classic30-' + c, 'appliance', `Range 30″ classic, brass trim – ${c === 'forest' ? 'forest green' : c === 'blue' ? 'dusty blue' : c}`, h, 2.5, 2.3, 3, 'range', 'classic'));
O('rd-fr-36-pn', 'appliance', 'Refrigerator 36″ – cabinet fronts', '#e9e4da', 3, 2.1, 7, 'fridge', 'panel'); O('rd-shower-mid', 'plumbing', 'Shower – white base, tiled walls', '#f0f0ec', 4, 3, 8, 'shower', 'mid', { objType: 'shower' });
A('ov-one', 'Wall oven 30″', 'bk bs wh', 2.75, 2, 7.5, 'oven', 'one'); A('ov-two', 'Double wall oven 30″', 'ss bk bs', 2.75, 2, 7.5, 'oven', 'two'); A('ov-micro', 'Wall oven with a microwave above 30″', 'ss bk bs', 2.75, 2, 7.5, 'oven', 'micro'); A('ov-steam', 'Wall oven with a steam oven above 30″', 'ss', 2.75, 2, 7.5, 'oven', 'steam'); A('ov-speed', 'Wall oven with a speed oven above 30″', 'ss bk', 2.75, 2, 7.5, 'oven', 'micro'); A('ov-coffee', 'Wall oven with a built-in coffee machine above 30″', 'ss bk', 2.75, 2, 7.5, 'oven', 'coffee');
A('compactor', 'Trash compactor 15″', 'ss bk', 1.25, 2, 2.85, 'uc', 'comp'); A('uc-wine2', 'Wine cooler 24″, two temperature zones', 'ss bk', 2, 2, 2.85, 'uc', 'wine2');
A('micro', 'Microwave over the range 30″', 'bs', 2.5, 1.3, 1.4, 'micro', '', { elev: 5 }); A('micro-built', 'Microwave built into the wall cabinets', 'ss bk', 2.5, 1.35, 1.6, 'micro', 'built', { elev: 4.5 }); A('micro-drawer', 'Microwave drawer 24″', 'ss bs', 2, 2, 2.85, 'uc', 'mdrawer'); A('micro-top', 'Microwave – on the counter', 'ss bk wh', 1.75, 1.3, 1, 'small', 'micro', { elev: 3 });
A('warm', 'Warming drawer 30″', 'ss pn', 2.5, 2, 2.85, 'uc', 'warm'); A('dw', 'Dishwasher 24″', 'bs', 2, 2, 2.85, 'dw', ''); A('dw18', 'Dishwasher 18″', 'ss wh', 1.5, 2, 2.85, 'dw', ''); A('dw2', 'Dishwasher 24″, two drawers', 'ss pn', 2, 2, 2.85, 'uc', 'dwd');
const ck = (v, n, c, w, x = {}) => O('rd-cook-' + v, 'appliance', n, c, w, 1.75, 0.1, 'cook', v.replace(/\d+$/, ''), { elev: 3, ...x });
ck('coil30', 'Cooktop 30″ – electric coil', WT, 2.5); ck('smooth30', 'Cooktop 30″ – smooth top, knobs on the side', '#16181a', 2.5); ck('smooth36', 'Cooktop 36″ – smooth top, five burners', '#16181a', 3); ck('ind36', 'Cooktop 36″ – induction, five zones', '#16181a', 3); ck('white30', 'Cooktop 30″ – smooth top, white glass', '#f0f1f1', 2.5); ck('gas30', 'Cooktop 30″ – gas, stainless', SS, 2.5); ck('gasglass36', 'Cooktop 36″ – gas on black glass', '#16181a', 3); ck('down30', 'Cooktop 30″ – smooth top with a downdraft', '#16181a', 2.5); ck('down36', 'Cooktop 36″ – gas with a downdraft', SS, 3, { v: 'gasdown' });
[[36, 3], [48, 4]].forEach(([i, w]) => O('rd-cook-pro' + i, 'appliance', `Rangetop ${i}″ – gas, pro style, knobs in front`, SS, w, 1.95, 0.12, 'cook', 'pro', { elev: 3 }));
[['chimney-bk', 'Hood 30″ – black chimney', BK, 2.5, 'chimney'], ['glass', 'Hood 36″ – curved glass and stainless', SS, 3, 'glass'], ['copper', 'Hood 36″ – copper bell with bands', '#a9643f', 3, 'bell'], ['angled', 'Hood 36″ – angled wood, cabinet color', PN, 3, 'angled']].forEach(([id, n, c, w, v]) => O('rd-hood-' + id, 'appliance', n, c, w, 1.6, 3, 'hood', v, { elev: 5.5 })); [['insert', 'Hood 36″ – insert in a paneled cover, cabinet color', PN, 3, 'box'], ['down', 'Downdraft vent 36″ – rises behind the cooktop', SS, 3, 'down']].forEach(([id, n, c, w, v]) => { if (v !== 'down') O('rd-hood-' + id, 'appliance', n, c, w, 1.6, 3, 'hood', v, { elev: 5.5 }); }); O('rd-hood-isle', 'appliance', 'Hood 36″ – over an island', SS, 3, 2.2, 3.4, 'hood', 'isle', { elev: 5.6 });
A('wash-pair', 'Washer and dryer, front load', 'wh bs', 4.6, 2.6, 3.3, 'wash', 'pair'); A('wash-stack', 'Washer and dryer, stacked', 'wh bs', 2.3, 2.6, 6.5, 'wash', 'stack'); A('wash-top', 'Washer and dryer, top load', 'wh', 4.6, 2.4, 3.6, 'wash', 'top'); A('wash-ped', 'Washer and dryer, front load on drawers', 'wh bs', 4.6, 2.6, 4.5, 'wash', 'ped');

export const ROOMCAT = out;

/* ── the Catalog: its sections, in the order the owner named them. t = is this product in it, s = smaller groups ── */
const C = c => p => p.category === c && !!p.rk, N = re => p => re.test(p.name), rk = r => p => r.test(p.rk || ''), vv = re => p => re.test(p.v || '');
const g = k => p => p.grp === k;
export const SECTIONS = [
  ['bs', 'Backsplash', p => /^tile-w-/.test(p.id), [['Subway', N(/subway/i)], ['Stacked', p => /^(stack|vstack|third)$/.test(p.lay) && /subway|finger/i.test(p.name)], ['Herringbone, chevron', p => /^(herring|chev)$/.test(p.lay)], ['Hexagon, penny', p => /^(hex|penny)$/.test(p.lay)], ['Handmade look', p => p.vary > 0 && /zellige|handmade/i.test(p.name)], ['Mosaic', N(/mosaic/i)], ['Picket, lantern, scale', p => /^(picket|arab|fish)$/.test(p.lay)], ['Brick, stone', p => /^(brick|stone)$/.test(p.rough || '')], ['Beadboard, shiplap', p => p.rough === 'bead'], ['Metal', p => !!p.metal || p.lay === 'tin'], ['Glass', N(/glass/i)], ['Slab', N(/slab/i)]]],
  ['tub', 'Tubs', rk(/^tub$/), [['By a wall', vv(/alcove|deck|corner|walkin|back/)], ['Freestanding', p => !/alcove|deck|corner|walkin|back/.test(p.v)], ['Jets', vv(/jet|corner/)]]],
  ['van', 'Vanities', rk(/^van$/), [['Sizes', p => !!p.size], ['Styles', p => !p.size]]],
  ['wc', 'Toilets', rk(/^wc$/)],
  ['cook', 'Cooktops', rk(/^cook$/), [['Electric', p => !/gas|pro/.test(p.v)], ['Gas', p => /gas|pro/.test(p.v)]]],
  ['top', 'Granite and quartz', p => p.category === 'countertop' && p.kind === 'object' && !/backsplash/i.test(p.name), [['Granite', N(/granite/i)], ['Quartz', N(/quartz –/i)], ['Marble, quartzite', N(/marble –|quartzite|travertine/i)], ['Wood, other', N(/butcher|laminate|solid|steel|concrete|soapstone/i)]]],
  ['fau', 'Faucets', rk(/^(fau|fill)$/), [['Kitchen', vv(/^(k|pot)/)], ['Bath', p => p.rk === 'fau' && /^b/.test(p.v)], ['Tub', rk(/^fill$/)]]],
  ['trim', 'Shower trim', rk(/^trim$/)],
  ['glass', 'Shower glass', rk(/^(glass|gdoor)$/), [['Glass', rk(/^glass$/)], ['Doors', rk(/^gdoor$/)]]],
  ['floor', 'Floor tile', p => p.kind === 'floor' && !!p.tw, [['Large', p => p.tw >= 12 && !/plank|herring|check|vers/.test(p.lay)], ['Mosaic', p => p.tw <= 2], ['Wood look', N(/wood/i)], ['Patterned', p => /pattern|check|star|vers|hop|basket|dots|diag/.test(p.lay)], ['Hexagon', p => p.lay === 'hex']]],
  ['tile', 'Wall tile', p => /^tile-w-/.test(p.id), [['Large', p => p.tw >= 24 && !p.rough], ['Subway', N(/subway/i)], ['Handmade look', N(/zellige|handmade/i)], ['Shapes', p => /hex|penny|picket|arab|fish|chev/.test(p.lay)], ['Stone', p => !!p.vein]]],
  ['appl', 'Appliances', C('appliance'), [['Refrigerators', p => p.rk === 'fridge' && p.v !== 'wine'], ['Ranges', rk(/^range$/)], ['Wall ovens', rk(/^oven$/)], ['Microwaves', N(/microwave/i)], ['Dishwashers', N(/dishwasher/i)], ['Wine, drinks, ice', N(/wine|beverage|ice maker|under-counter|drawers 24/i)], ['Coffee, trash', N(/coffee|compactor/i)], ['Hoods', rk(/^hood$/)], ['Laundry', rk(/^wash$/)], ['Warming drawers', N(/warming/i)]]],
  ['inside', 'Cabinets and pull-outs', p => p.rk === 'in' && p.grp !== 'wine', [['Pull-outs', g('pull')], ['Drawer trays', g('draw')], ['Doors and drawers', g('main')], ['Shelves, racks', g('store')], ['Wall', p => p.on === 'u'], ['Tall', p => p.on === 't'], ['Corner', p => /^u?c$/.test(p.on)], ['Under the sink', p => p.on === 's']]],
  ['bar', 'Wine and bar', p => (p.rk === 'in' && p.grp === 'wine') || p.rk === 'set' || (/^(dw|uc|fridge)$/.test(p.rk) && /wine|bev|ice/.test(p.v)) || (p.rk === 'sink' && p.v === 'bar'), [['Whole bars', rk(/^set$/)], ['Racks', p => p.rk === 'in'], ['Coolers and ice', rk(/^(dw|uc|fridge)$/)], ['Bar sinks', rk(/^sink$/)]]],
  ['ext', 'Finishing touches', rk(/^ext$/), [['Trim', g('Trim')], ['Lights and power', g('Lights and power')], ['Island', g('Island')]]],
  ['sink', 'Sinks', p => /^(sink|basin|ped|util)$/.test(p.rk || ''), [['Kitchen', p => p.rk === 'sink' && !/bar|round|laundry/.test(p.v)], ['Bath', rk(/^(basin|ped)$/)], ['Bar, laundry', p => p.rk === 'util' || /^(bar|round|laundry)$/.test(p.v || '')]]],
  ['door', 'Cabinet doors', p => p.category === 'cabinet' && !!p.colorName && /-base$/.test(p.id), ['Shaker', 'Slim shaker', 'Flat slab', 'Raised panel', 'Beadboard', 'Reeded'].map(s => [s, p => p.finish === s])],
  ['shower', 'Showers', rk(/^shower$/)],
  ['mir', 'Mirrors', rk(/^mir$/), [['Framed', p => !/bare|bevel|led|med/.test(p.v)], ['Lit', p => /led|lit/.test(p.v)], ['Medicine cabinet', p => /^med/.test(p.v)], ['Full height', p => /full/.test(p.v)], ['No frame', p => /bare|bevel|pebble/.test(p.v)]]],
  ['acc', 'Towel bars, drains', p => /^(acc|drain)$/.test(p.rk || ''), [['Towels', p => /^(bar|ring|heat)/.test(p.v)], ['Paper holders', p => /^tph/.test(p.v)], ['Hooks', p => p.v === 'hook'], ['Drains', rk(/^drain$/)]]],
  ['light', 'Lights', rk(/^light$/), [['Hanging', p => !/van|sconce|flush/.test(p.v)], ['On the wall', p => /van|sconce/.test(p.v)]]]
];
/* how a tile can be laid: roomparts.js has the list and which shape takes which */
export const LAYN = Object.fromEntries(LAYOUTS.filter(l => l[3] === 'lay').map(l => [l[0], l[1]]));
