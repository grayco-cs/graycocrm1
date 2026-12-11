/* ============================================================================
   pmtrack.js: WHO GETS THE LEAD CREDIT, and the job's ASSIGNMENT HISTORY (patch PMTRACK)

   Owner (12/4), looking at a Bidding job whose PM and "who brought it in" were the person who made its GrayCo Photos
   project: "we gave <PM> this job how do we track that better it should've never been made his job".
   Owner's rule (12/4): "its pms lead if it goes directly into crm as project appointment or photos without being in crm
   ever before" · "all leads in crm have to go to a pm directed by admin".

   THE RULE (one function, creditRule; the server and the CRM page run this same file):
     1. PM's OWN lead: a PM (a PM-role user) made it HIMSELF as a new project, an appointment or a GrayCo Photos project,
        AND the customer / address was never in the CRM before: no lead (archived ones too), Lead Inbox item, bid, job,
        customer, schedule item, call or text at that address (suffix / unit / city / case / punctuation ignored), with
        that phone, that e-mail, or a customer name that is close enough. The PM stays that PM. The credit is still only
        "❓ Own lead — confirm" until an Admin / Owner presses Confirm: until then the pay reads it as a GrayCo lead
        (commissionSource 'company', ownLead / leadIsMine false); "Not theirs" makes it a GrayCo lead for good.
     2. Everything else is a GrayCo lead: anything that came in through GrayCo (website, LSA, ads, calls, bids@ / leads@,
        partners, referrals), anything an Admin / Owner / Office entered, and anything already in the CRM before (an
        earlier record wins). Only Admin / Owner / Office give those to a PM. A GrayCo Photos project for an address that
        is already in the CRM gets no PM by itself ("Needs a PM").
     3. An admin's choice (leadSourceOverride, a decided ownLeadClaim) and a person-typed PM (the _fe map) always stand.
   ASSIGNMENT HISTORY: job.assignLog = [{ id, at, field, from, to, by, auto, why }] — every change of the PM, lead owner,
   brought-in-by or commission source (and the own-lead Confirm / Not theirs), who (a person, or "auto: <rule>"), when,
   from → to, why. Entries are only ever added (never purged); copies on two computers union by id.
   Pure: no I/O, no timers.
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function ms(v){
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  var n = Number(v); if (isFinite(n) && s(v) !== '') return n < 1e12 ? n * 1000 : n;
  var d = Date.parse(v); return isNaN(d) ? 0 : d;
}
function ymd(t){ try { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); } catch (e) { return ''; } }

/* ── addresses: "123 N. Oak Hollow Pass, Apt 4, Bartlett TN 38135" and "123 north oak hollow ps" are the same place ── */
var SUF = { street: 'st', st: 'st', str: 'st', road: 'rd', rd: 'rd', avenue: 'ave', ave: 'ave', av: 'ave', drive: 'dr', dr: 'dr', drv: 'dr', lane: 'ln', ln: 'ln',
  court: 'ct', ct: 'ct', crt: 'ct', boulevard: 'blvd', blvd: 'blvd', highway: 'hwy', hwy: 'hwy', place: 'pl', pl: 'pl', circle: 'cir', cir: 'cir', parkway: 'pkwy',
  pkwy: 'pkwy', cove: 'cv', cv: 'cv', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', way: 'way', wy: 'way', pass: 'ps', ps: 'ps', pas: 'ps', point: 'pt', pt: 'pt',
  loop: 'lp', lp: 'lp', square: 'sq', sq: 'sq', crossing: 'xing', xing: 'xing', run: 'run', path: 'path', pike: 'pike', bend: 'bnd', bnd: 'bnd', ridge: 'rdg', rdg: 'rdg',
  hollow: 'holw', holw: 'holw', glen: 'gln', gln: 'gln', creek: 'crk', crk: 'crk', hill: 'hl', hl: 'hl', hills: 'hls', hls: 'hls', heights: 'hts', hts: 'hts',
  meadow: 'mdw', mdw: 'mdw', meadows: 'mdws', mdws: 'mdws', park: 'park', plaza: 'plz', plz: 'plz', row: 'row', walk: 'walk', alley: 'aly', aly: 'aly', expressway: 'expy', expy: 'expy', freeway: 'fwy', fwy: 'fwy' };
var DIR = { north: 'n', n: 'n', south: 's', s: 's', east: 'e', e: 'e', west: 'w', w: 'w', northeast: 'ne', ne: 'ne', northwest: 'nw', nw: 'nw', southeast: 'se', se: 'se', southwest: 'sw', sw: 'sw' };
var UNIT = /^(apt|apartment|unit|ste|suite|bldg|building|lot|rm|room|fl|floor|spc|space|trlr|no)$/;
var STATE = /^(tn|ms|ar|al|ga|ky|mo|tx|la|tennessee|mississippi|arkansas|alabama|georgia|kentucky|missouri|texas|louisiana|usa|us)$/;
/* → { full: '123noakhollowps', loose: '123oakhollow' } or null (no house number) */
function addrKey(a){
  var t = low(a).replace(/#\s*\w+/g, ' ').replace(/[.,;:()'"\/\\-]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  var w = t.split(' '), i = 0;
  while (i < w.length && !/^\d+[a-z]?$/.test(w[i])) i++;   /* the house number starts the street line */
  if (i >= w.length) return null;
  var num = w[i].replace(/[a-z]$/, ''), rest = [], dirs = [];
  for (var k = i + 1; k < w.length; k++) {
    var x = w[k];
    if (UNIT.test(x)) { k++; continue; }   /* "apt 4": the unit and its number are left out */
    if (/^\d{5}$/.test(x) || STATE.test(x)) break;   /* zip / state: the end of the street line */
    if (DIR[x] && !rest.length) { dirs.push(DIR[x]); continue; }
    rest.push(x);
  }
  var si = -1; for (var q = rest.length - 1; q >= 1; q--) if (SUF[rest[q]]) { si = q; break; }   /* the LAST suffix word ends the street ("Oak Hollow Pass"); a city after it is left out */
  var name = si > 0 ? rest.slice(0, si) : rest.slice(0, 2), suf = si > 0 ? SUF[rest[si]] : '';
  if (!name.length) return null;
  name = name.map(function(x){ return SUF[x] && x !== name[0] ? SUF[x] : x; });
  return { full: num + dirs.join('') + name.join('') + suf, nd: num + name.join('') + suf, loose: num + name.join(''), suf: suf };
}
function sameAddr(a, b){
  var x = typeof a === 'object' && a ? a : addrKey(a), y = typeof b === 'object' && b ? b : addrKey(b);
  if (!x || !y) return false;
  if (x.full === y.full || x.nd === y.nd) return true;
  if ((!x.suf || !y.suf) && x.loose === y.loose && x.loose.length >= 5) return true;   /* "123 Oak Hollow" vs "123 Oak Hollow Pass" */
  var p = x.nd.length <= y.nd.length ? [x.nd, y.nd] : [y.nd, x.nd];
  return p[0].length >= 8 && p[1].indexOf(p[0]) === 0;   /* "123 Oak Hollow" (hollow read as the suffix) vs "123 Oak Hollow Pass" */
}
function phoneKey(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 && !/^(\d)\1{9}$/.test(d) ? d : ''; }
function emailKey(v){ var e = low(v); return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : ''; }
var NOISE = /^(mr|mrs|ms|dr|jr|sr|ii|iii|the|and|llc|inc|co|corp|company|ltd|of|residence|home|house|property|job|lead|new|project)$/;
function nameKey(v){ return low(v).replace(/&/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w && !NOISE.test(w); }); }
function lev(a, b){
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
  var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
  for (i = 1; i <= a.length; i++) { var c = [i]; for (j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
}
/* a person / company name close enough: the same words (any order), or first + last word equal, or one letter off */
function sameName(a, b){
  var x = Array.isArray(a) ? a : nameKey(a), y = Array.isArray(b) ? b : nameKey(b);
  if (!x.length || !y.length) return false;
  var jx = x.join(' '), jy = y.join(' ');
  if (jx.length < 5 || jy.length < 5) return false;
  if (x.length < 2 && y.length < 2) return jx === jy && jx.length >= 6;
  if (x.slice().sort().join(' ') === y.slice().sort().join(' ')) return true;
  if (x.length >= 2 && y.length >= 2 && x[0] === y[0] && x[x.length - 1] === y[y.length - 1]) return true;
  if (x.length >= 2 && y.length >= 2 && x[x.length - 1] === y[y.length - 1] && x[x.length - 1].length >= 4 && x[0][0] === y[0][0] && (lev(x[0], y[0]) <= 2 || (Math.min(x[0].length, y[0].length) >= 3 && (x[0].indexOf(y[0]) === 0 || y[0].indexOf(x[0]) === 0)))) return true;   /* Jon / Jonathan */
  return jx.length >= 8 && lev(jx, jy) <= 1;
}

/* ── patch LEADSRC2 (owner 12/4): the SAME job typed twice — "4821 Tailsman Pass" (the office's lead) and "4821 Talisman Pass, Demo City,
   MS 38600" (the PM's GrayCo Photos job): same house number, the street name a letter or two off, suffix / city / ZIP ignored ── */
function streetOf(a){ var k = addrKey(a); if (!k) return null; var m = /^(\d+)(.*)$/.exec(k.loose); return m && m[2] ? { num: m[1], name: m[2] } : null; }
function nearAddr(a, b){
  if (sameAddr(a, b)) return true;
  var x = streetOf(a), y = streetOf(b); if (!x || !y || x.num !== y.num) return false;
  var n = Math.min(x.name.length, y.name.length);
  return n >= 4 && lev(x.name, y.name) <= (n >= 7 ? 2 : 1);
}
/* the customer's last name ("Demo Johnson", "Johnson – Roofing" → "johnson") */
function lastName(r){
  if (!r) return '';
  var v = [r.client, r.clientName, r.contactName, r.customer && typeof r.customer !== 'object' ? r.customer : '', r.customerName, r.homeowner, r.contact && typeof r.contact !== 'object' ? r.contact : '', r.name]
    .map(s).filter(Boolean)[0] || '';
  v = v.split(/\s+[–—-]\s+|\(|,/)[0];
  var w = nameKey(v); return w.length ? w[w.length - 1] : '';
}
function sameLast(a, b){ return !!a && !!b && a.length >= 3 && (a === b || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= 1)); }
/* how two records are the same: 'same' (near address AND the same last name, phone or e-mail — the same job), 'address' (only the
   address: an apartment / another unit may be someone else), 'phone' / 'e-mail' (only that), or '' */
function dupKind(a, b){
  if (!a || !b) return '';
  var x = identity(a, 'job'), y = identity(b, 'job');
  var adr = x.addrs.some(function(p){ return y.addrs.some(function(q){ return sameAddr(p, q); }); });
  if (!adr) { var ax = [a.address, a.jobAddress, a.siteAddress, a.propertyAddress].map(s).filter(Boolean), ay = [b.address, b.jobAddress, b.siteAddress, b.propertyAddress].map(s).filter(Boolean);
    adr = ax.some(function(p){ return ay.some(function(q){ return nearAddr(p, q); }); }); }
  var ph = x.phones.some(function(p){ return y.phones.indexOf(p) >= 0; }), em = x.emails.some(function(e){ return y.emails.indexOf(e) >= 0; });
  if (adr && (sameLast(lastName(a), lastName(b)) || ph || em)) return 'same';
  if (adr) return 'address';
  return ph ? 'phone' : em ? 'e-mail' : '';
}
/* ── every record the CRM has, reduced to what identifies the customer ── */
var ADDR_F = ['address', 'jobAddress', 'siteAddress', 'street', 'propertyAddress', 'serviceAddress', 'location', 'customerAddress', 'billingAddress', 'addr'];
var PHONE_F = ['phone', 'clientPhone', 'customerPhone', 'contactPhone', 'mobile', 'cell', 'phone2', 'altPhone', 'callerNumber', 'caller', 'from', 'to', 'number', 'customerNumber'];
var EMAIL_F = ['email', 'clientEmail', 'customerEmail', 'contactEmail', 'email2'];
var NAME_F = ['client', 'clientName', 'customer', 'customerName', 'contactName', 'callerName', 'homeowner', 'owner_name', 'insured'];
function bornAt(r){
  if (!r) return 0;
  var c = [r.createdAt, r.created_at, r.receivedAt, r.created, r.dateAdded, r.ccCreatedAt, r.at, r.date, r.start, r.startAt, r.when, r.time, r.leadExtra && r.leadExtra.receivedAt]
    .map(ms).filter(function(x){ return x > 0; });
  return c.length ? Math.min.apply(null, c) : 0;
}
function pull(r, F, out){ F.forEach(function(f){ var v = r && r[f]; if (v != null && typeof v !== 'object' && s(v)) out.push(s(v)); }); }
function identity(r, kind){
  var o = { addrs: [], phones: [], emails: [], names: [] }, subs = [r, r && r.contact, r && r.leadExtra, r && r.data, r && r.customer && typeof r.customer === 'object' ? r.customer : null].filter(function(x){ return x && typeof x === 'object'; });
  subs.forEach(function(x){
    var a = []; pull(x, ADDR_F, a); a.forEach(function(v){ var k = addrKey(v); if (k) o.addrs.push(k); });
    var p = []; pull(x, PHONE_F, p); p.forEach(function(v){ var k = phoneKey(v); if (k) o.phones.push(k); });
    var e = []; pull(x, EMAIL_F, e); e.forEach(function(v){ var k = emailKey(v); if (k) o.emails.push(k); });
    var n = []; pull(x, NAME_F, n); if (kind === 'customer' || x !== r) pull(x, ['name', 'company'], n);
    if (typeof (r && r.contact) === 'string') n.push(r.contact);
    n.forEach(function(v){ var k = nameKey(v); if (k.length) o.names.push(k); });
  });
  arr(r && r.phones).forEach(function(v){ var k = phoneKey(typeof v === 'object' && v ? v.number || v.phone : v); if (k) o.phones.push(k); });
  arr(r && r.emails).forEach(function(v){ var k = emailKey(typeof v === 'object' && v ? v.email || v.address : v); if (k) o.emails.push(k); });
  return o;
}
function listOf(v){
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') { var k = ['items', 'list', 'entries', 'rows', 'leads', 'calls', 'threads', 'messages', 'log', 'bids']; for (var i = 0; i < k.length; i++) if (Array.isArray(v[k[i]])) return v[k[i]];
    var vals = Object.keys(v).map(function(x){ return v[x]; }); if (vals.length && vals.every(function(x){ return x && typeof x === 'object'; })) return vals.reduce(function(a, x){ return a.concat(Array.isArray(x) ? x : [x]); }, []); }
  return [];
}
/* lists: { leads, archivedLeads, inbox, bids, projects, customers, schedule, calls, texts } (any may be missing; objects holding a list are read) */
var KINDS = { leads: 'lead', archivedLeads: 'lead', deletedProjects: 'job', inbox: 'Lead Inbox item', bids: 'bid', projects: 'job', customers: 'customer', schedule: 'appointment', calls: 'call', texts: 'text' };
/* patch LEADSRC2: the deleted-leads archive (gc_leads_deleted { leads: { id: { rec } } }) → its records, marked deleted */
function archived(v){
  if (Array.isArray(v)) return v.map(function(x){ return x && x.rec && typeof x.rec === 'object' ? Object.assign({ deleted: true }, x.rec) : x; });
  var m = v && typeof v === 'object' && v.leads && typeof v.leads === 'object' && !Array.isArray(v.leads) ? v.leads : null;
  if (!m) return listOf(v);
  return Object.keys(m).map(function(k){ var e = m[k]; return e && e.rec && typeof e.rec === 'object' ? Object.assign({ deleted: true }, e.rec, { id: s(e.rec.id) || k }) : null; }).filter(Boolean);
}
/* patch LEADSRC2: whose own lead a record is (a PM's own / own-lead claim not rejected) — his earlier record of the same person is not a company record */
function ownerOfRec(r){
  var c = r.ownLeadClaim;
  if (c && c.state === 'rejected') return '';
  if (c && s(c.pm)) return s(c.pm);
  return storedOf(r) === 'self' ? s(r.leadOwner || r.broughtInBy || r.pm) : '';
}
function recordsFrom(lists){
  lists = lists || {}; var out = [];
  Object.keys(KINDS).forEach(function(key){
    (key === 'archivedLeads' ? archived(lists[key]) : listOf(lists[key])).forEach(function(r){
      if (!r || typeof r !== 'object' || r.stub || r.demo === true) return;
      var kind = KINDS[key]; if (key === 'leads' && (r.archived || r.deleted)) kind = 'lead';   /* archived / deleted-to-archive leads still count */
      var idn = identity(r, kind);
      if (!idn.addrs.length && !idn.phones.length && !idn.emails.length && !idn.names.length) return;
      out.push({ kind: kind, id: s(r.id || r.key || r.sid || r.callSid), at: bornAt(r), src: s(r.leadSource || r.source || r.origin || r.channel || ''), link: [s(r.pid), s(r.jobId), s(r.projectId), s(r.convertedTo), s(r.jobPid)].filter(Boolean),
        cc: [s(r.ccProjectId), s(r.ccamId)].filter(Boolean), idn: idn, name: s(r.name || r.title || r.client || r.company).slice(0, 80), by: s(r.createdBy || r.addedBy || r.enteredBy), deleted: r.deleted === true, own: companyWhy(r) ? '' : ownerOfRec(r) });   /* patch LEADSRC2: + own */
    });
  });
  return out;
}
/* the earliest record of this customer / place made before the job (not the job itself, nor what it was made from) */
function priorRecord(job, records, creator){
  var j = job || {}, mine = low(creator), at = bornAt(j) || Date.now(), me = identity(j, 'job'), SLACK = 60 * 1000, best = null;
  var own = [s(j.id), s(j.fromLeadId), s(j.leadId), s(j.convertedFrom)].filter(Boolean), myCc = [s(j.ccProjectId), s(j.ccamId)].filter(Boolean);
  arr(records).forEach(function(r){
    if (!r || own.indexOf(r.id) >= 0 || r.link.indexOf(s(j.id)) >= 0) return;
    if (myCc.length && r.cc.some(function(c){ return myCc.indexOf(c) >= 0; }) && r.kind === 'job' && r.at >= at - SLACK) return;
    if (!r.at || r.at >= at - SLACK) return;   /* undated or same moment: not "before" */
    if (mine && low(r.own) === mine) return;   /* patch LEADSRC2: the PM's own earlier record of the same person */
    var via = '';
    if (me.addrs.some(function(a){ return r.idn.addrs.some(function(b){ return sameAddr(a, b); }); })) via = 'address';
    else if (me.phones.some(function(p){ return r.idn.phones.indexOf(p) >= 0; })) via = 'phone';
    else if (me.emails.some(function(e){ return r.idn.emails.indexOf(e) >= 0; })) via = 'e-mail';
    else if (me.names.some(function(n){ return r.idn.names.some(function(m){ return sameName(n, m); }); })) via = 'customer name';
    if (!via) return;
    if (!best || r.at < best.at) best = { kind: r.kind, id: r.id, at: r.at, via: via, src: r.src, label: 'same ' + via + ' as ' + (r.kind === 'Lead Inbox item' ? 'a ' : 'the ') + r.kind + (r.name ? ' "' + r.name + '"' : '') + (r.deleted ? ' (deleted)' : '') + (r.src ? ' from ' + r.src : '') + ' on ' + ymd(r.at) };   /* patch LEADSRC2: what matched, never the phone / e-mail itself */
  });
  return best;
}

/* ── people (roles, never names) ── */
function roleText(u){ return low([u && u.role, u && u.title, u && u.profile].map(s).join(' ')); }
function isPrivileged(u){ if (!u) return false; var r = u.roles || {}; return low(u.payType) === 'owner' || !!r.admin || !!r.office || /\b(admin|owner|office|bookkeep|accounting|reception|marketing)\b/.test(roleText(u)) || /^office@/.test(low(u.email)); }
function isAdminOwner(u){ if (!u) return false; return low(u.payType) === 'owner' || !!(u.roles && u.roles.admin) || /^(admin|owner)$/.test(low(u.role)) || u.isOwner === true; }
function isPmRole(u){ if (!u || u.active === false || isPrivileged(u)) return false; return /project manager|\bpm\b|\bapm\b|assistant pm/.test(roleText(u)); }
function userNamed(users, name){ var k = low(name).replace(/\s+[—–-]+\s+\d+\s+jobs?\b.*$/, ''); if (!k) return null; return arr(users).filter(function(u){ return u && (low(u.name) === k || (k.indexOf('@') > 0 && low(u.email) === k)); })[0] || null; }

/* ── what the job says / what came in through the company ── */
var COMPANY = /roof ?scout|website|web ?form|marketing|campaign|news ?letter|referr|win-?back|maint(enance)? ?plan|review|social|facebook|instagram|nextdoor|google|\bads?\b|\bppc\b|\blsa\b|local services|\/go\/|tracked|door ?hanger|postcard|flyer|print ?pack|\bqr\b|partner|renewal|lead ?inbox|leads@|bids@|claims@|office@|missed call|phone call|call ?rail|call script|roof ?ignite|contractor connection|alacrity|sedgwick|homeadvisor|angi|thumbtack|bid ?board|planhub|buildingconnected|sam\.gov|giveaway|roof ?check|coupon|\bevent\b/i;
function companyWhy(r){
  if (!r) return '';
  if (r.rsLeadId || /^LEAD_RS_/.test(s(r.id))) return 'a RoofScout lead';
  if (r.inboxId || r.leadInboxId || r.websiteLead || r.grayCoLead === true || r.partnerCode || r.partnerId || r.attrib || r.trackCode || r.utmCampaign || r.mkSource || r.campaignId || r.winbackId || r.maintPlanId || r.renewalOf || r.intakeId || r.bidOppId || r.bidPortal || r.fromBid)
    return 'came in through a company channel';
  if (/^(website|api|watch|email|partner|partner-bid|referral|phone|missed-call|sms|voice|marketing|lsa|bid)$/i.test(s(r.origin))) return 'came in through ' + s(r.origin);
  var src = [r.source, r.leadSource, r.sourceKind, r.howHeard, r.origin].map(s).filter(function(v){ return v && !/^(grayco|self|self-generated.*|companycam|grayco photos|crm|manual|desk|field|pm.*own.*)$/i.test(v); }).join(' ');
  return COMPANY.test(src) ? 'came in through ' + src.slice(0, 60) : '';
}
function isCcJob(j){ return !!j && (/^(PRJcc_|LCC_|LCCR_)/.test(s(j.id)) || j._ccAuto === true || j._ccServer === true || j._ccImported === true || low(j.source) === 'companycam'); }
function storedOf(j){
  if (!j) return '';
  var cs = low(j.commissionSource);
  if (cs === 'self') return 'self';
  if (cs === 'company' || cs === 'grayco') return 'company';
  if (j.graycoOrigin === true || j.assignedByAdmin === true) return 'company';
  if (j.pmSourced === true || j.leadIsMine === true || j.ownLead === true) return 'self';
  return '';
}
/* the person who made it and their kind: ctx.creator (name) wins; a GrayCo Photos job → ctx.ccPm (the creator's mapped user) */
function creatorOf(j, ctx){
  ctx = ctx || {};
  var name = s(ctx.creator) || (isCcJob(j) ? s(ctx.ccPm) : s(j.enteredBy || j.createdBy || j.addedBy));
  if (/^companycam\b/i.test(name)) name = '';
  var u = userNamed(ctx.users, name) || (ctx.creatorUser || null);
  var kind = u ? (isPrivileged(u) ? 'office' : isPmRole(u) ? 'pm' : 'other') : (s(j.createdByKind) === 'admin' ? 'office' : '');
  return { name: u ? s(u.name) : name, kind: kind, user: u };
}

/* → { source: 'company'|'self', pm, needsConfirm, decided, why, rule, prior } */
function creditRule(job, ctx){
  ctx = ctx || {};
  var j = job || {};
  var o = j.leadSourceOverride;
  if (o && /^(company|self)$/.test(s(o.source))) return { source: o.source, pm: o.source === 'self' ? s(o.pm || j.leadOwner || j.pm) : '', decided: true, why: 'Set by ' + (s(o.by) || 'an admin'), rule: 'admin' };
  /* patch LEADSRC-CHECK (owner 12/10): the Owner / Admin's answer on the lead-source check stands */
  var lsc = j.leadSrcCheck;
  if (lsc && lsc.state === 'confirmed' && lsc.decided && /^(company|self)$/.test(s(lsc.decided.source))) return { source: lsc.decided.source, pm: lsc.decided.source === 'self' ? s(lsc.decided.owner) : '', decided: true, why: (lsc.decided.source === 'self' ? 'Own lead' : 'GrayCo lead') + ' — lead-source check, ' + (s(lsc.decided.by) || 'an admin'), rule: 'lead-source check' };
  var c = j.ownLeadClaim;
  if (c && c.state === 'confirmed') return { source: 'self', pm: s(c.pm), decided: true, why: 'Own lead — confirmed by ' + (s(c.decidedBy) || 'an admin') + (c.decidedAt ? ' ' + ymd(ms(c.decidedAt)) : ''), rule: 'confirmed' };
  if (c && c.state === 'rejected') return { source: 'company', pm: '', decided: true, why: 'GrayCo lead — "not theirs" (' + (s(c.decidedBy) || 'an admin') + (c.decidedAt ? ' ' + ymd(ms(c.decidedAt)) : '') + ')', rule: 'rejected' };
  var cw = companyWhy(j);
  if (cw) return { source: 'company', pm: '', why: 'GrayCo lead — ' + cw, rule: 'company channel' };
  if (ctx.fromLead) {   /* made from a lead: the lead's answer */
    var lc = creditRule(ctx.fromLead, Object.assign({}, ctx, { fromLead: null }));
    return Object.assign({}, lc, { why: lc.why + ' (from its lead)' });
  }
  if ((j.leadId || j.fromLead || j.fromLeadId || j.convertedFrom) && !ctx.creator) return { source: 'company', pm: '', why: 'GrayCo lead — made from a lead already in the CRM', rule: 'from a lead' };
  var who = creatorOf(j, ctx), where = isCcJob(j) ? 'a GrayCo Photos project' : ctx.via === 'appointment' ? 'an appointment' : 'a new project';
  if (who.kind === 'office') return { source: 'company', pm: '', why: 'GrayCo lead — entered by Admin / Owner / Office (they assign the PM)', rule: 'entered by the office' };
  if (who.kind !== 'pm') return { source: 'company', pm: '', why: 'GrayCo lead — ' + (isCcJob(j) ? 'the GrayCo Photos project was not made by a PM set up in the CRM' : 'not made by a PM'), rule: 'not a PM' };
  var prior = priorRecord(j, ctx.records, who.name);   /* patch LEADSRC2: his own earlier record does not count */
  if (prior) return { source: 'company', pm: '', why: 'GrayCo lead — already in the CRM before: ' + prior.label, rule: 'already in the CRM', prior: prior };
  return { source: 'self', pm: who.name, needsConfirm: true, why: who.name + ' made it as ' + where + ' on ' + ymd(bornAt(j) || Date.now()) + ' and it was never in the CRM before (address, phone, e-mail and name checked against ' + arr(ctx.records).length + ' records) — own lead, waiting for an Admin / Owner to confirm', rule: 'new from a PM' };
}

/* ── the fields each answer writes (what the pay engines read) ── */
function companyFields(why, at){
  return { commissionSource: 'company', pmSourced: false, selfGenerated: false, leadIsMine: false, ownLead: false, graycoOrigin: true, broughtInBy: '', leadOwner: '',
    leadSource: 'GrayCo', leadSourceTag: 'GrayCo lead', leadSourceWhy: s(why), leadSourceAt: at || new Date().toISOString(), leadSourceV: 2 };
}
/* an own lead nobody has confirmed yet: the PM runs it, the pay reads it as a GrayCo lead until an Admin / Owner confirms */
function pendingFields(pm, why, rule, at){
  var t = at || new Date().toISOString();
  return Object.assign(companyFields(why, t), { leadSourceTag: 'Own lead — confirm', ownLeadClaim: { pm: s(pm), state: 'pending', why: s(why), rule: s(rule) || 'new from a PM', at: t } });
}
function confirmFields(pm, by, at, prev){
  var t = at || new Date().toISOString();
  return { commissionSource: 'self', pmSourced: true, selfGenerated: true, leadIsMine: true, ownLead: true, graycoOrigin: false, broughtInBy: s(pm), leadOwner: s(pm),
    leadSource: 'Self-generated (' + s(pm) + ')', leadSourceTag: 'PM’s own lead', leadSourceAt: t, leadSourceV: 2,
    ownLeadClaim: Object.assign({}, prev || {}, { pm: s(pm), state: 'confirmed', decidedBy: s(by), decidedAt: t }) };
}
function rejectFields(by, at, prev){
  var t = at || new Date().toISOString();
  return Object.assign(companyFields('GrayCo lead — “not theirs” (' + s(by) + ')', t), { ownLeadClaim: Object.assign({}, prev || {}, { state: 'rejected', decidedBy: s(by), decidedAt: t }) });
}
/* the fields for an answer (a self answer that is not decided → pending) */
function fieldsFor(c, at){
  if (c && c.source === 'self') return c.decided ? confirmFields(c.pm, 'an admin', at) : pendingFields(c.pm, c.why, c.rule, at);
  return companyFields(c && c.why, at);
}

/* ── assignment history ── */
var TRACK = ['pm', 'leadOwner', 'broughtInBy', 'commissionSource'];
var LABEL = { pm: 'PM', leadOwner: 'Lead owner', broughtInBy: 'Brought in by', commissionSource: 'Commission source', ownLead: 'Own lead' };
var seq = 0;
function entry(field, from, to, meta, at){
  meta = meta || {};
  var t = at || meta.at || new Date().toISOString();
  return { id: 'al_' + Date.parse(t).toString(36) + '_' + (++seq).toString(36) + Math.random().toString(36).slice(2, 6), at: t, field: field, from: s(from), to: s(to),
    by: s(meta.by) || (meta.auto ? 'auto: ' + s(meta.auto) : 'unknown'), auto: meta.auto ? s(meta.auto) : '', why: s(meta.why).slice(0, 300) };
}
/* the entries for what changed between two copies of a job (claim decisions included) */
function diffEntries(before, after, meta, at){
  var b = before || {}, a = after || {}, out = [];
  TRACK.forEach(function(f){ if (s(b[f]) !== s(a[f]) && f in a) out.push(entry(f, b[f], a[f], meta, at)); });
  var cb = b.ownLeadClaim || {}, ca = a.ownLeadClaim || {};
  if (s(ca.state) && s(ca.state) !== s(cb.state)) out.push(entry('ownLead', cb.state ? cb.state + (cb.pm ? ' (' + cb.pm + ')' : '') : '', ca.state + (ca.pm ? ' (' + ca.pm + ')' : ''), meta, at));
  return out;
}
/* job after = before + changes, with the history entries added (returns a NEW object) */
function withHistory(before, after, meta, at){
  var add = diffEntries(before, after, meta, at); if (!add.length) return after;
  var o = Object.assign({}, after); o.assignLog = arr(after.assignLog || (before && before.assignLog)).concat(add); return o;
}
function historyText(e){ return (LABEL[e.field] || e.field) + ': ' + (e.from || '—') + ' → ' + (e.to || '—'); }

/* ── a person-typed value (the _fe map) or an admin's decision: never changed by a rule ── */
function personSet(j, f){ return !!(j && j._fe && j._fe[f] && typeof j._fe[f] === 'object' && 'v' in j._fe[f]); }
function decided(j){ return !!(j && (j.leadSourceOverride || (j.leadSrcCheck && j.leadSrcCheck.state === 'confirmed') /* patch LEADSRC-CHECK */ || (j.ownLeadClaim && /^(confirmed|rejected)$/.test(s(j.ownLeadClaim.state))) || (j.pmTrackReview && j.pmTrackReview.decision))); }

/* ── past jobs for an admin: the PM / lead credit came only from GrayCo Photos (read-only) ── */
var CLOSED = /^(lost|dead|cancell?ed|declined|archived)$/i;
function ccOnly(j){
  if (!j || !j.id || j.deleted === true || j._deleted || !isCcJob(j) || decided(j)) return '';
  if (personSet(j, 'pm') || personSet(j, 'leadSource')) return '';
  if (j.ownLeadClaim && j.ownLeadClaim.state === 'pending') return '';   /* already waiting on the 'confirm' list */
  var pm = s(j.pm), self = storedOf(j) === 'self';
  var pmFromPhotos = !!pm && j.pmBy !== 'senior-pm' && !j.assignedByAdmin && (j.pmSourced === true || low(pm) === low(j.createdBy) || low(pm) === low(j.leadOwner) || low(pm) === low(j.broughtInBy));
  if (self && pmFromPhotos) return 'PM and lead credit';
  if (self) return 'lead credit';
  if (pmFromPhotos) return 'PM';
  return '';
}
function reviewItems(projects){
  return arr(projects).map(function(j){ var w = ccOnly(j); return w ? { id: s(j.id), what: w, pm: s(j.pm), po: s(j.autoPO || j.po), name: s(j.name), status: s(j.status), closed: CLOSED.test(s(j.status)) } : null; }).filter(Boolean);
}
/* past jobs whose stored credit disagrees with the rule (read-only; never the GrayCo-Photos ones above, never decided ones) */
function disagreeItems(projects, ctx){
  return arr(projects).map(function(j){
    if (!j || !j.id || j.deleted === true || decided(j) || j.leadSrcCheck /* patch LEADSRC-CHECK */ || ccOnly(j) || personSet(j, 'leadSource')) return null;
    var st = storedOf(j); if (st !== 'self') return null;
    var c = creditRule(j, ctx); if (c.source === 'self') return null;
    return { id: s(j.id), pm: s(j.pm), po: s(j.autoPO || j.po), name: s(j.name), why: c.why, rule: c.rule };
  }).filter(Boolean);
}
/* own leads waiting for Confirm / Not theirs */
function pendingItems(projects){ return arr(projects).filter(function(j){ return j && !j.deleted && !j.leadSrcCheck /* patch LEADSRC-CHECK: its own card */ && j.ownLeadClaim && j.ownLeadClaim.state === 'pending'; }).map(function(j){ return { id: s(j.id), pm: s(j.ownLeadClaim.pm || j.pm), po: s(j.autoPO || j.po), name: s(j.name), why: s(j.ownLeadClaim.why) }; }); }

/* who may set the PM: Admin / Owner / Office; a PM only on a job he made himself as his own lead, and only to himself */
function canSetPm(me, job, to){
  if (!me) return false;
  if (isPrivileged(me) || isAdminOwner(me)) return true;
  var j = job || {}, mine = low(me.name), made = low(j.createdBy || j.enteredBy) === mine && s(j.createdByKind) !== 'admin' && !companyWhy(j);
  var ownPending = j.ownLeadClaim && j.ownLeadClaim.state !== 'rejected' && low(j.ownLeadClaim.pm) === mine;
  return isPmRole(me) && (made || ownPending) && (to === undefined || low(to) === mine) && (!s(j.pm) || low(j.pm) === mine);
}

var API = { addrKey: addrKey, sameAddr: sameAddr, phoneKey: phoneKey, emailKey: emailKey, nameKey: nameKey, sameName: sameName, identity: identity, recordsFrom: recordsFrom,
  priorRecord: priorRecord, bornAt: bornAt, isPrivileged: isPrivileged, isAdminOwner: isAdminOwner, isPmRole: isPmRole, userNamed: userNamed, companyWhy: companyWhy, isCcJob: isCcJob,
  storedOf: storedOf, creatorOf: creatorOf, creditRule: creditRule, companyFields: companyFields, pendingFields: pendingFields, confirmFields: confirmFields, rejectFields: rejectFields,
  fieldsFor: fieldsFor, TRACK: TRACK, LABEL: LABEL, entry: entry, diffEntries: diffEntries, withHistory: withHistory, historyText: historyText, personSet: personSet, decided: decided,
  archived: archived, nearAddr: nearAddr, lastName: lastName, dupKind: dupKind, ccOnly: ccOnly, reviewItems: reviewItems, disagreeItems: disagreeItems, pendingItems: pendingItems, canSetPm: canSetPm, ymd: ymd };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root.GCPmTrackCore = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
