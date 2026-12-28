/* leadassign.js — patch LEADASSIGN (owner 12/14, Leads list: "I assigned some of these to Wesley and it still says Glenn"; a lead taken
   OFF the bid portal still said "On Portal"; a lead the owner expected on the portal said "New Lead").
   THE CAUSES: (1) the Leads list's 👤 assign saved the new person on the CRM lead only — its Lead Inbox item kept the old estimator —
   and the inbox import (fromItem) copied the item's estimator back over the lead each time the item changed on the server (the assign
   notice itself releases the item's hold and bumps it). The lead kept the person's assignedAt, so LEADKEEP (which restores only a
   NEWER person time) did not put it back. (2) "Take off bid portal" archived the bid job but nothing moved the lead's stage back, and
   the bid-portal check counted an archived job (status 'archived') as still on the portal.
   THE FIX (this file + tools/patch_LEADASSIGN.py + bid-inbox.js): a person's assignment is stamped (assignManual, assignedTo,
   assignedToAt) and sent to the Lead Inbox item too; an import / automation never overwrites a person-set assignee; at view time a lead
   whose stored field disagrees with the person's latest "Assigned to …" line shows that person (nothing is rewritten here). The portal
   stage follows the real bid-portal state at view time, both ways; taking a job off the portal moves its lead back to the stage it had
   before (a history line, by the person). Nothing posts to the bid portal by itself (owner rule 11/23, patch BIDAUTO): a bid lead not on
   the portal shows "Not on portal yet" with 📢 Post now (opens the existing Put on bid portal panel).
   API: window._gcLeadAsg = { isAuto(by), manual(l), info(l), who(l), stamp(l, name, email, by, at), keepOnImport(prev, it),
     stage(l, stored), portalOn(l), portalOff(jobId, leadId), postNote(l), ver() } */
(function(W){
'use strict';
if (W._gcLeadAsg) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function tms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function me(){ try { var u = typeof W._gcMeUser === 'function' && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} return 'CRM'; }
var AUTO = /^(auto|lead inbox|grayco|crm$|system|leadkeep)/i;
function isAuto(by){ return !s(by) || AUTO.test(s(by)); }

/* ── who a lead is assigned to ── */
function flow(){ return W._gcLeadFlow || null; }   /* patch ESTOFF */
function estV(l){ var F = flow(); return l ? (F ? F.est(l) : s(l.estimator)) : ''; }   /* the estimator, unless a person took them off / a role rule keeps them off */
function gone(l, n){ var F = flow(); return !!(F && F.core.isOff(l, n)); }
function stored(l){ return s(l && (l.pm || estV(l) || l.apm)); }
function manual(l){ return !!l && (l.assignManual === true || (!!s(l.assignedAt) && !isAuto(l.assignedBy))) && !!(stored(l) || s(l.assignedTo)); }
/* the latest person-made "Assigned to <name>" line in the lead's history */
function lastAct(l){
  var a = arr(l && l.activity), best = null;
  for (var i = a.length - 1; i >= 0; i--) { var x = a[i]; if (!x || x.type !== 'assign' || isAuto(x.by)) continue;
    var m = /^Assigned to (.+?)\s*$/.exec(s(x.text)); if (!m) continue; best = { name: s(m[1]), at: s(x.at), by: s(x.by) }; break; }
  return best;
}
var MEMO = {}, MN = 0;
function info(l){
  if (!l) return { who: '', src: 'none', est: '' };
  var k = s(l.id) + '|' + s(l.updatedAt || l.savedAt) + '|' + stored(l) + '|' + s(l.assignedTo) + '|' + s(l.estimator) + '|' + arr(l.activity).length + '|' + (flow() ? flow().sig(l) : '');
  if (MEMO[k]) return MEMO[k]; if (++MN > 5000) { MEMO = {}; MN = 0; }
  var st = stored(l), at = tms(l.assignedAt), r = null;
  /* 1. the person-set assignee stamped on the lead (patch LEADASSIGN), unless a newer assignment replaced it */
  if (s(l.assignedTo) && l.assignManual === true && tms(l.assignedToAt) >= at - 2000 && low(l.assignedTo) !== low(st) && !gone(l, l.assignedTo)) r = { who: s(l.assignedTo), src: 'manual' };
  /* 2. older leads: the latest "Assigned to …" by a person, when the stored field was overwritten without a newer assignment */
  if (!r) { var la = lastAct(l); if (la && la.name && !gone(l, la.name) && low(la.name) !== low(st) && tms(la.at) >= at - 2000 && !(s(l.pm) && low(la.name) === low(l.estimator))) r = { who: la.name, src: 'event', at: la.at }; }
  if (!r) r = { who: st, src: st ? 'stored' : 'none' };
  /* the small second line: the estimator, when someone else is the assignee (never the name an override replaced) */
  r.est = r.src === 'stored' && estV(l) && low(estV(l)) !== low(r.who) ? estV(l) : '';
  return (MEMO[k] = r);
}
function who(l){ return info(l).who; }
function emailOf(name){ try { if (W._gcBidRole && W._gcBidRole.emailOf) { var e = s(W._gcBidRole.emailOf(name)); if (e) return low(e); } } catch (e) {}
  try { var u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.name) === low(name); })[0]; if (u && s(u.email)) return low(u.email); } catch (e) {} return ''; }
/* a person's assignment, on the copy being saved */
function stamp(l, name, email, by, at){
  if (!l || !s(name)) return l; at = s(at) || nowIso();
  l.assignedTo = s(name); l.assignedToEmail = low(email) || emailOf(name); l.assignedToAt = at; l.assignManual = true; l.assignedAt = at; l.assignedBy = s(by) || me();
  return l;
}
/* the Lead Inbox import: true = the item may set the lead's estimator (nobody set one by hand, or the item carries a NEWER person choice) */
function keepOnImport(prev, it){
  if (!prev || !manual(prev)) return false;
  if (it && it.assignManual === true && tms(it.assignedAt) > tms(prev.assignedAt)) return false;
  return true;
}

/* ── the bid portal, as it really is ── */
var OFF = {}, VER = 0;
function jobsNow(){ try { return W._gcBidPost && typeof W._gcBidPost.jobsNow === 'function' ? W._gcBidPost.jobsNow() : null; } catch (e) { return null; } }
function jobLive(j){ return !!j && !!s(j.id) && !OFF[s(j.id)] && !j.deleted && !j.archived && !j.draft && !j.autoDraft && low(j.visibility) !== 'draft' && !/archiv|delet|closed|cancel|void/.test(low(j.status)); }
function portalOn(l){
  var J = jobsNow(); if (!Array.isArray(J)) return null;   /* not known yet: the stored stage stays */
  var PS = W._gcPortalStage, projs = arr(W._crm && W._crm.projects), list = J.filter(jobLive);
  var j = null; try { j = PS && PS.jobFor ? PS.jobFor(l, list, projs) : null; } catch (e) { j = null; }
  if (!j) j = list.filter(function(x){ return s(x.crmLeadId) === s(l.id) || (s(l.bidPortalJob) && s(x.id) === s(l.bidPortalJob)); })[0] || null;
  return j && jobLive(j) ? j : false;
}
var EARLY = { 'New Lead': 1, 'Contacted': 1, 'Site Visit': 1 };
function before(l){ var h = arr(l.stageHistory); for (var i = h.length - 1; i >= 0; i--) { var x = h[i]; if (x && s(x.to) === 'On Portal' && s(x.from) && s(x.from) !== 'On Portal') return s(x.from); } return 'New Lead'; }
/* the stage the list shows: the stored one, unless the bid portal says otherwise */
function stage(l, st){
  if (!l || (st !== 'On Portal' && !EARLY[st])) return st;
  var on = portalOn(l); if (on === null) return st;
  if (st === 'On Portal' && !on) return before(l);
  if (EARLY[st] && on) return 'On Portal';
  return st;
}
/* "Take off bid portal": the lead moves back to the stage it had before it was posted (a person's history line) */
function portalOff(jobId, leadId){
  jobId = s(jobId); if (jobId) OFF[jobId] = 1; VER++;
  var J = arr(jobsNow()), job = J.filter(function(x){ return x && s(x.id) === jobId; })[0] || null;
  var match = function(l){ return !!l && ((leadId && s(l.id) === s(leadId)) || (jobId && (s(l.portalStageJob) === jobId || s(l.bidPortalJob) === jobId || s(l.subPortal && l.subPortal.jobId) === jobId)) || (job && s(job.crmLeadId) && s(job.crmLeadId) === s(l.id))); };
  var at = nowIso(), by = me(), n = 0;
  var UIL = W._gcLeadsUI;
  if (UIL && typeof UIL.portalBack === 'function') {   /* the Leads screen's own save: the row changes at once */
    arr(W._crm && W._crm.leads).forEach(function(l){ if (match(l) && s(l.stage) === 'On Portal') { n++; try { UIL.portalBack(s(l.id), before(l), jobId); } catch (e) {} } });
  } else if (typeof W._setLeads === 'function') {
    try { W._setLeads(function(prev){ if (!Array.isArray(prev)) return prev; return prev.map(function(l){ if (!match(l) || s(l.stage) !== 'On Portal') return l;
      var x = Object.assign({}, l), to = before(l); x.stage = to; x.stageChangedAt = at; x.updatedAt = at; x.portalOffAt = at; x.portalOffJob = jobId;
      x.stageHistory = arr(l.stageHistory).concat([{ from: 'On Portal', to: to, at: at, by: by, jobId: jobId, why: 'taken off the bid portal' }]).slice(-60); n++; return x; }); }); } catch (e) {}
  }
  try { if (W._gcLeadsUI && W._gcLeadsUI.redraw && D.getElementById('gc-leads-hub')) W._gcLeadsUI.redraw(); } catch (e) {}
  try { W.dispatchEvent(new CustomEvent('gc-lead-portal-off', { detail: { jobId: jobId, leadId: s(leadId), moved: n } })); } catch (e) {}
  return n;
}
/* a bid lead that is not on the portal: why, and 📢 Post now (only for people who may post it) */
function postNote(l, st){
  try {
    if (!l || !EARLY[st] || l.noBid || l.dismissed || l.archived) return '';
    if (!(W._gcBidRole && W._gcBidRole.isBid && W._gcBidRole.isBid(l))) return '';
    if (portalOn(l) !== false) return '';
    var BP = W._gcBidPost; if (!BP || !BP.canPost || !BP.canPost({ leadId: l.id })) return '';
    return '<div class="gclu-nt" data-gcla-why="' + esc(l.id) + '" title="Nothing goes on the bid portal by itself (owner rule) — a person posts it">Not on portal yet: a person posts it <button type="button" class="gclu-lnk" data-gcla-post="' + esc(l.id) + '">📢 Post now</button></div>';
  } catch (e) { return ''; }
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcla-post]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  try { if (W._gcBidPost && W._gcBidPost.open) W._gcBidPost.open({ leadId: b.getAttribute('data-gcla-post') }); } catch (e) {}
}, true);
var JREF = null;
function ver(){ var J = jobsNow(); if (J !== JREF) { JREF = J; VER++; } return VER; }

W._gcLeadAsg = { isAuto: isAuto, manual: manual, info: info, who: who, stamp: stamp, emailOf: emailOf, keepOnImport: keepOnImport, lastAct: lastAct,
  stage: stage, portalOn: portalOn, portalOff: portalOff, postNote: postNote, ver: ver, jobLive: jobLive };
})(window);
