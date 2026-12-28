#!/usr/bin/env python3
# patch_VOIDLINE.py — the accounting register after a voided check (12/27, found by tools/tests/test_OFFICEWALK.mjs step 6).
#   A check is voided: its bill is open again everywhere, but the bill's line on the register stayed "paid" with its old day, for good: the guard
#   against second lines took the line's own change (same bill, same amount, same day) for a second line and refused it.
#   The void now says it is the bill's own line (_reopen), and only that line is changed. No amount changes, no line is added or taken away.
# index.html; the void itself is word for word in tools/partpaid_block.js. Idempotent.
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = [("if (was) reg(regRow(iv, false));", "if (was) reg(Object.assign(regRow(iv, false), { _reopen: 1 }));   /* patch VOIDLINE: the bill's own line on the register says owed again */")]
G = [("""          var rows=await cachedRegister();
          /* 33.129 (audit): the reconciler posts""", """          var rows=await cachedRegister();
          if(exp._reopen){   /* patch VOIDLINE: its check was voided. The bill's own line says owed again; never a second line */
            var _rb=function(v){ return String(v||'').replace(/^(SUB_|SUPPLIER_|EXPENSE_)/,''); }, _own=(Array.isArray(rows)?rows:[]).filter(function(r){ return r && !r.deleted && low(r.status)==='paid' && ((exp._id && (r._id===exp._id || r.id===exp._id)) || (r.srcInvId && _rb(r.srcInvId)===_rb(exp.srcInvId))); });
            for(var _oi=0;_oi<_own.length;_oi++){ var _o=_own[_oi], _oe={ srcInvId:_o.srcInvId||'', _id:_o._id||_o.id, pid:_o.pid||'', projName:_o.projName||'', projPO:_o.projPO||'', projAddr:_o.projAddr||'', amt:_o.amt!=null?_o.amt:_o.amount, desc:String(_o.desc||'').replace(/^(Sub|Supplier) paid: /,'$1 invoice: '), status:'owed', paidDate:'', updatedAt:new Date().toISOString() }; await f.apply(self, [_oe]); Object.assign(_o, _oe); }
            if(_own.length) return;
            exp=Object.assign({}, exp); delete exp._reopen; args=[exp];   /* no paid line: as before */
          }
          /* 33.129 (audit): the reconciler posts""")]
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch VOIDLINE' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('VOIDLINE: a place is there %d times in %s: %s' % (t.count(a), name, a[:80])); sys.exit(1)
        t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print(name + ': patched VOIDLINE')
go('tools/partpaid_block.js', V); go('index.html', V + G)
