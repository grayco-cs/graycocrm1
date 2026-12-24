# Design pricing: the budget price sheet

A budget price sheet for designs ($ / $$ / $$$, Good / Better / Best). Each row and level holds the typical range GrayCo would **charge** for a type of
work, material and labor together. It is **not** the estimate: estimates stay cost plus margin from their normal places (Rate Book, Products, quotes).

A surface or an assembly is one row, never one per color. A counted thing is a product, and **every cabinet kind and width is its own product**; the design
counts what it has and adds it up. Every color, door style or fixture in the design tools points at one row and one level.
There are no prices in this file or in any public file.

## Who sees what

| | Sees |
|---|---|
| Admins (by role) | everything: CRM → Admin → Design pricing; on a phone More → Design pricing |
| Office | nothing, until an Admin turns it on under Settings on that page |
| PM, super, APM, marketing, subs | nothing |
| Customers and visitors | per choice and part: **only** $, $$ or $$$, and "Confirm your number to see the budget". No dollar number and no under / within / over |
| after name and number are confirmed | the low and high of the whole design, and of the appliances they buy; under / within / over **once**, for the whole design. A part still has only its $ mark. Only prices an Admin marked "OK to show" |

Why no under / within / over before: with a budget and a size of his own a visitor could work out our price from the word (owner 12/24: "yes only the 3 $").
After it, everything is made from each price rounded to a step (24 steps from 1 to 10, at most about 5% off), so changing budgets or sizes finds the step at
most. So a customer's range can differ a little from the exact sum staff see. The word is judged against the very range that is shown.
One number may ask 200 different questions a day; after that it gets the marks and "You have looked at many versions today. The budget is back tomorrow."
The mark of several things together is the mark of the main one, so no size moves it. `test_DESIGNPRICE_fn.mjs` H5b to H5k hold all this.

## For a customer page

```html
<script src="https://crm.grayco-cs.com/designprice-client.js"></script>
```
It makes `window.GCDesignPrice`. It asks the server a moment after a change and keeps the answers, so choices show their mark at once.

| Call | What it does |
|---|---|
| `design({ space, style, picks, layout, sizes })` | call after every change. `space`: kitchen, bath or outdoor. `picks`: ids like `kitchen.counter.material.s_quartz` |
| `design({ plan: [...] })` | instead, for a tool with its own counted list (below) |
| `budget(x)` | the whole project: `{ low, high }`, or what the visitor typed ("20k", a range with a dash or "to") |
| `pass(text)` | the pass from the design-lead page after the number is confirmed |
| `on(fn)` | `fn` runs when there is something new to show |
| `text(choiceId)` | the line to show: the $ mark, "No change in price", or "We'll price this for you" |
| `whole()`, `words[whole]` | the whole design: `under`, `within`, `over` or null (not confirmed yet, no budget, or no range). `card()` shows it next to the range. A part or a choice never has one; `label()` is always null |
| `open()` | false until at least one price is marked "OK to show" (or before the first answer). Then every call is empty and `card()` takes no room: the page must show no budget field, no $ mark and no words about money of its own either |
| `ask()` | "Confirm your number to see the budget" until it is confirmed, and only when this design has a range to show; else ''. `textTotal()` and `card()` say it too |
| `mark(choiceId)`, `range(choiceId)` | the mark; the same as `{ mark }` or null. Never a number |
| `set(part)` | the whole set: `set('cabinets')` → `{ count, mark }` |
| `appliances()` | the box "Appliances you buy": `{ title, names, mark, text, note }` or null. `text` ("About … to …"), `low`, `high`, `levels` only once confirmed |
| `card()` | a ready element with the whole range and that box beside it |
| `total()`, `textTotal()` | the whole design, or null until the number is confirmed (`textTotal()` then says `ask()`). Only when **every** part has a price that is OK to show; else "We'll price this for you" |
| `without()` | what is outside the range: "Appliances not included", "Not in this range: hot tub, putting green", both, or ''. **Always** show it next to the total (`textTotal()` has it already) |
| `swaps()` | `[{ from, to }]`: one level down, the largest saving first, when it is over budget (only once confirmed) |
| `note` | the quiet line under the prices. Show it wherever a price shows |

Rules for the page: no price means say so, never guess. Show `note` once near the prices.

**The layout must be sent.** Without it cabinets are counted for the style's standard room. Send `layout: { shape, island, size, sinks, pool, cave }` with
the page's own option ids, and save it with the design as picks (`kitchen.layout.shape.L`) so the lead in the CRM counts the same cabinets.
**Outdoors, real sizes too:** `sizes: { cover, kitchen, pool, coping, screens, patio }` with `cover`, `pool`, `screens` and `patio` in square feet, `kitchen` and `coping` in feet. A missing size shows staff "Needs a size" and gives no range.

## For a tool that counts (the plan builder)

`plan` is a list of what is in the drawing, `{ id, q, unit }`, plus what helps to price it:

| Field | For |
|---|---|
| `id` | the product id of the tool's own catalog; or a row id from the list below together with `lv: 'g' / 'b' / 'x'` |
| `q`, `unit` | how many: EA, SF, LF, SQ (100 sq ft), SY |
| `w`, `d`, `h` | feet; a cabinet needs `w`, a wall cabinet `h` too |
| `st` | 1 = only there to show the place (furniture, a car): never counted, but named as not in the range |
| `k`, `in`, `cab`, `island` | a cabinet: its kind, what is inside, its door product, whether it stands in an island |
| `wet` | true for shower and tub walls, vanity tops and bath sinks |
| `whole`, `len`, `face` | an outdoor cover or kitchen priced as one: its size, its front length, its stone |

One entry per cabinet, never a run length. `planbuilder/js/designbudget.js` makes this list (rooms from the one room list, `planbuilder/js/roomlist.js`; outdoors and plain rooms by itself); `window._gcDesignRough(list, { name, pid, leadId })` in the CRM shows it.

## The functions

- `netlify/functions/design-price.js` (public): the page's questions. Same rate limits as the other public functions. Nothing about the visitor is kept, except how many questions a confirmed number asked today (`gc_designprice_asked`, without the number).
- `netlify/functions/design-prices.js` (staff): the sheet, Excel, sample check, a lead's rough budget. Checks the role on every call.
- `netlify/functions/_lib/designprice.js`: storage and rules. `designprice-core.js`: what a design has, sums and labels, used by both sides.
- Confirmed number: `_lib/designlead.js` exports `me({ pass })` → the person's record, or null. The lead's designs: `card(leadId, who)`.

## What a customer range needs

1. For each thing: a low **and** a high, low not above high, and "OK to show customers" ticked by a person.
2. For a whole room: 1 for every part of it. One part unknown or with one end only = no range for the room.

Every product has six price points: low and high for Good, for Better and for Best (owner 12/24). A typed low and high are what we **charge**: they are shown and added up exactly as typed, no margin and no width on top. The range of a part is the low to high of the level that was picked; the whole design is the sum of the lows to the sum of the highs.

Only prices worked out from our cost (cabinets from Products and the Rate Book, or "Work it out from what it costs us") need the margin saved in the Estimate Builder. When such a price gives one number, its high end is 10, 20 or 30% above it, picked by an Admin; nothing is picked for him, and until then that price says "Needs the high end". For a typed low, "Fill the high for me" puts a number in the high box that he sees and can change.

## Appliances

Customers usually buy refrigerator, range, cooktop, wall oven, microwave, dishwasher, washer and dryer, under-counter cooler and warming drawer themselves
(`APPL` in `designprice-known.js`). The range hood is **ours**: a normal line, asked and counted like the rest.

- They are never in our range. Next to it stands "Appliances you buy": low to high for the picked level and for Good, Better and Best, "typical store prices, checked <month>" (the oldest price in it). Never a store name, a link or a model.
- Prices: Design pricing → Whole list → Appliances. A Home Depot or Lowe's product page per level goes into the monthly price check (`gc_store_prices`, items `ap:<row>:<level>:…`; a change over 10% waits in Approvals). The lowest page is the low, the highest the high; one page alone still needs the high end. Or low and high are typed. Empty = "Price needed". "OK to show" as everywhere.
- "We supply the appliances" is a switch per job in its rough budget (op `supply`). Then the store price is our cost: sales tax and the margin of the Estimate Builder go on it and it is in our range. That customer's own page follows.
- Connecting them is ours: water line, gas or electric line, circuit, dryer vent (`HOOK`). "Sub needed" until an Admin gives one a price under "Things without a price line"; until then the range names "appliance hook-ups" as not in it.
- Washer and dryer: the plan builder has them, the website studio has no laundry room.

## Things without a line

**Things without a line** (hot tub, putting green, golf simulator, crown molding: `MORE` in `designprice-rows.js`) are never priced and never guessed, and nobody is asked about them.
The range stands and names them next to it: "Not in this range: hot tub, putting green". A range never leaves something out silently:

- a part a product promises but the design does not have (a sink "with faucet" and no faucet) and a piece whose main thing is missing (pool equipment without a pool) are named too;
- furniture and games are named, because they are only counted when we buy them;
- a product nobody has looked at yet (a new item of a design tool) stops the range until it is on a line or in `MORE`.

An Admin can give one of them a price: Design pricing → Whole list → "Things without a price line". One low and high, no levels; customers get it only after "OK to show".

## Start here (the first tab)

One room, at most ten short questions; nothing else is pushed. The first room is the "Modern Minimal" kitchen (`FIRST` in `designprice-known.js`), 10 questions.

- One product per screen with six boxes and the picture of each level; the level this room has is marked. What we charge, material and labor together. Any box may stay empty: Next on an empty level this room needs says "Needs info". "Sub needed" and Skip are always there. "One at a time" has the same screen for every product.
- A box filled from Products or the Rate Book says so and cannot be typed over by accident ("Type my own" opens it).
- Then the cabinets that can be worked out: the box from Products, "Cabinet install labor" per foot from the Rate Book, tax and margin. Each line shows the item, the list and its date ("Built-in list, no date"). A person ticks them; none turns itself on.
- Covered this way: 25 of the 153 prices the ready kitchens and baths need, all stock cabinets. Tile (no thinset or grout), paint (one coat) and fixtures (no hookup labor) are not covered, so they stay questions. `K.cover()` decides; add nothing there that leaves a known part out.
- Past job prices are never used.

**Upload a price sheet** (Start here and Settings): Excel or CSV. Our own list comes back as before. A supplier's list is read by `K.sheet()`: a person picks the level of the cabinet line and ticks the lines. Anything but a cabinet stays a question, with the item's price shown beside it.

**On a lead:** "Price needed: 3 items" on the lead of a website design, the same questions there, a low and a high each. What is typed is kept for every next design. The lead's count is asked from the cloud once, when somebody who may see prices opens that lead.

**The To-Do** "Go over design prices (about 10 minutes)": Admins, from January 4, 2027, until the first room is answered or an Admin closes it.

## Pictures of the products

`img/designprice/<row id>-<g, b or x>.webp`, 480 by 338. `tools/build_designprice_pics.mjs` makes them and the list `designprice-pics.js`. A level without a picture there is drawn by `designprice-draw.js`. A better picture only has to replace the file of the same name.

## When a design tool gets new choices

1. `node tools/check_designprice_rows.mjs <planbuilder folder>` lists every design item that has neither a row nor a plain name in `MORE`. It must say "Every design item has a row."
   Put it on a line only when the line's own words name it. There are no catch-alls in `P` on purpose: a rolling ice chest once counted as a grill.
2. New styles or options on the website: `node tools/build_designprice_styles.mjs <webdesigner folder>`.
   Then `node tools/check_designprice_studio.cjs <webdesigner folder>`: the budget must count what the studio draws.
3. A new row: add it to `designprice-rows.js`, then `node tools/build_designprice_doc.mjs`. Never reuse or rename an id: saved prices hang on it.
4. A new row starts blank. It is asked when a real design needs it.

## Tests

`tools/tests/test_DESIGNPRICE_fn.mjs` (rules and server), `_ui.mjs` (the page), `_crm.mjs` (the whole CRM), `_lead.mjs` (with the design-lead part) and `_plan.mjs` (with the room list). The last two say NOT RUN and stop with 2 until those branches are joined.

## The rows

<!-- ROWS -->
**234 rows** (120 big-ticket, marked ★ and listed first), three levels each.

Cabinets are priced one by one: **119 cabinet products** (every kind and width its own), and a design adds up the ones it has. The other 115 rows are surfaces, assemblies and counted fixtures.

### Kitchen (17 rows and 110 cabinets)

Cabinets. Good = Stock line: painted, shaker or flat slab doors. Better = Semi-custom line: slim shaker, raised panel or beadboard doors, or oak, maple or hickory. Best = Custom line: walnut, cherry, teak or white oak, or reeded fronts.

| | Cabinet | Sizes, each its own price | Unit | What's included | Id |
|---|---|---|---|---|---|
| ★ | Base cabinet, door and drawer | 9″, 12″, 15″, 18″, 21″, 24″, 27″, 30″, 33″, 36″ wide | each |  | `c.base.9` … |
| ★ | Drawer base cabinet | 12″, 15″, 18″, 21″, 24″, 27″, 30″, 33″, 36″ wide | each | Three or four drawers. | `c.drw.12` … |
| ★ | Sink base cabinet | 24″, 27″, 30″, 33″, 36″, 39″, 42″ wide | each |  | `c.sink.24` … |
| ★ | Corner base cabinet | 36″ wide | each | With shelves or a lazy susan. | `c.corner.36` |
| ★ | Blind corner base cabinet | 36″ wide | each | With shelves or swing-out trays. | `c.blind.36` |
| ★ | Wall cabinet | 9″, 12″, 15″, 18″, 21″, 24″, 27″, 30″, 33″, 36″ wide, each in 30″, 36″, 42″ tall | each |  | `c.wall.9x30` … |
| ★ | Corner wall cabinet | 24″ wide, each in 30″, 36″, 42″ tall | each |  | `c.wcorner.24x30` … |
| ★ | Short wall cabinet over a range or microwave | 30″, 33″, 36″ wide | each | 12 to 18 inches tall. | `c.short.30` … |
| ★ | Cabinet over the refrigerator | 30″, 33″, 36″, 39″ wide | each | 24 inches deep. | `c.fridge.30` … |
| ★ | Pantry cabinet | 18″, 24″, 30″, 36″ wide | each | About 7 1/2 feet tall. | `c.pantry.18` … |
| ★ | Tall oven and microwave cabinet | 30″, 33″ wide | each | About 7 1/2 feet tall. | `c.oven.30` … |
|  | Trash pull-out cabinet | 15″, 18″, 21″, 24″ wide | each |  | `c.trash.15` … |
|  | Spice or utensil pull-out | 3″, 6″, 9″ wide | each |  | `c.pull.3` … |
|  | Tray and baking sheet cabinet | 9″, 12″, 15″ wide | each |  | `c.tray.9` … |
|  | Microwave base cabinet | 24″, 27″, 30″ wide | each | For a drawer or built-in microwave. | `c.micro.24` … |
|  | Wine rack cabinet | 12″, 15″, 18″, 24″, 30″, 36″ wide | each |  | `c.wine.12` … |
|  | Open shelf base cabinet | 12″, 15″, 18″, 24″, 30″, 36″ wide | each |  | `c.open.12` … |
|  | Glass doors for one wall cabinet | one | each | Added to the wall cabinet. Lights inside are in Under-cabinet lights. | `c.glass` |
|  | Pull-out trays inside one cabinet | one | each | Added to the cabinet. | `c.roll` |
|  | Filler strip | one | each |  | `c.filler` |
|  | End panel, base cabinet | one | each |  | `c.endb` |
|  | End panel, wall cabinet | one | each |  | `c.endw` |
|  | Tall side panel by the refrigerator | one | each |  | `c.endf` |
| ★ | Island back and end panels | one | lin ft | Per foot of island. The boxes are counted as base cabinets. | `c.islback` |
|  | Crown molding on cabinets | one | lin ft |  | `c.crown` |
|  | Second row of small cabinets to the ceiling | one | lin ft |  | `c.stack` |
|  | Light rail under wall cabinets | one | lin ft |  | `c.rail` |
|  | Toe kick | one | lin ft |  | `c.kick` |

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Countertops | sq ft | Laminate, butcher block, plain white quartz or basic granite | Veined quartz, most granite, concrete or terrazzo | Marble, quartzite, soapstone, travertine or bold-veined slabs | Template, cutouts and setting. Waterfall ends count as more square feet. | `k.top` |
| ★ | Backsplash tile | sq ft | White or solid ceramic subway, plain porcelain | Handmade look, glass, terracotta, slate, patterns or mosaics | Marble or stone, or one slab matching the countertop |  | `k.splash` |
| ★ | Range, stove and oven in one | each | Electric or gas, 30 inches | Two ovens, induction or black stainless, 30 inches | Pro style, 36 inches or wider |  | `k.range` |
| ★ | Cooktop | each | Coil or smooth electric, 30 inches | Gas or induction, 30 to 36 inches | Pro style, or one with its own downdraft vent | Goes with a wall oven. | `k.cook` |
| ★ | Wall oven | each | One oven | Two ovens, or an oven with a microwave | Steam or speed oven, or a second specialty oven |  | `k.oven` |
| ★ | Refrigerator | each | French door, side by side or top freezer | Four-door or counter-depth French door | Built-in behind cabinet panels, or tall columns |  | `k.fridge` |
|  | Open shelves | lin ft | Painted shelves | Solid wood shelves | Thick hardwood shelves with hidden brackets | Per foot of shelf. | `k.shelf` |
|  | Cabinet handle | each | Round knobs or slim bar pulls | Cup pulls or edge pulls | Solid brass, leather or oversized pulls | One knob or pull, set. The design counts them. | `k.hw` |
|  | Countertop edge upgrade | lin ft | Rounded or beveled edge | Thick, built-up mitered edge | Ogee or a full thick edge all around | The plain square edge is already in Countertops. | `k.edge` |
|  | Range hood | each | Hidden insert or under-cabinet hood | Steel chimney hood | Wood-wrapped or plaster hood |  | `k.hood` |
|  | Kitchen sink | each | Steel undermount or drop-in | Steel undermount with two bowls, steel apron front, or composite | Farmhouse apron in white fireclay or copper |  | `k.sink` |
|  | Kitchen faucet | each | High arc, one handle | Pro spring or modern square | Bridge faucet with a side spray |  | `k.faucet` |
|  | Dishwasher | each | 24 inches, standard front | 24 inches, black stainless, or two drawers | Hidden behind a cabinet panel |  | `k.dw` |
|  | Microwave | each | Over the range | Built-in with trim | Drawer under the counter |  | `k.micro` |
|  | Warming drawer, compactor or coffee maker | each | Trash compactor | Warming drawer | Built-in coffee maker |  | `k.extra` |
|  | Washer and dryer | set | Side by side, white | Front loading on drawers, or stacked | Large, steel or black finish |  | `k.wash` |
|  | Under-counter cooler | each | 15-inch wine or drink fridge | 24-inch wine or drink fridge | Cooler behind a cabinet panel, drawers, or a tall wine column |  | `k.wine` |

### Floors, walls and ceilings (12 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Wood floor | sq ft | Engineered or natural oak planks | White oak, hickory, or gray, bleached or espresso stain | Walnut, herringbone or reclaimed wood |  | `f.wood` |
| ★ | Vinyl or laminate planks | sq ft | Laminate | Waterproof vinyl plank | Thick, wide vinyl plank with cork back |  | `f.plank` |
| ★ | Floor tile | sq ft | Ceramic or porcelain, plain or concrete look | Slate, terracotta, large tile, hexagon or patterns | Marble, travertine, terrazzo or stone mosaics | Backer, mortar and grout. Kitchens, baths and entries. | `f.tile` |
|  | Carpet | sq ft | Builder grade with pad | Plush or textured | Wool-look or patterned loop |  | `f.carpet` |
|  | Wall paint | sq ft | One wall color | Wall color with an accent wall and trim | Premium washable paint on walls, ceiling and trim | Per square foot of wall. | `f.paint` |
|  | Wall panels and wallpaper | sq ft | Beadboard | Shiplap or board and batten | Wallpaper, wood slats or full paneling |  | `f.panel` |
|  | Feature ceiling | sq ft | Beadboard or painted planks | Tongue and groove wood | Wood beams or a coffered ceiling | A plain smooth ceiling is not a line. | `f.ceil` |
|  | Baseboard and door trim | lin ft | Simple painted, 3 inches | Tall painted, 5 inches or more | Stained wood or detailed craftsman trim |  | `f.base` |
|  | Window, up to 3 by 6 feet | each | White vinyl | Black or bronze vinyl, or a crank-out window | Wood inside, a bay, or an escape window for a bedroom |  | `f.window` |
|  | Window shades and drapes | each | Roller shades or wood blinds | Linen, velvet or blackout drapes | Shutters | One window. | `f.shade` |
|  | Inside doors | each | Hollow painted panel door | Solid door | Real wood, French or barn door |  | `f.door` |
|  | Front door | each | Painted door, plain or with a small window | Full glass, or stained wood with glass | Extra wide, double, or with side glass | With its frame, lock and trim. | `f.entry` |

### Bath (14 rows and 9 cabinets)

Cabinets. Good = Stock line: painted, shaker or flat slab doors. Better = Semi-custom line: slim shaker, raised panel or beadboard doors, or oak, maple or hickory. Best = Custom line: walnut, cherry, teak or white oak, or reeded fronts.

| | Cabinet | Sizes, each its own price | Unit | What's included | Id |
|---|---|---|---|---|---|
| ★ | Vanity cabinet | 24″, 30″, 36″, 42″, 48″, 60″, 72″, 84″ wide | each | No top, sink or faucet. Floating, on legs or a plain cabinet: the line sets the level. | `c.van.24` … |
|  | Tall linen cabinet | 18″ wide | each | About 7 feet tall. | `c.linen.18` |

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Vanity top | sq ft | White quartz, basic granite or a molded top | Veined quartz, most granite, concrete or terrazzo | Marble, quartzite, soapstone or travertine |  | `b.top` |
| ★ | Bathtub | each | Built-in tub, 60 inches, white | Freestanding oval or rectangle | Slipper, clawfoot, stone, black or copper tub, or a jetted tub | Drain and setting. Tile is in Wall and shower tile. | `b.tub` |
| ★ | Shower base and waterproofing | each | Ready-made white base | Tiled floor with a waterproof pan | Curbless tiled floor with a long drain | About 3 by 5 feet. | `b.base` |
| ★ | Wall and shower tile | sq ft | Ceramic subway or plain porcelain | Handmade look, glass, terracotta, slate or patterns | Marble, travertine or large slabs | Backer, waterproofing and grout. | `b.wtile` |
| ★ | Shower glass | set | Slim framed door, or a curtain rod | Semi-frameless, black grid or frosted glass | Frameless, reeded or extra-clear glass |  | `b.glass` |
|  | Shower head and valve | set | Wall head | Slide bar with hand shower | Ceiling rain head | With the valve in the wall. | `b.trim` |
|  | Tub faucet | each | Wall or deck spout | Deck-mounted with two handles | Floor-standing or vintage style | Freestanding tubs only. | `b.fill` |
|  | Shower niche or bench | each | One tiled niche | Wide niche with a stone shelf | Built-in tiled bench |  | `b.niche` |
|  | Bath sink | each | Oval undermount or drop-in | Vessel bowl, pedestal or wall-mounted | Long trough or stone bowl |  | `b.sink` |
|  | Bath faucet | each | Single lever | Widespread or tall modern | Wall-mounted |  | `b.faucet` |
|  | Toilet | each | Two-piece | One-piece, smooth sides, comfort height | Wall-hung, smart, or old style with a high tank |  | `b.wc` |
|  | Mirror | each | Plain or framed rectangle | Round, arched or pill shape | Full width, lighted, or a medicine cabinet |  | `b.mirror` |
|  | Towel bars and accessories | set | Basic set | Matching finish set | Solid brass, or a heated towel rail |  | `b.acc` |
|  | Bath fan | each | Quiet fan | Fan with a light | Fan with a light and heat or humidity control |  | `b.fan` |

### Lighting (23 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Hanging lights and pendants | each | Metal dome, glass globe or a flush ceiling light | Metal cone, woven shade or drum | Lantern, long linear bar or chandelier |  | `l.pend` |
| ★ | Yard lighting set | set | About 6 path lights | About 10: path lights plus uplights on trees and the house | About 16 or more: path, up, step and post lights with a controller | One yard, with power supply and wire. Use this or count the lights one by one, not both. | `l.land` |
| ★ | Pavilion light set | set | Recessed or beam spots, about 4 | Lanterns or a long hanging bar, with spots | Chandelier, beam uplights and dimmers | One covered porch or pavilion. | `l.pav` |
| ★ | Fire bowl | each | Steel or concrete, gas, hand lit | Concrete or copper, with a hidden gas line | Fire and water bowl, lit by a switch | The gas line to the yard is priced by hand. | `l.fire` |
| ★ | String lights over a patio | set | About 25 feet, hung from the house | About 50 feet, hung on posts | About 100 feet of heavy bulbs on cable, posts set in the ground |  | `l.string` |
|  | Tall pathway or post light, about 6 feet | each | Black post light | Bronze or lantern style | Large lantern or gas-look light |  | `l.tall` |
|  | Low path light, under 2 feet | each | Small black light | Brass or bronze | Large hat or decorative light | Use the yard set for a whole yard. | `l.path` |
|  | Uplight for a tree or wall | each | One small spot | Brass or bronze spot | Wide wall-wash or color-changing light |  | `l.up` |
|  | Step light | each | Surface light | Light set into the step | Lighted strip under each tread |  | `l.step` |
|  | Wall lantern | each | Simple black, under 12 inches | Larger, 12 to 18 inches, seeded glass | Over 18 inches, or gas look |  | `l.lantern` |
|  | Deck post cap light | each | Solar or plastic | Wired, black or bronze | Copper or cut glass, wired |  | `l.cap` |
|  | Light strip under a rail or wall cap | lin ft | Rope or snap-in strip | Sealed strip in a channel, dimmable | Color-changing, hidden in the stone or rail |  | `l.rail` |
|  | Light on a stone column or seat wall | each | Flat light set in the face | Lantern on top | Large lantern on top, or lit from below on all sides | The column or wall itself is not included. | `l.column` |
|  | Torch or gas lantern | each | Flame-look electric torch | Gas torch on a post | Copper gas lantern with a hidden gas line |  | `l.torch` |
|  | Color-changing roofline lights | lin ft | White only, along the front | Color-changing, run by phone | Color-changing in a hidden metal channel, all around |  | `l.roof` |
|  | Pool or fountain light | each | White | Color-changing | Color-changing with scenes that match the yard |  | `l.pool` |
|  | Bar and counter glow | lin ft | Strip under the counter edge | Strip in a channel, dimmable | Color-changing under the counter and at the toe-kick |  | `l.glow` |
|  | Light controller | each | Timer with a light sensor | Phone control, a few zones | Scenes for the whole yard, music and fire |  | `l.ctrl` |
|  | Yard power supply and wire run | each | Small, plugs into an outlet nearby | Medium, wire buried up to about 100 feet | Large or two supplies, with a new outlet or circuit | Already in the yard lighting set. | `l.power` |
|  | Bath vanity lights | each | Bar light over the mirror | Glass or tube sconces | Small pendants beside the mirror |  | `l.van` |
|  | Recessed lights | each | Basic, 6 inches | Slim, 4 inches, dimmable | Smart or color-changing | Inside or on a porch. | `l.can` |
|  | Under-cabinet lights | lin ft | Plug-in strips | Wired strips with a dimmer | Built-in channel with toe-kick lights |  | `l.under` |
|  | Ceiling fan | each | White or black, about 52 inches | Wood blades with a light, about 60 inches | Large outdoor fan, 72 inches or more |  | `l.fan` |

### Outdoor (27 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Covered porch or pavilion | sq ft | Shed or flat roof, painted posts | Gable or hip roof, cedar or fir posts | Heavy timber frame with trusses | Posts, beams, roof and footings. Ceiling boards are their own row. | `o.cover` |
| ★ | Pergola | sq ft | Treated or painted wood | Cedar or stained beams | Heavy timber or an opening louvered roof |  | `o.perg` |
| ★ | Patio | sq ft | Broom-finish or smooth concrete | Stamped, colored or pebble concrete, concrete pavers or brick | Bluestone, flagstone, travertine or large porcelain |  | `o.patio` |
| ★ | Deck | sq ft | Treated wood | Cedar or composite | Premium composite or ipe hardwood | Framing and footings. Rails and steps are their own rows. | `o.deck` |
| ★ | Outdoor kitchen base | lin ft | Stucco or painted brick | Stacked stone or red brick | Natural stone, with steel or teak doors | No top and no appliances. | `o.kit` |
| ★ | Grill or main cooker | each | 30-inch gas, charcoal or a griddle | 36-inch gas, kamado or smoker | 42-inch gas, pizza oven or hibachi |  | `o.grill` |
| ★ | Outdoor fireplace | each | Small fireplace, about 5 feet tall | Tapered stone chimney with a hearth, or a long modern gas flame | Full-height stone with a chimney |  | `o.fire` |
| ★ | Fire pit | each | Round block or stone, wood burning, about 4 feet | Square stone with gas | Gas fire table |  | `o.pit` |
| ★ | Pool | sq ft | White plaster, plain rectangle | Colored or pebble finish, sun shelf and steps | Pebble finish, raised walls or a natural shape | Per square foot of water, with equipment. | `o.pool` |
|  | Spa or water feature | each | Pair of water bowls | Falling-water wall or a tiered fountain | Raised spa or rock waterfall |  | `o.spa` |
|  | Pool edge | lin ft | Concrete | Travertine or brick | Bluestone or limestone |  | `o.cop` |
|  | Porch ceiling boards | sq ft | White or painted boards | Pine or fir, stained | Cedar, oak or walnut |  | `o.ceil` |
|  | Screens and glass sides | sq ft | Screens | Screens over a low wall | Glass panels |  | `o.screen` |
|  | Outdoor countertop | sq ft | Concrete | Granite or porcelain slab | Soapstone, limestone or leathered granite |  | `o.ktop` |
|  | Side burner, sink, drawers | each | Steel doors, drawers or trash pull-out | Side burner or sink | Power burner, warming drawer or ice maker |  | `o.kx` |
|  | Outdoor fridge | each | Steel-door fridge, 24 inches | Glass-door or drawer fridge | Beer tap or wine cooler |  | `o.cold` |
|  | Stone or brick facing | sq ft | Stucco or thin brick | Stacked ledgestone | Fieldstone, river rock or cut limestone | Fireplaces, chimneys, post bases. | `o.stone` |
|  | Deck and porch rail | lin ft | Wood, 36 inches tall | Black iron or composite | Cable or glass |  | `o.rail` |
|  | Steps | lin ft | Wood or concrete | Brick or pavers | Stone treads | Per foot of step. | `o.steps` |
|  | Seat wall or garden wall, up to 2 feet | lin ft | Block | Stucco or brick | Natural stone | Taller walls hold back soil and are priced by hand. | `o.wall` |
|  | Fence, 4 to 6 feet tall | lin ft | Wood boards, pickets, split rail or chain link | Vinyl, flat wood slats, boards on both sides, a lattice top or wire panels in a wood frame | Black iron or aluminum | Gates are not in it. | `o.fence` |
|  | Gravel or turf | sq ft | Pea gravel | Packed stone fines | Artificial grass |  | `o.ground` |
|  | Shrubs and flowers | each | Flowers and grasses | Small shrubs | Large shrubs, 3 feet or more |  | `o.shrub` |
|  | Trees and boulders | each | Young tree, about 6 feet | About 10 feet, or a boulder | 12 feet or more |  | `o.tree` |
|  | Patio door | each | Single glass door | French doors, about 6 feet wide | Wide sliding glass wall, 9 feet or more |  | `o.door` |
|  | Outdoor TV | each | 55 inches or smaller | 65 to 75 inches | 85 inches or larger, or a video wall |  | `o.tv` |
|  | Outdoor furniture | set | Dining table and chairs | Sofa and chairs | Both, or a large sectional | Only when we are buying it for them. | `o.furn` |

### Garage (7 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Garage floor | sq ft | Sealed, stained or polished concrete | Flake epoxy, wood-look planks or rubber | Metallic epoxy or tile |  | `g.floor` |
| ★ | Garage door, two cars, 16 feet wide | each | Raised panel, steel | Carriage style | Glass and aluminum, or a flush wood look |  | `g.door2` |
| ★ | Garage door, one car, 8 to 10 feet wide | each | Raised panel, steel | Carriage style | Glass and aluminum, or a flush wood look |  | `g.door1` |
| ★ | Bar, about 8 feet | each | Bar counter | Bar counter with a wood or stone front | Full bar: back bar, lit shelves, sink and stools |  | `g.bar` |
|  | Garage storage | lin ft | Shelves | Wall and base cabinets | Full cabinet wall with a workbench |  | `g.cab` |
|  | Games | each | Darts, cornhole or hoop | Foosball, poker table or arcade | Pool table or shuffleboard | Only when we are buying it for them. | `g.game` |
|  | Finish walls and ceiling | sq ft | Drywall, taped and painted, or an open ceiling painted | Insulated drywall, painted | Insulated, with wood, metal or slotted panels |  | `g.wall` |

### Attic (11 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
| ★ | Finish an attic room | sq ft | Insulation, drywall and paint | Plus knee-wall storage and better trim | Plus wood ceiling and built-ins | Per square foot of floor. Flooring, lights and doors are their own rows. | `a.room` |
| ★ | Stairs to the attic | each | Pull-down ladder | Closed staircase, carpeted or painted | Open staircase, wood treads | The railing is its own row. | `a.stair` |
| ★ | Water and drain lines for a new attic bath | each | Right above a bath or kitchen | Short run across the floor | Long run, or with a pump | Fixtures and tile are in Bath. | `a.bath` |
|  | Strengthen the attic floor | sq ft | Subfloor over good joists | Double up the joists | New floor joists or a beam |  | `a.joist` |
| ★ | Built-in storage under the eaves | lin ft | Small doors or open cubbies | Bookshelves or drawers | Window seat, or a whole wall of drawers and doors | Per foot along the low wall. | `a.eave` |
| ★ | Small kitchen, about 5 feet | each | Sink, small refrigerator and a shelf | Plus a two-burner cooktop and a microwave drawer | Stone splash, hidden refrigerator and wine cooler | Cabinets, top and appliances together. | `a.kit` |
|  | Stair and loft railing | lin ft | Painted or stained wood | Iron between wood or metal rails | Cables, glass or oak slats | Inside the house. | `a.rail` |
|  | Wood beams on the ceiling | lin ft | One boxed beam along the ridge | Beams across the room | Timber trusses with king posts |  | `a.beam` |
|  | Attic window | each | New end-wall window | Roof skylight | Dormer with a window |  | `a.light` |
|  | Heat and air | each | Extend the ducts | One-zone mini split | Two or more zones, or a new unit | Also for garages and porches made into rooms. | `a.hvac` |
|  | Closets and storage | each | Knee-wall door | Closet with shelves | Built-in drawers and shelves |  | `a.store` |

### Whole project (4 rows)

| | Row | Unit | Good | Better | Best | What's included | Id |
|---|---|---|---|---|---|---|---|
|  | Tear-out and haul-away, one room | each | Fixtures and cabinets only | Full room down to the drywall | Down to the studs |  | `p.demo` |
|  | Move or add plumbing, one room | each | Same spots, new valves | Move one or two fixtures | New layout |  | `p.plumb` |
|  | Move or add wiring, one room | each | Same spots, new devices | New lights and a few circuits | New layout or a panel upgrade |  | `p.elec` |
|  | Permits, protection and cleanup, one job | each | Cleanup and floor protection | Plus a permit | Plus drawings or an engineer |  | `p.care` |
<!-- /ROWS -->
