#!/usr/bin/env python3
"""Idempotent patch LOCKSAVE (12/22): a save made just before the phone is locked (or the app / tab is left) goes up right then. It waited for the
next upload turn (4-20 s), and a sleeping phone has no turns: the office saw it only when the app was opened again. No timer of its own: it runs
only when the page is left and something is waiting. Usage: python3 tools/patch_LOCKSAVE.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_LOCKSAVE__' in src: print('already patched'); sys.exit(0)
a = "window._gcSyncDirty = function(keys){ try{ (Array.isArray(keys) ? keys : [keys]).forEach("
assert src.count(a) == 1, src.count(a)
src = src.replace(a, """/* __GC_PATCH_LOCKSAVE__: the page is being left with a save still waiting → send it now, once at once and once after the last disk write */
(function(){
  var last = 0, go = function(){ try{ if(!_gcsvSoonT && !(_spWritten && Object.keys(_spWritten).length)) return; if(navigator.onLine === false) return; if(_gcsvSoonT){ clearTimeout(_gcsvSoonT); _gcsvSoonT = null; } _gcsvLastAuto = Date.now(); if(_gcsvPushRaw) _gcsvPushRaw(); }catch(e){} };   /* straight to the upload: the 15 s pacing around _gcPushAll waits for an idle, visible page */
  var left = function(){ if(Date.now() - last < 1500) return; last = Date.now(); go(); (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, go, 350); };
  try{ document.addEventListener('visibilitychange', function(){ if(document.hidden) left(); }); window.addEventListener('pagehide', left); }catch(e){}
})();
""" + a)
b = "window._gcPushAll = async function(force){\n  var _n = 0, _skipped = [];"
assert src.count(b) == 1, src.count(b)
src = src.replace(b, "var _gcsvPushRaw = window._gcPushAll = async function(force){\n  var _n = 0, _skipped = [];")
open(path, 'w', encoding='utf-8').write(src); print('patched')
