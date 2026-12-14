#!/usr/bin/env python3
"""patch NOPART: owner doesn't want "Split work to another company" (Add a part) in Edit Project.
The job's company is picked directly instead. Idempotent."""
import pathlib, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
s = p.read_text(encoding='utf-8')
if 'patch NOPART' in s:
    print('already patched'); sys.exit(0)
a = "  if (own !== 'construction') return base;\n  var btn = { border: '1px solid #cbd5e1'"
assert s.count(a) == 1, 'anchor'
s = s.replace(a, "  return base; /* patch NOPART: owner removed the part buttons from Edit Project */\n" + a)
p.write_text(s, encoding='utf-8')
print('patched')
