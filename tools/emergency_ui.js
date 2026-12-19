/* ═══ patch PMTEXTONLY — the emergency chain on the page (__GC_PATCH_EMERGUI__), owner 12/18: "we cannot call it emergencies for no reason
   and piss my employees off … that cannot even happen one time". The chain runs on the server (netlify/functions/_lib/emergladder.js,
   every 2 minutes); only a VETTED emergency starts it: an approved TPA's own emergency field, an LSA call the screening passed (setting,
   default OFF), or a person with the Office / Admin / Mitigation Manager ROLE who taps ✅ Verified emergency and writes one line.
   This page part:
     · the lead page: "⚠ Possible emergency — verify" (keywords alone never ring anyone), ✅ Verified emergency (a one-line note, then an
       in-page "Confirm — start the chain"), what was verified / what the LSA screening heard, the chain's timeline, 🛑 Stop emergency
       (Admin), ❌ Not a real emergency (an LSA-screened chain: the people on it, or Admin), 📞 Call admin (the people on the chain);
     · Team settings → 🚨 Emergency chain: the On call toggles (Admin / Office set them), and for Admin the LSA emergency screening switch,
       the approved TPA list (name | domains | portals) and the LSA false-screen rate.
   Coordinator 12/19: the section sits at the TOP of the drawer (under "What they said") while a chain runs or the badge is on; while a
   chain runs the "Nobody has this lead yet" box is hidden (one box, not two that disagree); the phone reaches the On call toggles from
   ☰ More → 📟 On call (Admin's row, and an added row for the Office), shown on top of that sheet.
   No alert / confirm / prompt. No timers that call the cloud: the lead row is read when a lead page opens (at most once a minute per lead)
   or on a click; the Team settings block when it is drawn.
   API: window._gcEmergUi = { drawer, onCallHtml, fillOnCall, load, openOnCall, phone } */
(function(){
'use strict';
var W = window, D = document;
if (W._gcEmergUi) return;
var FN = '/.netlify/functions/bid-inbox?emerg=1';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function call(method, body, q){
  var p; try { p = F().call(W, FN + (q || ''), method === 'GET' ? { method: 'GET', cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); }, function(){ return { error: 'Could not reach the server — try again.', __status: 0 }; });
}
function crm(){ return W._crm || {}; }
function openLeadNow(){ try { var id = W._gcLeadsHub && W._gcLeadsHub.ui().open; return arr(crm().leads).filter(function(l){ return s(l.id) === s(id); })[0] || null; } catch (e) { return null; } }
function myEmail(){ try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()).toLowerCase(); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* who sets On call: Admin or the Office, by ROLE (the server checks too) */
function canOnCall(){ if (isAdmin()) return true; var e = myEmail(); return arr(crm().users).some(function(u){ return s(u.email).toLowerCase() === e && /office/i.test(s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile)); }); }
function unassigned(l){ return !!l && !s(l.pm || l.estimator || l.apm || l.pmEmail); }
var SAID = /^(gc-lead-said|gc-call-rec|gc-lsa-dispute)$/;
function onTop(v){ var ch = v && v.chain; return !!(v && ((ch && ch.running) || (!ch && (v.possible || (v.vetted && v.vetted.ok))))); }
/* the top of the drawer: first, under only the phone's ‹ Back bar and "What they said" (their own parts keep them first — never fight them) */
function lead0(k){ return SAID.test(k.id) || (k.classList && k.classList.contains('gc-pu-bar')); }
function place(d, x){
  var kids = Array.prototype.filter.call(d.children, function(k){ return k !== x; }), i = 0;
  while (i < kids.length && lead0(kids[i])) i++;
  var ref = kids[i] || null, prev = i ? kids[i - 1] : null;
  if (x.parentNode === d && x.nextElementSibling === ref && x.previousElementSibling === prev) return;
  d.insertBefore(x, ref);
}
/* a running chain: hide the "Nobody has this lead yet" box (tools/leadqueue_ui.js #gclq-sec); show it again otherwise */
function lqBox(d, hide){
  var q = d.querySelector('#gclq-sec'); if (!q) return;
  if (hide) { if (q.style.display !== 'none') { q.style.display = 'none'; q.setAttribute('data-gcem-hid', '1'); } }
  else if (q.hasAttribute('data-gcem-hid')) { q.style.display = ''; q.removeAttribute('data-gcem-hid'); }
}
/* a real checkbox everywhere — the phone sheets restyle inputs as text boxes (appearance:none, width 0) */
var CHK = ' style="-webkit-appearance:checkbox;appearance:auto;display:inline-block;flex:0 0 auto;width:22px;min-width:22px;height:22px;margin:0;padding:0;opacity:1;position:static"';
var BTN = 'min-height:38px;padding:6px 12px;border-radius:8px;border:1px solid #c9c4e6;background:#fff;font:700 13px Arial,sans-serif;cursor:pointer';
var RED = 'min-height:38px;padding:6px 12px;border-radius:8px;border:1px solid #b91c1c;background:#b91c1c;color:#fff;font:700 13px Arial,sans-serif;cursor:pointer';
var GRN = 'min-height:38px;padding:6px 12px;border-radius:8px;border:1px solid #16a34a;background:#16a34a;color:#fff;font:700 13px Arial,sans-serif;cursor:pointer';

/* ── the lead page ── */
var C = {};   /* lead id → { at, v } */
function load(id, force){
  var c = C[id]; if (!force && c && (Date.now() - c.at < 60e3 || c.busy)) return Promise.resolve(c.v);
  C[id] = { at: Date.now(), v: c ? c.v : null, busy: true };
  return call('GET', null, '&id=' + encodeURIComponent(id)).then(function(v){ C[id] = { at: Date.now(), v: v }; return v; });
}
function shown(v){ return !!(v && v.ok && (v.possible || (v.vetted && v.vetted.ok) || v.chain || v.verified)); }
function render(sec, v, ui){
  ui = ui || {};
  var ch = v.chain, run = !!(ch && ch.running), h = '';
  sec.setAttribute('data-run', run ? '1' : ''); sec.setAttribute('data-top', onTop(v) ? '1' : '');
  if (ch) h += '<div style="font-weight:700;margin-bottom:4px">🚨 Emergency chain ' + (run ? '— running' : '— ended' + (ch.endWhy ? ' (' + esc(ch.endWhy) + ')' : '')) + '</div><div style="white-space:pre-wrap;color:#334155;font-size:12px;margin-bottom:6px">' + esc(ch.timeline) + '</div>';
  else if (v.vetted && v.vetted.ok) h += '<div style="font-weight:700;margin-bottom:4px">🚨 Vetted emergency — the chain starts within 2 minutes</div>';
  else if (v.possible) h += '<div style="font-weight:700;color:#92400e;margin-bottom:4px">⚠ Possible emergency — verify</div><div style="font-size:12px;color:#55626F;margin-bottom:6px">Words like "emergency" never ring anyone. Call the customer; if it is real, verify it here.</div>';
  if (run && unassigned(openLeadNow())) h += '<div style="font-size:12px;margin-bottom:6px">👤 Nobody is assigned yet — the chain is reaching the people on duty now. Assign it once someone answers.</div>';
  if (v.verified) h += '<div style="font-size:12px;margin-bottom:6px">✅ Verified by ' + esc(v.verified.name) + ' (' + esc(v.verified.role) + '): ' + esc(v.verified.note) + '</div>';
  if (v.screen && v.screen.reason) h += '<div style="font-size:12px;margin-bottom:6px">LSA screening: ' + (v.screen.emergency && v.screen.confidence === 'high' && v.screen.afterHours ? 'screened as emergency' : 'not an emergency') + ' — ' + esc(v.screen.reason) + (v.screen.quote ? ' · “' + esc(v.screen.quote) + '”' : '') + '</div>';
  var b = [];
  if (v.canVerify && !v.verified && !ch) {
    if (ui.verify) b.push('<input data-gcem-note maxlength="200" placeholder="What you confirmed (e.g. active water, spoke to homeowner)" style="flex:1 1 260px;min-height:38px;border:1px solid #c9c4e6;border-radius:8px;padding:0 8px">'
      + '<button type="button" data-gcem="verify-go" style="' + RED + '">Confirm — start the chain</button><button type="button" data-gcem="cancel" style="' + BTN + '">Cancel</button>');
    else b.push('<button type="button" data-gcem="verify" style="' + BTN + '">✅ Verified emergency</button>');
  }
  if (run && ch.onIt) b.push('<button type="button" data-gcem="calladmin" style="' + BTN + '">📞 Call admin</button>');
  if (run && ch.how === 'lsa' && (ch.onIt || v.canStop)) b.push(ui.notreal ? '<button type="button" data-gcem="notreal-go" style="' + RED + '">Yes — not a real emergency</button><button type="button" data-gcem="cancel" style="' + BTN + '">Cancel</button>' : '<button type="button" data-gcem="notreal" style="' + BTN + '">❌ Not a real emergency</button>');
  if (run && v.canStop) b.push(ui.stop ? '<button type="button" data-gcem="stop-go" style="' + RED + '">Yes — stop it now</button><button type="button" data-gcem="cancel" style="' + BTN + '">Cancel</button>' : '<button type="button" data-gcem="stop" style="' + BTN + '">🛑 Stop emergency</button>');
  if (b.length) h += '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + b.join('') + '</div>';
  h += '<div data-gcem-say style="margin-top:6px;font-size:12px;color:#55626F">' + esc(ui.say || '') + '</div>';
  sec.innerHTML = h;
}
function drawer(){
  var d = D.getElementById('gcl-drawer'); if (!d) return;
  var l = openLeadNow(), sec = d.querySelector('#gcem-sec');
  if (!l) { if (sec) sec.remove(); lqBox(d, false); return; }
  var id = s(l.inboxId) || s(l.id);
  if (sec && sec.getAttribute('data-lead') === id) { if (sec.getAttribute('data-top') === '1') place(d, sec); lqBox(d, sec.getAttribute('data-run') === '1'); return; }
  if (sec) sec.remove();
  lqBox(d, false);
  load(id).then(function(v){
    var d2 = D.getElementById('gcl-drawer'), l2 = openLeadNow(); if (!d2 || !l2 || (s(l2.inboxId) || s(l2.id)) !== id || !shown(v)) return;
    var x = d2.querySelector('#gcem-sec'); if (x) return;
    x = D.createElement('section'); x.id = 'gcem-sec'; x.setAttribute('data-gc-keep', '1'); x.setAttribute('data-lead', id);
    x.style.cssText = 'padding:8px 10px;margin:0 0 8px;border:1px solid #fecaca;border-radius:10px;background:#fef2f2;font:13px Arial,sans-serif';
    var hd = d2.firstElementChild; d2.insertBefore(x, hd ? hd.nextSibling : null); x.addEventListener('click', onDrawer);
    render(x, v);
    if (x.getAttribute('data-top') === '1') place(d2, x); lqBox(d2, x.getAttribute('data-run') === '1');
  });
}
function onDrawer(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-gcem]') : null; if (!t) return;
  var sec = t.closest('#gcem-sec'), id = sec.getAttribute('data-lead'), v = (C[id] || {}).v || {}, op = t.getAttribute('data-gcem');
  if (op === 'verify') return render(sec, v, { verify: true });
  if (op === 'stop') return render(sec, v, { stop: true });
  if (op === 'notreal') return render(sec, v, { notreal: true });
  if (op === 'cancel') return render(sec, v);
  var body = { op: op.replace(/-go$/, ''), id: id };
  if (op === 'verify-go') { var n = sec.querySelector('[data-gcem-note]'); body.note = s(n && n.value); if (body.note.length < 3) { var sy = sec.querySelector('[data-gcem-say]'); if (sy) { sy.textContent = 'Write one line on what you confirmed with the customer.'; sy.style.color = '#b91c1c'; } return; } }
  t.disabled = true;
  call('POST', body).then(function(r){
    if (op === 'calladmin' && r.tel) { try { W.location.href = r.tel; } catch (e) {} }
    var msg = r.error ? r.error : op === 'verify-go' ? (r.started ? 'Verified — the chain started.' : 'Verified — the chain starts within 2 minutes.') : op === 'stop-go' ? 'Stopped.' : op === 'notreal-go' ? 'Marked not a real emergency — the chain stopped.' : op === 'calladmin' ? (r.tel ? 'Calling the owner — Admin was texted.' : 'The owners were texted.') : 'Done.';
    return load(id, true).then(function(v2){ render(sec, v2 && v2.ok ? v2 : v, { say: msg }); var sy = sec.querySelector('[data-gcem-say]'); if (sy && r.error) sy.style.color = '#b91c1c';
      var d3 = sec.parentNode; if (d3) lqBox(d3, sec.getAttribute('data-run') === '1'); });
  });
}

/* ── Team settings → 🚨 Emergency chain ── */
function onCallHtml(){ return '<div data-gcem-oncall style="margin:10px 0;padding:10px;border:1px solid #fecaca;border-radius:10px;background:#fff"><b>🚨 Emergency chain</b> <span style="color:#55626F;font-size:12px">loading…</span></div>'; }
function tpaText(l){ return arr(l).map(function(t){ return [s(t.name), [].concat(t.domains || []).join(', '), [].concat(t.portals || []).join(', ')].join(' | '); }).join('\n'); }
function tpaParse(txt){ return s(txt).split(/\n+/).map(function(line){ var p = line.split('|'); return { name: s(p[0]), domains: s(p[1]).split(/[,\s]+/).filter(Boolean), portals: s(p[2]).split(/[,\s]+/).filter(Boolean) }; }).filter(function(t){ return t.name && (t.domains.length || t.portals.length); }); }
function fillOnCall(box){
  box.setAttribute('data-gcem-done', '1');
  call('GET', null, '&oncall=1').then(function(v){
    if (!v || !v.ok) { box.innerHTML = '<b>🚨 Emergency chain</b> <span style="color:#b91c1c;font-size:12px">' + esc((v && v.error) || 'Could not load.') + '</span>'; return; }
    var dis = v.canEdit ? '' : ' disabled', h = '<b>🚨 Emergency chain</b><div style="font-size:12px;color:#55626F;margin:4px 0 8px">One chain for vetted emergencies, day and night: Mitigation Manager → Lead Insurance PM → Foreman → Admin, then the final round to everyone who did not answer + the people on call. ' + (v.canEdit ? 'Tick who is on call.' : 'Admin or the Office sets who is on call.') + '</div>';
    h += '<div style="display:flex;flex-wrap:wrap;gap:6px 14px">' + arr(v.people).map(function(p){ return '<label style="display:flex;gap:6px;align-items:center;min-height:32px"><input type="checkbox"' + CHK + ' data-gcem-oc="' + esc(p.email) + '"' + (p.on ? ' checked' : '') + dis + '> ' + esc(p.name) + (p.role ? ' <span style="color:#55626F;font-size:12px">' + esc(p.role) + '</span>' : '') + '</label>'; }).join('') + '</div>';
    if (v.admin && v.cfg) {
      var st = v.stats || {};
      h += '<div style="margin-top:10px;border-top:1px solid #eee;padding-top:8px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox"' + CHK + ' data-gcem-lsa' + (v.cfg.lsaScreen ? ' checked' : '') + '> <b>LSA emergency screening</b></label>'
        + '<div style="font-size:12px;color:#55626F">Off: an LSA call never starts the chain. On: after hours only (7 PM–7 AM, weekends), a call the screening is sure is active damage happening now. False screens so far: ' + (st.screened ? (st.false || 0) + ' of ' + st.screened + ' (' + st.rate + '%)' : 'none screened yet') + '.</div>'
        + '<div style="margin-top:8px"><b>Approved TPAs</b> <span style="font-size:12px;color:#55626F">one per line: name | e-mail domains | portals — only these can start the chain, and only with their own emergency field</span></div>'
        + '<textarea data-gcem-tpas rows="4" style="width:100%;box-sizing:border-box;border:1px solid #c9c4e6;border-radius:8px;padding:6px;font:12px monospace">' + esc(tpaText(v.cfg.tpas)) + '</textarea>'
        + '<button type="button" data-gcem-save style="' + GRN + ';margin-top:6px">Save emergency settings</button></div>';
    }
    h += '<div data-gcem-osay style="margin-top:6px;font-size:12px;color:#55626F"></div>';
    box.innerHTML = h;
    var say = function(m, bad){ var x = box.querySelector('[data-gcem-osay]'); if (x) { x.textContent = m; x.style.color = bad ? '#b91c1c' : '#166534'; } };
    box.addEventListener('change', function(ev){ var c = ev.target; if (!c || !c.hasAttribute('data-gcem-oc')) return; c.disabled = true;
      call('POST', { op: 'oncall', email: c.getAttribute('data-gcem-oc'), on: !!c.checked }).then(function(r){ c.disabled = false; if (r.error) { c.checked = !c.checked; say(r.error, true); } else say('Saved — ' + (r.on ? 'on call' : 'off call') + '.'); }); });
    box.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcem-save]') : null; if (!b) return; b.disabled = true;
      var lsa = box.querySelector('[data-gcem-lsa]'), tp = box.querySelector('[data-gcem-tpas]');
      call('POST', { op: 'cfg', lsaScreen: !!(lsa && lsa.checked), tpas: tpaParse(tp && tp.value) }).then(function(r){ b.disabled = false; if (r.error) say(r.error, true); else { if (tp && r.cfg) tp.value = tpaText(r.cfg.tpas); say('Saved.'); } }); });
  });
}

/* ── the phone: ☰ More → 📟 On call ──
   Admin's ☰ More already has 📟 On call (the weekly rotation sheet, W._gcX10.oncall): the 🚨 Emergency chain toggles go on top of it.
   The Office's ☰ More gets the same row (by role). No X10 sheet on this page → a sheet of our own. */
function fillAll(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gcem-oncall]:not([data-gcem-done])'), fillOnCall); }
/* the rotation sheet opens → our block goes in at once (not only on the next page change) */
function wrapX10(){
  var X = W._gcX10; if (!X || typeof X.oncall !== 'function' || X.oncall.__gcem) return;
  var o = X.oncall; X.oncall = function(){ var r = o.apply(this, arguments); try { phone(); fillAll(); } catch (e) {} return r; }; X.oncall.__gcem = true;
}
function openOnCall(){
  wrapX10();
  if (W._gcX10 && typeof W._gcX10.oncall === 'function') { try { W._gcX10.oncall(); return; } catch (e) {} }
  var ov = D.createElement('div'); ov.setAttribute('data-gcem-sheet', '1'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'On call');
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto';
  ov.innerHTML = '<div style="background:#fff;width:100%;max-width:640px;min-height:100%;box-sizing:border-box;padding:12px 16px;font:14px Arial,sans-serif"><button type="button" data-gcem-close style="' + BTN + '">‹ Back</button>' + onCallHtml() + '</div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-gcem-close]'))) ov.remove(); });
  D.body.appendChild(ov); fillAll();
}
function phone(){
  wrapX10();
  /* the rotation sheet: our block on top (its own paint only redraws its body) */
  Array.prototype.forEach.call(D.querySelectorAll('.gcx10-ov'), function(ov){
    if (!/^📟 On call/.test(s(ov.getAttribute('aria-label'))) || ov.querySelector('[data-gcem-oncall]')) return;
    var body = ov.querySelector('.gcx10-body'); if (!body) return;
    var w = D.createElement('div'); w.innerHTML = onCallHtml(); body.parentNode.insertBefore(w.firstChild, body);
  });
  /* the Office's ☰ More: a 📟 On call row */
  Array.prototype.forEach.call(D.querySelectorAll('.gc-fh-sheet'), function(o){
    var h3 = o.querySelector('h3'); if (!h3 || !/☰\s*More/.test(h3.textContent || '') || o.querySelector('[data-ra-a="oncall"], [data-gcem-more]') || !canOnCall()) return;
    var pk = o.querySelector('.pick'); if (!pk) return;
    var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-fm-r'; b.setAttribute('data-gcem-more', '1');
    b.innerHTML = '<span class="e">📟</span><span class="l">On call<small>Who is on call for emergencies</small></span>';
    b.onclick = function(){ o.remove(); openOnCall(); };
    var at = pk.querySelector('[data-ra-a="calllead"]') || pk.querySelector('[data-ra-a="leads"]');   /* in the Office group, where it is seen */
    if (at && at.parentNode) at.parentNode.insertBefore(b, at.nextSibling); else pk.appendChild(b);
  });
}

/* ── wiring ── */
/* the browser's own page watcher (as FIELDSIMPLE2 does): the page's watcher governors hold callbacks back while someone is "busy" (on the
   phone, for many seconds) — the emergency box, its place at the top and the On call rows must be there the moment the screen opens.
   The callback is light (a few look-ups) and coalesced to one run per burst. */
var NMO = (function(){ try { var g = new W.MutationObserver(function(){}), n = g._n || g, K = n.constructor; while (K && Object.getPrototypeOf(K) && Object.getPrototypeOf(K) !== Function.prototype) K = Object.getPrototypeOf(K); try { if (g.disconnect) g.disconnect(); } catch (e) {} return typeof K === 'function' && K.prototype && K.prototype.observe ? K : W.MutationObserver; } catch (e) { return W.MutationObserver; } })();
var mo = new NMO(function(){ if (mo._q) return; mo._q = true; Promise.resolve().then(function(){ mo._q = false; try { drawer(); } catch (e) {} try { phone(); fillAll(); } catch (e) {} }); });
function start(){ try { mo.observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {} wrapX10(); }   /* the whole document: a page part may swap <body> */
start(); if (!W._gcX10) D.addEventListener('DOMContentLoaded', wrapX10);
W._gcOnCallHtml = onCallHtml;
W._gcEmergUi = { drawer: drawer, onCallHtml: onCallHtml, fillOnCall: fillOnCall, load: load, openOnCall: openOnCall, phone: phone };
try { console.log('[GC] 🚨 Emergency chain (patch PMTEXTONLY): window._gcEmergUi'); } catch (e) {}
})();
