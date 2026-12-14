/* netlify/functions/_lib/cardfee.js — patch PORTALREVIEW (owner 12/13, Review 4 decision 5): an optional CARD fee (surcharge) on
   online card payments in the customer portal.

   THE RULE
     · OFF by default. It lives in ⚙ Admin → 💳 Customer payments (gc_pay_options .surcharge = { on, pct, states: ['TN', …] }),
       Owners / admins only (portal-pay.js ?opts=1 checks the role). Nothing changes until the owner turns it on.
     · ONLY where allowed: the owner ticks the states where a card fee is allowed; a job is charged the fee only when its WORK STATE
       (statetax.stateOf — the job's address / saved state; '' when it cannot be told) is one of them. Unknown state → no fee.
     · Card only. Bank (ACH) is ALWAYS free.
     · At most 3% (MAX_PCT, the card networks' cap); the fee is rounded to the cent.
     · The customer sees the fee BEFORE paying (the portal's Pay now → Card button says "Card adds 3% ($12.34) — total $423.45;
       bank account: no fee"), and the payment page shows it as its own line ("Card fee (3%)").
     · The fee is never posted to the invoice: the invoice gets the invoice amount (ledger .amount), the fee is kept beside it
       (ledger .fee) and shown on the receipt.
   No secrets, no network here — pure functions (tests call them directly). */
'use strict';
const MAX_PCT = 3;
const DEFAULT_PCT = 3;
const STATE_RE = /^[A-Z]{2}$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function num(v){ if (v == null || v === '') return NaN; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[%\s]/g, '')); return isFinite(n) ? n : NaN; }
function money(n){ return Math.round((+n || 0) * 100) / 100; }

/* whatever is stored → { on, pct, states } (never trusts the shape; default OFF, 3 %, no states) */
function norm(v){
  v = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  let pct = num(v.pct); if (!isFinite(pct) || pct <= 0) pct = DEFAULT_PCT; if (pct > MAX_PCT) pct = MAX_PCT;
  pct = Math.round(pct * 100) / 100;
  const states = (Array.isArray(v.states) ? v.states : []).map(function(x){ return s(x).toUpperCase(); }).filter(function(x, i, a){ return STATE_RE.test(x) && a.indexOf(x) === i; }).slice(0, 60);
  return { on: v.on === true, pct: pct, states: states };
}
/* an Owner's save: validated (a fee over the cap is refused, never silently cut) */
function clean(v){
  v = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const p = num(v.pct);
  if (v.pct != null && v.pct !== '' && (!isFinite(p) || p <= 0 || p > MAX_PCT)) return { ok: false, error: 'The card fee must be more than 0% and at most ' + MAX_PCT + '%.' };
  const n = norm(v);
  if (n.on && !n.states.length) return { ok: false, error: 'Tick at least one state where a card fee is allowed — or leave the card fee off.' };
  return { ok: true, set: n };
}
function jobState(p){
  try { const r = require('./statetax.js').stateOf(p || {}); return s(r && r.state).toUpperCase(); } catch (e) { return ''; }
}
/* the fee for ONE payment: method 'card' | 'ach', amount = what the invoice gets */
function feeFor(set, p, method, amount){
  const n = norm(set), st = jobState(p), amt = money(amount);
  const out = { applies: false, fee: 0, pct: n.pct, state: st, total: amt, why: '' };
  if (method !== 'card') { out.why = 'bank'; return out; }
  if (!n.on) { out.why = 'off'; return out; }
  if (!st || n.states.indexOf(st) < 0) { out.why = st ? 'state' : 'nostate'; return out; }
  const fee = money(amt * n.pct / 100);
  if (!(fee > 0)) { out.why = 'zero'; return out; }
  out.applies = true; out.fee = fee; out.total = money(amt + fee); out.why = 'on';
  return out;
}
/* what the customer's portal may know (no setting details — only "this job: card adds X %") */
function publicFor(set, p){
  const n = norm(set), st = jobState(p);
  const on = n.on && !!st && n.states.indexOf(st) > -1;
  return on ? { card: { pct: n.pct }, bank: 0 } : null;
}
module.exports = { MAX_PCT, DEFAULT_PCT, norm, clean, feeFor, publicFor, jobState };
