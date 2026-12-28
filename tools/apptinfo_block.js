<script id="gc-patch-apptinfo">
/* __GC_PATCH_APPTINFO__ — ✅ BEFORE YOU BOOK: what the customer's portal and papers need, at appointment time (owner 12/10: "when
   qualifying the lead because each portal gets different papers designs etc make sure when making appointment the pm makes sure all
   info we need is in there, other info not needed can be filled out later or by customer").
   tools/patch_APPTINFO.py · tools/apptinfo_block.js (this text, word for word).
   The customer portal and the papers are worded and laid out by the customer's KIND (server: portal.js welcomeOf, _lib/welcome.js
   custKind / WORDS, portaldef baseKind) and the first-appointment welcome carries the portal link — so these must be right when the
   appointment is set. Every way an appointment is made FROM A LEAD gets a short inline "✅ Before you book" panel:
     1. the lead window (📤 SENDPM's lead page) → 📅 Set appointment → "Save the appointment";
     2. GrayCo Field 📅 New appointment (My Schedule, Home, the phone lead page's 📅 New appointment) with a lead, or "＋ A new
        customer…" (that customer becomes a lead — its name / phone / e-mail / address boxes are this panel's);
     3. ＋ Make it a project on the lead (Leads → the lead drawer; the job gets its customer portal link at once).
   patch BOOKTHREE (owner 12/28): FOR AN APPOINTMENT only a name (one is enough), a phone or an e-mail and the street are needed; the rest
   is asked at the visit: opening the appointment again shows "Ask at the visit" with what is still missing. The list below is
   what ＋ Make it a project asks for.
   REQUIRED (only these): customer type (🏠 Homeowner · 🛡 Insurance claim · 🏢 Property manager · 🏗 Commercial / GC — pre-filled when
   the lead already says) · the name (first + last; the company for a property manager or commercial / GC) · a mobile phone OR an
   e-mail (format checked) · the job address (street, city, ZIP) · the type of work (the Leads type list). Everything else (insurance
   company / claim #, adjuster, HOA, colors, gate code …) is "can be filled later or by the customer" — 📎 We need from you.
   The book button stays off until they are filled, with a one-line reason; missing boxes are marked. Owners / admins (by role, never
   names; not while "View as") can "Book anyway" with a reason — logged on the lead (activity + apptInfoSkip).
   Typed values are written to the lead (and its customer) when the button is tapped: only non-empty values, each stamped in _fe —
   nothing is ever blanked. A customer record only fills its empty fields (its type follows the person's pick).
   Not gated: an appointment with a job or no lead (internal meetings, pre-bid rows, crew work), an edit of an existing appointment.
   No dialogs, no repeating timers (a redraw is caught by observers; one short wait before the re-tap after a save), no network calls.
   Console: window._gcApptInfo */
(function(W){
'use strict';
if (W.__GC_PATCH_APPTINFO__) return; W.__GC_PATCH_APPTINFO__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
/* the server's own rules (_lib/welcome.js phone10 / okEmail): a US mobile, a real-looking e-mail */
function ph10(v){ var d = s(v).replace(/\D/g, ''); var x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function tidy(v){ var d = ph10(v); return d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function okZip(z){ return /^\d{5}(-\d{4})?$/.test(s(z)); }
function okStreet(v){ return /\d/.test(s(v)) && /[a-z]{2,}/i.test(s(v)); }
var LOG = [];
var STATS = W.__gcApptInfo = { panels: 0, blocked: 0, booked: 0, overrides: 0, writes: 0, jobs: 0 };

/* ── who ── */
function auth(){ return W.__GC_AUTH__ || {}; }
function myEmail(){ try { var e = auth().email && auth().email(); if (e) return low(e); } catch (e) {} try { var g = JSON.parse(localStorage.getItem('grayco_user') || '{}'); return low(g.email); } catch (e) { return ''; } }
function users(){ return arr(W._crm && W._crm.users); }
function meU(){ var e = myEmail(); return users().filter(function(u){ return e && low(u.email) === e && u.active !== false; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { var g = JSON.parse(localStorage.getItem('grayco_user') || '{}'); if (s(g.name)) return s(g.name); } catch (e) {} return myEmail(); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* Owner / Admin by role: the sign-in's admin flag, or the people list's Admin role / owner pay type — never a name */
function isOwnerAdmin(){
  if (vas()) return false;
  try { if (auth().isAdmin && auth().isAdmin()) return true; } catch (e) {}
  var u = meU(); return !!u && (/^admin$/i.test(s(u.role)) || low(u.payType) === 'owner');
}

/* ── the records ── */
function leads(){ var l = arr(W._crm && W._crm.leads); if (!l.length) { try { if (typeof W._gcLaLeads === 'function') l = arr(W._gcLaLeads()); } catch (e) {} } return l; }
function jobOfLead(l){ var id = s(l && l.id); if (!id) return null; return arr(W._crm && W._crm.projects).filter(function(p){ return !p.deleted && (s(p.leadId) === id || s(p.fromLeadId) === id || (s(l.projectId) && s(p.id) === s(l.projectId)) || (s(l.jobId) && s(p.id) === s(l.jobId)) || (s(l.convertedTo) && s(p.id) === s(l.convertedTo))); })[0] || null; }
function leadById(id){ id = s(id); if (!id) return null; var c = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; return leads().filter(function(l){ return s(l.id) === c || s(l.id) === id || (s(l.inboxId) && s(l.inboxId) === id); })[0] || null; }
function customers(){ var c = arr(W._crm && W._crm.customers); if (!c.length) c = arr(W._graycoCustomers); return c; }
function custOf(l){
  if (!l) return null; var C = customers(), id = s(l.customerId || l.custId);
  if (id) { var a = C.filter(function(c){ return s(c.id) === id; })[0]; if (a) return a; }
  var ph = ph10(l.phone || l.clientPhone), em = low(l.email || l.clientEmail);
  return C.filter(function(c){ return c.deleted !== true && ((ph && ph10(c.phone || c.mobile || c.cell) === ph) || (okEmail(em) && low(c.email) === em)); })[0] || null;
}

/* ── the four kinds (the server's custKind: 'homeowner' | 'insurance' | 'pm' | 'gc') ── */
var KINDS = [['homeowner', '🏠', 'Homeowner'], ['insurance', '🛡', 'Insurance claim'], ['pm', '🏢', 'Property manager'], ['gc', '🏗', 'Commercial / GC']];
function kindLabel(k){ var r = KINDS.filter(function(x){ return x[0] === k; })[0]; return r ? r[2] : ''; }
function biz(k){ return k === 'pm' || k === 'gc'; }
function kindFromWords(t){
  t = low(t); if (!t) return '';
  if (/insur|claim/.test(t)) return 'insurance';
  if (/propert|landlord|\bhoa\b|owners?['’]?\s*assoc|investor|rental|apartment|prop\s*mgmt|propmgr/.test(t)) return 'pm';
  if (/\bgc\b|general\s*contract|contractor|commercial|business|builder|developer|industrial|government|municipal/.test(t)) return 'gc';
  if (/home|resid|individual/.test(t)) return 'homeowner';
  return '';
}
/* pre-filled when the lead (or its customer) already says */
function kindOfLead(l, cu){
  l = obj(l); cu = obj(cu);
  if (KINDS.some(function(x){ return x[0] === s(l.custKind); })) return s(l.custKind);
  var k = kindFromWords([l.customerType, l.clientType].join(' ')) || kindFromWords([cu.type, cu.customerType, cu.clientType, cu.category].join(' '));
  if (k) return k;
  if (l.isInsurance === true || s(l.claimNumber) || s(l.claimNo) || s(l.claimId)) return 'insurance';
  if (low(l.portalStyle) === 'gc' || l.gcJob === true || low(l.hiredBy) === 'gc' || l.hiredByGC === true) return 'gc';
  if (low(l.portalStyle) === 'home' || low(l.portalStyle) === 'homeowner') return 'homeowner';
  return kindFromWords([l.leadKind, l.type, l.projectType].join(' '));
}

/* ── the type of work: the Leads type list (patch LEADS LEAD_TYPES), the trades in it ── */
var NOT_TRADE = /^(insurance claim|residential|commercial|industrial|government|bid invitation)$/i;
var TRADE_FALLBACK = ['Roofing', 'Restoration – Water', 'Restoration – Fire', 'Restoration – Storm', 'Mitigation', 'Environmental', 'Remodel', 'Other'];
function trades(){ var L = []; try { L = (W._gcLeadTypes && Array.isArray(W._gcLeadTypes.list)) ? W._gcLeadTypes.list.slice() : []; } catch (e) {} L = L.filter(function(t){ return s(t) && !NOT_TRADE.test(s(t)); }); return L.length ? L : TRADE_FALLBACK.slice(); }
var TRADE_WORDS = [[/roof|shingle|gutter/, 'Roofing'], [/water|flood|leak|burst|pipe/, 'Restoration – Water'], [/fire|smoke|soot/, 'Restoration – Fire'], [/storm|hail|wind|tree/, 'Restoration – Storm'],
  [/mitig|dry.?out/, 'Mitigation'], [/environ|asbestos|mold|mould|lead paint|abatement/, 'Environmental'], [/remodel|renovat|kitchen|bath|addition|reno\b/, 'Remodel']];
function tradeOf(l){
  l = obj(l); var T = trades(), pick = function(v){ v = s(v); return T.filter(function(t){ return low(t) === low(v); })[0] || ''; };
  var own = pick(l.trade) || pick(l.workType); if (own) return own;
  try { if (W._gcLeadTypes && W._gcLeadTypes.of) { var of = W._gcLeadTypes.of(l) || []; for (var i = 0; i < of.length; i++) { var p = pick(of[i]); if (p) return p; } } } catch (e) {}
  var t = low([l.type, l.projectType, l.jobType, l.leadKind].join(' '));
  for (var j = 0; j < TRADE_WORDS.length; j++) if (TRADE_WORDS[j][0].test(t)) { var q = pick(TRADE_WORDS[j][1]); if (q) return q; }
  return '';
}

/* ── the address: "123 Main St, Memphis, TN 38103" → parts ── */
function parseAddr(a){
  a = s(a).replace(/\s+/g, ' '); var out = { street: '', city: '', state: '', zip: '' }; if (!a) return out;
  var m = /[\s,]*\b(\d{5})(?:-\d{4})?\s*(?:,?\s*(?:usa|us|united states))?\s*$/i.exec(a); if (m) { out.zip = m[1]; a = a.slice(0, m.index); }
  var m2 = /[\s,]+([A-Za-z]{2})\s*,?\s*$/.exec(a); if (m2 && /^(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc)$/i.test(m2[1])) { out.state = m2[1].toUpperCase(); a = a.slice(0, m2.index); }
  var parts = a.split(',').map(s).filter(Boolean);
  if (parts.length >= 2) { out.street = parts[0]; out.city = parts.slice(1).join(', '); } else out.street = parts[0] || '';
  return out;
}
function joinAddr(v){ var tail = [s(v.state), s(v.zip)].filter(Boolean).join(' '); return [s(v.street), s(v.city), tail].filter(Boolean).join(', '); }

/* ── what the lead already has → the panel's values ── */
function splitName(n){ n = s(n).replace(/\s+/g, ' '); if (!n || /^google lsa caller|^\(?\d{3}\)?[\s.-]?\d{3}/i.test(n) || /@/.test(n)) return { first: '', last: '' }; var p = n.split(' '); return { first: p[0] || '', last: p.length > 1 ? p.slice(1).join(' ') : '' }; }
function fromLead(l){
  l = obj(l); var cu = obj(custOf(l)), c = obj(l.contact), ex = obj(l.leadExtra), k = kindOfLead(l, cu);
  var nm = (s(l.firstName) || s(l.lastName)) ? { first: s(l.firstName), last: s(l.lastName) } : splitName(s(l.contactName) || s(c.name) || s(l.client) || s(cu.firstName && (cu.firstName + ' ' + s(cu.lastName))) || s(cu.name));
  var company = s(l.company) || s(l.companyName) || s(l.gc) || s(l.gcName) || (biz(k) ? s(l.client) || s(cu.company) || s(cu.name) : s(cu.company));
  var phone = [l.phone, l.clientPhone, l.mobile, l.cell, l.contactPhone, c.phone, ex.phone, ex.smsFrom, l.smsFrom, l.gcPhone, cu.mobile, cu.cell, cu.phone].map(ph10).filter(Boolean)[0] || '';
  var email = [l.email, l.clientEmail, l.contactEmail, c.email, l.gcEmail, cu.email].map(s).filter(okEmail)[0] || '';
  var pa = parseAddr(s(l.address) || s(l.jobAddress) || s(l.siteAddress) || s(c.address) || s(cu.address));
  return { kind: k, first: nm.first, last: nm.last, company: company, phone: phone ? tidy(phone) : '', email: email,
    street: s(l.street) || pa.street, city: s(l.city) || pa.city, state: s(l.state) || pa.state, zip: s(l.zip) || s(l.postalCode) || pa.zip, trade: tradeOf(l) };
}

/* ── the check: only what the portal and the papers need ── */
var CO_WORD = /\b(inc|llc|l\.l\.c|corp|corporation|company|ltd|lp|llp|pllc|holdings|enterprises|construction|contractors|contracting|builders|properties|realty|apartments|hoa|associates|association|ministries|university|city of)\b/i, CO_WORD3 = /\S+ \S+ .*\b(church|schools?|academy|college|hospital|clinic|hotel|county|authority|department)\b/i;   /* the second list are also last names: only in a longer name */
/* a company's name with no type picked: Commercial / GC, so nothing treats it as a homeowner */
function settle(v){ v = Object.assign({}, obj(v)); if (!v.kind && (s(v.company) || CO_WORD.test(fullOf(v)) || CO_WORD3.test(fullOf(v)))) { v.kind = 'gc'; v.company = s(v.company) || fullOf(v); v.first = ''; v.last = ''; } return v; }
function two(v){ return !!s(v.first) && !!s(v.last); }
function fullOf(v){ return [s(v.first), s(v.last)].filter(Boolean).join(' '); }
/* an appointment (patch BOOKTHREE): a name, a phone or an e-mail, the street. What is typed is still checked. */
function checkBook(v){
  v = obj(v); var miss = [], pOk = !!ph10(v.phone), eOk = okEmail(v.email);
  if (!fullOf(v) && !s(v.company)) miss.push({ k: 'name', t: 'name' });
  if (s(v.phone) && !pOk) miss.push({ k: 'phone', t: 'a 10-digit phone number' });
  if (s(v.email) && !eOk) miss.push({ k: 'email', t: 'a valid e-mail' });
  if (!s(v.phone) && !s(v.email)) miss.push({ k: 'contact', t: 'phone' });
  if (!okStreet(v.street)) miss.push({ k: 'street', t: 'address' });
  if (s(v.zip) && !okZip(v.zip)) miss.push({ k: 'zip', t: 'a 5-digit ZIP' });
  return { ok: !miss.length, missing: miss, book: true };
}
function check(v, path){
  if (path === 'sendpm' || path === 'field') return checkBook(v);
  v = obj(v); var miss = [];
  if (!KINDS.some(function(x){ return x[0] === v.kind; })) miss.push({ k: 'kind', t: 'customer type' });
  if (biz(v.kind)) { if (!s(v.company)) miss.push({ k: 'name', t: 'company name' }); }
  else if (!s(v.first) || !s(v.last)) miss.push({ k: 'name', t: !s(v.first) && !s(v.last) ? 'first and last name' : !s(v.first) ? 'first name' : 'last name' });
  var pOk = !!ph10(v.phone), eOk = okEmail(v.email), pBad = !!s(v.phone) && !pOk, eBad = !!s(v.email) && !eOk;
  if (pBad) miss.push({ k: 'phone', t: 'a 10-digit mobile number' });
  if (eBad) miss.push({ k: 'email', t: 'a valid e-mail' });
  if (!pOk && !eOk && !pBad && !eBad) miss.push({ k: 'contact', t: 'mobile phone or e-mail' });
  if (!okStreet(v.street)) miss.push({ k: 'street', t: 'street address' });
  if (!s(v.city)) miss.push({ k: 'city', t: 'city' });
  if (!okZip(v.zip)) miss.push({ k: 'zip', t: s(v.zip) ? 'a 5-digit ZIP' : 'ZIP' });
  if (!s(v.trade)) miss.push({ k: 'trade', t: 'type of work' });
  return { ok: !miss.length, missing: miss };
}
function reason(c){ return c.ok ? (c.book ? '✓ Ready to book.' : '✓ Everything the portal and papers need is here.') : (c.book ? 'Still needed: ' : 'Booking is off until you add: ') + c.missing.map(function(m){ return m.t; }).join(', ') + '.'; }

/* ── writing back: the lead (field by field, stamped in _fe; never a blank) and its customer (empty fields only) ── */
function fe(x, k, v, at, by){ var f = Object.assign({}, obj(x._fe)); f[k] = { v: v, at: at, by: by }; x._fe = f; }
function leadChanges(l, v){
  l = obj(l); var ch = {}, k = v.kind, put = function(f, val){ val = typeof val === 'boolean' ? val : s(val); if (val === '' || val == null) return; if (typeof val === 'boolean' ? l[f] !== val : s(l[f]) !== val) ch[f] = val; };
  if (k) { put('custKind', k); put('customerType', kindLabel(k)); put('clientType', kindLabel(k));
    put('portalStyle', k === 'gc' ? 'gc' : k === 'pm' ? 'pm' : 'home');
    if (k === 'insurance') put('isInsurance', true);
    if (k === 'pm' && !s(l.category)) put('category', 'Property management'); }
  var full = fullOf(v);
  if (biz(k)) { v = Object.assign({}, v, { company: s(v.company) || full }); put('company', v.company); put('client', v.company); if (full) put('contactName', full); }
  else if (full) { put('firstName', v.first); put('lastName', v.last); if (two(v) || !s(l.client)) put('client', full); if (two(v) || !s(l.contactName)) put('contactName', full); }   /* one name never takes the place of a full one */
  if (!s(l.name) && (biz(k) ? s(v.company) : full)) put('name', biz(k) ? v.company : full);
  if (ph10(v.phone) && ph10(l.phone) !== ph10(v.phone)) put('phone', tidy(v.phone));
  if (okEmail(v.email) && low(l.email) !== low(v.email)) put('email', s(v.email));
  put('street', v.street); put('city', v.city); put('state', s(v.state).toUpperCase()); put('zip', v.zip);
  var cur = parseAddr(l.address), want = joinAddr(v);
  if (okStreet(v.street) && (low(cur.street) !== low(v.street) || low(cur.city) !== low(v.city) || (s(v.zip) && cur.zip !== s(v.zip)))) put('address', want);
  if (s(v.trade)) { put('trade', v.trade); put('workType', v.trade);
    /* the lead's own type only when it has none — and never one the server would read as insurance for a customer picked as not insurance */
    if (!s(l.type) && !(k && k !== 'insurance' && /insur|claim|mitig|restor|water|fire|smoke|flood|mold|storm|hail/i.test(v.trade))) put('type', v.trade); }
  return ch;
}
function custChanges(c, v){
  c = obj(c); var ch = {}, k = v.kind, fill = function(f, val){ val = s(val); if (val && !s(c[f])) ch[f] = val; };
  if (k) { if (low(c.type) !== low(kindLabel(k))) ch.type = kindLabel(k); if (low(c.customerType) !== low(kindLabel(k))) ch.customerType = kindLabel(k); }
  if (biz(k)) { fill('company', s(v.company) || fullOf(v)); fill('name', s(v.company) || fullOf(v)); }
  else { fill('firstName', v.first); fill('lastName', v.last); fill('name', fullOf(v)); }
  if (ph10(v.phone) && !ph10(c.phone) && !ph10(c.mobile) && !ph10(c.cell)) ch.phone = tidy(v.phone);
  if (okEmail(v.email)) fill('email', v.email);
  if (okStreet(v.street) && !s(c.address)) ch.address = joinAddr(v);
  fill('city', v.city); fill('state', s(v.state).toUpperCase()); fill('zip', v.zip);
  return ch;
}
/* these are this person's own saves (a booking tap): the screen-hold (ONLYYOU) parks a list change made more than a moment after a
   tap, and keeps only the last one — so they are marked as the person's save while they go in (the way GrayCo Field's own save does) */
var MS_N = 0;
function manualOn(){ MS_N++; try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} }
function manualOff(){ later(function(){ if (--MS_N <= 0) { MS_N = 0; try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} } }, 1500); }
function mine(f){ manualOn(); try { return f(); } finally { manualOff(); } }
function saveLead(id, fn2){ return mine(function(){ return saveLead0(id, fn2); }); }
function saveLead0(id, fn2){
  var H = W._gcLeadsHub;
  /* this page's list now (LEADSTICK's way), so the button's own code reads the new values at once */
  try { var cl = W._crm && W._crm.leads; if (Array.isArray(cl)) W._crm.leads = cl.map(function(x){ if (!x || s(x.id) !== s(id)) return x; var c = Object.assign({}, x); fn2(c); return c; }); } catch (e) {}
  if (H && typeof H.patchLead === 'function') return Promise.resolve(H.patchLead(id, function(l){ return fn2(l); })).then(function(ok){ return ok !== false; }, function(){ return false; });
  if (typeof W._setLeads !== 'function') return Promise.resolve(false);
  try { W._setLeads(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(l){ if (!l || s(l.id) !== s(id)) return l; var c = Object.assign({}, l); fn2(c); c.updatedAt = nowIso(); return c; }); }); } catch (e) { return Promise.resolve(false); }
  return Promise.resolve(true);
}
function saveCust(id, ch, at, by){ return mine(function(){ return saveCust0(id, ch, at, by); }); }
function saveCust0(id, ch, at, by){
  if (typeof W._setCustomers !== 'function' || !Object.keys(ch).length) return false;
  var f = function(c){ var o = Object.assign({}, c, ch, { updatedAt: at }); Object.keys(ch).forEach(function(k){ fe(o, k, ch[k], at, by); }); return o; };
  try { if (W._crm && Array.isArray(W._crm.customers)) W._crm.customers = W._crm.customers.map(function(c){ return c && s(c.id) === s(id) ? f(c) : c; }); } catch (e) {}
  try { W._setCustomers(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(c){ return c && s(c.id) === s(id) ? f(c) : c; }); }); } catch (e) { return false; }
  try { if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty(['customers']); } catch (e) {}
  return true;
}
/* → { changed, fields, promise } */
function writeBack(leadId, v, skip, why){
  var l = leadById(leadId); if (!l) return { changed: false, fields: [], promise: Promise.resolve(false) };
  var at = nowIso(), by = myName(), ch = leadChanges(l, v), fields = Object.keys(ch), cu = custOf(l), cch = cu ? custChanges(cu, v) : {};
  if (!fields.length && !skip && !Object.keys(cch).length) return { changed: false, fields: [], promise: Promise.resolve(true) };
  STATS.writes++;
  var p = saveLead(s(l.id), function(x){
    Object.keys(ch).forEach(function(k){ x[k] = ch[k]; fe(x, k, ch[k], at, by); });
    x.apptInfoAt = at; x.apptInfoBy = by;
    if (cu && !s(x.customerId)) x.customerId = s(cu.id);
    var a = arr(x.activity).slice();
    if (fields.length) a.push({ id: 'APPTINFO_' + at, type: 'apptinfo', text: '✅ Before you book' + (why ? ' (' + why + ')' : '') + ': ' + fields.filter(function(f){ return !/^(_fe|clientType|custKind)$/.test(f); }).map(function(f){ return f + ' ' + (f === 'isInsurance' ? 'yes' : s(ch[f])).slice(0, 60); }).join(' · '), at: at, by: by });
    if (skip) { a.push({ id: 'APPTINFO_SKIP_' + at, type: 'apptinfo_skip', text: '⚠ Booked anyway without: ' + skip.missing.join(', ') + ' — reason: ' + skip.reason, at: at, by: by });
      x.apptInfoSkip = arr(x.apptInfoSkip).concat([{ at: at, by: by, byEmail: myEmail(), reason: skip.reason, missing: skip.missing, path: skip.path }]).slice(-20); }
    x.activity = a.slice(-200);
  });
  if (cu && Object.keys(cch).length) saveCust(cu.id, cch, at, by);
  LOG.push({ at: at, lead: s(l.id), fields: fields, cust: cu ? Object.keys(cch) : [], skip: skip || null }); LOG = LOG.slice(-40);
  return { changed: true, fields: fields, promise: p };
}

/* ── the panel ── */
var CSS = [
  '.gcai{margin:10px 0;padding:12px;border:1px solid #d1d5db;border-left:4px solid #16a34a;border-radius:12px;background:#fff;color:#1f2937;font:15px/1.35 Inter,-apple-system,Arial,sans-serif;box-sizing:border-box;max-width:100%;text-align:left}',
  '.gcai *{box-sizing:border-box}.gcai.bad{border-left-color:#d97706}',
  '.gcai-h{font-weight:800;font-size:16px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline}.gcai-h small{font-weight:500;font-size:12.5px;color:#4b5563}',
  '.gcai-r{margin-top:8px;padding:6px 8px;border-radius:10px;border:1px solid transparent}.gcai-r>label,.gcai-r>.gcai-l{display:block;font-weight:700;font-size:13px;color:#374151;margin-bottom:3px}',
  '.gcai-r.miss{border-color:#fca5a5;background:#fef2f2}.gcai-r.miss>label::after,.gcai-r.miss>.gcai-l::after{content:" — needed";color:#b91c1c;font-weight:800}',
  '.gcai-g{display:flex;flex-wrap:wrap;gap:6px}.gcai-g>*{flex:1 1 140px;min-width:0}.gcai-g>.gcai-st{flex:0 0 64px}.gcai-g>.gcai-zip{flex:0 1 110px}',
  '.gcai input,.gcai select{width:100%;min-height:44px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#111827;font:16px Inter,-apple-system,Arial,sans-serif}',
  '.gcai input.e,.gcai select.e{border:2px solid #dc2626;background:#fffafa}',
  '.gcai-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px}',
  '.gcai-k button{min-height:44px;padding:6px 8px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#1f2937;font:700 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer;text-align:center}',
  '.gcai-k button[aria-pressed="true"]{border:2px solid #15803d;background:#dcfce7;color:#14532d}',
  '.gcai-n{font-size:12.5px;color:#4b5563;margin-top:3px}',
  '.gcai-later{margin-top:8px;padding:8px 10px;border-radius:10px;background:#f9fafb;border:1px dashed #d1d5db;font-size:13px;color:#374151}',
  '.gcai-why{margin-top:8px;font-weight:800;font-size:14px;color:#b45309}.gcai-why.ok{color:#15803d}',
  '.gcai-any{margin-top:8px;font-size:13px}.gcai-any>button{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #d97706;background:#fffbeb;color:#92400e;font:700 13.5px Inter,-apple-system,Arial,sans-serif;cursor:pointer}',
  '.gcai-any .gcai-g{margin-top:6px;align-items:stretch}.gcai-any .gcai-g>button{flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #b45309;background:#b45309;color:#fff;font:800 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer}',
  '.gcai-any .gcai-g>button[disabled]{opacity:.5;cursor:default}',
  '[data-gcai-off]{opacity:.55;cursor:not-allowed!important}',
  '.gcai-sub{margin-top:10px;font-weight:700;font-size:13px;color:#4b5563}',
  '.gcai-hid{display:none!important}'
].join('\n');
function css(){ if (D.getElementById('gcai-css')) return; var st = D.createElement('style'); st.id = 'gcai-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }

var PANELS = {};   /* key → { key, path, leadId, v, skip, open (Book anyway box), reason } */
function stateFor(key, path, leadId, seed){
  var P = PANELS[key];
  if (!P) { P = PANELS[key] = { key: key, path: path, leadId: s(leadId), v: seed || {}, skip: null, open: false, reason: '' }; STATS.panels++; }
  return P;
}
function rowCls(c, k){ return c.missing.some(function(m){ return m.k === k || (k === 'contact' && (m.k === 'phone' || m.k === 'email')); }) ? ' miss' : ''; }
function inp(P, f, ph, extra, bad){ return '<input data-gcai-f="' + f + '" value="' + esc(P.v[f]) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"' + (bad ? ' class="e"' : '') + (extra || '') + '>'; }
function rowKind(P, c, note){
  return '<div class="gcai-r' + rowCls(c, 'kind') + '" data-gcai-row="kind"><div class="gcai-l">Customer type</div><div class="gcai-k" role="group" aria-label="Customer type">'
    + KINDS.map(function(k){ return '<button type="button" data-gcai-kind="' + k[0] + '" aria-pressed="' + (P.v.kind === k[0]) + '">' + k[1] + ' ' + k[2] + '</button>'; }).join('')
    + '</div>' + (note ? '<div class="gcai-n">' + note + '</div>' : '') + '</div>';
}
function rowTrade(P, c, bad){
  var v = P.v, T = trades(); if (s(v.trade) && T.indexOf(v.trade) < 0) T = [v.trade].concat(T);
  return '<div class="gcai-r' + rowCls(c, 'trade') + '" data-gcai-row="trade"><label for="gcai-t-' + esc(P.key) + '">Type of work</label><select id="gcai-t-' + esc(P.key) + '" data-gcai-f="trade"' + (bad ? ' class="e"' : '') + '><option value="">— pick the work —</option>'
    + T.map(function(t){ return '<option' + (t === v.trade ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div>';
}
/* patch BOOKTHREE: the appointment's own panel: three things, then what can wait */
function htmlBook(P){
  var v = P.v, c = check(v, P.path), has = function(k){ return c.missing.some(function(m){ return m.k === k; }); };
  var h = '<div class="gcai-h">✅ Before you book <small>name, phone and address are enough</small></div>';
  if (biz(v.kind)) h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><label>Company</label>' + inp(P, 'company', 'Company name', ' autocomplete="organization"', has('name')) + '</div>';
  else h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><div class="gcai-l">Name</div><div class="gcai-g">' + inp(P, 'first', 'First name', ' autocomplete="given-name"', has('name')) + inp(P, 'last', 'Last name', ' autocomplete="family-name"', has('name')) + '</div></div>';
  h += '<div class="gcai-r' + rowCls(c, 'contact') + '" data-gcai-row="contact"><div class="gcai-l">Phone (or e-mail)</div><div class="gcai-g">'
    + inp(P, 'phone', 'Mobile phone', ' type="tel" inputmode="tel" autocomplete="tel"', has('phone') || has('contact')) + inp(P, 'email', 'E-mail', ' type="email" inputmode="email" autocomplete="email"', has('email')) + '</div></div>';
  h += '<div class="gcai-r' + (has('street') || has('zip') ? ' miss' : '') + '" data-gcai-row="addr"><div class="gcai-l">Address</div>' + inp(P, 'street', 'Street (123 Main St)', ' autocomplete="address-line1"', has('street'))
    + '<div class="gcai-g" style="margin-top:6px">' + inp(P, 'city', 'City', ' autocomplete="address-level2"') + '<span class="gcai-st">' + inp(P, 'state', 'ST', ' maxlength="2" autocomplete="address-level1"') + '</span><span class="gcai-zip">' + inp(P, 'zip', 'ZIP', ' inputmode="numeric" maxlength="10" autocomplete="postal-code"', has('zip')) + '</span></div></div>';
  h += '<div class="gcai-why' + (c.ok ? ' ok' : '') + '" data-gcai-why role="status" aria-live="polite">' + esc(P.skip ? '⚠ Booking anyway (' + P.skip.reason + ') — logged on the lead.' : reason(c)) + '</div>';
  h += '<div class="gcai-sub" data-gcai-wait>If you know it now. If not, it is asked at the visit:</div>' + rowKind(P, c) + rowTrade(P, c);
  return h;
}
/* patch BOOKTHREE: the appointment is opened again: what is still missing, nothing else (✓ Save changes keeps it) */
function askOf(v){ var a = []; if (!s(v.kind)) a.push('kind'); if (!biz(v.kind) && !(s(v.first) && s(v.last))) a.push('name'); if (!ph10(v.phone) || !okEmail(v.email)) a.push('contact'); if (!okStreet(v.street) || !s(v.city) || !okZip(v.zip)) a.push('addr'); if (!s(v.trade)) a.push('trade'); return a; }
function htmlVisit(P){
  var v = P.v, c = { missing: [] }, has = function(k){ return P.ask.indexOf(k) >= 0; }, h = '<div class="gcai-h">🏠 Ask at the visit <small>still missing for this customer</small></div>';
  if (has('kind')) h += rowKind(P, c);
  if (has('name')) h += '<div class="gcai-r" data-gcai-row="name"><div class="gcai-l">Name</div><div class="gcai-g">' + inp(P, 'first', 'First name', ' autocomplete="given-name"') + inp(P, 'last', 'Last name', ' autocomplete="family-name"') + '</div></div>';
  if (has('contact')) h += '<div class="gcai-r" data-gcai-row="contact"><div class="gcai-l">Phone and e-mail</div><div class="gcai-g">' + inp(P, 'phone', 'Mobile phone', ' type="tel" inputmode="tel" autocomplete="tel"') + inp(P, 'email', 'E-mail', ' type="email" inputmode="email" autocomplete="email"') + '</div></div>';
  if (has('addr')) h += '<div class="gcai-r" data-gcai-row="addr"><div class="gcai-l">Address</div>' + inp(P, 'street', 'Street (123 Main St)', ' autocomplete="address-line1"') + '<div class="gcai-g" style="margin-top:6px">' + inp(P, 'city', 'City', ' autocomplete="address-level2"') + '<span class="gcai-st">' + inp(P, 'state', 'ST', ' maxlength="2" autocomplete="address-level1"') + '</span><span class="gcai-zip">' + inp(P, 'zip', 'ZIP', ' inputmode="numeric" maxlength="10" autocomplete="postal-code"') + '</span></div></div>';
  if (has('trade')) h += rowTrade(P, c);
  return h + '<div class="gcai-n">Fill in what you find out, then tap ✓ Save changes.</div>';
}
function html(P){
  if (P.path === 'visit') return htmlVisit(P); if (P.path !== 'convert') return htmlBook(P);
  var v = P.v, c = check(v, P.path), has = function(k){ return c.missing.some(function(m){ return m.k === k; }); };
  var h = '<div class="gcai-h">✅ Before you book <small>only what the customer’s portal and papers need</small></div>';
  h += '<div class="gcai-r' + rowCls(c, 'kind') + '" data-gcai-row="kind"><div class="gcai-l">Customer type</div><div class="gcai-k" role="group" aria-label="Customer type">'
    + KINDS.map(function(k){ return '<button type="button" data-gcai-kind="' + k[0] + '" aria-pressed="' + (v.kind === k[0]) + '">' + k[1] + ' ' + k[2] + '</button>'; }).join('')
    + '</div><div class="gcai-n">Decides their portal and their papers.</div></div>';
  if (biz(v.kind)) h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><label>' + (v.kind === 'pm' ? 'Company (property manager)' : 'Company') + '</label>' + inp(P, 'company', 'Company name', ' autocomplete="organization"', has('name')) + '</div>';
  else h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><div class="gcai-l">Customer name</div><div class="gcai-g">' + inp(P, 'first', 'First name', ' autocomplete="given-name"', has('name') && !s(v.first)) + inp(P, 'last', 'Last name', ' autocomplete="family-name"', has('name') && !s(v.last)) + '</div></div>';
  h += '<div class="gcai-r' + rowCls(c, 'contact') + '" data-gcai-row="contact"><div class="gcai-l">Mobile phone or e-mail</div><div class="gcai-g">'
    + inp(P, 'phone', 'Mobile phone', ' type="tel" inputmode="tel" autocomplete="tel"', has('phone') || has('contact')) + inp(P, 'email', 'E-mail', ' type="email" inputmode="email" autocomplete="email"', has('email') || has('contact'))
    + '</div><div class="gcai-n">At least one — their portal link goes there.</div></div>';
  h += '<div class="gcai-r' + (has('street') || has('city') || has('zip') ? ' miss' : '') + '" data-gcai-row="addr"><div class="gcai-l">Job address</div>' + inp(P, 'street', 'Street (123 Main St)', ' autocomplete="address-line1"', has('street'))
    + '<div class="gcai-g" style="margin-top:6px">' + inp(P, 'city', 'City', ' autocomplete="address-level2"', has('city')) + '<span class="gcai-st">' + inp(P, 'state', 'ST', ' maxlength="2" autocomplete="address-level1"') + '</span><span class="gcai-zip">' + inp(P, 'zip', 'ZIP', ' inputmode="numeric" maxlength="10" autocomplete="postal-code"', has('zip')) + '</span></div></div>';
  var T = trades(); if (s(v.trade) && T.indexOf(v.trade) < 0) T = [v.trade].concat(T);
  h += '<div class="gcai-r' + rowCls(c, 'trade') + '" data-gcai-row="trade"><label for="gcai-t-' + esc(P.key) + '">Type of work</label><select id="gcai-t-' + esc(P.key) + '" data-gcai-f="trade"' + (has('trade') ? ' class="e"' : '') + '><option value="">— pick the work —</option>'
    + T.map(function(t){ return '<option' + (t === v.trade ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="gcai-later">⏳ <b>Can be filled later or by the customer:</b> insurance company · claim # · adjuster · HOA · colors · gate code … — ask for them with 📎 <b>We need from you</b> in their portal.</div>';
  h += '<div class="gcai-why' + (c.ok ? ' ok' : '') + '" data-gcai-why role="status" aria-live="polite">' + esc(P.skip ? '⚠ Booking anyway (' + P.skip.reason + ') — logged on the lead.' : reason(c)) + '</div>';
  if (!c.ok && !P.skip && isOwnerAdmin()) h += '<div class="gcai-any" data-gcai-anybox>' + (P.open
    ? '<div>Owner / admin: book without these — say why (it is logged on the lead).</div><div class="gcai-g"><input data-gcai-reason placeholder="Reason (e.g. customer only gave a first name)" value="' + esc(P.reason) + '" aria-label="Reason"><button type="button" data-gcai-go' + (s(P.reason).length < 3 ? ' disabled' : '') + '>Book anyway</button><button type="button" data-gcai-x style="background:#fff;color:#374151;border-color:#cbd5e1">Back</button></div>'
    : '<button type="button" data-gcai-any>Book anyway…</button>') + '</div>';
  return h;
}

/* ── where each path's panel and book button are ── */
var PATHS = {
  sendpm: { btn: '#gc-spm-land [data-spm-saveappt]', label: 'the lead window' },
  field: { btn: '[data-pmf-a="save"]', label: 'GrayCo Field 📅 New appointment' },
  convert: { btn: '#gcl-drawer [data-d="convert"]', label: '＋ Make it a project' }
};
function landLeadId(){ try { return s(W._gcSendPm && W._gcSendPm.state().land.id); } catch (e) { return ''; } }
function drawerLeadId(){ try { return s(W._gcLeadsHub && W._gcLeadsHub.ui().open); } catch (e) { return ''; } }
var SEQ = 0;
function sheetKey(o){ if (!o.__gcaiK) o.__gcaiK = 'f' + (++SEQ); return o.__gcaiK; }
/* the field sheet's appointment form: { o, key, w: 'l:<id>' | 'new' | other, isNew } */
function fieldCtx(o){
  if (!o || !o.__pmf || o.__pmf.kind !== 'appt') return null;
  var sel = o.querySelector('select[data-f="with"]'), w = sel ? s(sel.value) : '';
  return { o: o, isNew: !o.__pmf.x, w: w, leadId: /^l:/.test(w) ? w.slice(2) : '', fresh: w === 'new' };
}
function fieldKey(fc){ return fc.fresh ? 'new:' + sheetKey(fc.o) : 'lead:' + fc.leadId + ':' + sheetKey(fc.o); }
/* the new-customer boxes of the field form: the panel fills them (they are hidden while the panel shows) */
var NEWC = ['cname', 'cphone', 'cemail', 'caddr'];
function newcSeed(o){ var g = function(f){ var el = o.querySelector('[data-f="' + f + '"]'); return el ? s(el.value) : ''; }; var nm = splitName(g('cname')), pa = parseAddr(g('caddr'));
  return { kind: '', first: nm.first, last: nm.last, company: '', phone: g('cphone'), email: g('cemail'), street: pa.street, city: pa.city, state: pa.state, zip: pa.zip, trade: '' }; }
function mirrorNewc(o, P){
  var v = P.v, set = function(f, val){ var el = o.querySelector('[data-f="' + f + '"]'); if (!el || el.value === val) return; el.value = val; try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} };
  set('cname', biz(v.kind) ? s(v.company) || fullOf(v) : fullOf(v)); set('cphone', s(v.phone)); set('cemail', s(v.email)); set('caddr', joinAddr(v));
}
function hideNewc(o, on){ NEWC.forEach(function(f){ var el = o.querySelector('[data-f="' + f + '"]'); if (el) el.classList.toggle('gcai-hid', !!on); }); var hint = o.querySelector('[data-f="newc"] .gc-pmf-hint:not([data-f])'); if (hint) hint.classList.toggle('gcai-hid', !!on); }

function gateBtn(btn, P){
  if (!btn || P.path === 'visit') return; var c = check(P.v, P.path), off = !c.ok && !P.skip;
  if (off) { btn.disabled = true; btn.setAttribute('data-gcai-off', '1'); btn.setAttribute('title', reason(c)); btn.setAttribute('aria-describedby', 'gcai-why-' + P.key); }
  else if (btn.hasAttribute('data-gcai-off')) { btn.disabled = false; btn.removeAttribute('data-gcai-off'); btn.removeAttribute('title'); btn.removeAttribute('aria-describedby'); }
}
function ungateBtn(btn){ if (btn && btn.hasAttribute('data-gcai-off')) { btn.disabled = false; btn.removeAttribute('data-gcai-off'); btn.removeAttribute('title'); btn.removeAttribute('aria-describedby'); } }
/* the panel element for P, placed by place(el); kept across the host's redraws (same values, same focus) */
function mount(P, host, place, btn){
  css();
  var el = host.querySelector('.gcai[data-gcai="' + P.key + '"]');
  if (!el) {
    var oldEl = host.querySelector('.gcai'); if (oldEl) oldEl.remove();
    el = D.createElement('section'); el.className = 'gcai'; el.setAttribute('data-gcai', P.key); el.setAttribute('aria-label', 'Before you book');
    paint(el, P); place(el); wire(el);
    if (P.focus && (!D.activeElement || D.activeElement === D.body)) { var f = el.querySelector(P.focus); if (f) { try { f.focus(); if (P.caret != null && f.setSelectionRange) f.setSelectionRange(P.caret, P.caret); } catch (e) {} } }
  }
  el.__btn = btn; el.__P = P;
  gateBtn(btn, P);
  return el;
}
function paint(el, P){ var c = P.path === 'visit' ? { ok: true } : check(P.v, P.path); el.innerHTML = html(P); el.classList.toggle('bad', !c.ok); var w = el.querySelector('[data-gcai-why]'); if (w) w.id = 'gcai-why-' + P.key; }
/* light refresh on typing: classes, the reason line, the button — the boxes are not redrawn (focus stays) */
function refresh(el){
  var P = el.__P; if (!P || P.path === 'visit') return; var c = check(P.v, P.path), has = function(k){ return c.missing.some(function(m){ return m.k === k; }); };
  el.classList.toggle('bad', !c.ok);
  var rows = { kind: has('kind'), name: has('name'), contact: has('contact') || has('phone') || has('email'), addr: has('street') || has('city') || has('zip'), trade: has('trade') };
  Object.keys(rows).forEach(function(k){ var r = el.querySelector('[data-gcai-row="' + k + '"]'); if (r) r.classList.toggle('miss', rows[k]); });
  var bad = { first: has('name') && !s(P.v.first), last: has('name') && !s(P.v.last), company: has('name'), phone: has('phone') || has('contact'), email: has('email') || (has('contact') && !c.book), street: has('street'), city: has('city'), zip: has('zip'), trade: has('trade') };
  Object.keys(bad).forEach(function(f){ var i = el.querySelector('[data-gcai-f="' + f + '"]'); if (i) i.classList.toggle('e', bad[f]); });
  var w = el.querySelector('[data-gcai-why]'); if (w) { w.textContent = P.skip ? '⚠ Booking anyway (' + P.skip.reason + ') — logged on the lead.' : reason(c); w.classList.toggle('ok', c.ok); }
  var any = el.querySelector('[data-gcai-anybox]');
  if (!c.book && (!!any) !== (!c.ok && !P.skip && isOwnerAdmin())) { var a0 = D.activeElement, inEl = a0 && el.contains(a0), fq = inEl && a0.getAttribute('data-gcai-f'), cr = null; try { cr = inEl ? a0.selectionStart : null; } catch (x) {}
    paint(el, P); if (fq) { var nf = el.querySelector('[data-gcai-f="' + fq + '"]'); if (nf) try { nf.focus(); if (cr != null && nf.setSelectionRange) nf.setSelectionRange(cr, cr); } catch (x) {} } }
  gateBtn(el.__btn && el.__btn.isConnected ? el.__btn : findBtn(P), P);
  if (P.path === 'field' && el.__o && /^new:/.test(P.key)) mirrorNewc(el.__o, P);
}
function findBtn(P){
  if (P.path === 'sendpm') return D.querySelector(PATHS.sendpm.btn);
  if (P.path === 'convert') return D.querySelector(PATHS.convert.btn);
  var el = D.querySelector('.gcai[data-gcai="' + P.key + '"]'), o = el && el.closest('.gc-pmf-sheet'); return o ? o.querySelector(PATHS.field.btn) : null;
}
function wire(el){
  el.addEventListener('input', function(e){
    var t = e.target, P = el.__P; if (!P || !t) return;
    if (t.hasAttribute('data-gcai-reason')) { P.reason = t.value; var g = el.querySelector('[data-gcai-go]'); if (g) g.disabled = s(P.reason).length < 3; return; }
    var f = t.getAttribute('data-gcai-f'); if (!f) return;
    P.v[f] = t.value; P.touched = true; P.focus = '[data-gcai-f="' + f + '"]'; try { P.caret = t.selectionStart; } catch (x) { P.caret = null; }
    refresh(el);
  });
  el.addEventListener('change', function(e){ var t = e.target, P = el.__P; var f = t && t.getAttribute && t.getAttribute('data-gcai-f'); if (!P || !f) return; if (P.v[f] !== t.value) P.touched = true; P.v[f] = t.value;
    if (f === 'phone' && ph10(t.value)) { P.v.phone = tidy(t.value); t.value = P.v.phone; }
    if (f === 'state') { P.v.state = s(t.value).toUpperCase(); t.value = P.v.state; }
    refresh(el); syncApptAddr(P); });
  el.addEventListener('focusout', function(){ var P = el.__P; if (P) syncApptAddr(P); });
  el.addEventListener('click', function(e){
    var b = e.target && e.target.closest && e.target.closest('button'); if (!b || !el.contains(b)) return;
    var P = el.__P; if (!P) return;
    if (b.hasAttribute('data-gcai-kind')) { e.preventDefault(); e.stopPropagation(); var k = b.getAttribute('data-gcai-kind'); if (P.path !== 'convert' && P.v.kind === k) k = ''; P.touched = true; P.v.kind = k;
      if (P.path !== 'convert') { if (biz(k) && !s(P.v.company)) P.v.company = fullOf(P.v); else if (!biz(k) && !fullOf(P.v) && s(P.v.company)) { var n1 = splitName(P.v.company); P.v.first = n1.first; P.v.last = n1.last; } }   /* patch BOOKTHREE: the typed name moves along; a second tap takes the type off */
      P.focus = null; paint(el, P); refresh(el); return; }
    if (b.hasAttribute('data-gcai-any')) { e.preventDefault(); e.stopPropagation(); P.open = true; P.focus = '[data-gcai-reason]'; paint(el, P); var r = el.querySelector('[data-gcai-reason]'); if (r) try { r.focus(); } catch (x) {} return; }
    if (b.hasAttribute('data-gcai-x')) { e.preventDefault(); e.stopPropagation(); P.open = false; paint(el, P); return; }
    if (b.hasAttribute('data-gcai-go')) { e.preventDefault(); e.stopPropagation(); if (!isOwnerAdmin() || s(P.reason).length < 3) return;
      P.skip = { reason: s(P.reason).slice(0, 300), missing: check(P.v, P.path).missing.map(function(m){ return m.t; }), path: P.path, at: nowIso(), by: myName() };
      STATS.overrides++; paint(el, P); var btn = findBtn(P); gateBtn(btn, P); if (btn) { try { btn.click(); } catch (x) {} } return; }
  });
}
/* the lead window's appointment address box follows the panel's address (only while it still holds what was put there by itself) */
function syncApptAddr(P){
  if (P.path !== 'sendpm') return; var a = D.querySelector('#gc-spm-land [data-spm-aa]'); if (!a) return;
  var want = joinAddr(P.v); if (!okStreet(P.v.street) || a.value === want) return;
  var l = leadById(P.leadId), was = l ? (s(l.address) + (s(l.city) && low(s(l.address)).indexOf(low(l.city)) < 0 ? ', ' + s(l.city) : '')) : '';
  if (s(a.value) && s(a.value) !== was && s(a.value) !== s(P.lastAa)) return;
  a.value = want; P.lastAa = want; try { a.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
}

/* ── the scan: put the panel where an appointment is being made from a lead ── */
var CONVERT_ASK = {};   /* lead id → the 🚀 Convert tap that was stopped (the panel shows in the drawer) */
function scanLand(){
  var land = D.getElementById('gc-spm-land'); if (!land) return;
  watch(land);
  var form = land.querySelector('[data-spm-f="appt"]'), btn = land.querySelector('[data-spm-saveappt]');
  if (!form || !btn) return;
  var id = landLeadId(), l = leadById(id); if (!l) return;
  var P = stateFor('spm:' + s(l.id), 'sendpm', s(l.id), fromLead(l));
  mount(P, form, function(el){ btn.parentNode.parentNode.insertBefore(el, btn.parentNode); }, btn);
}
function scanField(){
  Array.prototype.forEach.call(D.querySelectorAll('.gc-pmf-sheet'), function(o){
    /* a sheet opened with its lead already picked by code (no change event): look again twice while it settles */
    if (!o.__gcaiSeen && o.getAttribute('data-pmf-sheet') === 'form') { o.__gcaiSeen = 1; watch(o); later(scan, 300); later(scan, 1200); }   /* the form may draw itself again (its lists came in): the panel goes back */
    var fc = fieldCtx(o); if (!fc) return;
    var btn = o.querySelector(PATHS.field.btn), cur = o.querySelector('.gcai');
    var vl = fc.isNew ? null : leadById(o.__pmf.x.leadId);   /* patch BOOKTHREE: the visit */
    if (vl) { var vP = stateFor('visit:' + s(vl.id) + ':' + sheetKey(o), 'visit', s(vl.id), fromLead(vl)); if (!vP.ask) vP.ask = askOf(vP.v);
      if (vP.ask.length) { var va = o.querySelector('[data-f="err"]') || btn; if (va) mount(vP, o, function(el){ va.parentNode.insertBefore(el, va); }, btn); return; } }
    if (!fc.isNew || !(fc.leadId || fc.fresh)) { if (cur) cur.remove(); hideNewc(o, false); ungateBtn(btn); return; }
    var l = fc.leadId ? leadById(fc.leadId) : null; if (fc.leadId && !l) { if (cur) cur.remove(); ungateBtn(btn); return; }
    var P = stateFor(fieldKey(fc), 'field', fc.leadId, fc.fresh ? newcSeed(o) : fromLead(l));
    var anchor = o.querySelector('[data-f="err"]') || btn;
    var el = mount(P, o, function(el){ anchor.parentNode.insertBefore(el, anchor); }, btn); el.__o = o;
    hideNewc(o, fc.fresh); if (fc.fresh) mirrorNewc(o, P);
  });
}
function scanDrawer(){
  var d = D.getElementById('gcl-drawer'); if (!d) return;
  watch(d);
  var id = drawerLeadId(), btn = d.querySelector(PATHS.convert.btn), cur = d.querySelector('.gcai');
  if (!id || !CONVERT_ASK[id] || !btn) { if (cur) cur.remove(); return; }
  var l = leadById(id); if (!l) return;
  var P = stateFor('cv:' + id, 'convert', id, fromLead(l));
  var row = btn.closest('.row') || btn.parentNode;
  var el = mount(P, d, function(el){ row.parentNode.insertBefore(el, row.nextSibling); }, btn);
  /* the button sits in the drawer's folded "More on this lead" part: keep it open while the panel waits */
  var det = el && el.closest('details'); if (det && !det.open) det.open = true;
}
var BUSY = false;
function scan(){ if (BUSY) return; BUSY = true; try { scanLand(); scanField(); scanDrawer(); } catch (e) { try { console.warn('[APPTINFO]', e); } catch (x) {} } BUSY = false; }
var queued = false;
function soon(){ if (queued) return; queued = true; Promise.resolve().then(function(){ queued = false; scan(); }); }
var WATCHED = typeof WeakSet === 'function' ? new WeakSet() : null;
function watch(host){
  if (!WATCHED || WATCHED.has(host) || typeof MutationObserver !== 'function') return; WATCHED.add(host);
  /* the lead window and the drawer redraw by innerHTML: the panel goes straight back with what was typed */
  new MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t && t.closest && t.closest('.gcai')) continue; soon(); return; } }).observe(host, { childList: true, subtree: true });
}
/* the lead window, the field sheets and the lead drawer are children of <body>: watch it (once it is there) */
function watchBody(){ if (typeof MutationObserver !== 'function' || !D.body || D.body.__gcaiW) return !!(D.body && D.body.__gcaiW); D.body.__gcaiW = true;
  new MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes && ms[i].addedNodes.length) { soon(); return; } }).observe(D.body, { childList: true }); soon(); return true; }
if (!watchBody()) D.addEventListener('DOMContentLoaded', watchBody);
/* capture phase: the paths' own handlers may stop the event before it bubbles */
W.addEventListener('change', function(e){ var t = e.target; if (t && t.matches && t.matches('.gc-pmf-sheet select[data-f="with"]')) { later(scan, 0); } }, true);
W.addEventListener('click', function(e){ var t = e.target; if (t && t.closest && t.closest('#gc-spm-land [data-spm-appt],#gc-spm-land [data-spm-fx],#gc-spm-land [data-spm-ak],[data-pfl-use],[data-pmf-a],[data-ps-appt],#gcl-drawer [data-d]')) { watchBody(); later(scan, 0); later(scan, 120); } }, true);

/* ── the guard: a book tap with what is missing stays here; a good one writes the values first ── */
var BYPASS = null;
function pathOfBtn(b){
  if (b.matches(PATHS.sendpm.btn)) { var id = landLeadId(), l = leadById(id); return l ? { path: 'sendpm', P: PANELS['spm:' + s(l.id)] || stateFor('spm:' + s(l.id), 'sendpm', s(l.id), fromLead(l)), leadId: s(l.id) } : null; }
  if (b.matches(PATHS.convert.btn)) { var cid = drawerLeadId(), cl = leadById(cid); if (!cl || jobOfLead(cl)) return null;   /* a lead that is a job already: Convert just opens it */
    var cP = PANELS['cv:' + cid] || stateFor('cv:' + cid, 'convert', cid, fromLead(cl)), cm = check(cP.v, 'convert').missing;
    /* only the phone / e-mail missing: the existing "📇 Add the customer's phone or e-mail first" box (patch CCCONTACT2) asks for it */
    if (!cP.skip && cm.length && W._gcLeadContact && cm.every(function(m){ return m.k === 'contact'; }) && !s(cP.v.phone) && !s(cP.v.email)) return null;
    return { path: 'convert', P: cP, leadId: cid }; }
  var o = b.closest('.gc-pmf-sheet'), fc = o && b.matches(PATHS.field.btn) ? fieldCtx(o) : null;
  if (fc && !fc.isNew) { var vl = leadById(o.__pmf.x.leadId), vP = vl && PANELS['visit:' + s(vl.id) + ':' + sheetKey(o)]; return vP && vP.touched ? { path: 'visit', o: o, P: vP, leadId: s(vl.id) } : null; }   /* patch BOOKTHREE */
  if (!fc || !fc.isNew || !(fc.leadId || fc.fresh)) return null;
  if (fc.leadId && !leadById(fc.leadId)) return null;
  return { path: 'field', o: o, fresh: fc.fresh, P: PANELS[fieldKey(fc)] || stateFor(fieldKey(fc), 'field', fc.leadId, fc.fresh ? newcSeed(o) : fromLead(leadById(fc.leadId))), leadId: fc.leadId };
}
/* patch BOOKTHREE: what was found out at the visit goes on the lead (and the empty fields of its job), then the form's own save goes on */
function saveVisit(e, b, g){
  var v = {}, P = g.P, bad = (s(P.v.phone) && !ph10(P.v.phone) && 'the phone needs 10 digits') || (s(P.v.email) && !okEmail(P.v.email) && 'the e-mail is not complete') || (s(P.v.zip) && !okZip(P.v.zip) && 'the ZIP needs 5 digits');
  if (bad) { stop(e); var er = g.o.querySelector('[data-f="err"]'); if (er) er.textContent = 'Ask at the visit: ' + bad + '.'; return; }
  v = settle(P.v); P.touched = false;
  var wb = writeBack(g.leadId, v, null, 'asked at the visit'), l = leadById(g.leadId), pj = l && ((s(l.pid) && liveProj(l.pid)) || jobOfLead(l));
  if (pj) { var ch = jobFields(pj, l, v, nowIso(), myName()); if (!ch.type && !s(pj.type) && kindType(v.kind)) ch.type = kindType(v.kind); Object.keys(ch).forEach(function(f){ if (/^(leadId|fromLeadId|status|statusLog|graycoOrigin|createdVia)$/.test(f) || OWNF.indexOf(f) >= 0 || (pj[f] != null && s(pj[f]) !== '' && !visitMay(f, pj, v))) delete ch[f]; }); if (Object.keys(ch).length) saveProj(pj.id, ch); }
  if (!wb.changed) return;
  stop(e);
  wb.promise.then(function(){ later(function(){ var nb = g.o.isConnected ? g.o.querySelector(PATHS.field.btn) : null; if (!nb) return; BYPASS = { el: nb, until: Date.now() + 3000 }; nb.disabled = false; try { nb.click(); } catch (x) {} }, 200); });
}
/* a value of the job that the visit may complete: the first name only → the full name, the street only → the whole address */
function visitMay(f, p, v){ var a = low(p[f]); if (/^(client|contactName)$/.test(f)) { var n = low(biz(v.kind) ? s(v.company) : fullOf(v)); return n !== a && (n.indexOf(a + ' ') === 0 || a === low(fullOf(v))); } if (f === 'address') return low(joinAddr(v)).indexOf(a) === 0; if (f === 'type') return !s(p.trade) && s(p.type) === kindType(s(p.custKind)); return false; }
function stop(e){ e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
function guard(e){
  var t = e.target, b = t && t.closest ? t.closest(PATHS.sendpm.btn + ',' + PATHS.convert.btn + ',.gc-pmf-sheet ' + PATHS.field.btn) : null; if (!b) return;
  if (BYPASS && BYPASS.el === b && Date.now() < BYPASS.until) { BYPASS = null; return; }
  var g = pathOfBtn(b); if (!g) return;
  if (g.path === 'visit') return saveVisit(e, b, g);   /* patch BOOKTHREE */
  var P = g.P, c = check(P.v, P.path);
  if (!c.ok && !P.skip) {
    stop(e); STATS.blocked++;
    if (g.path === 'convert') CONVERT_ASK[g.leadId] = true;
    scan();
    var el = D.querySelector('.gcai[data-gcai="' + P.key + '"]');
    if (el) { try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (x) {} var f = el.querySelector('.miss input.e,.miss select.e,.miss button'); if (f) try { f.focus({ preventScroll: true }); } catch (x) {} }
    return;
  }
  STATS.booked++; if (g.path !== 'convert') { P = Object.assign({}, P, { v: settle(P.v) }); }   /* patch BOOKTHREE: a company's name is a company */
  if (g.path === 'field' && g.fresh) {
    /* a new customer: the field form makes the lead (and the customer) from the boxes the panel filled; the rest is written onto it */
    mirrorNewc(g.o, P);
    var tries = 0;
    (function after(){ var nid = s(g.o.getAttribute('data-pfl-lead')); if (nid && leadById(nid)) { writeBack(nid, P.v, P.skip, 'new customer'); P.done = nid; afterBook(nid, P.v, PATHS.field.label + ', new customer'); return; } if (++tries < 12) later(after, 150); })();
    return;
  }
  if (g.path === 'sendpm') syncApptAddr(P);
  if (g.path === 'convert') delete CONVERT_ASK[g.leadId];
  var wb = writeBack(g.leadId, P.v, P.skip, PATHS[g.path].label);
  if (g.path !== 'convert') afterBook(g.leadId, P.v, PATHS[g.path].label);   /* 🚀 Convert makes its job itself (Launch Job) */
  if (!wb.changed) return;
  /* the values are on the lead first; then the same tap goes on (the button's own code reads the lead again) */
  stop(e);
  wb.promise.then(function(){ later(function(){
    var fo = g.path === 'field' ? (g.o.isConnected ? g.o : [].filter.call(D.querySelectorAll('.gc-pmf-sheet'), function(o){ var fc = fieldCtx(o); return fc && fc.isNew && fc.leadId === g.leadId; })[0]) : null;
    var nb = g.path === 'field' ? (fo ? fo.querySelector(PATHS.field.btn) : null) : D.querySelector(PATHS[g.path].btn);
    if (!nb) return; BYPASS = { el: nb, until: Date.now() + 3000 }; nb.disabled = false; try { nb.click(); } catch (x) {}
    /* the lead went up first; the booking the tap made follows it up in the app's own next save (not left for a later round) */
    later(function(){ try { if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty(['leads', 'schedule']); } catch (x) {} }, 1500);
  }, 300); });
}

/* ── owner 12/11: "when you make a first appointment there has to be a job, that creates the job and the link" ──
   After a booking from a lead with no job yet: the job is made in the same step by the Lead Inbox's own lead → job conversion
   (W._gcLeadInbox.createJob — it never makes a second one: the lead's pid / a job with its leadId is reused), then given what the
   panel holds, stage Estimating, and fromLeadId (the customer portal link hangs off the job). LEADSRC / LEADSRC2 read leadId /
   fromLeadId, so it counts as a job converted from that lead: a GrayCo lead unless the lead itself is a PM's own. */
var OWNF = ['commissionSource', 'pmSourced', 'selfGenerated', 'leadIsMine', 'ownLead', 'broughtInBy', 'leadOwner', 'ownLeadClaim', 'createdByPm', 'createdByKind'];
function ownLeadOf(l){ var c = obj(l.ownLeadClaim); return l.ownLead === true || l.leadIsMine === true || l.selfGenerated === true || low(l.commissionSource) === 'self' || (!!c.state && c.state !== 'rejected'); }
function liveProj(id){ id = s(id); return id ? arr(W._crm && W._crm.projects).filter(function(p){ return s(p.id) === id && !p.deleted && !/archiv|deleted/i.test(s(p.status)); })[0] || null : null; }
function booked(id){ var l = leadById(id); return arr(W._crm && W._crm.schedule).some(function(x){ return s(x.leadId) === s(id) && !x.deleted && /appoint|estimate|visit|inspect|walk/i.test(s(x.type) + ' ' + s(x.apptKind)); }) || !!(l && s(l.apptDate)); }
function jobFields(p, l, v, at, by){
  var k = v.kind, ch = {}, put = function(f, val){ if (val === '' || val == null) return; if (typeof val === 'boolean' ? p[f] !== val : s(p[f]) !== s(val)) ch[f] = val; };
  put('fromLeadId', s(l.id)); put('leadId', s(l.id)); if (s(l.customerId) && !s(p.customerId)) put('customerId', s(l.customerId));   /* the lead's customer (CUSTALL links by it — no second customer) */
  if (k) { put('custKind', k); put('customerType', kindLabel(k)); put('clientType', kindLabel(k)); put('portalStyle', k === 'gc' ? 'gc' : k === 'pm' ? 'pm' : 'home');
    put('isInsurance', k === 'insurance'); if (k === 'gc') { put('isCommercial', true); put('gcJob', true); } if (k === 'pm') put('isCommercial', true); }
  var full = fullOf(v), who = biz(k) ? s(v.company) || full : full;
  if (who && (biz(k) || two(v) || !s(p.client))) put('client', who); if (biz(k) && full && full !== who) put('contactName', full); else if (full && !biz(k)) { put('firstName', v.first); put('lastName', v.last); if (two(v) || !s(p.contactName)) put('contactName', full); }
  if (ph10(v.phone)) put('clientPhone', tidy(v.phone)); if (okEmail(v.email)) put('clientEmail', s(v.email));
  if (okStreet(v.street)) { put('address', joinAddr(v)); put('street', v.street); put('city', v.city); put('state', s(v.state).toUpperCase()); put('zip', v.zip); }
  if (s(v.trade)) { put('trade', v.trade); put('workType', v.trade); if (k !== 'insurance') put('type', v.trade); }
  if (/^(bidding|lead|new|)$/i.test(s(p.status))) { put('status', 'estimating'); ch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: 'estimating', at: at, by: by, why: 'first appointment booked from the lead (✅ Before you book)' }]); }
  if (ownLeadOf(l)) OWNF.forEach(function(f){ if (l[f] != null && p[f] == null) ch[f] = l[f]; });
  else if (p.graycoOrigin !== true && !ownLeadOf(p)) ch.graycoOrigin = true;
  if (!s(p.createdVia)) ch.createdVia = 'lead appointment';
  return ch;
}
function kindType(k){ return k === 'homeowner' ? 'Residential Reno' : k === 'insurance' ? 'Insurance Claim' : biz(k) ? 'Commercial Reno' : ''; }
function saveProj(id, ch){ return mine(function(){ return saveProj0(id, ch); }); }
function saveProj0(id, ch){
  var f = function(p){ return p && s(p.id) === s(id) ? Object.assign({}, p, ch, { updatedAt: nowIso() }) : p; };
  try { if (W._crm && Array.isArray(W._crm.projects)) W._crm.projects = W._crm.projects.map(f); } catch (e) {}
  try { if (typeof W._setProjects === 'function') W._setProjects(function(prev){ return (Array.isArray(prev) ? prev : []).map(f); }); } catch (e) { return false; }
  try { if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty(['projects']); } catch (e) {}
  return true;
}
function linkSched(id, pid){ return mine(function(){ return linkSched0(id, pid); }); }
function linkSched0(id, pid){
  var f = function(x){ return x && !s(x.pid) && s(x.leadId) === s(id) ? Object.assign({}, x, { pid: pid, updatedAt: nowIso() }) : x; };
  try { if (W._crm && Array.isArray(W._crm.schedule)) W._crm.schedule = W._crm.schedule.map(f); } catch (e) {}
  try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ return (Array.isArray(prev) ? prev : []).map(f); }); } catch (e) {}
}
var JOBS = {}, JOBLOG = [];
function jlog(x){ x.at = nowIso(); JOBLOG.push(x); JOBLOG = JOBLOG.slice(-40); return x; }
function ensureJob(id, v, why){
  id = s(id); var l = leadById(id); if (!l) return Promise.resolve(jlog({ lead: id, skipped: 'no lead' }));
  if (vas()) return Promise.resolve(jlog({ lead: id, skipped: 'viewing as someone' }));
  if (JOBS[id]) return JOBS[id];
  var LI = W._gcLeadInbox; if (!LI || typeof LI.createJob !== 'function') return Promise.resolve(jlog({ lead: id, skipped: 'lead → job not ready' }));
  var had = (s(l.pid) && liveProj(l.pid)) || jobOfLead(l), at = nowIso(), by = myName();
  /* a lead made a moment ago (＋ A new customer) may not be in the Lead Inbox's list yet: a few short tries */
  var mk = function(n){ return Promise.resolve(LI.createJob(l.id)).catch(function(e){ if (n > 0 && /not found/i.test(s(e && e.message))) return Promise.resolve(typeof LI.repaint === 'function' ? LI.repaint() : null).catch(function(){}).then(function(){ return new Promise(function(res){ later(res, 600); }); }).then(function(){ return mk(n - 1); }); throw e; }); };
  manualOn();
  var p = mk(8).then(function(r){
    var pid = s(r && r.pid), pj = liveProj(pid); if (!pj) return jlog({ lead: id, err: 'no job' });
    var made = !had && !(r && r.existed);
    var ch = jobFields(pj, leadById(id) || l, obj(v), at, by);
    /* a job that was there already: only its empty fields (and the lead link) — its stage and its own values stay */
    if (!made) Object.keys(ch).forEach(function(f){ if (f !== 'fromLeadId' && f !== 'leadId' && (f === 'status' || f === 'statusLog' || f === 'graycoOrigin' || OWNF.indexOf(f) >= 0 || (pj[f] != null && s(pj[f]) !== ''))) delete ch[f]; });
    if (made && !s(obj(v).trade)) ch.type = kindType(obj(v).kind);   /* patch BOOKTHREE: not known yet stays empty (the inbox says Commercial, and a homeowner would then never get the welcome text) */
    if (Object.keys(ch).length) saveProj(pid, ch);
    linkSched(id, pid);
    saveLead(id, function(x){ x.pid = pid; if (!s(x.inboxState)) x.inboxState = 'job';
      if (made) { x.jobMadeAtAppt = { pid: pid, at: at, by: by, via: s(why) }; x.activity = arr(x.activity).concat([{ id: 'APPTINFO_JOB_' + at, type: 'apptinfo_job', text: '🏗 Job made with the first appointment (' + s(why) + ') — ' + s(pj.autoPO || pj.po || pid) + ' · Estimating · the customer portal link is on the job', at: at, by: by }]).slice(-200); } });
    STATS.jobs += made ? 1 : 0;
    return jlog({ lead: id, pid: pid, made: made, fields: Object.keys(ch) });
  }, function(e){
    var m = s(e && e.message) || 'the job could not be made';
    saveLead(id, function(x){ x.activity = arr(x.activity).concat([{ id: 'APPTINFO_JOBERR_' + at, type: 'apptinfo_job', text: '⚠ Appointment booked, but no job yet — ' + m, at: at, by: by }]).slice(-200); });
    return jlog({ lead: id, err: m });
  }).then(function(x){ delete JOBS[id]; manualOff(); return x; }, function(e){ delete JOBS[id]; manualOff(); return jlog({ lead: id, err: s(e && e.message) }); });
  JOBS[id] = p; return p;
}
/* after a booking tap: once the appointment is really saved (the form may still refuse it — no date …), the job */
function afterBook(id, v, why){
  var tries = 0; v = JSON.parse(JSON.stringify(obj(v)));
  (function look(){ var nid = typeof id === 'function' ? id() : id; if (nid && booked(nid)) { ensureJob(nid, v, why); return; } if (++tries < 25) later(look, 400); })();
}
W.addEventListener('click', guard, true);
scan();

W._gcApptInfo = { check: check, reason: reason, fromLead: function(id){ return fromLead(leadById(id)); }, kindOfLead: kindOfLead, tradeOf: tradeOf, parseAddr: parseAddr, joinAddr: joinAddr,
  leadChanges: leadChanges, custChanges: custChanges, writeBack: writeBack, ensureJob: ensureJob, jobFields: jobFields, jobLog: function(){ return JOBLOG.slice(); }, scan: scan, trades: trades, KINDS: KINDS.map(function(k){ return k.slice(); }), canOverride: isOwnerAdmin,
  panels: function(){ return JSON.parse(JSON.stringify(PANELS)); }, log: function(){ return LOG.slice(); }, stats: function(){ return Object.assign({}, STATS); } };
try { console.log('[GC] ✅ Before you book — what the portal and papers need, at appointment time (patch APPTINFO) — _gcApptInfo'); } catch (e) {}
})(window);
</script>
