// netlify/functions/_lib/apprdone.js — patch APPRDONE (owner 12/10, ✅ Approvals showed 21 cards: "did some of these already").
// One set of rules for the bid-site sign-up cards (🔨 New sub sign-up) and the new-account requests (🔁 New account request):
//   · a card is made only for a sign-up that still waits on GrayCo — never for one that is already done:
//       sign-in turned off (🔐 Sub portal accounts) · archived / merged into another account · another account with the same e-mail
//       already approved · a second waiting sign-up with the same e-mail (one card per e-mail) · a job-invite sign-up whose company is
//       already one of the CRM's own subs (GrayCo invited a sub it already works with);
//   · every decision made anywhere (✅ Approvals, Subs → 🔨 Bid site requests, 🔐 Sub portal accounts, the bid site's own Pending
//     Approvals) is stamped on the profile (bidsDecidedOn / By / At) and answered back in `done`, so every computer closes the card;
//   · a new-account request is done when the old account was already fixed: a temporary password set after the request
//     (🔐 Sub portal accounts quick fix), the request already applied (reacctId), the old account deleted / archived, or a sign-in
//     to the old account after the request. It is CLOSED (status 'closed', kept for good, never purged) — not approved, not denied.
// Pure functions (no I/O): portal-access.js (s-sync / s-signups / s-bids-approve), sub-accounts.js and subreacct.js use them.
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function tms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }

const WHERE = { apx: '✅ Approvals', subs: 'Subs → 🔨 Bid site requests', acct: '🔐 Sub portal accounts', bid: 'the bid site', crm: 'the CRM' };
function whereOf(v){ v = s(v); if (WHERE[v]) return WHERE[v]; return Object.keys(WHERE).map(function(k){ return WHERE[k]; }).indexOf(v) > -1 ? v : ''; }

/* what an archived / merged profile looks like (SUBMERGE, the account archive, an owner's archive) */
function archived(u){ return !!u && (u.archived === true || !!s(u.archivedAt) || !!s(u.mergedInto) || u.deleted === true); }
function approvedLive(u){ return !!u && (u.role === 'sub' || u.role === 'supplier') && u.approved === true && u.bidsRevoked !== true && !archived(u); }

/* signups(profiles, o) → { open: [profile], done: [{ id, email, company, decision, why, where, by, at }] }
   o.base(u)    — the card rule as it was (role sub, not revoked, not approved or a job-invite check due, e-mail confirmed)
   o.vetDue(u)  — joined from a job invite, never checked by GrayCo
   o.knownSub(u) — the CRM's own sub record for this account (not one the portal made), or null
   o.since      — decisions newer than this (ms) come back in `done` (default 14 days) */
function signups(profiles, o){
  o = o || {};
  const all = arr(profiles).filter(function(u){ return u && typeof u === 'object' && s(u.id); });
  const since = typeof o.since === 'number' ? o.since : Date.now() - 14 * 864e5;
  const base = typeof o.base === 'function' ? o.base : function(u){ return u.role === 'sub' && u.bidsRevoked !== true && u.approved !== true; };
  const vetDue = typeof o.vetDue === 'function' ? o.vetDue : function(){ return false; };
  const knownSub = typeof o.knownSub === 'function' ? o.knownSub : function(){ return null; };
  const okBy = {}; all.forEach(function(u){ const e = low(u.email); if (e && approvedLive(u) && !vetDue(u)) (okBy[e] = okBy[e] || []).push(u); });
  const done = [], open = [], seenE = {};
  const say = function(u, d){ done.push(Object.assign({ id: s(u.id), email: low(u.email), company: s(u.company) || s(u.name) || low(u.email) }, d)); };
  /* the newest sign-up per e-mail is the one card (an older twin is closed as a duplicate) */
  const cand = all.filter(function(u){ return base(u); }).sort(function(a, b){ return s(b.bidsRequestedAt || b.createdAt).localeCompare(s(a.bidsRequestedAt || a.createdAt)); });
  cand.forEach(function(u){
    const e = low(u.email);
    if (u.signinDisabled === true) return say(u, { decision: 'denied', why: 'sign-in turned off', where: WHERE.acct, by: s(u.signinDisabledBy), at: s(u.signinDisabledAt) });
    if (archived(u)) return say(u, { decision: 'denied', why: s(u.mergedInto) ? 'merged into another account' : 'archived', where: whereOf(u.archivedOn) || WHERE.acct, by: s(u.archivedBy || u.mergedBy), at: s(u.archivedAt || u.mergedAt) });
    const twin = e ? arr(okBy[e]).filter(function(x){ return s(x.id) !== s(u.id); })[0] : null;
    if (twin) return say(u, { decision: 'approved', why: 'another account with this e-mail is already approved', where: whereOf(twin.bidsDecidedOn) || WHERE.bid, by: s(twin.bidsDecidedBy || twin.bidsApprovedBy), at: s(twin.bidsApprovedAt || twin.updatedAt), twinId: s(twin.id) });
    if (e && seenE[e]) return say(u, { decision: 'denied', why: 'a second sign-up with the same e-mail (one card per e-mail)', where: WHERE.bid, by: '', at: s(u.createdAt), dupOf: seenE[e] });
    if (vetDue(u)) { const k = knownSub(u); if (k) return say(u, { decision: 'approved', why: 'joined from a job invite and already one of GrayCo\'s subs (' + s(k.name || k.company) + ')', where: 'the job invite', by: s(u.invitedBy), at: s(u.createdAt) }); }
    if (e) seenE[e] = s(u.id);
    open.push(u);
  });
  /* decisions made anywhere lately: every computer closes the card it still shows */
  all.forEach(function(u){
    if (u.role !== 'sub' && u.role !== 'supplier') return;
    if (done.some(function(d){ return d.id === s(u.id); }) || open.indexOf(u) > -1) return;
    if (u.bidsRevoked === true && tms(u.bidsRevokedAt) >= since) return say(u, { decision: 'denied', why: 'denied', where: whereOf(u.bidsDecidedOn) || WHERE.crm, by: s(u.bidsDecidedBy || u.bidsRevokedBy), at: s(u.bidsRevokedAt) });
    const at = s(u.bidsApprovedAt || u.vettedAt);
    if (u.approved === true && u.bidsRevoked !== true && tms(at) >= since) return say(u, { decision: 'approved', why: 'approved', where: whereOf(u.bidsDecidedOn) || WHERE.crm, by: s(u.bidsDecidedBy || u.bidsApprovedBy || u.vettedBy), at: at });
  });
  return { open: open, done: done };
}

/* the stamp every decision leaves on the profile (who, where, when) */
function stamp(prof, ok, where, by, now){
  return Object.assign({}, prof, { bidsDecidedOn: whereOf(where) || WHERE.crm, bidsDecidedBy: s(by), bidsDecidedAt: now || new Date().toISOString(), bidsDecision: ok ? 'approved' : 'denied' });
}

/* reacctDone(r, old, auth) — is this pending new-account request already done? → null | { why, where, by, at, status } */
function reacctDone(r, old, auth){
  if (!r || s(r.status) !== 'pending') return null;
  const asked = tms(r.updatedAt) || tms(r.createdAt);
  if (!old) return { status: 'closed', why: 'the old account is gone (deleted)', where: WHERE.acct, by: '', at: '' };
  if (s(old.reacctId) && s(old.reacctId) === s(r.id)) return { status: 'approved', why: 'the new account was already made', where: WHERE.acct, by: s(old.reacctBy), at: s(old.reacctAt) };
  if (archived(old)) return { status: 'closed', why: 'the old account was archived', where: whereOf(old.archivedOn) || WHERE.acct, by: s(old.archivedBy), at: s(old.archivedAt) };
  if (tms(old.tempPasswordAt) > asked) return { status: 'closed', why: 'a temporary password was set on the old account', where: WHERE.acct, by: s(old.tempPasswordBy), at: s(old.tempPasswordAt) };
  const si = auth && (auth.lastSignInAt || auth.last_sign_in_at);
  if (tms(si) > asked) return { status: 'closed', why: 'they signed in to their old account after asking', where: WHERE.bid, by: low(old.email) ? 'the sub' : '', at: s(si) };
  return null;
}
function closedLine(d, byName){ return 'closed — already done on ' + (s(d.where) || WHERE.crm) + (s(byName || d.by) ? ' by ' + s(byName || d.by) : '') + (s(d.why) ? ' (' + s(d.why) + ')' : ''); }

module.exports = { WHERE, whereOf, archived, approvedLive, signups, stamp, reacctDone, closedLine };
