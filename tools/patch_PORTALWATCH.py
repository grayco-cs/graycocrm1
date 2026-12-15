#!/usr/bin/env python3
"""patch PORTALWATCH — owner 12/15: "Watch all subs entering it the next month and if anything fails for them notify crm and fix right
away it's public it has to work".
  · CRM page (index.html): loads /portalhealth-ui.js — ⚙ Admin settings → 🌐 Portal health (next to 🩺 CRM health), Owners / admins.
  · bid site (subportal/index.html) and portal (portal.html): load /portalwatch.js before their app — reports a failure a sub hits
    (page error, page that never drew, failed call, sign-in failure, plan file, Drive link asking for access) to
    netlify/functions/portalwatch.js; nothing is sent while everything works. Ends by itself after 2027-01-15 (PORTALWATCH_UNTIL).
  · netlify.toml (edited by hand, not here): /portalwatch.js answers on bids.grayco-cs.com and portal.grayco-cs.com.
Idempotent: markers id="gc-patch-portalwatch" (index.html) / data-gc-portalwatch (the two portal pages); prints "already patched".
Usage: python3 tools/patch_PORTALWATCH.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if out_dir != ROOT:
    for f in ('portalhealth-ui.js', 'portalwatch.js'):
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(out_dir, f))

def patch(p, mark, anchor, tag, after=True):
    src = open(p, encoding='utf-8').read()
    if mark in src:
        print('already patched: ' + os.path.relpath(p, out_dir)); return
    assert src.count(anchor) >= 1, 'anchor not found in %s' % p
    i = src.index(anchor)
    if after:
        i += len(anchor)
        src = src[:i] + '\n' + tag + src[i:]
    else:
        src = src[:i] + tag + '\n' + src[i:]
    open(p, 'w', encoding='utf-8').write(src)
    print('patched PORTALWATCH: ' + os.path.relpath(p, out_dir))

# 1. the CRM page — right after the sign-in watch (BOOTWATCH) block, its sibling watch
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-portalwatch"'
if MARK in src:
    print('already patched: index.html')
else:
    b = src.find('<script id="gc-patch-bootwatch">')
    if b > -1:
        e = src.find('</script>', b); assert e > -1
        anchor_at = e + len('</script>')
    else:
        anchor_at = src.rindex('</body>')   # no BOOTWATCH block: just before </body>
    tag = '<script src="portalhealth-ui.js" ' + MARK + ' defer></script>   <!-- PORTALWATCH (owner 12/15): ⚙ Admin settings → 🌐 Portal health — what failed for subs on the bid site / portal, ✓ Fixed -->'
    if b > -1:
        src = src[:anchor_at] + '\n' + tag + src[anchor_at:]
    else:
        src = src[:anchor_at] + tag + '\n' + src[anchor_at:]
    open(path, 'w', encoding='utf-8').write(src)
    print('patched PORTALWATCH: index.html')

# 2. the bid site and the portal pages (only when patching the repo's own tree, or when they sit next to the given index.html)
TAG = '<script src="/portalwatch.js" data-gc-portalwatch></script><!-- patch PORTALWATCH (owner 12/15): a failure a sub hits is reported to the CRM (nothing is sent while all works; ends 2027-01-15) -->'
sp = os.path.join(out_dir, 'subportal', 'index.html')
if os.path.exists(sp):
    patch(sp, 'data-gc-portalwatch', '<title>GrayCo Bids</title>', '    ' + TAG)
pp = os.path.join(out_dir, 'portal.html')
if os.path.exists(pp):
    patch(pp, 'data-gc-portalwatch', '<script src="/gc-address.js"></script>', TAG, after=False)
