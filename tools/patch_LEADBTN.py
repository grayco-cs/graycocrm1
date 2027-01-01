#!/usr/bin/env python3
"""patch LEADBTN (owner 12/28: "On leads those buttons are huge send to pm That's one small button that opens to the list pull down who to send to …
yes closed leads at risk button too but keep notifications number for that pull down"): small buttons that open a list, on every place a lead is
shown. The buttons and lists are tools/leadbtn_ui.js (window._gcLeadBtn), a new block at the end; the Google box is tools/lsasend_ui.js (copied in
again word for word); the answers and "no project yet" are in leadflow.js. Idempotent."""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read(); t0 = t
rd = lambda f: open(os.path.join(H, f), encoding='utf-8').read().rstrip('\n')
R = [
 # the Leads page: rows, cards, the old list
 ("return (asg ? '<button type=\"button\" class=\"gclu-who\" data-gcl-asg=", "return (asg && W._gcLeadBtn ? W._gcLeadBtn.cell(l, r.who, inner, r.who ? '' : hc) /* LEADBTN */ : asg ? '<button type=\"button\" class=\"gclu-who\" data-gcl-asg="),
 ("(W._gcLeadFlow && W._gcLeadFlow.rowAns ? W._gcLeadFlow.rowAns(l) : '') /* patch GOODBAD */", "(W._gcLeadBtn ? W._gcLeadBtn.rowLine(l) /* LEADBTN */ : W._gcLeadFlow && W._gcLeadFlow.rowAns ? W._gcLeadFlow.rowAns(l) : '') /* patch GOODBAD */"),
 ("    + (canAssignAll() ? '<button type=\"button\" class=\"gcl-mv gcl-asg\" data-gcl-asg=\"' + esc(l.id) + '\" title=\"Assign this lead", "    + (canAssignAll() && W._gcLeadBtn ? W._gcLeadBtn.send(l, { asg: 1, un: 1 }) + ' ' /* LEADBTN */ : canAssignAll() ? '<button type=\"button\" class=\"gcl-mv gcl-asg\" data-gcl-asg=\"' + esc(l.id) + '\" title=\"Assign this lead"),
 ("(canAssignAll() ? ' <button type=\"button\" class=\"gcl-mv gcl-asg\" data-gcl-asg=\"' + esc(l.id) + '\">👤 '", "(canAssignAll() && W._gcLeadBtn ? ' ' + W._gcLeadBtn.send(l, { asg: 1, un: 1 }) /* LEADBTN */ : canAssignAll() ? ' <button type=\"button\" class=\"gcl-mv gcl-asg\" data-gcl-asg=\"' + esc(l.id) + '\">👤 '"),
 # who can get it: one list for the pull-down and for "Assign selected"
 ("function openPicker(ids, anchorEl){\n  closePicker(); ids = arr(ids).filter(Boolean); if (!ids.length || !canAssignAll()) return;\n", "function pickPeople(ids){   /* patch LEADBTN: the same people, for the pull-down */\n"),
 ("if (_h) { ppl.forEach(function(x){ if (String(x.n).toLowerCase() === String(_h.name).toLowerCase()) x.sug = _h; }); ppl.sort(function(a, b){ return (b.sug ? 1 : 0) - (a.sug ? 1 : 0); }); } } catch (e) {}\n",
  "if (_h) { ppl.forEach(function(x){ if (String(x.n).toLowerCase() === String(_h.name).toLowerCase()) x.sug = _h; }); ppl.sort(function(a, b){ return (b.sug ? 1 : 0) - (a.sug ? 1 : 0); }); } } catch (e) {}\n  return ppl;\n}\nfunction openPicker(ids, anchorEl){\n  closePicker(); ids = arr(ids).filter(Boolean); if (!ids.length || !canAssignAll()) return;\n  if (ids.length === 1 && W._gcLeadBtn) return W._gcLeadBtn.openSend(ids[0], anchorEl, { plain: !(anchorEl && anchorEl.closest && anchorEl.closest('[data-lb]')) });   /* LEADBTN */\n  var ppl = pickPeople(ids);\n"),
 ("  picker: openPicker, canAssign: canAssignAll,", "  picker: openPicker, pickPeople: pickPeople, canAssign: canAssignAll,"),
 # 📌 Follow up with … : folded, at the bottom of the same list
 ("function addToPicker(){\n  if (!PEND || Date.now() - PEND.at > 3000) return;\n", "/* patch LEADBTN: one closed line at the bottom of the pull-down */\nfunction into(id){\n  var p = D.getElementById('gcl-asgpick'), l = leadById(id); if (!p || !p.classList.contains('lb-m') || p.querySelector('.gcn-sec') || !l || !leadWho(l) || !canNudge()) return; css(); var h = secHtml('lead', id); if (!h) return;\n  var d = D.createElement('details'); d.className = 'lb-f'; d.innerHTML = '<summary>📌 Follow up with ' + esc(first(leadWho(l))) + '</summary>' + h; p.appendChild(d);\n  wireSec(d.querySelector('.gcn-sec'), function(){ W._gcLeadBtn.close(); paint(); }); W._gcLeadBtn.fit();\n}\nfunction addToPicker(){\n  if (!PEND || Date.now() - PEND.at > 3000) return;\n  if (D.querySelector('#gcl-asgpick.lb-m')) { into(PEND.id); PEND = null; return; }\n"),
 ("W._gcNudge = { canNudge: canNudge,", "W._gcNudge = { into: into, canNudge: canNudge,"),
 # the lead page: 📤 Send to PM and the trail
 ("    + (canSend() ? '<button type=\"button\" data-spm-open=", "    + (W._gcLeadBtn ? (isLsa(l) && W._gcLsaSend && W._gcLsaSend.pageSend(l) ? '' : W._gcLeadBtn.send(l)) /* LEADBTN: a Google lead has it in the box on top */ : canSend() ? '<button type=\"button\" data-spm-open="),
 ("at: at, note: s(note).slice(0, 300), sms: j.sms };\n", "at: at, note: s(note).slice(0, 300), sms: j.sms }; if (opt && opt.undo) x.sentToPm.undo = true;   /* LEADBTN */\n"),
 ("if (l1 && W._gcLsaSend && W._gcLsaSend.sendable(l1)) { W._gcLsaSend.menu(rid, t); return; }", "if (l1 && W._gcLsaSend && (W._gcLeadBtn || W._gcLsaSend.sendable(l1))) { W._gcLsaSend.menu(rid, t); return; }"),
 # the Google lead: the box on top, one line of small buttons
 ("      var b = r.querySelector('.gc-nl-b'); if (!b || b.getAttribute('data-lsa')) return;\n", "      var b = r.querySelector('.gc-nl-b'); if (!b || b.getAttribute('data-lsa')) return;\n      var LB = W._gcLeadBtn, one = function(h){ return LB ? LB.group('nl:' + s(l.id), 'How did it go?', h) : h; };   /* patch LEADBTN */\n"),
 ("      b.innerHTML = '<button type=\"button\" data-lsa-b=\"good\" class=\"g\">👍 Good lead</button>", "      b.innerHTML = one('<button type=\"button\" data-lsa-b=\"good\" class=\"g\">👍 Good lead</button>"),
 ("color:#92400e\">📵 No answer</button>';   /* LSANA */", "color:#92400e\">📵 No answer</button>');   /* LSANA */"),
 ("s((l.vetBad || {}).at)].join('|'); if (have && have.getAttribute('data-sig') === sig) return;", "s((l.vetBad || {}).at), F && F.sigA ? F.sigA(l) : ''].join('|'); if (have && have.getAttribute('data-sig') === sig) return;"),
 ("    var LS = W._gcLsaSend || null, myG = ", "    var LB = W._gcLeadBtn, F = W._gcLeadFlow, LS = W._gcLsaSend || null, myG = "),
]
for a, b in R:
    if b in t: continue
    assert t.count(a) == 1, ('LEADBTN anchor', t.count(a), a[:110]); t = t.replace(a, b)
def cut(a, end, new, mark):
    global t
    if mark in t: return
    assert t.count(a) == 1, ('LEADBTN cut', t.count(a), a[:110]); i = t.index(a); j = t.index(end, i); t = t[:i] + new + t[j:]
cut("    b.innerHTML = (LS ? LS.pageTop(l) : '') + '<div style=\"flex:1 1 100%\"><b>📍 Google lead</b>", "    d.insertBefore(b, d.firstChild); if (ty)", r"""    /* patch LEADBTN: one line of small buttons: Hear the call · Send to PM ▾ · How did it go? ▾ · More ▾ */
    var na = F && F.naBtn && F.open(l) && F.mayAnswer(l) ? F.naBtn(l.id) : '';
    var how = open1 ? '<button type="button" data-lsa-b="good">👍 Good lead</button><button type="button" data-lsa-b="bad">👎 Bad lead</button>' + na : '';
    var late = !how && !bad && (myG || admin() || (W._gcIsOfficeFull && W._gcIsOfficeFull())) && !/^(won|lost)/i.test(s(l.stage || l.status)), vb = !!(W._gcLeadVet && W._gcLeadVet.bad(l));   /* LSABADLATE; LEADVET */
    var tip = own ? '' : 'Your Google list: find this one by the time. If Google Ads opens instead: Goals → Conversions → Leads.';
    b.innerHTML = (LS ? LS.pageTop(l) : '') + '<div style="flex:1 1 100%"><b>📍 Google lead</b> <span style="color:#475569;font-size:13px">' + (bad && l.lsaDisputedAt ? 'Marked bad and closed.' : bad ? (vb ? 'No reply to our text. Google wants the real reason, and no reply is not one: hear the call first.' : 'Marked bad. Dispute it in Google within about 30 days to get the charge back.') : l.lsaCheck === 'good' ? '✅ Good lead' : LS ? 'Hear the call, then mark it.' : 'Listen in Google, then mark it.') + '</span></div>'
      + (LS ? LS.hearBtn(l.id, l, { cls: 'lb-b' }) + LS.pageSend(l) : '') + (how ? LB ? LB.group('how:' + s(l.id), 'How did it go?', how) : how : late ? '<button type="button" class="lb-b" data-lsa-b="bad">👎 Bad lead</button>' : '')
      + (bad ? '<a class="lb-b" href="' + esc(lsaLinkOf(l)) + '" target="_blank" rel="noopener">' + (vb ? 'Open in Google LSA' : '⚖️ Dispute in Google LSA') + ' ↗</a>' : '')
      + (LS ? (function(){ var m = LS.moreIn(l, { link: !bad, tip: tip }); return m ? LS.more(s(l.id), m) : ''; })() + LS.heard(l.id) + LS.pagePhone(l) : '');
""", "/* patch LEADBTN: one line of small buttons")
# the PM's answers: the box on top already saves them as his (LSABADLATE), so nothing changes there
R2 = [
 # 📞 Google calls
 ("|)$/.test(s(x.check)), G = W._gcLsaSend, one = !!(o.noRec && G && l && G.sendable(l));", "|)$/.test(s(x.check)), G = W._gcLsaSend, LB = W._gcLeadBtn, one = !!(o.noRec && G && l);"),
 ("arr(i.recs).length && !(i.google && i.google.url) ? G.hearBtn(x.id, l) : '')", "arr(i.recs).length && !(i.google && i.google.url) ? G.hearBtn(x.id, l, { cls: 'lb-b' }) : '')"),
 ("W._gcLsaCalls = { load: function(){ return load(true); },", "W._gcLsaCalls = { pms: function(){ var d = low(selfPmEmail() || defaultPmEmail()); return S.pms.map(function(p){ return { name: p.name, email: p.email, on: !!d && low(p.email) === d }; }); },   /* LEADBTN */ load: function(){ return load(true); },"),
 # 🚨 Leads at risk
 ("function place(id, parent, before, L, kind){\n  var box = D.getElementById(id);\n  if (!parent || !L.length || !admin()) { if (box) box.remove(); return; }\n  var h = cardHtml(L, kind);\n", "function place(id, parent, before, L, kind){\n  var box = D.getElementById(id), LB = W._gcLeadBtn, op = !LB || LB.on('risk');   /* patch LEADBTN: closed = one small button with the number (on the Leads page it stands in #gc-lb-strip) */\n  if (!parent || !L.length || !admin() || (kind === 'leads' && !op)) { if (box) box.remove(); return; }\n  var h = LB && kind === 'field' ? LB.riskBtn(L.length) + (op ? '<div style=\"' + BOX + ';margin:8px 0 0\">' + cardHtml(L, kind) + '</div>' : '') : cardHtml(L, kind);\n"),
 ("box.setAttribute('data-gc-keep', '1'); box.style.cssText = BOX; }\n  if (box.__h !== h)", "box.setAttribute('data-gc-keep', '1'); box.style.cssText = LB && kind === 'field' ? 'margin:0 0 10px' : BOX; }\n  if (box.__h !== h)"),
 ("    var lwBefore = top ? top.nextSibling : null, lwHave = D.getElementById('gc-lw-card');", "    if (W._gcLeadBtn) { W._gcLeadBtn.strip(); if (top && D.getElementById('gc-lb-strip')) top = D.getElementById('gc-lb-strip'); }   /* LEADBTN: right under its button */\n    var lwBefore = top ? top.nextSibling : null, lwHave = D.getElementById('gc-lw-card');"),
 ("W._gcLeadWatch = { core: C, list: list,", "W._gcLeadWatch = { riskN: function(){ return admin() ? list().length : -1; }, core: C, list: list,"),
]
for a, b in R2:
    if b in t: continue
    assert t.count(a) == 1, ('LEADBTN anchor2', t.count(a), a[:110]); t = t.replace(a, b)
cut("    + (open && !one && (S.admin || S.assign) ? '<select data-lc-pm=", "    + (s(x.check) === 'bad' && !x.disputed ? '<a href=\"' + esc(/^https", r"""    + (open && !one && (S.admin || S.assign) ? LB ? LB.send(null, { id: x.id, calls: 1 }) : '' : '')   /* patch LEADBTN: the list of PMs opens from one small button; LEADWATCH (owner 11/19): the owners and the office role assign */
    + (open && !one && !mmOnly() ? '<button type="button" class="lb-b" data-lc-bad="' + esc(x.id) + '">👎 Bad</button>' : '')
""", "/* patch LEADBTN: the list of PMs opens")
R3 = [
 # notes, "rated in Google" and "Open the lead": behind More
 ("    + (needsIntake(x) ? '<button type=\"button\" data-lc-in=", "    + (needsIntake(x) && !LB ? '<button type=\"button\" data-lc-in="),
 ("    + rateHtml(x) /* patch LSAMM-B3 */ + where + (G && !o.noRec ? G.heard(x.id) : '')", "    + (LB ? (mmOnly() || s(x.rated) ? rateHtml(x) : '') + (l ? '' : where) + (function(){ var m = (needsIntake(x) ? '<button type=\"button\" data-lc-in=\"' + esc(x.id) + '\">📝 Notes (optional)</button>' : '') + (mmOnly() || s(x.rated) ? '' : rateHtml(x)) + (l ? where : ''); return m ? LB.group('lc:' + s(x.id) + (o.noRec ? ':p' : ''), 'More', m) : ''; })() /* LEADBTN */ : rateHtml(x) /* patch LSAMM-B3 */ + where) + (G && !o.noRec ? G.heard(x.id) : '')"),
 # the lead at risk: Send to PM ▾ and More ▾
 ("function cardHtml(L, kind){\n  var more = L.length > 8", "/* patch LEADBTN: Send to PM ▾ and one More ▾ (Open, ✓ Contacted, ✕ Clear, Hear the call, 📌 Follow up); \"Followed up … ago\" stays readable */\nfunction smallActs(l, r){\n  var LB = W._gcLeadBtn, G = W._gcLsaSend, ng = ''; try { ng = W._gcNudgePM ? String(W._gcNudgePM.rowBtn(l, r) || '') : ''; } catch (e) {} if (/data-ng-assign/.test(ng)) ng = '';\n  var done = /data-ng-done/.test(ng), lsa = !!(G && G.isLsa(l));\n  return (lsa ? G.said(l) : '') + LB.send(l, { un: 1 }) + (done ? ng : '') + LB.group('risk:' + s(l.id), 'More', '<button type=\"button\" data-lw-open=\"' + esc(l.id) + '\">Open</button>' + actsHtml(l) + (lsa ? G.hearBtn(l.id, l, { cls: 'lb-b' }) : '') + (done ? '' : ng)) + (lsa ? G.heard(l.id) : '');\n}\nfunction cardHtml(L, kind){\n  var more = L.length > 8"),
 ("    + '<button type=\"button\" data-lw-open=\"' + esc(l.id) + '\" style=\"min-height:36px;padding:0 12px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#241968;font:700 13px Inter,Arial,sans-serif;cursor:pointer\">Open</button>' + (function(){ try { if (W._gcLsaSend && W._gcLsaSend.strip(l))", "    + (W._gcLeadBtn ? smallActs(l, r) + '</div>' : '<button type=\"button\" data-lw-open=\"' + esc(l.id) + '\" style=\"min-height:36px;padding:0 12px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#241968;font:700 13px Inter,Arial,sans-serif;cursor:pointer\">Open</button>' + (function(){ try { if (W._gcLsaSend && W._gcLsaSend.strip(l))"),
]
for a, b in R3:
    if b in t: continue
    assert t.count(a) == 1, ('LEADBTN anchor3', t.count(a), a[:110]); t = t.replace(a, b)
if 'function smallActs' in t and "/* patch LSASENDNOPH */ + '</div>');" not in t:
    a = "/* patch LSASENDNOPH */ + '</div>';\n}\n/* patch LEADBTN: Send to PM"; assert t.count(a) == 1, 'risk end'; t = t.replace(a, a.replace("'</div>';", "'</div>');"))
def block(sid, f):
    global t
    n = '<script id="' + sid + '">\n'; new = n + rd(f) + '\n</script>'; a = t.find(n)
    if a >= 0: b = t.index('</script>', a) + 9; t = t[:a] + new + t[b:]
    else: k = t.rindex('</script>') + 9; t = t[:k] + '\n' + new + t[k:]
block('gc-patch-lsasendnoph', 'lsasend_ui.js'); block('gc-patch-leadbtn', 'leadbtn_ui.js')
if t == t0: print('LEADBTN: already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8', newline='').write(t); print('LEADBTN: patched')
