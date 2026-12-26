#!/usr/bin/env python3
# patch APPTKEEP (code check 12/26, faults 30 + 31): on the phone, changing only the time of an inspection, a meeting or a site visit
# saved it as "Estimate — <customer>" (or as work). Now an edit changes only what the person changed: type, kind, name, address, lead
# and person stay. An inspection moved or cancelled there is moved / archived in the job's 📋 Inspections list too (before: only the
# schedule row moved, and it jumped back to the old day).
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch APPTKEEP' in s: print('APPTKEEP: already patched'); sys.exit(0)
a0 = s.index("var APPT_KINDS = ['Estimate', 'Site visit'"); a0 = s.rindex('<script', 0, a0); b0 = s.index('</script>', a0); B = s[a0:b0]   # the My Schedule block only
def rep(a, b):
    global B
    assert B.count(a) == 1, (B.count(a), a[:90])
    B = B.replace(a, b)
rep("if (/appoint|inspect|meeting|walk|estimate/i.test(s(x.type) + ' ' + s(x.apptKind))) return '📅';", "if (/appoint|inspect|meeting|walk|estimate|visit/i.test(s(x.type) + ' ' + s(x.apptKind))) return '📅';")
rep("    var ak = s(it.apptKind) || (APPT_KINDS.filter(function(k){ return new RegExp('^' + k, 'i').test(s(it.title)); })[0]) || 'Estimate';\n",
    "    var ak = isNew ? 'Estimate' : apptKnown(it);   /* patch APPTKEEP: an item with no known kind keeps its own name */\n")
rep("    h += '<label>What</label><div", "    h += '<label>What' + (isNew ? '' : ' <small>(it keeps its name unless you tap another one)</small>') + '</label><div")
rep("    var aerr = apptCheck(af); if (aerr) return err(o, aerr);\n", "    var aerr = x && !w && !s(x.pid) && !s(x.leadId) ? '' : apptCheck(af); if (aerr) return err(o, aerr);   /* patch APPTKEEP: an office meeting has no job */\n")
rep("vendor: vend, assignee: vend, subId: sub ? s(sub.id) : '', address: s(p && p.address), po:", "vendor: vend, assignee: vend, subId: sub ? s(sub.id) : '', address: x && s(x.pid) === pid && s(x.address) ? s(x.address) : s(p && p.address), po:")
rep("pid: pid, type: 'work', title: task,", "pid: pid, type: (x && s(x.type)) || 'work', title: task,")
rep("  up = arr(up); var rm = {}; arr(rmIds).forEach(", """  up = arr(up); inspFollow(up, arr(rmIds));   /* patch APPTKEEP */
  var rm = {}; arr(rmIds).forEach(""")
rep("function saveSched(up, rmIds){\n", """/* patch APPTKEEP: an inspection's day and time live in the job's 📋 Inspections list — every phone save that moves or cancels its schedule
   row (My Schedule and the job's own schedule page) moves / archives it there first */
function inspFollow(up, ids){
  try {
    var cur = function(id){ return arr(C().schedule).filter(function(y){ return y && s(y.id) === s(id); })[0]; }, I = W._gcInsp2;
    up.forEach(function(x){
      var o = cur(x.id), r = o && inspRow(o); if (!r) return;
      if (dayOf(o) === dayOf(x) && t24(o.time) === t24(x.time) && t24(o.endTime) === t24(x.endTime)) return;
      I.reschedule(r.pid, r.id, { date: dayOf(x), from: t24(x.time), to: t24(x.endTime), note: 'moved on the phone schedule' });
    });
    ids.forEach(function(id){ var o = cur(id), r = o && inspRow(o); if (r && I.archive) I.archive(r.pid, r.id, 'cancelled on the phone schedule'); });
  } catch (e) { warn(e); }
}
function saveSched(up, rmIds){
""")
rep("function apptRec(f, x, base, me, at, all){\n", """/* patch APPTKEEP: the kind an item already has ('' = none of ours) · the same customer / job as before · an inspection's own record */
function apptKnown(x){ var k = low(x.apptKind) || low(x.type); return APPT_KINDS.filter(function(a){ return low(a) === k; })[0] || APPT_KINDS.filter(function(a){ return low(x.title).indexOf(low(a)) === 0; })[0] || ''; }
function apptSame(x, w){ return w === (s(x.pid) ? 'j:' + s(x.pid) : s(x.leadId) ? 'l:' + s(x.leadId) : s(x.customer) ? 'new' : ''); }
function inspRow(x){
  var id = s(x.insId) || (/^SCH_INS_/.test(s(x.id)) ? s(x.id).slice(8) : ''), I = W._gcInsp2; if (!id || !s(x.pid) || !I || !I.list) return null;
  try { return arr(I.list(s(x.pid), true)).filter(function(r){ return r && s(r.id) === id; }).map(function(r){ return { id: s(r.id), pid: s(x.pid) }; })[0] || null; } catch (e) { return null; }
}
function apptRec(f, x, base, me, at, all){
""")
rep("  if (!x) { rec.by = me; rec.createdBy = me; rec.createdAt = at; }\n  return rec;", """  if (!x) { rec.by = me; rec.createdBy = me; rec.createdAt = at; }
  else {   /* patch APPTKEEP: only what the person changed */
    var same = apptSame(x, w), known = apptKnown(x);
    if (!s(f.ak) || s(f.ak) === known) { rec.type = x.type; if (x.apptKind === undefined) delete rec.apptKind; else rec.apptKind = x.apptKind; if (same || !known || low(x.title).indexOf(low(known)) !== 0) rec.title = x.title; }
    if (same) { rec.pid = s(x.pid); rec.leadId = s(x.leadId); if (w !== 'new') { rec.address = s(x.address) || rec.address; if (x.customer !== undefined) rec.customer = x.customer; } if (x.companyId) rec.companyId = x.companyId; }
    if (!s(x.assignee) && (!s(f.for) || s(f.for) === me)) rec.assignee = s(x.assignee);
  }
  return rec;""")
s = s[:a0] + B + s[b0:]
open(P, 'w', encoding='utf-8').write(s); print('APPTKEEP: patched')
