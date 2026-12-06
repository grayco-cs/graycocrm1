// netlify/functions/bigplans.js — patch BIGPLANS: the CRM's door to big plan sets, the closed-job archive, lost jobs and "model built →
// Google Drive" (the work is in _lib/bigplans.js; the rules in /bigplans-core.js). Signed-in GrayCo staff only; archive / move / un-keep:
// admins and the office (_lib/staff-role.js isOfficeOrAdmin — roles, never names). Keys come only from Netlify's environment.
//   POST { action: 'list', pid }                          → the job's plan sets, archives, history, who may do what
//   POST { action: 'register', pid, id, name, size, type, path, md5 }   (after the browser's resumable upload to bucket crm-plans)
//   POST { action: 'sign', id [, download] }               → a 6-hour signed address (PlanBuilder streams it with range requests)
//   POST { action: 'pb-used', id } · { action: 'keep', id, keep } · { action: 'lost-sync', pid }
//   POST { action: 'archive-start', pid, files, name [, where:'download'] } → Google Drive upload address (or download mode)
//   POST { action: 'archive-built', archiveId, md5, size } · { action: 'archive-verify', archiveId, md5, size [, driveFileId] }
//   POST { action: 'move', id [, where:'download'] } · { action: 'move-verify', id, md5, size } · { action: 'settings', autoMoveDays }
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/bigplans.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
function originOf(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, ''); return ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0]; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who.ok) return { statusCode: who.code || 401, headers, body: JSON.stringify({ ok: false, error: who.error || 'Sign in to the CRM.' }) };
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !exports._deps) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  try {
    const out = await L.act(exports._deps || L.realDeps(), who, body, originOf(event));
    return { statusCode: out.code || 200, headers, body: JSON.stringify(out) };
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: s(e && e.message || e).slice(0, 200) }) }; }
};
