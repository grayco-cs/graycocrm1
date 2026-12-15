#!/usr/bin/env python3
"""patch PLANTAKEOFF: the bid site (subportal/index.html) loads /scopedl.js (⬇ Scopes on a bid job: every scope GrayCo made that the sub may
see, as PDFs + the original files). Only one script tag is added, after the app bundle; every other line of the page stays as it is.
Idempotent: a second run prints "already patched"."""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'subportal', 'index.html')
TAG = '<script src="/scopedl.js" defer></script><!-- patch PLANTAKEOFF: ⬇ Scopes on a bid job (the sub\'s own scopes as PDFs + files) -->'
ANCHOR = '<script src="/trades-core.js" defer></script>'

def main():
    s = open(PAGE, encoding='utf-8').read()
    if '/scopedl.js' in s:
        print('PLANTAKEOFF: already patched'); return
    if s.count(ANCHOR) != 1:
        sys.exit('PLANTAKEOFF: expected exactly one trades-core.js script in subportal/index.html')
    s = s.replace(ANCHOR, ANCHOR + TAG, 1)
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('PLANTAKEOFF: patched subportal/index.html (+ /scopedl.js)')

if __name__ == '__main__':
    main()
