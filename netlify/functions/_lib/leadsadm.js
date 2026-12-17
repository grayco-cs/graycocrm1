/* ============================================================================
   leadsadm.js: EVERY NEW LEAD GOES THROUGH THE OWNERS (patch LEADSADM)

   Owner (12/9): "All leads go through admin and they assign them from the lead text or CRM."
   "Admin" = Owner 1 and Owner 2 (by role: _lib/owners.js), never a name.

   1. Nothing gives a new lead or bid to a person by itself: no lead role / Senior Estimator seat, no least-busy "spread",
      no Senior Insurance / Roofing PM, no 5 PM default PM, no on-call owner for an emergency, no intake (website, Google
      LSA, CallRail, partner API, plan rooms, BuildingConnected, claims@, the past-customer offers).
   2. What the routing WOULD have picked is kept as a SUGGESTION on the lead: the old hold shape
        hold = { state: 'held', adminOnly: true, name, email, field, label, k, why, until: '', at }
      so the CRM's "Suggested" chip, ✅ Assign and the Owners' "waiting to be assigned" card show it. It has no deadline
      (until ''), so the 10-minute run and the CRM page never release it: only a person assigns (the Leads Assign ▾, the
      lead page, or the Owner's text reply). An emergency still runs its call chain; the on-call person is only suggested.
   2b. ONE exception (owner 12/9): a commercial lead / bid the LEAD ESTIMATOR would get still goes to him at 5 PM if no Owner assigned it
      first (estHold / autoOk below). Never a PM, never "spread" among several estimators.
   3. A lead a staff member makes by hand for themselves stays theirs (that is not automatic). The office may assign in
      the CRM too (no texts to the office).
   4. The Owners' new-lead text carries the assign choices by title + first initial:
        "Assign: reply K7Q2 + number — 1 = Sr Est J (suggested), 2 = Est M, 3 = PM R."
      menu(...) builds them (≤ 4); the reply "K7Q2 2" (or "GOOD K7Q2 2") assigns and fires the normal "assigned to you".
   Pure: no I/O. The server requires it; the CRM page carries the same file word for word (tools/patch_LEADSADM.py).
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

var ON = true;   /* the owner's rule: no switch turns automatic assignment back on */

/* the routing's pick ({ field, name, email, label, k }) → the suggestion to store (never applied by itself); null when nobody */
function suggestion(pick, now, why){
  if (!pick || !(s(pick.name) || s(pick.email))) return null;
  var t = typeof now === 'number' ? now : Date.now();
  return { state: 'held', adminOnly: true, name: s(pick.name) || low(pick.email), email: low(pick.email), field: pick.field === 'estimator' ? 'estimator' : 'pm',
    label: s(pick.label), k: s(pick.k), why: s(why || pick.why).slice(0, 160), until: '', at: new Date(t).toISOString() };
}
/* THE ONE EXCEPTION (owner 12/9: "the auto commercial lead to lead estimator at 5pm I still like that so I don't have to look at EVERY
   commercial lead we get"): a commercial lead / bid whose pick is the LEAD ESTIMATOR (the Senior Estimator seat; no seat → the one
   active estimator — never a PM, never the least-busy "spread") keeps the old 5 PM deadline (until = lead-hold holdUntil): until then it
   is unassigned for the Owners (text or CRM); still unassigned at 5 PM → the lead estimator (the existing release). autoEst marks it. */
/* patch NOAUTO2 (owner 12/17: "Glenn should never get LSA leads and be auto the estimator. He only gets commercial leads we assign him.
   No one gets auto assigned now."): the exception is gone — estHold is an ordinary suggestion (no autoEst, no deadline); `until` is ignored. */
function estHold(pick, now, why, until){
  return suggestion(Object.assign({}, pick, { field: 'estimator', k: 'bid' }), now, why);
}
/* may the clock release this hold? only the lead-estimator commercial one */
/* patch AUTOASG (owner 12/10): the lead estimator's auto-assign is 24 hours after the lead came in, then 5:00 PM that work day (a weekend → Monday 5 PM):
   lead-hold.js autoDue / dueAt (holds stored before keep counting from when the lead came in) */
function autoOk(h){ return false; }   /* patch NOAUTO2: the clock never releases a hold — an old stored autoEst one included; a person assigns */
function isSuggestion(h){ return !!(h && h.state === 'held'); }
/* the lead's person, if any */
function assignee(l){ return s(l && (l.pm || l.estimator || l.apm)); }
/* the CRM's routing pass asks this (LEADHOLD plan): never assign; a fresh lead with a pick gets the suggestion. → { r: null [, hold] },
   null (it has a person), or undefined = the lead-estimator commercial hold: LEADHOLD's own 5 PM release runs as before */
function plan(l, r, C, fresh){
  if (!l || assignee(l)) return null;
  if (l.hold && l.hold.state === 'held') return autoOk(l.hold) ? undefined : { r: null };
  if (C && ((C.ccWhy && C.ccWhy(l)) || (C.storedSource && C.storedSource(l) === 'self'))) return { r: null };
  if (!r || r.release || (l.hold && l.hold.state) || !fresh) return { r: null };
  var t = Date.now(), why = r.why || (r.label ? 'the ' + r.label + ' for this kind of lead' : '');
  if (r.k === 'bid' && r.field === 'estimator' && C && C.holdUntil) return { r: null, hold: estHold(r, t, 'commercial bid → the lead estimator (theirs 24 h after it came in, at 5 PM that work day, unless an Owner assigns it first)', C.autoDue ? C.autoDue(l, t) : C.holdUntil(t)) };   /* patch AUTOASG */
  return { r: null, hold: suggestion(r, t, why) };
}
/* ── the assign choices for the Owner's lead text ── */
var TITLES = [
  [/senior\s+estimator|lead\s+estimator|sr\.?\s*est/i, 'Sr Est'],
  [/senior\s+insurance|insurance\s+pm|sr\.?\s*ins/i, 'Sr Ins PM'],
  [/senior\s+roofing|roofing\s+(pm|manager)|sr\.?\s*roof/i, 'Sr Roof PM'],
  [/on[\s-]*call/i, 'On call'],
  [/senior\s+pm|senior\s+project/i, 'Sr PM'],
  [/estimat/i, 'Est'],
  [/assistant\s+pm|\bapm\b|assistant\s+project/i, 'APM'],
  [/superintendent|\bsupt\b/i, 'Supt'],
  [/project\s*manager|\bpm\b/i, 'PM']
];
function shortTitle(t){ t = s(t); for (var i = 0; i < TITLES.length; i++) if (TITLES[i][0].test(t)) return TITLES[i][1]; return ''; }
function roleText(u){ return [u && u.title, u && u.jobTitle, u && u.role, u && u.profile, u && u.position].map(s).join(' '); }
function initial(name){ var f = s(name).split(/\s+/)[0] || ''; return f ? f.charAt(0).toUpperCase() : '?'; }
/* who can take a lead of this field: 'estimator' → estimators; 'pm' → PMs / APMs (never the office, never an owner); patch PICKROLES below */
/* patch PICKROLES (owner 12/10: "All APMs can estimate, so can PMs. If you're just an estimator you can only estimate."): the CRM's
   picker rule (_lib/pickroles.js; the page's copy is window._gcPickRoles): 'estimator' → Estimator / PM / APM (role or second role) or
   "Can estimate"; 'pm' → PM / APM (never someone who is only an estimator). The Owners are never offered (they assign). */
function PRL(){ if (typeof module !== 'undefined' && module.exports) { try { return require('./pickroles.js'); } catch (e) { return null; } } return (root && root._gcPickRoles) || null; }
function canTake(u, field, owners){
  if (!u || !s(u.name) || u.active === false || u.departed || u.deleted) return false;
  var e = low(u.email); if (e && arr(owners).indexOf(e) >= 0) return false;
  var P = PRL(); if (P) return field === 'estimator' ? P.canEstimate(u) : P.canPm(u);   /* patch PICKROLES */
  var x = roleText(u);
  if (/office|reception|bookkeep|accounting|marketing/i.test(x)) return false;
  if (field === 'estimator') return /estimat/i.test(x);
  return /project\s*manager|\bpm\b|\bapm\b|superintendent/i.test(x) && !/estimat/i.test(s(u.role));
}
/* → [{ n, t, name, email, field, sug }] — the suggestion first, then the people of that kind (senior titles first), at most `max` */
function menu(lead, users, o){
  o = o || {}; var max = o.max || 4, h = (lead && lead.hold) || null, sug = isSuggestion(h) ? h : null;
  var field = o.field || (sug && sug.field) || 'pm', out = [], seen = {};
  function add(name, email, title, isSug, f){
    var k = low(email) || low(name); if (!k || seen[k] || out.length >= max) return; seen[k] = 1;
    out.push({ n: out.length + 1, t: (title || (f === 'estimator' ? 'Est' : 'PM')) + ' ' + initial(name), name: s(name), email: low(email), field: f || field, sug: !!isSug });
  }
  if (sug) { var su = arr(users).filter(function(u){ return u && ((sug.email && low(u.email) === sug.email) || low(u.name) === low(sug.name)); })[0];
    add(sug.name, sug.email || (su && su.email), shortTitle(sug.label) || shortTitle(roleText(su)), true, sug.field); }
  var rank = function(u){ var t = shortTitle(roleText(u)); return /^Sr /.test(t) ? 0 : t === 'Est' || t === 'PM' ? 1 : 2; };
  arr(users).filter(function(u){ return canTake(u, field, o.owners); })
    .sort(function(a, b){ return rank(a) - rank(b) || s(a.name).localeCompare(s(b.name)); })
    .forEach(function(u){ add(u.name, u.email, shortTitle(roleText(u)), false, field); });
  /* two people with the same short label: + the last-name initial ("PM P.M", "PM P.Q") */
  var by = {}; out.forEach(function(x){ (by[x.t] = by[x.t] || []).push(x); });
  Object.keys(by).forEach(function(k){ if (by[k].length > 1) by[k].forEach(function(x){ var w = s(x.name).split(/\s+/); x.t = x.t + '.' + (w.length > 1 ? w[w.length - 1].charAt(0).toUpperCase() : String(x.n)); }); });
  return out;
}
/* " Assign: reply K7Q2 + number — 1 = Sr Est J (suggested), 2 = Est M." ('' when nobody) */
function menuText(code, m){
  m = arr(m); if (!code || !m.length) return '';
  return ' Assign: reply ' + code + ' + number — ' + m.map(function(x){ return x.n + ' = ' + x.t + (x.sug ? ' (suggested)' : ''); }).join(', ') + '.';
}
/* the Owner's reply: "K7Q2 2" / "K7Q2 #2" / "assign K7Q2 2" / "2 K7Q2" → { code, n } (null when it is not one) */
var ASG_RE = /^\s*(?:assign\s+)?([A-Za-z0-9]{4})\s*[-=:#]?\s*([1-9])\s*[.!]?\s*$/i, ASG_RE2 = /^\s*(?:assign\s+)?#?([1-9])\s+([A-Za-z0-9]{4})\s*[.!]?\s*$/i;
function parseAssign(body){
  var m = ASG_RE.exec(s(body)); if (m && /[A-Za-z]/.test(m[1])) return { code: m[1].toUpperCase(), n: +m[2] };
  m = ASG_RE2.exec(s(body)); if (m && /[A-Za-z]/.test(m[2])) return { code: m[2].toUpperCase(), n: +m[1] };
  return null;
}
/* "2" / "#2" / "option 2" at the start of a GOOD reply's rest → 2 (0 when none) */
function pickNum(rest){ var m = /^\s*(?:#|no\.?\s*|option\s+)?([1-9])\b/i.exec(s(rest)); return m ? +m[1] : 0; }

var API = { V: 1, ON: ON, suggestion: suggestion, estHold: estHold, autoOk: autoOk, isSuggestion: isSuggestion, assignee: assignee, plan: plan, shortTitle: shortTitle, canTake: canTake, menu: menu, menuText: menuText, parseAssign: parseAssign, pickNum: pickNum };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcLeadsAdm = API;
})(this);
