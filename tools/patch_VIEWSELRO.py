#!/usr/bin/env python3
"""Idempotent patch VIEWSELRO — looking at a screen never saves invoices.

The "PO -> job linking" block (build 33.x) listens to EVERY <select> change on the page:
  2. persistIfChanged (120 / 700 ms later): any invoice whose pid|sub|po differs from the last snapshot is taken as
     "a person chose this" -> pidManual:true, updatedAt / savedAt stamped, and the whole invoice list written
     (idb invs + invoices, and _supaUpsert to the cloud);
  3. _gcLinkSubInvoices(true) (250 ms later): fills the PO from the job.
So changing a VIEW dropdown (Payroll -> MS contractor tax: the quarter / "by paid date") ran the linker, which filled a PO,
and 450 ms later persistIfChanged stamped that invoice as a person's choice and upserted the whole list to the cloud.
The snapshot was also only refreshed by select changes, so any background change since the last one was blamed on the person.

Now:
  - a select inside a read-only view ([data-mstax], or any element marked data-gc-viewonly) starts neither step;
  - every other select change first re-takes the snapshot (capture phase, before the screen's own handler runs), so only
    what changes after THIS pick is saved as a person's choice — never an earlier background change.
Usage: python3 tools/patch_VIEWSELRO.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
MARK = '/* patch VIEWSELRO */'

R = [
 ("""async function persistIfChanged(){
  try{""",
  """function gcViewOnlySel(t){ try{ return !!(t && t.closest && t.closest('[data-mstax],[data-gc-viewonly]')); }catch(e){ return false; } }   /* patch VIEWSELRO */
async function persistIfChanged(){
  try{""", 'helper'),
 ("""  if(!t || String(t.tagName).toLowerCase()!=='select') return;
  setTimeout(persistIfChanged, 120);""",
  """  if(!t || String(t.tagName).toLowerCase()!=='select') return;
  if(gcViewOnlySel(t)) return;   /* patch VIEWSELRO: a view's dropdown (MS contractor tax quarter / basis) never saves invoices */
  snap=snapshot();               /* patch VIEWSELRO: only what changes after THIS pick is a person's choice (not an earlier background fix) */
  setTimeout(persistIfChanged, 120);""", 'persist listener'),
 ("""  if(!t || String(t.tagName).toLowerCase()!=='select' || !t.value) return;
  setTimeout(function(){ window._gcLinkSubInvoices(true); }, 250);""",
  """  if(!t || String(t.tagName).toLowerCase()!=='select' || !t.value) return;
  if(gcViewOnlySel(t)) return;   /* patch VIEWSELRO: a view's dropdown never runs the linker */
  setTimeout(function(){ window._gcLinkSubInvoices(true); }, 250);""", 'linker listener'),
]

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('VIEWSELRO already patched'); sys.exit(0)
for old, new, name in R:
    n = src.count(old)
    assert n == 1, 'VIEWSELRO anchor %s: found %d times' % (name, n)
    src = src.replace(old, new)
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('VIEWSELRO patched')
