// netlify/functions/_lib/schedvis.js — patch SCHEDPICK (owner 11/01: "that schedule is completely made up … it should
// be chosen to be on there when making schedule"; "the templates DON'T APPLY AUTOMATICALLY UNLESS I CLICK APPLY").
//
// A schedule row made from a template is a SUGGESTION until a person adds it: draft === true, or (older rows) a
// template row (tpl) whose author is the automations. A suggestion is never the schedule: no portal (customer, GC,
// sub), no calendar feed, no sub text, no reminder, no plan, no field "today". Accepting it on the job clears draft and
// stamps the person (by / acceptedBy).
// The automatic Start / Finish milestones (_autoBookend) are hidden — not deleted — when a person-made start / end item
// ("… — Project Start", "… — End Date") is on the same day for the same job.
// The CRM page carries the same rule (index.html, patch SCHEDPICK core: window._gcSchedVisible); test_SCHEDPICK checks
// the two agree.
'use strict';
const AUTO_BY = /^(auto|automations?|automatic|system|template)$/i;
const START_T = /\b(project start|start date|job start)\b/i;
const END_T = /\b(end date|project end|project finish|job end|finish date|completion date)\b/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function d10(v){ return s(v).slice(0, 10); }
function isDraft(r){
  if (!r || typeof r !== 'object') return false;
  if (r.draft === true) return true;
  if (r.draft === false || r.acceptedBy) return false;
  return !!(r.tpl && AUTO_BY.test(s(r.by)));
}
function personMade(r){ return !!(r && typeof r === 'object' && !r._autoBookend && !isDraft(r) && r.deleted !== true && !AUTO_BY.test(s(r.by))); }
function kindOf(r){ const t = s(r && r.title); return START_T.test(t) ? 'start' : (END_T.test(t) ? 'finish' : ''); }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId))); }
/* pid|kind and pid|kind|date of every person-made start / end item */
function personIndex(list){
  const ix = {};
  (Array.isArray(list) ? list : []).forEach(function(r){ if (!personMade(r)) return; const p = pidOf(r), k = kindOf(r); if (!p || !k) return; ix[p + '|' + k] = 1; ix[p + '|' + k + '|' + d10(r.date)] = 1; });
  return ix;
}
function hiddenBookend(r, ix){ const k = r && r._autoBookend; return (k === 'start' || k === 'finish') && !!ix[pidOf(r) + '|' + k + '|' + d10(r.date)]; }
/* patch APPTREPLY (owner 12/17): an appointment the customer cancelled by text is ARCHIVED (never deleted) with status
   cancelled-by-customer — it leaves every calendar, the portal, the feeds and the reminders. The CRM page carries the same rule. */
function custGone(r){ return !!(r && typeof r === 'object' && r.archived === true && /cancelled-by-customer/i.test(s(r.status))); }
/* patch SCHEDHOLD: a coming item held because its job went on hold (posted by a person = no longer held). It is off everything people see
   and nothing is written to a customer or a sub about it. It is NOT gone: visible() hangs the held rows on the list it gives back (not
   enumerable: never in a view or a saved copy), so a reader that takes a missing row for a cancelled one asks heldIn() first. */
function isHeld(r){ return !!(r && typeof r === 'object' && r.heldByStatus && r.tentative === true); }
function hang(list, held){ if (held && held.length) Object.defineProperty(list, '_held', { value: held, enumerable: false, configurable: true }); return list; }
/* the held rows of a list as read (raw or through visible) → { id: row } */
function heldIn(list){ const o = {}; if (Array.isArray(list)) [list, Array.isArray(list._held) ? list._held : []].forEach(function(l){ l.forEach(function(r){ if (isHeld(r) && s(r.id)) o[s(r.id)] = r; }); }); return o; }
/* a copy of the list that keeps them */
function keep(from, to){ return Array.isArray(to) ? hang(to, Array.isArray(from) && from._held) : to; }
/* the row as it was before the hold (the page's unhold) */
function unhold(r, iso){ const w = r.heldWas || {}, x = Object.assign({}, r, { scope: w.scope || 'company', tentative: w.tentative === true, heldByStatus: '', updatedAt: iso }); delete x.heldWas; delete x.heldAt; return x; }
/* which held rows go back: the job is active again and the day is still to come (a day that passed was no visit: it stays held). The job's
   status must be newer than the hold; a job list as old as that is believed an hour after the hold (its save may still be on the way). */
const LIVE_ST = /^(active|approved|accepted|won|awarded|signed|scheduled|in[ _-]?progress)$/i;
function backIds(held, projects, nowMs, today){
  const jobs = {}, out = {}; (Array.isArray(projects) ? projects : []).forEach(function(p){ if (p && s(p.id) && p.deleted !== true && LIVE_ST.test(s(p.status))) jobs[s(p.id)] = p; });
  Object.keys(held).forEach(function(id){
    const r = held[id], p = jobs[pidOf(r)]; if (!p || d10(r.date) < today || r.deleted === true || r.archived === true) return;
    const at = Date.parse(s(r.heldAt)) || 0, f = p._fe && p._fe.status, mark = f && s(f.v).toLowerCase() === s(p.status).toLowerCase() ? f.at : p.updatedAt;
    if ((Date.parse(s(mark)) || 0) > at || nowMs - at > 3600e3) out[id] = 1;
  });
  return out;
}
/* the schedule as people see it; the same array back when nothing is hidden */
function visible(list){
  if (!Array.isArray(list)) return list;
  let ix = null, out = null; const held = [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    let hide = isDraft(r) || custGone(r) || isHeld(r);   /* patch SCHEDHOLD */
    if (isHeld(r)) held.push(r);
    if (!hide && r && r._autoBookend) { if (!ix) ix = personIndex(list); hide = hiddenBookend(r, ix); }
    if (hide) { if (!out) out = list.slice(0, i); } else if (out) out.push(r);
  }
  return hang(out || list, held.concat(list._held || []));
}
module.exports = { isHeld, heldIn, keep, unhold, backIds, custGone, isDraft, personMade, kindOf, personIndex, hiddenBookend, visible, AUTO_BY, START_T, END_T };
