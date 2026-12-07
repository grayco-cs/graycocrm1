#!/usr/bin/env python3
"""patch APPLEADS (owner 12/7) — idempotent.

  Owner: "No commercial bid leads should be shown on the app except for the estimators. We can still get all other leads on
  the app. Admin can see priority 10 commercial leads only on the app."

  The app = GrayCo Field / the phone (html._fieldmode, html.gc-fs-ph, or a phone device). A bid lead = what the CRM already
  calls a bid (window._gcIsBidLead, patch HOT2: commercial / industrial / government / public bid-board leads). In the app:
    · an estimator / senior estimator (by role)  → every bid lead, as before
    · an admin / owner (by role)                  → only the bid leads with Priority 10 (lead.priority, patch HOT2)
    · everyone else (PM, office, sales, super …)  → no bid leads
  Every other lead (residential, insurance, mitigation, website homeowner …) shows as before. Counts follow the lists.
  A view filter only: no lead is changed, archived or deleted. The desktop CRM is unchanged. A hidden bid opened by a link
  in the app shows a short note "Open this bid on the desktop" (no pop-up, no error).

  One shared rule: window._gcAppLeadOk(lead[, user]) (+ _gcAppLeadsView(), _gcAppLeadRule([user]), _gcAppLeadKey(),
  _gcAppLeadItemOk(todo), _gcAppLeadNote()), in patch LA's block next to _gcIsBidLead. Applied in:
    LA (new-lead badge + "New lead" toasts) · LD2 (📥 Lead Inbox list + counts) · LEADS/LEADSCOPE (the Leads screen list,
    board, chips, counts, the Leads menu badge, _gcLeadScope.has → role apps' My leads / Bids due / Emergency leads, the Field's
    measure + bid rows, PM Field follow-ups / My open leads) · the lead drawer + the #lead= deep link (the note) · A8 tvNumbers
    (the Field / PM Field "This week": New leads, Bids due 7 d and their lists) · HOT1 "👤 Assign this lead" approvals ·
    TD2 to-dos (Bid due / Add the bid due date / any lead line) · FIELD (estimates to build, ＋ Add job's people list) ·
    FIELDSIMPLE (🧲 Leads phone sheet + its count) · NEWLEAD (🔔 new for you card, the 🏠 badge) · U (Photos' lead list) ·
    NUDGE (link-to-lead search).
Source copy kept in step: tools/fieldsimple.js.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = os.path.join(root, 'index.html')
MARK = '/* APPLEADS */'

E = []   # (source copy or None, old, new, count)
def ed(src, old, new, n=1): E.append((src, old, new, n))

OK = "(typeof W._gcAppLeadOk !== 'function' || W._gcAppLeadOk(l))"

# ── 0. the shared rule (patch LA's block, next to _gcIsBidLead) ─────────────────────────────────────────────────────
ed(None, "W._gcIsBidLead = isBid;\n", """W._gcIsBidLead = isBid;
""" + MARK + """
/* patch APPLEADS (owner 12/7): "No commercial bid leads should be shown on the app except for the estimators. We can still get all
   other leads on the app. Admin can see priority 10 commercial leads only on the app."
   The app = GrayCo Field / the phone (html._fieldmode, html.gc-fs-ph, a phone). There a bid lead (isBid above) shows to an estimator
   (every bid), an admin / owner (Priority 10 only) and nobody else; every other lead shows as before. By ROLE, never by name.
   A view filter only: no lead is changed. The desktop CRM is unchanged.
   API: _gcAppLeadOk(lead[, user]) · _gcAppLeadsView() · _gcAppLeadRule([user]) 'all' | 'p10' | 'none' | 'desk' · _gcAppLeadKey() ·
        _gcAppLeadItemOk(to-do item) · _gcAppSchedOk(schedule entry) · _gcAppLeadNote() */
function appViewAL(){
  try { var h = document.documentElement; if (h && (h.classList.contains('_fieldmode') || h.classList.contains('gc-fs-ph'))) return true; } catch (e) {}
  try { return !!(W._gcDevice && typeof W._gcDevice.phone === 'function' && W._gcDevice.phone()); } catch (e) { return false; }
}
function ruleAL0(u){
  var me = !u, r = '', vas = false;
  try { vas = !!(W._gcVAS && W._gcVAS.active()); } catch (e) {}
  if (me) { try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) r = myRole(); u = W._gcMeNow || {}; }
  else r = s(u.role) + ' ' + s(u.profile);   /* another person (or a profile label): their own role — _gcRoleOf answers for the signed-in admin */
  var t = low(r);
  if (/estimat/.test(t)) return 'all';                     /* estimator / senior estimator: every bid */
  if (/\\badmin|\\bowner/.test(t)) return 'p10';               /* admin / owner: Priority 10 bids only */
  if (!vas && (low(u && u.payType) === 'owner' || (me && isAdmin()))) return 'p10';
  return 'none';                                             /* PM, office, sales, super …: no bids */
}
var RAL = { at: 0, v: '' };
function ruleAL(u){ if (u) return ruleAL0(u); var n = Date.now(); if (RAL.v && n - RAL.at < 700 && n >= RAL.at) return RAL.v; RAL = { at: n, v: ruleAL0() }; return RAL.v; }
function prioAL(l){ var p = Math.round(+(l && l.priority)); return p >= 1 && p <= 10 ? p : 0; }
function appOkAL(l, u){
  if (!appViewAL()) return true;
  if (!l) return false;
  var b = false; try { b = isBid(l); } catch (e) { b = false; }
  if (!b) return true;
  var r = ruleAL(u);
  return r === 'all' || (r === 'p10' && prioAL(l) === 10);
}
var MAPAL = { a: null, b: null, m: {}, j: {} };
function mapAL(){
  var a = null; try { a = W._crm && W._crm.leads; } catch (e) {}
  if (a !== MAPAL.a || LEADS !== MAPAL.b) { MAPAL = { a: a, b: LEADS, m: {}, j: {} }; arr(LEADS).concat(arr(a)).forEach(function(l){ if (!l || l.id == null) return; MAPAL.m[s(l.id)] = l;
    [l.jobId, l.projectId, l.convertedProjectId, l.pid].forEach(function(p){ if (s(p) && !MAPAL.j[s(p)]) MAPAL.j[s(p)] = l; }); }); }
  return MAPAL;
}
function leadAL(id){ return mapAL().m[s(id)] || null; }
/* a schedule / calendar entry that comes from a bid lead (⏰ Bid due, 🚶 pre-bid / site walk, ❓ RFIs due, 💵 bid bond, 📦 sealed bid …) */
var BIDSCHED_AL = /bid due|bids? due|pre-?bid|site walk|job walk|bid bond|sealed bid|questions? \\/ rfis? due/i;
function schedLeadAL(x){
  if (!x) return null;
  var id = s(x.leadId) || s(x.bidLeadId) || ((/^bid:([^:]+):/.exec(s(x.id)) || [])[1] || ''), l = id ? leadAL(id) : null;
  if (!l && s(x.pid) && (x.bidKind || BIDSCHED_AL.test(s(x.title)))) l = mapAL().j[s(x.pid)] || null;
  return l;
}
/* a to-do / approval line about a lead: shown when its lead is */
function itemLeadId(g){
  if (!g) return '';
  var m = /(?:^|[|:\\s])(?:lead|leadmiss|hot1asg|leadin)[|:]([^|:\\s]+)/i.exec(s(g.thing)) || /^(?:td:)?(?:lead|hot1:asg):([^|:\\s]+)/i.exec(s(g.key));
  if (m) return m[1];
  return s(g.rec && g.rec.leadId) || s(g.leadId);
}
W._gcAppLeadsView = appViewAL;
W._gcAppLeadOk = function(l, u){ try { return appOkAL(l, u); } catch (e) { return true; } };
W._gcAppLeadRule = function(u){ return appViewAL() ? ruleAL(u) : 'desk'; };
W._gcAppLeadKey = function(){ try { return appViewAL() ? 'app:' + ruleAL() : 'desk'; } catch (e) { return ''; } };
W._gcAppLeadItemOk = function(g){ try { if (!appViewAL()) return true; var id = itemLeadId(g); if (!id) return true; var l = leadAL(id); return !l || appOkAL(l); } catch (e) { return true; } };
W._gcAppSchedOk = function(x){ try { if (!appViewAL() || !x) return true; var l = schedLeadAL(x); return !l || !isBid(l) || appOkAL(l); } catch (e) { return true; } };
W._gcAppLeadNote = function(){
  try {
    var n = document.getElementById('gc-al-note');
    if (!n) { n = document.createElement('div'); n.id = 'gc-al-note'; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); n.setAttribute('data-gc-keep', '1');
      n.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:100030;max-width:420px;margin:0 auto;background:#1f2937;color:#fff;border-radius:12px;padding:12px 14px;font:600 15px/1.35 -apple-system,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);text-align:center;pointer-events:none';
      document.body.appendChild(n); }
    n.textContent = '🖥 Open this bid on the desktop.';
    clearTimeout(n.__t); n.__t = later(function(){ try { n.remove(); } catch (e) {} }, 5000);
  } catch (e) {}
};
""")

# ── 1. LA: the new-lead badge and the "New lead: …" toasts ──────────────────────────────────────────────────────────
ed(None, "function unseen(){ return ready && LEADS ? allLeads().filter(function(l){ return unseenLead(l) || newlyMine(l); }) : []; }",
   "function unseen(){ return ready && LEADS ? allLeads().filter(function(l){ return (unseenLead(l) || newlyMine(l)) && W._gcAppLeadOk(l); }) : []; }   " + MARK)

# ── 2. LD2: the 📥 Lead Inbox list and its counts ────────────────────────────────────────────────────────────────────
ed(None, "function inboxLeads(){ return leads().filter(function(l){ return l && (l.inboxId || rsShown(l)) && l.stage !== 'Won' && l.stage !== 'Lost' && coLead(l); }); }",
   "function inboxLeads(){ return leads().filter(function(l){ return l && (l.inboxId || rsShown(l)) && l.stage !== 'Won' && l.stage !== 'Lost' && coLead(l) && (typeof window._gcAppLeadOk !== 'function' || window._gcAppLeadOk(l)); }); }   " + MARK)

# ── 3. LEADS / LEADSCOPE: the Leads screen (list, board, calendar, map, chips, counts, the menu badge) ─────────────────
ed(None, "function inScope(l){ return inScopeFor(l, myScope()); }\n",
   "function inScope(l){ return inScopeFor(l, myScope()) && appOkS(l); }\n"
   "function appViewS(){ try { return typeof W._gcAppLeadsView === 'function' && !!W._gcAppLeadsView(); } catch (e) { return false; } }   " + MARK + "\n"
   "function appOkS(l, u){ try { return typeof W._gcAppLeadOk !== 'function' || !!W._gcAppLeadOk(l, u); } catch (e) { return true; } }\n"
   "function appKeyS(){ try { return typeof W._gcAppLeadKey === 'function' ? W._gcAppLeadKey() : ''; } catch (e) { return ''; } }\n"
   "function appNoteS(){ try { if (typeof W._gcAppLeadNote === 'function') W._gcAppLeadNote(); } catch (e) {} }\n")
ed(None, "  return sc.kind === 'all' ? all : all.filter(function(l){ return inScopeFor(l, sc); }); }   /* the scope once per call (LEADPERF) */",
   "  if (appViewS()) all = all.filter(function(l){ return appOkS(l); });   " + MARK + "\n"
   "  return sc.kind === 'all' ? all : all.filter(function(l){ return inScopeFor(l, sc); }); }   /* the scope once per call (LEADPERF) */")
ed(None, "has: function(l, label){ return label ? inScopeFor(l, scopeForLabel(label, myName(), myEmail())) : inScope(l); }",
   "has: function(l, label){ return label ? inScopeFor(l, scopeForLabel(label, myName(), myEmail())) && appOkS(l, { role: label }) /* APPLEADS */ : inScope(l); }")
ed(None, "  if (myScope().kind === 'all' && typeof W._gcUnassignedLeadCount === 'function') {",
   "  if (myScope().kind === 'all' && !appViewS() /* APPLEADS: the app counts what it shows */ && typeof W._gcUnassignedLeadCount === 'function') {")
ed(None, "(UI.arch ? rawLeads().filter(function(l){ return !dead(l) && archivedL(l); }) : scoped())",
   "(UI.arch ? rawLeads().filter(function(l){ return !dead(l) && archivedL(l) && appOkS(l); /* APPLEADS */ }) : scoped())")
ed(None, "var all0 = rawLeads().filter(function(l){ return !dead(l); })",
   "var all0 = rawLeads().filter(function(l){ return !dead(l) && appOkS(l); /* APPLEADS */ })", 2)
ed(None, "function model(){\n  var r = rawLeads(), sc = myScope();\n  var key = [refId(r), OVL_V, sc.kind, sc.why, myName(),",
   "function model(){\n  var r = rawLeads(), sc = myScope();\n  var key = [refId(r), OVL_V, sc.kind, sc.why, appKeyS() /* APPLEADS */, myName(),")
ed(None, "  var r = rawLeads(), sc = myScope(), nIt = 0;",
   "  var r = rawLeads(), sc = myScope(), nIt = 0, ak = appKeyS();   " + MARK)
ed(None, "Object.keys(LC_GONE).length, nIt, s(inboxRaw()).length].join('|');",
   "Object.keys(LC_GONE).length, nIt, s(inboxRaw()).length, ak].join('|');")
ed(None, "  var sig = [refId(rawLeads()), OVL_V, ",
   "  var sig = [refId(rawLeads()), OVL_V, appKeyS() /* APPLEADS */, ")
ed(None, "return it.filter(function(x){ return x && x.status === 'new' && !have[s(x.id)] && ncNeeds(",
   "return it.filter(function(x){ return x && x.status === 'new' && !have[s(x.id)] && appOkS(Object.assign({}, x.leadExtra || {}, x)) /* APPLEADS */ && ncNeeds(")
ed(None, "  var l = leads().filter(function(x){ return x.id === id; })[0]; if (!l) return;\n  if (UI.open !== id) SC =",
   "  var l = leads().filter(function(x){ return x.id === id; })[0]; if (!l) return;\n"
   "  if (!appOkS(l)) { appNoteS(); return; }   /* APPLEADS: a bid hidden in the app — a short note, no error */\n"
   "  if (UI.open !== id) SC =")

# ── 4. HOT1: the #lead= deep link / _gcOpenLead, and "👤 Assign this lead" ─────────────────────────────────────────────
ed(None, "  if (byId(WANT.id) && openLead(WANT.id, WANT.sec)) { WANT = null; clearHash(); return true; }",
   "  if (byId(WANT.id) && typeof W._gcAppLeadOk === 'function' && !W._gcAppLeadOk(byId(WANT.id))) { try { W._gcAppLeadNote(); } catch (e) {} WANT = null; clearHash(); return false; }   " + MARK + "\n"
   "  if (byId(WANT.id) && openLead(WANT.id, WANT.sec)) { WANT = null; clearHash(); return true; }")
ed(None, "  if (MEMO && MEMO.sig === sig) return MEMO.items;\n  MEMO = { sig: sig, items: buildItems() };",
   "  try { sig += '|' + (typeof W._gcAppLeadKey === 'function' ? W._gcAppLeadKey() : ''); } catch (e) {}   " + MARK + "\n"
   "  if (MEMO && MEMO.sig === sig) return MEMO.items;\n  MEMO = { sig: sig, items: buildItems() };")
ed(None, "  return W._gcLeadsToAssign().map(function(l){",
   "  return W._gcLeadsToAssign().filter(function(l){ return " + OK + "; }).map(function(l){   " + MARK)

# ── 5. A8 tvNumbers: the Field / PM Field "This week" (New leads, Bids due 7 d, their lists) ────────────────────────────
ed(None, "    var v = Object.assign({}, M.v); try { v.appr = typeof W._gcApprovalCount === 'function' ? num(W._gcApprovalCount()) : 0; } catch (e) {} return v;",
   "    var v = Object.assign({}, M.v); try { v.appr = typeof W._gcApprovalCount === 'function' ? num(W._gcApprovalCount()) : 0; } catch (e) {}\n"
   "    try { if (v.lists && typeof W._gcAppLeadsView === 'function' && W._gcAppLeadsView()) { var okL = function(l){ return W._gcAppLeadOk(l); }, LX = Object.assign({}, v.lists); LX.newWeek = arr(LX.newWeek).filter(okL); LX.bids = arr(LX.bids).filter(okL); v.lists = LX; v.newWeek = LX.newWeek.length; v.bidsWeek = LX.bids.length; } } catch (e) {}   " + MARK + "\n"
   "    return v;")

# ── 6. TD2: to-do lines about a lead (Bid due, Add the bid due date, any lead line) ──────────────────────────────────────
ed(None, "  try { if (W._gcCoItem && W._gcCo && W._gcCo.filter() !== 'all') { vis = vis.filter(W._gcCoItem); snoozed = snoozed.filter(W._gcCoItem); } } catch (e) {}\n",
   "  try { if (W._gcCoItem && W._gcCo && W._gcCo.filter() !== 'all') { vis = vis.filter(W._gcCoItem); snoozed = snoozed.filter(W._gcCoItem); } } catch (e) {}\n"
   "  try { if (typeof W._gcAppLeadItemOk === 'function' && W._gcAppLeadsView && W._gcAppLeadsView()) { vis = vis.filter(W._gcAppLeadItemOk); snoozed = snoozed.filter(W._gcAppLeadItemOk); } } catch (e) {}   " + MARK + "\n")
ed(None, "  if (vw !== vasWho) { vasWho = vw; force = true; }\n",
   "  if (vw !== vasWho) { vasWho = vw; force = true; }\n"
   "  try { var akT = typeof W._gcAppLeadKey === 'function' ? W._gcAppLeadKey() : ''; if (akT !== state.ak) { state.ak = akT; force = true; } } catch (e) {}   " + MARK + "\n")

# ── 7. FIELD: estimates to build, ＋ Add job's people list ─────────────────────────────────────────────────────────────
ed(None, "  return allLeads().filter(function(l){ return l && !l.deleted && !l.converted && !l.notBidding && [l.assignedTo, l.pm, l.estimator, l.owner]",
   "  return allLeads().filter(function(l){ return l && !l.deleted && !l.converted && !l.notBidding && " + OK + " /* APPLEADS */ && [l.assignedTo, l.pm, l.estimator, l.owner]")
ed(None, "  allLeads().forEach(function(l){ if (!l || l.deleted || /lost|dead/i.test(s(l.stage))) return; var nm = s(l.client || l.customer || l.name);",
   "  allLeads().forEach(function(l){ if (!l || l.deleted || /lost|dead/i.test(s(l.stage)) || !" + OK + " /* APPLEADS */) return; var nm = s(l.client || l.customer || l.name);")

# ── 8. FIELDSIMPLE: 🧲 Leads (the phone sheet) and its "n open" ─────────────────────────────────────────────────────────
ed('fieldsimple.js', "  L = L.filter(function(l){ return !l.archived && !l.mergedInto && !l.deleted && !/^(won|lost|dead|converted|closed)/i.test(s(l.stage || l.status)); });",
   "  L = L.filter(function(l){ return !l.archived && !l.mergedInto && !l.deleted && !/^(won|lost|dead|converted|closed)/i.test(s(l.stage || l.status)) && " + OK + "; });   " + MARK)

# ── 9. NEWLEAD: 🔔 new for you (and FOLLOW1's 🏠 badge, the same list) ─────────────────────────────────────────────────
ed(None, "    if (low(who(l)) !== me) return false;\n    if (!OPEN_STAGE.test(s(l.stage || l.status))) return false;\n",
   "    if (low(who(l)) !== me) return false;\n    if (!OPEN_STAGE.test(s(l.stage || l.status))) return false;\n"
   "    if (!" + OK + ") return false;   " + MARK + "\n")

# ── 10. U (GrayCo Photos' job / lead list) and NUDGE (link a message to a lead) ─────────────────────────────────────────
ed(None, "    if (!l || !l.id || excluded(l)) return;\n",
   "    if (!l || !l.id || excluded(l)) return;\n"
   "    if (typeof window._gcAppLeadOk === 'function' && !window._gcAppLeadOk(l)) return;   " + MARK + "\n")
ed(None, "  leadsAll().forEach(function(l){ if (!l || !l.id || l.deleted || leadShut(l) || out.length > 40) return;",
   "  leadsAll().forEach(function(l){ if (!l || !l.id || l.deleted || leadShut(l) || out.length > 40 || !" + OK + " /* APPLEADS */) return;")

# ── 11. schedule / calendar entries from bid leads (owner screenshot 12/7: the Field Home strip's "⏰ Bid due — …") ─────────
ed(None, "if (m > 0 && m <= 70 && !STATE.rem[k]) {", "if (m > 0 && m <= 70 && !STATE.rem[k] && W._gcAppLeadOk(l) /* APPLEADS */) {")
ed(None, "var LL = leads(), S0 = o.sched || C().schedule, ck = n + '|' + !!o.all + '|' + from + '|' + to;",
   "var LL = leads(), S0 = o.sched || C().schedule, ck = n + '|' + !!o.all + '|' + from + '|' + to + '|' + (typeof W._gcAppLeadKey === 'function' ? W._gcAppLeadKey() : '');   " + MARK)
ed(None, "if (!open(l) || !(o.all || mine(l, n))) return;", "if (!open(l) || !(o.all || mine(l, n)) || !" + OK + " /* APPLEADS */) return;")
ed(None, "  return L.sort(function(x, y){ var dx = dayOf(x), dy = dayOf(y);",
   "  try { if (typeof W._gcAppSchedOk === 'function') L = L.filter(W._gcAppSchedOk); } catch (e) {}   " + MARK + "\n"
   "  return L.sort(function(x, y){ var dx = dayOf(x), dy = dayOf(y);")
ed('fieldsimple.js', "  var L = arr(C2().schedule).filter(function(x){ return dayOf(x.date || x.start) === t && !x.done && !x.deleted && !/cancel/i.test(s(x.status)); })",
   "  var L = arr(C2().schedule).filter(function(x){ return dayOf(x.date || x.start) === t && !x.done && !x.deleted && !/cancel/i.test(s(x.status)) && (typeof W._gcAppSchedOk !== 'function' || W._gcAppSchedOk(x)) /* APPLEADS */; })")


def main():
    t = open(P, encoding='utf-8').read()
    if MARK in t:
        print('already patched'); return 0
    for src, old, new, n in E:
        c = t.count(old)
        if c != n:
            print('anchor count %d (want %d): %r' % (c, n, old[:120])); return 1
    for src, old, new, n in E:
        t = t.replace(old, new)
    open(P, 'w', encoding='utf-8').write(t)
    done = {}
    for src, old, new, n in E:
        if not src: continue
        f = os.path.join(here, src)
        s = done.get(f) or open(f, encoding='utf-8').read()
        if s.count(old) != 1 and MARK not in s:
            print('source copy %s: anchor count %d — left alone' % (src, s.count(old))); continue
        done[f] = s.replace(old, new)
    for f, s in done.items(): open(f, 'w', encoding='utf-8').write(s)
    print('patched APPLEADS: %d edits' % len(E)); return 0

if __name__ == '__main__':
    sys.exit(main())
