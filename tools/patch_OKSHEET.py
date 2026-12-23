#!/usr/bin/env python3
"""patch OKSHEET: "are you sure?" on the page instead of a browser pop-up, for the daily money / photo / schedule / invoice buttons.
window._gcOk(msg) is used exactly like confirm(msg) in a click handler: the first press shows the CRM's own question sheet and answers "no"
(the handler stops, as with Cancel); Yes presses the same button again, and that press is answered "yes". Only for handlers that change
nothing before they ask. Outside a click it is the browser's own confirm. Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if 'patch OKSHEET' in t: print('OKSHEET already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: sys.exit('OKSHEET %d of %s' % (t.count(a), a[:80]))
    t = t.replace(a, b)
rep("W._gcSheet = sheet;\n", r"""W._gcSheet = sheet;
/* patch OKSHEET: window._gcOk(msg) — confirm(msg) for a click handler, asked on the page (see tools/patch_OKSHEET.py) */
var OKD = null, OKN = Date.now, OKC = null;   /* OKC: the last press (a handler that waits for something before it asks has no event any more) */
try { W.addEventListener('click', function(e){ OKC = { el: e.target, at: OKN() }; }, true); } catch (e) {}
W._gcOk = function(msg){
  var ev = W.event, el = ev && ev.type === 'click' ? ev.target : OKC && OKN() - OKC.at < 4000 ? OKC.el : null; msg = s(msg);
  if (OKD && OKD.msg === msg && OKN() - OKD.at < 8000) { OKD = null; return true; }
  if (!el || !D.body) return W.confirm(msg);
  var i = msg.search(/\n|\? /), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i, title = msg.slice(0, cut).trim(), rest = msg.slice(cut).trim();
  var m = /^(delete|remove|merge|dismiss|deny|sign out|send|hide|show|archive|record|mark)\b/i.exec(title), word = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : 'Yes', bad = /^(delete|remove|deny)/i.test(word);
  sheet({ title: title, text: rest, choices: [{ label: word, value: 'yes', primary: !bad, danger: bad }] }).then(function(v){
    if (v !== 'yes') return; OKD = { msg: msg, at: OKN() };
    try { el.click(); } catch (e) {} });
  var o = D.getElementById('gc-sheet'); if (o) o.style.zIndex = '2147483647';
  return false;
};
""")
K = '(window._gcOk||window.confirm)('
for a in ["if (confirm('Sign out of GrayCo on this computer?')) lock(", 'if (!confirm("Delete this payment record?")) return;', 'if (!confirm("Delete this photo?")) return;',
          'if (!confirm("Delete payment of " + pdFmt(p.amount)', "if(!eid || !confirm('Delete this expense? This removes it", "if(!confirm('Remove this payment record?')) return;",
          "if(!confirm('Dismiss this inbound bid? It will", "if(!confirm('Merge '+drafts.length+' unsent draw invoices", "if(!confirm('Not all tasks are done. Remove anyway?')) return;",
          "if(!window.confirm('This invoice has no client email on file. Open a blank", "if(!confirm('Send all '+pending.length+' pending invoice(s) right now?')) return;",
          "if(confirm('Deny this sub invoice? No check will be cut.')){", "if(!confirm('Remove this from the schedule?')) return;", "if(!confirm('Remove this tax payment? The balance",
          "if(!confirm('Delete this invoice for good?\\n\\n'+(inv.desc||'')", "!confirm('One or more amounts are more than the invoice balance. Record anyway?')",
          "if(!confirm('Delete '+picked.length+' invoice'", "if (!window.confirm(on ? 'Show all ' + list.length + ' photos of this job",
          "sure = confirm('Delete this photo? It is hidden everywhere", "W.confirm('Delete this to-do for everyone?')"]:
    b = a.replace('window.confirm(', '\0').replace('W.confirm(', '\0').replace('confirm(', '\0').replace('\0', K)
    rep(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('OKSHEET patched')
