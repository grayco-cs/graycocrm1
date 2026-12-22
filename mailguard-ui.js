/* mailguard-ui.js — patch MAILGUARD: ⚙ Admin → 🛡 Security (mail & attack guard). Admins only (the server checks the role).
   What the guard did on its own, and the one-tap fixes:
     • Paused — an address paused by a mail flood, automatic sends paused (outbound flood / bounce storm), a looping automation → Resume
     • 🧱 Active blocks — IPs / devices, e-mail senders, domains, locked accounts → Unblock (blocks last until an Admin unblocks)
     • 📥 Quarantine — review — e-mails held (crm@ outsiders, spoofed, unknown senders at invoices@ / claims@ / bids@, floods) →
       Approve sender (becomes known + the e-mail is processed) · Process once · Block sender · Archive (kept, never purged)
     • 📈 Incidents (14 days) — grouped, with counts (the same list the 7 AM digest sends)
     • ⚙ Limits — the thresholds (sane defaults; crm@ is always GrayCo people only)
   One read when the section opens (and after each tap). No timers. Console: _gcMailGuard.state() */
(function(W, D){
'use strict';
if (W.__GC_PATCH_MAILGUARD__) return; W.__GC_PATCH_MAILGUARD__ = true;
var FN = '/.netlify/functions/mailguard';
var ST = { v: null, err: '', busy: '', msg: '', tab: 'q', ask: '' };
var BOX = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(t){ var d = new Date(t); if (isNaN(d)) return ''; try { return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16); } }
function css(){
  if (D.getElementById('gc-mg-css')) return;
  var st = D.createElement('style'); st.id = 'gc-mg-css';
  st.textContent = '.gcmg{font-size:14px;color:#1f2937}.gcmg p{margin:0 0 10px;color:#475569}.gcmg-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}'
    + '.gcmg-tab{border:1px solid #e2dccd;background:#fff;border-radius:999px;padding:7px 12px;font-weight:600;cursor:pointer;color:#334155}.gcmg-tab.on{background:#fef3c7;border-color:#f59e0b;color:#78350f}'
    + '.gcmg-note{border-radius:10px;padding:10px 12px;margin:8px 0;border:1px solid #e2dccd;background:#fafaf7}.gcmg-note.warn{background:#fffbeb;border-color:#fcd34d}.gcmg-note.bad{background:#fef2f2;border-color:#fca5a5;color:#991b1b}.gcmg-note.ok{background:#f0fdf4;border-color:#86efac;color:#166534}'
    + '.gcmg-row{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;border:1px solid #e2dccd;border-radius:10px;padding:10px 12px;margin:6px 0;background:#fff}'
    + '.gcmg-row .tx{min-width:0;flex:1}.gcmg-row .t{font-weight:600;overflow-wrap:anywhere}.gcmg-row .d{color:#64748b;font-size:12.5px;overflow-wrap:anywhere}.gcmg-acts{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}'
    + '.gcmg-b{border:1px solid #d6d3c4;background:#fff;border-radius:8px;padding:6px 10px;font-weight:600;cursor:pointer;color:#334155;white-space:nowrap}.gcmg-b.go{background:#15803d;border-color:#15803d;color:#fff}.gcmg-b.red{color:#b91c1c;border-color:#fca5a5}'
    + '.gcmg-b[disabled]{opacity:.5;cursor:default}.gcmg-pill{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;margin-left:6px;background:#f1f5f9;color:#475569}'
    + '.gcmg-pill.critical,.gcmg-pill.high{background:#fee2e2;color:#991b1b}.gcmg-pill.medium{background:#fef3c7;color:#92400e}.gcmg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}'
    + '.gcmg-grid label{display:block;border:1px solid #e2dccd;border-radius:10px;padding:8px 10px;background:#fff;font-weight:600;font-size:12.5px;color:#334155}.gcmg-grid input,.gcmg-grid select{width:100%;margin-top:4px;padding:6px 8px;border:1px solid #d6d3c4;border-radius:8px;font-size:14px}'
    + '.gcmg-h{font-weight:700;margin:14px 0 4px;color:#334155}.gcmg-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:90px;z-index:100100;background:#fff;color:#1f2937;border:1px solid #e2dccd;border-radius:10px;padding:10px 16px;box-shadow:0 6px 20px rgba(0,0,0,.12);font-weight:600}'
    + '@media(max-width:560px){.gcmg-row{flex-direction:column}.gcmg-acts{justify-content:flex-start}}';
  D.head.appendChild(st);
}
function toast(t){ try { var el = D.createElement('div'); el.className = 'gcmg-toast'; el.setAttribute('role', 'status'); el.textContent = t; D.body.appendChild(el); setTimeout(function(){ try { el.remove(); } catch (e) {} }, 3800); } catch (e) {} }
function api(method, body){
  return W.fetch(FN, method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().then(function(d){ return { ok: r.ok && d && d.ok !== false, data: d || {} }; }, function(){ return { ok: false, data: { error: 'The server did not answer.' } }; }); },
      function(){ return { ok: false, data: { error: 'No connection — try again.' } }; });
}
function load(){ return api('GET').then(function(r){ if (r.ok) { ST.v = r.data; ST.err = ''; } else ST.err = s(r.data.error) || 'Could not read 🛡 Security.'; paint(); }); }
function act(body, okMsg){
  ST.busy = s(body.id || body.key || body.what || body.op); paint();
  return api('POST', body).then(function(r){ ST.busy = ''; ST.ask = ''; if (r.ok) { toast(okMsg || '✓ Done'); return load(); } toast(s(r.data.error) || 'Could not do that — try again.'); paint(); });
}
var BOXNM = { crm: 'crm@', estimates: 'estimates@', invoices: 'invoices@', receipts: 'receipts@', orders: 'orders@', claims: 'claims@', bids: 'bids@', leads: 'leads@', other: 'other', all: 'every address' };
var KIND = { ip: '🌐 IP address', fp: '💻 Device', sender: '✉️ Sender', domain: '🏷 Domain', acct: '🔒 Account' };
function pausedHtml(v){
  var h = '', p = v.paused || {};
  Object.keys(p).forEach(function(k){ h += '<div class="gcmg-row"><div class="tx"><div class="t">⏸ ' + esc(BOXNM[k] || k) + ' paused</div><div class="d">' + esc(p[k].why) + ' · ' + esc(when(p[k].at)) + ' — e-mails to it wait in quarantine</div></div><div class="gcmg-acts"><button type="button" class="gcmg-b go" data-mg-resume="' + esc(k) + '">Resume</button></div></div>'; });
  if (v.outPaused) h += '<div class="gcmg-row"><div class="tx"><div class="t">⏸ Automatic e-mails / texts paused</div><div class="d">' + esc(v.outPaused.why) + ' · ' + esc(when(v.outPaused.at)) + '</div></div><div class="gcmg-acts"><button type="button" class="gcmg-b go" data-mg-resume="out">Resume</button></div></div>';
  var a = v.autoPaused || {};
  Object.keys(a).forEach(function(k){ h += '<div class="gcmg-row"><div class="tx"><div class="t">⏸ Automation “' + esc(k) + '” paused</div><div class="d">' + esc(a[k].why) + ' · ' + esc(when(a[k].at)) + '</div></div><div class="gcmg-acts"><button type="button" class="gcmg-b go" data-mg-resume="auto:' + esc(k) + '">Resume</button></div></div>'; });
  return h;
}
function qHtml(v){
  var l = arr(v.quarantine);
  if (!l.length) return '<div class="gcmg-note ok">✓ Nothing waiting in quarantine.</div>';
  return l.map(function(x){
    var b = ST.busy === x.id, team = x.box === 'crm' || x.box === 'estimates';
    var acts = (team || x.code === 'spoof' ? '' : '<button type="button" class="gcmg-b go" data-mg-approve="' + esc(x.id) + '"' + (b ? ' disabled' : '') + '>Approve sender</button>')
      + (x.code === 'spoof' || x.code === 'not-team' ? '' : '<button type="button" class="gcmg-b" data-mg-release="' + esc(x.id) + '"' + (b ? ' disabled' : '') + '>Process once</button>')
      + '<button type="button" class="gcmg-b red" data-mg-block="' + esc(x.id) + '"' + (b ? ' disabled' : '') + '>Block sender</button>'
      + '<button type="button" class="gcmg-b" data-mg-archive="' + esc(x.id) + '"' + (b ? ' disabled' : '') + '>Archive</button>';
    return '<div class="gcmg-row"><div class="tx"><div class="t">' + esc(x.subject || '(no subject)') + '<span class="gcmg-pill">' + esc(BOXNM[x.box] || x.box) + '</span></div>'
      + '<div class="d">From ' + esc(x.fromName ? x.fromName + ' · ' : '') + esc(x.from) + ' · ' + esc(when(x.at)) + (x.files ? ' · 📎 ' + x.files : '') + '</div><div class="d">🛡 ' + esc(x.reason) + '</div></div><div class="gcmg-acts">' + acts + '</div></div>';
  }).join('');
}
function bHtml(v){
  var l = arr(v.blocks);
  if (!l.length) return '<div class="gcmg-note ok">✓ No active blocks.</div>';
  return '<p>Blocks stay until an Admin unblocks them. A staff account can also unlock itself with a code sent to its GrayCo e-mail (crm.grayco-cs.com/unlock.html).</p>' + l.map(function(x){
    return '<div class="gcmg-row"><div class="tx"><div class="t">' + esc(KIND[x.kind] || x.kind) + (x.label ? ' — ' + esc(x.label) : '') + '</div><div class="d">' + esc(x.why) + ' · since ' + esc(when(x.at)) + (x.hits > 1 ? ' · tried again ×' + (x.hits - 1) : '') + '</div></div>'
      + '<div class="gcmg-acts"><button type="button" class="gcmg-b go" data-mg-unblock="' + esc(x.key) + '"' + (ST.busy === x.key ? ' disabled' : '') + '>Unblock</button></div></div>';
  }).join('');
}
function iHtml(v){
  var l = arr(v.incidents);
  if (!l.length) return '<div class="gcmg-note ok">✓ No incidents in the last 14 days.</div>';
  return l.map(function(x){ return '<div class="gcmg-row"><div class="tx"><div class="t">' + esc(x.label) + '<span class="gcmg-pill ' + esc(x.sev) + '">' + esc(x.sev) + '</span>' + (x.count > 1 ? '<span class="gcmg-pill">×' + x.count + '</span>' : '') + '</div><div class="d">' + esc(when(x.first)) + (x.last !== x.first ? ' → ' + esc(when(x.last)) : '') + '</div></div></div>'; }).join('');
}
function field(path, label, val, hint){ return '<label>' + esc(label) + '<input type="number" min="0" data-mg-set="' + esc(path) + '" value="' + esc(val) + '">' + (hint ? '<span style="font-weight:400;color:#64748b">' + esc(hint) + '</span>' : '') + '</label>'; }
function sHtml(v){
  var t = v.settings || {}, m = t.mail || {}, r = t.reader || {}, o = t.out || {}, p = t.pub || {}, a = t.alerts || {}, bx = m.boxes || {};
  var pol = function(k){ return '<label>' + esc(BOXNM[k]) + '<select data-mg-box="' + k + '"' + (k === 'crm' ? ' disabled' : '') + '>' + [['team', 'GrayCo people only'], ['known', 'Known senders; others → review'], ['open', 'Anyone (flood rules only)']].map(function(z){ return '<option value="' + z[0] + '"' + (bx[k] === z[0] ? ' selected' : '') + '>' + z[1] + '</option>'; }).join('') + '</select></label>'; };
  return '<div class="gcmg-h">Who may send to each address</div><div class="gcmg-grid">' + ['crm', 'estimates', 'invoices', 'receipts', 'orders', 'claims', 'bids', 'leads'].map(pol).join('') + '</div>'
    + '<div class="gcmg-h">Mail floods &amp; files</div><div class="gcmg-grid">' + field('mail.senderHour', 'E-mails / hour from one sender', m.senderHour, 'then blocked (known senders: held first)') + field('mail.knownMult', 'Known sender: block at × that', m.knownMult)
    + field('mail.boxHour', 'E-mails / hour to one address', m.boxHour, 'then that address pauses') + field('mail.allHour', 'E-mails / hour in total', m.allHour) + field('mail.maxFiles', 'Files per e-mail', m.maxFiles) + field('mail.maxFileMB', 'MB per file', m.maxFileMB) + field('mail.maxTotalMB', 'MB per e-mail', m.maxTotalMB) + field('mail.dedupeDays', 'Same file ignored for (days)', m.dedupeDays) + '</div>'
    + '<div class="gcmg-h">Readers / AI budget (mail &amp; public pages)</div><div class="gcmg-grid">' + field('reader.pagesHour', 'Pages / hour', r.pagesHour) + field('reader.pagesDay', 'Pages / day', r.pagesDay) + '</div>'
    + '<div class="gcmg-h">Outgoing messages</div><div class="gcmg-grid">' + field('out.perAddrDay', 'Automatic messages / address / day', o.perAddrDay) + field('out.perAddrDayAll', 'Any messages / address / day', o.perAddrDayAll) + field('out.allHour', 'Outside messages / hour (then automatic sends pause)', o.allHour) + field('out.bounceHour', 'Bounces / hour (then pause)', o.bounceHour)
      + field('out.custHour', 'Automatic customer messages / hour (then they stop)', o.custHour) + field('out.staffTextHour', 'Texts to one employee / hour', o.staffTextHour) + field('out.staffTextDay', 'Texts to one employee / day', o.staffTextDay) + field('out.staffMailHour', 'E-mails to one employee / hour', o.staffMailHour) + field('out.staffMailDay', 'E-mails to one employee / day', o.staffMailDay) + '</div>'
    + '<div class="gcmg-h">Public pages &amp; logins</div><div class="gcmg-grid">' + field('pub.perIpMin', 'Posts / minute from one IP', p.perIpMin) + field('pub.perIpHour', 'Posts / hour from one IP', p.perIpHour, 'then the IP is blocked') + field('pub.loginFails', 'Wrong sign-ins / hour → account locked', p.loginFails) + field('pub.ipLoginFails', 'Wrong sign-ins / hour from one IP → IP blocked', p.ipLoginFails) + field('pub.bodyKB', 'Largest form post (KB)', p.bodyKB) + field('pub.uploadMB', 'Largest upload (MB)', p.uploadMB) + '</div>'
    + '<div class="gcmg-h">Admin notices</div><div class="gcmg-grid">' + field('alerts.digestHour', 'Digest hour (Central, 0–23)', a.digestHour, 'one notice a day, only if something happened')
    + '<label><input type="checkbox" data-mg-chk="alerts.weekly"' + (a.weekly ? ' checked' : '') + ' style="width:auto"> Sunday 8 AM summary card</label>'
    + '<label><input type="checkbox" data-mg-chk="alerts.breakQuiet"' + (a.breakQuiet ? ' checked' : '') + ' style="width:auto"> Critical incidents notify at once (even at night)</label>'
    + '<label><input type="checkbox" data-mg-chk="on"' + (t.on !== false ? ' checked' : '') + ' style="width:auto"> Guard on</label></div>'
    + '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="gcmg-b go" data-mg-save="1"' + (ST.busy === 'save' ? ' disabled' : '') + '>Save limits</button><button type="button" class="gcmg-b" data-mg-defaults="1">Back to the defaults</button></div>';
}
function html(){
  var v = ST.v;
  var h = '<div class="gcmg"><p>The guard blocks floods, forged senders, robots and password guessing <b>on its own</b>. Admins get one 🛡 notice at 7 AM only when something happened. Review here; every block lasts until you unblock it.</p>';
  if (ST.err) h += '<div class="gcmg-note bad">' + esc(ST.err) + '</div>';
  if (!v) return h + (ST.err ? '' : '<p>Reading…</p>') + '</div>';
  if (!v.sqlReady) h += '<div class="gcmg-note warn"><b>Run docs/mailguard.sql first.</b> Until then the guard works, but its counters are kept per server (weaker in a flood) and its lists live in the shared table.</div>';
  h += pausedHtml(v);
  var nq = arr(v.quarantine).length, nb = arr(v.blocks).length, ni = arr(v.incidents).length;
  var tabs = [['q', '📥 Quarantine (' + nq + ')'], ['b', '🧱 Blocks (' + nb + ')'], ['i', '📈 Incidents (' + ni + ')'], ['s', '⚙ Limits']];
  h += '<div class="gcmg-tabs" role="tablist">' + tabs.map(function(t){ return '<button type="button" role="tab" aria-selected="' + (ST.tab === t[0]) + '" class="gcmg-tab' + (ST.tab === t[0] ? ' on' : '') + '" data-mg-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
  h += ST.tab === 'q' ? qHtml(v) : ST.tab === 'b' ? bHtml(v) : ST.tab === 'i' ? iHtml(v) : sHtml(v);
  return h + '</div>';
}
function paint(){ if (BOX && BOX.isConnected) { css(); BOX.innerHTML = html(); } }
function readSettings(){
  var t = JSON.parse(JSON.stringify((ST.v && ST.v.settings) || {}));
  Array.prototype.forEach.call(BOX.querySelectorAll('[data-mg-set]'), function(el){ var p = el.getAttribute('data-mg-set').split('.'); t[p[0]] = t[p[0]] || {}; t[p[0]][p[1]] = Number(el.value); });
  Array.prototype.forEach.call(BOX.querySelectorAll('[data-mg-chk]'), function(el){ var p = el.getAttribute('data-mg-chk').split('.'); if (p.length === 1) t[p[0]] = !!el.checked; else { t[p[0]] = t[p[0]] || {}; t[p[0]][p[1]] = !!el.checked; } });
  t.mail = t.mail || {}; t.mail.boxes = t.mail.boxes || {};
  Array.prototype.forEach.call(BOX.querySelectorAll('[data-mg-box]'), function(el){ t.mail.boxes[el.getAttribute('data-mg-box')] = el.value; });
  return t;
}
function render(box){
  css(); BOX = box; paint();
  if (!box.__gcmg) {
    box.__gcmg = true;
    box.addEventListener('click', function(e){
      var b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return; var id;
      if ((id = b.getAttribute('data-mg-tab'))) { ST.tab = id; paint(); return; }
      if ((id = b.getAttribute('data-mg-approve'))) { act({ op: 'approve', id: id }, '✓ Sender approved — the e-mail is being processed'); return; }
      if ((id = b.getAttribute('data-mg-release'))) { act({ op: 'release', id: id }, '✓ Sent through once'); return; }
      if ((id = b.getAttribute('data-mg-archive'))) { act({ op: 'archive', id: id }, '✓ Archived (kept)'); return; }
      if ((id = b.getAttribute('data-mg-block'))) { act({ op: 'block-sender', id: id }, '✓ Sender blocked'); return; }
      if ((id = b.getAttribute('data-mg-unblock'))) { act({ op: 'unblock', key: id }, '✓ Unblocked'); return; }
      if ((id = b.getAttribute('data-mg-resume'))) { act({ op: 'resume', what: id }, '✓ Resumed'); return; }
      if (b.getAttribute('data-mg-save')) { ST.busy = 'save'; act({ op: 'save', settings: readSettings() }, '✓ Limits saved'); return; }
      if (b.getAttribute('data-mg-defaults') && ST.v) { ST.v.settings = JSON.parse(JSON.stringify(ST.v.defaults || {})); paint(); toast('Defaults filled in — tap Save limits to keep them'); }
    });
  }
  load();
}
var tries = 0;
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') { if (++tries < 40) setTimeout(addSection, 1000); return; }
  W._gcAdmAddSection({ id: 'mailguard', after: 'security', ic: '🛡', t: 'Security — mail & attack guard', d: 'Quarantined e-mails, blocked IPs / senders / accounts, floods, limits (Admins)',
    render: render, count: function(){ var v = ST.v; return v ? arr(v.quarantine).length + ' held · ' + arr(v.blocks).length + ' blocked' : ''; } });
}
/* a link to #gcadm=mailguard (the 7 AM digest) opens this section */
var hashTries = 0;
function fromHash(){ try { if (!/gcadm=mailguard/.test(W.location.hash)) return; if (W._gcAdm && typeof W._gcAdm.open === 'function' && W._gcAdm.state().admin) { W._gcAdm.open('mailguard'); return; } if (++hashTries < 20) setTimeout(fromHash, 1500); } catch (e) {} }
W._gcMailGuard = { render: render, load: load, state: function(){ return { loaded: !!ST.v, err: ST.err, tab: ST.tab }; }, _set: function(v){ ST.v = v; paint(); } };
addSection();
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', fromHash); else fromHash();
try { console.log('[GC] 🛡 Security — mail & attack guard (patch MAILGUARD)'); } catch (e) {}
})(window, document);
