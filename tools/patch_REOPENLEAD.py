#!/usr/bin/env python3
"""patch REOPENLEAD (owner 12/15: "this job was marked lost but they contacted us and i opened it back up and its not showing all info
in the crm as a lead estimating etc").
  Cause: setting a Lost lead's stage back changed only lead.stage; the other Lost marks (bidStatus 'Lost' / 'No bid', status 'lost',
  notBidding / noBid, lostAt / lostReason, the Lead Inbox item dismissed and the bid portal job deleted by "Delete + also mark the lead
  Lost") stayed, so the Leads list (shut()), 🧮 Estimating (statusOf / closed), counts and bid-due alerts still treated it as closed;
  a reopened bid whose bid date had gone by was also hidden as "expired".
  index.html
    · <script src="reopenlead.js"> (window._gcLeadReopen — the one reopen rule; reopenlead.js is the code)
    · Leads hub moveStage(): a person moving a lead that carries Lost marks to an open stage → _gcLeadReopen.apply (every mark off, history
      kept: reopenHistory + stage history + "↺ Reopened by <name> <date>"), then .after (Lead Inbox item / bid portal job / estimate /
      pipeline job, this lead only). Marking Lost remembers the status / bid status before it and the bid portal job the Lost deleted.
    · the lead drawer (both layouts): a lead open by stage but still carrying Lost marks → "↺ Reopen fully" (the same moveStage)
    · 🧮 Estimating: the status picker Reviewing / Estimating / Submitted on a lost bid reopens it (saveDue applies the same rule);
      expiredBid() and the hub's expired() fallback: a bid reopened after its bid date is not "expired" until a new bid date passes
    · the bid portal's 🗑 Delete + "also mark the lead Lost" tells moveStage which job the Lost deleted
  netlify/functions/bid-hub.js  restore: the job's log line says why ("lead reopened by …")
Idempotent: python3 tools/patch_REOPENLEAD.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')

def edit(p, pairs):
    src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark in pairs:
        if mark in out: continue
        assert out.count(a) == 1, 'REOPENLEAD anchor %r in %s: %d' % (a[:70], p, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0

M = '/* patch REOPENLEAD */'
PAIRS = [
  # 1. the module
  ("<script src=\"leadassign.js\" id=\"gc-patch-leadassign\"></script>   <!-- patch LEADASSIGN: a person's assignment wins; On Portal = really on the bid portal -->",
   "<script src=\"leadassign.js\" id=\"gc-patch-leadassign\"></script>   <!-- patch LEADASSIGN: a person's assignment wins; On Portal = really on the bid portal -->\n<script src=\"reopenlead.js\" id=\"gc-patch-reopenlead\"></script>   <!-- patch REOPENLEAD: reopening a lost lead clears every Lost mark (history kept) -->",
   'id="gc-patch-reopenlead"'),
  # 2. the Leads hub's moveStage
  ("""function moveStage(id, st, reason){
  if (STAGES.indexOf(st) < 0) return Promise.resolve(false);""",
   """function moveStage(id, st, reason, extra){   /* patch REOPENLEAD: + extra { portalJob } (the bid portal job a Lost deletes) */
  if (STAGES.indexOf(st) < 0) return Promise.resolve(false);""",
   'function moveStage(id, st, reason, extra){'),
  ("""  var at = nowIso();
  return patchLead(id, function(l){
    if (stageOf(l) === st) return false;
    var from = stageOf(l); l.stage = st; l.stageChangedAt = at;
    if (st !== 'New Lead' && !s(l.contactedAt)) { l.contactedAt = at; l.contactedBy = myName(); }
    if (st === 'Lost') { l.lostReason = s(reason).slice(0, 300); l.lostAt = at; }""",
   """  var at = nowIso(), RO = W._gcLeadReopen, b0 = null;   """ + """/* patch REOPENLEAD: a person moving a lead with Lost marks to an open stage reopens it everywhere */
  try { b0 = rawLeads().filter(function(x){ return x && x.id === id; })[0] || null; b0 = b0 ? JSON.parse(JSON.stringify(b0)) : null; } catch (e) { b0 = null; }
  var reo = !!(RO && b0 && st !== 'Lost' && st !== 'Won' && RO.lostish(b0));
  return patchLead(id, function(l){
    var ro1 = reo && RO.lostish(l);
    if (stageOf(l) === st && !ro1) return false;
    if (ro1) { RO.apply(l, st, myName() || myEmail(), at); if (st !== 'New Lead' && !s(l.contactedAt)) { l.contactedAt = at; l.contactedBy = myName(); } return; }
    var from = stageOf(l); l.stage = st; l.stageChangedAt = at;
    if (st !== 'New Lead' && !s(l.contactedAt)) { l.contactedAt = at; l.contactedBy = myName(); }
    if (st === 'Lost') { if (s(l.status) && !/^(lost|dead|declined)$/i.test(s(l.status))) l.statusBeforeLost = s(l.status); if (s(l.bidStatus) && !/lost|no ?bid|won/i.test(s(l.bidStatus))) l.bidStatusBeforeLost = s(l.bidStatus); if (extra && s(extra.portalJob)) l.lostPortalJob = s(extra.portalJob); }   """ + M + """
    if (st === 'Lost') { l.lostReason = s(reason).slice(0, 300); l.lostAt = at; }""",
   'patch REOPENLEAD: a person moving a lead with Lost marks'),
  ("""  }).then(function(ok){ toast(ok ? 'Moved to ' + st : 'Could not save — try again'); redraw(); if (UI.open === id) openDrawer(id); if (ok && st === 'Won' && W._gcBidRole) {""",
   """  }).then(function(ok){ toast(ok ? (reo ? '↺ Reopened — ' + st : 'Moved to ' + st) : 'Could not save — try again'); redraw(); if (UI.open === id) openDrawer(id);
    if (ok && reo) { try { RO.after(b0, st, { by: myName() || myEmail(), patch: function(f){ return patchLead(id, f); } }).then(function(n){ if (n && n.length) toast('↺ Reopened — ' + n.join(' · ')); redraw(); }); } catch (e) { warn(e); } }   """ + M + """
    if (ok && st === 'Won' && W._gcBidRole) {""",
   "toast(ok ? (reo ? '↺ Reopened — ' + st"),
  # 3. the drawer: "↺ Reopen fully" on a lead open by stage that still carries Lost marks
  ("""function cur(){ return leads().filter(function(x){ return x.id === UI.open; })[0] || null; }""",
   """function cur(){ return leads().filter(function(x){ return x.id === UI.open; })[0] || null; }
function reopenBar(l){   """ + """/* patch REOPENLEAD: open by stage, closed by its other marks */
  try {
    var RO = W._gcLeadReopen, st = stageOf(l); if (!RO || st === 'Lost' || st === 'Won' || !RO.lostish(l)) return '';
    var why = [/^(lost|dead|declined|not\\s*bidding|no\\s*bid|dismissed)$/i.test(s(l.bidStatus)) && 'bid status ' + s(l.bidStatus), /^(lost|dead|declined|not\\s*bidding|no\\s*bid|dismissed)$/i.test(s(l.status)) && 'status ' + s(l.status),
      l.notBidding && 'not bidding', l.noBid && 'no bid', l.dismissed && 'dismissed', /^(lost|dead|declined|dismissed)$/i.test(s(l.inboxState)) && 'inbox ' + s(l.inboxState)].filter(Boolean).join(', ');
    return '<div class="row gcl-reopenbar" data-gcl-reopenbar="1" style="background:#fef3c7;border:1px solid #f59e0b;color:#78350f;border-radius:8px;padding:8px 10px;gap:8px;align-items:center;flex-wrap:wrap">'
      + '<span>⚠️ Stage is <b>' + esc(st) + '</b> but this lead still carries Lost marks (' + esc(why || 'lost') + ') — it is hidden from the Leads list, Estimating and alerts.</span>'
      + '<button type="button" class="b" data-d="reopenfix" style="background:#fff;color:#78350f;border:1px solid #d97706;font-weight:700">↺ Reopen fully</button></div>';
  } catch (e) { return ''; }
}""",
   'function reopenBar(l){'),
  ("""+ '<div class="row"><span class="kv"><span>Stage:</span></span><select data-d="stage\"""",
   """+ reopenBar(l)   """ + M + """
    + '<div class="row"><span class="kv"><span>Stage:</span></span><select data-d="stage\"""",
   """+ reopenBar(l)   """ + M + """
    + '<div class="row"><span class="kv"><span>Stage:</span></span>"""),
  ("""+ '<div class="row"><select data-d="stage" aria-label="Stage">'""",
   """+ reopenBar(l)   """ + M + """
    + '<div class="row"><select data-d="stage" aria-label="Stage">'""",
   """+ reopenBar(l)   """ + M + """
    + '<div class="row"><select data-d="stage" aria-label="Stage">'"""),
  ("""  if (k === 'won') { moveStage(l.id, 'Won'); return; }""",
   """  if (k === 'reopenfix') { var st0 = stageOf(l), RO0 = W._gcLeadReopen; moveStage(l.id, RO0 && RO0.OPEN.indexOf(st0) > -1 ? st0 : 'Contacted'); return; }   """ + M + """
  if (k === 'won') { moveStage(l.id, 'Won'); return; }""",
   "if (k === 'reopenfix')"),
  # 4. expired: a bid reopened after its bid date
  ("""&& !/submit|won|lost/i.test(s(l.bidStatus) + ' ' + s(l.stage))); }""",
   """&& !/submit|won|lost/i.test(s(l.bidStatus) + ' ' + s(l.stage)) && !(W._gcLeadReopen && W._gcLeadReopen.waivesDue(l, ms))); }   """ + M,
   "W._gcLeadReopen.waivesDue(l, ms))); }"),
  ("""function expired(l){ if (!l || closed(l)) return false; try { if (typeof W._gcBidExpired === 'function') return !!W._gcBidExpired(l); } catch (e) {} var t = dueMs(l); return isFinite(t) && Date.now() - t > 0 && !/submit/i.test(s(l.bidStatus)); }""",
   """function expired(l){ if (!l || closed(l)) return false; try { if (typeof W._gcBidExpired === 'function') return !!W._gcBidExpired(l); } catch (e) {} var t = dueMs(l); return isFinite(t) && Date.now() - t > 0 && !/submit/i.test(s(l.bidStatus)) && !(W._gcLeadReopen && W._gcLeadReopen.waivesDue(l, t)); }   """ + M,
   "W._gcLeadReopen.waivesDue(l, t)); }"),
  # 5. 🧮 Estimating's status picker
  ("""  var l = findLead(id) || {};
  return saveDue(id, s(l.bidDue), st === 'No bid', more).then(function(){ note(s(l.name) + ': ' + st); mountDash(); });""",
   """  var l = findLead(id) || {};
  var RO = W._gcLeadReopen, reo = !!(RO && /^(Reviewing|Estimating|Submitted)$/.test(st) && RO.lostish(l)), b0 = reo ? JSON.parse(JSON.stringify(l)) : null;   """ + """/* patch REOPENLEAD: a lost bid set back to an open status reopens */
  if (reo) more.__reopen = RO.stageForBid(st, l);
  return saveDue(id, s(l.bidDue), st === 'No bid', more).then(function(okd){ note(s(l.name) + ': ' + (reo ? '↺ reopened — ' : '') + st); mountDash(); if (reo && okd) { try { RO.after(b0, more.__reopen, { by: myName() || myEmail() }); } catch (e) {} } });""",
   'more.__reopen = RO.stageForBid(st, l);'),
  ("""    if (same) return null;""",
   """    if (same && !more.__reopen) return null;   """ + M,
   'if (same && !more.__reopen) return null;'),
  ("""    ['bidStatus', 'submittedAt', 'bidAmount', 'stage', 'wonAt', 'lostAt', 'estimateStartedAt'].forEach(function(f){ if (more[f] != null) l[f] = more[f]; });""",
   """    ['bidStatus', 'submittedAt', 'bidAmount', 'stage', 'wonAt', 'lostAt', 'estimateStartedAt'].forEach(function(f){ if (more[f] != null) l[f] = more[f]; });
    if (more.__reopen && W._gcLeadReopen) { W._gcLeadReopen.apply(l, more.__reopen, who, at); if (more.bidStatus != null) l.bidStatus = more.bidStatus; }   """ + M,
   'if (more.__reopen && W._gcLeadReopen) {'),
  # 6. the bid portal's Delete + "also mark the lead Lost": which job the Lost deleted
  ("""if (id) { try { W._gcLeadsHub.moveStage(id, 'Lost', 'Not bidding (bid job deleted)'); } catch (e) { warn(e); } } });""",
   """if (id) { try { W._gcLeadsHub.moveStage(id, 'Lost', 'Not bidding (bid job deleted)', { portalJob: s(j.id) }); } catch (e) { warn(e); } } });   """ + M,
   "'Not bidding (bid job deleted)', { portalJob: s(j.id) }"),
]
SERVER = [
  ("""  logTo(job, who, '↩ Restored to the bid portal');""",
   """  logTo(job, who, '↩ Restored to the bid portal' + (s(b.why) ? ' — ' + s(b.why).slice(0, 120) : ''));   /* patch REOPENLEAD: why (a reopened lead) */""",
   'patch REOPENLEAD: why'),
]
n = edit(TARGET, PAIRS)
if len(sys.argv) <= 1: n += edit(os.path.join(ROOT, 'netlify', 'functions', 'bid-hub.js'), SERVER)
print('REOPENLEAD: patched' if n else 'REOPENLEAD: already patched')
