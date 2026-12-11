// netlify/functions/_lib/threadwho.js — patch NOUNKNOWN (owner 12/10: "No one should be unknown. Why does it say that?")
//
// The bid site's staff 💬 Messages (a bid job → every sub's thread) named a thread from the staff page's users list only. That list
// (subportal.js staffUsers) leaves out a sign-up that has not confirmed its mailbox yet (SIGNUPVERIFY — also every 🔁 new-account
// request an owner approves: the account goes back to "confirm your e-mail"), and an account deleted / denied since is gone from it;
// their threads showed "Unknown". Now, for staff only, every message carries threadWho = { label, matched, kind, note } for its
// thread, worked out here from what GrayCo already has, best first (threadwho-core.js):
//   1. the bid-site account itself — confirmed or not, or its archived copy (collection 'acctarch', by profileId) when it was deleted;
//      else a CRM record on its phone (10 digits) / e-mail: subs and their contacts, vendors, customers, staff, leads
//   2. the sender's own name / company on the message
//   3. the phone "(901) 555-0123" or the e-mail
//   4. "Sub portal message"
// Read-only: nothing is written, nobody is told. The CRM lists are read only when an account itself has no name.
'use strict';
const TW = require('../../../threadwho-core.js');

function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function threadOf(m){ return s(m && (m.senderRole === 'sub' ? m.senderId : m.recipientSubId)); }

/* the sender's own words for who they are, newest first (a sub's message carries its company / name) */
function senderName(list, key){
  for (let i = list.length - 1; i >= 0; i--) { const m = list[i]; if (m && m.senderRole !== 'admin' && s(m.senderId) === key) { const n = TW.goodName(m.senderCompany) || TW.goodName(m.senderName); if (n) return n; } }
  return '';
}
/* the account rows → what index() reads (an unconfirmed / deleted account still has its name) */
function accountsOf(users, arch){
  const out = [], have = {};
  arr(users).forEach(function(u){ if (!u || !s(u.id)) return; have[s(u.id)] = 1;
    out.push(Object.assign({}, u, /^(admin|former)$/.test(s(u.role)) ? { company: '' } : {}, { note: u.emailUnverified === true && !s(u.emailVerifiedAt) ? 'sign-up e-mail not confirmed yet' : u.role === 'former' ? 'no longer on staff' : '' })); });
  arr(arch).sort(function(a, b){ return s(b && b.archivedAt).localeCompare(s(a && a.archivedAt)); }).forEach(function(a){
    const pid = s(a && a.profileId); if (!pid || have[pid]) return; have[pid] = 1;
    out.push(Object.assign({}, a, { id: pid, note: 'account deleted' })); });
  return out;
}
/* msgs (staff view) → the same messages, each with threadWho. deps: { users(), arch(), crm() } (async; crm → { subs, vendors, customers, users, leads }) */
async function annotate(msgs, deps){
  const list = arr(msgs); if (!list.length) return list;
  const keys = {}; list.forEach(function(m){ const k = threadOf(m); if (k) keys[k] = 1; });
  if (!Object.keys(keys).length) return list;
  let users = [], arch = [];
  try { users = arr(await deps.users()); } catch (e) { users = []; }
  try { arch = arr(await deps.arch()); } catch (e) { arch = []; }
  let idx = TW.index({ accounts: accountsOf(users, arch) });
  const unnamed = Object.keys(keys).filter(function(k){ return !idx.byId[k]; });
  if (unnamed.length && deps.crm) {   /* only then: the CRM's people lists (an account with no name of its own, or none at all) */
    let d = null; try { d = await deps.crm(); } catch (e) { d = null; }
    if (d) idx = TW.index({ accounts: accountsOf(users, arch), subs: d.subs, vendors: d.vendors, customers: d.customers, staff: d.users, leads: d.leads });
  }
  const acc = {}; users.forEach(function(u){ if (u && s(u.id)) acc[s(u.id)] = u; });
  const who = {};
  Object.keys(keys).forEach(function(k){
    const a = acc[k] || arch.find(function(x){ return x && s(x.profileId) === k; }) || {};
    const r = TW.resolve({ id: k, phone: a.phone, email: a.email, name: senderName(list, k), channel: 'subportal' }, idx);
    who[k] = { label: r.label, matched: r.matched, kind: r.kind, note: s(r.note) };
  });
  return list.map(function(m){ const k = threadOf(m); return k && who[k] ? Object.assign({}, m, { threadWho: who[k] }) : m; });
}
module.exports = { annotate, threadOf, accountsOf, senderName };
