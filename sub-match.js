/* sub-match.js — patch SUBSYNC: ONE matcher for "is this sub already in the CRM?" (owner 11/12: "Some subs will sign into the bid portal
   and we already have them in the CRM — make sure we don't duplicate if they use the same phone number, name, email etc. — make it merge";
   the same for the sub portal). Used by the CRM page (index.html loads /sub-match.js → window._gcSubMatch) and by the server
   (netlify/functions/bid-hub.js and portal-access.js require('../../sub-match.js')).

   match(x, list, opts) — x: a sign-up / bid-site / sub-portal sub { email, phone, company, dba, name|contact, city, state, portalUserId,
   crmId, altEmails, altPhones }; list: the CRM's Subs / Vendors records. In order:
     1. the link: x.crmId = a record id, a record's bidPortalUserId = x.portalUserId, or x's SBP id in a record's portalAliases → strong
     2. e-mail (any of the record's e-mail fields, case-insensitive), phone (digits, last 10), the company name normalized
        (lowercase, & = and, no punctuation, no LLC / Inc / Co / Corp / Company / Construction / Contracting / Services …) — one record → strong;
        two or more different records → ambiguous (weak, never merged on its own)
     3. weak: a similar company name (most words the same, or one inside the other), or the same contact name in the same city / state
   opts.decisions: { '<x key>|<record id>': 'same' | 'different' } — an owner's answer to "🔗 Same sub?" (never asked again).
   → { kind: 'strong' | 'weak' | 'none', rec, why, cands: [{ rec, why }] }
   merge(rec, x) → fills ONLY empty fields (phone, e-mail, address, trades, license, contact, company), links it (bidPortalUserId,
   portalAliases, "On bid portal" tag), keeps a different e-mail / phone as an extra contact (altEmails / altPhones / contacts[]);
   never overwrites what staff entered. Returns the number of changes. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var STOP = { llc: 1, inc: 1, incorporated: 1, co: 1, corp: 1, corporation: 1, company: 1, companies: 1, construction: 1, constructions: 1, contracting: 1, contractor: 1, contractors: 1,
  services: 1, service: 1, ltd: 1, limited: 1, the: 1, pllc: 1, llp: 1, lp: 1, group: 1, enterprises: 1, enterprise: 1 };
function normCo(v){
  var t = low(v).replace(/['\u2018\u2019`]/g, '').replace(/&/g, ' and ')   /* patch SUBMERGE: "America's" = "Americas" (the apostrophe went to a space: "america s") */.replace(/\bl\.?\s?l\.?\s?c\b\.?/g, ' llc ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function(w){ return w && !STOP[w]; });
  return t.join(' ');
}
function phone10(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length >= 10 ? d.slice(-10) : ''; }
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }
function sbpId(email){ return 'SBP' + low(email).replace(/[^a-z0-9]+/g, '').slice(0, 24); }
function emailsOf(r){
  if (!r) return [];
  var out = [r.email, r.repEmail, r.billingEmail, r.officeEmail, r.apEmail, r.altEmail, r.email2, r.contactEmail, r.accountingEmail].concat(arr(r.emails), arr(r.altEmails), arr(r.contacts).map(function(c){ return c && c.email; }));
  return out.map(low).filter(okEmail).filter(function(e, i, a){ return a.indexOf(e) === i; });
}
function phonesOf(r){
  if (!r) return [];
  var out = [r.phone, r.mobile, r.cell, r.officePhone, r.altPhone, r.phone2, r.contactPhone, r.businessPhone].concat(arr(r.phones), arr(r.altPhones), arr(r.contacts).map(function(c){ return c && c.phone; }));
  return out.map(phone10).filter(Boolean).filter(function(p, i, a){ return a.indexOf(p) === i; });
}
function cosOf(r){ return r ? [r.name, r.company, r.dba, r.dbaName].map(normCo).filter(function(n){ return n.length >= 3; }).filter(function(n, i, a){ return a.indexOf(n) === i; }) : []; }
function personOf(r){ return low(r && (r.contact || r.contactName || r.name)).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function keyOf(x){ return s(x && x.portalUserId) || low(x && x.email); }
function similarCo(a, b){
  if (!a || !b || a === b) return false;
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return true;   /* "Earth Works" / "Earthworks" */
  if (a.length >= 4 && b.length >= 4 && (a.indexOf(b) > -1 || b.indexOf(a) > -1)) return true;
  var A = a.split(' '), B = b.split(' '), n = A.filter(function(w){ return B.indexOf(w) > -1; }).length;
  return n >= 2 && n / Math.max(A.length, B.length) > 0.6;   /* most of the words: "Acme Roofing Pros" ~ "Acme Roofing"; not "Demo Tile" ~ "Demo Paving" */
}
function match(x, list, opts){
  x = x || {}; opts = opts || {}; var ids = {}; list = arr(list).filter(function(r){ if (!r || !s(r.id) || ids[s(r.id)]) return false; ids[s(r.id)] = 1; return true; });   /* one copy per record (the CRM keeps some in two lists) */
  var dec = opts.decisions || {}, k = keyOf(x), alias = okEmail(low(x.email)) ? sbpId(x.email) : '';
  var told = function(r){ var d = dec[k + '|' + s(r.id)]; return d && (d.d || d); };
  var pool = list.filter(function(r){ return told(r) !== 'different'; });
  var same = pool.filter(function(r){ return told(r) === 'same'; })[0];
  if (same) return { kind: 'strong', rec: same, why: 'you said it is the same sub', cands: [{ rec: same, why: 'same' }] };
  /* 1. the link */
  var link = pool.filter(function(r){ return (s(x.crmId) && (s(r.id) === s(x.crmId) || mergedIdsOf(r).indexOf(s(x.crmId)) > -1)) ||   /* patch SUBMERGE: a link to a record merged into this one */ (s(x.portalUserId) && s(r.bidPortalUserId) === s(x.portalUserId)) || (alias && (s(r.id) === alias || arr(r.portalAliases).indexOf(alias) > -1)); })[0];
  if (link) return { kind: 'strong', rec: link, why: 'linked', cands: [{ rec: link, why: 'linked' }] };
  /* 2. e-mail / phone / company name */
  var xe = emailsOf({ email: x.email, altEmails: x.altEmails }), xp = phonesOf({ phone: x.phone, altPhones: x.altPhones }), xc = cosOf({ name: x.company, dba: x.dba });
  var hits = [];
  pool.forEach(function(r){
    var why = [];
    if (xe.length && emailsOf(r).some(function(e){ return xe.indexOf(e) > -1; })) why.push('e-mail');
    if (xp.length && phonesOf(r).some(function(p){ return xp.indexOf(p) > -1; })) why.push('phone');
    if (xc.length && (cosOf(r).some(function(c){ return xc.indexOf(c) > -1; }) || sameCompact(xc, cosOf(r)) /* patch SUBMERGE2: spacing */)) why.push('company name');
    if (why.length) hits.push({ rec: r, why: why.join(' + ') });
  });
  /* patch SUBJOIN: only the phone is the same and the company has another name: a person is asked */
  if (hits.length === 1 && hits[0].why === 'phone' && xc.length && cosOf(hits[0].rec).length) { hits[0].why = 'the same phone, another company name'; return { kind: 'weak', rec: null, why: hits[0].why, cands: hits }; }
  if (hits.length === 1) return { kind: 'strong', rec: hits[0].rec, why: hits[0].why, cands: hits };
  if (hits.length > 1) return { kind: 'weak', rec: null, why: 'more than one CRM sub matches', cands: hits.slice(0, 5) };
  /* 3. weak: a similar company name, or the same person in the same city / state */
  var xn = personOf({ contact: x.contact || x.name }), xcity = low(x.city), xst = low(x.state), weak = [];
  pool.forEach(function(r){
    var why = '';
    if (xc.length && cosOf(r).some(function(c){ return xc.some(function(y){ return similarCo(c, y); }); })) why = 'similar company name';
    else if (xn && xn.indexOf(' ') > 0 && personOf(r) === xn && ((xcity && low(r.city || r.address).indexOf(xcity) > -1) || (xst && (low(r.state) === xst || new RegExp('\\b' + xst + '\\b').test(low(r.address)))))) why = 'same contact name and city / state';
    if (why) weak.push({ rec: r, why: why });
  });
  if (weak.length) return { kind: 'weak', rec: null, why: weak[0].why, cands: weak.slice(0, 5) };
  return { kind: 'none', rec: null, why: '', cands: [] };
}
/* fill only what is empty; a different e-mail / phone goes on as an extra contact; link it to the portal account */
function merge(rec, x, at){
  var n = 0, put = function(k, v){ v = s(v); if (v && !s(rec[k])) { rec[k] = v; n++; } };
  at = at || new Date().toISOString();
  var hadPhones = phonesOf(rec), hadEmails = emailsOf(rec);   /* what the record knew before this merge */
  put('company', x.company); put('contact', x.contact || x.name); put('license', x.license || x.licenses); put('city', x.city); put('state', x.state); put('zip', x.zip);
  var t = arr(x.trades).map(s).filter(Boolean); if (!t.length && s(x.trade)) t = s(x.trade).split(/\s*,\s*/).filter(Boolean);
  if (t.length && !s(rec.trade)) { rec.trade = t.join(', '); if (!arr(rec.trades).length) rec.trades = t; n++; }
  var addr = [s(x.address), s(x.city), [s(x.state), s(x.zip)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (addr && !s(rec.address)) { rec.address = addr; n++; }
  var e = low(x.email);
  if (okEmail(e)) {
    if (!s(rec.email)) { rec.email = e; n++; }
    else if (hadEmails.indexOf(e) < 0) { rec.altEmails = arr(rec.altEmails).concat([e]); if (!s(rec.altEmail)) rec.altEmail = e; rec.contacts = arr(rec.contacts).concat([{ name: s(x.contact || x.name), email: e, phone: s(x.phone), source: s(x.source) || 'bid portal', at: at }]); n++; }
  }
  var p = s(x.phone);
  if (phone10(p)) {
    if (!s(rec.phone)) { rec.phone = p; n++; }
    else if (hadPhones.indexOf(phone10(p)) < 0) { rec.altPhones = arr(rec.altPhones).concat([p]); if (!s(rec.altPhone)) rec.altPhone = p; if (!arr(rec.contacts).some(function(c){ return c && low(c.email) === e && e; })) rec.contacts = arr(rec.contacts).concat([{ name: s(x.contact || x.name), email: '', phone: p, source: s(x.source) || 'bid portal', at: at }]); n++; }
  }
  if (s(x.portalUserId) && !s(rec.bidPortalUserId)) { rec.bidPortalUserId = s(x.portalUserId); n++; }
  if (okEmail(e)) { var a = sbpId(e); if (s(rec.id) !== a && arr(rec.portalAliases).indexOf(a) < 0) { rec.portalAliases = arr(rec.portalAliases).concat([a]); n++; } }
  if (!rec.onBidSite && x.onBidSite !== false) { rec.onBidSite = true; n++; }
  if (arr(rec.tags).indexOf('On bid portal') < 0) { rec.tags = arr(rec.tags).concat(['On bid portal']); n++; }
  if (n && !s(rec.bidPortalLinkedAt)) rec.bidPortalLinkedAt = at;
  return n;
}
/* patch PORTALSUBS (owner 12/1: "all these new subs signed in the portal — all their info should be in my Subs tab, all documents, phone
   numbers etc"): every bid-site / sub-portal account (sub or supplier, pending / approved / suspended) → the CRM's Subs / Vendors list.
   portalApply(feed, list, opts) — feed: sub-accounts.js crm-feed accounts; list: the CRM's records (newest copies). Per account:
     the link (bidPortalUserId / SBP id / alias / crmSubId) → else match() (e-mail → phone → company name); strong → portalMerge into that
     record; weak → nothing (review); none → a new record (source "portal"; a supplier is a vendor, isSub false).
   portalMerge(rec, a, at) — fills ONLY empty fields that no person edited (rec._fe[field]); a different value the CRM already has stays and
     the portal's is kept beside it (rec.portalSays[field]); a new e-mail / phone / team member → contacts; the portal's papers → rec.portal.docs
     (links signed on demand, never copied) and the compliance fields (w9 / coi + insExp / wc + wcExp / license + licenseExp: blank, or an
     expiry the portal has a later paper for — never a person-edited one). rec.portal = status, sign-up, last sign-in, bids / quotes, docs, team.
   Idempotent: a second run with the same feed changes nothing. → { add: [rec], upd: { id: rec }, changes: [{ id, name, what: [] }], review: [] } */
var PF = [['company', 'company'], ['contact', 'contact'], ['contactTitle', 'title'], ['phone', 'phone'], ['email', 'email'], ['city', 'city'], ['state', 'state'], ['zip', 'zip'],
  ['web', 'website'], ['dba', 'dba'], ['serviceArea', 'serviceArea'], ['license', 'license']];
function feOf(rec, k){ return !!(rec && rec._fe && rec._fe[k]); }
function cmpv(k, v){ return k === 'phone' ? phone10(v) || low(v) : k === 'email' ? low(v) : low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }
function addrFull(a){ return [s(a.address), s(a.city), [s(a.state), s(a.zip)].filter(Boolean).join(' ')].filter(Boolean).join(', '); }
function tradesOfA(a){ var seen = {}; return arr(a.trades).map(s).filter(function(t){ return t && !seen[low(t)] && (seen[low(t)] = 1); }); }
function docsNewest(docs, kind){ return arr(docs).filter(function(d){ return d && d.kind === kind && !d.rejected; }).sort(function(x, y){ return s(y.exp || y.at).localeCompare(s(x.exp || x.at)); })[0] || null; }
function portalBlock(a){ return spBlock(portalBlock0(a), a); }
/* patch SUBPRICE: what they do + their prices (the portal's current list, no history) → rec.portal; only when the portal has them
   (shown to staff by role on the sub's page — Owners / executives / office / estimators / PMs; never to a customer or another sub) */
function spBlock(b, a){
  var d = s(s(a.description).replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '')).slice(0, 1000); if (d) b.description = d;
  var rows = arr(a.prices).slice(0, 100).map(function(r){ return { trade: s(r.trade).slice(0, 60), item: s(r.item).slice(0, 120), unit: s(r.unit).slice(0, 20), price: typeof r.price === 'number' && isFinite(r.price) && r.price >= 0 ? r.price : null, call: r.call === true, notes: s(r.notes).slice(0, 300), updatedAt: s(r.updatedAt).slice(0, 30) }; });
  if (rows.length) { b.prices = rows; b.pricesUpdatedAt = s(a.pricesUpdatedAt).slice(0, 30); }
  ['deliveryFee', 'minOrder'].forEach(function(k){ if (typeof a[k] === 'number' && isFinite(a[k]) && a[k] >= 0) b[k] = a[k]; });
  return b;
}
function portalBlock0(a){
  return { userId: s(a.portalUserId), role: a.role === 'supplier' ? 'supplier' : 'sub', status: s(a.status) || 'pending', signupAt: s(a.signupAt), approvedAt: s(a.approvedAt), lastSignInAt: s(a.lastSignInAt),
    bids: +a.bids || 0, quotes: +a.quotes || 0, emailUnconfirmed: a.emailUnconfirmed === true, yearsInBusiness: a.yearsInBusiness || null, numEmployees: a.numEmployees || null,
    docs: arr(a.docs).map(function(d){ return { id: s(d.id), kind: s(d.kind), type: s(d.type), label: s(d.label), name: s(d.name), exp: s(d.exp), at: s(d.at), exempt: d.exempt === true || undefined, rejected: d.rejected === true || undefined, file: d.file !== false }; }),
    team: arr(a.team).map(function(m){ return { name: s(m.name), email: low(m.email), phone: s(m.phone), status: s(m.status) }; }) };
}
function portalMerge(rec, a, at){
  at = at || new Date().toISOString();
  var what = [], says = {};
  /* patch SUBMERGE: a second portal account on one record (two duplicates merged, each had its own sign-in): its block goes under
     rec.portalMore[userId] and it never rewrites the main account's block / "portal says" (the two would take turns = never settled) */
  var sec = !!(s(rec.bidPortalUserId) && s(a.portalUserId) && s(rec.bidPortalUserId) !== s(a.portalUserId) && rec.portal && s(rec.portal.userId) && s(rec.portal.userId) !== s(a.portalUserId));
  var put = function(k, v){ v = s(v); if (!v) return; if (!s(rec[k]) && !feOf(rec, k)) { rec[k] = v; what.push(k); } else if (cmpv(k, rec[k]) !== cmpv(k, v)) says[k] = v; };
  var hadE = emailsOf(rec), hadP = phonesOf(rec), e = low(a.email), p = s(a.phone);
  PF.forEach(function(f){
    var v = s(a[f[1]]);
    if (f[0] === 'email') { if (!okEmail(e)) return; if (!s(rec.email) && !feOf(rec, 'email')) { rec.email = e; what.push('email'); } else if (!s(rec.email)) says.email = e; else { if (hadE.indexOf(e) < 0) { rec.altEmails = arr(rec.altEmails).concat([e]); if (!s(rec.altEmail)) rec.altEmail = e; what.push('e-mail (extra)'); } if (s(rec.email) && low(rec.email) !== e) says.email = e; } return; }
    if (f[0] === 'phone') { if (!phone10(p)) return; if (!s(rec.phone) && !feOf(rec, 'phone')) { rec.phone = p; what.push('phone'); } else if (!s(rec.phone)) says.phone = p; else { if (hadP.indexOf(phone10(p)) < 0) { rec.altPhones = arr(rec.altPhones).concat([p]); if (!s(rec.altPhone)) rec.altPhone = p; what.push('phone (extra)'); } if (s(rec.phone) && phone10(rec.phone) !== phone10(p)) says.phone = p; } return; }
    if (f[0] === 'company' && !v) return;
    put(f[0], v);
  });
  var addr = addrFull(a);
  if (s(a.address)) { if (!s(rec.address) && !feOf(rec, 'address')) { rec.address = addr; what.push('address'); } else if (low(rec.address).indexOf(low(a.address)) < 0) says.address = addr; }
  var t = tradesOfA(a);
  if (t.length) {
    if (!s(rec.trade) && !feOf(rec, 'trade')) { rec.trade = t.join(', '); if (!arr(rec.trades).length) rec.trades = t; what.push('trades'); }
    else { var have = low(rec.trade) + ' ' + arr(rec.trades).map(low).join(' '); if (t.some(function(x){ return have.indexOf(low(x)) < 0; })) says.trade = t.join(', '); }
  }
  /* the team: anyone not on the record yet → a contact */
  var cs = arr(rec.contacts).slice(), cE = emailsOf(rec), cP = phonesOf(rec), nc = 0;
  arr(a.team).forEach(function(m){
    if (!m || (m.status && !/^(active|requested)$/.test(s(m.status)))) return;
    var me = low(m.email), mp = phone10(m.phone);
    if ((me && cE.indexOf(me) > -1) || (!me && (!mp || cP.indexOf(mp) > -1))) return;
    cs.push({ name: s(m.name), email: okEmail(me) ? me : '', phone: s(m.phone), role: 'team member', source: 'portal', at: at }); if (me) cE.push(me); if (mp) cP.push(mp); nc++;
  });
  if (okEmail(e) && hadE.indexOf(e) < 0 && s(rec.email) !== e) { if (cE.indexOf(e) < 0 || !cs.some(function(c){ return low(c.email) === e; })) { cs.push({ name: s(a.contact), email: e, phone: p, role: 'portal sign-in', source: 'portal', at: at }); nc++; } }
  if (nc) { rec.contacts = cs; what.push(nc + ' contact' + (nc === 1 ? '' : 's')); }
  /* the papers → the compliance fields */
  var docs = arr(a.docs), dExp = function(field, alsoK, d){
    if (!d || !d.exp) return;
    var cur = s(rec[field]).slice(0, 10);
    if (!cur && !feOf(rec, field)) { rec[field] = d.exp; alsoK.forEach(function(k){ rec[k] = d.exp; }); what.push(field); }
    else if (d.exp > cur && !feOf(rec, field)) { rec[field] = d.exp; alsoK.forEach(function(k){ rec[k] = d.exp; }); what.push(field + ' (newer paper)'); }
    else if (d.exp !== cur) says[field] = d.exp;
  };
  var flag = function(k, d){ if (d && rec[k] !== true && !feOf(rec, k)) { rec[k] = true; what.push(k); } };
  var w9 = docsNewest(docs, 'w9'), gl = docsNewest(docs, 'coi'), wc = docsNewest(docs, 'wc'), li = docsNewest(docs, 'license');
  flag('w9', w9); flag('coi', gl); dExp('insExp', ['coiExp', 'glExp'], gl);
  if (wc) { flag('wc', wc); if (wc.exempt && !rec.wcExempt && !feOf(rec, 'wcExempt')) { rec.wcExempt = true; what.push('wcExempt'); } dExp('wcExp', [], wc.exempt ? null : wc); }
  arr(docs).forEach(function(d){ if (!d || d.kind !== 'other' || d.rejected) return; var t = s(d.label) + ' ' + s(d.name);   /* a signed agreement / bond letter they uploaded → Documents on File */
    if (/agreement/i.test(t)) flag('subAgreement', d); else if (/bond/i.test(t)) flag('bondLetter', d); });
  if (li) { var lt = [s(li.licState), s(li.licType), s(li.licNumber)].filter(Boolean).join(' '); if (lt && !s(rec.license) && !feOf(rec, 'license')) { rec.license = lt; what.push('license'); } dExp('licenseExp', [], li); }
  /* the link (never opens their pay: portal-access needs crmSubId / an owner-confirmed link / the same e-mail) */
  if (s(a.portalUserId) && !s(rec.bidPortalUserId)) { rec.bidPortalUserId = s(a.portalUserId); what.push('portal link'); }
  if (okEmail(e)) { var al = sbpId(e); if (s(rec.id) !== al && arr(rec.portalAliases).indexOf(al) < 0) { rec.portalAliases = arr(rec.portalAliases).concat([al]); what.push('portal alias'); } }
  /* a record made from a sign-up GrayCo has not approved yet: no sub portal on it until it is approved */
  if (rec.portalHold === true && s(a.status) === 'approved') { delete rec.portalHold; what.push('approved'); }
  if (sec) {
    var pm = Object.assign({}, rec.portalMore || {}), ob = pm[s(a.portalUserId)] ? Object.assign({}, pm[s(a.portalUserId)]) : null, nb = portalBlock(a); if (ob) delete ob.syncedAt;
    if (!ob || JSON.stringify(ob) !== JSON.stringify(nb)) { pm[s(a.portalUserId)] = Object.assign(nb, { syncedAt: at }); rec.portalMore = pm; what.push('second portal account'); }
    if (what.length) { rec.updatedAt = at; rec.savedAt = at; }
    return what;
  }
  var sk = Object.keys(says).sort(), so = {}; sk.forEach(function(k){ so[k] = says[k]; });
  if (JSON.stringify(rec.portalSays || {}) !== JSON.stringify(so)) { if (sk.length) rec.portalSays = so; else delete rec.portalSays; what.push('portal says'); }
  var pb = portalBlock(a), old = rec.portal ? Object.assign({}, rec.portal) : null; if (old) delete old.syncedAt;
  if (!old || JSON.stringify(old) !== JSON.stringify(pb)) { rec.portal = Object.assign(pb, { syncedAt: at }); what.push('portal status / papers'); }
  if (what.length) { rec.updatedAt = at; rec.savedAt = at; }
  return what;
}
function portalRec(a, at){
  var e = low(a.email), sup = a.role === 'supplier', t = tradesOfA(a);
  var rec = { id: sbpId(e), name: s(a.company) || s(a.contact) || e, company: s(a.company), contact: s(a.contact), email: e, phone: s(a.phone), trade: t.join(', '), trades: t,
    isSub: !sup, cat: sup ? 'Supplier' : 'Subcontractor', source: 'portal', addedDate: at.slice(0, 10), createdAt: at,
    note: 'Added from the GrayCo ' + (sup ? 'supplier' : 'sub') + ' portal sign-up (bids.grayco-cs.com). Their details and papers come from their portal account.' };
  if (s(a.status) !== 'approved') rec.portalHold = true;
  portalMerge(rec, a, at);
  return rec;
}
/* patch INVONCE: the e-mail's domain is not one the record already uses (its e-mails / contacts / website); free-mail never counts as "the same" */
var FREE_RX = /^(gmail|yahoo|hotmail|outlook|aol|icloud|live|msn|comcast|att|bellsouth|me|ymail|protonmail)\./;
function domOf(e){ var m = /@([^@\s>]+)$/.exec(low(e)); return m ? m[1] : ''; }
function recDomains(r){ var out = []; [r && r.email, r && r.contactEmail, r && r.repEmail].concat(arr(r && r.contacts).map(function(c){ return c && c.email; })).forEach(function(e){ var d = domOf(e); if (d && !FREE_RX.test(d) && out.indexOf(d) < 0) out.push(d); });
  var w = low(r && (r.web || r.website)).replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0]; if (w && out.indexOf(w) < 0) out.push(w); return out; }
function foreignDomain(e, r){ var d = domOf(e); if (!d) return false; var ds = recDomains(r); if (!ds.length) return false; return ds.indexOf(d) < 0; }
/* patch INVONCE: a contact whose (non-free) e-mail domain none of the company's OTHER e-mails / website use → "Contact may not belong to this company" */
function contactForeign(r, email){
  var e = low(email), d = domOf(e); if (!d || FREE_RX.test(d)) return false;
  var o = Object.assign({}, r || {}); ['email', 'contactEmail', 'repEmail'].forEach(function(k){ if (low(o[k]) === e) o[k] = ''; });
  o.contacts = arr(o.contacts).filter(function(c){ return c && low(c.email) !== e && arr(c.alsoEmails).map(low).indexOf(e) < 0; });
  var ds = recDomains(o); return ds.length > 0 && ds.indexOf(d) < 0;
}
function portalApply(feed, list, opts){
  opts = opts || {}; var at = opts.at || new Date().toISOString(), tomb = opts.tomb || function(){ return false; };
  var cur = arr(list).filter(function(r){ return r && s(r.id); }), out = { add: [], upd: {}, changes: [], review: [] };
  var byId = {}; cur.forEach(function(r){ byId[s(r.id)] = r; });
  arr(feed).forEach(function(a){
    var e = low(a && a.email); if (!a || !okEmail(e)) return;
    var al = sbpId(e), pu = s(a.portalUserId), live = cur.concat(out.add).filter(function(r){ return !tomb(r.id); });
    if (tomb(al) || (s(a.crmSubId) && tomb(a.crmSubId))) return;   /* deleted in the CRM on purpose: never brought back */
    var c = live.filter(function(r){ return (s(a.crmSubId) && s(r.id) === s(a.crmSubId)) || s(r.id) === al || (pu && s(r.bidPortalUserId) === pu) || arr(r.portalAliases).indexOf(al) > -1; })[0] || null;
    if (!c) {
      var m = match({ email: e, phone: a.phone, company: a.company, dba: a.dba, name: a.contact, contact: a.contact, city: a.city, state: a.state, portalUserId: pu }, live, { decisions: opts.decisions || {} });
      /* patch INVONCE (owner 12/14: "Caleb not approved, shouldn't be here"): a sign-up that matched ONLY by company name is not merged into
         that record (its e-mail became a contact of an approved company) when it is not approved, or its e-mail domain is not the record's — a
         "Same sub?" review instead; nothing already saved is changed */
      if (m.kind === 'strong' && m.why === 'company name' && (s(a.status) !== 'approved' || foreignDomain(e, m.rec))) { out.review.push({ email: e, company: s(a.company), cands: [{ id: s(m.rec.id), name: s(m.rec.name || m.rec.company), why: 'company name only' + (s(a.status) !== 'approved' ? ' (not approved)' : '') }] }); return; }
      if (m.kind === 'strong') c = m.rec;
      else if (m.kind === 'weak') { out.review.push({ email: e, company: s(a.company), cands: m.cands.map(function(x){ return { id: s(x.rec.id), name: s(x.rec.name || x.rec.company), why: x.why }; }) }); return; }
    }
    if (!c) { var nr = portalRec(a, at); out.add.push(nr); out.changes.push({ id: nr.id, name: nr.name, isNew: true, what: ['new ' + (nr.isSub ? 'sub' : 'supplier') + ' (' + (s(a.status) || 'pending') + ')'] }); return; }
    var isAdd = out.add.indexOf(c) > -1, v = isAdd ? c : Object.assign({}, out.upd[s(c.id)] || c), w = portalMerge(v, a, at);
    if (!w.length) return;
    if (!isAdd) { out.upd[s(c.id)] = v; var j = cur.indexOf(c); if (j > -1) cur[j] = v; }
    out.changes.push({ id: s(v.id), name: s(v.name), what: w });
  });
  return out;
}
/* ── patch SUBMERGE (owner 12/4: "subs files on crm and on portal should be the same, and there's duplicates — same names already on crm that
   made a portal login and they should be merged … Duplicates shouldn't happen, just merge those"). One set of rules for the CRM page
   (index.html block gc-patch-submerge) and the server (portal-access.js / subportal.js):
     dupPlan(list, opts)   → { groups: [{ main, dups, why }], review: [{ a, b, why }] } — which CRM subs are the same company:
        CERTAIN (merged on their own): the same company name normalized (case, punctuation, &/and, LLC / Inc / Co …, "America's" =
          "Americas") AND something else in common (an e-mail, a phone, the portal sign-in) or one of them has no e-mail / phone at all;
          or the same e-mail / portal sign-in AND a name that is the same, similar, or blank. Both subs, or both vendors.
        NOT SURE (a "Possible duplicate — Merge / Not the same" card, never merged on its own): the same name with nothing else in
          common, a similar name with an e-mail / phone in common, the same e-mail / phone with different names, a sub vs a vendor.
        Never: a pair staff said is "Not the same" (opts.notSame / the records' subNotSame), a deleted one (opts.tomb), GrayCo's own e-mails.
        The main record = the CRM's own (not made from a portal sign-up) before a portal-made one, then the oldest.
     mergeSubs(main, dup, { at, by, why }) → { rec, entry, archived } — one record, nothing lost: a blank takes the other's value; a value a
        person typed (_fe) beats one that came in on its own; two typed values that differ → the main's stays and the other is kept in the
        merge note (entry.conflicts); later expiry dates; flags on file (W-9 / COI …) stay on; contacts, e-mails, phones, trades, tags, notes,
        files (the same file once: hash / storage ref / name + size), price list, ratings, history, the portal account(s) all combined;
        the duplicate's id, name and sign-in become aliases (old links, bids, approvals and portal sessions resolve to the main record).
        entry (on rec.subMerges) = { id, name, at, by, why, email, portalUserId, verified, conflicts, was, added } — what undo needs.
        archived = the duplicate as it was + { archived, mergedInto, mergedAt, mergedBy } (kept whole, never purged).
     undoMerge(main, entry, archivedDup) → { rec, dup } — the main record as it was before (later edits kept) and the duplicate back.
     papersOf(rec, portalDocs, { forSub }) → ONE list of the sub's papers for both sides: the CRM record's files + their portal
        "My Documents" (the CRM's copy of a portal paper once); forSub leaves out staff-only / internal ones and denied ones.
     resolve(id, list) → the live record that id is (or was merged into). */
var GC_OWN = /@grayco-cs\.com$/i;
function mergedIdsOf(r){ return arr(r && r.subMerges).map(function(m){ return s(m && m.id); }).filter(Boolean); }
function emailsReal(r){ return emailsOf(r).filter(function(e){ return !GC_OWN.test(e); }); }
function linksOf(r){ var o = [s(r && r.bidPortalUserId)].concat(arr(r && r.portalUserIds).map(s)).filter(Boolean); arr(r && r.subMerges).forEach(function(m){ if (m && s(m.portalUserId)) o.push(s(m.portalUserId)); }); return o; }
function idsOf(r){ return [s(r.id)].concat(arr(r.portalAliases).map(s), mergedIdsOf(r)).filter(Boolean); }
function madeByPortal(r){ return /^SBP/.test(s(r.id)) || /^(bid )?portal$/i.test(s(r.source)); }
function whenOf(r){
  var t = Date.parse(s(r.createdAt)) || (typeof r.created === 'number' ? r.created : Date.parse(s(r.created))) || Date.parse(s(r.addedDate)) || 0;
  if (!t) { var m = /(\d{13})/.exec(s(r.id)); if (m) t = +m[1]; }
  return t || 0;   /* no date at all = an old CRM record */
}
function pairKey(a, b){ return [s(a), s(b)].sort().join('|'); }
function isSubRec(r){ return r.isSub === true || (r.isSub !== false && !!r.portal); }
function hasContact(r){ return emailsReal(r).length > 0 || phonesOf(r).length > 0; }
function relate(a, b, ctx){
  var ca = cosOf(a), cb = cosOf(b), same = ca.some(function(c){ return cb.indexOf(c) > -1; }) || sameCompact(ca, cb)   /* patch SUBMERGE2: "Uniteddrywall" = "United Drywall" */, simi = !same && ca.some(function(c){ return cb.some(function(d){ return similarCo(c, d); }); });
  var ea = emailsReal(a), eb = emailsReal(b), em = ea.some(function(e){ return eb.indexOf(e) > -1; });
  var pa = phonesOf(a), pb = phonesOf(b), ph = pa.some(function(p){ return pb.indexOf(p) > -1; });
  var la = linksOf(a), lb = linksOf(b), ia = idsOf(a), ib = idsOf(b);
  var ln = la.some(function(x){ return lb.indexOf(x) > -1; }) || ia.some(function(x){ return ib.indexOf(x) > -1; });
  var noName = !ca.length || !cb.length, why = [];
  var sg = dupSignals(a, b, ea, eb);   /* patch SUBMERGE2: same contact first name / same trade / near-identical e-mail */
  var phOk = ph && phoneSolo(a, b, pa, pb, ctx);   /* patch SUBMERGE2: the same phone alone is enough (not a shared office line, not GrayCo's own, not two separate company domains) */
  if (same) why.push('same company name'); else if (simi) why.push('similar company name'); else if (!noName && ph) why.push('different company names');
  if (em) why.push('same e-mail'); if (ph) why.push('same phone'); if (ln) why.push('same portal sign-in');
  if (same) sg.why.forEach(function(w){ why.push(w); });
  var sameKind = isSubRec(a) === isSubRec(b);
  var certain = sameKind && ((same && (em || ph || ln || sg.any || !hasContact(a) || !hasContact(b))) || ((em || ln) && (same || simi || noName)) || (phOk && noName));   /* patch SUBJOIN: another company name with the same phone is asked, never joined by itself */
  var unsure = !certain && (same || ((simi || noName) && (em || ph || ln)) || (em || ln) || phOk);
  return { certain: certain, unsure: unsure, why: why.join(' + ') || 'same company name' };
}
/* ── patch SUBMERGE2 (owner 12/10, the invite picker: "Uniteddrywall construction · Luis · uniteddrywall@gmail.com" and "Uniteddrywall
   construction · Luis Cancino · uniteddrywalll.construction@gmail.com" — "same guy should've merged it better"): the same company name
   (normalized; spacing too) with nothing ELSE identical was only ever a "Possible duplicate" card, and the e-mails were on gmail (a free-mail
   domain proves nothing). Now the same name + ONE supporting signal is certain: the same contact first name, a trade in common, or e-mails
   that are near-identical (the part before @ without dots / digits / "construction"-like words, edit distance ≤ 2; never info@ / office@ …).
   The same phone (last 10 digits) with no company name on one of them is certain too (patch SUBJOIN: with two different company names a
   person is asked) — unless 3+ records share it (an office line / answering service), it is GrayCo's
   own number, or the two have different company e-mail domains (two legal entities: SUBCO's Combine, never auto). */
var EML_WORDS = /(constructions?|contracting|contractors?|services?|company|enterprises?|builders?|group)/g;
var GENERIC_LOCAL = { info: 1, office: 1, admin: 1, sales: 1, contact: 1, billing: 1, accounts: 1, accounting: 1, estimating: 1, estimates: 1, estimate: 1, bids: 1, bid: 1, service: 1,
  support: 1, hello: 1, mail: 1, email: 1, team: 1, jobs: 1, ap: 1, ar: 1, invoices: 1, invoice: 1, payables: 1, owner: 1, quotes: 1, quote: 1, help: 1, dispatch: 1, scheduling: 1, hr: 1, payroll: 1 };
var GC_PHONES = { '9015850944': 1 };
function compactCo(c){ return s(c).replace(/ /g, ''); }
function sameCompact(ca, cb){ var A = ca.map(compactCo).filter(function(c){ return c.length >= 4; }), B = cb.map(compactCo); return A.some(function(c){ return B.indexOf(c) > -1; }); }
function emailCore(e){ var l = low(e).split('@')[0].replace(/\+.*$/, '').replace(EML_WORDS, ' '); return l.split(/[^a-z]+/).filter(function(t){ return t && !/^(llc|inc|corp|co|ltd)$/.test(t); }).join(''); }
function editDist(a, b, max){
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], cur, i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) { cur = [i]; var lo = cur[0];
    for (j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < lo) lo = cur[j]; }
    if (lo > max) return max + 1; prev = cur; }
  return prev[b.length];
}
function nearEmail(ea, eb){
  return ea.some(function(x){ return eb.some(function(y){
    if (x === y) return false; var a = emailCore(x), b = emailCore(y);
    if (a.length < 5 || b.length < 5 || GENERIC_LOCAL[a] || GENERIC_LOCAL[b] || GENERIC_LOCAL[x.split('@')[0]] || GENERIC_LOCAL[y.split('@')[0]]) return false;
    return editDist(a, b, 2) <= 2; }); });
}
function pName(v){ return low(v).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function contactNames(r){
  var co = cosOf(r);
  return [r.contact, r.contactName].concat(arr(r.contacts).map(function(c){ return c && typeof c === 'object' ? c.name : ''; })).map(pName)
    .filter(function(n, i, a){ return n && a.indexOf(n) === i && co.indexOf(normCo(n)) < 0; });   /* a "contact" that is only the company name is no person */
}
function firstName(n){ var f = pName(n).split(' ')[0] || ''; return f.length >= 2 ? f : ''; }
/* "Luis" ~ "Luis Cancino" (one is the other's first word / leading words); "Luis Cancino" ~ "luis cancino" */
function samePersonName(a, b){
  a = pName(a); b = pName(b); if (!a || !b) return false; if (a === b) return true;
  var A = a.split(' '), B = b.split(' '); if (A[0] !== B[0] || A[0].length < 2) return false;
  var S = A.length <= B.length ? A : B, L = S === A ? B : A;
  return S.every(function(w, i){ return L[i] === w || (i > 0 && w.length === 1 && L[i] && L[i][0] === w); });
}
function dupSignals(a, b, ea, eb){
  var why = [];
  var na = contactNames(a).map(firstName).filter(Boolean), nb = contactNames(b).map(firstName).filter(Boolean);
  if (na.some(function(f){ return nb.indexOf(f) > -1; })) why.push('same contact first name');
  var ta = tradesOfRec(a).map(low), tb = tradesOfRec(b).map(low);
  if (ta.some(function(t){ return tb.indexOf(t) > -1; })) why.push('same trade');
  if (nearEmail(ea || emailsReal(a), eb || emailsReal(b))) why.push('near-identical e-mail');
  return { any: why.length > 0, why: why };
}
/* patch SUBJOIN: two records that name two different companies (what the CRM joined by itself before, for the list with Undo) */
function otherName(a, b){ var ca = cosOf(a), cb = cosOf(b); return !!ca.length && !!cb.length && !ca.some(function(c){ return cb.indexOf(c) > -1; }) && !sameCompact(ca, cb); }
function phoneSolo(a, b, pa, pb, ctx){
  var shared = pa.filter(function(p){ return pb.indexOf(p) > -1 && !GC_PHONES[p] && !(ctx && ctx.phoneN && ctx.phoneN[p] > 2); });
  if (!shared.length) return false;
  var da = {}, db = {}; emailsReal(a).forEach(function(e){ if (!freeMail(e)) da[domainOf(e)] = 1; }); emailsReal(b).forEach(function(e){ if (!freeMail(e)) db[domainOf(e)] = 1; });
  var ka = Object.keys(da), kb = Object.keys(db);
  if (ka.length && kb.length && !ka.some(function(d){ return db[d]; })) return false;
  return true;
}
/* a merged record whose main contact is the short form of a person the merge brought in ("Luis" + contact "Luis Cancino") → the fuller name
   ('' = nothing to do; never a name a person typed, never across a Combine's legal entities). The CRM's load (gc-patch-submerge fold) applies it once. */
function fullerContact(r){
  if (!r || (r._fe && r._fe.contact) || !arr(r.subMerges).length) return '';
  var c = s(r.contact).replace(/\s+/g, ' '); if (!c) return ''; var best = '';
  arr(r.contacts).forEach(function(x){ if (!x || typeof x !== 'object' || s(x.entityId)) return; var n = s(x.name).replace(/\s+/g, ' ');
    if (samePersonName(c, n) && pName(n).length > pName(best || c).length) best = n; });
  return best;
}
/* how complete a record is (the main record of a merge: the CRM's own, then the oldest, then the most complete) */
function fullness(r){ var n = 0; Object.keys(r || {}).forEach(function(k){ var v = r[k]; if (!emptyV(v) && v !== false) n += Array.isArray(v) ? Math.min(v.length, 5) : 1; }); return n; }
function dupPlan(list, opts){
  opts = opts || {}; var tomb = opts.tomb || function(){ return false; }, ns = opts.notSame || {}, seen = {};
  var L = arr(list).filter(function(r){ if (!r || !s(r.id) || seen[s(r.id)] || tomb(r.id) || r.archived === true || s(r.mergedInto)) return false; seen[s(r.id)] = 1; return isSubRec(r) || r.isSub === false && !!(r.portal || r.bidPortalUserId); });
  var no = function(a, b){ return !!ns[pairKey(a.id, b.id)] || arr(a.subNotSame).indexOf(s(b.id)) > -1 || arr(b.subNotSame).indexOf(s(a.id)) > -1; };
  var par = {}, find = function(x){ while (par[x] && par[x] !== x) x = par[x]; return x; }, why = {}, review = [];
  L.forEach(function(r){ par[s(r.id)] = s(r.id); });
  var ctx = { phoneN: {} }; L.forEach(function(r){ phonesOf(r).forEach(function(p){ ctx.phoneN[p] = (ctx.phoneN[p] || 0) + 1; }); });   /* patch SUBMERGE2: a phone on 3+ records is a shared line */
  for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) {
    var a = L[i], b = L[j]; if (no(a, b)) continue;
    var x = relate(a, b, ctx);
    if (x.certain) { var ra = find(s(a.id)), rb = find(s(b.id)); if (ra !== rb) par[rb] = ra; why[s(a.id) + '|' + s(b.id)] = x.why; }
    else if (x.unsure) review.push({ a: a, b: b, why: x.why, key: pairKey(a.id, b.id) });
  }
  var G = {}; L.forEach(function(r){ var k = find(s(r.id)); (G[k] = G[k] || []).push(r); });
  var groups = [];
  Object.keys(G).forEach(function(k){
    var g = G[k]; if (g.length < 2) return;
    /* a group may never hold two records staff said are different (A~B, B~C, but A ≠ C): then nothing in it is merged on its own */
    var bad = g.some(function(a, i){ return g.some(function(b, j){ return j > i && no(a, b); }); });
    if (bad) { review.push({ a: g[0], b: g[1], why: 'same company (but staff said two of these are not the same)', key: pairKey(g[0].id, g[1].id) }); return; }
    g = g.slice().sort(function(a, b){ return (madeByPortal(a) ? 1 : 0) - (madeByPortal(b) ? 1 : 0) || whenOf(a) - whenOf(b) || fullness(b) - fullness(a) /* patch SUBMERGE2 */ || s(a.id).localeCompare(s(b.id)); });
    var w = []; g.slice(1).forEach(function(d){ var y = relate(g[0], d, ctx); w.push(y.why); });
    groups.push({ main: g[0], dups: g.slice(1), why: w[0] || 'same company' });
  });
  var inG = {}; groups.forEach(function(g){ [g.main].concat(g.dups).forEach(function(r){ inG[s(r.id)] = 1; }); });
  review = review.filter(function(v){ return !(inG[s(v.a.id)] && inG[s(v.b.id)] && find(s(v.a.id)) === find(s(v.b.id))); });
  return { groups: groups, review: review };
}
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
function emptyV(v){ return v == null || v === '' || (Array.isArray(v) && !v.length); }
function fileSig(f){ if (!f || typeof f !== 'object') return 'x:' + JSON.stringify(f); var h = s(f.hash), r = s(f.ref || (typeof f.data === 'string' && f.data.indexOf('sb:') === 0 ? f.data : '')); return h ? 'h:' + h : r ? 'r:' + r : 'n:' + low(f.name) + '|' + s(f.size); }
function contactSig(c){ return c && typeof c === 'object' ? 'c:' + (low(c.email) || phone10(c.phone) || low(c.name)) : 'x:' + JSON.stringify(c); }
function jsig(x){ try { return JSON.stringify(x); } catch (e) { return String(x); } }
var NOMERGE = { id: 1, _fe: 1, subMerges: 1, subNotSame: 1, updatedAt: 1, savedAt: 1, createdAt: 1, created: 1, addedDate: 1, source: 1, portal: 1, portalMore: 1, portalSays: 1, portalHold: 1,
  _mergedFrom: 1, mergedFrom: 1, contactShortWas: 1 /* patch SUBMERGE2 */, _payBlock: 1, _blockNotified: 1, archived: 1, mergedInto: 1, mergedIntoName: 1, mergedAt: 1, mergedBy: 1, bidPortalLinkedAt: 1, putBackAt: 1 };
var TRUEWINS = { w9: 1, coi: 1, wc: 1, wcExempt: 1, lien: 1, subAgreement: 1, bondLetter: 1, bond: 1, onBidSite: 1, doNotUse: 1, dnu: 1 };
var LATER = { insExp: 1, coiExp: 1, glExp: 1, wcExp: 1, licenseExp: 1, autoInsExp: 1, umbExp: 1 };
function phoneSig(x){ return phone10(x) || s(x); }
var SIGF = { files: fileSig, contacts: contactSig, altEmails: low, aliasNames: low, altPhones: phoneSig, portalAliases: s, portalUserIds: s, qbKeys: s };
function mergeSubs(main, dup, o){
  o = o || {}; var at = o.at || new Date().toISOString(), by = s(o.by) || 'auto';
  var m = clone(main), d = clone(dup), was = {}, added = {}, conflicts = [], fe = Object.assign({}, m._fe || {}), dfe = d._fe || {};
  var coMode = s(o.kind) === 'company', ent = null;   /* patch SUBCO: "the same company — 2 people": each legal entity keeps its own papers */
  if (coMode) { var cx = coPrep(d, at); d = cx.d; ent = cx.ent; }
  var setK = function(k, v){ if (!(k in was)) was[k] = m[k] === undefined ? null : clone(m[k]); m[k] = v; };
  var addTo = function(k, items, sig){
    sig = SIGF[k] || jsig; var cur = arr(m[k]), have = {}; cur.forEach(function(x){ have[sig(x)] = 1; });
    var nw = arr(items).filter(function(x){ var g = sig(x); if (have[g]) return false; have[g] = 1; return true; });
    if (!nw.length) return; if (!Array.isArray(m[k])) { if (!(k in was)) was[k] = m[k] === undefined ? null : clone(m[k]); }
    m[k] = cur.concat(nw); added[k] = arr(added[k]).concat(nw.map(sig));
  };
  var dName = s(d.name || d.company) || s(d.id);
  Object.keys(d).forEach(function(k){
    if (NOMERGE[k] || (coMode && (ENTF[k] || /^(contact|contactName|contactTitle|title)$/.test(k)))) return;   /* patch SUBCO: their person is a contact, not a conflict */ var dv = d[k], mv = m[k];
    if (emptyV(dv) || (dv === false && TRUEWINS[k])) return;
    if (Array.isArray(dv)) { addTo(k, dv, SIGF[k]); return; }
    if (dv && typeof dv === 'object') { if (emptyV(mv) || (mv && typeof mv === 'object' && !Object.keys(mv).length)) setK(k, dv); else if (jsig(mv) !== jsig(dv) && mv && typeof mv === 'object' && !Array.isArray(mv)) { var o2 = Object.assign({}, dv, mv); if (jsig(o2) !== jsig(mv)) setK(k, o2); } return; }
    var mfe = !!fe[k], dtyped = !!dfe[k];
    if (emptyV(mv) || mv === false && TRUEWINS[k]) { if (mfe && emptyV(mv)) { if (dtyped) conflicts.push({ field: k, kept: '', other: dv }); return; } setK(k, dv); if (dtyped) fe[k] = dfe[k]; return; }
    if (typeof dv === 'boolean' || typeof mv === 'boolean') { if (dv !== mv) conflicts.push({ field: k, kept: mv, other: dv }); return; }
    var same = k === 'phone' ? phone10(mv) === phone10(dv) : low(mv).replace(/\s+/g, ' ') === low(dv).replace(/\s+/g, ' ');
    if (same) return;
    if ((k === 'contact' || k === 'contactName') && samePersonName(mv, dv) && pName(dv).length > pName(mv).length) { conflicts.push({ field: k, kept: dv, other: mv }); setK(k, dv); return; }   /* patch SUBMERGE2: the fuller name of the same person ("Luis" → "Luis Cancino") */
    if (LATER[k] && !mfe && /^\d{4}-\d{2}-\d{2}/.test(s(dv)) && s(dv).slice(0, 10) > s(mv).slice(0, 10)) { setK(k, dv); if (dtyped) fe[k] = dfe[k]; return; }
    if (LATER[k] && !dtyped) return;   /* an older date that nobody typed: nothing to keep */
    if (k === 'note' || k === 'notes') { if (low(mv).indexOf(low(dv)) < 0) setK(k, s(mv) + '\n— from ' + dName + ': ' + s(dv)); return; }
    if (k === 'trade') { var tl = s(mv).split(/\s*,\s*/).filter(Boolean), tln = tl.map(low); s(dv).split(/\s*,\s*/).filter(Boolean).forEach(function(t){ if (tln.indexOf(low(t)) < 0) { tl.push(t); tln.push(low(t)); } }); if (tl.join(', ') !== s(mv)) setK(k, tl.join(', ')); return; }
    if (k === 'email') { if (okEmail(low(dv)) && emailsOf(m).indexOf(low(dv)) < 0) { addTo('altEmails', [low(dv)], low); addTo('contacts', [{ name: s(d.contact), email: low(dv), phone: s(d.phone), role: 'from merged record', source: 'merge', at: at }], contactSig); } return; }
    if (k === 'phone') { if (phone10(dv) && phonesOf(m).indexOf(phone10(dv)) < 0) { addTo('altPhones', [s(dv)], function(x){ return phone10(x) || s(x); }); } return; }
    if (k === 'qbKey') { addTo('qbKeys', [s(mv), s(dv)], s); return; }   /* QuickBooks finds the record by either key */
    if (k === 'bidPortalUserId') { addTo('portalUserIds', [s(mv), s(dv)], s); return; }
    if (k === 'name' || k === 'company') { addTo('aliasNames', [s(dv)], low); return; }
    if (dtyped && !mfe) { conflicts.push({ field: k, kept: dv, other: mv }); setK(k, dv); fe[k] = dfe[k]; return; }   /* a person typed it: it wins */
    conflicts.push({ field: k, kept: mv, other: dv });   /* both have a value (both typed, or neither): the main's stays — the other is in the note */
  });
  if (Object.keys(dfe).length && jsig(fe) !== jsig(m._fe || {})) setK('_fe', fe);
  /* the portal account(s) */
  if (d.portal && !m.portal) setK('portal', d.portal);
  else if (d.portal && m.portal && s(d.portal.userId) && s(d.portal.userId) !== s(m.portal.userId)) { var pm = Object.assign({}, m.portalMore || {}); if (!pm[s(d.portal.userId)]) { pm[s(d.portal.userId)] = d.portal; setK('portalMore', pm); } }
  if (d.portalMore) { var pm2 = Object.assign({}, m.portalMore || {}), ch = false; Object.keys(d.portalMore).forEach(function(u){ if (!pm2[u] && u !== s(m.portal && m.portal.userId)) { pm2[u] = d.portalMore[u]; ch = true; } }); if (ch) setK('portalMore', pm2); }
  if (m.portalHold === true && d.portalHold !== true && d.portal && s(d.portal.status) === 'approved') setK('portalHold', undefined);
  /* the duplicate's ids → aliases (old references resolve here); its name too */
  var al = [s(d.id)].concat(arr(d.portalAliases).map(s), mergedIdsOf(d)); if (okEmail(low(d.email))) al.push(sbpId(d.email));
  addTo('portalAliases', al.filter(function(x){ return x && x !== s(m.id); }), s);
  if (low(dName) !== low(m.name)) addTo('aliasNames', [dName], low);
  arr(d.aliasNames).forEach(function(n){ if (low(n) !== low(m.name)) addTo('aliasNames', [n], low); });
  if (coMode) { var de = low(dup.email); if (okEmail(de) && low(m.email) !== de) addTo('altEmails', [de], low); if (phone10(dup.phone) && phone10(m.phone) !== phone10(dup.phone)) addTo('altPhones', [s(dup.phone)], phoneSig); }   /* the sub portal's sign-in reads these */
  if (coMode && ent) setK('entities', arr(m.entities).filter(function(x){ return x && s(x.id) !== s(ent.id); }).concat([ent], arr(d.entities).filter(function(x){ return x && s(x.id) && s(x.id) !== s(m.id) && s(x.id) !== s(ent.id); })));
  if (!(m.subMerges)) was.subMerges = null;
  var entry = { id: s(d.id), name: dName, kind: coMode ? 'company' : undefined, keys: coMode ? Object.keys(main || {}) : undefined, at: at, by: by, auto: o.auto !== false, why: s(o.why), email: low(d.email), portalUserId: s(d.bidPortalUserId), verified: d.bidPortalLinkVerified === true, hold: d.portalHold === true,
    conflicts: conflicts.slice(0, 40).map(function(c){ return { field: c.field, kept: typeof c.kept === 'object' ? jsig(c.kept).slice(0, 200) : c.kept, other: typeof c.other === 'object' ? jsig(c.other).slice(0, 200) : c.other }; }),
    was: was, added: added };
  if (coMode) { var nw = {}; Object.keys(was).forEach(function(k){ if (k !== 'subMerges' && k !== 'entities' && !(k in added) && m[k] !== undefined && typeof m[k] !== 'object') nw[k] = m[k]; }); if (Object.keys(nw).length) entry.now = nw; }   /* what the Combine set (resplit puts back the old value while it still says this) */
  arr(d.subMerges).forEach(function(e){ if (e && s(e.id) && mergedIdsOf(m).indexOf(s(e.id)) < 0) { m.subMerges = arr(m.subMerges).concat([Object.assign({}, e, { via: s(d.id) })]); } });   /* its own earlier merges come along */
  m.subMerges = arr(m.subMerges).concat([entry]);
  m.updatedAt = o.stamp || at; m.savedAt = o.stamp || at;
  var archived = Object.assign(clone(dup), { archived: true, mergedInto: s(m.id), mergedIntoName: s(m.name), mergedAt: at, mergedBy: by });
  return { rec: m, entry: entry, archived: archived };
}
function undoMerge(main, entry, dup, o){
  o = o || {}; var at = o.at || new Date().toISOString(), m = clone(main);
  var e = entry || arr(m.subMerges).filter(function(x){ return x && dup && s(x.id) === s(dup.id); })[0]; if (!e) return { rec: m, dup: null, error: 'no such merge on this record' };
  Object.keys(e.added || {}).forEach(function(k){ var sig = SIGF[k] || jsig, gone = {}; arr(e.added[k]).forEach(function(g){ gone[g] = 1; }); m[k] = arr(m[k]).filter(function(x){ return !gone[sig(x)]; }); });
  Object.keys(e.was || {}).forEach(function(k){ if (k === 'subMerges') return; var v = e.was[k]; if (v === null || v === undefined) delete m[k]; else m[k] = clone(v); });
  Object.keys(m).forEach(function(k){ if (Array.isArray(m[k]) && !m[k].length && !(e.was && k in e.was) && main[k] && main[k].length) delete m[k]; });
  m.subMerges = arr(m.subMerges).filter(function(x){ return x && s(x.id) !== s(e.id) && s(x.via) !== s(e.id); }); if (!m.subMerges.length) delete m.subMerges;
  m.subNotSame = arr(m.subNotSame).concat([s(e.id)]).filter(function(x, i, a){ return a.indexOf(x) === i; });
  if (e.kind === 'company' && dup) splitPeople(m, dup, e.keys);
  m.updatedAt = at; m.savedAt = at;
  var d = dup ? clone(dup) : null;
  if (d) { ['archived', 'mergedInto', 'mergedIntoName', 'mergedAt', 'mergedBy'].forEach(function(k){ delete d[k]; }); d.subNotSame = arr(d.subNotSame).concat([s(m.id)]).filter(function(x, i, a){ return a.indexOf(x) === i; }); d.updatedAt = at; d.savedAt = at; }
  return { rec: m, dup: d };
}
/* patch SUBCO — ↩ Undo / Split of a 🏢 Combine: while the two were one company the bid-site sync may have tied the other company's people to
   this record (their sign-in as a portal alias, their e-mail / phone as extras, a contact, their portal block). Those go back with their
   own record; this record's own e-mail / phone / sign-in stay. */
function splitPeople(m, dup, keys){
  var own = {}, ownP = {}; [low(m.email)].forEach(function(x){ if (x) own[x] = 1; }); [phone10(m.phone)].forEach(function(x){ if (x) ownP[x] = 1; });
  var gone = {}, goneP = {}, goneA = {}, goneU = {};
  emailsOf(dup).forEach(function(x){ if (!own[x]) { gone[x] = 1; goneA[sbpId(x)] = 1; } });
  phonesOf(dup).forEach(function(x){ if (!ownP[x]) goneP[x] = 1; });
  [s(dup.bidPortalUserId)].concat(arr(dup.portalUserIds).map(s)).forEach(function(u){ if (u && u !== s(m.bidPortalUserId)) goneU[u] = 1; });
  goneA[s(dup.id)] = 1; arr(dup.portalAliases).forEach(function(a){ goneA[s(a)] = 1; });
  var fl = function(k, f){ if (!Array.isArray(m[k])) return; var n = m[k].filter(f); if (n.length === m[k].length) return; if (n.length) m[k] = n; else delete m[k]; };
  fl('altEmails', function(x){ return !gone[low(x)]; }); if (gone[low(m.altEmail)]) delete m.altEmail;
  fl('altPhones', function(x){ return !goneP[phone10(x)]; }); if (goneP[phone10(m.altPhone)]) delete m.altPhone;
  fl('contacts', function(c){ return !(c && (gone[low(c.email)] || (!s(c.email) && goneP[phone10(c.phone)]))); });
  fl('portalAliases', function(a){ return !goneA[s(a)]; });
  fl('portalUserIds', function(u){ return !goneU[s(u)]; });
  if (m.portalMore) { Object.keys(m.portalMore).forEach(function(u){ var b = m.portalMore[u] || {}; if (goneU[u] || gone[low(b.email)]) delete m.portalMore[u]; }); if (!Object.keys(m.portalMore).length) delete m.portalMore; }
  /* their sign-in became this record's own portal account (this record had none before the Combine): unlinked, and the blanks it filled
     with the other company's details (its legal name, city …) emptied again; anything this record had before stays */
  if (!Array.isArray(keys) || keys.indexOf('bidPortalUserId') > -1 || !s(m.bidPortalUserId)) return;
  var ps = m.portalSays || {}, pb = m.portal || {};
  if (!(goneU[s(m.bidPortalUserId)] || gone[low(ps.email)] || gone[low(pb.email)])) return;
  ['bidPortalUserId', 'portal', 'portalSays', 'portalHold', 'bidPortalLinkVerified', 'bidPortalLinkedBy'].forEach(function(k){ if (keys.indexOf(k) < 0) delete m[k]; });
  var theirs = {}; Object.keys(dup).forEach(function(k){ var v = dup[k]; if (v != null && typeof v !== 'object') theirs[k] = low(v); }); var dn = low(dup.name || dup.company);
  Object.keys(m).forEach(function(k){ if (keys.indexOf(k) > -1 || k === 'updatedAt' || k === 'savedAt' || k === 'subNotSame') return; var v = m[k];
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) { delete m[k]; return; }
    if (typeof v !== 'object' && (theirs[k] === low(v) || ((k === 'company' || k === 'dba') && low(v) === dn))) delete m[k]; });
}
/* patch SUBCO — after an ↩ Undo / Split, a save from an older copy of the list (made while the two were one) can bring the other record's
   papers / people back onto this one: resplit(main, archivedDup, entry) → this record without them again, or null when nothing came back */
function resplit(m0, dup, e){
  if (!m0 || !dup) return null; e = e || {};
  var m = clone(m0), id = s(dup.id), had = {}, dn = low(dup.name || dup.company);
  arr(e.added && e.added.files).forEach(function(g){ had[g] = 1; });   /* only the files the merge added (one both had stays) */
  var fl = function(k, f){ if (!Array.isArray(m[k])) return; var n = m[k].filter(f); if (n.length === m[k].length) return; if (n.length) m[k] = n; else delete m[k]; };
  fl('subMerges', function(x){ return !(x && (s(x.id) === id || s(x.via) === id)); });
  fl('entities', function(x){ return !(x && s(x.id) === id); });
  fl('aliasNames', function(x){ return !(low(x) === dn && dn !== low(m.name)); });
  fl('files', function(f){ return !(f && typeof f === 'object' && (s(f.entityId) === id || had[fileSig(f)])); });
  Object.keys(e.added || {}).forEach(function(k){ if (k === 'files') return; var sig = SIGF[k] || jsig, gone = {}; arr(e.added[k]).forEach(function(g){ gone[g] = 1; }); fl(k, function(x){ return !gone[sig(x)]; }); });
  fl('portalAliases', function(x){ return s(x) !== id; });
  Object.keys(e.now || {}).forEach(function(k){ if (m[k] !== e.now[k] || !e.was || !(k in e.was)) return; var v = e.was[k]; if (v === null || v === undefined) delete m[k]; else m[k] = clone(v); });
  if (e.kind === 'company') splitPeople(m, dup, e.keys);
  return JSON.stringify(m) === JSON.stringify(m0) ? null : m;
}
/* the one list of a sub's papers */
var PKIND = { w9: 'w9', insurance_general: 'coi', insurance_workers_comp: 'wc', license: 'license', other: 'other' };
var KTYPE = { w9: 'w9', coi: 'insurance_general', gl: 'insurance_general', wc: 'insurance_workers_comp', license: 'license' };
function staffOnly(f){ return !!(f && (f.staffOnly === true || f.internal === true || f.private === true || /\b(internal|staff[ -]?only|private)\b/i.test(s(f.cat) + ' ' + s(f.visibility)))); }
function papersOf(rec, portalDocs, o){
  o = o || {}; rec = rec || {};
  var out = [], byPd = {};
  var docs = portalDocs != null ? arr(portalDocs) : arr(rec.portal && rec.portal.docs).concat([].concat.apply([], Object.keys(rec.portalMore || {}).map(function(u){ return arr(rec.portalMore[u] && rec.portalMore[u].docs); })));
  docs.forEach(function(d){
    if (!d) return; var kind = s(d.kind) || PKIND[s(d.type)] || 'other', rej = !!d.rejected;
    if (o.forSub && rej) return;
    var p = { key: 'p:' + s(d.id), src: 'portal', portalDocId: s(d.id), kind: kind, type: s(d.type) || KTYPE[kind] || 'other', label: s(d.label) || '', name: s(d.name || d.fileName), exp: s(d.exp || d.expirationDate).slice(0, 10), at: s(d.at || d.uploadedAt), rejected: rej || undefined, staffOnly: false, read: d.read && typeof d.read === 'object' ? d.read : undefined, expUnknown: d.expUnknown === true || undefined };   /* patch COIREAD */
    byPd[s(d.id)] = p; out.push(p);
  });
  var seen = {};
  arr(rec.files).forEach(function(f){
    if (!f || typeof f !== 'object') return; var g = fileSig(f); if (seen[g]) return; seen[g] = 1;
    var so = staffOnly(f); if (o.forSub && (so || f.rejected)) return;
    var m = /^SBPAP_(.+)$/.exec(s(f.id)), pd = m && byPd[m[1]];
    var kind = s(f.sub) === 'wc' ? 'wc' : s(f.kind) || 'other', nm = s(f.name);
    if (!pd) pd = out.filter(function(p){ return p.src === 'portal' && !p.crmRef && p.kind === kind && low(p.name) && low(p.name) === low(nm) && p.exp === s(f.exp).slice(0, 10); })[0];
    var ref = s(f.ref || (typeof f.data === 'string' && /^sb:/.test(f.data) ? f.data : ''));
    if (pd) { pd.src = 'both'; pd.crmRef = ref; pd.crmFileId = s(f.id); if (!pd.read && f.read && typeof f.read === 'object') pd.read = f.read; return; }   /* patch COIREAD: + the read */
    out.push({ key: 'c:' + g, src: 'crm', crmRef: ref, crmFileId: s(f.id), kind: kind, type: KTYPE[kind] || 'other', label: s(f.label) || s(f.cat) || '', name: nm, exp: s(f.exp).slice(0, 10), at: s(f.date || f.uploadedAt || f.uploaded || f.at), staffOnly: so, rejected: f.rejected ? true : undefined, read: f.read && typeof f.read === 'object' ? f.read : undefined });   /* patch COIREAD */
  });
  return out;
}
function resolve(id, list){
  id = s(id); if (!id) return null; var L = arr(list).filter(function(r){ return r && s(r.id); });
  return L.filter(function(r){ return s(r.id) === id; })[0] || L.filter(function(r){ return mergedIdsOf(r).indexOf(id) > -1; })[0] || null;
}
function resolveName(name, list){
  var n = low(name); if (!n) return null; var L = arr(list).filter(function(r){ return r && s(r.id); });
  return L.filter(function(r){ return low(r.name) === n || low(r.company) === n; })[0] || L.filter(function(r){ return arr(r.aliasNames).map(low).indexOf(n) > -1; })[0] || null;
}
/* ── patch SUBCO (Owner 12/9, the staff "pick subs to send a bid to" search: "This is the same company — 2 people but same company. Send
   to both. When I say the company, send to both; when I say a first name, send to that one."). A sub COMPANY holds several PEOPLE (name, e-mail, phone, role,
   trades). Same rules for the CRM page and the server:
     peopleOf(rec)          → [{ key, name, email, phone, role, trades, entity, entityId, primary }] — the main contact + contacts[], once each
     coPlan(list, opts)     → [{ a, b, why, key }] "Looks like the same company?" — the same company e-mail DOMAIN (never free mail: gmail,
                              yahoo, outlook, icloud, hotmail …, never GrayCo's own), the same phone, or a very similar name; never a pair the
                              duplicate rules already handle (dupPlan), one staff said "Not the same", an archived / deleted one. Only ever a
                              suggestion — the Owner clicks Combine.
     mergeSubs(main, dup, { kind: 'company' }) → Combine: the duplicate rules' merge (archived, undoable — undoMerge) but each LEGAL ENTITY keeps
                              its own papers: the other record's W-9 / COI / WC / license fields stay on rec.entities[{ id, name, fields }],
                              its files are tagged { entity, entityId }, its person becomes a contact (with their trades).
     coItems(list)          → the CRM's records as pickable people: [{ key, coId, company, aliases, name, email, phone, role, trades, flag, rec }]
     coSearch(items, q, o)  → the picker's rows: a company match → ONE company row ("<Company> — 2 people": all its people) with each person
                              indented under it; a person match (a first name, an e-mail) → that person. [{ kind: 'co'|'person', … }] */
var FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|icloud|me|mac|aol|comcast|att|sbcglobal|bellsouth|verizon|charter|cox|earthlink|protonmail|proton|gmx|mail|zoho|yandex|frontier|windstream|centurylink|optonline|juno|netzero)\.[a-z.]+$/;
function domainOf(e){ e = low(e); var i = e.lastIndexOf('@'); return i > 0 ? e.slice(i + 1) : ''; }
function freeMail(e){ var d = e.indexOf('@') > -1 ? domainOf(e) : low(e); return !d || FREE_MAIL.test(d) || GC_OWN.test('x@' + d); }
var ENTF = { w9: 1, w9Date: 1, w9Exp: 1, coi: 1, coiDate: 1, wc: 1, wcExempt: 1, insExp: 1, coiExp: 1, glExp: 1, wcExp: 1, licenseExp: 1, autoInsExp: 1, umbExp: 1, insuranceExp: 1,
  license: 1, licenses: 1, licenseNumber: 1, licenseNumbers: 1, licState: 1, taxId: 1, ein: 1, tin: 1, fein: 1, legalName: 1, subAgreement: 1, bondLetter: 1, bond: 1, lien: 1, insurer: 1, insuranceCo: 1 };
function tradeList(v){ var seen = {}; return (Array.isArray(v) ? v : s(v).split(/\s*[,;\/]\s*/)).map(function(x){ return s(x && typeof x === 'object' ? x.trade || x.name : x); }).filter(function(t){ return t && !seen[low(t)] && (seen[low(t)] = 1); }); }
function tradesOfRec(r){ return tradeList(arr(r && r.trades).concat(tradeList(r && r.trade))); }
function coPrep(d, at){
  var dName = s(d.name || d.company) || s(d.id), fields = {};
  Object.keys(d).forEach(function(k){ if (ENTF[k] && !emptyV(d[k])) fields[k] = clone(d[k]); });
  var ent = { id: s(d.id), name: s(d.legalName) || dName, fields: fields, email: low(d.email), portalUserId: s(d.bidPortalUserId), at: at };
  var tag = function(x){ return x && typeof x === 'object' && !s(x.entityId) ? Object.assign({}, x, { entity: dName, entityId: s(d.id) }) : x; };
  var me = { name: s(d.contact || d.contactName), email: okEmail(low(d.email)) ? low(d.email) : '', phone: s(d.phone), role: s(d.contactTitle), trades: tradesOfRec(d), entity: dName, entityId: s(d.id), source: 'combine', at: at };
  var cs = (me.name || me.email || phone10(me.phone) ? [me] : []).concat(arr(d.contacts).map(tag));
  var out = { contacts: cs };   /* contacts first: the e-mail branch below finds its person already there */
  Object.keys(d).forEach(function(k){ if (k !== 'contacts') out[k] = k === 'files' ? arr(d.files).map(tag) : d[k]; });
  return { d: out, ent: ent };
}
function peopleOf(r){
  var out = [], idx = {};
  if (!r) return out;
  var add = function(p){
    var e = okEmail(low(p.email)) ? low(p.email) : '', ph = phone10(p.phone), nm = s(p.name).replace(/\s+/g, ' ');
    if (!e && !ph && !nm) return;
    var k = e ? 'e:' + e : ph ? 'p:' + ph : 'n:' + low(nm);
    var o = idx[k] || (!e && nm ? out.filter(function(x){ return low(x.name) === low(nm); })[0] : null) || (e && nm ? out.filter(function(x){ return !x.email && low(x.name) === low(nm); })[0] : null);
    /* patch SUBMERGE2: the same person under a second e-mail ("Luis" uniteddrywall@… / "Luis Cancino" uniteddrywalll.construction@…) → ONE person,
       the other e-mail kept on them (alsoEmails: it signs in and gets the invite's access too); never across two legal entities (SUBCO Combine) */
    if (!o && e && nm) o = out.filter(function(x){ return x.email && x.email !== e && samePersonName(x.name, nm) && (!s(p.entityId) || !s(x.entityId) || s(x.entityId) === s(p.entityId)); })[0] || null;
    if (o && e && o.email && o.email !== e) { if (o.alsoEmails.indexOf(e) < 0) o.alsoEmails.push(e); idx['e:' + e] = o; if (pName(nm).length > pName(o.name).length) o.name = nm; if (!o.phone && ph) o.phone = s(p.phone); else if (ph && phone10(o.phone) !== ph && o.alsoPhones.indexOf(s(p.phone)) < 0) o.alsoPhones.push(s(p.phone)); return; }
    if (o) { if (!o.name && nm) o.name = nm; if (!o.email && e) { o.email = e; o.key = 'e:' + e; idx[o.key] = o; } if (!o.phone && ph) o.phone = s(p.phone); if (!o.role && s(p.role)) o.role = s(p.role); if (!o.trades.length && p.trades && p.trades.length) o.trades = p.trades; return; }
    o = { key: k, name: nm, email: e, phone: ph ? s(p.phone) : '', role: s(p.role), trades: arr(p.trades), entity: s(p.entity), entityId: s(p.entityId), primary: !!p.primary, alsoEmails: [], alsoPhones: [] };
    idx[k] = o; out.push(o);
  };
  add({ name: r.contact || r.contactName, email: r.email, phone: r.phone, role: r.contactTitle || r.title, trades: [], entity: s(r.legalName || r.name || r.company), entityId: s(r.id), primary: true });
  if (s(r.contactEmail) && low(r.contactEmail) !== low(r.email)) add({ name: r.contactName || '', email: r.contactEmail, phone: '', role: '' });
  if (s(r.rep) || s(r.repEmail)) add({ name: r.rep, email: r.repEmail, phone: r.repPhone, role: 'rep' });
  arr(r.contacts).forEach(function(c){ if (c && typeof c === 'object') add({ name: c.name, email: c.email, phone: c.phone, role: c.role || c.title, trades: tradeList(c.trades || c.trade), entity: c.entity, entityId: c.entityId }); });
  return out;
}
function coNameOf(r){ return s(r && (r.company || r.name)) || s(r && r.name) || s(r && r.id); }
function coItems(list, o){
  o = o || {}; var out = [], seen = {};
  arr(list).forEach(function(r){
    if (!r || !s(r.id) || seen[s(r.id)] || r.archived === true || s(r.mergedInto)) return; seen[s(r.id)] = 1;
    if (o.filter && !o.filter(r)) return;
    var co = s(r.name || r.company) || s(r.id), al = [s(r.company), s(r.dba), s(r.dbaName)].concat(arr(r.aliasNames).map(s), arr(r.entities).map(function(x){ return s(x && x.name); })).filter(function(x){ return x && low(x) !== low(co); });
    var ct = tradesOfRec(r), flag = /^(preferred|dnu)$/.test(low(r.subFlag)) ? low(r.subFlag) : '';
    var pp = peopleOf(r); if (!pp.length) pp = [{ key: 'r:' + s(r.id), name: '', email: '', phone: '', role: '', trades: [], primary: true }];
    pp.forEach(function(p){ out.push({ key: p.email || p.key + '@' + s(r.id), coId: s(r.id), company: co, aliases: al, name: p.name, email: p.email, alsoEmails: arr(p.alsoEmails) /* patch SUBMERGE2 */, phone: p.phone, role: p.role, trades: p.trades.length ? p.trades : ct, coTrades: ct, entity: p.entity, primary: p.primary, flag: flag, rec: r }); });
  });
  return out;
}
function wordsOf(v){ return low(v).replace(/['‘’`]/g, '').replace(/[^a-z0-9@.&]+/g, ' ').split(/\s+/).filter(Boolean); }
function coSearch(items, q, o){
  o = o || {}; var W = wordsOf(q).filter(function(w){ return w.length >= 1; }); if (!W.length || low(q).replace(/\s+/g, '').length < (o.min || 2)) return [];
  var pick = o.pickable || function(x){ return !!x.email; }, max = o.max || 12, groups = [], G = {};
  arr(items).forEach(function(x){ if (!x) return; var k = s(x.coId) || 'k:' + s(x.key); var g = G[k]; if (!g) { g = G[k] = { coId: k, company: s(x.company), aliases: arr(x.aliases), flag: x.flag || '', items: [] }; groups.push(g); } g.items.push(x); });
  var inText = function(t, w){ return t.indexOf(w) > -1; };
  var starts = function(ws, w){ return ws.some(function(x){ return x.indexOf(w) === 0; }); };
  var hits = [];
  groups.forEach(function(g){
    var coT = low([g.company].concat(g.aliases).join(' ')), coW = wordsOf(coT), trT = low(g.items.map(function(x){ return arr(x.coTrades || x.trades).join(' '); }).join(' '));
    var coHit = W.every(function(w){ return inText(coT, w) || inText(trT, w); });
    var pHit = g.items.filter(function(x){ var nw = wordsOf(x.name), em = low(x.email), rl = low(x.role) + ' ' + low(arr(x.trades).join(' '));
      return W.every(function(w){ return starts(nw, w) || (em && em.indexOf(w) === 0) || (w.indexOf('@') > -1 && em.indexOf(w) > -1) || inText(rl, w) || inText(coT, w); }) && !W.every(function(w){ return inText(coT, w); }); });
    if (coHit) hits.push({ g: g, co: true, r: (coW.some(function(x){ return x.indexOf(W[0]) === 0; }) ? 0 : 1) });
    else if (pHit.length) hits.push({ g: g, co: false, p: pHit, r: 0 });
  });
  hits.sort(function(a, b){ return (a.co ? 0 : 1) - (b.co ? 0 : 1) || (a.g.flag === 'preferred' ? 0 : 1) - (b.g.flag === 'preferred' ? 0 : 1) || a.r - b.r || a.g.company.localeCompare(b.g.company); });
  var rows = [];
  hits.slice(0, max).forEach(function(h){
    var g = h.g, ok = g.items.filter(pick);
    if (h.co && g.items.length > 1) {
      rows.push({ kind: 'co', coId: g.coId, company: g.company, label: g.company, n: g.items.length, keys: ok.map(function(x){ return x.key; }), items: g.items, flag: g.flag });
      g.items.forEach(function(x){ rows.push({ kind: 'person', key: x.key, coId: g.coId, company: g.company, item: x, under: true, pickable: pick(x) }); });
    } else (h.co ? g.items : h.p).forEach(function(x){ rows.push({ kind: 'person', key: x.key, coId: g.coId, company: g.company, item: x, under: false, solo: g.items.length === 1, pickable: pick(x) }); });
  });
  return rows;
}
var GENERIC = { roofing: 1, plumbing: 1, electric: 1, electrical: 1, hvac: 1, painting: 1, paint: 1, concrete: 1, drywall: 1, flooring: 1, memphis: 1, mid: 1, south: 1, southern: 1, tn: 1, american: 1, quality: 1, pro: 1, pros: 1, best: 1, first: 1, all: 1, a: 1, j: 1, s: 1, m: 1, and: 1, of: 1,
  home: 1, homes: 1, general: 1, mechanical: 1, landscaping: 1, lawn: 1, tile: 1, glass: 1, fence: 1, fencing: 1, masonry: 1, cleaning: 1, us: 1, usa: 1, mid_south: 1, tri: 1, state: 1, city: 1, metro: 1, premier: 1, elite: 1, superior: 1, precision: 1, reliable: 1, affordable: 1, custom: 1 };
function simName(a, b){
  if (!a || !b || a === b) return false;
  var fa = a.split(' ')[0], fb = b.split(' ')[0];
  if (fa !== fb || fa.length < 4 || GENERIC[fa] || /^\d+$/.test(fa)) return false;
  return similarCo(a, b) || a.indexOf(fa + ' ') === 0 || b.indexOf(fb + ' ') === 0;
}
function coRelate(a, b){
  var why = [];
  var da = {}, db = {};
  emailsReal(a).forEach(function(e){ if (!freeMail(e)) da[domainOf(e)] = 1; }); emailsReal(b).forEach(function(e){ if (!freeMail(e)) db[domainOf(e)] = 1; });
  if (Object.keys(da).some(function(d){ return db[d]; })) why.push('same e-mail domain');
  var pa = phonesOf(a), pb = phonesOf(b); if (pa.some(function(p){ return pb.indexOf(p) > -1; })) why.push('same phone');
  var ca = cosOf(a), cb = cosOf(b); if (ca.some(function(x){ return cb.some(function(y){ return x === y || simName(x, y); }); })) why.push('similar name');
  return why;
}
function coPlan(list, opts){
  opts = opts || {}; var tomb = opts.tomb || function(){ return false; }, ns = opts.notSame || {}, seen = {};
  var L = arr(list).filter(function(r){ if (!r || !s(r.id) || seen[s(r.id)] || tomb(r.id) || r.archived === true || s(r.mergedInto)) return false; seen[s(r.id)] = 1; return isSubRec(r) || (r.isSub !== false && !!r.portal); });
  var dp = dupPlan(L, { notSame: ns, tomb: tomb }), skip = {};
  dp.review.forEach(function(v){ skip[pairKey(v.a.id, v.b.id)] = 1; });
  dp.groups.forEach(function(g){ var ids = [g.main].concat(g.dups).map(function(r){ return s(r.id); }); ids.forEach(function(x){ ids.forEach(function(y){ if (x < y) skip[pairKey(x, y)] = 1; }); }); });
  /* candidates by bucket (domain / phone / the first word of the name) — never every pair */
  var B = {}, put = function(k, r){ (B[k] = B[k] || []).push(r); };
  L.forEach(function(r){
    var ks = {};
    emailsReal(r).forEach(function(e){ if (!freeMail(e)) ks['d:' + domainOf(e)] = 1; });
    phonesOf(r).forEach(function(p){ ks['p:' + p] = 1; });
    cosOf(r).forEach(function(c){ var f = c.split(' ')[0]; if (f.length >= 4 && !GENERIC[f]) ks['n:' + f] = 1; });
    Object.keys(ks).forEach(function(k){ put(k, r); });
  });
  var no = function(a, b){ return !!ns[pairKey(a.id, b.id)] || arr(a.subNotSame).indexOf(s(b.id)) > -1 || arr(b.subNotSame).indexOf(s(a.id)) > -1; };
  var done = {}, out = [];
  Object.keys(B).forEach(function(k){
    var g = B[k]; if (g.length < 2 || g.length > 25) return;   /* a bucket of 25+ (a shared office line, a common first word) proves nothing */
    for (var i = 0; i < g.length; i++) for (var j = i + 1; j < g.length; j++) {
      var a = g[i], b = g[j], key = pairKey(a.id, b.id); if (done[key] || skip[key]) continue; done[key] = 1;
      if (no(a, b) || isSubRec(a) !== isSubRec(b)) continue;
      var why = coRelate(a, b); if (!why.length) continue;
      out.push({ a: a, b: b, why: why.join(' + '), key: key });
    }
  });
  return out.sort(function(x, y){ return y.why.split('+').length - x.why.split('+').length || coNameOf(x.a).localeCompare(coNameOf(y.a)); });
}
var API = { portalApply: portalApply, portalMerge: portalMerge, portalRec: portalRec, portalBlock: portalBlock, match: match, merge: merge, normCo: normCo, phone10: phone10, emailsOf: emailsOf, phonesOf: phonesOf, keyOf: keyOf, sbpId: sbpId, similarCo: similarCo,
  dupPlan: dupPlan, otherName: otherName, relate: relate, dupSignals: dupSignals, nearEmail: nearEmail, fullerContact: fullerContact, samePersonName: samePersonName, emailCore: emailCore,   /* patch SUBMERGE2 */
  mergeSubs: mergeSubs, undoMerge: undoMerge, resplit: resplit, papersOf: papersOf, staffOnly: staffOnly, resolve: resolve, resolveName: resolveName, mergedIdsOf: mergedIdsOf, fileSig: fileSig, pairKey: pairKey,   /* patch SUBMERGE */
  peopleOf: peopleOf, coItems: coItems, coSearch: coSearch, coPlan: coPlan, coRelate: coRelate, freeMail: freeMail, domainOf: domainOf, tradesOfRec: tradesOfRec, foreignDomain: foreignDomain, contactForeign: contactForeign };   /* patch INVONCE */   /* patch SUBCO */
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcSubMatch = API;
})(typeof window !== 'undefined' ? window : null);
