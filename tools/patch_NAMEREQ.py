#!/usr/bin/env python3
"""patch NAMEREQ: the list pages' own form (Warranties, Expenses, Schedule …) said only "Required fields missing"; it now names them. Idempotent."""
import pathlib
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; s = p.read_text(encoding='utf-8')
OLD = 'if(y.some(Ee=>(Ee.req||(Ee.reqNew&&!E))&&!z[Ee.k])){se("Required fields missing");return}'
NEW = 'if(y.some(Ee=>(Ee.req||(Ee.reqNew&&!E))&&!z[Ee.k])){se("Required fields missing: "+y.filter(Ee=>(Ee.req||(Ee.reqNew&&!E))&&!z[Ee.k]).map(Ee=>String(Ee.l||Ee.k).replace(/\\s*\\*\\s*$/,"")).join(", "));return}'
if NEW in s: print('already patched')
else:
    assert s.count(OLD) == 1; p.write_text(s.replace(OLD, NEW), encoding='utf-8'); print('patched')
