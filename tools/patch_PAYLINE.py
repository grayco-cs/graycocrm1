#!/usr/bin/env python3
"""patch PAYLINE (12/24): the line on the payment screen that says whether a payment reached everyone.
   1 a payment typed while an earlier one was still being sent counted as sent: now it stays "to send" and goes up right after
   2 the "Saved for everyone" of the payment before stayed on the screen
   3 the line used a timer the page slows down: "Saving…" stayed for minutes and "Try again" never came; a send that never ends is given up after 30 s
   Changes index.html and tools/acctstick_tail.js (the block's source). A second run says "already patched"."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); MARK = 'patch PAYLINE'
def swap(t, a, b, what):
    if t.count(a) != 1: sys.exit('PAYLINE: %s: %d places instead of 1: %s' % (what, t.count(a), a[:90]))
    return t.replace(a, b)
STICK = [
 ("dirty: DIRTY, at: nowIso() })); } catch (e) { prune(true); try { lsPut(LSK, JSON.stringify({ d: DL, dirty: DIRTY, at: nowIso() }))",
  "dirty: DIRTY || SENDING, at: nowIso() })); } catch (e) { prune(true); try { lsPut(LSK, JSON.stringify({ d: DL, dirty: DIRTY || SENDING, at: nowIso() }))"),
 ("var DL = {}, DIRTY = false,", "var DL = {}, SENDING = false,   /* patch PAYLINE: a copy is on its way up */ DIRTY = false,"),
 ("""    var ok = await cloudPut({ v: 1, at: nowIso(), d: DL });
    if (ok) { DIRTY = false; STATS.pushes++; saveLocal(); } else { STATS.pushFail++; later(schedulePush, 8000); }
""", """    /* patch PAYLINE: what is decided while this copy is on its way is not in it: DIRTY again, and it goes up next */
    DIRTY = false; SENDING = true; var ok = false; try { ok = await Promise.race([cloudPut({ v: 1, at: nowIso(), d: DL }), new Promise(function(res){ later(function(){ res(false); }, 30000); })]); } catch (e) { warn(e); } SENDING = false;
    if (ok) { STATS.pushes++; saveLocal(); if (DIRTY) schedulePush(); } else { DIRTY = true; saveLocal(); STATS.pushFail++; later(schedulePush, 8000); }
"""),
 ("fields: n, dirty: DIRTY,", "fields: n, dirty: DIRTY || SENDING,"),
]
INDEX = [
 ("  if(!window._gcDecisions || !window._gcDecisions.stats) return; _pjS.id = invId; _pjS.state = 'wait'; _pjS.n = 0; if(_pjS.t) clearInterval(_pjS.t);\n",
  "  if(!window._gcDecisions || !window._gcDecisions.stats) return; _pjS.id = invId; _pjS.state = 'wait'; _pjS.at = Date.now(); if(_pjS.t) _pjStop(); _pjLine();\n"),
 ("function _pjSent(invId, again){\n", "function _pjStop(){ (window.__GC_NATIVE_CLEARINTERVAL__ || clearInterval).call(window, _pjS.t); _pjS.t = 0; }\nfunction _pjSent(invId, again){\n"),
 ("  _pjS.t = setInterval(function(){ var d = true;", "  _pjS.t = (window.__GC_NATIVE_SETINTERVAL__ || setInterval).call(window, function(){ var d = true, ms = Date.now() - _pjS.at;   /* patch PAYLINE: the page's own clock, not the one it slows down */"),
 ("else if(++_pjS.n > 40) _pjS.state = 'late'; _pjLine(); if(_pjS.state === 'ok' || _pjS.n > 600){ clearInterval(_pjS.t); _pjS.t = 0; } }, 1000);",
  "else if(ms > 40000) _pjS.state = 'late'; _pjLine(); if(_pjS.state === 'ok' || ms > 36e5) _pjStop(); }, 1000);"),
 ("st === 'wait' ? 'Saving for everyone…'", "st === 'wait' ? 'Saved on this computer. Sending to everyone…'"),
 ("    if(!overlay.isConnected) document.body.appendChild(overlay); overlay.classList.add('visible');   /* HUBFIX: the ‹ Back helper takes a screen off the page when its own close did not hide it — put it back, or this button shows nothing until a reload */\n    renderPL();\n  },\n  close: closePL,",
  "    if(!overlay.isConnected) document.body.appendChild(overlay); overlay.classList.add('visible');   /* HUBFIX: the ‹ Back helper takes a screen off the page when its own close did not hide it — put it back, or this button shows nothing until a reload */\n    if(_pjS.state === 'ok') _pjS.state = '';   /* patch PAYLINE: that was about the payment before */\n    renderPL();\n  },\n  close: closePL,"),
]
def main():
    p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8', newline='').read(); q = os.path.join(here, 'acctstick_tail.js')
    if MARK in t: print('already patched'); return
    i = t.index('>', t.index('<script id="gc-patch-acctstick">')) + 1; e = t.index('</script>', i); b = t[i:e]
    for x, y in STICK: b = swap(b, x, y, 'decisions block')
    t = t[:i] + b + t[e:]
    for x, y in INDEX: t = swap(t, x, y, 'index')
    open(p, 'w', encoding='utf-8', newline='').write(t); open(q, 'w', encoding='utf-8', newline='').write(b.strip('\n') + '\n'); print('patched')
main()
