/* askai-ui.js — patch ASKAI (owner 12/18): "✨ Ask AI" — a small button that links to the company's own ChatGPT / Claude accounts.
   Owner: "Make ChatGPT in the CRM too, it does good design work." → "The ask ai button can be our Claude account link or a link to our chat gpt account".
   • Desktop: one more button in the top bar (the same tb-b style as 💬 🎤 📷 ⚙). Phones: a row in ☰ More (its 🧰 Tools group). Never on Home.
   • Tapping it opens a small menu: "Open ChatGPT" / "Open Claude" (a new tab, or the app; rel=noopener) and, on a job or a lead,
     "📋 Copy this job for AI" — a compact summary (askai-core.js summary: only what this role sees; no prices unless the CRM's own
     _gcCanSeeMoney says so; never phone, e-mail, tax or bank numbers) put on the clipboard. "Copied — paste it into the chat".
     The CRM sends nothing to any AI and nothing to the customer.
   • ⚙ Admin settings → ✨ Ask AI (admins, by role): which links show, their addresses (a team workspace link is fine, https only) and which
     roles see the button. Stored in gc_kv "gc_askai_cfg"; default: both links, all staff (docs/askai.sql makes the key admin-written).
   • Reads the setting once after sign-in and when the settings card is opened; no timer ever reaches the cloud (the 1.5 s check below is
     local only: it puts the button back if the top bar was redrawn). No alert / confirm / prompt.
   API: window._gcAskAI = { open(opts), close(), lastCopy(), record(), cfg(), reload() } */
(function(W){
'use strict';
if (!W || W.__GC_PATCH_ASKAI_UI__) return; W.__GC_PATCH_ASKAI_UI__ = true;
var D = W.document, KEY = 'gc_askai_cfg', LSK = 'gc_askai_cfg_seen';
var LATER = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function core(){ return W.GCAskAICore; }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC] ASKAI', e && e.message || e); } catch (x) {} }
function later(f, ms){ try { LATER.call(W, f, ms || 0); } catch (e) {} }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function me(){ try { if (W._gcMeUser) return W._gcMeUser() || {}; } catch (e) {} return {}; }
function crm(){ return W._crm || {}; }
function signedIn(){ return !!W._crm && !D.getElementById('gc-auth-email') && !D.getElementById('gc-auth-gate'); }
function canMoney(){ try { return typeof W._gcCanSeeMoney === 'function' ? !!W._gcCanSeeMoney() : false; } catch (e) { return false; } }
function myKey(){ var C = core(); return C ? C.roleKey(me(), isAdmin()) : 'staff'; }

/* ── the setting (the BIDFULL / ROLEADMIN cloud-row pattern) ── */
var ST = { cfg: null, loaded: false, loading: null, last: '', msg: '', bad: false, form: null };
try { var seen = JSON.parse(W.localStorage.getItem(LSK) || 'null'); if (seen && typeof seen === 'object') ST.cfg = seen; } catch (e) {}
function cfg(){ var C = core(); return C ? C.normCfg(ST.cfg) : null; }
function creds(){ var u = '', k = ''; try { u = s(W.localStorage.getItem('grayco_sb_url')); k = s(W.localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: k }; }
function hdr(c, extra){ var h = { 'Content-Type': 'application/json' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; } return Object.assign(h, extra || {}); }
function load(){
  if (ST.loading) return ST.loading;
  var c = creds(), gen = ST.saved || 0;
  ST.loading = W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + KEY + '&select=value,updated_at', { headers: hdr(c), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : null; })
    .then(function(rows){
      ST.loading = null;
      if (!Array.isArray(rows) || (ST.saved || 0) !== gen) return cfg();   /* a save made while this read was out wins */
      var v = rows.length ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      ST.cfg = v; ST.loaded = true; ST.at = Date.now(); try { W.localStorage.setItem(LSK, JSON.stringify(v)); } catch (e) {}
      refresh(); return cfg();
    }, function(e){ ST.loading = null; warn(e); return cfg(); });
  return ST.loading;
}
function save(doc){
  if (!isAdmin()) return Promise.resolve(false);
  var c = creds();
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KEY, value: doc, updated_at: new Date().toISOString() }), cache: 'no-store' })
    .then(function(r){ if (!r || !r.ok) return false; ST.saved = (ST.saved || 0) + 1; ST.cfg = doc; try { W.localStorage.setItem(LSK, JSON.stringify(doc)); } catch (e) {} refresh(); return true; }, function(){ return false; });
}
function allowed(){ var C = core(), c = cfg(); return !!(C && c && signedIn() && C.canSee(c, myKey())); }

/* ── styles: the top-bar button is the toolbar's own tb-b (same height, border, color); only its width follows the words ── */
function css(){
  if (D.getElementById('gc-askai-css')) return;
  var st = D.createElement('style'); st.id = 'gc-askai-css';
  st.textContent = ''
    + '#gc-topbar .tb-b.tb-ai{width:auto;padding:0 10px;gap:5px;font:600 13px/1 Inter,-apple-system,Arial,sans-serif;white-space:nowrap}#gc-topbar .tb-b.tb-ai span[aria-hidden]{font-size:14px}'
    + '#gc-askai-bg{position:fixed;inset:0;z-index:100069;background:rgba(15,23,42,.28)}'
    + '#gc-askai-menu{position:fixed;z-index:100070;background:#fff;color:#1f2937;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.18);padding:10px;font:14px/1.4 Inter,-apple-system,Segoe UI,Arial,sans-serif;box-sizing:border-box;max-height:calc(100vh - 16px);overflow:auto}'
    + '#gc-askai-menu *{box-sizing:border-box}#gc-askai-menu.sheet{left:0;right:0;bottom:0;width:100%;border-radius:16px 16px 0 0;padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px))}'
    + '#gc-askai-menu .ai-h{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;margin:0 0 8px}#gc-askai-menu .ai-h span{flex:1}'
    + '#gc-askai-menu .ai-x{border:1px solid #e5e7eb;background:#fff;border-radius:8px;min-width:34px;min-height:34px;cursor:pointer;font-size:14px;color:#374151}'
    + '#gc-askai-menu .ai-r{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:8px 12px;margin:0 0 6px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#1f2937;text-decoration:none;font:600 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer;text-align:left}'
    + '#gc-askai-menu .ai-r:hover{background:#f8fafc;border-color:#cbd5e1}#gc-askai-menu .ai-r .e{width:22px;text-align:center}#gc-askai-menu .ai-r .go{margin-left:auto;color:#6b7280;font-weight:500;font-size:12px}'
    + '#gc-askai-menu .ai-n{font-size:12px;color:#6b7280;margin:2px 0 8px}#gc-askai-menu .ai-m{font-size:13px;font-weight:700;color:#15803d;min-height:18px}#gc-askai-menu .ai-m.bad{color:#b91c1c}'
    + '#gc-askai-menu details{font-size:12px;color:#4b5563;margin-top:4px}#gc-askai-menu details summary{cursor:pointer;min-height:28px}#gc-askai-menu textarea{width:100%;min-height:120px;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;border:1px solid #e5e7eb;border-radius:8px;padding:6px;color:#1f2937;background:#f9fafb}'
    + '#gcl-drawer .hd button.gc-askai-mini,.gc-askai-mini{min-width:0;min-height:32px;align-self:center;padding:4px 10px;margin:0 4px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:inherit;font:600 13px/1 Inter,-apple-system,Arial,sans-serif;cursor:pointer;white-space:nowrap}#gcl-drawer .hd button.gc-askai-mini:hover{background:rgba(255,255,255,.22)}'
    + '.gc-askai-set{font:13px Inter,system-ui,Arial,sans-serif;color:#1f2937;max-width:640px}.gc-askai-set p{margin:0 0 8px;color:#4b5563}.gc-askai-set fieldset{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:0 0 10px}'
    + '.gc-askai-set legend{font-weight:700;padding:0 4px}.gc-askai-set label{display:flex;align-items:center;gap:8px;min-height:32px}.gc-askai-set input[type=url]{width:100%;min-height:36px;padding:6px 8px;border:1px solid #d0d7de;border-radius:8px;font:inherit;margin:0 0 6px}'
    + '.gc-askai-set .roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 10px}.gc-askai-set button{min-height:36px;padding:6px 14px;border-radius:8px;border:1px solid #d6d0c4;background:#fff;font:600 13px Inter,Arial,sans-serif;cursor:pointer;color:#1f2937}'
    + '.gc-askai-set .msg{margin-left:8px;font-weight:700;color:#15803d}.gc-askai-set .msg.bad{color:#b91c1c}';
  D.head.appendChild(st);
}

/* ── which record is open: a lead panel on screen, else the open job ── */
function vis(e){ return !!(e && e.getClientRects && e.getClientRects().length); }
function record(){
  try {
    var c = crm(), leads = arr(c.leads), els = D.querySelectorAll('#gc-lo-sec[data-lead],section[data-lead],[data-estin][data-lead]');
    for (var i = 0; i < els.length; i++) {
      if (!vis(els[i])) continue;
      var id = s(els[i].getAttribute('data-lead')).replace(/^crm:/, ''), l = leads.filter(function(x){ return x && s(x.id) === id; })[0];
      if (l) return { kind: 'lead', rec: l };
    }
    /* a job page is on screen (desktop: its widgets row; phone: the job dashboard), showing the job the CRM opened last (grayco_openpid) */
    var wg = [D.getElementById('gc-job-widgets'), D.getElementById('_gcJobDash')].filter(vis)[0]; if (!wg) return null;
    var pid = ''; try { pid = s(W.sessionStorage.getItem('grayco_openpid')); } catch (e) {}
    if (!pid || !D.querySelector('#root [data-pid="' + pid.replace(/["\\]/g, '') + '"]')) { var dp = wg.querySelector('[data-pid]') || (wg.closest && wg.closest('[data-pid]')); pid = dp ? s(dp.getAttribute('data-pid')) : pid; }
    if (pid) { var p = arr(c.projects).filter(function(x){ return x && s(x.id) === pid; })[0]; if (p && (W._gcMyProjects ? W._gcMyProjects().some(function(x){ return x && s(x.id) === pid; }) || isAdmin() : true)) return { kind: 'job', rec: p }; }
  } catch (e) { warn(e); }
  return null;
}
var LAST = '';
function copyText(t){
  LAST = t;
  try { if (W.navigator && W.navigator.clipboard && W.isSecureContext) return W.navigator.clipboard.writeText(t).then(function(){ return true; }, function(){ return fallback(t); }); } catch (e) {}
  return Promise.resolve(fallback(t));
}
function fallback(t){
  try { var ta = D.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; D.body.appendChild(ta); ta.select(); var ok = false; try { ok = D.execCommand('copy'); } catch (e) {} ta.remove(); return ok; } catch (e) { return false; }
}

/* ── the menu ── */
function close(){ var m = D.getElementById('gc-askai-menu'), b = D.getElementById('gc-askai-bg'); if (m) m.remove(); if (b) b.remove(); }
function open(opts){
  opts = opts || {};
  /* a person's tap: read the setting again when it was never read (or is old); the open menu is redrawn with it */
  if (!opts.fresh && (!ST.loaded || Date.now() - (ST.at || 0) > 600000)) { var o2 = Object.assign({}, opts, { fresh: true }); load().then(function(){ if (D.getElementById('gc-askai-menu') && ST.loaded) { if (!allowed()) { close(); return; } open(o2); } }); } var C = core(), c = cfg(); if (!C || !c) return null;
  close(); css();
  var sheet = !!opts.sheet || W.innerWidth < 700 || D.documentElement.classList.contains('_fieldmode');
  var r = record(), kindW = r && r.kind === 'lead' ? 'lead' : 'job';
  var links = Object.keys(C.LINKS).filter(function(k){ return c.links[k].on; });
  var h = '<div class="ai-h"><span>✨ Ask AI</span><button type="button" class="ai-x" data-askai-x aria-label="Close">✕</button></div>';
  h += links.map(function(k){ return '<a class="ai-r" data-askai-link="' + k + '" href="' + esc(c.links[k].url) + '" target="_blank" rel="noopener noreferrer"><span class="e" aria-hidden="true">' + (k === 'claude' ? '✳️' : '💬') + '</span><span>Open ' + esc(C.LINKS[k].label) + '</span><span class="go">new tab ↗</span></a>'; }).join('');
  if (!links.length) h += '<div class="ai-n">No AI link is turned on — an admin can turn one on in ⚙ Admin settings → ✨ Ask AI.</div>';
  if (r) h += '<button type="button" class="ai-r" data-askai-copy><span class="e" aria-hidden="true">📋</span><span>Copy this ' + kindW + ' for AI</span></button>'
    + '<div class="ai-n" data-askai-share>' + esc(C.shareLine(r.kind)) + (canMoney() ? '' : ' — no prices') + '. No phone numbers or e-mails. The CRM sends nothing — you paste it.</div>';
  else h += '<div class="ai-n">Your company account opens in a new tab. Open a job or a lead first to copy it for the AI.</div>';
  h += '<div class="ai-m" data-askai-msg aria-live="polite"></div>';
  var bg = null;
  if (sheet) { bg = D.createElement('div'); bg.id = 'gc-askai-bg'; bg.setAttribute('data-gc-keep', '1'); bg.onclick = close; D.body.appendChild(bg); }
  var m = D.createElement('div'); m.id = 'gc-askai-menu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Ask AI'); m.setAttribute('data-gc-keep', '1');
  if (sheet) m.className = 'sheet';
  else {
    var a = opts.anchor && opts.anchor.getBoundingClientRect ? opts.anchor.getBoundingClientRect() : null, w = Math.min(320, W.innerWidth - 16);
    m.style.width = w + 'px'; m.style.top = Math.round(a ? a.bottom + 6 : 56) + 'px'; m.style.right = Math.max(8, Math.round(a ? W.innerWidth - a.right : 12)) + 'px';
  }
  m.innerHTML = h; D.body.appendChild(m);
  /* the punch list lives on this device (IndexedDB 'punch'): read it now, so the copy itself stays inside the tap */
  var punch = arr(crm().punchlist || crm().punch);
  if (r && r.kind === 'job') { try { if (typeof W.idbGet === 'function') Promise.resolve(W.idbGet('punch')).then(function(l){ if (Array.isArray(l) && l.length) punch = l; }, function(){}); } catch (e) {} }
  m.addEventListener('click', function(ev){
    var t = ev.target; if (!t || !t.closest) return;
    if (t.closest('[data-askai-x]')) { close(); return; }
    if (t.closest('[data-askai-link]')) { later(close, 50); return; }
    if (t.closest('[data-askai-copy]')) {
      var rr = record() || r, txt = C.summary({ kind: rr.kind, rec: rr.rec, schedule: crm().schedule, cos: crm().changeOrders || crm().cos, punch: punch, money: canMoney() });
      var msg = m.querySelector('[data-askai-msg]');
      copyText(txt).then(function(ok){
        msg.className = 'ai-m' + (ok ? '' : ' bad'); msg.textContent = ok ? 'Copied — paste it into the chat' : 'Could not copy by itself — select the text below and copy it.';
        var d = m.querySelector('details'); if (!d) { d = D.createElement('details'); d.innerHTML = '<summary>What was copied</summary><textarea readonly data-askai-text></textarea>'; m.appendChild(d); }
        d.querySelector('textarea').value = txt; if (!ok) d.open = true;
      });
    }
  });
  try { var f = m.querySelector('a,button[data-askai-copy]'); if (f && !sheet) f.focus({ preventScroll: true }); } catch (e) {}
  return m;
}
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gc-askai-menu')) close(); });
D.addEventListener('click', function(ev){ var m = D.getElementById('gc-askai-menu'); if (!m || m.classList.contains('sheet')) return; var t = ev.target; if (m.contains(t) || (t && t.closest && t.closest('[data-askai-open]'))) return; close(); }, true);

/* ── where the button lives ── */
function placeTop(){
  var bar = D.getElementById('gc-topbar'); if (!bar) return;
  var b = bar.querySelector('[data-tb="askai"]');
  if (!b) {
    css();
    b = D.createElement('button'); b.type = 'button'; b.className = 'tb-b tb-x tb-ai'; b.setAttribute('data-tb', 'askai'); b.setAttribute('data-askai-open', '1');
    b.title = 'Ask AI — open ChatGPT or Claude, copy this job for AI'; b.setAttribute('aria-label', 'Ask AI'); b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<span aria-hidden="true">✨</span><span>Ask AI</span>';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); if (D.getElementById('gc-askai-menu')) { close(); return; } open({ anchor: b }); });
    var before = bar.querySelector('[data-tb="set"]') || bar.querySelector('.tb-more');
    if (before) bar.insertBefore(b, before); else bar.appendChild(b);
  }
  var show = allowed(); if (b.hidden === show) b.hidden = !show;
}
function moreRow(){
  var o = D.querySelector('.gc-fh-sheet[data-ra-more]'); if (!o || !allowed()) return;
  var pk = o.querySelector('.pick'); if (!pk || pk.querySelector('[data-ra-a="askai"]')) return;
  css();
  var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-fm-r'; b.setAttribute('data-ra-a', 'askai'); b.setAttribute('data-askai-open', '1');
  b.innerHTML = '<span class="e">✨</span><span>Ask AI</span>';
  var grp = pk.querySelector('[data-fs-grp="tools"]'), host = grp || pk, before = grp ? null : (pk.querySelector(':scope > [data-m="settings"]') || null);
  host.insertBefore(b, before);
}
/* ☰ More's own handler stops clicks it does not know: ours runs first */
W.addEventListener('click', function(e){
  var t = e.target, b = t && t.closest ? t.closest('[data-ra-a="askai"]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  var sh = b.closest('.gc-fh-sheet,.gc-ra-sheet'); if (sh) sh.remove();
  open({ sheet: true });
}, true);
W.addEventListener('click', function(e){ var t = e.target; if (t && t.closest && t.closest('#gc-fh-tabs [data-t="more"]')) { later(moreRow, 0); later(moreRow, 120); later(moreRow, 600); later(moreRow, 1500); } }, true);

/* the lead drawer covers the top bar's right end: a small copy of the button sits in its header (only while a lead is open) */
function placeLead(){
  var hd = D.querySelector('#gcl-drawer .hd'); if (!hd || !vis(hd)) return;
  var b = hd.querySelector('[data-askai-lead]'), show = allowed();
  if (!b) {
    if (!show) return;
    css();
    b = D.createElement('button'); b.type = 'button'; b.className = 'gc-askai-mini'; b.setAttribute('data-askai-lead', '1'); b.setAttribute('data-askai-open', '1');
    b.title = 'Ask AI — open ChatGPT or Claude, copy this lead for AI'; b.setAttribute('aria-label', 'Ask AI'); b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<span aria-hidden="true">✨</span> Ask AI';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); if (D.getElementById('gc-askai-menu')) { close(); return; } open({ anchor: b }); });
    var x = hd.querySelector(':scope > button:last-of-type');
    if (x) hd.insertBefore(b, x); else hd.appendChild(b);
  }
  if (b.hidden === show) b.hidden = !show;
}
function refresh(){ try { placeTop(); placeLead(); } catch (e) { warn(e); } }

/* ── ⚙ Admin settings → ✨ Ask AI ── */
function paintSet(box){
  var C = core(), c = cfg(); if (!box || !C || !c) return;
  if (!isAdmin()) { box.innerHTML = '<p>Only an admin can change this.</p>'; return; }
  css();
  var F = ST.form || (ST.form = JSON.parse(JSON.stringify(c)));
  var all = F.roles === 'all', on = all ? C.ROLES.map(function(r){ return r[0]; }) : F.roles;
  var h = '<div class="gc-askai-set" data-askai-set><p>The ✨ Ask AI button (top bar on the desktop, ☰ More on phones) opens your company\'s own ChatGPT or Claude account in a new tab. On a job or a lead it can also copy a short summary for the AI (only what that person\'s role sees; no prices for roles that don\'t see money; never phone numbers, e-mails, tax or bank numbers). The CRM itself sends nothing to any AI.</p>';
  h += '<fieldset><legend>Links</legend>' + Object.keys(C.LINKS).map(function(k){
    return '<label><input type="checkbox" data-askai-on="' + k + '"' + (F.links[k].on ? ' checked' : '') + '> Show "Open ' + esc(C.LINKS[k].label) + '"</label>'
      + '<input type="url" inputmode="url" data-askai-url="' + k + '" value="' + esc(F.links[k].url) + '" aria-label="' + esc(C.LINKS[k].label) + ' address" placeholder="' + esc(C.LINKS[k].url) + '">';
  }).join('') + '<p style="margin:0">Use your team workspace link if you have one (https only).</p></fieldset>';
  h += '<fieldset><legend>Who sees the button</legend><label><input type="checkbox" data-askai-allroles' + (all ? ' checked' : '') + '> All staff</label><div class="roles">'
    + C.ROLES.map(function(r){ return '<label><input type="checkbox" data-askai-role="' + r[0] + '"' + (on.indexOf(r[0]) >= 0 ? ' checked' : '') + (all || r[0] === 'admin' ? ' disabled' : '') + '> ' + esc(r[1]) + '</label>'; }).join('')
    + '</div><p style="margin:4px 0 0">Admins always see it.</p></fieldset>';
  h += '<div><button type="button" data-askai-save>Save</button><span class="msg' + (ST.bad ? ' bad' : '') + '" data-askai-msg aria-live="polite">' + esc(ST.msg) + '</span></div></div>';
  box.innerHTML = h;
}
function readForm(box){
  var C = core(), F = ST.form; if (!F) return;
  Object.keys(C.LINKS).forEach(function(k){ var a = box.querySelector('[data-askai-on="' + k + '"]'), u = box.querySelector('[data-askai-url="' + k + '"]'); if (a) F.links[k].on = !!a.checked; if (u) F.links[k].url = s(u.value); });
  var all = box.querySelector('[data-askai-allroles]');
  if (all && all.checked) F.roles = 'all';
  else F.roles = Array.prototype.filter.call(box.querySelectorAll('[data-askai-role]'), function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-askai-role'); });
}
function renderSet(box){
  if (!box) return;
  if (!box.__gcAskAI) {
    box.__gcAskAI = true;
    box.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.closest || !t.closest('[data-askai-set]')) return; readForm(box); if (t.hasAttribute('data-askai-allroles')) { ST.msg = ''; paintSet(box); } });
    box.addEventListener('input', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-askai-url')) readForm(box); });
    box.addEventListener('click', function(ev){
      var t = ev.target; if (!t || !t.closest || !t.closest('[data-askai-save]')) return;
      readForm(box); var C = core(), F = ST.form, bad = '';
      Object.keys(C.LINKS).forEach(function(k){ if (F.links[k].url && C.safeUrl(F.links[k].url, '') === '') bad = C.LINKS[k].label + ': the address must start with https://'; });
      if (!bad && Array.isArray(F.roles) && !F.roles.length) bad = 'Pick at least one role, or "All staff".';
      if (bad) { ST.msg = bad; ST.bad = true; paintSet(box); return; }
      var doc = C.normCfg(F); doc.updatedAt = new Date().toISOString(); doc.updatedBy = s(me().name) || 'admin';
      ST.msg = 'Saving…'; ST.bad = false; paintSet(box);
      save(doc).then(function(ok){ ST.msg = ok ? 'Saved ✓' : 'Not saved — check the connection and try again.'; ST.bad = !ok; if (ok) ST.form = JSON.parse(JSON.stringify(C.normCfg(doc))); paintSet(box); });
    });
  }
  ST.form = null; ST.msg = ''; ST.bad = false;
  box.innerHTML = '<p class="gc-askai-set">Loading…</p>';
  load().then(function(){ ST.form = null; paintSet(box); });   /* the form shows the saved setting, never a stale copy */
}
var added = false;
function addSection(){
  if (added) return;
  if (typeof W._gcAdmAddSection !== 'function' || !isAdmin()) return;
  try { W._gcAdmAddSection({ id: 'askai', after: 'crmwatch', ic: '✨', t: 'Ask AI', d: 'The ✨ Ask AI links (your ChatGPT / Claude accounts) and who sees the button', render: renderSet }); added = true; } catch (e) { warn(e); }
}

/* local only: waits for the sign-in and the top bar; the setting is read from the cloud ONCE after sign-in */
function tick(){
  try {
    if (signedIn() && core()) {
      if (!ST.loaded && !ST.loading && !ST.tried) { ST.tried = true; load(); }
      placeTop(); placeLead(); moreRow(); addSection();
    }
  } catch (e) { warn(e); }
  later(tick, 1500);
}
later(tick, 300);
W._gcAskAI = { open: open, close: close, lastCopy: function(){ return LAST; }, record: record, cfg: cfg, reload: load };
})(typeof window !== 'undefined' ? window : null);
