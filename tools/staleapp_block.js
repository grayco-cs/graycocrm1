/* patch STALEAPP (owner 12/8 9:25 PM, iPhone home-screen app: "Lagging bad here and how do I turn off drive mode").
   1. An old copy updates itself within one open / resume: on load, pageshow, visibilitychange (visible) and online — events only,
      no timer — /version.txt (no-store) is compared with this build (BOOTWATCH does the update: "Updating…" strip, a cache-busting
      reload once per live build); the service worker is asked to look for a new version of itself; ?gcv= (the cache-busting
      mark) is taken off the address; the service worker's "which build are you?" (gcBuildQ) is answered, so it can reload an old
      page left in the background on an iPhone (pages from before this patch cannot answer).
   2. 🚗 Drive mode is OFF by default for everyone and per person (saved in the cloud, gc_kv "gc_drive_prefs_<e-mail>", so it follows
      the person to every device; this phone keeps a copy). Switched on in 📅 My Schedule (top of the day), off with ✕ Hide on its
      heading or ☰ More → ⚙ Settings. Off: Home keeps ☑ To-dos and 🧲 Leads as two small rows (✅ Approvals is in the bottom bar).
   3. 🗺 Route: today · the rest of this week · next Monday (Sat / Sun only when something is on them or "+ weekend"). Each day:
      my own appointments (fixed times, ticked), my own active jobs suggested with a reason, ＋ Add a stop; the ticked stops in order
      (appointments by time, the rest slotted in by distance, nearest-neighbour on the jobs' stored map points — no routing service);
      🧭 Start route opens Apple Maps (iPhone) or Google Maps with every stop; "Move to ▸" another day; "📅 Add to schedule" puts a
      stop on the schedule through My Schedule's own add (the normal rules), once. Nothing goes to customers or crew.
   Next stop / Call: only the person's own stops (My Schedule's own rule) and their plan — never another person's appointment, never
   a stop that has already passed. _gcDriveMode.state() */
(function(){
'use strict';
var W = window, D = document;
if (W._gcDriveMode) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var NF = W.__GC_NATIVE_FETCH__ || W.fetch;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function warn(e){ try { console.warn('[GC STALEAPP]', e && e.message || e); } catch (x) {} }
var S = { checks: 0, upd: 0, swUpd: 0, saves: 0, loads: 0, homes: 0, routes: 0, maps: [], last: '' };

/* ═════ 1. the build: an old copy updates itself when it is opened or comes back to the front ═════ */
try {
  var q = W.location.search || '';
  if (/[?&]gcv=/.test(q) && W.history && W.history.replaceState) {
    var nq = q.replace(/([?&])gcv=[^&]*(&|$)/, function(m, a, b){ return b ? a : ''; }).replace(/[?&]$/, '');
    W.history.replaceState(W.history.state, '', W.location.pathname + nq + W.location.hash);
  }
} catch (e) {}
var lastLook = 0, lastSw = 0;
function look(why){
  var t = Date.now(); if (t - lastLook < 5000) return; lastLook = t; S.checks++; S.last = why;
  try { var BW = W._gcBootWatch; if (BW && typeof BW.check === 'function') BW.check(true); } catch (e) { warn(e); }
  /* the service worker: a new version of itself (an 8 KB file, no-cache), at most every 30 min */
  if (t - lastSw > 30 * 60e3) { lastSw = t; try { var N = W.navigator; if (N.serviceWorker && N.serviceWorker.getRegistration) N.serviceWorker.getRegistration('/').then(function(r){ if (r && r.update) { S.swUpd++; return r.update(); } }).catch(function(){}); } catch (e) {} }
}
try {
  D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') look('visible'); });
  W.addEventListener('pageshow', function(e){ if (e && e.persisted) look('pageshow'); });
  W.addEventListener('online', function(){ look('online'); });
  W.addEventListener('focus', function(){ if (D.visibilityState === 'visible') look('focus'); });
} catch (e) {}
/* the service worker asks every open page "which build are you?" after it updated itself */
try {
  var SWC = W.navigator.serviceWorker;
  if (SWC) {
    SWC.addEventListener('message', function(e){ var d = e && e.data || {}; if (d.gcBuildQ) { try { (e.source || SWC.controller).postMessage({ gcBuildA: s(W.__GC_BUILD_ID__), visible: D.visibilityState }); } catch (x) {} } });
    if (SWC.startMessages) SWC.startMessages();
  }
} catch (e) {}

/* ═════ 2. who, the data ═════ */
function C(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var e = myEmail(); return arr(C().users).filter(function(u){ return low(u.email) === e; })[0] || W._gcMeNow || {}; }
function myName(){ return s(me().name); }
function phone(){ var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
function proj(pid){ pid = s(pid); return pid ? arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function leadsAll(){ var l = arr(W.__gcLeadsLive); if (!l.length) l = arr(C().leads); return l; }
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function today(){ return ymd(new Date()); }
function addDays(a, n){ var p = a.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n); return ymd(d); }
function dow(a){ var p = a.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); }
var DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function dayLbl(a, t0){ return a === t0 ? 'Today' : DN[dow(a)]; }
function dayOfX(x){ var v = s(x && (x.date || x.start || x.startDate)); var t = /^\d{4}-\d\d-\d\d/.test(v) ? 0 : Date.parse(v); return t ? ymd(new Date(t)) : v.slice(0, 10); }
function tmin(t){ var m = /(\d{1,2})(?::(\d\d))?\s*([ap])?/i.exec(s(t)); if (!m) return -1; var h = +m[1] % 12, mi = +(m[2] || 0); if (m[3] && /p/i.test(m[3])) h += 12; else if (!m[3]) h = +m[1] === 12 ? 12 : +m[1]; return h * 60 + mi; }
function nowMin(){ var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
var PASSED = 30;   /* an appointment is "passed" 30 min after its time */
function ll(o){
  if (!o) return null;
  var n = function(a, b){ a = +a; b = +b; return isFinite(a) && isFinite(b) && a && b && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null; };
  return n(o.geoLat, o.geoLng) || n(o.lat, o.lng) || n(o.lat, o.lon) || n(o.latitude, o.longitude) || (o.geo && n(o.geo.lat, o.geo.lng)) || null;
}
function miles(a, b){ var R = 3958.8, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLn = (b.lng - a.lng) * r, x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLn / 2) * Math.sin(dLn / 2); return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
function addrOf(p){ return s(p && (p.address || p.jobAddress || p.propertyAddress)); }
function doneJob(p){ return !p || p.deleted || p.archived || /complete|closed|cancel|lost|dead|archiv|warranty|paid in full/i.test(s(p.status || p.stage)); }
function sameName(a, b){ var x = low(a).replace(/[^a-z]/g, ''), y = low(b).replace(/[^a-z]/g, ''); return !!x && x === y; }

/* my own appointments on a day — My Schedule's own rule (PMFIELD: mine(a, b, false) = the items I am the assignee / crew of) */
function myItems(a){
  var ids = null;
  try { var F = W._gcPmField; if (F && typeof F.mine === 'function') ids = F.mine(a, a, false); } catch (e) { warn(e); }
  var L = arr(C().schedule), out = [];
  if (ids) { var want = {}; ids.forEach(function(i){ want[s(i)] = 1; }); out = L.filter(function(x){ return want[s(x.id)]; }); }
  else { var nm = myName(), em = myEmail(); out = L.filter(function(x){ return dayOfX(x) === a && ((nm && (sameName(x.assignee, nm) || arr(x.crew).some(function(c){ return sameName(c.name || c, nm); }))) || (em && low(x.assigneeEmail) === em)); }); }
  return out.filter(function(x){ return dayOfX(x) === a && !x.done && x.deleted !== true && !/cancel/i.test(s(x.status)) && !/^(off|pto|sick|timeoff|time off)$/i.test(s(x.type)); });
}
/* my own active jobs: PM / APM / super / crew on the job, by name or e-mail */
function myJobs(){
  var nm = myName(), em = myEmail();
  return arr(C().projects).filter(function(p){
    if (doneJob(p)) return false;
    if (!/active|progress|underway|started|production|scheduled/i.test(s(p.status || 'active'))) return false;
    var who = [p.pm, p.projectManager, p.apm, p.superintendent, p.super].concat(arr(p.crew).map(function(c){ return c.name; })).concat(Array.isArray(p.crew) ? p.crew.filter(function(c){ return typeof c === 'string'; }) : []);
    return (nm && who.some(function(v){ return sameName(v, nm); })) || (em && [p.pmEmail, p.apmEmail, p.superEmail].map(low).indexOf(em) >= 0);
  });
}
function lastVisit(pid, before){ var mx = ''; arr(C().schedule).forEach(function(x){ if (s(x.pid) === pid && !x.deleted) { var d = dayOfX(x); if (d < before && d > mx) mx = d; } }); return mx; }
function daysBetween(a, b){ var p = a.split('-'), q = b.split('-'); return Math.round((new Date(+q[0], +q[1] - 1, +q[2]) - new Date(+p[0], +p[1] - 1, +p[2])) / 864e5); }
function jobWhy(p, day){
  var pid = s(p.id), due = 0, bits = [];
  var insp = [p.inspectionDate, p.nextInspection, p.inspectionDue].map(function(v){ return s(v).slice(0, 10); });
  if (insp.indexOf(day) >= 0) { due = 3; bits.push('Inspection due'); }
  else if (arr(C().inspections || W._gcInspections).some(function(i){ return s(i.pid) === pid && s(i.date || i.due).slice(0, 10) === day && !/pass|done|complete/i.test(s(i.status || i.result)); })) { due = 3; bits.push('Inspection due'); }
  var punch = arr(p.punch || p.punchList).filter(function(x){ return !x.done && !x.completed && !/done|complete|closed/i.test(s(x.status)); }).length || (+p.punchOpen || 0);
  if (punch) { due = Math.max(due, 2); bits.push('Punch open' + (punch > 1 ? ' (' + punch + ')' : '')); }
  var lv = lastVisit(pid, day), n = lv ? daysBetween(lv, day) : -1;
  if (!bits.length) bits.push('Active' + (n >= 0 ? ' — last visit ' + (n === 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago') : ''));
  return { why: bits.join(' · '), due: due, gap: n < 0 ? 999 : n };
}

/* ═════ 3. the person's own settings: Drive mode on / off and the planned days (cloud + this phone) ═════ */
var KEYP = 'gc_drive_prefs_', LOCAL = 'gc_drive_prefs_v1:';
var PR = { email: '', doc: null, cloudAt: 0, busy: false, saveT: null };
function blank(){ return { v: 1, drive: false, days: {}, at: '' }; }
function keyOf(em){ return KEYP + em.replace(/[^a-z0-9]+/g, '_'); }
function prune(doc){ var t = today(); Object.keys(doc.days || {}).forEach(function(d){ if (d < t) delete doc.days[d]; }); return doc; }   /* past days drop off; today and later stay */
function prefs(){
  var em = myEmail();
  if (PR.email !== em || !PR.doc) { PR.email = em; PR.doc = null; var raw = em ? lsGet(LOCAL + em) : null; try { PR.doc = raw ? JSON.parse(raw) : null; } catch (e) { PR.doc = null; } if (!PR.doc || typeof PR.doc !== 'object') PR.doc = blank(); if (!PR.doc.days) PR.doc.days = {}; prune(PR.doc); if (em) cloudLoad(); }
  return PR.doc;
}
function creds(){ return { u: s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: s(lsGet('grayco_sb_key')) }; }
function cloudLoad(force){
  var em = PR.email, c = creds(); if (!em || !c.k || PR.busy || (!force && Date.now() - PR.cloudAt < 10 * 60e3)) return;
  PR.busy = true; PR.cloudAt = Date.now(); S.loads++;
  NF.call(W, c.u + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(keyOf(em)), { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){
      PR.busy = false; if (PR.email !== em) return;
      var v = rows && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      if (!v || typeof v !== 'object' || !(s(v.at) > s(PR.doc && PR.doc.at))) return;
      if (!v.days) v.days = {}; PR.doc = prune(v); lsSet(LOCAL + em, JSON.stringify(PR.doc)); repaint();
    }, function(){ PR.busy = false; });
}
function save(){
  var em = PR.email, doc = PR.doc; if (!em || !doc) return;
  doc.at = new Date().toISOString(); prune(doc); lsSet(LOCAL + em, JSON.stringify(doc)); S.saves++;
  if (PR.saveT) return;
  PR.saveT = later(function(){
    PR.saveT = null; var c = creds(); if (!c.k || PR.email !== em) return;
    NF.call(W, c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: keyOf(em), value: JSON.stringify(PR.doc), updated_at: new Date().toISOString() }) }).catch(function(){});
  }, 700);
}
try { D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible' && PR.email) cloudLoad(); }); } catch (e) {}
function driveOn(){ return myEmail() ? prefs().drive === true : false; }
function setDrive(v){ var p = prefs(); p.drive = !!v; save(); repaint(); return p.drive; }
function repaint(){
  try { if (W._gcFieldSimple && W._gcFieldSimple.paint) W._gcFieldSimple.paint(); } catch (e) { warn(e); }
  paintSchedSw(); paintMore();
  var o = D.getElementById('gc-route'); if (o) drawRoute(o);
}

/* ═════ 4. the stops of a day ═════ */
function stopOfItem(x){ var p = proj(x.pid), m = tmin(x.time || x.startTime), g = ll(x) || ll(p); return { k: 'a:' + s(x.id), kind: 'appt', id: s(x.id), pid: s(x.pid), label: s(x.title) || s(p && (p.name || p.client)) || 'Appointment', sub: s(p && (p.client || p.name)), addr: s(x.address) || addrOf(p), time: s(x.time || x.startTime), m: m, lat: g ? g.lat : null, lng: g ? g.lng : null, on: true, sched: s(x.id) }; }
function stopOfJob(p, day){ var w = jobWhy(p, day), g = ll(p); return { k: 'j:' + s(p.id), kind: 'job', pid: s(p.id), label: s(p.name || p.client) || 'Job', sub: s(p.client), addr: addrOf(p), why: w.why, due: w.due, gap: w.gap, lat: g ? g.lat : null, lng: g ? g.lng : null, on: false }; }
function plan(day){ var p = prefs(); return p.days[day] || null; }
/* the day as shown: the saved plan (if the person touched the day) + today's appointments + the suggestions (unticked) */
function stopsOf(day, noSug){
  var pl = plan(day), saved = pl ? arr(pl.stops) : [], byK = {}, out = [];
  saved.forEach(function(x){ byK[x.k] = x; });
  myItems(day).forEach(function(x){ var st = stopOfItem(x), sv = byK[st.k]; if (sv) { st.on = sv.on !== false; } out.push(st); delete byK[st.k]; });
  saved.forEach(function(x){ if (byK[x.k] && x.kind !== 'appt' && !x.gone) { var p = x.pid ? proj(x.pid) : null, g = ll(x) || ll(p); var c = Object.assign({}, x, { lat: g ? g.lat : null, lng: g ? g.lng : null }); if (p && c.kind === 'job') c.why = jobWhy(p, day).why; out.push(c); delete byK[x.k]; } });
  var have = {}; out.forEach(function(x){ have[x.k] = 1; if (x.pid) have['j:' + x.pid] = 1; });
  if (noSug) return out;   /* the route alone (Next stop, the tile): the suggestions are not needed */
  var gone = {}; saved.forEach(function(x){ if (x.gone) gone[x.k] = 1; });
  myJobs().map(function(p){ return stopOfJob(p, day); }).filter(function(x){ return !have[x.k] && !gone[x.k]; })
    .sort(function(a, b){ return (b.due - a.due) || (b.gap - a.gap) || (a.label < b.label ? -1 : 1); }).slice(0, 12).forEach(function(x){ out.push(x); });
  return out;
}
/* the order: appointments (fixed times) keep their time order; the other ticked stops are slotted in by distance (cheapest
   insertion, nearest-neighbour first); a stop with no map point keeps the order it was added in, after the rest */
function order(list, start){
  var on = list.filter(function(x){ return x.on; });
  var fixed = on.filter(function(x){ return x.kind === 'appt'; }).sort(function(a, b){ return (a.m < 0 ? 1e4 : a.m) - (b.m < 0 ? 1e4 : b.m); });
  var flex = on.filter(function(x){ return x.kind !== 'appt'; }), withLL = flex.filter(function(x){ return x.lat != null; }), noLL = flex.filter(function(x){ return x.lat == null; });
  var seq = fixed.slice(), S0 = start && start.lat != null ? start : null;
  var pt = function(i){ for (var j = i; j >= 0; j--) if (seq[j] && seq[j].lat != null) return seq[j]; return S0; };
  var nxt = function(i){ for (var j = i; j < seq.length; j++) if (seq[j].lat != null) return seq[j]; return null; };
  /* the greedy order the flexible stops are placed in: nearest to the start first */
  var from = S0 || pt(seq.length - 1) || withLL[0] || null, left = withLL.slice(), greedy = [];
  while (left.length) { var bi = 0, bd = 1e12; for (var i = 0; i < left.length; i++) { var d = from ? miles(from, left[i]) : i; if (d < bd) { bd = d; bi = i; } } from = left[bi]; greedy.push(left.splice(bi, 1)[0]); }
  greedy.forEach(function(f){
    var best = seq.length, cost = 1e12;
    for (var i = 0; i <= seq.length; i++) {
      var a = pt(i - 1), b = nxt(i);
      var c = (a ? miles(a, f) : 0) + (b ? miles(f, b) - (a ? miles(a, b) : 0) : 0);
      if (!a && !b) c = 0;
      if (c < cost - 1e-9) { cost = c; best = i; }
    }
    seq.splice(best, 0, f);
  });
  return seq.concat(noLL);
}
/* the stops still ahead today (appointments 30 min past their time are passed; a stop before a passed one is behind) */
function ahead(seq, day){
  if (day !== today()) return seq.slice();
  var nm = nowMin(), last = -1;
  seq.forEach(function(x, i){ if (x.kind === 'appt' && x.m >= 0 && x.m + PASSED < nm) last = i; });
  return seq.slice(last + 1).filter(function(x){ return !(x.kind === 'appt' && x.m >= 0 && x.m + PASSED < nm); });
}
var GEO = { me: null, day: '' };
/* the route of a day, kept until the schedule / the jobs / my plan / the minute change (Home is painted often: lag) */
var IDS = new WeakMap(), IDN = 0, RM = { k: '', v: null };
function oid(x){ if (!x || typeof x !== 'object') return String(x); var n = IDS.get(x); if (!n) { n = ++IDN; IDS.set(x, n); } return n; }
function routeOf(day){
  var c = C(), k = [day, oid(c.schedule), arr(c.schedule).length, oid(c.projects), arr(c.projects).length, PR.doc && PR.doc.at, PR.email, Math.floor(Date.now() / 60000), GEO.day, GEO.me && GEO.me.lat].join('|');
  if (RM.k === k) return RM.v;
  var v = order(stopsOf(day, true), GEO.day === day ? GEO.me : null); RM = { k: k, v: v }; return v;
}
/* 🧭 Next stop: the first of my own stops still ahead today — the plan, else my own appointments; never another person's, never a passed one */
function next(){
  if (!myEmail()) return null;
  var t = today(), A = ahead(routeOf(t), t)[0];
  if (!A) return null;
  var p = A.pid ? proj(A.pid) : null;
  var x = A.kind === 'appt' ? (arr(C().schedule).filter(function(y){ return s(y.id) === A.id; })[0] || {}) : { time: '', title: A.label, address: A.addr };
  return { x: x, m: A.m, p: p, stop: A };
}

/* ═════ 5. the maps link: Apple Maps on an iPhone / iPad, Google Maps elsewhere; long routes in legs ═════ */
function isApple(){ var u = W.navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && (W.navigator.maxTouchPoints || 0) > 1); }
function where(x){ return x.lat != null && !x.addr ? x.lat + ',' + x.lng : (x.addr || (x.lat != null ? x.lat + ',' + x.lng : '')); }
var LEG = 9;   /* points per link (start + stops); the next leg starts where the last one ended */
function mapLinks(seq, start, apple){
  var pts = seq.map(where).filter(Boolean);
  if (start && start.lat != null) pts.unshift(start.lat + ',' + start.lng);
  if (pts.length < 2 && !(pts.length === 1)) return [];
  if (pts.length === 1) pts.unshift('');   /* one stop: from where the phone is */
  var legs = [];
  for (var i = 0; i < pts.length - 1; i += LEG - 1) legs.push(pts.slice(i, Math.min(pts.length, i + LEG)));
  return legs.map(function(L){
    var o = L[0], rest = L.slice(1), e = encodeURIComponent;
    if (apple) return 'https://maps.apple.com/?' + (o ? 'saddr=' + e(o) + '&' : '') + 'daddr=' + rest.map(e).join('+to:') + '&dirflg=d';
    var dest = rest[rest.length - 1], wp = rest.slice(0, -1);
    return 'https://www.google.com/maps/dir/?api=1' + (o ? '&origin=' + e(o) : '') + '&destination=' + e(dest) + (wp.length ? '&waypoints=' + wp.map(e).join('%7C') : '') + '&travelmode=driving';
  });
}

/* ═════ 6. the day tabs: today, the rest of this week, next Monday (Sat / Sun only with something on them, or + weekend) ═════ */
var RV = { day: '', weekend: false, q: '' };
function tabs(){
  var t = today(), d0 = dow(t), out = [t];
  var toSun = d0 === 0 ? 0 : 7 - d0;
  for (var i = 1; i <= toSun; i++) out.push(addDays(t, i));
  var mon = addDays(t, d0 === 0 ? 1 : 8 - d0); if (out.indexOf(mon) < 0) out.push(mon);
  return out.filter(function(d){
    var wd = dow(d); if (d === t || (wd !== 0 && wd !== 6) || RV.weekend) return true;
    return myItems(d).length > 0 || !!(plan(d) && arr(plan(d).stops).some(function(x){ return x.on && !x.gone; }));
  });
}
function touch(day, list){
  var p = prefs();
  p.days[day] = { stops: list.filter(function(x){ return x.on || x.kind !== 'job' || x.gone; }).map(function(x){ return { k: x.k, kind: x.kind, id: x.id || '', pid: x.pid || '', label: x.label, sub: x.sub || '', addr: x.addr || '', time: x.time || '', m: x.m == null ? -1 : x.m, lat: x.lat, lng: x.lng, on: !!x.on, gone: x.gone ? 1 : 0, sched: x.sched || '', why: x.why || '' }; }), at: new Date().toISOString() };
  save();
}

/* ═════ 7. the 🗺 Route page ═════ */
function css(){
  if (D.getElementById('gc-route-css')) return;
  var st = D.createElement('style'); st.id = 'gc-route-css';
  st.textContent = [
    '#gc-route{position:fixed;left:0;right:0;top:0;bottom:var(--gc-fs-bar,0px);z-index:2147483200;background:#f8fafc;color:#111827;display:flex;flex-direction:column;font:15px/1.35 Inter,-apple-system,Arial,sans-serif;padding-top:env(safe-area-inset-top,0px);max-width:560px;margin:0 auto}#gc-route *{box-sizing:border-box}',
    '#gc-route .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fff;border-bottom:1px solid #e5e7eb}#gc-route .hd b{flex:1;font-size:18px}',
    '#gc-route .hd button,#gc-route .bk{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #d1d5db;background:#fff;font:700 15px Inter,Arial,sans-serif;color:#111827}',
    '#gc-route .tabs{flex:0 0 auto;display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;padding:8px 12px;background:#fff;border-bottom:1px solid #e5e7eb}',
    '#gc-route .tabs button{flex:0 0 auto;min-height:44px;min-width:56px;padding:4px 10px;border-radius:12px;border:1px solid #d1d5db;background:#fff;font:700 14px Inter,Arial,sans-serif;color:#111827}',
    '#gc-route .tabs button small{display:block;font:500 11px Inter,Arial,sans-serif;color:#6b7280}#gc-route .tabs button[aria-pressed="true"]{background:#15803d;border-color:#15803d;color:#fff}#gc-route .tabs button[aria-pressed="true"] small{color:#dcfce7}',
    '#gc-route .hd{flex:0 0 auto}#gc-route .bd{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:10px 12px 16px}',
    '#gc-route .k{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#374151;margin:12px 2px 6px}',
    '#gc-route .st{display:flex;gap:10px;align-items:flex-start;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-bottom:8px}',
    '#gc-route .st input[type=checkbox]{-webkit-appearance:none;appearance:none;width:28px;height:28px;min-height:0;margin:2px 0 0;padding:0;flex:0 0 auto;border:2px solid #9ca3af;border-radius:8px;background:#fff center/18px no-repeat}#gc-route .st .t{flex:1;min-width:0}',
    '#gc-route .st input[type=checkbox]:checked{background-color:#15803d;border-color:#15803d;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M3 8.5l3 3 7-7%27 fill=%27none%27 stroke=%27white%27 stroke-width=%272.4%27/%3E%3C/svg%3E")}',
    '#gc-route .st .n{display:inline-block;min-width:22px;height:22px;border-radius:11px;background:#15803d;color:#fff;font:800 12px/22px Inter,Arial,sans-serif;text-align:center;margin-right:4px}',
    '#gc-route .st small{display:block;color:#4b5563;font-size:13px}#gc-route .st .nl{color:#b45309}#gc-route .st .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
    '#gc-route .st .acts button,#gc-route .st .acts select{min-height:36px;padding:0 10px;border-radius:10px;border:1px solid #d1d5db;background:#fff;font:600 13px Inter,Arial,sans-serif;color:#111827}',
    '#gc-route .st .on{color:#15803d;font-weight:700;font-size:13px;align-self:center}',
    '#gc-route .add{display:flex;gap:6px}#gc-route .add input{flex:1;min-height:44px;font-size:16px;padding:0 10px;border-radius:12px;border:1px solid #d1d5db}',
    '#gc-route .hit{display:block;width:100%;text-align:left;min-height:44px;margin-top:6px;padding:6px 10px;border-radius:12px;border:1px solid #e5e7eb;background:#fff;font:600 14px Inter,Arial,sans-serif;color:#111827}',
    '#gc-route .ft{flex:0 0 auto;background:#fff;border-bottom:1px solid #e5e7eb;padding:8px 12px;display:flex;flex-wrap:wrap;gap:8px}#gc-route .tabs button[aria-pressed="true"] small{color:#ecfdf5!important}',
    '#gc-route .ft a,#gc-route .ft button{flex:1 1 40%;display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:14px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 15px Inter,Arial,sans-serif;text-decoration:none}',
    '#gc-route .ft a.go{background:#15803d;border-color:#15803d;color:#fff}#gc-route .ft .dis{opacity:.5}#gc-route .note{color:#4b5563;font-size:13px;margin:6px 2px}',
    '.gc-fs-drive .h .gc-drv-x{float:right;min-height:32px;padding:0 10px;margin-top:-6px;border-radius:10px;border:1px solid #d1d5db;background:#fff;color:#374151;font:700 12px Inter,Arial,sans-serif;text-transform:none;letter-spacing:0}',
    '.gc-fs-drive .g>.gc-drv-rt{grid-column:1 / -1;min-height:56px}',
    '.gc-fs-drive.gc-drv-off .g2{margin-top:0}.gc-fs-drive.gc-drv-off .g>*{min-height:48px;flex-direction:row;align-items:center;justify-content:space-between;gap:8px}',
    '.gc-drv-sw{display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:8px 10px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 15px Inter,-apple-system,Arial,sans-serif}',
    '.gc-drv-sw span{flex:1}.gc-drv-sw button{min-height:40px;padding:0 12px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:700 14px Inter,Arial,sans-serif}.gc-drv-sw button[aria-pressed="true"]{background:#15803d;border-color:#15803d;color:#fff}',
    '.gc-drv-more{display:flex;align-items:center;justify-content:space-between;width:100%}'
  ].join('');
  (D.head || D.documentElement).appendChild(st);
}
function hm(m){ if (m < 0) return ''; var h = Math.floor(m / 60), mi = m % 60; return ((h + 11) % 12 + 1) + ':' + ('0' + mi).slice(-2) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function openRoute(day){
  if (!myEmail()) return null; css();
  var t = today(); RV.day = day && day >= t ? day : (RV.day && RV.day >= t ? RV.day : t);
  if (tabs().indexOf(RV.day) < 0 && dow(RV.day) % 6 === 0) RV.weekend = true;
  var o = D.getElementById('gc-route');
  if (!o) {
    o = D.createElement('div'); o.id = 'gc-route'; o.className = 'gc-route'; o.setAttribute('role', 'region'); o.setAttribute('aria-label', 'Route'); o.setAttribute('data-gc-keep', '1');
    o.addEventListener('click', onRouteClick); o.addEventListener('change', onRouteChange); o.addEventListener('input', onRouteInput);
    D.body.appendChild(o); S.routes++;
  }
  drawRoute(o); return o;
}
function drawRoute(o){
  var t = today(), day = RV.day < t ? (RV.day = t) : RV.day, T = tabs();
  if (T.indexOf(day) < 0) { RV.day = day = t; }
  var list = stopsOf(day), seq = order(list, GEO.day === day ? GEO.me : null), rest = ahead(seq, day), sug = list.filter(function(x){ return !x.on; });
  var num = {}; seq.forEach(function(x, i){ num[x.k] = i + 1; });
  var others = T.filter(function(d){ return d !== day; });
  var row = function(x){
    var isA = x.kind === 'appt', past = day === t && isA && x.m >= 0 && x.m + PASSED < nowMin();
    var lines = [isA ? (x.time ? '🕘 ' + x.time : '🕘 no time') + (past ? ' · passed' : '') : '', x.why || '', x.addr ? '📍 ' + x.addr : ''].filter(Boolean);
    var acts = '';
    if (x.on || !isA) {
      if (!isA && others.length) acts += '<select data-r-move="' + esc(x.k) + '" aria-label="Move to another day"><option value="">Move to ▸</option>' + others.map(function(d){ return '<option value="' + d + '">' + dayLbl(d, t) + ' ' + d.slice(5).replace('-', '/') + '</option>'; }).join('') + '</select>';
      if (isA || x.sched) acts += '<span class="on">📅 On schedule</span>';
      else if (x.on) acts += '<button type="button" data-r-sched="' + esc(x.k) + '">📅 Add to schedule</button>';
      if (x.kind === 'stop' || x.kind === 'addr' || x.kind === 'lead' || (x.kind === 'job' && x.added)) acts += '<button type="button" data-r-del="' + esc(x.k) + '">✕ Remove</button>';
    }
    return '<label class="st" data-r-k="' + esc(x.k) + '"><input type="checkbox" data-r-on="' + esc(x.k) + '"' + (x.on ? ' checked' : '') + '><span class="t">' + (x.on && num[x.k] ? '<span class="n">' + num[x.k] + '</span>' : '') + '<b>' + esc(x.label) + '</b>' +
      (x.sub && x.sub !== x.label ? ' <small style="display:inline">· ' + esc(x.sub) + '</small>' : '') + lines.map(function(l){ return '<small>' + esc(l) + '</small>'; }).join('') +
      (x.lat == null ? '<small class="nl">📍 no map location</small>' : '') + (acts ? '<span class="acts">' + acts + '</span>' : '') + '</span></label>';
  };
  var links = mapLinks(rest, GEO.day === day ? GEO.me : null, isApple());
  var FT = '<div class="ft">' + (links.length ? links.map(function(u, i){ return '<a class="go" href="' + esc(u) + '" target="_blank" rel="noopener" data-r-go="' + i + '">🧭 Start route' + (links.length > 1 ? ' · leg ' + (i + 1) + ' of ' + links.length : '') + '</a>'; }).join('') : '<button type="button" class="dis" data-r-none>🧭 Start route</button>') +
    '<button type="button" data-r-here>' + (GEO.day === day && GEO.me ? '📍 Starting where I am' : '📍 Start from where I am') + '</button></div>';
  var h = '<div class="hd"><b>🗺 ' + (day === t ? 'Today\'s route' : 'Route · ' + DN[dow(day)] + ' ' + day.slice(5).replace('-', '/')) + '</b><button type="button" data-r-x>‹ Back</button></div>' +
    '<div class="tabs" role="tablist">' + T.map(function(d){ return '<button type="button" role="tab" data-r-day="' + d + '" aria-pressed="' + (d === day) + '">' + dayLbl(d, t) + '<small>' + d.slice(5).replace('-', '/') + '</small></button>'; }).join('') +
    (RV.weekend ? '' : '<button type="button" data-r-wknd>+ weekend</button>') + '</div>' + FT + '<div class="bd">' +
    '<div class="k">Route (' + seq.length + ')</div>' + (seq.length ? seq.map(row).join('') : '<div class="note">Nothing ticked yet — tick the stops for this day below.</div>') +
    (sug.length ? '<div class="k">Suggested — my active jobs</div>' + sug.map(row).join('') : '') +
    '<div class="k">＋ Add a stop</div><div class="add"><input type="search" data-r-q placeholder="Job, customer or address" value="' + esc(RV.q) + '" autocomplete="off"></div><div data-r-hits>' + hitsHtml(RV.q) + '</div>' +
    '<div class="note">This plan is yours: it is not on the schedule and nobody is told. 📅 Add to schedule puts one stop on it.</div></div>';
  var bd = o.querySelector('.bd'), sc = bd ? bd.scrollTop : 0, f = D.activeElement && D.activeElement.hasAttribute && D.activeElement.hasAttribute('data-r-q');
  o.innerHTML = h; o.setAttribute('data-r-cur', day); o.__seq = seq; o.__list = list;
  var b2 = o.querySelector('.bd'); if (b2 && sc) b2.scrollTop = sc;
  if (f) { var qi = o.querySelector('[data-r-q]'); if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} } }
}
function hitsOf(q){
  q = low(q); if (q.length < 2) return [];
  var out = [];
  arr(C().projects).forEach(function(p){ if (out.length < 8 && !p.deleted && [p.name, p.client, p.address, p.po, p.autoPO].some(function(v){ return low(v).indexOf(q) >= 0; })) out.push({ k: 'j:' + s(p.id), kind: 'job', added: 1, pid: s(p.id), label: s(p.name || p.client), sub: s(p.client), addr: addrOf(p) }); });
  leadsAll().forEach(function(l){ if (out.length < 12 && !l.archived && !l.deleted && (typeof W._gcAppLeadOk !== 'function' || W._gcAppLeadOk(l)) && [l.client, l.name, l.address].some(function(v){ return low(v).indexOf(q) >= 0; })) { var g = ll(l); out.push({ k: 'l:' + s(l.id), kind: 'lead', leadId: s(l.id), label: s(l.client || l.name) || 'Lead', addr: s(l.address || l.jobAddress), lat: g ? g.lat : null, lng: g ? g.lng : null }); } });
  if (/\d/.test(q) && q.length >= 6) out.push({ k: 'x:' + q.replace(/[^a-z0-9]+/g, '-').slice(0, 60), kind: 'addr', label: s(RV.q), addr: s(RV.q) });
  return out;
}
function hitsHtml(q){ return hitsOf(q).map(function(x, i){ return '<button type="button" class="hit" data-r-hit="' + i + '">' + (x.kind === 'addr' ? '📍 Use this address: ' : x.kind === 'lead' ? '🧲 ' : '🏗 ') + esc(x.label) + (x.addr && x.kind !== 'addr' ? ' <small>· ' + esc(x.addr) + '</small>' : '') + '</button>'; }).join(''); }
function cur(o){ return arr(o.__list).map(function(x){ return Object.assign({}, x); }); }
function onRouteInput(e){ var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-r-q')) return; RV.q = t.value; var hb = D.querySelector('#gc-route [data-r-hits]'); if (hb) hb.innerHTML = hitsHtml(RV.q); }
function onRouteChange(e){
  var t = e.target, o = D.getElementById('gc-route'); if (!t || !o) return; var day = RV.day;
  var k = t.getAttribute('data-r-on');
  if (k) { var L = cur(o); L.forEach(function(x){ if (x.k === k) x.on = !!t.checked; }); touch(day, L); drawRoute(o); return; }
  var mv = t.getAttribute('data-r-move');
  if (mv && t.value) {
    var to = t.value, L2 = cur(o), x = L2.filter(function(y){ return y.k === mv; })[0]; if (!x) return;
    x.gone = 1; x.on = false; touch(day, L2);
    var L3 = stopsOf(to).filter(function(y){ return y.k !== mv; }); var c = Object.assign({}, x, { gone: 0, on: true, added: 1 }); L3.push(c); touch(to, L3);
    toast('Moved to ' + dayLbl(to, today()) + ' ' + to.slice(5).replace('-', '/') + '.'); drawRoute(o);
  }
}
function onRouteClick(e){
  var t = e.target, o = D.getElementById('gc-route'); if (!t || !t.closest || !o) return;
  if (t.closest('[data-r-x]')) { o.remove(); repaint(); return; }
  var d = t.closest('[data-r-day]'); if (d) { RV.day = d.getAttribute('data-r-day'); RV.q = ''; drawRoute(o); return; }
  if (t.closest('[data-r-wknd]')) { RV.weekend = true; drawRoute(o); return; }
  if (t.closest('[data-r-none]')) { toast('Tick at least one stop with an address first.'); return; }
  var go = t.closest('[data-r-go]'); if (go) { S.maps.push(go.getAttribute('href')); return; }
  if (t.closest('[data-r-here]')) {
    var N = W.navigator; if (!N.geolocation) { toast('This phone does not share its location.'); return; }
    var day0 = RV.day;
    N.geolocation.getCurrentPosition(function(p){ GEO.me = { lat: p.coords.latitude, lng: p.coords.longitude }; GEO.day = day0; var o2 = D.getElementById('gc-route'); if (o2) drawRoute(o2); },
      function(){ toast('No location — the route starts at its first stop.'); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    return;
  }
  var hit = t.closest('[data-r-hit]');
  if (hit) { var x = hitsOf(RV.q)[+hit.getAttribute('data-r-hit')]; if (!x) return; var L = cur(o).filter(function(y){ return y.k !== x.k; }); if (x.pid) { var p = proj(x.pid), g = ll(p); x.lat = g ? g.lat : null; x.lng = g ? g.lng : null; } x.on = true; L.push(x); RV.q = ''; touch(RV.day, L); drawRoute(o); return; }
  var del = t.closest('[data-r-del]'); if (del) { e.preventDefault(); var k = del.getAttribute('data-r-del'), L2 = cur(o); L2.forEach(function(y){ if (y.k === k) { y.gone = 1; y.on = false; } }); touch(RV.day, L2); drawRoute(o); return; }
  var sc = t.closest('[data-r-sched]'); if (sc) { e.preventDefault(); addToSched(o, sc.getAttribute('data-r-sched'), sc); return; }
  if (t.closest('.acts')) e.preventDefault();   /* a tap on the row's buttons does not tick / untick the row */
}
/* 📅 Add to schedule: My Schedule's own add (PMFIELD addAppt — the same checks and save as its form), once per stop */
var SCHED_BUSY = {};
function addToSched(o, k, btn){
  var day = RV.day, L = cur(o), x = L.filter(function(y){ return y.k === k; })[0]; if (!x || x.sched || SCHED_BUSY[day + k]) return;
  var F = W._gcPmField; if (!F || typeof F.addAppt !== 'function') { toast('The schedule is not ready on this phone yet — try again in a moment.'); return; }
  var w = x.pid ? 'j:' + x.pid : x.leadId ? 'l:' + x.leadId : '';
  if (!w) { toast('Only a job or a lead can go on the schedule — use 📅 New appointment in My Schedule for an address.'); return; }
  SCHED_BUSY[day + k] = 1; if (btn) { btn.disabled = true; btn.textContent = 'Adding…'; }
  F.addAppt({ with: w, date: day, time: '', ak: 'Site visit', notes: '🗺 From my route', source: 'GrayCo Field · Route' }).then(function(r){
    delete SCHED_BUSY[day + k];
    if (r && r.ok) { var L2 = cur(D.getElementById('gc-route') || o); L2.forEach(function(y){ if (y.k === k) y.sched = s(r.rec && r.rec.id) || 'yes'; }); touch(day, L2); toast('📅 On the schedule.'); }
    else toast(s(r && r.error) || 'Not added — try again.');
    var o2 = D.getElementById('gc-route'); if (o2) drawRoute(o2);
  }, function(e){ delete SCHED_BUSY[day + k]; warn(e); toast('Not added — try again.'); var o2 = D.getElementById('gc-route'); if (o2) drawRoute(o2); });
}
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 16px;border-radius:12px;z-index:2147483000;font:600 14px Inter,Arial,sans-serif;max-width:88vw;text-align:center'; D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 3200); } catch (e) {}
}

/* ═════ 8. the switches: 📅 My Schedule (top of the day), ☰ More → ⚙ Settings, ✕ Hide on the Drive mode heading ═════ */
function swHtml(){ var on = driveOn(); return '<span>🚗 Drive mode</span><button type="button" data-gc-drive="toggle" aria-pressed="' + on + '">' + (on ? 'On' : 'Off') + '</button><button type="button" data-gc-drive="route">🗺 Route ›</button>'; }
function schedHtml(){ if (!myEmail()) return ''; css(); return '<div class="gc-drv-sw" data-gc-drive-sw>' + swHtml() + '</div>'; }
function paintSchedSw(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gc-drive-sw]'), function(b){ var h = swHtml(); if (b.__h !== h) { b.innerHTML = h; b.__h = h; } }); }
function moreRow(){ var on = driveOn(); return '<span class="gc-drv-more"><span>🚗 Drive mode on Home</span><b>' + (on ? 'On' : 'Off') + '</b></span>'; }
function paintMore(){
  if (!myEmail()) return;
  Array.prototype.forEach.call(D.querySelectorAll('.gc-fh-sheet[data-ra-more] .pick'), function(pk){
    var b = pk.querySelector('[data-gc-drive="more"]');
    if (!b) { css(); b = D.createElement('button'); b.type = 'button'; b.className = 'gc-fm-r'; b.setAttribute('data-gc-drive', 'more'); }
    var grp = pk.querySelector('[data-fs-grp="settings"]'), host = grp || pk;
    if (b.parentNode !== host) host.appendChild(b);
    var h = moreRow(); if (b.__h !== h) { b.innerHTML = h; b.__h = h; b.setAttribute('aria-pressed', String(driveOn())); }
  });
}
try {
  D.addEventListener('click', function(e){
    var t = e.target, b = t && t.closest ? t.closest('[data-gc-drive]') : null; if (!b) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    var a = b.getAttribute('data-gc-drive');
    if (a === 'toggle') { var v = setDrive(!driveOn()); if (v) openRoute(today()); return; }
    if (a === 'more') { setDrive(!driveOn()); return; }
    if (a === 'route') { openRoute(today()); return; }
  }, true);
} catch (e) {}

/* FIELDSIMPLE calls these: the Home tiles' taps (✕ Hide, 🗺 Route, "Plan tomorrow ›") */
function tap(k){
  if (k === 'hide') { setDrive(false); toast('🚗 Drive mode is off — turn it on again in 📅 My Schedule or ☰ More → ⚙ Settings.'); return; }
  if (k === 'route') { openRoute(today()); return; }
  if (k === 'next') { var T = tabs(); openRoute(T[1] || addDays(today(), 1)); return; }   /* "No more stops today — Plan tomorrow ›" */
}
function routeTile(){ var t = today(), seq = ahead(routeOf(t), t); return '<button type="button" class="gc-drv-rt" data-fs-dr="route">🗺 Today\'s route<small>' + (seq.length ? seq.length + ' stop' + (seq.length === 1 ? '' : 's') + ' left' : 'Plan today · this week') + '</small></button>'; }

W._gcDriveMode = {
  on: driveOn, set: setDrive, next: next, tap: tap, routeTile: routeTile, schedHtml: schedHtml, paint: function(){ paintMore(); paintSchedSw(); },
  open: openRoute, look: look,
  _t: { order: order, ahead: ahead, mapLinks: mapLinks, tabs: tabs, stopsOf: stopsOf, myItems: myItems, myJobs: myJobs, prefs: prefs, key: function(){ return keyOf(myEmail()); }, cloudLoad: function(){ cloudLoad(true); }, reset: function(){ PR.doc = null; PR.email = ''; PR.cloudAt = 0; }, isApple: isApple, today: today, addDays: addDays, geo: GEO, rv: RV },
  state: function(){ return { on: driveOn(), email: !!myEmail(), checks: S.checks, swUpd: S.swUpd, saves: S.saves, loads: S.loads, routes: S.routes, maps: S.maps.slice(-5), last: S.last, days: Object.keys((PR.doc || {}).days || {}) }; }
};
try { console.log('[GC] 🚗 Drive mode off by default, per person · 🗺 Route · an old copy updates on open / resume (patch STALEAPP) — _gcDriveMode.state()'); } catch (e) {}
})();
