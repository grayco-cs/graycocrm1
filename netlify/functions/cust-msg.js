// netlify/functions/cust-msg.js — patch CUSTMSG (owner 12/17, item 7): per-job and per-PM switches for the automatic customer messages.
//   GET  ?pid=<job>            → any signed-in staff: { ok, pid, pm: { name, email }, kinds: [ { k, label, group, on, level, say,
//                                company, pmDefault, jobSet } ], canEdit }  (the job's ⚙ Automations panel)
//   GET  ?pm=<email> (or none) → the PM default level ("My jobs' customer messages"; none = me): { ok, email, kinds, canEdit }
//   POST { scope: 'job', pid, kind, value: true | false | null }   → the job's PM / APM, or an admin (null = back to the PM / company default)
//   POST { scope: 'pm', email, kind, value: true | false | null }  → the staff member themself, or an admin for anyone
// By role, never by name. Nothing is sent from here; the senders ask _lib/custmsg.js right before they send.
'use strict';
require('./_lib/pause').install();
const CM = require('./_lib/custmsg.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (s(process.env.SITE_ORIGIN) || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
const NOT_STAFF = /^(sub|subcontractor|vendor|supplier|customer|client|portal|guest)$/;
async function jobOf(pid){
  const core = require('./portal.js')._core, data = await core.crmData(false);
  const p = (Array.isArray(data.projects) ? data.projects : []).find(x => x && s(x.id) === s(pid) && x.deleted !== true) || null;
  return { data, p };
}
exports.handler = async function(event){
  event = event || {};
  const C = cors(event), m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' }, C);
  if (NOT_STAFF.test(low(who.role))) return J(403, { ok: false, error: 'For GrayCo staff.' }, C);
  const me = { email: low(who.email), admin: !!who.admin };
  try {
    if (m === 'GET') {
      const q = event.queryStringParameters || {};
      if (s(q.pid)) {
        const { data, p } = await jobOf(q.pid); if (!p) return J(404, { ok: false, error: 'That job was not found.' }, C);
        const pm = CM.pmFor(data, p);
        const kinds = await CM.decisions({ pid: p.id, pmEmail: pm.email, pmName: pm.name, fresh: true });
        return J(200, { ok: true, pid: s(p.id), job: s(p.name), pm: { name: pm.name, email: pm.email }, kinds, canEdit: CM.CORE.canJob(me, { pmEmail: pm.email, apmEmail: pm.apmEmail }) }, C);
      }
      const email = low(q.pm) || me.email;
      if (email !== me.email && !me.admin) return J(403, { ok: false, error: 'Only an admin sees another person\u2019s defaults.' }, C);
      let name = ''; try { const data = await require('./portal.js')._core.crmData(false); const u = (data.users || []).find(x => x && low(x.email) === email); name = s(u && u.name); } catch (e) {}
      const kinds = await CM.decisions({ pmEmail: email, pmName: name, fresh: true });
      return J(200, { ok: true, email, name, kinds, canEdit: CM.CORE.canPm(me, email), admin: me.admin }, C);
    }
    if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' }, C);
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
    const kind = s(b.kind); if (!CM.CORE.BY[kind]) return J(400, { ok: false, error: 'Unknown message.' }, C);
    const value = b.value === true ? true : b.value === false ? false : null;
    const by = s(who.name) || me.email;
    if (b.scope === 'job') {
      const { data, p } = await jobOf(b.pid); if (!p) return J(404, { ok: false, error: 'That job was not found.' }, C);
      const pm = CM.pmFor(data, p);
      if (!CM.CORE.canJob(me, { pmEmail: pm.email, apmEmail: pm.apmEmail })) return J(403, { ok: false, error: 'Only this job\u2019s PM / APM or an admin can change its customer messages.' }, C);
      const r = await CM.set('job', p.id, kind, value, by); if (!r.ok) return J(503, r, C);
      const kinds = await CM.decisions({ pid: p.id, pmEmail: pm.email, pmName: pm.name, store: r.store });
      return J(200, { ok: true, pid: s(p.id), kinds, canEdit: true }, C);
    }
    if (b.scope === 'pm') {
      const email = low(b.email) || me.email;
      if (!CM.CORE.canPm(me, email)) return J(403, { ok: false, error: 'You can change only your own defaults (an admin can set anyone\u2019s).' }, C);
      const r = await CM.set('pm', email, kind, value, by); if (!r.ok) return J(503, r, C);
      const kinds = await CM.decisions({ pmEmail: email, pmName: s(b.name), store: r.store });
      return J(200, { ok: true, email, kinds, canEdit: true }, C);
    }
    return J(400, { ok: false, error: 'scope must be job or pm.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'Could not reach the list just now — try again.' }, C); }
};
exports.handler = require('./_lib/pubguard.js').wrap('cust-msg', exports.handler, { preset: 'form' });
