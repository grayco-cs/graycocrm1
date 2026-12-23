/* __GC_PATCH_MYDAY__ — "📋 My day", past-day backfill and the job's "🗒 Daily notes" tab (tools/patch_APPRTRUST.py part 1, owner 12/16:
   "Make supers and APMs fill out their calendar for the past month too … let them edit past days. I need our newest guy to update past
   days, what happened, who worked etc … Keep those notes in a daily notes tab in projects when it's a job with apm and supers.")

   WHO (by ROLE + the job assignment — myday-core.js window.GCMyDay; never a name in code):
     · 📋 My day: a person who is the superintendent or the APM on a job (the job's own fields), and admins (every job).
     · edits a day with a log: its author, the job's APM, the job's PM, an admin. Each edit keeps a history line (who / when / what).
     · 🗒 Daily notes (job page tab, staff only): jobs with an APM or a superintendent, or any job that has logs; the job's team, the office
       and admins see it. Never on the customer or the sub portals (the logs stay in gc_kv "gc_sitebook", which no portal reads).
   THE LOG is the Site Book's daily log (patch RP's SB, window._gcRP.site(): logGet / logPut) — one per job per day, the same record the
   📒 Daily log tile and the phone log use. Weather fills itself only when the CRM has a weather source (window._gcWeatherFor); else typed.
   📅 Fill in past days: the last 30 days for each job; a weekday with no log = "⚠ Not filled in" → tap to open that day's log.
   THE NUDGE: the first time each day a super / APM with missing days opens the CRM, a small in-page card "You have N past days to fill in"
   (no text, no push, no e-mail). Dismissed for the day with ✕.
   READ ONLY FEEDS: who worked → labor days on the job (no pay amounts) and schedule hints, on 🗒 Daily notes. Payroll and the schedule are
   never changed here. Procedures: a per-job-type checklist (gc_kv "gc_procedures", admins edit it here); ticks save on that day's log.
   No timers that reach the cloud (the procedures are read when My day opens; saves go through the Site Book's own sync). No dialogs.
   Console: _gcMyDay.state() */
(function(){
'use strict';
if (window.__GC_PATCH_MYDAY__) return; window.__GC_PATCH_MYDAY__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC MYDAY]', e && e.message || e); } catch (x) {} }
function M(){ return W.GCMyDay; }
function C(){ return W._crm || {}; }
function SB(){ try { return W._gcRP && W._gcRP.site ? W._gcRP.site() : null; } catch (e) { return null; } }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
var S = { opens: 0, saves: 0, denied: 0, nudges: 0, prints: 0, tabs: 0, err: '' };
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.getElementById('gc-md-toast'); if (!t) { t = D.createElement('div'); t.id = 'gc-md-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); D.body.appendChild(t); } t.textContent = m; t.style.display = 'block'; later(function(){ t.style.display = 'none'; }, 3500); }

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meUser(){ var e = myEmail(); return arr(C().users).filter(function(u){ return low(u.email) === e; })[0] || null; }
function isOffice(){ var u = meUser(); return !realAdmin() && (myEmail() === 'office@grayco-cs.com' || !!(u && u.active !== false && /office/i.test(s(u.role)))); }
function me(){ var u = meUser(); return { name: s(u && u.name), email: myEmail(), admin: realAdmin(), office: isOffice() }; }
function projects(){ var l = arr(C().projects); try { if (W._gcRP && typeof W._gcRP.site === 'function') {} } catch (e) {} return l; }
function proj(pid){ return projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function rec(pid){ var sb = SB(); try { return sb && sb.rec ? sb.rec(pid) : { id: pid }; } catch (e) { return { id: pid }; } }
function recs(){ var sb = SB(), o = {}; try { var a = sb && sb.all ? sb.all() : {}; Object.keys(a || {}).forEach(function(k){ o[k] = a[k]; }); } catch (e) {} return o; }
function myJobs(){ var m = me(); if (!m.email) return []; var l = M().myJobs(projects(), m, today()); if (!l.length && m.admin) l = projects().filter(function(p){ return M().hasTeam(p) && !/lost|cancel|dead|complete|closed/i.test(s(p.status)) && p.deleted !== true; }); return l; }
function eligible(){ var m = me(); return !!m.email && (M().myJobs(projects(), m, today()).length > 0 || m.admin); }

/* ── the log store (the Site Book) ── */
function saveLog(pid, day, f){
  var p = proj(pid), sb = SB(), m = me();
  if (!p || !sb || typeof sb.logPut !== 'function') return { error: 'The daily log is not ready on this computer yet — reload.' };
  var old = M().logOf(rec(pid), day), r = M().applyEdit(p, old, f, m, nowIso(), day);
  if (r.error) { if (!/Nothing changed/.test(r.error)) S.denied++; return r; }
  var out = sb.logPut(pid, day, function(){ return r.log; });
  if (!out) return { error: 'Not saved — try again.' };
  S.saves++; return { ok: true, log: out, changes: r.changes };
}

/* ── the sheet ── */
var UI = { pid: '', day: '', view: 'home', proc: null, procAt: 0 };
function close(){ var o = D.getElementById('gc-md'); if (o) o.remove(); D.documentElement.classList.remove('gc-md-open'); }
function sheet(title, body, foot){
  close();
  var o = D.createElement('div'); o.id = 'gc-md'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', title); o.setAttribute('data-gc-keep', '1');
  o.innerHTML = '<div class="md-panel"><div class="md-hd"><b>' + esc(title) + '</b><button type="button" class="md-x" data-md-close aria-label="Close">✕</button></div><div class="md-body">' + body + '</div>' + (foot ? '<div class="md-ft">' + foot + '</div>' : '') + '</div>';
  D.body.appendChild(o); D.documentElement.classList.add('gc-md-open'); return o;
}
function crewLine(l){ return M().crewOf(l).map(function(c){ return esc(c.name) + (c.hours ? ' <small>' + esc(c.hours) + ' h</small>' : ''); }).join(', '); }
function stateChip(x){
  if (x.state === 'filled') return '<span class="md-chip ok">✓ ' + esc(s(x.log && (x.log.editedBy || x.log.by)) || 'filled') + '</span>';
  if (x.state === 'nowork') return '<span class="md-chip mute">🚫 No work</span>';
  if (x.state === 'missing') return '<span class="md-chip warn">⚠ Not filled in</span>';
  if (x.state === 'before') return '<span class="md-chip mute">before the job</span>';
  return '<span class="md-chip mute">weekend</span>';
}
function myApprovals(pid){
  var m = me(), out = [];
  try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; arr(c && c.all).forEach(function(x){ if (x.status !== 'waiting' || s(x.jobId || x.pid) !== s(pid)) return; var h = x.holder || {}; if ((h.email && low(h.email) === m.email) || (!x.holder && low(x.pmEmail) === m.email)) out.push(x); }); } catch (e) {}
  return out;
}
function homeHtml(){
  var jobs = myJobs(), t = today(), all = recs();
  if (!jobs.length) return '<div class="md-empty">No jobs on your list yet. A job shows here when you are its PM, APM or superintendent (an admin or the PM sets that on the job → 👷 Team). New to the CRM? The office or an admin gives you leads; they show in ◈ Leads.</div>';
  if (!UI.pid || !jobs.some(function(j){ return s(j.id) === UI.pid; })) UI.pid = s(jobs[0].id);
  var p = proj(UI.pid), r = all[UI.pid] || {}, lg = M().logOf(r, t), past = M().pastList(p, r, t), miss = past.filter(function(x){ return x.state === 'missing'; }).length;
  var procs = M().procFor(UI.proc || M().PROC_DEFAULT, p), ticks = (lg && lg.procTicks) || {}, ap = myApprovals(UI.pid);
  return '<div class="md-jobs" role="tablist">' + jobs.map(function(j){ var n = M().pastList(j, all[s(j.id)] || {}, t).filter(function(x){ return x.state === 'missing'; }).length;
      return '<button type="button" role="tab" class="md-job' + (s(j.id) === UI.pid ? ' on' : '') + '" data-md-job="' + esc(j.id) + '" aria-selected="' + (s(j.id) === UI.pid) + '">' + esc(j.name || j.client || j.id) + (n ? ' <span class="md-n">' + n + '</span>' : '') + '</button>'; }).join('') + '</div>'
    + '<div class="md-card"><h3>📒 Today — ' + esc(M().dayL(t)) + '</h3>' + (lg && M().filled(lg) ? '<div>' + (crewLine(lg) || 'No crew listed') + '</div><div class="md-m">' + esc(s(lg.work).slice(0, 160)) + '</div>' : '<div class="md-m">Not filled in yet.</div>')
    + '<button type="button" class="md-b pri" data-md-day="' + esc(t) + '">' + (lg ? '✏️ Open today’s log' : '📝 Fill in today') + '</button></div>'
    + '<div class="md-card"><h3>✅ My approvals (' + ap.length + ')</h3>' + (ap.length ? ap.slice(0, 8).map(function(x){ return '<div class="md-row"><span>' + esc(s(x.title) || s(x.subject) || s(x.kind)) + '</span><button type="button" class="md-b" data-md-appr="' + esc(x.id) + '">Open</button></div>'; }).join('') : '<div class="md-m">Nothing waits on you for this job.</div>') + '</div>'
    + '<div class="md-card"><h3>📋 Procedures today</h3>' + (procs.length ? procs.map(function(x){ var tk = ticks[x.id]; return '<label class="md-tick"><input type="checkbox" data-md-proc="' + esc(x.id) + '" data-md-proct="' + esc(x.text) + '"' + (tk ? ' checked' : '') + '> <span>' + esc(x.text) + (tk ? ' <small>✓ ' + esc(tk.by) + ' ' + esc(tm(tk.at)) + '</small>' : '') + '</span></label>'; }).join('') : '<div class="md-m">No procedures set for this kind of job.</div>')
    + (me().admin ? '<button type="button" class="md-b" data-md-procedit="1">⚙ Edit procedures (admin)</button>' : '') + '</div>'
    + '<div class="md-card"><h3>📅 Fill in past days <span class="md-m">(last 30 days' + (miss ? ' — ' + miss + ' not filled in' : ' — all filled ✓') + ')</span></h3><div class="md-past">'
    + past.map(function(x){ return '<button type="button" class="md-pd ' + x.state + '" data-md-day="' + esc(x.day) + '"><span class="d">' + esc(x.label) + '</span>' + stateChip(x) + '</button>'; }).join('') + '</div></div>';
}
function tm(iso){ try { return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso); } }
function loadProc(force){
  if (UI.proc && !force && Date.now() - UI.procAt < 600e3) return Promise.resolve(UI.proc);
  var c = creds(); if (!c.k) return Promise.resolve(UI.proc);
  return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.gc_procedures&select=value', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){ var v = rows && rows[0] && rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } UI.proc = v && typeof v === 'object' ? v : M().PROC_DEFAULT; UI.procAt = Date.now(); return UI.proc; })
    .catch(function(){ return UI.proc; });
}
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: '', k: '' }; } }
function open(pid){
  if (!M()) return null;
  if (pid) UI.pid = s(pid);
  UI.view = 'home'; S.opens++;
  var o = sheet('📋 My day', homeHtml());
  loadProc().then(function(){ var b = D.querySelector('#gc-md .md-body'); if (b && UI.view === 'home') b.innerHTML = homeHtml(); });
  return o;
}
/* ── one day's log ── */
function personOpts(p){
  var seen = {}, out = [];
  var add = function(n, k){ n = s(n); if (!n || seen[low(n)]) return; seen[low(n)] = 1; out.push({ name: n, kind: k }); };
  arr(C().users).forEach(function(u){ if (u.active !== false && u.departed !== true && s(u.name)) add(u.name, 'staff'); });
  arr(p && p.subs).forEach(function(x){ add(x.name || x.sub || x.company, 'sub'); });
  arr(C().subs).forEach(function(x){ add(x.name || x.company, 'sub'); });
  return out;
}
function photosOn(p, day){ try { var P = W._gcPhotos; if (!P || typeof P.records !== 'function') return []; return arr(P.records()).filter(function(r){ return !r.deleted && s(r.jobId) === s(p.id) && s(r.at || r.takenAt || r.createdAt).slice(0, 10) === day; }).slice(0, 60).map(function(x){ return { id: s(x.id), name: s(x.name || x.note || 'photo'), ref: s(x.ref || x.url) }; }); } catch (e) { return []; } }
var DRAFT = null;
function dayView(pid, day){
  var p = proj(pid); if (!p) return null;
  UI.view = 'day'; UI.pid = s(pid); UI.day = day;
  var lg = M().logOf(rec(pid), day), m = me(), can = M().canEdit(p, lg, m), dis = can ? '' : ' disabled';
  DRAFT = { crew: M().crewOf(lg).map(function(c){ return { name: c.name, kind: c.kind, hours: c.hours }; }) };
  if (!lg) { var auto = autoCrew(p, day); if (auto.length) DRAFT.crew = auto; }
  var ph = arr(lg && lg.photos).length ? arr(lg.photos) : photosOn(p, day);
  var ta = function(k, ph2){ return '<label for="md-' + k + '">' + esc(M().LABEL[k]) + '</label><textarea id="md-' + k + '" data-md-f="' + k + '" rows="3" placeholder="' + esc(ph2 || '') + '"' + dis + '>' + esc(lg && lg[k]) + '</textarea>'; };
  var h = '<div class="md-m">' + esc(p.name) + ' · <b>' + esc(M().dayL(day)) + '</b>' + (day < today() ? ' · past day' : '') + (lg ? ' · written by ' + esc(s(lg.createdBy || lg.by)) : '') + '</div>'
    + (can ? '' : '<div class="md-warn">👁 Read only — only the person who wrote this log, the job’s APM or PM, or an admin can change it.</div>')
    + '<label class="md-tick"><input type="checkbox" data-md-f="noWork"' + (lg && lg.noWork ? ' checked' : '') + dis + '> <span>🚫 No work on this job this day</span></label>'
    + '<div class="md-k">👷 Who worked <small>(crew and subs; hours if known)</small></div><div data-md-crew>' + crewRows(can) + '</div>'
    + (can ? '<div class="md-add"><input list="md-people" data-md-addp placeholder="＋ Add a person or a sub" aria-label="Add a person or a sub"><datalist id="md-people">' + personOpts(p).map(function(x){ return '<option value="' + esc(x.name) + '">' + (x.kind === 'sub' ? 'Sub' : 'Staff') + '</option>'; }).join('') + '</datalist><button type="button" class="md-b" data-md-addb>Add</button></div>' : '')
    + ta('work', 'What got done') + ta('deliveries', 'Materials delivered') + ta('visitors', 'Inspections, visitors')
    + '<label for="md-weather">' + esc(M().LABEL.weather) + '</label><input id="md-weather" data-md-f="weather" value="' + esc(lg && lg.weather) + '" placeholder="' + (typeof W._gcWeatherFor === 'function' ? 'Filling in…' : 'Clear 72°F') + '"' + dis + '>'
    + ta('delays', 'Anything that held the job up') + ta('notes', 'Anything else worth keeping')
    + '<div class="md-k">📸 Photos that day: ' + ph.length + '</div>' + (ph.length ? '<div class="md-m">' + ph.slice(0, 8).map(function(x){ return esc(x.name); }).join(' · ') + (ph.length > 8 ? ' …' : '') + '</div>' : '')
    + historyHtml(lg) + '<div class="md-st" data-md-st role="status"></div>';
  var o = sheet('📒 Daily log', h, '<button type="button" class="md-b" data-md-back>‹ My day</button>' + (can ? '<button type="button" class="md-b pri" data-md-save>💾 Save</button>' : ''));
  o.setAttribute('data-md-pid', pid); o.setAttribute('data-md-dayv', day); o.__photos = ph;
  if (can && !(lg && s(lg.weather)) && typeof W._gcWeatherFor === 'function') { try { Promise.resolve(W._gcWeatherFor(s(p.address), day)).then(function(x){ var i = o.querySelector('[data-md-f="weather"]'); if (x && x.text && i && !s(i.value)) i.value = s(x.text); }).catch(function(){}); } catch (e) {} }
  return o;
}
function autoCrew(p, day){
  var out = [], seen = {};
  try { arr(W._gcSchedVisible ? W._gcSchedVisible(C().schedule) : C().schedule).forEach(function(x){ if (!x || x.deleted || s(x.date) !== day || !(s(x.pid) === s(p.id) || s(x.projectId) === s(p.id))) return; s(x.assignee).split(/[,&\/]| and /).map(s).filter(Boolean).forEach(function(n){ if (seen[low(n)]) return; seen[low(n)] = 1; var sub = arr(C().subs).some(function(z){ return low(z.name) === low(n) || low(z.company) === low(n); }); out.push({ name: n, kind: sub ? 'sub' : 'staff', hours: null }); }); }); } catch (e) {}
  return out;
}
function crewRows(can){
  if (!DRAFT.crew.length) return '<div class="md-m">No one yet.</div>';
  return DRAFT.crew.map(function(c, i){ return '<div class="md-crew"><span class="n">' + (c.kind === 'sub' ? '🧰 ' : '👷 ') + esc(c.name) + '</span><input type="number" inputmode="decimal" min="0" max="24" step="0.5" data-md-h="' + i + '" value="' + esc(c.hours == null ? '' : c.hours) + '" placeholder="hrs" aria-label="Hours for ' + esc(c.name) + '"' + (can ? '' : ' disabled') + '>' + (can ? '<button type="button" class="md-x2" data-md-rm="' + i + '" aria-label="Remove ' + esc(c.name) + '">✕</button>' : '') + '</div>'; }).join('');
}
function historyHtml(lg){
  var h = arr(lg && lg.history);
  if (!h.length) return '';
  return '<details class="md-hist"><summary>🕘 History (' + h.length + ')</summary>' + h.slice().reverse().map(function(x){ var ch = x.changes && typeof x.changes === 'object' ? Object.keys(x.changes) : [];
    return '<div class="md-hrow"><b>' + esc(x.what === 'created' ? '📝 Written' : x.what === 'ticked' ? '☑ Procedure' : '✏️ Edited') + '</b> by ' + esc(x.by) + ' · ' + esc(tm(x.at)) + (ch.length ? '<div class="md-m">' + ch.map(function(k){ var c = x.changes[k] || {}; return esc(M().LABEL[k] || k) + ': “' + esc(s(c.from).slice(0, 60) || '—') + '” → “' + esc(s(c.to).slice(0, 60) || '—') + '”'; }).join('<br>') + '</div>' : '') + '</div>'; }).join('') + '</details>';
}
function readForm(o){
  var g = function(k){ var e = o.querySelector('[data-md-f="' + k + '"]'); return e ? (e.type === 'checkbox' ? e.checked : s(e.value)) : undefined; };
  Array.prototype.forEach.call(o.querySelectorAll('[data-md-h]'), function(i){ var c = DRAFT.crew[+i.getAttribute('data-md-h')]; if (c) c.hours = s(i.value) === '' ? null : +i.value; });
  return { noWork: !!g('noWork'), crew: DRAFT.crew.slice(), work: g('work'), deliveries: g('deliveries'), visitors: g('visitors'), weather: g('weather'), delays: g('delays'), notes: g('notes'), photos: arr(o.__photos) };
}
function stat(o, t, cls){ var b = o.querySelector('[data-md-st]'); if (b) { b.className = 'md-st on ' + (cls || ''); b.textContent = t; } }
function saveDay(o){
  var pid = o.getAttribute('data-md-pid'), day = o.getAttribute('data-md-dayv');
  var r = saveLog(pid, day, readForm(o));
  if (r.error) { stat(o, r.error, /Nothing/.test(r.error) ? '' : 'warn'); return r; }
  stat(o, '✓ Saved for ' + M().dayL(day) + ' (' + Object.keys(r.changes).length + ' change' + (Object.keys(r.changes).length === 1 ? '' : 's') + ' in the history).', 'ok');
  later(function(){ if (D.getElementById('gc-md') === o) open(pid); }, 900);
  return r;
}
function tickProc(pid, id, text, on){
  var p = proj(pid), sb = SB(), m = me(), t = today(); if (!p || !sb || typeof sb.logPut !== 'function') return false;
  if (!M().canFill(p, m)) { toast('Only the job’s team or an admin ticks these.'); return false; }
  var old = M().logOf(rec(pid), t);
  if (old && !M().canEdit(p, old, m)) { toast('Only the person who wrote today’s log, the APM, the PM or an admin can change it.'); return false; }
  sb.logPut(pid, t, function(x){
    var n = x || { date: t, by: m.name || m.email, byEmail: m.email, createdBy: m.name || m.email, createdAt: nowIso(), history: [] };
    var pt = Object.assign({}, n.procTicks || {}); if (on) pt[id] = { by: m.name || m.email, at: nowIso(), text: text }; else delete pt[id];
    n.procTicks = pt; n.history = arr(n.history).concat([{ at: nowIso(), by: m.name || m.email, email: m.email, what: 'ticked', changes: { procedure: { from: on ? '' : text, to: on ? text : '' } } }]).slice(-100);
    return n;
  });
  return true;
}
/* admin: the procedures per job type (gc_kv gc_procedures; one line per item; "default" for every other type) */
function procEdit(){
  if (!me().admin) { toast('Only an admin edits procedures.'); return; }
  var v = UI.proc || M().PROC_DEFAULT, keys = Object.keys(v);
  if (keys.indexOf('default') < 0) keys.unshift('default');
  var h = '<div class="md-m">One checklist per kind of job (matched on the job type, e.g. “Roofing”, “Commercial”); <b>default</b> is for every other job. One item per line.</div>'
    + keys.map(function(k){ return '<label>' + esc(k) + '</label><textarea rows="5" data-md-pk="' + esc(k) + '">' + esc(arr2(v[k]).join('\n')) + '</textarea>'; }).join('')
    + '<label for="md-pnew">＋ Another job type</label><input id="md-pnew" data-md-pnew placeholder="e.g. Roofing"><div class="md-st" data-md-st role="status"></div>';
  UI.view = 'proc'; sheet('⚙ Procedures', h, '<button type="button" class="md-b" data-md-back>‹ My day</button><button type="button" class="md-b pri" data-md-psave>💾 Save procedures</button>');
}
function arr2(l){ return (Array.isArray(l) ? l : []).map(function(x){ return typeof x === 'string' ? x : s(x && x.text); }).filter(Boolean); }
function procSave(o){
  if (!me().admin) return;
  var v = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-md-pk]'), function(t){ var l = s(t.value).split(/\n/).map(s).filter(Boolean).slice(0, 40); if (l.length) v[t.getAttribute('data-md-pk')] = l; });
  var nk = s((o.querySelector('[data-md-pnew]') || {}).value); if (nk && !v[nk]) v[nk] = (v['default'] || M().PROC_DEFAULT['default']).slice();
  var c = creds(); if (!c.k) { stat(o, 'Not signed in to the cloud.', 'warn'); return; }
  v._by = me().name || me().email; v._at = nowIso();
  W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: 'gc_procedures', value: v, updated_at: nowIso() }) })
    .then(function(r){ if (!r.ok) throw new Error(String(r.status)); delete v._by; delete v._at; UI.proc = v; UI.procAt = Date.now(); stat(o, '✓ Saved.', 'ok'); if (nk) later(procEdit, 400); })
    .catch(function(e){ stat(o, 'Not saved (' + s(e && e.message) + ') — try again.', 'warn'); });
}

/* ── 🗒 Daily notes on the job page ── */
function tabFor(job){ var m = me(); if (!job || !m.email || !M().canSee(job, m)) return false; return M().hasTeam(job) || M().timeline(rec(job.id)).length > 0; }
var NF = {};
function notesHtml(job){
  var f = NF[s(job.id)] || (NF[s(job.id)] = { person: '', from: '', to: '' }), r = rec(job.id), l = M().timeline(r, f), ppl = M().people(r);
  var lab = M().laborDays(r, f), hs = M().hints(job, r, C().schedule, today());
  var dayCard = function(x){ var ch = arr(x.history).length;
    return '<div class="md-nd"><div class="md-ndh"><b>' + esc(M().dayL(x.date)) + '</b> <span class="md-m">' + esc(x.date) + ' · by ' + esc(s(x.createdBy || x.by)) + (ch > 1 ? ' · ✏️ edited ' + (ch - 1) + '×' : '') + (x.backfill || x.date < s(x.createdAt).slice(0, 10) ? ' · filled in later' : '') + '</span>'
      + (M().canEdit(job, x, me()) ? ' <button type="button" class="md-b sm" data-md-nopen="' + esc(x.date) + '">✏️ Edit</button>' : '') + '</div>'
      + (x.noWork ? '<div>🚫 No work this day</div>' : '')
      + (M().crewOf(x).length ? '<div>👷 ' + crewLine(x) + '</div>' : '')
      + ['work', 'deliveries', 'visitors', 'weather', 'delays', 'notes'].map(function(k){ return s(x[k]) ? '<div><span class="md-k2">' + esc(M().LABEL[k]) + ':</span> ' + esc(x[k]).replace(/\n/g, '<br>') + '</div>' : ''; }).join('')
      + (arr(x.photos).length ? '<div class="md-m">📸 ' + arr(x.photos).length + ' photo(s)</div>' : '') + '</div>'; };
  return '<div class="md-notes" data-md-notes="' + esc(job.id) + '"><div class="md-nh"><b>🗒 Daily notes</b> <span class="md-m">staff only — never shown on the customer or sub portals</span></div>'
    + '<div class="md-nf"><select data-md-nf="person" aria-label="Person"><option value="">Everyone</option>' + ppl.map(function(n){ return '<option' + (n === f.person ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>'
    + '<label>From <input type="date" data-md-nf="from" value="' + esc(f.from) + '"></label><label>To <input type="date" data-md-nf="to" value="' + esc(f.to) + '"></label>'
    + '<button type="button" class="md-b" data-md-print="' + esc(job.id) + '">🖨 Print / PDF</button>' + (myJobsHas(job) ? '<button type="button" class="md-b pri" data-md-openjob="' + esc(job.id) + '">📋 My day</button>' : '') + '</div>'
    + (lab.length ? '<div class="md-card"><h3>👷 Labor days on this job <span class="md-m">(from the logs; no pay amounts)</span></h3><table class="md-tb"><tr><th>Who</th><th>Days</th><th>Hours logged</th><th>Last</th></tr>' + lab.slice(0, 30).map(function(x){ return '<tr><td>' + (x.kind === 'sub' ? '🧰 ' : '👷 ') + esc(x.name) + '</td><td>' + x.days + '</td><td>' + (x.hours ? x.hours : '—') + '</td><td>' + esc(M().dayL(x.last)) + '</td></tr>'; }).join('') + '</table></div>' : '')
    + (hs.length ? '<div class="md-card"><h3>📅 Schedule hints <span class="md-m">(read only — the schedule is not changed)</span></h3>' + hs.map(function(x){ return '<div>• ' + esc(x.text) + '</div>'; }).join('') + '</div>' : '')
    + (l.length ? l.map(dayCard).join('') : '<div class="md-empty">No daily logs ' + (f.person || f.from || f.to ? 'match these filters.' : 'on this job yet.') + '</div>') + '</div>';
}
function myJobsHas(job){ var m = me(); return M().isSuperOf(job, m) || M().isApmOf(job, m) || M().isPmOf(job, m) || m.admin; }
function mountNotes(el, job){
  if (!el || !job || !M()) return;
  var p = proj(job.id) || job;
  if (!M().canSee(p, me())) { el.innerHTML = '<div class="md-empty">Daily notes are for the job’s team, the office and admins.</div>'; return; }
  if (el.getAttribute('data-md-mounted') === s(p.id) && el.firstChild) return;
  S.tabs++; el.innerHTML = notesHtml(p); el.setAttribute('data-md-mounted', s(p.id));
}
function repaintNotes(pid){ var el = D.querySelector('[data-gc-dn="' + (W.CSS && CSS.escape ? CSS.escape(pid) : pid) + '"]'); var p = proj(pid); if (el && p) el.innerHTML = notesHtml(p); }
function printNotes(pid){
  var p = proj(pid); if (!p) return;
  var f = NF[s(pid)] || {}, l = M().timeline(rec(pid), f);
  var html = '<!doctype html><html><head><meta charset="utf-8"><title>Daily notes — ' + esc(p.name) + '</title><style>body{font:13px Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px}.d{border-top:1px solid #ccc;padding:8px 0}.k{font-weight:bold}</style></head><body>'
    + '<h1>Daily notes — ' + esc(p.name) + '</h1><div>' + esc([p.address, f.from ? 'from ' + f.from : '', f.to ? 'to ' + f.to : '', f.person ? 'person: ' + f.person : ''].filter(Boolean).join(' · ')) + ' · staff only</div>'
    + l.slice().reverse().map(function(x){ return '<div class="d"><div class="k">' + esc(M().dayL(x.date)) + ' (' + esc(x.date) + ') — ' + esc(s(x.createdBy || x.by)) + '</div>' + (x.noWork ? '<div>No work this day</div>' : '') + (M().crewOf(x).length ? '<div>Who worked: ' + M().crewOf(x).map(function(c){ return esc(c.name) + (c.hours ? ' (' + c.hours + ' h)' : ''); }).join(', ') + '</div>' : '')
      + ['work', 'deliveries', 'visitors', 'weather', 'delays', 'notes'].map(function(k){ return s(x[k]) ? '<div><span class="k">' + esc(M().LABEL[k]) + ':</span> ' + esc(x[k]).replace(/\n/g, '<br>') + '</div>' : ''; }).join('') + '</div>'; }).join('') + '</body></html>';
  var fr = D.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; D.body.appendChild(fr);
  try { var d = fr.contentWindow.document; d.open(); d.write(html); d.close(); S.prints++; later(function(){ try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} later(function(){ fr.remove(); }, 60000); }, 200); } catch (e) { warn(e); fr.remove(); }
  return html;
}

/* ── the nudge (once a day, in the page; never a text) ── */
var NKEY = 'gc_myday_nudge';
function lsGet(k){ try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
function missingAll(){ var m = me(); if (!m.email) return 0; var jobs = M().myJobs(projects(), m, today()); return jobs.length ? M().missingCount(jobs, recs(), today()) : 0; }
function nudge(force){
  if (!M() || D.getElementById('gc-md-nudge')) return false;
  var n = missingAll(), key = NKEY + ':' + myEmail();
  if (!force && !M().nudgeDue(lsGet(key), today(), n)) return false;
  if (!n) return false;
  lsSet(key, today()); S.nudges++;
  var c = D.createElement('div'); c.id = 'gc-md-nudge'; c.setAttribute('role', 'status'); c.setAttribute('data-gc-keep', '1');
  c.innerHTML = '<span>🔔 📅 ' + esc(M().nudgeText(n)) + '</span><button type="button" class="md-b pri" data-md-nfill>Fill in</button><button type="button" class="md-x2" data-md-ndis aria-label="Dismiss for today">✕</button>';
  D.body.appendChild(c); return true;
}

/* ── the My day buttons (Site Book header, the phone Home's Daily log tile) ── */
function buttons(){
  if (!M() || !eligible()) return;
  try {
    var nq = missingAll(), nl = 'My day' + (nq ? ' · ' + nq + ' to fill in' : '');   /* patch QUIETPAGES: the count is on the button */
    Array.prototype.forEach.call(D.querySelectorAll('[data-md-lab]'), function(e){ if (e.textContent !== nl) e.textContent = nl; });
    Array.prototype.forEach.call(D.querySelectorAll('.sb-hd'), function(hd){ if (hd.querySelector('[data-md-openb]')) return; var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-rp-btn'; b.setAttribute('data-md-openb', '1'); b.textContent = '📋 My day'; var pid = s((hd.parentNode && hd.parentNode.querySelector('[data-sb-pid]') || {}).getAttribute ? hd.parentNode.querySelector('[data-sb-pid]').getAttribute('data-sb-pid') : ''); if (pid) b.setAttribute('data-md-openjob', pid); hd.appendChild(b); });
    /* the PM morning card (patch AUTOIDEAS 📋 My day): one line into the field My day + the past days still to fill in */
    var ai = D.getElementById('gc-ai-day');
    if (ai && !ai.querySelector('[data-md-openb]')) { var n = missingAll(), ln = D.createElement('button'); ln.type = 'button'; ln.className = 'it'; ln.setAttribute('data-md-openb', '1'); ln.setAttribute('data-md-ailine', '1'); ln.textContent = n ? '📅 ' + n + ' past day' + (n === 1 ? '' : 's') + ' to fill in · 📋 daily logs, approvals, procedures' : '📋 Daily logs, approvals, procedures'; var ft = ai.querySelector('.ft'); if (ft) ai.insertBefore(ln, ft); else ai.appendChild(ln); }
    Array.prototype.forEach.call(D.querySelectorAll('[data-fs-a="log"],[data-ra-a="log"]'), function(t){ var par = t.parentNode; if (!par || par.querySelector('[data-md-openb]')) return; var b = t.cloneNode(true); b.removeAttribute('data-fs-a'); b.removeAttribute('data-ra-a'); b.setAttribute('data-md-openb', '1'); var lab = b.querySelector('b, span:last-child'); if (lab) { lab.textContent = 'My day'; lab.setAttribute('data-md-lab', ''); } else b.textContent = '📋 My day'; par.insertBefore(b, t); });
  } catch (e) { warn(e); }
}

/* ── events ── */
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var b = t.closest('[data-md-close],[data-md-job],[data-md-day],[data-md-back],[data-md-save],[data-md-addb],[data-md-rm],[data-md-appr],[data-md-procedit],[data-md-psave],[data-md-nopen],[data-md-print],[data-md-openjob],[data-md-openb],[data-md-nfill],[data-md-ndis]');
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var o = D.getElementById('gc-md');
  if (b.hasAttribute('data-md-close')) return close();
  if (b.hasAttribute('data-md-ndis')) { var n0 = D.getElementById('gc-md-nudge'); if (n0) n0.remove(); return; }
  if (b.hasAttribute('data-md-nfill')) { var n1 = D.getElementById('gc-md-nudge'); if (n1) n1.remove(); open(); return; }
  if (b.hasAttribute('data-md-openjob')) { open(b.getAttribute('data-md-openjob')); return; }
  if (b.hasAttribute('data-md-openb')) { open(); return; }
  if (b.hasAttribute('data-md-job')) { UI.pid = b.getAttribute('data-md-job'); var bd = o && o.querySelector('.md-body'); if (bd) bd.innerHTML = homeHtml(); return; }
  if (b.hasAttribute('data-md-nopen')) { var host = b.closest('[data-md-notes]'); dayView(host.getAttribute('data-md-notes'), b.getAttribute('data-md-nopen')); return; }
  if (b.hasAttribute('data-md-day')) { dayView(UI.pid, b.getAttribute('data-md-day')); return; }
  if (b.hasAttribute('data-md-back')) { open(UI.pid); return; }
  if (b.hasAttribute('data-md-save') && o) { saveDay(o); return; }
  if (b.hasAttribute('data-md-procedit')) { procEdit(); return; }
  if (b.hasAttribute('data-md-psave') && o) { procSave(o); return; }
  if (b.hasAttribute('data-md-print')) { printNotes(b.getAttribute('data-md-print')); return; }
  if (b.hasAttribute('data-md-appr')) { close(); try { if (W._gcAp2Preview) W._gcAp2Preview(b.getAttribute('data-md-appr')); else if (W._setView) W._setView('approvals'); } catch (e) { warn(e); } return; }
  if (b.hasAttribute('data-md-addb') && o) { var i = o.querySelector('[data-md-addp]'), nm = s(i && i.value); if (!nm) return; readForm(o); if (!DRAFT.crew.some(function(c){ return low(c.name) === low(nm); })) { var sub = personOpts(proj(UI.pid)).some(function(x){ return x.kind === 'sub' && low(x.name) === low(nm); }); DRAFT.crew.push({ name: nm, kind: sub ? 'sub' : 'staff', hours: null }); } i.value = ''; o.querySelector('[data-md-crew]').innerHTML = crewRows(true); return; }
  if (b.hasAttribute('data-md-rm') && o) { readForm(o); DRAFT.crew.splice(+b.getAttribute('data-md-rm'), 1); o.querySelector('[data-md-crew]').innerHTML = crewRows(true); return; }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  if (t.hasAttribute('data-md-proc')) { if (!tickProc(UI.pid, t.getAttribute('data-md-proc'), t.getAttribute('data-md-proct'), t.checked)) t.checked = !t.checked; else { var bd = D.querySelector('#gc-md .md-body'); if (bd) later(function(){ bd.innerHTML = homeHtml(); }, 50); } return; }
  if (t.hasAttribute('data-md-nf')) { var host = t.closest('[data-md-notes]'), pid = host && host.getAttribute('data-md-notes'); if (!pid) return; var f = NF[pid] || (NF[pid] = {}); f[t.getAttribute('data-md-nf')] = s(t.value); var el = host.parentNode; if (el) el.innerHTML = notesHtml(proj(pid)); return; }
}, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gc-md')) close(); }, true);

/* ── styles (light + dark; no navy) ── */
try {
  var css = D.createElement('style'); css.id = 'gc-md-css';
  css.textContent = ':root{--md-bg:#fff;--md-tx:#0f172a;--md-mu:#475569;--md-bd:#cbd5e1;--md-ac:#0f766e;--md-acb:#ccfbf1;--md-wa:#b45309;--md-wab:#fef3c7;--md-ok:#15803d;--md-okb:#dcfce7;--md-soft:#f8fafc}'
    + '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--md-bg:#111827;--md-tx:#f1f5f9;--md-mu:#94a3b8;--md-bd:#334155;--md-ac:#2dd4bf;--md-acb:#134e4a;--md-wa:#fbbf24;--md-wab:#422006;--md-ok:#4ade80;--md-okb:#14532d;--md-soft:#1f2937}}'
    + ':root[data-theme="dark"]{--md-bg:#111827;--md-tx:#f1f5f9;--md-mu:#94a3b8;--md-bd:#334155;--md-ac:#2dd4bf;--md-acb:#134e4a;--md-wa:#fbbf24;--md-wab:#422006;--md-ok:#4ade80;--md-okb:#14532d;--md-soft:#1f2937}'
    + '#gc-md{position:fixed;inset:0;z-index:2147482500;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;font:14px Arial,sans-serif}'
    + '#gc-md .md-panel{background:var(--md-bg);color:var(--md-tx);width:100%;max-width:760px;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.25);display:flex;flex-direction:column;max-height:calc(100vh - 48px)}'
    + '#gc-md .md-hd{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--md-bd)}#gc-md .md-hd b{flex:1;font-size:16px}'
    + '#gc-md .md-x,.md-x2{border:0;background:var(--md-soft);color:var(--md-tx);border-radius:8px;min-width:40px;min-height:40px;font-size:16px;cursor:pointer}.md-x2{min-width:32px;min-height:32px}'
    + '#gc-md .md-body{padding:12px 14px;overflow:auto;flex:1}#gc-md .md-ft{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid var(--md-bd)}'
    + '#gc-md label{display:block;font-weight:700;margin:10px 0 4px;font-size:13px}#gc-md textarea,#gc-md input[type=text],#gc-md input:not([type]),#gc-md input[type=number],#gc-md input[type=date],.md-nf select,.md-nf input{width:100%;box-sizing:border-box;padding:9px;border:1px solid var(--md-bd);border-radius:8px;font:14px Arial,sans-serif;background:var(--md-bg);color:var(--md-tx)}'
    + '.md-b{border:1px solid var(--md-bd);background:var(--md-bg);color:var(--md-tx);border-radius:9px;padding:9px 13px;font:700 13px Arial,sans-serif;cursor:pointer;min-height:40px}.md-b.pri{background:var(--md-ac);border-color:var(--md-ac);color:#fff}.md-b.sm{min-height:30px;padding:4px 9px}'
    + '.md-card{border:1px solid var(--md-bd);border-radius:12px;padding:10px 12px;margin:10px 0;background:var(--md-bg);color:var(--md-tx)}.md-card h3{margin:0 0 8px;font-size:14px}'
    + '.md-m{color:var(--md-mu);font-size:12.5px;font-weight:400}.md-k{font-weight:700;margin:12px 0 4px}.md-k2{font-weight:700}.md-empty{padding:16px;color:var(--md-mu)}'
    + '.md-warn{background:var(--md-wab);color:var(--md-wa);border-radius:8px;padding:8px 10px;margin:8px 0;font-weight:700}'
    + '.md-jobs{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px}.md-job{border:1px solid var(--md-bd);background:var(--md-bg);color:var(--md-tx);border-radius:999px;padding:8px 12px;white-space:nowrap;cursor:pointer;min-height:40px;font:600 13px Arial}.md-job.on{background:var(--md-acb);border-color:var(--md-ac)}'
    + '.md-n{background:var(--md-wa);color:#fff;border-radius:999px;padding:1px 7px;font-size:11px}'
    + '.md-past{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}.md-pd{display:flex;flex-direction:column;align-items:flex-start;gap:4px;border:1px solid var(--md-bd);background:var(--md-bg);color:var(--md-tx);border-radius:9px;padding:8px;cursor:pointer;min-height:52px;text-align:left;font:13px Arial}'
    + '.md-pd.missing{border-color:var(--md-wa)}.md-pd.weekend,.md-pd.before{opacity:.7}.md-pd .d{font-weight:700}'
    + '.md-chip{border-radius:999px;padding:2px 8px;font-size:11.5px;font-weight:700}.md-chip.ok{background:var(--md-okb);color:var(--md-ok)}.md-chip.warn{background:var(--md-wab);color:var(--md-wa)}.md-chip.mute{background:var(--md-soft);color:var(--md-mu)}'
    + '.md-row{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:4px 0}.md-tick{display:flex !important;gap:8px;align-items:flex-start;font-weight:400 !important;cursor:pointer}.md-tick input{width:20px !important;height:20px !important;min-height:0 !important;flex:0 0 20px;padding:0 !important;margin-top:1px;-webkit-appearance:checkbox !important;appearance:auto !important}'
    + '.md-crew{display:flex;gap:6px;align-items:center;margin:4px 0}.md-crew .n{flex:1}.md-crew input{width:84px !important}.md-add{display:flex;gap:6px;margin-top:6px}.md-add input{flex:1}'
    + '.md-st{display:none;margin-top:8px;padding:8px 10px;border-radius:8px}.md-st.on{display:block;background:var(--md-soft)}.md-st.ok{background:var(--md-okb);color:var(--md-ok)}.md-st.warn{background:var(--md-wab);color:var(--md-wa)}'
    + '.md-hist{margin-top:12px}.md-hist summary{cursor:pointer;font-weight:700}.md-hrow{border-top:1px solid var(--md-bd);padding:6px 0;font-size:13px}'
    + '.md-notes{font:14px Arial,sans-serif;color:var(--md-tx)}.md-nh{margin:4px 0 8px}.md-nf{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:8px}.md-nf select,.md-nf input{width:auto}.md-nf label{font-size:12px;font-weight:700}'
    + '.md-nd{border:1px solid var(--md-bd);border-radius:10px;padding:8px 10px;margin:8px 0;background:var(--md-bg)}.md-ndh{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px}'
    + '.md-tb{width:100%;border-collapse:collapse;font-size:13px}.md-tb th,.md-tb td{border-bottom:1px solid var(--md-bd);padding:4px 6px;text-align:left}'
    + '#gc-md-nudge{position:fixed;left:16px;bottom:16px;z-index:2147482400;display:flex;gap:8px;align-items:center;background:var(--md-bg);color:var(--md-tx);border:1px solid var(--md-wa);border-radius:12px;padding:8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.18);font:600 13px Arial,sans-serif;max-width:calc(100vw - 32px)}'
    + '#gc-md-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#334155;color:#fff;padding:9px 14px;border-radius:9px;z-index:2147483000;display:none}'
    + '@media (max-width:600px){#gc-md{padding:0}#gc-md .md-panel{max-width:none;border-radius:0;min-height:100vh;max-height:none}.md-past{grid-template-columns:1fr 1fr}#gc-md .md-ft{position:sticky;bottom:0;background:var(--md-bg)}}';
  (D.head || D.documentElement).appendChild(css);
} catch (e) {}

/* the buttons and the once-a-day nudge: DOM only — nothing here reaches the cloud */
function domTick(){ if (D.hidden) return; buttons(); }
try { W.setInterval(domTick, 1500); } catch (e) {}
/* patch QUIETPAGES: no floating note over the pages — the count is on the 📋 My day button */

W._gcMyDay = { eligible: eligible, open: open, day: dayView, save: saveLog, tick: tickProc, tabFor: tabFor, mountNotes: mountNotes, repaint: repaintNotes, print: printNotes, nudge: nudge, missing: missingAll,
  myJobs: myJobs, eligible: eligible, procEdit: procEdit, close: close, state: function(){ return Object.assign({ view: UI.view, pid: UI.pid, day: UI.day }, S); } };
try { console.log('[GC] 📋 My day + 📅 past days + 🗒 Daily notes (patch MYDAY): _gcMyDay.state()'); } catch (e) {}
})();
