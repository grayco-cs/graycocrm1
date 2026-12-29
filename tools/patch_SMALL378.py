#!/usr/bin/env python3
"""patch SMALL378 (owner's morning test 12/29), five small repairs. Test: test_SMALL378.mjs. A second run says "already patched".
1 Leads: a customer who replied (and a new lead) is on top as soon as that part of the page has loaded; the list kept the order it was first drawn in.
2 Approvals: the notice about Owner 1 / Owner 2 no longer has the words of its own buttons stuck to its text.
3 Approvals, "details": long text stays inside the card.
4 Approvals: the Select button no longer rides over the cards; only the bar with what you picked stays in sight.
5 Payroll on a phone: its three floating buttons stand above the app's own menu, never on it and never on each other."""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent; n = 0
def put(f, a, b):
    global n
    p = R / f
    if not p.exists(): return
    x = p.read_text()
    if b in x: return
    assert x.count(a) == 1, (f, x.count(a), a[:60])
    p.write_text(x.replace(a, b)); n += 1
K = "  key += '|nc' + (W._gcLeadWatchCore ? 1 : 0);   /* patch NCFIX */\n"
Z = "  key += '|bf'"
A = "['Owner 1 / Owner 2', s(e.textContent)"; B = "['Owner 1 / Owner 2', s((e.querySelector('[data-nn-o=\"text\"]') || e).textContent)"
C = "vertical-align:top;width:34%;min-width:90px}.apdt-f td{padding:2px 0;vertical-align:top}"
E = "[data-am-bar]{position:sticky;top:0;z-index:6}"
put('index.html', K + Z, K + "  key += '|lv' + (W._gcLeadVet ? 1 : 0) + (W._gcLeadSee ? 1 : 0);   /* patch SMALL378: who replied goes on top once that block is here */\n" + Z)
for f in ('index.html', 'tools/launchquiet.js'): put(f, A, B)
for f in ('index.html', 'tools/openpdf_block.js'): put(f, C, C[:-1] + ";white-space:normal!important;overflow-wrap:anywhere}")
F = "<style id=\"gc-small378-css\">/* patch SMALL378 */@media (max-width:760px){#_gcPayHistBtn,#_sbBtn,#_peBtn{font-size:12px!important;padding:8px 10px!important;min-height:40px}#_gcPayHistBtn{left:8px!important;bottom:calc(88px + env(safe-area-inset-bottom,0px))!important;max-width:calc(100vw - 164px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#_peBtn{right:8px!important;bottom:calc(88px + env(safe-area-inset-bottom,0px))!important}#_sbBtn{right:8px!important;bottom:calc(134px + env(safe-area-inset-bottom,0px))!important}}</style>\n"
x = (R / 'index.html').read_text(); i = x.rindex('</script>') + len('</script>')
if 'gc-small378-css' not in x: (R / 'index.html').write_text(x[:i] + '\n' + F + x[i:].lstrip('\n')); n += 1
for f in ('index.html', 'tools/apprmass_block.js'): put(f, E, E + "[data-am-bar]:has(>.gc-am-top){position:static}")
print('SMALL378: patched %d' % n if n else 'SMALL378: already patched')
