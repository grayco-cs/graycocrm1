/* __GC_PATCH_JOBBOARD__ — 📊 JOB BOARD (owner 12/14: "I like that job board — if I click on the button on the schedule to look at the
   entire job, yes." + "it is a VIEW on the Schedule page, like Calendar · List · Job board").
   • The Schedule page gets a view switch next to 👁 View As: "☰ List · 📊 Job board". List stays the default; each person's last
     pick is remembered on this device (DECISIONS #3 Q8 "remember last view"). Job board shows in place of the list.
   • Each list row gets a small "📊 Whole job" button: the Job board opens on that one job (all its entries, start → finish, zoomed to
     fit) with a "Showing: <job> ✕ show all" chip.
   • One grey row per job (earliest start → latest end), one row per schedule entry under it: a colored bar (by trade / phase)
     labeled "<entry> · <sub / crew / person>". Inspections / material drops (one-day) are diamonds. 2-week day header, today
     highlighted, weekends shaded, ◀ ▶ moves a week, zoom Week / 2 weeks / Month / Fit job. Respects 👁 View As, the My Schedule /
     Active Company / Tentative / Everything tab, and a PM filter.
   • Only REAL schedule entries (the NOAUTOACTIVE rule): never template suggestions, the job's automatic Start / Finish markers,
     automations rows, archived / cancelled / declined rows, personal items or undated rows.
   • Click a bar → the entry's card (dates, who, status; ✏️ Edit opens it in the list's own editor). Drag a bar to move it, drag its
     right end to change its length (desktop); on a phone the card has ◀ ▶ day buttons. Admins / the office anywhere, a PM / APM on
     their own jobs (by role, never by name). A completed / locked entry never moves; a sub's own portal day is moved by asking
     the sub (📅 Sub schedules → 📨 Ask to move). A change to a SUB's dates by anyone but the job's PM / APM waits for that PM
     ("⏳ waiting for PM": the dates stay until approved) — DECISIONS #3 Q2 — and makes ONE Approvals card for the job's PM
     (APPRINBOX op add, kind sched_sub_move, "Made by" line; Approve / Decline there runs _lib/jobboard-appr.js, deciding on the board
     closes the card). Who decides: an admin on any job, a PM / APM on their own jobs, the office only when the job has no PM. Nobody is texted or e-mailed by this
     board; never a customer. No prices. Page-only: reads the CRM's schedule in memory, never polls the cloud.
   API: window._gcJobBoard = { state(), jobs(), bars(), real(row), open(pid), view(v), commit(key, a2, b2), approve(key), decline(key) } */
(function(W){
'use strict';
if (W.__GC_PATCH_JOBBOARD__) return; W.__GC_PATCH_JOBBOARD__ = true;
var D = W.document, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function p2(n){ return (n < 10 ? '0' : '') + n; }
function isoOf(x){ return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
function dt(d){ return new Date(d + 'T12:00:00'); }
function today(){ return isoOf(new Date()); }
function addCal(d, n){ var x = dt(d); x.setDate(x.getDate() + n); return isoOf(x); }
function calDiff(a, b){ return Math.round((dt(b) - dt(a)) / 864e5); }
function monday(d){ var x = dt(d), g = x.getDay(); x.setDate(x.getDate() - (g === 0 ? 6 : g - 1)); return isoOf(x); }
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function md(d){ var x = dt(d); return DOW[x.getDay()] + ' ' + (x.getMonth() + 1) + '/' + x.getDate(); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function proj(pid){ return projects().filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function sched(){ return arr(crm().schedule); }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId))); }
function view(){ try { return W.localStorage.getItem('grayco_view') || ''; } catch (e) { return ''; } }
function vis(el){ return !!(el && el.getClientRects().length); }

/* ── who is looking (by role, never by name) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(W.localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function adminOffice(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var u = meU(); return /^(office|admin)/i.test(role()) || !!(u && (low(u.payType) === 'owner' || /^(office|admin)/i.test(s(u.role))));
}
function pmRole(){ return /project manager|^pm$|(^|[^a-z])apm([^a-z]|$)|assistant\s*(p\.?\s*m|project)/i.test(role()); }
function namesOf(v){ return (Array.isArray(v) ? v : s(v).split(/[,;\/&]| and /)).map(function(x){ return low(typeof x === 'object' && x ? (x.name || x.email) : x); }).filter(Boolean); }
function pmName(p){ return s(p && (p.pm || p.projectManager)); }
function onJob(p, nm){ var n = low(nm); return !!(p && n && (namesOf(pmName(p)).indexOf(n) >= 0 || namesOf(p.apm).indexOf(n) >= 0 || namesOf(p.assistantPm).indexOf(n) >= 0)); }
function isJobPm(p){ return !!myEmail() && onJob(p, myName()); }
function canEdit(p){ return !!myEmail() && !!p && (adminOffice() || (pmRole() && isJobPm(p))); }
/* who decides a waiting sub date change (owner 12/14): an Owner / Admin on ANY job; a PM / APM on their own jobs; the office only
   when the job has no PM — by role, never by name (the server's _lib/jobboard-appr.js checks the same) */
function isAdmin(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var u = meU(); return /^admin|owner/i.test(role()) || !!(u && (low(u.payType) === 'owner' || /^admin|owner/i.test(s(u.role))));
}
function isOffice(){ var u = meU(); return /office|account|bookkeep/i.test(role()) || !!(u && /office|account|bookkeep/i.test(s(u.role))); }
function canApprove(p){ return !!p && !!myEmail() && (isAdmin() || (pmRole() && isJobPm(p)) || (!pmName(p) && isOffice())); }
/* ── the Approvals card (APPRINBOX: appr-inbox.js op add / act) — internal only; its pushes follow the inbox's own quiet hours ── */
var FN_IB = '/.netlify/functions/appr-inbox';
function ibCall(body){
  try { return W.fetch(FN_IB, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__status = r.status; return j; }); }, function(){ return { ok: false, offline: true }; }); }
  catch (e) { return Promise.resolve({ ok: false }); }
}
function emailOf(name){ var n = low(name); var u = arr(crm().users).filter(function(x){ return n && low(x.name) === n; })[0]; return low(u && u.email); }
function cardKeyOf(b){ return 'card:jbmove:' + s(b.pid).replace(/[^A-Za-z0-9_.-]/g, '') + ':' + s(b.ids[0]).replace(/[^A-Za-z0-9_.-]/g, '') + ':' + Date.now().toString(36); }
function addCard(key, b, p, a2, b2, by){
  var pm = pmName(p), sb = (b.who || '').replace(/^Sub:\s*/, '');
  return ibCall({ op: 'add', card: { key: key, kind: 'sched_sub_move', title: 'Sub dates: ' + b.title + ' → ' + md(a2) + (b2 && b2 !== a2 ? ' – ' + md(b2) : ''),
    sub: s(p && p.name) + (sb ? ' · ' + sb : '') + ' · was ' + md(b.a) + (b.b !== b.a ? ' – ' + md(b.b) : '') + ' · Made by ' + by,
    jobId: s(b.pid), roles: pm ? ['pm', 'apm', 'admin'] : ['admin', 'office'], pmEmail: pm ? emailOf(pm) : '', risk: 'medium',
    onApprove: 'Moves ' + (sb || 'the sub') + '’s dates on the schedule (Decline keeps them). Nobody is told automatically.', where: '📊 Job board', link: '#job=' + s(b.pid).replace(/[^A-Za-z0-9_.-]/g, ''),
    meta: { pid: s(b.pid), ids: b.ids.slice(0, 200), madeBy: by, from: b.a, fromEnd: b.b, to: a2, toEnd: b2 } } });
}

/* ═════ real schedule entries (same rule as NOAUTOACTIVE — never a suggestion or an automatic marker) ═════ */
var NA_AUTO_BY = /^(auto|automations?|automatic|system|template|crm|job (start|end) date)$/i;
function tomb(id){ try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('schedule', id)); } catch (e) { return false; } }
function notReal(x){
  if (x.archived === true || x._isDraft === true || x.suggested === true || x.draft === true || x._autoBookend || x._gcDerived) return true;
  if (/declin|removed|archiv|reject|deleted|cancel|void|^pending/i.test(s(x.status))) return true;
  try { if (W._gcSchedDraft && W._gcSchedDraft(x)) return true; } catch (e) {}
  if (x._auto === true || x.auto === true || x.autoMade === true) return true;
  var accepted = x.draft === false || !!s(x.acceptedBy);
  if (!accepted && (NA_AUTO_BY.test(s(x.by)) || NA_AUTO_BY.test(s(x.createdBy)))) return true;
  if (/from the job.s (start|end) date/i.test(s(x.notes))) return true;
  if (/^milestone$/i.test(s(x.type || x.kind)) && /^\s*(start|finish)\s*[—–-]/i.test(s(x.title || x.name))) return true;
  return false;
}
function real(x){
  if (!x || typeof x !== 'object' || x.deleted === true || x._deleted === true) return false;
  if (x.scope === 'personal' || !pidOf(x) || !d10(x.date || x.start || x.startDate) || tomb(x.id)) return false;
  return !notReal(x);
}

/* ── one bar per entry (a range saved day by day — same groupId, or "… — Project Start / End" — is one bar) ── */
var SE_RX = /\s*[—–-]\s*(project\s+)?(start|end|finish)(\s+date)?\s*$/i;
function baseTitle(t){ return s(t).replace(SE_RX, '') || s(t); }
function subName(r){ return s(r.schedSubName || r.vendor || r.subName || r.sub); }
function whoOf(r){ var sb = subName(r); if (sb) return 'Sub: ' + sb; var a = s(r.assignee); if (a && a !== '#') return a; return s(r.crew || r.crewName); }
function endOf(r){ var b = d10(r.endDateSch) || d10(r.endDate); return b && b > d10(r.date) ? b : ''; }
var TRADES = [[/inspect/i, '#7c3aed'], [/material|deliver|drop\b|dumpster|supplier/i, '#64748b'], [/electric|plumb|hvac|mechanical|low.?volt|sprinkler/i, '#dc2626'],
  [/dry.?out|mitig|water|dehu|mold/i, '#0891b2'], [/demo|tear.?off|prep\b|abat|mobiliz|excavat/i, '#d97706'], [/fram|dry.?in|repair|rough|carpent|sheath|concrete|found/i, '#2563eb'],
  [/roof|shingle|drywall|floor|paint|tile|finish|cabinet|trim|gutter|siding|counter|carpet/i, '#059669'], [/punch|clean|close.?out|walk/i, '#7c3aed']];
var PH_COL = { 'start-up': '#d97706', 'rough-in': '#2563eb', finishes: '#059669', closeout: '#7c3aed' };
function colorOf(r, t){
  for (var i = 0; i < TRADES.length; i++) if (TRADES[i][0].test(t)) return TRADES[i][1];
  var ph = low(r.schedPhase); try { if (!ph && W._gcSchedRead && W._gcSchedRead.phaseOf) ph = low(W._gcSchedRead.phaseOf(t)); } catch (e) {}
  return PH_COL[ph] || '#0284c7';
}
var MS_RX = /inspect|material|deliver|drop\b|dumpster|permit|walk.?through|meeting/i;
function lockWhy(r){
  if (!r) return '';
  if (r.locked === true || r.schedLocked === true) return 'locked';
  if (r.done === true || r.completed === true || s(r.completedAt) || s(r.doneAt) || /\b(done|complete|completed|finished|closed)\b/i.test(s(r.status))) return 'completed';
  if (/^sub portal$/i.test(s(r.source)) || s(r.subEntryId)) return 'sub';
  return '';
}
var MEMO = { sig: '', bars: [] };
function bars(){
  var L = W._gcPMNoCo && !S.focus ? W._gcPMNoCo.sched(sched()) : sched(), sig = L.length + ':' + L.reduce(function(a, r){ return a + s(r && r.id).length + s(r && r.date) + s(r && r.endDateSch) + (r && r.pendingMove ? 'P' : '') + (r && r.deleted ? 'x' : '') + s(r && r.updatedAt); }, '').length + ':' + projects().length;
  var key2 = sig + '|' + L.map(function(r){ return r && (s(r.id) + s(r.date) + s(r.endDateSch) + (r.pendingMove ? JSON.stringify(r.pendingMove) : '')); }).join(',');
  if (key2 === MEMO.sig) return MEMO.bars;
  var G = {}, order = [];
  L.forEach(function(r){
    if (!real(r)) return;
    var pid = pidOf(r), t = s(r.title || r.name), k = r.groupId ? 'g:' + pid + ':' + s(r.groupId) : (SE_RX.test(t) ? 'se:' + pid + '|' + low(baseTitle(t)) + '|' + low(whoOf(r)) : 'r:' + s(r.id || (pid + t + r.date)));
    if (!G[k]) { G[k] = { key: k, pid: pid, rows: [] }; order.push(k); }
    G[k].rows.push(r);
  });
  var out = order.map(function(k){
    var b = G[k], r0 = b.rows[0], t = baseTitle(r0.title || r0.name), a = '', e = '', pend = null, locks = {};
    b.rows.forEach(function(r){ var x = d10(r.date), y = endOf(r) || x; if (!a || x < a) a = x; if (!e || y > e) e = y; if (r.pendingMove && r.pendingMove.status === 'waiting_pm') pend = r.pendingMove; var lw = lockWhy(r); if (lw) locks[lw] = 1; });
    b.rows.sort(function(x, y){ return d10(x.date) < d10(y.date) ? -1 : 1; });
    var typ = low(r0.type || r0.kind);
    var pa = '', pb = '';
    if (pend) { b.rows.forEach(function(r){ var m = r.pendingMove; if (!m) return; var x = d10(m.date) || d10(r.date), y = d10(m.end) || x; if (!pa || x < pa) pa = x; if (!pb || y > pb) pb = y; }); }
    return { key: k, pid: b.pid, ids: b.rows.map(function(r){ return s(r.id); }), rows: b.rows, title: t, who: whoOf(r0), sub: !!subName(r0) || !!s(r0.schedSubId || r0.subId), a: a, b: e,
      multi: b.rows.length > 1, ms: a === e && (/inspection|milestone|delivery/.test(typ) || MS_RX.test(t)), color: colorOf(r0, t), tent: r0.scope === 'tentative' || r0.tentative === true,
      lock: locks.completed ? 'completed' : locks.locked ? 'locked' : locks.sub ? 'sub' : '', pend: pend ? { a: pa, b: pb, by: s(pend.by), at: s(pend.at) } : null,
      by: b.rows.map(function(r){ return [s(r.assignee), s(r.by), s(r.schedFor)]; }), cardKey: pend ? s(pend.cardKey) : '' };
  });
  MEMO = { sig: key2, bars: out }; return out;
}
function jobs(){
  var J = {}, order = [];
  bars().forEach(function(b){ if (!J[b.pid]) { J[b.pid] = { pid: b.pid, bars: [] }; order.push(b.pid); } J[b.pid].bars.push(b); });
  return order.map(function(pid){
    var j = J[pid], p = proj(pid); j.p = p; j.name = s(p && (p.name || p.title)) || 'Job ' + pid; j.po = s(p && (p.autoPO || p.po)); j.pm = pmName(p);
    j.bars.sort(function(x, y){ return x.a < y.a ? -1 : x.a > y.a ? 1 : x.title.localeCompare(y.title); });
    j.a = j.bars.reduce(function(m, b){ return !m || b.a < m ? b.a : m; }, ''); j.b = j.bars.reduce(function(m, b){ return !m || b.b > m ? b.b : m; }, '');
    return j;
  }).filter(function(j){ return !!j.p && !j.p.deleted && !j.p.archived; }).sort(function(x, y){ return x.a < y.a ? -1 : x.a > y.a ? 1 : x.name.localeCompare(y.name); });
}

/* ═════ the Schedule page (the React screen: h1 "Schedule" → title block → header row) ═════ */
var ROOT = D.documentElement;
function schedH1(){
  if (view() !== 'schedule' || ROOT.classList.contains('_fieldmode')) return null;
  var main = D.querySelector('#root main') || D.querySelector('main'); if (!main) return null;
  return [].filter.call(main.querySelectorAll('h1'), function(h){ return /^Schedule\b/.test(s(h.textContent)) && !h.closest('.gcsub-sheet,#gcss-sheet,[role="dialog"]') && vis(h); })[0] || null;
}
function hdrOf(h1){ var t = h1.parentNode, h = t && t.parentNode; return h && h.tagName === 'DIV' ? h : null; }
function viewAsSel(hdr){ return [].filter.call(hdr.querySelectorAll('select'), function(x){ return !!x.querySelector('option[value="__all"]'); })[0] || null; }
var TAB = [[/assigned items/i, 'mine'], [/private items/i, 'personal'], [/active jobs only/i, 'company'], [/bidding/i, 'tentative'], [/everyone's personal|all items/i, 'all']];
function scopeTab(hdr){
  var on = [].filter.call(hdr.querySelectorAll('button[title]'), function(b){ return TAB.some(function(t){ return t[0].test(b.title); }) && (+getComputedStyle(b).fontWeight >= 600); })[0];
  if (!on) return 'all';
  for (var i = 0; i < TAB.length; i++) if (TAB[i][0].test(on.title)) return TAB[i][1];
  return 'all';
}
/* the list's own pieces (year, months, the table) — hidden while the Job board shows */
function listParts(hdr){
  var kids = [].slice.call(hdr.children), mi = -1, out = [];
  kids.forEach(function(k, i){ if (mi < 0 && [].some.call(k.querySelectorAll(':scope > button'), function(b){ return /^Jan\b/.test(s(b.textContent)); })) mi = i; });
  if (mi < 0) { var tb = hdr.querySelector('table'); if (tb) { var w = tb; while (w && w.parentNode !== hdr) w = w.parentNode; if (w) out.push(w); } return out; }
  if (mi > 0 && /^\d{4}$/.test(s(kids[mi - 1].textContent))) out.push(kids[mi - 1]);
  out.push(kids[mi]);
  for (var i = mi + 1; i < kids.length; i++) { var k = kids[i]; if (k.id === 'gc-sched-subbtns' || k.id === 'gc-jb' || k.id === 'gc-jb-switch' || k.hasAttribute('data-gc-keep')) continue; out.push(k); }
  return out;
}

/* ── state ── */
var S = { v: '', focus: '', zoom: '2w', start: monday(today()), pm: '', card: '', msg: '', undo: null };
function prefKey(){ return 'gc_sched_view:' + (myEmail() || 'me'); }
function getPref(){ try { return W.localStorage.getItem(prefKey()) === 'board' ? 'board' : 'list'; } catch (e) { return 'list'; } }
function setPref(v){ try { W.localStorage.setItem(prefKey(), v); } catch (e) {} }
function curView(){ if (!S.v) S.v = getPref(); return S.v; }

function css(){
  if (D.getElementById('gc-jb-css')) return;
  var st = D.createElement('style'); st.id = 'gc-jb-css'; st.setAttribute('data-gc-keep', '1');
  var B = '#2563eb';
  st.textContent = 'html.gc-jb-on [data-jb-list]{display:none!important}'
    + '#gc-jb-switch{display:inline-flex;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#fff;margin-left:6px;vertical-align:middle;flex:none}'
    + '#gc-jb-switch button{border:0;background:#fff;color:#0f172a;font:600 12px Inter,Arial,sans-serif;padding:5px 10px;cursor:pointer;min-height:30px;white-space:nowrap}'
    + '#gc-jb-switch button+button{border-left:1px solid #cbd5e1}#gc-jb-switch button[aria-pressed="true"]{background:' + B + ';color:#fff}'
    + '.gc-jb-whole{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:6px;padding:2px 6px;font:600 11px Inter,Arial,sans-serif;cursor:pointer;margin-left:4px;white-space:nowrap}.gc-jb-whole:hover{border-color:' + B + ';color:' + B + '}'
    + '#gc-jb{flex:1 1 100%;width:100%;min-width:0;box-sizing:border-box;font:13px Inter,Arial,sans-serif;color:#0f172a;margin:4px 0 8px}'
    + '#gc-jb .jb-top{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}'
    + '#gc-jb .jb-top b.t{font-size:14px;margin-right:4px}'
    + '#gc-jb .pill,#gc-jb select{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:5px 10px;font:600 12px Inter,Arial,sans-serif;cursor:pointer;min-height:32px;box-sizing:border-box}'
    + '#gc-jb .pill[aria-pressed="true"]{background:' + B + ';border-color:' + B + ';color:#fff}#gc-jb .seg{display:inline-flex}#gc-jb .seg .pill{border-radius:0;margin-left:-1px}#gc-jb .seg .pill:first-child{border-radius:8px 0 0 8px;margin-left:0}#gc-jb .seg .pill:last-child{border-radius:0 8px 8px 0}'
    + '#gc-jb .chip{display:inline-flex;align-items:center;gap:6px;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;border-radius:999px;padding:4px 6px 4px 10px;font-weight:700;font-size:12px}#gc-jb .chip button{border:0;background:#fff;color:#1d4ed8;border-radius:999px;padding:2px 8px;font:700 11px Inter,Arial,sans-serif;cursor:pointer}'
    + '#gc-jb .wait{background:#fef3c7;border:1px solid #fcd34d;color:#92400e;border-radius:999px;padding:4px 10px;font-weight:700;font-size:12px}'
    + '#gc-jb .board{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;position:relative}'
    + '#gc-jb .scr{overflow-x:auto;overflow-y:visible;-webkit-overflow-scrolling:touch}'
    + '#gc-jb .row{display:flex;border-top:1px solid #f1f5f9;min-height:34px}#gc-jb .row.job{background:#f8fafc;border-top:1px solid #e2e8f0}#gc-jb .row.hd{border-top:0;border-bottom:1px solid #e2e8f0;position:relative}'
    + '#gc-jb .l{position:sticky;left:0;z-index:3;flex:none;box-sizing:border-box;padding:5px 10px;display:flex;flex-direction:column;justify-content:center;background:#fff;border-right:1px solid #e2e8f0;min-width:0}'
    + '#gc-jb .row.job .l{background:#f8fafc}#gc-jb .l .n{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gc-jb .l small{color:#64748b;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#gc-jb .l.sub{padding-left:24px}#gc-jb .l .tk{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gc-jb .row.hd .l{font-weight:700;color:#4b5563}'
    + '#gc-jb .jbpo{font-family:ui-monospace,monospace;background:#e0e7ff;color:#1d4ed8;border-radius:5px;padding:0 5px;font-size:11px;width:fit-content}'
    + '#gc-jb .tl{position:relative;flex:none;background-image:linear-gradient(to right,#eef2f7 1px,transparent 1px)}'
    + '#gc-jb .tl i{position:absolute;top:0;bottom:0;pointer-events:none}#gc-jb .tl i.we{background:#f8fafc}#gc-jb .row.job .tl i.we{background:#f1f5f9}#gc-jb .tl i.td{width:2px;background:' + B + ';opacity:.45;z-index:1}'
    + '#gc-jb .d{position:absolute;top:0;bottom:0;text-align:center;font-size:11px;color:#4b5563;display:flex;flex-direction:column;justify-content:center;line-height:1.25;overflow:hidden}#gc-jb .d.we{background:#f8fafc}#gc-jb .d.td{background:#dbeafe;color:#1d4ed8}'
    + '#gc-jb .bar{position:absolute;top:6px;height:22px;border-radius:6px;color:#fff;font:600 11px Inter,Arial,sans-serif;padding:3px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;z-index:2;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:pan-x pan-y}'
    + '#gc-jb .bar.can{cursor:grab}#gc-jb .bar.drag{cursor:grabbing;opacity:.85;box-shadow:0 4px 12px rgba(15,23,42,.25)}#gc-jb .bar.tent{background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.25) 0 6px,transparent 6px 12px)}'
    + '#gc-jb .bar.job{background:#cbd5e1;color:#0f172a;font-weight:700;cursor:default}#gc-jb .bar.cl{border-top-left-radius:0;border-bottom-left-radius:0}#gc-jb .bar.cr{border-top-right-radius:0;border-bottom-right-radius:0}'
    + '#gc-jb .bar .h{position:absolute;right:0;top:0;bottom:0;width:8px;cursor:ew-resize;background:rgba(255,255,255,.35)}'
    + '#gc-jb .bar.ms{width:18px!important;height:18px;top:8px;padding:0;border-radius:3px;transform:rotate(45deg);overflow:visible}#gc-jb .msl{position:absolute;top:8px;font:600 11px Inter,Arial,sans-serif;color:#374151;white-space:nowrap;pointer-events:none;z-index:2}'
    + '#gc-jb .ghost{position:absolute;top:4px;height:26px;border:2px dashed #d97706;border-radius:7px;background:rgba(254,243,199,.6);color:#92400e;font:700 10px Inter,Arial,sans-serif;padding:5px 6px;box-sizing:border-box;white-space:nowrap;overflow:hidden;z-index:1;pointer-events:none}'
    + '#gc-jb .empty{padding:24px;text-align:center;color:#64748b}'
    + '#gc-jb .foot{font-size:11.5px;color:#64748b;margin-top:6px}'
    + '#gc-jb-card{position:fixed;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));background:#fff;border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 18px 40px rgba(15,23,42,.22);z-index:2147482100;font:13px Inter,Arial,sans-serif;color:#0f172a;padding:14px 16px;box-sizing:border-box}'
    + '#gc-jb-card .hd{display:flex;gap:8px;align-items:flex-start}#gc-jb-card .hd b{flex:1;font-size:15px}#gc-jb-card .x{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;font:700 13px Inter,Arial,sans-serif}'
    + '#gc-jb-card .m{color:#4b5563;margin:3px 0}#gc-jb-card .sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:middle}'
    + '#gc-jb-card .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}#gc-jb-card .acts button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 10px;font:600 12px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}'
    + '#gc-jb-card .acts button.go{background:' + B + ';border-color:' + B + ';color:#fff}#gc-jb-card .note{background:#fef3c7;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:6px 8px;margin-top:8px;font-size:12px}#gc-jb-card .info{background:#f1f5f9;border-radius:8px;padding:6px 8px;margin-top:8px;font-size:12px;color:#374151}'
    + '#gc-jb-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#fff;border:1px solid #cbd5e1;box-shadow:0 10px 30px rgba(15,23,42,.2);border-radius:10px;padding:9px 12px;z-index:2147482200;font:600 13px Inter,Arial,sans-serif;color:#0f172a;display:flex;gap:10px;align-items:center;max-width:calc(100vw - 24px);box-sizing:border-box}#gc-jb-toast button{border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:4px 9px;font:700 12px Inter,Arial,sans-serif;cursor:pointer;white-space:nowrap}'
    + '#gc-jb-sheet{position:fixed;inset:0;background:#f8fafc;z-index:2147482000;overflow:auto;padding:0 12px 24px;box-sizing:border-box;-webkit-overflow-scrolling:touch}#gc-jb-sheet .sh-hd{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;background:#f8fafc;padding:10px 0;font:800 16px Inter,Arial,sans-serif;color:#0f172a}#gc-jb-sheet .sh-hd b{flex:1}#gc-jb-sheet .sh-hd button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:36px}#gc-jb-sheet #gc-jb .jb-top b.t{display:none}'
    + '@media (max-width:640px){#gc-jb .jb-top{gap:4px}#gc-jb .pill,#gc-jb select{padding:4px 8px;min-height:30px;font-size:11.5px}#gc-jb-card{right:0;left:0;bottom:0;width:100vw;border-radius:16px 16px 0 0}#gc-jb .l.sub{padding-left:14px}#gc-jb .l{padding:4px 8px}}';
  D.head.appendChild(st);
}

/* ── toast (in-page; never alert / confirm / prompt) ── */
function toast(msg, act){
  var t = D.getElementById('gc-jb-toast'); if (t) t.remove();
  t = D.createElement('div'); t.id = 'gc-jb-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status');
  t.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button type="button" data-jb-tact>' + esc(act.label) + '</button>' : '') + '<button type="button" data-jb-tx aria-label="Close">✕</button>';
  D.body.appendChild(t);
  t.addEventListener('click', function(e){ var b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-jb-tact') && act) act.fn(); t.remove(); });
  later(function(){ if (t.parentNode) t.remove(); }, act ? 12000 : 6000);
}

/* ═════ filters (👁 View As, the scope tab, the PM filter, one job) ═════ */
function visibleJobs(hdr){
  var L = jobs();
  if (S.focus) return L.filter(function(j){ return j.pid === String(S.focus); });
  var sel = hdr ? viewAsSel(hdr) : null, who = low((sel && sel.value && sel.value !== '__all') ? sel.value : myName()), tab = hdr ? scopeTab(hdr) : 'all';
  if (tab === 'personal') return [];
  L = L.filter(function(j){
    if (tab === 'mine' && !(onJob(j.p, who) || j.bars.some(function(b){ return b.by.some(function(x){ return x.some(function(n){ return low(n) === who; }); }); }))) return false;
    if (tab === 'tentative' && !j.bars.some(function(b){ return b.tent; })) return false;
    if (tab === 'company' && !j.bars.some(function(b){ return !b.tent; })) return false;
    if (S.pm && low(j.pm) !== low(S.pm)) return false;
    return true;
  });
  return L;
}
function rangeOf(list){
  if (S.zoom === 'fit') {
    var a = '', b = ''; list.forEach(function(j){ if (!a || j.a < a) a = j.a; if (!b || j.b > b) b = j.b; });
    if (!a) a = b = today();
    var st = addCal(a, -1 + (S.shift || 0)), n = Math.max(7, calDiff(a, b) + 3);
    return { a: st, n: n };
  }
  return { a: S.start, n: S.zoom === 'week' ? 7 : S.zoom === 'month' ? 35 : 14 };
}
var MINW = { week: 92, '2w': 56, month: 26, fit: 26 };

/* ═════ draw ═════ */
function barHtml(b, R, W2, edit, isJob){
  var a = b.a, e = b.b, last = addCal(R.a, R.n - 1);
  if (e < R.a || a > last) return '';
  var i0 = Math.max(0, calDiff(R.a, a)), i1 = Math.min(R.n - 1, calDiff(R.a, e)), cl = a < R.a, cr = e > last;
  var left = i0 * W2 + 2, w = (i1 - i0 + 1) * W2 - 4;
  if (isJob) return '<div class="bar job' + (cl ? ' cl' : '') + (cr ? ' cr' : '') + '" style="left:' + left + 'px;width:' + w + 'px" title="' + esc(b.title + ' · ' + md(a) + ' → ' + md(e)) + '">' + (cl ? '◀ ' : '') + esc(b.title) + '</div>';
  var lab = b.title + (b.who ? ' · ' + b.who : ''), tip = lab + ' · ' + md(a) + (e !== a ? ' → ' + md(e) : '') + (b.lock === 'completed' ? ' · ✅ done' : b.lock === 'sub' ? ' · the sub’s own day' : b.lock ? ' · 🔒 locked' : '');
  var h = '';
  if (b.ms) {
    h = '<div class="bar ms' + (edit && !b.lock ? ' can' : '') + '" data-jb-k="' + esc(b.key) + '" style="left:' + (i0 * W2 + W2 / 2 - 9) + 'px;background:' + b.color + '" title="' + esc(tip) + '" role="button" tabindex="0" aria-label="' + esc(tip) + '"></div>'
      + '<span class="msl" style="left:' + (i0 * W2 + W2 / 2 + 14) + 'px">' + esc(lab) + '</span>';
  } else {
    h = '<div class="bar' + (edit && !b.lock ? ' can' : '') + (b.tent ? ' tent' : '') + (cl ? ' cl' : '') + (cr ? ' cr' : '') + '" data-jb-k="' + esc(b.key) + '" style="left:' + left + 'px;width:' + w + 'px;background:' + b.color + '" title="' + esc(tip) + '" role="button" tabindex="0">'
      + (cl ? '◀ ' : '') + (b.lock === 'completed' ? '✅ ' : b.lock ? '🔒 ' : '') + (b.pend ? '⏳ ' : '') + esc(lab) + (edit && !b.lock && !b.multi && !cr ? '<span class="h" data-jb-h></span>' : '') + '</div>';
  }
  if (b.pend && b.pend.a) {
    var g0 = calDiff(R.a, b.pend.a), g1 = calDiff(R.a, b.pend.b || b.pend.a);
    if (g1 >= 0 && g0 < R.n) { g0 = Math.max(0, g0); g1 = Math.min(R.n - 1, g1); h += '<div class="ghost" style="left:' + (g0 * W2 + 1) + 'px;width:' + ((g1 - g0 + 1) * W2 - 2) + 'px">⏳ waiting for PM · ' + esc(md(b.pend.a)) + '</div>'; }
  }
  return h;
}
function stripes(R, W2){
  var h = '', td = today();
  for (var i = 0; i < R.n; i++) { var d = addCal(R.a, i), g = dt(d).getDay(); if (g === 0 || g === 6) h += '<i class="we" style="left:' + (i * W2 + 1) + 'px;width:' + (W2 - 1) + 'px"></i>'; if (d === td) h += '<i class="td" style="left:' + (i * W2 + Math.round(W2 / 2)) + 'px"></i>'; }
  return h;
}
function render(box, hdr){
  var list = visibleJobs(hdr), R = rangeOf(list), phone = (box.clientWidth || W.innerWidth) < 640;
  var bw = box.clientWidth || W.innerWidth, LW = phone ? Math.min(132, Math.max(92, Math.round(bw * 0.36))) : 250, avail = Math.max(160, bw - LW - 2), W2 = Math.max(MINW[S.zoom] || 40, Math.floor(avail / R.n));
  var TW = R.n * W2, td = today(), pms = {}, pend = 0;
  jobs().forEach(function(j){ if (j.pm) pms[j.pm] = 1; j.bars.forEach(function(b){ if (b.pend && canApprove(j.p)) pend++; }); });
  var fj = S.focus ? (jobs().filter(function(j){ return j.pid === String(S.focus); })[0] || null) : null;
  var last = addCal(R.a, R.n - 1);
  var h = '<div class="jb-top"><b class="t">📊 Job board</b>';
  if (S.focus) h += '<span class="chip" data-jb-chip>Showing: ' + esc(fj ? fj.name : (s((proj(S.focus) || {}).name) || 'this job')) + '<button type="button" data-jb-a="all">✕ show all</button></span>';
  h += '<button type="button" class="pill" data-jb-a="prev" title="A week earlier" aria-label="A week earlier">◀</button><button type="button" class="pill" data-jb-a="today">' + esc(md(R.a) + ' – ' + md(last)) + '</button><button type="button" class="pill" data-jb-a="next" title="A week later" aria-label="A week later">▶</button>';
  h += '<span class="seg">' + [['week', 'Week'], ['2w', '2 weeks'], ['month', 'Month']].concat(S.focus ? [['fit', 'Fit job']] : []).map(function(z){ return '<button type="button" class="pill" data-jb-z="' + z[0] + '" aria-pressed="' + (S.zoom === z[0]) + '">' + z[1] + '</button>'; }).join('') + '</span>';
  if (!S.focus && !(window._gcPMNoCo && window._gcPMNoCo.on())) h += '<select data-jb-pm aria-label="Filter by PM"><option value="">Filter: All PMs</option>' + Object.keys(pms).sort().map(function(n){ return '<option value="' + esc(n) + '"' + (low(S.pm) === low(n) ? ' selected' : '') + '>PM: ' + esc(n) + '</option>'; }).join('') + '</select>';
  if (pend) h += '<span class="wait" title="Sub date changes waiting for your approval — click the ⏳ bar">⏳ ' + pend + ' sub date change' + (pend === 1 ? '' : 's') + ' waiting for you</span>';
  h += '</div><div class="board"><div class="scr"><div class="in" style="width:' + (LW + TW) + 'px">';
  h += '<div class="row hd"><div class="l" style="width:' + LW + 'px">Job / task</div><div class="tl" style="width:' + TW + 'px;height:40px;background-size:' + W2 + 'px 100%">';
  for (var i = 0; i < R.n; i++) { var d = addCal(R.a, i), x = dt(d), g = x.getDay(), small = W2 < 40; h += '<div class="d' + (g === 0 || g === 6 ? ' we' : '') + (d === td ? ' td' : '') + '" style="left:' + (i * W2) + 'px;width:' + W2 + 'px"' + (d === td ? ' data-jb-today' : '') + '><b>' + (small ? DOW[g].charAt(0) : DOW[g]) + '</b>' + (x.getMonth() + 1) + '/' + x.getDate() + '</div>'; }
  h += '</div></div>';
  if (!list.length) {
    var tab = hdr ? scopeTab(hdr) : 'all';
    h += '<div class="empty">' + (tab === 'personal' ? 'Personal items are not jobs — pick 👤 My Schedule' + (window._gcPMNoCo && window._gcPMNoCo.on() ? '' : ', 🏢 Active Company or 👁 Everything') + ' to see the Job board.' : 'No scheduled jobs here' + (S.pm ? ' for PM ' + esc(S.pm) : '') + '. Only real schedule entries show (not suggestions or automatic markers).') + '</div>';
  }
  var bg = stripes(R, W2);
  list.forEach(function(j){
    var ed = canEdit(j.p);
    h += '<div class="row job" data-jb-pid="' + esc(j.pid) + '"><div class="l" style="width:' + LW + 'px">' + (j.po ? '<span class="jbpo">' + esc(j.po) + '</span>' : '') + '<span class="n" title="' + esc(j.name) + '">' + esc(j.name) + '</span><small>' + (j.pm ? 'PM ' + esc(j.pm) : 'no PM set') + ' · ' + esc(md(j.a)) + ' → ' + esc(md(j.b)) + '</small></div>'
      + '<div class="tl" style="width:' + TW + 'px;background-size:' + W2 + 'px 100%">' + bg + barHtml({ title: j.name, a: j.a, b: j.b }, R, W2, false, true) + '</div></div>';
    j.bars.forEach(function(b){
      h += '<div class="row" data-jb-row="' + esc(b.key) + '"><div class="l sub" style="width:' + LW + 'px"><span class="tk" title="' + esc(b.title) + '">' + esc(b.title) + '</span><small>' + esc(b.who || '—') + '</small></div>'
        + '<div class="tl" style="width:' + TW + 'px;background-size:' + W2 + 'px 100%">' + bg + barHtml(b, R, W2, ed, false) + '</div></div>';
    });
  });
  h += '</div></div></div><div class="foot">Grey bar = whole job; colored bars = entries (sub / crew / person), diamonds = inspections and material drops. '
    + (list.some(function(j){ return canEdit(j.p); }) ? 'Click a bar to open it; drag it to move its dates, drag its right end to change its length (on a phone: tap, then ◀ ▶). A sub’s new dates wait for the job’s PM. Nobody is told automatically.' : 'Click a bar to open it.') + '</div>';
  var sig = h + '|' + LW + '|' + W2;
  if (box.__sig !== sig) {
    var sc = box.querySelector('.scr'), sl = sc ? sc.scrollLeft : 0, first = !box.__sig;
    box.innerHTML = h; box.__sig = sig; box.__W2 = W2; box.__R = R;
    var sc2 = box.querySelector('.scr');
    if (sc2) { if (!first && box.__keepScroll) sc2.scrollLeft = sl; box.__keepScroll = true; }
  }
}

/* ═════ moving dates ═════ */
function barByKey(k){ return bars().filter(function(b){ return b.key === k; })[0] || null; }
function writeSched(fn, why){
  try { var fg = W.__gcFG; if (fg && fg.dirty) fg.dirty.schedule = Date.now(); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why || 'schedule'); } catch (e) {}
  var save = function(out){ try { if (W._crm) W._crm.schedule = out; } catch (e) {} try { if (W.idbSet) W.idbSet('schedule', out); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e) {} return out; };
  var done = false;
  try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ var out = fn(Array.isArray(prev) ? prev.slice() : sched().slice()); done = true; return save(out); }); } catch (e) {}
  if (!done) save(fn(sched().slice()));
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  MEMO.sig = '';
}
/* the new dates of each row of a bar: a2 / b2 are the bar's new start / end */
function rowMoves(b, a2, b2){
  var dA = calDiff(b.a, a2), dB = calDiff(b.b, b2);
  return b.rows.map(function(r){
    var a = d10(r.date), e = endOf(r), na, ne;
    if (b.multi) { na = addCal(a, dA); ne = e ? addCal(e, dA) : ''; }
    else { na = a2; ne = b2 > a2 ? b2 : ''; if (dA === dB) { na = addCal(a, dA); ne = e ? addCal(e, dA) : (b2 > a2 ? b2 : ''); } }
    return { id: s(r.id), t: s(r.title), a: a, b: e, a2: na, b2: ne };
  });
}
function commit(key, a2, b2){
  var b = barByKey(key); if (!b) return { ok: false, why: 'gone' };
  var p = proj(b.pid);
  if (!canEdit(p)) { toast('Only admins, the office and this job’s PM / APM change its dates.'); return { ok: false, why: 'role' }; }
  if (!d10(a2) || !d10(b2) || b2 < a2) return { ok: false, why: 'dates' };
  if (a2 === b.a && b2 === b.b) return { ok: false, why: 'same' };
  if (b.lock === 'completed' || b.lock === 'locked') { toast((b.lock === 'completed' ? '✅ ' : '🔒 ') + b.title + ' is ' + b.lock + ' — it does not move.'); return { ok: false, why: b.lock }; }
  if (b.lock === 'sub') {
    toast('📅 ' + b.title + ' is the sub’s own day — ask the sub to move it (their new pick waits for the PM).', W._gcSubSched && W._gcSubSched.open ? { label: '📨 Ask to move', fn: function(){ try { W._gcSubSched.open(b.pid); } catch (e) {} } } : null);
    return { ok: false, why: 'sub' };
  }
  var moves = rowMoves(b, a2, b2), at = nowIso(), by = myName(), map = {};
  moves.forEach(function(m){ map[m.id] = m; });
  if (b.sub && !isJobPm(p)) {
    /* a sub's dates: waits for the job's PM (DECISIONS #3 Q2) — the dates stay until the PM approves */
    var ck = cardKeyOf(b);
    writeSched(function(list){ return list.map(function(r){ var m = r && map[s(r.id)]; if (!m || pidOf(r) !== b.pid) return r; return Object.assign({}, r, { pendingMove: { status: 'waiting_pm', date: m.a2, end: m.b2, from: m.a, fromEnd: m.b, by: by, at: at, via: 'job board', cardKey: ck }, updatedAt: at }); }); }, 'sub date change waits for the PM');
    S.lastCard = addCard(ck, b, p, a2, b2, by);   /* one Approvals card for the job's PM (the board and the inbox both decide it) */
    toast('⏳ Sent to ' + (pmName(p) || 'the PM') + ' — ' + b.title + ' keeps its dates until the PM approves. Nobody else is told.');
    paint(); return { ok: true, pending: true };
  }
  var SP = W._gcSchedPlus, tok = null, days = calDiff(b.a, a2) || calDiff(b.b, b2);
  if (SP && typeof SP.applyMoves === 'function') {
    try { tok = SP.applyMoves(b.pid, moves.map(function(m){ return { id: m.id, t: m.t, a: m.a, b: m.b, a2: m.a2, b2: m.b2, how: 'move' }; }), { title: b.title, days: days, unit: 'cal', reason: 'Moved on the Job board', kind: 'jobboard' }); } catch (e) { tok = null; }
    MEMO.sig = '';
  }
  if (!tok) writeSched(function(list){ return list.map(function(r){ var m = r && map[s(r.id)]; if (!m || pidOf(r) !== b.pid) return r; return Object.assign({}, r, { date: m.a2 + s(r.date).slice(10), endDateSch: m.b2, movedBy: by, movedAt: at, updatedAt: at }); }); }, 'schedule moved on the job board');
  S.undo = { tok: tok, moves: moves, pid: b.pid };
  toast('📅 ' + b.title + ': ' + md(a2) + (b2 !== a2 ? ' → ' + md(b2) : '') + ' — saved. Nobody is told.', { label: '↩ Undo', fn: undoLast });
  paint(); return { ok: true };
}
function undoLast(){
  var u = S.undo; if (!u) return; S.undo = null;
  if (u.tok && W._gcSchedPlus && W._gcSchedPlus.undo) { try { W._gcSchedPlus.undo(u.tok); } catch (e) {} }
  else { var map = {}; u.moves.forEach(function(m){ map[m.id] = m; }); writeSched(function(list){ return list.map(function(r){ var m = r && map[s(r.id)]; return m ? Object.assign({}, r, { date: m.a + s(r.date).slice(10), endDateSch: m.b, updatedAt: nowIso() }) : r; }); }, 'job board move undone'); }
  MEMO.sig = ''; paint(); toast('↩ Moved back.');
}
function decide(key, yes){
  var b = barByKey(key); if (!b || !b.pend) return false; var p = proj(b.pid);
  if (!canApprove(p)) { toast('Only an admin or this job’s PM / APM (the office when the job has no PM) decides a sub’s new dates.'); return false; }
  var at = nowIso(), by = myName(), ids = {}; b.ids.forEach(function(id){ ids[id] = 1; });
  writeSched(function(list){ return list.map(function(r){
    if (!r || !ids[s(r.id)] || !r.pendingMove) return r;
    var m = r.pendingMove, rec = { status: yes ? 'approved' : 'declined', date: m.date, end: m.end, by: m.by, at: m.at, decidedBy: by, decidedAt: at };
    var o = Object.assign({}, r, { pendingMove: null, lastDateChange: rec, updatedAt: at });
    if (yes) { o.date = d10(m.date) + s(r.date).slice(10); o.endDateSch = d10(m.end); o.movedBy = by; o.movedAt = at; }
    return o; }); }, yes ? 'sub date change approved' : 'sub date change declined');
  if (b.cardKey) S.lastCard = ibCall({ op: 'act', key: b.cardKey, decision: yes ? 'approve' : 'reject', device: 'job board' });   /* the Approvals card closes too */
  toast(yes ? '✅ Approved — ' + b.title + ' moved to ' + md(b.pend.a) + '.' : '✖ Declined — ' + b.title + ' keeps its dates.');
  S.card = yes ? key : ''; paint(); return true;
}

/* ── the entry card ── */
function card(){
  var el = D.getElementById('gc-jb-card'), b = S.card ? barByKey(S.card) : null;
  if (!b || !(S.sheet || (curView() === 'board' && schedH1()))) { if (el) el.remove(); if (!b) S.card = ''; return; }
  var p = proj(b.pid), ed = canEdit(p) && !b.lock, n = calDiff(b.a, b.b) + 1;
  var h = '<div class="hd"><b><span class="sw" style="background:' + b.color + '"></span>' + esc(b.title) + '</b><button type="button" class="x" data-jb-c="x" aria-label="Close">✕</button></div>'
    + '<div class="m">' + esc(s(p && p.name)) + (p && p.autoPO ? ' · PO ' + esc(p.autoPO) : '') + '</div>'
    + '<div class="m">📅 ' + esc(md(b.a)) + (b.b !== b.a ? ' → ' + esc(md(b.b)) + ' (' + n + ' days)' : '') + '</div>'
    + '<div class="m">👷 ' + esc(b.who || 'nobody assigned') + (b.tent ? ' · 📋 tentative' : '') + '</div>';
  if (b.lock === 'completed') h += '<div class="info">✅ Completed — it does not move.</div>';
  else if (b.lock === 'locked') h += '<div class="info">🔒 Locked — it does not move.</div>';
  else if (b.lock === 'sub') h += '<div class="info">📅 The sub entered this day in their portal — ask them to move it (their new pick waits for the PM).</div>';
  if (b.pend) {
    h += '<div class="note">⏳ Waiting for ' + esc(pmName(p) || 'the PM') + ': move to ' + esc(md(b.pend.a)) + (b.pend.b && b.pend.b !== b.pend.a ? ' → ' + esc(md(b.pend.b)) : '') + (b.pend.by ? ' (asked by ' + esc(b.pend.by) + ')' : '') + '. The current dates stay until approved.</div>';
  }
  h += '<div class="acts">';
  if (b.pend && canApprove(p)) h += '<button type="button" class="go" data-jb-c="ok">✅ Approve</button><button type="button" data-jb-c="no">✖ Decline</button>';
  if (ed) {
    h += '<button type="button" data-jb-c="m-1" aria-label="One day earlier">◀ 1 day</button><button type="button" data-jb-c="m1" aria-label="One day later">1 day ▶</button>';
    if (!b.multi && !b.ms) h += '<button type="button" data-jb-c="e-1" aria-label="End one day sooner">End −1</button><button type="button" data-jb-c="e1" aria-label="End one day later">End +1</button>';
  }
  if (b.lock === 'sub' && W._gcSubSched && W._gcSubSched.open) h += '<button type="button" data-jb-c="ask">📨 Ask to move</button>';
  h += '<button type="button" data-jb-c="edit">✏️ Edit entry</button><button type="button" data-jb-c="job">📂 Open job</button></div>';
  if (ed && b.sub && !isJobPm(p)) h += '<div class="info">A change to a sub’s dates waits for the job’s PM.</div>';
  if (!el) { el = D.createElement('div'); el.id = 'gc-jb-card'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Schedule entry'); D.body.appendChild(el); }
  if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
}
function openEntry(b){
  /* the list's own editor: switch to the list, find the row (title + date + job), press its ✏️ */
  var r = b.rows[0]; setView('list');
  var want = dt(d10(r.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), title = s(r.title), tries = 0;
  (function look(){
    var h1 = schedH1(), hdr = h1 && hdrOf(h1); if (!hdr) return;
    var tr = [].filter.call(hdr.querySelectorAll('tbody tr'), function(x){ var t = s(x.textContent); return t.indexOf(title) >= 0 && t.indexOf(want) >= 0 && (!x.querySelector('[data-gc-joblink]') || x.querySelector('[data-gc-joblink="' + b.pid + '"]')); })[0];
    var ed = tr && [].filter.call(tr.querySelectorAll('button'), function(x){ return x.title === 'Edit' || s(x.textContent) === '✏️'; })[0];
    if (ed) { ed.click(); try { tr.scrollIntoView({ block: 'center' }); } catch (e) {} return; }
    if (tries === 1) { var all = [].filter.call(hdr.querySelectorAll('button'), function(x){ return s(x.textContent) === 'All'; })[0]; if (all) all.click(); }
    if (++tries < 6) later(look, 250); else toast('Could not find “' + title + '” in the list — check the tab / month filter.');
  })();
}
function openJob(pid){
  var x = D.createElement('span'); x.setAttribute('data-gc-joblink', pid); x.style.display = 'none'; var h = schedH1(), hdr = h && hdrOf(h); (hdr || D.body).appendChild(x);
  try { x.click(); } catch (e) {} later(function(){ x.remove(); }, 50);
}

/* ═════ the page: switch, 📊 Whole job buttons, the board ═════ */
function setView(v, keep){ S.v = v === 'board' ? 'board' : 'list'; if (!keep) setPref(S.v); if (S.v === 'list') { S.card = ''; } paint(); }
/* a phone in field mode (no desk Schedule page): the same board as a full-screen sheet (✕ / Esc close it) */
function openSheet(pid){ S.sheet = true; S.up = false; S.focus = pid ? String(pid) : ''; S.zoom = pid ? 'fit' : '2w'; S.shift = 0; S.start = monday(today()); paint(); }
function closeSheet(){ S.sheet = false; S.card = ''; S.focus = ''; var sh = D.getElementById('gc-jb-sheet'); if (sh) sh.remove(); paint(); }
function sheetPaint(){
  css(); var sh = D.getElementById('gc-jb-sheet');
  if (!sh) { var old = D.getElementById('gc-jb'); if (old) old.remove(); ROOT.classList.remove('gc-jb-on');
    S.up = true; sh = D.createElement('div'); sh.id = 'gc-jb-sheet'; sh.setAttribute('data-gc-keep', '1'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Job board');
    sh.innerHTML = '<div class="sh-hd"><b>📊 Job board</b><button type="button" data-jb-close>✕ Close</button></div><div id="gc-jb"></div>'; D.body.appendChild(sh); }
  var box = sh.querySelector('#gc-jb'); if (!DRAG) render(box, null); card();
}
W.addEventListener('click', function(e){ if (S.sheet && e.target && e.target.closest && e.target.closest('#gc-fh-tabs')) closeSheet(); }, true);   /* patch JBBAR: the bottom bar goes there, the board does not stay on top */
/* field mode: "📊 Job board" next to the home's "My Schedule ›" */
function fieldBtn(){
  var b = D.getElementById('gc-jb-fopen');
  if (!ROOT.classList.contains('_fieldmode')) { if (b) b.remove(); return; }
  if (b && D.body.contains(b) && vis(b)) return;
  var t = [].filter.call(D.querySelectorAll('a,button,span,div'), function(x){ return x.children.length <= 1 && /^My Schedule\s*›$/.test(s(x.textContent)) && vis(x) && !x.closest('#gc-jb-sheet'); })[0];
  if (!t) return;
  if (!b) { css(); b = D.createElement('button'); b.type = 'button'; b.id = 'gc-jb-fopen'; b.setAttribute('data-jb-fopen', ''); b.setAttribute('data-gc-keep', '1'); b.className = 'gc-jb-whole'; b.textContent = '📊 Job board'; b.title = 'Every scheduled job on one board'; }
  t.parentNode.insertBefore(b, t);
}
function open(pid){ if (!schedH1()) { openSheet(pid); return; } S.focus = String(pid); S.zoom = 'fit'; S.shift = 0; S.v = 'board'; setPref('board'); paint(); var b = D.getElementById('gc-jb'); if (b) try { b.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }
var BUSY = false;
function paint(){
  if (BUSY) return; BUSY = true;
  try {
    if (S.sheet && S.up && !D.getElementById('gc-jb-sheet')) { S.sheet = false; S.card = ''; S.focus = ''; }   /* patch JBBAR: taken away by the bottom bar = closed */
    if (S.sheet) { sheetPaint(); return; }
    var osh = D.getElementById('gc-jb-sheet'); if (osh) osh.remove();
    var h1 = schedH1(), hdr = h1 && hdrOf(h1), box = D.getElementById('gc-jb'), sw = D.getElementById('gc-jb-switch');
    if (!hdr) { ROOT.classList.remove('gc-jb-on'); if (box) box.remove(); if (sw) sw.remove(); fieldBtn(); card(); return; }
    css();
    /* the switch, right after 👁 View As */
    var sel = viewAsSel(hdr), host = sel ? sel.parentNode : h1.parentNode;
    if (!sw) { sw = D.createElement('span'); sw.id = 'gc-jb-switch'; sw.setAttribute('data-gc-keep', '1'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Schedule view'); sw.innerHTML = '<button type="button" data-jb-v="list">☰ List</button><button type="button" data-jb-v="board">📊 Job board</button>'; }
    if (sw.parentNode !== host || host.lastElementChild !== sw) host.appendChild(sw);
    var v = curView();
    [].forEach.call(sw.querySelectorAll('button'), function(b){ var on = b.getAttribute('data-jb-v') === v; if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on)); });
    /* 📊 Whole job on every list row that belongs to a job */
    [].forEach.call(hdr.querySelectorAll('tbody tr'), function(tr){
      var jl = tr.querySelector('[data-gc-joblink]'), td = tr.lastElementChild; if (!jl || !td || td.querySelector('.gc-jb-whole')) return;
      var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-jb-whole'; b.setAttribute('data-jb-whole', jl.getAttribute('data-gc-joblink')); b.title = 'See this whole job on the Job board (all its entries, start → finish)'; b.textContent = '📊 Whole job'; td.appendChild(b);
    });
    var parts = listParts(hdr);
    [].forEach.call(hdr.querySelectorAll('[data-jb-list]'), function(x){ if (parts.indexOf(x) < 0) x.removeAttribute('data-jb-list'); });
    parts.forEach(function(x){ if (!x.hasAttribute('data-jb-list')) x.setAttribute('data-jb-list', '1'); });
    if (v !== 'board') { ROOT.classList.remove('gc-jb-on'); if (box) box.remove(); card(); return; }
    ROOT.classList.add('gc-jb-on');
    if (!box) { box = D.createElement('div'); box.id = 'gc-jb'; box.setAttribute('data-gc-keep', '1'); }
    var after = parts.length ? parts[parts.length - 1] : null;
    if (after) { if (after.nextSibling !== box) hdr.insertBefore(box, after.nextSibling); }
    else { var sb = D.getElementById('gc-sched-subbtns'); if (sb && sb.parentNode === hdr) { if (box.nextSibling !== sb) hdr.insertBefore(box, sb); } else if (box.parentNode !== hdr) hdr.appendChild(box); }
    if (!DRAG) render(box, hdr);
    card();
  } catch (e) { W.__gcJbErr = String(e && e.stack || e); }
  finally { BUSY = false; }
}

/* ── drag (mouse / pen; a phone uses the card's ◀ ▶) ── */
var DRAG = null;
D.addEventListener('pointerdown', function(e){
  var el = e.target && e.target.closest ? e.target.closest('#gc-jb .bar[data-jb-k]') : null; if (!el) return;
  var b = barByKey(el.getAttribute('data-jb-k')); if (!b) return;
  var box = D.getElementById('gc-jb'), can = el.classList.contains('can') && e.pointerType !== 'touch' && e.button === 0;
  DRAG = { el: el, b: b, x0: e.clientX, y0: e.clientY, mode: e.target.hasAttribute('data-jb-h') ? 'end' : 'move', W2: (box && box.__W2) || 56, can: can, moved: false, left: parseFloat(el.style.left) || 0, width: parseFloat(el.style.width) || 0, id: e.pointerId };
  if (can) { try { el.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); }
}, true);
D.addEventListener('pointermove', function(e){
  if (!DRAG || e.pointerId !== DRAG.id) return;
  var dx = e.clientX - DRAG.x0;
  if (!DRAG.can) { if (Math.abs(dx) > 8 || Math.abs(e.clientY - DRAG.y0) > 8) DRAG.moved = true; return; }   /* a finger scrolling the board is not a tap */ if (Math.abs(dx) > 4) DRAG.moved = true; if (!DRAG.moved) return;
  var n = Math.round(dx / DRAG.W2); DRAG.n = n; DRAG.el.classList.add('drag');
  if (DRAG.mode === 'end') DRAG.el.style.width = Math.max(DRAG.W2 - 4, DRAG.width + n * DRAG.W2) + 'px';
  else DRAG.el.style.left = (DRAG.left + n * DRAG.W2) + 'px';
}, true);
function endDrag(e, cancel){
  if (!DRAG || (e && e.pointerId !== DRAG.id)) return;
  var d = DRAG; DRAG = null;
  if (cancel) { paint(); return; }
  if (!d.moved) { S.card = d.b.key; card(); return; }
  if (!d.can) return;
  var n = d.n || 0; if (!n) { paint(); return; }
  var b = d.b, a2 = b.a, b2 = b.b;
  if (d.mode === 'end') { b2 = addCal(b.b, n); if (b2 < b.a) b2 = b.a; } else { a2 = addCal(b.a, n); b2 = addCal(b.b, n); }
  var box = D.getElementById('gc-jb'); if (box) box.__sig = '';
  commit(b.key, a2, b2); paint();
}
D.addEventListener('pointerup', function(e){ endDrag(e, false); }, true);
D.addEventListener('pointercancel', function(e){ endDrag(e, true); }, true);

D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-jb-v],[data-jb-whole],[data-jb-close],[data-jb-fopen],#gc-jb [data-jb-a],#gc-jb [data-jb-z],#gc-jb-card [data-jb-c]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  if (t.hasAttribute('data-jb-v')) { var v = t.getAttribute('data-jb-v'); if (v === 'board' && S.v !== 'board') { S.focus = ''; if (S.zoom === 'fit') S.zoom = '2w'; } setView(v); return; }
  if (t.hasAttribute('data-jb-close')) { closeSheet(); return; }
  if (t.hasAttribute('data-jb-fopen')) { openSheet(''); return; }
  if (t.hasAttribute('data-jb-whole')) { open(t.getAttribute('data-jb-whole')); return; }
  if (t.hasAttribute('data-jb-z')) { S.zoom = t.getAttribute('data-jb-z'); S.shift = 0; paint(); return; }
  var a = t.getAttribute('data-jb-a');
  if (a === 'all') { S.focus = ''; S.zoom = '2w'; S.start = monday(today()); paint(); return; }
  if (a === 'prev' || a === 'next') { var k = a === 'prev' ? -7 : 7; if (S.zoom === 'fit') S.shift = (S.shift || 0) + k; else S.start = addCal(S.start, k); paint(); return; }
  if (a === 'today') { S.shift = 0; if (S.zoom === 'fit') S.zoom = '2w'; S.start = monday(today()); paint(); return; }
  var c = t.getAttribute('data-jb-c'), b = S.card ? barByKey(S.card) : null;
  if (c === 'x' || !b) { S.card = ''; card(); return; }
  if (c === 'ok' || c === 'no') { decide(b.key, c === 'ok'); return; }
  if (c === 'm-1' || c === 'm1') { var n = c === 'm1' ? 1 : -1; commit(b.key, addCal(b.a, n), addCal(b.b, n)); return; }
  if (c === 'e-1' || c === 'e1') { var e2 = addCal(b.b, c === 'e1' ? 1 : -1); if (e2 < b.a) return; commit(b.key, b.a, e2); return; }
  if (c === 'ask') { try { W._gcSubSched.open(b.pid); } catch (x) {} return; }
  if (c === 'edit') { S.card = ''; card(); openEntry(b); return; }
  if (c === 'job') { S.card = ''; card(); openJob(b.pid); return; }
}, true);
D.addEventListener('change', function(e){ var t = e.target; if (t && t.matches && t.matches('#gc-jb [data-jb-pm]')) { S.pm = t.value; paint(); } }, true);
D.addEventListener('keydown', function(e){
  if (e.key === 'Escape') { if (D.getElementById('gc-jb-card')) { S.card = ''; card(); e.stopPropagation(); } else if (S.sheet) { closeSheet(); e.stopPropagation(); } return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('#gc-jb .bar[data-jb-k]')) { e.preventDefault(); S.card = e.target.getAttribute('data-jb-k'); card(); }
}, true);
W.addEventListener('resize', function(){ var b = D.getElementById('gc-jb'); if (b) b.__sig = ''; paint(); });
SI.call(W, function(){ try { if (!D.hidden) paint(); } catch (e) {} }, 800);   /* page-only: reads the DOM and the schedule in memory, never the cloud */
W._gcJobBoard = { sheet: openSheet, close: closeSheet, state: function(){ return { sheet: !!S.sheet, view: curView(), focus: S.focus, zoom: S.zoom, start: S.start, pm: S.pm, card: S.card, err: W.__gcJbErr || '' }; }, jobs: jobs, bars: bars, real: real, open: open, view: setView, paint: paint,
  commit: commit, approve: function(k){ return decide(k, true); }, decline: function(k){ return decide(k, false); } };
})(window);
