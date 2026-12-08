#!/usr/bin/env python3
"""EVE1207: the 12/7 evening device reports (Project Manager's PC on r142, Estimator's PC on r140).

1. Function calls before the sign-in. While the sign-in screen is up the CRM behind it already starts (dashboard tiles,
   To-Do sources, mail / comms / bid-hub / x10 / portal polls). Database reads waited for the sign-in, but calls to OUR
   functions went out with no sign-in token and were answered 401 (the PM's bid-hub x4, comms, mail-all, x10 x2,
   portal, portal-plus; the Estimator's and the Owner's bid-hub). Now a function call with no session waits for the
   sign-in like a database read (the CRM reloads once signed in, so it never goes out unsigned). The doors the sign-in
   screen itself uses (bootwatch, problem-report, password-reset, mkt-public, ...) and a call that brings its own
   Authorization header go out as before. A token that expired and could not be renewed is treated the same way.
2. Dead / slow taps that were not. The tap watch (PERFREP3) looked at the screen through window.MutationObserver,
   which by the time of the first tap is the "MutationObserver governor" (coalesced, and paused until 1.5 s after the
   last mouse move / key). A change on screen in the same instant was seen 1.5-3 s later: the To-Do's ⋯ / This week /
   Everything / Add, the customer portal's ‹ Back and Save, the Estimate Builder's [X] were counted dead or slow while
   the screen had changed at once (measured: 25 ms). The watch now uses the browser's own observer, taken before the
   governor is installed. With each report, the speed watch's own entries over 1 s (what ran: timer / interval / page
   watcher, the first words of the function's code) — a freeze report names what froze (Projects 7.3 s / 4.1 s).
3. Estimate saves not confirmed in 20 s. At start-up STUCKFIX holds writes of the estimate lists until those lists are
   loaded; on a desktop they loaded only for the Estimates screen or after 75 s with 20 s of no input, so a PM who kept
   working had the early estimate saves held for minutes ("no answer in 20 s", landed later). A held save now loads
   them at once on a desktop too (as on a phone), 5 s after the first held save.
4. A list waiting to be sent that this person can never send. A wait (SAVEKEEP) is kept across reloads; the push skipped
   a list with nothing on this computer (null / empty) without clearing it, so the PM's "timesheets" (a payroll list
   this computer does not keep) waited forever (31 min in the report, every open). Nothing to send and not this
   person's to write (SEC2): the wait is cleared.
"""
import sys

GROUPS = []

# 1. signed-out function calls wait for the sign-in
GROUPS.append(('/* EVE1207 fn */', [
  ("function offlineError(){ return Promise.reject(new TypeError('Failed to fetch (GrayCo: not signed in)')); }\n",
   "function offlineError(){ return Promise.reject(new TypeError('Failed to fetch (GrayCo: not signed in)')); }\n"
   "/* EVE1207 fn */ /* our functions answer staff only: with no session a call waits for the sign-in (the CRM reloads once signed in),\n"
   "   except the doors the sign-in screen itself uses and a call that brings its own Authorization */\n"
   "var FN_OPEN = { bootwatch: 1, 'problem-report': 1, 'password-reset': 1, 'mkt-public': 1, go: 1, 'track-call': 1, 'website-intake': 1, 'news-unsubscribe': 1 };\n"
   "function fnWaitsForSignIn(u, input, init){\n"
   "  if (S && S.access_token) return false;\n"
   "  var name = ''; try { name = new URL(u, location.href).pathname.split('/')[3] || ''; } catch (e) { return false; }\n"
   "  if (!name || FN_OPEN[name]) return false;\n"
   "  try { var h = new Headers((init && init.headers) || (input && typeof input === 'object' && !(input instanceof URL) && input.headers) || undefined); if (h.has('Authorization')) return false; } catch (e) {}\n"
   "  return true;\n"
   "}\n"),
  ("    return ensureFresh().then(function(){ return S ? nativeFetch(input, withAuth(input, init, false)) : nativeFetch(input, init); });\n"
   "  }\n"
   "  return nativeFetch(input, init);\n",
   "    return ensureFresh().then(function(){ return S ? nativeFetch(input, withAuth(input, init, false)) : gcFetch(input, init); });   /* EVE1207 fn: signed out meanwhile -> the rule below */\n"
   "  }\n"
   "  if (kind === 'fn' && fnWaitsForSignIn(u, input, init)) return whenUsable(init && init.signal).then(function(){ return gcFetch(input, init); });   /* EVE1207 fn */\n"
   "  return nativeFetch(input, init);\n"),
]))

# 2. the tap watch sees the screen at once; a freeze report names what froze
P3_REPS = [
  ("  var cur = null, mo = null, pd = null, lastScroll = -1e9,",
   "  var P3MO = W.MutationObserver;   /* EVE1207 taps: the browser's own observer — the governor installed later delays (and pauses) its callbacks 1.5-3 s */\n"
   "  var cur = null, mo = null, pd = null, lastScroll = -1e9,"),
  ("    try { if (!mo) mo = new W.MutationObserver(onMut);",
   "    try { if (!mo) mo = new (P3MO || W.MutationObserver)(onMut);   /* EVE1207 taps */\n         "),
  ("        r.saves = SAVE; r.savesOk = OKN; r.waits = waits(); } catch (e) {}",
   "        r.saves = SAVE; r.savesOk = OKN; r.waits = waits(); } catch (e) {}\n"
   "      try {   /* EVE1207 slow: the speed watch's entries over 1 s since this report began (what froze: its kind and the first words of its code) */\n"
   "        var t0s = Date.parse(TN.since) || 0, sl = W._gcSpeedLog && typeof W._gcSpeedLog.list === 'function' ? W._gcSpeedLog.list() : [];\n"
   "        r.slowFn = sl.filter(function(x){ return x && x.ms >= 1000 && x.at >= t0s && x.kind !== 'long task'; }).slice(0, 8).map(function(x){ return { at: new Date(x.at).toISOString(), ms: x.ms, kind: s(x.kind).slice(0, 20), what: s(x.what).replace(/\\S+@\\S+/g, '@').slice(0, 120) }; });\n"
   "      } catch (e) {}"),
]
GROUPS.append(('/* EVE1207 taps */', P3_REPS))

# 3. a held estimate save loads the estimate lists at once on a desktop too
GROUPS.append(('/* EVE1207 held */', [
  ("  if (now - H.t0 > (ph ? 600000 : 75000) && now - H.lastInput > 20000) { load('idle'); return; }",
   "  /* EVE1207 held: a desktop too — a save held for them loads them (5 s after the first held save; it waited for the Estimates screen or 75 s idle) */\n"
   "  if (!ph && H.held.length && now - H.held[0][0] >= 5000) { load('a save waited for them'); return; }\n"
   "  if (now - H.t0 > (ph ? 600000 : 75000) && now - H.lastInput > 20000) { load('idle'); return; }"),
]))

# 4. a wait for a list this person can never send is cleared
GROUPS.append(('/* EVE1207 unsent */', [
  ("      var _v = await idbGet(_k);\n"
   "      if(_v === null || _v === undefined) continue;\n"
   "      if(Array.isArray(_v) && _v.length === 0) continue;\n"
   "      // Skip anything byte-identical to what we last sent up.\n",
   "      var _v = await idbGet(_k);\n"
   "      if(_gcsvBad[_k] && (_v === null || _v === undefined || (Array.isArray(_v) && _v.length === 0))){   /* EVE1207 unsent: nothing here to send */\n"
   "        var _sx = window.__GC_SEC2, _sa = null; try{ _sa = _sx && _sx.access ? _sx.access() : null; }catch(e){}\n"
   "        if(_v === null || _v === undefined || (_sa && _sa.known && _sx.can && !_sx.can(_k, 'write', _sa))){ _gcsvOk(_k); try{ console.log('[GC Sync] \"' + _k + '\": nothing on this computer to send — no longer waiting.'); }catch(e){} }\n"
   "      }\n"
   "      if(_v === null || _v === undefined) continue;\n"
   "      if(Array.isArray(_v) && _v.length === 0) continue;\n"
   "      // Skip anything byte-identical to what we last sent up.\n"),
]))


def fix(path, groups):
    t = open(path, encoding='utf-8').read()
    done = 0
    for mark, reps in groups:
        if reps[0][1] in t:
            print(path, mark, 'already patched'); continue
        for a, b in reps:
            n = t.count(a)
            assert n == 1, (path, mark, a[:70], n)
        for a, b in reps:
            t = t.replace(a, b)
        done += 1; print(path, mark, 'patched')
    if done:
        open(path, 'w', encoding='utf-8').write(t)


if __name__ == '__main__':
    p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
    fix(p, GROUPS)
    # the PERFREP3 source the patch script reads stays the same as the page
    import os
    js = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'perfrep3.js')
    if os.path.exists(js):
        fix(js, [('/* EVE1207 taps */', P3_REPS)])
