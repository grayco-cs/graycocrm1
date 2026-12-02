/* ============================================================================
   GrayCo — THE CRM'S BID DATE → THE BID SITE JOB.   netlify/functions/_lib/bid-duesync.js   (patch BIDDUE)

   Owner (12/2): "i changed bid date to 12/4 and on here its still 12/2". The bid date on the CRM lead (the Leads page's ⏱ Bid due /
   ✏️ Fix, the lead form) was only written to the lead and the Lead Inbox item. The bid site job is a COPY made when the job went on the
   bid portal (bid-hub op postjob, or the Lead Inbox draft in _lib/bid-portal.js) and nothing ever refreshed its bidDueDate — and a Lead
   Inbox re-sync kept any date stamped dueSetAt, even an OLDER one. The bid site (list card, job header, late-bid cutoff LATEALL / LATEBID)
   reads job.bidDueDate / bidDueTime only, so it kept showing the old date.

   The rule (pure, no I/O — bid-hub op crmdue and bid-portal.js both use it):
     · the NEWEST date a person set wins: a CRM change made after the bid site's date was last set (job.dueSetAt — Edit Job Details,
       📂 Manage → Details, an addendum, an earlier CRM sync — or when the job was posted / made) moves the bid site date; an older one
       does not (the bid site's own later change stays);
     · a date a person typed is permanent against AUTOMATIC changes (a Lead Inbox e-mail): an automatic CRM date only moves a Lead
       Inbox job whose date nobody ever set by hand;
     · the gap is kept: a job posted with "our bid due" (PLANREQ-F, staff only) keeps its sub due date the same distance before it
       (same day → the new day; the default "1 day before" → 1 day before the new day; any other gap → moved by the same number of
       days, never past our new date). A job without our bid due takes the CRM date itself;
     · subs are NOT told automatically: the job gets dueNotify { from, to } and 📂 Manage shows "🔔 Notify bidders of new date"
       (bid-hub op duenotify) — a person decides.

   const DS = require('./_lib/bid-duesync.js');
   DS.plan(job, { due: 'YYYY-MM-DD[THH:MM]', at: ISO, auto }) → null (nothing to do) | { date, time, ourDue, ourDueTime, from, to, moved }
   DS.apply(job, plan, { at, by, now })                       → the job, changed in place
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function day(v){ const d = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''; const x = new Date(d + 'T12:00:00Z'); return !isNaN(x) && x.toISOString().slice(0, 10) === d ? d : ''; }
function hm(v){ return /^\d{2}:\d{2}$/.test(s(v)) ? s(v) : ''; }
function parse(v){ v = s(v); const d = day(v); const m = /^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/.exec(v); return { date: d, time: d && m ? m[1] : '' }; }
function addDays(d, n){ const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function subDue(d){ d = day(d); if (!d) return ''; let x = addDays(d, -1); while ([0, 6].indexOf(new Date(x + 'T12:00:00Z').getUTCDay()) > -1) x = addDays(x, -1); return x; }   /* the CRM's window._gcSubDue rule */
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function ms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function text(d, t){ return d ? d + (t ? ' ' + t : '') : 'no due date'; }
const GONE = /^(archived|deleted)$/i;
/* when the bid site's sub due date was last decided (a person's change, else when the job was posted / made) */
function stamp(job){ return Math.max(ms(job.dueSetAt), ms(job.lastPostedAt), ms(job.postedAt), ms(job.createdAt)); }
function isLeadJob(job){ return !!(job && job.leadInbox && s(job.leadInbox.id)); }

function plan(job, c){
  job = job || {}; c = c || {};
  const n = parse(c.due); if (!n.date || GONE.test(s(job.status))) return null;
  const our = day(job.ourDue) ? { date: day(job.ourDue), time: hm(job.ourDueTime) } : null;
  if (our && our.date === n.date && our.time === n.time) return null;   /* already in step */
  if (c.auto) { if (s(job.dueSetAt) || our || !isLeadJob(job)) return null; }   /* automatic: only a Lead Inbox copy nobody ever set by hand */
  else if (!ms(c.at) || ms(c.at) <= stamp(job)) return null;   /* the bid site's own date is newer */
  const cur = { date: day(job.bidDueDate), time: hm(job.bidDueTime) };
  let date, time;
  if (!our || !cur.date) { date = our ? subDue(n.date) : n.date; time = n.time || cur.time; }
  else if (cur.date === our.date) { date = n.date; time = cur.time === our.time ? (n.time || cur.time) : cur.time; }
  else if (cur.date === subDue(our.date)) { date = subDue(n.date); time = cur.time === our.time ? (n.time || cur.time) : cur.time; }
  else { date = addDays(cur.date, daysBetween(our.date, n.date)); if (date > n.date) date = n.date; time = cur.time; }
  return { date, time, ourDue: n.date, ourDueTime: n.time, from: text(cur.date, cur.time), to: text(date, time), moved: date !== cur.date || time !== cur.time };
}
function apply(job, p, o){
  o = o || {}; if (!job || !p) return job;
  const now = o.now || new Date().toISOString();
  if (!o.auto) { job.ourDue = p.ourDue; job.ourDueTime = p.ourDueTime; }   /* an automatic date stays the Lead Inbox's copy: no person stamp */
  if (p.moved) {
    job.bidDueDate = p.date; job.bidDueTime = p.time;
    /* stamped with WHEN the person changed it in the CRM (never later than now): a later change anywhere still wins */
    const at = ms(o.at) && ms(o.at) <= ms(now) ? new Date(ms(o.at)).toISOString() : now;
    if (o.auto) job.dueAutoAt = now;
    else { job.dueSetAt = at; job.dueSetBy = s(o.by) || 'crm'; job.dueSetVia = 'crm'; }
    const draft = job.draft === true || /^draft$/i.test(s(job.status));
    if (!draft) job.dueNotify = { from: job.dueNotify && job.dueNotify.from ? job.dueNotify.from : p.from, to: p.to, at: now, by: s(o.by) || 'crm' };   /* 🔔 Notify bidders of new date — a person's call */
  }
  return job;
}
module.exports = { plan, apply, parse, subDue, stamp };
