/* gc-features.js — patch FEATURES (owner 12/13): the CRM side of the feature switches. The module list + rule: /features-core.js.

   window.gcFeature(id)            → true / false. THE hook for any screen / button: if (!window.gcFeature || gcFeature('rfis')) …
                                     No plan record (docs/features.sql not run, nothing saved, offline) = EVERYTHING ON.
   window.gcFeatureTab(view)       → may this left-menu screen open (its module is on)?
   window.gcFeatureMenu(list)      → a menu list without the screens of modules that are off (for menus other code draws)
   window.gcFeatureJobTabs(list)   → a job's tabs without the tabs of modules that are off (called inside the job page)
   window.gcFeatureViewOk(view) / gcFeatureRefused(view)  → the app's screen guard (a link straight to a screen that is off → Dashboard)
   <any element data-gc-feature="<module id>">  → hidden (not deleted) while that module is off — the hook for buttons / cards.
   the app's left menu             → its buttons of a module that is off are hidden as they are drawn (and come back when it is on)
   ⚙ Admin → 🧩 Plan & modules     → every module, its suggested tier and an on / off switch. Owners change it; everyone else looks.

   Reads the plan ONCE per page load (netlify/functions/features.js, after sign-in) and keeps the last answer on this computer so the
   first paint already hides what is off. No timers polling the cloud. Hides, never deletes: switching a module back on brings
   everything back as it was. Console: _gcFeatures.state() */
(function(W, D){
'use strict';
if (W.__GC_PATCH_FEATURES__) return; W.__GC_PATCH_FEATURES__ = true;
var F = W.GCFeatures;
if (!F) { W.gcFeature = function(){ return true; }; return; }
var LS = 'gc_features_plan_v1';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function lsGet(){ try { var x = JSON.parse(localStorage.getItem(LS) || 'null'); return x && typeof x === 'object' ? x : null; } catch (e) { return null; } }
function lsSet(v){ try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e) {} }

var cached = lsGet();
var ST = { plan: cached ? F.norm(cached.plan) : null, table: cached ? cached.table : null, canEdit: false, loaded: false, loading: null, err: '', msg: '', busy: '', ask: '' };

function on(id){ try { return F.isOn(ST.plan, id); } catch (e) { return true; } }
W.gcFeature = on;
W.gcFeatureTab = function(v){ try { return F.tabOn(ST.plan, v); } catch (e) { return true; } };
W.gcFeatureMenu = function(list){ try {   /* patch POPAPER: a retired module hides with no plan record too */ return arr(list).filter(function(g){ return !g || F.tabOn(ST.plan, g.id); }); } catch (e) { return list; } };
W.gcFeatureJobTabs = function(list){ try { if (!ST.plan) return list; return arr(list).filter(function(t){ return !t || F.jobTabOn(ST.plan, t.id); }); } catch (e) { return list; } };
W.gcFeatureViewOk = W.gcFeatureTab;

/* ── the house toast (neutral white, above the phone's bottom bar) ── */
function toast(msg, bad){
  try {
    var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'gcft-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg;
    css(); D.body.appendChild(t); setTimeout(function(){ try { t.remove(); } catch (e) {} }, 4200);
  } catch (e) {}
}
W.gcFeatureRefused = function(v){ var m = F.mod(F.tabModule(v)); toast((m ? m.name : 'That screen') + ' is not part of this company’s plan — an Owner can turn it on in ⚙ Admin → 🧩 Plan & modules.'); };

/* ── the app's screen guard (other screens open through _gcViewAllowed too): wrapped, keeping the other patches' markers so they do
      not wrap it again around this one ── */
function wrapAllowed(){
  var f = W._gcViewAllowed; if (typeof f !== 'function' || f.__ft) return;
  var w = function(v){ try { if (!F.tabOn(ST.plan, v)) return false; } catch (e) {} return f.apply(this, arguments); };
  Object.keys(f).forEach(function(k){ if (/^__/.test(k)) w[k] = f[k]; });
  w.__ft = true; W._gcViewAllowed = w;
}
function wrapRefused(){
  var f = W._gcViewRefused; if (typeof f !== 'function' || f.__ft) return;
  var w = function(v){ try { if (!F.tabOn(ST.plan, v)) return W.gcFeatureRefused(v); } catch (e) {} return f.apply(this, arguments); };
  Object.keys(f).forEach(function(k){ if (/^__/.test(k)) w[k] = f[k]; });
  w.__ft = true; W._gcViewRefused = w;
}

/* ── hiding: one style sheet for [data-gc-feature] + the menu buttons the app already drew (React key = the screen id) ── */
function css(){
  if (D.getElementById('gcft-css')) return;
  var c = D.createElement('style'); c.id = 'gcft-css';
  c.textContent = '.gcft-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom,0px));background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 13.5px Inter,system-ui,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gcft-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}'
    + '.gcft{color:#1f2937;font:13px Inter,-apple-system,Arial,sans-serif;max-width:100%}.gcft p{margin:0 0 8px;color:#475569;line-height:1.45}'
    + '.gcft-note{border-radius:10px;padding:9px 12px;margin:0 0 10px;font-size:12.5px;line-height:1.4}.gcft-note.warn{background:#fffbeb;border:1px solid #fcd34d;color:#78350f}.gcft-note.ok{background:#f0fdf4;border:1px solid #86efac;color:#14532d}.gcft-note.err{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b}'
    + '.gcft-plan{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin:0 0 12px}'
    + '.gcft-plan label{display:flex;gap:6px;align-items:center;font-weight:700;font-size:12.5px}.gcft-plan select{padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;font-family:inherit;background:#fff}'
    + '.gcft-g{font-weight:800;font-size:11px;color:#475569;text-transform:uppercase;letter-spacing:.03em;margin:14px 0 4px}'
    + '.gcft-row{display:flex;gap:12px;align-items:center;padding:9px 4px;border-top:1px solid #f1f5f9}.gcft-row.off .nm{color:#94a3b8}.gcft-row .tx{flex:1;min-width:0}'
    + '.gcft-row .nm{font-weight:700;font-size:13.5px}.gcft-row .d{color:#64748b;font-size:12px;margin-top:2px}.gcft-row .w{color:#64748b;font-size:11px;margin-top:3px}'
    + '.gcft-tier{display:inline-block;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:800;margin-left:6px;vertical-align:1px;white-space:nowrap}'
    + '.gcft-tier.starter{background:#ecfdf5;color:#065f46}.gcft-tier.pro{background:#eff6ff;color:#1d4ed8}.gcft-tier.enterprise{background:#f5f3ff;color:#6d28d9}.gcft-tier.addon{background:#fff7ed;color:#9a3412}.gcft-tier.core{background:#f1f5f9;color:#334155}'
    + 'html .gcft button.gcft-sw{border-radius:999px!important;position:relative;width:46px!important;height:26px!important;min-height:26px!important;max-height:26px!important;min-width:46px!important;padding:0!important;box-sizing:border-box;border-radius:999px;border:none;background:#cbd5e1;cursor:pointer;flex:0 0 auto;transition:background .15s}.gcft-sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .15s}'
    + 'html .gcft button.gcft-sw.on{background:#16a34a}.gcft-sw.on::after{left:23px}.gcft-sw:disabled{opacity:.5;cursor:default}'
    + '.gcft-b{background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:6px;padding:5px 10px;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer;white-space:nowrap}.gcft-b.red{background:#dc2626;color:#fff;border-color:#dc2626}.gcft-b:disabled{opacity:.5;cursor:default}'
    + '.gcft-ask{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:7px 9px;margin-top:6px;font-size:12px;color:#7f1d1d}'
    + 'html .gcft button.gcft-link{min-height:0!important;border-radius:0!important;font-size:11.5px!important;background:none;border:none;color:#2563eb;font-weight:700;font-size:11px;font-family:inherit;cursor:pointer;padding:0;margin-left:6px}'
    + '@media (max-width:600px){.gcft-row{align-items:flex-start}.gcft-row .d{font-size:11.5px}.gcft-plan{flex-direction:column;align-items:flex-start}}';
  (D.head || D.documentElement).appendChild(c);
}
function hideCss(){
  var el = D.getElementById('gcft-hide');
  var off = ST.plan ? F.offList(ST.plan) : [];
  var txt = off.map(function(id){ return '[data-gc-feature="' + id + '"]'; }).join(',');
  txt = txt ? txt + '{display:none!important}' : '';
  if (!el) { if (!txt) return; el = D.createElement('style'); el.id = 'gcft-hide'; (D.head || D.documentElement).appendChild(el); }
  if (el.textContent !== txt) el.textContent = txt;
}
function fiberKey(b){ try { for (var k in b) if (k.indexOf('__reactFiber') === 0) { var f = b[k]; return f && f.key != null ? String(f.key) : null; } } catch (e) {} return null; }
function sweep(){
  var a = D.querySelector('aside'); if (!a) return;
  Array.prototype.forEach.call(a.querySelectorAll('button[draggable="true"],a[draggable="true"],[data-gc-navtab]'), function(b){
    var id = fiberKey(b) || s(b.getAttribute('data-gc-navtab')); if (!id) return;
    var off = !F.tabOn(ST.plan, id);
    if (off && b.getAttribute('data-gcft-off') !== '1') { b.setAttribute('data-gcft-off', '1'); b.style.setProperty('display', 'none', 'important'); }
    else if (!off && b.getAttribute('data-gcft-off') === '1') { b.removeAttribute('data-gcft-off'); b.style.removeProperty('display'); }
  });
}
var mo = null, moQ = false;
function watch(){
  var need = !!ST.plan && F.offList(ST.plan).length > 0;
  if (need && !mo && W.MutationObserver && D.body) {
    mo = new MutationObserver(function(){ if (moQ) return; moQ = true; (W.requestAnimationFrame || setTimeout)(function(){ moQ = false; sweep(); }); });
    mo.observe(D.body, { childList: true, subtree: true });
  }
  sweep();   /* also brings buttons back when everything is on again */
  if (!need && mo) { mo.disconnect(); mo = null; }
}
function applyAll(){ hideCss(); watch(); paint(); }

/* ── the server ── */
function api(body){
  return W.fetch('/.netlify/functions/features', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().then(function(d){ return { ok: r.ok && d && d.ok !== false, status: r.status, data: d || {} }; }, function(){ return { ok: false, status: r.status, data: { error: 'The plan server did not answer.' } }; }); },
      function(){ return { ok: false, status: 0, data: { error: 'No connection — try again.' } }; });
}
function take(d){
  ST.plan = F.norm(d.plan); ST.table = d.table; ST.canEdit = !!d.canEdit; ST.loaded = true; ST.err = '';
  lsSet({ plan: ST.plan, table: ST.table, at: new Date().toISOString() });
  applyAll();
}
function load(){
  if (ST.loading) return ST.loading;
  ST.loading = api({ action: 'get' }).then(function(r){
    ST.loading = null;
    if (r.ok) take(r.data);
    else { ST.err = s(r.data && r.data.error) || 'Could not read the plan.'; ST.loaded = true; paint(); }   /* a failed read changes nothing on screen */
    return ST.plan;
  });
  return ST.loading;
}
function signedIn(){ try { return !!(W.__GC_AUTH__ && typeof W.__GC_AUTH__.email === 'function' && W.__GC_AUTH__.email()); } catch (e) { return false; } }
/* one read per page load, once the person is signed in (a local check, at most ~2 minutes; nothing is asked of the cloud meanwhile) */
var waitN = 0;
function boot(){ if (signedIn()) { load(); return; } if (++waitN < 60) setTimeout(boot, 2000); }

function save(change){
  ST.busy = Object.keys(change.modules || {})[0] || 'plan'; ST.msg = ''; ST.err = ''; paint();
  return api(Object.assign({ action: 'set' }, change)).then(function(r){
    ST.busy = ''; ST.ask = '';
    if (r.ok) { take(r.data); ST.msg = '✓ Saved — everyone’s CRM follows on their next page load.'; toast('✓ Plan & modules saved'); }
    else { ST.err = s(r.data && r.data.error) || 'Not saved. Try again.'; if (r.data && r.data.needSql) ST.table = false; toast(ST.err, true); }
    paint();
  });
}

/* ── ⚙ Admin → 🧩 Plan & modules ── */
var BOX = null;
function whyText(id){
  var w = F.why(ST.plan, id);
  return { core: 'Always on — the base CRM', norecord: 'On — no plan record yet (everything on)', all: 'On — “Everything on” is set for this company',
    tier: 'On — included in the ' + ((F.tier(ST.plan && ST.plan.tier) || {}).t || '') + ' plan', nottier: 'Off — not in the ' + ((F.tier(ST.plan && ST.plan.tier) || {}).t || '') + ' plan',
    switch: (on(id) ? 'On' : 'Off') + ' — switched by an Owner', retired: 'Off — ' + s((F.mod(id) || {}).retired && F.mod(id).retired.note) + ' (stays off; old records keep their QuickBooks numbers)' }[w] || '';
}
function row(m, edit){
  var isOn = on(m.id), w = F.why(ST.plan, m.id), busy = ST.busy === m.id;
  var tiers = '<span class="gcft-tier ' + (m.core ? 'core' : m.tier) + '">' + (m.core ? 'Base' : esc((F.tier(m.tier) || {}).t)) + '</span>' + (m.addon ? '<span class="gcft-tier addon">Add-on</span>' : '');
  var sw = m.retired ? '<span class="gcft-tier">Retired</span>' : m.core ? '<button type="button" class="gcft-sw on" disabled aria-label="' + esc(m.name) + ' always on"></button>'
    : '<button type="button" class="gcft-sw' + (isOn ? ' on' : '') + '" data-gcft-sw="' + esc(m.id) + '" role="switch" aria-checked="' + isOn + '" aria-label="' + esc(m.name) + '"' + (edit && !busy ? '' : ' disabled') + '></button>';
  var ask = ST.ask === m.id ? '<div class="gcft-ask">Turn off <b>' + esc(m.name) + '</b> for everyone? Its tabs and buttons are hidden (nothing is deleted).<button type="button" class="gcft-b red" data-gcft-yes="' + esc(m.id) + '">Turn off</button><button type="button" class="gcft-b" data-gcft-no="1">Cancel</button></div>' : '';
  return '<div class="gcft-row' + (isOn ? '' : ' off') + '" data-gcft-row="' + esc(m.id) + '"><div class="tx"><div class="nm">' + esc(m.name) + tiers + '</div><div class="d">' + esc(m.desc) + '</div>'
    + '<div class="w">' + esc(whyText(m.id)) + (w === 'switch' && edit ? '<button type="button" class="gcft-link" data-gcft-reset="' + esc(m.id) + '">↺ back to the plan</button>' : '') + (m.entry.length ? ' · ' + esc(m.entry.join(' · ')) : '') + '</div>' + ask + '</div>' + sw + '</div>';
}
function html(){
  var edit = ST.canEdit && ST.table !== false && !ST.busy;
  var p = ST.plan, t = p ? p.tier : 'enterprise', allOn = !p || p.default_on;
  var h = '<div class="gcft" data-gcft-box="1"><p>Every part of the CRM is a module that can be switched on or off for a company — the first step toward selling the CRM as a base plan plus add-ons. Switching a module off <b>hides</b> its tabs and buttons and the server refuses its actions; nothing is deleted, and switching it back on brings everything back.</p>';
  if (ST.table === false) h += '<div class="gcft-note warn"><b>Run docs/features.sql first.</b> Until then every module is on (nothing changes for GrayCo) and the switches cannot be saved.</div>';
  else if (!p && ST.loaded && !ST.err) h += '<div class="gcft-note ok">No plan record yet — every module is on.</div>';
  else if (p && allOn && !F.offList(p).length) h += '<div class="gcft-note ok">✓ Everything is on for this company.</div>';
  if (ST.err) h += '<div class="gcft-note err">' + esc(ST.err) + '</div>';
  if (ST.msg) h += '<div class="gcft-note ok">' + esc(ST.msg) + '</div>';
  if (!ST.canEdit && ST.loaded) h += '<p><b>Only an Owner changes the plan.</b> You can look.</p>';
  if (!ST.loaded) h += '<p>Reading the plan…</p>';
  h += '<div class="gcft-plan"><label>Plan <select data-gcft-tier="1"' + (edit ? '' : ' disabled') + '>' + F.TIERS.map(function(x){ return '<option value="' + x.id + '"' + (x.id === t ? ' selected' : '') + '>' + esc(x.t) + '</option>'; }).join('') + '</select></label>'
    + '<label><input type="checkbox" data-gcft-all="1"' + (allOn ? ' checked' : '') + (edit ? '' : ' disabled') + '> Everything on (ignore the plan’s list)</label>'
    + '<span style="color:#64748b;font-size:12px">' + esc(F.summary(p).label) + '</span></div>';
  F.TIERS.forEach(function(x){
    var ms = F.MODULES.filter(function(m){ return m.tier === x.id; });
    if (!ms.length) return;
    h += '<div class="gcft-g">' + esc(x.t) + ' — ' + esc(x.d) + '</div>' + ms.map(function(m){ return row(m, edit); }).join('');
  });
  return h + '</div>';
}
function paint(){ if (BOX && BOX.isConnected) { css(); BOX.innerHTML = html(); } }
function render(box){
  css(); BOX = box; paint();
  if (!box.__gcft) {
    box.__gcft = true;
    box.addEventListener('click', function(e){
      var b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return;
      var id = b.getAttribute('data-gcft-sw');
      if (id) { if (on(id)) { ST.ask = id; paint(); } else { var c = { modules: {} }; c.modules[id] = true; save(c); } return; }
      if ((id = b.getAttribute('data-gcft-yes'))) { var c2 = { modules: {} }; c2.modules[id] = false; save(c2); return; }
      if (b.getAttribute('data-gcft-no')) { ST.ask = ''; paint(); return; }
      if ((id = b.getAttribute('data-gcft-reset'))) { var c3 = { modules: {} }; c3.modules[id] = null; save(c3); }
    });
    box.addEventListener('change', function(e){
      var el = e.target;
      if (el.getAttribute('data-gcft-tier')) save({ tier: el.value });
      else if (el.getAttribute('data-gcft-all')) save({ default_on: !!el.checked });
    });
  }
  if (!ST.loaded || !ST.canEdit) load();
}
var secTries = 0;
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') { if (++secTries < 40) setTimeout(addSection, 500); return; }
  W._gcAdmAddSection({ id: 'features', after: 'security', ic: '🧩', t: 'Plan & modules', d: 'Which parts of the CRM are on for this company — tiers and add-on modules (Owners change it)',
    render: render, count: function(){ return F.summary(ST.plan).label; } });
}

W._gcFeatures = { on: on, load: load, state: function(){ return { plan: ST.plan, table: ST.table, canEdit: ST.canEdit, loaded: ST.loaded, off: ST.plan ? F.offList(ST.plan) : [], err: ST.err }; }, _take: take, render: render };

wrapAllowed(); wrapRefused();
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ applyAll(); wrapAllowed(); wrapRefused(); }); else applyAll();
addSection();
boot();
try { console.log('[GC] 🧩 Plan & modules: feature switches (patch FEATURES) — gcFeature(id), _gcFeatures.state()'); } catch (e) {}
})(window, document);
