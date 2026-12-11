<script id="gc-patch-welcomeprofile">
/* __GC_PATCH_WELCOMEPROFILE__ — 📱 SEND WELCOME TEXT + the new-hire profile chip (owner 12/10: "When you send your first Welcome to
   GrayCo text to a new hire, have them fill out info about their profile." / "Can I send the text and the new hire gets the new text?")
   tools/patch_WELCOMEPROFILE.py · tools/welcomeprofile_block.js (this text, word for word).
     • ⚙ Admin → 👤 Employees, each person's row (and their 👁 Profile → 🔔 card): "📱 Send welcome text" — admins and the office only
       (by role). It opens an inline preview of the EXACT text (with the "Finish your profile (2 min)" link while 👋 New-hire welcome
       link is on), then "Send now" — one text through the existing welcome path (texts.js ?nprefs=1&welcome=1 → smsalert.welcome).
       Staff quiet hours (an employee 6 PM → 7 AM): the button reads "Send at 7 AM" and the text is held until then.
       After the first send it reads "↻ Resend": a fresh link, the old one stops. No cell on file → disabled, "add a cell first".
     • The row shows "✅ Profile done" or "⏳ Waiting on profile" (people-list fields wpDoneAt / wpSentAt, written by the server).
   No dialogs, no timers, no network call until a button is pressed. Console: __gcWelcomeUI */
(function(){
'use strict';
if (window.__GC_PATCH_WELCOMEPROFILE__) return; window.__GC_PATCH_WELCOMEPROFILE__ = true;
var W = window, D = document;
var FN = '/.netlify/functions/texts?nprefs=1&welcome=1';
var ST = W.__gcWelcomeUI = { previews: 0, sends: 0 };
var SENT = {};   /* sent from this screen (until the people list catches up) */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* by role, never by name: an admin, or the office */
function canSend(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; }
}
function cellOf(u){ try { if (typeof W._gcStaffPhone === 'function') return s(W._gcStaffPhone(u)); } catch (e) {} return s(u && (u.phone || u.cell || u.mobile)); }
function staffMail(e){ return /@(in\.)?grayco-cs\.com$/.test(low(e)); }
function target(u){ return staffMail(u && u.email) ? { email: low(u.email) } : { id: s(u && u.id) }; }
function isOwnerRec(u){ return /^admin$/i.test(s(u && u.role)) || low(u && u.payType) === 'owner'; }
function css(){
  if (D.getElementById('gcwp-css')) return;
  var st = D.createElement('style'); st.id = 'gcwp-css';
  st.textContent = '.gcwp{position:relative;display:inline-block;margin-left:6px;font:12px Inter,system-ui,sans-serif;vertical-align:middle}'
    + '.gcwp-chip{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;margin-left:6px;white-space:nowrap;vertical-align:middle}'
    + '.gcwp-chip.done{background:#dcfce7;color:#166534}.gcwp-chip.wait{background:#fef3c7;color:#92400e}'
    + '.gcwp-b{border:1px solid #16a34a;background:#f0fdf4;color:#166534;border-radius:6px;padding:2px 8px;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}'
    + '.gcwp-b[disabled]{border-color:#cbd5e1;background:#f8fafc;color:#94a3b8;cursor:not-allowed}'
    + '.gcwp-p{position:absolute;z-index:60;top:calc(100% + 6px);left:0;width:330px;max-width:86vw;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.18);padding:12px;white-space:normal;text-align:left;color:#1f2937}'
    + '.gcwp-p.fx{position:fixed;z-index:10050;overflow:auto;-webkit-overflow-scrolling:touch}.gcwp-p.inl{position:static;margin-top:8px;box-shadow:none;width:auto;max-width:420px}'
    + '.gcwp-h{font-weight:800;font-size:13px;margin-bottom:6px;color:#14532d}.gcwp-to{font-size:11px;color:#64748b;margin-bottom:8px}'
    + '.gcwp-phone{background:#f1f5f9;border-radius:16px;padding:12px 10px}.gcwp-bub{background:#e5e7eb;color:#111827;border-radius:16px 16px 16px 4px;padding:9px 12px;font-size:13px;line-height:1.35;word-break:break-word}'
    + '.gcwp-bub a{color:#2563eb}.gcwp-note{font-size:11px;color:#64748b;margin-top:6px}.gcwp-q{font-size:11px;color:#b45309;margin-top:6px;font-weight:600}'
    + '.gcwp-row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.gcwp-row button{border:0;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:12px}'
    + '.gcwp-go{background:#16a34a;color:#fff}.gcwp-x{background:#e2e8f0;color:#1f2937}.gcwp-ok{color:#15803d;font-size:12px;margin-top:8px;font-weight:600}.gcwp-bad{color:#b91c1c;font-size:12px;margin-top:8px}';
  D.head.appendChild(st);
}
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); },
    function(e){ return { error: 'Cannot reach the server (' + s(e && e.message) + ').' }; });
}
function linkify(t){ return esc(t).replace(/(https?:\/\/[^\s<]+?)(\.?)(?=\s|$)/g, function(m, a, dot){ return '<a href="' + a + '" target="_blank" rel="noopener">' + a + '</a>' + dot; }); }
/* the preview → Send now / Send at 7 AM. p = { u, inline } ; box = where the panel goes */
/*WPFIX*/function wpPlace(pan, a){
  try { var r = a.getBoundingClientRect(), vh = W.innerHeight || 700, vw = W.innerWidth || 400, w = Math.min(330, vw - 24);
    pan.style.width = w + 'px'; pan.style.left = Math.max(12, Math.min(r.left, vw - w - 12)) + 'px';
    if (vh - r.bottom - 18 >= 320 || vh - r.bottom >= r.top) { pan.style.top = (r.bottom + 6) + 'px'; pan.style.bottom = 'auto'; pan.style.maxHeight = Math.max(200, vh - r.bottom - 18) + 'px'; }
    else { pan.style.bottom = (vh - r.top + 6) + 'px'; pan.style.top = 'auto'; pan.style.maxHeight = Math.max(200, r.top - 18) + 'px'; }
  } catch (e) {}
}
function preview(box, p, btn){
  css(); var old = box.querySelector('.gcwp-p') || (box.__gcwpPan && box.__gcwpPan.isConnected ? box.__gcwpPan : null); if (old) { old.remove(); box.__gcwpPan = null; return; }
  var pan = D.createElement('div'); pan.className = 'gcwp-p' + (p.inline ? ' inl' : ''); pan.setAttribute('data-gcwp-panel', '1');
  pan.innerHTML = '<div class="gcwp-h">📱 Welcome text — preview</div><div class="gcwp-note">Loading…</div>';
  pan.addEventListener('click', function(ev){ ev.stopPropagation(); });
  if (p.inline) box.appendChild(pan);
  else { pan.className += ' fx'; D.body.appendChild(pan); box.__gcwpPan = pan; wpPlace(pan, btn || box);
    var off = function(ev){ if (!pan.isConnected) { D.removeEventListener('pointerdown', off, true); return; }
      if (pan.contains(ev.target) || (btn && btn.contains(ev.target))) return; pan.remove(); D.removeEventListener('pointerdown', off, true); };
    D.addEventListener('pointerdown', off, true); }
  ST.previews++;
  /*WPNOW*/{ pan.innerHTML = '<div class="gcwp-h">📱 Welcome text</div><div class="gcwp-note" data-gcwp-msg>Sending to ' + esc(p.u.name || 'them') + '…</div><div class="gcwp-row"><button type="button" class="gcwp-x">Close</button></div>';
    pan.querySelector('.gcwp-x').onclick = function(){ pan.remove(); }; var m0 = pan.querySelector('[data-gcwp-msg]');
    post(target(p.u)).then(function(x){
      if (x && x.ok) { ST.sends++; SENT[s(p.u.id)] = true; m0.className = 'gcwp-ok'; m0.textContent = x.held ? '✓ Held — it goes to ' + s(x.to) + ' at 7 AM.' : '✓ Sent to ' + s(x.to) + '.';
        if (p.host) paintHost(p.host, Object.assign({}, p.u, { wpSentAt: p.u.wpSentAt || new Date().toISOString() }));
        else if (btn) { btn.textContent = '↻ Resend'; btn.setAttribute('data-gcwp-state', 'sent'); } }
      else { m0.className = 'gcwp-bad'; m0.textContent = 'Not sent: ' + s((x && (x.why || x.error)) || 'no answer'); }
    }); return; }
  post(Object.assign({ preview: true }, target(p.u))).then(function(r){
    if (!r || !r.ok) { pan.innerHTML = '<div class="gcwp-h">📱 Welcome text</div><div class="gcwp-bad">' + esc((r && (r.why || r.error)) || 'No answer.') + '</div><div class="gcwp-row"><button type="button" class="gcwp-x">Close</button></div>'; pan.querySelector('.gcwp-x').onclick = function(){ pan.remove(); }; return; }
    var resend = !!(r.sentAt || SENT[s(p.u.id)] || p.u.wpSentAt);
    pan.innerHTML = '<div class="gcwp-h">📱 ' + (resend ? '↻ Resend welcome text' : 'Send welcome text') + '</div>'
      + '<div class="gcwp-to">To ' + esc(p.u.name || 'this person') + ' · ' + esc(r.to) + ' · from the GrayCo staff-alerts number</div>'
      + '<div class="gcwp-phone"><div class="gcwp-bub" data-gcwp-text>' + linkify(r.text) + '</div></div>'
      + (r.link ? '<div class="gcwp-note">The link is for ' + esc(s(p.u.name).split(/\s+/)[0] || 'them') + ' only, works once, and runs out in 7 days.' + (resend ? ' Sending again makes a new link — the old one stops working.' : '') + '</div>' : '<div class="gcwp-note">👋 New-hire welcome link is off (⚙ Admin → Automations) — the text goes without the profile link.</div>')
      + (r.quiet ? '<div class="gcwp-q">🌙 Quiet hours for staff (6 PM – 7 AM): it will go at 7 AM.</div>' : '')
      + '<div class="gcwp-row"><button type="button" class="gcwp-go" data-gcwp-go>' + (r.quiet ? '🌙 Send at 7 AM' : 'Send now') + '</button><button type="button" class="gcwp-x">Cancel</button></div><div data-gcwp-msg></div>';
    pan.querySelector('.gcwp-x').onclick = function(){ pan.remove(); };
    var go = pan.querySelector('[data-gcwp-go]');
    go.onclick = function(){
      go.disabled = true; var m = pan.querySelector('[data-gcwp-msg]'); m.className = 'gcwp-note'; m.textContent = 'Sending…';
      post(target(p.u)).then(function(x){
        if (x && x.ok) {
          ST.sends++; SENT[s(p.u.id)] = true; m.className = 'gcwp-ok'; m.textContent = x.held ? '✓ Held — it goes to ' + s(x.to) + ' at 7 AM.' : '✓ Sent to ' + s(x.to) + '.';
          go.remove(); pan.querySelector('.gcwp-x').textContent = 'Close';
          if (p.host) paintHost(p.host, Object.assign({}, p.u, { wpSentAt: p.u.wpSentAt || new Date().toISOString() }));
          else if (btn) { btn.textContent = '↻ Resend'; btn.setAttribute('data-gcwp-state', 'sent'); }
        } else { go.disabled = false; m.className = 'gcwp-bad'; m.textContent = 'Not sent: ' + s((x && (x.why || x.error)) || 'no answer'); }
      });
    };
  });
}
/* the row: chip + the button, in a host React leaves alone (it has no children of its own); repainted on every render of the row */
function chipHtml(u){
  if (u.wpDoneAt) return '<span class="gcwp-chip done" data-gcwp-chip="done" title="Finished their GrayCo profile">✅ Profile done</span>';
  if (u.wpSentAt || SENT[s(u.id)]) return '<span class="gcwp-chip wait" data-gcwp-chip="wait" title="Welcome text sent — profile not finished yet">⏳ Waiting on profile</span>';
  return '';
}
function paintHost(host, u){
  css();
  var sent = !!(u.wpSentAt || SENT[s(u.id)]), cell = cellOf(u), sig = [sent, !!cell, !!u.wpDoneAt].join('|');
  if (host.getAttribute('data-sig') === sig && host.firstChild) return;
  host.setAttribute('data-sig', sig);
  var cb = host.querySelector('[data-gcwp-chipbox]'), bb = host.querySelector('[data-gcwp-btnbox]');
  if (!cb) { host.innerHTML = '<span data-gcwp-chipbox></span> <span data-gcwp-btnbox></span>'; cb = host.querySelector('[data-gcwp-chipbox]'); bb = host.querySelector('[data-gcwp-btnbox]'); }
  cb.innerHTML = chipHtml(u);
  bb.innerHTML = cell
    ? '<button type="button" class="gcwp-b" data-gcwp-send="' + esc(u.id) + '"' + (sent ? ' data-gcwp-state="sent"' : '') + '>' + (sent ? '↻ Resend' : '📱 Send welcome text') + '</button>'
    : '<button type="button" class="gcwp-b" disabled title="Add a cell number first (✏️ EDIT → Phone)">📱 Send welcome text — add a cell first</button>';
  var b = bb.querySelector('[data-gcwp-send]');
  if (b) b.onclick = function(ev){ ev.stopPropagation(); ev.preventDefault(); var cur = ((W._crm && W._crm.users) || []).filter(function(x){ return x && s(x.id) === s(u.id); })[0] || u; preview(host, { u: cur, host: host }, b); };
}
var prev = W._gcCoUserChips;
W._gcCoUserChips = function(u, e){
  var a = null; try { a = typeof prev === 'function' ? prev(u, e) : null; } catch (er) { a = null; }
  try {
    if (!u || !e || !e.jsx || !canSend() || u.active === false || isOwnerRec(u)) return a;
    css();
    var host = e.jsx('span', { className: 'gcwp', 'data-gcwp-row': s(u.id), ref: function(el){ if (el) paintHost(el, u); } }, 'wph');
    return e.jsxs('span', { children: [a, host] });
  } catch (er) { return a; }
};
/* 👁 Profile → 🔔 card: the same preview, inline under its button (NOTIFYPROF's 📨 button calls this) */
W._gcWelcomeUI = { inline: function(row, o){ if (!canSend()) return; var u = ((W._crm && W._crm.users) || []).filter(function(x){ return x && low(x.email) === low(o.email); })[0] || { email: o.email, name: o.name, id: '' }; preview(row, { u: u, inline: true }, null); }, canSend: canSend };
try { console.log('[GC] 📱 Send welcome text + new-hire profile chips (patch WELCOMEPROFILE)'); } catch (e) {}
})();
</script>
