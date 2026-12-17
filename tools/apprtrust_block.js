/* __GC_PATCH_APPRTRUST__ — 🤝 Trust and the approval chain on the page (tools/patch_APPRTRUST.py part 2, owner 12/16: "I want PMs to do
   their own approvals and if they click something it doesn't need an approval. Approvals are mainly for anything that is automatic … until
   we … automatic it because we trust it … we're in testing mode all month.")
   · ⚙ Admin → ⚡ Automations → 🤝 Trust: one row per automatic action — "Approved 23 of 25 without changes (92%) in the last 30 days",
     [Ask each time | Automatic], when it was switched and by whom, who it goes to (Super → APM → PM, APM → PM, the estimator, the office,
     the admins) and the $ limits (change orders, POs, field). Only the admin ROLE changes them (the server checks: portal.js trust_set).
     Testing mode: until the go-live end date every customer action stays "Ask each time" (🔒). 💡 = it could be trusted (≥ 20 approvals,
     ≥ 95 % without changes, over ≥ 14 days) — a hint only, never switched by itself.
   · On each approval card: "For: Super → APM → PM · now: <name>", 👀 on the watch list, "Ran by itself" with ↩ Undo while it is held.
   · ✅ Approvals: a PM / APM / super sees the cards of his jobs first; owners and admins see the PM cards only in "👀 PM approvals (N)".
   The rules are apprtrust-core.js (window._gcApprTrustCore, the same file as netlify/functions/_lib/apprtrust.js). No timers that reach
   the cloud: the panel reads the settings when it is opened. No dialogs. Console: _gcApprTrust.state() */
(function(){
'use strict';
if (window.__GC_PATCH_APPRTRUST__) return; window.__GC_PATCH_APPRTRUST__ = true;
var W = window, D = document, FN = '/.netlify/functions/portal';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC APPRTRUST]', e && e.message || e); } catch (x) {} }
function T(){ return W._gcApprTrustCore || null; }
var S = { cfg: null, rows: [], testing: false, janEnd: '', admin: false, err: '', msg: '', busy: false, loads: 0, sets: 0, undos: 0, host: null, open: { customer: true, sub: true, internal: true } };

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myName(){ var e = myEmail(); var u = arr((W._crm || {}).users).filter(function(x){ return low(x.email) === e; })[0]; return s(u && u.name); }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function isMe(p){ if (!p) return false; var e = myEmail(), n = norm(myName()); return !!((e && low(p.email) === e) || (n && p.name && norm(p.name) === n)); }
function inChain(x){ return !!x && arr(x.chain).some(isMe); }
function holderMe(x){ return !!(x && x.holder && isMe(x.holder)); }
function myRole(x){ var m = arr(x && x.chain).filter(isMe)[0]; return m ? s(m.role) : ''; }
/* waiting on me: the holder; the APM also for a super's card ("APMs get super and PM approvals") */
function waitsOnMe(x){ if (!x || x.status !== 'waiting' || x.step !== 'pm' || !x.holder) return false; return holderMe(x) || (x.holder.role === 'super' && myRole(x) === 'apm'); }
function qItem(id){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all).filter(function(y){ return s(y.id) === s(id); })[0] || null; } catch (e) { return null; } }

/* ── the server ── */
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'approval' }, body)) })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 160) }; } j.__status = r.status; return j; }); }, function(){ return { ok: false, error: 'No connection' }; });
}
function load(){
  S.loads++; S.busy = true; paint();
  return post({ op: 'trust_cfg' }).then(function(j){
    S.busy = false;
    if (j && j.ok) { S.cfg = j.cfg; S.rows = arr(j.rows); S.testing = !!j.testing; S.janEnd = s(j.janEnd); S.admin = !!j.admin && realAdmin(); S.err = ''; }
    else S.err = s(j && j.error) || 'Could not read 🤝 Trust.';
    paint(); return j;
  });
}
function save(set){
  if (!realAdmin()) { S.msg = 'Only an admin can change 🤝 Trust.'; paint(); return Promise.resolve(null); }
  S.sets++; S.busy = true; S.msg = 'Saving…'; paint();
  return post({ op: 'trust_set', set: set }).then(function(j){
    S.busy = false;
    S.msg = j && j.ok ? (j.errors && j.errors.length ? '⚠ ' + j.errors[0] : '✓ Saved') : '⚠ ' + (s(j && j.error) || 'Not saved — try again.');
    return load();
  });
}

/* ── the panel ── */
function dayL(iso){ var t = Date.parse(iso); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; } }
var AUD = [['customer', '👤 To customers'], ['sub', '🔧 To subs and suppliers'], ['internal', '🏢 Inside GrayCo']];
function rowH(r){
  var c = T(), adm = S.admin, auto = r.mode === 'auto';
  var lv = c ? c.LEVELS : ['super', 'pm', 'estimator', 'setter', 'office', 'admin'], LL = (c && c.LEVEL_L) || {};
  return '<div class="gtr-row" data-gtr-kind="' + esc(r.kind) + '">'
    + '<div class="gtr-l"><b>' + esc(r.label) + '</b>' + (r.suggest ? ' <span class="gtr-chip sg" title="≥ 20 approvals, ≥ 95 % without changes, over ≥ 14 days">💡 Could be Automatic</span>' : '') + (r.locked ? ' <span class="gtr-chip lk">🔒 Testing mode</span>' : '')
    + '<div class="gtr-m">' + esc(r.line) + '</div>'
    + (r.set && r.set.at ? '<div class="gtr-m">' + (r.set.mode === 'auto' ? 'Switched to Automatic' : 'Set to Ask each time') + ' ' + esc(dayL(r.set.at)) + ' by ' + esc(r.set.by) + '</div>' : '')
    + '<div class="gtr-m">For: ' + (adm ? '<select data-gtr-route="' + esc(r.kind) + '">' + lv.map(function(v){ return '<option value="' + v + '"' + (v === r.level ? ' selected' : '') + '>' + esc(LL[v] || v) + '</option>'; }).join('') + '</select>' : esc(LL[r.level] || r.level)) + '</div></div>'
    + '<div class="gtr-sw" role="group" aria-label="Mode">'
    + '<button type="button" class="gtr-b' + (!auto ? ' on' : '') + '" data-gtr-mode="ask" data-gtr-k="' + esc(r.kind) + '"' + (adm ? '' : ' disabled') + '>Ask each time</button>'
    + '<button type="button" class="gtr-b' + (auto ? ' on' : '') + '" data-gtr-mode="auto" data-gtr-k="' + esc(r.kind) + '"' + (adm && !r.locked ? '' : ' disabled') + '>Automatic</button></div></div>';
}
function html(){
  var c = T(), L = (S.cfg && S.cfg.limits) || (c && c.LIMITS) || { co: 10000, po: 10000, field: 500 };
  var h = '<div class="gtr" data-gtr="1"><h4>🤝 Trust <span class="gtr-m">— approvals are for what runs by itself; a person’s own click never needs one</span></h4>';
  h += '<div class="gtr-note">' + (S.testing ? '🧪 <b>Testing mode until ' + esc(dayL(S.janEnd)) + ':</b> every automatic action that talks to a customer stays “Ask each time”. Sub and inside actions follow their switch. ' : '')
    + '<b>Automatic</b> = no card: it runs, it is logged, and ↩ Undo works while it is held (quiet hours, data-entry mode). Still always a card: a PM’s own-lead claim, budgets, payroll and pay, money out, prices, legal papers, staff access.'
    + (S.admin ? '' : ' Only an admin can change these.') + '</div>';
  if (S.err) return h + '<div class="gtr-note warn">' + esc(S.err) + ' <button type="button" class="gtr-b" data-gtr-reload="1">Try again</button></div></div>';
  if (!S.rows.length) return h + '<div class="gtr-m">' + (S.busy ? 'Loading…' : 'Nothing to show.') + '</div></div>';
  h += '<div class="gtr-lim"><b>Limits</b> <label>Change orders up to $<input type="number" min="1" step="100" data-gtr-lim="co" value="' + esc(L.co) + '"' + (S.admin ? '' : ' disabled') + '></label>'
    + '<label>POs up to $<input type="number" min="1" step="100" data-gtr-lim="po" value="' + esc(L.po) + '"' + (S.admin ? '' : ' disabled') + '></label>'
    + '<label>Field (super) up to $<input type="number" min="1" step="50" data-gtr-lim="field" value="' + esc(L.field) + '"' + (S.admin ? '' : ' disabled') + '></label>'
    + (S.admin ? '<button type="button" class="gtr-b pri" data-gtr-limsave="1">Save limits</button>' : '') + '<div class="gtr-m">Over the limit, or over the job’s budget → an admin approves it.</div></div>';
  if (S.msg) h += '<div class="gtr-msg" role="status">' + esc(S.msg) + '</div>';
  AUD.forEach(function(a){
    var list = S.rows.filter(function(r){ return r.aud === a[0]; }); if (!list.length) return;
    var autoN = list.filter(function(r){ return r.mode === 'auto'; }).length, sg = list.filter(function(r){ return r.suggest; }).length;
    h += '<details class="gtr-g"' + (S.open[a[0]] ? ' open' : '') + ' data-gtr-aud="' + a[0] + '"><summary>' + esc(a[1]) + ' <span class="gtr-m">(' + autoN + ' Automatic · ' + (list.length - autoN) + ' Ask' + (sg ? ' · 💡 ' + sg : '') + ')</span></summary>' + list.map(rowH).join('') + '</details>';
  });
  var log = arr(S.cfg && S.cfg.log).slice(0, 8);
  if (log.length) h += '<div class="gtr-k">Recent changes</div>' + log.map(function(x){ var r = S.rows.filter(function(y){ return y.kind === x.kind; })[0]; return '<div class="gtr-m">' + esc(dayL(x.at)) + ' — ' + esc(x.by) + ': ' + esc(r ? r.label : x.kind) + ' ' + esc(x.what) + ' ' + esc(x.from) + ' → ' + esc(x.to) + '</div>'; }).join('');
  return h + '</div>';
}
function paint(){ var b = S.host; if (!b || !b.isConnected) return; css(); b.innerHTML = html(); }
function panel(host){ if (!host) return; S.host = host; S.msg = ''; paint(); load(); }

/* ── on the approval cards ── */
function rowLine(r){
  if (!r || r.src !== 'queue') return '';
  var x = qItem(r.id); if (!x) return '';
  var h = '';
  if (x.chainSay) h += '<div class="gtr-for" data-gtr-for="1">' + esc(x.chainSay) + (x.holder && x.status === 'waiting' ? ' · now: ' + esc(holderMe(x) ? 'you' : x.holder.name) : '') + (x.watch ? ' · 👀 on the watch list' : '') + '</div>';
  if ((x.trustAuto || x.byClick || x.trustRun) && x.status === 'scheduled') h += '<div class="gtr-for">' + (x.byClick ? '✋ Sent by ' + esc(x.byClick.name || x.byClick.email) + ' (their own click)' : '🤝 Ran by itself (trusted)') + ' — held until it may go. <button type="button" class="gtr-b" data-gtr-undo="' + esc(x.id) + '">↩ Undo</button></div>';
  return h;
}
function undo(id){
  S.undos++;
  return post({ op: 'trust_undo', id: id }).then(function(j){
    try { if (W._gcToast) W._gcToast(j && j.ok ? '↩ Undone — it waits on ✅ Approvals' : '⚠ ' + s(j && j.error)); } catch (e) {}
    try { if (W._gcCustApprovalsRefresh) W._gcCustApprovalsRefresh(); } catch (e) {}
    return j;
  });
}

/* ── events ── */
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var u = t.closest('[data-gtr-undo]'); if (u) { ev.preventDefault(); u.disabled = true; undo(u.getAttribute('data-gtr-undo')); return; }
  if (!S.host || !S.host.contains(t)) return;
  var m = t.closest('[data-gtr-mode]');
  if (m && !m.disabled) { var set = { mode: {} }; set.mode[m.getAttribute('data-gtr-k')] = m.getAttribute('data-gtr-mode'); save(set); return; }
  if (t.closest('[data-gtr-limsave]')) { var lim = {}; Array.prototype.forEach.call(S.host.querySelectorAll('[data-gtr-lim]'), function(i){ lim[i.getAttribute('data-gtr-lim')] = i.value; }); save({ limits: lim }); return; }
  if (t.closest('[data-gtr-reload]')) { load(); return; }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !S.host || !S.host.contains(t)) return;
  var k = t.getAttribute && t.getAttribute('data-gtr-route'); if (k) { var set = { route: {} }; set.route[k] = t.value; save(set); }
}, true);
D.addEventListener('toggle', function(ev){ var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-gtr-aud')) S.open[t.getAttribute('data-gtr-aud')] = t.open; }, true);

function css(){
  if (D.getElementById('gc-gtr-css')) return;
  var st = D.createElement('style'); st.id = 'gc-gtr-css';
  st.textContent = ':root{--gtr-bg:#fff;--gtr-tx:#0f172a;--gtr-mu:#64748b;--gtr-bd:#e2e8f0;--gtr-ac:#0f766e;--gtr-acb:#ccfbf1;--gtr-wa:#b45309;--gtr-wab:#fef3c7;--gtr-soft:#f8fafc}'
    + '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--gtr-bg:#111827;--gtr-tx:#f1f5f9;--gtr-mu:#94a3b8;--gtr-bd:#334155;--gtr-ac:#2dd4bf;--gtr-acb:#134e4a;--gtr-wa:#fbbf24;--gtr-wab:#422006;--gtr-soft:#1f2937}}'
    + ':root[data-theme="dark"]{--gtr-bg:#111827;--gtr-tx:#f1f5f9;--gtr-mu:#94a3b8;--gtr-bd:#334155;--gtr-ac:#2dd4bf;--gtr-acb:#134e4a;--gtr-wa:#fbbf24;--gtr-wab:#422006;--gtr-soft:#1f2937}'
    + '.gtr{margin:18px 0 6px;color:var(--gtr-tx);font:14px Arial,sans-serif}.gtr h4{margin:0 0 6px}.gtr-m{color:var(--gtr-mu);font-size:12.5px;font-weight:400}.gtr-k{font-weight:700;margin:12px 0 4px}'
    + '.gtr-note{background:var(--gtr-soft);border:1px solid var(--gtr-bd);border-radius:10px;padding:8px 10px;margin:6px 0 10px;font-size:13px}.gtr-note.warn{background:var(--gtr-wab);color:var(--gtr-wa)}'
    + '.gtr-g{border:1px solid var(--gtr-bd);border-radius:10px;margin:8px 0;background:var(--gtr-bg)}.gtr-g summary{cursor:pointer;padding:10px 12px;font-weight:700}'
    + '.gtr-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid var(--gtr-bd);padding:9px 12px}.gtr-l{flex:1 1 260px;min-width:0}'
    + '.gtr-sw{display:flex;border:1px solid var(--gtr-bd);border-radius:999px;overflow:hidden;flex:0 0 auto}.gtr-sw .gtr-b{border:0;border-radius:0;min-height:36px}'
    + '.gtr-b{border:1px solid var(--gtr-bd);background:var(--gtr-bg);color:var(--gtr-tx);border-radius:8px;padding:6px 11px;font:700 12.5px Arial,sans-serif;cursor:pointer;min-height:32px}.gtr-b.on{background:var(--gtr-ac);color:#fff}.gtr-b.pri{background:var(--gtr-ac);color:#fff;border-color:var(--gtr-ac)}.gtr-b[disabled]{opacity:.55;cursor:default}'
    + '.gtr-chip{border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700}.gtr-chip.sg{background:var(--gtr-acb);color:var(--gtr-ac)}.gtr-chip.lk{background:var(--gtr-soft);color:var(--gtr-mu);border:1px solid var(--gtr-bd)}'
    + '.gtr select,.gtr input{padding:5px 7px;border:1px solid var(--gtr-bd);border-radius:7px;background:var(--gtr-bg);color:var(--gtr-tx);font:13px Arial,sans-serif;max-width:100%}.gtr-lim{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:6px 0}.gtr-lim input{width:96px}'
    + '.gtr-msg{margin:6px 0;font-weight:700}.gtr-for{font-size:12.5px;color:var(--gtr-mu);margin:3px 0}'
    + '.apx-pmc{border:1px dashed var(--gtr-bd);border-radius:10px;margin:10px 0;padding:0 8px}.apx-pmc>summary{cursor:pointer;padding:10px 4px;font-weight:700}'
    + '@media (max-width:600px){.gtr-row{flex-direction:column;align-items:stretch}.gtr-sw{justify-content:stretch}.gtr-sw .gtr-b{flex:1}}';
  (D.head || D.documentElement).appendChild(st);
}

W._gcApprTrust = { panel: panel, load: load, save: save, rowLine: rowLine, inChain: inChain, holderMe: holderMe, waitsOnMe: waitsOnMe, myRole: myRole, undo: undo, css: css,
  state: function(){ return { loads: S.loads, sets: S.sets, undos: S.undos, rows: S.rows.length, testing: S.testing, admin: S.admin, err: S.err, msg: S.msg }; } };
try { console.log('[GC] 🤝 Trust + the approval chain (patch APPRTRUST): _gcApprTrust.state()'); } catch (e) {}
})();
