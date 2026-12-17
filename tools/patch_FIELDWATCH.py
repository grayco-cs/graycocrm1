#!/usr/bin/env python3
"""patch FIELDWATCH — 📡 Field watch (owner 12/16: "Are we testing everyone's computers apps every employee while they use it so we see
what breaks for them and fixes it. I feel like we stopped doing that.")
  · index.html: a word-for-word copy of /fieldwatch.js as the FIRST script in <head> (it sees early-boot failures too), the admin card
    /fieldwatch-ui.js (⚙ Admin settings → 📡 What broke for people), and 'fieldwatch' in the Marketing Manager's function list.
  · portal.html and subportal/index.html: load /fieldwatch.js first in <head>; portal.html's tabs and portal-app.js (the sub portal)
    tell it the screen / app / role (names of tabs only).
  · The bid site's own screen name comes from subportal-app/src/App.jsx (rebuild the bundle the documented way, then
    tools/patch_PLANMEASURE.py points subportal/index.html at it).
  · netlify.toml (edited by hand, not here): /fieldwatch.js answers on portal.grayco-cs.com and bids.grayco-cs.com.
Idempotent: a second run says "already patched" (a changed fieldwatch.js is copied in again: "refreshed").
Usage: python3 tools/patch_FIELDWATCH.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
base = os.path.dirname(os.path.abspath(path))
JS = open(os.path.join(ROOT, 'fieldwatch.js'), encoding='utf-8').read().rstrip('\n')
assert '__GC_PATCH_FIELDWATCH__' in JS and '</script' not in JS
changed = []

def rw(p, fn, label):
    if not os.path.exists(p):
        print('FIELDWATCH: skipped (missing) ' + label); return
    src = open(p, encoding='utf-8').read()
    out = fn(src)
    if out == src:
        print('FIELDWATCH: already patched ' + label)
    else:
        open(p, 'w', encoding='utf-8').write(out); changed.append(label); print('FIELDWATCH: patched ' + label)

# 1. the CRM page
OPEN = '<script id="gc-patch-fieldwatch">\n'
def crm(src):
    if OPEN in src:
        i = src.index(OPEN) + len(OPEN); j = src.index('</script>', i)
        if src[i:j].rstrip('\n') != JS:
            src = src[:i] + JS + '\n' + src[j:]
    else:
        a = src.index('<head>') + len('<head>\n')
        src = src[:a] + OPEN + JS + '\n</script>\n' + src[a:]
    UI = '<script src="fieldwatch-ui.js" id="gc-patch-fieldwatch-ui" defer></script>   <!-- FIELDWATCH (owner 12/16): ⚙ Admin settings → 📡 What broke for people (admins) -->'
    if 'id="gc-patch-fieldwatch-ui"' not in src:
        k = src.find('<script src="portalhealth-ui.js" id="gc-patch-portalwatch"')
        if k > -1:
            e = src.index('\n', k)
            src = src[:e + 1] + UI + '\n' + src[e + 1:]
        else:
            k = src.rindex('</body>'); src = src[:k] + UI + '\n' + src[k:]
    # fieldwatch goes BEFORE 'claude-proxy' so the BOOTWATCH test's "bootwatch: 1(, 'site-edit': 1)? }" still matches
    src = src.replace("'site-edit': 1, fieldwatch: 1 };", "'site-edit': 1 };", 1)   # older placement of this patch
    MM = "'website-intake': 1, 'claude-proxy': 1,"
    if MM in src and "fieldwatch: 1, 'claude-proxy'" not in src:
        src = src.replace(MM, "'website-intake': 1, fieldwatch: 1, 'claude-proxy': 1,", 1)
    return src
rw(path, crm, 'index.html')

TAG = '<script src="/fieldwatch.js" data-gc-fieldwatch></script><!-- patch FIELDWATCH (owner 12/16): what breaks for people is noticed silently (no names, no customer data) -->'

# 2. the portal page
def portal(src):
    if 'data-gc-fieldwatch' not in src:
        a = src.index('\n', src.index('<head>')) + 1
        src = src[:a] + TAG + '\n' + src[a:]
    GO = "function go(t){ if (V && V.show && V.show[t === 'pay' ? 'pay' : t] === false && /^(pay|photos|docs)$/.test(t)) t = 'home'; TAB = t; draw(); window.scrollTo(0, 0); }"
    HOOK = "window.scrollTo(0, 0); try { if (window._gcFieldWatch) window._gcFieldWatch.set({ view: t }); } catch (e) {} }   /* patch FIELDWATCH: + the tab name only */"
    GO2 = GO[:-len("window.scrollTo(0, 0); }")] + HOOK
    if GO in src and GO2 not in src:
        src = src.replace(GO, GO2, 1)
    return src
rw(os.path.join(base, 'portal.html'), portal, 'portal.html')

# 3. the sub portal (portal-app.js)
def subapp(src):
    ST = "  start: function(opts){\n    session = opts.session; H = opts.host;\n"
    H1 = "    try { window.__gcFwSub = true; if (window._gcFieldWatch) window._gcFieldWatch.set({ app: 'portal-sub', role: 'sub', view: 'home' }); } catch (e) {}   /* patch FIELDWATCH */\n"
    if ST in src and (ST + H1) not in src:
        src = src.replace(ST, ST + H1, 1)
    GT = "function goTab(k){ TAB = k; JOB = null; draw(); window.scrollTo(0, 0); }"
    GT2 = "function goTab(k){ TAB = k; JOB = null; draw(); window.scrollTo(0, 0); try { if (window._gcFieldWatch) window._gcFieldWatch.set({ view: k }); } catch (e) {} }   /* patch FIELDWATCH: + the tab name only */"
    if GT in src and GT2 not in src:
        src = src.replace(GT, GT2, 1)
    OJ = "function openJob(pid, tab, sec){\n"
    H3 = "  try { if (window._gcFieldWatch) window._gcFieldWatch.set({ view: 'job ' + String(tab || 'overview').replace(/[^a-z]/gi, '') }); } catch (e) {}   /* patch FIELDWATCH: never the job */\n"
    if OJ in src and (OJ + H3) not in src:
        src = src.replace(OJ, OJ + H3, 1)
    return src
rw(os.path.join(base, 'portal-app.js'), subapp, 'portal-app.js')

# 4. the bid site page
def bids(src):
    if 'data-gc-fieldwatch' in src: return src
    a = src.index('<head>') + len('<head>\n')
    return src[:a] + '    ' + TAG + '\n' + src[a:]
rw(os.path.join(base, 'subportal', 'index.html'), bids, 'subportal/index.html')
print('FIELDWATCH: done (%s)' % (', '.join(changed) if changed else 'nothing new'))
