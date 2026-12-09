#!/usr/bin/env python3
"""patch DASHSCOPE (owner 12/9): "the company data shouldnt show for pms on dashboard only their own, office can see company
data, estimators see their own data because sometimes they are pms too" · "office can see spent and profit too" · the
🏆 GC scorecard card: "these arent eve that pms jobs and i dont like this button delete it".

Gated by ROLE and by JOB ASSIGNMENT, never by a name:
  · Owners / admins (gc_staff admin): company-wide, as before.
  · Office / Office Manager (the office sign-in profile): company-wide numbers. officeSeesSpent (one flag in the new
    <script id="gc-patch-dashscope">, true since the owner's 12/9 answer): the office sees Spent / Profit / Margin with
    the Owners (the Dashboard's views, the money boxes above them, Accounting's "Job costs", Payments' "Total Spent" /
    "Profit" — everything window._gcSeeSpent() gates). false = Owners only again.
  · Everyone else (PM, APM, estimator, field, any other staff role — the company sign-in knows they are not an admin and
    not the office): never the company view. Every tile, tab, chart, list and total on the Dashboard comes only from the
    jobs where they are the PM, the APM or the estimator (the union — an estimator who is the PM on another job sees
    both); leads only the ones assigned to them; no marketing spend; insurance claims / crew bookings only on their jobs.
    The header reads "My dashboard · My jobs". Spent / Profit / Margin stay hidden for them (patch OWNANS's rule).
  · The 🏆 GC scorecard card is gone from the Dashboard for everyone (it listed every GC's bids, whoever's job). The bid
    results are still asked for and filed (gc_bid_results, bid-inbox.js); the GC's reply still reaches the estimator's
    mailbox. Help texts no longer point to the card.
Nothing is written, no new timers, no popups.

  python3 tools/patch_DASHSCOPE.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_DASHSCOPE__'
if MARK in src:
    print('already patched')
    sys.exit(0)
assert '<script id="gc-patch-dashviews">' in src and '/*OWNANS*/' in src, 'patches DASHVIEWS and OWNANS must be applied first'

def rep(a, b, n=1, within=None):
    global src
    if within is None:
        c = src.count(a); assert c == n, (a[:120], c); src = src.replace(a, b)
    else:
        i, j = within; part = src[i:j]
        c = part.count(a); assert c == n, (a[:120], c); src = src[:i] + part.replace(a, b) + src[j:]

# ═══ 1. the one place that says who sees what on the Dashboard ═══
HELPER = r"""<script id="gc-patch-dashscope">
/* __GC_PATCH_DASHSCOPE__ — patch DASHSCOPE (owner 12/9): who sees company numbers on the Dashboard. By ROLE (the company
   sign-in's gc_staff record) and by JOB ASSIGNMENT, never by a name.
     kind(): 'owner' | 'exec' (gc_staff admin) · 'office' (the office profile) · 'staff' (everyone else: PM, APM, estimator,
             field …) · '' (not known yet: the other checks decide, as before)
     ownJob(job, person): the person is the job's PM, APM or estimator (the union)
     ownLead(lead, person): the lead is assigned to the person (PM, estimator, assigned to)
     officeSeesSpent: the office sees Spent / Profit / Margin with the Owners (owner 12/9: "office can see spent and profit too") */
(function(){
'use strict';
if (window.__GC_DASHSCOPE__) return; window.__GC_DASHSCOPE__ = true;
var W = window;
var officeSeesSpent = true;   /* the one switch: false = Spent / Profit / Margin for the Owners only (patch OWNANS) */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function kind(){
  try {
    var X = W.__gcExec && typeof W.__gcExec.me === 'function' ? W.__gcExec.me() : null;
    if (!X || !X.known) return '';
    if (X.admin) return X.exec ? 'exec' : 'owner';
    if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return 'office';
    return 'staff';
  } catch (e) { return ''; }
}
function same(v, u){
  if (v && typeof v === 'object') return same(v.email, u) || same(v.name, u);
  var x = low(v); if (!x || !u) return false;
  if (x === low(u.name) || x === low(u.email)) return true;
  try { if (typeof W._gcSamePM === 'function') return !!W._gcSamePM(x, u, null); } catch (e) {}
  return false;
}
function any(v, u){ return Array.isArray(v) ? v.some(function(x){ return same(x, u); }) : same(v, u); }
var JOB_F = ['pm', 'projectManager', 'pmEmail', 'apm', 'apmEmail', 'apms', 'assistantPm', 'assistantPM', 'asstPm', 'estimator', 'estimatorName', 'estimatorEmail', 'estimatedBy', 'estimators'];
function ownJob(p, u){
  if (!p || !u) return false;
  try { if (typeof W._gcSamePM === 'function' && W._gcSamePM(p.pm, u, p)) return true; } catch (e) {}
  for (var i = 0; i < JOB_F.length; i++) if (any(p[JOB_F[i]], u)) return true;
  try { if (W._gcEstProjects && typeof W._gcEstProjects.estimatedBy === 'function' && W._gcEstProjects.estimatedBy(p, u)) return true; } catch (e) {}
  return false;
}
var LEAD_F = ['pm', 'apm', 'estimator', 'estimatorEmail', 'estimatorName', 'assignedTo', 'assignee', 'assigned', 'leadOwner', 'salesRep', 'rep'];
function ownLead(l, u){
  if (!l || !u) return false;
  for (var i = 0; i < LEAD_F.length; i++) if (any(l[LEAD_F[i]], u)) return true;
  return false;
}
W._gcDashScope = { kind: kind, company: function(){ return kind() !== 'staff'; }, ownJob: ownJob, ownLead: ownLead, officeSeesSpent: officeSeesSpent };
W._gcDashOwnJob = ownJob; W._gcDashOwnLead = ownLead;
})();
</script>
"""
assert HELPER.count(MARK) == 1
rep('<script id="gc-patch-dashviews">', HELPER + '<script id="gc-patch-dashviews">')

# ═══ 2. the Dashboard's views (patch DASHVIEWS) ═══
i = src.index('<script id="gc-patch-dashviews">'); DV = (i, src.index('</script>', i))
def dv(a, b):
    global DV
    rep(a, b, within=DV); i = src.index('<script id="gc-patch-dashviews">'); DV = (i, src.index('</script>', i))
# (a) the sign-in says "not an admin, not the office" → their own jobs, whatever the people list's role reads
dv("""  if (W.__GC_DV_ROLE__) return W.__GC_DV_ROLE__;
  var u = meUser();
""", """  if (W.__GC_DV_ROLE__) return W.__GC_DV_ROLE__;
  var u = meUser();
  try { if (W._gcDashScope && W._gcDashScope.kind() === 'staff') return u ? 'pm' : ''; } catch (e) {}   /* DASHSCOPE: staff → their own jobs */
""")
# (b) "mine": PM, APM or estimator on the job
dv("""function mine(p, u){
  if (!u) return false;
""", """function mine(p, u){
  if (!u) return false;
  try { if (W._gcDashOwnJob) return !!W._gcDashOwnJob(p, u); } catch (e) {}   /* DASHSCOPE: PM, APM or estimator */
""")
# (c) Spent / Profit / Margin: Owners, and the office while officeSeesSpent is on
dv("""function seeSpent(r){ return (r || role()) === 'owner'; }""",
   """function seeSpent(r){ r = r || role(); return r === 'owner' || (r === 'office' && !!(W._gcDashScope && W._gcDashScope.officeSeesSpent)); }   /* DASHSCOPE: + the office (officeSeesSpent) */""")
# (d) the tabs that read lists beyond the jobs: only the person's own when the view is not company-wide
dv("""    var open = list.filter(function(c){ return c && c.deleted !== true && c.phase !== 'Closed'; });""",
   """    var open = list.filter(function(c){ return c && c.deleted !== true && c.phase !== 'Closed' && (S.all || !!S.ids[s(c.projectId)]); });   /* DASHSCOPE */""")
dv("""    var leads = arr(crm().leads).filter(function(l){ return l && !l.deleted && """,
   """    var leads = arr(crm().leads).filter(function(l){ return l && !l.deleted && (S.all || !!(W._gcDashOwnLead && W._gcDashOwnLead(l, S.me))) /* DASHSCOPE */ && """)
dv("""    var mk = spentRowsAll(y).filter(""", """    var mk = (S.all ? spentRowsAll(y) : []).filter(""")
dv("""var pid = s(x.pid || x.projectId); if (pid && !S.ids[pid]) return;""", """var pid = s(x.pid || x.projectId); if (pid ? !S.ids[pid] : !S.all) return;   /* DASHSCOPE */""")

# ═══ 3. the Dashboard itself (the page's own component): header, money boxes, Active · Pipeline, job list ═══
rep('''/office/i.test(sr.role||""))),H=!!yi''',
    '''/office/i.test(sr.role||"")))&&!(window._gcDashScope&&window._gcDashScope.kind()==="staff")/* DASHSCOPE: staff never get the company view */,H=!!yi''')
a = src.index(',vu=()=>{const _cWt='); b = src.index('},To=(', a)
rep('(window._gcSamePM?window._gcSamePM(N.pm,g,N):N.pm===g.name)', '(window._gcDashOwnJob?window._gcDashOwnJob(N,g):(window._gcSamePM?window._gcSamePM(N.pm,g,N):N.pm===g.name))', n=3, within=(a, b))
rep(':"My Dashboard"})', ':"My dashboard"/* DASHSCOPE */})')
rep('"Your projects & leads"', '"My jobs"')
rep('''var _isAdm=(String(sr.payType||"").toLowerCase()==="owner"||sr.role==="Admin"||/office/i.test(sr.role||""))&&!yi;''',
    '''var _isAdm=(String(sr.payType||"").toLowerCase()==="owner"||sr.role==="Admin"||/office/i.test(sr.role||""))&&!yi&&!(window._gcDashScope&&window._gcDashScope.kind()==="staff");''')
rep('window._gcSamePM?window._gcSamePM(p.pm,vo,p):p.pm===vo.name', 'window._gcDashOwnJob?window._gcDashOwnJob(p,vo):(window._gcSamePM?window._gcSamePM(p.pm,vo,p):p.pm===vo.name)')
# the cards that find the Dashboard by its heading
rep("/^(Company Dashboard|My Dashboard)$/", "/^(Company Dashboard|My [Dd]ashboard)$/")
rep("/^(Company Dashboard|My Dashboard|.+'s Dashboard)$/", "/^(Company Dashboard|My [Dd]ashboard|.+'s Dashboard)$/")
# the estimating panel's admin check: the sign-in's answer wins over the people list
rep("""function isAdmin(){ try { if (W._gcVAS && W._gcVAS.active()) return false; } catch (e) {} try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { var me""",
    """function isAdmin(){ try { if (W._gcVAS && W._gcVAS.active()) return false; } catch (e) {} try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { if (W._gcDashScope && W._gcDashScope.kind() === 'staff') return false; } catch (e) {} /* DASHSCOPE */ try { var me""")

# ═══ 4. the 🏆 GC scorecard: off the Dashboard for everyone (the bid-result asking and filing stay) ═══
rep("""function mountGc(){
""", """function mountGc(){ var x = D.getElementById('gc-a8-gc'); if (x) x.remove(); }   /* DASHSCOPE (owner 12/9: "delete it") — the card is not shown to anyone */
function mountGcOld(){
""")
rep("""Their answer shows on the estimator's Dashboard under <b>🏆 GC scorecard<\\/b> (Mark won / lost), with each GC's win rate, average bid and a \\"worth bidding\\" score.""",
    """Their reply comes to the estimator's e-mail; mark the bid won or lost on the lead.""")
rep("""The answer shows on the Dashboard → 🏆 GC scorecard, with win rate by GC.""", """The GC's reply comes to the estimator's e-mail; mark the bid won or lost on the lead.""")

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
