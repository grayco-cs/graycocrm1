/* patch BIDKINDS (owner: "separate sections for Commercial bids and Residential bids … all residential jobs in their own section";
   "subs mark what types of work they do"; "residential bid jobs default to private (invite-only)").
   · A bid job's kind comes from its existing projectType (commercial / multifamily / residential / insurance — set from the CRM lead on
     "Use this" / 📢 Put on bid portal, or by staff in 📂 Manage → Details and the bid site's ✎ Edit Job Details → Bid type). Only
     'residential' is a residential bid; anything else (or nothing set: every older job) is commercial — the same rule as BIDEST's
     commercialJob().
   · A sub's types of work (workTypes) are kept on their own profile — one of WORK_TYPES each, optional (never blocks an older account).
   · A residential job that a person puts on the portal starts 🔒 private (invited subs only); staff make it 🌐 public by hand. The
     sub's job list is filtered by subportal.js subScope (a private job reaches only an invited sub — unchanged). */
const WORK_TYPES = ['residential', 'multifamily', 'commercial', 'industrial', 'government'];
function low(v){ return String(v == null ? '' : v).trim().toLowerCase(); }
function isResidential(j){ const t = low(j && j.projectType); return t === 'residential' || t === 'insurance'; }   // owner 12/11: insurance jobs go in Residential
function kindOf(j){ return isResidential(j) ? 'residential' : 'commercial'; }
/* a sub's list of types: only known ones, each once, in WORK_TYPES order */
function cleanWorkTypes(v){
  const got = new Set((Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\s]+/)).map(low));
  return WORK_TYPES.filter(function(k){ return got.has(k); });
}
/* the visibility a residential job starts with when a person puts it ON the portal (new, a draft, back from deleted, or only opened by the
   old automatic way): private. A job already on the portal keeps what staff pick (🌐 Make public is staff's own step). */
function postVisibility(vis, job, nextType){
  const t = nextType !== undefined && nextType !== null && nextType !== '' ? nextType : (job && job.projectType);
  if (vis !== 'public' || low(t) !== 'residential') return { vis: vis, forced: false };
  const onPortal = !!job && job.draft !== true && !/^(draft|archived|deleted)$/.test(low(job.status)) && !job.archivedAt && job.autoPrivate !== true;
  return onPortal ? { vis: vis, forced: false } : { vis: 'private', forced: true };
}
module.exports = { WORK_TYPES, isResidential, kindOf, cleanWorkTypes, postVisibility };
