/* ============================================================================
   GrayCo — WAS THIS JOB EVER ON THE BID PORTAL?   netlify/functions/_lib/portalonly.js   (patch PORTALONLY)

   Owner 12/11 (bids.grayco-cs.com, staff job list): "there's old jobs archived that were never on this portal, they shouldn't be
   here — ONLY PORTAL JOBS SHOW HERE" · "it has 201 private jobs and I should only have like 5".

   A job WAS on the portal when ANY of:
     - a PERSON opened / posted it: _lib/bid-portal.js personOpened() (postedAt, personOpenedAt, publishedAt / openedPrivateAt by a
       person — the same stamps as bid-hub's postedOnPurpose);
     - it was made on purpose on the bid site on or after 2026-11-12 (the day the bid site started fresh, patches QAA / BIDPOST):
       createdBy 'crm-post' (📢 Put on bid portal), 'crm-copy' (a person's copy) or a bid-site person's id — never empty and never
       an automatic maker (lead-inbox / auto / bid-hub / a sync);
     - it has real portal activity: an invite a PERSON sent (not removed), a bid (not withdrawn, not an e-mailed copy), a question,
       a plan / info request, a material quote, or a plan file a person uploaded (not a Lead Inbox copy: bid-portal.js leadFile()).
   Everything else (old CRM-sync / Lead Inbox jobs nobody ever put up) → false. READ TIME ONLY: nothing stored changes; the staff
   list just hides them. Pure: no I/O — the caller hands in one list read per collection.
   ========================================================================== */
'use strict';
const BPX = require('./bid-portal.js');

const START = '2026-11-12';
const AUTO_MAKER = /^(auto|lead-inbox|bid-hub|bidpo-sync|crm-sync|sync|system|cron|scheduled)$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function person(v){ return BPX.personBy(v) && !AUTO_MAKER.test(s(v)); }
function day(v){ const d = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }

/* made on purpose on the bid site (after it started fresh) */
function madeOnPortal(j){
  j = j || {};
  const by = s(j.createdBy), at = day(j.createdAt);
  if (!by || !at || at < START) return false;
  return by === 'crm-post' || by === 'crm-copy' || person(by);
}

/* one list read per collection → id → { invites, bids, questions, planreqs, mquotes, plans }
   rows: { invites, bids, questions, planreqs, mquotes, plans } — sp_rows rows ({ job_id, id, data }) */
function activity(rows){
  rows = rows || {};
  const n = {};
  const add = function(id, k){ id = s(id); if (!id) return; const o = n[id] || (n[id] = { invites: 0, bids: 0, questions: 0, planreqs: 0, mquotes: 0, plans: 0 }); o[k]++; };
  const jid = function(r){ return s(r && r.job_id) || s(r && r.data && r.data.jobId); };
  arr(rows.invites).forEach(function(r){ const d = (r && r.data) || {}; if (!d.archivedAt && person(d.createdBy)) add(jid(r), 'invites'); });   /* a person sent it, still there */
  arr(rows.bids).forEach(function(r){ const d = (r && r.data) || {}; if (!(d.fromEmailBid || d.withdrawn === true)) add(jid(r), 'bids'); });
  arr(rows.questions).forEach(function(r){ add(jid(r), 'questions'); });
  arr(rows.planreqs).forEach(function(r){ add(jid(r), 'planreqs'); });
  arr(rows.mquotes).forEach(function(r){ add(jid(r), 'mquotes'); });
  arr(rows.plans).forEach(function(r){
    const id = s(r && r.job_id) || s(r && r.id);
    arr(r && r.data && r.data.items).forEach(function(f){ if (f && !BPX.leadFile(f) && !(s(f.by) && AUTO_MAKER.test(s(f.by)))) add(id, 'plans'); });
  });
  return function(id){ return n[s(id)] || { invites: 0, bids: 0, questions: 0, planreqs: 0, mquotes: 0, plans: 0 }; };
}

/* j: the job · k: its activity counts (activity(rows)(j.id)) */
function everOnPortal(j, k){
  if (!j || typeof j !== 'object') return false;
  k = k || {};
  if (BPX.personOpened(j)) return true;
  if (madeOnPortal(j)) return true;
  if (BPX.subTouched(k)) return true;   /* invites / bids / questions / planreqs / mquotes */
  if (+k.plans > 0) return true;
  return false;
}

/* jobs + rows → the same jobs, each with everOnPortal (new objects; the inputs are not changed) */
function mark(jobs, rows){
  const c = activity(rows);
  return arr(jobs).map(function(j){ return j && typeof j === 'object' ? Object.assign({}, j, { everOnPortal: everOnPortal(j, c(j.id)) }) : j; });
}

module.exports = { START, madeOnPortal, activity, everOnPortal, mark };
