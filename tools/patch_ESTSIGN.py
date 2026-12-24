#!/usr/bin/env python3
"""patch ESTSIGN: the fingerprint kept with a sent estimate PDF is taken from the estimate as it is after "which template goes out" was
noted on it (it was taken from the copy before that, so "Changed since v1 went out" showed right after a first send). The same line in
tools/estpdf_tail.js. And that line tells the PM the customer cannot sign it now (portal.js estStop). A second run prints "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SIG = ('csig = contentSig(e);', 'csig = contentSig(estById(estId) || e);   /* patch ESTSIGN */')
SAY = (" — the customer has the older version. <button", " — the customer has the older version and cannot sign until you send it again. <button")
for f, (OLD, NEW) in (('index.html', SIG), ('index.html', SAY), ('tools/estpdf_tail.js', SIG)):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if NEW in t: print(f + ': already patched'); continue
    assert t.count(OLD) == 1, (f, t.count(OLD))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(OLD, NEW)); print(f + ': patched')
