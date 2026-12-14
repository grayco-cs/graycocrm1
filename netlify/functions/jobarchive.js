// netlify/functions/jobarchive.js — patch JOBARCHIVE: the CRM's door to the quarterly archive of finished jobs' files into the company
// Google Drive (the work is in _lib/jobarchive.js; the rules in /jobarchive-core.js; the Drive sign-in in jobarchive-drive.js).
//   POST (signed-in staff) { action: 'list' }            → 💎 → 📦 Archive (Admins / the office)
//        { action: 'job', pid }                           → the job page's archive line
//        { action: 'approve', batch, exclude: [pid] }     → Admin approval (nothing is removed without it)
//        { action: 'now', pid } · { action: 'retry', pid } (Admin) · { action: 'marked', pid }
//        { action: 'restore-list', pid } · { action: 'restore-pull', pid, part } · { action: 'restored', pid, ids }
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/jobarchive.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const D = exports._deps || L.realDeps();
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who.ok) return { statusCode: who.code || 401, headers, body: JSON.stringify({ ok: false, error: who.error || 'Sign in to the CRM.' }) };
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !exports._deps) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  try { const out = await L.act(D, who, body); return { statusCode: out.code || 200, headers, body: JSON.stringify(out) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: s(e && e.message || e).slice(0, 200) }) }; }
};
