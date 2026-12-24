/* designprice-rows.js — patch DESIGNPRICE (owner 12/24): the ROWS of the budget price sheet. One row = a type of work or material (never a color or a
   product); Good / Better / Best = the three levels of it, in plain words, with the size where the size changes the price. NO PRICE IS IN THIS FILE (it
   is public): prices live in the CRM's staff-only store. A row id is permanent: prices, designs and docs/DESIGN-PRICING.md point at it. The table in the
   doc is made from this list (tools/build_designprice_doc.mjs).   id | big ticket first (*) | name | unit | Good | Better | Best | note */
(function (root, make) { var m = make(); if (typeof module === 'object' && module.exports) module.exports = m; if (root) root.GCDesignRows = m; })(typeof window !== 'undefined' ? window : null, function () {
'use strict';
var ROOMS = [['kitchen', 'Kitchen'], ['floors', 'Floors, walls and ceilings'], ['bath', 'Bath'], ['lighting', 'Lighting'], ['outdoor', 'Outdoor'], ['garage', 'Garage'], ['attic', 'Attic'], ['project', 'Whole project']];
var T = {
kitchen: `
k.base|*|Base cabinets|lin ft|Stock cabinets, painted, shaker or flat slab doors|Semi-custom: slim shaker, raised panel or beadboard doors, or oak, maple or hickory|Custom: walnut, cherry, teak or white oak, or reeded fronts|Boxes, drawers and setting. No tops or hardware.
k.wall|*|Wall cabinets|lin ft|Stock cabinets, painted, 30 inches tall|Semi-custom doors or oak, maple, hickory, 36 to 42 inches tall|Custom wood, up to the ceiling, or glass fronts with lights inside|
k.isl|*|Island cabinets|lin ft|Stock cabinets with a plain back panel|Semi-custom, finished back and ends, room for stools|Custom wood, furniture-style ends, posts or fluted panels|Measured along the island. The top is in Countertops.
k.top|*|Countertops|sq ft|Laminate, butcher block, plain white quartz or basic granite|Veined quartz, most granite, concrete or terrazzo|Marble, quartzite, soapstone, travertine or bold-veined slabs|Template, cutouts and setting. Waterfall ends count as more square feet.
k.splash|*|Backsplash tile|sq ft|White or solid ceramic subway, plain porcelain|Handmade look, glass, terracotta, slate, patterns or mosaics|Marble or stone, or one slab matching the countertop|
k.range|*|Range and oven|set|Freestanding range, 30 inches|Cooktop with a wall oven|Pro-style range, 36 inches or wider, or a cooktop with double ovens|
k.fridge|*|Refrigerator|each|French door, side by side or top freezer|Counter-depth French door|Built-in behind cabinet panels, or tall columns|
k.tall||Pantry and tall cabinets|each|Stock pantry cabinet, 7 feet tall|Oven tower or pantry with pull-outs|Custom floor-to-ceiling pantry, or panels around the refrigerator|
k.shelf||Open shelves|lin ft|Painted shelves|Solid wood shelves|Thick hardwood shelves with hidden brackets|Per foot of shelf.
k.hw||Cabinet hardware|lin ft|Round knobs or slim bar pulls|Cup pulls or edge pulls|Solid brass, leather or oversized pulls|Per foot of cabinets, set.
k.trim||Crown, light rail and finishing pieces|lin ft|Small crown|Crown and light rail|Stacked crown, toe-kick and end details|
k.edge||Countertop edge upgrade|lin ft|Rounded or beveled edge|Thick, built-up mitered edge|Ogee or a full thick edge all around|The plain square edge is already in Countertops.
k.hood||Range hood|each|Hidden insert or under-cabinet hood|Steel chimney hood|Wood-wrapped or plaster hood|
k.sink||Kitchen sink|each|Steel undermount, one bowl|Steel undermount with two bowls, or steel apron front|White fireclay farmhouse apron|
k.faucet||Kitchen faucet|each|High arc, one handle|Pro spring or modern square|Bridge faucet, or with a pot filler|
k.dw||Dishwasher|each|24 inches, standard front|24 inches, quiet, stainless or black stainless|Hidden behind a cabinet panel|
k.micro||Microwave|each|Over the range|Built-in with trim|Drawer under the counter|
k.wine||Under-counter cooler|each|15-inch wine or drink fridge|24-inch wine or drink fridge|Tall wine column, or panel-front drawers|`,
floors: `
f.wood|*|Wood floor|sq ft|Engineered or natural oak planks|White oak, hickory, or gray, bleached or espresso stain|Walnut, herringbone or reclaimed wood|
f.plank|*|Vinyl or laminate planks|sq ft|Laminate|Waterproof vinyl plank|Thick, wide vinyl plank with cork back|
f.tile|*|Floor tile|sq ft|Ceramic or porcelain, plain or concrete look|Slate, terracotta, large tile, hexagon or patterns|Marble, travertine, terrazzo or stone mosaics|Backer, mortar and grout. Kitchens, baths and entries.
f.carpet||Carpet|sq ft|Builder grade with pad|Plush or textured|Wool-look or patterned loop|
f.paint||Wall paint|sq ft|One wall color|Wall color with an accent wall and trim|Premium washable paint on walls, ceiling and trim|Per square foot of wall.
f.panel||Wall panels and wallpaper|sq ft|Beadboard|Shiplap or board and batten|Wallpaper, wood slats or full paneling|
f.ceil||Feature ceiling|sq ft|Beadboard or painted planks|Tongue and groove wood|Wood beams or a coffered ceiling|A plain smooth ceiling is not a line.
f.base||Baseboard and door trim|lin ft|Simple painted, 3 inches|Tall painted, 5 inches or more|Stained wood or detailed craftsman trim|
f.door||Inside doors|each|Hollow painted panel door|Solid door|Real wood, French or barn door|`,
bath: `
b.van|*|Vanity cabinet|lin ft|Classic cabinet or open console, painted|Floating, or oak and other stained wood|Furniture style, or walnut and other custom wood|No top, sink or faucet.
b.top|*|Vanity top|sq ft|White quartz, basic granite or a molded top|Veined quartz, most granite, concrete or terrazzo|Marble, quartzite, soapstone or travertine|
b.tub|*|Bathtub|each|Built-in tub, 60 inches, white|Freestanding oval or rectangle|Clawfoot, stone, black or copper tub, or a jetted tub|Drain and setting. Tile is in Wall and shower tile.
b.base|*|Shower base and waterproofing|each|Ready-made white base|Tiled floor with a waterproof pan|Curbless tiled floor with a long drain|About 3 by 5 feet.
b.wtile|*|Wall and shower tile|sq ft|Ceramic subway or plain porcelain|Handmade look, glass, terracotta, slate or patterns|Marble, travertine or large slabs|Backer, waterproofing and grout.
b.glass|*|Shower glass|set|Slim framed door, or a curtain rod|Semi-frameless, black grid or frosted glass|Frameless, reeded or extra-clear glass|
b.trim||Shower head and valve|set|Wall head|Slide bar with hand shower|Ceiling rain head plus hand shower|With the valve in the wall.
b.fill||Tub faucet|each|Wall or deck spout|Deck-mounted with hand shower|Floor-standing or vintage style|Freestanding tubs only.
b.niche||Shower niche or bench|each|One tiled niche|Wide niche with a stone shelf|Built-in tiled bench|
b.sink||Bath sink|each|Oval undermount or drop-in|Vessel bowl|Long trough or stone bowl|
b.faucet||Bath faucet|each|Single lever|Widespread or tall modern|Wall-mounted|
b.wc||Toilet|each|Two-piece|One-piece, smooth sides, comfort height|Wall-hung or smart toilet|
b.mirror||Mirror|each|Plain or framed rectangle|Round, arched or pill shape|Full width, lighted, or a medicine cabinet|
b.acc||Towel bars and accessories|set|Basic set|Matching finish set|Solid brass, or a heated towel rail|
b.fan||Bath fan|each|Quiet fan|Fan with a light|Fan with a light and heat or humidity control|`,
lighting: `
l.pend|*|Hanging lights and pendants|each|Metal dome or glass globe|Woven shade or drum|Lantern, long linear bar or chandelier|
l.land|*|Yard lighting set|set|About 6 path lights|About 10: path lights plus uplights on trees and the house|About 16 or more: path, up, step and post lights with a controller|One yard, with power supply and wire.
l.string|*|String lights over a patio|set|About 25 feet, hung from the house|About 50 feet, hung on posts|About 100 feet of heavy bulbs on cable, posts set in the ground|
l.tall||Tall pathway or post light, about 6 feet|each|Black post light|Bronze or lantern style|Large lantern or gas-look light|
l.path||Low path light, under 2 feet|each|Small black light|Brass or bronze|Large hat or decorative light|Use the yard set for a whole yard.
l.up||Uplight for a tree or wall|each|One small spot|Brass or bronze spot|Wide wall-wash or color-changing light|
l.step||Step light|each|Surface light|Light set into the step|Lighted strip under each tread|
l.lantern||Wall lantern|each|Simple black, under 12 inches|Larger, 12 to 18 inches, seeded glass|Over 18 inches, or gas look|
l.van||Bath vanity lights|each|Bar light over the mirror|Glass or tube sconces|Small pendants beside the mirror|
l.can||Recessed lights|each|Basic, 6 inches|Slim, 4 inches, dimmable|Smart or color-changing|Inside or on a porch.
l.under||Under-cabinet lights|lin ft|Plug-in strips|Wired strips with a dimmer|Built-in channel, toe-kick and in-cabinet lights|
l.fan||Ceiling fan|each|White or black, about 52 inches|Wood blades with a light, about 60 inches|Large outdoor fan, 72 inches or more|`,
outdoor: `
o.cover|*|Covered porch or pavilion|sq ft|Shed or flat roof, painted posts|Gable or hip roof, cedar or fir posts|Heavy timber frame with trusses|Posts, beams, roof and footings. Ceiling boards are their own row.
o.perg|*|Pergola|sq ft|Treated or painted wood|Cedar or stained beams|Heavy timber or an opening louvered roof|
o.patio|*|Patio|sq ft|Broom-finish concrete|Stamped concrete, concrete pavers or brick|Bluestone, flagstone, travertine or large porcelain|
o.deck|*|Deck|sq ft|Treated wood|Cedar or composite|Premium composite or ipe hardwood|Framing and footings. Rails and steps are their own rows.
o.kit|*|Outdoor kitchen base|lin ft|Stucco or painted brick|Stacked stone or red brick|Natural stone, with steel or teak doors|No top and no appliances.
o.grill|*|Grill or main cooker|each|30-inch gas, charcoal or a griddle|36-inch gas, kamado or smoker|42-inch gas, pizza oven or teppan|
o.fire|*|Outdoor fireplace|each|Small fireplace, about 5 feet tall|Classic hearth with wood boxes, or a long modern gas flame|Full-height stone with a chimney|
o.pit|*|Fire pit|each|Round block or stone, wood burning, about 4 feet|Square stone with gas|Gas fire table or a pair of bowls|
o.pool|*|Pool|sq ft|White plaster, plain rectangle|Colored or pebble finish, sun shelf and steps|Pebble finish, raised walls or a natural shape|Per square foot of water, with equipment.
o.spa||Spa or water feature|each|Pair of water bowls|Falling-water wall|Raised spa or rock waterfall|
o.cop||Pool edge|lin ft|Concrete|Travertine or brick|Bluestone or limestone|
o.ceil||Porch ceiling boards|sq ft|White or painted boards|Pine or fir, stained|Cedar, oak or walnut|
o.screen||Screens and glass sides|sq ft|Screens|Screens over a low wall, with a door|Glass panels|
o.ktop||Outdoor countertop|sq ft|Concrete|Granite or porcelain slab|Soapstone, limestone or leathered granite|
o.kx||Side burner, sink, drawers|each|Steel doors, drawers or trash pull-out|Side burner or sink|Power burner, warming drawer or ice maker|
o.cold||Outdoor fridge|each|Steel-door fridge, 24 inches|Glass-door or drawer fridge|Beer tap or wine cooler|
o.stone||Stone or brick facing|sq ft|Stucco or thin brick|Stacked ledgestone|Fieldstone, river rock or cut limestone|Fireplaces, chimneys, post bases.
o.rail||Deck and porch rail|lin ft|Wood, 36 inches tall|Black iron|Cable or glass|
o.steps||Steps|lin ft|Wood or concrete|Brick or pavers|Stone treads|Per foot of step.
o.wall||Seat wall or garden wall, up to 2 feet|lin ft|Block|Stucco or brick|Natural stone|Taller walls hold back soil and are priced by hand.
o.fence||Fence, 6 feet tall|lin ft|Wood boards or chain link|Vinyl or flat wood slats|Black iron or aluminum|
o.ground||Gravel or turf|sq ft|Pea gravel|Packed stone fines|Artificial grass|
o.shrub||Shrubs and flowers|each|Flowers and grasses|Small shrubs|Large shrubs, 3 feet or more|
o.tree||Trees and boulders|each|Young tree, about 6 feet|About 10 feet, or a boulder|12 feet or more|
o.door||Patio door|each|Single glass door|French doors, about 6 feet wide|Wide sliding glass wall, 9 feet or more|
o.tv||Outdoor TV and sound|each|55 inches or smaller|65 to 75 inches|85 inches or larger, or a video wall|
o.furn||Outdoor furniture|set|Dining table and chairs|Sofa and chairs|Both, or a large sectional|Only when we are buying it for them.`,
garage: `
g.floor|*|Garage floor|sq ft|Sealed concrete|Flake epoxy|Metallic epoxy or tile|
g.door2|*|Garage door, two cars, 16 feet wide|each|Raised panel, steel|Carriage style|Glass and aluminum, or a flush wood look|
g.door1|*|Garage door, one car, 8 to 10 feet wide|each|Raised panel, steel|Carriage style|Glass and aluminum, or a flush wood look|
g.bar|*|Bar, about 8 feet|each|Bar counter|Bar counter with a wood or stone front|Full bar: back bar, lit shelves, sink and stools|
g.cab||Garage storage|lin ft|Shelves|Wall and base cabinets|Full cabinet wall with a workbench|
g.game||Games|each|Darts, cornhole or hoop|Foosball, poker table or arcade|Pool table or shuffleboard|Only when we are buying it for them.
g.wall||Finish walls and ceiling|sq ft|Drywall, taped and painted|Insulated drywall, painted|Insulated, with wood or metal panels|`,
attic: `
a.room|*|Finish an attic room|sq ft|Insulation, drywall and paint|Plus knee-wall storage and better trim|Plus wood ceiling and built-ins|Per square foot of floor. Flooring, lights and doors are their own rows.
a.stair|*|Stairs to the attic|each|Pull-down ladder|Closed staircase, carpeted|Open staircase, wood treads and iron rail|
a.bath|*|Water and drain lines for a new attic bath|each|Right above a bath or kitchen|Short run across the floor|Long run, or with a pump|Fixtures and tile are in Bath.
a.joist||Strengthen the attic floor|sq ft|Subfloor over good joists|Double up the joists|New floor joists or a beam|
a.light||Attic window|each|New end-wall window|Roof skylight|Dormer with a window|
a.hvac||Heat and air|each|Extend the ducts|One-zone mini split|Two or more zones, or a new unit|Also for garages and porches made into rooms.
a.store||Closets and storage|each|Knee-wall door|Closet with shelves|Built-in drawers and shelves|`,
project: `
p.demo||Tear-out and haul-away, one room|each|Fixtures and cabinets only|Full room down to the drywall|Down to the studs|
p.plumb||Move or add plumbing, one room|each|Same spots, new valves|Move one or two fixtures|New layout|
p.elec||Move or add wiring, one room|each|Same spots, new devices|New lights and a few circuits|New layout or a panel upgrade|
p.care||Permits, protection and cleanup, one job|each|Cleanup and floor protection|Plus a permit|Plus drawings or an engineer|`
};
var ROWS = []; ROOMS.forEach(function (r) { T[r[0]].trim().split('\n').forEach(function (l) { var a = l.split('|'); ROWS.push({ id: a[0], room: r[0], big: a[1] === '*', n: a[2], unit: a[3], lv: { g: a[4], b: a[5], x: a[6] }, note: a[7] || '' }); }); });
var BY = {}; ROWS.forEach(function (r) { BY[r.id] = r; });
return { ROOMS: ROOMS, ROWS: ROWS, BY: BY, LEVELS: [['g', 'Good'], ['b', 'Better'], ['x', 'Best']], UNITS: ['each', 'sq ft', 'lin ft', 'set'] };
});
