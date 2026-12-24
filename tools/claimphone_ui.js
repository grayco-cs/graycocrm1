/* ═══ patch CLAIMPHONE (__GC_PATCH_CLAIMPHONE__) — "Which number is the customer's?" on a claims@ lead ═══════════════
   The server fills the customer's phone in only when the claim mail leaves no doubt (netlify/functions/_lib/claimwho.js). Else the
   lead has no phone but the numbers of the mail (phoneAsk): one tap in the lead's panel picks the customer's. No phone = nothing is
   texted, so nothing goes out before a person picked. Drawn where the lead's panel draws the suggestion box (patch LEADHOLD).   */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_CLAIMPHONE__) return; W.__GC_PATCH_CLAIMPHONE__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function show(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function asks(l){ return l && !s(l.phone) ? arr(l.phoneAsk).filter(function(x){ return x && d10(x.v).length === 10; }) : []; }
function box(l){
  var q = asks(l); if (!q.length) return '';
  return '<div class="note" data-gclh-box data-gcph-box style="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:#fff7ed;color:#7c2d12;border:1px solid #fed7aa">📞 <b>Which number is the customer’s?</b><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px">'
    + q.map(function(x){ return '<button type="button" class="gcl-mv" data-gcph="' + esc(d10(x.v)) + '" data-lid="' + esc(l.id) + '" style="min-height:44px;text-align:left"><b>' + esc(show(x.v)) + '</b>' + (s(x.hint) ? '<br><span style="font-size:12px;font-weight:400">' + esc(x.hint) + '</span>' : '') + '</button>'; }).join('')
    + '<button type="button" class="gcl-mv" data-gcph="" data-lid="' + esc(l.id) + '" style="min-height:44px">None of these</button></div></div>';
}
function me(){ try { var u = W._gcMeUser ? W._gcMeUser() : W._gcCurrentUser ? W._gcCurrentUser() : null; return s(u && (u.name || u.email)); } catch (e) { return ''; } }
function pick(id, ph){
  var K = W._gcLeadsHubKit; if (!K || !K.setLeads) return Promise.resolve(false);
  var by = me() || 'Staff', at = new Date().toISOString(), hit = false;
  return Promise.resolve(K.setLeads(function(list){
    var i = -1; list.forEach(function(x, k){ if (x && s(x.id) === s(id)) i = k; }); if (i < 0 || !asks(list[i]).length) return null;
    var x = Object.assign({}, list[i]); x.phoneAsk = [];
    if (ph) { x.phone = show(ph); x._fe = Object.assign({}, x._fe || {}); x._fe.phone = { v: x.phone, at: at, by: by }; }
    x.activity = arr(x.activity).concat([{ type: 'note', text: ph ? 'Picked the customer’s number: ' + show(ph) : 'None of the numbers in the mail is the customer’s', at: at, by: by }]).slice(-200);
    x.updatedAt = at; list[i] = x; hit = true; return list;
  })).then(function(ok){ return !!(ok && hit); });
}
function wrap(){
  var H = W._gcLeadHold; if (!H || typeof H.drawer !== 'function') return false; if (H.drawer.__gcph) return true;
  var f = H.drawer; H.drawer = function(l){ return box(l) + f.apply(this, arguments); }; H.drawer.__gcph = true; return true;
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-gcph]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation(); if (t.disabled) return; t.disabled = true;
  pick(t.getAttribute('data-lid'), t.getAttribute('data-gcph')).then(function(ok){
    if (!ok) { t.disabled = false; return; }
    try { var H = W._gcLeadsHub; if (H && H.ui && H.ui().open && H.open) H.open(H.ui().open); else if (H && H.redraw) H.redraw(); } catch (x) {}
    var b = t.closest('[data-gcph-box]'); if (b && b.isConnected) b.remove();
  });
}, true);
wrap();
W._gcClaimPhone = { box: box, asks: asks, pick: pick };
})();
