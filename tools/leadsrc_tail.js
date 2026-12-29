/* ═══ patch LEADSRC (__GC_PATCH_LEADSRC_CHECK__) ═══ (+ patch LEADSRC-AUTO __GC_PATCH_LEADSRC_AUTO__, owner 12/14: a confident GrayCo lead is never a question) the owner's lead-source check (12/10).
   Owner: "Make sure any lead in our CRM that we give to a PM or anyone counts as a GrayCo lead … Only jobs that are not anywhere in our
   system are automatically that PM's lead. I do want to qualify leads for a couple of months until we know this is working correctly.
   When it comes to money, P&L and commissions, it needs to be exactly right to use." The rule is window.GCLeadCheck
   (netlify/functions/_lib/leadcheck.js, the same file the server runs). Here, in the page:
     · a NEW job (made here — LEADSRC2's atCreate — or arriving from the server) is matched at once against the page's lists, then by the
       server against every store and the company e-mail (lead-source.js 'propose'); while the "Lead-source check" switch is ON the answer
       is only PROPOSED: job.leadSrcCheck.state 'pending' and a ✅ Approvals card (kind lead_source, Owner / Admin, never automatic):
       ✅ GrayCo lead · 👤 <PM>'s own lead · 🔎 Show matches.
     · pending → "⏳ Lead source pending owner OK" on every pay figure that depends on the lead source, and LEFT OUT of payable totals:
       _gcCalcCommission (statement), _gcQueueCommissionForJob (payroll / check run — never queued), _gcJobCommission, _gcCommissionForJob,
       _gcPmJobPay / _gcMyPayRow (PM pay), _gcSourceGatedPay / _gcMatrixPay / _gcSourceAwarePay (My Pay, the P&L commission line).
     · a decision is saved on the job (the fields every engine reads) with its log line (who, when, what matched, old → new), archived on the
       server (gc_leadsrc_decisions). An unpaid commission is worked out again; a paid one is never touched — an adjustment line waits on
       ✅ Approvals for the owner's OK. Jobs made before the check keep their values; "🔎 Re-check" (Owner / Admin) only makes a card.
     · ✏️ Edit Project, under the PM: the job's lead-source line + 🔎 Re-check. Admin warnings: "⏳ Lead sources pending owner OK (N)" →
       a side panel with the switch (only the Owner / Admin role can turn it off) and the pending jobs.
   Role-gated (never a name). No pop-ups. No timers that reach the cloud: the cloud is asked only when a new job appears, when a person taps,
   and once when the page opens (the switch). Console: window._gcLeadChk */
(function(){
'use strict';
var W = window, D = document;
if (W._gcLeadChk) return;
var LC = W.GCLeadCheck; if (!LC) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, RI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
var PEND = LC.PENDING_TEXT;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function users(){ return arr(crm().users); }
function projects(){ return arr(crm().projects); }
function job(id){ return projects().filter(function(p){ return p && s(p.id) === s(id); })[0] || null; }
function lsJ(k, d){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function lsPut(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function money(v){ return '$' + LC.r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
/* the signed-in person: Owner / Admin by ROLE (the sign-in's admin flag, or the people list's role), never a name */
function me(){
  var m = {}; try { m = W._gcPmTrack ? W._gcPmTrack.me() : {}; } catch (e) {}
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = m.u || LC.userFor(users(), em) || {};
  var authAdmin = false; try { authAdmin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  var admin = (LC.isAdminOwner(u) || authAdmin || !!m.admin) && !LC.isOffice(u) && !/^office@/.test(em);
  return { u: u, name: s(u.name || m.name), email: em || low(u.email), admin: admin, priv: admin || !!m.priv || LC.isOffice(u) };
}
function post(fn, body){
  return W.fetch('/.netlify/functions/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'bad answer (' + r.status + ')' }; }); }, function(e){ return { ok: false, error: 'No internet' }; });
}
function get(q){ return W.fetch('/.netlify/functions/lead-source?' + q, { cache: 'no-store' }).then(function(r){ return r.json(); }).catch(function(){ return { ok: false }; }); }

/* ── the switch (read once when the page opens; kept on this computer for the next opening) ── */
var CFG = LC.cfgOf(lsJ('gc_leadsrc_cfg', null)), CFG_OK = !!lsJ('gc_leadsrc_cfg', null), CAN = false;
function setCfg(c){ CFG = LC.cfgOf(c); CFG_OK = true; lsPut('gc_leadsrc_cfg', CFG); }
function loadCfg(){
  return get('cfg=1').then(function(j){
    if (!j || !j.ok) return CFG;
    CAN = !!j.canChange;
    if (!s(j.cfg && j.cfg.since) && j.cfg && j.cfg.on !== false) return post('lead-source', { action: 'cfg-init' }).then(function(k){ if (k && k.ok) setCfg(k.cfg); return CFG; });
    setCfg(j.cfg); return CFG;
  });
}
function cfgNow(){ return CFG_OK ? CFG : null; }
function pending(j){ return LC.isPending(j, cfgNow()); }

/* ── what the page has, for the matcher (the server checks every store and the e-mail as well) ── */
function stores(){
  var c = crm(), un = []; try { un = W._gcMsgUnsorted ? arr(W._gcMsgUnsorted()) : []; } catch (e) {}
  var arch = []; try { arch = W._gcLeadSrc2 && W._gcLeadSrc2.archivedLeads ? arr(W._gcLeadSrc2.archivedLeads()) : []; } catch (e) {}
  return { customers: arr(c.customers).length ? c.customers : arr(W._graycoCustomers), leads: arr(c.leads).length ? c.leads : arr(W._gcLeadsState), archivedLeads: arch,
    inbox: arr(W._gcLeadInboxItems || W._gcInboxItems), calls: arr(W._gcCallLog), texts: arr(W._gcTextThreads), unsorted: un,
    bids: [].concat(arr(c.bids), arr(W._gcBidsState)), jobs: projects(), schedule: arr(c.schedule) };
}
function creatorOf(j){ return s(j && (j.createdByPm || j.createdBy || j.enteredBy || j.addedBy)); }
function localProposal(j, creator){
  var who = s(creator) || creatorOf(j), u = LC.userFor(users(), who);
  return LC.propose(j, { records: LC.collect(stores()), mail: [], mailChecked: false, users: users(), creator: who, creatorUser: u, at: LC.bornAt(j) || Date.now() });
}
function slimJob(j){ var o = {}; ['id', 'name', 'client', 'clientName', 'customer', 'company', 'address', 'jobAddress', 'city', 'zip', 'phone', 'clientPhone', 'email', 'clientEmail', 'type', 'jobType', 'leadKind', 'bidRole', 'gc', 'isCommercial',
  'createdAt', 'created', 'createdBy', 'createdByPm', 'leadId', 'customerId', 'inboxId', 'leadInboxId', 'websiteLead', 'rsLeadId', 'partnerId', 'origin', 'source', 'commissionSource', 'sourceKind', 'leadSource', 'channel', 'websiteForm', 'fromLeadId', 'sourceLeadId', 'mailbox', 'inboxMailbox', 'toNumber', 'calledNumber'].forEach(function(k){ if (j && j[k] != null && typeof j[k] !== 'object') o[k] = j[k]; });
  if (j && j.contact && typeof j.contact === 'object') o.contact = { name: j.contact.name, phone: j.contact.phone, email: j.contact.email }; return o; }

/* ── saving a job through the CRM's own list (the history added, like PMTRACK) ── */
function manual(what){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(what); } catch (e) {} ST.call(W, function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function saveJob(id, fn, meta){
  var set = W._setProjects; var ok = false, PT = W.GCPmTrackCore;
  var put = function(prev){ return arr(prev).map(function(p){
    if (!p || s(p.id) !== s(id)) return p;
    var q = fn(Object.assign({}, p)); if (!q) return p;
    try { if (PT) q = PT.withHistory(p, q, meta || { auto: 'lead-source check' }); } catch (e) {}
    q.updatedAt = q.savedAt = nowIso(); ok = true; return q; }); };
  manual('lead source');
  try { if (typeof set === 'function') set(put); } catch (e) {}
  try { if (Array.isArray(crm().projects)) crm().projects = put(crm().projects); } catch (e) {}
  try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
  return ok;
}
function logDecision(entry){ return post('lead-source', { action: 'decision', entry: entry }); }

/* ══ 1. a new job: proposed at once, then the server's full answer, then the card ══ */
function born(j){ return LC.bornAt(j); }
function isNewJob(j){ var c = cfgNow(); return !!(j && c && c.since && born(j) >= LC.ms(c.since)); }
function stampNew(j, creator){
  if (!j || typeof j !== 'object' || j.leadSrcCheck || !CFG_OK) return j;
  if (!born(j)) j = Object.assign({}, j, { createdAt: j.createdAt || nowIso() });
  var c = cfgNow(); if (!c || !c.since || born(j) < LC.ms(c.since)) return j;   /* made before the check: it keeps its values */
  try {
    var la = W.GCLeadOriginUI && W.GCLeadOriginUI.answerFor ? W.GCLeadOriginUI.answerFor(j) : null;   /* patch LEADAUTO: made from a lead that is already decided — the same answer, no card */
    if (la) return Object.assign({}, j, LC.decisionFields(Object.assign({}, j, { leadSrcCheck: { v: 1, log: [], proposed: la.source, owner: la.owner, label: la.source === 'self' ? la.owner + '’s own lead' : 'GrayCo lead', why: 'the lead’s own answer' } }), la.source, { name: la.by }, Date.now(), 'from its lead').fields);
    var p = localProposal(j, creator);
    var o = Object.assign({}, j, LC.stampFields(j, p, { on: c.on, now: Date.now(), noAuto: !!c.on }));   /* patch LEADSRC-AUTO: the server's full answer decides an automatic one */
    if (!c.on) return o;   /* the check is off: the rule decided at once (logged on the job) */
    ST.call(W, function(){ refine(s(o.id), creator); }, 400);
    return o;
  } catch (e) { return j; }
}
var BUSY = {};
/* the server's answer (every store + the company e-mail), then the ✅ Approvals card */
function refine(id, creator){
  if (BUSY[id]) return; BUSY[id] = 1;
  var j0 = job(id); if (!j0 || !j0.leadSrcCheck || j0.leadSrcCheck.state !== 'pending' || s(j0.leadSrcCheck.cardId)) { delete BUSY[id]; return; }
  var cr = s(creator) || s(j0.leadSrcCheck.creator) || creatorOf(j0);
  post('lead-source', { action: 'propose', job: slimJob(j0), creator: cr, at: j0.leadSrcCheck.at && born(j0) ? new Date(born(j0)).toISOString() : '' }).then(function(r){
    var p = r && r.ok && r.proposal ? r.proposal : null, j = job(id); if (!j || !j.leadSrcCheck) return null;
    if (p && p.auto && p.proposed === 'company') return autoDecide(id, p, null);   /* patch LEADSRC-AUTO: never a question */
    if (p) {
      var cur = j.leadSrcCheck, again = LC.stampFields(j, p, { on: true, now: Date.now() }).leadSrcCheck;
      saveJob(id, function(q){ q.leadSrcCheck = Object.assign({}, cur, { proposed: again.proposed, owner: again.owner, label: again.label, why: again.why, first: again.first, matches: again.matches, evidence: again.evidence,
        mailChecked: again.mailChecked, ask: s(p.ask), log: arr(cur.log).concat([{ at: nowIso(), by: 'auto', action: 'proposed', from: cur.proposed, to: again.proposed, owner: again.owner, matched: 'the server checked every store' + (again.mailChecked ? ' and the company e-mail' : '') + ': ' + again.why }]) }); return q; },
        { auto: 'lead-source check (server)', why: again.label });
    }
    var j2 = job(id) || j, lc = j2.leadSrcCheck;
    return post('portal', { action: 'approval', op: 'queue', kind: LC.KIND, projectId: id, job: { id: id, name: s(j2.name), commissionSource: s(j2.commissionSource) }, proposal: lc }).then(function(q){
      if (q && q.ok) { saveJob(id, function(x){ x.leadSrcCheck = Object.assign({}, x.leadSrcCheck, { cardId: s(q.id) }); return x; }, { auto: 'lead-source check', why: 'card on ✅ Approvals' });
        logDecision({ job: id, name: s(j2.name), action: 'card', to: lc.proposed, owner: lc.owner, matched: lc.label + ' — ' + lc.why });
        try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} }
    });
  }).then(function(){ delete BUSY[id]; }, function(){ delete BUSY[id]; });
}
/* jobs that arrived from elsewhere (the server's GrayCo Photos import, another computer) and were not stamped yet — looked at when the
   page's lists change (no timer of its own); only the office / admins' pages, or the job's own creator, do it */
function sweepNew(){
  try {
    if (!CFG_OK || !CFG.since) return 0;
    var m = me(); if (!m.name) return 0;
    var n = 0;
    projects().forEach(function(j){
      if (!j || !j.id || j.deleted) return;
      if (j.leadSrcCheck) { if (j.leadSrcCheck.state === 'pending' && !s(j.leadSrcCheck.cardId) && (m.priv || low(j.leadSrcCheck.creator) === low(m.name))) refine(s(j.id)); return; }
      if (!isNewJob(j) || !(m.priv || low(creatorOf(j)) === low(m.name))) return;
      var st = stampNew(j, creatorOf(j)); if (st === j || !st.leadSrcCheck) return;
      saveJob(s(j.id), function(q){ return Object.assign(q, { leadSrcCheck: st.leadSrcCheck }, CFG.on && st.leadSrcCheck.state !== 'confirmed' ? {} : st); }, { auto: 'lead-source check', why: st.leadSrcCheck.label }); n++;
    });
    return n;
  } catch (e) { return 0; }
}
var SW_T = 0; function sweepSoon(){ if (SW_T) return; SW_T = ST.call(W, function(){ SW_T = 0; sweepNew(); ownerSweep(); autoSweep(); }, 1500); }

/* ══ patch LEADSRC-AUTO (owner 12/14: "why is this a question, it's from our website") ══
   The server's answer says "auto" only when it came in through a company channel, no team member made it and nothing ties it to a person
   (window.GCLeadCheck.autoOf). Then the job is decided GrayCo lead at once — logged "auto: company channel <name>", no card, its commission /
   P&L line / PM pay counted right away. A card already waiting for such a job is closed through the normal ✅ Approvals door (op lsdone,
   marked auto) from an Owner / Admin's page. The Owner / Admin can still change it on the job ("Change source", logged). */
function autoDecide(id, p, card){
  var j = job(id); if (!j) return Promise.resolve({ ok: false });
  var lc0 = j.leadSrcCheck && typeof j.leadSrcCheck === 'object' ? j.leadSrcCheck : { v: 1, log: [] };
  if (lc0.state === 'confirmed' && !(card && card.status === 'waiting')) return Promise.resolve({ ok: true, already: true });
  var ch = s(p.auto && p.auto.channel), by = 'auto: company channel ' + ch, t = Date.now();
  var cur = Object.assign({}, lc0, { state: 'pending', proposed: 'company', owner: '', label: s(p.label), why: s(p.why), first: p.first || lc0.first || null,
    matches: arr(p.matches).map(function(m){ return { store: m.store, channel: m.channel, id: m.id, at: m.at, via: m.via }; }), mailChecked: !!p.mailChecked });
  var d = lc0.state === 'confirmed' ? null : LC.decisionFields(Object.assign({}, j, { leadSrcCheck: cur }), 'company', { name: by }, t, s(p.auto && p.auto.why));
  if (d) {
    d.fields.leadSrcCheck.auto = { channel: ch, at: new Date(t).toISOString() };
    saveJob(id, function(q){ return Object.assign(q, d.fields); }, { auto: by, why: 'Lead source: GrayCo lead (' + by + ')' });
    logDecision(Object.assign({}, d.entry, { action: 'auto', by: by, note: s(p.auto && p.auto.why) }));
  }
  var cid = s((card && card.id) || lc0.cardId), c = card || (cid ? itemOf(cid) : null);
  var closing = cid && (!c || c.status === 'waiting') && me().admin && W._gcApprovalAct ? Promise.resolve(W._gcApprovalAct(cid, 'lsdone', { choice: 'company', auto: true, channel: ch, note: by })) : Promise.resolve(null);   /* the server answers only a waiting card */
  return closing.then(function(r){ try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} return { ok: true, auto: true, channel: ch, card: r }; });
}
/* the jobs still waiting (cards made before this rule): asked once per page opening, Owner / Admin's page only, when the lists change */
var AUTO_SEEN = {};
function autoSweep(){
  try {
    var m = me(); if (!m.admin) return 0; var n = 0;
    projects().forEach(function(j){
      var lc = j && j.leadSrcCheck; if (!j || !j.id || j.deleted || !lc || lc.state !== 'pending' || AUTO_SEEN[j.id]) return;
      AUTO_SEEN[j.id] = 1; n++;
      var id = s(j.id), cr = s(lc.creator) || creatorOf(j);
      post('lead-source', { action: 'propose', job: slimJob(j), creator: cr, at: born(j) ? new Date(born(j)).toISOString() : '' }).then(function(r){
        var p = r && r.ok && r.proposal; if (p && p.auto && p.proposed === 'company') return autoDecide(id, p, lc.cardId ? itemOf(lc.cardId) : null);
      });
    });
    return n;
  } catch (e) { return 0; }
}

/* owner 12/10 ("any lead from nick or grayco means grayco leads" · "nick or wesley / admins … we dont get commission so make it grayco lead"):
   a job credited as the own lead of an Owner / Admin (by ROLE; the Owner 1 / 2 seats are admins) or of GrayCo itself is mapped to a GrayCo
   lead — no card, no review line, no commission effect (owners / admins get no commission; a paid entry is never touched). Logged.
   Done by the Owner / Admin's page only, when the lists change (no timer of its own). */
function ownerSweep(){
  try {
    var m = me(); if (!m.admin) return 0; var n = 0, U = users();
    projects().forEach(function(j){
      if (!j || !j.id || j.deleted) return;
      var r = LC.ownerRule(j, U, []); if (!r) return;
      var d = LC.ownerFields(j, r, Date.now());
      if (saveJob(s(j.id), function(q){ return Object.assign(q, d.fields); }, { auto: 'owner / admin lead → GrayCo', why: r.why })) { logDecision(d.entry); n++; }
    });
    return n;
  } catch (e) { return 0; }
}

/* ══ 2. the money: pending is never paid, never guessed ══ */
function pendingCalc(opts){
  var o = opts || {};
  return { pm: s(o.pm), source: 'pending', pending: true, revenue: LC.r2(o.revenue), msTax: 0, overheadPct: 0, overhead: 0, expenses: LC.r2(o.expenses), profit: 0, pmPct: 0, pmShare: 0, graycoShare: 0,
    gated: true, gateReason: PEND + ' — the commission is worked out once the owner confirms GrayCo lead or the PM’s own lead.', structureUsed: PEND,
    steps: [{ label: 'Job revenue', amount: LC.r2(o.revenue), note: '' }, { label: PEND, amount: 0, note: 'not in payable totals or payroll until the owner confirms the lead source', bold: true }] };
}
function decidedOf(j){ var lc = j && j.leadSrcCheck; return lc && lc.state === 'confirmed' && lc.decided ? lc.decided : null; }
var WRAP = {
  _gcCalcCommission: function(f){ return function(opts){
    var j = opts && opts.jobId ? job(opts.jobId) : null;
    if (j && pending(j)) return pendingCalc(opts);
    var d = decidedOf(j); if (d) opts = Object.assign({}, opts, { source: d.source === 'self' ? 'self' : 'gray' });   /* the owner's decision, not the job's source words */
    return f.call(this, opts); }; },
  _gcQueueCommissionForJob: function(f){ return function(pid){
    var j = job(pid); if (j && pending(j)) return Promise.resolve({ ok: false, pending: true, why: PEND });
    return f.apply(this, arguments); }; },
  _gcJobCommission: function(f){ return function(jb){
    var r = f.apply(this, arguments);
    if (jb && pending(jb) && r && typeof r === 'object') return Object.assign({}, r, { commission: 0, ready: false, pending: true, netProfit: r.grossProfit, note: PEND });
    return r; }; },
  _gcCommissionForJob: function(f){ return function(jb){
    var r = f.apply(this, arguments);
    if (jb && pending(jb) && r && typeof r === 'object') { var o = Object.assign({}, r, { pending: true, note: PEND, sourceLabel: PEND }); ['pmShare', 'pmAmount', 'amount', 'pay'].forEach(function(k){ if (k in o) o[k] = 0; }); return o; }
    return r; }; },
  _gcPmJobPay: function(f){ return function(jb){
    if (jb && pending(jb)) return { job: s(jb.id), runner: s(jb.pm || jb.soldBy), bringer: '', billed: 0, costs: 0, margin: 0, kind: '', method: 'pending', pool: 0, runnerAmt: 0, bringerAmt: 0, toGrayCo: 0,
      pending: true, note: PEND, shareOf: function(){ return 0; } };
    return f.apply(this, arguments); }; },
  _gcResolvePayStructure: function(f){ return function(jb, pu){
    var d = decidedOf(jb);
    if (d) jb = Object.assign({}, jb, d.source === 'self' ? { ownLead: true, leadIsMine: true, graycoOrigin: false, assignedByAdmin: false, addedBy: '', createdBy: '', isTPA: false } : { graycoOrigin: true, ownLead: false, leadIsMine: false, leadOwner: '', leadType: '', addedBy: '', createdBy: '', enteredBy: '', ccOwner: '' });   /* the old "a PM entered it = his lead" rule never reads a decided GrayCo job */
    return f.call(this, jb, pu); }; },
  _gcLeadSrcOwns: function(f){ return function(p){ if (p && (p.leadSrcCheck || isNewJob(p))) return true; return f.apply(this, arguments); }; }
};
/* the book engines walk the job list: they get it without the pending jobs, and say which were left out */
['_gcSourceGatedPay', '_gcMatrixPay', '_gcSourceAwarePay'].forEach(function(nm){
  WRAP[nm] = function(f){ return function(){
    var c = W._crm, all = c && Array.isArray(c.projects) ? c.projects : null, out;
    if (!all) return f.apply(this, arguments);
    var left = all.filter(function(p){ return p && pending(p); });
    if (!left.length) return f.apply(this, arguments);
    c.projects = all.filter(function(p){ return !(p && pending(p)); });
    try { out = f.apply(this, arguments); } finally { if (W._crm === c) c.projects = all; }
    if (out && typeof out === 'object') { out.pendingJobs = left.map(function(p){ return { id: s(p.id), name: s(p.name), pm: s(p.pm) }; }); out.pendingNote = PEND; }
    return out; }; };
});
function wrapAll(){
  var miss = 0;
  Object.keys(WRAP).forEach(function(nm){
    var f = W[nm]; if (typeof f !== 'function') { miss++; return; }
    if (f.__leadsrc) return;
    var w = WRAP[nm](f); Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__leadsrc = true; w.__leadsrcOrig = f;
    try { W[nm] = w; } catch (e) {}
  });
  return miss;
}
/* other patches re-wrap these now and then: looked at again for a minute after the page opens (this page only, nothing reaches the cloud) */
var WT = 0, WI = RI.call(W, function(){ wrapAll(); if (++WT > 60) { try { clearInterval(WI); } catch (e) {} } }, 1000);
wrapAll();
/* a lead's tag ("GrayCo lead" / "own lead") says pending while it is */
function wrapTag(){ var L2 = W._gcLeadSrc2; if (!L2 || !L2.tagOf || L2.tagOf.__leadsrc) return; var t = L2.tagOf;
  L2.tagOf = function(r){ if (r && pending(r)) return { self: false, text: PEND, why: s(r.leadSrcCheck && r.leadSrcCheck.label) }; return t.apply(this, arguments); }; L2.tagOf.__leadsrc = true; }
/* LEADSRC2's atCreate (a job a person makes here) → stamped at once */
function wrapCreate(){ var L2 = W._gcLeadSrc2; if (!L2 || !L2.atCreate || L2.atCreate.__leadsrc) return !!L2; var a = L2.atCreate;
  L2.atCreate = function(rec, kind){ var o = a.apply(this, arguments); try { if (kind === 'job') o = stampNew(o, me().name); else if (kind === 'lead' && o && !o.leadSrcLead && CFG_OK) { var p = localProposal(o, me().name);
    o = Object.assign({}, o, { leadSrcLead: { at: nowIso(), proposed: p.proposed, owner: p.owner, label: p.label, why: p.why, matches: arr(p.matches).slice(0, 10).map(function(m){ return { store: m.store, channel: m.channel, at: m.at, via: m.via }; }) } }); } } catch (e) {} return o; };
  L2.atCreate.__leadsrc = true; return true; }

/* ══ 3. the decision ══ */
function itemOf(id){ try { var q = W._gcCustApprovals ? W._gcCustApprovals() : null; return q ? arr(q.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null : null; } catch (e) { return null; } }
function checkStatus(id){ var q = lsJ('gc_check_queue', []); var c = arr(q).filter(function(x){ return x && s(x.id) === s(id); })[0]; return c ? s(c.status) : ''; }
function paidLog(){ var l = lsJ('gc_commission_paid', {}); return l && !Array.isArray(l) && typeof l === 'object' ? l : {}; }
/* what a confirmed change does to a commission already worked out (never a paid one by itself) */
function moneyAfter(j, choice, m){
  var pid = s(j.id), e = paidLog()[pid], hp = Number(((e && e.hand) || {})[s(e && e.pm).toLowerCase()]) || 0; if (!e || (e.hand && !e.checkId && !e.checkId2)) return Promise.resolve({ action: 'none' });
  var calc = null;
  try { calc = W._gcCalcCommission ? W._gcCalcCommission({ pm: s(e.pm), source: choice === 'self' ? 'self' : 'gray', revenue: e.revenue, expenses: e.expenses, isMS: Number(e.msTax) > 0, jobId: pid }) : null; } catch (x) { calc = null; }
  if (!calc) return Promise.resolve({ action: 'none', why: 'the commission rules are not loaded' });
  var eff = LC.commissionEffect({ entry: e, checkStatus: checkStatus(e.checkId), newSource: choice, newAmount: Math.max(0, calc.pmShare - hp) });
  if (eff.action === 'recalc') {
    /* not paid yet: the waiting check and the old working are archived (never purged), then the normal run works it out again */
    var log = paidLog(), q = lsJ('gc_check_queue', []), arch = lsJ('gc_commission_recalc_archive', []);
    var old = arr(q).filter(function(c){ return c && s(c.jobId) === pid && /commission/i.test(s(c.type)) && s(c.status) === 'entered'; });
    arch.push({ at: nowIso(), by: m.name, jobId: pid, why: 'lead source confirmed ' + choice, entry: log[pid], checks: old });
    lsPut('gc_commission_recalc_archive', arch.slice(-2000));
    lsPut('gc_check_queue', W._gcOweOnce ? W._gcOweOnce.archive(arr(q), old, 'Lead source confirmed: worked out again.') : arr(q).filter(function(c){ return old.indexOf(c) < 0; }));   /* patch OWEONCE: archived in place, or the cloud brings it back */
    if (e.hand) log[pid] = { pm: e.pm, amount: hp, at: e.at, by: e.by, hand: e.hand, paid: true }; else delete log[pid];   /* a part paid by hand stays on file */
    lsPut('gc_commission_paid', log);
    try { if (W._supaUpsert) { W._supaUpsert('gc_commission_paid', log); W._supaUpsert('gc_check_queue', lsJ('gc_check_queue', [])); W._supaUpsert('gc_commission_recalc_archive', lsJ('gc_commission_recalc_archive', [])); } } catch (x) {}
    logDecision({ job: pid, name: s(j.name), action: 'recalc', from: s(e.source), to: choice, note: 'unpaid commission ' + money(eff.from) + ' worked out again' });
    return Promise.resolve(W._gcQueueCommissionForJob ? W._gcQueueCommissionForJob(pid) : null).then(function(r){ return Object.assign(eff, { result: r }); }, function(){ return eff; });
  }
  if (eff.action === 'adjust') {
    var line = LC.adjustmentLine(j, eff, m.u, Date.now(), 'lead source confirmed ' + (choice === 'self' ? 'own lead' : 'GrayCo lead') + ' after the commission was paid');
    logDecision({ job: pid, name: s(j.name), action: 'adjust', from: s(e.source), to: choice, note: 'paid ' + money(eff.from) + ', correct ' + money(eff.to) + ' — adjustment waits for the owner', adj: line });
    return post('portal', { action: 'approval', op: 'queue', kind: LC.ADJ_KIND, projectId: pid, job: { id: pid, name: s(j.name) }, adj: line }).then(function(){ try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (x) {} return Object.assign(eff, { line: line }); });
  }
  return Promise.resolve(eff);
}
/* choice 'company' | 'self'; card = the ✅ Approvals item (or null from the panel) */
function decide(jobId, choice, card, note, opt){
  var m = me(); if (!m.admin) return Promise.resolve({ ok: false, error: 'Only the Owner / Admin role decides a lead source.' });
  if (!/^(company|self)$/.test(choice)) return Promise.resolve({ ok: false, error: 'GrayCo lead or own lead?' });
  var j = job(jobId); if (!j) return Promise.resolve({ ok: false, error: 'The job is not on this computer’s list yet — try again in a moment.' });
  var cm = (card && card.meta) || {};
  if (!j.leadSrcCheck || cm.recheck) {   /* a re-check of a job made before the check: the card carries the proposal */
    j = Object.assign({}, j, { leadSrcCheck: Object.assign({}, j.leadSrcCheck || { v: 1, log: [] }, { state: 'pending', proposed: s(cm.proposed), owner: s(cm.owner), creator: s(cm.creator), label: s(cm.label), why: s(cm.why),
      matches: arr(cm.matches), evidence: arr(cm.evidence), log: arr(j.leadSrcCheck && j.leadSrcCheck.log).concat([{ at: s(card && card.createdAt) || nowIso(), by: s(cm.by) || 'an admin', action: 'recheck', from: LC.storedOf(j), to: s(cm.proposed), matched: s(cm.label) }]) }) });
  }
  if (choice === 'self' && !s(j.leadSrcCheck.owner)) j.leadSrcCheck.owner = s(cm.pmName || cm.creator || j.leadSrcCheck.creator || j.createdBy || j.pm);
  if (choice === 'self' && LC.isOwnerPerson(j.leadSrcCheck.owner, users(), [])) return Promise.resolve({ ok: false, error: j.leadSrcCheck.owner + ' is an Owner / Admin — owners and admins get no own-lead commission; it is a GrayCo lead.' });   /* owner 12/10 */
  var d = LC.decisionFields(j, choice, m.u.name ? m.u : { name: m.name }, Date.now(), note);
  var before = job(jobId);
  saveJob(jobId, function(q){ return Object.assign(q, d.fields); }, { by: m.name, why: 'Lead source: ' + (choice === 'self' ? d.fields.leadOwner + '’s own lead' : 'GrayCo lead') + ' (owner’s check)' });
  logDecision(opt && opt.override ? Object.assign({}, d.entry, { action: 'override' }) : d.entry);   /* patch LEADSRC-AUTO: ✏️ Change source is one "override" line */
  var closing = card && card.id && W._gcApprovalAct ? Promise.resolve(W._gcApprovalAct(card.id, 'lsdone', { choice: choice, note: s(note) })) : Promise.resolve(null);
  return closing.then(function(){ return moneyAfter(Object.assign({}, before, d.fields), choice, m); }).then(function(money){ return { ok: true, fields: d.fields, money: money }; });
}
/* an adjustment line, after the owner's OK: more owed → a commission check on the next run; less → noted as owed back (never taken by itself) */
function adjust(card, add){
  var m = me(); if (!m.admin) return Promise.resolve({ ok: false, error: 'Only the Owner / Admin role answers an adjustment.' });
  var a = (card && card.meta && card.meta.adj) || null; if (!a) return Promise.resolve({ ok: false, error: 'No adjustment.' });
  var rec = null;
  if (add) {
    var list = lsJ(LC.ADJ_KEY, []); list.push(Object.assign({}, a, { status: a.delta >= 0 ? 'check queued' : 'owed back — the owner settles it', okBy: m.name, okAt: nowIso() })); lsPut(LC.ADJ_KEY, list);
    try { if (W._supaUpsert) W._supaUpsert(LC.ADJ_KEY, list); } catch (e) {}
    if (a.delta > 0 && W._gcDraftCheck) rec = W._gcDraftCheck({ dir: 'out', emp: s(a.pm), amount: LC.r2(a.delta), type: 'commission', ref: 'Commission adjustment — ' + s(a.jobId) + ' (lead source confirmed by ' + m.name + ')', jobId: s(a.jobId) });
  }
  logDecision({ job: s(a.jobId), action: add ? 'adjust-ok' : 'adjust-no', note: (add ? 'adjustment ' : 'no adjustment: ') + money(a.delta) + (rec ? ' (check ' + s(rec.id) + ')' : ''), adj: a });
  return Promise.resolve(W._gcApprovalAct ? W._gcApprovalAct(card.id, 'lsdone', { choice: add ? 'add' : 'none' }) : null).then(function(){ return { ok: true, check: rec }; });
}
/* 🔎 Re-check (Owner / Admin): the matcher runs, a card is made — nothing on the job changes */
function recheck(jobId){
  var m = me(); if (!m.admin) return Promise.resolve({ ok: false, error: 'Only the Owner / Admin role re-checks a lead source.' });
  var j = job(jobId); if (!j) return Promise.resolve({ ok: false, error: 'No such job.' });
  var cr = creatorOf(j);
  return post('lead-source', { action: 'propose', job: slimJob(j), creator: cr, at: born(j) ? new Date(born(j)).toISOString() : '' }).then(function(r){
    var p = r && r.ok && r.proposal ? r.proposal : localProposal(j, cr);
    return post('portal', { action: 'approval', op: 'queue', kind: LC.KIND, recheck: true, projectId: s(j.id), job: { id: s(j.id), name: s(j.name), commissionSource: s(j.commissionSource) }, proposal: p }).then(function(q){
      logDecision({ job: s(j.id), name: s(j.name), action: 'recheck', from: LC.storedOf(j), to: p.proposed, owner: p.owner, matched: p.label + ' — ' + p.why });
      try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {}
      return { ok: !!(q && q.ok), proposal: p, card: q && q.id, error: q && q.error };
    });
  });
}
/* 🔎 Show matches: the Owner / Admin get the full list from the server (e-mail subject, mailbox); everyone else what the card holds */
function matchesHtml(list, ev){
  function row(x){ return '<li data-lsm="' + esc(x.store) + '">' + esc(LC.ymd(x.at)) + ' · <b>' + esc(x.channel) + '</b>' + (x.name ? ' “' + esc(x.name) + '”' : '') + (x.gone ? ' (archived / lost)' : '') + ' — same ' + esc(arr(x.via).join(', ')) +
    (x.mailbox ? ' · mailbox ' + esc(x.mailbox) : '') + (x.subject ? ' · “' + esc(x.subject) + '”' : '') + (x.why ? ' <i>(' + esc(x.why) + ')</i>' : '') + '</li>'; }
  return (list.length ? '<ul class="gcls-ul">' + list.map(row).join('') + '</ul>' : '<div class="gcls-mut">No earlier record anywhere in the CRM' + '.</div>') +
    (ev.length ? '<div class="gcls-mut" style="margin-top:4px">Evidence only (not counted):</div><ul class="gcls-ul">' + ev.map(row).join('') + '</ul>' : '');
}
function showMatches(box, card){
  var cm = (card && card.meta) || {}, m = me(), local = LC.matchesFor(cm, m.admin);
  box.innerHTML = matchesHtml(local.matches, local.evidence) + (m.admin ? '<div class="gcls-mut" data-lsm-live>Looking at the e-mail subjects…</div>' : '');
  if (!m.admin) return;
  var j = job(card.jobId || card.pid) || { id: card.jobId || card.pid };
  post('lead-source', { action: 'matches', job: slimJob(j), creator: s(cm.creator) || creatorOf(j), at: born(j) ? new Date(born(j)).toISOString() : '' }).then(function(r){
    if (r && r.ok && r.proposal) box.innerHTML = matchesHtml(arr(r.proposal.matches), arr(r.proposal.evidence)) + (r.proposal.mailChecked ? '' : '<div class="gcls-mut">The company e-mail could not be read just now.</div>');
    else { var l = box.querySelector('[data-lsm-live]'); if (l) l.textContent = 'The server did not answer — the list above is what the card holds.'; }
  });
}

/* ══ 4. ✅ Approvals: the card's own buttons ══ */
function css(){
  if (D.getElementById('gcls-css')) return;
  var st = D.createElement('style'); st.id = 'gcls-css';
  st.textContent = '.gcls-box{margin-top:8px;padding:10px 12px;border-radius:12px;background:#f0fdfa;border:1px solid #99f6e4;color:#1f2937;font:14px Arial,sans-serif}' +
    '.gcls-box b{color:#111827}.gcls-mut{color:#4b5563;font-size:12.5px}.gcls-ul{margin:4px 0 0;padding-left:18px;font-size:12.5px;color:#1f2937}' +
    '.gcls-b{min-height:40px;padding:8px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#111827;font-weight:800;cursor:pointer;margin:8px 8px 0 0;font-size:14px}' +
    '.gcls-b.go{background:#0f766e;border-color:#0f766e;color:#fff}.gcls-b.own{background:#7c3aed;border-color:#7c3aed;color:#fff}.gcls-b[disabled]{opacity:.55;cursor:default}' +
    '.gcls-msg{margin-top:6px;font-weight:700;color:#b91c1c}.gcls-ok{margin-top:6px;font-weight:700;color:#047857}' +
    '#gcls-panel{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);z-index:100250;background:#fff;color:#1f2937;box-shadow:-8px 0 24px rgba(0,0,0,.18);overflow:auto;padding:14px 16px;box-sizing:border-box;font:14px Arial,sans-serif}' +
    '#gcls-panel h2{font-size:17px;margin:0 0 6px}#gcls-panel h3{font-size:14.5px;margin:14px 0 4px}.gcls-row{border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;margin:6px 0}' +
    '.gcls-x{float:right;border:none;background:#e5e7eb;border-radius:8px;padding:8px 12px;font-weight:800;cursor:pointer;min-height:36px}.gcls-sw{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid #e5e7eb;border-radius:10px;background:#f9fafb}' +
    '.gcls-pend{display:inline-block;background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 9px;font:800 12px Arial,sans-serif}';
  D.head.appendChild(st);
}
function cardBlock(x){
  var cm = x.meta || {}, m = me(), adj = x.kind === LC.ADJ_KIND, wait = x.status === 'waiting';
  var h = '<div class="gcls-box" data-gcls-card="' + esc(x.id) + '">';
  if (adj) {
    var a = cm.adj || {};
    h += '<div><b>💲 Commission already paid</b> — paid ' + esc(money(a.paid)) + ', correct with the confirmed lead source ' + esc(money(a.correct)) + ' (' + (a.delta >= 0 ? '+' : '−') + esc(money(Math.abs(a.delta))) + ').</div>' +
      '<div class="gcls-mut">' + esc(a.why) + '. Nothing changes until you answer. ' + (a.delta >= 0 ? 'Add → a commission check for the difference on the next run.' : 'Add → noted as owed back; nothing is taken from a check by itself.') + '</div>';
    if (wait && m.admin) h += '<button type="button" class="gcls-b go" data-gcls-do="add">✅ Add adjustment line</button><button type="button" class="gcls-b" data-gcls-do="none">✖ No adjustment</button>';
  } else {
    var pmName = s(cm.pmName || cm.owner || cm.creator) || 'the PM';
    h += '<div><b>' + (cm.proposed === 'company' ? '🏢 Proposed: GrayCo lead' : '👤 Proposed: ' + esc(s(cm.owner)) + '’s own lead') + '</b>' + (cm.recheck ? ' <span class="gcls-mut">(🔎 re-check of an existing job — nothing changed yet)</span>' : '') + '</div>' +
      '<div class="gcls-mut">' + esc(cm.label) + ' · ' + esc(cm.why) + (cm.mailChecked ? ' · company e-mail checked' : ' · company e-mail not checked') + '</div>' +
      (cm.ask ? '<div class="gcls-mut" data-gcls-ask>Asked because ' + esc(cm.ask) + '.</div>' : '') +
      '<div class="gcls-mut">' + esc(PEND) + ': its commission, P&amp;L line and PM pay stay out of payable totals until you answer.</div>';
    if (wait && m.admin) h += '<button type="button" class="gcls-b go" data-gcls-do="company">✅ GrayCo lead</button>' + (LC.isOwnerPerson(pmName, users(), []) ? '' : '<button type="button" class="gcls-b own" data-gcls-do="self">👤 ' + esc(pmName) + '’s own lead</button>');
    h += '<button type="button" class="gcls-b" data-gcls-do="matches">🔎 Show matches (' + (arr(cm.matches).length + arr(cm.evidence).length) + ')</button><div data-gcls-matches></div>';
  }
  if (!wait) h += '<div class="gcls-ok"' + (x.decision && x.decision.auto ? ' data-gcls-auto' : '') + '>✓ ' + esc(x.decision ? (x.decision.choice === 'self' ? 'own lead' : x.decision.choice === 'company' ? 'GrayCo lead' : x.decision.choice) + ' — ' + x.decision.by : s(x.status)) + '</div>';
  else if (!m.admin) h += '<div class="gcls-mut">The Owner / Admin answers this one.</div>';
  return h + '<div data-gcls-say></div></div>';
}
function decorate(){
  lgEnsure();
  try {
    var cards = D.querySelectorAll('._apCard[data-id^="appr_leadsrc_"],._ap2Card[data-id^="appr_leadsrc_"],[data-ap^="appr_leadsrc_"],.apx-row[data-k^="ap2:appr_leadsrc_"]');   /* every ✅ Approvals list shape */
    if (!cards.length) return;
    css();
    Array.prototype.forEach.call(cards, function(el){
      var k = el.getAttribute('data-k'), id = el.getAttribute('data-id') || el.getAttribute('data-ap') || (k ? k.slice(4) : ''), x = itemOf(id);
      if (!x || !/^lead_source/.test(s(x.kind))) return;
      var sig = x.status + '|' + s(x.decision && x.decision.choice);
      var box = el.querySelector('[data-gcls-card]');
      if (box && box.getAttribute('data-sig') === sig) return;
      Array.prototype.forEach.call(el.querySelectorAll('button,textarea,input,._apBody'), function(b){ if (!b.closest('[data-gcls-card]')) b.style.display = 'none'; });   /* the e-mail buttons do not apply */
      Array.prototype.forEach.call(el.querySelectorAll('div,span,p'), function(z){ if (z.closest('[data-gcls-card]') || z.querySelector('[data-gcls-card]')) return; var tx = s(z.textContent);
        if (tx.length < 240 && /^(Approve sends|.*Goes to the customer$|→ goes to the office)/i.test(tx)) z.style.display = 'none'; });   /* nothing is sent and the office never answers it */
      var wrap = D.createElement('div'); wrap.innerHTML = cardBlock(x); var nb = wrap.firstChild; nb.setAttribute('data-sig', sig);
      if (box) box.replaceWith(nb); else el.appendChild(nb);
    });
  } catch (e) {}
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcls-do]'); if (!b) return;
  var box = b.closest('[data-gcls-card]'); if (!box) return;
  ev.preventDefault(); ev.stopPropagation();
  var x = itemOf(box.getAttribute('data-gcls-card')), a = b.getAttribute('data-gcls-do'), say = box.querySelector('[data-gcls-say]');
  if (!x) return;
  if (a === 'matches') { var mb = box.querySelector('[data-gcls-matches]'); if (mb.innerHTML) { mb.innerHTML = ''; return; } showMatches(mb, x); return; }
  Array.prototype.forEach.call(box.querySelectorAll('[data-gcls-do]'), function(z){ if (z.getAttribute('data-gcls-do') !== 'matches') z.disabled = true; });
  var pr = a === 'add' || a === 'none' ? adjust(x, a === 'add') : decide(s(x.jobId || x.pid), a, x);
  pr.then(function(r){
    if (!r || !r.ok) { say.className = 'gcls-msg'; say.textContent = (r && r.error) || 'Not saved — try again.'; Array.prototype.forEach.call(box.querySelectorAll('[data-gcls-do]'), function(z){ z.disabled = false; }); return; }
    say.className = 'gcls-ok';
    var mo = r.money || {};
    say.textContent = a === 'company' ? '✓ Saved: GrayCo lead.' : a === 'self' ? '✓ Saved: own lead.' : a === 'add' ? '✓ Adjustment line added.' : '✓ No adjustment.';
    if (mo.action === 'recalc') say.textContent += ' The unpaid commission is worked out again.';
    if (mo.action === 'adjust') say.textContent += ' The commission was already paid — an adjustment line waits for your OK on ✅ Approvals.';
  });
}, true);
var MO_T = 0;
try { new MutationObserver(function(){ if (MO_T) return; MO_T = ST.call(W, function(){ MO_T = 0; decorate(); }, 120); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {}

/* ══ 5. ✏️ Edit Project: the job's lead-source line + 🔎 Re-check ══ */
function statusText(j){
  var lc = j && j.leadSrcCheck;
  if (lc && lc.state === 'pending') return { pend: true, t: PEND + ' — proposed: ' + s(lc.label) };
  if (lc && lc.decided && lc.auto && lc.decided.source === 'company' && /^auto: company channel/.test(s(lc.decided.by))) return { auto: true, t: '🏢 GrayCo lead — automatic: came in via ' + s(lc.auto.channel) + ', no team member made it ' + LC.ymd(lc.decided.at) };   /* patch LEADSRC-AUTO */
  if (lc && lc.decided) return { t: (lc.decided.source === 'self' ? '👤 ' + s(lc.decided.owner) + '’s own lead' : '🏢 GrayCo lead') + ' — ' + (/^auto/.test(s(lc.decided.by)) ? '' : 'confirmed by ') + s(lc.decided.by) + ' ' + LC.ymd(lc.decided.at) };
  if (pending(j)) return { pend: true, t: PEND + ' — being checked' };
  var st = LC.storedOf(j); return { t: (st === 'self' ? '👤 Own lead' : st === 'company' ? '🏢 GrayCo lead' : 'Lead source not set') + ' (set before the lead-source check)' };
}
function wrapUnder(){
  var P = W._gcPmTrack; if (!P || !P.under || P.under.__leadsrc) return !!P;
  var u0 = P.under;
  P.under = function(e, j, z){
    var a = u0.apply(this, arguments);
    try {
      var base = j || z; if (!e || !base || !base.id) return a;
      var st = statusText(base), m = me(), kids = [e.jsx('span', { 'data-gcls-line': s(base.id), style: st.pend ? { background: '#fef3c7', color: '#92400e', borderRadius: 999, padding: '2px 9px', fontWeight: 800 } : { fontWeight: 700 }, children: st.t })];
      if (m.admin) kids.push(e.jsx('button', { type: 'button', 'data-gcls-recheck': s(base.id), style: { marginLeft: 8, fontSize: 11.5, padding: '4px 10px', borderRadius: 8, border: '1px solid #94a3b8', background: '#fff', color: '#111827', fontWeight: 800, cursor: 'pointer', minHeight: 30 },
        onClick: function(ev){ var t = ev.currentTarget; t.disabled = true; t.textContent = 'Checking…'; recheck(base.id).then(function(r){ t.textContent = r && r.ok ? '✓ Card on ✅ Approvals' : '⚠ ' + ((r && r.error) || 'try again'); }); }, children: '🔎 Re-check' }));
      if (m.admin && !st.pend) kids.push(e.jsx('button', { type: 'button', 'data-gcls-change': s(base.id), style: { marginLeft: 8, fontSize: 11.5, padding: '4px 10px', borderRadius: 8, border: '1px solid #0f766e', background: '#fff', color: '#0f766e', fontWeight: 800, cursor: 'pointer', minHeight: 30 },
        onClick: function(){ openChange(s(base.id)); }, children: '✏️ Change source' }));   /* patch LEADSRC-AUTO: the owner's override, logged */
      var mine = e.jsx('div', { 'data-gcls-under': s(base.id), style: { marginTop: 6, fontSize: 12, color: '#374151' }, children: kids });
      return a ? e.jsxs('div', { children: [a, mine] }) : mine;
    } catch (x) { return a; }
  };
  P.under.__leadsrc = true; return true;
}

/* patch LEADSRC-AUTO: ✏️ Change source (Owner / Admin) — GrayCo lead or the PM's own lead, with a note; logged (job history + gc_leadsrc_decisions),
   a paid commission is never changed silently (an adjustment card, as with any decision). In-page modal, no pop-ups. */
function openChange(id){
  css(); var old = D.getElementById('gcls-chg'); if (old) old.remove();
  var j = job(id), m = me(); if (!j || !m.admin) return null;
  var lc = j.leadSrcCheck || {}, cur = lc.decided ? lc.decided.source : LC.storedOf(j), pmN = s(lc.owner || (lc.decided && lc.decided.owner) || j.pm || j.createdBy) || 'the PM';
  var log = arr(lc.log).slice(-4).reverse();
  var ov = D.createElement('div'); ov.id = 'gcls-chg'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Change lead source');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100260;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
  ov.innerHTML = '<div class="gcls-box" style="background:#fff;max-width:480px;width:100%;max-height:90vh;overflow:auto;margin:0">' +
    '<button type="button" class="gcls-x" data-c="close" aria-label="Close">✕</button><div style="font-size:16px;font-weight:800;margin-bottom:4px">✏️ Change lead source</div>' +
    '<div class="gcls-mut"><b>' + esc(j.name || j.id) + '</b> · now: ' + esc(statusText(j).t) + '</div>' +
    '<div style="margin-top:8px"><button type="button" class="gcls-b go" data-c="company"' + (cur === 'company' ? ' disabled' : '') + '>🏢 GrayCo lead</button>' +
    (LC.isOwnerPerson(pmN, users(), []) ? '' : '<button type="button" class="gcls-b own" data-c="self"' + (cur === 'self' ? ' disabled' : '') + '>👤 ' + esc(pmN) + '’s own lead</button>') + '</div>' +
    '<label class="gcls-mut" style="display:block;margin-top:8px">Why (kept in the log)<textarea data-c-note rows="2" style="width:100%;box-sizing:border-box;margin-top:4px;border:1px solid #cbd5e1;border-radius:8px;padding:6px;font:14px Arial,sans-serif"></textarea></label>' +
    '<div class="gcls-mut" style="margin-top:6px">A commission already paid is never changed silently — an adjustment waits on ✅ Approvals.</div>' +
    (log.length ? '<div class="gcls-mut" style="margin-top:8px"><b>Log</b></div><ul class="gcls-ul" data-c-log>' + log.map(function(x){ return '<li>' + esc(LC.ymd(x.at)) + ' · ' + esc(x.by) + ' · ' + esc(x.action) + (x.to ? ' → ' + esc(x.to === 'self' ? 'own lead' : x.to === 'company' ? 'GrayCo lead' : x.to) : '') + (x.note ? ' — ' + esc(x.note) : '') + '</li>'; }).join('') + '</ul>' : '') +
    '<div data-c-say></div></div>';
  ov.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-c]'); if (!b) { if (ev.target === ov) ov.remove(); return; }
    var a = b.getAttribute('data-c'); if (a === 'close') { ov.remove(); return; }
    var note = s((ov.querySelector('[data-c-note]') || {}).value), say = ov.querySelector('[data-c-say]');
    Array.prototype.forEach.call(ov.querySelectorAll('.gcls-b'), function(z){ z.disabled = true; });
    var lcN = (job(id) || {}).leadSrcCheck, card = lcN && lcN.cardId ? itemOf(lcN.cardId) : null;
    decide(id, a, card && card.status === 'waiting' ? card : null, 'Change source' + (note ? ': ' + note : ''), { override: true }).then(function(r){
      if (!r || !r.ok) { say.className = 'gcls-msg'; say.textContent = (r && r.error) || 'Not saved — try again.'; Array.prototype.forEach.call(ov.querySelectorAll('.gcls-b'), function(z){ z.disabled = false; }); return; }
      say.className = 'gcls-ok'; say.textContent = '✓ Saved: ' + (a === 'self' ? 'own lead' : 'GrayCo lead') + ' — logged.' + (r.money && r.money.action === 'adjust' ? ' The commission was already paid — an adjustment waits on ✅ Approvals.' : r.money && r.money.action === 'recalc' ? ' The unpaid commission is worked out again.' : '');
      var ln = D.querySelector('[data-gcls-line="' + id + '"]'); if (ln) ln.textContent = statusText(job(id) || {}).t;
    });
  });
  D.body.appendChild(ov); return ov;
}

/* ══ 6. the panel: the switch + the jobs waiting ══ */
function pendingJobs(){ return projects().filter(function(j){ return j && !j.deleted && pending(j); }); }
function openPanel(){
  css(); var old = D.getElementById('gcls-panel'); if (old) old.remove();
  var p = D.createElement('aside'); p.id = 'gcls-panel'; p.setAttribute('aria-label', 'Lead-source check');
  function paint(){
    var m = me(), L = pendingJobs(), c = CFG;
    p.innerHTML = '<button type="button" class="gcls-x" data-a="close" aria-label="Close">✕</button><h2>🏷 Lead-source check</h2>' +
      '<div class="gcls-sw"><b style="flex:1">Lead-source check is ' + (c.on ? 'ON' : 'OFF') + '</b>' +
      (m.admin ? '<button type="button" class="gcls-b ' + (c.on ? '' : 'go') + '" data-a="toggle" style="margin:0">' + (c.on ? 'Turn off' : 'Turn on') + '</button>' : '<span class="gcls-mut">Only the Owner / Admin role can change it.</span>') + '</div>' +
      '<div class="gcls-mut" style="margin-top:6px">' + (c.on ? 'Every new job’s lead source is only proposed and waits for the Owner / Admin on ✅ Approvals. Until then its commission, P&amp;L line and PM pay show “' + esc(PEND) + '” and are left out of payable totals and payroll.' : 'New jobs get the rule’s answer at once (logged). Jobs still waiting stay waiting.') + (c.since ? ' Checking jobs made since ' + esc(LC.ymd(c.since)) + '.' : '') + '</div>' +
      '<h3>' + esc(PEND) + ' (' + L.length + ')</h3>' + (L.map(function(j){ var lc = j.leadSrcCheck || {}; return '<div class="gcls-row" data-id="' + esc(j.id) + '"><b>' + esc(j.name || j.id) + '</b>' + (j.pm ? ' <span class="gcls-mut">· PM ' + esc(j.pm) + '</span>' : '') +
        '<div class="gcls-mut">' + esc(lc.label || 'being checked') + (lc.why ? ' — ' + esc(lc.why) : '') + '</div>' +
        (m.admin && lc.state === 'pending' ? '<button type="button" class="gcls-b go" data-a="company">✅ GrayCo lead</button><button type="button" class="gcls-b own" data-a="self">👤 ' + esc(lc.owner || lc.creator || 'PM') + '’s own lead</button>' : '') + '<div data-say></div></div>'; }).join('') || '<div class="gcls-mut">None.</div>');
  }
  p.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'close') { p.remove(); return; }
    if (a === 'toggle') { b.disabled = true; post('lead-source', { action: 'cfg', on: !CFG.on }).then(function(r){ if (r && r.ok) setCfg(r.cfg); else { var e2 = D.createElement('div'); e2.className = 'gcls-msg'; e2.textContent = (r && r.error) || 'Not changed.'; b.parentNode.appendChild(e2); } paint(); }); return; }
    var row = b.closest('[data-id]'), id = row && row.getAttribute('data-id'); if (!id) return;
    var lc = (job(id) || {}).leadSrcCheck || {}, card = lc.cardId ? itemOf(lc.cardId) : null;
    b.disabled = true;
    decide(id, a, card).then(function(r){ var sy = row.querySelector('[data-say]'); if (!r.ok) { sy.className = 'gcls-msg'; sy.textContent = r.error; b.disabled = false; return; } ST.call(W, paint, 60); });
  });
  paint(); D.body.appendChild(p); return p;
}
W._gcAdmExtraWarnings = W._gcAdmExtraWarnings || [];
W._gcAdmExtraWarnings.push(function(){
  if (!me().admin) return [];
  var n = pendingJobs().length; if (!n) return [];
  return [{ id: 'leadsrc-pending', level: 'amber', key: 'leadsrc', title: PEND + ' (' + n + ')', text: 'New jobs whose lead source waits for you. Their commission, P&L line and PM pay are left out of payable totals until you answer.', fixes: [{ label: 'Open', run: openPanel }] }];
});

/* ══ 7. 📊 Lead scoreboard → "📋 Leads given to PMs" (owner 12/10: "i need to make sure we can keep track of all our leads to our pms") ══
   Owner / Admin only (the scoreboard's own gate: the real admin sign-in, not "view as"). One row per lead handed to a PM (GCLeadCheck.handedRows):
   date given, PM, GrayCo or PM's own (this check's rule), stage, days since the last touch (⚠ 3+ days on an open lead), value once signed;
   filters by PM and date range; per-PM totals (given, contacted, appointment, signed, close %). The lead's source channel (plan room, …)
   is shown here only because the section is admin-only (LEADHIDE). Worked out on this page from its own lists — nothing reaches the cloud. */
var LG = { pm: '', from: '', to: '' };
function lgAdmin(){ try { var G = W._gcLeadScore && W._gcLeadScore.gate ? W._gcLeadScore.gate() : null; return !!(G && G.admin) && me().admin; } catch (e) { return false; } }
function lgDay(t){ return new Date(t - 6 * 3600e3).toISOString().slice(0, 10); }
function lgData(){
  var c = crm(), leads = arr(c.leads).length ? c.leads : arr(W._gcLeadsState);
  if (!LG.to) LG.to = lgDay(Date.now()); if (!LG.from) LG.from = lgDay(Date.now() - 89 * 864e5);
  return LC.handedRows({ leads: leads, projects: projects(), users: users(), now: Date.now(), from: LG.from, to: LG.to, pm: LG.pm, admin: lgAdmin(),
    contractOf: typeof W._gcContractWithCOs === 'function' ? function(p){ return W._gcContractWithCOs(p.id); } : null });
}
function lgHtml(){
  var R = lgData(), pms = users().filter(function(u){ return u && u.active !== false && LC.isPm(u) || (u && /estimat|sales/i.test(s(u.role)) && !LC.isAdminOwner(u)); }).map(function(u){ return s(u.name); });
  R.totals.forEach(function(x){ if (pms.indexOf(x.pm) < 0) pms.push(x.pm); });
  var pct = function(v){ return v == null ? '—' : v + '%'; }, dol = function(v){ return v == null ? '—' : '$' + Math.round(v).toLocaleString('en-US'); };
  var STG = { lead: 'Lead', appointment: 'Appointment', 'estimate sent': 'Estimate sent', signed: 'Signed', lost: 'Lost' };
  var h = '<h3>📋 Leads given to PMs <span class="lsc-mut">(Owner / Admin only)</span></h3>' +
    '<div class="lsg-f" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0"><label>PM <select data-lsg-pm><option value="">All PMs</option>' + pms.map(function(n){ return '<option value="' + esc(n) + '"' + (n === LG.pm ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
    '<label>Given from <input type="date" data-lsg-from value="' + esc(LG.from) + '"></label><label>to <input type="date" data-lsg-to value="' + esc(LG.to) + '"></label></div>' +
    '<div class="lsc-mut">GrayCo or PM’s own = the lead-source check (an Owner / Admin is never an own lead). Contacted = a call / text / e-mail / visit / appointment / estimate logged after it was given. Close % = signed ÷ (signed + lost). ⚠ = an open lead with no touch for ' + R.staleDays + '+ days.</div>' +
    '<div class="lsc-scroll"><table class="lsc-t" data-lsg-totals><thead><tr><th style="text-align:left;padding:7px 8px">PM</th><th style="padding:7px 8px">Given</th><th style="padding:7px 8px">Contacted</th><th style="padding:7px 8px">Appointment</th><th style="padding:7px 8px">Signed</th><th style="padding:7px 8px">Close %</th><th style="padding:7px 8px">GrayCo / own</th><th style="padding:7px 8px">⚠ No touch ' + R.staleDays + '+ d</th><th style="padding:7px 8px">Signed value</th></tr></thead><tbody>' +
    R.totals.concat(R.totals.length > 1 ? [R.all] : []).map(function(x){ return '<tr data-lsg-pmrow="' + esc(x.pm) + '"' + (x.pm === 'All PMs' ? ' class="lsc-tot"' : '') + '><td class="lsc-name">' + esc(x.pm) + '</td><td>' + x.given + '</td><td>' + x.contacted + '</td><td>' + x.appt + '</td><td>' + x.signed + '</td><td>' + pct(x.closePct) + '</td><td>' + x.grayco + ' / ' + x.own + (x.pending ? ' · ' + x.pending + ' ⏳' : '') + '</td><td>' + (x.stale ? '<span class="lsc-chip">⚠ ' + x.stale + '</span>' : '0') + '</td><td>' + dol(x.value) + '</td></tr>'; }).join('') +
    (R.totals.length ? '' : '<tr><td class="lsc-name" colspan="9">No leads given to a PM in these dates.</td></tr>') + '</tbody></table></div>' +
    '<div class="lsc-scroll" style="margin-top:8px"><table class="lsc-t" data-lsg-rows><thead><tr><th style="text-align:left;padding:7px 8px">Given</th><th style="text-align:left;padding:7px 8px">Lead</th><th style="text-align:left;padding:7px 8px">PM</th><th style="text-align:left;padding:7px 8px">GrayCo / own</th><th style="text-align:left;padding:7px 8px">Stage</th><th style="padding:7px 8px">Days since last touch</th><th style="padding:7px 8px">Value (signed)</th>' + (R.rows.some(function(r){ return 'source' in r; }) ? '<th style="text-align:left;padding:7px 8px">Source</th>' : '') + '</tr></thead><tbody>' +
    R.rows.map(function(r){ return '<tr data-lsg-row="' + esc(r.id) + '"' + (r.stale ? ' class="lsc-nudge"' : '') + '><td class="lsc-name">' + esc(r.given) + '</td><td class="lsc-name">' + esc(r.name || r.id) + '</td><td class="lsc-name">' + esc(r.pm) + '</td><td class="lsc-name">' + esc(r.kindText) + '</td><td class="lsc-name">' + esc(STG[r.stage] || r.stage) + '</td><td>' + (r.stale ? '<span class="lsc-chip" data-lsg-stale>⚠ ' + r.days + ' d</span>' : r.days + ' d') + '</td><td>' + (r.value == null ? '—' : dol(r.value)) + '</td>' + ('source' in r ? '<td class="lsc-name">' + esc(r.source || '—') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
  return h;
}
function lgPaint(){ var b = D.querySelector('#gc-lsc-ov [data-lsg-box]'); if (b) b.innerHTML = lgHtml(); }
function lgEnsure(){
  try {
    var ov = D.getElementById('gc-lsc-ov'); if (!ov || ov.querySelector('[data-lsg-box]')) return;
    if (!lgAdmin()) return;
    var box = ov.querySelector('.lsc-box') || ov, b = D.createElement('div'); b.setAttribute('data-lsg-box', '1'); b.style.marginTop = '12px'; b.style.borderTop = '2px solid #e2e8f0';
    box.appendChild(b); lgPaint();
    b.addEventListener('change', function(ev){ var x = ev.target; if (!x) return;
      if (x.hasAttribute('data-lsg-pm')) LG.pm = s(x.value); else if (x.hasAttribute('data-lsg-from')) LG.from = s(x.value); else if (x.hasAttribute('data-lsg-to')) LG.to = s(x.value); else return;
      if (LG.from && LG.to && LG.from > LG.to) { var z = LG.from; LG.from = LG.to; LG.to = z; } lgPaint(); });
  } catch (e) {}
}

/* ── start ── */
function start(){ wrapAll(); wrapTag(); wrapCreate(); wrapUnder(); }
start();
D.addEventListener('DOMContentLoaded', start); W.addEventListener('load', function(){ start(); ST.call(W, function(){ loadCfg().then(function(){ sweepNew(); ownerSweep(); autoSweep(); }); }, 2500); });
try { if (W.__GC_ON_CHANGE__) W.__GC_ON_CHANGE__(sweepSoon); } catch (e) {}
D.addEventListener('visibilitychange', function(){ if (!D.hidden) sweepSoon(); });

W._gcLeadChk = { cfg: function(){ return CFG; }, loadCfg: loadCfg, setCfg: setCfg, pending: pending, stampNew: stampNew, refine: refine, sweep: sweepNew, ownerSweep: ownerSweep, decide: decide, adjust: adjust, recheck: recheck, autoDecide: autoDecide, autoSweep: autoSweep, openChange: openChange, statusText: statusText,
  localProposal: localProposal, pendingJobs: pendingJobs, handed: lgData, handedPaint: lgPaint, handedSet: function(o){ Object.assign(LG, o || {}); lgPaint(); return lgData(); }, open: openPanel, decorate: decorate, wrapAll: wrapAll, me: me, moneyAfter: moneyAfter };
try { console.log('[GC] 🏷 Lead-source check (patch LEADSRC) — _gcLeadChk'); } catch (e) {}
})();
