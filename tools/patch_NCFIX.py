#!/usr/bin/env python3
"""patch NCFIX (owner 12/4): "NOT CONTACTED doesnt mean a notification … commercial leads i definitely dont want counted there only lsa
   website entered leads phone calls etc … we dont contact any commercial leads working under gcs, only when we are the gc and those come
   from manual entry lsa website google ads etc".
   ONE rule, netlify/functions/_lib/lead-watch.js needsContact(lead) (window._gcLeadWatchCore.needsContact on the page): residential /
   insurance customer leads; commercial only when GrayCo is not the sub (Prime / Sub column) AND it came from a contact source (LSA,
   website, phone / CallRail, referral, Google Ads / other ads, manual entry). Bid sites, plan rooms, bids@ invitations never.
   1. index.html: the inlined copy of lead-watch.js (between the LEADWATCH core markers) is replaced with the file as it is now
      (needsContact; risk() = 🚨 Leads at risk card + To-Do never for those bids).
   2. the Leads page: "Not contacted" box + its filter, the ⏱ chip, "Not contacted > 4h", the Leads menu badge (not-contacted part and
      Lead Inbox items not on the list yet) use it; window._gcLeadNC.needs for other screens.
   3. the Office tab: "PMs: … leads not contacted" and the estimators' "Assigned leads not contacted" use it.
   Bids' due dates, "Due in 7 days", the Bids filter and bid reminders are untouched.
   Every anchor must occur exactly once. A second run prints "already patched"."""
import io, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
t = io.open(IDX, encoding='utf-8').read()
MARK = '/* patch NCFIX: the one "needs contacting" rule'
if MARK in t:
    print('NCFIX: already patched'); sys.exit(0)

def rep(a, new):
    global t
    n = t.count(a)
    if n != 1: sys.exit('NCFIX: anchor %r found %d times' % (a[:90], n))
    t = t.replace(a, new)

# 1. the core, word for word
core = io.open(os.path.join(ROOT, 'netlify/functions/_lib/lead-watch.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in core: sys.exit('lead-watch.js must not contain </script')
if 'needsContact' not in core: sys.exit('NCFIX: lead-watch.js has no needsContact yet')
B0 = '/* __LEADWATCH_CORE_BEGIN__ netlify/functions/_lib/lead-watch.js, inlined word for word: */\n'
E0 = '/* __LEADWATCH_CORE_END__ */'
for a in (B0, E0):
    if t.count(a) != 1: sys.exit('NCFIX: core marker %r found %d times' % (a[:60], t.count(a)))
i = t.index(B0) + len(B0); j = t.index(E0, i)
t = t[:i] + core + '\n' + t[j:]

# 2. the Leads page
rep("""function contacted(l){ return !!(s(l.contactedAt) || s(l.lastContact) || stageOf(l) !== 'New Lead'); }
function speedChip(l){
  if (closed(l) || contacted(l)) return '';""",
"""function contacted(l){ return !!(s(l.contactedAt) || s(l.lastContact) || stageOf(l) !== 'New Lead'); }
""" + MARK + """ (owner 12/4) — a lead GrayCo should call (window._gcLeadWatchCore.needsContact, netlify/functions/_lib/lead-watch.js):
   residential / insurance customer leads; commercial only as the GC / prime-or-unmarked AND from LSA, the website, a call, a referral, ads or
   manual entry. A sub bid under a GC, a bid site / plan room / bids@ invitation: never counted, never a ⏱. Remembered per lead version. */
var NCN_M = {}, NCN_N = 0;
function ncNeeds(l){
  if (!l) return false;
  var C = W._gcLeadWatchCore; if (!C || typeof C.needsContact !== 'function') return !isBidL(l);
  var k = s(l.id) + '|' + s(l.updatedAt || l.savedAt) + '|' + s(l.leadKind) + '|' + s(l.type) + '|' + s(l.source) + '|' + s(l.origin) + '|' + s(l.bidRole) + (l.bidRoleManual ? 1 : 0) + '|' + s(l.gc);
  var v = NCN_M[k]; if (v !== undefined) return v; if (++NCN_N > 6000) { NCN_M = {}; NCN_N = 0; }
  try { v = !!C.needsContact(l); } catch (e) { return !isBidL(l); }
  return (NCN_M[k] = v);
}
function speedChip(l){
  if (closed(l) || contacted(l) || !ncNeeds(l)) return '';""")
rep("""  var slow = open.filter(function(l){ return assignee(l) && !contacted(l) && born(l) && now - born(l) > 4 * 3600e3; }).length;""",
    """  var slow = open.filter(function(l){ return assignee(l) && !contacted(l) && ncNeeds(l) && born(l) && now - born(l) > 4 * 3600e3; }).length;   /* patch NCFIX */""")
rep("""  if (UI.nc && (contacted(l) || closed(l))) return false;""",
    """  if (UI.nc && (contacted(l) || closed(l) || !ncNeeds(l))) return false;   /* patch NCFIX: the box's own set */""")
rep("""  if (MD.key === key && MD.v) return MD.v;""",
    """  key += '|nc' + (W._gcLeadWatchCore ? 1 : 0);   /* patch NCFIX */
  if (MD.key === key && MD.v) return MD.v;""")
rep("""if (!contacted(l)) cnt.nc++; });""", """if (!contacted(l) && ncNeeds(l)) cnt.nc++; });   /* patch NCFIX */""")
rep("""data-gclu-cnt="nc" aria-pressed="' + !!UI.nc + '">""",
    """data-gclu-cnt="nc" aria-pressed="' + !!UI.nc + '" title="Leads GrayCo should call: residential and insurance leads, and commercial leads where we are the GC that came from Google LSA, the website, a phone call, a referral, ads or manual entry. Bids as a sub under a GC and bid-site / plan-room / bids@ invitations are not counted.">""")
rep("""W._gcLeadNC = { contacted: contacted, shut: shut, imported: importedL, stage: stageOf };""",
    """W._gcLeadNC = { contacted: contacted, shut: shut, imported: importedL, stage: stageOf, needs: ncNeeds };   /* patch NCFIX: + needs (the one "needs contacting" rule) */""")
# the Leads menu badge
rep("""  return it.filter(function(x){ return x && x.status === 'new' && !have[s(x.id)] """,
    """  return it.filter(function(x){ return x && x.status === 'new' && !have[s(x.id)] && ncNeeds(Object.assign({}, x.leadExtra || {}, x, { id: 'LEADIN-' + s(x.id).replace(/^LI-/, ''), inboxId: x.id })) """)
rep("""  if (NA.key === key && NA.v) return NA.v;""", """  key += '|nc' + (W._gcLeadWatchCore ? 1 : 0);   /* patch NCFIX */
  if (NA.key === key && NA.v) return NA.v;""")
rep("""var a = !assignee(l), c = !contacted(l);""", """var a = !assignee(l), c = !contacted(l) && ncNeeds(l);   /* patch NCFIX: a sub / bid-site bid is never "not contacted" */""")

# 3. the Office tab
rep("""function importedL(l){ try { if (W._gcLeadNC && W._gcLeadNC.imported) return !!W._gcLeadNC.imported(l); } catch (e) {} return false; }""",
    """function importedL(l){ try { if (W._gcLeadNC && W._gcLeadNC.imported) return !!W._gcLeadNC.imported(l); } catch (e) {} return false; }
function needsL(l){ try { if (W._gcLeadNC && W._gcLeadNC.needs) return !!W._gcLeadNC.needs(l); } catch (e) {} try { var C = W._gcLeadWatchCore; if (C && C.needsContact) return !!C.needsContact(l); } catch (e) {} return true; }   /* patch NCFIX */""")
rep("""    if (!contactedL(l)) { var a2 = """, """    if (!contactedL(l) && needsL(l)) { var a2 = """)
rep("""    if (!s(l.pm) || contactedL(l) || stageOf(l) !== 'New Lead') return;""",
    """    if (!s(l.pm) || contactedL(l) || stageOf(l) !== 'New Lead' || !needsL(l)) return;   /* patch NCFIX */""")

io.open(IDX, 'w', encoding='utf-8').write(t)
print('NCFIX: patched')
