/* ============================================================================
   GrayCo — MOVE AN E-MAILED BID TO ANOTHER JOB.   netlify/functions/_lib/bidmove.js   (patch MAILQUOTE2, owner 12/10)

   Owner (12/10): an e-mailed sub bid landed on the wrong job ("this is for belltower not this job"). Every e-mailed bid (gc_sub_bids_email)
   can be moved to another bid job — or back to "Needs a job" — by GrayCo staff who manage bids, by ROLE (never by name): an admin / owner,
   the office, an estimator, a project manager. Nothing is lost: each move is kept on the record (x.jobLog: when, who, from → to, why;
   the newest 50), the e-mail, its files and its read stay as they are. An awarded bid is not moved (un-award it first).
   canMove(who)  who: { admin, office, role, profile? } (bid-inbox staffAuth / the bid site's bmRole)
   apply(x, to, who, why) → { ok, error? } — changes the record in place (the caller saves it inside its compare-and-set).
   Pure — no I/O.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const NO_ROLE = 'Only an admin, the office, an estimator or a project manager moves a bid to another job.';
function canMove(who){
  if (!who) return false;
  if (who.admin || who.office || who.isAdminRole) return true;
  const t = [who.role, who.profile && typeof who.profile === 'object' ? who.profile.role : who.profile, who.bidRole].map(low).join(' ');
  return /\b(?:admin|owner|office|estimat\w*|pm|apm|project\s+manager|assistant\s+project\s+manager)\b/.test(t);
}
function apply(x, to, who, why){
  if (!x || typeof x !== 'object') return { ok: false, error: 'No such sub bid.' };
  const jobId = s(to && to.jobId).slice(0, 80), jobTitle = s(to && to.jobTitle).slice(0, 200);
  if (jobId && jobId === s(x.jobId)) return { ok: true, same: true };
  const awarded = x.awarded === true || (x.partAwards && typeof x.partAwards === 'object' && Object.keys(x.partAwards).length > 0);
  if (awarded && s(x.jobId)) return { ok: false, error: 'This bid is awarded on its job — un-award it there first, then move it.' };
  const by = low(who && who.email), byName = s(who && who.name) || by;
  const log = arr(x.jobLog).slice();
  log.push({ at: new Date().toISOString(), by, byName, from: { jobId: s(x.jobId), jobTitle: s(x.jobTitle), match: s(x.match) }, to: { jobId, jobTitle }, why: s(why).slice(0, 300) || undefined });
  x.jobLog = log.slice(-50);
  x.jobId = jobId; x.jobTitle = jobTitle; if (!jobId) x.leadId = '';
  x.status = x.status === 'handled' ? 'handled' : jobId ? 'matched' : 'unmatched';
  x.match = (jobId ? 'picked by ' : 'unassigned by ') + by;
  /* the bid-site state of the old job (accepted / notes / per-part state) belongs to that job: kept, under the old job's id */
  if (x.siteState && typeof x.siteState === 'object' && log.length && log[log.length - 1].from.jobId) { x.siteStateWas = Object.assign({}, x.siteStateWas || {}); x.siteStateWas[log[log.length - 1].from.jobId] = x.siteState; delete x.siteState; }
  return { ok: true };
}
module.exports = { canMove, apply, NO_ROLE };
