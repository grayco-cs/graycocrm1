#!/usr/bin/env python3
# patch ONEPHOTO: "1 photo", not "1 photos", on the GrayCo Photos cards. Idempotent.
import sys
P = 'index.html'; b = open(P, 'rb').read()
R = [(b"+ list.length + ' photos' + (ccOn()", b"+ list.length + (list.length === 1 ? ' photo' : ' photos') + (ccOn()"),
     (b"esc([it.address, chosen.length + ' photos',", b"esc([it.address, chosen.length + (chosen.length === 1 ? ' photo' : ' photos'),")]
if all(n in b for o, n in R): print('ONEPHOTO: already patched'); sys.exit(0)
for o, n in R:
    if b.count(o) != 1: print('ONEPHOTO: anchor found', b.count(o), 'times:', o); sys.exit(1)
    b = b.replace(o, n)
open(P, 'wb').write(b); print('patched ONEPHOTO')
