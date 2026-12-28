#!/usr/bin/env python3
"""patch_ESTROW.py [dir] - the bid's status works itself out, and our estimate is on the bid's own row (owner 12/28).
Puts tools/estrow_core.js + tools/estrow_ui.js word for word into index.html right after patch LA, and points LA's card, the Leads list, the lead's page,
the To-Do and the bid reports at the one shared function window._gcBidStatus. The way back from the builder is in patch EST3's bar. Safe to run twice."""
import os, sys
R = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
H = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8').read()
if '<script id="gc-patch-estrow">' in t: print('index.html: already patched'); sys.exit(0)
rd = lambda f: open(os.path.join(H, f), encoding='utf-8').read()
core, ui = rd('estrow_core.js'), rd('estrow_ui.js')
assert '</script' not in (core + ui).lower()
E = []
def r(a, b): E.append((a, b))

# --- the status, and what a person picks
r("!/submit|won|lost/i.test(s(l.bidStatus) + ' ' + s(l.stage)) && !(W._gcLeadReopen", "!/submit|won|lost/i.test(s(l.bidStatus) + ' ' + s(l.stage)) && statusOf(l) !== 'Submitted' /* patch ESTROW */ && !(W._gcLeadReopen")
r("""  if (/^lost$/i.test(s(l.stage)) || /^(lost|dead|declined)$/i.test(s(l.status))) return 'Lost';
  return STATUSES.indexOf(s(l.bidStatus)) >= 0 ? s(l.bidStatus) : 'Reviewing';
}""", """  if (/^lost$/i.test(s(l.stage)) || /^(lost|dead|declined)$/i.test(s(l.status))) return 'Lost';
  if (W._gcBidStatus) return W._gcBidStatus(l).status;   /* patch ESTROW: worked out from the estimate; what a person picked stays */
  return STATUSES.indexOf(s(l.bidStatus)) >= 0 ? s(l.bidStatus) : 'Reviewing';
}""")
r("(more.bidStatus == null || s(l.bidStatus) === s(more.bidStatus));\n    if (same && !more.__reopen) return null;", "(more.bidStatus == null || s(l.bidStatus) === s(more.bidStatus)) && more.bidStatusAt == null /* patch ESTROW: a pick is kept even when the word is the same */;\n    if (same && !more.__reopen) return null;")
r("'estimateStartedAt', 'lowBidLog' /* patch LOWBID */].forEach(", "'estimateStartedAt', 'lowBidLog' /* patch LOWBID */, 'bidStatusAt', 'bidStatusBy', 'bidStatusSeen', 'bidStatusFor' /* patch ESTROW */].forEach(")
r("  var at = nowIso(), more = { bidStatus: st };\n", "  var at = nowIso(), more = Object.assign({ bidStatus: st }, W._gcEstRow ? W._gcEstRow.pick(id, st) : {});   /* patch ESTROW: who picked it, and what was known then */\n")
r("""if (st === 'Submitted') more.submittedAt = (findLead(id) || {}).submittedAt || at;""", """if (st === 'Submitted') { var _er = W._gcBidStatus ? W._gcBidStatus(id) : {}; more.submittedAt = (findLead(id) || {}).submittedAt || (_er.status === 'Submitted' && _er.at) || at; }   /* patch ESTROW: the day it was sent */""")
r("""class="gc-la-amt" value="' + esc(l.bidAmount || l.estVal || '') + '">""", """class="gc-la-amt" value="' + esc(l.bidAmount || (W._gcEstRow && W._gcEstRow.amount(l)) || l.estVal || '') + '">""")
r("var more = { bidStatus: 'Submitted', submittedAt: nowIso() }; if (v)", "var more = Object.assign({ bidStatus: 'Submitted', submittedAt: nowIso() }, W._gcEstRow ? W._gcEstRow.pick(id, 'Submitted') : {}); if (v)")

# --- counting: one project once, the amount of the estimate that went out
r("l.bidAmount != null && l.bidAmount !== '' ? l.bidAmount : l.estVal || '').replace(/[^0-9.]/g, '')); return isFinite(v) ? v : 0; }", "l.bidAmount != null && l.bidAmount !== '' ? l.bidAmount : (W._gcEstRow && W._gcEstRow.amount(l)) || l.estVal || '').replace(/[^0-9.]/g, '')); return isFinite(v) ? v : 0; }   /* patch ESTROW */")
r("""  list.forEach(function(l){
    var r = receivedMs(l), st = statusOf(l);
    if (isFinite(r)) { var p = partsIn(r);""", """  if (W._gcEstRow) list = W._gcEstRow.groups(list).map(function(g){ return g.all.filter(function(x){ return s(x.submittedAt) || s(x.bidAmount); })[0] || g.lead; });   /* patch ESTROW: one project, counted once */
  list.forEach(function(l){
    var r = receivedMs(l), st = statusOf(l);
    if (isFinite(r)) { var p = partsIn(r);""")
r("    var sub = Date.parse(l.submittedAt || '');\n", "    var sub = Date.parse(l.submittedAt || (st === 'Submitted' && W._gcBidStatus && W._gcBidStatus(l).at) || '');\n")
r("""function dashHtml(person){
  var all = bidsOf(person), open = all.filter(function(l){ var st = statusOf(l); return st !== 'Won' && st !== 'Lost' && st !== 'No bid' && !closed(l) && !expiredBid(l); });   /* patch HOT2: open bids only */
""", """/* patch ESTROW: worked out once, again only when a lead, an estimate or the minute changed */
var DC = {}, DCK = null;
function dashOnce(k, f){ var c = [W._gcEstRow ? W._gcEstRow.sig() : '', Math.floor(Date.now() / 60000), LEADS, isAdmin(), myName(), users().length, estimator().name]; if (!DCK || c.some(function(x, i){ return x !== DCK[i]; })) { DCK = c; DC = {}; } return DC.hasOwnProperty(k) ? DC[k] : (DC[k] = f()); }
function openRows(name){
  return dashOnce('open:' + name, function(){
    var open = bidsOf(name).filter(function(l){ var st = statusOf(l); return st !== 'Won' && st !== 'Lost' && st !== 'No bid' && !closed(l) && !expiredBid(l); });   /* patch HOT2: open bids only */
    return W._gcEstRow ? W._gcEstRow.groups(open).map(function(g){ return g.lead; }) : open;   /* the same project from two places: one row */
  });
}
function dashHtml(person){ return dashOnce('html:' + person, function(){ return dashHtml0(person); }); }
function dashHtml0(person){
  var all = bidsOf(person), open = openRows(person).slice(), ER = W._gcEstRow;
""")
r("""    var c = chipOf(l), st = statusOf(l), plans = arr(l.plansLinks)[0] || arr(l.docs).filter(function(d){ return d && d.ref; })[0];
""", """    var c = chipOf(l), st = statusOf(l);
""")
r("""><td><b>' + esc(l.name || 'Untitled') + '</b><div class="sub">""", """><td><a href="#" class="gc-er-nm" data-er="lead" title="Open this lead"><b>' + esc(l.name || 'Untitled') + '</b></a><div class="sub">""")
r("l.source, l.leadKind || l.type].filter(Boolean).join(' · ')) + '</div></td>'\n      + '<td><button type=\"button\" class=\"gc-la-due", "l.source, l.leadKind || l.type].filter(Boolean).join(' · ')) + '</div>' + (ER ? ER.alsoHtml(l, person) : '') + '</td>'\n      + '<td><button type=\"button\" class=\"gc-la-due")
r("""(x === st ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></td>'
""", """(x === st ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>' + (ER ? ER.whyHtml(l) : '') + '</td>'
""")
r("""      + '<td class="acts"><button type="button" data-la="open">Open lead</button><button type="button" data-la="plans"' + (plans ? '' : ' disabled title="No plans on this lead yet"') + '>Plans</button><button type="button" data-la="est">Estimate</button>' + (st === 'Submitted' ? '' : '<button type="button" data-la="sub" class="pri">Submitted</button>') + '</td></tr>';
""", """      + '<td class="gc-er-td">' + (ER ? ER.estHtml(l, person) : '') + '</td></tr>';
""")
r("<th>Bid</th><th>Due</th><th>Due to</th><th>Status</th><th></th></tr></thead><tbody>' + open.map(row)", "<th>Bid</th><th>Due</th><th>Due to</th><th>Status</th><th>Our estimate</th></tr></thead><tbody>' + open.map(row)")
r("bids: bidsOf(u.name).filter(function(l){ return !closed(l); }).length };", "bids: openRows(u.name).length };   /* patch ESTROW: the same rows his own card shows */")
r("esc(n) + ' ' + bidsOf(n).filter(function(l){ return !closed(l); }).length + ' open bids'; })", "esc(n) + ' ' + openRows(n).length + ' open bids'; })")

# --- the card
r("""  var cur = document.getElementById('gc-la-dash'), person = dashShown();
""", """  var cur = document.getElementById('gc-la-dash'), person = dashShown(), ER = W._gcEstRow, was = cur; if (ER) ER.tick(view(), false);   /* patch ESTROW */
""")
r("""  ensureCss();
  var team = isAdmin() && !""", """  ensureCss(); if (ER) ER.css();
  var team = isAdmin() && !""")
r("cur.innerHTML = html; cur.setAttribute('data-sig', html); cur.setAttribute('data-person', person); }\n}", "cur.innerHTML = html; cur.setAttribute('data-sig', html); cur.setAttribute('data-person', person); }\n  if (ER && cur !== was) ER.tick(view(), true);   /* patch ESTROW: back from the estimate, at the same row */\n}")
r("if (tr) setStatus(tr.getAttribute('data-id'), t.value); }", "if (tr) { var _v = t.value; try { t.blur(); } catch (x) {} /* patch ESTROW: picked, the card may show it */ setStatus(tr.getAttribute('data-id'), _v); } }")
r("""function openLead(id){
  try { if (W._setView) W._setView('leads'); } catch (e) {}
""", """function openLead(id){
  if (typeof W._gcOpenLead === 'function') { try { W._gcOpenLead(id); return; } catch (e) { warn(e); } }   /* patch ESTROW: the lead itself, not only its line in the list */
  try { if (W._setView) W._setView('leads'); } catch (e) {}
""")
a = "function startEstimate(id){\n"; b = "document.addEventListener('click', function(e){\n  var b = e.target && e.target.closest && e.target.closest('#gc-la-dash [data-la], #gc-la-set [data-la]'); if (!b) return;"
assert t.count(a) == 1 and t.count(b) == 1
r(t[t.index(a):t.index(b)], "")   # opened an empty builder that knew nothing of the bid; the row's own Start estimate takes its place
r("  if (a === 'open') openLead(id); else if (a === 'plans') openPlans(id); else if (a === 'est') startEstimate(id); else if (a === 'sub') markSubmitted(id, b);\n", "  if (a === 'open') openLead(id); else if (a === 'plans') openPlans(id); else if (a === 'sub') markSubmitted(id, b);\n")
r("  formOk: formOk, estimator: estimator, editEstimator: editEstimator, setStatus: setStatus,", "  h: { mountDash: mountDash, setLeads: setLeads, markSubmitted: markSubmitted, openLead: openLead, openPlans: openPlans, isAdmin: isAdmin, role: myRole, assigneeOf: assigneeOf, person: dashPerson, who: function(){ return myName() || myEmail() || 'GrayCo'; } },   /* patch ESTROW */\n  formOk: formOk, estimator: estimator, editEstimator: editEstimator, setStatus: setStatus,")
# --- looks: calm, nothing cut, no navy
r("#gc-la-dash button.pri{background:#241968;color:#fff;border-color:#241968}#gc-la-dash button:disabled", "#gc-la-dash button:disabled")
r("border:1px solid #e2e8f0;border-left:3px solid #241968;border-radius:8px;font:12px/1.4 inherit;font-family:inherit;color:#1b1640}'\n    + '#gc-la-dash .hd{", "border:1px solid #e2e8f0;border-radius:8px;font:12px/1.4 inherit;font-family:inherit;color:#1f2937}#gc-la-dash .gc-er-nm{color:inherit;text-decoration:none}#gc-la-dash .gc-er-nm:hover{text-decoration:underline}#gc-la-dash .gc-la-due{white-space:normal;text-align:left;border-radius:8px}'\n    + '#gc-la-dash .hd{")
r("#gc-la-dash th:nth-child(4){width:120px}#gc-la-dash th:nth-child(5){width:306px}'", "#gc-la-dash th:nth-child(4){width:138px}#gc-la-dash th:nth-child(5){width:292px}'")
r("#gc-la-dash td.acts{display:table-cell;white-space:nowrap}'\n    + '#gc-la-dash td.acts button,#gc-la-dash .gc-la-due{", "'\n    + '#gc-la-dash .gc-la-due{")
r("@media (min-width:641px) and (max-width:1199px){#gc-la-dash th:nth-child(5){width:176px}#gc-la-dash td.acts{white-space:normal}#gc-la-dash td.acts button{margin:0 4px 4px 0}}", "@media (min-width:641px) and (max-width:1199px){#gc-la-dash th:nth-child(5){width:190px}}")
r(".gc-la-pop .hd{display:flex;justify-content:space-between;align-items:center;font-weight:800;color:#241968}", ".gc-la-pop .hd{display:flex;justify-content:space-between;align-items:center;font-weight:800;color:#1f2937}")
r(".gc-la-pop .ft button.pri{background:#241968;color:#fff;border-color:#241968}'", ".gc-la-pop .ft button.pri{background:#166534;color:#fff;border-color:#166534}'")

# --- back from the builder (patch EST3's bar)
r("function toList(){ flush(); setMode('list'); }", "function toList(){ flush(); if (W._gcEstRow && W._gcEstRow.back()) return; /* patch ESTROW: opened from a bid's row */ setMode('list'); }")
r("  var back = b.querySelector('button'); if (back && back.textContent !== '← All estimates') { back.textContent = '← All estimates'; back.setAttribute('aria-label', 'Back to all estimates'); }", "  var back = b.querySelector('button'), erb = (W._gcEstRow && W._gcEstRow.backLabel()) || '← All estimates'; /* patch ESTROW */ if (back && back.textContent !== erb) { back.textContent = erb; back.setAttribute('aria-label', erb.replace('← ', 'Back to ').replace('Back to Back to', 'Back to').replace('Back to All', 'Back to all')); }")

# --- the same words in Leads, on the lead, in the To-Do and in the bid reports
r("(W._gcLeadAsg ? W._gcLeadAsg.postNote(l, r.stage) : '') /* patch LEADASSIGN */ + '</td>'", "(W._gcLeadAsg ? W._gcLeadAsg.postNote(l, r.stage) : '') /* patch LEADASSIGN */ + (W._gcEstRow ? W._gcEstRow.chip(l, r.stage) : '') /* patch ESTROW */ + '</td>'")
r("""    + reopenBar(l)   /* patch REOPENLEAD */
    + '<div class="row"><span class="kv"><span>Stage:""", """    + (W._gcEstRow ? W._gcEstRow.chip(l) : '')   /* patch ESTROW */
    + reopenBar(l)   /* patch REOPENLEAD */
    + '<div class="row"><span class="kv"><span>Stage:""")
r("""    + reopenBar(l)   /* patch REOPENLEAD */
    + '<div class="row"><select data-d="stage\"""", """    + (W._gcEstRow ? W._gcEstRow.chip(l) : '')   /* patch ESTROW */
    + reopenBar(l)   /* patch REOPENLEAD */
    + '<div class="row"><select data-d="stage\"""")
r("due >= addDays(t0, -1) && !/^submitted$/i.test(s(l.bidStatus))) {", "due >= addDays(t0, -1) && !/^submitted$/i.test(W._gcBidStatus ? W._gcBidStatus(l).status : s(l.bidStatus)) /* patch ESTROW */) {")
r("if (/^submitted$/i.test(b) || s(l.submittedAt)) return 'Submitted'; return b || ''; }", "if (/^submitted$/i.test(b) || s(l.submittedAt)) return 'Submitted'; var er = W._gcBidStatus ? W._gcBidStatus(l).status : ''; if (er === 'Submitted' || er === 'Estimating') return er; /* patch ESTROW */ return b || ''; }")
r("if (b === 'submitted' || s(l && l.submittedAt)) return 'Submitted'; return ''; }", "if (b === 'submitted' || s(l && l.submittedAt) || (l && W._gcBidStatus && W._gcBidStatus(l).status === 'Submitted') /* patch ESTROW */) return 'Submitted'; return ''; }")
r("function sentL(l){ return stageOf(l) === 'Estimate Sent' || /submit/i.test(s(l.bidStatus)); }", "function sentL(l){ return stageOf(l) === 'Estimate Sent' || /submit/i.test(s(l.bidStatus)) || !!(W._gcBidStatus && W._gcBidStatus(l).status === 'Submitted'); }   /* patch ESTROW */")

# --- Leads: an EMPTY estimate row (opening something used to save one) does not move a lead to Estimating by itself either
r("  var hit = ctx.list.filter(function(e){ return esActive(e, ctx.dead) && (eids[s(e.id)]", "  var hit = ctx.list.filter(function(e){ return esActive(e, ctx.dead) && (!W._gcEstRowCore || W._gcEstRowCore.lines(e) > 0 || W._gcEstRowCore.total(e) > 0) /* patch ESTROW: not an empty row */ && (eids[s(e.id)]")
# --- two leads merged into one: our own estimate files come along (bid-merge.js has the second one word for word)
r("['files', 'plansLinks', 'contacts', 'estimates', 'stageHistory', 'coAssignees'].forEach(", "['files', 'ourEst' /* patch ESTROW */, 'plansLinks', 'contacts', 'estimates', 'stageHistory', 'coAssignees'].forEach(")
r("['docs', 'files', 'plansLinks', 'emails', 'contacts', 'coAssignees', 'stageHistory', 'matchNotes'].forEach(", "['docs', 'files', 'ourEst', 'plansLinks', 'emails', 'contacts', 'coAssignees', 'stageHistory', 'matchNotes'].forEach(")

# --- the block, right after LA
r('<script id="gc-patch-ap3">', '<script id="gc-patch-estrow">\n' + core + ui + '</script>\n<script id="gc-patch-ap3">')
bad = [(t.count(x), x[:90]) for x, y in E if t.count(x) != 1]
if bad:
    for b_ in bad: print('NOT FOUND ONCE', b_)
    sys.exit(1)
if '--check' in sys.argv: print(len(E), 'places found'); sys.exit(0)
for x, y in E:
    assert t.count(x) == 1, x[:90]
    t = t.replace(x, y)
open(P + '.tmp', 'w', encoding='utf-8').write(t); os.replace(P + '.tmp', P); print('index.html: patched,', len(E), 'places')
