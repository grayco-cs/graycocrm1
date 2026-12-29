/* patch HELDBILL (owner 12/28: "I'm not sure these got into our CRM or not"): a bill e-mailed to invoices@ / receipts@ by somebody the CRM has not
   met is held, and only ⚙ Admin → 🛡 Security showed it. Admins now see it in ✅ Approvals and under 📥 Possible invoices from e-mail: who, the
   subject, when, has a file, and "Let it in" (the sender is known from then on; the bill goes on through the normal reading to the bills to approve)
   or "Not a bill" (put away, kept in Security). Mail held for a real danger is not in this list (heldBills in _lib/mailguard.js).
   The list rides on the reads that are there already (bid-inbox ?moneymail=1 and ?invmail=1, admins only): no new call, no timer, no message to anyone. */
(function(W){
'use strict';
if (W._gcHeldBills) return;
var D = W.document, L = [], BUSY = '', MSG = '', GONE = {};
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function admin(){ try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function when(v){ var d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function list(){ return admin() ? L.filter(function(x){ return !GONE[x.id]; }) : []; }
function line(x){ return (x.name ? x.name + ' · ' + x.from : x.from) + ' · ' + when(x.at) + ' · ' + (x.files ? (x.files === 1 ? 'has a file' : 'has ' + x.files + ' files') : 'no file') + ' · to ' + (x.box === 'receipts' ? 'receipts@' : 'invoices@'); }
function fresh(){ try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} paint(); }
function feed(l){ if (l === undefined) return; var n = arr(l).filter(function(x){ return x && x.id; }), a = L.map(function(x){ return x.id; }).join(), b = n.map(function(x){ return x.id; }).join(); L = n; wrapSet(); if (a !== b) fresh(); else paint(); }
/* the server's own actions (the same as ⚙ Admin → 🛡 Security: approve = release + remember the sender, archive = put away) */
function act(id, op){
  if (BUSY || !admin()) return Promise.resolve(false); BUSY = id; MSG = ''; paint();
  return W.fetch('/.netlify/functions/mailguard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op, id: id }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { ok: r.ok && j.ok !== false, e: s(j.error) }; }); }, function(){ return { ok: false, e: 'No connection. Try again.' }; })
    .then(function(r){ BUSY = ''; var ok = r.ok || /already handled/i.test(r.e);
      if (ok) { GONE[id] = 1; MSG = op === 'approve' ? '✓ It is in. The bill shows with the bills to approve in a moment.' : '✓ Put away (kept in Security).'; if (op === 'approve') { bills(); ST.call(W, bills, 6000); } }
      else MSG = r.e || 'That did not work. Try again.';
      fresh(); return ok; });
}
function bills(){ try { if (W._gcMoneyMail && W._gcMoneyMail.pull) W._gcMoneyMail.pull(true); } catch (e) {} }   /* once now and once after the reading: a person pressed */
/* ✅ Approvals: one row each, and the count behind the badge */
function rows(sc){
  if (sc && sc.kind && sc.kind !== 'admin') return [];
  return list().map(function(x){ return { key: 'heldbill:' + x.id, drop: 'td:held_' + x.id, id: x.id, src: 'bp', group: 'other', kind: 'heldbill', kindL: 'Bill from a new sender', icon: '📨',
    title: (s(x.subject) || '(no subject)').slice(0, 90), pid: '', job: '', pm: '', step: 'me', waits: 'an admin', since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: line(x),
    approve: { l: 'Let it in', f: function(){ return act(x.id, 'approve'); } }, coiDeny: { l: 'Not a bill', f: function(){ return act(x.id, 'archive'); } }, open: null, edit: null, doc: null }; });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcHeldBill) return;
  var w = function(){ var r = f.apply(this, arguments);
    try { var l = list(); if (!r || !r.groups || !l.length) return r; var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
      l.forEach(function(x){ var id = 'held_' + x.id; if (have[id]) return; n++; g.push({ id: id, title: '📨 Bill from a new sender: ' + (s(x.subject) || '(no subject)').slice(0, 80), sub: line(x), act: { l: 'Review', f: function(){ try { W._setView('approvals'); } catch (e) {} } } }); });
      if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + (n === 1 ? ' bill' : ' bills') + ' from a new sender'; } } catch (e) {}
    return r; };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcHeldBill = true; W._gcApprovalSet = w; try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
}
/* 📥 Possible invoices from e-mail: the same ones on top of that list */
function inner(){
  var l = list(), b = 'min-height:36px;padding:6px 14px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;'; if (!l.length) return MSG ? '<div style="padding:6px 0;font-size:13px;color:#86efac">' + esc(MSG) + '</div>' : '';
  return '<div role="region" aria-label="Bills from new senders" style="border:1px solid #f59e0b;background:#fffbeb;color:#1f2937;border-radius:10px;padding:10px 12px;margin:4px 0 10px"><b style="font-size:14px;color:#1f2937">📨 ' + (l.length === 1 ? 'A bill from a new sender is waiting' : l.length + ' bills from new senders are waiting') + '</b>'
    + l.slice(0, 10).map(function(x){ var off = BUSY === x.id ? ' disabled' : '';
      return '<div data-gchl="' + esc(x.id) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px"><div style="flex:1 1 220px;min-width:0;overflow-wrap:anywhere;font-size:13px"><b style="color:#1f2937">' + esc(x.subject || '(no subject)') + '</b><br>' + esc(line(x)) + '</div>'
        + '<button type="button" data-gchl-in="' + esc(x.id) + '"' + off + ' style="' + b + 'border:0;background:#2563eb;color:#fff">' + (off ? 'One moment…' : 'Let it in') + '</button><button type="button" data-gchl-no="' + esc(x.id) + '"' + off + ' style="' + b + 'border:1px solid #cbd5e1;background:#fff;color:#1f2937">Not a bill</button></div>'; }).join('')
    + (MSG ? '<div style="margin-top:8px;font-size:13px">' + esc(MSG) + '</div>' : '') + '</div>';
}
function html(){ return '<div data-gchl-box>' + inner() + '</div>'; }
function paint(){ [].forEach.call(D.querySelectorAll('[data-gchl-box]'), function(e){ var h = inner(); if (e.__h !== h) { e.__h = h; e.innerHTML = h; } }); }
D.addEventListener('click', function(e){ var t = e.target && e.target.closest ? e.target.closest('[data-gchl-in],[data-gchl-no]') : null; if (!t) return; e.preventDefault(); e.stopPropagation(); var i = t.getAttribute('data-gchl-in'); act(i || t.getAttribute('data-gchl-no'), i ? 'approve' : 'archive'); }, true);
W._gcHeldBills = { feed: feed, act: act, list: list, html: html };
wrapSet(); if (W.__gcHeldFeed) { feed(W.__gcHeldFeed); W.__gcHeldFeed = null; }
})(window);
