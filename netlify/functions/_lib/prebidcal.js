// netlify/functions/_lib/prebidcal.js — patch PREBIDCAL (owner 12/17, a lead's 📐 Plan room details: "Does this mandatory meeting
// show in our schedule? It should.").
//
// The 📅 Schedule to Phone feed (calendar-feed.js) gets every open bid lead's pre-bid / site walk the way the CRM's Schedule shows it
// (index.html, patch PREBIDCAL): DERIVED from the lead list each time the feed is read — nothing is written to the schedule, so the
// date moved → the event moves, the lead closed → gone, and a re-read never doubles one. One event per lead + meeting day, UID
// "SCHpb-<leadId>-<date>".
//   · MANDATORY pre-bids only (PREBIDCAL2 — an optional one is not on the auto schedule, owner 12/14);
//   · the company feed (no name): every open lead's MANDATORY pre-bid, titled "⚠ MANDATORY pre-bid — <job>";
//   · a person's feed: the leads that person is on (PM / estimator / assigned / sales rep / owner) — an estimator only on commercial
//     leads; a lead nobody is on → the admins' feeds (by role in the staff list, never a name), MANDATORY ones only;
//   · a real schedule entry for the same lead + pre-bid + day already in that feed (a person's own, or the server's pre-bid row,
//     _lib/prebid.js) → not added again.
// Staff only: no customer, no sub (a sub's feed is matched by its vendor name, never by a lead's people).
'use strict';
const PB = require('../../../prebid-core.js');
const CLOSED = /\b(won|lost|dead|closed|declined|no[- ]?bid|not bidding|archived|deleted|dismissed|spam|converted|merged|cancell?ed)\b/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }

function openLead(l){
  return !!l && !!s(l.id) && l.deleted !== true && !l._deleted && l.archived !== true && !s(l.mergedInto) && !l._dupOf && !l.notBidding && !l.noBid && !l.converted && !l.dismissed
    && !CLOSED.test([l.stage, l.status, l.bidStatus, l.inboxState].map(s).join(' '));
}
function onLead(l){ return [l.pm, l.estimator, l.assignedTo, l.salesRep, l.owner].map(low).filter(Boolean); }
function nobodyOn(l){ return !onLead(l).length && ![l.pmEmail, l.estimatorEmail, l.assignedToEmail].some(v => !!s(v)); }
function commercial(l){ const k = s(l.leadKind) + ' ' + s(l.type) + ' ' + s(l.projectType); return /commercial|industrial|government|municipal/i.test(k) || (!/residential/i.test(k) && /buildingconnected|planhub|plan ?room|bid portal/i.test(s(l.source))); }
function userOf(users, who){ return arr(users).find(u => u && u.active !== false && low(u.name) === who) || null; }
function isAdmin(users, who){ const u = userOf(users, who); return !!u && (/^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner'); }
function estOnly(users, who){ const u = userOf(users, who); return !!u && /estimat/i.test(s(u.role)) && !/admin|owner|manager/i.test(s(u.role)); }
/* the kind of a real schedule entry (the page's SCHEDFREEZE kindOf, for "already on the schedule") */
function isPrebidRow(x){ if (!x) return false; if (s(x.bidKind)) return s(x.bidKind) === 'prebid'; if (s(x.source) === 'prebid') return true; return /pre-?bid|site walk|job walk|walkthrough|walk-through|walk through/.test(low(x.type) + ' ' + low(x.apptKind) + ' ' + low(x.title)); }
function plusHour(hm){ const m = /^(\d{2}):(\d{2})$/.exec(s(hm)); if (!m) return ''; const h = Math.min(23, +m[1] + 1); return (h < 10 ? '0' : '') + h + ':' + m[2]; }

/* events({ leads, users, have, who, now }) → schedule-shaped rows for the feed. have = the rows the feed already shows (that name's) */
function events(o){
  o = o || {}; const who = low(o.who), users = o.users, out = [], seen = {};
  const today = new Date((o.now || Date.now()) - 60 * 864e5).toISOString().slice(0, 10);   /* old meetings (60 days back) drop off */
  const have = arr(o.have).filter(x => x && x.deleted !== true && x.archived !== true && isPrebidRow(x));
  for (const l of arr(o.leads)) {
    try {
      if (!openLead(l)) continue;
      const m = PB.of(l, { parse: false }); if (!m || !s(m.at)) continue;
      const date = s(m.at).slice(0, 10), time = /T(\d{2}:\d{2})/.test(m.at) ? s(m.at).slice(11, 16) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) continue;
      const mand = m.mandatory === true;
      if (!mand) continue;   /* PREBIDCAL2: MANDATORY pre-bids only (the owner's 12/14 rule: optional ones are not on the auto schedule) */
      if (who) {
        const hit = onLead(l).some(n => n.split(/\s*(?:[,;\/&+|]|\band\b)\s*/).indexOf(who) > -1);   /* patch FEEDOWN: whole names */
        if (hit) { if (estOnly(users, who) && !commercial(l)) continue; }
        else if (!(mand && nobodyOn(l) && isAdmin(users, who))) continue;
      }
      const id = 'SCHpb-' + s(l.id) + '-' + date; if (seen[id]) continue;
      if (have.some(x => s(x.date).slice(0, 10) === date && (s(x.leadId) === s(l.id) || s(x.bidLeadId) === s(l.id) || s(x.prebidKey) === 'lead:' + s(l.id)))) continue;
      seen[id] = 1;
      const name = clip(l.name || l.title || l.client || 'bid', 90), where = clip(s(m.where) || s(l.address), 240);
      out.push({ id, leadId: s(l.id), date, time, endTime: plusHour(time), type: 'meeting', bidKind: 'prebid', scope: 'company', staffOnly: true,
        title: (mand ? '⚠ MANDATORY pre-bid — ' : 'Pre-bid / site walk — ') + name, address: where, mandatory: mand,
        notes: (mand ? '⚠ MANDATORY pre-bid meeting' : 'Pre-bid meeting') + (where ? ' — ' + where : '') + (nobodyOn(l) ? ' · nobody on the lead yet' : ''),
        assignee: onLead(l).length ? [l.pm, l.estimator, l.assignedTo].map(s).filter(Boolean).join(', ') : '' });
    } catch (e) { /* one odd lead never stops the feed */ }
  }
  return out;
}
module.exports = { events, openLead, nobodyOn, commercial };
