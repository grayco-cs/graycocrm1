// netlify/functions/autoideas.js — patch AUTOIDEAS: the one setting of the PM's "📋 My day" card (owner 12/4).
//   GET  ?cfg=1                     → any signed-in staff: { ok, cfg: { from, to } } — the morning window, hours Central (default 6–9)
//   POST { op:'cfg', from, to }     → admins only (by role, _lib/staff-role.js): saves gc_kv "gc_autoideas_cfg"
// The card itself, the cash forecast and the photo nudge are worked out in the page from the CRM's own data (_lib/autoideas.js);
// nothing here sends anything to anyone. Amounts never pass through here.
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const AI = require('./_lib/autoideas.js');
const KEY = 'gc_autoideas_cfg';
function s(v){ return v == null ? '' : String(v).trim(); }
function core(){ return require('./portal.js')._core; }
function J(code, headers, body){ return { statusCode: code, headers: headers, body: JSON.stringify(body) }; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const _D = {
  auth: function(event){ return core().gcStaffAuth(event); },
  get: async function(){
    const C = core(), r = await fetch(C.sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + KEY, { headers: C.H() });
    if (!r || !r.ok) throw new Error('read ' + (r && r.status));
    const rows = await r.json(); return rows && rows[0] ? rows[0].value : null;
  },
  put: async function(v){
    const C = core(), r = await fetch(C.sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: C.H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KEY, value: v, updated_at: new Date().toISOString() }) });
    if (!r || !r.ok) throw new Error('write ' + (r && r.status));
  }
};
exports._D = _D;
exports.handler = async function(event){
  event = event || {};
  const C = core();
  const headers = Object.assign(C.gcCors(event, 'GET, POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  const who = await _D.auth(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, headers, { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' });
  try {
    if (event.httpMethod === 'GET') {
      const v = obj(await _D.get().catch(function(){ return null; }));
      return J(200, headers, { ok: true, cfg: Object.assign(AI.windowOf(v), { by: s(v.by), at: s(v.at) }) });
    }
    if (event.httpMethod !== 'POST') return J(405, headers, { ok: false, error: 'Method not allowed' });
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, headers, { ok: false, error: 'Bad request' }); }
    if (s(b.op) !== 'cfg') return J(400, headers, { ok: false, error: 'Unknown request' });
    if (!require('./_lib/staff-role.js').isAdmin(who)) return J(403, headers, { ok: false, error: 'Only an admin changes the My day hours.' });
    const f = parseInt(b.from, 10), t = parseInt(b.to, 10);
    if (!(f >= 0 && f <= 23 && t >= 1 && t <= 24 && t > f)) return J(400, headers, { ok: false, error: 'Pick a start hour before the end hour.' });
    const v = { from: f, to: t, by: s(who.email), at: new Date().toISOString() };
    await _D.put(v);
    return J(200, headers, { ok: true, cfg: v });
  } catch (e) {
    return J(502, headers, { ok: false, error: 'Could not save it just now — try again.' });
  }
};
