#!/usr/bin/env python3
"""ROLEDAY: on the phone job page, 📸 Photos → "📷 Take photos" opened the job's photo gallery, not the camera
(one more tap to find the camera button). Open GrayCo Photos straight on the camera screen.
Same edit in index.html (block gc-patch-fieldsimple) and its copy tools/fieldsimple.js. Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = "if (a === 'cam') { o.remove(); if (W._gcPhotos && W._gcPhotos.open) W._gcPhotos.open(s(pid)); return; }"
NEW = "if (a === 'cam') { o.remove(); if (W._gcPhotos && W._gcPhotos.open) W._gcPhotos.open(s(pid), { camera: true }); return; }   /* patch ROLEDAY: \"Take photos\" = the camera, not the gallery */"
done = 0
for rel in ('index.html', 'tools/fieldsimple.js'):
    p = os.path.join(ROOT, rel)
    t = open(p, encoding='utf-8').read()
    if NEW in t:
        continue
    if t.count(OLD) != 1:
        sys.exit('ROLEDAY: anchor not found once in ' + rel)
    open(p, 'w', encoding='utf-8').write(t.replace(OLD, NEW))
    done += 1
print('ROLEDAY: patched %d file(s)' % done if done else 'ROLEDAY: already patched')
