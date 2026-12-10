#!/usr/bin/env python3
"""patch BIDPDF2 — a sub's bid with no PDF waits for the estimator (owner 12/10: "Let them submit PDFs of the bid, requirement. If they
don't, then put approval for the bid to the estimator, then it can be included or not.").

  python3 tools/patch_BIDPDF.py [index.html]

(The marker is BIDPDF2: "patch BIDPDF" was already used by the bids@ documents patch, tools/patch_BIDSHOW.py.)
The rule lives in netlify/functions/_lib/bidreview.js; this file only changes the CRM page:
  1. ✅ Approvals cards (AP2): a 'bid_review' card reads "✅ Include" / "✖ Don't include", has an optional "Reason" box (sent with
     Don't include), says "🔒 in the CRM — nothing is sent", "Waits for <the estimator> — never goes by itself", and the notes after a
     tap say "Included" / "Not included — archived (kept)"; its line, sentence and 📄 button say what it is (not "Goes to the customer"),
     and it is not counted as a customer e-mail.
  2. The automatic-approval copy (window._gcAutoAp, patch AUTOAPPROVE) never sends 'bid_review' by itself — the same reason as
     _lib/autoappr.js ('estimator').
  3. 🏗 Bid portal → 📊 All bids: bid-hub ?subbids `held` — "⏳ Needs estimator OK — not counted yet" with ✅ Include / ✖ Don't include
     (+ optional reason) for an estimator, the office or an admin (by role; the server checks again), and "✖ Not included (archived)".
     These bids are not in the leveling table, the low bid, the scope comparison or 🏆 Award.
  4. patch BIDPDF3 (owner 12/10 follow-up: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only
     required if no PDF.") — 📊 All bids: a PDF bid with no typed amount shows "📎 See PDF" (one tap opens it) and ✎ Enter amount for an
     estimator, the office or an admin (bid-hub op bidamount); it stays after the priced bids, never the low bid, and 🏆 Award still works.
     Marker /*BIDPDF3*/ (a page that has BIDPDF2 only gets just this step).
No alert / confirm, no new timers. Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*BIDPDF2*/'
MARK3 = '/*BIDPDF3*/'
if MARK in src and MARK3 in src:
    print('already patched')
    sys.exit(0)


def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

STAGE1_JS = r"""
<script id="gc-patch-bidpdf2">
/* patch BIDPDF2 (owner 12/10: "Let them submit PDFs of the bid, requirement. If they don't, then put approval for the bid to the estimator,
   then it can be included or not.") — 🏗 Bid portal → 📊 All bids: the bids with no PDF (bid-hub ?subbids → held), never in the table
   above. ⏳ Needs estimator OK: ✅ Include (it counts like a normal bid) / ✖ Don't include (archived, kept; optional reason) — an
   estimator, the office or an admin (by role; bid-hub op bidreview checks again). The same decision is on ✅ Approvals (kind bid_review).
   Rule + server: netlify/functions/_lib/bidreview.js. No timers here: it paints when the All bids window draws. */
(function(W){
'use strict';
if (W._gcBidHeld) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null || n === '' || !isFinite(n) ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function when(t){ var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
function sys(){ return W._gcSys || null; }
function toast(m, bad){ try { var S = sys(); if (S && S.toast) return S.toast(m, bad); } catch (e) {} }
function fn(path, body){
  var S = sys(); if (S && S.fn) return S.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
/* by role: an estimator, the office or an admin (the bid hub's own "me") */
function canDecide(){
  try { var A = W.__GC_AUTH__; if (A && A.isAdmin && A.isAdmin()) return true; } catch (e) {}
  try { var S = sys(), st = S && S.state ? S.state() : null, me = st && st.me; if (me && (me.admin || me.estimator || me.office || me.canInvite)) return true; if (st && /estimat|office|^admin$/i.test(s(st.role))) return true; } catch (e) {}
  return false;
}
var BUSY = {};
function css(){
  if (D.getElementById('gc-bidheld-css')) return;
  var st = D.createElement('style'); st.id = 'gc-bidheld-css';
  st.textContent = '.gcbh{margin:14px 0 4px;border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:10px 12px;color:#1f2937}'
    + '.gcbh h4{margin:0 0 6px;font-size:14px;color:#92400e}.gcbh .r{border-top:1px solid #fde68a;padding:8px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
    + '.gcbh .r:first-of-type{border-top:none}.gcbh .w{flex:1 1 240px;min-width:0;overflow-wrap:anywhere}.gcbh .m{color:#6b7280;font-size:12px}'
    + '.gcbh input{flex:1 1 180px;min-width:0;padding:6px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:13px}'
    + '.gcbh button{min-height:36px;padding:6px 12px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer}'
    + '.gcbh .y{background:#16a34a;color:#fff;border:none}.gcbh .n{background:#fff;color:#dc2626;border:2px solid #dc2626}'
    + '.gcbh details{margin-top:6px}.gcbh summary{cursor:pointer;font-weight:700;font-size:13px;color:#991b1b}';
  D.head.appendChild(st);
}
function files(b){ return arr(b.files).length ? arr(b.files).map(function(f){ return '📄 ' + esc(f.name); }).join(' · ') : 'No PDF'; }
function rowHtml(b, can){
  var rv = b.review || {}, id = esc(b.id), busy = !!BUSY[b.id];
  return '<div class="r" data-bidheld-id="' + id + '"><div class="w"><b>' + esc(b.company || b.sub || b.email || 'Sub') + '</b> · ' + money(b.amount) + (b.trade ? ' · ' + esc(b.trade) : '')
    + '<div class="m">' + esc(when(b.at)) + ' · ' + files(b) + (rv.to ? ' · waits for ' + esc(rv.to) + (rv.toRole === 'office' ? ' (office)' : ' (estimator)') : '') + '</div>'
    + (b.scope ? '<div class="m">Scope: ' + esc(b.scope.slice(0, 240)) + '</div>' : '') + '</div>'
    + (can ? '<input type="text" maxlength="500" data-bidheld-why="' + id + '" placeholder="Reason (optional)">'
      + '<button type="button" class="y" data-bidheld="inc" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>✅ Include</button>'
      + '<button type="button" class="n" data-bidheld="exc" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>✖ Don\'t include</button>'
      : '<span class="m">The estimator, the office or an admin decides.</span>') + '</div>';
}
function paint(box, held, jobId){
  if (!box) return; css();
  var old = box.querySelector('[data-bidheld-box]'); if (old) old.remove();
  var pend = arr(held).filter(function(b){ return b && b.review && b.review.state === 'pending_review'; }), out = arr(held).filter(function(b){ return b && b.review && b.review.state === 'not_included'; });
  if (!pend.length && !out.length) return;
  var can = canDecide(), el = D.createElement('div'); el.className = 'gcbh'; el.setAttribute('data-bidheld-box', s(jobId));
  el.innerHTML = (pend.length ? '<h4>⏳ Needs estimator OK — not counted yet (' + pend.length + ')</h4><div class="m" style="margin-bottom:4px">Sent with no PDF. Not in the bids above, the low bid or 🏆 Award until someone includes it.</div>' + pend.map(function(b){ return rowHtml(b, can); }).join('') : '')
    + (out.length ? '<details data-bidheld-out="' + out.length + '"><summary>✖ Not included (archived) — ' + out.length + '</summary>' + out.map(function(b){ var rv = b.review || {};
        return '<div class="r"><div class="w"><b>' + esc(b.company || b.sub || 'Sub') + '</b> · ' + money(b.amount) + (b.trade ? ' · ' + esc(b.trade) : '') + '<div class="m">Not included by ' + esc(rv.decidedBy || '—') + (rv.decidedAt ? ' · ' + esc(when(rv.decidedAt)) : '') + (rv.reason ? ' · “' + esc(rv.reason) + '”' : '') + '</div></div></div>'; }).join('') + '</details>' : '');
  box.appendChild(el);
  el.addEventListener('click', function(ev){
    var bt = ev.target.closest('[data-bidheld]'); if (!bt) return;
    ev.stopPropagation();
    var id = s(bt.getAttribute('data-id')); if (!id || BUSY[id]) return;
    var inc = bt.getAttribute('data-bidheld') === 'inc', wy = el.querySelector('[data-bidheld-why="' + (W.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    BUSY[id] = 1; Array.prototype.forEach.call(el.querySelectorAll('[data-id="' + (W.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'), function(b){ b.disabled = true; });
    fn('bid-hub', { op: 'bidreview', jobId: s(jobId), id: id, include: inc, reason: !inc && wy ? s(wy.value).slice(0, 500) : '' }).then(function(j){
      delete BUSY[id];
      toast(j && j.already ? (j.say || 'Already decided.') : inc ? '✅ Included — it counts in the bid leveling.' : '✖ Not included — archived (kept).');
      try { if (W._gcBidEst && W._gcBidEst.load) W._gcBidEst.load(); } catch (e) {}
    }, function(e){ delete BUSY[id]; toast('⚠ ' + s(e && e.message || 'Not saved — try again.'), true); try { if (W._gcBidEst && W._gcBidEst.load) W._gcBidEst.load(); } catch (x) {} });
  });
}
W._gcBidHeld = { paint: paint, canDecide: canDecide };
})(window);
</script>
"""

if MARK not in src:
    # ── 1. ✅ Approvals (AP2 cards) ──
    rep("var ICON = { portal_publish:'📄',", "var ICON = { bid_review:'📨' " + MARK + ", portal_publish:'📄',", 'AP2 icon')
    rep("function titleOf(x){\n  if(x.title) return x.title;", "KIND.bid_review = 'Bid with no PDF — include it?';   /* patch BIDPDF2 */\nfunction titleOf(x){\n  if(x.title) return x.title;", 'AP2 kind name')
    rep("  var who = x.step === 'admin' ? 'Needs an admin (Owner 1 or Owner 2)' : 'Needs PM ' + (x.pm ? esc(x.pm) + ' ' : '') + 'or the office';",
        "  var who = x.step === 'admin' ? 'Needs an admin (Owner 1 or Owner 2)' : 'Needs PM ' + (x.pm ? esc(x.pm) + ' ' : '') + 'or the office';\n"
        "  if (x.kind === 'bid_review') who = 'Waits for ' + (x.pm ? esc(x.pm) : 'the estimator') + ' — never goes by itself';   /* patch BIDPDF2 */", 'AP2 who')
    rep("(x.channel === 'sms' ? '💬 text' : x.channel === 'portal' ? '📄 customer portal — no e-mail' :",
        "(x.channel === 'crm' ? '🔒 in the CRM — nothing is sent' : x.channel === 'sms' ? '💬 text' : x.channel === 'portal' ? '📄 customer portal — no e-mail' :", 'AP2 channel')
    rep("'<div style=\"display:' + (done ? 'none' : 'flex') + ';gap:8px;margin-top:10px\">' +",
        "(x.kind === 'bid_review' && !done ? '<input type=\"text\" class=\"_ap2Why\" maxlength=\"500\" placeholder=\"Reason (optional — only with Don\\'t include)\" style=\"width:100%;box-sizing:border-box;margin-top:8px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px\">' : '') +   /* patch BIDPDF2 */\n"
        "    '<div style=\"display:' + (done ? 'none' : 'flex') + ';gap:8px;margin-top:10px\">' +", 'AP2 reason box')
    rep("✅ Approve</button>' +", "' + (x.kind === 'bid_review' ? '✅ Include' : '✅ Approve') + '</button>' +", 'AP2 yes label')
    rep("✖ Don\\'t approve</button>' +", "' + (x.kind === 'bid_review' ? '✖ Don\\'t include' : '✖ Don\\'t approve') + '</button>' +", 'AP2 no label')
    rep(": x.kind === 'portal_publish' ? 'Approve puts it in the customer’s portal'",
        ": x.kind === 'bid_review' ? 'Include counts it in the bid leveling' : x.kind === 'portal_publish' ? 'Approve puts it in the customer’s portal'", 'AP2 hint')
    rep("j.sent ? (j.item && j.item.kind === 'portal_publish' ?", "j.sent ? (j.item && j.item.kind === 'bid_review' ? '✅ Included — it counts in the bid leveling' : j.item && j.item.kind === 'portal_publish' ?", 'AP2 sent note')
    rep("(op === 'reject' ? '✖ Not approved", "(op === 'reject' ? (j.item && j.item.kind === 'bid_review' ? '✖ Not included — archived (kept)' : '✖ Not approved", 'AP2 reject note 1')
    rep("'✖ Not approved — it will not be sent.' : (j.next === 'admin'", "'✖ Not approved — it will not be sent.') : (j.next === 'admin'", 'AP2 reject note 2')
    rep("if(n) n.onclick = function(e){ e.stopPropagation(); act(id, 'reject', { reason: '' }); };",
        "if(n) n.onclick = function(e){ e.stopPropagation(); var wy = c.querySelector('._ap2Why'); act(id, 'reject', { reason: wy ? String(wy.value || '').slice(0, 500) : '' }); };   /* patch BIDPDF2: + the optional reason */", 'AP2 reject wire')
    rep("c.onclick = function(e){ if(e.target.closest('button')) return; e.stopPropagation(); openPreview(id); };",
        "c.onclick = function(e){ if(e.target.closest('button,input')) return; e.stopPropagation(); openPreview(id); };", 'AP2 card click')

    # the other layers of the same card: its line ("why it is first"), the "Approve sends this e-mail…" sentence, the 📄 button, the count
    rep("  if ((r.src === 'queue' || x.kind) && !STAFF_ONLY.test(kind) && (CUST.test(kind) || r.src === 'queue')) return { t: 1, why: x.channel === 'sms' ? 'Text to the customer' : 'Goes to the customer' };",
        "  if (kind === 'bid_review') return { t: 1, why: 'Bid with no PDF — not counted until you decide' };   /* patch BIDPDF2 */\n"
        "  if ((r.src === 'queue' || x.kind) && !STAFF_ONLY.test(kind) && (CUST.test(kind) || r.src === 'queue')) return { t: 1, why: x.channel === 'sms' ? 'Text to the customer' : 'Goes to the customer' };", 'approval chip')
    rep("W._gcApprSay = function(x, last){\n  if (!x) return '';",
        "W._gcApprSay = function(x, last){\n  if (!x) return '';\n"
        "  if (x.kind === 'bid_review') return 'Include: the bid counts in the bid leveling like any other. Don’t include: it is archived as not included (kept). Nothing is sent to the sub — their bid page shows the result.';   /* patch BIDPDF2 */", 'approval sentence')
    rep("{ l: x.channel === 'sms' ? '💬 The text' : '✉️ The e-mail',", "{ l: x.channel === 'crm' ? '📄 Details' : x.channel === 'sms' ? '💬 The text' : '✉️ The e-mail',", 'approval doc button')
    rep("try { arr(window._gcAp2Items && window._gcAp2Items()).forEach(function(x){ g.email.push({ id: 'ap2:' + x.id, title: s(x.title || x.subject || x.kind) }); }); } catch (e) {}",
        "try { arr(window._gcAp2Items && window._gcAp2Items()).forEach(function(x){ (x.kind === 'bid_review' ? g.other : g.email).push({ id: 'ap2:' + x.id, title: s(x.title || x.subject || x.kind) }); }); } catch (e) {}   /* patch BIDPDF2: a bid with no PDF is not a customer e-mail */", 'approval count')

    # ── 2. the automatic-approval copy ──
    rep("  if (k === 'sub_contact') return 'choice';", "  if (k === 'sub_contact') return 'choice';\n  if (k === 'bid_review') return 'estimator';   /* patch BIDPDF2: a bid with no PDF waits for the estimator */", 'autoap excluded')
    rep("choice: 'someone must pick what to share',", "choice: 'someone must pick what to share', estimator: 'a bid with no PDF — the estimator decides',", 'autoap label')

    # ── 3. 📊 All bids: the held bids ──
    rep("UI.bids = arr(r && r.bids); UI.review = (r && r.scopeReview) || {};", "UI.bids = arr(r && r.bids); UI.held = arr(r && r.held); /* patch BIDPDF2 */ UI.review = (r && r.scopeReview) || {};", 'bidest load')
    rep("  box.innerHTML = h;\n  try { if (W._gcBidNote && UI.bids) W._gcBidNote.decorateBe(box, UI.bids, UI.jobId, keyOf); } catch (e) {}",
        "  box.innerHTML = h;\n  try { if (W._gcBidNote && UI.bids) W._gcBidNote.decorateBe(box, UI.bids, UI.jobId, keyOf); } catch (e) {}\n"
        "  try { if (W._gcBidHeld && UI.bids) W._gcBidHeld.paint(box, UI.held, UI.jobId); } catch (e) {}   /* patch BIDPDF2: ⏳ Needs estimator OK */", 'bidest draw')

    src += STAGE1_JS

STAGE3_JS = r"""
<script id="gc-patch-bidpdf3">
/* patch BIDPDF3 (owner 12/10: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only required if no
   PDF.") — 🏗 Bid portal → 📊 All bids: a bid sent with its PDF and no typed amount shows "📎 See PDF" in the Amount column (one tap opens
   the PDF) and, for an estimator, the office or an admin (by role; bid-hub op bidamount checks again), "✎ Enter amount" so it can be
   compared. The amount is only ever what a person types — never read or guessed from the PDF. Until then it is "no amount yet": listed
   after the priced bids, not the low bid; 🏆 Award still works. No timers here. */
(function(W){
'use strict';
if (W._gcBidAmt) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function sys(){ return W._gcSys || null; }
function toast(m, bad){ try { var S = sys(); if (S && S.toast) return S.toast(m, bad); } catch (e) {} }
function fn(path, body){
  var S = sys(); if (S && S.fn) return S.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function can(){ try { return !!(W._gcBidHeld && W._gcBidHeld.canDecide()); } catch (e) { return false; } }
function isPdf(f){ return /\.pdf$/i.test(s(f && f.name)); }
function pdfOf(b){ var l = arr(b && b.files); return l.filter(isPdf)[0] || (b && b.hasPdf ? l[0] : null) || null; }
var BUSY = {};
function css(){
  if (D.getElementById('gc-bidamt-css')) return;
  var st = D.createElement('style'); st.id = 'gc-bidamt-css';
  st.textContent = '.gcba{display:flex;flex-direction:column;gap:4px;align-items:stretch}.gcba .sp{border:1px solid #1d4ed8;background:#eff6ff;color:#1d4ed8;border-radius:8px;padding:5px 8px;font-weight:800;font-size:12.5px;cursor:pointer;text-align:center}'
    + '.gcba .na{font-size:11px;color:#6b7280}.gcba .ea{display:flex;flex-wrap:wrap;gap:4px}.gcba input{min-width:0;width:100%;box-sizing:border-box;flex:1 1 100%;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;font-size:12.5px}'
    + '.gcba .sv{flex:1 1 100%;border:none;background:#16a34a;color:#fff;border-radius:6px;padding:5px 8px;font-weight:700;font-size:12px;cursor:pointer}.gcbaby{font-size:11px;color:#6b7280;margin-top:2px}';
  D.head.appendChild(st);
}
/* the Amount cell of a bid with no typed amount */
function cell(b){
  css();
  var f = pdfOf(b), id = esc(b.id);
  if (!f) return '—';
  return '<div class="gcba" data-bidamt-cell="' + id + '"><button type="button" class="sp" data-bidamt="pdf" data-id="' + id + '" title="Open ' + esc(f.name) + '">📎 See PDF</button>'
    + '<span class="na">No amount typed — it is in the PDF</span>'
    + (can() ? '<div class="ea"><input type="text" inputmode="decimal" placeholder="Enter amount" aria-label="Enter amount" data-bidamt-in="' + id + '"><button type="button" class="sv" data-bidamt="save" data-id="' + id + '"' + (BUSY[b.id] ? ' disabled' : '') + '>Save</button></div>' : '')
    + '</div>';
}
function by(b){ css(); return '<div class="gcbaby" data-bidamt-by="' + esc(b.id) + '">✎ entered by ' + esc(b.amountBy) + ' from the PDF</div>'; }
function open(f){
  try { if (f.ref && W._gcOpenRef) return W._gcOpenRef(f.ref, f.name); if (f.ref && W._gcDownloadRef) return W._gcDownloadRef(f.ref, f.name); if (f.url) return W.open(f.url, '_blank', 'noopener'); } catch (e) {}
  toast('⚠ The PDF could not be opened.', true);
}
function wire(box, bids, jobId){
  if (!box) return;
  box.__gcBidAmt = { bids: arr(bids), jobId: s(jobId) };
  if (box.__gcBidAmtWired) return; box.__gcBidAmtWired = 1;
  box.addEventListener('click', function(ev){
    var bt = ev.target.closest && ev.target.closest('[data-bidamt]'); if (!bt) return;
    ev.stopPropagation();
    var st = box.__gcBidAmt || {}, id = s(bt.getAttribute('data-id')), b = arr(st.bids).filter(function(x){ return x && s(x.id) === id && x.source !== 'email'; })[0];
    if (!b) return;
    if (bt.getAttribute('data-bidamt') === 'pdf') { var f = pdfOf(b); if (f) open(f); return; }
    if (BUSY[id]) return;
    var inp = box.querySelector('[data-bidamt-in="' + (W.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'), v = s(inp && inp.value);
    if (!(parseFloat(v.replace(/[$,\s]/g, '')) > 0)) { if (inp) { inp.style.borderColor = '#dc2626'; inp.focus(); } toast('Type the amount from the PDF — numbers only, like 48,250.', true); return; }
    BUSY[id] = 1; bt.disabled = true;
    fn('bid-hub', { op: 'bidamount', jobId: st.jobId, id: id, amount: v }).then(function(){
      delete BUSY[id]; toast('✎ Amount saved — the bid is compared with it now.');
      try { if (W._gcBidEst && W._gcBidEst.load) W._gcBidEst.load(); } catch (e) {}
    }, function(e){ delete BUSY[id]; bt.disabled = false; toast('⚠ ' + s(e && e.message || 'Not saved — try again.'), true); });
  });
  box.addEventListener('keydown', function(ev){ var t = ev.target; if (ev.key === 'Enter' && t && t.getAttribute && t.getAttribute('data-bidamt-in')) { ev.preventDefault(); var b2 = t.parentNode && t.parentNode.querySelector('[data-bidamt="save"]'); if (b2) b2.click(); } });
}
W._gcBidAmt = { cell: cell, by: by, wire: wire, pdfOf: pdfOf };
})(window);
</script>
"""

if MARK3 not in src:
    # ── 4. patch BIDPDF3 (owner 12/10: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only required
    #    if no PDF.") — 📊 All bids: a PDF bid with no typed amount shows "📎 See PDF" (one tap opens it) and, for an estimator, the office
    #    or an admin, "✎ Enter amount" (bid-hub op bidamount; never read or guessed from the PDF). It sorts after the priced bids (as
    #    before for "no amount") and 🏆 Award still works. ──
    rep("""          + '<td class="num">' + (b.amount == null && b.quote ? '' : money(b.amount))""",
        """          + '<td class="num">' + (b.amount == null && b.source !== 'email' && W._gcBidAmt ? W._gcBidAmt.cell(b) """ + MARK3 + """ : b.amount == null && b.quote ? '' : money(b.amount)) + (b.amountBy && W._gcBidAmt ? W._gcBidAmt.by(b) : '')""", 'bidest amount cell')
    rep("  try { if (W._gcBidHeld && UI.bids) W._gcBidHeld.paint(box, UI.held, UI.jobId); } catch (e) {}",
        "  try { if (W._gcBidHeld && UI.bids) W._gcBidHeld.paint(box, UI.held, UI.jobId); } catch (e) {}\n"
        "  try { if (W._gcBidAmt && UI.bids) W._gcBidAmt.wire(box, UI.bids, UI.jobId); } catch (e) {}   /* patch BIDPDF3: 📎 See PDF / ✎ Enter amount */", 'bidest draw 3')
    src += STAGE3_JS

open(path, 'w', encoding='utf-8').write(src)
print('patched BIDPDF2 + BIDPDF3')
