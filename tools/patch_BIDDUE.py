#!/usr/bin/env python3
"""patch BIDDUE (owner 12/2: "i changed bid date to 12/4 and on here its still 12/2").

The bid date a person sets on a CRM lead (Leads -> Bid due / the lead form) now reaches the bid site job it was posted as:
  - the BIDPOST module (gc-patch-bidpost) compares each bid job it already loaded (bid-hub ?jobs=1, the existing list) with its lead
    (crmLeadId, or the Lead Inbox lead for a Lead Inbox job) and, when the lead's date is a person's and NEWER than the job's own date,
    sends bid-hub op crmdue once (no new timer: the module's existing paint loop; nothing is sent when they agree). The server rule is
    netlify/functions/_lib/bid-duesync.js (newest wins, a typed date is never undone by an automatic one, the our-due gap is kept).
  - subs are not told automatically: Manage's header shows "Notify bidders of new date" (bid-hub op duenotify) until someone sends it.
Idempotent; every anchor must appear exactly once.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDDUE v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:90], n)
    src = src.replace(old, new)

# 1. the BIDPOST module: the sync (before the job header's button group)
A1 = "/* patch BPHEAD */ function paintHead(){   /* the job header's button group, next to ✏️ Edit Project */"
rep(A1, MARK + r''' /* the CRM lead's bid date → its bid site job (bid-hub op crmdue; _lib/bid-duesync.js decides) */
var DUESYNC = {}, SW = { k: '', t: 0, v: [] };
function leadIndex(){   /* one pass over the leads (the lists lead() searches), not one search per job */
  var by = {}, ib = {}, L = arr(crm().leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) L = L.concat(arr(k)); } catch (e) {}
  L = L.concat(arr(W._gcLeadsList));
  L.forEach(function(l){ if (!l || !s(l.id)) return; if (!by[l.id]) by[l.id] = l; var x = s(l.inboxId); if (x && (!ib[x] || l.id === 'LEADIN-' + x.replace(/^LI-/, ''))) ib[x] = l; });
  return { by: by, ib: ib, n: L.length };
}
function leadOfJob(j, X){
  if (s(j.crmLeadId)) return X.by[s(j.crmLeadId)] || null;
  if (!s(j.leadId)) return null;   /* a Lead Inbox job: its lead */
  return X.by['LEADIN-' + s(j.leadId).replace(/^LI-/, '')] || X.ib[s(j.leadId)] || null;
}
function dms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function syncWants(){
  var list = arr(JOBS.list); if (!list.length) return [];
  var X = leadIndex(), key = JOBS.at + '|' + list.length + '|' + X.n;
  if (SW.k === key && Date.now() - SW.t < 4000) return SW.v;   /* the paint loop runs every 1.5 s: worked out at most every 4 s */
  var out = [];
  list.forEach(function(j){
    if (!j || j.deleted || !s(j.id)) return;
    var l = leadOfJob(j, X); if (!l) return;
    var o = ourDueOf(l); if (!o.date) return;
    if (s(j.ourDue) ? (o.date === s(j.ourDue) && o.time === s(j.ourDueTime)) : (o.date === s(j.due) && (!o.time || o.time === s(j.dueTime)))) return;   /* in step */
    var manual = !!(l.bidDueManual && s(l.bidDueAt)), auto = false;
    if (manual) { if (dms(l.bidDueAt) <= Math.max(dms(j.dueSetAt), dms(j.lastPostedAt), dms(j.postedAt), dms(j.createdAt))) return; }   /* the bid site's date is newer: it stays */
    else { if (!s(j.leadId) || s(j.crmLeadId) || s(j.ourDue) || s(j.dueSetAt)) return; auto = true; }   /* an automatic date: only a Lead Inbox copy nobody set by hand */
    var due = o.date + (o.time ? 'T' + o.time : ''), k = j.id + '|' + due + '|' + s(l.bidDueAt);
    out.push({ job: j, lead: l, due: due, at: s(l.bidDueAt), auto: auto, key: k });
  });
  SW = { k: key, t: Date.now(), v: out };
  return out;
}
function dueSync(){
  syncWants().forEach(function(x){
    if (DUESYNC[x.key]) return;
    if (!(isAdmin() || isEst() || mine(x.job.pmName) || low(x.job.pmEmail) === myEmail() || low(x.job.postedBy) === myEmail())) return;
    DUESYNC[x.key] = x.job.id;
    fn('bid-hub', { op: 'crmdue', jobId: x.job.id, due: x.due, at: x.at, auto: x.auto, leadId: s(x.job.crmLeadId) ? s(x.lead.id) : '', inboxId: s(x.job.leadId) }).then(function(r){
      if (r && r.moved) toast('⏰ "' + s(x.job.title) + '": the bid site due date is now ' + md(r.due) + (r.dueTime ? ' ' + r.dueTime : '') + ' (the lead\'s bid date). Subs were not told — 📂 Manage → 🔔 Notify bidders of new date.');
      jobs(true);
    }, function(e){ warn(e); });
  });
}
/* the other way: a date a person set on the bid site (Manage → Details, ✎ Edit Job Details, an addendum) newer than the lead's → the lead
   (one date only: a job posted with its own "our bid due" keeps two dates by design, PLANREQ-F) */
var DUEBACK = {};
function dueBack(X){
  arr(JOBS.list).forEach(function(j){
    if (!j || j.deleted || s(j.ourDue) || !s(j.due) || !s(j.dueSetAt) || s(j.dueSetVia) === 'crm') return;
    var l = leadOfJob(j, X); if (!l) return;
    var o = ourDueOf(l); if (o.date === s(j.due) && (o.time === s(j.dueTime) || !s(j.dueTime))) return;
    if (dms(j.dueSetAt) <= dms(l.bidDueAt)) return;   /* the lead's date is newer: the sync above moves the job */
    var v = s(j.due) + (s(j.dueTime) ? 'T' + s(j.dueTime) : ''), k = j.id + '|' + v; if (DUEBACK[k]) return;
    if (!(isAdmin() || isEst() || mine(l.pm) || mine(l.estimator))) return;
    if (!(W._gcLA && typeof W._gcLA.setDue === 'function')) return;
    DUEBACK[k] = 1;
    Promise.resolve(W._gcLA.setDue(l.id, v)).then(function(okd){ if (okd !== false) toast('⏰ Lead "' + s(l.name || j.title) + '": bid due now ' + md(j.due) + (j.dueTime ? ' ' + j.dueTime : '') + ' (changed on the bid portal).'); }, warn);
  });
}
/* the name: a bid job renamed by a person (newer) → the CRM job (bid-hub / bidpo.js nameSync says which name: nameSync.want) */
var NAMESYNC = {};
function nameBack(){
  arr(JOBS.list).forEach(function(j){
    var w = s(j && j.nameSync && j.nameSync.want); if (!w || j.deleted || !s(j.crmProjectId)) return;
    var p = proj(j.crmProjectId); if (!p || s(p.name) === w) return;
    var k = j.id + '|' + w; if (NAMESYNC[k]) return;
    if (!(isAdmin() || isEst() || mine(p.pm) || mine(p.pmEmail))) return;
    if (typeof W._setProjects !== 'function') return;
    NAMESYNC[k] = 1;
    var at = new Date().toISOString(), next = null;
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
    W._setProjects(function(list){ next = arr(list).map(function(x){ return x && x.id === p.id ? Object.assign({}, x, { name: w, nameSetAt: at, nameSetVia: 'bid portal', updatedAt: at }) : x; }); return next; });
    later(function(){
      try { if (next) { if (W._crm) W._crm.projects = next; if (typeof W.idbSet === 'function') W.idbSet('projects', next); if (typeof W._supaUpsert === 'function') W._supaUpsert('projects', next); } } catch (e) { warn(e); }
      later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
      toast('✏️ Job renamed "' + w + '" (renamed on the bid portal).');
    }, 0);
  });
}
function syncBoth(){ dueSync(); var X = leadIndex(); dueBack(X); nameBack(); }
W._gcBidNameSync = { run: nameBack, sent: function(){ return Object.keys(NAMESYNC); } };
W._gcBidDueSync = { wants: function(){ return syncWants().map(function(x){ return { jobId: x.job.id, due: x.due, at: x.at, auto: x.auto }; }); }, run: dueSync, sent: function(){ return Object.keys(DUESYNC); } };
''' + A1)

# 2. the old offer leaves a job the sync moves alone
rep("  var out = []; arr(JOBS.list).forEach(function(j){\n    if (!j || j.deleted || !s(j.crmLeadId) || !s(j.ourDue)) return;\n",
    "  var out = [], mv = {}; syncWants().forEach(function(x){ mv[x.job.id] = 1; }); Object.keys(DUESYNC).forEach(function(y){ mv[DUESYNC[y]] = 1; });   /* patch BIDDUE: a job the sync moves by itself is not offered */\n"
    "  arr(JOBS.list).forEach(function(j){\n    if (!j || j.deleted || !s(j.crmLeadId) || !s(j.ourDue) || mv[j.id]) return;\n")

# 3. the paint loop runs it
rep("try { paintLead(); } catch (e) { warn(e); } try { paintDueOffer(); } catch (e) { warn(e); } }",
    "try { paintLead(); } catch (e) { warn(e); } try { syncBoth(); } catch (e) { warn(e); } /* patch BIDDUE */ try { paintDueOffer(); } catch (e) { warn(e); } }")

# 4. Manage's header: the optional notify button
A4 = "    + ' <button type=\"button\" data-a=\"dtab\" data-f=\"due\" style=\"font:700 12px system-ui;min-height:26px;min-width:0;padding:2px 10px;border:1px solid #c9c3ea;border-radius:999px;color:#fff;background:rgba(255,255,255,.08)\">✏️ Due</button>'\n"
rep(A4, A4 + "    + (j.dueNotify ? ' <button type=\"button\" data-a=\"duenotify\" data-due-notify=\"' + esc(j.id) + '\" title=\"The bid due date moved from ' + esc(j.dueNotify.from) + ' to ' + esc(j.dueNotify.to) + ' without telling the subs. This sends them an update (on the bid site now; the e-mail waits on ✅ Approvals).\" style=\"font:700 12px system-ui;min-height:26px;min-width:0;padding:2px 10px;border:1px solid #fcd34d;border-radius:999px;color:#78350f;background:#fef3c7\">🔔 Notify bidders of new date</button>' : '')   /* patch BIDDUE */\n")

# 5. its click
A5 = "  if (a === 'dsave') return saveDetails(t);\n"
rep(A5, A5 + "  if (a === 'duenotify') return post({ op: 'duenotify' }, t, function(r){ var n = r && r.notice; toast(n && n.status === 'nobody' ? 'No subs on this job to tell yet' : '🔔 The bidders were told of the new bid due date' + (n && n.status === 'waiting' ? ' — the e-mail waits on ✅ Approvals' : '')); });   /* patch BIDDUE */\n")

# 6. the lead's bid date, set from the bid portal (the same save as the lead's own Bid due editor: the lead + the Lead Inbox)
A6 = "  formOk: formOk, estimator: estimator, editEstimator: editEstimator, setStatus: setStatus,"
rep(A6, "  setDue: function(id, due){ if (!findLead(id)) peekLeads(); var l = findLead(id); if (!l) return Promise.resolve(false); return saveDue(id, s(due).slice(0, 16), !!l.notBidding, {}); },   /* patch BIDDUE */\n" + A6)

open(path, 'w', encoding='utf-8').write(src)
print('patched BIDDUE')
