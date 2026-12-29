/* ============================================================================
   bid-filter.js — the always-on CONSTRUCTION GATE for public bids (patch BIDFILTER).

   Owner: "we shouldn't get these leads, only construction leads."
   A bid becomes a lead only when its title (or, if the title says nothing, its description) shows construction,
   renovation, repair or maintenance of buildings or sites. Purchases, equipment, vehicles, supplies and
   services are skipped. The gate runs even when the "All public bids" switch (settings.allBids) is on — that
   switch now means "all construction bids, any trade" and only lifts the keyword requirement.

   Precedence, first match wins (text is lower-cased, punctuation → spaces, "bldg"/"reno"… spelled out):
     1. CLEAR construction-work phrase (renovation, construction of, reroof, roof replacement, replacement of
        roof/windows/HVAC…, demolition, abatement, restoration, paving, design-build, CMAR, JOC, CSI division,
        NAICS 236/237/238 …)                                              → LEAD   (beats every purchase / vehicle / service word)
     2. "installation of …" / "<thing> installation" / "furnish and install" / "supply and install <building word>"
        — unless a HARD non-construction word is present (a vehicle, software, copier …) → LEAD
     3. a HARD non-construction word (loader, truck, vehicle, janitorial, software, mowing, consulting …)  → SKIP
     4. a purchase / supply / rental word (purchase, supplies, materials, equipment, lease …):
          · with a trade word AND the word "work", "works", "labor" or "contractor"      → LEAD
          · with a trade word AND a work word (replacement, repair, install …) when it is
            only an equipment / rental word (HVAC equipment replacement)                 → LEAD
          · otherwise                                                                    → SKIP
     5. a trade word (roof, HVAC, concrete, paving, building, facility …)                → LEAD
     6. nothing at all                                                                   → SKIP (unclear: not construction)
   The owner's own words (settings.keywords / settings.exclude) join the trade list / the HARD list.
   Exported lists are plain words ("renovat*" = any ending) so the CRM can show them.
   ========================================================================== */
'use strict';
const EW = require('./envwords.js');   /* patch LEADBOTH */

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── the lists ─────────────────────────────────────────────────────────────── */
/* trade / building words: a bid about one of these is construction-ish when nothing above says otherwise */
const INCLUDE = ['roof', 'roofing', 'reroof', 're-roof', 'shingle', 'tpo', 'epdm', 'hvac', 'mechanical', 'plumbing', 'electrical', 'paving', 'pavement', 'asphalt', 'concrete', 'masonry', 'brick',
  'drywall', 'painting', 'paint', 'flooring', 'floor', 'carpet', 'tile', 'ceiling', 'insulation', 'windows', 'window', 'doors', 'door', 'siding', 'gutters', 'gutter', 'fencing', 'fence',
  'site work', 'sitework', 'grading', 'drainage', 'storm drain', 'parking lot', 'parking garage', 'sidewalk', 'curb', 'canopy', 'awning', 'structural', 'steel', 'carpentry', 'millwork', 'casework',
  'waterproofing', 'sealant', 'caulking', 'cmu', 'restroom', 'bathroom', 'kitchen', 'gym floor', 'bleachers', 'bleacher', 'playground', 'storm shelter', 'generator', 'building', 'buildings', 'facility', 'facilities',
  'construction', 'renovation', 'remodel', 'addition', 'alteration', 'repair', 'repairs', 'maintenance', 'restoration', 'demolition', 'abatement', 'water damage', 'mold', 'fire damage', 'storm damage',
  'improvements', 'facility improvements', 'ada', 'elevator', 'boiler', 'chiller', 'sprinkler', 'fire alarm', 'lighting', 'wiring', 'stucco', 'retaining wall', 'culvert', 'sewer', 'sanitary sewer',
  'water line', 'manhole', 'pump station', 'lift station', 'road', 'street', 'overlay', 'striping', 'guardrail', 'storefront', 'envelope', 'framing', 'general contractor', 'design-build', 'cmar',
  'locker', 'lockers', 'garage', 'shed', 'barn', 'warehouse', 'hangar',   /* LEADSCAN: a school's locker replacement and small buildings are our work */
  'job order contracting', 'idiq', 'tenant improvement', 'build-out', 'finish-out', 'excavation', 'foundation', 'bridge'];
/* HARD non-construction words: vehicles, equipment, supplies, services, buying things … */
const EXCLUDE = ['loader', 'track loader', 'skid steer', 'excavators', 'backhoe', 'bulldozer', 'tractor', 'mower', 'mowing', 'lawn care', 'lawn', 'landscaping maintenance', 'landscape maintenance',
  'grounds maintenance', 'tree trimming', 'tree removal', 'truck', 'trucks', 'vehicle', 'vehicles', 'automobile', 'trolley motor', 'transmission repair', 'transmission repairs', 'trolley motors', 'air compressor motor', 'van', 'vans', 'bus', 'school bus', 'police car', 'patrol car', 'suv', 'pickup', 'sedan',
  'trailer', 'fleet', 'ambulance', 'fire truck', 'golf cart', 'forklift', 'heavy equipment', 'sweeper', 'scrubber', 'uniform', 'uniforms', 'janitorial', 'custodial', 'cleaning services',
  'window cleaning', 'food', 'food service', 'catering', 'meals', 'software', 'license', 'licenses', 'subscription', 'it services', 'information technology', 'computer', 'computers', 'laptop', 'laptops',
  'tablets', 'chromebook', 'copier', 'copiers', 'printer', 'printers', 'printing', 'telecommunication', 'insurance', 'insurance broker', 'audit', 'legal', 'legal services', 'attorney', 'consultant',
  'consulting', 'consulting services', 'strategic plan', 'master plan', 'planning services', 'real estate', 'appraisal', 'banking', 'bank', 'fuel', 'diesel', 'gasoline', 'chemicals', 'salt', 'road salt',
  'sand and salt', 'pest control', 'security services', 'security guard', 'guard services', 'towing', 'medical', 'pharmacy', 'pharmaceutical', 'textbook', 'textbooks', 'books', 'library books',
  'furniture', 'athletic equipment', 'sports equipment', 'athletic supplies', 'ammunition', 'firearms', 'radios', 'staffing', 'lobbying', 'tires', 'batteries', 'lubricants', 'office supplies', 'mattress',
  'lab equipment', 'materials testing', 'geotechnical', 'testing services', 'inspection services', 'engineering services', 'architectural services', 'professional services', 'design services',
  'facility management', 'property management', 'management services', 'floor mat', 'first aid', 'mosquito', 'laundry', 'translation', 'training', 'advertising', 'marketing'];
/* purchase / supply words (the SUPPLY group) and equipment / rental words (the EQUIP group) — kept apart, see rule 4 */
const SUPPLY = ['purchase', 'purchases', 'purchasing', 'supply', 'supplies', 'materials', 'material', 'bulk', 'delivery of', 'sale of', 'buy'];
const EQUIP = ['equipment', 'rental', 'rent', 'rentals', 'lease', 'leasing'];
/* old words left in the CRM's saved lists that no longer mean "skip" (supply words are rule 4; elevators and door hardware are building work) */
const LEGACY_DROP = ['elevator', 'hardware', 'supplies', 'facility'];

/* CLEAR construction-work phrases (rule 1) — regular expressions on the normalised text */
const CLEAR = [
  /\brenovat\w*/, /\bremodel\w*/, /\brehabilitat\w*/, /\bconstruction (of|project|projects|services|work|manager|management|at risk)\b/, /\bnew construction\b/, /\bgeneral construction\b/,
  /\bre ?roof\w*/, /\broof(ing)? (replacement|repair|repairs|restoration|coating|system|project|replace)\b/, /\breplacement of (the |a |an )?(roof|roofing|windows?|doors?|hvac|rtu|rooftop|chillers?|boilers?|flooring|floors?|ceilings?|siding|gutters?|water heaters?|fenc\w+|sidewalks?|pavement|asphalt|concrete|plumbing|electrical|lighting|fixtures|storefront)\b/,
  /\b(hvac|chiller|boiler|window|door|flooring|ceiling|plumbing|electrical|fence|fencing) (replacement|replace|upgrade|retrofit)\b/,
  /\bdemolition\b/, /\babatement\b/, /\brestoration\b/, /\bresurfacing\b/, /\brepaving\b/, /\bpaving\b/, /\bwater damage\b/, /\bfire damage\b/, /\bstorm damage\b/, /\bmold (remediation|abatement)?\b/,
  /\bdesign build\b/, /\bcmar\b/, /\bcm at risk\b/, /\bconstruction manager\b/, /\bgeneral contractor\b/, /\bjob order contract\w*/, /\bjoc\b/, /\b(idiq construction|construction idiq)\b/,
  /\bsite ?work\b/, /\b(building|facility|interior|exterior|capital|ada|site|campus) (improvement|improvements|upgrades?|repairs?)\b/, /\bimprovements (to|at|for)\b/, /\btenant improvement/, /\bbuild ?out\b/, /\bfinish ?out\b/,
  /\bada (compliance|upgrades?|restrooms?|accessib\w*)\b/, /\badditions?\b/, /\balterations?\b/, /\bstorm shelter/, /\bgym floor/, /\bparking lot\b/, /\bwaterproofing\b/,
  /* SCANLIVE: more of our own work by its plain name */
  /\b(carpet|vct|tile|skylights?|gutters?|siding|awnings?|water heaters?|cooling towers?|rtus?|ahus?|air handlers?|rooftop units?|countertops?|partitions?|grease traps?|showers?|handrails?|(?:kitchen|exhaust) hoods?|overhead doors?) (?:system )?(replacements?|replace|upgrades?|retrofit|repairs?|installation|conversions?)\b/,
  /\b(hail|wind|tornado|flood|smoke|freeze) damage\b/, /\b(raz(e|ing)|demolish\w*) \b/, /\bdemo (and removal )?of (?!software|products?)[a-z0-9 ]*\b(house|houses|home|homes|buildings?|structures?|school|garage|barn)\b/,
  /\bdivision (0?[2-9]|1\d|2[0-8]|3[1-3]|4[0-8])\b/, /\bcsi\b/, /\bnaics\b[^a-z0-9]*23[678]\d*/
];
/* "installation of …", "generator installation", "furnish and install" (rule 2) */
const INSTALL = [/\binstall(ation|ing)? of\b/, /\b[a-z]+ installations?\b/, /\bfurnish\w* (and|&) install/, /\binstallation (and|&) (replacement|repair|removal)\b/];
/* LEADSCAN: "To Supply and Install New Windows": labor is in it, so it is work, not a purchase — with a building word next to it */
const SUPPLY_INSTALL = /\b(suppl(y|ying)|provid(e|ing)|deliver(y|ing)?|purchas(e|ing)) (and|&) install(ing|ation)?\b/;
/* LEADSCAN: a building named after what is in it is still a building ("New Industrial Training Facility", "Bus Garage", "Vehicle Storage Building"):
   the word before it is not what is being bought */
const PLACE = /\b(?:training|medical|vehicles?|bus|trucks?|fire truck|fleet|fuel|food service|food|bank|insurance|equipment|salt|laundry|computer|heavy equipment|athletic equipment|van|police car) ((?:(?!and |of |for )[a-z]+ )?(?:buildings?|facility|facilities|center|garage|barn|shed|bay|bays|canopy|depot|warehouse|hangar))\b/g;
/* SCANLIVE: the same for a room, a shop or a yard ("Medical Clinic Interior Painting", "Computer Lab Flooring", "Bus Lot Fencing"): only when the title also
   names our kind of work and nothing that is bought, cleaned or managed */
const ROOM = /\b(?:medical|food service|food|fleet|computer|bus|trucks?|insurance|training|furniture|laundry|tire) ((?:(?:maintenance|service|repair|tire) )?(?:clinics?|offices?|labs?|laborator(?:y|ies)|lots?|areas?|shops?|kitchens?|terminals?|shelters?|stations?|rooms?|stops?|claims?))\b/g;
const FOODBANK = /\bfood banks?\b/g, OUR_WORK = /\b(reroof\w*|roof\w*|shingles?|gutters?|painting|floor(?:s|ing)?|carpet|tile|drywall|sheet ?rock|ceilings?|hvac|plumbing|electrical|lighting|masonry|brick|concrete|fenc(?:e|es|ing)|doors?|windows?|siding|canop(?:y|ies)|demolition|renovat\w*|remodel\w*|repairs?|restoration|construction|additions?|hoods?|insulation|waterproofing)\b/;
const NOT_WORK = /\b(equipment|supplies|supply|purchase|parts|software|cleaning|janitorial|custodial|management|rental|lease|chairs?|tables?|furnishings?|signs?|coverage|broker|policy|consult\w*|engineering|architect\w*)\b/;
/* SCANLIVE: building work whose name has none of the trade words above */
const OURS = [/\b(housing|homes?|house|building|unit|units) rehab\b/, /\brehab of\b/, /\bweatherization\b/, /\bsheet ?rock\b/, /\bhandyman (services?|work|repairs?)\b/, /\bgeneral (contracting|trades)\b/, /\b(interior|room) finish(es)?\b/, /\b(remov\w+|clearance) of condemned\b/, /\bcondemned (structures?|houses?|buildings?|properties)\b/,
  /\brefurbish(ment|ing)? (?:[a-z0-9]+ ){0,4}(office|courtroom|room|interior|library|hall|suite|lobby|building|school|classrooms?)\b/, /\b(office|courtroom|room|interior|library|hall|suite|lobby|building|school|classrooms?) refurbish\w*/, /\bvacant units?\b/, /\bunit turn(s|over|overs|around)?\b/,
  /\bsecurity vestibules?\b/, /\bair condition(ing|ers?) (system )?(replacement|repairs?|installation|upgrades?)\b/, /\bsecure entr(y|ies|ance|ances)\b/, /\b(wheelchair|handicap|accessible|ada) ramps?\b/, /\bhandrails?\b/, /\bcountertops?\b/, /\bskylights?\b/, /\brooftop units?\b/, /\bclassroom (wing|build|building)s?\b/, /\b(house|structure|kitchen) fire (repairs?|clean ?up|rebuild)\b/];
/* text that must not count as an "installation" or as "construction" in the pre-pass */
const NEUTRAL = /\b(military|army|navy|air force) installations?\b|\b(mosquito|pest|weed) abatement\b|\binstallation support\b|\bconstruction (equipment|supplies|vehicles?|materials|testing|inspection|software|machinery)\b/g;
const WORK = /\b(work|works|labor|contractor)\b/, WORK_ANY = /\b(work|works|labor|contractor|replacement|replace|repair|repairs|install\w*|resurfacing|upgrade|upgrades|retrofit|rehab\w*)\b/;

/* ── helpers ───────────────────────────────────────────────────────────────── */
const ABBR = { bldg: 'building', bldgs: 'buildings', blds: 'buildings', reno: 'renovation', renos: 'renovation', renov: 'renovation', mech: 'mechanical', elec: 'electrical', fac: 'facility',
  'design-build': 'design build', 're-roof': 'reroof', 'reroofing': 'reroof' };
function normalize(t){
  let x = ' ' + low(t).replace(/&amp;/g, '&').replace(/[‐-―−]/g, '-') + ' ';
  x = x.replace(/\bre-roof/g, 'reroof').replace(/\bdesign-build/g, 'design build').replace(/\bbuild-out/g, 'build out').replace(/\bfinish-out/g, 'finish out').replace(/\bsite-work/g, 'sitework');
  x = x.replace(/[^a-z0-9&]+/g, ' ');
  x = x.replace(/\b[a-z]+\b/g, w => ABBR[w] || w);
  return (' ' + x + ' ').replace(/\s+/g, ' ');
}
const RX = {};
function wordRx(w){
  w = low(w).replace(/^\s+|\s+$/g, ''); if (!w) return null;
  if (RX[w]) return RX[w];
  const star = /\*$/.test(w), core = w.replace(/\*$/, '').replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!core) return null;
  const body = core.split(' ').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(' ');
  return (RX[w] = new RegExp('(^| )' + body + (star ? '[a-z0-9]*' : '(s|es)?') + '( |$)'));
}
function anyWord(text, list){ for (const w of list) { const r = wordRx(w); if (r && r.test(text)) return w; } return ''; }
function anyRx(text, list){ for (const r of list) { const m = r.exec(text); if (m) return m[0].trim(); } return ''; }
/* a display list: no stars, de-duplicated, lower case */
function merge(){
  const out = [], seen = {};
  Array.prototype.slice.call(arguments).forEach(l => arr(l).forEach(w => { const k = low(w).replace(/\*$/, '').trim(); if (k && !seen[k]) { seen[k] = 1; out.push(k); } }));
  return out;
}
function clean(list, drop){ const d = {}; arr(drop).forEach(x => { d[low(x)] = 1; }); return arr(list).map(low).map(x => x.trim()).filter(x => x && !d[x]); }

/* ── the gate ──────────────────────────────────────────────────────────────── */
const MAYBE = /\b(boardwalks?|pavilions?|gazebos?|shelters?|field ?houses?|gym(?:nasium)?s?|theat(?:re|er)s?|auditoriums?|(?:civic|community|visitors?|senior|recreation|health|welcome|early learning) cent(?:er|re)s?|librar(?:y|ies)|court ?houses?|city halls?|town halls?|fire (?:station|hall|department)s?|splash ?pads?|playgrounds?|concessions?(?: stands?)?|rest ?rooms?|museums?|dorm(?:itor(?:y|ies))?s?|residence halls?|stadiums?|press ?box(?:es)?|boat (?:dock|ramp|house)s?|piers?|(?:walking )?trails?|streetscapes?|multimodal|sidewalks?|storefronts?|dugouts?|tracks?|tennis|pickleball|pool|upgrades?|phase (?:[ivx]+|\d+)|project no\.?|build[- ]?outs?|expansions?|additions?|modernization|makeready|make[- ]ready|housing units?|punch ?list|capital projects?|police (?:station|headquarters)|new police department|new classrooms?|animal shelter|armor(?:y|ies))\b/i;
const NOT_MAYBE = /\b(audio|sound|camera|scoreboard|calculators?|devices?|laptops?|computers?|network|internet|e-?rate|licens\w+|subscription|audit\w*|insurance|bank\w*|architects?|engineers?|engineering|designers?|design services|legal|marketing|advertising|consult\w*|management|operator|operations|planning|plan update|study|survey|staffing|nurs\w+|medical|therap\w+|tutor\w*|curriculum|books?|food|snacks?|vending|catering|milk|bread|uniforms?|apparel|shirts?|towing|fuel|gasoline|chemicals?|equipment|supplies|tires?|vehicles?|bus(?:es)?|trucks?|tractors?|mowers?|printer|copier\w*|programs?|training|grants? writer|grant admin\w*|therapy|slp|photograph\w*|trophies)\b/i;
function evalText(text, extra){
  const env = EW.hits(text);   /* patch LEADBOTH: asbestos / lead / mold abatement is always our work (Environmental) — before any skip word */
  if (env.length) return { ok: true, rule: 0, hit: env[0], env: env };
  let t = normalize(text).replace(NEUTRAL, ' '); const ours = OUR_WORK.test(t) && !NOT_WORK.test(t);
  if (ours) t = t.replace(FOODBANK, 'site');
  t = t.replace(PLACE, '$1').replace(/\s+/g, ' '); if (ours) t = t.replace(ROOM, '$1');   /* SCANLIVE */
  const clear = anyRx(t, CLEAR), inst = anyRx(t, INSTALL);
  const hard = anyWord(t, extra.exclude) || anyWord(t, EXCLUDE);
  const sup = anyWord(t, SUPPLY), eq = anyWord(t, EQUIP);
  const trade = anyWord(t, extra.include) || anyWord(t, INCLUDE);
  if (clear) return { ok: true, rule: 1, hit: clear };
  if (inst && !hard) return { ok: true, rule: 2, hit: inst };
  if (!hard && trade && SUPPLY_INSTALL.test(t)) return { ok: true, rule: 2, hit: trade };
  if (hard) return { ok: false, rule: 3, hit: hard, why: 'not construction (' + hard + ')' };
  if (sup || eq) {
    if (trade && ((sup && WORK.test(t)) || (!sup && WORK_ANY.test(t)))) return { ok: true, rule: 4, hit: trade };
    return { ok: false, rule: 4, hit: sup || eq, why: 'a purchase / supply / rental (' + (sup || eq) + ')' };
  }
  if (trade) return { ok: true, rule: 5, hit: trade };
  const own = anyRx(t, OURS); if (own) return { ok: true, rule: 5, hit: own };   /* SCANLIVE */
  /* BIDSITES (n28): a public bid that names a place that is built, or an upgrade, without saying what is asked: kept, marked "check" */
  if (extra.maybe && MAYBE.test(t) && !NOT_MAYBE.test(t)) return { ok: true, rule: 7, hit: 'check' };
  return { ok: false, rule: 6, hit: '', why: 'no sign of construction work', none: true };
}
/* check(title, description, { include, exclude }) → { ok, why, hit, rule }
   The title decides; the description is read only when the title shows nothing either way. */
function check(title, desc, opts){
  opts = opts || {};
  const extra = { include: clean(opts.include, LEGACY_DROP), exclude: clean(opts.exclude, LEGACY_DROP), maybe: !!opts.maybe };
  const t = s(title), d = s(desc).slice(0, 700);
  const plain = Object.assign({}, extra, { maybe: false }), a = evalText(t, plain);
  if (!a.none) return a;
  const b = d ? evalText(t + ' ' + d, plain) : a;
  return b.none && extra.maybe ? evalText(t, extra) : b;
}
/* the same, for a lead-inbox item / watcher record */
function checkItem(it, opts){
  it = it || {};
  return check(it.title || it.name, [it.scope, it.context, arr(it.trades).join(' ')].filter(Boolean).join(' '), opts);
}
/* the owner's saved words + the built-in ones, for the CRM screen (nothing the owner added is lost) */
function mergedLists(saved){
  saved = saved || {};
  return { keywords: merge(clean(saved.keywords, LEGACY_DROP), INCLUDE), exclude: merge(clean(saved.exclude, LEGACY_DROP), EXCLUDE) };
}
/* settings → the gate's options */
function optsFrom(settings){ settings = settings || {}; return { include: arr(settings.keywords), exclude: arr(settings.exclude) }; }

module.exports = { INCLUDE, EXCLUDE, SUPPLY, EQUIP, CLEAR, INSTALL, LEGACY_DROP, check, checkItem, mergedLists, optsFrom, merge, normalize };
