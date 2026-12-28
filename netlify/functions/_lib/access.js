// netlify/functions/_lib/access.js — patch POSACCESS (Phase 1 of docs/POSITIONS-PLAN.md): ONE server helper for
// "who is this and what may they do", in capabilities (docs/positions-catalog.json).
//
// Phase 1 = ZERO behavior change: no function calls this yet (Phase 2 replaces the 43 copies of gcStaffAuth with it, after
// the Owner / Executive work lands). The capabilities are DERIVED from today's fields by _lib/positions-core.js — the same
// file the CRM page runs — so a person's caps equal their built-in preset and agree with _lib/staff-role.js (admin),
// _lib/office-access.js (the office) and _lib/mm.js (the Marketing Manager). Data decides, never a name.
//
//   const A = require('./_lib/access.js');
//   const who = await A.staff(event, { allowRestricted, seats })
//        → { ok, statusCode?, error?, email, name, role, userId, office, marketing, tier, preset, caps: [..], scope, slots, position }
//          (the same { ok, statusCode, error, email, role, name, userId } shape as gcStaffAuth, plus the position)
//   A.can(who, 'payroll.prepare')              → true / false
//   A.deny(who, cap, headers)                  → a 403 response for a refused capability
//   A.inputOf(row, users, email, ctx)          → the positions-core input (pure; tests)
//   A.fromRow(row, users, email, ctx)          → derive(inputOf(…)) (pure; tests)
'use strict';
const CORE = require('./positions-core.js');
const SB_DEFAULT = 'https://ieeonhpfahmwwecizdut.supabase.co';
const ANON_DEFAULT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';   /* the public anon key (the same default as gcStaffAuth) */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function parse(v){ if (typeof v === 'string' && /^\s*[\[{"]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
function sbUrl(){ return (process.env.SUPABASE_URL || SB_DEFAULT).replace(/\/$/, ''); }
function svc(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(){ const k = svc(); return { apikey: k, Authorization: 'Bearer ' + k }; }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function envList(n){ return s(process.env[n]).split(',').map(low).filter(Boolean); }

/* the people-list record of this person (role / payType / title live there) */
function personOf(users, email){ const e = low(email); return e ? arr(users).find(u => u && low(u.email) === e) || null : null; }

/* ctx: { office (bool, when already known), seniorSetting (gc_senior_pm), team (gc_team_settings), extraAdminEmails } */
function inputOf(row, users, email, ctx){
  ctx = ctx || {}; row = row || {};
  const e = low(email || row.email), u = personOf(users, e) || {};
  const seats = {};
  try { const P = require('./people.js'); const sp = ctx.seniorSetting != null ? P.seniorPm(users, ctx.seniorSetting) : null; seats.seniorPm = !!(sp && low(sp.email) === e); } catch (x) {}
  try { const LR = require('./lead-roles.js'); if (ctx.team != null) { const hi = LR.holder('insurance', ctx.team, users), hr = LR.holder('roofing', ctx.team, users); seats.insurancePm = !!(hi && hi.email === e); seats.roofingMgr = !!(hr && hr.email === e); } } catch (x) {}
  if (ctx.seniorEstimatorEmail) seats.seniorEstimator = low(ctx.seniorEstimatorEmail) === e;
  let team = parse(ctx.team); if (!team || typeof team !== 'object') team = {};
  let office = ctx.office;
  if (office !== true && office !== false) { try { office = require('./office-access.js').isOfficeRow(row, users, e); } catch (x) { office = false; } }
  return {
    ok: true, active: row.active !== false, role: s(row.role || 'staff'), profile: low(row.profile), payroll: row.payroll === true, mkt_active: row.mkt_active === true,
    office: office === true, email: e, peopleRole: s(u.role), payType: s(u.payType), title: s(u.title || u.jobTitle),
    ownerEmails: envList('OWNER_EMAILS'), extraAdminEmails: arr(ctx.extraAdminEmails), seats: seats, apmCanApprove: team.apmCanApprove === true
  };
}
function fromRow(row, users, email, ctx){ return CORE.derive(inputOf(row, users, email, ctx)); }

async function getJson(path){
  const r = await fetch(sbUrl() + path, { headers: H() });
  if (!r.ok) throw new Error('read ' + r.status);
  return r.json();
}
async function kvValue(key){ try { const rows = await getJson('/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key)); return parse(rows && rows[0] ? rows[0].value : null); } catch (e) { return null; } }

async function staff(event, opts){
  opts = opts || {};
  const m = /^Bearer\s+(\S+)$/i.exec(hdr(event, 'authorization'));
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  let user = null;
  try {
    const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_ANON_KEY || ANON_DEFAULT, Authorization: 'Bearer ' + m[1] } });
    if (r.ok) user = await r.json();
  } catch (e) { return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' }; }
  const email = low(user && user.email);
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  let row = null, listed = false;
  if (svc()) { try { const rows = await getJson('/rest/v1/gc_staff?select=*&email=eq.' + encodeURIComponent(email)); listed = true; row = arr(rows)[0] || null; } catch (e) {} }
  if (!listed && svc()) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD */
  if (!listed && envList('STAFF_EMAILS').indexOf(email) > -1) row = { email, role: 'staff', active: true };   /* the same fallback as gcStaffAuth */
  if (!row) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  const users = arr(parse(await kvValue('users')));
  const ctx = { extraAdminEmails: opts.extraAdminEmails };
  if (opts.seats) { ctx.seniorSetting = await kvValue('gc_senior_pm'); ctx.team = await kvValue('gc_team_settings'); }
  const d = fromRow(row, users, email, ctx);
  if (!d.ok) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  if (d.audience === 'restricted' && !opts.allowRestricted) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return {
    ok: true, email, name: s(row.name), userId: s(user.id),
    role: d.audience === 'restricted' ? 'marketing' : low(row.role || 'staff'), marketing: d.audience === 'restricted',
    office: d.caps.indexOf('legacy.fullaccess') > -1 && d.caps.indexOf('legacy.admin') < 0,
    admin: d.caps.indexOf('legacy.admin') > -1,
    tier: d.tier, preset: d.preset, caps: d.caps, scope: d.scope, slots: d.slots, position: d
  };
}
function can(who, cap){ return !!(who && who.ok && Array.isArray(who.caps) && who.caps.indexOf(cap) > -1); }
function deny(who, cap, headers){
  return { statusCode: 403, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
    body: JSON.stringify({ ok: false, error: 'Your position does not include this (' + cap + ').', cap }) };
}

module.exports = { staff, can, deny, inputOf, fromRow, personOf, CORE };
