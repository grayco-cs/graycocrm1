/* staykeep-bids.js — patch STAYSIGNEDIN (owner 12/15: "Make sure everyone that signs in once stays signed in"), the bid site
   (bids.grayco-cs.com). Loaded by subportal/index.html BEFORE the app's bundle; the bundle (subportal-app/src/auth.js) is not
   changed: it already keeps its Supabase sign-in in localStorage (gc_auth_v1), renews it before it runs out and once more on a 401.
   What this adds: iPhone Safari erases a site's storage after 7 days of Safari use without a visit (a full phone can too) — the
   sub then met the sign-in although nobody signed them out. So:
     · every time the app saves a NEW sign-in (sign-in, renewal), it is sent to /.netlify/functions/staykeep (keep), which keeps a
       sealed backup in an HttpOnly cookie the page cannot read (GrayCo staff only when not hourly — the server decides);
     · the page opened with no sign-in in storage, a backup on this device (the server's plain gc_skeep_bids_on flag) and no
       Sign out here → asks for it back once (restore: the server renews it with Supabase itself, so a revoked / banned /
       signed-out sign-in comes back as nothing) and opens again signed in;
     · Sign out (the app removes gc_auth_v1) → the backup is removed too and this device stays signed out (gc_auth_out).
   No timers that call the cloud: a call only when the sign-in changes, and once a month for a sign-in made before this. */
(function(){
  'use strict';
  try {
    if (!/^bids\./i.test(location.hostname) && window.__GC_SKEEP_ANYHOST__ !== true) return;   /* crm.grayco-cs.com/subportal/: the CRM keeps it */
    if (!window.fetch || !window.localStorage || !/^https?:$/.test(location.protocol)) return;
    var KEY = 'gc_auth_v1', FN = '/.netlify/functions/staykeep', OUT = 'gc_auth_out', APP = 'bids', ON = /(?:^|;\s*)gc_skeep_bids_on=1(?:;|$)/;
    var LS = window.localStorage, SP = Storage.prototype, pSet = SP.setItem, pRem = SP.removeItem, pGet = SP.getItem;
    var kept = '', timer = null;
    var get = function(k){ try { return pGet.call(LS, k); } catch (e) { return null; } };
    var post = function(body, tok){
      var h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok;
      return fetch(FN, { method: 'POST', headers: h, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' })
        .then(function(r){ return r.json().then(function(j){ return { status: r.status, json: j || {} }; }, function(){ return { status: r.status, json: {} }; }); });
    };
    var parse = function(v){ try { var j = JSON.parse(v || 'null'); return j && j.access_token && j.refresh_token ? j : null; } catch (e) { return null; } };
    var note = function(v){
      var s = parse(v); if (!s || s.refresh_token === kept) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function(){
        timer = null; var now = parse(get(KEY)); if (!now || now.refresh_token === kept) return;
        var rt = now.refresh_token; kept = rt;
        post({ action: 'keep', app: APP, refresh_token: rt }, now.access_token).then(function(r){
          if (!(r.status === 200 && r.json.ok === true)) { if (r.status >= 500 || r.status === 0) kept = ''; return; }
          if (r.json.long === true) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function(){}); } catch (e) {} }
        }, function(){ kept = ''; });
      }, 1500);   /* the app may save twice in a row (sign-in, then its profile): one call */
    };
    SP.setItem = function(k, v){
      var r = pSet.apply(this, arguments);
      try { if (this === LS && k === KEY) { pRem.call(LS, OUT); note(v); } } catch (e) {}
      return r;
    };
    SP.removeItem = function(k){
      var had = false; try { had = this === LS && k === KEY && !!pGet.call(LS, KEY); } catch (e) {}
      var r = pRem.apply(this, arguments);
      if (had) { kept = ''; try { pSet.call(LS, OUT, '1'); } catch (e) {} post({ action: 'forget', app: APP }).catch(function(){}); }
      return r;
    };
    var cur = get(KEY);
    if (!cur && get(OUT) !== '1' && ON.test(document.cookie || '')) {
      var tried = ''; try { tried = sessionStorage.getItem('gc_skeep_try') || ''; sessionStorage.setItem('gc_skeep_try', '1'); } catch (e) {}
      if (!tried) post({ action: 'restore', app: APP }).then(function(r){
        var ss = r.status === 200 && r.json.ok === true && r.json.session;
        if (!ss || !ss.access_token || !ss.refresh_token || !ss.user || get(KEY)) return;
        var now = Math.floor(Date.now() / 1000);
        var v = JSON.stringify({ access_token: ss.access_token, refresh_token: ss.refresh_token, expires_at: ss.expires_at || now + (Number(ss.expires_in) || 3600),
          email: String(ss.user.email || '').toLowerCase(), uid: String(ss.user.id || ''), role: '', roleKnown: false, validatedAt: Date.now() });
        kept = ss.refresh_token;
        try { pSet.call(LS, KEY, v); } catch (e) { return; }
        if (get(KEY) === v) location.reload();   /* the app starts again with the sign-in in place */
      }, function(){});
    } else if (cur) {
      var mk = 'gc_skeep_m_' + new Date().toISOString().slice(0, 7);
      if (!get(mk)) { try { pSet.call(LS, mk, '1'); } catch (e) {} setTimeout(function(){ note(get(KEY)); }, 4000); }   /* a sign-in from before this, and the backup's cookie renewed once a month */
    }
    window.__gcStayKeep = { kept: function(){ return kept; } };
  } catch (e) {}
})();
