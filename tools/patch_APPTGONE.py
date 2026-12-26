#!/usr/bin/env python3
# patch APPTGONE (code check 12/26, fault 35): an appointment lives on the schedule AND on its lead. Cancelled or moved on the phone, only
# the schedule row changed, so the job went on showing the old day and the lead still counted as booked. Now the lead follows.
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch APPTGONE' in s: print('APPTGONE: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
rep("      SAVES++; HC.k = null; later(repaint, 300);\n      return true;", "      SAVES++; HC.k = null; later(repaint, 300);\n      leadAppt(up, rm);   /* patch APPTGONE */\n      return true;")
rep("function saveSched(up, rmIds){\n", """/* patch APPTGONE: the lead that carries this appointment (apptSchedId): cancelled → not booked any more, with a line in its history; moved → the new day */
function leadAppt(up, rm){
  try {
    arr(C().leads).forEach(function(l0){
      var id = s(l0 && l0.apptSchedId); if (!id) return;
      var x = up.filter(function(y){ return s(y.id) === id; })[0], gone = !!rm[id], t = x ? t24(x.time) : '';
      if (!gone && (!x || (dayOf(x) === s(l0.apptDate).slice(0, 10) && t === s(l0.apptTime)))) return;
      var at = nowIso(), me = myName(), act = gone ? '📅 Appointment cancelled (' + s(l0.apptDate).slice(0, 10) + (s(l0.apptTime) ? ' ' + t12(l0.apptTime) : '') + ')' : '📅 Appointment moved to ' + dayOf(x) + (t ? ' ' + t12(t) : '');
      var ch = function(l){
        var f = gone ? { apptDate: '', apptTime: '', apptSetAt: '', apptSchedId: '' } : { apptDate: dayOf(x), apptTime: t }, fe = Object.assign({}, l._fe);
        Object.keys(f).forEach(function(k){ l[k] = f[k]; fe[k] = { v: f[k], at: at, by: me }; }); l._fe = fe; l.updatedAt = at;
        l.activity = arr(l.activity).concat([{ id: 'APPT_' + at, type: 'appointment', text: act, at: at, by: me }]).slice(-200); return l;
      };
      if (W._gcLeadsHub && typeof W._gcLeadsHub.patchLead === 'function') { W._gcLeadsHub.patchLead(s(l0.id), function(l){ ch(l); }); return; }
      if (typeof W._setLeads === 'function') W._setLeads(function(prev){ return arr(prev).map(function(l){ return l && s(l.id) === s(l0.id) ? ch(Object.assign({}, l)) : l; }); });
    });
  } catch (e) { warn(e); }
}
function saveSched(up, rmIds){
""")
open(P, 'w', encoding='utf-8').write(s); print('APPTGONE: patched')
