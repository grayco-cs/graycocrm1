/* ============================================================================
   GrayCo — THE CHOICES CATALOG (patch STOREPRICES).   /choices-catalog.js   → window.GCChoices / require('choices-catalog.js')

   Every finish / material choice GrayCo offers: category → product line → option. Pure (no I/O); the same file runs in the CRM
   page, in netlify/functions/_lib/storeprices.js and in any other reader (plan-builder Choices on claude/pbeasy, customer portal
   selections on claude/portalchoices).

   ── READ IT (the two shapes) ────────────────────────────────────────────────────────────────────────────────────────────────
     var C = GCChoices.catalog(edits)                 the merged catalog: built-in lines + gc_kv "gc_choice_catalog" (admin edits,
                                                      lines added from a link; archived lines / options left out)
     GCChoices.customer(C, category?)                 CUSTOMER-FACING — NO PRICE FIELDS AT ALL:
        [{ key, label, lines: [{ id, maker, name, kind, tier, url, options: [{ id, name, color, finish, hex, number, image, spec, url, model }] }] }]
     GCChoices.staff(C, prices, category?)            STAFF ONLY — the same, every option also has
        price: { price, source, date, tag ('HD 12/1'), from: 'store'|'quote'|'receipt' } | null,
        priceNeeded: '' | 'price from supplier' | 'account needed' | 'add a link' | 'custom quote needed',
        msrp: { price, date, tag ('MSRP (Delta) 12/1') } | null   (a list price, never a buy price)
        prices = gc_kv "gc_store_prices" (the doc netlify/functions/_lib/storeprices.js writes); an option's prices live under the
        item id "ch:<option id>"; a Delta / any model # also borrows a buy price from another item with the same model #.
     GCChoices.priceSkus(C, prices, lineId, finish, [{ sku, qty }])   cabinets: prices a list of box SKUs for a door style + finish
        → { rows: [{ sku, qty, each, ext, tag, priceNeeded }], total (priced rows only), complete, missing: [skus] }
        A SKU with no real price is "price needed" — never estimated. Cabinet prices live under "cab:<line>:<finish>:<SKU>"
        (or "cab:<line>:*:<SKU>" when every finish costs the same).
   Categories: GCChoices.CATEGORIES ([{ key, label, kinds }]).  Tiers: Budget / Mid / High-end.
   NEVER INVENTED: built-in lines are product lines / color names as published by the manufacturer (the line's url is the source —
   check the current list there); no built-in price anywhere. Lighting and plumbing start EMPTY: staff "Add from a link" (a real
   product page read on the server: name, image, specs, price + source + date). Sherwin-Williams colors: /choices-sw-colors.json
   (name + hex from the MIT-licensed npm package "sherwin-williams" 1.0.4, github.com/glamp/sherwin-williams; SW number / family are
   filled from Sherwin-Williams' own color page when staff look a number up).
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }

var TIERS = ['Budget', 'Mid', 'High-end'];
var CATEGORIES = [
  { key: 'paint', label: 'Paint colors', kinds: ['Interior', 'Exterior', 'Trim / cabinet enamel'] },
  { key: 'tile', label: 'Tile', kinds: ['Porcelain', 'Ceramic', 'Natural stone', 'Mosaic', 'Grout'] },
  { key: 'flooring', label: 'Flooring', kinds: ['LVP / vinyl', 'Laminate', 'Hardwood', 'Engineered wood', 'Carpet', 'Sheet vinyl / VCT'] },
  { key: 'countertops', label: 'Countertops', kinds: ['Quartz', 'Granite', 'Laminate', 'Solid surface', 'Butcher block'] },
  { key: 'cabinets', label: 'Cabinets', kinds: ['RTA', 'Assembled', 'Custom (shop quote)'] },
  { key: 'hardware', label: 'Cabinet hardware', kinds: ['Pulls', 'Knobs', 'Hinges'] },
  { key: 'plumbing', label: 'Plumbing fixtures', kinds: ['Toilets', 'Vanity sinks / lavs', 'Kitchen sinks', 'Faucets — kitchen', 'Faucets — bath', 'Shower valves / trim',
    'Shower systems', 'Tubs / whirlpools', 'Shower bases / pans', 'Tub / shower surrounds', 'Water heaters — tank', 'Water heaters — tankless', 'Disposals',
    'Bar / utility sinks', 'Commercial — flush valves', 'Commercial — urinals', 'Commercial — ADA lavs', 'Commercial — mop sinks', 'Commercial — drinking fountains'] },
  { key: 'lighting', label: 'Lighting', kinds: ['Recessed / can & wafer', 'Flush / semi-flush', 'Pendants', 'Chandeliers', 'Vanity / bath bars', 'Sconces', 'Under-cabinet',
    'Ceiling fans with light', 'Exterior wall / post / flood', 'Landscape', 'Track', 'LED strip', 'Commercial troffers / high-bays', 'Exit / emergency'] },
  { key: 'doors_trim', label: 'Doors & trim', kinds: ['Interior doors', 'Exterior doors', 'Base / casing', 'Door hardware'] },
  { key: 'roofing', label: 'Roofing', kinds: ['Asphalt — architectural', 'Asphalt — 3-tab', 'Metal — standing seam', 'Metal — exposed fastener', 'TPO', 'EPDM', 'Modified bitumen', 'Tile', 'Slate / synthetic slate'] },
  { key: 'siding', label: 'Siding', kinds: ['Vinyl', 'Fiber cement', 'Engineered wood (LP SmartSide)', 'Metal', 'Stone / brick veneer', 'Stucco / EIFS'] },
  { key: 'gutters', label: 'Gutters', kinds: ['Aluminum seamless', 'Copper', 'Steel', 'Guards'] },
  { key: 'windows', label: 'Windows', kinds: ['Vinyl', 'Fiberglass', 'Wood / clad', 'Aluminum'] }
];
var CAT = {}; CATEGORIES.forEach(function(c){ CAT[c.key] = c; });

/* opts: 'Name' or ['Name', '#hex'] — names exactly as the manufacturer lists them */
function L(cat, kind, maker, name, url, source, opts, extra){
  var id = slug(maker + ' ' + name);
  var o = { id: id, cat: cat, kind: kind, maker: maker, name: name, url: url, source: source || '', tier: '', options: arr(opts).map(function(x){
    var n = Array.isArray(x) ? x[0] : x; return { id: id + '--' + slug(n), name: n, color: n, hex: Array.isArray(x) ? s(x[1]) : '' }; }) };
  return extra ? Object.assign(o, extra) : o;
}
var BUILTIN = [
  /* roofing */
  L('roofing', 'Asphalt — architectural', 'GAF', 'Timberline HDZ', 'https://www.gaf.com/en-us/roofing-products/residential-roofing-products/shingles/timberline/established-styles/timberline-hdz', 'gaf',
    ['Charcoal', 'Weathered Wood', 'Pewter Gray', 'Barkwood', 'Hickory', 'Shakewood', 'Slate', 'Hunter Green', 'Mission Brown', 'Oyster Gray', 'Fox Hollow Gray', 'Driftwood']),
  L('roofing', 'Asphalt — 3-tab', 'GAF', 'Royal Sovereign', 'https://www.gaf.com/en-us/roofing-products/residential-roofing-products/shingles', 'gaf', []),
  L('roofing', 'Asphalt — architectural', 'Owens Corning', 'TruDefinition Duration', 'https://www.owenscorning.com/en-us/roofing/shingles/trudefinition-duration', 'owenscorning',
    ['Onyx Black', 'Estate Gray', 'Driftwood', 'Brownwood', 'Teak', 'Desert Tan', 'Sierra Gray', 'Quarry Gray', 'Amber', 'Harbor Blue']),
  L('roofing', 'Asphalt — 3-tab', 'Owens Corning', 'Supreme', 'https://www.owenscorning.com/en-us/roofing/shingles', 'owenscorning', []),
  L('roofing', 'Asphalt — architectural', 'CertainTeed', 'Landmark', 'https://www.certainteed.com/residential-roofing/products/landmark', 'certainteed',
    ['Moire Black', 'Burnt Sienna', 'Colonial Slate', 'Driftwood', 'Georgetown Gray', 'Heather Blend', 'Hunter Green', 'Pewter', 'Resawn Shake', 'Silver Birch', 'Weathered Wood']),
  L('roofing', 'Metal — standing seam', 'Various', 'Standing seam (24 ga / 26 ga, mechanically seamed or snap-lock)', '', '', []),
  L('roofing', 'Metal — exposed fastener', 'Various', 'Exposed fastener (R-panel / PBR, 26 / 29 ga)', '', '', []),
  L('roofing', 'TPO', 'GAF', 'EverGuard TPO', 'https://www.gaf.com/en-us/roofing-products/commercial-roofing-products/single-ply-roofing', 'gaf', ['White', 'Tan', 'Gray']),
  L('roofing', 'EPDM', 'Various', 'EPDM 45 / 60 mil (fully adhered or ballasted)', '', '', ['Black', 'White']),
  L('roofing', 'Modified bitumen', 'Various', 'SBS / APP modified bitumen', '', '', []),
  L('roofing', 'Tile', 'Various', 'Concrete / clay roof tile', '', '', []),
  L('roofing', 'Slate / synthetic slate', 'Various', 'Natural slate / synthetic slate', '', '', []),
  /* siding */
  L('siding', 'Fiber cement', 'James Hardie', 'HardiePlank lap siding — ColorPlus', 'https://www.jameshardie.com/products/hardieplank-lap-siding', 'hardie',
    ['Arctic White', 'Iron Gray', 'Evening Blue', 'Navajo Beige', 'Aged Pewter', 'Monterey Taupe', 'Cobble Stone', 'Pearl Gray', 'Light Mist', 'Khaki Brown', 'Timber Bark', 'Night Gray', 'Boothbay Blue', 'Mountain Sage', 'Countrylane Red']),
  L('siding', 'Fiber cement', 'James Hardie', 'HardiePanel vertical / HardieShingle / HardieTrim', 'https://www.jameshardie.com/products', 'hardie', []),
  L('siding', 'Engineered wood (LP SmartSide)', 'LP Building Solutions', 'LP SmartSide lap / panel / trim (primed or ExpertFinish)', 'https://lpcorp.com/products/exterior-siding', 'lp', []),
  L('siding', 'Vinyl', 'CertainTeed', 'Monogram / Mainstreet vinyl siding', 'https://www.certainteed.com/siding', 'certainteed', []),
  L('siding', 'Metal', 'Various', 'Steel / aluminum lap and board-and-batten', '', '', []),
  L('siding', 'Stone / brick veneer', 'Various', 'Manufactured stone / thin brick veneer', '', '', []),
  L('siding', 'Stucco / EIFS', 'Various', 'Three-coat stucco / EIFS', '', '', []),
  /* ceilings / drywall makers (catalog) */
  L('doors_trim', 'Interior doors', 'Various', 'Interior doors (hollow core / solid core, slab or pre-hung)', '', '', []),
  /* paint: the Sherwin-Williams library is a separate file (loaded when the colors are opened) */
  L('paint', 'Interior', 'Sherwin-Williams', 'Sherwin-Williams color library', 'https://www.sherwin-williams.com/en-us/color', 'sherwin', [], { colorFile: 'choices-sw-colors.json' }),
  /* cabinets: lines come from links (Lily Ann / any RTA store) and shop quotes */
  L('cabinets', 'Custom (shop quote)', 'Cabinet shop', 'Custom cabinets — shop quote', '', 'quote', [], { custom: true })
];

/* ── the merge: built-in + admin edits (gc_kv gc_choice_catalog = { lines: [line…], archived: { id: true }, colors: { SW7005: {…} } }) ── */
function normOption(o, lineId){
  o = o || {}; var n = s(o.name).slice(0, 120); if (!n) return null;
  return { id: s(o.id) || lineId + '--' + slug(n), name: n, color: s(o.color || '').slice(0, 80), finish: s(o.finish).slice(0, 80), hex: /^#?[0-9a-f]{6}$/i.test(s(o.hex)) ? '#' + s(o.hex).replace('#', '').toUpperCase() : '',
    number: s(o.number).slice(0, 20), image: /^https:\/\//i.test(s(o.image)) ? s(o.image).slice(0, 500) : '', spec: s(o.spec).slice(0, 400), url: /^https:\/\//i.test(s(o.url)) ? s(o.url).slice(0, 500) : '',
    model: s(o.model).slice(0, 60), sku: s(o.sku).slice(0, 40), archived: o.archived === true };
}
function normLine(l){
  l = l || {}; var name = s(l.name).slice(0, 160); if (!name || !CAT[s(l.cat)]) return null;
  var id = s(l.id) || slug(s(l.maker) + ' ' + name);
  return { id: id, cat: s(l.cat), kind: s(l.kind).slice(0, 60), maker: s(l.maker).slice(0, 80), name: name, url: /^https:\/\//i.test(s(l.url)) ? s(l.url).slice(0, 500) : '',
    source: s(l.source).slice(0, 30), tier: TIERS.indexOf(s(l.tier)) >= 0 ? s(l.tier) : '', custom: l.custom === true, colorFile: s(l.colorFile), skus: arr(l.skus).map(function(x){ return s(x).toUpperCase().slice(0, 20); }).filter(Boolean),
    options: arr(l.options).map(function(o){ return normOption(o, id); }).filter(Boolean), archived: l.archived === true, addedBy: s(l.addedBy), addedAt: s(l.addedAt) };
}
function catalog(edits){
  edits = edits && typeof edits === 'object' ? edits : {};
  var byId = {}, order = [];
  BUILTIN.forEach(function(l){ var n = normLine(l); byId[n.id] = n; order.push(n.id); });
  arr(edits.lines).forEach(function(l){
    var n = normLine(l); if (!n) return;
    if (byId[n.id]) { var b = byId[n.id]; var opts = {}; b.options.forEach(function(o){ opts[o.id] = o; }); n.options.forEach(function(o){ opts[o.id] = Object.assign({}, opts[o.id] || {}, o); });
      byId[n.id] = Object.assign({}, b, n, { options: Object.keys(opts).map(function(k){ return opts[k]; }), colorFile: n.colorFile || b.colorFile, skus: n.skus.length ? n.skus : b.skus }); }
    else { byId[n.id] = n; order.push(n.id); }
  });
  var arch = edits.archived && typeof edits.archived === 'object' ? edits.archived : {};
  var lines = order.map(function(id){ return byId[id]; }).filter(function(l){ return l && !l.archived && !arch[l.id]; })
    .map(function(l){ return Object.assign({}, l, { options: l.options.filter(function(o){ return !o.archived && !arch[o.id]; }) }); });
  return { v: 1, lines: lines, colors: edits.colors && typeof edits.colors === 'object' ? edits.colors : {} };
}
function byCat(C, cat){
  return CATEGORIES.filter(function(c){ return !cat || c.key === cat; }).map(function(c){
    return { key: c.key, label: c.label, kinds: c.kinds.slice(), lines: arr(C && C.lines).filter(function(l){ return l.cat === c.key; }) };
  });
}
var PUBLIC_OPT = ['id', 'name', 'color', 'finish', 'hex', 'number', 'image', 'spec', 'url', 'model'];
/* CUSTOMER-FACING: no price, cost, msrp, quote, supplier account or staff field — built field by field from a whitelist */
function customer(C, cat){
  return byCat(C, cat).map(function(c){
    return { key: c.key, label: c.label, lines: c.lines.map(function(l){
      return { id: l.id, maker: l.maker, name: l.name, kind: l.kind, tier: l.tier, url: l.url,
        options: l.options.map(function(o){ var x = {}; PUBLIC_OPT.forEach(function(k){ x[k] = o[k] || ''; }); return x; }) };
    }) };
  });
}
function SP(){ try { return root && root.GCStorePrices ? root.GCStorePrices : require('./storeprices-core.js'); } catch (e) { return null; } }
function itemsOf(prices){ return (prices && prices.items && typeof prices.items === 'object') ? prices.items : {}; }
function modelIndex(items){ var ix = {}; Object.keys(items).forEach(function(k){ var m = low(items[k] && items[k].model); if (m) (ix[m] = ix[m] || []).push(items[k]); }); return ix; }
function priceOf(item, more){
  var P = SP(); if (!P) return null;
  var cands = [item].concat(arr(more)).filter(Boolean), bestE = null;
  cands.forEach(function(it){ var e = P.best(it); if (e && (!bestE || e.date > bestE.date)) bestE = e; });
  return bestE ? { price: bestE.price, source: bestE.key === 'quote' ? 'quote' : bestE.key, date: bestE.date, tag: bestE.tag, from: bestE.key === 'quote' ? 'quote' : 'store' } : null;
}
function needWhy(line, item){
  var P = SP(), why = 'add a link';
  if (line.custom) return 'custom quote needed';
  var st = item && item.prices ? Object.keys(item.prices).map(function(k){ return item.prices[k] && item.prices[k].status; }) : [];
  if (st.indexOf('login') >= 0) return 'account needed';
  var src = P && P.source(line.source);
  if (src && src.kind === 'catalog') return 'price from supplier';
  return why;
}
/* STAFF ONLY: the customer shape + price / msrp / priceNeeded */
function staff(C, prices, cat){
  var items = itemsOf(prices), mx = modelIndex(items), P = SP();
  return byCat(C, cat).map(function(c){
    return { key: c.key, label: c.label, kinds: c.kinds, lines: c.lines.map(function(l){
      return Object.assign({}, l, { options: l.options.map(function(o){
        var it = items['ch:' + o.id] || null, same = o.model ? (mx[low(o.model)] || []).filter(function(x){ return x !== it; }) : [];
        var pr = priceOf(it, same), ms = null;
        if (P) [it].concat(same).forEach(function(x){ var m = x && P.msrp(x); if (m && (!ms || m.date > ms.date)) ms = m; });
        return Object.assign({}, o, { price: pr, msrp: ms ? { price: ms.price, date: ms.date, tag: ms.tag } : null, priceNeeded: pr ? '' : needWhy(l, it) });
      }) });
    }) };
  });
}
/* cabinets: a list of box SKUs for one door style + finish → real prices only */
function priceSkus(C, prices, lineId, finish, list){
  var items = itemsOf(prices), line = arr(C && C.lines).filter(function(l){ return l.id === s(lineId); })[0] || null, fin = slug(finish || '*') || '*';
  var rows = [], total = 0, missing = [];
  arr(list).forEach(function(x){
    var sku = s(x && (x.sku || x)).toUpperCase().replace(/\s+/g, ''), qty = Math.max(1, Math.round(+(x && x.qty) || 1)); if (!sku) return;
    var it = items['cab:' + s(lineId) + ':' + fin + ':' + sku] || items['cab:' + s(lineId) + ':*:' + sku] || null;
    var pr = it ? priceOf(it) : null;
    if (pr) { var ext = Math.round(pr.price * qty * 100) / 100; total += ext; rows.push({ sku: sku, qty: qty, each: pr.price, ext: ext, tag: pr.tag, date: pr.date, priceNeeded: '' }); }
    else { missing.push(sku); rows.push({ sku: sku, qty: qty, each: null, ext: null, tag: '', priceNeeded: line && line.custom ? 'custom quote needed' : (it && needWhy(line || {}, it) === 'account needed' ? 'account needed' : 'price needed') }); }
  });
  return { line: line ? { id: line.id, name: line.name, maker: line.maker } : null, finish: s(finish), rows: rows, total: Math.round(total * 100) / 100, complete: !missing.length && rows.length > 0, missing: missing };
}
/* a Sherwin-Williams color record → the catalog option shape */
function swOption(rec){
  rec = rec || {}; var num = s(rec.colorNumber || rec.number).toUpperCase().replace(/\s+/g, '');
  var fam = arr(rec.colorFamilyNames).join(', ') || s(rec.family);
  return normOption({ id: 'sw-' + (num ? low(num) : slug(rec.name)), name: s(rec.name), color: s(rec.name), number: num, hex: s(rec.hex), spec: fam ? 'Family: ' + fam : '',
    url: s(rec.colorUrl) ? 'https://www.sherwin-williams.com' + s(rec.colorUrl) : '' }, 'sherwin-williams-sherwin-williams-color-library');
}

/* ── SUPPLIER ACCOUNTS to set up (owner 12/15: "Every supplier account I need to make, put it on the office to-do and admin to-do").
   No password is ever stored in the CRM. Steps: sign up with a GrayCo company e-mail → CRM → Products → 🏬 Supplier prices →
   Accounts → "Mark connected". If a supplier later gives a server-side API key, it goes in Netlify → Environment variables under
   the env name listed (named here, never set in code). Sign-up links are the supplier's own pro / trade pages (they may move them). */
var STEPS = function(env){ return ['Sign up with a GrayCo company e-mail (@grayco-cs.com), not a personal one.', 'In the CRM: Products → 🏬 Supplier prices → Accounts → Mark connected.',
  'No password goes in the CRM. If the supplier gives an API key for price feeds later, it goes in Netlify → Environment variables as ' + env + '.']; };
function A(key, supplier, url, unlocks, env, note){ return { key: key, supplier: supplier, url: url, unlocks: unlocks, env: env || '', steps: env ? STEPS(env) : [], note: note || '', needed: !!env }; }
var SUPPLIER_ACCOUNTS = [
  A('homedepot', 'Home Depot Pro (Pro Xtra)', 'https://www.homedepot.com/c/Pro_Xtra', 'Pro / volume pricing and purchase tracking — every category Home Depot sells', 'HOMEDEPOT_PRO_ACCOUNT'),
  A('lowes', "Lowe's Pro", 'https://www.lowes.com/l/shop/pro', 'Pro pricing and purchase history — every category Lowe\'s sells', 'LOWES_PRO_ACCOUNT'),
  A('ferguson', 'Ferguson (pro account)', 'https://www.ferguson.com/', 'Trade pricing — plumbing fixtures, water heaters, lighting', 'FERGUSON_PRO_ACCOUNT'),
  A('abc', 'ABC Supply (myABCsupply)', 'https://www.abcsupply.com/myabcsupply/', 'Account pricing — roofing, siding, gutters, windows', 'ABC_SUPPLY_ACCOUNT'),
  A('gms', 'GMS', 'https://www.gms.com/', 'Account pricing — drywall, ceilings, steel framing, insulation', 'GMS_ACCOUNT'),
  A('lw', 'L&W Supply', 'https://www.lwsupply.com/', 'Account pricing — drywall, ceilings, framing', 'LW_SUPPLY_ACCOUNT'),
  A('sherwin', 'Sherwin-Williams PRO+', 'https://www.sherwin-williams.com/en-us/pro', 'Contractor pricing — paint, primers, coatings, sundries', 'SW_PRO_ACCOUNT'),
  A('flooranddecor', 'Floor & Decor PRO', 'https://www.flooranddecor.com/pro', 'PRO pricing — tile, wood, laminate, LVP, stone, grout, setting materials', 'FLOORANDDECOR_PRO_ACCOUNT'),
  A('lilyann', 'Lily Ann Cabinets (contractor / wholesale)', 'https://www.lilyanncabinets.com/', 'Wholesale pricing — RTA and assembled cabinets', 'LILYANN_WHOLESALE_ACCOUNT'),
  A('lumens', 'Lumens Trade', 'https://www.lumens.com/trade', 'Trade pricing — mid / high-end lighting and fans', 'LUMENS_TRADE_ACCOUNT'),
  A('ylighting', 'YLighting Trade', 'https://www.ylighting.com/trade', 'Trade pricing — mid / high-end lighting', 'YLIGHTING_TRADE_ACCOUNT'),
  A('lampsplus', 'Lamps Plus Pro', 'https://www.lampsplus.com/', 'Pro pricing — budget / mid lighting and fans', 'LAMPSPLUS_PRO_ACCOUNT'),
  A('destination', 'Destination Lighting (trade)', 'https://www.destinationlighting.com/', 'Trade pricing — lighting', 'DESTINATION_TRADE_ACCOUNT'),
  A('bulbs1000', '1000Bulbs Business', 'https://www.1000bulbs.com/', 'Business pricing — commercial troffers, high-bays, exit / emergency, lamps', 'BULBS1000_BUSINESS_ACCOUNT'),
  A('delta', 'Delta Faucet', 'https://www.deltafaucet.com/', 'No buyer account — Delta shows MSRP only', '', 'Buy through Ferguson / Home Depot / Lowe\'s (match by model #).'),
  A('kohler', 'Kohler', 'https://www.kohler.com/', 'No buyer account — Kohler shows MSRP only', '', 'Buy through Ferguson / Home Depot / Lowe\'s (match by model #).'),
  A('moen', 'Moen', 'https://www.moen.com/', 'No buyer account — Moen shows MSRP only', '', 'Buy through Ferguson / Home Depot / Lowe\'s (match by model #).')
];
/* who gets the account to-dos: office and admin people, BY ROLE (never a name) */
function isOfficeOrAdminUser(u){
  if (!u || u.active === false || u.departed) return false;
  var r = low(u.role);
  return /^(admin|administrator|owner)\b/.test(r) || low(u.payType) === 'owner' || /^office/.test(r) || /^office@/.test(low(u.email));
}
/* the To-Do list (gc_office_tasks) after the account to-dos are brought up to date: one per account still needed (id SUPACCT_<key>),
   ticked by itself when the account is marked connected, re-opened if it is un-marked; never a duplicate; nothing deleted.
   accounts = gc_store_prices.accounts ({ <key>: { connected, by, at } }) */
function accountTodos(list, accounts, users, nowIso){
  list = arr(list).slice(); accounts = accounts && typeof accounts === 'object' ? accounts : {};
  var keys = [];
  arr(users).forEach(function(u){ if (isOfficeOrAdminUser(u)) { var k = low(u.email) || low(u.name); if (k && keys.indexOf(k) < 0) keys.push(k); } });
  var at = nowIso || new Date().toISOString(), changed = 0;
  SUPPLIER_ACCOUNTS.forEach(function(a){
    if (!a.needed) return;
    var id = 'SUPACCT_' + a.key, t = list.filter(function(x){ return x && x.id === id; })[0], on = !!(accounts[a.key] && accounts[a.key].connected);
    if (!t) {
      if (on) return;
      list.push({ id: id, kind: 'given', supplierAccount: a.key, label: '🏪 Supplier accounts to set up: ' + a.supplier, givenNote: a.unlocks + ' — ' + a.url, note: a.steps.join(' '),
        addedBy: 'GrayCo CRM', addedByEmail: '', addedAt: at, updatedAt: at, done: false, assignees: keys.slice(0, 12), assignee: 'the office and admins', personal: false, shared: false, self: false, prio: 'normal' });
      changed++; return;
    }
    if (on && !t.done) { t.done = true; t.autoDone = true; t.doneAt = at; t.doneBy = 'GrayCo CRM (account marked connected)'; t.updatedAt = at; changed++; }
    else if (!on && t.done && t.autoDone) { t.done = false; delete t.autoDone; t.doneAt = ''; t.doneBy = ''; t.updatedAt = at; changed++; }
  });
  return { list: list, changed: changed };
}

var API = { SUPPLIER_ACCOUNTS: SUPPLIER_ACCOUNTS, accountTodos: accountTodos, isOfficeOrAdminUser: isOfficeOrAdminUser, TIERS: TIERS, CATEGORIES: CATEGORIES, BUILTIN: BUILTIN, KEY: 'gc_choice_catalog', catalog: catalog, customer: customer, staff: staff, priceSkus: priceSkus,
  normLine: normLine, normOption: normOption, swOption: swOption, slug: slug };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root.GCChoices = API;
})(typeof window !== 'undefined' ? window : null);
