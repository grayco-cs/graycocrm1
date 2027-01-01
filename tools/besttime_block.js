/* __GC_PATCH_BESTTIME__ (patch BESTTIME; owner 12/28: "when we post marketing posts we need the correct data when it's best to post for most
   impressions etc Google and Facebook data"). One closed row "Best times to post" on the Marketing front page: what is connected, how many of our
   posts were counted, when they were read. Open: weekday x hour for each network, how often Google showed us by weekday, and one line with one
   button for each thing that is missing. The hours come from netlify/functions/_lib/besttime.js; nothing is worked out here. No timers: it is
   read when the page is opened. Copy: tools/besttime_block.js. Console: _gcBestTimes.state() */
(function(){
'use strict';
if (window.__GC_PATCH_BESTTIME__) return; window.__GC_PATCH_BESTTIME__ = true;
var W = window, D = document, X = null, T = { d: null, at: 0, busy: false, open: false, net: '', msg: '', going: false };
var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], ORD = [1, 2, 3, 4, 5, 6, 0], NETS = ['facebook', 'instagram', 'gbp'];
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function hr(h){ return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
function when(iso){ var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
/* the hours a new post starts with: the server's own table for the same weekdays; hours a person saved stay until there are numbers of our own */
function slots(times, saved, best){ var b = arr(best && best.times); return arr(times).map(function(t){ var x = b.filter(function(y){ return +y.d === +t.d; })[0]; return x && (x.own || !saved) ? { d: +t.d, h: +x.h, m: +x.m || 0 } : t; }); }
/* one line on the closed row */
function count(x){ return x.enough ? x.n + ' posts counted' : x.n + ' of ' + x.need + ' posts'; }
function status(d){
  var N = d.nets, off = NETS.filter(function(k){ return N[k].state === 'off'; }), L = [];
  if (off.length === 3 && !N.facebook.n && !N.instagram.n) return 'Not connected. Posts go out at the usual best times.';
  ['facebook', 'instagram'].forEach(function(k){ var x = N[k]; if (x.state !== 'off' || x.n) L.push(x.l + ': ' + count(x) + (x.state === 'off' ? ', not connected' : '')); });
  if (N.gbp.state !== 'off') L.push('Google: ' + (N.gbp.week ? 'seen by weekday' : 'no numbers yet'));
  var no = off.filter(function(k){ return !(N[k].n); }).map(function(k){ return N[k].l; }); if (no.length) L.push(no.join(' and ') + ' not connected');
  return L.join('. ') + '.' + (d.at ? ' Read ' + when(d.at) + '.' : ' Not read yet.');
}
function load(){
  if (T.busy || (T.d && Date.now() - T.at < 5 * 60e3)) return; T.busy = true;
  X.api('mkt', { op: 'best_times' }).then(function(j){ T.d = j && j.ok && j.nets ? j : T.d || { bad: true }; }, function(){ T.d = T.d || { bad: true }; }).then(function(){ T.busy = false; T.at = Date.now(); if (X.UI.sec === 'home' && !X.UI.editing) X.redrawSoon(); });
}
/* weekday x hour: darker = more views than our usual post; the picked hour has a ring and is written out at the end of the row */
function table(d, k){
  var x = d.nets[k], g = x.grid, on = !g && x.online, h0 = d.h0 || 7, max = 1, h = '';
  if (on) max = Math.max.apply(null, on.map(function(r){ return Math.max.apply(null, r || [0]); })) || 1;
  h += '<div class="gcbt-w"><table><thead><tr><th scope="col"><span class="gcbt-v">Day</span></th>'; for (var i = 0; i < 12; i++) h += '<th scope="col" title="' + hr(h0 + i) + '"><span class="' + (i % 2 ? 'odd' : '') + '">' + ((h0 + i) % 12 || 12) + '</span></th>'; h += '<th scope="col" class="b">Best</th></tr></thead><tbody>';
  ORD.forEach(function(wd){ var p = x.days[wd], r = g ? g[wd] : on ? on[wd] : null;
    h += '<tr><th scope="row"><span class="gcbt-l">' + WD[wd] + '</span><span class="gcbt-s">' + WD[wd].slice(0, 3) + '</span></th>';
    for (var i = 0; i < 12; i++) { var v = r ? r[i] : null, t = hr(h0 + i) + ': ', lv = 0;
      if (g) { if (v) { lv = v[0] >= 60 ? 4 : v[0] >= 20 ? 3 : v[0] >= -10 ? 2 : 1; t += Math.abs(v[0]) < 5 ? 'like our usual post' : Math.abs(v[0]) + '% ' + (v[0] > 0 ? 'more' : 'less') + ' than our usual post'; t += v[1] ? ' (' + v[1] + (v[1] === 1 ? ' post' : ' posts') + ' on a ' + WD[wd] + ')' : ' (from the other days)'; } else t += 'not tried often enough'; }
      else if (on) { if (v != null) lv = v / max > 0.85 ? 4 : v / max > 0.65 ? 3 : v / max > 0.4 ? 2 : 1; t += v == null ? 'no number' : v + ' followers online'; } else t += 'no number of our own yet';
      h += '<td><i class="c' + lv + (p.h === h0 + i ? ' pick' : '') + '" title="' + esc(t) + '"></i></td>'; }
    h += '<td class="b">' + hr(p.h) + '</td></tr>'; });
  return h + '</tbody></table></div><p class="gcbt-k">' + (g ? '<i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> fewer to more views than our usual post' : on ? '<i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> fewer to more followers online' : '') + (g || on ? ' <span>' : '<span>') + '<i class="c0 pick"></i> the time we use</span></p>';
}
function google(x){ if (!x.week) return ''; return '<div class="gcbt-w"><table class="g"><thead><tr><th scope="col">A usual day</th><th scope="col">Seen on Google</th><th scope="col">Calls</th><th scope="col">Website clicks</th></tr></thead><tbody>' + ORD.map(function(w){ var q = x.week[w]; return '<tr><th scope="row">' + WD[w] + '</th><td>' + q[0] + '</td><td>' + q[1] + '</td><td>' + q[2] + '</td></tr>'; }).join('') + '</tbody></table></div>'; }
function why(x, k){ var own = x.days.filter(function(p){ return p.why !== 'usual'; }); if (k === 'gbp') return 'Google shows how often people see us by day, not by hour. So the hour is the usual best time, 9 or 10 AM.'; return own.length ? (x.enough ? 'From ' + x.n + ' of our own posts in ' + x.weeks + ' weeks.' : 'From the hours our followers are online. ' + x.n + ' of ' + x.need + ' posts of our own so far.') : x.days[1].t + '.'; }
function needs(d){
  return arr(d.need).map(function(n){ var b = '';
    if (n.act === 'numbers' && d.admin) b = '<button class="gmt-btn o" data-a="bt-allow"' + (T.going ? ' disabled' : '') + '>' + (T.going ? 'Opening…' : 'Allow the numbers') + '</button>';
    else if (n.act === 'google' && d.admin) b = '<a class="gmt-btn o" target="_blank" rel="noopener" href="https://console.cloud.google.com/flows/enableapi?apiid=businessprofileperformance.googleapis.com">Turn it on at Google</a>';
    else if (n.act === 'connect') b = '<button class="gmt-btn o" data-a="bt-connect">Connect</button>';
    return '<div class="gcbt-n"><span>' + esc(n.t) + (b ? '' : ' An Admin can allow it.') + (n.act === 'numbers' && d.admin ? ' <small>First time: open <a target="_blank" rel="noopener" href="https://developers.facebook.com/apps/">our Facebook app</a>, Use cases, Customize, and add read_insights and instagram_manage_insights.</small>' : '') + '</span>' + b + '</div>'; }).join('');
}
function body(d){
  var k = T.net || (d.nets.facebook.n || !d.nets.instagram.n ? 'facebook' : 'instagram'), x = d.nets[k];
  return needs(d) + (T.msg ? '<p class="gcbt-n">' + esc(T.msg) + '</p>' : '') + '<div class="gcbt-t" role="group" aria-label="Network">' + NETS.map(function(n){ return '<button type="button" data-a="bt-net" data-n="' + n + '" aria-pressed="' + (n === k) + '">' + d.nets[n].l + '</button>'; }).join('') + '</div>' +
    '<p>' + esc(why(x, k)) + '</p>' + (k === 'gbp' ? google(x) : table(d, k)) +
    '<p class="gcbt-f">Our posts of the last 180 days count, also the ones made by hand. The CRM posts from 7 AM to 7 PM, 3 hours apart. When customers contact us only decides between two equal hours.</p>';
}
function row(){
  if (!X || !X.full()) return ''; css(); load(); var d = T.d; if (d && d.bad) return '';
  var need = d ? arr(d.need).filter(function(n){ return n.act !== 'connect' || n.net !== 'gbp'; }).length : 0;
  return '<details class="gmt-card gcbt" data-gcbt' + (T.open ? ' open' : '') + '><summary><span><b>Best times to post</b><small>' + (d ? esc(status(d)) : 'Looking…') + '</small></span>' + (need ? '<em>' + (d.need[0].act === 'numbers' ? 'Needs an OK at Facebook' : d.need[0].act === 'google' ? 'Needs an OK at Google' : 'Connect') + '</em>' : '') + '</summary>' + (d ? '<div class="gcbt-b">' + body(d) + '</div>' : '') + '</details>';
}
function css(){
  if (D.getElementById('gcbt-css')) return; var c = D.createElement('style'); c.id = 'gcbt-css';
  c.textContent = '.gcbt{color:#111827}.gcbt>summary{display:flex;align-items:center;gap:12px;cursor:pointer;list-style:none;min-height:44px}.gcbt>summary::-webkit-details-marker{display:none}.gcbt>summary:after{content:"";width:9px;height:9px;border-right:2px solid #6b7280;border-bottom:2px solid #6b7280;transform:rotate(45deg);margin:0 4px 4px auto;flex:none}.gcbt[open]>summary:after{transform:rotate(225deg);margin-bottom:-4px}' +
    '.gcbt>summary span{min-width:0}.gcbt>summary b{display:block;font-size:16px;color:#111827}.gcbt>summary small{display:block;font-size:13.5px;line-height:1.4;color:#4b5563;overflow-wrap:anywhere}.gcbt>summary em{font-style:normal;font-size:13px;font-weight:600;color:#92400e;background:#fef3c7;border-radius:99px;padding:3px 10px;margin-left:auto;text-align:center}.gcbt>summary em+*{margin-left:0}.gcbt>summary:has(em):after{margin-left:0}' +
    '.gcbt-b{border-top:1px solid #e5e7eb;margin-top:10px;padding-top:12px;max-width:860px}.gcbt-b p{margin:8px 0;font-size:14px;line-height:1.45;color:#374151}.gcbt-b .gcbt-f{color:#6b7280;font-size:13px;margin-bottom:0}.gcbt-n{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;margin:0 0 10px;font-size:14px;color:#374151}.gcbt-n>span{flex:1 1 240px}.gcbt-n small{display:block;font-size:13px;color:#4b5563;margin-top:3px}.gcbt-n a:not(.gmt-btn){color:#111827;text-decoration:underline}.gcbt-n .gmt-btn{min-height:42px;color:#111827;border-color:#d1d5db;background:#fff;text-decoration:none;display:inline-flex;align-items:center}' +
    '.gcbt-t{display:inline-flex;border:1px solid #d1d5db;border-radius:10px;overflow:hidden;max-width:100%}.gcbt-t button{border-radius:0!important}.gcbt-t button{border:0;border-left:1px solid #d1d5db;background:#fff;color:#374151;font:600 14px/1.2 inherit;font-family:inherit;padding:0 16px;min-height:42px;cursor:pointer}.gcbt-t button:first-child{border-left:0}.gcbt-t button[aria-pressed=true]{background:#374151;color:#fff}' +
    '.gcbt-w table{border-collapse:separate;border-spacing:2px;width:100%;table-layout:fixed;font-size:13px;color:#374151}.gcbt-w th{text-transform:none!important;letter-spacing:0!important;font-weight:500;text-align:center;padding:0;color:#4b5563;background:none;border:0}.gcbt-w thead th{font-size:12px}.gcbt-w tr th:first-child{width:92px;text-align:left}.gcbt-w td,.gcbt-w tbody th{vertical-align:middle!important}html .gcbt .gcbt-w table{display:table!important;font-size:13px!important}html .gcbt .gcbt-w table th,html .gcbt .gcbt-w table td{padding:0!important}html .gcbt .gcbt-w table.g th,html .gcbt .gcbt-w table.g td{padding:7px 4px!important}.gcbt-w td{padding:0;border:0;background:none;text-align:center}.gcbt-w .b{width:62px;text-align:right;font-weight:600;color:#111827;white-space:nowrap}.gcbt-s,.gcbt-v{display:none}' +
    '.gcbt i{display:block;height:26px;border-radius:5px;background:#f3f4f6;box-sizing:border-box}.gcbt i.c1{background:#dcfce7}.gcbt i.c2{background:#a7e3bd}.gcbt i.c3{background:#4fb477}.gcbt i.c4{background:#15803d}.gcbt i.pick{border:2.5px solid #111827}.gcbt-k{display:flex;flex-wrap:wrap;align-items:center;gap:5px;color:#4b5563!important;font-size:13px!important}.gcbt-k i{display:inline-block!important;width:16px;height:16px!important;vertical-align:-3px}.gcbt-k span{margin-left:10px}.gcbt-k>span:first-child{margin-left:0}' +
    '.gcbt-w table.g{max-width:560px;font-size:14px}.gcbt-w table.g td,.gcbt-w table.g th{padding:6px 4px;border-bottom:1px solid #f3f4f6;text-align:right}.gcbt-w table.g tr th:first-child{text-align:left;width:auto}.gcbt summary:focus-visible,.gcbt button:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}' +
    '@media(max-width:700px){.gcbt-l{display:none}.gcbt-s{display:inline}.gcbt-w tr th:first-child{width:34px}.gcbt-w .b{width:48px;font-size:12.5px}.gcbt-w thead .odd{display:none}.gcbt-w table{border-spacing:1.5px}.gcbt i{height:30px;border-radius:4px}.gcbt-t{display:flex}.gcbt-t button{flex:1;padding:0 6px;min-height:44px}.gcbt>summary{flex-wrap:nowrap}.gcbt>summary em{max-width:104px;border-radius:10px}.gcbt-n .gmt-btn{width:100%;justify-content:center;min-height:44px}}';
  D.head.appendChild(c);
}
function away(j){ if (j && j.ok && /^https:\/\/www\.facebook\.com\//.test(s(j.url))) { W.location.href = j.url; return; } T.going = false; T.msg = s(j && j.error) || 'Facebook could not be opened. Try again.'; X.draw(); }
function install(){
  D.addEventListener('toggle', function(e){ var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-gcbt')) T.open = t.open; }, true);
  X.ACT['bt-net'] = function(b){ T.net = b.getAttribute('data-n'); T.open = true; X.draw(); };
  X.ACT['bt-connect'] = function(){ X.go('connect'); };
  X.ACT['bt-allow'] = function(){ if (T.going) return; T.going = true; T.msg = ''; T.open = true; X.draw(); X.api('mkt-connect', { op: 'fb_start', numbers: true }).then(away, function(){ away(null); }); };
  if (X.UI.sec === 'home' && !X.UI.editing) X.redrawSoon();
}
W._gcBestTimes = { row: row, slots: slots, can: function(){ try { return !!(X && X.full()); } catch (e) { return false; } }, open: function(){ var r = X && X.UI.root; T.open = true; if (r && r.isConnected && r.getClientRects().length) X.go('home'); else W._gcMkt.open('home'); setTimeout(function(){ var q = X && X.UI.root, e = q && q.querySelector('[data-gcbt]'); if (e) { e.open = true; e.scrollIntoView({ block: 'center' }); } }, 900); }, state: function(){ return { open: T.open, net: T.net, d: T.d }; } };
var nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout.bind(W), tries = 0;
(function wait(){ if (W._gcMktExt && W._gcMktExt.ACT && W._gcMktExt.MK) { X = W._gcMktExt; install(); return; } if (++tries < 240) nST(wait, 500); })();
try { console.log('[GC] marketing: best times to post, from our own numbers (patch BESTTIME)'); } catch (e) {}
})();
