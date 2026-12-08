// netlify/functions/planpick-scheduled.js — patch PLANPICK, the nightly look for new plans / addenda on open plan-room bids
// (netlify.toml: 10:15 and 11:15 UTC — only the run that lands in the 5 AM Central hour acts, CDT or CST: about 5:15 AM every day, owner
// 12/8; anything it tells people goes the CRM's normal way, so texts wait for the quiet hours to end at 7 AM).
// The work is handed to bid-inbox-background (up to 15 minutes, signed with the inbox's own key); without it, a short run here.
// Only leads whose plan room has a GrayCo login (saved in the CRM's 📐 Plan rooms — patch PPLOGIN — else Netlify PLANROOM_<KEY>_USER / _PASS)
// and whose bid date has not passed. New plans / addenda / a refused sign-in are told the CRM's normal way (_lib/ppalert.js).
// First (patch PPLOGIN): GrayCo's signed-in plan rooms' open-for-bid project lists → new bid leads the BuildingConnected way
// (bid-inbox planRoomLeads; the afternoon look is in bid-alerts). PLANPICK_OFF=1 turns it off (PLANPICK_LIST_OFF=1: the lists only).
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const BI = require('./bid-inbox.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function centralHour(ms){ try { return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)) % 24; } catch (e) { return -1; } }
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json' };
  const now = exports._now ? exports._now() : Date.now();
  if (s(process.env.PLANPICK_OFF) === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  if (centralHour(now) !== 5) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: 'not 5 AM Central' }) };
  if (!s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  let out;
  try { out = (await BI._lib.handOffJson({ type: 'planpick.nightly' })) ? { handedOff: true } : await BI._lib.planPickNightly({ budgetMs: 20000 }); } catch (e) { out = { error: s(e && e.message).slice(0, 160) }; }
  try { console.log('[planpick-scheduled]', JSON.stringify(out).slice(0, 300)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, report: out }) };
};
