#!/usr/bin/env python3
"""patch LEADSEARCH — the top search box finds leads.

  python3 tools/patch_LEADSEARCH.py [index.html]

Owner 12/11: the CRM's top search box (the dark bar at the top) said "No results for: herb" while the lead
"Region 1 Herb Parsons Lake Concession Building" (State of TN (STREAM), SBC 220/017-01-2024, priority 10) is on the Leads table.

1. The top search box (#_masterSearch, its doSearch / openHit) gets a "🎯 Leads" group after Features & settings: every typed word must
   be found on the lead (name / title, address / city, owner / GC / company / contact names, bid number / solicitation no., source,
   notes / scope / trades, PM / estimator). Title hits first, open before closed / won / lost, archived last. Each row: title, bid due,
   priority badge, status; at most 8, then "See all n in Leads" (Leads with its own search box set to the query).
2. Picking a lead opens it the way a click on its row in Leads does (window._gcOpenLead → the lead's drawer).
3. Gated by role (the Leads tab on this person's tab list; subs / customers / portal accounts never) and by the Leads tab's own lead
   scope (window._gcLeadScope): a PM / estimator finds only the leads their Leads tab shows. Lead Inbox items that are not a lead yet:
   the all-leads profiles only, deduped against the leads.
The search module is tools/leadsearch_block.js, inlined after the search box's script. Reads only; writes nothing; no new timers.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_LEADSEARCH__'
if MARK in src:
    print('already patched')
    sys.exit(0)
block = open(os.path.join(HERE, 'leadsearch_block.js'), encoding='utf-8').read()
assert MARK in block and '</script' not in block.lower()

def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

# 1. the search box says it finds leads too
rep('inp.placeholder="Search jobs, subs, invoices, customers, POs, addresses, features...";   /* patch FEATSEARCH */',
    'inp.placeholder="Search jobs, leads, subs, invoices, customers, POs, addresses, features...";   /* patch FEATSEARCH */   /* patch LEADSEARCH */', 'placeholder')

# 2. the lead hits join the list (after Features & settings)
rep("""  try{ if(window._gcFeatSearch) hits=window._gcFeatSearch.merge(hits,q); }catch(_fs){}   /* patch FEATSEARCH: Features & settings on top */
""", """  try{ if(window._gcFeatSearch) hits=window._gcFeatSearch.merge(hits,q); }catch(_fs){}   /* patch FEATSEARCH: Features & settings on top */
  try{ if(window._gcLeadSearch) hits=window._gcLeadSearch.merge(hits,q); }catch(_ls){}   /* patch LEADSEARCH: 🎯 Leads next */
""", 'merge hits')

# 3. a lead row carries its status / priority / due badges
rep("""    +"<div style='font-weight:700;font-size:12px;color:#e8eef5'>"+highlight(h.label,q)+"</div>"
    +detailHtml""", """    +"<div style='font-weight:700;font-size:12px;color:#e8eef5'>"+highlight(h.label,q)+"</div>"
    +(h.badges||"")   /* patch LEADSEARCH: built escaped by tools/leadsearch_block.js */
    +detailHtml""", 'badges')

# 4. a lead hit opens the lead
rep("""  if(h.feat&&window._gcFeatSearch){ window._gcFeatSearch.open(h.feat); return; }   /* patch FEATSEARCH */""",
    """  if(h.leadHit&&window._gcLeadSearch){ window._gcLeadSearch.open(h.leadHit); return; }   /* patch LEADSEARCH */
  if(h.feat&&window._gcFeatSearch){ window._gcFeatSearch.open(h.feat); return; }   /* patch FEATSEARCH */""", 'openHit')

# 5. the search module, right after the search box's script
rep("""<script>
/* __GC_PATCH_FEATSEARCH__ — find a feature from the top search box""", """<script id="gc-patch-leadsearch">
""" + block.rstrip('\n') + """
</script>
<script>
/* __GC_PATCH_FEATSEARCH__ — find a feature from the top search box""", 'module')

open(path, 'w', encoding='utf-8').write(src)
print('patched', os.path.basename(path))
