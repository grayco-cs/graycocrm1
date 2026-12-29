#!/usr/bin/env python3
"""patch FRESH6 (owner 12/23: "After updates they should be updating and loading all info into people's CRMs at 6am. I don't want them opening up app and CRM desktop at 8 to
work and it's loading, lagging and messing them up … computers shouldn't be reloading stuff that's already been loaded, just new stuff").   Run twice = already patched.
1. Night: a computer left open looks for a new version once a night, at its own random minute between 4:00 and 5:30 AM Central, also behind a locked screen (the page's own
   once-a-minute version check asked nothing while hidden), and takes it there: files first, then one reload — never over typed text, an open sheet or a save on its way.
2. Day: no reload in the person's face. A copy that is at most a day behind waits until the page is put away (15 s on a phone, 10 min on a computer) or 3 idle minutes; its
   new files are fetched before that, so the reload downloads nothing. An older copy still updates at once (STALEAPP's rule).
3. The saved page is replaced only once the new version's files are on the device; the browser's own periodic wake (Android / Chrome, installed app) is asked for.
4. Every open and every update threw away the saved script files (the clean-up of old caches spared only the page): they stay now.
5. FIELDWATCH reads a script's line from the page's list (tools/build_split.mjs no longer writes the line into the file: that renamed nearly every file at every release).
Also edited (sources): tools/bootwatch_late.js (the page carries it without its notes), crm-push-sw.js, fieldwatch.js, tools/build_split.mjs."""
import os, sys, subprocess
H = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html'); L = os.path.join(H, 'bootwatch_late.js')
def rep(t, a, b):
    if b in t: return t
    assert t.count(a) == 1, (t.count(a), a[:110]); return t.replace(a, b)
LATE = [
("  var whyBusy = function(){\n    try {\n      var t = Date.now();\n      if (D.visibilityState === 'hidden') return 'hidden';\n",
"""  /* patch FRESH6: put away (a phone 15 s, a computer 10 min; 1 – 6 AM Central: 2 min) is the best moment there is, and at night also a locked screen */
  var hidAt = D.visibilityState === 'hidden' ? Date.now() : 0;
  var night = function(){ try { var h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date()) % 24; return h >= 1 && h < 6; } catch (e) { return false; } };
  var away = function(t){ return !!hidAt && t - hidAt >= (night() ? CFG.night : kind() === 'pc' ? CFG.awayPc : CFG.awayPhone); };
  CFG.night = CFG.night || 120000; CFG.awayPc = CFG.awayPc || 600000; CFG.awayPhone = CFG.awayPhone || 15000; CFG.young = CFG.young || 180000;
  try { D.addEventListener('visibilitychange', function(){ hidAt = D.visibilityState === 'hidden' ? Date.now() : 0; if (hidAt && autoT0 && !going) sched(Math.min(night() ? CFG.night : 1e9, kind() === 'pc' ? CFG.awayPc : CFG.awayPhone) + 300); else if (!hidAt && autoT0 && !going) sched(500); }); } catch (e) {}
  /* at most a day behind, and usable: it can wait for a quiet moment */
  var dayNo = function(v){ var m = /(\\d{4}-\\d\\d-\\d\\d)/.exec(s(v)); return m ? Date.parse(m[1]) / 864e5 : 0; };
  var young = function(){ var a = dayNo(W.__GC_BUILD_ID__ || B.build), b = dayNo(LIVE.v); return !!a && !!b && b - a <= 1 && (B.m.paint != null || ms() < 60000); };
  /* the new version's files come first (FASTOPEN keeps them): the reload then downloads nothing. 4 min at most, three tries */
  var askAt = 0, prepV = '', prepAt = 0, prepOk = false, prepN = 0;
  var ready = function(){
    try {
      var F = W._gcFastOpen && W._gcFastOpen.sw; if (!F || !F.refresh || !(NAV.serviceWorker && NAV.serviceWorker.controller)) return true;
      var t = Date.now(); if (prepV !== LIVE.v) { prepV = LIVE.v; prepAt = 0; prepN = 0; prepOk = false; }
      if (!prepOk && prepN < 3 && t - prepAt > 60000) { if (!hidAt && kind() !== 'pc' && ms() < 30000) return false; prepAt = t; prepN++; var v = prepV; F.refresh('update').then(function(ok){ if (ok && v === prepV) prepOk = true; }, function(){}); }
      return prepOk || (prepN >= 3 && t - prepAt > 60000);
    } catch (e) { return true; }
  };
  var whyBusy = function(){
    try {
      var t = Date.now(), aw = away(t);
      if (D.visibilityState === 'hidden' && !aw) return 'hidden';
"""),
("      if (!fr && U.act && t - U.act < Math.max(CFG.act, CFG.idle)) return 'in use';", "      if (!fr && !aw && U.act && t - U.act < Math.max(CFG.act, CFG.idle)) return 'in use';"),
("      return fr ? '' : screenOk();\n", """      if (fr) return '';
      if (young()) { if (!aw && !gateUp() && t - Math.max(T0, U.act || 0, U.vis || 0) < CFG.young) return 'waits for a quiet moment'; if (!ready()) return 'getting the new version'; }
      return aw && (night() || kind() === 'pc') ? '' : screenOk();
"""),
("      if (!fr && t - U.vis < CFG.idle && (U.act || B.m.paint != null) && U.vis > T0 + 1000) return 'just back on screen';", "      if (!fr && !aw && t - U.vis < CFG.idle && (U.act || B.m.paint != null) && U.vis > T0 + 1000) return 'just back on screen';"),
("      if (/^gc-crm-shell-/.test(n) && W._gcFastOpen", "      if (/^gc-crm-gcb-/.test(n)) return null;   /* patch FRESH6: the script files are named by their content: never old, never thrown away here */\n      if (/^gc-crm-shell-/.test(n) && W._gcFastOpen"),
("  var front = function(t){ t = t || Date.now(); return D.visibilityState !== 'hidden' && (", "  var front = function(t){ t = t || Date.now(); return D.visibilityState !== 'hidden' && !young() && ("),
("    var t = Date.now(), fr = front(t), why = whyBusy(); B.updWait = why;\n", "    if (!LIVE.v) { B.updWait = 'which version?'; if (Date.now() - askAt > 15000) { askAt = Date.now(); fetchLive(); } sched(1000); return; }   /* patch FRESH6: told by the page's own check before this one had its answer: never a reload on a guess */\n    var t = Date.now(), fr = front(t), why = whyBusy(); B.updWait = why; if (why && young()) ready();   /* patch FRESH6: fetched meanwhile */\n"),
("    if (fr && /^(saving|uploading|not sent)/.test(why)) {", """    if (hidAt && away(t) && /^not sent/.test(why)) flush();   /* patch FRESH6: put away with something not sent: sent first */
    if (fr && /^(saving|uploading|not sent)/.test(why)) {"""),
("  autoImpl = autoUpdate;\n", """  autoImpl = autoUpdate;
  /* once a night, at this device's own minute (4:00 – 5:30 AM Central: after the night's release), asked by the page's own once-a-minute version check: → true when it is time to look */
  W._gcNightLook = function(){
    try {
      if (!night()) return false; var k = 'gc_night_look', o = {}; try { o = JSON.parse(get(k) || '{}') || {}; } catch (e) {}
      if (!(o.m >= 180 && o.m < 270)) o.m = 180 + Math.floor(Math.random() * 90);
      var f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hour12: false, day: 'numeric' }).formatToParts(new Date()), g = {}; f.forEach(function(x){ g[x.type] = +x.value; });
      if (o.d === g.day || (g.hour % 24 - 1) * 60 + g.minute < o.m) { set(k, JSON.stringify(o)); return false; }
      o.d = g.day; set(k, JSON.stringify(o));
      checkImpl(false); try { if (typeof W._gcPullNow === 'function') W._gcPullNow(); } catch (e) {}   /* the changes since the last pull, so the morning has nothing to wait for */
      return true;
    } catch (e) { return false; }
  };
"""),
]
def strip(late):   # the page's copy: what patch_BOOTWATCH.py makes of the source (notes dropped)
    return subprocess.check_output([sys.executable, os.path.join(H, 'patch_BOOTWATCH.py'), '--print']).decode('utf-8').split('\n\0\n')[1]
src = open(L, encoding='utf-8').read(); s0 = src
if 'patch UPDSOON' in src: print('FRESH6 already patched'); sys.exit(0)   # patch_UPDSOON.py keeps the page's copy the same as the source from there on
for a, b in LATE: src = rep(src, a, b)
t = open(P, encoding='utf-8', newline='').read(); t0 = t
HEAD = '<script type="text/plain" id="gc-bw-late">\n'; i = t.index(HEAD) + len(HEAD); j = t.index('</script>', i)
if src != s0:
    assert t[i:j].rstrip('\n') == strip(s0).rstrip('\n'), 'the page\'s late part is not tools/bootwatch_late.js any more'
    open(L, 'w', encoding='utf-8').write(src)
gen = strip(src); assert '</script' not in gen.lower() and '_gcNightLook' in gen
t = t[:i] + gen + '\n' + t[j:]
# the once-a-minute check also looks at night, behind a locked screen
t = rep(t, "  function checkVersion(){\n    if(document.hidden) return;\n", "  function checkVersion(){\n    if(document.hidden){ try{ if(!window._gcNightLook && window._gcBootWatch) window._gcBootWatch.upd(); if(window._gcNightLook) window._gcNightLook(); }catch(e){} return; }   /* patch FRESH6: once a night */\n")
# every open emptied the cache of the CRM's own script files (only the saved page was spared): a phone fetched them again and again
t = rep(t, "if(!/^gc-crm-shell-/.test(n))caches.delete(n)", "if(!/^gc-crm-(shell|gcb)-/.test(n))caches.delete(n)")
# files first, then the page
t = rep(t, """      return c.put(PAGE, r).then(function(){ ST.kept++;""", """      var pre = null; try { pre = W.__gcbKept ? W.__gcbKept(live) : null; } catch (e) {}   /* patch FRESH6: the new version's files first, then the page that needs them */
      return Promise.resolve(pre).then(function(){ return c.put(PAGE, r); }).then(function(){ ST.kept++;""")
t = rep(t, "        .then(function(){ try { if (W.__gcbKept) W.__gcbKept(live); } catch (e) {} log('kept build '", "        .then(function(){ log('kept build '")
t = rep(t, "  reg.then(function(){ return refresh('open'); });", """  reg.then(function(){ return refresh('open'); });
  /* patch FRESH6: Android / Chrome with the app installed may wake the worker now and then (the browser decides when, on a good connection); an iPhone has nothing like it */
  reg.then(function(){ return NAV.permissions && NAV.permissions.query ? NAV.permissions.query({ name: 'periodic-background-sync' }).then(function(p){ if (p && p.state === 'granted') return NAV.serviceWorker.ready.then(function(r){ if (r.periodicSync) return r.periodicSync.register('gc-fresh', { minInterval: 12 * 3600e3 }); }); }) : 0; }).catch(function(){});""")
t = rep(t, "function post(m){ return worker().then(function(a){ if (a) a.postMessage(m); }).catch(function(){}); }", """function post(m){ return worker().then(function(a){ if (a) a.postMessage(m); }).catch(function(){}); }
/* patch FRESH6: … and says when they are there (2 min at most) */
var NG = 0;
function postWait(m){ return new Promise(function(res){ m.gcbId = 'g' + Date.now() + '.' + (++NG); var on = function(e){ if (e.data && e.data.gcbDone === m.gcbId) { NAV.serviceWorker.removeEventListener('message', on); res(true); } }; NAV.serviceWorker.addEventListener('message', on);
  (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ res(false); }, 120000); post(m); }); }""")
t = rep(t, """  if (!mine().length || !build) return;
  (build === W.__gcbBuild ? Promise.resolve(mine()) : list(build)).then(function(f){ if (f.length) post({ gcbPrefetch: f, gcbKeep: mine().concat(f) }); });""",
"""  if (!mine().length || !build) return Promise.resolve();
  return (build === W.__gcbBuild ? Promise.resolve(mine()) : list(build)).then(function(f){ if (f.length) return postWait({ gcbPrefetch: f, gcbKeep: mine().concat(f) }); });""")
# FIELDWATCH: word for word fieldwatch.js
fw = [x for x in open(os.path.join(H, '..', 'fieldwatch.js'), encoding='utf-8').read().split('\n') if x.startswith('  function lineAt(')]; pg = [x for x in t.split('\n') if x.startswith('  function lineAt(u, l){ var m = /[?&]gcbL=')]
assert len(fw) == 1 and len(pg) == 1; t = t.replace(pg[0], fw[0])
if t == t0 and src == s0: print('FRESH6 already patched')
else: open(P, 'w', encoding='utf-8', newline='').write(t); print('FRESH6 patched')
