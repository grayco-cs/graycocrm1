#!/usr/bin/env python3
"""patch RSOPEN (owner 12/27, pick 7): RoofScout's menu entry opened an empty view on a computer. The page waited for the outside map library
(unpkg.com: a style sheet and a script in front of everything else) and showed nothing at all meanwhile; slow or blocked = empty for good.
Now RoofScout shows "Loading" at once, its lists open without the map, and the map draws itself when the library is there. Its top bar inside the
CRM is light like the rest (pick 2). Edits roofscout/index.html, js/app.js, css/styles.css. Test: tools/tests/test_RSOPEN.mjs. Idempotent."""
import os, sys
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'roofscout'); n = 0
def edit(name, R):
    global n
    p = os.path.join(root, name); t = open(p, encoding='utf-8', newline='').read(); k = n
    for a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('RSOPEN %s: %d of: %s' % (name, t.count(a), a[:90]))
        t = t.replace(a, b); n += 1
    if n != k: open(p, 'w', encoding='utf-8', newline='').write(t)
edit('index.html', [
 ('<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"', '<link rel="stylesheet" media="print" onload="this.media=\'all\'" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"'),
 ('<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"', '<script async id="map-lib" onerror="window.__noMap=1;window.dispatchEvent(new Event(\'maplib\'))" onload="window.dispatchEvent(new Event(\'maplib\'))" src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"'),
 ('<div id="loading" class="login" hidden>', '<div id="loading" class="login">'),
])
edit('js/app.js', [
 ("""      el.innerHTML = '<div class="map-off">The satellite map needs an internet connection. Everything else works without it.</div>';
      return;
    }
""", """      el.innerHTML = '<div class="map-off">' + (window.__noMap ? 'The satellite map needs an internet connection. Everything else works without it.' : 'Loading the map…') + '</div>';
      return;   // drawn when the library arrives (the 'maplib' event)
    }
    el.innerHTML = '';
"""),
 ("""  start();
})();""", """  window.addEventListener('maplib', function () { if (me && state && tab === 'map' && !map && $('#map')) { initMap(); renderScanResults(); } });
  start();
})();"""),
])
edit('css/styles.css', [
 (".embedded .topbar { padding: 6px 12px; }", """.embedded .topbar { padding: 6px 12px; background: #fff; color: var(--ink); border-bottom: 1px solid #e2dccd; }
.embedded .app-name { color: #8a6400; }
.embedded .tabs button, .embedded .me { color: #44403c; }
.embedded .tabs button:hover { color: #1c1917; background: #f5f1e6; }
.embedded .tabs button.on { color: #1c1917; background: #fcf0cf; box-shadow: inset 0 -3px 0 #d4a017; }
.embedded .login { background: var(--bg); }"""),
])
print('RSOPEN: %d edits' % n if n else 'RSOPEN: already patched')
