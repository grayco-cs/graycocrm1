#!/usr/bin/env python3
"""patch FBPAGE (owner 12/23, a recording: Marketing logins -> Facebook Page opened "This content isn't available right now").
The old guessed address is replaced everywhere by GrayCo's real Page (the one portal.js already uses); an old saved copy of it is ignored;
the Meta row gets "Link for auto posting"; the link steps say what to do first on Facebook. Idempotent."""
import sys
OLD = 'https://www.facebook.com/' + 'GrayCoConstructionServices'
NEW = 'https://www.facebook.com/p/GrayCo-Construction-Services-LLC-100092932745320/'
n = 0
def one(t, a, b, w):
    global n
    if b in t: return t
    if t.count(a) != 1: sys.exit('FBPAGE: anchor not found once (%d): %s' % (t.count(a), w))
    n += 1; return t.replace(a, b)
for p in ('index.html', 'lobby-types.js', 'netlify/functions/_lib/lobby-types.js'):
    t = t0 = open(p, encoding='utf-8').read()
    n += t.count(OLD); t = t.replace(OLD, NEW)
    if p == 'index.html':
        t = one(t, "return r ? okUrl(r.url) : ''; } catch (e) { return ''; } }\nfunction cfgQ()", "return r && !/facebook\\.com\\/GrayCoConstructionServices\\/?$/i.test(s(r.url)) /* patch FBPAGE: an address that never worked */ ? okUrl(r.url) : ''; } catch (e) { return ''; } }\nfunction cfgQ()", 'saved listing')
        t = one(t, "+ '</span>'; }).join('') + '</div></div>'; }).join('') +\n    '<div class=\"gql-n\">Opens each account", "+ '</span>'; }).join('') + (G[0] === 'meta' && where === 'mkt' ? '<button type=\"button\" class=\"gql-a x\" style=\"cursor:pointer\" data-a=\"go\" data-sec=\"connect\" data-gql-connect>🔌 Link for auto posting</button>' : '') + '</div></div>'; }).join('') +\n    '<div class=\"gql-n\">Opens each account", 'link button')
        t = one(t, "var h = '<div data-fbl><ol class=\"gmt-muted\" style=\"line-height:1.7\">' +\n", "var h = '<div data-fbl><ol class=\"gmt-muted\" style=\"line-height:1.7\">' +\n    '<li>On Facebook, press your picture at the top right. If it shows GrayCo, switch to <b>your own name</b>. First time only: ' + a('https://developers.facebook.com/async/registration', 'sign up as a developer ↗') + ' (free).</li>' +   /* patch FBPAGE */\n", 'first step')
    if t != t0: open(p, 'w', encoding='utf-8').write(t)
print('FBPAGE: ' + ('patched %d' % n if n else 'already patched'))
