/* __GC_PATCH_APPRFAST2__ — ✅ Approvals: 🚫 Spam — archive and ⛔ Block sender on a lead card (owner 12/11).
   Owner 12/11 (✅ Approvals, a "First e-mail to a new lead" card that was an SEO pitch from Orlando on gmail): "slow and lags"; and on a
   marketing vendor's card: "want to be able to block someone from sending more than 1 or any duplicates. I've seen this lead a lot".
     • 🚫 Spam — archive (Admin / Office, by role) on any approval tied to a lead: the card closes, nothing is sent (ever), the lead is
       archived as a sales pitch and kept in Leads → 🧹 Sales & spam → 🚫 Spam / solicitations, where "Not spam" restores it.
     • ⛔ Block sender (Admin / Office) on a lead card and in the lead window: this e-mail, this phone or the whole domain (a domain only
       for a business address — never gmail / yahoo / outlook …). A known customer's or staff's phone is refused (the server checks).
       Every open lead and card from that sender is archived at once: "⛔ Blocked — N leads archived" with ↩ Undo.
     • ⛔ Blocked senders (unblock) in ⚙ Lead settings and in 🧹 Sales & spam.
   No pop-ups, no timers of its own, nothing sent to a customer. Server: portal.js op 'spam', salesblock.js act blocksender / undoblock. */
(function(){
'use strict';
if (window.__GC_PATCH_APPRFAST2__) return; window.__GC_PATCH_APPRFAST2__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var FN = '/.netlify/functions/salesblock';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function warn(e){ try { console.warn('[GC] APPRFAST2', e); } catch (x) {} }
/* free / personal mail: never offered as a domain block (the server refuses it too) */
var FREE = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|charter|cox|protonmail|proton|gmx|mail|zoho|yandex)\.(com|net|me|co\.uk|de|ru)$/i;
/* Admin or Office, by role (the same test as Sales & spam) */
function canAct(){
  try { if (W._gcRP && W._gcRP.status) { var st = W._gcRP.status(); if (st && st.viewAs) return false; } } catch (e) {}
  try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {}
  try { if (W._gcApOfficeMe && W._gcApOfficeMe()) return true; } catch (e) {}
  try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; }
}
function leadTied(x){ var m = (x && x.meta) || {}; return !!x && (s(x.kind) === 'lead_first_contact' || !!s(m.leadId) || /^(LEADIN-|LI-)/.test(s(x.jobId))); }
function senderOf(x){
  var m = (x && x.meta) || {}, sms = x && x.channel === 'sms';
  var email = low(m.email || (sms ? '' : x && x.to)), phone = d10(m.phone || (sms ? x && x.to : ''));
  var dom = email.indexOf('@') > 0 ? email.slice(email.indexOf('@') + 1) : '';
  return { email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) ? email : '', phone: phone.length === 10 ? phone : '', domain: dom && !FREE.test(dom) && !/(^|\.)grayco-cs\.com$/.test(dom) ? dom : '' };
}
function api(q, body){
  return W.fetch(FN + q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), cache: 'no-store' })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 200) }; } j.__status = r.status; return j; }); }, function(e){ return { error: 'Cannot reach the server (' + e.message + ').' }; });
}
function host(){
  var h = D.getElementById('apf-toasts'); if (h) return h;
  h = D.createElement('div'); h.id = 'apf-toasts'; h.setAttribute('data-gc-keep', '1');
  h.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-direction:column;gap:6px;align-items:center;max-width:94vw;font:600 14px Inter,Arial,sans-serif';
  D.body.appendChild(h); return h;
}
function toast(msg, bad, undo){
  try {
    var t = D.createElement('div'); t.className = 'apf-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button" data-apf-undo="1">↩ Undo</button>' : '');
    if (undo) t.querySelector('[data-apf-undo]').onclick = function(){ t.remove(); undo(); };
    host().appendChild(t); ST.call(W, function(){ t.remove(); }, undo ? 12000 : 4500);
  } catch (e) { warn(e); }
}
function redraw(){ try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) { warn(e); } }
function reload(){
  try { if (typeof W._gcApprovalsRefresh === 'function') W._gcApprovalsRefresh(); } catch (e) {}
  try { if (W._gcLeadInbox && W._gcLeadInbox.refresh) W._gcLeadInbox.refresh(); } catch (e) {}
  ST.call(W, redraw, 400);
}
/* the CRM lead of an approval (lead id, inbox id, then the e-mail) */
function crmLeadOf(x){
  var m = (x && x.meta) || {}, L = arr((W._crm || {}).leads), ids = [];
  [s(m.leadId), s(x && x.jobId), s(x && x.pid)].filter(Boolean).forEach(function(i){ ids.push(i); if (/^LI-/.test(i)) ids.push('LEADIN-' + i.slice(3)); if (/^LEADIN-/.test(i)) ids.push('LI-' + i.slice(7)); });
  return L.filter(function(z){ return z && !z.deleted && (ids.indexOf(s(z.id)) >= 0 || (!!s(z.inboxId) && ids.indexOf(s(z.inboxId)) >= 0)); })[0] || null;
}
/* the CRM lead goes to 🧹 Sales & spam at once (the same fields the Sales & spam sync writes, so "Not spam" puts it back) */
function archiveLead(l, why, inboxId){
  var H = W._gcLeadsHub, C = W._gcLeadWatchCore; if (!l || !H || typeof H.patchLead !== 'function' || !C || typeof C.notLeadFields !== 'function') return;
  var me = ''; try { me = s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var at = new Date().toISOString();
  try {
    Promise.resolve(H.patchLead(s(l.id), function(x){
      if (x.archived) return;
      var was = { stage: s(x.stage), pm: s(x.pm), pmEmail: s(x.pmEmail), estimator: s(x.estimator), estimatorEmail: s(x.estimatorEmail), apm: s(x.apm), inboxState: s(x.inboxState) };
      Object.assign(x, C.notLeadFields(x, 'moved to 🧹 Sales & spam (' + why.slice(0, 200) + ')', { name: 'Sales & spam filter', email: me }, Date.now()), { sgKind: 'sales', spamMove: { at: at, by: 'Sales & spam filter', why: why.slice(0, 300), inboxId: s(inboxId || l.inboxId), was: was } });
      x.activity = arr(x.activity).concat([{ id: 'APF_' + x.id + '_' + Date.now().toString(36), at: at, by: me || 'Sales & spam filter', type: 'system', text: '🚫 ' + why.slice(0, 200) + '. Archived (not deleted), nothing sent. If it is a real customer: Leads → 🧹 Sales & spam → "Not spam".' }]).slice(-200);
    })).catch(warn);
  } catch (e) { warn(e); }
}

/* ── the card's buttons (drawn by the Approvals tab: b registers the action) ── */
var OPEN = {}, BUSY = {};
function btns(r, b, x){
  if (!r || !x || r.src !== 'queue' || x.status !== 'waiting' || !leadTied(x) || !canAct()) return '';
  return b('apfspam', { l: BUSY[r.key] === 'spam' ? 'Archiving…' : '🚫 Spam — archive', f: function(){ spam(r, x); } }, 'dn apf-spam')
    + b('apfblk', { l: OPEN[r.key] ? '⛔ Block sender ▴' : '⛔ Block sender', f: function(){ if (OPEN[r.key]) delete OPEN[r.key]; else OPEN[r.key] = 1; redraw(); } }, 'op apf-blk');
}
function box(r, b, x){
  if (!r || !x || !OPEN[r.key] || !canAct()) return '';
  var w = senderOf(x), h = '';
  if (w.email) h += b('apfbe', { l: '⛔ This e-mail: ' + w.email, f: function(){ go({ email: w.email }, r); } }, 'dn');
  if (w.phone) h += b('apfbp', { l: '⛔ This phone: ' + tidy(w.phone), f: function(){ go({ phone: w.phone }, r); } }, 'dn');
  if (w.domain) h += b('apfbd', { l: '⛔ Whole domain: @' + w.domain, f: function(){ go({ domain: w.domain }, r); } }, 'dn');
  h += b('apfbx', { l: 'Cancel', f: function(){ delete OPEN[r.key]; redraw(); } }, 'op');
  return '<div class="apf-box" data-apf-box="' + esc(r.key) + '"><b>⛔ Block who?</b> <span>Their next e-mails, forms and texts never become a lead or a card and get no reply. Every open lead and card from them is archived now (↩ Undo).'
    + (!w.domain && w.email ? ' A free e-mail service (gmail, yahoo …) is never blocked as a whole domain.' : '') + '</span><div class="apx-bs">' + h + '</div></div>';
}
function spam(r, x){
  if (BUSY[r.key] || typeof W._gcApprovalAct !== 'function') return;
  BUSY[r.key] = 'spam'; redraw();
  var l = crmLeadOf(x);
  Promise.resolve(W._gcApprovalAct(s(x.id), 'spam', {})).then(function(j){
    delete BUSY[r.key];
    if (j && j.ok) {
      archiveLead(l, '🚫 Sales pitch / spam — archived from ✅ Approvals', j.leadId);
      toast('🚫 Archived as spam — nothing was sent. To undo: Leads → 🧹 Sales & spam → 🚫 Spam / solicitations → Not spam.');
      try { if (W._gcApprCount && W._gcApprCount.trim) W._gcApprCount.trim(); } catch (e) {}
      reload();
    } else { toast('Not archived: ' + s(j && j.error || 'try again'), true); redraw(); }
  }, function(){ delete BUSY[r.key]; toast('Not archived — no connection.', true); redraw(); });
}
function go(who, r){
  if (r) delete OPEN[r.key];
  var label = who.email || (who.phone ? tidy(who.phone) : '@' + who.domain);
  return api('?act=blocksender', who).then(function(o){
    if (o && o.ok) {
      var a = o.archived || {}, n = +a.leads || 0, c = +a.cards || 0;
      toast('⛔ Blocked ' + label + ' — ' + n + ' lead' + (n === 1 ? '' : 's') + ' archived' + (c ? ', ' + c + ' card' + (c === 1 ? '' : 's') + ' closed' : ''), false, function(){ undo(o.undo, label); });
      reload();
    } else toast(s(o && o.error) || 'Not blocked.', true);
    redraw(); return o;
  });
}
function undo(u, label){
  api('?act=undoblock', { undo: u }).then(function(o){
    if (o && o.ok) { var rs = o.restored || {}; toast('↩ Unblocked ' + label + ' — ' + (+rs.leads || 0) + ' lead(s), ' + (+rs.cards || 0) + ' card(s) back.'); reload(); }
    else toast('Undo did not go through: ' + s(o && o.error), true);
  });
}

/* ── the lead window: ⛔ Block sender opens the same choice (the old one-tap block asked in a browser pop-up) ── */
function leadById(id){ return arr((W._crm || {}).leads).filter(function(l){ return l && s(l.id) === s(id); })[0] || null; }
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var lb = t.closest('[data-gcsb-lead]');
  if (lb) {
    ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    if (!canAct()) return;
    var id = ''; try { id = W._gcLeadsHub.ui().open; } catch (e) {}
    var l = leadById(id), wrap = lb.parentNode; if (!l || !wrap) return;
    var em = low(l.email || (l.contact && l.contact.email)), x = { channel: 'email', to: em, meta: { email: em, phone: l.smsFrom || l.phone || (l.contact && l.contact.phone) } }, w = senderOf(x);
    var old = wrap.querySelector('.apf-box'); if (old) { old.remove(); return; }
    var bx = D.createElement('div'); bx.className = 'apf-box';
    bx.innerHTML = '<b>⛔ Block who?</b> <span>Their next e-mails, forms and texts never become a lead; their open leads are archived now (↩ Undo).</span><div class="apx-bs">'
      + (w.email ? '<button type="button" class="apx-b dn" data-apf-lb="email">⛔ This e-mail: ' + esc(w.email) + '</button>' : '')
      + (w.phone ? '<button type="button" class="apx-b dn" data-apf-lb="phone">⛔ This phone: ' + esc(tidy(w.phone)) + '</button>' : '')
      + (w.domain ? '<button type="button" class="apx-b dn" data-apf-lb="domain">⛔ Whole domain: @' + esc(w.domain) + '</button>' : '')
      + '<button type="button" class="apx-b op" data-apf-lb="x">Cancel</button></div>';
    bx.onclick = function(e2){ var k = e2.target && e2.target.getAttribute && e2.target.getAttribute('data-apf-lb'); if (!k) return; bx.remove(); if (k === 'x') return; var q = {}; q[k] = w[k]; go(q, null); };
    wrap.appendChild(bx);
    return;
  }
}, true);

/* ── ⛔ Blocked senders: in ⚙ Lead settings (admins) and in 🧹 Sales & spam (the office too) ── */
function blockedSection(parent, before){
  if (!parent || parent.querySelector(':scope > [data-apf-blocked]')) return;
  var d = D.createElement('details'); d.setAttribute('data-apf-blocked', '1'); d.setAttribute('data-gc-keep', '1'); d.style.cssText = 'margin:8px 0;padding:8px 10px;border:1px solid #fecaca;border-radius:10px;background:#fff7f7';
  d.innerHTML = '<summary style="cursor:pointer;font-weight:800;color:#991b1b">⛔ Blocked senders</summary><div data-apf-bl style="margin-top:8px">Loading…</div>';
  d.addEventListener('toggle', function(){ if (d.open && W._gcSalesBlock && W._gcSalesBlock.render) { try { W._gcSalesBlock.render(d.querySelector('[data-apf-bl]')); } catch (e) { warn(e); } } });
  parent.insertBefore(d, before || null);
}
function wrapSettings(){
  var LS = W._gcLeadSettings; if (!LS || typeof LS.open !== 'function' || LS.open.__apf) return;
  var o = LS.open, w = function(){ var r = o.apply(this, arguments); try { var b = D.querySelector('#gcl-settings .gcl-set-body'); if (b && canAct()) blockedSection(b, b.firstChild); } catch (e) { warn(e); } return r; };
  w.__apf = true; LS.open = w;
}
W.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  if (t.closest('[data-gcl-settings]')) ST.call(W, wrapSettings, 0);
  if (t.closest('[data-gcsb="open"]')) ST.call(W, function(){ var b = D.querySelector('#gcsb-ov .bx'); if (b && canAct()) blockedSection(b, null); }, 60);
}, true);
wrapSettings();

var css = D.createElement('style'); css.id = 'apf-css';
css.textContent = '.apf-box{margin-top:8px;padding:8px 10px;border:1px solid #fca5a5;border-radius:10px;background:#fff5f5;font-size:13px;color:#7f1d1d;box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}'
  + '.apf-box span{color:#57534e}.apf-box .apx-b{min-height:40px}'
  + '.apx-b.dn.apf-spam{border-color:#dc2626;color:#b91c1c;background:#fff}'
  + '.apf-toast{display:flex;gap:10px;align-items:center;background:#14532d;color:#fff;padding:10px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.3)}.apf-toast.bad{background:#7f1d1d}'
  + '.apf-toast button{background:#fff;color:#14532d;border:none;border-radius:7px;padding:5px 10px;font-weight:800;cursor:pointer}'
  + '.apx-sbf{display:flex;flex-direction:column;gap:6px;margin-top:6px}.apx-sbf label{display:flex;flex-direction:column;gap:2px;font-size:12px;color:#475569}'
  + '.apx-sbf input,.apx-sbf textarea{padding:8px;border:1px solid #cbd5e1;border-radius:8px;font:14px Arial,sans-serif;box-sizing:border-box;width:100%}';
(D.head || D.documentElement).appendChild(css);

/* one global search at a time: opening the search again brings the open one forward instead of a second box on top of it */
(function(){
  var US = W._gcUniversalSearch; if (typeof US !== 'function' || US.__apf) return;
  var w = function(){
    try { if (W._gcOnePickerClose) W._gcOnePickerClose(); } catch (e) {}
    var ins = D.querySelectorAll('#_usInput'); if (ins.length) { var ov = ins[ins.length - 1].closest('._gcSheetOv'); if (ov) { try { D.body.appendChild(ov); /* patch SEARCHFRONT: on top of what covers it */ ins[ins.length - 1].focus(); } catch (e) {} return; } }
    return US.apply(this, arguments);
  };
  w.__apf = true; W._gcUniversalSearch = w;
})();
W._gcApprFast = { btns: btns, box: box, sender: senderOf, block: go, free: function(d){ return FREE.test(low(d)); } };
try { console.log('[GC] ✅ Approvals: 🚫 Spam — archive · ⛔ Block sender (patch APPRFAST2)'); } catch (e) {}
})();
