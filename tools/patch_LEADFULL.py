#!/usr/bin/env python3
"""patch LEADFULL (night test 12/28): the estimator opens a bid lead, presses 📐 Start estimate and then "🧮 Open the full estimate builder instead": an empty
"New estimate" comes up — job name, GC, phone, address and due date all have to be typed again although the lead has them. Now they are filled in.
Second: the PM typed the address on the quick estimate ("Location") of a job that has none; the job stayed without an address (no map, no visit address, the
super cannot find it). Now a job without an address takes the one on its estimate; an address on the job is never changed.
index.html and its word-for-word copy tools/quickest_tail.js.   python3 tools/patch_LEADFULL.py [index.html]   a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
BOTH = [("var c1 = { pid: st.pid, lid: st.leadId }; close();", "var c1 = { pid: st.pid, lid: st.leadId }, L1 = leadById(st.leadId) || {}, o1 = st.overview || {}; close();   /* patch LEADFULL */"),
        ("W._gcEST3.newEst(c1.pid, { full: true, leadId: c1.lid });", "W._gcEST3.newEst(c1.pid, { full: true, leadId: c1.lid, name: s(o1.project) || s(L1.name), client: s(o1.to) || s(L1.dueToCompany) || s(L1.client) || s(L1.contactName) || s(L1.contact), address: s(o1.location) || s(L1.address), phone: s(L1.phone), due: s(L1.bidDue).slice(0, 10) });"),
        ("  put(e); st.id = e.id; st.dirty = false; st.unrem = false; keepHere(null);\n",
         "  put(e); st.id = e.id; st.dirty = false; st.unrem = false; keepHere(null);\n"
         "  try { var adr = s(((e.quick || {}).overview || {}).location), jb = adr && s(e.pid) && W._gcAut && W._gcAut.proj ? W._gcAut.proj(e.pid) : null; if (jb && !s(jb.address) && !s(jb.jobAddress)) W._gcAut.saveProject(e.pid, function(q){ if (s(q.address) || s(q.jobAddress)) return false; q.address = adr; }); } catch (x) { warn(x); }   /* patch LEADFULL: a job without an address takes the estimate's */\n")]
BOTH += [("to: s(p && p.client) || s(lead && (lead.", "to: s(p && p.client) || s(lead && lead.dueToCompany) /* patch LEADFULL: a bid goes to the GC */ || s(lead && (lead.")]
PAGE = [("['ej-cphone', ctx.phone]].forEach(function(f){ var el", "['ej-cphone', ctx.phone], ['ej-due', ctx.due] /* patch LEADFULL */].forEach(function(f){ var el")]
def run(path, R):
    s = open(path, encoding='utf-8').read()
    if 'patch LEADFULL' in s: print('already patched ' + os.path.basename(path)); return
    for a, b in R:
        if s.count(a) != 1: sys.exit('LEADFULL: found ' + str(s.count(a)) + ' times in ' + path + ': ' + a[:90])
        s = s.replace(a, b)
    open(path, 'w', encoding='utf-8').write(s); print('patched ' + os.path.basename(path))
run(F, BOTH + PAGE); run(os.path.join(H, 'quickest_tail.js'), BOTH)
