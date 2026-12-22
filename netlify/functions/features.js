'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
/* netlify/functions/features.js — patch FEATURES: ⚙ Admin → 🧩 Plan & modules (the feature switches; module list /features-core.js).
   POST { action: 'get' }                                        → { ok, plan (null = no record = everything on), table, modules, tiers,
                                                                    canEdit } — any signed-in staff (the CRM hides what is off)
   POST { action: 'set', tier?, default_on?, modules?: { id: true | false | null } }
                                                                 → the new plan; OWNERS only (the admin rule, _lib/staff-role.js:
                                                                    an owner counts as an admin — by role, never a name)
   No billing, nothing is sent to anyone. Until docs/features.sql is run: get answers table:false + plan:null (everything on) and set
   answers "Run docs/features.sql first". */
const FL = require('./_lib/features.js');
const F = FL.F;
function core(){ return require('./portal.js')._core; }
function s(v){ return v == null ? '' : String(v).trim(); }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function lean(){ return F.MODULES.map(function(m){ return { id: m.id, name: m.name, desc: m.desc, tier: m.tier, core: !!m.core, addon: !!m.addon, tabs: m.tabs, jobTabs: m.jobTabs, server: m.server, entry: m.entry }; }); }
function out(plan, canEdit){
  return { ok: true, plan: plan, table: FL.tableState(), canEdit: !!canEdit, tiers: F.TIERS, modules: lean(),
    on: F.MODULES.filter(function(m){ return F.isOn(plan, m.id); }).map(function(m){ return m.id; }), summary: F.summary(plan) };
}

exports.handler = async function(event){
  event = event || {};
  const C = core();
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 8000) return reply(413, headers, { ok: false, error: 'Too big' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const action = s(body.action);
  if (action !== 'get' && action !== 'set') return reply(400, headers, { ok: false, error: 'Unknown action' });
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return reply(who.statusCode || 401, headers, { ok: false, error: who.error || 'Sign in to the GrayCo CRM first.' });
  const owner = require('./_lib/staff-role.js').isAdmin(who);
  if (action === 'get') return reply(200, headers, out(await FL.load(true), owner));
  if (!owner) return reply(403, headers, { ok: false, error: 'Only an Owner changes the plan & modules. Everyone else can look.' });
  const change = {};
  if (body.tier != null) { if (!F.RANK[s(body.tier).toLowerCase()]) return reply(400, headers, { ok: false, error: 'Unknown tier' }); change.tier = s(body.tier).toLowerCase(); }
  if (typeof body.default_on === 'boolean') change.default_on = body.default_on;
  if (body.modules && typeof body.modules === 'object' && !Array.isArray(body.modules)) {
    change.modules = {};
    for (const k of Object.keys(body.modules)) {
      const m = F.mod(k), v = body.modules[k];
      if (!m) return reply(400, headers, { ok: false, error: 'Unknown module ' + s(k).slice(0, 40) });
      if (m.core) return reply(400, headers, { ok: false, error: 'The core CRM cannot be switched off.' });
      if (v !== true && v !== false && v !== null) return reply(400, headers, { ok: false, error: 'Bad switch' });
      change.modules[k] = v;
    }
  }
  if (!Object.keys(change).length) return reply(400, headers, { ok: false, error: 'Nothing to change' });
  try { return reply(200, headers, out(await FL.save(change, who.name || who.email), true)); }
  catch (e) {
    if (e && e.code === 'NOTABLE') return reply(409, headers, { ok: false, needSql: true, error: 'Run docs/features.sql first — until then every module is on.' });
    return reply(502, headers, { ok: false, error: 'Not saved. Try again.' });
  }
};
