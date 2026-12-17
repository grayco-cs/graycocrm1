/* LEADNAME-CORE-BEGIN */
/* ============================================================================
   leadname.js: WHAT A NEW LEAD / JOB IS CALLED (patch LEADNAME, owner 12/17)

   Owner (12/17), on the GrayCo Photos "Jump Back In" cards ("Free estimate — Google LSA c…", "Commercial bid inquiry — All …"):
   "Don't put these in our system as free estimate. Put them in as name or address. And commercial bid inquiry, I guess from the
   website: don't name it that, name it the same way and just make the project check commercial. Google LSA calls are usually
   residential by default."

   THE RULE (every robot that makes a lead / job: the website forms, Google LSA calls / messages, phone / voicemail, CompanyCam …):
     1. the company (a commercial inquiry) or the person's name; no name → the job address (street, city); neither →
        "New caller · M/D h:mm AM" (Central). Never a phone number (it is on every screen), never a "Free estimate —" /
        "Commercial bid inquiry —" label: where it came from stays in source / origin / websiteForm.
     2. A robot name is remembered (titleAuto on a Lead Inbox item, nameAuto on a CRM lead). When the name or the address arrives
        later (the LSA caller's details) the lead is renamed — only while it still carries the robot's name and no person renamed
        it (a person's edit stamp _fe.name / nameManual, or a name that is no longer the robot's).
     3. tidy(): an old "Free estimate — …" / "Commercial bid inquiry — …" name → the same name without the label (the admin's
        🧹 Tidy lead names button previews it; commercial ones get the commercial flag).
   Pure, no I/O. The server requires it; the CRM page carries the same file word for word (tools/patch_LEADNAME.py).
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function digits(v){ return s(v).replace(/\D/g, ''); }
var LABELS = /^\s*(free estimate( request)?|commercial bid inquiry|instant roof price|storm \/ insurance damage|maintenance plan|problem report)\s*[—–-]+\s*/i;
var COMMERCIAL_LABEL = /^\s*commercial bid inquiry\s*[—–-]+\s*/i;
var ROBOT = /^(google lsa caller|google caller|new caller\b|unknown caller|caller\b)/i;
/* a phone number (or mostly one) is never a name */
function phoneLike(v){ v = s(v); var d = digits(v); return d.length >= 7 && d.length / Math.max(1, v.replace(/\s/g, '').length) > 0.5; }
function realName(v){ v = s(v); if (!v || phoneLike(v) || ROBOT.test(v) || /@/.test(v)) return ''; return v.replace(/\s+/g, ' ').slice(0, 120); }
function ct(ms){
  var d = new Date(ms); if (isNaN(d)) d = new Date();
  try {
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d).forEach(function(x){ p[x.type] = x.value; });
    return p.month + '/' + p.day + ' ' + p.hour + ':' + p.minute + ' ' + s(p.dayPeriod).toUpperCase();
  } catch (e) { return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ((d.getHours() % 12) || 12) + ':' + ('0' + d.getMinutes()).slice(-2) + ' ' + (d.getHours() < 12 ? 'AM' : 'PM'); }
}
function fallback(at){ var t = typeof at === 'number' ? at : Date.parse(s(at)); return 'New caller · ' + ct(isFinite(t) ? t : Date.now()); }
/* the street (first part of the address), else the city — never a ZIP alone */
function place(o){ var a = s(o && o.address).split(',')[0].trim(); if (a && !phoneLike(a)) return a + (s(o.city) && a.toLowerCase().indexOf(s(o.city).toLowerCase()) < 0 ? ', ' + s(o.city) : ''); return s(o && o.city); }
/* o: { name, company, commercial, address, city, at } → the name to store */
function nameFor(o){
  o = o || {};
  var who = (o.commercial && realName(o.company)) || realName(o.name) || realName(o.company);
  return (who || place(o) || fallback(o.at)).slice(0, 200);
}
/* a name the robot gave and nobody has improved: the "New caller · …" fallback, an old "Google LSA caller …", a phone number */
function isFallback(v){ v = s(v); return !v || ROBOT.test(v) || phoneLike(v) || /^new caller · /i.test(v); }
/* may a robot rename this record now? rec.<field> must still be the robot's own name (auto) and no person stamp on it */
function mayRename(rec, field, autoField){
  if (!rec) return false; var cur = s(rec[field]), fe = rec._fe && rec._fe[field];
  if (rec.nameManual === true || rec.titleManual === true) return false;
  if (fe && typeof fe === 'object' && s(fe.by) && !/^(auto|robot|server|lead inbox)/i.test(s(fe.by))) return false;
  if (s(rec[autoField])) return cur === s(rec[autoField]) && isFallback(cur);
  return isFallback(cur);
}
/* an old labelled name → { name, commercial } (null when there is nothing to tidy); at = when the lead came in (for "New caller · …") */
function tidy(v, at){
  v = s(v); if (!LABELS.test(v)) return null;
  var rest = v.replace(LABELS, '').trim(), com = COMMERCIAL_LABEL.test(v);
  var parts = rest.split(/\s+[—–]\s+/).map(s).filter(Boolean).filter(function(x){ return !phoneLike(x) && !ROBOT.test(x); });
  return { name: (parts.join(' — ') || fallback(at)).slice(0, 200), commercial: com };
}
var API = { nameFor: nameFor, fallback: fallback, isFallback: isFallback, mayRename: mayRename, tidy: tidy, realName: realName, phoneLike: phoneLike, place: place, LABELS: LABELS };
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
else if (root) root.GCLeadName = API;
})(typeof window !== 'undefined' ? window : this);
/* LEADNAME-CORE-END */
