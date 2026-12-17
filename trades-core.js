/* ============================================================================
   GrayCo — THE trade list (one master list, grouped, English + Spanish).   /trades-core.js
   patch SUBTRADES (owner 12/9: the sign-up's trade buttons had grown into a messy list — every word a sub ever typed was a button:
   "Cmu", "Shingle roof", "GAF and OC Roofing", "Cementious wa", "Site seleants", "WOOD", "Atlas", "5 tool", "Insurance claims" …).
   ONE file for the bid site (subportal-app imports it → window._gcTrades), the server (netlify/functions/_lib/trades.js requires it)
   and the CRM page (index.html loads /trades-core.js, patch SUBTRADES).

   The lists below are DATA (no code branches per word):
     GROUPS      the master trades by group — what the sign-up / My Profile / the CRM Subs filter show as buttons
     SUPPLY      the supplier section (what a supplier sells)
     ALIASES     every value people typed before → its master trade(s) (review: true = the owner should check this one)
     NON_TRADES  typed values that are not trades → the right field (services tag, service area) or the review list
     SERVICES    the services tags GrayCo knows      AREAS   the service-area counties / cities / regions GrayCo knows
   What staff decide later (✅ Approvals → "New trade typed") is the vocab: { added: [trade], aliases: { norm: [id] }, ignored: { key },
   services: [tag], areas: [name], serviceAliases, areaAliases } — kept by the server (sp_rows trade-vocab/vocab), never purged.

   A sub's typed text is never rewritten: canon() reads it and says which master trade(s) it means. Matching (job lists, invites,
   filters, the CRM suggestions) compares master trades — and the old word rules still apply on top, so nobody loses a job.

   norm(v)                → the comparison form ("ALL Waterproofing (below grade" → "all waterproofing below grade")
   split(v)               → typed text / a list → the single values
   canonOne(v, vocab)     → { typed, norm, ids, services, areas, status: master|alias|nontrade|approved|ignored|unknown, review, note }
   canon(list, vocab)     → { ids, labels, services, areas, unknown: [typed], review: [typed], items }
   label(id, lang, vocab) → the trade's name ('' when unknown)       es(name, vocab) → the Spanish name of a master trade / alias
   groups(vocab, kind)    → [{ id, en, es, supply, trades: [{ id, en, es }] }] (kind 'supplier' → the supplier section first)
   chips(vocab, kind)     → every master trade's English name, in group order (the old flat list)
   same(a, b, vocab)      → true when the two lists share a master trade
   areaCheck(text, vocab) → { known: [], unknown: [] }            serviceCheck(list, vocab) → { known: [], unknown: [] }
   reportRows()           → every alias / non-trade → its master trade (the owner's mapping report)
   ========================================================================== */
(function(root){
'use strict';
const s = v => (v == null ? '' : String(v)).trim();
const arr = v => Array.isArray(v) ? v : [];
function norm(v){ return s(v).toLowerCase().replace(/&/g, ' and ').replace(/\+/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function split(v){
  const out = [];
  (Array.isArray(v) ? v : [v]).forEach(x => { if (typeof x !== 'string' && typeof x !== 'number') return;
    String(x).replace(/\ba\s*\/\s*c\b/ig, 'AC').split(/\s*[,;\n|\/]\s*/).forEach(y => { y = s(y); if (y) out.push(y.slice(0, 80)); }); });
  return out;
}

/* ── the master list ──
   patch SITETRADES (owner 12/9: "Shouldn't site work, civil, dirt work etc. be on here, not just landscaping — clearing trees etc."):
   the commercial / site trades added and the list regrouped into SIX groups so the chips are not one long wall:
   Site & civil · Structure · Exterior · Interior · MEP · Specialty & restoration (+ the supplier section).
   New labels never carry a comma or a slash (a job's trades are saved as "A, B" and old readers split on , ; /).
   Old trade ids stay readable: RETIRED below (Excavating + Grading → Sitework & earthwork; Storm drain + Sewer & utilities → Civil & underground utilities). */
const GROUPS = [
  { id: 'site', en: 'Site & civil', es: 'Terreno y obra civil', trades: [
    ['clearing', 'Clearing & tree removal', 'Desmonte y remoción de árboles'], ['sitework', 'Sitework & earthwork', 'Movimiento de tierras (excavación y nivelación)'],
    ['erosion', 'Erosion control', 'Control de erosión'], ['civil', 'Civil & underground utilities', 'Obra civil y servicios subterráneos (agua, drenaje, pluvial)'],
    ['septic', 'Septic', 'Sistemas sépticos'],   /* patch OWNERANS (owner 12/15: "Septic is own trade") — its own trade, not folded into Civil & underground utilities */
    ['paving', 'Paving & asphalt', 'Pavimentación y asfalto'], ['fencing', 'Fencing & decks', 'Cercas y terrazas'], ['landscaping', 'Landscaping', 'Jardinería'],
    ['demolition', 'Demolition', 'Demolición'] ] },
  { id: 'structure', en: 'Structure', es: 'Estructura', trades: [
    ['concrete', 'Concrete', 'Concreto'], ['masonry', 'Masonry (CMU / brick)', 'Albañilería (block / ladrillo)'],
    ['steel', 'Structural steel & misc. metals', 'Acero estructural y metales misceláneos'], ['metal-stairs', 'Metal stairs', 'Escaleras metálicas'],   /* patch METALSTAIRS (owner 12/17) */
    ['metal-building', 'Metal buildings (pre-engineered)', 'Edificios metálicos (preingeniería)'], ['framing', 'Framing (wood)', 'Armazón de madera'], ['metal-framing', 'Metal framing', 'Estructura metálica'], ['trusses', 'Wood trusses', 'Armaduras de madera'] ] },
  { id: 'exterior', en: 'Exterior', es: 'Exterior', trades: [
    ['shingle', 'Shingle roofing', 'Techos de teja asfáltica'], ['tpo', 'TPO roofing', 'Techos TPO'], ['epdm', 'EPDM roofing', 'Techos EPDM'],
    ['metal-roof', 'Metal roofing', 'Techos de metal'], ['gutters', 'Gutters', 'Canaletas'],
    ['vinyl-siding', 'Vinyl siding', 'Revestimiento de vinilo'], ['fiber-cement', 'Fiber cement siding', 'Revestimiento de fibrocemento'],
    ['lp-smartside', 'LP SmartSide siding', 'Revestimiento LP SmartSide'], ['windows-doors', 'Windows & doors', 'Ventanas y puertas'],
    ['glass', 'Glass & storefronts', 'Vidrio y fachadas comerciales'],
    ['below-grade', 'Below-grade waterproofing', 'Impermeabilización bajo nivel'], ['air-barrier', 'Air barriers', 'Barreras de aire'],
    ['sealants', 'Caulking & sealants', 'Calafateo y selladores'], ['traffic-coating', 'Traffic coatings', 'Recubrimientos para tráfico'],
    ['cementitious', 'Cementitious waterproofing', 'Impermeabilización cementosa'], ['eifs', 'EIFS & stucco', 'EIFS y estuco'],
    ['ext-paint', 'Exterior paint', 'Pintura exterior'] ] },   /* patch ESTFIX5 · patch EXTPAINT */
  { id: 'interior', en: 'Interior', es: 'Interiores', trades: [
    ['insulation', 'Insulation', 'Aislamiento'], ['drywall', 'Drywall', 'Tablaroca'], ['ceilings', 'Acoustic ceilings', 'Plafones acústicos'],
    ['paint', 'Paint', 'Pintura'], ['flooring', 'Flooring', 'Pisos'], ['epoxy', 'Epoxy floors', 'Pisos epóxicos'], ['tile', 'Tile', 'Azulejo'],
    ['cabinets', 'Cabinets', 'Gabinetes'], ['millwork', 'Finish carpentry & millwork', 'Carpintería de acabados y ebanistería'],
    ['doors-hardware', 'Doors & hardware', 'Puertas y herrajes'] ] },
  { id: 'mep', en: 'MEP', es: 'MEP (instalaciones)', trades: [
    ['electrical', 'Electrical', 'Electricidad'], ['plumbing', 'Plumbing — general (service & repair)', 'Plomería — general (servicio y reparación)'],
    ['plumbing-new', 'Plumbing — new construction', 'Plomería — construcción nueva'], ['hvac', 'HVAC', 'HVAC (climatización)'],   /* patch TRADELIC: Plumbing split (general needs no license; new construction does) */
    ['fire-protection', 'Fire protection', 'Protección contra incendios'], ['low-voltage', 'Low voltage & data', 'Bajo voltaje y datos'],
    ['elevators', 'Elevators', 'Elevadores'] ] },
  { id: 'specialty', en: 'Specialty & restoration', es: 'Especialidades y restauración', trades: [
    ['specialties', 'Specialties (toilet accessories & signage)', 'Especialidades (accesorios de baño y señalización)'],
    ['mitigation', 'Mitigation', 'Mitigación'], ['abatement', 'Abatement', 'Remoción de materiales peligrosos'], ['cleaning', 'Cleaning', 'Limpieza'],
    ['general-labor', 'General labor & maintenance', 'Mano de obra general y mantenimiento'], ['engineering', 'Engineering', 'Ingeniería'] ] }
];
/* patch SITETRADES: trade ids that were folded into another one (a vocab mapping or a saved id still reads) */
const RETIRED = { excavating: 'sitework', grading: 'sitework', storm: 'civil', sewer: 'civil' };
/* patch SITETRADES: group ids from before the regrouping (a trade the office added keeps its place) */
const GROUP_ALIAS = { concrete: 'structure', roofing: 'exterior', waterproofing: 'exterior', restoration: 'specialty', labor: 'specialty', engineering: 'specialty' };
const SUPPLY = { id: 'supply', en: 'Suppliers — what you sell', es: 'Proveedores — lo que vende', supply: true, trades: [
  ['sup-lumber', 'Lumber & building materials', 'Madera y materiales de construcción'], ['sup-roofing', 'Roofing materials', 'Materiales para techos'],
  ['sup-cabinets', 'Cabinets & countertops', 'Gabinetes y encimeras'], ['sup-windows', 'Windows & doors (supply)', 'Ventanas y puertas (suministro)'],
  ['sup-flooring', 'Flooring & tile materials', 'Materiales de pisos y azulejo'], ['sup-drywall', 'Drywall & insulation supplies', 'Suministros de tablaroca y aislamiento'],
  ['sup-paint', 'Paint & coatings', 'Pintura y recubrimientos'], ['sup-concrete', 'Concrete & masonry supplies', 'Suministros de concreto y albañilería'],
  ['sup-plumbing', 'Plumbing supplies', 'Suministros de plomería'], ['sup-electrical', 'Electrical supplies', 'Suministros eléctricos'],
  ['sup-hvac', 'HVAC equipment & supplies', 'Equipos y suministros de HVAC'], ['sup-siding', 'Siding & exterior materials', 'Revestimiento y materiales exteriores'],
  ['sup-waterproofing', 'Waterproofing & sealant supplies', 'Suministros de impermeabilización y selladores'] ] };

/* ── what people typed before → master trade(s). A string = one trade; an array = several; { ids, review, note } = check this one ── */
const ALIASES = {
  /* site & civil (patch SITETRADES: dirt work, clearing, civil, paving) */
  'sitework': 'sitework', 'site work': 'sitework', 'site prep': 'sitework', 'site preparation': 'sitework', 'site development': 'sitework', 'sitework and earthwork': 'sitework',
  'excavating': 'sitework', 'excavation': 'sitework', 'excavator': 'sitework', 'excavating and grading': 'sitework', 'grading and excavation': 'sitework', 'excavation and grading': 'sitework',
  'earthwork': 'sitework', 'earth work': 'sitework', 'earthmoving': 'sitework', 'earth moving': 'sitework', 'dirt work': 'sitework', 'dirtwork': 'sitework', 'dirt': 'sitework', 'fill dirt': 'sitework',
  'grading': 'sitework', 'fine grading': 'sitework', 'mass grading': 'sitework', 'trenching': 'sitework', 'backfill': 'sitework', 'skid steer': 'sitework', 'bobcat': 'sitework', 'dozer': 'sitework', 'pad prep': 'sitework', 'building pads': 'sitework',
  'clearing': 'clearing', 'land clearing': 'clearing', 'lot clearing': 'clearing', 'site clearing': 'clearing', 'clearing and grubbing': 'clearing', 'grubbing': 'clearing', 'brush clearing': 'clearing', 'forestry mulching': 'clearing',
  'tree removal': 'clearing', 'tree service': 'clearing', 'tree services': 'clearing', 'tree trimming': 'clearing', 'tree work': 'clearing', 'tree': 'clearing', 'trees': 'clearing', 'tree care': 'clearing', 'arborist': 'clearing',
  'stump grinding': 'clearing', 'stump removal': 'clearing', 'clearing and tree removal': 'clearing',
  'erosion control': 'erosion', 'erosion': 'erosion', 'silt fence': 'erosion', 'swppp': 'erosion', 'stormwater': 'erosion', 'hydroseeding': 'erosion',
  'civil': 'civil', 'civil work': 'civil', 'civil construction': 'civil', 'civil site work': ['civil', 'sitework'], 'civil sitework': ['civil', 'sitework'], 'civil and underground utilities': 'civil',
  'storm drain': 'civil', 'storm drainage': 'civil', 'storm sewer': 'civil', 'storm pipe': 'civil', 'drainage': 'civil',
  'sewer': 'civil', 'sanitary sewer': 'civil', 'utilities': 'civil', 'sewer and utilities': 'civil', 'water and sewer': 'civil', 'underground utilities': 'civil', 'site utilities': 'civil', 'underground': 'civil',
  'water line': 'civil', 'water lines': 'civil', 'waterline': 'civil', 'water main': 'civil', 'utility contractor': 'civil', 'pipe laying': 'civil',
  /* patch OWNERANS: Septic is its own trade (a sub / job already tagged Civil & underground utilities keeps that tag — nothing is rewritten) */
  'septic': 'septic', 'septics': 'septic', 'septic tank': 'septic', 'septic tanks': 'septic', 'septic system': 'septic', 'septic systems': 'septic', 'septic installer': 'septic',
  'septic installation': 'septic', 'septic install': 'septic', 'septic repair': 'septic', 'septic contractor': 'septic', 'septic and field lines': 'septic', 'septic tank and field lines': 'septic',
  'onsite wastewater': 'septic', 'on site wastewater': 'septic', 'onsite sewage': 'septic', 'on site sewage': 'septic', 'subsurface sewage disposal': 'septic', 'aerobic treatment unit': 'septic', 'aerobic septic': 'septic',
  'drain field': 'septic', 'drainfield': 'septic', 'drain fields': 'septic', 'field lines': 'septic', 'field line': 'septic', 'leach field': 'septic', 'leach lines': 'septic', 'perc test': 'septic', 'perk test': 'septic', 'percolation test': 'septic',
  'septico': 'septic', 'sistemas septicos': 'septic', 'fosa septica': 'septic',
  'paving': 'paving', 'asphalt': 'paving', 'asphalt paving': 'paving', 'paving and asphalt': 'paving', 'blacktop': 'paving', 'sealcoating': 'paving', 'seal coating': 'paving', 'striping': 'paving',
  'parking lot': 'paving', 'parking lots': 'paving', 'parking lot striping': 'paving', 'pavement marking': 'paving', 'pavement markings': 'paving', 'milling': 'paving',
  'landscaping': 'landscaping', 'landscape': 'landscaping', 'lawn care': 'landscaping', 'irrigation': 'landscaping', 'sod': 'landscaping',
  'fencing': 'fencing', 'fence': 'fencing', 'fences': 'fencing', 'decks': 'fencing', 'deck': 'fencing', 'decking': 'fencing', 'fencing and decks': 'fencing', 'chain link': 'fencing', 'chain link fence': 'fencing', 'fencing and gates': 'fencing', 'gates': 'fencing',
  /* concrete & masonry */
  'concrete': 'concrete', 'flatwork': 'concrete', 'concrete flatwork': 'concrete', 'foundations': 'concrete', 'cement': 'concrete',
  'metal building': 'metal-building', 'metal buildings': 'metal-building', 'pre engineered metal building': 'metal-building', 'pre engineered metal buildings': 'metal-building', 'pemb': 'metal-building', 'steel building': 'metal-building', 'metal building erection': 'metal-building',   /* patch ESTFIX5 */
  'eifs': 'eifs', 'stucco': 'eifs', 'dryvit': 'eifs', 'eifs and stucco': 'eifs', 'exterior insulation and finish system': 'eifs',
  'masonry': 'masonry', 'cmu': 'masonry', 'block': 'masonry', 'brick': 'masonry', 'stone': 'masonry', 'masonry cmu brick': 'masonry', 'brick and block': 'masonry',
  'concrete and masonry': ['concrete', 'masonry'],
  /* structure */
  'framing': 'framing', 'wood': 'framing', 'wood framing': 'framing', 'framing wood': 'framing', 'rough carpentry': 'framing', 'framer': 'framing',
  'carpentry': ['framing', 'millwork'], 'carpenter': ['framing', 'millwork'], 'carpenters': ['framing', 'millwork'],
  'structural steel': 'steel', 'steel': 'steel', 'misc metals': 'steel', 'misc. metals': 'steel', 'miscellaneous metals': 'steel', 'misc steel': 'steel', 'structural steel and misc metals': 'steel',
  'steel erection': 'steel', 'steel fabrication': 'steel', 'metal fabrication': 'steel', 'welding': 'steel', 'welder': 'steel', 'ironwork': 'steel', 'iron work': 'steel', 'ironworkers': 'steel',
  'ornamental iron': 'steel', 'railings': 'steel', 'handrails': ['steel', 'metal-stairs'], 'handrail': ['steel', 'metal-stairs'], 'stairs and railings': ['metal-stairs', 'steel'], 'bollards': 'steel',
  /* patch METALSTAIRS: stairs are their own trade (stair bids reach the subs who do them) */
  'metal stairs': 'metal-stairs', 'metal stair': 'metal-stairs', 'steel stairs': 'metal-stairs', 'steel stair': 'metal-stairs', 'stairs': 'metal-stairs', 'stair': 'metal-stairs',
  'stair stringers': 'metal-stairs', 'stair stringer': 'metal-stairs', 'stringers': 'metal-stairs', 'metal stairs and railings': ['metal-stairs', 'steel'], 'stair rails': ['metal-stairs', 'steel'], 'stair railings': ['metal-stairs', 'steel'],
  'egress stairs': 'metal-stairs', 'pan stairs': 'metal-stairs', 'metal pan stairs': 'metal-stairs', 'spiral stairs': 'metal-stairs', 'exterior stairs': 'metal-stairs',
  'metal framing': 'metal-framing', 'metal studs': 'metal-framing', 'metal stud framing': 'metal-framing', 'light gauge framing': 'metal-framing',
  'trusses': 'trusses', 'wood trusses': 'trusses', 'truss': 'trusses',
  /* roofing */
  'roofing': { ids: ['shingle'], review: true, note: 'a plain "Roofing" — most of these subs do shingles; the owner should confirm' },
  'roof': { ids: ['shingle'], review: true, note: 'a plain "Roof" — shingles assumed' },
  'shingle roofing': 'shingle', 'shingle roof': 'shingle', 'shingles': 'shingle', 'shingle': 'shingle', 'asphalt shingles': 'shingle',
  'gaf and oc roofing': 'shingle', 'gaf': 'shingle', 'owens corning': 'shingle', 'oc roofing': 'shingle',
  'atlas': { ids: ['shingle'], review: true, note: 'a shingle brand typed as a trade' },
  'tpo': 'tpo', 'tpo roofing': 'tpo', 'epdm': 'epdm', 'epdm roofing': 'epdm', 'metal roofing': 'metal-roof', 'metal roof': 'metal-roof', 'standing seam': 'metal-roof',
  'gutters': 'gutters', 'gutter': 'gutters', 'seamless gutters': 'gutters',
  /* exterior */
  'siding': { ids: ['vinyl-siding'], review: true, note: 'a plain "Siding" — vinyl assumed' },
  'vinyl siding': 'vinyl-siding', 'siding vinyl': 'vinyl-siding', 'fiber cement': 'fiber-cement', 'fiber cement siding': 'fiber-cement', 'hardie': 'fiber-cement', 'hardie board': 'fiber-cement', 'hardieplank': 'fiber-cement',
  'lp smartside': 'lp-smartside', 'smartside': 'lp-smartside', 'lp siding': 'lp-smartside',
  'windows and doors': 'windows-doors', 'windows': 'windows-doors', 'window': 'windows-doors', 'doors': 'windows-doors', 'door': 'windows-doors', 'storefront': ['glass', 'windows-doors'], 'glazing': ['glass', 'windows-doors'],
  'glass': 'glass', 'glass and storefronts': 'glass', 'storefronts': ['glass', 'windows-doors'], 'glass and glazing': ['glass', 'windows-doors'], 'curtain wall': 'glass', 'curtainwall': 'glass', 'commercial glass': 'glass', 'mirrors': 'glass',
  /* waterproofing & sealants */
  'waterproofing': { ids: ['below-grade'], review: true, note: 'a plain "Waterproofing" — below grade assumed' },
  'all waterproofing below grade': 'below-grade', 'all waterproofing below grade waterproofing': 'below-grade', 'below grade waterproofing': 'below-grade', 'below grade': 'below-grade', 'foundation waterproofing': 'below-grade',
  'air barrier': 'air-barrier', 'air barriers': 'air-barrier', 'weather barrier': 'air-barrier', 'vapor barrier': 'air-barrier',
  'caulking': 'sealants', 'caulk': 'sealants', 'sealants': 'sealants', 'sealant': 'sealants', 'caulking and sealants': 'sealants', 'site sealants': 'sealants', 'site seleants': 'sealants', 'joint sealants': 'sealants',
  'traffic coating': 'traffic-coating', 'traffic coatings': 'traffic-coating', 'deck coating': 'traffic-coating', 'deck coatings': 'traffic-coating',
  'cementitious waterproofing': 'cementitious', 'cementitious': 'cementitious', 'cementious wa': 'cementitious', 'cementious waterproofing': 'cementitious', 'cementious': 'cementitious',
  /* MEP */
  'electrical': 'electrical', 'electric': 'electrical', 'electrician': 'electrical', 'low voltage': ['low-voltage', 'electrical'],
  'low voltage and data': 'low-voltage', 'data': 'low-voltage', 'data cabling': 'low-voltage', 'structured cabling': 'low-voltage', 'cabling': 'low-voltage', 'security systems': 'low-voltage', 'access control': 'low-voltage',
  'cctv': 'low-voltage', 'cameras': 'low-voltage', 'audio visual': 'low-voltage', 'av': 'low-voltage', 'telecom': 'low-voltage', 'fiber optic': 'low-voltage',
  'fire protection': 'fire-protection', 'fire sprinklers': 'fire-protection', 'fire sprinkler': 'fire-protection', 'fire suppression': 'fire-protection', 'fire alarm': ['fire-protection', 'low-voltage'], 'sprinkler fitters': 'fire-protection',
  'elevator': 'elevators', 'elevators': 'elevators', 'elevator installation': 'elevators', 'conveying': 'elevators', 'escalators': 'elevators', 'wheelchair lifts': 'elevators',
  'plumbing': 'plumbing', 'plumber': 'plumbing',
  /* patch TRADELIC: the old plain "Plumbing" = the general one (no data lost); new construction said any way → its own trade */
  'plumbing general service and repair': 'plumbing', 'plumbing general': 'plumbing', 'general plumbing': 'plumbing', 'plumbing service': 'plumbing', 'service plumbing': 'plumbing',
  'plumbing service and repair': 'plumbing', 'plumbing repair': 'plumbing', 'plumbing repairs': 'plumbing', 'service and repair plumbing': 'plumbing',
  'plumbing new construction': 'plumbing-new', 'new construction plumbing': 'plumbing-new', 'plumbing new': 'plumbing-new', 'new plumbing': 'plumbing-new', 'plumbing rough in': 'plumbing-new', 'rough in plumbing': 'plumbing-new',
  'plomeria': 'plumbing', 'plomeria general': 'plumbing', 'plomeria construccion nueva': 'plumbing-new',
  'hvac': 'hvac', 'mechanical': 'hvac', 'heating and air': 'hvac', 'heat and air': 'hvac', 'ac': 'hvac', 'ductwork': 'hvac',
  /* interior */
  'insulation': 'insulation', 'spray foam': 'insulation', 'drywall': 'drywall', 'sheetrock': 'drywall', 'gypsum': 'drywall', 'drywall and finish': 'drywall',
  'ceilings': 'ceilings', 'ceiling': 'ceilings', 'acoustic ceilings': 'ceilings', 'acoustical ceilings': 'ceilings', 'act': 'ceilings', 'drop ceilings': 'ceilings',
  'paint': 'paint', 'painting': 'paint', 'painter': 'paint', 'painters': 'paint', 'interior paint': 'paint', 'exterior paint': 'ext-paint', 'exterior painting': 'ext-paint', 'exterior painter': 'ext-paint', 'exterior painters': 'ext-paint', 'pintura exterior': 'ext-paint', 'coatings': 'paint',
  'flooring': 'flooring', 'floors': 'flooring', 'floor': 'flooring', 'carpet': 'flooring', 'lvp': 'flooring', 'lvt': 'flooring', 'hardwood': 'flooring', 'vinyl flooring': 'flooring',
  'epoxy': 'epoxy', 'epoxy floors': 'epoxy', 'epoxy flooring': 'epoxy', 'epoxy floor': 'epoxy',
  'tile': 'tile', 'tiles': 'tile', 'ceramic tile': 'tile',
  'cabinets': 'cabinets', 'cabinet': 'cabinets', 'casework': 'cabinets', 'countertops': 'cabinets', 'cabinets and countertops': 'cabinets',
  'millwork': ['millwork', 'cabinets'], 'finish carpentry': ['millwork', 'cabinets'], 'trim carpentry': 'millwork', 'architectural millwork': 'millwork', 'finish carpentry and millwork': 'millwork', 'trim work': 'millwork',
  'doors and hardware': 'doors-hardware', 'door hardware': 'doors-hardware', 'hollow metal': 'doors-hardware', 'hollow metal doors': 'doors-hardware', 'doors frames and hardware': 'doors-hardware',
  'commercial doors': 'doors-hardware', 'overhead doors': 'doors-hardware', 'hardware': 'doors-hardware',
  'specialties': 'specialties', 'specialty items': 'specialties', 'toilet accessories': 'specialties', 'toilet partitions': 'specialties', 'bathroom accessories': 'specialties', 'restroom accessories': 'specialties',
  'signage': 'specialties', 'signs': 'specialties', 'lockers': 'specialties', 'division 10': 'specialties', 'div 10': 'specialties', 'fire extinguishers': 'specialties',
  /* restoration */
  'mitigation': 'mitigation', 'water mitigation': 'mitigation', 'mold remediation': 'mitigation', 'water damage': 'mitigation', 'restoration': 'mitigation',
  'abatement': 'abatement', 'asbestos abatement': 'abatement', 'asbestos': 'abatement', 'lead abatement': 'abatement',
  'cleaning': 'cleaning', 'final clean': 'cleaning', 'janitorial': 'cleaning', 'construction cleaning': 'cleaning', 'pressure washing': 'cleaning',
  'demolition': 'demolition', 'demo': 'demolition', 'selective demolition': 'demolition',
  /* general labor, engineering */
  'general labor': 'general-labor', 'labor': 'general-labor', 'laborers': 'general-labor', 'maintenance': 'general-labor', 'handyman': 'general-labor', 'general labor and maintenance': 'general-labor',
  'engineering': 'engineering', 'engineer': 'engineering', 'civil engineering': 'engineering', 'structural engineering': 'engineering',
  /* suppliers */
  'lumber': 'sup-lumber', 'building materials': 'sup-lumber', 'lumber and building materials': 'sup-lumber', 'roofing materials': 'sup-roofing', 'roofing supply': 'sup-roofing',
  'cabinets and countertops supply': 'sup-cabinets', 'hvac equipment': 'sup-hvac', 'hvac equipment and supplies': 'sup-hvac', 'hvac supplies': 'sup-hvac',
  'plumbing supplies': 'sup-plumbing', 'plumbing supply': 'sup-plumbing', 'electrical supplies': 'sup-electrical', 'electrical supply': 'sup-electrical',
  'paint supplies': 'sup-paint', 'paint and coatings': 'sup-paint', 'drywall supplies': 'sup-drywall', 'insulation supplies': 'sup-drywall', 'flooring materials': 'sup-flooring',
  'concrete supplies': 'sup-concrete', 'ready mix': 'sup-concrete', 'siding materials': 'sup-siding'
};
/* ── typed values that are not trades: where they go instead ── */
const NON_TRADES = {
  'insurance': { services: ['Insurance claims'], note: 'not a trade — the "Insurance claims" services tag' },
  'insurance claims': { services: ['Insurance claims'], note: 'not a trade — the "Insurance claims" services tag' },
  'insurance work': { services: ['Insurance claims'], note: 'not a trade — the "Insurance claims" services tag' },
  'maintenance nashville': { ids: ['general-labor'], areas: ['Nashville'], note: 'trade General labor & maintenance + service area Nashville' },
  'building owner': { review: true, note: 'not a trade — a building owner (owner review)' },
  'gc': { review: true, note: 'not a trade — a general contractor (owner review)' },
  'general contractor': { review: true, note: 'not a trade — a general contractor (owner review)' },
  'independent': { review: true, note: 'not a trade — unclear (owner review)' },
  '5 tool': { review: true, note: 'unclear — "5 tool" (owner review)' },
  'subcontractor': { review: true, note: 'not a trade' }, 'sub': { review: true, note: 'not a trade' }, 'other': { review: true, note: 'not a trade' }, 'vendor': { review: true, note: 'not a trade' }
};
const SERVICES = ['Insurance claims', 'Emergency service (24/7)', 'Commercial', 'Residential', 'Multifamily', 'Design-build', 'Warranty work'];
/* ── service areas (owner 12/9: "a proper picker"): chips grouped by state + "Will travel (miles from city)". places = the counties /
   cities each one covers (job matching reads them; a typed place finds its area here) ── */
const AREA_GROUPS = [
  { id: 'tn', en: 'Tennessee', es: 'Tennessee', areas: [
    ['memphis-metro', 'Memphis metro (all)', 'Área de Memphis (toda)', 'shelby fayette tipton desoto marshall tunica crittenden memphis bartlett germantown collierville cordova arlington lakeland millington atoka covington munford oakland somerville brighton southaven olive branch horn lake hernando west memphis marion holly springs byhalia'],
    ['shelby', 'Shelby County', 'Condado de Shelby', 'shelby memphis bartlett germantown collierville cordova arlington lakeland millington'],
    ['fayette', 'Fayette County', 'Condado de Fayette', 'fayette oakland somerville rossville piperton'],
    ['tipton', 'Tipton County', 'Condado de Tipton', 'tipton covington atoka munford brighton'],
    ['west-tn', 'West Tennessee', 'Oeste de Tennessee', 'shelby fayette tipton madison haywood lauderdale dyer gibson hardeman mcnairy henderson chester crockett obion carroll memphis bartlett germantown collierville cordova arlington lakeland millington atoka covington munford oakland somerville jackson brownsville dyersburg humboldt milan union city ripley bolivar selmer'],
    ['jackson-tn', 'Jackson, TN (Madison County)', 'Jackson, TN (Condado de Madison)', 'madison jackson'],
    ['nashville-metro', 'Nashville metro', 'Área de Nashville', 'davidson williamson rutherford wilson sumner nashville franklin brentwood murfreesboro smyrna hendersonville gallatin lebanon mt juliet mount juliet nolensville antioch'],
    ['statewide-tn', 'Statewide TN', 'Todo Tennessee', 'state:tn'] ] },
  { id: 'ms', en: 'Mississippi', es: 'Misisipi', areas: [
    ['desoto', 'DeSoto County', 'Condado de DeSoto', 'desoto southaven olive branch horn lake hernando'],
    ['marshall-ms', 'Marshall County (MS)', 'Condado de Marshall (MS)', 'marshall holly springs byhalia'],
    ['tunica', 'Tunica County', 'Condado de Tunica', 'tunica'],
    ['north-ms', 'North Mississippi', 'Norte de Misisipi', 'desoto marshall tunica tate panola lafayette lee benton union pontotoc alcorn tippah southaven olive branch horn lake hernando holly springs oxford tupelo senatobia batesville corinth new albany'],
    ['statewide-ms', 'Statewide MS', 'Todo Misisipi', 'state:ms'] ] },
  { id: 'ar', en: 'Arkansas', es: 'Arkansas', areas: [
    ['crittenden', 'Crittenden County', 'Condado de Crittenden', 'crittenden west memphis marion earle'],
    ['east-ar', 'East Arkansas', 'Este de Arkansas', 'crittenden mississippi craighead poinsett cross st francis lee phillips west memphis marion jonesboro blytheville forrest city wynne osceola'],
    ['statewide-ar', 'Statewide AR', 'Todo Arkansas', 'state:ar'] ] }
];
const AREA_BY = {}, AREA_LIST = [];
AREA_GROUPS.forEach(g => g.areas.forEach(a => { const r = { id: a[0], en: a[1], es: a[2], state: g.id, places: a[3].split(' ').length ? placesOf(a[3]) : [] }; AREA_BY[r.id] = r; AREA_LIST.push(r); }));
function placesOf(txt){
  /* two-word places first (olive branch, horn lake, west memphis, …) */
  const multi = ['olive branch', 'horn lake', 'west memphis', 'holly springs', 'union city', 'new albany', 'mt juliet', 'mount juliet', 'st francis', 'forrest city'];
  let rest = ' ' + txt + ' '; const out = [];
  multi.forEach(m => { if (rest.indexOf(' ' + m + ' ') > -1) { out.push(m); rest = rest.split(' ' + m + ' ').join(' '); } });
  return out.concat(rest.split(' ').filter(Boolean));
}
const AREAS = AREA_LIST.map(a => a.en).concat(['Mid-South', 'Nationwide', 'Anywhere']);
/* typed words that mean an area (old free text: "Shelby county", "DeSoto", "Memphis", "Mid-South", "TN" …) — data */
const AREA_ALIASES = { 'mid south': 'memphis-metro', 'midsouth': 'memphis-metro', 'greater memphis': 'memphis-metro', 'memphis metro': 'memphis-metro', 'memphis area': 'memphis-metro', 'memphis': 'shelby',
  'tn': 'statewide-tn', 'tennessee': 'statewide-tn', 'all of tennessee': 'statewide-tn', 'ms': 'statewide-ms', 'mississippi state': 'statewide-ms', 'ar': 'statewide-ar', 'arkansas': 'statewide-ar',
  'west tn': 'west-tn', 'jackson': 'jackson-tn', 'jackson tn': 'jackson-tn', 'nashville': 'nashville-metro', 'middle tennessee': 'nashville-metro', 'middle tn': 'nashville-metro',
  'north ms': 'north-ms', 'n ms': 'north-ms', 'east ar': 'east-ar', 'ne arkansas': 'east-ar', 'northeast arkansas': 'east-ar', 'marshall': 'marshall-ms',
  'nationwide': '*', 'anywhere': '*', 'all': '*', 'statewide': '*' };
/* the old typo rules (TRADESPELL) — a typo still finds its trade */
const TYPOS = [['excavtion', 'excavation'], ['excivation', 'excavation'], ['asphault', 'asphalt'], ['ashpalt', 'asphalt'], ['elevater', 'elevator'], ['sprinker', 'sprinkler'], ['cocnrete', 'concrete'], ['concret', 'concrete'], ['conrete', 'concrete'], ['masonary', 'masonry'], ['masonery', 'masonry'], ['drywal', 'drywall'], ['roffing', 'roofing'],
  ['plumming', 'plumbing'], ['electical', 'electrical'], ['carpentary', 'carpentry'], ['paintng', 'painting'], ['flooing', 'flooring'], ['seleants', 'sealants'], ['cementious', 'cementitious']];

/* ── lookups ── */
const TRADES = [], BY = {};
GROUPS.concat([SUPPLY]).forEach(g => g.trades.forEach(t => { const r = { id: t[0], en: t[1], es: t[2], group: g.id, supply: !!g.supply }; TRADES.push(r); BY[r.id] = r; }));
function vocabOf(v){ v = v && typeof v === 'object' ? v : {};
  return { added: arr(v.added).filter(x => x && s(x.id) && s(x.en)), aliases: v.aliases && typeof v.aliases === 'object' ? v.aliases : {}, ignored: v.ignored && typeof v.ignored === 'object' ? v.ignored : {},
    services: arr(v.services).map(s).filter(Boolean), areas: arr(v.areas).map(s).filter(Boolean), serviceAliases: v.serviceAliases || {}, areaAliases: v.areaAliases || {} }; }
function byId(id, vocab){ if (BY[id]) return BY[id]; if (RETIRED[id]) return BY[RETIRED[id]];   /* patch SITETRADES */
  const a = vocabOf(vocab).added.filter(x => s(x.id) === s(id))[0]; return a ? { id: s(a.id), en: s(a.en), es: s(a.es) || s(a.en), group: s(a.group) || 'added', added: true } : null; }
const LABEL = {}; TRADES.forEach(t => { LABEL[norm(t.en)] = t.id; LABEL[norm(t.es)] = t.id; });
/* patch SITETRADES: a name whose "&" was stripped on the way ("sitework earthwork" — the server's old word list drops it) still finds its trade */
TRADES.forEach(t => [t.en, t.es].forEach(n => { const k = norm(n).replace(/\b(and|y)\b/g, ' ').replace(/\s+/g, ' ').trim(); if (k && !LABEL[k]) LABEL[k] = t.id; }));
function idsOf(x){ if (!x) return null; if (typeof x === 'string') return { ids: [x] }; if (Array.isArray(x)) return { ids: x.slice() }; return { ids: arr(x.ids).slice(), review: !!x.review, note: s(x.note) }; }
function look(k, V){
  if (!k) return null;
  if (LABEL[k]) return { ids: [LABEL[k]], status: 'master' };
  const ad = V.added.filter(x => norm(x.en) === k || (s(x.es) && norm(x.es) === k))[0]; if (ad) return { ids: [s(ad.id)], status: 'approved' };
  if (ALIASES[k]) return Object.assign({ status: 'alias' }, idsOf(ALIASES[k]));
  if (V.aliases[k]) { const a = V.aliases[k]; return { ids: arr(a.ids || a).map(s).filter(Boolean), status: 'approved' }; }
  if (NON_TRADES[k]) { const n = NON_TRADES[k]; return { ids: arr(n.ids).slice(), services: arr(n.services).slice(), areas: arr(n.areas).slice(), review: !!n.review, note: s(n.note), status: 'nontrade' }; }
  return null;
}
function uniq(a){ return a.filter((x, i) => a.indexOf(x) === i); }
function fixTypos(k){ let v = ' ' + k + ' '; TYPOS.forEach(p => { v = v.split(' ' + p[0] + ' ').join(' ' + p[1] + ' '); }); return v.trim(); }
function canonOne(v, vocab){
  const V = vocabOf(vocab), typed = s(v), k = norm(typed);
  const base = { typed: typed, norm: k, ids: [], services: [], areas: [], status: 'unknown', review: false, note: '' };
  if (!k) return base;
  if (V.ignored['trade|' + k]) return Object.assign(base, { status: 'ignored' });
  const tries = [k, fixTypos(k)];
  [k, fixTypos(k)].forEach(x => { if (/s$/.test(x)) tries.push(x.replace(/s$/, '')); else tries.push(x + 's'); });
  tries.push(k.replace(/^(all|commercial|residential|interior|exterior|new|general)\s+/, ''));
  tries.push(k.replace(/\s+(work|works|services?|contractors?|contracting|company|installation|installs?|repairs?|sub|subs)$/, ''));
  for (const t of tries) { const r = look(t, V); if (r) return Object.assign(base, { services: [], areas: [] }, r, { ids: uniq(arr(r.ids).map(id => RETIRED[id] || id).filter(id => byId(id, V))), typed: typed, norm: k }); }   /* patch SITETRADES: a retired id reads as its new trade */
  return base;
}
function canon(list, vocab){
  const out = { ids: [], labels: [], services: [], areas: [], unknown: [], review: [], items: [] }, add = (a, x) => { if (x && a.indexOf(x) < 0) a.push(x); };
  split(list).forEach(v => { const c = canonOne(v, vocab); out.items.push(c);
    c.ids.forEach(id => add(out.ids, id)); arr(c.services).forEach(x => add(out.services, x)); arr(c.areas).forEach(x => add(out.areas, x));
    if (c.status === 'unknown') add(out.unknown, c.typed); if (c.review) add(out.review, c.typed); });
  out.labels = out.ids.map(id => label(id, 'en', vocab)).filter(Boolean);
  return out;
}
function label(id, lang, vocab){ const t = byId(id, vocab); return t ? (lang === 'es' ? t.es || t.en : t.en) : ''; }
function es(name, vocab){ const c = canonOne(name, vocab); return c.ids.length && c.status !== 'unknown' ? c.ids.map(id => label(id, 'es', vocab)).join(', ') : ''; }
function groups(vocab, kind){
  const V = vocabOf(vocab), G = GROUPS.map(g => ({ id: g.id, en: g.en, es: g.es, supply: false, trades: g.trades.map(t => ({ id: t[0], en: t[1], es: t[2] })) }));
  const more = { id: 'added', en: 'More trades', es: 'Más oficios', supply: false, trades: [] };
  V.added.forEach(a => { const gid = GROUP_ALIAS[s(a.group)] || s(a.group); const g = G.filter(x => x.id === gid)[0] || (s(a.group) === 'supply' ? null : more); const t = { id: s(a.id), en: s(a.en), es: s(a.es) || s(a.en) };
    if (g) g.trades.push(t); else if (s(a.group) === 'supply') (more.sup = more.sup || []).push(t); });
  const sup = { id: SUPPLY.id, en: SUPPLY.en, es: SUPPLY.es, supply: true, trades: SUPPLY.trades.map(t => ({ id: t[0], en: t[1], es: t[2] })).concat(more.sup || []) };
  const list = G.concat(more.trades.length ? [{ id: more.id, en: more.en, es: more.es, supply: false, trades: more.trades }] : []);
  /* a supplier: what they sell first; a subcontractor: the trades only (no supplier section); staff / no kind: everything */
  return kind === 'supplier' ? [sup].concat(list) : kind === 'sub' ? list : list.concat([sup]);
}
function chips(vocab, kind){ const out = []; groups(vocab, kind).forEach(g => g.trades.forEach(t => out.push(t.en))); return out; }
/* patch TRADELIC: the two plumbing trades are one family for matching (a "Plumbing" job finds both; the license rule decides invites) */
const FAMILY = { 'plumbing-new': 'plumbing', 'ext-paint': 'paint' };   /* patch EXTPAINT: Exterior paint matches Paint */
const fam = ids => ids.map(id => FAMILY[id] || id);
function same(a, b, vocab){ const x = fam(canon(a, vocab).ids); if (!x.length) return false; const y = fam(canon(b, vocab).ids); return x.some(id => y.indexOf(id) > -1); }
/* ── patch TRADELIC (owner 12/10): Electrical, HVAC and new-construction Plumbing need the sub's state contractor license on file
   (the license number + the license file, PDF or image; an expired one counts as missing). ONE rule for the bid-site sign-up /
   My Profile (server-enforced in subportal.js), the staff "⚠ License needed" chip and "Invite all" (bid-hub.js), the CRM page.
     LIC_TRADES                       the trade ids that need it
     licNeed(trades, vocab)           → the ids of those trades the list holds (a word that means several trades — "Low voltage" —
                                        never makes a license needed; only a trade itself or a one-trade alias)
     licItems(rec)                    → every license on a record, normalised { trades: [ids], number, exp, file, rejected }:
                                        bid-site papers (subdocs items type 'license'), a CRM sub's files (kind / sub 'license'),
                                        the papers copied to the CRM (papersCrm kind 'license'); the record's own licenseExp is the date
                                        of a CRM license file that has none
     licValid(item, today)            → a file, a number (or a CRM file — the office filed it), not expired, not denied
     licMissing(trades, rec, today, vocab) → the needed ids with no valid license covering them (a license naming no trade covers
                                        every one — old papers; a license naming trades covers those; a plumbing license covers both
                                        plumbing trades)
     licLabel(ids, lang, vocab)       → "Electrical, HVAC" ── */
const LIC_TRADES = ['electrical', 'hvac', 'plumbing-new'];
function today10(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function ymd10(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function licNeed(list, vocab){
  const out = [];
  split(list).forEach(v => { const c = canonOne(v, vocab); if (c.status === 'unknown' || c.status === 'ignored' || c.status === 'nontrade') return;
    if (c.ids.length !== 1 && c.status !== 'master') return;
    c.ids.forEach(id => { if (LIC_TRADES.indexOf(id) > -1 && out.indexOf(id) < 0) out.push(id); }); });
  return LIC_TRADES.filter(id => out.indexOf(id) > -1);
}
function licTradesOf(x, vocab){
  const t = arr(x && (x.licTrades || x.trades)).map(s).filter(Boolean);
  if (t.length) { const o = []; t.forEach(v => { const id = byId(v, vocab) ? v : (canonOne(v, vocab).ids[0] || ''); if (LIC_TRADES.indexOf(id) > -1 && o.indexOf(id) < 0) o.push(id); if (id === 'plumbing' && o.indexOf('plumbing-new') < 0) o.push('plumbing-new'); }); return o; }
  /* an old license paper: its type words ("Electrical", "Plumbing", "Mechanical") say what it covers; none → every trade */
  const w = norm([x && x.licType, x && x.label, x && x.licClass].filter(Boolean).join(' '));
  const o = []; if (/\belectric/.test(w)) o.push('electrical'); if (/\b(hvac|mechanical|heating|air conditioning|refrigeration)\b/.test(w)) o.push('hvac'); if (/\bplumb/.test(w)) o.push('plumbing-new');
  return o;
}
function licItems(rec, vocab){
  const r = rec && typeof rec === 'object' ? rec : {}, out = [];
  arr(r.items).concat(Array.isArray(rec) ? rec : []).forEach(d => { if (d && d.type === 'license') out.push({ src: 'bid', trades: licTradesOf(d, vocab), number: s(d.licNumber), exp: ymd10(d.expirationDate), file: !!s(d.fileRef || d.dataUrl), rejected: !!(d.rejected || d.archivedAt) }); });
  arr(r.files).forEach(f => { if (!f || typeof f !== 'object') return; const k = s(f.kind) + ' ' + s(f.sub);
    if (!/\blicense\b/i.test(k) && !(/^license/i.test(s(f.label)))) return;
    out.push({ src: 'crm', trades: licTradesOf(f, vocab), number: s(f.licNumber) || s(r.license || r.licenseNumbers), exp: ymd10(f.exp) || ymd10(r.licenseExp || r.licExpiration), file: !!s(f.ref || f.url || f.path || f.name), crm: true, rejected: !!(f.rejected || f.archived || f.deleted) }); });
  arr(r.papersCrm).concat(arr(r.papers)).forEach(p => { if (p && p.kind === 'license') out.push({ src: 'crm', trades: licTradesOf(p, vocab), number: s(p.licNumber), exp: ymd10(p.exp), file: !!s(p.ref), crm: true, rejected: false }); });
  return out;
}
function licValid(it, today){ if (!it || it.rejected || !it.file) return false; if (!it.crm && !s(it.number)) return false; return !(it.exp && it.exp < (today || today10())); }
function licMissing(list, rec, today, vocab){
  const need = licNeed(list, vocab); if (!need.length) return [];
  const ok = licItems(rec, vocab).filter(it => licValid(it, today));
  return need.filter(id => !ok.some(it => !it.trades.length || it.trades.indexOf(id) > -1));
}
function licLabel(ids, lang, vocab){ return arr(ids).map(id => label(id, lang, vocab)).filter(Boolean).join(', '); }
/* the areas a typed text means: { ids, known (labels), unknown (typed pieces), travel: { miles, from } | null } */
function areaById(id, vocab){ if (AREA_BY[id]) return AREA_BY[id]; const a = arr(vocabOf(vocab).areas).filter(x => x && typeof x === 'object' && s(x.id) === s(id))[0]; return a ? { id: s(a.id), en: s(a.en), es: s(a.es) || s(a.en), state: s(a.state) || 'added', places: placesOf(norm(a.places || a.en)) } : null; }
function areaLabel(id, lang, vocab){ if (id === '*') return lang === 'es' ? 'Cualquier lugar' : 'Anywhere'; const a = areaById(id, vocab); return a ? (lang === 'es' ? a.es : a.en) : ''; }
function areaOne(k, V){
  if (!k) return null;
  const L = AREA_LIST.concat(arr(V.areas).filter(x => x && typeof x === 'object' && s(x.id)).map(x => areaById(x.id, V)).filter(Boolean));
  for (const a of L) if (norm(a.en) === k || norm(a.es) === k || a.id === k) return a.id;
  if (AREA_ALIASES[k]) return AREA_ALIASES[k];
  if (V.areaAliases && V.areaAliases[k]) return s(V.areaAliases[k]);
  const hits = L.filter(a => a.places.indexOf(k) > -1).sort((x, y) => x.places.length - y.places.length);
  return hits.length ? hits[0].id : null;
}
function areaCanon(text, vocab){
  const V = vocabOf(vocab), out = { ids: [], known: [], unknown: [], travel: null };
  let txt = Array.isArray(text) ? text.join(', ') : s(text);
  const tm = /(?:will\s+travel|travel|within)\D{0,20}?(\d{1,4})\s*(?:mi|miles?|millas?)\b(?:\s*(?:of|from|de|desde)\s+([A-Za-z .'-]{2,40}))?/i.exec(txt);
  if (tm) { out.travel = { miles: Math.min(2000, parseInt(tm[1], 10) || 0), from: s(tm[2]).replace(/[.\s]+$/, '') }; txt = txt.replace(tm[0], ' '); }
  split(txt.replace(/\band\b|\by\b/gi, ',')).forEach(p => {
    const k0 = norm(p); if (!k0 || V.ignored['area|' + k0]) return;
    const k1 = k0.replace(/\s+(county|co|counties|cnty|city|area|metro|tn|ms|ar)$/, '').replace(/^(all of|city of|greater|condado de)\s+/, '').trim();
    const id = areaOne(k0, V) || areaOne(k1, V) || areaOne(k1.replace(/\s+(county|co|city)$/, ''), V);
    if (id) { if (out.ids.indexOf(id) < 0) out.ids.push(id); } else if (out.unknown.indexOf(p) < 0) out.unknown.push(p);
  });
  out.known = out.ids.map(id => areaLabel(id, 'en', V)).filter(Boolean);
  return out;
}
function areaCheck(text, vocab){ const c = areaCanon(text, vocab); return { known: c.known, unknown: c.unknown, ids: c.ids, travel: c.travel }; }
function areaGroups(vocab){
  const V = vocabOf(vocab), G = AREA_GROUPS.map(g => ({ id: g.id, en: g.en, es: g.es, areas: g.areas.map(a => ({ id: a[0], en: a[1], es: a[2] })) }));
  arr(V.areas).forEach(a => { if (!a || typeof a !== 'object' || !s(a.id)) return; const g = G.filter(x => x.id === s(a.state))[0] || G[0]; g.areas.push({ id: s(a.id), en: s(a.en), es: s(a.es) || s(a.en) }); });
  return G;
}
/* the sub's areas from the profile (serviceAreas ids + the typed text, the travel radius) */
function profileAreas(p, vocab){
  p = p || {};
  const c = areaCanon(s(p.serviceArea), vocab), ids = arr(p.serviceAreas).map(s).filter(x => x === '*' || areaById(x, vocab));
  c.ids.forEach(x => { if (ids.indexOf(x) < 0) ids.push(x); });
  const miles = parseInt(p.travelMiles, 10) || (c.travel && c.travel.miles) || 0, from = s(p.travelFrom) || (c.travel && c.travel.from) || s(p.businessCity);
  return { ids: ids, travel: miles ? { miles: miles, from: from } : null, typed: c.unknown };
}
function hasArea(p, vocab){ const a = profileAreas(p, vocab); return !!(a.ids.length || a.travel || a.typed.length); }
/* where a job is → 'in' (their area covers it) | 'out' | 'unknown' (no location on the job, or no area on the sub). Never excludes anyone:
   the job list / invite list rank and flag with it. */
const ST_RX = /\b(tn|tennessee|ms|mississippi|ar|arkansas)\b(?:\s*\d{5}(?:-\d{4})?)?\s*$/;
function jobPlace(job){
  job = job || {};
  const txt = norm([job.address, job.jobAddress, job.siteAddress, job.location, job.city, job.county, job.state, job.zip].filter(x => typeof x === 'string' || typeof x === 'number').join(' , '));
  let st = norm(job.state); const m = ST_RX.exec(norm([job.address, job.location, job.city, job.state].filter(x => typeof x === 'string').join(' ')));
  if (!/^(tn|ms|ar)$/.test(st)) st = m ? ({ tennessee: 'tn', mississippi: 'ms', arkansas: 'ar' }[m[1]] || m[1]) : '';
  return { text: txt, state: st };
}
function areaFit(job, profile, vocab){
  const J = jobPlace(job); if (!J.text) return 'unknown';
  const A = profileAreas(profile, vocab); if (!A.ids.length && !A.travel) return 'unknown';
  if (A.ids.indexOf('*') > -1) return 'in';
  const t = ' ' + J.text + ' ';
  for (const id of A.ids) { const a = areaById(id, vocab); if (!a) continue;
    for (const pl of a.places) { if (/^state:/.test(pl)) { if (J.state === pl.slice(6)) return 'in'; } else if (t.indexOf(' ' + pl + ' ') > -1) return 'in'; } }
  if (A.travel) { const f = norm(A.travel.from); if (f && t.indexOf(' ' + f + ' ') > -1) return 'in';
    if (A.travel.miles >= 150 && J.state && J.state === norm(profile && profile.businessState)) return 'in'; }
  return 'out';
}
function serviceCheck(list, vocab){
  const V = vocabOf(vocab), known = [], unknown = [], K = {}; SERVICES.concat(V.services).forEach(x => { K[norm(x)] = x; }); Object.keys(V.serviceAliases || {}).forEach(k => { K[k] = s(V.serviceAliases[k]); });
  split(list).forEach(p => { const k = norm(p); if (!k || V.ignored['service|' + k]) return; if (K[k]) { if (known.indexOf(K[k]) < 0) known.push(K[k]); } else if (unknown.indexOf(p) < 0) unknown.push(p); });
  return { known, unknown };
}
function reportRows(){
  const rows = [];
  Object.keys(ALIASES).forEach(k => { const r = idsOf(ALIASES[k]); rows.push({ typed: k, to: r.ids.map(id => BY[id].en), where: 'trade', unsure: !!r.review, note: s(r.note) }); });
  Object.keys(NON_TRADES).forEach(k => { const n = NON_TRADES[k]; rows.push({ typed: k, to: arr(n.ids).map(id => BY[id].en), services: arr(n.services), areas: arr(n.areas), where: 'not a trade', unsure: !!n.review, note: s(n.note) }); });
  return rows;
}
const API = { LIC_TRADES, licNeed, licItems, licValid, licMissing, licLabel, licTradesOf, GROUPS, SUPPLY, RETIRED, GROUP_ALIAS, ALIASES, NON_TRADES, SERVICES, AREAS, AREA_GROUPS, AREA_ALIASES, AREA_LIST, areaById, areaLabel, areaCanon, areaGroups, profileAreas, hasArea, jobPlace, areaFit, TRADES, norm, split, canonOne, canon, label, es, groups, chips, same, areaCheck, serviceCheck, reportRows, byId, vocabOf };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcTrades = API;
})(typeof window !== 'undefined' ? window : null);
