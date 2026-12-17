/* ============================================================================
   GrayCo — who may be OFFERED as a bid invitee, and whose trade fits a job.   /invite-fit.js
   ONE file for the server (netlify/functions require it — _lib/invitable.js), the CRM page (index.html loads /invite-fit.js →
   window._gcInviteFit) and the bid site (subportal-app imports it) — the same rules everywhere.
   patch BIDINVITE2 (owner 12/4: a town permit office and two dumpster-rental companies were invited to an HVAC / plumbing bid job, with a
   drywall sub — "none of these should be here").

   blocked(rec) → '' | 'gov' | 'rental'
     A CRM vendor / sub record, a bid-site account or a bare { email, name, company } is never offered as a bid invitee when it is
       'gov'    — a government / permit / inspection contact: a .gov (or a city / county / state .us) e-mail, or a vendor type /
                  category of permit office, city, county, town, inspector, building codes / code enforcement;
       'rental' — a rental / service vendor: dumpster, roll-off, porta-john, equipment rental, or a vendor type / category of rental,
                  utility or service.
     The record's own type / category fields are read first; the name / company / e-mail words are the fallback. Such vendors stay in the
     CRM directory as vendors — they are only never offered or bulk-invited to bid.

   tradeHit(subTrades, jobTrades) → true when one of the sub's trades IS one of the job's trades: whole words, each reduced to the CRM's
     canonical trade ("Painting" = "Paint" = "Exterior paint"; "Heating & Air" = "HVAC"), never a loose substring either way ("a", "air",
     "General" match nothing on their own). No job trades → false (nobody).
   ========================================================================== */
(function(root){
'use strict';
const s = v => (v == null ? '' : String(v)).trim();
const low = v => s(v).toLowerCase();
const arr = v => Array.isArray(v) ? v : [];

/* ── government / permit / inspection ── */
const GOV_TYPE = /\b(permits?|permitting|inspect(?:or|ors|ion|ions)|code enforcement|building (?:codes?|department|dept|official|inspection)|city|county|town|township|village|parish|municipal(?:ity)?|government|gov(?:ernment)?(?: office)?|state agency|public works)\b/i;
const GOV_NAME = /\b(permit (?:office|dept|department|center)|permits? (?:and|&) inspections?|building codes?|code enforcement|codes? (?:office|dept|department)|inspections? (?:office|dept|department)|building (?:department|dept|inspector|official)|(?:city|county|town|village|township) of\b|public works)\b/i;
const GOV_MAIL = /@(?:[a-z0-9-]+\.)*(?:gov|mil)$|@(?:[a-z0-9-]+\.)*(?:ci|co|city|county|state|town|twp|vil)\.[a-z0-9-]+\.[a-z]{2}\.us$|@(?:[a-z0-9-]+\.)*[a-z]{2}\.us$/i;
/* ── rental / service vendors ── */
const RENT_TYPE = /\b(rentals?|rent|dumpsters?|roll[\s-]?offs?|porta[\s-]?(?:johns?|pott(?:y|ies)|cans?)|portable (?:toilets?|restrooms?)|equipment rentals?|utility|utilities|services?|waste|sanitation|trash|hauling)\b/i;
const RENT_NAME = /\b(dumpsters?|dumps?|roll[\s-]?offs?|porta[\s-]?(?:johns?|pott(?:y|ies)|cans?)|portable (?:toilets?|restrooms?)|equipment rentals?|rentals|waste (?:management|services?|disposal)|sanitation)\b/i;
const RENT_MAIL = /(dumpster|dumps|rolloff|roll-off|portajohn|portapotty|pottyrental|equipmentrental|rentals)/i;

function typeText(r){
  const t = []; ['type', 'vendorType', 'category', 'cat', 'kind', 'vendorCat', 'vendorCategory', 'subType'].forEach(k => { if (typeof r[k] === 'string') t.push(r[k]); });
  return t.join(' | ');
}
function nameText(r){ return [r.name, r.company, r.dba, r.dbaName, r.trade].concat(arr(r.trades)).filter(x => typeof x === 'string').join(' | '); }
function blocked(rec){
  const r = rec && typeof rec === 'object' ? rec : {};
  const ty = typeText(r);
  if (ty && GOV_TYPE.test(ty)) return 'gov';
  if (ty && RENT_TYPE.test(ty)) return 'rental';
  const e = low(r.email), nm = nameText(r), tr = [r.trade].concat(arr(r.trades)).filter(x => typeof x === 'string').join(' | ');
  if ((e && GOV_MAIL.test(e)) || (nm && GOV_NAME.test(nm)) || (tr && /\b(permits?|permitting|inspections?|inspectors?|building codes?)\b/i.test(tr))) return 'gov';
  if (tr && /\b(rentals?|rent)\b/i.test(tr)) return 'rental';
  if ((nm && RENT_NAME.test(nm)) || (e && RENT_MAIL.test(e.split('@')[0] + ' ' + (e.split('@')[1] || '')))) return 'rental';
  return '';
}
const WHY = { gov: 'a government / permit / inspection contact', rental: 'a rental / service vendor (dumpster, porta-john, equipment)' };

/* ── trades ── */
const STOP = new Set(['and', 'the', 'of', 'a', 'an', 'for', 'to', 'in', 'on', 'with', 'work', 'works', 'service', 'services', 'contractor', 'contractors', 'contracting', 'company', 'co', 'llc', 'inc', 'general', 'gc',
  'sub', 'subs', 'subcontractor', 'repair', 'repairs', 'install', 'installs', 'installation', 'installer', 'installers', 'commercial', 'residential', 'exterior', 'interior', 'new', 'other', 'misc', 'specialty',
  'system', 'systems', 'supply', 'supplies', 'supplier', 'labor', 'only', 'all', 'trade', 'trades', 'finish', 'finishes', 'light', 'heavy', 'small', 'large',
  /* patch SITETRADES: modifiers in the new trade names ("Structural steel & misc. metals", "Clearing & tree removal") */ 'structural', 'misc', 'miscellaneous', 'removal', 'underground']);
const ALIAS = {
  paint: 'paint', painting: 'paint', painter: 'paint', painters: 'paint', coatings: 'paint', coating: 'paint',
  plumbing: 'plumbing', plumber: 'plumbing', plumbers: 'plumbing',
  electrical: 'electrical', electric: 'electrical', electrician: 'electrical', electricians: 'electrical',
  hvac: 'hvac', mechanical: 'hvac', heating: 'hvac', cooling: 'hvac', 'a/c': 'hvac', ac: 'hvac', ductwork: 'hvac', duct: 'hvac',
  drywall: 'drywall', sheetrock: 'drywall', gypsum: 'drywall', gyp: 'drywall',
  roofing: 'roofing', roof: 'roofing', roofer: 'roofing', roofers: 'roofing', shingle: 'roofing', shingles: 'roofing',
  flooring: 'flooring', floor: 'flooring', floors: 'flooring', carpet: 'flooring', lvp: 'flooring', vinyl: 'flooring', hardwood: 'flooring',
  tile: 'tile', tiles: 'tile',
  concrete: 'concrete', flatwork: 'concrete', cement: 'concrete',
  masonry: 'masonry', brick: 'masonry', block: 'masonry', stone: 'masonry', cmu: 'masonry', mason: 'masonry',
  framing: 'framing', framer: 'framing', framers: 'framing', carpentry: 'carpentry', carpenter: 'carpentry', carpenters: 'carpentry',   /* patch SITETRADES: carpentry ≠ framing word-wise (the master list still maps "Carpentry" to both) */
  windows: 'windows', window: 'windows', doors: 'door', door: 'door', glazing: 'glass', glass: 'glass', storefront: 'glass', storefronts: 'glass',   /* patch SITETRADES: Glass & storefronts, Doors & hardware */
  siding: 'siding', gutters: 'gutters', gutter: 'gutters', insulation: 'insulation',
  cabinets: 'cabinets', cabinet: 'cabinets', millwork: 'millwork', casework: 'cabinets', countertops: 'cabinets', countertop: 'cabinets',
  demolition: 'demolition', demo: 'demolition',
  landscaping: 'landscaping', landscape: 'landscaping', lawn: 'landscaping', irrigation: 'landscaping',
  fire: 'fire', sprinkler: 'fire', sprinklers: 'fire', elevator: 'elevator', elevators: 'elevator', voltage: 'lowvoltage',
  abatement: 'abatement', asbestos: 'abatement',
  mitigation: 'mitigation', mold: 'mitigation', remediation: 'mitigation', restoration: 'mitigation',
  cleaning: 'cleaning', janitorial: 'cleaning', ceilings: 'ceilings', ceiling: 'ceilings', act: 'ceilings',
  excavation: 'sitework', grading: 'sitework', sitework: 'sitework', earthwork: 'sitework', dirt: 'sitework', utilities: 'sitework',
  paving: 'paving', asphalt: 'paving', steel: 'steel', welding: 'steel', iron: 'steel', fencing: 'fence', fence: 'fence',
  stairs: 'stairs', stair: 'stairs', stringers: 'stairs', stringer: 'stairs', handrails: 'stairs', handrail: 'stairs',   /* patch METALSTAIRS (owner 12/17) */
  /* patch SITETRADES */ metals: 'steel', ironwork: 'steel', blacktop: 'paving', clearing: 'clearing', tree: 'clearing', trees: 'clearing', stump: 'clearing', civil: 'civil', sewer: 'civil'
};
function tradeKeys(t){
  const out = new Set(), w = low(t).replace(/heating\s*(?:and|&)\s*air|heat\s*(?:and|&)\s*air/g, ' hvac ').replace(/\ba\s*\/\s*c\b/g, ' hvac ').replace(/\bnew\s+construction\b/g, ' ')   /* patch TRADELIC: "Plumbing — new construction" is plumbing, not a "construction" trade */.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  w.forEach(x => { if (STOP.has(x)) return; if (ALIAS[x]) out.add(ALIAS[x]); else if (x.length >= 4 && !/^\d+$/.test(x)) out.add(x.replace(/s$/, '')); });
  return out;
}
function keysOf(list){ const out = new Set(); (Array.isArray(list) ? list : [list]).forEach(t => String(t || '').replace(/\ba\s*\/\s*c\b/ig, 'hvac').split(/\s*[,;\/|]\s*/).forEach(x => tradeKeys(x).forEach(k => out.add(k)))); return out; }
function tradeHit(subTrades, jobTrades){
  const j = keysOf(jobTrades); if (!j.size) return false;
  const m = keysOf(subTrades); for (const k of m) if (j.has(k)) return true;
  /* patch SUBTRADES: or the same master trade (/trades-core.js: "Atlas" / "GAF and OC Roofing" = Shingle roofing) — only adds matches */
  try { const TC = (root && root._gcTrades) || (typeof require === 'function' ? require('./trades-core.js') : null); if (TC && TC.same(subTrades, jobTrades, root && root._gcTradesVocab)) return true; } catch (e) {}
  return false;
}
/* patch SUBTRADES: where the job is vs the sub's service area → 'in' | 'out' | 'unknown' (rank / flag only — never excludes anyone) */
function areaFit(job, profile){ try { const TC = (root && root._gcTrades) || (typeof require === 'function' ? require('./trades-core.js') : null); return TC ? TC.areaFit(job, profile, root && root._gcTradesVocab) : 'unknown'; } catch (e) { return 'unknown'; } }
/* patch INVONCE (owner 12/14: "some of these aren't roofing subs"): the STRICT match for "Invite all <trade>" / the trade lists — a sub fits a
   trade only when one of its listed trades IS that trade: the same master trade (/trades-core.js canonical ids, its aliases: "Roof repair" =
   Roofing), else the same known trade word (the alias list above). A free word ("commercial", "repair", "incl") never matches, a company name
   never counts. */
function aliasKeys(list){ const out = new Set(); (Array.isArray(list) ? list : [list]).forEach(t => String(t || '').split(/\s*[,;\/|]\s*/).forEach(x => { low(x).split(/[^a-z0-9&\/-]+/).forEach(w => { if (ALIAS[w]) out.add(ALIAS[w]); }); })); return out; }
function strictHit(subTrades, jobTrades){
  const subs = (Array.isArray(subTrades) ? subTrades : [subTrades]).map(x => String(x || '').trim()).filter(Boolean), jobs = (Array.isArray(jobTrades) ? jobTrades : [jobTrades]).map(x => String(x || '').trim()).filter(Boolean);
  if (!subs.length || !jobs.length) return false;
  try { const TC = (root && root._gcTrades) || (typeof require === 'function' ? require('./trades-core.js') : null);
    if (TC && TC.canon) { const V = root && root._gcTradesVocab, a = TC.canon(jobs, V).ids; if (a.length) return TC.same(subs, jobs, V); } } catch (e) {}
  const j = aliasKeys(jobs); if (!j.size) return false; for (const k of aliasKeys(subs)) if (j.has(k)) return true; return false;
}
const API = { blocked, WHY, tradeKeys, keysOf, tradeHit, strictHit, aliasKeys, areaFit };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcInviteFit = API;
})(typeof window !== 'undefined' ? window : null);
