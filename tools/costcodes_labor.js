/* ============================================================================
   GrayCo — the time clock's JOB PICKER (patch COSTCODES, labor): which job each person's clocked time goes to.
   · On clock-in (the automatic one on load, or ⏱ in GrayCo Field) today's punch gets its first job: the job picked on the ⏱
     tile, else the job the person is on today's schedule for. Its labor code comes from that schedule entry's trade (the
     server falls back to the person's default code; a PM can change any of it on the job's 💲 Cost codes → Assign).
   · "⏱ On: <job> · Switch" (bottom left, desktop and phone) → pick another job: the current job's time ends now and the new
     one starts now — still ONE punch for the day (punch.jobSegs = [{ pid, at, code, by }]), so payroll hours do not change.
     "No job" (shop / office / driving) is a choice too. Old punches without a job stay unassigned.
   · Nothing about pay is here: rates are never read or shown on this page; the $ is worked out on the server.
   · Clocking out (owner 12/13: closing or reloading the app no longer clocks anyone out): "⏹ Clock out for today" on the ⏱
     sheet, the field app's ⏱ "Clock out" tile (ends the Site Book day too), a texted "out" (TEXTOUT), or the automatic end-of-day clock-out on the server (STAYIN, hourly people, every 2 min).
     The safety net for anything left open: a person's own punch still open from an earlier day is closed at 5:00 PM (or at its
     clock-in if that was later) the next time they open the app, marked autoOut + needsReview for the office (🕐 Timesheets).
   · patch CLOCKJOB (owner 12/28): choosing the job is part of the DAILY CLOCK-IN. On the phone of a superintendent or field person the
     top of Home asks "Which job are you on today?" (#gcclk-card: today's scheduled jobs, Another job, No job). One tap clocks in on it, or
     puts the day on it FROM the clock-in when that already ran — only the first pick of the day, and only within FIRST_MIN (3 hours) of
     the clock-in: that covers a phone opened at 7 and answered at the first break; later than that the person may well have been on
     another job, so the pick counts from now and the time before stays "no job". The ⏱ clock tile, pressed first, asks the same thing.
     Exactly one job on today's schedule → picked by itself, the card says so. Clock-in, clock-out and hours are never touched here.
     A pick is kept on this phone until the punch has it (gc_clockjob_pick), so no signal or a closed app loses nothing.
     The lists offer active jobs only, each once; the round button is for superintendents, field people and Estimators.
   · No timer and no polling: the punch is looked at when the page loads (two one-shot checks), on clock-in, when the page
     comes back into view, and when the person taps. No alert / confirm / prompt.
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_COSTCODES_LABOR__) return; W.__GC_PATCH_COSTCODES_LABOR__ = true;
var D = W.document, C = W._gcCostCodesCore; if (!C) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC COSTCODES labor]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function TC(){ return W._gcTimeClock || null; }
function me(){ try { return s(TC() && TC().user()); } catch (e) { return ''; } }
function meU(){ try { return W._gcMeNow || {}; } catch (e) { return {}; } }
function today(){ try { return TC().today(); } catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); } }
function nowHM(){ try { return TC().nowHM(); } catch (e) { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } }
function toMin(hm){ var m = /^(\d{1,2}):(\d{2})/.exec(s(hm)); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function jobName(pid){ var p = proj(pid); return p ? (s(p.name) || s(p.address) || 'Job') : (pid ? 'a job' : 'No job'); }
/* the time clock's own rule: PMs and commission people have no time sheet */
function myRec(){ var n = low(me()); return arr(crm().users).filter(function(u){ return low(u.name) === n || low(u.email).split('@')[0] === n; })[0] || meU() || {}; }
function clocked(){ var u = myRec(), r = low(u.role); return !!me() && !(/pm|project manager|commission|owner/.test(r) || /^(commission|owner)$/.test(low(u.payType))); }   /* + owners: their time is never costed */
/* patch CLOCKJOB: who has a job every day — field people (the card on the phone's Home), and + Estimators (the round button). By role only. */
var FIELD_RX = /superintend|supervis|crew|foreman|labou?rer|\bfield\b|carpenter|helper|technician|\btech\b|mitigation|environment|abatement|hazmat|asbestos|restoration|clean/i;
function roles(){ var r = [s(myRec().role)]; try { if (W._gcRP && W._gcRP.role) r.push(s(W._gcRP.role())); } catch (e) {} return r.join(' | '); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function fieldRole(){ var r = roles(); return clocked() && !vas() && FIELD_RX.test(r) && !/admin|office|marketing|estimat/i.test(r); }
function jobRole(){ return fieldRole() || (clocked() && !vas() && /estimat/i.test(roles()) && !/admin|office|marketing/i.test(roles())); }
function emergency(){ try { return !!(W._gcPayEm && W._gcPayEm.openPunch && W._gcPayEm.openPunch()); } catch (e) { return false; } }
function fmt12(hm){ var m = toMin(hm); if (!isFinite(m)) return s(hm); var h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }
var DEAD = /lost|cancel|dead|declin|deleted|void|archiv|completed?|closed|done|finished|paid/i;
function liveJob(p){ return p && p.deleted !== true && p.archived !== true && !DEAD.test(low(p.status)); }

/* patch CLOCKJOB: a real, ACTIVE job (never a lead, a bid, an old quote or a finished job), and one key for the same job entered twice */
function stat(p){ return low(p.status || p.stage).replace(/[_-]+/g, ' '); }
function workJob(p){
  if (!liveJob(p) || p._deleted === true || p.tombstoned || p.history || p.recordOnly || p.isLead === true) return false; var st = stat(p);
  return !/\bbid|\blead|estimat|proposal|quote|draft|template|submitted|pending/.test(st) && /\bactive|approved|accepted|in progress|working|started|scheduled|\bsold|signed|\bwon\b|award|contracted|production|punch|on hold|warranty/.test(st);
}
function schedJob(p){ return workJob(p) || (liveJob(p) && !stat(p) && !p.history && !p.recordOnly && p.isLead !== true); }   /* on the schedule with no status typed: still offered */
function street(p){ return s(p && p.address).split(',')[0].trim(); }
function sameKey(p){ return low(jobName(p.id)).replace(/[^a-z0-9]+/g, ' ').trim() + '|' + low(street(p)).replace(/[^a-z0-9]+/g, ' ').trim(); }

/* ── today's schedule: the entries I am on ── */
function names(v){ var o = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (!x) return; if (typeof x === 'object') o.push(low(x.name), low(x.email)); else o.push(low(x)); }); return o.join(' | '); }
function schedMine(){
  var t = today(), n = low(me()), e = low(meU().email), L = arr(crm().schedule);
  try { if (typeof W._gcSchedVisible === 'function') L = arr(W._gcSchedVisible(L)); } catch (x) {}
  if (!n) return [];
  return L.filter(function(x){
    if (x.deleted) return false;
    var d = s(x.date), a = s(x.start || x.startDate).slice(0, 10) || d, b = s(x.end || x.endDate).slice(0, 10) || a;
    if (!(d ? d.slice(0, 10) === t : (a && a <= t && t <= b))) return false;
    if (!s(x.pid || x.projectId || x.jobId)) return false;
    var who = names([x.assignee, x.who, x.crew, x.people, x.schedFor, x.assignees, x.assignedTo, x.workers]);
    return who.indexOf(n) >= 0 || (!!e && who.indexOf(e) >= 0);
  });
}
function schedJobs(){ var seen = {}; return schedMine().map(function(x){ return proj(x.pid || x.projectId || x.jobId); }).filter(function(p){ if (!p || !schedJob(p)) return false; var k = sameKey(p); if (seen[k]) return false; seen[k] = 1; return true; }); }
function schedPid(){ var m = schedJobs(); return m.length === 1 || (m.length && !jobRole()) ? s(m[0].id) : ''; }   /* patch CLOCKJOB: one job today → by itself; two or more → the person is asked (office people, who are never asked: the first, as before) */
/* the code a job's time starts with: that day's schedule entry's trade (else blank — the server uses the person's default) */
function codeFor(pid){
  var d = null; try { d = W._gcCostCodes && W._gcCostCodes.doc ? W._gcCostCodes.doc() : null; } catch (e) {}
  if (!d) return '';
  var row = schedMine().filter(function(x){ return s(x.pid || x.projectId || x.jobId) === s(pid); })[0];
  if (!row) return '';
  return C.suggest([row.trade, row.title, row.task, row.desc, row.description, row.type].filter(Boolean).join(' '), d) || '';
}
/* patch CLOCKJOB: the jobs to pick from — today's schedule first, then the ACTIVE jobs that name the person or that he was clocked on in the last
   two weeks (newest first); typing finds any active job. Each job once. */
var RECENT = [];
function choices(q){
  var out = [], seen = {}, est = /estimat/i.test(roles()), n = low(me()), e = low(meU().email);
  var add = function(p, tag, lax){ if (!p || !(lax ? schedJob(p) : workJob(p))) return; var k = sameKey(p); if (seen[k] || seen['#' + s(p.id)]) return; seen[k] = seen['#' + s(p.id)] = 1; out.push({ pid: s(p.id), name: jobName(p.id), at: street(p), tag: tag }); };
  var byNew = arr(crm().projects).slice().sort(function(a, b){ return (Date.parse(s(b.updatedAt || b.createdAt)) || 0) - (Date.parse(s(a.updatedAt || a.createdAt)) || 0); });
  schedJobs().forEach(function(p){ add(p, 'on today\'s schedule', true); });
  if (n) byNew.forEach(function(p){
    if (!q && out.length >= 14) return;
    var who = names([p.pm, p.apm, p.assistantPm, p.superintendent, p.superName, p.super, p.fieldSuper, p.foreman, p.mitTech, p.envTech, p.abatementSupervisor, p.tech, p.cleanTech, p.crew, p.crewMembers, p.crewNames, p.laborers].reduce(function(l, x){ return l.concat(Array.isArray(x) ? x : typeof x === 'string' ? x.split(/[,;\n]/) : [x]); }, est ? [p.estimator] : [])).split(' | ');
    if (who.indexOf(n) >= 0 || (e && who.indexOf(e) >= 0) || RECENT.indexOf(s(p.id)) >= 0) add(p, 'your job');
  });
  q = low(q);
  if (q) {
    if (q.length > 1) byNew.forEach(function(p){ if (out.length < 60 && low(jobName(p.id) + ' ' + s(p.address)).indexOf(q) >= 0) add(p, ''); });
    out = out.filter(function(c){ return low(c.name + ' ' + s((proj(c.pid) || {}).address)).indexOf(q) >= 0; }).slice(0, 30);
  }
  return out;
}

/* ── today's punch (the time clock's own list and save) ── */
function isMine(r){ return r && r.user === me() && r.date === today() && !r.manual && !r.emergency; }
function getPunch(){
  if (!TC() || !me()) return Promise.resolve(null);
  return Promise.resolve().then(function(){ return TC().list(); }).then(function(l){ l = Array.isArray(l) ? l : []; var from = Date.now() - 14 * 864e5, u = me(); RECENT = [];
    l.forEach(function(r){ if (r && r.user === u && Date.parse(s(r.date) + 'T12:00:00') >= from) arr(r.jobSegs).forEach(function(x){ if (s(x.pid)) RECENT.push(s(x.pid)); }); });
    return { list: l, rec: l.filter(isMine)[0] || null, fixed: l.some(function(r){ return r && r.user === u && r.date === today() && r.manual && !r.emergency; }) }; }, function(){ return null; });
}
function curSeg(rec){ var L = arr(rec && rec.jobSegs); return L.length ? L[L.length - 1] : null; }
var LAST = Promise.resolve();
/* change today's punch: fn(rec) → true to save. One after the other (patch CLOCKJOB: a tap during another save is no longer lost) */
function change(fn){ var r = LAST.then(function(){ return change1(fn); }); LAST = r.then(null, function(){}); return r; }
function change1(fn){
  return getPunch().then(function(g){
    if (!g || !g.rec) return false;
    var rec = g.rec; if (!fn(rec)) return false;
    rec.updatedAt = rec.savedAt = new Date().toISOString();
    return Promise.resolve(TC().save(g.list)).then(function(){ return rec; });
  }).catch(function(e){ warn(e); return false; });
}
/* the first job of the day — only on a punch that has no job yet: what the person picked (the card, the sheet, the ⏱ tile), else the only job on
   today's schedule. A pick within FIRST_MIN of the clock-in counts from the clock-in; a later one from the moment of the pick. */
var HINT = { pid: '', at: 0 }, FIRST_MIN = 180, PICK_K = 'gc_clockjob_pick', PMEM = null;
function pend(){ var v = PMEM; try { v = JSON.parse(W.localStorage.getItem(PICK_K) || 'null') || PMEM; } catch (e) {} return v && v.u === me() && v.d === today() ? v : null; }
function setPend(v){ PMEM = v; try { if (v) W.localStorage.setItem(PICK_K, JSON.stringify(v)); else W.localStorage.removeItem(PICK_K); } catch (e) {} }
function fromStart(rec, hm){ var inM = toMin(rec && rec.clockIn), m = toMin(hm); return !isFinite(inM) || !isFinite(m) || m - inM <= FIRST_MIN; }
function firstSeg(rec, pid, hm, by){
  rec.jobSegs = [{ pid: s(pid), at: fromStart(rec, hm) ? (s(rec.clockIn) || hm) : hm, code: pid ? codeFor(pid) : '', by: by, picked: hm }];
  rec.jobPickDone = true; return true;
}
function ensureFirst(){
  if (!clocked()) return Promise.resolve(null);
  var by = '';
  return change(function(rec){
    if (rec.clockOut || arr(rec.jobSegs).length || rec.jobPickDone) return false;
    var p = pend(), h = HINT.pid && Date.now() - HINT.at < 120e3 ? HINT.pid : '';
    if (p) { by = 'pick'; return firstSeg(rec, p.pid, s(p.hm) || nowHM(), 'first-pick'); }
    if (h) { by = 'tile'; return firstSeg(rec, h, nowHM(), 'clock-in'); }
    h = schedPid(); if (!h) return false;
    by = 'schedule'; rec.jobSegs = [{ pid: h, at: s(rec.clockIn) || nowHM(), code: codeFor(h), by: 'schedule' }];
    return true;
  }).then(function(r){
    if (r) setPend(null);
    if (r && !homeUp()) { var c = curSeg(r); toast('⏱ Clocked in on ' + (c.pid ? jobName(c.pid) : 'no job (shop / office)') + '.' + (by === 'schedule' && jobRole() ? ' Tap ⏱ to switch jobs.' : '')); }
    paintPill(); return r;
  });
}
/* patch CLOCKJOB: one tap on a job as the first pick of the day. Not clocked in yet → it clocks in (the same clock-in as the automatic one), after
   the first seconds of the page, so a clock-in made today on another phone is read first. Kept on the phone until the punch has it. */
var PAGE0 = Date.now();
function pickFirst(pid){
  setPend({ u: me(), d: today(), pid: s(pid), hm: nowHM(), at: new Date().toISOString() }); paintPill();
  return getPunch().then(function(g){
    if (g && g.rec) return null;
    var wait = W.navigator && W.navigator.onLine === false ? 0 : Math.max(0, 6500 - (Date.now() - PAGE0));
    return new Promise(function(ok){ later(ok, wait); }).then(function(){ return typeof W._gcClockInNow === 'function' ? W._gcClockInNow() : null; });
  }).then(ensureFirst).then(function(r){
    if (r) return r;
    return getPunch().then(function(g){
      var rec = g && g.rec, p = pend(); if (!rec) return null;   /* the time clock is not ready: the pick waits on this phone */
      if (!p) return rec;                                         /* another run of ensureFirst just put it on */
      setPend(null);
      if (rec.clockOut) { toast('You are clocked out for today — ask the office to fix your time sheet.', true); paintPill(); return null; }
      return switchTo(pid);
    });
  });
}
function pick(pid){ return getPunch().then(function(g){ var r = g && g.rec; return !r || (!r.clockOut && !arr(r.jobSegs).length && !r.jobPickDone) ? pickFirst(pid) : switchTo(pid); }); }
/* a punch of mine still open from an earlier day: closed at 5 PM on this open, for the office to check (never deleted).
   Yesterday's is left to the server's own end-of-day run until 7 AM (it knows the last activity). */
function closeStale(){
  var u = me(); if (!u || !TC()) return Promise.resolve(0);
  var t0 = today(), y = (function(){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t0); if (!m) return ''; var d = new Date(+m[1], +m[2] - 1, +m[3] - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  var early = toMin(nowHM()) < 7 * 60, n = 0;
  return Promise.resolve().then(function(){ return TC().list(); }).then(function(l){
    l = Array.isArray(l) ? l : [];
    var at = new Date().toISOString();
    l.forEach(function(r){
      if (!r || r.user !== u || r.manual || r.emergency || r.outByText || !s(r.clockIn) || s(r.clockOut) || !s(r.date) || r.date >= t0) return;
      if (early && r.date === y) return;
      var inM = toMin(r.clockIn);
      r.clockOut = isFinite(inM) && inM > 17 * 60 ? s(r.clockIn) : '17:00';
      r.autoOut = true; r.needsReview = true; r.autoOutBy = 'next-open';
      r.autoOutWhy = 'no clock-out — closed at ' + r.clockOut + ' when the app was next opened (office: please check the time)';
      r.updatedAt = r.savedAt = at; n++;
    });
    if (!n) return 0;
    return Promise.resolve(TC().save(l)).then(function(){ toast('⏱ ' + (n === 1 ? 'An earlier day was' : n + ' earlier days were') + ' still clocked in — closed at 5:00 PM and sent to the office to check.'); return n; });
  }).catch(function(e){ warn(e); return 0; });
}
function clockOut(){
  var at = nowHM();
  return change(function(rec){ if (rec.clockOut) return false; rec.clockOut = at; rec.clockOutBy = 'tap'; return true; })
    .then(function(r){ if (r) toast('⏹ Clocked out at ' + at + '.'); else toast('Not saved — your time sheet is not ready yet. Try again in a moment.', true); paintPill(); return r; });
}
/* the field ⏱ "Clock out" tile: end the Site Book day on that job and close today's punch, one toast */
function tileOut(pid){
  var ended = false;
  try { var sb = W._gcRP && W._gcRP.site && W._gcRP.site(); if (sb && sb.day && sb.day.end) ended = !!sb.day.end(s(pid), {}); } catch (e) { warn(e); }
  var at = nowHM();
  change(function(rec){ if (rec.clockOut) return false; rec.clockOut = at; rec.clockOutBy = 'tap'; return true; }).then(function(r){
    toast(r ? '⏹ Clocked out at ' + at + (ended ? ' — day ended on ' + jobName(pid) + '.' : '.') : ended ? '⏹ Day ended on ' + jobName(pid) + ' — you were already clocked out.' : 'Not saved — try again in a moment.', !r && !ended);
    paintPill(); try { if (W._gcField && W._gcField.render) W._gcField.render(); } catch (e) {}
  });
  return true;
}
/* the wrong button on the first pick, put right within FIX_MIN: that pick is replaced, so the hours since the clock-in do not stay on the wrong job */
var FIX_MIN = 5;
function switchTo(pid){
  var at = nowHM(), done = '';
  return change(function(rec){
    if (rec.clockOut) { done = 'out'; return false; }
    var L = arr(rec.jobSegs).slice(), cur = L.length ? L[L.length - 1] : null;
    if (cur && s(cur.pid) === s(pid)) { done = 'same'; return false; }
    var a = toMin(at), inM = toMin(rec.clockIn); if (isFinite(inM) && a < inM) at = s(rec.clockIn);
    var seg = { pid: s(pid), at: at, code: pid ? codeFor(pid) : '', by: 'switch' }, ago = L.length === 1 ? a - toMin(cur.picked) : NaN;
    if (ago >= 0 && ago <= FIX_MIN) { seg.at = at = s(cur.at); seg.by = cur.by; seg.picked = cur.picked; L[0] = seg; }
    else if (cur && s(cur.at) === at) L[L.length - 1] = seg; else L.push(seg);
    rec.jobSegs = L.slice(-40); rec.jobPickDone = true;   /* time before the first pick stays "no job" */
    return true;
  }).then(function(r){
    if (r) toast(pid ? '⏱ Now on ' + jobName(pid) + ' since ' + at + '.' : '⏱ Now on no job (shop / office) since ' + at + '.');
    else if (done === 'out') toast('You are clocked out for today — ask the office to fix your time sheet.', true);
    else if (done === 'same') toast('You are already on that job.');
    else toast('Not saved — your time sheet is not ready yet. Try again in a moment.', true);
    paintPill(); return r;
  });
}

/* ── look ── */
function css(){
  if (D.getElementById('gccl-css')) return;
  var st = D.createElement('style'); st.id = 'gccl-css';
  st.textContent = [
    '#gccl-pill{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:99990;display:flex;align-items:center;gap:6px;max-width:calc(100vw - 32px);box-sizing:border-box;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:999px;padding:7px 12px;font:600 13px Inter,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.15);cursor:pointer}',
    '#gccl-pill b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px}#gccl-pill .sw{color:#15803d;white-space:nowrap}#gccl-pill.none{border-color:#f59e0b;background:#fffbeb}',
    '.gccl-ov{position:fixed;inset:0;z-index:2147483600;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,Arial,sans-serif;color:#111827}',
    '.gccl-box{background:#fff;width:100%;max-width:480px;max-height:86vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box;box-shadow:0 -10px 40px rgba(0,0,0,.25)}',
    '@media (min-width:641px){.gccl-ov{align-items:center}.gccl-box{border-radius:14px}}',
    '.gccl-box h3{margin:0 0 4px;font-size:17px}.gccl-mut{color:#6b7280;font-size:12px}.gccl-now{background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px}',
    '.gccl-job{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;border:1px solid #e5e7eb;background:#fff;border-radius:10px;padding:11px 12px;margin:0 0 6px;font:600 14px Inter,Arial,sans-serif;color:#111827;cursor:pointer}',
    '.gccl-job:hover{background:#f9fafb}.gccl-job.on{border-color:#15803d;background:#f0fdf4}.gccl-job small{color:#6b7280;font-weight:600;font-size:11px;white-space:nowrap}',
    '.gccl-q{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #d1d5db;border-radius:9px;font:14px Inter,Arial,sans-serif;margin:4px 0 8px}',
    '.gccl-btn{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:8px 14px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}',
    '.gccl-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483646;background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gccl-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}',
    '@media (max-width:640px){#gccl-pill{bottom:calc(84px + env(safe-area-inset-bottom,0px))}}',
    /* patch CLOCKJOB */
    'html:has(#_gcJobPick.gc-fh #gcclk-card:not([hidden])) #gccl-pill{display:none}html:not(._fieldmode) #gccl-pill{z-index:900}',
    '.gccl-job em{display:block;font-style:normal;font-weight:500;font-size:12px;color:#6b7280}.gccl-job>span{min-width:0;overflow-wrap:anywhere}',
    '#gcclk-card{margin:12px 14px 0;font-family:Inter,-apple-system,Arial,sans-serif;color:#111827}#gcclk-card[hidden]{display:none}',
    '#gcclk-card .ask{background:#fff;border:1px solid #d1d5db;border-left:5px solid #15803d;border-radius:14px;padding:14px 12px 12px;box-shadow:0 2px 8px rgba(16,24,40,.08)}#gcclk-card .ask>b{display:block;font-size:19px;font-weight:800;margin:0 2px 10px}',
    '#gcclk-card .ask button{display:block;width:100%;box-sizing:border-box;min-height:56px;text-align:left;border-radius:12px;padding:9px 14px;margin:0 0 8px;font:800 17px/1.25 Inter,-apple-system,Arial,sans-serif;cursor:pointer;touch-action:manipulation;overflow-wrap:anywhere}#gcclk-card .ask button:last-child{margin:0}',
    '#gcclk-card .j{background:#ecfdf5;border:1px solid #86efac;color:#065f46}#gcclk-card .j em{display:block;font-style:normal;font-weight:600;font-size:13px;color:#047857}#gcclk-card .o{background:#fff;border:1px solid #d1d5db;color:#111827;font-size:16px;min-height:50px}#gcclk-card .ask button:active{filter:brightness(.94)}',
    '#gcclk-card .on{display:flex;align-items:center;gap:8px;min-height:46px;padding:0 4px 0 12px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;font-size:14px}#gcclk-card .on>span{flex:1;min-width:0;line-height:1.3;padding:5px 0;overflow-wrap:anywhere}#gcclk-card .on small{color:#6b7280;font-size:12px}',
    '#gcclk-card .on button{flex:0 0 auto;min-height:44px;padding:0 10px;border:0;background:transparent;color:#15803d;font:800 15px Inter,-apple-system,Arial,sans-serif;cursor:pointer}'
  ].join('\n');
  D.head.appendChild(st);
}
function toast(msg, bad){ try { css(); var t = D.createElement('div'); t.className = 'gccl-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }

/* patch CLOCKJOB: on a computer the button stands to the right of the left menu (it covered the person's name and Sign Out), whatever the menu's width */
var SIDE = null;
function place(el){
  try {
    var a = D.querySelector('aside'), r = a && a.getClientRects().length ? a.getBoundingClientRect() : null, w = W.innerWidth || 0, x = 16;
    if (r && !D.documentElement.classList.contains('_fieldmode') && r.left < 40 && r.right > 0 && r.right < w - 240) x = Math.round(r.right) + 16;
    if (el.style.left !== x + 'px') { el.style.left = x + 'px'; el.style.maxWidth = 'calc(100vw - ' + (x + 16) + 'px)'; }
    if (a && a !== SIDE && typeof W.ResizeObserver === 'function') { SIDE = a; new W.ResizeObserver(function(){ var p = D.getElementById('gccl-pill'); if (p) place(p); }).observe(a); }
  } catch (e) { warn(e); }
}
W.addEventListener('resize', function(){ var p = D.getElementById('gccl-pill'); if (p) place(p); });

/* patch CLOCKJOB: the card on top of the phone's Home (after the header; data-gc-keep: Home's own redraws keep it) */
function homeUp(){ var h = D.querySelector('#_gcJobPick.gc-fh'); return h && fieldRole() ? h : null; }
var CARD = null, BACK = { at: 0, n: 0 };
function seat(h, el){ if (el.parentNode === h) return; var top = h.querySelector(':scope > .fh-top'); if (top) top.insertAdjacentElement('afterend', el); else h.insertBefore(el, h.firstChild); }
/* Home was drawn again without the card: the same card goes back at once, before the screen shows it gone (at most 6 times in 2 s: never a fight with another block) */
function backAtOnce(){
  var h = D.querySelector('#_gcJobPick.gc-fh'), t = Date.now(); if (!h || !CARD || CARD.isConnected || D.getElementById('gcclk-card')) return;
  if (t - BACK.at > 2000 || t < BACK.at) BACK = { at: t, n: 0 }; if (++BACK.n > 6) return; if (homeUp()) seat(h, CARD);
}
function paintCard(g){
  var h = homeUp(), el = D.getElementById('gcclk-card') || CARD, rec = g && g.rec, html = '';
  if (!h) { if (el) el.remove(); CARD = null; return; }
  var loaded = arr(crm().projects).length > 0; try { if (W._gcDataLoaded && !W._gcDataLoaded()) loaded = false; } catch (e) {}
  var cur = curSeg(rec), p = pend();
  if (!g || emergency() || (rec && rec.clockOut) || (!rec && g.fixed) || (!loaded && !cur)) html = '';
  else {
    var line = function(name, since, note){ return '<div class="on" data-gccl-on><span>⏱ On: <b>' + esc(name) + '</b>' + since + (note ? ' <small>' + note + '</small>' : '') + ' ·</span><button type="button" data-gccl-switch="1">Switch</button></div>'; };
    var nm = function(pid){ return pid ? jobName(pid) : 'No job (shop / office / driving)'; }, one = !cur && !p && !(rec && rec.jobPickDone) ? schedPid() : '';
    if (cur) html = line(nm(cur.pid), ' since ' + esc(fmt12(cur.at)), cur.by === 'schedule' ? '(from today\'s schedule)' : '');
    else if (p) html = line(nm(p.pid), '', '(clocking in…)');
    else if (one) html = line(nm(one), '', '(from today\'s schedule)');
    else html = '<div class="ask" data-gccl-ask><b>Which job are you on today?</b>' + schedJobs().slice(0, 6).map(function(q){ return '<button type="button" class="j" data-gccl1="' + esc(q.id) + '">' + esc(jobName(q.id)) + (street(q) ? '<em>' + esc(street(q)) + '</em>' : '') + '</button>'; }).join('') +
      '<button type="button" class="o" data-gccl-more="1">🔎 Another job</button><button type="button" class="o" data-gccl1="">🏠 No job (shop / office / driving)</button></div>';
  }
  css();
  if (!el) { if (!html) return; el = D.createElement('div'); el.id = 'gcclk-card'; el.setAttribute('data-gc-keep', '1'); }
  CARD = el; seat(h, el);
  if (el.__h !== html) { el.innerHTML = html; el.__h = html; }
  if (el.hidden !== !html) el.hidden = !html;
}
/* Home opened or drawn again, the CRM's lists changed: the card looks again (no timer; at most once in 1.5 s) */
var LQ = 0, HOBS = null, HEL = null, FRESH = true;
function look(){ var h = D.querySelector('#_gcJobPick.gc-fh'); if (LQ || !h) return; LQ = 1; later(function(){ LQ = 0; watchHome(); paintPill(); }, FRESH || (CARD && !CARD.isConnected) ? 60 : 1500); FRESH = false; }
function watchHome(){ var h = D.querySelector('#_gcJobPick.gc-fh'); if (!h || h === HEL || typeof W.MutationObserver !== 'function') return; HEL = h; if (HOBS) HOBS.disconnect(); HOBS = new W.MutationObserver(function(){ if (!D.getElementById('gcclk-card')) { backAtOnce(); look(); } }); HOBS.observe(h, { childList: true }); }
function watch(){
  if (!D.body) { later(watch, 300); return; }
  try { new W.MutationObserver(function(l){ if (l.some(function(m){ return Array.prototype.some.call(m.addedNodes, function(x){ return x.id === '_gcJobPick'; }); })) { FRESH = true; watchHome(); backAtOnce(); look(); } }).observe(D.body, { childList: true }); } catch (e) { warn(e); }
  var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; look(); return r; };
  look();
}

/* the pill: only for a person with a time sheet whose punch today is open */
var PILL = { rec: null };
function paintPill(){
  if (!D.body) return;
  var old = D.getElementById('gccl-pill');
  if (!clocked() || !D.documentElement.classList.contains('_fieldmode')) { if (old) old.remove(); return; }   /* owner 12/28: the phone app only, never on a computer */
  if (!jobRole()) { if (old) old.remove(); return; }   /* patch CLOCKJOB: office people never pick a job */
  getPunch().then(function(g){
    try { paintCard(g); } catch (e) { warn(e); }
    var rec = g && g.rec, el = D.getElementById('gccl-pill');
    PILL.rec = rec;
    if (!rec || rec.clockOut) { if (el) el.remove(); return; }
    css();
    var cur = curSeg(rec), on = cur && cur.pid;
    var html = '⏱ ' + (cur ? '<span>On:</span>' : '') + '<b>' + esc(cur ? (on ? jobName(cur.pid) : 'No job (shop / office)') : 'Which job are you on?') + '</b><span class="sw">· ' + (cur ? 'Switch' : 'Pick') + '</span>';
    if (!el) { el = D.createElement('button'); el.type = 'button'; el.id = 'gccl-pill'; el.setAttribute('aria-label', 'Time clock: the job you are on'); D.body.appendChild(el); }
    if (el.__h !== html) { el.innerHTML = html; el.__h = html; }
    el.className = cur ? '' : 'none'; place(el);
  });
}

/* the sheet */
var SV = { q: '', cb: null };
function openSheet(cb){
  if (!clocked()) return null;
  SV.cb = typeof cb === 'function' ? cb : null;   /* patch CLOCKJOB: the ⏱ tile asks, then goes on with the job */
  try { if (W._gcCostCodes && W._gcCostCodes.load) W._gcCostCodes.load(); } catch (e) {}
  css();
  var old = D.getElementById('gccl-sheet'); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gccl-ov'; ov.id = 'gccl-sheet'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = '<div class="gccl-box"></div>';
  ov.addEventListener('mousedown', function(e){ if (e.target === ov) ov.remove(); });
  D.body.appendChild(ov); SV.q = '';
  paintSheet();
  return ov;
}
function paintSheet(){
  var ov = D.getElementById('gccl-sheet'); if (!ov) return;
  getPunch().then(function(g){
    var rec = g && g.rec, box = ov.querySelector('.gccl-box'); if (!box) return;
    var L = arr(rec && rec.jobSegs), cur = L.length ? L[L.length - 1] : null, first = !cur && !(rec && rec.jobPickDone);
    var h = '<div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1">⏱ ' + (first ? 'Which job are you on today?' : 'Which job are you on?') + '</h3><button type="button" class="gccl-btn" data-gcclclose="1" aria-label="Close">✕</button></div>';
    if (!rec && !jobRole()) { box.innerHTML = h + '<div class="gccl-now" style="background:#fffbeb;border-color:#fcd34d">You are not clocked in today.</div>'; return; }
    if (rec && rec.clockOut) { box.innerHTML = h + '<div class="gccl-now" style="background:#fffbeb;border-color:#fcd34d">You clocked out at ' + esc(fmt12(rec.clockOut)) + '. To change today\'s time, ask the office.</div>'; return; }
    if (first) h += '<div class="gccl-mut" style="margin:2px 0 6px">' + (!rec ? 'Tap your job: you are clocked in on it.' : fromStart(rec, nowHM()) ? 'Clocked in at ' + esc(fmt12(rec.clockIn)) + '. Tap your job: today\'s time counts on it from then.' : 'Clocked in at ' + esc(fmt12(rec.clockIn)) + '. Tap your job: your time counts on it from now.') + '</div>';
    else h += '<div class="gccl-now">' + (cur ? 'Since <b>' + esc(fmt12(cur.at)) + '</b> on <b>' + esc(cur.pid ? jobName(cur.pid) : 'no job (shop / office)') + '</b>' : 'Clocked in at <b>' + esc(fmt12(rec.clockIn)) + '</b> — no job picked yet.')
      + (L.length > 1 ? '<div class="gccl-mut" style="margin-top:4px">Today: ' + L.map(function(x){ return esc(fmt12(x.at)) + ' ' + esc(x.pid ? jobName(x.pid) : 'no job'); }).join(' → ') + '</div>' : '') + '</div>'
      + '<div class="gccl-mut">Tap the job you are on now — your time on the last one ends now.</div>';
    h += '<input class="gccl-q" data-gcclq="1" placeholder="🔎 Another job: type its name or street" value="' + esc(SV.q) + '" aria-label="Find a job">';
    var list = choices(SV.q);
    h += list.map(function(c){ var on = cur && s(cur.pid) === c.pid; return '<button type="button" class="gccl-job' + (on ? ' on' : '') + '" data-gccljob="' + esc(c.pid) + '"><span>' + esc(c.name) + (c.at ? '<em>' + esc(c.at) + '</em>' : '') + '</span><small>' + (on ? '✓ now' : esc(c.tag)) + '</small></button>'; }).join('');
    if (!list.length) h += '<div class="gccl-mut" style="margin:6px 0 10px">' + (SV.q ? 'No active job matches.' : 'You are not on today\'s schedule. Type the job\'s name above.') + '</div>';
    h += '<button type="button" class="gccl-job' + (cur && !cur.pid ? ' on' : '') + '" data-gccljob=""><span>🏠 No job (shop / office / driving)</span><small>' + (cur && !cur.pid ? '✓ now' : '') + '</small></button>';
    if (rec && !SV.cb) h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;border-top:1px solid #e5e7eb;padding-top:12px"><span class="gccl-mut">Closing the app keeps you clocked in.</span><button type="button" class="gccl-btn" data-gccltout="1" style="border-color:#dc2626;color:#991b1b">⏹ Clock out for today</button></div>';
    var foc = D.activeElement && D.activeElement.hasAttribute && D.activeElement.hasAttribute('data-gcclq');
    box.innerHTML = h;
    if (foc) { var qi = box.querySelector('[data-gcclq]'); if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} } }
  });
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('#gccl-pill,[data-gcclclose],[data-gccljob],[data-gccltout],[data-gccl1],[data-gccl-more],[data-gccl-switch]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (b.id === 'gccl-pill' || b.hasAttribute('data-gccl-switch')) { openSheet(); return; }
  if (b.hasAttribute('data-gccl-more')) { openSheet(); later(function(){ var q = D.querySelector('#gccl-sheet [data-gcclq]'); if (q) try { q.focus(); } catch (x) {} }, 250); return; }
  if (b.hasAttribute('data-gccl1')) { pick(b.getAttribute('data-gccl1')); return; }   /* patch CLOCKJOB: the card, one tap */
  var ov = b.closest('.gccl-ov');
  if (b.hasAttribute('data-gcclclose')) { if (ov) ov.remove(); return; }
  if (b.hasAttribute('data-gccltout')) { clockOut().then(function(r){ if (r && ov) ov.remove(); }); return; }
  var pid = b.getAttribute('data-gccljob'), cb = SV.cb;
  if (cb) { SV.cb = null; if (ov) ov.remove(); tilePick(pid, cb); return; }
  pick(pid).then(function(r){ if (r && ov) ov.remove(); else paintSheet(); });
}, true);
D.addEventListener('input', function(e){ var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-gcclq')) { SV.q = t.value; paintSheet(); } }, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape') { var o = D.getElementById('gccl-sheet'); if (o) o.remove(); } });

/* patch CLOCKJOB: the ⏱ clock tile, pressed before a job was picked today, asks the same question; then it goes on as before (the emergency
   question, safety, the start of the day) with that job. Already on a job → that job. Anything else (clocked out, a started day) → as before. */
function callOut(){ try { var P = W._gcPayEm, J = W._gcField.jobs(); return !!(P && P.afterHours(new Date()) && arr(J && J.list).some(function(p){ return P.isEmergencyJob(p); })); } catch (e) { return false; } }
function tile(cb){
  if (!jobRole() || emergency()) return false;
  var rec = PILL.rec && isMine(PILL.rec) ? PILL.rec : null, cur = curSeg(rec), open = false; if (rec && rec.clockOut) return false;
  try { var J = W._gcField.jobs(); open = arr(J && J.list).some(function(p){ var d = W._gcField.day(p.id) || {}; return d.started && !d.ended; }); } catch (e) {}
  if (open) return false;
  if (callOut()) return false;   /* after hours with an emergency job: the call-out question comes first (patch PAYEM) */
  if (cur) { var p = cur.pid ? proj(cur.pid) : null; if (!p) return false; try { if ((W._gcField.day(cur.pid) || {}).ended) return false; } catch (e) {} cb(p); return true; }
  openSheet(cb); return true;
}
function tilePick(pid, cb){
  var p = pid ? proj(pid) : null, on = !!(PILL.rec && isMine(PILL.rec));
  if (!p || on) pickFirst(pid); else { setPend({ u: me(), d: today(), pid: s(pid), hm: nowHM(), at: new Date().toISOString() }); paintPill(); }   /* not clocked in yet: the tile's own clock-in (or the emergency choice) follows */
  if (p) try { cb(p); } catch (e) { warn(e); }
}

/* patch CLOCKJOB: office people have no round button any more, and "Clock out for today" was only behind it: it is on 🕐 Timesheets for them.
   The sheet closes after it, so its older copy of the list is never saved over the clock-out. */
function sheetOut(){
  if (!clocked() || jobRole()) return;
  var x = D.querySelector('#_tsClose'), box = x && x.parentNode && x.parentNode.parentNode; if (!box || box.querySelector('[data-gcclsheetout]')) return;
  getPunch().then(function(g){
    var rec = g && g.rec; if (!rec || rec.clockOut || !box.isConnected || box.querySelector('[data-gcclsheetout]')) return;
    var d = D.createElement('div'); d.setAttribute('data-gcclsheetout', '1'); d.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px;font-size:13px';
    d.innerHTML = '<span>You are clocked in since <b>' + esc(fmt12(rec.clockIn)) + '</b>.</span><button type="button" style="border:1px solid #dc2626;background:#fff;color:#991b1b;border-radius:8px;padding:9px 14px;font:600 13px Inter,Arial,sans-serif;cursor:pointer">⏹ Clock out for today</button>';
    d.querySelector('button').onclick = function(){ clockOut().then(function(r){ if (r && box.parentNode) box.parentNode.remove(); }); };
    x.parentNode.insertAdjacentElement('afterend', d);
  });
}

/* ── hooks: clock-in (the window function the ⏱ tile calls), the ⏱ tile's job, page back in view ── */
function afterClockIn(){ later(function(){ ensureFirst(); }, 600); }
function hook(){
  var ok = true;
  var f = W._gcClockInNow;
  if (typeof f === 'function') { if (!f.__gcccLab) { var w = function(){ var r = f.apply(this, arguments); Promise.resolve(r).then(afterClockIn, afterClockIn); return r; }; Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__gcccLab = true; W._gcClockInNow = w; } } else ok = false;
  var S = W._gcOpenTimesheets;
  if (typeof S === 'function' && !S.__gcccLab) { var w2 = function(){ var r = S.apply(this, arguments); Promise.resolve(r).then(sheetOut, function(){}); return r; }; Object.keys(S).forEach(function(k){ try { w2[k] = S[k]; } catch (e) {} }); w2.__gcccLab = true; W._gcOpenTimesheets = w2; }
  var T = W._gcFieldTools;
  if (T && typeof T.run === 'function') { if (!T.run.__gcccLab) { var r0 = T.run; T.run = function(id, pid){ if (id === 'day' && pid) { HINT = { pid: s(pid), at: Date.now() }; afterClockIn(); } return r0.apply(this, arguments); }; T.run.__gcccLab = true; } } else ok = false;
  return ok;
}
var tries = 0;
function boot(){ var ok = hook(); if (!ok && ++tries < 20) later(boot, 1500); }
later(boot, 300); later(watch, 0);
/* the automatic clock-in runs ~8 s after load: look at the punch twice after that (one-shot, not a poll) */
later(function(){ closeStale().then(ensureFirst); }, 11000);
later(function(){ closeStale().then(ensureFirst); }, 26000);
D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') { closeStale().then(ensureFirst); } });

W._gcClockJob = { open: openSheet, clockOut: clockOut, tileOut: tileOut, closeStale: closeStale, paint: paintPill, switchTo: switchTo, pick: pick, tile: tile, ensure: ensureFirst, choices: choices, schedPid: schedPid, punch: function(){ return getPunch().then(function(g){ return g && g.rec ? JSON.parse(JSON.stringify(g.rec)) : null; }); } };
try { console.log('[GC] ⏱ Time-clock job picker (patch COSTCODES) — _gcClockJob.open()'); } catch (e) {}
})(window);
