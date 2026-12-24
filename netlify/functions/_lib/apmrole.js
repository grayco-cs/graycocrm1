/* _lib/apmrole.js — patch APMROLE (owner 12/10: "Assistant project manager isn't a role yet, make it.")
   The Assistant Project Manager (short: APM) is a role of its own in every role picker. For access, the pick-lists and the
   alerts the APM is the union of the Project Manager and the Superintendent: they can own jobs (the PM pick-list), they are
   in the Super / APM pick-list, and they count as the super for the daily log and the daily safety check (owner: "APMs are
   also supers"). Never owner / admin / payroll / accounting — those stay with gc_staff role + payroll, untouched here.
   Gated by role, never by a person's name. The names "APM", "Assistant PM", "Assistant P.M." and "Assistant Project Manager"
   (any case or spacing) are the same role. */
'use strict';
const LABEL = 'Assistant Project Manager', SHORT = 'APM';
const APM_RE = /(^|[^a-z])apm([^a-z]|$)|\bass(?:istant|ist|t)\b\.?\s*(p\.?\s*m\.?([^a-z]|$)|project\s*manager)|(project\s*manager|(^|[^a-z])pm)[\s,(\/-]*ass(istant|ist|t)\b/i;
function s(v){ return v == null ? '' : String(v).trim(); }
/* is this role text an APM's? (a role, a title, a gc_staff profile 'apm', or several joined) */
function isApmRole(r){ return APM_RE.test(s(r)); }
/* the role's name as the pickers write it now ("APM" / "Assistant PM" → "Assistant Project Manager"); any other role unchanged */
function normRole(r){ return isApmRole(r) ? LABEL : s(r); }
/* the text a PM / superintendent role gate tests: an APM's reads as both, so a gate that lists the PM or the super lets them in.
   Only for gates that already list the PM or the super — never for an admin / payroll / accounting gate. */
function gateText(r){ const t = s(r); return isApmRole(t) ? t + ' | project manager | superintendent' : t; }
module.exports = { LABEL, SHORT, APM_RE, isApmRole, normRole, gateText };
