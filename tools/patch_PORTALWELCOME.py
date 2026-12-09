#!/usr/bin/env python3
"""Idempotent patch PORTALWELCOME (owner 12/9, preview): "👋 Welcome to your GrayCo portal" at the top of the customer portal's Home,
worded for the customer's kind (homeowner / insurance / property manager / GC / unknown — the kind comes from the server,
portal.js welcomeOf(), the welcome e-mail's own rules). The card itself is portal-welcome.js; this patch only
  1. lets portal-welcome.js read what it needs through window.GCPortalMain.cur() (the server's welcome {kind, jobs, key},
     the PM's name + phone, which tabs are on, whether paying online is on, how many jobs this sign-in shows, the language), and
  2. loads /portal-welcome.js (netlify.toml serves it on portal.grayco-cs.com).
Usage: python3 tools/patch_PORTALWELCOME.py [portal.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'portal.html'
src = open(P, encoding='utf-8').read()
MARK = 'patch PORTALWELCOME'
if MARK in src:
    print('PORTALWELCOME: already patched'); sys.exit(0)
R = [
    ("window.GCPortalMain = { cur: function(){ return { variant: V && V.variant || 'home', pid: PID, tab: TAB, shown: !!V && !window.GCPartner, session: session, token: token, preview: PREVIEW, app: APPMODE }; }, go: function(t){ if (V && !window.GCPartner) go(t); } };",
     "window.GCPortalMain = { cur: function(){ return { variant: V && V.variant || 'home', pid: PID, tab: TAB, shown: !!V && !window.GCPartner, session: session, token: token, preview: PREVIEW, app: APPMODE,\n"
     "  /* patch PORTALWELCOME: what the 👋 welcome card (portal-welcome.js) reads — the kind is the server's (V.welcome), never decided here */\n"
     "  welcome: V && V.welcome || null, pm: V && V.pm ? { name: V.pm.name || '', phone: V.pm.phone || '' } : null, show: V && V.show || null, payOnline: !!(V && V.payNow && V.payNow.on),\n"
     "  insurance: !!(V && V.insurance), jobs: JOBS ? JOBS.length : 0, lang: LANG }; }, go: function(t){ if (V && !window.GCPartner) go(t); } };"),
    ('<script src="/portal-needs.js" defer></script>\n',
     '<script src="/portal-needs.js" defer></script>\n<script src="/portal-welcome.js" defer></script>   <!-- patch PORTALWELCOME: 👋 Welcome to your GrayCo portal (worded by customer kind) -->\n'),
]
for old, new in R:
    assert src.count(old) == 1, ('PORTALWELCOME anchor count', src.count(old), old[:80])
for old, new in R:
    src = src.replace(old, new)
open(P, 'w', encoding='utf-8').write(src)
print('PORTALWELCOME: patched')
