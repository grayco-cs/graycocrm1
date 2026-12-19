/* __GC_PATCH_CRMWATCH_UI__ — patch CRMWATCH: ⚙ Admin settings → 🩺 App problems (the ADMIN role only; the server checks too).
   What broke for signed-in staff in the CRM, by ROLE (owner 12/18: the testing PM's problems "shown to us and fixed automatically"):
   the problem groups newest first (page errors, failed calls with their status, stuck buttons), how often and for which roles, with a
   role filter (All · PM · APM · Office · Admin), and the screens each role used most in the last 7 days. Nothing here names a person:
   the reports carry a role and a hashed id only, and every text was scrubbed on the server. View only. Reads only when the section is
   opened or ↻ Refresh is pressed; no timers to the cloud.   API: window._gcCrmWatchUI = { render(box), load(box), added() } */
(function(W){
'use strict';
if (!W || W.__GC_PATCH_CRMWATCH_UI__) return; W.__GC_PATCH_CRMWATCH_UI__ = true;
var D = W.document, FN = '/.netlify/functions/crm-errlog?op=list';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var ICON = { error: '⚠️', call: '📡', stuck: '👆' };
var KIND = { error: 'Page error', call: 'Failed call', stuck: 'Stuck button' };
var FILTERS = [['all', 'All'], ['pm', 'PM'], ['apm', 'APM'], ['office', 'Office'], ['admin', 'Admin']];
var LABEL = { pm: 'PM', apm: 'APM', office: 'Office', admin: 'Admin', estimator: 'Estimator', super: 'Field', marketing: 'Marketing', staff: 'Staff' };
var UI = { role: 'all', data: null, busy: false, err: '' };
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function auth(){ var h = {}; try { var a = JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null'); if (a && a.access_token) h.Authorization = 'Bearer ' + a.access_token; } catch (e) {} return h; }
function when(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso).slice(0, 16); } }
function css(){
  if (D.getElementById('gc-cwu-css')) return;
  var st = D.createElement('style'); st.id = 'gc-cwu-css';
  st.textContent = '.gc-cwu{font:13px Inter,system-ui,Arial,sans-serif;color:#1f2937;max-width:100%}.gc-cwu p{margin:0 0 8px;color:#4b5563}'
    + '.gc-cwu-bar{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px;align-items:center}.gc-cwu-b{border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:999px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}'
    + '.gc-cwu-b[aria-pressed=true]{background:#0f766e;border-color:#0f766e;color:#fff}.gc-cwu-sum{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}.gc-cwu-tile{flex:1 1 120px;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;background:#f9fafb}'
    + '.gc-cwu-tile b{display:block;font-size:20px;color:#111827}.gc-cwu-tile span{color:#6b7280;font-size:12px}.gc-cwu-row{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:0 0 8px;background:#fff;overflow-wrap:anywhere}'
    + '.gc-cwu-t{font:700 14px Inter,Arial,sans-serif;color:#111827}.gc-cwu-m{font:12px Inter,Arial,sans-serif;color:#4b5563;margin-top:3px}.gc-cwu code{font:11.5px ui-monospace,Menlo,Consolas,monospace;background:#f3f4f6;border-radius:4px;padding:0 4px}'
    + '.gc-cwu-chip{display:inline-block;border-radius:999px;padding:1px 8px;font:700 11px Inter,Arial,sans-serif;margin:0 4px 0 0;background:#ecfdf5;color:#065f46}.gc-cwu-chip.pm{background:#fef3c7;color:#92400e}'
    + '.gc-cwu-n{font:700 13px Inter,Arial,sans-serif;color:#0f766e;white-space:nowrap;text-align:right}.gc-cwu h4{margin:14px 0 6px;font:700 13px Inter,Arial,sans-serif;color:#111827}'
    + '.gc-cwu-views{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}.gc-cwu-v{border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;background:#f9fafb}.gc-cwu-v div{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#374151;padding:1px 0}';
  D.head.appendChild(st);
}
function load(box){
  UI.busy = true; UI.err = ''; paint(box);
  return W.fetch(FN, { cache: 'no-store', headers: auth() }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The server answered ' + r.status + '.' }; }); }, function(){ return { ok: false, error: 'Could not reach the server — check the connection and press ↻ Refresh.' }; })
    .then(function(j){ UI.busy = false; if (!j || !j.ok) { UI.err = (j && j.error) || 'Could not load.'; UI.data = null; } else UI.data = j; paint(box); return j; });
}
function rolesOf(g){ var r = g.roles || {}; return Object.keys(r).filter(function(k){ return r[k] > 0; }); }
function chips(g){ var r = g.roles || {}; return rolesOf(g).sort(function(a, b){ return r[b] - r[a]; }).map(function(k){ return '<span class="gc-cwu-chip' + (k === 'pm' || k === 'apm' ? ' pm' : '') + '">' + esc(LABEL[k] || k) + ' ×' + r[k] + '</span>'; }).join(''); }
function row(g){
  var n = UI.role === 'all' ? g.count : ((g.roles || {})[UI.role] || 0);
  return '<div class="gc-cwu-row" data-cw-row="' + esc(g.sig) + '" data-cw-last="' + esc(g.lastAt) + '" data-cw-roles="' + esc(rolesOf(g).join(' ')) + '">'
    + '<div style="display:flex;gap:10px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap"><div style="flex:1 1 260px;min-width:0">'
    + '<div class="gc-cwu-t">' + (ICON[g.kind] || '•') + ' ' + esc(KIND[g.kind] || g.kind) + (g.view ? ' <span style="font-weight:600;color:#4b5563">· ' + esc(g.view) + '</span>' : '') + '</div>'
    + (g.msg && !(g.kind === 'call' && g.call && s(g.msg).indexOf(g.call) === 0) ? '<div class="gc-cwu-m" style="color:#374151">' + esc(g.msg) + '</div>' : '')   /* a failed call's message is its call line: shown once */
    + (g.call ? '<div class="gc-cwu-m"><code>' + esc(g.call) + (g.status ? ' → ' + esc(g.status) : ' → no answer') + '</code></div>' : '')
    + (g.btn ? '<div class="gc-cwu-m">Button: <b>' + esc(g.btn) + '</b></div>' : '')
    + '<div class="gc-cwu-m">' + chips(g) + '</div>'
    + '<div class="gc-cwu-m" style="color:#6b7280">First ' + esc(when(g.firstAt)) + ' · last ' + esc(when(g.lastAt)) + '</div>'
    + '</div><div class="gc-cwu-n">' + n + '×</div></div></div>';
}
function views(d){
  var u = (d && d.usage) || {}, list = UI.role === 'all' ? ['pm', 'apm', 'office', 'admin'] : [UI.role];
  var h = list.map(function(r){
    var m = u[r] || {}, ks = Object.keys(m).sort(function(a, b){ return m[b] - m[a]; }).slice(0, 6);
    return '<div class="gc-cwu-v" data-cw-view-role="' + r + '"><b>' + esc(LABEL[r] || r) + '</b>' + (ks.length ? ks.map(function(k){ return '<div><span>' + esc(k) + '</span><span>' + m[k] + '</span></div>'; }).join('') : '<div><span style="color:#6b7280">Nothing yet</span></div>') + '</div>';
  }).join('');
  return '<h4>Most-used screens (7 days)</h4><div class="gc-cwu-views" data-cw-views>' + h + '</div>';
}
function paint(box){
  if (!box) return;
  if (!isAdmin()) { box.innerHTML = '<p data-cw-noadmin>Only an admin can see this.</p>'; return; }
  css();
  var d = UI.data, r = UI.role, all = d ? arr(d.groups).slice() : [];
  all.sort(function(a, b){ return s(a.lastAt) < s(b.lastAt) ? 1 : s(a.lastAt) > s(b.lastAt) ? -1 : 0; });
  var list = r === 'all' ? all : all.filter(function(g){ return ((g.roles || {})[r] || 0) > 0; });
  var pmN = all.filter(function(g){ var x = g.roles || {}; return (x.pm || 0) + (x.apm || 0) > 0; }).length;
  var h = '<div class="gc-cwu" data-cw-card><p>What broke for signed-in staff in the CRM in the last 7 days — page errors, failed calls and stuck buttons — by role, newest first. No names: a role and a scrubbed message only. New problems a PM or APM hits are sent to Owner 1, and the team gets a summary at 8:40 AM and 8:20 PM.</p>'
    + '<div class="gc-cwu-bar" role="group" aria-label="Role">'
    + FILTERS.map(function(x){ return '<button type="button" class="gc-cwu-b" data-cw-role="' + x[0] + '" aria-pressed="' + (r === x[0]) + '">' + x[1] + '</button>'; }).join('')
    + '<button type="button" class="gc-cwu-b" data-cw-re style="margin-left:auto">↻ Refresh</button></div>';
  if (UI.busy && !d) h += '<p>Loading…</p>';
  else if (UI.err) h += '<p data-cw-err style="color:#b91c1c;font-weight:600">' + esc(UI.err) + '</p>';
  else if (d) {
    h += '<div class="gc-cwu-sum"><div class="gc-cwu-tile"><b data-cw-n>' + list.length + '</b><span>problems' + (r === 'all' ? '' : ' for ' + esc(LABEL[r])) + ' (7 days)</span></div>'
      + '<div class="gc-cwu-tile"><b>' + pmN + '</b><span>hit by a PM or APM</span></div>'
      + '<div class="gc-cwu-tile"><b>' + list.reduce(function(t, g){ return t + (r === 'all' ? g.count : ((g.roles || {})[r] || 0)); }, 0) + '</b><span>times in all</span></div></div>';
    h += list.length ? list.slice(0, 40).map(row).join('') : '<p data-cw-none style="color:#15803d;font-weight:700">✅ Nothing broke' + (r === 'all' ? '' : ' for ' + esc(LABEL[r])) + ' in the last 7 days.</p>';
    h += views(d);
  }
  box.innerHTML = h + '</div>';
}
function render(box){
  if (!box) return;
  if (!box.__gcCw) {
    box.__gcCw = true;
    box.addEventListener('click', function(ev){
      try {
        var t = ev.target; if (!t || !t.closest) return;
        var b = t.closest('[data-cw-role]'); if (b) { UI.role = b.getAttribute('data-cw-role'); paint(box); return; }
        if (t.closest('[data-cw-re]')) { load(box); return; }
      } catch (e) {}
    });
  }
  if (!isAdmin()) { paint(box); return; }
  load(box);
}
var added = false, tries = 0;
function add(){
  try {
    if (added) return true;
    if (typeof W._gcAdmAddSection !== 'function' || !isAdmin()) return false;   /* admins only, by role */
    W._gcAdmAddSection({ id: 'crmwatch', after: 'fieldwatch', ic: '🩺', t: 'App problems', d: 'What broke for signed-in staff, by role (PM, APM, Office, Admin) — and the screens each role uses most', render: render });
    added = true; return true;
  } catch (e) { return false; }
}
function wait(){ if (add() || ++tries > 180) return; ST.call(W, wait, 1000); }   /* local only: waits for ⚙ Admin settings and the sign-in */
wait();
W.addEventListener('gc-signed-in', function(){ add(); });   /* patch HEALTH2: an admin who signs in after the 3 minutes above still gets the card (the page's own sign-in event; no timer, no cloud call) */
W._gcCrmWatchUI = { render: render, load: load, added: function(){ return added; } };
})(typeof window !== 'undefined' ? window : null);
