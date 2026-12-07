# PlanBuilder roadmap

The first build is the foundation: drawing, levels, 3D, catalog and estimate all work and agree with each other. Each phase below adds on top of it. Order is a proposal; change it to what pays first.

## Phase 1: done (this build)
- 2D plan editor: walls with typed lengths, rectangle and shaped rooms, doors / windows on walls, placed products, roof sections, measure, snapping (grid, corners, wall lines, 15° angles), undo / redo, split / flip / stretch walls.
- Levels (multi-story), the level below shown as a guide.
- 3D: walls with real door and window openings, room floors and wall colors, doors, windows, garage doors, cabinets / fixtures / appliances, gable / hip / shed / flat roofs with pitch and overhang, parapets, cutaway, walk-through, click-to-select, picture and .glb export.
- Catalog: 72 starting products, add / edit / delete, colors, pictures as 3D textures, CSV import / export.
- Estimate: floors, paint, drywall, siding, baseboard, doors, windows, products, roof covering + accessories + tear-off, hand-added lines, tax, overhead & profit, CSV and print / PDF.
- Projects: templates, save in the browser, export / import.

## Phase 2: shared and connected to the CRM
- Done: **CRM prices**. PlanBuilder reads the CRM's Rate Book, Products, Labor Rates and tax / margin in the same browser and prices linked products and Studio rates from them.
- Done (patch PBEST): **one price book** with the Estimate Builder (typed prices go both ways, placeholders are marked and not priced on a job's plan, online prices are proposals approved in 💲 Price changes); plans tied to a CRM job / lead and saved in the CRM's cloud; the plan's estimate is an Estimate Builder estimate on the job that follows the plan (keeping what people changed there); 📐 Open plan / Open in Estimate Builder.
- Next: product links in the cloud for the whole team (today each browser keeps its own links); pictures of a plan in the CRM's file store.
- Next: read prices straight from the CRM's cloud database with the CRM sign-in, so the latest prices arrive even when the CRM has not been opened in that browser; keep the product links in the cloud so the team shares them.
- Sign in with the GrayCo CRM login; save projects and the catalog in the CRM's database (like RoofScout) so the whole team sees them on any device.
- Link a plan to a CRM job / lead / claim; open it from the job; push the estimate into the CRM estimate builder and proposal PDF.
- A 📐 PlanBuilder tab inside the CRM.
- Trace over a picture: load a PDF / photo / satellite image (RoofScout) as an underlay at a known scale and draw on top.

## Phase 3: roofs like a roof report
- One roof from the whole footprint (L, T, U shapes) with valleys and hips worked out automatically; dormers; different pitches per face.
- Roof diagram page with every edge length and pitch (ridge, hip, valley, rake, eave, step flashing, wall flashing).
- Gutters / downspouts, vents, skylights, chimneys and their flashing.

## Phase 4: insurance tools
- Done so far: imported price lists (Xactimate exports or supplier lists), Xactimate codes on products, R&R / replace / remove, room-by-room layout, Xactimate-ready line-item export.
- Sending the sketch and line items straight into Xactimate (ESX) through Verisk's partner program, if GrayCo is approved for it.
- Your own line-item codes per catalog product; remove / replace / detach-reset lines; depreciation, ACV / RCV, recoverable depreciation.
- Done: damage marking of the affected area (wet floor / ceiling shapes, flood cuts per wall, source of loss pin), moisture map + drying log + equipment-days, repairs per room, the customer *Drying & repairs* view (not in the portal yet), best-effort ESX / estimate PDF / MICA-style imports. Next: test the importers on real ESX and MICA files from the owner; roof-face damage; CompanyCam photos pinned to the plan; embed `renderDryingView` in the GrayCo Portal.
- Scope sheet and supplement tracking (what was added after the first estimate, why).
- Room-by-room report the way adjusters read it.

## Phase 5: building detail
- Stairs tool, cabinet runs that fill a wall, countertop SF, tile per wall (backsplash, tub / shower walls).
- Framing takeoff: studs, plates, headers, sheathing, house wrap, insulation; trusses / rafters; foundation and concrete. *(First pass done in Studio; next: hip / valley framing, point loads, rebar by weight, beam sizing by load.)*
- Electrical, plumbing and HVAC symbols with counts.

## Done since the first build
- Existing / new / demolish phases with before / after; tracing over a picture; architectural styles with roof framing; auto-furnish and decor; renditions; room and house photos; walk-through with walls, room cards and lights; editing in 3D; damage marking; entered estimates with GrayCo price memory; customer view with no prices. Studio: systems budget, x-ray / explode / cutaway, 16-step build timeline, structure and MEP figured from the drawing.

## Done 12/7 (owner: "much more realistic with layers seeing through layers, pricing etc.")
- Model layers in 3D and 2D (foundation, framing, MEP, walls & drywall, roof, finishes, furniture & fixtures, site, annotations) with show / hide, opacity and ◎ X-ray; framing, foundation and MEP from the drawing; ambient occlusion on desktops.
- 💲 Pricing panel: the estimate by layer with subtotals, unit prices typed per plan, "— no price" lines counted and kept out of the total.
- Water / fire damage (mitigation) hidden behind `FEATURES.mitigation` until it is good. Next: make it good, then turn the flag on.
- Next: per-room MEP from plan symbols, layer presets (e.g. "rough-in walk"), saved camera views per layer set.

## Phase 6: selling with it
- Customers saving their own renditions from the GrayCo Portal (needs the shared database of Phase 2).
- 360° room photos placed in the walk-through.
- Good / better / best options on the same plan with price differences.
- Done: realistic 3D (Present look, storefront pieces, site dressing, detailed fixtures, landscaping patterns, pools). Next: screen-space ambient occlusion on desktops, saved camera views, a walk-through video, customers picking materials on the Portal (every look is already a catalog id).
- Customer view in the GrayCo Portal: 3D model and selections, approve options online.

## Phase 7: commercial
- Ceiling grids, storefront systems, demising walls, door hardware schedules.
- ADA clearance checks, egress / occupancy notes.
- Done: **plan sets** — whole architect PDF sets read from the vector drawing (scale, sheet index, levels, heights, ceilings, schedules, demising walls), every discipline as a layer (grid / columns / beams / footings → Studio steel, ducts and units → HVAC, fixtures, lights and panels, heads, site paving and utilities), questions instead of guesses. Next: curved walls, SHX-stroked text (OCR), single-line MEP sizes, scans read by OCR, storefront systems priced by the mullion.
- DXF / DWG import and export for architects. *(Done: DXF with door swings from arcs and dimension text checking the scale, PDF plan sets with page picking, pictures, IFC (plan + 3D reference), SketchUp / glb / obj / dae / fbx as 3D references, build standards with plan schedules and notes winning. Next: DXF export, DWG direct (needs a reader that is not GPL), angled walls from pictures, IFC curtain walls and curved walls, AutoCAD TABLE schedules.)*
