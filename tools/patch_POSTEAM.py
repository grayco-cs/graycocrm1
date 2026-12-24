#!/usr/bin/env python3
# POSTEAM (Phases 4–5 of docs/POSITIONS-PLAN.md, owner 12/9: "We are hiring new people soon, we need more PMs, estimators etc. Make
# sure when we add people we can give them roles — what they get, what texts etc. We are growing fast, make sure my CRM has room for
# us to grow."): ⚙ Admin → 🧩 Team & positions, inline tabs (no pop-ups, phone usable):
#   ➕ Add a person  name, title, cell, e-mail, position, start date, hourly / salary + a live preview of what they get (tabs, data,
#                   approvals, texts & alerts, routing jobs, quiet hours); Owners tick per-person extras (logged). Sends the normal
#                   sign-in (the temporary password shown once, "choose your own" at the first sign-in) and adds the people-list record.
#   🧩 Positions    Owners edit a position's powers, data scope and alert table with a checklist; + New position (custom); Reset to
#                   default; changes apply to everyone in it and are logged.
#   🔔 Alerts       the position × alert table (text / push / in-app / off + e-mail).
#   🔀 Routing      how bids / insurance / roofing leads go when several people hold the position (Owners).
#   👥 People       everyone's position; change it in place.      📜 History   every change (gc_position_audit).
# The rules are netlify/functions/_lib/positions-team.js, copied in verbatim (test_POSTEAM.mjs checks they are identical); the server
# is netlify/functions/positions.js. Idempotent: run it again → "already patched" (the block is never written over: later patches changed it).
#   python3 tools/patch_POSTEAM.py [index.html]
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TEAM_FILE = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'positions-team.js')
MARK = '__GC_PATCH_POSTEAM__'
ANCHOR = '<script id="gc-patch-multico">'
NEED = '<script id="gc-patch-posaccess">'
CB, CE = '/* ── positions-team.js (begin) ── */', '/* ── positions-team.js (end) ── */'

team = open(TEAM_FILE, encoding='utf-8').read().rstrip('\n')
assert '</script' not in team.lower(), 'positions-team.js must not contain a closing script tag'

UI = r"""
var T = W.__GC_POSTEAM__, D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
var FN = '/.netlify/functions/positions';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function api(q, body){
  return W.fetch(FN + (q || ''), { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    .then(function(r){ return r.json().then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; j._status = r.status; return j; }, function(){ return { ok: false, error: 'The server answered ' + r.status }; }); },
          function(e){ return { ok: false, error: 'Could not reach the server (' + s(e && e.message) + ').' }; });
}
/* patch NEWPERSON: + Add Employee → this form; old = the page's own form (kept: a pay record only, or when the server cannot be asked) */
var OLDADD = null;
/* a sheet over any screen, computer or phone: the form and 👥 People */
function sheetX(){ var o = D.getElementById('gc-np'); if (o) o.remove(); S.only = false; S.box = null; }
function sheetP(){
  sheetX(); css(); var o = D.createElement('div'); o.id = 'gc-np'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Add a person');
  o.style.cssText = 'position:fixed;inset:0;z-index:100090;background:rgba(17,24,39,.5);display:flex;justify-content:center;align-items:flex-start;padding:max(10px,env(safe-area-inset-top,0px)) 10px 10px;box-sizing:border-box;font:15px Inter,Arial,sans-serif';
  o.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:16px;width:100%;max-width:640px;max-height:100%;overflow:auto;padding:12px 14px 18px;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:18px">Add a person</b><button type="button" data-np-x aria-label="Close" style="border:0;background:#f3f4f6;border-radius:10px;min-width:44px;min-height:44px;font-size:18px;color:#1f2937;cursor:pointer">✕</button></div><div data-np-box></div></div>';
  D.body.appendChild(o); o.querySelector('[data-np-x]').onclick = sheetX;
  S.only = true; render(o.querySelector('[data-np-box]'));
}
W._gcNewPerson = function(old, opened){
  var ask = S.d && S.d.me ? Promise.resolve(S.d) : Promise.race([api('?action=list'), new Promise(function(r){ ST.call(W, function(){ r(null); }, 6000); })]);
  ask.then(function(j){
    if (j && j.ok && j.me) S.d = j;
    if (!(S.d && S.d.me && S.d.me.canAdd)) return old();
    if (opened) opened();
    OLDADD = old; S.tab = 'add'; S.result = null; S.err = ''; S.twin = null; sheetP();
  }).catch(function(){ old(); });
};
var LV = {}; T.LEVELS.forEach(function(l){ LV[l.id] = l; });
var S = { tab: 'add', d: null, loading: false, err: '', box: null, form: { name: '', email: '', cell: '', title: '', position: 'pm', start: today(), pay: 'hourly', extras: [] },
  result: null, sending: false, edit: '', draft: null, note: '', hist: null, newPos: { title: '', base: 'pm' }, showNew: false, custom: false, pnote: {} };

function css(){
  if (D.getElementById('gc-posteam-css')) return;
  var st = D.createElement('style'); st.id = 'gc-posteam-css';
  st.textContent = '.gpt{font:14px Inter,Arial,sans-serif;color:#1f2937;max-width:100%;box-sizing:border-box}.gpt *{box-sizing:border-box}'
    + '.gpt h4{margin:14px 0 6px;font-size:15px}.gpt .n{color:#4b5563;font-size:12.5px;line-height:1.45}.gpt .warn{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px}'
    + '.gpt .bad{background:#fef2f2;border:1px solid #fca5a5;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px;color:#991b1b}.gpt .good{background:#ecfdf5;border:1px solid #6ee7b7;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:13.5px}'
    + '.gpt-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 10px}.gpt-tab{min-height:38px;padding:0 12px;border-radius:999px;border:1px solid #d1d5db;background:#fff;color:#374151;font:600 13px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gpt-tab.on{background:#0f766e;border-color:#0f766e;color:#fff}'
    + '.gpt-grid{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}.gpt-col{flex:1 1 320px;min-width:0}'
    + '.gpt-card{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff;max-width:100%}.gpt-card.pv{background:#f9fafb}'
    + '.gpt label.f{display:block;font-size:12px;font-weight:700;color:#4b5563;margin:8px 0 3px}'
    + '.gpt input[type=text],.gpt input[type=email],.gpt input[type=tel],.gpt input[type=date],.gpt select{width:100%;min-height:42px;border:1px solid #d1d5db;border-radius:9px;padding:0 10px;font:15px Inter,Arial,sans-serif;background:#fff;color:#1f2937}'
    + '.gpt-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gpt-row>*{flex:1 1 140px;min-width:0}'
    + '.gpt-b{min-height:42px;padding:0 14px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gpt-b.g{background:#fff;color:#0f766e}.gpt-b.r{background:#fff;color:#b91c1c;border-color:#fca5a5}.gpt-b[disabled]{opacity:.5;cursor:default}'
    + '.gpt-chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:#f3f4f6;color:#374151;margin:2px 4px 2px 0}.gpt-chip.c{background:#fef3c7;color:#92400e}.gpt-chip.k{background:#e0f2fe;color:#075985}.gpt-chip.l{background:#fee2e2;color:#991b1b}'
    + '.gpt ul{margin:4px 0 4px 18px;padding:0}.gpt li{margin:2px 0;font-size:13px;line-height:1.4}'
    + '.gpt table.al{width:100%;border-collapse:collapse;font-size:12.5px}.gpt table.al td,.gpt table.al th{padding:5px 4px;border-top:1px solid #f3f4f6;text-align:left;vertical-align:top}.gpt table.al th{font-size:11px;color:#6b7280;text-transform:uppercase}'
    + '.gpt .scroll{overflow-x:auto;max-width:100%}.gpt .caps{columns:2 260px;column-gap:16px}.gpt .caps label{display:flex;gap:6px;align-items:flex-start;font-size:13px;margin:3px 0;break-inside:avoid}.gpt .caps .area{font-weight:800;font-size:12px;color:#0f766e;margin:8px 0 2px;break-after:avoid}'
    + '.gpt .pw{font:700 18px ui-monospace,Menlo,monospace;letter-spacing:1px;background:#fff;border:1px dashed #0f766e;border-radius:8px;padding:6px 10px;display:inline-block;margin:4px 0;user-select:all}'
    + '@media (max-width:600px){.gpt .caps{columns:1}.gpt-b{width:100%}}';
  D.head.appendChild(st);
}
function me(){ return (S.d && S.d.me) || { owner: false, exec: false, canManage: false, canAdd: false }; }
function positions(){ return S.d && Array.isArray(S.d.positions) ? S.d.positions : T.list({}).map(function(p){ return Object.assign({}, p, { holders: 0, version: 0 }); }); }
function posById(id){ var p = positions().filter(function(x){ return x.id === id; })[0]; return p || T.effective({}, id); }
function load(){
  S.loading = true; paint();
  return api('?action=list').then(function(j){ S.loading = false; if (j && j.ok) { S.d = j; S.err = ''; } else S.err = (j && j.error) || 'Could not load.'; paint(); return j; });
}
function lvSel(name, cur, dis){ return '<select data-lv="' + esc(name) + '"' + (dis ? ' disabled' : '') + '>' + T.LEVELS.map(function(l){ return '<option value="' + l.id + '"' + (l.id === cur ? ' selected' : '') + '>' + esc(l.label) + '</option>'; }).join('') + '</select>'; }

/* ── the preview: what this person gets ── */
function previewHtml(pos, extras){
  var pv = T.preview(pos, { extras: { add: extras || [] } }); if (!pv) return '';
  var h = '<div class="gpt-card pv" data-preview><div style="font-weight:800;font-size:15px">What ' + (/^[AEIOU]/i.test(pv.title) ? 'an ' : 'a ') + esc(pv.title) + ' gets</div>'
    + '<div class="n">Works like: <b>' + esc(pv.worksLike) + '</b>' + (pv.tier === 'owner' ? ' · Owner (every power)' : pv.tier === 'executive' ? ' · Executive (admin powers, no owner-only areas unless an Owner turns them on)' : '') + (pv.access.restricted ? ' · Marketing only (never staff data)' : '') + '</div>'
    + '<h4>🗂 Tabs and pages</h4><div class="n"><b>Desk:</b> ' + pv.tabs.desk.map(esc).join(' · ') + '<br><b>Phone (GrayCo Field):</b> ' + pv.tabs.phone.map(esc).join(' · ') + '</div>'
    + '<h4>👁 Data they see</h4><ul>' + pv.data.map(function(x){ return '<li>' + esc(x.label) + ': <b>' + esc(x.text) + '</b></li>'; }).join('') + '</ul>'
    + (pv.access.mySCOPE ? '<div class="n">Only their own work: an Estimator sees only his own bids; a PM his own jobs (hidden on screen today; the server lock comes later).</div>' : '')
    + '<h4>✅ What they approve</h4>' + (pv.approvals.length ? '<ul>' + pv.approvals.map(function(a){ return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<div class="n">Nothing to approve.</div>')
    + '<h4>📱 Texts and alerts</h4><div class="scroll"><table class="al"><tr><th>Alert</th><th>How</th><th>E-mail</th></tr>'
    + pv.alerts.map(function(a){ return '<tr><td>' + esc(a.label) + '</td><td>' + esc((LV[a.level] || {}).label || a.level) + '</td><td>' + (a.mail ? '✓' : '—') + '</td></tr>'; }).join('') + '</table></div>'
    + '<div class="n">Each person can still change their own 🔔 switches on their profile; Owners can change the table for the whole position (🧩 Positions).</div>'
    + '<h4>🔀 Work that goes to them</h4>' + (pv.routes.length ? '<ul>' + pv.routes.map(function(r){ return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '<div class="n">Only what is assigned to them.</div>')
    + '<h4>🌙 Quiet hours</h4><div class="n">' + esc(pv.quiet) + '</div>'
    + (pv.extras.length ? '<h4>➕ Extra powers for this person</h4><div>' + pv.extras.map(function(c){ return '<span class="gpt-chip c">' + esc((T.CAP_INFO[c] || [])[1] || c) + '</span>'; }).join('') + '</div>' : '')
    + '<div class="n" style="margin-top:8px">' + esc(pv.note) + '</div></div>';
  return h;
}

/* ── ➕ Add a person ── */
function pickerHtml(){
  var M = me(), cur = S.form.position, cust = positions().filter(function(p){ return p.custom && !p.archived; });
  return '<select data-f="position">' + T.PICKER.map(function(o){ var dis = o.ownerOnly && !M.owner; return '<option value="' + o.id + '"' + (o.id === cur ? ' selected' : '') + (dis ? ' disabled' : '') + '>' + esc(o.label) + (dis ? ' (Owners only)' : '') + '</option>'; }).join('')
    + (cust.length ? '<optgroup label="Your positions">' + cust.map(function(p){ return '<option value="' + esc(p.id) + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(p.title) + '</option>'; }).join('') + '</optgroup>' : '')
    + '<option value="__custom"' + (S.custom ? ' selected' : '') + '>Custom… (a new position)</option></select>';
}
function extrasHtml(pos){
  var M = me(); if (!M.owner) return '';
  var have = {}; arr(pos.caps).forEach(function(c){ have[c] = 1; });
  var by = {}; Object.keys(T.CAP_INFO).forEach(function(c){ var a = T.CAP_INFO[c][0]; if (have[c] || /^legacy\./.test(c) || T.CAP_INFO[c][0] === 'Owner only') return; (by[a] = by[a] || []).push(c); });
  return '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">➕ Extra powers for this person (Owners only, logged)</summary><div class="caps">'
    + Object.keys(by).map(function(a){ return '<div class="area">' + esc(a) + '</div>' + by[a].map(function(c){ return '<label><input type="checkbox" data-x="' + esc(c) + '"' + (S.form.extras.indexOf(c) > -1 ? ' checked' : '') + '> ' + esc(T.CAP_INFO[c][1]) + '</label>'; }).join(''); }).join('') + '</div></details>';
}
function addHtml(){
  var M = me(), F = S.form;
  if (S.result) {
    var R = S.result;
    return '<div class="good" data-added><div style="font-weight:800;font-size:15px">✓ ' + esc(R.person && R.person.name) + ' is on the team as ' + esc(R.position && R.position.title) + '</div>'
      + (R.tempPassword ? '<div style="margin-top:6px">Their sign-in: <b>' + esc(R.email) + '</b> at crm.grayco-cs.com, temporary password (shown once — give it to them in person or by phone):</div><div class="pw" data-pw>' + esc(R.tempPassword) + '</div> <button type="button" class="gpt-b g" data-a="copysign">📋 Copy the sign-in</button><div class="n">At the first sign-in they choose their own password. Next: give them a lead (Leads → 👤 Assign) or put them on a job (the job → 👥 Job team). They see only what is theirs.</div>'
        : '<div class="n">' + esc(R.note || 'Their sign-in was switched back on.') + '</div>')
      + (R.tempPassword && R.note ? '<div class="n">' + esc(R.note) + '</div>' : '')
      + '<div class="gpt-row" style="margin-top:10px"><button type="button" class="gpt-b" data-a="again">+ Add another person</button><button type="button" class="gpt-b g" data-a="tab" data-t="people">👥 See everyone</button></div></div>';
  }
  if (!M.canAdd) return '<div class="warn">Adding people is for the Owners' + (M.exec ? ' (an Owner can turn on 👥 Team access for you in ⚙ Admin → 👑 Owners & Executives)' : '') + '.</div>';
  var pos = S.custom ? null : posById(F.position);
  var form = '<div class="gpt-card"><div class="gpt-row"><div><label class="f">Name</label><input type="text" data-f="name" value="' + esc(F.name) + '" autocomplete="off"></div>'
    + '<div><label class="f">Title (what they are called)</label><input type="text" data-f="title" value="' + esc(F.title) + '" placeholder="' + esc(pos ? pos.title : '') + '"></div></div>'
    + '<div class="gpt-row"><div><label class="f">Cell</label><input type="tel" data-f="cell" value="' + esc(F.cell) + '" inputmode="tel"></div>'
    + '<div><label class="f">Work e-mail (their sign-in)</label><input type="email" data-f="email" value="' + esc(F.email) + '" autocomplete="off"></div></div>'
    + '<label class="f">Position</label>' + pickerHtml()
    + (S.custom ? customHtml() : '')
    + '<div class="gpt-row"><div><label class="f">Start date</label><input type="date" data-f="start" value="' + esc(F.start) + '"></div>'
    + '<div><label class="f">Pay (for the ADP set-up)</label><select data-f="pay">' + (pos && pos.tier === 'owner' ? '<option value="owner" selected>Owner</option>' : '') + '<option value="hourly"' + (F.pay === 'hourly' ? ' selected' : '') + '>Hourly</option><option value="salary"' + (F.pay === 'salary' ? ' selected' : '') + '>Salary</option></select></div></div>'
    + (pos ? extrasHtml(pos) : '')
    + (S.err ? '<div class="bad" data-err>' + esc(S.err) + '</div>' : '')
    + (S.twin ? '<div class="warn" data-twin><b>' + esc(S.twin.name) + '</b> is already on the Employees list (' + esc([S.twin.email, S.twin.role].filter(Boolean).join(', ')) + '). Is it the same person?<div class="gpt-row" style="margin-top:8px"><button type="button" class="gpt-b" data-a="twin" data-id="' + esc(S.twin.id) + '">Yes, use that record</button><button type="button" class="gpt-b g" data-a="twin">No, somebody else</button></div></div>' : '')   /* patch NEWPERSON */
    + '<div class="gpt-row" style="margin-top:12px"><button type="button" class="gpt-b" data-a="add"' + (S.sending || S.custom ? ' disabled' : '') + '>' + (S.sending ? 'Adding…' : '+ Add them and make the sign-in') + '</button></div>'
    + '<div class="n" style="margin-top:6px">They get the normal CRM sign-in (a temporary password shown here once; they choose their own at the first sign-in). Pay amounts stay in Payroll.</div>'
    + (OLDADD ? '<div style="margin-top:8px"><button type="button" class="gpt-b g" data-a="payonly">' + esc(OLDADD.lbl || 'Pay record only, no sign-in') + '</button></div>' : '') + '</div>';   /* patch NEWPERSON */
  return '<div class="gpt-grid"><div class="gpt-col">' + form + '</div><div class="gpt-col">' + (pos ? previewHtml(pos, F.extras) : '<div class="gpt-card pv n">Make the new position first; its preview shows here.</div>') + '</div></div>';
}
function baseSel(cur, attr){
  var M = me();
  return '<select ' + attr + '>' + Object.keys(T.LEGACY).filter(function(id){ return id !== 'owner' && (M.owner || id !== 'executive'); }).map(function(id){ var p = T.effective({}, id); return '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(p.title) + '</option>'; }).join('') + '</select>';
}
function customHtml(){
  var M = me();
  if (!M.canManage) return '<div class="warn">Only an Owner makes new positions (🧩 Positions). Pick the closest one for now.</div>';
  return '<div class="gpt-card"><div style="font-weight:700">New position</div><div class="gpt-row"><div><label class="f">Title</label><input type="text" data-np="title" value="' + esc(S.newPos.title) + '" placeholder="e.g. Service Manager"></div>'
    + '<div><label class="f">Works like</label>' + baseSel(S.newPos.base, 'data-np="base"') + '</div></div>'
    + '<div class="gpt-row" style="margin-top:8px"><button type="button" class="gpt-b" data-a="create">Make this position</button></div><div class="n">It starts with the powers and alerts of the one it works like; change them any time in 🧩 Positions.</div></div>';
}

/* ── 🧩 Positions ── */
function badge(p){ return (p.builtin ? '<span class="gpt-chip">built-in</span>' : '<span class="gpt-chip k">custom</span>') + (p.builtin && p.edited ? '<span class="gpt-chip c">changed</span>' : '') + (p.locked ? '<span class="gpt-chip l">🔒 Owners</span>' : '') + (p.archived ? '<span class="gpt-chip">archived</span>' : ''); }
function capsEditor(p, d){
  var M = me(), mine = {}; arr(S.d && S.d.me && S.d.me.caps).forEach(function(c){ mine[c] = 1; });
  var by = {}; Object.keys(T.CAP_INFO).forEach(function(c){ var a = T.CAP_INFO[c][0]; (by[a] = by[a] || []).push(c); });
  var ro = !canEdit(p);
  return '<div class="caps">' + Object.keys(by).map(function(a){ return '<div class="area">' + esc(a) + '</div>' + by[a].map(function(c){
    var never = /^(owners\.manage|secrets\.view|security\.manage|positions\.owner_caps|audit\.purge)$/.test(c), legacy = /^legacy\./.test(c), oo = T.CAP_INFO[c][0] === 'Owner only' || /^(money\.bank|payroll\.view\.owner|data\.restore)$/.test(c);
    var dis = ro || never || legacy || (oo && !M.owner);
    return '<label' + (dis ? ' style="color:#9ca3af"' : '') + '><input type="checkbox" data-cap="' + esc(c) + '"' + (d.caps.indexOf(c) > -1 ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' + esc(T.CAP_INFO[c][1]) + (never ? ' 🔒' : oo ? ' 👑' : '') + '</label>'; }).join(''); }).join('') + '</div>';
}
function canEdit(p){ var M = me(); if (!M.canManage || p.id === 'owner') return false; if (p.locked && !M.owner) return false; if (!M.owner && M.positionId === p.id) return false; return true; }
function editorHtml(p){
  var d = S.draft, ro = !canEdit(p);
  return '<div class="gpt-card" data-editor="' + esc(p.id) + '"><div style="font-weight:800">Edit: ' + esc(p.title) + '</div>'
    + (ro ? '<div class="warn">' + (p.id === 'owner' ? 'The Owner position is every power; it is never edited.' : 'Only an Owner changes this position.') + '</div>' : '')
    + '<label class="f">Title</label><input type="text" data-d="title" value="' + esc(d.title) + '"' + (ro ? ' disabled' : '') + '>'
    + '<h4>👁 Data they see</h4><div class="gpt-row">' + ['leads', 'jobs', 'money', 'people'].map(function(a){ return '<div><label class="f">' + esc({ leads: 'Leads / bids', jobs: 'Jobs', money: 'Money', people: 'People' }[a]) + '</label><select data-sc="' + a + '"' + (ro ? ' disabled' : '') + '>' + ['own', 'team', 'company', 'all'].map(function(v){ return '<option value="' + v + '"' + (d.scope[a] === v ? ' selected' : '') + '>' + esc(T.SCOPE_TEXT[v]) + '</option>'; }).join('') + '</select></div>'; }).join('') + '</div>'
    + '<div class="n">Hidden on screen today; the server lock is the next project (Phase 7b).</div>'
    + '<h4>📱 Texts and alerts for everyone in this position</h4><div class="scroll"><table class="al"><tr><th>Alert</th><th>How</th><th>E-mail</th></tr>'
    + T.ALERT_KINDS.map(function(k){ var a = d.alerts[k.id] || {}; return '<tr><td>' + esc(k.label) + '</td><td>' + lvSel(k.id, a.level, ro) + '</td><td>' + (k.noMail ? '—' : '<input type="checkbox" data-mail="' + k.id + '"' + (a.mail ? ' checked' : '') + (ro ? ' disabled' : '') + '>') + '</td></tr>'; }).join('') + '</table></div>'
    + '<h4>🔑 Powers</h4><div class="n">👑 owner-only (an Owner gives them) · 🔒 never through a position. Screens follow “works like” until each screen reads these (Phase 6); the payroll power sets the payroll flag now.</div>' + capsEditor(p, d)
    + (S.note ? '<div class="' + (/^✓/.test(S.note) ? 'good' : 'bad') + '" data-note>' + esc(S.note) + '</div>' : '')
    + '<div class="gpt-row" style="margin-top:10px">' + (ro ? '' : '<button type="button" class="gpt-b" data-a="save">Save for everyone in it (' + (p.holders || 0) + ')</button>')
    + (!ro && p.builtin && p.edited ? '<button type="button" class="gpt-b g" data-a="reset">Reset to default</button>' : '')
    + (!ro && p.custom ? '<button type="button" class="gpt-b r" data-a="archive">' + (p.archived ? 'Bring back' : 'Archive') + '</button>' : '')
    + '<button type="button" class="gpt-b g" data-a="close">Close</button></div></div>';
}
function positionsHtml(){
  var M = me(), L = positions();
  var h = (S.d && !S.d.ready ? '<div class="warn">Run <b>docs/positions.sql</b> in Supabase to save changes to positions. Until then every position is its built-in default (Add a person works already).</div>' : '')
    + '<div class="n">Changes apply to everyone in the position and are logged (📜 History). New people: ➕ Add a person.</div>';
  if (M.canManage) h += '<div class="gpt-row" style="margin:8px 0"><button type="button" class="gpt-b g" data-a="shownew">+ New position</button></div>' + (S.showNew ? customHtml() : '');
  h += L.map(function(p){
    return '<div class="gpt-card" data-pos="' + esc(p.id) + '"><div class="gpt-row" style="align-items:flex-start"><div style="flex:3 1 220px"><div style="font-weight:800">' + esc(p.title) + '</div><div class="n">Works like ' + esc((T.effective({}, p.base) || {}).title || p.base) + ' · ' + (p.holders || 0) + ' ' + ((p.holders || 0) === 1 ? 'person' : 'people') + '</div><div>' + badge(p) + '</div></div>'
      + '<div style="flex:1 1 120px;text-align:right"><button type="button" class="gpt-b g" data-a="edit" data-id="' + esc(p.id) + '">' + (canEdit(p) ? 'Edit' : 'View') + '</button></div></div>'
      + (S.pnote[p.id] ? '<div class="n">' + esc(S.pnote[p.id]) + '</div>' : '') + '</div>' + (S.edit === p.id && S.draft ? editorHtml(p) : '');
  }).join('');
  return h;
}
/* ── 🔔 the position × alert table ── */
function alertsHtml(){
  var L = positions().filter(function(p){ return !p.archived; });
  return '<div class="n">One row per position (texts: 📱 text · 📲 push · 🔔 in-app · — off; ✉ = e-mail). Change a row in 🧩 Positions → Edit. Each person’s own 🔔 switches still win.</div>'
    + '<div class="scroll" data-alerts><table class="al"><tr><th>Position</th>' + T.ALERT_KINDS.map(function(k){ return '<th title="' + esc(k.label) + '">' + esc(k.label.replace(/\s*\(.*\)$/, '').slice(0, 18)) + '</th>'; }).join('') + '</tr>'
    + L.map(function(p){ return '<tr><td><b>' + esc(p.title) + '</b></td>' + T.ALERT_KINDS.map(function(k){ var a = p.alerts[k.id] || {}; return '<td>' + ({ text: '📱', push: '📲', inapp: '🔔', off: '—' }[a.level] || '') + (a.mail ? ' ✉' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
}
/* ── 🔀 Routing ── */
function routingHtml(){
  var M = me(), R = (S.d && S.d.routing) || T.MODE_DEFAULT;
  return '<div class="n">When the CRM gives a new lead to ONE person by itself, and several people hold the position. Never a person typed into the code.</div>'
    + Object.keys(T.ROUTING).map(function(k){ var r = T.ROUTING[k];
      return '<div class="gpt-card" data-route="' + k + '"><div style="font-weight:800">' + esc(r.label) + '</div><div class="n">Seat: ' + esc(r.seat) + ' (⚙ Admin → Team roles)</div>'
        + Object.keys(r.modes).map(function(m){ return '<label style="display:flex;gap:8px;margin:6px 0;align-items:flex-start;font-size:13px"><input type="radio" name="gpt-r-' + k + '" data-route-mode="' + k + '" value="' + m + '"' + (R[k] === m ? ' checked' : '') + (M.owner && S.d && S.d.ready ? '' : ' disabled') + '> ' + esc(r.modes[m]) + '</label>'; }).join('') + '</div>';
    }).join('') + (M.owner ? '' : '<div class="n">Owners change these.</div>');
}
/* ── 👥 People ── */
function peopleHtml(){
  var M = me(), P = arr(S.d && S.d.people);
  if (!P.length) return '<div class="n">' + (S.loading ? 'Loading…' : 'Nobody on the list yet.') + '</div>';
  var L = positions().filter(function(p){ return !p.archived; });
  return P.map(function(x){
    var opts = L.map(function(p){ var dis = (p.tier === 'owner' || p.tier === 'executive') && !M.owner; return '<option value="' + esc(p.id) + '"' + (p.id === x.position ? ' selected' : '') + (dis ? ' disabled' : '') + '>' + esc(p.title) + '</option>'; }).join('');
    return '<div class="gpt-card" data-person="' + esc(x.email) + '"><div class="gpt-row"><div style="flex:2 1 200px"><div style="font-weight:700">' + esc(x.name || x.email) + '</div><div class="n">' + esc(x.title || x.positionTitle) + (x.explicit ? '' : ' · from their profile') + (arr(x.extras.add).length ? ' · ' + arr(x.extras.add).length + ' extra' : '') + '</div></div>'
      + (M.owner || M.exec ? '<div style="flex:2 1 200px"><select data-pp="' + esc(x.email) + '"' + (low(x.email) === low(M.email) && !M.owner ? ' disabled' : '') + '>' + (x.position ? '' : '<option value="" selected>Staff</option>') + opts + '</select></div><div style="flex:0 1 110px"><button type="button" class="gpt-b g" data-a="assign" data-e="' + esc(x.email) + '">Save</button></div>' : '<div>' + esc(x.positionTitle) + '</div>')
      + '</div>' + (S.pnote['p:' + x.email] ? '<div class="n" data-pnote>' + esc(S.pnote['p:' + x.email]) + '</div>' : '') + '</div>';
  }).join('');
}
function historyHtml(){
  if (!S.hist) return '<div class="n">Loading…</div>';
  if (!S.hist.length) return '<div class="n">No changes yet.</div>';
  return S.hist.map(function(h){ return '<div class="gpt-card"><div style="font-weight:700">' + esc(h.action) + (h.position_id ? ' · ' + esc((posById(h.position_id) || {}).title || h.position_id) : '') + (h.staff_email ? ' · ' + esc(h.staff_email) : '') + '</div><div class="n">' + esc(s(h.at).replace('T', ' ').slice(0, 16)) + ' · by ' + esc(h.actor) + '</div></div>'; }).join('');
}
var TABS = [['add', '+ Add a person'], ['positions', '🧩 Positions'], ['alerts', '🔔 Alerts table'], ['routing', '🔀 Routing'], ['people', '👥 People'], ['history', '📜 History']];
function paint(){
  var box = S.box; if (!box || !box.isConnected) return;
  css();
  var body = S.tab === 'add' ? addHtml() : S.tab === 'positions' ? positionsHtml() : S.tab === 'alerts' ? alertsHtml() : S.tab === 'routing' ? routingHtml() : S.tab === 'people' ? peopleHtml() : historyHtml();
  box.innerHTML = '<div class="gpt" data-gpt><div class="gpt-tabs" role="tablist">' + TABS.filter(function(t){ return !S.only || /^(add|people)$/.test(t[0]); }).map(function(t){ return '<button type="button" role="tab" class="gpt-tab' + (S.tab === t[0] ? ' on' : '') + '" data-a="tab" data-t="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>'
    + (S.d && !S.d.ready && S.tab === 'add' && !S.only ? '<div class="n" style="margin-bottom:6px">docs/positions.sql is not run yet: the person gets today’s fields for the position (that is what decides access today); the position itself is kept once it is run.</div>' : '')
    + (S.err && S.tab !== 'add' ? '<div class="bad">' + esc(S.err) + '</div>' : '') + body + '</div>';
}
function draftOf(p){ return { title: p.title, caps: p.caps.slice(), scope: Object.assign({}, p.scope), alerts: JSON.parse(JSON.stringify(p.alerts)) }; }
function newId(){ return 'USR' + Date.now().toString(36) + Math.floor(Math.random() * 9999).toString(36); }
/* patch NEWPERSON */
function stampP(u, o){ try { return (W._gcPeopleStamp && W._gcPeopleStamp(u, o)) || {}; } catch (e) { return {}; } }
function onList(em){ return arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === low(em); })[0] || null; }
function nameKey(v){ return low(v).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim(); }
function sameName(F){ if (onList(F.email)) return null; var k = nameKey(F.name); return k && arr(W._crm && W._crm.users).filter(function(u){ return u && u.id && !u.deleted && nameKey(u.name) === k && !/^(admin|owner)/i.test(s(u.role)); })[0] || null; }
/* they can sign in already: put them on the Employees list with this position; the sign-in stays as it is */
function hasSignIn(j, F){
  if (!j || j.ok || !/already on the team/i.test(s(j.error))) return j;
  var u = onList(F.email); if (u && u.active !== false && !u.departed) { j.error = s(u.name) + ' is already on the team and can sign in. To change what they do: 👥 People, above.'; return j; }
  if (arr(S.d && S.d.people).some(function(x){ return x && low(x.email) === low(F.email) && /^(owner|executive)$/.test(s(x.position)); })) return j;   /* never changes an Owner */
  var pid = W._gcRoleAdm ? W._gcRoleAdm.presetFor(F.position) : F.position;
  return api('', { action: 'assign', email: low(F.email), position: pid }).then(function(r){
    if (!r || !r.ok) return r || j; var L = r.legacy || {};
    return { ok: true, email: low(F.email), position: r.position, legacy: L, note: 'They could sign in already: that stays as it is, with their own password. Now they are on the Employees list too.',
      person: { name: s(F.name), email: low(F.email), role: L.peopleRole, title: s(F.title) || r.position.title, phone: s(F.cell), payType: L.payType || F.pay, startDate: F.start, positionId: r.position.id } };
  });
}
function sayP(m){ var t = D.createElement('div'); t.textContent = m; t.setAttribute('role', 'status'); t.setAttribute('data-gc-np-say', '1'); t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;margin:auto;max-width:460px;background:#1f2937;color:#fff;padding:12px 16px;border-radius:12px;z-index:100200;font:14px/1.4 Inter,Arial,sans-serif'; D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, 7000); }
/* ⚙ Admin → Employees → EDIT → another role: what they can open follows (the sign-in list kept the old position) */
W._gcPersonRole = function(was, now){
  try {
    if (!was || !now || !s(now.role) || low(was.role) === low(now.role) || /^(admin|owner)/i.test(s(was.role)) || !low(now.email || was.email)) return;
    var id = Object.keys(T.LEGACY).filter(function(k){ return low(T.LEGACY[k].peopleRole) === low(now.role); })[0] || (W.__GC_POSCORE__ ? W.__GC_POSCORE__.fromPeopleRole(now.role) : ''), L = T.LEGACY[id], em = low(now.email || was.email), nm = s(now.name || was.name);
    if (!L || L.role === 'admin' || L.payroll || L.restricted) { sayP(nm + ' is ' + s(now.role) + ' on the list. Set what they can open in 🧩 Team & positions → 👥 People.'); return; }
    now.positionId = id;
    api('', { action: 'assign', email: em, position: id }).then(function(r){
      if (r && r.ok) sayP('✓ ' + nm + ' now has the ' + s(r.position && r.position.title) + ' screens. They see them the next time they open the CRM.');
      else if (r && r._status !== 404 && !/not on the Team access list/i.test(s(r.error))) sayP(nm + ' is ' + s(now.role) + ' on the list, but what they can open did not change: ' + s(r && r.error));
    });
  } catch (e) {}
};
/* the people-list record (the same way a hired candidate is added: _setUsers + the sync) */
function peopleRec(p){
  if (!p || !p.email) return false;
  var cur = arr(W._crm && W._crm.users), hit = cur.filter(function(u){ return u && (p.recId ? s(u.id) === s(p.recId) : low(u.email) === low(p.email)); })[0];
  if (hit) { p = Object.assign({}, p, { payType: hit.payType || p.payType, phone: hit.phone || p.phone }); try { if (W._gcHasDeparted && W._gcHasDeparted(hit.name) && W._gcRehireEmployee) W._gcRehireEmployee(hit.name); } catch (e) {} }   /* patch NEWPERSON: pay and phone on file stay; back at work */
  var next;
  if (hit) next = cur.map(function(u){ return u === hit ? Object.assign({}, u, { departed: false, tombstoned: false }, stampP(u, { role: p.role, title: p.title, email: p.email }), { email: p.email }, { role: p.role, title: p.title, positionId: p.positionId, active: true, phone: u.phone || p.phone, payType: p.payType || u.payType, hireDate: u.hireDate || p.startDate }) : u; });
  else next = cur.concat([{ id: newId(), name: p.name, email: p.email, password: '', role: p.role, title: p.title, phone: p.phone, payType: p.payType, active: true, hireDate: p.startDate || today(), positionId: p.positionId, addedFrom: 'positions' }]);
  try { if (W._setUsers) W._setUsers(function(c){ c = arr(c); var h2 = c.filter(function(u){ return u && (hit ? s(u.id) === s(hit.id) : low(u.email) === low(p.email)); })[0]; var a = h2 ? c.map(function(u){ return u === h2 ? next.filter(function(x){ return low(x.email) === low(p.email); })[0] : u; }) : c.concat(next.filter(function(x){ return low(x.email) === low(p.email); })); if (W._crm) W._crm.users = a; return a; }); else if (W._crm) W._crm.users = next; } catch (e) {}
  try { if (W._gcApplySync) W._gcApplySync('users', (W._crm && W._crm.users) || next); } catch (e) {}
  return true;
}
function onClick(e){
  var b = e.target.closest && e.target.closest('[data-a]'); if (!b || !S.box.contains(b)) return;
  var a = b.getAttribute('data-a');
  if (a === 'tab') { S.tab = b.getAttribute('data-t'); S.err = ''; if (S.tab === 'history') api('?action=history').then(function(j){ S.hist = arr(j && j.audit); paint(); }); paint(); return; }
  if (a === 'payonly') { var og = OLDADD; OLDADD = null; sheetX(); if (og) og(); try { var top = D.querySelector('main'); if (top) top.scrollTop = 0; W.scrollTo(0, 0); } catch (e2) {} return; }   /* patch NEWPERSON */
  if (a === 'copysign' && S.result) { var RS = S.result, tx = 'GrayCo CRM: https://crm.grayco-cs.com\nE-mail: ' + s(RS.email) + '\nFirst password: ' + s(RS.tempPassword) + '\nYou choose your own password when you sign in.';
    var done = function(){ b.textContent = '✓ Copied'; }; try { W.navigator.clipboard.writeText(tx).then(done, function(){ b.textContent = 'Press and hold the password to copy it'; }); } catch (e3) { b.textContent = 'Press and hold the password to copy it'; } return; }
  if (a === 'again') { S.result = null; S.form = { name: '', email: '', cell: '', title: '', position: S.form.position, start: today(), pay: 'hourly', extras: [] }; paint(); return; }
  if (a === 'twin') { var tw = b.getAttribute('data-id'); S.twin = null; S.twinOk = tw || 'other'; var ab = S.box.querySelector('[data-a="add"]'); if (ab) { paint(); ab = S.box.querySelector('[data-a="add"]'); if (ab) ab.click(); } return; }   /* patch NEWPERSON */
  if (a === 'add') {
    var F = S.form;
    if (!s(F.name)) { S.err = 'Type their name.'; paint(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(F.email))) { S.err = 'Type a valid work e-mail (it is their sign-in).'; paint(); return; }
    if (!S.twinOk) { S.twin = sameName(F); if (S.twin) { S.err = ''; paint(); return; } }   /* patch NEWPERSON: typed in before with another e-mail */
    var recId = S.twinOk && S.twinOk !== 'other' ? S.twinOk : ''; S.twinOk = '';
    S.sending = true; S.err = ''; paint();
    api('', { action: 'add-person', name: F.name, email: low(F.email), cell: F.cell, title: F.title, position: F.position, startDate: F.start, pay: posById(F.position).tier === 'owner' ? 'owner' : F.pay, extras: { add: F.extras } }).then(function(j){ return hasSignIn(j, F); }).then(function(j){   /* patch NEWPERSON */
      if (j && j.person && recId) j.person.recId = recId;
      S.sending = false;
      if (j && j.ok) { S.result = j; peopleRec(j.person); load(); } else S.err = (j && j.error) || 'Not added.';
      paint();
    });
    return;
  }
  if (a === 'create') {
    var np = S.newPos; if (!s(np.title)) { S.err = 'Type the new position’s title.'; S.note = S.err; paint(); return; }
    api('', { action: 'create', title: np.title, base: np.base }).then(function(j){
      if (j && j.ok) { S.custom = false; S.showNew = false; S.newPos = { title: '', base: 'pm' }; S.form.position = j.position.id; S.err = ''; S.pnote[j.position.id] = '✓ Made. Edit its powers and alerts any time.'; load(); }
      else { S.err = (j && j.error) || 'Not made.'; paint(); }
    });
    return;
  }
  if (a === 'shownew') { S.showNew = !S.showNew; paint(); return; }
  if (a === 'edit') { var id = b.getAttribute('data-id'); if (S.edit === id) { S.edit = ''; S.draft = null; } else { S.edit = id; S.draft = draftOf(posById(id)); S.note = ''; } paint(); return; }
  if (a === 'close') { S.edit = ''; S.draft = null; paint(); return; }
  if (a === 'save' || a === 'reset' || a === 'archive') {
    var p = posById(S.edit), body = a === 'save' ? { action: 'save', id: p.id, title: S.draft.title, caps: S.draft.caps, scope: S.draft.scope, alerts: S.draft.alerts, version: p.version } : a === 'reset' ? { action: 'reset', id: p.id } : { action: 'archive', id: p.id, on: !p.archived };
    api('', body).then(function(j){
      if (j && j.ok) { S.note = '✓ Saved' + (j.synced ? ' — ' + j.synced + ' ' + (j.synced === 1 ? 'person' : 'people') + ' updated' : '') + (arr(j.notes).length ? '. ' + j.notes.join(' ') : '.'); load().then(function(){ var q = posById(p.id); if (q && S.edit) S.draft = draftOf(q); paint(); }); }
      else { S.note = (j && j.error) || 'Not saved.'; paint(); }
    });
    return;
  }
  if (a === 'assign') {
    var em = b.getAttribute('data-e'), sel = S.box.querySelector('select[data-pp="' + em + '"]'), pid = sel && sel.value;
    if (!pid) { S.pnote['p:' + em] = 'Pick a position.'; paint(); return; }
    S.pnote['p:' + em] = 'Saving…'; paint();
    api('', { action: 'assign', email: em, position: pid }).then(function(j){
      S.pnote['p:' + em] = j && j.ok ? '✓ Now ' + j.position.title + (j.note ? ' — ' + j.note : '') : (j && j.error) || 'Not saved.';
      if (j && j.ok) { var u = arr(W._crm && W._crm.users).filter(function(x){ return low(x.email) === low(em); })[0]; if (u) peopleRec({ email: em, name: u.name, role: j.legacy.peopleRole, title: u.title || j.position.title, positionId: j.position.id, payType: j.legacy.payType }); load(); } else paint();
    });
  }
}
function onInput(e){
  var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
  if (f) {
    if (f === 'position') { if (t.value === '__custom') { S.custom = true; } else { S.custom = false; S.form.position = t.value; S.form.extras = []; } paint(); return; }
    S.form[f] = t.value; if (f === 'pay' || f === 'start') return; if (e.type === 'change') return; return;
  }
  var x = t.getAttribute && t.getAttribute('data-x');
  if (x) { var L = S.form.extras.filter(function(c){ return c !== x; }); if (t.checked) L.push(x); S.form.extras = L; paint(); return; }
  var np = t.getAttribute && t.getAttribute('data-np'); if (np) { S.newPos[np] = t.value; return; }
  if (!S.draft) {
    var rm = t.getAttribute && t.getAttribute('data-route-mode');
    if (rm && e.type === 'change') api('', { action: 'routing', slot: rm, mode: t.value }).then(function(j){ if (j && j.ok) { S.d.routing = j.routing; S.err = ''; } else S.err = (j && j.error) || 'Not saved.'; paint(); });
    return;
  }
  var d = S.draft;
  if (t.getAttribute('data-d') === 'title') d.title = t.value;
  var sc = t.getAttribute('data-sc'); if (sc) d.scope[sc] = t.value;
  var lv = t.getAttribute('data-lv'); if (lv) { d.alerts[lv] = Object.assign({}, d.alerts[lv], { level: t.value }); }
  var ml = t.getAttribute('data-mail'); if (ml) { d.alerts[ml] = Object.assign({}, d.alerts[ml], { mail: !!t.checked }); }
  var cp = t.getAttribute('data-cap'); if (cp) { d.caps = d.caps.filter(function(c){ return c !== cp; }); if (t.checked) d.caps.push(cp); }
  var rm2 = t.getAttribute('data-route-mode');
  if (rm2 && e.type === 'change') api('', { action: 'routing', slot: rm2, mode: t.value }).then(function(j){ if (j && j.ok) S.d.routing = j.routing; paint(); });
}
function render(box){
  S.box = box;
  if (!box.__gpt) { box.__gpt = true; box.addEventListener('click', onClick); box.addEventListener('input', onInput); box.addEventListener('change', onInput); }
  paint(); load();
}
function add(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'posteam', after: 'team', ic: '🧩', t: 'Team & positions', d: 'Add a person, what each position gets (pages, data, approvals, texts), routing for many people', render: render,
    count: function(){ var n = arr(S.d && S.d.people).length; return n ? n + ' people' : 'add a person'; } });
  return true;
}
if (!add()) { var tries = 0, iv = SI.call(W, function(){ tries++; if (add() || tries > 120) clearInterval(iv); }, 1000); }
W._gcPosTeam = { core: T, state: function(){ return { tab: S.tab, loaded: !!S.d, ready: !!(S.d && S.d.ready), people: arr(S.d && S.d.people).length, err: S.err, result: !!S.result }; }, render: render, open: function(tab){ if (tab) S.tab = tab; paint(); }, preview: function(id, extras){ return T.preview(posById(id), { extras: { add: extras || [] } }); } };
try { console.log('[GC] 🧩 Team & positions (patch POSTEAM) — _gcPosTeam.state()'); } catch (e) {}
"""

BLOCK = ('<script id="gc-patch-posteam">\n/* ' + MARK + ' — patch POSTEAM: ⚙ Admin → 🧩 Team & positions (Add a person + preview, positions editor, alert table, '
         'routing for many people). docs/POSITIONS-PLAN.md phases 4–5; server: netlify/functions/positions.js. */\n(function(W){\n\'use strict\';\nif (W.' + MARK + ') return; W.' + MARK + ' = true;\ntry {\n'
         + 'if (!W.__GC_POSCORE__) throw new Error(\'positions-core missing (patch POSACCESS)\');\n'
         + CB + '\n' + team + '\n' + CE + '\n' + UI.strip('\n') + '\n} catch (err) { try { console.warn(\'[GC POSTEAM] not started\', err); } catch (x) {} }\n})(window);\n</script>\n')

t = open(P, encoding='utf-8').read()
assert NEED in t, 'run tools/patch_POSACCESS.py first'
if MARK in t:
    m = re.search(r'<script id="gc-patch-posteam">.*?</script>\n', t, re.S)
    assert m, 'marker present but the block is not whole'
    if m.group(0) == BLOCK:
        print('POSTEAM already patched'); sys.exit(0)
    # the block in the page is newer: LEFTPERSON, ROLEADMIN and PICKROLES changed lines in it after this script. It is never written back from here
    # (that dropped the access clean-up of somebody who comes back, the created roles and "Can estimate"); a change to it gets its own patch script.
    print('POSTEAM already patched (later patches changed the block; left as it is)'); sys.exit(0)
assert t.count(ANCHOR) == 1, ('anchor', t.count(ANCHOR))
assert t.index(NEED) < t.index(ANCHOR), 'POSACCESS must come before the anchor'
t = t.replace(ANCHOR, BLOCK + ANCHOR)
open(P, 'w', encoding='utf-8').write(t)
print('POSTEAM applied')
