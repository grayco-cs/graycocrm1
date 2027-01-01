#!/usr/bin/env python3
# patch SCHEDTIME: a day on the Schedule reads from morning to evening. The times were sorted as words, so "1:00 PM" stood above "9:00 AM".
# One helper (minutes of the day; no time = first, as before) and the places of the schedule pages that sort by time. Idempotent.
import sys
P = 'index.html'
b = open(P, 'rb').read()
if b'window._gcTimeKey' in b: print('SCHEDTIME: already patched'); sys.exit(0)
H = b'''/* SCHEDTIME: "9:00 AM", "1:00 PM", "14:30" -> a word that sorts by the clock; no time first */
window._gcTimeKey=function(t){t=String(t==null?"":t).trim();if(!t)return"";var m=/^(\\d{1,2})(?::(\\d{2}))?\\s*([ap])?\\.?m?/i.exec(t);if(!m)return"9"+t;var h=+m[1],p=(m[3]||"").toLowerCase();if(p)h=h%12+(p==="p"?12:0);return"1"+("0"+h).slice(-2)+(m[2]||"00")};
'''
A = b'var S = W.__gcIfSame = {'
R = [(b'(de.date||"").localeCompare(Oe.date||"")||(de.time||"").localeCompare(Oe.time||"")', b'(de.date||"").localeCompare(Oe.date||"")||_gcTimeKey(de.time).localeCompare(_gcTimeKey(Oe.time))'),
     (b'sort(($e,ze)=>($e.time||"").localeCompare(ze.time||""))', b'sort(($e,ze)=>_gcTimeKey($e.time).localeCompare(_gcTimeKey(ze.time)))'),
     (b'return X!==0?X:(F.time||"").localeCompare(xe.time||"")', b'return X!==0?X:_gcTimeKey(F.time).localeCompare(_gcTimeKey(xe.time))')]
# the first sort stands twice: my list and my personal list
for i, (o, n) in enumerate([(A, H + A)] + R):
    if b.count(o) != (2 if i == 1 else 1): print('SCHEDTIME: anchor found', b.count(o), 'times:', o[:60]); sys.exit(1)
    b = b.replace(o, n)
open(P, 'wb').write(b); print('patched SCHEDTIME')
