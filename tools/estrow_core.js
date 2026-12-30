/* ESTROW core: which status a bid really has, which estimate is its own, which two leads are one project. No screen, no network, no clock but the one given.
   build({ leads, estimates, projects, plans, takeoffs, gone(e), isBid(l), city(l) }) → { of(lead), estimates(lead), group(lead) } */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
var STATUSES = ['Reviewing', 'Estimating', 'Submitted', 'Won', 'Lost', 'No bid'], RANK = { Reviewing: 0, Estimating: 1, Submitted: 2 };
/* one way to write each status ("submitted", "SUBMITTED" and "Submitted" are one) */
function norm(v){ v = low(v).replace(/[\s_-]+/g, ' '); for (var i = 0; i < STATUSES.length; i++) if (low(STATUSES[i]) === v) return STATUSES[i]; return /^(not bidding|declined|passed)$/.test(v) ? 'No bid' : /^estimate sent$/.test(v) ? 'Submitted' : ''; }
function ms(v){ v = s(v); if (!v) return NaN; return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T12:00:00' : v); }
function iso(m){ return isFinite(m) ? new Date(m).toISOString() : ''; }
function first(list){ for (var i = 0; i < list.length; i++) { var m = ms(list[i]); if (isFinite(m)) return m; } return NaN; }
/* when it was made: a saved date moves each time the CRM touches the record */
function made(e){ if (!e) return ''; var a = [e.firstSavedAt, e.createdAt].map(s).filter(function(x){ return /^\d{4}-/.test(x); }).sort(); return a[0] || s(e.savedAt || e.updatedAt || e.date); }
function stamp(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt); return (a > b ? a : b) || s(e && (e.createdAt || e.date)); }

/* what the bid itself says (no estimate looked at) */
function stored(l){
  if (!l) return 'Reviewing';
  if (l.notBidding || l.noBid) return 'No bid';
  if (/^won$/i.test(s(l.stage)) || /^won$/i.test(s(l.status))) return 'Won';
  if (/^lost$/i.test(s(l.stage)) || /^(lost|dead|declined)$/i.test(s(l.status))) return 'Lost';
  return norm(l.bidStatus) || 'Reviewing';
}
/* a status a person picked: from now on it is stamped; before 12/28 only "back to Reviewing after it was submitted" can be told from the default */
function pickOf(l){
  var st = stored(l), at = ms(l.bidStatusAt);
  if (isFinite(at)) return { status: st, at: at, by: s(l.bidStatusBy), seen: Array.isArray(l.bidStatusSeen) ? l.bidStatusSeen : null };
  if (st === 'Reviewing' && norm(l.bidStatus) === 'Reviewing' && isFinite(ms(l.submittedAt))) return { status: st, at: ms(l.submittedAt), by: '', seen: null, old: true };
  return null;
}

/* ── a real estimate: a line or an amount. An empty row is nothing. */
function lineReal(x){ return !!x && (!!s(x.desc || x.name || x.item) || num(x.cost) > 0 || num(x.charge) > 0 || num(x.price) > 0 || num(x.uc) > 0 || num(x.rate) > 0); }
function lines(e){ return arr(e.lines).filter(lineReal).length + arr(e.mats).filter(lineReal).length + arr(e.labor).filter(lineReal).length; }
function total(e){
  var v = num(e.totalCharge) || num(e.total) || num(e.priceVal) || num(e.amount) || num(e.quoteTotal) || num(e.sellPrice);
  if (!v) { arr(e.mats).forEach(function(m){ v += num(m.qty) * num(m.uc); }); arr(e.labor).forEach(function(m){ v += num(m.hrs) * num(m.rate); }); }
  return Math.round(v * 100) / 100;
}
/* made by the computer and no person touched it since */
var AUTO_BY = /^(auto|automatic|system|server|robot|grayco (bot|auto)|crm)\b/i;
function autoOnly(e){
  var made = e.auto === true || e._auto === true || e.autoMade === true || e.autoTakeoff === true || !!(e.autoTakeoff && typeof e.autoTakeoff === 'object') || e.preliminary === true || /auto.?takeoff|auto.?model|preliminary|^auto\b/i.test(s(e.source)) || AUTO_BY.test(s(e.createdBy) || s(e.by)) || /^(est_pb_)?auto_/.test(s(e.id)) || /^auto_/.test(s(e.fromPlan));
  if (!made) return false;
  return ![e.editedBy, e.lastEditedBy, e.reviewedBy, e.touchedBy, e.updatedBy, e.acceptedBy].some(function(v){ return s(v) && !AUTO_BY.test(s(v)); });
}
function notOurs(e){ return e.isTemplate || e.template === true || low(e.status) === 'template' || e._isDraft || /^draft_/.test(s(e.id)) || e._promotedTo || e._supersededBy || s(e.signedReplacedBy) || e.deleted || e._deleted || e.archived || s(e.archivedAt) || e.void || /^(void|deleted|archived)/i.test(s(e.status)) || /adjuster|carrier/i.test(s(e.source)); }
function real(e){ return !!(e && s(e.id)) && !notOurs(e) && !autoOnly(e) && (lines(e) > 0 || total(e) > 0); }
/* when it left the CRM (the first time). A paper that was only brought in says "sent" but nothing was sent from here. */
function sends(e){
  var brought = /^(upload|email|upload-photo|gdocs?|google)/i.test(s(e.source)), c = [];
  arr(e.sentPdfs).forEach(function(p){ if (p) c.push(p.sentAt || p.at); });
  if (e.sentPdf) c.push(e.sentPdf.sentAt || e.sentPdf.at);
  c.push(e.portalPostedAt, e.sentAt, e.signedAt, e.acceptedAt); if (!brought) c.push(e.sentDate);
  c = c.map(ms).filter(isFinite).sort(function(a, b){ return a - b; });
  return c.filter(function(m, i){ return !i || m - c[i - 1] > 36e5 * 13; });   /* the day alone (sentDate) and the minute it went are one send */
}
function sentAt(e){ var c = sends(e); return c.length ? c[0] : NaN; }
function startedAt(e){ return first([e.createdAt, e.firstSavedAt, e.date, e.created, e.savedAt, e.updatedAt]); }

/* ── the project's name: without a bid number in front, in one spelling */
/* a school, a store, a unit or a year in front is part of the name, not the number of a bid */
var NOT_NO = /^(?:(?:ps|ms|is|hs|es|jhs|bldg|unit|site|lot|store|pkg|bp|area|zone|wing|group|ph|phase|fy|cr|sr|hwy|us)[-.]?\d|(?:19|20)\d\d$)/i;
var LEAD_NO = /^\s*(?:(?:bid|itb|ifb|rfp|rfq|rfb|sbc|project|proj|no|number)\b\.?\s*)*(?:#\s*)?([a-z]{0,6}[-.]?\d[\w.\/-]*?)(?:\s+[-–—:|]\s*|\s*[-–—:|]\s+|\)\s*|-(?=[a-z]{3}))(?=\S)/i;
function splitName(v){
  var t = s(v), no = '', m = LEAD_NO.exec(t);
  if (m && !NOT_NO.test(m[1]) && (m[1].match(/\d/g) || []).length >= 3 && t.length - m[0].length >= 4) { no = m[1]; t = t.slice(m[0].length); }
  var W = { st: 'street', bldg: 'building', ctr: 'center', centre: 'center', ph: 'phase', ii: '2', iii: '3', iv: '4', i: '1', one: '1', two: '2', three: '3', four: '4' };
  t = low(t).replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(function(w){ return W[w] || w; }).filter(function(w){ return w !== 'the'; }).join(' ');
  return { name: t, no: noKey(no), front: low(no).replace(/[^a-z0-9]+/g, '') };
}
function noKey(n){ n = low(n).replace(/[^a-z0-9]+/g, ''); return n.length >= 4 && /\d/.test(n) ? n : ''; }
/* a name everybody uses ("Roof repair") says nothing about which project it is */
var PLAIN = /^(new|old|roof|roofing|reroof|repair|repairs|replacement|replace|renovation|renovations|remodel|addition|additions|building|buildings|project|bid|office|store|school|church|house|home|interior|exterior|paint|painting|floor|flooring|tenant|finish|buildout|upgrade|upgrades|improvements?|maintenance|phase|street|and|of|for|at|to|a|an|\d{1,2})$/;
function plainName(n){ return !n || n.split(' ').every(function(w){ return PLAIN.test(w); }); }
function street(a){
  var t = low(a).split(',')[0].replace(/#\s*[\w-]+/g, ' ').replace(/\b(suite|ste|apt|unit|bldg|building|floor|fl|rm|room)\b.*$/, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/^\d+[a-z]?\s+\S+/.test(t)) return '';
  var A = { street: 'st', road: 'rd', avenue: 'ave', av: 'ave', drive: 'dr', lane: 'ln', boulevard: 'blvd', court: 'ct', place: 'pl', parkway: 'pkwy', highway: 'hwy', circle: 'cir', cove: 'cv', north: 'n', south: 's', east: 'e', west: 'w' };
  return t.split(' ').map(function(w){ return A[w] || w; }).join(' ');
}
function dueDay(l){ return /^\d{4}-\d{2}-\d{2}/.test(s(l.bidDue)) ? s(l.bidDue).slice(0, 10) : ''; }
function cityOf(l){ var c = low(l.city); if (!c) { var m = /,\s*([^,\d][^,]*?),\s*[a-z]{2}\b[^,]*$/i.exec(s(l.address)); if (m) c = low(m[1]); } return c.replace(/[^a-z ]+/g, '').trim(); }
/* two bids are one project: the same name, and the due day or the street agrees; anything that speaks against it keeps two rows */
function sameBid(a, b){
  var A = splitName(a.name || a.title), B = splitName(b.name || b.title); if (!A.name || A.name !== B.name) return false;
  if (arr(a.notSameAs).indexOf(b.id) > -1 || arr(b.notSameAs).indexOf(a.id) > -1) return false;
  var d1 = dueDay(a), d2 = dueDay(b); if (d1 && d2 && d1 !== d2) return false;
  var s1 = street(a.address), s2 = street(b.address); if (s1 && s2 && s1 !== s2) return false;
  var c1 = cityOf(a), c2 = cityOf(b); if (c1 && c2 && c1 !== c2) return false;
  if (s1 && s1 === s2) return true;
  /* two numbers of one kind (#1201 and #1202, 27-014 and 27-015) are two bids: two stores, two schools. Numbers of two kinds are one bid on two lists */
  var n1 = A.front || noKey(a.bidNumber), n2 = B.front || noKey(b.bidNumber), kind = function(n){ return n.replace(/\d/g, '9').replace(/[a-z]/g, 'a'); };
  if (n1 && n2 && n1 !== n2 && ((kind(n1) === kind(n2) && low(a.source || a.leadSource) === low(b.source || b.leadSource)) || (/^\d+$/.test(n1 + n2) && Math.abs(n1 - n2) < 100))) return false;
  return !!d1 && d1 === d2 && !plainName(A.name);
}

function deadLead(l){ return !l || !l.id || l.deleted || l._deleted || l.deletedAt || l.mergedInto || l.archived; }
function build(D){
  var leads = arr(D.leads), ests = arr(D.estimates), projs = arr(D.projects), byId = {}, gone = D.gone || function(){ return false; }, isBid = D.isBid || function(){ return true; };
  /* the leads, and the pairs that are one project */
  var names = {}, groupOf = {};
  leads.forEach(function(l){ if (deadLead(l)) return; byId[l.id] = l; var st = stored(l); if (st === 'Lost' || st === 'No bid' || !isBid(l)) return;
    var n = splitName(l.name || l.title).name; if (n) (names['=' + n] = names['=' + n] || []).push(l); });
  Object.keys(names).forEach(function(k){
    var left = names[k].slice(); if (left.length < 2) return;
    while (left.length) { var g = [left.shift()]; for (var i = 0; i < left.length;) { if (g.every(function(x){ return sameBid(x, left[i]); })) g.push(left.splice(i, 1)[0]); else i++; }
      if (g.length > 1) { var ids = g.map(function(x){ return x.id; }); ids.forEach(function(id){ groupOf[id] = ids; }); } }
  });
  /* a closed bid whose person closed "both" on the one row */
  leads.forEach(function(l){ arr(l && l.bidStatusFor).forEach(function(id){ if (byId[id] && id !== l.id && byId[l.id]) { var g = groupOf[id] || [id]; if (g.indexOf(l.id) < 0) g = g.concat([l.id]); g.forEach(function(x){ if (x !== l.id) groupOf[x] = g; }); groupOf[l.id] = g; } }); });
  /* the jobs made from a lead */
  var pidsOf = {}, jobOf = {}, leadOfPid = {}, estIds = {}, into = {};
  /* a copy that was merged into another lead: what belonged to it belongs to the one that is left */
  leads.forEach(function(l){ if (!l || !l.id) return; if (s(l.mergedInto)) into[l.id] = s(l.mergedInto); arr(l.mergedFrom).forEach(function(x){ x = s(x); if (x && !into[x] && byId[l.id]) into[x] = s(l.id); }); });
  var now1 = function(id){ id = s(id); for (var n = 0; n < 8 && id && !byId[id] && into[id]; n++) id = into[id]; return id; };
  var tie = function(lid, pid){ lid = now1(lid); if (!lid || !pid || !byId[lid]) return; (pidsOf[lid] = pidsOf[lid] || {})[pid] = 1; (leadOfPid[pid] = leadOfPid[pid] || {})[lid] = 1; };
  projs.forEach(function(p){ if (!p || !s(p.id) || p.deleted) return; jobOf[s(p.id)] = p; tie(s(p.leadId), s(p.id)); tie(s(p.fromLeadId), s(p.id)); });
  leads.forEach(function(l){ if (!l || !byId[now1(l.id)]) return; [l.pid, l.projectId, l.convertedTo, l.convertedProjectId, l.jobId].forEach(function(x){ x = s(x); if (x && x !== s(l.id)) tie(s(l.id), x); }); if (s(l.estimateId)) estIds[s(l.estimateId)] = now1(l.id); });
  /* a safe match: the same name AND the same street / bid number, one bid and one estimate that fit */
  var key = {}, put = function(k, id){ var g = (groupOf[id] || [id]).slice().sort()[0]; (key[k] = key[k] || {})[g] = id; };
  leads.forEach(function(l){ if (!l || !byId[l.id] || !isBid(l)) return; var n = splitName(l.name || l.title); if (!n.name) return; var st = street(l.address);
    if (st) put('a|' + n.name + '|' + st, l.id); [noKey(l.bidNumber), n.no].forEach(function(x){ if (x) put('n|' + n.name + '|' + x, l.id); }); });
  var mine = {}, loose = {};
  /* an estimate made long before this bid came in (an earlier job of the same name or on the same job) is not the work on this bid */
  var born = function(l){ var c = [l.createdAt, l.receivedAt, l.date].map(ms).filter(isFinite); return c.length ? Math.min.apply(null, c) - 45 * 864e5 : -Infinity; };
  var early = function(lid, e){ return !!byId[lid] && startedAt(e) < born(byId[lid]); };
  var give = function(lid, e, via){ if (via !== 'lead' && early(lid, e)) return; var a = mine[lid] = mine[lid] || []; if (!a.some(function(x){ return x.e.id === e.id; })) a.push({ e: e, via: via }); };
  ests.forEach(function(e){
    if (!real(e) || gone(e)) return;
    var own = [e.leadId, e.gdocLeadId, e.estinLeadId].map(now1).filter(Boolean), hit = 0;
    own.forEach(function(x){ if (byId[x]) { give(x, e, 'lead'); hit = 1; } });
    if (own.length) return;
    [e.pid, e.projectId, e.jobId].map(now1).filter(Boolean).forEach(function(p){ if (byId[p]) { give(p, e, 'lead'); hit = 1; } Object.keys(leadOfPid[p] || {}).forEach(function(lid){ give(lid, e, 'job'); hit = 1; }); });
    if (!hit && estIds[s(e.id)] && byId[estIds[s(e.id)]]) { give(estIds[s(e.id)], e, 'lead'); hit = 1; }
    if (hit) return;
    var n = splitName(e.name || e.title || e.jobName); if (!n.name) return;
    var st = street(e.address || e.jobAddr || e.projectAddress), ks = []; if (st) ks.push('a|' + n.name + '|' + st);
    [noKey(e.bidNumber), noKey(e.num), n.no].forEach(function(x){ if (x) ks.push('n|' + n.name + '|' + x); });
    var to = {}; ks.forEach(function(k){ var c = key[k]; if (c) Object.keys(c).forEach(function(g){ to[g] = c[g]; }); });
    var g = Object.keys(to); if (g.length === 1 && !early(to[g[0]], e)) (loose[g[0]] = loose[g[0]] || []).push({ e: e, lid: to[g[0]] });
  });
  Object.keys(loose).forEach(function(g){ if (loose[g].length === 1) give(loose[g][0].lid, loose[g][0].e, 'match'); });
  /* a plan or a takeoff a person made for it */
  var work = {}, addWork = function(t, pid){ pid = now1(pid); if (!pid) return; (byId[pid] ? [pid] : Object.keys(leadOfPid[pid] || {})).forEach(function(lid){ (work[lid] = work[lid] || []).push(t); }); };
  arr(D.plans).forEach(function(p){
    if (!p || p.archived || p.deleted || /^auto_/.test(s(p.id)) || AUTO_BY.test(s(p.by))) return;
    var n = arr(p.est && p.est.lines).length || num(p.lines), t = num(p.est && p.est.total) || num(p.total); if (!n && !t) return;
    addWork({ k: 'p:' + s(p.id) + ':' + n + ':' + Math.round(t), at: first([p.createdAt, p.at, p.updatedAt]), chg: first([p.updatedAt, p.at, p.createdAt]), why: 'plan priced' }, p.pid || (p.crmJob && p.crmJob.pid));
  });
  arr(D.takeoffs).forEach(function(t){ if (!t || !/^(draft|review|done|final)?$/.test(low(t.status)) || AUTO_BY.test(s(t.by) || s(t.createdBy)) || t.auto === true) return; addWork({ k: 't:' + s(t.id), at: first([t.createdAt, t.at, t.updatedAt]), why: 'takeoff started' }, t.pid); });

  /* everything that says we are working on it */
  function proof(l){
    var out = [];
    arr(mine[l.id]).forEach(function(x){ var e = x.e, at = startedAt(e);
      out.push({ k: 'e:' + s(e.id) + ':' + lines(e) + ':' + Math.round(total(e)), rank: 1, at: at, chg: ms(stamp(e)), why: 'estimate started', est: s(e.id) });
      sends(e).forEach(function(m){ out.push({ k: 's:' + s(e.id) + ':' + iso(m).slice(0, 16), rank: 2, at: m, why: 'estimate sent', est: s(e.id) }); }); });
    arr(l.ourEst).forEach(function(f){ if (f && (f.ref || f.name) && !f.removedAt) out.push({ k: 'f:' + s(f.id || f.ref), rank: 1, at: ms(f.at), why: /\.pdf$/i.test(s(f.name)) || /pdf/i.test(s(f.type)) ? 'estimate PDF added' : 'estimate file added', file: s(f.id || f.ref) }); });
    arr(work[l.id]).forEach(function(w){ out.push({ k: w.k, rank: 1, at: w.at, chg: w.chg, why: w.why }); });
    var h = arr(l.stageHistory), z = h[h.length - 1];   /* a person moved the lead there and it is still there */
    if (z && s(z.by) && !AUTO_BY.test(s(z.by)) && !s(z.why) && s(z.to) === s(l.stage)) { if (s(z.to) === 'Estimating') out.push({ k: 'h:' + s(z.at), rank: 1, at: ms(z.at), why: 'moved to Estimating' }); else if (s(z.to) === 'Estimate Sent') out.push({ k: 'h:' + s(z.at), rank: 2, at: ms(z.at), why: 'marked sent' }); }
    var s0 = [l.estimateSentAt, l.proposalSentAt]; Object.keys(pidsOf[l.id] || {}).forEach(function(p){ var j = jobOf[p]; if (j && Object.keys(leadOfPid[p]).every(function(x){ return x === l.id || (groupOf[l.id] || []).indexOf(x) > -1; })) [j.estimateSentAt, j.proposalSentAt].forEach(function(x){ if (ms(x) >= born(l)) s0.push(x); }); });
    s0 = s0.map(ms).filter(isFinite); if (s0.length) { var m = Math.min.apply(null, s0); out.push({ k: 'j:' + iso(m).slice(0, 16), rank: 2, at: m, why: 'estimate sent' }); }
    return out;
  }
  var memo = {};
  function members(l){ return (groupOf[l.id] || [l.id]).map(function(id){ return id === l.id ? l : byId[id]; }).filter(Boolean); }
  function of(l){
    if (!l || !l.id) return { status: stored(l), why: '', at: '', auto: false };
    var c = memo[l.id]; if (c && c.l === l) return c.r;
    var r = work1(l); memo[l.id] = { l: l, r: r }; return r;
  }
  function work1(l){
    var own = stored(l), G = members(l), closed = own;
    if (RANK[own] === undefined) return { status: own, why: '', at: own === 'Won' ? s(l.wonAt) : own === 'Lost' ? s(l.lostAt) : s(l.notBiddingAt), by: '', auto: false, seen: [] };
    G.forEach(function(x){ if (x === l) return; var st = stored(x); if (RANK[st] === undefined && (st === 'Won' || arr(x.bidStatusFor).indexOf(l.id) > -1)) closed = st; });
    if (RANK[closed] === undefined) return { status: closed, why: 'the same bid', at: '', by: '', auto: true, seen: [] };
    var P = [], pick = null, base = 'Reviewing', sub = NaN;
    G.forEach(function(x){ var st = stored(x); if (RANK[st] === undefined) return; P = P.concat(proof(x)); var p = pickOf(x); if (p && (!pick || p.at > pick.at)) pick = p; });
    G.forEach(function(x){ var st = stored(x); if (RANK[st] === undefined) return; if (RANK[st] > RANK[base]) base = st; if (st === 'Submitted' && isFinite(ms(x.submittedAt)) && !(ms(x.submittedAt) > sub)) sub = ms(x.submittedAt); });
    if (pick) base = pick.status;
    var fresh = pick ? P.filter(function(p){ return pick.seen ? pick.seen.indexOf(p.k) < 0 && !((isFinite(p.chg) ? p.chg : p.at) <= pick.at) /* it only arrived later on this computer: not new */ : isFinite(p.at) && p.at > pick.at; }) : P;
    var up = fresh.filter(function(p){ return p.rank > RANK[base]; }), seen = P.map(function(p){ return p.k; });
    if (up.length) {
      var top = Math.max.apply(null, up.map(function(p){ return p.rank; }));
      up = up.filter(function(p){ return p.rank === top; }).sort(function(a, b){ return (isFinite(a.at) ? a.at : 9e15) - (isFinite(b.at) ? b.at : 9e15); });
      return { status: STATUSES[top], why: up[0].why, at: iso(up[0].at), by: '', auto: true, est: up[0].est || '', seen: seen };
    }
    var sends = P.filter(function(p){ return p.rank === 2 && isFinite(p.at); }).map(function(p){ return p.at; });
    if (base === 'Submitted') { if (!isFinite(sub) && pick) sub = pick.at; if (sends.length) sub = isFinite(sub) ? Math.min(sub, Math.min.apply(null, sends)) : Math.min.apply(null, sends); return { status: base, why: 'submitted', at: iso(sub), by: pick ? pick.by : '', auto: false, seen: seen }; }
    var e1 = base === 'Estimating' ? P.filter(function(p){ return p.rank === 1; }).sort(function(a, b){ return (isFinite(a.at) ? a.at : 9e15) - (isFinite(b.at) ? b.at : 9e15); })[0] : null;
    return { status: base, why: e1 ? e1.why : pick && !pick.old ? 'set by ' + (pick.by ? pick.by.split(' ')[0] : 'hand') : '', at: e1 ? iso(e1.at) : pick && !pick.old ? iso(pick.at) : '', by: pick ? pick.by : '', auto: false, seen: seen };
  }
  /* the estimates and our own files on a bid, the newest first */
  function estimates(l, may){
    var out = [], have = {}, refs = {};
    members(l).forEach(function(x){ if (may && !may(x)) return; arr(mine[x.id]).forEach(function(m){ if (have[m.e.id]) return; have[m.e.id] = 1; if (s(m.e.sourceRef)) refs[s(m.e.sourceRef)] = 1; out.push({ kind: 'est', id: s(m.e.id), e: m.e, lead: x.id, via: m.via, name: s(m.e.name) || 'Estimate', num: s(m.e.num), total: total(m.e), lines: lines(m.e), at: made(m.e), st: stamp(m.e), sent: iso(sentAt(m.e)) }); });
      arr(x.ourEst).forEach(function(f){ if (!f || !s(f.ref) || have[s(f.id || f.ref)]) return; have[s(f.id || f.ref)] = 1; out.push({ kind: 'file', id: s(f.id || f.ref), f: f, lead: x.id, name: s(f.name) || 'Estimate', total: num(f.amount), at: s(f.at), old: !!s(f.removedAt) }); }); });
    out.forEach(function(x){ if (x.kind === 'file' && refs[s(x.f.ref)]) { x.old = true; x.read = true; } });
    return out.sort(function(a, b){ return (a.old ? 1 : 0) - (b.old ? 1 : 0) || (a.at < b.at ? 1 : a.at > b.at ? -1 : s(a.st) < s(b.st) ? 1 : -1); });
  }
  /* another open bid with this very name that is NOT the same project: the row has to say which is which */
  function twin(l){ var n = names['=' + splitName(l.name || l.title).name], g = groupOf[l.id] || [l.id]; return !!n && n.some(function(x){ return g.indexOf(x.id) < 0; }); }
  return { of: of, twin: twin, estimates: estimates, group: function(l){ return l ? members(l) : []; } };
}
var API = { build: build, stored: stored, norm: norm, real: real, lines: lines, total: total, sentAt: sentAt, sameBid: sameBid, splitName: splitName, street: street, STATUSES: STATUSES };
if (typeof module === 'object' && module && module.exports) module.exports = API;
if (typeof window !== 'undefined' && root === window) root._gcEstRowCore = API;
})(typeof window !== 'undefined' ? window : this);
