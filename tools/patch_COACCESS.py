#!/usr/bin/env python3
"""patch COACCESS (owner 12/9, screenshot of a PM seen through the Owners' "view as": the logo menu listed every company and
"Company settings"): "this pm doesnt have access to mit or env company only emplyees with access can see theres other comapnies
on this button and cant edit company settings".

Gated by role + the person's company access (users[].companies), never by names:
  1. The companies a person sees (window._gcCo.mine()):
       - admins (gc_staff role admin) / the owners (by role) / the master office login / Marketing: all three;
       - otherwise the companies on their record (Admin → Employees → 🏢 Companies);
       - nothing on the record: their company by ROLE (a Mitigation / Environmental person, a dual or cleaning role — as before),
         an Office person (Office role / office profile): all three, everyone else: Construction only (empty = the default company).
  2. The logo menu: the SWITCH COMPANY section lists only those companies; "All companies" only with 2+; with one company the
     whole section is gone (no ▾, no "Switch company" hint) and the filter is forced to that company. "Edit my tabs" and
     "⚙ Settings" stay for everyone.
  3. "All companies" for someone in 2 companies means THEIR two (jobs, leads, people, money, schedule, pick lists).
  4. Every list of companies (window._gcCo.list(): job / lead company pickers, "Shared with", the new-project form …) and every
     company chip / badge shows only the person's companies.
  5. "⚙ Company settings — names, EINs, licenses": admins only (by role), not while viewing as someone; the settings window
     itself and window._gcCo.save refuse anyone else (docs/company-settings-guard.sql makes the database refuse it too).
  6. "View as" (the 💎 menu's profile preview and Employees → 👁 View App) uses the viewed person's access, never the admin's.

  python3 tools/patch_COACCESS.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch COACCESS */'
if MARK in src:
    print('already patched')
    sys.exit(0)
assert '<script id="gc-patch-multico">' in src and '<script id="gc-patch-coleak2">' in src, 'patches MULTICO and COLEAK2 must be applied first'


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:160])
    src = src.replace(old, new)


# ── 0. React: the person an admin's "👁 View App" shows (Employees → View App) is readable by the company rules ──
rep('vo=yi||n,', 'vo=(window._gcVAApp=yi||null,yi||n)/* patch COACCESS */,')

# ── 1. the company core (gc-patch-multico) ──
rep("function list(){ return load().slice(); }",
    "function list(){ var m = seen(); return load().filter(function(c){ return m.indexOf(c.id) > -1; }); }   /* patch COACCESS: only the companies this person may see */")
rep("function save(listIn){\n",
    "function save(listIn){\n"
    "  if (!canEdit()) return Promise.resolve(false);   /* patch COACCESS: company settings are an admin's (by role), never while viewing as someone */\n")
rep("  var now = Date.now(); if (now - ME.at < 1000) return ME.v; ME.at = now; ME.v = null;\n",
    "  var now = Date.now(), va = vaInfo(), vk = va ? va.key : ''; if (now - ME.at < 1000 && ME.k === vk) return ME.v; ME.at = now; ME.k = vk; ME.v = null;\n"
    "  if (va) { ME.v = vaMe(va.u); return ME.v; }   /* patch COACCESS: a \"View as\" preview reads the viewed person, never the admin */\n")
rep("function privileged(m){ return !!(m.admin || (m.u && low(m.u.payType) === 'owner') || m.mkt || (m.office && /^office@/.test(m.email))); }\n",
    "function privileged(m){ return !!(m.admin || (m.u && allCos(m.u)) || m.mkt || (m.office && /^office@/.test(m.email))); }\n"
    "/* patch COACCESS (owner 12/9: \"this pm doesnt have access to mit or env company only emplyees with access can see theres other\n"
    "   comapnies on this button and cant edit company settings\"): the companies this person may SEE — by role and their record, never\n"
    "   by name. Admins / owners / the master office login / Marketing: all. Their record's companies when set. Nothing set: their\n"
    "   company by role (Mitigation / Environmental), an Office person all, everyone else Construction (the default company) only. */\n"
    "function seen(){\n"
    "  var m = meInfo(); if (!m) return ALLCO.slice();   /* not signed in yet: nothing to read */\n"
    "  if (privileged(m)) return ALLCO.slice();\n"
    "  var own = ownList(m.u); if (own.length) return ALLCO.filter(function(c){ return own.indexOf(c) > -1; });\n"
    "  if (m.rc) return [m.rc];\n"
    "  if (m.office) return ALLCO.slice();\n"
    "  return ['construction'];\n"
    "}\n"
    "function full(){ return seen().length >= ALLCO.length; }\n"
    "function canEdit(){ var m = meInfo(); return !!m && !m.va && !!m.admin; }   /* company settings: an admin (gc_staff role), not in a View-as */\n"
    "/* the person a View-as preview stands for: the 💎 menu's profile preview (window._gcVAS) or Employees → 👁 View App */\n"
    "function vaInfo(){\n"
    "  try { var V = W._gcVAS; if (V && typeof V.active === 'function' && V.active()) { var p = typeof W._gcVASUser === 'function' ? W._gcVASUser(null) : null; p = p || { role: s(V.role()), email: '' }; return { u: p, key: 'vas|' + s(V.label()) + '|' + s(p.id) + '|' + low(p.email) }; } } catch (e) {}\n"
    "  try { var a = W._gcVAApp; if (a && typeof a === 'object' && W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return { u: a, key: 'app|' + s(a.id) }; } catch (e) {}\n"
    "  return null;\n"
    "}\n"
    "function vaMe(u){ var r = s(u.role) + ' ' + s(u.title), rc = '';\n"
    "  if (!dualRole(u) && !/^admin$/i.test(s(u.role))) rc = /mitigation|drying|water\\s*tech/i.test(r) ? 'mitigation' : /environment|abatement|asbestos|lead\\s*(paint|abate)/i.test(r) ? 'environmental' : '';\n"
    "  return { u: u, email: low(u.email), admin: /^admin$/i.test(s(u.role)), office: /^office/i.test(s(u.role)) || /^office@/.test(low(u.email)), mkt: /marketing/i.test(s(u.role)), rc: rc, va: true }; }\n")
rep("function canSwitch(){\n"
    "  var m = meInfo(); if (!m) return true;   /* not signed in yet: nothing to lock */\n"
    "  var n = ownList(m.u).length;\n"
    "  if (n === 1) return privileged(m);\n"
    "  if (n === 0 && m.rc) return privileged(m);\n"
    "  return true;\n"
    "}\n",
    "function canSwitch(){ return seen().length > 1; }   /* patch COACCESS: 2+ companies to see */\n")
rep("function lockedCo(){ var m = meInfo(), own = ownList(m && m.u); if (!own.length && m && m.rc) return m.rc; return userCos(m && m.u)[0]; }",
    "function lockedCo(){ return seen()[0]; }   /* patch COACCESS */")
rep("function myCos(){ var m = meInfo(), own = ownList(m && m.u); return own.length >= 2 &&",
    "function myCos(){ return seen(); }   /* patch COACCESS */\nfunction myCos0(){ var m = meInfo(), own = ownList(m && m.u); return own.length >= 2 &&")
rep("function filter(){ if (!canSwitch()) return lockedCo();",
    "function filter(){ if (FO) return FO; if (!canSwitch()) return lockedCo();")
rep("function badge(id, small){ var c = get(id); return",
    "function badge(id, small){ var c = get(id); if (!FO && seen().indexOf(c.id) < 0) return '';   /* patch COACCESS: no chip of a company this person is not in */ return")
rep("var paints = [];\nfunction paintAll(){",
    "/* patch COACCESS: \"All companies\" for someone in 2 companies = THEIR two — a check runs once per company of theirs */\n"
    "var FO = null;\n"
    "function part(){ return !FO && filter() === 'all' && !full(); }\n"
    "function under(co, fn, self, a){ var o = FO; FO = co; try { return fn.apply(self, a); } finally { FO = o; } }\n"
    "function scoped(fn){ if (typeof fn !== 'function' || fn.__coScoped) return fn; var g = function(){ if (!part()) return fn.apply(this, arguments); var m = seen(); for (var i = 0; i < m.length; i++) if (under(m[i], fn, this, arguments)) return true; return false; }; g.__coScoped = 1; return g; }\n"
    "function scopedList(fn){ if (typeof fn !== 'function' || fn.__coScoped) return fn; var g = function(list){ if (!part() || !Array.isArray(list)) return fn.apply(this, arguments); var self = this, m = seen(), rest = [].slice.call(arguments, 1); return list.filter(function(x){ return m.some(function(c){ var r = under(c, fn, self, [[x]].concat(rest)); return Array.isArray(r) && r.length > 0; }); }); }; g.__coScoped = 1; return g; }\n"
    "pass = scoped(pass); passJob = scoped(passJob); passLead = scoped(passLead);\n"
    "var paints = [];\nfunction paintAll(){")
rep("  filter: filter, setFilter: setFilter, pass: pass,",
    "  mine: seen, full: full, part: part, scoped: scoped, scopedList: scopedList, canEdit: canEdit, listAll: function(){ return load().slice(); }, viewer: function(){ var m = meInfo(); return m ? m.u : null; },   /* patch COACCESS */\n"
    "  filter: filter, setFilter: setFilter, pass: pass,")

# ── 2. the logo menu (gc-patch-multico-ui) ──
rep("title=\"Switch company\" style=\"display:inline-flex;align-items:center;gap:6px;height:34px;",
    "title=\"' + (C.canSwitch() ? 'Switch company' : 'Menu') + '\" style=\"display:inline-flex;align-items:center;gap:6px;height:34px;")
rep("  var f = C.filter(), h = '<div style=\"font:700 11px Inter,Arial,sans-serif;color:#64748b;letter-spacing:.06em;text-transform:uppercase;padding:4px 10px 6px\">Switch company</div>';",
    "  var f = C.filter(), sw = C.canSwitch(), h = sw ? '<div style=\"font:700 11px Inter,Arial,sans-serif;color:#64748b;letter-spacing:.06em;text-transform:uppercase;padding:4px 10px 6px\">Switch company</div>' : '';   /* patch COACCESS: one company → no switch section at all */")
rep("  [{ id: 'all', icon: '🏢', short: 'All companies', legal: 'Everything — every company\\'s jobs, leads and money', color: '#334155' }].concat(C.list().filter(function(c){ return !mine || mine.indexOf(c.id) > -1; })).forEach(",
    "  (sw ? [{ id: 'all', icon: '🏢', short: 'All companies', legal: C.full && !C.full() ? 'Your companies together — their jobs, leads and money' : 'Everything — every company\\'s jobs, leads and money', color: '#334155' }].concat(C.list().filter(function(c){ return !mine || mine.indexOf(c.id) > -1; })) : []).forEach(")
rep("  if (admin()) h += '<button type=\"button\" data-co-set",
    "  if (C.canEdit && C.canEdit()) h += '<button type=\"button\" data-co-set")   # patch COACCESS: admins by role, not in a View-as
rep("a.setAttribute('data-gc-co-brand', '1'); a.setAttribute('title', 'Switch company');",
    "a.setAttribute('data-gc-co-brand', '1'); a.setAttribute('title', C.canSwitch() ? 'Switch company' : 'Menu');")
rep("var c = cur(), want = (c ? c.short : 'All companies') + (C.canSwitch() ? ' ▾' : '');",
    "var c = cur(), want = (c ? c.short : 'All companies') + (C.canSwitch() ? ' ▾' : ''); var _tt = C.canSwitch() ? 'Switch company' : 'Menu'; if (b.a.getAttribute('title') !== _tt) b.a.setAttribute('title', _tt);   /* patch COACCESS */")
rep("function openSettings(){\n  if (!admin()) return;\n",
    "function openSettings(){\n  if (!(C.canEdit && C.canEdit())) { var o0 = D.getElementById('gc-co-modal'); if (o0) o0.remove(); return; }   /* patch COACCESS: the settings window refuses anyone but an admin (by role) */\n")
rep("  if ((t.hasAttribute('data-co-menu') || t.hasAttribute('data-gc-co-brand')) && !C.canSwitch()) { closePop(); return; }",
    "  if ((t.hasAttribute('data-co-menu') || t.hasAttribute('data-gc-co-brand')) && !C.canSwitch() && !popHtml()) { closePop(); return; }   /* patch COACCESS: one company → the menu still has Edit my tabs / Settings */")
rep("  if (t.hasAttribute('data-co-save')) {\n    var list = C.list().map(",
    "  if (t.hasAttribute('data-co-save')) {\n    if (!(C.canEdit && C.canEdit())) { ov.remove(); return; }   /* patch COACCESS */\n    var list = C.list().map(")

# ── 3. money and schedule (gc-patch-multico-money): a 2-company "All" counts their two ──
rep("function on(){ return C.filter() !== 'all'; }",
    "function on(){ return C.filter() !== 'all' || !!(C.part && C.part()); }\n"
    "function inF(co){ var f = C.filter(); return f === 'all' ? (C.mine ? C.mine() : []).indexOf(co) > -1 : co === f; }   /* patch COACCESS */")
rep("var f = C.filter(); return list.filter(function(r){ return rowCo(r) === f; }); }",
    "return list.filter(function(r){ return inF(rowCo(r)); }); }")
rep("var f = C.filter(); return list.filter(function(p){ return C.ofJob(p) === f; }); };",
    "return list.filter(function(p){ return inF(C.ofJob(p)); }); };")
rep("jobs = d.jobs.filter(function(r){ var j = C.jobById(r.pid); return j ? C.ofJob(j) === f : f === 'construction'; });",
    "jobs = d.jobs.filter(function(r){ var j = C.jobById(r.pid); return inF(j ? C.ofJob(j) : 'construction'); });")
rep("    try { var f = C.filter(); if (f === 'all' || !Array.isArray(out)) return out;",
    "    try { var f = C.filter(); if ((f === 'all' && !(C.part && C.part())) || !Array.isArray(out)) return out;")
rep("return j ? (C.passJob ? C.passJob(j) : C.ofJob(j) === f) : f === 'construction'; } return x.scope === 'personal' || f === 'construction';",
    "return j ? (C.passJob ? C.passJob(j) : C.ofJob(j) === f) : inF('construction'); } return x.scope === 'personal' || inF('construction');")

# ── 4. people, to-do lines, customers, pick lists (gc-patch-coleak2) ──
rep("function passUser(u){ var f = C.filter(); return f === 'all' || userCos(u).indexOf(f) > -1; }",
    "function passUser0(u){ var f = C.filter(); return f === 'all' || userCos(u).indexOf(f) > -1; }\n"
    "var passUser = C.scoped ? C.scoped(passUser0) : passUser0;   /* patch COACCESS: a 2-company \"All\" = their two */")
rep("children: userCos(u).map(function(id){ var c = C.get(id);",
    "children: userCos(u).filter(function(id){ return !C.mine || C.mine().indexOf(id) > -1; }).map(function(id){ var c = C.get(id);")
rep("/* ── drop-downs: people and jobs of the picked company only (the one already chosen stays) ── */",
    "if (C.scoped) { W._gcCoItem = C.scoped(W._gcCoItem); W._gcCoCust = C.scoped(W._gcCoCust); W._gcCoRecs = C.scopedList(W._gcCoRecs); W._gcCoUsers = C.scopedList(W._gcCoUsers); }   /* patch COACCESS */\n"
    "/* ── drop-downs: people and jobs of the picked company only (the one already chosen stays) ── */")
rep("function estOk(x){",
    "var estOk = function(x){ return (C.scoped ? C.scoped(estOk0) : estOk0)(x); };   /* patch COACCESS */\nfunction estOk0(x){")
rep("  var f = C.filter(), M = maps(), sels = D.querySelectorAll('select');",
    "  var f = C.filter(), pt = !!(C.part && C.part()), M = maps(), sels = D.querySelectorAll('select');")
rep("      if (f !== 'all' && !o.selected && o.value) {",
    "      if ((f !== 'all' || pt) && !o.selected && o.value) {")

# ── 5. Materials & SDS on Construction: no other company named when the person is in none of them ──
rep("  var names = cs.length ? cs.map(function(c){ return esc(c.icon + ' ' + c.short); }).join(' and ') : 'Mitigation and Environmental';",
    "  var names = cs.length ? cs.map(function(c){ return esc(c.icon + ' ' + c.short); }).join(' and ') : '';   /* patch COACCESS: window._gcCo.list() is the person's own companies */")
rep("    + '<p class=\"sub\">Materials, safety data sheets, the dilution calculator and the customer\\'s materials sign-off are for ' + names + ' jobs — not Construction.</p>'",
    "    + (names ? '<p class=\"sub\">Materials, safety data sheets, the dilution calculator and the customer\\'s materials sign-off are for ' + names + ' jobs — not Construction.</p>' : '<p class=\"sub\">Materials, safety data sheets and the dilution calculator are not used on Construction jobs.</p>')")

assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
print('patched COACCESS')
