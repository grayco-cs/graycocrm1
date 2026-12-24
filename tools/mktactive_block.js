<script id="gc-patch-mktactive">
/* __GC_PATCH_MKTACTIVE__ — 📍 ACTIVE JOBS + 📸 GRAYCO PHOTOS for the Marketing Manager (owner 12/23: "marketing needs to see where our active
   jobs are so he can go by and get photos etc, make the active jobs be a TAB IN HIS MARKETING, marketing should be able to see all grayco photos").
   Data only through netlify/functions/soc.js (mm_jobsfull = the MMJOBS whitelist, no money; mm_files = picture links, 60 at a time;
   mm_addphoto = his photos go on that job). Jobs with no photos, or none for the longest time, come first. Console: _gcMktActive.state() */
(function(){
'use strict';
if (window.__GC_PATCH_MKTACTIVE__) return; window.__GC_PATCH_MKTACTIVE__ = true;
var W = window, D = document, nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout.bind(W), X = null, tries = 0;
function isMM(){ try { return typeof W._gcIsMM === 'function' && W._gcIsMM(); } catch (e) { return false; } }
(function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.SECS || !X.ACT) { if (tries++ < 240) nST(boot, 500); return; } install(); })();
var ST = { d: null, f: 'now', q: '', tick: {}, pq: '', n: 60, big: '', up: {} }, URLS = {};
function install(){
var VIEWS = X.VIEWS, ACT = X.ACT, esc = X.esc, s = X.s, arr = X.arr, api = X.api;
var css = D.createElement('style'); css.textContent = '.mka-b{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;align-items:stretch}.gmt .mka-b>.gmt-btn{width:100%!important;height:46px!important;min-height:46px!important;margin:0!important;padding:0 6px!important;font-size:14px!important;font-weight:700!important;white-space:nowrap;border-radius:10px!important}' +
  '@media (max-width:760px){.gmt[data-gmt-sec=mmactive] .gmt-head,.gmt[data-gmt-sec=mmphotos] .gmt-head,.gmt[data-gmt-sec=mmactive] .gmt-gold,.gmt[data-gmt-sec=mmphotos] .gmt-gold{display:none!important}}';   /* the phone has its own bar with Back */
D.head.appendChild(css);
function ensure(){ if (!isMM()) return; [['mmactive', '📍', 'Active jobs', 'Where our jobs are now, with directions'], ['mmphotos', '📸', 'GrayCo Photos', 'Every job photo, newest first']].forEach(function(x){ if (!X.SECS.some(function(y){ return y.id === x[0]; })) X.SECS.push({ id: x[0], ic: x[1], l: x[2], d: x[3] }); }); }
ensure(); var g0 = X.go; if (typeof g0 === 'function') X.go = function(sec){ if (/^mm(active|photos)$/.test(sec)) ensure(); return g0.apply(this, arguments); };
var tv = W._gcMMTabView; if (typeof tv === 'function') W._gcMMTabView = function(v){ if (/^mmt_(active|photos)$/.test(v)) ensure(); return tv.apply(this, arguments); };   /* his tap: the section is there before the tab looks for it */
var en = 0; (function wait(){ ensure(); if (X.SECS.some(function(y){ return y.id === 'mmactive'; })) { try { var v = localStorage.getItem('grayco_view') || ''; if (/^mmt_(active|photos)$/.test(v) && D.getElementById('gc-mk-mount')) X.go(v === 'mmt_active' ? 'mmactive' : 'mmphotos'); } catch (e) {} return; } if (++en < 120) nST(wait, 500); })();
function load(force){
  var c = ST.d; if (c && (c.busy || (!force && Date.now() - c.at < 120000))) return; ST.d = { busy: 1, at: 0, j: c && c.j };
  api('soc', { op: 'mm_jobsfull' }).then(function(j){ ST.d = { at: Date.now(), j: j || {} }; X.draw(); }, function(){ ST.d = { at: Date.now(), j: (c && c.j) || { ok: false } }; X.draw(); });
}
function kind(j){ var t = s(j.status).toLowerCase().replace(/[_-]/g, ' '); if (j.completedAt && !/^active|in progress/.test(t)) return ''; if (/^(active|in progress|started)$/.test(t)) return 'now'; if (/^(approved|won|sold|scheduled)$/.test(t)) return 'soon'; if (/^on hold$/.test(t)) return 'hold'; return ''; }
function ago(at){ var d = Math.floor((Date.now() - Date.parse(at)) / 864e5); return !isFinite(d) ? '' : d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? d + ' days ago' : Math.round(d / 30) + ' months ago'; }
function pic(ref, alt, big){ return '<img data-mka-ref="' + esc(ref) + '" alt="' + esc(alt) + '" loading="lazy" style="display:block;width:100%;' + (big ? 'max-height:78vh;object-fit:contain;background:#111827' : 'aspect-ratio:4/3;object-fit:cover;background:#e2e8f0') + ';border-radius:10px">'; }
/* the picture links: one call for up to 60 pictures */
function fill(){
  var L = [].slice.call(D.querySelectorAll('img[data-mka-ref]:not([src])')), need = [], put = function(){ L.forEach(function(im){ var u = URLS[im.getAttribute('data-mka-ref')]; if (u && u.u && !im.src) im.src = u.u; }); };
  put(); L.forEach(function(im){ var r = im.getAttribute('data-mka-ref'), c = URLS[r]; if ((!c || c.exp < Date.now()) && need.indexOf(r) < 0) need.push(r); });
  while (need.length) (function(b){ b.forEach(function(r){ URLS[r] = { u: '', exp: Date.now() + 30000 }; });
    api('soc', { op: 'mm_files', refs: b }).then(function(j){ var m = (j && j.urls) || {}; b.forEach(function(r){ if (m[r]) URLS[r] = { u: m[r], exp: Date.now() + 50 * 60e3 }; }); L = [].slice.call(D.querySelectorAll('img[data-mka-ref]:not([src])')); put(); }, function(){}); })(need.splice(0, 60));
}
function head(t, right){ return '<div class="gmt-row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h2 style="margin:0">' + t + '</h2>' + (right || '') + '</div>'; }
function waitCard(t){ var c = ST.d; load(); if (c && c.j && c.j.ok) return ''; return '<div class="gmt-card">' + head(t) + '<div class="gmt-muted" style="margin-top:8px">' + (c && c.j && !c.busy ? 'Not here yet. <button class="gmt-btn o" data-a="mka-again">Try again</button>' : 'Loading…') + '</div></div>'; }
function byJob(){ var m = {}; arr(ST.d.j.photos).forEach(function(p){ (m[p.jobId] = m[p.jobId] || []).push(p); }); Object.keys(m).forEach(function(k){ m[k].sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); }); return m; }
var BT = 'display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;text-decoration:none;box-sizing:border-box';
VIEWS.mmactive = function(){
  var w = waitCard('📍 Active jobs'); if (w) return w; nST(fill, 30);
  var ph = byJob(), q = s(ST.q).toLowerCase(), all = arr(ST.d.j.jobs), cnt = { now: 0, soon: 0, hold: 0 }; all.forEach(function(j){ var k = kind(j); if (k) cnt[k]++; });
  var last = function(j){ var p = ph[j.id]; return p ? s(p[0].at) : ''; };
  var L = all.filter(function(j){ return kind(j) === ST.f && (!q || [j.name, j.client, j.address, j.po, j.pm, j.type].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(function(a, b){ return last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : 0; });
  var chip = function(k, l){ return '<button class="gmt-btn' + (ST.f === k ? '' : ' o') + '" data-a="mka-f" data-k="' + k + '" aria-pressed="' + (ST.f === k) + '" style="min-height:44px">' + l + ' ' + cnt[k] + '</button>'; };
  var pick = L.filter(function(j){ return ST.tick[j.id] && s(j.address); }).slice(0, 10);
  return '<div class="gmt-card">' + head('📍 Active jobs') +
    '<div class="gmt-row" style="gap:6px;margin:10px 0;flex-wrap:wrap">' + chip('now', 'Going on now') + chip('soon', 'Starting soon') + (cnt.hold ? chip('hold', 'On hold') : '') + '<input data-mka-q value="' + esc(ST.q) + '" placeholder="Search job, address, PM" aria-label="Search active jobs" style="flex:1 1 180px;min-height:44px;border:1px solid #cbd5e1;border-radius:9px;padding:0 10px;font-size:16px"></div>' +
    '<div class="gmt-muted" style="margin-bottom:8px">Jobs that need photos most are first. Tick a few to get one route.</div>' +
    (pick.length > 1 ? '<a class="gmt-btn" data-mka-route target="_blank" rel="noopener" href="' + esc(route(pick)) + '" style="' + BT + ';width:100%;margin-bottom:8px">🚗 Route for ' + pick.length + ' jobs</a>' : '') +
    (L.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:10px">' + L.map(function(j){ var p = arr(ph[j.id]), n = j.name || j.client || 'Job', u = ST.up[j.id];
      return '<div data-mka-job="' + esc(j.id) + '" style="border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#fff;display:flex;flex-direction:column;gap:8px">' +
        '<div style="display:flex;gap:10px"><div style="flex:0 0 96px">' + (p[0] ? pic(p[0].thumbRef || p[0].ref, n) : '<div style="aspect-ratio:4/3;border-radius:10px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:24px">📷</div>') + '</div>' +
        '<div style="min-width:0;flex:1"><b style="overflow-wrap:anywhere">' + esc(n) + '</b><div style="font-size:14px;overflow-wrap:anywhere">' + (s(j.address) ? esc(j.address) : '<span class="gmt-muted">No address yet</span>') + '</div><div class="gmt-muted" style="font-size:13px">' + esc([j.type, j.pm ? 'PM ' + j.pm : ''].filter(Boolean).join(' · ')) + '</div>' +
        '<div style="font-size:13px;font-weight:700;color:' + (p.length ? '#334155' : '#b45309') + '">' + (p.length ? p.length + ' photo' + (p.length > 1 ? 's' : '') + ', last ' + ago(p[0].at) : 'No photos yet') + '</div></div>' +
        (s(j.address) ? '<label style="flex:0 0 32px;display:flex;justify-content:flex-end"><input type="checkbox" data-mka-tick="' + esc(j.id) + '"' + (ST.tick[j.id] ? ' checked' : '') + ' aria-label="Add ' + esc(n) + ' to the route" style="width:24px;height:24px"></label>' : '') + '</div>' +
        '<div class="mka-b">' + (s(j.address) ? '<a class="gmt-btn" target="_blank" rel="noopener" data-mka-dir href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(j.address) + '" style="' + BT + '">Directions</a>' : '<span></span>') +
        '<label class="gmt-btn o" style="' + BT + ';cursor:pointer">' + (u ? esc(u) : 'Add photos') + '<input type="file" accept="image/*" multiple data-mka-add="' + esc(j.id) + '" style="position:absolute;width:1px;height:1px;opacity:0"></label><button class="gmt-btn o" data-a="mka-ph" data-id="' + esc(j.id) + '" style="' + BT + '">Photos</button></div></div>'; }).join('') + '</div>' : '<div class="gmt-muted">No jobs here.</div>') + '</div>';
};
function route(L){ var a = L.map(function(j){ return encodeURIComponent(j.address); }); return 'https://www.google.com/maps/dir/?api=1&destination=' + a[a.length - 1] + '&waypoints=' + a.slice(0, -1).join('%7C'); }
VIEWS.mmphotos = function(){
  var w = waitCard('📸 GrayCo Photos'); if (w) return w; nST(fill, 30);
  var J = {}; arr(ST.d.j.jobs).forEach(function(j){ J[j.id] = j; });
  var q = s(ST.pq).toLowerCase(), one = J[ST.one], P = arr(ST.d.j.photos).filter(function(p){ var j = J[p.jobId] || {}; if (ST.one && p.jobId !== ST.one) return false; return !q || [j.name, j.client, j.address, j.type, j.po, j.pm, p.tag, p.note].join(' ').toLowerCase().indexOf(q) >= 0; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });
  var b = ST.big && P.filter(function(p){ return p.id === ST.big; })[0];
  if (b) { var i = P.indexOf(b), bj = J[b.jobId] || {}; return '<div class="gmt-card" data-mka-big>' + head(esc(bj.name || 'Photo'), '<button class="gmt-btn o" data-a="mka-big" data-id="" style="min-height:44px">Back to photos</button>') + '<div class="gmt-muted" style="margin:6px 0">' + esc([bj.address, b.tag, ago(b.at), b.by].filter(Boolean).join(' · ')) + '</div>' + pic(b.ref, bj.name || 'Job photo', true) + (b.note ? '<div style="margin-top:6px">' + esc(b.note) + '</div>' : '') +
    '<div class="gmt-row" style="gap:8px;margin-top:10px"><button class="gmt-btn o" data-a="mka-big" data-id="' + esc(i > 0 ? P[i - 1].id : b.id) + '"' + (i > 0 ? '' : ' disabled') + ' style="min-height:44px;flex:1">Newer</button><button class="gmt-btn" data-a="mka-save" data-ref="' + esc(b.ref) + '" style="min-height:44px;flex:1">Save photo</button><button class="gmt-btn o" data-a="mka-big" data-id="' + esc(i < P.length - 1 ? P[i + 1].id : b.id) + '"' + (i < P.length - 1 ? '' : ' disabled') + ' style="min-height:44px;flex:1">Older</button></div></div>'; }
  return '<div class="gmt-card">' + head('📸 GrayCo Photos', one ? '<button class="gmt-btn o" data-a="mka-ph" data-id="" style="min-height:44px">All jobs</button>' : '') + (one ? '<div style="margin:6px 0"><b>' + esc(one.name) + '</b> <span class="gmt-muted">' + esc(one.address) + '</span></div>' : '') +
    '<input data-mka-pq value="' + esc(ST.pq) + '" placeholder="Search job, address, type of work, before or after" aria-label="Search photos" style="width:100%;box-sizing:border-box;min-height:44px;margin:10px 0;border:1px solid #cbd5e1;border-radius:9px;padding:0 10px;font-size:16px"><div class="gmt-muted" style="margin-bottom:8px">' + P.length + ' photo' + (P.length === 1 ? '' : 's') + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">' + P.slice(0, ST.n).map(function(p){ var j = J[p.jobId] || {}; return '<button type="button" data-a="mka-big" data-id="' + esc(p.id) + '" style="border:0;background:none;padding:0;text-align:left;cursor:pointer;color:inherit;min-width:0">' + pic(p.thumbRef || p.ref, (p.tag || 'Photo') + ', ' + (j.name || '')) + '<span style="display:block;font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(j.name || '') + '</span><span class="gmt-muted" style="font-size:12px">' + esc([p.tag, ago(p.at)].filter(Boolean).join(' · ')) + '</span></button>'; }).join('') + '</div>' +
    (P.length > ST.n ? '<button class="gmt-btn o" data-a="mka-more" style="width:100%;min-height:44px;margin-top:10px">Show 60 more</button>' : '') + '</div>';
};
ACT['mka-again'] = function(){ load(true); X.draw(); };
ACT['mka-f'] = function(b){ ST.f = b.getAttribute('data-k'); X.draw(); };
ACT['mka-ph'] = function(b){ ST.one = b.getAttribute('data-id') || ''; ST.big = ''; ST.pq = ''; ST.n = 60; if (W._setView && (localStorage.getItem('grayco_view') !== 'mmt_photos')) W._setView('mmt_photos'); else X.draw(); };
ACT['mka-big'] = function(b){ ST.big = b.getAttribute('data-id') || ''; X.draw(); };
ACT['mka-more'] = function(){ ST.n += 60; X.draw(); };
ACT['mka-save'] = function(b){ var r = b.getAttribute('data-ref'), t = b.textContent; b.textContent = 'Saving…'; W._gcMMData.fileUrl(r).then(function(u){ return W.fetch(u); }).then(function(x){ if (!x.ok) throw 0; return x.blob(); }).then(function(bl){ var a = D.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'grayco-photo.' + ((bl.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')); D.body.appendChild(a); a.click(); a.remove(); nST(function(){ URL.revokeObjectURL(a.href); }, 30000); b.textContent = 'Saved'; }).then(null, function(){ b.textContent = 'Try again'; nST(function(){ b.textContent = t; }, 3000); }); };
function small(f){ return new Promise(function(res, rej){ var u = URL.createObjectURL(f), im = new Image(); im.onload = function(){ var k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.85)); }; im.onerror = function(){ URL.revokeObjectURL(u); rej(new Error('That file is not a picture.')); }; im.src = u; }); }
function add(id, files){
  var L = [].slice.call(files), n = 0, bad = 0; if (!L.length) return; ST.up[id] = 'Adding 1 of ' + L.length; X.draw();
  L.reduce(function(p, f, i){ return p.then(function(){ ST.up[id] = 'Adding ' + (i + 1) + ' of ' + L.length; X.draw(); return small(f).then(function(d){ return api('soc', { op: 'mm_addphoto', jobId: id, dataUrl: d }); }).then(function(j){ if (!j || !j.ok || !j.photo) throw 0; n++; ST.d.j.photos = arr(ST.d.j.photos).filter(function(x){ return x.id !== j.photo.id; }).concat([j.photo]); }).then(null, function(){ bad++; }); }); }, Promise.resolve())
    .then(function(){ ST.up[id] = bad ? bad + ' not saved, tap to retry' : n + ' added'; X.draw(); nST(function(){ if (!bad) { delete ST.up[id]; X.draw(); } }, 4000); });
}
D.addEventListener('change', function(e){ var t = e.target; if (!t || !t.getAttribute) return; if (t.hasAttribute('data-mka-tick')) { var k = t.getAttribute('data-mka-tick'); if (t.checked) ST.tick[k] = 1; else delete ST.tick[k]; X.draw(); } else if (t.hasAttribute('data-mka-add')) add(t.getAttribute('data-mka-add'), t.files); }, true);
var qT = 0; D.addEventListener('input', function(e){ var t = e.target, a = t && t.hasAttribute && (t.hasAttribute('data-mka-q') ? 'q' : t.hasAttribute('data-mka-pq') ? 'pq' : ''); if (!a) return; ST[a] = t.value; ST.n = 60; clearTimeout(qT); qT = nST(function(){ var p = t.selectionStart; X.draw(); var n = D.querySelector('[data-mka-' + a + ']'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 250); }, true);
}
W._gcMktActive = { state: function(){ var j = ST.d && ST.d.j; return { mm: isMM(), jobs: j && (j.jobs || []).length, photos: j && (j.photos || []).length, f: ST.f }; } };
})();
</script>
