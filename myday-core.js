/* myday-core.js — patch APPRTRUST part 1, "📋 My day" + past-day backfill + 🗒 Daily notes (owner 12/16):
   "Make supers and APMs fill out their calendar for the past month too … let them edit past days. I need our newest guy to update past
   days, what happened, who worked etc … Keep those notes in a daily notes tab in projects when it's a job with apm and supers."

   ONE file for the CRM page (index.html loads /myday-core.js → window.GCMyDay); pure: no network, no storage, no clock except what is
   passed. tools/tests/test_MYDAY_fn.mjs runs it in node.

   THE LOG is the Site Book's own daily log (gc_kv "gc_sitebook", one record per job, r.logs[] — patch RP's SB): one per job per day,
   { id, date, weather, crew:[{ name, kind:'staff'|'sub', hours }], manpower, work, deliveries, visitors (inspections), delays (issues),
   photos, notes, noWork, by, byEmail, history:[{ at, by, email, what, changes:{ field:{ from, to } } }] }.
   WHO (by ROLE plus the job assignment, never a name in code):
     · sees / fills: the job's superintendent, APM and PM; admins and the office see every job's logs (staff only — never a portal);
     · edits a day that has a log: its author, the job's APM, the job's PM, an admin. Every edit keeps who / when / what changed;
       nothing is overwritten without a history line.
   PAST DAYS: the last 30 days (yesterday back), from the job's start; a weekday with no log and not marked "No work" = "⚠ Not filled in".
   READ-ONLY FEEDS for the owner: laborDays (who worked → days on the job, NO pay amounts), hints (schedule progress hints). Nothing here
   changes payroll or the schedule. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCMyDay = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
var DAYS = 30;
var FIELDS = ['weather', 'crew', 'work', 'deliveries', 'visitors', 'delays', 'photos', 'notes', 'noWork'];
var LABEL = { weather: 'Weather', crew: 'Who worked', work: 'Work done', deliveries: 'Deliveries', visitors: 'Inspections & visitors', delays: 'Issues / delays',
  photos: 'Photos', notes: 'Notes', noWork: 'No work this day' };

/* ── dates (YYYY-MM-DD, local calendar days; the caller passes today) ── */
function ymdOk(d){ return /^\d{4}-\d{2}-\d{2}$/.test(s(d)); }
function addDays(day, n){ var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dow(day){ return new Date(day + 'T12:00:00Z').getUTCDay(); }
function weekend(day){ var w = dow(day); return w === 0 || w === 6; }
var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayL(day){ return ymdOk(day) ? WD[dow(day)] + ' ' + MON[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) : s(day); }
/* the last n days before today, newest first (yesterday … today − n) */
function pastDays(today, n){ var out = []; n = n || DAYS; if (!ymdOk(today)) return out; for (var i = 1; i <= n; i++) out.push(addDays(today, -i)); return out; }

/* ── people ── */
function namesOf(v){ if (v == null) return []; if (Array.isArray(v)) return v.reduce(function(a, x){ return a.concat(namesOf(x)); }, []); if (typeof v === 'object') return namesOf(v.name || v.email); return s(v).split(/\s*[,;]\s*/).filter(Boolean); }
function same(a, me){ if (!me) return false; var k = s(a); if (!k) return false; return (me.email && low(k) === low(me.email)) || (me.name && norm(k) === norm(me.name)); }
function anySame(v, me){ return namesOf(v).some(function(n){ return same(n, me); }); }
function isSuperOf(job, me){ return !!job && anySame([job.superintendent, job.superName, job.super, job.superEmail], me); }
function isApmOf(job, me){ return !!job && anySame([job.apm, job.apms, job.assistantPm, job.apmEmail], me); }
function isPmOf(job, me){ return !!job && anySame([job.pm, job.projectManager, job.pmName, job.pmEmail], me); }
/* who: { name, email, admin, office } (role flags from the sign-in, never a name) */
function roleOn(job, who){ if (!who) return ''; if (isSuperOf(job, who)) return 'super'; if (isApmOf(job, who)) return 'apm'; if (isPmOf(job, who)) return 'pm'; return ''; }
function canSee(job, who){ return !!who && (who.admin === true || who.office === true || !!roleOn(job, who)); }
function canFill(job, who){ return !!who && (who.admin === true || !!roleOn(job, who)); }
function authorOf(log){ return { name: s(log && (log.createdBy || log.by)), email: s(log && (log.byEmail || log.createdByEmail)) }; }
function isAuthor(log, who){ var a = authorOf(log); return !!who && ((a.email && who.email && low(a.email) === low(who.email)) || (a.name && same(a.name, who))); }
/* a day that has a log: its author, the job's APM, the job's PM, an admin. A day with no log yet: anyone who may fill the job. */
function canEdit(job, log, who){
  if (!who) return false;
  if (who.admin === true) return true;
  if (!log) return canFill(job, who);
  return isAuthor(log, who) || isApmOf(job, who) || isPmOf(job, who);
}
function dead(job){ return !job || job.deleted === true || job.archived === true || /lost|cancel|dead/i.test(s(job.status)); }
/* the jobs this super / APM is on (super or APM field), open or closed within the 30 days */
function myJobs(projects, who, today){
  var from = today ? addDays(today, -DAYS) : '';
  return arr(projects).filter(function(p){
    if (dead(p) || !(isSuperOf(p, who) || isApmOf(p, who))) return false;
    if (/complete|closed/i.test(s(p.status))) { var c = s(p.completedAt || p.closedAt || p.endDate).slice(0, 10); return !!from && ymdOk(c) && c >= from; }
    return true;
  });
}
function hasTeam(job){ return !!job && namesOf([job.apm, job.apms, job.assistantPm, job.superintendent, job.superName, job.super]).length > 0; }

/* ── logs ── */
function live(l){ return arr(l).filter(function(x){ return !x.deleted && ymdOk(x.date); }); }
function logOf(rec, day){ return live(rec && rec.logs).filter(function(x){ return x.date === day; })[0] || null; }
function startOf(job){ var c = [job && job.startDate, job && job.created, job && job.createdAt].map(function(v){ return s(v).slice(0, 10); }).filter(ymdOk).sort(); return c[0] || ''; }
function filled(log){ return !!log && (log.noWork === true || FIELDS.some(function(k){ var v = log[k]; return k !== 'noWork' && k !== 'weather' && (Array.isArray(v) ? v.length > 0 : !!s(v)); })); }
/* every past day of a job: { day, label, weekend, log, state: 'filled' | 'nowork' | 'missing' | 'weekend' | 'before' } */
function pastList(job, rec, today, n){
  var st = startOf(job);
  return pastDays(today, n).map(function(d){
    var lg = logOf(rec, d), we = weekend(d), state;
    if (lg && lg.noWork === true) state = 'nowork';
    else if (filled(lg)) state = 'filled';
    else if (st && d < st) state = 'before';
    else state = we ? 'weekend' : 'missing';
    return { day: d, label: dayL(d), weekend: we, log: lg, state: state };
  });
}
function missingCount(jobs, recs, today, n){
  var t = 0; arr(jobs).forEach(function(j){ t += pastList(j, (recs || {})[s(j.id)] || {}, today, n).filter(function(x){ return x.state === 'missing'; }).length; }); return t;
}
/* the changes an edit makes: { field: { from, to } } — only fields that really change */
function val(v){ return Array.isArray(v) ? JSON.stringify(v.map(function(x){ return x && typeof x === 'object' ? { name: s(x.name), kind: s(x.kind), hours: x.hours == null ? null : +x.hours || 0, id: s(x.id) } : x; })) : typeof v === 'boolean' ? v : s(v); }
function diff(old, next){
  var out = {}; old = old || {};
  FIELDS.forEach(function(k){ if (!(k in (next || {}))) return; var a = val(old[k]), b = val(next[k]); if (a === b || (a === '' && (b === false || b === '[]')) || (b === '' && (a === false || a === '[]'))) return; out[k] = { from: shortV(old[k]), to: shortV(next[k]) }; });
  return out;
}
function shortV(v){ if (Array.isArray(v)) return v.map(function(x){ return x && typeof x === 'object' ? s(x.name) + (x.hours ? ' ' + x.hours + ' h' : '') : s(x); }).filter(Boolean).join(', ').slice(0, 300); if (typeof v === 'boolean') return v ? 'yes' : 'no'; return s(v).slice(0, 300); }
/* the new log after an edit: never silent — a history line with who / when / what changed. who: { name, email }; at: ISO time.
   → { log, changes, error } (error: not allowed / nothing changed) */
function applyEdit(job, log, f, who, at, day){
  if (!canEdit(job, log, who)) return { error: 'Only the person who wrote this log, the job’s APM or PM, or an admin can change it.' };
  var changes = diff(log, f);
  if (log && !Object.keys(changes).length) return { error: 'Nothing changed.', log: log, changes: {} };
  var base = log ? JSON.parse(JSON.stringify(log)) : { date: s(day), by: s(who.name) || s(who.email), byEmail: low(who.email), createdBy: s(who.name) || s(who.email), createdAt: at, history: [] };
  FIELDS.forEach(function(k){ if (k in f) base[k] = k === 'crew' ? cleanCrew(f.crew) : k === 'photos' ? arr(f.photos).slice(0, 60) : k === 'noWork' ? f.noWork === true : s(f[k]).slice(0, 4000); });
  if (base.crew) base.manpower = manpowerOf(base.crew);
  base.history = arr(base.history).concat([{ at: at, by: s(who.name) || s(who.email), email: low(who.email), what: log ? 'edited' : 'created', changes: changes }]).slice(-100);
  base.editedAt = at; base.editedBy = s(who.name) || s(who.email);
  if (log && log.signedAt) base.editedAfterSign = true;
  return { log: base, changes: changes };
}
function cleanCrew(l){ var seen = {}; return arr(l).map(function(x){ var n = s(x.name).slice(0, 80); if (!n || seen[low(n)]) return null; seen[low(n)] = 1; var h = x.hours === '' || x.hours == null ? null : Math.max(0, Math.min(24, +x.hours || 0)); return { name: n, kind: x.kind === 'sub' ? 'sub' : 'staff', hours: h }; }).filter(Boolean).slice(0, 60); }
/* the Site Book's own manpower rows (company + headcount + hours) from who worked */
function manpowerOf(crew){
  var by = {}; cleanCrew(crew).forEach(function(c){ var k = c.kind === 'sub' ? c.name : 'GrayCo'; by[k] = by[k] || { id: 'MP' + norm(k).slice(0, 20), company: k, headcount: 0, hours: 0 }; by[k].headcount++; by[k].hours += c.hours == null ? 0 : c.hours; });
  return Object.keys(by).map(function(k){ return by[k]; });
}
function crewOf(log){
  if (!log) return [];
  if (arr(log.crew).length) return cleanCrew(log.crew);
  return arr(log.manpower).filter(function(m){ return s(m.company); }).map(function(m){ return { name: s(m.company), kind: low(m.company) === 'grayco' ? 'staff' : 'sub', hours: +m.hours || null, count: +m.headcount || 0 }; });
}

/* ── 🗒 Daily notes: the day-by-day timeline, newest first; filters by person and date range ── */
function timeline(rec, o){
  o = o || {};
  var who = low(o.person), from = ymdOk(o.from) ? o.from : '', to = ymdOk(o.to) ? o.to : '';
  return live(rec && rec.logs).filter(function(l){
    if (from && l.date < from) return false; if (to && l.date > to) return false;
    if (who) { var hit = crewOf(l).some(function(c){ return low(c.name) === who; }) || low(l.by) === who || low(l.createdBy) === who || arr(l.history).some(function(h){ return low(h.by) === who; }); if (!hit) return false; }
    return true;
  }).sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
}
function people(rec){ var seen = {}, out = []; live(rec && rec.logs).forEach(function(l){ crewOf(l).map(function(c){ return c.name; }).concat([s(l.by)]).forEach(function(n){ if (n && !seen[low(n)]) { seen[low(n)] = 1; out.push(n); } }); }); return out.sort(); }
/* who worked → days on the job (no pay amounts), most days first */
function laborDays(rec, o){
  var by = {};
  timeline(rec, o).forEach(function(l){ if (l.noWork) return; crewOf(l).forEach(function(c){ var k = low(c.name); by[k] = by[k] || { name: c.name, kind: c.kind, days: 0, hours: 0, last: '' }; by[k].days++; if (c.hours) by[k].hours += c.hours; if (l.date > by[k].last) by[k].last = l.date; }); });
  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return b.days - a.days || (a.name < b.name ? -1 : 1); });
}
/* schedule progress hints (read only): logged work days the schedule does not show, scheduled days with no log, open delays */
function hints(job, rec, sched, today, n){
  var out = [], days = pastDays(today, n || DAYS), on = {};
  arr(sched).forEach(function(x){ if (x && !x.deleted && (s(x.pid) === s(job && job.id) || s(x.projectId) === s(job && job.id))) on[s(x.date)] = 1; });
  var worked = days.filter(function(d){ var l = logOf(rec, d); return l && !l.noWork && crewOf(l).length; });
  var unsched = worked.filter(function(d){ return !on[d]; }), nolog = days.filter(function(d){ return on[d] && !filled(logOf(rec, d)); });
  var delays = days.filter(function(d){ var l = logOf(rec, d); return l && s(l.delays); });
  if (unsched.length) out.push({ kind: 'unscheduled', n: unsched.length, text: unsched.length + ' logged work day' + (unsched.length === 1 ? '' : 's') + ' not on the schedule (last ' + dayL(unsched[0]) + ')' });
  if (nolog.length) out.push({ kind: 'nolog', n: nolog.length, text: nolog.length + ' scheduled day' + (nolog.length === 1 ? '' : 's') + ' with no daily log' });
  if (delays.length) out.push({ kind: 'delays', n: delays.length, text: delays.length + ' day' + (delays.length === 1 ? '' : 's') + ' with issues / delays logged (last ' + dayL(delays[0]) + ')' });
  return out;
}
/* the nudge: once a day, only when something is missing */
function nudgeDue(lastShown, today, n){ return n > 0 && s(lastShown) !== s(today); }
function nudgeText(n){ return 'You have ' + n + ' past day' + (n === 1 ? '' : 's') + ' to fill in'; }

/* ── procedures: a per-job-type template (admins edit it) → the checklist for the day ── */
function procFor(templates, job){
  var t = templates && typeof templates === 'object' ? templates : {}, type = low(job && (job.type || job.jobType));
  var keys = Object.keys(t).filter(function(k){ return k !== 'default' && type && type.indexOf(low(k)) >= 0; });
  var l = keys.length ? t[keys[0]] : t['default'];
  return (Array.isArray(l) ? l : []).map(function(x, i){ return typeof x === 'string' ? { id: 'p' + i + '_' + norm(x).slice(0, 16), text: s(x).slice(0, 200) } : x && x.text ? { id: s(x.id) || 'p' + i, text: s(x.text).slice(0, 200) } : null; }).filter(Boolean).slice(0, 40);
}
var PROC_DEFAULT = { 'default': ['Site walk at start of day', 'Safety check (PPE, ladders, fall protection)', 'Crew and subs checked in', 'Photos of the day\'s work', 'Site clean and secured at end of day', 'Daily log filled in'] };

return { DAYS: DAYS, FIELDS: FIELDS, LABEL: LABEL, PROC_DEFAULT: PROC_DEFAULT, addDays: addDays, weekend: weekend, dayL: dayL, pastDays: pastDays, namesOf: namesOf,
  isSuperOf: isSuperOf, isApmOf: isApmOf, isPmOf: isPmOf, roleOn: roleOn, canSee: canSee, canFill: canFill, canEdit: canEdit, isAuthor: isAuthor, myJobs: myJobs, hasTeam: hasTeam,
  logOf: logOf, filled: filled, pastList: pastList, missingCount: missingCount, diff: diff, applyEdit: applyEdit, cleanCrew: cleanCrew, manpowerOf: manpowerOf, crewOf: crewOf,
  timeline: timeline, people: people, laborDays: laborDays, hints: hints, nudgeDue: nudgeDue, nudgeText: nudgeText, procFor: procFor };
});
