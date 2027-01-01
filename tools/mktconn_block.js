<script id="gc-patch-mktconn">
/* __GC_PATCH_MKTCONN__ (patch MKTCONNECT; owner 12/25: "I need to make sure my auto marketing is on", "pull up YouTube videos and see our
   YouTube"). The "Auto marketing" card on the Marketing front page, 📺 YouTube, and "Ready to post" in the Media library.
   Server: netlify/functions/mkt-connect.js. No timers; a post goes out only after Approve. Copy: tools/mktconn_block.js. Console: _gcMktConn.state() */
(function(){
'use strict';
if (window.__GC_PATCH_MKTCONN__) return; window.__GC_PATCH_MKTCONN__ = true;
var W = window, D = document, nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout.bind(W), X = null, tries = 0;
(function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.SECS || !X.ACT || !X.VIEWS.media) { if (tries++ < 240) nST(boot, 500); return; } install(); })();
var A = { d: null, at: 0, busy: false }, Y = { d: null, at: 0, busy: false, play: '', title: '', msg: '', edit: false, saving: false, hits: null, q: '', st: null }, R = { items: null, busy: false, err: '', g: '', all: false, id: '', w: 0, text: null, day: null, busyUse: false };
var LIVE = 'https://crm.grayco-cs.com', GROUPS = ['Fire', 'Water', 'Storm and trees', 'Construction', 'Awareness', 'Holidays'];
function install(){
var VIEWS = X.VIEWS, ACT = X.ACT, esc = X.esc, s = X.s, arr = X.arr, api = X.api, draw = X.draw, toast = X.toast, MK = X.MK, C = X.C;
var css = D.createElement('style'); css.id = 'gc-mkc-css';
css.textContent = '.mkc h2{color:#1f2937!important;font-size:17px}.mkc .gmt-btn{min-height:44px;font-size:14px}.mkc .gmt-btn.o{color:#1f2937;border-color:#cbd5e1}.mkc .gmt-muted{color:#4b5563;font-size:13px}.mkc p{margin:4px 0;font-size:14px;line-height:1.45}.mkc input:not([type=checkbox]),.mkc textarea,.mkc select{font-size:16px;min-height:44px;box-sizing:border-box}' +
  '.mkc-on{display:inline-block;padding:2px 10px;border-radius:99px;font-weight:800;background:#dcfce7;color:#166534}.mkc-off{background:#e5e7eb;color:#374151}.mkc-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}' +
  '.mkc-ask{display:flex;gap:8px;margin-top:10px}.mkc-ask input{flex:1;min-width:0}.mkc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin-top:12px}.mkc-v{border:0;background:none;padding:0;text-align:left;font:inherit;color:#1f2937;cursor:pointer;min-width:0}' +
  '.mkc-v span.p{position:relative;display:block;border-radius:10px;overflow:hidden;background:#111827;aspect-ratio:16/9}.mkc-v span.p.sq{aspect-ratio:1/1;background:#e5e7eb}.mkc-v img{width:100%;height:100%;object-fit:cover;display:block}.mkc-v .go{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;background:rgba(17,24,39,.78);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;padding-left:3px;box-sizing:border-box}' +
  '.mkc-v b{display:block;font-size:14px;margin-top:6px;line-height:1.3;overflow-wrap:anywhere}.mkc-v small{color:#4b5563;font-size:13px}.mkc-pl{position:relative;aspect-ratio:16/9;background:#111827;border-radius:12px;overflow:hidden;margin-top:12px;max-width:900px}.mkc-pl iframe{position:absolute;inset:0;width:100%;height:100%;border:0}' +
  '.mkc-big{width:100%;max-width:520px;max-height:70vh;object-fit:contain;border-radius:12px;background:#111827;display:block}.mkc-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}' +
  '@media(max-width:700px){.mkc-two{grid-template-columns:1fr}.mkc-grid{grid-template-columns:1fr 1fr;gap:10px}.mkc-row>.gmt-btn{flex:1 1 140px}.mkc-ask{flex-wrap:wrap}.mkc-ask .gmt-btn{flex:1 1 100%}}';
D.head.appendChild(css);
var at = X.SECS.findIndex(function(x){ return x.id === 'media'; });
[{ id: 'youtube', ic: '📺', l: 'YouTube', d: 'Our newest videos, and any YouTube video, played here' }].forEach(function(x){ if (!X.SECS.some(function(y){ return y.id === x.id; })) X.SECS.splice(at < 0 ? X.SECS.length : at, 0, x); });
X.SECS.forEach(function(x){ if (x.id === 'autopilot') { x.l = 'Auto marketing'; x.d = 'The CRM makes your posts every week. You approve them'; } });
function call(o){ return api('mkt-connect', o).then(null, function(){ return { ok: false, error: 'No connection. Try again.' }; }); }
function isUp(sec){ return X.UI.sec === sec; }
/* a list that came in while somebody types: draw, then put the cursor back */
function again(sec){ if (!isUp(sec)) return; var a = D.activeElement, n = a && a.closest && a.closest('.mkc') && a.name ? [a.closest('form') && a.closest('form').getAttribute('data-mkc-form'), a.selectionStart] : null; draw(); if (n && n[0]) { var f = D.querySelector('[data-mkc-form="' + n[0] + '"] input'); if (f) { f.focus(); try { f.setSelectionRange(n[1], n[1]); } catch (e) {} } } }

/* ── 1. the card on the front page ── */
function loadAuto(force){
  if (A.busy || (!force && A.d && Date.now() - A.at < 60000)) return; A.busy = true;
  api('mkt', { op: 'status' }).then(function(j){ A.busy = false; A.at = Date.now(); A.d = j && j.ok && j.auto ? j : (A.d || { bad: true }); if (isUp('home')) X.redrawSoon(); }, function(){ A.busy = false; A.at = Date.now(); A.d = A.d || { bad: true }; });
}
var PL = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['gbp', 'Google Business'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn']];
function list(l){ return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
function autoCard(){
  loadAuto(); var j = A.d, a = j && j.auto; if (!a) return j && j.bad ? '' : '<div class="gmt-card mkc" data-mkc-auto><h2>Auto marketing</h2><p class="gmt-muted">Looking…</p></div>';
  var P = j.places || {}, up = PL.filter(function(p){ return P[p[0]]; }).map(function(p){ return p[1]; }), main = PL.slice(0, 3).filter(function(p){ return !P[p[0]]; }).map(function(p){ return p[1]; });
  var on = [], off = []; (a.plan ? on : off).push('three posts a week' + (a.gbp ? ', also for Google Business' : '')); (a.thanks ? on : off).push('a thank-you after a 5-star review'); on.push('answers to reviews'); (a.email ? on : off).push('the monthly customer e-mail'); (a.doors ? on : off).push('door-hanger lists');
  var n = a.waiting, adm = X.isAdmin();
  var h = '<div class="gmt-card mkc" data-mkc-auto><h2>Auto marketing: <span class="mkc-on' + (a.on ? '' : ' mkc-off') + '">' + (a.on ? 'ON' : 'OFF') + '</span></h2>';
  if (a.on) h += '<p><b>It makes:</b> ' + esc(list(on)) + '.</p>' + (off.length ? '<p class="gmt-muted">Off: ' + esc(list(off)) + '.</p>' : '') + '<p>Nothing goes out until someone approves it.</p>';
  else h += '<p>' + (a.offBy ? esc(a.offBy) + ' turned it off' + (a.offAt ? ' on ' + esc(day(a.offAt)) : '') + '.' : 'It is switched off in Admin, Automations.') + '</p>';
  h += '<p><b>Posts to:</b> ' + (up.length ? esc(list(up)) : 'nowhere yet') + (main.length ? '. <span style="color:#9a3412">Not connected: ' + esc(list(main)) + '.</span>' : '.') + '</p><div class="mkc-row">';
  if (n) h += '<button class="gmt-btn" data-a="mkc-wait">' + n + ' waiting for approval</button>';
  if (!a.on && adm) h += '<button class="gmt-btn" data-a="mkc-on">Turn it on</button>';
  if (main.length) h += '<button class="gmt-btn' + (n ? ' o' : '') + '" data-a="mkc-connect">Connect</button>';
  h += '<button class="gmt-btn o" data-a="go" data-sec="autopilot">Settings</button></div></div>';
  return h;
}
function day(iso){ var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
var home0 = VIEWS.home; VIEWS.home = function(){ var h = home0.apply(this, arguments); return X.full() ? autoCard() + (W._gcBestTimes ? W._gcBestTimes.row() : '') /* patch BESTTIME */ + h : h; };
ACT['mkc-wait'] = function(){ var mm = false; try { mm = W._gcIsMM && W._gcIsMM(); } catch (e) {} X.go(mm && VIEWS.mmappr ? 'mmappr' : 'approvals'); };
ACT['mkc-connect'] = function(){ X.go('connect'); };
ACT['mkc-on'] = function(b){
  if (!X.isAdmin()) return; b.disabled = true;
  X.setCfg({ autopilot: Object.assign({}, X.cfg().autopilot || {}, { on: true, onBy: X.myName(), onAt: X.nowIso() }) });
  MK.push().then(function(){ return A.d && A.d.auto && A.d.auto.gate === false ? api('automations', { set: { mkt_autopilot: true } }) : { ok: true }; }).then(function(j){ if (j && j.error) toast(j.error, true); else toast('Auto marketing is on. The posts wait on Approvals.'); loadAuto(true); }, function(){ toast('Not saved. Try again.', true); b.disabled = false; });
};

/* ── 2. YouTube ── */
var RX = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i;
function vid(t){ var m = RX.exec(s(t)); return m ? m[1] : ''; }
function loadYt(force){ if (Y.busy || (!force && Y.d && Date.now() - Y.at < 5 * 60e3)) return; Y.busy = true; call({ op: 'yt_get' }).then(function(j){ Y.busy = false; Y.at = Date.now(); if (j && j.ok) Y.d = j; else Y.d = Y.d || { ok: false, videos: [], error: s(j && j.error) || 'YouTube could not be loaded. Try again.' }; again('youtube'); }); }
function tile(v){ var n = Y.d && Y.d.views && Y.d.views[v.id]; if (n == null) n = v.views; return '<button type="button" class="mkc-v" data-a="yt-play" data-id="' + esc(v.id) + '" data-t="' + esc(v.title) + '"><span class="p"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(v.id) + '/mqdefault.jpg"><span class="go">▶</span></span><b>' + esc(v.title || 'Video') + '</b><small>' + esc([v.by, day(v.at), n ? Number(n).toLocaleString('en-US') + ' views' : ''].filter(Boolean).join(' · ')) + '</small></button>'; }
function player(){ if (!Y.play) return ''; return '<div class="gmt-card mkc" data-mkc-player><div class="gmt-row" style="justify-content:space-between"><h2 style="margin:0;flex:1;min-width:0;overflow-wrap:anywhere">' + esc(Y.title || 'Video') + '</h2><button class="gmt-btn o" data-a="yt-stop">Close</button></div><div class="mkc-pl"><iframe title="' + esc(Y.title || 'YouTube video') + '" src="https://www.youtube-nocookie.com/embed/' + esc(Y.play) + '?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div></div>'; }
VIEWS.youtube = function(){
  loadYt(); var d = Y.d, ch = d && d.channel, h = player();
  h += '<div class="gmt-card mkc"><h2>Find or play a video</h2><form class="mkc-ask" data-mkc-form="find"><input name="q" value="' + esc(Y.q) + '" placeholder="Paste a YouTube link, or type what to look for" aria-label="YouTube link or words to look for" autocomplete="off"><button type="submit" class="gmt-btn">Go</button></form><div class="gmt-muted" role="status" data-mkc-msg>' + esc(Y.msg) + '</div>' + (Y.hits ? '<div class="mkc-grid" data-mkc-hits>' + Y.hits.map(tile).join('') + '</div>' : '') + '</div>';
  h += '<div class="gmt-card mkc" data-mkc-ours><div class="gmt-row" style="justify-content:space-between"><h2 style="margin:0">' + esc(ch ? ch.name || 'Our channel' : 'Our channel') + '</h2>' + (ch && !Y.edit ? '<span>' + (d.canSet ? '<button class="gmt-btn o" data-a="yt-edit">Change</button> ' : '') + '<button class="gmt-btn o" data-a="open" data-url="' + esc(ch.url) + '">Open on YouTube</button></span>' : '') + '</div>';
  if (!d) return h + '<p class="gmt-muted">Loading…</p></div>';
  if (d.subscribers != null) h += '<p>' + Number(d.subscribers).toLocaleString('en-US') + ' subscribers</p>';
  if (!ch || Y.edit) h += d.canSet ? '<p>Paste the link of our YouTube channel. You do this once.</p><form class="mkc-ask" data-mkc-form="chan"><input name="q" value="' + esc(Y.cq || '') + '" placeholder="youtube.com/@name" aria-label="Link of our YouTube channel" autocomplete="off" autocapitalize="off"><button type="submit" class="gmt-btn"' + (Y.saving ? ' disabled' : '') + '>' + (Y.saving ? 'Looking…' : 'Save') + '</button>' + (Y.edit ? '<button type="button" class="gmt-btn o" data-a="yt-edit">Cancel</button>' : '') + '</form><div role="status" style="color:#b42318;font-size:14px" data-mkc-cerr>' + esc(Y.cerr || '') + '</div>' : (d.ok ? '<p>An admin adds the link of our channel here once.</p>' : '');
  if (d.error) h += '<p style="color:#b42318">' + esc(d.error) + ' <button class="gmt-btn o" data-a="yt-again">Try again</button></p>';
  if (d.note) h += '<p class="gmt-muted">' + esc(d.note) + '</p>';
  if (ch) h += d.videos.length ? '<div class="mkc-grid" data-mkc-vids>' + d.videos.map(tile).join('') + '</div>' : (d.note ? '' : '<p>No videos on the channel yet.</p>');
  return h + '</div>';
};
function up(){ nST(function(){ var p = D.querySelector('[data-mkc-player]'); if (p) try { p.scrollIntoView({ block: 'nearest' }); } catch (e) {} }, 30); }
ACT['yt-play'] = function(b){ X.UI.editing = true; Y.play = b.getAttribute('data-id'); Y.title = b.getAttribute('data-t') || ''; draw(); up(); };
ACT['yt-stop'] = function(){ X.UI.editing = false; Y.play = ''; draw(); };
ACT['yt-edit'] = function(){ Y.edit = !Y.edit; Y.cerr = ''; draw(); };
ACT['yt-again'] = function(){ Y.d = null; loadYt(true); draw(); };
function find(q){
  Y.q = q = s(q); Y.msg = ''; Y.hits = null; if (!q) { Y.msg = 'Paste a link or type a few words.'; draw(); return; }
  var id = vid(q); if (id) { X.UI.editing = true; Y.play = id; Y.title = ''; draw(); up(); return; }
  if (/^https?:\/\//i.test(q)) { Y.msg = 'That is not a link to a YouTube video.'; draw(); return; }
  if (Y.d && Y.d.google) { Y.msg = 'Looking…'; draw(); call({ op: 'yt_search', q: q }).then(function(j){ if (Y.q !== q) return; if (j && j.ok) { Y.hits = arr(j.videos); Y.msg = Y.hits.length ? '' : 'Nothing found. Try other words.'; } else { if (j && j.connect && Y.d) Y.d.google = false; Y.msg = 'YouTube did not answer. Press Go again.'; } again('youtube'); }); return; }
  X.openUrl('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)); Y.msg = 'YouTube opened in a new tab. Copy a video’s link and paste it here to play it in the CRM.'; draw();
}
function setChan(q){ if (Y.saving) return; q = s(q); if (!q) { Y.cerr = 'Paste the link first.'; draw(); return; } Y.saving = true; Y.cerr = ''; draw(); call({ op: 'yt_set', link: q }).then(function(j){ Y.saving = false; if (j && j.ok) { Y.d = j; Y.at = Date.now(); Y.edit = false; Y.cq = ''; X.UI.editing = false; MK.pull(true); toast('Saved.'); } else Y.cerr = s(j && j.error) || 'That did not work. Try again.'; draw(); }); }
D.addEventListener('submit', function(e){ var f = e.target, k = f && f.getAttribute && f.getAttribute('data-mkc-form'); if (!k) return; e.preventDefault(); var q = f.elements.q ? f.elements.q.value : ''; if (k === 'find') find(q); else if (k === 'chan') setChan(q); }, true);

/* ── 3. Ready to post (Media library) ── */
function loadReady(force){
  if (R.busy || (R.items && !force)) return; R.busy = true; R.err = '';
  var ok = function(x){ return x && s(x.id) && /^\/img\/[\w\/.-]+\.(jpg|jpeg|png|webp)$/i.test(s(x.jpg)) && (!s(x.mp4) || /^\/img\/[\w\/.-]+\.mp4$/i.test(s(x.mp4))); };
  var a = W.fetch('/img/posts/list.json', { cache: 'no-cache' }).then(function(r){ return r.ok ? r.json() : []; }).then(function(l){ return arr(Array.isArray(l) ? l : l && l.items); }, function(){ R.err = 'Some pictures could not be loaded.'; return []; });
  Promise.all([a, call({ op: 'ready' })]).then(function(z){ var seen = {}; R.busy = false; if (!(z[1] && z[1].ok)) R.err = 'Some pictures could not be loaded.'; R.items = z[0].concat(arr(z[1] && z[1].items)).filter(function(x){ if (!ok(x) || seen[x.id]) return false; seen[x.id] = 1; return true; }); if (isUp('media')) draw(); });
}
function one(){ return arr(R.items).filter(function(x){ return x.id === R.id; })[0] || null; }
function words(x){ return arr(x.words).map(s).filter(Boolean); }
function rtile(x){ return '<button type="button" class="mkc-v" data-a="rp-open" data-id="' + esc(x.id) + '"><span class="p sq"><img loading="lazy" alt="" src="' + esc(x.jpg) + '">' + (s(x.mp4) ? '<span class="go">▶</span>' : '') + '</span><b>' + esc(x.title) + '</b></button>'; }
function readyCard(){
  loadReady(); var h = '<div class="gmt-card mkc" data-mkc-ready><h2>Ready to post</h2>', x = one();
  if (!R.items) return h + '<p class="gmt-muted">Loading…</p></div>';
  if (x) {
    var w = words(x), t = R.text != null ? R.text : (w[R.w] || '');
    return h + '<div class="mkc-two"><div>' + (s(x.mp4) ? '<video class="mkc-big" controls playsinline preload="metadata" poster="' + esc(x.jpg) + '" src="' + esc(x.mp4) + '"></video>' : '<img class="mkc-big" alt="" src="' + esc(x.jpg) + '">') + '</div><div><b style="font-size:16px">' + esc(x.title) + '</b>' + (x.computerPicture ? '<div class="gmt-muted">Made on a computer. It is not a photo of one of our jobs.</div>' : '') +
      '<label for="mkc-rw" style="font-size:14px">Words</label><textarea id="mkc-rw" rows="8" data-mkc-words>' + esc(t) + '</textarea>' + (w.length > 1 ? '<button class="gmt-btn o" data-a="rp-words">Other words</button>' : '') +
      '<label for="mkc-rd" style="font-size:14px">Post on (empty: as soon as it is approved)</label><input type="date" id="mkc-rd" data-mkc-day value="' + esc(R.day) + '">' +
      '<div class="mkc-row"><button class="gmt-btn" data-a="rp-use"' + (R.busyUse ? ' disabled' : '') + '>' + (R.busyUse ? 'Sending…' : 'Use this') + '</button><button class="gmt-btn o" data-a="rp-save">Save to my phone</button><button class="gmt-btn o" data-a="rp-open" data-id="">Back</button></div><p class="gmt-muted">Use this sends it to Approvals. It is posted after someone approves it.' + (x.group === 'Holidays' ? ' The CRM also makes this one by itself before the day.' : '') + '</p></div></div></div>';
  }
  var G = GROUPS.filter(function(g){ return R.items.some(function(y){ return y.group === g; }); }); if (G.indexOf(R.g) < 0) R.g = G[0] || '';
  var L = R.items.filter(function(y){ return y.group === R.g; }), n = R.all ? L.length : 8;
  return h + '<p>Pictures and videos you can use today. Tap one to see it.</p><div class="mkc-row">' + G.map(function(g){ return '<button class="gmt-btn' + (g === R.g ? '' : ' o') + '" data-a="rp-g" data-g="' + esc(g) + '" aria-pressed="' + (g === R.g) + '">' + esc(g) + '</button>'; }).join('') + '</div>' +
    (R.err ? '<p style="color:#b42318">' + esc(R.err) + ' <button class="gmt-btn o" data-a="rp-again">Try again</button></p>' : '') + (L.length ? '<div class="mkc-grid">' + L.slice(0, n).map(rtile).join('') + '</div>' : '<p>Nothing here yet.</p>') + (L.length > n ? '<div class="mkc-row"><button class="gmt-btn o" data-a="rp-all">Show all ' + L.length + '</button></div>' : '') + '</div>';
}
var media0 = VIEWS.media; VIEWS.media = function(){ if (!X.full()) return media0.apply(this, arguments); var h = readyCard(); return one() ? h : h + media0.apply(this, arguments); };
ACT['rp-g'] = function(b){ R.g = b.getAttribute('data-g'); R.all = false; draw(); };
ACT['rp-all'] = function(){ R.all = true; draw(); };
ACT['rp-again'] = function(){ R.items = null; loadReady(true); draw(); };
ACT['rp-open'] = function(b){ R.id = b.getAttribute('data-id') || ''; R.w = 0; R.text = null; var x = one(); X.UI.editing = !!x; R.day = x && /^\d{4}-\d\d-\d\d$/.test(s(x.day)) ? x.day : ''; draw(); if (x) nST(function(){ var c = D.querySelector('[data-mkc-ready]'); if (c) try { c.scrollIntoView({ block: 'start' }); } catch (e) {} }, 30); };
ACT['rp-words'] = function(){ var w = words(one() || {}); R.w = (R.w + 1) % (w.length || 1); R.text = null; draw(); };
D.addEventListener('input', function(e){ var t = e.target; if (!t || !t.hasAttribute) return; if (t.hasAttribute('data-mkc-words')) R.text = t.value; else if (t.hasAttribute('data-mkc-day')) R.day = t.value; else { var f = t.closest && t.closest('[data-mkc-form]'), k = f && f.getAttribute('data-mkc-form'); if (k === 'find') { Y.q = t.value; X.UI.editing = true; } else if (k === 'chan') { Y.cq = t.value; X.UI.editing = true; } } }, true);
ACT['rp-use'] = function(){
  var x = one(); if (!x || R.busyUse) return; var t = s(R.text != null ? R.text : words(x)[R.w]); if (!t) { toast('Write some words first.', true); return; }
  var pr = C.guard(t, []); if (pr.length) { toast(pr[0].l, true); return; }
  var when = ''; if (s(R.day)) { var q = s(R.day).split('-').map(Number), ms = C.ctToMs(q[0], q[1], q[2], 9, 0); if (ms < Date.now() - 864e5) { toast('That day is over. Pick another one.', true); return; } if (ms > Date.now()) when = new Date(ms).toISOString(); }
  R.busyUse = true; draw(); var id = X.uid('post');
  MK.put('posts', { id: id, title: s(x.title), kind: 'ready', ready: x.id, caption: t, photoRef: LIVE + x.jpg, videoRef: s(x.mp4) ? LIVE + x.mp4 : '', networks: ['facebook', 'instagram', 'gbp'], scheduleAt: when, jobAddresses: [], status: 'draft', createdAt: X.nowIso() });
  X.sendForApproval('social_post', 'posts', id).then(function(j){ R.busyUse = false; if (j && j.ok) { R.id = ''; A.at = 0; X.UI.editing = false; } draw(); }, function(){ R.busyUse = false; toast('Not sent. Try again.', true); draw(); });
};
ACT['rp-save'] = function(b){
  var x = one(); if (!x) return; var u = s(x.mp4) || s(x.jpg), n = x.id + (s(x.mp4) ? '.mp4' : '.jpg'), t = b.textContent; b.disabled = true; b.textContent = 'Getting it…';
  W.fetch(u).then(function(r){ if (!r.ok) throw 0; return r.blob(); }).then(function(bl){
    var f = null; try { f = new File([bl], n, { type: bl.type || (s(x.mp4) ? 'video/mp4' : 'image/jpeg') }); } catch (e) {}
    if (f && navigator.canShare && navigator.maxTouchPoints > 0 && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).then(null, function(e){ if (e && e.name !== 'AbortError') down(bl, n); });
    down(bl, n);
  }).then(function(){ b.disabled = false; b.textContent = t; }, function(){ b.disabled = false; b.textContent = t; toast('Not saved. Try again.', true); });
};
function down(bl, n){ var a = D.createElement('a'); a.href = URL.createObjectURL(bl); a.download = n; D.body.appendChild(a); a.click(); a.remove(); nST(function(){ URL.revokeObjectURL(a.href); }, 30000); }
if (X.UI.root && isUp('home')) draw();
}
W._gcMktConn = { state: function(){ return { auto: A.d && A.d.auto, places: A.d && A.d.places, yt: Y.d, play: Y.play, ready: R.items && R.items.length }; } };
})();
</script>
