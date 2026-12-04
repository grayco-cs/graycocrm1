#!/usr/bin/env python3
"""patch PMTRACK (owner 12/4): who gets a job and its lead credit, and the job's assignment history.

  python3 tools/patch_PMTRACK.py [index.html]

Owner, on a Bidding job whose PM and "who brought it in" were the person who made its GrayCo Photos (CompanyCam) project:
"we gave <PM> this job how do we track that better it should've never been made his job". Owner's rule (12/4):
"its pms lead if it goes directly into crm as project appointment or photos without being in crm ever before" ·
"all leads in crm have to go to a pm directed by admin".

Cause: the CompanyCam import (server and the CRM page) made the project's creator the job's PM AND the person who brought
the lead in (ownLead / leadIsMine / broughtInBy / commissionSource 'self'); the lead-source pass then confirmed it, because
its "earlier record" check only compared one exact form of the street address with jobs / leads / customers.

What changes (the rule is netlify/functions/_lib/pmtrack.js, inlined here word for word as window.GCPmTrackCore):
  1. A GrayCo Photos project never makes anyone PM or gives credit by itself. Only a PM-role creator whose customer /
     place was never in the CRM before (address variants, phone, e-mail, name; leads incl. archived, Lead Inbox, bids,
     jobs, customers, appointments, calls, texts) gets it — as "own lead — confirm". Everything else: GrayCo lead,
     PM empty, "Needs a PM" (the existing no-PM list). ccCreator stays as information.
  2. Every rule-made own lead (photos, a project / lead a PM typed in, the lead-source pass) is "own lead — confirm":
     the pay reads GrayCo (commissionSource 'company') until an Admin / Owner presses Confirm. Not theirs → GrayCo.
     Person-typed values (_fe) and admin decisions are never changed.
  3. Past jobs are not changed. Admin warnings list "Jobs where the PM / lead credit came only from GrayCo Photos (N)"
     (Keep / Change PM / Company lead), "Own leads to confirm", "Lead credit that disagrees with the rule".
  4. job.assignLog: every PM / lead owner / brought-in-by / commission source change — who (or "auto: <rule>"), when,
     from → to, why; "🕘 Assignment history" under the PM in ✏️ Edit Project; copies union by id (never purged).
  5. Only Admin / Owner / Office change the PM (role, never names); a PM only on his own new lead, with a short reason inline.

Anchors are asserted to occur exactly once; a re-run prints "already patched". The same small edits are made to
netlify/functions/_lib/leadsource.js and lead-hold.js (the page carries copies of those two files).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_PMTRACK__'

# ── edits shared by the page and the two library files it carries copies of ──
LIB = {
  'netlify/functions/_lib/leadsource.js': [
    ("  const origin = originOf(j);\n  if (origin === 'company') {",
     "  /* patch PMTRACK: an Admin / Owner's Confirm / Not theirs on an own lead stands */\n"
     "  const cl = j.ownLeadClaim;\n"
     "  if (cl && cl.state === 'confirmed' && s(cl.pm)) return { source: 'self', pm: s(cl.pm), origin: 'override', decided: true, reason: 'Own lead — confirmed by ' + (s(cl.decidedBy) || 'an admin'), evidence: null };\n"
     "  if (cl && cl.state === 'rejected') return { source: 'company', pm: '', origin: 'override', decided: true, reason: 'GrayCo lead — not their own lead (' + (s(cl.decidedBy) || 'an admin') + ')', evidence: null };\n"
     "  const origin = originOf(j);\n  if (origin === 'company') {"),
    ("  if (c.source === 'self') return { commissionSource: 'self', pmSourced: true, selfGenerated: true, broughtInBy: c.pm,",
     "  /* patch PMTRACK (owner 12/4): a rule-made own lead is only \"own lead — confirm\" — the pay reads it as a GrayCo lead until an Admin / Owner confirms */\n"
     "  if (c.source === 'self' && !c.decided && c.origin !== 'override') return { commissionSource: 'company', pmSourced: false, selfGenerated: false, broughtInBy: '', leadSource: 'GrayCo', graycoOrigin: true, leadIsMine: false, ownLead: false, leadOwner: '',\n"
     "    leadSourceTag: 'Own lead — confirm', leadSourceWhy: c.reason, leadSourceAt: stamp, leadSourceV: 2, ownLeadClaim: { pm: s(c.pm), state: 'pending', why: s(c.reason), rule: 'new from a PM', at: stamp } };\n"
     "  if (c.source === 'self') return { commissionSource: 'self', pmSourced: true, selfGenerated: true, broughtInBy: c.pm,"),
  ],
  'netlify/functions/_lib/lead-hold.js': [
    ("function ownFields(pm, why, at){\n  var label = 'Self-generated (' + pm + ')';",
     "function ownFields(pm, why, at, opt){\n  var label = 'Self-generated (' + pm + ')';\n"
     "  /* patch PMTRACK (owner 12/4): a rule-made own lead is only \"own lead — confirm\" (paid as a GrayCo lead) until an Admin / Owner confirms;\n"
     "     opt.confirmed (the confirmed claim of the lead it came from) keeps the credit */\n"
     "  if (!(opt && opt.confirmed)) { var t0 = at || new Date().toISOString();\n"
     "    return { commissionSource: 'company', pmSourced: false, selfGenerated: false, leadIsMine: false, ownLead: false, graycoOrigin: true, broughtInBy: '', leadOwner: '',\n"
     "      leadSource: 'GrayCo', leadSourceTag: 'Own lead — confirm', leadSourceWhy: s(why), leadSourceAt: t0, leadSourceV: 2, ownLeadClaim: { pm: s(pm), state: 'pending', why: s(why), rule: 'new from a PM', at: t0 } }; }"),
  ],
}
LIB_MARK = 'patch PMTRACK'

def once(t, a, b, where):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (where, n, a[:90])
    return t.replace(a, b)

def patch_lib(rel):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if LIB_MARK in t: print(rel + ': already patched'); return
    for a, b in LIB[rel]: t = once(t, a, b, rel)
    open(p, 'w', encoding='utf-8').write(t); print(rel + ': patched')

def cut(t, start, end, new, where):
    """replace from `start` (once) through the first `end` after it"""
    assert t.count(start) == 1, '%s: start anchor found %d times: %r' % (where, t.count(start), start[:90])
    i = t.index(start); j = t.index(end, i) + len(end)
    return t[:i] + new + t[j:]

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('PMTRACK: already patched')
else:
    for rel in LIB:
        for a, b in LIB[rel]: src = once(src, a, b, 'index.html (' + os.path.basename(rel) + ' copy)')

    # 1. the CRM page's CompanyCam job: no PM / credit from the photo-taker (the server does the same)
    src = cut(src, "  if (!pm) { try { var _sp = window._gcPeople && window._gcPeople.senior", "\n",
              "  /* patch PMTRACK: no Senior PM stand-in either — a GrayCo lead waits for Admin / Owner / Office (\"Needs a PM\") */\n", 'CC jobFor senior')
    src = cut(src, "  if (pm) { j.pm = pm; j.leadSource = 'Self-generated (' + pm + ')';", "\n",
              "  /* patch PMTRACK (owner 12/4): making a GrayCo Photos project never makes its maker the PM or gives lead credit by itself — only a PM-role maker\n"
              "     whose customer / place was never in the CRM before, and then only as \"own lead — confirm\"; else a GrayCo lead with no PM. ccCreator stays as information. */\n"
              "  try { var PTj = window.GCPmTrackCore; if (PTj) { var _us = (window._crm && window._crm.users) || [], _pu = pm ? PTj.userNamed(_us, pm) : null;\n"
              "    var _cr = PTj.creditRule(j, { users: _us, ccPm: _pu && PTj.isPmRole(_pu) ? pm : '', records: window._gcPmTrack ? window._gcPmTrack.records() : [] });\n"
              "    if (_cr.source === 'self') Object.assign(j, { pm: pm, pmBy: 'own-lead', createdByPm: pm }, PTj.pendingFields(pm, _cr.why, _cr.rule)); else Object.assign(j, { pm: '', needsPm: true, owner: 'GrayCo' }, PTj.companyFields(_cr.why));\n"
              "    j.createdBy = j.createdBy || ('CompanyCam' + (p.creator ? ' (' + p.creator + ')' : '')); j.assignLog = PTj.diffEntries({}, j, { auto: 'GrayCo Photos import', why: _cr.why }); } } catch (e) {}\n", 'CC jobFor pm')

    # 2. "Make lead" from the CompanyCam review list
    src = cut(src, "  /* patch LEADHOLD: a PM's own GrayCo Photos project is HIS lead", "} } catch (e) {}",
              "  /* patch PMTRACK (owner 12/4): a GrayCo Photos project is a PM's own lead only when a PM-role user made it and the customer / place was never in\n"
              "     the CRM before — then \"own lead — confirm\"; else a GrayCo lead (the lead routing / an admin picks the PM) */\n"
              "  try { var PTk = window.GCPmTrackCore, lpm = ccPmName(p), _lus = (window._crm && window._crm.users) || [], _lu = lpm && PTk ? PTk.userNamed(_lus, lpm) : null;\n"
              "    if (PTk) { var _lc = PTk.creditRule(lead, { users: _lus, ccPm: _lu && PTk.isPmRole(_lu) ? lpm : '', records: window._gcPmTrack ? window._gcPmTrack.records() : [] });\n"
              "      if (_lc.source === 'self') Object.assign(lead, { pm: lpm, assignedBy: 'GrayCo Photos (own lead — confirm)', assignedAt: lead.createdAt, holdSkip: true }, PTk.pendingFields(lpm, _lc.why, _lc.rule));\n"
              "      else Object.assign(lead, PTk.companyFields(_lc.why));\n"
              "      lead.assignLog = PTk.diffEntries({}, lead, { auto: 'GrayCo Photos → lead', why: _lc.why }); } } catch (e) {}", 'CC make lead')

    # 3. the old (switched-off) browser CompanyCam importers: the creator is never the PM / lead
    src = once(src, "var _leadId='PRJ'+Date.now()", "_pmUser=null;/* patch PMTRACK: the CompanyCam creator is information only */ var _leadId='PRJ'+Date.now()", 'old importer 1')
    src = once(src, "var _prjId='PRJ'+Date.now()", "_pmUser=null;/* patch PMTRACK: the CompanyCam creator is information only */\n        var _prjId='PRJ'+Date.now()", 'old importer 2')
    src = once(src, "try{ if(window._gcSetJobSource) window._gcSetJobSource(_leadId, 'self'); }catch(_e){}", "/* patch PMTRACK: no own-lead credit from a CompanyCam import */", 'old importer source')

    # 4. a project / lead a person types in: the owner's rule (PM-role + never in the CRM before → own lead — confirm; else GrayCo, admins assign)
    src = once(src, "  var first = !adm && LH ? LH.earlierCompany(o, arr(W._crm && W._crm.leads).concat(arr(W._crm && W._crm.projects))) : null;",
               "  /* patch PMTRACK (owner 12/4): a PM's own lead only when a PM-role user made it AND it was never in the CRM before (address variants, phone, e-mail,\n"
               "     name; leads, Lead Inbox, bids, jobs, customers, appointments, calls, texts) — and even then only \"own lead — confirm\" (paid as GrayCo until confirmed) */\n"
               "  var PTs = W.GCPmTrackCore, crPt = null;\n"
               "  if (!adm && PTs) { var _mu = PTs.userNamed(arr(W._crm && W._crm.users), m.name);\n"
               "    crPt = _mu && PTs.isPmRole(_mu) ? PTs.creditRule(o, { users: arr(W._crm && W._crm.users), creator: m.name, records: W._gcPmTrack ? W._gcPmTrack.records() : [], via: /appoint|sched/i.test(s(via) + ' ' + s(kind)) ? 'appointment' : '' })\n"
               "      : { source: 'company', why: 'GrayCo lead — entered by ' + m.name + ', who is not a PM' }; }\n"
               "  var first = !adm && crPt && crPt.source !== 'self' ? { name: crPt.why, id: '' } : null;", 'stamp first')
    src = once(src, "  if (!s(o.pm) && !keepRouting && !adm) o.pm = m.name;",
               "  if (!s(o.pm) && !keepRouting && !adm && crPt && crPt.source === 'self') o.pm = m.name;   /* patch PMTRACK: a PM only gets his own new lead; the rest waits for Admin / Owner / Office */\n"
               "  if (!adm && !s(o.pm) && kind === 'job') o.needsPm = true;", 'stamp pm')
    src = cut(src, "  if (!adm && !first) {\n    var label = 'Self-generated (' + m.name + ')';", "o.leadSourceWhy = o.leadSourceWhy || (m.name + '’s own lead — entered by hand by ' + m.name);\n",
              "  if (!adm && crPt && crPt.source === 'self') {\n    var label = 'Self-generated (' + m.name + ')';\n"
              "    Object.assign(o, PTs.pendingFields(m.name, crPt.why, crPt.rule, at)); o.owner = o.owner || m.name; o.holdSkip = true; o.createdByPm = m.name;   /* patch PMTRACK: own lead — confirm */\n", 'stamp self')
    src = once(src, "if (LH) Object.assign(o, LH.companyFields(adm ? 'GrayCo lead — entered by the office / an admin (' + m.name + ')' : 'GrayCo lead — \"' + (first.name || first.id) + '\" was already in the CRM at that address (first in wins)', at));",
               "if (LH) Object.assign(o, LH.companyFields(adm ? 'GrayCo lead — entered by the office / an admin (' + m.name + ')' : (first ? first.name : 'GrayCo lead — not a PM’s new lead'), at));   /* patch PMTRACK */", 'stamp company')
    src = once(src, "  o.updatedAt = o.savedAt = at;\n  return o;\n}\nW._gcSelfStamp",
               "  try { if (W.GCPmTrackCore) o = W.GCPmTrackCore.withHistory(r, o, { auto: 'entered by hand (' + m.name + ')', why: s(o.leadSourceWhy) }, at); } catch (e) {}   /* patch PMTRACK */\n"
               "  o.updatedAt = o.savedAt = at;\n  return o;\n}\nW._gcSelfStamp", 'stamp history')

    # 5. a job made from a PM's own lead keeps the credit only when that lead's own lead was confirmed
    src = once(src, "var ls0 = arr(W._crm && W._crm.leads), cids = {}, cby = {};", "var ls0 = arr(W._crm && W._crm.leads), cids = {}, cby = {}, ccf = {};", 'from lead 1')
    src = once(src, "          if (own) { cids[r.id] = 1; cby[r.id] = own; } });",
               "          if (own) { cids[r.id] = 1; cby[r.id] = own; ccf[r.id] = ld.ownLeadClaim && ld.ownLeadClaim.state === 'confirmed' ? ld.ownLeadClaim : null; } });   /* patch PMTRACK */", 'from lead 2')
    src = once(src, "LHc.ownFields(cby[r.id], cby[r.id] + '’s own lead — made from their own lead')",
               "LHc.ownFields(cby[r.id], cby[r.id] + '’s own lead — made from their own lead', undefined, { confirmed: ccf[r.id] }), ccf[r.id] ? { ownLeadClaim: ccf[r.id] } : {}", 'from lead 3')

    # 6. the admin's "Apply" on the lead-source review is an admin decision (not a pending own lead)
    src = once(src, "c = { source: x.computed, pm: x.computedPm, reason: x.reason }, at = nowIso();",
               "c = { source: x.computed, pm: x.computedPm, reason: x.reason, decided: true }, at = nowIso();   /* patch PMTRACK: an admin applied it */", 'SRC apply')

    # 6b. the lead-source pass's own saves are in the job's assignment history too
    import re as _re
    m = _re.search(r"var q = Object\.assign\(\{\}, p\); var r = fn2\(q\); if \(r === false\) return p; q\.updatedAt = nowIso\(\);[^\n]*\n  return true;\n\}\nfunction logLine\(entry\)\{ return fn\('lead-source'", src)
    assert m and len(_re.findall(r"q\.updatedAt = nowIso\(\);[^\n]*\n  return true;\n\}\nfunction logLine\(entry\)\{ return fn\('lead-source'", src)) == 1, 'SRC history anchor'
    seg = m.group(0)
    src = src.replace(seg, seg.replace("if (r === false) return p; q.updatedAt = nowIso();",
          "if (r === false) return p; try { if (W.GCPmTrackCore) q = W.GCPmTrackCore.withHistory(p, q, { auto: 'lead-source rule' + (myName() ? ' (' + myName() + ')' : ''), why: s(q.leadSourceWhy) }); } catch (e) {} /* patch PMTRACK */ q.updatedAt = nowIso();", 1), 1)

    # 7. the assignment history unions by id between two copies of a job (like the job's other logs)
    src = once(src, "'portalPosts','updates'];", "'portalPosts','updates','assignLog'];", 'SUBL')

    # 8. ✏️ Edit Project: the PM pick is role-gated; under it Needs a PM / Own lead? Confirm / reason / 🕘 Assignment history
    pm_sel = ('e.jsx(re,{l:"PM",children:e.jsxs("select",{style:R,value:z.pm||"",onChange:G=>De({...z,pm:G.target.value}),children:[e.jsx("option",{value:"",children:"Unassigned"}),'
              '(window._gcPeopleOnce?window._gcPeopleOnce(An):An).filter(G=>G.active).map(G=>e.jsx("option",{value:G.name,children:G.name},G.id))]})})')
    src = once(src, pm_sel,
               'e.jsx(re,{l:"PM",children:e.jsxs("div",{children:[e.jsxs("select",{style:R,disabled:!!(window._gcPmTrack&&!window._gcPmTrack.canPick(j,z)),"data-pmt-pick":"1",value:z.pm||"",onChange:G=>De({...z,pm:G.target.value}),children:[e.jsx("option",{value:"",children:"Unassigned"}),'
               '(window._gcPeopleOnce?window._gcPeopleOnce(An):An).filter(G=>G.active).map(G=>e.jsx("option",{value:G.name,children:G.name},G.id))]}),window._gcPmTrack?window._gcPmTrack.under(e,j,z,De):null/* patch PMTRACK */]})})', 'Edit Project PM')

    # 9. the rule (the same file the server runs) + the page's part
    core = open(os.path.join(ROOT, 'netlify/functions/_lib/pmtrack.js'), encoding='utf-8').read().rstrip('\n')
    tail = open(os.path.join(HERE, 'pmtrack_tail.js'), encoding='utf-8').read().rstrip('\n')
    for x in (core, tail): assert '</script' not in x.lower(), 'no </script> inside the patch'
    assert src.rstrip().endswith('</script>'), 'page end'
    src = src.rstrip('\n') + '\n<script id="gc-patch-pmtrack">\n' + core + '\n' + tail + '\n</script>\n'
    assert src.count(MARK) == 1 and src.count('<script id="gc-patch-pmtrack">') == 1
    open(path, 'w', encoding='utf-8').write(src)
    print('PMTRACK: patched')

for rel in LIB: patch_lib(rel)
