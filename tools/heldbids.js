<script id="gc-patch-heldbids">
/* patch HELDBIDS (owner 12/23: "we got the email from bids … for Mt Juliet but I don't see it on my CRM"): an e-mail to bids@ / leads@ from
   someone the CRM has not met is held, and only ⚙ Admin → 🛡 Security showed it. Admins now see it on the Leads page: who, the subject, and
   "Let it in" (the sender is known from then on and the e-mail becomes a lead) or "Not a bid" (kept in Security, archived).
   The list comes with the Leads page's own load (bid-inbox ?leads=1, admins only); no new call, no timer. */
(function(W){
'use strict';
var D = W.document, L = [], BUSY = '', MSG = '';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function inner(){
  if (!L.length) return MSG ? '<div style="padding:8px 12px;font-size:13px;color:#166534">' + esc(MSG) + '</div>' : '';
  var b = 'min-height:36px;padding:6px 14px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;';
  return '<div role="region" aria-label="E-mails from new senders" style="border:1px solid #f59e0b;background:#fffbeb;color:#1f2937;border-radius:10px;padding:10px 12px;margin:0 0 10px">'
    + '<b style="font-size:14px">📨 ' + (L.length === 1 ? 'An e-mail from a new sender is waiting' : L.length + ' e-mails from new senders are waiting') + '</b>'
    + L.slice(0, 5).map(function(x){ var off = BUSY === x.id ? ' disabled' : '';
      return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px"><div style="flex:1 1 220px;min-width:0;overflow-wrap:anywhere;font-size:13px"><b>' + esc(x.subject || '(no subject)') + '</b><br>' + esc(x.name ? x.name + ' · ' + x.from : x.from) + '</div>'
        + '<button type="button" data-gchb-in="' + esc(x.id) + '"' + off + ' style="' + b + 'border:0;background:#2563eb;color:#fff">' + (off ? 'One moment…' : 'Let it in') + '</button>'
        + '<button type="button" data-gchb-no="' + esc(x.id) + '"' + off + ' style="' + b + 'border:1px solid #cbd5e1;background:#fff;color:#1f2937">Not a bid</button></div>'; }).join('')
    + (L.length > 5 ? '<div style="margin-top:8px;font-size:12px">' + (L.length - 5) + ' more show here after these.</div>' : '') + (MSG ? '<div style="margin-top:8px;font-size:13px">' + esc(MSG) + '</div>' : '') + '</div>';
}
function html(){ return '<div data-gchb>' + inner() + '</div>'; }
function paint(){ [].forEach.call(D.querySelectorAll('[data-gchb]'), function(e){ e.innerHTML = inner(); }); }
function set(l){ if (BUSY) return; L = Array.isArray(l) ? l.filter(function(x){ return x && x.id; }) : []; paint(); }
/* the page may still be busy with its own first load (refresh says false): a few more tries, then the normal check picks it up */
function again(n){ var F = W._gcLeadInbox; if (!F || typeof F.refresh !== 'function' || n > 8) return; Promise.resolve(F.refresh()).then(function(r){ if (r === false) W.setTimeout(function(){ again(n + 1); }, 3000); }, function(){}); }
function act(id, op){
  if (BUSY) return Promise.resolve(false); BUSY = id; MSG = ''; paint();
  return W.fetch('/.netlify/functions/mailguard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op, id: id }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { ok: r.ok && j.ok !== false, e: s(j.error) }; }); }, function(){ return { ok: false, e: 'No connection — try again.' }; })
    .then(function(r){ BUSY = ''; if (r.ok || /already handled/i.test(r.e)) { L = L.filter(function(x){ return x.id !== id; }); MSG = op === 'approve' ? '✓ It is in. The lead shows here in a moment.' : '✓ Put away (kept in Security).'; if (op === 'approve') again(0); } else MSG = r.e || 'That did not work — try again.'; paint(); return r.ok; });
}
D.addEventListener('click', function(e){ var t = e.target && e.target.closest ? e.target.closest('[data-gchb-in],[data-gchb-no]') : null; if (!t) return; e.preventDefault(); e.stopPropagation(); var i = t.getAttribute('data-gchb-in'); act(i || t.getAttribute('data-gchb-no'), i ? 'approve' : 'archive'); }, true);
W._gcHeldBids = { html: html, set: set, act: act, list: function(){ return L.slice(); } };
})(window);
</script>
