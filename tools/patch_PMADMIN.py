#!/usr/bin/env python3
r"""Idempotent patch PMADMIN (owner 12/17, on the Estimator's computer — 📢 bid portal form, People tab):
  "He should be able to add admin as PMs too … not just those 2."  +  "It also has already been in front of [the Owners]. They approved
  the job for [the Estimator] to bid."

In index.html (the portform block, window._gcPortForm):
  1. people('pm'): PM / APM roles AND the Admin role (Owner 1 / Owner 2 included) — by ROLE (window._gcPickRoles.kinds owner, else the
     Admin role / owner pay type), labelled "· Admin". (The central picker rule _lib/pickroles.js canPm already counts an Owner.)
  2. saveWho: an Estimator's PM pick is not held for Owner approval again when an Owner / admin already assigned or approved the
     lead / job for bidding (assignedByAdmin, an admin hand-off, an approved hold, a bid approval, or assignedBy / the trail's
     assignment naming an Admin-role person) and he is its estimator. Not admin-approved → held as before.
Usage: python3 tools/patch_PMADMIN.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_PMADMIN__ */'
if MARK in src:
    print('PMADMIN: already patched'); sys.exit(0)
a = src.index('<script id="gc-patch-portform">'); b = src.index('</script>', a)
blk = src[a:b]

def once(s, old, new, what):
    n = s.count(old); assert n == 1, ('PMADMIN anchor count != 1', what, n)
    return s.replace(old, new)

blk = once(blk, """function isPmU(u){ return /project manager|\\bpm\\b|superintend|operations/i.test(roleOf(u)); }""",
"""function isPmU(u){ return /project manager|\\bpm\\b|superintend|operations/i.test(roleOf(u)); }
""" + MARK + """ /* owner 12/17: an Admin (Owner 1 / Owner 2 too) can be the PM — by ROLE, never a name */
function isAdmU(u){ if (!u) return false; try { if (W._gcPickRoles && W._gcPickRoles.kinds) { var k = W._gcPickRoles.kinds(u); if (k.office) return false; if (k.owner) return true; } } catch (e) {} return /^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner'; }
function pmOk(u){ return isPmU(u) || isAdmU(u); }
/* an Owner / admin already assigned or approved this lead / job for bidding (then the estimator's PM pick needs no second approval) */
function adminOkd(x){
  if (!x) return false;
  if (x.assignedByAdmin === true || x.bidApproved === true || s(x.bidApprovedBy) || (x.adminHandoff && s(x.adminHandoff.by)) || (x.hold && x.hold.state === 'approved') || (x.officeIntake && x.officeIntake.state === 'done' && x.assignedByAdmin)) return true;
  var by = userBy(x.assignedBy); if (by && isAdmU(by)) return true;
  return arr(x.trail).some(function(e){ var u = e && e.k === 'assigned' ? userBy(e.by) : null; return !!(u && isAdmU(u)); });
}""", 'isPmU')
blk = once(blk, """  var all = staff(), adm = isAdmin(), l = all.filter(function(u){ return adm || (kind === 'est' ? isEstU(u) : isPmU(u)); });
  l.sort(function(a, b){ var ra = kind === 'est' ? isEstU(a) : isPmU(a), rb = kind === 'est' ? isEstU(b) : isPmU(b); return (rb - ra) || s(a.name).localeCompare(s(b.name)); });
  var out = l.map(function(u){ return { name: s(u.name), tag: kind === 'est' ? (isEstU(u) ? 'Estimator' : s(u.role)) : (isPmU(u) ? 'PM' : s(u.role)) }; });""",
"""  var all = staff(), adm = isAdmin(), l = all.filter(function(u){ return adm || (kind === 'est' ? isEstU(u) : pmOk(u)); });   /* patch PMADMIN: + the Admins */
  var rk = function(u){ return kind === 'est' ? (isEstU(u) ? 2 : 0) : (isPmU(u) ? 2 : isAdmU(u) ? 1 : 0); };
  l.sort(function(a, b){ return (rk(b) - rk(a)) || s(a.name).localeCompare(s(b.name)); });
  var out = l.map(function(u){ return { name: s(u.name), tag: kind === 'est' ? (isEstU(u) ? 'Estimator' : s(u.role)) : (isPmU(u) ? 'PM' : isAdmU(u) ? 'Admin' : s(u.role)) }; });""", 'people')
blk = once(blk, """  var out = [], own = isAdmin() || (function(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } })();   /* LEADSADM: the office sets a PM directly */""",
"""  var out = [], own = isAdmin() || (function(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } })();   /* LEADSADM: the office sets a PM directly */
  if (!own) { try { var rx = rec.kind === 'P' ? projNow(rec.id) : leadNow(rec.id), mm = me(), mine = rx && low(rec.kind === 'P' ? s(rx.estimator) : estOfL(rx)) === low(mm.name) && !!s(mm.name);
    if (mine && adminOkd(rx)) own = true; } catch (e) { warn(e); } }   /* patch PMADMIN (owner 12/17): the Owners already approved it for him to bid — no second approval */""", 'saveWho')
src = src[:a] + blk + src[b:]
open(path, 'w', encoding='utf-8').write(src)
print('PMADMIN: patched')
