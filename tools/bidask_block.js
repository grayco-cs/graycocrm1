/* ══ BIDASK2 — a sub's question on a bid goes to its estimator (owner 12/28: "these are questions and requests, those go to estimators"). ══
   The server (_lib/bidask.js) makes one To-Do per question for the bid's estimator (else every Estimator, else the admins) and closes it when
   it is answered. Here: that To-Do opens the very question with its answer box (📂 Manage → 💬 Q&A), a bidder's message / material request has
   its answer box there too. window._gcBidAsk = { open(jobId, kind, id), openTask(t), html(asks), click(…), answered(kind, id) } — no timers, no fetches of its own. */
(function(){
'use strict';
var W = window, D = document, DONE = {};
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(v){ var d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
/* open the question itself: the bid job's Q&A with that card in view and the cursor in its box */
function open(jobId, kind, id){
  if (!W._gcSys2 || !W._gcSys2.open || !s(jobId)) return false;
  W._gcSys2.open(s(jobId), 'qa');
  var at = kind === 'planreq' ? 'data-planreq' : kind === 'question' ? 'data-q' : 'data-ask', n = 0;
  (function f(){
    var l = D.querySelectorAll('#gcsys2 [' + at + ']'), x = null; for (var i = 0; i < l.length; i++) if (l[i].getAttribute(at) === s(id)) x = l[i];
    if (!x) { if (n++ < 60 && D.getElementById('gcsys2')) setTimeout(f, 200); return; }
    x.style.outline = '3px solid #16a34a'; x.style.outlineOffset = '2px'; x.scrollIntoView({ block: 'center' });
    var t = x.querySelector('textarea'); if (t) { try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); } }
  })();
  return true;
}
function openTask(t){ return !!t && open(t.bidJobId, s(t.askKind), t.askId); }
/* the bidders' messages and material requests waiting for an answer (bid-hub ?manage → asks) */
function html(asks){
  var l = arr(asks).filter(function(a){ return a && !DONE[s(a.kind) + '|' + s(a.id)]; }); if (!l.length) return '';
  return '<h4>💬 Waiting for an answer (' + l.length + ')</h4>' + l.map(function(a){
    var mat = a.kind === 'matreq';
    return '<div class="card" data-ask="' + esc(a.id) + '"><div class="row"><b>' + esc(a.company) + '</b><span class="mut">' + esc(when(a.at)) + '</span><span class="pill warn">' + (mat ? 'asks for material' : 'wrote a message') + '</span></div>'
      + '<div style="white-space:pre-wrap">' + esc(mat ? a.note : a.text) + '</div>'
      + '<textarea data-k="ask_' + esc(a.id) + '" placeholder="Your answer to ' + esc(a.company || 'the sub') + ' — only they see it" style="min-height:60px"></textarea>'
      + '<div class="row">' + (mat ? '<button type="button" class="b pri" data-a="askyes" data-id="' + esc(a.id) + '">Yes, GrayCo orders it</button><button type="button" class="b" data-a="askno" data-id="' + esc(a.id) + '">No, send my answer</button>'
        : '<button type="button" class="b pri" data-a="askreply" data-id="' + esc(a.id) + '">↩ Reply</button>') + '</div></div>'; }).join('');
}
function click(a, t, M, val, post, toast){
  var id = s(t.getAttribute('data-id')), txt = s(val('ask_' + id)), x = arr(M.data && M.data.asks).filter(function(y){ return s(y.id) === id; })[0]; if (!x) return;
  if (a !== 'askyes' && !txt) return toast('Write the answer first.', true);
  var body = a === 'askreply' ? { op: 'subreply', kind: 'message', id: id, text: txt, pid: s(x.pid), msgId: s(x.msgId), company: s(x.company) } : { op: 'matreq', id: id, act: a === 'askyes' ? 'approve' : 'decline', note: txt };
  return post(body, t, function(r){ if (!r || r.error) return; answered(x.kind, id); toast(a === 'askyes' ? 'Yes sent. It is on the draft supplier order.' : '↩ Answer sent to ' + s(x.company)); });
}
/* answered here → its To-Do leaves this screen at once (the server closes it for everybody) */
function answered(kind, id){
  DONE[s(kind) + '|' + s(id)] = 1;
  try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {}
}
var prev = W._gcTodoStoredHook, hooked = 0;
function hook(o, t){
  if (!t || t.kind !== 'bidask') return;
  o.cat = 'leads'; o.thing = 'bidask|' + s(t.id); o.act = { l: 'Answer', f: function(){ openTask(t); } };
  if (DONE[s(t.askKind) + '|' + s(t.askId)]) { o.vis = 'who'; o.who = []; o.gone = true; }
}
/* the other To-Do hooks replace the whole function: this one goes on top once the page is complete */
function put(){ if (hooked) return; hooked = 1; prev = W._gcTodoStoredHook; W._gcTodoStoredHook = function(o, t){ if (typeof prev === 'function') { try { prev(o, t); } catch (e) {} } hook(o, t); }; }
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', put); else put();
W._gcBidAsk = { open: open, openTask: openTask, html: html, click: click, answered: answered };
})();
