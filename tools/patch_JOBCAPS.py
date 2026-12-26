#!/usr/bin/env python3
"""JOBCAPS: a job saved as "Active" counts like "active". Imported jobs and a new GC job were saved with a capital A, and the dashboard
tile "Active N · Pipeline N" left them out. The tile reads any spelling now, and new jobs are saved in small letters. Idempotent."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; s = open(p, encoding='utf-8', newline='').read()
if '/* patch JOBCAPS' in s: print('already patched'); sys.exit(0)
R = [("if(!p) return; if(P[p.status]) out.pipeline++; else if(A[p.status]) out.active++; });",
      "if(!p) return; var st = String(p.status || '').trim().toLowerCase().replace(/[\\s-]+/g, '_'); /* patch JOBCAPS */ if(P[st]) out.pipeline++; else if(A[st]) out.active++; });"),
     ('status:"Active",autoPO:PO,', 'status:"active",autoPO:PO,'), ('status:"Active",autoPO:_po,', 'status:"active",autoPO:_po,'),
     ("type: 'Commercial', status: 'Active', stage: 'Active'", "type: 'Commercial', status: 'active', stage: 'Active'")]
for a, b in R:
    if s.count(a) != 1: print('anchor not found', s.count(a), a[:60]); sys.exit(1)
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
