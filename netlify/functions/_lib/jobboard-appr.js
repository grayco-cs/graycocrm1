/* netlify/functions/_lib/jobboard-appr.js — patch JOBBOARD: a sub's date change made on the 📊 Job board by anyone but the job's PM
   waits for approval (DECISIONS #3 Q2) and is ALSO one Approvals card (owner 12/14). The card is added by the CRM page through
   appr-inbox.js op 'add' with kind 'sched_sub_move' (that one kind gets this handler); Approve / Reject in the Approvals inbox lands here.
   Who may decide (by ROLE, never by name): an Owner / Admin on any job; a PM / APM on their own job; the office only when the job has
   no PM. What it applies is ALWAYS the waiting change saved on the schedule rows themselves (row.pendingMove) — never dates from the
   card — so the card can only approve what the board recorded. Approve: the rows take their new dates; Reject: the rows keep theirs.
   Either way the waiting mark is cleared (the decision is kept on the row as lastDateChange). Nothing is sent to anyone. */
'use strict';
const A = require('./auto-common.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function d10(v){ const t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function namesOf(v){ return (Array.isArray(v) ? v : s(v).split(/[,;\/&]| and /)).map(function(x){ return low(typeof x === 'object' && x ? (x.name || x.email) : x); }).filter(Boolean); }
const D = { core: function(){ return A.core(); }, now: function(){ return Date.now(); } };   /* tests swap these */

/* may this person decide this job's waiting change? → '' or why not */
function mayDecide(role, me, p){
  if (role === 'admin') return '';
  const pm = s(p && (p.pm || p.projectManager));
  if ((role === 'pm' || role === 'apm') && p && me && (namesOf(pm).concat(namesOf(p.apm), namesOf(p.assistantPm)).indexOf(low(me)) >= 0)) return '';
  if (role === 'office' && p && !pm) return '';
  return 'Only an admin, this job’s PM / APM (or the office when the job has no PM) decides a sub’s new dates.';
}
async function onInboxDecision(card, dec, who){
  const meta = (card && card.meta) || {}, pid = s(meta.pid), ids = (Array.isArray(meta.ids) ? meta.ids : []).map(s).filter(Boolean);
  if (!pid || !ids.length || (dec !== 'approved' && dec !== 'rejected')) return { ok: false, error: 'nothing to do' };
  const C = D.core();
  let data = {}; try { data = await C.kvRead(['users', 'projects']); } catch (e) { return { ok: false, error: 'could not read the job' }; }
  const me = low(who && who.email), user = arr(data.users).find(function(u){ return low(u.email) === me; }) || null;
  const role = require('./apprinbox.js').roleOf(who, user), p = arr(data.projects).find(function(x){ return s(x.id) === pid; }) || null;
  const why = mayDecide(role, s(user && user.name) || s(who && who.name), p);
  if (why) return { ok: false, error: why };
  const at = new Date(D.now()).toISOString(), by = s(user && user.name) || s(who && who.name) || me, want = {}; ids.forEach(function(id){ want[id] = 1; });
  let n = 0;
  const r = await C.kvListUpdate('schedule', function(l){
    let ch = false;
    l.forEach(function(row, i){
      const m = row && want[s(row.id)] && s(row.pid || row.projectId || row.jobId) === pid ? row.pendingMove : null;
      if (!m || m.status !== 'waiting_pm') return;
      const o = Object.assign({}, row, { pendingMove: null, lastDateChange: { status: dec === 'approved' ? 'approved' : 'declined', date: d10(m.date), end: d10(m.end), by: s(m.by), at: s(m.at), decidedBy: by, decidedAt: at, via: 'approvals' }, updatedAt: at });
      if (dec === 'approved' && d10(m.date)) { o.date = d10(m.date) + s(row.date).slice(10); o.endDateSch = d10(m.end); o.movedBy = by; o.movedAt = at; }
      l[i] = o; n++; ch = true;
    });
    return ch ? { list: l, check: function(l2){ return !l2.some(function(x){ return x && want[s(x.id)] && x.pendingMove && x.pendingMove.status === 'waiting_pm'; }); }, result: n } : null;
  });
  return r && r.ok ? { ok: true, rows: n } : { ok: false, error: 'could not save the schedule — try again' };
}
module.exports = { D, mayDecide, onInboxDecision };
