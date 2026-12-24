/* ============================================================================
   GrayCo — ONE ROW PER PRE-BID ON THE COMPANY SCHEDULE (patch HOMEDUP).
   Owner (phone, Home → 🏢 Company schedule): "Lagging back and forth and duplicates" — the same pre-bid meeting twice (the server
   writes one schedule row per person who goes: _lib/prebid.js SCH_prebid_<bid|person>), and the list jumping between 2 and 4 rows.
   · the company views (Home 🏢 Company schedule, the field Home's "Today on the schedule", the Schedule page's 🏢 Active Company /
     👁 Everything / 📋 Tentative tabs, the Desk 📅 Company Schedule week) show ONE row per pre-bid meeting: the people on it merged
     into its line ("Demo PM, Owner 2 · ✓ going: Owner 2" — who said "✋ I'm going", patch PREBIDGO); a person's own 👤 My Schedule
     keeps their own copy;
   · a real schedule entry for the same lead / bid job and day wins over the automatic rows (the server's per-person rows and the
     PREBIDSCHED derived row fold into it);
   · the back-and-forth: the once-a-minute duplicate sweep (window._gcSweepEverything, "dated things: same wording, same day")
     treated the per-person rows as copies, took them out of the screen's list and the sync put them straight back — fixed in the
     sweep's own rule (index.html, marked HOMEDUP): two rows for two different people, or two server pre-bid rows, are not copies.
   View only: nothing is saved, deleted or merged in the data; no timer, no cloud call, no alert / confirm / prompt.
   Console: _gcHomeDup.fold(list)  _gcHomeDup.key(row)
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_HOMEDUP__) return; W.__GC_PATCH_HOMEDUP__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC HOMEDUP]', e && e.message || e); } catch (x) {} }
function leadKey(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function d10(x){ return s(x && (x.date || x.start || x.startDate)).slice(0, 10); }
var PB_T = /pre-?bid|site walk|job walk/i;

/* which kind of row: 'srv' the server's per-person pre-bid row, 'der' PREBIDSCHED's derived row, 'virt' a bid date (SCHEDFREEZE),
   'real' a person's own schedule entry */
function kind(x){
  if (!x) return '';
  if (x._gcDerived) return 'der';
  if (x.virtual) return 'virt';
  if (s(x.source) === 'prebid' && s(x.prebidKey)) return 'srv';
  return 'real';
}
/* the meeting a row is about: "pb:<lead:id | bid:id>|<day>" — '' for a row that is not a pre-bid / site walk */
function key(x){
  if (!x || typeof x !== 'object') return '';
  var k = kind(x), day = d10(x), g = '';
  if (!day) return '';
  if (k === 'srv') g = s(x.prebidKey);
  else if (k === 'der') { if (s(x._gcKind) !== 'prebid') return ''; g = s(x.key); }
  else {
    if (!PB_T.test(s(x.title) + ' ' + s(x.apptKind) + ' ' + s(x.kind))) return '';
    if (/bid due|bids? due/i.test(s(x.title))) return '';
    if (s(x.leadId) || s(x.bidLeadId)) g = 'lead:' + leadKey(s(x.leadId) || s(x.bidLeadId));
    else if (s(x.bidJobId)) g = 'bid:' + s(x.bidJobId);
  }
  if (/^lead:/.test(g)) g = 'lead:' + leadKey(g.slice(5));
  return g ? 'pb:' + g + '|' + day : '';
}
var RANK = { real: 0, srv: 1, der: 2, virt: 3 };
function names(x){
  if (kind(x) === 'der' || kind(x) === 'virt') return [];
  var out = [];
  [x.assignee, x.schedFor].forEach(function(v){ s(v).split(/\s*(?:,|\+|&|\band\b)\s*/i).forEach(function(n){ n = s(n); if (n) out.push(n); }); });
  return out;
}
function goingOf(x){
  var lid = s(x && x.leadId); if (!lid) { var m = /^pb:lead:([^|]+)\|/.exec(key(x)); lid = m ? m[1] : ''; }
  if (!lid) return [];
  try { var G = W._gcPrebidGo, st = G && G.status ? G.status(lid) : null; return st && st.kind === 'covered' ? arr(st.going).map(s).filter(Boolean) : []; } catch (e) { return []; }
}
/* one row per meeting, in the list's own order (the first copy's place); the kept row's line names everyone on it */
function fold(list, opt){
  list = arr(list); opt = opt || {};
  var groups = {}, order = [], out = [], any = false;
  list.forEach(function(x, i){
    var k = key(x);
    if (!k) { order.push({ x: x }); return; }
    if (groups[k]) { groups[k].rows.push(x); any = true; return; }
    groups[k] = { rows: [x] }; order.push({ g: k });
  });
  if (!any && !opt.decorate) return list;
  order.forEach(function(o){
    if (!o.g) { out.push(o.x); return; }
    var rows = groups[o.g].rows;
    if (rows.length === 1 && !opt.decorate) { out.push(rows[0]); return; }
    var keep = rows.slice().sort(function(a, b){ return (RANK[kind(a)] - RANK[kind(b)]) || (rows.indexOf(a) - rows.indexOf(b)); })[0];
    var who = [], seen = {};
    rows.forEach(function(r){ names(r).forEach(function(n){ var k = low(n); if (!seen[k]) { seen[k] = 1; who.push(n); } }); });
    if (rows.length === 1) { out.push(keep); return; }
    var go = goingOf(keep), line = who.join(', ') + (go.length ? (who.length ? ' · ' : '') + '✓ going: ' + go.join(', ') : '');
    var o2 = Object.assign({}, keep, { _gcFold: rows.length, _gcFoldIds: rows.map(function(r){ return s(r.id); }), _gcPeople: who, _gcGoing: go });
    if (kind(keep) !== 'der' && line) { o2.assignee = line; o2.schedFor = ''; }
    out.push(o2);
  });
  return out;
}
/* Home: the company list without the meetings already on my own list, one row per meeting */
function co(mine, list){
  var mk = {};
  arr(mine).forEach(function(x){ var k = key(x); if (k) mk[k] = 1; });
  return fold(arr(list).filter(function(x){ var k = key(x); return !(k && mk[k]); }));
}
/* the Schedule page: a derived row hides when a person's own entry exists for that lead and day */
function hideDerived(list){
  list = arr(list);
  var real = {}, any = false;
  list.forEach(function(x){ if (kind(x) === 'real') { var k = key(x); if (k) { real[k] = 1; any = true; } } });
  if (!any) return list;
  return list.filter(function(x){ return !(kind(x) === 'der' && real[key(x)]); });
}
/* how many rows fold() takes off a list (the 🏢 Active Company tab count) */
function folded(list){ var n = 0, seen = {}; arr(list).forEach(function(x){ var k = key(x); if (!k) return; if (seen[k]) n++; else seen[k] = 1; }); return n; }

/* ── v2 (owner 12/11): personal first, the company schedule = the jobs' work only, anyone's schedule for an admin ── */
/* a row that belongs on a PERSON's schedule, never on the company's: meetings, appointments, estimates, pre-bids, bid due, review-bid,
   bid dates, inspections / walkthroughs with no job. A pre-construction meeting ON a job is job work. */
var PERS_T = /pre-?bid|bid due|bids? due|review[- ]?bids?|bid review|site walk|job walk|sealed bid|bid bond|rfis? due|questions? (\/ rfis? )?due|estimate|appointment|\bappt\b|meeting|sales call|consult/i;
function jobOf(x){ return s(x && (x.pid || x.projectId || x.jobId)); }
function personalKind(x){
  if (!x) return false;
  var k = kind(x), pid = jobOf(x), t = s(x.title), ty = low(x.type);
  if (k === 'der' || k === 'virt' || k === 'srv') return true;
  if (x.scope === 'personal' || x.personal === true) return true;
  if (pid && /pre-?con/i.test(t)) return false;
  if (/^(meeting|appointment|appt|estimate|reminder|fyi|personal|call|bid|bid due)$/.test(ty)) return true;
  if (PERS_T.test(t)) return true;
  if (!pid && (s(x.leadId) || s(x.bidLeadId) || s(x.bidJobId) || s(x.apptKind))) return true;
  if (!pid && /inspect|walk.?through|walk-?thru/i.test(t + ' ' + ty)) return true;
  return false;
}
function companyRow(x){ return !!x && !personalKind(x); }
/* a job's KEY dates (patch schedread's rule: start / finish / inspections / deliveries / milestones, + the automatic Start / Finish
   rows, the pre-construction meeting, final walkthrough / punch, warranty walk, permit expiry) — not the crew / sub days in between */
var KEY_T = /\b(project start|job start|start date|kick.?off|mobiliz\w*|substantial(ly)? complet\w*|final complet\w*|completion|project (end|finish)|end date|finish date|walk.?through|move.?in|turn.?over|close.?out|inspection|inspect\w*|deliver(y|ies|ed)?|milestone|permit\w*|pre-?con\w*|punch\w*|warranty)\b/i;
function subAssigned(r){ return !!r && (!!s(r.subEntryId) || !!s(r.subId) || !!s(r.vendor) || !!s(r.sub)); }
function isKeyDate(r){
  if (!r) return false;
  if (r._autoBookend === 'start' || r._autoBookend === 'finish' || r.keyDate === true || r.milestone === true || s(r.portalMilestoneId) || s(r.insId) || /^(milestone|inspection|delivery)$/i.test(s(r.type))) return true;
  if (r.keyDate === false || subAssigned(r)) return false;
  return KEY_T.test(s(r.title));
}
/* the people on a job, by the job's own assignment fields */
function same(v, name, email){ v = low(typeof v === 'object' && v ? (v.name || v.email) : v); if (!v) return false; return (!!name && v === low(name)) || (!!email && v === low(email)); }
function crewOf(p){ return p ? [p.apm, p.assistantPm, p.super, p.superintendent, p.superName, p.fieldSuper, p.foreman] : []; }
function isPm(p, name, email){ return !!p && same(p.pm, name, email); }
function isCrew(p, name, email){ return !!p && crewOf(p).some(function(v){ return same(v, name, email); }); }
function projects(){ return arr((W._crm || {}).projects).filter(function(p){ return p && !p.deleted; }); }
function projById(id){ id = s(id); return id ? projects().filter(function(p){ return s(p.id) === id; })[0] || null : null; }
function emailOf(name){ var u = arr((W._crm || {}).users).filter(function(x){ return x && low(x.name) === low(name); })[0]; return low(u && u.email); }
function namesIn(v){ var out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ var n = s(typeof x === 'object' && x ? (x.name || x.email) : x); if (n) n.split(/\s*[,;&\/+]\s*|\s+and\s+/i).forEach(function(y){ y = low(y); if (y) out.push(y); }); }); return out; }
function named(x, name, email){
  var P = namesIn([x.assignee, x.who, x.schedFor, x.people, x.crew && typeof x.crew !== 'number' ? x.crew : '', x.assignees]);
  return (!!name && (P.indexOf(low(name)) >= 0 || [x.by, x.createdBy, x.ownerName].some(function(v){ return low(v) === low(name); }))) || (!!email && (P.indexOf(low(email)) >= 0 || low(x.assigneeEmail) === low(email)));
}
/* the signed-in person (never View As) */
function me(){
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = em ? arr((W._crm || {}).users).filter(function(x){ return x && low(x.email) === em; })[0] : null;
  return { name: s(u && u.name) || s(W._gcMeNow && W._gcMeNow.name), email: em };
}
/* the people list is the real one: until the cloud's list lands, the app shows a placeholder record for the signed-in person (_seed,
   role Admin) — with it, every admin counts as an owner and would be shown the owners' pre-bids. Until the real list is here (my own
   record, no placeholder), nothing that depends on who the owners are is shown. (A placeholder that stays because the cloud's list has
   no record for me: the list is the real one once other people are on it.) */
function ready(){
  try {
    var U = arr((W._crm || {}).users), real = U.filter(function(u){ return u && !u._seed; }); if (!real.length) return false;
    var em = me().email, mine = !!em && real.some(function(u){ return low(u.email) === em; });
    if (U.some(function(u){ return u && u._seed; })) return !mine && real.length > 1 && !!W.__gcPulledOkAt;
    return mine || real.length > 1;
  } catch (e) { return false; }
}
function adminMe(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) && !(W._gcPMNoCo && W._gcPMNoCo.on()); } catch (e) { return false; } }   /* patch PMNOCO: 👁 View as PM = the PM's page */
/* the APM / superintendent of this job (the signed-in person): they run the day-to-day — add / move / delay on that job's schedule */
function crewOnJob(p){ if (typeof p !== 'object') p = projById(p); var m = me(); return !!p && !!(m.name || m.email) && isCrew(p, m.name, m.email); }
function crewJobs(name, email){ return projects().filter(function(p){ return isCrew(p, name, email) && !/(complete|closed|lost|cancel|archiv|dead|void)/i.test(s(p.status)); }); }
/* one person's schedule: what names them, the KEY dates of their PM jobs, the full working schedule of the jobs they are APM / super on,
   their bid dates (SCHEDFREEZE) and, for an owner, the pre-bids / Priority 10 bid due dates (PREBIDSCHED) — one row per meeting */
function personal(S0, name, email, from, to){
  email = low(email) || emailOf(name);
  var pm = {}, crew = {};
  projects().forEach(function(p){ if (isCrew(p, name, email)) crew[s(p.id)] = 1; else if (isPm(p, name, email)) pm[s(p.id)] = 1; });
  var inR = function(x){ var d = d10(x); return !!d && (!from || d >= from) && (!to || d <= to); };
  var out = arr(S0).filter(function(x){
    if (!x || x.deleted === true || !inR(x)) return false;
    var nm = named(x, name, email), pid = jobOf(x);
    if ((x.scope === 'personal' || x.personal === true) && !nm) return false;
    if (nm) return true;
    if (pid && crew[pid]) return true;
    if (pid && pm[pid]) return isKeyDate(x);
    return false;
  });
  try { if (W._gcBidDates && from && to) out = out.concat(arr(W._gcBidDates.list({ name: name, all: false, from: from, to: to, sched: S0 }))); } catch (e) { warn(e); }
  try { var P = W._gcPrebidSched; if (P && P.isOwner && ready() && P.isOwner(name)) out = out.concat(arr(P.rows(S0)).filter(inR).map(function(r){ return Object.assign({}, r, { virtual: true, pid: '', assignee: s(name) }); })); } catch (e) { warn(e); }
  return fold(out);
}
/* the Schedule page's 👤 My Schedule for an admin looking (own or View As): the in-between work of a PM-only job goes, the APM / super
   jobs' working entries come in */
function adjustMine(list, who, sched){
  var email = emailOf(who), pm = {}, crew = {};
  projects().forEach(function(p){ if (isCrew(p, who, email)) crew[s(p.id)] = 1; else if (isPm(p, who, email)) pm[s(p.id)] = 1; });
  var ids = {}, out = arr(list).filter(function(x){
    if (!x) return false;
    var pid = jobOf(x);
    if (x._gcDerived || !pid || !pm[pid] || named(x, who, email) || isKeyDate(x)) { ids[s(x.id)] = 1; return true; }
    return false;
  });
  arr(sched).forEach(function(x){ if (x && x.deleted !== true && crew[jobOf(x)] && !ids[s(x.id)] && !(x.scope === 'personal' && !named(x, who, email))) { ids[s(x.id)] = 1; out.push(x); } });
  return out;
}
/* the field Home of an APM / super: today's work on their jobs leads */
function crewToday(T, day){
  var m = me(); if (!m.name && !m.email) return T;
  var J = {}; crewJobs(m.name, m.email).forEach(function(p){ J[s(p.id)] = 1; }); if (!Object.keys(J).length) return T;
  var S = arr((W._crm || {}).schedule); try { if (W._gcSchedVisible) S = arr(W._gcSchedVisible(S)); } catch (e) {}
  var have = {}; arr(T).forEach(function(x){ have[s(x && x.id)] = 1; });
  var add = S.filter(function(x){ return x && x.deleted !== true && J[jobOf(x)] && d10(x) === day && !have[s(x.id)] && x.scope !== 'personal'; });
  var job = arr(T).filter(function(x){ return J[jobOf(x)]; }).concat(add), rest = arr(T).filter(function(x){ return !J[jobOf(x)]; });
  var tm = function(x){ var m2 = /^(\d{1,2})(?::(\d{2}))?\s*([ap])?/i.exec(s(x.time)); if (!m2) return 9999; var h = +m2[1], mi = +(m2[2] || 0); if (m2[3]) { var pmx = /p/i.test(m2[3]); if (h === 12) h = pmx ? 12 : 0; else if (pmx) h += 12; } return h * 60 + mi; };
  job.sort(function(a, b){ return tm(a) - tm(b); });
  return fold(job.concat(rest));
}
/* the crew Home (GrayCo Field — a superintendent / APM on the crew app): "🛠 Today on my jobs" — tap a row or ＋ Add → that job's 📅 Schedule */
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function t12(t){ var m2 = /^(\d{2}):(\d{2})$/.exec(s(t)); if (!m2) return s(t); var h = +m2[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m2[2] + ' ' + ap; }
function crewHtml(){
  var m = me(); if (!m.name && !m.email) return '';
  var J = crewJobs(m.name, m.email); if (!J.length) return '';
  var byId = {}; J.forEach(function(p){ byId[s(p.id)] = p; });
  var day = new Date().toLocaleDateString('en-CA');
  var S = arr((W._crm || {}).schedule); try { if (W._gcSchedVisible) S = arr(W._gcSchedVisible(S)); } catch (e) {}
  var tm = function(x){ var m2 = /^(\d{1,2})(?::(\d{2}))?\s*([ap])?/i.exec(s(x.time)); if (!m2) return 9999; var h = +m2[1], mi = +(m2[2] || 0); if (m2[3]) { var pmx = /p/i.test(m2[3]); if (h === 12) h = pmx ? 12 : 0; else if (pmx) h += 12; } return h * 60 + mi; };
  var L = S.filter(function(x){ return x && x.deleted !== true && byId[jobOf(x)] && d10(x) === day && x.scope !== 'personal'; }).sort(function(a, b){ return tm(a) - tm(b); });
  var rows = L.map(function(x){ var p = byId[jobOf(x)], who = s(x.vendor || x.sub || x.assignee || x.crew);
    return '<button type="button" class="gc-hd-cr" data-hd-add="' + esc(p.id) + '" data-hd-sid="' + esc(x.id) + '"><span class="tm">' + esc(x.time ? t12(x.time) : 'All day') + '</span><span class="tx"><b>' + esc(s(x.title) || 'Work') + '</b><small>' + esc([s(p.name), who].filter(Boolean).join(' · ')) + '</small></span><span aria-hidden="true">›</span></button>'; }).join('');
  return '<div class="gc-hd-crew"><div class="gc-hd-ch">🛠 Today on my jobs (' + L.length + ')</div>' + (rows || '<div class="gc-hd-none">Nothing on your jobs today.</div>') +
    '<div class="gc-hd-add">' + J.slice(0, 4).map(function(p){ return '<button type="button" data-hd-add="' + esc(p.id) + '">＋ Add to schedule · ' + esc(p.name) + '</button>'; }).join('') + '</div></div>';
}
/* the Desk 📅 card: an admin opens on their own schedule; 🏢 Company opens the Schedule page on 🏢 Active Company */
function deskList(la, vo, days){
  var d0 = arr(days)[0], d1 = arr(days)[arr(days).length - 1];
  return personal(la, s(vo && vo.name), low(vo && vo.email), d0, d1);
}
function deskCompany(go){ try { W.__gcSchedOpen = { at: Date.now(), scope: 'company' }; } catch (e) {} try { if (typeof go === 'function') go('schedule'); } catch (e) { warn(e); } }

/* the 🏠 Dashboard 📅 card (patch DASHSCHED) for an admin on the Company Dashboard: 👤 My schedule first, 🏢 Company = the jobs' work only */
var DV = { v: 'me' };
function dsRow(x){ var p = projById(jobOf(x)); return { id: s(x.id), d: d10(x), t: s(x.time24 || x.time), title: s(x.title) || s(x.vendor) || 'Scheduled', type: low(x.type || (x.bidKind === 'prebid' ? 'meeting' : '')), pid: jobOf(x), job: p ? s(p.name) : '', who: x.scope === 'personal' ? '' : s(x.assignee || x.vendor || x.address), personal: x.scope === 'personal' }; }
function dashItems(items0, sc, from, to){
  if (!adminMe()) return null;
  var S = arr((W._crm || {}).schedule); try { if (W._gcSchedVisible) S = arr(W._gcSchedVisible(S)); } catch (e) {}
  if (DV.v === 'co') {
    var raw = {}; S.forEach(function(x){ if (x && x.id) raw[s(x.id)] = x; });
    return arr(items0(sc, from, to)).filter(function(x){ var r = raw[x.id]; return !x.leadId && !x.personal && !/^(meeting|appointment|reminder)$/.test(x.type) && (r ? companyRow(r) : !!x.pid); });
  }
  var m = me(); if (!m.name && !m.email) return null;
  var out = arr(personal(S, m.name, m.email, from, to)).map(dsRow), have = {};
  out.forEach(function(x){ have[x.pid + '|' + x.d + '|' + low(x.title)] = 1; });
  var J = {}; projects().forEach(function(p){ if (isPm(p, m.name, m.email) || isCrew(p, m.name, m.email)) J[s(p.id)] = 1; });
  arr(items0(sc, from, to)).forEach(function(x){ if (x.type === 'inspection' && J[x.pid] && !have[x.pid + '|' + x.d + '|' + low(x.title)] && !out.some(function(o){ return o.id && o.id === x.id; })) out.push(x); });
  return out.sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || '99') < (b.t || '99') ? -1 : (a.t || '99') > (b.t || '99') ? 1 : 0; });
}
function dashTitle(){ return adminMe() ? (DV.v === 'co' ? 'Company schedule' : 'My schedule') : 'Schedule'; }
function dashTg(){
  if (!adminMe()) return '';
  return '<span class="gc-hd-bar" style="margin:0 0 0 8px"><button type="button" class="gc-hd-tg' + (DV.v === 'me' ? ' on' : '') + '" data-hd-dv="me">👤 Mine</button><button type="button" class="gc-hd-tg' + (DV.v === 'co' ? ' on' : '') + '" data-hd-dv="co">🏢 Company</button></span>';
}
try { W.document.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('#gc-dsched [data-hd-dv]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  DV.v = b.getAttribute('data-hd-dv') === 'co' ? 'co' : 'me';
  try { if (W._gcDashSched && W._gcDashSched.apply) W._gcDashSched.apply(); } catch (x) { warn(x); }
}, true); } catch (e) {}

/* ── the Schedule page (PREBIDSCHED's mix / extra, after PREBIDGO's own wrap) ── */
function hookSched(){
  var P = W._gcPrebidSched; if (!P || P.__gcHomeDup) return !!P;
  P.__gcHomeDup = true;
  var mix = P.mix, extra = P.extra;
  P.mix = function(list, U, who, sched){
    var out = mix.apply(this, arguments);
    try {
      out = hideDerived(out);
      if (U === 'company') out = fold(out.filter(companyRow));
      else if (U === 'mine') { if (adminMe()) out = adjustMine(out, who, sched); }
      else if (U !== 'personal') out = fold(out);
    } catch (e) { warn(e); }
    return out;
  };
  P.extra = function(U, who, sched, pidF){
    var n = extra.apply(this, arguments);
    try {
      if (pidF || W._gcSchedJobFilter || arr(W._gcSchedPersonFilter).length) return n;
      if (U === 'company') { var C0 = arr(sched).filter(function(x){ return x && x.scope !== 'personal' && x.deleted !== true; }); n -= C0.filter(personalKind).length + folded(C0.filter(companyRow)); }
      else if (U === 'mine' && adminMe()) {
        var X = {}; projects().forEach(function(p){ if (p.pm === who) X[s(p.id)] = 1; });
        var base = arr(sched).filter(function(F){ return F && (F.assignee === who || F.scope === 'personal' && F.by === who || F.by === who || (F.pid && X[s(F.pid)])); });
        n += adjustMine(base, who, sched).length - base.length;
      }
    } catch (e) { warn(e); }
    return n;
  };
  return true;
}
if (!hookSched()) { try { var n0 = 0, iv = (W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ if (hookSched() || ++n0 > 40) clearInterval(iv); }, 500); } catch (e) {} }

/* the Home card's look (house neutral; no navy) */
try {
  var st = W.document.createElement('style'); st.id = 'gc-homedup-css';
  st.textContent = '.gc-hd-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:2px 0 8px}' +
    '.gc-hd-tg{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:999px;padding:6px 12px;font:700 13px Inter,-apple-system,sans-serif;min-height:36px;cursor:pointer}' +
    '.gc-hd-tg.on{background:#1d4ed8;border-color:#1d4ed8;color:#fff}' +
    '.gc-hd-pick{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:999px;padding:6px 10px;font:700 13px Inter,-apple-system,sans-serif;min-height:36px;max-width:46vw}' +
    '.gc-hd-pick.on{border-color:#1d4ed8;color:#1d4ed8}' +
    '.gc-hd-add{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 2px}.gc-hd-add button{border:1px dashed #94a3b8;background:#f8fafc;color:#0f172a;border-radius:10px;padding:8px 12px;font:700 13px Inter,-apple-system,sans-serif;min-height:40px;cursor:pointer}' +
    '.gc-hd-ro{font:600 12px Inter,sans-serif;color:#64748b;margin:0 0 6px}' +
    '.gc-hd-crew{margin:0 0 10px}.gc-hd-ch{font:800 13px Inter,sans-serif;color:#334155;letter-spacing:.02em;text-transform:uppercase;margin:2px 4px 6px}' +
    '.gc-hd-cr{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:0 0 6px;min-height:52px;cursor:pointer;color:#0f172a}' +
    '.gc-hd-cr .tm{font:800 13px Inter,sans-serif;color:#1d4ed8;min-width:64px}.gc-hd-cr .tx{flex:1;min-width:0;display:flex;flex-direction:column}.gc-hd-cr .tx b{font:700 14px Inter,sans-serif}.gc-hd-cr .tx small{font:600 12px Inter,sans-serif;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.gc-hd-none{font:600 13px Inter,sans-serif;color:#64748b;padding:4px}';
  (W.document.head || W.document.documentElement).appendChild(st);
} catch (e) {}

W._gcHomeDup = { key: key, kind: kind, fold: fold, co: co, hideDerived: hideDerived, folded: folded, personalKind: personalKind, companyRow: companyRow, isKeyDate: isKeyDate,
  personal: personal, adjustMine: adjustMine, crewOnJob: crewOnJob, crewJobs: crewJobs, crewToday: crewToday, crewHtml: crewHtml, me: me, adminMe: adminMe, deskList: deskList, deskCompany: deskCompany, emailOf: emailOf,
  ready: ready, dashItems: dashItems, dashTitle: dashTitle, dashTg: dashTg, dashView: function(v){ if (v) DV.v = v === 'co' ? 'co' : 'me'; return DV.v; } };
/* the 🏠 Dashboard 📅 card waits ("Loading your schedule…") until this script is here: draw it now (once, local) */
try { if (W._gcDashSched && W._gcDashSched.apply) W._gcDashSched.apply(); } catch (e) {}
try { console.log('[GC] 🏢 One row per pre-bid meeting on the company schedule (patch HOMEDUP) — _gcHomeDup.fold(list)'); } catch (e) {}
})(window);
