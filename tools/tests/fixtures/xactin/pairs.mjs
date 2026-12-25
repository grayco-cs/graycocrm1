// pairs.mjs — made-up pairs of estimates (ours / the adjuster's) with the truth: which lines are the same work. Made-up prices and names.
// Every kind of difference an adjuster makes, one per group, then all together. Used by test_XACTCMP_fn.mjs.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const r2 = v => Math.round(v * 100) / 100;
// key, unit, price, [per-room quantity kind], our words, other words the other side uses
export const ITEMS = [
  ['drywall', 'SF', 3.28, 'wall', 'R&R 1/2" drywall - hung, taped, floated, ready for paint', ['R&R 1/2" drywall - hung, taped, ready for texture', 'R&R Sheetrock 1/2" - hung, taped, floated']],
  ['drywall58', 'SF', 3.61, 'ceil', 'R&R 5/8" drywall - hung, taped, ready for texture - ceiling', ['R&R 5/8" drywall ceiling - hung, taped, floated, ready for paint']],
  ['base', 'LF', 4.09, 'perim', 'R&R Baseboard - 3 1/4"', ['R&R Baseboard - 3 1/4" MDF w/profile', 'R&R Base board - 3 1/4"']],
  ['shoe', 'LF', 1.62, 'perim', 'R&R Base shoe', ['R&R Quarter round - 3/4"', 'R&R Base shoe or quarter round']],
  ['paintw', 'SF', 1.12, 'wall', 'Seal/prime then paint the walls (2 coats)', ['Paint the walls - two coats', 'Seal the walls w/PVA primer and paint - 2 coats']],
  ['paintc', 'SF', 1.08, 'ceil', 'Seal/prime then paint the ceiling (2 coats)', ['Paint the ceiling - two coats', 'Seal the ceiling w/PVA primer and paint - 2 coats']],
  ['paintb', 'LF', 1.55, 'perim', 'Seal & paint baseboard - two coats', ['Paint baseboard - two coats', 'Seal & paint baseboard, oversized - two coats']],
  ['insul', 'SF', 1.09, 'wall', 'Batt insulation - 4" - R13 - paper / foil faced', ['Batt insulation - 4" - R13 - unfaced batt', 'Insulation batts 4" R13']],
  ['lvp', 'SF', 7.92, 'floor', 'R&R Vinyl plank flooring', ['R&R Luxury vinyl plank (LVP) flooring', 'R&R Vinyl plank flooring - Standard grade']],
  ['carpet', 'SF', 3.94, 'floor', 'Carpet', ['Carpet - Standard grade', 'Carpet installed']],
  ['pad', 'SF', 0.92, 'floor', 'Carpet pad', ['Carpet pad - 1/2" rebond', 'Carpet cushion']],
  ['toilet', 'EA', 412.5, 'one', 'Toilet - Detach & reset', ['Detach & Reset Toilet', 'Toilet - Remove & reset']],
  ['vanity', 'LF', 238.4, 'few', 'R&R Vanity', ['R&R Vanity - Standard grade', 'R&R Bathroom vanity cabinet']],
  ['sink', 'EA', 301.2, 'one', 'Sink - single - Detach & reset', ['Detach & Reset Sink - single basin']],
  ['lower', 'LF', 268.3, 'few', 'R&R Cabinetry - lower (base) units', ['R&R Cabinets - lower (base) units', 'R&R Lower kitchen cabinets']],
  ['upper', 'LF', 214.7, 'few', 'R&R Cabinetry - upper (wall) units', ['R&R Cabinets - upper (wall) units', 'R&R Upper cabinets']],
  ['granite', 'SF', 78.1, 'few', 'R&R Countertop - Granite or Marble', ['R&R Granite countertop', 'Countertop - granite or marble - remove & replace']],
  ['door', 'EA', 388.9, 'one', 'R&R Interior door unit', ['R&R Interior door - prehung unit', 'R&R Int. door unit']],
  ['casing', 'LF', 3.87, 'perim2', 'R&R Casing - 2 1/4"', ['R&R Door casing - 2 1/4"', 'R&R Trim casing 2 1/4"']],
  ['paintd', 'EA', 44.2, 'one', 'Paint door slab only - 2 coats (per side)', ['Paint door slab only - two coats']],
  ['outlet', 'EA', 19.6, 'few', 'R&R Outlet', ['R&R Outlet or switch', 'R&R Receptacle outlet']],
  ['light', 'EA', 88.4, 'one', 'Light fixture - Detach & reset', ['Detach & Reset Light fixture']],
  ['contents', 'EA', 96.1, 'one', 'Contents - move out then reset', ['Contents - move out then reset - Small room', 'Content manipulation - move out and reset']],
  ['mask', 'SF', 0.31, 'floor', 'Floor protection - self-adhesive plastic film', ['Floor protection - plastic and tape - 10 mil', 'Mask and cover floor - plastic film']],
  ['anti', 'SF', 0.33, 'floor', 'Apply plant-based anti-microbial agent to the floor', ['Apply anti-microbial agent to the surface area', 'Antimicrobial agent applied to floor']],
  ['airm', 'EA', 34.1, 'few', 'Air mover (per 24 hour period) - No monitoring', ['Air movers - per 24 hours', 'Air mover axial fan (per 24 hour period) - No monitoring']],
  ['dehu', 'EA', 96.6, 'few', 'Dehumidifier (per 24 hour period) - 110-159 ppd - No monitoring', ['Dehumidifier (per 24 hour period) - Large - No monitoring', 'Dehu LGR large per 24 hours']],
];
// a second list of items nobody tuned the matcher on (the honest number)
export const OTHER = [
  ['subfl', 'SF', 4.12, 'floor', 'R&R Sheathing - plywood - 3/4" - tongue and groove', ['R&R Plywood subfloor 3/4" T&G', 'R&R Sheathing - plywood - 3/4"']],
  ['tilefl', 'SF', 15.8, 'floor', 'R&R Tile floor covering', ['R&R Ceramic/porcelain tile floor', 'R&R Tile floor covering - High grade']],
  ['cbu', 'SF', 5.33, 'floor', 'R&R 1/2" Cement board', ['R&R Cement backer board 1/2"', 'Tile backer 1/2" cement board']],
  ['surround', 'SF', 24.6, 'few', 'R&R Tile tub surround - 60 to 75 SF', ['R&R Tub surround tile', 'R&R Tile shower - 61 to 100 SF']],
  ['hard', 'SF', 11.2, 'floor', 'R&R Oak flooring - #1 common - no finish', ['R&R Hardwood oak floor unfinished', 'R&R Oak flooring - select grade - no finish']],
  ['sandf', 'SF', 4.6, 'floor', 'Sand, stain, and finish wood floor', ['Refinish hardwood floor - sand, stain & 3 coats', 'Sand & finish wood floor']],
  ['crown', 'LF', 6.4, 'perim', 'R&R Crown molding - 4 1/4"', ['R&R Crown moulding 4 1/4"', 'R&R Crown molding - 4 1/4" hardwood']],
  ['stud', 'LF', 9.7, 'perim', 'R&R Stud wall - 2" x 4" x 8\' - 16" oc', ['R&R 2x4 stud wall 8\' tall', 'Framing - interior wall 2" x 4" 16" oc']],
  ['hvacr', 'EA', 33.1, 'one', 'R&R Heat/AC register - Mechanically attached', ['Heat/AC register - Detach & reset', 'R&R HVAC register']],
  ['wh', 'EA', 1388, 'one', 'R&R Water heater - 50 gallon - Gas - 6 yr', ['R&R Water heater 50 gal gas', 'R&R Water heater - 40 gallon - Gas - 6 yr']],
  ['disp', 'EA', 211, 'one', 'R&R Garbage disposer', ['Garbage disposal - remove & replace', 'R&R Disposer 1/2 HP']],
  ['dish', 'EA', 164, 'one', 'Dishwasher - Detach & reset', ['Detach & reset dishwasher', 'Dishwasher - remove & reset']],
  ['blind', 'EA', 88, 'few', 'R&R Window blind - horizontal or vertical', ['Window blinds - R&R', 'Window blind - Detach & reset']],
  ['ext', 'SF', 0.62, 'floor', 'Water extraction from carpeted floor - Category 2 water', ['Extract water from carpet - Cat 2', 'Water extraction from carpeted floor']],
  ['tearw', 'SF', 1.34, 'wall', 'Tear out wet drywall, cleanup, bag for disposal - Cat 2', ['Tear out wet drywall, cleanup, bag - Cat 3', 'Remove wet drywall and bag for disposal']],
  ['scrub', 'DA', 78, 'few', 'Negative air fan/Air scrubber (24 hr period) - No monit.', ['Air scrubber per 24 hours', 'Neg. air fan/Air scrub. (24 hr period) - No monit.']],
  ['deod', 'SF', 0.41, 'floor', 'Deodorize building - Hot thermal fog', ['Thermal fog deodorization', 'Deodorize - thermal fogging']],
  ['ssoot', 'SF', 0.55, 'wall', 'Clean the walls and ceiling - Heavy', ['Clean soot from walls and ceiling', 'Clean walls & ceiling']],
];
const LISTS = { tuned: ITEMS, other: OTHER };
export const ROOF = [['tear', 'SQ', 74.2, 'Tear off, haul and dispose of comp. shingles - Laminated', ['Tear off, haul & dispose of architectural shingles', 'Remove Laminated - comp. shingle rfg. - w/out felt']], ['shing', 'SQ', 262.4, 'Laminated - comp. shingle rfg. - w/out felt', ['Laminated - comp. shingle roofing - w/out felt', 'Architectural shingles - install']], ['felt', 'SQ', 42.9, 'Roofing felt - 15 lb.', ['Roofing felt - 30 lb.', 'Roofing underlayment - 15 lb felt']], ['drip', 'LF', 3.11, 'Drip edge', ['R&R Drip edge', 'Drip edge/gutter apron']], ['ridge', 'LF', 7.42, 'Hip / Ridge cap - Standard profile - composition shingles', ['Ridge cap - composition shingles', 'Hip/ridge cap composition shingles']], ['vent', 'LF', 11.9, 'Continuous ridge vent - shingle-over style', ['R&R Continuous ridge vent - shingle-over style']], ['boot', 'EA', 62.3, 'Flashing - pipe jack', ['R&R Flashing - pipe jack', 'Pipe jack flashing']], ['start', 'LF', 2.95, 'Asphalt starter - universal starter course', ['Starter course - asphalt universal']], ['ice', 'SF', 2.31, 'Ice & water barrier', ['Ice & water shield membrane']], ['gutter', 'LF', 9.8, 'R&R Gutter / downspout - aluminum - up to 5"', ['R&R Gutter - aluminum - up to 5"']]];
const DECOY = [['R&R Closet shelf and rod package', 'LF', 22.4], ['R&R Smoke detector', 'EA', 71.3], ['R&R Mirror - 1/4" plate glass', 'SF', 16.9], ['Final cleaning - construction - Residential', 'SF', 0.42], ['Haul debris - per pickup truck load - including dump fees', 'EA', 168.2], ['Refrigerator - Remove & reset', 'EA', 58.8], ['R&R Window blind - PVC - 1"', 'EA', 92.7], ['Emergency service call - during business hours', 'EA', 186.4], ['R&R Bathtub', 'EA', 1104.6], ['Electrical - Labor Minimum', 'EA', 221.5], ['Drywall - Labor Minimum', 'EA', 318.3], ['Texture drywall - light hand texture', 'SF', 0.78], ['R&R Backsplash addition', 'SF', 21.6], ['Containment Barrier/Airlock/Decon. Chamber', 'SF', 1.14], ['Equipment setup, take down, and monitoring (hourly charge)', 'HR', 64.8], ['Dumpster load - Approx. 20 yards', 'EA', 512.0], ['R&R Crown molding - 3 1/4"', 'LF', 6.4], ['R&R Wallpaper', 'SF', 3.9]];
const ROOMS = [['Kitchen', 'Kitchen/Dining'], ['Hall Bath', 'Bathroom'], ['Master Bedroom', 'Primary Bedroom'], ['Living Room', 'Living Rm'], ['Hallway', 'Hall'], ['Bedroom 2', 'Bed 2'], ['Laundry Room', 'Utility']];
export function make(kind, seed, list = 'tuned') {
  const ITEMS = LISTS[list];
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], G = [], C = [], truth = [], roomsG = [], roomsC = []; let n = 0, gid = 0, cid = 0;
  const all = kind === 'everything', on = (k, p = 0.3) => kind === k ? true : all && R() < p, drift = kind === 'price month' || all ? 0.94 + R() * 0.04 : 1, words = kind === 'words' || all, nm = kind === 'room names' || all;
  const L = (P, pre, id, room, desc, qty, unit, price, x = {}) => { const base = r2(qty * price), tax = r2(base * 0.04), op = x.noop ? 0 : r2((base + tax) * 0.2), rcv = r2(base + tax + op), dep = x.dep ? r2(rcv * 0.15) : 0, l = Object.assign({ id: pre + id, line: String(id), room, desc, qty, unit, unitPrice: price, tax, op, rcv, dep, acv: r2(rcv - dep), recoverable: true, cat: '', sel: '', page: 3 + Math.floor(id / 14) }, x.f || {}); P.push(l); return l.id; };
  const g = (room, d, q, u, p) => L(G, 'g', ++gid, room, d, q, u, p), c = (room, d, q, u, p) => L(C, 'c', ++cid, room, d, q, u, r2(p * drift), { noop: kind === 'O&P left out' || (all && seed % 3 === 0), dep: kind === 'depreciation' || all });
  const rooms = ROOMS.slice().sort(() => R() - 0.5).slice(0, 4), paintIds = { paintw: [], paintc: [] }, paintQ = { paintw: 0, paintc: 0 }, lumpPaint = kind === 'one line for many rooms' || (all && seed % 2 === 0);
  rooms.forEach(rm => {
    const w = 8 + Math.floor(R() * 9), l = 9 + Math.floor(R() * 10), S = { floor: w * l, ceil: w * l, perim: 2 * (w + l), wall: 2 * (w + l) * 8, perim2: 34, one: 1, few: 2 + Math.floor(R() * 4) }, gn = rm[0], cn = nm ? rm[1] : rm[0]; const sz = { floorSF: S.floor, wallSF: S.wall }; roomsG.push({ name: gn, ...sz }); if (!nm || R() < 0.6) roomsC.push({ name: cn, ...sz });
    ITEMS.slice().sort(() => R() - 0.5).slice(0, 11).forEach(it => {
      const [k, u, p, qk, d, alts] = it, q = S[qk]; let cd = words ? pick(alts) : d, cq = q, cu = u, cr = cn;
      if (on('took out', 0.12) && R() < 0.35) return void g(gn, d, q, u, p);
      if (lumpPaint && paintIds[k]) { paintIds[k].push(g(gn, d, q, u, p)); paintQ[k] += q; return; }
      if (on('quantity cut') && /SF|LF/.test(u)) cq = r2(q * pick([0.5, 0.75, 0.9]));
      if (on('waste', 0.2) && u === 'SF' && qk === 'floor') { truth.push([[g(gn, d, r2(q * 1.1), u, p)], [c(cr, cd, q, cu, p)]]); return; }
      if (on('units', 0.25) && u === 'SF' && qk === 'floor') { cu = 'SY'; const id = g(gn, d, q, u, p); truth.push([[id], [c(cr, cd, r2(cq / 9), 'SY', p * 9)]]); return; }
      if (on('remove and install apart', 0.35) && /^R&R/.test(cd)) { const id = g(gn, d, q, u, p), bare = cd.replace(/^R&R /, ''); truth.push([[id], [c(cr, 'Remove ' + bare, cq, cu, r2(p * 0.2)), c(cr, bare, cq, cu, r2(p * 0.8))]]); return; }
      if (on('one line split', 0.15) && /SF|LF/.test(u)) { const id = g(gn, d, q, u, p), a = r2(q * 0.4); truth.push([[id], [c(cr, cd, a, cu, p), c(cr, cd, r2(q - a), cu, p)]]); return; }
      if (on('moved to another room', 0.08) && R() < 0.4) { const o = pick(rooms.filter(x => x !== rm)); cr = nm ? o[1] : o[0]; }
      truth.push([[g(gn, d, q, u, p)], [c(cr, cd, cq, cu, p)]]);
    });
    if (kind === '2 ft and 4 ft' || (all && R() < 0.5)) truth.push([[g(gn, 'R&R 1/2" drywall - hung, taped, with 4\' tall flood cut', S.perim, 'LF', 13.1)], [c(cn, 'R&R 1/2" drywall - hung, taped, with 2\' tall flood cut', S.perim, 'LF', 7.9)]]);
    if (kind === 'minimum charges' || all) { if (R() < 0.6) truth.push([[g(gn, 'Drywall - Labor Minimum', 1, 'EA', 318.3)], [c(cn, words ? 'Drywall labor minimum' : 'Drywall - Labor Minimum', 1, 'EA', 318.3)]]); else g(gn, 'Finish Carpentry - Labor Minimum', 1, 'EA', 194.2); }
    if (on('they added', 0.5)) for (let i = 0; i < 2; i++) { const x = pick(DECOY); c(cn, x[0], x[1] === 'EA' ? 1 : 40 + Math.floor(R() * 60), x[1], x[2]); }
    if (on('took out', 0.5)) { const x = pick(DECOY.slice(0, 9)); if (!C.some(l => l.desc === x[0])) g(gn, x[0], x[1] === 'EA' ? 1 : 25, x[1], x[2]); }
  });
  if (lumpPaint) Object.keys(paintIds).forEach(k => { if (paintIds[k].length) { const it = ITEMS.find(x => x[0] === k); truth.push([paintIds[k], [c('Whole house', it[4], paintQ[k], it[1], it[2])]]); } });
  if (kind === 'roof' || all) { roomsG.push({ name: 'Dwelling Roof' }); ROOF.forEach(([k, u, p, d, alts]) => { const q = u === 'SQ' ? 24.67 : u === 'EA' ? 4 : 180, cd = R() < 0.6 ? pick(alts) : d, rr = nm ? 'Roof1' : 'Dwelling Roof'; if (R() < 0.15) return void g('Dwelling Roof', d, q, u, p); const sf = u === 'SQ' && R() < 0.3; truth.push([[g('Dwelling Roof', d, q, u, p)], [sf ? c(rr, cd, r2(q * 100), 'SF', p / 100) : c(rr, cd, u === 'SQ' && R() < 0.4 ? r2(q * 0.9) : q, u, p)]]); }); }
  const T = (P, x = {}) => { const s = k => r2(P.reduce((t, l) => t + l[k], 0)), rcv = s('rcv'), dep = s('dep'); return { rcv, tax: s('tax'), op: s('op'), dep, recDep: dep, nonRecDep: 0, acv: r2(rcv - dep), lineItems: r2(rcv - s('tax') - s('op')), deductible: 1000, ...x }; };
  C.sort(() => R() - 0.5); return { ours: { id: 'G', lines: G, totals: T(G), rooms: roomsG }, theirs: { id: 'C', lines: C, totals: T(C), rooms: roomsC }, truth };
}
export const KINDS = ['the same', 'words', 'price month', 'room names', 'quantity cut', 'waste', 'units', 'remove and install apart', 'one line split', 'one line for many rooms', 'took out', 'they added', 'moved to another room', '2 ft and 4 ft', 'minimum charges', 'O&P left out', 'depreciation', 'roof', 'everything'];
