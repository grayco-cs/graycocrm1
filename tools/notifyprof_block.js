<script id="gc-patch-notifyprof">
/* __GC_PATCH_NOTIFYPROF__ — 🔔 NOTIFICATIONS & APPROVALS on each employee's profile (owner 12/1: "when we give a lead to [a PM] on crm or
   grayco text send it to his phone number too … [he] gets emails from commercial leads he shouldnt get those, we should be able to edit
   on each employees profiles what notifications approvals etc that they have to do").
     • ⚙ Admin → 👤 Employees → 👁 Profile → "🔔 Notifications & approvals": per kind a TEXT and an E-MAIL switch (new leads assigned
       to me, all new leads, commercial leads / bid invitations, residential, Google LSA marking, emergencies, customer texts off / mine /
       all, sub texts, missed calls, approvals waiting, system alerts — admins only), their cell (the SAME value the 📱 Text alerts card
       uses — one row per person on the server, gc_sms_alerts), "Approvals they handle" (admins change these) and "📨 Send welcome text"
       (admins). Switches nobody chose show "default" (the role's: Project Manager = assigned to me; Estimator = + commercial bids).
     • A person sees and changes their own (GrayCo Field → ⚙ Settings → 🔔 Notifications) — not their approval duties.
     • Each switch saves ONE person's row at once (texts.js ?nprefs=1) — never a whole list, never from an older copy.
     • After an assignment, a short note when the person has no cell: "<name> has no cell number — add it in their profile to text them". */
(function(){
'use strict';
if (window.__GC_PATCH_NOTIFYPROF__) return; window.__GC_PATCH_NOTIFYPROF__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var FN = '/.netlify/functions/texts?nprefs=1';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function j(path, opts){
  return W.fetch(path, opts).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); },
    function(e){ return { error: 'Cannot reach the server (' + s(e && e.message) + ').', __status: 0 }; });
}
function css(){
  if (D.getElementById('gcnp-css')) return;
  var st = D.createElement('style'); st.id = 'gcnp-css';
  st.textContent = '.gcnp{font:13px Inter,system-ui,sans-serif;color:#1f2937;border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin-top:10px;background:#fff;max-width:100%;box-sizing:border-box}'
    + '.gcnp h4{margin:0 0 8px;font-size:14px;color:#14532d}.gcnp-mut{color:#64748b;font-size:12px}.gcnp-bad{color:#b91c1c}.gcnp-warn{color:#b45309;font-size:12px}'
    + '.gcnp table{border-collapse:collapse;width:100%;font-size:13px}.gcnp td,.gcnp th{padding:5px 6px;border-bottom:1px solid #f1f5f9;text-align:center;vertical-align:middle}'
    + '.gcnp td:first-child,.gcnp th:first-child{text-align:left}.gcnp th{font-size:11px;color:#475569;background:#f8fafc}'
    + '.gcnp input[type=checkbox]{width:18px;height:18px;cursor:pointer}.gcnp-def{font-size:10px;color:#64748b;background:#f1f5f9;border-radius:999px;padding:1px 6px;margin-left:4px}'
    + '.gcnp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}.gcnp input[type=tel]{width:150px;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px}'
    + '.gcnp button{border:0;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer;background:#e2e8f0;color:#1f2937}.gcnp button.pri{background:#16a34a;color:#fff}'
    + '.gcnp-ok{color:#15803d;font-size:12px}.gcnp-sub{font-weight:800;font-size:12px;margin:12px 0 4px;color:#334155}.gcnp-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}';
  D.head.appendChild(st);
}
function cb(key, on, dis, title){ return '<input type="checkbox" data-np="' + esc(key) + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + (title ? ' title="' + esc(title) + '"' : '') + '>'; }
function draw(box, o, opts){
  css(); opts = opts || {};
  var e = o.eff || {}, mail = e.mail || {}, ch = arr(o.chosen), ro = !o.canEdit, cell = o.cell || {};
  var dflt = function(keys){ return keys.every(function(k){ return ch.indexOf(k) < 0; }) ? '<span class="gcnp-def">default</span>' : ''; };
  var rows = arr(o.kinds).filter(function(k){ return !k.admin || o.admin; }).map(function(k){
    var t = k.choice ? '<select data-np="t:cust"' + (ro ? ' disabled' : '') + ' style="font-size:12px;padding:3px">' + [['off', 'Off'], ['mine', 'Mine'], ['all', 'All']].map(function(x){ return '<option value="' + x[0] + '"' + (e.cust === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'
      : k.text ? cb('t:' + k.text, e[k.text], ro, 'Text: ' + k.label) : '<span class="gcnp-mut">—</span>';
    var m = k.mail ? cb('m:' + k.id, mail[k.id], ro, 'E-mail: ' + k.label) : '<span class="gcnp-mut" title="No e-mail is sent for this">—</span>';
    return '<tr data-kind="' + esc(k.id) + '"><td>' + esc(k.label) + dflt(['t:' + k.text, 'm:' + k.id]) + '</td><td>' + t + '</td><td>' + m + '</td></tr>';
  }).join('');
  var src = cell.alerts ? 'saved here' : cell.crm ? 'from their CRM record' : '';
  var cellH = '<div class="gcnp-row"><b>📱 Cell for texts</b> <input type="tel" inputmode="tel" data-np-cell placeholder="10-digit cell" value="' + esc(cell.effective ? tidy(cell.effective) : '') + '"' + (ro ? ' disabled' : '') + '>'
    + (ro ? '' : '<button type="button" data-np-go="cell">Save cell</button>') + ' <span class="gcnp-mut">' + esc(src) + '</span><span data-np-msg="cell"></span></div>'
    + (cell.effective ? '' : '<div class="gcnp-warn">⚠ ' + esc(o.name) + ' has no cell number — add it here to text them (lead texts cannot reach them until then).</div>');
  var duties = arr(o.dutyList).map(function(d){ return '<label class="gcnp-row" style="margin:3px 0">' + cb('a:' + d.id, (o.duties || {})[d.id], !o.canAppr) + ' ' + esc(d.label) + (ch.indexOf('a:' + d.id) < 0 ? '<span class="gcnp-def">default</span>' : '') + '</label>'; }).join('');
  box.innerHTML = '<div class="gcnp" data-np-email="' + esc(o.email) + '">'
    + '<h4>🔔 Notifications &amp; approvals' + (opts.self ? '' : ' — ' + esc(o.name)) + '</h4>'
    + (!opts.self && o.canAppr ? '<button type="button" class="pri" data-ma-for="' + esc(o.email) + '" style="margin:0 0 8px">⚙ Edit their automations and To-Do reminders</button>' : '')   /* patch TODOEXTRAS: an admin sets everything for this person */
    + '<div class="gcnp-mut">' + esc(o.roleLabel || '') + ' · switches marked <span class="gcnp-def">default</span> follow the role; change one and it is ' + (o.self ? 'yours' : 'theirs') + '.' + (ro ? ' (view only)' : '') + '</div>'
    + cellH
    + '<label class="gcnp-row">' + cb('t:on', e.on, ro) + ' <b>Texts to this cell on</b>' + (ch.indexOf('t:on') < 0 ? '<span class="gcnp-def">default</span>' : '') + (!e.on && e.onAssigned && e.newMine ? ' <span class="gcnp-mut">— off for other alerts; leads given to them still text (role default)</span>' : '') + '</label>'
    + '<div class="gcnp-wrap"><table><thead><tr><th>Notification</th><th>📱 Text</th><th>✉️ E-mail</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<div class="gcnp-mut" style="margin-top:4px">E-mail is skipped when the same alert already went to them by text. Quiet hours, STOP and business hours still apply to texts.</div>'
    + '<div class="gcnp-sub">✅ Approvals they handle' + (o.canAppr ? '' : ' <span class="gcnp-mut">(an admin changes these)</span>') + '</div>' + duties
    + (o.canWelcome ? '<div class="gcnp-row" style="margin-top:10px"><button type="button" class="pri" data-np-go="welcome">📨 Send welcome text</button><span data-np-msg="welcome" class="gcnp-mut">One text from the GrayCo staff-alerts number to ' + esc(cell.effective ? tidy(cell.effective) : 'their cell') + '.</span></div>' : '')
    + '<div data-np-msg="save" style="min-height:16px"></div></div>';
  var msg = function(k, t, bad){ var el = box.querySelector('[data-np-msg="' + k + '"]'); if (el) { el.className = bad ? 'gcnp-bad' : 'gcnp-ok'; el.textContent = ' ' + t; } };
  var send = function(patch, k){
    msg(k || 'save', 'Saving…');
    return j(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: o.email, patch: patch }) }).then(function(r){
      if (!r || !r.ok) { msg(k || 'save', 'Not saved: ' + s(r && r.error), true); return; }
      draw(box, r, opts); msg(k || 'save', '✓ Saved');
    });
  };
  box.onchange = function(ev){
    var t = ev.target, key = t && t.getAttribute && t.getAttribute('data-np'); if (!key || ro) return;
    var kind = key.slice(0, 1), f = key.slice(2), patch = {};
    if (key === 't:on') patch.on = t.checked;
    else if (key === 't:cust') patch.cust = t.value;
    else if (kind === 't') { patch.text = {}; patch.text[f] = t.checked; }
    else if (kind === 'm') { patch.mail = {}; patch.mail[f] = t.checked; }
    else if (kind === 'a') { patch.appr = {}; patch.appr[f] = t.checked; }
    send(patch);
  };
  box.onclick = function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-np-go]'); if (!b) return;
    var go = b.getAttribute('data-np-go');
    if (go === 'cell') { var v = d10((box.querySelector('[data-np-cell]') || {}).value); if (v && v.length !== 10) { msg('cell', 'Type a 10-digit cell.', true); return; } send({ phone: v }, 'cell'); return; }
    if (go === 'welcome') {
      b.disabled = true; msg('welcome', 'Sending…');
      j(FN + '&welcome=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: o.email }) }).then(function(r){
        b.disabled = false;
        if (r && r.ok) msg('welcome', '✓ Sent to ' + s(r.to)); else msg('welcome', 'Not sent: ' + s((r && (r.why || r.error)) || 'no answer'), true);
      });
    }
  };
}
function render(box, email, opts){
  box.innerHTML = '<div class="gcnp-mut">Loading notifications…</div>';
  return j(FN + '&email=' + encodeURIComponent(s(email).toLowerCase())).then(function(o){
    if (!o || !o.ok) { box.innerHTML = '<div class="gcnp-bad" style="font-size:12px">🔔 Notifications could not be loaded (' + esc((o && o.error) || 'no answer') + ').</div>'; return o; }
    draw(box, o, opts); return o;
  });
}
/* ⚙ Admin → 👤 Employees → 👁 Profile: the section goes under the profile's info boxes (a local page watch — nothing goes to the cloud
   until a profile is open) */
var PEND = false;
function emailIn(boxEl){
  var sp = boxEl.querySelectorAll('span'); for (var i = 0; i < sp.length; i++) { if (s(sp[i].textContent) === 'Email') { var v = sp[i].nextElementSibling; var t = s(v && v.textContent).match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/); if (t) return t[0].toLowerCase(); } }   /* __GC_PATCH_FIELDSWEEP__ 8 */ /* patch FIELDSWEEP: the address only — the ✉️ e-mail button (_gcMailIco) put in the same box made it "…com✉️" ("Not an active staff member") */
  return '';
}
function scan(){
  PEND = false;
  var bs = D.querySelectorAll('b');
  for (var i = 0; i < bs.length; i++) {
    if (s(bs[i].textContent) !== '📋 Personal Info') continue;
    var info = bs[i].parentElement, grid = info && info.parentElement; if (!grid || !grid.parentNode) continue;
    var email = emailIn(info); if (!email) continue;
    var sec = grid.nextElementSibling && grid.nextElementSibling.hasAttribute('data-gc-notifprof') ? grid.nextElementSibling : null;
    if (sec && sec.getAttribute('data-email') === email) continue;
    if (!sec) { sec = D.createElement('div'); sec.setAttribute('data-gc-notifprof', '1'); grid.parentNode.insertBefore(sec, grid.nextSibling); }
    sec.setAttribute('data-email', email);
    render(sec, email, {});
  }
}
function later(){ if (PEND) return; PEND = true; ST.call(W, scan, 250); }
try { new MutationObserver(function(){ later(); }).observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch (e) {}
later();
/* after an assignment: "<name> has no cell number — add it in their profile to text them" (a note, not a popup) */
function noCellNote(r, name){
  r = r || {}; var c = r.cell || {};
  if (!(r.noCell || c.noCell)) return false;
  var who = s(r.noCellName || c.noCellName || name) || 'This person';
  try {
    var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-gc-nocell', '1');
    t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:70px;margin:0 auto;max-width:520px;z-index:100250;background:#fff7ed;color:#7c2d12;border:1px solid #fdba74;padding:10px 14px;border-radius:10px;font:600 13px Inter,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.18)';
    t.textContent = '📵 ' + who + ' has no cell number — add it in their profile to text them (⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications).';
    t.onclick = function(){ try { t.remove(); } catch (e) {} };
    D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 12000);
  } catch (e) {}
  return true;
}
W._gcNoCellNote = noCellNote;
W._gcNotifProf = { render: render, draw: draw, scan: scan };
try { console.log('[GC] 🔔 Notifications & approvals on each employee profile (patch NOTIFYPROF) — _gcNotifProf'); } catch (e) {}
})();
</script>
