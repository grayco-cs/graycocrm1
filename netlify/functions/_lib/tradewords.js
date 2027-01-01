/* ============================================================================
   GrayCo — how bid documents and subs WRITE a trade → the one trade list.   netlify/functions/_lib/tradewords.js   (patch SUBSORT)

   Owner 12/28: "i need to make sure my subs are better grouped for that". The list stays /trades-core.js (its ids, its buttons, what the
   office added). Here is only how the same trade is written in a commercial scope: CSI division and section numbers and titles, short forms
   ("GWB", "HM doors", "DFH"), Spanish. A word is read whole or not at all: "Roof truss supplier" is not a roof.

   read(v, vocab) → { typed, ids: [trade ids], sure, options: [ids it could be], supply }
     sure    → it says exactly which trade
     options → it covers several ("Division 09 Finishes", a plain "Roofing"): a person says which, nobody is picked by it alone
     supply  → what a supplier sells
   readList(list, vocab)   → { ids, open: [read() of what is not clear], items }
   jobTrades(job, vocab)   → { items: [{ id, label, wide, from }], unknown: [typed] }
   ========================================================================== */
'use strict';
const TC = require('../../../trades-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function uniq(a){ return a.filter((x, i) => x && a.indexOf(x) === i); }
/* new-construction plumbing and service plumbing are one group here; the license rule looks at the job itself */
function fam(id){ return id === 'plumbing-new' ? 'plumbing' : s(id); }
function flat(v){ return s(v).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function norm(v){ return TC.norm(flat(v)); }

const ROOF = ['tpo', 'epdm', 'metal-roof', 'shingle'], FLAT = ['tpo', 'epdm'], SIDE = ['fiber-cement', 'vinyl-siding', 'lp-smartside'], WET = ['below-grade', 'cementitious', 'traffic-coating', 'sealants'], DOOR = ['doors-hardware', 'windows-doors'];
const DIV = { '02': ['demolition', 'abatement'], '03': 'concrete', '04': 'masonry', '05': 'steel', '06': ['framing', 'millwork', 'cabinets', 'trusses'], '07': ['tpo', 'epdm', 'metal-roof', 'shingle', 'insulation', 'below-grade', 'sealants', 'air-barrier', 'eifs'],
  '08': ['doors-hardware', 'glass', 'windows-doors'], '09': ['drywall', 'paint', 'flooring', 'tile', 'ceilings', 'epoxy', 'metal-framing'], '10': 'specialties', '12': ['cabinets'], '13': ['metal-building'], '14': 'elevators', '21': 'fire-protection', '22': 'plumbing', '23': 'hvac',
  '26': 'electrical', '27': 'low-voltage', '28': 'low-voltage', '31': 'sitework', '32': ['paving', 'concrete', 'landscaping', 'fencing'], '33': 'civil' };
/* section numbers, by their first four digits */
const SEC = { '0241': 'demolition', '0282': 'abatement', '0283': 'abatement', '0510': 'steel', '0512': 'steel', '0521': 'steel', '0531': 'steel', '0540': 'metal-framing', '0550': 'steel', '0551': 'metal-stairs', '0552': 'steel',
  '0610': 'framing', '0611': 'framing', '0616': 'framing', '0617': 'trusses', '0620': 'millwork', '0622': 'millwork', '0640': 'millwork', '0641': 'cabinets', '0642': 'millwork', '0646': 'millwork',
  '0711': 'below-grade', '0713': 'below-grade', '0714': 'below-grade', '0716': 'cementitious', '0718': 'traffic-coating', '0721': 'insulation', '0724': 'eifs', '0725': 'air-barrier', '0726': 'air-barrier', '0727': 'air-barrier', '0731': 'shingle', '0741': 'metal-roof', '0746': SIDE,
  '0750': FLAT, '0753': 'epdm', '0754': 'tpo', '0761': 'metal-roof', '0792': 'sealants', '0811': 'doors-hardware', '0814': 'doors-hardware', '0833': 'doors-hardware', '0836': 'doors-hardware', '0871': 'doors-hardware', '0841': 'glass', '0843': 'glass', '0844': 'glass', '0880': 'glass', '0881': 'glass',
  '0850': 'windows-doors', '0851': 'windows-doors', '0852': 'windows-doors', '0853': 'windows-doors', '0921': 'drywall', '0922': 'metal-framing', '0924': 'eifs', '0929': 'drywall', '0930': 'tile', '0931': 'tile', '0951': 'ceilings', '0953': 'ceilings', '0964': 'flooring', '0965': 'flooring', '0968': 'flooring',
  '0967': 'epoxy', '0990': 'paint', '0991': 'paint', '0993': 'paint', '0996': 'paint', '1232': 'cabinets', '1235': 'cabinets', '1236': 'cabinets', '1334': 'metal-building', '3110': 'clearing', '3120': 'sitework', '3122': 'sitework', '3123': 'sitework', '3125': 'erosion',
  '3211': 'paving', '3212': 'paving', '3213': 'concrete', '3216': 'concrete', '3217': 'paving', '3231': 'fencing', '3280': 'landscaping', '3284': 'landscaping', '3290': 'landscaping', '3292': 'landscaping', '3293': 'landscaping', '3336': 'septic' };
const SEC_ANY = { '03': 'concrete', '04': 'masonry', '10': 'specialties', '14': 'elevators', '21': 'fire-protection', '22': 'plumbing', '23': 'hvac', '26': 'electrical', '27': 'low-voltage', '28': 'low-voltage', '33': 'civil' };

/* the same trade, written another way. A list = it could be any of them */
const WORDS = {};
function put(to, text){ text.split('|').forEach(w => { WORDS[norm(w)] = to; }); }
put(DIV['02'], 'existing conditions'); put('demolition', 'building demolition|structure demolition|wrecking|demolicion|demoliciones|gut|gut demo|interior demo');
put('concrete', 'cast in place concrete|cast in place|cip concrete|concrete forming|concrete reinforcing|concrete finishing|concrete finisher|rebar|reinforcing steel|tilt up|tilt up concrete|tilt wall|site concrete|sidewalks|sidewalk|curb and gutter|curbs|slab|slabs|slab on grade|foundation|footings|concreto|cimentacion|cimientos|banquetas|building concrete|structural concrete|concrete work');
put('masonry', 'unit masonry|concrete masonry units|cmu block|brick masonry|block masonry|brickwork|bricklayer|bricklaying|mason|masons|mamposteria|albanileria|albanil|ladrillo|block y ladrillo|stone veneer');
put('steel', 'metals|structural metals|structural steel framing|structural and misc steel|metal fabrications|steel joists|joists and deck|steel joists and deck|metal deck|metal decking|steel deck|acero|acero estructural|soldadura|soldador|herreria|structural steel erection|structural steel fabrication|miscellaneous steel');
put('metal-framing', 'cold formed metal framing|cold formed framing|cfmf|light gage framing|light gauge metal framing|lgmf|metal stud|non structural metal framing|interior metal framing|estructura metalica ligera');
put('framing', 'wood frame|wood framing and sheathing|sheathing|framers|armazon|enmarcado|rough framing|lumber framing');
put(['framing', 'millwork'], 'carpinteria|carpintero|carpentry|carpenter|carpenters'); put(DIV['06'], 'wood plastics and composites|wood and plastics|woods and plastics|wood plastics composites');
put('millwork', 'millwork|finish carpentry|architectural woodwork|interior trim|finish carpenter|interior architectural woodwork|carpinteria de acabados|ebanisteria');
put('cabinets', 'architectural wood casework|custom casework|plastic laminate casework|laminate clad casework|gabinetes|cabinetry|cabinet installation|countertop|granite countertops|quartz countertops|cubiertas');
put('insulation', 'thermal insulation|building insulation|batt insulation|blown insulation|blown in insulation|spray foam insulation|sprayed foam insulation|foam insulation|aislamiento|aislante|aislamiento termico');
put(DIV['07'], 'thermal and moisture protection|thermal moisture protection'); put(ROOF, 'roofing|roof|roofer|roofers|roofs|roof repair|roof repairs|roof replacement|roofing repair|reroof|re roof|re roofing|reroofing|new roof|new roofing|general roofing|all roofing|all types of roofing|techos|techo|techado|techador|techadores|atlas|residential roofing');
put(FLAT, 'commercial roofing|commercial roof|single ply roofing|single ply|single ply membrane roofing|membrane roofing|low slope roofing|flat roofing|flat roof|flat roofs|roof membrane|modified bitumen|mod bit|built up roofing|techos planos');
put('tpo', 'thermoplastic polyolefin roofing|thermoplastic membrane roofing|thermoplastic polyolefin tpo roofing|tpo membrane|tpo roof|tpo membrane roofing|techos tpo|techo tpo|tpo single ply roofing'); put('epdm', 'epdm membrane|epdm roof|rubber roof|rubber roofing|epdm membrane roofing|elastomeric membrane roofing');
put('metal-roof', 'metal panel roofing|metal roof panels|standing seam metal roofing|standing seam metal roof|standing seam metal roof panels|standing seam roofing|techos de metal|techo de metal|r panel roofing'); put('shingle', 'asphalt shingle roofing|asphalt shingle roof|composition shingles|architectural shingles|teja|tejas|techos de teja|techo de teja');
put('shingle', 'roofing shingles|roofing shingle|roof shingles|shingle roofs|roofing asphalt shingles'); put('tpo', 'roofing tpo'); put('epdm', 'roofing epdm'); put('metal-roof', 'roofing metal|roofing standing seam');
put('gutters', 'gutters and downspouts|gutter and downspout|downspouts|canaletas|canalones'); put(SIDE, 'siding|exterior siding|siding contractor|revestimiento|all siding'); put('fiber-cement', 'hardie siding|james hardie|fiber cement panels|cement board siding');
put(WET, 'waterproofing|dampproofing|dampproofing and waterproofing|waterproofing and dampproofing|impermeabilizacion|exterior waterproofing|commercial waterproofing'); put('air-barrier', 'air barrier system|fluid applied air barrier|water resistive barrier|weather resistive barrier|wrb|air and vapor barrier|barrera de aire');
put('sealants', 'joint sealant|caulk and seal|caulking and joint sealants|sealants and caulking|selladores|calafateo|sellador'); put('eifs', 'portland cement plaster|cement plaster|portland cement plastering|exterior plaster|estuco|exterior insulation finish system|synthetic stucco|three coat stucco');
put(DIV['08'], 'openings'); put(DOOR, 'doors|door|puertas|puerta|door installation|door installer|door install'); put('doors-hardware', 'hm doors|hmd|hollow metal frames|hollow metal doors and frames|hollow metal doors frames|dfh|door frames and hardware|doors and frames|doors frames|doors frames hardware|doors frames and hardware|hollow metal doors frames and hardware|doors hardware and frames|finish hardware|door and hardware|wood doors and hardware|coiling doors|overhead coiling doors|roll up doors|sectional doors|garage doors|puertas y herrajes|interior doors and hardware');
put('windows-doors', 'window installation|vinyl windows|aluminum windows|replacement windows|ventanas|ventana|ventanas y puertas|puertas y ventanas|doors and windows|window and door|windows and exterior doors');
put('glass', 'storefront|storefronts|glazing|glass and glazing|aluminum storefront|aluminum storefronts|aluminum entrances and storefronts|entrances and storefronts|aluminum framed entrances and storefronts|storefront and glazing|glass and aluminum|curtain walls|glazed curtain walls|glazier|vidrio|vidrios|cristales|vidrieria|storefront glazing');
put(DIV['09'], 'finishes|interior finishes|acabados'); put('drywall', 'gypsum board|gypsum board assemblies|gyp|gyp bd|gyp board|gwb|gypsum wallboard|gypsum drywall|drywall finishing|drywall hanging|drywall and finishing|drywall hanging and finishing|drywall install|drywall installation|drywall repair|drywall repairs|drywaller|drywallers|drywal|dry wall|tape and bed|tape and float|taping|tablaroca|tabla roca|tabla yeso|yeso|sheet rock|sheetrock hanging|sheetrock and finish');
put('ceilings', 'acoustical panel ceilings|acoustical tile ceilings|acoustical ceiling tile|acoustic ceiling|acoustical ceiling|acoustic ceiling tile|act ceilings|act ceiling|suspended ceilings|suspended ceiling|suspended acoustical ceilings|drop ceiling|ceiling grid|ceiling tile|ceiling tiles|plafones|plafon|plafones acusticos|cielo raso|techo falso|techos falsos');
put('flooring', 'resilient flooring|resilient floor|resilient tile flooring|resilient base|vct|vinyl composition tile|vinyl tile|carpeting|carpet tile|carpet and resilient flooring|floor covering|floor coverings|floor finishes|lvt flooring|lvp flooring|luxury vinyl tile|wood flooring|hardwood floors|hardwood flooring|flooring installation|flooring installer|laminate flooring|pisos|piso|alfombra|alfombras|instalacion de pisos'); put('epoxy', 'resinous flooring|resinous floors|epoxy coatings|epoxy resin flooring|pisos epoxicos|piso epoxico');
put('tile', 'tiling|ceramic tiling|ceramic|porcelain tile|ceramic and porcelain tile|tile setter|tile setting|tile installation|tile install|tile and stone|tile work|tile flooring|azulejo|azulejos|loseta|losetas');
put('paint', 'paint and coatings|paints and coatings|painting and coating|painting and coatings|interior painting|interior and exterior painting|int ext painting|painting interior and exterior|high performance coatings|painting contractor|commercial painting|painters and decorators|pintura|pintura interior|pintor|pintores|pintura y acabados'); put('ext-paint', 'exterior paint and coatings|pintura exterior');
put(['paint'], 'wallcovering|wallcoverings|wall covering|wall coverings|wallpaper');
put('specialties', 'toilet and bath accessories|toilet partitions and accessories|toilet partitions|toilet compartments|restroom partitions|bathroom partitions|bath accessories|fire extinguisher cabinets|fire extinguishers and cabinets|corner guards|wall protection|signage and graphics|letreros|building specialties|accesorios de bano|division 10 specialties');
put(['cabinets'], 'furnishings'); put(['metal-building'], 'special construction'); put('metal-building', 'pre engineered building|pre engineered buildings|preengineered metal building|preengineered metal buildings|metal building systems|metal building erector|edificios metalicos|edificio metalico|red iron building');
put('elevators', 'conveying equipment|conveying systems|elevator maintenance|elevadores|elevador|ascensores');
put('fire-protection', 'fire sprinkler system|fire sprinkler systems|water based fire suppression systems|water based fire suppression|wet pipe sprinkler system|wet pipe sprinkler systems|fire suppression systems|fire protection systems|fire sprinkler contractor|proteccion contra incendio|rociadores contra incendio'); put(['fire-protection', 'landscaping'], 'sprinkler|sprinklers|sprinkler system|sprinkler systems|rociadores');
put('landscaping', 'lawn sprinkler|lawn sprinklers|lawn sprinkler system|lawn sprinkler systems|yard sprinklers|irrigation sprinklers');
put('plumbing', 'gas line|gas lines|natural gas piping|plumbers|plbg|plmb|plumb|plumbing fixtures|plumbing piping|plumbing and gas|plumbing and gas piping|gas piping|domestic water piping|commercial plumbing|plomero|plomeros|plomeria comercial|fontaneria|facility plumbing|residential plumbing');
put('hvac', 'heating ventilating and air conditioning|heating ventilation and air conditioning|heating ventilating and air conditioning hvac|heating and cooling|heating cooling|heating and air conditioning|heating air conditioning|air conditioning|heating|mech|mech hvac|hvacr|mechanical hvac|hvac mechanical|mechanical and hvac|hvac systems|duct work|hvac ductwork|sheet metal ductwork|aire acondicionado|clima|climatizacion|calefaccion|calefaccion y aire|commercial hvac');
put(['electrical', 'plumbing', 'hvac'], 'mep|mechanical electrical and plumbing|mechanical electrical plumbing|building systems');
put('electrical', 'elec|elect|electricians|electrical power|lighting|light fixtures|electrical and lighting|power and lighting|electrical power and lighting|electrical systems|commercial electrical|electrico|electricidad|electricista|electricistas|iluminacion|instalacion electrica|electrical wiring');
put('low-voltage', 'low voltage|low volt|low voltage cabling|low voltage systems|communications|voice and data|data and voice|voice data|telecommunications|structured cabling systems|electronic safety and security|electronic security|fire alarm|fire alarms|fire alarm system|fire alarm systems|fire detection and alarm|bajo voltaje|alarma contra incendio|security cameras|data wiring');
put('sitework', 'site|site grading|earthworks|excavacion|excavaciones|terraceria|terracerias|movimiento de tierras|nivelacion|grading and earthwork|earthwork and grading|mass excavation|site excavation|building pad'); put('clearing', 'site clearing and grubbing|land clearing and grubbing|desmonte|tala de arboles|poda de arboles|tree cutting'); put('erosion', 'erosion and sediment control|erosion and sedimentation control|control de erosion|erosion sediment control');
put('civil', 'storm drainage utilities|site water utilities|sanitary sewerage|sanitary sewerage utilities|site utility|wet utilities|storm and sanitary sewer|storm sewers|water utilities|drenaje|drenaje pluvial|servicios subterraneos'); put('septic', 'sistema septico|fosas septicas|septic tank installation|onsite septic|on site wastewater treatment');
put(DIV['32'], 'exterior improvements|site improvements'); put('paving', 'asphalt pavement|bituminous paving|pavement|asphalt paving and striping|asphalt repair|asfalto|pavimentacion|pavimento|line striping|striping and signage'); put('landscaping', 'planting|plantings|irrigation systems|irrigation system|landscape and irrigation|landscaping and irrigation|landscape irrigation|turf and grasses|lawn maintenance|lawn service|jardineria|jardinero|paisajismo|riego|sistema de riego');
put('fencing', 'fences and gates|chain link fences and gates|chain link fences|fence installation|fence and gates|wood fence|wood fences|wood decks|cercas|cerca|bardas');
put('cleaning', 'final cleaning|post construction cleaning|post construction cleanup|construction cleanup|final cleanup|cleanup|clean up|janitorial services|power washing|pressure wash|limpieza|limpieza final|limpieza de construccion|limpieza de obra'); put('abatement', 'hazmat|hazardous material abatement|hazardous materials abatement|asbestos removal|asbesto|remocion de asbesto|lead paint abatement|hazardous building materials abatement');
put('mitigation', 'mold remediation|mold removal|water restoration|water and fire restoration|fire and water restoration|fire restoration'); put('general-labor', 'mano de obra|mano de obra general|general laborers|day labor|labor only'); put('metal-stairs', 'metal stairs and handrails|steel stairs and handrails|escaleras metalicas');
put('trusses', 'roof truss|truss|roof trusses|floor trusses|roof and floor trusses|metal plate connected wood trusses|truss installation|armaduras');

const SELLS = { shingle: 'sup-roofing', tpo: 'sup-roofing', epdm: 'sup-roofing', 'metal-roof': 'sup-roofing', gutters: 'sup-roofing', drywall: 'sup-drywall', insulation: 'sup-drywall', ceilings: 'sup-drywall', 'metal-framing': 'sup-drywall', paint: 'sup-paint', 'ext-paint': 'sup-paint', epoxy: 'sup-paint',
  flooring: 'sup-flooring', tile: 'sup-flooring', cabinets: 'sup-cabinets', 'windows-doors': 'sup-windows', 'doors-hardware': 'sup-windows', glass: 'sup-windows', concrete: 'sup-concrete', masonry: 'sup-concrete', plumbing: 'sup-plumbing', electrical: 'sup-electrical', 'low-voltage': 'sup-electrical', hvac: 'sup-hvac',
  'vinyl-siding': 'sup-siding', 'fiber-cement': 'sup-siding', 'lp-smartside': 'sup-siding', eifs: 'sup-siding', framing: 'sup-lumber', trusses: 'sup-lumber', millwork: 'sup-lumber', 'below-grade': 'sup-waterproofing', sealants: 'sup-waterproofing', cementitious: 'sup-waterproofing', 'air-barrier': 'sup-waterproofing' };
function sellsOf(ids){ return uniq(arr(ids).map(id => /^sup-/.test(id) ? id : SELLS[id])); }
const SUPPLY = /\b(suppl(?:y|ies|ier|iers|ying)|materials?|distribut(?:or|ors|ion|ing)|wholesale|manufacturer|proveedor(?:es)?|suministros?|material(?:es)?)\b/;
const INSTALL = /\b(labor and materials?|materials? and labor|furnish and install|supply and install|supply and installation|turnkey|labor only)\b/g;

/* a company name that says it sells: a supply house, a store, a yard. Its trade word alone does not make it a sub → a person says which */
const SELLER = /suppl(?:y|ies|iers?)\b|\b(?:materials?|distribut(?:ors?|ion|ing)|distribuidora?|wholesalers?|wholesale|warehouse|outlet|depot|stores?|showroom|sales|products|lumber|lumberyard|manufactur(?:ers?|ing)|mfg|ready ?mix|redi ?mix|equipment|rentals?|proveedor(?:a|es)?|suministros?|materiales|ferreteria|tienda|almacen|sherwin williams|benjamin moore|lowes|ferguson|graybar|fastenal|grainger|daltile|builders firstsource|floor and decor)\b|\b(?:cent(?:er|re)|gallery|market|mart|shop|shoppe)(?: (?:llc|l l c|inc|co|company|corp|ltd))*$/;
function sellerName(){ return arr(Array.prototype.slice.call(arguments)).map(s).find(v => v && SELLER.test(norm(v).replace(INSTALL, ' ').trim())) || ''; }
const SUPPLIER_WORD = /^(?:materials? )?suppliers?$|^supply(?: house)?$|^material supply$|^proveedor(?:es)?$/;
/* one of our supplier buttons that reads like a sub's trade ("Cabinets & countertops") → the sub's trade it could be too */
const EITHER = { 'sup-cabinets': 'cabinets', 'sup-paint': 'paint' };
function either(items){ return uniq([].concat.apply([], arr(items).filter(i => i.supply && !SUPPLY.test(norm(i.typed))).map(i => i.ids.map(id => EITHER[id])))); }

function hit(to){ const ids = arr(Array.isArray(to) ? to : [to]); return Array.isArray(to) ? { ids: [], options: uniq(to.map(fam)), sure: false } : { ids: uniq(ids.map(fam)), options: [], sure: ids.length > 0 }; }
function code(t){   /* "09 29 00 Gypsum Board", "092900", "Division 9: Finishes", "Div. 26" → { sec, div, word, rest } */
  let m = /^(?:(?:csi|spec(?:ification)?s?|section|sec)\s*\.?\s*)*(\d{2})\s?-?(\d{2})\s?-?(\d{2})(?:\.\d+)?\b[\s:.\-–—)]*(.*)$/i.exec(t); if (m) return { sec: m[1] + m[2], div: m[1], word: true, rest: m[4] };
  m = /^(?:csi\s*)?div(?:ision|n)?s?\s*\.?\s*#?\s*(\d{1,2})\b[\s:.\-–—)]*(.*)$/i.exec(t); if (m) return { sec: '', div: ('0' + m[1]).slice(-2), word: true, rest: m[2] };
  m = /^(\d{2})\s*[:.\-–—)]*\s+(.+)$/.exec(t); if (m) return { sec: '', div: m[1], word: false, rest: m[2] };
  m = /^(.+?)[\s(,\-–—]+(?:csi\s*)?div(?:ision)?\.?\s*(\d{1,2})\)?$/i.exec(t); if (m) return { sec: '', div: ('0' + m[2]).slice(-2), word: true, rest: m[1] };
  return null;
}
function one(k, V){   /* one whole phrase → hit | null */
  if (!k) return null; const al = V && V.aliases && V.aliases[k], said = uniq(arr(al && al.ids || al).map(fam)); if (said.length) return { ids: said, options: [], sure: true };   /* the office decided what this word means */
  if (Object.prototype.hasOwnProperty.call(WORDS, k)) return hit(WORDS[k]);
  const c = TC.canonOne(k, V); if (/^(master|alias|approved)$/.test(c.status) && c.ids.length) return c.review ? { ids: [], options: uniq(c.ids.map(fam)), sure: false } : { ids: uniq(c.ids.map(fam)), options: [], sure: true };
  return c.status === 'nontrade' || c.status === 'ignored' ? { ids: c.review ? [] : uniq(c.ids.map(fam)), options: [], sure: !c.review && c.ids.length > 0, none: !c.ids.length } : null;
}
function phrase(t, V){
  const k0 = norm(t); if (!k0) return null; let r = one(k0, V); if (r) return r;
  const k = k0.replace(INSTALL, ' ').replace(/^(?:bid package|trade package|package|trade contract|bp|scope of work|scope)\s*(?:no\s*)?\d*[a-z]?\s+/, '').replace(/\s+(?:scope of work|scope|package|bid package|trade|subcontract|only|crew|crews|complete)$/, '').replace(/\s+/g, ' ').trim();
  if (k && k !== k0) { r = one(k, V); if (r) return r; }
  const m = /^(?:instalacion de|trabajos? de|servicios? de|contratista de)\s+(.+)$/.exec(k || k0); if (m) return one(m[1], V);
  return null;
}
const read0 = (v, V) => {
  const t = flat(v), base = { typed: s(v), ids: [], options: [], sure: false, supply: false }; if (!t) return base;
  const m0 = TC.canonOne(s(v), V); if (/^(master|approved)$/.test(m0.status) && m0.ids.length && !m0.review) return Object.assign(base, { ids: uniq(m0.ids.map(fam)), sure: true, supply: m0.ids.every(id => /^sup-/.test(id)) });   /* one of our own buttons */
  const sells = SUPPLY.test(norm(t).replace(INSTALL, ' ')) && !/^(paint|painting)s? and coatings?$/.test(norm(t)), c = code(t);
  if (c && !sells) {
    const p = phrase(c.rest, V); if (p && p.sure) return Object.assign(base, p);   /* the title says it */
    if (c.word) { const to = c.sec ? SEC[c.sec] || SEC_ANY[c.div] : null; if (to) return Object.assign(base, hit(to)); if (p && p.options.length) return Object.assign(base, p); if (DIV[c.div]) return Object.assign(base, c.sec ? { options: uniq(arr(Array.isArray(DIV[c.div]) ? DIV[c.div] : [DIV[c.div]]).map(fam)) } : hit(DIV[c.div])); }
    else if (p) return Object.assign(base, p);
  }
  if (sells) { const x = TC.canonOne(norm(t), V); let ids = x.ids.filter(id => /^sup-/.test(id)); if (!ids.length) { const p = phrase(norm(t).replace(SUPPLY, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:de|para)\s+/, ''), V); if (p) ids = sellsOf(p.ids.concat(p.options)); } return Object.assign(base, { ids, supply: true, sure: ids.length > 0 }); }
  const p = phrase(t, V); if (p) return Object.assign(base, p, { supply: p.ids.length > 0 && p.ids.every(id => /^sup-/.test(id)) });
  /* "Drywall & paint", "Pintura y azulejo": every part must be a trade */
  const parts = norm(t).split(/\s+(?:and|y|plus|with)\s+/).filter(Boolean);
  if (parts.length > 1 && parts.length < 7) { const P = parts.map(x => phrase(x, V)); if (P.every(x => x && (x.sure || x.options.length))) return Object.assign(base, { ids: uniq([].concat.apply([], P.map(x => x.ids))), options: uniq([].concat.apply([], P.map(x => x.options))), sure: P.every(x => x.sure) }); }
  return base;
};
function read(v, vocab){ const r = read0(v, vocab); delete r.none; return r; }
const GENERIC = /^(sub|subs|subcontractor|subcontractors|vendor|vendors|other|contractor|contractors|trade|trades|n a|na|none|general contractor|gc|commercial|residential|multifamily|insurance|insurance claims|insurance work|supplier|suppliers)$/;
function readList(list, vocab){
  const L = TC.split(list), items = [], out = { ids: [], open: [], items };
  for (let i = 0; i < L.length; i++) {
    let k = 0; for (let n = Math.min(5, L.length - i); n > 1 && !k; n--) { const w = L.slice(i, i + n).join(' '), p = Object.prototype.hasOwnProperty.call(WORDS, norm(w)) ? phrase(w, vocab) : null; if (p && p.sure) { items.push({ typed: L.slice(i, i + n).join(', '), ids: p.ids, options: [], sure: true, supply: false }); k = n; } }   /* "Doors, Frames and Hardware" is one trade */
    if (k) { i += k - 1; continue; } if (!GENERIC.test(norm(L[i]))) items.push(read(L[i], vocab));
  }
  items.forEach(x => { x.ids.forEach(id => { if (out.ids.indexOf(id) < 0) out.ids.push(id); }); if (!x.sure || x.options.length) out.open.push(x); });
  return out;
}
/* a plain "Roofing" on a job: its own scope says which one */
function narrow(options, text){
  const t = ' ' + norm(text) + ' ', has = r => r.test(t); if (!options.some(o => ROOF.indexOf(o) > -1)) return [];
  const o = []; if (has(/ (tpo|thermoplastic) /)) o.push('tpo'); if (has(/ epdm /)) o.push('epdm'); if (has(/ (standing seam|metal roof|metal roofing|metal roof panels) /)) o.push('metal-roof'); if (has(/ (shingle|shingles) /)) o.push('shingle');
  return o.filter(x => options.indexOf(x) > -1);
}
function jobTrades(job, vocab){
  const j = job || {}, ts = j.tradesSought || j.trades, raw = []; (Array.isArray(ts) ? ts : [ts]).concat(arr(j.tradeScopes)).forEach(x => raw.push(s(x && typeof x === 'object' ? x.trade || x.name : x)));
  const R = readList(raw.filter(Boolean), vocab), by = {}, items = [], unknown = [], text = [j.title, j.scope, j.specs].concat(arr(j.tradeScopes).map(x => x && x.scope)).map(s).join(' ');
  const add = (id, wide, from) => { if (/^sup-/.test(id)) return; if (by[id]) { if (!wide) by[id].wide = false; return; } by[id] = { id, label: label(id, vocab), wide: !!wide, from: s(from).slice(0, 80) }; items.push(by[id]); };
  R.items.forEach(x => { if (x.sure && x.ids.length) return x.ids.forEach(id => add(id, false, x.typed)); const n = narrow(x.options, text); x.ids.forEach(id => add(id, false, x.typed)); if (n.length) return n.forEach(id => add(id, false, x.typed)); if (x.options.length) return x.options.forEach(id => add(id, true, x.typed)); if (!x.ids.length) unknown.push(x.typed); });
  return { items, unknown: uniq(unknown).slice(0, 20) };
}
function label(id, vocab){ return id === 'plumbing' ? 'Plumbing' : TC.label(id, 'en', vocab) || s(id); }
module.exports = { read, readList, jobTrades, label, fam, norm, sellsOf, sellerName, either, saysSupplier: v => SUPPLIER_WORD.test(norm(v)), sellsFor: id => SELLS[id] || '', ROOF, SIDE };
