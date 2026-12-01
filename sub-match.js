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
  var t = low(v).replace(/&/g, ' and ').replace(/\bl\.?\s?l\.?\s?c\b\.?/g, ' llc ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function(w){ return w && !STOP[w]; });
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
  var link = pool.filter(function(r){ return (s(x.crmId) && s(r.id) === s(x.crmId)) || (s(x.portalUserId) && s(r.bidPortalUserId) === s(x.portalUserId)) || (alias && (s(r.id) === alias || arr(r.portalAliases).indexOf(alias) > -1)); })[0];
  if (link) return { kind: 'strong', rec: link, why: 'linked', cands: [{ rec: link, why: 'linked' }] };
  /* 2. e-mail / phone / company name */
  var xe = emailsOf({ email: x.email, altEmails: x.altEmails }), xp = phonesOf({ phone: x.phone, altPhones: x.altPhones }), xc = cosOf({ name: x.company, dba: x.dba });
  var hits = [];
  pool.forEach(function(r){
    var why = [];
    if (xe.length && emailsOf(r).some(function(e){ return xe.indexOf(e) > -1; })) why.push('e-mail');
    if (xp.length && phonesOf(r).some(function(p){ return xp.indexOf(p) > -1; })) why.push('phone');
    if (xc.length && cosOf(r).some(function(c){ return xc.indexOf(c) > -1; })) why.push('company name');
    if (why.length) hits.push({ rec: r, why: why.join(' + ') });
  });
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
function portalBlock(a){
  return { userId: s(a.portalUserId), role: a.role === 'supplier' ? 'supplier' : 'sub', status: s(a.status) || 'pending', signupAt: s(a.signupAt), approvedAt: s(a.approvedAt), lastSignInAt: s(a.lastSignInAt),
    bids: +a.bids || 0, quotes: +a.quotes || 0, emailUnconfirmed: a.emailUnconfirmed === true, yearsInBusiness: a.yearsInBusiness || null, numEmployees: a.numEmployees || null,
    docs: arr(a.docs).map(function(d){ return { id: s(d.id), kind: s(d.kind), type: s(d.type), label: s(d.label), name: s(d.name), exp: s(d.exp), at: s(d.at), exempt: d.exempt === true || undefined, rejected: d.rejected === true || undefined, file: d.file !== false }; }),
    team: arr(a.team).map(function(m){ return { name: s(m.name), email: low(m.email), phone: s(m.phone), status: s(m.status) }; }) };
}
function portalMerge(rec, a, at){
  at = at || new Date().toISOString();
  var what = [], says = {};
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
var API = { portalApply: portalApply, portalMerge: portalMerge, portalRec: portalRec, portalBlock: portalBlock, match: match, merge: merge, normCo: normCo, phone10: phone10, emailsOf: emailsOf, phonesOf: phonesOf, keyOf: keyOf, sbpId: sbpId, similarCo: similarCo };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcSubMatch = API;
})(typeof window !== 'undefined' ? window : null);
