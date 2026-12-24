// netlify/functions/coi-request.js — patch COIREQ: 🛡 Request a COI from our insurance agent (_lib/coireq.js).
// Signed-in GrayCo staff only (CRM sign-in + the gc_staff list, checked on every call). What each may do goes by ROLE, never a name:
//   POST { op:'state' }                         → admin / office / estimator / PM: { cfg { agentEmail, agentName }, requests[], unmatched[], level, canSet }
//   POST { op:'cfg', agentEmail, agentName }     → admins only: ⚙ Admin settings → 🛡 Insurance → "Our insurance agent e-mail"
//   POST { op:'send', id, rec, holder, project, wording, neededBy, sendTo, subject, text, attachments? }
//                                               → admin / office / estimator / PM: the draft a person edited and approved goes to the
//                                                 agent (To = the setting, never the page). Nothing is sent any other way.
//   POST { op:'mark', id, what: received|open|archive|unarchive|filed|file, ref?, name? } → the same roles
//   POST { op:'pick', mid, id? | pid?, jobName?, holder? } → admin / office: an agent e-mail the CRM could not place
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const Q = require('./_lib/coireq.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function core(){ return require('./portal.js')._core; }
function J(code, headers, body){ return { statusCode: code, headers: headers, body: JSON.stringify(body) }; }
const PM_RE = /estimat|project manager|\bp\.?m\b|\bapm\b|superintendent/i;
const _A = {
  auth: function(event){ return core().gcStaffAuth(event); },
  level: async function(who){
    if (require('./_lib/staff-role.js').isAdmin(who)) return 'admin';
    let data = {}; try { data = await core().crmData(false); } catch (e) {}
    if (await require('./gc-portal.js')._isOffice(who, data)) return 'office';
    const u = (Array.isArray(data && data.users) ? data.users : []).find(function(x){ return x && low(x.email) === low(who.email) && x.active !== false; });
    if (PM_RE.test(s(who.role)) || (u && PM_RE.test(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title)))) return 'pm';
    return 'staff';
  }
};
exports._A = _A;
exports.handler = async function(event){
  event = event || {};
  const C = core();
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return J(405, headers, { ok: false, error: 'Method not allowed' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, headers, { ok: false, error: 'Bad request' }); }
  const who = await _A.auth(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, headers, { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' });
  const op = s(b.op);
  try {
    const lvl = await _A.level(who), crew = lvl !== 'staff', company = lvl === 'admin' || lvl === 'office';
    if (!crew) return J(403, headers, { ok: false, error: 'COI requests are for admins, the office, estimators and project managers.' });
    if (op === 'state') {
      const all = await Q.list();
      return J(200, headers, { ok: true, level: lvl, canSet: lvl === 'admin', canPick: company, cfg: await Q.cfg(), requests: all.map(Q.pub), unmatched: company ? (await Q.unmatched()).filter(function(x){ return !x.done; }) : [], today: Q.today() });
    }
    if (op === 'cfg') {
      if (lvl !== 'admin') return J(403, headers, { ok: false, error: 'Only an admin changes our insurance agent’s e-mail.' });
      const r = await Q.cfgSet(b, who); return J(r.ok ? 200 : 400, headers, r);
    }
    if (op === 'send') { const r = await Q.send(b, who); return J(r.ok ? 200 : (r.code || 400), headers, r); }
    if (op === 'mark') { const r = await Q.mark(b, who); return J(r.ok ? 200 : (r.code || 400), headers, r); }
    if (op === 'pick') {
      if (!company) return J(403, headers, { ok: false, error: 'An admin or the office places the agent’s e-mail.' });
      const r = await Q.pick(b, who); return J(r.ok ? 200 : (r.code || 400), headers, r);
    }
    return J(400, headers, { ok: false, error: 'Unknown request.' });
  } catch (e) {
    try { console.log('[coi-request] ' + op + ' failed: ' + s(e && e.message).slice(0, 160)); } catch (x) {}
    return J(503, headers, { ok: false, error: 'The COI requests could not be reached just now — try again.' });
  }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
