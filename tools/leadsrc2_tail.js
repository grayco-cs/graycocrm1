/* ═══ patch LEADSRC2 (__GC_PATCH_LEADSRC2__) ═══ GrayCo lead or the PM's own — decided when it is made; the same job never twice.
   Owner (12/4): "make sure leads that are in our CRM that we hand out to <the PM> are documented as GrayCo leads; anything he enters into
   the CRM that's never been in the CRM ever — any info on that person — are his leads; anything in the CRM is ours." (every PM: by ROLE,
   never by a name). And, on a job the office typed in again after the PM had made it himself ("4821 Tailsman Pass" / "4821 Talisman
   Pass, Demo City, MS 38600", Johnson): "same address same job … this should've just merged when we saw same address and name."
   The rules are netlify/functions/_lib/leadsource.js (window._gcLeadSrc.LS) and _lib/pmtrack.js (window.GCPmTrackCore) — the server runs
   the same files. Here, in the page:
     · atCreate(rec, kind, via): a lead / job a person makes (📋 Paste a text, 📅 New appointment → new customer, 🎤 Speak, GrayCo Field ＋ Add
       job, ＋ New lead) is classified when it is made: a PM-role person and nothing in the CRM ever on that person (address, phone, e-mail;
       archived / deleted records too) → his own lead, "own lead — confirm" (PMTRACK: paid as GrayCo until an Admin / Owner confirms);
       anything else → GrayCo lead.
     · handOut(copy, toPm, prevPm): the office / an admin giving a job or lead to a PM stamps it a GrayCo lead (assignedByAdmin) — unless it
       is that PM's own lead given back to him, or an admin already decided it.
     · The same job typed twice: a NEW lead / job (made on this computer or just arrived) with the same house number + street (a letter or
       two off; suffix / city / ZIP ignored) AND the same last name, phone or e-mail as an earlier open job / lead is merged into the earliest
       one: its contact info, notes, "how did you hear" are added there, the later copy is archived as "merged into <PO>" (never deleted;
       an admin can Undo). A new job for an earlier lead is linked to it instead (the lead's verdict). Address only (another unit / name),
       or phone / e-mail only → the lead shows "Already in the CRM: … — Link to it" (inline, no pop-up).
     · Lead source after a merge: the EARLIEST record decides; a company intake merged into a PM's own one is noted on it ("also came in …")
       and goes on the office's list.
     · 🏷 Lead source to confirm (the office role and admins): active jobs / leads this month whose PM is a PM and whose source is unknown,
       waiting, disputed or not what the rule says — 🏢 GrayCo lead / 👤 <PM>'s own lead, saved like an admin's choice (who / when / note),
       logged. The office's "GrayCo" is final; the office's "own lead" still waits for an Admin / Owner's Confirm (PMTRACK).
     · 🔗 Possible duplicates: already in the CRM (never merged by themselves) — ONE card per cluster (patch DUPGROUP): the job is kept
       (else the earliest), a tick per record, Merge selected, Not the same per record, None are the same.
     · A count line at the bottom left for the office / admins ("🏷 3 lead sources to confirm · 🔗 1 possible duplicate"), never a pop-up.
   No cloud timers: saves go through the CRM's own lists; the count line repaints from the page's lists only.
   Console: window._gcLeadSrc2 */
(function(){
'use strict';
var W = window, D = document;
if (W._gcLeadSrc2) return;
var PT = W.GCPmTrackCore; if (!PT) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function ms(v){ if (!v) return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var d = Date.parse(v); return isNaN(d) ? 0 : d; }
function ymd(v){ var t = ms(v); if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
function crm(){ return W._crm || {}; }
function users(){ return arr(crm().users); }
function projects(){ return arr(crm().projects); }
/* the leads list: the screen's own state (a setter read can be deferred by React, so the live copy it keeps comes next) */
function leadsNow(){ var L = null; try { if (typeof W._setLeads === 'function') W._setLeads(function(p){ if (Array.isArray(p)) L = p; return p; }); } catch (e) {} return L || (Array.isArray(W.__gcLeadsLive) ? W.__gcLeadsLive : null) || (arr(crm().leads).length ? arr(crm().leads) : arr(W._gcLeadsState)); }
function find(kind, id){ return (kind === 'job' ? projects() : leadsNow()).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function me(){ var m = {}; try { m = W._gcPmTrack ? W._gcPmTrack.me() : {}; } catch (e) {} return { name: s(m.name), admin: !!m.admin, priv: !!m.priv, office: !!m.priv && !m.admin, u: m.u || {} }; }
function isPm(name){ var u = PT.userNamed(users(), name); return !!u && PT.isPmRole(u); }
function LS(){ return W._gcLeadSrc && W._gcLeadSrc.LS; }
function toast(msg){ try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.textContent = msg; t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483300;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font:14px Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }
function manual(what){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(what); } catch (e) {} ST.call(W, function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function logLine(entry){ try { W.fetch('/.netlify/functions/lead-source', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'log', entry: entry }), cache: 'no-store' }).catch(function(){}); } catch (e) {} }
/* change one job / lead through the CRM's own list; fn(copy) → copy, or false */
function save(kind, id, fn, meta){
  var set = kind === 'job' ? W._setProjects : W._setLeads; if (typeof set !== 'function') return false;
  manual(kind === 'job' ? 'lead source' : 'lead source (lead)');
  var made = null, mine = null;   /* ACCTJOB2: the record this save made — on the screen's list (React's), else on the CRM's copy */
  var mk = function(screen){ return function(prev){ return arr(prev).map(function(p){
    if (!p || s(p.id) !== s(id)) return p;
    var q = fn(Object.assign({}, p)); if (!q) return p;
    try { q = PT.withHistory(p, q, meta || { auto: 'lead source' }); } catch (e) {}
    q.updatedAt = q.savedAt = nowIso(); if (screen) { if (!made) made = q; } else if (!mine) mine = q; return q; }); }; };
  var put = mk(false);
  try { set(mk(true)); } catch (e) { return false; }
  try { if (kind === 'job' && Array.isArray(crm().projects)) crm().projects = put(crm().projects); if (kind === 'lead' && Array.isArray(crm().leads)) crm().leads = put(crm().leads); } catch (e) {}
  if (kind === 'lead') ST.call(W, function(){ try { var r = made || mine; if (r) toDisk('leads', r); } catch (e) {} }, 60);   /* jobs: the CRM's job writers keep the disk (a raw disk write of a job lost its merge fields) */
  try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
  return true;
}
/* ACCTJOB2: a lead LEADSRC2 just saved (merge, link, undo, lead-source choice) is also written to this computer's disk copy, and is kept
   for the next half minute: measured on the ACCTJOB build (test_LEADSRC2 C6 / D1 / D3, about 1 run in 2), the merge lived only on the
   screen — the disk kept the copy from before it, and ~10 s later the CRM redrew the list from disk (a background list update that had
   waited more than 8 s is redrawn from disk) and the merge was gone from the screen, the disk and the cloud. Looked at a few times
   (one-shot, this page's lists only; the cloud is written only when the disk copy was older). A newer copy (a person's edit) always wins. */
var KEEP = {};
function stampOf(p){ return s(p && (p.updatedAt || p.savedAt)); }
var DISKQ = Promise.resolve();   /* patch DUPGROUP: the disk writes below, one after another */
function toDisk(key, rec){
  var k = key + ':' + s(rec.id); KEEP[k] = rec;
  keepNow(key, s(rec.id), true);
  [3000, 8000, 14000, 25000].forEach(function(ms, i){ ST.call(W, function(){ keepNow(key, s(rec.id), false); if (i === 3 && KEEP[k] === rec) delete KEEP[k]; }, ms); });
}
function keepNow(key, id, first){
  var rec = KEEP[key + ':' + id]; if (!rec) return;
  var older = function(p){ return p && s(p.id) === id && stampOf(p) < stampOf(rec); };
  var fix = function(l){ return Array.isArray(l) ? l.map(function(p){ return older(p) ? rec : p; }) : l; };
  if (!first) {
    /* the screen: put it back if an older copy was drawn over it */
    try {
      var scr = key === 'projects' ? projects() : leadsNow();
      if (arr(scr).some(older)) {
        manual(key === 'projects' ? 'lead source' : 'lead source (lead)');
        var set = key === 'projects' ? W._setProjects : W._setLeads; if (typeof set === 'function') set(fix);
        if (Array.isArray(crm()[key])) crm()[key] = fix(crm()[key]);
      }
    } catch (e) {}
  }
  /* the disk (and from there the cloud) */
  try {
    if (typeof W.idbSet !== 'function') return;
    /* patch DUPGROUP: one disk write at a time — several records saved together (a card's Merge selected) each read the list and
       wrote it back, and the last write dropped the others' change */
    DISKQ = DISKQ.then(function(){ var rd = key === 'projects' && typeof W._gcProjectsRaw === 'function' ? W._gcProjectsRaw() : (typeof W.idbGet === 'function' ? W.idbGet(key) : null);
    if (!rd) return;
    return Promise.resolve(rd).then(function(all){
      if (!Array.isArray(all)) return;
      var hit = all.some(function(p){ return p && s(p.id) === id; });
      if (hit && !all.some(older)) return;
      var next = hit ? fix(all) : all.concat([rec]);   /* not on disk yet: made on the screen a moment ago */
      return Promise.resolve(W.idbSet(key, next)).then(function(){ try { if (W._supaUpsert) W._supaUpsert(key, next); } catch (e) {} });
    }); }).catch(function(){});
  } catch (e) {}
}

/* ══ 1. classified when it is made ══════════════════════════════════════ */
function atCreate(rec, kind, via){
  if (!rec || typeof rec !== 'object' || rec.leadSourceOverride || rec.ownLeadClaim || rec.leadSourceV) return rec;
  try {
    var m = me(); if (!m.name) return rec;
    var o = Object.assign({}, rec), at = nowIso(), mu = PT.userNamed(users(), m.name);
    if (m.priv) { Object.assign(o, PT.companyFields('GrayCo lead — entered by the office / an admin (' + m.name + ')', at)); o.createdByKind = o.createdByKind || 'admin'; }
    else if (mu && PT.isPmRole(mu)) {
      var c = PT.creditRule(o, { users: users(), creator: m.name, records: W._gcPmTrack ? W._gcPmTrack.records() : [], via: /appoint|sched/i.test(s(via)) ? 'appointment' : '' });
      if (c.source === 'self') { Object.assign(o, PT.pendingFields(m.name, c.why, c.rule, at)); o.createdByPm = m.name; o.createdByKind = o.createdByKind || 'pm'; if (kind === 'lead' && !s(o.pm)) o.pm = m.name; }
      else { Object.assign(o, PT.companyFields(c.why, at)); if (kind === 'lead' && !s(o.pm)) { o.pm = m.name; o.createdByPm = m.name; o.holdSkip = true; } }   /* patch NOAUTO2: a PM's own entry is his to run (the credit stays GrayCo's) */
    } else Object.assign(o, PT.companyFields('GrayCo lead — entered by ' + m.name + ', who is not a PM', at));
    if (kind === 'lead' && W.GCLeadOriginUI) { try { o = W.GCLeadOriginUI.onCreate(o); } catch (e) {} }   /*LEADORIGIN*/
    o.createdBy = o.createdBy || m.name; o.leadSrcMade = s(via || kind) || 'made';
    try { o = PT.withHistory(rec, o, { auto: 'lead source when it was made (' + m.name + ')', why: s(o.leadSourceWhy) }, at); } catch (e) {}
    return o;
  } catch (e) { return rec; }
}
/* ══ 2. handed out by the office / an admin → GrayCo ══════════════════ */
function handOut(q, toPm, prevPm){
  try {
    var m = me(); if (!q || !m.priv || !s(toPm) || low(toPm) === low(prevPm) || low(toPm) === low(m.name)) return q;
    if (!isPm(toPm) || PT.decided(q)) return q;
    var c = q.ownLeadClaim;
    if (c && c.state === 'pending' && low(c.pm) === low(toPm)) return q;   /* his own lead, given back to him */
    if (!c && PT.storedOf(q) === 'self' && low(q.leadOwner || q.broughtInBy) === low(toPm)) return q;
    var at = nowIso();
    Object.assign(q, PT.companyFields('GrayCo lead — handed to ' + s(toPm) + ' by ' + m.name + ' ' + ymd(at), at), { assignedByAdmin: true, handedOutBy: m.name, handedOutAt: at });
    if (c && c.state === 'pending') q.ownLeadClaim = Object.assign({}, c, { state: 'rejected', decidedBy: m.name + ' (handed out)', decidedAt: at });
  } catch (e) {}
  return q;
}

/* ══ 3. the same job twice ══════════════════════════════════════════════ */
var LINKF = ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom', 'pid', 'jobId', 'projectId', 'convertedTo', 'mergedInto'];
function linked(a, b){ var ia = s(a.id), ib = s(b.id); return LINKF.some(function(f){ return s(a[f]) === ib; }) || LINKF.some(function(f){ return s(b[f]) === ia; }); }
function gone(r){ return !r || r.deleted === true || r.archived === true || !!s(r.mergedInto) || /^(lost|dead|cancell?ed|declined|archived|merged|junk)$/i.test(s(r.status) || s(r.stage)); }
function pool(){
  return projects().filter(function(j){ return j && j.id && !gone(j) && !(j.acctJob === true); }).map(function(j){ return { kind: 'job', rec: j }; })   /* ACCTJOB: an account job is offered as "Add as a work order", never merged into */
    .concat(leadsNow().filter(function(l){ return l && l.id && !gone(l) && !(l.converted && s(l.pid)) && !s(l.pid); }).map(function(l){ return { kind: 'lead', rec: l }; }));
}
function who(r){ return s(r.createdBy || r.addedBy || r.enteredBy || r.ccCreator || (/^PRJcc_/.test(s(r.id)) ? 'GrayCo Photos' : '')); }
function title(x){ var r = x.rec || x; return (x.kind === 'job' || x.kind === undefined && r.autoPO ? (s(r.autoPO || r.po) ? 'job ' + s(r.autoPO || r.po) + ' ' : 'job ') : 'lead ') + '“' + (s(r.name) || s(r.client) || s(r.id)) + '”'; }
/* the open jobs / leads that look like rec: [{ kind, rec, how ('same'|'address'|'phone'|'e-mail'), at }] — 'same' first, then the earliest */
function matchesFor(rec){
  if (!rec || rec.acctJob === true) return [];   /* patch ACCTNOW: a new account is never folded into a job */
  var out = [];
  pool().forEach(function(x){
    if (s(x.rec.id) === s(rec.id) || linked(rec, x.rec)) return;
    var k = PT.dupKind(rec, x.rec); if (k) out.push({ kind: x.kind, rec: x.rec, how: k, at: PT.bornAt(x.rec) });
  });
  return out.sort(function(a, b){ return ((a.how === 'same' ? 0 : 1) - (b.how === 'same' ? 0 : 1)) || ((a.at || 9e15) - (b.at || 9e15)); });
}
function ownish(q){ var c = q.ownLeadClaim; return PT.storedOf(q) === 'self' || !!(c && /^(pending|confirmed)$/.test(s(c.state))); }
function intakeWhy(r){ return PT.companyWhy(r) || (s(r.createdByKind) === 'admin' ? 'entered by the office / an admin' : '') || (r.assignedByAdmin ? 'handed out by the office' : ''); }
/* merge a and b (either order): the earliest is kept; a later job for an earlier lead is linked to that lead instead */
function mergePair(a, ak, b, bk, opt){
  opt = opt || {};
  var ta = PT.bornAt(a) || ms(a.createdAt) || 9e15, tb = PT.bornAt(b) || ms(b.createdAt) || 9e15;
  var keeper = ta <= tb ? { r: a, k: ak } : { r: b, k: bk }, later = keeper.r === a ? { r: b, k: bk } : { r: a, k: ak };
  return merge(later.r, later.k, keeper.r, keeper.k, opt);   /* a later job for an earlier lead: linked (merge decides) */
}
function merge(later, lk, keeper, kk, opt){
  opt = opt || {}; var m = me(), at = nowIso(), by = opt.auto ? 'auto: the same job' : m.name;
  if (!later || !keeper || s(later.id) === s(keeper.id) || s(later.mergedInto)) return { ok: false, error: 'Nothing to merge.' };
  if (!opt.auto && !m.priv && !(opt.mine)) return { ok: false, error: 'Only the office or an admin merges records.' };
  var link = lk === 'job' && kk === 'lead';
  var e = { id: s(later.id), kind: lk, po: s(later.autoPO || later.po), name: s(later.client || later.contactName || later.name), at: s(later.createdAt || later.receivedAt || later.created || at),
    by: who(later), source: s(later.howHeard || later.leadSource || later.source), via: s(later.origin || later.createdVia), mergedAt: at, mergedBy: by, how: s(opt.how), link: link };
  var cw = intakeWhy(later);
  save(kk, keeper.id, function(q){
    var job = kk === 'job', fill = function(f, v){ if (s(v) && !s(q[f])) q[f] = s(v); };
    fill(job ? 'clientPhone' : 'phone', later.clientPhone || later.phone); fill(job ? 'clientEmail' : 'email', later.clientEmail || later.email);
    fill('client', later.client || later.contactName); fill('address', later.address);
    var lp = PT.phoneKey(later.clientPhone || later.phone), le = PT.emailKey(later.clientEmail || later.email), kp = PT.phoneKey(job ? q.clientPhone : q.phone), ke = PT.emailKey(job ? q.clientEmail : q.email);
    if ((lp && lp !== kp) || (le && le !== ke)) q.altContacts = arr(q.altContacts).concat([{ name: e.name, phone: lp && lp !== kp ? s(later.clientPhone || later.phone) : '', email: le && le !== ke ? s(later.clientEmail || later.email) : '', from: e.id, at: at }]);
    if (s(later.notes)) q.notes = (s(q.notes) ? s(q.notes) + '\n\n' : '') + '🔗 From ' + title({ kind: lk, rec: later }) + ' (merged ' + ymd(at) + '):\n' + s(later.notes).slice(0, 4000);
    if (s(later.howHeard) && !s(q.howHeard)) q.howHeard = s(later.howHeard);
    q.alsoCameIn = arr(q.alsoCameIn).filter(function(x){ return x && x.id !== e.id; }).concat([e]);
    q.mergedFrom = arr(q.mergedFrom).filter(function(x){ return x !== e.id; }).concat([e.id]);
    if (link) { q.pid = e.id; q.jobId = q.jobId || e.id; q.mergeLinked = e.id; }
    /* the earliest record decides the lead source; a company intake on a PM's own one → the office decides */
    if (cw && ownish(q) && !PT.decided(q)) q.leadSourceDisputed = { at: at, id: e.id, why: 'also came in ' + (e.source ? 'as “' + e.source + '” ' : '') + ymd(e.at) + (e.by ? ' (' + e.by + ')' : '') + ' — ' + cw };
    return q;
  }, { by: by, why: 'Merged ' + title({ kind: lk, rec: later }) + ' into it' });
  save(lk, later.id, function(q){
    if (link) {
      q.fromLeadId = s(keeper.id); if (!s(q.leadId)) q.leadId = s(keeper.id); q.linkedByMerge = s(keeper.id);
      if (!PT.decided(q)) {
        var c = keeper.ownLeadClaim, own = ownish(keeper) && !PT.companyWhy(keeper) ? s((c && c.pm) || keeper.leadOwner || keeper.broughtInBy || keeper.pm) : '';
        if (own) Object.assign(q, c && c.state === 'confirmed' ? PT.confirmFields(own, s(c.decidedBy), s(c.decidedAt), c) : PT.pendingFields(own, own + '’s own lead — made from their own lead', 'from their own lead', at));
        else Object.assign(q, PT.companyFields('GrayCo lead — the lead ' + title({ kind: 'lead', rec: keeper }) + ' was in the CRM first', at));
      }
      return q;
    }
    q.mergedWas = { status: s(q.status), stage: s(q.stage), archived: q.archived === true };
    q.mergedInto = s(keeper.id); q.mergedIntoPO = s(keeper.autoPO || keeper.po); q.mergedAt = at; q.mergedBy = by; q.archived = true; q.archivedAt = at;
    if (lk === 'job') q.status = 'Archived'; else q.stage = q.stage || 'New Lead';
    return q;
  }, { by: by, why: 'Merged into ' + title({ kind: kk, rec: keeper }) });
  logLine({ job: s(keeper.id), name: s(keeper.name), action: 'merge', from: s(later.id), to: s(keeper.id), note: (link ? 'linked ' : 'merged ') + lk + ' ' + s(later.id) + ' (' + s(opt.how) + ')', reason: e.mergedBy });
  return { ok: true, keeper: s(keeper.id), later: s(later.id), link: link };
}
/* an admin's Undo */
function unmerge(kind, id){
  var m = me(); if (!m.admin) return { ok: false, error: 'Only an Admin / Owner can undo a merge.' };
  var r = find(kind, id); if (!r) return { ok: false, error: 'Not found.' };
  var kid = s(r.mergedInto || r.linkedByMerge); if (!kid) return { ok: false, error: 'It was not merged.' };
  var kk = find('job', kid) ? 'job' : 'lead', link = !!r.linkedByMerge;
  save(kind, id, function(q){
    if (link) { if (s(q.fromLeadId) === kid) delete q.fromLeadId; if (s(q.leadId) === kid) delete q.leadId; delete q.linkedByMerge; return q; }
    var w = q.mergedWas || {}, was = s(q.status), now = nowIso(); q.status = w.status || q.status; if (w.stage) q.stage = w.stage; q.archived = !!w.archived;
    if (q._fe && typeof q._fe === 'object') { q._fe = Object.assign({}, q._fe); ['status', 'stage', 'archived'].forEach(function(f){ if (q._fe[f]) q._fe[f] = { v: q[f], at: now, by: m.name, was: [was].filter(Boolean) }; }); }   /* a person's edit: the undo wins over the merge's own entry */
    delete q.mergedInto; delete q.mergedIntoPO; delete q.mergedAt; delete q.mergedBy; delete q.mergedWas; delete q.archivedAt; q.unmergedBy = m.name; q.unmergedAt = nowIso(); return q;
  }, { by: m.name, why: 'Merge undone' });
  save(kk, kid, function(q){
    q.alsoCameIn = arr(q.alsoCameIn).filter(function(x){ return x && x.id !== s(id); }); q.mergedFrom = arr(q.mergedFrom).filter(function(x){ return x !== s(id); });
    if (q.leadSourceDisputed && q.leadSourceDisputed.id === s(id)) delete q.leadSourceDisputed;
    if (s(q.mergeLinked) === s(id)) { if (s(q.pid) === s(id)) delete q.pid; if (s(q.jobId) === s(id)) delete q.jobId; delete q.mergeLinked; }
    return q;
  }, { by: m.name, why: 'Merge undone' });
  logLine({ job: kid, action: 'unmerge', from: s(id), to: kid, note: 'merge undone' });
  return { ok: true };
}
/* new records (made here, or just arrived): the same job as an earlier one → merged by itself */
var DONE = {}, FRESH = 30 * 60e3;
function onNew(kind, list){
  var n = 0;
  arr(list).forEach(function(r0){
    try {
      var id = s(r0 && r0.id); if (!id || DONE[kind + id]) return; DONE[kind + id] = 1;
      var r = find(kind, id) || r0; if (gone(r)) return;
      var t = ms(r.createdAt) || ms(r.receivedAt) || ms(r.importedAt); if (!t || Date.now() - t > FRESH) return;
      try { if (W._gcAcctJob && W._gcAcctJob.noticeNew(kind, r)) return; } catch (e) {}   /* ACCTJOB: at an account → "🏢 Add as a work order" (the lead / job page), not merged */
      var hit = matchesFor(r).filter(function(x){ return x.how === 'same' && x.at && x.at < (PT.bornAt(r) || t) - 60e3 && !arr(x.rec.mergedFrom).some(function(y){ return y === id; }); })[0];
      if (!hit) return;
      var res = merge(r, kind, hit.rec, hit.kind, { auto: true, how: 'same address and ' + (PT.lastName(r) && PT.lastName(r) === PT.lastName(hit.rec) ? 'name' : 'contact') });
      if (res.ok) { n++; toast('🔗 Already in the CRM — ' + (res.link ? 'linked to ' : 'merged into ') + title(hit) + '.'); }
    } catch (e) {}
  });
  return n;
}

/* every few seconds, from the page's own lists (nothing is read from the cloud): records made in the last 30 minutes not looked at yet */
function scanFresh(){
  try {
    if (D.hidden || !me().name) return 0;
    var now = Date.now(), fresh = function(r){ var t = ms(r && r.createdAt) || ms(r && r.receivedAt); return !!t && now - t < FRESH; };
    var nj = projects().filter(function(j){ return j && j.id && !DONE['job' + s(j.id)] && fresh(j); }), nl = leadsNow().filter(function(l){ return l && l.id && !DONE['lead' + s(l.id)] && fresh(l); });
    return (nj.length ? onNew('job', nj) : 0) + (nl.length ? onNew('lead', nl) : 0);
  } catch (e) { return 0; }
}
/* ══ 4. 🏷 Lead source to confirm (office role + admins) ═══════════════ */
function ruleFor(){ var recs = null; return function(j){ try { if (!recs) recs = lsRecords(); return W._gcLeadSource ? W._gcLeadSource(j, { records: recs }) : null; } catch (e) { return null; } }; }
function lsRecords(){ var L = LS(); if (!L) return []; try { return L.recordsFrom({ projects: projects(), leads: leadsNow(), customers: arr(crm().customers || W._graycoCustomers), archivedLeads: archivedLeads() }); } catch (e) { return []; } }
function archivedLeads(){ try { return W._gcLDEL && W._gcLDEL.allRecs ? W._gcLDEL.allRecs() : []; } catch (e) { return []; } }
function confirmItems(){
  var d = new Date(), m0 = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), out = [], rule = ruleFor();
  function check(kind, r){
    if (!r || !r.id || gone(r) || /complet|closed|paid|done|won|lost/i.test(s(r.status) + ' ' + (kind === 'lead' ? s(r.stage) : ''))) return;
    var pm = s(r.pm); if (!pm || !isPm(pm)) return;
    if (r.leadSourceOverride || r.leadSourceOffice || (r.ownLeadClaim && /^(confirmed|rejected)$/.test(s(r.ownLeadClaim.state)))) return;
    if (!(PT.bornAt(r) >= m0 || ms(r.updatedAt) >= m0 || r.leadSourceDisputed)) return;
    var st = PT.storedOf(r), c = kind === 'job' ? rule(r) : null, what = '';
    if (r.leadSourceDisputed) what = 'disputed';
    else if (r.ownLeadClaim && r.ownLeadClaim.state === 'pending') what = 'own lead — waiting';
    else if (!st) what = 'no lead source on it';
    else if (c && c.source !== st && !c.decided) what = 'the rule says ' + (c.source === 'self' ? 'own lead' : 'GrayCo');
    if (!what) return;
    var why = [r.leadSourceDisputed && r.leadSourceDisputed.why, c && c.reason, !c && s(r.leadSourceWhy)].filter(Boolean).join(' · ');
    out.push({ id: s(r.id), kind: kind, name: s(r.name || r.client), po: s(r.autoPO || r.po), pm: pm, stored: st, what: what, rule: c ? c.source : '', why: why });
  }
  projects().forEach(function(j){ check('job', j); });
  leadsNow().forEach(function(l){ if (!s(l.pid)) check('lead', l); });
  return out;
}
function choose(kind, id, src, note){
  var m = me(); if (!m.priv) return { ok: false, error: 'Only the office or an admin confirms a lead source.' };
  if (!/^(company|self)$/.test(src)) return { ok: false, error: 'GrayCo or own?' };
  var r = find(kind, id); if (!r) return { ok: false, error: 'Not found.' };
  var at = nowIso(), pm = s((r.ownLeadClaim && r.ownLeadClaim.pm) || r.pm), from = PT.storedOf(r) || '(none)', role = m.admin ? 'admin' : 'office';
  var txt = s(note) || (src === 'company' ? 'GrayCo lead' : pm + '’s own lead') + ' — confirmed by ' + m.name + ' (' + role + ', 🏷 Lead source to confirm)';
  save(kind, id, function(q){
    if (src === 'company') {
      Object.assign(q, q.ownLeadClaim ? PT.rejectFields(m.name, at, q.ownLeadClaim) : PT.companyFields(txt, at));
      q.leadSourceWhy = txt;
      q.leadSourceOverride = { source: 'company', pm: '', by: m.name, at: at, note: txt, from: from, role: role };
    } else if (m.admin) {
      Object.assign(q, PT.confirmFields(pm, m.name, at, q.ownLeadClaim || { rule: 'chosen in 🏷 Lead source to confirm' }));
      q.leadSourceWhy = txt; q.leadSourceOverride = { source: 'self', pm: pm, by: m.name, at: at, note: txt, from: from, role: role };
    } else {
      Object.assign(q, PT.pendingFields(pm, txt + ' — waiting for an Admin / Owner to confirm', 'the office says own', at));   /* PMTRACK: an own lead needs an Admin / Owner's Confirm */
    }
    q.leadSourceOffice = { choice: src, pm: src === 'self' ? pm : '', by: m.name, at: at, role: role, note: txt };
    if (q.leadSourceDisputed) q.leadSourceDisputed = Object.assign({}, q.leadSourceDisputed, { resolved: at, by: m.name });
    return q;
  }, { by: m.name, why: txt });
  logLine({ job: s(id), name: s(r.name), action: m.admin ? 'override' : 'office', from: from, to: src, pm: src === 'self' ? pm : '', note: txt, reason: txt });
  return { ok: true };
}

/* ══ 5. 🔗 Possible duplicates already in the CRM (never merged by themselves) ══ */
function dupPairs(){
  var P = pool(), B = {}, out = [], seen = {};
  P.forEach(function(x, i){
    var idn = PT.identity(x.rec, 'job'), keys = [];
    idn.addrs.forEach(function(a){ var m = /^(\d+)/.exec(a.loose); if (m) keys.push('n' + m[1]); });
    [x.rec.address, x.rec.jobAddress].forEach(function(a){ var m = /^\s*(\d+)/.exec(s(a)); if (m) keys.push('n' + m[1]); });
    idn.phones.forEach(function(p){ keys.push('p' + p); }); idn.emails.forEach(function(e){ keys.push('e' + e); });
    keys.forEach(function(k){ var b = B[k] = B[k] || []; if (b.indexOf(i) < 0) b.push(i); });
  });
  Object.keys(B).forEach(function(k){
    var L = B[k]; if (L.length < 2 || L.length > 40) return;
    for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) {
      var a = P[L[i]], b = P[L[j]], key = [s(a.rec.id), s(b.rec.id)].sort().join('|');
      if (seen[key] || s(a.rec.id) === s(b.rec.id)) continue; seen[key] = 1;
      if (linked(a.rec, b.rec) || PT.dupKind(a.rec, b.rec) !== 'same') continue;
      if (arr(a.rec.notDup).indexOf(s(b.rec.id)) >= 0 || arr(b.rec.notDup).indexOf(s(a.rec.id)) >= 0) continue;
      var ea = PT.bornAt(a.rec) <= PT.bornAt(b.rec);
      out.push({ keep: ea ? a : b, other: ea ? b : a });
    }
  });
  return out;
}
function notDup(ak, aid, bk, bid){
  var m = me(); if (!m.priv) return { ok: false, error: 'Office / admins only.' };
  save(ak, aid, function(q){ q.notDup = arr(q.notDup).concat([s(bid)]); return q; }, { by: m.name, why: 'Not the same job' });
  return { ok: true };
}
/* ══ 5b. patch DUPGROUP (owner 12/10, "Why so many notifs?" — twelve pair cards for ONE house): one card per cluster ══
   The pairs above (the same address / phone / e-mail / name rules) are grouped with union-find. ONE card per cluster: the keeper (a
   job before a lead, then the earliest) and the others, each ticked, each with "Not the same" (remembered for that pair, as before);
   "Merge selected" merges each ticked one into the keeper with merge() — archived "merged into", never purged, the history kept; one
   that fails never stops the others and the card says which. "None are the same" remembers every pair on the card. The count is the
   number of clusters. The count line names the duplicates only when a cluster is new to this person (kept on this computer): one
   quiet line, never one per pair, never again for a cluster already shown or dismissed. */
function dgId(x){ return x.kind + ':' + s(x.rec.id); }
function dgBorn(x){ return PT.bornAt(x.rec) || ms(x.rec.createdAt) || 9e15; }
function dgRank(a, b){ return ((a.kind === 'job' ? 0 : 1) - (b.kind === 'job' ? 0 : 1)) || (dgBorn(a) - dgBorn(b)) || (s(a.rec.id) < s(b.rec.id) ? -1 : 1); }
function dgNot(a, b){ return arr(a.notDup).indexOf(s(b.id)) >= 0 || arr(b.notDup).indexOf(s(a.id)) >= 0; }
function dupClusters(){
  var pairs = dupPairs(), node = {}, par = {}, E = {}, out = [];
  function root(k){ while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; }
  pairs.forEach(function(p){
    var a = dgId(p.keep), b = dgId(p.other);
    if (!node[a]) { node[a] = p.keep; par[a] = a; } if (!node[b]) { node[b] = p.other; par[b] = b; }
    E[a + '>' + b] = E[b + '>' + a] = 1;
    var ra = root(a), rb = root(b); if (ra !== rb) par[rb] = ra;
  });
  function comps(list){
    var by = {}, seen = {}, res = []; list.forEach(function(x){ by[dgId(x)] = x; });
    list.forEach(function(x){
      var k0 = dgId(x); if (seen[k0]) return; seen[k0] = 1; var c = [], st = [k0];
      while (st.length) { var k = st.pop(); c.push(by[k]); Object.keys(by).forEach(function(j){ if (!seen[j] && E[k + '>' + j]) { seen[j] = 1; st.push(j); } }); }
      res.push(c);
    });
    return res;
  }
  /* the keeper, then everyone reachable through the ones already in — never one said "not the same" as any of them; the rest
     (e.g. another unit at that address) is grouped again on its own */
  function split(list){
    if (list.length < 2) return;
    list = list.slice().sort(dgRank);
    var keep = list[0], inC = {}, items = [], grew = true; inC[dgId(keep)] = 1;
    while (grew) {
      grew = false;
      list.forEach(function(x){
        var k = dgId(x); if (inC[k]) return;
        if (!Object.keys(inC).some(function(c){ return E[c + '>' + k]; })) return;
        if ([keep].concat(items).some(function(y){ return dgNot(x.rec, y.rec); })) return;
        inC[k] = 1; items.push(x); grew = true;
      });
    }
    if (items.length) out.push({ keep: keep, items: items.sort(function(a, b){ return dgBorn(a) - dgBorn(b); }), key: 'dupg:' + dgId(keep) });
    comps(list.filter(function(x){ return !inC[dgId(x)]; })).forEach(split);
  }
  var G = {}; Object.keys(node).forEach(function(k){ var r = root(k); (G[r] = G[r] || []).push(node[k]); });
  Object.keys(G).forEach(function(r){ split(G[r]); });
  return out.sort(function(a, b){ return dgBorn(a.keep) - dgBorn(b.keep); });
}
function dgName(x){ return s(x.rec.client || x.rec.contactName || x.rec.name) || s(x.rec.id); }
function dgLabel(x){ return title(x) + ' ' + (ymd(dgBorn(x)) || ''); }
/* merge the ticked ones (ids) into the keeper, the earliest first; each one on its own (a failure never stops the others);
   one already merged into the keeper counts as done (a second tap changes nothing) */
function mergeCluster(c, ids){
  var m = me(); if (!m.priv) return { ok: false, error: 'Only the office or an admin merges records.' };
  if (!c || !c.keep) return { ok: false, error: 'Nothing to merge.' };
  var want = {}; arr(ids).forEach(function(id){ want[s(id)] = 1; });
  var K = c.keep, kid = s(K.rec.id), keeper = find(K.kind, kid) || K.rec, res = [];
  if (gone(keeper)) return { ok: false, error: 'The record to keep is no longer open.' };
  c.items.filter(function(x){ return want[s(x.rec.id)]; }).sort(function(a, b){ return dgBorn(a) - dgBorn(b); }).forEach(function(x){
    var id = s(x.rec.id), r;
    try {
      var cur = find(x.kind, id);
      if (!cur) r = { ok: false, error: 'not found' };
      else if (s(cur.mergedInto) === kid) r = { ok: true, already: true };
      else if (s(cur.mergedInto)) r = { ok: false, error: 'already merged into ' + s(cur.mergedIntoPO || cur.mergedInto) };
      else if (cur.deleted === true) r = { ok: false, error: 'deleted' };
      else r = merge(cur, x.kind, keeper, K.kind, { how: 'same job (one card, ' + c.items.length + ' with it)' });
    } catch (e) { r = { ok: false, error: s(e && e.message) || 'could not merge' }; }
    res.push({ id: id, kind: x.kind, label: dgLabel(x), ok: !!(r && r.ok), error: r && !r.ok ? s(r.error) : '' });
  });
  var bad = res.filter(function(z){ return !z.ok; });
  return { ok: !bad.length, merged: res.length - bad.length, failed: bad, results: res, error: bad.map(function(z){ return z.label + ' — ' + z.error; }).join(' · ') };
}
/* "None are the same": every pair on the card remembered (on each record, the way "Not the same job" is) */
function noneSame(c){
  var m = me(); if (!m.priv) return { ok: false, error: 'Office / admins only.' };
  var all = [c.keep].concat(c.items);
  all.forEach(function(x){
    var others = all.filter(function(y){ return y !== x; }).map(function(y){ return s(y.rec.id); });
    save(x.kind, x.rec.id, function(q){ var nd = arr(q.notDup).slice(), n0 = nd.length; others.forEach(function(id){ if (nd.indexOf(id) < 0) nd.push(id); }); if (nd.length === n0) return false; q.notDup = nd; return q; }, { by: m.name, why: 'None are the same job' });
  });
  dgMarkSeen([c.key]);
  return { ok: true };
}
/* the clusters this person was already told about (this computer) */
function dgSeenKey(){ return 'gc_dupgroup_seen__' + low(me().name || 'me').replace(/[^a-z0-9]+/g, '_'); }
function dgSeen(){ try { var o = JSON.parse(localStorage.getItem(dgSeenKey()) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function dgMarkSeen(keys){
  try {
    var o = dgSeen(), t = Date.now(), n = 0; arr(keys).forEach(function(k){ if (k && !o[k]) { o[k] = t; n++; } }); if (!n) return;
    var ks = Object.keys(o); if (ks.length > 400) ks.sort(function(a, b){ return o[a] - o[b]; }).slice(0, ks.length - 400).forEach(function(k){ delete o[k]; });
    localStorage.setItem(dgSeenKey(), JSON.stringify(o));
  } catch (e) {}
}
var DGLINE = false, DGFAIL = {};
function dgSummary(c){
  var kinds = {}, names = [], by = {};
  c.items.forEach(function(x){ kinds[x.kind] = (kinds[x.kind] || 0) + 1; var n = dgName(x); if (!by[n]) { by[n] = []; names.push(n); } by[n].push(ymd(dgBorn(x)) || '—'); });
  return { what: ['job', 'lead'].filter(function(k){ return kinds[k]; }).map(function(k){ return kinds[k] + ' ' + k + (kinds[k] === 1 ? '' : 's'); }).join(' and '),
    list: names.map(function(n){ return n + ' ' + by[n].join(', '); }).join('; ') };
}
function dgCard(c, i){
  var sm = dgSummary(c), early = c.items.every(function(x){ return dgBorn(c.keep) <= dgBorn(x); }), ka = s(c.keep.rec.address || c.keep.rec.jobAddress);
  return '<div class="gcls2-row" data-d="' + i + '" data-dg="' + esc(c.key) + '">Keep <b>' + esc(title(c.keep)) + '</b> <span class="gcls2-mut">(' + (early ? 'earliest' : 'the job') + ')</span> — merge ' + esc(sm.what) + ' into it: ' + esc(sm.list) +
    '<div class="gcls2-mut">' + esc(ka) + (ka ? ' · ' : '') + 'made ' + esc(ymd(dgBorn(c.keep)) || '—') + ' by ' + esc(who(c.keep.rec) || '—') + '</div>' +
    c.items.map(function(x, j){ var xa = s(x.rec.address || x.rec.jobAddress);
      return '<div class="gcls2-it" data-dg-it="' + j + '"><label><input type="checkbox" data-dg-i="' + j + '" checked> <b>' + esc(title(x)) + '</b> <span class="gcls2-mut">' + esc(ymd(dgBorn(x)) || '—') + ' · ' + esc(who(x.rec) || '—') + (xa && xa !== ka ? ' · ' + esc(xa) : '') + '</span></label>' +
        '<button type="button" class="gcls2-b sm" data-a="notsame" data-i="' + j + '">Not the same</button></div>'; }).join('') +
    (DGFAIL[c.key] ? '<div data-dg-fail style="color:#b91c1c;font-weight:700;margin-top:4px">' + esc(DGFAIL[c.key]) + '</div>' : '') +
    '<button type="button" class="gcls2-b go" data-a="merge">Merge selected</button><button type="button" class="gcls2-b" data-a="none">None are the same</button></div>';
}
/* a card that went away with a failure still on it (the others merged, the failed one is no longer a duplicate): said once */
function dgOrphans(P){
  var have = {}; P.forEach(function(c){ have[c.key] = 1; });
  var h = Object.keys(DGFAIL).filter(function(k){ return !have[k]; }).map(function(k){ return '<div class="gcls2-row" data-dg-fail style="color:#b91c1c;font-weight:700">' + esc(DGFAIL[k]) + '</div>'; }).join('');
  Object.keys(DGFAIL).forEach(function(k){ if (!have[k]) delete DGFAIL[k]; });
  return h;
}
function mergedLately(){
  var cut = Date.now() - 30 * 864e5;
  return projects().map(function(j){ return { kind: 'job', rec: j }; }).concat(leadsNow().map(function(l){ return { kind: 'lead', rec: l }; }))
    .filter(function(x){ return x.rec && (s(x.rec.mergedInto) || s(x.rec.linkedByMerge)) && ms(x.rec.mergedAt || x.rec.updatedAt) > cut; });
}

/* ══ the tag: 🏢 GrayCo lead / 👤 <PM>'s own lead ═════════════════════════ */
function tagOf(r){
  if (!r) return { self: false, text: '🏢 GrayCo lead', why: '' };
  var c = r.ownLeadClaim, st = PT.storedOf(r);
  if (c && c.state === 'pending' && s(c.pm)) return { self: true, text: '👤 ' + s(c.pm) + '’s own lead — to confirm', why: s(c.why || r.leadSourceWhy) + ' (paid as a GrayCo lead until an Admin / Owner confirms)' };
  if (st === 'self') { var pm = s(r.leadOwner || r.broughtInBy || (c && c.pm) || r.pm); return { self: true, text: '👤 ' + (pm || 'PM') + '’s own lead', why: s(r.leadSourceWhy) }; }
  return { self: false, text: '🏢 GrayCo lead', why: s(r.leadSourceWhy) || (st ? '' : 'Nothing on it yet — the pay reads it as a GrayCo lead') };
}
function tagHtml(r){ var t = tagOf(r); return '<span class="gcls2-tag" data-gcls2-tag="' + (t.self ? 'self' : 'company') + '" title="' + esc(t.why) + '" style="display:inline-block;border-radius:999px;padding:2px 9px;font:800 11.5px Arial,sans-serif;background:' + (t.self ? '#ede9fe;color:#5b21b6' : '#e0f2fe;color:#075985') + '">' + esc(t.text) + '</span>'; }

/* ══ the lead page (Leads → a lead): the tag; "Already in the CRM … Link to it"; merged → Undo ══ */
function mineLead(l){ var n = low(me().name); return !!n && ['pm', 'createdBy', 'addedBy', 'assignedTo'].some(function(f){ return low(l[f]) === n; }); }
/* patch PMDUPNAME: may this person read the other record? the office and admins, or his own */
function mayName(r){ var m = me(), n = low(m.name); return m.priv || (!!n && ['pm', 'apm', 'assistantPm', 'estimator', 'superintendent', 'createdBy', 'addedBy', 'assignedTo'].some(function(f){ return low(r && r[f]) === n; })); }
function paintDrawer(d, l){
  try {
    if (!d || !l) return;
    var old = d.querySelector('[data-gcls2]'); if (old) old.remove();
    var box = D.createElement('div'); box.setAttribute('data-gcls2', s(l.id)); box.style.cssText = 'margin:8px 0;padding:8px 10px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;color:#0f172a;font:13px Arial,sans-serif';
    var h = '<div>' + tagHtml(l) + ' <span style="color:#64748b;font-size:12px">' + esc(tagOf(l).why) + '</span></div>';
    if (s(l.mergedInto) || s(l.linkedByMerge)) {
      var k = find('job', l.mergedInto || l.linkedByMerge) ? 'job' : 'lead', kr = find(k, l.mergedInto || l.linkedByMerge);
      h += '<div data-gcls2-merged style="margin-top:6px">🔗 Merged into ' + (kr && !mayName(kr) ? 'a record the office has' : esc(kr ? title({ kind: k, rec: kr }) : s(l.mergedIntoPO || l.mergedInto))) + ' ' + esc(ymd(l.mergedAt)) + ' (' + esc(s(l.mergedBy)) + ')' + (me().admin ? ' <button type="button" data-gcls2-a="undo" style="margin-left:6px;padding:4px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;font-weight:700;cursor:pointer">Undo</button>' : '') + '</div>';
    } else {
      var M = matchesFor(l).slice(0, 3), can = me().priv || mineLead(l), hid = M.some(function(x){ return !mayName(x.rec); });
      if (hid) h += '<div data-gcls2-hid style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef9c3;border:1px solid #facc15">⚠ This may already be in the CRM. Ask the office.</div>';
      M.forEach(function(x, i){
        if (!mayName(x.rec)) return;
        h += '<div data-gcls2-match="' + esc(x.rec.id) + '" style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef9c3;border:1px solid #facc15">⚠ Already in the CRM: <b>' + esc(title(x)) + '</b> (made by ' + esc(who(x.rec) || 'someone') + ' ' + esc(ymd(x.rec.createdAt || x.rec.created)) + ') — same ' + esc(x.how === 'same' ? 'job (address and name / contact)' : x.how) +
          (can ? ' <button type="button" data-gcls2-a="link" data-i="' + i + '" style="margin-left:6px;padding:4px 10px;border-radius:7px;border:1px solid #0f766e;background:#0f766e;color:#fff;font-weight:700;cursor:pointer">Link to it</button>' : '') + '</div>';
      });
      box.__m = M;
    }
    box.innerHTML = h;
    box.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest && ev.target.closest('[data-gcls2-a]'); if (!b) return;
      ev.stopPropagation();
      var a = b.getAttribute('data-gcls2-a'), r;
      if (a === 'undo') r = unmerge('lead', l.id);
      else { var x = (box.__m || [])[+b.getAttribute('data-i')]; if (!x) return; r = mergePair(find('lead', l.id) || l, 'lead', x.rec, x.kind, { how: x.how, mine: mineLead(l) }); }
      if (r && !r.ok) { b.insertAdjacentHTML('afterend', '<div style="color:#b91c1c;font-weight:700">' + esc(r.error) + '</div>'); return; }
      toast(a === 'undo' ? 'Merge undone.' : '🔗 Linked — one record now.');
      ST.call(W, function(){ try { if (W._gcLeadsHub) { W._gcLeadsHub.redraw(); W._gcLeadsHub.open(l.id); } } catch (e) {} }, 300);
    });
    var came = Array.prototype.filter.call(d.querySelectorAll('.kv'), function(x){ return /Came in:/.test(x.textContent || ''); })[0];
    if (came && came.parentNode) came.parentNode.insertBefore(box, came.nextSibling); else { var h1 = d.querySelector('h2,h3'); if (h1 && h1.parentNode) h1.parentNode.insertBefore(box, h1.nextSibling); else d.insertBefore(box, d.firstChild); }
  } catch (e) {}
}

/* ══ the office / admin side panel + the count line ════════════════════ */
function css(){
  if (D.getElementById('gc-ls2-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ls2-css';
  st.textContent = '#gc-ls2-panel{position:fixed;top:0;right:0;bottom:0;width:min(580px,100vw);z-index:100250;background:#fff;color:#0f172a;box-shadow:-8px 0 24px rgba(0,0,0,.18);overflow:auto;padding:14px 16px;box-sizing:border-box;font:14px Arial,sans-serif}' +
    '#gc-ls2-panel h2{font-size:17px;margin:0 0 4px}#gc-ls2-panel h3{font-size:14.5px;margin:14px 0 4px}.gcls2-mut{color:#64748b;font-size:12.5px}.gcls2-row{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:6px 0}' +
    '.gcls2-b{padding:7px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;cursor:pointer;min-height:36px;margin:6px 6px 0 0}.gcls2-b.go{background:#0f766e;border-color:#0f766e;color:#fff}' +
    '.gcls2-x{float:right;border:none;background:#e2e8f0;border-radius:8px;padding:8px 12px;font-weight:800;cursor:pointer;min-height:36px}' +
    '#gc-ls2-bar{position:fixed;left:12px;bottom:70px;z-index:100200;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.15);padding:6px 10px;font:13px Arial,sans-serif;display:flex;gap:8px;align-items:center;max-width:calc(100vw - 24px);flex-wrap:wrap}' +
    '#gc-ls2-bar button{border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;min-height:32px}' +
    '.gcls2-it{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid #f1f5f9;margin-top:6px;padding-top:4px}.gcls2-it label{cursor:pointer;flex:1 1 220px;min-width:0}' +
    '.gcls2-it input{width:18px;height:18px;vertical-align:middle}.gcls2-b.sm{min-height:32px;padding:5px 10px;margin:0}';   /* patch DUPGROUP */
  D.head.appendChild(st);
}
function rowName(x){ return '<b>' + esc(x.name || x.id) + '</b>' + (x.po ? ' <span class="gcls2-mut">PO ' + esc(x.po) + '</span>' : '') + ' <span class="gcls2-mut">· ' + esc(x.kind) + (x.pm ? ' · PM ' + esc(x.pm) : '') + '</span>'; }
function openPanel(){
  var m = me(); if (!m.priv) return null;
  css(); var old = D.getElementById('gc-ls2-panel'); if (old) old.remove(); DGFAIL = {};   /* patch DUPGROUP */
  var p = D.createElement('aside'); p.id = 'gc-ls2-panel'; p.setAttribute('aria-label', 'Lead source to confirm');
  var C = [], P = [], ML = [];
  function paint(){
    C = confirmItems(); P = dupClusters(); ML = me().admin ? mergedLately() : []; dgMarkSeen(P.map(function(c){ return c.key; }));   /* patch DUPGROUP: one card per cluster; shown = seen */
    p.innerHTML = '<button type="button" class="gcls2-x" data-a="close" aria-label="Close">✕</button><h2>🏷 Lead source to confirm</h2>' +
      '<div class="gcls2-mut">Active jobs and leads this month run by a PM where we do not know — or the records disagree — whose lead it is. Each tap is saved on the job with your name (🕘 Assignment history) and logged.' + (m.admin ? '' : ' “Own lead” still waits for an Admin / Owner to confirm; “GrayCo lead” is final.') + '</div>' +
      '<h3 data-h="confirm">🏷 Lead source to confirm (' + C.length + ')</h3>' + (C.map(function(x, i){
        return '<div class="gcls2-row" data-c="' + i + '">' + rowName(x) + '<div class="gcls2-mut">Now: ' + esc(x.stored === 'self' ? 'own lead' : x.stored === 'company' ? 'GrayCo lead' : 'nothing set') + ' · ' + esc(x.what) + '</div>' + (x.why ? '<div class="gcls2-mut">' + esc(x.why) + '</div>' : '') +
          '<button type="button" class="gcls2-b go" data-a="company">🏢 GrayCo lead</button><button type="button" class="gcls2-b" data-a="self">👤 ' + esc(x.pm) + '’s own lead</button></div>';
      }).join('') || '<div class="gcls2-mut">None.</div>') +
      '<h3 data-h="dups">🔗 Possible duplicates (' + P.length + ')</h3>' + dgOrphans(P) + (P.map(dgCard).join('') || '<div class="gcls2-mut">None.</div>') +   /* patch DUPGROUP */
      (m.admin ? '<h3 data-h="merged">Merged in the last 30 days (' + ML.length + ')</h3>' + (ML.map(function(x, i){ return '<div class="gcls2-row" data-u="' + i + '">' + esc(title(x)) + ' → ' + esc(s(x.rec.mergedIntoPO || x.rec.mergedInto || x.rec.linkedByMerge)) + ' <span class="gcls2-mut">' + esc(s(x.rec.mergedBy)) + '</span><br><button type="button" class="gcls2-b" data-a="undo">Undo</button></div>'; }).join('') || '<div class="gcls2-mut">None.</div>') : '');
  }
  p.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'); if (a === 'close') { p.remove(); return; }
    var row = b.closest('.gcls2-row'); if (!row) return; var r = null;
    if (row.hasAttribute('data-c')) { var x = C[+row.getAttribute('data-c')]; if (x) r = choose(x.kind, x.id, a === 'self' ? 'self' : 'company'); }
    else if (row.hasAttribute('data-d')) { var y = P[+row.getAttribute('data-d')]; if (y) {   /* patch DUPGROUP: the cluster's card */
      if (a === 'merge') {
        var ids = Array.prototype.map.call(row.querySelectorAll('input[data-dg-i]:checked'), function(cb){ var it = y.items[+cb.getAttribute('data-dg-i')]; return it ? s(it.rec.id) : ''; }).filter(Boolean);
        if (!ids.length) r = { ok: false, error: 'Tick at least one to merge.' };
        else { var mr = mergeCluster(y, ids); if (mr.results) { if (mr.failed.length) DGFAIL[y.key] = (mr.merged ? mr.merged + ' merged · ' : '') + 'not merged: ' + mr.error; else delete DGFAIL[y.key]; r = { ok: true }; } else r = mr; }
      } else if (a === 'notsame') { var it2 = y.items[+b.getAttribute('data-i')]; if (it2) r = notDup(y.keep.kind, y.keep.rec.id, it2.kind, it2.rec.id); }
      else if (a === 'none') r = noneSame(y);
    } }
    else if (row.hasAttribute('data-u')) { var z = ML[+row.getAttribute('data-u')]; if (z) r = unmerge(z.kind, z.rec.id); }
    if (r && !r.ok) { row.insertAdjacentHTML('beforeend', '<div style="color:#b91c1c;font-weight:700;margin-top:4px">' + esc(r.error) + '</div>'); return; }
    ST.call(W, function(){ paint(); bar(); }, 80);
  });
  paint(); D.body.appendChild(p); return p;
}
var LATER = false;
function counts(){ var cl = dupClusters(); return { confirm: confirmItems().length, dups: cl.length, dupKeys: cl.map(function(c){ return c.key; }) }; }   /* patch DUPGROUP: clusters, not pairs */
function bar(){
  try {
    var m = me(), el = D.getElementById('gc-ls2-bar');
    if (!m.priv || LATER || D.hidden) { if (el) el.remove(); return; }
    var onAp = false; try { onAp = (localStorage.getItem('grayco_view') || '') !== 'leads'; } catch (e) {}   /* patch QUIETPAGES: the Leads page only */
    if (onAp) { if (el) el.remove(); return; }   /* patch SENTBACK: not over ✅ Approvals (it covered the Sent back cards); other pages as before */
    var ph = false; try { ph = D.documentElement.classList.contains('gc-fs-ph') || (W.matchMedia && W.matchMedia('(max-width: 760px)').matches); } catch (e) {}
    if (ph) { if (el) el.remove(); return; }   /* PHONECLEAN: not on a phone (owner 12/7) */
    var c = counts(), sn = dgSeen(), fresh = c.dupKeys.filter(function(k){ return !sn[k]; });   /* patch DUPGROUP: duplicates only when a cluster is new to this person */
    if (fresh.length) { DGLINE = true; dgMarkSeen(fresh); }
    var showDup = DGLINE && c.dups ? c.dups : 0;
    if (!c.confirm && !showDup) { if (el) el.remove(); return; }
    var txt = [c.confirm ? '🏷 ' + c.confirm + ' lead source' + (c.confirm === 1 ? '' : 's') + ' to confirm' : '', showDup ? '🔗 ' + showDup + ' possible duplicate' + (showDup === 1 ? '' : 's') : ''].filter(Boolean).join(' · ');
    if (el && el.__t === txt) return;
    css(); if (!el) { el = D.createElement('div'); el.id = 'gc-ls2-bar'; el.setAttribute('role', 'status'); D.body.appendChild(el);
      el.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-a]'); if (!b) return; if (b.getAttribute('data-a') === 'open') openPanel(); else { LATER = true; el.remove(); } }); }
    el.__t = txt; el.innerHTML = '<span data-gcls2-count>' + esc(txt) + '</span><button type="button" data-a="open">Open</button><button type="button" data-a="later">Later</button>';
  } catch (e) {}
}
W._gcAdmExtraWarnings = W._gcAdmExtraWarnings || [];
W._gcAdmExtraWarnings.push(function(){
  if (!me().admin) return [];
  var c = counts(), out = [];
  if (c.confirm) out.push({ id: 'leadsrc2-confirm', level: 'amber', key: 'leadsrc2', title: '🏷 Lead sources to confirm (' + c.confirm + ')', text: 'Active jobs / leads this month run by a PM where the lead source is unknown or disputed.', fixes: [{ label: 'Open', run: openPanel }] });
  if (c.dups) out.push({ id: 'leadsrc2-dups', level: 'amber', key: 'leadsrc2', title: '🔗 Possible duplicates (' + c.dups + ')', text: 'The same job in the CRM more than once (same house and street, same name or contact) — one card per house. Merge keeps the job, else the earliest.', items: c.dupKeys, fixes: [{ label: 'Open', run: openPanel }] });   /* patch DUPGROUP: the ✕ content is the clusters */
  return out;
});
SI.call(W, bar, 15000);   /* the page's own lists only — nothing here reaches the cloud */
SI.call(W, scanFresh, 5000);   /* the same: the page's lists; a save happens only when a new record IS the same job */
ST.call(W, bar, 6000);

W._gcLeadSrc2 = { atCreate: atCreate, handOut: handOut, matchesFor: matchesFor, merge: merge, mergePair: mergePair, unmerge: unmerge, onNew: onNew, confirmItems: confirmItems, choose: choose,
  dupPairs: dupPairs, dupClusters: dupClusters, mergeCluster: mergeCluster, noneSame: noneSame, dupSeen: dgSeen, scanFresh: scanFresh, notDup: notDup, mergedLately: mergedLately, tagOf: tagOf, tagHtml: tagHtml, paintDrawer: paintDrawer, open: openPanel, bar: bar, counts: counts, archivedLeads: archivedLeads, me: me };
try { console.log('[GC] 🏷 Lead source when it is made · same job never twice · 🏷 Lead source to confirm (patch LEADSRC2) — _gcLeadSrc2'); } catch (e) {}
})();
