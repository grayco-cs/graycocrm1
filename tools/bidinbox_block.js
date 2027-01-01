<script id="gc-patch-bidproj">
/* patch BIDINBOX (owner 12/28: "be able to click the project when we are reading message too so i can see what they are asking about easier too"):
   the bid job a question or message is about, one tap from where it is read — ❓ Bid questions, the Bid groups on 💬 Messages, a job's thread and
   🔔 For you. On a computer it opens at the side of the message, on a phone over it: dates, the scope of that sub's trade, the plans (the sheet the
   question names first), "Open the whole job" and "← Back to messages". What is typed underneath is not touched. The server decides what this
   person may see (subportal.js bid-inbox, op job). No timer. API: window._gcBidProj = { open, close, chip } */
(function(W, D){
'use strict';
if (W._gcBidProj) return;
var N = 0, FROM = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function day(v, t){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); if (!m) return ''; var h = /^(\d{1,2}):(\d{2})/.exec(s(t)); return new Date(m[1] + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + (h ? ', ' + (+h[1] % 12 || 12) + ':' + h[2] + (+h[1] < 12 ? ' AM' : ' PM') : ''); }
function css(){ if (D.getElementById('gcbproj-css')) return; var c = D.createElement('style'); c.id = 'gcbproj-css';
  c.textContent = '#gcbproj{position:fixed;top:0;right:0;bottom:0;width:430px;max-width:100vw;z-index:100300;background:#fff;color:#1c1917;border-left:1px solid #ede9e0;box-shadow:-10px 0 34px rgba(0,0,0,.14);overflow:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box;padding:0 18px calc(24px + env(safe-area-inset-bottom,0px));font:14px/1.5 Arial,sans-serif;text-align:left}'
    + '#gcbproj .t{position:sticky;top:0;background:#fff;z-index:1;display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;padding:calc(10px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #ede9e0}'
    + '#gcbproj button,#gcbproj a.p{min-height:40px;box-sizing:border-box;border-radius:10px;font:700 14px Arial,sans-serif;cursor:pointer;color:#1c1917;background:#fff;border:1px solid #d6d1c4;padding:8px 14px}#gcbproj button.l{border-color:transparent;background:none;color:#8a6206;padding:8px 4px}'
    + '#gcbproj a.p{display:block;margin:0 0 6px;font-weight:500;text-decoration:none;border-color:#ede9e0;overflow-wrap:anywhere}#gcbproj a.p.one{border-color:#d4a017;background:#fff4d6;font-weight:800}'
    + '#gcbproj h2{font:800 20px/1.25 Arial,sans-serif;margin:14px 0 2px;overflow-wrap:anywhere;color:#1c1917}#gcbproj h3{font:800 13px Arial,sans-serif;color:#64748b;margin:18px 0 6px}#gcbproj .r{display:flex;gap:10px;padding:4px 0}#gcbproj .r span{flex:0 0 112px;color:#64748b}#gcbproj .w{white-space:pre-wrap;overflow-wrap:anywhere}'
    + '.gcbproj-l{background:none;border:0;padding:6px 0;margin:0;font:inherit;font-weight:700;color:inherit;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:#d4a017;text-underline-offset:3px;overflow-wrap:anywhere}'
    + '@media (max-width:899px){#gcbproj{left:0;width:auto;border:0}}'
    + '@media (min-width:900px){html.gcbproj-on #gcsub-bidq{right:430px!important;width:auto!important}html.gcbproj-on #_gcJobMsgOv{padding-right:450px!important}html.gcbproj-on .gcmr-bids,html.gcbproj-on .gcjm-fy{margin-right:min(430px,45vw)!important}}';
  D.head.appendChild(c); }
function close(){ N++; var p = D.getElementById('gcbproj'); if (p) p.remove(); D.documentElement.classList.remove('gcbproj-on'); var f = FROM; FROM = null; try { if (f && f.isConnected) f.focus({ preventScroll: true }); } catch (e) {} }
function call(b){ return W.fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), cache: 'no-store' })
  .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || !j.ok) throw new Error(j.error || 'The job did not load.'); return j; }); }, function(){ throw new Error('No signal. The job did not load.'); }); }
function row(l, v){ return v ? '<div class="r"><span>' + l + '</span><b>' + esc(v) + '</b></div>' : ''; }
function plan(p, one){ return '<a class="p' + (one ? ' one' : '') + '" data-bp-plan="' + esc(p.name) + '" href="' + esc(p.url) + '" target="_blank" rel="noopener">📐 ' + esc(p.name) + '</a>'; }
function page(x){ return plan({ name: [x.no, x.title].filter(Boolean).join(' ') + ' — page ' + x.page + ' of ' + x.name, url: x.url + '#page=' + x.page }, true); }   /* the sheet inside one big plan set */
function body(d, o){
  var j = d.job, w = j.siteWalk, first = d.plans.filter(function(p){ return d.first.indexOf(p.fileRef) > -1; }), rest = d.plans.filter(function(p){ return first.indexOf(p) < 0; });
  return '<h2>' + esc(j.title) + '</h2>' + (j.address ? '<div style="color:#64748b">' + esc(j.address) + '</div>' : '') + (o.text ? '<div class="w" style="background:#f5f3ee;border-radius:10px;padding:10px 12px;margin:10px 0;max-height:150px;overflow:auto">' + (d.company ? '<b>' + esc(d.company) + ':</b> ' : '') + esc(o.text) + '</div>' : '')
    + row('Bid due', day(j.due, j.dueTime) || 'No date yet') + row('Questions due', day(j.questionsDue)) + row('Site walk', w ? day(w.date, w.time) + (w.mandatory ? ' (must attend)' : '') + (w.location ? ' · ' + w.location : '') : '')
    + (first.length || (d.pages || []).length ? '<h3>The sheet they mean</h3>' + first.map(function(p){ return plan(p, true); }).join('') + (first.length ? '' : d.pages.map(page).join('')) : '')
    + (d.scopes.length ? '<h3>Scope for their trade</h3>' + d.scopes.map(function(x){ return '<b>' + esc(x.trade) + '</b><div class="w" style="margin-bottom:10px">' + esc(x.text) + '</div>'; }).join('') : '<h3>Scope</h3><div class="w">' + (esc(d.scope) || 'No scope written yet.') + '</div>')
    + '<h3>Plans' + (d.plans.length ? ' (' + d.plans.length + ')' : '') + '</h3>' + (d.plans.length ? rest.map(function(p){ return plan(p); }).join('') : '<div style="color:#64748b">No plans posted yet.</div>');
}
/* o: { jobId, subId, kind, id, text, company } */
function open(o, from){
  o = o || {}; css(); if (D.getElementById('gcbproj')) close(); FROM = from || null; var n = ++N, job = s(o.jobId);
  var p = D.createElement('aside'); p.id = 'gcbproj'; p.setAttribute('data-gc-keep', '1'); p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'The project');
  p.innerHTML = '<div class="t"><button type="button" class="l" data-bp="back">← Back to messages</button><button type="button" data-bp="whole">Open the whole job</button></div><div data-bp-body="1"></div>';
  D.body.appendChild(p); D.documentElement.classList.add('gcbproj-on');
  var b = p.querySelector('[data-bp-body]'); p.querySelector('[data-bp="back"]').focus({ preventScroll: true });
  function load(){ b.innerHTML = '<p style="color:#64748b">Opening the project…</p>';
    call({ action: 'bid-inbox', op: 'job', jobId: job, subId: s(o.subId), kind: s(o.kind), id: s(o.id), text: s(o.text), company: s(o.company) }).then(function(d){ if (n !== N) return; job = d.job.id; b.innerHTML = body(d, o); },
      function(e){ if (n !== N) return; b.innerHTML = '<p role="alert">' + esc(e.message) + '</p><button type="button" data-bp="again">Try again</button>'; }); }
  p.addEventListener('click', function(ev){ var t = ev.target.closest('[data-bp]'); if (!t) return; var a = t.getAttribute('data-bp');
    if (a === 'back') close(); else if (a === 'again') load();
    else { close(); try { W._gcSys2.open(job, 'qa'); var ov = D.getElementById('_gcJobMsgOv'); if (ov) ['gcsys2-shade', 'gcsys2'].forEach(function(id, i){ var x = D.getElementById(id); if (x) x.style.zIndex = String(100240 + i); }); } catch (e) {} } });
  load();
}
function keyOf(m){ var f = (m && m.sf) || {}, k = s(f.kind), id = s(f.id); if (!/^(question|planreq|message|bid|mquote)$/.test(k)) { k = s(m && m.planReqId) ? 'planreq' : ''; id = s(m && m.planReqId); } return { jobId: s((m && m.bidJobId) || f.jobId), kind: k, id: id }; }
/* the project's name on a line about a bid job ('' = not about one) */
function chip(m){ var k = keyOf(m); if (!k.jobId && !k.id) return ''; css(); var f = m.sf || {}, B = {}; try { B = W._gcMsgRoute.bidOf(m) || {}; } catch (e) {}
  return '<button type="button" class="gcbproj-l" data-bidproj="' + esc(k.jobId) + '" data-bk="' + esc(k.kind) + '" data-bid="' + esc(k.id) + '" data-bc="' + esc(f.company) + '" data-bt="' + esc(s(m.text).slice(0, 600)) + '" style="font-size:13px;color:#5f4405">🏗 ' + esc(f.jobTitle || m.bidTitle || B.title || 'See the project') + ' ›</button>'; }
D.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest && ev.target.closest('[data-bidproj]'); if (!t) return; ev.preventDefault(); ev.stopPropagation();
  var g = function(a){ return t.getAttribute(a) || ''; }; open({ jobId: g('data-bidproj'), subId: g('data-bs'), kind: g('data-bk'), id: g('data-bid'), text: g('data-bt'), company: g('data-bc') }, t); }, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gcbproj')) { ev.stopPropagation(); close(); } }, true);
css();
W._gcBidProj = { open: open, close: close, chip: chip };
})(window, document);
</script>
