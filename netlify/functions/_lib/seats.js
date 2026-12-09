/* ============================================================================
   GrayCo — SEATS WITH MANY PEOPLE (patch POSTEAM, Phase 5 of docs/POSITIONS-PLAN.md).   netlify/functions/_lib/seats.js

   Owner (12/9): "we need more PMs, estimators etc … make sure my CRM has room for us to grow."
   Where the CRM picks ONE person by itself for a new lead (bid-inbox.js routeLead), it now works with any number of people
   in the position, never a hard-coded person:
     · bid (commercial bids / bid invitations — only ever an estimator, never a PM; owner 12/8):
         the Senior Estimator seat (estimator.js: the Leads ⚙ pick, or the one estimator) as today; several estimators and no
         seat (today: nobody — "Pick a Senior Estimator") → the LEAST-BUSY estimator. Mode 'spread' (⚙ Admin → 🧩 Team &
         positions → Routing, Owners) → always the least-busy estimator.
     · insurance / roofing (the Senior Insurance PM / Senior Roofing PM seats, lead-roles.js): the seat as today; no seat →
         nobody (an Owner / the office assigns, as today), unless an Owner sets 'spread' → the least-busy holder of the
         position (Insurance Restoration Manager / PM; Roofing Manager).
   Least busy = the fewest leads of that kind given to them in the last 30 days (the Lead Inbox), ties by e-mail (stable).
   Pure except pick(), which reads the positions store for the mode and the holders.
   ========================================================================== */
'use strict';
const T = require('./positions-team.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
const DAY = 864e5;

/* { email → count } of items given to people in the last `days` (field: 'estimator' | 'pm') */
function loadOf(items, field, now, days){
  const out = {}, since = (now || Date.now()) - (days || 30) * DAY;
  arr(items).forEach(x => {
    const e = low(x[field + 'Email']); if (!e) return;
    const at = Date.parse(s(x.assignedAt || x.autoAssignedAt || x.createdAt || x.at)); if (isFinite(at) && at < since) return;
    out[e] = (out[e] || 0) + 1;
  });
  return out;
}
/* bid: est = estimator.js resolve() answer · items = the Lead Inbox · mode = 'seat' | 'spread' */
function bidPick(est, items, mode, now){
  est = est || {};
  const cands = arr(est.candidates).filter(c => low(c.email));
  if (est.email && (mode !== 'spread' || cands.length < 2)) return { name: est.name, email: low(est.email), label: 'Senior Estimator', how: 'seat' };
  if (!cands.length) return null;
  const p = T.pickLeast(cands, loadOf(items, 'estimator', now));
  return p ? { name: s(p.name) || low(p.email), email: low(p.email), label: 'Estimator (least busy)', how: 'least-busy' } : null;
}
/* insurance / roofing: seat = lead-roles holder() answer · holders = [{ email, name }] of the position · mode */
function rolePick(kind, seat, holders, items, mode, now){
  if (seat && seat.email) return Object.assign({}, seat, { how: 'seat' });
  if (mode !== 'spread' || kind === 'roofing') return null;   /* owner rule: roofing is suggested to an Owner, never auto-spread */
  const p = T.pickLeast(arr(holders), loadOf(items, 'pm', now));
  return p ? { name: s(p.name) || low(p.email), email: low(p.email), label: (T.ROUTING[kind] ? T.ROUTING[kind].seat.replace(/^Senior /, '') : 'PM') + ' (least busy)', how: 'least-busy' } : null;
}
/* the mode and the holders, from the positions store (built-ins until docs/positions.sql) */
async function ctx(kind){
  const PS = require('./positions-store.js');
  let st = null, pp = null; try { st = await PS.load(); } catch (e) { st = { cfg: {}, routing: PS.cleanRouting({}) }; }
  const mode = (st.routing && st.routing[kind]) || T.MODE_DEFAULT[kind] || 'seat';
  let holders = [];
  if (mode === 'spread' && T.ROUTING[kind]) { try { pp = await PS._D.people(); holders = PS.holders(T.ROUTING[kind].positions, st, pp); } catch (e) { holders = []; } }
  return { mode, holders };
}
module.exports = { loadOf, bidPick, rolePick, ctx };
