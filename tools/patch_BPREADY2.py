#!/usr/bin/env python3
"""patch BPREADY2 (after patch_BPREADY.py): the card for the bid portal says which of the lead's papers were kept back by themselves (an
estimate, a quote, a takeoff, a contract: never put in front of the subs without a person), with "Put in"; the contact rules are marked
staff only; a bid that is on the portal already says so. Changes the block "gc-patch-bpready" in index.html and its word-for-word copy
tools/bpready_block.js the same way. Idempotent: a second run says "already patched"."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
PAIRS = [
    ("""data-ref="' + esc(f.ref) + '">Leave out</button></div>'; }).join('') : '')\n""",
     """data-ref="' + esc(f.ref) + '">Leave out</button></div>'; }).join('') : '')\n"""
     """    + (arr(d.held).length ? '<div class="m" data-br-held="' + id + '">Kept back, the subs do not see these:</div>' + arr(d.held).map(function(f){ return '<div class="fl"><span>🔒 ' + esc(f.name) + '</span><button type="button" class="lnk" data-br="putin" data-id="' + id + '" data-ref="' + esc(f.ref) + '">Put in</button></div>'; }).join('') : '')   /* BPREADY2 */\n"""),
    ("lab(d, 'contact', 'Contact rules')", "lab(d, 'contact', 'Contact rules (staff only)')"),
    ("  if (a === 'off') return void save(id,",
     "  if (a === 'putin') { var hf = arr((cards().filter(function(x){ return x.id === id; })[0] || {}).held).filter(function(x){ return x.ref === b.getAttribute('data-ref'); })[0]; if (hf) save(id, { files: [{ ref: hf.ref, name: hf.name, type: hf.type, size: hf.size }] }, true).then(function(j){ if (!j.error) draw(); }); return; }   /* BPREADY2: a person's decision */\n"
     "  if (a === 'off') return void save(id,"),
]
done = 0
for p in (INDEX, os.path.join(HERE, 'bpready_block.js')):
    t = open(p, encoding='utf-8').read()
    if 'BPREADY2' in t:
        done += 1
        continue
    for old, new in PAIRS:
        assert t.count(old) == 1, ('anchor count != 1', p, old[:80], t.count(old))
        t = t.replace(old, new)
    open(p, 'w', encoding='utf-8').write(t)
print('already patched' if done == 2 else 'patched')
