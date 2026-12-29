#!/usr/bin/env python3
"""patch LEADTRASH (owner 12/28: "I'm not sure where the little trash can went on this page so I can delete leads when we get them"):
PAGEMORE hid the 🗑 of every Leads row and moved it into the row's ⋯ menu. It is back at the right end of each row (desk and phone), for the
people who may delete a lead (unchanged: the CRM's own lead delete, Recently deleted, off the bid site and the portal). A tap asks a small
"Delete this lead? Delete / Keep" right at the row. The line in the ⋯ menu stays. Idempotent."""
import sys, os
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if '/* patch LEADTRASH */' in t: print('LEADTRASH already patched'); sys.exit(0)
R = [
 ("var ROW = '.gcl-lr td.c-name>.gclu-nb:not(.gclu-rm),.gcl-lr>.gcl-tc>.gcl-del';",
  "var ROW = '.gcl-lr td.c-name>.gclu-nb:not(.gclu-rm)';   /* patch LEADTRASH */"),
 ("  var ov = D.createElement('div'); ov.id = 'gcl-delq'; ov.setAttribute('data-gc-keep', '1');\n  ov.innerHTML = '<div class=\"b\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"gcl-delq-t\"><div id=\"gcl-delq-t\" class=\"q\">Delete this lead?</div>'",
  "  var ov = D.createElement('div'); ov.id = 'gcl-delq'; ov.className = 'atrow'; ov.setAttribute('data-gc-keep', '1');\n  ov.innerHTML = '<div class=\"b\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"gcl-delq-t\"><div id=\"gcl-delq-t\" class=\"q\">Delete this lead?</div>'"),
 ("It also comes off the bid site and the customer portal. Undo is offered for 5 seconds; after that an admin can restore it from “Recently deleted” (30 days) — its bid posting comes back with it.</div>'\n    + '<div class=\"a\"><button type=\"button\" data-a=\"cancel\">Cancel</button><button type=\"button\" data-a=\"delete\">🗑 Delete</button></div></div>';",
  "Undo is offered for 5 seconds, then 30 days in “Recently deleted”. It also comes off the bid site and the portal.</div>'\n    + '<div class=\"a\"><button type=\"button\" data-a=\"delete\">🗑 Delete</button><button type=\"button\" data-a=\"cancel\">Keep</button></div></div>';\n"
  "  /* patch LEADTRASH: small, right at the row's 🗑 (under it, above it near the bottom of the window) */\n"
  "  function place(){ var b = ov.firstChild, q = '[data-gcl-id=\"' + String(id).replace(/[\"\\\\]/g, '') + '\"]', r = D.querySelector('#gc-leads-hub tr.gcl-lr' + q + ' .gcl-del') || D.querySelector('#gc-leads-hub ' + q); if (!r) return; var a = r.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;\n"
  "    b.style.left = Math.max(8, Math.min(W.innerWidth - w - 8, a.right - w)) + 'px'; b.style.top = Math.max(8, a.bottom + h + 12 > W.innerHeight ? a.top - h - 4 : a.bottom + 4) + 'px'; }"),
 ("  function done(yes){ D.removeEventListener('keydown', key, true); ov.remove(); if (yes) lcDelete(id); }",
  "  function done(yes){ D.removeEventListener('keydown', key, true); W.removeEventListener('scroll', place, true); W.removeEventListener('resize', place); ov.remove(); if (yes) lcDelete(id); }"),
 ("  D.body.appendChild(ov);\n  try { ov.querySelector('[data-a=delete]').focus(); } catch (e) {}   /* patch DELKEY */",
  "  D.body.appendChild(ov); place(); W.addEventListener('scroll', place, true); W.addEventListener('resize', place);\n  try { ov.querySelector('[data-a=delete]').focus({ preventScroll: true }); } catch (e) {}   /* patch DELKEY */"),
 (".gcl-lc .gcl-del{min-height:26px;min-width:28px;padding:2px 4px}", ".gcl-lc .gcl-del{min-height:28px;min-width:30px;padding:2px 3px}.gcl-lc td.gcl-tc{padding:2px 4px;overflow:visible}"),
 ("'.gcl-del{border:0;background:none;cursor:pointer;font-size:15px;opacity:.55;", "'.gcl-del{border:0;background:none;cursor:pointer;font-size:16px;opacity:.9;"),
 ("    '#gcl-deltoast{position:fixed;",
  "    '#gcl-delq.atrow{background:rgba(15,23,42,.12);display:block;padding:0}#gcl-delq.atrow .b{position:fixed;width:min(320px,calc(100vw - 16px));box-sizing:border-box;padding:12px 14px;border:1px solid #e2e8f0;box-shadow:0 10px 30px rgba(15,23,42,.28)}#gcl-delq.atrow .q{font-size:15px;margin-bottom:2px}#gcl-delq.atrow .n{font-size:13px;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gcl-delq.atrow .w{color:#475569;margin-bottom:10px}#gcl-delq.atrow .a button{flex:1;min-height:40px}',   /* patch LEADTRASH */\n    '#gcl-deltoast{position:fixed;"),
]
i = t.index('function lcAskDel(id){'); j = t.index('function lcDelete(id){')
Q = t[i:j]   # the bulk delete has the same closing lines: only the row's question changes
miss = ['%d of: %s' % ((Q.count(a) if 'DELKEY' in a else t.count(a)), a[:100]) for a, b in R if (Q.count(a) if 'DELKEY' in a else t.count(a)) != 1]
if miss: sys.exit('LEADTRASH:\n' + '\n'.join(miss))
for a, b in R:
    if 'DELKEY' in a: t = t.replace(Q, Q.replace(a, b)); continue
    t = t.replace(a, b); i = t.index('function lcAskDel(id){'); Q = t[i:t.index('function lcDelete(id){')]
open(p, 'w', encoding='utf-8', newline='').write(t); print('LEADTRASH patched (%d)' % len(R))
