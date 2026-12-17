/* ============================================================================
   GrayCo — 🏠 CUSTOMER PORTAL HOME (patch CUSTHOME, owner 12/17)   ⚙ Admin → 🏠 Customer portal home
   One switch per portal Home feature: "On for customers" / "Hidden (not finished)". Unfinished ones (maintenance plans, the referral
   program until its rewards are set) start Hidden; finished ones start On. The always-on parts of the portal are listed too, with what each
   does by itself. The rules: /custhome-core.js (window.GCCustHome — the server requires the same file). Saved in gc_kv gc_portal_settings
   .home through the portal function (action settings, set.home) — the server lets only an owner / admin change it (by role).
   Owners / admins switch; everyone else sees it read-only. No pop-ups, no timers that reach the cloud (one read when the section opens).
   ============================================================================ */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_CUSTHOME__) return; W.__GC_CUSTHOME__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function CH(){ return W.GCCustHome || null; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
var S = { st: null, err: '', msg: '', busy: '' };
function api(body){
  return fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(d){ return { ok: r.ok && d && d.ok !== false, status: r.status, data: d || {} }; }); }, function(){ return { ok: false, status: 0, data: { error: 'No connection — try again.' } }; });
}
function load(box){ S.err = ''; return api({ action: 'settings' }).then(function(r){ if (r.ok) S.st = r.data; else S.err = r.data.error || 'Could not read the portal settings.'; paint(box); }); }
function pill(on){ return on ? '<span data-ch-state="on" style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:700;font-size:11px;">On for customers</span>'
  : '<span data-ch-state="hidden" style="display:inline-block;padding:2px 8px;border-radius:999px;background:#f3f4f6;color:#4b5563;font-weight:700;font-size:11px;">Hidden (not finished)</span>'; }
function paint(box){
  var C = CH(); if (!box) return;
  if (!C) { box.innerHTML = '<div style="padding:10px;color:#92400e;">The portal-home rules did not load — reload the CRM.</div>'; return; }
  var adm = isAdmin(), st = S.st || {};
  var h = '<div data-custhome="1" style="max-width:860px;font:14px/1.45 system-ui,sans-serif;color:#1f2937;">'
    + '<p style="margin:0 0 8px;color:#4b5563;">What customers see on their portal <b>Home</b>. Features that are not finished stay <b>Hidden</b> until you turn them on. '
    + (adm ? 'Owners and admins can switch them.' : 'Only an owner or an admin can change these.') + '</p>';
  if (S.err) h += '<div data-ch-err="1" style="padding:8px 10px;border-radius:8px;background:#fffbeb;color:#92400e;border:1px solid #fcd34d;margin-bottom:8px;">' + esc(S.err) + '</div>';
  if (S.msg) h += '<div data-ch-msg="1" style="padding:8px 10px;border-radius:8px;background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;margin-bottom:8px;">' + esc(S.msg) + '</div>';
  if (!S.st && !S.err) h += '<div style="color:#6b7280;">Loading…</div>';
  if (S.st) {
    h += '<div style="font-weight:800;margin:6px 0;">Home features</div>';
    C.rows(st).forEach(function(f){
      var on = f.state === 'on';
      h += '<div data-ch-row="' + esc(f.k) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;justify-content:space-between;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:6px 0;background:#fff;">'
        + '<div style="flex:1 1 320px;min-width:0;"><div style="font-weight:700;">' + esc(f.icon) + ' ' + esc(f.t) + ' ' + pill(on) + (f.done ? '' : ' <span style="font-size:11px;color:#b45309;font-weight:700;">not finished</span>') + '</div>'
        + '<div style="font-size:12px;color:#4b5563;margin-top:2px;">' + esc(f.d) + '</div>'
        + '<div style="font-size:12px;color:#374151;margin-top:2px;"><b>By itself:</b> ' + esc(f.auto || '') + '</div>'
        + (f.why ? '<div style="font-size:12px;color:#92400e;margin-top:2px;">' + esc(f.why) + '</div>' : '') + '</div>'
        + '<div style="display:flex;gap:6px;flex:0 0 auto;">'
        + btn(f.k, 'on', 'On for customers', on, adm) + btn(f.k, 'hidden', 'Hidden (not finished)', !on, adm) + '</div></div>';
    });
    h += '<div style="font-weight:800;margin:14px 0 6px;">Always on (the portal itself)</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px;">';
    C.CORE.forEach(function(c){ h += '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;background:#f9fafb;"><div style="font-weight:700;">' + esc(c.icon) + ' ' + esc(c.t) + '</div><div style="font-size:12px;color:#4b5563;">' + esc(c.d) + '</div></div>'; });
    h += '</div><p style="font-size:12px;color:#6b7280;margin:10px 0 0;">Each job can still hide a part for that job (✏️ Edit portal). Nothing here e-mails or texts a customer.</p>';
  }
  h += '</div>';
  box.innerHTML = h;
  Array.prototype.forEach.call(box.querySelectorAll('[data-ch-set]'), function(b){ b.addEventListener('click', function(){ set(box, b.getAttribute('data-ch-k'), b.getAttribute('data-ch-set')); }); });
}
function btn(k, v, label, active, adm){
  var bg = active ? (v === 'on' ? '#16a34a' : '#4b5563') : '#fff', fg = active ? '#fff' : '#1f2937';
  return '<button type="button" data-ch-k="' + esc(k) + '" data-ch-set="' + v + '"' + (adm && !active && !S.busy ? '' : ' disabled') + ' aria-pressed="' + (active ? 'true' : 'false') + '" style="padding:6px 10px;border-radius:8px;border:1px solid ' + (active ? bg : '#d1d5db') + ';background:' + bg + ';color:' + fg + ';font-weight:700;font-size:12px;cursor:' + (adm && !active ? 'pointer' : 'default') + ';">' + esc(label) + '</button>';
}
function set(box, k, v){
  if (!isAdmin() || S.busy) return;
  var o = {}; o[k] = v; S.busy = k; S.msg = ''; S.err = ''; paint(box);
  api({ action: 'settings', set: { home: o } }).then(function(r){
    S.busy = '';
    if (r.ok) { S.st = Object.assign({}, S.st || {}, r.data); var f = CH() && CH().feature(k); S.msg = (f ? f.t : k) + ': ' + (v === 'on' ? 'On for customers' : 'Hidden') + ' — saved.'; }
    else S.err = r.data.error || 'Not saved — try again.';
    paint(box);
  });
}
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'custhome', after: 'portaldef', ic: '🏠', t: 'Customer portal home', d: 'Which Home features customers see — unfinished ones stay Hidden',
    render: function(box){ S.msg = ''; paint(box); load(box); },
    count: function(){ var C = CH(); if (!C || !S.st) return 'On / Hidden'; return C.rows(S.st).filter(function(f){ return f.state === 'hidden'; }).length + ' hidden'; } });
  return true;
}
var tries = 0;
(function again(){ if (addSection() || ++tries > 40) return; ST.call(W, again, 500); })();   /* waits for the Admin page script (no cloud calls) */
})();
