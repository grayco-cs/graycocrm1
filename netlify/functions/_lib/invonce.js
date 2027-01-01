/* ============================================================================
   GrayCo — ONE INVITE PER SUB PER BID JOB (patch INVONCE, owner 12/14).   netlify/functions/_lib/invonce.js
   Owner: "On bid portal if I invite someone and it's framing and then I invite again on drywall because they do both, only send them
   the invite once."
   · One invite row per sub per bid job (the sub = its CRM record / bid-site account id; else the e-mail; else the cell). Inviting the
     same sub again on another trade ADDS the trade to that row (inv.trades) — no second e-mail / text.
   · The first invite still waiting (6 PM – 7 AM hold) → the trade is merged into that ONE waiting message (it is re-written, not doubled).
   · Several trades in one send → one message per sub, listing that sub's trades.
   · Approved-only (owner 12/14): the picker, Suggested invites and "Invite all" never offer a pending / denied / archived bid-site sub;
     the server refuses a picked one. A sub staff typed BY HAND is allowed: an approver (admin / estimator / the job's PM — bid-hub
     canAward) sending it approves them ("approved by <staff> via manual bid invite"); someone else's hand-add stays pending.
     A queued invite to a sub who is not approved (and was not a hand-add by an approver) is HELD, not sent.
   Never another sub's name, trades or prices: every word here is about the one sub the row is for.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function IV(){ return require('./invitable.js'); }

/* the sub's key: its CRM record / company, else its bid-site account, else the e-mail, else the cell */
function subKey(t){
  t = t || {};
  const id = s(t.coId || t.crmId || t.subId);
  if (id) return 'id:' + id;
  if (s(t.portalUserId)) return 'u:' + s(t.portalUserId);
  if (s(t.email) && !/^sms:/.test(low(t.email))) return 'e:' + low(t.email);
  const p = phone10(t.phone || (/^sms:/.test(low(t.email)) ? s(t.email).slice(4) : ''));
  return p ? 'p:' + p : '';
}
function uniq(list){ const seen = {}, out = []; arr(list).forEach(function(t){ t = s(t); if (t && !seen[low(t)]) { seen[low(t)] = 1; out.push(t); } }); return out; }
function invTrades(inv){ return uniq(arr(inv && inv.trades)); }
function sent(inv){ return !!(inv && (s(inv.mailedAt) || s(inv.textedAt) || s(inv.usedAt))); }
function held(inv){ return !!(inv && !sent(inv) && s(inv.sendsAt)); }
/* the trades this send is for, for one sub: the picked trades that are theirs (all of them when a person picked the sub by hand and none
   of the sub's trades on file match — the person chose) */
function tradesFor(t, picked, byHand){
  if (t && Array.isArray(t.only)) return uniq(t.only);   /* patch SUBSORT: the trades an Admin ticked this sub for */
  const want = uniq(picked); if (!want.length) return [];
  const mine = uniq(arr(t && t.trades).concat([s(t && t.trade)]));
  let hit = []; try { hit = want.filter(function(w){ return mine.length && (IV().strictHit || IV().tradeHit)(mine, [w]); }); } catch (e) { hit = []; }
  return hit.length ? hit : (byHand || !mine.length ? want : []);
}
/* find the existing invite row for a sub: its key, else its e-mail (or one of its other e-mails) */
function findRow(t, rows){
  const k = subKey(t), emails = [low(t && t.email)].concat(arr(t && t.alsoEmails).map(low)).filter(Boolean);
  const live = arr(rows).filter(function(r){ return r && !r.archivedAt && !r.aliasOf; });
  return live.find(function(r){ return k && s(r.subKey) === k; }) || live.find(function(r){ return emails.indexOf(low(r.email)) > -1; }) || null;
}
/* plan one send. targets: [{ email, coId?, crmId?, portalUserId?, phone?, trades? }]; rows: the job's invite rows (data);
   picked: the trades picked; o: { byHand: { email: 1 }, resend } →
   [{ key, email, t, inv, had, add, all, action: 'new' | 'add' | 'merge' | 'same' | 'resend' | 'dup' }] */
function plan(targets, rows, picked, o){
  o = o || {}; const byHand = o.byHand || {}, seen = {}, out = [];
  arr(targets).forEach(function(t){
    if (!t || !s(t.email)) return;
    const key = subKey(t) || 'e:' + low(t.email);
    if (seen[key]) { out.push({ key: key, email: low(t.email), t: t, action: 'dup', dupOf: seen[key] }); return; }   /* the same sub twice (two people / e-mails): one message */
    seen[key] = low(t.email);
    const inv = findRow(t, rows), had = invTrades(inv), mine = tradesFor(t, picked, !!byHand[low(t.email)]);
    const add = mine.filter(function(x){ return had.map(low).indexOf(low(x)) < 0; }), all = uniq(had.concat(mine));
    let action = 'new';
    if (inv) action = o.resend ? 'resend' : held(inv) ? (add.length ? 'merge' : 'same') : (add.length ? 'add' : 'same');
    out.push({ key: key, email: inv ? low(inv.email) : low(t.email), t: t, inv: inv, had: had, add: add, all: all, action: action });
  });
  return out;
}
/* the staff words, before sending ("Already invited (Framing) — Drywall will be added, no new message") */
function note(p){
  if (!p) return '';
  const had = p.had.length ? ' (' + p.had.join(', ') + ')' : '';
  if (p.action === 'add') return 'Already invited' + had + ' — ' + p.add.join(', ') + ' will be added, no new message';
  if (p.action === 'merge') return 'Invite waiting to send' + had + ' — ' + p.add.join(', ') + ' will be added to that same message';
  if (p.action === 'same') return 'Already invited' + had + ' — nothing new to send';
  if (p.action === 'dup') return 'Same sub as ' + p.dupOf + ' — one message';
  return '';
}
/* the trades line of the sub's own e-mail (theirs only) */
function tradeLine(trades, es){ const t = uniq(trades); if (!t.length) return ''; return (es ? 'Le invitamos a ofertar: ' : 'You are invited to bid: ') + t.join(', ') + '.'; }

/* ── approved-only ── */
/* a bid-site account / CRM record → '' (fine) | 'pending' | 'denied' | 'archived' */
function statusOf(acct, rec){
  const a = acct || null, r = rec || null;
  if (a && /^(sub|supplier)$/.test(s(a.role))) {
    if (s(a.archivedAt) || s(a.removedAt) || a.active === false) return 'archived';
    if (a.approved !== true) return s(a.deniedAt) || s(a.denyReason) || low(a.status) === 'denied' ? 'denied' : 'pending';
    return '';
  }
  if (r) {
    const st = low(r.portal && r.portal.status);
    if (r.archived === true || s(r.archivedAt) || s(r.deletedAt)) return 'archived';
    if (st === 'denied') return 'denied';
    if (st && st !== 'approved') return 'pending';
  }
  return '';
}
/* the picker / Suggested invites / Invite all: only approved (a picker row carries its own account / record status) */
function listOk(row){ return !(row && row.unapproved); }
function manualSay(st, canApprove){
  if (!st) return '';
  if (!canApprove) return 'Not approved in the portal yet — invited because you added them by hand; they stay in Pending Approvals for an admin, an estimator or the job\'s PM.';
  return st === 'pending' ? 'Sending this approves them in the portal' : 'Previously ' + (st === 'archived' ? 'archived' : 'denied') + ' — sending approves them';
}
/* who approved, for the account and the log */
function approvalStamp(by, byName, jobId){ return { approved: true, approvedBy: low(by), approvedByName: s(byName) || low(by), approvedVia: 'manual bid invite', approvedAt: new Date().toISOString(), approvedJobId: s(jobId), approvedNote: 'approved by ' + (s(byName) || low(by)) + ' via manual bid invite' }; }

/* a held invite e-mail to a sub who is not approved → hold it (stays in the queue). deps: { invite(id), account(email) } */
async function holdCheck(x, deps){
  if (!x || !s(x.inviteId) || s(x.kind) !== 'bid_invite') return '';
  let inv = null; try { inv = await deps.invite(s(x.inviteId)); } catch (e) { inv = null; }
  if (!inv || inv.manual === true || inv.approveOnSignup === true || inv.manualApproved === true) return '';   /* a hand-add by staff: allowed (an approver's also approves them) */   /* a hand-add by an approver: sending approves them */
  let a = null; try { a = await deps.account(low(inv.email)); } catch (e) { a = null; }
  const st = statusOf(a, null);
  return st ? 'hold: sub not approved in the portal (' + st + ')' : '';
}
/* ── "Who to invite" reach (owner 12/14): within X miles of the job (default 100) · in these states · everyone matching the trade ──
   Coordinates: a lat / lng already stored on the record / account, else the CRM's own free place cache (gc_kv gc_geo_places, zip or
   "city,ST" → [lat, lng], filled by the Lead Inbox) — never a new lookup here, never a paid API. No coordinates → "Location unknown"
   (listed apart, never ticked). */
const ST_NAMES = { tennessee: 'TN', mississippi: 'MS', arkansas: 'AR', alabama: 'AL', kentucky: 'KY', missouri: 'MO', georgia: 'GA', louisiana: 'LA', texas: 'TX' };
function stateOf(v){ v = s(v); if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase(); return ST_NAMES[low(v)] || ''; }
/* "123 Main St, Collierville, TN 38017" → { city, state, zip } */
function placeParts(o){
  o = o || {}; const a = s(o.address || o.businessAddress || o.jobAddress || o.location);
  const m = /,\s*([A-Za-z][A-Za-z .'-]+?),?\s+([A-Za-z]{2})\.?\s*(\d{5})?\b/.exec(a);
  return { city: s(o.city || o.businessCity) || (m ? s(m[1]) : ''), state: stateOf(o.state || o.businessState) || (m ? m[2].toUpperCase() : ''), zip: (s(o.zip || o.businessZip).match(/\d{5}/) || [])[0] || (m && m[3]) || ((a.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || '') };
}
function llOf(o, cache){
  o = o || {}; cache = cache || {};
  const la = +(o.lat != null ? o.lat : o.latitude), ln = +(o.lng != null ? o.lng : (o.lon != null ? o.lon : o.longitude));
  if (o.lat != null && isFinite(la) && isFinite(ln) && (la || ln)) return [la, ln];
  const p = placeParts(o);
  const hit = (p.zip && cache['z:' + p.zip]) || (p.city && p.state && cache['c:' + low(p.city).replace(/\b(county|parish)\b/, '').trim() + ',' + p.state]) || null;
  return Array.isArray(hit) && isFinite(+hit[0]) && isFinite(+hit[1]) ? [+hit[0], +hit[1]] : null;
}
function miles(a, b){ const R = 3958.8, r = x => x * Math.PI / 180, dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function cleanReach(r){
  r = r && typeof r === 'object' ? r : {};
  const mode = /^(miles|states|all)$/.test(s(r.mode)) ? s(r.mode) : 'miles';
  let mi = parseInt(r.miles, 10); if (!(mi > 0)) mi = 100; mi = Math.min(mi, 1000);
  return { mode: mode, miles: mi, states: uniq(arr(r.states).map(stateOf)).slice(0, 20) };
}
/* one sub row ({ ll, states }) vs the reach → 'in' | 'out' | 'unknown' */
function reachOf(row, jobLL, reach){
  const R = cleanReach(reach);
  if (R.mode === 'all') return 'in';
  if (R.mode === 'states') { const st = uniq(arr(row && row.states).concat([s(row && row.state)])).map(stateOf).filter(Boolean); if (!st.length) return 'unknown'; return st.some(x => R.states.indexOf(x) > -1) ? 'in' : 'out'; }
  const ll = row && row.ll; if (!Array.isArray(jobLL) || !Array.isArray(ll)) return 'unknown';
  return miles(jobLL, ll) <= R.miles ? 'in' : 'out';
}
module.exports = { stateOf, placeParts, llOf, miles, cleanReach, reachOf,
 subKey, invTrades, sent, held, tradesFor, findRow, plan, note, tradeLine, statusOf, listOk, manualSay, approvalStamp, holdCheck, uniq, phone10 };
