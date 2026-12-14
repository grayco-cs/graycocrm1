#!/usr/bin/env python3
"""Idempotent patch ONEMAIL: one e-mail icon per Projects row (owner 12/14: "don't need 2 email buttons").
AP3's name scan matched a lead's TITLE ("Commercial bid inquiry — Co — address") as if it were a person, so
the project title got a ✉️ as well as the client contact name. Now: a lead's title is never a name, a job's
title is never a name (unless it IS that job's client name), and each job's client name -> that job's e-mail
(so the contact's ✉️ opens compose to the contact, tied to the job). No e-mail on file -> no icon."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch ONEMAIL */'
DONE = 'patch ONEMAIL'
if DONE in src:
    print('already patched'); sys.exit(0)

A = "  (leadsList() || []).forEach(function(x){ if(x) add(x.name || x.client || x.title, x.email || x.contactEmail || x.clientEmail, 'lead'); });\n"
A2 = ("  (leadsList() || []).forEach(function(x){ if(x) add(x.name || x.client || (x.contact && x.contact.name), x.email || x.contactEmail || x.clientEmail || (x.contact && x.contact.email), 'lead'); });   " + MARK.replace(" */", " — a lead's title is not a person */") + "\n")
B = "  (c.customers || []).forEach(function(x){ if(x) add(x.name || x.company, x.email, 'customer'); });\n  people = by; peopleAt = Date.now(); return by;\n"
B2 = ("  (c.customers || []).forEach(function(x){ if(x) add(x.name || x.company, x.email, 'customer'); });\n"
      "  /* ONEMAIL: each job's client contact -> that job's e-mail; job titles that are not their client's name are never names */\n"
      "  var titles = {};\n"
      "  (c.projects || []).forEach(function(p){ if(!p) return; var t = low(p.name); if(t && t !== low(p.client)) titles[t] = 1; var em = low(p.clientEmail || p.customerEmail), n = low(p.client); if(n.length >= 3 && /^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$/i.test(em) && !by[n]) by[n] = { email: em, kind: 'customer', pid: p.id, customer: p.client }; });\n"
      "  Object.keys(titles).forEach(function(t){ delete by[t]; });\n"
      "  people = by; peopleAt = Date.now(); return by;\n")
C = "      if(seen) seen.add(el); add.push([el, pr.email, { about: pr.kind }]); return;\n"
C2 = "      if(seen) seen.add(el); add.push([el, pr.email, pr.pid ? { pid: pr.pid, customer: pr.customer, about: 'job' } : { about: pr.kind }]); return;   /* ONEMAIL */\n"
# --- ROWICONS (owner 12/14): on each Projects row the 📸 photo button and any ★ go next to the 💬 under the PO, side by side;
#     no "🛡 <claim stage>" chip on the rows (the job page keeps it).
D = "function deskRows(){\n"
D2 = r"""/* patch ONEMAIL (ROWICONS): one small icon group under the PO on each Projects row: 💬 messages, 📸 GrayCo Photos, ★ markers.
   Only nodes our scripts add are moved (never React's own); the 🛡 claim-stage chip is hidden on rows (job page keeps it). */
window._gcRowIcons = window._gcRowIcons || (function(){
  var STAR = /^[★☆⭐](️)?$/;
  function css(){ if (document.getElementById('gc-rowicons-css')) return; var st = document.createElement('style'); st.id = 'gc-rowicons-css';
    st.textContent = 'html #root table[data-gcx-projects] .gcbb-badge,html #root tbody>tr[data-pid]>td .gcbb-badge{display:none!important}'
      + 'html #root .gc-rowicons{display:block;margin-top:3px;white-space:nowrap;text-align:center;line-height:1}html #root .gc-rowicons:empty{display:none}'
      + 'html #root .gc-rowicons>*{display:inline-block!important;vertical-align:middle;margin:0 2px!important}'
      + 'html #root .gc-rowicons>.gcu-rowcam{border:none!important;background:transparent!important;padding:0!important;font-size:14px!important;line-height:1!important}'
      + 'html #root .gc-rowicons>.__gcListMsgBtn{font-size:14px}';
    (document.head || document.documentElement).appendChild(st); }
  function react(n){ for (var k in n) if (k.indexOf('__react') === 0) return true; return false; }
  function grp(tr){
    var c0 = tr && tr.cells && tr.cells[0]; if (!c0) return null; css();
    var g = c0.querySelector(':scope > .gc-rowicons');
    if (!g) { g = document.createElement('span'); g.className = 'gc-rowicons'; g.setAttribute('data-gc-keep', '1'); c0.appendChild(g); }
    var m = tr.querySelector('.__gcListMsgBtn'); if (m && m.parentNode !== g) g.insertBefore(m, g.firstChild);
    return g;
  }
  function place(tr, b){ var g = grp(tr); if (!g) return null; var m = g.querySelector('.__gcListMsgBtn'); if (b.parentNode !== g || (m && b.previousSibling !== m)) g.insertBefore(b, m ? m.nextSibling : g.firstChild); return g; }
  function anchor(tr){ var g = grp(tr); return g ? (g.querySelector('.gcu-rowcam') || g.querySelector('.__gcListMsgBtn')) : null; }
  function sweep(tr){   /* any other ★ a script put elsewhere in the row (never a React node) joins the group */
    var g = grp(tr); if (!g) return;
    var ns = tr.querySelectorAll('span,i,b,button');
    for (var i = 0; i < ns.length; i++) { var n = ns[i]; if (g.contains(n) || n.children.length || react(n) || !STAR.test(String(n.textContent || '').trim())) continue; g.appendChild(n); }
  }
  return { group: grp, place: place, anchor: anchor, sweep: sweep };
})();
function deskRows(){
"""
E = "var b = c1.querySelector('.gcu-rowcam');   /* patch ROWFIX: the row's id first */"
E2 = "var b = tr.querySelector('.gcu-rowcam');   /* patch ROWFIX: the row's id first */   /* ONEMAIL: it sits under the PO now (keeps ROWFIX's marker so its patch stays idempotent) */"
F = "    if (b && b.getAttribute('data-gcu-open') === String(id)) continue;"
F2 = "    if (b && b.getAttribute('data-gcu-open') === String(id)) { try { window._gcRowIcons.place(tr, b); window._gcRowIcons.sweep(tr); } catch (e) {} continue; }   /* ONEMAIL */"
G = "vertical-align:middle'; c1.appendChild(b); }"
G2 = "vertical-align:middle'; try { window._gcRowIcons.place(tr, b); window._gcRowIcons.sweep(tr); } catch (e) { c1.appendChild(b); } }   /* ONEMAIL: next to the 💬 under the PO */"
H = "    wpAfter(b, pid, !!(q && b && wpStar(q)), tr);"
H2 = "    var an = (W._gcRowIcons && W._gcRowIcons.anchor(tr)) || b; wpAfter(an, pid, !!(q && b && an && wpStar(q)), tr);   /* ONEMAIL: the ★ in the row's icon group under the PO */"
for k in (A, B, C, D, E, F, G, H):
    assert src.count(k) == 1, ('anchor count != 1', k[:60], src.count(k))
src = src.replace(A, A2).replace(B, B2).replace(C, C2).replace(D, D2).replace(E, E2).replace(F, F2).replace(G, G2).replace(H, H2)
open(path, 'w', encoding='utf-8').write(src)
print('patched ONEMAIL')
