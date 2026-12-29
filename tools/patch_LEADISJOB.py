#!/usr/bin/env python3
"""patch LEADISJOB (owner 12/28: "These are already projects. They shouldn't be on this lead page anymore if they are made projects" and "projects are
made as soon as we have appointment, estimate is sent or it's made in system"): a lead that is a project is not on the Leads page nor in its numbers
(⋯ More → Show leads that are projects; Search finds it), and the project makes itself when an appointment or an estimate is there. The rules are in
leadflow.js (window._gcLeadFlow). Idempotent."""
import sys, os
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if '/* patch LEADISJOB */' in t: print('LEADISJOB already patched'); sys.exit(0)
if 'src="leadflow.js"' not in t: sys.exit('LEADISJOB: run tools/patch_ESTOFF.py first')
R = [
 # the Leads page: the list, the counts, the menu number
 ("function scoped(){ var sc = myScope(), all = leads(),", "function prjL(l){ return !!(W._gcLeadFlow && W._gcLeadFlow.isProject(l)); }   /* patch LEADISJOB */\nfunction prjV(){ return W._gcLeadFlow ? W._gcLeadFlow.ver() : ''; }\nfunction scoped(withJobs){ var sc = myScope(), all = leads(),"),
 ("  if (W._gcLeadMake) all = all.filter(function(l){ return !W._gcLeadMake.waiting(l); });", "  if (withJobs !== true && W._gcLeadFlow) all = all.filter(function(l){ return !prjL(l); });   /* LEADISJOB: a project is not on this page */\n  if (W._gcLeadMake) all = all.filter(function(l){ return !W._gcLeadMake.waiting(l); });"),
 ("return !dead(l) && archivedL(l) && appOkS(l); /* APPLEADS */ }) : scoped()).filter(function(l){", "return !dead(l) && archivedL(l) && appOkS(l); /* APPLEADS */ }) : scoped(!!(UI.prj || q) /* LEADISJOB: Search finds them too */)).filter(function(l){ if (UI.prj && !UI.arch && !prjL(l)) return false; if (UI.prj && !UI.arch) return !q || low([l.name, l.title, l.client, l.contactName, l.email, l.phone, l.address, l.city].join(' ')).indexOf(q) >= 0;"),
 ("    else if (!UI.closed && !UI.arch && shut(l) &&", "    else if (!UI.closed && !UI.arch && shut(l) && !(q && prjL(l)) /* LEADISJOB */ &&"),
 ("mi: 0, lsort: 'prio', ldir: -1, imp: false, arch: false, ch: '' };", "mi: 0, lsort: 'prio', ldir: -1, imp: false, arch: false, prj: false, ch: '' };"),
 ("|| UI.exp || UI.closed || UI.imp || UI.arch); }\nfunction clearFilters()", "|| UI.exp || UI.closed || UI.imp || UI.arch || UI.prj); }\nfunction clearFilters()"),
 ("['un', 'pk', 'wk', 'd7', 'nc', 'exp', 'closed', 'imp', 'arch', 'pb'].forEach(function(k){ UI[k] = false; });", "['un', 'pk', 'wk', 'd7', 'nc', 'exp', 'closed', 'imp', 'arch', 'prj', 'pb'].forEach(function(k){ UI[k] = false; });"),
 ("UI.closed, UI.imp, UI.arch, UI.preset, UI.lsort, UI.ldir]),", "UI.closed, UI.imp, UI.arch, UI.prj, prjV(), UI.preset, UI.lsort, UI.ldir]),"),
 ("Object.keys(LC_GONE).length, nIt, s(inboxRaw()).length, ak].join('|');", "Object.keys(LC_GONE).length, nIt, s(inboxRaw()).length, ak, prjV()].join('|');"),
 ("  var sig = [refId(rawLeads()), OVL_V, appKeyS() /* APPLEADS */,", "  var sig = [refId(rawLeads()), prjV() /* LEADISJOB */, OVL_V, appKeyS() /* APPLEADS */,"),
 ("    + it('data-gclu-closed', '✖ Show lost / closed (' + nShut + ')', '', UI.closed)", "    + (function(){ var n = W._gcLeadFlow ? scoped(true).filter(prjL).length : 0; return n || UI.prj ? it('data-gclu-prj', '🏗 Show leads that are projects (' + n + ')', 'These leads are projects now, so they are not on this page', UI.prj) : ''; })()   /* LEADISJOB */\n    + it('data-gclu-closed', '✖ Show lost / closed (' + nShut + ')', '', UI.closed)"),
 ("[data-gclu-closed],[data-gclu-exp],", "[data-gclu-closed],[data-gclu-prj],[data-gclu-exp],"),
 ("  if (b.hasAttribute('data-gclu-closed')) { UI.closed = !UI.closed; return redraw(); }", "  if (b.hasAttribute('data-gclu-closed')) { UI.closed = !UI.closed; return redraw(); }\n  if (b.hasAttribute('data-gclu-prj')) { var pj1 = !UI.prj; clearFilters(); UI.prj = pj1; return redraw(); }   /* LEADISJOB */"),
 ("      + (UI.arch ? '<div class=\"gclu-banner\">", "      + (UI.prj ? '<div class=\"gclu-banner\">🏗 Leads that are projects now. <button type=\"button\" class=\"gclu-lnk\" data-gclu-prj>Back to open leads</button></div>' : '')   /* LEADISJOB */\n      + (UI.arch ? '<div class=\"gclu-banner\">"),
 ("    + '<b>' + r.ic + ' ' + r.name + '</b> ' + roleChip(l) +", "    + '<b>' + r.ic + ' ' + r.name + '</b> ' + (W._gcLeadFlow ? W._gcLeadFlow.jobTag(l) : '') /* LEADISJOB */ + roleChip(l) +"),
 ("W._gcLeadFlow ? W._gcLeadFlow.sig(l) : '', /* ESTOFF */", "W._gcLeadFlow ? W._gcLeadFlow.sig(l) + (prjL(l) ? '|J' : '') : '', /* ESTOFF, LEADISJOB */"),
 # needs assigning (the Lead Inbox's list, the Approvals card), leads at risk, sent to a PM, the PM's new-lead card
 ("  var out = seenLeads().filter(function(l){ return !o.unassigned || isNew(l); }).map(function(l){", "  var out = seenLeads().filter(function(l){ return !o.unassigned || (isNew(l) && !(window._gcLeadFlow && window._gcLeadFlow.isProject(l))); }).map(function(l){   /* LEADISJOB */"),
 ("  var L = C.atRisk(leads(), [], t).filter(function(z){ var id = s(z.l.id);", "  var L = C.atRisk(leads(), [], t).filter(function(z){ return !(W._gcLeadFlow && W._gcLeadFlow.isProject(z.l)); /* LEADISJOB */ }).filter(function(z){ var id = s(z.l.id);"),
 ("function list(){ return leads().filter(function(l){ return l && !l.deleted && !l._deleted && waiting(l); }); }", "function list(){ return leads().filter(function(l){ return l && !l.deleted && !l._deleted && waiting(l) && !(W._gcLeadFlow && W._gcLeadFlow.isProject(l)); }); }   /* LEADISJOB */"),
 ("    if (!OPEN_STAGE.test(s(l.stage || l.status))) return false;\n    if (!(typeof W._gcAppLeadOk", "    if (!OPEN_STAGE.test(s(l.stage || l.status))) return false;\n    if (W._gcLeadFlow && W._gcLeadFlow.isProject(l) && (W._gcLeadFlow.core.answerOf(l) || W._gcLeadFlow.project(l).how === 'match')) return false;   /* LEADISJOB */\n    if (!(typeof W._gcAppLeadOk"),
 # a job a person deleted is not made a second time by itself; a person may
 ("    if (s(c.pid)) return false;   /* made already (another computer) */", "    if (s(c.pid) && !(W._gcLeadFlow && W._gcLeadFlow.pidGone(c.pid))) return false;   /* made already (another computer); LEADISJOB: a deleted job is no job */"),
 ("    if (!goodLead(l) || (s(l.pid) && liveJob(l.pid)) || MK[l.id] || !inScope(l, c)) return false;", "    if (!goodLead(l) || (s(l.pid) && liveJob(l.pid)) || MK[l.id] || !inScope(l, c)) return false;\n    if (W._gcLeadFlow && (W._gcLeadFlow.jobGone(l) || W._gcLeadFlow.isProject(l))) return false;   /* LEADISJOB: its job was deleted / there is a job already */"),
 ("    if (SEEN.tried[l.id] || (s(l.pid) && liveJob(l.pid))) return;\n", "    if (SEEN.tried[l.id] || (s(l.pid) && liveJob(l.pid))) return;\n    if (W._gcLeadFlow && W._gcLeadFlow.jobGone(l)) return;   /* LEADISJOB */\n"),
 # the lead page
 ('lead = !p && ctx.leadId ? leadById(ctx.leadId) : null;', 'lead = ctx.leadId ? leadById(ctx.leadId) : null;   /* LEADISJOB: the lead stays on the estimate when its project is there already */'),
 ('s(k.st.pid) === s(pid) && s(k.st.leadId) === s(lid) ? k.st', 's(k.st.pid) === s(pid) && (s(pid) || s(k.st.leadId) === s(lid)) /* LEADISJOB */ ? k.st'),
 ('<button type="button" class="b pri" data-d="convert">＋ Make it a project</button></div></section>\'', '\' + (function(j){ return \'<button type="button" class="b pri" data-d="convert"\' + (j ? \' data-lw-jobopen="\' + esc(j) + \'">◫ Open the job\' : \'>＋ Make it a project\'); })(W._gcLeadFlow && W._gcLeadFlow.project(l) ? s(W._gcLeadFlow.project(l).pid) : \'\') /* LEADISJOB */ + \'</button></div></section>\''),
 (" ln('Estimator', W._gcLeadFlow.estLine(l));", " ln('Project', W._gcLeadFlow.needLine(l)); ln('Estimator', W._gcLeadFlow.estLine(l));"),
]
R = [(a, b) for a, b in R]
fix = []
for a, b in R:
    n = t.count(a)
    if n != 1: fix.append('%d of: %s' % (n, a[:130]))
if fix: sys.exit('LEADISJOB:\n' + '\n'.join(fix))
for a, b in R: t = t.replace(a, b)
t = t.replace('<!-- patch ESTOFF: leadflow.js,', '<!-- patch ESTOFF, LEADISJOB: leadflow.js,')
open(p, 'w', encoding='utf-8', newline='').write(t); print('LEADISJOB patched (%d)' % len(R))
