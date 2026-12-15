/* codeprofiles-core.js — patch ELECCALC: JURISDICTION CODE PROFILES (pure; no page, no network, no timers).
   Owner 12/15: "The rules I set are the county codes around me, for all mechanicals, framing etc." / "All county, city and IBC codes."
   Used by the CRM (eleccalc-ui.js, codeask-ui.js), the plan builder later, and the server (netlify/functions/code-ask.js, code-watch-scheduled.js).

   LAYERS (most specific wins):  model codes (ICC family, NEC / NFPA, ADA, OSHA)  →  state  →  county  →  city
     The job's address picks the CITY first (a city with its own code office overrides its county), else the county, else the state.
     Commercial jobs use IBC, 1–2 family residential jobs use IRC (from the job type).
   SOURCING RULE: a value is "confirmed" only when it carries a SOURCE (a public page someone opened) and a "verified on" date.
     Nothing below is filled from memory: every jurisdiction's adopted editions and amendments start EMPTY ("confirm with <place>").
     Until confirmed, a calculator uses the model-code base value and labels the line "model code — confirm with <place>" (never silently).
     Admins confirm values in the profile editor (saved in gc_kv "gc_code_profiles"); the monthly watch (code-watch-scheduled.js) may
     schedule an edition switch automatically ONLY when an official page states the edition AND an effective date clearly.
   CODE TEXT: ICC / NFPA text is copyrighted — only links to the free read-only official text are kept here, never the text.
   Console: GCCodeProfiles.resolve({ address: '12 Sample St, Bartlett, TN' }).label */
(function(root, factory){
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  if (root) root.GCCodeProfiles = M;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
function day(d){ if (!d) return ''; var t = s(d); if (/^\d{4}-\d\d-\d\d/.test(t)) return t.slice(0, 10); var x = new Date(t); return isNaN(x) ? '' : x.toISOString().slice(0, 10); }

/* when the starting links below were tried (one try each, 2026-12-15) and what came back. "opened" = the page loaded (a home page, not a
   code-adoption page, unless the label says so); nothing on these pages stated an adopted edition, so nothing is confirmed. */
var TRIED = '2026-12-15';
function src(url, label, result){ return { url: url, label: label, tried: TRIED, result: result }; }

/* ── code families (every trade) ── */
var FAMILIES = {
  IRC:  { label: 'International Residential Code (1–2 family)', publisher: 'ICC', trade: 'building', free: 'https://codes.iccsafe.org/' },
  IBC:  { label: 'International Building Code (commercial)', publisher: 'ICC', trade: 'building', free: 'https://codes.iccsafe.org/' },
  NEC:  { label: 'NFPA 70 National Electrical Code', publisher: 'NFPA', trade: 'electrical', free: 'https://www.nfpa.org/' },
  IPC:  { label: 'International Plumbing Code', publisher: 'ICC', trade: 'plumbing', free: 'https://codes.iccsafe.org/' },
  UPC:  { label: 'Uniform Plumbing Code', publisher: 'IAPMO', trade: 'plumbing', free: '' },
  IMC:  { label: 'International Mechanical Code', publisher: 'ICC', trade: 'mechanical', free: 'https://codes.iccsafe.org/' },
  IFGC: { label: 'International Fuel Gas Code', publisher: 'ICC', trade: 'fuelgas', free: 'https://codes.iccsafe.org/' },
  IECC: { label: 'International Energy Conservation Code', publisher: 'ICC', trade: 'energy', free: 'https://codes.iccsafe.org/' },
  IFC:  { label: 'International Fire Code', publisher: 'ICC', trade: 'fire', free: 'https://codes.iccsafe.org/' },
  NFPA101: { label: 'NFPA 101 Life Safety Code', publisher: 'NFPA', trade: 'fire', free: 'https://www.nfpa.org/' },
  NFPA13: { label: 'NFPA 13 Sprinkler systems', publisher: 'NFPA', trade: 'fire', free: 'https://www.nfpa.org/' },
  NFPA72: { label: 'NFPA 72 Fire alarm', publisher: 'NFPA', trade: 'fire', free: 'https://www.nfpa.org/' },
  IEBC: { label: 'International Existing Building Code (remodel / repair)', publisher: 'ICC', trade: 'existing', free: 'https://codes.iccsafe.org/' },
  A117: { label: 'ICC A117.1 Accessible and Usable Buildings', publisher: 'ICC', trade: 'accessibility', free: 'https://codes.iccsafe.org/' },
  ADA:  { label: '2010 ADA Standards for Accessible Design (federal — always applies to commercial / public)', publisher: 'US DOJ', trade: 'accessibility', free: 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/', fixed: '2010' },
  OSHA: { label: 'OSHA 29 CFR 1926 Construction (1910 where relevant)', publisher: 'US DOL', trade: 'osha', free: 'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1926', fixed: 'current CFR' }
};
/* the free official read-only text, as tried */
var FREE_TEXT = [
  src('https://codes.iccsafe.org/', 'ICC Digital Codes (publicACCESS, free read-only I-codes)', 'blocked here (403) — opens in a normal browser'),
  src('https://www.nfpa.org/', 'NFPA free access (NFPA 70 / 101 / 13 / 72, read-only after free sign-in)', 'opened'),
  src('https://www.ada.gov/law-and-regs/design-standards/2010-stds/', '2010 ADA Standards (ADA.gov)', 'opened'),
  src('https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1926', '29 CFR 1926 (eCFR)', 'opened'),
  src('https://www.osha.gov/', 'OSHA', 'blocked here (403)'),
  src('https://www.epa.gov/lead/renovation-repair-and-painting-program', 'EPA RRP lead rule', 'opened')
];
/* paid standards: name + section NAME only, never invented numbers or quotes */
var PAID = { IICRC: { label: 'IICRC S500 water / S520 mold / S700 fire & smoke', home: 'https://www.iicrc.org/', result: 'opened' },
  ACI: { label: 'ACI 318 (structural concrete) / ACI 332 (residential concrete)', home: 'https://www.concrete.org/', result: 'opened' } };

/* ── rules a calculator reads: the model-code BASE value (national text, edition not confirmed for any place) ── */
var RULES = {
  'elec.afciRooms': { trade: 'electrical', ref: 'NEC 210.12', base: ['kitchen', 'family', 'dining', 'living', 'parlor', 'library', 'den', 'bedroom', 'sunroom', 'rec', 'closet', 'hall', 'laundry'], label: 'AFCI-protected rooms (dwelling 120 V 15/20 A outlets)' },
  'elec.gfciRooms': { trade: 'electrical', ref: 'NEC 210.8(A)', base: ['bath', 'garage', 'outdoor', 'crawl', 'basement', 'kitchen', 'laundry', 'boathouse'], label: 'GFCI-protected receptacle locations (dwelling)' },
  'elec.gfciAppliances': { trade: 'electrical', ref: 'NEC 210.8(D)', base: ['dishwasher'], label: 'Appliances needing GFCI protection' },
  'elec.smallApplianceCircuits': { trade: 'electrical', ref: 'NEC 210.11(C)(1)', base: 2, label: 'Kitchen small-appliance 20 A circuits (minimum)' },
  'elec.laundryCircuit': { trade: 'electrical', ref: 'NEC 210.11(C)(2)', base: 1, label: 'Laundry 20 A circuit' },
  'elec.bathCircuit': { trade: 'electrical', ref: 'NEC 210.11(C)(3)', base: 1, label: 'Bathroom receptacle 20 A circuit' },
  'elec.garageCircuit': { trade: 'electrical', ref: 'NEC 210.11(C)(4)', base: 1, label: 'Garage 20 A circuit' },
  'elec.recepSpacingFt': { trade: 'electrical', ref: 'NEC 210.52(A)(1)', base: 12, label: 'Wall receptacle spacing (no point more than 6 ft from a receptacle → one per 12 ft of wall)' },
  'elec.smokeEachBedroom': { trade: 'electrical', ref: 'IRC R314.3', base: true, label: 'Smoke alarm in each sleeping room, outside each sleeping area, each story' },
  'elec.smokeInterconnect': { trade: 'electrical', ref: 'IRC R314.4', base: true, label: 'Smoke alarms interconnected' },
  'elec.coRequired': { trade: 'electrical', ref: 'IRC R315', base: 'fuel-fired appliance or attached garage', label: 'CO alarm outside sleeping areas when there is a fuel-fired appliance or an attached garage' },
  'frame.studSpacingIn': { trade: 'framing', ref: 'IRC R602.3(5)', base: 16, label: 'Stud spacing (in) — check the table for wall height / load' },
  'frame.headers': { trade: 'framing', ref: 'IRC R602.7', base: 'IRC header span tables', label: 'Header sizes' },
  'energy.climateZone': { trade: 'energy', ref: 'IECC R301', base: null, label: 'Climate zone (needed for insulation R-values)' },
  'energy.atticR': { trade: 'energy', ref: 'IECC R402.1', base: null, label: 'Ceiling / attic insulation R-value' },
  'plumb.code': { trade: 'plumbing', ref: 'IPC / UPC', base: null, label: 'Which plumbing code (IPC or UPC) and state plumbing rules' },
  'mech.combustionAir': { trade: 'mechanical', ref: 'IFGC 304 / IRC G2407', base: 'model code', label: 'Combustion air' }
};

/* ── contractor law (per state): EVERYTHING starts unconfirmed; "check" is where to look, not a source of a value ── */
var LAW_TOPICS = [
  ['law.license', 'Contractor licensing — when a license is needed (dollar threshold), classifications'],
  ['law.homeImprovement', 'Home improvement / residential license (which counties, thresholds)'],
  ['law.licenseDisplay', 'License number on contracts, bids and ads'],
  ['law.permits', 'Permits — who pulls them, owner-builder rules'],
  ['law.lien', "Mechanics' lien — notices, deadlines, who can lien"],
  ['law.retainage', 'Retainage limits and escrow'],
  ['law.promptPay', 'Prompt pay act — payment deadlines, interest'],
  ['law.lienWaivers', 'Lien waiver forms'],
  ['law.contractTerms', 'Required contract terms (written contract, disclosures)'],
  ['law.homeSolicitation', 'Door-to-door / home solicitation cancellation rights (federal FTC rule 16 CFR 429 + state law)'],
  ['law.insuranceClaims', 'Insurance-claim contractor rules (no public adjusting, no waiving deductibles)'],
  ['law.workersComp', "Workers' comp and insurance requirements"],
  ['law.salesTax', 'Sales / use tax on construction materials'],
  ['law.osha', 'OSHA (fall protection, silica, trenching)'],
  ['law.rrp', 'EPA RRP lead-safe work (pre-1978 homes)'],
  ['law.w9', 'Subcontractor W-9 / 1099'],
  ['law.prevailingWage', 'Davis-Bacon / prevailing wage on public jobs'],
  ['law.bonding', 'Bid / performance / payment bonds on public jobs']
];
var LEGAL_LINE = 'General information, not legal advice — check with your attorney for your situation.';
var SAFETY_LINE = 'General safety information — follow your written safety program and competent person.';
var HOWTO_LINE = "Follow the manufacturer's instructions and your safety program.";

/* ── the jurisdictions GrayCo works in (built-in skeleton; values come only from the admin profile editor / the watch) ── */
function L(id, kind, name, state, parent, aliases, sources, extra){ return Object.assign({ id: id, kind: kind, name: name, state: state, parent: parent || '', aliases: aliases || [], sources: sources || [], editions: {}, rules: {}, law: {} }, extra || {}); }
var BASE_LAYERS = [
  L('st-tn', 'state', 'Tennessee', 'TN', '', ['tennessee'], [src('https://www.tn.gov/commerce/fire/codes-enforcement.html', 'TN State Fire Marshal — codes enforcement (state-adopted codes, plan review)', 'blocked here (403)'),
    src('https://www.tn.gov/commerce/regboards/contractors.html', 'TN Board for Licensing Contractors', 'opened'), src('https://www.tn.gov/workforce', 'TN Dept. of Labor (TOSHA — Tennessee runs its own OSHA state plan)', 'opened')], { osha: 'TOSHA state plan' }),
  L('st-ms', 'state', 'Mississippi', 'MS', '', ['mississippi'], [src('https://www.mid.ms.gov/', 'MS Insurance Dept. (State Fire Marshal)', 'opened'), src('https://www.msboc.us/', 'MS State Board of Contractors', 'opened')], { osha: 'federal OSHA' }),
  L('st-ar', 'state', 'Arkansas', 'AR', '', ['arkansas'], [src('https://www.arkansas.gov/', 'State of Arkansas (Fire Prevention Code / codes)', 'blocked here (403)'), src('https://aclb.arkansas.gov/', 'AR Contractors Licensing Board', 'blocked here (403)')], { osha: 'federal OSHA' }),
  L('co-shelby', 'county', 'Shelby County', 'TN', 'st-tn', ['shelby'], [src('https://www.shelbycountytn.gov/', 'Shelby County Government', 'blocked here (403)')]),
  L('co-fayette', 'county', 'Fayette County', 'TN', 'st-tn', ['fayette'], [src('https://www.fayettetn.us/', 'Fayette County TN', 'refused here (406)')]),
  L('co-tipton', 'county', 'Tipton County', 'TN', 'st-tn', ['tipton'], [src('https://www.tiptonco.com/', 'Tipton County TN', 'opened (home page)')]),
  L('co-desoto', 'county', 'DeSoto County', 'MS', 'st-ms', ['desoto', 'de soto'], [src('https://www.desotocountyms.gov/', 'DeSoto County MS', 'opened (home page)')]),
  L('co-crittenden', 'county', 'Crittenden County', 'AR', 'st-ar', ['crittenden'], [src('https://www.crittendencountyar.org/', 'Crittenden County AR', 'opened (home page)')]),
  L('ci-memphis', 'city', 'Memphis', 'TN', 'co-shelby', ['memphis'], [src('https://www.shelbycountytn.gov/', 'Memphis / Shelby County code enforcement (confirm which office)', 'blocked here (403)')]),
  L('ci-bartlett', 'city', 'Bartlett', 'TN', 'co-shelby', ['bartlett'], [src('https://www.bartlett-tn.gov/', 'City of Bartlett', 'not reachable here')]),
  L('ci-germantown', 'city', 'Germantown', 'TN', 'co-shelby', ['germantown'], [src('https://www.germantown-tn.gov/', 'City of Germantown', 'blocked here (403)')]),
  L('ci-collierville', 'city', 'Collierville', 'TN', 'co-shelby', ['collierville'], [src('https://www.collierville.com/', 'Town of Collierville', 'not reachable here')]),
  L('ci-arlington', 'city', 'Arlington', 'TN', 'co-shelby', ['arlington'], [src('https://www.townofarlington.org/', 'Town of Arlington', 'opened (home page)')]),
  L('ci-lakeland', 'city', 'Lakeland', 'TN', 'co-shelby', ['lakeland'], [src('https://www.lakelandtn.gov/', 'City of Lakeland', 'opened (home page)')]),
  L('ci-millington', 'city', 'Millington', 'TN', 'co-shelby', ['millington'], [src('https://www.cityofmillington.org/', 'City of Millington', 'not reachable here')]),
  L('ci-southaven', 'city', 'Southaven', 'MS', 'co-desoto', ['southaven'], [src('https://www.southaven.org/', 'City of Southaven', 'opened (home page)')]),
  L('ci-olivebranch', 'city', 'Olive Branch', 'MS', 'co-desoto', ['olive branch'], [src('https://www.olivebranchms.gov/', 'City of Olive Branch', 'not reachable here')]),
  L('ci-hornlake', 'city', 'Horn Lake', 'MS', 'co-desoto', ['horn lake'], [src('https://www.cityofhornlake.org/', 'City of Horn Lake', 'not reachable here')]),
  L('ci-westmemphis', 'city', 'West Memphis', 'AR', 'co-crittenden', ['west memphis'], [src('https://www.westmemphisar.gov/', 'City of West Memphis', 'opened (home page)')]),
  L('fallback', 'state', 'Unlisted place', '', '', [], [])
];
var HOME_LAYER = 'co-shelby';   /* GrayCo's home county (Bartlett office) — the default pick when no job is open */

/* the saved profile store (gc_kv "gc_code_profiles"): { layers: { id: { editions, rules, law, sources, cities } }, published, log, hashes } */
function emptyStore(){ return { v: 1, layers: {}, published: {}, log: [], hashes: {} }; }
function layers(store){
  var st = obj(store), L2 = obj(st.layers);
  return BASE_LAYERS.map(function(b){
    var o = obj(L2[b.id]), m = clone(b);
    ['editions', 'rules', 'law'].forEach(function(k){ m[k] = Object.assign({}, m[k], clone(obj(o[k]))); });
    if (arr(o.sources).length) m.sources = m.sources.concat(clone(o.sources));
    if (arr(o.aliases).length) m.aliases = m.aliases.concat(o.aliases.map(low));
    return m;
  }).concat(Object.keys(L2).filter(function(id){ return !BASE_LAYERS.some(function(b){ return b.id === id; }) && obj(L2[id]).name; }).map(function(id){
    var o = clone(L2[id]); return Object.assign({ id: id, kind: 'city', aliases: [], sources: [], editions: {}, rules: {}, law: {} }, o, { aliases: arr(o.aliases).map(low).concat([low(o.name)]) });
  }));
}
function byId(store, id){ return layers(store).filter(function(l){ return l.id === id; })[0] || null; }

/* ── job → jurisdiction ── */
function isCommercial(job){ var t = low([job && job.type, job && job.jobType, job && job.buildingType, job && job.occupancy].join(' ')); return /commercial|tenant improvement|\bti\b|retail|restaurant|warehouse|church|school|multi-?family|apartment/.test(t); }
function stateOf(text){ var m = /,\s*(TN|MS|AR|Tennessee|Mississippi|Arkansas)\b/i.exec(text) || /\b(TN|MS|AR)\s+\d{5}\b/.exec(text); if (!m) return ''; var t = m[1].toUpperCase(); return t.length === 2 ? t : { TENNESSEE: 'TN', MISSISSIPPI: 'MS', ARKANSAS: 'AR' }[t] || ''; }
function resolve(job, store, opts){
  job = job || {}; opts = opts || {};
  var LS = layers(store);
  var addr = low([job.address, job.addr, job.city, job.jobAddress].filter(Boolean).join(', '));
  var city = low(job.city), county = low(job.county).replace(/\s+county$/, ''), st = s(job.state).toUpperCase() || stateOf([job.address, job.addr].join(' '));
  var pick = null;
  if (opts.layerId) pick = LS.filter(function(l){ return l.id === opts.layerId; })[0] || null;
  /* a city first (its aliases in the city field or the address; "west memphis" before "memphis") */
  if (!pick) {
    var cities = LS.filter(function(l){ return l.kind === 'city' && (!st || l.state === st); }).sort(function(a, b){ return Math.max.apply(null, b.aliases.map(function(x){ return x.length; })) - Math.max.apply(null, a.aliases.map(function(x){ return x.length; })); });
    for (var i = 0; i < cities.length && !pick; i++) {
      var c = cities[i];
      if (c.aliases.some(function(a){ return city ? city === a : new RegExp('(^|[,\\s])' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*,').test(addr + ','); })) pick = c;
    }
  }
  if (!pick && county) pick = LS.filter(function(l){ return l.kind === 'county' && l.aliases.indexOf(county) >= 0 && (!st || l.state === st); })[0] || null;
  if (!pick && st) pick = LS.filter(function(l){ return l.kind === 'state' && l.state === st; })[0] || null;
  if (!pick) pick = LS.filter(function(l){ return l.id === 'fallback'; })[0];
  var chain = [], cur = pick, guard = 0;
  while (cur && guard++ < 6) { chain.push(cur); cur = cur.parent ? LS.filter(function(l){ return l.id === cur.parent; })[0] : null; }
  var com = opts.commercial != null ? !!opts.commercial : isCommercial(job);
  return { pick: pick, chain: chain, place: pick.name + (pick.state ? ', ' + pick.state : ''), confirmWith: pick.id === 'fallback' ? 'the local building department' : pick.name,
    commercial: com, buildingCode: com ? 'IBC' : 'IRC', permitDate: day(job.permitDate || job.permit_date || job.permitIssued), label: pick.name + (pick.state ? ', ' + pick.state : '') + ' · ' + (com ? 'commercial (IBC)' : 'residential (IRC)') };
}

/* ── a value through the layers: the most specific CONFIRMED value in effect on the date wins; else the model base, labeled ── */
function confirmed(v){ return !!(v && v.source && v.verifiedOn); }
function inEffect(v, onDay){ return !v.effective || !onDay || day(v.effective) <= onDay; }
function refDay(prof, opts){ opts = opts || {}; return day(opts.date) || (prof && prof.permitDate) || day(new Date()); }
function rule(prof, key, opts){
  var R = RULES[key] || { ref: key, base: null, label: key }, d = refDay(prof, opts);
  var chain = (prof && prof.chain) || [];
  for (var i = 0; i < chain.length; i++) {
    var hist = arr(chain[i].rules[key] && chain[i].rules[key].history ? chain[i].rules[key].history : null);
    var cand = [chain[i].rules[key]].concat(hist).filter(function(v){ return v && confirmed(v) && inEffect(v, d); }).sort(function(a, b){ return day(b.effective) < day(a.effective) ? -1 : 1; })[0];
    if (cand) return { key: key, value: cand.value, ref: R.ref, layer: chain[i].name, layerKind: chain[i].kind, confirmed: true, source: cand.source, verifiedOn: cand.verifiedOn,
      label: R.ref + ' — ' + chain[i].name + ' (' + chain[i].kind + ') amendment, source ' + cand.source + ', verified ' + cand.verifiedOn };
  }
  var place = (prof && prof.confirmWith) || 'the local building department';
  return { key: key, value: clone(R.base), ref: R.ref, layer: 'model code', layerKind: 'model', confirmed: false, source: '', verifiedOn: '', label: R.ref + ' — model code — confirm with ' + place };
}
/* adopted edition of a family in effect on the job's permit date (else today) */
function edition(prof, fam, opts){
  var d = refDay(prof, opts), chain = (prof && prof.chain) || [];
  if (FAMILIES[fam] && FAMILIES[fam].fixed) return { family: fam, edition: FAMILIES[fam].fixed, layer: 'federal', confirmed: true, label: FAMILIES[fam].label };
  for (var i = 0; i < chain.length; i++) {
    var list = arr(chain[i].editions[fam]).filter(function(e){ return confirmed(e) && inEffect(e, d); }).sort(function(a, b){ return day(b.effective) < day(a.effective) ? -1 : day(b.effective) > day(a.effective) ? 1 : (+b.edition || 0) - (+a.edition || 0); });
    if (list.length) return { family: fam, edition: s(list[0].edition), effective: day(list[0].effective), layer: chain[i].name, layerKind: chain[i].kind, confirmed: true, source: list[0].source, verifiedOn: list[0].verifiedOn, auto: !!list[0].auto,
      label: list[0].edition + ' ' + fam + ' (' + chain[i].name + (list[0].effective ? ', effective ' + day(list[0].effective) : '') + ')' };
  }
  return { family: fam, edition: '', layer: '', confirmed: false, label: fam + ' — edition not confirmed — confirm with ' + ((prof && prof.confirmWith) || 'the local building department') };
}
function editionsFor(prof, opts){
  var fams = [prof && prof.commercial ? 'IBC' : 'IRC', 'NEC', 'IPC', 'UPC', 'IMC', 'IFGC', 'IECC', 'IFC', 'IEBC', 'A117', 'ADA', 'OSHA'];
  if (prof && prof.commercial) fams.push('NFPA101', 'NFPA13', 'NFPA72');
  return fams.map(function(f){ return edition(prof, f, opts); });
}
/* contractor-law item for the job's state (local layers first) */
function law(prof, key){
  var chain = (prof && prof.chain) || [];
  for (var i = 0; i < chain.length; i++) { var v = chain[i].law[key]; if (confirmed(v)) return Object.assign({ key: key, confirmed: true, layer: chain[i].name }, clone(v)); }
  var st = chain.filter(function(l){ return l.kind === 'state'; })[0];
  return { key: key, confirmed: false, layer: '', value: null, label: 'confirm with ' + (st ? st.name + ' (state board / statute)' : 'the state'), check: st ? st.sources.map(function(x){ return x.url; }) : [] };
}

/* ── owner setup: ONE question per jurisdiction with unconfirmed editions ── */
function ownerQuestions(store){
  return layers(store).filter(function(l){ return l.id !== 'fallback'; }).filter(function(l){
    return !['IRC', 'IBC', 'NEC'].every(function(f){ return arr(l.editions[f]).some(confirmed); });
  }).map(function(l){
    var link = (l.sources[0] || {}).url || '';
    return { layerId: l.id, place: l.name + ', ' + l.state, q: 'Which code editions does ' + l.name + (l.kind === 'city' ? ' (city)' : l.kind === 'county' ? '' : ' (state)') + ' enforce (IRC, IBC, NEC, IPC/UPC, IMC, IFGC, IECC, IFC, IEBC, A117.1) and any local amendments?', link: link,
      check: l.sources.map(function(x){ return x.label + ' — ' + x.url + ' (tried ' + x.tried + ': ' + x.result + ')'; }) };
  });
}
/* ── edition watch: the publisher has a newer edition than the place adopted (informational) ── */
function editionWatch(store){
  var pub = obj(obj(store).published), out = [];
  layers(store).forEach(function(l){
    Object.keys(pub).forEach(function(f){
      var adopted = arr(l.editions[f]).filter(confirmed).map(function(e){ return +e.edition || 0; }).sort(function(a, b){ return b - a; })[0];
      var np = +obj(pub[f]).edition || 0;
      if (adopted && np > adopted) out.push({ layerId: l.id, place: l.name, family: f, adopted: adopted, published: np, label: 'newer edition published (' + np + ' ' + f + ') — ' + l.name + ' has not adopted it yet (on ' + adopted + ')' });
    });
  });
  return out;
}

/* ── ADA & fire checklist for commercial jobs: reminders with references, never quantities ── */
var CHECKLIST = [
  ['Accessibility', 'Accessible route from parking / entrance to the space', '2010 ADA Standards 402 (accessible routes); IBC Chapter 11'],
  ['Accessibility', 'Accessible parking spaces and access aisles', '2010 ADA Standards 208 / 502'],
  ['Accessibility', 'Door clear width, maneuvering clearance, hardware', '2010 ADA Standards 404'],
  ['Accessibility', 'Restroom: water closet, lavatory, clear floor space', '2010 ADA Standards 604 / 606 / 305'],
  ['Accessibility', 'Grab bars', '2010 ADA Standards 609'],
  ['Accessibility', 'Signage (room IDs, restrooms)', '2010 ADA Standards 216 / 703'],
  ['Accessibility', 'Ramps / changes in level', '2010 ADA Standards 303 / 405'],
  ['Fire / life safety', 'Exits, exit access, door swing and hardware', 'IBC Chapter 10 (means of egress); NFPA 101 where adopted'],
  ['Fire / life safety', 'Exit signs and emergency lighting', 'IBC Chapter 10 (exit signs, means of egress illumination) — section numbers vary by edition'],
  ['Fire / life safety', 'Fire-rated walls / ceilings / doors and penetrations', 'IBC Chapter 7 (fire-resistance-rated construction)'],
  ['Fire / life safety', 'Portable fire extinguishers', 'IFC Section 906'],
  ['Fire / life safety', 'Sprinkler / fire alarm changes (by a licensed fire contractor)', 'NFPA 13 / NFPA 72 where adopted; IFC Chapter 9'],
  ['Fire / life safety', 'State fire marshal plan review (thresholds by state)', 'confirm with the state fire marshal']
];
function checklist(prof){
  if (!prof || !prof.commercial) return [];
  return CHECKLIST.map(function(c){ return { area: c[0], item: c[1], ref: c[2], label: c[2] + (/confirm/.test(c[2]) ? '' : ' — confirm the adopted edition with ' + prof.confirmWith) }; });
}

/* ── job reminders: ONLY confirmed (sourced) contractor-law rules ── */
function addDays(d, n){ var x = new Date(day(d) + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function jobReminders(job, prof, company){
  job = job || {}; company = company || {}; var out = [];
  var lic = law(prof, 'law.license');
  var amt = +(job.contract || job.contractAmount || job.value || 0) || 0;
  if (lic.confirmed && lic.value && +lic.value.threshold > 0 && amt >= +lic.value.threshold) {
    var limit = +company.licenseLimit || 0;
    if (!company.licenseNo) out.push({ kind: 'license', text: 'This contract ($' + amt.toLocaleString('en-US') + ') is at or above the ' + lic.layer + ' license threshold ($' + (+lic.value.threshold).toLocaleString('en-US') + ') — no license number is on file.', source: lic.source, verifiedOn: lic.verifiedOn });
    else if (limit && amt > limit) out.push({ kind: 'license', text: 'This contract ($' + amt.toLocaleString('en-US') + ') is above the monetary limit on the license on file ($' + limit.toLocaleString('en-US') + ').', source: lic.source, verifiedOn: lic.verifiedOn });
  }
  var lien = law(prof, 'law.lien');
  if (lien.confirmed && lien.value && +lien.value.noticeDays > 0 && day(job.startDate || job.start)) {
    out.push({ kind: 'lien', text: (lien.value.what || 'Lien notice') + ' due by ' + addDays(job.startDate || job.start, +lien.value.noticeDays) + ' (' + lien.value.noticeDays + ' days from job start, ' + lien.layer + ').', source: lien.source, verifiedOn: lien.verifiedOn });
  }
  return out.map(function(r){ r.line = LEGAL_LINE; return r; });
}

/* ── the Ask box: trades / topics, guessing, the prompt, the fixed lines ── */
var TRADES = [
  ['electrical', 'Electrical', ['NEC'], /\b(nec|electric|electrical|wire|wiring|breaker|afci|gfci|circuit|receptacle|outlet|panel|amp|romex|nm-?b|conduit|grounding|bonding|service)\b/i],
  ['framing', 'Framing & carpentry', ['IRC', 'IBC'], /\b(fram|stud|header|joist|rafter|truss|beam|span|sheathing|shear wall|top plate|lvl|girder|deck)\w*/i],
  ['plumbing', 'Plumbing', ['IPC', 'UPC'], /\b(plumb|drain|vent|trap|water heater|fixture|dwv|pex|cpvc|sewer|cleanout|backflow|shower pan|toilet|lavatory)\w*/i],
  ['mechanical', 'HVAC / mechanical', ['IMC'], /\b(hvac|duct|furnace|air handler|condenser|heat pump|mechanical|exhaust|range hood|return air|refrigerant|mini.?split|ventilation|imc)\b/i],
  ['fuelgas', 'Fuel gas', ['IFGC'], /\b(gas line|fuel gas|ifgc|csst|gas pipe|propane|natural gas|combustion air|flue)\b/i],
  ['energy', 'Insulation / energy', ['IECC'], /\b(insulat|r-?value|iecc|energy code|air seal|blower door|climate zone|vapor retarder)\w*/i],
  ['fire', 'Fire / life safety', ['IFC', 'NFPA101', 'NFPA13', 'NFPA72'], /\b(fire|sprinkler|egress|exit sign|emergency light|extinguisher|fire alarm|life safety|nfpa 101|rated (wall|assembly|door)|fire marshal)\b/i],
  ['accessibility', 'Accessibility (ADA)', ['ADA', 'A117'], /\b(ada|accessib|a117|grab bar|wheelchair|ramp|handicap|clear floor)\w*/i],
  ['existing', 'Existing building / remodel', ['IEBC'], /\b(iebc|existing building|remodel|alteration|change of occupancy|repair)\b/i],
  ['law', 'Contractor law / licensing / liens', [], /\b(lien|license|licens|retainage|prompt pay|contract law|waiver|bond|bonding|davis.?bacon|prevailing wage|workers'? comp|sales tax|1099|w-?9|home solicitation|cancel|public adjust|deductible|statute|attorney)\w*/i],
  ['osha', 'Safety (OSHA)', ['OSHA'], /\b(osha|tosha|fall protection|harness|scaffold|ladder|trench|excavation safety|silica|ppe|respirator|lockout|tagout|guardrail|competent person|1926)\b/i],
  ['mitigation', 'Mitigation & restoration', [], /\b(mitigat|water damage|dry(ing)?|dehu|air mover|mold|mould|psychrometric|gpp|iicrc|s500|s520|s700|smoke damage|soot|category 3|cat 3|xactimate|moisture)\w*/i],
  ['concrete', 'Concrete & masonry', [], /\b(concrete|slab|footing|rebar|psi|slump|cure|curing|mix|aci|masonry|cmu|block|mortar|grout|brick|cold weather)\b/i],
  ['roofing', 'Roofing', ['IRC', 'IBC'], /\b(roof|shingle|underlayment|flashing|drip edge|ice (and|&) water|tpo|epdm|valley|ridge vent)\w*/i],
  ['siding', 'Siding', ['IRC'], /\b(siding|house ?wrap|wrb|soffit|fascia|lap siding|hardie|vinyl siding)\b/i],
  ['drywall', 'Drywall / finishes', ['IRC', 'IBC'], /\b(drywall|sheetrock|gypsum|tape|mud|joint compound|paint|tile|flooring|finish)\b/i],
  ['sitework', 'Site work / excavation', [], /\b(site work|grading|excavat|backfill|compaction|erosion|silt fence|stormwater|utility locate|811)\w*/i],
  ['commercial', 'Commercial (IBC basics, submittals, specs)', ['IBC'], /\b(occupancy|construction type|type v|type ii|submittal|spec(ification)?s?|rfi|ibc|tenant improvement|\bti\b|commercial)\b/i],
  ['estimating', 'Estimating / how-to', [], /\b(estimate|estimating|how (do|to)|how much|takeoff|quantity|waste factor|labor hours)\b/i],
  ['general', 'General construction', [], null]
];
var CODE_TRADES = { electrical: 1, framing: 1, plumbing: 1, mechanical: 1, fuelgas: 1, energy: 1, fire: 1, accessibility: 1, existing: 1, roofing: 1, siding: 1, drywall: 1, commercial: 1 };
var HOWTO_TRADES = { mitigation: 1, concrete: 1, roofing: 1, siding: 1, drywall: 1, sitework: 1, estimating: 1, framing: 1, energy: 1, general: 1 };
function tradeList(){ return TRADES.map(function(t){ return { key: t[0], label: t[1], families: t[2].slice() }; }); }
function guessTrade(q){
  var t = s(q), best = 'general', bestN = 0;
  TRADES.forEach(function(tr){ if (!tr[3]) return; var g = new RegExp(tr[3].source, 'gi'), m = t.match(g); var n = m ? m.length : 0; if (n > bestN) { best = tr[0]; bestN = n; } });
  return best;
}
/* search-bar test: question-shaped or code / law / safety words (plain names like "Smith" are not) */
function isQuestion(text){
  var t = s(text); if (t.length < 4) return false;
  if (/\?\s*$/.test(t)) return true;
  if (/^(how|what|whats|what's|do|does|did|can|could|should|is|are|when|where|which|why|who|will|would|must|need|explain)\b/i.test(t)) return true;
  return /\b(code|nec|irc|ibc|ipc|upc|imc|ifgc|iecc|ifc|iebc|ada|a117|nfpa|lien|licen[cs]e|permit|osha|tosha|fall protection|harness|scaffold|ladder|trench|silica|ppe|respirator|lockout|iicrc|aci)\b/i.test(t);
}
function linesFor(trade, prof){
  var out = [];
  if (CODE_TRADES[trade]) out.push('model code — confirm with ' + ((prof && prof.confirmWith) || 'the local') + ' inspector where a value is not confirmed for this place');
  if (trade === 'law') out.push(LEGAL_LINE);
  if (trade === 'osha') out.push(SAFETY_LINE);
  if (HOWTO_TRADES[trade]) out.push(HOWTO_LINE);
  return out;
}
/* what the server sends the AI: the job's profile layers, editions, confirmed amendments + sources, and the rules */
function promptFor(o){
  o = o || {}; var prof = o.profile, trade = o.trade || guessTrade(o.question), tr = TRADES.filter(function(t){ return t[0] === trade; })[0] || TRADES[TRADES.length - 1];
  var eds = prof ? editionsFor(prof, { date: o.date }) : [];
  var fams = tr[2].length ? tr[2] : [];
  var amend = [];
  (prof ? prof.chain : []).forEach(function(l){ Object.keys(l.rules).forEach(function(k){ var v = l.rules[k]; if (confirmed(v) && (!fams.length || !RULES[k] || RULES[k].trade === trade || trade === 'general')) amend.push(l.name + ' (' + l.kind + '): ' + ((RULES[k] || {}).ref || k) + ' = ' + JSON.stringify(v.value) + ' — source ' + v.source + ', verified ' + v.verifiedOn + (v.effective ? ', effective ' + v.effective : '')); }); });
  var lawItems = trade === 'law' ? LAW_TOPICS.map(function(t){ var v = law(prof, t[0]); return t[1] + ': ' + (v.confirmed ? JSON.stringify(v.value) + ' — source ' + v.source + ', verified ' + v.verifiedOn : v.label + (v.check && v.check.length ? ' (check: ' + v.check.join(', ') + ')' : '')); }) : [];
  var place = prof ? prof.place : 'unknown place', confirmWith = prof ? prof.confirmWith : 'the local building department';
  var stOsha = prof ? (prof.chain.filter(function(l){ return l.kind === 'state'; })[0] || {}).osha : '';
  var system = [
    'You answer construction questions for GrayCo Construction Services staff (a general contractor). Answer plainly for a contractor.',
    'Name the code / standard and section when you are sure (e.g. "IRC R602.7 headers", "NEC 210.12 AFCI", "29 CFR 1926.501"). NEVER invent a section number or a quote; if unsure, say so and say who to call (the ' + confirmWith + ' inspector, the state board, an attorney, the manufacturer).',
    'Say which edition applies in this place and which LAYER the rule comes from (model code, state, county, city). Only the editions / amendments listed below as confirmed are confirmed; anything else must be marked "model code — confirm with ' + confirmWith + ' inspector".',
    'Quote only a short relevant excerpt, always with the section number and the free official link. ICC / NFPA text is copyrighted. Paid standards (IICRC, ACI): name the standard and section NAME only.',
    prof && prof.commercial ? 'This is a COMMERCIAL job: use IBC (not IRC), plus fire (IFC / NFPA) and accessibility (2010 ADA Standards + ICC A117.1 via IBC Ch. 11).' : 'This is a 1–2 family RESIDENTIAL job: use IRC (not IBC).',
    'Never give prices.',
    'Use the answer tool: answer, citations [{code, section, layer, link, confirmed}], confirmLocal (what must be confirmed locally), whoToCall.'
  ].join('\n');
  var ctx = [
    'Place: ' + place + (prof ? ' (layers: ' + prof.chain.map(function(l){ return l.name + ' ' + l.kind; }).join(' → ') + ' → model codes)' : ''),
    'Topic: ' + tr[1] + (fams.length ? ' — code families ' + fams.join(', ') : ''),
    'Adopted editions (as of ' + (o.date || (prof && prof.permitDate) || 'today') + '): ' + (eds.length ? eds.map(function(e){ return e.label + (e.confirmed && e.source ? ' [source ' + e.source + ']' : ''); }).join('; ') : 'none confirmed'),
    'Confirmed local amendments: ' + (amend.length ? amend.join(' | ') : 'none confirmed for this place'),
    lawItems.length ? 'Contractor-law items for this state: ' + lawItems.join(' | ') : '',
    trade === 'osha' ? 'OSHA: federal 29 CFR 1926 (free text ' + FAMILIES.OSHA.free + ')' + (stOsha ? '; this state: ' + stOsha + ' (note where it differs)' : '') + '. EPA RRP lead: ' + FREE_TEXT[5].url + '.' : '',
    trade === 'mitigation' ? 'Standards: ' + PAID.IICRC.label + ' (paid; ' + PAID.IICRC.home + ').' : '', trade === 'concrete' ? 'Standards: ' + PAID.ACI.label + ' (paid; ' + PAID.ACI.home + ').' : '',
    'Free official code text: ' + FREE_TEXT.map(function(x){ return x.label + ' ' + x.url; }).join('; '),
    o.jobName ? 'Job: ' + o.jobName : '',
    '', 'QUESTION: ' + s(o.question).slice(0, 2000)
  ].filter(function(x){ return x !== ''; }).join('\n');
  return { trade: trade, tradeLabel: tr[1], system: system, text: ctx, lines: linesFor(trade, prof), families: fams };
}

/* ── the monthly watch (pure parts; code-watch-scheduled.js does the fetching) ── */
function textOf(html){ return s(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ')); }
function hash(t){ var h1 = 0x811c9dc5, h2 = 0x01000193; t = s(t); for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 + c, 2246822519) >>> 0; } return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8); }
var PUBLISHERS = [
  { id: 'pub-icc', url: 'https://www.iccsafe.org/products-and-services/i-codes/', label: 'ICC — I-Codes (new editions)', publisher: 'ICC' },
  { id: 'pub-nfpa', url: 'https://www.nfpa.org/', label: 'NFPA — codes and standards (new editions)', publisher: 'NFPA' },
  { id: 'pub-osha', url: 'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1926', label: 'eCFR 29 CFR 1926', publisher: 'OSHA' },
  { id: 'pub-osha2', url: 'https://www.osha.gov/', label: 'OSHA', publisher: 'OSHA' },
  { id: 'pub-ada', url: 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/', label: '2010 ADA Standards', publisher: 'DOJ' },
  { id: 'pub-rrp', url: 'https://www.epa.gov/lead/renovation-repair-and-painting-program', label: 'EPA RRP', publisher: 'EPA' }
];
function watchTargets(store){
  var out = [], seen = {};
  layers(store).forEach(function(l){ l.sources.forEach(function(x, i){ if (!x.url || seen[x.url]) return; seen[x.url] = 1; out.push({ id: l.id + '#' + i, layerId: l.id, place: l.name, url: x.url, label: x.label }); }); });
  PUBLISHERS.forEach(function(p){ if (seen[p.url]) return; seen[p.url] = 1; out.push({ id: p.id, layerId: '', publisher: p.publisher, place: p.label, url: p.url, label: p.label }); });
  return out;
}
var CODE_NAMES = [['IRC', /international residential code|\birc\b/i], ['IBC', /international building code|\bibc\b/i], ['NEC', /national electrical code|\bnec\b|nfpa 70\b/i], ['IPC', /international plumbing code|\bipc\b/i], ['UPC', /uniform plumbing code|\bupc\b/i],
  ['IMC', /international mechanical code|\bimc\b/i], ['IFGC', /international fuel gas code|\bifgc\b/i], ['IECC', /international energy conservation code|\biecc\b/i], ['IFC', /international fire code|\bifc\b/i], ['IEBC', /international existing building code|\biebc\b/i]];
var MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
function parseDate(t){
  var m = new RegExp('\\b(' + MONTHS + ')\\s+(\\d{1,2}),?\\s+(20\\d\\d)\\b', 'i').exec(t);
  if (m) { var mo = MONTHS.split('|').indexOf(m[1].toLowerCase()) + 1; return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  m = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/.exec(t); if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(t); return m ? m[0] : '';
}
/* a page clearly states "adopt(s/ed) the <year> <code> … effective <date>" → [{family, edition, effective}] (high confidence only) */
function parseAdoption(text){
  var t = s(text), out = [], sentences = t.split(/[.;]\s+/);
  sentences.forEach(function(sn){
    if (!/\badopt/i.test(sn) || !/\beffective\b/i.test(sn)) return;
    var eff = parseDate(sn.slice(sn.search(/\beffective\b/i))); if (!eff) return;
    CODE_NAMES.forEach(function(c){
      var rx = new RegExp('\\b(20\\d\\d)\\s+(?:edition of the\\s+)?(?:' + c[1].source + ')', 'gi'), m, yrs = {};
      while ((m = rx.exec(sn))) yrs[m[1]] = 1;
      var ys = Object.keys(yrs); if (ys.length === 1) out.push({ family: c[0], edition: ys[0], effective: eff });
    });
  });
  var fams = {}; out.forEach(function(x){ fams[x.family] = (fams[x.family] || 0) + 1; });
  return out.filter(function(x){ return fams[x.family] === 1; });   /* two different statements for one code → not clear */
}
/* the newest edition years a publisher page names → { IRC: 2027, … } */
function parsePublished(text){
  var t = s(text), out = {};
  CODE_NAMES.forEach(function(c){ var rx = new RegExp('\\b(20\\d\\d)\\s+(?:' + c[1].source + ')', 'gi'), m; while ((m = rx.exec(t))) { var y = +m[1]; if (!out[c[0]] || y > out[c[0]]) out[c[0]] = y; } });
  return out;
}
/* a clear contractor-law value change: "<threshold|limit> … $N … effective <date>" (only the license threshold is parsed) */
function parseLaw(text){
  var t = s(text), out = [];
  t.split(/[.;]\s+/).forEach(function(sn){
    if (!/\beffective\b/i.test(sn) || !/\blicen[sc]e\b/i.test(sn) || !/\b(threshold|or more|exceed|greater than)\b/i.test(sn)) return;
    var am = sn.match(/\$\s?([0-9][0-9,]{2,})/g); var eff = parseDate(sn.slice(sn.search(/\beffective\b/i)));
    if (am && am.length === 1 && eff) out.push({ key: 'law.license', value: { threshold: +am[0].replace(/[^0-9]/g, '') }, effective: eff });
  });
  return out.length === 1 ? out : [];
}
function snippet(oldT, newT){
  var a = s(oldT), b = s(newT); if (!a || !b) return '';
  var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  var j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  var o = a.slice(Math.max(0, i - 40), a.length - j + 40).slice(0, 220), n = b.slice(Math.max(0, i - 40), b.length - j + 40).slice(0, 220);
  return o === n ? '' : '"' + o + '" → "' + n + '"';
}
/* results: [{ id, url, ok, text, status }] for watchTargets(store) → what changed, what to auto-schedule, the cards (at most one of each per month) */
function planWatch(store, results, nowIso){
  var st = obj(store), prev = obj(st.hashes), month = s(nowIso || new Date().toISOString()).slice(0, 7), today = s(nowIso || new Date().toISOString()).slice(0, 10);
  var T = {}; watchTargets(store).forEach(function(t){ T[t.id] = t; });
  var out = { month: month, changed: [], unchanged: [], blocked: [], auto: [], autoLaw: [], published: [], ambiguous: [], hashes: {}, infoCard: null, approvalCard: null };
  arr(results).forEach(function(r){
    var t = T[r.id] || { id: r.id, url: r.url, label: r.url, place: r.url };
    if (!r.ok) { out.blocked.push({ id: t.id, label: t.label, url: t.url, why: s(r.status) || 'not reachable' }); if (prev[t.id]) out.hashes[t.id] = prev[t.id]; return; }
    var text = textOf(r.text), h = hash(text), p = obj(prev[t.id]);
    out.hashes[t.id] = { h: h, at: today, text: text.slice(0, 4000) };
    if (!p.h) { out.unchanged.push({ id: t.id, label: t.label, first: true }); return; }   /* first look: the baseline */
    if (p.h === h) { out.unchanged.push({ id: t.id, label: t.label }); return; }
    var ch = { id: t.id, label: t.label, place: t.place, url: t.url, layerId: t.layerId || '', snippet: snippet(p.text, text) };
    out.changed.push(ch);
    if (t.publisher) {   /* (a) a new edition published: recorded, no action */
      var pubs = parsePublished(text), cur = obj(st.published);
      Object.keys(pubs).forEach(function(f){ if (!cur[f] || pubs[f] > +cur[f].edition) out.published.push({ family: f, edition: pubs[f], source: t.url, seenOn: today }); });
      return;
    }
    var ad = parseAdoption(text), lw = parseLaw(text);
    if (ad.length && t.layerId) ad.forEach(function(a){ out.auto.push(Object.assign({ layerId: t.layerId, place: t.place, source: t.url }, a)); });
    else if (lw.length && t.layerId) lw.forEach(function(a){ out.autoLaw.push(Object.assign({ layerId: t.layerId, place: t.place, source: t.url }, a)); });
    else out.ambiguous.push(ch);
  });
  if (out.auto.length || out.autoLaw.length) out.infoCard = { id: 'appr_codewatch_info_' + month, kind: 'code_watch_info', title: '📘 Code updates scheduled — ' + out.auto.map(function(a){ return a.place + ' adopts ' + a.edition + ' ' + a.family + ' effective ' + a.effective; }).concat(out.autoLaw.map(function(a){ return a.place + ' license threshold $' + a.value.threshold.toLocaleString('en-US') + ' effective ' + a.effective; })).join('; ') + ' — updated',
    lines: out.auto.map(function(a){ return a.place + ': ' + a.edition + ' ' + a.family + ' effective ' + a.effective + ' — ' + a.source; }).concat(out.autoLaw.map(function(a){ return a.place + ': license threshold effective ' + a.effective + ' — ' + a.source; })), info: true };
  if (out.ambiguous.length || (out.blocked.length && out.changed.length)) out.approvalCard = { id: 'appr_codewatch_' + month, kind: 'code_watch', title: '📘 Code pages changed: ' + out.ambiguous.map(function(c){ return c.label; }).join(', ') + ' — review',
    lines: out.ambiguous.map(function(c){ return c.label + ' — ' + c.url + (c.snippet ? '\n   ' + c.snippet : ''); }), couldntCheck: out.blocked.map(function(b){ return b.label + ' — ' + b.url + ' (' + b.why + ')'; }) };
  return out;
}
/* apply a run: hashes, published editions, scheduled switches (take effect on their effective date), a log line each */
function applyWatch(store, plan, nowIso){
  var st = clone(obj(store)); st.layers = obj(st.layers); st.published = obj(st.published); st.log = arr(st.log); st.hashes = Object.assign({}, obj(st.hashes), plan.hashes);
  var today = s(nowIso || new Date().toISOString()).slice(0, 10);
  plan.published.forEach(function(p){ st.published[p.family] = { edition: p.edition, source: p.source, seenOn: p.seenOn }; st.log.push({ at: today, what: 'published', family: p.family, edition: p.edition, source: p.source }); });
  plan.auto.forEach(function(a){ var l = st.layers[a.layerId] = obj(st.layers[a.layerId]); l.editions = obj(l.editions); var list = arr(l.editions[a.family]);
    if (!list.some(function(e){ return s(e.edition) === s(a.edition) && day(e.effective) === a.effective; })) list.push({ edition: a.edition, effective: a.effective, source: a.source, verifiedOn: today, auto: true });
    l.editions[a.family] = list; st.log.push({ at: today, what: 'adopted (auto)', layerId: a.layerId, family: a.family, edition: a.edition, effective: a.effective, source: a.source }); });
  plan.autoLaw.forEach(function(a){ var l = st.layers[a.layerId] = obj(st.layers[a.layerId]); l.law = obj(l.law); var old = l.law[a.key];
    l.law[a.key] = { value: a.value, effective: a.effective, source: a.source, verifiedOn: today, auto: true, history: old ? arr(old.history).concat([old]) : [] };
    st.log.push({ at: today, what: 'law (auto)', layerId: a.layerId, key: a.key, value: a.value, effective: a.effective, source: a.source }); });
  if (st.log.length > 500) st.log = st.log.slice(-500);
  return st;
}
/* admin edit: set / confirm a value on a layer (kept with its source; older values stay in history — never deleted) */
function setValue(store, layerId, kind, key, v, who){
  var st = clone(obj(store)) || emptyStore(); st.layers = obj(st.layers); var l = st.layers[layerId] = obj(st.layers[layerId]);
  var bucket = l[kind] = obj(l[kind]);
  if (kind === 'editions') { var list = arr(bucket[key]); list.push(Object.assign({}, v, { by: s(who) })); bucket[key] = list; }
  else { var old = bucket[key]; bucket[key] = Object.assign({}, v, { by: s(who), history: old ? arr(old.history).concat([Object.assign({}, old, { history: undefined })]) : [] }); }
  st.log = arr(st.log).concat([{ at: day(new Date()), what: 'admin set', layerId: layerId, kind: kind, key: key, by: s(who), source: s(v && v.source) }]);
  return st;
}

return { VERSION: 'ELECCALC-1', TRIED: TRIED, FAMILIES: FAMILIES, FREE_TEXT: FREE_TEXT, PAID: PAID, RULES: RULES, LAW_TOPICS: LAW_TOPICS, LEGAL_LINE: LEGAL_LINE, SAFETY_LINE: SAFETY_LINE, HOWTO_LINE: HOWTO_LINE,
  BASE_LAYERS: BASE_LAYERS, HOME_LAYER: HOME_LAYER, emptyStore: emptyStore, layers: layers, byId: byId, resolve: resolve, isCommercial: isCommercial, rule: rule, edition: edition, editionsFor: editionsFor, law: law,
  ownerQuestions: ownerQuestions, editionWatch: editionWatch, checklist: checklist, jobReminders: jobReminders, tradeList: tradeList, guessTrade: guessTrade, isQuestion: isQuestion, linesFor: linesFor, promptFor: promptFor,
  textOf: textOf, hash: hash, PUBLISHERS: PUBLISHERS, watchTargets: watchTargets, parseAdoption: parseAdoption, parsePublished: parsePublished, parseLaw: parseLaw, planWatch: planWatch, applyWatch: applyWatch, setValue: setValue, confirmed: confirmed };
});
