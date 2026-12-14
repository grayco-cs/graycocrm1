/* __GC_PATCH_PLANACCESS__ — patch PLANACCESS (owner 12/14): "Make sure all PMs and estimators that need to get into our plan rooms for plans
   or for sending bids in can get in and stay signed in to those plan rooms."
   - 📐 Plan rooms for the people who USE them (by ROLE, never a name: PMs, APMs, estimators, Admins / Owners — the server decides,
     bid-inbox ?planpick=1&rooms=1): each plan room with "Open sign-in page ↗", "Copy login", "Copy password". The login / password come from
     the server ONLY on that click (op room.reveal — logged with who / when for the Admins), go straight to the clipboard, and are never put
     in the page, never kept in a variable, never stored in the browser.
       · Leads → "📐 Plan rooms" (the Leads bar; an Admin's existing 📐 Plan rooms panel gets the same rows under it)
       · a lead whose plans link is a plan room → "📐 Plan room: <site> — Open plans ↗ · Copy login · Copy password" under its 📐 Plans card
       · ANY plan-room link in the CRM (a lead's "Open on …", the bid job's 📐 Plans for this bid) → a small bar: Copy login / Copy password
         and the tip "Tick 'Keep me signed in' / 'Remember me' on the site" (the link still opens as before)
   - Per-person plan rooms (BuildingConnected, PlanHub, ConstructConnect, Procore, Dodge): "Team access" — who has their own account
     (an Admin ticks people), and "Invite <person>" drafts the invite steps (copy them; nothing is ever sent from here).
   - Admins: "⚠ Sign-in failed for <site> — check the password" cards (the CRM's own automatic re-login failed; the server sends one alert per
     plan room per day), the copy log, and a shared login for a link-only plan room (PlanHub, BuildingConnected) — people copy it, the CRM
     never signs in there.
   Page-only painting (DOM, every 1.2 s, never the cloud); the server is asked only when a person opens the list or presses a button.
   Subs / customers: never (not staff — the server refuses them; the portal pages never load this file).
   API: window._gcPlanAccess = { state(), open(), load(), hostSite(url), _ui } */
(function(W){
'use strict';
if (W.__GC_PATCH_PLANACCESS__) return; W.__GC_PATCH_PLANACCESS__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function md(t){ try { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) return W._gcToast(m); } catch (e) {} paintToast(m, bad); }
function vis(el){ return !!(el && el.getClientRects().length); }
function api(q, body){
  return W.fetch('/.netlify/functions/bid-inbox?planpick=1' + (q || ''), { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__status = r.status; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; return j; }); },
      function(e){ return { error: 'Cannot reach the server (' + s(e && e.message) + ').', __status: 0 }; });
}

/* the plan rooms the CRM knows by their web address (the same list as netlify/functions/_lib/planpick.js BUILTIN) — names only, no logins */
var BUILTIN = [
  ['MR', 'MR Plan Room', /(^|\.)(mrplanroom\.com|memphisreprographics\.com)$/i, 'https://www.mrplanroom.com/auth/login'],
  ['A2H', 'A2H Plan Room', /(^|\.)a2hplanroom\.com$/i, 'https://www.a2hplanroom.com/auth/login'],
  ['RKA', 'RKA Plan Room', /(^|\.)rkaplanroom\.(build|com)$/i, 'https://www.rkaplanroom.build/auth/login'],
  ['BARGE', 'Barge Design plan room', /(^|\.)bargedesign\.com$/i, 'https://bidding.bargedesign.com/auth/login'],
  ['PLANHUB', 'PlanHub', /(^|\.)(planhub\.com|planhubprojects\.com)$/i, 'https://app.planhub.com/login'],
  ['BC', 'BuildingConnected', /(^|\.)buildingconnected\.com$/i, 'https://app.buildingconnected.com/login'],
  ['BONFIRE', 'Bonfire', /(^|\.)bonfirehub\.(com|ca)$/i, 'https://app.bonfirehub.com/login'],
  ['IONWAVE', 'Ion Wave', /(^|\.)ionwave\.net$/i, 'https://www.ionwave.net/Login.aspx'],
  ['OPENGOV', 'OpenGov Procurement', /(^|\.)opengov\.com$/i, 'https://procurement.opengov.com/login'],
  ['CENTRAL', 'Central Bidding', /(^|\.)(centralbidding|centralauctionhouse)\.com$/i, 'https://www.centralbidding.com/login'],
  ['BIDNET', 'BidNet Direct', /(^|\.)(bidnetdirect|bidnet)\.com$/i, 'https://www.bidnetdirect.com/public/authentication/login'],
  ['DEMANDSTAR', 'DemandStar', /(^|\.)demandstar\.com$/i, 'https://www.demandstar.com/app/login'],
  ['PERISCOPE', 'Periscope / BidSync', /(^|\.)(periscopeholdings|bidsync)\.com$/i, 'https://www.bidsync.com/bidsync-app-web/login.xhtml'],
  ['VENDORREG', 'Vendor Registry', /(^|\.)vendorregistry\.com$/i, 'https://vendorregistry.com/login'],
  ['CCONNECT', 'ConstructConnect', /(^|\.)(isqft|constructconnect|bidclerk|cmdgroup)\.com$/i, 'https://app.constructconnect.com/login'],
  ['SMARTBID', 'SmartBid', /(^|\.)smartbidnet\.com$/i, 'https://www.smartbidnet.com/login'],
  ['PIPELINE', 'PipelineSuite', /(^|\.)pipelinesuite\.com$/i, 'https://www.pipelinesuite.com/login'],
  ['PROCORE', 'Procore', /(^|\.)procore\.com$/i, 'https://login.procore.com/'],
  ['DODGE', 'Dodge Construction Network', /(^|\.)(dodge(data|construction)?|construction)\.com$/i, 'https://apps.construction.com/login']
];
var TIP = 'Tick “Keep me signed in” / “Remember me” on the site.';
var INVITE_WHERE = { BC: 'Company profile → Team (Settings → Team members)', PLANHUB: 'Account settings → Team / Users', CCONNECT: 'Account → Users / Team members', PROCORE: 'Company Directory → Add user', DODGE: 'Account → Users' };
function hostOf(u){ try { return low(new URL(u, W.location.href).hostname).replace(/^www\./, ''); } catch (e) { return ''; } }
/* a web address → the plan room { key, name, login } (the server's list first: it knows the plan rooms added in the CRM) */
function hostSite(u){
  var h = hostOf(u); if (!h || /(^|\.)grayco-cs\.com$|^app\.local$|^localhost$/.test(h)) return null;
  var L = LIST.v && arr(LIST.v.sites);
  for (var i = 0; i < BUILTIN.length; i++) if (BUILTIN[i][2].test(h)) { var b = BUILTIN[i], x = L ? L.filter(function(y){ return y.key === b[0]; })[0] : null; return x || { key: b[0], name: b[1], login: b[3] }; }
  if (L) { var hit = L.filter(function(y){ return y.custom && hostOf(y.login) && (hostOf(y.login) === h || h.slice(-hostOf(y.login).length - 1) === '.' + hostOf(y.login)); })[0]; if (hit) return hit; }
  return null;
}

/* who may use it — a hint for showing the buttons only; the server decides (403 → the buttons go away) */
function role(){
  try {
    var a = W.__GC_SEC2 && W.__GC_SEC2.access ? W.__GC_SEC2.access() : null;
    if (a && a.known && a.admin) return 'admin';
    var m = W._gcMeNow || (W._crm && W._crm.user) || {}, r = '';
    try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m.role); } catch (e) { r = s(m.role); }
    var t = [r, m.role, m.profile, m.title, m.jobTitle].map(s).join(' ');
    if (/admin|owner/i.test(t) && !/office ?admin/i.test(t)) return 'admin';
    if (/estimat|project ?manager|\bapm\b|\bpm\b|assistant pm|senior pm/i.test(t)) return 'use';
    if (a && a.known) return '';
    return '?';   /* not known yet */
  } catch (e) { return '?'; }
}
var DENIED = { v: false };
function mayUse(){ if (DENIED.v) return false; var r = role(); return r === 'admin' || r === 'use'; }

var CSS = '.gcpa{margin:8px 0;padding:10px 12px;border:1px solid #c7d2fe;border-radius:10px;background:#f8faff;font-size:13px;color:#334155;max-width:100%;box-sizing:border-box}'
  + '.gcpa .hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.gcpa .hd b{font-size:14px}.gcpa .sp{flex:1}.gcpa .mut{color:#64748b;font-size:12px}'
  + '.gcpa .rw{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 0;border-top:1px solid #e2e8f0}.gcpa .rw .nm{font-weight:700;min-width:170px}.gcpa .rw .lg{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}'
  + '.gcpa .bt{display:flex;gap:6px;flex-wrap:wrap}.gcpa button,.gcpa a.b{font:inherit;font-size:12px;padding:5px 10px;border-radius:8px;border:1px solid #94a3b8;background:#fff;color:#334155;cursor:pointer;min-height:32px;text-decoration:none;display:inline-flex;align-items:center;box-sizing:border-box}'
  + '.gcpa .pri{background:#4f46e5!important;color:#fff!important;border-color:#4f46e5!important}.gcpa button[disabled]{opacity:.55;cursor:default}.gcpa .ok{color:#166534}.gcpa .bad{color:#991b1b}.gcpa .warn{color:#92400e}'
  + '.gcpa .tip{width:100%;font-size:12px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:4px 8px}.gcpa .team{width:100%;font-size:12px}.gcpa .team label{display:inline-flex;gap:4px;align-items:center;margin:2px 10px 2px 0}'
  + '.gcpa .card{padding:8px 10px;border:1px solid #fecaca;background:#fef2f2;border-radius:8px;margin:6px 0;color:#991b1b;font-weight:600}.gcpa details li{font-size:12px;margin:2px 0}.gcpa select,.gcpa input{font:inherit;font-size:12px;padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;min-height:32px;max-width:100%}'
  + '.gcpa form{display:flex;flex-wrap:wrap;gap:6px;width:100%;align-items:center}'
  + '#gcpa-pop{position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:100000;max-width:min(560px,calc(100vw - 24px));box-shadow:0 8px 28px rgba(15,23,42,.25)}'
  + '#gcpa-modal{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px}#gcpa-modal .gcpa{background:#fff;max-width:560px;width:100%;max-height:90vh;overflow:auto}#gcpa-modal pre{white-space:pre-wrap;font:inherit;font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px}'
  + '#gcpa-toast{position:fixed;left:50%;transform:translateX(-50%);top:14px;z-index:100002;background:#fff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;font-size:13px;color:#334155;box-shadow:0 6px 18px rgba(15,23,42,.2)}'
  + '@media (max-width:640px){.gcpa .rw .nm{min-width:0;width:100%}.gcpa{padding:8px}}';
function css(){ if (D.getElementById('gcpa-css')) return; var st = D.createElement('style'); st.id = 'gcpa-css'; st.setAttribute('data-gc-keep', '1'); st.textContent = CSS; D.head.appendChild(st); }
function paintToast(m, bad){ css(); var t = D.getElementById('gcpa-toast'); if (!t) { t = D.createElement('div'); t.id = 'gcpa-toast'; t.setAttribute('role', 'status'); D.body.appendChild(t); } t.textContent = m; t.style.color = bad ? '#991b1b' : '#334155'; clearT(t); t.__t = later(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 4000); }
function clearT(t){ try { if (t.__t) (W.__GC_NATIVE_CLEARTIMEOUT__ || W.clearTimeout).call(W, t.__t); } catch (e) {} }

/* ── the list (asked from the server only when a person opens it / presses a button) ── */
var LIST = { v: null, t: 0, loading: null }, UI = { open: false, team: '', tip: '', invite: null, form: '' };
function load(force){
  if (LIST.loading) return LIST.loading;
  if (!force && LIST.v && Date.now() - LIST.t < 300000) return Promise.resolve(LIST.v);
  LIST.loading = api('&rooms=1').then(function(j){
    LIST.loading = null; LIST.t = Date.now();
    if (j.__status === 401 || j.__status === 403) { DENIED.v = j.__status === 403; LIST.v = { no: true, error: j.error }; }
    else if (!j.error) LIST.v = j; else if (!LIST.v) LIST.v = { error: j.error };
    repaint(); return LIST.v;
  });
  return LIST.loading;
}
function siteOf(key){ return LIST.v && arr(LIST.v.sites).filter(function(x){ return x.key === key; })[0]; }

/* Copy login / Copy password: the value comes from the server on THIS click and goes to the clipboard — never into the page */
var BUSY = {};
function copyField(key, field, btn){
  var k = key + ':' + field; if (BUSY[k]) return; BUSY[k] = 1;
  var old = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  var done = function(msg, bad){ delete BUSY[k]; if (btn) { btn.disabled = false; btn.textContent = old; } toast(msg, bad); };
  return api('', { op: 'room.reveal', key: key, field: field }).then(function(j){
    if (j.__status === 403) { DENIED.v = true; repaint(); }
    if (j.error || typeof j.value !== 'string') return done('📐 ' + (j.error || 'Could not get it.'), true);
    var what = field === 'pass' ? 'password' : 'login', site = j.site || key;
    return clip(j.value).then(function(ok){ j.value = ''; j = null;
      done(ok ? '📋 ' + site + ' ' + what + ' copied — paste it on the sign-in page. ' + TIP : '📐 The browser would not copy — allow clipboard access for the CRM and press again.', !ok); });
  });
}
function clip(v){
  try { if (W.navigator && W.navigator.clipboard && W.navigator.clipboard.writeText) return W.navigator.clipboard.writeText(v).then(function(){ return true; }, function(){ return fallbackCopy(v); }); } catch (e) {}
  return Promise.resolve(fallbackCopy(v));
}
function fallbackCopy(v){
  var ta = D.createElement('textarea'), ok = false;
  ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true'); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  ta.value = v; D.body.appendChild(ta); try { ta.select(); ok = D.execCommand('copy'); } catch (e) { ok = false; }
  ta.value = ''; D.body.removeChild(ta); return ok;   /* gone at once: the value is never left in the page */
}

function rowHtml(x, admin){
  var h = '<div class="rw" data-gcpa-site="' + esc(x.key) + '"><div class="nm">' + esc(x.name) + (x.kind === 'linkonly' ? ' <span class="mut">(people only — the CRM never signs in)</span>' : '') + '<div class="mut" style="font-weight:400;overflow-wrap:anywhere">' + esc(s(x.login).replace(/^https:\/\//, '')) + '</div></div>';
  h += '<div class="lg">' + (x.saved ? '<span class="ok">✅ GrayCo login saved</span>' + (x.userMask ? ' · ' + esc(x.userMask) : '') : '<span class="mut">— no shared login saved' + (admin ? '' : ' (ask an admin)') + '</span>') + (x.fail ? ' <span class="bad">⚠ automatic sign-in failing</span>' : '') + '</div>';
  h += '<div class="bt"><a class="b pri" href="' + esc(x.login) + '" target="_blank" rel="noopener noreferrer" data-gcpa="open" data-key="' + esc(x.key) + '">Open sign-in page ↗</a>';
  if (x.saved) h += '<button type="button" data-gcpa="copy" data-field="user" data-key="' + esc(x.key) + '">Copy login</button><button type="button" data-gcpa="copy" data-field="pass" data-key="' + esc(x.key) + '">Copy password</button>';
  if (admin && x.kind === 'linkonly') h += '<button type="button" data-gcpa="form" data-key="' + esc(x.key) + '">' + (x.saved ? 'Change shared login' : '＋ Save shared login') + '</button>';
  h += '</div>';
  if (UI.tip === x.key) h += '<div class="tip">💡 ' + esc(TIP) + '</div>';
  if (admin && UI.form === x.key) h += '<form data-gcpa-form="' + esc(x.key) + '" autocomplete="off" onsubmit="return false"><input name="user" placeholder="the shared account login" autocomplete="off" autocapitalize="off" spellcheck="false"><input name="pass" type="password" placeholder="password" autocomplete="new-password"><button type="button" class="pri" data-gcpa="savelogin" data-key="' + esc(x.key) + '">Save</button><button type="button" data-gcpa="form" data-key="">Cancel</button><span class="mut">Locked on the server; never shown again.</span></form>';
  if (x.teamSite) {
    var names = arr(x.team).map(function(p){ return p.name + (p.me ? ' (you)' : ''); });
    h += '<div class="team"><b>Team access</b> — ' + (names.length ? 'own account: ' + esc(names.join(', ')) : '<span class="mut">nobody has their own ' + esc(x.name) + ' account yet — use the shared login, or invite them</span>');
    if (admin) {
      h += ' <button type="button" data-gcpa="team" data-key="' + esc(x.key) + '">' + (UI.team === x.key ? 'Close' : 'Edit team') + '</button>';
      var staff = arr(LIST.v && LIST.v.staff), on = {}; arr(x.team).forEach(function(p){ on[low(p.email)] = 1; });
      if (UI.team === x.key) h += '<div data-gcpa-teambox="' + esc(x.key) + '">' + staff.map(function(p){ return '<label><input type="checkbox" value="' + esc(p.email) + '"' + (on[low(p.email)] ? ' checked' : '') + '> ' + esc(p.name) + (p.role ? ' <span class="mut">' + esc(p.role) + '</span>' : '') + '</label>'; }).join('') + ' <button type="button" class="pri" data-gcpa="teamsave" data-key="' + esc(x.key) + '">Save team</button></div>';
      var off = staff.filter(function(p){ return !on[low(p.email)]; });
      if (off.length) h += '<div><select data-gcpa-inv="' + esc(x.key) + '">' + off.map(function(p){ return '<option value="' + esc(p.email) + '">' + esc(p.name) + '</option>'; }).join('') + '</select> <button type="button" data-gcpa="invite" data-key="' + esc(x.key) + '">✉ Invite to ' + esc(x.name) + '</button> <span class="mut">drafts the steps — nothing is sent</span></div>';
    }
    h += '</div>';
  }
  return h + '</div>';
}
function listHtml(){
  var j = LIST.v;
  if (!j) return '<div class="mut">Loading the plan rooms…</div>';
  if (j.no) return '<div class="mut">' + esc(j.error || 'Plan room logins are for PMs, APMs, estimators and Admins.') + '</div>';
  if (j.error && !j.sites) return '<div class="bad">' + esc(j.error) + '</div>';
  var admin = !!(j.can && j.can.admin), h = '';
  arr(j.sites).filter(function(x){ return x.fail; }).forEach(function(x){ h += '<div class="card" data-gcpa-fail="' + esc(x.key) + '">⚠ Sign-in failed for ' + esc(x.name) + ' — check the password' + (x.fail.at ? ' <span class="mut" style="font-weight:400">(' + esc(md(x.fail.at)) + ')</span>' : '') + (admin ? '' : ' <span class="mut" style="font-weight:400">— an admin has been told</span>') + '</div>'; });
  h += '<div class="mut">Open a plan room with GrayCo’s shared login: <b>Open sign-in page</b>, then <b>Copy login</b> / <b>Copy password</b> and paste. ' + esc(TIP) + ' Every copy is logged for the Admins.' + (j.roomsWhy ? ' <b class="bad">' + esc(j.roomsWhy) + '</b>' : '') + '</div>';
  var sites = arr(j.sites).slice().sort(function(a, b){ return (b.saved ? 1 : 0) - (a.saved ? 1 : 0) || (b.teamSite ? 1 : 0) - (a.teamSite ? 1 : 0); });
  sites.forEach(function(x){ h += rowHtml(x, admin); });
  if (admin && arr(j.uses).length) h += '<details data-gcpa-uses><summary class="mut">Who copied a login or password (' + arr(j.uses).length + ')</summary><ul>' + arr(j.uses).map(function(u){ var st = siteOf(u.key); return '<li>' + esc(md(u.at)) + ' — ' + esc(u.by) + (u.title && u.title !== u.by ? ' (' + esc(u.title) + ')' : '') + ' ' + esc(u.op) + ' · ' + esc(st ? st.name : u.key) + '</li>'; }).join('') + '</ul></details>';
  return h;
}
function inviteText(x, p){
  return 'Invite ' + p.name + ' to ' + x.name + '\n\n'
    + '1. Open ' + x.name + ' (' + s(x.login) + ') and sign in with GrayCo’s shared account (📐 Plan rooms → Copy login / Copy password).\n'
    + '2. Go to ' + (INVITE_WHERE[x.key] || 'the company / team settings') + '.\n'
    + '3. Add ' + p.name + (p.email ? ' — ' + p.email : '') + ' as a team member and send the invite from ' + x.name + '.\n'
    + '4. ' + p.name + ' accepts the e-mail from ' + x.name + ', sets a password and ticks “Keep me signed in” / “Remember me”.\n'
    + '5. Back in the CRM: 📐 Plan rooms → ' + x.name + ' → Edit team → tick ' + p.name + ' → Save team.\n\n'
    + '(The CRM does not send this invite — it is done on ' + x.name + '.)';
}
function modal(){
  var m = D.getElementById('gcpa-modal'), inv = UI.invite;
  if (!inv) { if (m) m.remove(); return; }
  if (m && m.__k === inv.key + inv.email) return;
  if (!m) { m = D.createElement('div'); m.id = 'gcpa-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('data-gc-keep', '1'); D.body.appendChild(m);
    m.addEventListener('click', function(ev){ if (ev.target === m) { UI.invite = null; modal(); } }); m.addEventListener('click', onClick); }
  var x = siteOf(inv.key) || { key: inv.key, name: inv.key, login: '' }, p = arr(LIST.v && LIST.v.staff).filter(function(y){ return y.email === inv.email; })[0] || { name: inv.email, email: inv.email };
  m.__k = inv.key + inv.email; m.__txt = inviteText(x, p);
  m.innerHTML = '<div class="gcpa"><div class="hd"><b>✉ Invite ' + esc(p.name) + ' to ' + esc(x.name) + '</b><span class="sp"></span><button type="button" data-gcpa="close">✕ Close</button></div><pre>' + esc(m.__txt) + '</pre><div class="bt"><button type="button" class="pri" data-gcpa="copysteps">Copy the steps</button><a class="b" href="' + esc(x.login) + '" target="_blank" rel="noopener noreferrer" data-gcpa="open" data-key="' + esc(x.key) + '">Open ' + esc(x.name) + ' ↗</a></div><div class="mut" style="margin-top:6px">Nothing is sent from the CRM.</div></div>';
}

function onClick(ev){
  var t = ev.target.closest ? ev.target.closest('[data-gcpa]') : null; if (!t) return;
  var k = t.getAttribute('data-gcpa'), key = t.getAttribute('data-key') || '';
  if (k === 'open') { UI.tip = key; later(repaint, 0); toast('💡 ' + TIP); return; }   /* the link opens as usual (new tab) */
  ev.preventDefault(); ev.stopPropagation();
  if (k === 'copy') return copyField(key, t.getAttribute('data-field') === 'pass' ? 'pass' : 'user', t);
  if (k === 'team') { UI.team = UI.team === key ? '' : key; return repaint(); }
  if (k === 'form') { UI.form = UI.form === key ? '' : key; return repaint(); }
  if (k === 'teamsave') { var box = D.querySelector('[data-gcpa-teambox="' + key + '"]'); var emails = box ? [].slice.call(box.querySelectorAll('input:checked')).map(function(i){ return i.value; }) : []; t.disabled = true;
    return api('', { op: 'room.team', key: key, emails: emails }).then(function(j){ t.disabled = false; if (j.error) return toast('📐 ' + j.error, true); UI.team = ''; toast('📐 Team access saved'); load(true); }); }
  if (k === 'invite') { var sel = D.querySelector('[data-gcpa-inv="' + key + '"]'); if (!sel || !sel.value) return; UI.invite = { key: key, email: sel.value }; return modal(); }
  if (k === 'close') { UI.invite = null; return modal(); }
  if (k === 'copysteps') { var m = D.getElementById('gcpa-modal'); return clip(m && m.__txt || '').then(function(ok){ toast(ok ? '📋 Invite steps copied' : '📐 The browser would not copy.', !ok); }); }
  if (k === 'savelogin') { var f = t.closest('form'), u = f && f.querySelector('[name=user]'), p = f && f.querySelector('[name=pass]'); if (!u || !p || !s(u.value) || !p.value) return toast('📐 Enter the login and the password.', true);
    var body = { op: 'login.save', key: key, user: s(u.value), pass: p.value }; u.value = ''; p.value = ''; t.disabled = true;
    var pr = api('', body); body.pass = ''; body = null;
    return pr.then(function(j){ t.disabled = false; if (j.error) return toast('📐 ' + j.error, true); UI.form = ''; toast('📐 Shared login saved'); load(true); }); }
}

/* ── where the list shows ── */
function paintBox(box){
  css(); box.classList.add('gcpa');
  if (!box.__gcpa) { box.__gcpa = 1; box.addEventListener('click', onClick); }
  if ((UI.form && box.querySelector('[data-gcpa-form] input:focus')) || box.querySelector('[data-gcpa-teambox] input:focus')) return;   /* never wipe what someone is typing / ticking */
  var h = listHtml(); if (box.__h !== h) { box.__h = h; box.innerHTML = h; }
}
function paintLeadsBar(){
  var hub = D.getElementById('gc-leads-hub'), top = hub && vis(hub) ? hub.querySelector('.gclu-top') : null;
  var mine = D.querySelector('[data-gcpa-leads]'), panel = D.getElementById('gcpa-leads');
  var ok = mayUse(), admin = ok && role() === 'admin';
  if (!ok) { if (mine) mine.remove(); if (panel) panel.remove(); [].slice.call(D.querySelectorAll('[data-gcpa-sub]')).forEach(function(e){ e.remove(); }); return; }
  /* an Admin: the rows go under PPLOGIN's own 📐 Plan rooms panel (Leads) and ⚙ Admin settings list */
  if (admin) {
    if (mine) mine.remove(); if (panel) panel.remove();
    ['gcppl-leads', 'gcppl-adm'].forEach(function(id){ var host = D.getElementById(id); if (!host || !vis(host)) return;
      var after = id === 'gcppl-adm' ? host : host.querySelector('[data-gcppl-list]'); if (!after) return;
      var sec = after.nextElementSibling && after.nextElementSibling.hasAttribute('data-gcpa-sub') ? after.nextElementSibling : null;
      if (!sec) { sec = D.createElement('section'); sec.setAttribute('data-gcpa-sub', id); sec.setAttribute('data-gc-keep', '1'); sec.innerHTML = '<div class="hd"><b>📐 Use a plan room login · Team access</b></div><div data-gcpa-list></div>'; after.parentNode.insertBefore(sec, after.nextSibling); load(); }
      css(); sec.className = 'gcpa'; paintBox(sec.querySelector('[data-gcpa-list]')); });
    return;
  }
  if (!top) { if (panel) panel.remove(); return; }
  if (!mine) { mine = D.createElement('button'); mine.type = 'button'; mine.className = 'gclu-btn'; mine.setAttribute('data-gcpa-leads', '1'); mine.textContent = '📐 Plan rooms';
    var nw = top.querySelector('[data-gcl-new]'); if (nw) top.insertBefore(mine, nw); else top.appendChild(mine);
    mine.addEventListener('click', function(e){ e.preventDefault(); UI.open = !UI.open; if (UI.open) load(true); paintLeadsBar(); }); }
  mine.setAttribute('aria-expanded', String(UI.open));
  if (!UI.open) { if (panel) panel.remove(); return; }
  if (!panel) { panel = D.createElement('section'); panel.id = 'gcpa-leads'; panel.className = 'gcpa'; panel.setAttribute('data-gc-keep', '1');
    panel.innerHTML = '<div class="hd"><b>📐 Plan rooms</b><span class="sp"></span><button type="button" data-gcpa-close>✕ Close</button></div><div data-gcpa-list></div>';
    panel.querySelector('[data-gcpa-close]').addEventListener('click', function(e){ e.preventDefault(); UI.open = false; paintLeadsBar(); }); }
  if (panel.previousElementSibling !== top || panel.parentNode !== top.parentNode) top.parentNode.insertBefore(panel, top.nextSibling);
  paintBox(panel.querySelector('[data-gcpa-list]'));
}

/* ── a lead whose plans come from a plan room: "📐 Plan room: <site> — Open plans ↗ · Copy login · Copy password" ── */
function allLeads(){ var a = arr(W._crm && W._crm.leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) a = arr(k).concat(a); } catch (e) {} return a; }
function openLeadId(){ try { var u = W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui(); return s(u && u.open); } catch (e) { return ''; } }
function leadLinks(l){ var ls = arr(l && l.plansLinks).map(function(x){ return s(x && x.url); }).concat([s(l && l.plansLink), s(l && l.sourceUrl), s(l && l.source_url)]); try { var pr = W._gcPlanRoom && W._gcPlanRoom.of(l); if (pr && s(pr.url)) ls.unshift(s(pr.url)); } catch (e) {} return ls.filter(function(u){ return /^https:\/\//i.test(u); }); }
function leadPlanRoom(l){ var ls = leadLinks(l); for (var i = 0; i < ls.length; i++) { var st = hostSite(ls[i]); if (st) return { site: st, url: ls[i] }; } return null; }
function paintLead(){
  var card = D.getElementById('gcpp-lead'), old = D.getElementById('gcpa-lead');
  var lid = card && card.isConnected && vis(card) ? openLeadId() : '', l = lid ? allLeads().filter(function(x){ return x && s(x.id) === lid; })[0] : null;
  var pr = l && mayUse() ? leadPlanRoom(l) : null;
  if (!pr) { if (old) old.remove(); return; }
  var x = pr.site, full = siteOf(x.key), saved = full ? !!full.saved : true;
  var h = '<div class="rw" style="border-top:0;padding:2px 0"><div class="nm">📐 Plan room: ' + esc(x.name) + '</div><div class="bt"><a class="b pri" href="' + esc(pr.url) + '" target="_blank" rel="noopener noreferrer" data-gcpa="open" data-key="' + esc(x.key) + '">Open plans ↗</a>'
    + (saved ? '<button type="button" data-gcpa="copy" data-field="user" data-key="' + esc(x.key) + '">Copy login</button><button type="button" data-gcpa="copy" data-field="pass" data-key="' + esc(x.key) + '">Copy password</button>' : '<span class="mut">no shared login saved — ask an admin</span>') + '</div>'
    + (UI.tip === x.key ? '<div class="tip">💡 ' + esc(TIP) + '</div>' : '') + '</div>';
  css();
  if (!old) { old = D.createElement('section'); old.id = 'gcpa-lead'; old.className = 'gcpa'; old.setAttribute('data-gc-keep', '1'); old.addEventListener('click', onClick); }
  if (old.__h !== h) { old.__h = h; old.innerHTML = h; }
  var anchor = D.getElementById('gcppl-lead') && D.getElementById('gcppl-lead').previousElementSibling === card ? D.getElementById('gcppl-lead') : card;
  if (old.previousElementSibling !== anchor) anchor.parentNode.insertBefore(old, anchor.nextSibling);
}

/* ── any plan-room link in the CRM: the bar with Copy login / Copy password + the "Keep me signed in" tip (the link opens as usual) ── */
var POP = { key: '', t: null };
function paintPop(){
  var p = D.getElementById('gcpa-pop');
  if (!POP.key) { if (p) p.remove(); return; }
  var x = siteOf(POP.key) || BUILTIN.filter(function(b){ return b[0] === POP.key; }).map(function(b){ return { key: b[0], name: b[1], login: b[3], saved: true }; })[0] || { key: POP.key, name: POP.key, saved: true };
  var h = '<div class="hd"><b>📐 ' + esc(x.name) + '</b><span class="sp"></span><button type="button" data-gcpa-x>✕</button></div><div class="bt">'
    + (x.saved !== false ? '<button type="button" data-gcpa="copy" data-field="user" data-key="' + esc(x.key) + '">Copy login</button><button type="button" data-gcpa="copy" data-field="pass" data-key="' + esc(x.key) + '">Copy password</button>' : '<span class="mut">No shared login saved — ask an admin.</span>')
    + '</div><div class="tip" style="margin-top:6px">💡 ' + esc(TIP) + '</div>';
  css();
  if (!p) { p = D.createElement('div'); p.id = 'gcpa-pop'; p.className = 'gcpa'; p.setAttribute('role', 'dialog'); p.setAttribute('data-gc-keep', '1'); D.body.appendChild(p); p.addEventListener('click', function(ev){ if (ev.target.closest && ev.target.closest('[data-gcpa-x]')) { POP.key = ''; paintPop(); return; } onClick(ev); }); }
  if (p.__h !== h) { p.__h = h; p.innerHTML = h; }
}
D.addEventListener('click', function(ev){
  var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null; if (!a || a.closest('.gcpa')) return;
  var st = hostSite(a.getAttribute('href')); if (!st || !mayUse()) return;
  POP.key = st.key; paintPop(); load();   /* a person's click: the list is asked for once (5-minute copy) */
  clearT(POP); POP.__t = later(function(){ POP.key = ''; paintPop(); }, 60000);
}, true);

function repaint(){
  [].slice.call(D.querySelectorAll('[data-gcpa-list]')).forEach(function(b){ paintBox(b); });
  try { paintLead(); } catch (e) {} try { paintPop(); } catch (e) {} try { modal(); } catch (e) {}
}
/* page-only painting — reads the DOM / the leads in memory; never asks the server by itself */
RI.call(W, function(){ if (D.hidden) return; try { paintLeadsBar(); } catch (e) {} try { paintLead(); } catch (e) {} }, 1200);
W._gcPlanAccess = { state: function(){ return { list: !!LIST.v, sites: LIST.v && arr(LIST.v.sites).length, role: role(), denied: DENIED.v, open: UI.open, lead: !!D.getElementById('gcpa-lead'), pop: POP.key, bar: !!D.querySelector('[data-gcpa-leads]') }; },
  open: function(){ UI.open = true; load(true); paintLeadsBar(); }, load: function(){ return load(true); }, hostSite: hostSite, inviteText: inviteText, _ui: UI, _list: LIST };
try { console.log('[GC] patch PLANACCESS: 📐 plan room logins for PMs / APMs / estimators (Copy login / Copy password, Team access) — _gcPlanAccess.state()'); } catch (e) {}
})(window);
