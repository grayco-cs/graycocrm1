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
    + '.gc-qt .bk{display:inline-block;margin-left:6px;font-size:11px;font-weight:700;border-radius:6px;padding:1px 6px}.gc-qt .tabs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}'
    + '.gc-qt .tab{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font:700 13.5px Inter,Arial,sans-serif;cursor:pointer}.gc-qt .tab.on{background:#0f766e;border-color:#0f766e;color:#fff}'
    + '.gc-qt .cap label{display:flex;align-items:center;gap:6px}.gc-qt .cap select{min-height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:0 6px;font:14px Inter,Arial,sans-serif;background:#fff}'
    + '@media (max-width:640px){.gc-qt table,.gc-qt tbody,.gc-qt tr,.gc-qt td{display:block;width:100%;box-sizing:border-box}.gc-qt thead{display:none}.gc-qt tr{border-bottom:1px solid #e2e8f0;padding:6px 0}.gc-qt td{border:0;padding:3px 0}.gc-qt .seg{display:flex}.gc-qt .seg label{flex:1;justify-content:center}}';
  (D.head || D.documentElement).appendChild(st);
}
function label(m){ return Q ? Q.modeLabel(m) : m; }
var AUD = [['employee', '👷 Employees'], ['sub', '🔨 Subs & suppliers'], ['customer', '🏠 Customers']];
var BUCKET = { required: ['🔒 Required', '#fee2e2', '#991b1b'], useful: ['Keep — cooled down', '#dcfce7', '#166534'], not: ['Not needed', '#f1f5f9', '#475569'] };
if (!S.tab) S.tab = 'employee';
function rowHtml(r){
  var b = BUCKET[r.bucket] || BUCKET.useful;
  var h = '<tr data-qt-kind="' + esc(r.id) + '"><td><b>' + esc(r.label) + '</b> <span class="bk" style="background:' + b[1] + ';color:' + b[2] + '">' + esc(b[0]) + '</span>'
    + (r.chatty ? '<span class="chat">💬 may be chatty</span>' : '') + (r.paused ? '<span class="chat" title="Customer sends wait for data-entry mode to end">⏸ starts 1/4/2027, new customers only</span>' : '')
    + '<div class="m">' + esc(r.ch) + ' · ' + esc(r.trigger) + ' · ' + esc(r.often) + (r.approves && !/^Nobody/.test(r.approves) ? ' · approved by ' + esc(r.approves) : '') + '</div>'
    + '<div class="m">' + esc(r.locked ? r.why : r.rec) + '</div></td><td>';
  if (r.locked) h += '<span class="fixed">🔒 Always sent — ' + esc(r.why) + '</span>';
  else if (r.wired !== 'yes' || !arr(r.modes).length) h += '<span class="fixed">Listed only — today its own switch decides' + (r.auto ? ' (⚡ Automations)' : '') + '. Now: ' + esc(r.today) + '</span>';
  else {
    h += '<div class="seg" role="radiogroup" aria-label="Send as: ' + esc(r.label) + '">';
    arr(r.modes).forEach(function(m){ h += '<label><input type="radio" name="qt-' + esc(r.id) + '" value="' + m + '" data-qt-mode="' + esc(r.id) + '"' + (r.mode === m ? ' checked' : '') + '><span>' + esc(label(m)) + (r.def === m ? ' ·' : '') + '</span></label>'; });
    h += '</div>';
  }
  return h + '</td></tr>';
}
function html(){
  if (S.denied) return '<div class="gc-qt"><p><b>Only an Owner or an admin can open this.</b> Ask an Owner to change texts &amp; e-mails.</p></div>';
  if (!S.data) return '<div class="gc-qt"><p>' + (S.err ? '<span class="msg bad">' + esc(S.err) + '</span>' : 'Loading…') + '</p></div>';
  var d = S.data, rows = arr(d.rows), caps = d.caps || {}, dg = d.digest || {};
  var h = '<div class="gc-qt" data-qt-box="1"><p><b>Texts only for urgent things; the rest is in the 🔔 bell.</b> Every automated text and e-mail the CRM sends. <b>As today</b> = by the person\'s own setting and the rules. <b>🔔 Bell only</b> = only in the CRM / their portal. '
    + '<b>Off</b> = nothing (for a sub: no e-mail / text — their portal list still shows it). 🔒 Required ones always go (the reason is shown).</p>'
    + '<div class="tabs" role="tablist">' + AUD.map(function(a){ var n = rows.filter(function(r){ return a[0] === 'sub' ? (r.aud === 'sub' || r.aud === 'supplier') : r.aud === a[0]; }).length;
      return '<button type="button" role="tab" aria-selected="' + (S.tab === a[0]) + '" data-qt-tab="' + a[0] + '" class="tab' + (S.tab === a[0] ? ' on' : '') + '">' + esc(a[1]) + ' (' + n + ')</button>'; }).join('') + '</div>';
  AUD.forEach(function(a){
    var mine = rows.filter(function(r){ return a[0] === 'sub' ? (r.aud === 'sub' || r.aud === 'supplier') : r.aud === a[0]; }), groups = [];
    mine.forEach(function(r){ if (groups.indexOf(r.group) < 0) groups.push(r.group); });
    h += '<div data-qt-pane="' + a[0] + '"' + (S.tab === a[0] ? '' : ' hidden') + '>';
    if (a[0] === 'employee') h += '<div class="cap"><label><b>Automated texts per person per day, at most</b> <input type="number" min="1" max="50" value="' + esc(caps.employee) + '" data-qt-caps="employee"></label>'
      + '<label><input type="checkbox" data-qt-dg="on"' + (dg.on ? ' checked' : '') + '> <b>Daily digest</b> — one summary instead of many (bell-type notices)</label>'
      + '<label>as <select data-qt-dg="channel"><option value="text"' + (dg.channel !== 'email' ? ' selected' : '') + '>one text</option><option value="email"' + (dg.channel === 'email' ? ' selected' : '') + '>one e-mail</option></select></label>'
      + '<label>at <select data-qt-dg="hour">' + [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map(function(x){ return '<option value="' + x + '"' + (+dg.hour === x ? ' selected' : '') + '>' + (x > 12 ? x - 12 + ' PM' : x + (x === 12 ? ' PM' : ' AM')) + '</option>'; }).join('') + '</select></label>'
      + '<span class="note">Same text to one person: once in 24 h. Quiet hours stay (employees 6 PM – 7 AM, Owners until 9 PM). Leads, emergencies, customer / sub conversations are not limited.</span></div>';
    if (a[0] === 'sub') h += '<div class="cap"><label><b>Automated e-mails + texts per sub per day, at most</b> <input type="number" min="1" max="20" value="' + esc(caps.sub) + '" data-qt-caps="sub"></label><span class="note">Over it → their portal only. Required ones and what a person sends (invites, messages) do not count.</span></div>';
    if (a[0] === 'customer') h += '<div class="cap"><label><b>Per customer: at most</b> <input type="number" min="1" max="10" value="' + esc(caps.customerDay) + '" data-qt-caps="customerDay"> a day</label><label>and <input type="number" min="1" max="30" value="' + esc(caps.customerWeek) + '" data-qt-caps="customerWeek"> a week</label>'
      + '<span class="note">Over it → a portal post instead. Required ones do not count. Customer sends wait for data-entry mode to end (1/4/2027). After that automatic texts and e-mails go only to customers who are new from that day on.</span></div>';
    groups.forEach(function(g){
      h += '<h4>' + esc(g) + '</h4><table><thead><tr><th>Message</th><th>Send as</th></tr></thead><tbody>';
      mine.filter(function(r){ return r.group === g; }).forEach(function(r){ h += rowHtml(r); });
      h += '</tbody></table>';
    });
    h += '</div>';
  });
  var held = arr(d.heldToday);
  h += '<p class="note" style="margin-top:8px">' + (held.length ? held.length + ' message' + (held.length === 1 ? ' was' : 's were') + ' held back today (same text twice, or over a limit).' : 'Nothing held back today.') + ' “·” marks the default.</p>';
  h += '<div class="acts"><button type="button" class="btn" data-qt-act="save">Save texts &amp; e-mails</button><button type="button" class="btn sec" data-qt-act="defaults">Back to the defaults</button>'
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
  S.err = s(j && j.error) || 'Could not read the text & e-mail settings.'; return false;
}
function load(){ if (S.busy) return; S.busy = true; api({}).then(function(j){ S.busy = false; S.at = Date.now(); take(j); paint(); }); }
function read(box){
  var rows = []; Array.prototype.forEach.call(box.querySelectorAll('[data-qt-mode]:checked'), function(x){ rows.push({ id: x.getAttribute('data-qt-mode'), mode: x.value }); });
  var caps = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-qt-caps]'), function(x){ caps[x.getAttribute('data-qt-caps')] = x.value; });
  var dg = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-qt-dg]'), function(x){ var k = x.getAttribute('data-qt-dg'); dg[k] = x.type === 'checkbox' ? x.checked : x.value; });
  return { modes: Q ? Q.readModes(rows) : {}, caps: caps, digest: dg };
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
  var tb = e.target && e.target.closest ? e.target.closest('[data-qt-tab]') : null;
  if (tb && BOX && BOX.contains(tb)) { S.tab = tb.getAttribute('data-qt-tab'); Array.prototype.forEach.call(BOX.querySelectorAll('[data-qt-pane]'), function(x){ x.hidden = x.getAttribute('data-qt-pane') !== S.tab; });
    Array.prototype.forEach.call(BOX.querySelectorAll('[data-qt-tab]'), function(x){ var on = x.getAttribute('data-qt-tab') === S.tab; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); }); BOX.__h = html(); return; }
  var b = e.target && e.target.closest ? e.target.closest('[data-qt-act]') : null; if (!b || !BOX || !BOX.contains(b)) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-qt-act');
  if (a === 'save') { var v = read(BOX), bad = Object.keys(v.caps).filter(function(k){ var n = parseInt(v.caps[k], 10); return !(n >= 1); }); if (bad.length) { S.msg = 'Type each limit as a number (1 or more).'; S.msgBad = true; paint(); return; } save(v, '✓ Saved — texts and e-mails follow the new choices.'); }
  if (a === 'defaults') { var m = {}; arr(S.data && S.data.rows).forEach(function(k){ if (!k.locked && arr(k.modes).length) m[k.id] = k.def; }); save({ modes: m, caps: { employee: 6, sub: 2, customerDay: 1, customerWeek: 3 }, digest: { on: false, channel: 'text', hour: 16 } }, '✓ Back to the defaults.'); }
}, true);
var L = (W._gcAdmCustom = Array.isArray(W._gcAdmCustom) ? W._gcAdmCustom : []);
if (!L.some(function(x){ return x && x.id === 'stafftexts'; })) L.push({ id: 'stafftexts', after: 'notifyroute', ic: '📱', t: 'Texts & e-mails', d: 'Every automated text and e-mail — employees, subs, customers · Text / E-mail / Bell / Off · limits · daily digest · Owners only', render: render });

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
try { console.log('[GC] 📱 Texts & e-mails: ⚙ Admin → Admin settings → 📱 Texts & e-mails (patch QUIETTEXT) — _gcStaffTexts'); } catch (e) {}
})(window);
