/* ============================================================================
   GrayCo — ONE EFFECTIVE STAFF PHONE (patch STAFFPHONE).   netlify/functions/_lib/staffphone.js

   Owner 12/10 (⚙ Admin → Employees showed "—" for a Project Manager and an Estimator, and the after-assignment note said "has no
   cell number"): "I've put it in here before and it's in other places."

   A staff member's number can sit in more than one field of their people-list record (gc_kv "users"): `phone` (what ✏️ EDIT and
   My Profile write, and where the 🔔 "📱 Cell for texts" box copies its number), and older / imported fields (cell, mobile,
   cellPhone, smsPhone, notifyPhone, textPhone, workPhone, phoneNumber, profile.phone). Every reader takes the FIRST non-empty
   10-digit number in this order — the 🔔 "📱 Cell for texts" number (gc_sms_alerts, server only) is put in front of it by the
   caller (smsalert.js resolve / cellOf / personView). The page has the same order (index.html, patch STAFFPHONE:
   window._gcStaffPhone).
   ========================================================================== */
'use strict';
const FIELDS = ['phone', 'cell', 'mobile', 'cellPhone', 'smsPhone', 'notifyPhone', 'textPhone', 'workPhone', 'phoneNumber'];
const SUB = ['phone', 'cell', 'mobile'];   /* inside u.profile */
function s(v){ return v == null ? '' : String(v).trim(); }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
/* → { phone: '9015550100', field: 'cell' } | { phone: '', field: '' } */
function pick(u){
  if (!u || typeof u !== 'object') return { phone: '', field: '' };
  for (const f of FIELDS) { const d = d10(u[f]); if (d.length === 10) return { phone: d, field: f }; }
  const p = u.profile && typeof u.profile === 'object' ? u.profile : null;
  if (p) for (const f of SUB) { const d = d10(p[f]); if (d.length === 10) return { phone: d, field: 'profile.' + f }; }
  return { phone: '', field: '' };
}
/* the chosen field's value as it was typed ("901-555-0100") — for pages that show it as entered */
function raw(u){ const r = pick(u); if (!r.field) return ''; return r.field.indexOf('profile.') === 0 ? s(u.profile[r.field.slice(8)]) : s(u[r.field]); }
/* the person's number (10 digits) or '' — the alerts cell first when the caller has it */
function of(u, textsCell){ const c = d10(textsCell); if (c.length === 10) return c; return pick(u).phone; }
module.exports = { FIELDS, pick, of, raw, d10, tidy };
