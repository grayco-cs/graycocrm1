#!/usr/bin/env python3
"""patch PAYNOAGR (owner 12/23): "They don't need a sub agreement to get paid on a job but they do need COI and W-9 on file — take that off that
approval paycheck pop up". The pay check no longer mentions a missing / unsigned sub agreement. COI + W-9 still block; billing over a SIGNED
agreement still blocks. Idempotent."""
import os, re, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(P, encoding='utf-8').read(); M = '/* patch PAYNOAGR */'
if M in t: print('already patched'); sys.exit(0)
a = t.index("    } else if (out.unsigned > 0) out.warnings.push('⚠ Sub agreement not signed yet'"); e = "sign (Subs & portal → 🧾 Scope).');\n"; b = t.index("    else out.warnings.push('⚠ No sub agreement amount for '", a); b = t.index(e, b) + len(e)
assert b - a < 1200
t = t[:a] + "    }   " + M + "   /* no / unsigned sub agreement never holds a payment and is not mentioned (owner 12/23) */\n" + t[b:]
x = "  } else if (!job) out.warnings.push('⚠ This sub invoice is not matched to a job yet, so the agreement could not be checked.');"
assert t.count(x) == 1; t = t.replace(x, "  } else if (!job) out.warnings.push('⚠ This sub invoice is not matched to a job yet.');")
open(P, 'w', encoding='utf-8').write(t); print('patched')
