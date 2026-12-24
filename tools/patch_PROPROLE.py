#!/usr/bin/env python3
"""patch PROPROLE (owner 12/23, photo of a proposal a PM made: "it says your estimator it should say your project manager").
The proposal's "Your GrayCo team" box says what the person who made it is: the job's PM or anyone with the project manager role = "Your
project manager"; an estimator (and anyone else) = "Your estimator". By role, never by name. Copy: tools/portaltpl.js."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = "  if (est) rows.push(who('Your estimator', est)); if (pm && low(pm) !== low(est)) rows.push(who('Your project manager', pm));\n"
NEW = """  /* patch PROPROLE (owner 12/23): what the person who made it is, by role */
  var pe = person(est), pp = person(pm), same = !!est && !!pm && (low(pm) === low(est) || (!!pe && pe === pp)), ro = low(s(pe && pe.role) + ' ' + s(pe && pe.profile)), isPm = same || (/project manager|\\bpm\\b/.test(ro) && !/estimat/.test(ro));
  if (est) rows.push(who(!isPm ? 'Your estimator' : pm && !same ? 'Prepared by' : 'Your project manager', est)); if (pm && !same) rows.push(who('Your project manager', pm));
"""
for f in ('tools/portaltpl.js', 'index.html'):
    p = os.path.join(ROOT, f); t = open(p, encoding='utf-8').read()
    if NEW in t: print('PROPROLE:', f, 'already patched'); continue
    assert t.count(OLD) == 1, (f, t.count(OLD)); open(p, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); print('PROPROLE:', f, 'patched')
