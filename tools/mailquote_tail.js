/* __GC_PATCH_MAILQUOTE__ — patch MAILQUOTE (owner 12/3: "also be able to read basic emails quote when they just type things in like this").
   A sub's price typed straight into the e-mail body, read by the server (netlify/functions/_lib/mailquote.js; bid-inbox.js ?subbids GET
   item.quote, bid-hub.js ?subbids= rows .quote): the priced lines with their scope, the total (stated · summed · from the file · set by
   GrayCo), the basis ("per building" — never multiplied), counts, exclusions, alternates, the bidder from the signature, the original e-mail.
   · 📨 Sub bids: the breakdown under each e-mail; "❓ check amount"; ✎ Fix amount / basis / trade (logged who / when, op quote);
     📄 Read the file (op read — the background document reader); GrayCo's own e-mail says "not a sub bid" and has no job picker.
   · 📊 All bids: the amount cell shows the basis, the lines of that row, "❓ check amount".
   · ➕ Add to estimate: the line names the e-mail's lines and the basis (labels + amounts only — no labor or price is made up).
   No timers, no popups; staff only. Console: window._gcMq */
(function(W, D){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return n == null || n === '' || !isFinite(Number(n)) ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
var SRC = { stated: 'stated total', summed: 'summed — the lines added up', single: 'the one price in the e-mail', file: 'read from the attached file', edited: 'set by GrayCo' };
function css(){
  if (D.getElementById('gc-mq-css')) return;
  var st = D.createElement('style'); st.id = 'gc-mq-css';
  st.textContent = '.gc-mq{margin-top:4px;font-size:12px;color:#334155}.gc-mq table{border-collapse:collapse;width:100%;max-width:560px}.gc-mq td{padding:2px 6px;border-bottom:1px dashed #e5e7eb;vertical-align:top}.gc-mq td.n{text-align:right;white-space:nowrap}'
    + '.gc-mq .ck{color:#b45309;font-weight:700}.gc-mq .mu{color:#64748b}.gc-mq .tot td{font-weight:700}.gc-mq-f{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:4px}.gc-mq-f input{padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;max-width:140px}'
    + '.gc-mq button{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:4px 8px;cursor:pointer;font:inherit}.gc-mq button.go{background:#d97706;border-color:#d97706;color:#fff;font-weight:700}.gc-mq-own{color:#64748b;font-style:italic}';
  (D.head || D.body).appendChild(st);
}
/* the breakdown (shared) */
function breakdown(q, amount, onlyIds){
  if (!q) return '';
  var items = arr(q.items).filter(function(i){ return !i.otherJob && (!onlyIds || !onlyIds.length || onlyIds.indexOf(i.id) >= 0); });
  var h = '';
  if (q.check || q.mismatch) h += '<div class="ck" data-mq-check>' + (q.check ? '❓ check amount' + (q.checkWhy ? ' — ' + esc(q.checkWhy) : '') : '') + (q.mismatch ? (q.check ? ' · ' : '') + '⚠ ' + esc(q.mismatchText) + ' (the stated total is kept)' : '') + '</div>';
  if (items.length) {
    h += '<table data-mq-items><tbody>' + items.map(function(i){ return '<tr data-mq-item="' + esc(i.id) + '"><td><b>' + esc(i.label) + '</b>' + (i.trade ? ' <span class="mu">· ' + esc(i.trade) + '</span>' : '') + (i.spec ? ' <span class="mu">· ' + esc(i.spec) + '</span>' : '') + (arr(i.scope).length ? '<div class="mu">' + esc(i.scope.join(' · ')) + '</div>' : '') + '</td><td class="n">' + usd(i.amount) + '</td></tr>'; }).join('')
      + '<tr class="tot"><td>Total' + (q.basis ? ' ' + esc(q.basis) : '') + ' <span class="mu" style="font-weight:400">(' + esc(SRC[q.totalSource] || '') + ')</span></td><td class="n">' + (amount == null ? '❓' : usd(amount)) + '</td></tr></tbody></table>';
  }
  if (q.basis) h += '<div data-mq-basis><b>' + usd(amount) + ' ' + esc(q.basis) + '</b> <span class="mu">— not the whole-job number' + (arr(q.quantities).length ? ' · ' + esc(q.quantities.map(function(x){ return x.text; }).join(' · ')) : '') + '</span></div>';
  if (arr(q.exclusions).length) h += '<div><b>Excludes:</b> ' + esc(q.exclusions.join('; ')) + '</div>';
  if (arr(q.inclusions).length) h += '<div><b>Includes:</b> ' + esc(q.inclusions.join('; ')) + '</div>';
  if (arr(q.alternates).length) h += '<div><b>Alternates:</b> ' + esc(q.alternates.map(function(a){ return (a.kind === 'deduct' ? '− ' : a.kind === 'add' ? '+ ' : '') + a.label + ' ' + usd(a.amount) + (a.basis ? ' ' + a.basis : ''); }).join(' · ')) + '</div>';
  if (q.file && arr(q.file.lines).length) h += '<details><summary>📄 ' + esc(q.file.file || 'The file') + ' — ' + q.file.lines.length + ' lines' + (q.file.total != null ? ' · total ' + usd(q.file.total) : '') + '</summary><table><tbody>' + q.file.lines.map(function(l){ return '<tr><td>' + esc(l.desc) + '</td><td>' + esc([l.qty, l.unit].filter(Boolean).join(' ')) + '</td><td class="n">' + (l.unitPrice != null ? usd(l.unitPrice) : '') + '</td><td class="n">' + (l.amount != null ? usd(l.amount) : '') + '</td></tr>'; }).join('') + '</tbody></table></details>';
  return h;
}
/* GrayCo's own words on the bid (a forward's / reply's note) — staff only */
function notes(q){ return arr(q && q.staffNotes).map(function(n){ return '<div data-mq-note style="background:#fef9c3;border:1px solid #fde68a;border-radius:6px;padding:3px 7px;margin:2px 0"><b>📝 Note from ' + esc((n.by && (n.by.name || n.by.email)) || 'GrayCo') + ':</b> ' + esc(n.text) + '</div>'; }).join(''); }
/* 📨 Sub bids: under each e-mail */
W._gcMqRow = function(x){
  css();
  var q = x && x.quote; if (!q) return '';
  if (x.own || q.own) return '<div class="gc-mq gc-mq-own" data-mq-own="' + esc(x.id) + '">GrayCo\'s own e-mail (a bid request / mailing / reply) — not a sub bid; it never goes on a bid job.</div>';
  var amt = q.amount;
  var h = '<div class="gc-mq" data-mq-row="' + esc(x.id) + '">' + notes(q) + '<div><b data-mq-amount>' + (amt == null ? (q.hasFile ? '❓ amount not found — open the file' : '❓ amount not stated') : usd(amt) + (q.basis ? ' ' + esc(q.basis) : '')) + '</b>'
    + (arr(q.trades).length ? ' <span class="mu">· ' + esc(q.trades.join(' + ')) + '</span>' : '') + (q.bidder && (q.bidder.name || q.bidder.company) ? ' <span class="mu">· ' + esc([q.bidder.name, q.bidder.company, q.bidder.phone].filter(Boolean).join(' · ')) + '</span>' : '') + '</div>'
    + breakdown(q, amt)
    + (q.fileReadState === 'queued' && amt == null ? '<div class="mu">📄 The attached file is being read…</div>' : '')
    + (q.scopeText ? '<details><summary>✉ Original e-mail</summary><div class="mu" style="white-space:pre-wrap">' + esc(q.scopeText) + '</div></details>' : '')
    + (arr(q.log).length ? '<div class="mu" data-mq-log>✎ ' + esc(q.log.map(function(l){ return (l.byName || l.by) + ' ' + s(l.at).slice(0, 16).replace('T', ' ') + ': ' + Object.keys(l.changes || {}).map(function(k){ var c = l.changes[k]; return k + ' ' + (c[0] == null || c[0] === '' ? '—' : c[0]) + ' → ' + (c[1] == null || c[1] === '' ? '—' : c[1]); }).join(', '); }).join(' · ')) + '</div>' : '')
    + '<div class="gc-mq-f"><button type="button" data-mqc-edit="' + esc(x.id) + '">✎ Fix amount / basis / trade</button>' + (q.hasFile ? '<button type="button" data-mqc-read="' + esc(x.id) + '">📄 Read the file' + (q.file ? ' again' : '') + '</button>' : '') + '</div></div>';
  return h;
};
/* 📊 All bids: the amount cell */
W._gcMqCell = function(b){
  css();
  var q = b && b.quote; if (!q) return '';
  return '<div class="gc-mq" data-mq-cell="' + esc(b.id) + '">' + notes(q) + (b.amount == null ? '<div class="ck">' + (q.hasFile ? '❓ amount not found — open the file' : '❓ amount not stated') + '</div>' : '') + (b.basis ? '<div data-mq-cell-basis><b>' + esc(b.basis) + '</b></div>' : '') + breakdown(Object.assign({}, q, { basis: '' }), b.amount, b.rowItems) + '</div>';
};
/* ➕ Add to estimate: what the line says (no made-up labor / prices) */
W._gcMqDesc = function(b){
  var q = b && b.quote; if (!q) return '';
  var ids = arr(b.rowItems), items = arr(q.items).filter(function(i){ return !i.otherJob && (!ids.length || ids.indexOf(i.id) >= 0); });
  var parts = items.length >= 2 || (items.length === 1 && items[0].label) ? items.map(function(i){ return i.label + ' ' + usd(i.amount); }) : [];
  return (parts.length ? ': ' + parts.join(' · ') : '') + (q.basis ? ' (' + q.basis + ' — not the whole job)' : '');
};
W._gcMqRef = function(b){ var q = b && b.quote; if (!q) return null; var ids = arr(b.rowItems); return { items: arr(q.items).filter(function(i){ return !i.otherJob && (!ids.length || ids.indexOf(i.id) >= 0); }).map(function(i){ return { label: s(i.label).slice(0, 200), amount: i.amount, trade: s(i.trade) }; }).slice(0, 30), basis: s(q.basis), quantities: arr(q.quantities).map(function(x){ return x.text; }).slice(0, 10) }; };
/* the 📨 list's buttons */
function api(body){
  return W.fetch('/.netlify/functions/bid-inbox?subbids=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
}
function host(el){ var row = el.closest('.gc-sb-row'), c = row && row.parentNode; while (c && c.tagName === 'DETAILS') c = c.parentNode; return c; }
function redraw(el){ var c = host(el); if (c && typeof W._gcRenderSubBids === 'function') W._gcRenderSubBids(c); }
function say(el, m, bad){ var f = el.closest('.gc-mq-f'); if (!f) return; var n = f.querySelector('.gc-mq-msg'); if (!n) { n = D.createElement('span'); n.className = 'gc-mq-msg mu'; f.appendChild(n); } n.textContent = m; n.style.color = bad ? '#b91c1c' : ''; }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-mqc-edit],[data-mqc-save],[data-mqc-cancel],[data-mqc-read]') : null; if (!b) return;
  ev.preventDefault();
  var f = b.closest('.gc-mq-f');
  if (b.hasAttribute('data-mqc-edit')) {
    var id = b.getAttribute('data-mqc-edit'), row = b.closest('[data-mq-row]'), am = row && row.querySelector('[data-mq-amount]');
    var cur = am ? s(am.textContent) : '', m = /\$([\d,.]+)\s*(.*)$/.exec(cur);
    f.innerHTML = '<input data-mqc-amt aria-label="Amount" inputmode="decimal" placeholder="Amount" value="' + esc(m ? m[1].replace(/,/g, '') : '') + '"><input data-mqc-basis aria-label="Basis" placeholder="e.g. per building" value="' + esc(m ? m[2] : '') + '"><input data-mqc-trade aria-label="Trade" placeholder="Trade">'
      + '<button type="button" class="go" data-mqc-save="' + esc(id) + '">Save</button><button type="button" data-mqc-cancel="' + esc(id) + '">Cancel</button>';
    return;
  }
  if (b.hasAttribute('data-mqc-cancel')) { redraw(b); return; }
  if (b.hasAttribute('data-mqc-save')) {
    var body = { op: 'quote', id: b.getAttribute('data-mqc-save'), amount: s(f.querySelector('[data-mqc-amt]').value), basis: s(f.querySelector('[data-mqc-basis]').value) };
    var tr = s(f.querySelector('[data-mqc-trade]').value); if (tr) body.trade = tr;
    b.disabled = true;
    api(body).then(function(){ redraw(b); }, function(e){ b.disabled = false; say(b, s(e && e.message), true); });
    return;
  }
  if (b.hasAttribute('data-mqc-read')) {
    b.disabled = true;
    api({ op: 'read', id: b.getAttribute('data-mqc-read') }).then(function(r){ say(b, r && r.queued ? '📄 Reading — open this list again in a minute.' : 'The reader could not start just now — try again.', !(r && r.queued)); }, function(e){ b.disabled = false; say(b, s(e && e.message), true); });
  }
});
W._gcMq = { state: function(){ return { css: !!D.getElementById('gc-mq-css') }; } };
try { console.log('[GC] patch MAILQUOTE: e-mailed quotes read — _gcMq'); } catch (e) {}
})(window, document);
