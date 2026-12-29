#!/usr/bin/env python3
"""MKTASK: Marketing asked its questions in the browser's own pop-up boxes. An outreach e-mail and an ad text lost their line breaks there (that box is one line), and Cancel on
"Paste the link to the post" still marked the post as posted. Every question of the Marketing pages is now the CRM's own sheet: long texts in a big box, Cancel changes nothing.
A second run changes nothing."""
import sys, os
f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(f, encoding='utf-8', newline='').read()
if 'patch MKTASK' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: sys.exit('MKTASK: %d of %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
# yes / no questions: the page's own "are you sure" (same button, pressed again after Yes)
for a in ["if (!W.confirm('Delete this campaign draft?'))", "if (W.confirm('Delete this post draft?'))", "if (!W.confirm('Disconnect? The numbers already pulled stay.'))",
          "if (W.confirm('Delete this link? Printed QR codes will open the website home page.'))", "if (!W.confirm('Draw this month\\'s winner now? It cannot be undone.'))",
          "if (W.confirm('Go back to the original slides?'))", "!W.confirm('Re-plan this week? Its three drafts are replaced.')",
          "if (!W.confirm('Disconnect? Approved posts become Ready-to-post packs until you connect again.'))", "if (!W.confirm('Put the standard call script back? Your edits are replaced.'))"]:
    rep(a, a.replace('W.confirm(', '(W._gcOk || W.confirm)('))
rep("if (!confirm('Delete this idea?'))", "if (!(window._gcOk || window.confirm)('Delete this idea?'))")
# one text each
rep("var t = W.prompt('Edit the ad text ({LINK} = the tracked link):', a.t); if (t == null) return; var ov = Object.assign({ id: 'adlib' }, MK.get('cfg', 'adlib') || {}); if (/^x/.test(i)) { var ex = arr(ov.extra).slice(); ex[+i.slice(1)] = Object.assign({}, ex[+i.slice(1)], { t: t }); ov.extra = ex; } else ov['a' + i] = t; MK.put('cfg', ov); };",
    "askBig('Edit the ad text', '{LINK} = the tracked link', a.t).then(function(t){ if (t == null) return; var ov = Object.assign({ id: 'adlib' }, MK.get('cfg', 'adlib') || {}); if (/^x/.test(i)) { var ex = arr(ov.extra).slice(); ex[+i.slice(1)] = Object.assign({}, ex[+i.slice(1)], { t: t }); ov.extra = ex; } else ov['a' + i] = t; MK.put('cfg', ov); }); };")
rep("ACT['lib-edit'] = function(b){", "/* patch MKTASK: a longer text on the page's own sheet, line breaks kept */\nfunction askBig(title, text, val){ return W._gcSheet({ title: title, text: text, input: { value: val, lines: 9 }, choices: [{ label: 'Save', value: true, primary: true }] }); }\nACT['lib-edit'] = function(b){")
rep("var v = W.prompt('This partner\\'s fee per hired referral ($, empty = the default for their type):', p.fee || ''); if (v == null) return; MK.put('partners', { id: p.id, fee: num(v) || '' }); };",
    "W._gcAskOne('This partner\\'s fee per hired referral ($, empty = the default for their type):', p.fee || '').then(function(v){ if (v == null) return; MK.put('partners', { id: p.id, fee: num(v) || '' }); }); };")
rep("var v = W.prompt('Fee for ' + p.name + ' for ' + (l.name || l.client) + ' ($):', fee || ''); if (v == null || !(num(v) > 0)) return;\n", "W._gcAskOne('Fee for ' + p.name + ' for ' + (l.name || l.client) + ' ($):', fee || '').then(function(v){ if (v == null || !(num(v) > 0)) return;\n")
rep("X.sendForApproval('mkt_payout', 'payouts', id); };", "X.sendForApproval('mkt_payout', 'payouts', id); }); };")
rep("var v = W.prompt('Donation amount confirmed ($):', b.getAttribute('data-t')); if (v == null) return; MK.put('charity', { id: b.getAttribute('data-id'), confirmedAt: X.nowIso(), confirmedBy: X.myName(), confirmedAmount: num(v) }); };",
    "W._gcAskOne('Donation amount confirmed ($):', b.getAttribute('data-t')).then(function(v){ if (v == null) return; MK.put('charity', { id: b.getAttribute('data-id'), confirmedAt: X.nowIso(), confirmedBy: X.myName(), confirmedAmount: num(v) }); }); };")
rep("var y = yrow(b.getAttribute('data-m')), v = W.prompt('The idea for ' + y.t + ':', y.e); if (v == null) return; var ov = Object.assign({ id: 'yearcal' }, MK.get('cfg', 'yearcal') || {}); ov['m' + y.m] = v; MK.put('cfg', ov); };",
    "var y = yrow(b.getAttribute('data-m')); askBig('The idea for ' + y.t, '', y.e).then(function(v){ if (v == null) return; var ov = Object.assign({ id: 'yearcal' }, MK.get('cfg', 'yearcal') || {}); ov['m' + y.m] = v; MK.put('cfg', ov); }); };")
rep("  var body = W.prompt('E-mail #' + n + ' to ' + tg.contact + ' (edit if you like — it goes from ' + X.myEmail() + ' after approval):', fillSeq(q.body, tg)); if (body == null) return;\n",
    "  askBig('E-mail #' + n + ' to ' + (tg.contact || tg.name), 'Edit if you like — it goes from ' + X.myEmail() + ' after approval.', fillSeq(q.body, tg)).then(function(body){ if (body == null) return;\n")
rep("X.sendForApproval('mkt_outreach', 'outreach', id); };", "X.sendForApproval('mkt_outreach', 'outreach', id); }); };")
rep("var url = W.prompt('Paste the link to the ' + plat(n).l + ' post (optional):', '') || '';\n", "W._gcAskOne('Paste the link to the ' + plat(n).l + ' post (optional):', '').then(function(url){ if (url == null) return; p = MK.get('posts', p.id) || p;   /* Cancel: nothing is marked */\n")
rep("toast('Marked as posted on ' + plat(n).l + '.'); draw(); };", "toast('Marked as posted on ' + plat(n).l + '.'); draw(); }); };")
rep("var note = W.prompt('Move marketing approvals to ' + SC.ASTAGES[n - 1].l + '? A note for the log (optional):', ''); if (note == null) { draw(); return; }\n", "W._gcAskOne('Move marketing approvals to ' + SC.ASTAGES[n - 1].l + '? A note for the log (optional):', '').then(function(note){ if (note == null) { draw(); return; }\n")
rep("(logged).' : 'Not changed: ' + ((j && j.error) || 'try again'), !(j && j.ok)); MK.pull(true); loadStatus(true); nST(draw, 700); }); };", "(logged).' : 'Not changed: ' + ((j && j.error) || 'try again'), !(j && j.ok)); MK.pull(true); loadStatus(true); nST(draw, 700); }); }); };")
# two questions one after the other
rep("""  var to = s(W.prompt('Text the link to which number? (e.g. the print shop)', '') || '').replace(/\\D/g, '').replace(/^1(?=\\d{10}$)/, '');
  if (!to) return;""", """  W._gcAskOne('Text the link to which number? (e.g. the print shop)', '').then(function(to){ to = s(to || '').replace(/\\D/g, '').replace(/^1(?=\\d{10}$)/, '');
  if (!to) return;""")
rep("    if (!W.confirm('Text this to ' + to + '?\\n\\n' + msg)) return;\n    W._gcTexts.send(", "    W._gcSure('Text this to ' + to + '?\\n\\n' + msg).then(function(yes){ if (!yes) return;\n    W._gcTexts.send(")
rep("toast('Not sent — the link is copied instead.', true); X.copyText(linkFor(b)); });\n    return;\n  }\n  X.openUrl('sms:' + to + '?&body=' + encodeURIComponent(msg));\n};", "toast('Not sent — the link is copied instead.', true); X.copyText(linkFor(b)); }); });\n    return;\n  }\n  X.openUrl('sms:' + to + '?&body=' + encodeURIComponent(msg)); });\n};")
rep("""var act = b.getAttribute('data-act'), amount = 0;
  if (act === 'budget') { var v = W.prompt('New DAILY budget for “' + c.name + '” in $ (now $' + num(c.budget).toFixed(2) + '):', num(c.budget) ? (num(c.budget) * 1.2).toFixed(2) : ''); if (v == null) return; amount = num(v); if (!(amount > 0 && amount < 5000)) { toast('Type a daily amount in dollars.', true); return; } }
  var why = W.prompt('Why? (shown on the approval)', act""", """var act = b.getAttribute('data-act'), amount = 0;
  (act === 'budget' ? W._gcAskOne('New DAILY budget for “' + c.name + '” in $ (now $' + num(c.budget).toFixed(2) + '):', num(c.budget) ? (num(c.budget) * 1.2).toFixed(2) : '') : Promise.resolve('')).then(function(v){
  if (v == null) return; if (act === 'budget') { amount = num(v); if (!(amount > 0 && amount < 5000)) { toast('Type a daily amount in dollars.', true); return; } }
  W._gcAskOne('Why? (shown on the approval)', act""")
rep("'Bringing jobs — give it more room' : 'Turning it back on'); if (why == null) return;\n", "'Bringing jobs — give it more room' : 'Turning it back on').then(function(why){ if (why == null) return;\n")
rep("  X.sendForApproval('mkt_ad', 'adchanges', id);\n};", "  X.sendForApproval('mkt_ad', 'adchanges', id); }); });\n};")
open(f, 'w', encoding='utf-8', newline='').write(t); print('patched')
