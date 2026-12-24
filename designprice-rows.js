/* designprice-rows.js — patch DESIGNPRICE (owner 12/24): the ROWS of the budget price sheet. A surface or an assembly = one row (never a color); a counted thing = one
   product, and every cabinet is its own product by kind and width; Good / Better / Best = the three levels of it, in plain words, with the size where the size changes the price. NO PRICE IS IN THIS FILE (it
   is public): prices live in the CRM's staff-only store. A row id is permanent: prices, designs and docs/DESIGN-PRICING.md point at it. The table in the
   doc is made from this list (tools/build_designprice_doc.mjs).   id | big ticket first (*) | name | unit | Good | Better | Best | note */
(function (root, make) { var m = make(); if (typeof module === 'object' && module.exports) module.exports = m; if (root) root.GCDesignRows = m; })(typeof window !== 'undefined' ? window : null, function () {
'use strict';
var ROOMS = [['kitchen', 'Kitchen'], ['floors', 'Floors, walls and ceilings'], ['bath', 'Bath'], ['lighting', 'Lighting'], ['outdoor', 'Outdoor'], ['garage', 'Garage'], ['attic', 'Attic'], ['project', 'Whole project']];
var T = {
kitchen: `
k.top|*|Countertops|sq ft|Laminate, butcher block, plain white quartz or basic granite|Veined quartz, most granite, concrete or terrazzo|Marble, quartzite, soapstone, travertine or bold-veined slabs|Template, cutouts and setting. Waterfall ends count as more square feet.
k.splash|*|Backsplash tile|sq ft|White or solid ceramic subway, plain porcelain|Handmade look, glass, terracotta, slate, patterns or mosaics|Marble or stone, or one slab matching the countertop|
k.range|*|Range, stove and oven in one|each|Electric or gas, 30 inches|Two ovens, induction or black stainless, 30 inches|Pro style, 36 inches or wider|
k.cook|*|Cooktop|each|Coil or smooth electric, 30 inches|Gas or induction, 30 to 36 inches|Pro style, or one with its own downdraft vent|Goes with a wall oven.
k.oven|*|Wall oven|each|One oven|Two ovens, or an oven with a microwave|Steam or speed oven, or a second specialty oven|
k.fridge|*|Refrigerator|each|French door, side by side or top freezer|Four-door or counter-depth French door|Built-in behind cabinet panels, or tall columns|
k.shelf||Open shelves|lin ft|Painted shelves|Solid wood shelves|Thick hardwood shelves with hidden brackets|Per foot of shelf.
k.hw||Cabinet handle|each|Round knobs or slim bar pulls|Cup pulls or edge pulls|Solid brass, leather or oversized pulls|One knob or pull, set. The design counts them.
k.edge||Countertop edge upgrade|lin ft|Rounded or beveled edge|Thick, built-up mitered edge|Ogee or a full thick edge all around|The plain square edge is already in Countertops.
k.hood||Range hood|each|Hidden insert or under-cabinet hood|Steel chimney hood|Wood-wrapped or plaster hood|
k.sink||Kitchen sink|each|Steel undermount or drop-in|Steel undermount with two bowls, steel apron front, or composite|Farmhouse apron in white fireclay or copper|
k.faucet||Kitchen faucet|each|High arc, one handle|Pro spring or modern square|Bridge faucet with a side spray|
k.dw||Dishwasher|each|24 inches, standard front|24 inches, black stainless, or two drawers|Hidden behind a cabinet panel|
k.micro||Microwave|each|Over the range|Built-in with trim|Drawer under the counter|
k.extra||Warming drawer, compactor or coffee maker|each|Trash compactor|Warming drawer|Built-in coffee maker|
k.wash||Washer and dryer|set|Side by side, white|Front loading on drawers, or stacked|Large, steel or black finish|
k.wine||Under-counter cooler|each|15-inch wine or drink fridge|24-inch wine or drink fridge|Cooler behind a cabinet panel, drawers, or a tall wine column|`,
floors: `
f.wood|*|Wood floor|sq ft|Engineered or natural oak planks|White oak, hickory, or gray, bleached or espresso stain|Walnut, herringbone or reclaimed wood|
f.plank|*|Vinyl or laminate planks|sq ft|Laminate|Waterproof vinyl plank|Thick, wide vinyl plank with cork back|
f.tile|*|Floor tile|sq ft|Ceramic or porcelain, plain or concrete look|Slate, terracotta, large tile, hexagon or patterns|Marble, travertine, terrazzo or stone mosaics|Backer, mortar and grout. Kitchens, baths and entries.
f.carpet||Carpet|sq ft|Builder grade with pad|Plush or textured|Wool-look or patterned loop|
f.paint||Wall paint|sq ft|One wall color|Wall color with an accent wall and trim|Premium washable paint on walls, ceiling and trim|Per square foot of wall.
f.panel||Wall panels and wallpaper|sq ft|Beadboard|Shiplap or board and batten|Wallpaper, wood slats or full paneling|
f.ceil||Feature ceiling|sq ft|Beadboard or painted planks|Tongue and groove wood|Wood beams or a coffered ceiling|A plain smooth ceiling is not a line.
f.base||Baseboard and door trim|lin ft|Simple painted, 3 inches|Tall painted, 5 inches or more|Stained wood or detailed craftsman trim|
f.window||Window, up to 3 by 6 feet|each|White vinyl|Black or bronze vinyl, or a crank-out window|Wood inside, a bay, or an escape window for a bedroom|
f.shade||Window shades and drapes|each|Roller shades or wood blinds|Linen, velvet or blackout drapes|Shutters|One window.
f.door||Inside doors|each|Hollow painted panel door|Solid door|Real wood, French or barn door|
f.entry||Front door|each|Painted door, plain or with a small window|Full glass, or stained wood with glass|Extra wide, double, or with side glass|With its frame, lock and trim.`,
bath: `
b.top|*|Vanity top|sq ft|White quartz, basic granite or a molded top|Veined quartz, most granite, concrete or terrazzo|Marble, quartzite, soapstone or travertine|
b.tub|*|Bathtub|each|Built-in tub, 60 inches, white|Freestanding oval or rectangle|Slipper, clawfoot, stone, black or copper tub, or a jetted tub|Drain and setting. Tile is in Wall and shower tile.
b.base|*|Shower base and waterproofing|each|Ready-made white base|Tiled floor with a waterproof pan|Curbless tiled floor with a long drain|About 3 by 5 feet.
b.wtile|*|Wall and shower tile|sq ft|Ceramic subway or plain porcelain|Handmade look, glass, terracotta, slate or patterns|Marble, travertine or large slabs|Backer, waterproofing and grout.
b.glass|*|Shower glass|set|Slim framed door, or a curtain rod|Semi-frameless, black grid or frosted glass|Frameless, reeded or extra-clear glass|
b.trim||Shower head and valve|set|Wall head|Slide bar with hand shower|Ceiling rain head|With the valve in the wall.
b.fill||Tub faucet|each|Wall or deck spout|Deck-mounted with two handles|Floor-standing or vintage style|Freestanding tubs only.
b.niche||Shower niche or bench|each|One tiled niche|Wide niche with a stone shelf|Built-in tiled bench|
b.sink||Bath sink|each|Oval undermount or drop-in|Vessel bowl, pedestal or wall-mounted|Long trough or stone bowl|
b.faucet||Bath faucet|each|Single lever|Widespread or tall modern|Wall-mounted|
b.wc||Toilet|each|Two-piece|One-piece, smooth sides, comfort height|Wall-hung, smart, or old style with a high tank|
b.mirror||Mirror|each|Plain or framed rectangle|Round, arched or pill shape|Full width, lighted, or a medicine cabinet|
b.acc||Towel bars and accessories|set|Basic set|Matching finish set|Solid brass, or a heated towel rail|
b.fan||Bath fan|each|Quiet fan|Fan with a light|Fan with a light and heat or humidity control|`,
lighting: `
l.pend|*|Hanging lights and pendants|each|Metal dome, glass globe or a flush ceiling light|Metal cone, woven shade or drum|Lantern, long linear bar or chandelier|
l.land|*|Yard lighting set|set|About 6 path lights|About 10: path lights plus uplights on trees and the house|About 16 or more: path, up, step and post lights with a controller|One yard, with power supply and wire. Use this or count the lights one by one, not both.
l.pav|*|Pavilion light set|set|Recessed or beam spots, about 4|Lanterns or a long hanging bar, with spots|Chandelier, beam uplights and dimmers|One covered porch or pavilion.
l.fire|*|Fire bowl|each|Steel or concrete, gas, hand lit|Concrete or copper, with a hidden gas line|Fire and water bowl, lit by a switch|The gas line to the yard is priced by hand.
l.string|*|String lights over a patio|set|About 25 feet, hung from the house|About 50 feet, hung on posts|About 100 feet of heavy bulbs on cable, posts set in the ground|
l.tall||Tall pathway or post light, about 6 feet|each|Black post light|Bronze or lantern style|Large lantern or gas-look light|
l.path||Low path light, under 2 feet|each|Small black light|Brass or bronze|Large hat or decorative light|Use the yard set for a whole yard.
l.up||Uplight for a tree or wall|each|One small spot|Brass or bronze spot|Wide wall-wash or color-changing light|
l.step||Step light|each|Surface light|Light set into the step|Lighted strip under each tread|
l.lantern||Wall lantern|each|Simple black, under 12 inches|Larger, 12 to 18 inches, seeded glass|Over 18 inches, or gas look|
l.cap||Deck post cap light|each|Solar or plastic|Wired, black or bronze|Copper or cut glass, wired|
l.rail||Light strip under a rail or wall cap|lin ft|Rope or snap-in strip|Sealed strip in a channel, dimmable|Color-changing, hidden in the stone or rail|
l.column||Light on a stone column or seat wall|each|Flat light set in the face|Lantern on top|Large lantern on top, or lit from below on all sides|The column or wall itself is not included.
l.torch||Torch or gas lantern|each|Flame-look electric torch|Gas torch on a post|Copper gas lantern with a hidden gas line|
l.roof||Color-changing roofline lights|lin ft|White only, along the front|Color-changing, run by phone|Color-changing in a hidden metal channel, all around|
l.pool||Pool or fountain light|each|White|Color-changing|Color-changing with scenes that match the yard|
l.glow||Bar and counter glow|lin ft|Strip under the counter edge|Strip in a channel, dimmable|Color-changing under the counter and at the toe-kick|
l.ctrl||Light controller|each|Timer with a light sensor|Phone control, a few zones|Scenes for the whole yard, music and fire|
l.power||Yard power supply and wire run|each|Small, plugs into an outlet nearby|Medium, wire buried up to about 100 feet|Large or two supplies, with a new outlet or circuit|Already in the yard lighting set.
l.van||Bath vanity lights|each|Bar light over the mirror|Glass or tube sconces|Small pendants beside the mirror|
l.can||Recessed lights|each|Basic, 6 inches|Slim, 4 inches, dimmable|Smart or color-changing|Inside or on a porch.
l.under||Under-cabinet lights|lin ft|Plug-in strips|Wired strips with a dimmer|Built-in channel with toe-kick lights|
l.fan||Ceiling fan|each|White or black, about 52 inches|Wood blades with a light, about 60 inches|Large outdoor fan, 72 inches or more|`,
outdoor: `
o.cover|*|Covered porch or pavilion|sq ft|Shed or flat roof, painted posts|Gable or hip roof, cedar or fir posts|Heavy timber frame with trusses|Posts, beams, roof and footings. Ceiling boards are their own row.
o.perg|*|Pergola|sq ft|Treated or painted wood|Cedar or stained beams|Heavy timber or an opening louvered roof|
o.patio|*|Patio|sq ft|Broom-finish or smooth concrete|Stamped, colored or pebble concrete, concrete pavers or brick|Bluestone, flagstone, travertine or large porcelain|
o.deck|*|Deck|sq ft|Treated wood|Cedar or composite|Premium composite or ipe hardwood|Framing and footings. Rails and steps are their own rows.
o.kit|*|Outdoor kitchen base|lin ft|Stucco or painted brick|Stacked stone or red brick|Natural stone, with steel or teak doors|No top and no appliances.
o.grill|*|Grill or main cooker|each|30-inch gas, charcoal or a griddle|36-inch gas, kamado or smoker|42-inch gas, pizza oven or hibachi|
o.fire|*|Outdoor fireplace|each|Small fireplace, about 5 feet tall|Tapered stone chimney with a hearth, or a long modern gas flame|Full-height stone with a chimney|
o.pit|*|Fire pit|each|Round block or stone, wood burning, about 4 feet|Square stone with gas|Gas fire table|
o.pool|*|Pool|sq ft|White plaster, plain rectangle|Colored or pebble finish, sun shelf and steps|Pebble finish, raised walls or a natural shape|Per square foot of water, with equipment.
o.spa||Spa or water feature|each|Pair of water bowls|Falling-water wall or a tiered fountain|Raised spa or rock waterfall|
o.cop||Pool edge|lin ft|Concrete|Travertine or brick|Bluestone or limestone|
o.ceil||Porch ceiling boards|sq ft|White or painted boards|Pine or fir, stained|Cedar, oak or walnut|
o.screen||Screens and glass sides|sq ft|Screens|Screens over a low wall|Glass panels|
o.ktop||Outdoor countertop|sq ft|Concrete|Granite or porcelain slab|Soapstone, limestone or leathered granite|
o.kx||Side burner, sink, drawers|each|Steel doors, drawers or trash pull-out|Side burner or sink|Power burner, warming drawer or ice maker|
o.cold||Outdoor fridge|each|Steel-door fridge, 24 inches|Glass-door or drawer fridge|Beer tap or wine cooler|
o.stone||Stone or brick facing|sq ft|Stucco or thin brick|Stacked ledgestone|Fieldstone, river rock or cut limestone|Fireplaces, chimneys, post bases.
o.rail||Deck and porch rail|lin ft|Wood, 36 inches tall|Black iron or composite|Cable or glass|
o.steps||Steps|lin ft|Wood or concrete|Brick or pavers|Stone treads|Per foot of step.
o.wall||Seat wall or garden wall, up to 2 feet|lin ft|Block|Stucco or brick|Natural stone|Taller walls hold back soil and are priced by hand.
o.fence||Fence, 4 to 6 feet tall|lin ft|Wood boards, pickets, split rail or chain link|Vinyl, flat wood slats, boards on both sides, a lattice top or wire panels in a wood frame|Black iron or aluminum|Gates are not in it.
o.ground||Gravel or turf|sq ft|Pea gravel|Packed stone fines|Artificial grass|
o.shrub||Shrubs and flowers|each|Flowers and grasses|Small shrubs|Large shrubs, 3 feet or more|
o.tree||Trees and boulders|each|Young tree, about 6 feet|About 10 feet, or a boulder|12 feet or more|
o.door||Patio door|each|Single glass door|French doors, about 6 feet wide|Wide sliding glass wall, 9 feet or more|
o.tv||Outdoor TV|each|55 inches or smaller|65 to 75 inches|85 inches or larger, or a video wall|
o.furn||Outdoor furniture|set|Dining table and chairs|Sofa and chairs|Both, or a large sectional|Only when we are buying it for them.`,
garage: `
g.floor|*|Garage floor|sq ft|Sealed, stained or polished concrete|Flake epoxy, wood-look planks or rubber|Metallic epoxy or tile|
g.door2|*|Garage door, two cars, 16 feet wide|each|Raised panel, steel|Carriage style|Glass and aluminum, or a flush wood look|
g.door1|*|Garage door, one car, 8 to 10 feet wide|each|Raised panel, steel|Carriage style|Glass and aluminum, or a flush wood look|
g.bar|*|Bar, about 8 feet|each|Bar counter|Bar counter with a wood or stone front|Full bar: back bar, lit shelves, sink and stools|
g.cab||Garage storage|lin ft|Shelves|Wall and base cabinets|Full cabinet wall with a workbench|
g.game||Games|each|Darts, cornhole or hoop|Foosball, poker table or arcade|Pool table or shuffleboard|Only when we are buying it for them.
g.wall||Finish walls and ceiling|sq ft|Drywall, taped and painted, or an open ceiling painted|Insulated drywall, painted|Insulated, with wood, metal or slotted panels|`,
attic: `
a.room|*|Finish an attic room|sq ft|Insulation, drywall and paint|Plus knee-wall storage and better trim|Plus wood ceiling and built-ins|Per square foot of floor. Flooring, lights and doors are their own rows.
a.stair|*|Stairs to the attic|each|Pull-down ladder|Closed staircase, carpeted or painted|Open staircase, wood treads|The railing is its own row.
a.bath|*|Water and drain lines for a new attic bath|each|Right above a bath or kitchen|Short run across the floor|Long run, or with a pump|Fixtures and tile are in Bath.
a.joist||Strengthen the attic floor|sq ft|Subfloor over good joists|Double up the joists|New floor joists or a beam|
a.eave|*|Built-in storage under the eaves|lin ft|Small doors or open cubbies|Bookshelves or drawers|Window seat, or a whole wall of drawers and doors|Per foot along the low wall.
a.kit|*|Small kitchen, about 5 feet|each|Sink, small refrigerator and a shelf|Plus a two-burner cooktop and a microwave drawer|Stone splash, hidden refrigerator and wine cooler|Cabinets, top and appliances together.
a.rail||Stair and loft railing|lin ft|Painted or stained wood|Iron between wood or metal rails|Cables, glass or oak slats|Inside the house.
a.beam||Wood beams on the ceiling|lin ft|One boxed beam along the ridge|Beams across the room|Timber trusses with king posts|
a.light||Attic window|each|New end-wall window|Roof skylight|Dormer with a window|
a.hvac||Heat and air|each|Extend the ducts|One-zone mini split|Two or more zones, or a new unit|Also for garages and porches made into rooms.
a.store||Closets and storage|each|Knee-wall door|Closet with shelves|Built-in drawers and shelves|`,
project: `
p.demo||Tear-out and haul-away, one room|each|Fixtures and cabinets only|Full room down to the drywall|Down to the studs|
p.plumb||Move or add plumbing, one room|each|Same spots, new valves|Move one or two fixtures|New layout|
p.elec||Move or add wiring, one room|each|Same spots, new devices|New lights and a few circuits|New layout or a panel upgrade|
p.care||Permits, protection and cleanup, one job|each|Cleanup and floor protection|Plus a permit|Plus drawings or an engineer|`
};
/* what the design tools can show and this sheet has NO line for: never priced, never guessed, always NAMED next to a range ("Not in this range: hot tub").
   Nobody is asked about these. An Admin can still give one a price of its own (its id is 'x.' + the name, so a name is permanent, one price, no levels); the
   ones without a unit are only named. name | unit | which products */
var MORE = `
hot tub|each|^oe-hottub
cold plunge tub|each|^oe-plunge
outdoor shower|each|^oe-shower
garden pond|each|^oe-pond
garden stream|each|^oe-stream
bubbling stones|each|^oe-bubble
pool slide|each|^oe-slide
swim-up bar|each|^oe-swimbar
trellis with vines|each|^oe-vines
privacy screen|each|^oe-privacy
roll-down shade|each|^oe-shade$
outdoor curtains|each|^oe-drapes
misting fan|each|^oe-mist
hammock|each|^oe-hammock
outdoor daybed|each|^oe-daybed
swing bed|each|^oe-swingbed
shade sail|each|^oe-sail
putting green|each|^oe-putting
play tower|each|^oe-playset
bocce court|each|^oe-bocce
sport court|each|^oe-court
trampoline|each|^oe-tramp
horseshoe pits|each|^oe-shoes
giant chess board|each|^oe-chess
raised garden beds|each|^oe-garden|^ls-raised
garden arbor|each|^oe-arbor
drive gate|each|^oe-gate
fence gate|each|^od-gate
firewood rack|each|^oe-woodrack
dog run|each|^oe-dogrun
garden bridge|each|^oe-bridge
potting bench|each|^oe-potting
chicken coop|each|^oe-coop
covered walkway|each|^oe-walk
shed|each|^oe-shed|^od-shed
greenhouse|each|^oe-greenhouse
gazebo|each|^oe-gazebo
garden studio|each|^oe-studio
carport|each|^os-carport
game room|each|^os-gameroom
sunroom|each|^os-sunroom
room addition|each|^os-addition
stepping stones|each|^hs-stepping
retaining wall|lin ft|^hs-retaining|^oy-retain
tall garden wall|lin ft|^oy-wall
rolling ice chest|each|^oc-c-icechest
projector screen|each|^of-screen
speakers|each|^og-(speaker|wallspk)
lit wall shelf|each|^og-shelf
barrel table|each|^oe-barrel
cigar cabinet|each|^oe-humidor
back bar|each|^oe-backbar
popcorn cart|each|^oe-popcorn
golf simulator|each|^oe-golf
jukebox|each|^oe-jukebox
raised theater floor|each|^oe-theater
car lift|each|^oe-lift
workbench|each|^oe-bench
tool chest|each|^oe-chest
storage racks|each|^oe-(bins|overhead)
gym equipment||^oe-(rack|treadmill|bells|bag)
gym mirrors|each|^oe-mirror
music equipment||^oe-(drums|guitars|amp)
low stage|each|^oe-stage
sound panels|each|^oe-panels
wall decorations||^oe-(jerseys|mount|signs|fishes)
lit signs|each|^oe-club|^og-neon
cars and motorcycles||^oe-(coupe|sport|moto)
half bath|each|^oe-half
loft|each|^oe-loft
garage heater|each|^oe-unith
special ceiling lights|each|^oe-(hexl|bars|edge)|^at-light-star
track lights|each|^oe-track
security light|each|^ol-flood
lights in the trees|each|^ol-(moon|tree)
fire column|each|^ol-fire
floating lights|each|^ol-float
small deck lights|each|^ol-dot
smart light control|each|^ol-smart
garden torches|each|^ol-torch
paper lanterns|each|^ol-string-paper
laundry sink|each|^rd-sink-laundry|^rd-util
pot filler|each|^rd-fau-pot
bidet|each|^rd-bidet
ice maker|each|^rd-uc-ice
countertop microwave|each|^rd-micro-top
hot and cold water tap|each|^rd-x-wdisp
soap pump|each|^rd-x-soap
downdraft vent|each|^rd-x-downd
outlets under the cabinets|lin ft|^rd-x-ucout
counter outlets and buttons|each|^rd-x-(popout|airsw)
raised bar top|lin ft|^rd-x-level
corbels|each|^rd-x-corbel
decorative posts and feet|each|^rd-x-(flute|posts|feet)
end bookshelf|each|^rd-x-books
round table end|each|^rd-x-round
bench seat|lin ft|^rd-x-bench
wood valance|lin ft|^rd-x-valance
special cabinet inserts|each|^rd-in-(table|pots|lids|cutlery|spicedr|knife|charge|pets|bread|mixer|step|vac|hidebar|tip|sinktrash|cdraw|lift|plate|spicedoor|pulldown|garage|coffee|stem|walkin|broom|hiddoor|tbar)
wet bar|each|^rd-set-wetbar
dry bar|each|^rd-set-drybar
coffee station|each|^rd-set-coffee
pantry cabinet|each|^cab-tall
kitchen island|each|^cab-island
stainless steel countertop|sq ft|^ctr-stainless
crown molding|lin ft|^trm-crown
chair rail|lin ft|^trm-chair
wood floor refinishing|sq ft|^flr-stain
rubber floor|sq ft|^flr-rubber
commercial vinyl tile|sq ft|^flr-vct
plastic wall panels|sq ft|^wc-frp
storefront glass||^dr-sf|^wn-storefront
furniture||^fn-|^of-s-|^og-(recl|barstool|hightop)|^rd-x-stools|^at-(bed|seat|rug|night|desk|chair|table|lamp|crib|tv|art)
water heater|each|^pl-wh|^oe-heater
electrical panel|each|^el-panel|^oe-panelbox
outlets and switches||^el-(recep|gfci|wp|switch|dimmer)
smoke alarms||^el-smoke
heating and air||^ap-hvac|^hv-
outside paint and stain||^pnt-ext|^pnt-stain
entry canopy|each|^ext-canopy
metal screens and caps||^ext-(fin|cap)
planter boxes|each|^ext-planter
asphalt driveway|sq ft|^hs-asphalt
grass and sod||^ls-(sod|grass)
mulch, soil and pine straw||^ls-(mulch|pine|fabric|topsoil)
landscape edging|lin ft|^ls-edging
sprinklers||^ls-irrigation
yard drain|lin ft|^ls-drain
tear-out and haul-away||^lb-(demo|dumpster)
permits||^lb-permit
supervision||^lb-super
commercial fixtures||^cm-
block and masonry||^msn-
framing||^fr-|^lb-|^oe-post
drywall||^dw-
hook-up, water line|each|^hk-water
hook-up, gas or electric line for cooking|each|^hk-cook
hook-up, electric circuit|each|^hk-circuit
hook-up, dryer vent|each|^hk-vent
insulation||^ins-
siding||^sid-
roofing||^rf-`;
var XS = MORE.trim().split('\n').map(function (l) { var a = l.split('|'), n = a[0]; return { id: 'x.' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), room: 'more', n: n.charAt(0).toUpperCase() + n.slice(1), say: n, unit: a[1], more: true, big: false, lv: { g: '', b: '', x: '' }, note: '', re: new RegExp(a.slice(2).join('|')) }; }), XBY = {}; XS.forEach(function (x) { XBY[x.id] = x; });
function moreOf(id) { for (var i = 0; i < XS.length; i++) if (XS[i].re.test(id)) return XS[i]; return null; }
/* cabinets: every kind and width is its own product, and a design adds them up. kind | big | name | widths in inches | heights of wall cabinets | note */
var LINE = { g: 'Stock line: painted, shaker or flat slab doors', b: 'Semi-custom line: slim shaker, raised panel or beadboard doors, or oak, maple or hickory', x: 'Custom line: walnut, cherry, teak or white oak, or reeded fronts' };
var CABS = {
kitchen: `
base|*|Base cabinet, door and drawer|9 12 15 18 21 24 27 30 33 36||
drw|*|Drawer base cabinet|12 15 18 21 24 27 30 33 36||Three or four drawers.
sink|*|Sink base cabinet|24 27 30 33 36 39 42||
corner|*|Corner base cabinet|36||With shelves or a lazy susan.
blind|*|Blind corner base cabinet|36||With shelves or swing-out trays.
wall|*|Wall cabinet|9 12 15 18 21 24 27 30 33 36|30 36 42|
wcorner|*|Corner wall cabinet|24|30 36 42|
short|*|Short wall cabinet over a range or microwave|30 33 36||12 to 18 inches tall.
fridge|*|Cabinet over the refrigerator|30 33 36 39||24 inches deep.
pantry|*|Pantry cabinet|18 24 30 36||About 7 1/2 feet tall.
oven|*|Tall oven and microwave cabinet|30 33||About 7 1/2 feet tall.
trash||Trash pull-out cabinet|15 18 21 24||
pull||Spice or utensil pull-out|3 6 9||
tray||Tray and baking sheet cabinet|9 12 15||
micro||Microwave base cabinet|24 27 30||For a drawer or built-in microwave.
wine||Wine rack cabinet|12 15 18 24 30 36||
open||Open shelf base cabinet|12 15 18 24 30 36||
glass||Glass doors for one wall cabinet||| Added to the wall cabinet. Lights inside are in Under-cabinet lights.
roll||Pull-out trays inside one cabinet|||Added to the cabinet.
filler||Filler strip|||
endb||End panel, base cabinet|||
endw||End panel, wall cabinet|||
endf||Tall side panel by the refrigerator|||
islback|*|Island back and end panels|lin ft||Per foot of island. The boxes are counted as base cabinets.
crown||Crown molding on cabinets|lin ft||
stack||Second row of small cabinets to the ceiling|lin ft||
rail||Light rail under wall cabinets|lin ft||
kick||Toe kick|lin ft||`,
bath: `
van|*|Vanity cabinet|24 30 36 42 48 60 72 84||No top, sink or faucet. Floating, on legs or a plain cabinet: the line sets the level.
linen||Tall linen cabinet|18||About 7 feet tall.`
};
var KIND = {};
function mk(k, w, h) { var K = KIND[k]; return { id: 'c.' + k + (w ? '.' + w : '') + (h ? 'x' + h : ''), room: K.room, cab: k, w: w, h: h, big: K.big, n: K.n + (w ? ', ' + w + '″ wide' : '') + (h ? ', ' + h + '″ tall' : ''), kind: K.n, unit: K.unit, lv: LINE, note: K.note }; }
function cabs(room) { var out = [];
  (CABS[room] || '').trim().split('\n').filter(Boolean).forEach(function (l) { var a = l.split('|'), lf = a[3] === 'lin ft', ws = lf || !a[3].trim() ? [0] : a[3].split(' ').map(Number), hs = a[4] ? a[4].split(' ').map(Number) : [0];
    KIND[a[0]] = { room: room, big: a[1] === '*', n: a[2], unit: lf ? 'lin ft' : 'each', note: (a[5] || '').trim(), ws: ws[0] ? ws : null, hs: hs[0] ? hs : null };
    hs.forEach(function (h) { ws.forEach(function (w) { out.push(mk(a[0], w, h)); }); }); });
  return out; }
/* a size that is not on the list (a 40 inch base in somebody's design) is still a product of its own: same kind, its own id, no price until typed */
function get(id) { id = String(id || ''); if (Object.prototype.hasOwnProperty.call(BY, id)) return BY[id]; if (Object.prototype.hasOwnProperty.call(XBY, id)) return XBY[id]; var m = /^c\.([a-z]+)\.(\d{1,3})(?:x(\d{1,3}))?$/.exec(id), K = m && Object.prototype.hasOwnProperty.call(KIND, m[1]) && KIND[m[1]];
  if (!K || !K.ws || !!K.hs !== !!m[3] || +m[2] < 3 || +m[2] > 144 || m[3] && (+m[3] < 6 || +m[3] > 120)) return null; var r = mk(m[1], +m[2], +m[3] || 0); if (r.id !== id) return null; r.extra = true; return r; }
var ROWS = []; ROOMS.forEach(function (r) { ROWS = ROWS.concat(cabs(r[0])); T[r[0]].trim().split('\n').forEach(function (l) { var a = l.split('|'); ROWS.push({ id: a[0], room: r[0], big: a[1] === '*', n: a[2], unit: a[3], lv: { g: a[4], b: a[5], x: a[6] }, note: a[7] || '' }); }); });
var BY = {}; ROWS.forEach(function (r) { BY[r.id] = r; });
return { ROOMS: ROOMS, ROWS: ROWS, BY: BY, get: get, MORE: XS, moreOf: moreOf, KIND: KIND, LINE: LINE, LEVELS: [['g', 'Good'], ['b', 'Better'], ['x', 'Best']], UNITS: ['each', 'sq ft', 'lin ft', 'set'] };
});
