/* netlify/functions/davis-bacon.js — patch DAVIS (owner 12/23): certified payroll in the staff CRM (the work is in _lib/davisbacon.js).
     POST { op: 'state', pid? } · { op: 'packet', id } · { op: 'ok' | 'back', id, v, note } · { op: 'open', pid, subId, week }
     { op: 'send-plan' | 'send-choice', card } · { op: 'pack' | 'pack-sent', pid } (_lib/davissend.js: goes with the pay app / invoice)
     { op: 'holds' } (+ PMs; no pay numbers) · { op: 'release', id, why } (admins)
   Signed-in staff only; the office and admins see and decide (it is workers' pay). Subs use the portal (portal-access p-db). */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const DB = require('./_lib/davisbacon.js');
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
async function isPm(who){ try { return require('./_lib/jobpm.js').pmRole(who, (await DB.D.crm()).users); } catch (e) { return false; } }
exports.handler = async function(event){
  event = event || {}; if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { ok: false, error: 'Bad request.' }); }
  const who = await require('./portal.js')._core.gcStaffAuth(event); if (!who.ok) return J(who.statusCode || 401, { ok: false, error: who.error });
  const admin = require('./_lib/staff-role.js').isAdmin(who); let office = false;
  try { office = !admin && await require('./_lib/office-access.js').officeOrAdmin(who); } catch (e) { office = false; }
  try { const r = await DB.staff(b, who, { admin: admin, office: office, pm: await isPm(who) }); return r ? J(r.status, r.out) : J(400, { ok: false, error: 'Bad request.' }); }
  catch (e) { return J(e && e.statusCode || 500, { ok: false, error: e && e.statusCode ? e.message : 'That did not work just now — try again.' }); }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
