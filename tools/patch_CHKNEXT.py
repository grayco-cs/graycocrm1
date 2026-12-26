#!/usr/bin/env python3
"""patch CHKNEXT (code check 12/25, saving 13): two people approving payroll on two computers never give out the same check number.
  python3 tools/patch_CHKNEXT.py [index.html]

The next check number was a plain number in the payroll settings, and a computer that already had one never took the newer one from
the cloud: the second computer started at 1001 again. Now both approvals start after the highest number on any payroll run and the
highest counter known, and the larger counter wins when settings are merged or saved. A number typed in Payroll settings (a new
check book, also a lower one) is stamped and wins until a newer one is typed.
Past payroll typed from old paystubs (paystub-entry, entered by hand, not booked) never moves the counter: those are old check books.
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch CHKNEXT'
EDITS = [   # (what, times, old, new)
 ('the counter', 1,
r"""var _set=null;
async function settings(){
  if(_set) return _set;
""",
r"""/* patch CHKNEXT: the next check number — the larger counter wins, unless a person typed a newer one (nextCheckSetAt) */
window._gcCheckCounter={
  newer:function(a,b){ a=a||{}; b=b||{}; var x=String(a.nextCheckSetAt||''), y=String(b.nextCheckSetAt||''), n=function(o){ return parseInt(o.nextCheckNo,10)||0; }, w=x!==y?(x>y?a:b):(n(b)>n(a)?b:a), o={ nextCheckNo:n(w)||n(a)||n(b)||1001 }; if(w.nextCheckSetAt) o.nextCheckSetAt=w.nextCheckSetAt; return o; },
  /* after the highest number already on a run (runs approved before a typed number do not count; a bank reference is not a check number) */
  next:function(set,runs){ var at=String((set||{}).nextCheckSetAt||''), no=parseInt((set||{}).nextCheckNo,10)||1001;
    (Array.isArray(runs)?runs:[]).forEach(function(r){ if(!r||(at&&String(r.approvedAt||'')<at)) return; (r.lines||[]).forEach(function(L){ var c=L&&String(L.checkNo==null?'':L.checkNo).trim(); if(/^\d{1,6}$/.test(c||'')&&+c>=no) no=+c+1; }); });
    return no; },
  from:async function(set,runs){ var st=null; try{ st=await window.idbGet('payrollSettings'); }catch(e){} Object.assign(set, window._gcCheckCounter.newer(set, st&&typeof st==='object'?st:null)); return window._gcCheckCounter.next(set,runs); }
};
var _set=null;
async function settings(){
  if(_set) return _set;
"""),
 ('save', 1,
r"""async function saveSettings(s){ _set=Object.assign({},SET_DEFAULT,s||{}); await put(K_SET,_set); return _set; }
""",
r"""async function saveSettings(s){ var was=null; try{ was=await get(K_SET); }catch(e){} _set=Object.assign({},SET_DEFAULT,s||{}); Object.assign(_set, window._gcCheckCounter.newer(_set, was)); await put(K_SET,_set); return _set; }   /* patch CHKNEXT */
"""),
 ('payroll screen', 1,
r"""  var set=await P.settings();
  var no=n2(set.nextCheckNo)||1001;
""",
r"""  var set=await P.settings();
  var no=await window._gcCheckCounter.from(set, all);   /* patch CHKNEXT */
"""),
 ('approvals', 1,
r"""      var no = n2(set.nextCheckNo)||1001;
""",
r"""      var no = await window._gcCheckCounter.from(set, runs);   /* patch CHKNEXT */
"""),
 ('typed', 1,
r"""    await P.saveSettings(out); alert('Payroll settings saved.'); render();   /* patch AUTO-PAYWEEK */
""",
r"""    if(n2(out.nextCheckNo)!==n2(s.nextCheckNo)) out.nextCheckSetAt=new Date().toISOString();   /* patch CHKNEXT */
    await P.saveSettings(out); alert('Payroll settings saved.'); render();   /* patch AUTO-PAYWEEK */
"""),
 ('merge', 1,
r"""      /* a plain value on both sides: this computer's stays */
    });
    return o;
""",
r"""      /* a plain value on both sides: this computer's stays */
    });
    if(key === 'payrollSettings' && window._gcCheckCounter && local.nextCheckNo && inc.nextCheckNo) Object.assign(o, window._gcCheckCounter.newer(local, inc));   /* patch CHKNEXT */
    return o;
"""),
]
MARK2 = '/* CHKNEXT 2'
MORE = [   # on top of EDITS (also for a page that already has them)
 ('past payroll', 1,
r"""  next:function(set,runs){ var at""",
r"""  /* CHKNEXT 2: past payroll typed from old paystubs keeps the old check book's numbers: it never moves the counter */
  past:function(x){ return !!x&&(x.source==='paystub-entry'||x.enteredManually===true||x.noBooks===true); },
  next:function(set,runs){ var at"""),
 ('skip a run', 1, r"""if(!r||(at&&String(r.approvedAt||'')<at)) return;""", r"""if(!r||window._gcCheckCounter.past(r)||(at&&String(r.approvedAt||'')<at)) return;"""),
 ('skip a line', 1, r"""(r.lines||[]).forEach(function(L){ var c=L&&String""", r"""(r.lines||[]).forEach(function(L){ if(window._gcCheckCounter.past(L)) return; var c=L&&String"""),
]
src = open(path, encoding='utf-8', newline='').read()
todo = [e for m, e in ((MARK, EDITS), (MARK2, MORE)) if m not in src]
if not todo:
    print('already patched'); sys.exit(0)
for edits in todo:
    for name, want, old, new in edits:
        n = src.count(old)
        if n != want: sys.exit('CHKNEXT: "%s" found %d times, expected %d — nothing written' % (name, n, want))
        src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: CHKNEXT')
