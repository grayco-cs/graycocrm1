"""Shared by the patch_DAY*.py scripts: puts tools/dayhere.js into index.html once, then swaps each "before" for its "after" (index.html must
hold it exactly once; a tools/*.js or netlify/functions/_lib/*.js copy of the same block is changed too). A second run says "already patched": a place
that a later patch has written anew since then holds neither text and is left as it is (only when the page has been through this script before)."""
import glob, os, re, sys
def run(name, R, me):
    here = os.path.dirname(me); P = os.path.join(os.path.dirname(here), 'index.html'); js = open(os.path.join(here, 'dayhere.js'), encoding='utf-8').read().rstrip('\n')
    t = open(P, encoding='utf-8', newline='').read(); blk = '<script id="gc-patch-dayhere">\n' + js + '\n</script>\n'; n = 0
    m = re.search(r'<script id="gc-patch-dayhere">.*?</script>\n', t, re.S); before = bool(m) and any(a not in t and b in t for l, a, b in R)
    if not m:
        A = '<script id="gc-patch-fieldwatch">'
        if t.count(A) != 1: sys.exit(name + ': no place for dayhere')
        t = t.replace(A, blk + A); n += 1
    elif m.group(0) != blk: t = t[:m.start()] + blk + t[m.end():]; n += 1
    for l, a, b in R:
        if a in t:
            if t.count(a) != 1: sys.exit('%s: %d times, line %d' % (name, t.count(a), l))
            t = t.replace(a, b); n += 1
        elif b not in t and not before: sys.exit('%s: not found, line %d: %s' % (name, l, a[:90]))
    if n: open(P, 'w', encoding='utf-8', newline='').write(t)
    for f in glob.glob(os.path.join(here, '*.js')) + glob.glob(os.path.join(os.path.dirname(P), 'netlify', 'functions', '_lib', '*.js')):
        x = open(f, encoding='utf-8', newline='').read(); y = x
        if 'toISOString' not in x and 'nowI' not in x: continue
        for l, a, b in R: y = y.replace(a, b)
        if y != x: open(f, 'w', encoding='utf-8', newline='').write(y); print('  copy: ' + os.path.basename(f))
    print('%s %s' % (name, 'patched (%d)' % n if n else 'already patched'))
