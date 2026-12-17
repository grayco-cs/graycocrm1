/* GrayCo — patch BIDNOCUST (owner 12/17, after LEADNAME: "a job title can now BE the customer's name — James Joyner"): a sub never sees
   the customer's name on the BID SITE either — the job lists, the job page, 🧰 My jobs (awarded), agreements / invoices, the 📱 share-link
   page, and the invite / notice e-mails and texts the bid site and the CRM's 🏗 Bid portal send to subs.
   netlify/functions/_lib/bidnocust.js — builds on _lib/subnocust.js (SUBNOCUST, the GrayCo sub portal's rule):
     personLike(t)          → true for a bare person's name ("James Joyner", "Pat & Lee Quillon"), never an address / company / job type
     names(rec)             → subnocust's customer fields + LEADNAME's record name when it is a person (a residential lead / job named
                              after the customer) + contact name fields
     place(o, rec)          → "street, city" (the job's own address, else the CRM record's)
     withPerson(p)          → a copy of a CRM job whose LEADNAME person-name is also its clientName (so subnocust.title / scrub take it out)
     build(entries, keep)   → one combined matcher: entries [{ names, place }] → every full name (and "<Last> Residence / Family / Home",
                              "the <Last>s") becomes that job's place; keep = names never touched (staff, the sub's own company / contact)
     scrub(out, L)          → the same answer with those names replaced (links / file refs / e-mail and phone fields untouched; e-mail
                              addresses inside text kept whole)
     run(fn, loader)        → runs fn with the mail / text guard on: a Resend e-mail or a Twilio text sent meanwhile to anyone who is not
                              GrayCo staff and not the customer has the names scrubbed (loader() → { L, staffPhones, custEmails, custPhones })
   Full names only across all jobs (a last name alone — "Price", "Brown" — is an ordinary word on another job's page). */
'use strict';
const { AsyncLocalStorage } = require('async_hooks');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function NC(){ return require('./subnocust.js'); }
const WORK = /\b(roof|roofs|roofing|re-?roof|kitchen|bath|baths|bathroom|remodel|remodeling|replacement|replace|repair|repairs|siding|gutter|gutters|deck|fence|paint|painting|window|windows|door|doors|hvac|plumbing|electrical|drywall|floor|flooring|addition|renovation|restoration|storm|hail|wind|water|fire|mold|damage|claim|interior|exterior|basement|garage|concrete|foundation|insurance|build|built|new|job|project|phase|unit|suite|building|church|school|clinic|office|store|shop|llc|inc|corp|co|company|group|center|centre|apartments?|plaza|estimate|inspection|caller|club|clubhouse|hotel|motel|inn|lodge|bank|hospital|academy|college|university|library|museum|tower|towers|mall|market|restaurant|cafe|grill|bar|hall|park|village|villas?|manor|estates|homes|properties|partners|holdings|enterprises|services|solutions|systems|industries|associates|foods|auto|motors|dental|medical|health|pharmacy|ministries|fellowship|baptist|methodist|temple|gym|fitness|warehouse|factory|plant|depot|station|lofts|condos?|townhomes|hoa|association|district|authority|department|dept|labs?|studio|salon|spa|bakery|brewery|winery|farm|ranch|marina|airport|terminal|garden|gardens|commons|square|crossing|pointe?|landing|ridge|heights|hills|creek|lake|river|bay|harbor|street|st|ave|avenue|road|rd|drive|dr|lane|ln|blvd|court|ct|way|place|pl|hwy|highway|cove|cv|parkway|pkwy|circle|cir|trail|tr|terrace|county|city|of|the|for|at|on|in|to|by)\b/i;
/* a bare person's name: 2–4 capitalised words (an initial allowed, "&" / "and" between two first names), no digit, no job / place word */
function personLike(t){
  t = s(t).replace(/\s+/g, ' ');
  if (!t || t.length > 60 || /\d|@|[·—–|:/,()]/.test(t) || WORK.test(t)) return false;
  return /^[A-Z][A-Za-z'’.-]+(?:\s+(?:&|and)\s+[A-Z][A-Za-z'’.-]+)?(?:\s+[A-Z][A-Za-z'’.-]*){1,3}$/.test(t);
}
function commercial(rec){ return !!rec && (rec.isCommercial === true || rec.commercial === true || /commercial/i.test(s(rec.projectType || rec.jobType || rec.type))); }
function addrOf(o){ const loc = o && o.location && typeof o.location === 'object' ? o.location.address : ''; return s(o && (o.address || o.jobAddress || o.siteAddress || o.street)) || s(loc); }
function cityOf(o){ const loc = o && o.location && typeof o.location === 'object' ? o.location.city : ''; return s(o && (o.city || o.jobCity)) || s(loc); }
function placeOne(o){
  const a = addrOf(o); if (!a) return s(cityOf(o));
  const parts = a.split(',').map(s).filter(Boolean), c = cityOf(o);
  const street = parts[0] || '', city = c || (parts[1] && !/^\w{2}\s*\d{5}/.test(parts[1]) && !/^\d/.test(parts[1]) ? parts[1] : '');
  return street && city && street.toLowerCase().indexOf(city.toLowerCase()) < 0 ? street + ', ' + city : street || city;
}
function place(o, rec){ return placeOne(o) || placeOne(rec) || 'the job'; }
function names(rec){
  if (!rec || typeof rec !== 'object') return [];
  if (commercial(rec)) return [];   /* a commercial job is bid by its project / company name ("Demo Clinic") and may show its owner / GC on purpose (showOwnerGc) */
  const out = NC().names(rec).filter(function(n){ return n.indexOf(' ') > 0 && personLike(n); });   /* full names that look like a person (subnocust also gives last names alone; an unflagged company client stays) */
  [rec.contactName, rec.contact, rec.person, rec.primaryContact, rec.homeownerName, [s(rec.firstName), s(rec.lastName)].join(' ')].forEach(function(n){ n = s(n).replace(/\s+/g, ' '); if (personLike(n)) out.push(n); });
  if (!commercial(rec) && personLike(rec.name)) out.push(s(rec.name).replace(/\s+/g, ' '));   /* LEADNAME: a residential lead / job is named after the person */
  return out.filter(function(n, i, a){ return n.length >= 5 && a.indexOf(n) === i; });
}
function withPerson(p){
  if (!p || typeof p !== 'object') return p;
  const n = names(p).filter(function(x){ return NC().names(p).indexOf(x) < 0; });
  return n.length ? Object.assign({}, p, { clientName: s(p.clientName) || n[0], homeowner: s(p.homeowner) || n[1] || '' }) : p;
}
const STOP_LAST = /^(family|residence|house|home|llc|inc|corp|company|trust|the|and|jr|sr|ii|iii)$/i;
function build(entries, keep){
  const map = {}, pats = [];
  (Array.isArray(entries) ? entries : []).forEach(function(e){
    if (!e) return; const pl = s(e.place) || 'the job';
    (Array.isArray(e.names) ? e.names : []).forEach(function(n){
      n = s(n).replace(/\s+/g, ' '); if (n.length < 5 || n.indexOf(' ') < 0) return;
      const k = low(n); if (map[k] == null) { map[k] = pl; pats.push(esc(n).replace(/ /g, '\\s+')); }
      const w = n.split(' ').filter(function(x){ return /^[A-Za-z'’-]{4,}$/.test(x) && !STOP_LAST.test(x); }), last = w[w.length - 1];
      if (last) { const r = '(?:the\\s+' + esc(last) + 's|' + esc(last) + '\\s+(?:residence|family|home|house|household|res\\.?))';
        const kk = '~' + low(last); if (map[kk] == null) { map[kk] = pl; pats.push(r); } }
    });
  });
  if (!pats.length) return null;
  pats.sort(function(a, b){ return b.length - a.length; });
  const re = new RegExp('\\b(?:' + pats.join('|') + ')(?:\'s|’s)?(?=$|[^A-Za-z0-9])', 'gi');
  const kp = (Array.isArray(keep) ? keep : []).map(function(k){ return s(k).replace(/\s+/g, ' '); }).filter(function(k, i, a){ return k.length >= 3 && !map[low(k)] && a.indexOf(k) === i; }).sort(function(a, b){ return b.length - a.length; });
  return { re: re, map: map, keep: kp };
}
function lookup(L, m){
  const t = low(m).replace(/\s+/g, ' ').replace(/(?:'s|’s)$/, '');
  if (L.map[t] != null) return L.map[t];
  const x = /^the (\S+)s$/.exec(t) || /^(\S+) (?:residence|family|home|house|household|res\.?)$/.exec(t);
  return x && L.map['~' + x[1]] != null ? L.map['~' + x[1]] : 'the job';
}
function scrubStr(v, L){
  if (!v || typeof v !== 'string' || /^(https?:|data:|blob:|mailto:|tel:|sms:)/i.test(v)) return v;
  L.re.lastIndex = 0; if (!L.re.test(v)) { L.re.lastIndex = 0; return v; } L.re.lastIndex = 0;
  let t = v; const held = [];
  const hold = function(k){ let i = held.indexOf(k); if (i < 0) { i = held.length; held.push(k); } return '\u0002' + i + '\u0003'; };
  t = t.replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g, function(m){ return hold(m); });   /* an e-mail address stays whole */
  t = t.replace(/https?:\/\/[^\s"'<>]+/g, function(m){ return hold(m); });   /* a link stays whole */
  L.keep.forEach(function(k){ if (t.indexOf(k) > -1) t = t.split(k).join(hold(k)); });
  t = t.replace(L.re, function(m){ return hold(lookup(L, m)); }); L.re.lastIndex = 0;
  return held.length ? t.replace(/\u0002(\d+)\u0003/g, function(m, i){ return held[+i]; }) : t;
}
const SKIP = { url: 1, ref: 1, href: 1, maps: 1, thumb: 1, thumbRef: 1, hash: 1, token: 1, fileRef: 1, downloadUrl: 1, dataUrl: 1, pdf: 1, id: 1 };   /* not 'data': the bid site's load answer is { data: { jobs } } (links / data: URLs are skipped by their value) */
const CONTACT_KEY = /email|mail|phone|tel/i;
function scrub(out, L, depth){
  if (!L) return out;
  depth = depth || 0; if (depth > 14) return out;
  if (typeof out === 'string') return scrubStr(out, L);
  if (Array.isArray(out)) return out.map(function(x){ return scrub(x, L, depth + 1); });
  if (out && typeof out === 'object') { const o = {}; Object.keys(out).forEach(function(k){ o[k] = (SKIP[k] || CONTACT_KEY.test(k)) ? out[k] : scrub(out[k], L, depth + 1); }); return o; }
  return out;
}
/* the entries for a set of CRM projects / leads and bid-site jobs (a bid job linked to a CRM job / lead takes that record's names; an unlinked
   residential bid job whose title is a bare person's name is that name) */
function entries(o){
  o = o || {}; const out = [], byP = {}, byL = {};
  const comP = {}, comL = {};   /* a CRM job / lead posted as a commercial bid job (no project type = commercial on the bid site) is bid by its own name */
  (Array.isArray(o.jobs) ? o.jobs : []).forEach(function(j){ if (j && low(j.projectType) !== 'residential') { if (s(j.crmProjectId)) comP[s(j.crmProjectId)] = 1; if (s(j.crmLeadId)) comL[s(j.crmLeadId)] = 1; } });
  (Array.isArray(o.projects) ? o.projects : []).forEach(function(p){ if (p && p.id != null) byP[s(p.id)] = p; const n = p && comP[s(p.id)] ? [] : names(p); if (n.length) out.push({ names: n, place: place(p) }); });
  (Array.isArray(o.leads) ? o.leads : []).forEach(function(l){ if (l && l.id != null) byL[s(l.id)] = l; const n = l && comL[s(l.id)] ? [] : names(l); if (n.length) out.push({ names: n, place: place(l) }); });
  (Array.isArray(o.customers) ? o.customers : []).forEach(function(c){ const n = names(Object.assign({}, c, { isCommercial: c && (c.isCommercial || c.company) })); if (n.length) out.push({ names: n, place: place(c) }); });
  (Array.isArray(o.jobs) ? o.jobs : []).forEach(function(j){
    if (!j) return; const rec = byP[s(j.crmProjectId)] || byL[s(j.crmLeadId)] || null, pl = place(j, rec);
    const resi0 = low(j.projectType) === 'residential', n = rec && resi0 ? names(rec) : [];
    const resi = low(j.projectType) === 'residential';   /* the bid site: no project type = commercial (subportal.js commercialJob) */
    if (resi && !commercial(rec)) [j.crmProjectName, j.title].forEach(function(t){ if (personLike(t)) n.push(s(t)); });
    if (n.length) out.push({ names: n, place: pl });
  });
  return out;
}
/* ── the mail / text guard (only inside run(); a Netlify function is its own process, tests share one — hence AsyncLocalStorage) ── */
const ALS = new AsyncLocalStorage();
const RESEND = /^https:\/\/api\.resend\.com\/emails(\/batch)?$/, TWILIO = /^https:\/\/api\.twilio\.com\/2010-04-01\/Accounts\/[^/]+\/Messages\.json$/;
function staffMail(e){ return /@grayco-cs\.com$/i.test(s(e)); }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
async function guardBody(url, init, st){
  if (!init || typeof init.body !== 'string') return init;
  const ctx = await st.load(); if (!ctx || !ctx.L) return init;
  if (TWILIO.test(url)) {
    const q = new URLSearchParams(init.body), to = d10(q.get('To'));
    if (!to || (ctx.staffPhones && ctx.staffPhones.has(to)) || (ctx.custPhones && ctx.custPhones.has(to))) return init;
    const b = q.get('Body'), nb = scrubStr(s(b), ctx.L); if (nb === s(b)) return init;
    q.set('Body', nb); return Object.assign({}, init, { body: q.toString() });
  }
  let b; try { b = JSON.parse(init.body); } catch (e) { return init; }
  const one = function(m){
    if (!m || typeof m !== 'object') return m;
    const to = [].concat(m.to || [], m.cc || [], m.bcc || []).map(low).filter(Boolean);
    if (!to.length || to.every(staffMail) || to.some(function(e){ return ctx.custEmails && ctx.custEmails.has(e); })) return m;
    const o = Object.assign({}, m); ['subject', 'html', 'text'].forEach(function(k){ if (typeof o[k] === 'string') o[k] = scrubStr(o[k], ctx.L); }); return o;
  };
  const nb = Array.isArray(b) ? b.map(one) : one(b);
  return Object.assign({}, init, { body: JSON.stringify(nb) });
}
function install(){
  const g = global; if (typeof g.fetch !== 'function' || g.fetch.__gcBidNoCust) return;   /* on TOP of the others (the data-entry / quiet-hours guard holds a text before it reaches a wrapper under it); a second layer only re-checks */
  const orig = g.fetch;
  const w = async function(url, init){
    const st = ALS.getStore(), u = String(url && url.url ? url.url : url);
    if (st && (RESEND.test(u) || TWILIO.test(u)) && init && (init.method || 'GET').toUpperCase() === 'POST') { try { init = await guardBody(u, init, st); } catch (e) {} }
    return orig.apply(this, [url, init]);
  };
  w.__gcBidNoCust = true; w.__orig = orig;
  Object.keys(orig).forEach(function(k){ if (!(k in w)) try { w[k] = orig[k]; } catch (e) {} });
  g.fetch = w;
}
function run(fn, loader){
  install();
  let memo = null;
  const st = { load: function(){ if (!memo) memo = Promise.resolve().then(loader).catch(function(){ return null; }); return memo; } };
  return ALS.run(st, fn);
}
function guarded(){ return !!ALS.getStore(); }
module.exports = { personLike, names, place, withPerson, build, scrub, scrubStr, entries, run, install, guarded, commercial };
