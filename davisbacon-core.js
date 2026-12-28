/* davisbacon-core.js — patch DAVIS (owner 12/23): Davis-Bacon / certified payroll. ONE file for the CRM page (window.GCDavis), the sub
   portal and the server (netlify/functions/_lib/davisbacon.js). Pure: no network, no storage; "today" is always passed in.

   job.davisBacon = { on: true | false (a person's pick — always wins; missing = by itself, publicWork below), contractNo, wdNo, project (the
     project name printed on the forms), sendTo: { name, email }, classes: [{ name, rate, fringe }] (typed by a person: a blank one is
     "Needs info", never a guess), firstWeek (the first week ending that needs a payroll), by, at,
     ask: true, was (the public type was picked later on a job already here: ask the office, not on by itself;
     was = the type before: what the job is on for without the new type stays on) }.
   A week runs Sunday–Saturday and is named by its Saturday ("week ending").
   A sheet (one sub, one job, one week) = { workers: [{ id, name, last4, kind: 'w2' | '1099' | 'owner', exempt, cls, hrs: [Sun..Sat], rate, fica,
     wh, other, otherWhat }], fringe: 'cash' | 'plan', plan, exceptions, remarks, signer, title, payrollNo, waiverAmt }.
   calc()    totals; overtime = hours over 40 in the week counting ALL the sub's jobs (the last hours of the week carry it; a sheet already
             signed keeps the overtime it was signed with); gross this job / all work; net.
   check()   everything that stops a signature, in English and Spanish. The hand-made packet's mistakes can't happen: a blank sheet signed,
             no date, no fringe box ticked, a worker without the last 4, somebody else's signature on a worker's line. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCDavis = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || s(v) === '') return null; var n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : null; }
function n0(v){ var n = num(v); return n == null ? 0 : n; }
function r2(v){ return Math.round((Number(v) + 1e-9) * 100) / 100; }
function ymd(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function addDays(d, n){ var x = new Date(ymd(d) + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function dow(d){ return new Date(ymd(d) + 'T12:00:00Z').getUTCDay(); }
function weekEnd(d){ return ymd(d) ? addDays(d, 6 - dow(d)) : ''; }
function weekStart(we){ return addDays(we, -6); }
function weekDays(we){ var o = []; for (var i = 6; i >= 0; i--) o.push(addDays(we, -i)); return o; }
function mdy(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1] : ''; }
function md(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? m[2] + '/' + m[3] : ''; }
function usd(v){ var n = r2(n0(v)); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

/* ── 1. is this job public work? (default ON; a person's Off wins) ── */
var TYPE_RX = /\b(government|governmental|municipal|public works?|federal|state|county|city|public schools?|school|head ?start|housing authority|davis[ -]?bacon|prevailing wage)\b/i;
var STRONG = [
  [/\bhead ?start\b/i, 'Head Start'], [/\bhousing authority\b/i, 'housing authority'],
  [/\b(city|town|village|county|state|commonwealth) of\s+[a-z]/i, 'city / county / state customer'], [/\b[a-z]+ (county|city|municipal|metro) (government|schools?|board of education|courthouse|commission|sheriff|jail|library|health dep|public works|hall)\b/i, 'city / county customer'],
  [/\b(school district|public schools?|board of education|consolidated schools?|unified school|charter schools?)\b/i, 'school'], [/\b(elementary|middle|high|junior high) school\b/i, 'school'],
  [/\b(department|dept\.?) of (transportation|veterans|defense|education|housing|health|corrections|energy|the (army|navy|air force)|public|human services|agriculture|general services)\b/i, 'state / federal agency'],
  [/\b(u\.?s\.? (army|navy|air force|postal service|department|government|coast guard|fish)|general services administration|army corps of engineers|veterans affairs|national guard|national park service)\b/i, 'federal customer'],
  [/\b(federal|state|local|county|city) government\b/i, 'government customer'], [/\bstate (university|college|park|agency|hospital|prison)\b/i, 'state customer'], [/\bpublic (library|housing|building authority|works)\b/i, 'public agency']
];
var PRIVATE_SCHOOL = /\b(catholic|christian|lutheran|episcopal|baptist|private|montessori|parochial|day school|driving|dance|karate|beauty|barber|preschool|saint|st\.?)\b/i;
function strongWord(t){ t = s(t); if (!t) return ''; for (var i = 0; i < STRONG.length; i++) if (STRONG[i][0].test(t)) { if (STRONG[i][1] === 'school' && PRIVATE_SCHOOL.test(t)) continue; return STRONG[i][1]; } return ''; }
function bidNeeds(b){ if (!b || b.deleted === true) return false; var rq = b.requirements && typeof b.requirements === 'object' ? b.requirements : {};
  return b.prevailingWage === true || b.certifiedPayroll === true || b.davisBacon === true || rq.prevailingWage === true || rq.certifiedPayroll === true || (typeof b.requirements === 'string' && /davis[ -]?bacon|prevailing wage|certified payroll/i.test(b.requirements)); }
/* the bid / lead / bid-site records that became this job (by id only, never by a similar name) */
function bidsOf(job, src){
  job = job || {}; src = src || {}; var id = s(job.id), mine = {}; [job.leadId, job.fromLead, job.leadInboxId, job.bidId, job.fromBid, job.bidJobId, job.crmLeadId].forEach(function(x){ if (s(x)) mine[s(x)] = 1; });
  return arr(src.bids).concat(arr(src.leads), arr(src.jobs)).filter(function(b){ return (s(b.id) && mine[s(b.id)]) || (id && [b.pid, b.projectId, b.crmProjectId, b.convertedTo, b.convertedPid].some(function(x){ return s(x) === id; })) || [b.leadId, b.crmLeadId].some(function(x){ return s(x) && mine[s(x)]; }); });
}
function customerOf(job, list){ var id = s(job && job.customerId), n = low(job && job.client); return arr(list).filter(function(c){ return id && s(c.id) === id; })[0] || arr(list).filter(function(c){ return n && (low(c.name) === n || low(c.company) === n); })[0] || null; }
/* the one public choice in the job Type list (owner 12/28). Its words are on purpose: "Commercial" = every commercial rule, "Government" / "School" = this rule. */
var GOV_TYPE = 'Commercial (Government / School)';
function isGovType(t){ return low(t).replace(/\s+/g, ' ') === low(GOV_TYPE); }
function govOf(job){ job = job || {}; return isGovType(job.type) || isGovType(job.jobType) || isGovType(job.projectType); }
/* a private / church school, preschool or daycare is private work, also when somebody picked the public type for the word "School" */
var CHURCHY = /\b(catholic|christian|lutheran|episcopal|baptist|methodist|presbyterian|adventist|evangelical|islamic|hebrew|jewish|holy|sacred|cathedral|immaculate|our lady|trinity|faith|grace|bible|church(?! hill\b)|diocese|ministr(y|ies)|private|parochial|montessori|preparatory|prep school|day school)\b|(^|[^\w\s]\s*|\b(at|for|by|of|the)\s+)(saint|st\.?)\s+[a-z]/i;
function privateSchool(t){ t = s(t); if (!/\b(schools?|elementary|academy|preschool|pre-?k|daycare|day care|college)\b/i.test(t) || /\b(school district|public schools?|board of education|(county|city|municipal) schools?|head ?start)\b/i.test(t)) return false;
  return CHURCHY.test(t) || /\b(driving|dance|karate|music|beauty|barber|cosmetology) (school|academy|college)\b/i.test(t) || (/\b(preschool|daycare|day care)\b/i.test(t) && !/\b(elementary|middle|high) school\b/i.test(t)); }
function whoOf(job, c){ job = job || {}; c = c || {}; return [job.client, job.customer, job.clientName, c.name, c.company].map(s).filter(Boolean); }
/* ctx: { bids: the bid records of THIS job (CRM bids / bid-site jobs / the lead), customer: its customer record } → { on, why } */
function publicWork(job, ctx){
  job = job || {}; ctx = ctx || {}; var c = ctx.customer || {};
  var who = whoOf(job, c), w = '', gov = govOf(job) && !who.some(privateSchool);   /* gov = a person picked the public type */
  for (var i = 0; i < who.length && !w; i++) w = strongWord(who[i]);
  if (w) return { on: true, why: 'the customer is public (' + w + ')' };
  var ct = [c.type, c.customerType, c.category, job.customerType, job.clientType].map(s).join(' | ');
  if (/\b(government|governmental|public agency|municipal|federal|state agency|county|school district|public school|head ?start|housing authority)\b/i.test(ct)) return { on: true, why: 'the customer type is public' };
  var home = /^residential/i.test(s(job.sector)) || /homeowner|residential/i.test(ct) || (!s(job.sector) && /^(residential|whole-home|kitchen|bath|insurance claim)/i.test(s(job.type || job.jobType)));
  if (home && !gov) return { on: false, why: 'a homeowner / residential job' };
  if ([job.type, job.jobType, job.projectType, job.sector, job.bidType].some(function(t){ return isGovType(t) ? gov : TYPE_RX.test(s(t)) && !/real estate/i.test(s(t)); })) return { on: true, why: 'the job type is public work' };
  if (arr(ctx.bids).some(bidNeeds) || bidNeeds(job)) return { on: true, why: 'the bid asks for prevailing wage / certified payroll' };
  w = strongWord(job.name || job.title); if (w) return { on: true, why: 'the job name says ' + w };
  return { on: false, why: 'not public work' };
}
/* ── 1b. what is SHOWN (owner 12/28: "only show davis bacon payroll button on state school government and public commercial jobs, not private
   ones") ── looksPublic = the words of this job, its customer or its own bid / lead say public. It only decides what the CRM shows: it never
   switches the payroll on and holds nobody's pay (isOn does that, as before). */
var BIZ = /^\w*\W*(\w+\W+)?(cafe|coffee|bbq|barbecue|grill|pub|pizza|restaurant|diner|bistro|brewery|lofts?|apartments?|condos?|boutique|salon|spa|townhomes?|townhouses?|hoa|home ?owners|inn|bakery|credit union|fitness(?=\s*$)|bar(?=\s*($|&|and\b))|church(?!\s+(st|street|rd|road)\b))\b/i;
var ALSO = /\b(community college|technical college|college of applied technology|university of (tennessee|mississippi|memphis|arkansas|alabama|missouri|kentucky|georgia)|city hall|town hall|court ?house|(county|city) jail|jail|prison|correctional (facility|center|institution)|police (department|dept|station|precinct)|fire (department|dept|station|hall)(?! connection)|sheriff'?s? (office|department|dept)|post office|va (medical center|hospital|clinic)|(airport|transit|port|water|public) authority|utility district|water district|parks (and|&) recreation|public (agency|safety|college|university)|municipal (airport|building|complex|court|center)|(county|city|town|municipal) schools?|armory|veterans (home|clinic|hospital))\b/i;
/* "Demo County", "Demo County, TN" as the customer (in a job name it is only the place); "Demo County Health Department"; an elementary school written short */
var COUNTY = /^[a-z][a-z.' -]{1,30} county(,? (tn|ms|ar|al|mo|ky|ga|la|tennessee|mississippi|arkansas|alabama|missouri|kentucky|georgia|louisiana))?\.?$/i;
var MORE = [/\b(county|city|state|metro) ([a-z&]+ ){1,3}(department|dept|commission)\b(?! store)/i, /^(the )?government of [a-z]/i, /\bmetro(politan)? government\b/i,
  /\bunited states (of america|government|postal|army|navy|air force|marine|coast guard|department)\b/i, /\b(utilit(y|ies) (commission|board)|light,? gas (and|&) water|naval (support|air|station)|air force base|army (depot|post|reserve))\b/i, /\bco\.? schools\b/i, /\b(elementary|primary school|isd)$/i];
var AGENCY = /\b(TDOT|MDOT|ARDOT|GSA|USACE|USPS|USDA|NASA|FEMA|MSCS|MLGW)\b/;
function publicWord(t, inName){
  t = s(t); if (!t || /\b(llc|l\.l\.c|llp|pllc)\b/i.test(t) || privateSchool(t) || /\b(state of (mind|grace|the art|being)|city of (hope|praise|refuge|god|joy|faith|life|light|david))\b/i.test(t)) return '';
  var L = STRONG.map(function(x){ return x[0]; }).concat([ALSO, AGENCY], MORE, inName ? [] : [COUNTY]); for (var i = 0; i < L.length; i++) { var m = L[i].exec(t); if (m && !BIZ.test(t.slice(m.index + m[0].length))) return m[0].toLowerCase(); } return '';
}
/* a job / bid name: a street ("County Road 12", "Demo High School Rd") and what the job only stands beside ("house by Demo Middle School") say nothing about who pays */
function publicName(t){
  t = s(t); if (/\b(llc|l\.l\.c|llp|pllc)\b/i.test(t)) t = t.split(/\s+[-–—|]\s+|[(),:]|\s+(?:for|with)\s+/i).filter(function(x){ return !/\b(llc|l\.l\.c|llp|pllc)\b/i.test(x); }).join(' ');   /* "City Hall lobby - Demo Builders LLC": the contractor's part says nothing */
  t = t.replace(/\b(city|town|village|county|state) of ([a-z.]+ ){1,2}(permit|inspections?|codes?|lot|subdivision)\b/ig, ' ').replace(/\b(beside|next to|near|nearby|across from|behind|opposite|adjacent to|close to|down from|by)\b.*$/i, ' ')
    .replace(/\b(schools?|county|city|state|court ?house|college|station|hall|library|office|jail|armory)\s+(road|rd|street|st|drive|dr|avenue|ave|lane|ln|boulevard|blvd|parkway|pkwy|cove|cv|circle|cir|way|highway|hwy|loop|place|pl)\b\.?/ig, ' ');
  return publicWord(t, true);
}
var KIND_RX = /\b(government|governmental|municipal|municipality|public works?|public (agency|school|college|bid)|school district|federal|state agency|housing authority|davis[ -]?bacon|prevailing wage)\b/i;
function looksPublic(job, ctx){
  job = job || {}; ctx = ctx || {}; var c = ctx.customer || {}, who = whoOf(job, c), priv = who.some(privateSchool), w = '', B = arr(ctx.bids).filter(function(b){ return b.deleted !== true; });
  if (govOf(job) && !priv) return { on: true, why: 'the job type is government / school' };
  for (var i = 0; i < who.length && !w; i++) w = publicWord(who[i]); if (w) return { on: true, why: 'the customer is public (' + w + ')' };
  var ct = [c.type, c.customerType, c.category, job.customerType, job.clientType].map(s).join(' | ');
  if (KIND_RX.test(ct) || (/\b(county|city|state|head ?start)\b/i.test(ct) && !/real estate/i.test(ct))) return { on: true, why: 'the customer type is public' };
  if (/^residential/i.test(s(job.sector)) || /homeowner|residential/i.test(ct) || (!s(job.sector) && /^(residential|whole-home|kitchen|bath|insurance claim)/i.test(s(job.type || job.jobType)))) return { on: false, why: 'a homeowner / residential job' };
  if (bidNeeds(job) || B.some(bidNeeds)) return { on: true, why: 'the bid asks for prevailing wage / certified payroll' };
  if (priv) return { on: false, why: 'a private school' };
  if ([job.type, job.jobType, job.projectType, job.sector, job.bidType].map(s).some(function(t){ return !isGovType(t) && TYPE_RX.test(t) && !/real estate|private|church/i.test(t); })) return { on: true, why: 'the job type is public work' };
  if (B.some(function(b){ return [b.leadKind, b.kind, b.type, b.projectType, b.jobType, b.category].map(s).some(function(t){ return isGovType(t) || KIND_RX.test(t); }) || /^gov(ernment)?$/i.test(s(b.source)); })) return { on: true, why: 'the lead it came from is a government lead' };
  if (B.some(function(b){ return [b.owner, b.agency, b.client, b.customer].some(function(t){ return !!(typeof t === 'string' && publicWord(t)); }) || !!publicName(b.name || b.title); })) return { on: true, why: 'its bid / lead is for a public owner' };
  w = s(job.name || job.title); if (/fire|water|insur|mitig|storm|restor/i.test(s(job.type || job.jobType))) w = w.replace(/\bfire (department|dept)\b\.?/ig, ' ');   /* who came to the fire, not who pays */
  w = publicName(w); if (w) return { on: true, why: 'the job name says ' + w };
  return { on: false, why: 'not public work' };
}
/* Is anything Davis-Bacon shown on this job? ctx.papers = it has payroll weeks / papers. A job that is on (a person's On, or by itself) or has
   papers always shows it, whatever the words say: hiding it would hold a sub's pay with no way to see why. */
function showFor(job, ctx){ return cfgOf(job).on === true || !!(ctx && ctx.papers) || isOn(job, ctx).on || looksPublic(job, ctx).on; }
/* The Type of a job that is ALREADY in the CRM is changed: picking the public type shows the box, but never switches the payroll on by itself
   (davisBacon.ask = the office is asked). was = the job as it is saved. Back to another type: the mark goes again. */
function retype(job, type, was){
  var o = Object.assign({}, job, { type: type }), d = cfgOf(job), had = govOf(was);
  if (isGovType(type) && was && !had && d.on !== true && d.on !== false && !isOn(was).on) o.davisBacon = Object.assign({}, d, { ask: true, was: s(was.type) });
  else if (d.ask && !isGovType(type)) { var n = Object.assign({}, d); delete n.ask; delete n.was; if (Object.keys(n).length || cfgOf(was).ask) o.davisBacon = n; else delete o.davisBacon; }
  return o;
}
/* owner 12/23: a public job that was already in the CRM when this went live is never switched on by itself (that would hold its subs' pay): the
   office turns each one on. No date on the job: the time inside its id (PRJ + time); neither: it counts as already here. */
var SINCE = Date.parse('2026-12-24T00:00:00Z');
function madeAt(job){ job = job || {}; var t = Date.parse(s(job.createdAt) || s(job.created) || s(job.addedAt) || ''); if (t) return t;
  var m = /^PRJ([0-9a-z]{8})/i.exec(s(job.id)); t = m ? parseInt(m[1], 36) : 0; return t > 1.6e12 && t < 4e12 ? t : 0; }
function wasHere(job){ return !(madeAt(job) >= SINCE); }
function cfgOf(job){ var d = job && job.davisBacon; return d && typeof d === 'object' ? d : {}; }
function isOn(job, ctx){ var d = cfgOf(job); if (d.on === true || d.on === false) return { on: d.on, by: 'person', why: (d.on ? 'turned on' : 'turned off') + (s(d.by) ? ' by ' + s(d.by) : '') }; var p = publicWork(job, ctx);
  if (p.on && wasHere(job)) return { on: false, by: 'ask', why: 'it looks like public work (' + p.why + '), but it was in the CRM before this started. Turn it on if this job needs certified payroll' };
  if (p.on && d.ask === true && !publicWork(Object.assign({}, job, { type: s(d.was), jobType: isGovType(job.jobType) ? '' : job.jobType, projectType: isGovType(job.projectType) ? '' : job.projectType }), ctx).on) return { on: false, by: 'ask', why: 'it looks like public work (' + p.why + '), and its type was changed later. Turn it on if this job needs certified payroll' };
  return { on: p.on, by: 'auto', why: p.why }; }
function classesOf(cfg){ return arr((cfg || {}).classes).filter(function(c){ return s(c.name); }).map(function(c){ var r = num(c.rate), f = num(c.fringe); return { name: s(c.name).slice(0, 80), rate: r != null && r > 0 ? r : null, fringe: f != null && f >= 0 ? f : null }; }); }
/* what a person still has to type on the job */
function needs(cfg){
  cfg = cfg || {}; var o = [], cl = classesOf(cfg);
  if (!s(cfg.contractNo)) o.push('contract / procurement no.'); if (!s(cfg.wdNo)) o.push('wage determination no.');
  if (!cl.length) o.push('work classifications with their rate and fringe');
  cl.forEach(function(c){ if (c.rate == null || c.fringe == null) o.push(c.name + ': ' + (c.rate == null && c.fringe == null ? 'rate and fringe' : c.rate == null ? 'rate' : 'fringe')); });
  if (!s((cfg.sendTo || {}).name) && !s((cfg.sendTo || {}).email)) o.push('who we send it to');
  return o;
}
/* the cleaned setup a person saves (a rate that is not a number stays blank = Needs info) */
function cleanCfg(v){
  v = v && typeof v === 'object' ? v : {}; var t = v.sendTo && typeof v.sendTo === 'object' ? v.sendTo : {};
  var o = { contractNo: s(v.contractNo).slice(0, 80), wdNo: s(v.wdNo).slice(0, 60), project: s(v.project).slice(0, 160), sendTo: { name: s(t.name).slice(0, 120), email: low(t.email).slice(0, 120) }, classes: classesOf(v), firstWeek: ymd(v.firstWeek) ? weekEnd(v.firstWeek) : '' };
  if (v.on === true || v.on === false) o.on = v.on; if (s(v.by)) o.by = s(v.by).slice(0, 80); if (s(v.at)) o.at = s(v.at); return o;
}

/* ── the sheet's math ── */
function personKey(w){ return low(w && w.name).replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ').trim() + '|' + s(w && w.last4); }
function hrs7(v){ var o = []; for (var i = 0; i < 7; i++) { var n = num((v || [])[i]); o.push(n != null && n > 0 ? Math.round(n * 100) / 100 : 0); } return o; }
function sum(a){ return a.reduce(function(t, x){ return t + (Number(x) || 0); }, 0); }
function blankRow(w){ return !w || (!s(w.name) && !s(w.last4) && !s(w.rate) && !sum(hrs7(w.hrs)) && !s(w.cls)); }
/* others: the same sub's other sheets that week: [{ pid, signed: bool, rows: [{ name, last4, hrs, ot (signed), rate, gross (signed) }] }] */
function calc(sheet, others, pid){
  var rows = arr((sheet || {}).workers).filter(function(w){ return !blankRow(w); }).map(function(w, i){ return { i: i, w: w, key: personKey(w), hrs: hrs7(w.hrs), ot: [0, 0, 0, 0, 0, 0, 0], rate: n0(w.rate) }; });
  var ext = []; arr(others).forEach(function(o){ arr(o.rows).forEach(function(w){ ext.push({ ext: true, pid: s(o.pid), signed: o.signed === true, key: personKey(w), hrs: hrs7(w.hrs), ot: o.signed ? hrs7(w.ot) : [0, 0, 0, 0, 0, 0, 0], rate: n0(w.rate), gross: num(w.gross) }); }); });
  var people = {}; rows.concat(ext).forEach(function(r){ (people[r.key] = people[r.key] || []).push(r); });
  Object.keys(people).forEach(function(k){
    var L = people[k], total = sum(L.map(function(r){ return sum(r.hrs); })), left = Math.max(0, total - 40) - sum(L.map(function(r){ return r.signed ? sum(r.ot) : 0; }));
    var open = L.filter(function(r){ return !r.signed; }).sort(function(a, b){ var x = a.ext ? a.pid : s(pid), y = b.ext ? b.pid : s(pid); return x === y ? (b.i || 0) - (a.i || 0) : x < y ? 1 : -1; });
    for (var d = 6; d >= 0 && left > 1e-9; d--) for (var j = 0; j < open.length && left > 1e-9; j++) { var t = Math.min(left, open[j].hrs[d]); open[j].ot[d] = r2(t); left -= t; }
  });
  function gross(r){ if (r.signed && r.gross != null) return r.gross; var o = sum(r.ot), st = sum(r.hrs) - o; return r2(st * r.rate + o * r2(r.rate * 1.5)); }
  var seen = {}, out = rows.map(function(r){
    var L = people[r.key], g = gross(r), all = r2(sum(L.map(gross))), first = !seen[r.key]; seen[r.key] = 1;
    var mine = rows.filter(function(x){ return x.key === r.key; }), ded = r2(sum(mine.map(function(x){ return n0(x.w.fica) + n0(x.w.wh) + n0(x.w.other); })));
    var ot = sum(r.ot), tot = sum(r.hrs);
    return { name: s(r.w.name), last4: s(r.w.last4), kind: s(r.w.kind), exempt: s(r.w.exempt), cls: s(r.w.cls), hrs: r.hrs, st: r.hrs.map(function(h, i){ return r2(h - r.ot[i]); }), ot: r.ot, hours: r2(tot), otHours: r2(ot), stHours: r2(tot - ot),
      rate: r.rate, otRate: r2(r.rate * 1.5), gross: g, grossAll: all, fica: r2(n0(r.w.fica)), wh: r2(n0(r.w.wh)), other: r2(n0(r.w.other)), otherWhat: s(r.w.otherWhat), ded: r2(n0(r.w.fica) + n0(r.w.wh) + n0(r.w.other)), net: first ? r2(all - ded) : null, first: first,
      weekHours: r2(sum(L.map(function(x){ return sum(x.hrs); }))), dayMax: Math.max.apply(null, [0, 1, 2, 3, 4, 5, 6].map(function(d){ return sum(L.map(function(x){ return x.hrs[d]; })); })), elsewhere: r2(sum(L.filter(function(x){ return x.ext; }).map(function(x){ return sum(x.hrs); }))) };
  });
  return { rows: out, hours: r2(sum(out.map(function(r){ return r.hours; }))), otHours: r2(sum(out.map(function(r){ return r.otHours; }))), gross: r2(sum(out.map(function(r){ return r.gross; }))) };
}
/* a full Social Security number typed anywhere (only the last 4 are ever kept) */
function hasSsn(v){ return /(^|\D)\d{3}[- .]?\d{2}[- .]?\d{4}(?!\d)/.test(s(v)); }
function required(cls, name){ return arr(cls).filter(function(c){ return low(c.name) === low(name); })[0] || null; }
function minRate(c, fringe){ return c && c.rate != null && c.fringe != null ? r2(c.rate + (fringe === 'plan' ? 0 : c.fringe)) : null; }
function M(code, en, es, row){ var o = { code: code, en: en, es: es }; if (row != null) o.row = row; return o; }
/* ctx: { cfg, others, pid, week, today, acks: { '<personKey>': true } (who has a signed DB-3 for this wage determination), address, company } → the list of what stops the signature ([] = ready to sign) */
function check(sheet, ctx){
  sheet = sheet || {}; ctx = ctx || {}; var o = [], cl = classesOf(ctx.cfg), rows = arr(sheet.workers).filter(function(w){ return !blankRow(w); }), C = calc(sheet, ctx.others, ctx.pid);
  if (!s(ctx.company)) o.push(M('company', 'Your company name is missing — call GrayCo.', 'Falta el nombre de su compañía — llame a GrayCo.'));
  if (!s(ctx.address)) o.push(M('address', 'Type your company address.', 'Escriba la dirección de su compañía.'));
  if (!s((ctx.cfg || {}).contractNo) || !s((ctx.cfg || {}).wdNo)) o.push(M('setup', 'GrayCo still has to fill in the contract or wage determination number. The office was told.', 'GrayCo todavía tiene que poner el número de contrato o de determinación salarial. Ya le avisamos a la oficina.'));
  if (!cl.length) o.push(M('classes', 'GrayCo still has to fill in the work classifications and rates. The office was told.', 'GrayCo todavía tiene que poner las clasificaciones y tarifas. Ya le avisamos a la oficina.'));
  if (!rows.length) o.push(M('noworkers', 'Add at least one worker, or tap “No work this week”.', 'Agregue por lo menos un trabajador, o toque “Sin trabajo esta semana”.'));
  if (!(num(sheet.payrollNo) >= 1)) o.push(M('payno', 'Payroll number is missing.', 'Falta el número de nómina.'));
  var seen = {};
  rows.forEach(function(w, i){
    var n = s(w.name) || ('#' + (i + 1)), r = C.rows[i], c = required(cl, w.cls);
    if (s(w.name).replace(/[^A-Za-z\u00c0-\u024f]/g, '').length < 3 || !/\S+\s+\S+/.test(s(w.name))) o.push(M('name', n + ': type the first and last name.', n + ': escriba nombre y apellido.', i));
    if (!/^\d{4}$/.test(s(w.last4))) o.push(M('last4', n + ': type the last 4 digits of the Social Security number (only 4, never the whole number).', n + ': escriba los últimos 4 dígitos del Seguro Social (solo 4, nunca el número completo).', i));
    if (['w2', '1099', 'owner'].indexOf(s(w.kind)) < 0) o.push(M('kind', n + ': pick employee, 1099 or owner.', n + ': escoja empleado, 1099 o dueño.', i));
    if (s(w.kind) === 'w2' && !(num(w.exempt) >= 0)) o.push(M('exempt', n + ': type the number of withholding exemptions (0 is fine).', n + ': escriba el número de exenciones (0 está bien).', i));
    if (!s(w.cls)) o.push(M('cls', n + ': pick the work classification.', n + ': escoja la clasificación de trabajo.', i));
    else if (cl.length && !c) o.push(M('cls', n + ': “' + s(w.cls) + '” is not on this job’s list — pick one from the list.', n + ': “' + s(w.cls) + '” no está en la lista de este trabajo — escoja una de la lista.', i));
    var bad = (Array.isArray(w.hrs) ? w.hrs : []).some(function(h){ var x = num(h); return (s(h) !== '' && x == null) || (x != null && (x < 0 || x > 24)); });
    if (bad) o.push(M('hrs', n + ': check the hours (0 to 24 a day).', n + ': revise las horas (0 a 24 por día).', i));
    if (!r.hours) o.push(M('hours', n + ': type the hours for each day worked.', n + ': escriba las horas de cada día trabajado.', i));
    else if (r.dayMax > 24) o.push(M('hrs', n + ': more than 24 hours in one day, counting your other GrayCo jobs.', n + ': más de 24 horas en un día, contando sus otros trabajos con GrayCo.', i));
    if (!(num(w.rate) > 0)) o.push(M('rate', n + ': type the hourly rate.', n + ': escriba la tarifa por hora.', i));
    else if (c) { var mn = minRate(c, sheet.fringe);
      if (mn == null) o.push(M('needrate', 'GrayCo still has to fill in the required rate for ' + c.name + '. The office was told.', 'GrayCo todavía tiene que poner la tarifa requerida para ' + c.name + '. Ya le avisamos a la oficina.', i));
      else if (num(w.rate) < mn - 0.0001) o.push(M('below', n + ': ' + usd(w.rate) + ' an hour is below the required ' + usd(mn) + ' for ' + c.name + (sheet.fringe === 'plan' ? '' : ' (' + usd(c.rate) + ' + ' + usd(c.fringe) + ' fringe)') + '. It can’t be signed until it is at least that.',
        n + ': ' + usd(w.rate) + ' por hora es menos de lo requerido, ' + usd(mn) + ' para ' + c.name + (sheet.fringe === 'plan' ? '' : ' (' + usd(c.rate) + ' + ' + usd(c.fringe) + ' de beneficios)') + '. No se puede firmar hasta que sea por lo menos eso.', i)); }
    if ([w.fica, w.wh, w.other].some(function(x){ return (s(x) !== '' && num(x) == null) || n0(x) < 0; })) o.push(M('ded', n + ': check the deductions.', n + ': revise las deducciones.', i));
    if (n0(w.other) > 0 && !s(w.otherWhat)) o.push(M('otherwhat', n + ': say what the “other” deduction is.', n + ': diga qué es la deducción “otra”.', i));
    if (r.first && r.net < 0) o.push(M('net', n + ': the deductions are more than the pay.', n + ': las deducciones son más que el pago.', i));
    if ([w.name, w.exempt, w.otherWhat, w.cls].some(hasSsn)) o.push(M('ssn', n + ': take out the whole Social Security number. Only the last 4 digits.', n + ': quite el número completo del Seguro Social. Solo los últimos 4 dígitos.', i));
    var k = personKey(w) + '|' + low(w.cls); if (s(w.name) && seen[k]) o.push(M('twice', n + ' is on the sheet twice with the same classification.', n + ' está dos veces con la misma clasificación.', i)); seen[k] = 1;
    if (s(w.name) && /^\d{4}$/.test(s(w.last4)) && ctx.acks && !ctx.acks[personKey(w)] && r.first) o.push(M('db3', n + ' still has to sign the wage rate form (once per job wage determination).', n + ' todavía tiene que firmar la hoja de tarifas (una vez por determinación salarial).', i));
  });
  if (rows.length && sheet.fringe !== 'cash' && sheet.fringe !== 'plan') o.push(M('fringe', 'Tick how fringe benefits are paid: in cash or to a plan.', 'Marque cómo se pagan los beneficios: en efectivo o a un plan.'));
  if (sheet.fringe === 'plan' && !s(sheet.plan)) o.push(M('plan', 'Type the name of the benefit plan.', 'Escriba el nombre del plan de beneficios.'));
  if (rows.length && !(num(sheet.waiverAmt) > 0)) o.push(M('waiver', 'Type the amount GrayCo is paying you for this week (for the lien waiver).', 'Escriba la cantidad que GrayCo le paga por esta semana (para la exención de gravamen).'));
  if ([sheet.plan, sheet.exceptions, sheet.remarks].some(hasSsn)) o.push(M('ssn', 'Take out the whole Social Security number from the notes.', 'Quite el número completo del Seguro Social de las notas.'));
  if (ctx.today && ctx.week) {
    var dd = weekDays(ctx.week); if (rows.some(function(w){ return hrs7(w.hrs).some(function(h, i){ return h > 0 && dd[i] > ctx.today; }); })) o.push(M('future', 'Hours are typed for a day that has not come yet.', 'Hay horas en un día que todavía no llega.'));
    if (rows.length && ctx.today < addDays(ctx.week, -1)) o.push(M('early', 'The week is not over. You can sign from Friday; your work is saved.', 'La semana no ha terminado. Puede firmar desde el viernes; su trabajo está guardado.'));
  }
  return o;
}
/* a clean copy of what the phone sent: only known fields, only the last 4 */
function cleanSheet(v){
  v = v && typeof v === 'object' ? v : {}; var t = function(x, n){ return s(x).replace(/[\u0000-\u001f]+/g, ' ').slice(0, n); };
  return { workers: arr(v.workers).slice(0, 60).map(function(w, i){ return { id: t(w.id, 40) || 'w' + (i + 1), name: t(w.name, 80), last4: t(w.last4, 20), kind: ['w2', '1099', 'owner'].indexOf(s(w.kind)) >= 0 ? s(w.kind) : '', exempt: t(w.exempt, 10), cls: t(w.cls, 80),
      hrs: [0, 1, 2, 3, 4, 5, 6].map(function(d){ return t((Array.isArray(w.hrs) ? w.hrs : [])[d], 6); }), rate: t(w.rate, 12), fica: t(w.fica, 12), wh: t(w.wh, 12), other: t(w.other, 12), otherWhat: t(w.otherWhat, 60) }; }),
    fringe: v.fringe === 'cash' || v.fringe === 'plan' ? v.fringe : '', plan: t(v.plan, 120), exceptions: t(v.exceptions, 300), remarks: t(v.remarks, 300), payrollNo: t(v.payrollNo, 6), waiverAmt: t(v.waiverAmt, 14), signer: t(v.signer, 80), title: t(v.title, 60), address: t(v.address, 200) };
}
/* "Use last week's workers": who they are and their rate — never the hours or the deductions */
function carryWorkers(list){ return arr(list).filter(function(w){ return s(w.name); }).map(function(w, i){ return { id: 'w' + (i + 1), name: s(w.name), last4: s(w.last4), kind: s(w.kind), exempt: s(w.exempt), cls: s(w.cls), hrs: ['', '', '', '', '', '', ''], rate: s(w.rate), fica: '', wh: '', other: '', otherWhat: '' }; }); }

/* ── which weeks a bill needs (stage 4) ──
   packets: this sub's packets on this job [{ week, status }]; bill date; first = the first week that needs one → the weeks that hold the pay */
var DONE = { ok: 1, nowork: 1 };
function billHold(o){
  o = o || {}; var bill = ymd(o.date) || ymd(o.today); if (!bill) return [];
  var own = weekEnd(bill), out = [], have = {};
  arr(o.packets).forEach(function(p){ var w = ymd(p.week); if (!w) return; have[w] = 1; if (w <= own && !DONE[s(p.status)] && !p.released) out.push({ week: w, status: s(p.status) || 'open' }); });
  if (ymd(o.first)) for (var w = weekEnd(o.first), k = 0; w <= own && k < 60; w = addDays(w, 7), k++) if (!have[w]) out.push({ week: w, status: 'notopen' });   /* every week from this sub's first one, opened yet or not */
  return out.sort(function(a, b){ return a.week < b.week ? -1 : 1; });
}
var ST = { open: ['not filled out yet', 'falta llenarla'], draft: ['started, not signed', 'empezada, sin firmar'], signed: ['waiting for the office to check it', 'la oficina la está revisando'], back: ['sent back to fix', 'regresada para corregir'], ok: ['OK’d', 'aprobada'], nowork: ['no work that week', 'sin trabajo esa semana'], notopen: ['opens Saturday', 'se abre el sábado'] };
function statusWord(st, es){ var x = ST[s(st)] || ST.open; return x[es ? 1 : 0]; }
return { V: 1, s: s, arr: arr, num: num, r2: r2, usd: usd, ymd: ymd, mdy: mdy, md: md, addDays: addDays, weekEnd: weekEnd, weekStart: weekStart, weekDays: weekDays, publicWork: publicWork, GOV_TYPE: GOV_TYPE, isGovType: isGovType, looksPublic: looksPublic, showFor: showFor, retype: retype, bidsOf: bidsOf, customerOf: customerOf, isOn: isOn, bidNeeds: bidNeeds, cfgOf: cfgOf, classesOf: classesOf, needs: needs, cleanCfg: cleanCfg,
  personKey: personKey, blankRow: blankRow, calc: calc, check: check, cleanSheet: cleanSheet, carryWorkers: carryWorkers, hasSsn: hasSsn, required: required, minRate: minRate, billHold: billHold, statusWord: statusWord, DONE: DONE };
});
