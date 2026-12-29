/* ============================================================================
   costlabor.js — patch COSTCODES (labor): time-clock hours → labor $ per job and cost code, at each person's own pay rate.
   SERVER ONLY. Pay rates (payrollProfiles, users_private) never leave this file: the answer carries $ totals per job / code and
   hours per time segment (who, which day, how long, which code) — never a person's rate, never $ per person.
   · A punch (timesheets / gc_timeclock_<e-mail>) may carry jobSegs: [{ pid, at: 'HH:MM', code?, by? }] — the job picker on the
     clock-in (tools/costcodes_labor.js). A segment runs from its "at" to the next segment's "at" (or the clock-out). Time before
     the first segment, and punches without segments (every punch from before this patch), are "no job" — never on a job.
   · patch PAYEXACT: which punches count, and their minutes, come from the one payroll rule (_lib/payexact.js) — closed punches, past
     midnight too; a clock-out the CRM filled in counts once the office confirmed it. A 🚨 call-out is costed at 1.5×.
   · Rate: hourly → the hourly rate in effect that day (payrollProfiles.hourlyRate + rateHistory, else users_private.hourlyRate);
     day rate → the day rate shared over that day's segments by hours; salaried / owner / commission / no rate → hours shown,
     not costed ("not costed" hours on the job).
   · Weekly overtime (over the person's own line, 40 h when none, in payroll's work week — Monday–Sunday only when no payroll settings are passed — hourly people): the overtime premium at the person's average rate that week,
     shared over the jobs worked that week by hours ("OT premium"). $ per person only for company-wide viewers (strip).
   · Code: the PM's pick on the job (job.ccMap['lab:<punch id>:<n>']) › the segment's own code (set at clock-in from the
     scheduled entry's trade or the person's default) › the person's default (gc_cost_codes.people) › Unassigned ('').
   ============================================================================ */
'use strict';
const X = require('./payexact.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function n2(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function toMin(hm){ const m = /^(\d{1,2}):(\d{2})/.exec(s(hm)); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
/* the Monday that starts the week of a date */
function weekOf(d){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); if (!m) return ''; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), w = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - w * 864e5).toISOString().slice(0, 10); }
function code6(v){ const m = /^(\d{2})[\s.\-_]?(\d{2})[\s.\-_]?(\d{2})(?!\d)/.exec(s(v)); return m ? m[1] + ' ' + m[2] + ' ' + m[3] : ''; }

/* every punch once: "timesheets" + each person's own key, one copy of an id (X.newer) */
function punches(timesheets, ownLists){
  const by = {}, order = [];
  arr(timesheets).concat.apply(arr(timesheets), (ownLists || []).map(arr)).forEach(function(e){
    if (!e.id) return; const k = s(e.id), o = by[k];
    if (!o) { by[k] = e; order.push(k); } else by[k] = X.newer(e, o);   /* patch PAYEXACT: the office's copy first, like payroll */
  });
  return order.map(function(k){ return by[k]; }).filter(function(e){ return e.deleted !== true; });
}
/* the person on a punch: the time clock stores the signed-in name */
function personOf(name, people){ const n = low(name); if (!n) return null; return arr(people).filter(function(u){ return low(u.name) === n || low(u.email) === n || low(u.email).split('@')[0] === n; })[0] || null; }
function profileOf(u, profiles){
  if (!u) return null; const id = s(u.id), em = low(u.email), nm = low(u.name);
  return arr(profiles).filter(function(p){ return (id && s(p.userId) === id) || (em && low(p.email) === em) || (nm && low(p.name) === nm); })
    .sort(function(a, b){ return s(b.updatedAt) < s(a.updatedAt) ? -1 : 1; })[0] || null;
}
function rateAsOf(prof, field, date){
  const cur = n2(prof && prof[field]), d = s(date).slice(0, 10), hist = arr(prof && prof.rateHistory);
  const later = hist.filter(function(e){ return e.field === field && s(e.effective).slice(0, 10) > d; })
    .sort(function(a, b){ return s(a.effective).localeCompare(s(b.effective)) || s(a.at).localeCompare(s(b.at)); });
  return later.length ? n2(later[0].from) : cur;
}
/* how this person is paid on that day: { kind: 'hourly' | 'day' | 'none', rate } (stays in here) */
function payOf(u, prof, priv, date){
  const pt = low((prof && prof.payType) || (u && u.payType));
  if (pt === 'day_rate') { const r = rateAsOf(prof, 'dayRate', date); return r > 0 ? { kind: 'day', rate: r } : { kind: 'none', rate: 0 }; }
  if (pt && pt !== 'hourly') return { kind: 'none', rate: 0 };
  let r = prof ? rateAsOf(prof, 'hourlyRate', date) : 0;
  if (!(r > 0)) r = n2(priv && priv.hourlyRate);
  if (!(r > 0) && pt !== 'hourly') return { kind: 'none', rate: 0 };
  return r > 0 ? { kind: 'hourly', rate: r } : { kind: 'none', rate: 0 };
}
/* the segments of one closed punch: [{ i, pid, code, mins }] (+ the minutes on no job) */
function segsOf(p){
  const r = X.read(p), a = toMin(p.clockIn);   /* patch PAYEXACT */
  if ((r.state !== 'ok' && p.payroll !== false) || !isFinite(a)) return null;
  let b = toMin(p.clockOut); if (!isFinite(b)) return null; if (b < a) b += 1440; if (b <= a) return null;
  const L = arr(p.jobSegs).map(function(x, i){ let at = toMin(x.at); if (isFinite(at) && b > 1440 && at < a) at += 1440; return { i: i, pid: s(x.pid), code: code6(x.code), at: at }; }).filter(function(x){ return isFinite(x.at); }).sort(function(x, y){ return x.at - y.at || x.i - y.i; });
  const out = []; let noJob = 0;
  if (!L.length) return { segs: [], noJob: r.state === 'ok' ? r.mins : b - a };
  if (L[0].at > a) noJob += Math.min(b, L[0].at) - a;
  L.forEach(function(x, k){
    const st = Math.max(a, x.at), en = Math.min(b, k + 1 < L.length ? L[k + 1].at : b);
    if (en <= st) return;
    if (!x.pid) { noJob += en - st; return; }
    out.push({ i: x.i, pid: x.pid, code: x.code, mins: en - st });
  });
  /* patch PAYEXACT: the minutes payroll pays (breaks off, a night the clock moves): shared over the day's jobs */
  const all = out.reduce(function(t, x){ return t + x.mins; }, noJob);
  if (r.state === 'ok' && all > 0 && Math.abs(all - r.mins) > 0.01) { const f = r.mins / all; out.forEach(function(x){ x.mins *= f; }); noJob *= f; }
  return { segs: out, noJob: noJob };
}

/* the answer: { jobs: { pid: { cost, hours, notCostedHours, byCode: { code: { cost, hours } }, segs: [...] } }, noJobHours } */
function compute(d, opt){
  d = d || {}; opt = opt || {};
  const people = arr(d.users), profiles = arr(d.payrollProfiles), priv = obj(d.usersPrivate), cc = obj(d.costCodes), peopleDef = {};
  Object.keys(obj(cc.people)).forEach(function(k){ const c = code6(cc.people[k]); if (c) peopleDef[low(k)] = c; });
  const projects = {}; arr(d.projects).forEach(function(p){ if (p.id) projects[s(p.id)] = p; });
  const want = opt.pids ? (function(){ const m = {}; opt.pids.forEach(function(x){ m[s(x)] = 1; }); return m; })() : null;
  const jobs = {}; let noJobHours = 0;
  function job(pid){ if (!jobs[pid]) jobs[pid] = { cost: 0, hours: 0, notCostedHours: 0, otPremium: 0, byCode: {}, segs: [] }; return jobs[pid]; }
  /* pass 1: every segment of every closed punch (all jobs — a week's overtime needs the whole week), + each hourly person's week */
  const recs = [], wk = {};
  /* PAYBIWEEKLY: overtime weeks are payroll's own work weeks (the first period start decides them: Thursday–Wednesday by default) when the
     payroll settings are passed — the same weeks the paycheck uses; without them, Monday–Sunday as before */
  const PR = d.payrollSettings !== undefined ? require('./payreview.js') : null, SC = PR ? PR.sched(obj(d.payrollSettings)) : null;
  const wkOf = SC ? function(x){ const t = s(x).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? PR.workweekOf(SC, t) : ''; } : weekOf;
  punches(d.timesheets, d.ownLists).forEach(function(p){
    const sg = segsOf(p); if (!sg) return;
    noJobHours += sg.noJob / 60;
    const u = personOf(p.user, people), prof = profileOf(u, profiles), pay = payOf(u, prof, u ? obj(priv[s(u.id)]) : null, p.date);
    const dayMins = sg.segs.reduce(function(t, x){ return t + x.mins; }, 0) + sg.noJob;
    const wkey = pay.kind === 'hourly' ? low((u && u.id) || p.user) + '|' + wkOf(p.date) : '';
    if (wkey) { const W = wk[wkey] || (wk[wkey] = { hours: 0, rateSum: 0, rateH: 0, jobH: 0 }); W.otAt = n2(prof && prof.otAfter) || 40; W.mult = n2(prof && prof.otMultiplier) || 1.5; W.hours += dayMins / 60; if (!p.emergency) { W.rateSum += pay.rate * dayMins / 60; W.rateH += dayMins / 60; } }
    sg.segs.forEach(function(x){ recs.push({ p: p, u: u, pay: pay, x: x, dayMins: dayMins, wkey: wkey }); if (wkey && !p.emergency) wk[wkey].jobH += x.mins / 60; });
  });
  /* weekly overtime (over 40 h, Monday–Sunday): the overtime premium at the person's average rate that week, spread over the
     jobs worked that week by their hours ("OT premium"); a 🚨 call-out is already paid 1.5× and takes no share */
  Object.keys(wk).forEach(function(k){ const W = wk[k], ot = Math.min(W.rateH, Math.max(0, W.hours - W.otAt)); W.prem = ot > 0 && W.rateH > 0 && W.jobH > 0 ? ot * (W.mult - 1) * (W.rateSum / W.rateH) : 0; });
  recs.forEach(function(r){
    const p = r.p, u = r.u, pay = r.pay, x = r.x;
    if (want && !want[x.pid]) return;
    const pj = projects[x.pid] || {}, map = obj(pj.ccMap), key = 'lab:' + s(p.id) + ':' + x.i;
    let code = '', src = '';
    const pick = s(map[key]);
    if (pick === '-') { code = ''; src = 'person'; }
    else if (code6(pick)) { code = code6(pick); src = 'person'; }
    else if (x.code) { code = x.code; src = 'clock-in'; }
    else if (peopleDef[low(u && u.name)] || peopleDef[low(u && u.email)] || peopleDef[low(p.user)]) { code = peopleDef[low(u && u.name)] || peopleDef[low(u && u.email)] || peopleDef[low(p.user)]; src = 'person default'; }
    const hrs = x.mins / 60, mult = p.emergency ? 1.5 : 1;
    const W = r.wkey ? wk[r.wkey] : null, ot = W && W.prem && !p.emergency ? W.prem * hrs / W.jobH : 0;
    const cost = (pay.kind === 'hourly' ? hrs * pay.rate * mult : pay.kind === 'day' ? pay.rate * (x.mins / Math.max(1, r.dayMins)) : 0) + ot;
    const J = job(x.pid), B = J.byCode[code] || (J.byCode[code] = { cost: 0, hours: 0, ot: 0 });
    J.hours += hrs; B.hours += hrs;
    if (pay.kind === 'none') J.notCostedHours += hrs; else { J.cost += cost; B.cost += cost; J.otPremium += ot; B.ot += ot; }
    J.segs.push({ key: key, person: s((u && u.name) || p.user), date: s(p.date).slice(0, 10), hours: Math.round(hrs * 100) / 100, code: code, src: src, costed: pay.kind !== 'none', emergency: !!p.emergency, cost: r2(cost), ot: r2(ot) });
  });
  Object.keys(jobs).forEach(function(k){
    const J = jobs[k]; J.cost = r2(J.cost); J.otPremium = r2(J.otPremium); J.hours = Math.round(J.hours * 100) / 100; J.notCostedHours = Math.round(J.notCostedHours * 100) / 100;
    Object.keys(J.byCode).forEach(function(c){ J.byCode[c].cost = r2(J.byCode[c].cost); J.byCode[c].ot = r2(J.byCode[c].ot); J.byCode[c].hours = Math.round(J.byCode[c].hours * 100) / 100; });
    J.segs.sort(function(a, b){ return b.date < a.date ? -1 : b.date > a.date ? 1 : 0; });
  });
  return { jobs: jobs, noJobHours: Math.round(noJobHours * 100) / 100 };
}

/* which jobs this person may see (the CRM's rule: admins / owners / the office all; a PM, APM or estimator their own jobs) */
const JOB_ROLES = /project manager|\bpm\b|\bapm\b|assistant p|estimator/i;
function scope(viewer, people, projects){
  viewer = viewer || {};
  const u = arr(people).filter(function(x){ return low(x.email) === low(viewer.email); })[0] || null;
  const role = s(u && u.role), name = low(u && u.name) || low(viewer.name);
  if (low(viewer.role) === 'admin' || /admin|owner|office|bookkeep|account/i.test(role) || low(u && u.payType) === 'owner') return { all: true, pids: null, role: role };
  if (!JOB_ROLES.test(role) || !name) return { all: false, pids: [], role: role, denied: true };
  const pids = arr(projects).filter(function(p){
    if ([p.pm, p.apm, p.assistantPm, p.estimator].some(function(x){ return low(x) === name; })) return true;
    return Array.isArray(p.extraAccess) && p.extraAccess.some(function(x){ return low(x) === name; });
  }).map(function(p){ return s(p.id); });
  return { all: false, pids: pids, role: role };
}
/* never let a rate out, whatever is asked for */
/* never let a rate out, whatever is asked for; $ per person only for those who see the company's costs (keep = true) —
   a PM / APM / estimator gets hours per person and $ per code / job */
function strip(out, keep){ Object.keys(out.jobs || {}).forEach(function(k){ out.jobs[k].segs.forEach(function(x){ delete x.rate; if (!keep) { delete x.cost; delete x.ot; } }); }); return out; }

module.exports = { personOf: personOf, profileOf: profileOf /* patch DAVIS */, weekOf: weekOf, compute: compute, scope: scope, strip: strip, punches: punches, segsOf: segsOf, payOf: payOf, code6: code6 };
