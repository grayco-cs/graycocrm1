/* leadflow.js — owner 12/28 (the Leads page):
     "These are already projects. They shouldn't be on this lead page anymore if they are made projects" (LEADISJOB)
     "projects are made as soon as we have appointment, estimate is sent or it's made in system" (LEADISJOB)
     "Have to find a way for the PM or whoever calls to follow up with good lead or bad lead so we can qualify it" (GOODBAD)
     "it said he is estimator here but I can't see where or how to take him off" (ESTOFF)
   One file of rules (GCLeadFlowCore, no page needed: the tests ask it directly) and one part that works on the page (window._gcLeadFlow).
   Nothing here writes to a customer. Every save goes through the Leads page's own save (_gcLeadsHub.patchLead). No timer calls the cloud. */
(function(root, make){
  var C = make();
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root._gcLeadFlowCore = C;
})(typeof window !== 'undefined' ? window : globalThis, function(){
'use strict';
var DAY = 86400000, H = 3600000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function tms(v){ if (typeof v === 'number') return v; v = s(v); if (!v) return NaN; var t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T12:00:00Z' : v); return isFinite(t) ? t : NaN; }
var AUTO = /^(auto\b|lead inbox|grayco\b|crm\b|system|leadkeep|server|website)/i;
function person(by){ return !!s(by) && !AUTO.test(s(by)); }

/* ══ 1. THE ESTIMATOR ON A LEAD ═══════════════════════════════════════════════════════════════════════════
   l.estOff = { '<name, small letters>': { name, off: true | false, at, by } } — off: true = a person took them off this lead (their
   estimate stays, its maker no longer counts as the lead's estimator); off: false = a person put them on by hand.
   env = { onlyEst(name) → the role is Estimator only, commercial(lead) } */
function offRec(l, name){ return obj(obj(l && l.estOff)[low(name)]); }
/* somebody else gave it to them again after they were taken off (any assign button) */
function givenAgain(l, name, r){ return low(l.estimator) === low(name) && tms(l.assignedAt) > tms(r.at) + 1000 && person(l.assignedBy) && low(l.assignedBy) !== low(name) && !/^(started|made|.{0,3}picked)/i.test(s(l.estAssignedVia)) && (!s(l.pm) || low(l.assignedTo) === low(name)); }
function isOff(l, name){ var r = offRec(l, name); return r.off === true && !givenAgain(l, name, r); }
function byHand(l, name){
  var n = low(name); if (!l || !n) return false;
  if (offRec(l, name).off === false) return true;
  if (low(l.estimator) !== n) return false;
  if (l.estimatorOverride === true || l.assignedByAdmin === true) return true;
  if (/^(given by|the office|accepted)/i.test(s(l.estAssignedVia))) return true;
  if (s(l.estAssignedVia)) return false;                       /* started the estimate / made the estimate / picked it up: by itself */
  if (!person(l.assignedBy) || low(l.assignedBy) === n) return false;
  return !s(l.pm) || low(l.assignedTo) === n;
}
/* may this person show (or be set) as the lead's estimator? */
function estOk(l, name, env){
  if (!s(name)) return false; if (!l) return true;
  if (isOff(l, name)) return false;
  env = env || {};
  if (env.onlyEst && env.onlyEst(name) && !(env.commercial && env.commercial(l)) && !byHand(l, name)) return false;
  return true;
}
function est(l, env){ return l && estOk(l, l.estimator, env) ? s(l.estimator) : ''; }
/* the last "assigned" stamp on a lead with a PM is only an estimator taken off or picked: nobody approved the lead by that */
function estOnly(l){ var o = obj(l && l.estOff), a = s(l && l.assignedAt); return !!a && !!s(l.pm) && Object.keys(o).some(function(k){ return s(obj(o[k]).at) === a; }); }
function line(x, text, by, at){ x.activity = arr(x.activity).concat([{ type: 'assign', text: s(text).slice(0, 500), at: at, by: s(by) }]).slice(-200); }
function setFe(x, k, v, at, by){ x._fe = Object.assign({}, obj(x._fe)); x._fe[k] = { v: v, at: at, by: s(by) }; }
/* take a person off (on the copy being saved) */
function takeOff(x, name, by, at){
  var n = low(name), o = Object.assign({}, obj(x.estOff)); o[n] = { name: s(name), off: true, at: at, by: s(by) }; x.estOff = o; setFe(x, 'estOff', o, at, by);
  if (low(x.estimator) === n) { x.estimator = ''; x.estimatorEmail = ''; setFe(x, 'estimator', '', at, by); setFe(x, 'estimatorEmail', '', at, by); x.estAssignedVia = ''; delete x.estimatorOverride; }
  if (low(x.assignedTo) === n && low(x.pm) !== n) { x.assignedTo = s(x.pm); x.assignedToEmail = s(x.pm) ? low(x.pmEmail) : ''; x.assignedToAt = s(x.pm) ? at : ''; if (!s(x.pm)) x.assignManual = false; }
  x.assignedAt = at; x.assignedBy = s(by);
  if (arr(x.estInvites).length) x.estInvites = x.estInvites.map(function(i){ return i && i.state === 'open' && low(i.name) === n ? Object.assign({}, i, { state: 'closed', doneAt: at }) : i; });
  if (x.estGive && low(x.estGive.name) === n) delete x.estGive;
  line(x, '📐 ' + s(name) + ' is not estimating this lead any more (taken off by ' + s(by) + ')', by, at);
  return x;
}
/* put a person on by hand (on the copy being saved); was = who showed before */
function putOn(x, u, by, at, was){
  var o = Object.assign({}, obj(x.estOff)); if (s(was) && low(was) !== low(u.name)) o[low(was)] = { name: s(was), off: true, at: at, by: s(by) };
  o[low(u.name)] = { name: s(u.name), off: false, at: at, by: s(by) }; x.estOff = o; setFe(x, 'estOff', o, at, by);
  return x;
}
/* a copy of the lead that came back from an older computer with the taken-off name in it: blank it again → true when it changed */
function clean(x){
  if (!x || !s(x.estimator) || !isOff(x, x.estimator)) return false;
  x.estimator = ''; x.estimatorEmail = ''; return true;
}
/* two copies of the marks: the newest one per person wins */
function mergeOff(a, b){ var o = Object.assign({}, obj(a)); Object.keys(obj(b)).forEach(function(k){ var y = obj(b[k]), z = obj(o[k]); if (!s(z.at) || tms(y.at) > tms(z.at)) o[k] = y; }); return o; }
function offAt(v){ var t = ''; Object.keys(obj(v)).forEach(function(k){ var a = s(obj(v[k]).at); if (a > t) t = a; }); return t; }

/* ══ 2. IS THIS LEAD A PROJECT ALREADY? ═══════════════════════════════════════════════════════════════════════
   Yes when a live job is linked to it (either way), or when exactly ONE live job is clearly the same one and nobody linked it: the same
   street address, and the same phone / e-mail or the same customer name, made on or after the lead's day (3 days of slack). Unsure = no:
   the lead stays on the page. A deleted or archived job does not count, so its lead comes back. */
var SUFX = { street: 'st', st: 'st', avenue: 'ave', ave: 'ave', av: 'ave', road: 'rd', rd: 'rd', drive: 'dr', dr: 'dr', lane: 'ln', ln: 'ln', court: 'ct', ct: 'ct', cove: 'cv', cv: 'cv', circle: 'cir', cir: 'cir', boulevard: 'blvd', blvd: 'blvd', parkway: 'pkwy', pkwy: 'pkwy', place: 'pl', pl: 'pl', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', highway: 'hwy', hwy: 'hwy', way: 'way', loop: 'loop', square: 'sq', sq: 'sq', pike: 'pike', run: 'run', point: 'pt', pt: 'pt' };
var DIRS = { n: 1, s: 1, e: 1, w: 1, north: 1, south: 1, east: 1, west: 1, ne: 1, nw: 1, se: 1, sw: 1, northeast: 1, northwest: 1, southeast: 1, southwest: 1 };
var AK = {}, AKN = 0;
function addrOf(a){   /* '449 E. Lawnwood Drive, Memphis, TN 38117' → { k: '449 lawnwood', suf: 'dr', zip: '38117' } */
  a = low(a && typeof a === 'object' ? [a.street || a.address || a.line1, a.city, a.state, a.zip].filter(Boolean).join(', ') : a); if (!a) return null;
  if (a in AK) return AK[a]; if (++AKN > 8000) { AK = {}; AKN = 0; }
  var z = /\b(\d{5})(?:-\d{4})?\s*(?:,?\s*(?:usa|united states))?$/.exec(a), w = a.split(',')[0].replace(/\b(apt|apartment|unit|suite|ste|bldg|building|lot|#)\s*[\w-]*.*$/, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
  if (!/^\d+[a-z]?$/.test(w[0] || '') || w.length < 2) return (AK[a] = null);
  var num = w.shift(), suf = '', i; w = w.filter(function(x){ return !/^\d{5}$/.test(x); });
  while (w.length > 1 && DIRS[w[0]]) w.shift();
  for (i = w.length - 1; i > 0; i--) if (SUFX[w[i]]) { suf = SUFX[w[i]]; w = w.slice(0, i); break; }
  return (AK[a] = w.length ? { k: num + ' ' + w.join(' '), suf: suf, zip: z ? z[1] : '' } : null);
}
function sameStreet(a, b){ return !!a && !!b && a.k === b.k && (!a.suf || !b.suf || a.suf === b.suf) && (!a.zip || !b.zip || a.zip === b.zip); }
function ph10(v){ var d = s(v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1'); return d.length === 10 && !/^(\d)\1{9}$/.test(d) ? d : ''; }
function marks(r){ var c = obj(r.contact), ex = obj(r.leadExtra), o = {}; [r.phone, r.clientPhone, r.customerPhone, r.contactPhone, r.cell, r.mobile, c.phone, ex.phone, ex.smsFrom, r.smsFrom].forEach(function(v){ var d = ph10(v); if (d) o[d] = 1; });
  [r.email, r.clientEmail, r.customerEmail, r.contactEmail, c.email, ex.email].forEach(function(v){ v = low(v); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && !/@grayco/.test(v)) o[v] = 1; }); return o; }
var NONAME = /^(customer|homeowner|owner|client|unknown|new (caller|lead)|google|website|lead|caller|sample|n\/?a|none|test|gray ?co)\b/;
function names(r){ var c = r.contact; return [r.contactName, typeof c === 'string' ? c : obj(c).name, r.client, r.customer, r.customerName, r.owner, r.gc, r.company, obj(r.leadExtra).contactName].map(function(v){ return typeof v === 'string' ? low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() : ''; }).filter(function(v){ return v.length > 3 && !NONAME.test(v) && !ph10(v); }); }
function liveJob(p){ return !!p && !!s(p.id) && p.deleted !== true && p._deleted !== true && p.archived !== true && !s(p.mergedInto) && !/archiv|deleted/i.test(s(p.status)); }
function liveLead(l){ return !!l && !l.deleted && !l._deleted && !l.archived && !s(l.mergedInto); }
function leadDay(l){ var ex = obj(l && l.leadExtra), f = [l.createdAt, l.receivedAt, l.inboxAt, l.created, l.dateAdded, ex.receivedAt, l.date]; for (var i = 0; i < f.length; i++) { var x = tms(f[i]); if (isFinite(x)) return x; } return NaN; }
function jobDay(p){ var f = [p.createdAt, p.created, p.dateAdded, p.addedAt]; for (var i = 0; i < f.length; i++) { var x = tms(f[i]); if (isFinite(x)) return x; } return NaN; }
function pidsOf(l){ return [l.pid, l.projectId, l.convertedTo, l.jobId, l.convertedJobId].map(s).filter(Boolean); }
function jobIndex(projects, leads){
  var I = { byId: {}, byLead: {}, byStreet: {}, taken: {}, n: 0 }, L = {};
  arr(leads).forEach(function(l){ if (liveLead(l) && s(l.id)) { L[s(l.id)] = 1; pidsOf(l).forEach(function(p){ (I.taken[p] = I.taken[p] || {})[s(l.id)] = 1; }); } });
  arr(projects).forEach(function(p){
    if (!p || !s(p.id)) return; I.n++; I.byId[s(p.id)] = p; if (!liveJob(p)) return;
    [p.leadId, p.fromLeadId].map(s).filter(Boolean).forEach(function(x){ (I.byLead[x] = I.byLead[x] || []).push(p); if (L[x]) (I.taken[s(p.id)] = I.taken[s(p.id)] || {})[x] = 1; });
    var a = addrOf(p.address || p.siteAddress || p.jobAddress); if (a) (I.byStreet[a.k] = I.byStreet[a.k] || []).push(p);
  });
  return I;
}
var SLACK = 3 * DAY;
/* env.gone(pid) → the job was deleted; env.seesAll → this person's list holds every job; env.bid(lead) → a commercial bid */
function projectOf(l, I, env){
  if (!l || !I) return null; env = env || {}; var id = s(l.id), i, p, L;
  L = pidsOf(l); for (i = 0; i < L.length; i++) { p = I.byId[L[i]]; if (p ? liveJob(p) : (!I.n || (!env.seesAll && !(env.gone && env.gone(L[i]))))) return onBid(l, p || { id: L[i] }, 'linked', env); }
  L = I.byLead[id] || []; if (L.length) return onBid(l, L[0], 'linked', env);
  if (env.bid && env.bid(l)) return null;   /* a bid only by its own link: several GCs send the same address */
  var a = addrOf(l.address), day = leadDay(l); if (!a || !isFinite(day)) return null;
  var M = marks(l), N = names(l), hit = (I.byStreet[a.k] || []).filter(function(q){
    if (!sameStreet(a, addrOf(q.address || q.siteAddress || q.jobAddress))) return false;
    var t = I.taken[s(q.id)]; if (t && Object.keys(t).some(function(x){ return x !== id; })) return false;   /* that job is another lead's */
    var d = jobDay(q); if (!isFinite(d) || d < day - SLACK) return false;
    var m = marks(q); if (Object.keys(M).some(function(k){ return m[k]; })) return true;
    var n = names(q); return N.some(function(x){ return n.indexOf(x) >= 0; });
  });
  return hit.length === 1 ? { pid: s(hit[0].id), how: 'match', job: hit[0] } : null;
}
/* a commercial bid is priced and posted from the Leads page: it stays there until the bid was sent (or the job is past Bidding / Estimating) */
function onBid(l, p, how, env){
  if (env.bid && env.bid(l)) { var st = low(p && p.status), sent = /proposal|estimate sent|submitted|negotiat|won/i.test(s(l.stage) + ' ' + s(l.bidStatus)); if (!sent && (!st || /^(bidding|estimating|lead)$/.test(st))) return null; }
  return { pid: s(p.id), how: how, job: p };
}

/* ══ 3. WHAT MAKES A CUSTOMER LEAD A PROJECT ════════════════════════════════════════════════════════════════
   An appointment / site visit with a date, or an estimate made or sent for it. → { how: 'appointment' | 'estimate', at (ms) } | null */
var APPT = /appoint|estimate|visit|inspect|walk|measure|meeting/i;
function reasonOf(l, sched, ests){
  if (!l) return null; var id = s(l.id), out = null, put = function(how, at){ at = isFinite(at) ? at : 0; if (!out || at > out.at) out = { how: how, at: at }; };
  if (/^\d{4}-\d{2}-\d{2}/.test(s(l.apptDate))) put('appointment', tms(l.apptSetAt));
  arr(sched).forEach(function(x){ if (x && s(x.leadId) === id && !x.deleted && !x.cancelled && !/cancel/i.test(s(x.status)) && /^\d{4}-\d{2}-\d{2}/.test(s(x.date)) && (x.appointment === true || APPT.test([x.type, x.apptKind, x.title].map(s).join(' ')))) put('appointment', tms(x.addedAt || x.createdAt || x.created)); });
  arr(ests).forEach(function(e){ if (!e || s(e.leadId) !== id || e.deleted || e._deleted || e.archived || e.isTemplate || e.auto === true || /^(auto|ai|robot)/i.test(s(e.source)) || /void|cancel/i.test(s(e.status)) || !person(e.by || e.createdBy || e._draftBy || e.estimator || e.author)) return;
    var a = tms(e.createdAt || e.created || e.savedAt || e._draftSavedAt || e.updatedAt), b = tms(e.sentAt || e._sentAt || e.sentDate); put('estimate', isFinite(b) && !(b < a) ? b : a); });
  if (/^(proposal sent|estimate sent)$/i.test(s(l.stage))) put('estimate', tms(l.stageChangedAt));
  return out;
}
function hasContact(l){ return Object.keys(marks(l)).length > 0; }

/* ══ 4. GOOD OR BAD ═══════════════════════════════════════════════════════════════════════════════════════════
   One record per lead, whoever answered and wherever (the page, a text reply, a Google card). '' = nobody answered yet. */
function chkOf(l){ return low(l.lsaCheck || obj(l.leadExtra).lsaCheck); }
function answerOf(l){
  if (!l) return ''; var c = chkOf(l), g = obj(l.lwGood), m = obj(l.lwMade), a = obj(l.lwAns);
  if (c === 'bad' || c === 'pm_bad' || (s(obj(l.lwNot).at) && l.archived)) return 'bad';
  if (c === 'good' || c === 'pm_good') return 'good';
  if (a.v === 'good') return 'good';
  if (s(g.at) && s(g.how) !== 'assigned') return 'good';
  if (s(m.at) && s(m.was) !== 'sent to PM' && s(m.at) !== s(obj(l.sentToPm).at)) return 'good';
  if (/^(won|negotiating|proposal sent|estimate sent)$/i.test(s(l.stage)) || s(l.apptDate)) return 'good';
  return '';
}
function answerBy(l){ var a = obj(l && l.lwAns), g = obj(l && l.lwGood), n = obj(l && l.lwNot); return a.at ? a : n.at ? { v: 'bad', by: n.by, at: n.at, why: n.why } : g.at && s(g.how) !== 'assigned' ? { v: 'good', by: g.by, at: g.at } : { v: answerOf(l), by: s(l && l.lsaDecidedBy), at: s(l && l.lsaDecidedAt) }; }
function tries(l){ return Math.max(0, +(l && l.noAnswerCount) || 0); }
/* since when somebody has it (else since it came in) */
function hasSince(l){ var a = [l.assignedAt, l.autoAssignedAt, obj(l.sentToPm).at].map(tms).filter(isFinite), b = leadDay(l); return a.length ? Math.min.apply(null, a) : b; }
function ct(ms){ var o = {}; try { new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = +p.value; }); } catch (e) { var d = new Date(ms - 6 * H); o = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() }; } return o; }
/* 9 AM Memphis time on the next working day after ms */
function nextMorning(ms){ var c = ct(ms), d = new Date(Date.UTC(c.year, c.month - 1, c.day)), g; do { d = new Date(d.getTime() + DAY); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6); g = d.getTime() + 15 * H; return g + (9 - ct(g).hour) * H; }
function asks(l, now, o){   /* on the person's To-Do now? o.since = this version's first day here */
  if (!l || answerOf(l)) return false; o = o || {}; var b = leadDay(l), h = hasSince(l), n = tms(l.noAnswerAt);
  if (!isFinite(h) || (isFinite(b) && b < (o.since || 0) && now - b > 14 * DAY)) return false;
  return now >= nextMorning(isFinite(n) && n > h ? n : h);
}
/* what an answer writes on the lead (on the copy being saved) */
function setGood(x, who, at){ x.lwAns = { v: 'good', by: s(who.name), byEmail: low(who.email), at: at }; setFe(x, 'lwAns', x.lwAns, at, who.name); if (/^bad lead\b/i.test(s(x.lostReason))) { x.lostReason = ''; setFe(x, 'lostReason', '', at, who.name); } act(x, 'note', '👍 Good lead (' + s(who.name) + ')', at, who.name); }
function setNo(x, who, at){ x.noAnswerAt = at; x.noAnswerCount = tries(x) + 1; x.lastAttemptAt = at; x.lastCallAt = at; x.lastCallOutcome = 'noanswer'; x.lwTry = { by: s(who.name), at: at, n: x.noAnswerCount }; act(x, 'call', '📵 Called, no answer (try ' + x.noAnswerCount + ')', at, who.name); }
function act(x, type, text, at, by){ x.activity = arr(x.activity).concat([{ id: 'LF_' + type + '_' + at, type: type, text: s(text).slice(0, 500), at: at, by: s(by) }]).slice(-200); }

return { s: s, low: low, arr: arr, obj: obj, tms: tms, person: person, DAY: DAY, H: H,
  isOff: isOff, byHand: byHand, estOk: estOk, est: est, takeOff: takeOff, putOn: putOn, clean: clean, mergeOff: mergeOff, offAt: offAt, estOnly: estOnly, line: line, setFe: setFe,
  addrOf: addrOf, sameStreet: sameStreet, marks: marks, names: names, liveJob: liveJob, liveLead: liveLead, jobIndex: jobIndex, projectOf: projectOf, leadDay: leadDay,
  reasonOf: reasonOf, hasContact: hasContact, answerOf: answerOf, answerBy: answerBy, tries: tries, hasSince: hasSince, nextMorning: nextMorning, asks: asks, setGood: setGood, setNo: setNo, act: act };
});

/* ══ ON THE PAGE ═══════════════════════════════════════════════════════════════════════════════════════════ */
(function(W){
'use strict';
if (typeof document === 'undefined' || !W || W._gcLeadFlow) return;
var D = W.document, C = W._gcLeadFlowCore, s = C.s, low = C.low, arr = C.arr, obj = C.obj;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC LEADFLOW]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function leads(){ return arr(crm().leads); }
function projects(){ return arr(crm().projects); }
function lead(id){ id = s(id); var L = leads(); for (var i = 0; i < L.length; i++) if (L[i] && s(L[i].id) === id) return L[i]; return null; }
function hub(){ return W._gcLeadsHub || {}; }
/* ── who is here (by role) ── */
function email(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = email(); return arr(crm().users).filter(function(u){ return u && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { var g = JSON.parse(localStorage.getItem('grayco_user') || '{}'); if (s(g.name)) return s(g.name); } catch (e) {} return email(); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ var u = meU() || {}, r = ''; try { r = s(typeof W._gcRoleOf === 'function' ? W._gcRoleOf(u) : ''); } catch (e) {} return low(r || u.role) + ' ' + low(u.role) + ' ' + low(u.profile); }
function isOffice(){ return isAdmin() || /\boffice\b/.test(role()); }
function isMkt(){ return /marketing/.test(role()); }
function holder(l){ return s(l && l.pm) || s(l && l.apm) || C.est(l, ENV) || (W._gcLeadAsg ? s(W._gcLeadAsg.who(l)) : ''); }
function mineL(l){ var n = low(myName()), e = email(); return !!l && ((!!n && (low(l.pm) === n || low(l.apm) === n)) || (!!e && (low(l.pmEmail) === e || low(l.apmEmail) === e))); }
function toast(msg){ var o = D.getElementById('gc-lf-toast'); if (o) o.remove(); var t = D.createElement('div'); t.id = 'gc-lf-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1');
  t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;margin:0 auto;max-width:520px;width:fit-content;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px Arial,sans-serif;z-index:2147483600;text-align:center;display:flex;gap:12px;align-items:center';
  t.innerHTML = '<span>' + esc(msg) + '</span>'; D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 6000); return t; }
function save(id, f){ var H0 = hub(); if (typeof H0.patchLead !== 'function') return Promise.resolve(false); return Promise.resolve(H0.patchLead(s(id), f)).then(function(ok){ return ok !== false && ok != null; }, function(e){ warn(e); return false; }); }
function redraw(){ try { if (hub().redraw) hub().redraw(); } catch (e) {} }
function reopen(id){ try { if (hub().ui && s(hub().ui().open) === s(id)) hub().open(id); } catch (e) {} }

/* ── the role rule ── */
var OE = { ref: null, m: {} };
function onlyEst(n){ var U = crm().users; if (U !== OE.ref) OE = { ref: U, m: {} }; var k = low(n); if (!k) return false; if (!(k in OE.m)) { var v = false; try { v = !!(W._gcEstPick && W._gcEstPick.onlyEst(s(n))); } catch (e) {} OE.m[k] = v; } return OE.m[k]; }
function commercial(l){ try { return !!(W._gcEstPick && W._gcEstPick.commercial(l)); } catch (e) { return true; } }
var ENV = { onlyEst: onlyEst, commercial: commercial };

/* ── who is estimating: a lead's, or a job's (through its lead) ── */
function leadOfCtx(c){
  c = c || {}; if (s(c.leadId)) return lead(c.leadId);
  if (s(c.pid)) { var p = projects().filter(function(x){ return x && s(x.id) === s(c.pid); })[0]; if (p && s(p.leadId || p.fromLeadId)) return lead(p.leadId || p.fromLeadId); return leads().filter(function(l){ return l && s(l.pid) === s(c.pid); })[0] || null; }
  if (s(c.estId)) { var e = arr(crm().estimates).filter(function(x){ return x && s(x.id) === s(c.estId); })[0]; return e && s(e.leadId) ? lead(e.leadId) : null; }
  return null;
}
function estFor(c, f){
  var n = s(f(c)), l = leadOfCtx(c); if (!l) return n;
  if (n && C.estOk(l, n, ENV)) return n;
  return C.est(l, ENV);
}
/* may this person be set by the CRM itself (not by hand)? → used where an estimate is started, saved or turned into a job */
function mayAuto(l, name){ if (!s(name)) return false; if (!l) return true; return C.estOk(l, name, ENV); }
/* the estimate's author as the estimator of the job made from it (a job with no lead: as before) */
function jobAuthor(leadId, name){ var l = s(leadId) ? lead(leadId) : null; return l ? autoName(l, name) : s(name); }
function autoName(l, name){ return mayAuto(l, name) ? s(name) : ''; }
/* a lead that is being made or read in: the item's estimator may go on it? */
function mayImport(l, it){ var n = s(it && it.estimator), r = obj(obj(l && l.estOff)[low(n)]); if (r.off === true) return C.tms(it.assignedAt) > C.tms(r.at) && it.assignManual === true; return !(onlyEst(n) && it.assignManual !== true && !commercial(l) && !commercial(it)); }

/* ── "Estimator: <name> ✕ Change" on the lead page ── */
function shownEst(l){ if (!l) return ''; var n = ''; try { n = s(W._gcEstimatorFor && W._gcEstimatorFor({ leadId: l.id })); } catch (e) {} return n || C.est(l, ENV); }
function mayEst(l){ return !!l && !l.deleted && (isOffice() || mineL(l)); }
var PICKID = '';
function estPeople(l){ var L = []; try { L = arr(crm().users).filter(function(u){ return u && u.active !== false && s(u.name) && (W._gcPickRoles ? W._gcPickRoles.canEstimate(u) : /estimat|project manager|\bpm\b/i.test(s(u.role))); }); } catch (e) {}
  if (!isAdmin() && !commercial(l)) L = L.filter(function(u){ return !onlyEst(u.name); });
  return L.sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }); }
function estLine(l){
  if (!l) return ''; var n = shownEst(l), can = mayEst(l), id = esc(l.id), B = 'min-height:36px;border-radius:9px;border:1px solid #cfc8ea;background:#fff;color:#241968;font:700 13px Arial;padding:4px 10px;cursor:pointer;margin-left:6px;';
  var offN = ''; Object.keys(obj(l.estOff)).forEach(function(k){ var r = obj(l.estOff[k]); if (r.off === true) offN = s(r.name); });
  if (!n && !(can && (offN || commercial(l)))) return '';
  var h = n ? '<b data-lf-est>' + esc(n) + '</b>' : '<span data-lf-noest style="color:#5b5675">nobody' + (offN ? ' (' + esc(offN) + ' was taken off)' : ' yet') + '</span>';
  if (!can) return h;
  if (PICKID === s(l.id)) return h + '<span style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><select data-lf-who aria-label="Estimator" style="min-height:40px;border-radius:9px;border:1px solid #cfc8ea;font:14px Arial;padding:4px 8px;flex:1 1 160px;background:#fff"><option value="">Pick a person</option>' + estPeople(l).filter(function(u){ return low(u.name) !== low(n); }).map(function(u){ return '<option value="' + esc(u.email || u.name) + '">' + esc(u.name) + '</option>'; }).join('') + '</select><button type="button" data-lf-estno="' + id + '" style="' + B + 'margin-left:0">Cancel</button></span>';
  return h + (n ? '<button type="button" data-lf-estoff="' + id + '" title="Take ' + esc(n) + ' off this lead" aria-label="Take ' + esc(n) + ' off this lead" style="' + B + 'color:#b91c1c;border-color:#fecaca">✕ Take off</button>' : '') + '<button type="button" data-lf-estchg="' + id + '" style="' + B + '">' + (n ? 'Change' : 'Pick one') + '</button>';
}
/* the job made from this lead: the same person is not its estimator either */
function jobEst(l, was, now){
  if (typeof W._gcxPatchJob !== 'function') return;
  projects().forEach(function(p){ if (!p || p.deleted || low(p.estimator) !== low(was) || !(s(p.leadId || p.fromLeadId) === s(l.id) || (s(l.pid) && s(p.id) === s(l.pid)))) return;
    try { W._gcxPatchJob(s(p.id), { estimator: s(now) }, 'estimator changed on the lead'); } catch (e) { warn(e); } });
}
function inboxEst(l, u){ try { if (s(l.inboxId) && isAdmin() && W._gcLeadInbox && W._gcLeadInbox.act) W._gcLeadInbox.act({ id: l.inboxId, op: 'assigned', pm: u ? s(u.name) : '', leadId: l.id, as: 'estimator', email: u ? low(u.email) : '' }); } catch (e) { warn(e); } }
function takeOffEst(id){
  var l = lead(id), n = shownEst(l), me = myName(), at = nowIso(); if (!l || !n || !mayEst(l)) return Promise.resolve(false);
  var had = low(l.estimator) === low(n);
  return save(id, function(x){ C.takeOff(x, n, me, at); }).then(function(ok){
    if (!ok) { toast('Not saved yet. Please try again.'); return false; }
    jobEst(l, n, ''); if (had) inboxEst(l, null); toast(n + ' is off this lead. The estimate stays.'); redraw(); reopen(id); return true; });
}
function putOnEst(id, v){
  var l = lead(id), u = arr(crm().users).filter(function(x){ return x && (low(x.email) === low(v) || low(x.name) === low(v)); })[0], me = myName(), at = nowIso(); if (!l || !u || !mayEst(l)) return Promise.resolve(false);
  var was = shownEst(l);
  return save(id, function(x){ C.putOn(x, u, me, at, was); x.estimator = s(u.name); x.estimatorEmail = low(u.email); C.setFe(x, 'estimator', s(u.name), at, me); C.setFe(x, 'estimatorEmail', low(u.email), at, me);
    x.estimatorOverride = true; x.estAssignedVia = 'given by ' + me; x.assignedAt = at; x.assignedBy = me; if (!s(x.pm)) { x.assignedTo = s(u.name); x.assignedToEmail = low(u.email); x.assignedToAt = at; x.assignManual = true; }
    C.line(x, '📐 Estimator: ' + s(u.name) + (was ? ' instead of ' + was : '') + ' (picked by ' + me + ')', me, at); }).then(function(ok){
    PICKID = ''; if (!ok) { toast('Not saved yet. Please try again.'); return false; }
    if (was) jobEst(l, was, s(u.name)); inboxEst(l, u); toast(s(u.name) + ' is the estimator on this lead.'); redraw(); reopen(id); return true; });
}
function tidy(){ try { if (W._gcLeadPage) W._gcLeadPage.tidy(); } catch (e) {} }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-lf-estoff],[data-lf-estchg],[data-lf-estno]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  if (b.hasAttribute('data-lf-estoff')) { b.disabled = true; takeOffEst(b.getAttribute('data-lf-estoff')); return; }
  PICKID = b.hasAttribute('data-lf-estchg') ? s(b.getAttribute('data-lf-estchg')) : ''; tidy();
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-lf-who') || !s(t.value)) return;
  ev.stopPropagation(); putOnEst(PICKID, t.value);
}, true);

/* ══ LEADISJOB on the page ══ */
function tombP(id){ try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('projects', id)); } catch (e) { return false; } }
function isBid(l){ var C2 = W._gcLeadWatchCore; try { if (C2 && C2.isCustomer(l) && !(typeof W._gcIsBidLead === 'function' && W._gcIsBidLead(l))) return false; } catch (e) {} try { return (typeof W._gcIsBidLead === 'function' && !!W._gcIsBidLead(l)) || !!(C2 && C2.isBid(l)); } catch (e) { return false; } }
var PENV = { gone: tombP, bid: isBid, seesAll: true }, PX = { l: null, p: null, i: null, m: {}, ids: [], ver: '' }, PN = 0;
function px(){
  var L = crm().leads, P = crm().projects, r = (isOffice() ? 'o' : '') + (W._gcLeadWatchCore ? 'w' : ''); if (PX.i && PX.l === L && PX.p === P && PX.r === r) return PX;
  PENV.seesAll = isOffice();
  var X = { l: L, p: P, r: r, i: C.jobIndex(P, L), m: {}, ids: [] };
  arr(L).forEach(function(l){ if (!l || !s(l.id) || l.deleted) return; var r = null; try { r = C.projectOf(l, X.i, PENV); } catch (e) { warn(e); } if (r) { X.m[s(l.id)] = r; X.ids.push(s(l.id) + '>' + r.pid); } });
  var k = X.ids.join(','); X.ver = k === (PX.ids || []).join(',') && PX.ver ? PX.ver : String(++PN); PX = X; return PX;
}
function project(l){ if (!l) return null; var X = px(), id = s(l.id); if (id in X.m) return X.m[id]; return null; }
function isProject(l){ return !!project(l); }
/* the job this lead made was deleted or archived by a person: the lead is a lead again, no computer makes that job a second time by itself */
function jobGone(l){ var j = s(obj(l && l.lwJob).pid) || s(l && l.pid); if (!j || !projects().length) return false; var p = px().i.byId[j]; return p ? !C.liveJob(p) : tombP(j); }
function pidGone(pid){ var p = px().i.byId[s(pid)]; return p ? !C.liveJob(p) : tombP(s(pid)); }
function jobTag(l){ var r = project(l); return r ? ' <button type="button" class="gclu-nb" data-lf-job="' + esc(r.pid) + '" title="Open the project" style="width:auto;padding:0 8px;font:700 12px Arial;color:#166534;border-color:#86efac;background:#f0fdf4">🏗 Project ›</button>' : ''; }
function openJob(pid){ try { if (W._gcOpenJob) return W._gcOpenJob(pid); if (W._gcOpenJobTab) return W._gcOpenJobTab(pid, 'Job Info'); if (W._gcGoToTaskJob) return W._gcGoToTaskJob(pid, ''); if (W._setView) W._setView('projects'); } catch (e) { warn(e); } }

/* ── the project makes itself (this computer's own person did it; else the admin desk), never for what was there before this version ── */
var SKEY = 'gc_lf_since', SINCE = 0;
function since(){ if (SINCE) return SINCE; try { SINCE = +localStorage.getItem(SKEY) || 0; } catch (e) {} if (!SINCE) { SINCE = Date.now(); try { localStorage.setItem(SKEY, String(SINCE)); } catch (e) {} } return SINCE; }
function ests(){ var by = {}; [arr(crm().estimates), arr(W._gcEstimatesState)].forEach(function(L){ L.forEach(function(e){ if (e && s(e.id) && (!by[s(e.id)] || s(e.updatedAt) > s(by[s(e.id)].updatedAt))) by[s(e.id)] = e; }); }); return Object.keys(by).map(function(k){ return by[k]; }); }
function maps(){ var S0 = {}, E0 = {}; arr(crm().schedule).forEach(function(x){ var k = x && s(x.leadId); if (k) (S0[k] = S0[k] || []).push(x); }); ests().forEach(function(e){ var k = s(e.leadId); if (k) (E0[k] = E0[k] || []).push(e); }); return { s: S0, e: E0 }; }
function reason(l, M){ M = M || maps(); return C.reasonOf(l, M.s[s(l.id)], M.e[s(l.id)]); }
function custLead(l){ var LW = W._gcLeadWatch, C2 = W._gcLeadWatchCore; if (!l || !C.liveLead(l) || !LW || !C2 || isBid(l) || !C2.isCustomer(l)) return false; if (C.answerOf(l) === 'bad' || /^(lost|won|dead|declined)$/i.test(s(l.stage)) || l.converted) return false; try { return !LW.notCustomer(l); } catch (e) { return false; } }
/* → { pid } | { need: 'contact' } | { skipped } */
var BUSY = {};
function until(f, ms){ var t = Date.now(); return new Promise(function(res){ (function go(){ var v = null; try { v = f(); } catch (e) {} if (v || Date.now() - t > ms) return res(v); later(go, 200); })(); }); }
function toProject(id, how, via){
  id = s(id); if (BUSY[id]) return BUSY[id];
  var l = lead(id), LW = W._gcLeadWatch, at = nowIso(), me = { name: myName(), email: email() }; if (!l || !LW) return Promise.resolve({ skipped: 'no lead' });
  var has = project(l);
  if (has) return linkTo(l, has.pid).then(function(){ return { pid: has.pid, linked: true }; });
  if (!C.hasContact(l)) return Promise.resolve({ need: 'contact' });
  if (!LW.custName(l) && !s(l.name)) return Promise.resolve({ need: 'name' });
  var C2 = W._gcLeadWatchCore, wait = ''; try { wait = C2.waitState(l); } catch (e) {}
  BUSY[id] = save(id, function(x){
    if (!s(obj(x.lwGood).at) || s(obj(x.lwGood).how) === 'assigned') { x.lwGood = { by: me.name, byEmail: me.email, at: at, how: how }; }
    if (jobGone(x)) { x.pid = ''; x.inboxState = ''; }
    if (wait) Object.assign(x, C2.makeFields(x, me, Date.now()));
    if (!s(x.contactName) && !LW.custName(x)) x.contactName = s(x.name);
    if (/^bad lead\b/i.test(s(x.lostReason))) x.lostReason = '';
  }).then(function(ok){ if (!ok) return { skipped: 'not saved' };
    return until(function(){ var x = lead(id); return x && s(obj(x.lwGood).at) && (!wait || s(obj(x.lwMade).at)); }, 6000).then(function(){ return LW.makeJob(id, { via: s(via) || how }); })
      .then(function(r){ if (r && (r.made || r.linked || r.pid)) return r; return until(function(){ return project(lead(id)); }, 12000).then(function(p){ return p ? { pid: p.pid } : r; }); }); }).then(function(r){
    var pid = s(r && (r.made || r.linked || r.pid)); if (pid) linkPapers(id, pid); delete BUSY[id]; return pid ? { pid: pid, made: !!(r && r.made) } : { skipped: s(r && (r.skipped || r.err || r.need)) || 'not made' }; }, function(e){ warn(e); delete BUSY[id]; return { skipped: 'not made' }; });
  return BUSY[id];
}
/* the one job somebody typed in by hand that is clearly this lead's (nobody linked them yet) */
function same(l){ var r = l ? project(l) : null; return r && r.how === 'match' && r.job ? r.job : null; }
function know(l, pid){
  var p = px().i.byId[s(pid)]; if (p && !s(p.leadId) && !s(p.fromLeadId) && typeof W._gcxPatchJob === 'function') { try { W._gcxPatchJob(s(pid), { leadId: s(l.id) }, 'the lead of this job'); } catch (e) { warn(e); } }
}
/* the lead and its job know each other */
function linkTo(l, pid){
  know(l, pid); linkPapers(l.id, pid); if (s(l.pid) === s(pid)) return Promise.resolve(true);
  return save(l.id, function(x){ x.pid = s(pid); x.inboxState = 'job'; });
}
/* the lead's estimates and appointments are on its job: each keeps being one record */
function linkPapers(id, pid){
  id = s(id); pid = s(pid); var at = nowIso(), mine = ests().filter(function(e){ return s(e.leadId) === id && !e.deleted; }), open = {}; mine.forEach(function(e){ if (!s(e.pid || e.jobId || e.projectId)) open[s(e.id)] = 1; });
  if (Object.keys(open).length) {
    var f = function(e){ return e && open[s(e.id)] && !s(e.pid) ? Object.assign({}, e, { pid: pid, updatedAt: at }) : e; };
    try { if (W._gcSetEstimates) W._gcSetEstimates(function(prev){ return Array.isArray(prev) ? prev.map(f) : prev; }); } catch (e) { warn(e); }
    try { if (Array.isArray(crm().estimates)) { crm().estimates = crm().estimates.map(f); if (W._gcApplySync) W._gcApplySync('estimates', crm().estimates); } } catch (e) { warn(e); }
    try { if (W.idbGet && W.idbSet) Promise.resolve(W.idbGet('estimates')).then(function(L){ if (Array.isArray(L) && L.length) W.idbSet('estimates', L.map(f)); }, function(){}); } catch (e) { warn(e); }
  }
  if (mine.length && typeof W._gcxPatchJob === 'function') later(function(){
    var p = projects().filter(function(x){ return x && s(x.id) === pid; })[0]; if (!p) return; var ids = arr(p.estimateIds).map(s), add = mine.map(function(e){ return s(e.id); }).filter(function(x){ return ids.indexOf(x) < 0; });
    var last = mine.slice().sort(function(a, b){ return s(b.updatedAt || b.createdAt) < s(a.updatedAt || a.createdAt) ? -1 : 1; })[0], pt = {}; if (add.length) pt.estimateIds = ids.concat(add); if (!s(p.estimateId)) pt.estimateId = s(last.id);
    if (Object.keys(pt).length) try { W._gcxPatchJob(pid, pt, 'the estimate made for the lead'); } catch (e) { warn(e); }
  }, 1200);
  try { if (arr(crm().schedule).some(function(x){ return x && s(x.leadId) === id && !s(x.pid); }) && typeof W._setSchedule === 'function') W._setSchedule(function(prev){ var n = arr(prev).map(function(x){ return x && s(x.leadId) === id && !s(x.pid) ? Object.assign({}, x, { pid: pid, updatedAt: at }) : x; }); try { if (W._supaUpsert) W._supaUpsert('schedule', n); } catch (e) {} return n; }); } catch (e) { warn(e); }
}
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function mayMake(){ try { return !!(W._gcLeadWatch && W._gcLeadWatch.mayMakeJobs()); } catch (e) { return false; } }
var SC = { sig: null, tried: {}, run: false }, GRACE = +W.__GC_LF_GRACE__ || 45000;
function mineAct(l, r, M){   /* did the person on this computer do it? */
  var n = low(myName()), e = email(), hit = function(v){ v = low(v); return !!v && (v === n || v === e); };
  if (r.how === 'appointment') return hit(l.apptBy) || arr(M.s[s(l.id)]).some(function(x){ return hit(x.by) || hit(x.addedBy) || hit(x.createdBy); });
  return arr(M.e[s(l.id)]).some(function(x){ return hit(x.by) || hit(x.createdBy) || hit(x._draftBy) || hit(x.sentBy); });
}
function loose(l, M){ var id = s(l.id); return arr(M.s[id]).some(function(x){ return !s(x.pid) && !x.deleted; }) || arr(M.e[id]).some(function(x){ return !s(x.pid || x.jobId || x.projectId) && !x.deleted; }); }
function autoScan(){
  if (SC.run || D.hidden || vas() || !email() || !mayMake() || !leads().length || !W._gcLeadInbox) return;
  try { if (W._gcStaleGate && W._gcStaleGate.holdSweeps()) return; } catch (e) {}
  var a = crm(), sig = [a.leads, a.schedule, a.estimates, W._gcEstimatesState, a.projects], now = Date.now();
  if (SC.sig && !SC.again && sig.every(function(x, i){ return x === SC.sig[i]; })) return; SC.sig = sig; SC.again = false;
  var M = maps(), S0 = since(), adm = isAdmin(), todo = null;
  Object.keys(M.s).concat(Object.keys(M.e)).concat(leads().filter(function(l){ return l && (s(l.apptDate) || /^(proposal|estimate) sent$/i.test(s(l.stage))); }).map(function(l){ return s(l.id); })).some(function(id){
    var l = lead(id); if (!l || SC.tried[id] > now) return false; var p = project(l); if (!(p && !isBid(l) && C.liveLead(l)) && !custLead(l)) return false;
    var r = reason(l, M); if (!r || !(r.at >= S0)) return false; if (p && p.how === 'linked') { if (!loose(l, M) || (!adm && !mineAct(l, r, M))) return false; todo = { id: id, how: r.how }; return true; }   /* the project is there: only the new appointment / estimate goes on it */
    if (jobGone(l) && !(r.at > C.tms(obj(l.lwJob).at))) return false;
    if (!mineAct(l, r, M)) { if (!adm) return false; if (now - r.at < GRACE) { SC.again = true; return false; } }
    if (!p && !C.hasContact(l)) return false;
    todo = { id: id, how: r.how }; return true;
  });
  if (!todo) return;
  SC.run = true; SC.tried[todo.id] = now + 60000;
  later(function(){ toProject(todo.id, todo.how, 'by itself: ' + todo.how).then(function(r){ SC.run = false; SC.again = true; if (r && r.pid) { redraw(); if (r.made) madeNote(todo.id, r.pid); } }, function(){ SC.run = false; SC.again = true; }); }, 900);
}
function madeNote(id, pid){ var l = lead(id), t = toast((l ? s(l.name || l.contactName) : 'The lead') + ' is a project now.'); var b = D.createElement('button'); b.type = 'button'; b.textContent = 'Open'; b.setAttribute('data-lf-job', pid); b.style.cssText = 'border:1px solid #fff;background:none;color:#fff;border-radius:8px;min-height:32px;padding:0 12px;font:700 14px Arial;cursor:pointer'; t.appendChild(b); }
SI.call(W, function(){ try { autoScan(); } catch (e) { SC.run = false; warn(e); } }, 2500);

/* ── "n leads have an appointment or an estimate and no project yet: Make them projects" (admins and the office) ── */
var LM = { open: false, off: {}, run: false, done: {}, sig: null, list: [] };
function waitingList(){
  var a = crm(), k = [a.leads, a.schedule, a.estimates, a.projects]; if (LM.sig && k.every(function(x, i){ return x === LM.sig[i]; })) return LM.list; LM.sig = k;
  var M = maps(), S0 = since(), now = Date.now();
  LM.list = leads().filter(function(l){ if (!custLead(l)) return false; var r = reason(l, M); if (!r || isProject(l)) return false; try { if (W._gcLeadScope && !W._gcLeadScope.has(l)) return false; } catch (e) {} l = s(l.id); return !(r.at >= S0 && now - r.at < 120000 && C.hasContact(lead(l))); })
    .map(function(l){ return { id: s(l.id), name: s(l.name || l.contactName) || 'Lead', how: reason(l, M).how, addr: s(l.address), who: holder(l), ok: C.hasContact(l) }; });
  return LM.list;
}
function LB(){ return W._gcLeadBtn || null; }
function lineN(){ return isOffice() && !vas() ? waitingList().length || (LM.run ? 1 : 0) : 0; }
function lineHtml(){
  if (!isOffice() || vas()) return ''; var L = waitingList(); if (!L.length && !LM.run) return ''; if (LB()) { LM.open = LB().on('line'); if (!LM.open) return ''; }   /* LEADBTN: closed = only its small button with the number */
  var B = 'min-height:40px;border-radius:10px;font:700 14px Arial;padding:4px 14px;cursor:pointer;', n = L.length, h = '<div class="lf-line" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 260px"><b>' + n + ' lead' + (n === 1 ? ' has' : 's have') + ' an appointment or an estimate and no project yet</b></span>'
    + '<button type="button" data-lf-mk="' + (LM.open ? 'close' : 'open') + '" aria-expanded="' + LM.open + '" style="' + B + 'border:1px solid #cfc8ea;background:#fff;color:#241968">' + (LM.open ? 'Close' : n === 1 ? 'Make it a project' : 'Make them projects') + '</button></div>';
  if (!LM.open) return h;
  var on = L.filter(function(x){ return x.ok && !LM.off[x.id]; }).length;
  return h + '<div style="margin-top:8px;max-height:46vh;overflow:auto">' + L.map(function(x){ var d = LM.done[x.id];
      return '<label style="display:flex;gap:10px;align-items:center;min-height:44px;padding:4px 0;border-top:1px solid #ece8f8"><input type="checkbox" data-lf-tick="' + esc(x.id) + '"' + (x.ok && !LM.off[x.id] ? ' checked' : '') + (x.ok ? '' : ' disabled') + ' style="width:20px;height:20px;flex:none"><span style="flex:1;min-width:0"><b>' + esc(x.name) + '</b> <span style="color:#5b5675">' + (x.how === 'appointment' ? '📅 appointment' : '💲 estimate') + (x.addr ? ' · ' + esc(x.addr) : '') + (x.who ? ' · ' + esc(x.who) : '') + '</span>'
        + (x.ok ? '' : '<span style="display:block;color:#92400e">Add a phone or e-mail to make this a project</span>') + (d ? '<span style="display:block;color:#5b5675">' + esc(d) + '</span>' : '') + '</span><button type="button" data-lf-open="' + esc(x.id) + '" style="' + B + 'border:1px solid #cfc8ea;background:#fff;color:#241968">Open</button></label>'; }).join('') + '</div>'
    + '<div style="margin-top:8px"><button type="button" data-lf-mk="go"' + (LM.run || !on ? ' disabled' : '') + ' style="' + B + 'border:1px solid #166534;background:#166534;color:#fff' + (LM.run || !on ? ';opacity:.6' : '') + '">' + (LM.run ? 'Making them…' : 'Make ' + on + ' project' + (on === 1 ? '' : 's')) + '</button></div>';
}
function makeTicked(){
  if (LM.run) return; var L = waitingList().filter(function(x){ return x.ok && !LM.off[x.id]; }).slice(); if (!L.length) return; LM.run = true; paintLine(); var n = 0;
  (function next(){ var x = L.shift(); if (!x) { LM.run = false; LM.sig = null; if (!waitingList().length) { LM.open = false; if (LB()) LB().toggle('line', false); } toast(n + ' project' + (n === 1 ? '' : 's') + ' made'); redraw(); paintLine(); return; }
    toProject(x.id, x.how, 'ticked on the Leads page').then(function(r){ if (r && r.pid) n++; else LM.done[x.id] = 'Not made yet. Try again in a moment.'; LM.sig = null; paintLine(); later(next, 400); }, function(){ later(next, 400); }); })();
}
function paintLine(){
  var h0 = D.getElementById('gc-leads-hub'), have = D.getElementById('gc-lf-line'); if (!h0 || !h0.getClientRects().length) { if (have) have.remove(); return; }
  var h = ''; try { h = lineHtml(); } catch (e) { warn(e); } if (!h) { if (have) have.remove(); return; }
  if (!have) { have = D.createElement('div'); have.id = 'gc-lf-line'; have.setAttribute('data-gc-keep', '1'); have.style.cssText = 'margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid #fde68a;background:#fffbeb;font:14px Arial,sans-serif;color:#1b1640;box-sizing:border-box;max-width:100%'; }
  if (have.__h !== h) { have.__h = h; have.innerHTML = h; }
  var st = LB() && D.getElementById('gc-lb-strip'); if (st && st.parentElement === h0) { var af = D.getElementById('gc-lw-card'); af = af && af.parentElement === h0 && af.previousElementSibling === st ? af : st; if (af.nextElementSibling !== have) af.insertAdjacentElement('afterend', have); return; }
  place(h0, have);
}
/* a kept block right before the page's title bar; left alone when only other kept blocks sit between */
function place(h0, el){ var t2 = null; for (var c = h0.firstElementChild; c; c = c.nextElementSibling) if (c.classList && c.classList.contains('gclu-top')) { t2 = c; break; }
  if (!t2) { if (el.parentElement !== h0) h0.insertBefore(el, h0.firstChild); return; } var ok = el.parentElement === h0, n2 = el.nextElementSibling; if (ok) { while (n2 && n2 !== t2 && n2.hasAttribute('data-gc-keep')) n2 = n2.nextElementSibling; ok = n2 === t2; } if (!ok) h0.insertBefore(el, t2); }
SI.call(W, function(){ if (!D.hidden) try { paintLine(); } catch (e) { warn(e); } }, 1200);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-lf-job],[data-lf-mk],[data-lf-open]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  if (b.hasAttribute('data-lf-job')) return openJob(b.getAttribute('data-lf-job'));
  if (b.hasAttribute('data-lf-open')) { try { hub().open(b.getAttribute('data-lf-open')); } catch (e) {} return; }
  var v = b.getAttribute('data-lf-mk'); if (v === 'go') return makeTicked(); LM.open = v === 'open'; if (LB()) return LB().toggle('line', LM.open); paintLine();
}, true);
D.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-lf-tick')) return; LM.off[t.getAttribute('data-lf-tick')] = !t.checked; paintLine(); }, true);
/* on the lead page: an appointment or an estimate, and nobody can be reached */
function needLine(l){ if (!l || !custLead(l) || isProject(l) || C.hasContact(l) || !reason(l)) return ''; return '<b data-lf-need style="color:#92400e">Add a phone or e-mail to make this a project</b>'; }
since();

W._gcLeadFlow = { core: C, same: same, know: know, project: project, isProject: isProject, jobGone: jobGone, pidGone: pidGone, jobTag: jobTag, ver: function(){ return px().ver + (W._gcLeadWatch && W._gcLeadWatchCore ? 'w' : '') + (isOffice() ? 'o' : '') + (meU() ? 'u' : ''); }, toProject: toProject, reason: reason, waitingList: waitingList, needLine: needLine, isBid: isBid, custLead: custLead, since: since, env: ENV, est: function(l){ return C.est(l, ENV); }, estFor: estFor, mayAuto: mayAuto, autoName: autoName, jobAuthor: jobAuthor, mayImport: mayImport, onlyEst: onlyEst, commercial: commercial, estLine: estLine, shownEst: shownEst, takeOffEst: takeOffEst, putOnEst: putOnEst,
  lineN: lineN, paintLine: paintLine, clean: C.clean, sig: function(l){ return Object.keys(obj(l && l.estOff)).length + '|' + C.est(l, ENV); }, isAdmin: isAdmin, isOffice: isOffice, _in: { place: place, lead: lead, leads: leads, projects: projects, save: save, redraw: redraw, reopen: reopen, toast: toast, myName: myName, email: email, isMkt: isMkt, mineL: mineL, holder: holder, role: role, esc: esc, later: later, warn: warn } };
})(typeof window !== 'undefined' ? window : null);

/* ══ GOOD OR BAD ON THE PAGE (GOODBAD) ═══════════════════════════════════════════════════════════════════════
   👍 Good · 👎 Bad · 📵 No answer for every customer lead nobody answered: in its row, on top of the lead page, on the PM's New lead card, on the
   phone home and in the To-Do. One answer per lead: a Google lead is answered through its own functions (_gcLsaPm, _gcLsaCheck, _gcLeadMake). */
(function(W){
'use strict';
if (typeof document === 'undefined' || !W || !W._gcLeadFlow || W._gcLeadFlow.answer) return;
var F = W._gcLeadFlow, C = F.core, I = F._in, D = W.document, s = C.s, low = C.low, arr = C.arr, obj = C.obj, esc = I.esc, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function nowIso(){ return new Date().toISOString(); }
function who(){ return { name: I.myName(), email: I.email() }; }
function mayAnswer(l){ return !!l && (F.isOffice() || I.isMkt() || I.mineL(l)); }
/* its project is there and somebody works it (typed in by hand, or past Bidding): nobody is asked Good or bad any more */
function worked(l){ var r = F.project(l); if (!r) return false; if (r.how === 'match') return true; var st = low(r.job && r.job.status); return !!st && !/^(bidding|lead)$/.test(st); }
function open(l){ return !!l && F.custLead(l) && !C.answerOf(l) && !worked(l); }
function google(l){ try { return !!(W._gcLsaCheck && W._gcLsaCheck.isLsa(l)); } catch (e) { return false; } }
function wait(l){ try { return s(W._gcLeadWatchCore.waitState(l)); } catch (e) { return ''; } }
function nameOf(l){ return s(l && (l.contactName || obj(l.contact).name || l.name)) || 'Lead'; }
var BUSY = {}, NEXT = null, TOLD = {};
/* the call or text just made from here: "How did it go?" when the person is back */
var AKEY = 'gc_lf_ask', ASK = null; try { ASK = JSON.parse(sessionStorage.getItem(AKEY) || 'null'); } catch (e) {}
function setAsk(v){ ASK = v; try { if (v) sessionStorage.setItem(AKEY, JSON.stringify(v)); else sessionStorage.removeItem(AKEY); } catch (e) {} }
function asked(l){ return !!(ASK && ASK.back && ASK.id === s(l && l.id) && Date.now() - ASK.t < 6 * C.H && !(TOLD[ASK.id] > ASK.t)); }
function called(id){ id = s(id); if (!open(I.lead(id))) return; var t = Date.now(); setAsk({ id: id, t: t, back: false }); I.later(function(){ if (ASK && ASK.t === t && !ASK.back && !D.hidden) back(); }, 2500); }
function back(){ if (ASK && !ASK.back) { setAsk({ id: ASK.id, t: ASK.t, back: true }); paint(); I.redraw(); } }
D.addEventListener('visibilitychange', function(){ if (!D.hidden) back(); }); W.addEventListener('focus', back);
W.addEventListener('click', function(ev){
  var a = ev.target && ev.target.closest && ev.target.closest('a[href^="tel:"],a[href^="sms:"],[data-spm-call],[data-d="llgc"],[data-gcl-call],[data-gcl-text]'); if (!a) return;
  var r = a.closest('[data-gcl-id],[data-lf-id],.gc-nl-r[data-id]'), id = r ? s(r.getAttribute('data-gcl-id') || r.getAttribute('data-lf-id') || r.getAttribute('data-id')) : '', h = W._gcLeadsHub;
  if (!id) { var o = D.getElementById('gc-spm-land'); if (o && o.contains(a)) id = s(o.__id); }
  if (!id && a.closest('#gcl-drawer') && h && h.ui) id = s(h.ui().open);
  if (id) called(id);
}, true);

/* ── the answer ── */
function done(id, r){ delete BUSY[id]; TOLD[id] = Date.now(); if (ASK && ASK.id === id) setAsk(null); I.redraw(); I.reopen(id); paint(); try { if (W._gcNewLead && r !== 'na') W._gcNewLead.seen(id); } catch (e) {} return r; }
function fail(id){ delete BUSY[id]; if (NEXT && NEXT.id === id) NEXT = null; I.toast('Not saved yet. Please try again.'); paint(); return false; }
function answer(id, v, why){
  id = s(id); var l = I.lead(id), me = who(), at = nowIso(); if (!l || BUSY[id] || !mayAnswer(l)) return Promise.resolve(false);
  if (C.answerOf(l)) { I.toast('Already answered: ' + (C.answerOf(l) === 'good' ? '👍 Good' : '👎 Bad') + (s(C.answerBy(l).by) ? ' (' + s(C.answerBy(l).by) + ')' : '')); paint(); return Promise.resolve(false); }
  BUSY[id] = 1; if (v === 'good') NEXT = { id: id, t: Date.now(), name: nameOf(l) }; paint(); var g = google(l), p;   /* the next step is there at once, also with a slow signal */
  if (v === 'na') p = g ? googleNa(id, me, at) : I.save(id, function(x){ C.setNo(x, me, at); });
  else if (g) p = googleMark(l, v === 'good', s(why), me, at);
  else if (v === 'good') p = I.save(id, function(x){ var w = wait(x); C.setGood(x, me, at); if (w) { var a = x.activity, f = W._gcLeadWatchCore.makeFields(x, me, Date.now()); f._fe = Object.assign({}, x._fe, { lwMade: f._fe.lwMade }); Object.assign(x, f, { activity: a }); } });
  else { var was = keep(l); p = I.save(id, function(x){ setBad(x, why, me, at); }).then(function(ok){ if (ok) undoToast(id, was, why); return ok; }); }
  return Promise.resolve(p).then(function(ok){
    if (!ok) return fail(id);
    if (v === 'good') { try { Promise.resolve(W._gcLeadWatch.approve(id, 'good')).then(function(){ I.redraw(); paint(); }, I.warn); } catch (e) { I.warn(e); } }
    if (v === 'na') { var n = C.tries(I.lead(id)); I.toast(n >= 3 ? 'No answer ' + n + ' times. If it is no use, tap 👎 Bad.' : '📵 Noted. The lead stays; you are asked again the next working day.'); }
    return done(id, v);
  }, function(e){ I.warn(e); return fail(id); });
}
function googleNa(id, me, at){   /* the Google leads' own No answer (it keeps the call-back To-Do), and the try on the lead */
  var b = D.createElement('div'); b.setAttribute('data-id', id); b.hidden = true; b.innerHTML = '<button type="button" data-lsa-b="na"></button>'; D.body.appendChild(b); try { b.firstChild.click(); } finally { b.remove(); }
  return new Promise(function(res){ I.later(res, 60); }).then(function(){ return I.save(id, function(x){ x.lastAttemptAt = at; x.lwTry = { by: me.name, at: at, n: C.tries(x) || 1 }; C.act(x, 'call', '📵 Called, no answer (try ' + (C.tries(x) || 1) + ')', at, me.name); }); });
}
function googleMark(l, good, why, me, at){
  var id = s(l.id), LM = W._gcLeadMake;
  if (LM && LM.waiting(l) === 'lsa' && LM.canAct(l)) return LM[good ? 'good' : 'bad'](id, why).then(function(r){ if (r && r.error) I.warn(r.error); return !!(r && (r.good || r.bad)); });
  if (I.mineL(l) && W._gcLsaPm && !F.isAdmin()) return W._gcLsaPm.mark(id, good ? 'good' : 'bad', why).then(function(j){ return !!(j && j.ok); });
  var p = { lsaPmBy: me.name, lsaPmAt: at }; if (!good) { p.lsaReason = why; p.lsaReasonBy = me.name; p.lsaReasonAt = at; }
  if (F.isAdmin()) { W._gcLsaCheck.decide(id, good, good ? '' : why); p.lsaCheck = good ? 'good' : 'bad'; p.lsaDecidedBy = me.name; p.lsaDecidedAt = at; if (!good) { p.stage = 'Lost'; p.status = 'lost'; p.lostReason = 'LSA — not a real lead (' + (why || 'bad') + ')'; } }
  else { W._gcLsaCheck.pm(id, good, why); p.lsaCheck = good ? 'pm_good' : 'pm_bad'; }
  return new Promise(function(res){ I.later(res, 120); }).then(function(){ return I.save(id, function(x){ Object.assign(x, p); C.act(x, 'note', (good ? '👍 Good lead (' : '👎 Bad lead (') + me.name + ')' + (good ? '' : ': ' + why), at, me.name); }); });   /* its own functions keep the To-Dos; the answer itself is saved like every other */
}
/* Bad: archived (never deleted) with who, when and why; Undo puts every one of these back */
var BK = ['archived', 'archivedAt', 'archivedBy', 'archivedWhy', 'lwNot', 'lostReason', 'lwAns'];
function keep(l){ var o = {}; BK.forEach(function(k){ o[k] = l[k]; }); return o; }
function setBad(x, why, me, at){ why = s(why) || 'not a real lead'; Object.assign(x, W._gcLeadWatchCore.notLeadFields(x, why, me, Date.parse(at))); x.lostReason = 'Bad lead — ' + why; x.lwAns = { v: 'bad', by: me.name, byEmail: me.email, at: at, why: why }; C.setFe(x, 'lostReason', x.lostReason, at, me.name); C.setFe(x, 'lwAns', x.lwAns, at, me.name); C.setFe(x, 'archived', true, at, me.name);
  arr(x.activity).slice(-1).forEach(function(a){ a.text = '👎 Bad lead (' + me.name + '): ' + why + ' — archived, not deleted'; }); }
function undoBad(id, was){
  var me = who(), at = nowIso();
  return I.save(id, function(x){ BK.forEach(function(k){ var v = was[k]; x[k] = k === 'archived' ? !!v : v == null ? (k === 'lwNot' || k === 'lwAns' ? null : '') : v; C.setFe(x, k, x[k], at, me.name); }); x.unarchivedAt = at; C.act(x, 'note', '↩ Bad taken back (' + me.name + ')', at, me.name); }).then(function(ok){
    if (!ok) { I.toast('Not saved yet. Please try again.'); return false; }
    I.projects().forEach(function(p){ if (p && s(p.leadId) === id && p.archivedBy === 'LEADWATCH (bad lead)' && s(p.archivedAt) >= s(was.t) && typeof W._gcxPatchJob === 'function') try { W._gcxPatchJob(s(p.id), { status: s(p.statusBeforeArchive) || 'Bidding', archivedWhy: '', archivedAt: '', archivedBy: '' }, 'Bad lead taken back'); } catch (e) { I.warn(e); } });
    I.toast('The lead is back.'); I.redraw(); paint(); return true; });
}
function undoToast(id, was, why){ was.t = nowIso(); was.t = new Date(Date.parse(was.t) - 5000).toISOString(); I.later(function(){ var t = I.toast('👎 Bad: ' + s(why) + '. The lead is archived.'), b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-lf-undo', id); b.textContent = 'Undo'; b.style.cssText = 'border:1px solid #fff;background:none;color:#fff;border-radius:8px;min-height:36px;padding:0 14px;font:700 14px Arial;cursor:pointer;flex:none'; b.onclick = function(e){ e.preventDefault(); e.stopPropagation(); t.remove(); undoBad(id, was); }; t.appendChild(b); I.later(function(){ try { t.remove(); } catch (x) {} }, 9000); }, 80); }
/* the reason, right under the button (the list everybody knows: _gcBadWhy). In a row it sits in a small box of its own, so the list may redraw */
function askWhy(id, b){
  if (!W._gcBadWhy) return; var gr = b.closest('.lb-g'); if (gr && W._gcLeadBtn) b = W._gcLeadBtn.anchorOf(b); var row = b.closest('tr'), host = gr || b.closest('[data-lf-a]') || b, box = null, old = D.getElementById('gc-lf-why'); if (old) old.remove();
  var r = b.getBoundingClientRect(); if (row) { box = D.createElement('div'); box.id = 'gc-lf-why'; box.setAttribute('data-gc-keep', '1'); box.style.cssText = 'position:fixed;top:8px;z-index:1000050;width:min(420px,calc(100vw - 24px));box-sizing:border-box;filter:drop-shadow(0 8px 24px rgba(20,12,60,.25))'; box.innerHTML = '<span></span>'; D.body.appendChild(box); host = box.firstChild;
    box.style.left = Math.max(12, Math.min(W.innerWidth - Math.min(420, W.innerWidth - 24) - 12, r.left)) + 'px'; }
  W._gcBadWhy.open(b, { after: host }).then(function(why){ if (box) box.remove(); if (why != null) answer(id, 'bad', why); });
  if (box) { var q = box.getBoundingClientRect(), y = r.bottom + 2; if (y + q.height > W.innerHeight - 8) y = r.top - q.height - 2; if (y < 8) y = Math.max(8, W.innerHeight - q.height - 8); box.style.top = y + 'px'; }
}

/* ── what people see ── */
function dayT(ms){ if (!isFinite(ms)) return ''; try { return new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function since(l){ var n = C.tries(l), h = I.holder(l); return 'since ' + dayT(C.hasSince(l)) + ' · ' + (h || 'nobody yet') + (n ? ' · ' + n + ' ' + (n === 1 ? 'try' : 'tries') : ''); }
function css(){ if (D.getElementById('gc-lf-css')) return; var st = D.createElement('style'); st.id = 'gc-lf-css';
  st.textContent = '.lf-a{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.lf-a button{font:700 13px Arial,sans-serif;min-height:32px;padding:3px 10px;border-radius:9px;cursor:pointer;background:#fff;white-space:nowrap}.lf-a button[disabled]{opacity:.55}'
    + '.lf-a .lf-g{border:1px solid #86efac;color:#166534;background:#f0fdf4}.lf-a .lf-b{border:1px solid #fca5a5;color:#991b1b;background:#fef2f2}.lf-a .lf-n{border:1px solid #fcd34d;color:#78350f;background:#fffbeb}.lf-a .lf-x{border:1px solid #cfc8ea;color:#241968}'
    + '.lf-ra{margin:5px 0 2px}.lf-ra small{display:block;margin-top:4px;color:#5b5675;font:12px Arial,sans-serif;white-space:normal}.lf-a.q b{flex:1 0 100%;font:700 14px Arial;color:#1b1640}'
    + '.lf-big button{flex:1 1 auto;min-height:48px;font-size:15px;border-radius:12px;padding:4px 8px}.gclu-counts:has([data-gclu-cnt=wa]){grid-template-columns:repeat(4,minmax(0,1fr))!important;max-width:860px}.lf-box{padding:10px 12px;border-radius:12px;border:1px solid #d9d2f3;background:#faf9ff;font:14px Arial,sans-serif;color:#1b1640;box-sizing:border-box;max-width:100%}.lf-box .h{font:700 15px Arial;margin-bottom:6px;display:flex;gap:8px;align-items:center}.lf-box .h span{flex:1}.lf-box .h button{border:0;background:none;font:700 18px Arial;color:#5b5675;min-width:40px;min-height:36px;cursor:pointer}.lf-box .m{color:#5b5675;font-size:13px;margin-bottom:6px}'
    + '#gcl-drawer[data-lp]>#gc-lf-ans{order:1;flex:0 0 auto;margin:10px 16px 0!important}.td2-row .lf-a{flex:none}@media (max-width:760px){.gclu-counts:has([data-gclu-cnt=wa]){grid-template-columns:repeat(2,minmax(0,1fr))!important}.lf-big button{font-size:14.5px;padding:4px 6px}.lf-ra button{min-height:40px}.td2-row .lf-a{flex:1 0 100%}.td2-row{flex-wrap:wrap}}';
  (D.head || D.documentElement).appendChild(st); }
function three(id, only){ var off = BUSY[s(id)] ? ' disabled' : '', bad3 = C.tries(I.lead(id)) >= 3;
  return (only !== 'na' ? '<button type="button" class="lf-g" data-lf-v="good"' + off + '>👍 Good</button><button type="button" class="lf-b" data-lf-v="bad"' + off + (bad3 ? ' style="background:#991b1b;color:#fff"' : '') + '>👎 Bad</button>' : '') + '<button type="button" class="lf-n" data-lf-v="na"' + off + '>📵 No answer</button>'; }
/* LEADBTN (owner 12/28: "one small button that opens to the list pull down"): How did it go? ▾ with the three answers */
function how(id, o){ o = o || {}; var B = W._gcLeadBtn; css(); if (!B || o.only === 'na') return '<span data-lf-a="' + esc(id) + '" class="lf-a">' + three(id, o.only) + '</span>'; return B.group('how:' + s(id), 'How did it go?', three(id), { hot: o.hot, off: !!BUSY[s(id)], attr: ' data-lf-a="' + esc(id) + '"' }); }
function naBtn(id){ return '<span data-lf-a="' + esc(id) + '">' + three(id, 'na') + '</span>'; }
function btns(id, only, cls, q, more){ return '<div class="lf-a ' + s(cls) + (q ? ' q' : '') + '" data-lf-a="' + esc(id) + '">' + (q ? '<b>' + esc(q) + '</b>' : '') + how(id, { only: only, hot: asked(I.lead(id)) }) + s(more) + '</div>'; }
/* in the lead's row */
function rowAns(l, more){ if (!open(l) || !mayAnswer(l)) return ''; css(); var n = C.tries(l); return '<div class="lf-ra" data-lf-id="' + esc(l.id) + '">' + btns(l.id, '', '', '', more) + '<small data-lf-since>' + (n >= 3 ? '<b style="color:#991b1b">No answer ' + n + ' times. A bad lead?</b> ' : '') + 'Waiting for an answer ' + esc(since(l)) + '</small></div>'; }
function sigA(l){ return open(l) ? (mayAnswer(l) ? 'a' : 'o') + C.tries(l) + (asked(l) ? 'q' : '') + (BUSY[s(l.id)] ? 'b' : '') + I.holder(l) + C.hasSince(l) : ''; }
var WL = { k: null, n: 0 };
/* the next step after 👍 */
function appt(l){ return /^\d{4}-/.test(s(l && l.apptDate)); }
function nextHtml(big){ var l = NEXT && I.lead(NEXT.id); if (!l || Date.now() - NEXT.t > 20 * 60000) return ''; var r = null; try { r = F.reason(l); } catch (e) {} if (r && r.how === 'estimate') return ''; if (r && appt(l)) return '';
  return '<div class="h"><span>👍 ' + esc(NEXT.name) + ' is a good lead. What is next?</span><button type="button" data-lf-nx aria-label="Close">✕</button></div><div class="lf-a' + (big ? ' lf-big' : '') + '"><button type="button" class="lf-x" data-gc-pmappt="' + esc(NEXT.id) + '">📅 Set appointment</button>' + (canEst() ? '<button type="button" class="lf-x" data-lf-mkest="' + esc(NEXT.id) + '">💲 Make the estimate</button>' : '') + '</div>'; }
function canEst(){ try { return !!(W._gcPortalStage && W._gcPortalStage.can().start); } catch (e) { return false; } }
function shown(e){ return !!(e && e.getClientRects().length); }
function put(id, h, fill){ var e = D.getElementById(id); if (!h) { if (e) e.remove(); return null; } css(); if (!e) { e = D.createElement('div'); e.id = id; e.className = 'lf-box'; e.setAttribute('data-gc-keep', '1'); } if (e.contains(D.activeElement) && /INPUT/.test(D.activeElement.tagName)) return e; if (e.querySelector('.gc-bw')) return e; if (e.__h !== h) { e.__h = h; e.innerHTML = h; } fill(e); return e; }
/* do the lead's own bars show 👍 / 👎 already (a Google lead, a lead sent by the 5 PM rule)? then only 📵 is added here */
function own(d){ return [].some.call(d.querySelectorAll('#gc-lsa-dispute button,#gc-lsa-pm [data-pmb="good"],#gc-lm-box [data-lm-good],[data-spm-good]'), function(b){ return shown(b) && /👍|Good/.test(b.textContent); }); }
function boxFor(l, d){
  if (NEXT && NEXT.id === s(l.id)) { var n = nextHtml(true); if (n) return n; }
  if (!open(l) || !mayAnswer(l) || [].some.call(d.querySelectorAll('#gc-lsa-dispute [data-lb-k^="how:"]'), shown)) return ''; var q = asked(l), t = C.tries(l), o = own(d);
  return '<div class="h"><span>' + (t >= 3 ? 'No answer ' + t + ' times. A bad lead?' : o ? 'Called and nobody picked up?' : q ? 'You just called.' : 'Is it a good lead?') + '</span>' + btns(l.id, o ? 'na' : '', '') + (q ? '<button type="button" data-lf-qx aria-label="Close">✕</button>' : '') + '</div>' + (t && t < 3 ? '<div class="m">' + t + (t === 1 ? ' try' : ' tries') + ', last ' + esc(dayT(C.tms(l.noAnswerAt))) + '</div>' : '');
}
function paintDrawer(){
  var d = D.getElementById('gcl-drawer'), h = W._gcLeadsHub, l = shown(d) && h && h.ui ? I.lead(h.ui().open) : null; if (!l) { put('gc-lf-ans', ''); return; }
  put('gc-lf-ans', boxFor(l, d), function(e){ e.setAttribute('data-lf-id', s(l.id)); if (e.parentElement === d) return; var hd = d.querySelector(':scope>.hd'); if (hd) hd.insertAdjacentElement('afterend', e); else d.insertBefore(e, d.firstChild); });
}
function paintLand(){
  var o = D.getElementById('gc-spm-land'), l = shown(o) ? I.lead(o.__id) : null, m = l && !o.querySelector('[data-spm-f]') && o.querySelector('[data-spm-lmsg]'); if (!m) { put('gc-lf-land', ''); return; }
  put('gc-lf-land', boxFor(l, o), function(e){ e.setAttribute('data-lf-id', s(l.id)); e.style.marginTop = '10px'; if (m.previousElementSibling !== e) m.insertAdjacentElement('beforebegin', e); });
}
function paintHub(){ var h0 = D.getElementById('gc-leads-hub'), d = D.getElementById('gcl-drawer'); if (!shown(h0) || shown(d)) { put('gc-lf-next', ''); return; }
  put('gc-lf-next', nextHtml(false), function(e){ e.style.margin = '0 0 10px'; I.place(h0, e); }); }
/* the PM's 📥 New lead card: the same three */
function paintCard(){
  [].forEach.call(D.querySelectorAll('.gc-nl .gc-nl-r[data-id]'), function(r){ var l = I.lead(r.getAttribute('data-id')), b = r.querySelector('.gc-nl-b'); if (!l || !b) return; var have = r.querySelector('.lf-card');
    if (!open(l) || !mayAnswer(l) || b.querySelector('[data-lsa-b]')) { if (have) have.remove(); return; } css(); var h = btns(l.id, '', ''); if (!have) { have = D.createElement('div'); have.className = 'lf-card'; have.style.marginTop = '8px'; b.insertAdjacentElement('beforebegin', have); } if (have.querySelector('.gc-bw')) return; if (have.__h !== h) { have.__h = h; have.innerHTML = h; } });
}
/* 9 AM the next working day: "Good or bad?" for the person who has it (To-Do, and on top of the phone home) */
function handed(l){ try { return !!(W._gcLeadScope && W._gcLeadScope.auto && W._gcLeadScope.auto(l)); } catch (e) { return false; } }   /* put on a PM by a rule, not by a person: not his yet, so he is not asked */
function due(){ var now = Date.now(), t = F.since(), me = I.email(); if (!me || F.isAdmin() && !I.leads().length) return []; return I.leads().filter(function(l){ return l && I.mineL(l) && !handed(l) && open(l) && C.asks(l, now, { since: t }); }).sort(function(a, b){ return C.hasSince(a) - C.hasSince(b); }); }
var DU = { k: '', L: [] };
function dueC(){ var k = [W._crm && W._crm.leads, Math.floor(Date.now() / 60000), I.email()]; if (!DU.k || k.some(function(x, i){ return x !== DU.k[i]; })) DU = { k: k, L: due() }; return DU.L; }
function paintHome(){
  var fh = D.querySelector('#_gcJobPick.gc-fh .fh-wrap'); if (!shown(fh)) { put('gc-lf-home', ''); return; }
  var L = dueC().filter(function(l){ return !D.querySelector('#gc-nl-field .gc-nl-r[data-id="' + s(l.id).replace(/["\\]/g, '') + '"]'); }), n = nextHtml(true);
  put('gc-lf-home', n || (L.length ? L.slice(0, 3).map(function(l){ var ph = s(l.phone).replace(/[^0-9+]/g, ''); return '<div data-lf-id="' + esc(l.id) + '" style="padding:4px 0"><div class="h" style="margin:0"><span style="flex:1 0 100%">Good or bad? ' + esc(nameOf(l)) + '</span>' + btns(l.id, '', '') + (ph ? '<a href="tel:' + esc(ph) + '" style="text-decoration:none;color:#166534;font:700 14px Arial;padding:10px">📞 Call</a>' : '') + '<button type="button" data-lf-open="' + esc(l.id) + '" style="font-size:14px;color:#241968">Open</button></div></div>'; }).join('') + (L.length > 3 ? '<div class="m">+ ' + (L.length - 3) + ' more in the To-Do</div>' : '') : ''),
    function(e){ e.style.margin = '8px 0 10px'; var ra = fh.querySelector(':scope > .gc-ra-top'), q = e.parentElement === fh ? e.previousElementSibling : ra; while (e.parentElement === fh && q && q !== ra && q.id && !q.classList.contains('fh-tiles')) q = q.previousElementSibling;
      if (e.parentElement === fh && q === ra) return; var c = D.getElementById('gc-nl-field'); if (c && c.parentElement === fh) c.insertAdjacentElement('afterend', e); else if (ra) ra.insertAdjacentElement('afterend', e); else fh.insertBefore(e, fh.firstChild); });
}
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){ var t0 = ''; try { t0 = W._gcDay ? W._gcDay() : ''; } catch (e) {} css();
  return dueC().map(function(l){ var id = s(l.id); return { key: 'lw:ans:' + id, cat: 'leads', prio: 'high', due: t0 || nowIso().slice(0, 10), pid: '', title: 'Good or bad? ' + nameOf(l), sub: s(l.name) !== nameOf(l) ? s(l.name) : '', who: [I.myName()], vis: 'both', lfAns: id, act: { l: 'Open lead', f: function(){ try { if (W._setView) W._setView('leads'); } catch (e) {} I.later(function(){ try { W._gcLeadsHub.open(id); } catch (e) {} }, 300); } } }; }); });
function todoBtns(it){ return it && it.lfAns && open(I.lead(it.lfAns)) ? btns(it.lfAns, '', '') : ''; }
function paint(){ if (D.hidden) return; [paintDrawer, paintLand, paintHub, paintCard, paintHome].forEach(function(f){ try { f(); } catch (e) { I.warn(e); } }); }
SI.call(W, paint, 700);

D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-lf-v],[data-lf-qx],[data-lf-nx],[data-lf-mkest]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  if (b.hasAttribute('data-lf-nx')) { NEXT = null; return paint(); }
  if (b.hasAttribute('data-lf-qx')) { setAsk(null); I.redraw(); return paint(); }
  if (b.hasAttribute('data-lf-mkest')) { var e = b.getAttribute('data-lf-mkest'); NEXT = null; try { Promise.resolve(W._gcPortalStage.start(e)).catch(I.warn); } catch (x) { I.warn(x); } return paint(); }
  var a = b.closest('[data-lf-a]'), id = a && a.getAttribute('data-lf-a'), v = b.getAttribute('data-lf-v'); if (!id || BUSY[id]) return;
  if (v === 'bad') return askWhy(id, b); answer(id, v);
}, true);

Object.assign(F, { answer: answer, rowAns: rowAns, sigA: sigA, open: open, mayAnswer: mayAnswer, waitingAns: function(l){ return open(l); }, todoBtns: todoBtns, how: how, three: three, naBtn: naBtn, due: due, paint: paint, called: called });
})(typeof window !== 'undefined' ? window : null);
