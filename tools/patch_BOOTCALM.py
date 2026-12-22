#!/usr/bin/env python3
"""patch BOOTCALM (owner 12/22: "fix some areas of the CRM for speed and lagging"). While the page is still being read, the screen / badge /
sweep scripts' repeating checks and their delayed one-shots wait (the PBQUIET gate, as for the PlanBuilder tab): on a phone they made the page
restyle itself over and over before anything could be used. They start the moment the page is read (DOMContentLoaded). Saves, the outbox, every
sync engine, sign-in and the start-up screens: as before. Off on a device: localStorage gc_bootcalm_off = '1'. A second run says "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = [("try { PQ.off = W.localStorage.getItem('gc_pbquiet_off') === '1'; } catch (e) {}\n",
"""try { PQ.off = W.localStorage.getItem('gc_pbquiet_off') === '1'; } catch (e) {}
/* patch BOOTCALM (owner 12/22, speed): the same gate while the page is still being read; it opens at DOMContentLoaded (or after 60 s) */
PQ.boot = false; try { PQ.boot = !PQ.off && D.readyState === 'loading' && W.localStorage.getItem('gc_bootcalm_off') !== '1'; } catch (e) {}
function pqBootEnd(){ if (!PQ.boot) return; PQ.boot = false; PQ.bootMs = Date.now() - PQ.at; pqOnAt = 0; try { pqTick(); } catch (e) {} }
if (PQ.boot) { PQ.on = true; PQ.at = Date.now(); D.addEventListener('DOMContentLoaded', pqBootEnd); W.setTimeout(pqBootEnd, 60000); }
"""),
("  if (PQ.off) return false;\n  var n = Date.now(); if (n - pqOnAt < 200) return pqOnV; pqOnAt = n;",
 "  if (PQ.off) return false;\n  if (PQ.boot) return true;   /* patch BOOTCALM */\n  var n = Date.now(); if (n - pqOnAt < 200) return pqOnV; pqOnAt = n;"),
("if (!PQ.off) nSI.call(W, function(){\n  var on = pqOn(), n = Date.now();", "function pqTick(){   /* patch BOOTCALM: named, so the end of the opening runs it at once */\n  if (PQ.boot) return;\n  var on = pqOn(), n = Date.now();"),
("  if (on && !PQ.pb) { try { PQ.pb = pqPBUp(); } catch (e) {} }   /* the 📐 tab (not only a hidden page) */\n}, 400);",
 "  if (on && !PQ.pb) { try { PQ.pb = pqPBUp(); } catch (e) {} }   /* the 📐 tab (not only a hidden page) */\n}\nif (!PQ.off) nSI.call(W, pqTick, 400);"),
("  on: function(){ return pqOn(); }, flush:", "  on: function(){ return !PQ.boot && pqOn(); }, flush:"),
# the page's own scripts arriving (about 1,400 of them) are not a change on the screen: the add-ons' page watchers do not re-check it for them
("      if (o && typeof cb === 'function') f = function(muts, obs){\n",
 "      var calm = PQ.boot && !!o && pqClass(o) === 'park';   /* patch BOOTCALM */\n      if (o && typeof cb === 'function') f = function(muts, obs){\n        if (calm && PQ.boot && muts && muts.length && muts.every(onlyCode)) { S.codeSkips = (S.codeSkips || 0) + 1; return; }\n"),
("/* page watchers */\n", """/* patch BOOTCALM: a change that only added code (script / style / link) or the white space between, and took nothing away */
function onlyCode(m){
  if (m.type !== 'childList' || m.removedNodes.length) return false;
  for (var i = 0; i < m.addedNodes.length; i++) { var x = m.addedNodes[i]; if (x.nodeType === 1 ? !/^(SCRIPT|STYLE|LINK)$/.test(x.tagName) : (x.nodeType === 3 && /\\S/.test(x.nodeValue || ''))) return false; }
  return true;
}
/* page watchers */
""")]
# asked on every request / every record while opening: the width once a second, the Central-time formatter made once
WIDTH = ("function phone(){ var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }\nfunction pmPhone(){",
 "var phAt = 0, phV = false;   /* patch BOOTCALM: asked by every request; reading the width makes the browser lay the page out, so once a second */\nfunction phone(){ var n = Date.now(); if (n - phAt < 1000 && n >= phAt) return phV; phAt = n; var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return (phV = w > 0 && w <= 600); }\nfunction pmPhone(){")

DAY = ("  function centralDay(d){\n    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }",
 "  var CDF = null;   /* patch BOOTCALM: made once (making one is slow on a phone) */\n  function centralDay(d){\n    try { return (CDF || (CDF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }))).format(d); }")
def patch(name, pairs):
    f = os.path.join(R, name); t = open(f, encoding='utf-8').read(); n = 0
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (name, t.count(a), a[:80]); t = t.replace(a, b); n += 1
    if n: open(f, 'w', encoding='utf-8').write(t)
    print(name + (': patched (%d)' % n if n else ': already patched'))
patch('index.html', P + [WIDTH, DAY]); patch('tools/fieldsimple_net.js', [WIDTH])
# the page-watcher governor: each of ~110 watchers with something waiting asked "is the person still busy?" on its own 5 times a second (an open
# phone screen counts as busy, so all day: ~1,600 wake-ups a second). Now one shared question for all of them; nothing else about when they run changes.
GOV = [("  var Bare = (Native.prototype && typeof Native.prototype.constructor === 'function'",
"""  /* patch BOOTCALM: one shared wait for every watcher that has something to do (it was one timer each) */
  var waiting = [], waitT = 0, waitAt = 0;
  function waitIn(ms){ clearTimeout(waitT); waitAt = Date.now(); waitT = setTimeout(waitDone, ms); }
  function waitMore(f){ var q = window.__gcPBQuiet; waiting.push([f, q ? q.owner() : '']); if(!waitT || Date.now() - waitAt > 2000) waitIn(200); }
  function waitDone(){
    if(busy() || document.hidden){ waitIn(document.hidden ? 900 : 200); return; }
    var q = window.__gcPBQuiet, t0 = Date.now(), x; waitT = 0;
    while(waiting.length && Date.now() - t0 < 8){ x = waiting.shift(); try{ if(q && x[1]) q.run(x[1], x[0], null, []); else x[0](); }catch(e){} }
    if(waiting.length) waitIn(0);   /* the rest in the next slice: a tap gets in between */
  }
  var Bare = (Native.prototype && typeof Native.prototype.constructor === 'function'"""),
("      if(busy() || document.hidden){ t = setTimeout(flush, 200); return; } // wait until idle",
 "      if(busy() || document.hidden){ t = 1; waitMore(flush); return; } // wait until idle (patch BOOTCALM: together)")]
patch('index.html', GOV)
