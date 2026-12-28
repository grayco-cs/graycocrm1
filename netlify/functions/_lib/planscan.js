/* ============================================================================
   GrayCo — 🏛 PLANNING PIPELINE (patch PLANSCAN).   netlify/functions/_lib/planscan.js

   Owner (12/9): "Can we scan city planning commissions every week for what jobs are being planned and going through the steps. I want
   to do anything within 150 miles of Memphis, Little Rock and Nashville."

   Once a week (plan-scan-scheduled.js → plan-scan-background.js) the public agendas and minutes of the planning commissions, boards of
   zoning appeals, design review boards and city councils / county commissions of every covered city and county within 150 miles of
   Memphis, Little Rock or Nashville are read (_lib/planscan-adapters.js: Legistar, CivicClerk, PrimeGov, CivicPlus Agenda Center,
   Granicus, Municode Meetings, a plain page of agenda PDFs), the construction projects moving through approval are pulled out (site
   plans, rezonings, PUDs / specific plans, subdivisions / plats, variances for new buildings, conditional uses, design review, major
   renovations) and kept in the service-only lead-inbox table:
     gc_plan_projects  the projects, each with its step history (one record per project: the same project seen again — by its case /
                       proposal number, its address or its name in the same place — gets a new step, never a second record)
     gc_plan_status    the run (queue for this week, per-jurisdiction last scan / documents / projects / error, the last 12 runs)
     gc_plan_cache     every document read: url → content hash, so an unchanged agenda is never read (or sent to the AI) twice
     gc_plan_sources   an admin's own agenda addresses (Coverage → ＋ Add a source), on top of planscan-sources.json
   The CRM shows them in Leads → 🏛 Planning pipeline (index.html, patch PLANSCAN): "Make a lead" makes a normal CRM lead (source
   "Planning commission – <City>"), "Not for us" archives it (never purged).
   NEVER contacts anyone: no e-mail, no text, no call to an applicant, an engineer or a city. One in-CRM notice per weekly run
   (🔔 For you: a 💬 post naming the estimators — _lib/route.js 'planning_scan'; nobody with that role → the admins).
   Never invents: a field the source does not state stays empty; an address / size the extractor returns that is not in the source
   text is dropped (verifyFields).
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const K = { PROJECTS: 'gc_plan_projects', STATUS: 'gc_plan_status', CACHE: 'gc_plan_cache', SOURCES: 'gc_plan_sources' };
const KEEP = 3000, CACHE_KEEP = 8000, RADIUS = 150;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x != null) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function sha(t){ return crypto.createHash('sha1').update(t).digest('hex'); }

/* ── the jurisdictions ── */
let PLACES = null, SRC = null;
function places(){ if (!PLACES) PLACES = require('./planscan-places.json'); return PLACES; }
function builtInSources(){ if (!SRC) { try { SRC = obj(require('./planscan-sources.json').sources); } catch (e) { SRC = {}; } } return SRC; }
function miles(a, b, c, d){
  const R = 3958.8, r = x => x * Math.PI / 180, dp = r(c - a), dl = r(d - b);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/* the nearest of the three metros when within 150 miles, else null */
function nearestMetro(lat, lon, radius){
  let best = null;
  places().metros.forEach(m => { const d = miles(+lat, +lon, m.lat, m.lon); if (d <= (radius || RADIUS) && (!best || d < best.mi)) best = { metro: m.key, name: m.name, mi: Math.round(d) }; });
  return best;
}
const PLATFORMS = { legistar: 'Legistar', civicclerk: 'CivicClerk', primegov: 'PrimeGov', agendacenter: 'CivicPlus Agenda Center', granicus: 'Granicus', municode: 'Municode Meetings', boarddocs: 'BoardDocs', page: 'Agenda PDFs on the city page', archive: 'CivicPlus Archive Center', meetings: 'Meeting pages on the city site' };
const READ = { legistar: 1, civicclerk: 1, primegov: 1, agendacenter: 1, granicus: 1, municode: 1, page: 1, archive: 1, meetings: 1 };   /* BoardDocs pages need a browser: listed, not read */
/* the coverage list: every jurisdiction in the radius with its source (an admin's own wins), ordered by population */
function coverage(overrides){
  const ov = obj(overrides), bi = builtInSources();
  return places().places.filter(p => nearestMetro(p.lat, p.lon)).map(p => {
    const o = obj(ov[p.id]), b = obj(bi[p.id]);
    const src = o.off ? null : (s(o.platform) && s(o.url) ? o : (s(b.platform) ? b : null));
    return Object.assign({}, p, { src: src ? { platform: s(src.platform), url: s(src.url), client: s(src.client), viewId: s(src.viewId), bodies: arr(src.bodies), manual: !!o.platform, found: s(src.found), also: o.platform ? [] : arr(src.also).map(x => ({ platform: s(x.platform), url: s(x.url), client: s(x.client), body: s(x.body) })), body: s(src.body), rev: o.platform ? '' : s(src.rev), ocr: !!src.ocr } : null,   /* NEARPLAN: more than one page for a place */
      covered: !!(src && READ[s(src.platform)]), off: !!o.off });
  });
}

/* ── which meetings matter ── */
const BODY_OK = /planning|zoning|design review|board of (zoning )?(adjustment|appeals)|\bbza\b|\bboa\b|land use|development review|site plan|subdivision|historic zoning|council|commission|aldermen|board of mayor|quorum court|county court|supervisors|selectmen|town board|board of commissioners/i;
const BODY_NO = /school|library|park(s)? (and|&) rec|beer|airport|housing authority|police|fire|pension|retirement|audit|budget|finance|ethics|election|personnel|human resources|utility|utilities|water|electric|transit|hospital|health|tourism|convention|cemetery|animal|arts|youth|senior|veteran|tree|traffic|parking|museum|golf|work session|workshop|retreat|appointment|redistricting/i;
function bodyRelevant(name){ const n = s(name); if (!n) return true; if (/industrial development board|\bidb\b|school (building|construction|project)s? committee/i.test(n)) return true;   /* NEARPLAN: new plants and new schools are decided there */ return BODY_OK.test(n) && !BODY_NO.test(n); }

/* ── which agenda items are projects ── */
const PROJECT_RX = /\b(re-?zon(e|ing|ed)|changing from [A-Z0-9-]+ to [A-Z0-9-]+ zoning|zoning (map )?(change|amendment)|planned unit|\bp\.?u\.?d\b|planned development|specific plan|\bsp\b zoning|site plan|development plan|master plan|concept plan|subdivision|\bplat\b|preliminary plat|final plat|re-?plat|variance|conditional use|special use|special exception|use on review|design review|certificate of appropriateness|annex(ation)?|new construction|construct(ion)? (of )?(a|an|new)|renovation|addition to|expansion|building permit|multi-?family|apartments?|townhomes?|commercial|retail|warehouse|industrial|distribution|office building|hotel|medical|clinic|church|school|restaurant|shopping center|mixed[- ]use|self[- ]storage|car wash|gas station|convenience store|dollar general|senior living|assisted living)\b/i;
const ROUTINE_RX = /^(call to order|roll call|invocation|pledge|approval of (the )?(minutes|agenda)|adjourn|public comment|citizens? comments?|proclamation|recognition|presentation of|budget|appropriat|audit|consent agenda$|executive session|old business$|new business$|other business$|announcements?|reports? of|staff reports?$|minutes of)/i;
const NOT_PROJECT_RX = /\b((fence|sign|signage|pool|carport|shed|deck|patio|driveway) variance|variance (for|to allow|to permit) an? (fence|sign|pool|carport|shed|deck|patio|driveway|accessory)|home occupation|short[- ]term rental|beer permit|liquor (license|permit)|text amendment|zoning ordinance text|amend(ing)? (the )?(text|title \d+ .*by (adding|deleting|amending) (section|chapter))|appointment|nominations?|grant contract|memorandum of understanding|\bmou\b|sewer mains? and easements|right-of-way easements|accept(ance)? of (the )?(water|sewer)|accept\w* (new )?(sanitary )?(sewer|water|storm)|easements? (for|and)|(abandon|accept|acquisition)\w*[^.]{0,80}\beasements?|street (re)?naming|abandon(ment)? of (right|easement)|redistricting|surplus|beer permit|liquor|tax(es)? |bond issue|budget amend)/i;
function isRoutine(t){ return ROUTINE_RX.test(s(t).replace(/^[\dA-Z]{1,3}[.)]\s*/, '')); }
function candidate(t){ const x = s(t); return x.length >= 25 && PROJECT_RX.test(x) && !isRoutine(x) && !NOT_PROJECT_RX.test(x.slice(0, 400)); }

/* ── reading one item (no AI) ── */
const STREET = '(?:Street|St\\.?|Road|Rd\\.?|Avenue|Ave\\.?|Boulevard|Blvd\\.?|Drive|Dr\\.?|Lane|Ln\\.?|Parkway|Pkwy\\.?|Pike|Highway|Hwy\\.?|Way|Court|Ct\\.?|Circle|Cir\\.?|Place|Pl\\.?|Trail|Trl\\.?|Cove|Cv\\.?|Loop|Terrace|Ter\\.?|Plaza|Square|Sq\\.?|Run|Bend|Crossing|Xing|Point|Pt\\.?|Ridge|Row|Path|Alley|Expressway|Freeway|Turnpike)';
const ADDR_RX = new RegExp('\\b(\\d{1,6}(?:[-–,]\\s*\\d{1,6})*(?:,?\\s*(?:and|&)\\s*\\d{1,6})?\\s+(?:[NSEW]\\.?\\s+|North\\s+|South\\s+|East\\s+|West\\s+)?(?:[A-Z0-9][\\w\'.]*\\s+){1,4}' + STREET + '(?:\\s+(?:North|South|East|West|[NSEW]))?)\\b', '');
const UNNUM_RX = new RegExp('\\b((?:[A-Z0-9][\\w\'.]*\\s+){1,4}' + STREET + '(?:\\s+(?:North|South|East|West))?)\\s*\\(unnumbered\\)', '');
const CASE_RX = /\b((?:Proposal|Case|File|Application|Project|Petition|Item)\s*(?:No\.?|Number|#)?\s*:?\s*)?((?:19|20)\d{2}[A-Z]{1,4}-\d{2,4}(?:[A-Z]{0,3})?(?:-\d{3})?|[A-Z]{1,5}[- ]?(?:19|20)\d{2}[- ]\d{1,5}[A-Z]?|\d{2,4}-\d{2,3}[A-Z]{1,3}-\d{3}|(?:BL|RS|ORD|RES|Z|PUD|SP|SUB|CUP|SUP|VAR|BZA|BOA|PC|ZA|DR|SPR|SDP|PP|FP|ZC|RZ)[- ]?\d{2,4}[- ]\d{1,5}[A-Z]?)\b/;
const PARCEL_RX = /\b(?:parcel|tax map|map\s*&?\s*parcel|PIN|APN|parcel (?:id|no\.?|number))\s*(?:#|no\.?|:)?\s*([0-9A-Z][0-9A-Z .\-]{4,30}[0-9A-Z])/i;
function num(t){ const n = parseFloat(String(t).replace(/,/g, '')); return isFinite(n) ? n : null; }
function sizeOf(t){
  const x = s(t), out = {};
  let m = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(?:\+\/-\s*|±\s*)?(?:gross\s+)?(?:square[- ](?:feet|foot)|sq\.?\s*ft\.?|sf\b|s\.f\.)/i.exec(x); if (m) out.sqft = num(m[1]);
  m = /(\d{1,3}(?:,\d{3})*|\d+)\s+(?:multi-?family\s+|residential\s+|dwelling\s+|apartment\s+|townhome\s+|condominium\s+|senior\s+|attached\s+|detached\s+)*(?:units|dwellings|apartments|townhomes|lots)\b/i.exec(x); if (m) out[/lots/i.test(m[0]) ? 'lots' : 'units'] = num(m[1]);
  m = /(\d{1,4}(?:\.\d+)?)\s*(?:\+\/-\s*|±\s*)?(?:acres?|ac\.)/i.exec(x); if (m) out.acres = num(m[1]);
  m = /(\d{1,3})[- ]stor(?:y|ies)/i.exec(x); if (m) out.stories = num(m[1]);
  return out;
}
const TYPES = [
  ['industrial', /\b(industrial|warehouse|distribution|manufactur|logistics|plant|flex space|data center|self[- ]storage|mini[- ]storage)\b/i],
  ['multifamily', /\b(multi-?family|apartments?|townhomes?|townhouses?|condominiums?|duplex(es)?|senior (living|housing|apartments)|assisted living|residential units|dwelling units|mixed[- ]use)\b/i],
  ['institutional', /\b(school|church|hospital|medical|clinic|library|fire station|police station|university|college|daycare|day care|nursing|community center|museum)\b/i],
  ['commercial', /\b(commercial|retail|office|restaurant|hotel|motel|shopping|store|bank|car wash|gas station|convenience|fuel|drive-?through|auto|dealership|gym|fitness|salon|bar|brewery|event venue|non-?residential)\b/i],
  ['subdivision', /\b(subdivision|preliminary plat|final plat|re-?plat|\bplat\b|single[- ]family|residential lots|\blots\b)\b/i],
  ['renovation', /\b(renovat|remodel|rehab|restoration|addition to|expansion|façade|facade|adaptive reuse|conversion)\w*/i]
];
function typeOf(t){ const x = s(t).replace(/Metropolitan Government of Nashville and Davidson County|Metropolitan (Code|Government|Council)|Board of Mayor and Aldermen|City Council|County Commission/gi, ' '); for (const [k, rx] of TYPES) if (rx.test(x)) return k; return ''; }
const STEPS = [
  ['Specific plan', /\bspecific plan\b|\bSP\b(?= zoning| district|-)|\d{4}SP-/],
  ['PUD', /planned unit development|\bP\.?U\.?D\b|planned development|\d{2,3}-\d{2}P-/i],
  ['Rezoning', /re-?zon|zoning (map )?(change|amendment)|changing from [A-Z0-9-]+ to [A-Z0-9-]+ zoning|\d{4}Z-/i],
  ['Annexation', /annex/i],
  ['Final plat', /final plat|\bre-?plat\b/i],
  ['Preliminary plat', /preliminary plat|preliminary subdivision|concept(ual)? plan|sketch plat/i],
  ['Subdivision', /subdivision|\bplat\b/i],
  ['Site plan', /site plan|development plan|site development|\bSDP\b|\bSPR\b/i],
  ['Variance', /variance|board of (zoning )?(appeals|adjustment)|\bBZA\b|\bBOA\b/i],
  ['Conditional use', /conditional use|special use|special exception|use on review|\bCUP\b|\bSUP\b/i],
  ['Design review', /design review|certificate of appropriateness|architectural review|historic zoning/i],
  ['Building permit', /building permit/i]
];
function stepName(t){ const x = s(t); for (const [k, rx] of STEPS) if (rx.test(x)) return k; return 'Review'; }
const STATUS = [
  ['approved', /\b(approved|passed|adopted|granted|carried)\b(?! (as|on) (amended )?(first|1st|second|2nd) reading)/i],
  ['approved with conditions', /approved with conditions|conditionally approved/i],
  ['denied', /\b(denied|disapproved|failed|rejected)\b/i],
  ['deferred', /\b(deferred|tabled|postponed|continued|withdrawn|held)\b/i],
  ['recommended', /recommend(ed)? (for )?approval|favorable recommendation/i],
  ['3rd reading', /\b(third|3rd) reading\b/i], ['2nd reading', /\b(second|2nd) reading\b/i], ['1st reading', /\b(first|1st) reading\b/i],
  ['public hearing', /public hearing/i]
];
function statusOf(t, kind){
  const x = s(t);
  if (kind === 'minutes') { for (const k of ['approved with conditions', 'denied', 'deferred', 'recommended', 'approved']) { const r = STATUS.find(z => z[0] === k); if (r[1].test(x)) return k; } }
  for (const k of ['3rd reading', '2nd reading', '1st reading']) { const r = STATUS.find(z => z[0] === k); if (r[1].test(x)) return k; }
  if (/public hearing/i.test(x)) return 'public hearing';
  return kind === 'minutes' ? 'heard' : 'on agenda';
}
/* "Preliminary Plat for The Granary": the name straight after the plat (county agendas print no more than that) */
const PLAT_RX = /\b(?:[Pp]reliminary|[Ff]inal|[Mm]inor|[Mm]ajor|[Rr]evised|PRELIMINARY|FINAL)\s+(?:[Ss]ubdivision\s+)?(?:[Pp]lat|PLAT)\s+(?:for|of|FOR|OF)\s+["“']?((?!(?:Fees?|Approval|Property|Lots?|Parcel|Mr|Mrs|Ms)\b)[A-Z][\w&'’\-]+(?:\s+[A-Z0-9][\w&'’\-]*){0,5})/;
const NAME_RX = /\b(?:known as|called|named|for the|for|entitled)\s+["“']?([A-Z][\w&'’.\- ]{3,70}?(?:Subdivision|Apartments|Center|Plaza|Village|Commons|Park|Place|Crossing|Station|Square|Phase \d+[A-Z]?|Development|Addition|Estates|Townhomes|Business Park|Industrial Park|PUD|Hotel|Church|School|Clinic|Hospital|Warehouse))\b/;
const WHO = [['applicant', /\b(?:applicant|requested by|request(?:ed)? of|petitioner|submitted by|on behalf of)\s*[:,]?\s*([A-Z][\w&'’.,\- ]{2,70}?)(?=[,;.)]|\s+(?:for|to|on|is|has|owner|engineer|requests?)\b|$)/],
  ['owner', /\b(?:owner|property owner)s?\s*[:,]?\s*([A-Z][\w&'’.,\- ]{2,70}?)(?=[,;.)]|\s+(?:for|to|on|is|has|applicant|engineer)\b|$)/],
  ['developer', /\b(?:developer)\s*[:,]?\s*([A-Z][\w&'’.,\- ]{2,70}?)(?=[,;.)]|\s+(?:for|to|on|is|has)\b|$)/],
  ['engineer', /\b(?:engineer|engineering firm|surveyor)\s*[:,]?\s*([A-Z][\w&'’.,\- ]{2,70}?)(?=[,;.)]|\s+(?:for|to|on|is|has|applicant|owner)\b|$)/],
  ['architect', /\b(?:architect)\s*[:,]?\s*([A-Z][\w&'’.,\- ]{2,70}?)(?=[,;.)]|\s+(?:for|to|on|is|has)\b|$)/]];
/* every case / proposal / bill number in the text, the proposal (planning) numbers first */
function casesOf(t){ const out = [], rx = new RegExp(CASE_RX.source, 'g'); let m; while ((m = rx.exec(s(t))) && out.length < 6) { const c = m[2].replace(/\s+/g, ''); if (out.indexOf(c) < 0) out.push(c); }
  return out.sort((a, b) => (/^(BL|RS|ORD|RES)/i.test(a) ? 1 : 0) - (/^(BL|RS|ORD|RES)/i.test(b) ? 1 : 0)); }
function addrOf(t){ const x = s(t); let m = ADDR_RX.exec(x); if (m) return clip(m[1].replace(/\s+/g, ' '), 140); m = UNNUM_RX.exec(x); return m ? clip(m[1] + ' (unnumbered)', 140) : ''; }
/* one agenda item → a project, or null (pure; no AI). The words kept are the item's own. */
function heuristic(text, ctx){
  ctx = ctx || {}; const t = s(text).replace(/\s+/g, ' ');
  if (!candidate(t)) return null;
  const address = addrOf(t), cases = casesOf(t).concat(s(ctx.caseNo) ? [s(ctx.caseNo)] : []).filter((c, i, a) => a.indexOf(c) === i), pm = PARCEL_RX.exec(t), size = sizeOf(t), type = typeOf(t);
  const nm = PLAT_RX.exec(t) || NAME_RX.exec(t);
  const planCases = cases.filter(c => !/^(BL|RS|ORD|RES|R)[- ]?\d/i.test(c));   /* a bill / resolution number alone is not a project */
  if (!address && !(pm && pm[1]) && !nm && !planCases.length) return null;
  if (cases.some(c => /\d{4}Z-\d{2,4}TX/i.test(c))) return null;   /* a zoning text amendment */
  if (smallResidential(t, size, type)) return null;
  const p = { name: nm ? clip(nm[1], 90) : '', address, parcel: pm ? clip(pm[1], 40) : '', caseNos: cases, type, size, desc: clip(t, 600) };
  const tw = t.replace(/\b(Applicant|Requested by|Petitioner|Submitted by|On behalf of|Property owner|Owner|Developer|Engineering firm|Engineer|Surveyor|Architect)(s?)\b/g, (m, a, b) => a.toLowerCase() + b);
  WHO.forEach(([k, rx]) => { const m = rx.exec(tw); if (m) p[k] = clip(m[1].replace(/[,\s]+$/, ''), 80); });
  /* Legistar items carry the action taken in brackets ("[Approved · Planning Commission]"): that is a result, not just an agenda line */
  const br = /\[([^\]]{2,200})\]\s*$/.exec(t), brSt = br ? statusOf(br[1], 'minutes') : '';
  p.step = { step: stepName(t), status: brSt && brSt !== 'heard' ? brSt : statusOf(t, ctx.kind) };
  if (!p.name) p.name = autoName(p, t);
  return p;
}
function smallResidential(t, size, type){
  if (/\b(single[- ]family|two[- ]family|duplex|accessory dwelling|detached residential units?|(two|three|four|2|3|4) (detached |attached )?(residential |dwelling )?units)\b/i.test(t) && !/commercial|non-?residential|mixed|multi-?family/i.test(t) && (!size.acres || size.acres < 2) && !(size.units > 4)) return true;
  if (type && type !== 'subdivision') return false;
  if (/\b(single[- ]family|two[- ]family|duplex|accessory dwelling|detached residential units?|residential units?)\b/i.test(t) && !/commercial|non-?residential|mixed/i.test(t)) {
    if ((size.units && size.units <= 4) || (!size.units && size.acres != null && size.acres < 2)) return true;
  }
  if (!type && size.acres != null && size.acres < 0.5 && !size.sqft && !size.units) return true;
  return false;
}
function autoName(p, t){
  const what = { commercial: 'Commercial development', multifamily: 'Multifamily development', industrial: 'Industrial development', institutional: 'Institutional project', subdivision: 'Subdivision', renovation: 'Renovation' }[p.type] || (p.step && p.step.step ? p.step.step : 'Project');
  const use = /to permit (an? )?([a-z][a-z \-]{3,50}?)(?:,| all| and| on|\.|$)/i.exec(t);
  return clip((use ? use[2].replace(/^./, c => c.toUpperCase()) : what) + (p.address ? ' — ' + p.address : ''), 120);
}

/* ── splitting a document into items ── */
function splitItems(text){
  const t = s(text).replace(/\r/g, '');
  const lines = t.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const items = []; let cur = [];
  const start = /^(?:\(?[A-Z0-9]{1,4}[.)]|\d{1,3}\.\d{1,2}|Item\s+\d|Case\s|File\s|Proposal\s|[A-Z]{1,5}[- ]?\d{2,4}[- ]\d{1,5}|\d{4}[A-Z]{1,4}-\d{2,4}|(?:Public Hearing|Request|Consideration|Application|Rezoning|Site Plan|Preliminary|Final Plat|Variance)\b)/i;
  lines.forEach(l => { if (start.test(l) && cur.length) { items.push(cur.join(' ')); cur = []; } cur.push(l); if (cur.join(' ').length > 2500) { items.push(cur.join(' ')); cur = []; } });
  if (cur.length) items.push(cur.join(' '));
  return items.map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 20);
}

/* ── AI (when ANTHROPIC_API_KEY is set): the candidate items of one document → projects ── */
const AI_TOOL = { name: 'record_projects', description: 'Record each real construction project moving through public approval in this agenda / minutes.',
  input_schema: { type: 'object', properties: { projects: { type: 'array', items: { type: 'object', properties: {
    item: { type: 'integer', description: 'the [n] number of the agenda item this came from' },
    name: { type: 'string', description: 'project name as written, else a short plain description of what is to be built; never made up' },
    address: { type: 'string', description: 'street address exactly as written; empty when not stated' }, parcel: { type: 'string' },
    case_no: { type: 'string', description: 'case / proposal / file number exactly as written' },
    applicant: { type: 'string' }, owner: { type: 'string' }, developer: { type: 'string' }, engineer: { type: 'string' }, architect: { type: 'string' },
    type: { type: 'string', enum: ['commercial', 'multifamily', 'industrial', 'institutional', 'subdivision', 'renovation', 'other'] },
    sqft: { type: 'number' }, units: { type: 'number' }, lots: { type: 'number' }, acres: { type: 'number' }, stories: { type: 'number' },
    step: { type: 'string', description: 'Rezoning, Site plan, PUD, Specific plan, Preliminary plat, Final plat, Subdivision, Variance, Conditional use, Design review, Annexation, Development plan' },
    status: { type: 'string', description: 'on agenda, public hearing, 1st reading, 2nd reading, 3rd reading, recommended, approved, approved with conditions, denied, deferred, withdrawn' },
    next_hearing: { type: 'string', description: 'YYYY-MM-DD only when the text states the next hearing / reading date' },
    summary: { type: 'string', description: 'one sentence: what is planned, from the text' } }, required: ['item', 'name', 'step', 'status'] } } }, required: ['projects'] } };
const AI_SYSTEM = 'You read public planning commission, board of zoning appeals, design review and city council agendas and minutes for a construction company looking for early leads. '
  + 'Record ONLY real construction / development projects going through approval: site plans, rezonings for a development, PUDs / specific plans, subdivisions and plats, variances or conditional uses for a building, design review, annexations for a development, major renovations or additions. '
  + 'Skip routine items (minutes, roll call, proclamations, budgets, appointments, text amendments, easements, grants, a single house, a fence or sign variance, a home occupation). '
  + 'Copy names, addresses, case numbers, people and companies exactly as written. Leave a field out when the text does not state it — never guess or invent. '
  + 'Sizes only when stated (square feet, units, lots, acres, stories). Use the item numbers shown in [n]. Answer with the record_projects tool.';
function aiPrompt(meta, items){
  const head = 'Jurisdiction: ' + s(meta.placeName) + ', ' + s(meta.st) + '\nBody: ' + s(meta.body) + '\nMeeting date: ' + s(meta.date) + '\nDocument: ' + s(meta.kind || 'agenda') + '\n\n';
  return head + items.map((t, i) => '[' + (i + 1) + '] ' + t).join('\n\n');
}
function fromAi(out, items, meta){
  const list = arr(obj(out).projects), found = [];
  list.forEach(x => {
    x = obj(x); const i = Math.round(+x.item) - 1; const src = items[i] || items.join(' ');
    const p = { name: clip(x.name, 120), address: clip(x.address, 140), parcel: clip(x.parcel, 40), caseNos: s(x.case_no) ? [clip(x.case_no, 40)] : [],
      applicant: clip(x.applicant, 80), owner: clip(x.owner, 80), developer: clip(x.developer, 80), engineer: clip(x.engineer, 80), architect: clip(x.architect, 80),
      type: x.type === 'other' ? '' : s(x.type), size: {}, desc: clip(s(x.summary) || src, 600), step: { step: clip(x.step, 40) || stepName(src), status: clip(x.status, 40) || statusOf(src, meta.kind) },
      nextHearing: /^\d{4}-\d{2}-\d{2}$/.test(s(x.next_hearing)) ? s(x.next_hearing) : '', ai: true, srcText: src };
    ['sqft', 'units', 'lots', 'acres', 'stories'].forEach(k => { if (isFinite(+x[k]) && +x[k] > 0) p.size[k] = +x[k]; });
    found.push(verifyFields(p, src));
  });
  return found.filter(p => p.name || p.address);
}
/* never invent: what is not in the source text goes */
function digits(t){ return s(t).replace(/[^0-9a-z]/gi, '').toLowerCase(); }
function verifyFields(p, src){
  const T = s(src).replace(/\s+/g, ' '), D = digits(T), L = low(T);
  if (p.address) { const n = (/^\d+/.exec(p.address) || [])[0]; const word = low(p.address.replace(/^\d[\d\s,&and-]*/, '').split(/\s+/)[0] || ''); if ((n && D.indexOf(n) < 0) || (word && L.indexOf(word) < 0)) p.address = ''; }
  if (p.parcel && D.indexOf(digits(p.parcel)) < 0) p.parcel = '';
  p.caseNos = arr(p.caseNos).filter(c => D.indexOf(digits(c)) >= 0);
  ['applicant', 'owner', 'developer', 'engineer', 'architect'].forEach(k => { const v = s(p[k]); if (v && L.indexOf(low(v.split(/[ ,]/)[0])) < 0) p[k] = ''; });
  Object.keys(obj(p.size)).forEach(k => { const v = p.size[k]; const forms = [String(v), Number(v).toLocaleString('en-US')]; if (!forms.some(f => T.indexOf(f) >= 0)) delete p.size[k]; });
  if (p.nextHearing) { const d = p.nextHearing.split('-'), md = [+d[1] + '/' + +d[2], ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+d[1] - 1]]; if (!md.some(x => T.indexOf(x) >= 0)) p.nextHearing = ''; }
  delete p.srcText;
  return p;
}

/* ── one project's keys: the same project seen again finds its record ── */
function normAddr(a){
  let x = low(a).replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\(unnumbered\)/, '').replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim();
  const ab = { street: 'st', road: 'rd', avenue: 'ave', boulevard: 'blvd', drive: 'dr', lane: 'ln', parkway: 'pkwy', highway: 'hwy', court: 'ct', circle: 'cir', place: 'pl', cove: 'cv', trail: 'trl', north: 'n', south: 's', east: 'e', west: 'w' };
  x = x.split(' ').map(w => ab[w] || w).join(' ');
  const m = /^(\d+)\b(.*)$/.exec(x); return m ? m[1] + ' ' + m[2].replace(/^(?:\s*(?:-|and|&)?\s*\d+\b(?!st|nd|rd|th))+/, '').replace(/^\s*(and|&)\s+/, '').trim() : x;
}
function normName(n){ return low(n).replace(/\b(the|a|an|phase \d+[a-z]?|section \d+|pud|subdivision|development|project|llc|inc)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function keysOf(p){
  const at = s(p.place) || low(p.city) + '-' + low(p.st), out = [];
  arr(p.caseNos).forEach(c => { const m = /^(?:SBC\s*)?(\d{3}\/\d{3}-\d{2}-\d{4})$/i.exec(s(c).trim()); if (m) out.push('sbc:' + m[1]); const g = /^GS#?\s*(\d{3})-\s*(\d{3})$/i.exec(s(c).trim()); if (g) out.push('msgs:' + g[1] + '-' + g[2]); });   /* PLANSCAN2: a State Building Commission number is one project statewide (agenda town ≠ bid-ad town) */
  arr(p.caseNos).forEach(c => { const k = low(c).replace(/^((?:19|20)\d{2}[a-z]{1,4}-\d{2,4}[a-z]{0,3}|\d{2,4}-\d{2,3}[a-z]{1,3})-\d{3}$/, '$1').replace(/[^a-z0-9]/g, ''); if (k.length >= 5) out.push('case:' + at + ':' + k); });   /* 2026SP-016-001 and -002 are one project */
  if (s(p.parcel)) out.push('parcel:' + at + ':' + low(p.parcel).replace(/[^a-z0-9]/g, ''));
  if (s(p.address) && !p.sharedAddr && !/unnumbered/i.test(p.address) && /^\d/.test(s(p.address))) out.push('addr:' + at + ':' + normAddr(p.address));
  const nn = normName(p.name); if ((nn.length >= 8 || (nn.length >= 5 && p.type === 'subdivision')) && !/^(commercial|multifamily|industrial|institutional|subdivision|renovation|rezoning|site plan|project)\b/.test(nn)) out.push('name:' + at + ':' + nn);
  return out;
}
function stepKey(st){ return [low(st.step), low(st.status), s(st.date).slice(0, 10), low(st.body)].join('|'); }
/* found (this run's projects, each with .step + meta) merged into the stored list → { list, added: [keys], updated: [keys] } (pure) */
function merge(stored, found, nowIso){
  const list = arr(stored).filter(x => x && x.key), idx = {}, added = [], updated = [];
  const calm = [];   /* NEARPLAN: from the first look at a source: on the list, not in the weekly notice */
  list.forEach(x => arr(x.keys).forEach(k => { idx[k] = x; }));
  found.forEach(f => {
    const ks = keysOf(f); if (!ks.length) return;
    let ex = null; for (const k of ks) { if (idx[k]) { ex = idx[k]; break; } }
    const step = Object.assign({ step: 'Review', status: 'on agenda' }, obj(f.step), { body: s(f.body), date: s(f.date).slice(0, 10), url: s(f.url), doc: s(f.docTitle), kind: s(f.kind) || 'agenda', seen: nowIso });
    if (!ex) {
      const n = { key: 'pl_' + sha(ks[0]).slice(0, 16), keys: ks, name: f.name, address: f.address, parcel: f.parcel, caseNos: arr(f.caseNos), place: f.place, placeName: f.placeName, county: s(f.county), st: f.st, metro: f.metro, mi: f.mi,
        lat: f.lat, lon: f.lon, type: f.type || '', size: obj(f.size), applicant: s(f.applicant), owner: s(f.owner), developer: s(f.developer), engineer: s(f.engineer), architect: s(f.architect), desc: s(f.desc),
        steps: [step], nextHearing: s(f.nextHearing), budget: +f.budget > 0 ? +f.budget : 0, origin: s(f.src), links: s(f.url) ? [{ url: s(f.url), label: clip((s(f.body) || 'Agenda') + ' ' + s(f.date).slice(0, 10), 80) }] : [], state: 'new', firstSeen: nowIso, updatedAt: nowIso, src: 'planscan' };
      lastStep(n); list.push(n); ks.forEach(k => { idx[k] = n; }); added.push(n.key); if (f.calm) calm.push(n.key); return;
    }
    let changed = false;
    ks.forEach(k => { if (ex.keys.indexOf(k) < 0) { ex.keys.push(k); idx[k] = ex; changed = true; } });
    ['name', 'address', 'parcel', 'applicant', 'owner', 'developer', 'engineer', 'architect', 'type', 'county'].forEach(k => { if (!s(ex[k]) && s(f[k])) { ex[k] = f[k]; changed = true; } });
    if (/^(commercial|multifamily|industrial|institutional|subdivision|renovation) (development|project)|^(rezoning|site plan|review)\b/i.test(s(ex.name)) && s(f.name) && !/^(commercial|multifamily|industrial|institutional|subdivision|renovation) (development|project)|^(rezoning|site plan|review)\b/i.test(s(f.name))) { ex.name = f.name; changed = true; }
    arr(f.caseNos).forEach(c => { if (ex.caseNos.indexOf(c) < 0) { ex.caseNos.push(c); changed = true; } });
    if (+f.budget > 0 && +f.budget !== +ex.budget) { ex.budget = +f.budget; changed = true; }   /* PLANSCAN2: the latest approved budget */
    Object.keys(obj(f.size)).forEach(k => { if (ex.size[k] == null) { ex.size[k] = f.size[k]; changed = true; } });
    if (s(f.url) && !arr(ex.links).some(l => l.url === f.url)) { ex.links = arr(ex.links).concat([{ url: f.url, label: clip((s(f.body) || 'Agenda') + ' ' + s(f.date).slice(0, 10), 80) }]).slice(-20); changed = true; }
    if (s(f.nextHearing) && s(f.nextHearing) !== s(ex.nextHearing)) { ex.nextHearing = f.nextHearing; changed = true; }
    const sk = stepKey(step);
    const same = arr(ex.steps).find(x => stepKey(x) === sk);
    const sameMeeting = arr(ex.steps).find(x => low(x.step) === low(step.step) && s(x.date) === step.date && low(x.body) === low(step.body));
    if (!same) {
      if (sameMeeting && step.kind === 'minutes' && sameMeeting.kind !== 'minutes') { Object.assign(sameMeeting, { status: step.status, kind: 'minutes', url: step.url || sameMeeting.url, seen: nowIso }); changed = true; }   /* the minutes tell how the agenda item ended */
      else if (sameMeeting) { /* the same meeting again (an amended agenda, or the minutes read twice): nothing new */ }
      else { ex.steps.push(step); changed = true; }
      ex.steps.sort((a, b) => s(a.date) < s(b.date) ? -1 : s(a.date) > s(b.date) ? 1 : 0); ex.steps = ex.steps.slice(-30);
    }
    if (changed) { ex.updatedAt = nowIso; lastStep(ex); if (added.indexOf(ex.key) < 0 && updated.indexOf(ex.key) < 0) updated.push(ex.key); }
  });
  return { list: trim(list), added, updated, calm };
}
function lastStep(p){ const st = arr(p.steps)[arr(p.steps).length - 1]; p.lastStep = st ? st.step + ' – ' + st.status + (st.date ? ' ' + st.date : '') : ''; const today = new Date().toISOString().slice(0, 10); const fut = arr(p.steps).filter(x => s(x.date) >= today).map(x => x.date).sort()[0]; if (fut && (!p.nextHearing || p.nextHearing < today)) p.nextHearing = fut; return p; }
/* the cap: archived and made-lead projects are never dropped; the oldest untouched new ones go first */
function trim(list){
  if (list.length <= KEEP) return list;
  const keep = list.filter(x => x.state !== 'new'), fresh = list.filter(x => x.state === 'new').sort((a, b) => s(b.updatedAt).localeCompare(s(a.updatedAt)));
  return keep.concat(fresh.slice(0, Math.max(0, KEEP - keep.length)));
}

/* ── what the CRM lists ── */
function sizeLine(z){ z = obj(z); return [z.sqft ? Math.round(z.sqft).toLocaleString('en-US') + ' sq ft' : '', z.units ? z.units + ' units' : '', z.lots ? z.lots + ' lots' : '', z.acres ? z.acres + ' acres' : '', z.stories ? z.stories + ' stories' : ''].filter(Boolean).join(' · '); }
function weekId(ms){ const d = new Date(ms); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); }

/* PLANSCAN2 (owner 12/10): Mississippi and Arkansas next to Memphis are read first every week, in this order */
const PRIORITY = ['tn-bartlett', 'tn-co-tipton-county', 'tn-co-fayette-county', 'tn-covington', 'tn-munford', 'tn-rossville', 'tn-lakeland', 'tn-millington',   /* NEARPLAN: owner 12/27: Bartlett, Tipton and Fayette first */
  'ms-co-desoto-county', 'ms-southaven', 'ms-olive-branch', 'ms-horn-lake', 'ms-hernando', 'ms-walls', 'ms-co-tunica-county', 'ms-tunica', 'ms-co-marshall-county', 'ms-holly-springs',
  'ms-co-tate-county', 'ms-senatobia', 'ms-co-panola-county', 'ms-batesville', 'ms-oxford', 'ms-co-lafayette-county', 'ms-tupelo', 'ar-west-memphis', 'ar-marion', 'ar-co-crittenden-county', 'ar-earle',
  'ar-forrest-city', 'ar-co-st-francis-county', 'ar-wynne', 'ar-jonesboro', 'ar-co-craighead-county', 'ar-blytheville', 'ar-co-mississippi-county', 'ar-osceola', 'ar-paragould', 'ar-helena-west-helena'];
module.exports = { PRIORITY, casesOf, K, KEEP, CACHE_KEEP, RADIUS, PLATFORMS, READ, places, builtInSources, miles, nearestMetro, coverage, bodyRelevant, candidate, isRoutine, heuristic, splitItems, sizeOf, typeOf, stepName, statusOf,
  addrOf, AI_TOOL, AI_SYSTEM, aiPrompt, fromAi, verifyFields, keysOf, normAddr, merge, trim, lastStep, sizeLine, weekId, sha, s, low, arr, obj, clip,
  _reset(){ PLACES = null; SRC = null; } };
