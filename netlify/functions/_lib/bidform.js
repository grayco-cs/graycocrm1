/* ============================================================================
   GrayCo — BID FORMS ARE STAFF ONLY (patch BIDFORM, owner 12/8).   netlify/functions/_lib/bidform.js
   The rule lives in /bidform-vis.js (the CRM page loads the same file). This adds the server-only parts:
     who(w)            → { admin, exec, office, estimator } from a staff check (bid-hub whoIs / the bid site's staff row + CRM people list)
     subFile(item, k)  → true when a sub may get this file (never a staff-only one)
     scrubHtml(html, names) → an already-written e-mail without the names of staff-only files
   ========================================================================== */
'use strict';
const V = require('../../../bidform-vis.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
/* by role, never a name: Owners (admin), executives, the office, estimators — from the staff row and the CRM people list's role / title */
function rolesOf(staffRole, people){
  const t = low(staffRole) + ' ' + low(people && people.role) + ' ' + low(people && people.profile) + ' ' + low(people && people.title) + ' ' + low(people && people.payType);
  const r = { admin: /\b(admin|administrator|owner)\b/.test(t) && !/office admin/.test(t), exec: /\b(exec|executive|president|vp|vice president|ceo|coo|cfo)\b/.test(t),
    office: /\boffice\b/.test(t), estimator: /estimat/.test(t) };
  /* the CRM's own position rule (_lib/myscope.js → positions-core): an Estimator seat counts; a PM / field seat is "my jobs only" */
  try { const p = require('./myscope.js').person(people || {}, { email: s(people && people.email), role: s(staffRole) }, (process.env.OWNER_EMAILS || '').split(','));
    if (p && p.family === 'estimator') r.estimator = true;
    if (p && (p.family === 'pm' || p.family === 'field') && !r.admin) { r.estimator = false; r.office = false; r.exec = false; } } catch (e) {}
  return r;
}
function subFile(item, kind){ return !V.staffOnly(item, kind); }
function escH(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function scrubHtml(html, names){
  let h = s(html);
  arr(names).map(s).filter(Boolean).forEach(n => { [escH(n), n].forEach(x => { if (!x) return; h = h.split(', ' + x).join('').split(x + ', ').join('').split(x).join(''); }); });
  return h.replace(/(Files on the bid site: |Archivos en el sitio de licitaciones: )(<\/|$)/g, '$2');
}
/* every file a sub could reach on a bid job, with where it is — the "Portal check" and the direct-link lookup use it */
function filesOf(job, planItems){
  const out = [], meta = {}; arr(job && job.plans).forEach(m => { if (m && s(m.name)) meta[s(m.name)] = m; });
  arr(planItems).forEach(f => { if (!f) return; const m = meta[s(f.name)] || {}; out.push({ where: 'plans', kind: 'plan', f: Object.assign({}, f, { category: s(f.category) || s(m.category), vis: s(f.vis) || s(m.vis) }) }); });
  arr(job && job.specDocs).forEach(f => f && out.push({ where: 'specs', kind: 'spec', f }));
  arr(job && job.scopeDocs).forEach(f => f && out.push({ where: 'scope', kind: 'scope', f }));
  arr(job && job.tradeScopes).forEach(ts => arr(ts && ts.files).forEach(f => f && out.push({ where: 'scope · ' + s(ts.trade), kind: 'scope', f })));
  arr(job && job.addenda).forEach(a => a && a.publishedAt && arr(a.files).forEach(f => f && out.push({ where: 'addendum #' + s(a.num), kind: 'addendum', f })));
  arr(job && job.plansLinks).forEach(l => l && out.push({ where: 'link', kind: 'link', f: Object.assign({ name: s(l.label) || s(l.url) }, l) }));
  return out;
}
module.exports = Object.assign({}, V, { rolesOf, subFile, scrubHtml, filesOf });
