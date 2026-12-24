// roomlib.js — patch ROOMDESIGN (owner 12/24: "you load the views in system right now all types and colors of cabinets floors lights bathroom
// tiles vanities toilets paint colors shingle colors"). The looks for kitchens and baths: more cabinet doors and colors, box types, tubs,
// showers, toilets, vanities, faucets and pulls, sinks, appliances, lights, mirrors, tile sizes and layouts, more paint and shingle colors.
// NO PRICE AND NO LABOR on anything here (priceNeeded / laborNeeded): prices come only from the Rate Book / Products.
// Colors are screen approximations. A maker is named only with a color that maker is known to sell; everything else is described plainly.
// rk = which piece the 3D draws (roomfix3d.js), v = which model of it. Pure data: no page, no 3D.

const slug = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out = [];
const add = (id, category, kind, name, unit, color, x = {}) => out.push({ id, category, kind, name, unit, price: 0, labor: 0, color, sku: '', vendor: '', notes: '', priceNeeded: true, laborNeeded: true, ...x });

/* metal finishes: faucets, shower trim, pulls, lights, glass hardware */
export const METALS = [['chrome', 'Polished chrome', '#eef0f2', 0.08], ['nickel', 'Brushed nickel', '#b9b5ad', 0.32], ['stainless', 'Stainless', '#c3c6c9', 0.3], ['black', 'Matte black', '#1d1d1f', 0.55], ['brass', 'Brushed brass', '#b8935a', 0.3], ['gold', 'Champagne bronze', '#c2a27a', 0.28], ['bronze', 'Oil-rubbed bronze', '#3d2f26', 0.45], ['copper', 'Copper', '#a9643f', 0.3]];
export const metal = id => METALS.find(m => m[0] === id) || METALS[0];
/* cabinet pulls */
export const PULLS = [['bar', 'Bar pull'], ['square', 'Square bar pull'], ['cup', 'Cup pull'], ['knob', 'Round knob'], ['edge', 'Edge pull'], ['none', 'No hardware']];
/* what a cabinet box is */
export const BOXES = { base: [['doors', 'Doors with a drawer'], ['drawers', 'Three drawers'], ['drawers4', 'Four drawers'], ['full', 'Full-height doors'], ['trash', 'Trash pull-out'], ['shelf', 'Open shelves'], ['wine', 'Wine rack']], up: [['doors', 'Doors'], ['glass', 'Glass doors'], ['shelf', 'Open shelves']] };
/* how tile is laid */
export const LAYS = [['brick', 'Brick (offset)'], ['stack', 'Straight stack'], ['vstack', 'Vertical stack'], ['vbrick', 'Vertical offset'], ['herring', 'Herringbone']];
export const GLASS = [['frameless', 'Clear glass, no frame'], ['framed', 'Clear glass, framed'], ['frosted', 'Frosted glass'], ['grid', 'Clear glass with a grid']];
export const DOORS = [['hinged', 'Hinged glass door'], ['slider', 'Sliding glass doors'], ['open', 'Walk-in, no door'], ['curtain', 'Curtain rod']];
export const HEADS = [['rain', 'Rain head from the ceiling'], ['wall', 'Wall head'], ['both', 'Wall head and hand shower']];

/* ── cabinets: a door style × a color (the 48 in library.js keep their ids and prices) ── */
export const DOOR_STYLES = ['Shaker', 'Slim shaker', 'Flat slab', 'Raised panel', 'Beadboard', 'Reeded'];
const CAB0 = ['White', 'Dove gray', 'Navy', 'Sage green', 'Natural oak', 'Walnut', 'Espresso', 'Black'], CAB = [['White', '#f1efe9'], ['Dove gray', '#c7c5bf'], ['Navy', '#2f3c50'], ['Sage green', '#93a08a'], ['Natural oak', '#c39a6b'], ['Walnut', '#5e4130'], ['Espresso', '#3c2c24'], ['Black', '#232323'],
  ['Bright white', '#f8f8f6'], ['Cream', '#ece4d2'], ['Mushroom', '#b9ad9d'], ['Greige', '#cfc8bb'], ['Charcoal', '#4b4d50'], ['Forest green', '#3c4a3e'], ['Dusty blue', '#8fa1ad'], ['Slate blue', '#55677a'], ['Terracotta', '#a8674b'], ['White oak', '#cfb48c'], ['Maple', '#d9b98c'], ['Cherry', '#8c4a32'], ['Rift oak', '#bf9f76'], ['Driftwood gray', '#a39a8d']];
export const WOODY = /oak|walnut|espresso|maple|cherry|driftwood/i;
DOOR_STYLES.forEach(style => CAB.forEach(([cn, color]) => {
  if (/^(Shaker|Flat slab|Raised panel)$/.test(style) && CAB0.includes(cn)) return;
  add(`cab-${slug(style)}-${slug(cn)}-base`, 'cabinet', 'object', `${style} base cabinet – ${cn} (per LF)`, 'LF', color, { colorName: cn, finish: style, w: 3, d: 2, h: 3, objType: 'base' });
  add(`cab-${slug(style)}-${slug(cn)}-wall`, 'cabinet', 'object', `${style} wall cabinet – ${cn} (per LF)`, 'LF', color, { colorName: cn, finish: style, w: 3, d: 1, h: 2.5, elev: 4.5, objType: 'upper' });
}));
add('rd-corner-base', 'cabinet', 'object', 'Corner base cabinet 36×36', 'EA', '#e9e4da', { w: 3, d: 3, h: 2.875, objType: 'base', rk: 'box' });
add('rd-corner-wall', 'cabinet', 'object', 'Corner wall cabinet 24×24', 'EA', '#e9e4da', { w: 2, d: 2, h: 3, elev: 4.5, objType: 'upper', rk: 'box' });
add('rd-pantry', 'cabinet', 'object', 'Tall pantry cabinet', 'EA', '#e9e4da', { w: 2, d: 2, h: 7.5, objType: 'base', rk: 'box' });
add('rd-oven-tower', 'cabinet', 'object', 'Oven cabinet with a double oven', 'EA', '#e9e4da', { w: 2.75, d: 2, h: 7.5, objType: 'base', rk: 'box' });
add('rd-filler', 'cabinet', 'object', 'Cabinet filler strip', 'EA', '#e9e4da', { w: 0.25, d: 2, h: 2.875, objType: 'base', rk: 'box' });
add('rd-panel', 'cabinet', 'object', 'Island back panel', 'EA', '#e9e4da', { w: 6, d: 0.06, h: 2.875, objType: 'panel', rk: 'box' });

/* ── counters: more slabs (vein = how strong the pattern is) ── */
[['Quartz – white with gold veins', '#f1eee7', 'gold'], ['Quartz – white with gray veins', '#f0f0ee', 'gray'], ['Quartz – soft gray', '#cfcdc8', 'fine'], ['Quartz – charcoal', '#4a4b4d', 'fine'], ['Quartz – warm beige', '#ddd2c0', 'fine'], ['Marble – black with white veins', '#26272a', 'white'], ['Granite – black pearl', '#2b2d2c', 'speck'], ['Granite – white ice', '#dcdad4', 'speck'], ['Quartzite – white macaubas', '#e4e3df', 'gray'], ['Soapstone – charcoal', '#3f4544', 'white'], ['Butcher block – oak', '#c39a6b', ''], ['Stainless steel', '#bfc3c6', ''], ['Laminate – white marble look', '#ecebe7', 'gray'], ['Laminate – oak look', '#c8a273', '']].forEach(([n, color, vein]) =>
  add(`ctr-${slug(n)}`, 'countertop', 'object', `Countertop – ${n}`, 'SF', color, { material: n.split(' – ')[0], w: 8, d: 2.125, h: 0.125, elev: 2.875, objType: 'box', ...(vein ? { vein } : {}) }));

/* ── tile for walls, showers and backsplashes: tw × th inches, how it is usually laid ── */
const T = (n, color, tw, th, lay, x = {}) => add(`tile-w-${slug(n)}`, 'tile', 'object', `Wall tile – ${n}`, 'SF', color, { w: 8, d: 0.04, h: 1.5, elev: 3, objType: 'panel', tw, th, lay, gloss: 1, ...x });
[['white', '#f5f5f2'], ['warm white', '#efebe1'], ['light gray', '#cfd0ce'], ['charcoal', '#4d4f52'], ['navy', '#2e3f57'], ['forest green', '#3b5546'], ['sage', '#a5b19b'], ['blush', '#dcbfb3'], ['black', '#222325']].forEach(([c, h]) => T(`Subway 3×6 – ${c}`, h, 6, 3, 'brick'));
[['white', '#f5f5f2'], ['cream', '#ece4d3'], ['sea green', '#8fb0a5'], ['slate blue', '#5f7587']].forEach(([c, h]) => T(`Long subway 3×12 – ${c}`, h, 12, 3, 'stack'));
[['white', '#f1efe8'], ['sage', '#9caa8e'], ['deep green', '#3f5e50'], ['ocean', '#5c8391'], ['clay', '#b97c5c'], ['charcoal', '#494b4c']].forEach(([c, h]) => T(`Handmade look 4×4 – ${c}`, h, 4, 4, 'stack', { vary: 1 }));
[['white marble look', '#eceae5', 'gray'], ['white with gold veins', '#f1ede5', 'gold'], ['soft gray', '#c9c7c1', ''], ['beige stone look', '#d9cdb9', 'fine'], ['charcoal stone look', '#5a5b5c', 'fine'], ['white matte', '#f0f0ed', '']].forEach(([c, h, vein]) => T(`Large 12×24 – ${c}`, h, 24, 12, 'brick', { gloss: 0, vein }));
[['white marble look', '#eeece7', 'gray'], ['warm stone look', '#d8cdbc', 'fine']].forEach(([c, h, vein]) => T(`Extra large 24×48 – ${c}`, h, 48, 24, 'stack', { gloss: 1, vein }));
[['white', '#f4f4f1'], ['black', '#232426'], ['light gray', '#c6c8c7'], ['marble look', '#e8e6e1']].forEach(([c, h]) => T(`Hexagon 2″ – ${c}`, h, 2, 2, 'hex', { gloss: 0 }));
[['white', '#f4f4f1'], ['black and white', '#f1f1ee']].forEach(([c, h]) => T(`Penny round – ${c}`, h, 1, 1, 'penny', c === 'black and white' ? { color2: '#1f2022' } : {}));
T('Picket 3×12 – white', '#f3f2ed', 12, 3, 'picket'); T('Picket 3×12 – green', '#6d8674', 12, 3, 'picket'); T('Herringbone mosaic – marble look', '#e7e5e0', 3, 1, 'herring', { gloss: 0 });
/* floor tile (a floor, by the room) */
const F = (n, color, tw, th, lay, x = {}) => add(`flr-tl-${slug(n)}`, 'flooring', 'floor', `Floor tile – ${n}`, 'SF', color, { material: 'Tile', tw, th, lay, gloss: 0, ...x });
[['white marble look', '#e9e7e2', 'gray'], ['warm stone look', '#d2c5b1', 'fine'], ['light gray', '#c4c3be', ''], ['charcoal', '#515254', 'fine'], ['concrete look', '#a9a7a2', 'fine']].forEach(([c, h, vein]) => F(`12×24 ${c}`, h, 24, 12, 'brick', { vein }));
[['white marble look', '#ebe9e4', 'gray'], ['cream', '#ded2bd', 'fine'], ['slate look', '#66696a', 'fine']].forEach(([c, h, vein]) => F(`24×24 ${c}`, h, 24, 24, 'stack', { vein }));
F('2″ hexagon white', '#f0f0ed', 2, 2, 'hex'); F('2″ hexagon black', '#28292b', 2, 2, 'hex'); F('2″ hexagon marble look', '#e5e3de', 2, 2, 'hex'); F('Penny round white', '#f0f0ed', 1, 1, 'penny');
F('Checkerboard black and white', '#f0efeb', 12, 12, 'check', { color2: '#2a2b2d' }); F('Checkerboard gray and white', '#efeeea', 12, 12, 'check', { color2: '#9fa09e' }); F('Patterned 8×8 blue and white', '#eceae4', 8, 8, 'pattern', { color2: '#5b7690' }); F('Patterned 8×8 black and white', '#efeeea', 8, 8, 'pattern', { color2: '#333436' });
F('Wood-look plank 8×48 oak', '#bb9a70', 48, 8, 'plank'); F('Wood-look plank 8×48 gray', '#a19a90', 48, 8, 'plank'); F('Terracotta 8×8', '#b06d4b', 8, 8, 'stack', { vary: 1 });
[['Light oak', '#cdb08a'], ['Honey oak', '#c0935c'], ['Chestnut', '#8a5e3f'], ['Smoky gray', '#8b857c'], ['Bleached oak', '#d8c8ae'], ['Dark walnut', '#54392a']].forEach(([c, h]) => add(`flr-lvp-${slug(c)}`, 'flooring', 'floor', `LVP plank – ${c.toLowerCase()}`, 'SF', h, { material: 'Vinyl plank' }));

/* ── bath ── */
const O = (id, cat, name, color, w, d, h, rk, v, x = {}) => add(id, cat, 'object', name, 'EA', color, { w, d, h, objType: 'box', rk, v, ...x });
const W0 = '#f8f8f6';
[['skirted', 'Toilet – one-piece, smooth sides', 1.4, 2.4, 2.4], ['tall', 'Toilet – chair height, elongated', 1.5, 2.45, 2.55], ['round', 'Toilet – round front, two-piece', 1.55, 2.2, 2.45], ['square', 'Toilet – modern square', 1.35, 2.35, 2.3], ['wall', 'Toilet – wall-hung, tank in the wall', 1.25, 1.85, 1.35], ['smart', 'Toilet – with a washing seat', 1.45, 2.4, 1.8]].forEach(([v, n, w, d, h]) => O('rd-wc-' + v, 'plumbing', n, W0, w, d, h, 'wc', v, { objType: 'toilet' }));
O('rd-bidet', 'plumbing', 'Bidet', W0, 1.2, 1.8, 1.3, 'wc', 'bidet', { objType: 'toilet' });
O('rd-shower-tile', 'plumbing', 'Tiled shower', '#f0f0ec', 4, 3, 8, 'shower', 'tile', { objType: 'shower' });
O('rd-shower-base', 'plumbing', 'Shower – white base with wall panels', '#f6f6f3', 4, 3, 7, 'shower', 'panel', { objType: 'shower' });
O('rd-tub-shower', 'plumbing', 'Tub with a shower and tiled walls', W0, 5, 2.6, 1.7, 'tub', 'alcove', { objType: 'tub' });
O('rd-tub-soak', 'plumbing', 'Freestanding tub – oval', W0, 5.5, 2.6, 1.95, 'tub', 'oval', { objType: 'tub' }); O('rd-tub-slipper', 'plumbing', 'Freestanding tub – slipper', W0, 5.5, 2.6, 2.3, 'tub', 'slipper', { objType: 'tub' });
O('rd-tub-rect', 'plumbing', 'Freestanding tub – rectangle', W0, 5.5, 2.6, 1.9, 'tub', 'rect', { objType: 'tub' }); O('rd-tub-claw', 'plumbing', 'Clawfoot tub', W0, 5.5, 2.5, 2, 'tub', 'claw', { objType: 'tub' }); O('rd-tub-deck', 'plumbing', 'Drop-in tub with a tiled deck', W0, 6, 3.5, 1.8, 'tub', 'deck', { objType: 'tub' });
/* vanities: the cabinet follows a cabinet look, the size is the item's own */
[['cab', 'Bath vanity cabinet', 3, 2.83], ['float', 'Floating vanity', 3, 1.7], ['furn', 'Vanity with legs and a shelf', 3, 2.83], ['vessel', 'Vanity with a bowl sink', 3, 2.6]].forEach(([v, n, w, h]) => O('rd-van-' + v, 'plumbing', n, '#f1efe9', w, 1.8, h, 'van', v, { objType: 'base', ...(v === 'float' ? { elev: 1.1 } : {}) }));
O('rd-ped', 'plumbing', 'Pedestal sink', W0, 2, 1.6, 2.9, 'ped', '', {});
O('rd-linen', 'cabinet', 'Tall linen cabinet', '#e9e4da', 1.5, 1.8, 7, 'box', 'pantry', { objType: 'base' });
[['rect', 'Mirror – rectangle, thin frame', 2.5, 3], ['bare', 'Mirror – flat glass, no frame', 3, 3], ['round', 'Mirror – round', 2.5, 2.5], ['arch', 'Mirror – arched', 2, 3.2], ['pill', 'Mirror – oval', 1.8, 3], ['led', 'Mirror – lit edge', 2.5, 3], ['med', 'Medicine cabinet', 1.7, 2.5]].forEach(([v, n, w, h]) => O('rd-mir-' + v, 'other', n, '#cfdbe2', w, v === 'med' ? 0.4 : 0.1, h, 'mir', v, { elev: 3.5 }));

/* ── kitchen ── */
[['under', 'Kitchen sink – undermount stainless', '#c3c6c9', 2.6], ['double', 'Kitchen sink – double bowl stainless', '#c3c6c9', 2.75], ['farm', 'Kitchen sink – white farmhouse', '#f8f8f6', 2.75], ['farmss', 'Kitchen sink – stainless farmhouse', '#c3c6c9', 2.75], ['dark', 'Kitchen sink – black composite', '#2a2b2d', 2.6], ['bar', 'Bar / prep sink', '#c3c6c9', 1.4]].forEach(([v, n, c, w]) => O('rd-sink-' + v, 'plumbing', n, c, w, 1.6, 0.8, 'sink', v, { elev: 2.2 }));
const SS = '#c7cbcf', BS = '#3a3c3f', WT = '#f3f4f4', AP = [['ss', 'stainless', SS], ['bk', 'black', BS], ['wh', 'white', WT]];
AP.forEach(([k, n, c]) => { O('rd-range-30-' + k, 'appliance', `Range 30″ slide-in, electric – ${n}`, c, 2.5, 2.2, 3, 'range', 'elec'); O('rd-range-g30-' + k, 'appliance', `Range 30″ slide-in, gas – ${n}`, c, 2.5, 2.2, 3, 'range', 'gas'); O('rd-dw-' + k, 'appliance', `Dishwasher 24″ – ${n}`, c, 2, 2, 2.85, 'dw', ''); O('rd-fr-french-' + k, 'appliance', `Refrigerator 36″ French door – ${n}`, c, 3, 2.4, 5.85, 'fridge', 'french'); O('rd-fr-side-' + k, 'appliance', `Refrigerator 36″ side by side – ${n}`, c, 3, 2.4, 5.85, 'fridge', 'side'); O('rd-fr-top-' + k, 'appliance', `Refrigerator 30″ top freezer – ${n}`, c, 2.5, 2.4, 5.5, 'fridge', 'top'); O('rd-micro-' + k, 'appliance', `Microwave over the range 30″ – ${n}`, c, 2.5, 1.3, 1.4, 'micro', '', { elev: 5 }); });
O('rd-range-36-ss', 'appliance', 'Range 36″ gas, pro style – stainless', SS, 3, 2.3, 3, 'range', 'pro'); O('rd-range-48-ss', 'appliance', 'Range 48″ gas, pro style – stainless', SS, 4, 2.3, 3, 'range', 'pro'); O('rd-range-36-bk', 'appliance', 'Range 36″ gas, pro style – black', BS, 3, 2.3, 3, 'range', 'pro');
O('rd-fr-builtin', 'appliance', 'Refrigerator 42″ built-in – cabinet fronts', '#e9e4da', 3.5, 2.05, 7, 'fridge', 'panel'); O('rd-fr-built-ss', 'appliance', 'Refrigerator 48″ built-in – stainless', SS, 4, 2.1, 7, 'fridge', 'side'); O('rd-dw-panel', 'appliance', 'Dishwasher 24″ – cabinet front', '#e9e4da', 2, 2, 2.85, 'dw', 'panel');
O('rd-cook-ind', 'appliance', 'Cooktop 30″ – induction, black glass', '#16181a', 2.5, 1.75, 0.08, 'cook', 'glass', { elev: 3 }); O('rd-cook-gas', 'appliance', 'Cooktop 36″ – gas, stainless', SS, 3, 1.75, 0.12, 'cook', 'gas', { elev: 3 });
O('rd-wine', 'appliance', 'Wine cooler 24″', '#2b2d30', 2, 2, 2.85, 'dw', 'wine'); O('rd-oven-wall', 'appliance', 'Wall oven 30″ – stainless', SS, 2.5, 2, 2.4, 'oven', 'one', { elev: 2.5 });
[['chimney', 'Hood 30″ – stainless chimney', SS, 2.5], ['box', 'Hood 36″ – wood box, cabinet color', '#e9e4da', 3], ['curve', 'Hood 36″ – plaster curve', '#f1eee6', 3], ['taper', 'Hood 36″ – tapered with a metal band', '#e9e4da', 3], ['under', 'Hood 30″ – slim, under a cabinet', SS, 2.5], ['pro', 'Hood 48″ – pro style stainless', SS, 4]].forEach(([v, n, c, w]) => O('rd-hood-' + v, 'appliance', n, c, w, 1.6, 3, 'hood', v, { elev: 5.5 }));

/* ── lights ── */
[['globe', 'Pendant – glass globe', 0.9, 0.9], ['cone', 'Pendant – metal cone', 1.1, 0.9], ['dome', 'Pendant – large dome', 1.5, 0.9], ['drum', 'Pendant – linen drum', 1.4, 0.8], ['lantern', 'Pendant – lantern', 1, 1.4], ['cylinder', 'Pendant – slim cylinder', 0.4, 1.1]].forEach(([v, n, w, h]) => O('rd-pend-' + v, 'electrical', n, '#1d1d1f', w, w, h, 'light', v, { elev: 5.8 }));
O('rd-lin', 'electrical', 'Linear light over an island', '#1d1d1f', 4, 0.3, 0.3, 'light', 'linear', { elev: 6 }); O('rd-chand', 'electrical', 'Chandelier – six lights', '#b8935a', 2.4, 2.4, 1.6, 'light', 'chand', { elev: 6 });
[['van3', 'Vanity light – three glass shades', 2, 0.7], ['vanbar', 'Vanity light – lit bar', 2.5, 0.35], ['van2', 'Vanity light – two shades', 1.3, 0.7]].forEach(([v, n, w, h]) => O('rd-' + v, 'electrical', n, '#b9b5ad', w, 0.5, h, 'light', v, { elev: 6.7 }));
O('rd-sconce', 'electrical', 'Wall light – glass and metal', '#b8935a', 0.45, 0.5, 1.1, 'light', 'sconce', { elev: 5.2 }); O('rd-flush', 'electrical', 'Ceiling light – flush drum', '#f2efe8', 1.3, 1.3, 0.45, 'light', 'flush', { elev: 8.5 });

/* ── paint ── */
[['Sherwin-Williams', [['Snowbound SW 7004', '#edeae5'], ['Eider White SW 7014', '#e2ded8'], ['Dorian Gray SW 7017', '#aca79e'], ['Urbane Bronze SW 7048', '#54504a'], ['Iron Ore SW 7069', '#434341'], ['Greek Villa SW 7551', '#f0ece2'], ['Rainwashed SW 6211', '#c2cdc5'], ['Comfort Gray SW 6205', '#bec3bb'], ['Pewter Green SW 6208', '#5e6259'], ['Shoji White SW 7042', '#e6dfd3'], ['Peppercorn SW 7674', '#585858'], ['Balanced Beige SW 7037', '#c0b2a2'], ['Rosemary SW 6187', '#64695c'], ['Ripe Olive SW 6209', '#44483d']]],
 ['Benjamin Moore', [['Gray Owl OC-52', '#d3d4cc'], ['Classic Gray OC-23', '#e3dfd6'], ['Swiss Coffee OC-45', '#edeae0'], ['Palladian Blue HC-144', '#c2d0c7'], ['Stonington Gray HC-170', '#cbcbc7'], ['Boothbay Gray HC-165', '#a9b1b0'], ['Newburyport Blue HC-155', '#465d73'], ['Wrought Iron 2124-10', '#4c4d50'], ['Manchester Tan HC-81', '#dcd2bc'], ['Hunter Green 2041-10', '#2f4d41'], ['Cloud White OC-130', '#f1efe4'], ['Coventry Gray HC-169', '#b5b7b3']]]].forEach(([brand, L]) => L.forEach(([n, color]) => add(`pnt-${slug(brand)}-${slug(n)}`, 'paint', 'wall', `${brand} ${n} – interior, 2 coats`, 'SF', color, { brand, colorName: n, finish: 'Eggshell' })));
[['soft clay', '#c9a28d'], ['dusty rose', '#cfaea6'], ['warm sand', '#d8c8ad'], ['deep teal', '#2f5357'], ['pale blue', '#cbd8dd'], ['butter', '#efe2b8'], ['plum', '#5b4150'], ['olive', '#7b7a58'], ['light green', '#ced7c3'], ['ink', '#2a3037']].forEach(([n, c]) => add(`pnt-plain-${slug(n)}`, 'paint', 'wall', `Interior paint – 2 coats, ${n}`, 'SF', c, { finish: 'Eggshell' }));

/* ── shingles: more colors by the maker's own names, and plain ones ── */
[['GAF', 'Timberline HDZ', 'gaf-hdz', [['Oyster Gray', '#8b8a86'], ['Fox Hollow Gray', '#6d6a66'], ['Birchwood', '#9a8d7a'], ['Copper Canyon', '#7f5139']]], ['Owens Corning', 'Duration', 'oc-duration', [['Colonial Slate', '#5f6467'], ['Harbor Blue', '#4f6070'], ['Chateau Green', '#4a5a4b'], ['Terra Cotta', '#8b5238']]], ['CertainTeed', 'Landmark', 'ct-landmark', [['Pewter', '#77797a'], ['Driftwood', '#7a6c5b'], ['Resawn Shake', '#80634a'], ['Cobblestone Gray', '#8f8f8b'], ['Hunter Green', '#3e4c40']]]].forEach(([brand, line, k, L]) => L.forEach(([cn, c]) => add(`rf-${k}-${slug(cn)}`, 'roofing', 'roof', `${brand} ${line} – ${cn}`, 'SQ', c, { brand, colorName: cn, material: 'Architectural shingle' })));
[['light gray', '#a5a6a4'], ['blue gray', '#5c6873'], ['dark brown', '#46362c'], ['tan', '#a69377'], ['black', '#29292a'], ['red brown', '#6d4237']].forEach(([n, c]) => add(`rf-arch-plain-${slug(n)}`, 'roofing', 'roof', `Architectural shingle – ${n}`, 'SQ', c, { material: 'Architectural shingle' }));

export const ROOMLIB = out;
