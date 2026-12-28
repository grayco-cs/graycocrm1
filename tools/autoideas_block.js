<script>
/* ═══ patch AUTOIDEAS (owner 12/4): 📋 My day · 💵 Cash forecast · 📷 photo nudge — the page side ═══════════════════════════════
   The rules are window._gcAutoIdeas (netlify/functions/_lib/autoideas.js, copied in just above). This block only SHOWS them:
   A. 📋 My day — a PM-role user (role, never a name) who opens the CRM inside the morning window (default 6–9 AM Central, ⚙ Admin →
      📋 My day hours) on a weekday gets ONE card at the top, once a day: today's appointments, customers to call about their estimate (patch ESTCALL), overdue
      draws on their jobs, active jobs with no photos in 7 days. ✕ closes it; it is never a pop-up (nothing behind it is blocked).
      Outside the window the CRM opens as usual; 💎 → 📋 My day opens the same card any time. Nothing is texted or e-mailed.
   D. 💵 Cash forecast — ⚙ Admin section, owners / admins only: draws due in the next 14 days, past due, signed backlog left to bill.
      Contracts (green jobs) only. Amounts are drawn on the card only, never written to the console.
   E. 📷 No photos in N days — a chip on an active job (the job page in GrayCo Field) and a line in the PM's My day. A nudge only:
      nothing here touches closing a job.
   ⚡ Automations: pm_my_day · cash_forecast · photo_nudge (all ON by default). No background timers to the cloud: one read of the
   settings and the photo summary when the card is needed; readiness is checked on this computer only. */
(function(){
'use strict';
var W = window, D = document;
if (W._gcAutoIdeasUI || !W._gcAutoIdeas) return;
var AI = W._gcAutoIdeas;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + Math.round(+n || 0).toLocaleString('en-US'); }
function crm(){ return W._crm || {}; }
/* the clock (a test may pin it with window.__GC_AI_NOW__; the page never sets it) */
function nowMs(){ return typeof W.__GC_AI_NOW__ === 'number' ? W.__GC_AI_NOW__ : Date.now(); }
function myEmail(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.email) return low(W.__GC_AUTH__.email()); } catch (e) {} return ''; }
function meRec(){ var m = myEmail(); return arr(crm().users).filter(function(u){ return u && m && low(u.email) === m; })[0] || null; }
function me(){ var u = meRec(); return { email: myEmail(), name: s(u && u.name) }; }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meRec(); return s(u && u.role); }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isPm(){ return AI.isPmRole(role()); }
function ownerAdmin(){ var u = meRec(); return realAdmin() || (!!u && AI.isOwnerAdminRole(u.role, u.payType)); }
function on(key){ try { return typeof W._gcAutoOn === 'function' ? !!W._gcAutoOn(key) : true; } catch (e) { return true; } }
function lsGet(k){ try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }

/* ── one read each, when needed ── */
var CFG = { v: null, busy: null }, PIX = { v: null, at: 0, busy: null };
function cfg(){
  if (CFG.v) return Promise.resolve(CFG.v);
  if (CFG.busy) return CFG.busy;
  CFG.busy = W.fetch('/.netlify/functions/autoideas?cfg=1', { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(j){ CFG.busy = null; CFG.v = AI.windowOf(j && j.cfg); return CFG.v; }, function(){ CFG.busy = null; return AI.windowOf(null); });
  return CFG.busy;
}
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: '', k: '' }; } }
/* the CompanyCam photo summary (gc_kv "ccidx", made by companycam-photos) — read once, again only after 30 minutes when asked */
function photoIdx(){
  if (PIX.v && Date.now() - PIX.at < 30 * 60e3) return Promise.resolve(PIX.v);
  if (PIX.busy) return PIX.busy;
  var c = creds();
  var done = function(sum){ PIX.busy = null; PIX.at = Date.now(); PIX.v = AI.photoIndex(sum, crm().projectDocs); return PIX.v; };
  if (!c.k) return Promise.resolve(done(null));
  PIX.busy = W.fetch(c.u + '/rest/v1/gc_kv?select=key,value&key=in.(%22ccidx%22)', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k } })
    .then(function(r){ return r.ok ? r.json() : []; }, function(){ return []; })
    .then(function(rows){ var v = rows && rows[0] && rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return done(v); }, function(){ return done(null); });
  return PIX.busy;
}

var CSS = '#gc-ai-day{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);width:min(560px,calc(100% - 32px));max-height:62vh;overflow:auto;z-index:99990;' +
  'background:#fff;color:#1f2937;border:1px solid #d6e4d9;border-left:5px solid #16a34a;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);font:14px/1.45 Inter,Arial,sans-serif;padding:12px 14px;box-sizing:border-box}' +
  '#gc-ai-day .hd{display:flex;align-items:center;gap:8px}#gc-ai-day .hd b{font-size:16px;flex:1}#gc-ai-day .x{border:1px solid #d1d5db;background:#fff;border-radius:8px;min-width:36px;min-height:36px;font-size:16px;cursor:pointer;color:#374151}' +
  '#gc-ai-day h4{margin:10px 0 4px;font-size:13px;color:#166534;text-transform:uppercase;letter-spacing:.3px}#gc-ai-day .it{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f1f5f9;background:none;padding:7px 2px;font:inherit;color:#1f2937;cursor:pointer}' +
  '#gc-ai-day .none{color:#6b7280;padding:6px 0}#gc-ai-day .ft{margin-top:8px;color:#6b7280;font-size:12px}' +
  '.gc-ai-chip{display:inline-block;margin:6px 6px 0 0;padding:3px 9px;border-radius:999px;background:#fff7e6;border:1px solid #f5d08a;color:#92400e;font:600 12px Inter,Arial,sans-serif}' +
  '.gc-ai-cash{font:14px/1.45 Inter,Arial,sans-serif;color:#1f2937;padding:6px 2px}.gc-ai-cash .tiles{display:flex;flex-wrap:wrap;gap:10px;margin:4px 0 12px}' +
  '.gc-ai-cash .tile{flex:1 1 160px;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;background:#f9fafb}.gc-ai-cash .tile b{display:block;font-size:20px;color:#166534}.gc-ai-cash .tile.red b{color:#b91c1c}' +
  '.gc-ai-cash table{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 12px}.gc-ai-cash td,.gc-ai-cash th{padding:5px 6px;border-bottom:1px solid #f1f5f9;text-align:left}.gc-ai-cash td.n,.gc-ai-cash th.n{text-align:right}' +
  '.gc-ai-cash h4{margin:8px 0 2px;font-size:13px;color:#374151}.gc-ai-set label{margin-right:10px}.gc-ai-set select,.gc-ai-set button{min-height:34px;border-radius:8px;border:1px solid #9ca3af;background:#fff;font:600 13px Inter,Arial,sans-serif;padding:0 8px}' +
  '.gc-ai-set button{border-color:#166534;background:#166534;color:#fff;cursor:pointer}.gc-ai-set .msg{margin-top:6px;font-weight:700}';
function css(){ if (D.getElementById('gc-ai-css')) return; var st = D.createElement('style'); st.id = 'gc-ai-css'; st.textContent = CSS; D.head.appendChild(st); }

/* ═══ A. 📋 My day ═══ */
var LAST = { why: '', day: null, shownBy: '' };
function shownKey(){ return 'gc_ai_day_shown:' + myEmail(); }
/* the CRM's records as the rules read them (estimates live in the page's estimate list when _crm has none) */
function ests(){ var a = crm().estimates; if (Array.isArray(a) && a.length) return a; try { if (Array.isArray(W._gcEstimatesState)) return W._gcEstimatesState; } catch (e) {} return []; }
function data(){ var c = crm(), L = c.leads; try { if (typeof W._gcLaLeads === 'function' && arr(W._gcLaLeads()).length) L = W._gcLaLeads(); } catch (e) {} return { projects: c.projects, leads: L, schedule: c.schedule, invoices: c.invoices, invs: c.invs, estimates: ests(), projectDocs: c.projectDocs, gc_deleted_projects: c.gc_deleted_projects }; }
function build(){ return photoIdx().then(function(idx){ return AI.myDay(data(), me(), { now: nowMs(), photoIdx: on('photo_nudge') ? idx : {} }); }); }
function goJob(pid){
  try { if (pid && typeof W._gcJobDashboard === 'function' && W.innerWidth < 900) return W._gcJobDashboard(pid); } catch (e) {}
  try { if (pid && typeof W._gcOpenJob === 'function') return W._gcOpenJob(pid); } catch (e) {}
  try { if (pid && typeof W._gcJobDashboard === 'function') return W._gcJobDashboard(pid); } catch (e) {}
}
function section(t, list){
  if (!list.length) return '';
  return '<h4>' + esc(t) + ' (' + list.length + ')</h4>' + list.map(function(x){ return '<button type="button" class="it" data-gcai-pid="' + esc(x.pid) + '"' + (x.key && x.step ? ' data-gcai-call="1"' : '') + '>' + esc(x.label) + '</button>'; }).join('');
}
function paint(d, how){
  css();
  var box = D.getElementById('gc-ai-day');
  if (!box) { box = D.createElement('div'); box.id = 'gc-ai-day'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'My day'); box.setAttribute('data-gc-keep', '1'); D.body.appendChild(box);
    box.addEventListener('click', function(ev){
      var x = ev.target && ev.target.closest && ev.target.closest('[data-gcai-x]'); if (x) { close(); return; }
      var it = ev.target && ev.target.closest && ev.target.closest('[data-gcai-pid]'); if (it && it.hasAttribute('data-gcai-call')) { close(); openCalls(); return; } if (it) { var pid = it.getAttribute('data-gcai-pid'); if (pid) { close(); goJob(pid); } }
    });
  }
  box.setAttribute('data-gcai-how', how || '');
  var dayLbl = new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  box.innerHTML = '<div class="hd"><b>📋 My day — ' + esc(dayLbl) + '</b><button type="button" class="x" data-gcai-x aria-label="Close">✕</button></div>' +
    (d.count ? section('📅 Today’s appointments', d.appts) + section('📞 Call about the estimate', d.estimates) + section('💵 Overdue draws', d.draws) + section('📷 No recent photos', d.photos)
      : '<div class="none">Nothing waiting on you this morning. 👍</div>') +
    '<div class="ft">Open it again any time: 💎 → 📋 My day.</div>';
  return box;
}
function close(){ var b = D.getElementById('gc-ai-day'); if (b) b.remove(); lsSet(shownKey(), AI.central(nowMs()).ymd); }
/* patch DAYCARD: only over Home, never over the page someone is working on; the first tap elsewhere puts it away */
function atHome(){ var v = ''; try { v = s(localStorage.getItem('grayco_view')); } catch (e) {} return !v || /^(dashboard|home|today)$/.test(v); }
D.addEventListener('click', function(ev){ var b = D.getElementById('gc-ai-day'), t = ev.target; if (b && t && !b.contains(t) && b.getAttribute('data-gcai-how') === 'auto') close(); }, true);
function homeOnly(){ var b = D.getElementById('gc-ai-day'); if (!b || b.getAttribute('data-gcai-how') !== 'auto') return; if (!atHome()) { close(); return; } setTimeout(homeOnly, 400); }   /* on this device only, and only while the card is up */
/* __GC_PATCH_MYDAYADM__ */ /* an Owner / Admin (by ROLE) who is the PM / APM on an active job gets My day too */
function adminPm(){ if (!ownerAdmin()) return false; var m = me(); try { return arr(crm().projects).some(function(p){ return p && p.deleted !== true && AI.myJob(p, m) && AI.isActive(p); }); } catch (e) { return false; } }
/* the automatic look: a PM role, the window, a weekday, once a day */
function check(why){
  if (!myEmail() || !arr(crm().projects).length || !role()) return Promise.resolve({ show: false, why: 'not ready' });
  if (!isPm() && !adminPm()) { LAST.why = 'not a PM role'; return Promise.resolve({ show: false, why: LAST.why }); }   /* patch MYDAYADM: + an admin who is the PM on a live job */
  if (!on('pm_my_day')) { LAST.why = 'switched off'; return Promise.resolve({ show: false, why: LAST.why }); }
  if (D.getElementById('gc-ai-day')) return Promise.resolve({ show: false, why: 'already open' });
  return cfg().then(function(c){
    var r = AI.showMorning(nowMs(), c, lsGet(shownKey()), true); LAST.why = r.why || ''; if (!r.show) return r;
    return build().then(function(d){
      LAST.day = d;
      if (!d.count) { LAST.why = 'nothing on the list'; return { show: false, why: LAST.why }; }
      if (!atHome()) { LAST.why = 'on another page'; return { show: false, why: LAST.why }; }   /* patch DAYCARD: next time they come back to Home */
      paint(d, 'auto'); homeOnly(); lsSet(shownKey(), r.day); LAST.shownBy = why || 'open';
      return { show: true, count: d.count };
    });
  });
}
function openNow(){ return build().then(function(d){ LAST.day = d; paint(d, 'link'); return d; }); }
/* ready = signed in, the CRM's jobs loaded and the role known (checked on this computer only, then it stops) */
var tries = 0;
function waitReady(){
  if (myEmail() && arr(crm().projects).length && role()) { later(function(){ check('open'); }, 1500); return; }
  if (++tries < 300) later(waitReady, 2000);
}
waitReady();
D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') check('back to the CRM'); });

/* 💎 → 📋 My day (PM roles and admins) */
function hubItem(panel){
  try {
    if (!panel || !panel.isConnected || panel.querySelector('#gc-ai-hub-day')) return;
    if (!(isPm() || realAdmin()) || !on('pm_my_day')) return;
    var el = D.createElement('div'); el.id = 'gc-ai-hub-day'; el.className = 'gc-hub-item'; el.setAttribute('data-label', 'My day');
    el.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
    el.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">📋</span><span>My day</span>';
    el.addEventListener('click', function(){ try { if (typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (e) {} openNow(); });
    var box = panel.querySelector('#gc-dm-shortcuts');
    if (box) box.appendChild(el); else panel.insertBefore(el, panel.firstChild);
  } catch (e) {}
}
D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; if (!p) p = D.querySelector('.gc-hub-panel'); hubItem(p); later(function(){ hubItem(p); }, 350); });

/* ═══ patch ESTCALL (owner 12/28): 📞 call on working day 3 and day 7 after an estimate went out ═══
   The rule is AI.estCalls. Shown to the job's PM only: My day, the phone Home (⚡ Needs you, only when there is one) and the To-Do.
   Tapping 📞 Call dials and notes the call on the job (or the lead) by itself: no "I called" button. Nothing is sent to anybody. */
var EC = { at: 0, v: [], k: null };
function calls(){
  if (!on('pm_my_day') || !(isPm() || realAdmin()) || !myEmail()) return [];
  var c = crm(), n = nowMs(), k = [c.projects, c.leads, ests(), me().name]; if (EC.k && Math.abs(n - EC.at) < 60e3 && k.every(function(x, i){ return x === EC.k[i]; })) return EC.v;
  try { EC.v = AI.estCalls(data(), me(), { now: n }); } catch (e) { EC.v = []; } EC.k = k; EC.at = n; return EC.v;
}
function openCalls(){ if (W._gcPmField && typeof W._gcPmField.estCalls === 'function') W._gcPmField.estCalls(); }
function noteCall(key){
  var x = calls().filter(function(q){ return q.key === key; })[0]; if (!x) return;
  var at = new Date(nowMs()).toISOString(), row = { id: 'EC' + Date.now().toString(36), type: 'call', text: '📞 Called about the estimate', at: at, by: me().name || myEmail() };
  var p = x.pid && arr(crm().projects).filter(function(q){ return q && s(q.id) === x.pid; })[0];
  if (p && typeof W._gcxPatchJob === 'function') { W._gcxPatchJob(x.pid, { lastCallAt: at, activity: arr(p.activity).concat([row]).slice(-200) }, 'called about the estimate'); }
  if (x.leadId && W._gcLeadsHub && W._gcLeadsHub.patchLead) W._gcLeadsHub.patchLead(x.leadId, function(l){ l.activity = arr(l.activity).concat([row]).slice(-200); l.lastCallAt = at; l.lastContact = at; });
  EC.k = null;
}
D.addEventListener('click', function(ev){ var a = ev.target && ev.target.closest && ev.target.closest('[data-gcai-dial]'); if (!a) return; var it = a.closest('.gc-ra-item'); noteCall(a.getAttribute('data-gcai-dial')); if (it) later(function(){ var b = it.querySelector('.b'); if (b) b.innerHTML = '<span class="gc-ra-chip w">✓ Noted</span>'; }, 400); }, true);
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){ return calls().map(function(x){ return { key: 'estcall:' + x.key, title: '📞 ' + x.label, sub: x.job, cat: 'leads', pid: x.pid, due: x.due, who: [me().name || myEmail()], vis: 'who', prio: 'med', act: { l: 'Call', f: openCalls } }; }); });

/* ═══ E. 📷 the chip on a job ═══ */
function chipFor(pid){
  var p = arr(crm().projects).filter(function(x){ return x && s(x.id) === s(pid); })[0]; if (!p || !on('photo_nudge')) return Promise.resolve(null);
  return photoIdx().then(function(idx){ return AI.photoChip(p, idx, nowMs()); });
}
function decorateJob(pid){
  return chipFor(pid).then(function(c){
    var dash = D.getElementById('_gcJobDash'); if (!c || !dash || dash.querySelector('.gc-ai-chip')) return c;
    var head = dash.firstElementChild; if (!head) return c;
    css(); var chip = D.createElement('span'); chip.className = 'gc-ai-chip'; chip.setAttribute('data-gcai-chip', s(pid)); chip.textContent = c.label; chip.title = 'A nudge only — add photos in CompanyCam or 📷 Photos. It never blocks closing the job.';
    head.appendChild(chip); return c;
  });
}
function hookJob(){
  var o = W._gcJobDashboard; if (typeof o !== 'function') return false; if (o.__gcai) return true;
  var f = function(pid){ var r = o.apply(this, arguments); try { decorateJob(pid); } catch (e) {} return r; };
  f.__gcai = true; W._gcJobDashboard = f; return true;
}
(function hj(n){ if (!hookJob() && n < 120) later(function(){ hj(n + 1); }, 1000); })(0);

/* ═══ D. 💵 Cash forecast (⚙ Admin) + the My day hours ═══ */
function rowsHtml(list, cols){
  if (!list.length) return '<div style="color:#6b7280;margin:2px 0 10px">None.</div>';
  return '<table><tr>' + cols.map(function(c){ return '<th class="' + (c.n ? 'n' : '') + '">' + esc(c.t) + '</th>'; }).join('') + '</tr>' +
    list.slice(0, 40).map(function(x){ return '<tr>' + cols.map(function(c){ return '<td class="' + (c.n ? 'n' : '') + '">' + esc(c.f(x)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>' +
    (list.length > 40 ? '<div style="color:#6b7280">+' + (list.length - 40) + ' more</div>' : '');
}
function cashHtml(){
  if (!ownerAdmin()) return '<div class="gc-ai-cash" data-gcai-cash="denied">💵 The cash forecast is for owners and admins only.</div>';
  if (!on('cash_forecast')) return '<div class="gc-ai-cash" data-gcai-cash="off">💵 The cash forecast is switched off (⚡ Automations → Cash forecast card).</div>';
  var f = AI.cashForecast(data(), { now: nowMs() });
  return '<div class="gc-ai-cash" data-gcai-cash="on"><div style="color:#4b5563">Signed contracts only (' + f.contracts + ' green job' + (f.contracts === 1 ? '' : 's') + ') — no bids, no estimates. As of ' + esc(f.day) + '.</div>' +
    '<div class="tiles"><div class="tile" data-gcai-t="due"><span>Due in the next 14 days</span><b>' + money(f.dueSoon.total) + '</b>' + f.dueSoon.items.length + ' draw(s)</div>' +
    '<div class="tile red" data-gcai-t="past"><span>Past due</span><b>' + money(f.pastDue.total) + '</b>' + f.pastDue.items.length + ' draw(s)</div>' +
    '<div class="tile" data-gcai-t="back"><span>Signed backlog left to bill</span><b>' + money(f.backlog.total) + '</b>' + f.backlog.items.length + ' job(s)</div></div>' +
    '<h4>Coming due (to ' + esc(f.until) + ')</h4>' + rowsHtml(f.dueSoon.items, [{ t: 'Due', f: function(x){ return x.due + (x.draft ? ' (draft)' : ''); } }, { t: 'Job', f: function(x){ return x.job; } }, { t: 'Invoice', f: function(x){ return '#' + x.inv; } }, { t: 'Amount', n: 1, f: function(x){ return money(x.amount); } }]) +
    '<h4>Past due</h4>' + rowsHtml(f.pastDue.items, [{ t: 'Was due', f: function(x){ return x.due; } }, { t: 'Job', f: function(x){ return x.job; } }, { t: 'Invoice', f: function(x){ return '#' + x.inv; } }, { t: 'Open', n: 1, f: function(x){ return money(x.amount); } }]) +
    '<h4>Backlog</h4>' + rowsHtml(f.backlog.items, [{ t: 'Job', f: function(x){ return x.job; } }, { t: 'Contract', n: 1, f: function(x){ return money(x.contract); } }, { t: 'Left to bill', n: 1, f: function(x){ return money(x.left); } }]) + '</div>';
}
function hourOpts(sel, from){ var h = ''; for (var i = from ? 0 : 1; i <= (from ? 23 : 24); i++) h += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + (i % 12 || 12) + (i < 12 || i === 24 ? ' AM' : ' PM') + '</option>'; return h; }
function renderSet(el){
  css(); el.innerHTML = '<div class="gc-ai-set" style="padding:6px 2px">Loading…</div>';
  cfg().then(function(c){
    var adm = realAdmin();
    el.innerHTML = '<div class="gc-ai-set" style="padding:6px 2px;font:14px/1.45 Inter,Arial,sans-serif;color:#1f2937">' +
      '<div style="margin-bottom:8px">A PM-role user who opens the CRM in this window on a weekday sees the 📋 My day card once (Central time). Outside it, the CRM opens as usual (💎 → 📋 My day).</div>' +
      '<label>From <select data-gcai-from' + (adm ? '' : ' disabled') + '>' + hourOpts(c.from, true) + '</select></label>' +
      '<label>Until <select data-gcai-to' + (adm ? '' : ' disabled') + '>' + hourOpts(c.to, false) + '</select></label>' +
      (adm ? '<button type="button" data-gcai-save>Save</button>' : '<div style="color:#6b7280;margin-top:6px">Only an admin changes these hours.</div>') + '<div class="msg" data-gcai-msg role="status"></div></div>';
    var b = el.querySelector('[data-gcai-save]'); if (!b) return;
    b.addEventListener('click', function(){
      var f = +el.querySelector('[data-gcai-from]').value, t = +el.querySelector('[data-gcai-to]').value, m = el.querySelector('[data-gcai-msg]');
      b.disabled = true; m.textContent = 'Saving…';
      W.fetch('/.netlify/functions/autoideas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'cfg', from: f, to: t }) })
        .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; })
        .then(function(j){ b.disabled = false; if (j && j.ok) { CFG.v = AI.windowOf(j.cfg); m.style.color = '#166534'; m.textContent = '✓ Saved'; } else { m.style.color = '#b91c1c'; m.textContent = (j && j.error) || 'Not saved.'; } });
    });
  });
}
function addSections(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'cashfc', after: 'security', ic: '💵', t: 'Cash forecast', d: 'Owners / admins: draws due in 14 days, past due, signed backlog (contracts only)',
    render: function(el){ css(); el.innerHTML = cashHtml(); }, count: function(){ return ownerAdmin() ? 'contracts only' : 'owners / admins'; } });
  W._gcAdmAddSection({ id: 'myday', after: 'cashfc', ic: '📋', t: 'My day hours', d: 'When PMs see the 📋 My day card (weekdays, Central)', render: renderSet,
    count: function(){ var c = CFG.v || AI.windowOf(null); return c.from + '–' + c.to; } });
  return true;
}
(function as(n){ if (!addSections() && n < 120) later(function(){ as(n + 1); }, 1000); })(0);

W._gcAutoIdeasUI = { calls: calls, noteCall: noteCall, check: check, open: openNow, close: close, cashHtml: cashHtml, decorateJob: decorateJob, chipFor: chipFor,
  state: function(){ return { pm: isPm(), ownerAdmin: ownerAdmin(), role: role(), why: LAST.why, shownBy: LAST.shownBy, shownDay: lsGet(shownKey()), open: !!D.getElementById('gc-ai-day'), blocksClose: false, count: LAST.day ? LAST.day.count : null }; } };
try { console.log('[GC] 📋 My day · 💵 Cash forecast · 📷 photo nudge (patch AUTOIDEAS): _gcAutoIdeasUI.state()'); } catch (e) {}
})();
</script>
