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
one(A, A + "  try { if (W._gcJobNotes) W._gcJobNotes.paintBuilder(curRec()); } catch (e) { warn(e); }   /* patch TEXTJOB: 📝 Notes on this job */\n", 'W._gcJobNotes.paintBuilder(curRec())', "the full builder's bar")
# 2. texted files on the lead
A = "contactedAt: l.contactedAt || add[0].at, updatedAt: new Date().toISOString() }); }); }); }\n"
B = """contactedAt: l.contactedAt || add[0].at, updatedAt: new Date().toISOString() }); }); }); }
    /* patch TEXTJOB: a photo / file texted for a lead → on the lead (kept as a person's own file: it goes to the job with the lead) */
    var filesL = all0.filter(function(n){ return n.leadId && Array.isArray(n.files) && n.files.length; });
    if (filesL.length && typeof W._setLeads === 'function') { var lacks = function(l, n){ return n.files.filter(function(f){ return f && s(f.ref) && !(Array.isArray(l.docs) ? l.docs : []).some(function(d){ return d && s(d.ref) === s(f.ref); }); }); };
      var needF = filesL.filter(function(n){ var l = leadsL.find(function(x){ return x && s(x.id) === s(n.leadId); }); return l && lacks(l, n).length; });
      if (needF.length) W._setLeads(function(prev){ return (prev || []).map(function(l){ var mineF = needF.filter(function(n){ return l && s(l.id) === s(n.leadId); }); if (!mineF.length) return l;
        var docs = (Array.isArray(l.docs) ? l.docs : []).slice(); mineF.forEach(function(n){ lacks({ docs: docs }, n).forEach(function(f){ docs.push({ ref: f.ref, name: s(f.name), type: s(f.type), size: f.size || 0, hash: s(f.hash), kind: 'other', addedBy: s(n.by), addedAt: s(n.at), via: 'text' }); }); });
        return Object.assign({}, l, { docs: docs, updatedAt: new Date().toISOString() }); }); }); }
"""
one(A, B, 'patch TEXTJOB: a photo / file texted for a lead', 'textNotes')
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
