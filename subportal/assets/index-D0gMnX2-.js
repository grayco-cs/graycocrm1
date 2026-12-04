/* GrayCo Bids — patch BIDSITEOK: this is an OLD bundle name. A page opened before an update (a home-screen app, a tab left open)
   still asks for it; before, it got a 404 and the bid site was a white screen. Now it loads the current site (once a minute at most),
   else it shows a link to open it. Nothing else runs here. */
(function () {
  var k = 'gc_bids_stale_reload', last = 0;
  try { last = Number(sessionStorage.getItem(k)) || 0; } catch (e) { last = 0; }
  if (Date.now() - last > 60000) {
    try { sessionStorage.setItem(k, String(Date.now())); } catch (e) { /* storage blocked: still reload once */ }
    var go = function () { try { location.reload(); } catch (e) { /* ignore */ } };
    try { fetch(location.pathname + location.search, { cache: 'reload', credentials: 'same-origin' }).then(go, go); } catch (e) { go(); }
    return;
  }
  var r = document.getElementById('root') || document.body;
  if (r) r.innerHTML = '<div style="font:16px system-ui,-apple-system,sans-serif;padding:24px;text-align:center;color:#1b1b1b">GrayCo Bids was updated. <a href="./" style="font-weight:700">Tap here to open it</a>.</div>';
})();
