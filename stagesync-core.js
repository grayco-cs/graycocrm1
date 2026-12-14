/* stagesync-core.js — patch STAGESYNC (owner 12/14, a commercial job at 90 % showed "Scheduled / mobilizing — now" in the portal:
   "shouldn't this update to active when it's active or over 0% in CRM too").

   ONE rule for "where the job is", used by the CRM page (index.html loads /stagesync-core.js → window.GCStageSync) and the
   customer portal server (netlify/functions/portal.js requires it), so the two never disagree. Pure: no network, no storage,
   nothing is ever sent to anybody.

   The stage list is the portal's homeowner list (index 0..8):
     0 Lead · 1 Contacted · 2 Appointment booked · 3 Estimate sent · 4 Contract signed + scheduled · 5 In progress ·
     6 Punch list · 7 Final invoice · 8 Closed
   A GC / commercial job shows the same place with its own names (GC_STAGES, gcIndex): 5 → In progress, 6 → Punch list,
   7 → Pay application / final invoice, 8 → Closed.

   The progress rule (fromProgress):
     · progress > 0 % and < 100 %  → In progress (5)
     · progress = 100 %            → Punch list (6) while punch items are open, else Final invoice / pay application (7)
     · Closed (8) is never reached by progress or remembered — only the job's PM closes a job (✅ Complete); nothing here writes a
       job status (Complete / Closed / Completed or any other) — only pct, stageSync, stageLog and a log line
     · 0 % gives nothing: a job dragged back to 0 % keeps its stage (a person can set it)
   Never backward automatically: the stage is the LATER of what the job already says (its status, its CRM stage, a final
   invoice, a person's earlier pick, the stage remembered at the last progress move — project.stageSync) and the progress rule.
   A person's pick (project.portalStage, with project.portalStagePct = the progress when it was picked) always wins until the
   progress changes again; an older pick saved before this patch (no portalStagePct) counts as "already set" (a floor).
   Old jobs need no fix-up: the stage is worked out on every read from the job's progress. */
(function(root, factory){
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.GCStageSync = m;
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
var STAGES = ['Lead', 'Contacted', 'Appointment booked', 'Estimate sent', 'Contract signed + scheduled', 'In progress', 'Punch list', 'Final invoice', 'Closed'];
var GC_STAGES = ['Bid submitted', 'Awarded / subcontract signed', 'Scheduled / mobilizing', 'In progress', 'Punch list', 'Pay application / final invoice', 'Closed'];
var IN_PROGRESS = 5, PUNCH = 6, FINAL = 7, CLOSED = 8;
/* the CRM's job stages (patch AUT3 keys) → the portal's place */
var AUT_STAGE = { signed: 4, materials: 4, in_progress: 5, inspection: 5, substantial: 6, complete: 7 };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v).replace(/[%,\s]/g, '')); return isFinite(n) ? n : 0; }
function arr(v){ return Array.isArray(v) ? v : []; }
function ymdToday(){ var d = new Date(Date.now()); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function ymd(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }

/* the job's progress, 0..100 (the CRM's pct; a CompanyCam / imported progress when pct was never set) */
function pctOf(p){
  if (!p) return 0;
  var v = p.pct != null && p.pct !== '' ? p.pct : (p.ccProgressPct != null && p.ccProgressPct !== '' ? p.ccProgressPct : p.progress);
  return Math.max(0, Math.min(100, Math.round(num(v))));
}
function fromProgress(pct, openPunch){
  pct = num(pct);
  if (!(pct > 0)) return -1;
  if (pct < 100) return IN_PROGRESS;
  return openPunch ? PUNCH : FINAL;
}
/* a person's stage pick: { i, pct } (pct null = picked before this patch) — or null for Automatic */
function pickOf(p){
  var o = p && p.portalStage;
  if (o == null || o === '' || o === 'auto') return null;
  var i = typeof o === 'number' ? o : (/^\d+$/.test(s(o)) ? +s(o) : STAGES.map(low).indexOf(low(o)));
  if (!(i >= 0 && i < STAGES.length)) return null;
  var pp = p.portalStagePct;
  return { i: i, pct: pp == null || pp === '' ? null : Math.round(num(pp)) };
}
/* the stage remembered at the last progress move / pick (never backward from it) */
function memOf(p){
  var m = p && p.stageSync;
  if (!m || typeof m !== 'object') return -1;
  var i = Math.round(num(m.i));
  return i >= 0 && i < STAGES.length && m.i != null ? Math.min(i, FINAL) : -1;   /* owner: only the PM's ✅ Complete closes a job — a remembered stage is never Closed */
}
/* is a punch item still open (the portal's "punch" list and the CRM's punch list) */
function punchOpen(items, pid){
  pid = s(pid);
  return arr(items).some(function(x){
    if (!x || x.deleted === true || x.archived === true) return false;
    var xp = s(x.pid || x.projectId || x.jobId || x.project_id); if (xp !== pid) return false;
    if (x.done === true) return false;
    return !/complete|done|closed/.test(low(x.status));
  });
}

/* what the job says without the progress rule and without a person's pick (the portal's rule before this patch, minus its own
   progress guesses — the 95 % "punch" guess is gone: progress is the rule below).
   ctx: { finals: number of final invoices, finalOpen: a final invoice still has a balance, openPunch, proposals, leadStage } */
function baseIndex(p, ctx){
  ctx = ctx || {};
  var st = low(p.status), finals = num(ctx.finals), finalOpen = !!ctx.finalOpen;
  if (AUT_STAGE[s(p.jobStage)] != null && !/lost|dead|cancel|complete|closed|done|paid/.test(st)) {
    var a = AUT_STAGE[s(p.jobStage)];
    if (a === FINAL) return finals && !finalOpen ? CLOSED : FINAL;
    return Math.max(a, ctx.openPunch ? PUNCH : 0);
  }
  if (/complete|closed|done|paid/.test(st) || p.paidInFull === true) return finalOpen ? FINAL : CLOSED;
  if (finals) return finalOpen ? FINAL : CLOSED;
  if (/active|approved|progress|on_hold|hold|contract|scheduled/.test(st)) {
    if (ctx.openPunch) return PUNCH;
    var today = ymdToday(), start = ymd(p.startDate);
    if (pctOf(p) > 0 || (start && start <= today)) return IN_PROGRESS;
    if (/approved|contract|scheduled/.test(st) || (start && start > today)) return 4;
    return IN_PROGRESS;
  }
  if (num(ctx.proposals) > 0 || /estimat|sent|negotiat/.test(st)) return 3;
  var ls = low(ctx.leadStage);
  if (/estimate|negotiat/.test(ls)) return 3;
  if (/site|visit|appoint/.test(ls) || p.appointmentAt || p.siteVisit) return 2;
  if (/contact/.test(ls) || (Array.isArray(p.followUps) && p.followUps.length)) return 1;
  return 0;
}
function dead(p){ return /lost|dead|cancel|declin|void/.test(low(p && p.status)); }

/* THE rule → { i, name, gcName, why, pct, auto } — auto = the stage with no person's pick */
function stageOf(p, ctx){
  p = p || {}; ctx = ctx || {};
  var pct = pctOf(p), pick = pickOf(p), base = baseIndex(p, ctx);
  var prog = dead(p) ? -1 : fromProgress(pct, !!ctx.openPunch);
  var floor = Math.max(base, memOf(p));
  var auto = Math.max(floor, prog), autoWhy = prog >= 0 && prog >= floor ? 'progress ' + pct + '%' : (memOf(p) > base ? 'kept (never moves back by itself)' : 'the job');
  var i = auto, why = autoWhy;
  if (pick) {
    if (pick.pct != null && pick.pct === pct) { i = pick.i; why = 'set by a person'; }
    else if (pick.pct == null) { i = Math.max(auto, pick.i); why = i === pick.i ? 'set by a person' : autoWhy; }
    else { i = Math.max(auto, memOf(p) >= 0 ? -1 : pick.i); why = autoWhy; }   /* the progress moved since the pick: the rule again (the pick lives on in stageSync) */
  }
  return { i: i, name: STAGES[i], gcName: GC_STAGES[gcIndex(i)], why: why, pct: pct, auto: auto, autoName: STAGES[auto] };
}
/* the homeowner place → the GC / commercial list (the portal's own mapping) */
function gcIndex(h, p, steps){
  if (h <= 3) return 0;
  if (h === 4) { var st = p ? ymd(p.startDate) : ''; return p ? (st || (steps && steps.length) ? 2 : 1) : 2; }
  return Math.min(6, h - 2);
}
/* the CRM, the moment the progress changes (old → new): the fields to save on the job, or null when the stage stays the same.
   The stage is remembered (stageSync) so a later drag back to 0 % does not move it backward; a person's pick made at another
   progress gives way (the pick itself stays in portalStage as history; the remembered stage keeps it as a floor). */
function onProgress(p, newPct, ctx, by){
  p = p || {};
  var before = stageOf(p, ctx);
  var q = Object.assign({}, p, { pct: Math.max(0, Math.min(100, Math.round(num(newPct)))) });
  var mem = Math.min(Math.max(memOf(p), before.i), FINAL);   /* whatever the customer saw a moment ago is the floor (never Closed: only the PM closes a job) */
  q.stageSync = { i: mem };
  var after = stageOf(q, ctx);
  var at = new Date(Date.now()).toISOString();
  var rec = { i: after.i, name: after.name, pct: q.pct, at: at, by: s(by) || 'progress', from: before.i };
  var patch = { stageSync: rec };
  if (after.i !== before.i) patch.stageLog = arr(p.stageLog).concat([{ at: at, by: s(by), from: before.name, to: after.name, pct: q.pct, why: 'progress ' + q.pct + '%' }]).slice(-40);
  return { changed: after.i !== before.i, before: before, after: after, patch: patch };
}
/* a person picked a stage (i, or '' / 'auto' for Automatic): the fields to save with it */
function onPick(p, i, by){
  var at = new Date(Date.now()).toISOString(), pct = pctOf(p);
  if (i === '' || i === 'auto' || i == null) return { portalStagePct: '', stageSync: null, stageLog: arr(p && p.stageLog).concat([{ at: at, by: s(by), to: 'Automatic', pct: pct, why: 'set by a person' }]).slice(-40) };
  i = Math.round(num(i));
  return { portalStagePct: pct, stageSync: { i: i, name: STAGES[i], pct: pct, at: at, by: s(by) || 'person' },
    stageLog: arr(p && p.stageLog).concat([{ at: at, by: s(by), to: STAGES[i], pct: pct, why: 'set by a person' }]).slice(-40) };
}
/* ── patch STAGESYNC (owner add-on 12/14): a 1-day grace before progress-triggered billing ──
   When the progress rises past a billing point (a draw milestone or 100 %), the draw / final invoice — drafting it, its approval
   card, the portal, any customer notice — waits 24 h; when that lands in the customer quiet hours (7 PM–7 AM Central) it waits to
   7 AM. project.billGrace = { state: 'wait' | 'hold' | 'released' | 'cancelled', from, pct, point, at, until, by, byEmail, … }.
   Dragging back below the point cancels it; Hold keeps it until a person presses Send now / Undo. After it the job bills exactly as
   it did before (the same switches, the same approvals). */
var GRACE_MS = 24 * 3600e3, QUIET_FROM = 19, QUIET_TO = 7, TZ = 'America/Chicago';
function centralParts(ms){
  try {
    var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function(x){ o[x.type] = x.value; });
    return { h: (+o.hour) % 24, m: +o.minute, sec: +o.second };
  } catch (e) { var d = new Date(ms - 6 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), sec: d.getUTCSeconds() }; }
}
function quiet(ms){ var h = centralParts(ms).h; return h >= QUIET_FROM || h < QUIET_TO; }
function graceUntil(atMs){
  var t = num(atMs) + GRACE_MS;
  if (!quiet(t)) return t;
  for (var i = 0; i < 60 && centralParts(t).h !== QUIET_TO; i++) t += 15 * 60e3;   /* to the 7 o'clock hour, Central */
  var c = centralParts(t); return t - (c.m * 60e3 + c.sec * 1e3) - (t % 1000);
}
function drawPoints(p){
  var raw = String(p && p.drawSchedule || '').split('/').map(function(x){ return parseFloat(String(x).replace('%', '')); }).filter(function(n){ return n > 0; });
  var sum = raw.reduce(function(a, b){ return a + b; }, 0); if (!raw.length || Math.abs(sum - 100) > 0.51) raw = [50, 50], sum = 100;
  var cum = 0; return raw.map(function(x){ cum += x; return Math.round(cum / sum * 100); });
}
/* the billing points crossed going up from → to (the caller may add the CRM's own milestones) */
function pointsCrossed(p, from, to, extra){
  var pts = drawPoints(p).concat(arr(extra).map(function(m){ return Math.round(num(m && typeof m === 'object' ? m.at : m)); })).concat([100]);
  return pts.filter(function(x, i, l){ return x > 0 && x <= 100 && l.indexOf(x) === i && from < x && to >= x; }).sort(function(a, b){ return a - b; });
}
function billable(p){ return !!p && (num(p.contract) > 0 || !!p.drawPlan) && !p.importedHistory && !p.noAutomations; }
function graceActive(p, now){
  var g = p && p.billGrace; if (!g || typeof g !== 'object') return false;
  if (g.state === 'hold') return true;
  return g.state === 'wait' && num(now == null ? Date.now() : now) < Date.parse(g.until || 0);
}
function graceDue(p, now){ var g = p && p.billGrace; return !!(g && g.state === 'wait' && num(now == null ? Date.now() : now) >= Date.parse(g.until || 0)); }
/* the progress moved from → to: { billGrace } to save, or null (nothing to hold / nothing changes) */
function graceOnMove(p, from, to, opt){
  opt = opt || {}; from = num(from); to = num(to);
  var now = num(opt.now) || Date.now(), g = p && p.billGrace, live = !!(g && (g.state === 'hold' || g.state === 'wait'));
  if (live && to < from) {
    var base = num(g.from), left = pointsCrossed(p, base, to, opt.milestones);
    if (!left.length) return { billGrace: Object.assign({}, g, { state: 'cancelled', pct: to, endedAt: new Date(now).toISOString(), endedBy: s(opt.by), why: 'progress back to ' + to + '%' }) };
    return { billGrace: Object.assign({}, g, { pct: to, point: left[0], top: to >= 100 ? 100 : left[left.length - 1] }) };
  }
  if (!(to > from) || !billable(p)) return null;
  var crossed = pointsCrossed(p, from, to, opt.milestones); if (!crossed.length) return null;
  var start = live ? num(g.from) : from, point = live ? Math.min(num(g.point) || 100, crossed[0]) : crossed[0];
  return { billGrace: { state: live && g.state === 'hold' ? 'hold' : 'wait', from: start, pct: to, point: point, top: Math.max(to >= 100 ? 100 : crossed[crossed.length - 1], live ? num(g.top) : 0),
    at: new Date(now).toISOString(), until: new Date(graceUntil(now)).toISOString(), by: s(opt.by), byEmail: s(opt.email) } };
}
return { GRACE_MS: GRACE_MS, graceUntil: graceUntil, quiet: quiet, pointsCrossed: pointsCrossed, graceActive: graceActive, graceDue: graceDue, graceOnMove: graceOnMove, billable: billable,
  STAGES: STAGES, GC_STAGES: GC_STAGES, AUT_STAGE: AUT_STAGE, IN_PROGRESS: IN_PROGRESS, PUNCH: PUNCH, FINAL: FINAL, CLOSED: CLOSED,
  pctOf: pctOf, fromProgress: fromProgress, pickOf: pickOf, punchOpen: punchOpen, baseIndex: baseIndex, stageOf: stageOf, gcIndex: gcIndex,
  onProgress: onProgress, onPick: onPick };
});
