/* ============================================================================
   GrayCo — ROLES an Admin creates, and their ORDER OF IMPORTANCE (patch ROLEADMIN).   netlify/functions/_lib/roles.js

   Owner (12/10), ⚙ Admin → Admin settings → 👥 Team roles: "also create roles in this and orders of operation/importance if i need
   to from here".

   Pure, no I/O except load() on the server. The SAME file runs on the server (require) and in the CRM page
   (tools/patch_ROLEADMIN.py copies it in verbatim; tools/tests/test_ROLEADMIN_fn.mjs checks the two are identical).

   A created role always WORKS LIKE one built-in role (its base). Nothing new is ever guessed:
     · A person given the role keeps the BASE role in the people record's `role` (what every screen, menu, approval, text and
       server gate reads today) and the created role in `roleId`. So the person passes exactly the base's gates, never more.
       The created name is shown (labelOf) and never goes into role / title text, so no role-word check can read it.
     · A people record whose `role` holds a created role's NAME (typed elsewhere, an import) is read as its base (gateText /
       roleOf) by the server gates. Before the roles are loaded the name is unknown to every gate, and a name may not carry
       another role's words (nameProblem), so it can only fail closed — never match a gate its base does not.
     · Admin / Owner are never a base: admin powers never come through a created role. Only an Admin creates, renames,
       archives or reorders roles (guardChange; the database class of gc_kv "gc_roles" is 'adminwrite', docs/roles.sql).
     · Archive, never delete; a role someone still has can't be archived. What a role works like never changes.
     · Extra flags, from flags that already exist: canEstimate ("Can estimate" — the estimator pickers) and canPm ("Can be PM on
       jobs" — the PM pickers). They only add a person to those pickers.
   ORDER OF IMPORTANCE: one ranked list of every role (built-in names, created role ids). Until an Admin saves an order, nothing
   reads it (cmp() is 0, sortPeople() keeps the list as it is), so who gets what stays exactly as today.

   Stored in gc_kv "gc_roles": { v: 1, roles: { <id>: { id, name, base, canEstimate, canPm, archived, archivedAt, createdBy,
     createdAt, updatedAt, updatedBy, rev } }, order: { list: [<key>], updatedAt, updatedBy, rev } } — merged per role and for the
   order by updatedAt (mergeDocs), written with a compare-and-swap on the row's updated_at.

   API: KEY, BUILTIN, BASES, NEVER_BASE, BASE_PRESET, normDoc, normRole, mergeDocs, clean, nameProblem, builtinOf, defByName,
        gateText(text, src), roleOf(u, src), defOf(u, src), labelOf(u, src), flagOf(u, flag, src), holders(src, users, id),
        list(src, all), order(src), ordered(src), rankOf(u, src), cmp(src) → (a, b), sortPeople(list, src), guardChange(actor,
        before, after, users), remember(v), load(o) (server)
   `src` is a gc_roles doc, a data object holding gc_roles (crmData), or nothing (the roles last loaded here).
   ========================================================================== */
(function(root){
'use strict';
var KEY = 'gc_roles';
/* the built-in roles: ⚙ Admin → 👤 Employees → Role (the page's zx list), in today's order */
var BUILTIN = ['Admin', 'Project Manager', 'Assistant Project Manager', 'Estimator', 'Insurance', 'Mitigation', 'Superintendent',
  'Office Manager', 'Field Supervisor', 'Crew Lead', 'Marketing Manager'];
var NEVER_BASE = ['Admin', 'Owner'];
var BASES = BUILTIN.filter(function(b){ return NEVER_BASE.indexOf(b) < 0; });
/* ➕ Add a person (positions-team.js PICKER): the preset that writes the base's fields */
var BASE_PRESET = { 'Project Manager': 'pm', 'Assistant Project Manager': 'apm', 'Estimator': 'estimator', 'Insurance': 'insurance_pm',
  'Mitigation': 'mitigation_manager', 'Superintendent': 'superintendent', 'Office Manager': 'office_manager', 'Field Supervisor': 'field_supervisor',
  'Crew Lead': 'field_supervisor', 'Marketing Manager': 'marketing_manager' };
/* role words: a created role's name may only carry the words its base carries (admin words never) */
var WORDS = [
  { id: 'admin', rx: /admin|owner|exec|president|\bceo\b|\bcoo\b|\bcfo\b|payroll|account|bookkeep|finance/i, never: true },
  { id: 'pm', rx: /project\s*manager|(^|[^a-z])a?\.?p\.?m\.?([^a-z]|$)|assistant/i },
  { id: 'est', rx: /estimat/i },
  { id: 'office', rx: /office|reception|marketing/i },
  { id: 'super', rx: /super|foreman/i },
  { id: 'ins', rx: /insur|claim/i },
  { id: 'mit', rx: /mitig/i }
];

var CACHE = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clone(v){ return JSON.parse(JSON.stringify(v)); }
function isActive(u){ return !!u && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true && u._deleted !== true && u.tombstoned !== true && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)); }

/* a role text → its built-in name ('' when it is not one) */
function builtinOf(r){
  var t = low(r).replace(/\s+/g, ' '); if (!t) return '';
  for (var i = 0; i < BUILTIN.length; i++) if (low(BUILTIN[i]) === t) return BUILTIN[i];
  if (/^(apm|a\.p\.m\.?|assistant ?p\.? ?m\.?|assistant project manager)$/.test(t)) return 'Assistant Project Manager';
  if (/^(owner|administrator|owner ?\/ ?admin|admin ?\/ ?owner)$/.test(t)) return 'Admin';
  if (/^(pm|project manager)$/.test(t)) return 'Project Manager';
  if (/^office$/.test(t)) return 'Office Manager';
  if (/^mitigation manager$/.test(t)) return 'Mitigation';
  if (/^insurance (restoration )?(manager|pm)$/.test(t)) return 'Insurance';
  return '';
}

/* ── the stored doc ── */
function normRole(r){
  r = obj(r);
  return { id: s(r.id), name: s(r.name).replace(/\s+/g, ' ').slice(0, 40), base: s(r.base), canEstimate: r.canEstimate === true, canPm: r.canPm === true,
    archived: r.archived === true, archivedAt: s(r.archivedAt), createdBy: s(r.createdBy), createdAt: s(r.createdAt), updatedAt: s(r.updatedAt), updatedBy: s(r.updatedBy), rev: s(r.rev) };
}
function normOrder(o){ o = obj(o); var seen = {}; return { list: arr(o.list).map(s).filter(function(k){ if (!k || seen[k]) return false; seen[k] = 1; return true; }), updatedAt: s(o.updatedAt), updatedBy: s(o.updatedBy), rev: s(o.rev) }; }
function normDoc(v){
  v = obj(v); var d = { v: 1, roles: {}, order: normOrder(v.order) }, R = obj(v.roles);
  Object.keys(R).forEach(function(id){ var r = normRole(R[id]); if (r.id === id && r.name) d.roles[id] = r; });
  return d;
}
/* per role, and for the order: the newer updatedAt wins; a role either side has is kept (nothing is ever dropped) */
function mergeDocs(a, b){
  var out = { v: 1, roles: {}, order: normOrder(null) };
  [a, b].forEach(function(d){ if (!d) return; d = normDoc(d);
    Object.keys(d.roles).forEach(function(id){ var r = d.roles[id], o = out.roles[id]; if (!o || r.updatedAt > o.updatedAt) out.roles[id] = clone(r); });
    if (d.order.updatedAt > out.order.updatedAt || (!out.order.updatedAt && d.order.list.length)) out.order = clone(d.order); });
  return out;
}
/* why this name can't be used ('' = fine). doc: the other roles (unique names); exceptId: the role being renamed */
function nameProblem(name, base, doc, exceptId){
  var n = s(name).replace(/\s+/g, ' ');
  if (n.length < 2) return 'Type the role’s name.';
  if (n.length > 40) return 'Keep the name under 40 letters.';
  if (!/^[A-Za-z0-9 .,'&()\/+-]+$/.test(n)) return 'Use letters, numbers, spaces and - / & ( ) only.';
  if (builtinOf(n) || NEVER_BASE.some(function(b){ return low(b) === low(n); })) return '“' + n + '” is a built-in role already.';
  var hit = WORDS.filter(function(w){ return w.rx.test(n) && (w.never || !w.rx.test(s(base))); })[0];
  if (hit) return hit.never ? 'A created role never says Admin, Owner, payroll or accounting — those powers are never given through a role.'
    : 'The name says “' + (n.split(' ').filter(function(w){ return hit.rx.test(w); })[0] || (n.match(hit.rx) || [''])[0].trim()) + '” but the role works like ' + (s(base) || 'another role') + ' — pick a name without it (role words decide access in places).';
  var d = doc ? normDoc(doc) : null;
  if (d && Object.keys(d.roles).some(function(id){ return id !== exceptId && low(d.roles[id].name) === low(n); })) return 'There is a role called “' + n + '” already (archived ones too).';
  return '';
}
/* only roles a server can trust: a known id shape, an allowed base (never Admin / Owner), a clean name, no duplicate name */
function clean(doc){
  var d = normDoc(doc), out = { v: 1, roles: {}, order: d.order }, names = {};
  Object.keys(d.roles).sort(function(a, b){ return (d.roles[a].createdAt || '') < (d.roles[b].createdAt || '') ? -1 : 1; }).forEach(function(id){
    var r = d.roles[id];
    if (!/^r_[a-z0-9_]{1,48}$/.test(id) || BASES.indexOf(r.base) < 0 || nameProblem(r.name, r.base, null) || names[low(r.name)]) return;
    names[low(r.name)] = 1; out.roles[id] = r;
  });
  return out;
}
function remember(v){ CACHE = clean(v); return CACHE; }
function docOf(src){
  if (src && typeof src === 'object' && !Array.isArray(src)) {
    if ('gc_roles' in src) return clean(src.gc_roles);
    if (src.v === 1 && (src.roles || src.order)) return clean(src);
  }
  return CACHE || clean(null);
}

/* ── resolving ── */
function defByName(src, name){ var d = docOf(src), n = low(name).replace(/\s+/g, ' '); if (!n) return null; var id = Object.keys(d.roles).filter(function(k){ return low(d.roles[k].name) === n; })[0]; return id ? d.roles[id] : null; }
/* the text a role gate tests: a created role's name → its base; anything else unchanged */
function gateText(text, src){ var t = s(text), d = defByName(src, t); return d ? d.base : t; }
function roleOf(u, src){ return gateText(u && u.role, src); }
/* the created role a person holds — only while their role is still its base (a later change of role leaves it behind) */
function defOf(u, src){
  if (!u) return null; var d = docOf(src), r = d.roles[s(u.roleId)];
  if (r && r.base === s(u.role)) return r;
  var byName = defByName(d, u.role); return byName || null;
}
function labelOf(u, src){ var r = defOf(u, src); return r ? r.name : s(u && u.role); }
function flagOf(u, flag, src){ if (flag !== 'canEstimate' && flag !== 'canPm') return false; var r = defOf(u, src); return !!(r && r[flag] && isActive(u)); }
function holders(src, users, id){ var d = docOf(src); return arr(users).filter(function(u){ var r = isActive(u) ? defOf(u, d) : null; return !!r && r.id === id; }); }
function list(src, all){ var d = docOf(src); return Object.keys(d.roles).map(function(k){ return d.roles[k]; }).filter(function(r){ return all || !r.archived; })
  .sort(function(a, b){ return (a.createdAt || '') < (b.createdAt || '') ? -1 : (a.createdAt || '') > (b.createdAt || '') ? 1 : 0; }); }

/* ── order of importance ── */
function defaultOrder(d){
  var out = [];
  BUILTIN.forEach(function(b){ out.push(b); list(d).filter(function(r){ return r.base === b; }).forEach(function(r){ out.push(r.id); }); });
  return out;
}
/* every role, ranked: the saved list (known roles only), then any role it does not have at its default place */
function order(src){
  var d = docOf(src), def = defaultOrder(d), known = {}; def.forEach(function(k){ known[k] = 1; });
  var out = d.order.list.filter(function(k){ return known[k]; });
  def.forEach(function(k, i){
    if (out.indexOf(k) > -1) return;
    var at = -1; for (var j = i - 1; j >= 0 && at < 0; j--) at = out.indexOf(def[j]);
    out.splice(at + 1, 0, k);
  });
  return out;
}
function ordered(src){ return docOf(src).order.list.length > 0; }
function rankKey(u, d){ var r = defOf(u, d); return r ? r.id : builtinOf(gateText(u && u.role, d)); }
function rankOf(u, src){ var d = docOf(src), o = order(d), k = rankKey(u, d), i = k ? o.indexOf(k) : -1; return i < 0 ? o.length : i; }
/* a comparator by rank — 0 for everyone until an Admin saves an order (today's order stays) */
function cmp(src){
  var d = docOf(src); if (!ordered(d)) return function(){ return 0; };
  var o = order(d), memo = new Map();
  function rk(u){ if (!u || typeof u !== 'object') return o.length; if (memo.has(u)) return memo.get(u); var k = rankKey(u, d), i = k ? o.indexOf(k) : -1; i = i < 0 ? o.length : i; memo.set(u, i); return i; }
  return function(a, b){ return rk(a) - rk(b); };
}
/* the same list, ranked (stable: equal ranks keep their order); the list itself when no order is saved */
function sortPeople(L, src){
  var d = docOf(src); if (!Array.isArray(L) || !ordered(d)) return L;
  var c = cmp(d); return L.map(function(u, i){ return { u: u, i: i }; }).sort(function(a, b){ return c(a.u, b.u) || a.i - b.i; }).map(function(x){ return x.u; });
}

/* ── who may change what ── actor = { admin: true|false } (the server's word: gc_staff role 'admin') ──
   before / after: the docs; users: the people list (a role someone has can't be archived) → '' | why it is refused */
function guardChange(actor, before, after, users){
  if (!actor || actor.admin !== true) return 'Only an Admin creates, renames, archives or reorders roles.';
  var b = normDoc(before), a = normDoc(after);
  var ids = Object.keys(a.roles);
  for (var x in b.roles) if (!a.roles[x]) return 'Roles are archived, never deleted.';
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i], n = a.roles[id], o = b.roles[id];
    if (!/^r_[a-z0-9_]{1,48}$/.test(id)) return 'That role id is not one the CRM makes.';
    if (!o) {
      if (NEVER_BASE.indexOf(n.base) > -1 || BASES.indexOf(n.base) < 0) return 'A new role works like one of the built-in roles — never Admin or Owner.';
      var p = nameProblem(n.name, n.base, b, id); if (p) return p;
      continue;
    }
    if (n.base !== o.base) return 'What a role works like never changes — make a new role instead.';
    if (n.name !== o.name) { var p2 = nameProblem(n.name, n.base, a, id); if (p2) return p2; }
    if (n.archived && !o.archived) { var h = holders(clean(b), users, id); if (h.length) return h.length + (h.length === 1 ? ' person still has' : ' people still have') + ' this role (' + h.slice(0, 3).map(function(u){ return s(u.name); }).join(', ') + ') — give them another role first.'; }
  }
  var known = {}; defaultOrder(clean(a)).forEach(function(k){ known[k] = 1; });
  Object.keys(a.roles).forEach(function(k){ known[k] = 1; });
  var bad = a.order.list.filter(function(k){ return !known[k]; });
  if (bad.length) return 'The order lists a role the CRM does not know (' + bad.slice(0, 2).join(', ') + ').';
  return '';
}

/* ── the server: read gc_roles (the service key, through portal.js) ── */
var LOADED = 0;
function load(o){
  o = o || {};
  if (!o.fresh && CACHE && Date.now() - LOADED < 30000) return Promise.resolve(CACHE);
  try {
    var core = require('../portal.js')._core;
    return core.kvRead([KEY]).then(function(v){ LOADED = Date.now(); return remember(v && v[KEY]); }, function(){ return CACHE || clean(null); });
  } catch (e) { return Promise.resolve(CACHE || clean(null)); }
}

var API = { version: 1, KEY: KEY, BUILTIN: BUILTIN, BASES: BASES, NEVER_BASE: NEVER_BASE, BASE_PRESET: BASE_PRESET, WORDS: WORDS,
  normDoc: normDoc, normRole: normRole, mergeDocs: mergeDocs, clean: clean, nameProblem: nameProblem, builtinOf: builtinOf, defByName: defByName,
  gateText: gateText, roleOf: roleOf, defOf: defOf, labelOf: labelOf, flagOf: flagOf, holders: holders, list: list,
  order: order, ordered: ordered, rankOf: rankOf, cmp: cmp, sortPeople: sortPeople, guardChange: guardChange, remember: remember, load: load,
  _cache: function(){ return CACHE; }, _reset: function(){ CACHE = null; LOADED = 0; } };
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
else if (root) root.__GC_ROLES__ = API;
})(typeof window !== 'undefined' ? window : this);
