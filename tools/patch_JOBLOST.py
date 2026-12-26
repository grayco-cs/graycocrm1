#!/usr/bin/env python3
# patch JOBLOST (code check 12/26, fault 29): Edit Project → Status "lost" → Save took every invoice (paid ones too), every cost and
# every accounting row of the job off the lists, with no question. The rule: archive, never delete. Now it asks once, in the page, and
# only the status changes; the money records stay. The start-up sweep that took the accounting rows of lost jobs off is gone too.
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch JOBLOST' in s: print('JOBLOST: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
# 1. the save: ask first
rep('if(window._gcAD&&window._gcAD.form(j,z,function(d){De(Object.assign({},z,d))},__adE))return;const G=j.startDate',
    'if(window._gcAD&&window._gcAD.form(j,z,function(d){De(Object.assign({},z,d))},__adE))return;/* patch JOBLOST */if(window._gcLostAsk&&window._gcLostAsk(j,z,__adE))return;const G=j.startDate')
# 2. the save: only the status changes
a = s.index('{try{var _lostInvs=(window._crm&&window._crm.invoices||[]).filter('); b = s.index('ke(!1);return}', a)
assert s.count('{try{var _lostInvs=') == 1 and b - a < 1400
s = s[:a] + '{/* patch JOBLOST: invoices, costs and accounting rows stay */se("Project marked as lost \u2014 its invoices, costs and accounting records are kept"),' + s[b:]
# 3. the start-up sweep
rep('''    for(var i=0;i<lost.length;i++){ if(window._gcPurgeJobFromRegister) await window._gcPurgeJobFromRegister(lost[i].id); }
''', '''    /* patch JOBLOST: money that was paid or received stays on record, also when the job was lost \u2014 nothing is swept any more */
''')
JS = '''<script id="gc-patch-joblost">
/* patch JOBLOST (code check 12/26): setting a job to "lost" asks once, in the page, and changes only the status.
   _gcLostAsk(job, form, ev) \u2192 true = the question is open and the save must stop; "Yes" presses Save again. */
(function(){
'use strict';
var OK = {};
function n(list, pid){ return (Array.isArray(list) ? list : []).filter(function(x){ return x && x.deleted !== true && x.pid === pid; }).length; }
function pl(k, w){ return k + ' ' + w + (k === 1 ? '' : 's'); }
window._gcLostAsk = function(job, form, ev){
  if (!job || !form || String(form.status) !== 'lost' || String(job.status) === 'lost') return false;
  if (OK[job.id] && Date.now() - OK[job.id] < 20000) { delete OK[job.id]; return false; }
  if (typeof window._gcFoAsk !== 'function') return false;
  var btn = ev && (ev.currentTarget || ev.target), c = window._crm || {}, iv = n(c.invoices, job.id), ex = n(c.expenses, job.id);
  window._gcFoAsk('Mark \u201c' + (job.name || 'this job') + '\u201d as lost?\\n\\n' + (iv || ex ? 'Its records stay: ' + pl(iv, 'invoice') + ' and ' + pl(ex, 'cost') + '. An invoice the customer should not pay any more is voided on the Invoices page.' : 'Nothing is deleted.') + ' You can set the job back to active at any time.', '\u2714 Mark as lost').then(function(yes){
    if (!yes) return;
    OK[job.id] = Date.now();
    setTimeout(function(){ try { if (btn && btn.isConnected) btn.click(); } catch (e) {} }, 60);
  });
  return true;
};
})();
</script>
'''
rep('<script id="gc-patch-tentpost">', JS + '<script id="gc-patch-tentpost">')
open(P, 'w', encoding='utf-8').write(s); print('JOBLOST: patched')
