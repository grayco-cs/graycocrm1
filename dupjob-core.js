/* dupjob-core.js — patch DUPJOB5 (owner 12/14, Projects list: two pipeline jobs that are clearly one customer — "<First> Johnson" and
   "Johnson", both client "Johnson", the SAME phone, same PM, two PO numbers: "clearly a duplicate job here, shouldn't have those issues").

   WHY THEY GOT IN: every duplicate-job check so far keys on the PO, an external id (photo project / QuickBooks / bid / lead id) or the
   same street address + customer (photo-match-core.js guardNew, the 🧹 Duplicate jobs groups, ONESOURCE dup_po / dup_name). None of
   them looks at the customer's PHONE or E-MAIL — and a call / Google LSA / website lead has no street address and a placeholder name
   ("Free estimate — Google LSA caller (8:09 AM)"), so the job made from it never matched the job a person typed for the same caller.

   ONE file for the CRM page (index.html loads /dupjob-core.js → window.GCDupJob), the daily Data check (onesource-core.js) and the
   server intake (netlify/functions/website-intake.js fileLead — every call / text / LSA / website / e-mail lead goes through it).
   Pure: no network, no storage, no clock except opts.now.

     keysOf(rec)            the customer keys of a job or lead: phones (digits, last 10), e-mails, site address (house number + street),
                            last name, placeholder name?, business / bid record?
     match(newRec, jobs)    → { outcome: 'sure' | 'likely' | 'none', job, by, why, repeatOf, sameCustomer }
                              sure   = an OPEN job with the same phone or e-mail (no other site address, no other last name), or the same
                                       site address with the same last name / a placeholder name, or the intake's own pointer
                                       (leadExtra.attachToPid). A business / bid record (a GC's phone is on many projects) is sure only by
                                       the same site address;
                              likely = shares a phone / e-mail / address but a name differs → a person decides;
                              repeatOf = a CLOSED job for the same customer (repeat customer: a new job is fine, linked to the customer).
     groups(jobs)           the open jobs that look like one customer (shared phone / e-mail / site address, never two different site
                            addresses) → [{ key, pids, by, sure, keep }]   (read-only; the Data check lists them with "Merge")
     mergeFields(keep, dup) the kept job's new fields + the archived copy ("merged into <PO>") + what Undo needs. Never deletes.
     originOf(job)          how a job was made (lead / call / website / estimate / manual …) — shown beside each job in the merge view
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.GCDupJob = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function objs(v){ return arr(v).filter(function(x){ return x && typeof x === 'object'; }); }
function uniq(l){ var o = []; l.forEach(function(x){ if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var n = Date.parse(v); return isNaN(n) ? 0 : n; }
function born(j){ return ms(j && j.createdAt) || ms(j && j.created) || ms(j && j.date) || 0; }
function touched(j){ return Math.max(ms(j.updatedAt), ms(j.savedAt), born(j)); }

var CLOSED = /complet|closed|done|paid in full|^paid$|warranty/i;
var DEAD = /lost|dead|cancel|void|declin|archiv|merged/i;
var OWN = /@(grayco-cs\.com|graycocs\.com)$/i;

/* ── keys ── */
function phone10(v){
  var d = s(v).split(/\s*(?:x|ext\.?|extension|#)\s*\d+\s*$/i)[0].replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length < 10) return '';
  d = d.slice(-10);
  if (/^(\d)\1{9}$/.test(d) || /^[01]/.test(d)) return '';
  return d;
}
function emailKey(v){ var e = low(v).replace(/^mailto:/, ''); if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) || OWN.test(e) || /^(no-?reply|noreply|donotreply|leads?|info|admin)@/.test(e) && /google|yelp|angi|thumbtack|homeadvisor|houzz|squarespace/.test(e)) return ''; return e; }
var SUF = { street: 'st', st: 'st', str: 'st', avenue: 'ave', ave: 'ave', av: 'ave', road: 'rd', rd: 'rd', drive: 'dr', dr: 'dr', lane: 'ln', ln: 'ln', court: 'ct', ct: 'ct',
  boulevard: 'blvd', blvd: 'blvd', place: 'pl', pl: 'pl', cove: 'cv', cv: 'cv', circle: 'cir', cir: 'cir', highway: 'hwy', hwy: 'hwy', parkway: 'pkwy', pkwy: 'pkwy',
  terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', way: 'way', square: 'sq', sq: 'sq', pike: 'pike', loop: 'loop', crossing: 'xing', xing: 'xing', point: 'pt', pt: 'pt' };
var DIR = { north: 'n', n: 'n', south: 's', s: 's', east: 'e', e: 'e', west: 'w', w: 'w', northeast: 'ne', ne: 'ne', northwest: 'nw', nw: 'nw', southeast: 'se', se: 'se', southwest: 'sw', sw: 'sw' };
/* "123 N. Main Street, Memphis" = "123 north main st" → "123 n main st"; a unit stays ("#2"); no house number → '' (TBD / city only never match) */
function addrKey(a){
  var t = low(a).split(/[,\n]/)[0].replace(/[.]/g, ' ');
  var unit = ''; t = t.replace(/\s*(?:#|\bapt\b|\bapartment\b|\bunit\b|\bsuite\b|\bste\b|\bbldg\b|\bbuilding\b)\s*([a-z0-9-]+)\s*$/, function(_, u){ unit = u; return ''; });
  /* the unit is often typed after the city: "100 Oak Pkwy, Memphis TN, Bldg C" — another building / apartment is another job site */
  if (!unit) { var u2 = low(a).split(/[,\n]/).slice(1).join(' , ').match(/(?:^|[\s,])(?:#\s*|(?:apt|apartment|unit|suite|ste|bldg|building)\b[.\s#]*)([a-z]?\d[a-z0-9-]*|[a-z])(?=$|[\s,.])/); if (u2) unit = u2[1]; }
  var w = t.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (w.length < 2 || !/^\d+[a-z]?$/.test(w[0])) return '';
  w = w.map(function(x, i){ return i === 0 ? x : (SUF[x] || DIR[x] || x); });
  return w.join(' ') + (unit ? ' #' + unit : '');
}
var LEADISH = /^(free estimate( request)?|estimate request|storm( \/ insurance damage)?|storm damage|commercial bid inquiry|maintenance plan( sign-up)?|report a problem.*|website lead|new lead|lead|missed call|text message|google lsa( call| lead)?|insurance claim|roof check|free roof check.*|referral.*|call|voicemail)$/i;
var NOISE = { the: 1, and: 1, family: 1, residence: 1, res: 1, house: 1, home: 1, job: 1, project: 1, llc: 1, inc: 1, co: 1, corp: 1, mr: 1, mrs: 1, ms: 1, dr: 1, jr: 1, sr: 1, ii: 1, iii: 1 };
function placeholderName(n){ var t = s(n); return !t || /google\s*lsa\s*caller|unknown( caller)?|^caller\b|^customer$|^homeowner$|^new (lead|customer)|^\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}$|\(\d{1,2}:\d{2}\s*[ap]\.?m\.?\)/i.test(t) || LEADISH.test(t); }
/* the person part of a name: "Free estimate — Jane Doe — 12 Elm St" → "Jane Doe"; "Doe, Jane" → "Jane Doe" */
function personOf(n){
  var parts = s(n).split(/\s+[—–-]\s+|\s*\|\s*/).map(s).filter(Boolean);
  var p = parts.filter(function(x){ return !LEADISH.test(x) && !/^\d+\s/.test(x); })[0] || '';
  if (placeholderName(p)) return '';
  var c = /^([^,]+),\s*([^,]+)$/.exec(p); if (c && !/\d/.test(p)) p = c[2] + ' ' + c[1];
  return p;
}
function lastName(n){
  var w = low(personOf(n)).replace(/&/g, ' and ').replace(/['’]s\b/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function(x){ return x.length > 1 && !NOISE[x]; });
  return w.length ? w[w.length - 1] : '';
}
function isBiz(r){
  var t = [r.type, r.leadKind, r.jobType, r.projectType].map(s).join(' ');
  return /commercial|government|\bbid\b|tenant|\bTI\b/i.test(t) || !!(r.bidSiteId || r.bidId || r.fromBid || r.bidPortal || r.bidOppId) || /commercial bid inquiry/i.test(s(r.name || r.title)) ||
    /\b(llc|inc|corp|company|ltd|group|properties|management|construction|builders|church|school|city of|county|hospital|apartments|holdings)\b/i.test(s(r.client || r.customer || r.company));
}
function phonesOf(r){
  var c = r.contact || {}, x = r.leadExtra || {};
  return uniq([r.clientPhone, r.phone, r.customerPhone, r.contactPhone, r.cell, r.mobile, r.homePhone, r.ownerPhone, r.phone2, r.altPhone, c.phone, c.cell, x.phone, x.clientPhone].map(phone10));
}
function emailsOf(r){
  var c = r.contact || {}, x = r.leadExtra || {};
  return uniq([r.clientEmail, r.email, r.customerEmail, r.contactEmail, c.email, x.email, x.clientEmail].map(emailKey));
}
function addrOf(r){ return s(r.jobAddress || r.siteAddress || r.address || r.street || (r.contact && r.contact.address)); }
function custName(r){ var c = r.contact || {}; return s(r.client || r.customer || r.customerName || r.clientName || r.contactName || c.name); }
function keysOf(r){
  r = r || {};
  var cn = custName(r), nm = s(r.name || r.title);
  var last = lastName(cn) || lastName(nm);
  return { phones: phonesOf(r), emails: emailsOf(r), addr: addrKey(addrOf(r)), last: last, placeholder: !last, biz: isBiz(r), name: nm };
}

/* ── jobs ── */
function live(j){ return !!j && typeof j === 'object' && s(j.id) !== '' && j.deleted !== true && j._deleted !== true && j.archived !== true && !j.mergedInto && !DEAD.test(s(j.status)); }
function closed(j){ return CLOSED.test(s(j && j.status)); }
function open(j){ return live(j) && !closed(j); }
function po(j){ return s(j && (j.autoPO || j.po || j.poNumber)); }
function label(j){ return s(j && j.name) || s(j && j.id); }
function labelPo(j){ return label(j) + (po(j) ? ' (' + po(j) + ')' : ''); }
function notSame(a, b){ return arr(a.dupNotSame).map(String).indexOf(s(b.id)) >= 0 || arr(b.dupNotSame).map(String).indexOf(s(a.id)) >= 0; }

/* two records: what they share, and whether anything says they are different */
function pair(ka, kb){
  var by = [];
  if (ka.phones.some(function(p){ return kb.phones.indexOf(p) >= 0; })) by.push('phone');
  if (ka.emails.some(function(e){ return kb.emails.indexOf(e) >= 0; })) by.push('email');
  var sameAddr = !!(ka.addr && kb.addr && ka.addr === kb.addr);
  if (sameAddr) by.push('address');
  var addrConflict = !!(ka.addr && kb.addr && !sameAddr);
  var nameAgree = !!(ka.last && kb.last && ka.last === kb.last);
  var nameConflict = !!(ka.last && kb.last && ka.last !== kb.last);
  var biz = ka.biz || kb.biz, sure = false;
  if (!addrConflict && !nameConflict && by.length) {
    if (sameAddr) sure = nameAgree || ka.placeholder || kb.placeholder;
    else if (!biz) sure = by.indexOf('phone') >= 0 || by.indexOf('email') >= 0;   /* a GC / company phone is on many projects: never sure by phone alone */
  }
  return { by: by, sameAddr: sameAddr, addrConflict: addrConflict, nameAgree: nameAgree, nameConflict: nameConflict, sure: sure, any: by.length > 0 && !addrConflict };
}
function byText(by){ return by.map(function(b){ return b === 'intake' ? 'intake match' : b === 'address' ? 'site address' : b === 'email' ? 'e-mail' : b; }).join(' + '); }

/* match(newRec, jobs, opts) — opts: { now } */
function match(nj, jobs, opts){
  nj = nj || {}; opts = opts || {};
  var kn = keysOf(nj), x = nj.leadExtra || {}, ptr = s(nj.attachToPid || x.attachToPid);
  var best = null, repeat = [], other = [], conflict = false;
  objs(jobs).forEach(function(j){
    if (!live(j) || s(j.id) === s(nj.id) || notSame(nj, j)) return;
    if ((j.acctJob === true) !== (nj.acctJob === true) && ptr !== s(j.id)) return;   /* patch ACCTNOW: a big job of a running account's customer is its own project */
    var pr = pair(kn, keysOf(j));
    if (ptr && ptr === s(j.id) && !pr.addrConflict) { pr.by.unshift('intake'); pr.sure = true; pr.any = true; }
    if (!pr.by.length) return;
    if (closed(j)) { if (!pr.addrConflict || pr.nameAgree) repeat.push(j); return; }
    if (pr.addrConflict) { other.push(j); return; }
    if (pr.nameConflict && (pr.by.indexOf('phone') >= 0 || pr.by.indexOf('email') >= 0)) conflict = true;   /* the same phone under another last name: a household / an office line → a person decides */
    var sc = (pr.sure ? 100 : 10) + pr.by.length * 3 + (pr.nameAgree ? 2 : 0);
    if (!best || sc > best.sc || (sc === best.sc && touched(j) > touched(best.job))) best = { job: j, pr: pr, sc: sc };
  });
  repeat.sort(function(a, b){ return touched(b) - touched(a); });
  var rp = repeat[0] || null, res = { outcome: 'none', job: null, by: [], why: '', repeatOf: rp, sameCustomer: other.concat(repeat) };
  if (rp) res.customer = { customerId: s(rp.customerId || rp.clientId), client: custName(rp) };
  if (!best) { res.why = rp ? 'a repeat customer: the finished job ' + labelPo(rp) + ' — a new job is fine, linked to the same customer' : 'no open job has this phone, e-mail or site address'; return res; }
  res.outcome = best.pr.sure && !(conflict && !best.pr.nameAgree && best.pr.by.indexOf('intake') < 0) ? 'sure' : 'likely'; res.job = best.job; res.by = best.pr.by;
  res.why = 'same ' + byText(best.pr.by) + ' as the open job ' + labelPo(best.job) + (s(best.job.status) ? ' — ' + s(best.job.status) : '') +
    (best.pr.nameConflict ? ' (but a different name)' : '') + (!best.pr.sure && (kn.biz || keysOf(best.job).biz) && !best.pr.sameAddr ? ' (a company phone / e-mail can be on several projects)' : '');
  return res;
}

/* ── groups of open jobs that look like one customer (union-find over shared keys) ── */
function groups(jobs, opts){
  opts = opts || {};
  var list = objs(jobs).filter(open), K = list.map(keysOf), idx = {}, par = list.map(function(_, i){ return i; }), why = {}, sure = {};
  function root(i){ while (par[i] !== i) i = par[i] = par[par[i]]; return i; }
  list.forEach(function(j, i){ var k = K[i]; k.phones.forEach(function(p){ (idx['p' + p] = idx['p' + p] || []).push(i); }); k.emails.forEach(function(e){ (idx['e' + e] = idx['e' + e] || []).push(i); }); if (k.addr) (idx['a' + k.addr] = idx['a' + k.addr] || []).push(i); });
  var done = {};
  Object.keys(idx).forEach(function(key){
    var b = idx[key]; if (b.length < 2 || b.length > 12) return;   /* a key on 13+ open jobs is a company number, not one customer */
    for (var x = 0; x < b.length; x++) for (var y = x + 1; y < b.length; y++) {
      var i = b[x], k = b[y], pk = i + '|' + k; if (done[pk]) continue; done[pk] = 1;
      if (notSame(list[i], list[k]) || list[i].acctJob === true || list[k].acctJob === true) continue;   /* patch ACCTNOW: a running account is never a copy of a job */
      var pr = pair(K[i], K[k]); if (!pr.any) continue;
      var ri = root(i), rk = root(k); if (ri !== rk) par[rk] = ri;
      why[pk] = pr.by; sure[pk] = pr.sure;
    }
  });
  var g = {}; list.forEach(function(j, i){ var r = root(i); (g[r] = g[r] || []).push(i); });
  return Object.keys(g).filter(function(r){ return g[r].length > 1; }).map(function(r){
    var ix = g[r], recs = ix.map(function(i){ return list[i]; }), by = [], allSure = true;
    Object.keys(why).forEach(function(pk){ var a = pk.split('|').map(Number); if (ix.indexOf(a[0]) >= 0 && ix.indexOf(a[1]) >= 0) { why[pk].forEach(function(b){ if (by.indexOf(b) < 0) by.push(b); }); if (!sure[pk]) allSure = false; } });
    var pids = recs.map(function(j){ return s(j.id); }).sort();
    return { key: pids.join('|'), pids: pids, recs: recs, by: by, sure: allSure, keep: keepOf(recs, opts) };
  }).sort(function(a, b){ return b.recs.length - a.recs.length || a.key.localeCompare(b.key); });
}
/* the job to keep by default: the one with the most real work on it (estimate, contract, PO, a real name), then the oldest */
function keepOf(recs, opts){
  opts = opts || {}; var cnt = opts.count || function(){ return 0; };
  return objs(recs).slice().sort(function(a, b){
    var f = function(j){ var k = keysOf(j); return (s(j.estimateId) || arr(j.estimateIds).length ? 8 : 0) + (+j.contract > 0 || +j.contractAmount > 0 ? 8 : 0) + (/active|progress|signed|approved/i.test(s(j.status)) ? 5 : 0) +
      (po(j) ? 2 : 0) + (k.placeholder ? 0 : 4) + (k.addr ? 1 : 0) + (s(j.customerId) ? 1 : 0) + Math.min(10, cnt(j)); };
    return f(b) - f(a) || (born(a) || 9e15) - (born(b) || 9e15) || s(a.id).localeCompare(s(b.id));
  })[0] || null;
}

/* ── how a job was made ── */
function originOf(j){
  j = j || {}; var bits = [], nm = s(j.name), src = s(j.source), cf = s(j.createdFrom), cv = s(j.createdVia), via = s(j.auto && j.auto.via), lead = s(j.leadId || j.fromLeadId || j.fromLead || j.convertedFrom), ib = s(j.inboxId || j.leadInboxId);
  if (/google\s*lsa/i.test(nm + ' ' + src + ' ' + s(j.leadSource)) || j.lsaCall) bits.push('a Google LSA call lead');
  else if (/^(free estimate|storm|commercial bid inquiry|maintenance plan|report a problem)/i.test(nm) || j.websiteLead) bits.push('a website / e-mail form lead');
  else if (/missed call|text message/i.test(nm + ' ' + src)) bits.push('a missed call / text lead');
  else if (lead || ib) bits.push('a lead');
  if (cf) bits.push('made from ' + cf.replace(/^estimate/, 'an estimate'));
  else if (cv === 'estimate' || /estimate/i.test(cv)) bits.push('made from an estimate (estimate → pipeline)');
  else if (cv) bits.push('made via ' + cv);
  else if (via) bits.push('made via ' + via);
  if (/companycam|grayco_photos/i.test(src) || /^PRJcc_/.test(s(j.id))) bits.push('made from a CompanyCam project');
  else if (/quickbooks/i.test(src) || /^L?QB_/.test(s(j.id))) bits.push('a QuickBooks import');
  else if (j.bidSiteId || j.fromBid || j.bidPortal) bits.push('made from a won bid');
  if (!bits.length) bits.push(s(j.createdBy) || (j.auto && j.auto.by) ? 'typed in by a person (Projects → New Project)' : 'no record of how it was made');
  var who = s(j.createdBy || (j.auto && j.auto.by)), when = born(j) ? new Date(born(j)).toISOString().slice(0, 10) : '';
  return bits.join(', ') + (who ? ' — by ' + who : '') + (when ? ' on ' + when : '');
}

/* ── merge (pure): the kept job + the archived copy + Undo ── */
var FILL = ['client', 'clientPhone', 'clientEmail', 'address', 'jobAddress', 'pm', 'estimator', 'customerId', 'clientId', 'type', 'claimNumber', 'insCarrier', 'city', 'state', 'zip'];
var LISTS = ['activity', 'portalPosts', 'contacts', 'messages', 'notesLog', 'files', 'photos', 'docs', 'attachments', 'comments', 'estimateIds', 'leadIds', 'ccMoreIds', 'qbIds', 'photoLinks', 'portalIds', 'subs', 'dupFolded'];
function idOf(x){ return x && typeof x === 'object' ? s(x.id || x.ref || x.url || x.at + '|' + (x.text || x.name || '')) || JSON.stringify(x) : s(x); }
function mergeFields(keep, dup, o){
  o = o || {}; var at = o.at || new Date().toISOString(), who = s(o.who) || 'staff', k = Object.assign({}, keep), prev = {}, added = {}, filled = {}, did = s(dup.id);
  function touch(f){ if (!(f in prev)) prev[f] = keep[f] === undefined ? null : keep[f]; }
  function push(f, vals){ if (!vals.length) return; touch(f); k[f] = arr(k[f]).concat(vals); added[f] = arr(added[f]).concat(vals.map(idOf)); }
  FILL.forEach(function(f){ if (!s(k[f]) && s(dup[f])) { touch(f); k[f] = dup[f]; filled[f] = dup[f]; } });
  LISTS.forEach(function(f){
    var have = {}; arr(k[f]).forEach(function(x){ have[idOf(x)] = 1; });
    push(f, arr(dup[f]).filter(function(x){ return !have[idOf(x)]; }).map(function(x){ return x && typeof x === 'object' && f !== 'subs' ? Object.assign({}, x, { fromJob: s(x.fromJob) || did }) : x; }));
  });
  var ids = { estimateIds: [dup.estimateId, dup._lastEstId], leadIds: [dup.leadId, dup.fromLeadId, dup.inboxId] };
  Object.keys(ids).forEach(function(f){ push(f, uniq(ids[f].map(s)).filter(function(v){ return v && arr(k[f]).indexOf(v) < 0 && v !== s(k.estimateId) && v !== s(k.leadId); })); });
  var notesAdd = '';
  if (s(dup.notes) && s(k.notes).indexOf(s(dup.notes)) < 0) { touch('notes'); notesAdd = '— from ' + labelPo(dup) + ' (merged ' + at.slice(0, 10) + '):\n' + s(dup.notes); k.notes = (s(k.notes) ? s(k.notes) + '\n\n' : '') + notesAdd; }
  push('mergedFrom', [did]);
  push('activity', [{ id: 'dupjob_m_' + did, at: at, by: who, type: 'note', text: '🔗 Merged ' + labelPo(dup) + ' into this job' + (o.why ? ' (' + o.why + ')' : '') + ' — its notes, messages, files, estimates, schedule and contacts are here now.' }]);
  if (k.activity.length > 300) k.activity = k.activity.slice(-300);
  touch('updatedAt'); touch('savedAt'); k.updatedAt = at; k.savedAt = at;
  var note = 'Merged into ' + (po(keep) || label(keep));
  var d = Object.assign({}, dup, { archived: true, archivedWhy: 'merged', archivedAt: at, archivedBy: who, mergedInto: s(keep.id), mergedIntoPO: po(keep), mergedAt: at, mergedNote: note, updatedAt: at, savedAt: at,
    activity: arr(dup.activity).concat([{ id: 'dupjob_a_' + s(keep.id), at: at, by: who, type: 'note', text: '🗄 ' + note + ' (' + label(keep) + '). Archived, not deleted — Undo in the 🧮 Data check.' }]).slice(-300),
    mergeUndo: { keepPrev: prev, added: added, filled: filled, notesAdd: notesAdd, moved: (o.moved || {}), prevStatus: s(dup.status), by: who, at: at, via: 'DUPJOB5' } });
  return { keep: k, dup: d, keepPrev: prev };
}
/* Undo takes out exactly what this merge put on the kept job (other merges and later edits stay) */
function unmergeFields(keep, dup, o){
  o = o || {}; var at = o.at || new Date().toISOString(), u = (dup && dup.mergeUndo) || {}, k = Object.assign({}, keep);
  if (u.added) {
    Object.keys(u.added).forEach(function(f){ var rm = {}; arr(u.added[f]).forEach(function(x){ rm[x] = 1; }); var l = arr(k[f]).filter(function(x){ return !rm[idOf(x)]; }); if (l.length || !(u.keepPrev && u.keepPrev[f] === null)) k[f] = l; else delete k[f]; });
    Object.keys(u.filled || {}).forEach(function(f){ if (k[f] === u.filled[f]) { if (u.keepPrev && u.keepPrev[f] != null) k[f] = u.keepPrev[f]; else delete k[f]; } });
    if (u.notesAdd && s(k.notes).indexOf(u.notesAdd) >= 0) { var n = s(k.notes).replace('\n\n' + u.notesAdd, '').replace(u.notesAdd, '').trim(); if (n) k.notes = n; else delete k.notes; }
  } else Object.keys(u.keepPrev || {}).forEach(function(f){ if (u.keepPrev[f] === null) delete k[f]; else k[f] = u.keepPrev[f]; });
  k.activity = arr(k.activity).concat([{ id: 'dupjob_u_' + s(dup.id) + '_' + at, at: at, by: s(o.who) || 'staff', type: 'note', text: '↩ Unmerged ' + labelPo(dup) + ' (it is its own job again).' }]).slice(-300);
  k.updatedAt = at; k.savedAt = at;
  var d = Object.assign({}, dup, { archived: false, archiveRestoredAt: at, unmergedAt: at, updatedAt: at, savedAt: at });
  ['mergedInto', 'mergedIntoPO', 'mergedAt', 'mergedNote', 'mergeUndo', 'archivedWhy', 'archivedAt', 'archivedBy'].forEach(function(f){ delete d[f]; });
  return { keep: k, dup: d };
}
/* an automatic creator's record folded onto the job it is (the call / lead / note goes there, no second job) */
function attachFields(keep, nj, o){
  o = o || {}; var at = o.at || new Date().toISOString(), k = Object.assign({}, keep);
  FILL.forEach(function(f){ if (!s(k[f]) && s(nj[f]) && !placeholderName(nj[f])) k[f] = nj[f]; });
  ['leadId', 'fromLeadId', 'inboxId'].forEach(function(f){ var v = s(nj[f]); if (v && v !== s(k.leadId) && arr(k.leadIds).indexOf(v) < 0) k.leadIds = arr(k.leadIds).concat([v]); });
  if (s(nj.estimateId) && s(nj.estimateId) !== s(k.estimateId) && arr(k.estimateIds).indexOf(s(nj.estimateId)) < 0) k.estimateIds = arr(k.estimateIds).concat([s(nj.estimateId)]);
  var txt = s(nj.notes || nj.description || nj.scope);
  k.activity = arr(k.activity).concat([{ id: 'dupjob_t_' + s(nj.id), at: at, by: s(o.who) || 'CRM', type: 'note', text: '📞 ' + (s(nj.name) || 'New request') + ' — the same customer (' + s(o.why || 'same phone') + '): added to this job instead of a second job.' + (txt ? '\n' + txt.slice(0, 1500) : '') }]).slice(-300);
  k.dupFolded = arr(k.dupFolded).concat([{ id: s(nj.id), name: s(nj.name), at: at, via: 'DUPJOB5' }]).slice(-20);
  k.updatedAt = at; k.savedAt = at;
  return k;
}
function tidyPhone(p){ p = phone10(p); return p ? '(' + p.slice(0, 3) + ') ' + p.slice(3, 6) + '-' + p.slice(6) : ''; }

return { phone10: phone10, emailKey: emailKey, addrKey: addrKey, lastName: lastName, personOf: personOf, placeholderName: placeholderName, isBiz: isBiz, keysOf: keysOf, pair: pair,
  live: live, open: open, closed: closed, po: po, label: label, labelPo: labelPo, match: match, groups: groups, keepOf: keepOf, originOf: originOf,
  mergeFields: mergeFields, unmergeFields: unmergeFields, attachFields: attachFields, byText: byText, tidyPhone: tidyPhone, notSame: notSame };
});
