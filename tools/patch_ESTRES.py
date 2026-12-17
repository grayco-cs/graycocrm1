#!/usr/bin/env python3
r"""Idempotent patch ESTRES (owner 12/17: "the estimator only does commercial estimates" — coordinator: hide the remaining estimator
pickers on residential leads and jobs for non-admins, show "Estimator only does commercial"; admins can still pick one).

In index.html:
  1. a new <script id="gc-patch-estres"> right after the DUPJOB2 block: window._gcEstPick = { NOTE, admin(), commercial(rec),
     onlyEst(name), filter(names, rec, keep) } — by ROLE (window._gcPickRoles.onlyEstimator via window._gcOnlyEstimator), never a name.
     filter(): an admin, or a commercial lead / job → the list unchanged; otherwise the Estimator-only people are left out (the name
     already on the record stays, so nothing a person set is dropped).
  2. the 📋 lead drawer's "Assigned to" picker: a residential lead, not an admin → no Estimator-only names + the note.
  3. the 📢 bid portal form's 📐 Estimator picker (portform): a residential lead / job, not an admin → a locked picker that says
     "Estimator only does commercial" (keeps the name already there).
  4. the Estimate Builder's Estimator picker (the job's estimator comes from it): Job type not Commercial, not an admin → no
     Estimator-only names (+ the note as the picker's hint).
Usage: python3 tools/patch_ESTRES.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_ESTRES__ */'
if MARK in src:
    print('ESTRES: already patched'); sys.exit(0)

def once(s, old, new, what):
    n = s.count(old); assert n == 1, ('ESTRES anchor count != 1', what, n)
    return s.replace(old, new)

HELPER = '<script id="gc-patch-estres">\n' + MARK + r'''
/* window._gcEstPick — the Estimator role is commercial only (owner 12/17); an admin may still pick one on any record */
(function(){
var W = window; if (W._gcEstPick) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function admin(){ try { if (W._gcBidRole && W._gcBidRole.admin) return !!W._gcBidRole.admin(); } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function commercial(r){
  if (!r) return false;
  if (r.isCommercial === true || r.commercial === true) return true;
  if (/commercial|industrial|government|municipal|tenant|\bti\b|new construction/i.test([r.type, r.jobType, r.projectType, r.leadKind, r.kind].map(s).join(' '))) return true;
  try { if (W._gcBidRole && W._gcBidRole.isBid && W._gcBidRole.isBid(r)) return true; } catch (e) {}
  return false;
}
function userOf(n){ try { if (typeof W._gcUserOf === 'function') { var u = W._gcUserOf(n); if (u) return u; } } catch (e) {} var t = low(n); return ((W._crm && W._crm.users) || []).filter(function(u){ return u && (low(u.name) === t || low(u.email) === t); })[0] || null; }
function onlyEst(n){ var u = typeof n === 'object' ? n : userOf(n); if (!u) return false; try { if (typeof W._gcOnlyEstimator === 'function') return !!W._gcOnlyEstimator(u); } catch (e) {} try { return !!(W._gcPickRoles && W._gcPickRoles.onlyEstimator(u)); } catch (e) { return false; } }
function filter(names, rec, keep){
  names = Array.isArray(names) ? names : [];
  if (admin() || commercial(rec)) return names;
  var k = low(keep);
  return names.filter(function(n){ var nm = typeof n === 'object' && n ? (n.name || n.email) : n; return (k && low(nm) === k) || !onlyEst(n); });
}
W._gcEstPick = { NOTE: 'Estimator only does commercial', admin: admin, commercial: commercial, onlyEst: onlyEst, filter: filter };
})();
</script>'''

# 1. the helper, right after the DUPJOB2 block
a = src.index('W._gcCanEstUser = canEstUser; W._gcOnlyEstimator = function(u)')
b = src.index('</script>', a) + len('</script>')
src = src[:b] + '\n' + HELPER + src[b:]

# 2. the lead drawer's "Assigned to" picker
src = once(src, "  var ppl = people();\n  var pst = p && p.jobId",
"  var ppl = people(), _estNote = '';\n  try { if (W._gcEstPick && !adm) { var _pf = W._gcEstPick.filter(ppl, l, a); if (_pf.length < ppl.length) _estNote = W._gcEstPick.NOTE + ' — a PM or an admin takes this residential lead.'; ppl = _pf; } } catch (e) {}   /* patch ESTRES */\n  var pst = p && p.jobId", 'drawer ppl')
src = once(src, """ leads</option>'; }).join('') + '</select>' + (adm || canAssignAll() || isEstimatorMe() ? '' : '<span class="note">An admin, the office or the estimator assigns leads.</span>')""",
""" leads</option>'; }).join('') + '</select>' + (_estNote ? '<span class="note" data-estpick="1">' + esc(_estNote) + '</span>' : '') /* patch ESTRES */ + (adm || canAssignAll() || isEstimatorMe() ? '' : '<span class="note">An admin, the office or the estimator assigns leads.</span>')""", 'drawer note')

# 3. the bid portal form's Estimator picker (portform)
a = src.index('<script id="gc-patch-portform">'); b = src.index('</script>', a)
blk = src[a:b]
blk = once(blk, """  function sel(id, kind, cur, dis){
    var l = people(kind, cur);""",
"""  function sel(id, kind, cur, dis){
    /* patch ESTRES: a residential lead / job — the Estimator picker is locked for everyone but an admin */
    var _rec = (st.c && (st.c.p || st.c.l)) || st.J || null;
    if (kind === 'est' && _rec && W._gcEstPick && !W._gcEstPick.admin() && !W._gcEstPick.commercial(_rec)) return '<select id="' + id + '" data-pf="est" data-estpick="1" disabled title="' + esc(W._gcEstPick.NOTE) + '"><option value="' + esc(cur) + '" selected>' + (cur ? esc(cur) + ' — ' : '') + esc(W._gcEstPick.NOTE) + '</option></select>';
    var l = people(kind, cur);""", 'portform sel')
src = src[:a] + blk + src[b:]

# 4. the Estimate Builder's Estimator picker
src = once(src, "    if(!out.length) out=window._gcOwnerNames?window._gcOwnerNames():[];\n    return out;",
"""    if(!out.length) out=window._gcOwnerNames?window._gcOwnerNames():[];
    try{ if(window._gcEstPick){ var _t=document.getElementById('ej-type'), _s=document.getElementById('ej-est'), _all=out.length;   /* patch ESTRES: Job type not Commercial → no Estimator-only names (an admin still picks anyone) */
      out=window._gcEstPick.filter(out, { type: _t ? _t.value : '' }, _s ? _s.value : '');
      if(_s) _s.title = out.length < _all ? window._gcEstPick.NOTE + ' (Job type: Commercial lists the Estimator)' : ''; } }catch(e){}
    return out;""", 'builder list')

open(path, 'w', encoding='utf-8').write(src)
print('ESTRES: patched')
