#!/usr/bin/env python3
"""patch NOWORDBTN: owner removed the 📝 Word Doc button (estimate builder / job header). Idempotent."""
import pathlib, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
s = p.read_text(encoding='utf-8')
if 'patch NOWORDBTN' in s:
    print('already patched'); sys.exit(0)
old = "      if(document.getElementById('_gcWordDocBtn')) return;"
assert s.count(old) == 1, 'anchor not found once'
new = "      try{ var _wb=document.getElementById('_gcWordDocBtn'); if(_wb&&_wb.parentNode) _wb.parentNode.removeChild(_wb); }catch(_e){} return; /* patch NOWORDBTN: owner does not want the Word Doc button */\n" + old
s = s.replace(old, new)
p.write_text(s, encoding='utf-8')
print('patched')
