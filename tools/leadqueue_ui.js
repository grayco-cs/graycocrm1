/* ═══ patch LEADQUEUE (__GC_PATCH_LEADQUEUE__) — owner 12/16: "we cant miss leads … unassigned leads stay in que for anyone, tell the pms
   there is a lead unclaimed if you are interested and show the lead". The rules and the clock are on the server
   (netlify/functions/_lib/leadqueue.js, the 10-minute sweep); this page part:
     · Leads tab: "🙋 Unclaimed leads (N)" for every PM / APM / estimator ROLE, the office and admins — the list (name, area, job type,
       source, waiting since) and "🙋 Take this lead" (the server gives it to the first one; a second person is told who has it);
     · a 🔔 "A lead is unclaimed" opens it (#lq=<lead id>);
     · the lead page (admins, an open lead nobody has): "🙋 I'm qualifying this" and "👤 Send to a PM" (PM / APM / estimator roles, or
       "Office to assign") — stops the ladder; sent = a 📱 admin handoff (GrayCo lead) with the normal assignment notice;
     · ⚙ Admin → ⚡ Automations: the ladder's two times (admins change them).
   No alert / confirm / prompt. No timers that call the cloud: the list is read when Leads opens (at most every 5 min) or on a click.
   API: window._gcLeadQueue = { load, open, take, render, times, drawer } */
(function(){
'use strict';
var W = window, D = document;
if (W._gcLeadQueue) return;
var FN = '/.netlify/functions/bid-inbox?leadqueue=1';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(m){ try { var f = W.showToast || W._toast || W._gcToast; if (typeof f === 'function') return f(m); } catch (e) {} try { console.log('[GC] ' + m); } catch (e) {} }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function call(method, body, url){
  var p; try { p = F().call(W, url || FN, method === 'GET' ? { method: 'GET', cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); }, function(){ return { error: 'Cannot reach the server right now.', __status: 0 }; });
}
function crm(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var e = myEmail(), L = arr(crm().users).filter(function(u){ return low(u.email) === e; }), R = L.filter(function(u){ return !(s(u.id) === 'U5' && s(u.name) === 'Office'); });   /* the built-in "Office" (U5) shares the office e-mail: the real person's record wins */
  return R[0] || L[0] || null; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function kinds(u){ try { return W._gcPickRoles && u ? W._gcPickRoles.kinds(u) : {}; } catch (e) { return {}; } }
function roleText(u){ return u ? [u.role, u.title, u.profile, u.role2].map(s).join(' ') : ''; }
/* who sees the queue: PM / APM / estimator ROLE, the office, admins */
function taker(u){ var k = kinds(u); if (k && (k.pm || k.apm || k.est) && !k.office && !k.owner) return true; return !!u && !/office|reception|bookkeep|accounting|marketing/i.test(roleText(u)) && /project manager|\bpm\b|\bapm\b|assistant p|estimat/i.test(roleText(u)); }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /office/i.test(roleText(meUser())); }
/* patch PMOWNWORK (owner 12/22: "PMs get leads only from admin or office"): not a PM / APM; an estimator as before */
function canSee(){ if (isAdmin() || isOffice()) return true; var u = meUser(); return !!u && taker(u) && /estimat/i.test(roleText(u)) && !/project manager|\bpm\b|\bapm\b|assistant p/i.test(roleText(u)); }
function leadsOpen(){ return !!D.getElementById('gc-leads-hub'); }

/* ── the list ── */
var S = { at: 0, busy: false, v: null, open: false, focus: '', msg: '', bad: false };
function load(force){
  if (S.busy || (!force && S.v && Date.now() - S.at < 300000)) return Promise.resolve(S.v);
  S.busy = true;
  return call('GET').then(function(o){ S.busy = false; S.at = Date.now(); if (o && o.__status === 200 && Array.isArray(o.items)) S.v = o; else if (o && o.__status === 403) S.v = { items: [], denied: true }; draw(); return S.v; });
}
function ago(iso){ var t = Date.parse(iso || ''); if (!t) return ''; var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days'; }
function rowHtml(x, can){
  return '<div class="gclq-row" data-lq-id="' + esc(x.leadId) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid #eee' + (S.focus === x.leadId ? ';background:#fef3c7' : '') + '">'
    + '<div style="min-width:200px;flex:1"><b>' + esc(x.name) + '</b><div style="color:#55626F;font-size:12.5px">' + esc([x.area, x.job, x.source].filter(Boolean).join(' · ')) + (x.queuedAt ? ' · unclaimed ' + esc(ago(x.queuedAt)) : '') + '</div></div>'
    + (can ? '<button type="button" data-lq-take="' + esc(x.id) + '" style="min-height:40px;padding:6px 14px;border-radius:8px;border:1px solid #16a34a;background:#16a34a;color:#fff;font:700 13px Arial;cursor:pointer">🙋 Take this lead</button>' : '<span style="color:#55626F;font-size:12px">Estimators can take these; you can assign it on the lead.</span>')
    + '</div>';
}
function panelHtml(){
  var v = S.v || { items: [] }, it = arr(v.items);
  return '<div id="gclq-panel" style="margin-top:6px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#fff">'
    + '<div style="color:#55626F;font-size:12.5px;margin:2px 0 4px">A lead nobody took or assigned in time waits here for anyone. The first person to press 🙋 Take this lead gets it — it stays a 🏢 GrayCo lead.</div>'
    + (S.msg ? '<div data-lq-msg style="margin:6px 0;font-weight:700;color:' + (S.bad ? '#b91c1c' : '#166534') + '">' + esc(S.msg) + '</div>' : '')
    + (it.length ? it.map(function(x){ return rowHtml(x, !!v.canTake); }).join('') : '<div style="color:#55626F;padding:8px 0">✓ No unclaimed leads right now.</div>') + '</div>';
}
function draw(){
  var hub = D.getElementById('gc-leads-hub'), bar = D.getElementById('gclq-bar');
  if (!hub || !canSee()) { if (bar) bar.remove(); return; }
  if (!bar) { bar = D.createElement('div'); bar.id = 'gclq-bar'; bar.setAttribute('data-gc-keep', '1'); bar.style.cssText = 'margin:0 0 8px;font:13px Arial,sans-serif;color:#1b1640';
    var lo = D.getElementById('gc-lo-bar'); hub.parentNode.insertBefore(bar, lo && lo.parentNode === hub.parentNode ? lo.nextSibling : hub); bar.addEventListener('click', onClick); }
  var n = S.v ? arr(S.v.items).length : 0;
  var h = '<button type="button" data-lq-a="toggle" data-pgh="leads" style="min-height:34px;padding:4px 12px;border-radius:999px;border:1px solid ' + (n ? '#f59e0b;background:#fffbeb' : '#d6d3ea;background:#fff') + ';font:600 13px Arial;cursor:pointer">🙋 Unclaimed leads' + (S.v ? ' (' + n + ')' : '') + '</button>' + (S.open ? panelHtml() : '');
  if (bar.__h !== h) { bar.innerHTML = h; bar.__h = h; }
}
function take(id){
  S.msg = 'Taking it…'; S.bad = false; draw();
  return call('POST', { op: 'take', id: id }).then(function(o){
    if (o && o.ok) { S.msg = '✓ It’s yours — ' + s(o.lead && o.lead.name) + ' (a GrayCo lead). It shows on your Leads in a moment.'; S.bad = false; if (S.v) S.v.items = arr(S.v.items).filter(function(x){ return x.id !== id && x.leadId !== id; }); toast('🙋 Lead taken — it is yours'); }
    else { S.msg = s(o && o.error) || 'Could not take it — try again.'; S.bad = true; if (o && o.taken && S.v) S.v.items = arr(S.v.items).filter(function(x){ return x.id !== id; }); }
    draw(); return o;
  });
}
function onClick(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-lq-a],[data-lq-take]') : null; if (!t) return;
  if (t.hasAttribute('data-lq-take')) { t.disabled = true; take(t.getAttribute('data-lq-take')); return; }
  if (t.getAttribute('data-lq-a') === 'toggle') { S.open = !S.open; S.msg = ''; draw(); if (S.open) load(true); }
}
function open(id){
  S.open = true; S.focus = s(id);
  try { if (!leadsOpen() && W._setView) W._setView('leads'); } catch (e) {}
  var n = 0; (function wait(){ if (leadsOpen() || ++n > 30) { draw(); load(true).then(function(){ var r = S.focus && D.querySelector('#gclq-panel [data-lq-id="' + (W.CSS && CSS.escape ? CSS.escape(S.focus) : S.focus) + '"]'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); }); return; } setTimeout(wait, 200); })();
}
function fromHash(){ var m = /[#&]lq=([^&]+)/.exec(s(W.location.hash)); if (!m) return; var id = decodeURIComponent(m[1]); try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} open(id); }
W.addEventListener('hashchange', fromHash);

/* ── the lead page (admins): 🙋 I'm qualifying this · 👤 Send to a PM ── */
function pageTakers(){
  var l = (S.v && arr(S.v.takers).length) ? arr(S.v.takers).map(function(t){ return { name: t.name, email: t.email }; }) : arr(crm().users).filter(function(u){ return u.active !== false && s(u.name) && taker(u); }).map(function(u){ return { name: s(u.name), email: low(u.email) }; });
  return l;
}
function openLeadNow(){ try { var id = W._gcLeadsHub && W._gcLeadsHub.ui().open; return arr(crm().leads).filter(function(l){ return s(l.id) === s(id); })[0] || null; } catch (e) { return null; } }
function unassigned(l){ return l && !s(l.pm || l.estimator || l.apm) && !l.deleted && !/^(won|lost|dead|deleted|converted|declined|archived|closed|merged)$/i.test(s(l.stage || l.status)); }
function drawer(){
  var d = D.getElementById('gcl-drawer'); if (!d) return;
  var l = openLeadNow(), sec = d.querySelector('#gclq-sec');
  if (!isAdmin() || !unassigned(l)) { if (sec) sec.remove(); return; }
  var sig = s(l.id) + '|' + pageTakers().length;
  if (sec && sec.getAttribute('data-sig') === sig) return;
  if (!sec) { sec = D.createElement('section'); sec.id = 'gclq-sec'; sec.setAttribute('data-gc-keep', '1'); sec.style.cssText = 'padding:8px 10px;margin:0 0 8px;border:1px solid #fde68a;border-radius:10px;background:#fffbeb;font:13px Arial,sans-serif';
    var hd = d.firstElementChild; d.insertBefore(sec, hd ? hd.nextSibling : null); sec.addEventListener('click', onDrawer); }
  sec.setAttribute('data-sig', sig); sec.setAttribute('data-lead', s(l.id));
  sec.innerHTML = '<div style="font-weight:700;margin-bottom:6px">Nobody has this lead yet</div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
    + '<button type="button" data-lqd="work" style="min-height:38px;padding:6px 12px;border-radius:8px;border:1px solid #c9c4e6;background:#fff;font:700 13px Arial;cursor:pointer">🙋 I’m qualifying this</button>'
    + '<span>👤 Send to a PM</span><select data-lqd-to style="min-height:38px;border:1px solid #c9c4e6;border-radius:8px;max-width:100%"><option value="">— pick —</option>' + pageTakers().map(function(t){ return '<option value="' + esc(t.email) + '" data-name="' + esc(t.name) + '">' + esc(t.name) + '</option>'; }).join('') + '<option value="__office__">🏢 Office to assign</option></select>'
    + '<button type="button" data-lqd="send" style="min-height:38px;padding:6px 12px;border-radius:8px;border:1px solid #16a34a;background:#16a34a;color:#fff;font:700 13px Arial;cursor:pointer">Send</button></div><div data-lqd-say style="margin-top:6px;color:#55626F;font-size:12px">Either one stops the lead ladder (office at 2 business hours, then 🙋 Unclaimed leads).</div>';
}
function say(sec, m, bad){ var x = sec.querySelector('[data-lqd-say]'); if (x) { x.textContent = m; x.style.color = bad ? '#b91c1c' : '#166534'; } }
function markLocal(id, fn){ var H = W._gcLeadsHub; try { if (H && typeof H.patchLead === 'function') return Promise.resolve(H.patchLead(id, fn)); } catch (e) {} return Promise.resolve(false); }
function onDrawer(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-lqd]') : null; if (!b) return;
  var sec = b.closest('#gclq-sec'), id = sec.getAttribute('data-lead'), l = arr(crm().leads).filter(function(x){ return s(x.id) === id; })[0]; if (!l) return;
  var me = meUser() || {}, myName = s(me.name) || myEmail(), sid = s(l.inboxId) || id, UI = W.GCLeadOriginUI, at = new Date().toISOString();
  if (b.getAttribute('data-lqd') === 'work') {
    b.disabled = true; say(sec, 'Saving…');
    call('POST', { op: 'work', id: sid });
    markLocal(id, function(x){ x.lqWorking = { name: myName, email: myEmail(), at: at }; x.trail = arr(x.trail).concat([{ k: 'note', at: at, by: myName, text: '🙋 ' + myName + ' is qualifying this lead (admin)', ref: 'lqwork:' + at }]); });
    (UI && UI.assign ? UI.assign(id, myName) : Promise.resolve(true)).then(function(){ say(sec, '🙋 It’s yours — the ladder stopped.'); toast('🙋 You are qualifying this lead'); });
    return;
  }
  var sel = sec.querySelector('[data-lqd-to]'), v = s(sel && sel.value); if (!v) { say(sec, 'Pick who gets it.', true); return; }
  b.disabled = true; say(sec, 'Sending…');
  if (v === '__office__') { call('POST', { op: 'office', id: sid }).then(function(o){ say(sec, o && o.ok ? '🏢 The office has it to assign (🔔 + To-Do).' : (s(o && o.error) || 'Could not send — try again.'), !(o && o.ok)); b.disabled = false; }); return; }
  var opt = sel.selectedOptions && sel.selectedOptions[0], name = s(opt && opt.getAttribute('data-name')) || v;
  call('POST', { op: 'send', id: sid, to: { name: name, email: v } });
  markLocal(id, function(x){ x.adminHandoff = { by: myName, to: name, at: at }; x.handoffBy = { name: myName, at: at, to: name }; if (!s(x.intakeChannel)) { x.intakeChannel = 'admin_handoff'; x.intakeChannelBy = myName; } });
  (UI && UI.assign ? UI.assign(id, name) : Promise.resolve(true)).then(function(){
    /* the PM is told by the normal assignment path (the Leads hub assign → ASGTEXT / the lead-handed notice) */
    say(sec, '👤 Sent to ' + name + ' — a GrayCo lead (📱 admin handoff).'); toast('👤 Sent to ' + name);
  });
}

/* ── ⚙ Admin → ⚡ Automations: the two times ── */
function times(el){
  if (!el) return;
  el.innerHTML = '<div style="font-size:12px;color:#64748b">Loading the times…</div>';
  call('POST', { op: 'leadqueue' }, '/.netlify/functions/automations').then(function(o){
    if (!o || o.__status !== 200 || !o.cfg) { el.innerHTML = '<div style="font-size:12px;color:#991b1b">Could not read the times (' + esc((o && o.error) || (o && o.__status)) + ').</div>'; return; }
    var adm = isAdmin() && o.admin !== false, dis = adm ? '' : ' disabled', c = o.cfg;
    el.innerHTML = '<div data-gclq-t style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px;font-size:12.5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px">'
      + '<label>To the office after <input data-gclq-f="officeH" type="number" min="0.25" max="24" step="0.25" value="' + esc(c.officeH) + '"' + dis + ' style="width:64px;min-height:30px"> business h</label>'
      + '<label>then 🙋 Unclaimed after <input data-gclq-f="queueH" type="number" min="0.25" max="40" step="0.25" value="' + esc(c.queueH) + '"' + dis + ' style="width:64px;min-height:30px"> more business h</label>'
      + '<span style="color:#64748b">(7 AM – 6 PM Central, weekdays)</span>' + (adm ? '<button type="button" data-gclq-save style="border:none;border-radius:8px;padding:6px 12px;font:700 12px Inter,sans-serif;cursor:pointer;background:#16a34a;color:#fff">Save times</button>' : '<span style="color:#64748b">Only an admin changes these.</span>') + '<span data-gclq-st></span></div>';
    var btn = el.querySelector('[data-gclq-save]'); if (!btn) return;
    btn.onclick = function(ev){ ev.preventDefault(); ev.stopPropagation(); var f = function(k){ return parseFloat(el.querySelector('[data-gclq-f="' + k + '"]').value); }, st = el.querySelector('[data-gclq-st]');
      btn.disabled = true; st.textContent = 'Saving…';
      call('POST', { op: 'leadqueue', save: { officeH: f('officeH'), queueH: f('queueH') } }, '/.netlify/functions/automations').then(function(r){ btn.disabled = false; st.textContent = r && r.__status === 200 ? '✓ Saved (' + r.cfg.officeH + ' h, then ' + r.cfg.queueH + ' h)' : 'Not saved: ' + ((r && r.error) || (r && r.__status)); st.style.color = r && r.__status === 200 ? '#166534' : '#b91c1c'; }); };
  });
}

/* ── wiring: the list is read when Leads opens; the drawer row when a lead page opens ── */
var lastLeads = false;
var mo = new MutationObserver(function(){ if (mo._q) return; mo._q = true; Promise.resolve().then(function(){ mo._q = false; try { var on = leadsOpen(); if (on && !lastLeads && canSee()) load(); lastLeads = on; if (on && !D.getElementById('gclq-bar')) draw(); drawer();
    var tm = D.querySelector('[data-gclq-times]:not([data-gclq-done])'); if (tm) { tm.setAttribute('data-gclq-done', '1'); times(tm); } } catch (e) {} }); });
function start(){ try { mo.observe(D.body, { childList: true, subtree: true }); } catch (e) {} fromHash(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcLeadQueue = { load: load, open: open, take: take, render: draw, times: times, drawer: drawer, state: function(){ return { open: S.open, n: S.v ? arr(S.v.items).length : null, canTake: !!(S.v && S.v.canTake), msg: S.msg }; } };
try { console.log('[GC] 🙋 Unclaimed leads (patch LEADQUEUE): window._gcLeadQueue'); } catch (e) {}
})();
