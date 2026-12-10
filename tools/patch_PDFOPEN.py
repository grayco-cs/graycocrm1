#!/usr/bin/env python3
"""patch PDFOPEN - who opens a PDF and who downloads it on the CRM's 📐 Plans lists (lead panel + bid job details).

Owner 12/10: "me as the admin i want to open up pdfs from here, everyone else make them download".
The server (bid-inbox ?planpick=1, pdfOpenOf) answers pdfOpen 'inline' for Owners (admin) and executives, 'download' for every
other staff role - by role, never a name. Here:
  - 'inline': tapping a PDF opens it (the CRM's file viewer); a small "⬇ Download" sits beside each PDF.
  - 'download' (or no answer): tapping a PDF saves it as a file; no viewer.
  - any other file type: unchanged.
Idempotent: a second run prints "already patched" and changes nothing. Every find-string must occur exactly once.

usage: python3 tools/patch_PDFOPEN.py [path/to/index.html]
"""
import os, sys

P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
src = open(P, encoding='utf-8').read()
if 'patch PDFOPEN' in src:
    print('already patched'); sys.exit(0)

def once(s, old, new):
    n = s.count(old)
    assert n == 1, (n, old[:90])
    return s.replace(old, new)

s = src
s = once(s, "function fileLi(f){",
  "/* patch PDFOPEN (owner 12/10): a PDF opens for Owners / executives (pdfOpen 'inline' from the server, with ⬇ Download beside it);\n"
  "   for every other role it downloads. Other file types are unchanged. */\n"
  "function ppIsPdf(ref, name){ return /\\.pdf$/i.test(s(ref)) || /\\.pdf$/i.test(s(name)); }\n"
  "function ppInline(j){ return !!(j && j.pdfOpen === 'inline'); }\n"
  "function fileLi(f, j){")
s = once(s,
  "  return '<li>' + pre + '<a data-ppref=\"' + esc(f.ref) + '\" data-ppname=\"' + esc(f.name) + '\">' + esc(f.label || f.name) + '</a> <span class=\"mut\">' + esc(meta) + '</span></li>';",
  "  var pdf = ppIsPdf(f.ref, f.name), inl = pdf && ppInline(j);   /* patch PDFOPEN */\n"
  "  return '<li>' + pre + '<a data-ppref=\"' + esc(f.ref) + '\" data-ppname=\"' + esc(f.name) + '\"' + (pdf ? ' data-pppdf=\"' + (inl ? 'open' : 'download') + '\" title=\"' + (inl ? 'Open' : 'Download') + '\"' : '') + '>' + esc(f.label || f.name) + '</a>'\n"
  "    + (inl ? ' <a data-ppdl=\"' + esc(f.ref) + '\" data-ppname=\"' + esc(f.name) + '\" style=\"font-size:11px;color:#475569\">⬇ Download</a>' : '')\n"
  "    + ' <span class=\"mut\">' + esc(meta) + '</span></li>';")
s = once(s, "g.map(fileLi).join('')", "g.map(function(f){ return fileLi(f, j); }).join('')")
s = once(s, "closest('[data-pp],[data-ppref],[data-ppopen-url]')", "closest('[data-pp],[data-ppref],[data-ppdl],[data-ppopen-url]')")
s = once(s,
  "  if (t.hasAttribute('data-ppref')) { try { W._gcOpenRef(t.getAttribute('data-ppref'), t.getAttribute('data-ppname')); } catch (e) { warn(e); } return; }",
  "  if (t.hasAttribute('data-ppdl')) { try { W._gcOpenRef(t.getAttribute('data-ppdl'), t.getAttribute('data-ppname'), { download: true }); } catch (e) { warn(e); } return; }   /* patch PDFOPEN */\n"
  "  if (t.hasAttribute('data-ppref')) { var rf = t.getAttribute('data-ppref'), nm = t.getAttribute('data-ppname'), jv = DATA[ctx.id] && DATA[ctx.id].v;\n"
  "    var dl = ppIsPdf(rf, nm) && !ppInline(jv);   /* patch PDFOPEN: a PDF downloads unless the server said this person opens it */\n"
  "    try { W._gcOpenRef(rf, nm, dl ? { download: true } : undefined); } catch (e) { warn(e); } return; }")
s = once(s, "W._gcPlanPick = { state: function(){", "W._gcPlanPick = { pdfInline: function(id){ return ppInline(DATA[s(id)] && DATA[s(id)].v); }, state: function(){")
open(P, 'w', encoding='utf-8').write(s)
print('patched PDFOPEN')
