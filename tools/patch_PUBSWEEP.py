#!/usr/bin/env python3
"""Idempotent patch PUBSWEEP (owner 12/9: "Make sure there are no issues with anything I've made public").
  website/index.html      the footer license line and the Bartlett location say 5792 Ferguson Road; content saved in the editor before
                          the move (4007 Broadway / 5796 Ferguson) is shown with the new address (fixOldAddress); data/content.json is
                          only asked for in an artifact preview (it was a 404 console error on every live page)
  website/landing/pages.mjs  the Bartlett landing page: headquartered on Ferguson Road, 5792 Ferguson Road
  portal.html             window.PID for the add-on cards (multi-job customers got 404s)
  netlify.toml            /tools/*, RoofScout's README / PROJECT-BRIEF / tests are not served (404)
Run from the repo root: python3 tools/patch_PUBSWEEP.py   (the CRM index.html is not changed)"""
import sys, os

MARK = 'patch PUBSWEEP'

def edit(path, pairs):
    t = open(path, encoding='utf-8').read()
    if MARK in t:
        print('PUBSWEEP: ' + path + ' already patched'); return
    for old, new, n in pairs:
        c = t.count(old); assert c == n, ('PUBSWEEP anchor', path, c, n, old[:80])
        t = t.replace(old, new)
    assert MARK in t, path
    open(path, 'w', encoding='utf-8').write(t); print('PUBSWEEP: ' + path + ' patched')

FIX = ("  if (data && data.hero) { CONTENT = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CONTENT)), fixOldAddress(data)); render(); }\n}\n"
       "/* patch PUBSWEEP: GrayCo's office is 5792 Ferguson Rd, Bartlett, TN 38134. Content saved in the editor before the move still says the\n"
       "   old address — it is shown (and saved again from the editor) with the new one. */\n"
       "function fixOldAddress(d){\n  try {\n    return JSON.parse(JSON.stringify(d)\n"
       "      .replace(/(?:4007 Broadway|5796 Ferguson) R(?:oa)?d\\.?,? Bartlett,? TN 3813[45]/g, '5792 Ferguson Road, Bartlett, TN 38134')\n"
       "      .replace(/\\b(?:4007 Broadway|5796 Ferguson) R(oa)?d\\b/g, '5792 Ferguson Road')\n"
       "      .replace(/\\bon Broadway Road in Bartlett\\b/g, 'on Ferguson Road in Bartlett'));\n  } catch (e) { return d; }\n}")
CJ = "  try { const r = await fetch('/data/content.json', {cache:'no-store'}); if (r.ok) data = await r.json(); } catch(e){}\n"
edit('website/index.html', [
    ('Arkansas & Mississippi — 4007 Broadway Road, Bartlett, TN 38135"', 'Arkansas & Mississippi — 5792 Ferguson Road, Bartlett, TN 38134"', 1),
    ('"GrayCo is headquartered on Broadway Road in Bartlett.', '"GrayCo is headquartered on Ferguson Road in Bartlett.', 1),
    ("  if (data && data.hero) { CONTENT = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CONTENT)), data); render(); }\n}", FIX, 1),
    (CJ, "  /* patch PUBSWEEP: data/content.json exists only in an artifact preview — on the live site it was a 404 (a console error) on every page */\n"
         "  if (!liveSite()) { try { const r = await fetch('/data/content.json', {cache:'no-store'}); if (r.ok) data = await r.json(); } catch(e){} }\n", 1)])

lp = 'website/landing/pages.mjs'
t = open(lp, encoding='utf-8').read()
if 'headquartered on Broadway Road' in t or 'based at 4007 Broadway Road' in t:
    assert t.count('headquartered on Broadway Road') == 2 and t.count('based at 4007 Broadway Road in Bartlett') == 1
    t = t.replace('headquartered on Broadway Road', 'headquartered on Ferguson Road').replace('based at 4007 Broadway Road in Bartlett', 'based at 5792 Ferguson Road in Bartlett')
    open(lp, 'w', encoding='utf-8').write(t); print('PUBSWEEP: ' + lp + ' patched')
else:
    print('PUBSWEEP: ' + lp + ' already patched')

A = '[[redirects]]\n  from = "/README.md"\n  to = "/404-not-public"\n  status = 404\n  force = true\n'
ADD = '\n# patch PUBSWEEP: the build tools / tests and RoofScout\'s notes and tests are not web pages (nothing loads them)\n' + ''.join(
    '[[redirects]]\n  from = "%s"\n  to = "/404-not-public"\n  status = 404\n  force = true\n' % f
    for f in ['/tools/*', '/roofscout/README.md', '/roofscout/PROJECT-BRIEF.md', '/roofscout/tests/*', 'https://roofscout.grayco-cs.com/PROJECT-BRIEF.md', 'https://roofscout.grayco-cs.com/tests/*'])
edit('netlify.toml', [(A, A + ADD, 1)])

# portal.html: the add-on cards' pid() reads window.PID, which the main script never set (PID is local to it) → every add-on card of a
# customer with two or more jobs (property managers) answered 404 "This link is not active"
p = 'portal.html'
t = open(p, encoding='utf-8').read()
if MARK in t:
    print('PUBSWEEP: ' + p + ' already patched')
else:
    ls = t.split('\n'); ix = [i for i, l in enumerate(ls) if l.startswith('window.GCPortalMain = { cur: function(){')]
    assert len(ix) == 1, ('PUBSWEEP anchor portal.html', len(ix))
    ls.insert(ix[0] + 1, "/* patch PUBSWEEP: the job being shown, for the add-on cards below (their pid() reads window.PID). PID lives inside this function, so window.PID\n"
              "   was always empty: a customer with two or more jobs (a property manager) got \"This link is not active\" (404) from every add-on card. */\n"
              "try { Object.defineProperty(window, 'PID', { configurable: true, get: function(){ return PID; } }); } catch (e) {}")
    open(p, 'w', encoding='utf-8').write('\n'.join(ls)); print('PUBSWEEP: ' + p + ' patched')

# portal.html: EN / ES — the greeting ("Hi … — your project") follows the language too
t = open(p, encoding='utf-8').read()
if 'the greeting follows EN / ES' in t:
    print('PUBSWEEP: portal.html greeting already patched')
else:
    a = "  if (V) draw(); else if (JOBS) picker();"
    assert t.count(a) == 1, ('PUBSWEEP anchor greeting', t.count(a))
    t = t.replace(a, "  if (V) { try { var hc = V.customer || {}, hm = $('hi').textContent || '';   /* patch PUBSWEEP: the greeting follows EN / ES too (it stayed \"Hola …\" in English) */\n"
        "    if (/^(Hi|Hola) /.test(hm)) $('hi').textContent = (LANG === 'es' ? 'Hola ' : 'Hi ') + ((LANG === 'es' ? hc.greetEs : hc.greet) || hc.firstName || (hc.company && hc.name ? hc.name : (LANG === 'es' ? '' : 'there'))) + (LANG === 'es' ? ' — su proyecto' : ' — your project'); } catch (e) {} }\n" + a)
    open(p, 'w', encoding='utf-8').write(t); print('PUBSWEEP: portal.html greeting patched')
