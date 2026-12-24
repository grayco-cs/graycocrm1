#!/usr/bin/env python3
"""patch INSEND (owner 12/24: "make sure we do supplements don't forget them remind us when an adjuster hasn't answered the supplements after 14 days"): a claim is not closed while a
supplement has no answer or nobody looked for one; a supplement without an answer is a matter after 14 days (server: _lib/suppfu.js); the comparison says what the adjuster left out; the old
follow-up series is for the depreciation only. The page parts are in claimway-ui.js / xactcmp-ui.js. Needs patch CLAIMWAY. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('INSEND: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
def line(path, start, what):
    """one line of a server file, word for word, in the page"""
    global t, n
    f = open(os.path.join(R, path), encoding='utf-8').read(); i = f.index(start); b = f[i:f.index('\n', i)]
    if b in t: return
    if t.count(start) != 1: sys.exit('INSEND: %s found %d times' % (what, t.count(start)))
    j = t.index(start); t = t[:j] + b + t[t.index('\n', j):]; n += 1
once("  if (before === phase) return Promise.resolve(claim(id));\n  return mutate(id, function(c){ c.phase = phase;", "  if (before === phase) return Promise.resolve(claim(id));\n  var stop = phase === 'Closed' && window._gcClaimWay && window._gcClaimWay.closeStop ? window._gcClaimWay.closeStop(claim(id)) : ''; if (stop) return Promise.reject(new Error(stop));   /* patch INSEND */\n  return mutate(id, function(c){ c.phase = phase;", 'the last step')
once("if (id) movePhase(id, col.getAttribute('data-col')); });", "if (id) movePhase(id, col.getAttribute('data-col')).catch(fail); });", 'a card dropped on a step')
once("return movePhase(t.getAttribute('data-id') || (c && c.id), v).then(function(){ toast('Moved to ' + v); });", "return movePhase(t.getAttribute('data-id') || (c && c.id), v).then(function(){ toast('Moved to ' + v); }).catch(fail);", 'the move button')
once("case 'step': return c && movePhase(c.id, v).then(function(){ toast('Moved to ' + v); });", "case 'step': return c && movePhase(c.id, v).then(function(){ toast('Moved to ' + v); }).catch(fail);", 'the step button')
once("return hd + '<div class=\"gcbb-main gcbb-cmp\">' + err + pick + summary + suppPanel(A, c, R)", "return hd + '<div class=\"gcbb-main gcbb-cmp\">' + err + pick + summary + (window._gcXactCmpUI && window._gcXactCmpUI.draftHtml ? window._gcXactCmpUI.draftHtml(c, R) : '') /* patch INSEND */ + suppPanel(A, c, R)", 'the comparison')
once("if (approved != null) y.approved = r2(approved); logOn(x, '➕',", "if (approved != null) y.approved = r2(approved); if (x.closeout && x.closeout.supp && x.closeout.supp.suppId === sid && /^(approved|partial|denied)$/.test(st)) x.closeout.supp = Object.assign({}, x.closeout.supp, { state: st === 'denied' ? 'denied' : 'approved', approved: st === 'denied' ? null : r2(approved != null ? approved : y.total), decidedAt: nowIso(), decidedBy: myName() }); /* patch INSEND: one answer, both places */ logOn(x, '➕',", 'the answer on a supplement')
once("P2PANELS.upload = function(A, c){\n  return '<div class", "P2PANELS.upload = function(A, c){\n  return (window._gcClaimWay && window._gcClaimWay.threeLines ? window._gcClaimWay.threeLines(c) : '') /* patch INSEND */ + '<div class", 'the simple page')
once("'.gcbb-cmpb{background:rgba(27,20,82,.12);", "'.gcbb-cmpb{background:rgba(75,85,99,.14);/* patch INSEND */", 'no navy')
once("suppDays: num(o.suppDays) || 7 }; }", "suppDays: num(o.suppDays) || 14 }; }", 'the 14 days on the list')
once("ours = ests.filter(function(e){ return e.side === 'grayco'; }).slice(-1)[0];\n    if (!ours) { var be", "ours = (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) /* patch INSEND */ || ests.filter(function(e){ return e.side === 'grayco'; }).slice(-1)[0];\n    if (!ours) { var be", 'the suggestions compare our final one')
line('netlify/functions/_lib/fa-core.js', '  var nextFollow = function(', 'the next follow-up')
line('netlify/functions/_lib/fa-core.js', '    followSupp: supp.sentAt', 'the 14 days of a supplement')
def lines(path, start, end, what):
    """several lines of a server file, word for word, in the page"""
    global t, n
    f = open(os.path.join(R, path), encoding='utf-8').read(); i = f.index(start); b = f[i:f.index(end, i) + len(end)]
    if b in t: return
    j = t.index("function closeoutState(c, p, opts){"); j = t.index("  var depOpen = !(dep.received", j) if t.find("  var paidAll", j, j + 4000) < 0 else t.index("  var paidAll", j); t = t[:j] + b + t[t.index(end, j) + len(end):]; n += 1
lines('netlify/functions/_lib/fa-core.js', '  var paidAll = ', "'Not requested yet' });", 'one check that pays everything')
line('netlify/functions/_lib/fa-core.js', '  var open = due && ', 'a closed claim has nothing open')
once("var auto = st.due && st.suppDone && !dep.requestedAt &&", "var auto = st.due && st.suppDone && st.depOpen /* patch INSEND */ && !dep.requestedAt &&", 'nothing to ask for')
once("function srcExt(out){   /* AUTO7-td2src", "function insPmHere(){ try { return /^Insurance$/i.test(s(window._gcRP && window._gcRP.role && window._gcRP.role())); } catch (e) { return false; } }   /* patch INSEND */\nfunction srcExt(out){   /* AUTO7-td2src", 'who is here')
once("arr(l).forEach(function(o){ if (o && o.key && o.title) out.push(item(Object.a", "arr(l).forEach(function(o){ if (o && o.key && o.title && !(/^(ins4:|a7:(co|mtg):)/.test(o.key) && insPmHere()) /* patch INSEND: his morning list and the claim's own list have it */) out.push(item(Object.a", 'the to-do list of an Insurance PM')
line('netlify/functions/_lib/automations.js', "  ['adjuster_followups', ", 'the switch')
once("SERIES_AUTO = Object.freeze({ adjuster_followup: 'Adjuster follow-ups (every 7 days):", "SERIES_AUTO = Object.freeze({ adjuster_followup: 'Depreciation follow-ups to the adjuster (every 7 days):", 'the series')
once("then the depreciation packet. Follow-ups go to the adjuster every 7 days until each is marked received / approved / denied.</p>", "then the depreciation packet. A supplement with no answer comes back to the PM every 14 days with the mail ready. The depreciation is followed up every 7 days, the first time after the PM’s OK, until it is received or denied.</p>", 'the words on the Closeout tab')
once("adjuster follow-ups (every 7 days after the packet / the supplement went out) and stuck", "depreciation follow-ups (every 7 days after the packet went out), supplements with no answer after 14 days (a card for the PM, nothing sent by itself) and stuck", 'the words in Admin')
if not n: print('INSEND already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8', newline='').write(t); print('INSEND patched (%d)' % n)
