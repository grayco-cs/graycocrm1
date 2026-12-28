#!/usr/bin/env python3
"""patch LATELAND (12/28): a phone with a weak signal sends its list; the upload carries the time it was MADE and lands up to half a minute later, over what somebody else saved in between.
Every open page then saw an older time than the one it had, took it for "nothing new", and never put the other person's item back up until somebody opened the CRM again.
Now a page looks whether the office's copy is THE SAME one it has, not whether it is newer. Nothing more is downloaded: a copy this page has is still not asked for again.
index.html. Idempotent. usage: python3 tools/patch_LATELAND.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch LATELAND' in t: print('index.html: already patched'); sys.exit(0)
for a, b in [
 ("var _lastPull = {};\n", """var _lastPull = {}, _headAt = {};
/* patch LATELAND: is the office's copy the one this page has? A slow upload lands with the older time it was made at: another copy, not "nothing new" */
function _gcHaveIt(seen, head, at){ return !!seen && (seen === at || head === at || (!head && seen > at)); }
"""),
 ("      return !(seen && seen >= h.updated_at);\n", "      return !_gcHaveIt(seen, _headAt[h.key], h.updated_at);   /* patch LATELAND */\n"),
 ("      if(lastSeen && lastSeen >= row.updated_at) continue; // no change\n      _lastPull[row.key] = row.updated_at;\n", "      if(_gcHaveIt(lastSeen, _headAt[row.key], row.updated_at)) continue; // no change   (patch LATELAND)\n      _lastPull[row.key] = row.updated_at; _headAt[row.key] = _pmHeadsNow[row.key] || row.updated_at;\n"),
 ("      if(_since) _url += '&updated_at=gt.'+encodeURIComponent(_since);\n", "      if(_since){ var _sl = Date.parse(_since); _url += '&updated_at=gt.'+encodeURIComponent(_sl ? new Date(_sl - 180000).toISOString() : _since); }   /* patch LATELAND: 3 minutes back (time stamps only; a version laid in already is not downloaded again) */\n")]:
    if t.count(a) != 1: print('patch_LATELAND: a place %d times: %s' % (t.count(a), a[:90])); sys.exit(1)
    t = t.replace(a, b)
open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p); print('index.html: patched LATELAND')
