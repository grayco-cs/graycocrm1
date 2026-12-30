/* __GC_PATCH_WARRANTY__ — 🛡 WARRANTIES, ONE PER JOB TYPE (owner 12/9): "Make sure each type of job has different warranties and
   language" · "Replace the warranty documents I have with these ones."
   ONE WARRANTY PAPER, the template picked from the job's type (staff can change the type on the job: job.warrantyType):
     commercial (owner direct) · gc_sub (GrayCo as a subcontractor to a GC) · new_construction (new build / build-out) · residential
     (remodel) · service (service / repair) · insurance (insurance restoration rebuild) · mitigation (water / fire / storm) ·
     environmental (mold / asbestos / lead) · roofing · painting · drywall (drywall / ceilings) · general (type not known).
   Every one carries the same core terms (paid in full first, the general exclusions — always "Acts of God and natural events are
   not covered …" (owner 12/9) —, repair-or-replace at GrayCo's option with no
   consequential damages and liability capped at what was paid for the warranted work, written notice + access before repair, no
   back-charges without notice and a chance to cure, not transferable, void if unpaid, the law of the job's state) plus its own
   wording, coverage and type-specific exclusions. "Work covered" lists the job's scope lines in WORDS ONLY (from the job's estimate /
   scope — never a price); anything not listed is not covered. Manufacturer warranties are listed separately (passed through, not
   extended).
   TERM: the contract's warranty term when the CRM has it (job.warrantyTerm — set in 👁 Type, term & preview, from the contract /
   subcontract / specs — or a warranty field on the job); else the template's standing term: 1 year of workmanship from Substantial
   Completion (roofing and insurance restoration: the 5 years GrayCo's own contract states, on GrayCo's contract only — never on a GC's
   subcontract). The staff preview shows where the term came from; the customer's paper shows only the term.
   TEMPLATES: Owners / admins edit each type (and the core terms) in ✏️ Warranty templates — gc_kv gc_warranty_tpls. Every save
   archives the version it replaces (Old versions — never purged). "Template — have your attorney review before relying on it" shows
   in the editor only, never on the customer's paper.
   REPLACES the old warranty papers everywhere the CRM makes or offers one: 📚 Documents' three old generators (Residential 1 yr /
   Roofing & Insurance 5 yr / Commercial 1 yr — now "Old versions", marked ARCHIVED), the built-in library paper gcb_warranty, the
   automations' warranty certificate (patch AUT3 — still waits behind the automation pause), 📦 Closeout. An uploaded / Office
   warranty template in 📚 Documents is shown under "Old versions" (superseded, nothing deleted). Warranty PDFs already on past jobs
   are left exactly as issued.
   API: window._gcWarranty = { TYPES, pick(p), typeLabel(k), model(p, o), body(m), html(p), legacyOf(p), pdfInto(P, m), open(pid),
     editor(), ready(), supersede(entry), scope(p), term(p, k) } */
(function(W){
'use strict';
if (W.__GC_PATCH_WARRANTY__) return; W.__GC_PATCH_WARRANTY__ = true;
var D = W.document, KEY = 'gc_warranty_tpls';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function isObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC WARRANTY]', e && e.message || e); } catch (x) {} }
function me(){ try { return JSON.parse(localStorage.getItem('grayco_user') || '{}') || {}; } catch (e) { return {}; } }
function canEdit(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var u = me(); return /admin|owner/i.test(s(u.role) + ' ' + s(u.profile));
}
function proj(pid){ pid = s(pid); if (!pid) return null; var p = null; try { if (W._gcAut && W._gcAut.proj) p = W._gcAut.proj(pid); } catch (e) {} return p || arr((W._crm || {}).projects).filter(function(x){ return x && s(x.id) === pid; })[0] || null; }
function sb(k){ try { return Promise.resolve(W._ehSb ? W._ehSb(k) : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function put(k, v){ var f = W._supaUpsertNow || W._supaUpsert; if (!f) return Promise.reject(new Error('Not connected to the cloud — try again in a moment.')); return Promise.resolve(f(k, v)); }

/* ── the core terms (every type) ── */
var ACTS = 'Acts of God and natural events are not covered, including but not limited to storms, wind, hail, lightning, tornado, hurricane, flood, earthquake, fire not caused by GrayCo, and other events beyond GrayCo\'s control.';   /* owner 12/9: "Acts of god are not covered" — on every type, always */
var CORE = {
  paid: 'This warranty takes effect only after GrayCo has been paid in full for the work, including all approved change orders and any retainage. If GrayCo is not paid in full, this warranty is void.',
  excl: [
    'Misuse, abuse or neglect.',
    'Damage caused by the owner, occupants, other trades or any third party.',
    'Building settlement or structural movement.',
    'Moisture, leaks or water coming from work done by others or from building conditions.',
    ACTS,
    'Normal wear and tear, and cosmetic changes that come with age and use.',
    'Materials supplied by the owner or others.',
    'Work altered, added to or repaired by anyone other than GrayCo.',
    'Failure to maintain the work as the operation and maintenance (O&M) or care instructions call for.',
    'Conditions that existed before GrayCo started work.'],
  remedy: 'If GrayCo confirms a covered defect, GrayCo will repair or replace the defective work, at GrayCo\'s option. That is the only remedy under this warranty. GrayCo is not liable for consequential, incidental or indirect damages, or for lost profits or loss of use. GrayCo\'s total liability under this warranty is limited to the amount paid to GrayCo for the warranted work.',
  notice: 'To make a claim, give GrayCo written notice of the claimed defect within the warranty period and reasonably soon after it is discovered, and give GrayCo reasonable access to inspect it before any repair is made. GrayCo is not responsible for back-charges or for work by others to correct a claimed defect unless GrayCo first received written notice and a reasonable chance to correct it.',
  other: 'This warranty is not transferable unless GrayCo agrees in writing. It is void if the work is not paid for. It is governed by the laws of {state}.',
  scopeRule: 'This warranty covers only the work listed below. Anything not listed is not covered.',
  mfg: 'Manufacturer warranties on materials and equipment are separate. GrayCo passes them through to you as the manufacturer issues them and does not extend or add to them.'
};
/* ── one template per job type ── */
var T = {
  commercial: { label: 'Commercial (owner direct)', title: 'COMMERCIAL WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants to the Owner that the work GrayCo performed on this project under its contract is free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Defects in GrayCo\'s workmanship and in the installation of materials GrayCo furnished, within the work listed under Work covered.',
    excl: ['Damage from tenant operations, tenant improvements or changes to the building\'s use.', 'Design, engineering or specifications furnished by the Owner or the Owner\'s design team.', 'Defects in work by other contractors, or in the coordination between their work and GrayCo\'s.'],
    notes: ['Notices go to GrayCo at the address on this certificate and must name the project and the PO numbers shown above.'] },
  gc_sub: { label: 'Subcontract to a GC', title: 'SUBCONTRACTOR\'S WORKMANSHIP WARRANTY', months: 12, sub: true,
    intro: 'GrayCo, as subcontractor, warrants to the General Contractor named above that GrayCo\'s own scope of work on this project is free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion of GrayCo\'s scope.',
    covers: 'Defects in workmanship within GrayCo\'s scope only, as listed under Work covered. GrayCo flows down to the General Contractor only the warranty obligations its subcontract requires for that scope, and no more.',
    excl: ['Work by the General Contractor or other trades, and defects arising from coordination between trades.', 'Design, means or methods directed by the General Contractor, the Owner or the design team.', 'Damage caused after GrayCo\'s scope was turned over, including by other trades working on or around it.'],
    notes: ['This warranty runs to the General Contractor. Any warranty to the Owner runs through the General Contractor under the subcontract; this paper does not create a separate warranty to the Owner.'] },
  new_construction: { label: 'New construction / build-out', title: 'NEW CONSTRUCTION & BUILD-OUT WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants that the new construction or build-out work GrayCo performed under its contract is free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Defects in workmanship and in the installation of materials GrayCo furnished, within the work listed under Work covered.',
    excl: ['Minor drywall cracks, nail pops and gaps from normal drying and seasoning of new framing and materials in the first year.', 'Soil movement, grading or drainage changed by others after completion.', 'Utility service, site work or systems installed by others.'],
    notes: [] },
  residential: { label: 'Residential remodel', title: 'HOME REMODEL WORKMANSHIP WARRANTY', months: 12,
    intro: 'Thank you for choosing GrayCo. We stand behind our work: GrayCo warrants that the work we did in your home is free from defects in workmanship for the warranty term stated below, starting on the date the work was substantially complete.',
    covers: 'Problems caused by how GrayCo did the work or installed the materials GrayCo supplied, within the work listed under Work covered.',
    excl: ['Small differences in color, sheen, texture or grain between new and existing finishes, or between material lots.', 'Hairline and settling cracks in drywall, plaster, grout or caulk.', 'Problems from not doing the normal home upkeep in your care instructions (for example re-caulking, cleaning and ventilating wet areas).'],
    notes: ['Keep this certificate with your home records. If you are not sure whether something is covered, call us — we will look at it with you.'] },
  service: { label: 'Service / repair', title: 'SERVICE & REPAIR WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants that the specific repair GrayCo performed is free from defects in workmanship for the warranty term stated below, starting on the date the repair was completed.',
    covers: 'The repair itself, as listed under Work covered — not the rest of the system, fixture or building it is part of.',
    excl: ['Other parts of the same system or building that GrayCo did not repair, and their age or condition.', 'Temporary or emergency repairs that were described to you as temporary.', 'A repair you chose against GrayCo\'s recommended fix.'],
    notes: [] },
  insurance: { label: 'Insurance restoration', title: 'RESTORATION WORKMANSHIP WARRANTY', months: 60, std: 'GrayCo\'s contract: 5 years on insurance restoration work',
    intro: 'GrayCo warrants that the restoration repairs GrayCo performed after your loss are free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'GrayCo\'s own repair work, as listed under Work covered.',
    excl: ['Damage from the original loss that was not part of GrayCo\'s repair scope, and conditions that existed before the loss.', 'Hidden or concealed damage that was not found or not repaired as part of GrayCo\'s scope.', 'Items your insurance carrier did not approve and GrayCo was not hired to do.', 'A new loss or event after completion.'],
    notes: ['Your insurance company and adjuster are not parties to this warranty. It is between you and GrayCo, and it does not change your insurance policy or claim.'] },
  mitigation: { label: 'Mitigation (water / fire / storm)', title: 'MITIGATION SERVICES WARRANTY', months: 12,
    intro: 'GrayCo warrants that its mitigation services (such as water extraction, drying, demolition of affected materials, cleaning and board-up) were performed in a workmanlike manner, as recorded in GrayCo\'s job file, for the warranty term stated below.',
    covers: 'The mitigation work as it was performed and documented by GrayCo\'s drying logs and moisture readings on the day work was completed, following the industry drying standards GrayCo applied, within the work listed under Work covered.',
    excl: ['Any later return of water, moisture, humidity or microbial growth, including from a new water event, humidity or ventilation conditions, or a source that has not been repaired.', 'Areas or materials outside GrayCo\'s mitigation scope, and hidden areas GrayCo was not given access to.', 'Rebuild and repair work, which is covered (if GrayCo does it) by a separate restoration warranty.'],
    notes: ['GrayCo does not warrant that the property will stay dry, or that it is or will stay free of mold or other microbial growth, after the work is completed. The readings in the job file show the conditions on the completion date only.', 'GrayCo recommends that the source of the water be repaired promptly, and a follow-up moisture check or inspection if you notice odors, staining or dampness.'] },
  environmental: { label: 'Environmental (mold / asbestos / lead)', title: 'ENVIRONMENTAL SERVICES WARRANTY', months: 12,
    intro: 'GrayCo warrants that the environmental work it performed was done according to the scope of work for this project and the applicable work practices, as shown by the clearance or post-work results on the clearance date stated below.',
    covers: 'The work performed under the scope, as listed under Work covered, and the condition documented by the clearance or post-work results on the clearance date.',
    excl: ['Areas, materials or systems not included in the scope of work.', 'Contamination or growth that occurs after the clearance date, including from new moisture, new materials or activities by others.', 'Hazardous materials hidden in areas that were not part of the scope or were not accessible.'],
    notes: ['The regulatory paperwork and the clearance / air-test results for this project are attached or available from GrayCo on request. This warranty does not cover any condition outside what those results document.'] },
  roofing: { label: 'Roofing', title: 'ROOFING WORKMANSHIP WARRANTY', months: 60, std: 'GrayCo\'s contract: 5 years on roofing work',
    intro: 'GrayCo warrants that the roofing work it installed is free from defects in workmanship (installation) for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Leaks and failures caused by GrayCo\'s installation, within the work listed under Work covered. The roofing system\'s materials are covered by the manufacturer\'s own warranty, not by GrayCo.',
    excl: ['Storm, hail, and wind above the speeds the roofing system is rated for.', 'Foot traffic on the roof, and rooftop equipment, penetrations or work installed by others.', 'Ponding water caused by the roof structure or deck, or drainage not in GrayCo\'s scope.', 'Ice damming, and damage from trees, debris or animals.'],
    notes: [] },
  painting: { label: 'Painting', title: 'PAINTING WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants that the painting work it performed is free from defects in workmanship (such as peeling or blistering from improper surface preparation or application) for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Paint failure caused by GrayCo\'s preparation or application, within the work listed under Work covered.',
    excl: ['Failure of the surface underneath the paint (the substrate), including rot, rust, efflorescence or loose existing coatings.', 'Moisture coming through or behind the painted surface.', 'Cracking from building movement.', 'Differences in color or sheen at touch-ups, and fading or chalking from sun and weather.'],
    notes: [] },
  drywall: { label: 'Drywall / ceilings', title: 'DRYWALL & CEILINGS WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants that the drywall, finishing and ceiling work it performed is free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Defects in hanging, finishing and installation by GrayCo, within the work listed under Work covered.',
    excl: ['Failure of the framing, grid supports or structure the work is attached to.', 'Moisture, leaks or humidity damage (including sagging ceiling tile).', 'Cracks and nail pops from building movement or settlement.', 'Differences in texture, color or sheen at touch-ups and repairs.', 'Ceiling tiles or panels damaged by others working above the ceiling.'],
    notes: [] },
  general: { label: 'General (type not known)', title: 'WORKMANSHIP WARRANTY', months: 12,
    intro: 'GrayCo warrants that the work it performed on this project is free from defects in workmanship for the warranty term stated below, starting on the date of Substantial Completion.',
    covers: 'Defects in GrayCo\'s workmanship and in the installation of materials GrayCo furnished, within the work listed under Work covered.',
    excl: [], notes: [] }
};
var ORDER = ['commercial', 'gc_sub', 'new_construction', 'residential', 'service', 'insurance', 'mitigation', 'environmental', 'roofing', 'painting', 'drywall', 'general'];
var BUILTIN = JSON.parse(JSON.stringify({ T: T, CORE: CORE }));

/* ── the owner's edited templates (gc_kv gc_warranty_tpls = { types: { k: {...} }, core: {...}, old: [ { at, by, k, tpl } ] }) ── */
var CUS = null, LOADING = null;
function ready(force){
  if (CUS && !force) return Promise.resolve(CUS);
  if (LOADING && !force) return LOADING;
  LOADING = sb(KEY).then(function(v){ CUS = isObj(v) ? v : { types: {}, core: {}, old: [] }; CUS.types = isObj(CUS.types) ? CUS.types : {}; CUS.core = isObj(CUS.core) ? CUS.core : {}; CUS.old = arr(CUS.old); LOADING = null; return CUS; }, function(){ LOADING = null; return CUS || { types: {}, core: {}, old: [] }; });
  return LOADING;
}
function tpl(k){ var b = T[k] || T.general, c = CUS && CUS.types[k]; return c ? Object.assign({}, b, c, { label: b.label }) : b; }
function core(){ return CUS && CUS.core && Object.keys(CUS.core).length ? Object.assign({}, CORE, CUS.core) : CORE; }

/* ── which template: staff's pick on the job, else from the job's company / type / trade ── */
function co(p){ try { return W._gcCo && W._gcCo.ofJob ? s(W._gcCo.ofJob(p)) : s(p.companyId); } catch (e) { return s(p && p.companyId); } }
function typeText(p){ return low([p.type, p.jobType, p.projectType, p.category, p.trade, arr(p.trades).join(' '), p.workType].join(' ')); }
function isGcSub(p){ return p.gcJob === true || p.isSub === true || /^sub/i.test(s(p.contractRole || p.role)) || !!s(p.gcName || p.generalContractor) || arr(p.gcContacts).length > 0 || /\bgc\b|sub ?contract|sub to|for a gc|general contractor/.test(typeText(p)); }
function pick(p){
  p = p || {};
  if (T[s(p.warrantyType)]) return s(p.warrantyType);
  var c = co(p), t = typeText(p);
  if (c === 'mitigation' || /mitig|water damage|fire damage|smoke|dry-?out|board-?up|sewage|tarp/.test(t)) return 'mitigation';
  if (c === 'environmental' || /environment|asbestos|abatement|mold|lead paint|\blead\b|air quality/.test(t)) return 'environmental';
  if (isGcSub(p)) return 'gc_sub';
  if (/roof|shingle/.test(t)) return 'roofing';
  if (p.isInsurance === true || /insurance|claim|restoration/.test(t)) return 'insurance';
  if (/paint/.test(t)) return 'painting';
  if (/drywall|ceiling|acoustic|sheetrock/.test(t)) return 'drywall';
  if (/new construction|new home|new build|container home|build-?out|ground.?up|addition/.test(t)) return 'new_construction';
  if (/service|repair|handyman|warranty call/.test(t)) return 'service';
  if (/commercial|industrial|retail|office|tenant/.test(t) || p.isCommercial === true) return 'commercial';
  if (/resid|remodel|reno|kitchen|bath|interior|exterior|deck|porch|home/.test(t)) return 'residential';
  return 'general';
}
function typeLabel(k){ return (T[k] || T.general).label; }

/* ── the warranty term: the contract's (when the CRM has it) → the template's standing term ── */
function parseMonths(v){
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v > 0 ? v : 0;
  if (isObj(v)) return +v.months > 0 ? +v.months : +v.years > 0 ? +v.years * 12 : parseMonths(v.text || v.term);
  var t = low(v), WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18, 'twenty-four': 24 };
  var m = /(\d+(?:\.\d+)?)\s*(?:\(\s*\d+\s*\)\s*)?(year|yr|month|mo)/.exec(t) || /\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|twenty-four)\b\s*(?:\(\s*\d+\s*\)\s*)?(year|yr|month|mo)/.exec(t);
  if (!m) return 0;
  var n = WORD[m[1]] || parseFloat(m[1]); return /^y/.test(m[2]) ? n * 12 : n;
}
function term(p, k){
  p = p || {}; k = k || pick(p);
  var src = [['warrantyTerm', p.warrantyTerm], ['contractWarranty', p.contractWarranty], ['warrantyMonths', +p.warrantyMonths > 0 ? +p.warrantyMonths : null], ['warrantyYears', +p.warrantyYears > 0 ? +p.warrantyYears * 12 : null], ['specWarranty', p.specWarranty]];
  for (var i = 0; i < src.length; i++) { var mo = parseMonths(src[i][1]); if (mo > 0) { var note = isObj(src[i][1]) ? s(src[i][1].note || src[i][1].source) : ''; return { months: mo, source: 'contract', note: 'from contract' + (note ? ' — ' + note : ''), label: monthsLabel(mo) }; } }
  var t0 = tpl(k);
  if (t0.std && t0.months > 12 && k !== 'gc_sub' && !isGcSub(p)) return { months: t0.months, source: 'standard', note: 'job has no contract term — ' + t0.std, label: monthsLabel(t0.months) };
  return { months: 12, source: 'fallback', note: 'contract silent — 1 year', label: monthsLabel(12) };
}
/* ── the contract reader (patch CONTRACTAMT reads the job's signed papers): the warranty term the contract states, word for word ──
   A sentence about GrayCo's / the contractor's warranty (or the correction period) with ONE stated length → { months, quote, from }.
   Nothing when the contract does not state one, when the sentence is only about a manufacturer's warranty, or when one sentence
   gives two different lengths (e.g. "1 year … 5 years for roofing") — the job's own rule applies then. Never a guess. */
var DUR = /\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty-four|thirty-six)\s*(?:\(\s*\d{1,3}\s*\)\s*)?[- ]?(years?|yrs?|months?|mos?)\b/gi;
function fromText(text){
  var T = String(text || '').replace(/\s+/g, ' ');
  if (!T) return null;
  var sents = T.replace(/([.;])\s+(?=[A-Z0-9(])/g, '$1\n').split('\n'), best = null;
  for (var i = 0; i < sents.length; i++) {
    var x = sents[i];
    if (!/\bwarrant(y|ies|s|ed)?\b|\bguarant(ee|ees|y)\b|correction period|correct (any )?(defective|nonconforming)|call-?backs?/i.test(x)) continue;
    if (/manufactur|\bmfr\b|\bmfg\b/i.test(x) && !/workmanship|contractor|subcontractor|grayco|installer|labor/i.test(x)) continue;
    if (/\b(lien|payment|invoice|insurance policy|retainage|interest|late charge|days? (after|of) (receipt|invoice))\b/i.test(x) && !/workmanship|defect/i.test(x)) continue;
    var L = [], m; DUR.lastIndex = 0;
    while ((m = DUR.exec(x))) { var mo = parseMonths(m[0]); if (mo > 0 && mo <= 240) L.push(mo); }
    var uniq = L.filter(function(v, k){ return L.indexOf(v) === k; });
    if (uniq.length !== 1) continue;
    var fr = /\b(?:from|after|following|commencing (?:on|upon)|beginning (?:on|upon)?|starting (?:on|upon)?)\s+(?:the\s+)?(?:date\s+of\s+)?((?:final\s+|substantial\s+)?(?:completion|acceptance|final acceptance|substantial completion|occupancy|certificate of occupancy|installation|final payment)(?:\s+of\s+(?:the\s+)?(?:work|project|subcontract(?:or's)? work|its work))?)/i.exec(x);
    best = { months: uniq[0], quote: x.trim().slice(0, 220), from: fr ? fr[1].trim() : '' };
    break;
  }
  return best;
}
/* a read contract → the job's warranty term, unless a person set one (their change stays) */
function termFor(pid, text, file){   /* the warrantyTerm value to write, or null (none stated / a person's own entry / already this one) */
  var r = fromText(text); if (!r) return null;
  var p = proj(pid); if (!p) return null;
  var cur = isObj(p.warrantyTerm) ? p.warrantyTerm : null;
  if (cur && +cur.months > 0 && s(cur.src) !== 'contract-reader') return null;   /* staff's own entry wins */
  if (cur && +cur.months === r.months && s(cur.file) === s(file).slice(0, 120)) return null;
  var note = (r.from ? r.from + ' — ' : '') + (s(file) ? s(file).slice(0, 60) : 'contract');
  return { months: r.months, note: note, quote: r.quote, file: s(file).slice(0, 120), src: 'contract-reader', at: new Date().toISOString() };
}
function applyRead(pid, text, file){
  var v = termFor(pid, text, file); if (!v) return Promise.resolve(null);
  return patchJob(pid, { warrantyTerm: v }, 'warranty term read from the contract').then(function(){ return v; }, function(){ return null; });
}
function monthsLabel(mo){ if (mo % 12 === 0) { var y = mo / 12; return (['', 'One (1) year', 'Two (2) years', 'Three (3) years', 'Four (4) years', 'Five (5) years'][y] || y + ' years'); } return mo + ' months'; }
function startOf(p){ return s(p.substantialCompletion || p.substantialCompletionDate || p.substantialAt || p.completedAt || p.completionDate || p._completedAt).slice(0, 10); }
function addMonths(d, mo){ if (!/^\d{4}-\d\d-\d\d$/.test(d)) return ''; var x = new Date(d + 'T12:00:00'); x.setMonth(x.getMonth() + Math.round(mo)); return x.toISOString().slice(0, 10); }
function nice(d){ if (!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return d; } }
function stateOf(p){
  var t = s(p.state) + ' ' + s(p.address) + ' ' + s(p.city);
  if (/\b(TN|Tenn\.?|Tennessee)\b/.test(t)) return 'the State of Tennessee';
  if (/\b(MS|Miss\.?|Mississippi)\b/.test(t)) return 'the State of Mississippi';
  if (/\b(AR|Ark\.?|Arkansas)\b/.test(t)) return 'the State of Arkansas';
  return 'the state where the work is located';
}

/* ── Work covered: the job's scope in words (never a price) ── */
function noMoney(t){ return s(t).replace(/\$\s?[\d,]+(?:\.\d+)?/g, '').replace(/\b(?:USD|usd)\s?[\d,.]+/g, '').replace(/@\s*[\d,.]+(\s*\/\s*\w+)?/g, '').replace(/\b(?:price|cost|total|amount|rate)\s*[:=]?\s*[\d,.]+/gi, '').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/^[\s\-–—•·:;,]+|[\s\-–—•·:;,]+$/g, '').trim(); }
function estOf(p){
  var es = arr((W._crm || {}).estimates); if (!es.length) es = arr(W._gcEstimatesState);
  return estIn(es, p) || estIn(ESTS, p);   /* patch TRUETICK */
}
function estIn(es, p){
  var id = s(p.estId || p.estimateId);
  return (id && es.filter(function(e){ return s(e.id) === id; })[0]) || es.filter(function(e){ return s(e.pid || e.projectId) === s(p.id); }).slice(-1)[0] || null;
}
function scope(p){
  p = p || {};
  var out = [], seen = {};
  function add(t){ t = noMoney(t); if (!t || t.length < 3 || /^[\d\s.,%x×]+$/.test(t)) return; t = t.length > 140 ? t.slice(0, 137) + '…' : t; var k = low(t); if (seen[k]) return; seen[k] = 1; out.push(t); }
  arr(p.warrantyScope).forEach(add);
  if (!out.length) {
    var e = estOf(p), lines = [];
    if (e) { try { lines = W._gcNormalizeEstLines ? arr(W._gcNormalizeEstLines(e)) : []; } catch (x) { lines = []; }
      if (!lines.length) lines = arr(e.lines || e.lineItems || e.items || e.labor || e.mats); }
    var byCat = {}, cats = [];
    lines.forEach(function(l){ if (!l) return; var c = noMoney(l.cat || l.trade || l.section || l.category), d = noMoney(l.desc || l.description || l.name || l.label); if (!d && !c) return; var k = c || ''; if (!byCat[k]) { byCat[k] = []; cats.push(k); } if (d && byCat[k].indexOf(d) < 0) byCat[k].push(d); });
    cats.forEach(function(c){ var L = byCat[c]; if (!L.length) { add(c); return; } add((c ? c + ': ' : '') + L.slice(0, 6).join('; ') + (L.length > 6 ? '; and related ' + low(c || 'items') : '')); });
  }
  if (!out.length) s(p.scope || p.scopeOfWork).split(/\n+|•|;\s+/).forEach(add);
  return out.slice(0, 30);
}
/* manufacturer warranties on file (names only): the job's papers (patch FIELDDOCS' list, read once per job before a paper is made) */
var PAPERS = {};
/* patch TRUETICK: the estimates load after the page; a warranty waits for them (20 s at most), else "Work covered" has no lines */
var ESTS = [];
function estReady(pid){
  var H = W._gcHeavy, first = null;
  try { if (H && !H.loaded()) first = Promise.race([H.load('warranty'), new Promise(function(r){ setTimeout(r, 20000); })]); } catch (e) {}
  return Promise.resolve(first).then(function(){
    var p = arr((W._crm || {}).projects).filter(function(x){ return x && s(x.id) === pid; })[0] || { id: pid };
    if (estOf(p) || typeof W.idbGet !== 'function') return;
    return Promise.resolve(W.idbGet('estimates')).then(function(v){ if (typeof v === 'string') v = JSON.parse(v); ESTS = arr(v); });
  }).then(null, function(){});
}
function prefetch(pid){ pid = s(pid); return pid ? Promise.all([papersOf(pid), estReady(pid)]).then(function(r){ return r[0]; }) : Promise.resolve([]); }
function papersOf(pid){
  pid = s(pid); var F = W._gcFieldDocs; if (!pid || !F || typeof F.items !== 'function') return Promise.resolve([]);
  return Promise.resolve(F.items(pid)).then(function(L){ PAPERS[pid] = arr(L).map(function(x){ return s(x && (x.name || x.t)); }).filter(Boolean); return PAPERS[pid]; }, function(){ return []; });
}
function mfg(p){
  var out = [], seen = {};
  function add(t){ t = noMoney(t); var k = low(t); if (!t || seen[k]) return; seen[k] = 1; out.push(t); }
  arr(p.mfgWarranties || p.manufacturerWarranties).forEach(function(x){ add(isObj(x) ? [x.product || x.name, x.maker || x.manufacturer, x.term].filter(Boolean).join(' — ') : x); });
  var jd = arr((W._crm || {}).projectDocs).filter(function(d){ return d && d.deleted !== true && s(d.projectId || d.pid) === s(p.id) && p.id; });
  [].concat(arr(p.files), arr(p.documents), arr(p.docs), arr(p.closeoutDocs), jd, arr(PAPERS[s(p.id)])).forEach(function(d){ var n = s(isObj(d) ? d.name || d.title || d.fileName : d); if (/manufactur|\bmfg\b|system warranty|shingle warranty|product warranty|\bnoa\b/i.test(n) && !/grayco|workmanship/i.test(n)) add(n.replace(/\.(pdf|png|jpe?g|docx?)$/i, '')); });
  return out.slice(0, 15);
}

/* ── the paper ── */
function model(p, o){
  p = p || {}; o = o || {};
  var k = o.type && T[o.type] ? o.type : pick(p), t0 = tpl(k), c = core(), tm = term(p, k), st = startOf(p);
  var po = null; try { po = W._gcTheirPo ? W._gcTheirPo(p) : null; } catch (e) {}
  var gc = s(p.gcName || p.generalContractor || p.gcCompany || (k === 'gc_sub' ? p.client : '')), owner = s(p.ownerName || p.owner || p.propertyOwner || (k === 'gc_sub' ? '' : p.client));
  return { k: k, label: t0.label, title: t0.title, intro: t0.intro, covers: t0.covers, typeExcl: arr(t0.excl), notes: arr(t0.notes), core: c, term: tm, start: st, end: st ? addMonths(st, tm.months) : '',
    state: stateOf(p), scope: scope(p), mfg: mfg(p), job: { name: s(p.name), address: s(p.address), client: s(p.client), gc: gc, owner: owner, ourPo: s(po ? po.our : p.autoPO), theirPo: s(po && po.po), theirJob: s(po && po.job) },
    commercial: k === 'commercial' || k === 'gc_sub' || k === 'new_construction' && !!(gc || (po && po.po)), blank: !p.id };
}
/* the exclusions: the core list + the type's own; the Acts of God exclusion is always there (even if a template edit dropped it) */
function exclList(m){ var L = arr(m.core.excl).concat(m.typeExcl); if (!L.some(function(x){ return /acts of god/i.test(x); })) L.unshift(ACTS); return L; }
function blank(v){ return esc(v) || '<span style="color:#888">______________________</span>'; }
function body(m){
  var J = m.job, H = '<div data-gc-warranty="' + esc(m.k) + '" style="font:10.5pt/1.5 Arial,Helvetica,sans-serif;color:#111">';
  var sec = function(t){ return '<div style="margin:14px 0 4px;font-weight:700;font-size:10.5pt;border-bottom:1.5px solid #4b5563;padding-bottom:2px;text-transform:uppercase;letter-spacing:.3px">' + esc(t) + '</div>'; };
  var p = function(t){ return '<p style="margin:4px 0">' + esc(t) + '</p>'; };
  var ul = function(L){ return '<ul style="margin:4px 0 4px 18px;padding:0">' + L.map(function(x){ return '<li style="margin:1px 0">' + esc(x) + '</li>'; }).join('') + '</ul>'; };
  var row = function(a, b){ return '<tr><td style="width:32%;padding:3px 8px;border:1px solid #d1d5db;background:#f3f4f6;font-weight:700">' + esc(a) + '</td><td style="padding:3px 8px;border:1px solid #d1d5db">' + b + '</td></tr>'; };
  H += '<table style="width:100%;border-collapse:collapse;font-size:10pt;margin:6px 0 8px">' +
    row('Project', blank(J.name)) + row('Address', blank(J.address)) +
    (m.k === 'gc_sub' ? row('General Contractor', blank(J.gc || J.client)) + (J.owner ? row('Owner', esc(J.owner)) : '') :
      m.commercial ? row('Owner', blank(J.owner || J.client)) + (J.gc ? row('General Contractor', esc(J.gc)) : '') : row('Customer', blank(J.client))) +
    row(m.commercial || J.theirPo ? 'PO numbers' : 'GrayCo job #', esc([J.ourPo ? 'Our PO: ' + J.ourPo : '', J.theirPo ? 'Their PO: ' + J.theirPo : '', J.theirJob ? 'Their job #: ' + J.theirJob : ''].filter(Boolean).join(' · ')) || blank('')) +
    row('Warranty term', esc(m.term.label) + ' from ' + (m.k === 'gc_sub' ? 'Substantial Completion of GrayCo\'s scope' : 'Substantial Completion')) +
    row(m.k === 'environmental' ? 'Clearance / completion date' : 'Substantial Completion', blank(nice(m.start))) +
    row('Warranty ends', blank(nice(m.end))) + '</table>';
  H += p(m.intro);
  H += sec('What is covered') + p(m.covers);
  H += sec('Work covered') + p(m.core.scopeRule) + (m.scope.length ? ul(m.scope) : p('The work described in the contract for this project.'));
  H += sec('Payment in full comes first') + p(m.core.paid);
  H += sec('What is not covered') + ul(exclList(m));
  m.notes.forEach(function(n){ H += p(n); });
  H += sec('Repair or replace — limits') + p(m.core.remedy);
  H += sec('How to make a claim') + p(m.core.notice);
  H += sec('Manufacturer warranties') + p(m.core.mfg) + (m.mfg.length ? ul(m.mfg) : '');
  H += sec('Other terms') + p(s(m.core.other).replace('{state}', m.state));
  H += '<table style="width:100%;margin-top:22px;font-size:9.5pt"><tr><td style="width:48%;vertical-align:top">' + esc(m.k === 'gc_sub' ? 'GENERAL CONTRACTOR — received' : 'OWNER / CUSTOMER — received') + '<br><br>Signature: ________________________<br>Name: ____________________________<br>Date: _____________</td><td style="width:4%"></td><td style="width:48%;vertical-align:top">GRAYCO CONSTRUCTION SERVICES, LLC<br><br>Signature: ________________________<br>Name / title: ______________________<br>Date: _____________</td></tr></table>';
  return H + '</div>';
}
function docTitle(m){ return m.title.replace(/(^|\s)(\S)(\S*)/g, function(x, a, b, c){ return a + b + c.toLowerCase(); }).replace(/&amp;/g, '&') + (m.job.name ? ' — ' + m.job.name : ''); }
function html(p, o){
  var m = model(p, o);
  var head = ''; try { head = W._gcPrintHead ? '<div style="max-width:780px;margin:0 auto 10px">' + W._gcPrintHead() + '</div>' : ''; } catch (e) {}
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(docTitle(m)) + '</title></head><body style="max-width:780px;margin:24px auto;padding:0 18px;background:#fff">' + head +
    '<h1 style="font:700 15pt Arial,sans-serif;text-align:center;margin:6px 0 2px">' + esc(m.title) + '</h1><div style="text-align:center;font:9.5pt Arial,sans-serif;color:#444">GrayCo Construction Services, LLC</div>' + body(m) + '</body></html>';
}
/* the automations' PDF maker (patch AUT3's pdfDoc → P.txt) */
function pdfInto(P, m){
  var J = m.job;
  if (m.k === 'gc_sub') P.txt('General Contractor: ' + (J.gc || J.client || '________________'));
  if (J.ourPo || J.theirPo) P.txt([J.ourPo ? 'Our PO: ' + J.ourPo : '', J.theirPo ? 'Their PO: ' + J.theirPo : '', J.theirJob ? 'Their job #: ' + J.theirJob : ''].filter(Boolean).join(' · '));
  P.txt('Warranty term: ' + m.term.label + ' from Substantial Completion' + (m.start ? ' (' + nice(m.start) + ' to ' + nice(m.end) + ')' : '') + '.', 11, true);
  P.txt(m.intro);
  var H = function(t){ P.txt(t.toUpperCase(), 10.5, true); };
  H('What is covered'); P.txt(m.covers);
  H('Work covered'); P.txt(m.core.scopeRule); (m.scope.length ? m.scope : ['The work described in the contract for this project.']).forEach(function(x){ P.txt('• ' + x); });
  H('Payment in full comes first'); P.txt(m.core.paid);
  H('What is not covered'); exclList(m).forEach(function(x){ P.txt('• ' + x); }); m.notes.forEach(function(n){ P.txt(n); });
  H('Repair or replace — limits'); P.txt(m.core.remedy);
  H('How to make a claim'); P.txt(m.core.notice);
  H('Manufacturer warranties'); P.txt(m.core.mfg); m.mfg.forEach(function(x){ P.txt('• ' + x); });
  H('Other terms'); P.txt(s(m.core.other).replace('{state}', m.state));
  if (P.sigs) P.sigs(m.k === 'gc_sub' ? 'General Contractor / date' : 'Owner / date', 'GrayCo representative / date');
}
/* patch AUT3's warrantyOf (certificate of completion, contract draft, year-end record) */
function legacyOf(p){ var m = model(p), y = Math.round(m.term.months / 12 * 10) / 10; return { years: y, months: m.term.months, kind: m.label, source: m.term.note }; }

/* ── the old warranty papers in 📚 Documents: uploads / Office templates named "warranty" → Old versions ── */
var OLD_NAME = /warrant(y|ies)/i, KEEP_NAME = /registration|claim|sub(contractor)?'?s? warranty|care guide|manufactur|\bmfg\b|request/i;
function supersede(e){
  if (!e || e.archivedBy) return e;
  if (/^gen:warranty_(res|ins|com)_v1$/.test(s(e.uid))) { e.archivedBy = 'WARRANTY'; return e; }
  if ((e.kind === 'upload' || e.kind === 'docx' || e.kind === 'legacy' || e.kind === 'tpl' && !/^gcb_/.test(s(e.id))) && OLD_NAME.test(s(e.title)) && !KEEP_NAME.test(s(e.title))) {
    e.group = 'Old versions'; e.category = 'Old versions'; e.title = e.name = 'Old version — ' + s(e.title); e.clientFacing = false; e.archivedBy = 'WARRANTY';
  }
  return e;
}

/* ── wrap the async paths so the owner's edited templates are read first ── */
function wraps(){
  var G = W.gcDocLib;
  if (G && typeof G.generate === 'function' && !G.generate.__gcWy) { var g0 = G.generate; G.generate = function(id){ var a = arguments, t = this; var pj = a[1] && typeof a[1] === 'object' ? a[1] : null; return /^warranty(_res|_ins|_com)?$/.test(s(id)) ? Promise.all([ready(), pj ? prefetch(pj.id) : null]).then(function(){ return g0.apply(t, a); }) : g0.apply(t, a); }; G.generate.__gcWy = true; }
  var D3 = W._gcDocs3;
  if (D3 && typeof D3.html === 'function' && !D3.html.__gcWy) { var h0 = D3.html; D3.html = function(uid){ var a = arguments, t = this; return /warranty(?!_reg)/.test(s(uid)) ? Promise.all([ready(), prefetch(a[1])]).then(function(){ return h0.apply(t, a); }) : h0.apply(t, a); }; D3.html.__gcWy = true; }
  var L = W._gcDocLib;
  if (L && typeof L.edit === 'function' && !L.edit.__gcWy) { var e0 = L.edit; L.edit = function(id){ if (s(id) === 'gcb_warranty') return editor(); return e0.apply(this, arguments); }; L.edit.__gcWy = true; }
}

/* ── styles ── */
function css(){
  if (D.getElementById('gcwy-css')) return;
  var st = D.createElement('style'); st.id = 'gcwy-css';
  st.textContent = '.gcwy-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(15,23,42,.5);display:flex;align-items:flex-start;justify-content:center;padding:28px 16px 16px;box-sizing:border-box;font:14px Inter,-apple-system,Arial,sans-serif;color:#0f172a;overflow:auto}' +
    '.gcwy-in{background:#fff;border-radius:14px;width:100%;max-width:860px;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:14px 16px;box-sizing:border-box}' +
    '.gcwy-hd{display:flex;align-items:center;gap:8px;margin-bottom:8px}.gcwy-hd b{flex:1;font-size:16px}.gcwy-x{border:0;background:#f1f5f9;border-radius:8px;width:34px;height:34px;font-size:16px;cursor:pointer}' +
    '.gcwy-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}.gcwy-row label{font-size:12px;font-weight:700;color:#475569}' +
    '.gcwy-ov select,.gcwy-ov input,.gcwy-ov textarea{font:inherit;padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;max-width:100%}.gcwy-ov textarea{width:100%;min-height:64px}' +
    '.gcwy-ov button.b{border:1px solid #c4b5fd;background:#f5f3ff;color:#5b21b6;border-radius:8px;padding:7px 11px;font-weight:700;cursor:pointer}.gcwy-ov button.pri{background:#7c3aed;color:#fff;border-color:#7c3aed}' +
    '.gcwy-src{font-size:12.5px;padding:6px 9px;border-radius:8px;background:#f5f3ff;color:#4c1d95}.gcwy-src.fb{background:#fff7ed;color:#9a3412}' +
    '.gcwy-note{font-size:12.5px;padding:7px 10px;border-radius:8px;background:#fef3c7;color:#78350f;margin:6px 0}' +
    '.gcwy-pv{border:1px solid #e2e8f0;border-radius:10px;width:100%;height:56vh;background:#fff}.gcwy-st{font-size:13px;margin:6px 0;min-height:18px}.gcwy-st.bad{color:#b91c1c}' +
    '.gcwy-old{font-size:12.5px;border-top:1px solid #e2e8f0;margin-top:10px;padding-top:6px}.gcwy-old li{margin:3px 0}' +
    '@media (max-width:600px){.gcwy-ov{padding:8px}.gcwy-in{padding:10px}.gcwy-pv{height:50vh}}';
  D.head.appendChild(st);
}
function sheet(id, inner){ css(); var o = D.getElementById(id); if (o) o.remove(); o = D.createElement('div'); o.id = id; o.className = 'gcwy-ov'; o.setAttribute('data-gc-keep', '1'); o.innerHTML = '<div class="gcwy-in" role="dialog">' + inner + '</div>'; D.body.appendChild(o); o.addEventListener('click', function(e){ if (e.target === o) o.remove(); }); return o; }
function stat(o, t, bad){ var e = o.querySelector('[data-wy-st]'); if (e) { e.textContent = t; e.className = 'gcwy-st' + (bad ? ' bad' : ''); } }
function patchJob(pid, patch, why){
  if (typeof W._gcxPatchJob === 'function') return Promise.resolve(W._gcxPatchJob(s(pid), patch, why));
  if (W._gcAut && W._gcAut.saveProject) return Promise.resolve(W._gcAut.saveProject(s(pid), function(q){ Object.keys(patch).forEach(function(k){ q[k] = patch[k]; }); }));
  return Promise.reject(new Error('Reload the page and try again.'));
}

/* ── 👁 the staff preview: type (auto / override), term + where it came from, the paper ── */
function open(pid){
  var p = proj(pid); if (!p) return;
  return Promise.all([ready(), prefetch(pid)]).then(function(){ paintOpen(pid); });
}
function paintOpen(pid){
  var p = proj(pid); if (!p) return;
  var m = model(p), auto = pick(Object.assign({}, p, { warrantyType: '' })), wt = isObj(p.warrantyTerm) ? p.warrantyTerm : {};
  var o = sheet('gcwy-ov', '<div class="gcwy-hd"><b>🛡 Warranty — ' + esc(p.name) + '</b><button type="button" class="gcwy-x" data-wy-a="x" aria-label="Close">✕</button></div>' +
    '<div class="gcwy-row"><label for="gcwy-type">Template</label><select id="gcwy-type" data-wy-f="type"><option value="">Automatic — ' + esc(typeLabel(auto)) + '</option>' + ORDER.map(function(k){ return '<option value="' + k + '"' + (s(p.warrantyType) === k ? ' selected' : '') + '>' + esc(typeLabel(k)) + '</option>'; }).join('') + '</select></div>' +
    '<div class="gcwy-src' + (m.term.source === 'contract' ? '' : ' fb') + '" data-wy-src>Term: <b>' + esc(m.term.label) + '</b> — ' + esc(m.term.note) + (s(wt.quote) && s(wt.src) === 'contract-reader' ? '<br><small>Read from the contract: “' + esc(wt.quote) + '”</small>' : '') + '</div>' +
    '<div class="gcwy-row"><label>Contract\'s warranty term</label><input type="number" min="0" max="240" step="1" style="width:90px" data-wy-f="months" placeholder="months" value="' + esc(+wt.months > 0 ? wt.months : '') + '"><input type="text" style="flex:1;min-width:160px" data-wy-f="note" placeholder="where it says so (e.g. Subcontract §12.1)" value="' + esc(wt.note) + '"></div>' +
    '<div class="gcwy-row"><button type="button" class="b pri" data-wy-a="save">Save on the job</button><button type="button" class="b" data-wy-a="print">🖨 Open / print</button>' + (W._gcCloseout && W._gcCloseout.generate ? '<button type="button" class="b" data-wy-a="pdf">💾 Make PDF on the job</button>' : '') + (canEdit() ? '<button type="button" class="b" data-wy-a="tpl">✏️ Warranty templates</button>' : '') + '</div>' +
    '<div class="gcwy-st" data-wy-st role="status"></div><iframe class="gcwy-pv" title="Warranty preview" data-wy-pv></iframe>');
  o.setAttribute('data-pid', s(pid));
  var fr = o.querySelector('[data-wy-pv]'); fr.srcdoc = html(p);
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-wy-a]'); if (!b) return;
    var a = b.getAttribute('data-wy-a');
    if (a === 'x') { o.remove(); return; }
    if (a === 'tpl') { editor(); return; }
    if (a === 'print') { try { if (W._gcDocs3 && W._gcDocs3.open) W._gcDocs3.open('gen:warranty', s(pid)); else { var w = W.open('', '_blank'); if (w) { w.document.write(html(proj(pid))); w.document.close(); } } } catch (x) { warn(x); } return; }
    if (a === 'pdf') { b.disabled = true; stat(o, 'Making the PDF…'); return Promise.resolve(W._gcCloseout.generate(s(pid), 'warranty', 'gen:warranty')).then(function(r){ b.disabled = false; stat(o, '✓ ' + s(r && r.name || 'Warranty') + ' — saved on the job (private).'); }, function(err){ b.disabled = false; stat(o, 'Not made — ' + s(err && err.message), true); }); }
    if (a === 'save') {
      var ty = o.querySelector('[data-wy-f="type"]').value, mo = Math.round(+o.querySelector('[data-wy-f="months"]').value || 0), note = s(o.querySelector('[data-wy-f="note"]').value).slice(0, 120);
      var cur = proj(pid) || {}, patch = {};
      if (s(cur.warrantyType) !== ty) patch.warrantyType = ty;
      var curT = isObj(cur.warrantyTerm) ? cur.warrantyTerm : {};
      if (mo > 0 && (+curT.months !== mo || s(curT.note) !== note)) patch.warrantyTerm = { months: mo, note: note, src: 'staff', by: s(me().name || me().email), at: new Date().toISOString() };
      if (!(mo > 0) && +curT.months > 0) patch.warrantyTerm = null;
      if (!Object.keys(patch).length) { stat(o, 'Nothing changed.'); return; }
      b.disabled = true;
      return patchJob(pid, patch, 'warranty type / term').then(function(){ b.disabled = false; paintOpen(pid); stat(D.getElementById('gcwy-ov'), '✓ Saved on the job.'); }, function(err){ b.disabled = false; stat(o, 'Not saved — ' + s(err && err.message), true); });
    }
  });
  o.addEventListener('change', function(e){
    if (!e.target.matches('[data-wy-f="type"]')) return;
    var p2 = Object.assign({}, proj(pid) || {}, { warrantyType: e.target.value });
    fr.srcdoc = html(p2); var m2 = model(p2), sEl = o.querySelector('[data-wy-src]');
    sEl.className = 'gcwy-src' + (m2.term.source === 'contract' ? '' : ' fb'); sEl.innerHTML = 'Term: <b>' + esc(m2.term.label) + '</b> — ' + esc(m2.term.note) + ' <i>(not saved yet)</i>';
  });
  return o;
}

/* ── ✏️ the template editor (Owners / admins) ── */
var SAMPLE = { id: 'sample', name: 'Sample job', address: '100 Main St, Memphis, TN', client: 'Sample Customer', autoPO: 'H000', completedAt: '2026-01-15' };
function editor(k){
  if (!canEdit()) return null;
  return ready(true).then(function(){ paintEditor(k || 'commercial'); });
}
function paintEditor(k){
  var isCore = k === '_core', t0 = isCore ? core() : tpl(k), custom = isCore ? Object.keys(CUS.core).length > 0 : !!CUS.types[k];
  var ta = function(f, l, v, rows){ return '<label style="display:block;font-size:12px;font-weight:700;margin-top:8px">' + esc(l) + '</label><textarea data-wy-t="' + f + '" rows="' + (rows || 3) + '">' + esc(v) + '</textarea>'; };
  var fields = isCore ? ta('paid', 'Payment in full', t0.paid) + ta('excl', 'General exclusions (one per line)', arr(t0.excl).join('\n'), 8) + ta('remedy', 'Repair or replace — limits', t0.remedy, 4) + ta('notice', 'How to make a claim', t0.notice, 4) + ta('other', 'Other terms ({state} = the job\'s state)', t0.other) + ta('scopeRule', 'Work covered rule', t0.scopeRule, 2) + ta('mfg', 'Manufacturer warranties', t0.mfg) :
    '<label style="display:block;font-size:12px;font-weight:700;margin-top:8px">Title</label><input type="text" style="width:100%" data-wy-t="title" value="' + esc(t0.title) + '">' + ta('intro', 'Opening', t0.intro) + ta('covers', 'What is covered', t0.covers) + ta('excl', 'Exclusions for this type (one per line; the general ones are added)', arr(t0.excl).join('\n'), 5) + ta('notes', 'Extra paragraphs (one per line)', arr(t0.notes).join('\n'), 3) +
    '<label style="display:block;font-size:12px;font-weight:700;margin-top:8px">Term when the job has no contract term (months)</label><input type="number" min="1" max="240" data-wy-t="months" value="' + esc(t0.months) + '" style="width:100px"> <small>1 year (12) unless GrayCo\'s own contract states more</small>';
  var olds = arr(CUS.old).filter(function(x){ return x && x.k === k; }).slice(-12).reverse();
  var o = sheet('gcwy-ed', '<div class="gcwy-hd"><b>✏️ Warranty templates</b><button type="button" class="gcwy-x" data-wy-a="x" aria-label="Close">✕</button></div>' +
    '<div class="gcwy-note">Template — have your attorney review before relying on it.</div>' +
    '<div class="gcwy-row"><label for="gcwy-ek">Template</label><select id="gcwy-ek" data-wy-k><option value="_core"' + (isCore ? ' selected' : '') + '>Core terms (every warranty)</option>' + ORDER.map(function(x){ return '<option value="' + x + '"' + (x === k ? ' selected' : '') + '>' + esc(typeLabel(x)) + (CUS.types[x] ? ' — edited' : '') + '</option>'; }).join('') + '</select>' + (custom ? '<small>edited' + (s((isCore ? CUS.core : CUS.types[k]).by) ? ' by ' + esc((isCore ? CUS.core : CUS.types[k]).by) : '') + '</small>' : '<small>built-in wording</small>') + '</div>' +
    fields + '<div class="gcwy-row" style="margin-top:10px"><button type="button" class="b pri" data-wy-a="esave">Save template</button><button type="button" class="b" data-wy-a="epv">👁 Preview (sample job)</button>' + (custom ? '<button type="button" class="b" data-wy-a="ereset">Back to the built-in wording</button>' : '') + '</div>' +
    '<div class="gcwy-st" data-wy-st role="status"></div><iframe class="gcwy-pv" style="height:40vh;display:none" title="Template preview" data-wy-pv></iframe>' +
    '<div class="gcwy-old"><b>Old versions</b> (kept — every save keeps the one it replaced)' + (olds.length ? '<ul>' + olds.map(function(x, i){ return '<li>' + esc(s(x.at).slice(0, 16).replace('T', ' ')) + (x.by ? ' · ' + esc(x.by) : '') + ' <button type="button" class="b" data-wy-a="eold" data-i="' + i + '">👁 View</button></li>'; }).join('') + '</ul>' : '<div>None yet. The warranties used before 12/2026 (Residential 1 yr, Roofing & Insurance 5 yr, Commercial 1 yr) are in 📚 Documents → Old versions.</div>') + '</div>');
  o.querySelector('[data-wy-k]').addEventListener('change', function(e){ paintEditor(e.target.value); });
  function read(){
    var v = {}; [].forEach.call(o.querySelectorAll('[data-wy-t]'), function(el){ var f = el.getAttribute('data-wy-t'), x = el.value; v[f] = f === 'excl' || f === 'notes' ? x.split('\n').map(s).filter(Boolean) : f === 'months' ? Math.max(1, Math.min(240, Math.round(+x || 12))) : s(x); });
    return v;
  }
  function preview(t){
    var fr = o.querySelector('[data-wy-pv]'); fr.style.display = '';
    var keep = CUS; CUS = JSON.parse(JSON.stringify(CUS)); if (t) { if (isCore) CUS.core = t; else CUS.types[k] = t; }
    try { fr.srcdoc = html(Object.assign({}, SAMPLE, { warrantyType: isCore ? 'general' : k })); } finally { CUS = keep; }
  }
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-wy-a]'); if (!b) return;
    var a = b.getAttribute('data-wy-a');
    if (a === 'x') { o.remove(); return; }
    if (a === 'epv') { preview(read()); return; }
    if (a === 'eold') { var x = olds[+b.getAttribute('data-i')]; if (x) preview(x.tpl); return; }
    if (a === 'esave' || a === 'ereset') {
      b.disabled = true; stat(o, 'Saving…');
      var v = a === 'esave' ? Object.assign(read(), { at: new Date().toISOString(), by: s(me().name || me().email) }) : null;
      sb(KEY).then(function(cur){
        cur = isObj(cur) ? cur : {}; cur.types = isObj(cur.types) ? cur.types : {}; cur.core = isObj(cur.core) ? cur.core : {}; cur.old = arr(cur.old);
        var prev = isCore ? (Object.keys(cur.core).length ? cur.core : BUILTIN.CORE) : (cur.types[k] || BUILTIN.T[k]);
        cur.old.push({ at: new Date().toISOString(), by: s(me().name || me().email), k: k, tpl: prev });   /* archived, never purged */
        if (isCore) cur.core = v || {}; else if (v) cur.types[k] = v; else delete cur.types[k];
        return put(KEY, cur).then(function(){ CUS = cur; });
      }).then(function(){ paintEditor(k); stat(D.getElementById('gcwy-ed'), '✓ Saved. New warranties use it; papers already issued stay as they were.'); }, function(err){ b.disabled = false; stat(o, 'Not saved — ' + s(err && err.message), true); });
    }
  });
  return o;
}

W._gcWarranty = { TYPES: ORDER.slice(), T: T, CORE: CORE, ACTS: ACTS, exclList: exclList, pick: pick, typeLabel: typeLabel, model: model, body: body, html: html, docTitle: docTitle, legacyOf: legacyOf, pdfInto: pdfInto,
  open: open, editor: editor, ready: ready, prefetch: prefetch, fromText: fromText, applyRead: applyRead, termFor: termFor, supersede: supersede, scope: scope, term: term, mfg: mfg, wraps: wraps, canEdit: canEdit };
wraps(); later(wraps, 1500); later(wraps, 6000);
try { console.log('[GC] 🛡 Warranties per job type (patch WARRANTY) — _gcWarranty.open(pid)'); } catch (e) {}
})(window);
