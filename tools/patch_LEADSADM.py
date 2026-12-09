#!/usr/bin/env python3
# LEADSADM (owner 12/9: "All leads go through admin and they assign them from the lead text or CRM." — admin = Owner 1 / Owner 2 by role)
#   · the CRM page carries netlify/functions/_lib/leadsadm.js word for word (window._gcLeadsAdm; test_LEADSADM checks it);
#   · the Leads screen's routing pass (LEADHOLD plan) never assigns and never releases a suggestion — the one exception (owner 12/9):
#     a commercial lead / bid the LEAD ESTIMATOR would get is his at 5 PM unless an Owner assigned it first (never a PM, never "spread");
#   · ＋ New lead (commercial) no longer gives it to the Senior Estimator at once (the same 5 PM lead-estimator hold);
#   · Leads list / cards / lead page: "Unassigned — Assign ▾" for the Owners and the office, the suggestion pre-highlighted (⭐) in the
#     Assign picker and on the lead page (✅ Assign to <them>), never applied by itself;
#   · an Owner's text reply "K7Q2 2" to an ESTIMATOR choice lands on the CRM lead's estimator (gc_lsa_decisions field);
#   · (owner 12/9: "Estimator can assign a pm but when they do it goes to admin for approval") an estimator's PM pick on a job (✏️ Edit
#     Project) is kept as pmPending → the Owners' ✅ Approvals card "Estimator wants <PM> as PM on <job>" (patch PORTFORM's card:
#     ✅ Approve / 👤 Pick another / ✕ Deny with an optional reason — the estimator is told in the CRM); the office sets a PM directly.
# No popups (inline only). Idempotent: run it again → "already patched".
#   python3 tools/patch_LEADSADM.py [index.html]
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
LIB = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'leadsadm.js')
MARK = '__GC_PATCH_LEADSADM__'

src = open(P, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)
lib = open(LIB, encoding='utf-8').read().rstrip('\n')
assert '</script' not in lib.lower()

def rep(a, b):
    global src
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:90])
    src = src.replace(a, b)

# 1. LEADHOLD plan: never assign, never release (except the lead-estimator commercial hold: the old 5 PM release)
rep("if (!l || C.assignee(l)) return null;\n  if (C.isHeld(l)) {",
    "if (!l || C.assignee(l)) return null;\n  if (W._gcLeadsAdm) { var _la = W._gcLeadsAdm.plan(l, r, C, fresh(l)); if (_la !== undefined) return _la; }   /* LEADSADM (owner 12/9): only a suggestion — an Owner assigns */\n  if (C.isHeld(l)) {")
# the Owners' "waiting" list: no "assigns at" for a suggestion
rep("' — assigns at <b>' + esc(label(l)) + '</b></div>'",
    "(W._gcLeadsAdmWhen ? W._gcLeadsAdmWhen(l) : ' — assigns at <b>' + esc(label(l)) + '</b>') + '</div>'")
rep("Each goes to its suggested person at the time shown unless you approve it now or pick someone else.",
    "Nothing is assigned by itself: assign each one, or approve its suggestion (a commercial bid goes to the lead estimator at 5 PM unless you assign it first).")
# 2. ＋ New lead (commercial): the lead estimator only at 5 PM, unless an Owner assigns it first
rep("var est = estimator(); if (est.name || est.email) { z.estimator = est.name || est.email; z.estimatorEmail = est.email; z.assignedBy = 'Auto · Senior Estimator'; z.assignedAt = at; } }",
    "var est = estimator(); if ((est.name || est.email) && !(z.hold && z.hold.state)) { try { if (W._gcLeadsAdm && W._gcLeadHoldCore) z.hold = W._gcLeadsAdm.estHold({ field: 'estimator', name: est.name || est.email, email: est.email, label: 'Senior Estimator', k: 'bid' }, Date.now(), 'commercial bid → the lead estimator (theirs at 5 PM unless an Owner assigns it first)', W._gcLeadHoldCore.holdUntil(Date.now())); } catch (e) {} } }   /* LEADSADM (owner 12/9): not assigned at once */")
# 3. Leads list / cards: "Unassigned — Assign ▾"
rep("hc ? hc : '<span class=\"gclu-un\">Unassigned</span>'",
    "(W._gcLeadsAdmUn ? W._gcLeadsAdmUn(asg) : '<span class=\"gclu-un\">Unassigned</span>') + (hc ? '<div>' + hc + '</div>' : '')")
rep("(assignee(l) ? 'Change estimator' : 'Assign estimator') : (assignee(l) ? 'Reassign' : 'Assign to PM')",
    "(assignee(l) ? 'Change estimator' : 'Unassigned — Assign ▾') : (assignee(l) ? 'Reassign' : 'Unassigned — Assign ▾')")
rep(">⏳ PM: ' + esc(l.pmPending.name) + ' — waiting for Owner approval</div>'",
    ">⏳ PM pending approval: ' + esc(l.pmPending.name) + '</div>'")
# the Assign picker: the suggestion first, highlighted, never applied
rep(".sort(function(a, b){ return (a.ld.leads + a.ld.jobs) - (b.ld.leads + b.ld.jobs) || (a.n < b.n ? -1 : 1); });",
    ".sort(function(a, b){ return (a.ld.leads + a.ld.jobs) - (b.ld.leads + b.ld.jobs) || (a.n < b.n ? -1 : 1); });\n"
    "  try { var _l1 = ids.length === 1 ? leads().filter(function(x){ return x && x.id === ids[0]; })[0] : null, _h = _l1 && !assignee(_l1) && _l1.hold && _l1.hold.state === 'held' ? _l1.hold : null;   /* LEADSADM: the suggestion pre-highlighted */\n"
    "    if (_h) { ppl.forEach(function(x){ if (String(x.n).toLowerCase() === String(_h.name).toLowerCase()) x.sug = _h; }); ppl.sort(function(a, b){ return (b.sug ? 1 : 0) - (a.sug ? 1 : 0); }); } } catch (e) {}")
rep("background:#fff;padding:10px 12px;text-align:left;cursor:pointer;font:14px Arial;min-height:40px\"><b>' + esc(x.n) + '</b>",
    "background:' + (x.sug ? '#fef3c7' : '#fff') + ';padding:10px 12px;text-align:left;cursor:pointer;font:14px Arial;min-height:40px\"' + (x.sug ? ' data-asg-sug=\"1\"' : '') + '><b>' + esc(x.n) + (x.sug ? ' ⭐ suggested' : '') + '</b>")
# 4. the text reply to an ESTIMATOR choice (gc_lsa_decisions field) → the CRM lead's estimator
rep("var patch = d.sent ? { pm: s(d.pm)",
    "var patch = d.sent ? (d.field === 'estimator' ? { estimator: s(d.pm), estimatorEmail: s(d.pmEmail), assignedBy: s(d.by) + ' (text)', assignedAt: s(d.at), assignConfirmed: true, lsaDecidedAt: s(d.at), hold: l.hold ? Object.assign({}, l.hold, { state: 'approved', name: s(d.pm), email: s(d.pmEmail), doneAt: s(d.at), doneBy: s(d.by) + ' (text)' }) : l.hold } : { pm: s(d.pm)")
rep(": l.hold }   /* LSASEND */", ": l.hold })   /* LSASEND · LEADSADM: an estimator choice */")
# 5. an estimator's PM pick → the Owners approve (PORTFORM's card); the office sets it directly; ✕ Deny with an optional reason
rep("var out = [], own = isAdmin();",
    "var out = [], own = isAdmin() || (function(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } })();   /* LEADSADM: the office sets a PM directly */")
rep("function declinePm(kind, id){", "function declinePm(kind, id, why){ why = s(why).slice(0, 300);")
rep("var f = function(y){ delete y.pmPending; y.pmDeclined = { name: pd.name, by: by, at: nowIso(), pickedBy: pd.by }; act(y, 'PM pick declined: ' + pd.name + ' (by ' + by + ')'); };",
    "var f = function(y){ delete y.pmPending; y.pmDeclined = { name: pd.name, by: by, at: nowIso(), pickedBy: pd.by, why: why }; act(y, 'PM pick declined: ' + pd.name + ' (by ' + by + ')' + (why ? ' — ' + why : '')); };")
rep("body: by + ' declined ' + pd.name + ' as PM for ' + (what || 'the job') + '. Pick another on its 📢 bid portal form.'",
    "body: 'An Owner declined ' + pd.name + ' as PM for ' + (what || 'the job') + (why ? ' — ' + why : '') + '. Pick another on its 📢 bid portal form.'")
rep("title: who + ' ' + s(pd.by || '') + ' picked ' + s(pd.name) + ' as PM for ' + it.name, pid:",
    "title: who + ' wants ' + s(pd.name) + ' as PM on ' + it.name, by: s(pd.by), pickedBy: s(pd.by), pid:")
rep("var _to = /^(?:td:)?to:(.+?)(?:#\\d+)?$/.exec(s(r.key));",
    "var _pp = /^(?:td:)?pmpick:([LP]):(.+?)(?:#\\d+)?$/.exec(s(r.key)); if (_pp && W._gcPortForm && W._gcPortForm.decline) { delete DENYBOX[r.key]; delete DREASON[r.key]; Promise.resolve(W._gcPortForm.decline(_pp[1], _pp[2], why)).then(function(){ DENYC.at = 0; fresh(); paintSoon(); }); return; }   /* LEADSADM: ✕ Deny on an estimator's PM pick (reason optional; the estimator is told in the CRM) */\n"
    "  var _to = /^(?:td:)?to:(.+?)(?:#\\d+)?$/.exec(s(r.key));")
rep("function denyTo(r){\n", "function denyTo(r){\n  if (/^(?:td:)?pmpick:/.test(s(r.key))) return s(r.by) || 'the estimator';   /* LEADSADM: the estimator, never the PM */\n")
# ✏️ Edit Project: an estimator's PM pick waits for an Owner
rep("if (!PT.canSetPm(m.u, j, out.pm)) { out.pm = j.pm; S.msg = '🔒 Only Admin / Owner / Office can change the PM — the PM was not changed.'; S.msgFor = s(j.id); }",
    "if (s(out.pm) && /estimat/i.test(s(m.u && m.u.role) + ' ' + s(m.u && m.u.profile) + ' ' + s(m.u && m.u.title))) { var _pu = PT.userNamed(users(), out.pm); out.pmPending = { name: s(out.pm), email: low(_pu && _pu.email), by: s(m.name), byEmail: low(m.u && m.u.email), byRole: 'Estimator', at: nowIso() }; delete out.pmDeclined; out.pm = j.pm; S.msg = '⏳ PM pending approval: ' + out.pmPending.name + ' — sent to the Owners. The PM is set (and told) when an Owner approves.'; S.msgFor = s(j.id); try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} }   /* LEADSADM (owner 12/9) */\n"
    "    else if (!PT.canSetPm(m.u, j, out.pm)) { out.pm = j.pm; S.msg = '🔒 Only Admin / Owner / Office can change the PM — the PM was not changed.'; S.msgFor = s(j.id); }")

# PORTFORM's "delete pmPending" never reached the saved list (the lead merge keeps a value the newer copy lacks — "blanks never win"), so an
# approved / declined pick came back on the next load: clear it as a person's edit (blank + its _fe record, patch CLEARSTICK)
rep("\n/* a PM picked by someone who is not an Owner: kept apart (pmPending)",
    "\n"
    "function clrPend(y){ if (!y || !('pmPending' in y)) return; y.pmPending = ''; y._fe = Object.assign({}, y._fe || {}); y._fe.pmPending = { v: '', at: nowIso(), by: s((me() || {}).name) || 'Owner' }; }   /* LEADSADM: the cleared pick stays cleared */\n/* a PM picked by someone who is not an Owner: kept apart (pmPending)")
rep("var set = function(x){ if (chE) x.estimator = est; if (chP) { x.pm = pm; delete x.pmPending; } };",
    "var set = function(x){ if (chE) x.estimator = est; if (chP) { x.pm = pm; clrPend(x); } };")
rep("if (chP) { y.pm = pm; if (pu && pu.email) y.pmEmail = low(pu.email); delete y.pmPending;",
    "if (chP) { y.pm = pm; if (pu && pu.email) y.pmEmail = low(pu.email); clrPend(y);")
rep("var f = function(y){ delete y.pmPending; act(y, (pd && low(pd.name) !",
    "var f = function(y){ clrPend(y); act(y, (pd && low(pd.name) !")
rep("var f = function(y){ delete y.pmPending; y.pmDeclined = { name: pd.name, by: by, at: nowIso(), pickedBy: pd.by, why: why };",
    "var f = function(y){ clrPend(y); y.pmDeclined = { name: pd.name, by: by, at: nowIso(), pickedBy: pd.by, why: why };")

UI = r"""
(function(){
'use strict';
var W = window;
if (W.__GC_LEADSADM_UI__) return; W.__GC_LEADSADM_UI__ = true;
var LA = W._gcLeadsAdm, C = W._gcLeadHoldCore;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var CLOSED = /^(won|lost|dead|deleted|converted|declined|not\s*bidding|no\s*bid|archived|cancell?ed|closed|dismissed|merged)$/i;
function closed(l){ return !l || l.deleted || l._deleted || l.converted || l.pid || l.jobId || [l.stage, l.status, l.inboxState].some(function(v){ return CLOSED.test(s(v)); }); }
function canAsg(){
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return /admin|owner/i.test(s(W._gcVAS.role())); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; }
}
function held(l){ return !!(l && C && C.isHeld && C.isHeld(l)); }
/* " — goes to them at 5:00 PM today unless an Owner assigns it first" (the lead-estimator commercial hold) / " — not assigned: an Owner assigns it" */
function when(l){ var h = l && l.hold; if (LA && LA.autoOk(h)) return ' — goes to them at <b>' + esc(C.whenLabel(h.until, Date.now())) + '</b> unless an Owner assigns it first'; return ' — <b>not assigned</b>: an Owner (or the office) assigns it'; }
W._gcLeadsAdmWhen = when;
W._gcLeadsAdmUn = function(asg){ return '<span class="gclu-un" data-lsadm-un="1" style="font-weight:800;color:#b45309">Unassigned' + (asg ? ' — Assign ▾' : '') + '</span>'; };
function install(){
  var H = W._gcLeadHold; if (!H || H.__lsadm) return !!H; H.__lsadm = true;
  var chip0 = H.chip, appr0 = H.approvals;
  H.chip = function(l){
    if (held(l)) { var h = l.hold; return '<span class="gcl-chip warn" data-lsadm-sug="1" title="' + esc('Suggested, not applied' + (h.why ? ' — ' + h.why : '') + (LA && LA.autoOk(h) ? ' (theirs at ' + C.whenLabel(h.until, Date.now()) + ' unless an Owner assigns it first)' : '')) + '">⭐ Suggested: ' + esc(h.name) + (h.label ? ' (' + esc(h.label) + ')' : '') + '</span>'; }
    return chip0 ? chip0(l) : '';
  };
  H.drawer = function(l){
    if (!l) return '';
    var pend = l.pmPending && s(l.pmPending.name) ? '<div class="note" data-lsadm-pmpend="1" style="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:#fef3c7;color:#78350f;border:1px solid #fcd34d">⏳ <b>PM pending approval: ' + esc(l.pmPending.name) + '</b> — picked by the Estimator; the PM is set and told when an Owner approves (✅ Approvals).</div>' : '';   /* the pick waits for an Owner — shown on a won / converted lead too */
    if (closed(l)) return pend;
    var out = '', asg = canAsg();
    if (!C.assignee(l)) {
      var h = held(l) ? l.hold : null;
      out += '<div class="note" data-gclh-box data-lsadm-box="1" style="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:#fff7ed;color:#7c2d12;border:1px solid #fed7aa">👤 <b>Unassigned</b>'
        + (h ? ' — ⭐ Suggested: <b>' + esc(h.name) + '</b>' + (h.label ? ' (' + esc(h.label) + ')' : '') + (h.why ? ' · ' + esc(h.why) : '') + when(l) + '.' : ' — an Owner (or the office) assigns it.')
        + (asg ? (h ? ' <button type="button" class="gcl-mv" data-gclh-approve="' + esc(l.id) + '" style="margin-left:6px">✅ Assign to ' + esc(h.name) + '</button>' : '') + '<br><span style="font-size:12px"><b>Assign ▾</b> — or pick someone below.</span>' : '')
        + '</div>';
    }
    out += pend;
    return out;
  };
  H.approvals = function(){ var it = appr0 ? appr0() : []; return (it || []).map(function(x){ return x && x.id === 'td:leadhold' ? Object.assign({}, x, { sub: 'Nothing is assigned by itself — assign each one or approve its suggestion' }) : x; }); };
  return true;
}
if (!install()) { var n = 0, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout; (function t(){ if (!install() && n++ < 60) ST.call(W, t, 500); })(); }
try { console.log('[GC] LEADSADM: every new lead goes through the Owners (assign from the lead text or the CRM) — _gcLeadsAdm'); } catch (e) {}
})();
"""

ANCHOR = "try { console.log('[GC] Hold-then-assign for new leads + PM own leads (patch LEADHOLD): _gcLeadHold.state()'); } catch (e) {}\n})();\n</script>"
rep(ANCHOR, ANCHOR + '\n<script id="gc-patch-leadsadm">\n/* ' + MARK + ' — tools/patch_LEADSADM.py; the rules: netlify/functions/_lib/leadsadm.js (copied word for word) */\n'
    + '/* ── leadsadm.js (begin) ── */\n' + lib + '\n/* ── leadsadm.js (end) ── */\n' + UI + '</script>')
open(P, 'w', encoding='utf-8').write(src)
print('patched')
