#!/usr/bin/env python3
"""TAXOWN: an owner's own quarterly estimated tax (with his amount) was on every admin's To-Do, because the page did not know who holds Owner 1 / Owner 2
(the server's copy of the same rule, _lib/taxcal.js, does). The page now has the server's rule: his own → only his To-Do. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch TAXOWN' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("""    out = item.who === 'admins' || !item.owner || A.indexOf(low(item.owner)) < 0 ? A : [low(item.owner)];
""", """    var own = low(item.owner), slot = /^@owner([12])$/.exec(own);   /* NONAMES: '@owner1' / '@owner2' = Owner 1 / Owner 2 by role (people.owners, in slot order) */
    if (slot) own = low(arr0(people && people.owners)[+slot[1] - 1]);
    out = item.who === 'admins' || !own || A.indexOf(own) < 0 ? A : [own];
""")
rep("""           office: U.filter(function(u){ return /office/i.test(s(u.role)) && s(u.role) !== 'Admin'; }).map(function(u){ return low(u.email); }) };
}
function nameOf(email){ var u = users()""", """           office: U.filter(function(u){ return /office/i.test(s(u.role)) && s(u.role) !== 'Admin'; }).map(function(u){ return low(u.email); }),
           owners: ['owner1', 'owner2'].map(function(k){ try { return low((W._gcRoleHolders.holder(k) || {}).email); } catch (e) { return ''; } }) };   /* patch TAXOWN */
}
function nameOf(email){ var u = users()""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
