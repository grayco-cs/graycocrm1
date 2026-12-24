/* The product list: finishes (materials), pieces and their options, and the eight styles.
   Plain descriptions only: no makers, no prices. */
const FIN = {};
function F(id, n, d, spec) { FIN[id] = Object.assign({ id, n, d }, spec); }
// wall paints
[['p_white', 'Soft White', '#f1eee6'], ['p_linen', 'Warm Linen', '#e8dfd0'], ['p_oat', 'Oat', '#d9ccb6'], ['p_greige', 'Greige', '#c9c2b4'], ['p_mushroom', 'Mushroom', '#b3a596'],
 ['p_sage', 'Pale Sage', '#c3cbb6'], ['p_olive', 'Olive', '#7d8262'], ['p_forest', 'Deep Forest', '#2f4034'], ['p_mist', 'Mist Blue', '#c5d2d6'], ['p_denim', 'Denim Blue', '#5d7689'],
 ['p_ink', 'Ink Blue', '#27324a'], ['p_blush', 'Clay Blush', '#d8b9a6'], ['p_terra', 'Terracotta', '#b56a4a'], ['p_storm', 'Storm Gray', '#8a8d8f'], ['p_char', 'Charcoal', '#3d3e40'], ['p_black', 'Soft Black', '#1f1f20']
].forEach((a) => F(a[0], a[1], 'Wall paint, washable eggshell', { t: 'paint', c: a[2] }));
// cabinet / door paints (satin)
[['c_white', 'Bright White', '#f4f2ed'], ['c_cream', 'Cream', '#ebe3d2'], ['c_greige', 'Greige', '#bfb8aa'], ['c_mushroom', 'Mushroom', '#9f9283'], ['c_sage', 'Sage Green', '#8f9c84'],
 ['c_forest', 'Forest Green', '#2c4234'], ['c_dusty', 'Dusty Blue', '#8fa3b1'], ['c_midnight', 'Midnight Blue', '#232d45'], ['c_clay', 'Clay', '#a9674c'], ['c_char', 'Charcoal', '#3a3b3d'], ['c_black', 'Matte Black', '#19191a']
].forEach((a) => F(a[0], a[1], 'Painted finish, satin', { t: 'lacq', c: a[2] }));
[['w_whiteoak', 'White Oak', 'whiteoak'], ['w_oak', 'Natural Oak', 'oak'], ['w_walnut', 'Walnut', 'walnut'], ['w_hickory', 'Rustic Hickory', 'hickory'], ['w_espresso', 'Espresso Stain', 'espresso'], ['w_gray', 'Driftwood Gray', 'graywash'], ['w_maple', 'Maple', 'maple'],
 ['w_cedar', 'Clear Cedar', 'cedar'], ['w_fir', 'Douglas Fir', 'fir'], ['w_dark', 'Dark Walnut Stain', 'darkstain'], ['w_teak', 'Teak', 'teak'], ['w_whitewash', 'White Wash', 'whitewash']
].forEach((a) => F(a[0], a[1], 'Real wood grain, clear coat', { t: 'veneer', w: a[2] }));
// slabs
const MB = (base, vein, o) => Object.assign({ base: hex(base), vein: hex(vein), seed: 3, warp: 1.1, w1: 0.035, w2: 0.03, a: 0.8, b: 0.4, c: 0.25, rough: 0.16 }, o);
const SP = (o) => Object.assign({ sc: [26, 60, 130], al: [0.85, 0.8, 0.6], pd: 0.25, pl: 0.25, pm: 0.15, cloud: 1, rough: 0.2 }, o);
F('s_carrara', 'Carrara Marble', 'Soft gray veining on white, polished', { t: 'marble', p: MB('#efeeeb', '#8b9096', { seed: 3, w1: 0.09, w2: 0.06, a: 0.42, b: 0.3, c: 0.9, tone: 0.07, per: 3 }) });
F('s_calacatta', 'Calacatta Gold', 'Bold gray and gold veins, polished', { t: 'marble', p: MB('#f4f2ed', '#5f646a', { seed: 11, vein2: hex('#b28a4c'), w1: 0.03, w2: 0.02, a: 0.95, b: 0.55, c: 0.04, warp: 1.5 }) });
F('s_quartz', 'White Quartz', 'Clean white with a fine fleck', { t: 'speckle', p: SP({ seed: 2, base: hex('#f0efeb'), c1: hex('#dcdad3'), c2: hex('#faf9f6'), c3: hex('#e9e7e1'), sc: [150, 260, 420], al: [0.5, 0.5, 0.4], cloud: 0.5 }), S: 0.8 });
F('s_veined', 'Veined Quartz', 'White with soft warm veins', { t: 'marble', p: MB('#f2f0eb', '#a99c86', { seed: 23, w1: 0.02, w2: 0.016, a: 0.6, b: 0.3, c: 0.03, warp: 0.9, rough: 0.2 }) });
F('s_concrete', 'Concrete Gray', 'Honed, matte gray', { t: 'concrete', p: { seed: 4, base: hex('#a5a39d'), c2: hex('#8b8984'), c3: hex('#b5b3ad'), rough: 0.5 }, S: 1.8, bump: 0.12 });
F('s_granite', 'Salt & Pepper Granite', 'Speckled gray granite, polished', { t: 'speckle', p: SP({ seed: 6, base: hex('#aaa7a1'), c1: hex('#242424'), c2: hex('#e8e5dd'), c3: hex('#8a867f'), pd: 0.3, pl: 0.3 }), S: 0.8 });
F('s_brown', 'Brown Granite', 'Warm brown and gold granite', { t: 'speckle', p: SP({ seed: 8, base: hex('#8a694a'), c1: hex('#2b1f17'), c2: hex('#d4b383'), c3: hex('#6a4d36'), sc: [18, 44, 110], pd: 0.3, pl: 0.22, pm: 0.2, cloud: 1.6 }), S: 0.9 });
F('s_black', 'Black Granite', 'Deep black with a fine sparkle', { t: 'speckle', p: SP({ seed: 9, base: hex('#1b1b1c'), c1: hex('#060606'), c2: hex('#6a6c70'), c3: hex('#28282a'), sc: [60, 140, 300], al: [0.6, 0.5, 0.7], pd: 0.3, pl: 0.1, rough: 0.14 }), S: 0.8 });
F('s_soap', 'Soapstone', 'Charcoal with soft white veins, honed', { t: 'marble', p: MB('#3a3d3e', '#b4b9b7', { seed: 31, w1: 0.02, w2: 0.02, a: 0.55, b: 0.3, c: 0.3, tone: 0.1, rough: 0.42 }) });
F('s_nero', 'Black Marble', 'Black with white veins, polished', { t: 'marble', p: MB('#1a1a1c', '#e2dfd8', { seed: 17, w1: 0.03, w2: 0.02, a: 0.9, b: 0.5, c: 0.1, warp: 1.6, rough: 0.12 }) });
F('s_lime', 'Vein-cut Travertine', 'Honed cream stone with soft bands', { t: 'concrete', p: { seed: 14, base: hex('#d9cdb6'), c2: hex('#cfc2a9'), c3: hex('#e2d8c4'), rough: 0.5 }, S: 1.6, bump: 0.1 });
F('s_terrazzo', 'Terrazzo', 'Cream with stone chips', { t: 'speckle', p: SP({ seed: 19, base: hex('#e7e0d3'), c1: hex('#9a6f5a'), c2: hex('#6f7f7a'), c3: hex('#3f3d3a'), sc: [14, 30, 70], al: [0.95, 0.95, 0.9], pd: 0.16, pl: 0.14, pm: 0.06, cloud: 0.3, rough: 0.28 }), S: 0.7 });
F('s_butcher', 'Butcher Block', 'Oiled hardwood strips', { t: 'butcher', w: 'maple' });
F('s_walnutblock', 'Walnut Block', 'Oiled walnut strips', { t: 'butcher', w: 'walnut' });
// tile bodies
const TB = (id, n, d, o) => F(id, n, d, Object.assign({ t: 'tile' }, o));
TB('t_white', 'White Gloss', 'Glazed ceramic', { base: hex('#f2f1ec'), kind: 'gloss' });
TB('t_cream', 'Cream Handmade', 'Handmade look, wavy glaze', { base: hex('#ebe3d0'), base2: hex('#ddd2ba'), kind: 'zellige' });
TB('t_pearl', 'Pearl Handmade', 'Handmade look, soft white', { base: hex('#f0ede6'), base2: hex('#dedad0'), kind: 'zellige' });
TB('t_sage', 'Sage Handmade', 'Handmade look, green glaze', { base: hex('#9aa98b'), base2: hex('#74866a'), kind: 'zellige' });
TB('t_seaglass', 'Sea Glass', 'Pale blue-green glaze', { base: hex('#b8d1cd'), base2: hex('#9dbdb9'), kind: 'zellige', k: { var: 0.08, cloud: 0.1 } });
TB('t_forest', 'Deep Green', 'Rich green glaze', { base: hex('#2f4a3b'), base2: hex('#203529'), kind: 'zellige' });
TB('t_ink', 'Ink Blue', 'Deep blue glaze', { base: hex('#26395a'), base2: hex('#182640'), kind: 'zellige' });
TB('t_char', 'Charcoal Matte', 'Matte porcelain', { base: hex('#444547'), kind: 'matte' });
TB('t_blackg', 'Black Gloss', 'Glazed ceramic', { base: hex('#1d1d1f'), kind: 'gloss' });
TB('t_marble', 'Carrara Tile', 'Marble tile, honed', { kind: 'stone', marble: MB('#efeeeb', '#8b9096', { seed: 3, w1: 0.09, w2: 0.06, a: 0.42, b: 0.3, c: 0.9, tone: 0.07, per: 3, rough: 0.3 }), k: { wav: 0.03, chip: 0 } });
TB('t_terra', 'Terracotta', 'Fired clay, matte', { base: hex('#b9714b'), base2: hex('#a25c3c'), kind: 'terra' });
TB('t_slate', 'Slate', 'Natural cleft, dark gray', { base: hex('#4b4f52'), base2: hex('#3a3d40'), kind: 'stone' });
TB('t_sand', 'Sand Porcelain', 'Warm beige, matte', { base: hex('#d5c8b2'), base2: hex('#c8b99f'), kind: 'matte' });
TB('t_concrete', 'Concrete Look', 'Gray porcelain, matte', { base: hex('#a3a19b'), base2: hex('#8f8d88'), kind: 'matte', k: { cloud: 0.2 } });
TB('t_travertine', 'Travertine', 'Honed ivory stone', { base: hex('#e0d3bb'), base2: hex('#cfbf9f'), kind: 'stone' });
TB('t_brickpav', 'Clay Paver', 'Red-brown brick paver', { base: hex('#9c5a40'), base2: hex('#7f4631'), kind: 'terra' });
TB('t_graypav', 'Gray Paver', 'Concrete paver', { base: hex('#9b9a95'), base2: hex('#7f7e7a'), kind: 'terra' });
F('slab', 'Match the countertop', 'One slab running up the wall, no grout lines', { t: 'ref' });
const SHAPES = { subway: { n: 'Subway 3 × 6', w: 0.15, h: 0.075 }, long: { n: 'Long 2 × 8', w: 0.2, h: 0.05 }, square: { n: 'Square 4 × 4', w: 0.1, h: 0.1 }, finger: { n: 'Finger mosaic', w: 0.15, h: 0.025 }, hex: { n: 'Hexagon', w: 0.06, h: 0.06, hex: 1 }, large: { n: 'Large 12 × 24', w: 0.6, h: 0.3 }, big: { n: 'Square 24 × 24', w: 0.6, h: 0.6 }, paver: { n: 'Paver 4 × 8', w: 0.2, h: 0.1 }, check: { n: 'Square 12 × 12', w: 0.3, h: 0.3 } };
const LAYOUTS = { brick: 'Offset', stack: 'Stacked', vbrick: 'Vertical offset', vstack: 'Vertical stacked', herring: 'Herringbone' };
const GROUTS = { white: ['White', '#efeee9'], gray: ['Warm gray', '#a9a59c'], sand: ['Sand', '#cdbfa6'], charcoal: ['Charcoal', '#3b3a38'] };
// wood floors
[['f_oak', 'Natural Oak', 'oak'], ['f_whiteoak', 'White Oak', 'whiteoak'], ['f_bleached', 'Bleached Oak', 'bleached'], ['f_walnut', 'Walnut', 'walnut'], ['f_hickory', 'Hand-scraped Hickory', 'hickory'], ['f_gray', 'Driftwood Gray', 'graywash'], ['f_espresso', 'Espresso', 'espresso']
].forEach((a) => F(a[0], a[1], 'Wide-plank wood floor', { t: 'planks', w: a[2] }));
// metals
[['m_chrome', 'Polished Chrome', '#e6e8ea', 0.07], ['m_nickel', 'Brushed Nickel', '#c9c6bf', 0.3], ['m_black', 'Matte Black', '#1c1c1d', 0.5], ['m_brass', 'Brushed Brass', '#c8a15a', 0.27], ['m_bronze', 'Aged Bronze', '#4c3b2c', 0.4], ['m_copper', 'Copper', '#b87349', 0.25], ['m_steel', 'Stainless Steel', '#c4c6c8', 0.3]
].forEach((a) => F(a[0], a[1], 'Metal finish', { t: 'metal', c: a[2], r: a[3] }));
F('a_steel', 'Stainless Steel', 'Brushed stainless', { t: 'metal', c: '#a4a6a8', r: 0.36, brushed: 1 });
F('a_blacksteel', 'Black Stainless', 'Dark brushed steel', { t: 'metal', c: '#3a3b3e', r: 0.32, brushed: 1 });
F('a_white', 'Gloss White', 'White enamel', { t: 'lacq', c: '#f3f3f1', r: 0.2 });
F('a_black', 'Matte Black', 'Black enamel', { t: 'lacq', c: '#1a1a1b', r: 0.45 });
// tubs / porcelain
F('tb_white', 'Gloss White', 'White acrylic or enamel', { t: 'lacq', c: '#f6f5f2', r: 0.12 });
F('tb_black', 'Black Outside', 'Matte black shell, white inside', { t: 'lacq', c: '#1b1b1c', r: 0.4 });
F('tb_stone', 'Stone Gray', 'Matte stone resin', { t: 'lacq', c: '#9d9a93', r: 0.6 });
F('tb_copper', 'Hammered Copper', 'Warm copper shell', { t: 'metal', c: '#b87349', r: 0.32 });
// outdoor
F('o_stamp_gray', 'Stamped Concrete, Gray', 'Ashlar slate pattern with dark release', { t: 'stamped', p: { seed: 3, base: hex('#9c9a94'), c2: hex('#85837d'), c3: hex('#aeaca6'), rough: 0.6, release: hex('#55534f') } });
F('o_stamp_tan', 'Stamped Concrete, Sandstone', 'Ashlar slate pattern, warm tan', { t: 'stamped', p: { seed: 5, base: hex('#c2a885'), c2: hex('#a98e6b'), c3: hex('#d2bb9b'), rough: 0.6, release: hex('#6f5a42') } });
F('o_stamp_terra', 'Stamped Concrete, Clay', 'Ashlar slate pattern, clay red', { t: 'stamped', p: { seed: 7, base: hex('#a8745a'), c2: hex('#8f5f47'), c3: hex('#b98a70'), rough: 0.6, release: hex('#4f372c') } });
F('o_flag_blue', 'Bluestone Flagstone', 'Irregular natural stone', { t: 'flag', p: { seed: 2, c1: hex('#6f7a82'), c2: hex('#8a9196'), c3: hex('#5d666e'), grout: hex('#4a4a48') } });
F('o_flag_buff', 'Fieldstone Flagstone', 'Irregular buff and brown stone', { t: 'flag', p: { seed: 6, c1: hex('#b39a78'), c2: hex('#8f7658'), c3: hex('#c9b595'), grout: hex('#6a6052') } });
F('o_concrete', 'Broom-finish Concrete', 'Plain gray concrete', { t: 'concrete', p: { seed: 12, base: hex('#b3b1ab'), c2: hex('#9f9d97'), c3: hex('#c1bfb9'), rough: 0.85 }, S: 2.4, bump: 1.5 });
F('o_deck_cedar', 'Cedar Decking', 'Cedar deck boards', { t: 'deck', w: 'cedar' });
F('o_deck_gray', 'Gray Composite Decking', 'Low-care deck boards', { t: 'deck', w: 'graywash' });
F('st_ledge_gray', 'Stacked Ledgestone, Gray', 'Dry-stacked gray stone', { t: 'ledger', p: { seed: 3, c1: hex('#6d6a66'), c2: hex('#8f8b85'), c3: hex('#b0aba2') } });
F('st_ledge_buff', 'Stacked Ledgestone, Buff', 'Dry-stacked tan and cream stone', { t: 'ledger', p: { seed: 8, c1: hex('#8a7254'), c2: hex('#b39c7a'), c3: hex('#d3c3a5') } });
F('st_field', 'Tennessee Fieldstone', 'Chunky brown and gray stone, mortared', { t: 'ledger', p: { seed: 13, rows: 7, c1: hex('#6f5d4c'), c2: hex('#948471'), c3: hex('#b3a895'), mortar: hex('#a39c8f'), gap: 0.014, bump: 6 } });
F('st_brick', 'Red Brick', 'Classic red brick', { t: 'brick', p: { seed: 2, c1: hex('#8f4a36'), c2: hex('#a9614a'), mortar: hex('#b9b2a6') } });
F('st_whitebrick', 'Painted White Brick', 'Brick painted soft white', { t: 'brick', p: { seed: 4, c1: hex('#e6e2d9'), c2: hex('#f0ede6'), mortar: hex('#dedad0') } });
F('st_lime', 'Limestone Block', 'Smooth cut cream stone', { t: 'tilefix', base: hex('#d9cfbb'), base2: hex('#cbbfa7'), kind: 'stone', w: 0.6, h: 0.3, grout: '#b5ab97', gw: 0.006 });
F('st_stucco', 'Smooth Stucco, White', 'Troweled white stucco', { t: 'concrete', p: { seed: 21, base: hex('#ebe7de'), c2: hex('#e0dbd0'), c3: hex('#f2efe8'), rough: 0.9 }, S: 1.5, bump: 1.2 });
F('st_stucco_char', 'Smooth Stucco, Charcoal', 'Troweled dark stucco', { t: 'concrete', p: { seed: 22, base: hex('#4a4a4b'), c2: hex('#3d3d3e'), c3: hex('#565657'), rough: 0.9 }, S: 1.5, bump: 1.2 });
[['tg_cedar', 'Cedar Tongue & Groove', 'cedar'], ['tg_fir', 'Fir Tongue & Groove', 'fir'], ['tg_white', 'White Tongue & Groove', 'whitewash'], ['tg_dark', 'Dark Stained Tongue & Groove', 'darkstain'], ['tg_whiteoak', 'Oak Tongue & Groove', 'whiteoak']
].forEach((a) => F(a[0], a[1], 'V-groove boards', { t: 'tg', w: a[2] }));
F('tm_white', 'Painted White', 'Smooth painted timber', { t: 'lacq', c: '#f0eee8', r: 0.6 });
F('tm_black', 'Painted Black', 'Smooth painted timber', { t: 'lacq', c: '#1d1d1e', r: 0.6 });
[['pl_blue', 'Classic Blue', '#2f93c4', '#7fd3ee'], ['pl_teal', 'Tropical Teal', '#1fa3a0', '#84e0d2'], ['pl_lagoon', 'Deep Lagoon', '#14506a', '#3c8fa8'], ['pl_sand', 'Pebble Sand', '#63b7b8', '#c8ead9']
].forEach((a) => F(a[0], a[1], 'Pool interior finish', { t: 'water', c: a[2], c2: a[3] }));
[['fb_linen', 'Linen', '#e3dccd'], ['fb_gray', 'Pebble Gray', '#9d9c98'], ['fb_char', 'Charcoal', '#3f4043'], ['fb_blue', 'Harbor Blue', '#496781'], ['fb_sage', 'Sage', '#8b9a80'], ['fb_terra', 'Terracotta', '#b0664a']
].forEach((a) => F(a[0], a[1], 'Outdoor fabric', { t: 'fabric', c: a[2] }));
[['sd_white', 'White', '#eeebe4'], ['sd_cream', 'Cream', '#e0d6c2'], ['sd_gray', 'Dove Gray', '#a9aaa8'], ['sd_blue', 'Slate Blue', '#5f7385'], ['sd_green', 'Moss Green', '#5c6a55'], ['sd_char', 'Iron Gray', '#434548'], ['sd_tan', 'Sandstone', '#bfa988']
].forEach((a) => F(a[0], a[1], 'Siding colour', { t: 'siding', c: a[2] }));
// fixed helpers (never offered as a choice)
F('x_white', '', '', { t: 'paint', c: '#f3f1ec', r: 0.8, flat: 1 }); F('x_ceil', '', '', { t: 'paint', c: '#f5f3ee', r: 0.95 });
F('x_porcelain', '', '', { t: 'lacq', c: '#f6f5f2', r: 0.1 }); F('x_dark', '', '', { t: 'lacq', c: '#131314', r: 0.6 }); F('x_blackglass', '', '', { t: 'lacq', c: '#050506', r: 0.16, env: 0.35 }); F('x_gap', '', '', { t: 'lacq', c: '#0b0a09', r: 0.9, env: 0 }); F('x_shade', '', '', { t: 'lacq', c: '#e9e2d3', r: 0.85, side: 2 });
F('x_rubber', '', '', { t: 'lacq', c: '#222224', r: 0.85 }); F('x_cream', '', '', { t: 'lacq', c: '#e9e2d3', r: 0.7 }); F('x_terracotta', '', '', { t: 'lacq', c: '#b06b4b', r: 0.8 });
F('x_leaf', '', '', { t: 'lacq', c: '#4d7044', r: 0.55 }); F('x_leaf2', '', '', { t: 'lacq', c: '#7a9a5a', r: 0.6 }); F('x_lemon', '', '', { t: 'lacq', c: '#e7c545', r: 0.45 }); F('x_red', '', '', { t: 'lacq', c: '#9b2f26', r: 0.4 });
F('x_towel', '', '', { t: 'fabric', c: '#f1eee8' }); F('x_towel2', '', '', { t: 'fabric', c: '#b9a58b' }); F('x_book1', '', '', { t: 'lacq', c: '#7b8a8f', r: 0.8 }); F('x_book2', '', '', { t: 'lacq', c: '#c9b79b', r: 0.8 });
F('x_ceramic', '', '', { t: 'lacq', c: '#e9e5dc', r: 0.25 }); F('x_stonedark', '', '', { t: 'lacq', c: '#3b3b3c', r: 0.5 }); F('x_felt', '', '', { t: 'fabric', c: '#1f6a4a' }); F('x_log', '', '', { t: 'lacq', c: '#3d2a1e', r: 0.9 });
F('x_ash', '', '', { t: 'lacq', c: '#0c0b0a', r: 1 }); F('x_soil', '', '', { t: 'lacq', c: '#2a211a', r: 1 }); F('x_grass', '', '', { t: 'grass' }); F('x_shingle', '', '', { t: 'shingle' }); F('x_fence', '', '', { t: 'deckfix', w: 'cedar' });
F('x_rug', '', '', { t: 'rug', p: { c1: hex('#d9d0bf'), c2: hex('#c5b9a3'), c3: hex('#8b7d68'), pat: 1 } }); F('x_rug2', '', '', { t: 'rug', p: { c1: hex('#8f9aa0'), c2: hex('#727d84'), c3: hex('#e6e1d6'), pat: 1 } }); F('x_mat', '', '', { t: 'rug', p: { c1: hex('#efece5'), c2: hex('#e3dfd5'), c3: hex('#fff') } });
F('x_screen', '', '', { t: 'screen' }); F('x_wicker', '', '', { t: 'lacq', c: '#4a3b30', r: 0.7 }); F('x_candle', '', '', { t: 'lacq', c: '#f3ead8', r: 0.5 }); F('x_wax', '', '', { t: 'lacq', c: '#f5f1e6', r: 0.4 });
F('x_chrome', '', '', { t: 'metal', c: '#e6e8ea', r: 0.07 }); F('x_iron', '', '', { t: 'metal', c: '#2a2a2c', r: 0.55 }); F('x_steel', '', '', { t: 'metal', c: '#a4a6a8', r: 0.36, brushed: 1 });

// scanned (CC0) material bodies: [texture, real size in metres, tint, options]
F('w_cherry', 'Cherry', 'Real wood grain, clear coat', { t: 'veneer', w: 'walnut' });
F('s_crema', 'Crema Marble', 'Warm cream marble, polished', { t: 'marble', p: MB('#e9dfcc', '#b59a74', {}) });
F('s_gold', 'Gold Granite', 'Bold gold and brown granite', { t: 'speckle', p: SP({ seed: 5, base: hex('#b59a62'), c1: hex('#3a2c1c'), c2: hex('#e2cf9a'), c3: hex('#8a6f42') }), S: 0.9 });
F('s_blue', 'Blue-black Marble', 'Deep blue-gray with white veins', { t: 'marble', p: MB('#2a3038', '#c9d0d6', {}) });
F('o_pav_herring', 'Herringbone Pavers', 'Clay pavers in a herringbone', { t: 'concrete', p: { seed: 1, base: hex('#7a6a5c'), c2: hex('#6a5a4c'), c3: hex('#8a7a6c'), rough: 0.9 }, S: 2 });
F('o_pav_stone', 'Stone Pavers', 'Large cut stone pavers', { t: 'concrete', p: { seed: 1, base: hex('#6e675d'), c2: hex('#5e574d'), c3: hex('#7e776d'), rough: 0.9 }, S: 2 });
const SCAN = {
  w_whiteoak: ['whiteoak_light', 0.9], w_oak: ['oak_light', 1.05], w_walnut: ['walnut_veneer', 0.9, '#c4a48c'], w_espresso: ['mocha_oak_veneer', 0.9, '#6a5548'], w_gray: ['grey_oak_veneer_01', 0.9],
  w_maple: ['white_maple_veneer', 0.9], w_teak: ['teak_veneer', 0.9, null, { rot: 1 }], w_cherry: ['cherry_veneer', 0.9, '#c98a68', { rot: 1 }], w_dark: ['walnut_veneer', 0.9, '#6b4a38'],
  f_oak: ['wood_floor', 2.4], f_whiteoak: ['wood_floor_light', 2.4, '#f3e6d2'], f_bleached: ['wood_floor_light', 2.4], f_walnut: ['wood_floor', 2.4, '#a8806a'], f_hickory: ['oak_wood_planks', 2.2], f_gray: ['wood_floor_gray', 2.4], f_espresso: ['wood_floor', 2.4, '#6a5346'],
  s_carrara: ['Marble012w', 1.5], s_veined: ['Marble019', 1.4], s_soap: ['Marble016', 1.4, '#9aa0a0', { rm: 2.4 }], s_nero: ['Marble006', 1.4], s_crema: ['Marble014', 1.5], s_blue: ['Marble023', 1.4], s_lime: ['Travertine009', 1.6, null, { rm: 1.6 }],
  s_granite: ['Granite002A', 0.8], s_brown: ['Granite004A', 0.8], s_gold: ['Granite007A', 0.8], s_terrazzo: ['Terrazzo009', 0.9], s_concrete: ['white_plaster_02', 1.6, '#d6d4cf', { nk: 0.25 }],
  st_field: ['stacked_stone_wall', 1.7], st_brick: ['red_brick_03', 1.5], o_deck_cedar: ['wood_floor_deck', 2], x_grass: ['leafy_grass', 3], x_shingle: ['roof_slates_02', 2],
  tg_fir: ['hinoki_planks', 1.6, null, { rot: 1 }], tg_whiteoak: ['hinoki_planks', 1.6, '#e8d8c0', { rot: 1 }], o_pav_herring: ['herringbone_pavement', 2], o_pav_stone: ['stone_pavers', 2.4]
};
const HSCAN = { f_oak: ['herringbone_parquet', 1.6], f_whiteoak: ['herring_light', 1.6, '#f3e6d2'], f_bleached: ['herring_light', 1.6], f_walnut: ['herringbone_parquet', 1.6, '#a8806a'], f_hickory: ['herringbone_parquet', 1.6, '#c9a27a'], f_gray: ['herring_light', 1.6, '#b9b4aa'], f_espresso: ['herringbone_parquet', 1.6, '#6a5346'] };
Object.keys(SCAN).forEach((k) => { if (FIN[k]) FIN[k].scan = SCAN[k]; }); Object.keys(HSCAN).forEach((k) => { FIN[k].hscan = HSCAN[k]; });

const Mat = (function () {
  const cache = new Map(), sw = new Map(); let shared = {};
  function sh(name) { if (!shared[name]) shared[name] = Tex.build(Tex.DEFS[name](), 256); return shared[name]; }
  function split(key) { const a = key.split('~'); return { f: FIN[a[0]], a }; }
  function tileP(f, a, ctx) { const shp = SHAPES[a[1] || f.shape || 'subway'], lay = shp.hex ? 'hex' : (a[2] || 'brick'), g = GROUTS[a[3] || 'white']; return { w: shp.w, h: shp.h, layout: lay.replace(/^v/, ''), vertical: lay[0] === 'v', grout: hex(g[1]), gw: shp.w >= 0.3 ? 0.004 : 0.003, base: f.base, base2: f.base2, kind: f.kind, marble: f.marble, k: f.k, seed: 5 }; }
  function defOf(key) {
    const { f, a } = split(key); if (!f) return null;
    switch (f.t) {
      case 'veneer': return Tex.veneerDef(Tex.WOODS[f.w]);
      case 'planks': return Tex.planksDef(Tex.WOODS[f.w], { herring: a[1] === 'herring', w: a[1] === 'narrow' ? 0.09 : 0.18 });
      case 'deck': case 'deckfix': return Tex.planksDef(Tex.WOODS[f.w], { w: 0.14, joints: 1, gap: 0.004, bev: 0.004, dark: 0.15, bump: 2.4 });
      case 'tg': return Tex.planksDef(Tex.WOODS[f.w], { S: 1.2, w: 0.1, joints: 0, gap: 0.002, bev: 0.008, dark: 0.5, bump: 3 });
      case 'butcher': return Tex.butcherDef(Tex.WOODS[f.w]);
      case 'marble': { const wl = a[1] === 'wall'; return { su: wl ? 3.3 : 2.4, sv: wl ? 3.3 : 2.4, fn(u, v, o) { Tex.marble(u, v, f.p, o, wl ? 5.3 : 0, wl ? 2.1 : 0); } }; }
      case 'speckle': return { su: f.S || 0.8, sv: f.S || 0.8, fn(u, v, o) { Tex.speckle(u, v, f.p, o); } };
      case 'concrete': return { su: f.S, sv: f.S, bump: f.bump || 0.6, fn(u, v, o) { Tex.concrete(u, v, f.p, o); } };
      case 'tile': return Tex.tileDef(tileP(f, a));
      case 'tilefix': return Tex.tileDef({ w: f.w, h: f.h, layout: 'brick', grout: hex(f.grout), gw: f.gw, base: f.base, base2: f.base2, kind: f.kind });
      case 'stamped': return Tex.stampedDef(f.p);
      case 'flag': return Tex.flagDef(f.p);
      case 'ledger': return Tex.ledgerDef(f.p);
      case 'brick': return Tex.brickDef(f.p);
      case 'siding': return Tex.sidingDef({ c: hex(f.c), batten: a[1] === 'batten' });
      case 'grass': return Tex.DEFS.grass(); case 'shingle': return Tex.DEFS.shingle(); case 'rug': return Tex.DEFS.rug(f.p);
    }
    return null;
  }
  const TL = new THREE.TextureLoader(); let pending = 0; const waiters = [];
  function done() { pending--; if (Mat.onload) Mat.onload(); if (pending <= 0) { pending = 0; waiters.splice(0).forEach((w) => w()); } }
  function scanOf(f, a) { return (a[1] === 'herring' && f.hscan) || f.scan; }
  function loadScan(m, sc, a) {
    const o = sc[3] || {}, S = sc[1] * (a[1] === 'wall' ? 1.45 : 1), set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / S, 1 / S); if (o.rot) { t.rotation = Math.PI / 2; } if (a[1] === 'wall') t.offset.set(0.37, 0.21); t.anisotropy = Tex.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; };
    const ld = (suf, cb) => { pending++; TL.load('assets/tex/' + sc[0] + '_' + suf + '.webp', (t) => { cb(t); m.needsUpdate = true; done(); }, undefined, done); };
    ld('c', (t) => { set(t, true); m.map = t; m.color.set(sc[2] || '#ffffff'); }); ld('n', (t) => { set(t); m.normalMap = t; m.normalScale.set(o.nk || 1, o.nk || 1); }); ld('r', (t) => { set(t); m.roughnessMap = t; m.roughness = o.rm || 1; });
  }
  function make(key) {
    const { f, a } = split(key);
    if (!f) { console.warn('no finish', key); return new THREE.MeshStandardMaterial({ color: 0xff00ff }); }
    const S = THREE.MeshStandardMaterial, big = Tex.hi && /planks|marble|ledger|stamped|flag|deck/.test(f.t);
    let m;
    if (f.t === 'paint') { m = new S({ color: f.c, roughness: f.r || 0.86 }); if (!f.flat) { m.normalMap = sh('paintbump').normalMap; m.normalScale.set(0.25, 0.25); } }
    else if (f.t === 'lacq') { m = new S({ color: f.c, roughness: f.r || 0.4 }); if (f.env != null) m.envMapIntensity = f.env; if (f.side) m.side = THREE.DoubleSide; }
    else if (f.t === 'metal') { m = new S({ color: f.c, roughness: f.r, metalness: 1 }); if (f.brushed) { m.normalMap = sh('brushed').normalMap; m.normalScale.set(0.3, 0.3); } }
    else if (f.t === 'fabric') { m = new S({ color: f.c, roughness: 0.95 }); m.normalMap = sh('fabric').normalMap; m.normalScale.set(0.8, 0.8); }
    else if (f.t === 'water') { m = new THREE.MeshPhysicalMaterial({ color: f.c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.82, clearcoat: 1, clearcoatRoughness: 0.05 }); m.normalMap = sh('water').normalMap.clone(); m.normalMap.needsUpdate = true; m.normalScale.set(0.35, 0.35); m.userData.water = true; m.userData.c2 = f.c2; }
    else if (f.t === 'screen') m = new S({ color: 0x1a1c1e, roughness: 0.9, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    else if (scanOf(f, a)) { const sc = scanOf(f, a); m = new S({ color: f.avg || '#b9b0a4', roughness: 0.5 }); loadScan(m, sc, a); }
    else { const def = defOf(key), t = Tex.build(def, big ? 1024 : 512); m = new S({ map: t.map, roughness: 0.6 });
      if (t.normalMap) m.normalMap = t.normalMap; if (t.roughnessMap) { m.roughnessMap = t.roughnessMap; m.roughness = 1; }
      const R = { veneer: 0.5, planks: 0.42, deck: 0.75, deckfix: 0.8, tg: 0.6, butcher: 0.45, marble: f.p && f.p.rough, speckle: f.p && f.p.rough, concrete: f.p && f.p.rough, stamped: 0.62, flag: 0.8, ledger: 0.92, brick: 0.92, siding: 0.75, grass: 1, shingle: 0.95, rug: 1 }[f.t];
      if (!t.roughnessMap && R) m.roughness = R; if (f.t === 'veneer') m.roughness = Tex.WOODS[f.w].rough;
      if (f.t === 'ledger' || f.t === 'brick') m.normalScale.set(1.4, 1.4); }
    m.userData.key = key; m.userData.kind = f.t; return m;
  }
  return {
    get(key) { let m = cache.get(key); if (!m) { m = make(key); cache.set(key, m); } return m; },
    has(key) { return cache.has(key); }, defOf, shared: sh, onload: null, ready() { return new Promise((r) => { if (pending <= 0) r(); else waiters.push(r); }); },
    swatch(key) { // css background for a finish
      if (sw.has(key)) return sw.get(key); const { f } = split(key); let s = '#ccc';
      const sc = f && scanOf(f, key.split('~')); if (sc) { s = 'url(assets/tex/' + sc[0] + '_c.webp) center/260% ' + (sc[2] || '#fff'); sw.set(key, s); return s; }
      if (f) { if (f.t === 'metal') s = 'linear-gradient(135deg,' + f.c + ' 0%,#fff 38%,' + f.c + ' 55%,' + cssc(mixc(hex(f.c), [0, 0, 0], 0.35)) + ' 100%)';
        else if (f.t === 'water') s = 'linear-gradient(160deg,' + f.c2 + ',' + f.c + ')';
        else if (f.c) s = f.c; else { const d = defOf(key); if (d) s = 'url(' + Tex.swatch(d, 80) + ') center/cover'; } }
      sw.set(key, s); return s;
    },
    sweep(keep) { if (cache.size < 70) return; for (const [k, m] of cache) if (!keep.has(k) && FIN[k.split('~')[0]] && !/^(x_|m_|c_|p_|a_)/.test(k)) { ['map', 'normalMap', 'roughnessMap'].forEach((n) => { if (m[n] && n !== 'normalMap' || (n === 'normalMap' && m.map && m[n])) m[n].dispose(); }); m.dispose(); cache.delete(k); } }
  };
})();

/* ---------- pieces and their options ---------- */
const METALS = ['m_black', 'm_brass', 'm_nickel', 'm_chrome', 'm_bronze', 'm_copper'];
const CABS = ['c_white', 'c_cream', 'c_greige', 'c_mushroom', 'c_sage', 'c_forest', 'c_dusty', 'c_midnight', 'c_clay', 'c_char', 'c_black', 'w_whiteoak', 'w_oak', 'w_maple', 'w_walnut', 'w_cherry', 'w_teak', 'w_hickory', 'w_espresso', 'w_gray'];
const TOPS = ['s_quartz', 's_veined', 's_carrara', 's_calacatta', 's_crema', 's_concrete', 's_granite', 's_brown', 's_gold', 's_black', 's_soap', 's_nero', 's_blue', 's_lime', 's_terrazzo', 's_butcher', 's_walnutblock'];
const TILES = ['t_white', 't_pearl', 't_cream', 't_sage', 't_seaglass', 't_forest', 't_ink', 't_char', 't_blackg', 't_marble', 't_terra', 't_sand'];
const PAINTS = ['p_white', 'p_linen', 'p_oat', 'p_greige', 'p_mushroom', 'p_sage', 'p_olive', 'p_forest', 'p_mist', 'p_denim', 'p_ink', 'p_blush', 'p_terra', 'p_storm', 'p_char', 'p_black'];
const APPL = ['a_steel', 'a_blacksteel', 'a_white', 'a_black'];
const O = (id, n, d) => ({ id, n, d });   // a model / option
const fin = (id, n, opts, x) => Object.assign({ id, n, type: 'fin', opts }, x);
const mod = (id, n, opts, x) => Object.assign({ id, n, type: 'model', opts }, x);
const opt = (id, n, opts, x) => Object.assign({ id, n, type: 'opt', opts }, x);
const SHAPE_OPTS = (ids) => ids.map((k) => O(k, SHAPES[k].n, 'Tile size and shape'));
const LAY_OPTS = Object.keys(LAYOUTS).map((k) => O(k, LAYOUTS[k], 'How the tile is laid'));
const GROUT_OPTS = Object.keys(GROUTS).map((k) => O(k, GROUTS[k][0], 'Grout colour'));
const DOORS = [O('shaker', 'Shaker', 'Flat panel with a square frame'), O('slab', 'Flat slab', 'Smooth, modern, no frame'), O('raised', 'Raised panel', 'Traditional raised centre'), O('bead', 'Beadboard', 'Cottage-style grooved panel')];
const PULLS = [O('bar', 'Bar pulls', 'Slim straight bar'), O('knob', 'Round knobs', 'Classic round knob'), O('cup', 'Cup pulls', 'Bin pulls on drawers, knobs on doors'), O('edge', 'Edge pulls', 'Low-profile tab on the door edge'), O('none', 'No hardware', 'Push-to-open, clean fronts')];
const WALL = (extra) => ({ id: 'wall', n: 'Walls & trim', attrs: [fin('color', 'Wall colour', PAINTS), fin('accent', 'Accent wall', ['none'].concat(PAINTS)), opt('trim', 'Windows & trim', [O('white', 'White', 'White window frames and trim'), O('black', 'Black', 'Black window frames'), O('wood', 'Wood', 'Stained wood frames')])].concat(extra || []) });
F('none', 'No accent', 'All walls the same colour', { t: 'ref' });

const PARTS = {
  kitchen: [
    { id: 'cabinets', n: 'Cabinets', attrs: [fin('finish', 'Colour', CABS), mod('door', 'Door style', DOORS), mod('pull', 'Hardware', PULLS), fin('metal', 'Hardware finish', METALS),
      opt('uppers', 'Upper storage', [O('cabinets', 'Wall cabinets', 'Closed cabinets above the counter'), O('glass', 'Glass fronts', 'Glass doors on the wall cabinets'), O('shelves', 'Open shelves', 'Floating wood shelves'), O('mix', 'Mix', 'Cabinets plus an open shelf run')])] },
    { id: 'island', n: 'Island', attrs: [fin('finish', 'Colour', CABS), opt('extra', 'Built in', [O('plain', 'Storage only', 'Doors and drawers'), O('wine', 'Wine cooler', 'Glass-door wine cooler at the end'), O('micro', 'Microwave drawer', 'Pull-out microwave under the counter'), O('both', 'Wine cooler + microwave', 'Both built in')]), opt('seats', 'Seating', [O('stools', 'Counter stools', 'Three stools at the overhang'), O('none', 'No seating', 'Storage on both sides')])] },
    { id: 'counter', n: 'Countertops', attrs: [fin('material', 'Material', TOPS), opt('edge', 'Edge', [O('eased', 'Eased edge', 'Slim, softly squared'), O('thick', 'Thick mitred', 'Chunky built-up edge'), O('waterfall', 'Waterfall island', 'The slab runs down the island ends')])] },
    { id: 'backsplash', n: 'Backsplash', attrs: [fin('tile', 'Tile', TILES.concat(['slab'])), opt('shape', 'Tile size', SHAPE_OPTS(['subway', 'long', 'square', 'finger', 'hex', 'large'])), opt('layout', 'Layout', LAY_OPTS), opt('grout', 'Grout', GROUT_OPTS), opt('height', 'Height', [O('std', 'To the cabinets', 'Tile up to the wall cabinets'), O('full', 'To the ceiling', 'Tile the whole wall')])] },
    { id: 'floor', n: 'Floor', attrs: [fin('material', 'Material', ['f_oak', 'f_whiteoak', 'f_bleached', 'f_walnut', 'f_hickory', 'f_gray', 'f_espresso', 't_slate', 't_terra', 't_concrete', 't_marble', 't_travertine']), opt('pattern', 'Pattern', [O('straight', 'Straight', 'Planks or tiles laid straight'), O('herring', 'Herringbone', 'Classic zig-zag')])] },
    WALL([opt('ceiling', 'Ceiling', [O('flat', 'Smooth white', 'Painted ceiling'), O('beams', 'Wood beams', 'Exposed beams across the room'), O('tg', 'Tongue & groove', 'Wood plank ceiling')])]),
    { id: 'sink', n: 'Sink', attrs: [mod('model', 'Sink', [O('under', 'Undermount single', 'One large steel bowl under the counter'), O('double', 'Undermount double', 'Two steel bowls'), O('apron', 'Farmhouse apron', 'White fireclay apron front'), O('apronsteel', 'Steel apron', 'Stainless apron front')])] },
    { id: 'faucet', n: 'Faucet', attrs: [mod('model', 'Faucet', [O('goose', 'High arc', 'Tall gooseneck with one handle'), O('spring', 'Pro spring', 'Chef-style coil pull-down'), O('bridge', 'Bridge', 'Two handles on a bridge, vintage feel'), O('square', 'Modern square', 'Angular spout')]), fin('finish', 'Finish', METALS)] },
    { id: 'range', n: 'Range & oven', attrs: [mod('model', 'Cooking', [O('classic', 'Freestanding range', 'Five burners, one oven'), O('pro', 'Pro range', 'Wide pro-style range, six burners'), O('cooktop', 'Cooktop + wall oven', 'Smooth cooktop with a built-in oven and microwave')]), fin('finish', 'Appliance finish', APPL, { key: 'appl' })] },
    { id: 'hood', n: 'Range hood', attrs: [mod('model', 'Hood', [O('chimney', 'Steel chimney', 'Stainless canopy with a flue'), O('shroud', 'Wood shroud', 'Tapered hood wrapped to match the cabinets'), O('plaster', 'Plaster hood', 'Smooth curved plaster'), O('box', 'Wood box hood', 'A clean box clad to match the cabinets'), O('insert', 'Hidden', 'Tucked inside the wall cabinets')])] },
    { id: 'fridge', n: 'Refrigerator', attrs: [mod('model', 'Refrigerator', [O('french', 'French door', 'Two doors over a freezer drawer'), O('builtin', 'Built-in panelled', 'Hidden behind cabinet panels'), O('column', 'Columns', 'Tall fridge and freezer side by side')]), fin('finish', 'Appliance finish', APPL, { key: 'appl' })] },
    { id: 'lights', n: 'Lighting', attrs: [mod('model', 'Fixture', [O('globe', 'Glass globe', 'Clear glass globe pendants'), O('dome', 'Metal dome', 'Wide metal shade'), O('lantern', 'Lantern', 'Open cage lantern'), O('linear', 'Linear bar', 'One long bar light'), O('cone', 'Woven cone', 'Natural woven shade')]), fin('finish', 'Finish', METALS)] }
  ],
  bath: [
    { id: 'vanity', n: 'Vanity', attrs: [mod('model', 'Vanity', [O('floating', 'Floating', 'Wall-hung with drawers'), O('furniture', 'Furniture style', 'On legs, like a dresser'), O('classic', 'Classic cabinet', 'Doors and a toe kick'), O('console', 'Open console', 'Metal legs with an open shelf')]), fin('finish', 'Colour', CABS), mod('door', 'Door style', DOORS), mod('pull', 'Hardware', PULLS), fin('metal', 'Hardware finish', METALS)] },
    { id: 'top', n: 'Vanity top & sink', attrs: [fin('material', 'Material', TOPS), mod('sink', 'Sink', [O('under', 'Undermount', 'Oval bowl under the top'), O('vessel', 'Vessel bowl', 'Bowl sitting on the top'), O('trough', 'Integrated trough', 'One long basin cut into the top')])] },
    { id: 'mirror', n: 'Mirror', attrs: [mod('model', 'Shape', [O('round', 'Round', 'Round mirror'), O('arch', 'Arched', 'Arched top'), O('rect', 'Rectangle', 'Framed rectangle'), O('pill', 'Pill', 'Tall rounded'), O('wide', 'Full width', 'One mirror across the vanity')]), fin('frame', 'Frame', METALS.concat(['w_oak', 'w_walnut']))] },
    { id: 'walltile', n: 'Wall tile', attrs: [fin('tile', 'Tile', TILES), opt('shape', 'Tile size', SHAPE_OPTS(['subway', 'long', 'square', 'finger', 'hex', 'large'])), opt('layout', 'Layout', LAY_OPTS), opt('grout', 'Grout', GROUT_OPTS), opt('extent', 'Where', [O('wet', 'Shower & tub walls', 'Tile only where it gets wet'), O('back', 'Whole back wall', 'Tile behind the vanity too'), O('wains', 'Plus half-height', 'Half-height tile around the room')])] },
    { id: 'floor', n: 'Floor', attrs: [fin('tile', 'Tile', ['t_marble', 't_slate', 't_terra', 't_concrete', 't_sand', 't_white', 't_char', 't_travertine']), opt('shape', 'Tile size', SHAPE_OPTS(['hex', 'check', 'large', 'big', 'paver'])), opt('layout', 'Layout', [O('brick', 'Offset', ''), O('stack', 'Stacked', ''), O('herring', 'Herringbone', '')]), opt('grout', 'Grout', GROUT_OPTS)] },
    WALL(),
    { id: 'tub', n: 'Bathtub', attrs: [mod('model', 'Tub', [O('oval', 'Freestanding oval', 'Smooth oval soaking tub'), O('slipper', 'Clawfoot slipper', 'Raised back on metal feet'), O('rect', 'Freestanding modern', 'Straight-sided rectangle'), O('alcove', 'Built-in', 'Tub in a tiled surround')]), fin('finish', 'Finish', ['tb_white', 'tb_black', 'tb_stone', 'tb_copper'])] },
    { id: 'shower', n: 'Shower', attrs: [opt('glass', 'Glass', [O('clear', 'Clear', 'Clear tempered glass'), O('frosted', 'Frosted', 'Soft privacy glass'), O('reeded', 'Reeded', 'Fluted, ribbed glass')]), opt('frame', 'Enclosure', [O('frameless', 'Frameless', 'Just glass, clips and a handle'), O('grid', 'Black grid', 'Steel-look grid frame'), O('framed', 'Slim frame', 'Thin metal frame in your fixture finish')]), mod('head', 'Shower head', [O('rain', 'Rain head', 'Large ceiling rain head plus hand shower'), O('wall', 'Wall arm', 'Classic head on a wall arm'), O('slide', 'Slide bar', 'Hand shower on an adjustable bar')])] },
    { id: 'faucet', n: 'Faucets & fixtures', attrs: [mod('model', 'Faucet', [O('single', 'Single lever', 'One handle, curved spout'), O('wide', 'Widespread', 'Two cross handles and a spout'), O('wall', 'Wall mounted', 'Spout and handles from the wall'), O('tall', 'Tall modern', 'Tall straight spout')]), fin('finish', 'Finish', ['m_chrome', 'm_nickel', 'm_black', 'm_brass', 'm_bronze'])] },
    { id: 'toilet', n: 'Toilet', attrs: [mod('model', 'Toilet', [O('onepiece', 'One-piece', 'Smooth skirted sides, easy to clean'), O('classic', 'Two-piece', 'Traditional tank and bowl'), O('wallhung', 'Wall-hung', 'Floats off the floor, tank in the wall')])] },
    { id: 'lights', n: 'Lighting', attrs: [mod('model', 'Fixture', [O('globe', 'Globe sconces', 'Opal glass globes beside the mirror'), O('tube', 'Tube sconces', 'Slim vertical light tubes'), O('bar', 'Vanity bar', 'One bar light above the mirror'), O('pendant', 'Pendants', 'Small pendants hung beside the mirror')]), fin('finish', 'Finish', METALS)] }
  ],
  outdoor: [
    { id: 'patio', n: 'Patio floor', attrs: [fin('material', 'Material', ['o_stamp_gray', 'o_stamp_tan', 'o_stamp_terra', 'o_flag_blue', 'o_flag_buff', 't_travertine~big~stack~sand', 't_brickpav~paver~herring~sand', 't_graypav~paver~herring~gray', 'o_concrete', 'o_deck_cedar', 'o_deck_gray'])] },
    { id: 'timber', n: 'Posts & beams', attrs: [fin('finish', 'Wood', ['w_cedar', 'w_fir', 'w_dark', 'w_gray', 'tm_white', 'tm_black']), opt('joint', 'Joinery', [O('plates', 'Black steel plates', 'Bolted black plates at every joint'), O('pegs', 'Wood pegs', 'Traditional pegged joints')]), opt('post', 'Post base', [O('stone', 'Stone base', 'Posts on stone piers'), O('plain', 'Straight to the slab', 'Simple post bases')])] },
    { id: 'ceiling', n: 'Ceiling', attrs: [fin('finish', 'Boards', ['tg_cedar', 'tg_fir', 'tg_whiteoak', 'tg_white', 'tg_dark'])] },
    { id: 'fireplace', n: 'Fireplace', attrs: [mod('model', 'Fireplace', [O('tall', 'Tall stone', 'Full-height stone with a chimney'), O('classic', 'Hearth & wood boxes', 'Arched firebox, raised hearth, wood storage'), O('linear', 'Modern linear', 'Long gas flame in a clean surround'), O('pit', 'Fire pit', 'Round stone fire pit with seating')]), fin('stone', 'Stone', ['st_ledge_gray', 'st_ledge_buff', 'st_field', 'st_brick', 'st_whitebrick', 'st_lime', 'st_stucco', 'st_stucco_char']), opt('tv', 'TV', [O('none', 'No TV', ''), O('m', 'Medium TV', 'About 55 inches'), O('l', 'Large TV', 'About 75 inches')])] },
    { id: 'grill', n: 'Grill & cooking', attrs: [mod('model', 'Main cooker', [O('gas', 'Built-in gas grill', 'Stainless hood, four burners'), O('kamado', 'Kamado', 'Ceramic egg-style charcoal cooker'), O('charcoal', 'Charcoal grill', 'Built-in charcoal with a crank tray'), O('smoker', 'Smoker', 'Offset barrel smoker'), O('flattop', 'Flat-top griddle', 'Steel griddle for smash burgers'), O('pizza', 'Pizza oven', 'Wood-fired dome oven')]), opt('side', 'Side burner', [O('yes', 'Double side burner', 'Two-burner cooktop beside the grill'), O('no', 'None', '')])] },
    { id: 'okitchen', n: 'Outdoor kitchen', attrs: [fin('base', 'Base', ['st_ledge_gray', 'st_ledge_buff', 'st_field', 'st_brick', 'st_whitebrick', 'st_stucco', 'st_stucco_char', 'w_cedar', 'c_char']), fin('counter', 'Countertop', ['s_concrete', 's_granite', 's_brown', 's_black', 's_soap', 's_lime', 's_quartz']),
      mod('fridge', 'Refrigeration', [O('door', 'Fridge', 'Under-counter steel door'), O('glass', 'Glass-door fridge', 'See-through drinks fridge'), O('drawers', 'Fridge drawers', 'Two cold drawers'), O('tap', 'Beer tap', 'Keg cooler with a tap tower')])] },
    { id: 'pool', n: 'Pool', attrs: [mod('model', 'Pool', [O('rect', 'Rectangle', 'Clean rectangle with a sun shelf'), O('spa', 'With raised spa', 'Rectangle with a spill-over spa'), O('plunge', 'Plunge pool', 'Small and deep')]), fin('finish', 'Water colour', ['pl_blue', 'pl_teal', 'pl_lagoon', 'pl_sand']), fin('coping', 'Coping', ['t_travertine~big~stack~sand', 'o_flag_blue', 'o_concrete', 's_lime'])] },
    { id: 'furniture', n: 'Furniture', attrs: [mod('model', 'Set', [O('lounge', 'Lounge set', 'Sofa, two chairs and a low table'), O('dining', 'Dining set', 'Table for six'), O('both', 'Lounge + dining', 'Both, if there is room')]), fin('fabric', 'Cushions', ['fb_linen', 'fb_gray', 'fb_char', 'fb_blue', 'fb_sage', 'fb_terra']), fin('frame', 'Frames', ['w_teak', 'x_wicker', 'm_black', 'tm_white'])] },
    { id: 'house', n: 'House & doors', attrs: [fin('siding', 'Siding colour', ['sd_white', 'sd_cream', 'sd_gray', 'sd_blue', 'sd_green', 'sd_char', 'sd_tan']), opt('type', 'Siding', [O('lap', 'Lap siding', 'Horizontal boards'), O('batten', 'Board & batten', 'Vertical boards'), O('brick', 'Brick', 'Red brick')]), mod('door', 'Patio door', [O('french', 'French doors', 'A pair of glass doors'), O('slider', 'Wide slider', 'Big sliding glass wall'), O('single', 'Single door', 'One glass door with a window')]), fin('doorc', 'Door colour', ['c_black', 'c_white', 'w_walnut', 'c_forest', 'c_midnight', 'c_clay'])] },
    { id: 'lights', n: 'Lighting', attrs: [opt('model', 'Lights', [O('string', 'String lights', 'Warm bulbs strung overhead'), O('sconce', 'Lanterns', 'Lanterns on the posts and wall'), O('fan', 'Fan & can lights', 'Ceiling fan with recessed lights')])] },
    { id: 'mancave', n: 'Bar & games', attrs: [opt('game', 'Game', [O('pool', 'Pool table', ''), O('darts', 'Dart board', ''), O('poker', 'Poker table', '')]), fin('bar', 'Bar front', ['w_cedar', 'w_dark', 'st_ledge_gray', 'st_brick', 'c_char'])] }
  ]
};
const SPACES = { kitchen: { n: 'Kitchen', d: 'Cabinets, counters, tile, appliances' }, bath: { n: 'Bathroom', d: 'Vanity, tile, tub, shower, fixtures' }, outdoor: { n: 'Outdoor living', d: 'Patio, fireplace, kitchen, pool' } };
const LAYOUT_OPTS = {
  kitchen: [{ id: 'shape', n: 'Shape', opts: [O('straight', 'One wall', ''), O('L', 'L-shape', ''), O('U', 'U-shape', ''), O('galley', 'Galley', '')] }, { id: 'island', n: 'Island', opts: [O('on', 'Island', ''), O('off', 'No island', '')] }],
  bath: [{ id: 'shape', n: 'Bathing', opts: [O('both', 'Tub + shower', ''), O('shower', 'Walk-in shower', ''), O('tub', 'Tub', '')] }, { id: 'sinks', n: 'Sinks', opts: [O('one', 'One sink', ''), O('two', 'Two sinks', '')] }],
  outdoor: [{ id: 'shape', n: 'Cover', opts: [O('pavilion', 'Covered porch', ''), O('timber', 'Timber frame', ''), O('pergola', 'Pergola', ''), O('screen', 'Screen porch', ''), O('open', 'Open patio', '')] }, { id: 'pool', n: 'Pool', opts: [O('on', 'Pool', ''), O('off', 'No pool', '')] }, { id: 'cave', n: 'Bar & games', opts: [O('off', 'No bar', ''), O('on', 'Bar & games', '')] }]
};
const SIZES = { S: 'Cozy', M: 'Comfortable', L: 'Spacious' };
const DIMS = { kitchen: { S: [3.7, 3.3], M: [4.5, 3.9], L: [5.6, 4.5] }, bath: { S: [2.9, 2.5], M: [3.5, 2.9], L: [4.3, 3.3] }, outdoor: { S: [5.6, 4.2], M: [7, 5], L: [8.6, 5.8] } };

/* defaults, then the eight styles as changes on top */
const BASE = {
  kitchen: { layout: { shape: 'L', island: 'on', size: 'M' }, cabinets: { finish: 'c_white', door: 'shaker', pull: 'bar', metal: 'm_black', uppers: 'cabinets' }, island: { finish: 'c_white', extra: 'plain', seats: 'stools' }, counter: { material: 's_quartz', edge: 'eased' }, backsplash: { tile: 't_white', shape: 'subway', layout: 'brick', grout: 'white', height: 'std' }, floor: { material: 'f_oak', pattern: 'straight' }, wall: { color: 'p_white', accent: 'none', trim: 'white', ceiling: 'flat' }, sink: { model: 'under' }, faucet: { model: 'goose', finish: 'm_black' }, range: { model: 'classic' }, appl: 'a_steel', hood: { model: 'chimney' }, fridge: { model: 'french' }, lights: { model: 'globe', finish: 'm_black' } },
  bath: { layout: { shape: 'both', sinks: 'one', size: 'M' }, vanity: { model: 'floating', finish: 'w_whiteoak', door: 'slab', pull: 'bar', metal: 'm_black' }, top: { material: 's_quartz', sink: 'under' }, mirror: { model: 'round', frame: 'm_black' }, walltile: { tile: 't_white', shape: 'subway', layout: 'brick', grout: 'white', extent: 'back' }, floor: { tile: 't_marble', shape: 'hex', layout: 'brick', grout: 'gray' }, wall: { color: 'p_white', accent: 'none', trim: 'white' }, tub: { model: 'oval', finish: 'tb_white' }, shower: { glass: 'clear', frame: 'frameless', head: 'rain' }, faucet: { model: 'single', finish: 'm_black' }, toilet: { model: 'onepiece' }, lights: { model: 'globe', finish: 'm_black' } },
  outdoor: { layout: { shape: 'pavilion', pool: 'on', cave: 'off', size: 'M' }, patio: { material: 'o_stamp_gray' }, timber: { finish: 'w_cedar', joint: 'plates', post: 'stone' }, ceiling: { finish: 'tg_cedar' }, fireplace: { model: 'tall', stone: 'st_ledge_gray', tv: 'm' }, grill: { model: 'gas', side: 'yes' }, okitchen: { base: 'st_ledge_gray', counter: 's_concrete', fridge: 'door' }, pool: { model: 'rect', finish: 'pl_blue', coping: 't_travertine~big~stack~sand' }, furniture: { model: 'lounge', fabric: 'fb_linen', frame: 'w_teak' }, house: { siding: 'sd_white', type: 'lap', door: 'french', doorc: 'c_black' }, lights: { model: 'fan' }, mancave: { game: 'pool', bar: 'w_cedar' } }
};
const STYLES = [
  { id: 'farmhouse', n: 'Modern Farmhouse', d: 'White shaker, subway tile, warm oak, black accents',
    kitchen: { sink: { model: 'apron' }, hood: { model: 'shroud' }, lights: { model: 'dome', finish: 'm_black' }, island: { finish: 'w_oak' }, wall: { ceiling: 'beams' } },
    bath: { vanity: { model: 'classic', finish: 'c_white', door: 'shaker', pull: 'cup' }, tub: { model: 'slipper' }, mirror: { model: 'rect', frame: 'w_oak' }, floor: { tile: 't_slate', shape: 'hex' }, lights: { model: 'bar' }, wall: { color: 'p_linen' }, faucet: { model: 'wide' } },
    outdoor: { fireplace: { model: 'classic', stone: 'st_whitebrick' }, okitchen: { base: 'st_whitebrick', counter: 's_soap' }, house: { type: 'batten' }, timber: { finish: 'w_cedar' } } },
  { id: 'rustic', n: 'Rustic Lodge', d: 'Knotty wood, stacked stone, hand-scraped floors, bronze',
    kitchen: { layout: { shape: 'U' }, cabinets: { finish: 'w_hickory', door: 'raised', pull: 'cup', metal: 'm_bronze' }, island: { finish: 'w_espresso' }, counter: { material: 's_brown', edge: 'thick' }, backsplash: { tile: 't_sand', shape: 'square', layout: 'stack', grout: 'sand' }, floor: { material: 'f_hickory' }, wall: { color: 'p_oat', ceiling: 'beams', trim: 'wood' }, faucet: { model: 'bridge', finish: 'm_bronze' }, hood: { model: 'shroud' }, lights: { model: 'lantern', finish: 'm_bronze' }, appl: 'a_blacksteel', sink: { model: 'apronsteel' } },
    bath: { vanity: { model: 'furniture', finish: 'w_hickory', door: 'raised', pull: 'knob', metal: 'm_bronze' }, top: { material: 's_brown', sink: 'vessel' }, mirror: { model: 'rect', frame: 'w_walnut' }, walltile: { tile: 't_sand', shape: 'large', layout: 'brick', grout: 'sand' }, floor: { tile: 't_slate', shape: 'large' }, wall: { color: 'p_oat', trim: 'wood' }, tub: { model: 'slipper', finish: 'tb_copper' }, faucet: { model: 'wide', finish: 'm_bronze' }, lights: { model: 'pendant', finish: 'm_bronze' }, toilet: { model: 'classic' } },
    outdoor: { layout: { shape: 'timber' }, patio: { material: 'o_flag_buff' }, timber: { finish: 'w_fir', joint: 'pegs' }, ceiling: { finish: 'tg_fir' }, fireplace: { model: 'tall', stone: 'st_field' }, okitchen: { base: 'st_field', counter: 's_brown' }, grill: { model: 'smoker' }, furniture: { fabric: 'fb_terra', frame: 'x_wicker' }, house: { siding: 'sd_tan' }, lights: { model: 'sconce' } } },
  { id: 'earthy', n: 'Earthy Organic', d: 'Sage and clay tones, handmade tile, plaster, brass',
    kitchen: { cabinets: { finish: 'c_sage', door: 'shaker', pull: 'knob', metal: 'm_brass', uppers: 'shelves' }, island: { finish: 'w_whiteoak' }, counter: { material: 's_lime' }, backsplash: { tile: 't_cream', shape: 'square', layout: 'stack', grout: 'sand', height: 'full' }, floor: { material: 't_terra', pattern: 'herring' }, wall: { color: 'p_linen' }, faucet: { model: 'bridge', finish: 'm_brass' }, hood: { model: 'plaster' }, lights: { model: 'cone', finish: 'm_brass' } },
    bath: { vanity: { model: 'console', finish: 'w_oak', metal: 'm_brass' }, top: { material: 's_lime', sink: 'vessel' }, mirror: { model: 'arch', frame: 'm_brass' }, walltile: { tile: 't_sage', shape: 'square', layout: 'stack', grout: 'sand' }, floor: { tile: 't_terra', shape: 'paver', layout: 'herring', grout: 'sand' }, wall: { color: 'p_linen' }, faucet: { model: 'wall', finish: 'm_brass' }, lights: { model: 'globe', finish: 'm_brass' }, tub: { finish: 'tb_stone' }, shower: { glass: 'reeded' } },
    outdoor: { layout: { shape: 'pergola' }, patio: { material: 't_travertine~big~stack~sand' }, fireplace: { model: 'linear', stone: 'st_stucco' }, okitchen: { base: 'st_stucco', counter: 's_lime' }, grill: { model: 'pizza' }, furniture: { fabric: 'fb_sage' }, house: { siding: 'sd_cream' }, pool: { finish: 'pl_sand' }, lights: { model: 'string' } } },
  { id: 'marble', n: 'White Marble Classic', d: 'Marble, polished nickel, bright and timeless',
    kitchen: { cabinets: { door: 'raised', pull: 'knob', metal: 'm_nickel', uppers: 'glass' }, island: { finish: 'c_greige' }, counter: { material: 's_calacatta', edge: 'thick' }, backsplash: { tile: 'slab' }, floor: { material: 'f_whiteoak', pattern: 'herring' }, wall: { color: 'p_white' }, faucet: { model: 'bridge', finish: 'm_nickel' }, range: { model: 'pro' }, lights: { model: 'lantern', finish: 'm_nickel' }, fridge: { model: 'builtin' } },
    bath: { vanity: { model: 'furniture', finish: 'c_white', door: 'raised', pull: 'knob', metal: 'm_nickel' }, top: { material: 's_carrara' }, mirror: { model: 'pill', frame: 'm_nickel' }, walltile: { tile: 't_marble', shape: 'large', layout: 'stack', grout: 'white' }, floor: { tile: 't_marble', shape: 'check', layout: 'herring', grout: 'white' }, faucet: { model: 'wide', finish: 'm_nickel' }, lights: { model: 'tube', finish: 'm_nickel' }, shower: { frame: 'framed' } },
    outdoor: { patio: { material: 't_travertine~big~stack~sand' }, timber: { finish: 'tm_white', post: 'plain' }, ceiling: { finish: 'tg_white' }, fireplace: { model: 'classic', stone: 'st_lime' }, okitchen: { base: 'st_lime', counter: 's_quartz' }, furniture: { fabric: 'fb_blue', frame: 'tm_white' } } },
  { id: 'coastal', n: 'Coastal Light', d: 'Pale blues, sea-glass tile, bleached oak, nickel',
    kitchen: { layout: { shape: 'straight' }, cabinets: { finish: 'c_dusty', pull: 'cup', metal: 'm_nickel' }, island: { finish: 'c_white' }, counter: { material: 's_veined' }, backsplash: { tile: 't_seaglass', shape: 'long', layout: 'vstack' }, floor: { material: 'f_bleached' }, wall: { color: 'p_white', ceiling: 'tg' }, faucet: { model: 'goose', finish: 'm_nickel' }, lights: { model: 'cone', finish: 'm_nickel' }, appl: 'a_white', hood: { model: 'insert' } },
    bath: { vanity: { model: 'classic', finish: 'c_dusty', door: 'bead', pull: 'knob', metal: 'm_nickel' }, top: { material: 's_veined' }, mirror: { model: 'rect', frame: 'w_oak' }, walltile: { tile: 't_seaglass', shape: 'long', layout: 'vstack' }, floor: { tile: 't_sand', shape: 'large', grout: 'sand' }, wall: { color: 'p_mist' }, faucet: { finish: 'm_nickel' }, lights: { model: 'globe', finish: 'm_nickel' } },
    outdoor: { layout: { shape: 'screen' }, patio: { material: 'o_deck_gray' }, timber: { finish: 'tm_white', post: 'plain' }, ceiling: { finish: 'tg_white' }, fireplace: { model: 'linear', stone: 'st_stucco' }, okitchen: { base: 'st_stucco', counter: 's_quartz' }, furniture: { fabric: 'fb_blue', frame: 'tm_white' }, house: { siding: 'sd_blue' }, pool: { finish: 'pl_teal' } } },
  { id: 'modern', n: 'Modern Minimal', d: 'Flat fronts, concrete tones, black steel, no clutter',
    kitchen: { layout: { shape: 'galley', island: 'off' }, cabinets: { finish: 'c_char', door: 'slab', pull: 'none', uppers: 'cabinets' }, island: { finish: 'w_walnut' }, counter: { material: 's_concrete', edge: 'waterfall' }, backsplash: { tile: 't_blackg', shape: 'finger', layout: 'vstack', grout: 'charcoal' }, floor: { material: 't_concrete' }, wall: { color: 'p_white', trim: 'black' }, faucet: { model: 'square', finish: 'm_black' }, range: { model: 'cooktop' }, hood: { model: 'insert' }, fridge: { model: 'column' }, lights: { model: 'linear', finish: 'm_black' }, appl: 'a_blacksteel' },
    bath: { vanity: { model: 'floating', finish: 'w_walnut', door: 'slab', pull: 'none' }, top: { material: 's_concrete', sink: 'trough' }, mirror: { model: 'wide', frame: 'm_black' }, walltile: { tile: 't_concrete', shape: 'large', layout: 'stack', grout: 'gray' }, floor: { tile: 't_char', shape: 'big', layout: 'stack', grout: 'charcoal' }, wall: { trim: 'black' }, tub: { model: 'rect' }, shower: { frame: 'grid' }, faucet: { model: 'tall' }, toilet: { model: 'wallhung' }, lights: { model: 'tube' } },
    outdoor: { layout: { shape: 'pergola' }, patio: { material: 'o_concrete' }, timber: { finish: 'tm_black', post: 'plain' }, fireplace: { model: 'linear', stone: 'st_stucco_char', tv: 'l' }, okitchen: { base: 'st_stucco_char', counter: 's_concrete', fridge: 'glass' }, grill: { model: 'flattop' }, furniture: { fabric: 'fb_gray', frame: 'm_black' }, house: { siding: 'sd_char', type: 'batten' }, pool: { model: 'plunge', finish: 'pl_lagoon' } } },
  { id: 'moody', n: 'Midnight & Brass', d: 'Deep green and black, soapstone, walnut, warm brass',
    kitchen: { cabinets: { finish: 'c_forest', pull: 'bar', metal: 'm_brass', uppers: 'mix' }, island: { finish: 'c_black' }, counter: { material: 's_soap' }, backsplash: { tile: 't_forest', shape: 'square', layout: 'stack', grout: 'charcoal' }, floor: { material: 'f_walnut', pattern: 'herring' }, wall: { color: 'p_greige' }, faucet: { model: 'spring', finish: 'm_brass' }, range: { model: 'pro' }, lights: { model: 'dome', finish: 'm_brass' }, appl: 'a_black', hood: { model: 'chimney' } },
    bath: { vanity: { model: 'floating', finish: 'w_walnut', door: 'slab', pull: 'edge', metal: 'm_brass' }, top: { material: 's_nero', sink: 'vessel' }, mirror: { model: 'round', frame: 'm_brass' }, walltile: { tile: 't_blackg', shape: 'finger', layout: 'vstack', grout: 'charcoal', extent: 'back' }, floor: { tile: 't_slate', shape: 'big', layout: 'stack', grout: 'charcoal' }, wall: { color: 'p_char', trim: 'black' }, tub: { model: 'oval', finish: 'tb_black' }, shower: { glass: 'clear', frame: 'frameless', head: 'rain' }, faucet: { model: 'wall', finish: 'm_brass' }, lights: { model: 'globe', finish: 'm_brass' }, toilet: { model: 'wallhung' } },
    outdoor: { layout: { shape: 'timber', cave: 'on' }, patio: { material: 'o_flag_blue' }, timber: { finish: 'w_dark' }, ceiling: { finish: 'tg_dark' }, fireplace: { model: 'tall', stone: 'st_brick', tv: 'l' }, okitchen: { base: 'st_brick', counter: 's_black', fridge: 'tap' }, grill: { model: 'kamado' }, furniture: { fabric: 'fb_char' }, house: { siding: 'sd_green' }, lights: { model: 'string' } } },
  { id: 'scandi', n: 'Warm Oak', d: 'Natural oak, soft whites, simple shapes, easy living',
    kitchen: { cabinets: { finish: 'w_oak', door: 'slab', pull: 'edge', metal: 'm_black', uppers: 'mix' }, island: { finish: 'w_oak' }, counter: { material: 's_calacatta', edge: 'waterfall' }, backsplash: { tile: 'slab' }, floor: { material: 'f_whiteoak' }, hood: { model: 'box' }, lights: { model: 'cone', finish: 'm_black' }, faucet: { model: 'square', finish: 'm_black' }, range: { model: 'cooktop' }, fridge: { model: 'builtin' } },
    bath: { vanity: { model: 'floating', finish: 'w_whiteoak', door: 'slab', pull: 'edge' }, top: { material: 's_quartz', sink: 'trough' }, mirror: { model: 'pill', frame: 'w_oak' }, walltile: { tile: 't_pearl', shape: 'finger', layout: 'vstack' }, floor: { tile: 't_sand', shape: 'big', layout: 'stack', grout: 'sand' }, faucet: { model: 'tall', finish: 'm_brass' }, lights: { model: 'tube', finish: 'm_brass' }, toilet: { model: 'wallhung' } },
    outdoor: { patio: { material: 'o_deck_cedar' }, timber: { finish: 'w_cedar', post: 'plain' }, ceiling: { finish: 'tg_whiteoak' }, fireplace: { model: 'pit', stone: 'st_ledge_buff' }, okitchen: { base: 'w_cedar', counter: 's_lime', fridge: 'drawers' }, furniture: { fabric: 'fb_linen', model: 'both' } } }
];
const Cat = {
  styleSel(space, styleId) { const st = STYLES.find((s) => s.id === styleId) || STYLES[0], out = JSON.parse(JSON.stringify(BASE[space])), o = st[space] || {}; for (const k in o) { if (typeof o[k] === 'object') Object.assign(out[k], o[k]); else out[k] = o[k]; } return out; },
  part(space, id) { return PARTS[space].find((p) => p.id === id); },
  get(sel, part, attr) { const a = Cat.part(sel._space, part).attrs.find((x) => x.id === attr); return a && a.key ? sel[a.key] : sel[part][attr]; },
  val(sel, space, part, a) { return a.key ? sel[a.key] : sel[part][a.id]; },
  set(sel, part, a, v) { if (a.key) sel[a.key] = v; else sel[part][a.id] = v; },
  optName(a, v) { if (a.type === 'fin') { const f = FIN[v.split('~')[0]]; return f ? f.n : v; } const o = a.opts.find((x) => x.id === v); return o ? o.n : v; },
  optDesc(a, v) { if (a.type === 'fin') { const f = FIN[v.split('~')[0]]; return f ? f.d : ''; } const o = a.opts.find((x) => x.id === v); return o ? o.d : ''; },
  // material key for a slot ("@name") from the selection
  slot(space, s, name) {
    const tile = (p) => p.tile === 'slab' ? s.counter.material + '~wall' : p.tile + '~' + p.shape + '~' + p.layout + '~' + p.grout;
    if (space === 'kitchen') switch (name) {
      case 'cabinets': return s.cabinets.finish; case 'island': return s.island.finish; case 'counter': return s.counter.material; case 'backsplash': return tile(s.backsplash);
      case 'floor': return FIN[s.floor.material].t === 'tile' ? s.floor.material + '~' + (s.floor.pattern === 'herring' ? 'paver~herring' : 'big~stack') + '~gray' : s.floor.material + '~' + s.floor.pattern;
      case 'wall': return s.wall.color; case 'accent': return s.wall.accent === 'none' ? s.wall.color : s.wall.accent; case 'hardware': return s.cabinets.metal; case 'faucet': return s.faucet.finish; case 'appl': return s.appl; case 'lights': return s.lights.finish;
    }
    if (space === 'bath') switch (name) {
      case 'vanity': return s.vanity.finish; case 'top': return s.top.material; case 'walltile': return s.walltile.tile + '~' + s.walltile.shape + '~' + s.walltile.layout + '~' + s.walltile.grout; case 'floor': return s.floor.tile + '~' + s.floor.shape + '~' + s.floor.layout + '~' + s.floor.grout;
      case 'wall': return s.wall.color; case 'accent': return s.wall.accent === 'none' ? s.wall.color : s.wall.accent; case 'hardware': return s.vanity.metal; case 'faucet': return s.faucet.finish; case 'tub': return s.tub.finish; case 'mirror': return s.mirror.frame; case 'lights': return s.lights.finish;
    }
    if (space === 'outdoor') switch (name) {
      case 'patio': return s.patio.material; case 'timber': return s.timber.finish; case 'ceiling': return s.ceiling.finish; case 'stone': return s.fireplace.stone; case 'obase': return s.okitchen.base; case 'ocounter': return s.okitchen.counter; case 'pool': return s.pool.finish; case 'coping': return s.pool.coping;
      case 'fabric': return s.furniture.fabric; case 'frame': return s.furniture.frame; case 'siding': return s.house.type === 'brick' ? 'st_brick' : s.house.siding + '~' + s.house.type; case 'doorc': return s.house.doorc; case 'bar': return s.mancave.bar;
    }
    if (name === 'trim') return { white: 'x_white', black: 'x_dark', wood: 'w_oak' }[s.wall ? s.wall.trim : 'white'];
    return 'x_white';
  }
};
