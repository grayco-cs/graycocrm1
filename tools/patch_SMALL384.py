#!/usr/bin/env python3
"""patch SMALL384 (owner 12/29: "the 10 small repairs"). Test: test_SMALL384.mjs. A second run says "already patched".
1 Projects on a small laptop: the last column (PROFIT) is inside the page, not cut off. 2 Invoices: "Sent (awaiting payment)" can be read.
3 Payroll on a computer: the "Payroll history" button stands beside the left menu, not on the name and Sign Out."""
import pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = p0 = P.read_text()
A = '<span style="color:#94a3b8;">\\u25CF Sent (awaiting payment)</span>'
if A in x:
    assert x.count(A) == 1; x = x.replace(A, A.replace('#94a3b8', '#2563eb'))
F = ('<style id="gc-small384-css">/* patch SMALL384 */@media (min-width:761px){#_gcPayHistBtn{left:218px!important}}'
     '@media (min-width:1000px) and (max-width:1439px){#root table[data-gcx-projects].gc-fit:not([data-gccw])>thead>tr>th,#root table[data-gcx-projects].gc-fit:not([data-gccw])>tbody>tr>td{padding-left:5px!important;padding-right:5px!important}'
     '#root table[data-gcx-projects].gc-fit>tbody>tr>td:nth-child(2)[data-gcw]{min-width:148px}}</style>')
x = x.replace('nth-child(2)[data-gcw]{min-width:160px}}</style>', 'nth-child(2)[data-gcw]{min-width:148px}}</style>')
if 'gc-small384-css' not in x:
    i = x.rindex('</script>') + len('</script>'); x = x[:i] + '\n' + F + '\n' + x[i:].lstrip('\n')
if x != p0: P.write_text(x); print('SMALL384: patched')
else: print('SMALL384: already patched')
