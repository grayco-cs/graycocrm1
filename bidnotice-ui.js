/* ============================================================================
   GrayCo — 📣 NOTICE TO BIDDERS, the page side (patch BIDNOTICE, owner 12/14). One file for the CRM and the bid site.
   Server + rules: netlify/functions/bid-notice.js, _lib/bidnotice.js.

   CRM (index.html):  🏗 Bid portal → 📂 Manage drawer header → "📣 Notice to bidders" (this job)
                      🏗 Bid portal bar → "📣 Notice to all bidders" (Admins only — the server decides; the button shows only for them)
   Bid site (subportal/index.html, a plain script beside the app — no rebuild):
                      GrayCo staff on a job page → "📣 Notice to bidders"; an Admin on the jobs list → "📣 Notice to all bidders"
                      a sub on a job page → "📣 Notices" (only the ones sent to them / shown to everyone on that job)
                      a sub on the jobs list → the news banner(s) GrayCo posted for every bidder
   The job a bid-site page shows: the app's own [data-bn-job] mark when the bundle has it, else the job id the page itself asked the
   server about (bid-perm / shared-model3d / takeoffs — read from the page's own calls, nothing extra is fetched).
   Compose → 👁 Preview → Send (with the count you saw). Each person gets their own e-mail. No popups (in-page boxes), no timers polling.
   window._gcBidNotice = { open(jobId, title), openPortal(), state() }
   ========================================================================== */
(function(W){
'use strict';
if (W._gcBidNotice) return;
var D = W.document;
var BIDS = /(^|\.)bids\.grayco-cs\.com$/.test(location.hostname) || /^\/subportal(\/|$)/.test(location.pathname) || !!D.querySelector('script[src*="legal2.js"]');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(t){ try { return t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; } catch (e) { return ''; } }
function tok(){ try { var j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null'); return (j && j.access_token) || ''; } catch (e) { return ''; } }
var nativeFetch = W.fetch;
function api(body, retried){
  return nativeFetch.call(W, '/.netlify/functions/bid-notice', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
      if (r.status === 401 && !retried && W.__gcBidsApi) return W.__gcBidsApi('me').catch(function(){}).then(function(){ return api(body, true); });
      if (!r.ok || j.error) { var e = new Error(j.error || ('The server answered ' + r.status)); e.status = r.status; throw e; }
      return j; }); });
}
function toast(msg, bad){
  if (!BIDS && W._gcSys && W._gcSys.toast) return W._gcSys.toast(msg, bad);
  var t = D.createElement('div'); t.className = 'gcbn-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t);
  setTimeout(function(){ t.remove(); }, 4200);
}
function css(){
  if (D.getElementById('gcbn-css')) return;
  var st = D.createElement('style'); st.id = 'gcbn-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = ''
    + '#gcbn-shade{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100200}'
    + '#gcbn{position:fixed;top:4vh;left:50%;transform:translateX(-50%);width:min(860px,calc(100vw - 16px));max-height:92vh;background:#fff;z-index:100210;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.28);display:flex;flex-direction:column;font:14px/1.45 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;overflow:hidden}'
    + '#gcbn .hd{background:#0b4a57;color:#fff;padding:12px 16px;display:flex;gap:10px;align-items:flex-start}#gcbn .hd h3{margin:0;font-size:17px}#gcbn .hd .mut{color:#cde7ea}#gcbn .hd .x{margin-left:auto;background:transparent;border:1px solid rgba(255,255,255,.4);color:#fff;border-radius:8px;min-width:36px;min-height:36px;font-size:16px;cursor:pointer}'
    + '#gcbn .bd{overflow:auto;padding:12px 16px 24px}#gcbn h4{margin:14px 0 6px;font-size:15px}#gcbn .mut{color:#64748b;font-size:12px}'
    + '#gcbn .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}'
    + '#gcbn .chip{display:inline-flex;gap:6px;align-items:center;border:1px solid #cbd5e1;border-radius:999px;padding:6px 11px;background:#fff;cursor:pointer;font-weight:600;font-size:13px;min-height:34px;box-sizing:border-box}#gcbn .chip b{background:#f1f5f9;border-radius:999px;padding:0 7px}#gcbn .chip.on{background:#ecfeff;border-color:#0e7490;color:#0b4a57}'
    + '#gcbn .b{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:13px;min-height:36px}#gcbn .b.pri{background:#D4A017;border-color:#b8860b;color:#0f172a}#gcbn .b.go{background:#0e7490;border-color:#0e7490;color:#fff}#gcbn .b[disabled]{opacity:.55;cursor:default}'
    + '#gcbn input[type=text],#gcbn input[type=date],#gcbn select,#gcbn textarea{border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font:14px Inter,system-ui,sans-serif;max-width:100%;box-sizing:border-box}#gcbn textarea{width:100%;min-height:130px}#gcbn input.wide{width:100%}'
    + '#gcbn .sum{background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:10px 12px;margin:8px 0;font-weight:600}#gcbn .warn{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 12px;margin:8px 0}'
    + '#gcbn .card{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin:8px 0}#gcbn iframe{width:100%;height:420px;border:1px solid #e2e8f0;border-radius:10px;background:#fff}'
    + '#gcbn .who{max-height:180px;overflow:auto;font-size:13px;margin:6px 0;padding-left:18px}#gcbn textarea.bccbox{min-height:70px;font-size:12px}'
    + '.gcbn-btn{border:1px solid #b8860b;background:#D4A017;color:#0f172a;border-radius:999px;padding:7px 14px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer;min-height:36px}'
    + '.gcbn-sub{border:1px solid #e2e8f0;border-left:4px solid #D4A017;background:#fff;border-radius:10px;padding:12px 14px;margin:0 0 14px;font:14px/1.5 Inter,system-ui,sans-serif;color:#0f172a}.gcbn-sub h4{margin:0 0 6px;font-size:15px}.gcbn-sub .n{border-top:1px solid #f1f5f9;padding:8px 0 4px}.gcbn-sub .n:first-of-type{border-top:0}.gcbn-sub .mut{color:#64748b;font-size:12px}.gcbn-sub a{color:#0e7490;font-weight:600}'
    + '.gcbn-news{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:10px 14px;margin:0 0 12px;font:14px/1.5 Inter,system-ui,sans-serif;color:#0f172a;display:flex;gap:10px;align-items:flex-start}.gcbn-news .x{margin-left:auto;background:transparent;border:0;font-size:16px;cursor:pointer;min-width:32px;min-height:32px}'
    + '.gcbn-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:100300;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px Inter,system-ui,sans-serif;max-width:calc(100vw - 32px)}.gcbn-toast.bad{background:#b91c1c}'
    + '@media (max-width:600px){#gcbn{top:0;width:100vw;max-height:100vh;height:100vh;border-radius:0}#gcbn iframe{height:340px}}';
  D.head.appendChild(st);
}

/* BNTPL (owner 12/15: "put that message in the CRM so I can email them from there") — ready-made messages; a tap only fills the boxes, nothing is sent */
var TPL = { apology: { label: '🙏 Plan fix apology', subject: 'GrayCo bid portal: plan downloads are fixed',
  body: "Hi everyone,\n\nWe're sorry. Over the last few days some of you couldn't download, open, or see our plans through the GrayCo bid portal links. That's on us.\n\nIt's fixed now. All plans are available on the portal: https://portal.grayco-cs.com\n\nYou can download the plans, open them on your computer or phone, measure, and submit your bid right away. If your profile or paperwork isn't finished yet, you can still bid. Please finish it so we can approve your bid.\n\nIf anything still won't open, reply to this e-mail and we'll send the plans to you directly.\n\nThank you for your patience and for bidding with us." } };
/* ── the composer ── */
var CATS = [['invited', 'Invited'], ['viewed', 'Viewed'], ['downloaded', 'Downloaded plans'], ['bidding', "Said they're bidding"], ['submitted', 'Submitted a bid'], ['notBidding', 'Not bidding']];
var C = null;
function fresh(scope, jobId, title){
  return { scope: scope, jobId: jobId || '', title: title || '', aud: null, err: '', busy: false, f: { cats: ['invited', 'viewed', 'downloaded', 'bidding', 'submitted'], trades: [], area: '', activeDays: 0, roles: 'all' },
    subject: '', body: '', files: [], addOn: false, addTitle: '', addDue: '', showAll: false, banner: true, pv: null, prog: null, log: null, bcc: '' };
}
function filterOut(){ var f = C.f; return C.scope === 'portal' ? { trades: f.trades, area: f.area, activeDays: f.activeDays, roles: f.roles } : { cats: f.cats, trades: f.trades }; }
function open(scope, jobId, title){
  css(); C = fresh(scope, jobId, title);
  var sh = D.getElementById('gcbn-shade'); if (!sh) { sh = D.createElement('div'); sh.id = 'gcbn-shade'; sh.setAttribute('data-gc-keep', '1'); sh.onclick = close; D.body.appendChild(sh); }
  var d = D.getElementById('gcbn');
  if (!d) { d = D.createElement('div'); d.id = 'gcbn'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('data-gc-keep', '1'); d.setAttribute('data-gc-noac', '1');
    d.addEventListener('click', onClick); d.addEventListener('change', onChange); d.addEventListener('input', onInput); d.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') close(); }); D.body.appendChild(d); }
  draw(); loadAud(); loadLog();
}
function close(){ ['gcbn', 'gcbn-shade'].forEach(function(id){ var x = D.getElementById(id); if (x) x.remove(); }); C = null; }
function loadAud(){
  if (!C) return; var me = C; me.busy = true; draw();
  return api({ op: 'audience', scope: me.scope, jobId: me.jobId, filter: filterOut() }).then(function(r){ if (C !== me) return; me.aud = r; me.err = ''; if (r.job && !me.title) me.title = r.job.title; },
    function(e){ if (C === me) me.err = e.message; }).then(function(){ if (C === me) { me.busy = false; me.pv = null; draw(); } });
}
function loadLog(){ if (!C) return; var me = C; api({ op: 'log', scope: me.scope, jobId: me.jobId }).then(function(r){ if (C === me) { me.log = arr(r.notices); draw(); } }, function(){}); }
function excludedLine(x){
  var L = { optedOut: 'opted out', staff: 'GrayCo staff', customer: 'customer address', blocked: 'blocked sub', notApproved: 'not approved / removed', noEmail: 'no e-mail' }, out = [];
  Object.keys(x || {}).forEach(function(k){ if (x[k]) out.push(x[k] + ' ' + (L[k] || k)); }); return out.length ? 'Left out: ' + out.join(' · ') + '.' : '';
}
function draw(){
  var d = D.getElementById('gcbn'); if (!d || !C) return;
  var a = C.aud, job = C.scope === 'job', admin = !!(a && a.admin), n = a ? a.total : 0, f = C.f;
  var h = '<div class="hd"><div><h3>' + (job ? '📣 Notice to bidders' : '📣 Notice to all bidders') + '</h3><div class="mut">' + esc(job ? (C.title || 'Bid job') : 'Every approved sub and supplier on the bid site') + '</div></div><button type="button" class="x" data-a="x" aria-label="Close">✕</button></div><div class="bd">';
  if (C.err && !a) h += '<div class="warn">' + esc(C.err) + '</div>';
  h += '<h4>1 · Who gets it</h4>';
  if (job) {
    h += '<div class="row" data-bn-cats>' + CATS.map(function(c){ var on = f.cats.indexOf(c[0]) > -1; return '<label class="chip' + (on ? ' on' : '') + '" data-cat-chip="' + c[0] + '"><input type="checkbox" data-cat="' + c[0] + '"' + (on ? ' checked' : '') + '> ' + c[1] + ' <b data-count="' + c[0] + '">' + (a && a.counts ? a.counts[c[0]] || 0 : '…') + '</b></label>'; }).join('') + '</div>'
      + '<div class="mut">Anyone in a ticked group gets it. "Not bidding" is left out unless you tick it.</div>';
  } else {
    h += '<div class="row"><input type="text" data-k="area" placeholder="Area — city, county or state" value="' + esc(f.area) + '" style="flex:1;min-width:180px">'
      + '<select data-k="activeDays" aria-label="Active"><option value="0">Active any time</option>' + [7, 30, 90, 365].map(function(v){ return '<option value="' + v + '"' + (+f.activeDays === v ? ' selected' : '') + '>Active in the last ' + v + ' days</option>'; }).join('') + '</select>'
      + '<select data-k="roles" aria-label="Who"><option value="all">Subs and suppliers</option><option value="sub"' + (f.roles === 'sub' ? ' selected' : '') + '>Subs only</option><option value="supplier"' + (f.roles === 'supplier' ? ' selected' : '') + '>Suppliers only</option></select></div>';
  }
  if (a && arr(a.trades).length) h += '<div class="mut" style="margin-top:6px">By trade (none ticked = every trade):</div><div class="row" data-bn-trades>' + arr(a.trades).slice(0, 40).map(function(t){ var on = f.trades.indexOf(t.trade) > -1; return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" data-trade="' + esc(t.trade) + '"' + (on ? ' checked' : '') + '> ' + esc(t.trade) + ' <b>' + t.n + '</b></label>'; }).join('') + '</div>';
  h += '<div class="sum" data-bn-total="' + n + '">' + (C.busy ? 'Counting…' : '→ <b>' + n + '</b> ' + (n === 1 ? 'person gets' : 'people get') + ' it — each by their own e-mail (nobody sees who else got it).') + '</div>';
  if (a && excludedLine(a.excluded)) h += '<div class="mut" data-bn-excluded>' + esc(excludedLine(a.excluded)) + ' Customers and GrayCo staff never get bidder notices.</div>';
  if (a && arr(a.people).length) h += '<details><summary class="mut" style="cursor:pointer">Show who (' + n + ')</summary><ul class="who" data-bn-who>' + arr(a.people).map(function(p){ return '<li>' + esc(p.company || p.name || 'Invited (no account yet)') + (p.name && p.company ? ' — ' + esc(p.name) : '') + (p.email ? ' <span class="mut">' + esc(p.email) + '</span>' : '') + (p.flags && p.flags.length ? ' <span class="mut">· ' + esc(p.flags.map(function(k){ return (CATS.filter(function(c){ return c[0] === k; })[0] || [k, k])[1]; }).join(', ')) + '</span>' : '') + '</li>'; }).join('') + '</ul></details>';
  if (admin) h += '<div class="row"><button type="button" class="b" data-a="bcc"' + (n ? '' : ' disabled') + '>📋 Copy BCC list</button><button type="button" class="b" data-a="csv"' + (n ? '' : ' disabled') + '>⬇ Export e-mails (CSV)</button><span class="mut">Admin only — paste into Gmail\'s BCC yourself.</span></div>'
    + (C.bcc ? '<textarea class="bccbox" data-bn-bccbox readonly aria-label="BCC list">' + esc(C.bcc) + '</textarea>' : '');
  if (!job) h += '<div class="row" data-bn-tpls><span class="mut">Ready-made:</span>' + Object.keys(TPL).map(function(k){ return '<button type="button" class="b" data-a="tpl" data-t="' + k + '">' + esc(TPL[k].label) + '</button>'; }).join('') + '</div>';   /* BNTPL */
  h += '<h4>2 · The notice</h4><div class="row"><input type="text" class="wide" data-k="subject" maxlength="200" placeholder="Subject — e.g. Pre-bid walk moved to Friday" value="' + esc(C.subject) + '"></div>'
    + '<textarea data-k="body" maxlength="8000" placeholder="Your message to the bidders">' + esc(C.body) + '</textarea>'
    + '<div class="row"><button type="button" class="b" data-a="attach">📎 Attach files</button>' + C.files.map(function(x, i){ return '<span class="chip on">' + esc(x.name) + ' <button type="button" class="b" data-a="unfile" data-i="' + i + '" style="min-height:24px;padding:0 6px" aria-label="Remove">✕</button></span>'; }).join('') + (C.uploading ? '<span class="mut">Uploading…</span>' : '') + '</div>';
  if (job) {
    h += '<label class="row"><input type="checkbox" data-k="addOn"' + (C.addOn ? ' checked' : '') + '> 📎 Post it as an addendum on the job (numbered, subs tap "Acknowledge") — the notice links it</label>';
    if (C.addOn) h += '<div class="row" style="padding-left:24px"><input type="text" data-k="addTitle" placeholder="Addendum title (blank = the subject)" value="' + esc(C.addTitle) + '" style="flex:1;min-width:200px"><label class="mut">New bid due date (optional) <input type="date" data-k="addDue" value="' + esc(C.addDue) + '"></label></div><div class="mut" style="padding-left:24px">The files above go on the addendum.' + (a && a.job ? ' It will be Addendum #' + ((a.job.addenda || 0) + 1) + ' (or the next free number).' : '') + '</div>';
    h += '<label class="row"><input type="checkbox" data-k="showAll"' + (C.showAll ? ' checked' : '') + '> Also show it on the job page to everyone who can see this job (not only the people e-mailed)</label>';
  } else h += '<label class="row"><input type="checkbox" data-k="banner"' + (C.banner ? ' checked' : '') + '> Show it as a news banner on the bid site home for every bidder</label>';
  if (C.prog) {
    var p = C.prog;
    h += '<div class="sum" data-bn-progress>' + (p.status === 'scheduled' ? '⏰ Quiet hours — saved. It goes out at ' + esc(when(p.sendsAt)) + ' (7:00 AM).' + (admin ? ' <button type="button" class="b go" data-a="sendnow" data-bn-sendnow="' + esc(p.id) + '">✉️ Send now instead</button> <span class="mut">(e-mail only; texts always wait for 7 AM)</span>' : '') : p.status === 'sent' ? '✅ Sent to ' + p.sent + ' ' + (p.sent === 1 ? 'person' : 'people') + (p.skipped ? ' (' + p.skipped + ' skipped — already sent or opted out)' : '') + (p.failed ? ' · ' + p.failed + ' did not go' : '') + '.'
      : '✉️ Sending… ' + p.sent + ' of ' + p.total + (p.capped ? ' — the hourly limit is reached; the rest go out automatically over the next hours.' : p.busy ? ' — another send of this notice is running; the rest go out automatically.' : '')) + (p.addendum ? ' Addendum #' + esc(p.addendum.num) + ' is on the job.' : '') + '</div>';
  } else if (C.pv) {
    h += '<h4>3 · Preview — what a bidder gets</h4><div class="mut">Subject: <b>' + esc(C.pv.subject) + '</b></div><iframe data-bn-preview title="E-mail preview" sandbox=""></iframe>'
      + '<div class="row"><button type="button" class="b go" data-a="send" data-n="' + C.pv.total + '">✉️ Send to ' + C.pv.total + ' ' + (C.pv.total === 1 ? 'person' : 'people') + '</button><button type="button" class="b" data-a="edit">✎ Back to edit</button><span class="mut">Each gets their own e-mail. Quiet hours (6 PM – 7 AM) hold it for 7 AM.</span></div>';
  } else h += '<div class="row"><button type="button" class="b pri" data-a="preview"' + (n && !C.busy ? '' : ' disabled') + '>👁 Preview</button>' + (C.err && a ? '<span style="color:#b91c1c">' + esc(C.err) + '</span>' : '') + '</div>';
  if (C.log && C.log.length) h += '<h4>Sent notices</h4>' + C.log.map(function(x){ return '<div class="card" data-bn-log="' + esc(x.id) + '"><b>' + esc(x.subject) + '</b> <span class="mut">· ' + esc(when(x.at)) + ' · ' + esc(x.byName) + ' · ' + (x.status === 'scheduled' ? 'goes ' + esc(when(x.sendsAt)) : x.status === 'sent' ? 'sent to ' + x.sent : 'sending ' + x.sent + ' / ' + x.total) + (x.addendum ? ' · addendum #' + esc(x.addendum.num) : '') + '</span>'
    + (arr(x.to).length ? '<details><summary class="mut" style="cursor:pointer">Who got it (' + x.to.length + ')</summary><ul class="who">' + x.to.map(function(t){ return '<li>' + esc(t.name) + (t.email ? ' <span class="mut">' + esc(t.email) + '</span>' : '') + ' <span class="mut">· ' + esc(when(t.at)) + (t.status !== 'sent' ? ' · ' + esc(t.status) : '') + '</span></li>'; }).join('') + '</ul></details>' : '') + '</div>'; }).join('');
  h += '</div>';
  var keepFocus = D.activeElement && d.contains(D.activeElement) ? D.activeElement.getAttribute('data-k') : '';
  var sc = d.querySelector('.bd') ? d.querySelector('.bd').scrollTop : 0;
  d.innerHTML = h;
  var bd = d.querySelector('.bd'); if (bd) bd.scrollTop = sc;
  if (C.pv) { var fr = d.querySelector('[data-bn-preview]'); if (fr) fr.srcdoc = C.pv.html; }
  if (keepFocus) { var k = d.querySelector('[data-k="' + keepFocus + '"]'); if (k) { k.focus(); try { var L = k.value.length; k.setSelectionRange(L, L); } catch (e) {} } }
}
var areaT = null;
function onInput(ev){
  var k = ev.target.getAttribute('data-k'); if (!k || !C) return;
  if (k === 'subject' || k === 'body' || k === 'addTitle') { C[k] = ev.target.value; if (C.pv) { C.pv = null; draw(); } return; }
  if (k === 'area') { C.f.area = ev.target.value; clearTimeout(areaT); areaT = setTimeout(loadAud, 500); }
}
function onChange(ev){
  var t = ev.target; if (!C) return;
  var cat = t.getAttribute('data-cat'), tr = t.getAttribute('data-trade'), k = t.getAttribute('data-k');
  if (cat) { C.f.cats = C.f.cats.filter(function(x){ return x !== cat; }); if (t.checked) C.f.cats.push(cat); if (!C.f.cats.length) { C.f.cats = [cat]; t.checked = true; } loadAud(); return; }
  if (tr) { C.f.trades = C.f.trades.filter(function(x){ return x !== tr; }); if (t.checked) C.f.trades.push(tr); loadAud(); return; }
  if (k === 'activeDays' || k === 'roles') { C.f[k] = k === 'activeDays' ? +t.value || 0 : t.value; loadAud(); return; }
  if (k === 'addOn' || k === 'showAll' || k === 'banner') { C[k] = !!t.checked; C.pv = null; draw(); return; }
  if (k === 'addDue') { C.addDue = t.value; C.pv = null; }
}
function draftBody(){
  return { scope: C.scope, jobId: C.jobId, filter: filterOut(), subject: C.subject, body: C.body, files: C.files, showAll: C.showAll, banner: C.banner,
    addendum: C.scope === 'job' && C.addOn ? { on: true, title: C.addTitle, newDue: C.addDue } : null };
}
function copyText(txt){
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(function(){ return true; }, function(){ return false; });
  return Promise.resolve(false);
}
function onClick(ev){
  var b = ev.target.closest && ev.target.closest('[data-a]'); if (!b || !C) return;
  var a = b.getAttribute('data-a'), me = C;
  if (a === 'x') return close();
  if (a === 'tpl') { var T = TPL[b.getAttribute('data-t')]; if (T) { me.subject = T.subject; me.body = T.body; me.pv = null; draw(); } return; }   /* BNTPL */
  if (a === 'bcc' || a === 'csv') {
    b.disabled = true;
    api({ op: 'bcc', scope: me.scope, jobId: me.jobId, filter: filterOut() }).then(function(r){
      if (C !== me) return;
      if (a === 'csv') { var blob = new Blob([r.csv], { type: 'text/csv' }), u = URL.createObjectURL(blob), l = D.createElement('a'); l.href = u; l.download = 'bidders-' + (me.scope === 'portal' ? 'all' : (s(me.title).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40) || 'job')) + '.csv'; D.body.appendChild(l); l.click(); l.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 2000); toast('⬇ ' + r.total + ' e-mails exported.'); return; }
      me.bcc = r.bcc; draw();
      copyText(r.bcc).then(function(ok){ toast(ok ? '📋 ' + r.total + ' e-mails copied — paste them into BCC.' : 'Select the list below and copy it (' + r.total + ' e-mails).'); var x = D.querySelector('[data-bn-bccbox]'); if (x && !ok) { x.focus(); x.select(); } });
    }, function(e){ toast(e.message, true); }).then(function(){ b.disabled = false; });
    return;
  }
  if (a === 'attach') {
    var inp = D.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';
    inp.onchange = function(){ var fs = Array.prototype.slice.call(inp.files || []); inp.remove(); upload(fs); };
    D.body.appendChild(inp); inp.click(); return;
  }
  if (a === 'unfile') { C.files.splice(+b.getAttribute('data-i'), 1); C.pv = null; draw(); return; }
  if (a === 'edit') { C.pv = null; draw(); return; }
  if (a === 'preview') {
    if (!s(C.subject) || !s(C.body)) { C.err = !s(C.subject) ? 'Write a subject.' : 'Write the message.'; draw(); return; }
    b.disabled = true; C.err = '';
    api(Object.assign({ op: 'preview' }, draftBody())).then(function(r){ if (C === me) { me.pv = r; draw(); } }, function(e){ if (C === me) { me.err = e.message; draw(); } });
    return;
  }
  if (a === 'send') { doSend(+b.getAttribute('data-n')); return; }
  if (a === 'sendnow') { b.disabled = true; doSend(0, b.getAttribute('data-bn-sendnow')); return; }
}
async function upload(fs){
  if (!C || !fs.length) return; var me = C; me.uploading = true; draw();
  for (var i = 0; i < fs.length; i++) {
    var f = fs[i];
    try {
      var r = await nativeFetch.call(W, '/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() }, body: JSON.stringify({ action: 'upload', name: f.name, type: f.type || 'application/octet-stream', size: f.size }) });
      var up = await r.json(); if (!r.ok || up.error) throw new Error(up.error || 'Could not upload ' + f.name);
      var put = await nativeFetch.call(W, up.url, { method: 'PUT', headers: { 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'false' }, body: f });
      if (!put.ok) throw new Error('Could not upload ' + f.name);
      me.files.push({ name: f.name, size: f.size, type: f.type || '', fileRef: up.path });
    } catch (e) { toast(e.message, true); }
  }
  me.uploading = false; me.pv = null; if (C === me) draw();
}
async function doSend(expect, nowId){
  var me = C; if (!me) return;
  var btn = D.querySelector('#gcbn [data-a="send"]'); if (btn) btn.disabled = true;
  try {
    var r = nowId ? Object.assign({}, me.prog || {}, await api({ op: 'sendnow', id: nowId })) : await api(Object.assign({ op: 'send', expect: expect }, draftBody()));
    me.prog = r; draw();
    while (C === me && r.status === 'sending' && r.left > 0 && !r.capped && !r.busy) {
      var n = await api({ op: 'continue', id: r.id }); n.addendum = r.addendum; r = Object.assign({}, r, n); if (C === me) { me.prog = r; draw(); }
    }
    toast(r.status === 'scheduled' ? '⏰ Saved — it goes at 7:00 AM.' : r.status === 'sent' ? '✅ Notice sent to ' + r.sent + '.' : '✉️ Sending continues automatically.');
    if (C === me) loadLog();
    if (!BIDS && W._gcSys2 && W._gcSys2.reload && me.scope === 'job' && r.addendum) { try { W._gcSys2.reload(); } catch (e) {} }
  } catch (e) {
    if (C === me) { me.err = e.message; me.pv = e.status === 409 ? null : me.pv; draw(); if (e.status === 409) loadAud(); }
    toast(e.message, true);
  }
}

/* ── who am I (once per sign-in) ── */
var ME = { tok: '', v: null, busy: false };
function me(){
  var t = tok(); if (!t) return null;
  if (ME.tok === t && ME.v) return ME.v;
  if (ME.busy) return null;
  if (ME.tok !== t && ME.v) { ME.v = null; }
  ME.busy = true; ME.tok = t;
  api({ op: 'me' }).then(function(r){ ME.v = r; }, function(){ ME.v = { staff: false, admin: false, sub: false }; }).then(function(){ ME.busy = false; tick(); });
  return null;
}

/* ── the CRM ── */
function crmTick(){
  var m = me(); if (!m || !m.staff) return;
  var hd = D.querySelector('#gcsys2 .hd');
  if (hd && !hd.querySelector('[data-bn-open]')) {
    var st = W._gcSys2 && W._gcSys2.state ? W._gcSys2.state() : {}, j = (W._gcSys2 && W._gcSys2.job && W._gcSys2.job()) || {};
    if (st.jobId) {
      var bt = D.createElement('button'); bt.type = 'button'; bt.className = 'gcbn-btn'; bt.setAttribute('data-bn-open', st.jobId); bt.textContent = '📣 Notice to bidders';
      bt.style.cssText = 'flex:none;align-self:flex-start;margin-right:6px;padding:4px 10px;min-height:30px;font-size:12px';
      bt.title = 'E-mail the people on this job — invited, viewed, downloaded plans, bidding, submitted — one e-mail each';
      bt.onclick = function(){ var s2 = W._gcSys2.state(), j2 = (W._gcSys2.job && W._gcSys2.job()) || {}; open('job', s2.jobId, j2.title); };
      var x = hd.querySelector('[data-a="close"]'); if (x) hd.insertBefore(bt, x); else hd.appendChild(bt);
    }
  }
  var bar = D.querySelector('#gc-sys-bp .bar');
  if (bar && m.admin && !bar.querySelector('[data-bn-all]')) {
    var b2 = D.createElement('button'); b2.type = 'button'; b2.className = 'gcbn-btn'; b2.setAttribute('data-bn-all', '1'); b2.textContent = '📣 Notice to all bidders';
    b2.title = 'Admin: e-mail every approved sub / supplier (by trade, area, recent activity) and post a news banner on the bid site — or copy the BCC list';
    b2.onclick = function(){ open('portal'); }; bar.appendChild(b2);
  }
}

/* ── the bid site ── */
var JOB = { id: '', at: 0 };
if (BIDS && typeof nativeFetch === 'function') {
  /* read (never change) the page's own calls: the job it is showing */
  W.fetch = function(u, o){
    try { var url = typeof u === 'string' ? u : (u && u.url) || '';
      if (url.indexOf('/.netlify/functions/subportal') > -1 && o && typeof o.body === 'string' && o.body.indexOf('jobId') > -1) {
        var b = JSON.parse(o.body);
        if (b && b.jobId && /^(bid-perm|shared-model3d|takeoffs|plans-zip)$/.test(s(b.action))) { if (JOB.id !== s(b.jobId)) { JOB.id = s(b.jobId); JOB.at = Date.now(); schedule(); } }
      } } catch (e) {}
    return nativeFetch.apply(this, arguments);
  };
}
var SUBN = { job: '', v: null, home: null, homeTok: '' };
function dismissed(id){ try { return (localStorage.getItem('gcbn_hide') || '').split(',').indexOf(id) > -1; } catch (e) { return false; } }
function dismiss(id){ try { var l = (localStorage.getItem('gcbn_hide') || '').split(',').filter(Boolean); l.push(id); localStorage.setItem('gcbn_hide', l.slice(-50).join(',')); } catch (e) {} }
function noticeHtml(n){
  return '<div class="n" data-bn-notice="' + esc(n.id) + '"><b>' + esc(n.subject) + '</b> <span class="mut">· ' + esc(when(n.at)) + ' · ' + esc(n.from) + '</span>'
    + '<div style="white-space:pre-wrap">' + esc(n.body) + '</div>'
    + (n.addendum ? '<div>📎 <a href="#bid-addenda" data-bn-add="' + esc(n.addendum.num) + '">Addendum #' + esc(n.addendum.num) + (n.addendum.title ? ' — ' + esc(n.addendum.title) : '') + '</a> is on this job — acknowledge it below.</div>' : '')
    + (arr(n.files).length ? '<div>' + arr(n.files).map(function(f){ return f.dataUrl ? '<a href="' + esc(f.dataUrl) + '" target="_blank" rel="noopener">📄 ' + esc(f.name) + '</a>' : '📄 ' + esc(f.name); }).join(' · ') + '</div>' : '') + '</div>';
}
function jobPage(){
  var mark = D.querySelector('[data-bn-job]');
  if (mark) return { id: s(mark.getAttribute('data-bn-job')), host: mark, mark: true };
  var m = D.querySelector('#job-messages, [data-job-del], [data-po-header], [data-notes-card], [data-zip], [data-noplans-line]');
  if (!m || !JOB.id) return null;
  var c = m.closest('.fade-in'); if (!c) return null;
  return { id: JOB.id, host: c, mark: false };
}
function mountIn(jp){
  var el = D.getElementById('gcbn-job');
  if (el && el.getAttribute('data-job') === jp.id && jp.host.contains(el)) return el;
  if (el) el.remove();
  el = D.createElement('div'); el.id = 'gcbn-job'; el.setAttribute('data-job', jp.id);
  if (jp.mark) jp.host.appendChild(el);
  else { var first = jp.host.firstElementChild; if (first && first.nextSibling) jp.host.insertBefore(el, first.nextSibling); else jp.host.appendChild(el); }
  return el;
}
function bidsTick(){
  var m = me(); if (!m) return;
  var jp = jobPage();
  var old = D.getElementById('gcbn-job'); if (old && !jp) old.remove();
  if (jp) {
    var el = mountIn(jp);
    if (m.staff) {
      if (!el.querySelector('[data-bn-open]')) el.innerHTML = '<div style="margin:0 0 14px"><button type="button" class="gcbn-btn" data-bn-open="' + esc(jp.id) + '">📣 Notice to bidders</button> <span style="font:12px Inter,system-ui,sans-serif;color:#64748b">E-mail the invited / viewed / downloaded / bidding subs on this job — one e-mail each.</span></div>';
      var b = el.querySelector('[data-bn-open]'); b.onclick = function(){ open('job', jp.id, ''); };
    } else if (m.sub) {
      if (SUBN.job !== jp.id) { SUBN.job = jp.id; SUBN.v = null; el.innerHTML = ''; el.removeAttribute('data-filled');
        var want = jp.id; api({ op: 'mine', jobId: want }).then(function(r){ if (SUBN.job === want) { SUBN.v = r; schedule(); } }, function(){}); }
      if (SUBN.v && el.getAttribute('data-filled') !== jp.id) {
        el.setAttribute('data-filled', jp.id);
        var list = arr(SUBN.v.notices).filter(function(n){ return n.jobId === jp.id; });
        el.innerHTML = list.length ? '<div class="gcbn-sub" data-bn-subjob><h4>📣 Notices from GrayCo (' + list.length + ')</h4>' + list.map(noticeHtml).join('') + '</div>' : '<span data-bn-none></span>';
        Array.prototype.forEach.call(el.querySelectorAll('[data-bn-add]'), function(a){ a.onclick = function(e){ e.preventDefault(); var t = D.querySelector('[data-addendum="' + a.getAttribute('data-bn-add') + '"]') || D.getElementById('bid-addenda'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; });
      }
    }
    return;
  }
  var list2 = D.querySelector('[data-jobfilt]');
  var home = D.getElementById('gcbn-home');
  if (!list2) { if (home) home.remove(); return; }
  if (!home || home.nextElementSibling !== list2) { if (home) home.remove(); home = D.createElement('div'); home.id = 'gcbn-home'; list2.parentNode.insertBefore(home, list2); home.setAttribute('data-filled', ''); }
  if (m.staff) {
    if (m.admin && !home.querySelector('[data-bn-all]')) { home.innerHTML = '<div style="margin:0 0 10px"><button type="button" class="gcbn-btn" data-bn-all="1">📣 Notice to all bidders</button></div>'; home.querySelector('[data-bn-all]').onclick = function(){ open('portal'); }; }
    return;
  }
  if (!m.sub) return;
  if (SUBN.homeTok !== tok()) { SUBN.homeTok = tok(); SUBN.home = null; api({ op: 'mine' }).then(function(r){ SUBN.home = r; schedule(); }, function(){}); }
  if (SUBN.home && home.getAttribute('data-filled') !== '1') {
    home.setAttribute('data-filled', '1');
    var news = arr(SUBN.home.news).filter(function(n){ return !dismissed(n.id); }).slice(0, 3);
    home.innerHTML = news.map(function(n){ return '<div class="gcbn-news" data-bn-news="' + esc(n.id) + '"><div>📣 <b>' + esc(n.subject) + '</b> <span style="color:#64748b;font-size:12px">· ' + esc(when(n.at)) + '</span><div style="white-space:pre-wrap">' + esc(n.body) + '</div>'
      + (arr(n.files).length ? '<div>' + arr(n.files).map(function(f){ return f.dataUrl ? '<a href="' + esc(f.dataUrl) + '" target="_blank" rel="noopener">📄 ' + esc(f.name) + '</a>' : '📄 ' + esc(f.name); }).join(' · ') + '</div>' : '') + '</div><button type="button" class="x" data-bn-hide="' + esc(n.id) + '" aria-label="Hide">✕</button></div>'; }).join('');
    Array.prototype.forEach.call(home.querySelectorAll('[data-bn-hide]'), function(x){ x.onclick = function(){ dismiss(x.getAttribute('data-bn-hide')); x.closest('.gcbn-news').remove(); }; });
  }
}

/* ── one observer (no polling) ── */
var queued = false;
function tick(){ queued = false; try { css(); if (BIDS) bidsTick(); else crmTick(); } catch (e) { try { console.warn('[GC BIDNOTICE]', e && e.message); } catch (x) {} } }
function schedule(){ if (queued) return; queued = true; (W.requestAnimationFrame || setTimeout)(tick); }
function boot(){ try { new MutationObserver(function(){ schedule(); }).observe(D.body, { childList: true, subtree: true }); } catch (e) {} schedule(); }
if (D.body) boot(); else D.addEventListener('DOMContentLoaded', boot);

W._gcBidNotice = { open: function(jobId, title){ open('job', jobId, title); }, openPortal: function(){ open('portal'); }, close: close, state: function(){ return { open: !!C, scope: C && C.scope, jobId: C && C.jobId, total: C && C.aud ? C.aud.total : null, job: JOB.id, me: ME.v }; } };
})(window);
