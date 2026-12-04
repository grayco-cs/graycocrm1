#!/usr/bin/env python3
"""patch LEADSRC2 (owner 12/4): GrayCo lead or the PM's own — "any info on that person", decided when it is made; the same job never twice.

  python3 tools/patch_LEADSRC2.py [index.html]

Owner (12/4): "make sure leads that are in our CRM that we hand out to <the PM> are documented as GrayCo leads; anything he enters into
the CRM that's never been in the CRM ever — any info on that person — are his leads; anything in the CRM is ours." (every PM: by role,
never by a name). Then, on a lead the office typed in for a job the PM had already made himself in GrayCo Photos ("4821 Tailsman Pass" /
"4821 Talisman Pass, Demo City, MS 38600", the same last name): "this should've just merged when we saw same address and name";
"jobs we give <the PM> … have <the office> make sure they are GrayCo or <PM> sourced".

What changes
  · netlify/functions/_lib/leadsource.js (the page carries it word for word as window._gcLeadSrc.LS): an earlier record counts when it
    has the same street address OR phone (last 10 digits) OR e-mail, EVER (archived / lost / deleted, the deleted-leads archive); the PM's
    own earlier record of the same person does not; the reason names what matched, never the number / address itself. A pending own-lead
    claim on a converted lead keeps the job the PM's (originOf / pmOf).
  · _lib/pmtrack.js (carried word for word as window.GCPmTrackCore): + the deleted-leads archive; his own earlier record does not count;
    the reason names the record; nearAddr / lastName / dupKind (house number + a street name one or two letters off + last name / phone /
    e-mail = the same job).
  · The page (tools/leadsrc2_tail.js, inlined as <script id="gc-patch-leadsrc2">): atCreate (📋 Paste a text, 📅 New appointment → new
    customer, 🎤 Speak → ➕ New lead, GrayCo Field ＋ Add job), handOut (office / admin assigning → GrayCo), auto-merge of a NEW record into
    the earliest same job (archived "merged into", Undo for admins), "Already in the CRM — Link to it" on the lead page, 🏷 Lead source to
    confirm + 🔗 Possible duplicates (office role and admins; a count line, never a pop-up).
  · patch SRC: the 🏢 / 👤 tag shows a pending own lead as "👤 <PM>'s own lead — to confirm"; a disputed one says why; the server check
    gets phone / e-mail; a new own lead made in the page is checked once more by the server (archives, RoofScout).
  · patch CC2: a job made from a PM's pending own lead keeps it (own lead — confirm); new jobs / leads are handed to the merge check.
  · PMTRACK: the page's "never in the CRM" list reads the deleted-leads archive (LDEL allRecs); Change PM / Edit Project by the office →
    handOut. Leads: Assign (Leads), the lead form, the Lead Inbox assign → handOut.
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /*LEADSRC2*/
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/*LEADSRC2*/'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b):
    n = t.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    return t.replace(a, b)

def region(t, start, end, new, marker, name):
    """replace the text between `start` (once) and the first `end` after it with `new` (a library copy carried word for word)"""
    assert t.count(start) == 1, '%s: start anchor found %d times' % (name, t.count(start))
    i = t.index(start) + len(start); j = t.index(end, i)
    old = t[i:j]
    if old == new: print(name + ': already the same'); return t
    assert marker in old, '%s: the region does not look like the library copy' % name
    print(name + ': copied in')
    return t[:i] + new + t[j:]

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

# ── the library copies (word for word) ──
t = region(t, "var LS = (function(){ var module = { exports: {} };\n", "\nreturn module.exports; })();", rd('netlify/functions/_lib/leadsource.js'), 'GrayCo lead or the PM', 'leadsource.js')
t = region(t, '<script id="gc-patch-pmtrack">\n', '/* ═══ patch PMTRACK (__GC_PATCH_PMTRACK__)', rd('netlify/functions/_lib/pmtrack.js'), 'pmtrack.js: WHO GETS THE LEAD CREDIT', 'pmtrack.js')
t = region(t, '<script id="gc-patch-fieldpaste">\n', '</script>', rd('tools/fieldpaste_tail.js'), 'patch FIELDPASTE', 'fieldpaste_tail.js')

H = "try { if (W._gcLeadSrc2) "   # shorthand used below

# ── patch SRC: the tag, the why, what the server check gets, a new own lead checked once more ──
t = once(t, "function label(p){ var st = stored(p); return st === 'self' ? '👤 ' + (ownerOf(p) || 'PM') + '’s own lead' : '🏢 GrayCo lead'; }",
  "function label(p){ try { if (W._gcLeadSrc2) return W._gcLeadSrc2.tagOf(p).text; } catch (e) {} var st = stored(p); return st === 'self' ? '👤 ' + (ownerOf(p) || 'PM') + '’s own lead' : '🏢 GrayCo lead'; }   " + MARK + " /* a pending own lead: to confirm */\n"
  "function selfTag(p){ try { if (W._gcLeadSrc2) return W._gcLeadSrc2.tagOf(p).self; } catch (e) {} return stored(p) === 'self'; }")
assert t.count("var self = stored(p) === 'self'") == 2
t = t.replace("var self = stored(p) === 'self'", "var self = selfTag(p)")
t = once(t, "  if (s(p.leadSourceWhy)) return s(p.leadSourceWhy);\n",
  "  if (p.leadSourceDisputed && !p.leadSourceDisputed.resolved) return 'To confirm — ' + s(p.leadSourceDisputed.why) + (s(p.leadSourceWhy) ? ' · ' + s(p.leadSourceWhy) : '');   /*LEADSRC2*/\n"
  "  if (s(p.leadSourceWhy)) return s(p.leadSourceWhy);\n")
t = once(t, "'convertedFrom', 'partnerId', '_ccAuto', '_ccImported', 'graycoOrigin', 'leadIsMine', 'leadExtra'];",
  "'convertedFrom', 'partnerId', '_ccAuto', '_ccImported', 'graycoOrigin', 'leadIsMine', 'leadExtra',\n"
  "  'client', 'clientName', 'contactName', 'clientPhone', 'clientEmail', 'phone', 'email', 'customerPhone', 'customerEmail', 'leadOwner', 'ownLead', 'ownLeadClaim', 'createdByKind', 'createdByPm'];   /*LEADSRC2: + phone / e-mail (\"any info on that person\") */")
t = once(t, "function isNew(p){ return !!p && p.id && p.deleted !== true && !p.leadSourceV && !p.leadSourceOverride && LS.bornAt(p) > SINCE; }",
  "function isNew(p){ return !!p && p.id && p.deleted !== true && (!p.leadSourceV || ownToCheck(p)) && !p.leadSourceOverride && LS.bornAt(p) > SINCE; }\n"
  "/*LEADSRC2*/ function ownToCheck(p){ return !!(p.leadSrcMade && !p.leadSrcChecked && p.ownLeadClaim && p.ownLeadClaim.state === 'pending'); }   /* an own lead made in the page: the server checks it once more (archives, RoofScout) */")
t = once(t, "        var d = decideNew(cur, r); if (!d) return;",
  "        if (cur.leadSourceV && ownToCheck(cur)) {   /*LEADSRC2*/\n"
  "          if (r.source === 'company') { saveProject(cur.id, function(q){ var pm = q.pm; Object.assign(q, LS.fieldsFor(r), { ownLeadClaim: null, leadSrcChecked: true }); q.pm = pm; }); done++; logLine({ job: cur.id, name: cur.name, action: 'auto', from: 'own (confirm)', to: 'company', pm: r.pm, reason: r.reason }); }\n"
          "          else saveProject(cur.id, function(q){ q.leadSrcChecked = true; });\n"
  "          return;\n        }\n"
  "        var d = decideNew(cur, r); if (!d) return;")

# ── patch CC2: a job made from a PM's pending own lead keeps it; new jobs / leads → the merge check ──
t = once(t, "          var own = ld && LHc.storedSource(ld) === 'self' && !LHc.companyWhy(ld) ? s(ld.leadOwner || ld.broughtInBy) : '';",
  "          var _lc = ld && ld.ownLeadClaim && ld.ownLeadClaim.state === 'pending' ? s(ld.ownLeadClaim.pm) : '';   /*LEADSRC2: a pending own lead too */\n"
  "          var own = ld && (LHc.storedSource(ld) === 'self' || _lc) && !LHc.companyWhy(ld) ? s(ld.leadOwner || ld.broughtInBy || _lc) : '';")
t = once(t, "    var nj = learn('projects', W._crm && W._crm.projects);\n",
  "    var nj = learn('projects', W._crm && W._crm.projects);\n"
  "    if (nj && nj.length && W._gcLeadSrc2) { var _nj2 = nj.slice(); ST.call(W, function(){ try { W._gcLeadSrc2.onNew('job', _nj2); } catch (e) {} }, 2500); }   /*LEADSRC2: the same job twice → merged */\n")
t = once(t, "        if (!nl || !nl.length) return prev;\n",
  "        if (!nl || !nl.length) return prev;\n"
  "        if (W._gcLeadSrc2) { var _nl2 = nl.slice(); ST.call(W, function(){ try { W._gcLeadSrc2.onNew('lead', _nl2); } catch (e) {} }, 2500); }   /*LEADSRC2*/\n")

# ── classified when it is made ──
t = once(t, "    pm: isPM() ? myName() : s(l && l.pm), createdBy: s(d.by || myName()), leadId: s(d.leadId), customerId: s(d.customerId), contractSigned: false, geoLat: d.geo ? d.geo.lat : undefined, geoLng: d.geo ? d.geo.lng : undefined, createdAt: nowIso(), updatedAt: nowIso(), ccPending: ccOn() };\n",
  "    pm: isPM() ? myName() : s(l && l.pm), createdBy: s(d.by || myName()), leadId: s(d.leadId), customerId: s(d.customerId), contractSigned: false, geoLat: d.geo ? d.geo.lat : undefined, geoLng: d.geo ? d.geo.lng : undefined, createdAt: nowIso(), updatedAt: nowIso(), ccPending: ccOn() };\n"
  "  " + H + "p = W._gcLeadSrc2.atCreate(p, 'job', source === 'field' ? 'GrayCo Field ＋ Add job' : source); } catch (e) {}   /*LEADSRC2: GrayCo lead or the PM's own, when it is made */\n")
t = once(t, "  if (cust) lead.customerId = s(cust.id);\n",
  "  if (cust) lead.customerId = s(cust.id);\n"
  "  " + H + "lead = W._gcLeadSrc2.atCreate(lead, 'lead', 'appointment'); } catch (e) {}   /*LEADSRC2*/\n")
t = once(t, "  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('voice lead'); } catch (e) {}\n",
  "  " + H + "L = W._gcLeadSrc2.atCreate(L, 'lead', 'voice'); } catch (e) {}   /*LEADSRC2*/\n"
  "  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('voice lead'); } catch (e) {}\n")

# ── handed out by the office / an admin → GrayCo ──
t = once(t, "x.inboxState = x.pid ? 'job' : 'assigned'; x.assignedAt = nowIso(); x.assignedBy = myName(); x.inboxFlagNew = false; });",
  "x.inboxState = x.pid ? 'job' : 'assigned'; x.assignedAt = nowIso(); x.assignedBy = myName(); x.inboxFlagNew = false; try { if (window._gcLeadSrc2 && !_asEst) window._gcLeadSrc2.handOut(x, pm, ''); } catch (e) {} /*LEADSRC2*/ });")
t = once(t, "l.assignedAt = at; l.assignedBy = myName(); logAct(l, 'assign', 'Assigned to ' + name); })",
  "l.assignedAt = at; l.assignedBy = myName(); try { if (W._gcLeadSrc2 && s(l.pm) === s(name)) W._gcLeadSrc2.handOut(l, name, ''); } catch (e) {} /*LEADSRC2*/ logAct(l, 'assign', 'Assigned to ' + name); })")
t = once(t, "    if (s(z.pm) && s(z.pm) !== s(prev && prev.pm)) { z.assignedBy = who; z.assignedAt = at;",
  "    if (s(z.pm) && s(z.pm) !== s(prev && prev.pm)) { try { if (W._gcLeadSrc2) W._gcLeadSrc2.handOut(z, z.pm, prev && prev.pm); } catch (e) {} /*LEADSRC2*/ z.assignedBy = who; z.assignedAt = at;")
t = once(t, "    var was = q.pm; q.pm = s(pm); q.needsPm = !s(pm); q.pmBy = 'admin'; q.pmAssignedBy = m.name; q.pmAssignedAt = nowIso(); personEdit(q, 'pm', q.pm, m.name, was);\n",
  "    var was = q.pm; q.pm = s(pm); q.needsPm = !s(pm); q.pmBy = 'admin'; q.pmAssignedBy = m.name; q.pmAssignedAt = nowIso(); personEdit(q, 'pm', q.pm, m.name, was);\n"
  "    try { if (W._gcLeadSrc2) W._gcLeadSrc2.handOut(q, pm, was); } catch (e) {}   /*LEADSRC2: handed out → GrayCo */\n")
t = once(t, "  out = PT.withHistory(j, out, { by: m.name, why: why || 'Edit Project' });\n",
  "  if (m.priv && s(out.pm) !== s(j.pm)) { try { if (W._gcLeadSrc2) W._gcLeadSrc2.handOut(out, out.pm, j.pm); } catch (e) {} }   /*LEADSRC2*/\n"
  "  out = PT.withHistory(j, out, { by: m.name, why: why || 'Edit Project' });\n")

# ── PMTRACK's "never in the CRM" list: + the deleted-leads archive; LDEL hands its copies over ──
t = once(t, "calls: arr(W._gcCallLog), texts: arr(W._gcTextThreads) });",
  "calls: arr(W._gcCallLog), texts: arr(W._gcTextThreads), archivedLeads: W._gcLDEL && W._gcLDEL.allRecs ? W._gcLDEL.allRecs() : [] });   /*LEADSRC2: deleted leads count too */")
t = once(t, "  ask: ask, remove: remove, restore: restore, trash: trash, rsDeleted: rsDeleted,",
  "  allRecs: function(){ return Object.keys(T.leads).map(function(id){ var e = T.leads[id]; return e && e.rec ? Object.assign({ deleted: true }, e.rec, { deletedAt: e.deletedAt }) : null; }).filter(Boolean); },   /*LEADSRC2: every deleted lead (read-only) */\n"
  "  ask: ask, remove: remove, restore: restore, trash: trash, rsDeleted: rsDeleted,")

# ── the lead page ──
t = once(t, "var llF = llFocus(d), top = d.scrollTop, html = drawerHtml(l), nob = !showBid(l); held(function(){ d.innerHTML = html;",
  "var llF = llFocus(d), top = d.scrollTop, html = drawerHtml(l), nob = !showBid(l); held(function(){ d.innerHTML = html; try { if (W._gcLeadSrc2) W._gcLeadSrc2.paintDrawer(d, l); } catch (e) {} /*LEADSRC2*/")

# ── the page module ──
tail = rd('tools/leadsrc2_tail.js')
t = once(t, "<script>\n/* __GC_PATCH_NONAMES_TAIL__", '<script id="gc-patch-leadsrc2">\n' + tail + '</script>\n<script>\n/* __GC_PATCH_NONAMES_TAIL__')

open(path, 'w', encoding='utf-8').write(t)
print('patched')
