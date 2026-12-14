/* netlify/functions/_lib/estshape.js — patch ESTREVIEW (owner decisions on the estimating review, 12/13).

   Pure, no I/O. The SAME file runs on the server (require) and in the CRM page (tools/patch_ESTREVIEW.py copies it to
   /estshape-core.js, loaded by index.html; tools/tests/test_ESTREVIEW.mjs checks the two are identical).

   1. ONE MARGIN SOURCE OF TRUTH, by job type (owner decision 1):
        Commercial 25 % (20 % when the contract is over $500,000) · Residential 40 % · Insurance 40 % · Roofing 50 % ·
        New construction 25 %.
      Admins change them in 📐 Estimates → ⚙ Settings → "Estimate types" (the builder settings: settings.estTypes[type].target and,
      for large commercial, settings.comMarginPct). Every screen reads them through pctFor() — the builder's job default, the
      claims page's insurance target, Job Profit's goal defaults, the other ways to start an estimate. Saved estimates keep the
      numbers they were saved with (nothing here rewrites a saved price).
   2. MARKUPS SHOW AS BOTH (owner decision 2): label(1.25) → "20% margin (1.25×)". The math stays margin-correct:
      price = cost ÷ (1 − margin) → multOf(20) = 1.25.
   3. ONE ESTIMATE SHAPE (owner decision 5): however an estimate starts (desk builder, phone quick form, phone sheet,
      PlanBuilder, PDF upload, Google Doc, text-in), shape(est, ctx) makes sure it carries
        jobType      one of the five types (from the estimate, else its job, else its lead; never blank)
        marginTarget the type's default margin % at the time it was made (information — the prices are never changed)
        lines        an array (from lines / items / lineItems / sections; an empty list when there are none)
        shapeV       1
      A field already on the estimate is never overwritten.
   4. The proposal layout default (owner decision 6): homeowner types → "GrayCo — Residential", the others → GrayCo standard.
   5. The schedule template a signed job's draft schedule starts from (owner decision 3), by job type (the CRM's own
      template picker still wins when the job's words name a better one, e.g. water damage).
   API: { DEFAULTS, ORDER, LARGE_OVER, keyOf, typeOfRec, cfgFrom, pctFor, multOf, pctOf, label, shape, layoutFor, HOMEOWNER,
          schedTplFor, SHAPE_V } */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
var ORDER = ['Commercial', 'Residential', 'Insurance', 'Roofing', 'New construction'];
var DEFAULTS = { Commercial: 25, CommercialLarge: 20, Residential: 40, Insurance: 40, Roofing: 50, 'New construction': 25 };
var LARGE_OVER = 500000;
var SHAPE_V = 1;
var HOMEOWNER = { Residential: 1, Roofing: 1, Insurance: 1 };
var RESI_TPL = 'grayco-resi-portal';
var SCHED_TPL = { Commercial: 'small_com', CommercialLarge: 'large_com', Residential: 'kitchen_bath', Insurance: 'ins_rebuild', Roofing: 'res_roof', RoofingIns: 'ins_roof', 'New construction': 'large_com' };

function keyOf(v){
  var t = s(v); if (ORDER.indexOf(t) >= 0) return t;
  if (!t) return '';
  if (/commercial|industrial/i.test(t)) return 'Commercial';
  if (/insur|restor|water|fire|claim|mold|storm|mitigat/i.test(t)) return 'Insurance';
  if (/\broof|re-?roof|shingle/i.test(t)) return 'Roofing';
  if (/new construction|new build|new home/i.test(t)) return 'New construction';
  return 'Residential';
}
/* the type of a job / lead record ('' when it says nothing) */
function typeOfRec(r){
  if (!r || typeof r !== 'object') return '';
  if (r.isInsurance === true || s(r.claimNumber) || (r.claim && typeof r.claim === 'object' && s(r.claim.number || r.claim.claimNumber))) return 'Insurance';
  if (r.isCommercial === true || r.commercial === true) return 'Commercial';
  var t = [r.jobType, r.type, r.leadKind, r.projectType, r.category, r.service].map(s).filter(Boolean).join(' ');
  return t ? keyOf(t) : '';
}
function pctOk(v){ var n = parseFloat(v); return isFinite(n) && n > 0 && n < 95 ? n : null; }
/* the config from the builder settings object (settings.estTypes + settings.comMarginPct) over the defaults */
function cfgFrom(settings){
  var st = settings && typeof settings === 'object' ? settings : {}, et = st.estTypes && typeof st.estTypes === 'object' ? st.estTypes : {}, out = {};
  ORDER.forEach(function(k){ var o = et[k] && typeof et[k] === 'object' ? et[k] : {}; out[k] = pctOk(o.target) || DEFAULTS[k]; });
  out.CommercialLarge = pctOk(st.comMarginPct) || DEFAULTS.CommercialLarge;
  out.largeOver = LARGE_OVER;
  return out;
}
/* the default margin % for a type (and, for commercial, the contract / estimate total) */
function pctFor(type, total, cfg){
  var c = cfg && typeof cfg === 'object' && cfg.Residential ? cfg : cfgFrom(null), k = keyOf(type) || 'Residential';
  if (k === 'Commercial' && num(total) > LARGE_OVER) return c.CommercialLarge;
  return c[k];
}
function multOf(pct){ var p = parseFloat(pct); if (!isFinite(p) || p < 0 || p >= 95) return 1; return Math.round(1e4 / (1 - p / 100)) / 1e4; }
function pctOf(mult){ var m = parseFloat(mult); if (!isFinite(m) || m <= 0) return 0; return Math.round((1 - 1 / m) * 1000) / 10; }
/* "20% margin (1.25×)" — the one way a multiplier is shown */
function label(mult, o){
  var m = parseFloat(mult); if (!isFinite(m) || m <= 0) return '';
  var p = pctOf(m), mx = (Math.round(m * 100) / 100).toFixed(2) + '×';
  if (Math.abs(m - 1) < 1e-9) return '0% margin — cost only (' + mx + ')';
  return (Math.round(p * 10) / 10) + '% margin (' + mx + ')' + (o && o.suffix ? ' ' + o.suffix : '');
}
function linesOf(e){
  if (Array.isArray(e.lines)) return null;   /* already there */
  if (Array.isArray(e.items)) return e.items.slice();
  if (Array.isArray(e.lineItems)) return e.lineItems.slice();
  if (Array.isArray(e.sections)) { var out = []; e.sections.forEach(function(sec){ if (!sec) return; (Array.isArray(sec.lines) ? sec.lines : []).forEach(function(l){ var t = typeof l === 'string' ? l : s(l && (l.t || l.desc)); if (t) out.push({ desc: t, cat: s(sec.trade) }); }); }); return out; }
  return [];
}
function totalOf(e){ return num(e.totalCharge) || num(e.total) || num(e.quoteTotal) || num(e.amount); }
/* ctx: { job, lead, cfg, now } → the same estimate object, its missing fields filled (never overwritten) */
function shape(e, ctx){
  if (!e || typeof e !== 'object') return e;
  ctx = ctx || {};
  var k = keyOf(e.jobType) || typeOfRec(ctx.job) || typeOfRec(ctx.lead) || 'Residential';
  if (s(e.jobType) && s(e.jobType) !== k && !s(e.jobTypeRaw)) e.jobTypeRaw = s(e.jobType);
  if (s(e.jobType) !== k) e.jobType = k;
  if (!(pctOk(e.marginTarget))) e.marginTarget = pctFor(k, totalOf(e), ctx.cfg);
  var L = linesOf(e); if (L) e.lines = L;
  if (!e.shapeV) e.shapeV = SHAPE_V;
  return e;
}
/* the proposal layout a NEW estimate defaults to: the residential template id, or 'std' (GrayCo standard) */
function layoutFor(type){ return HOMEOWNER[keyOf(type) || 'Residential'] ? RESI_TPL : 'std'; }
/* the schedule template a signed job's draft schedule starts from */
function schedTplFor(type, o){
  var k = keyOf(type) || 'Residential'; o = o || {};
  if (k === 'Commercial' && num(o.total) >= 250000) return SCHED_TPL.CommercialLarge;
  if (k === 'Roofing' && o.insurance) return SCHED_TPL.RoofingIns;
  return SCHED_TPL[k] || '';
}
var API = { DEFAULTS: DEFAULTS, ORDER: ORDER, LARGE_OVER: LARGE_OVER, HOMEOWNER: HOMEOWNER, RESI_TPL: RESI_TPL, SCHED_TPL: SCHED_TPL, SHAPE_V: SHAPE_V,
  keyOf: keyOf, typeOfRec: typeOfRec, cfgFrom: cfgFrom, pctFor: pctFor, multOf: multOf, pctOf: pctOf, label: label, shape: shape, layoutFor: layoutFor, schedTplFor: schedTplFor };
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
else if (root) root._gcEstShape = API;
})(typeof window !== 'undefined' ? window : this);
