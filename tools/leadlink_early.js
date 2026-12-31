/* __GC_LEADLINK__ — a lead's link in a GrayCo text opens the lead, nothing else on the way.   (patch LEADLINK)
   Owner 12/23 (recording): "I clicked the lead from the Grayco text and it went through all this to open up lead directly. I want it
   to open up directly from the text". On a phone the link showed: white, the logo, the home screen twice, the Leads list, then the lead.
   This script runs in <head>. When the address has #...lead=<id> and somebody is signed in on this phone, one quiet screen stays on top
   until the lead's own page is open under it. It asks the server once for that one lead (lead-mail?peek=, staff only, a PM only his own)
   and shows who it is with Call and Map right away. No timer calls the cloud. Never longer than 45 s; "Go to the app" closes it. */
(function(){
'use strict';
var W = window, D = document, H = D.documentElement;
if (W.__GC_LEADLINK__) return; W.__GC_LEADLINK__ = true;
try {
  var m = /[#&]lead=([^&]+)/.exec(location.hash || ''); if (!m) return;
  if (!(W._gcFieldBoot && W._gcFieldBoot.phone && W._gcFieldBoot.phone())) return;
  var id = decodeURIComponent(m[1]), au = null; try { au = JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null'); } catch (e) {}
  if (!id || !au || !au.access_token) return;   /* not signed in here: the sign-in screen, as always */
  var NST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, T0 = Date.now(), seen = false, gone = false, lead = null, none = false;
  var s = function(v){ return v == null ? '' : String(v).trim(); }, e = function(v){ return s(v).replace(/[&<>"']/g, function(c){ return '&#' + c.charCodeAt(0) + ';'; }); };
  var st = W._gcLeadLink = { id: id, why: '', ms: 0, peekMs: 0, state: function(){ return { on: !gone, id: id, why: st.why, ms: st.ms, peekMs: st.peekMs }; } };
  var css = D.createElement('style');
  css.textContent = '#gc-ll{position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111827;font:16px/1.45 Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;overflow:auto;-webkit-overflow-scrolling:touch;padding:calc(18px + env(safe-area-inset-top,0px)) 18px calc(24px + env(safe-area-inset-bottom,0px));box-sizing:border-box}' +
    '#gc-ll .w{display:flex;align-items:center;gap:10px;color:#4b5563;font-size:14px;margin-bottom:18px}#gc-ll .w i{width:18px;height:18px;border:3px solid #e5e7eb;border-top-color:#15803d;border-radius:50%;animation:gcLl .8s linear infinite;flex:none}@keyframes gcLl{to{transform:rotate(360deg)}}' +
    '#gc-ll h1{font-size:24px;line-height:1.2;margin:0 0 6px;font-weight:800}#gc-ll .s{color:#4b5563;margin:0 0 14px}#gc-ll .b{display:flex;gap:10px;margin:0 0 18px}#gc-ll .b a{flex:1;text-align:center;text-decoration:none;border:1px solid #15803d;color:#15803d;border-radius:12px;padding:13px 8px;font-weight:700;min-height:22px}#gc-ll .b a.p{background:#15803d;color:#fff}' +
    '#gc-ll .t{white-space:pre-wrap;overflow-wrap:anywhere;border-top:1px solid #e5e7eb;padding-top:14px;margin:0}#gc-ll .x{display:block;margin:28px auto 0;border:0;background:none;color:#4b5563;font:600 15px Inter,-apple-system,sans-serif;text-decoration:underline;padding:12px}';
  (D.head || H).appendChild(css);
  var box = D.createElement('div'); box.id = 'gc-ll'; box.setAttribute('data-gc-keep', '1'); box.setAttribute('data-gcnav-ignore', '1'); box.setAttribute('role', 'status');
  var draw = function(){
    var l = lead, ph = l && s(l.phone).replace(/[^\d+]/g, '');
    box.innerHTML = (none ? '<h1>This lead is not in the CRM</h1><p class="s">It may have been deleted, it may not be one of yours, or it has not come in yet.</p>' : '<div class="w"><i></i><span>Opening the lead…</span></div>') + (l ? '<h1>' + e(l.name || 'Lead') + '</h1><p class="s">' + [l.address, l.pm ? 'Assigned to ' + l.pm : '', l.source].filter(Boolean).map(e).join('<br>') + '</p>' +
      (ph || l.address ? '<div class="b">' + (ph ? '<a class="p" href="tel:' + e(ph) + '">📞 Call</a>' : '') + (l.address ? '<a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + encodeURIComponent(l.address) + '">🧭 Map</a>' : '') + '</div>' : '') + (l.said ? '<p class="t">' + e(l.said) + '</p>' : '') : '') +
      (none || Date.now() - T0 > 12000 ? '<button type="button" class="x"' + (none ? ' style="width:100%;margin:8px 0 0;background:#15803d;color:#fff;text-decoration:none;border-radius:12px;padding:15px"' : '') + '>' + (none ? 'See all leads' : 'Go to the app') + '</button>' : '');
    var x = box.querySelector('.x'); if (x) x.onclick = function(){ if (none) { try { W.sessionStorage.removeItem('gc_hot1_want'); history.replaceState(history.state, '', location.pathname + location.search + '#leads'); } catch (q) {} try { if (W._gcWantOff) W._gcWantOff(); } catch (q) {} } done('closed by hand'); };   /* patch LEADGONE: gone = nothing waits for it any more */
  };
  var done = function(why){ if (gone) return; gone = true; st.why = why; st.ms = Date.now() - T0; try { box.remove(); css.remove(); } catch (x) {} try { console.log('[GC] LEADLINK: ' + why + ' after ' + st.ms + ' ms'); } catch (x) {} };
  var wanted = function(){ try { return !!W.sessionStorage.getItem('gc_hot1_want'); } catch (x) { return false; } };
  var vis = function(el){ try { return !!(el && el.getClientRects().length); } catch (x) { return false; } };
  var late = false, clear = 0;
  var look = function(){
    if (gone) return;
    try {
      if (vis(D.getElementById('gcl-drawer'))) { clear = clear || Date.now(); if (Date.now() - clear > 350) return done('the lead is open'); }   /* one breath, so its page is drawn */
      else if (wanted()) { seen = true; clear = 0; }
      else if (seen) { clear = clear || Date.now(); if (Date.now() - clear > 1500) return done('no such lead here'); }
      if (vis(D.getElementById('gc-auth-email'))) return done('the sign-in screen');
      if (Date.now() - T0 > 45000) return done('45 s: show whatever is ready');
      if (!late && Date.now() - T0 > 12000) { late = true; draw(); }
    } catch (x) { return done('error: ' + (x && x.message || x)); }
    NST.call(W, look, 80);
  };
  draw(); H.appendChild(box); NST.call(W, look, 80);
  W.fetch('/.netlify/functions/lead-mail?peek=' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + au.access_token }, cache: 'no-store' })
    .then(function(r){ if (r.status === 404 && !gone) { none = true; draw(); } return r.json(); }).then(function(j){ if (j && j.ok && j.lead && !gone) { lead = j.lead; st.peekMs = Date.now() - T0; draw(); } }).catch(function(){});
} catch (x) { try { var b = D.getElementById('gc-ll'); if (b) b.remove(); console.warn('[GC] LEADLINK not installed:', x && x.message || x); } catch (y) {} }
})();
