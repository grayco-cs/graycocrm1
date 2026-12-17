#!/usr/bin/env python3
"""patch PMJANNOPOP (PMJAN, owner 12/16 — two new PMs in January): no blocking window.prompt() / confirm() on the PM's everyday screens.
Each question below is asked on the page's own sheet instead (window._gcSheet, tools/pmjan_block.js — patch_PMJAN.py must have run).
A PM / APM / estimator / superintendent never gets a blocking alert() at all (the alert net in tools/pmjan_block.js).

  · Leads → a lead's window → 📝 Log a call / note            (was prompt "What happened?")
  · Leads → drag / move a lead to Lost                      (was prompt "Why was it lost?")
  · a job's Files → 🔗 Add a link (+ "show it to subs on the bid portal too?" and "which bid portal job?")   (were 2 prompts + 1 confirm + 1 alert)
  · Schedule → an item → Cancel                              (was confirm "Cancel …? It comes off the schedule for everyone.")
  · Texting a customer after 7 PM                            (was confirm "Send it now anyway?")
  · Estimates → an unsaved draft → Discard                   (was confirm; tools/estpdf_tail.js is the same block and changes with it)
  · To-Do → ＋ Add, and ＋ Task for the office                 (were 2 prompts each: the task, any detail)
  · a photo's markup → Text                                  (was prompt "Text on the photo:")
  · 💬 a customer text → Reply, RoofScout → 📱 Text the owner (were prompt "Text … from the GrayCo number:")
  · 👤 Customer → 📝 Note / 📞 Log a call / ➕ New lead          (were 3 prompts)

Idempotent: a second run prints "already patched".   python3 tools/patch_PMJANNOPOP.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
SHEET = "(W._gcSheet ? W._gcSheet(%s) : Promise.resolve(null))"

EDITS = [
  # Leads → 📝 Log a call / note
  ("if (k === 'lognote') { var txt = W.prompt('What happened? (a call, a message left, a note)', ''); if (!txt) return; patchLead(l.id, function(x){ logAct(x, 'note', txt); x.notes = (s(x.notes) ? s(x.notes) + '\\n' : '') + txt; }).then(function(){ openDrawer(l.id); }); return; }",
   "if (k === 'lognote') { " + SHEET % "{ title: '📝 Log a call / note', text: 'What happened? (a call, a message left, a note)', input: { value: '', lines: 3 }, choices: [{ label: 'Save', primary: true }] }" + ".then(function(txt){ txt = s(txt).trim(); if (!txt) return; patchLead(l.id, function(x){ logAct(x, 'note', txt); x.notes = (s(x.notes) ? s(x.notes) + '\\n' : '') + txt; }).then(function(){ openDrawer(l.id); }); }); return; }   /* patch PMJANNOPOP: was window.prompt() */"),
  # Leads → Lost
  ("var r = W.prompt('Why was it lost? (price, timing, went with someone else, not bidding…)', ''); if (r == null) { redraw(); return Promise.resolve(false); } reason = r; }",
   "return " + SHEET % "{ title: 'Mark it lost', text: 'Why was it lost? (price, timing, went with someone else, not bidding…)', input: { value: '' }, choices: [{ label: 'Mark lost', primary: true }] }" + ".then(function(r){ if (r == null) { redraw(); return false; } return moveStage(id, st, s(r), extra); }); }   /* patch PMJANNOPOP: was window.prompt() */"),
  # Files → 🔗 Add a link
  ("""function addLink(job){
  if (!job) return;
  var url = s(W.prompt('Paste the link (Google Drive, Dropbox, OneDrive, a plan room…).\\n\\nGoogle Drive: Share → General access → "Anyone with the link" → Viewer, so subs can open it.', ''));
  if (!url) return;""",
   """function addLink(job){   /* patch PMJANNOPOP: asked on the page (were window.prompt()) → Promise<rec | null> */
  if (!job) return Promise.resolve(null);
  return """ + SHEET % """{ title: '🔗 Add a link', text: 'Paste the link (Google Drive, Dropbox, OneDrive, a plan room…).\\n\\nGoogle Drive: Share → General access → "Anyone with the link" → Viewer, so subs can open it.', input: { value: '', placeholder: 'https://…' }, choices: [{ label: 'Next', primary: true }] }""" + """.then(function(u0){ return addLink2(job, s(u0)); });
}
function addLink2(job, url){
  if (!url) return null;"""),
  ("""  var lbl = s(W.prompt('What is this? (e.g. Plans, Specs, Plan room)', guess)); if (lbl === '' && lbl !== guess) lbl = guess;
  var rec = { id: uid('FL'), name: lbl + ' — ' + host, label: lbl, type: 'link', size: 0, data: url, link: url, date: today(), by: me() };
  if (addToJob(job, [rec])) { toast('🔗 Link added to ' + s(job.name || 'the job')); return rec; }
  return null;
}""",
   """  return """ + SHEET % "{ title: '🔗 ' + host, text: 'What is this? (e.g. Plans, Specs, Plan room)', input: { value: guess }, choices: [{ label: 'Add the link', primary: true }] }" + """.then(function(l0){ if (l0 == null) return null; var lbl = s(l0) || guess;
  var rec = { id: uid('FL'), name: lbl + ' — ' + host, label: lbl, type: 'link', size: 0, data: url, link: url, date: today(), by: me() };
  if (addToJob(job, [rec])) { toast('🔗 Link added to ' + s(job.name || 'the job')); return rec; }
  return null; });
}"""),
  ("W._gcAddFileLink = function(job){ var rec = addLink(job); if (rec && rec.link) setTimeout(function(){ toPortal(job, rec.link, rec.label || 'Plans'); }, 300); return rec; };",
   "W._gcAddFileLink = function(job){ return Promise.resolve(addLink(job)).then(function(rec){ if (rec && rec.link) setTimeout(function(){ toPortal(job, rec.link, rec.label || 'Plans'); }, 300); return rec; }); };   /* patch PMJANNOPOP */"),
  ("""  if (!W.confirm('Show this link to subs on the bid portal too?\\n\\n' + lbl + '\\n' + url)) return Promise.resolve(false);
  return sp({ action: 'load', keys: ['jobs'] }).then(function(r){""",
   """  return """ + SHEET % "{ title: 'Show it to subs too?', text: 'Show this link to subs on the bid portal too?\\n\\n' + lbl + '\\n' + url, choices: [{ label: '📢 Yes — on the bid portal', primary: true }], cancel: 'No, just the job' }" + """.then(function(yes){ if (!yes) return false;   /* patch PMJANNOPOP: was window.confirm() */
  return sp({ action: 'load', keys: ['jobs'] }).then(function(r){"""),
  ("""    if (!jobs.length) { alert('No bid portal jobs found (or the portal did not answer). Post the job in the bid portal first, then add the link again.'); return false; }""",
   """    if (!jobs.length) { toast('No bid portal jobs found (or the portal did not answer). Post the job in the bid portal first, then add the link again.', true); return false; }   /* patch PMJANNOPOP: was alert() */"""),
  ("""    var list = jobs.slice(0, 12), pick = W.prompt('Which bid portal job? Type the number:\\n\\n' + list.map(function(x, i){ return (i + 1) + '. ' + s(x.title) + (x.address ? ' — ' + s(x.address) : ''); }).join('\\n'), list[0].__score ? '1' : '');
    var n = parseInt(pick, 10); if (!(n >= 1 && n <= list.length)) return false;""",
   """    var list = jobs.slice(0, 12);
    return """ + SHEET % "{ title: 'Which bid portal job?', choices: list.map(function(x, i){ return { label: s(x.title) + (x.address ? ' — ' + s(x.address) : ''), value: String(i + 1), primary: i === 0 && !!list[0].__score }; }) }" + """.then(function(pick){   /* patch PMJANNOPOP: was window.prompt() */
    var n = parseInt(pick, 10); if (!(n >= 1 && n <= list.length)) return false;"""),
  ("""    return sp({ action: 'save', key: 'jobs', upsert: [j1] }).then(function(x){ if (x && x.error) { toast('Bid portal: ' + x.error, true); return false; } toast('🔗 On the bid portal: ' + s(j0.title)); return true; });
  });
}""",
   """    return sp({ action: 'save', key: 'jobs', upsert: [j1] }).then(function(x){ if (x && x.error) { toast('Bid portal: ' + x.error, true); return false; } toast('🔗 On the bid portal: ' + s(j0.title)); return true; });
  }); }); });   /* patch PMJANNOPOP: the two sheets above */
}"""),
  # Schedule → Cancel an item
  ("""  if (!W.confirm('Cancel ' + (allg ? 'all ' + ids.length + ' days of ' : '') + '“' + s(x.title) + '”? It comes off the schedule for everyone.')) return;
  saveSched([], ids).then(function(ok){ if (ok) { toast('🗑 Cancelled — off the schedule.'); openSched({}); } });""",
   """  """ + SHEET % "{ title: 'Cancel it?', text: 'Cancel ' + (allg ? 'all ' + ids.length + ' days of ' : '') + '“' + s(x.title) + '”? It comes off the schedule for everyone.', choices: [{ label: '🗑 Cancel it', danger: true }], cancel: 'Keep it' }" + """.then(function(yes){ if (!yes) return;   /* patch PMJANNOPOP: was window.confirm() */
  saveSched([], ids).then(function(ok){ if (ok) { toast('🗑 Cancelled — off the schedule.'); openSched({}); } }); });"""),
  # Texting a customer after 7 PM
  ("if (o && o.quiet && !anyway) { var yes = false; try { yes = W.confirm('It is after 7 PM (or before 7 AM). Texts to customers wait until 7:00 AM. Send it now anyway?'); } catch (e) {} if (yes) return send(to, text, pid, true); }",
   "if (o && o.quiet && !anyway) { return " + SHEET % "{ title: 'After 7 PM', text: 'It is after 7 PM (or before 7 AM). Texts to customers wait until 7:00 AM. Send it now anyway?', choices: [{ label: 'Send it now', primary: true }], cancel: 'Wait until 7 AM' }" + ".then(function(yes){ return yes ? send(to, text, pid, true) : o; }); }   /* patch PMJANNOPOP: was window.confirm() */"),
  # To-Do → ＋ Add (the person's own task) — two prompts → one sheet with both boxes
  ("""    if(addBtn){ addBtn.onclick=function(){""",
   """    if(addBtn){ addBtn.onclick=async function(){   /* patch PMJANNOPOP: async — the task is asked on the page */"""),
  ("""      var label=prompt('Add a task to your to-do list:'); if(!label||!label.trim()) return;
      var note=prompt('Any detail? (optional)','')||'';
      var who=''; try{ who=(window.meUser&&window.meUser()&&(window.meUser().name||window.meUser().role))||''; }catch(e){}
      var list=[]; try{ list=JSON.parse(localStorage.getItem('gc_office_tasks')||'[]'); }catch(e){}
      var _selfAdd""",
   """      var _a2=window._gcAsk2?await window._gcAsk2('Add a task','Add a task to your to-do list:','Any detail? (optional)'):null; if(!_a2) return;   /* patch PMJANNOPOP: were 2 window.prompt() */
      var label=_a2.a; if(!label||!label.trim()) return;
      var note=_a2.b||'';
      var who=''; try{ who=(window.meUser&&window.meUser()&&(window.meUser().name||window.meUser().role))||''; }catch(e){}
      var list=[]; try{ list=JSON.parse(localStorage.getItem('gc_office_tasks')||'[]'); }catch(e){}
      var _selfAdd"""),
  # ＋ Task for the office (a PM asking the office) — two prompts → one sheet
  ("""  window._gcOfficeAddTask = function(){
    var label=prompt('Task for the office to do:'); if(!label||!label.trim()) return;
    var note=prompt('Any detail? (optional)','')||'';""",
   """  window._gcOfficeAddTask = async function(){   /* patch PMJANNOPOP: were 2 window.prompt() */
    var _a2=window._gcAsk2?await window._gcAsk2('Task for the office','Task for the office to do:','Any detail? (optional)'):null; if(!_a2) return;
    var label=_a2.a; if(!label||!label.trim()) return;
    var note=_a2.b||'';"""),
  # a photo's ✏️ markup → Text tool
  ("""if (tool === 'text') { var t = ''; try { t = prompt('Text on the photo:') || ''; } catch (e) {} if (s(t)) { shapes.push({ t: 'text', x1: p.x, y1: p.y, c: color, text: s(t).slice(0, 60) }); paint(); } return; }""",
   """if (tool === 'text') { (window._gcSheet ? window._gcSheet({ title: 'Text on the photo', input: { value: '' }, choices: [{ label: 'Add', primary: true }] }) : Promise.resolve(null)).then(function(t){ if (s(t)) { shapes.push({ t: 'text', x1: p.x, y1: p.y, c: color, text: s(t).slice(0, 60) }); paint(); } }); return; }   /* patch PMJANNOPOP: was window.prompt() */"""),
  # 💬 a customer text → Reply from the GrayCo number
  ("""      var tx = prompt('Text ' + tidy(m.smsFrom) + ' from the GrayCo number:', ''); if (!s(tx)) return;
      send(m.smsFrom, tx, '').then(""",
   """      (W._gcSheet ? W._gcSheet({ title: 'Text ' + tidy(m.smsFrom), text: 'From the GrayCo number.', input: { value: '', lines: 3 }, choices: [{ label: '📱 Send', primary: true }] }) : Promise.resolve(null)).then(function(tx){ if (!s(tx)) return;   /* patch PMJANNOPOP: was window.prompt() */
      send(m.smsFrom, tx, '').then("""),
  ("""send(m.smsFrom, tx, '').then(function(o){ if (o && o.ok) toast('📱 Text sent to ' + tidy(m.smsFrom)); else toast(s(o && o.error) || 'Not sent.', true); });""",
   """send(m.smsFrom, tx, '').then(function(o){ if (o && o.ok) toast('📱 Text sent to ' + tidy(m.smsFrom)); else toast(s(o && o.error) || 'Not sent.', true); }); });"""),
  # RoofScout → 📱 Text the owner
  ("""  var tx = prompt('Text ' + ph + ' from the GrayCo number:', ''); if (!s(tx)) return;
  W._gcTexts.send(ph, tx, '').then(function(o){ if (o && o.ok) toast('📱 Text sent.'); else toast(s(o && o.error) || 'Not sent.', true); });""",
   """  (W._gcSheet ? W._gcSheet({ title: 'Text ' + ph, text: 'From the GrayCo number.', input: { value: '', lines: 3 }, choices: [{ label: '📱 Send', primary: true }] }) : Promise.resolve(null)).then(function(tx){ if (!s(tx)) return;   /* patch PMJANNOPOP: was window.prompt() */
  W._gcTexts.send(ph, tx, '').then(function(o){ if (o && o.ok) toast('📱 Text sent.'); else toast(s(o && o.error) || 'Not sent.', true); }); });"""),
  # 👤 Customer → 📝 Note / 📞 Log a call / ➕ New lead
  ("""    else if (a === 'note') { var t = prompt('Note about ' + name + ':'); if (t) logIt('note', t); }
    else if (a === 'logcall') { var o = prompt('Call with ' + name + ' — what happened? (e.g. "Left voicemail", "Booked estimate Tue")'); if (o) logIt('call', o, { outcome: o.slice(0, 60) }); }""",
   """    else if (a === 'note') { (W._gcSheet ? W._gcSheet({ title: '📝 Note about ' + name, input: { value: '', lines: 3 }, choices: [{ label: 'Save', primary: true }] }) : Promise.resolve(null)).then(function(t){ if (t) logIt('note', t); }); }   /* patch PMJANNOPOP: was window.prompt() */
    else if (a === 'logcall') { (W._gcSheet ? W._gcSheet({ title: '📞 Call with ' + name, text: 'What happened? (e.g. "Left voicemail", "Booked estimate Tue")', input: { value: '' }, choices: [{ label: 'Save', primary: true }] }) : Promise.resolve(null)).then(function(o){ if (o) logIt('call', o, { outcome: o.slice(0, 60) }); }); }   /* patch PMJANNOPOP: was window.prompt() */"""),
  ("""      var ttl = prompt('New lead for ' + name + ' — what do they need?', ''); if (!ttl) return;
      var L = { id: uid('LEAD'),""",
   """      (W._gcSheet ? W._gcSheet({ title: '➕ New lead for ' + name, text: 'What do they need?', input: { value: '' }, choices: [{ label: 'Add the lead', primary: true }] }) : Promise.resolve(null)).then(function(ttl){ if (!ttl) return;   /* patch PMJANNOPOP: was window.prompt() */
      var L = { id: uid('LEAD'),"""),
  ("""      try { if (W._setLeads) W._setLeads(function(prev){ return arr(prev).concat([L]); }); toast('Lead added to the Leads tab'); } catch (x4) { toast('Could not add the lead'); }
    }
    else if (a === 'portal') {""",
   """      try { if (W._setLeads) W._setLeads(function(prev){ return arr(prev).concat([L]); }); toast('Lead added to the Leads tab'); } catch (x4) { toast('Could not add the lead'); }
      });
    }
    else if (a === 'portal') {"""),
]
# the estimate drafts block lives in tools/estpdf_tail.js too (kept identical)
EST = [("""  if (!confirm('Discard the unsaved changes? The saved estimate stays as it is.')) return;
  setEst(did, { _supersededBy: s(estId), lines: [], mats: [], labor: [], discardedAt: nowIso(), discardedBy: meName() });""",
   """  return (W._gcSheet ? W._gcSheet({ title: 'Discard the changes?', text: 'Discard the unsaved changes? The saved estimate stays as it is.', choices: [{ label: 'Discard', danger: true }], cancel: 'Keep them' }) : Promise.resolve(null)).then(function(yes){ if (yes) discardDraft2(did, estId); });   /* patch PMJANNOPOP: was window.confirm() */
}
function discardDraft2(did, estId){
  setEst(did, { _supersededBy: s(estId), lines: [], mats: [], labor: [], discardedAt: nowIso(), discardedBy: meName() });""")]

def apply(fp, edits, need=True):
    t = open(fp, encoding='utf-8').read(); o = t
    for old, new in edits:
        if new in t: continue
        n = t.count(old)
        if n != 1:
            if need: raise SystemExit('PMJANNOPOP: anchor found %d times in %s: %r' % (n, os.path.basename(fp), old[:90]))
            continue
        t = t.replace(old, new)
    if t != o: open(fp, 'w', encoding='utf-8').write(t); return True
    return False

ch = apply(path, EDITS + EST)
ch = apply(os.path.join(HERE, 'estpdf_tail.js'), EST) or ch
print('PMJANNOPOP: patched' if ch else 'PMJANNOPOP: already patched')
