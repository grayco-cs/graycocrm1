/* __GC_PATCH_EXEC__ — OWNERS and EXECUTIVES (tools/patch_EXEC.py; server: netlify/functions/_lib/exec.js, exec-admin.js;
   database: docs/executive-role.sql).
   Owner (12/7): "create a space for admins that are not owners … gms etc that are admins and need admin powers for growth … For
   Grayco we have 2 owners and always will but we will have gms and people running the company one day".
   · OWNERS: every power (GrayCo: Owner 1 / Owner 2 — any number is fine).
   · EXECUTIVES (General Manager, COO … the title is free text): every admin screen and power, EXCEPT the owner-only areas — each a
     switch an Owner turns on per Executive: 👥 Team access · 💵 Owner pay · 🔑 Integration settings with keys · 🧨 Company-wide
     destructive tools · 📤 Exports. NEVER (no switch): make / remove an Owner, change an Owner's record, change who receives the owner
     alerts, see a secret (API codes, tokens, bank / ACH numbers), change the bank details, mass customer e-mail / texts without an OK.
   · ⚙ Admin → 👑 Owners & Executives: the Owners, the Executives (title, code, the five switches, 🔒 Lock now / Unlock, Make Owner,
     Remove), + Add an Executive. ⚙ Admin → 🧾 Executive activity (Owners): what each Executive changed, and what is held for an Owner.
   · On this page: the owner-only screens and rows are hidden from an Executive without the switch (the server and the database refuse
     them anyway); every data download an Executive makes is reported to the Owners (and needs the Export switch); the bank details
     show masked to anyone but an Owner; an Executive is never "Owner 1 / Owner 2" (owner texts and owner routing stay with the Owners).
   API: window._gcExecUI = { me(), can(g), refresh(), denied(g), GRANTS } — window.__gcExec (the sign-in module) answers me / can. */
(function(W){
'use strict';
if (W.__GC_PATCH_EXEC__) return; W.__GC_PATCH_EXEC__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var FN = '/.netlify/functions/exec-admin';
var GRANTS = [
  { id: 'team', ic: '👥', t: 'Team access', d: 'add / remove sign-ins, profiles, starting passwords, Executives' },
  { id: 'pay', ic: '💵', t: 'Owner pay', d: 'owner draws, profit split, owner bonuses / pay plans, the owners’ own pay' },
  { id: 'keys', ic: '🔑', t: 'Integration settings', d: 'the screens that hold keys (API codes list, CompanyCam set-up …) — never the secrets themselves' },
  { id: 'purge', ic: '🧨', t: 'Destructive tools', d: 'data-entry mode, make the cloud the truth, import / purge / cloud clean-up, archiving old years' },
  { id: 'export', ic: '📤', t: 'Exports', d: 'full backup, customer / contact lists, bulk downloads (the Owners get a text each time)' }
];
var GLABEL = {}; GRANTS.forEach(function(g){ GLABEL[g.id] = g.t; });
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function X(){ return W.__gcExec || null; }
function me(){ var x = X(); try { return x ? x.me() : { known: false, admin: false, exec: false, owner: false, grants: {} }; } catch (e) { return { known: false, admin: false, exec: false, owner: false, grants: {} }; } }
function can(g){ var x = X(); try { return x ? x.can(g) : true; } catch (e) { return true; } }
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:92vw;background:#334155;color:#fff;padding:10px 16px;border-radius:10px;z-index:2147483000;font:600 14px Inter,Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)';
    D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {}
}
function denied(g){ toast('Owner-only: ' + (GLABEL[g] || g) + '. An Owner can turn it on for you in ⚙ Admin → 👑 Owners & Executives.'); }
function api(q, body){
  return W.fetch(FN + (q || ''), { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    .then(function(r){ return r.json().then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; j._status = r.status; return j; }, function(){ return { ok: false, error: 'The server answered ' + r.status, _status: r.status }; }); },
          function(e){ return { ok: false, error: 'Could not reach the server (' + s(e && e.message) + ').' }; });
}

/* ── who the Executives are (for "the owners": an Executive is never Owner 1 / Owner 2) — one read per page load ── */
var EXECS = (function(){ try { return JSON.parse(localStorage.getItem('gc_exec_emails') || '[]') || []; } catch (e) { return []; } })();
W._gcIsExecEmail = function(e){ e = low(e); return !!e && EXECS.indexOf(e) >= 0; };
var meAsked = false;
function refresh(){
  return api('?action=me').then(function(j){ if (j && j.ok && Array.isArray(j.executives)) { EXECS = j.executives.map(low); try { localStorage.setItem('gc_exec_emails', JSON.stringify(EXECS)); } catch (e) {} } return j; });
}
function askOnce(){ if (meAsked) return; if (!(X() && me().known)) return; meAsked = true; refresh(); }

/* ── the owner-only screens (functions other patches made) ── */
var WRAP = [
  ['team', '_gcTeamAccess'], ['team', '_gcOpenOffboarding'],
  ['pay', '_gcOpenPayStructures'],
  ['keys', '_gcOpenCCManager'],
  ['purge', '_gcMakeCloudTheTruth'], ['purge', '_gcPurgeTestData'], ['purge', '_gcPurgeTestDataUI'], ['purge', '_gcPurgeZeroRegister'], ['purge', '_gcCloudCleanup'], ['purge', 'gcSettings.importBackup'],
  ['export', '_gcDownloadBackup'], ['export', '_gcDownloadFullBackup'], ['export', '_gcExportAllData'], ['export', 'gcSettings.exportBackup'], ['export', '_gcOpenBackupManager'], ['export', '_gcOpenDailyBackups']
];
function holderOf(path){ var p = path.split('.'), o = W; for (var i = 0; i < p.length - 1; i++) { o = o && o[p[i]]; } return { o: o, k: p[p.length - 1] }; }
function wrapAll(){
  WRAP.forEach(function(w){
    var h = holderOf(w[1]); if (!h.o || typeof h.o[h.k] !== 'function' || h.o[h.k].__gcExec) return;
    var orig = h.o[h.k], g = w[0];
    var f = function(){
      if (!can(g)) { denied(g); return; }
      if (g === 'export' && me().exec) api('', { action: 'export', what: w[1].replace(/^_gc|^gcSettings\./, '') });   /* the Owners get a text */
      return orig.apply(this, arguments);
    };
    f.__gcExec = true; f.__orig = orig; h.o[h.k] = f;
  });
  /* the bank details: an Owner edits them; everyone else sees them masked (the database lets only an Owner save them) */
  if (typeof W._gcEditACHDetails === 'function' && !W._gcEditACHDetails.__gcExec) {
    var ach = W._gcEditACHDetails;
    W._gcEditACHDetails = function(){ if (me().owner || !me().known) return ach.apply(this, arguments); achMasked(); };
    W._gcEditACHDetails.__gcExec = true;
  }
  /* 👑 Owner 1 / Owner 2 pickers: an Owner's choice */
  if (typeof W._gcOwnersHtml === 'function' && !W._gcOwnersHtml.__gcExec) {
    var oh = W._gcOwnersHtml;
    W._gcOwnersHtml = function(){ if (!me().exec) return oh.apply(this, arguments); return '<h4 style="margin:16px 0 6px">👑 Owner 1 / Owner 2</h4><div style="color:#475569">Only an Owner picks Owner 1 / Owner 2 (who gets the owner texts and calls).</div>'; };
    W._gcOwnersHtml.__gcExec = true;
  }
}
function last4(v){ v = s(v).replace(/\s+/g, ''); return v ? '…' + v.slice(-4) : 'not set'; }
function achMasked(){
  var d = {}; try { d = JSON.parse(localStorage.getItem('gc_ach_details') || '{}') || {}; } catch (e) {}
  var ov = D.createElement('div'); ov.setAttribute('data-gc-keep', '1');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100150;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,Arial,sans-serif';
  ov.innerHTML = '<div style="background:#fff;color:#0f172a;border-radius:14px;max-width:420px;width:100%;padding:18px;box-sizing:border-box">'
    + '<div style="font-size:17px;font-weight:800;margin-bottom:6px">🏦 Bank / ACH details</div>'
    + '<div style="font-size:13px;color:#475569;margin-bottom:10px">Only an Owner sees or changes the bank numbers. They print on invoices as set.</div>'
    + '<div style="font-size:14px;line-height:1.7">Bank: <b>' + esc(d.bankName || 'not set') + '</b><br>Routing: <b>' + (d.routing ? 'set ✓ ' + esc(last4(d.routing)) : 'not set') + '</b><br>Account: <b>' + (d.account ? 'set ✓ ' + esc(last4(d.account)) : 'not set') + '</b></div>'
    + '<button type="button" data-x style="margin-top:14px;width:100%;min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:700;cursor:pointer">Close</button></div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-x]'))) ov.remove(); });
  D.body.appendChild(ov);
}

/* ── ⚙ Admin settings rows / sections an Executive without the switch does not see ── */
var SEC = { api: 'keys', pause: 'purge', roofignite: 'purge', storage: 'purge', cashfc: 'pay', execlog: 'owner' };
var ROWS = [
  ['team', /^(Team access|Offboarding)/i], ['pay', /^Pay structures/i], ['keys', /^CompanyCam$/i],
  ['export', /^(Backups|Daily backups|Export a backup)/i], ['purge', /^(Import a backup|Make the cloud the truth)/i]
];
W._gcExecCut = function(list){
  var m = me(); if (!m.exec) return list.filter(function(x){ return !(x && x.id === 'execlog' && m.known && !m.owner); });
  return arr(list).filter(function(x){ var g = x && SEC[x.id]; return !g || (g !== 'owner' && can(g)); }).map(function(x){
    if (!x || !Array.isArray(x.rows)) return x;
    return Object.assign({}, x, { rows: x.rows.filter(function(r){ var t = s(r && r.t); return !ROWS.some(function(z){ return z[1].test(t) && !can(z[0]); }); }) });
  });
};

/* ── every data download an Executive makes: needs the Export switch, and the Owners get a text ── */
(function(){
  var P = W.HTMLAnchorElement && W.HTMLAnchorElement.prototype; if (!P || P.__gcExecClick) return;
  var AC = P.click; P.__gcExecClick = true;
  P.click = function(){
    try {
      var n = s(this.download);
      if (n && /\.(csv|json|zip|xlsx?|txt|tsv|vcf)$/i.test(n) && me().exec) {
        if (!can('export')) { denied('export'); return; }
        api('', { action: 'export', what: n.slice(0, 80) });
      }
    } catch (e) {}
    return AC.apply(this, arguments);
  };
})();

/* ── ⚙ Admin → 👑 Owners & Executives ── */
var UI = { list: null, staff: null, msg: '', err: false, arm: '' };
function css(){
  if (D.getElementById('gc-exec-css')) return;
  var st = D.createElement('style'); st.id = 'gc-exec-css';
  st.textContent = '.gcx{font:14px Inter,Arial,sans-serif;color:#0f172a}.gcx h4{margin:14px 0 6px;font-size:15px}.gcx .n{color:#475569;font-size:12.5px}'
    + '.gcx-card{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff;box-sizing:border-box;max-width:100%}'
    + '.gcx-card.lk{border-color:#fca5a5;background:#fff7f7}.gcx-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
    + '.gcx-b{min-height:38px;padding:0 12px;border-radius:9px;border:1px solid #2563eb;background:#2563eb;color:#fff;font:700 13px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gcx-b.g{background:#fff;color:#2563eb}.gcx-b.r{background:#fff;color:#b91c1c;border-color:#fca5a5}.gcx-b.rr{background:#b91c1c;color:#fff;border-color:#b91c1c}'
    + '.gcx input[type=text],.gcx input[type=email],.gcx select{min-height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px;font:14px Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box}'
    + '.gcx-sw{display:flex;gap:8px;align-items:flex-start;padding:5px 0;font-size:13.5px}.gcx-sw input{width:18px;height:18px;margin-top:2px;flex:none}'
    + '.gcx-chip{display:inline-block;border-radius:999px;padding:0 8px;font:700 11.5px Inter,Arial,sans-serif;line-height:20px;background:#eef2ff;color:#3730a3;margin-left:6px}'
    + '.gcx-chip.o{background:#fef3c7;color:#92400e}.gcx-chip.l{background:#fee2e2;color:#991b1b}'
    + '.gcx-msg{margin:6px 0;font-size:13px}.gcx table{width:100%;border-collapse:collapse;font-size:12.5px}.gcx td,.gcx th{padding:4px;border-top:1px solid #f1f5f9;text-align:left;vertical-align:top}'
    + '.gcx-scroll{overflow-x:auto;max-width:100%}';
  (D.head || D.documentElement).appendChild(st);
}
function load(box){
  return Promise.all([api('?action=list'), me().owner || can('team') ? W.fetch('/.netlify/functions/staff-admin?action=list', { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; }) : Promise.resolve(null)])
    .then(function(a){ UI.list = a[0]; UI.staff = a[1] && Array.isArray(a[1].staff) ? a[1].staff : null; paint(box); });
}
function ownerSlot(email){ try { var o = W._gcRoleHolders && W._gcRoleHolders.owners ? W._gcRoleHolders.owners() : []; for (var i = 0; i < o.length; i++) if (o[i] && low(o[i].email) === low(email)) return i + 1; } catch (e) {} return 0; }
function paint(box){
  css(); var L = UI.list || {}, m = me(), own = m.owner, out = '';
  out += '<div class="gcx">';
  if (UI.msg) out += '<div class="gcx-msg" role="status" style="color:' + (UI.err ? '#b91c1c' : '#166534') + '">' + esc(UI.msg) + '</div>';
  if (L.error && !L.owners) { box.innerHTML = out + '<div style="color:#b91c1c">' + esc(L.error) + '</div></div>'; return; }
  out += '<div class="n">Owners have every power. Executives (General Manager, COO …) have every admin power except the owner-only areas — an Owner turns each one on per Executive. Executives never make Owners, never see secrets (codes, tokens, bank numbers), never change who gets the owner alerts, and every change they make is kept (🧾 Executive activity) so an Owner can put it back.</div>';
  if (!L.ready) out += '<div class="gcx-card" style="border-color:#fde68a;background:#fffbeb"><b>Executives are not turned on yet.</b> An Owner runs <code>docs/executive-role.sql</code> in Supabase once (SQL Editor → paste all → Run). Until then every admin is an Owner.</div>';
  /* Owners */
  var owners = arr(L.owners).map(function(o){ return Object.assign({ slot: ownerSlot(o.email) }, o); }).sort(function(a, b){ return (a.slot || 9) - (b.slot || 9); });
  var n = 2; owners.forEach(function(o){ if (!o.slot) o.lab = 'Owner ' + (++n); else o.lab = 'Owner ' + o.slot; });
  out += '<h4>👑 Owners (' + owners.length + ')</h4>' + (owners.length ? owners.map(function(o){ return '<div class="gcx-card"><b>' + esc(o.lab) + '</b> · ' + esc(o.name) + ' <span class="n">' + esc(o.email) + '</span>'
    + (own && L.ready && owners.length > 1 && low(o.email) !== low((W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()) || '') ? ' <button type="button" class="gcx-b g" data-x="toexec" data-e="' + esc(o.email) + '" style="margin-left:6px">Make Executive</button>' : '') + '</div>'; }).join('') : '<div class="n">None found.</div>')
    + '<div class="n">Owner 1 / Owner 2 (who gets the owner texts and calls) are picked in 👥 Team roles & Senior PM. Make someone an Owner: 💎 Team access → Add → Owner, or “Make Owner” on an Executive below.</div>';
  /* Executives */
  var ex = arr(L.executives);
  out += '<h4>🧑‍💼 Executives (' + ex.length + ')</h4>';
  out += ex.length ? ex.map(function(x){
    var dis = own ? '' : ' disabled';
    return '<div class="gcx-card' + (x.locked ? ' lk' : '') + '" data-ex="' + esc(x.email) + '"><div class="gcx-row"><b>' + esc(x.name) + '</b><span class="gcx-chip">Executive</span>' + (x.locked ? '<span class="gcx-chip l">🔒 Locked' + (x.lockHow === 'terminated' ? ' (terminated)' : '') + '</span>' : '') + (x.code ? '<span class="gcx-chip o" title="Text LOCK ' + esc(x.code) + ' from an Owner\'s cell to the alerts number to lock">' + esc(x.code) + '</span>' : '') + '<span class="n">' + esc(x.email) + '</span></div>'
      + '<div class="gcx-row" style="margin-top:6px"><label>Title <input type="text" data-f="title" maxlength="60" value="' + esc(x.title) + '" placeholder="General Manager"' + (own || can('team') ? '' : ' disabled') + '></label></div>'
      + '<div style="margin-top:6px">' + GRANTS.map(function(g){ return '<label class="gcx-sw"><input type="checkbox" data-g="' + g.id + '"' + (x.grants && x.grants[g.id] ? ' checked' : '') + dis + '><span>' + g.ic + ' <b>' + esc(g.t) + '</b> <span class="n">— ' + esc(g.d) + '</span></span></label>'; }).join('') + '</div>'
      + '<div class="gcx-row" style="margin-top:6px">' + (own || can('team') ? '<button type="button" class="gcx-b" data-x="save">Save</button>' : '')
      + (own ? (x.locked ? '<button type="button" class="gcx-b g" data-x="unlock">Unlock</button>' : '<button type="button" class="gcx-b ' + (UI.arm === 'lock:' + x.email ? 'rr' : 'r') + '" data-x="lock">' + (UI.arm === 'lock:' + x.email ? 'Tap again to lock now' : '🔒 Lock now') + '</button>') + '<button type="button" class="gcx-b g" data-x="toowner">' + (UI.arm === 'own:' + x.email ? 'Tap again: make Owner' : 'Make Owner') + '</button>' : '')
      + (own || can('team') ? '<button type="button" class="gcx-b r" data-x="remove">' + (UI.arm === 'rm:' + x.email ? 'Tap again: no admin powers' : 'Remove Executive') + '</button>' : '') + '</div>'
      + (own ? '<div class="n" style="margin-top:4px">🔒 Lock now turns their Team access off and signs them out everywhere at once. From your cell: text <b>LOCK ' + esc(x.code || 'code') + '</b> to the alerts number.</div>' : '') + '</div>';
  }).join('') : '<div class="n">No Executives yet.</div>';
  if (L.ready && (own || can('team'))) {
    var cand = arr(UI.staff).filter(function(p){ return p && p.active !== false && low(p.role) !== 'admin'; });
    out += '<div class="gcx-card"><b>+ Add an Executive</b><div class="n">They must be on 💎 Team access first (as staff). They get every admin power except the switches above (all off to start).</div><div class="gcx-row" style="margin-top:6px">'
      + (cand.length ? '<select data-f="addemail" aria-label="Person"><option value="">Pick a person…</option>' + cand.map(function(p){ return '<option value="' + esc(p.email) + '">' + esc(p.name || p.email) + ' · ' + esc(p.email) + '</option>'; }).join('') + '</select>' : '<input type="email" data-f="addemail" placeholder="name@grayco-cs.com" aria-label="E-mail">')
      + '<input type="text" data-f="addtitle" maxlength="60" placeholder="Title (General Manager)" aria-label="Title"><button type="button" class="gcx-b" data-x="add">Make Executive</button></div></div>';
  }
  out += '</div>';
  box.innerHTML = out;
}
/* the people list follows (an Owner's browser saves it): an Executive / Owner has the Admin role there too — every screen's "is an
   admin" check passes — and adminTier says which; removed → their role before. (The database lets only an Owner do this.) */
function syncPerson(email, tier, title){
  try {
    if (!me().owner) return;
    var list = arr(W._crm && W._crm.users).slice(), hit = false;
    list = list.map(function(u){
      if (!u || low(u.email) !== low(email)) return u; hit = true; var c = Object.assign({}, u);
      if (tier === 'executive') { if (low(c.role) !== 'admin' && !c.preExecRole) c.preExecRole = c.role || ''; c.role = 'Admin'; c.adminTier = 'executive'; c.execTitle = s(title); }
      else if (tier === 'owner') { delete c.adminTier; delete c.execTitle; c.role = 'Admin'; delete c.preExecRole; }
      else { if (c.adminTier === 'executive' && c.preExecRole != null) c.role = c.preExecRole; delete c.adminTier; delete c.execTitle; delete c.preExecRole; }
      c.updatedAt = new Date().toISOString(); return c; });
    if (!hit) return;
    if (W._setUsers) W._setUsers(function(){ return list.slice(); });
    if (W._crm) W._crm.users = list;
    if (W._gcApplySync) W._gcApplySync('users', list);
    EXECS = EXECS.filter(function(e){ return e !== low(email); }); if (tier === 'executive') EXECS.push(low(email));
    try { localStorage.setItem('gc_exec_emails', JSON.stringify(EXECS)); } catch (e) {}
  } catch (e) {}
}
function grantsIn(card){ var g = {}; [].forEach.call(card.querySelectorAll('[data-g]'), function(c){ g[c.getAttribute('data-g')] = !!c.checked; }); return g; }
function done(box, j, okMsg){ UI.arm = ''; UI.err = !(j && j.ok); UI.msg = j && j.ok ? okMsg : s(j && j.error) || 'Did not work — try again.'; return load(box); }
function onClick(box, e){
  var b = e.target && e.target.closest ? e.target.closest('[data-x]') : null; if (!b || !box.contains(b)) return;
  e.preventDefault(); var a = b.getAttribute('data-x'), card = b.closest('[data-ex]'), em = card ? card.getAttribute('data-ex') : b.getAttribute('data-e');
  var title = card ? s((card.querySelector('[data-f="title"]') || {}).value) : '';
  if (a === 'save') { b.disabled = true; return api('', Object.assign({ action: 'tier', email: em, tier: 'executive', title: title }, me().owner ? { grants: grantsIn(card) } : {})).then(function(j){ if (j && j.ok) syncPerson(em, 'executive', title); done(box, j, 'Saved.'); }); }
  if (a === 'lock') { if (UI.arm !== 'lock:' + em) { UI.arm = 'lock:' + em; UI.msg = ''; return paint(box); } b.disabled = true; return api('', { action: 'lock', email: em }).then(function(j){ done(box, j, 'Locked: Team access off, signed out everywhere.' + (j && j.signInBlocked === false ? ' (The sign-in could not be banned — their access is off anyway.)' : '')); }); }
  if (a === 'unlock') { b.disabled = true; return api('', { action: 'unlock', email: em }).then(function(j){ done(box, j, 'Unlocked.'); }); }
  if (a === 'toowner') { if (UI.arm !== 'own:' + em) { UI.arm = 'own:' + em; UI.msg = ''; return paint(box); } b.disabled = true; return api('', { action: 'tier', email: em, tier: 'owner' }).then(function(j){ if (j && j.ok) syncPerson(em, 'owner'); done(box, j, 'Now an Owner.'); }); }
  if (a === 'remove') { if (UI.arm !== 'rm:' + em) { UI.arm = 'rm:' + em; UI.msg = ''; return paint(box); } b.disabled = true; return api('', { action: 'tier', email: em, tier: 'staff' }).then(function(j){ if (j && j.ok) syncPerson(em, 'staff'); done(box, j, 'No longer an Executive (still on Team access as staff).'); }); }
  if (a === 'toexec') { b.disabled = true; return api('', { action: 'tier', email: em, tier: 'executive', title: 'Executive' }).then(function(j){ if (j && j.ok) syncPerson(em, 'executive', 'Executive'); done(box, j, 'Now an Executive — set the title and switches below.'); }); }
  if (a === 'add') {
    var ae = low((box.querySelector('[data-f="addemail"]') || {}).value), at = s((box.querySelector('[data-f="addtitle"]') || {}).value);
    if (!ae) { UI.err = true; UI.msg = 'Pick the person first.'; return paint(box); }
    b.disabled = true; return api('', { action: 'tier', email: ae, tier: 'executive', title: at || 'Executive' }).then(function(j){ if (j && j.ok) syncPerson(ae, 'executive', at || 'Executive'); done(box, j, 'Executive added. Their switches are off — turn on what they need.'); });
  }
}
function render(box){ css(); box.innerHTML = '<div class="gcx n">Loading…</div>'; if (!box.__gcx) { box.__gcx = true; box.addEventListener('click', function(e){ onClick(box, e); }); } load(box); }

/* ── ⚙ Admin → 🧾 Executive activity (Owners) ── */
var ACT = { j: null, msg: '' };
function when(v){ var t = Date.parse(s(v)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(v).slice(0, 16); } }
function who(x){ return esc((x.actor_title || 'Executive') + (x.actor_code ? ' · ' + x.actor_code : '')); }
function paintAct(box){
  css(); var j = ACT.j || {}, out = '<div class="gcx">';
  if (ACT.msg) out += '<div class="gcx-msg" role="status">' + esc(ACT.msg) + '</div>';
  if (j.error) { box.innerHTML = out + '<div style="color:#b91c1c">' + esc(j.error) + '</div></div>'; return; }
  var holds = arr(j.holds).filter(function(h){ return h.status === 'held'; });
  out += '<div class="n">Every change an Executive makes is kept here with the version before it (an Owner can put it back — ask Claude with the line). Bulk archive / delete, and more than a few customer messages at once, wait for an Owner below.</div>';
  out += '<h4>⏸ Waiting for an Owner (' + holds.length + ')</h4>' + (holds.length ? holds.map(function(h){
    return '<div class="gcx-card" data-h="' + esc(h.id) + '"><b>' + who(h) + '</b> · ' + esc(when(h.at)) + '<div>' + esc(s(h.kind).replace(/^kv_/, '').replace(/_/g, ' ')) + ' — ' + esc(h.target) + (h.cnt ? ' (' + esc(h.cnt) + ' records)' : '') + '</div>'
      + '<div class="gcx-row" style="margin-top:6px"><button type="button" class="gcx-b" data-d="1">Approve (they may do it again within the hour)</button><button type="button" class="gcx-b r" data-d="0">Turn down</button></div></div>'; }).join('') : '<div class="n">Nothing waiting.</div>');
  var au = arr(j.audit);
  out += '<h4>🧾 The last ' + au.length + ' changes</h4>' + (au.length ? '<div class="gcx-scroll"><table><tr><th>When</th><th>Who</th><th>What</th><th>Where</th><th>#</th></tr>' + au.map(function(x){ return '<tr><td>' + esc(when(x.at)) + '</td><td>' + who(x) + '</td><td>' + esc(x.action) + (x.held ? ' ⏸' : '') + '</td><td>' + esc(x.target) + '</td><td>' + (x.cnt ? esc(x.cnt) : '') + '</td></tr>'; }).join('') + '</table></div>' : '<div class="n">Nothing yet.</div>');
  box.innerHTML = out + '</div>';
}
function renderAct(box){
  css(); box.innerHTML = '<div class="gcx n">Loading…</div>';
  if (!box.__gcxa) { box.__gcxa = true; box.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-d]') : null; if (!b || !box.contains(b)) return;
    var id = b.closest('[data-h]').getAttribute('data-h'); b.disabled = true;
    api('', { action: 'decide', id: id, approve: b.getAttribute('data-d') === '1' }).then(function(j){ ACT.msg = j && j.ok ? (j.hold && j.hold.status === 'approved' ? 'Approved.' : 'Turned down.') : s(j && j.error); renderAct(box); });
  }); }
  api('?action=activity&days=14').then(function(j){ ACT.j = j; paintAct(box); });
}

/* ── an Executive marked terminated / offboarded (Employees status, Payroll → Offboarding) → locked with no extra tap. The database
   already turned their access off when the people list was saved (docs/executive-role.sql); this asks the server to finish at once
   (sign-in ban, their API codes / portal / Google, the Owners' text) — the server reads the list itself and decides. ── */
var GONE = /^(terminated|offboarded|fired|let go|departed|former)$/i, TERM_SENT = {};
function letGo(u){ return !!u && (GONE.test(s(u.status)) || u.terminated === true || u.departed === true || u.fired === true || u.letGo === true || u.offboarded === true); }
function onUsers(list){
  try {
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { return; } }
    if (!Array.isArray(list) || !(X() && me().admin)) return;
    var hit = list.filter(function(u){ var e = low(u && u.email); return e && !TERM_SENT[e] && (EXECS.indexOf(e) >= 0 || low(u.adminTier) === 'executive') && letGo(u); });
    if (!hit.length) return;
    hit.forEach(function(u){ TERM_SENT[low(u.email)] = 1; });
    ST.call(W, function(){ api('', { action: 'terminated' }).then(function(j){
      if (j && j.ok && Array.isArray(j.locked) && j.locked.length) toast('🔒 Locked (terminated): ' + j.locked.map(function(x){ return x.email; }).join(', ') + ' — signed out everywhere, their codes and connections off.');
    }); }, 2500);   /* once, after this save has reached the cloud */
  } catch (e) {}
}
function wrapSaves(){
  ['_supaUpsert', '_supaUpsertNow'].forEach(function(k){
    var f = W[k]; if (typeof f !== 'function' || f.__gcExecU) return;
    var w = function(key, value){ var r = f.apply(this, arguments); if (key === 'users') onUsers(value); return r; };
    w.__gcExecU = true; W[k] = w;
  });
  /* the CRM's own save of every list (Employees status edits) passes _gcCustAllSaw first (same hook other patches use) */
  var f = W._gcCustAllSaw; if (f && f.__gcExecU) return;
  var w2 = function(key, value){ var r = typeof f === 'function' ? f.apply(this, arguments) : undefined; if (key === 'users') (W._gcExecOnUsers || onUsers)(value); return r; };
  w2.__gcExecU = true; W._gcCustAllSaw = w2;
}
W._gcExecOnUsers = onUsers;

/* ── put it together (no timer reads the cloud: one "who are the Executives" read when the sign-in is known) ── */
var tries = 0, added = false;
function install(){
  wrapAll(); wrapSaves(); askOnce();
  if (!added && typeof W._gcAdmAddSection === 'function') {
    added = true;
    W._gcAdmAddSection({ id: 'execs', after: 'team', ic: '👑', t: 'Owners & Executives', d: 'Owners (every power) and Executives — General Manager, COO … — with their owner-only switches, 🔒 Lock', render: render });
    W._gcAdmAddSection({ id: 'execlog', after: 'execs', ic: '🧾', t: 'Executive activity', d: 'Owners: every change an Executive made (with the version before), and what waits for an Owner', render: renderAct });
  }
  if (++tries < 12 && (!added || !me().known)) ST.call(W, install, tries < 4 ? 1500 : 5000);
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ ST.call(W, install, 0); }); else ST.call(W, install, 0);
W._gcExecUI = { me: me, can: can, refresh: refresh, denied: denied, GRANTS: GRANTS, wrapAll: wrapAll };
try { console.log('[GC] 👑 Owners & Executives (patch EXEC) — _gcExecUI'); } catch (e) {}
})(window);
