/* photo-match-core.js — patch CCMATCH (owner 12/3: "I'm gonna make a CompanyCam link and job, and I already have it in the CRM.
   Make sure we are matching these well … Don't duplicate. Match by address, recent customer, name of job, PO.")

   ONE matcher for every place a photo project (CompanyCam now, GrayCo Photos later) meets a CRM job:
   the CRM page loads /photo-match-core.js → window.GCPhotoMatch; netlify/functions/companycam-sync.js and companycam-webhook.js
   require the same file. Pure: no network, no storage, no clock except opts.now.

   SOURCE-NEUTRAL: a link is { photoSource: 'companycam' | 'grayco_photos', projectId, jobId, by, why, at, auto }. The matcher reads
   a project as { id, name, notes, address, street, city, contact: { name }, created_at } whatever made it, so moving from CompanyCam
   to GrayCo Photos needs no rematch (the job keeps its links; only photoSource differs).

   A project IS an existing job ("sure" — linked by itself, with Undo) when:
     · PO — the job's PO (one or two letters + 3–5 digits, "Q368") stands in the project's name or notes, exactly;
     · address — house number + street name + suffix (St = Street …, N = North …), unit and city / ZIP agree where both say one.
       A house number is required; "x", "TBD", "multiple", empty … never match;
     · recent customer — the customer's name is the job's customer, the job is recent (active / bidding / approved, or touched in
       the last 180 days) AND the job name or the address agrees;
     · job name — the names agree closely after normalising AND the customer or the city agrees.
   "likely" (one question to a person): a loose name alone, a recent customer alone, a PO whose address differs, a finished job at the
   address, two or more jobs, or a job that already holds another photo project (one job holds several only after a person says so).
   "none": no CRM job is made by itself — the office / PM gets a To-Do ("New CompanyCam project — link to a job").
   Never: a pair a person said "not this job" to (opts.no['<project>|<job>']), a deleted / archived / merged job. */
(function(root, factory){
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  if (root) root.GCPhotoMatch = M;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
var SUFFIX = { street: 'st', st: 'st', str: 'st', road: 'rd', rd: 'rd', avenue: 'ave', ave: 'ave', av: 'ave', drive: 'dr', dr: 'dr', drv: 'dr',
  lane: 'ln', ln: 'ln', court: 'ct', ct: 'ct', boulevard: 'blvd', blvd: 'blvd', highway: 'hwy', hwy: 'hwy', place: 'pl', pl: 'pl',
  circle: 'cir', cir: 'cir', parkway: 'pkwy', pkwy: 'pkwy', cove: 'cv', cv: 'cv', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl',
  way: 'way', pike: 'pike', run: 'run', loop: 'loop', square: 'sq', sq: 'sq', crossing: 'xing', xing: 'xing', point: 'pt', pt: 'pt',
  bend: 'bnd', bnd: 'bnd', ridge: 'rdg', rdg: 'rdg', path: 'path', row: 'row', alley: 'aly', aly: 'aly' };
var DIR = { north: 'n', n: 'n', south: 's', s: 's', east: 'e', e: 'e', west: 'w', w: 'w', northeast: 'ne', ne: 'ne', northwest: 'nw', nw: 'nw',
  southeast: 'se', se: 'se', southwest: 'sw', sw: 'sw' };
var UNIT = { apt: 1, apartment: 1, unit: 1, ste: 1, suite: 1, bldg: 1, building: 1, lot: 1, fl: 1, floor: 1, rm: 1, room: 1 };
var STATE = /^(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|tennessee|mississippi|arkansas|alabama|georgia|kentucky|missouri)$/;
var ORD = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th', tenth: '10th' };
var PLACEHOLDER = /^(x+|tbd|tba|n\/?a|na|none|unknown|multiple|various|see notes?|same|-+|\?+|\.+|0+)$/;
var CLOSED = /^(completed?|closed|lost|cancell?ed|done|archived|dead|declined|merged)$/;
var RECENT_STATUS = /^(active|bidding|approved|in[ -]?progress|scheduled|pending|on[ -]?hold|sold|signed|open|estimat(e|ing)|lead|new)$/;
var ID_FIELDS = ['ccProjectId', 'companyCamId', 'companycamId', 'ccId', 'ccamId', 'ccProjectUrl', 'companyCamUrl', 'ccamUrl', 'ccUrl', 'sourceUrl'];
var DAY = 86400e3, RECENT_DAYS = 180;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── address ── { num, name, suffix, unit, city, zip } or null (placeholder / no house number = never an address) */
function addr(a){
  if (a && typeof a === 'object') a = [a.street_address_1, a.street_address_2, a.city, a.state, a.postal_code].map(s).filter(Boolean).join(', ');
  var t = low(a); if (!t) return null;
  if (PLACEHOLDER.test(t.replace(/[\s,]+/g, ' ').trim()) || /\b(tbd|tba|multiple (addresses|locations|sites)|various)\b/.test(t)) return null;
  var zm = /\b(\d{5})(?:-\d{4})?\s*(?:,?\s*(?:usa|us|united states))?\s*$/.exec(t), zip = zm ? zm[1] : '';
  var parts = t.split(','), hasComma = parts.length > 1, line = parts[0], unit = '';
  var um = /#\s*([a-z0-9-]+)/.exec(line); if (um) { unit = um[1]; line = line.replace(um[0], ' '); }
  var tok = line.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tok.length || !/^\d+[a-z]?$/.test(tok[0]) || /^0+$/.test(tok[0])) return null;
  var num = tok[0], name = [], suffix = '', rest = [];
  for (var i = 1; i < tok.length; i++) {
    var w = tok[i];
    if (UNIT[w]) { if (tok[i + 1]) unit = unit || tok[i + 1]; rest = tok.slice(i + 2); break; }
    if (!hasComma && zip && w === zip) break;
    if (!hasComma && STATE.test(w) && name.length) { rest = []; break; }
    if (ORD[w]) w = ORD[w];
    if (DIR[w]) { if (!name.length || i === tok.length - 1 || SUFFIX[tok[i - 1]]) continue; w = DIR[w]; }
    if (SUFFIX[w] && name.length) { suffix = SUFFIX[w]; var nx = tok[i + 1]; if (nx && DIR[nx]) i++; rest = tok.slice(i + 1); break; }
    name.push(w);
    if (!hasComma && name.length >= 4) break;
  }
  if (!name.length) return null;
  /* the city: the first part after the street that is not a unit, a state or a ZIP */
  var city = '';
  var after = hasComma ? parts.slice(1) : [rest.join(' ')];
  for (var k = 0; k < after.length && !city; k++) {
    var c = after[k].replace(/\b\d{5}(-\d{4})?\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
    if (c.length && UNIT[c[0]]) { if (!unit && /\d/.test(after[k])) unit = (after[k].match(/[a-z0-9-]+\s*$/) || [''])[0].trim(); continue; }
    while (c.length && (STATE.test(c[c.length - 1]) || /^(usa|us)$/.test(c[c.length - 1]))) c.pop();
    city = c.join(' ');
  }
  return { num: num, name: name.join(' '), suffix: suffix, unit: low(unit), city: city, zip: zip };
}
function addrOf(r){ return r ? s(r.address || r.jobAddress || r.street || r.siteAddress || '') : ''; }
/* the same place: number + street name the same; suffix, unit, ZIP (else city) the same where both say one */
function sameAddr(a, b){
  var x = a && a.num ? a : addr(a), y = b && b.num ? b : addr(b);
  if (!x || !y) return false;
  if (x.num !== y.num || x.name !== y.name) return false;
  if (x.suffix && y.suffix && x.suffix !== y.suffix) return false;
  if (x.unit && y.unit && x.unit !== y.unit) return false;
  if (x.zip && y.zip) return x.zip === y.zip;
  if (x.city && y.city && x.city !== y.city) return false;
  return true;
}
function addrKey(a){ var p = a && a.num ? a : addr(a); return p ? p.num + ' ' + p.name + (p.suffix ? ' ' + p.suffix : '') + (p.unit ? ' #' + p.unit : '') : ''; }

/* ── PO ── one or two letters and 3–5 digits, standing on its own ("Q368", "AB-1204") */
function poKey(v){ var t = s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{1,2}\d{3,5}$/.test(t) ? t : ''; }
function posIn(text){
  var out = [], m, re = /(^|[^A-Z0-9])([A-Z]{1,2}-?\d{3,5})(?![A-Z0-9])/g, t = s(text).toUpperCase();
  while ((m = re.exec(t))) { var k = poKey(m[2]); if (k && out.indexOf(k) < 0) out.push(k); }
  return out;
}
function posOf(job){ var out = []; [job.po, job.autoPO, job.poNumber, job.PO].forEach(function(v){ var k = poKey(v); if (k && out.indexOf(k) < 0) out.push(k); }); return out; }

/* ── names ── */
var NOISE = { the: 1, job: 1, project: 1, residence: 1, res: 1, house: 1, home: 1, inc: 1, llc: 1, co: 1, company: 1, and: 1, of: 1, at: 1, for: 1 };
function nameTokens(n){ return low(n).replace(/&/g, ' and ').replace(/['’]s\b/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w && !NOISE[w]; }); }
function normName(n){ var k = nameTokens(n).join(''); return k.length >= 4 ? k : ''; }
/* 0..1: the same once normalised = 1; else the share of words in common (every word of a 2+ word name inside the other = 0.9) */
function nameSim(a, b){
  var x = nameTokens(a), y = nameTokens(b);
  if (!x.length || !y.length) return 0;
  var jx = x.join(''), jy = y.join('');
  if (jx.length < 4 || jy.length < 4) return 0;
  if (jx === jy) return 1;
  var sx = {}, sy = {}, inter = 0, uni = 0;
  x.forEach(function(w){ sx[w] = 1; }); y.forEach(function(w){ sy[w] = 1; });
  Object.keys(sx).forEach(function(w){ if (sy[w]) inter++; });
  uni = Object.keys(sx).length + Object.keys(sy).length - inter;
  var short = Object.keys(sx).length <= Object.keys(sy).length ? sx : sy, long = short === sx ? sy : sx;
  if (Object.keys(short).length >= 2 && Object.keys(short).every(function(w){ return long[w]; })) return Math.max(0.9, inter / uni);
  return uni ? inter / uni : 0;
}
/* a person / company name, word order free ("Smith, John" = "John Smith"); initials dropped */
function personKey(n){ var t = nameTokens(n).filter(function(w){ return w.length > 1 && !/^\d+$/.test(w); }).sort(); var k = t.join(' '); return k.replace(/ /g, '').length >= 4 ? k : ''; }
function customerOf(job){ return s(job.client || job.customer || job.customerName || job.clientName || job.company || job.owner_name || ''); }
function sameCustomer(a, b){ var x = personKey(a), y = personKey(b); if (!x || !y) return false; if (x === y) return true;
  /* "John Smith" vs "John & Mary Smith" / "Smith Family": every word of the shorter (2+ words) in the longer */
  var xs = x.split(' '), ys = y.split(' '), sh = xs.length <= ys.length ? xs : ys, lg = sh === xs ? ys : xs;
  return sh.length >= 2 && sh.every(function(w){ return lg.indexOf(w) >= 0; }); }

/* ── jobs ── */
function ccIdFromAny(v){ if (v == null || v === '') return ''; var t = String(v), m = t.match(/projects\/(\d+)/); if (m) return m[1]; return /^\d{3,}$/.test(t.trim()) ? t.trim() : ''; }
/* every photo project a job holds: its CompanyCam fields, the extra ones (ccMoreIds), its own PRJcc_ id, its source-neutral links */
function linkedIds(job){
  var out = []; if (!job || typeof job !== 'object') return out;
  function add(id){ id = s(id); if (id && out.indexOf(id) < 0) out.push(id); }
  ID_FIELDS.forEach(function(f){ add(ccIdFromAny(job[f])); });
  arr(job.ccMoreIds).forEach(function(v){ add(ccIdFromAny(v)); });
  var own = /^PRJcc_(\d+)$/.exec(s(job.id)); if (own) add(own[1]);
  arr(job.photoLinks).forEach(function(l){ if (l && !l.undone && l.projectId) add(l.projectId); });
  return out;
}
function photoMade(job){ var src = low(job && job.source); return !!job && (/^PRJcc_/.test(s(job.id)) || job._ccAuto === true || src === 'companycam' || src === 'grayco_photos'); }
function gone(job){ return !job || job.deleted === true || job.archived === true || !!job.mergedInto || job._deleted === true; }
function closed(job){ return CLOSED.test(low(job.status)); }
function msOf(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var n = Date.parse(v); return isNaN(n) ? 0 : n; }
function touched(job){ return Math.max(msOf(job.updatedAt), msOf(job.savedAt), msOf(job.lastActivity), msOf(job.createdAt), msOf(job.created), msOf(job.date)); }
function recent(job, now){ if (gone(job)) return false; if (RECENT_STATUS.test(low(job.status))) return true; var t = touched(job); return !!t && (now || Date.now()) - t <= RECENT_DAYS * DAY; }

/* ── a photo project, from CompanyCam's API, the sync's compact form or a GrayCo Photos project ── */
function project(p, source){
  p = p || {};
  var a = p.address, street = s(p.street || (a && typeof a === 'object' ? a.street_address_1 : ''));
  var full = a && typeof a === 'object' ? [a.street_address_1, a.street_address_2, a.city, a.state, a.postal_code].map(s).filter(Boolean).join(', ') : s(a);
  var c = p.contact || p.primary_contact || (Array.isArray(p.contacts) && p.contacts[0]) || null;
  return { id: s(p.id || p.projectId || p.ccId), name: s(p.name || p.projectName), notes: s(p.notes || p.notepad || p.description || ''),
    address: full, street: street, contact: { name: c ? s(c.name || c.full_name || [c.first_name, c.last_name].filter(Boolean).join(' ')) : s(p.customer || p.client || '') },
    po: poKey(p.po || p.poNumber), created_at: p.created_at || p.createdAt || 0, photoSource: source || s(p.photoSource) || 'companycam' };
}

/* ── one job against one project: what agrees ── */
function signals(P, pa, pos, job){
  var ja = addr(addrOf(job)), jpos = posOf(job), sig = { job: job };
  sig.po = pos.filter(function(k){ return jpos.indexOf(k) >= 0; })[0] || '';
  sig.addr = !!(pa && ja && sameAddr(pa, ja));
  sig.addrConflict = !!(pa && ja && !sig.addr);
  sig.cityAgree = !!(pa && ja && pa.city && ja.city && pa.city === ja.city) || !!(pa && ja && pa.zip && ja.zip && pa.zip === ja.zip);
  var cust = customerOf(job);
  sig.cust = !!(cust && ((P.contact.name && sameCustomer(P.contact.name, cust)) || sameCustomer(P.name, cust)));
  sig.name = Math.max(nameSim(P.name, job.name), nameSim(P.name, job.title || ''));
  return sig;
}
function label(j){ return s(j.name) || s(j.id); }

/* ── copies of one job (QuickBooks re-imports: QB_…, the same PO on 2–3 jobs) ── the job to link to is the ONE live job that is
   not a QuickBooks copy, else the newest copy that is not archived */
function qbCopy(job){ return /^L?QB_/.test(s(job && job.id)) || low(job && job.source) === 'quickbooks'; }
function sameJob(a, b){
  if (!a || !b || a === b) return true;
  var pa = posOf(a), pb = posOf(b);
  if (pa.length && pb.length && pa.some(function(k){ return pb.indexOf(k) >= 0; })) return true;
  var xa = addr(addrOf(a)), xb = addr(addrOf(b)), ca = customerOf(a) || a.name, cb = customerOf(b) || b.name;
  return !!(xa && xb && sameAddr(xa, xb) && ca && cb && sameCustomer(ca, cb) && nameSim(a.name, b.name) >= 0.8);
}
function canonical(list){
  list = arr(list).filter(Boolean); if (list.length < 2) return list[0] || null;
  var live = list.filter(function(j){ return !gone(j); });
  var real = live.filter(function(j){ return !qbCopy(j) && !photoMade(j); });
  if (real.length === 1) return real[0];
  var copies = live.filter(function(j){ return !photoMade(j); });   /* a QuickBooks copy before a CompanyCam-made placeholder */
  var pool = (real.length ? real : copies.length ? copies : live.length ? live : list).slice();
  pool.sort(function(a, b){ return (msOf(b.createdAt) || msOf(b.created) || touched(b)) - (msOf(a.createdAt) || msOf(a.created) || touched(a)) || (s(b.id) > s(a.id) ? 1 : -1); });
  return pool[0];
}
/* all of these are one job (copies of each other)? → that job, else null */
function oneJob(list){ list = arr(list); if (!list.length) return null; for (var i = 1; i < list.length; i++) if (!sameJob(list[0], list[i])) return null; return canonical(list); }
/* groups of 2+ live jobs that are copies of one job by PO → [{ po, keep, copies: [...] }] (read-only) */
function findCopies(jobs){
  var by = {};
  arr(jobs).filter(function(j){ return j && typeof j === 'object' && !gone(j); }).forEach(function(j){ posOf(j).slice(0, 1).forEach(function(k){ (by[k] = by[k] || []).push(j); }); });
  return Object.keys(by).filter(function(k){ return by[k].length > 1; }).map(function(k){ var keep = canonical(by[k]); return { po: k, keep: keep, copies: by[k].filter(function(j){ return j !== keep; }) }; });
}

/* match(project, jobs, opts) → { outcome: 'linked' | 'sure' | 'likely' | 'none', job, jobs, by, why, photoSource }
   opts: { now (ms), no: { '<projectId>|<jobId>': 1 }, source: 'companycam' | 'grayco_photos' } */
function match(p, jobs, opts){
  opts = opts || {};
  var P = project(p, opts.source), no = opts.no || {}, now = opts.now || Date.now();
  var res = function(o){ o.photoSource = P.photoSource; o.projectId = P.id; o.jobs = o.jobs || (o.job ? [o.job] : []); return o; };
  var live = arr(jobs).filter(function(j){ return j && typeof j === 'object' && !gone(j); });
  if (P.id) { var own = live.filter(function(j){ return linkedIds(j).indexOf(P.id) >= 0; });
    if (own.length) return res({ outcome: 'linked', job: own[0], by: 'id', why: 'its ' + P.photoSource + ' id is on ' + label(own[0]) }); }
  var pa = addr(P.street && P.address.toLowerCase().indexOf(P.street.toLowerCase()) < 0 ? P.street + ', ' + P.address : (P.address || P.street));
  var pos = posIn(P.name + ' \n ' + P.notes); if (P.po && pos.indexOf(P.po) < 0) pos.unshift(P.po);
  var sigs = live.filter(function(j){ return !(P.id && no[P.id + '|' + j.id]); }).map(function(j){ return signals(P, pa, pos, j); });
  var other = function(j){ return linkedIds(j).filter(function(id){ return id !== P.id; }).length > 0; };
  var ask = function(list, why){ return res({ outcome: 'likely', job: list[0], jobs: list.slice(0, 5), by: '', why: why }); };
  var sure = function(sg, by, why){
    var j = sg.job;
    if (other(j)) { var q = ask([j], why + ' — "' + label(j) + '" already has a photo project; add this one too?'); q.also = true; return q; }
    return res({ outcome: 'sure', job: j, by: by, why: why });
  };
  /* 1. the PO, exactly */
  var poH = sigs.filter(function(g){ return g.po; });
  if (poH.length === 1) {
    var g = poH[0], w = 'PO ' + g.po + (P.po === g.po ? '' : ' in the project ' + (posIn(P.name).indexOf(g.po) >= 0 ? 'name' : 'notes'));
    if (g.addrConflict) return ask([g.job], w + ' is "' + label(g.job) + '", but the addresses differ');
    return sure(g, g.addr ? 'PO + address' : 'PO', w + ' is "' + label(g.job) + '"');
  }
  if (poH.length > 1) { var one = oneJob(poH.map(function(x){ return x.job; }));   /* copies of one job: the one to link to */
    if (one) { var g1 = poH.filter(function(x){ return x.job === one; })[0]; if (!g1.addrConflict) return sure(g1, g1.addr ? 'PO + address' : 'PO', 'PO ' + g1.po + ' is "' + label(one) + '" (' + (poH.length - 1) + ' copy/copies of it left alone)'); } }
  if (poH.length > 1) return ask(poH.map(function(x){ return x.job; }), 'the PO is on ' + poH.length + ' jobs');
  /* 2–4. address, recent customer, job name */
  var strong = [], weak = [];
  sigs.forEach(function(g){
    var j = g.job, rec = recent(j, now);
    if (g.addr) {
      if (!closed(j)) strong.push({ g: g, by: 'address' + (g.cust ? ' + customer' : ''), why: 'same address as "' + label(j) + '"' });
      else weak.push({ g: g, score: 3, why: 'same address as the ' + low(j.status) + ' job "' + label(j) + '" — that job, or new work?' });
      return;
    }
    if (g.cust && rec && g.name >= 0.8 && !g.addrConflict) { strong.push({ g: g, by: 'recent customer + job name', why: 'customer and job name agree with "' + label(j) + '"' }); return; }
    if (g.name >= 0.85 && (g.cust || g.cityAgree) && !g.addrConflict && !closed(j)) { strong.push({ g: g, by: 'job name + ' + (g.cust ? 'customer' : 'city'), why: 'job name and ' + (g.cust ? 'customer' : 'city') + ' agree with "' + label(j) + '"' }); return; }
    if (g.cust && rec) { weak.push({ g: g, score: 2, why: 'a recent job for the same customer: "' + label(j) + '"' }); return; }
    if (g.name >= 0.6 && !closed(j)) weak.push({ g: g, score: g.name, why: 'a similar job name: "' + label(j) + '"' + (g.addrConflict ? ' (a different address)' : '') });
  });
  if (strong.length === 1) return sure(strong[0].g, strong[0].by, strong[0].why);
  if (strong.length > 1) { var one2 = oneJob(strong.map(function(x){ return x.g.job; }));
    if (one2) { var st1 = strong.filter(function(x){ return x.g.job === one2; })[0]; return sure(st1.g, st1.by, st1.why + ' (' + (strong.length - 1) + ' copy/copies of it left alone)'); } }
  if (strong.length > 1) return ask(strong.map(function(x){ return x.g.job; }), 'looks like ' + strong.length + ' jobs: ' + strong.slice(0, 3).map(function(x){ return label(x.g.job); }).join(', '));
  if (weak.length) { weak.sort(function(a, b){ return b.score - a.score; }); return ask(weak.map(function(x){ return x.g.job; }), weak[0].why); }
  return res({ outcome: 'none', job: null, by: '', why: 'no CRM job has its PO, address, customer or name' });
}

/* ── the duplicate guard for EVERY path that makes a CRM job (owner 12/3: "Don't allow duplicate jobs") ──
   guardNew(newJob, jobs) → { outcome: 'sure' | 'likely' | 'none', job, why }: the new job read as a project (its name, notes, address,
   customer, an explicit PO) against the live jobs. sure → never make it, add its data to that job; likely → one question. */
/* the external ids a record carries: its photo projects, QuickBooks ids, bid-site ids, the lead it came from */
function extIds(j){
  var out = [];
  function add(kind, v){ v = s(v); if (v && out.indexOf(kind + ':' + v) < 0) out.push(kind + ':' + v); }
  if (!j || typeof j !== 'object') return out;
  linkedIds(j).forEach(function(id){ add('photo project', id); });
  [j.qbId, j.qbJobId].concat(arr(j.qbIds)).forEach(function(v){ add('QuickBooks', v); });
  if (/^QB_/.test(s(j.id))) add('QuickBooks', j.id);
  [j.bidSiteId, j.bidId, j.bidKey, j.bidUid].forEach(function(v){ add('bid', v); });
  [j.leadId, j.fromLeadId, j.sourceLeadId].forEach(function(v){ add('lead', v); });
  return out;
}
/* guardNew(newJob, jobs) → { outcome: 'sure' | 'likely' | 'none', job, why, by }
   sure ONLY when the PO is exactly the same or an external id (photo project, QuickBooks, bid-site, lead) is already on a live job —
   the owner runs separate jobs for one customer at one address ("Apartment fire" / "Apartment fire – other buildings", a roof and a
   kitchen at one house), so the same address + customer, or a close name, is only ever a question (likely). */
function guardNew(nj, jobs, opts){
  nj = nj || {}; opts = opts || {};
  var others = arr(jobs).filter(function(j){ return j && typeof j === 'object' && !gone(j) && s(j.id) !== s(nj.id); });
  var ids = extIds(nj);
  if (ids.length) {
    var hit = others.filter(function(j){ var x = extIds(j); return ids.some(function(k){ return x.indexOf(k) >= 0; }); });
    if (hit.length) { var h = hit.length > 1 ? canonical(hit) : hit[0], k0 = ids.filter(function(k){ return extIds(h).indexOf(k) >= 0; })[0] || '';
      return { outcome: 'sure', job: h, jobs: hit, by: 'same ' + k0.split(':')[0] + ' id', why: 'its ' + k0.split(':')[0] + ' id is already on "' + label(h) + '"' }; }
  }
  var po = poKey(nj.po || nj.poNumber || nj.autoPO);
  if (po) {
    var ph = others.filter(function(j){ return posOf(j).indexOf(po) >= 0; });
    if (ph.length) { var pj = ph.length > 1 ? canonical(ph) : ph[0]; return { outcome: nj.acctJob === true || pj.acctJob === true ? 'likely' : 'sure', job: pj, jobs: ph, by: 'PO', why: 'PO ' + po + ' is already "' + label(pj) + '"' }; }
  }
  if (nj.acctJob === true) return { outcome: 'none', job: null, jobs: [], by: '', why: 'a running account' };   /* patch ACCTNOW: an account and a job of the same customer are two */
  others = others.filter(function(j){ return j.acctJob !== true; });
  var p = { id: '', name: s(nj.name), notes: s(nj.notes || nj.description), address: addrOf(nj), contact: { name: customerOf(nj) }, photoSource: 'crm' };
  var m = match(p, others, { now: opts.now, source: 'crm' });
  if ((m.outcome === 'sure' || m.outcome === 'likely') && m.job) return { outcome: 'likely', job: m.job, jobs: m.jobs, by: m.by, why: s(m.why).replace(/ — .*already has a photo project.*$/, '') };
  return { outcome: 'none', job: null, jobs: [], by: '', why: m.why };
}
/* fold an incoming job's data into the job it duplicates: blanks filled, ids (QuickBooks qbIds, photo projects) added, notes appended */
function foldInto(keep, nj, at){
  var k = Object.assign({}, keep), now = at || new Date().toISOString();
  ['client', 'clientPhone', 'clientEmail', 'address', 'po', 'type', 'pm', 'claimNumber'].forEach(function(f){ if (!s(k[f]) && s(nj[f])) k[f] = nj[f]; });
  var q = arr(k.qbIds).slice(); [nj.qbId, nj.qbCustomerId, nj.qbJobId, /^QB_/.test(s(nj.id)) ? nj.id : ''].concat(arr(nj.qbIds)).forEach(function(v){ v = s(v); if (v && q.indexOf(v) < 0) q.push(v); });
  if (q.length) k.qbIds = q;
  linkedIds(nj).forEach(function(id){ if (linkedIds(k).indexOf(id) < 0) k.ccMoreIds = arr(k.ccMoreIds).concat([id]); });
  if (s(nj.notes) && s(k.notes).indexOf(s(nj.notes)) < 0) k.notes = (s(k.notes) ? s(k.notes) + '\n\n' : '') + s(nj.notes);
  k.dupFolded = arr(k.dupFolded).concat([{ id: s(nj.id), name: s(nj.name), at: now }]).slice(-20);
  k.updatedAt = now; k.savedAt = now;
  return k;
}

/* the record a link leaves on the job (jobs[].photoLinks) — why it was linked, by whom, and whether a person can undo it */
function linkRecord(m, extra){
  m = m || {}; extra = extra || {};
  return { photoSource: m.photoSource || extra.photoSource || 'companycam', projectId: s(m.projectId || extra.projectId), jobId: s((m.job && m.job.id) || extra.jobId),
    by: s(extra.by || m.by), why: s(extra.why || m.why).slice(0, 300), at: s(extra.at) || new Date(extra.now || Date.now()).toISOString(), auto: extra.auto !== false, who: s(extra.who) };
}
/* "📸 Linked to <job> (matched by PO/address)" */
function linkedText(jobName, by){ return '📸 Linked to ' + s(jobName) + (by ? ' (matched by ' + s(by) + ')' : ''); }

/* ── duplicates already in the data: a job made from a photo project that is another job ──
   → [{ dup: job, into: job, by: 'PO' | 'address' | 'customer + name' }] (read-only; the merge is a person's) */
function findDuplicates(jobs){
  var live = arr(jobs).filter(function(j){ return j && typeof j === 'object' && !gone(j); }), out = [];
  var born = function(j){ return msOf(j.createdAt) || msOf(j.created) || msOf(j.date) || touched(j) || 0; };
  var older = function(a, b){ var x = born(a), y = born(b); return x !== y ? x < y : s(a.id) < s(b.id); };
  live.filter(photoMade).forEach(function(d){
    var da = addr(addrOf(d)), dpos = posOf(d).concat(posIn(d.name)), dcc = linkedIds(d), best = null;
    live.forEach(function(j){
      if (j === d || j.id === d.id) return;
      if (photoMade(j) && !older(j, d)) return;   /* two photo-made copies: the older one is kept */
      var ja = addr(addrOf(j)), by = '';
      if (dcc.length && linkedIds(j).some(function(id){ return dcc.indexOf(id) >= 0; })) by = 'same photo project';
      else if (dpos.length && posOf(j).some(function(k){ return dpos.indexOf(k) >= 0; })) by = 'PO';
      else if (da && ja && sameAddr(da, ja)) by = 'address';
      else if (customerOf(d) && sameCustomer(customerOf(d), customerOf(j)) && nameSim(d.name, j.name) >= 0.8 && !(da && ja)) by = 'customer + name';
      if (!by) return;
      var rank = (photoMade(j) ? 0 : 4) + (closed(j) ? 0 : 2) + (by === 'address' || by === 'PO' || by === 'same photo project' ? 1 : 0);
      if (!best || rank > best.rank || (rank === best.rank && older(j, best.into))) best = { dup: d, into: j, by: by, rank: rank };
    });
    if (best) { best.check = closed(best.into) || best.by === 'customer + name'; delete best.rank; out.push(best); }
  });
  return out;
}

return { addr: addr, addrOf: addrOf, sameAddr: sameAddr, addrKey: addrKey, poKey: poKey, posIn: posIn, posOf: posOf, normName: normName, nameSim: nameSim,
  personKey: personKey, sameCustomer: sameCustomer, customerOf: customerOf, linkedIds: linkedIds, photoMade: photoMade, recent: recent, closed: closed,
  project: project, match: match, canonical: canonical, sameJob: sameJob, qbCopy: qbCopy, findCopies: findCopies, guardNew: guardNew, foldInto: foldInto, extIds: extIds, linkRecord: linkRecord, linkedText: linkedText, findDuplicates: findDuplicates, ID_FIELDS: ID_FIELDS, RECENT_DAYS: RECENT_DAYS };
});
