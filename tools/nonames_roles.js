/* __GC_PATCH_NONAMES__ — ROLES, NEVER NAMES (tools/patch_NONAMES.py; this file is inlined early in index.html).
   Owner 12/4: "Every instance of naming an employee, I actually mean their job title: Owner 1, Owner 2, Admin, etc. I don't want
   names tied into code, so when they get fired I can get rid of them."
   window._gcRoleHolders — who holds a role RIGHT NOW, read from the people list (⚙ Admin → 👤 Employees: role / title / payType / profile):
     holder(role)        → the active person holding it, or null. Roles: 'owner1', 'owner2', 'office', 'estimator', 'pm', 'apm',
                           'super', 'marketing', 'mitigation'. Owner 1 / Owner 2: the saved Team roles (👑 Owner 1 / Owner 2), else a
                           person whose title says "Owner 1" / "Owner 2", else NOT SET — never guessed from the order people were
                           added (the same rule as netlify/functions/_lib/owners.js). unsetOwners() → [1] / [2] / [1, 2] / [].
     owners()            → [Owner 1, Owner 2] (people, active only, only the slots that are set) · ownerEmails() · ownerNames(sep)
                           (ownerEmails / ownerNames: while a slot is not set, every active admin — order does not matter there)
     label(role)         → "Owner 1", "Office", "Lead Estimator" …
     display(role)       → "Owner 2 (Name)" — the title with whoever holds it now; "Owner 2 (not set yet)" when nobody does
     name(role) / email(role) / phone(role)  → the holder's, or '' (name falls back to "Owner 2 (not set yet)")
     line(role, tag, withPhone) → "Name (tag): (901) 555-0100" — for letters and bid packages; the label when nobody holds it
     isOwnerPerson(x)    → x (a name or an e-mail) is an active owner / admin in the people list
     userOf(x) · isActive(x) (true / false; null = not on the list)
     fallback(x, role)   → { name, email, reassign, note } — x when still active, else the role holder with "reassign" noted
     expand(list)        → '@owner1' / '@owner2' / '@office' tokens → e-mails (unknown tokens dropped)
   No person is named in this file. A deactivated / departed person is never a role holder. */
(function(){
if (window._gcRoleHolders) return;
var W = window;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var STATS = /\s+[—–-]+\s+\d+\s+jobs?\b.*$/;
function clean(n){ return s(n).replace(STATS, '').replace(/\s+/g, ' ').trim(); }
function users(){ var u = arr(W._crm && W._crm.users); if (!u.length) u = arr(W.__gcDupUsers);
  /* the signed-in admin's sign-in seed (_seed) gives way to their real record (same e-mail) — the real one carries the title */
  return u.filter(function(x){ if (!x._seed) return true; var e = low(x.email); return !e || !u.some(function(y){ return y !== x && !y._seed && low(y.email) === e; }); }); }
function isActive(u){ return !!u && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true && u._deleted !== true && u.tombstoned !== true
  && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)); }
function txt(u){ return [u && u.role, u && u.title, u && u.profile, u && u.jobTitle, u && u.position].map(low).join(' | '); }
function isOffice(u){ return /office|bookkeep|accounting|reception/.test(txt(u)) || low(u && u.email).indexOf('office@') === 0 || /^office$/i.test(s(u && u.name)); }
function ownerTitle(u){ var m = /\bowner\s*([12])\b/.exec(low(u && u.title) + ' ' + low(u && u.jobTitle)); return m ? +m[1] : 0; }
function isAdminU(u){ return isActive(u) && !isOffice(u) && !isExecU(u) && (/^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner' || ownerTitle(u) > 0); }
/* patch EXEC: an Executive (General Manager …) is an admin but never one of the owners */
function isExecU(u){ try { return low(u && u.adminTier) === 'executive' || !!(W._gcIsExecEmail && W._gcIsExecEmail(u && u.email)); } catch (e) { return false; } }
function owners(){
  var seen = {}, list = [];
  users().forEach(function(u, i){ if (!isAdminU(u)) return; var k = low(u.email) || low(u.name); if (!k || seen[k]) return; seen[k] = 1; list.push({ u: u, i: i }); });
  /* the saved Team roles (Admin → Admin settings → 👥 Team roles → 👑 Owner 1 / Owner 2, server kv "gc_owner_roles") win, then a title */
  function sv(k){ var v = low(SAVED && SAVED[k]); if (!v) return null; return list.filter(function(x){ return low(x.u.id) === v || low(x.u.email) === v; })[0] || null; }
  var t1 = sv('owner1') || list.filter(function(x){ return ownerTitle(x.u) === 1; })[0] || null, t2 = sv('owner2');
  if (t2 === t1) t2 = null; if (!t2) t2 = list.filter(function(x){ return ownerTitle(x.u) === 2 && x !== t1; })[0] || null;
  return [t1 ? t1.u : null, t2 ? t2.u : null];   /* NONAMES: not saved, no title → not set (never the order people were added) */
}
function adminsAll(){ var seen = {}, out = []; users().forEach(function(u){ if (!isAdminU(u)) return; var k = low(u.email) || low(u.name); if (!k || seen[k]) return; seen[k] = 1; out.push(u); }); return out; }
/* who "the owners" are for a message: Owner 1 / Owner 2 when both are set, else them + every other active admin */
function ownerPeople(){ var o = owners(), set = o.filter(Boolean); if (set.length === 2) return set; return set.concat(adminsAll().filter(function(u){ return set.indexOf(u) < 0; })); }
var SAVED = null;   /* { owner1, owner2 } user ids / e-mails — set from the server's Team roles (nonames_tail.js) */
var LABELS = { owner1: 'Owner 1', owner2: 'Owner 2', office: 'Office', estimator: 'Lead Estimator', pm: 'PM', apm: 'Assistant PM', 'super': 'Superintendent', marketing: 'Marketing Manager', mitigation: 'Mitigation Manager', admin: 'Admin' };
var TESTS = {
  office: function(u){ return isOffice(u); },
  estimator: function(u){ return !isOffice(u) && /estimat/.test(txt(u)); },
  pm: function(u){ return !isOffice(u) && /project manager|\bpm\b/.test(txt(u)) && !/\b(assist|assistant|asst|apm)\b/.test(txt(u)); },
  apm: function(u){ return /(^|[^a-z])apm([^a-z]|$)|\bass(?:istant|ist|t)\b\.?\s*(p\.?\s*m\.?([^a-z]|$)|project\s*manager)|(project\s*manager|(^|[^a-z])pm)[\s,(\/-]*ass(istant|ist|t)\b/i.test(txt(u)); },
  'super': function(u){ return /superintendent|\b(super|supt)\b|foreman/.test(txt(u)); },
  marketing: function(u){ return /marketing/.test(txt(u)); },
  mitigation: function(u){ return /mitig/.test(txt(u)) && /manag|lead|supervis|director|chief/.test(txt(u)); }
};
function norm(r){ r = low(r).replace(/^@/, '').replace(/\s+/g, ''); return r === 'owner' ? 'owner1' : r === 'leadestimator' || r === 'seniorestimator' ? 'estimator' : r === 'superintendent' ? 'super' : r; }
function holder(role){
  role = norm(role);
  if (role === 'owner1') return owners()[0];
  if (role === 'owner2') return owners()[1];
  if (role === 'admin') return owners()[0] || adminsAll()[0] || null;
  if (role === 'estimator') { try { var d = typeof W._gcDefEst === 'function' ? W._gcDefEst() : null; if (d && !d.none && !d.ambiguous && (s(d.email) || s(d.name))) { var du = userOf(s(d.email) || s(d.name)); if (du && isActive(du)) return du; } } catch (e) {} }
  var t = TESTS[role]; if (!t) return null;
  return users().filter(function(u){ return isActive(u) && t(u); })[0] || null;
}
/* on screen: the role title with whoever holds it now — "Owner 2 (Name)", or "Owner 2 (not set yet)" */
function unset(role){ return (LABELS[norm(role)] || s(role)) + ' (not set yet)'; }
function display(role){ var u = holder(role); return (LABELS[norm(role)] || s(role)) + ' (' + (u ? (clean(u.name) || low(u.email)) : 'not set yet') + ')'; }
function userOf(x){ var k = low(clean(x)); if (!k) return null; return users().filter(function(u){ return low(clean(u.name)) === k || (k.indexOf('@') > 0 && low(u.email) === k); })[0] || null; }
function phoneOf(u){ var d = s(u && (u.cell || u.mobile || u.phone || u.cellPhone)).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
var R = W._gcRoleHolders = {
  holder: holder, owners: function(){ return owners().filter(Boolean); }, userOf: userOf,
  unsetOwners: function(){ var o = owners(); return [1, 2].filter(function(n){ return !o[n - 1]; }); },
  label: function(role){ return LABELS[norm(role)] || s(role); },
  name: function(role){ var u = holder(role); return u ? clean(u.name) || low(u.email) : unset(role); },
  display: display,
  email: function(role){ var u = holder(role); return u ? low(u.email) : (norm(role) === 'office' ? 'office@grayco-cs.com' : ''); },
  phone: function(role){ return phoneOf(holder(role)); },
  ownerEmails: function(){ return ownerPeople().map(function(u){ return low(u.email); }).filter(function(e){ return e.indexOf('@') > 0; }); },
  ownerNames: function(sep){ var n = ownerPeople().map(function(u){ return clean(u.name); }).filter(Boolean); return n.length ? n.join(sep || ' & ') : 'The owners'; },
  line: function(role, tag, withPhone){ var u = holder(role), n = u ? clean(u.name) : unset(role), ph = withPhone ? phoneOf(u) : '';
    return n + (tag ? ' (' + tag + ')' : '') + (ph ? ': ' + ph : ''); },
  isOwnerPerson: function(x){ var u = typeof x === 'object' ? x : userOf(x); return !!u && isAdminU(u); },
  isActive: function(x){ var u = typeof x === 'object' ? x : userOf(x); return u ? isActive(u) : null; },
  isActiveUser: isActive,
  setSaved: function(o){ SAVED = o && typeof o === 'object' ? { owner1: s(o.owner1), owner2: s(o.owner2) } : null; },
  fallback: function(x, role){
    var u = userOf(x); if (u && isActive(u)) return { name: clean(u.name), email: low(u.email), reassign: false, note: '' };
    if (!s(x)) return { name: '', email: '', reassign: false, note: '' };
    var h = holder(role || 'owner1') || holder('office');
    var to = h ? clean(h.name) : '', shown = h ? (LABELS[norm(role || 'owner1')] || 'Owner 1') + ' (' + to + ')' : display(role || 'owner1');
    return { name: to || shown, email: h ? low(h.email) : '', reassign: true, former: s(x), note: '⚠ Reassign — ' + clean(x) + ' is no longer active; ' + shown + ' has it for now.' };
  },
  expand: function(list){ var out = []; (Array.isArray(list) ? list : []).forEach(function(x){ var v = low(x), e = /^@/.test(v) ? R.email(v) : v; if (e && e.indexOf('@') > 0 && out.indexOf(e) < 0) out.push(e); }); return out; }
};
W._gcIsOwnerPerson = R.isOwnerPerson;
/* short forms for letters / templates: _gcRL('owner1', 'Owner/PM', 1) → "Name (Owner/PM): (901) …" · _gcRN('super') → the name */
W._gcRL = function(role, tag, withPhone){ try { return R.line(role, tag, withPhone); } catch (e) { return LABELS[norm(role)] || s(role); } };
W._gcRD = function(role){ try { return R.display(role); } catch (e) { return (LABELS[norm(role)] || s(role)) + ' (not set yet)'; } };
W._gcRN = function(role){ try { return R.name(role); } catch (e) { return LABELS[norm(role)] || s(role); } };
try { console.log('[GC] 👥 roles, never names (patch NONAMES) — _gcRoleHolders'); } catch (e) {}
})();
