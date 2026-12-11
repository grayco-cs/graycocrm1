#!/usr/bin/env python3
"""patch FEATSEARCH — find a feature from the top search box; a one-button settings card is the button.

  python3 tools/patch_FEATSEARCH.py [index.html]

Owner 12/10 (screenshots: "team roles" → "No results for: team roles"; the Admin cards with their colored left edge):
  "I want to be able to search different features up here. I can't find team roles."
  "Buttons should be on the right like others." … "Well actually, just make the entire bubble a button, and no Open button on the
  right. Just click it and it opens." … "The ones with multiple buttons can still have them."

1. The top search box (#_masterSearch, its doSearch / openHit) shows a "Features & settings" group above the job / sub / invoice hits:
   ⚙ Admin settings sections and rows, the Admin cards, the left-menu tabs and the 💎 items this person can open — by title,
   description and a few added words. Picking one opens it (tools/featsearch_block.js, inlined after the search box's script).
   👥 Team roles (Owner 1 / Owner 2, Safety Coordinator, Senior PM) is the Admin settings section "pmg"; "team roles" finds it.
2. _gcAdm.sections() also hands out each section's icon and description and each row's description (the search reads them).
3. A card whose only control is one Open-style button is the button; cards with several controls keep them, on the right.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_FEATSEARCH__'
if MARK in src:
    print('already patched')
    sys.exit(0)
block = open(os.path.join(HERE, 'featsearch_block.js'), encoding='utf-8').read()
assert MARK in block and '</script' not in block.lower()

def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

# 1. the search box: says it finds features too
rep('inp.placeholder="Search jobs, subs, invoices, customers, POs, addresses...";',
    'inp.placeholder="Search jobs, subs, invoices, customers, POs, addresses, features...";   /* patch FEATSEARCH */', 'placeholder')

# 2. the feature hits join the list (also when nothing else matched — no more "No results for: team roles")
rep("""  hits=hits.slice(0,30);

  if(hits.length===0){""", """  hits=hits.slice(0,30);
  try{ if(window._gcFeatSearch) hits=window._gcFeatSearch.merge(hits,q); }catch(_fs){}   /* patch FEATSEARCH: Features & settings on top */

  if(hits.length===0){""", 'merge hits')

# 3. a heading over each group
rep("""    return"<div data-idx='"+i+"' style='padding:10px 14px;""",
    """    return(h.group&&(!i||hits[i-1].group!==h.group)?"<div data-gc-grp='1' role='presentation' style='padding:8px 14px 4px;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#c4a469;border-bottom:1px solid #1e3a5f44'>"+esc(h.group)+"</div>":"")   /* patch FEATSEARCH */
    +"<div data-idx='"+i+"' style='padding:10px 14px;""", 'group heading')

# 4. a feature hit opens the feature
rep("""  if(h.pid&&typeof window._navToJob==="function"){ window._navToJob(h.pid); return; }""",
    """  if(h.feat&&window._gcFeatSearch){ window._gcFeatSearch.open(h.feat); return; }   /* patch FEATSEARCH */
  if(h.pid&&typeof window._navToJob==="function"){ window._navToJob(h.pid); return; }""", 'openHit')

# 5. the search module, right after the search box's script
rep("""  results._gcHits=hits; results.onclick=null;   /* patch SEARCHFIX: opened by openHit (click / Enter) */
}

})();
</script>""", """  results._gcHits=hits; results.onclick=null;   /* patch SEARCHFIX: opened by openHit (click / Enter) */
}

})();
</script>
<script>
""" + block.rstrip('\n') + """
</script>""", 'module')

# 6. the Admin settings list hands out descriptions (read by the search)
rep("""  sections: function(){ return SECTIONS().map(function(x){ return { id: x.id, title: x.t, rows: x.rows.map(function(r){ return { t: r.t, kind: r.kind, have:""",
    """  sections: function(){ return SECTIONS().map(function(x){ return { id: x.id, title: x.t, ic: x.ic || '', d: x.d || '' /* patch FEATSEARCH */, rows: x.rows.map(function(r){ return { t: r.t, d: r.d || '', w: r.w || '', kind: r.kind, have:""", 'sections api')

open(path, 'w', encoding='utf-8').write(src)
print('patched FEATSEARCH')
