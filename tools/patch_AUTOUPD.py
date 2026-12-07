#!/usr/bin/env python3
"""Idempotent patch AUTOUPD (12/07): an old copy of the CRM updates itself the moment the app is opened or comes back to the
front — the owner's iPhone (home-screen app) ran r116 for three days while r117..r136 went out ("nothing is different").

Found (gc_bootrep_ of his phone, 12-07 03:41Z): a fresh launch ("navigate"), answered by the FASTOPEN saved copy
("src: sw-shell") with r116 while r136 was live; the page saw it was old within seconds and then never reloaded during the
whole 6-minute use (no "heal"). Two causes:
  1. crm-push-sw.js (FASTOPEN, "fast" mode on a phone) answered every launch from the saved copy WITHOUT asking which build is
     live: the copy is only refreshed by a running page (30 s after the first screen, then a 6 MB download), so the first
     launch after a release always opened the OLD build.
  2. the automatic update (AUTOUPD / UPDSAFE, BOOTWATCH late part) reloads only at a quiet moment: no tap for 2 minutes, not in
     the first minute back on screen, on a main screen. A phone is used in short bursts and then put away (hidden = never), so
     that moment never came; a home-screen app is resumed, not reloaded, so the old page lived on for days.
The fix:
  * crm-push-sw.js: in "fast" mode the copy is used only when /version.txt (one tiny request, 1.5 s at most) says it IS the live
    build; a different live build marks the copy stale and the page comes from the network; no answer (no signal) = the copy,
    as before.
  * BOOTWATCH: "the front window" — the first 30 s after the page opens or comes back to the front (visibilitychange, and a
    pageshow from the back/forward cache): an old build reloads at once, without waiting for 2 idle minutes / a main screen.
    It still never reloads over text typed in a box, an open sheet / dialog / form, a file picker, or a save on its way: an
    upload in flight or not sent yet is pushed now (the CRM's own sync flush) and the reload waits for it to land. No dialog,
    no "Leave site?" (the reload goes through _gcReloadNow). After the window the old UPDSAFE rules apply as before.
    A return to the front is looked at after 15 s (was: once a minute, never in the first minute).
  * the bootwatch function keeps why an update waited (updWait) and when it ran (autoUpd / fg / pill), for the next report.
Also: tools/bootwatch_early.js / tools/bootwatch_late.js (the source copies) get the same change.
Usage: python3 tools/patch_AUTOUPD.py [index.html]
"""
import sys, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MARK = 'patch AUTOUPD'

# ── BOOTWATCH early part ──
EARLY = [
    ("cfg: { act: 120000, idle: 60000, file: 600000, pill: 1800000, tick: 2000 }",
     "cfg: { act: 120000, idle: 60000, file: 600000, pill: 1800000, tick: 2000, front: 30000 /* patch AUTOUPD: the front window */ }"),
    ("Date.now() - lastResume < 60e3 || Date.now() - T0 < 60e3",
     "Date.now() - lastResume < 15e3 || Date.now() - T0 < 15e3"),
    ("if (e && e.persisted) { lastResume = Date.now(); checkVersion(true); }",
     "if (e && e.persisted) { lastResume = Date.now(); U.vis = Date.now(); checkVersion(true); }"),
]

# ── BOOTWATCH late part ──
LATE = [
    ("      if (D.visibilityState === 'hidden') return 'hidden';\n      if (U.picker",
     "      if (D.visibilityState === 'hidden') return 'hidden';\n      var fr = front(t);   /* patch AUTOUPD: just opened / back to the front: no wait for idle minutes */\n      if (U.picker"),
    ("if (U.act && t - U.act < Math.max(CFG.act, CFG.idle)) return 'in use';",
     "if (!fr && U.act && t - U.act < Math.max(CFG.act, CFG.idle)) return 'in use';"),
    ("if (t - U.vis < CFG.idle && (U.act || B.m.paint != null) && U.vis > T0 + 1000) return 'just back on screen';",
     "if (!fr && t - U.vis < CFG.idle && (U.act || B.m.paint != null) && U.vis > T0 + 1000) return 'just back on screen';"),
    ("      return screenOk();\n",
     "      return fr ? '' : screenOk();\n"),
]
AUTO_NEW = r'''  /* patch AUTOUPD (12/07): the front window — the first CFG.front ms after the page opened or came back to the front. An old
     build then reloads at once (owner's iPhone ran r116 for 3 days: it was always "in use" or "just back on screen" while on
     screen, and "hidden" otherwise). Still never over typed text, an open sheet / dialog / form, a file picker or a save on its
     way: those are pushed now and waited for. No dialog of any kind. */
  var saveEp = -1, saveUntil = 0;   /* a save on its way when the window opened: it is waited for (at most 20 s more) */
  var front = function(t){ t = t || Date.now(); return D.visibilityState !== 'hidden' && (t - Math.max(T0, U.vis || 0) < (CFG.front || 0) || t < saveUntil); };
  var flushedAt = 0;
  var flush = function(){
    var t = Date.now(); if (t - flushedAt < 5000) return; flushedAt = t; B.flush = ms();
    try { if (typeof W._gcFlushSyncNow === 'function') W._gcFlushSyncNow(); else if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {}
  };
  var gen = 0, going = false;
  var sched = function(wait){ var g = ++gen; autoT = NST.call(W, function(){ if (g === gen) tick(); }, wait); };
  var tick = function(){
    autoT = null; autoN++;
    var t = Date.now(), fr = front(t), why = whyBusy(); B.updWait = why;
    if (!why) {
      B.autoUpd = ms(); if (fr) B.fg = ms(); dirty = true; autoToast(); going = true;
      /* looked at again just before the reload: a sheet or typing in that moment stops it */
      NST.call(W, function(){
        going = false;
        var w2 = whyBusy();
        if (w2) { B.updWait = w2; try { var tt = D.getElementById('gc-bw-updating'); if (tt) tt.remove(); } catch (e) {} sched(front() ? 500 : CFG.tick); return; }
        if (!update()) { autoT0 = 0; }
      }, fr ? 700 : 2000);
      return;
    }
    if (fr && /^(saving|uploading|not sent)/.test(why)) {   /* a save on its way: send it now, then reload once it landed */
      var ep = Math.max(T0, U.vis || 0); if (saveEp !== ep) { saveEp = ep; saveUntil = t + 20000; }
      flush();
    }
    if (t - autoT0 > CFG.pill) showPill();
    sched(fr ? 500 : (t - autoT0 > 600000 ? Math.max(CFG.tick, 5000) : CFG.tick));
  };
  var autoUpdate = function(){
    if (going) return;
    if (!autoN && !autoT) { try { ['keydown', 'input', 'compositionupdate'].forEach(function(ty){ D.addEventListener(ty, function(){ lastType = Date.now(); }, true); }); } catch (e) {} }
    autoT0 = autoT0 || Date.now();
    if (autoT && !front()) return;   /* waiting already; back at the front it is looked at again right away */
    sched(300);
  };
'''
AUTO_RX = re.compile(r"  var autoUpdate = function\(\)\{\n.*?\n  \};\n(?=  var autoToast = function\(\)\{)", re.S)

# ── crm-push-sw.js ──
SW_A = ("function netFirst(req, wait){",
        """/* patch AUTOUPD (12/07): which build is live — one tiny request, at most `wait` ms; '' = no answer (no signal) */
function liveBuild(wait){
  return new Promise(function(res){
    var done = false, t = setTimeout(function(){ if (!done) { done = true; res(''); } }, wait);
    fetch('/version.txt?sw=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r && r.ok ? r.text() : ''; }).then(function(v){
      if (done) return; done = true; clearTimeout(t); res(String(v || '').trim().slice(0, 60));
    }, function(){ if (!done) { done = true; clearTimeout(t); res(''); } });
  });
}
function netFirst(req, wait){""")
SW_B = ("""    if (s && s.meta.mode === 'fast' && !s.meta.stale) { remember(id, { from: 'cache', build: s.meta.build, mode: 'fast', ms: Date.now() - t0 }); return s.hit; }
    var wait""",
        """    if (s && s.meta.mode === 'fast' && !s.meta.stale) {
      /* patch AUTOUPD: the copy only when it IS the live build (or there is no answer: no signal). The owner's iPhone opened a
         3-day-old copy at every launch after a release: nothing asked which build was live before answering. */
      return liveBuild(1500).then(function(live){
        if (!live || live === s.meta.build) { remember(id, { from: 'cache', build: s.meta.build, mode: 'fast', live: live || '?', ms: Date.now() - t0 }); return s.hit; }
        caches.open(SHELL).then(function(c){ return c.put(META, new Response(JSON.stringify(Object.assign({}, s.meta, { stale: true, staleFor: live })), { headers: { 'content-type': 'application/json' } })); }).catch(function(){});
        return netFirst(req, 0).then(function(r){ remember(id, { from: 'network', build: s.meta.build, mode: 'fast', stale: true, live: live, ms: Date.now() - t0 }); return r; },
          function(err){ remember(id, { from: 'cache-offline', build: s.meta.build, mode: 'fast', why: String(err && err.message || err).slice(0, 80), ms: Date.now() - t0 }); return s.hit; });
      });
    }
    var wait""")

# ── netlify/functions/bootwatch.js ──
FN = ("heal: num(b.heal), left: num(b.left), retry: num(b.retry),",
      "heal: num(b.heal), left: num(b.left), retry: num(b.retry),\n    /* patch AUTOUPD: why the update waited, when it ran (fg = in the front window), the pill, a flush of unsent saves */\n    updWait: str(b.updWait, 60), autoUpd: num(b.autoUpd), fg: num(b.fg), pill: num(b.pill), flush: num(b.flush),")


def once(txt, old, new, where):
    n = txt.count(old)
    assert n == 1, '%s: anchor found %d times: %r' % (where, n, old[:90])
    return txt.replace(old, new, 1)


def patch_late(txt, where):
    for o, n in LATE: txt = once(txt, o, n, where)
    m = AUTO_RX.findall(txt)
    assert len(m) == 1, '%s: autoUpdate block found %d times' % (where, len(m))
    return AUTO_RX.sub(lambda _: AUTO_NEW, txt, count=1)


def patch_file(p, fn):
    txt = open(p, encoding='utf-8').read()
    if MARK in txt:
        print(os.path.relpath(p, ROOT) + ': already patched'); return
    out = fn(txt)
    assert MARK in out
    open(p, 'w', encoding='utf-8').write(out)
    print(os.path.relpath(p, ROOT) + ': patched')


def p_index(txt):
    a = txt.index('<script type="text/plain" id="gc-bw-late">'); b = txt.index('</script>', a)
    patch_late(txt[a:b], 'index.html late part')   # (the anchors are checked in the page's copy too)
    # the page's copy is exactly what patch_BOOTWATCH.py makes of tools/bootwatch_late.js (notes dropped; test_BOOTWATCH_early)
    import subprocess
    gen = subprocess.check_output([sys.executable, os.path.join(HERE, 'patch_BOOTWATCH.py'), '--print']).decode('utf-8').split('\n\u0000\n')[1]
    assert 'var saveEp = -1' in gen and '</script' not in gen.lower(), 'tools/bootwatch_late.js is not patched yet'
    head = '<script type="text/plain" id="gc-bw-late">\n'
    assert txt[a:a + len(head)] == head
    txt = txt[:a] + head + gen + '\n' + txt[b:]
    a = txt.index('<script id="gc-patch-bootwatch">'); b = txt.index('</script>', a)
    early = txt[a:b]
    for o, n in EARLY: early = once(early, o, n, 'index.html early part')
    return txt[:a] + early + txt[b:]


def p_early(txt):
    for o, n in EARLY: txt = once(txt, o, n, 'bootwatch_early.js')
    return txt


def main():
    idx = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
    patch_file(os.path.join(HERE, 'bootwatch_early.js'), p_early)
    patch_file(os.path.join(HERE, 'bootwatch_late.js'), lambda t: patch_late(t, 'bootwatch_late.js'))
    patch_file(idx, p_index)
    patch_file(os.path.join(ROOT, 'crm-push-sw.js'), lambda t: once(once(t, *SW_A, 'crm-push-sw.js'), *SW_B, 'crm-push-sw.js'))
    patch_file(os.path.join(ROOT, 'netlify', 'functions', 'bootwatch.js'), lambda t: once(t, *FN, 'bootwatch.js'))


if __name__ == '__main__':
    main()
