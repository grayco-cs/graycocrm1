#!/usr/bin/env python3
"""patch LEADASSIGN — owner 12/14 (Leads list): "I assigned some of these to Wesley and it still says Glenn"; a lead taken OFF the
bid portal still said "On Portal"; a lead expected on the portal said "New Lead".

  python3 tools/patch_LEADASSIGN.py [index.html]

The causes:
  * the Leads list's 👤 assign saved the person on the CRM lead only; its Lead Inbox item kept the old estimator, and the inbox import
    (fromItem) copied the item's estimator back over the lead whenever the item changed on the server (the assign notice itself bumps
    it). The lead kept the person's assignedAt, so LEADKEEP (which restores only a NEWER person time) did not put it back.
  * "Take off bid portal" archived the bid job but never moved the lead's stage back; the portal check counted an archived job
    (status 'archived') as still on the portal.
The fix (with /leadassign.js and netlify/functions/bid-inbox.js):
  * assign: the person's choice is stamped (assignManual, assignedTo, assignedToAt, the right e-mail) and sent to the inbox item too;
  * the import never overwrites a person-set assignee (unless the item carries a NEWER person choice); LEADKEEP restores an assignment
    overwritten with the same time;
  * the list (desktop + phone), the lead's buttons and "My leads" read the person's latest choice; the small second line shows
    "Estimator: <name>" when someone else is the assignee;
  * the stage follows the real bid-portal state (both ways); taking a job off the portal moves its lead back to its earlier stage;
    a bid lead not on the portal shows "Not on portal yet: a person posts it · 📢 Post now" (nothing posts by itself — owner rule).
A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()

EDITS = [
    # 1. the Leads screen's stage: the real bid-portal state at view time
    ("""function stageOf(l){ var st = s(l.stage); if (STAGES.indexOf(st) >= 0) return st;""",
     """function stageOf(l){ var st0 = stageOf0(l); try { if (W._gcLeadAsg) return W._gcLeadAsg.stage(l, st0); } catch (e) {} return st0; }   /* patch LEADASSIGN: On Portal = really on the bid portal */
function stageOf0(l){ var st = s(l.stage); if (STAGES.indexOf(st) >= 0) return st;"""),
    # 2. the Leads screen's assignee: the person's latest choice
    ("""function assignee(l){ return s(l.pm || l.estimator || l.apm); }""",
     """function assignee(l){ try { if (W._gcLeadAsg && l) return W._gcLeadAsg.who(l); } catch (e) {} return s(l.pm || l.estimator || l.apm); }   /* patch LEADASSIGN: a person's assignment wins */"""),
    # 3. the row cache: + the stamped assignee, the history length, the bid-portal state
    ("""l.inboxRev, l.pm, l.estimator, l.apm,""",
     """l.inboxRev, l.pm, l.estimator, l.apm, l.assignedTo, l.assignedToAt, Array.isArray(l.activity) ? l.activity.length : 0, W._gcLeadAsg ? W._gcLeadAsg.ver() : 0, /* patch LEADASSIGN */"""),
    # 4. the stage cell: "Not on portal yet" + 📢 Post now
    ("""'<td class="c-stage">' + (STAGE_IC[r.stage] || '') + ' ' + esc(r.stage) + '</td>'""",
     """'<td class="c-stage">' + (STAGE_IC[r.stage] || '') + ' ' + esc(r.stage) + (W._gcLeadAsg ? W._gcLeadAsg.postNote(l, r.stage) : '') /* patch LEADASSIGN */ + '</td>'"""),
    # 5. the Assigned cell's second line: the estimator whenever someone else is the assignee
    ("""(function(){ var e2 = s(l.estimator).trim(), p2 = s(l.pm).trim(); return e2 && p2 && low(e2) !== low(p2) && low(r.who) === low(p2) && !(hasEst && low(en) === low(e2)) ?""",
     """(function(){ var e2 = W._gcLeadAsg ? W._gcLeadAsg.info(l).est : s(l.estimator).trim(), p2 = r.who; /* patch LEADASSIGN */ return e2 && p2 && low(e2) !== low(p2) && !(hasEst && low(en) === low(e2)) ?"""),
    # 6. "My leads": an overwritten estimator is not the lead's person
    ("""function mineL(l){ var me = low(myName()), em = myEmail(), hit = function(v){ v = low(v); return !!v && (v === me || v === em); };""",
     """function mineL(l){ var me = low(myName()), em = myEmail(), hit = function(v){ v = low(v); return !!v && (v === me || v === em); };
  try { var _ai = W._gcLeadAsg ? W._gcLeadAsg.info(l) : null; if (_ai && (_ai.src === 'event' || _ai.src === 'manual')) return hit(_ai.who) || hit(l.apm) || hit(W._gcLeadAsg.emailOf(_ai.who)); } catch (e) {}   /* patch LEADASSIGN */"""),
    # 7. assign: stamp the person's choice (+ the e-mail) and tell the Lead Inbox item
    ("""if (commercial) delete l.autoAssignedAt;   /* patch HOT2 */ l.assignedAt = at; l.assignedBy = myName();""",
     """if (commercial) delete l.autoAssignedAt;   /* patch HOT2 */ l.assignedAt = at; l.assignedBy = myName(); try { if (W._gcLeadAsg) { var _f = s(l.pm) === s(name) ? 'pm' : 'estimator', _em = W._gcLeadAsg.emailOf(name); if (_em) l[_f + 'Email'] = _em; W._gcLeadAsg.stamp(l, name, _em, myName(), at); } } catch (e) {}   /* patch LEADASSIGN */"""),
    ("""if (ok) { var l = leads().filter(function(x){ return x.id === id; })[0]; if (l) fn('bid-inbox?notify=1'""",
     """if (ok) { var l = leads().filter(function(x){ return x.id === id; })[0]; try { if (l && s(l.inboxId) && W._gcLeadInbox && W._gcLeadInbox.act && W._gcBidRole && W._gcBidRole.admin && W._gcBidRole.admin()) { var _e = s(l.estimator) === s(name) && s(l.pm) !== s(name); W._gcLeadInbox.act({ id: l.inboxId, op: 'assigned', pm: name, leadId: l.id, as: _e ? 'estimator' : '', email: _e ? s(l.estimatorEmail) : '' }); } } catch (e) {}   /* patch LEADASSIGN: the Lead Inbox item gets the person too */ if (l) fn('bid-inbox?notify=1'"""),
    # 8. the Lead Inbox import: never over a person-set assignee
    ("""  if (it.estimator) { l.estimator = s(it.estimator); l.estimatorEmail = s(it.estimatorEmail); }""",
     """  if (it.estimator && !(window._gcLeadAsg && window._gcLeadAsg.keepOnImport(prev, it))) { l.estimator = s(it.estimator); l.estimatorEmail = s(it.estimatorEmail); }   /* patch LEADASSIGN: a person's assignment stays */"""),
    # 9. LEADKEEP: an assignment overwritten with the SAME time (the import kept the person's assignedAt) comes back too
    ("""if ((x = f.asg) && x.v && tms(x.at) > tms(l.assignedAt)) {""",
     """if ((x = f.asg) && x.v && (tms(x.at) > tms(l.assignedAt) || (tms(x.at) === tms(l.assignedAt) && !/^(auto|lead inbox|grayco)/i.test(s(l.assignedBy))))) {   /* patch LEADASSIGN */"""),
    # 10. an archived bid job (status 'archived' — "Take off bid portal") is not on the portal
    ("""function psJobOn(j){ return !!j && !!s(j.id) && !j.deleted && !j.archived && !j.draft && !j.autoDraft && low(j.visibility) !== 'draft'; }""",
     """function psJobOn(j){ return !!j && !!s(j.id) && !j.deleted && !j.archived && !j.draft && !j.autoDraft && low(j.visibility) !== 'draft' && !/archiv|delet|closed|cancel|void/.test(low(j.status)) && !(W._gcLeadAsg && !W._gcLeadAsg.jobLive(j)); }   /* patch LEADASSIGN: + status archived */"""),
    # 11. "Take off bid portal": the lead moves back
    ("""  var J = UI.job; if (!J || !J.id) return;""",
     """  var J = UI.job, LID = UI.c && UI.c.leadId; if (!J || !J.id) return;   /* patch LEADASSIGN: + the lead */"""),
    ("""return fn('bid-hub', { op: 'unpost', jobId: J.id }).then(function(){ close();""",
     """return fn('bid-hub', { op: 'unpost', jobId: J.id }).then(function(){ try { if (W._gcLeadAsg) W._gcLeadAsg.portalOff(J.id, LID); } catch (e) {} /* patch LEADASSIGN */ close();"""),
    ("""return fn('bid-hub', { op: 'unpost', jobId: job }).then(function(){""",
     """return fn('bid-hub', { op: 'unpost', jobId: job }).then(function(){ try { if (window._gcLeadAsg) window._gcLeadAsg.portalOff(job, ''); } catch (e) {} /* patch LEADASSIGN */"""),
    # 12. the bid jobs this computer already has (no extra fetch)
    ("""W._gcBidPost = { ctx: ctxOf,""",
     """W._gcBidPost = { jobsNow: function(){ return JOBS.list; } /* patch LEADASSIGN */, ctx: ctxOf,"""),
    # 13. the file
    ("""<script src="stagesync.js"></script>""",
     """<script src="stagesync.js"></script>
<script src="leadassign.js" id="gc-patch-leadassign"></script>   <!-- patch LEADASSIGN: a person's assignment wins; On Portal = really on the bid portal -->"""),
    # 14. the Leads list redraws when the bid jobs arrive (the stage follows the portal at once)
    ("""W._gcLeadsUI = { model: function(){""",
     """W._gcLeadsUI = { redraw: function(){ redraw(); }, portalBack: function(id, st, jobId){ var at = nowIso(); return patchLead(id, function(l){ if (s(l.stage) !== 'On Portal') return false; l.stage = st; l.stageChangedAt = at; l.portalOffAt = at; l.portalOffJob = s(jobId); var h = arr(l.stageHistory).slice(); h.push({ from: 'On Portal', to: st, at: at, by: myName(), jobId: s(jobId), why: 'taken off the bid portal' }); l.stageHistory = h.slice(-60); }); } /* patch LEADASSIGN: the screen's own save (shows at once) */, model: function(){"""),
    ("""JOBS.list = arr(r && r.jobs); JOBS.at = Date.now(); JOBS.busy = null;""",
     """JOBS.list = arr(r && r.jobs); JOBS.at = Date.now(); JOBS.busy = null; try { if (W._gcLeadsUI && W._gcLeadsUI.redraw && D.getElementById('gc-leads-hub')) W._gcLeadsUI.redraw(); } catch (e) {} /* patch LEADASSIGN */"""),
]

done = sum(1 for a, b in EDITS if b in src)
if done == len(EDITS):
    print('already patched')
    sys.exit(0)
for a, b in EDITS:
    if b in src:
        continue
    assert src.count(a) == 1, ('anchor count', src.count(a), a[:80])
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('LEADASSIGN ok')
