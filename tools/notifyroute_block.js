<script id="gc-patch-notifyroute">
/* __GC_PATCH_NOTIFYROUTE__ — 🔔 WHO GETS ALERTS (tools/patch_NOTIFYROUTE.py).
   Owner 12/9: the office, Owner 1 and Owner 2 mailboxes are all on one phone, so each CRM staff alert showed 2–3 times. Each alert now
   goes to ONE right person (by role / position, never a name); everyone else sees it in the CRM (✅ Approvals, To-Do, 🔔).
   ⚙ Admin → Admin settings → 🔔 Who gets alerts (Owners / admins only — the server checks too: texts.js ?notifyroute=1):
     · every alert kind, who gets it NOW by role ("Office", "Job's PM / estimator", "Owner 1" …), and a picker to change it
     · the big-money amount (default $5,000 — editable): a sub / supplier invoice, change order or payment at or above it reaches the Owners
     · which mailboxes are read on someone else's phone (by role) — one alert never goes to the mailbox AND its reader
   Saved on the server (service-only "gc_notify_routing"); netlify/functions/_lib/route.js is the one table every sender reads.
   Loads only when the section is opened — no timer. API: window._gcNotifyRoute = { open(), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_NOTIFYROUTE__) return; W.__GC_PATCH_NOTIFYROUTE__ = true;
var D = W.document;
var S = { at: 0, busy: false, data: null, err: '', denied: false, msg: '', msgBad: false };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ n = Math.round(+n || 0); return '$' + n.toLocaleString('en-US'); }
function api(method, body){
  return W.fetch('/.netlify/functions/texts?notifyroute=1', method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}
function css(){
  if (D.getElementById('gc-nr-css')) return;
  var st = D.createElement('style'); st.id = 'gc-nr-css';
  st.textContent = '.gc-nr{font:14px Inter,Arial,sans-serif;color:#0f172a;max-width:980px}.gc-nr p{margin:0 0 8px;color:#334155}'
    + '.gc-nr h4{margin:16px 0 6px;font-size:15px;color:#0f766e}.gc-nr table{width:100%;border-collapse:collapse;margin:0 0 6px}'
    + '.gc-nr th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:6px 8px;border-bottom:1px solid #e2e8f0}'
    + '.gc-nr td{padding:7px 8px;border-bottom:1px solid #f1f5f9;vertical-align:middle}.gc-nr td.now{font-weight:700;color:#0f766e;white-space:nowrap}'
    + '.gc-nr select,.gc-nr input[type=number]{min-height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px;font:14px Inter,Arial,sans-serif;background:#fff;max-width:100%}'
    + '.gc-nr .fixed{color:#64748b;font-size:12.5px}.gc-nr .big{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:10px 12px}'
    + '.gc-nr .rd{display:flex;flex-wrap:wrap;gap:6px 16px;margin:4px 0}.gc-nr .rd label{display:flex;gap:6px;align-items:center}'
    + '.gc-nr .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.gc-nr .btn{min-height:42px;padding:0 16px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gc-nr .btn.sec{background:#fff;color:#0f766e}.gc-nr .msg{font-size:13px}.gc-nr .msg.bad{color:#b91c1c}.gc-nr .msg.ok{color:#15803d}.gc-nr .note{font-size:12.5px;color:#64748b}'
    + '@media (max-width:640px){.gc-nr table,.gc-nr tbody,.gc-nr tr,.gc-nr td{display:block;width:100%;box-sizing:border-box}.gc-nr thead{display:none}.gc-nr tr{border-bottom:1px solid #e2e8f0;padding:6px 0}.gc-nr td{border:0;padding:3px 0}}';
  (D.head || D.documentElement).appendChild(st);
}
var READ_ROWS = [['office', 'The office mailbox'], ['owner2', "Owner 2's mailbox"], ['owner1', "Owner 1's mailbox"]];
var SLOT_LABEL = { office: 'Office', owner1: 'Owner 1', owner2: 'Owner 2' };
function html(){
  if (S.denied) return '<div class="gc-nr"><p><b>Only an Owner or an admin can open this.</b> Ask an Owner to change who gets alerts.</p></div>';
  if (!S.data) return '<div class="gc-nr"><p>' + (S.err ? '<span class="msg bad">' + esc(S.err) + '</span>' : 'Loading…') + '</p></div>';
  var d = S.data, groups = [];
  arr(d.kinds).forEach(function(k){ if (groups.indexOf(k.group) < 0) groups.push(k.group); });
  var h = '<div class="gc-nr" data-nr-box="1"><p>Each alert goes to <b>one</b> person, picked by role. Everyone else sees it in the CRM (✅ Approvals, To-Do, 🔔) — not by e-mail. '
    + 'Owners get a phone push or e-mail only for emergencies, approvals waiting on an Owner (one 7 AM digest) and big money.</p>'
    + (d.slots && (!d.slots.owner1 || !d.slots.owner2) ? '<p class="msg bad">' + (!d.slots.owner1 ? 'Owner 1' : 'Owner 2') + ' is not set — alerts for that slot go to the office. Set it in 👥 Team & sign-in → 👑 Owner 1 / Owner 2.</p>' : '');
  groups.forEach(function(g){
    h += '<h4>' + esc(g) + '</h4><table><thead><tr><th>Alert</th><th>Goes to now</th><th>Change</th></tr></thead><tbody>';
    arr(d.kinds).filter(function(k){ return k.group === g; }).forEach(function(k){
      var now = (arr(k.opts).filter(function(o){ return o.id === k.target; })[0] || {}).label || k.target;
      h += '<tr data-nr-kind="' + esc(k.id) + '"><td>' + esc(k.label) + '</td><td class="now">' + esc(now) + '</td><td>'
        + (k.fixed ? '<span class="fixed">Not changed here (the emergency call-out order)</span>'
          : '<select data-nr-sel="' + esc(k.id) + '" aria-label="Who gets: ' + esc(k.label) + '">' + arr(k.opts).map(function(o){ return '<option value="' + esc(o.id) + '"' + (o.id === k.target ? ' selected' : '') + '>' + esc(o.label) + (o.id === k.def ? ' (default)' : '') + '</option>'; }).join('') + '</select>')
        + '</td></tr>';
    });
    h += '</tbody></table>';
  });
  h += '<h4>💰 Big money amount</h4><div class="big"><label for="gc-nr-big"><b>Owners hear about an invoice, change order or payment at or above</b></label> $<input id="gc-nr-big" type="number" min="0" step="100" value="' + esc(d.bigMoney) + '" data-nr-big="1" style="width:130px">'
    + '<span class="note">Default ' + money(d.bigDefault) + ' — change it any time. Below it: in the CRM only.</span></div>';
  var rd = d.readers || {};
  h += '<h4>📱 Mailboxes read on someone else\'s phone</h4><p class="note">One alert never goes to a mailbox AND a person who reads it — that person\'s own copy is left out.</p>';
  READ_ROWS.forEach(function(r){
    var others = ['owner1', 'owner2', 'office'].filter(function(x){ return x !== r[0]; });
    h += '<div class="rd"><span style="min-width:180px">' + esc(r[1]) + ' is also read by:</span>' + others.map(function(o){ return '<label><input type="checkbox" data-nr-rd="' + r[0] + '|' + o + '"' + (arr(rd[r[0]]).indexOf(o) >= 0 ? ' checked' : '') + '> ' + esc(SLOT_LABEL[o]) + '</label>'; }).join('') + '</div>';
  });
  h += '<div class="acts"><button type="button" class="btn" data-nr-act="save">Save who gets alerts</button><button type="button" class="btn sec" data-nr-act="defaults">Back to the defaults</button>'
    + '<span class="msg ' + (S.msgBad ? 'bad' : 'ok') + '" role="status" aria-live="polite" data-nr-msg="1">' + esc(S.msg) + '</span></div>'
    + (d.at ? '<p class="note" style="margin-top:8px">Last changed ' + esc(new Date(d.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '.</p>' : '')
    + '</div>';
  return h;
}
var BOX = null;
function paint(){ if (BOX && BOX.isConnected) { var h = html(); if (BOX.__h !== h) { BOX.__h = h; BOX.innerHTML = h; } } }
function load(){
  if (S.busy) return; S.busy = true;
  api('GET').then(function(j){ S.busy = false; S.at = Date.now();
    if (j.__s === 403) { S.denied = true; S.data = null; }
    else if (j && j.ok) { S.denied = false; S.data = j; S.err = ''; }
    else S.err = s(j && j.error) || 'Could not read the alert settings.';
    paint(); });
}
function read(box){
  var t = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-nr-sel]'), function(x){ t[x.getAttribute('data-nr-sel')] = x.value; });
  var r = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-nr-rd]'), function(x){ if (!x.checked) return; var p = x.getAttribute('data-nr-rd').split('|'); (r[p[0]] = r[p[0]] || []).push(p[1]); });
  var b = box.querySelector('[data-nr-big]');
  return { targets: t, bigMoney: b ? b.value : '', readers: r };
}
function save(body, done){
  S.msg = 'Saving…'; S.msgBad = false; paint();
  api('POST', body).then(function(j){
    if (j.__s === 403) { S.denied = true; paint(); return; }
    if (!j || !j.ok) { S.msg = s(j && j.error) || 'Not saved — try again.'; S.msgBad = true; paint(); return; }
    S.data = j; S.msg = done; S.msgBad = false; paint();
  });
}
function render(box){ css(); BOX = box; box.__h = ''; S.msg = ''; paint(); load(); }
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-nr-act]') : null; if (!b || !BOX || !BOX.contains(b)) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-nr-act');
  if (a === 'save') { var v = read(BOX); if (s(v.bigMoney) !== '' && !(+v.bigMoney >= 0)) { S.msg = 'Type the big-money amount in dollars (0 or more).'; S.msgBad = true; paint(); return; } save(v, '✓ Saved — alerts follow the new choices.'); }
  if (a === 'defaults') { var d0 = S.data || {}; save({ targets: {}, bigMoney: d0.bigDefault || 5000 }, '✓ Back to the defaults.'); }
}, true);
/* the Admin settings card (patch ADM's custom sections); the office's view of ⚙ Admin leaves it out (OFFICE_CUT_SECS) */
var L = (W._gcAdmCustom = Array.isArray(W._gcAdmCustom) ? W._gcAdmCustom : []);
if (!L.some(function(x){ return x && x.id === 'notifyroute'; })) L.push({ id: 'notifyroute', after: 'notify', ic: '🔔', t: 'Who gets alerts', d: 'Each staff alert → one person by role · big-money amount · Owners only', render: render });
W._gcNotifyRoute = {
  open: function(){ try { if (W._gcAdm && W._gcAdm.open) { W._gcAdm.open('notifyroute'); return true; } } catch (e) {} return false; },
  state: function(){ return { at: S.at, denied: S.denied, err: S.err, kinds: S.data ? arr(S.data.kinds).map(function(k){ return { id: k.id, target: k.target }; }) : [], bigMoney: S.data ? S.data.bigMoney : null }; }
};
try { console.log('[GC] 🔔 Who gets alerts: ⚙ Admin → Admin settings → 🔔 Who gets alerts (patch NOTIFYROUTE) — _gcNotifyRoute'); } catch (e) {}
})(window);
</script>
