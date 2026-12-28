/* ============================================================================
   autoideas.js — the owner's automation ideas of 12/4 (patch AUTOIDEAS), the pure rules shared by the CRM page and the server.

   A. 📋 MY DAY for PM-role users (role-based, never by name): an in-CRM card at the top when a PM opens the CRM between 6 and 9 AM
      Central (admin-editable hours) on a weekday — once a day, dismissible, never a pop-up, never a text. After the window the CRM
      opens normally; the list is still one tap away ("📋 My day"). Lines: today's appointments, customers to
      call about their estimate (patch ESTCALL), overdue draws on their jobs, active jobs with no photos in 7 days.
   D. 💵 CASH FORECAST — admins / owners only, a card in ⚙ Admin: draws coming due in the next 14 days, past-due amounts and the
      signed contract backlog left to bill. Contracts only (green jobs): no bids, no estimates. Amounts are shown on the card only,
      never logged.
   E. 📷 PHOTO NUDGE — "📷 No photos in N days" on a PM's active jobs (7 days or more). A nudge only: nothing ever blocks closing
      a job.
   (B, the sub paper expiry chase, is in _lib/care11.js + portal-access.js; C was dropped by the owner.)

   No fetch, no storage, no timers here. This file is copied word for word into index.html (window._gcAutoIdeas) by
   tools/patch_AUTOIDEAS.py.
   ============================================================================ */
(function(root){
'use strict';
var TZ = 'America/Chicago', DAY = 864e5;
var DEF = { from: 6, to: 9 };                /* the morning window, Central, [from, to) */
var EST_DAYS = 3, PHOTO_DAYS = 7, SOON_DAYS = 14;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function ymd(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); if (!t) return ''; var d = new Date(/^\d{10,13}$/.test(t) ? (t.length > 10 ? +t : +t * 1000) : t); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
function addDays(day, n){ var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY); }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
function clip(v, n){ var t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

/* ── the Central wall clock ── */
function central(now){
  var parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now == null ? Date.now() : now));
  var o = {}; parts.forEach(function(p){ o[p.type] = p.value; });
  return { wd: o.weekday, hour: parseInt(o.hour, 10) % 24, ymd: o.year + '-' + o.month + '-' + o.day };
}
function weekday(now){ var w = central(now).wd; return w !== 'Sat' && w !== 'Sun'; }

/* ── A: the window (admin setting) and "show now?" ── */
function hourOk(h, d){ h = parseInt(h, 10); return isFinite(h) && h >= 0 && h <= 24 ? h : d; }
function windowOf(cfg){
  cfg = cfg && typeof cfg === 'object' ? cfg : {};
  var f = hourOk(cfg.from, DEF.from), t = hourOk(cfg.to, DEF.to);
  if (t <= f) { f = DEF.from; t = DEF.to; }
  return { from: f, to: t };
}
/* the card opens by itself only for a PM role, on a weekday, inside the window, once a day (lastDay = the day it last showed) */
function showMorning(now, cfg, lastDay, isPm){
  if (!isPm) return { show: false, why: 'not a PM role' };
  var c = central(now), w = windowOf(cfg);
  if (c.wd === 'Sat' || c.wd === 'Sun') return { show: false, why: 'weekend', day: c.ymd };
  if (c.hour < w.from || c.hour >= w.to) return { show: false, why: 'outside ' + w.from + '–' + w.to, day: c.ymd };
  if (s(lastDay) === c.ymd) return { show: false, why: 'already shown today', day: c.ymd };
  return { show: true, day: c.ymd };
}
/* PM-role (the role the CRM gives the person: Project Manager / Assistant PM; an admin viewing as PM counts) */
function isPmRole(role){ return /project\s*manager|\bapm\b|assistant\s*p(m|roject)|^pm$/i.test(s(role)); }
/* owners / admins (the cash forecast) */
function isOwnerAdminRole(role, payType){ return /^(admin|administrator|owner)\b/i.test(s(role)) || low(payType) === 'owner'; }

/* ── whose job ── */
function samePerson(v, me){
  var t = low(v); if (!t || !me) return false;
  if (me.email && t === low(me.email)) return true;
  var n = low(me.name); if (!n) return false;
  if (t === n) return true;
  var first = n.split(/\s+/)[0];
  return first.length >= 3 && t.split(/\s+/)[0] === first && (t.split(/\s+/).length === 1 || t.indexOf(n.split(/\s+/).slice(-1)[0]) >= 0);
}
function myJob(p, me){ return !!p && [p.pm, p.pmEmail, p.apm, p.assistantPm, p.projectManager, p.projectManagerEmail].some(function(v){ return samePerson(v, me); }); }

/* ── jobs ── */
function stage(p){ return low(p && (p.status || p.stage)).replace(/[\s-]+/g, '_'); }
function isDead(p){ return /lost|dead|cancel|declin|void|spam|duplicate/.test(stage(p)); }
function isClosed(p){ return /complete|closed|done|finished|paid_in_full|archiv|warranty/.test(stage(p)) || p.archived === true || p.paidInFull === true; }
function isGreen(p){
  if (!p || p.deleted === true || p._deleted === true || isDead(p)) return false;
  return /^(approved|approved_sold|sold|active|in_progress|contract_signed.*|signed|won|contracted|scheduled|started|production)$/.test(stage(p)) ||
    !!(s(p.contractSignedAt) || s(p.signedAt)) || p.contractSigned === true;
}
function isActive(p){ return !!p && p.deleted !== true && !isDead(p) && !isClosed(p) && !/^(bidding|bid|bid_submitted|lead|new_lead|estimating|contacted|draft)$/.test(stage(p)); }
function liveJobs(data){
  var dead = {}; (Array.isArray(data && data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  return arr(data && data.projects).filter(function(p){ return s(p.id) && p.deleted !== true && p._deleted !== true && !dead[s(p.id)]; });
}
function jobTag(p){ var st = s(p.address || p.jobAddress).split(',')[0].trim(); return [s(p.autoPO || p.po) ? 'PO ' + s(p.autoPO || p.po) : '', clip(p.name, 50), st && low(p.name).indexOf(low(st)) < 0 ? st : ''].filter(Boolean).join(' · '); }
function contractOf(p){ var v = 0; ['contractAmount', 'contractAmt', 'contract', 'contractValue', 'contractTotal', 'contract_amount'].some(function(k){ var n = num(p[k]); if (n > 0) { v = n; return true; } return false; }); return v; }

/* ── invoices (client draws) ── */
function invoices(data){ var a = arr(data && data.invoices); return a.length ? a : arr(data && data.invs); }
function isClientInv(i){ return !!i && i.deleted !== true && !/^(sub|supplier|vendor|bill|mpo)$/.test(low(i.type)) /* patch SUPPLIEROWED */ && !/void|cancel/i.test(s(i.status)) && !s(i.subId); }
function invTotal(i){ return num(i.amount != null ? i.amount : (i.total != null ? i.total : i.amt)); }
/* patch MONEYFLOW: the one paid / owed rule (/onesource-core.js) — the page's window.GCOneSrc, the server's file */
function MF(){ return typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc.inv : require('../../../onesource-core.js').inv; }
function invBal(i){ return Math.max(0, MF().balance(i)); }
function invDue(i){ return ymd(i.dueDate || i.due || i.dueOn); }
function isDraft(i){ return /draft|not\s*sent|unsent/i.test(s(i.status)); }
function invNo(i){ return s(i.number || i.invNumber || i.num || i.invoiceNumber || i.id); }

/* ── photos: the newest photo of a job (CompanyCam index summary ccidx.p + GrayCo uploads + the job's own stamp) ── */
function photoIndex(ccidx, docs){
  var by = {};
  var put = function(pid, t){ pid = s(pid); if (!pid || !(t > 0)) return; if (!by[pid] || by[pid] < t) by[pid] = t; };
  var p = ccidx && typeof ccidx === 'object' && ccidx.p && typeof ccidx.p === 'object' ? ccidx.p : {};
  Object.keys(p).forEach(function(k){ var x = p[k]; if (Array.isArray(x) && +x[0] > 0) put(x[3], (+x[1] || 0) * 1000); });
  arr(docs).forEach(function(d){
    if (d.deleted === true) return;
    if (!(/^image\//i.test(s(d.type)) || /photo/i.test(s(d.cat)) || /\.(jpe?g|png|heic|webp)$/i.test(s(d.name)))) return;
    put(pidOf(d), Date.parse(s(d.uploadedAt || d.at || d.createdAt)) || 0);
  });
  return by;
}
function lastPhotoMs(p, idx){ var a = (idx && idx[s(p.id)]) || 0, b = Date.parse(s(p.lastPhotoAt)) || 0; return Math.max(a, b); }
/* E: the chip for one job — null when there is nothing to say (not active, or a photo within 7 days). Never blocks anything. */
function photoChip(p, idx, now){
  if (!isActive(p)) return null;
  var last = lastPhotoMs(p, idx), today = central(now).ymd;
  if (!last) {
    var since = ymd(p.startDate || p.start || p.contractSignedAt || p.createdAt || p.created);
    var d0 = since ? daysBetween(since, today) : null;
    if (d0 != null && d0 < PHOTO_DAYS) return null;   /* a brand-new job gets its first week */
    return { days: null, label: '📷 No photos yet', blocks: false };
  }
  var d = daysBetween(central(last).ymd, today);
  return d >= PHOTO_DAYS ? { days: d, label: '📷 No photos in ' + d + ' days', blocks: false } : null;
}

/* ── A: one PM's list ── */
var APPT_WORDS = /appoint|site\s*visit|estimate|inspection|walk\s*-?\s*through|consult|measure|meeting|assessment/i;
function isAppt(r){
  if (!r || r.deleted === true || r._deleted === true || r.cancelled === true || r.canceled === true || /cancel/i.test(s(r.status))) return false;
  if ((s(r.vendor) || s(r.subId) || s(r.sub)) && !s(r.leadId)) return false;
  return !!(s(r.apptKind) || r.source === 'sendpm' || r.appointment === true || APPT_WORDS.test(s(r.type) + ' ' + s(r.title) + ' ' + s(r.kind)));
}
/* ── patch ESTCALL (owner 12/28): "call" on working day 3 and working day 7 after an estimate went out — a line for the job's PM inside
   the CRM (My day, the phone Home, the To-Do) from 7 AM Central. Gone once a call or an answer is noted, or the job is won, lost or on
   hold. A call on day 3 clears it until day 7. Older than 30 days: not listed. Nothing is sent to anybody. No amounts. ── */
var CALL_STEPS = [3, 7], CALL_OLD = 30;
var WON_LOST = /^(approved|approved_sold|sold|active|in_progress|contract_signed.*|signed|won|contracted|scheduled|started|production|on_hold|hold|paused|converted)$/;
function dayOff(day){   /* the days nobody works: the weekend, New Year's Day, July 4, Thanksgiving, Christmas */
  var d = new Date(day + 'T12:00:00Z'), w = d.getUTCDay(), md = day.slice(5);
  return w === 0 || w === 6 || md === '01-01' || md === '07-04' || md === '12-25' || (md.slice(0, 2) === '11' && w === 4 && d.getUTCDate() >= 22 && d.getUTCDate() <= 28);
}
function workDay(from, n){ var d = from; while (n > 0) { d = addDays(d, 1); if (!dayOff(d)) n--; } return d; }
function workDays(from, to){ var n = 0, d = from; while (d < to) { d = addDays(d, 1); if (!dayOff(d)) n++; } return n; }
function dayOf(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; var ms = /^\d{10,13}$/.test(t) ? (t.length > 10 ? +t : +t * 1000) : Date.parse(t); return isFinite(ms) ? central(ms).ymd : ''; }
/* the days a call or an answer was noted on this job / lead */
function talks(r){
  if (!r) return [];
  var out = [r.lastCallAt, r.lastReplyAt];
  ['activity', 'comments', 'log', 'calls', 'followUps'].forEach(function(f){ arr(r[f]).forEach(function(h){
    if (f === 'calls' || /^(call|phone|reply|answer|meeting)/i.test(s(h.type || h.kind)) || /\b(called|spoke|talked|voicemail|answered)\b|📞 call/i.test(s(h.text || h.note || h.body || h.msg))) out.push(h.at || h.date || h.when || h.ts || h.createdAt);
  }); });
  return out.map(dayOf).filter(Boolean);
}
function estCalls(data, me, o){
  o = o || {}; data = data || {};
  var c = central(o.now), today = c.ymd; if (c.hour < (o.hour == null ? 7 : o.hour)) return [];
  var jobs = liveJobs(data), leads = arr(data.leads).filter(function(l){ return l.deleted !== true; }), best = {};
  var jobBy = {}, leadBy = {}; jobs.forEach(function(p){ jobBy[s(p.id)] = p; }); leads.forEach(function(l){ leadBy[s(l.id)] = l; });
  var leadOf = function(p, id){ return leadBy[s(id)] || (p && (leadBy[s(p.leadId)] || leadBy[s(p.fromLeadId)] || leads.filter(function(l){ return [l.pid, l.projectId, l.jobId].some(function(x){ return s(x) && s(x) === s(p.id); }); })[0])) || null; };
  var put = function(e, p, l, sent){
    var d = dayOf(sent); if (!d || (!p && !l)) return;
    var won = p && dayOf(p.contractSignedAt || p.signedAt), extra = !!won && d > won && isActive(p) && !/hold|paused/.test(stage(p));   /* extra work priced after the job was won: still a call */
    if (p && !extra && (isGreen(p) || isClosed(p) || isDead(p) || WON_LOST.test(stage(p)))) return;
    if (l && !extra && (WON_LOST.test(stage(l)) || WON_LOST.test(low(l.stage).replace(/[\s-]+/g, '_')) || /lost|dead|declin|junk|archiv|hold/i.test(s(l.stage) + ' ' + s(l.status)))) return;
    var pm = function(r){ return r ? [r.pmEmail, r.projectManagerEmail, r.pm, r.projectManager].filter(s) : []; }, who = pm(p); if (!who.length) who = pm(l); if (!who.length && e) who = [e.pm, e.estimator, e.createdBy, e.owner].filter(s).slice(0, 1);
    if (!who.some(function(v){ return samePerson(v, me); })) return;
    var k = p ? 'p:' + s(p.id) : 'l:' + s(l.id); if (best[k] && best[k].sent >= d) return;
    best[k] = { sent: d, e: e, p: p, l: l };
  };
  arr(data.estimates).forEach(function(e){
    if (e.deleted === true || e.archived === true || /(^|[^a-z])signed|won|accept|approved|lost|declin|void|archiv/i.test(s(e.status)) || e.signed === true || s(e.signedAt)) return;
    if (!s(e.sentAt) && (!/sent|submitted|delivered|await/i.test(s(e.status)) || /approv/i.test(s(e.status)))) return;   /* waiting for our own approval is not sent */
    var p = jobBy[pidOf(e)] || null; if (pidOf(e) && !p) return; put(e, p, leadOf(p, e.leadId), e.sentAt || e.submittedAt || e.deliveredAt || e.updatedAt || e.savedAt);
  });
  jobs.forEach(function(p){ var t = s(p.proposalSentAt) || s(p.estimateSentAt); if (t) put(null, p, leadOf(p), t); });
  return Object.keys(best).map(function(k){
    var b = best[k], n = workDays(b.sent, today); if (n < CALL_STEPS[0] || daysBetween(b.sent, today) > CALL_OLD) return null;
    var step = n >= CALL_STEPS[1] ? CALL_STEPS[1] : CALL_STEPS[0], due = workDay(b.sent, step), last = talks(b.p).concat(talks(b.l)).filter(function(d){ return d >= b.sent; }).sort().pop() || '';
    if (last && (step === CALL_STEPS[0] || last >= due)) return null;
    var p = b.p || {}, l = b.l || {}, name = clip(p.client || p.clientName || l.client || l.contactName || l.name || p.name || 'the customer', 50);
    return { key: k + ':' + step, id: s(b.e && b.e.id), pid: s(p.id), leadId: s(l.id), step: step, days: n, sent: b.sent, due: due, name: name, phone: s(p.clientPhone || p.phone || l.phone || l.contactPhone), job: clip(p.name || l.name, 60), label: 'Call ' + name + ' about the estimate — sent ' + n + ' working days ago' };
  }).filter(Boolean).sort(function(a, b){ return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
}

/* data = { projects, leads, estimates, invoices|invs, schedule, projectDocs, gc_deleted_projects }, me = { email, name }, o = { now, ccidx } */
function myDay(data, me, o){
  o = o || {}; data = data || {};
  var now = o.now == null ? Date.now() : o.now, today = central(now).ymd;
  var jobs = liveJobs(data), byId = {}; jobs.forEach(function(p){ byId[s(p.id)] = p; });
  var mine = jobs.filter(function(p){ return myJob(p, me); }), mineId = {}; mine.forEach(function(p){ mineId[s(p.id)] = 1; });
  var out = { day: today, appts: [], estimates: [], draws: [], photos: [] };
  arr(data.schedule).forEach(function(r){
    if (!isAppt(r) || ymd(r.date) !== today) return;
    var p = byId[pidOf(r)];
    var forMe = (p && mineId[s(p.id)]) || [r.pm, r.pmEmail, r.assignee, r.assignedTo, r.with, r.who, r.staff].some(function(v){ return samePerson(v, me); });
    if (!forMe) return;
    out.appts.push({ id: s(r.id), pid: p ? s(p.id) : '', time: s(r.time || r.startTime), label: (s(r.time || r.startTime) ? s(r.time || r.startTime) + ' — ' : '') + clip(r.title || r.type || 'Appointment', 60) + (p ? ' · ' + jobTag(p) : r.address ? ' · ' + clip(r.address, 50) : '') });
  });
  out.appts.sort(function(a, b){ return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
  out.estimates = estCalls(data, me, { now: now, hour: 0 });   /* patch ESTCALL: day 3 and day 7, gone once called (it was: every estimate unsigned 3+ days) */
  invoices(data).forEach(function(i){
    if (!isClientInv(i) || isDraft(i) || /^(supplier|vendor|bill|mpo)$/.test(low(i.type))) return;   /* patch ACCTWALK (3): a supplier's bill is not a draw */
    var pid = pidOf(i); if (!mineId[pid]) return;
    var due = invDue(i); if (!due || due >= today || invBal(i) <= 0) return;
    out.draws.push({ id: invNo(i), pid: pid, days: daysBetween(due, today), label: '💵 Draw #' + invNo(i) + ' overdue ' + daysBetween(due, today) + ' days — ' + jobTag(byId[pid]) });   /* no amounts: the PM list never carries money */
  });
  var idx = o.photoIdx || photoIndex(o.ccidx, data.projectDocs);
  mine.forEach(function(p){ var c = photoChip(p, idx, now); if (c) out.photos.push({ pid: s(p.id), days: c.days, label: c.label + ' — ' + jobTag(p) }); });
  out.count = out.appts.length + out.estimates.length + out.draws.length + out.photos.length;
  return out;
}

/* ── D: the cash forecast (contracts only) ── */
function cashForecast(data, o){
  o = o || {}; data = data || {};
  var now = o.now == null ? Date.now() : o.now, today = central(now).ymd, until = addDays(today, SOON_DAYS);
  var jobs = liveJobs(data).filter(isGreen), byId = {}; jobs.forEach(function(p){ byId[s(p.id)] = p; });
  var due = { total: 0, items: [] }, past = { total: 0, items: [] }, back = { total: 0, items: [] }, billed = {};
  invoices(data).forEach(function(i){
    if (!isClientInv(i)) return;
    var pid = pidOf(i), p = byId[pid]; if (!p) return;   /* a bid's / an estimate's invoice never counts */
    if (!isDraft(i)) billed[pid] = (billed[pid] || 0) + invTotal(i);
    var bal = isDraft(i) ? invTotal(i) : invBal(i), d = invDue(i); if (bal <= 0 || !d) return;
    var row = { pid: pid, inv: invNo(i), due: d, amount: Math.round(bal * 100) / 100, job: jobTag(p), draft: isDraft(i) };
    if (d < today) { if (!row.draft) { past.items.push(row); past.total += row.amount; } }
    else if (d <= until) { due.items.push(row); due.total += row.amount; }
  });
  jobs.forEach(function(p){
    if (isClosed(p)) return;
    var c = contractOf(p); if (!(c > 0)) return;
    var left = Math.max(0, Math.round((c - (billed[s(p.id)] || 0)) * 100) / 100); if (!left) return;
    back.items.push({ pid: s(p.id), job: jobTag(p), contract: c, left: left }); back.total += left;
  });
  due.items.sort(function(a, b){ return a.due < b.due ? -1 : 1; }); past.items.sort(function(a, b){ return a.due < b.due ? -1 : 1; }); back.items.sort(function(a, b){ return b.left - a.left; });
  [due, past, back].forEach(function(x){ x.total = Math.round(x.total * 100) / 100; });
  return { day: today, until: until, dueSoon: due, pastDue: past, backlog: back, contracts: jobs.length };
}

var API = { V: 1, TZ: TZ, DEF: DEF, EST_DAYS: EST_DAYS, PHOTO_DAYS: PHOTO_DAYS, SOON_DAYS: SOON_DAYS, central: central, weekday: weekday, windowOf: windowOf, showMorning: showMorning,
  isPmRole: isPmRole, isOwnerAdminRole: isOwnerAdminRole, samePerson: samePerson, myJob: myJob, isGreen: isGreen, isActive: isActive, isClosed: isClosed, photoIndex: photoIndex,
  photoChip: photoChip, myDay: myDay, estCalls: estCalls, cashForecast: cashForecast, jobTag: jobTag, contractOf: contractOf, addDays: addDays, daysBetween: daysBetween };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root._gcAutoIdeas = API;
})(this);
