#!/usr/bin/env python3
"""CLAIMMSGS (owner 12/24: "All emails from the adjusters, tpas, customers etc will be in insurance tab so he can see all messages for each job no matter who
messaged. Each job has that button somewhere for messages."): 💬 Messages on every claim, with how many wait for an answer.
  · the list (computer) and its cards (phone), the card on the claims board, the claim page (easy view and all tabs), phone and computer: one button, one box (tools/msgone_block.js);
  · the box itself, tools/msgone_block.js, goes in word for word. Server: comms.js, _lib/claimmsgs.js, _lib/comms.js. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); t0 = t
def ed(old, new):
    global t
    if new in t: return
    if t.count(old) != 1: sys.exit('CLAIMMSGS: found %d times: %s' % (t.count(old), old[:90]))
    t = t.replace(old, new)
BTN = "(window._gcMsgOne && window._gcMsgOne.claimBtn ? window._gcMsgOne.claimBtn(c%s) : '')"
ed("""(c.program && !/^none/i.test(c.program) ? '<span class="gcbb-tag mut">' + esc(c.program) + '</span>' : '') + '</span>' +
      '<label class="r" data-a="noop\"""", """(c.program && !/^none/i.test(c.program) ? '<span class="gcbb-tag mut">' + esc(c.program) + '</span>' : '') + '</span>' +
      '<span class="r">' + """ + BTN % '' + """ + '</span>' +   /* patch CLAIMMSGS */
      '<label class="r" data-a="noop\"""")
ed("""slaChips(c) + '<span class="gcbb-sp" style="flex:1"></span><button class="gcbb-btn sm" data-a="easyon">""", """slaChips(c) + '<span class="gcbb-sp" style="flex:1"></span>' + """ + BTN % '' + """ + '<button class="gcbb-btn sm" data-a="easyon">""")
ed("""data-v="1" aria-label="Bigger text">A+</button><span class="gcbb-sp" style="flex:1"></span><button""", """data-v="1" aria-label="Bigger text">A+</button><span class="gcbb-sp" style="flex:1"></span>' + """ + BTN % ", 'gcbb-big ghost sm'" + """ + '<button""")
ed("""EXT_ACT.easyoff = function(A){""", """EXT_ACT.msgs = function(A, v){ var m = window._gcMsgOne; if (m && m.claimOpen) m.claimOpen(claim(v)); };   /* patch CLAIMMSGS: 💬 every message of this claim */
EXT_ACT.easyoff = function(A){""")
ROW = "(r.claim && window._gcMsgOne && window._gcMsgOne.claimBtn ? %s : '')"   # the List opens first: under the customer's name, where it is never scrolled away
ed("""(r.lead ? ' <span class="ins4-chip warn">📥 Lead</span>' : '');   /* patch CLAIMAUTO */""",
   """(r.lead ? ' <span class="ins4-chip warn">📥 Lead</span>' : '') /* patch CLAIMAUTO */ + """ + ROW % "'<div>' + window._gcMsgOne.claimBtn(r.claim, 'ins4-btn mo-lb') + '</div>'" + """;   /* patch CLAIMMSGS */""")
ed("""data-a="ins4open" data-v="' + esc(r.id) + '">Open</button>' : '<button class="ins4-btn gold""",
   """data-a="ins4open" data-v="' + esc(r.id) + '">Open</button>' + """ + ROW % "window._gcMsgOne.claimBtn(r.claim, 'ins4-btn')" + """ : '<button class="ins4-btn gold""")
ed("""aria-label="Stage of ' + esc(claimTitle(c)) + '">' + opts + '</select></label></div>';""", """aria-label="Stage of ' + esc(claimTitle(c)) + '">' + opts + '</select></label>' + """ + BTN % ", 'ins4-btn mo-lb'" + """ + '</div>';   /* patch CLAIMMSGS */""")
ed("var n = { id: uid('N'), at: nowIso(), by: myName(), text: text, internal: !!opt.internal, sendTo: opt.sendTo || null };\n  return mutate(id, function(c){ c.notes = arr(c.notes).concat([n]); })",
   "var n = { id: s(opt.id) || uid('N'), at: nowIso(), by: myName(), text: text, internal: !!opt.internal, sendTo: opt.sendTo || null };\n  return mutate(id, function(c){ c.notes = arr(c.notes).filter(function(x){ return !(opt.id && x && x.id === n.id); }).concat([n]); })")   # an answer's own number: tried again = the same note, not a second one
ed(""".gcbb-step.done{background:#DCD8F5;color:var(--brand)}.gcbb-step.on{background:var(--brand);color:#fff}',""",
   """.gcbb-step.done{background:#DCF3E4;color:#166534}.gcbb-step.on{background:#166534;color:#fff}',   /* patch CLAIMMSGS: the steps are green, no navy */
'@media (max-width:760px){html:has(.gcbb) #_gcHelpWelcome[data-gc-welcome-folded]{display:none!important}}',   /* the folded "Start here" lay on the logo and the claim number */""")
b = open(os.path.join(here, 'msgone_block.js'), encoding='utf-8', newline='').read().strip(); head = '<script id="gc-patch-msgone">'; i = t.find(head)
if i < 0: sys.exit('CLAIMMSGS: gc-patch-msgone not found')
i += len(head); e = t.find('</script>', i)
if t[i:e].strip() != b: t = t[:i] + '\n' + b + '\n' + t[e:]
if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t); print('CLAIMMSGS: patched')
else: print('CLAIMMSGS: already patched')
