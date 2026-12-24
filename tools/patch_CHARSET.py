#!/usr/bin/env python3
"""patch CHARSET — the page says which letters it is written in on its first line.
The only <meta charset> of index.html stood 960 KB into the file; a browser looks at the first 1 KB, and after that goes by the server's header or guesses.
Without the header, on a page that arrives in pieces (a slow signal), it guessed wrong: odd signs for the icons and two scripts that did not start.
Test: tools/tests/test_CHARSET.mjs. Safe to run again."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(P, encoding='utf8', newline='').read()
A = '<html lang="en">\n  <head>\n'; N = A + '<meta charset="utf-8"><!-- patch CHARSET: first, within the first 1 KB -->\n'
if N in t: print('CHARSET already patched'); sys.exit(0)
if t.count(A) != 1 or t.index(A) > 200: sys.exit('CHARSET: the start of the page is not as expected (nothing changed)')
open(P, 'w', encoding='utf8', newline='').write(t.replace(A, N)); print('CHARSET patched')
