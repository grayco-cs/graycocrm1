#!/usr/bin/env python3
"""TEXTJOB (owner 12/23: "If I type in a new lead or appointment in my Grayco text … making the job on our system" · "we can also text notes, a
photo, screenshot or link … when we make the estimate in the job we can also see the notes we made and descriptions").
The server makes the job (netlify/functions/_lib/textjob.js). On the page:
  1. 📝 Notes on this job on the estimate, read only (tools/jobnotes_block.js): the simple builder (tools/quickest_tail.js) and the full one.
  2. A photo / file texted for a lead with no job is on the lead (its files go with it when it becomes a job).
  3. A job made from the text: when the lead gets its PM / estimator, the job gets them too (only when it has none).
  4. A lead's texted note says "Texted in by …", not "E-mail from …".
Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
rd = lambda f: open(f, encoding='utf-8', newline='').read()
t = rd(p); n = 0; q = os.path.join(here, 'quickest_tail.js'); qt = rd(q); q0 = qt
def die(m): sys.exit('TEXTJOB: %s not found' % m)
def one(a, b, mark, what):
    global t, n
    if mark in t: return
    if t.count(a) != 1: die('%s (%d)' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
# 1. the block, before the simple builder; the builders draw it
HEAD = '<script id="gc-patch-quickest">'; ID = '<script id="gc-patch-jobnotes">'; blk = rd(os.path.join(here, 'jobnotes_block.js')).strip()
if ID in t:
    i = t.index(ID) + len(ID); e = t.index('</script>', i)
    if t[i:e].strip() != blk: t = t[:i] + '\n' + blk + '\n' + t[e:]; n += 1
else:
    if t.count(HEAD) != 1: die('the simple builder')
    t = t.replace(HEAD, ID + '\n' + blk + '\n</script>\n' + HEAD); n += 1
QA = """autocomplete="off" value="' + esc(st.nc.address) + '">' : '') + '</div>' +\n"""
QB = QA + """    (W._gcJobNotes && (st.pid || st.leadId) ? W._gcJobNotes.html(st.pid, st.leadId) : '') +   /* patch TEXTJOB: 📝 Notes on this job (read only) */\n"""
if 'patch TEXTJOB: 📝 Notes on this job' not in qt:
    if qt.count(QA) != 1: die('the job picker of the simple builder')
    qt = qt.replace(QA, QB)
one(QA, QB, 'patch TEXTJOB: 📝 Notes on this job (read only)', 'the job picker in index.html')
A = "  try { if (W._gcEstSimple) W._gcEstSimple.paint(); } catch (e) { warn(e); }   /* patch ESTSIMPLE */\n"
one(A, A + "  try { if (W._gcJobNotes) W._gcJobNotes.paintBuilder(noteOf()); } catch (e) { warn(e); }   /* patch TEXTJOB: 📝 Notes on this job */\n", 'W._gcJobNotes.paintBuilder(noteOf())', "the full builder's bar")
A = "/* the builder's bar (patch RP's #gc-est-bar) */\nfunction paintBar(){\n"
one(A, "/* patch TEXTJOB: the job / lead of the open estimate, also before its first save */\nfunction noteOf(){ var r = curRec() || {}, m = M.sess || {}; return { pid: s(r.pid) || s(m.pid), leadId: s(r.leadId) || s(m.leadId) }; }\n" + A, 'function noteOf(){', "the full builder's bar")
# 2. texted files on the lead — in the SAME change as its texted words (two changes in a row: the second one was made from the old list and lost the words)
A = "return l && s(l.notes).indexOf(lineL(n)) < 0; });\n      if (need.length) W._setLeads("
B = """return l && (s(l.notes).indexOf(lineL(n)) < 0 || lacks(l, n).length); });
      if (need.length) W._setLeads("""
one("    if (forLead.length && typeof W._setLeads === 'function') { var need = forLead", """    /* patch TEXTJOB: a photo / file texted for a lead → on the lead (kept as a person's own file: it goes to the job with the lead) */
    var lacks = function(l, n){ return (Array.isArray(n.files) ? n.files : []).filter(function(f){ return f && s(f.ref) && !(Array.isArray(l.docs) ? l.docs : []).some(function(d){ return d && s(d.ref) === s(f.ref); }); }); };
    if (forLead.length && typeof W._setLeads === 'function') { var need = forLead""", 'patch TEXTJOB: a photo / file texted for a lead', 'textNotes')
one(A, B, B, "textNotes' need")
A = "var add = need.filter(function(n){ return l && s(l.id) === s(n.leadId) && s(l.notes).indexOf(lineL(n)) < 0; }); if (!add.length) return l;\n        return Object.assign({}, l, { notes: (s(l.notes) ? s(l.notes) + '\\n' : '') + add.map(lineL).join('\\n'), contactedAt: l.contactedAt || add[0].at, updatedAt: new Date().toISOString() }); }); }); }\n"
B = """var mineN = need.filter(function(n){ return l && s(l.id) === s(n.leadId); }), add = mineN.filter(function(n){ return s(l.notes).indexOf(lineL(n)) < 0; }), docs = null;
        mineN.forEach(function(n){ var f0 = lacks(docs ? { docs: docs } : l, n); if (f0.length) docs = (docs || (Array.isArray(l.docs) ? l.docs : [])).concat(f0.map(function(f){ return { ref: f.ref, name: s(f.name), type: s(f.type), size: f.size || 0, hash: s(f.hash), kind: 'other', addedBy: s(n.by), addedAt: s(n.at), via: 'text' }; })); });
        if (!add.length && !docs) return l;
        return Object.assign({}, l, add.length ? { notes: (s(l.notes) ? s(l.notes) + '\\n' : '') + add.map(lineL).join('\\n'), contactedAt: l.contactedAt || add[0].at } : {}, docs ? { docs: docs } : {}, { updatedAt: new Date().toISOString() }); }); }); }
"""
one(A, B, 'mineN.forEach(function(n){ var f0 = lacks(', "textNotes' lead change")
A = "var forLead = all0.filter(function(n){ return !n.pid && n.leadId; });"
one(A, "var forLead = all0.filter(function(n){ return n.leadId && (!n.pid || (Array.isArray(n.files) && n.files.length)); });   /* patch TEXTJOB: a file also when the lead just became a job */", 'a file also when the lead just became a job', "textNotes' leads")
# GrayCo Photos: a cheap "anything newer?" for the notes panel (reads the list only when its stamp moved)
A = "records: function(){ return PH.all(); }, messages: function(){ return CH.all(); }"
one(A, "records: function(){ return PH.all(); }, pullPhotos: function(){ return PH.load().then(function(){ return PH.pull(); }); } /* patch TEXTJOB */, messages: function(){ return CH.all(); }", 'pullPhotos: function(){', 'GrayCo Photos')
# 3. the job made from the text takes the lead's PM / estimator
A = "function createJob(id){\n  var l = findLead(id); if (!l) return Promise.reject(new Error('Lead not found.'));\n"
B = """/* patch TEXTJOB: the job a staff text made for this lead has no PM yet → the lead's PM / estimator (never over one that is there) */
function fillJob(leadId){
  var l = findLead(leadId); if (!l) return Promise.resolve(false);
  var on = function(p){ return p && s(p.createdVia) === 'staff text' && s(p.leadId) === s(l.id) && !p.deleted && ((s(l.pm) && !s(p.pm)) || (s(l.estimator) && !s(p.estimator))); };
  if (!projects().some(on)) return Promise.resolve(false);
  return setList('_setProjects', function(list){ var k = 0; list = list.map(function(p){ if (!on(p)) return p; k++; return stamp(Object.assign({}, p, s(p.pm) || !s(l.pm) ? {} : { pm: l.pm, pmEmail: s(l.pmEmail) }, s(p.estimator) || !s(l.estimator) ? {} : { estimator: l.estimator })); }); return k ? list : null; });
}
"""
one(A, B + A, 'patch TEXTJOB: the job a staff text made', 'createJob')
A = "return patchLead(lead.id, function(x){ x.pid = _have.id; x.inboxState = 'job'; }).then(function(){ return { ok: true, pid: _have.id, existed: true, lead: lead }; });"
one(A, A.replace(".then(function(){ return {", ".then(function(){ return fillJob(lead.id); }).then(function(){ return {"), 'return fillJob(lead.id); })', "the lead's own job")
one("  assign: assign, dismiss: dismiss, merge: merge, createJob: createJob, openTakeoff: openTakeoff, publish: publish,\n", "  assign: assign, dismiss: dismiss, merge: merge, createJob: createJob, fillJob: fillJob /* patch TEXTJOB */, openTakeoff: openTakeoff, publish: publish,\n", 'fillJob: fillJob /* patch TEXTJOB */', '_gcLeadInbox')
A = "  if (had) { patchLead(id, { pid: had.id, inboxState: 'job' }); return Promise.resolve(log({ linked: had.id })); }\n"
one(A, A.replace("inboxState: 'job' }); return", "inboxState: 'job' }); try { W._gcLeadInbox.fillJob(id); } catch (e) {} /* patch TEXTJOB: its PM too */ return"), 'try { W._gcLeadInbox.fillJob(id); }', 'the GOOD lead with a job')
# 4. a texted note is not an e-mail
A = "  var who = m.dir === 'out' ? '✉️ E-mail to ' + nm : '✉️ E-mail from ' + (s(f.name) || nm);\n"
one(A, A + "  if (s(m.kind) === 'note' && /text/i.test(s(m.via))) who = '📱 Texted in by ' + (s(f.name) || 'staff');   /* patch TEXTJOB */\n", "who = '📱 Texted in by '", "the lead's activity")
if qt != q0: open(q, 'w', encoding='utf-8', newline='').write(qt); n += 1
if not n: print('TEXTJOB: already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8', newline='').write(t); print('TEXTJOB: %d changes' % n)
