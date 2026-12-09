#!/usr/bin/env python3
"""Idempotent patch STALEAPP (owner 12/8 9:25 PM, iPhone home-screen app: "Lagging bad here and how do I turn off drive mode").

Found (his phone's boot report, 12/9 03:25 UTC): build r136 (12/06) while r152/r153 were live — 17 releases behind. r136 is from
BEFORE AUTOUPD (12/07): its own page only updates at an idle moment on a main screen, which a phone used in short bursts never
reaches, and a home-screen app is resumed (not reloaded), so the old page lived on; its launches were answered by the copy kept
on the phone (an old service worker or the browser's HTTP cache: "src: http-cache"), and its update reload (location.reload)
can be answered from the same cache.
The fix:
  * BOOTWATCH: the update reload goes to the same address with ?gcv=<live build> (location.replace — a different address, so no
    cache can answer with the old page); one automatic update per live build (gc_bw_heal_for): if the page is still old after
    it, the "A newer version is ready — Tap to update" bar instead of another reload (no loop).
  * the STALEAPP block: /version.txt is looked at on pageshow / visibilitychange (visible) / online / focus (events only, no
    timer); the service worker is asked for a new version of itself (at most every 30 min); ?gcv= is taken off the address; the
    service worker's gcBuildQ is answered.
  * crm-push-sw.js (direct edit): the page is fetched from the network with cache "no-cache" (revalidated, never the HTTP
    cache's old copy); on activate it asks each open page which build it is — an iPhone page in the background that cannot
    answer (built before this patch) is reloaded.
  * _headers (direct edit): /, /index.html, /version.txt and /crm-push-sw.js say no-store / no-cache explicitly.
Drive mode (the owner's question + follow-ups 12/8–12/9):
  * OFF by default, per person (cloud gc_kv gc_drive_prefs_<e-mail> + a copy on the phone); on from 📅 My Schedule (top of the
    day), off with ✕ Hide on its heading or ☰ More → ⚙ Settings; off: ☑ To-dos / 🧲 Leads as two small rows on the admin Home.
  * Next stop / Call: only my own stops (My Schedule's rule) and my plan; never another person's; never a passed stop ("No more
    stops today — Plan tomorrow ›").
  * 🗺 Route: day tabs (today · rest of the week · next Monday), my appointments + suggested active jobs, ＋ Add a stop, order by
    time + distance, 🧭 Start route (Apple / Google Maps, legs), Move to ▸, 📅 Add to schedule (My Schedule's own add, once).
Lag (Home on the admin phone): see tools/tests/test_STALEAPP.mjs — the Drive mode tile counts are kept between paints.
Usage: python3 tools/patch_STALEAPP.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
MARK = 'patch STALEAPP'
src = open(path, encoding='utf-8').read()
if '<script id="gc-patch-staleapp">' in src:
    print('already patched'); sys.exit(0)

# ── BOOTWATCH (late part): the cache-busting update, once per live build ──
BW = [
    ("    updating = true; set(HEAL_K, String(Date.now()));",
     "    updating = true; set(HEAL_K, String(Date.now())); set('gc_bw_heal_for', s(LIVE.v));   /* patch STALEAPP: one automatic update per live build */"),
    ("      W.__GC_USER_WANTS_RELOAD__ = true;   /* a person asked: the CRM's reload guard lets it through */\n",
     "      W.__GC_USER_WANTS_RELOAD__ = true;   /* a person asked: the CRM's reload guard lets it through */\n"
     "      try { var bu = bust(LIVE.v); if (bu) { W.location.replace(bu); return; } } catch (e) {}   /* patch STALEAPP: a new address (?gcv=) — no cache can answer with the old page */\n"),
    ("  updateImpl = function(){\n",
     "  var bust = function(v){ try { var L0 = W.location, p = s(L0.pathname); if (p !== '/' && p !== '/index.html') return ''; var q = s(L0.search).replace(/([?&])gcv=[^&]*(&|$)/, function(m, a, b){ return b ? a : ''; }).replace(/[?&]$/, ''); return p + q + (q ? '&' : '?') + 'gcv=' + encodeURIComponent(s(v) || String(Date.now())) + (L0.hash || ''); } catch (e) { return ''; } };   /* patch STALEAPP: the same page with ?gcv=<live build> (the STALEAPP block takes it off the address again) */\n"
     "  updateImpl = function(){\n"),
    ("      if (!recent) autoUpdate();",
     "      var once = !!healed && get('gc_bw_heal_for') === live;   /* patch STALEAPP: this live build was tried once already — the bar, not another reload */\n"
     "      if (once) { B.old.once = 1; if (!recent) banner(live); } else if (!recent) autoUpdate();"),
]

# ── FIELDSIMPLE: Drive mode per person, my own stops only, the Route, the lag ──
FS = [
    ("function nextStop(){\n  var t = ymdLocal()",
     "function nextStop(){\n  if (W._gcDriveMode && W._gcDriveMode.next) { try { return W._gcDriveMode.next(); } catch (e) { warn(e); return null; } }   /* patch STALEAPP: only my own stops and my plan, never a passed one */\n  var t = ymdLocal()"),
    ("  var up = L.filter(function(r){ return r.m >= nm - 60; }); return (up.length ? up : L)[0] || null;",
     "  var up = L.filter(function(r){ return r.m >= nm - 30; }); return up[0] || null;   /* patch STALEAPP: never the first stop of the day once it passed */"),
    ("  var lab = ns ? s(ns.x.time || ns.x.startTime) + ' · ' + s((p && (p.name || p.client)) || ns.x.title) : 'No more stops today';",
     "  var lab = ns ? [s(ns.x.time || ns.x.startTime), s((p && (p.name || p.client)) || ns.x.title)].filter(Boolean).join(' · ') : 'No more stops today — Plan tomorrow ›';   /* patch STALEAPP */"),
    ("  var tc = tdCounts(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0, ldn = leadsOf().length;   /* APPRLAG */",
     "  var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0, ldn = leadsN();   /* APPRLAG */   /* patch STALEAPP: the counts kept between paints */"),
    ("  return '<div class=\"h\">🚗 Drive mode</div><div class=\"g\">' +",
     "  return '<div class=\"h\">🚗 Drive mode<button type=\"button\" class=\"gc-drv-x\" data-fs-dr=\"hide\" aria-label=\"Hide Drive mode\">✕ Hide</button></div><div class=\"g\">' +   /* patch STALEAPP */"),
    ("<button type=\"button\" data-fs-dr=\"leads\">🧲 Leads<small>' + ldn + ' open</small></button></div>';\n}\n",
     "<button type=\"button\" data-fs-dr=\"leads\">🧲 Leads<small>' + ldn + ' open</small></button>' + (W._gcDriveMode ? W._gcDriveMode.routeTile() : '') + '</div>';\n}\n"
     "/* patch STALEAPP: Drive mode off (the default) — ☑ To-dos and 🧲 Leads stay on the admin Home as two small rows (✅ Approvals is in the bar) */\n"
     "function offHtml(){ var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0; return '<div class=\"g g2\"><button type=\"button\" data-fs-dr=\"todo\">☑ To-dos<small>' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button><button type=\"button\" data-fs-dr=\"leads\">🧲 Leads<small>' + leadsN() + ' open</small></button></div>'; }\n"
     "/* patch STALEAPP (lag): the open-leads count is worked out again only when the leads list or the filter changed (it was every paint) */\n"
     "var LDN = { l: null, n: 0, f: '', at: 0 };\n"
     "function leadsN(){ var L = null; try { L = C2().leads; } catch (e) {} var len = Array.isArray(L) ? L.length : -1; if (LDN.l === L && LDN.len === len && LDN.f === LDV.f && Date.now() - LDN.at < 60000) return LDN.n; LDN.n = leadsOf().length; LDN.l = L; LDN.len = len; LDN.f = LDV.f; LDN.at = Date.now(); return LDN.n; }\n"
     "/* patch STALEAPP (lag, the biggest Home cost in the profile): the To-Do counts (with the whole approval set) were worked out on every paint — now at most every 10 s, and at once when the approvals change */\n"
     "var TDC = { at: 0, v: null };\n"
     "function tdCountsM(){ var t = Date.now(); if (TDC.v && t - TDC.at < 10000 && t >= TDC.at) return TDC.v; TDC.v = tdCounts(); TDC.at = t; return TDC.v; }\n"
     "W.addEventListener('gc-approvals-changed', function(){ TDC.at = 0; LDN.at = 0; });\n"
     "function drivePh(){ return phone() && !off() && !!(W._gcDriveMode && W._gcDriveMode.on()); }\n"),
    ("  var box = wrap.querySelector(':scope > .gc-fs-drive'), h = driveHtml();\n",
     "  var dOn = !W._gcDriveMode || W._gcDriveMode.on(), box = wrap.querySelector(':scope > .gc-fs-drive'), h = dOn ? driveHtml() : (adminPh() ? offHtml() : '');   /* patch STALEAPP */\n"
     "  if (!h) { if (box) box.remove(); return; }\n"),
    ("  else if (box !== wrap.firstElementChild) wrap.insertBefore(box, wrap.firstChild);\n  if (box.__h !== h) { box.innerHTML = h; box.__h = h; }\n}\n",
     "  else if (box !== wrap.firstElementChild) wrap.insertBefore(box, wrap.firstChild);\n  if (box.__h !== h) { box.innerHTML = h; box.__h = h; box.classList.toggle('gc-drv-off', !dOn); }\n}\n"),
    ("  if (adminPh()) { try { adminHome(); } catch (e) { warn(e); } try { moreGroup(); } catch (e) { warn(e); } }\n",
     "  if (adminPh() || drivePh()) { try { adminHome(); } catch (e) { warn(e); } }   /* patch STALEAPP: Drive mode for whoever turned it on */\n"
     "  if (adminPh()) { try { moreGroup(); } catch (e) { warn(e); } }\n"
     "  try { if (W._gcDriveMode && phone() && !off()) W._gcDriveMode.paint(); } catch (e) { warn(e); }   /* ☰ More → ⚙ Settings: 🚗 Drive mode on Home */\n"),
    ("  if (dr && adminPh()) {\n    var k = dr.getAttribute('data-fs-dr');\n",
     "  if (dr && (adminPh() || drivePh())) {\n    var k = dr.getAttribute('data-fs-dr');\n"
     "    if (k === 'hide' || k === 'route' || (k === 'next' && dr.classList.contains('dis'))) { stop(); if (W._gcDriveMode) W._gcDriveMode.tap(k); return; }   /* patch STALEAPP: ✕ Hide · 🗺 Route · Plan tomorrow › */\n"),
]

# ── PMFIELD 📅 My Schedule: the 🚗 Drive mode switch at the top of the day ──
PMF = [
    ("  var days = SV.view === 'week' ? [0, 1, 2, 3, 4, 5, 6].map(function(i){ return addDays(a, i); }) : [a];\n  days.forEach(function(d){\n",
     "  try { if (W._gcDriveMode && W._gcDriveMode.schedHtml) h += W._gcDriveMode.schedHtml(); } catch (e) { warn(e); }   /* patch STALEAPP: 🚗 Drive mode on / off, 🗺 Route */\n"
     "  var days = SV.view === 'week' ? [0, 1, 2, 3, 4, 5, 6].map(function(i){ return addDays(a, i); }) : [a];\n  days.forEach(function(d){\n"),
]

def apply(text, reps, where):
    for a, b in reps:
        n = text.count(a)
        if n != 1: sys.exit('anchor %s x%d in %s: %r' % (MARK, n, where, a[:90]))
        text = text.replace(a, b)
    return text

src = apply(src, BW + FS + PMF, 'index.html')
blk = open(os.path.join(HERE, 'staleapp_block.js'), encoding='utf-8').read()
src = src.rstrip('\n') + '\n<script id="gc-patch-staleapp">\n' + blk + '</script>\n'
# the source copies in tools/ get the same change (word for word with index.html)
for name, reps in (('bootwatch_late.js', BW), ('fieldsimple.js', FS)):
    p = os.path.join(HERE, name); t = open(p, encoding='utf-8').read()
    if MARK not in t:
        open(p, 'w', encoding='utf-8').write(apply(t, reps, name))
open(path, 'w', encoding='utf-8').write(src)
print('patched: STALEAPP (%d BOOTWATCH, %d FIELDSIMPLE, %d PMFIELD changes + the block)' % (len(BW), len(FS), len(PMF)))
