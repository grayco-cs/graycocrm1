/* inspos.js — is this person an Insurance PM (or the Senior one)? By position, never by name (owner 12/24: few reminders, one 7 AM list in the app, no texts).
     isInsurance(email, { users, staff })   the position given in Admin counts first; without one the profile, then the role's words in the people list */
'use strict';
const PR = require('./pickroles.js');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [];
const POS = /^(senior_)?insurance_pm$/;
function isInsurance(email, pp){
  const e = low(email); if (!e) return false;
  const st = arr(pp && pp.staff).find(r => r && low(r.email) === e && r.active !== false), u = arr(pp && pp.users).find(x => x && low(x.email) === e);
  if (st && s(st.position_id)) return POS.test(s(st.position_id));
  return !!(st && low(st.profile) === 'insurance') || !!u && (POS.test(s(u.position)) || PR.insPm(u.role));
}
module.exports = { isInsurance };
