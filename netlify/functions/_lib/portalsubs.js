// netlify/functions/_lib/portalsubs.js — patch PORTALSUBS (owner 12/1: "all these new subs signed in the portal — all their info should
// be in my Subs tab, all documents, phone numbers etc, it's not").
//
// Why they were missing / late: the CRM's Subs sync (index.html patch BIDSUBS / SUBSYNC, window._gcBidSubs) is the one writer of the
// Subs list, and it only ever read bid-hub ?subs=1 — APPROVED role 'sub' accounts, a handful of fields, and only the sign-up papers that
// were copied at approval (papersCrm). Pending sign-ups, suppliers, suspended accounts, team members, the last sign-in, bids / quotes,
// and any paper uploaded later in My Documents (subdocs) never came across; and it ran 25 s after a CRM load and then every 10 minutes
// (nothing told it a sub had just signed up), so a sign-up showed "a minute or two" later at best.
//
// Now: feedOf() — every sub / supplier account as the CRM needs it (sub-accounts.js action 'crm-feed', staff only); the CRM's same sync
// merges it (sub-match.js portalApply). mark() — after a portal profile / paper is created or changed (subportal.js register, signup
// papers, e-mail confirm, users / subdocs saves; sub-accounts.js changes) a tiny marker row gc_kv "gc_portal_subs_sig" { at } (nothing
// about anyone) — the CRM listens to that one row on its live feed and brings the change in within seconds. No timers.
'use strict';
const SIG_KEY = 'gc_portal_subs_sig';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ return s(v).slice(0, n); }
function day10(v){ const d = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
const KIND = { w9: 'w9', insurance_general: 'coi', insurance_workers_comp: 'wc', license: 'license' };
const LABEL = { w9: 'W-9', insurance_general: 'General liability COI', insurance_workers_comp: 'Workers\' comp COI', license: 'License', other: 'Document' };
/* one paper as the CRM shows it — never the storage path (a link is signed on demand: sub-accounts.js doc-link) */
function docOut(d){
  const type = s(d.type), lic = type === 'license' ? [s(d.licState), s(d.licType), s(d.licNumber)].filter(Boolean).join(' ') : '';
  const o = { id: clip(d.id, 80), type: type, kind: KIND[type] || 'other', label: clip(d.label || (type === 'insurance_workers_comp' && d.wcExempt === true ? 'Workers\' comp exemption' : lic ? 'License ' + lic : LABEL[type] || 'Document'), 120),
    name: clip(d.fileName, 160), exp: day10(d.expirationDate), at: day10(d.uploadedAt), file: !!s(d.fileRef) };
  if (d.wcExempt === true) o.exempt = true;
  if (d.rejected) o.rejected = true;
  { const rd = require('./coiread.js').forCrm(d); if (rd) o.read = rd; if (d.expUnknown === true) o.expUnknown = true; }   /* patch COIREAD */
  if (type === 'license') { o.licState = clip(d.licState, 2); o.licType = clip(d.licType, 80); o.licNumber = clip(d.licNumber, 60); }
  return o;
}
function statusOf(prof, auth, off){
  const banned = !!(auth && auth.bannedUntil && Date.parse(auth.bannedUntil) > Date.now());
  if (prof.signinDisabled === true || banned || off) return 'suspended';
  if (prof.bidsRevoked === true) return 'suspended';
  if (prof.approved === true) return 'approved';
  return 'pending';
}
/* in: { profiles: [users rows' data], auths: [{ id, email, lastSignInAt, createdAt, bannedUntil }], docs: { userId: [items] },
         team: [portal team rows], bids: { userId: n }, quotes: { userId: n }, off: { userId: true }, staff: [e-mails] } */
function feedOf(inp){
  inp = inp || {};
  const byId = {}, byEmail = {}, staff = {};
  arr(inp.auths).forEach(function(a){ if (a.id) byId[s(a.id)] = a; if (a.email) byEmail[low(a.email)] = a; });
  (inp.staff || []).forEach(function(e){ staff[low(e)] = 1; });
  return arr(inp.profiles).filter(function(p){ return (p.role === 'sub' || p.role === 'supplier') && s(p.id) && /@/.test(s(p.email)) && !staff[low(p.email)]; }).map(function(p){
    const a = (s(p.authUserId) && byId[s(p.authUserId)]) || byEmail[low(p.email)] || null, id = s(p.id);
    const team = arr(inp.team).filter(function(m){ return m.company === 'sp:' + id && m.primary !== true && m.status !== 'removed' && m.status !== 'denied'; })
      .map(function(m){ return { name: clip(m.name, 80), email: low(m.email), phone: clip(m.phone, 40), status: s(m.status) }; });
    return { portalUserId: id, email: low(p.email), role: p.role, status: statusOf(p, a, !!(inp.off || {})[id]), company: clip(p.company, 120), dba: clip(p.dbaName, 120),
      contact: clip(p.name, 80), title: clip(p.contactTitle, 80), phone: clip(p.phone, 40), address: clip(p.businessAddress, 200), city: clip(p.businessCity, 80), state: clip(p.businessState, 2),
      zip: clip(p.businessZip, 10), website: clip(p.website, 200), serviceArea: clip(p.serviceArea, 200), license: clip(p.licenseNumbers, 400),
      trades: (Array.isArray(p.trades) ? p.trades : []).map(function(t){ return clip(t, 60); }).filter(Boolean).slice(0, 30),
      yearsInBusiness: p.yearsInBusiness || null, numEmployees: p.numEmployees || null, crmSubId: s(p.crmSubId),
      signupAt: s(p.createdAt) || (a ? s(a.createdAt) : ''), approvedAt: s(p.bidsApprovedAt), lastSignInAt: a ? s(a.lastSignInAt) : '',
      emailUnconfirmed: p.emailUnverified === true && !s(p.emailVerifiedAt),
      bids: +(inp.bids || {})[id] || 0, quotes: +(inp.quotes || {})[id] || 0, team: team,
      docs: arr((inp.docs || {})[id]).slice(0, 60).map(docOut), ...spOut(p) };
  });
}
/* patch SUBPRICE: what they do + their current prices (no history) → the CRM's sub / vendor record (rec.portal); only when they have some */
function spOut(p){
  const SPC = require('./subprice.js'), o = {};
  const d = SPC.plain(p.description, SPC.LIM.descMax, true); if (d) o.description = d;
  const rows = SPC.feedRows(p.prices); if (rows.length) { o.prices = rows; o.pricesUpdatedAt = s(p.pricesUpdatedAt).slice(0, 30) || SPC.lastUpdated(rows); }
  ['deliveryFee', 'minOrder'].forEach(function(k){ if (typeof p[k] === 'number' && isFinite(p[k]) && p[k] >= 0) o[k] = p[k]; });
  /* patch SUBTRADES: the picked service areas / services tags, and what the "Finish your profile" step will ask for (the approval card's line) */
  const TR = require('./trades.js');
  if (Array.isArray(p.serviceAreas) && p.serviceAreas.length) o.serviceAreas = p.serviceAreas.slice(0, 40).map(function(x){ return s(x).slice(0, 60); });
  if (Array.isArray(p.services) && p.services.length) o.services = p.services.slice(0, 20).map(function(x){ return s(x).slice(0, 60); });
  const miss = []; if (!o.description) miss.push('description'); if (!TR.hasArea(p)) miss.push('serviceArea');
  if (miss.length && (p.approved !== true || p.mustFinish === true)) o.finishMissing = miss;
  return o;
}
/* the marker: { at, v } only — the CRM reads nothing else from it */
async function mark(why){
  if (process.env.PORTALSUBS_SIG_OFF === '1') return false;
  try {
    const u = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (!k) return false;
    const at = new Date().toISOString();
    const r = await fetch(u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: SIG_KEY, value: { at: at, v: 1, why: clip(why, 20) }, updated_at: at }) });
    return !!r.ok;
  } catch (e) { return false; }
}
module.exports = { SIG_KEY, feedOf, docOut, statusOf, mark, KIND };
