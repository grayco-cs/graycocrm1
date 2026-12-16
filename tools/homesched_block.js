/*HOMESCHED{*/
/* patch HOMESCHED (owner 12/14, the admin on his iPhone): "I as admin should be able to see full companies daily schedule so all my pms
   my jobs going on etc. My schedule should be dates I need to watch if I have start and end dates in jobs etc … when I click over to
   company I should see everyone and where it says me I should be able to edit that and see all admins and pms same estimators view".
   • 🏢 Company (the admin's Home — the admin app, by role): every ACTUAL WORK item of today / tomorrow, whoever made it or is on it
     (crew / sub days, job start / finish / phase dates, job inspections) — never anyone's appointments, meetings, estimates, pre-bids or
     personal items (owner 12/15: "Seeing another admins or a pms appointment schedule I don't care to see"; mine stay in 👤 Mine) —
     each row labelled with the person (+ the job's PM), and 🏗 Jobs going on today — every open job whose start..end covers today,
     schedule entry or not ("<job> · <PM> · day N of M"). A work entry that runs several days (date … endDateSch — the Desk's Schedule
     form, a schedule read from a file) shows on each day it runs ("day N of M"), not only on its first day: that is why another PM's
     running work was missing (the Home only looked at an entry's start date).
   • 👤 Mine: my items today / tomorrow (patch HOMEDUP's personal list) + 📌 Dates to watch — my jobs' ▶ starts and 🏁 ends in the next
     14 days, ⚠ open jobs past their end date, the bid dates of my leads, inspections on my jobs.
   • The "👤 Me" select: the active admins, PMs, APMs and estimators (by role); one picked = that person's WORK schedule (the work
     assigned to them + the work on their jobs) and their dates to watch — their appointments only when it is me. The pick
     is remembered on this device (localStorage gc_homesched_pick). Read only from the lists already in the page; no timer, no cloud call. */
var HS = { init: false, watch: [], jobs: [], ex: { w: false, j: false }, N: 8, DAYS: 14 };
function hsLsGet(){ try { return localStorage.getItem('gc_homesched_pick') || ''; } catch (e) { return ''; } }
function hsLsSet(v){ try { localStorage.setItem('gc_homesched_pick', v); } catch (e) {} }
function hsRoleText(u){ var r = (u && u.roles) || {}; return low([u && u.role, u && u.profile, u && u.title].map(s).join(' ') + ' ' + Object.keys(r).filter(function(k){ return !!r[k]; }).join(' ')); }
/* 0 admin / owner · 1 PM · 2 APM · 3 estimator · -1 anyone else (by role, never by name) */
function hsRank(u){
  if (!u) return -1; var x = hsRoleText(u);
  if (low(u.payType) === 'owner' || u.isOwner === true || /\b(admin|owner)\b/.test(x)) return 0;
  if (/\bapm\b|assistant p/.test(x)) return 2;
  if (/project manager|\bpm\b/.test(x)) return 1;
  if (/estimat/.test(x)) return 3;
  return -1;
}
function hsPeople(){
  var me = low(myName()), mu = meUser(), mem = low(mu && mu.email), seen = {}, out = [];
  arr(C().users).forEach(function(u){
    var n = s(u && u.name); if (!n || u.active === false || u.deleted || u._seed || seen[low(n)]) return;
    if (low(n) === me || (mem && low(u.email) === mem)) return;
    var r = hsRank(u); if (r < 0) return;
    seen[low(n)] = 1; out.push({ n: n, r: s(u.role), k: r });
  });
  return out.sort(function(a, b){ return (a.k - b.k) || (a.n < b.n ? -1 : 1); });
}
/* the toggle / the select → the view: 'co' · 'me' · 'p:<name>'; "Mine" = the person picked (remembered) */
function hsView(v){
  v = s(v);
  if (v === 'co' || v === 'all') return 'co';
  if (v === 'mine') return hsPick();
  if (v === 'me' || /^p:/.test(v)) { hsLsSet(v); return v; }
  return 'me';
}
function hsPick(){ var v = hsLsGet(); if (/^p:/.test(v) && hsPeople().some(function(p){ return 'p:' + p.n === v; })) return v; return 'me'; }
function hsFirst(){ if (HS.init) return; try { if (!hsPeople().length) return; } catch (e) { return; } HS.init = true; try { if (HDV.v === 'me') { var p = hsPick(); if (p !== 'me') HDV.v = p; } else if (HDV.v === 'all') HDV.v = 'co'; } catch (e) { warn(e); } }
function hsSame(v, name, email){ var t = low(typeof v === 'object' && v ? (v.name || v.email) : v); return !!t && ((!!name && t === low(name)) || (!!email && t === low(email))); }
function hsPmOf(p){ var v = p && p.pm; return s(typeof v === 'object' && v ? v.name : v); }
function hsJobsOf(name, email){
  return arr(C().projects).filter(function(p){
    if (!openJob(p) || !coJob(p)) return false;
    return [p.pm, p.apm, p.assistantPm, p.super, p.superintendent, p.superName, p.fieldSuper, p.foreman, p.estimator].some(function(v){ return hsSame(v, name, email); });
  });
}
function hsDays(a, b){ return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function hsShort(d){ try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (e) { return d; } }
/* 🏗 the open jobs whose start..end covers today */
function hsActiveJobs(t){
  var out = [];
  arr(C().projects).forEach(function(p){
    if (!openJob(p) || !coJob(p)) return;
    var sd = ymd(p.startDate || p.start), ed = ymd(p.endDate || p.end || p.completionDate || p.finishDate);
    if (!sd || sd > t) return;
    if (ed ? ed < t : !/progress|active|underway|started|construction|in work/i.test(s(p.status))) return;
    var n = hsDays(sd, t) + 1, m = ed ? hsDays(sd, ed) + 1 : 0, pm = hsPmOf(p);
    out.push({ hsRow: 'job', virtual: true, id: 'hsjob:' + s(p.id), pid: s(p.id), date: t, pm: pm, title: '🏗 ' + (s(p.name) || 'Job'),
      sub: [pm || 'No PM', m ? 'day ' + n + ' of ' + m : 'day ' + n].join(' · '), tm: ed && ed === t ? 'Ends today' : 'Today' });
  });
  return out.sort(function(a, b){ return low(a.pm) < low(b.pm) ? -1 : low(a.pm) > low(b.pm) ? 1 : low(a.title) < low(b.title) ? -1 : 1; });
}
/* the work items of a..b (everyone's, or one person's: assigned to them or on their jobs) — a several-day entry on each day it runs */
function hsNamed(x, name, email){ var P = people(x); return (!!name && P.indexOf(low(name)) >= 0) || (!!email && (P.indexOf(low(email)) >= 0 || low(x.assigneeEmail) === low(email))); }
function hsWork(a0, b0, name){
  var H = W._gcHomeDup, em = name ? (H && H.emailOf ? H.emailOf(name) : '') : '', J = {}, out = [];
  if (name) hsJobsOf(name, em).forEach(function(p){ J[s(p.id)] = 1; });
  sched().forEach(function(x){
    if (!x || x.virtual || isPersonal(x)) return;
    if (H && H.companyRow ? !H.companyRow(x) : /appoint|meeting|estimate/i.test(s(x.type))) return;   /* work only — no appointments, meetings, pre-bids */
    var a = dayOf(x); if (!a) return;
    var e = ymd(x.endDateSch || x.endDate || x.end); if (!e || e < a || x.groupId) e = a;
    if (e < a0 || a > b0) return;
    if (name && !(J[s(x.pid || x.projectId || x.jobId)] || hsNamed(x, name, em))) return;
    var d = a < a0 ? a0 : a;
    out.push(e > a ? Object.assign({}, x, { date: d, _hsSpan: 'day ' + (hsDays(a, d) + 1) + ' of ' + (hsDays(a, e) + 1) }) : x);
  });
  try { if (typeof W._gcAppSchedOk === 'function') out = out.filter(W._gcAppSchedOk); } catch (e) {}
  try { if (H && H.fold) out = H.fold(out); } catch (e) { warn(e); }
  return out;
}
/* 🏢 the company's rows, each labelled with the person (+ the job's PM) */
function hsCompany(L){
  return arr(L).map(function(x){
    if (!x || x.virtual) return x;
    var p = proj(x.pid), pm = hsPmOf(p), who = s(x.vendor || x.sub || x.subName || x.assignee || x.who || x.schedFor), parts = [who];
    if (x._hsSpan) parts.push(x._hsSpan);
    if (pm && low(pm) !== low(who)) parts.push('PM ' + pm);
    var lbl = parts.filter(Boolean).join(' · ');
    return lbl ? Object.assign({}, x, { _hsWho: lbl }) : x;
  });
}
/* 📌 one person's dates to watch: job starts / ends (next 14 days), open jobs past their end date, bid dates, inspections */
var HS_BID_T = /bid due|bids? due|pre-?bid|site walk|job walk|questions?|rfis?|sealed|bid bond/i;
function hsWatch(name, email, t, shown, others){
  var H = W._gcHomeDup, end = addDays(t, HS.DAYS), out = [], have = {}, bk = {};
  arr(shown).forEach(function(x){ have[s(x && x.id)] = 1;
    var pid = s(x && (x.pid || x.projectId)), d = dayOf(x || {}), tt = s(x && x.title);
    if (pid && d) { if (x._autoBookend === 'start' || /\bstart/i.test(tt)) bk[pid + '|s|' + d] = 1; if (x._autoBookend === 'finish' || /finish|\bend\b|complet/i.test(tt)) bk[pid + '|e|' + d] = 1; } });
  hsJobsOf(name, email).forEach(function(p){
    var id = s(p.id), nm = s(p.name) || 'Job', pm = hsPmOf(p), sd = ymd(p.startDate || p.start), ed = ymd(p.endDate || p.end || p.completionDate || p.finishDate);
    if (sd && sd >= t && sd <= end && !bk[id + '|s|' + sd]) out.push({ hsRow: 'watch', virtual: true, id: 'hsw:s:' + id, pid: id, date: sd, lbl: '▶ Starts', cls: 'st', title: nm, sub: [pm ? 'PM ' + pm : '', s(p.address)].filter(Boolean).join(' · ') });
    if (ed && ed >= t && ed <= end && !bk[id + '|e|' + ed]) out.push({ hsRow: 'watch', virtual: true, id: 'hsw:e:' + id, pid: id, date: ed, lbl: '🏁 Ends', cls: 'en', title: nm, sub: [pm ? 'PM ' + pm : '', sd ? 'started ' + hsShort(sd) : ''].filter(Boolean).join(' · ') });
    if (ed && ed < t) { var n = hsDays(ed, t); out.push({ hsRow: 'watch', virtual: true, od: true, id: 'hsw:o:' + id, pid: id, date: ed, lbl: '⚠ past end date', cls: 'od', title: nm, sub: 'ended ' + hsShort(ed) + ' · ' + n + ' day' + (n === 1 ? '' : 's') + ' ago' + (pm ? ' · PM ' + pm : '') }); }
  });
  try {
    if (H && H.personal) arr(H.personal(sched(), name, email, t, end)).forEach(function(x){
      if (!x || have[s(x.id)] || x._autoBookend) return;
      var tt = s(x.title) + ' ' + s(x.type) + ' ' + s(x.apptKind), p = proj(x.pid);
      var ins = !x.virtual && (/inspect/i.test(tt) || !!s(x.insId)), bid = x.virtual && (s(x.bidKind) || HS_BID_T.test(tt));
      if (!ins && !bid) return;
      if (others && (ins ? !s(x.pid) : (s(x.bidKind) === 'prebid' || /pre-?bid|site walk|job walk/i.test(tt)))) return;   /* someone else's: no meetings / site walks, no inspection appointments without a job */
      out.push({ hsRow: 'watch', virtual: true, id: 'hsw:x:' + s(x.id), src: s(x.id), pid: s(x.pid), leadId: s(x.leadId), date: dayOf(x), time: s(x.time),
        lbl: ins ? '🔍 Inspection' : (s(x.bidKind) === 'biddue' || /bid due/i.test(tt) ? '⏰ Bid due' : '📋 Bid date'), cls: ins ? 'in' : 'bd',
        title: s(x.title).replace(/^[^\w(]+\s*/, '').replace(/^bids? due\s*[:—-]\s*/i, '') || 'Bid', sub: [p ? s(p.name) : '', s(x.address)].filter(Boolean).join(' · ') });
    });
  } catch (e) { warn(e); }
  var seen = {};
  out = out.filter(function(x){ var k2 = x.hsRow === 'watch' && /^(in|bd)$/.test(x.cls) ? x.lbl + '|' + x.date + '|' + low(x.title) : '';   /* a bid date from two lists (bid dates + the owners' pre-bid list): once */
    if (!x.date || seen[x.id] || (k2 && seen[k2])) return false; seen[x.id] = 1; if (k2) seen[k2] = 1; return true; });
  return out.sort(function(a, b){ if (!!a.od !== !!b.od) return a.od ? -1 : 1; return a.date < b.date ? -1 : a.date > b.date ? 1 : tmin(a.time) - tmin(b.time); });
}
function hsRow(x){
  var act = x.pid ? 'data-pmf-a="bidev" data-pid="' + esc(x.pid) + '" data-lead=""' : x.leadId ? 'data-pmf-a="bidev" data-pid="" data-lead="' + esc(x.leadId) + '"' : 'data-pmf-a="item"';
  var tm = x.hsRow === 'job' ? s(x.tm) : (x.od ? hsShort(x.date) : twDay(x.date)) + (x.time ? ' ' + t12(x.time) : '');
  var lbl = x.lbl ? '<span class="gc-hs-l ' + esc(x.cls) + '">' + esc(x.lbl) + '</span> ' : '';
  return '<button type="button" class="gc-pmf-it gc-hs-it" data-hs="' + esc(x.hsRow) + '" ' + act + ' data-id="' + esc(x.src || x.id) + '"><span class="tm">' + esc(tm) + '</span>' +
    '<span class="tx"><b>' + lbl + esc(x.title) + '</b><small>' + esc(x.sub) + '</small></span><span class="go">›</span></button>';
}
function hsList(k){
  var L = k === 'j' ? HS.jobs : HS.watch, ex = HS.ex[k], V = ex ? L : L.slice(0, HS.N);
  return '<div class="gc-hs-list" data-hs-list="' + k + '">' + V.map(hsRow).join('') + (!ex && L.length > HS.N ? '<button type="button" class="gc-pmf-more" data-hs-more="' + k + '">Show all ' + L.length + ' ›</button>' : '') + '</div>';
}
function hsSecs(v){
  var t = today(), h = '';
  HS.jobs = []; HS.watch = [];
  if (v === 'co') {
    HS.jobs = hsActiveJobs(t);
    h += '<div class="gc-hs-sec" data-hs-sec="jobs"><div class="gc-pmf-dh2 gc-hs-dh">🏗 Jobs going on today (' + HS.jobs.length + ')</div>' + (HS.jobs.length ? hsList('j') : '<div class="fh-empty gc-hs-none">No open job has today between its start and end dates.</div>') + '</div>';
  } else {
    var nm = v === 'me' ? myName() : v.slice(2), u = v === 'me' ? meUser() : null, H = W._gcHomeDup;
    var em = v === 'me' ? low(u && u.email) : (H && H.emailOf ? H.emailOf(nm) : '');
    HS.watch = hsWatch(nm, em, t, TW.mine, v !== 'me');
    h += '<div class="gc-hs-sec" data-hs-sec="watch"><div class="gc-pmf-dh2 gc-hs-dh">📌 Dates to watch · next ' + HS.DAYS + ' days (' + HS.watch.length + ')</div>' + (HS.watch.length ? hsList('w') : '<div class="fh-empty gc-hs-none">No job starts, ends, bid dates or inspections in the next ' + HS.DAYS + ' days.</div>') + '</div>';
  }
  return h;
}
/* patch APPTSCHED (owner 12/16: "if I look at the PM's personal schedule I should see it"): a picked person's appointments
   (estimates, site visits, first appointments — the rows that name them) join their work; never on 🏢 Company */
function hsAppts(name, L){
  var H = W._gcHomeDup, t = today(), b = addDays(t, TW_DAYS - 1), em = H && H.emailOf ? H.emailOf(name) : '', have = {}, A = W._gcApptSched;
  if (!H || !H.personal) return L;
  arr(L).forEach(function(x){ have[s(x && x.id)] = 1; });
  var add = arr(H.personal(sched(), name, em, t, b)).filter(function(x){ return x && !x.virtual && !have[s(x.id)] && x.deleted !== true && !isPersonal(x) && (A && A.isAppt ? A.isAppt(x) : /appoint|estimate|site visit/i.test(s(x.type) + ' ' + s(x.apptKind))); });
  try { if (typeof W._gcAppSchedOk === 'function') add = add.filter(W._gcAppSchedOk); } catch (e) {}
  return add.length ? hdSort(arr(L).concat(add)) : L;
}
function hsCard(){
  hsFirst();
  var v = HDV.v; if (v === 'all') v = HDV.v = 'co';
  if (v !== 'me') TW.mine = hsCompany(TW.mine);
  else { try { var hv = {}, t0 = today(); TW.mine.forEach(function(x){ hv[s(x && x.id)] = 1; });   /* my own work that started earlier and runs today */
    var sp = hsCompany(hsWork(t0, addDays(t0, TW_DAYS - 1), myName()).filter(function(x){ return x._hsSpan && !hv[s(x.id)] && hsNamed(x, myName(), low((meUser() || {}).email)); }));
    if (sp.length) TW.mine = hdSort(TW.mine.concat(sp)); } catch (e) { warn(e); } }
  if (/^p:/.test(v)) { try { TW.mine = hsAppts(v.slice(2), TW.mine); } catch (e) { warn(e); } }   /* patch APPTSCHED */
  var L = TW.mine, nm = /^p:/.test(v) ? v.slice(2) : '', P = hsPeople();
  var title = v === 'me' ? '👤 My schedule' : v === 'co' ? '🏢 Company schedule' : '👤 ' + nm + '\u2019s schedule';   /* patch APPTSCHED: with their appointments */
  var opts = (v === 'co' ? '<option value="co" selected>👥 Everyone</option>' : '') + '<option value="me"' + (v === 'me' ? ' selected' : '') + '>👤 Me</option>' +
    P.map(function(p){ return '<option value="p:' + esc(p.n) + '"' + (v === 'p:' + p.n ? ' selected' : '') + '>' + esc(p.n) + (p.r ? ' · ' + esc(p.r) : '') + '</option>'; }).join('');
  var mine = v !== 'co';
  var bar = '<div class="gc-hd-bar"><button type="button" class="gc-hd-tg' + (mine ? ' on' : '') + '" data-hd-v="mine" aria-pressed="' + mine + '">👤 Mine</button>' +
    '<button type="button" class="gc-hd-tg' + (!mine ? ' on' : '') + '" data-hd-v="co" aria-pressed="' + !mine + '">🏢 Company</button>' +
    '<select class="gc-hd-pick' + (nm ? ' on' : '') + '" data-hd-pick aria-label="Whose schedule">' + opts + '</select></div>';
  var add = v === 'me' ? hdAddBtns() : '';
  var empty = v === 'co' ? 'No job work on the company schedule today or tomorrow.' : (nm ? esc(nm) + ' has nothing on the schedule' : 'Nothing on your schedule') + ' today or tomorrow.';
  var body = L.length ? secBody('mine') : '<div class="fh-empty gc-pmf-none">' + empty + ' <button type="button" class="gc-pmf-lnk" data-pmf-a="schedw" data-v="' + (v === 'me' ? 'mine' : 'all') + '">Open the schedule ›</button></div>';
  var secs = ''; try { secs = hsSecs(v); } catch (e) { warn(e); }
  return '<div class="gc-pmf-tw" data-tw="mine" data-hd-view="' + esc(v) + '"><div class="fh-sec"><span>' + title + ' (' + L.length + ')</span><button type="button" data-pmf-a="schedw" data-v="' + (v === 'me' ? 'mine' : 'all') + '">Full schedule ›</button></div>' +
    bar + (nm ? '<div class="gc-hd-ro">Viewing ' + esc(nm) + '\u2019s schedule (their appointments, their work and the work on their jobs) — ✏️ where you may change a row.</div>' : v === 'co' ? '<div class="gc-hd-ro">Everyone\u2019s work — crews, subs, job dates. Appointments stay on each person\u2019s own schedule.</div>' : '') + add + body + secs + '</div>';
}
if (!W.__gcHsWired) { W.__gcHsWired = 1;
  D.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-hs-more]') : null; if (!b || !b.closest('#_gcJobPick')) return;
    e.preventDefault(); e.stopPropagation();
    var k = b.getAttribute('data-hs-more'); HS.ex[k] = true;
    var box = b.closest('[data-hs-list]'); if (!box) return; var tmp = D.createElement('div'); tmp.innerHTML = hsList(k); box.replaceWith(tmp.firstChild);
  }, true);
}
try {
  if (!D.getElementById('gc-homesched-css')) { var hsSt = D.createElement('style'); hsSt.id = 'gc-homesched-css';
    hsSt.textContent = '.gc-hs-sec{margin:8px 0 2px}.gc-hs-dh{font:800 12px Inter,-apple-system,sans-serif;color:#475569;letter-spacing:.04em;text-transform:uppercase;margin:12px 4px 6px}.gc-hs-l{display:inline-block;font:800 11px Inter,-apple-system,sans-serif;border-radius:6px;padding:1px 6px;margin-right:2px;vertical-align:1px;background:#f1f5f9;color:#334155}' +
      '.gc-hs-l.st{background:#dcfce7;color:#166534}.gc-hs-l.en{background:#ccfbf1;color:#115e59}.gc-hs-l.od{background:#fef3c7;color:#92400e}.gc-hs-l.in{background:#f3e8ff;color:#6b21a8}.gc-hs-l.bd{background:#ffedd5;color:#9a3412}' +
      '.gc-hs-it .tx small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.gc-pmf-tw[data-hd-view="co"] .gc-pmf-itj .tx small,.gc-pmf-tw[data-hd-view^="p:"] .gc-pmf-itj .tx small{white-space:normal;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}';   /* the person + PM label is read in full on a phone */
    (D.head || D.documentElement).appendChild(hsSt); }
} catch (e) {}
/*}HOMESCHED*/
