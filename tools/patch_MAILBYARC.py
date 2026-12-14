#!/usr/bin/env python3
"""patch MAILBYARC (owner: "move email by archive"; "we use GrayCo Photos; CompanyCam is just a vessel right now").
  1. The job header's E-mail button now reads "✉️ Email" (the customer's name is in the tooltip / aria-label only) and sits in the
     job's top button row right after 📦 Archive job, in the same white button style as its neighbors. With no 📦 Archive job it goes
     at the end of that row. One placer (window._gcJobMailPlace) moves it only when it is out of place, so nothing trades places.
     With no top row (no ✏️ Edit Project) it stays under the title as before.
  2. The visible "CompanyCam ↗" / "📷 CompanyCam" links on job pages are gone (desk job header, field job detail, GrayCo Photos job
     info). The background CompanyCam photo import / sync is untouched.
Idempotent."""
import pathlib, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
s = p.read_text(encoding='utf-8')
if '__GC_PATCH_MAILBYARC__' in s:
    print('already patched'); sys.exit(0)

def rep(a, b):
    global s
    assert s.count(a) == 1, ('anchor', a[:90])
    s = s.replace(a, b)

# 1a. label + tooltip (patch GREETCO's text line)
rep("    b.textContent = '✉️ E-mail ' + (window.gcGreetName.who(job) || 'the customer');   /* patch GREETCO: \"✉️ E-mail Head Start\", never \"Head\" */\n",
    "    b.textContent = '✉️ Email'; b.title = 'E-mail ' + (window.gcGreetName.who(job) || 'the customer'); b.setAttribute('aria-label', b.title);   /* patch GREETCO + MAILBYARC: the name is in the tooltip only (owner: just \"✉️ Email\") */\n")

# 1b. find the button where the placer put it (the top row), place it after creating it, and after every pass
rep("    var to = job.clientEmail || job.customerEmail || '';\n    if(have && have.getAttribute('data-pid') === String(job.id)) continue;\n",
    "    var to = job.clientEmail || job.customerEmail || '';\n"
    "    if(!have) have = document.querySelector('main .gc-toprow > ._gcJobMailBtn');   /* patch MAILBYARC: it lives by 📦 Archive job */\n"
    "    if(have && have.getAttribute('data-pid') === String(job.id)) { placeMail(); continue; }\n")
rep("    par.appendChild(b);\n  }\n}\n/* 3. the field job list cards */",
    "    par.appendChild(b); placeMail();\n  }\n}\n"
    "/* __GC_PATCH_MAILBYARC__: ✉️ Email goes in the job's top button row, right after 📦 Archive job (no Archive → end of the row);\n"
    "   it moves only when out of place, so the paint loops never trade places. No top row → it stays under the title. */\n"
    "function placeMail(row){\n"
    "  try{\n"
    "    var b = document.querySelector('main ._gcJobMailBtn'); if(!b) return 0;\n"
    "    if(!row || !row.isConnected) row = document.querySelector('main .gc-toprow');\n"
    "    if(!row || !row.isConnected) return 0;\n"
    "    var ar = document.getElementById('gc-bp-arcbtn'), moved = 0;\n"
    "    if(ar && ar.parentNode === row){ if(ar.nextSibling !== b){ row.insertBefore(b, ar.nextSibling); moved = 1; } }\n"
    "    else if(b.parentNode !== row || row.lastElementChild !== b){ row.appendChild(b); moved = 1; }\n"
    "    if(!b.classList.contains('gc-bp-topbtn')){ b.classList.add('gc-bp-topbtn'); b.style.cssText = ''; }\n"
    "    return moved;\n"
    "  }catch(e){ return 0; }\n"
    "}\n"
    "window._gcJobMailPlace = placeMail;\n"
    "/* 3. the field job list cards */")

# 1c. the top-row painter calls the placer after 🛡 Request a COI
rep("  if (W._gcCoiReq) W._gcCoiReq.jobTop(row, pid);   /* patch COIREQ: 🛡 Request a COI at the end of the row */\n}",
    "  if (W._gcCoiReq) W._gcCoiReq.jobTop(row, pid);   /* patch COIREQ: 🛡 Request a COI at the end of the row */\n"
    "  if (W._gcJobMailPlace) W._gcJobMailPlace(row);   /* patch MAILBYARC: ✉️ Email right after 📦 Archive job */\n}")
rep("  + '.gc-jobhead ._gcJobMailBtn{margin:6px 0!important}'\n",
    "  + '.gc-jobhead ._gcJobMailBtn{margin:6px 0!important}.gc-jobhead .gc-toprow>._gcJobMailBtn{margin:0!important}'   /* patch MAILBYARC */\n")

# 2. CompanyCam links off the job pages (the sync stays)
rep("        +(url?('<a href=\"'+url+'\" target=\"_blank\" rel=\"noreferrer\" style=\"font-size:11px;color:#64748b;text-decoration:underline\">CompanyCam ↗</a>'):'');",
    "        ;   /* patch MAILBYARC: no CompanyCam link on the job (owner: \"we use GrayCo Photos\") */")
rep("((window._gcCompanyCamUrl&&window._gcCompanyCamUrl(j))?('<button onclick=\"window.open(\\''+window._gcCompanyCamUrl(j)+'\\',\\'_blank\\')\" style=\"background:#0891b2;color:#fff;border:none;font-size:12px;font-weight:700;padding:6px 12px;border-radius:8px;cursor:pointer;\">\\uD83D\\uDCF7 CompanyCam</button>'):'')+'</div>'+",
    "''/* patch MAILBYARC: no CompanyCam button */+'</div>'+")
rep("'linked (project ' + esc(it.ccId) + ') · <a href=\"https://app.companycam.com/projects/' + esc(it.ccId) + '\" target=\"_blank\" rel=\"noopener\" style=\"font-size:13px\">CompanyCam ↗</a>'",
    "'linked (project ' + esc(it.ccId) + ')' /* patch MAILBYARC: no CompanyCam link */")

p.write_text(s, encoding='utf-8')
print('patched')
