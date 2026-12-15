/* reopenlead.js — patch REOPENLEAD (owner 12/15: "this job was marked lost but they contacted us and i opened it back up and its not
   showing all info in the crm as a lead estimating etc").
   THE CAUSE: a lead is marked Lost in several places and each leaves its own marks — the stage ('Lost'), the bid status
   (bidStatus 'Lost' / 'No bid', from 🧮 Estimating and the bid results), status 'lost' (LSA), notBidding / noBid, lostAt / lostReason,
   the Lead Inbox item ('dismissed' when the bid job was deleted with "also mark the lead Lost"), the bid portal job (archived by that
   same delete). Setting the stage back (the Leads list / drawer stage picker, a drag on the board) changed ONLY the stage, so the lead
   still read as closed everywhere that looks at the other marks: the Leads list hid it (shut()), 🧮 Estimating listed it as Lost,
   the counts / bid-due alerts / speed-to-lead skipped it. A reopened bid whose bid date had gone by was also hidden as "expired".
   THE FIX: reopening — a PERSON moving a lost lead to an open stage (or ↺ Reopen fully on a lead that still carries Lost marks) —
   clears every Lost mark on the lead in one save and keeps the history (archive, never purge): reopenHistory gets the old marks and
   the lost reason; the stage history and the activity get "↺ Reopened by <name> <date>". Then, for this lead only: its Lead Inbox
   item is restored if it was dismissed (an admin / the office — the server checks), its bid portal job is restored only if the Lost
   deleted it (logged on the job), a linked estimate set lost / declined with the Lost goes back to its earlier status. Nothing is sent
   to a customer or a sub. A reopened bid whose bid date already went by is not "expired" until a new bid date passes.
   API: window._gcLeadReopen = { lostish(l), apply(l, toStage, by, at), after(before, toStage, ctx), waivesDue(l, dueMs), bidFor(stage, l),
     stageForBid(bidStatus, l), lostReasonOf(l) } */
(function(W){
'use strict';
if (W._gcLeadReopen) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
function ms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : NaN; }
var LOST_ST = /^(lost|dead|declined|not\s*bidding|no\s*bid|dismissed)$/i;
var LOST_STAGE = /lost|dead|no ?bid|declin/i;
var OPEN_STAGES = ['New Lead', 'Contacted', 'Site Visit', 'On Portal', 'Estimating', 'Estimate Sent', 'Negotiating'];

/* a lead that still carries a Lost mark (archived / merged leads are the archive's business, not this) */
function lostish(l){
  if (!l || typeof l !== 'object' || l.archived === true || s(l.mergedInto) || l.converted) return false;
  if (LOST_STAGE.test(s(l.stage))) return true;
  if ([l.status, l.bidStatus, l.inboxState].some(function(v){ return LOST_ST.test(s(v)); })) return true;
  return !!(l.notBidding || l.noBid || l.dismissed);
}
function lostReasonOf(l){ return s(l && (l.lostReason || l.notBiddingReason)); }
/* the bid status that goes with an open stage */
function bidFor(stage, l){
  var was = s(l && l.bidStatusBeforeLost);
  if (was && !LOST_ST.test(was) && !/^won$/i.test(was)) return was;
  if (/^(Estimate Sent|Negotiating)$/.test(stage)) return 'Submitted';
  if (stage === 'Estimating') return 'Estimating';
  return 'Reviewing';
}
/* the stage before it was lost (its history), for a reopen from 🧮 Estimating's status picker */
function stageBefore(l){
  var h = arr(l && l.stageHistory);
  for (var i = h.length - 1; i >= 0; i--) { var x = h[i]; if (x && LOST_STAGE.test(s(x.to)) && OPEN_STAGES.indexOf(s(x.from)) > -1) return s(x.from); }
  return '';
}
function stageForBid(bidStatus, l){
  if (bidStatus === 'Estimating') return 'Estimating';
  if (bidStatus === 'Submitted') return 'Estimate Sent';
  return stageBefore(l) || (OPEN_STAGES.indexOf(s(l && l.stage)) > -1 ? s(l.stage) : 'Contacted');
}
function lostBy(l){ var h = arr(l && l.stageHistory); for (var i = h.length - 1; i >= 0; i--) { var x = h[i]; if (x && LOST_STAGE.test(s(x.to))) return s(x.by); } return s(l && l.notBiddingBy); }
function day(at){ var d = new Date(ms(at)); return isFinite(d.getTime()) ? (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() : ''; }

/* the save: every Lost mark off the lead (l is the copy being saved); returns the history entry */
function apply(l, to, by, at){
  if (!l || typeof l !== 'object') return null;
  at = s(at) || nowIso(); by = s(by) || 'GrayCo';
  if (OPEN_STAGES.indexOf(s(to)) < 0) to = OPEN_STAGES.indexOf(s(l.stage)) > -1 ? s(l.stage) : 'Contacted';
  var from = s(l.stage) || 'Lost';
  var e = { at: at, by: by, from: from, to: to, lostReason: lostReasonOf(l), lostAt: s(l.lostAt || l.notBiddingAt), lostBy: lostBy(l),
    was: { stage: s(l.stage), status: s(l.status), bidStatus: s(l.bidStatus), inboxState: s(l.inboxState), notBidding: !!l.notBidding, noBid: !!l.noBid, dismissed: !!l.dismissed, lostPortalJob: s(l.lostPortalJob) } };
  l.reopenHistory = arr(l.reopenHistory).concat([e]).slice(-30);
  l.stage = to; l.stageChangedAt = at;
  if (LOST_ST.test(s(l.status))) l.status = s(l.statusBeforeLost) && !LOST_ST.test(s(l.statusBeforeLost)) ? s(l.statusBeforeLost) : 'open';
  if (LOST_ST.test(s(l.bidStatus))) l.bidStatus = bidFor(to, l);
  if (LOST_ST.test(s(l.inboxState))) l.inboxState = l.pid ? 'job' : (s(l.pm || l.estimator) ? 'assigned' : 'new');
  /* cleared, not deleted: a merge with an older copy keeps a field this save no longer has (the old value lives in reopenHistory) */
  ['notBidding', 'noBid'].forEach(function(k){ if (k in l) l[k] = false; });
  ['notBiddingBy', 'notBiddingAt', 'notBiddingReason', 'lostAt', 'lostReason', 'statusBeforeLost', 'bidStatusBeforeLost', 'lostPortalJob'].forEach(function(k){ if (k in l) l[k] = ''; });
  if (l.dismissed && l.archived !== true && !s(l.mergedInto)) l.dismissed = false;
  l.reopenedAt = at; l.reopenedBy = by;
  if (!(l.stageHistory && arr(l.stageHistory).some(function(h){ return h && h.at === at && h.to === to && h.why === 'reopened'; })))
    l.stageHistory = arr(l.stageHistory).concat([{ from: from, to: to, at: at, by: by, why: 'reopened' }]).slice(-60);
  var txt = '↺ Reopened by ' + by + ' ' + day(at) + ' → ' + to + (e.lostReason ? ' (was lost: ' + e.lostReason.slice(0, 160) + ')' : '');
  if (!arr(l.activity).some(function(a){ return a && a.at === at && a.text === txt; })) l.activity = arr(l.activity).concat([{ type: 'stage', text: txt, at: at, by: by }]).slice(-200);
  l.updatedAt = at;
  return e;
}
/* a reopened bid: its old bid date does not make it "expired" — only a bid date after the reopen does */
function waivesDue(l, dueMs){ var r = ms(l && l.reopenedAt); return isFinite(r) && isFinite(dueMs) && r >= dueMs; }

/* ── after the save: the other stores, for this lead only ── */
function role(){ try { var m = W._gcMeNow; if (typeof W._gcRoleOf === 'function') return s(W._gcRoleOf(m)); return s(m && m.role); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function inboxItems(){
  var it = []; try { var st = W._gcLeadInbox && W._gcLeadInbox._test && W._gcLeadInbox._test.state && W._gcLeadInbox._test.state(); it = arr(st && st.items); } catch (e) {}
  if (!it.length) { try { var k = JSON.parse(W.localStorage.getItem('gc_ldi_cache_v2') || 'null'); it = arr(k && k.items); } catch (e) {} }
  return it;
}
function post(path, body){
  return W.fetch('/.netlify/functions/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function after(b, to, ctx){
  ctx = ctx || {}; var notes = [], jobs = [], at = nowIso();
  if (!b || !b.id) return Promise.resolve(notes);
  var note = function(t){ notes.push(t); };
  /* 1. the Lead Inbox item — un-dismissed only for this lead (the server allows an admin / the office) */
  try {
    var ib = s(typeof W._gcOwnInboxId === 'function' ? W._gcOwnInboxId(b) : b.inboxId);
    var item = ib ? inboxItems().filter(function(x){ return x && s(x.id) === ib; })[0] : null;
    if (item && s(item.status) === 'dismissed') {
      if ((isAdmin() || /office/i.test(role())) && W._gcLeadInbox && typeof W._gcLeadInbox.act === 'function') {
        W._gcLeadInbox.act({ id: ib, op: 'restore', leadId: s(b.id), why: 'lead reopened' }); item.status = s(item.leadId) ? 'imported' : 'new';
        note('Lead Inbox item restored');
      } else note('Lead Inbox item stays dismissed — an admin or the office can restore it');
    }
  } catch (e) {}
  /* 2. the bid portal job — only the one the Lost deleted ("Delete … + also mark the lead Lost") */
  var pj = s(b.lostPortalJob);
  if (pj) jobs.push(post('bid-hub', { op: 'restore', jobId: pj, why: 'lead reopened by ' + s(ctx.by || '') }).then(function(){ note('Bid portal job restored'); return true; },
    function(err){ note('Bid portal job not restored (' + s(err && err.message).slice(0, 80) + ') — restore it from 🗑 Deleted on the bid portal'); return false; }));
  /* 3. a linked estimate set lost / declined with the Lost → its earlier status */
  try {
    var lostT = ms(b.lostAt || b.notBiddingAt), E = arr(W._gcEstimatesState);
    var hit = E.filter(function(e){ return e && !e.deleted && !e._deleted && /^(lost|declined)$/i.test(s(e.status)) && (s(e.leadId) === s(b.id) || s(e.gdocLeadId) === s(b.id) || s(e.estinLeadId) === s(b.id) || (s(b.estimateId) && s(e.id) === s(b.estimateId)))
      && (s(e.statusBeforeLost) || (isFinite(lostT) && ms(e.statusAt || e.lostAt || e.updatedAt) >= lostT - 600000)); });
    if (hit.length && typeof W._gcSetEstimates === 'function') {
      var ids = {}; hit.forEach(function(e){ ids[s(e.id)] = 1; });
      W._gcSetEstimates(function(prev){ return arr(prev).map(function(e){ if (!e || !ids[s(e.id)] || !/^(lost|declined)$/i.test(s(e.status))) return e;
        var x = Object.assign({}, e), was = s(x.status); x.status = s(x.statusBeforeLost) || (s(x.sentAt) ? 'sent' : 'draft'); delete x.statusBeforeLost;
        x.statusHistory = arr(x.statusHistory).concat([{ from: was, to: x.status, at: at, by: s(ctx.by), why: 'lead reopened' }]).slice(-60); x.updatedAt = at; return x; }); });
      note('Estimate back to its earlier status');
    }
  } catch (e) {}
  /* 4. a pipeline job made from this lead and marked lost with it → bidding (a person's status change) */
  try {
    var P = arr(W._crm && W._crm.projects).filter(function(p){ return p && s(p.leadId) === s(b.id) && /^lost$/i.test(s(p.status)) && (!W._gcIsPipelineJob || W._gcIsPipelineJob(Object.assign({}, p, { status: 'bidding' }))); });
    if (P.length && typeof W._setProjects === 'function') {
      var pids = {}; P.forEach(function(p){ pids[s(p.id)] = 1; });
      try { if (typeof W._gcStatusIntent === 'function') W._gcStatusIntent(); } catch (e) {}
      W._setProjects(function(prev){ return arr(prev).map(function(p){ if (!p || !pids[s(p.id)] || !/^lost$/i.test(s(p.status))) return p; return Object.assign({}, p, { status: s(p.statusBeforeLost) || 'bidding', updatedAt: at, reopenedAt: at, reopenedBy: s(ctx.by) }); }); });
      note('Pipeline job back to bidding');
    }
  } catch (e) {}
  return Promise.all(jobs).then(function(){
    if (notes.length && typeof ctx.patch === 'function') { try { ctx.patch(function(x){ x.activity = arr(x.activity).concat([{ type: 'note', text: '↺ Reopen: ' + notes.join(' · '), at: at, by: s(ctx.by) }]).slice(-200); }); } catch (e) {} }
    return notes;
  });
}
W._gcLeadReopen = { lostish: lostish, apply: apply, after: after, waivesDue: waivesDue, bidFor: bidFor, stageForBid: stageForBid, lostReasonOf: lostReasonOf, OPEN: OPEN_STAGES.slice() };
try { console.log('[GC] patch REOPENLEAD: reopening a lost lead clears every Lost mark (history kept) — _gcLeadReopen'); } catch (e) {}
})(window);
