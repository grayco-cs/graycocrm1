/* __GC_PATCH_MYSCOPE__ — patch MYSCOPE (owner 12/8: "Estimator shouldn't get messages for other people's jobs; he should only get his
   jobs he's bidding on, that's it. Everyone's pages need to be specific for their business, not everyone's.").
   HIDE ON SCREEN (owner decision: the server lock is a later project). Who is scoped, by POSITION (GC.position(), patch POSACCESS —
   the same derive() the server's _lib/myscope.js uses), never by a name:
     estimator family  Estimator, Senior Estimator
     pm family         Project Manager, Senior PM, Assistant PM, Insurance PM, Senior Insurance PM
     field family      Superintendent, Field Supervisor / Foreman / Crew Lead, Field Technician / Laborer, Environmental Technician
   Never scoped: Owners and Executives (admin), the office, the Mitigation Manager (jobs: company), the Marketing Manager, an unknown
   role. An admin's 👁 View as follows the role viewed.
   What a scoped person sees by default (no "everyone's" switch unless their position's job scope is all / company):
     • 📐 Estimates — the estimates on their own jobs (the Projects screen's own test, window._gcProjScope), on their own leads,
       or that they wrote / are the estimator of (templates stay);
     • 💬 Messages — the conversations of their own jobs (a PM: as before; an Estimator / field person: no longer every job);
     • 📅 Schedule (estimators; since OWN1209 12/9 PMs, Senior PMs, Superintendents / Foremen too) — the items of their own jobs, items naming them, items with no job;
     • ◈ Leads (patch LROLEVIEW's scope, edited in place) — every Estimator (the Senior Estimator seat too): only the bids assigned to
       him — a held / unassigned bid is for the owners / office; an insurance PM: his own leads unless he holds the Senior Insurance PM seat.
   Projects already follow window._gcProjVisible (PM / APM / superintendent / estimator: their own jobs) — unchanged.
   API: window._gcMyScope = { on(), family(), jobs(list), jobIds(), estMine(e), schedMine(r), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_MYSCOPE__) return; W.__GC_PATCH_MYSCOPE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var FAM = { estimator: 'estimator', senior_estimator: 'estimator', pm: 'pm', senior_pm: 'pm', apm: 'pm', insurance_pm: 'pm', senior_insurance_pm: 'pm',
  superintendent: 'field', field_supervisor: 'field', field_tech: 'field', env_tech: 'field' };
/* the role-profile labels (patch RP / 👁 View as) */
var ROLE_FAM = { 'estimator': 'estimator', 'project manager': 'pm', 'assistant pm': 'pm', 'insurance': 'pm', 'superintendent': 'field', 'field supervisor': 'field' };
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function officeFull(){ try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function vasLabel(){ try { return W._gcVAS && W._gcVAS.active() ? s(W._gcVAS.label()) : ''; } catch (e) { return ''; } }
function family(){
  var va = vasLabel(); if (va) return ROLE_FAM[low(va)] || '';
  if (realAdmin() || officeFull()) return '';
  var id = '', jobs = '';
  try { var p = W.GC && typeof W.GC.position === 'function' ? W.GC.position() : null; id = s(p && p.id); jobs = W.GC && typeof W.GC.scope === 'function' ? s(W.GC.scope('jobs')) : ''; } catch (e) {}
  if (id === 'owner' || id === 'executive' || /^office/.test(id) || id === 'mitigation_manager' || id === 'marketing_manager') return '';
  if (FAM[id]) return jobs === 'all' || jobs === 'company' ? '' : FAM[id];
  var r = ''; try { r = low(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) {}
  return ROLE_FAM[r] || '';
}
function on(){ return !!family(); }
function viewer(){ try { return (W._gcProjViewer && W._gcProjViewer()) || W._gcMeNow || null; } catch (e) { return W._gcMeNow || null; } }
function sameMe(v){ var me = viewer(); v = low(v); return !!v && !!me && (v === low(me.name) || v === low(me.email)); }
function projects(){ return arr(W._crm && W._crm.projects); }
var IDS = { at: 0, v: null };
function jobIds(){
  if (IDS.v && Date.now() - IDS.at < 1500) return IDS.v;
  var m = {}; try { (W._gcProjScope ? W._gcProjScope(projects()) : []).forEach(function(p){ if (p && p.id) m[String(p.id)] = 1; }); } catch (e) {}
  IDS = { at: Date.now(), v: m }; return m;
}
function jobs(list){ list = arr(list); if (!on()) return list; var m = jobIds(); return list.filter(function(p){ return p && m[String(p.id)]; }); }
function leadMine(id){
  id = s(id); if (!id) return false;
  var l = arr(W._crm && W._crm.leads).filter(function(x){ return x && (s(x.id) === id || s(x.inboxId) === id); })[0]; if (!l) return false;
  try { return !W._gcLeadScope || !!W._gcLeadScope.has(l); } catch (e) { return false; }
}
function estMine(e){
  if (!e) return false;
  if (e.isTemplate) return true;
  if ([e.estimator, e.estimatorEmail, e.estimatorName, e.createdBy, e.by, e.preparedBy, e.author].some(sameMe)) return true;
  var pid = s(e.pid || e.projectId || e.jobId); if (pid && jobIds()[pid]) return true;
  return leadMine(e.leadId || e.lead);
}
function schedMine(r){
  if (!r) return false;
  var pid = s(r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId));
  if (!pid) return true;
  if (jobIds()[pid]) return true;
  var who = [r.assignee, r.who, r.person, r.by, r.createdBy, r.owner, r.staff, r.email].concat(arr(r.crew), arr(r.people), arr(r.assignees));
  return who.some(function(x){ return sameMe(x && typeof x === 'object' ? (x.email || x.name) : x); });
}

/* 📐 Estimates: the list is grouped by job right before the table draws it — filter it first */
(function wrapEst(){
  var f = W._gcGroupEstimatesByJob; if (typeof f !== 'function') { later(wrapEst, 500); return; }
  if (f.__myscope) return;
  var w = function(list){ try { if (on()) list = arr(list).filter(estMine); } catch (e) {} return f.call(this, list); };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; }); w.__myscope = 1; W._gcGroupEstimatesByJob = w;
})();
/* 📅 Schedule: their jobs' items, items naming them, items with no job — the estimator family, and (patch OWN1209, owner 12/9: "pms can
   only see their jobs on schedule") the PM family (Senior PM included) and the Superintendent / Field Supervisor (Foreman) too: the earlier
   "a PM sees every job to plan crews" exception is gone. Owners, Executives, the office: everything (family() is ''). */
function schedScoped(){
  var f = family(); if (f === 'estimator' || f === 'pm') return true; if (f !== 'field') return false;
  if (vasLabel()) return true;   /* View as Superintendent / Field Supervisor */
  var id = ''; try { var p = W.GC && typeof W.GC.position === 'function' ? W.GC.position() : null; id = s(p && p.id); } catch (e) {}
  return id ? (id === 'superintendent' || id === 'field_supervisor') : true;
}
var SCHED_C = typeof WeakMap === 'function' ? new WeakMap() : null;
(function wrapSched(n){
  var V = W._gcSchedVisible; if (typeof V !== 'function') { if ((n || 0) < 40) later(function(){ wrapSched((n || 0) + 1); }, 500); return; }
  if (V.__myscope) return;
  var V2 = function(list){
    var out = V.apply(this, arguments);
    try {
      if (!Array.isArray(out) || !schedScoped()) return out;
      var me = viewer(), key = Object.keys(jobIds()).join(',') + '|' + low(me && me.name) + '|' + low(me && me.email) + '|' + family();
      var c = SCHED_C && SCHED_C.get(out); if (c && c.key === key) return c.val;   /* the same answer for the same list: the screens' caches hold */
      var val = out.filter(schedMine); if (SCHED_C) SCHED_C.set(out, { key: key, val: val });
      return val;
    } catch (e) { return out; }
  };
  Object.keys(V).forEach(function(k){ V2[k] = V[k]; }); V2.__myscope = 1; W._gcSchedVisible = V2;
})();
/* 📱 the app's bid filter (APPLEADS _gcAppLeadOk: the Leads list, This week, the 🧲 sheet, the calendar's bid entries): an Estimator —
   the Senior Estimator seat too (coordinator 12/8) — only the bids assigned to him (◈ Leads' own test); a non-bid / the desktop: as before */
(function wrapAppOk(n){
  var F = W._gcAppLeadOk; if (typeof F !== 'function') { if ((n || 0) < 40) later(function(){ wrapAppOk((n || 0) + 1); }, 500); return; }
  if (F.__myscope) return;
  var busy = false;
  var F2 = function(l, u){
    var ok = F.apply(this, arguments);
    if (busy) return ok;
    busy = true;
    try {
      if (!ok || u || family() !== 'estimator') return ok;
      if (F(l, { role: 'Superintendent' }) !== false) return ok;   /* not a bid in the app (or the desktop): unchanged */
      var LS = W._gcLeadScope; return LS && typeof LS.has === 'function' ? !!LS.has(l) : ok;
    } catch (e) { return ok; } finally { busy = false; }
  };
  Object.keys(F).forEach(function(k){ F2[k] = F[k]; }); F2.__myscope = 1; W._gcAppLeadOk = F2;
})();

W._gcMyScope = { on: on, family: family, jobs: jobs, jobIds: jobIds, estMine: estMine, schedMine: schedMine,
  state: function(){ return { family: family(), jobs: Object.keys(jobIds()).length }; } };
try { console.log('[GC] 🎯 My work only (patch MYSCOPE) — _gcMyScope.state()'); } catch (e) {}
})(window);
