#!/usr/bin/env python3
"""Idempotent patch ROLEADMIN (owner 12/10, ⚙ Admin → Admin settings → 👥 Team roles): "also create roles in this and orders of
operation/importance if i need to from here".
  1. The rules: netlify/functions/_lib/roles.js, copied into the page word for word (window.__GC_ROLES__), + tools/roleadmin_block.js:
     👥 Team roles gets "🧩 Roles": ➕ Create role (name, Works like a built-in role — never Admin / Owner —, Can estimate, Can be PM on
     jobs), rename / archive / restore (never delete; a role someone has can't be archived), ↕ Order of importance (↑ / ↓).
     gc_kv "gc_roles", merged per role + a compare-and-swap on updated_at; admin-written (patch SEC2's list; docs/roles.sql).
  2. A person given a created role keeps the BASE role on their record (role, what decides access) + roleId:
     ⚙ Admin → 👤 Employees: ✏️ EDIT → Role lists the created roles (after their base, or in the saved rank), the save writes roleId;
     the list and the person's page show the created name. 🧩 Team & positions → ➕ Add a person offers them (the base's preset).
     Patch PEOPLEKEEP keeps roleId like role.
  3. The rank (only once an Admin saved an order — until then nothing changes): the role holders ("who's next" for a role), the
     Employees list and 👥 Team roles' People and roles (default sort), the 👥 Team dashboards order, and the tie-breaks of the
     Senior Estimator, the claims-to and the 📤 Send to PM / estimator pickers.
  4. "Can be PM on jobs": the Job team PM list (+ the page's PM helpers, at run time); "Can estimate": the estimator helpers.
No pop-ups, no new timers beyond one start-up read, never a person's name.
Usage: python3 tools/patch_ROLEADMIN.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_ROLEADMIN__'
if MARK in t:
    print('ROLEADMIN: already patched'); sys.exit(0)
for need in ('__GC_PATCH_PMG__', '__GC_PATCH_POSTEAM__', '__GC_PATCH_APMROLE__', '__GC_SEC2__', 'patch PEOPLEKEEP', '__GC_PATCH_DUPJOB__'):
    assert need in t, 'ROLEADMIN needs ' + need

def once(old, new):
    global t
    c = t.count(old); assert c == 1, ('ROLEADMIN anchor', c, old[:120]); t = t.replace(old, new)

# 1. gc_roles is admin-written (the page never sends a non-admin's write)
once("'gc_senior_pm', 'gc_team_settings', 'gc_reassign_log'];   /* + patch PMG */",
     "'gc_senior_pm', 'gc_team_settings', 'gc_reassign_log', 'gc_roles'];   /* + patch PMG, + patch ROLEADMIN */")

# 2. ⚙ Admin → 👤 Employees
once('Re={name:"",email:"",password:"",role:"Project Manager",employment:"",',
     'Re={name:"",email:"",password:"",role:"Project Manager",roleId:""/* patch ROLEADMIN */,employment:"",')
once('const Ne={name:K.name,email:K.email,role:K.role,phone:K.phone,title:K.title,...ye,...Te,...J};',
     'const Ne={name:K.name,email:K.email,role:K.role,phone:K.phone,title:K.title,...ye,...Te,...J,...((window._gcRoleAdm&&window._gcRoleAdm.saveFields(K,W))||{})/* patch ROLEADMIN */};')
once('e.jsx("select",{style:R,value:K.role,onChange:Te=>$e({...K,role:Te.target.value}),children:(K.role&&zx.indexOf(K.role)<0?zx.concat([K.role]):zx)/* patch APMROLE: an unlisted role (an older "Assistant PM") stays as it is */.map(Te=>e.jsx("option",{children:Te},Te))})',
     'e.jsx("select",{style:R,"data-gc-role-sel":"1",value:(window._gcRoleAdm?window._gcRoleAdm.selVal(K):K.role),onChange:Te=>$e(window._gcRoleAdm?window._gcRoleAdm.onSel(K,Te.target.value):{...K,role:Te.target.value}),'
     'children:(window._gcRoleAdm?window._gcRoleAdm.opts(K,zx):(K.role&&zx.indexOf(K.role)<0?zx.concat([K.role]):zx))/* patch APMROLE: an unlisted role (an older "Assistant PM") stays as it is; patch ROLEADMIN: + the created roles */'
     '.map(Te=>Te&&typeof Te==="object"?e.jsx("option",{value:Te.v,children:Te.l},Te.v):e.jsx("option",{children:Te},Te))})')
once('color:ye.role==="Admin"?"#1d4ed8":ye.role==="Project Manager"?"#92400e":u.tx2},children:ye.role})',
     'color:ye.role==="Admin"?"#1d4ed8":ye.role==="Project Manager"?"#92400e":u.tx2},"data-gc-role-label":"1",children:(window._gcRoleLabel?window._gcRoleLabel(ye):ye.role)/* patch ROLEADMIN */})')
once('background:u.acc+"15",color:u.acc},children:ye.role}),(window._gcRole2Of',
     'background:u.acc+"15",color:u.acc},children:(window._gcRoleLabel?window._gcRoleLabel(ye):ye.role)/* patch ROLEADMIN */}),(window._gcRole2Of')
once('e.jsx("tbody",{children:(window._gcCoUsers?window._gcCoUsers(An):An).map(ye=>{const Te=[ye.healthIns,',
     'e.jsx("tbody",{children:(window._gcRoleAdm?window._gcRoleAdm.sortPeople((window._gcCoUsers?window._gcCoUsers(An):An)):(window._gcCoUsers?window._gcCoUsers(An):An))/* patch ROLEADMIN: by rank once saved */.map(ye=>{const Te=[ye.healthIns,')
once("var FIELDS = ['name', 'email', 'phone', 'cell', 'mobile', 'cellPhone', 'title', 'role', 'role2',",
     "var FIELDS = ['name', 'email', 'phone', 'cell', 'mobile', 'cellPhone', 'title', 'role', 'role2', 'roleId'/* patch ROLEADMIN */,")

# 3. the rank
once("  var hit = users().filter(function(u){ return isActive(u) && t(u); })[0] || null;\n  if (!hit && role === 'super') hit = users().filter(function(u){ return isActive(u) && TESTS.apm(u); })[0] || null;",
     "  var rk = function(L){ return W._gcRoleAdm ? W._gcRoleAdm.sortPeople(L) : L; };   /* patch ROLEADMIN: the higher role first, once an order is saved */\n"
     "  var hit = rk(users().filter(function(u){ return isActive(u) && t(u); }))[0] || null;\n"
     "  if (!hit && role === 'super') hit = rk(users().filter(function(u){ return isActive(u) && TESTS.apm(u); }))[0] || null;")
once(".sort(function(a, b){ var o = function(u){ return /estimat/i.test(u.role) ? 0 : /project manager|assistant|apm/i.test(u.role) ? 1 : /insurance|mitigation/i.test(u.role) ? 2 : /superintendent/i.test(u.role) ? 3 : 4; }; return o(a) - o(b) || low(a.name).localeCompare(low(b.name)); });",
     ".sort(function(a, b){ var o = function(u){ return /estimat/i.test(u.role) ? 0 : /project manager|assistant|apm/i.test(u.role) ? 1 : /insurance|mitigation/i.test(u.role) ? 2 : /superintendent/i.test(u.role) ? 3 : 4; }; return (window._gcRoleAdm ? window._gcRoleAdm.cmp(a, b) : 0) || o(a) - o(b) || low(a.name).localeCompare(low(b.name)); });   /* patch ROLEADMIN: the saved rank, else today's order */")
once(".sort(function(a, b){ return (/estimat/i.test(b.role) - /estimat/i.test(a.role)) || s(a.name).localeCompare(s(b.name)); });",
     ".sort(function(a, b){ return (/estimat/i.test(b.role) - /estimat/i.test(a.role)) || (window._gcRoleAdm ? window._gcRoleAdm.cmp(a, b) : 0) || s(a.name).localeCompare(s(b.name)); });   /* patch ROLEADMIN: rank breaks the tie */")
once(".sort(function(a, b){ return (/insur/i.test(s(b.role) + s(b.title)) - /insur/i.test(s(a.role) + s(a.title))) || s(a.name).localeCompare(s(b.name)); });",
     ".sort(function(a, b){ return (/insur/i.test(s(b.role) + s(b.title)) - /insur/i.test(s(a.role) + s(a.title))) || (window._gcRoleAdm ? window._gcRoleAdm.cmp(a, b) : 0) || s(a.name).localeCompare(s(b.name)); });   /* patch ROLEADMIN */")
once("return ra - rb || (a.ld.leads + a.ld.jobs) - (b.ld.leads + b.ld.jobs) || (a.name < b.name ? -1 : 1); });",
     "return ra - rb || (a.ld.leads + a.ld.jobs) - (b.ld.leads + b.ld.jobs) || (window._gcRoleAdm ? window._gcRoleAdm.cmp(a, b) : 0) || (a.name < b.name ? -1 : 1); });   /* patch ROLEADMIN: rank breaks the tie */")

# 4. 👥 Team roles (PMG): the section, the People and roles list, the Job team PM list
once("var people = allUsers().slice().sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); });",
     "var people = allUsers().slice().sort(function(a, b){ return (W._gcRoleAdm ? W._gcRoleAdm.cmp(a, b) : 0) || s(a.name).localeCompare(s(b.name)); });   /* patch ROLEADMIN: rank first once saved */")
once("esc(u.role || '') + (isApm(u) ? ' (APM)' : '')",
     "esc((W._gcRoleLabel ? W._gcRoleLabel(u) : u.role) || '') + (isApm(u) ? ' (APM)' : '')")
once("    + '<h4 style=\"margin:16px 0 6px\">👥 People and roles</h4>'",
     "    + (typeof W._gcRoleAdmHtml === 'function' ? W._gcRoleAdmHtml() : '')   /* patch ROLEADMIN: 🧩 Roles — create + order of importance */\n"
     "    + '<h4 style=\"margin:16px 0 6px\">👥 People and roles</h4>'")
once("'PM <select data-pmg=\"jpm\" style=\"padding:6px\">' + peopleOpts(jobPms(), '', '—')",
     "'PM <select data-pmg=\"jpm\" style=\"padding:6px\">' + peopleOpts(W._gcRoleAdm ? W._gcRoleAdm.withFlag(jobPms(), active(allUsers()), 'canPm') : jobPms(), '', '—') /* patch ROLEADMIN: + Can be PM on jobs */")

# 5. 🧩 Team & positions → ➕ Add a person
once("    + '<option value=\"__custom\"' + (S.custom ? ' selected' : '') + '>Custom… (a new position)</option></select>';",
     "    + (W._gcRoleAdm ? W._gcRoleAdm.pickerOpts(cur) : '')   /* patch ROLEADMIN: the created roles */\n"
     "    + '<option value=\"__custom\"' + (S.custom ? ' selected' : '') + '>Custom… (a new position)</option></select>';")
once("function posById(id){ var p = positions().filter(function(x){ return x.id === id; })[0]; return p || T.effective({}, id); }",
     "function posById(id){\n"
     "  if (W._gcRoleAdm && /^role:/.test(s(id))) { var rp = posById(W._gcRoleAdm.presetFor(id)); return rp ? Object.assign({}, rp, { title: W._gcRoleAdm.nameOf(id) || rp.title }) : rp; }   /* patch ROLEADMIN: a created role = its base's position */\n"
     "  var p = positions().filter(function(x){ return x.id === id; })[0]; return p || T.effective({}, id); }")
once("api('', { action: 'add-person', name: F.name, email: low(F.email), cell: F.cell, title: F.title, position: F.position, startDate: F.start, pay: posById(F.position).tier === 'owner' ? 'owner' : F.pay, extras: { add: F.extras } }).then(function(j){",
     "api('', { action: 'add-person', name: F.name, email: low(F.email), cell: F.cell, title: F.title, position: W._gcRoleAdm ? W._gcRoleAdm.presetFor(F.position) : F.position, startDate: F.start, pay: posById(F.position).tier === 'owner' ? 'owner' : F.pay, extras: { add: F.extras } }).then(function(j){\n"
     "      if (j && j.ok && W._gcRoleAdm) j.person = W._gcRoleAdm.afterAdd(j.person, F.position);   /* patch ROLEADMIN: the base role + the created role on the record */")

# 6. the rules + the runtime
lib = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'roles.js'), encoding='utf-8').read().rstrip('\n')
blk = open(os.path.join(ROOT, 'tools', 'roleadmin_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in lib.lower() and '</script' not in blk.lower() and MARK in blk and MARK not in lib
t = t.rstrip('\n') + '\n<script id="gc-patch-roleadmin">\n/* ── roles.js (begin) ── */\n' + lib + '\n/* ── roles.js (end) ── */\n' + blk + '\n</script>\n'
assert t.count('<script id="gc-patch-roleadmin">') == 1 and t.count(MARK) == blk.count(MARK)
open(p, 'w', encoding='utf-8').write(t)
print('ROLEADMIN: patched')
