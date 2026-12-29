/* __GC_PATCH_PMTABS__ — PROJECTS: ONE TAB PER PM (patch PMTABS, owner 12/16: "as admin i want to see all my PMs' projects next to
   these [tabs] … we will hire 2 more coming up so make sure they can flow seamlessly into this CRM.")
   tools/patch_PMTABS.py · tools/pmtabs_block.js (this text, word for word).
   • Projects → next to "🏢 All Projects (n)" and "👤 My Projects (n)": "👤 <first name> (n)" for every ACTIVE person whose role (or
     second role) is a PM-type role — Project Manager or Assistant Project Manager (APM) — by the page's own role rule
     (window._gcPickRoles.kinds: pm / apm, never an Owner / Admin, never the office). Ordered by name. Inactive, departed or
     archived people have no tab. A person added in ⚙ Admin → 👤 Employees with a PM / APM role gets a tab by itself.
   • Shown to the people who see "All Projects" (admins and the office — the same gate). A PM sees only their own jobs, as before.
   • A tab lists the jobs where that person is the PM by the same rule "My Projects" uses (window._gcSamePM: the job's PM by name,
     e-mail or an earlier name; for an APM also the jobs where they are the APM or that their PM owns). The year row works on it.
   • Two people with the same first name: the tab adds the last name's initial ("Juan R.").
   • Phone: the tab row scrolls sideways; the page never does.
   Gated by role, never by a person's name. No timers, no pop-ups, no network. Console: _gcPmTabs.state() */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_PMTABS__) return; W.__GC_PATCH_PMTABS__ = true;
var KEY = 'pm:';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function departed(n){ try { return !!(W._gcHasDeparted && W._gcHasDeparted(n)); } catch (e) { return false; } }
function isActive(u){
  return !!u && !!s(u.name) && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true && u._deleted !== true &&
    u.tombstoned !== true && u.archived !== true && !u.archivedAt &&
    !/^(terminated|inactive|deactivated|disabled|former|departed|fired|archived)$/i.test(s(u.status)) && !departed(u.name);
}
/* a PM-type person: the page's one role rule (patch PICKROLES), never an owner / admin, never the office */
function isPmType(u){
  try {
    if (W._gcPickRoles && typeof W._gcPickRoles.kinds === 'function') { var k = W._gcPickRoles.kinds(u); return (k.pm || k.apm) && !k.owner && !k.office; }
  } catch (e) {}
  var r = low(u && u.role);
  if (/^(admin|administrator|owner)$/.test(r) || /office|reception|bookkeep|accounting|marketing/.test(r)) return false;
  return (W._gcApmRole ? W._gcApmRole(r) : false) || /project\s*manager|(^|[^a-z])a?pm([^a-z]|$)/.test(r);
}
function keyOf(u){ return KEY + low(s(u.id) || s(u.email) || s(u.name)); }
function firstOf(n){ return s(n).split(/\s+/)[0] || s(n); }
var CACHE = { sig: '', list: [] };
function people(){
  var U = arr(W._crm && W._crm.users);
  var sig = U.length + '|' + U.map(function(u){ return u ? [u.id, u.name, u.email, u.role, u.role2, u.active, u.status, u.archived, u.departed, u.updatedAt].join('~') : ''; }).join('|');
  if (sig === CACHE.sig) return CACHE.list;
  var seen = {}, list = U.filter(function(u){ if (!u || typeof u !== 'object' || !isActive(u) || !isPmType(u)) return false; var k = keyOf(u); if (seen[k]) return false; seen[k] = 1; return true; })
    .sort(function(a, b){ return low(a.name) < low(b.name) ? -1 : low(a.name) > low(b.name) ? 1 : 0; })
    .map(function(u){ return { key: keyOf(u), name: s(u.name), first: firstOf(u.name), user: u }; });
  var byFirst = {}; list.forEach(function(p){ var f = low(p.first); byFirst[f] = (byFirst[f] || 0) + 1; });
  list.forEach(function(p){ var parts = p.name.split(/\s+/); p.label = byFirst[low(p.first)] > 1 && parts.length > 1 ? p.first + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.' : p.first; });
  CACHE = { sig: sig, list: list }; return list;
}
function find(key){ key = s(key); return people().filter(function(p){ return p.key === key; })[0] || null; }
function isKey(m){ return typeof m === 'string' && m.indexOf(KEY) === 0; }
function samePM(j, u){
  try { if (typeof W._gcSamePM === 'function') return !!W._gcSamePM(j.pm, u, j); } catch (e) {}
  return !!j && !!s(j.pm) && low(j.pm) === low(u.name);
}
/* the jobs of the tab `key` (an unknown key — the person left — shows every job, as All does) */
function jobs(list, key){
  list = arr(list); var p = find(key); if (!p) return list;
  return list.filter(function(j){ return j && samePM(j, p.user); });
}
function css(){
  if (D.getElementById('gc-pmtabs-css')) return;
  var st = D.createElement('style'); st.id = 'gc-pmtabs-css';
  st.textContent = '[data-gc-pmtabs]{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:thin;max-width:100%;flex-wrap:nowrap}' +
    '[data-gc-pmtabs]>button{white-space:nowrap;flex-shrink:0}';
  (D.head || D.documentElement).appendChild(st);
}
try { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', css); else css(); } catch (e) {}
/* ── 🕘 RECENT ACTIVITY: the default order of the Projects list (owner 12/16: "the most recent one with manual info and activity
   from the PM gets put to the top of their list; for admin, the most recent they put info on gets top of their list, and the
   oldest / least manual data is obviously at the bottom.")
   • A person's change to a job is stamped on the job: gcTouch = { at, by, email, who: { <e-mail or name>: at } }. It is stamped
     only when the list is saved within a few seconds of the person's own click / key on this computer (a trusted input event, or
     the page's own "a person saved" flag) and only for the jobs that changed (at most 3 in one save — a bulk rewrite is a sync).
     Syncs from other computers, imports, CompanyCam / backup / auto stamps never stamp (no input, or an automatic author).
   • Older jobs have no stamp yet: their person-made entries count too — the status history (statusLog, not "auto"), updatedBy /
     editedBy with their time, and any list on the job whose rows carry a person and a time (notes, files, logs …), never rows by
     auto / system / sync / import / backup / CompanyCam.
   • Order for a person (the tab's PM, or the one signed in / viewed): their own latest change → anyone's latest change → the
     job's created date; jobs with no manual data sink to the bottom, the oldest last. The JOBORDER groups (active → bidding →
     finished → lost) stay. Clicking a column still sorts by it; "🕘 Recent activity" brings this order back. */
var AUTO = /(^|[^a-z])(auto|automatic|automation|system|sync|synced|import|imported|backup|companycam|server|cron|bot|robot|quickbooks)([^a-z]|$)/i;
var PERSON_F = ['by', 'author', 'user', 'createdBy', 'addedBy', 'uploadedBy', 'editedBy', 'updatedBy', 'who', 'staff'];
var TIME_F = ['at', 'date', 'createdAt', 'ts', 'time', 'uploadedAt', 'editedAt', 'updatedAt', 'when'];
function tOf(v){ if (typeof v === 'number') return v > 1e11 ? v : 0; var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function personOf(o){ for (var i = 0; i < PERSON_F.length; i++) { var v = o[PERSON_F[i]]; if (v && typeof v === 'object') v = v.name || v.email; if (s(v)) return s(v); } return ''; }
function timeOf(o){ for (var i = 0; i < TIME_F.length; i++) { var t = tOf(o[TIME_F[i]]); if (t) return t; } return 0; }
function autoRow(o, who){ return o.auto === true || o.automatic === true || AUTO.test(who) || AUTO.test(s(o.source)) || AUTO.test(s(o.via)) || !!(o.ccId || o.companycamId || o.ccPhotoId); }
/* lists that are filled by machines (CompanyCam photos, sync / import / backup logs) never count */
var SKIP_K = /^gcTouch$|photo|companycam|^cc|sync|import|backup|audit|history$/i;
var EVC = typeof WeakMap === 'function' ? new WeakMap() : null;
/* the person-made changes on a job: [{ t, who }] */
function events(p){
  if (!p || typeof p !== 'object') return [];
  if (EVC && EVC.has(p)) return EVC.get(p);
  var out = [];
  function add(t, who){ who = s(who); if (t && who && !AUTO.test(who)) out.push({ t: t, who: low(who) }); }
  var g = p.gcTouch;
  if (g && typeof g === 'object') { add(tOf(g.at), g.email || g.by); if (g.by && g.email) add(tOf(g.at), g.by); Object.keys(g.who || {}).forEach(function(k){ add(tOf(g.who[k]), k); }); }
  add(tOf(p.updatedAt), p.updatedBy); add(tOf(p.editedAt) || tOf(p.updatedAt), p.editedBy); add(tOf(p.statusChangedAt), p.statusBy || p.statusSetBy);
  Object.keys(p).forEach(function(k){
    var v = p[k]; if (!Array.isArray(v) || !v.length || SKIP_K.test(k)) return;
    for (var i = 0; i < v.length && i < 300; i++) { var o = v[i]; if (!o || typeof o !== 'object' || Array.isArray(o)) continue; var who = personOf(o); if (!who || autoRow(o, who)) continue; add(timeOf(o), who); }
  });
  if (EVC) EVC.set(p, out);
  return out;
}
function keysOf(u){ if (!u) return []; return [u.name, u.email].concat(arr(u.aka)).map(low).filter(Boolean); }
function createdOf(p){ return tOf(p && (p.createdAt || p.created || p.dateCreated || p.startDate)); }
function score(p, who){
  var ev = p && p.__ev || events(p), ks = keysOf(who), own = 0, any = 0;
  for (var i = 0; i < ev.length; i++) { var e = ev[i]; if (e.t > any) any = e.t; if (e.t > own && ks.indexOf(e.who) >= 0) own = e.t; }
  if (p && p.__ev) own = any;   /* patch ACCTSEC: a small job a PM asked to see is in his own account: whoever worked on it last counts */
  if (p && p.acctJob === true && W._gcAcctBoard && W._gcAcctBoard.touches) W._gcAcctBoard.touches(p).forEach(function(e){ if (e.t > any) any = e.t; if (e.t > own && ks.indexOf(e.who) >= 0) own = e.t; });   /* patch ACCTSEC: an account = everything inside it */
  return { own: own, any: any, cr: createdOf(p) };
}
function cmpRecent(a, b, who){
  var x = score(a, who), y = score(b, who);
  return (y.own - x.own) || (y.any - x.any) || (y.cr - x.cr);
}
/* whose order: the PM tab's person, else the person signed in / viewed */
function whoFor(m, vo){ var p = isKey(m) ? find(m) : null; return p ? p.user : (vo || W._gcMeNow || null); }

/* the stamp (a click / key counts once the job list is loaded, never on the sign-in form) */
var BASE = null, lastInput = 0;
/* what the jobs were before the person's change: the last saved list — or, when nothing was saved yet since the page opened (the
   page is still loading for many seconds and its own first saves come later), the job list on screen at the person's click */
function baseFrom(list){ var nb = {}; arr(list).forEach(function(p){ if (p && typeof p === 'object' && p.id) nb[p.id] = p; }); return nb; }
function baseNow(){ if (!BASE) { var L = arr(W._crm && W._crm.projects); if (L.length) BASE = baseFrom(L); } return BASE; }
['pointerdown', 'keydown', 'input', 'change', 'touchstart'].forEach(function(t){ try { D.addEventListener(t, function(e){ if (e && e.isTrusted && !(e.target && e.target.closest && e.target.closest('[id^="gc-auth"]')) && baseNow()) lastInput = Date.now(); }, true); } catch (x) {} });
var WINDOW_MS = 6000, MAX_JOBS = 3;
function manualNow(){ return (Date.now() - lastInput) < WINDOW_MS || W.__GC_MANUAL_SAVE__ === true; }
function meNow(){
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var U = arr(W._crm && W._crm.users), u = em ? U.filter(function(x){ return x && low(x.email) === em; })[0] : null;
  var m = W._gcMeNow || (W._crm && W._crm.currentUser) || null;
  var name = s(u && u.name) || (!em || low(m && m.email) === em ? s(m && m.name) : '');
  return em || name ? { name: name, email: em } : null;
}
function sig(p){ try { return JSON.stringify(p, function(k, v){ return k && (k === 'gcTouch' || /At$/.test(k) || k.charAt(0) === '_' || (this.sourceSetBy === 'auto' && /^(leadSource|commissionSource|sourceSetBy)$/.test(k))) ? undefined : v; }); } catch (e) { return ''; } }   /* patch ACCTSEC: the source the CRM fills in by itself is nobody's change */
var ST = { stamped: 0, skippedBulk: 0, seen: 0, last: null };
function stamp(p, me){
  var at = new Date().toISOString(), k = me.email || low(me.name), g = p.gcTouch && typeof p.gcTouch === 'object' ? p.gcTouch : {};
  var who = {}; Object.keys(g.who || {}).map(function(x){ return [x, s(g.who[x])]; }).sort(function(a, b){ return a[1] < b[1] ? 1 : -1; }).slice(0, 14).forEach(function(e){ who[e[0]] = e[1]; });
  who[k] = at;
  p.gcTouch = { at: at, by: me.name, email: me.email, who: who };
  try { if (EVC) EVC.delete(p); } catch (e) {}
}
/* the stamp is written on the job itself; the list on screen is drawn again once (same jobs, a new list) so its order follows */
var redrawing = false;
function redraw(){
  if (redrawing) return; redrawing = true;
  Promise.resolve().then(function(){ try { if (typeof W._setProjects === 'function') W._setProjects(function(prev){ return Array.isArray(prev) ? prev.slice() : prev; }); } catch (e) {} redrawing = false; });
}
function seen(list){
  if (!Array.isArray(list)) return;
  ST.seen++;
  try {
    if (BASE && manualNow()) {
      var me = meNow(), ch = [];
      if (me) list.forEach(function(p){ if (!p || typeof p !== 'object' || !p.id) return; var b = BASE[p.id]; if (b === p) return; if (!b || sig(b) !== sig(p)) ch.push(p); });
      if (ch.length && ch.length <= MAX_JOBS) { ch.forEach(function(p){ stamp(p, me); }); ST.stamped += ch.length; ST.last = { at: new Date().toISOString(), jobs: ch.map(function(p){ return p.id; }) }; redraw(); }
      else if (ch.length) ST.skippedBulk++;
    }
  } catch (e) {}
  BASE = baseFrom(list);
}
/* every save of the job list: the device copy (IndexedDB "kv" / projects) and the cloud copy (_supaUpsert "projects") */
try {
  var IP = IDBObjectStore.prototype, put0 = IP.put;
  if (!put0.__gcPmTouch) {
    var put1 = function(value, key){ try { if (this.name === 'kv' && key === 'projects') seen(value); } catch (e) {} return put0.apply(this, arguments); };
    put1.__gcPmTouch = true; IP.put = put1;
  }
} catch (e) {}
function hookUp(){
  var f = W._supaUpsert; if (typeof f !== 'function' || f.__gcPmTouch) return;
  var w = function(key, value){ try { if (key === 'projects' && Array.isArray(value)) seen(value); } catch (e) {} return f.apply(this, arguments); };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__gcPmTouch = true; W._supaUpsert = w;
}
try { hookUp(); if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', hookUp); else hookUp(); W.addEventListener('load', hookUp); } catch (e) {}

W._gcPmTabs = { KEY: KEY, people: people, jobs: jobs, find: find, isKey: isKey, isPmType: isPmType, isActive: isActive,
  cmpRecent: cmpRecent, score: score, events: events, who: whoFor, seen: seen,
  state: function(){ return { tabs: people().map(function(p){ return p.label + ' · ' + s(p.user.role); }), stamped: ST.stamped, skippedBulk: ST.skippedBulk, saves: ST.seen, last: ST.last }; } };
try { console.log('[GC] Projects PM tabs (patch PMTABS): _gcPmTabs.state()'); } catch (e) {}
})();
