# EXEC (owner 12/7: "create a space for admins that are not owners … gms etc that are admins and need admin powers for growth … For
# Grayco we have 2 owners and always will but we will have gms and people running the company one day that will be admin"):
# two tiers of admin — OWNERS (every power) and EXECUTIVES (General Manager, COO …: every admin power except the owner-only areas,
# each a switch an Owner turns on per Executive). The sign-in module learns the tier from gc_staff (docs/executive-role.sql) and
# answers window.__gcExec; ⚙ Admin hides the owner-only rows / screens from an Executive without the switch; 💎 Team access asks for
# the Team switch; an Executive is never Owner 1 / Owner 2; non-Owners' backup files leave the bank details out. The CRM block is
# tools/exec_tail.js (👑 Owners & Executives, 🧾 Executive activity, the download guard, the masked bank details).
# Server: netlify/functions/_lib/exec.js, exec-admin.js, exec-watch-scheduled.js. Usage: python3 tools/patch_EXEC.py (repo root).
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = 'index.html'; s = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_EXEC__'
if MARK in s:
    print('EXEC already patched'); sys.exit(0)
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)

# ── 1. the sign-in module: the tier from the person's own gc_staff row (select=* — the columns exist after executive-role.sql) ──
sub("      return 'staff';\n    }\n    return 'no-table';",
    "      /* patch EXEC: Owner or Executive (gc_staff.admin_tier, docs/executive-role.sql; before it every admin is an Owner) */\n"
    "      S.tier = S.role === 'admin' ? (low(row.admin_tier) === 'executive' ? 'executive' : 'owner') : ''; S.execTitle = S.tier === 'executive' ? String(row.exec_title || '') : '';\n"
    "      S.execGrants = S.tier === 'executive' && row.exec_grants && typeof row.exec_grants === 'object' ? row.exec_grants : {}; store(S);\n"
    "      return 'staff';\n    }\n    return 'no-table';")
sub("window.__gcAuthIsAdmin = isAdmin;\n",
    "window.__gcAuthIsAdmin = isAdmin;\n"
    "/* patch EXEC: Owners and Executives. me() → { known, admin, owner, exec, title, grants }. can(g): an owner-only area with a switch\n"
    "   (team · pay · keys · purge · export) — only an Executive without that switch is refused (every other check stays where it is).\n"
    "   isOwner(): secrets, owner routing, making Owners — Owners only. Data from gc_staff, never a name. */\n"
    "window.__gcExec = {\n"
    "  me: function(){ var adm = isAdmin(), ex = adm && !!S && S.tier === 'executive';\n"
    "    return { known: !!(S && S.roleKnown), admin: adm, exec: ex, owner: adm && !ex, title: ex ? String(S.execTitle || '') : '', grants: ex ? (S.execGrants || {}) : {} }; },\n"
    "  can: function(g){ var m = this.me(); return !m.exec || !!(m.grants && m.grants[g] === true); },\n"
    "  isOwner: function(){ return this.me().owner; }\n"
    "};\n")

# ── 2. 💎 Team access: an Executive needs the Team switch; "Admin" there means an Owner ──
sub("  if (!isAdmin()) { alert('Team access is for admins (Owner 1, Owner 2).'); return; }",
    "  if (!isAdmin()) { alert('Team access is for admins (Owner 1, Owner 2).'); return; }\n"
    "  if (!window.__gcExec.can('team')) { try { if (window._gcExecUI) window._gcExecUI.denied('team'); } catch (e) {} return; }   /* patch EXEC */")
sub('<option value="admin">Admin (can change who has access)</option>',
    '<option value="admin">Owner (every power — Executives: ⚙ Admin → 👑 Owners &amp; Executives)</option>')

# ── 3. ⚙ Admin settings: the owner-only rows / sections an Executive without the switch does not see ──
sub("function SECTIONS(){ return officeCut(SECTIONS0()); }",
    "function SECTIONS(){ var L = officeCut(SECTIONS0()); try { if (typeof W._gcExecCut === 'function') L = W._gcExecCut(L); } catch (e) {} return L; }   /* patch EXEC */")

# ── 4. "the owners" (Owner 1 / Owner 2, owner texts): never an Executive (same rule as tools/nonames_roles.js) ──
OLD_ADM = "function isAdminU(u){ return isActive(u) && !isOffice(u) && (/^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner' || ownerTitle(u) > 0); }"
NEW_ADM = ("function isAdminU(u){ return isActive(u) && !isOffice(u) && !isExecU(u) && (/^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner' || ownerTitle(u) > 0); }\n"
           "/* patch EXEC: an Executive (General Manager …) is an admin but never one of the owners */\n"
           "function isExecU(u){ try { return low(u && u.adminTier) === 'executive' || !!(W._gcIsExecEmail && W._gcIsExecEmail(u && u.email)); } catch (e) { return false; } }")
sub(OLD_ADM, NEW_ADM)

# ── 5. backup files made by anyone but an Owner leave the bank details out too (secrets: Owners only) ──
sub("    Object.keys(o).forEach(function(k){ if (EXPORT_DROP.test(k)) { delete o[k]; n++; }",
    "    Object.keys(o).forEach(function(k){ if (EXPORT_DROP.test(k) || (k === 'gc_ach_details' && !(window.__gcExec && window.__gcExec.isOwner()))) { delete o[k]; n++; }   /* patch EXEC */")
sub('  var NAMES = /"(gc_auth_v1|gc_auth_last_active|gc_qb_tokens|grayco_ri_drain_token|grayco_sb_key|gc_sb_key|grayco_ccam_key|gc_cc_token|gc_cc_token_backup|gc_cc_key_mirror|gc_cc_key_saved_at)"\\s*:/;',
    '  var NAMES = /"(gc_auth_v1|gc_auth_last_active|gc_qb_tokens|grayco_ri_drain_token|grayco_sb_key|gc_sb_key|grayco_ccam_key|gc_cc_token|gc_cc_token_backup|gc_cc_key_mirror|gc_cc_key_saved_at|gc_ach_details)"\\s*:/;   /* patch EXEC: + the bank details */')

# ── 6. the block ──
js = open(os.path.join(here, 'exec_tail.js'), encoding='utf-8').read(); assert '</script' not in js.lower() and MARK in js
anchor = "} catch (err) { try { console.warn('[GC MATORDER] not started', err); } catch (x) {} }\n})(window);\n</script>\n"
sub(anchor, anchor + '<script id="gc-patch-exec">\n' + js + '</script>\n')
open(p, 'w', encoding='utf-8').write(s); print('EXEC applied')
