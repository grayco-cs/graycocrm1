/* ============================================================================
   GrayCo — who a conversation is with (one label, never "Unknown").   /threadwho-core.js
   patch NOUNKNOWN (owner 12/10: the bid site's staff 💬 Messages list showed "Unknown · 1 msg · 15h ago" above
   "ELITE EARTHWORKS LLC" — "No one should be unknown. Why does it say that?").
   ONE file for the server (netlify/functions/_lib/threadwho.js requires it), the bid site (subportal-app imports it →
   window._gcThreadWho) and the CRM page (index.html loads /threadwho-core.js, patch NOUNKNOWN).

   The label, best first:
     1. a matched contact's name — customers, subs and their contacts, vendors (and their contacts), staff, leads,
        bid-site sub accounts (by account id, or on the normalized 10-digit phone / the e-mail, case-insensitive)
     2. the caller ID / CNAM or the sender's own name when the message carries one
     3. the phone as "(901) 555-0123", or the e-mail
     4. the channel: "Text message", "E-mail", "Web form", "Voicemail", "Phone call", "Sub portal message", …
   It never answers "Unknown" (or "Someone", "Anonymous", "Wireless caller" …): those words are not names.

   index({ customers, subs, vendors, staff, leads, accounts }) → idx       (records as the CRM / the bid site keep them)
   resolve({ id, phone, email, name, channel }, idx) → { label, matched, kind, via, phone, email }
   ph10(v) · fmtPhone(v) · goodName(v) · channelLabel(ch)
   ============================================================================ */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }

/* the 10-digit US number ("+1 (901) 555-0123", "19015550123", "901.555.0123" → "9015550123"), else '' */
function ph10(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? d : ''; }
function fmtPhone(v){ var d = ph10(v); return d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
function okEmail(v){ return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s(v)); }
/* an e-mail out of "Name <a@b.com>" or "mailto:a@b.com" */
function emailOf(v){ var m = /[^\s<>:;,"']+@[^\s<>:;,"']+\.[^\s<>:;,"']+/.exec(s(v)); return m ? low(m[0]) : ''; }

/* words that are not a name (what carriers, forms and old code put where a name goes) */
var NOT_NAME = /^(unknown|unknown caller|unknown name|anonymous|unavailable|restricted|private|private caller|private number|blocked|no caller id|wireless caller|cell phone|mobile|toll free|someone|somebody|caller|customer|client|sub|the sub|lead|new lead|n\/?a|na|none|null|undefined|-|—|\?)$/i;
function goodName(v){
  var n = s(v).replace(/\s+/g, ' ').replace(/\s*\((bid site|sub portal|text|texted in|e-?mail|web form|voicemail|call)\)\s*$/i, '').trim();
  n = n.replace(/^[^\p{L}\p{N}(+]+/u, '').trim();
  if (!n || NOT_NAME.test(n)) return '';
  if (/^[+\d\s().-]+$/.test(n)) return '';   /* a number is not a name (step 3 shows it formatted) */
  if (/@/.test(n)) return '';                 /* an e-mail is not a name (step 3 shows it) */
  return n;
}
var CHANNELS = { sms: 'Text message', text: 'Text message', mms: 'Text message', email: 'E-mail', mail: 'E-mail', 'e-mail': 'E-mail',
  webform: 'Web form', web: 'Web form', website: 'Web form', form: 'Web form', voicemail: 'Voicemail', vm: 'Voicemail',
  call: 'Phone call', phone: 'Phone call', callrail: 'Phone call', missed: 'Missed call', subportal: 'Sub portal message',
  portal: 'Sub portal message', bidsite: 'Bid site message', 'bid site': 'Bid site message' };
function channelLabel(ch){ return CHANNELS[low(ch)] || 'Message'; }

/* every phone / e-mail on a record: any field whose name says phone / cell / mobile / email (strings only), plus nested contact */
var PH_KEY = /phone|mobile|cell|^tel|sms/i, EM_KEY = /e-?mail/i;
function phonesOf(r){ var out = []; Object.keys(r || {}).forEach(function(k){ if (PH_KEY.test(k) && typeof r[k] === 'string') { var d = ph10(r[k]); if (d) out.push(d); } }); return out; }
function emailsOf(r){ var out = []; Object.keys(r || {}).forEach(function(k){ if (EM_KEY.test(k) && typeof r[k] === 'string') { var e = emailOf(r[k]); if (e) out.push(e); } }); return out; }
function nameOf(r, prefer){
  r = r || {};
  var list = prefer === 'company' ? [r.company, r.companyName, r.name, r.contactName, r.contact && r.contact.name, [r.firstName, r.lastName].filter(Boolean).join(' '), r.title]
    : [r.name, [r.firstName, r.lastName].filter(Boolean).join(' '), r.contactName, r.contact && r.contact.name, r.company, r.companyName, r.title];
  for (var i = 0; i < list.length; i++) { var n = goodName(list[i]); if (n) return n; }
  return '';
}
var RANK = { account: 1, sub: 2, customer: 3, vendor: 4, staff: 5, lead: 6 };   /* when one number is on two records, the first wins */
function index(src){
  src = src || {};
  var idx = { byId: {}, byPhone: {}, byEmail: {}, n: 0 };
  function put(map, k, hit){ var o = map[k]; if (!o || RANK[hit.kind] < RANK[o.kind]) map[k] = hit; }
  function add(kind, r, label, extraPhones, extraEmails){
    label = goodName(label); if (!label) return;
    var hit = { label: label, kind: kind };
    phonesOf(r).concat(arr(extraPhones).map(ph10)).forEach(function(d){ if (d) put(idx.byPhone, d, hit); });
    emailsOf(r).concat(arr(extraEmails).map(emailOf)).forEach(function(e){ if (e) put(idx.byEmail, e, hit); });
    idx.n++;
  }
  function contacts(kind, r, company){
    arr(r.contacts).concat(arr(r.people)).forEach(function(c){ c = obj(c); if (!c) return; var cn = nameOf(c, 'name');
      add(kind, c, company ? (cn && low(cn) !== low(company) ? company + ' (' + cn + ')' : company) : cn); });
  }
  arr(src.accounts).forEach(function(a){ a = obj(a); if (!a) return; var label = nameOf(a, 'company');
    var id = s(a.profileId) || s(a.id);
    if (id && label && !idx.byId[id]) idx.byId[id] = { label: label, kind: 'account', phone: ph10(a.phone), email: emailOf(a.email), note: s(a.note) };
    add('account', a, label); });
  arr(src.subs).forEach(function(r){ r = obj(r); if (!r) return; var co = nameOf(r, 'company'); add('sub', r, co); contacts('sub', r, co); });
  arr(src.vendors).forEach(function(r){ r = obj(r); if (!r) return; var co = nameOf(r, 'company'); add(r.isSub === true ? 'sub' : 'vendor', r, co); contacts(r.isSub === true ? 'sub' : 'vendor', r, co); });
  arr(src.customers).forEach(function(r){ r = obj(r); if (!r) return; add('customer', r, nameOf(r, 'name')); contacts('customer', r, ''); });
  arr(src.staff).forEach(function(r){ r = obj(r); if (!r) return; add('staff', r, nameOf(r, 'name')); });
  arr(src.leads).forEach(function(r){ r = obj(r); if (!r || r.deleted === true) return; var c = obj(r.contact) || {};
    add('lead', r, nameOf(r, 'name') || nameOf(c, 'name'), phonesOf(c), emailsOf(c)); });
  return idx;
}
/* t = { id, phone, email, name (caller ID / sender), channel } → { label, matched, kind, via, phone, email } — never "Unknown" */
function resolve(t, idx){
  t = t || {}; idx = idx || { byId: {}, byPhone: {}, byEmail: {} };
  var d = ph10(t.phone), e = emailOf(t.email), hit = null, via = '';
  if (s(t.id) && idx.byId[s(t.id)]) { hit = idx.byId[s(t.id)]; via = 'id'; if (!d) d = hit.phone || ''; if (!e) e = hit.email || ''; }
  if (!hit && d && idx.byPhone[d]) { hit = idx.byPhone[d]; via = 'phone'; }
  if (!hit && e && idx.byEmail[e]) { hit = idx.byEmail[e]; via = 'email'; }
  if (hit) return { label: hit.label, matched: true, kind: hit.kind, via: via, phone: d, email: e, note: hit.note || '' };
  var n = goodName(t.name);
  if (n) return { label: n, matched: false, kind: 'sender', via: 'name', phone: d, email: e };
  if (d) return { label: fmtPhone(d), matched: false, kind: 'phone', via: 'phone', phone: d, email: e };
  if (e) return { label: e, matched: false, kind: 'email', via: 'email', phone: d, email: e };
  return { label: channelLabel(t.channel), matched: false, kind: 'channel', via: 'channel', phone: '', email: '' };
}
var API = { ph10: ph10, fmtPhone: fmtPhone, emailOf: emailOf, goodName: goodName, channelLabel: channelLabel, index: index, resolve: resolve, nameOf: nameOf };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcThreadWho = API;
})(typeof window !== 'undefined' ? window : null);
