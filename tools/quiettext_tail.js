/* __GC_PATCH_QUIETTEXT_UI__ — 📱 STAFF TEXTS (tools/patch_QUIETTEXT.py). Owner 12/11: "We don't need to be texted job is won, we
   know. Don't over text us."
     • ⚙ Admin → Admin settings → 📱 Staff texts (Owners / admins — the server checks too: appr-away op stafftexts): every automated
       staff text, who gets it and how often, and a Text / Bell only / Off switch each (emergencies always text). Defaults: job won /
       active / no sub picked = Bell only. "💬 may be chatty" marks the kinds worth asking the owner about. Loads only when opened.
     • My 🔔 items (Bell only notices, texts held back by the daily cap) come with the 🏖 Away state call the page already makes
       (no new timer) and show as To-Do lines — one per item.
   API: window._gcStaffTexts = { open(), state(), bell() } */
(function(W){
'use strict';
if (W.__GC_PATCH_QUIETTEXT_UI__) return; W.__GC_PATCH_QUIETTEXT_UI__ = true;
var D = W.document, Q = W._gcQuietTextCore || null;
var S = { at: 0, busy: false, data: null, err: '', denied: false, msg: '', msgBad: false };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function api(body){
  return W.fetch('/.netlify/functions/appr-away', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op: 'stafftexts' }, body || {})), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}
function css(){
  if (D.getElementById('gc-qt-css')) return;
  var st = D.createElement('style'); st.id = 'gc-qt-css';
  st.textContent = '.gc-qt{font:14px Inter,Arial,sans-serif;color:#0f172a;max-width:1000px}.gc-qt p{margin:0 0 8px;color:#334155}'
    + '.gc-qt h4{margin:16px 0 6px;font-size:15px;color:#0f766e}.gc-qt table{width:100%;border-collapse:collapse;margin:0 0 6px}'
    + '.gc-qt th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:6px 8px;border-bottom:1px solid #e2e8f0}'
    + '.gc-qt td{padding:8px;border-bottom:1px solid #f1f5f9;vertical-align:top}.gc-qt td .m{font-size:12px;color:#64748b;margin-top:2px}'
    + '.gc-qt .chat{display:inline-block;margin-left:6px;font-size:11px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:6px;padding:1px 6px}'
    + '.gc-qt .seg{display:inline-flex;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;white-space:nowrap}'
    + '.gc-qt .seg label{display:flex;align-items:center;min-height:38px;padding:0 10px;cursor:pointer;font-size:13px;font-weight:600;color:#334155;border-left:1px solid #e2e8f0;background:#fff}'
    + '.gc-qt .seg label:first-child{border-left:0}.gc-qt .seg input{position:absolute;opacity:0;width:1px;height:1px}'
    + '.gc-qt .seg input:checked+span{color:#fff}.gc-qt .seg label:has(input:checked){background:#0f766e;color:#fff}'
    + '.gc-qt .seg input:focus-visible+span{outline:2px solid #0f766e;outline-offset:2px}.gc-qt .fixed{font-size:12.5px;color:#64748b}'
    + '.gc-qt .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.gc-qt .btn{min-height:42px;padding:0 16px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gc-qt .btn.sec{background:#fff;color:#0f766e}.gc-qt .msg{font-size:13px}.gc-qt .msg.bad{color:#b91c1c}.gc-qt .msg.ok{color:#15803d}.gc-qt .note{font-size:12.5px;color:#64748b}'
    + '.gc-qt .cap{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:10px 12px}'
    + '.gc-qt .cap input{min-height:38px;width:80px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px;font:14px Inter,Arial,sans-serif}'
    + '@media (max-width:640px){.gc-qt table,.gc-qt tbody,.gc-qt tr,.gc-qt td{display:block;width:100%;box-sizing:border-box}.gc-qt thead{display:none}.gc-qt tr{border-bottom:1px solid #e2e8f0;padding:6px 0}.gc-qt td{border:0;padding:3px 0}.gc-qt .seg{display:flex}.gc-qt .seg label{flex:1;justify-content:center}}';
  (D.head || D.documentElement).appendChild(st);
}
function label(m){ return Q ? Q.modeLabel(m) : m; }
function html(){
  if (S.denied) return '<div class="gc-qt"><p><b>Only an Owner or an admin can open this.</b> Ask an Owner to change staff texts.</p></div>';
  if (!S.data) return '<div class="gc-qt"><p>' + (S.err ? '<span class="msg bad">' + esc(S.err) + '</span>' : 'Loading…') + '</p></div>';
  var d = S.data, groups = [];
  arr(d.kinds).forEach(function(k){ if (groups.indexOf(k.group) < 0) groups.push(k.group); });
  var h = '<div class="gc-qt" data-qt-box="1"><p>Every automated text the CRM sends to staff. <b>📱 Text</b> = as now (phone push, else a text). '
    + '<b>🔔 Bell only</b> = only in the CRM (To-Do / 🔔), never a text. <b>Off</b> = nothing. Emergencies and call-outs always text.</p>'
    + '<p class="note">For everyone: the same text goes to one person once in 24 hours at most; quiet hours stay (employees 6 PM – 7 AM, Owners until 9 PM, weekends quiet) — held texts go at 7 AM.</p>';
  groups.forEach(function(g){
    h += '<h4>' + esc(g) + '</h4><table><thead><tr><th>Text</th><th>Who / how often</th><th>Send as</th></tr></thead><tbody>';
    arr(d.kinds).filter(function(k){ return k.group === g; }).forEach(function(k){
      h += '<tr data-qt-kind="' + esc(k.id) + '"><td><b>' + esc(k.label) + '</b>' + (k.chatty ? '<span class="chat" title="Worth asking the owner">💬 may be chatty</span>' : '') + '<div class="m">' + esc(k.when) + '</div></td>'
        + '<td>' + esc(k.who) + '<div class="m">' + esc(k.often) + '</div></td><td>';
      if (k.fixed) h += '<span class="fixed">Always a text (safety)</span>';
      else {
        h += '<div class="seg" role="radiogroup" aria-label="Send as: ' + esc(k.label) + '">';
        ['text', 'bell', 'off'].forEach(function(m){ h += '<label><input type="radio" name="qt-' + esc(k.id) + '" value="' + m + '" data-qt-mode="' + esc(k.id) + '"' + (k.mode === m ? ' checked' : '') + '><span>' + esc(label(m)) + (k.def === m ? ' ·' : '') + '</span></label>'; });
        h += '</div>';
      }
      h += '</td></tr>';
    });
    h += '</tbody></table>';
  });
  h += '<h4>Daily limit</h4><div class="cap"><label for="gc-qt-cap"><b>Automated texts per person per day, at most</b></label><input id="gc-qt-cap" type="number" min="1" max="50" step="1" value="' + esc(d.cap) + '" data-qt-cap="1">'
    + '<span class="note">Over it → the 🔔 Bell. Leads, emergencies and customer / sub conversations are not limited.</span></div>';
  var held = arr(d.heldToday);
  h += '<p class="note" style="margin-top:8px">' + (held.length ? held.length + ' text' + (held.length === 1 ? ' was' : 's were') + ' held back today (same text twice, or over the daily limit).' : 'No texts held back today.') + ' “·” marks the default.</p>';
  h += '<div class="acts"><button type="button" class="btn" data-qt-act="save">Save staff texts</button><button type="button" class="btn sec" data-qt-act="defaults">Back to the defaults</button>'
    + '<span class="msg ' + (S.msgBad ? 'bad' : 'ok') + '" role="status" aria-live="polite">' + esc(S.msg) + '</span></div>'
    + (d.at ? '<p class="note" style="margin-top:8px">Last changed ' + esc(new Date(d.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '.</p>' : '')
    + '</div>';
  return h;
}
var BOX = null;
function paint(){ if (BOX && BOX.isConnected) { var h = html(); if (BOX.__h !== h) { BOX.__h = h; BOX.innerHTML = h; } } }
function take(j){
  if (j.__s === 403) { S.denied = true; S.data = null; return false; }
  if (j && j.ok) { S.denied = false; S.data = j; S.err = ''; return true; }
  S.err = s(j && j.error) || 'Could not read the staff text settings.'; return false;
}
function load(){ if (S.busy) return; S.busy = true; api({}).then(function(j){ S.busy = false; S.at = Date.now(); take(j); paint(); }); }
function read(box){
  var rows = []; Array.prototype.forEach.call(box.querySelectorAll('[data-qt-mode]:checked'), function(x){ rows.push({ id: x.getAttribute('data-qt-mode'), mode: x.value }); });
  var c = box.querySelector('[data-qt-cap]');
  return { modes: Q ? Q.readModes(rows) : {}, cap: c ? c.value : '' };
}
function save(body, done){
  S.msg = 'Saving…'; S.msgBad = false; paint();
  api(Object.assign({ save: true }, body)).then(function(j){
    if (j.__s === 403) { S.denied = true; paint(); return; }
    if (!j || !j.ok) { S.msg = s(j && j.error) || 'Not saved — try again.'; S.msgBad = true; paint(); return; }
    take(j); S.msg = done; S.msgBad = false; paint();
  });
}
function render(box){ css(); BOX = box; box.__h = ''; S.msg = ''; paint(); load(); }
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-qt-act]') : null; if (!b || !BOX || !BOX.contains(b)) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-qt-act');
  if (a === 'save') { var v = read(BOX), n = parseInt(v.cap, 10); if (!(n >= 1 && n <= 50)) { S.msg = 'Pick a daily limit from 1 to 50.'; S.msgBad = true; paint(); return; } save(v, '✓ Saved — staff texts follow the new choices.'); }
  if (a === 'defaults') { var m = {}; arr(S.data && S.data.kinds).forEach(function(k){ if (!k.fixed) m[k.id] = k.def; }); save({ modes: m, cap: 6 }, '✓ Back to the defaults.'); }
}, true);
var L = (W._gcAdmCustom = Array.isArray(W._gcAdmCustom) ? W._gcAdmCustom : []);
if (!L.some(function(x){ return x && x.id === 'stafftexts'; })) L.push({ id: 'stafftexts', after: 'notifyroute', ic: '📱', t: 'Staff texts', d: 'Every automated staff text · Text / Bell only / Off · daily limit · Owners only', render: render });

/* my 🔔 items → To-Do (from the 🏖 Away state the page already reads; nothing new is fetched here) */
function bell(){ try { var st = W._gcAway && W._gcAway.state ? W._gcAway.state() : null; return st && Array.isArray(st.bell) ? st.bell : []; } catch (e) { return []; } }
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){
  try {
    var me = myEmail(); if (!me || !Q) return [];
    return Q.bellTodo(bell(), me).map(function(o){ var link = o.link; delete o.link; if (/^https?:\/\/[^/]+\/#/.test(link) || /^#/.test(link)) { var h = link.replace(/^https?:\/\/[^/]+\//, ''); o.act = { l: 'Open', f: function(){ try { W.location.hash = h; } catch (e) {} } }; } return o; });
  } catch (e) { return []; }
});
W._gcStaffTexts = {
  open: function(){ try { if (W._gcAdm && W._gcAdm.open) { W._gcAdm.open('stafftexts'); return true; } } catch (e) {} return false; },
  state: function(){ return { at: S.at, denied: S.denied, err: S.err, kinds: S.data ? arr(S.data.kinds).map(function(k){ return { id: k.id, mode: k.mode }; }) : [], cap: S.data ? S.data.cap : null }; },
  bell: bell
};
try { console.log('[GC] 📱 Staff texts: ⚙ Admin → Admin settings → 📱 Staff texts (patch QUIETTEXT) — _gcStaffTexts'); } catch (e) {}
})(window);
