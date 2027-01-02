<script id="gc-patch-autostage">
/* ── patch AUTOSTAGE (owner 12/10: "if its signed its approved" · "anything scheduled by pm means its active").
   1. A job's stage moves FORWARD by itself, never back:
        bidding / bid / lead / new_lead / contacted → estimating   the job has an estimate (saved in the CRM, even a draft)
        … → approved                                               the customer signed the estimate or the contract
        … → active                                                 work is scheduled on the job (crew / sub / work days, a "Start"
                                                                   milestone — never a pre-bid meeting, an estimate appointment, a
                                                                   site walk, an inspection or a reminder), or work started
                                                                   (progress above 0 %, or the start date came on a signed job)
      Lost / dead / cancelled / archived / deleted jobs and on-hold / completed jobs are never moved. Imported and data-entry
      history is never touched (QB_ ids, p.dataEntry, p.importedHistory, invoice-entry jobs). Every move is written on the job:
      statusLog (by 'auto' — no "marked as ACTIVE" pop-up) and the job's activity, with the reason.
      Signed with no contract amount on the job: the signed amount becomes the contract. CONTRACTAMT's contract reader does
      that for what it reads (a signed paper, a portal signature, an estimate marked signed, the job's own signed estimate; past
      jobs through the admin's backfill); this fills the rest — a signed estimate linked to a new job some other way (estimateId /
      estimateIds / the lead) — with contractFrom and a contractLog entry (↩ Undo on the Projects list puts the job back to
      where it was before the signing). The CRM's other signature paths (CONTRACTAMT's contract
      fill, the customer portal signature, a signed paper posted on the job) move a pipeline job to the same stage
      (_gcAutoStage.signedStage: Approved, Active when work is already scheduled) — they moved it to Active before.
   2. The job's estimate is found the same way on the job page and on the Projects list: the estimate rows of the job (pid /
      projectId / jobId), the estimate the job itself names (estId, estimateId, estPick, bidEstId, estimateIds, contractFrom /
      estimateFrom / estSigned / estPipe) when that estimate is not another live job's, the estimates of the lead the job came
      from (leadId / fromLeadId; a lead whose projectId is the job), then the estimate amount on the job (estValue), then the
      amount typed on the job that is not a signed contract — the same order as the list's "Est. $X".
      Job page: an active / approved job with no contract amount shows that price in a "Contract / Bid" tile ("from estimate");
      a job at work with no signed contract shows "⚠ No signed contract on file" (a tile, no pop-up).
   3. Money: a job counts in Contracted / Backlog / the P&L once it is approved (signed) — its contract amount, or the signed
      estimate's amount when it has none. An amount that was only entered when a job was made after the contract reader's release
      (12/4) in the Field app's new-job form (createdVia 'field', "+ More details → Contract") — never typed on the job
      afterwards (contractTypedAt / a person's edit of the contract), never signed — is the job's price, not a signed contract: shown, "preliminary — not counted", until it is signed, typed, or the job is approved.
   It runs on the computer of an admin, the office, a PM / APM or an estimator (by role): once when the CRM has loaded, and when
   an estimate is saved, a signature comes in (the job / the papers are saved) or the schedule is saved. No timer reaches the cloud.
   Console: _gcAutoStage.plan(job) · .price(job) · .why(id) · .run() · .last() ── */
(function(){
'use strict';
var W = window, D = document;
if (W._gcAutoStage) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function ts(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function ymd(v){ var x = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : ''; }
function money(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC autostage]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }

/* ── the stages ── */
var RANKS = [[/^(bid|bidding|lead|new[ _-]?lead|contacted)$/, 0], [/^estimating$/, 1], [/^(approved|sold|signed|won)$/, 2], [/^(active|in[ _-]?progress)$/, 3]];
var TO_RANK = { estimating: 1, approved: 2, active: 3 };
var LABEL = { bid: 'Bid', bidding: 'Bidding', lead: 'Lead', new_lead: 'New lead', contacted: 'Contacted', estimating: 'Estimating', approved: 'Approved', active: 'Active', sold: 'Sold', signed: 'Signed', won: 'Won', in_progress: 'In progress' };
var DEAD = /lost|dead|cancel|archiv|declin|void|deleted/i;
var REAL = /^(approved|sold|signed|won|active|in[ _-]?progress|on[ _-]?hold)$/;
function stOf(p){ return low(p && (p.status || p.stage || p.jobStatus)); }
function rankOf(p){ var st = stOf(p); for (var i = 0; i < RANKS.length; i++) if (RANKS[i][0].test(st)) return RANKS[i][1]; return -1; }
function label(st){ var k = low(st).replace(/[ -]/g, '_'); return LABEL[k] || s(st) || '—'; }
/* imported / data-entry history: never touched */
function history(p){ return !!p && (/^QB_/.test(s(p.id)) || !!p.dataEntry || !!p.importedHistory || s(p.createdVia) === 'invoice-entry'); }
function gone(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || DEAD.test(stOf(p)); }
function skip(p){ return gone(p) || history(p); }

/* ── who runs it (by role, never by name) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function isAdmin(){
  try { var st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; if (st && st.admin && st.viewAs) return /^admin/i.test(s(st.viewAs)); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var u = meU(); return /^(admin|owner)/i.test(role()) || !!(u && (/^admin/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
function mayRun(){
  if (!myEmail()) return false;
  if (isAdmin()) return true;
  return /office|project manager|\bpm\b|\bapm\b|assistant\s*(pm|project)|estimat/i.test(role() + ' ' + s(meU() && meU().role));
}

/* ── one index per pass ── */
var PASS = null;
function pass(){ if (!PASS) { PASS = {}; Promise.resolve().then(function(){ PASS = null; }); } return PASS; }
function projects(){ return arr(crm().projects); }
function projById(id){
  var m = pass(); if (!m.P) { m.P = {}; projects().forEach(function(p){ if (p && p.id != null && !m.P[s(p.id)]) m.P[s(p.id)] = p; }); }
  return m.P[s(id)] || null;
}
function tomb(id){ try { if (W._gcIsTombstoned && W._gcIsTombstoned('estimates', id)) return true; } catch (e) {} return false; }
function estOk(e){ return !!e && typeof e === 'object' && s(e.id) !== '' && e.deleted !== true && e._deleted !== true && !e._promotedTo && !e._supersededBy && e.isTemplate !== true && !/^draft_/.test(s(e.id)) && !tomb(s(e.id)); }
function estAll(){
  var m = pass(); if (m.E) return m.E;
  var seen = {}, out = [], add = function(L){ arr(L).forEach(function(e){ if (!e || !s(e.id) || seen[s(e.id)]) return; seen[s(e.id)] = 1; out.push(e); }); };
  try { if (W._gcEST && W._gcEST.all) add(W._gcEST.all()); } catch (e) {}
  add(W._gcEstimatesState); add(crm().estimates);
  try { if (W._gcEST3 && typeof W._gcEST3.list === 'function') add(W._gcEST3.list()); } catch (e) {}
  m.E = out.filter(estOk);
  m.EI = {}; m.EP = {}; m.EL = {};
  m.E.forEach(function(e){
    m.EI[s(e.id)] = e;
    var k = {}; [e.pid, e.projectId, e.jobId].forEach(function(v){ v = s(v); if (v && !k[v]) { k[v] = 1; (m.EP[v] = m.EP[v] || []).push(e); } });
    if (s(e.leadId)) (m.EL[s(e.leadId)] = m.EL[s(e.leadId)] || []).push(e);
  });
  return m.E;
}
function estById(id){ estAll(); return pass().EI[s(id)] || null; }
function estOwnJob(e){ return s(e && (e.pid || e.projectId || e.jobId)); }
/* the estimate belongs to another job that exists: never borrowed */
function othersEst(e, pid){ var o = estOwnJob(e); return !!o && o !== s(pid) && !!projById(o); }
function leadIdsOf(p){
  var ids = {}; [p.leadId, p.fromLeadId, p.fromLead, p.sourceLeadId].forEach(function(v){ v = s(v && typeof v === 'object' ? v.id : v); if (v) ids[v] = 1; });
  arr(crm().leads).forEach(function(l){ if (l && s(l.id) && [l.projectId, l.jobId, l.convertedTo, l.convertedProjectId].some(function(v){ return s(v) && s(v) === s(p.id); })) ids[s(l.id)] = 1; });
  return Object.keys(ids);
}
/* every estimate of the job (see the header, 2.) — a pure function of the lists on this page */
function linked(p){
  if (!p) return [];
  estAll(); var m = pass(), pid = s(p.id), out = [], seen = {};
  var add = function(e, why){ if (!e || seen[s(e.id)]) return; seen[s(e.id)] = 1; out.push({ e: e, why: why }); };
  arr(m.EP[pid]).forEach(function(e){ add(e, 'job'); });
  var f = p.contractFrom || {}, ef = p.estimateFrom || {}, es = p.estSigned || {}, ep = (p.estPipe && p.estPipe.made) || {};
  [p.estId, p.estimateId, p.estPick, p.bidEstId, f.estId, ef.estId, es.estId, ep.estId].concat(arr(p.estimateIds), arr(p.estPipe && p.estPipe.ids))
    .forEach(function(id){ id = s(id && typeof id === 'object' ? id.v || id.id : id); var e = id ? m.EI[id] : null; if (e && !othersEst(e, pid)) add(e, 'named on the job'); });
  leadIdsOf(p).forEach(function(lid){
    arr(m.EL[lid]).concat(arr(m.EP[lid])).forEach(function(e){ if (!othersEst(e, pid)) add(e, 'from the lead'); });
  });
  return out.map(function(x){ return x.e; });
}
function estTotal(e){ return r2(num(e && e.totalCharge) || num(e && e.quoteTotal) || num(e && e.total)); }
function estAt(e){ return s(e && (e.savedAt || e.updatedAt || e.date || e.createdAt)); }
function estName(e){ return (s(e.num || e.po) ? '#' + s(e.num || e.po) + ' ' : '') + (s(e.name) || 'estimate'); }

/* ── signed (SIGNBOTH: after an ↩ Undo of a signing only a later signature counts) ── */
function estIsSigned(e){ return !!e && (low(e.contractStatus) === 'signed' || e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted)$/i.test(s(e.status))); }
function undoneAt(p){ return Math.max(ts(p.contractSignUndoneAt), ts(p.contractSignUndone && p.contractSignUndone.at)); }
function skipKey(p, k){ return arr(p.contractSkip).indexOf(k) >= 0; }
/* → { why, at, amount, estId, file } (the newest signature; one with an amount first) or null */
function sigOf(p){
  if (!p) return null;
  var U = undoneAt(p), ok = function(t){ return !U || ts(t) > U; }, L = [];
  var cs = p.contractSigned && typeof p.contractSigned === 'object' ? p.contractSigned : null;
  if (cs && ok(cs.at) && (num(cs.amount) > 0 || s(cs.at))) L.push({ why: 'the contract was signed in the customer portal', at: s(cs.at), amount: r2(cs.amount), file: s(cs.file || cs.title) || 'signed in the customer portal', key: 'portal:' + s(cs.rid || cs.file) });
  var es = p.estSigned && typeof p.estSigned === 'object' ? p.estSigned : null;
  if (es && ok(es.at) && num(es.amount) > 0 && !skipKey(p, 'marked:' + s(es.estId || es.file))) L.push({ why: 'the estimate was marked signed', at: s(es.at), amount: r2(es.amount), estId: s(es.estId), file: s(es.file) || 'estimate marked signed', key: 'marked:' + s(es.estId) });
  var f = p.contractFrom && typeof p.contractFrom === 'object' ? p.contractFrom : null;
  if (f && !f.cleared && !f.undoneAt && (low(f.kind) !== 'activated' || s(f.signedAt)) && (s(f.signedAt) || /^(portal|doc|marked|estimate|signed)$/.test(low(f.kind))) && ok(f.signedAt || f.at)) L.push({ why: 'the contract was signed (' + (s(f.file) || 'signed paper') + ')', at: s(f.signedAt || f.at), amount: r2(f.amount), estId: s(f.estId), file: s(f.file), key: '' });
  var ps = p.paperSigned && p.paperSigned.contract;
  if (ps && !ps.undone && ok(ps.at)) L.push({ why: 'the signed contract was posted on the job', at: s(ps.at), amount: r2(ps.amount), file: s(ps.file), key: '' });
  if ((s(p.contractSignedAt) && ok(p.contractSignedAt)) || (!U && /^(signed|executed)$/.test(low(p.contractStatus)))) L.push({ why: 'the contract was signed', at: s(p.contractSignedAt), amount: 0, file: '', key: '' });
  if ((s(p.wonAt) && ok(p.wonAt)) || (!U && /won|signed|awarded/.test(low(p.bidResult || p.result)))) L.push({ why: 'the job was won', at: s(p.wonAt), amount: 0, file: '', key: '' });
  linked(p).forEach(function(e){
    if (e._isDraft === true || !estIsSigned(e)) return;
    var at = s(e.contractSignedAt || e.signedAt || e.acceptedAt || estAt(e));
    if (!ok(at) || skipKey(p, 'estimate:' + s(e.id)) || skipKey(p, 'marked:' + s(e.id))) return;
    L.push({ why: 'the customer signed estimate ' + estName(e), at: at, amount: estTotal(e), estId: s(e.id), file: 'estimate ' + estName(e), key: 'estimate:' + s(e.id) });
  });
  if (!L.length) return null;
  L.sort(function(a, b){ return ((b.amount > 0) - (a.amount > 0)) || s(b.at).localeCompare(s(a.at)); });
  return L[0];
}
function signedAmount(p){ if (p != null && typeof p !== 'object') p = projById(p); var g = sigOf(p); return g && g.amount > 0 ? g.amount : 0; }
/* a signed ESTIMATE on the job (CONTRACTAMT's hasSigned asks this first) */
function signedEst(p){ var g = sigOf(p); return !!(g && /^(estimate|marked):/.test(g.key || '')); }
/* the amount was only entered when a job was made after the contract reader's release — never typed on it afterwards, not
   signed, not approved: the job's price, not a signed contract */
var RELEASE = Date.parse('2026-12-04T04:30:00Z');   /* CONTRACTAMT's RELEASE_AT */
function createdTs(p){ return ts(p && p.createdAt) || ts(p && p.created); }
function unsignedNew(p){
  if (!p || history(p) || /^(approved|sold|signed|won)$/.test(stOf(p))) return false;
  if (!/^field/i.test(s(p.createdVia))) return false;   /* the Field app's new-job form ("+ More details → Contract") */
  if (!(createdTs(p) >= (+W.__GC_AUTOSTAGE_RELEASE__ || RELEASE))) return false;
  if (s(p.contractTypedAt) || (p._fe && p._fe.contract && num(p._fe.contract.v) > 0)) return false;
  return true;
}

/* ── the schedule: work, not a meeting ── */
var NOT_WORK_T = /^(meeting|appointment|appt|reminder|inspection|estimate|estimating|walk|site[ _-]?walk|pre[ _-]?bid|prebid|consult|call|follow[ _-]?up|note|todo)$/;
var NOT_WORK_TITLE = /\bpre[ -]?bid\b|\bestimate\b|\bsite[ -]?walk|\bwalk[ -]?through\b|\bbid walk\b|\bmeasure|\bconsult|\binspection\b|\bmeeting\b|🚶/i;
var WORK_T = /^(work|work[ _-]?day|crew|sub|subcontractor|labor|install|installation|production|job|start)$/;
function schedAll(){ var m = pass(); if (!m.S) { var a = arr(crm().schedule); m.S = a.length ? a : arr(S.sched); } return m.S; }
function isWork(x){
  if (!x || typeof x !== 'object' || x.deleted === true || x._deleted === true || /cancel|void|deleted/i.test(s(x.status))) return false;
  if (x._autoBookend) return false;   /* the job's own Start / Finish rows (made from its dates) — not a PM scheduling work */
  var t = low(x.type || x.kind || x.cat), ti = s(x.title || x.name);
  if (NOT_WORK_T.test(t) || NOT_WORK_TITLE.test(ti)) return false;
  if (WORK_T.test(t)) return true;
  if (s(x.vendor) || s(x.subId) || s(x.subName)) return true;
  return t === 'milestone' && /^\s*start\b/i.test(ti);
}
function workOf(p){
  if (!p) return [];
  var m = pass(); if (!m.SW) { m.SW = {}; schedAll().forEach(function(x){ if (!isWork(x)) return; var k = s(x.pid || x.projectId || x.jobId); if (k) (m.SW[k] = m.SW[k] || []).push(x); }); }
  return arr(m.SW[s(p.id)]).slice().sort(function(a, b){ return s(a.date).localeCompare(s(b.date)); });
}
function workLine(x){ var t = low(x.type); return (s(x.title) || (t === 'sub' || s(x.vendor) ? 'sub work' : 'crew work')) + (ymd(x.date) ? ' on ' + ymd(x.date) : ''); }
function hazBlocked(p){ try { return !!(W._gcHazGate && W._gcHazGate.missing && W._gcHazGate.missing(p).length); } catch (e) { return false; } }

/* ── the plan for one job (pure) → { from, to, why, fill } or null ── */
function plan(p){
  if (p != null && typeof p !== 'object') p = projById(p);
  if (!p || skip(p)) return null;
  var r = rankOf(p); if (r < 0) return null;   /* on hold, completed, anything else: hands off */
  var sg = sigOf(p), work = workOf(p), pct = num(p.pct != null && p.pct !== '' ? p.pct : p.progress), start = ymd(p.startDate);
  var to = null, why = '';
  if (r < 3) {
    if (work.length) { to = 'active'; why = 'work is scheduled: ' + workLine(work[0]); }
    else if (pct > 0) { to = 'active'; why = 'progress is ' + pct + ' %'; }
    else if (sg && start && start <= today()) { to = 'active'; why = 'the start date ' + start + ' came on a signed job'; }
    if (to === 'active' && W._gcContactGate && W._gcContactGate.need(p, 'active')) { to = null; why = ''; }   /* patch CONTACTGATE: no customer phone or e-mail */
    if (to === 'active' && W._gcSignFirst && W._gcSignFirst.need(p, 'active')) { to = null; why = ''; }   /* patch SIGNFIRST: not signed yet: it stays Approved */
    if (to === 'active' && hazBlocked(p)) { to = null; why = ''; }   /* DOCAUTO2: lead / asbestos / mold papers first */
  }
  if (!to && r < 2 && sg) { to = 'approved'; why = sg.why; }
  if (!to && r < 1) { var _pe = W._gcEstLoop && W._gcEstLoop.postedEst, L = linked(p).filter(function(x){ return !!_pe && _pe(x.e); }); if (L.length) { L.sort(function(a, b){ return estAt(b).localeCompare(estAt(a)); }); to = 'estimating'; why = 'an estimate was posted for the job (' + estName(L[0]) + ')'; } }   /* patch ESTLOOPALL: Bidding until an estimate is POSTED (a saved draft is not enough) */
  var o = null;
  if (to && TO_RANK[to] > r) o = { pid: s(p.id), from: s(p.status || p.stage), to: to, why: why };
  /* signed, no contract amount: the signed amount is the contract */
  if (sg && sg.amount > 0 && !(curContract(p) > 0) && !p.contractOverride && (r >= 2 || (o && TO_RANK[o.to] >= 2)) && !camtWill(p, sg)) {
    o = o || { pid: s(p.id), from: s(p.status || p.stage), to: '', why: '' };
    o.fill = { amount: sg.amount, file: sg.file, estId: s(sg.estId), signedAt: s(sg.at), why: sg.why };
  }
  if (o && o.to === 'active') { var w0 = work[0], wl = work[work.length - 1]; if (w0 && !ymd(p.startDate) && ymd(w0.date)) o.dates = { startDate: ymd(w0.date), endDate: ymd(p.endDate) || (ymd(wl.endDateSch || wl.endDate || wl.date) >= ymd(w0.date) ? ymd(wl.endDateSch || wl.endDate || wl.date) : '') }; }
  return o;
}
/* CONTRACTAMT's contract reader fills the job itself from what it reads — a signed paper posted on the job, a portal signature,
   an estimate marked signed, the job's own signed estimate (its own log, its own ↩ Undo, its backfill counts). This one fills
   only what that reader cannot see: a signed estimate linked to the job some other way (estimateId / estimateIds / the lead),
   on a job made since the release (a past job: the admin's "📄 Fill contracts" backfill decides — owner 12/4) */
function camtWill(p, sg){ try {
  if (!W._gcCAmt) return false;
  if (typeof W._gcCAmt.isNewJob === 'function' && !W._gcCAmt.isNewJob(p)) return true;
  if (!sg || !/^estimate:/.test(sg.key || '')) return true;
  var e = estById(sg.estId);
  return !e || s(e.pid) === s(p.id);
} catch (e) { return true; } }
function curContract(p){ return r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
/* the stage a signature moves a pipeline job to (CONTRACTAMT, the portal signature, a signed paper posted ask this): Approved —
   Active only when work is already scheduled on it (or it is already further) */
function signedStage(p){
  if (p != null && typeof p !== 'object') p = projById(p);
  if (p && (rankOf(p) >= 3 || skip(p))) return s(p.status);   /* further already, or imported / data-entry history: not moved */
  return p && workOf(p).length && !hazBlocked(p) ? 'active' : 'approved';
}

/* ── the job's price: the same order as the Projects list's "Est. $X" ── */
function counted(p){ try { return typeof W._gcCountsAsContract === 'function' ? !!W._gcCountsAsContract(p) : false; } catch (e) { return false; } }
function bidOf(p){ try { return typeof W._gcJobBid === 'function' ? W._gcJobBid(p) : null; } catch (e) { return null; } }
function price(p){
  if (p != null && typeof p !== 'object') p = projById(p);
  if (!p) return { amount: 0, kind: '' };
  var c = curContract(p), cnt = counted(p), sg = sigOf(p);
  if (cnt && c > 0) return { amount: c, kind: 'contract', signed: true, counted: true };
  if (sg && sg.amount > 0 && !(c > 0)) return { amount: sg.amount, kind: 'signed', signed: true, counted: cnt, file: sg.file };
  var b = bidOf(p), pl = null;
  if (!(num(p.estValue) > 0) && !(b && num(b.amount) > 0)) { try { pl = W._gcCAmt && W._gcCAmt.plan ? W._gcCAmt.plan(p) : null; } catch (e) { pl = null; } }
  var a = num(p.estValue) || (b && num(b.amount)) || (pl && pl.est && num(pl.est.amount)) || c || 0;
  return { amount: r2(a), kind: a > 0 ? 'estimate' : '', signed: !!sg, counted: false, est: b };
}

/* ── doing it ── */
var S = { busy: false, again: false, runs: 0, moves: [], errs: 0, sched: null, sig: '' };
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
async function apply(o){
  var p = projById(o.pid); if (!p) return false;
  var now = plan(p); if (!now || now.to !== o.to || !!now.fill !== !!o.fill) return false;   /* the job changed meanwhile */
  var at = nowIso(), patch = {}, notes = [];
  if (o.to) {
    patch.status = o.to; patch.statusChangedAt = at;
    patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: o.to, at: at, why: o.why, by: 'auto' }]).slice(-30);
    notes.push('🔄 Stage moved automatically: ' + label(p.status) + ' → ' + label(o.to) + ' — ' + o.why);
    if (TO_RANK[o.to] >= 2 && !s(p.soldAt)) { var sg = sigOf(p); if (sg) patch.soldAt = s(sg.at) || at; }
    if (o.dates) { if (o.dates.startDate) patch.startDate = o.dates.startDate; if (o.dates.endDate && !ymd(p.endDate)) patch.endDate = o.dates.endDate; }
  }
  if (o.fill) {
    var x = o.fill, id = 'cl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    patch.contract = x.amount;
    patch.contractFrom = { kind: x.estId ? 'estimate' : 'signed', file: x.file, estId: x.estId, amount: x.amount, at: at, by: 'CRM (automatic)', signedAt: x.signedAt || at, via: 'autostage' };
    if (!s(p.contractSignedAt)) patch.contractSignedAt = x.signedAt || at;
    patch.contractLog = arr(p.contractLog).slice(-40).concat([{ id: id, at: at, by: 'CRM (automatic)', how: 'signed', why: 'auto: ' + x.why,
      src: { kind: x.estId ? 'estimate' : 'signed', file: x.file, docId: '', estId: x.estId, rid: '', amount: x.amount, signedAt: x.signedAt, signedBy: '' },
      was: wasOf(p),
      now: { contract: x.amount, status: o.to || s(p.status) } }]);
    notes.push('💵 Contract set automatically to ' + money(x.amount) + ' — ' + x.why);
  }
  patch.activity = arr(p.activity).concat(notes.map(function(t){ return { at: at, by: 'CRM (automatic)', type: 'auto', text: t }; })).slice(-200);
  var ok = await patchJob(o.pid, patch, o.to ? 'automatic stage: ' + o.to : 'contract from the signed estimate');
  if (ok) S.moves.push({ pid: o.pid, job: s(p.name), from: s(p.status), to: o.to, why: o.why, fill: o.fill ? o.fill.amount : 0, at: at });
  return ok;
}
/* what ↩ Undo of the fill goes back to: before the signing that just moved the job out of the pipeline (the signed paper's own
   record, or the automatic move in statusLog) — so Undo puts the job back where it was, like CONTRACTAMT's / SIGNBOTH's fills */
function wasOf(p){
  var w = { contract: curContract(p), status: s(p.status), estValue: num(p.estValue) || 0, contractFrom: p.contractFrom || null, contractSignedAt: s(p.contractSignedAt), soldAt: s(p.soldAt), contractStatus: s(p.contractStatus) };
  if (rankOf(p) < 2) return w;
  var ps = p.paperSigned && p.paperSigned.contract;
  if (ps && !ps.undone && ps.was && typeof ps.was === 'object' && rankOf(ps.was) >= 0 && rankOf(ps.was) < 2) return Object.assign(w, ps.was, { estValue: w.estValue });
  var L = arr(p.statusLog), x = L[L.length - 1];
  if (x && x.by === 'auto' && low(x.to) === low(p.status) && rankOf({ status: x.from }) >= 0 && rankOf({ status: x.from }) < 2) {
    w.status = s(x.from); w.contractStatus = ''; w.contractSignedAt = ''; w.soldAt = '';
  }
  return w;
}
function paused(){ try { var st = W._gcPause && W._gcPause.state(); return !!(st && st.paused); } catch (e) { return false; } }
async function run(reason){
  if (S.busy) { S.again = true; return []; }
  if (!mayRun() || paused() || typeof W._gcxPatchJob !== 'function') return [];
  S.busy = true; S.runs++; PASS = null; var done = [];
  try {
    var L = projects().map(function(p){ return plan(p); }).filter(Boolean);
    for (var i = 0; i < L.length; i += 25) { var part = L.slice(i, i + 25), ok = await Promise.all(part.map(function(o){ return apply(o).catch(function(e){ S.errs++; warn(e); return false; }); })); part.forEach(function(o, k){ if (ok[k]) done.push(o); }); PASS = null; }   /* patch JOBCALM: 25 jobs, one write */
  } catch (e) { S.errs++; warn(e); }
  finally { S.busy = false; S.lastRun = nowIso(); S.reason = s(reason); if (S.again) { S.again = false; later(); } }
  return done;
}
/* one run shortly after a change (a save of the estimates / the schedule / the jobs); local only — never a repeating timer */
var T = null;
function later(){ if (T) return; T = ST.call(W, function(){ T = null; run('change'); }, +W.__GC_AUTOSTAGE_WAIT__ || 1200); }
var KEYS = { estimates: 1, schedule: 1, projects: 1, gc_sign_requests: 1, projectDocs: 1 };
function hook(name){
  var f = W[name]; if (typeof f !== 'function') return false; if (f.__gcAS) return true;
  var w = function(k, v){ var r = f.apply(this, arguments); try { if (KEYS[k]) { if (k === 'schedule' && Array.isArray(v)) S.sched = v; if (BOOT.done) later(); } } catch (e) {} return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcAS = 1; W[name] = w; return true;
}

/* ── the job page: one estimate lookup with the Projects list ── */
function wrapBid(){
  var f = W._gcJobBid; if (typeof f !== 'function') return false; if (f.__gcAS) return true;
  var w = function(p){
    var r = f.apply(this, arguments);
    try {
      if (!p || typeof p !== 'object') return r;
      if (r && s(r.id)) { var e0 = estById(r.id); if (e0 && s(e0.pid) === s(p.id)) return r; }   /* the job's own estimate row */
      var L = linked(p).filter(function(e){ return e._isDraft !== true && estTotal(e) > 0; });
      L.sort(function(a, b){ return estAt(b).localeCompare(estAt(a)); });
      if (L[0]) return { amount: estTotal(L[0]), id: s(L[0].id), num: s(L[0].num || L[0].po), at: estAt(L[0]), name: s(L[0].name) };
      if (r) return r;
      if (num(p.estValue) > 0) { var ef = p.estimateFrom || {}; return { amount: r2(p.estValue), id: s(ef.estId), num: '', at: s(ef.at), name: s(ef.file) }; }
    } catch (e) { warn(e); }
    return r;
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcAS = 1; W._gcJobBid = w; return true;
}
function wrapEstList(){
  var f = W._gcEstJobList; if (typeof f !== 'function') return false; if (f.__gcAS) return true;
  var w = function(pid, fa){
    var r = f.apply(this, arguments);
    try {
      var p = projById(pid); if (!p || !Array.isArray(r)) return r;
      var have = {}; r.forEach(function(e){ if (e && e.id) have[s(e.id)] = 1; });
      var more = linked(p).filter(function(e){ return !have[s(e.id)]; });
      if (more.length) return r.concat(more);
    } catch (e) { warn(e); }
    return r;
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcAS = 1; W._gcEstJobList = w; return true;
}
/* Contract / Bid from the estimate · ⚠ No signed contract on file · no profit on an amount that is not a contract */
var AMBER = '#b45309', GREY = '#94a3b8', BLUE = '#2563eb';
function fixTiles(t, j, kt, ue){
  var p = projById(j && j.id) || j; if (!p || !Array.isArray(t)) return t;
  var fmt = typeof ue === 'function' ? ue : money, ktc = num(kt && kt.contract), r = rankOf(p), st = stOf(p), pr = price(p), cnt = counted(p);
  var ci = -1, bi = -1; t.forEach(function(x, i){ if (!x) return; if (ci < 0 && /^Contract/.test(s(x.l))) ci = i; if (bi < 0 && /^Bid \/ Estimate/.test(s(x.l))) bi = i; });
  var atWork = !gone(p) && (r >= 2 || REAL.test(st));
  if (atWork && !(ktc > 0) && pr.amount > 0) {
    var tile = { l: 'Contract / Bid', v: fmt(pr.amount), h: pr.signed ? 'from signed estimate' : 'from estimate · not counted', c: pr.signed ? undefined : BLUE };
    if (ci >= 0) t[ci] = tile; else t.unshift(tile);
    if (bi >= 0) t.splice(bi, 1);   /* the price is in the Contract / Bid tile */
  } else if ((r === 0 || r === 1) && pr.amount > 0) {
    if (bi >= 0 && (t[bi].v === '—' || !t[bi].v)) t[bi] = Object.assign({}, t[bi], { v: fmt(pr.amount), h: 'not a contract yet' });
    else if (bi < 0) t.splice(ci >= 0 ? ci + 1 : 0, 0, { l: 'Bid / Estimate', v: fmt(pr.amount), h: 'not a contract yet' });
    if (ci >= 0 && !(ktc > 0) && !cnt) t[ci] = { l: 'Contract', v: 'No contract yet', c: GREY };
  }
  if (!(ktc > 0) && !cnt) t.forEach(function(x, i){ if (x && (x.l === 'Profit' || x.l === 'Margin') && x.v !== '—') t[i] = Object.assign({}, x, { v: '—', c: undefined, h: 'no signed contract' }); });
  if (atWork && !history(p) && !cnt && !t.some(function(x){ return x && x.gcNoSigned; })) t.push({ l: 'Contract status', v: '⚠ No signed contract on file', c: AMBER, gcNoSigned: true });
  return t;
}
function wrapTiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function') return false; if (f.__gcAS) return true;
  var w = function(j, kt, ue){ var t = f.apply(this, arguments); try { t = fixTiles(t, j, kt, ue); } catch (e) { warn(e); } return t; };
  for (var k in f) { if (k.slice(0, 2) === '__') w[k] = f[k]; }   /* TILEDUP: the inner wrappers' markers stay visible */
  w.__gcAS = true; W._gcJobMoneyTiles = w; return true;
}
/* money: the signed estimate's amount when the job has no contract amount (P&L revenue, commissions, the totals) */
function wrapAcct(){
  var a = W._gcAcctContract, b = W._gcAcctTotal; if (typeof a !== 'function' || typeof b !== 'function') return false;
  if (!a.__gcAS) { var wa = function(p){ var v = a.apply(this, arguments); try { if (!(num(v) > 0)) { var q = p != null && typeof p !== 'object' ? projById(p) : p; if (q && !(curContract(q) > 0) && counted(q)) { var x = signedAmount(q); if (x > 0) return x; } } } catch (e) { warn(e); } return v; }; wa.__gcAS = 1; W._gcAcctContract = wa; }
  if (!b.__gcAS) { var wb = function(p){ var v = b.apply(this, arguments); try { if (!(num(v) > 0)) { var q = p != null && typeof p !== 'object' ? projById(p) : p; if (q && !(curContract(q) > 0) && counted(q)) { var x = signedAmount(q); if (x > 0) { var co = 0; try { if (W._gcDashMoney) W._gcDashMoney.approvedCOs([q]).forEach(function(c){ co += W._gcDashMoney.coAmt(c); }); } catch (e2) {} return r2(x + co); } } } } catch (e) { warn(e); } return v; }; wb.__gcAS = 1; W._gcAcctTotal = wb; }
  return true;
}

/* ── start: once when the CRM has loaded (bounded tries; this page only, no cloud request), then on the change events ── */
var BOOT = { n: 0, done: false };
function boot(){
  BOOT.n++;
  var ok = [wrapBid(), wrapEstList(), wrapTiles(), wrapAcct(), hook('idbSet'), hook('_gcApplySync'), hook('_supaUpsert')].every(Boolean);
  if (!BOOT.done && myEmail() && projects().length && typeof W._gcxPatchJob === 'function') {
    BOOT.done = true;
    ST.call(W, function(){ run('load'); }, W.__GC_AUTOSTAGE_DELAY__ != null ? +W.__GC_AUTOSTAGE_DELAY__ : 6000);
  }
  if ((!ok || !BOOT.done) && BOOT.n < 120) ST.call(W, boot, 1000);
}
W._gcAutoStage = {
  plan: plan, price: price, signedStage: signedStage, signed: sigOf, signedAmount: signedAmount, signedEst: signedEst, unsignedNew: unsignedNew, linked: linked, work: workOf, isWork: isWork,
  /* the job page's Financial Summary: the price (not a contract) / no profit on it; null = the page's own value */
  summary: function(j, ue, k){ try { var p = projById(j && j.id) || j; if (!p || gone(p) || counted(p)) return null; if (k === 'profit') return '—'; var pr = price(p); if (!(pr.amount > 0)) return null; return (typeof ue === 'function' ? ue(pr.amount) : money(pr.amount)) + (pr.signed ? ' (from signed estimate)' : ' (from estimate — not signed)'); } catch (e) { warn(e); return null; } },
  rank: rankOf, skip: skip, history: history, mayRun: mayRun, run: function(why){ return run(why || 'console'); }, fixTiles: fixTiles,
  why: function(id){ var p = projById(id); return p ? { status: s(p.status), plan: plan(p), price: price(p), signed: sigOf(p), work: workOf(p).length, estimates: linked(p).map(function(e){ return s(e.id); }) } : null; },
  last: function(){ return { runs: S.runs, moves: S.moves.slice(-40), errs: S.errs, lastRun: S.lastRun, reason: S.reason }; }
};
ST.call(W, boot, 300);
try { console.log('[GC] Stages move by themselves, forward only (patch AUTOSTAGE) — _gcAutoStage.why(id)'); } catch (e) {}
})();
</script>
