// netlify/functions/comms.js — patch X9: the job's 💬 Communication timeline (staff only).
// Owner 10/21: "E-mail history and chat history so office, PM and anyone else in the company can see what we told them."
//   GET  ?job=<job id>   → every e-mail with the customer / adjuster / sub / GC (the Google routing copies, _lib/comms.js),
//                          the CRM's own e-mails about the job (✉️ sends — gc_email_log; approved e-mails — the approval
//                          queue), text messages, portal posts and what the customer signed in the portal. Newest first.
//   GET  ?job=<id>&all=1 or ?claim=<id> → an insurance claim's whole list with who each line is with (_lib/claimmsgs.js, patch CLAIMMSGS)
//   GET  ?claims=1      → the open claims with messages nobody has answered: how many, since when
//   POST ?move=1        → { id, from, to }: "Which claim is this?" answered
//   GET  ?status=1       → is the routing rule on, the last e-mail filed, how many were kept / thrown away per day
//   POST ?settings=1     → { routingConfirmed: true|false } (admins) — while it is off, the CRM's ✉️ / Gmail buttons BCC
//                          mail@in.grayco-cs.com themselves
// Signed-in GrayCo staff (gc_staff) only. The customer portal and the sub portal never read it.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const CM = require('./_lib/comms.js');
const SET = 'gc_comms_settings';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function L(){ return require('./bid-inbox.js')._lib; }
function T(){ return require('./bid-inbox.js')._test; }
function core(){ return require('./portal.js')._core; }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(function(x){ return x.toLowerCase() === 'origin'; }), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function T0(r){ let v = r && r.gc_integration_settings; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v || {}; }
function text(html){ return s(String(html || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n')).slice(0, 8000); }

async function timeline(pid, d0){   /* patch CLAIMMSGS: d0 = these lists when the caller has them already */
  const own = await CM.read(pid);
  let d = d0 || {}; if (!d0) try { d = await core().kvRead(['gc_email_log', 'gc_approval_queue', 'gc_portal_auto_posts', 'selectionResponses']); } catch (e) {}
  const out = own.slice();
  arr(d.gc_email_log).forEach(function(x){ if (s(x.pid) !== s(pid)) return;
    out.push({ id: 'log_' + s(x.id), kind: 'email', dir: 'out', via: 'crm', at: s(x.at), from: { name: s(x.by), email: s(x.from) }, to: Array.isArray(x.to) ? x.to : s(x.to) ? [s(x.to)] : [] /* patch CLAIMMSGS: to whom, it was always empty */, cc: x.cc || [], subject: s(x.subject), text: s(x.text), held: x.held === true || undefined, files: (x.attachments || []).map(function(n){ return { name: s(n) }; }) }); });
  arr(d.gc_approval_queue).forEach(function(x){ if (s(x.jobId) !== s(pid) || !/^(sent|posted|done)$/.test(s(x.status))) return;
    out.push({ id: 'aq_' + s(x.id), kind: x.channel === 'sms' ? 'text' : (x.channel === 'portal' ? 'portal' : 'email'), dir: 'out', via: 'crm', at: s(x.sentAt || x.updatedAt || x.createdAt), from: { name: 'GrayCo (approved by ' + (arr(x.approvals).map(function(a){ return s(a.by || a.name); }).filter(Boolean).join(', ') || 'the team') + ')', email: '' },
      to: s(x.to) ? [s(x.to)] : [], subject: s(x.subject) || s(x.title), text: s(x.text) || text(x.html), files: (x.attachments || []).map(function(a){ return { name: s(a.name || a.filename || a.kind) }; }) }); });
  arr(d.gc_portal_auto_posts).forEach(function(x){ if (s(x.pid || x.projectId || x.jobId) !== s(pid)) return;
    out.push({ id: 'pp_' + s(x.id), kind: 'portal', dir: 'out', via: 'portal', at: s(x.at || x.postedAt || x.createdAt), from: { name: s(x.by || 'GrayCo'), email: '' }, subject: s(x.title || 'Portal update'), text: s(x.text) || text(x.html) }); });
  const sig = {}; arr(d.selectionResponses).forEach(function(x){ if (s(x.pid) !== s(pid)) return; const k = s(x.sigId || x.id); if (sig[k]) { sig[k].text += '\n' + s(x.title) + ': ' + s(x.label); return; }
    sig[k] = { id: 'sel_' + k, kind: 'portal', dir: 'in', via: 'portal', at: s(x.at), from: { name: s(x.name), email: '' }, subject: x.kind === 'sign' ? 'Signed their selections in the portal' : 'Picked their selections in the portal', text: s(x.title) + ': ' + s(x.label) }; });
  Object.keys(sig).forEach(function(k){ out.push(sig[k]); });
  return out.filter(function(x){ return x && x.id; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {};
  if (event.httpMethod === 'OPTIONS') return J(200, {}, C);
  const who = await T().staffAuth(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return J(500, { ok: false, error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' }, C);
  try {
    if (event.httpMethod === 'GET' && qs.job) {
      const pid = s(qs.job); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return J(400, { ok: false, error: 'Bad job id.' }, C);
      /* patch CLAIMMSGS: an insurance job: everything with the adjuster, the program and the customer in one list, for the people who may work on the
         claim (the rule of claims@). Everybody else: the job's history without the carrier's side. */
      let cl = []; const all = await require('./_lib/kvpieces.js').list('gc_claims'); const old = all.filter(function(c){ return c && c.id && s(c.projectId) === pid; }); cl = old.filter(function(c){ return c.deleted !== true; }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; });
      if (cl.length && qs.all) { const r = await require('./_lib/claimmsgs.js').forStaff(who, cl[0].id, all); if (r) return J(200, Object.assign({ ok: true, job: pid }, r), C); }
      let items = await timeline(pid);
      const M = require('./_lib/claimmsgs.js');   /* an archived claim still keeps its carrier mail to the people who may read it */
      if (old.length && !(await M.allowed(who, cl[0] || old[0]))) { const d = await core().kvRead(['gc_integration_settings', 'customers', 'subs', 'vendors']); d.gc_integration_settings = T0(d); d.projects = await require('./_lib/kvpieces.js').list('projects'); items = M.noCarrier(d, old, pid, items); }
      /* patch MSGONE: an APM / super reads the history from 💬 Messages: no amounts, no priced papers (by role) */
      const NM = require('./_lib/nomoney.js'), U = await core().kvRead(['users']);
      if (NM.noMoney(who, U)) items = NM.thread({ items: items }).items.map(function(x){ return Object.assign({}, x, { subject: NM.scrub(x.subject) }); });
      return J(200, { ok: true, job: pid, items: items }, C);
    }
    /* patch CLAIMMSGS: a claim (also one without a job yet) · how many messages on each claim wait for an answer */
    if (event.httpMethod === 'GET' && qs.claim) {
      const id = s(qs.claim); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(id)) return J(400, { ok: false, error: 'Bad claim id.' }, C);
      const r = await require('./_lib/claimmsgs.js').forStaff(who, id); if (!r) return J(403, { ok: false, notYou: true, error: 'This claim is not one of yours.' }, C);
      return J(200, Object.assign({ ok: true }, r), C);
    }
    if (event.httpMethod === 'GET' && qs.claims) return J(200, { ok: true, claims: await require('./_lib/claimmsgs.js').waiting({ who: who }) }, C);
    /* "Which claim is this?": a person puts an e-mail on the right claim's job */
    if (event.httpMethod === 'POST' && qs.move) {
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const from = s(b.from), to = s(b.to), all = await require('./_lib/kvpieces.js').list('gc_claims'), on = function(pid){ return all.find(function(c){ return c && c.deleted !== true && pid && s(c.projectId) === pid; }); }, a = on(from), z = on(to);
      if (!a || !z) return J(400, { ok: false, error: 'Pick a claim.' }, C);
      const M = require('./_lib/claimmsgs.js'), d = await M.base(all); if (!(await M.may(who, d, a)) || !(await M.may(who, d, z))) return J(403, { ok: false, error: 'This claim is not one of yours.' }, C);
      const r = await CM.place(from, to, s(b.id)); return J(r.ok ? 200 : 404, r.ok ? { ok: true } : { ok: false, error: 'This message is not there any more.' }, C);
    }
    if (event.httpMethod === 'GET' && qs.status) {
      const st = (await L().kvGet(CM.STATUS)) || {}, set = (await L().kvGet(SET)) || {};
      const days = Object.keys(st.days || {}).sort().slice(-14).map(function(k){ return { day: k, kept: st.days[k].m || 0, thrownAway: st.days[k].d || 0 }; });
      return J(200, { ok: true, address: CM.journalAddrs()[0], routingConfirmed: !!set.routingConfirmed, confirmedBy: s(set.by), confirmedAt: s(set.at), lastAt: s(st.lastAt), lastJob: s(st.lastJob), lastHow: s(st.lastHow), kept: st.matched || 0, thrownAway: st.discarded || 0, days: days, admin: !!who.admin }, C);
    }
    if (event.httpMethod === 'POST' && qs.settings) {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can change this.' }, C);   /* patch OFFICEFULL */
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const v = { routingConfirmed: b.routingConfirmed === true, by: who.email, at: new Date().toISOString() };
      await L().kvCas(SET, function(){ return v; });
      return J(200, Object.assign({ ok: true }, v), C);
    }
    return J(400, { ok: false, error: 'Bad request.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'The e-mail history is busy — try again (' + s(e && e.message) + ').' }, C); }
};
exports._timeline = timeline;
