#!/usr/bin/env python3
"""patch CLAIMSWITCH (owner 12/24: "Don't have insurance pm guy click I called them don't give him steps he knows what to do"; then "I don't hate the steps … default that off
and if I want to turn on steps for a pm I can but the new guy we hire doesn't need those steps"): the steps on insurance claims show only for a person an Admin turned them on
for (Admin, Team roles, "Show claim steps"; saved by staff-admin.js with the team settings). For everybody else the claim opens on the claim (claimfacts-ui.js). No "I called them"
click in either setting: a call, a text, an appointment or a note counts by itself. The short list empties itself (insfacts-core.js). Needs CLAIMSTEPS, CLAIMWAY, INSEND. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what, k=1):
    global t, n
    if b in t: return
    if t.count(a) != k: sys.exit('CLAIMSWITCH: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
NS = "(window._gcNoSteps && window._gcNoSteps())"

# ── the files ──
once('<script src="claimway-ui.js" defer></script>', '<script src="claimway-ui.js" defer></script><script src="insfacts-core.js" defer></script><script src="claimfacts-ui.js" defer></script>', 'the script tags')

# ── the switch: one per person, off when nobody turned it on; only an Admin saves it, on the server ──
once("function setTeam(patch){ TEAM.v = Object.assign({}, TEAM.v || {}, patch, { at: nowIso() }); lsSet(K_TEAM, TEAM.v); return kvPut(K_TEAM, TEAM.v); }",
"""function setTeam(patch){   /* patch CLAIMSWITCH: on top of what the cloud has now, so that a page left open never puts back an old switch */
  var at = nowIso(); TEAM.v = Object.assign({}, TEAM.v || {}, patch, { at: at }); lsSet(K_TEAM, TEAM.v);
  return kvGet(K_TEAM).then(function(v){ return v; }, function(){ return null; }).then(function(v){ if (v && typeof v === 'object' && !Array.isArray(v)) TEAM.v = Object.assign({}, v, patch, { at: at }); lsSet(K_TEAM, TEAM.v); return kvPut(K_TEAM, TEAM.v); });
}
/* patch CLAIMSWITCH: "Show claim steps", one per person (by the sign-in, so it stays when the role changes). Off for everybody nobody turned it on for */
function claimStepsFor(e){ var l = teamSettings().claimSteps; e = low(e); return !!e && !!l && typeof l === 'object' && l[e] === true; }
W._gcNoSteps = function(){ var e = ''; try { e = W.__GC_AUTH__ && W.__GC_AUTH__.email ? W.__GC_AUTH__.email() : ''; } catch (x) {} return !claimStepsFor(e); };
function setClaimSteps(e, on){
  var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
  return f('/.netlify/functions/staff-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claim-steps', email: low(e), on: !!on }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || !j.ok) return { ok: false, error: s(j.error) || 'That did not save. Try again.' }; TEAM.v = Object.assign({}, TEAM.v || {}, { claimSteps: j.claimSteps || {} }); lsSet(K_TEAM, TEAM.v); return { ok: true }; }); }, function(){ return { ok: false, error: 'No answer. Try again.' }; });
}""", 'the team settings')
once("""<th>APM assists</th><th></th></tr></thead><tbody>'""", """<th>APM assists</th><th>Insurance claims</th><th></th></tr></thead><tbody>'""", 'the head of the people table')
once("""peopleOpts(pms(), namesOf(u.assistsPm)[0] || '', '— none —') + '</select>' : '') + '</td>'""", """peopleOpts(pms(), namesOf(u.assistsPm)[0] || '', '— none —') + '</select>' : '') + '</td>'
          + '<td>' + (s(u.email) ? '<label style="display:inline-flex;gap:8px;align-items:center;min-height:44px;cursor:pointer;white-space:nowrap"><input type="checkbox" data-pmg-steps="' + esc(low(u.email)) + '" aria-label="Show claim steps for ' + esc(u.name) + '"' + (claimStepsFor(u.email) ? ' checked' : '') + ' style="width:20px;height:20px"> Show claim steps</label>' : '<span style="color:#64748b">No sign-in e-mail</span>') + '</td>'   /* patch CLAIMSWITCH */""", 'a row of the people table')
once("""shows up in every PM / APM / Super pick-list, the routing and "View as" with no other step.</div>'
    + '<table style="width:100%;border-collapse:collapse">""", """shows up in every PM / APM / Super pick-list, the routing and "View as" with no other step.</div>'
    + '<div data-pmg-stepsay="1" style="color:#1f2937;margin-bottom:6px"><b>Show claim steps.</b> Next step and step list on insurance claims. Off for everybody until you tick it here.<style>@media(max-width:640px){[data-pmg-stepsay]+table,[data-pmg-stepsay]+table tbody{display:block}[data-pmg-stepsay]+table thead{display:none}[data-pmg-stepsay]+table tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:2px 12px;align-items:center;padding:10px 0}[data-pmg-stepsay]+table td{display:block;padding:0;min-width:0}[data-pmg-stepsay]+table td:first-child{font-weight:700}[data-pmg-stepsay]+table td:nth-child(6){order:1;grid-column:1/3}[data-pmg-stepsay]+table td:nth-child(7){order:1}[data-pmg-stepsay]+table td:nth-child(4){order:2;grid-column:1/-1}[data-pmg-stepsay]+table td:nth-child(5){order:3;grid-column:1/-1}[data-pmg-stepsay]+table td:empty{display:none}}</style></div>'   /* patch CLAIMSWITCH */
    + '<table style="width:100%;border-collapse:collapse">""", 'the line above the people table')
once("""  if (t.getAttribute('data-pmg') === 'apmApprove') setTeam(""", """  if (t.hasAttribute('data-pmg-steps')) {   /* patch CLAIMSWITCH */
    var se = t.getAttribute('data-pmg-steps'), so = !!t.checked, su = findUser(se); if (!isAdminHere()) { t.checked = !so; toast('Only an Admin turns the claim steps on or off.', true); return; }
    t.disabled = true; setClaimSteps(se, so).then(function(r){ t.disabled = false; if (!r.ok) t.checked = !so; toast(r.ok ? (s(su && su.name) || 'This person') + (so ? ' sees the claim steps from the next time the CRM opens.' : ' does not see the claim steps any more.') : r.error, !r.ok); }); return;
  }
  if (t.getAttribute('data-pmg') === 'apmApprove') setTeam(""", 'the tick')

# ── the claim, wide view ──
once("tabs = window._gcIns4.tabs(tabs, c, A);   /* INS4b-tabs */", "tabs = window._gcIns4.tabs(tabs, c, A);   /* INS4b-tabs */\n    if " + NS + " { tabs = tabs.filter(function(t){ return t[0] !== 'checklist'; }); if (A.S.tab === 'checklist') A.S.tab = 'cc'; }   /* patch CLAIMSWITCH */", 'the tabs of a claim')
once("function slaChips(c){ return slas(", "function slaChips(c){ if " + NS + " return ''; /* patch CLAIMSWITCH */ return slas(", 'the clocks on a claim')
once("    var body = P2TABS[A.S.tab] ? function(c){", "    if " + NS + " steps = '';   /* patch CLAIMSWITCH */\n    var body = P2TABS[A.S.tab] ? function(c){", 'the bar of steps')
once("function milestonePanel(c){\n", "function milestonePanel(c){\n  if " + NS + " return '';   /* patch CLAIMSWITCH */\n", 'the milestones')
once("""    '<div class="gcbb-kpi' + (k.lateSlas ? ' bad' : '') + '" data-kpi="late"><span>Late SLAs</span><b>' + k.lateSlas + '</b></div>' +""", "    (" + NS + """ ? '' : '<div class="gcbb-kpi' + (k.lateSlas ? ' bad' : '') + '" data-kpi="late"><span>Late SLAs</span><b>' + k.lateSlas + '</b></div>') /* patch CLAIMSWITCH */ +""", 'the late number')

# ── the claim, easy view (the phone) ──
once("  var tile = function(k, ic, l, sub, cls){ return '<button class=\"gcbb-tile'", "  var plain = !!" + NS + "; if (plain) { auto = af ? '<div class=\"gcbb-info gcbb-autofill\"><b>Filled from the estimate</b> (' + esc(af.label) + '): ' + esc(af.fields.join(', ')) + '.</div>' : ''; }   /* patch CLAIMSWITCH */\n  var tile = function(k, ic, l, sub, cls){ return '<button class=\"gcbb-tile'", 'the easy page')
once("tile('photos', '📷', 'Photos', ps.missing.length ?", "tile('photos', '📷', 'Photos', plain ? (function(){ var n0 = jobPhotosOf(c).length + arr(c.photosReq).filter(function(x){ return x && !x.deleted; }).length; return n0 ? n0 + (n0 === 1 ? ' photo' : ' photos') : 'none yet'; })() /* patch CLAIMSWITCH */ : ps.missing.length ?", 'the photo tile')
once("'✓ all taken', ps.missing.length ? 'warn' : '')", "'✓ all taken', ps.missing.length && !plain ? 'warn' : '')", 'the colour of the photo tile')
once("tile('drying', '💧', 'Drying', D && D.dueToday ? 'readings due today'", "tile('drying', '💧', 'Drying', D && D.dueToday ? (plain ? 'no reading today' : 'readings due today')", 'the drying tile')
once("  var ps = photoStatus(c, jobPhotosOf(c)), U = window._gcPhotos && typeof window._gcPhotos.open === 'function', nNew = photoNames(c).length;   /* INSREVIEW-P2 */\n", "  var ps = photoStatus(c, jobPhotosOf(c)), U = window._gcPhotos && typeof window._gcPhotos.open === 'function', nNew = photoNames(c).length;   /* INSREVIEW-P2 */\n  if (" + NS + " && !A.S.work)   /* patch CLAIMSWITCH: what the insurance company asks for, nothing in red */\n    return '<div class=\"gcbb-panel\"><h3>Photos the insurance company asks for</h3>' + what('Photos go to the carrier only when you tap ✉ Send.') + (U ? '<button class=\"gcbb-big\" data-a=\"openphotos\">Open GrayCo Photos for this job</button>' : '') + (nNew ? '<button class=\"gcbb-big pri\" data-a=\"photosend\">✉ Send ' + nNew + ' new photo' + (nNew === 1 ? '' : 's') + ' to the carrier</button>' : '') +\n      ps.list.map(function(q){ return '<div class=\"gcbb-preq ' + (q.done ? 'done' : 'later') + '\" data-preq=\"' + q.k + '\"><span class=\"st\">' + (q.done ? '✓' : '·') + '</span><span class=\"t\"><b>' + esc(q.l) + '</b><small>' + (q.done ? q.n + ' photo(s)' : 'none yet') + '</small></span><label class=\"gcbb-big sm\">📷 Add<input type=\"file\" accept=\"image/*\" capture=\"environment\" data-a=\"phreq\" data-v=\"' + q.k + '\" hidden></label></div>'; }).join('') + '</div>';\n", 'the photo page')
once("['photos', 'Required photos' /* INS3-req */]", "['photos', " + NS + " ? 'Photos asked for' /* patch CLAIMSWITCH */ : 'Required photos' /* INS3-req */]", 'the photo tab')
once("""  var steps = [['coc', 'Certificate of completion signed', 'papers'],""", "  if " + NS + " return big + checks + (c.depRequestedAt || !(num(m.depOutstanding) > 0) ? '' : '<div class=\"gcbb-panel\"><h3>Depreciation</h3>' + what('The insurance company still holds ' + money(m.depOutstanding) + '. The certificate of completion and the final invoice go with the request.') + '<div class=\"gcbb-bar\"><button class=\"gcbb-big sm\" data-a=\"ep\" data-v=\"papers\">Papers</button></div></div>');   /* patch CLAIMSWITCH */\n  var steps = [['coc', 'Certificate of completion signed', 'papers'],", 'the money page')

# ── nobody confirms a call; a typed note counts ──
once(".replace(' overdue', ' ago') + '.', 'easycontacted', '✓ I called the customer', { overdue: true });", ".replace(' overdue', ' ago') + '.', 'cfappt', 'Set the appointment', { overdue: true });", 'the late first call')
once("'Most programs want a call within 1 hour.', 'easycontacted', '✓ I called the customer',", "'Most programs want a call within 1 hour.', 'cfappt', 'Set the appointment',", 'the first call')
once("send: !!send && !internal }).then(function(){ delete A.S.drafts['note-' + c.id];", "send: !!send && !internal }).then(function(){ if (window._gcClaimFacts) window._gcClaimFacts.reached(c); /* patch CLAIMSWITCH */ delete A.S.drafts['note-' + c.id];", 'the note on a claim')
once("return g.note(c.id, txt, { internal: true }).then(function(){ if (A.S.drafts) delete A.S.drafts[k];", "return g.note(c.id, txt, { internal: true }).then(function(){ if (W._gcClaimFacts) W._gcClaimFacts.reached(c); /* patch CLAIMSWITCH */ if (A.S.drafts) delete A.S.drafts[k];", 'the note in the activity')
once("+ ' (' + role.replace('the ', '') + ')' : role)).then(function(){ I().toastA(", "+ ' (' + role.replace('the ', '') + ')' : role)).then(function(){ if (key === 'home' && W._gcClaimFacts) W._gcClaimFacts.reached(c); /* patch CLAIMSWITCH */ I().toastA(", 'the call on the contacts tab')
once("function after(i){\n", "function after(i){\n  if (W._gcClaimFacts) try { W._gcClaimFacts.sent(i); } catch (e) { warn(e); }   /* patch CLAIMSWITCH: a message to the customer is the first contact */\n", 'a sent message')
once("claimLoad: loadN, unread: unread,", "claimLoad: loadN, claimWaits: function(){ return Object.keys(CN.by).map(function(k){ return CN.by[k]; }); } /* patch CLAIMSWITCH */, unread: unread,", 'who waits')

# ── the Insurance page, the dashboards ──
once("""  var needHtml = '<div class="ins4-sec" data-ins4="needs">""", "  var needHtml = " + NS + """ ? (window._gcClaimFacts ? window._gcClaimFacts.listHtml() : '') /* patch CLAIMSWITCH */ : '<div class="ins4-sec" data-ins4="needs">""", 'the list on the board')
once("""    '<div class="ins4-grid"><div class="ins4-sec" data-ins4="next"><h3>""", "    '<div class=\"ins4-grid\">' + (" + NS + """ ? '' /* patch CLAIMSWITCH */ : '<div class="ins4-sec" data-ins4="next"><h3>""", 'the next box')
once("""✓ Nothing waiting on this claim.</div>') + '</div>' +
      moneyMini(c) + '</div>' + P.docsHtml(c) + '</div>';""", """✓ Nothing waiting on this claim.</div>') + '</div>') +
      moneyMini(c) + '</div>' + (""" + NS + """ ? '' : P.docsHtml(c)) + '</div>';""", 'the end of the next box')
once("(n.length ? '<div class=\"ins4-sec\"><h3>💡 Suggested from where the claim is</h3>'", "(n.length && !" + NS + " /* patch CLAIMSWITCH */ ? '<div class=\"ins4-sec\"><h3>💡 Suggested from where the claim is</h3>'", 'the suggested tasks')
once("No tasks yet — add one above, or turn a suggestion below into a task.", "No tasks yet. Add one above.", 'no tasks')
once("function colsOn(){ var v = lsGet('gc_ins4b_cols', '');", "function plain(){ return !!(W._gcNoSteps && W._gcNoSteps() && W._gcClaimFacts); }   /* patch CLAIMSWITCH: without steps the list says who waits, no next action, no due date, no paper count */\nfunction colsOn(){ var l = colsOn0(); return plain() ? l.filter(function(k){ return k !== 'nextDue' && k !== 'docs'; }) : l; }\nfunction colName(c){ return c[0] === 'next' && plain() ? 'Today' : c[1]; }\nfunction colsOn0(){ var v = lsGet('gc_ins4b_cols', '');", 'the columns')
once("  var L = S4(A), q = low(A.S.q), t0 = today(), ym = t0.slice(0, 7), me = low(myName());\n  var out = rows().filter(function(r){", "  var L = S4(A), q = low(A.S.q), t0 = today(), ym = t0.slice(0, 7), me = low(myName());\n  var F = plain() ? W._gcClaimFacts.text() : null;   /* patch CLAIMSWITCH */\n  var out = rows().map(function(r){ return F ? Object.assign({}, r, { next: r.claim ? F[r.id] || '' : '', nextDue: '', docs: 0, needs: r.claim && F[r.id] ? 1 : 0 }) : r; }).filter(function(r){", 'the rows of the list')
once("COLS.filter(function(c){ return c[3] !== 'money' || M; }).map(function(c){ return '<label><input type=\"checkbox\" data-a=\"ins4bcol\" data-v=\"' + c[0] + '\"' + (colsOn().indexOf(c[0]) >= 0 ? ' checked' : '') + '> ' + esc(c[1]) + '</label>'; })", "COLS.filter(function(c){ return (c[3] !== 'money' || M) && !(plain() && /^(nextDue|docs)$/.test(c[0])) /* patch CLAIMSWITCH */; }).map(function(c){ return '<label><input type=\"checkbox\" data-a=\"ins4bcol\" data-v=\"' + c[0] + '\"' + (colsOn().indexOf(c[0]) >= 0 ? ' checked' : '') + '> ' + esc(colName(c)) + '</label>'; })", 'the column picker')
once("data-a=\"ins4bsort\" data-v=\"' + k + '\">' + esc(c[1]) +", "data-a=\"ins4bsort\" data-v=\"' + k + '\">' + esc(colName(c)) +", 'the head of the list')
once("esc(v[1]) + ' <span>' + counts[v[0]] + '</span></button>'", "esc(v[0] === 'needs' && plain() ? 'Today' : v[1]) /* patch CLAIMSWITCH */ + ' <span>' + counts[v[0]] + '</span></button>'", 'the views')
once("(r.next ? '<div class=\"m\">➜ ' + esc(r.next)", "(r.next ? '<div class=\"m\">' + (plain() ? '' : '➜ ') + esc(r.next)", 'the phone card')
once("' + (BF.late ? ' checked' : '') + '> Overdue only</label></div>';", "' + (BF.late ? ' checked' : '') + '> Overdue only</label></div>'.replace('Overdue only', " + NS + " ? 'Today' : 'Overdue only');   /* patch CLAIMSWITCH */", 'the board filter')
once("    if (BF.late) { var late = [];", "    if (BF.late && " + NS + " && window._gcClaimFacts) return window._gcClaimFacts.why(c).length > 0;   /* patch CLAIMSWITCH */\n    if (BF.late) { var late = [];", 'the board filter works')
once("  return '<div class=\"gcbb-panel\"><h3>✅ Don’t forget' +", "  return (" + NS + " ? '' /* patch CLAIMSWITCH */ : '<div class=\"gcbb-panel\"><h3>✅ Don’t forget' +", 'the list on the activity tab')
once("x.done ? 'done' : x.due ? 'overdue for this stage' : 'next') + '</small></span></label>'; }).join('') +\n    '</div>' +", "x.done ? 'done' : x.due ? 'overdue for this stage' : 'next') + '</small></span></label>'; }).join('') +\n    '</div>') +", 'its end')
once("tile(k.open, 'Open claims') + tile(k2.lateSlas, 'Late SLAs', k2.lateSlas ? 'bad' : '') +", "tile(k.open, 'Open claims') + (" + NS + " ? '' /* patch CLAIMSWITCH */ : tile(k2.lateSlas, 'Late SLAs', k2.lateSlas ? 'bad' : '')) +", 'the home tiles')
once("  var late = open.map(function(c){ return { c: c, l: C.more.late(c) }; })", "  var late = (" + NS + " ? [] : open) /* patch CLAIMSWITCH */.map(function(c){ return { c: c, l: C.more.late(c) }; })", 'the late rows')
once("No adjuster meetings this week and nothing late.</div>'", "No adjuster meetings this week' + (" + NS + " ? '' : ' and nothing late') + '.</div>'", 'nothing late')
once("+ b('⏰', k2.lateSlas + ' late SLAs', '', 'insurance', k2.lateSlas > 0) +", "+ (" + NS + " ? '' /* patch CLAIMSWITCH */ : b('⏰', k2.lateSlas + ' late SLAs', '', 'insurance', k2.lateSlas > 0)) +", 'the phone home')
once("function tpaDates(){\n", "function tpaDates(){\n  if (W._gcNoSteps && W._gcNoSteps()) return [];   /* patch CLAIMSWITCH: these dates are the steps */\n", 'the TPA dates')
once("l: 'TPA dates', show: claimsApi,", "l: 'TPA dates', show: function(){ return claimsApi() && !(W._gcNoSteps && W._gcNoSteps()); } /* patch CLAIMSWITCH */,", 'the TPA button')
once("    h += card('tpa', '📆 TPA dates (' + T.length + ')', tpaHtml(T));", "    if (!(W._gcNoSteps && W._gcNoSteps())) h += card('tpa', '📆 TPA dates (' + T.length + ')', tpaHtml(T));   /* patch CLAIMSWITCH */", 'the TPA card')

# ── a lead: no "Contacted" to press on an insurance lead ──
once("(!contacted(l) && !closed(l) ? '<button type=\"button\" class=\"gcl-mv\" data-gcl-contact=", "(!contacted(l) && !closed(l) && !insLead(l) ? '<button type=\"button\" class=\"gcl-mv\" data-gcl-contact=", 'the lead card')
once("(!contacted(l) && !closed(l) ? '<button type=\"button\" class=\"b\" data-d=\"contacted\">", "(!contacted(l) && !closed(l) && !insLead(l) ? '<button type=\"button\" class=\"b\" data-d=\"contacted\">", 'the open lead', 2)
once("function qnBox(id){", "function insLead(l){ try { return !!(W._gcInsAuto && W._gcInsAuto.isLead(l)); } catch (e) { return false; } }   /* patch CLAIMSWITCH: a call, a text, a note or the appointment says it; nobody presses it */\nfunction qnBox(id){", 'an insurance lead')

# ── 📅 Today's plan: the claim lines are facts; no box to tick, gone when done ──
once("  [OT, AT].forEach(function(n){\n    storeList(n).forEach(function(t){\n      if (!t || !t.id || t.done || t.deleted || t.archived) return;", "  [OT, AT].forEach(function(n){\n    storeList(n).forEach(function(t){\n      if (t && t.kind === 'daily_plan' && W._gcClaimFacts && !t.done) { var its = W._gcClaimFacts.planItems(t); if (arr(t.items).length && !its.length) return; t = Object.assign({}, t, { items: its }); }   /* patch CLAIMSWITCH */\n      if (!t || !t.id || t.done || t.deleted || t.archived) return;", 'the plan on the To-Do')
once("subs: arr(t.items).map(function(x){ return { id: s(x.id), label: s(x.label), done: !!x.done }; })", "subs: arr(t.items).map(function(x){ return { id: s(x.id), label: s(x.label), done: !!x.done, info: x.info === true }; })", 'a line of the plan')
once("+ it.subs.map(function(x){ return '<label class=\"td2-si'", "+ it.subs.map(function(x){ return x.info ? '<div class=\"td2-si\" data-td2-info=\"' + esc(x.id) + '\"><span style=\"flex:1\">' + esc(x.label) + '</span><button type=\"button\" class=\"gcpl-go\" data-gcplan-go=\"' + esc(s(it.rec && it.rec.id) + '|' + x.id) + '\" title=\"Open it in the CRM\">↗ Open</button></div>' /* patch CLAIMSWITCH */ : '<label class=\"td2-si'", 'a line without a box')

once("what('It sets up the checklist, the papers and the photos you need.')", "what('It sets up the papers and the photos for this kind of job.')", 'the words on the kind of job')
once("' % — INSREVIEW-M4) → cost budget '", "' %) → cost budget '", 'a code word on the money page')
once(".ins4b-tbl select{", ".ins4b-tbl td:last-child,.ins4b-tbl th:last-child{position:sticky;right:0;background:#fff}.ins4b-tbl select{", 'the Open button is never cut off')

# ── ⚙ who gets a claims@ claim: the page names the same person as the server (one insurance PM: he does) ──
once("  try { var h = W._gcLeadRoles && W._gcLeadRoles.holder && W._gcLeadRoles.holder('insurance'); if (h && s(h.name)) return { name: s(h.name), from: 'role' }; } catch (e) {}\n",
"  var h = null; try { h = W._gcLeadRoles && W._gcLeadRoles.holder && W._gcLeadRoles.holder('insurance'); } catch (e) {}\n  var one = people().filter(function(u){ var x = s(u.role) + ' ' + s(u.title); return (/^insurance$/i.test(s(u.role)) || (/insur/i.test(x) && /(\\bpm\\b|project\\s*manager)/i.test(x))) && !/\\b(senior|sr\\.?)\\b/i.test(x) && low(u.email) !== low(h && h.email); });\n  if (one.length === 1) return { name: s(one[0].name), from: 'title' };   /* the one insurance PM gets it, as on the server; several: the Senior picks */\n  if (h && s(h.name)) return { name: s(h.name), from: 'role' };\n", 'who gets a new claim')

# ── To-Do: the claim is on his list of today; the lead behind it is not said a second time (admins and the office keep the line) ──
once("  return list().filter(function(z){ var l = z.l; return co || (me && low(l.pmEmail) === me)", "  var said = function(l){ try { return !co && !!(W._gcClaimFacts && W._gcClaimFacts.says(l.id)); } catch (e) { return false; } };   /* patch CLAIMSWITCH */\n  return list().filter(function(z){ var l = z.l; if (said(l)) return false; return co || (me && low(l.pmEmail) === me)", 'the same thing once')

# ── one status: the list and the claim offer the same words and read the same field; a written estimate is not a submitted one ──
once("  { k: 'est', l: 'Estimate submitted', ph: 'Submitted to carrier', days: 3,", "  { k: 'written', l: 'Estimate written', ph: 'Estimate written', days: 3, todo: 'Send the estimate and the photos to the adjuster' },   /* patch CLAIMSWITCH: written is not submitted */\n  { k: 'est', l: 'Estimate submitted', ph: 'Submitted to carrier', days: 3,", 'a stage for a written estimate')
once("var STAGE_COLOR = ['#8C90A6', '#0E7490', '#0284C7', '#2563EB', '#7C3AED', '#E08A00', '#1F9D55', '#15803D', '#B45309', '#B4236B', '#0F766E', '#3A2DB0'];", "var STAGE_COLOR = ['#8C90A6', '#0E7490', '#0284C7', '#0369A1', '#2563EB', '#7C3AED', '#E08A00', '#1F9D55', '#15803D', '#B45309', '#9F1239', '#B4236B', '#0F766E', '#3A2DB0'];", 'its color')
once("  if (ph === 'Estimate written' || ph === 'Submitted to carrier') return 'est';", "  if (ph === 'Estimate written') return 'written';   /* patch CLAIMSWITCH */\n  if (ph === 'Submitted to carrier') return 'est';", 'read from the claim')
once("  if (k && SK[k] && s(c.phase) === 'Estimate written' && (k === 'est' || k === 'review')) return k;\n", '', "the claim's own status is the truth")
once("i >= SK.est.i && (loss === 'fire' || arr(c.contents).length > 0)", "i >= SK.written.i && (loss === 'fire' || arr(c.contents).length > 0)", 'contents are due as before')
once("L.hasEstimate, i >= SK.est.i, 'xact');", "L.hasEstimate, i >= SK.written.i, 'xact');", 'the estimate is due as before')
once('  if (from === k) return Promise.resolve(c);\n  return mutate(id, function(x){\n    x.ins4 = x.ins4 || {}; x.ins4.stage = k;', "  if (from === k) return Promise.resolve(c);\n  var stop = k === 'closed' && W._gcClaimWay && W._gcClaimWay.closeStop ? W._gcClaimWay.closeStop(c) : ''; if (stop) return Promise.reject(new Error(stop));   /* patch CLAIMSWITCH: asked before anything is written down */\n  return mutate(id, function(x){\n    x.ins4 = x.ins4 || {}; x.ins4.stage = k;", 'a refused closing writes nothing')
once('      \'<div class="gcbb-bar">\' + phaseTag(c.phase) + \'<span class="gcbb-tag mut">\' + esc(SCOPES[c.scope]', '      \'<div class="gcbb-bar">\' + phaseTag(c.phase, statusWord(c)) + \'<span class="gcbb-tag mut">\' + esc(SCOPES[c.scope]', 'the word at the top of the claim')
once('  function phaseTag(ph){ var i = phaseIdx(ph); return \'<span class="gcbb-tag" style="background:\' + PHASE_COLOR[i] + \'22;color:\' + PHASE_COLOR[i] + \'">\' + esc(ph) + \'</span>\'; }', '  function statusWord(c){ try { var K = window._gcIns4.core, k = K.stageOf(c); return K.STAGES.filter(function(x){ return x.k === k; })[0].l; } catch (e) { return s(c.phase); } }   /* patch CLAIMSWITCH: one word for the status, in the list and on the claim */\n  function phaseTag(ph, word){ var i = phaseIdx(ph); return \'<span class="gcbb-tag" style="background:\' + PHASE_COLOR[i] + \'22;color:\' + PHASE_COLOR[i] + \'">\' + esc(word || ph) + \'</span>\'; }', 'the word itself')

once("{ k: 'supp', l: 'Supplement sent', ph: 'Supplement',", "{ k: 'supp', l: 'Supplement', ph: 'Supplement',", 'a supplement may still wait to go out')
once("  { k: 'depreq', l: 'Depreciation requested',", "  { k: 'final', l: 'Final invoice', ph: 'Final invoice', days: 5, todo: 'Request the recoverable depreciation' },   /* patch CLAIMSWITCH */\n  { k: 'depreq', l: 'Depreciation requested',", 'a stage for the final invoice')
once("  if (ph === 'Final invoice') return 'depreq';", "  if (ph === 'Final invoice') return s(c.depRequestedAt) ? 'depreq' : 'final';   /* patch CLAIMSWITCH */", 'asked for only when it was')
once('  if (k && SK[k] && SK[k].ph === s(c.phase)) return k;', "  if (k && SK[k] && SK[k].ph === s(c.phase)) return k === 'final' && s(c.depRequestedAt) ? 'depreq' : k;", 'asked for later')
once("hasDoc(c, ['coc']), i >= SK.depreq.i, 'papers');", "hasDoc(c, ['coc']), i >= SK.final.i, 'papers');", 'the completion paper is due as before')
once("hasDoc(c, ['invoice']) || i >= SK.depreq.i && !!phaseAt(c, 'Final invoice'), i >= SK.depreq.i, 'closeout');", "hasDoc(c, ['invoice']) || i >= SK.final.i && !!phaseAt(c, 'Final invoice'), i >= SK.final.i, 'closeout');", 'the final invoice is due as before')
once("|| (k === 'depreq' && !c.depRequestedAt)) { if (L.recDep > 0", '|| (/^(final|depreq)$/.test(k) && !c.depRequestedAt)) { if (L.recDep > 0', 'ask for the depreciation as before')
once("  est: 'We sent our detailed estimate with photos", '  written: \'Our detailed estimate with photos is written. Next it goes to your insurance company.\',   /* patch CLAIMSWITCH: never "we sent" before it went */\n  final: \'The work is done. We are finishing the last papers for your insurance company.\',\n  est: \'We sent our detailed estimate with photos', 'the update to the customer says what is true')
once("' stands: ' + HO_TEXT[k] + (carrier", "' stands: ' + (k === 'supp' && !liveSupps(c).some(function(x){ return s(x.sentAt); }) ? 'We found items that were missed and are putting them together for your insurance company.' : HO_TEXT[k]) + (carrier", 'a supplement that did not go out')

# ── the list on a computer: every column whole at 1280 and wider; names and the last column wrap ──
once(".ins4b-tbl td[data-c=\"tpa\"]{max-width:130px}.ins4b-tbl td[data-c=\"next\"]{white-space:normal;min-width:150px;max-width:260px}", ".ins4b-tbl td[data-c=\"tpa\"]{max-width:130px}.ins4b-tbl td[data-c=\"next\"]{white-space:normal;min-width:120px;max-width:260px}@media(max-width:1700px){.ins4b-tbl td,.ins4b-tbl .ins4b-sort{padding-left:5px;padding-right:5px}.ins4b-tbl td[data-c=\"customer\"],.ins4b-tbl td[data-c=\"claimNo\"],.ins4b-tbl td[data-c=\"tpa\"],.ins4b-tbl td[data-c=\"adjuster\"]{white-space:normal;overflow-wrap:anywhere}.ins4b-tbl td[data-c=\"customer\"]{min-width:130px}.ins4b-tbl td[data-c=\"claimNo\"],.ins4b-tbl td[data-c=\"tpa\"],.ins4b-tbl td[data-c=\"adjuster\"]{min-width:76px}.ins4b-tbl .ins4b-sub{max-width:180px;white-space:normal}.ins4b-tbl select{max-width:104px;padding-left:4px;padding-right:2px;text-overflow:ellipsis}.ins4b-tbl select[data-a=\"ins4stage\"]{max-width:none;font-size:12.5px}}", 'the last column has room')

# ── the phone's title bar over the claims list: the name of the tab, not the first line of the page ──
once("(te ? txt(te).slice(0, 48) : ''), function(){ closeLayer(L); });", "((L.querySelector('.gcbb-hd:not(.in) .gcbb-brand b') ? (/mitig/i.test(txt(L.querySelector('.gcbb-hd:not(.in) .gcbb-brand b'))) ? 'Mitigation' : 'Insurance') : '') /* patch CLAIMSWITCH */ || (te ? txt(te).slice(0, 48) : '')), function(){ closeLayer(L); });", 'the title on the phone')
if n:
    open(P, 'w', encoding='utf-8', newline='').write(t); print('CLAIMSWITCH patched (%d)' % n)
else: print('CLAIMSWITCH already patched')
