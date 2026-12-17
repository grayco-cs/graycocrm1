#!/usr/bin/env python3
"""patch PMJAN (owner 12/16: two new project managers start in January — "this has to be working order for them to use").

Puts tools/pmjan_block.js on the page between PMJAN markers (refreshed when the file changed) and makes the small anchored
changes it needs in older blocks (each one listed below with its reason). Idempotent: a second run prints "already patched".

  python3 tools/patch_PMJAN.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OPEN = '<script id="gc-patch-pmjan">'
CLOSE = '</script><!-- /PMJAN -->'

# (old, new) — each old must be found exactly once unless new is already there
EDITS = [
  # WELCOME/MYAUTO: the old "New here?" nudge (6 s in) also notes WHEN it set its mark, so the new person's one-time welcome (with the
  # ⚙ My automations first-day step) still shows when that old mark was set moments ago on this very first visit
  ("      localStorage.setItem('gc_help_welcomed','1');\n      var t=document.createElement('div'); t.id='_gcHelpWelcome';\n",
   "      localStorage.setItem('gc_help_welcomed','1'); try{ localStorage.setItem('gc_help_welcomed_at', String(Date.now())); }catch(e){}   /* patch PMJAN WELCOME */\n      var t=document.createElement('div'); t.id='_gcHelpWelcome';\n"),
  # NOTEMERGE: the job-sync block's sub-list union also keeps every added job note entry (job.noteAdds), by id
  ("var SUBL = ['envLog','equipment','measurements','visitNotes','fieldInspections','incidents','onsiteSignatures','planMarkups','materialRequests','portalPosts','updates','assignLog'];",
   "var SUBL = ['envLog','equipment','measurements','visitNotes','fieldInspections','incidents','onsiteSignatures','planMarkups','materialRequests','portalPosts','updates','assignLog','noteAdds'];   /* patch PMJAN NOTEMERGE: a note added to a job */"),
  # NOTEMERGE: the job writer records a note added to the job as an entry
  ("    o._fe = fe; o.updatedAt = at; o.updatedBy = by; if(why) o._lastEdit = String(why).slice(0, 60);\n",
   "    if(Object.prototype.hasOwnProperty.call(patch, 'notes') && window._gcNoteAdds){ try{ window._gcNoteAdds.onEdit(o, p.notes, o.notes, at, by); }catch(e){} }   /* patch PMJAN NOTEMERGE */\n"
   "    o._fe = fe; o.updatedAt = at; o.updatedBy = by; if(why) o._lastEdit = String(why).slice(0, 60);\n"),
  # NOTEMERGE: a person's notes edit caught at the disk (✏️ Edit Project, the job page's notes box) too
  ("      fe[f] = { v:r[f], at:at, by:by, was:was }; any = true;\n      (FE[c.id] = FE[c.id] || {})[f] = fe[f];\n",
   "      fe[f] = { v:r[f], at:at, by:by, was:was }; any = true;\n      (FE[c.id] = FE[c.id] || {})[f] = fe[f];\n"
   "      if(f === 'notes' && window._gcNoteAdds){ try{ window._gcNoteAdds.onEdit(r, c.p[f], r[f], at, by); }catch(e){} }   /* patch PMJAN NOTEMERGE */\n"),
  # NOPOPUP: _gcAutoSaveToCRM — an estimate on a lead stays on the lead (🚀 Launch Job makes the job); otherwise the question is a sheet
  ("""          var _ans = prompt('No job exists for this estimate yet. Create a job so the estimate has somewhere to go?\\n\\nJob name (edit if needed), or Cancel to skip:', _jobName);\n""",
   """          /* patch PMJAN NOPOPUP: no window.prompt() — an estimate started on a lead stays on that lead (🚀 Launch Job makes the job when it is won); otherwise the page's own sheet asks */\n"""
   """          if(window._gcEstLeadOf && window._gcEstLeadOf(est)){ toast('\\uD83D\\uDCD0 Estimate saved on the lead \\u2014 \\uD83D\\uDE80 Launch Job makes the job when it is won.'); return; }\n"""
   """          var _ans = window._gcSheet ? await window._gcSheet({ title: 'No job for this estimate yet', text: 'Make a job so the estimate has somewhere to go? Edit the name if needed.', input: { value: _jobName }, choices: [{ label: '\\u2795 Make the job', primary: true }], cancel: 'Not now' }) : null;\n"""),
  # NOPOPUP + DOCASK: 📎 Upload Files (the job's Files tab) asks on the page — what it is and 👁 Show to customer; the choice reaches the
  # job's documents (projectDocs: label, portalShare) where the customer portal reads it
  ("""try{_lbl=window.prompt("What is this document? (optional - e.g. Signed Contract, COI, Plans)\\n\\nFile: "+_f.name,_gs)||"";}catch(e){}_res.push({id:$t("FL"),name:_f.name,label:_lbl,type:_f.type,size:_f.size,data:_rd.result,date:Lt(),by:n.name});""",
   """var _ask=null;try{_ask=window._gcDocAsk?await window._gcDocAsk(_f.name,_gs,j):null;_lbl=_ask&&_ask.label||"";}catch(e){}/* patch PMJAN NOPOPUP+DOCASK: was window.prompt() */_res.push({id:$t("FL"),name:_f.name,label:_lbl,type:_f.type,size:_f.size,data:_rd.result,date:Lt(),by:n.name,portalShare:!!(_ask&&_ask.show)});"""),
  ("""nt(function(prev){return[{id:$t("DOC"),pid:j.id,cat:_guessCat(_rf.name),name:_rf.name,size:_rf.size,type:_rf.type,data:_rf.data,uploaded:Lt(),by:n.name}].concat(prev)})""",
   """nt(function(prev){var _nw=new Date().toISOString();return[{id:$t("DOC"),pid:j.id,cat:_guessCat(_rf.name),name:_rf.name,label:_rf.label||"",size:_rf.size,type:_rf.type,data:_rf.data,uploaded:Lt(),by:n.name,portalShare:_rf.portalShare===true,portalShareBy:_rf.portalShare===true?n.name:"",createdAt:_nw,updatedAt:_nw}].concat(prev)})/* patch PMJAN DOCASK */"""),
  # LAUNCHLINK: 🚀 Launch Job made from a lead (Leads → 🚀 Convert to job, or ✨ Fill from a lead) links the job and the lead
  ("if((window._gcJA&&window._gcJA.stamp(Z,\"launch\"),Wn(w=>[...w,Z])),Le.client){",
   "if((window._gcJA&&window._gcJA.stamp(Z,\"launch\"),window._gcLaunchLink&&window._gcLaunchLink(Z)/* patch PMJAN LAUNCHLINK */,Wn(w=>[...w,Z])),Le.client){"),
  # LAUNCHLINK: the lead's address once (the street already carries the city / state / ZIP on many leads)
  ("closeDrawer(); goView('launchjob');\n    var it = inboxOf(l) || {}, fill = { name: s(l.name || l.title), client: s(l.client || l.contactName), address: [l.address, l.city, l.state, l.zip].filter(Boolean).join(', '),",
   "closeDrawer(); goView('launchjob');\n    var it = inboxOf(l) || {}, fill = { name: s(l.name || l.title), client: s(l.client || l.contactName), address: addrOf(l) /* patch PMJAN LAUNCHLINK: city / state / ZIP once */,"),

  # APPT: 📅 Set appointment on the desktop lead window (both lead windows), the same code as the PM's lead page
  ("<div class=\"row\"><button type=\"button\" class=\"b\" data-d=\"lognote\">📝 Add a note / log a call</button>'",
   "<div class=\"row\">' + (W._gcPmjanApptBtn ? W._gcPmjanApptBtn(l) : '') /* patch PMJAN APPT */ + '<button type=\"button\" class=\"b\" data-d=\"lognote\">📝 Add a note / log a call</button>'"),
  ("    + '<button type=\"button\" class=\"b\" data-d=\"lognote\">📝 Log a call / note</button>' + (typeof W._gcCustomer360",
   "    + (W._gcPmjanApptBtn ? W._gcPmjanApptBtn(l) : '') /* patch PMJAN APPT */ + '<button type=\"button\" class=\"b\" data-d=\"lognote\">📝 Log a call / note</button>' + (typeof W._gcCustomer360"),
  # UPHASH: a document that came down from the cloud's job-documents list, unchanged, is not sent back up as this computer's doc:<id> row
  ("    var fp = docFingerprint(d);\n    if(_docSnap[d.id] === fp) continue;         // unchanged since last upload\n",
   "    var fp = docFingerprint(d);\n    if(_docSnap[d.id] === fp) continue;         // unchanged since last upload\n"
   "    if(_docSnap[d.id] == null && window._gcDocCloudSame && window._gcDocCloudSame(d)){ _docSnap[d.id] = fp; _saveDocSnap(); continue; }   /* patch PMJAN UPHASH: the cloud's own copy */\n"),
  # NOAUTOASSIGN: the ⚡ Automations "held" wording for the new switch (tools/autopanel_ui.js is the same block)
  ("lead_auto_assign: 'held leads',", "lead_auto_assign: 'held leads', lead_auto48: 'unclaimed leads (48 h)',"),
  # DOCASK: a paper marked 👁 Show to customer is kept by reference in the company file storage even when it is small (under ~4 KB the
  # file pipeline leaves it inline, and the customer portal serves papers by reference only)
  ("""})/* patch PMJAN DOCASK */});se(""",
   """})/* patch PMJAN DOCASK */;if(_rf.portalShare===true&&window._gcDocShareRef)window._gcDocShareRef(j.id,_rf.name,_rf.data)});se("""),
]

src = open(path, encoding='utf-8').read()
orig = src
for old, new in EDITS:
    if new in src: continue
    n = src.count(old)
    if n != 1: raise SystemExit('PMJAN: anchor found %d times: %r' % (n, old[:90]))
    src = src.replace(old, new)

ui = open(os.path.join(HERE, 'pmjan_block.js'), encoding='utf-8').read()
if '</script' in ui.lower(): raise SystemExit('PMJAN: pmjan_block.js holds </script>')
block = OPEN + '\n' + ui + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('PMJAN: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]

if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('PMJAN: patched')
else:
    print('PMJAN: already patched')
