#!/usr/bin/env python3
"""Idempotent patch SUBKNOWN (owner 12/21, a sub bill saying a portal sub "is not in your sub list": "it should be in the sub list, all subs
in portal are in my system"). The invoice row matched the exact name only. Now the shared company rules (sub-match.js normCo: LLC, Inc,
Construction, & / and, spacing) over the sub list, its company / DBA / merged names, and portal sign-ups still waiting on "Same sub?".
A view only: the bill's stored name is not changed."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
if 'patch SUBKNOWN' in t:
    print('SUBKNOWN: already patched'); sys.exit(0)
def once(a, b):
    global t
    assert t.count(a) == 1, ('SUBKNOWN anchor', t.count(a), a[:90]); t = t.replace(a, b)
once("  window._gcSameName = function(a, b){ var A = key(a); return !!A && A === key(b); };\n", r"""  window._gcSameName = function(a, b){ var A = key(a); return !!A && A === key(b); };
  /* patch SUBKNOWN: the sub a bill's name means (the list row, or { name } for a portal sign-up not linked yet), or null */
  window._gcSubFind = function(list, name){
    try {
      var M = window._gcSubMatch, c = window._crm || {}; if (!M || !name) return null;
      var co = function(v){ return M.normCo(dec(v == null ? '' : v)).replace(/ /g, ''); }, k = co(name); if (k.length < 3) return null;
      var is = function(r){ return !!r && [r.name, r.company, r.dba, r.dbaName].concat((Array.isArray(r.subMerges) ? r.subMerges : []).map(function(m){ return m && m.name; })).some(function(v){ return v && co(v) === k; }); };
      var pick = function(l){ var h = (Array.isArray(l) ? l : []).filter(is); return h.filter(function(r){ return r.portal || r.bidPortalUserId; })[0] || h[0] || null; };
      var hit = pick(list) || pick(c.subs) || pick(c.vendors); if (hit) return hit.name ? hit : Object.assign({}, hit, { name: hit.company });
      var B = window._gcBidSubs, w = B && B.same ? B.same().map(function(i){ return i && i.x; }).filter(is)[0] : null;
      return w ? { id: 'portal:' + k, name: w.company || w.name } : null;
    } catch (e) { return null; }
  };
""")
once("return _s.name===W.sub||(window._gcSameName&&window._gcSameName(_s.name,W.sub));});var _known=!!_hit;", "return _s.name===W.sub||(window._gcSameName&&window._gcSameName(_s.name,W.sub));})||(window._gcSubFind&&window._gcSubFind(_list,W.sub))/* patch SUBKNOWN */;if(_hit&&_list.indexOf(_hit)<0)_list=_list.concat([_hit]);var _known=!!_hit;")
open(p, 'w', encoding='utf-8').write(t)
print('SUBKNOWN: patched')
