#!/usr/bin/env python3
"""patch SUBGROUPS — named groups of subs in the ✉️ Invite subs picker (owner 12/10: "I need different groups of subs I can all invite for
something, like types of jobs. Different groups of invites. I have the stars for favourites, but I need groups, and to be able to create
them too").

  python3 tools/patch_SUBGROUPS.py [index.html]

- tools/subgroups_block.js → <script id="gc-patch-subgroups"> (window._gcSubGroups): the groups in gc_kv gc_sub_groups (class "staff" —
  no SQL), "➕ <group> (n)" chips next to ⭐ Add my Preferred group, ➕ New group and ✏️ Groups inline, the groups on the sub's page.
- patch BIDINVITE2 (window._gcBidInvite.create): the picker hands its state to _gcSubGroups (GX) and draws the chips / the panel.
- the sub's page (W._gcSub360, 🧰 Overview): a "👥 Groups" chip row.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch SUBGROUPS */'
def stage2(src):
    """patch SUBGROUPS2 (owner 12/11): the bid site's 👥 Sub groups saves rule groups, the auto-invite settings, staff fixes / archive /
    merges in the SAME row (gc_kv gc_sub_groups). The CRM page now keeps every field it does not know when it saves a group, so its save
    can never strip them; the 🏗 Bid portal → 👷 Subs list links to 👥 Sub groups; ✅ Approvals names the "sub_autoinvite" card."""
    exec(open(os.path.join(HERE, 'subgroups2_patch.py'), encoding='utf-8').read(), {'src': src, 'OUT': OUT})
    return OUT['src']
OUT = {}
if MARK in src or '__GC_PATCH_SUBGROUPS__' in src:
    if '/* patch SUBGROUPS2 */' in src:
        print('already patched')
        sys.exit(0)
    src = stage2(src)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched SUBGROUPS2')
    sys.exit(0)
block = open(os.path.join(HERE, 'subgroups_block.js'), encoding='utf-8').read().rstrip('\n') + '\n'

def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

# 1. the picker's state, for the groups (function declarations inside create() are hoisted)
rep("""  function onClick(ev){
    var t = ev.target; if (!t || !t.closest) return;
    var tick = t.closest('[data-iv-tick]');""",
"""  var GX = { I: I, list: function(){ return list(); }, add: function(e, why){ add(e, why); }, draw: function(){ draw(); }, label: function(x){ return label(x); }, tradesOf: tradesOf };   """ + MARK + """
  function onClick(ev){
    var t = ev.target; if (!t || !t.closest) return;
    if (W._gcSubGroups && W._gcSubGroups.click(ev, GX)) return;   """ + MARK + """
    var tick = t.closest('[data-iv-tick]');""", 'picker onClick')

rep("""  function onInput(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-iv-q')) { I.q = s(t.value); showHits(); } }""",
"""  function onInput(ev){ var t = ev.target; if (W._gcSubGroups && W._gcSubGroups.input(ev, GX)) return; """ + MARK + """ if (t && t.hasAttribute && t.hasAttribute('data-iv-q')) { I.q = s(t.value); showHits(); } }""", 'picker onInput')

# 2. the chips next to ⭐ Add my Preferred group; the New group / editor panel under the search
rep("""'>⭐ Add my Preferred group (' + stars.length + ')</button>'""",
    """'>⭐ Add my Preferred group (' + stars.length + ')</button>' + (W._gcSubGroups ? W._gcSubGroups.chips(GX) : '') """ + MARK, 'star button')
rep("""      + '<div class="hits" data-iv-hits style="display:none"></div>'
      + (starOn.length""",
"""      + '<div class="hits" data-iv-hits style="display:none"></div>'
      + (W._gcSubGroups ? W._gcSubGroups.panel(GX) : '')   """ + MARK + """
      + (starOn.length""", 'hits box')

# 3. mounted in a box: the groups are read (once a minute at most), Enter / Esc in the inline fields
rep("""if (!el.__gciv) { el.__gciv = 1; el.addEventListener('click', onClick); el.addEventListener('input', onInput); }""",
    """if (!el.__gciv) { el.__gciv = 1; el.addEventListener('click', onClick); el.addEventListener('input', onInput); if (W._gcSubGroups) W._gcSubGroups.wire(el, GX); """ + MARK + """ }""", 'mount')

# 4. the sub's page: 👥 Groups under the action buttons
rep("""(W._gcOpenSubCompliance ? '<button class="gcd1-btn" data-a="comp">🛡 Compliance</button>' : '') + '</div>';
  var contacts = [{ name: s(sb.contact) || s(sb.name), phone: s(sb.phone), email: s(sb.email), role: 'Main' }]""",
"""(W._gcOpenSubCompliance ? '<button class="gcd1-btn" data-a="comp">🛡 Compliance</button>' : '') + '</div>';
  try { if (W._gcSubGroups) h += W._gcSubGroups.recHtml(sb); } catch (e) {}   """ + MARK + """
  var contacts = [{ name: s(sb.contact) || s(sb.name), phone: s(sb.phone), email: s(sb.email), role: 'Main' }]""", 'sub page')

# 5. the module, right after patch BIDINVITE2
rep("""<script id="gc-patch-suggestinv">""", block + """<script id="gc-patch-suggestinv">""", 'module')

src = stage2(src)   # patch SUBGROUPS2
open(path, 'w', encoding='utf-8').write(src)
print('patched SUBGROUPS + SUBGROUPS2')
