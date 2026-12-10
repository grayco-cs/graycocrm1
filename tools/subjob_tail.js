/* patch SUBJOB (owner 12/10): "i added sub here it should put the job in their portal, it made an auto pop up email i dont want
   that, i just want it in their portal"
   1. The job's Subs & Vendors form no longer opens a Gmail compose by itself after "Add to Project" (the old 800 ms auto-open of the
      scope e-mail). The row's ✉️ stays: e-mailing is a tap, never automatic. Adding from the form sends the sub nothing (no
      "You've been added" notice either) — the job just goes in their portal.
   2. The row is tied to the sub's record so the job is in their portal: the record id first, then the e-mail (one sub only), then
      the exact name (the shared rules of window._gcSubJobs). Adding, changing the status or ticking Select / Award all tie it.
      Status "Removed" archives the row (the job leaves their portal; never deleted); another status brings it back.
   3. Each row says where it stands: "In their portal", "Not on the portal yet — 📨 Invite" (no portal login yet; the tap opens the
      🔗 link sheet — nothing is sent by itself), or "Not tied to a sub in the Subs list". One check per sub per page load
      (portal-access s-link op 'account'), no timers.
   Console: window._gcSubJob.state() */
(function(){
'use strict';
var W = window, D = document;
if (W._gcSubJob) return;
var MARK = '__GC_PATCH_SUBJOB__';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function okEmail(e){ return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(e)); }
function SJ(){ return W._gcSubJobs || null; }
function H(){ return W._gcSubHub || null; }
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: new Date().toISOString(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }

/* the sub a row / form belongs to: record id → e-mail (exactly one sub) → exact name */
function byEmail(email){
  var j = SJ(), e = low(email); if (!j || !okEmail(e)) return null;
  var out = [];
  j.subs().filter(function(x){ return x && (low(x.email) === e || low(x.contactEmail) === e); }).forEach(function(x){
    var k = out.findIndex(function(o){ return j.sameSub(o, x); });
    if (k < 0) out.push(x); else if (/^SBP/.test(s(out[k].id)) && !/^SBP/.test(s(x.id))) out[k] = x;   /* the CRM record stands for the person */
  });
  return out.length === 1 ? out[0] : null;
}
function match(row){
  var j = SJ(); if (!j || !row) return null;
  var id = s(row.subId || row.vendorId);
  if (id) return j.subById(id) || null;
  return byEmail(row.email) || j.exactSub(row.name) || null;
}
function link(row){
  if (!row || s(row.subId) || s(row.vendorId)) return row;
  var sb = match(row); if (!sb) return row;
  log('link', { subId: s(sb.id) });
  return Object.assign({}, row, { subId: s(sb.id) });
}
/* the status select on a row */
function status(row, value, by){
  var j = SJ(); if (!j) return Object.assign({}, row, { status: value });
  if (/^removed/i.test(s(value))) return j.isRemoved(row) ? row : j.archive(Object.assign({}, row), by);
  var r = j.isRemoved(row) ? j.revive(Object.assign({}, row), by, value) : Object.assign({}, row, { status: value });
  return link(r);
}

/* has the sub a portal login? (one check per sub per page load) */
var ACCT = {};
function check(id){
  if (ACCT[id]) return;
  ACCT[id] = { state: 'checking' };
  var h = H(); if (!h || !h.api) { ACCT[id] = { state: 'unknown' }; return; }
  h.api({ action: 's-link', subId: id, op: 'account' }).then(function(r){
    ACCT[id] = r && r.ok ? { state: r.data && r.data.account ? 'yes' : 'no' } : { state: 'unknown' };
    log('account', { subId: id, state: ACCT[id].state });
    paint(id);
  }, function(){ ACCT[id] = { state: 'unknown' }; });
}
function noteHtml(row){
  var j = SJ(); if (!j || !row || j.isRemoved(row) || /reject|declin/i.test(s(row.status))) return '';
  var sb = match(row);
  if (!sb) return '<span class="gcsjb-n gcsjb-warn">Not tied to a sub in the Subs list — not in any portal</span>';
  var id = s(sb.id), a = ACCT[id];
  if (!a) { check(id); a = ACCT[id]; }
  if (a.state === 'yes') return '<span class="gcsjb-n gcsjb-ok">✓ In their portal</span>';
  if (a.state === 'no') return '<span class="gcsjb-n gcsjb-warn">Not on the portal yet — <button type="button" class="gcsjb-inv" data-gcsjb="invite" data-sub="' + esc(id) + '">📨 Invite</button></span>';
  return '';
}
function paint(id){
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcsjb-row]'), function(el){
    if (el.getAttribute('data-gcsjb-sub') !== id) return;
    var rid = el.getAttribute('data-gcsjb-row'), row = null;
    try { (W._crm && W._crm.projects || []).some(function(p){ return (p.subs || []).some(function(r){ if (r && s(r.id) === rid) { row = r; return true; } return false; }); }); } catch (e) {}
    var html = row ? noteHtml(row) : '';
    if (el.innerHTML !== html) el.innerHTML = html;
  });
}
function css(){
  if (D.getElementById('gcsjb-css')) return;
  var st = D.createElement('style'); st.id = 'gcsjb-css';
  st.textContent = '.gcsjb-n{display:block;font-size:10px;margin-top:2px;font-weight:600}.gcsjb-ok{color:#0f766e}.gcsjb-warn{color:#8a5a00}'
    + '.gcsjb-inv{background:#fff;color:#0f766e;border:1px solid #0f766e;border-radius:5px;padding:1px 6px;font:700 10px inherit;font-family:inherit;cursor:pointer;margin-left:2px}';
  D.head.appendChild(st);
}
function rowNote(e, row){
  try {
    css();
    var sb = match(row), html = noteHtml(row);
    return e.jsx('div', { 'data-gcsjb-row': s(row && row.id), 'data-gcsjb-sub': sb ? s(sb.id) : '', dangerouslySetInnerHTML: { __html: html } });
  } catch (x) { return null; }
}

D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcsjb="invite"]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var j = SJ(), h = H(), sb = j && j.subById(b.getAttribute('data-sub'));
  if (!sb) return;
  if (j.canStaff && !j.canStaff()) { if (h && h.toast) h.toast('Only an admin, the office or a PM invites a sub to the portal.', true); return; }
  log('invite', { subId: s(sb.id) });
  if (h && h.link) return h.link(sb, null);   /* the 🔗 link sheet: the person picks e-mail / text / copy — nothing goes by itself */
}, true);

/* the form: e-mail ties the row before the exact name; adding sends the sub nothing */
function wire(){
  var j = SJ(); if (!j || j.__sjbWired) return !!j;
  var lf = j.linkForm;
  j.linkForm = function(Bt){
    var f = Object.assign({}, Bt);
    if (!s(f.subId)) { var sb = byEmail(f.email); if (sb) f.subId = s(sb.id); }
    return lf ? lf(f) : f;
  };
  j.formSaved = function(pid, row, isNew){ log('form-saved', { pid: pid, subId: s(row && row.subId), isNew: !!isNew, sent: false }); };
  j.__sjbWired = true;
  return true;
}
wire();
if (!SJ()) D.addEventListener('DOMContentLoaded', wire);

W._gcSubJob = { MARK: MARK, match: match, link: link, status: status, rowNote: rowNote, noteHtml: noteHtml, byEmail: byEmail, wire: wire,
  state: function(){ return { log: LOG.slice(-30), acct: ACCT, wired: !!(SJ() && SJ().__sjbWired) }; } };
try { console.log('[GC] 👷 job subs → their portal, no automatic e-mail (patch SUBJOB) — _gcSubJob.state()'); } catch (e) {}
})();
