#!/usr/bin/env python3
"""patch SAMEOWN (12/28, shuffled day 30020): "the office already has my list" only when it really is this page's own save (gc-patch-samekv, every shared list of 8 KB or more).

What happened: after an upload the page asks the office for the row's time and remembers "this time = my list". When a colleague's save of the same list landed between the upload
and that question, it remembered the COLLEAGUE's time for its own list. Every later upload of that list was then "already there": not sent, and answered "saved", for ever
(until somebody else saved it again). On that day the phone's record of what its person had typed never reached the office and two words on bills were gone everywhere.

Now a time is remembered only when it is the very time this upload carried. Any other time: nothing is remembered, and the next upload is compared with the list as this page last
read it (as before) or goes up. What was remembered before this repair is checked again the same way (not the single documents, doc:…: one person's, and many).
index.html and the word-for-word copy tools/samekv_block.html. Run twice: "already patched"."""
import sys
MARK = '/* patch SAMEOWN'
R = [
 ("if (x && st[x.key]) { K[x.key] = { h: x.h, hb: x.hb, at: String(st[x.key]), t: Date.now() }; S.learned++; }",
  "if (x && st[x.key] && x.up && tsEq(st[x.key], x.up)) { K[x.key] = { h: x.h, hb: x.hb, at: String(st[x.key]), t: Date.now(), own: 1 }; S.learned++; }   " + MARK + ": the time this upload carried, else a colleague's save landed behind it */ else if (x) delete K[x.key];"),
 ("return { key: String(r.key), h: fp(String(t)), hb: fpBare(r.value), len: t ? t.length : 0 }; });",
  "return { key: String(r.key), h: fp(String(t)), hb: fpBare(r.value), len: t ? t.length : 0, up: r.updated_at }; });"),
 ("if (k && tsEq(st[x.key], k.at)) return same(x, k);",
  "if (k && (k.own || /^doc:/.test(x.key)) && tsEq(st[x.key], k.at)) return same(x, k);"),
 ("var kc = { h: fp(String(t)), hb: fpBare(row.value), at: String(st[x.key]), t: Date.now() };",
  "var kc = { h: fp(String(t)), hb: fpBare(row.value), at: String(st[x.key]), t: Date.now(), own: 1 };"),
]
for P in ('index.html', 'tools/samekv_block.html'):
    s = open(P, encoding='utf-8', newline='').read()
    if MARK in s: print(P + ': already patched'); continue
    for a, b in R:
        n = s.count(a)
        if n != 1: print('SAMEOWN: %s: place found %d times, nothing changed: %s' % (P, n, a[:80])); sys.exit(1)
        s = s.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(s); print(P + ': patched')
