// netlify/functions/mail-center.js — patch MAILC: the 📧 Email Center (the CRM's Gmail tab), staff only.
// Owner 10/23: "I don't think any of this works, but I'd like this to work for all emails and aliases that I have, so I
// can see all emails in here."
//   GET  ?settings=1       → the company's addresses (aliases / groups, which mailbox receives each, copy to the CRM?)
//                            + whether the Google routing rule (mail@in history) is confirmed
//   POST ?settings=1       → admins: save the addresses
//   GET  ?log=1&addr=&q=   → "📥 All company mail": the e-mails the CRM's receiving domain got (who, to, subject, what
//                            the CRM did — metadata only), newest first. Only mail that reaches the CRM is here.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const MC = require('./_lib/mailcenter.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function env(k){ return s(process.env[k]); }
function L(){ return require('./bid-inbox.js')._lib; }
function T(){ return require('./bid-inbox.js')._test; }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}

/* patch MAILOWN (code check 12/26): the whole company's mail list (who wrote what to which address) is for admins and the office. Anybody
   else gets the mail of the jobs that are his (an Assistant PM works on every job), without amounts when his role sees no money. */
async function ownRows(all, who){
  const NM = require('./_lib/nomoney.js'), JP = require('./_lib/jobpm.js'), users = (await L().kvGet('users')) || [], rows = (Array.isArray(all) ? all : []).filter(x => x && s(x.pid));
  if (!rows.length || NM.switchedOff(who, { users })) return [];
  const me = users.filter(u => u && u.active !== false && low(u.email) === low(who.email))[0], name = low(me && me.name), mine = {};
  (await require('./_lib/kvpieces.js').list('projects')).forEach(p => { if (p && p.deleted !== true && (NM.isApm(me && me.role) || JP.assigned(who, p, users) || (name && [p.pm2, p.superintendent, p.estimator].some(n => low(n) === name)))) mine[s(p.id)] = 1; });
  const nm = NM.noMoney(who, { users });
  return rows.filter(x => mine[s(x.pid)]).map(x => nm ? Object.assign({}, x, { subject: NM.scrub(x.subject) }) : x);
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await T().staffAuth(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  try {
    if (qs.settings && m === 'GET') {
      const set = MC.settings(await L().kvGet(MC.SET_KEY));
      let routing = false; try { const c = (await L().kvGet('gc_comms_settings')) || {}; routing = !!c.routingConfirmed; } catch (e) {}
      return J(200, { ok: true, settings: set, defaults: MC.DEFAULT_ALIASES, routingConfirmed: routing, me: low(who.email), admin: !!who.admin, allLog: !!(who.admin || who.office) }, C);
    }
    if (qs.settings && m === 'POST') {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can change the company addresses.' }, C);   /* patch OFFICEFULL */
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const v = MC.settings(b.settings || b); v.by = low(who.email); v.at = new Date().toISOString();
      await L().kvCas(MC.SET_KEY, () => v);
      return J(200, { ok: true, settings: v }, C);
    }
    if (qs.log && m === 'GET') {
      let all = (await L().kvGet(MC.LOG_KEY)) || [];
      if (!(who.admin || who.office)) all = await ownRows(all, who);   /* patch MAILOWN */
      const rows = MC.query(all, { addr: qs.addr, q: qs.q, limit: qs.limit });
      const counts = {};
      (Array.isArray(all) ? all : []).forEach(x => (x && Array.isArray(x.to) ? x.to : []).forEach(t => { const k = low(t).replace('@in.grayco-cs.com', '@grayco-cs.com'); counts[k] = (counts[k] || 0) + 1; }));
      return J(200, { ok: true, total: Array.isArray(all) ? all.length : 0, rows, counts }, C);
    }
    return J(400, { ok: false, error: 'Bad request.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'The Email Center is busy — try again (' + s(e && e.message) + ').' }, C); }
};
