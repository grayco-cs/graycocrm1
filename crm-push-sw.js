/* GrayCo CRM — phone notifications (patch AWAY) and the CRM's saved copy (patch FASTOPEN).
   PUSH: shows a push from the CRM (staff phones that turned notifications on in GrayCo Field) and opens the approval a tap asks
   for — only addresses on this site.
   FASTOPEN (11/19, owner: "Took a long time to open up too"): the CRM page itself (/ and /index.html — nothing else: no data,
   no function, no other page, no other site) can open from a copy kept on the device, so a weak signal no longer means a 6 MB
   download before anything shows. ONLY the page; the data still comes from the cloud as before.
     • the copy lives in the cache "gc-crm-shell-v1": one file (the page) and a small note (/__gc_shell_meta: which build it is,
       the mode). The PAGE fills and updates it (it checks /version.txt, downloads a new build when the phone is idle and checks
       the download really is that build before keeping it); this worker only answers with it;
     • "fast" (a phone / GrayCo Field — set by the page): the saved copy opens at once. If the page has seen that a newer build
       is live and its download is not finished yet ("stale"), a reload goes to the network as before (the "Tap to update"
       always gets the new build); with no signal at all, the saved copy;
     • "safe" (a desk, the default): the network first, exactly as before; the saved copy only when there is no answer in 8 s
       or no signal;
     • an out-of-date copy that opens is held by the CRM's stale gate (REGFIX) like any cached copy: no automatic uploads or
       sweeps until it updates; the BOOTWATCH banner offers the update;
     • ?nosw=1 on the address skips the copy; localStorage gc_fastopen_sw_off = '1' (the page tells this worker) turns it off
       on the device and empties the cache; a version of this file without the fetch handler turns it off everywhere.
   It tells the page what it answered (message gcShellQ → gcShellA), for BOOTWATCH and the tests. */
'use strict';
var SHELL = 'gc-crm-shell-v1', PAGE = '/index.html', META = '/__gc_shell_meta';
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim().then(rescue)); });
/* patch STALEAPP (owner's iPhone ran r136 for days: a home-screen app is resumed, not reloaded, and a page from before AUTOUPD
   never reloads by itself): once this worker is new, it asks every open CRM page which build it is (gcBuildQ → gcBuildA). A page
   from this patch on answers (and updates itself). An iPhone / iPad page left in the BACKGROUND that does not answer in 4 s is from
   an old build: it is reloaded (it opens on the current build when the person comes back). A page on the screen is never touched. */
var answered = {};
function rescue(){
  var ua = (self.navigator && self.navigator.userAgent) || '';
  if (!/iPhone|iPad|iPod/.test(ua)) return;
  return self.clients.matchAll({ type: 'window' }).then(function(list){
    var mine = list.filter(function(c){ try { var u = new URL(c.url); return u.origin === self.location.origin && (u.pathname === '/' || u.pathname === '/index.html'); } catch (x) { return false; } });
    mine.forEach(function(c){ try { c.postMessage({ gcBuildQ: 1 }); } catch (x) {} });
    return new Promise(function(res){ setTimeout(res, 4000); }).then(function(){
      return Promise.all(mine.map(function(c){
        if (answered[c.id] || c.visibilityState !== 'hidden' || !c.navigate) return null;
        return c.navigate(c.url).catch(function(){});
      }));
    });
  }).catch(function(){});
}
function sameSite(u){ try { var x = new URL(u || '/', self.location.origin); return x.origin === self.location.origin ? x.href : self.location.origin + '/'; } catch (e) { return self.location.origin + '/'; } }
var freshen0 = null;
self.addEventListener('push', function(e){
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? String(e.data.text()).slice(0, 200) : '' }; }
  var nav = self.navigator || {}, n = typeof d.count === 'number' ? d.count : null;
  freshen0 = freshen();   /* patch FRESH6: a notification that is sent anyway also brings a new version's files onto the device */
  var jobs = [freshen0, self.registration.showNotification(String(d.title || 'GrayCo CRM').slice(0, 120), { body: String(d.body || 'Tap to open the CRM.').slice(0, 240), tag: String(d.tag || 'gc-staff'), renotify: true,
    icon: '/gcphotos-192.png', badge: '/gcphotos-192.png', data: { url: sameSite(d.url || d.link) } })];
  if (n != null && nav.setAppBadge) jobs.push(nav.setAppBadge(n).catch(function(){}));
  e.waitUntil(Promise.all(jobs));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = sameSite(e.notification.data && e.notification.data.url);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for (var i = 0; i < list.length; i++) { var c = list[i]; if (c.url.indexOf(self.location.origin) === 0 && 'focus' in c) {
      try { c.postMessage({ gcOpen: url }); } catch (x) {}
      return (c.navigate ? c.navigate(url).catch(function(){ return c; }) : Promise.resolve(c)).then(function(w){ return (w || c).focus(); });
    } }
    return self.clients.openWindow(url);
  }));
});

/* ── FASTOPEN: the saved page ── */
var served = {};   /* new page (client id) → what it was answered with; the page asks once */
function remember(id, o){ try { if (!id) return; served[id] = o; var ks = Object.keys(served); if (ks.length > 20) delete served[ks[0]]; } catch (e) {} }
function readMeta(c){ return c.match(META).then(function(r){ return r ? r.json() : null; }).catch(function(){ return null; }); }
/* patch AUTOUPD (12/07): which build is live — one tiny request, at most `wait` ms; '' = no answer (no signal) */
function liveBuild(wait){
  return new Promise(function(res){
    var done = false, t = setTimeout(function(){ if (!done) { done = true; res(''); } }, wait);
    fetch('/version.txt?sw=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r && r.ok ? r.text() : ''; }).then(function(v){
      if (done) return; done = true; clearTimeout(t); res(String(v || '').trim().slice(0, 60));
    }, function(){ if (!done) { done = true; clearTimeout(t); res(''); } });
  });
}
/* patch STALEAPP: the page from the network, revalidated ("no-cache") — never the browser's HTTP cache's old copy */
function fresh(req){ try { return fetch(req, { cache: 'no-cache' }); } catch (x) { return fetch(req); } }
function netFirst(req, wait){
  return new Promise(function(res, rej){
    var done = false, t = wait ? setTimeout(function(){ if (!done) { done = true; rej(new Error('no answer in ' + wait + ' ms')); } }, wait) : 0;
    fresh(req).then(function(r){ if (done) return; done = true; clearTimeout(t); res(r); }, function(e){ if (done) return; done = true; clearTimeout(t); rej(e); });
  });
}
/* patch LOADSPLIT: the page's script files (/gcb/<content hash>.js — a published file never changes) come from this worker's own
   cache first, else the network (and are kept). The page asks for a list to be fetched (gcbPrefetch) and for every file not
   in a list to be dropped (gcbKeep). Nothing else is touched. */
var GCB = 'gc-crm-gcb-v1', GCBRX = /^\/gcb\/[0-9a-f]{20}\.js$/;
function gcbGet(c, p){ return fetch(p, { credentials: 'same-origin' }).then(function(r){ if (r && r.ok && r.status === 200) return c.put(p, r.clone()).then(function(){ return r; }, function(){ return r; }); return r; }); }
self.addEventListener('fetch', function(e){
  var req = e.request; if (req.method !== 'GET') return;
  var u; try { u = new URL(req.url); } catch (x) { return; }
  if (u.origin !== self.location.origin || u.search || !GCBRX.test(u.pathname)) return;
  e.respondWith(caches.open(GCB).then(function(c){ return c.match(u.pathname).then(function(hit){ return hit || gcbGet(c, u.pathname); }); }).catch(function(){ return fetch(req); }));
});
/* patch FRESH6 (owner 12/23: "after updates they should be … loading … at 6am … not reloading stuff that's already been loaded just new stuff"):
   a new version is fetched while the CRM is closed — only the files that changed, then the page, kept only when it really is that build.
   It runs on a push that is being shown anyway and on the browser's own periodic wake (Android / Chrome, app installed); an iPhone has only
   the first. Nothing about anyone is read: the site's own files. At most every 20 min; not in data-saver mode. */
var freshAt = 0;
function freshen(){
  var nc = self.navigator && self.navigator.connection; if (Date.now() - freshAt < 20 * 60e3 || (nc && nc.saveData)) return Promise.resolve(false);
  freshAt = Date.now();
  return caches.open(SHELL).then(function(c){ return readMeta(c).then(function(m){
    if (!m || !m.build || m.off) return false;
    return liveBuild(8000).then(function(live){
      if (!live || live === m.build) return false;
      return fetch('/gcb/build-' + encodeURIComponent(live) + '.json', { cache: 'no-cache' }).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(j){
        if (!j || !Array.isArray(j.files) || !j.files.length) return false;
        return gcbMsg({ gcbPrefetch: j.files }).then(function(){ return fetch(PAGE, { cache: 'no-cache', credentials: 'same-origin' }); }).then(function(r){
          if (!r || !r.ok || r.status !== 200 || r.redirected) return false;
          return r.clone().text().then(function(t){ var b = /var BUILD_ID = "([^"]{1,60})"/.exec(t); if (!b || b[1] !== live) return false;
            return c.put(PAGE, r).then(function(){ return c.put(META, new Response(JSON.stringify({ build: live, at: Date.now(), mode: m.mode, stale: false }), { headers: { 'content-type': 'application/json' } })); }).then(function(){ return true; }); });
        });
      });
    });
  }); }).catch(function(){ return false; });
}
self.addEventListener('periodicsync', function(e){ if (e.tag === 'gc-fresh') e.waitUntil(freshen()); });
function gcbMsg(d){
  var want = (d.gcbPrefetch || []).filter(function(p){ return GCBRX.test(String(p)); }), keep = d.gcbKeep ? d.gcbKeep.map(String) : null;
  return caches.open(GCB).then(function(c){
    return Promise.all(want.map(function(p){ return c.match(p).then(function(h){ return h || gcbGet(c, p).catch(function(){}); }); })).then(function(){
      if (!keep || !keep.length) return;
      return c.keys().then(function(ks){ return Promise.all(ks.map(function(k){ var p = ''; try { p = new URL(k.url).pathname; } catch (x) {} if (keep.indexOf(p) < 0) return c.delete(k); })); });
    });
  }).catch(function(){});
}
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;               /* data, scripts, functions, uploads: never touched */
  var u; try { u = new URL(req.url); } catch (x) { return; }
  if (u.origin !== self.location.origin || (u.pathname !== '/' && u.pathname !== '/index.html')) return;   /* other pages: as before */
  if (/(^|[?&])nosw=/.test(u.search)) return;
  var id = e.resultingClientId || '', t0 = Date.now();
  e.respondWith(caches.open(SHELL).then(function(c){
    return readMeta(c).then(function(meta){
      if (!meta || !meta.build || meta.off) return null;
      return c.match(PAGE).then(function(hit){ return hit ? { hit: hit, meta: meta } : null; });
    });
  }).catch(function(){ return null; }).then(function(s){
    /* patch FRESH6: a phone opens at once from the copy it saved in the last 36 hours, without asking anything first; the page looks for a newer
       version itself, fetches only what changed and is the new version at the next open (or once it is put away). The update's own reload
       (?gcv=), a person's own refresh when a newer version is known, and an older copy: as before. */
    if (s && s.meta.mode === 'fast' && !/[?&]gcv=/.test(u.search) && !(s.meta.stale && /^(reload|no-cache|no-store)$/.test(req.cache || '')) && Date.now() - (+s.meta.at || 0) < 36 * 3600e3 && Date.now() >= (+s.meta.at || 0)) {
      remember(id, { from: 'cache', build: s.meta.build, mode: 'fast', live: s.meta.staleFor || '?', ms: Date.now() - t0 }); return s.hit;
    }
    if (s && s.meta.mode === 'fast' && !s.meta.stale) {
      /* patch AUTOUPD: the copy only when it IS the live build (or there is no answer: no signal). The owner's iPhone opened a
         3-day-old copy at every launch after a release: nothing asked which build was live before answering. */
      return liveBuild(1500).then(function(live){
        if (!live || live === s.meta.build) { remember(id, { from: 'cache', build: s.meta.build, mode: 'fast', live: live || '?', ms: Date.now() - t0 }); return s.hit; }
        caches.open(SHELL).then(function(c){ return c.put(META, new Response(JSON.stringify(Object.assign({}, s.meta, { stale: true, staleFor: live })), { headers: { 'content-type': 'application/json' } })); }).catch(function(){});
        return netFirst(req, 0).then(function(r){ remember(id, { from: 'network', build: s.meta.build, mode: 'fast', stale: true, live: live, ms: Date.now() - t0 }); return r; },
          function(err){ remember(id, { from: 'cache-offline', build: s.meta.build, mode: 'fast', why: String(err && err.message || err).slice(0, 80), ms: Date.now() - t0 }); return s.hit; });
      });
    }
    var wait = s ? (s.meta.mode === 'fast' ? 0 : 8000) : 0;
    return netFirst(req, wait).then(function(r){
      remember(id, { from: 'network', build: s ? s.meta.build : '', mode: s ? s.meta.mode : '', stale: !!(s && s.meta.stale), ms: Date.now() - t0 });
      return r;
    }, function(err){
      if (s) { remember(id, { from: 'cache-offline', build: s.meta.build, mode: s.meta.mode, why: String(err && err.message || err).slice(0, 80), ms: Date.now() - t0 }); return s.hit; }
      throw err;
    });
  }));
});
self.addEventListener('message', function(e){
  var d = e.data || {}, src = e.source;
  if (d.gcBuildA !== undefined) { try { if (src && src.id) answered[src.id] = String(d.gcBuildA || '?'); } catch (x) {} return; }   /* patch STALEAPP */
  if (d.gcbPrefetch || d.gcbKeep) { e.waitUntil(gcbMsg(d).then(function(){ if (d.gcbId) { try { src && src.postMessage({ gcbDone: d.gcbId }); } catch (x) {} } })); return; }   /* patch LOADSPLIT */
  if (d.gcShellQ) { try { src && src.postMessage({ gcShellA: served[src.id] || { from: 'unknown' } }); } catch (x) {} return; }
  if (d.gcShellOff) {   /* this device turned the saved copy off: empty it, remember "off" */
    e.waitUntil(caches.delete(SHELL).then(function(){ return caches.open(SHELL); }).then(function(c){
      return c.put(META, new Response(JSON.stringify({ off: true, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
    }).catch(function(){}));
  }
});
