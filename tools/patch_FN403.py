#!/usr/bin/env python3
"""Idempotent patch FN403 — staff-console 403 / 404s that a role could never pass (device reports 12/10).
Gated by ROLE (the same rule the server uses), never by a name:
1. OWNWEEK: the 📅 Friday update card asks owner-weekly only for an Owner (__gcExec.me(): an admin who is not an
   Executive — owner-weekly.js's own rule). A PM / the office / an Executive never asks (was: one 403 per dashboard open).
2. SUBTRADES: sub-accounts trades-review (the office's review of new typed trades) is asked only by someone
   _lib/tradereview.js may() lets in: an admin, the office, or an executive by role / title (never a PM / field seat).
   Was: two 403s within 5 s on every PM dashboard (the Approvals list's first refresh + the forced one at 5 s).
3. SUBJOB: the job row's "in their portal?" check (portal-access s-link op 'account') is asked only for a record the server
   knows as a sub (portal-access.js crmSubs: isSub true, or a Subs-list record with isSub unset; not deleted). A supplier /
   vendor row, or a record the server does not list as a sub, got 404 "That sub is not in the CRM." (the note stayed blank).
Server side (not here): gc-backup.js leadkeep uses _lib/office-access.js officeOrAdmin (the office rule every other door uses).
Usage: python3 tools/patch_FN403.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_FN403__'
if MARK in t:
    print('FN403: already patched'); sys.exit(0)
for need in ('__GC_PATCH_OWNWEEK__', 'id="gc-patch-subtrades"', '__GC_PATCH_SUBJOB__'):
    assert need in t, ('FN403 needs', need)

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('FN403 anchor', n, old[:120]); t = t.replace(old, new)

# 1. OWNWEEK — only an Owner asks owner-weekly
once("var FN = '/.netlify/functions/owner-weekly', REFRESH = 30 * 60e3;\n",
     "var FN = '/.netlify/functions/owner-weekly', REFRESH = 30 * 60e3;\n"
     "/* " + MARK + " patch FN403: owner-weekly.js answers the Owner tier only (an admin who is not an Executive, by ROLE). Anyone else\n"
     "   never asks (no 403 on a PM's dashboard); while the sign-in's role is still loading nobody asks yet. */\n"
     "function ownerMe(){ try { var m = W.__gcExec && W.__gcExec.me && W.__gcExec.me(); return !!(m && m.known && m.owner); } catch (e) { return false; } }\n")
once("  if (off()) { var o = D.getElementById('gc-ownweek'); if (o) o.remove(); return; }\n  var host = findHost(); if (!host) return;\n",
     "  if (off() || !ownerMe()) { var o = D.getElementById('gc-ownweek'); if (o) o.remove(); return; }   /* FN403: Owners only */\n  var host = findHost(); if (!host) return;\n")

# 2. SUBTRADES — trades-review only for someone tradereview.js may() lets in
once("var ST = { items: [], decided: [], route: '', as: '', mine: false, may: null, at: 0, vocab: null, groups: null, areaGroups: null, busy: false };\nfunction refresh(force){\n  if (ST.may === false && !force) return Promise.resolve(ST);\n",
     "var ST = { items: [], decided: [], route: '', as: '', mine: false, may: null, at: 0, vocab: null, groups: null, areaGroups: null, busy: false };\n"
     "/* patch FN403: the same rule as _lib/tradereview.js may() — an admin, the office, or an executive by role / title; a PM / field seat\n"
     "   never (positions: pm, senior_pm, apm, insurance_pm, senior_insurance_pm, superintendent, field_supervisor, field_tech, env_tech).\n"
     "   Anyone else does not ask (was: two 403s on every PM dashboard). Role not known yet → not asked yet. */\n"
     "var FN403_PMF = { pm: 1, senior_pm: 1, apm: 1, insurance_pm: 1, senior_insurance_pm: 1, superintendent: 1, field_supervisor: 1, field_tech: 1, env_tech: 1 };\n"
     "function mayAsk(){\n"
     "  try {\n"
     "    var m = W.__gcExec && W.__gcExec.me && W.__gcExec.me(); if (!m || !m.known) return false;\n"
     "    if (m.admin) return true;\n"
     "    if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true;\n"
     "    var pos = W.GC && typeof W.GC.position === 'function' ? W.GC.position() : null; if (pos && FN403_PMF[s(pos.id)]) return false;\n"
     "    var A = W.__GC_AUTH__, se = A && A.session ? A.session() : null, em = s(se && se.email).toLowerCase();\n"
     "    var u = arr(W._crm && W._crm.users).filter(function(x){ return x && em && s(x.email).toLowerCase() === em; })[0] || {};\n"
     "    var tx = [se && se.role, u.role, u.profile, u.title, u.payType].map(function(x){ return s(x).toLowerCase(); }).join(' ');\n"
     "    return /\\b(exec|executive|president|vp|vice president|ceo|coo|cfo)\\b/.test(tx) || /\\boffice\\b/.test(tx) || (/\\b(admin|administrator|owner)\\b/.test(tx) && !/office admin/.test(tx));\n"
     "  } catch (e) { return false; }\n"
     "}\n"
     "function refresh(force){\n  if (!mayAsk()) return Promise.resolve(ST);   /* FN403 */\n  if (ST.may === false && !force) return Promise.resolve(ST);\n")

# 3. SUBJOB — the portal check only for a record portal-access knows as a sub
once("  var id = s(sb.id), a = ACCT[id];\n  if (!a) { check(id); a = ACCT[id]; }\n",
     "  if (!portalKnows(sb)) return '';   /* patch FN403: a supplier / a record the server does not list as a sub — no s-link (was a 404) */\n"
     "  var id = s(sb.id), a = ACCT[id];\n  if (!a) { check(id); a = ACCT[id]; }\n")
once("/* has the sub a portal login? (one check per sub per page load) */\nvar ACCT = {};\n",
     "/* has the sub a portal login? (one check per sub per page load) */\nvar ACCT = {};\n"
     "/* patch FN403: portal-access.js crmSubs — isSub true, or a Subs-list record with isSub unset; never a deleted one */\n"
     "function portalKnows(sb){\n"
     "  var id = s(sb && sb.id); if (!id) return false;\n"
     "  try { if (typeof W._gcIsTombstoned === 'function' && (W._gcIsTombstoned('vendors', id) || W._gcIsTombstoned('subs', id))) return false; } catch (e) {}\n"
     "  if (sb.isSub === true) return true;\n"
     "  if (sb.isSub !== undefined) return false;\n"
     "  var L = W._crm && Array.isArray(W._crm.subs) ? W._crm.subs : [];\n"
     "  return L.some(function(r){ return !!r && s(r.id) === id; });\n"
     "}\n")

assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('FN403: patched')
