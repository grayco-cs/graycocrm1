/* ═══ patch AWARDSUB (owner 12/3) ══════════════════════════════════════════════════════════════════════════════════════════
   "Yes, add awarded subs to the job automatically." · "We can accept bids, but that doesn't mean award. When we win the job, it will
   automatically award the selected bid." · "For large jobs with estimates in the CRM with line items, I want to select the sub if possible
   for the trades. It's not required but it helps."
   ONE SOURCE PER JOB + TRADE: project.tradeSubs[<trade key>] = { trade, subId, name, from: 'bid' | 'estimate', amount?, bidKey?, jobId?,
     estSubId? (an estimate pick the selected bid overrode), appliedAt?, rowId?, revertedAt? }. Staff only — never on a customer document
     (the estimate's lines are not touched; proposals / PDFs / the customer portal never read it).
   · SELECTED (not awarded): the bid site's Accept (bid-hub awards[].selected), or the Estimate Builder's "Sub" pick per trade. Nothing
     goes on project.subs; the sub hears only what the bid site already sends.
   · AWARDED: (a) the CRM's 🏆 Award (explicit, at once); (b) the job WON (status approved / active / contract …): every selected sub
     is awarded — bid-hub op award auto:true (no e-mail), then the shared add (window._gcSubJobs.applyAdd: status Awarded, trade,
     bidAmt, subId by id → portalAliases → exact company name, never a near match; a bidder not in Subs gets a record "added from bid
     award"), then "You've been added to <job>" (portal-access s-job-added: subs only, weekdays, ⏸ data-entry mode). A bid selected
     after the win is awarded on the next bid-hub sync. A won job's sub package with no selection → ONE notice to the PM.
   · The job LOST / cancelled before work starts → the auto-awarded rows are archived (Removed, removedBy 'award cancelled'), the bids
     go back to Selected, the PM is told. An award taken off → the row is archived. Nothing is deleted.
   · The bid is stamped appliedToJob (bid-hub op applied) → applied once. A bid job with no CRM job → an office To-Do with a job picker.
   Runs in a signed-in staff browser: on the 🏗 Bid portal's own bid-jobs load (no new timer), and when a job's status changes here.
   Console: window._gcAwardSub.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var W = window, D = document;
if (W._gcAwardSub) return;
var MARK = '__GC_PATCH_AWARDSUB__';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function dayTxt(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function lsGet(k, d){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function crm(){ return W._crm || {}; }
function SJ(){ return W._gcSubJobs || null; }
function HB(){ return W._gcSubHub || null; }
function projects(){ return arr(crm().projects); }
function proj(pid){ pid = s(pid); return pid ? projects().filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function me(){ try { var h = HB(); if (h && h.me) return s(h.me()); } catch (e) {} try { return s(W.__GC_AUTH__.email()); } catch (e) { return 'GrayCo'; } }
function toast(m, bad){ try { var h = HB(); if (h && h.toast) return h.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 120) LOG.shift(); }
function warn(e){ try { console.warn('[GC AWARDSUB]', e && e.message || e); } catch (x) {} }
function hub(path, body){
  var S = W._gcSys; if (S && S.fn) return S.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}

/* ── who (roles, never names) ── */
var ME = null;   /* the bid portal's own answer: { canPublic } — an admin or an estimator awards */
function canStaff(){ var j = SJ(); try { return !!(j && j.canStaff && j.canStaff()); } catch (e) { return false; } }
function canAward(){ if (ME) return !!ME.canPublic; try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }

/* ── the job's state ── */
var WON_RX = /^(approved|won|active|contract|signed|awarded|in[ _-]?progress)/i, LOST_RX = /^(lost|cancel)/i, CLOSED_RX = /^(complete|closed|archiv|void|deleted|lost|cancel|dead)/i;
function isWon(p){ return !!p && !p.deleted && WON_RX.test(s(p.status)); }
function started(p){ return (parseFloat(p && (p.pct != null ? p.pct : p.progress)) || 0) > 0 || arr(p && p.statusLog).some(function(x){ return x && /^(active|in[ _-]?progress)/i.test(s(x.to)); }); }
function isReverted(p){ return !!p && LOST_RX.test(s(p.status)) && !started(p); }
var SEENWON = lsGet('gc_awardsub_won', {});
function wonAt(p){
  var t = 0; arr(p.statusLog).forEach(function(x){ if (x && WON_RX.test(s(x.to))) { var v = Date.parse(s(x.at || x.when)); if (isFinite(v) && v > t) t = v; } });
  [p.wonAt, p.contractSignedAt, p.signedAt, SEENWON[s(p.id)]].forEach(function(v){ var x = Date.parse(s(v)); if (isFinite(x) && x > t) t = x; });
  return t;
}
function recentWin(p){ var t = wonAt(p); return !!t && Date.now() - t < 30 * 864e5; }

/* ── trades ── */
function tkey(t){ return low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
var NOT_TRADE = /^(general|sub|subs|travel|misc|other)$/i;
function tradeSubs(p){ var o = p && p.tradeSubs; return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }

/* ── the sub: id → portalAliases → exact company name (never a near match) ── */
var CREATED = [];
function recs(){ var seen = {}; return arr(crm().subs).concat(arr(crm().vendors), CREATED).filter(function(r){ if (!r || !r.id || seen[r.id] || r.deleted) return false; seen[r.id] = 1; return true; }); }
function recById(id){ id = s(id); return id ? recs().filter(function(r){ return s(r.id) === id; })[0] || null : null; }
function aliasIds(r){ var j = SJ(); try { if (j && j.aliasIds) return j.aliasIds(r).map(s); } catch (e) {} return [s(r.id)].concat(arr(r.portalAliases).map(s)); }
function preferCrm(r){
  if (!r || !/^SBP/.test(s(r.id))) return r;
  var ids = aliasIds(r); return recs().filter(function(x){ return ids.indexOf(s(x.id)) > -1 && !/^SBP/.test(s(x.id)); })[0] || r;
}
function normCo(v){ return low(v).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim(); }
function resolveSub(a){
  var r = s(a.crmSubId) && recById(a.crmSubId); if (r) return { sb: preferCrm(r), how: 'id' };
  var sbp = s(a.sbp), uid = s(a.userId);
  var hits = recs().filter(function(x){ return (sbp && (s(x.id) === sbp || arr(x.portalAliases).map(s).indexOf(sbp) > -1)) || (uid && s(x.bidPortalUserId) === uid); }).map(preferCrm);
  var uniq = []; hits.forEach(function(x){ if (!uniq.some(function(u){ return u === x || aliasIds(u).indexOf(s(x.id)) > -1; })) uniq.push(x); });
  if (uniq.length === 1) return { sb: uniq[0], how: 'alias' };
  var n = normCo(a.company); if (n) {
    var c = CREATED.filter(function(x){ return normCo(x.company || x.name) === n; })[0]; if (c) return { sb: c, how: 'name' };
    var j = SJ(), ex = null; try { ex = j && j.exactSub ? j.exactSub(a.company) : null; } catch (e) {}
    if (ex) return { sb: preferCrm(ex), how: 'name' };
  }
  return null;
}
/* a bidder not in the Subs list: a record from the bid's company + contact, marked for the office to get the W-9 / COI */
function createSub(a, key, jobId){
  var at = nowIso(), email = low(a.email);
  var rec = { id: 'SUB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: s(a.company) || s(a.name) || 'Sub', company: s(a.company), contact: s(a.name),
    email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) ? email : '', phone: s(a.phone), trade: s(a.trade), trades: s(a.trade) ? [s(a.trade)] : [], isSub: true, cat: 'Sub', status: 'Active',
    w9: false, coi: false, addedFrom: 'bid award', addedFromBid: { key: s(key), jobId: s(jobId), at: at }, papersNeeded: ['W-9', 'COI'],
    notes: 'Added from bid award — the office completes the W-9 / COI.', portalAliases: s(a.sbp) ? [s(a.sbp)] : [], bidPortalUserId: s(a.userId), createdAt: at, createdBy: me() };
  CREATED.push(rec);
  try { if (typeof W._setVendors === 'function') W._setVendors(function(prev){ prev = arr(prev); return prev.some(function(x){ return x && x.id === rec.id; }) ? prev : prev.concat([rec]); }); } catch (e) { warn(e); }
  later(function(){
    try { var l = arr(crm().vendors); if (!l.some(function(x){ return x && x.id === rec.id; })) l = l.concat([rec]);
      W.__GC_MANUAL_SAVE__ = true; var f = W._supaUpsertNow || W._supaUpsert; if (f) f('vendors', l); if (W.idbSet) W.idbSet('vendors', l); } catch (e) { warn(e); }
    later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 2500);
  }, 300);
  log('sub-created', { id: rec.id, key: key });
  return rec;
}

/* ── project writes (the one save: saveProjects(…, {person:true})) ── */
function saveP(pid, fn){
  var h = HB(); if (!h || !h.saveProjects) return Promise.resolve(false);
  var o = {}; o[pid] = fn; return h.saveProjects(o, { person: true }).then(function(){ return true; }, function(e){ warn(e); return false; });
}
/* the sub on the job, Awarded: o = { trade, amount, key, jobId, from, auto, via } → { res, rowId } */
function putOnJob(pid, sb, o){
  var j = SJ(); if (!j || !j.applyAdd) return Promise.resolve(null);
  var res = null, rowId = '';
  return saveP(pid, function(q){
    res = j.applyAdd(q, sb, o.trade, { via: o.via, by: me(), status: 'Awarded' });
    var i = q.subs.findIndex(function(r){ return j.rowIs(r, sb) && !j.isRemoved(r); }); if (i < 0) return;
    var r = Object.assign({}, q.subs[i]);
    r.status = 'Awarded'; if (!s(r.subId)) r.subId = s(sb.id); if (s(o.trade)) r.trade = s(o.trade);
    if (o.amount != null && o.amount !== '' && isFinite(+o.amount) && +o.amount > 0) r.bidAmt = String(+o.amount);
    r.award = { key: s(o.key), jobId: s(o.jobId), from: o.from || 'bid', auto: !!o.auto, at: nowIso(), by: me() };
    if (o.extra && typeof o.extra === 'object') Object.assign(r, o.extra);   /* patch PHOTOSHARE: awarded from 📷 Photos (awardVia, photoShare) */
    q.subs[i] = r; rowId = s(r.id);
  }).then(function(ok){
    if (!ok) return null;
    log('on-job', { pid: pid, subId: sb.id, res: res, key: o.key, auto: !!o.auto });
    if (res === 'added' || res === 'restored') { try { j.added(pid, s(sb.id)); } catch (e) { warn(e); } }   /* "You've been added to <job>" */
    return { res: res, rowId: rowId };
  });
}
function archiveRows(pid, key, rowId){
  var j = SJ(), n = 0; if (!j) return Promise.resolve(0);
  return saveP(pid, function(q){ q.subs = arr(q.subs).map(function(r){ if (!j.isRemoved(r) && ((key && r.award && s(r.award.key) === key) || (rowId && s(r.id) === rowId))) { n++; return j.archive(r, 'award cancelled'); } return r; }); })
    .then(function(){ log('archived', { pid: pid, key: key, n: n }); return n; });
}
function notifyPm(p, title, body){
  var pm = s(p && p.pm); log('pm-notice', { pid: s(p && p.id), title: title });
  if (!pm || typeof W._gcNotify !== 'function') return;
  try { W._gcNotify(pm, { kind: 'job', link: '#projects', title: title, body: body || '' }); } catch (e) { warn(e); }
}
/* once per job + what: remembered on the job (awardSubNotes) */
function onceNote(p, k, title, body, kind){   /* patch AWARDLIC */
  var notes = (p && p.awardSubNotes) || {}; if (notes[k]) return Promise.resolve(false);
  return saveP(s(p.id), function(q){ q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); q.awardSubNotes[k] = nowIso(); }).then(function(ok){ if (ok) notifyPm(p, title, body, kind); return ok; });
}
/* patch AWARDLIC: a licensed trade with no license on file is not awarded — the PM is told once; the next look after the license is on file awards it */
function licGap(rs, trade){   /* '' = fine · else the trade's name (the CRM's own license list; one of the sub's records holding it is enough) */
  try { var T = W._gcTrades, V = W._gcTradesVocab || undefined; if (!T || !T.licMissing) return ''; var t = T.split([s(trade)]), m = [];
    for (var i = 0; i < rs.length; i++) { m = T.licMissing(t, rs[i] || {}, undefined, V); if (!m.length) return ''; } return m.length ? T.licLabel(m, 'en', V) : ''; } catch (e) { return ''; }
}
function licNote(pid, key, who, what){ var p = proj(pid); return onceNote(p, 'lic:' + key, s(p && p.name) + ' won — ' + who + ' is NOT awarded: no license on file for ' + what, 'Get their state license (number + file) on their Subs record. The award goes through by itself once it is on file.', 'jobstatus').then(function(){ return null; }); }

/* ── the bid: stamps on the bid hub ── */
function stamp(jobId, a, state, o){
  o = o || {};
  return hub('bid-hub', { op: 'applied', jobId: jobId, source: a.source, id: a.id, state: state, pid: o.pid, rowId: o.rowId, auto: !!o.auto }).then(function(r){ log('stamp', { key: a.source + ':' + a.id, state: state }); return r; }, function(e){ warn(e); return null; });
}
function sbp(email){ email = low(email); return email ? 'SBP' + email.replace(/[^a-z0-9]+/g, '').slice(0, 24) : ''; }
function fromBid(b){ b = b || {}; return { source: s(b.source) || 'portal', id: s(b.id), company: s(b.company), name: s(b.sub || b.name), email: low(b.email), phone: s(b.phone), trade: s(b.trade),
  amount: b.amount, crmSubId: s(b.crmSubId), userId: s(b.userId), sbp: s(b.sbp) || sbp(b.email), applied: b.applied || null, selected: !!b.selected, awarded: !!b.awarded, auto: !!b.auto }; }
function subFor(a, key, jobId){ var r = resolveSub(a); return r ? r.sb : createSub(a, key, jobId); }
/* 🏆 an explicit award (or a won job's auto award) → on the job + stamped */
function awardTo(pid, a, jobId, auto){
  var key = a.source + ':' + a.id, sb = subFor(a, key, jobId);
  return putOnJob(pid, sb, { trade: a.trade, amount: a.amount, key: key, jobId: jobId, from: 'bid', auto: auto, via: auto ? 'bid award (job won)' : 'bid award' }).then(function(x){
    if (!x) return null;
    return stamp(jobId, a, 'applied', { pid: pid, rowId: x.rowId, auto: auto }).then(function(){ return x; });
  });
}
function manual(pid, b, jobId){
  pid = s(pid); if (!pid || !b || !proj(pid)) return Promise.resolve(null);
  if (!isWon(proj(pid))) return noteSelection(pid, fromBid(b), s(jobId)) || Promise.resolve(null);   /* patch AWARDWON: not won → only the job's pick for that trade */
  return awardTo(pid, fromBid(b), s(jobId), false).then(function(x){ if (x) toast(x.res === 'already' ? '👷 Already on the job — row updated (Awarded)' : '👷 On the job — it is in their sub portal'); return x; });
}
/* ↩ award taken off → the row archived */
function unaward(jobId, b){
  var a = fromBid(b), key = a.source + ':' + a.id, pid = s(a.applied && a.applied.pid);
  if (!pid) { try { var r = W._gcBidEst && W._gcBidEst.resolve ? W._gcBidEst.resolve(jobId) : null; pid = s(r && r.pid); } catch (e) {} }
  if (!pid || !proj(pid)) return Promise.resolve(0);
  return archiveRows(pid, key, s(a.applied && a.applied.rowId)).then(function(n){ return stamp(jobId, a, 'cancelled').then(function(){ return n; }); });
}

/* ── the bid portal's jobs (op jobs=1 + awards) → selections, wins, reverts, cancels ── */
var JOBS = { at: 0, list: [] }, UNLINKED = lsGet('gc_awardsub_unlinked', {}), BUSY = null;
function pidOf(j){
  var pid = s(j.crmProjectId); if (pid && proj(pid)) return pid;
  var hits = projects().filter(function(p){ return p && s(p.bidJobId) === s(j.id) && !p.deleted; }); return hits.length === 1 ? s(hits[0].id) : (pid || '');
}
function packagesOf(p){
  var out = {}; JOBS.list.forEach(function(j){ if (pidOf(j) !== s(p.id)) return; s(j.trades).split(/\s*[,;]\s*/).forEach(function(t){ if (s(t)) out[tkey(t)] = s(t); }); });
  estPackages(s(p.id)).forEach(function(x){ out[tkey(x.trade)] = out[tkey(x.trade)] || x.trade; });
  return out;
}
function onJobs(list, me0){
  if (me0) ME = me0;
  JOBS = { at: Date.now(), list: arr(list) };
  if (!canAward() || !projects().length || !SJ()) return Promise.resolve(null);
  if (BUSY) return BUSY;
  BUSY = run().then(function(r){ BUSY = null; return r; }, function(e){ BUSY = null; warn(e); return null; });
  return BUSY;
}
function run(){
  var steps = [], unl = {}, done = { won: 0, reverted: 0, cancelled: 0, explicit: 0, selected: 0 };
  JOBS.list.forEach(function(j){
    var aw = arr(j.awards); if (!aw.length || j.deleted) return;
    var pid = pidOf(j), p = proj(pid);
    if (pid && !p) return;   /* linked to a job this computer has not loaded */
    if (!p) {
      var open = aw.filter(function(a){ return a.selected || (a.awarded && !(a.applied && !a.applied.revertedAt && !a.applied.cancelledAt)); });
      if (open.length) unl[s(j.id)] = { jobId: s(j.id), title: s(j.title) || 'Bid job', trades: open.map(function(a){ return s(a.trade); }).filter(Boolean).slice(0, 6), awarded: open.some(function(a){ return a.awarded; }), at: nowIso() };
      return;
    }
    aw.forEach(function(a0){
      var a = fromBid(a0), key = a.source + ':' + a.id, ap = a.applied, live = !!(ap && !ap.revertedAt && !ap.cancelledAt);
      if (a.awarded && !a.auto && !isWon(p)) { steps.push(function(){ return noteSelection(pid, a, s(j.id)); }); return; }   /* patch AWARDWON: awarded before we won (an older one) → on the job when it is won */
      if (a.awarded && !a.auto) {   /* 🏆 GrayCo's explicit award: on the job once */
        if (!live && !CLOSED_RX.test(s(p.status))) steps.push(function(){ done.explicit++; return awardTo(pid, a, s(j.id), false); });
        return;
      }
      if (a.awarded && a.auto) {   /* awarded because the job was won */
        if (live && isReverted(proj(pid))) steps.push(function(){ done.reverted++; return revertBid(pid, a, s(j.id)); });
        return;
      }
      if (a.selected) {
        steps.push(function(){ return noteSelection(pid, a, s(j.id)); });
        if (isWon(p) && !live) steps.push(function(){ done.won++; return autoAward(pid, a, s(j.id)); });
        else if (isWon(p) && live && !hasRow(p, key)) steps.push(function(){ done.healed = (done.healed || 0) + 1; var sb = subFor(a, key, s(j.id)); return putOnJob(pid, sb, { trade: a.trade, amount: a.amount, key: key, jobId: s(j.id), from: 'bid', auto: true, via: 'bid award (job won)' }); });   /* a save that lost the row (another computer's older copy) */
        return;
      }
      if (live) steps.push(function(){ done.cancelled++; return archiveRows(pid, key, s(ap.rowId)).then(function(){ return stamp(s(j.id), a, 'cancelled'); }).then(function(){ return dropSelection(pid, key); }); });   /* Accept / award taken off */
    });
  });
  UNLINKED = unl; lsSet('gc_awardsub_unlinked', unl);
  var chain = Promise.resolve();
  steps.forEach(function(f){ chain = chain.then(function(){ return Promise.resolve(f()).catch(warn); }); });
  return chain.then(function(){ return sweepAll(); }).then(function(){ log('run', done); return done; });
}
function hasRow(p, key){ return arr(p && p.subs).some(function(r){ return r && r.award && s(r.award.key) === key; }); }
function autoAward(pid, a, jobId){
  var p = proj(pid);
  return hub('bid-hub', { op: 'award', jobId: jobId, source: a.source, id: a.id, on: true, auto: true, notifyOthers: false /* patch AWARDWON: the server e-mails the award that waited */, trade: a.trade, po: s(p && (p.autoPO || p.po)) }).then(function(){
    return awardTo(pid, a, jobId, true);
  }).then(function(x){
    if (!x) return null;
    return saveP(pid, function(q){ var T = Object.assign({}, tradeSubs(q)), k = tkey(a.trade); if (T[k] && s(T[k].bidKey) === a.source + ':' + a.id) { T[k] = Object.assign({}, T[k], { appliedAt: nowIso(), rowId: x.rowId }); delete T[k].revertedAt; q.tradeSubs = T; } }).then(function(){ return x; });
  }, function(e){ warn(e); var lm = /No license on file for ([^.]+)\./.exec(s(e && e.message)); return lm ? licNote(pid, a.source + ':' + a.id, s(a.company) || s(a.name) || 'the selected sub', lm[1]) : null; });   /* patch AWARDLIC */
}
function revertBid(pid, a, jobId){
  var key = a.source + ':' + a.id;
  return hub('bid-hub', { op: 'award', jobId: jobId, source: a.source, id: a.id, on: false, keepSelected: true }).then(function(){
    return archiveRows(pid, key, s(a.applied && a.applied.rowId));
  }).then(function(){ return stamp(jobId, a, 'reverted'); }).then(function(){
    var p = proj(pid); return saveP(pid, function(q){ var T = Object.assign({}, tradeSubs(q)), k = tkey(a.trade); if (T[k] && s(T[k].bidKey) === key) { T[k] = Object.assign({}, T[k], { revertedAt: nowIso() }); delete T[k].appliedAt; q.tradeSubs = T; } })
      .then(function(){ return revertNote(p, a.trade); });
  }, function(e){ warn(e); });
}
var REVN = {};
function revertNote(p, trade){
  if (!p) return; var k = s(p.id); REVN[k] = REVN[k] || []; if (trade) REVN[k].push(trade);
  return onceNote(p, 'revert:' + s(p.status) + ':' + (wonAt(p) || 0), s(p.name) + ' is ' + low(p.status) + ' — the auto-awarded subs were taken off (bids back to Selected)', REVN[k].join(', '));
}
/* a selected bid → the job's one selection for that trade (it wins over an estimate pick; the PM hears once when they differ) */
function noteSelection(pid, a, jobId){
  var p = proj(pid); if (!p) return null;
  var k = tkey(a.trade); if (!k) return null;
  var key = a.source + ':' + a.id, cur = tradeSubs(p)[k], r = resolveSub(a), subId = r ? s(r.sb.id) : '', name = s(a.company) || s(a.name);
  if (cur && cur.from === 'bid' && s(cur.bidKey) === key && s(cur.subId) === subId) return null;
  var conflict = cur && cur.from === 'estimate' && s(cur.subId) && s(cur.subId) !== subId && (!subId || !r || aliasIds(r.sb).indexOf(s(cur.subId)) < 0);
  return saveP(pid, function(q){
    var T = Object.assign({}, tradeSubs(q)), c = T[k];
    var e = { trade: s(a.trade), subId: subId, name: name, from: 'bid', bidKey: key, jobId: s(jobId), amount: a.amount != null && a.amount !== '' ? +a.amount : null, at: nowIso(), by: me() };
    if (c && c.from === 'estimate') { e.estSubId = s(c.subId); e.estName = s(c.name); }
    else if (c && c.estSubId) { e.estSubId = c.estSubId; e.estName = c.estName; }
    if (c && c.appliedAt && s(c.bidKey) === key) { e.appliedAt = c.appliedAt; e.rowId = c.rowId; }
    T[k] = e; q.tradeSubs = T;
  }).then(function(){
    if (conflict) return onceNote(proj(pid), 'conflict:' + k + ':' + key, s(p.name) + ': the selected bid for ' + s(a.trade) + ' (' + name + ') wins over the estimate pick (' + s(cur.name) + ')', 'The bid hub\'s selection is the one awarded when the job is won.');
  });
}
function dropSelection(pid, key){
  var p = proj(pid); if (!p) return null;
  var hit = Object.keys(tradeSubs(p)).filter(function(k){ return s(tradeSubs(p)[k].bidKey) === key; }); if (!hit.length) return null;
  return saveP(pid, function(q){ var T = Object.assign({}, tradeSubs(q)); hit.forEach(function(k){ var c = T[k]; if (!c) return; if (s(c.estSubId)) T[k] = { trade: c.trade, subId: c.estSubId, name: c.estName, from: 'estimate', at: nowIso(), by: me() }; else delete T[k]; }); q.tradeSubs = T; });
}

/* ── the estimate: sub packages and the chosen estimate ── */
function estimatesOf(pid){ var L = arr(W._gcEstimatesState); if (!L.length) L = arr(crm().estimates); return L.filter(function(e){ return e && s(e.pid || e.projectId) === s(pid) && !e.deleted; }); }
function chosenEst(pid){
  var L = estimatesOf(pid); if (!L.length) return null;
  try { var EG = W._gcESTGROUP; if (EG && EG.pickFrom) { var c = EG.pickFrom(L, proj(pid)); if (c) return c; } } catch (e) {}
  return L.slice().sort(function(a, b){ return s(b.savedAt || b.updatedAt || b.date).localeCompare(s(a.savedAt || a.updatedAt || a.date)); })[0];
}
function lineTrade(l){ var c = s(l && l.cat); if (c && !NOT_TRADE.test(c)) return c; return s(l && l.bidRef && l.bidRef.trade) || (l && l.type === 'sub' ? s(l.desc).split(/\s+[-—–:]\s+/)[0].slice(0, 40) : ''); }
function subCost(lines, trade){ var k = tkey(trade), t = 0, any = false; arr(lines).forEach(function(l){ if (l && l.type === 'sub' && tkey(lineTrade(l)) === k) { any = true; t += num(l.cost) * (parseFloat(l.qty) || 1); } }); return any && t > 0 ? Math.round(t * 100) / 100 : null; }
function estPackages(pid){ var e = chosenEst(pid), seen = {}, out = []; arr(e && e.lines).forEach(function(l){ if (!l || l.type !== 'sub') return; var t = lineTrade(l), k = tkey(t); if (!k || seen[k]) return; seen[k] = 1; out.push({ trade: t, amount: subCost(e.lines, t) }); }); return out; }

/* ── a won / lost job: estimate picks awarded, the "no sub selected" notice, the revert ── */
function sweepAll(){
  if (!canStaff() || !SJ()) return Promise.resolve();
  var chain = Promise.resolve();
  projects().forEach(function(p){ if (p && (isWon(p) || isReverted(p))) chain = chain.then(function(){ return sweep(s(p.id)).catch(warn); }); });
  return chain;
}
function sweep(pid){
  var p = proj(pid); if (!p) return Promise.resolve();
  var T = tradeSubs(p), steps = [];
  if (isWon(p) && !CLOSED_RX.test(s(p.status))) {
    Object.keys(T).forEach(function(k){
      var c = T[k]; if (!c || c.from !== 'estimate' || !s(c.subId) || (c.appliedAt && !c.revertedAt)) return;
      var sb = recById(c.subId); if (!sb) return;
      var lg = licGap([sb, preferCrm(sb)], c.trade); if (lg) { steps.push(function(){ return licNote(pid, 'est:' + k + ':' + s(c.subId), s(sb.company) || s(sb.name) || 'the picked sub', lg); }); return; }   /* patch AWARDLIC */
      steps.push(function(){
        var e = chosenEst(pid), amt = subCost(e && e.lines, c.trade);   /* the sub's cost only when the line is a sub line */
        return putOnJob(pid, preferCrm(sb), { trade: c.trade, amount: amt, key: 'est:' + k, from: 'estimate', auto: true, via: 'estimate sub pick (job won)' }).then(function(x){
          if (!x) return; return saveP(pid, function(q){ var TT = Object.assign({}, tradeSubs(q)); if (TT[k]) { TT[k] = Object.assign({}, TT[k], { appliedAt: nowIso(), rowId: x.rowId }); delete TT[k].revertedAt; } q.tradeSubs = TT; });
        });
      });
    });
    if (recentWin(p)) {
      var pk = packagesOf(p), taken = {};
      Object.keys(T).forEach(function(k){ if (T[k] && (s(T[k].subId) || s(T[k].bidKey))) taken[k] = 1; });
      JOBS.list.forEach(function(j){ if (pidOf(j) === pid) arr(j.awards).forEach(function(a){ if (a.awarded || a.selected) taken[tkey(a.trade)] = 1; }); });
      arr(p.subs).forEach(function(r){ if (r && /^awarded|in progress|complete/i.test(s(r.status)) && !(SJ().isRemoved(r)) && s(r.trade)) taken[tkey(r.trade)] = 1; });
      Object.keys(pk).forEach(function(k){ if (taken[k]) return; steps.push(function(){ return onceNote(proj(pid), 'nosel:' + k, s(p.name) + ' won — no sub selected for ' + pk[k], 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.'); }); });
    }
  } else if (isReverted(p)) {
    var any = false;
    Object.keys(T).forEach(function(k){
      var c = T[k]; if (!c || c.from !== 'estimate' || !c.appliedAt || c.revertedAt) return; any = true;
      steps.push(function(){ return archiveRows(pid, 'est:' + k, s(c.rowId)).then(function(){ return saveP(pid, function(q){ var TT = Object.assign({}, tradeSubs(q)); if (TT[k]) { TT[k] = Object.assign({}, TT[k], { revertedAt: nowIso() }); delete TT[k].appliedAt; } q.tradeSubs = TT; }); }).then(function(){ REVN[pid] = (REVN[pid] || []).concat([c.trade]); }); });
    });
    if (any) steps.push(function(){ return revertNote(proj(pid)); });
  }
  var chain = Promise.resolve(); steps.forEach(function(f){ chain = chain.then(function(){ return Promise.resolve(f()).catch(warn); }); });
  return chain;
}

/* ── when a job's status changes here (or comes in from another computer): no timer ── */
var SEEN = lsGet('gc_awardsub_st', null), LASTREF = 0, DEB = null;
function watch(){
  try {
    if (!canStaff() || !projects().length) return;
    var first = !SEEN, m = SEEN || {}, need = false, ch = false;
    projects().forEach(function(p){
      if (!p || !p.id) return; var id = s(p.id), st = low(p.status);
      if (m[id] === st) return;
      var was = m[id]; m[id] = st; ch = true;
      if (isWon(p) && (was === undefined || !WON_RX.test(was))) { if (was !== undefined) { SEENWON[id] = nowIso(); lsSet('gc_awardsub_won', SEENWON); } need = need || was !== undefined || first; }
      if (isReverted(p) && was !== undefined) need = true;
    });
    SEEN = m; if (ch) lsSet('gc_awardsub_st', m);
    if (need) refresh();
  } catch (e) { warn(e); }
}
function refresh(force){
  if (!force && Date.now() - LASTREF < 20000) return Promise.resolve(null);
  LASTREF = Date.now();
  var local = sweepAll();
  if (!canAward()) return local;
  return local.then(function(){ return hub('bid-hub?jobs=1'); }).then(function(r){ return onJobs(arr(r && r.jobs), r && r.me); }, function(e){ warn(e); return null; });
}
function soon(){ if (DEB) return; DEB = later(function(){ DEB = null; watch(); }, 2500); }
D.addEventListener('click', soon, true); D.addEventListener('change', soon, true);
W.addEventListener('gc-sync-updated', soon);
D.addEventListener('visibilitychange', function(){ if (!D.hidden) soon(); });
later(watch, 15000);

/* ── the Estimate Builder: 👷 Subs — an optional "Sub" per trade (a chip that says "＋ Sub" until used) ── */
function bSlot(){ try { return typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined' ? openSlots[activeSlot] : null; } catch (e) { return null; } }
function bLines(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : []; } catch (e) { return []; } }
function builderPid(){
  try { var es = W._gcEST3 && W._gcEST3.status ? W._gcEST3.status() : null; if (es && es.session && s(es.session.pid)) return s(es.session.pid); } catch (e) {}
  var sl = bSlot(); if (!sl) return '';
  var id = s(sl._savedEstId), e = id ? arr(W._gcEstimatesState).concat(arr(crm().estimates)).filter(function(x){ return x && s(x.id) === id; })[0] : null;
  return s((e && (e.pid || e.projectId)) || sl.pid || sl._pid);
}
function builderTrades(){ var seen = {}, out = []; bLines().forEach(function(l){ var t = lineTrade(l); if (!t || (NOT_TRADE.test(s(l && l.cat)) && !(l && l.type === 'sub'))) return; var k = tkey(t); if (!k || seen[k]) return; seen[k] = 1; out.push(t); }); return out; }
function css(){
  if (D.getElementById('gc-aws-css')) return;
  var st = D.createElement('style'); st.id = 'gc-aws-css';
  st.textContent = '#gc-aws-strip{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;font-size:11px;color:#475569}'
    + '#gc-aws-strip .lab{font-weight:700}#gc-aws-strip button{border:1px dashed #94a3b8;background:transparent;color:#0f766e;border-radius:999px;padding:2px 9px;font:600 11px inherit;font-family:inherit;cursor:pointer}'
    + '#gc-aws-strip button.on{border-style:solid;border-color:#0f766e;background:#ecfdf5}#gc-aws-strip .bid{color:#64748b;font-weight:400}'
    + '#gc-aws-pick{position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:12px;font:13px Inter,Arial,sans-serif}'
    + '#gc-aws-pick .bx{background:#fff;color:#1f2937;border-radius:12px;width:min(460px,100%);max-height:80vh;overflow:auto;padding:14px}'
    + '#gc-aws-pick .it{display:block;width:100%;text-align:left;border:1px solid #e2e8f0;border-radius:8px;background:#fff;padding:7px 9px;margin:4px 0;cursor:pointer;font:13px inherit;font-family:inherit;color:#1f2937}'
    + '#gc-aws-pick .it.tr{border-color:#0f766e}#gc-aws-pick input{width:100%;box-sizing:border-box;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:13px inherit;font-family:inherit}'
    + '.gc-aws-line{font-size:10px;color:#166534;margin-top:1px}';
  (D.head || D.documentElement).appendChild(st);
}
function strip(){
  try {
    var wrap = D.getElementById('est-lines'), old = D.getElementById('gc-aws-strip');
    var pid = wrap ? builderPid() : '', p = proj(pid), tr = p && canStaff() ? builderTrades() : [];
    if (!wrap || !p || !tr.length) { if (old) old.remove(); return; }
    var T = tradeSubs(p);
    var h = '<span class="lab" title="Optional — staff only, never on the customer\'s proposal">👷 Subs:</span>' + tr.map(function(t){
      var c = T[tkey(t)], nm = c && (s(c.subId) ? s((recById(c.subId) || {}).name) || s(c.name) : s(c.name));
      return '<button type="button" data-aws="pick" data-t="' + esc(t) + '"' + (nm ? ' class="on"' : '') + '>' + esc(t) + (nm ? ' — Sub: ' + esc(nm) + (c.from === 'bid' ? ' <span class="bid">(selected bid)</span>' : '') + ' ▾' : ' ＋ Sub') + '</button>';
    }).join('');
    if (old && old.__h === h && old.nextElementSibling === wrap) return;
    css();
    if (!old) { old = D.createElement('div'); old.id = 'gc-aws-strip'; old.setAttribute('data-gc-keep', '1'); }
    if (old.nextElementSibling !== wrap) wrap.parentNode.insertBefore(old, wrap);
    old.__h = h; old.innerHTML = h;
  } catch (e) { warn(e); }
}
function subsList(){ var j = SJ(), L = []; try { L = j && j.subs ? j.subs() : []; } catch (e) {} L = arr(L).concat(CREATED); var out = []; L.forEach(function(x){ var r = preferCrm(x); if (r && !out.some(function(o){ return o === r || aliasIds(o).indexOf(s(r.id)) > -1; })) out.push(r); }); return out; }
function tradeHit(r, t){ var k = tkey(t), w = k.split(' ')[0]; var hay = tkey([r.trade].concat(arr(r.trades)).join(' ')); return !!k && (hay.indexOf(k) > -1 || (w.length >= 4 && hay.indexOf(w.slice(0, 5)) > -1)); }
var PK = { pid: '', trade: '', q: '' };
function pickSheet(pid, trade){
  PK = { pid: pid, trade: trade, q: '' }; css();
  var ov = D.getElementById('gc-aws-pick'); if (ov) ov.remove();
  ov = D.createElement('div'); ov.id = 'gc-aws-pick'; ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="bx" role="dialog" aria-label="Pick the sub"><div style="display:flex;gap:8px;align-items:center"><b style="flex:1">👷 ' + esc(trade) + ' — Sub (optional)</b><button type="button" class="it" style="width:auto;margin:0" data-aws="x">✕</button></div>'
    + '<div style="color:#64748b;font-size:12px;margin:4px 0 8px">The sub you plan to use. When the job is won they are awarded and the job shows in their sub portal. Staff only — never on the proposal.</div>'
    + '<input type="search" data-aws-q placeholder="Search subs" aria-label="Search subs"><div data-aws-list></div></div>';
  D.body.appendChild(ov); paintPick(); try { ov.querySelector('[data-aws-q]').focus(); } catch (e) {}
}
function paintPick(){
  var ov = D.getElementById('gc-aws-pick'); if (!ov) return;
  var q = tkey(PK.q), L = subsList().filter(function(r){ return !q || tkey([r.name, r.company, r.trade].join(' ')).indexOf(q) > -1; });
  var a = L.filter(function(r){ return tradeHit(r, PK.trade); }), b = L.filter(function(r){ return !tradeHit(r, PK.trade); });
  var by = function(x, y){ return s(x.name).localeCompare(s(y.name)); }; a.sort(by); b.sort(by);
  var cur = tradeSubs(proj(PK.pid))[tkey(PK.trade)], it = function(r, hit){ return '<button type="button" class="it' + (hit ? ' tr' : '') + '" data-aws="set" data-id="' + esc(r.id) + '"><b>' + esc(r.name) + '</b>' + (s(r.trade) ? ' <span style="color:#64748b">· ' + esc(r.trade) + '</span>' : '') + (cur && s(cur.subId) === s(r.id) ? ' ✓' : '') + '</button>'; };
  ov.querySelector('[data-aws-list]').innerHTML = (cur ? '<button type="button" class="it" data-aws="set" data-id="">— No sub for ' + esc(PK.trade) + '</button>' : '')
    + (a.length ? '<div style="font-size:11px;color:#0f766e;margin-top:6px">' + esc(PK.trade) + '</div>' + a.slice(0, 60).map(function(r){ return it(r, true); }).join('') : '')
    + (b.length ? '<div style="font-size:11px;color:#64748b;margin-top:6px">Everyone else</div>' + b.slice(0, 120).map(function(r){ return it(r, false); }).join('') : '')
    + (!a.length && !b.length ? '<div style="color:#64748b;padding:8px">No sub matches.</div>' : '');
}
/* the pick → the job's one selection for the trade (a selected bid stays the selection; the pick is kept beside it) */
function setPick(pid, trade, subId){
  var p = proj(pid); if (!p) return Promise.resolve(false);
  var k = tkey(trade), sb = subId ? recById(subId) : null, e = chosenEst(pid), cur = tradeSubs(p)[k], conflict = false;
  return saveP(pid, function(q){
    var T = Object.assign({}, tradeSubs(q)), c = T[k];
    if (!sb) { if (c && c.from === 'bid') { T[k] = Object.assign({}, c); delete T[k].estSubId; delete T[k].estName; } else if (c && !c.appliedAt) delete T[k]; else if (c) T[k] = Object.assign({}, c, { subId: '', name: '', clearedAt: nowIso(), clearedBy: me() }); }
    else if (c && c.from === 'bid' && s(c.subId) !== s(sb.id)) { T[k] = Object.assign({}, c, { estSubId: s(sb.id), estName: s(sb.name) }); conflict = true; }
    else T[k] = Object.assign({}, c && c.from === 'estimate' && s(c.subId) === s(sb.id) ? c : {}, { trade: s(trade), subId: s(sb.id), name: s(sb.name), from: c && c.from === 'bid' ? 'bid' : 'estimate', bidKey: c && c.from === 'bid' ? c.bidKey : undefined, estId: s(e && e.id), amount: subCost(bLines(), trade), at: nowIso(), by: me() });
    if (T[k] && T[k].bidKey === undefined) delete T[k].bidKey;
    q.tradeSubs = T;
  }).then(function(ok){
    log('pick', { pid: pid, trade: trade, subId: subId, conflict: conflict });
    if (conflict) { toast('The selected bid for ' + trade + ' (' + s(cur && cur.name) + ') stays the selection — the PM is told.'); onceNote(proj(pid), 'conflict:' + k + ':' + s(cur && cur.bidKey) + ':' + subId, s(p.name) + ': the selected bid for ' + trade + ' (' + s(cur && cur.name) + ') wins over the estimate pick (' + s(sb && sb.name) + ')', ''); }
    strip(); later(strip, 700); later(strip, 2000);   /* the job list redraws a moment after the save */
    if (ok && isWon(proj(pid))) return (function look(n){   /* picked after the win → awarded now, once the page has the pick */   /* patch AWARDLIC-3 */
      var c = tradeSubs(proj(pid))[k]; if (n > 20 || s(c && c.subId) === s(sb && sb.id)) return sweep(pid);
      return new Promise(function(r){ later(r, 300); }).then(function(){ return look(n + 1); }); })(0);
    return ok;
  });
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-aws]') : null;
  var ov = D.getElementById('gc-aws-pick');
  if (ov && ev.target === ov) { ov.remove(); return; }
  if (!b) return;
  var a = b.getAttribute('data-aws'); ev.preventDefault(); ev.stopPropagation();
  if (a === 'pick') { if (!canStaff()) return toast('Only an admin, the office or a PM picks subs here.', true); return pickSheet(builderPid(), b.getAttribute('data-t')); }
  if (a === 'x') { if (ov) ov.remove(); return; }
  if (a === 'set') { var id = b.getAttribute('data-id'); if (ov) ov.remove(); return setPick(PK.pid, PK.trade, id); }
  if (a === 'link') return linkSheet(b.getAttribute('data-job'));
  if (a === 'linkp') { var jid = b.getAttribute('data-job'), pid = b.getAttribute('data-pid'); if (ov) ov.remove(); var lk = D.getElementById('gc-aws-link'); if (lk) lk.remove();
    return Promise.resolve(W._gcBidEst && W._gcBidEst.link ? W._gcBidEst.link(jid, pid) : hub('bid-hub', { op: 'link', jobId: jid, projectId: pid, projectName: s((proj(pid) || {}).name) })).then(function(){ delete UNLINKED[jid]; lsSet('gc_awardsub_unlinked', UNLINKED); toast('🔗 Linked — the award goes onto that job'); return refresh(true); }); }
  if (a === 'linkx') { var l2 = D.getElementById('gc-aws-link'); if (l2) l2.remove(); }
}, true);
D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-aws-q')) { PK.q = t.value; paintPick(); } if (t && t.hasAttribute && t.hasAttribute('data-aws-lq')) paintLink(t.value); }, true);
var OBS = { el: null, o: null };
function hookBuilder(){
  var wrap = D.getElementById('est-lines'); if (!wrap) return;
  if (wrap !== OBS.el && W.MutationObserver) { try { if (OBS.o) OBS.o.disconnect(); } catch (e) {} OBS.el = wrap; OBS.o = new MutationObserver(function(){ strip(); }); OBS.o.observe(wrap, { childList: true }); }
  strip();
}
D.addEventListener('click', function(){ later(hookBuilder, 400); }, true);
later(hookBuilder, 3000);

/* ── To-Do: a bid job with a selected / awarded bid and no CRM job → link it (a job picker) ── */
var LK = { jobId: '' };
function linkSheet(jobId){
  LK.jobId = s(jobId); css();
  var ov = D.getElementById('gc-aws-link'); if (ov) ov.remove();
  ov = D.createElement('div'); ov.id = 'gc-aws-link'; ov.setAttribute('data-gc-keep', '1'); ov.className = ''; ov.style.cssText = 'position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:12px;font:13px Inter,Arial,sans-serif';
  var u = UNLINKED[LK.jobId] || {};
  ov.innerHTML = '<div class="bx" role="dialog" aria-label="Link the bid job to a CRM job" style="background:#fff;color:#1f2937;border-radius:12px;width:min(520px,100%);max-height:80vh;overflow:auto;padding:14px">'
    + '<div style="display:flex;gap:8px;align-items:center"><b style="flex:1">🔗 Which CRM job is “' + esc(u.title || 'this bid job') + '”?</b><button type="button" data-aws="linkx" style="border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:4px 9px;cursor:pointer">✕</button></div>'
    + '<div style="color:#64748b;font-size:12px;margin:4px 0 8px">Its ' + (u.awarded ? 'awarded' : 'selected') + ' bid' + (arr(u.trades).length ? ' (' + esc(u.trades.join(', ')) + ')' : '') + ' goes onto that job.</div>'
    + '<input type="search" data-aws-lq placeholder="Search jobs — name, PO, address" aria-label="Search jobs" style="width:100%;box-sizing:border-box;padding:7px;border:1px solid #cbd5e1;border-radius:7px"><div data-aws-ll></div></div>';
  D.body.appendChild(ov); paintLink('');
}
function paintLink(q){
  var ov = D.getElementById('gc-aws-link'); if (!ov) return; q = low(q);
  var L = projects().filter(function(p){ return p && p.id && !p.deleted && !/^(deleted|archived|void)$/i.test(s(p.status)) && (!q || low([p.name, p.autoPO, p.po, p.address].join(' ')).indexOf(q) > -1); }).slice(0, 60);
  ov.querySelector('[data-aws-ll]').innerHTML = L.map(function(p){ return '<button type="button" data-aws="linkp" data-job="' + esc(LK.jobId) + '" data-pid="' + esc(p.id) + '" style="display:block;width:100%;text-align:left;border:1px solid #e2e8f0;border-radius:8px;background:#fff;padding:7px 9px;margin:4px 0;cursor:pointer"><b>' + esc([s(p.autoPO || p.po), s(p.name)].filter(Boolean).join(' · ')) + '</b> <span style="color:#64748b">' + esc(s(p.status)) + '</span></button>'; }).join('') || '<div style="color:#64748b;padding:8px">No job matches.</div>';
}
function todoItems(){
  var out = [];
  if (!canStaff()) return out;
  Object.keys(UNLINKED).forEach(function(id){ var u = UNLINKED[id]; if (!u) return;
    out.push({ key: 'awardsub:link:' + id, cat: 'jobs', prio: 'high', title: '🔗 Awarded bid has no CRM job — link it: ' + s(u.title), sub: (u.awarded ? 'Awarded' : 'Selected') + (arr(u.trades).length ? ' · ' + u.trades.join(', ') : ''), who: [], vis: 'company',
      act: { l: '🔗 Pick the job', f: function(){ linkSheet(id); } } }); });
  recs().filter(function(r){ return r && r.addedFrom === 'bid award' && !(r.w9 && r.coi); }).forEach(function(r){
    out.push({ key: 'awardsub:papers:' + r.id, cat: 'office', prio: 'med', title: '👷 ' + s(r.name) + ' — added from a bid award: get their W-9 / COI', sub: 'New in the Subs list', who: [], vis: 'company' }); });
  return out;
}
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : []; W._gcTodoExt.push(function(){ try { return todoItems(); } catch (e) { warn(e); return []; } });

/* ── the job's Subs & Vendors tab: where an automatic row came from ── */
function infoLine(r){
  var a = r && r.award; if (!a || !s(a.at)) return '';
  if (a.from === 'estimate') return 'Added automatically when the job was won (estimate sub pick) on ' + dayTxt(a.at);
  return 'Added automatically from the bid award on ' + dayTxt(a.at);
}

W._gcAwardSub = { isWon: function(pid){ return isWon(proj(pid)); }, MARK: MARK, onJobs: onJobs, refresh: refresh, watch: watch, manual: manual, unaward: unaward, resolveSub: resolveSub, createSub: createSub, putOnJob: putOnJob,
  sweep: sweep, sweepAll: sweepAll, setPick: setPick, pickSheet: pickSheet, linkSheet: linkSheet, strip: strip, infoLine: infoLine, todoItems: todoItems, estPackages: estPackages,
  isWon: isWon, isReverted: isReverted, tkey: tkey,
  state: function(){ return { log: LOG.slice(-60), unlinked: UNLINKED, created: CREATED.map(function(r){ return r.id; }), me: ME, jobsAt: JOBS.at, staff: canStaff(), award: canAward() }; } };
})();
