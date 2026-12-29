/* teamperf-core.js: patch TEAMPERF. The plain arithmetic of 👥 Team activity → Performance. No page, no cloud: records in, numbers out.
   Loaded only when an admin opens the report (tools/teamact.js); also by tools/tests/test_TEAMPERF_fn.mjs.
   THE RULES
   • ESTIMATORS ARE CREDITED BY ASSIGNMENT ONLY: commercial work counts for the estimator the CRM had on that lead or job on the day of the work (aiwork-core creditAt), never for
     who made, saved, sent or uploaded it. Work with nobody assigned is shown on the team page only.
   • One lead = one bid: versions, copies and joined leads count once.
   • Jobs: a job's results (invoiced, collected, change orders, stage) count for the person who was its PM that day (job assignLog, kept since 12/4/2026).
   • Automatic actions count for nobody. A record with no name counts for nobody and is counted as "no name".
   • What is not recorded is null with a reason, never 0. No score, no rank, no targets of our own.
   • Superintendents and Assistant PMs get no money on their page.
   API: GCTeamPerf.make(data, opts) → { person(key, from, to), team(from, to), people, roleOf }; .period(kind, today, from, to); .MEASURES; .points() */
(function(root, make){ var X = make(); if (typeof module === 'object' && module.exports) module.exports = X; else root.GCTeamPerf = X; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(n * 100) / 100; }

/* ══ days, always Central ══ */
var FMT = null; try { FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
var MEMO = {}, MN = 0;
function p2(n){ return ('0' + n).slice(-2); }
function clock(t){ var o = {}; FMT.formatToParts(new Date(t)).forEach(function(p){ o[p.type] = +p.value; }); return o; }
function dayOfMs(t){ var k = Math.floor(t / 9e5); if (MEMO[k]) return MEMO[k]; if (++MN > 20000) { MEMO = {}; MN = 0; } var o = clock(t); return (MEMO[k] = o.year + '-' + p2(o.month) + '-' + p2(o.day)); }
/* a Memphis clock time "2026-12-20T17:00" → ms */
function wall(t){ var m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/.exec(s(t)); if (!m) return NaN; var want = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)), o = clock(want), off = Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - want, t1 = want - off;
  o = clock(t1); return t1 + (want - Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute)); }
/* any stamp the CRM keeps → { d: day, t: ms or null (a day without a time) } or null */
function when(v){
  if (v == null || v === '') return null; if (v instanceof Date) v = +v;
  if (typeof v === 'number' || /^\d{12,14}$/.test(s(v))) { v = +v; return v > 1e11 ? { d: dayOfMs(v), t: v } : null; }
  v = s(v); var m;
  if ((m = /^(\d{4}-\d\d-\d\d)(?:$|T00:00(?::00(?:\.0+)?)?Z?$)/.exec(v))) return { d: m[1], t: null };
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v))) return { d: m[3] + '-' + p2(m[1]) + '-' + p2(m[2]), t: null };
  if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(v)) { var w = wall(v); return { d: v.slice(0, 10), t: isNaN(w) ? null : w }; }
  var t = Date.parse(v); return isFinite(t) && t > 1e11 ? { d: dayOfMs(t), t: t } : null;
}
function add(day, n){ return new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function gap(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function mid(l){ if (!l.length) return null; l = l.slice().sort(function(a, b){ return a - b; }); var i = l.length >> 1; return l.length % 2 ? l[i] : r2((l[i - 1] + l[i]) / 2); }
/* the dates of a choice, and the same number of days just before them */
function period(kind, today, a, b){
  var f = today, t = today, m1 = today.slice(0, 8) + '01';
  if (kind === 'month') f = m1; else if (kind === 'last') { t = add(m1, -1); f = t.slice(0, 8) + '01'; } else if (kind === '7') f = add(today, -6); else if (kind === '90') f = add(today, -89);
  else if (kind === 'own' && a && b) { f = a < b ? a : b; t = a < b ? b : a; if (t > today) t = today; if (f > t) f = t; } else f = add(today, -29);
  var n = gap(f, t) + 1; return { from: f, to: t, days: n, pfrom: add(f, -n), pto: add(f, -1) };
}

/* ══ the measures: label, how it reads, which way is good, and whether a target is per month or a plain number ══ */
var MEASURES = {
  assigned: ['Bids assigned', 'n', 0, 'month'], sent: ['Bids sent', 'n', 1, 'month'], value: ['Value sent', '$', 1, 'month'], ontime: ['Sent on time', 'of', 1, '%'], days: ['Days from lead in to sent (middle one)', 'n', -1, 'flat'],
  won: ['Won', 'n', 1, 'month'], lost: ['Lost', 'n', 0, ''], waiting: ['Sent, no answer yet', 'n', 0, ''], takeoffs: ['Takeoffs added', 'n', 1, 'month'], tobid: ['Takeoffs that became a sent bid', 'of', 1, '%'], tdays: ['Days from lead in to takeoff (middle one)', 'n', -1, 'flat'],
  passed: ['Marked not bidding', 'n', 0, ''], drafts: ['Drafts never sent', 'n', -1, 'flat'], revs: ['Changed after it was sent', 'n', 0, ''], aiother: ['Other AI work added', 'n', 0, ''], chats: ['Chat messages in added chats (context only)', 'n', 0, ''],
  active: ['Active jobs today', 'n', 0, ''], joblog: ['Active jobs with a log or update', 'of', 1, '%'], moved: ['Jobs moved to a new stage', 'n', 1, 'month'], invn: ['Invoices sent on their jobs', 'n', 1, 'month'], invoiced: ['Invoiced on their jobs', '$', 1, 'month'], collected: ['Collected on their jobs', '$', 1, 'month'],
  comade: ['Change orders made', 'n', 1, 'month'], cosigned: ['Change orders signed', 'n', 1, 'month'], coamt: ['Signed change orders', '$', 1, 'month'], bills: ['Sub bills approved', 'n', 0, ''], logs: ['Days with a daily log or update', 'n', 1, 'month'], photos: ['Photos added', 'n', 1, 'month'],
  punch: ['Punch items closed', 'n', 1, 'month'], sched: ['Schedule items done', 'n', 0, ''], clockdays: ['Days on the clock', 'n', 0, ''], clockh: ['Hours on the clock', 'h', 0, ''],
  todos: ['To-dos finished', 'n', 1, 'month'], overdue: ['To-dos past due today', 'n', -1, 'flat'], appr: ['Approvals answered', 'n', 1, 'month'], wait: ['How long an approval waited (middle one)', 'min', -1, ''], invsent: ['Invoices sent by them', 'n', 1, 'month'], matched: ['Receipts and bills put on a job', 'n', 1, 'month'],
  posted: ['Posts that went out', 'n', 1, 'month'], postwait: ['Posts waiting today', 'n', 0, ''], actdays: ['Days active in the CRM', 'n', 0, ''], act: ['Active time in the CRM', 'min', 0, ''] };
var ROLES = { estimator: 'Estimators', pm: 'Project Managers', apm: 'Assistant PMs', 'super': 'Superintendents', field: 'Field', office: 'Office', marketing: 'Marketing', owner: 'Owners / Admin', other: 'Other' };
var ORDER = ['estimator', 'pm', 'apm', 'super', 'field', 'office', 'marketing', 'owner', 'other'];
var BLOCK = {
  est: ['assigned', 'sent', 'value', 'ontime', 'days', 'won', 'lost', 'waiting', 'takeoffs', 'tdays', 'tobid', 'drafts', 'passed', 'revs', 'aiother', 'chats'],
  pm: ['active', 'moved', 'invoiced', 'invn', 'collected', 'cosigned', 'coamt', 'comade', 'joblog', 'logs', 'photos', 'bills'], apm: ['active', 'joblog', 'logs', 'photos', 'moved', 'punch'], 'super': ['logs', 'photos', 'punch', 'sched', 'clockdays', 'clockh'], field: ['clockdays', 'clockh', 'photos', 'logs'],
  office: ['todos', 'overdue', 'appr', 'wait', 'invsent', 'matched'], marketing: ['posted', 'postwait', 'photos', 'todos'], owner: ['appr', 'wait', 'todos', 'overdue'], other: ['todos', 'appr', 'photos'] };
var TEAMCOLS = { estimator: ['assigned', 'sent', 'value', 'ontime', 'takeoffs'], pm: ['active', 'moved', 'invoiced', 'collected', 'joblog'], apm: ['active', 'joblog', 'logs', 'photos'], 'super': ['logs', 'photos', 'punch', 'clockdays'], field: ['clockdays', 'clockh', 'photos'], office: ['todos', 'appr', 'invsent', 'matched'], marketing: ['posted', 'postwait', 'actdays'], owner: ['appr', 'todos', 'actdays'], other: ['todos', 'appr', 'actdays'] };
var MAIN = { estimator: 'est', pm: 'pm', apm: 'apm', 'super': 'super', field: 'field', office: 'office', marketing: 'marketing', owner: 'owner', other: 'other' };

/* a name the CRM or a rule wrote, not a person / no name at all */
var AUTO = /^(auto\b|auto[\s:·(-]|automat|autopilot|gate\b|system\b|lead inbox|leadkeep|server\b|routing|default|sync\b|import|quickbooks|qb\b|48-hour|2-hour|customer portal|portal\b)/i, NONE = /^(crm|grayco.*|office|unknown|someone|staff|me|address|new|)$/i;
var DEADEST = /void|supersed|archiv|delet|template/i, ACTIVE = /^(active|in progress|approved|started)$/i, SENTTXT = /^📤 (Bid sent|Estimate )/;
var OLDAUTO = '2026-12-17';   /* until this day the CRM put the Lead Estimator on jobs by itself (patch NOAUTO2) */

function make(D, O){
  D = D || {}; O = Object.assign({}, O || {}); var AI = O.ai, now = O.now || Date.now(); O.aiOpts = Object.assign({}, O.aiOpts || {}, { now: now }); var TODAY = dayOfMs(now), SRC = O.src || {}, SINCE = O.since || {};
  function deps(n, dflt){ return typeof O[n] === 'function' ? O[n] : dflt; }
  var isBid = deps('isBid', function(){ return false; }), kinds = deps('kinds', function(){ return {}; }), overdue = deps('overdue', function(){ return false; }), finished = deps('finished', function(p){ return /complet|closed/i.test(s(p.status)); }), need = deps('need', function(){ return []; });
  var INV = O.inv || {}, users = arr(D.users);

  /* ── people ── */
  function gone(u){ return !u || u.active === false || u.departed === true || u.deleted === true || /^(inactive|deactivated|disabled|former|terminated|offboarded)$/.test(low(u.status)); }
  function roleOf(u){
    var k = kinds(u) || {}, r = low(u.role); if (k.owner || /^(admin|owner)/.test(r)) return 'owner'; if (/market/.test(r)) return 'marketing'; if (k.office || /office|reception|bookkeep|account/.test(r)) return 'office';
    if (/superint|field super/.test(r)) return 'super'; if (/estimat/.test(r)) return 'estimator'; if (k.apm) return 'apm'; if (k.pm) return 'pm'; if (/field|crew|labor|tech|carpent|worker/.test(r)) return 'field'; return k.est ? 'estimator' : 'other';
  }
  var PEOPLE = [], BY = {}, NAME = {}, MAIL = {}, FIRST = {};
  users.forEach(function(u){
    var nm = s(u && u.name), em = low(u && u.email); if (!u || (!nm && !em) || u.tombstoned || /^(the )?office$/i.test(nm)) return; var key = em || low(nm), p = BY[key];
    if (!p) { p = BY[key] = { key: key, name: nm || em.split('@')[0], email: em, u: u, gone: gone(u), role: roleOf(u), roleText: s(u.role) }; PEOPLE.push(p); } else if (p.gone && !gone(u)) { p.u = u; p.gone = false; p.name = nm || p.name; p.role = roleOf(u); p.roleText = s(u.role); }
    [nm].concat(arr(u.aka)).forEach(function(n){ n = low(n); if (n) NAME[n] = NAME[n] && NAME[n] !== key ? '?' : key; }); if (em) MAIL[em] = key; if (s(u.id)) MAIL['id:' + low(u.id)] = key;
    var f = low(nm).split(/\s+/)[0]; if (f.length > 2) FIRST[f] = FIRST[f] && FIRST[f] !== key ? '?' : key;
  });
  /* the same person twice in the list: a row without an e-mail joins the one that has it; of two rows with one name, the one who is still here is meant */
  PEOPLE.slice().forEach(function(p){ var same = PEOPLE.filter(function(x){ return x !== p && low(x.name) === low(p.name); }); if (!p.email && same.length === 1 && same[0].email) { PEOPLE.splice(PEOPLE.indexOf(p), 1); delete BY[p.key]; Object.keys(MAIL).forEach(function(k){ if (MAIL[k] === p.key) MAIL[k] = same[0].key; }); } });
  Object.keys(NAME).forEach(function(n){ var l = PEOPLE.filter(function(p){ return low(p.name) === n; }), on = l.filter(function(p){ return !p.gone; }); if (NAME[n] === '?' || !BY[NAME[n]]) { if (l.length === 1) NAME[n] = l[0].key; else if (on.length === 1) NAME[n] = on[0].key; } });
  Object.keys(FIRST).forEach(function(n){ var l = PEOPLE.filter(function(p){ return low(p.name).split(/\s+/)[0] === n; }); if (l.length === 1) FIRST[n] = l[0].key; });
  /* who a stored name / e-mail is: a person's key, 'auto', or '' (no name, or not one person) */
  function who(v, mail){
    if (v && typeof v === 'object') { mail = mail || v.email; v = v.name || v.email; } var m = low(mail); if (m && MAIL[m]) return MAIL[m]; v = s(v); var t = low(v).replace(/\s+—.*$/, '').replace(/\s*\([^)]*\)\s*$/, ''); if (MAIL[t]) return MAIL[t];
    if (NAME[t]) return NAME[t] === '?' ? '' : NAME[t]; if (NONE.test(t)) return ''; if (AUTO.test(v)) return 'auto'; return FIRST[t] && FIRST[t] !== '?' ? FIRST[t] : '';
  }
  function nm(k){ return BY[k] ? BY[k].name : ''; }

  /* the estimator's name on a lead: when the name changed since (or two people carry it), the e-mail beside it on the lead says who */
  function whoL(n, l){ return who(n) || (l && low(n) === low(l.estimator) && l.estimatorEmail ? who('', l.estimatorEmail) : '') || (l && low(n) === low(l.assignedTo) && l.assignedToEmail ? who('', l.assignedToEmail) : ''); }
  /* ── leads and jobs ── */
  var LEAD = {}, JOB = {}, L4J = {}, leads = arr(D.leads), jobs = arr(D.projects).filter(function(p){ return p && p.id && !p.deleted; });
  leads.forEach(function(l){ if (l && l.id) LEAD[s(l.id)] = l; }); jobs.forEach(function(p){ JOB[s(p.id)] = p; });
  leads.forEach(function(l){ if (l && l.id && !l.deleted && !l.mergedInto) [l.projectId, l.pid, l.convertedTo, l.jobId].forEach(function(x){ if (s(x) && !L4J[s(x)]) L4J[s(x)] = l; }); });
  function lead(id){ var l = LEAD[s(id)], n = 0; while (l && l.mergedInto && LEAD[s(l.mergedInto)] && n++ < 5) l = LEAD[s(l.mergedInto)]; return l || null; }
  function leadOfJob(p){ return p ? lead(p.leadId) || lead(p.fromLeadId) || L4J[s(p.id)] || null : null; }
  function jname(p){ return p ? s(p.name || p.address || p.client) || 'Job' : 'Job'; }
  function lname(l){ return s(l && (l.name || l.title || l.company || l.address)) || 'Lead'; }

  /* ══ ESTIMATING: one unit per bid ══ */
  var UNITS = null, LOOSE = [], EST2U = {};
  function autoBy(l){ var by = s(l && (l.assignedBy || l.estAssignedVia)); return !by || AUTO.test(by) || who(by) === 'auto'; }
  function units(){
    if (UNITS) return UNITS; UNITS = []; var U = {};
    function mk(l, p){
      var id = l ? 'l:' + s(l.id) : 'p:' + s(p.id); if (U[id]) return U[id];
      var com = l ? !!isBid(l) : /commerc|industr|govern|public/i.test(s(p.type) + ' ' + s(p.jobType)) || p.isCommercial === true || p.gcJob === true;
      return (U[id] = { id: id, lead: l, job: p || null, name: l ? lname(l) : jname(p), open: l ? 'lead|' + s(l.id) : 'job|' + s(p.id), com: com, ests: [], ai: [] });
    }
    leads.forEach(function(l){ if (l && l.id && !l.deleted && !l._deleted && !l.mergedInto) mk(l, null); });
    jobs.forEach(function(p){ var l = leadOfJob(p); if (l) { if (!l.deleted && !l._deleted) { var u = mk(l, null); if (!u.job) u.job = p; } } else if (AI && AI.estToday(null, p, O.aiOpts)) mk(null, p); });
    var byEst = {}; leads.forEach(function(l){ if (l && s(l.estimateId)) byEst[s(l.estimateId)] = l; });
    arr(D.estimates).forEach(function(e){
      if (!e || !e.id || e.deleted || e.pbDeleted || e.isTemplate || s(e._supersededBy) || s(e._promotedTo) || DEADEST.test(s(e.status))) return;
      var p = JOB[s(e.pid || e.jobId)], l = lead(e.leadId) || lead(e.fromLead) || leadOfJob(p) || (byEst[s(e.id)] ? lead(byEst[s(e.id)].id) : null);
      if (!l && !p) { if (!e.archived) LOOSE.push(e); return; } var u = mk(l && !l.deleted ? l : null, l && !l.deleted ? null : p || { id: '?' }); if (p && !u.job) u.job = p; if (!e.archived) { u.ests.push(e); EST2U[s(e.id)] = u; }
    });
    if (AI) AI.report(arr(D.aiwork), { lead: lead, job: function(id){ return JOB[s(id)] || null; }, opts: O.aiOpts, isBid: isBid }).forEach(function(r){ var l = lead(r.leadId), p = JOB[r.pid]; if (!l && !p) return; var u = mk(l, l ? null : p); u.ai.push(r); });
    var byE = {}; arr(D.estSent).forEach(function(r){ var k = s(r && (r.estId || r.estimateId)); if (k) (byE[k] = byE[k] || []).push(r); });
    Object.keys(U).forEach(function(k){ if (k !== 'p:?') { fill(U[k], byE); UNITS.push(U[k]); } });
    return UNITS;
  }
  function fill(u, byE){
    var l = u.lead || {}, T = u.lead && AI ? AI.timeline(u.lead, O.aiOpts) : []; u.line = T; u.today = AI ? s(AI.estToday(u.lead, u.job, O.aiOpts)) : '';
    u.recv = when(l.receivedAt || l.createdAt || l.created || l.dateAdded || l.date || (u.job && (u.job.createdAt || u.job.created)));
    var hands = {}; T.forEach(function(x){ hands[low(x.name)] = 1; }); u.hands = Object.keys(hands).length;
    u.person = T.some(function(x){ return arr(l.activity).some(function(a){ return a && a.type === 'assign' && Date.parse(a.at) === x.at && who(a.by) && who(a.by) !== 'auto'; }); }) || (!!s(l.assignedBy) && !autoBy(l)) || l.assignManual === true;
    u.first48 = arr(l.activity).some(function(a){ return a && a.type === 'assign' && /48-hour/i.test(s(a.by) + s(a.text)); }) || /48-hour/i.test(s(l.assignedBy));
    u.system = !u.person && !u.first48 && !!u.today && (function(){ var w = when(l.assignedAt || l.autoAssignedAt || l.createdAt); return !w || w.d < OLDAUTO; })();
    if (!u.com) return;   /* a residential lead is only listed, never counted */
    var due = s(l.bidDue); u.due = /^\d{4}-\d\d-\d\d/.test(due) ? { d: due.slice(0, 10), t: due.length > 10 ? wall(due) : wall(due.slice(0, 10) + 'T23:59') + 59999, timed: due.length > 10 } : null;
    var S = [];   /* every proof that it went out: 'crm' the CRM sent it, 'click' a person marked it, 'day' a typed day */
    function put(v, how){ var w = when(v); if (w) S.push({ d: w.d, t: w.t, how: w.t == null ? 'day' : how }); }
    u.ests.forEach(function(e){
      arr(e.sentPdfs).concat(e.sentPdf && !arr(e.sentPdfs).length ? [e.sentPdf] : []).concat(arr(byE && byE[s(e.id)])).forEach(function(x){ if (x && !/fail|cancel/i.test(s(x.status))) put(x.heldAt || x.sentAt || x.releaseAt, 'crm'); });
      put(e._sentAt || e.sentAt, 'crm'); if (!arr(e.sentPdfs).length) put(e.sentDate, 'day'); if (!S.length && /^(sent|won|signed|accepted)/i.test(s(e.status)) && !e._isDraft) u.sentNoDay = true;
    });
    arr(l.activity).forEach(function(a){ if (a && SENTTXT.test(s(a.text))) put(a.at, 'crm'); });
    put(l.submittedAt, 'click'); arr(l.stageHistory).forEach(function(h){ if (h && /sent|submit/i.test(s(h.to))) put(h.at, 'click'); });
    if (!S.length && (/submit/i.test(s(l.bidStatus)) || /estimate sent|submit/i.test(s(l.stage)))) u.sentNoDay = true;
    S.sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t == null ? 1 : b.t == null ? -1 : a.t - b.t); }); u.first = S[0] || null;
    /* one amount a bid: the newest estimate that went out, else the amount written on the bid */
    var went = function(e){ return !!(arr(e.sentPdfs).length || e.sentPdf || e.sentDate || e.sentAt || e._sentAt || arr(byE && byE[s(e.id)]).length); }, anyOut = u.ests.some(went), E = u.ests.filter(function(e){ return anyOut ? went(e) : !e._isDraft; }).sort(function(a, b){ return s(b.savedAt) < s(a.savedAt) ? -1 : 1; }).filter(function(e){ return num(e.totalCharge) > 0; })[0];
    u.amt = E ? num(E.totalCharge) : num(l.bidAmount) || null;
    u.plan = u.ests.some(function(e){ return e.fromPlan || s(e.pbPlanName); });
    var st = low(l.stage) + '|' + low(l.status) + '|' + low(l.bidStatus);
    u.res = l.notBidding ? 'passed' : /(^|\|)won(\||$)/.test(st) ? 'won' : /(^|\|)(lost|dead|declined)(\||$)/.test(st) ? 'lost' : '';
    function hist(re){ var h = arr(l.stageHistory).filter(function(x){ return x && re.test(s(x.to)); }).pop(); return h && h.at; }
    function last2(x, y){ x = when(x); y = when(y); return !x ? y : !y ? x : y.d > x.d ? y : x; }   /* lost and won again: the last time */
    u.resAt = u.res === 'passed' ? when(l.notBiddingAt) : u.res === 'won' ? last2(l.wonAt, hist(/^won/i)) || when(l.convertedAt) : u.res === 'lost' ? last2(l.lostAt, hist(/^(lost|dead)/i)) : null;
    u.shut = !!(u.res || l.archived || l.dismissed || l.noBid || l.converted || /^(archived|dismissed|closed|converted|no bid)$/.test(low(l.stage || l.status)));
  }
  function credit(u, day){ if (!AI) return ''; var K = u.cr || (u.cr = {}); if (K[day] !== undefined) return K[day]; var c = AI.creditAt(u.lead, u.job, day, O.aiOpts); return (K[day] = c.name ? whoL(c.name, u.lead) : ''); }
  /* the day it came to this person and stayed (given again to the same person = the first day; away and back = the day it came back), not after "day"; how = '' when only the day it came in is known */
  function given(u, key, day, had){ var hit = null, on = false; u.line.forEach(function(x){ var d = dayOfMs(x.at); if (d > day) return; var me = !!x.name && whoL(x.name, u.lead) === key; if (me && !on) hit = d; on = me; }); return (on || had) && hit ? { d: hit, how: 'assigned' } : u.recv ? { d: u.recv.d, how: '' } : null; }
  function timely(u){ if (!u.first || !u.due) return ''; var f = u.first, d = u.due; if (f.d < d.d) return 'yes'; if (f.d > d.d) return f.how === 'click' ? 'unsure' : 'no'; if (!d.timed) return 'yes'; if (f.t == null) return 'unsure'; return f.t <= d.t ? 'yes' : f.how === 'click' ? 'unsure' : 'no'; }
  function inR(w, a, b){ return !!w && w.d >= a && w.d <= b; }
  function rec(u, sub, x){ return Object.assign({ id: u.id, title: u.name, sub: sub, open: u.open }, x || {}); }
  function fmtDay(d){ return d ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) : ''; }
  function usd(n){ return '$' + Math.round(n).toLocaleString('en-US'); }

  /* one measure: v = the number, null = not known; recs = what it counts */
  function M(k, v, recs, x){ var d = MEASURES[k], o = Object.assign({ k: k, label: d[0], f: d[1], dir: d[2], v: v, recs: recs || [], note: '' }, x || {}); o.txt = text(o); return o; }
  function text(o){ if (o.v == null) return o.none || (o.f === 'of' || o.f === 'n' && /middle/.test(o.label) ? 'None yet' : 'Not recorded'); if (o.f === '$') return usd(o.v); if (o.f === 'of') return o.v + ' of ' + o.of; if (o.f === 'min') { var m = Math.round(o.v), h = Math.floor(m / 60); return h >= 48 ? Math.round(h / 24) + ' days' : h ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; } if (o.f === 'h') return r2(o.v) + ' h'; return o.v.toLocaleString('en-US'); }
  /* a source that is still coming, failed, or did not exist yet → says so instead of 0 */
  function ready(k, src, from, to, f){
    var st = SRC[src], since = SINCE[src]; if (st === 'loading') return M(k, null, [], { none: 'Loading…', wait: true }); if (st === 'failed') return M(k, null, [], { none: 'Could not be read', note: 'The cloud did not answer. Tap ↻ to try again.' });
    var m = f(); if (since && from < since) m.part = true; if (since && to < since && !m.v) return M(k, null, [], { none: 'Not recorded', note: 'Recorded since ' + fmtDay(since) + '.' });
    if (since && from < since) m.note = [m.note, src === 'ai' ? 'The CRM keeps these since ' + fmtDay(since) + '. Older ones count once they are added.' : 'Counted from ' + fmtDay(since) + ', when recording started.'].filter(Boolean).join(' '); return m;
  }

  function estBlock(key, a, b){
    var U = units().filter(function(u){ return u.com; }), Q = {}, rows = [];
    var asg = [], unk = 0; U.forEach(function(u){ var end = b < TODAY ? b : TODAY; if (credit(u, end) !== key) return; var g = given(u, key, end); if (g && g.d >= a && g.d <= b) { asg.push(rec(u, (g.how ? 'assigned ' : 'came in ') + fmtDay(g.d) + (g.how ? '' : ', the day it was assigned is not recorded') + (u.system ? ' · put on them by the CRM, not a person' : ''), { day: g.d })); if (!g.how) unk++; } });
    Q.assigned = M('assigned', asg.length, asg, { note: unk ? 'For ' + unk + ' the day it was assigned is not recorded; the day it came in is used.' : '' });
    var sent = U.filter(function(u){ return inR(u.first, a, b) && credit(u, u.first.d) === key; }), noAmt = sent.filter(function(u){ return !u.amt; });
    function how(u){ return u.first.how === 'crm' ? '' : u.first.how === 'click' ? ' (marked sent by hand)' : ' (typed day)'; }
    var srec = function(u){ return rec(u, 'sent ' + fmtDay(u.first.d) + how(u) + (u.due ? ', due ' + fmtDay(u.due.d) : ', no due date') + (u.amt ? ' · ' + usd(u.amt) : ' · no amount'), { day: u.first.d }); };
    Q.sent = M('sent', sent.length, sent.map(srec)); Q.value = M('value', sent.reduce(function(t, u){ return t + (u.amt || 0); }, 0), sent.map(srec), { note: noAmt.length ? noAmt.length + ' of ' + sent.length + ' sent ' + (noAmt.length === 1 ? 'bid has' : 'bids have') + ' no amount in the CRM.' : '' });
    var wd = sent.filter(function(u){ return u.due; }), yes = wd.filter(function(u){ return timely(u) === 'yes'; }), no = wd.filter(function(u){ return timely(u) === 'no'; }), uns = wd.length - yes.length - no.length;
    var TL = { yes: 'in time', no: 'after it was due', unsure: 'marked sent after it was due; when it really went out is not recorded' };
    Q.ontime = M('ontime', wd.length ? yes.length : null, wd.map(function(u){ return Object.assign(srec(u), { sub: TL[timely(u)] + ': ' + srec(u).sub }); }), { of: wd.length, late: no, note: [sent.length - wd.length ? sent.length - wd.length + ' sent with no due date.' : '', uns ? 'For ' + uns + ' the real sending time is not known.' : ''].filter(Boolean).join(' '), none: sent.length ? 'No due dates' : 'None yet' });
    var ds = sent.filter(function(u){ return u.recv && u.first.d >= u.recv.d; }); Q.days = M('days', mid(ds.map(function(u){ return gap(u.recv.d, u.first.d); })), ds.map(function(u){ return rec(u, gap(u.recv.d, u.first.d) + ' days: in ' + fmtDay(u.recv.d) + ', sent ' + fmtDay(u.first.d)); }));
    function res(r){ return U.filter(function(u){ return u.res === r && inR(u.resAt, a, b) && credit(u, u.first ? u.first.d : u.resAt.d) === key; }); }
    var won = res('won'), lost = res('lost'), nod = U.filter(function(u){ return (u.res === 'won' || u.res === 'lost') && !u.resAt && u.first && credit(u, u.first.d) === key; }), rr = function(w){ return function(u){ return rec(u, w + ' ' + fmtDay(u.resAt.d) + (u.amt ? ' · ' + usd(u.amt) : '')); }; };
    Q.won = M('won', won.length, won.map(rr('won')), { note: [won.some(function(u){ return u.amt; }) ? usd(won.reduce(function(t, u){ return t + (u.amt || 0); }, 0)) + '.' : '', nod.length ? nod.length + ' won or lost with no day recorded.' : ''].filter(Boolean).join(' ') }); Q.lost = M('lost', lost.length, lost.map(rr('lost')));
    var wt = sent.filter(function(u){ return !u.res; }); Q.waiting = M('waiting', wt.length, wt.map(srec));
    var ps = res('passed'); Q.passed = M('passed', ps.length, ps.map(rr('marked')));
    var rv = 0, rvr = []; U.forEach(function(u){ if (!u.first || u.first.t == null) return; var n = 0, x = u.first.t; u.ests.forEach(function(e){ arr(e.sentPdfs).forEach(function(z){ var w = when(z && (z.heldAt || z.sentAt)); if (w && w.t > x + 6e4 && inR(w, a, b)) n++; }); }); if (n && credit(u, b) === key) { rv++; rvr.push(rec(u, 'sent again ' + n + ' time' + (n === 1 ? '' : 's'))); } }); Q.revs = M('revs', rv, rvr);
    /* AI work: what was DELIVERED, a lead at a time */
    var take = [], other = {}, msgs = 0, msgr = [];
    U.forEach(function(u){ var R = u.ai.filter(function(r){ return whoL(r.person, u.lead) === key && r.day >= a && r.day <= b; }); if (!R.length) return; var T = R.filter(function(r){ return r.kind === 'takeoff'; }).sort(function(x, y){ return x.day < y.day ? -1 : 1; });
      if (T.length) take.push({ u: u, d: T[0].day, late: T.every(function(r){ return r.late; }), v: Math.max.apply(null, T.map(function(r){ return r.version; })), how: T[0].how });
      R.forEach(function(r){ if (r.kind !== 'takeoff') other[u.id + '|' + r.kind] = rec(u, r.kind + ' ' + fmtDay(r.day) + (r.late ? ', added later (' + fmtDay(r.addedDay) + ')' : '')); if (r.chat && r.chat.messages) { msgs += r.chat.messages; msgr.push(rec(u, r.chat.messages + ' messages, ' + fmtDay(r.chat.first))); } }); });
    var plan = sent.filter(function(u){ return u.plan && !take.some(function(x){ return x.u === u; }); });
    Q.takeoffs = ready('takeoffs', 'ai', a, b, function(){ return M('takeoffs', take.length, take.map(function(x){ return rec(x.u, 'done ' + fmtDay(x.d) + (x.late ? ', added later' : '') + (x.v > 1 ? ', version ' + x.v : '')); }), { note: [take.length ? '' : 'No takeoffs added to the CRM in these dates.', take.filter(function(x){ return x.late; }).length ? take.filter(function(x){ return x.late; }).length + ' added later than the day it was done.' : '', plan.length ? 'Also ' + plan.length + ' sent bid' + (plan.length === 1 ? '' : 's') + ' made from a plan in the plan builder.' : ''].filter(Boolean).join(' ') }); });
    var oldT = SINCE.ai ? sent.filter(function(u){ return u.first.d < SINCE.ai && !u.plan && !u.ai.some(function(r){ return r.kind === 'takeoff'; }); }).length : 0; if (oldT && Q.takeoffs.v != null) Q.takeoffs.note = [Q.takeoffs.note, oldT + ' bid' + (oldT === 1 ? ' was' : 's were') + ' sent before the CRM had a place for takeoffs. ' + (oldT === 1 ? 'Its takeoff' : 'Their takeoffs') + ' can still be added.'].filter(Boolean).join(' ');
    var td = take.filter(function(x){ return x.u.recv && x.d >= x.u.recv.d; }); Q.tdays = ready('tdays', 'ai', a, b, function(){ return M('tdays', mid(td.map(function(x){ return gap(x.u.recv.d, x.d); })), td.map(function(x){ return rec(x.u, gap(x.u.recv.d, x.d) + ' days: in ' + fmtDay(x.u.recv.d) + ', takeoff ' + fmtDay(x.d)); })); });
    var tb = take.filter(function(x){ return x.u.first; }); Q.tobid = ready('tobid', 'ai', a, b, function(){ return M('tobid', take.length ? tb.length : null, take.map(function(x){ return rec(x.u, x.u.first ? 'sent ' + fmtDay(x.u.first.d) : 'not sent yet'); }), { of: take.length }); });
    var ok = Object.keys(other); Q.aiother = ready('aiother', 'ai', a, b, function(){ return M('aiother', ok.length, ok.map(function(k){ return other[k]; })); }); Q.chats = ready('chats', 'ai', a, b, function(){ return M('chats', msgs, msgr, { note: 'Says nothing about quality or hours.' }); });
    /* the cross-check: every commercial bid on this person in these dates */
    U.forEach(function(u){
      var g = given(u, key, b < TODAY ? b : TODAY, true), mine = credit(u, b < TODAY ? b : TODAY) === key, T = take.filter(function(x){ return x.u === u; })[0], S = sent.indexOf(u) >= 0, R = [won, lost, ps].some(function(l){ return l.indexOf(u) >= 0; });
      if (!(S || T || R || (mine && ((g && g.d >= a && g.d <= b) || (u.due && !u.shut && u.due.d >= a && u.due.d <= b))))) return;
      var any = u.ai.filter(function(r){ return r.kind === 'takeoff' && whoL(r.person, u.lead) === key; }).sort(function(x, y){ return x.day < y.day ? -1 : 1; })[0];
      rows.push(rec(u, '', { asg: g ? g.d : '', asgHow: g ? g.how : '', due: u.due ? u.due.d : '', take: any ? any.day : u.plan ? 'plan' : '', late: !!(any && any.late), sent: u.first && credit(u, u.first.d) === key ? u.first.d : '', before: u.first && credit(u, u.first.d) !== key ? u.first.d : '', time: u.first && credit(u, u.first.d) === key ? timely(u) : '', res: u.res, amt: u.amt, system: u.system, hands: u.hands > 1,
        state: u.res ? { won: 'Won', lost: 'Lost', passed: 'Not bidding' }[u.res] : u.first ? 'Sent' : u.sentNoDay ? 'Sent, day not recorded' : u.ests.length || any ? 'Started' : 'Nothing in the CRM yet' }));
    }); rows.sort(function(x, y){ return (x.asg || x.due) < (y.asg || y.due) ? 1 : -1; });
    /* what is missing, as of today: only what is on this person today */
    var G = [], mineNow = U.filter(function(u){ return whoL(u.today, u.lead) === key && !(u.lead && (u.lead.archived || u.lead.dismissed)); }), openU = mineNow.filter(function(u){ return !u.shut && !u.first && !u.sentNoDay; });
    function g(k, label, l, step){ if (l.length) G.push({ k: k, label: label, recs: l, step: step }); }
    var past = openU.filter(function(u){ return u.due && u.due.t < now; });
    g('past', 'Due date passed, nothing sent in the CRM', past.filter(function(u){ return u.due.d >= a; }).map(function(u){ return rec(u, 'was due ' + fmtDay(u.due.d)); }), 'Open each one: send it, or mark it Not bidding.');
    g('soon', 'Due in the next 3 days, nothing sent yet', openU.filter(function(u){ return u.due && u.due.t >= now && u.due.d <= add(TODAY, 3); }).map(function(u){ return rec(u, 'due ' + fmtDay(u.due.d)); }), 'Do these first.');
    g('nodue', 'No due date', openU.filter(function(u){ var x = given(u, key, TODAY); return !u.due && x && x.d >= a; }).concat(sent.filter(function(u){ return !u.due && whoL(u.today, u.lead) === key; })).map(function(u){ return rec(u, u.first ? 'sent ' + fmtDay(u.first.d) : 'not sent yet'); }), 'Look up the due date and add it on the lead.');
    if (SRC.ai !== 'loading' && SRC.ai !== 'failed') g('notake', 'Sent, takeoff not added to the CRM yet', sent.filter(function(u){ return !(SINCE.ai && u.first.d < SINCE.ai) && whoL(u.today, u.lead) === key && !u.plan && !u.ai.some(function(r){ return r.kind === 'takeoff'; }); }).map(function(u){ return rec(u, 'sent ' + fmtDay(u.first.d)); }), 'Add the file with "Add takeoff / AI work" on the lead.');
    g('noamt', 'Sent, no amount', noAmt.filter(function(u){ return whoL(u.today, u.lead) === key; }).map(function(u){ return rec(u, 'sent ' + fmtDay(u.first.d)); }), 'Type the amount on the bid when it is marked sent.');
    var dr = openU.filter(function(u){ return u.ests.length; }); g('draft', 'Estimate started, never sent', dr.map(function(u){ return rec(u, 'last saved ' + fmtDay((when(u.ests[0].savedAt || u.ests[0].firstSavedAt) || {}).d)); }), 'Finish and send each one, or mark it Not bidding.');
    g('nothing', 'Assigned, nothing in the CRM yet', openU.filter(function(u){ var x = given(u, key, TODAY); return !u.ests.length && !u.ai.length && x && x.d >= a; }).map(function(u){ return rec(u, 'assigned ' + fmtDay(given(u, key, TODAY).d)); }), 'Start the estimate or add the takeoff as soon as work begins.');
    Q.drafts = b < TODAY ? M('drafts', null, [], { none: 'Today only', note: 'Shows what is open today; earlier days are not kept.' }) : M('drafts', dr.length, dr.map(function(u){ return rec(u, 'last saved ' + fmtDay((when(u.ests[0].savedAt || u.ests[0].firstSavedAt) || {}).d)); }));
    return { q: Q, rows: rows, miss: G, any: !!(asg.length || sent.length || take.length || won.length || lost.length || ps.length), older: past.filter(function(u){ return u.due.d < a; }).map(function(u){ return rec(u, 'was due ' + fmtDay(u.due.d)); }) };
  }

  /* ══ JOBS ══ */
  function live(p){ return ACTIVE.test(s(p.status)) && p.archived !== true && !p.mergedInto && !p.history && !p.recordOnly && !p.tombstoned; }
  var PMAT = {};
  function pmAt(p, day){   /* walked back from today through the job's own history */
    var k = p.id + '|' + day; if (PMAT[k] !== undefined) return PMAT[k]; var cur = s(p.pm || p.projectManager), L = arr(p.assignLog).filter(function(x){ return x && x.field === 'pm' && when(x.at); }).sort(function(x, y){ return s(x.at) < s(y.at) ? 1 : -1; }), moved = false;
    for (var i = 0; i < L.length; i++) if (when(L[i].at).d > day) { cur = s(L[i].from); moved = true; } return (PMAT[k] = cur ? who(cur) || (moved ? '' : who('', p.pmEmail)) : '');
  }
  function apmOf(p, key){ if ([p.apm, p.assistantPm].concat(arr(p.apms)).some(function(n){ return n && who(n) === key; }) || (p.apmEmail && who('', p.apmEmail) === key)) return true; var u = BY[key].u, h = u.assistsPm || u.apmFor; return !!h && (Array.isArray(h) ? h : s(h).split(/\s*[,;]\s*/)).some(function(n){ var w = who(n); return !!w && w === pmAt(p, TODAY); }); }
  function supOf(p, key){ return [p.superintendent, p.superName, p.super].some(function(n){ return n && who(n) === key; }); }
  function jr(p, sub, x){ return Object.assign({ id: 'p:' + s(p.id), title: jname(p), sub: sub, open: 'job|' + s(p.id) }, x || {}); }
  /* the days a job came to life: started, or given to somebody else */
  function jobs2(p){ return [when(p.startDate), when(p.startedAt)].concat(arr(p.assignLog).filter(function(x){ return x && x.field === 'pm'; }).map(function(x){ return when(x.at); })).filter(function(w){ return w && w.d <= TODAY; }); }
  var LOGS = null;
  function logs(){   /* one line per job, person and day */
    if (LOGS) return LOGS; LOGS = []; var seen = {};
    function put(pid, x, kind){ if (!x || x.deleted) return; var w = when(x.at || x.createdAt || x.date), dt = when(x.date); if (!w && !dt) return; var nmv = x.byEmail || x.by || x.author || x.createdBy || x.signedBy || x.signedEmail, k = who(nmv, x.byEmail), id = s(x.id) || (w || dt).d + s(x.text).slice(0, 40); if (seen[pid + id]) return; seen[pid + id] = 1; LOGS.push({ pid: s(pid), d: (dt || w).d, who: k, raw: s(nmv), kind: kind }); }
    arr(D.daily).forEach(function(x){ if (x) put(x.pid || x.projectId, x, 'log'); });
    jobs.forEach(function(p){ arr(p.dailyLogs).forEach(function(x){ put(p.id, x, 'log'); }); arr(p.updates).forEach(function(x){ if (x && x.auto !== true) put(p.id, x, 'update'); }); });
    var sb = D.sitebook; (Array.isArray(sb) ? sb : Object.keys(sb || {}).map(function(k){ return Object.assign({ pid: k }, sb[k]); })).forEach(function(r){ if (r) arr(r.logs).forEach(function(x){ put(r.pid || r.jobId || r.id, x, 'log'); }); }); return LOGS;
  }
  var INVS = null;
  function invoices(){ if (INVS) return INVS; INVS = []; arr(D.invs).forEach(function(r){ if (!r || (INV.isCustomer && !INV.isCustomer(r)) || r.archived === true || r.importedHistory || r.noSend || /quickbooks|import/i.test(s(r.source))) return; var p = JOB[s(r.pid || r.projectId || r.jobId)]; if (!p) return;
    var S = arr(r.sendLog).map(function(x){ return when(x && x.at); }).concat([when(r.sentDate || r.sentOn || r.dateSent)]).filter(Boolean).sort(function(x, y){ return x.d < y.d ? -1 : 1; }); INVS.push({ r: r, p: p, sent: S[0] || null, amt: INV.amount ? INV.amount(r) : num(r.amt), by: s(arr(r.sendLog).length ? r.sendLog[0].by : r.sentBy) }); }); return INVS; }
  /* a job that was billed at all: an invoice sent or paid (also from the old books), or a pay application */
  function billed(p){ return !!(p.finalInvoiceId || p.finalInvoiceAt || p.paidInFull === true || arr(p.payApps).length) || arr(D.invs).some(function(r){ return r && r.archived !== true && s(r.pid || r.projectId || r.jobId) === s(p.id) && (!INV.isCustomer || INV.isCustomer(r)) && (when(r.sentDate || r.sentOn || r.dateSent) || arr(r.sendLog).length || r.importedHistory || r.noSend || (INV.paid ? INV.paid(r) : /paid/i.test(s(r.status)) && !/unpaid/i.test(s(r.status))) || (INV.got && INV.got(r) > 0)); }); }
  var PHOTOS = null;
  function photos(){ if (!PHOTOS) PHOTOS = arr(D.photos).filter(function(r){ return r && !r.deleted && !r.archived && r.source !== 'ccflag' && !/^sub:/.test(low(r.byKey)) && r.source !== 'sub'; }).map(function(r){ var w = when(r.at) || when(r.addedAt); return w ? { d: w.d, who: who(r.by || r.byName, r.byKey), raw: s(r.by || r.byName || r.byKey), pid: s(r.jobId) } : null; }).filter(Boolean); return PHOTOS; }
  function byJob(l, word){ var g = {}; l.forEach(function(x){ (g[x.pid] = g[x.pid] || []).push(x); }); return Object.keys(g).map(function(k){ var p = JOB[k], L = LEAD[k], n = g[k].length, t = n + ' ' + word + (n === 1 ? '' : 's') + ', last ' + fmtDay(g[k].map(function(x){ return x.d; }).sort().pop()); return p ? jr(p, t) : { id: k, title: L ? lname(L) : 'Not on a job', sub: t, open: L ? 'lead|' + k : '' }; }); }
  function workBlock(key, a, b, kind){
    var Q = {}, G = [], mineAt = function(p, d){ return kind === 'apm' ? apmOf(p, key) : kind === 'super' ? supOf(p, key) : pmAt(p, d) === key; };
    function g(k, label, l, step){ if (l.length) G.push({ k: k, label: label, recs: l, step: step }); }
    var act = jobs.filter(function(p){ return live(p) && mineAt(p, TODAY); }); Q.active = M('active', b < TODAY ? null : act.length, act.map(function(p){ return jr(p, s(p.status) + (num(p.pct) ? ', ' + Math.round(num(p.pct)) + '% done' : '')); }), { none: 'Today only' });
    /* logs, updates and photos the person put in */
    var L = logs().filter(function(x){ return x.who === key && x.d >= a && x.d <= b; }), seen = {}; L = L.filter(function(x){ var k = x.pid + x.d; if (seen[k]) return false; return (seen[k] = 1); });
    Q.logs = ready('logs', 'logs', a, b, function(){ return M('logs', L.length, byJob(L, 'day'), { note: 'One a day for each job.' }); });
    var wl = {}; logs().forEach(function(x){ if (x.d >= a && x.d <= b) wl[x.pid] = 1; }); var ajl = act.filter(function(p){ return wl[p.id]; });
    Q.joblog = b < TODAY ? M('joblog', null, [], { none: 'Today’s jobs only' }) : ready('joblog', 'logs', a, b, function(){ return M('joblog', act.length ? ajl.length : null, act.map(function(p){ return jr(p, wl[p.id] ? 'has a log or update' : 'no log or update in these dates'); }), { of: act.length, none: 'No active jobs', note: 'By anyone on the job.' }); });
    var P = photos().filter(function(x){ return x.who === key && x.d >= a && x.d <= b; }); Q.photos = ready('photos', 'photos', a, b, function(){ return M('photos', P.length, byJob(P, 'photo')); });
    var pu = arr(D.punch).filter(function(x){ return x && !x.deleted && /clos|done|complet|resolv/i.test(s(x.status)); }).map(function(x){ return { x: x, w: when(x.closedAt || x.doneAt || x.completedAt), by: who(x.closedBy || x.doneBy || x.completedBy) }; }), pm = pu.filter(function(x){ return x.by === key && inR(x.w, a, b); }), pn = pu.filter(function(x){ return !x.by && inR(x.w, a, b) && JOB[s(x.x.pid)] && mineAt(JOB[s(x.x.pid)], x.w.d); });
    Q.punch = M('punch', pm.length, pm.map(function(x){ var p = JOB[s(x.x.pid)]; return { title: s(x.x.item || x.x.title) || 'Punch item', sub: jname(p) + ', closed ' + fmtDay(x.w.d), open: p ? 'job|' + p.id : '' }; }), { note: pn.length ? pn.length + ' more closed on their jobs with no name on ' + (pn.length === 1 ? 'it.' : 'them.') : '' });
    if (kind === 'super' || kind === 'field') { var sd = [], nd = 0; arr(D.schedule).forEach(function(x){ if (!x || x.deleted || !(x.done === true || x.completed === true || x.completedAt || /^(done|complete|completed)$/i.test(s(x.status)))) return; var by = who(x.completedBy || x.doneBy), w = when(x.completedAt || x.doneAt); if (by === key && w && inR(w, a, b)) sd.push({ title: s(x.title) || 'Schedule item', sub: 'done ' + fmtDay(w.d), open: x.pid ? 'job|' + s(x.pid) : '' }); else if (!by && inR(w || when(x.date || x.start), a, b)) nd++; }); Q.sched = sd.length || !nd ? M('sched', sd.length, sd) : M('sched', null, [], { none: 'No name on them', note: nd + ' done in these dates with nobody’s name on them.' }); }
    var money = kind === 'pm', mv = {}, wide = b;
    if (kind === 'pm' || kind === 'apm') {
      jobs.forEach(function(p){ arr(p.statusHistory).forEach(function(h){ if (!h) return; var w = when(h.at), by = who(h.by); if (!inR(w, a, b) || by === 'auto' || low(h.from) === low(h.to) || !mineAt(p, w.d)) return; (mv[p.id] = mv[p.id] || { p: p, t: [] }).t.push(s(h.to) + ' ' + fmtDay(w.d)); }); });
      Q.moved = M('moved', Object.keys(mv).length, Object.keys(mv).map(function(k){ return jr(mv[k].p, 'to ' + mv[k].t.join(', ')); }), { note: 'Automatic moves are not counted.' });
    }
    if (money) {
      var I = invoices(), si = I.filter(function(x){ return inR(x.sent, a, b) && pmAt(x.p, x.sent.d) === key; }), ir = function(x){ return { id: 'i:' + s(x.r.id), title: jname(x.p), sub: 'invoice ' + s(x.r.invNum || x.r.num) + ' · ' + usd(x.amt) + ', sent ' + fmtDay(x.sent.d) + (x.by ? ' by ' + (who(x.by) === 'auto' ? 'the CRM' : x.by) : ''), open: 'jobinv|' + s(x.p.id) }; };
      Q.invn = M('invn', si.length, si.map(ir)); Q.invoiced = M('invoiced', r2(si.reduce(function(t, x){ return t + x.amt; }, 0)), si.map(ir), { note: 'By anyone in the company, on jobs that were theirs that day.' });
      var got = [], nod = 0; I.forEach(function(x){ (INV.receipts ? arr(INV.receipts(x.r)) : []).forEach(function(z){ var w = when(z.date); if (!w) { if (pmAt(x.p, TODAY) === key) nod++; return; } if (w.d >= a && w.d <= b && pmAt(x.p, w.d) === key) got.push({ amt: num(z.amount), title: jname(x.p), sub: usd(num(z.amount)) + ' on ' + fmtDay(w.d) + ', invoice ' + s(x.r.invNum || x.r.num), open: 'jobinv|' + s(x.p.id) }); }); });
      Q.collected = M('collected', r2(got.reduce(function(t, x){ return t + x.amt; }, 0)), got, { note: nod ? nod + ' payment' + (nod === 1 ? ' has' : 's have') + ' no day and ' + (nod === 1 ? 'is' : 'are') + ' not counted.' : '' });
      var cm = [], cs = [], camt = 0; arr(D.cos).forEach(function(c){ if (!c || c.deleted || /void|draft/i.test(s(c.status))) return; var p = JOB[s(c.pid || c.jobId)]; if (!p) return; var w = when(c.createdAt || c.created || c.date), z = when(c.signedAt || (c.sigCustomer && c.sigCustomer.at) || (/^(approved|signed)$/i.test(s(c.status)) ? c.approvedAt : '')), n = num(c.amt != null ? c.amt : c.amount), t = s(c.desc || c.title) || 'Change order';
        if (inR(w, a, b) && pmAt(p, w.d) === key) cm.push(jr(p, t + ' · ' + usd(n) + ', ' + fmtDay(w.d))); if (inR(z, a, b) && pmAt(p, z.d) === key) { camt += n; cs.push(jr(p, t + ' · ' + usd(n) + ', signed ' + fmtDay(z.d))); } });
      Q.comade = M('comade', cm.length, cm); Q.cosigned = M('cosigned', cs.length, cs); Q.coamt = M('coamt', r2(camt), cs);
      var bl = arr(D.subApprovals).filter(function(x){ return x && !x.deleted && x.pmDecidedAt && !/denied|pending/i.test(s(x.status)) && who(x.pmDecidedBy) === key && inR(when(x.pmDecidedAt), a, b); }); Q.bills = M('bills', bl.length, bl.map(function(x){ return { title: s(x.sub || x.subName || x.vendor) || 'Sub bill', sub: jname(JOB[s(x.pid)]) + ', ' + fmtDay(when(x.pmDecidedAt).d), open: x.pid ? 'jobinv|' + s(x.pid) : '' }; }));
    }
    /* missing, as of today */
    var last = {}; function see(pid, d){ if (pid && d && (!last[pid] || d > last[pid])) last[pid] = d; } logs().forEach(function(x){ see(x.pid, x.d); }); photos().forEach(function(x){ see(x.pid, x.d); }); invoices().forEach(function(x){ see(s(x.p.id), x.sent && x.sent.d); }); jobs.forEach(function(p){ arr(p.statusHistory).forEach(function(h){ see(s(p.id), h && who(h.by) !== 'auto' && (when(h.at) || {}).d); }); });
    var read = function(k){ return SRC[k] !== 'loading' && SRC[k] !== 'failed'; }, since7 = function(p){ var c = when(p.createdAt || p.created), t = c && c.d; jobs2(p).forEach(function(w){ if (w && (!t || w.d > t)) t = w.d; }); return t; };
    if (kind !== 'field' && read('photos') && read('logs')) g('quiet', 'Active job, nothing new in 7 days', act.filter(function(p){ var c = since7(p); return (!last[p.id] || last[p.id] <= add(TODAY, -7)) && !(c && c > add(TODAY, -7)); }).map(function(p){ return jr(p, last[p.id] ? 'last sign of work in the CRM ' + fmtDay(last[p.id]) : 'no log, photo or update yet'); }), 'Post one photo or a two-line update from each job every week.');
    if (kind === 'pm') {
      g('behind', 'End date passed, not finished', act.filter(function(p){ var e = when(p.endDate); return e && e.d < TODAY && num(p.pct) < 100; }).map(function(p){ return jr(p, 'end date ' + fmtDay(when(p.endDate).d) + (p.pct == null || p.pct === '' ? '' : ', ' + Math.round(num(p.pct)) + '% done')); }), 'Set the new end date, or mark the job finished.');
      g('noinv', 'Finished, no invoice sent', jobs.filter(function(p){ return finished(p) && pmAt(p, TODAY) === key && !p.archived && !p.history && !p.recordOnly && !p.mergedInto && !billed(p) && (when(p.completedAt || p.completionDate || p.updatedAt) || {}).d >= add(a, -30); }).map(function(p){ return jr(p, 'finished' + (when(p.completedAt || p.completionDate) ? ' ' + fmtDay(when(p.completedAt || p.completionDate).d) : '')); }), 'Send the final invoice the day the job is done.');
      g('late', 'Invoice past due', invoices().filter(function(x){ return pmAt(x.p, TODAY) === key && overdue(x.r); }).map(function(x){ return { id: 'i:' + x.r.id, title: jname(x.p), sub: 'invoice ' + s(x.r.invNum || x.r.num) + ' · ' + usd(INV.balance ? INV.balance(x.r) : x.amt) + ' open' + (x.sent ? ', sent ' + fmtDay(x.sent.d) : ''), open: 'jobinv|' + s(x.p.id) }; }), 'Call each customer this week and write the answer on the job.');
      var nd2 = act.map(function(p){ return { p: p, n: arr(need(p.id)) }; }).filter(function(x){ return x.n.length; }); g('data', 'Job data missing', nd2.map(function(x){ return jr(x.p, x.n.slice(0, 3).join(', ') + (x.n.length > 3 ? ' and ' + (x.n.length - 3) + ' more' : '')); }), 'Fill these in from Missing job data, one job at a time.');
    }
    return { q: Q, miss: G, any: !!(si && si.length || Object.keys(mv).length || act.length) };
  }

  function deskBlock(key, a, b){
    var Q = {}, G = [], T = [], over = [], P = BY[key];
    arr(D.officeTasks).concat(arr(D.adminTasks)).forEach(function(t){ if (!t || t.deleted || t.archived || t.notNeeded) return; var w = when(t.doneAt);
      if (t.done && inR(w, a, b) && who(t.doneBy) === key) T.push({ title: s(t.label) || 'To-do', sub: 'done ' + fmtDay(w.d), open: t.pid ? 'job|' + s(t.pid) : t.leadId ? 'lead|' + s(t.leadId) : 'todo|' + s(t.id) });
      if (!t.done && /^\d{4}-\d\d-\d\d/.test(s(t.due)) && s(t.due).slice(0, 10) < TODAY && arr(t.assignees).concat([t.assignee]).some(function(x){ return x && who(x) === key; })) over.push({ id: 't:' + t.id, title: s(t.label) || 'To-do', sub: 'was due ' + fmtDay(s(t.due).slice(0, 10)), open: t.pid ? 'job|' + s(t.pid) : 'todo|' + s(t.id) }); });
    Q.todos = M('todos', T.length, T); Q.overdue = M('overdue', b < TODAY ? null : over.length, over, { none: 'Today only' }); if (over.length) G.push({ k: 'todo', label: 'To-do past its due date', recs: over, step: 'Finish it, or change the date and say why.' });
    var A = arr(D.approvals).filter(function(x){ return x && !/^(kept|closed)$/.test(s(x.decision)) && who(x.by, x.email) === key && inR(when(x.at), a, b); }), W = A.map(function(x){ return +x.waitedMin; }).filter(function(x){ return x >= 0; });
    Q.appr = ready('appr', 'appr', a, b, function(){ return M('appr', A.length, A.map(function(x){ return { title: s(x.title) || s(x.kind) || 'Approval', sub: s(x.decision) + ' ' + fmtDay(when(x.at).d), open: x.pid ? 'job|' + s(x.pid) : '' }; })); });
    Q.wait = ready('wait', 'appr', a, b, function(){ return M('wait', mid(W), A.filter(function(x){ return +x.waitedMin >= 0; }).map(function(x){ return { title: s(x.title) || 'Approval', sub: 'waited ' + text({ v: +x.waitedMin, f: 'min', label: '' }), open: x.pid ? 'job|' + s(x.pid) : '' }; }), { none: A.length ? 'Not recorded' : 'None yet', note: 'From the time it was ready to the answer, nights and weekends included.' }); });
    var I = invoices().filter(function(x){ return inR(x.sent, a, b) && who(x.by) === key; }); Q.invsent = M('invsent', I.length, I.map(function(x){ return { title: jname(x.p), sub: 'invoice ' + s(x.r.invNum || x.r.num) + ', sent ' + fmtDay(x.sent.d), open: 'jobinv|' + s(x.p.id) }; }));
    var X = arr(D.expenses).concat(arr(D.invs)).filter(function(x){ return x && !x.deleted && !x.autoLinked && typeof x.matchedBy === 'string' && inR(when(x.matchedAt), a, b) && who(x.matchedBy) === key; }); Q.matched = M('matched', X.length, X.map(function(x){ return { title: s(x.vendor || x.sub || x.desc) || 'Receipt', sub: jname(JOB[s(x.pid)]) + ', ' + fmtDay(when(x.matchedAt).d), open: x.pid ? 'job|' + s(x.pid) : '' }; }));
    if (P.role === 'marketing') {
      var ps = Object.keys(D.posts || {}).map(function(k){ return D.posts[k]; }).filter(function(p){ return p && !p.deleted; }), mine = function(p){ return [p.createdBy, p.approvedBy, p.by].some(function(x){ return x && who(x) === key; }); }, pr = function(w){ return function(p){ return { title: s(p.title || p.caption).slice(0, 70) || 'Post', sub: w + (p.postedAt && w === 'posted' ? ' ' + fmtDay(when(p.postedAt).d) : ''), open: 'view|marketing' }; }; };
      var out = ps.filter(function(p){ return s(p.status) === 'posted' && inR(when(p.postedAt), a, b); }), om = out.filter(mine), wt = ps.filter(function(p){ return /wait|pending|draft/i.test(s(p.status)) && mine(p); });
      Q.posted = ready('posted', 'posts', a, b, function(){ return M('posted', om.length, om.map(pr('posted')), { note: out.length - om.length ? out.length - om.length + ' more went out that they did not make or approve.' : 'Made or approved by them.' }); }); Q.postwait = ready('postwait', 'posts', a, b, function(){ return M('postwait', b < TODAY ? null : wt.length, wt.map(pr('waiting')), { none: 'Today only' }); });
    }
    return { q: Q, miss: G };
  }

  /* ══ time in the CRM, and the clock ══ */
  function mins(t){ var o = []; s(t).split(',').forEach(function(p){ var m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(p.trim()); if (m) for (var i = +m[1], z = m[2] ? +m[2] : i; i <= z && i < 1440; i++) o.push(i); }); return o; }
  function activeMin(l){ l = l.slice().sort(function(a, b){ return a - b; }).filter(function(x, i, z){ return !i || x !== z[i - 1]; }); var t = 0; l.forEach(function(x, i){ t += i && x - l[i - 1] <= 5 ? x - l[i - 1] : 1; }); return t; }   /* the rule of 👥 Team activity */
  var ACT = null;
  function acts(){ if (ACT) return ACT; ACT = {}; arr(D.activity).forEach(function(r){ var v = r && r.value; if (!v || !v.d) return; var k = who('', v.email) || who(v.name), day = s(v.day) || s(r.key).slice(12, 22); if (!BY[k]) return; var all = [], ph = 0, pc = 0; Object.keys(v.d).forEach(function(x){ var m = mins(v.d[x] && v.d[x].m); all = all.concat(m); if (/phone|tablet/.test(s(v.d[x] && v.d[x].k))) ph += m.length; else pc += m.length; }); (ACT[k] = ACT[k] || {})[day] = { m: activeMin(all), ph: ph, pc: pc }; }); return ACT; }
  function timeBlock(key, a, b){
    var Q = {}, A = acts()[key] || {}, ds = Object.keys(A).filter(function(d){ return d >= a && d <= b && A[d].m > 0; }).sort(), tot = 0, ph = 0, pc = 0; ds.forEach(function(d){ tot += A[d].m; ph += A[d].ph; pc += A[d].pc; }); var R = ds.map(function(d){ return { title: fmtDay(d), sub: text({ v: A[d].m, f: 'min', label: '' }), open: 'act|' + d }; }), mm = BY[key].role === 'marketing', src = O.curFrom && b < O.curFrom ? 'activity0' : 'activity';
    SINCE.activity0 = SINCE.activity;
    Q.actdays = mm ? M('actdays', null, [], { note: 'The Marketing Manager’s sign-in does not write the activity log.' }) : ready('actdays', src, a, b, function(){ return M('actdays', ds.length, R); });
    Q.act = mm ? M('act', null, [], { note: 'The Marketing Manager’s sign-in does not write the activity log.' }) : ready('act', src, a, b, function(){ return M('act', tot, R, { note: ph + pc ? Math.round(100 * ph / (ph + pc)) + '% on a phone or tablet.' : '' }); });
    var h = 0, cd = {}, cr = [], opn = 0; arr(D.timesheets).forEach(function(t){ if (!t || t.deleted || who(t.user, t.email) !== key || !/^\d{4}-\d\d-\d\d/.test(s(t.date))) return; var d = s(t.date).slice(0, 10); if (d < a || d > b || !s(t.clockIn)) return; var i = /^(\d{1,2}):(\d\d)/.exec(s(t.clockIn)), o = /^(\d{1,2}):(\d\d)/.exec(s(t.clockOut)); cd[d] = 1; if (!i || !o) { opn++; return; } var z = (+o[1] * 60 + +o[2]) - (+i[1] * 60 + +i[2]); if (z < 0) z += 1440; z -= Math.max(0, Math.min(z, num(t.breakMin || t.lunchMin))); h += z / 60; cr.push({ title: fmtDay(d), sub: s(t.clockIn) + ' to ' + s(t.clockOut), open: t.pid ? 'job|' + s(t.pid) : '' }); });
    Q.clockdays = M('clockdays', Object.keys(cd).length, cr); Q.clockh = M('clockh', r2(h), cr, { note: opn ? opn + ' day' + (opn === 1 ? '' : 's') + ' with no clock-out.' : '' }); return Q;
  }

  /* ══ one person ══ */
  function person(key, a, b){
    var P = BY[key]; if (!P) return null; var main = MAIN[P.role], out = { key: key, name: P.name, role: P.role, roleText: P.roleText, from: a, to: b, q: {}, blocks: [], miss: [], rows: [], older: [] };
    var E = estBlock(key, a, b), kd = { pm: 'pm', apm: 'apm', 'super': 'super', field: 'field' }[P.role], Wk = workBlock(key, a, b, kd || (P.role === 'estimator' || P.role === 'owner' ? 'pm' : 'field')), Dk = deskBlock(key, a, b), T = timeBlock(key, a, b);
    Object.assign(out.q, Wk.q, Dk.q, T, E.q);
    out.blocks.push({ k: main, title: 'Production', list: BLOCK[main].filter(function(k){ return out.q[k]; }) });
    /* a second role, a role they had before, an owner who estimates: the work is not lost */
    if (main !== 'est' && E.any) out.blocks.push({ k: 'est', title: 'Bids assigned to them', list: BLOCK.est.slice(0, 9) });
    if ((P.role === 'estimator' || P.role === 'owner') && Wk.any) out.blocks.push({ k: 'pm', title: 'Jobs they run', list: BLOCK.pm.slice(0, 9) });
    if (main === 'est' || E.any || E.miss.length) { out.miss = out.miss.concat(E.miss); out.rows = E.rows; out.older = E.older; }
    if (kd || (Wk.any && (P.role === 'estimator' || P.role === 'owner'))) out.miss = out.miss.concat(Wk.miss); out.miss = out.miss.concat(Dk.miss);
    if (/^(super|field)$/.test(P.role)) {
      var bare = function(l){ return arr(l).map(function(r){ return Object.assign({}, r, { sub: s(r.sub).replace(/ · (\$[\d,.]+|no amount)/g, ''), amt: null }); }); }; out.blocks.forEach(function(b){ b.list = b.list.filter(function(k){ return MEASURES[k][1] !== '$'; }); });
      ['value', 'invoiced', 'collected', 'coamt', 'cosigned', 'comade', 'invn', 'invsent', 'bills'].forEach(function(k){ delete out.q[k]; }); ['sent', 'won', 'lost', 'waiting', 'ontime'].forEach(function(k){ if (out.q[k]) { out.q[k].recs = bare(out.q[k].recs); out.q[k].note = s(out.q[k].note).replace(/\$[\d,.]+\.?\s*/g, ''); } });
      out.rows = bare(out.rows); out.miss = out.miss.filter(function(g){ return g.k !== 'noamt'; });
    }
    var seen = {}; out.miss.forEach(function(g){ g.recs.forEach(function(r){ seen[r.id || r.open || r.title] = 1; }); }); out.attention = Object.keys(seen).length;
    out.late = arr(out.q.ontime.late).length; return out;
  }

  /* ══ the team page: what counts for nobody, and what an admin should look at once ══ */
  function team(a, b){
    var T = { rows: [], notes: {} }, U = units(), N = T.notes, end = b < TODAY ? b : TODAY;
    PEOPLE.forEach(function(p){ if (!p.gone) T.rows.push(p); }); T.rows.sort(function(x, y){ return ORDER.indexOf(x.role) - ORDER.indexOf(y.role) || x.name.localeCompare(y.name); });
    N.unassigned = [];
    U.forEach(function(u){ if (!u.com) return; var w = []; if (inR(u.first, a, b) && !credit(u, u.first.d)) w.push('estimate sent ' + fmtDay(u.first.d) + (credit(u, end) ? ', before it was assigned' : '')); u.ai.forEach(function(r){ if (r.day < a || r.day > b) return; var c = whoL(r.person, u.lead); if (!c) w.push('work added for ' + (r.addedFor || 'somebody')); else if (r.addedFor && who(r.addedFor) && who(r.addedFor) !== c && !BY[c].gone) w.push('added as ' + r.addedFor + '’s work, but assigned to ' + nm(c)); }); if (!u.first && !u.ai.length && !credit(u, end) && u.ests.some(function(e){ return inR(when(e.firstSavedAt || e.createdAt), a, b); })) w.push('estimate started'); if (w.length) N.unassigned.push(rec(u, (credit(u, end) ? '' : u.today ? 'the estimator on it, ' + u.today + ', is not one person in the user list: ' : 'nobody is assigned: ') + w.filter(function(x, i){ return w.indexOf(x) === i; }).join(', '))); });
    LOOSE.forEach(function(e){ var w = when(e.firstSavedAt || e.createdAt || e.savedAt); if (inR(w, a, b)) N.unassigned.push({ id: 'e:' + e.id, title: s(e.name || e.client) || 'Estimate', sub: 'estimate with no lead or job, started ' + fmtDay(w.d), open: 'view|estimates' }); });
    var resi = U.filter(function(u){ return !u.com && u.today && u.lead && !u.lead.archived; }), rday = function(u){ return u.recv && u.recv.d >= a && u.recv.d <= b; };
    N.oldauto = resi.filter(function(u){ return !u.person && rday(u); }).map(function(u){ return rec(u, 'on ' + u.today + ', came in ' + fmtDay(u.recv.d)); }); N.resi = resi.filter(function(u){ return u.person && rday(u); }).map(function(u){ return rec(u, 'on ' + u.today); });
    N.bysystem = U.filter(function(u){ return u.com && u.system && (rday(u) || inR(u.first, a, b)); }).map(function(u){ return rec(u, 'on ' + u.today + ' by the CRM, counted'); });
    N.disagree = U.filter(function(u){ if (!u.com || !u.lead || !u.job || !u.today) return false; var j = AI ? s(AI.estToday(null, u.job, O.aiOpts)) : ''; return !!j && !!who(j) && who(j) !== whoL(u.today, u.lead) && !u.shut; }).map(function(u){ return rec(u, 'the lead says ' + u.today + ', the job says ' + s(u.job.estimator || u.job.estimatorName) + '. The lead counts.'); });
    N.nopm = jobs.filter(function(p){ return live(p) && !s(p.pm || p.projectManager); }).map(function(p){ return jr(p, 'active, no project manager'); });
    var nn = []; logs().forEach(function(x){ if (x.d >= a && x.d <= b && !x.who && !/^(auto|system)/i.test(x.raw)) { var p = JOB[x.pid]; nn.push(p ? jr(p, x.kind + ' of ' + fmtDay(x.d) + (x.raw ? ', signed “' + x.raw.slice(0, 40) + '”' : '')) : { title: 'Not on a job', sub: x.kind + ' of ' + fmtDay(x.d), open: '' }); } });
    photos().forEach(function(x){ if (x.d >= a && x.d <= b && !x.who && !x.raw) nn.push(JOB[x.pid] ? jr(JOB[x.pid], 'photo of ' + fmtDay(x.d)) : { title: 'Not on a job', sub: 'photo of ' + fmtDay(x.d), open: '' }); });
    invoices().forEach(function(x){ if (inR(x.sent, a, b) && !who(x.by)) nn.push({ title: jname(x.p), sub: 'invoice ' + s(x.r.invNum || x.r.num) + ', no name on who sent it', open: 'jobinv|' + s(x.p.id) }); }); N.noname = nn;
    var auto = 0; invoices().forEach(function(x){ if (inR(x.sent, a, b) && who(x.by) === 'auto') auto++; }); jobs.forEach(function(p){ arr(p.statusHistory).forEach(function(h){ if (h && inR(when(h.at), a, b) && who(h.by) === 'auto') auto++; }); }); N.auto = auto;
    N.left = PEOPLE.filter(function(p){ return p.gone; }).map(function(p){ var n = 0; invoices().forEach(function(x){ if (inR(x.sent, a, b) && (pmAt(x.p, x.sent.d) === p.key || who(x.by) === p.key)) n++; }); logs().forEach(function(x){ if (x.who === p.key && x.d >= a && x.d <= b) n++; }); U.forEach(function(u){ if (u.com && inR(u.first, a, b) && credit(u, u.first.d) === p.key) n++; }); return { title: p.name, sub: n + ' record' + (n === 1 ? '' : 's') + ' in these dates', open: '', n: n }; }).filter(function(x){ return x.n; });
    return T;
  }
  return { people: PEOPLE, by: BY, person: person, team: team, roleOf: roleOf, who: who, today: TODAY, _u: { units: units, credit: credit, timely: timely, pmAt: pmAt } };
}

/* ══ targets an admin typed: { role: { measure: number } }; "month" ones are for 30 days and are scaled to the dates ══ */
function target(T, role, k, days){ var v = T && T[role] && T[role][k]; if (v == null || v === '' || !isFinite(+v)) return null; var how = MEASURES[k][3]; if (!how) return null; return how === 'month' ? Math.round(+v * days / 30 * 10) / 10 : +v; }
function meets(m, t){ if (m.v == null || t == null) return null; var v = m.f === 'of' ? (m.of ? 100 * m.v / m.of : null) : m.v; return v == null ? null : m.dir < 0 ? v <= t : v >= t; }

/* ══ what goes well / what to get better at: plain rules on the facts, each with its numbers and one next step ══ */
function points(P, B, days, T){
  var good = [], better = [], q = P.q, o = B.q, has = {}; P.blocks.forEach(function(b){ b.list.forEach(function(k){ has[k] = 1; }); }); function n(x, w, ws){ return x + ' ' + (x === 1 ? w : ws || w + 's'); }
  function up(k, t){ if (has[k] && q[k] && o[k] && q[k].v != null && o[k].v != null && q[k].v > o[k].v && o[k].v > 0 && !o[k].part && !q[k].part) good.push({ t: t, n: q[k].txt + ' now, ' + o[k].txt + ' in the days before.' }); }
  if (has.ontime && q.ontime.v != null && q.ontime.v === q.ontime.of) good.push({ t: q.ontime.of === 1 ? 'The bid with a due date went out in time.' : 'Every bid with a due date went out in time.', n: q.ontime.txt + '.' });
  if (has.won && q.won.v > 0) good.push({ t: n(q.won.v, 'bid') + ' won.', n: q.won.note });
  up('sent', 'More bids sent than before.'); up('invoiced', 'More invoiced than before.'); up('collected', 'More collected than before.');
  if (has.cosigned && q.cosigned.v > 0) good.push({ t: n(q.cosigned.v, 'change order') + ' signed.', n: q.coamt && P.role !== 'apm' ? q.coamt.txt + '.' : '' });
  if (has.days && q.days.v != null && o.days && o.days.v != null && q.days.v < o.days.v) good.push({ t: 'Bids go out faster.', n: q.days.v + ' days from lead in to sent, ' + o.days.v + ' before.' });
  if (has.joblog && q.joblog.v != null && q.joblog.of > 0 && q.joblog.v === q.joblog.of) good.push({ t: 'Every active job has a log or update.', n: q.joblog.txt + ' jobs.' });
  if (has.tobid && q.tobid.v != null && q.tobid.of > 1 && q.tobid.v === q.tobid.of) good.push({ t: 'Every takeoff added became a sent bid.', n: q.tobid.txt + '.' });
  up('logs', 'More days with a log or update.'); up('photos', 'More photos than before.'); up('todos', 'More to-dos finished than before.'); up('appr', 'More approvals answered than before.'); up('posted', 'More posts went out than before.'); up('moved', 'More jobs moved forward.');
  if (!P.miss.length && !P.older.length && !q.act.wait && !Object.keys(q).some(function(k){ return q[k] && q[k].none === 'Could not be read'; }) && Object.keys(has).some(function(k){ return q[k] && q[k].v > 0; })) good.push({ t: 'Nothing is missing in the CRM today.', n: '' });
  Object.keys(has).forEach(function(k){ var t = target(T, P.role, k, days), m = q[k]; if (t == null || !m || m.v == null) return; var g = meets(m, t); if (m.part && !g) return; var tt = m.f === '$' ? '$' + Math.round(t).toLocaleString('en-US') : m.f === 'of' ? t + '%' : t; (g ? good : better).push(g ? { t: m.label + ': target met.', n: m.txt + ', target ' + tt + '.' } : { t: m.label + ' is ' + (m.dir < 0 ? 'above' : 'below') + ' the target.', n: m.txt + ', target ' + tt + '.', step: 'Agree on what would help to reach it, and write it below.' }); });
  if (has.ontime && P.late) better.push({ t: n(P.late, 'bid') + ' went out after ' + (P.late === 1 ? 'it was' : 'they were') + ' due.', n: P.late + ' of ' + q.ontime.of + ' sent bids with a due date.', step: 'Plan to send one day before the due date.' });
  var W = { past: function(c){ return n(c, 'bid') + (c === 1 ? ' is' : ' are') + ' past the due date with nothing sent in the CRM.'; }, noinv: function(c){ return n(c, 'finished job') + (c === 1 ? ' has' : ' have') + ' no invoice sent.'; }, late: function(c){ return n(c, 'invoice') + (c === 1 ? ' is' : ' are') + ' past due.'; }, quiet: function(c){ return n(c, 'active job') + (c === 1 ? ' has' : ' have') + ' nothing new in 7 days.'; }, behind: function(c){ return n(c, 'job') + (c === 1 ? ' is' : ' are') + ' past the end date and not finished.'; }, todo: function(c){ return n(c, 'to-do') + (c === 1 ? ' is' : ' are') + ' past the due date.'; }, draft: function(c){ return n(c, 'estimate') + (c === 1 ? ' was' : ' were') + ' started and not sent.'; }, nodue: function(c){ return n(c, 'bid') + (c === 1 ? ' has' : ' have') + ' no due date.'; }, notake: function(c){ return n(c, 'sent bid') + (c === 1 ? ' has' : ' have') + ' no takeoff in the CRM yet.'; }, noamt: function(c){ return n(c, 'sent bid') + (c === 1 ? ' has' : ' have') + ' no amount.'; }, data: function(c){ return n(c, 'job') + (c === 1 ? ' has' : ' have') + ' missing data.'; } };
  var told = {};   /* a record already in a point is not made a second point */
  Object.keys(W).forEach(function(k){ var g = P.miss.filter(function(x){ return x.k === k; })[0]; if (!g || g.recs.every(function(r){ return told[r.id]; })) return; g.recs.forEach(function(r){ told[r.id] = 1; }); better.push({ t: W[k](g.recs.length), n: g.recs.slice(0, 3).map(function(r){ return r.title; }).join(', ') + (g.recs.length > 3 ? ' and ' + (g.recs.length - 3) + ' more' : '') + '.', step: g.step, k: k }); });
  return { good: good.slice(0, 5), better: better.slice(0, 3) };
}
return { make: make, period: period, points: points, target: target, meets: meets, MEASURES: MEASURES, ROLES: ROLES, ORDER: ORDER, BLOCK: BLOCK, TEAMCOLS: TEAMCOLS, MAIN: MAIN, day: dayOfMs, when: when, wall: wall, add: add, gap: gap };
});
