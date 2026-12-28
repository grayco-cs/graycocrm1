#!/usr/bin/env python3
"""patch FIELDSTAY (12/28): the phone app dropped into the full CRM a few seconds after opening. An old timer of the first phone view (1.2 s after the start, later on a busy
phone) switched the phone app off unless one of three screens was up at that moment. Who had already tapped a Home button (Leads, Schedule, Approvals ...) had another page of the
phone app open, so the phone fell into the desk and never came back by itself. Since FIELDDESK / DEVMODE the device decides and nothing is carried over from the last open, so on a
phone (or where a person chose Field in this open) the timer now leaves the phone app alone. Idempotent. usage: python3 tools/patch_FIELDSTAY.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch FIELDSTAY' in t: print('index.html: already patched'); sys.exit(0)
A = "return; // field app already on screen: keep it consistent\n"
assert t.count(A) == 1, t.count(A)
t = t.replace(A, A + "    /* patch FIELDSTAY: a phone, or Field chosen in this open: another page of the phone app may be up, it stays the phone app */\n"
    "    try{ var _v=window._gcView; if(_v && document.documentElement.classList.contains('_fieldmode') && ((_v.phone && _v.phone()) || (_v.pref && _v.pref()==='field'))) return; }catch(e){}\n")
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
