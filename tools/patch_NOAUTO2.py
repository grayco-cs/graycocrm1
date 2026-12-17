#!/usr/bin/env python3
r"""Idempotent patch NOAUTO2 (owner 12/17): "Glenn should never get LSA leads and be auto the estimator. He only gets commercial
leads we assign him. No one gets auto assigned now." + "There's a Kirby laundry from Biffle that's his lead … it should never reach
the lead system and Glenn shouldn't be estimator for it. It's a residential lead; the estimator only does commercial estimates."

Real threads: "Free estimate — Google LSA caller (1:41 PM)" (12/16) and "Free estimate — Audreanna — Lake center ms" (12/14) each got
two "Job assignments" 📌 at the moment the job was made: the PM (from the lead) and the Estimator — the Lead Estimator filled in by
DUPJOB2's default on every code-made job (📥 Lead Inbox createJob → _gcJA.stamp → _gcFixNewJob).

What it changes in index.html (the server side is edited directly: netlify/functions/_lib/leadsadm.js, automations.js,
leadqueue.js, bid-inbox.js, subportal.js):
  1. leadsadm.js (the page's word-for-word copy): estHold is only a suggestion (no autoEst / deadline); autoOk is always false.
  2. automations.js (the page's copy): ⚡ "5 PM lead auto-assign" and "48-hour auto-assign" are retired (locked OFF; the stored
     switch is kept) with the note "Assignments are always made by a person."
  3. DUPJOB2: _gcNewJobPeople / _gcFixNewJob no longer fill the Lead Estimator; a residential job made by code drops an
     only-Estimator copied onto it (Estimator only does commercial) unless an admin put him on the lead; _gcSetEstPick has no
     Lead Estimator fallback.
  4. The estimate builder's estimator box: the logged-in person only (never the Lead Estimator).
  5. CC2 stamp (a person entering a lead / job): no Lead Estimator by default; a PM / APM who enters a lead is its PM (his own
     entry — never the shared lead routing: holdSkip). LEADSRC2 atCreate the same (tools/leadsrc2_tail.js kept in sync).
  6. The Lead Pipeline "+ Add" form: no lead-estimator clock on a commercial lead.
  7. HOT2 page routing (autoAssignBids): assigns / co-assigns nobody.
  8. LEADHOLD plan: a held lead is never released by the clock.
  9. PLANREQ-J bid-site contacts: no Senior Estimator fallback.
Usage: python3 tools/patch_NOAUTO2.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_NOAUTO2__ */'
if MARK in src:
    print('NOAUTO2: already patched'); sys.exit(0)

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('NOAUTO2 anchor count != 1', what, n, old[:140])
    return s.replace(old, new)

# 1. leadsadm.js copy
src = once(src, """function estHold(pick, now, why, until){
  var h = suggestion(Object.assign({}, pick, { field: 'estimator', k: 'bid' }), now, why); if (!h || !s(until)) return h;
  h.adminOnly = false; h.autoEst = true; h.until = s(until); return h;
}""", """/* patch NOAUTO2 (owner 12/17: "Glenn should never get LSA leads and be auto the estimator. He only gets commercial leads we assign him.
   No one gets auto assigned now."): the exception is gone — estHold is an ordinary suggestion (no autoEst, no deadline); `until` is ignored. */
function estHold(pick, now, why, until){
  return suggestion(Object.assign({}, pick, { field: 'estimator', k: 'bid' }), now, why);
}""", 'leadsadm estHold')
src = once(src, """function autoOk(h){ return !!(h && h.state === 'held' && h.autoEst === true && h.field === 'estimator' && s(h.until)); }""",
"""function autoOk(h){ return false; }   /* patch NOAUTO2: the clock never releases a hold — an old stored autoEst one included; a person assigns */""", 'leadsadm autoOk')

# 2. automations.js copy (the same rows as netlify/functions/_lib/automations.js)
src = once(src, "'5 PM lead auto-assign', 'A held lead is assigned to the suggested person at 5 PM. OFF: it stays \"Suggested\" and in the 🙋 Unclaimed leads queue until a PM / APM / estimator claims it or an admin acts.'],",
    "'5 PM lead auto-assign — retired', 'Assignments are always made by a person. Retired (owner 12/17, patch NOAUTO2): no lead is ever given to anyone by the clock; it stays in the 🙋 Unclaimed leads queue until a PM / APM / estimator claims it or an admin assigns it. The stored switch is kept, not deleted.', 0, 0, 1],", 'auto row 1')
src = once(src, "'48-hour auto-assign to the head estimator', 'A lead nobody has 48 hours after it came in goes to the head estimator (Senior Estimator, else the top Estimator, else Owner 1). OFF: it stays in the 🙋 Unclaimed leads queue; the office lead ladder keeps trying to send it to someone.'],",
    "'48-hour auto-assign to the head estimator — retired', 'Assignments are always made by a person. Retired (owner 12/17, patch NOAUTO2): a lead nobody has after 48 hours stays in the 🙋 Unclaimed leads queue; the office lead ladder keeps trying to send it to someone. The stored switch is kept, not deleted.', 0, 0, 1],", 'auto row 2')

# 3. DUPJOB2
src = once(src, """  if (!est && leadEst()) { est = leadEst().name; byDefault = true; }   /* DUPJOB2: else the Lead Estimator */""",
"""  /* patch NOAUTO2: no Lead Estimator by default — only the estimator a person put on the lead / estimate */""", 'NewJobPeople')
src = once(src, """  if (!s(p.estimator)) { var le = leadEst(); if (le && le.name) { p.estimator = le.name; p.estimatorDefault = true; } }   /* DUPJOB2: the Lead Estimator by default (after the type: a default is no type signal) */""",
"""  """ + MARK + """ /* owner 12/17: no Lead Estimator by default on any code-made job; the Estimator role is commercial only — a residential job
     made by code does not keep an only-Estimator copied onto it, unless an admin put him on the lead by hand */
  if (s(p.estimator) && p.estimatorDefault === true) { p.estimatorCleared = { was: p.estimator, at: new Date().toISOString(), why: 'a default, not a person (patch NOAUTO2)' }; p.estimator = ''; delete p.estimatorDefault; }
  if (s(p.estimator) && !/commercial|industrial|government/i.test(s(p.type) + ' ' + s(p.jobType) + ' ' + s(p.projectType)) && p.isCommercial !== true && p.estimatorOverride !== true) {
    var eu = userOf(p.estimator), srcL = leadOf(p.leadId || p.fromLeadId), adminSet = !!(srcL && (srcL.estimatorOverride === true || (srcL.assignedByAdmin === true && low(clean(srcL.estimator)) === low(clean(p.estimator)))));
    if (eu && W._gcOnlyEstimator && W._gcOnlyEstimator(eu) && !adminSet) { p.estimatorCleared = { was: p.estimator, at: new Date().toISOString(), why: 'Estimator only does commercial (patch NOAUTO2)' }; p.estimator = ''; }
  }""", 'FixNewJob')
src = once(src, """  if (!v) { try { var me = meUser(); if (me && canEstimate(me.name)) v = clean(me.name); else { var le = leadEst(); if (le && le.name) v = clean(le.name); } } catch (e) {} }""",
"""  if (!v) { try { var me = meUser(); if (me && canEstimate(me.name)) v = clean(me.name); } catch (e) {} }   /* patch NOAUTO2: never the Lead Estimator by default */""", 'SetEstPick')

# 4. the estimate builder's estimator box
src = once(src, """      var _le=window._gcLeadEstimator&&window._gcLeadEstimator(); var who=(_le&&_le.name)||currentName();   /* patch DUPJOB2: the Lead Estimator */""",
"""      var who=currentName();   /* patch NOAUTO2: the person working it, never the Lead Estimator by default */""", 'builder fill')
src = once(src, """var _le=window._gcLeadEstimator&&window._gcLeadEstimator(); var w=(_le&&_le.name)||currentName();""",
"""var w=currentName();   /* patch NOAUTO2 */""", 'builder focus')

# 5. CC2 stamp
src = once(src, """  if (!s(o.pm) && !keepRouting && !adm && crPt && crPt.source === 'self') o.pm = m.name;""",
"""  if (!s(o.pm) && !keepRouting && !adm && crPt && (crPt.source === 'self' || (kind === 'lead' && _mu && PTs.isPmRole(_mu)))) o.pm = m.name;   /* patch NOAUTO2 (owner 12/17): a PM / APM entering a lead is its PM — his own entry, never the lead system (the credit is PMTRACK / LEADORIGIN's, unchanged) */""", 'stamp pm')
src = once(src, """  if (!s(o.estimator)) { try { var _le = W._gcLeadEstimator && W._gcLeadEstimator(); if (_le && _le.name) o.estimator = _le.name; } catch (e) {} }   /* the Lead Estimator by default */""",
"""  /* patch NOAUTO2: no Lead Estimator by default (the Estimator role is commercial only, and only a person assigns) */""", 'stamp est')
src = once(src, """    if (kind === 'lead') { o.addedBy = o.addedBy || m.name; if (adm) o.holdSkip = true; }""",
"""    if (kind === 'lead') { o.addedBy = o.addedBy || m.name; if (adm) o.holdSkip = true; if (!adm && s(o.pm) && low(o.pm) === low(m.name)) { o.holdSkip = true; o.createdByPm = o.createdByPm || m.name; o.pmEmail = o.pmEmail || m.email; o.assignedBy = o.assignedBy || m.name; o.assignedAt = o.assignedAt || at; } }   /* patch NOAUTO2 */""", 'stamp holdSkip')

# 5b. LEADSRC2 atCreate (tools/leadsrc2_tail.js word for word)
L2_OLD = """      else Object.assign(o, PT.companyFields(c.why, at));
    } else Object.assign(o, PT.companyFields('GrayCo lead — entered by ' + m.name + ', who is not a PM', at));"""
L2_NEW = """      else { Object.assign(o, PT.companyFields(c.why, at)); if (kind === 'lead' && !s(o.pm)) { o.pm = m.name; o.createdByPm = m.name; o.holdSkip = true; } }   /* patch NOAUTO2: a PM's own entry is his to run (the credit stays GrayCo's) */
    } else Object.assign(o, PT.companyFields('GrayCo lead — entered by ' + m.name + ', who is not a PM', at));"""
src = once(src, L2_OLD, L2_NEW, 'leadsrc2 atCreate')
tp = os.path.join(here, 'leadsrc2_tail.js')
t = open(tp, encoding='utf-8').read()
if L2_NEW not in t:
    assert t.count(L2_OLD) == 1, 'leadsrc2_tail.js anchor'
    open(tp, 'w', encoding='utf-8').write(t.replace(L2_OLD, L2_NEW))

# 6. Lead Pipeline "+ Add": no lead-estimator clock
i = src.index("    if (!s(z.pm) && !s(prev && prev.pm) && !webLead && isCommercialLead(z) && !(typeof W._gcSelfOwns === 'function' && W._gcSelfOwns())) {   /* patch CC2: theirs when a PM enters it */ var est = estimator();")
j = src.index('/* patch BIDROLE: the PM is picked when won */', i) + len('/* patch BIDROLE: the PM is picked when won */')
assert '\n' not in src[i:j]
src = src[:i] + "    /* patch NOAUTO2 (owner 12/17): a commercial lead entered here waits unassigned (🙋 Unclaimed / the Owners) — no lead-estimator clock, no suggestion */" + src[j:]

# 7. HOT2 page routing: nobody by himself
src = once(src, """function autoAssignBids(force){
  if (AUTO_BUSY) return Promise.resolve(0);""", """function autoAssignBids(force){
  AUTO_LAST = { why: 'patch NOAUTO2: assignments are always made by a person' }; return Promise.resolve(0);   /* the old routing below is kept for the record, never run */
  if (AUTO_BUSY) return Promise.resolve(0);""", 'autoAssignBids')

# 8. LEADHOLD: never released by the clock
src = once(src, """    if (C.isDue(l, Date.now() - late) && !(window._gcAutoGate ? window._gcAutoGate('lead_auto_assign', 1, [String(l.name || l.id || '')]) : false)) return { r: null };""",
"""    if (C.isDue(l, Date.now() - late)) return { r: null };   /* patch NOAUTO2: stays "Suggested" until a person acts — never released by the clock */""", 'leadhold release')

# 9. PLANREQ-J contacts
src = once(src, """  if (!est) est = s(l && l.estimator); if (!est) { try { est = W._gcDefEstName ? s(W._gcDefEstName()) : ''; } catch (e) {} }""",
"""  if (!est) est = s(l && l.estimator);   /* patch NOAUTO2: never the Senior Estimator by default */""", 'planreq contacts')

open(path, 'w', encoding='utf-8').write(src)
print('NOAUTO2: patched')
