#!/usr/bin/env python3
"""patch PAYTODO — owner 12/7: "Stop this payroll alert just make it a todo I don't want it field or desk".
No red PAYROLL NEEDS YOU bar and no bell line on phone or desktop; admins get one To-Do line instead."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
if 'patch PAYTODO' in t:
    print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80])
    t = t.replace(a, b)
rep("if(show && _sn && Date.now()<_sn.until && PENDING<=_sn.n) show=false; }catch(_e){}",
    "if(show && _sn && Date.now()<_sn.until && PENDING<=_sn.n) show=false; }catch(_e){}\n    show=false;   /* patch PAYTODO: no red bar on phone or desktop — a To-Do line instead */")
rep("try{ if(PENDING>0 && P.isAdmin() && !(window._gcCo",
    "try{ if(false /* patch PAYTODO: not in the bell either */ && PENDING>0 && P.isAdmin() && !(window._gcCo")
rep("  window._gcPayrollAlertRefresh = refresh;\n",
    "  window._gcPayrollAlertRefresh = refresh;\n"
    "  /* patch PAYTODO: one To-Do line for admins while payroll runs wait on approval */\n"
    "  window._gcTodoExt = Array.isArray(window._gcTodoExt) ? window._gcTodoExt : [];\n"
    "  window._gcTodoExt.push(function(){\n"
    "    try{ if(!(PENDING>0) || !P.isAdmin()) return [];\n"
    "      if(window._gcCo && window._gcCoFresh && window._gcCoFresh.payroll && /^(mitigation|environmental)$/.test(window._gcCo.filter())) return [];\n"
    "      var d=new Date(), dd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');\n"
    "      return [{ key:'payroll:approve', thing:'payroll|approve', cat:'money', prio:'high', vis:'company', due:dd,\n"
    "        title:'💵 Approve payroll ('+PENDING+' run'+(PENDING>1?'s':'')+' waiting)', sub:'No checks go out until you review them',\n"
    "        act:{ l:'Review', f:function(){ if(window._gcOpenPayrollTab) window._gcOpenPayrollTab('approvals'); } } }];\n"
    "    }catch(e){ return []; }\n"
    "  });\n")
open(p, 'w', encoding='utf-8').write(t)
print('patched PAYTODO')
